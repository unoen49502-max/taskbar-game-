/* TBH - stage select (now a tab inside the unified menu panel)
 *
 * No longer owns a button/panel of its own. The menu (inventory.js) calls
 * StageSelect.render(listEl, onPick) when its ステージ tab is active; we draw
 * the biome-grouped stage tiles into listEl. Reached stages (<= maxReached) are
 * clickable and jump the battle scene there (window.TBHGame.goToStage); not-yet-
 * reached stages show a lock. onPick() fires after a jump so the menu can close.
 */
(function (global) {
  function render(listEl, onPick) {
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
        if (onPick) onPick();
      });
    });
  }

  global.StageSelect = { render };
})(window);
