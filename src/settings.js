/* TBH - settings panel (DOM overlay)
 *
 * A gear button parked just below the menu (☰) button at the band's left edge.
 * Opens a small dialog with a volume slider (drives Phaser's master volume, and
 * is remembered in localStorage) and a quit-game button (asks main to quit).
 * Mutually exclusive with the inventory menu via the shared 'tbh:openpanel'
 * event. Click-through for #settings/#settingsToggle is handled by inventory.js.
 */
(function (global) {
  const tbh = global.tbh || {};
  let open = false;
  let panel = null;
  let btn = null;

  function build() {
    btn = document.createElement('button');
    btn.id = 'settingsToggle';
    btn.textContent = '⚙';
    btn.title = 'せってい';
    btn.addEventListener('click', () => setOpen(!open));
    if (tbh.bgOnly) btn.style.display = 'none';
    document.body.appendChild(btn);

    panel = document.createElement('div');
    panel.id = 'settings';
    panel.innerHTML =
      '<div id="stHeader"><span>せってい</span><button id="stClose" title="閉じる">✕</button></div>' +
      '<div id="stBody">' +
      '<div class="stRow"><span class="stLabel">音量</span>' +
      '<input id="stVol" type="range" min="0" max="100" value="60">' +
      '<span id="stVolVal" class="stVolVal">60</span></div>' +
      '<button id="stReset" class="stQuit stDanger">セーブデータをリセット</button>' +
      '<button id="stQuit" class="stQuit">ゲームを終了</button>' +
      '</div>';
    document.body.appendChild(panel);
    panel.style.display = 'none';

    panel.querySelector('#stClose').addEventListener('click', () => setOpen(false));

    const vol = panel.querySelector('#stVol');
    const volVal = panel.querySelector('#stVolVal');
    const stored = global.localStorage && localStorage.getItem('tbh:vol');
    if (stored != null && stored !== '') vol.value = stored;
    volVal.textContent = vol.value;
    applyVolume(vol.value);
    vol.addEventListener('input', () => {
      volVal.textContent = vol.value;
      applyVolume(vol.value);
      if (global.localStorage) localStorage.setItem('tbh:vol', vol.value);
    });

    panel.querySelector('#stQuit').addEventListener('click', () => {
      if (tbh.quit) tbh.quit();
    });

    // セーブデータのリセット (破壊的なので確認ダイアログを挟む)。
    panel.querySelector('#stReset').addEventListener('click', () => {
      const doReset = () => {
        try { if (global.Save && global.Save.suspend) global.Save.suspend(); } catch (_) {} // 以降の自動/終了保存を止める
        try { if (tbh.resetSave) tbh.resetSave(); } catch (_) {}                              // セーブファイル削除
        try { if (global.localStorage) localStorage.removeItem('tbh:loop'); } catch (_) {}    // 放置モード等の進行系も消す
        try { global.location.reload(); } catch (_) {}                                        // 新規状態で再起動
      };
      if (global.ConfirmDialog) {
        global.ConfirmDialog.show({
          title: 'セーブデータをリセット',
          body: '入手した個体・欠片・装備・進行がすべて消えて最初からになります。<br>この操作は元に戻せません。',
          okLabel: 'リセットする', cancelLabel: 'やめる', onOk: doReset,
        });
      } else if (global.confirm && global.confirm('セーブデータをリセットしますか？（元に戻せません）')) {
        doReset();
      }
    });

    // close when another panel (the menu) opens
    global.addEventListener('tbh:openpanel', (e) => {
      if (e.detail !== 'settings') setOpen(false, true);
    });
  }

  // drive Phaser's master volume (harmless before any sound exists; ready for it)
  function applyVolume(v) {
    const g = global.TBHGame;
    if (g && g.sound) {
      try {
        g.sound.volume = Math.max(0, Math.min(1, Number(v) / 100));
      } catch (_) {}
    }
  }

  function setOpen(v, silent) {
    open = v;
    if (panel) panel.style.display = v ? 'flex' : 'none';
    if (v && !silent) global.dispatchEvent(new CustomEvent('tbh:openpanel', { detail: 'settings' }));
  }

  if (document.readyState !== 'loading') build();
  else document.addEventListener('DOMContentLoaded', build);
})(window);
