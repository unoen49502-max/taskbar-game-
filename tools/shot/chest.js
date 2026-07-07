/* Capture the treasure/shard/recruit drop effects as stills.
 * Run: node_modules/.bin/electron tools/shot/chest.js
 */
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

const SRC = path.join(__dirname, '..', '..', 'src');
const OUT = process.env.SHOT_OUT || path.join(__dirname, '_out');
fs.mkdirSync(OUT, { recursive: true });

['tbh:set-ignore', 'tbh:drag-start', 'tbh:drag-move', 'tbh:drag-end', 'tbh:set-width', 'tbh:quit', 'tbh:save']
  .forEach((c) => ipcMain.on(c, () => {}));
ipcMain.on('tbh:save-sync', (e) => { e.returnValue = true; });
ipcMain.on('tbh:load-sync', (e) => { e.returnValue = null; });
ipcMain.on('tbh:reset-save', (e) => { e.returnValue = true; });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let win, cr;
const run = (js) => win.webContents.executeJavaScript(js, true);

async function crop(name, x, w) {
  const rect = { x: Math.max(0, Math.round(cr.left) + x), y: Math.max(0, Math.round(cr.top) - 12), width: w, height: Math.round(cr.h) + 20 };
  const img = await win.webContents.capturePage(rect);
  fs.writeFileSync(path.join(OUT, name + '.png'), img.toPNG());
}

async function main() {
  win = new BrowserWindow({
    width: 700, height: 460, show: true, frame: false,
    transparent: false, backgroundColor: '#20141c',
    webPreferences: { preload: path.join(SRC, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  await win.loadFile(path.join(SRC, 'index.html'));
  await sleep(1800);
  win.webContents.setZoomFactor(1);

  cr = await run("(function(){var c=document.querySelector('#game canvas');var r=c.getBoundingClientRect();return {left:r.left,top:r.top,w:r.width,h:r.height};})()");
  console.log('CANVAS', JSON.stringify(cr));

  // --- 1) 6 rarity chests in a row (grades 0..5) ---
  // hide battle units so the chest art reads clean
  await run("(function(){var g=window.TBHGame;var us=[g.player].concat(g.allies||[],g.enemies||[]);us.forEach(function(u){if(!u)return;if(u.sprite&&u.sprite.setVisible)u.sprite.setVisible(false);if(u.outline&&u.outline.forEach)u.outline.forEach(function(s){s.setVisible(false);});if(u.shadow&&u.shadow.setVisible)u.shadow.setVisible(false);});return us.length;})()");
  await run(`(function(){var xs=[55,140,225,310,395,480];for(var g=0;g<6;g++){(function(gg){window.TreasureFx.drop(window.TBHGame, xs[gg], 60, {grade:gg, scale:1.2, onOpen:function(){}});})(g);}return true;})()`);
  await sleep(560); await crop('chests_land', 0, Math.round(cr.w));
  await sleep(260); await crop('chests_open', 0, Math.round(cr.w));
  await sleep(900); // let them clear

  // --- 2) shard pop (カケラ) ---
  await run("window.TBHGame.spawnShardPopup(280, 72, 3)");
  await sleep(160); await crop('shard', 180, 220);
  await sleep(1200);

  // --- 3) recruit: gorgeous chest + fancy shard + 〇〇 GET! ---
  // pick a real species id for a nice name/rarity
  const sid = await run("(function(){var L=window.Collection.SPECIES||[];var s=L.find(function(x){return (x.rarity||1)>=4;})||L[0];return s?s.id:'accmarl';})()");
  console.log('RECRUIT', sid);
  await run(`window.TBHGame.spawnRecruitChest(280, 74, ${JSON.stringify(sid)}, window.Collection.speciesById(${JSON.stringify(sid)}).name)`);
  await sleep(560); await crop('recruit_chest', 120, 340);
  await sleep(320); await crop('recruit_get', 120, 340);

  await sleep(200);
  app.quit();
}

app.whenReady().then(main);
app.on('window-all-closed', () => app.quit());
