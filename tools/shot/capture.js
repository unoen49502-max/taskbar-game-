/* One-off capture harness: loads the real src/index.html, seeds a little state
 * (companions + equipment stock), opens each menu view, and writes tight PNG
 * crops so the UI changes can be reviewed on a phone.
 * Run:  node_modules/.bin/electron tools/shot/capture.js
 */
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

const SRC = path.join(__dirname, '..', '..', 'src');
const OUT = process.env.SHOT_OUT || path.join(__dirname, '_out');
fs.mkdirSync(OUT, { recursive: true });

// Minimal handlers for the tbh preload bridge so the renderer doesn't hang.
ipcMain.on('tbh:set-ignore', () => {});
ipcMain.on('tbh:drag-start', () => {});
ipcMain.on('tbh:drag-move', () => {});
ipcMain.on('tbh:drag-end', () => {});
ipcMain.on('tbh:set-width', () => {});
ipcMain.on('tbh:quit', () => {});
ipcMain.on('tbh:save', () => {});
ipcMain.on('tbh:save-sync', (e) => { e.returnValue = true; });
ipcMain.on('tbh:load-sync', (e) => { e.returnValue = null; }); // fresh game
ipcMain.on('tbh:reset-save', (e) => { e.returnValue = true; });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let win;

const run = (js) => win.webContents.executeJavaScript(js, true);

// expression that returns a crop rect (viewport DIP) for a selector, or null
function rectExpr(sel, padTop = 12, padSide = 8) {
  return `(function(){var el=document.querySelector(${JSON.stringify(sel)});if(!el)return null;var r=el.getBoundingClientRect();`
    + `return {x:Math.max(0,Math.floor(r.left-${padSide})),y:Math.max(0,Math.floor(r.top-${padTop})),`
    + `width:Math.ceil(Math.min(r.width+${padSide * 2}, innerWidth)),`
    + `height:Math.ceil(Math.min(r.height+${padTop + padSide}, innerHeight-Math.max(0,r.top-${padTop})))};})()`;
}
const FULL = "({x:0,y:0,width:innerWidth,height:innerHeight})";

async function shot(name, arrangeJs) {
  try {
    const rect = await run(arrangeJs);
    await sleep(450);
    const opts = rect && rect.width ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : undefined;
    const img = await win.webContents.capturePage(opts);
    fs.writeFileSync(path.join(OUT, name + '.png'), img.toPNG());
    console.log('SHOT', name, JSON.stringify(rect));
  } catch (err) {
    console.error('SHOT FAIL', name, err && err.message);
  }
}

const SEED = `(function(){
  var C=window.Collection,E=window.Equipment;
  if(!window.TBHGame) window.TBHGame={};
  var g=window.TBHGame;
  if(!g.getPlayerStats) g.getPlayerStats=function(){return {level:12,hp:'118/120',maxHp:120,atk:34,def:21,magic:15,magicRes:12,atkSpd:8,crit:5,xp:'40/100'};};
  g.allyDownRemain=g.allyDownRemain||function(){return 0;};
  g.isAllyDown=g.isAllyDown||function(){return false;};
  g.partyDownInfo=g.partyDownInfo||function(){return '';};
  g.awardEquipmentXp=g.awardEquipmentXp||function(){};
  var made=0;
  if(C){
    if(C.debugGrantAllShards) C.debugGrantAllShards(30);
    var cand=(C.SPECIES||[]).filter(function(s){return C.canRecruitByDrop? C.canRecruitByDrop(s.id): true;});
    for(var i=0;i<cand.length && made<10;i++){ if(C.grantOrb && C.grantOrb(cand[i].id)) made++; }
  }
  var eq=0;
  if(E&&E.rollAndAddDrop){ for(var a=0;a<11;a++){E.rollAndAddDrop({rarity:'rare'});eq++;} for(var b=0;b<5;b++){E.rollAndAddDrop({rarity:'epic'});eq++;} }
  return {made:made, eq:eq};
})()`;

async function main() {
  win = new BrowserWindow({
    width: 1220, height: 780, show: true, frame: false,
    transparent: false, backgroundColor: '#241019',
    webPreferences: {
      preload: path.join(SRC, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, backgroundThrottling: false,
    },
  });
  win.webContents.on('console-message', (_e, _l, msg) => { if (/error|undefined|not a function/i.test(msg)) console.log('PAGE:', msg); });

  await win.loadFile(path.join(SRC, 'index.html'));
  await sleep(1800);
  win.webContents.setZoomFactor(1);

  console.log('SEED', JSON.stringify(await run(SEED).catch((e) => ({ err: e.message }))));
  await sleep(300);

  // 1) Inventory tab — hero panel (bubble / portrait / Lv+stats align / label)
  await shot('01_inventory', `(function(){document.getElementById('invToggle').click();var t=document.querySelector('.invTab[data-tab="inv"]');if(t)t.click();return ${rectExpr('#inventory', 18)};})()`);
  // measure Lv vs stats-card bottoms
  const meas = await run(`(function(){var q=function(s){var e=document.querySelector(s);if(!e)return null;var r=e.getBoundingClientRect();return {top:Math.round(r.top),bottom:Math.round(r.bottom),h:Math.round(r.height)};};return {lv:q('.heroLv'),stats:q('.heroStats'),portrait:q('#menuPortrait'),hero:q('#invHero'),right:q('.heroRight')};})()`);
  console.log('MEASURE', JSON.stringify(meas));
  await sleep(150);

  // 2) Party tab — enlarged slots, No. badge in front, tidy tags
  await shot('02_party', `(function(){var t=document.querySelector('.invTab[data-tab="party"]');if(t)t.click();return ${rectExpr('#inventory', 18)};})()`);
  await sleep(200);

  // pile up a fuseable rarity deterministically (drops roll random rarity),
  // then open the fuse window so a row is ready.
  await run("(function(){var E=window.Equipment;if(!E)return 0;for(var i=0;i<60;i++)E.rollAndAddDrop({});return (E.countsByRarity&&E.countsByRarity().common)||0;})()");

  // 3) Fuse window — rows (a ready 合成 button visible)
  await shot('03_fuse', `(function(){window.FuseWindow.open();return ${rectExpr('#fusewindow', 16)};})()`);
  await sleep(250);

  // 4) real fuse on the first ready row -> result card (nowrap stat chips)
  await run("(function(){var b=document.querySelector('.fw-fuse.go');if(b)b.click();return !!b;})()");
  await sleep(500);
  await shot('05_fuse_result', rectExpr('#fusewindow', 16));
  await sleep(150);

  // equip celebration overlay (epic) — direct trigger to showcase reliably
  await run("window.Celebrate.show({tier:'エピック', title:'✨ エピックのカッター 完成！', subtitle:'高レア装備ができた！', color:'#b95fe0', thumb:'../assets/equipment/weapon_cutter.png'})");
  await sleep(340);
  await shot('04_celebrate_equip', FULL);
  await sleep(300);

  // 5) Merge window — picker/preview/labels
  await shot('06_merge', `(function(){window.MergeWindow.open();return ${rectExpr('#mergewindow', 16)};})()`);
  await sleep(250);

  // 6) Merge celebration (evolve style) — direct trigger to showcase
  await run("window.Celebrate.show({tier:'★4', title:'✨ ベビードラゴンに進化！', subtitle:'高個体があらわれた！', color:'#b95fe0', thumb:'../assets/thumbs/babydragon.png'})");
  await sleep(340);
  await shot('07_celebrate_merge', FULL);
  await sleep(300);

  app.quit();
}

app.whenReady().then(main);
app.on('window-all-closed', () => app.quit());
