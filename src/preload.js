const { contextBridge, ipcRenderer } = require('electron');

// Minimal bridge: the renderer tells main whether the cursor is over a drawn
// (interactive) region, so main can toggle click-through for the transparent
// overlay. No window resizing/moving — the window is a fixed overlay.
contextBridge.exposeInMainWorld('tbh', {
  setIgnore: (ignore) => ipcRenderer.send('tbh:set-ignore', !!ignore),
});
