/* TBH - stage select UI (DOM panel on the transparent overlay)
 *
 * Lists every stage grouped by biome. Reached stages (<= maxReached) are
 * clickable and jump the battle scene there (window.TBHGame.goToStage); not-yet-
 * reached stages show a lock. Mutually exclusive with the inventory panel via a
 * 'tbh:openpanel' event.
 */
(function (global) {
  let open = false;
  let panel = null;
  let listEl = null;
  let toggleBtn = null;

  function build() {
    toggleBtn = document.createElement('button');
    toggleBtn.id = 'stageToggle';
    toggleBtn.textContent = '🗺 ステージ';
    toggleBtn.title = 'ステージセレクト';
    toggleBtn.addEventListener('click', () => setOpen(!open));
    document.body.appendChild(toggleBtn);

    panel = document.createElement('div');
    panel.id = 'stageselect';
    panel.innerHTML =
      '<div id="ssHeader"><span>ステージセレクト</span><button id="ssClose" title="閉じる">✕</button></div>' +
      '<div id="ssList"></div>';
    document.body.appendChild(panel);
    listEl = panel.querySelector('#ssList');
    panel.querySelector('#ssClose').addEventListener('click', () => setOpen(false));

    // close when another panel (e.g. inventory) opens
    global.addEventListener('tbh:openpanel', (e) => {
      if (e.detail !== 'stageselect') setOpen(false, true);
    });
    setOpen(false);
  }

  function setOpen(v, silent) {
    open = v;
    panel.style.display = v ? 'flex' : 'none';
    toggleBtn.textContent = v ? '🗺 とじる' : '🗺 ステージ';
    if (v) {
      if (!silent) global.dispatchEvent(new CustomEvent('tbh:openpanel', { detail: 'stageselect' }));
      render();
    }
  }

  function render() {
    if (!listEl) return;
    const g = global.TBHGame;
    if (!g || !g.getStageInfo) {
      listEl.innerHTML = '<div class="ssNote">読み込み中…</div>';
      return;
    }
    const info = g.getStageInfo();
    let html = '';
    for (let mi = 0; mi < info.mapNames.length; mi++) {
      const start = mi * info.perMap + 1;
      html += '<div class="ssGroup"><div class="ssBiome">' + info.mapNames[mi] + '</div><div class="ssStages">';
      for (let s = start; s < start + info.perMap; s++) {
        const reached = s <= info.maxReached;
        const cur = s === info.current ? ' cur' : '';
        if (reached) html += '<button class="ssStage' + cur + '" data-n="' + s + '">' + s + '</button>';
        else html += '<span class="ssStage locked">🔒</span>';
      }
      html += '</div></div>';
    }
    listEl.innerHTML = html;
    listEl.querySelectorAll('button.ssStage').forEach((b) => {
      b.addEventListener('click', () => {
        if (global.TBHGame) global.TBHGame.goToStage(parseInt(b.dataset.n, 10));
        setOpen(false);
      });
    });
  }

  if (document.readyState !== 'loading') build();
  else document.addEventListener('DOMContentLoaded', build);
})(window);
