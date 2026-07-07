/* Mock-place the 4 field effects on the battle ground and capture, to review
 * how they read in-game. Run: node_modules/.bin/electron tools/shot/fieldmock.js
 */
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path'), fs = require('fs');
const SRC = 'src';
const OUT = process.env.SHOT_OUT || path.join(__dirname, '_out');
fs.mkdirSync(OUT, { recursive: true });
['tbh:set-ignore', 'tbh:drag-start', 'tbh:drag-move', 'tbh:drag-end', 'tbh:set-width', 'tbh:quit', 'tbh:save'].forEach((c) => ipcMain.on(c, () => {}));
ipcMain.on('tbh:save-sync', (e) => { e.returnValue = true; });
ipcMain.on('tbh:load-sync', (e) => { e.returnValue = null; });
ipcMain.on('tbh:reset-save', (e) => { e.returnValue = true; });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 700, height: 460, show: true, backgroundColor: '#20141c',
    webPreferences: { preload: path.resolve(SRC, 'preload.js'), contextIsolation: true, backgroundThrottling: false } });
  const errs = []; w.webContents.on('console-message', (e, l, m) => { if (l >= 2 && !/Security/.test(m)) errs.push(m); });
  await w.loadFile(path.resolve(SRC, 'index.html'));
  await sleep(2000);
  const cr = await w.webContents.executeJavaScript("(function(){var c=document.querySelector('#game canvas');var r=c.getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height};})()");
  // hide battle units + HUD wipe so the fields read clean on the terrain
  await w.webContents.executeJavaScript("(function(){var g=window.TBHGame;[g.player].concat(g.allies||[],g.enemies||[]).forEach(function(u){if(!u)return;if(u.sprite)u.sprite.setVisible(false);if(u.outline)u.outline.forEach(function(s){s.setVisible(false)});if(u.shadow)u.shadow.setVisible(false)});return 1;})()");
  // load all 4 field sheets, register loop anims, place them on the ground
  await w.webContents.executeJavaScript(`(function(){
    var g=window.TBHGame; var kinds=['field_fire','field_heal','field_slow','field_poison'];
    kinds.forEach(function(k){ if(!g.textures.exists('fx_'+k)) g.load.spritesheet('fx_'+k,'../assets/effects/'+k+'_sheet.png',{frameWidth:96,frameHeight:96}); });
    g.load.once('complete', function(){
      var xs=[74,210,346,482], y=68, sc=0.86;
      kinds.forEach(function(k,i){
        if(!g.anims.exists(k)) g.anims.create({key:k,frames:g.anims.generateFrameNumbers('fx_'+k),frameRate:13,repeat:-1});
        var s=g.add.sprite(xs[i], y, 'fx_'+k).setOrigin(0.5,0.5).setScale(sc).setDepth(20); s.play(k);
      });
    });
    g.load.start(); return 1;
  })()`);
  await sleep(1200);
  const shot = async (name, ms) => {
    await sleep(ms);
    const rect = { x: Math.round(cr.l), y: Math.max(0, Math.round(cr.t) - 24), width: Math.round(cr.w), height: Math.round(cr.h) + 30 };
    fs.writeFileSync(path.join(OUT, name + '.png'), (await w.webContents.capturePage(rect)).toPNG());
    console.log('SHOT', name);
  };
  await shot('fieldmock_a', 0);
  await shot('fieldmock_b', 260);
  console.log('ERRS', JSON.stringify(errs.slice(0, 6)));
  app.quit();
});
app.on('window-all-closed', () => app.quit());
