const { app, BrowserWindow, Tray, Menu, screen, nativeImage, ipcMain } = require('electron');
const path = require('path');

const WIN_WIDTH = 800;
const WIN_HEIGHT = 120; // collapsed band height
const EXPANDED_HEIGHT = 340; // band + inventory panel (panel = 220)
const TASKBAR_MARGIN = 48; // gap above the OS taskbar

let mainWindow = null;
let tray = null;

function createWindow() {
  const primary = screen.getPrimaryDisplay();
  const { width: screenW, height: screenH } = primary.workAreaSize;
  const workArea = primary.workArea;

  // Centered horizontally, sitting just above the taskbar at the bottom.
  const x = Math.round(workArea.x + (screenW - WIN_WIDTH) / 2);
  const y = Math.round(workArea.y + screenH - WIN_HEIGHT - TASKBAR_MARGIN);

  mainWindow = new BrowserWindow({
    width: WIN_WIDTH,
    height: WIN_HEIGHT,
    x,
    y,
    frame: false,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    transparent: false,
    movable: true,
    backgroundColor: '#0d2229', // avoid a white flash when the window resizes
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.loadFile(path.join(__dirname, 'index.html'));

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

// Renderer asks to expand/collapse the band. Resize from the bottom edge so
// the band stays pinned to the bottom of the screen and the panel grows upward.
ipcMain.on('tbh:set-expanded', (_event, expanded) => {
  if (!mainWindow) return;
  const b = mainWindow.getBounds();
  const bottom = b.y + b.height;
  const h = expanded ? EXPANDED_HEIGHT : WIN_HEIGHT;
  mainWindow.setBounds({ x: b.x, y: bottom - h, width: b.width, height: h });
});

// Manual window drag from the band. The renderer only signals start/move/end;
// we read the REAL cursor position here (robust against renderer coordinate
// quirks and the window sliding under the pointer) and keep the grab offset.
let dragOffset = null;
ipcMain.on('tbh:drag-start', () => {
  if (!mainWindow) return;
  const c = screen.getCursorScreenPoint();
  const [x, y] = mainWindow.getPosition();
  dragOffset = { dx: c.x - x, dy: c.y - y };
});
ipcMain.on('tbh:drag-move', () => {
  if (!mainWindow || !dragOffset) return;
  const c = screen.getCursorScreenPoint();
  mainWindow.setPosition(c.x - dragOffset.dx, c.y - dragOffset.dy);
});
ipcMain.on('tbh:drag-end', () => {
  dragOffset = null;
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
