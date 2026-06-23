const { contextBridge, ipcRenderer } = require('electron');

// Minimal bridge for the renderer: ask the main process to expand/collapse the
// band window. Kept tiny and explicit (contextIsolation is on).
contextBridge.exposeInMainWorld('tbh', {
  setExpanded: (expanded) => ipcRenderer.send('tbh:set-expanded', !!expanded),
});
