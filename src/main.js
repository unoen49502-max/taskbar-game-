const { app, BrowserWindow, Tray, Menu, screen, nativeImage, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

// Taskbar-Hero style overlay: the window is large and MOSTLY TRANSPARENT and
// click-through. Only the drawn parts (the band at the bottom, the inventory
// panel, buttons) take mouse input — the renderer toggles click-through on the
// fly via setIgnoreMouseEvents(). The inventory simply draws into the empty
// transparent area above the band; the window itself never resizes.
const WIN_WIDTH = 560;
// the (taller) menu needs vertical room; we want up to this, but never taller
// than the screen work area (so the top never gets clipped off-screen).
const WIN_HEIGHT_MAX = 600;
let winHeight = WIN_HEIGHT_MAX; // actual height, computed against the display
// the world-map window opens to the RIGHT of the band/menu; while it's open the
// window widens to this so the map sits beside (not over) the battle + menu.
const WIN_WIDTH_WIDE = 856;
// 合体窓は2カラム(幅600)のため一段広いモードで開く (fuse/inherit/map は従来の WIDE のまま)。
// 合体窓600 + 余白 + メニュー560 が収まる幅。
const WIN_WIDTH_XWIDE = 1180;
const BAND_BOTTOM_GAP = 40; // gap between the band's bottom and the taskbar

let mainWindow = null;
let tray = null;

function createWindow() {
  const workArea = screen.getPrimaryDisplay().workArea;

  // Centered; the window's bottom (where the band sits) rests just above the
  // taskbar, and the rest of the (transparent) window extends upward.
  // fit the window to the screen: as tall as WIN_HEIGHT_MAX, but capped so its
  // top never goes above the work area (avoids the menu/map being clipped).
  winHeight = Math.min(WIN_HEIGHT_MAX, workArea.height - BAND_BOTTOM_GAP);
  const x = Math.round(workArea.x + (workArea.width - WIN_WIDTH) / 2);
  const y = Math.round(workArea.y + workArea.height - winHeight - BAND_BOTTOM_GAP);

  mainWindow = new BrowserWindow({
    width: WIN_WIDTH,
    height: winHeight,
    x,
    y,
    frame: false,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    transparent: true, // per-pixel alpha: only drawn parts are visible
    hasShadow: false,
    movable: true, // moved via our own band drag (setPosition)
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  // Start click-through everywhere; forward move events so the renderer can
  // detect when the cursor is over a drawn (interactive) region.
  mainWindow.setIgnoreMouseEvents(true, { forward: true });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  // Dev verification: set TBH_SHOT=<path> to capture one screenshot of the
  // rendered window after a short delay, then quit. Lets the build be checked
  // visually (the transparent areas come out transparent in the PNG).
  if (process.env.TBH_SHOT) {
    mainWindow.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          const img = await mainWindow.webContents.capturePage();
          fs.writeFileSync(process.env.TBH_SHOT, img.toPNG());
        } catch (e) {
          console.error('[TBH_SHOT] capture failed:', e);
        }
        app.quit();
      }, Number(process.env.TBH_SHOT_DELAY || 3000));
    });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createTray() {
  const icon = nativeImage.createFromPath(
    path.join(__dirname, '..', 'assets', 'tray.png')
  );
  tray = new Tray(icon);
  tray.setToolTip('TBH proto');

  const menu = Menu.buildFromTemplate([
    {
      label: '表示 / 非表示',
      click: () => {
        if (!mainWindow) return;
        mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show();
      },
    },
    { type: 'separator' },
    {
      label: '終了',
      click: () => {
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
  tray.on('click', () => {
    if (mainWindow) mainWindow.show();
  });
}

// The renderer reports whether the cursor is currently over a drawn/interactive
// region. When it isn't, we ignore mouse events so clicks pass through to the
// desktop and other apps behind the transparent window.
ipcMain.on('tbh:set-ignore', (_event, ignore) => {
  if (!mainWindow) return;
  mainWindow.setIgnoreMouseEvents(!!ignore, { forward: true });
});

// Drag the whole overlay by grabbing the band. The renderer just ticks; we read
// the real cursor here (robust against renderer coordinate quirks) and keep the
// grab offset so the band stays under the pointer.
// Relative-delta drag: the renderer sends per-move pointer deltas (CSS px = DIP)
// and we nudge the window by them. Avoids absolute cursor coordinates entirely,
// so it's robust to DPI scaling and the window lagging under the pointer.
let dragging = false;
ipcMain.on('tbh:drag-start', () => {
  dragging = true;
});
ipcMain.on('tbh:drag-move', (_event, dx, dy) => {
  if (!mainWindow || !dragging) return;
  const [x, y] = mainWindow.getPosition();
  mainWindow.setPosition(Math.round(x + dx), Math.round(y + dy));
});
ipcMain.on('tbh:drag-end', () => {
  dragging = false;
});

// Grow/shrink the window width (keeping its top-left, so the band stays put) so
// the world-map window can sit beside the battle + menu. resizable is flipped
// on briefly because programmatic setSize is ignored on a non-resizable window.
ipcMain.on('tbh:set-width', (_event, mode) => {
  if (!mainWindow) return;
  // mode: 'xwide'(合体窓) / true|'wide'(map等) / false(通常)
  const w = mode === 'xwide' ? WIN_WIDTH_XWIDE : (mode ? WIN_WIDTH_WIDE : WIN_WIDTH);
  const widened = w > WIN_WIDTH;
  const [x, y] = mainWindow.getPosition();
  // when widening, keep the whole (now wider) window on-screen: if it would spill
  // past the right edge, slide it left just enough to fit. Otherwise the map area
  // (drawn to the right of the band) would land off-screen and look missing.
  let nx = x;
  if (widened) {
    const wa = screen.getDisplayMatching(mainWindow.getBounds()).workArea;
    if (x + w > wa.x + wa.width) nx = Math.max(wa.x, wa.x + wa.width - w);
  }
  // resizable is flipped on briefly: setBounds/setSize is ignored on a
  // non-resizable window on some platforms.
  mainWindow.setResizable(true);
  mainWindow.setBounds({ x: nx, y, width: w, height: winHeight });
  mainWindow.setResizable(false);
});

// --- セーブ/ロード: ユーザーデータ領域に JSON 1ファイルで永続化 (メインプロセスでIO) ---
const savePath = () => path.join(app.getPath('userData'), 'tbh-save.json');
function readSaveRaw() {
  try {
    return fs.readFileSync(savePath(), 'utf8');
  } catch (e) {
    return null; // 無ければ(初回)/読めなければ null → レンダラ側で新規ゲーム扱い
  }
}
function writeSaveAsync(json) {
  try {
    fs.writeFile(savePath(), json, 'utf8', (err) => { if (err) console.error('[save] write failed:', err); });
  } catch (e) {
    console.error('[save] write threw:', e); // IO保護: 失敗してもアプリは落とさない
  }
}
function writeSaveSync(json) {
  try {
    fs.writeFileSync(savePath(), json, 'utf8');
  } catch (e) {
    console.error('[save] sync write threw:', e);
  }
}
// 起動時の読み込み (同期: まだ描画前なのでフレームを止めない)。json文字列 or null を返す。
ipcMain.on('tbh:load-sync', (e) => { e.returnValue = readSaveRaw(); });
// 自動保存 (非同期: フレームを止めない)
ipcMain.on('tbh:save', (_e, json) => writeSaveAsync(json));
// 終了時保存 (同期: ウィンドウが閉じ切る前に確実に書き込む)
ipcMain.on('tbh:save-sync', (e, json) => { writeSaveSync(json); e.returnValue = true; });
// セーブデータのリセット (ファイル削除)。設定パネルの確認後に呼ばれる。
ipcMain.on('tbh:reset-save', (e) => {
  try { fs.unlinkSync(savePath()); } catch (_) { /* 無ければ何もしない */ }
  e.returnValue = true;
});

// quit from the in-app settings panel
ipcMain.on('tbh:quit', () => {
  app.quit();
});

app.whenReady().then(() => {
  createWindow();
  createTray();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// Keep running in the tray even when the window is closed.
app.on('window-all-closed', () => {
  // Intentionally do not quit; exit happens via the tray menu.
});
