const { contextBridge, ipcRenderer } = require('electron');

// Minimal bridge: the renderer tells main whether the cursor is over a drawn
// (interactive) region, so main can toggle click-through for the transparent
// overlay. No window resizing/moving — the window is a fixed overlay.
contextBridge.exposeInMainWorld('tbh', {
  // dev override: start at a given stage (for verifying each biome)
  startStage: Number(process.env.TBH_STAGE) || 1,
  // dev: render only the background (hide units/HUD) to snapshot each biome
  bgOnly: !!process.env.TBH_BGSHOT,
  devParty: !!process.env.TBH_PARTY, // dev: force-release an ally for verification
  devSpecial: !!process.env.TBH_SPECIAL, // dev: grant role-change(special) accessories at start
  setIgnore: (ignore) => ipcRenderer.send('tbh:set-ignore', !!ignore),
  // drag the overlay by the band: main reads the real cursor, renderer ticks
  dragStart: () => ipcRenderer.send('tbh:drag-start'),
  dragMove: (dx, dy) => ipcRenderer.send('tbh:drag-move', dx, dy),
  dragEnd: () => ipcRenderer.send('tbh:drag-end'),
  // widen the window while the world-map is open so it sits beside the menu
  setWidth: (wide) => ipcRenderer.send('tbh:set-width', wide),
  // quit the whole app (from the settings panel)
  quit: () => ipcRenderer.send('tbh:quit'),
  // --- セーブ/ロード ---
  loadGameSync: () => { try { return ipcRenderer.sendSync('tbh:load-sync'); } catch (e) { return null; } },
  saveGame: (json) => ipcRenderer.send('tbh:save', json), // 自動保存(非同期)
  saveGameSync: (json) => { try { ipcRenderer.sendSync('tbh:save-sync', json); } catch (e) {} }, // 終了時(同期)
  resetSave: () => { try { return ipcRenderer.sendSync('tbh:reset-save'); } catch (e) { return false; } }, // セーブ削除(設定のリセット用)
});
