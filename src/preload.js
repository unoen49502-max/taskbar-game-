const { contextBridge, ipcRenderer } = require('electron');

// Minimal bridge for the renderer: ask the main process to expand/collapse the
// band window. Kept tiny and explicit (contextIsolation is on).
contextBridge.exposeInMainWorld('tbh', {
  setExpanded: (expanded) => ipcRenderer.send('tbh:set-expanded', !!expanded),
  // manual window drag: remember the start position, then move by a delta
  dragStart: () => ipcRenderer.send('tbh:drag-start'),
  dragMove: (dx, dy) => ipcRenderer.send('tbh:drag-move', dx, dy),
});
