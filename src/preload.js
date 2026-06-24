const { contextBridge, ipcRenderer } = require('electron');

// Minimal bridge for the renderer: ask the main process to expand/collapse the
// band window. Kept tiny and explicit (contextIsolation is on).
contextBridge.exposeInMainWorld('tbh', {
  setExpanded: (expanded) => ipcRenderer.send('tbh:set-expanded', !!expanded),
  // manual window drag: main reads the real cursor; renderer just ticks
  dragStart: () => ipcRenderer.send('tbh:drag-start'),
  dragMove: () => ipcRenderer.send('tbh:drag-move'),
  dragEnd: () => ipcRenderer.send('tbh:drag-end'),
});
