/* TBH - stage select: an idle-game style WORLD MAP (a tab inside the menu)
 *
 * No longer owns a button/panel. The menu (inventory.js) calls
 * StageSelect.render(listEl, onPick) when its ステージ tab is active and we draw
 * a vertical, serpentine trail of stage nodes over a map texture — the classic
 * "地図の上にマス" layout. Each node is labelled biome-substage (e.g. "3-2").
 * Reached stages (<= maxReached) are clickable and jump the battle scene there
 * (window.TBHGame.goToStage); not-yet-reached stages show a lock. onPick() fires
 * after a jump so the menu can close.
 */
(function (global) {
  // map geometry
  const TOP = 34; // px above the first node
  const BOTTOM = 26; // px below the last node
  const V = 50; // vertical spacing between consecutive nodes
  const R = 17; // node radius (half of the 34px circle)
  const MARGIN = 16; // keep nodes this far from the side walls

  function render(listEl, onPick) {
    if (!listEl) return;
    const g = global.TBHGame;
    if (!g || !g.getStageInfo) {
      listEl.innerHTML = '<div class="ssNote">読み込み中…</div>';
      return;
    }
    const info = g.getStageInfo();
    const perMap = info.perMap;
    const total = info.mapNames.length * perMap;

    // shell first, so we can measure the available width for the serpentine
    listEl.innerHTML = '<div class="ssMap"></div>';
    const map = listEl.querySelector('.ssMap');
    const W = map.clientWidth || 300;
    const cx = W / 2;
    // weave often enough that the zig-zag reads inside the short viewport, but
    // keep clear of the side walls so the biome tags fit
    const amp = Math.min(cx - R - MARGIN, W * 0.34);

    // node centres along a sine wave running top -> bottom
    const pts = [];
    for (let i = 0; i < total; i++) {
      pts.push({ x: cx + amp * Math.sin(i * 0.8), y: TOP + i * V });
    }
    const H = TOP + (total - 1) * V + BOTTOM;

    // trail (dashed path through every node centre), drawn behind the nodes
    let d = '';
    for (let i = 0; i < pts.length; i++) d += (i ? ' L ' : 'M ') + pts[i].x.toFixed(1) + ' ' + pts[i].y.toFixed(1);
    let html =
      '<svg class="ssTrail" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' +
      '<path d="' + d + '"/></svg>';

    // biome name tags (at each biome's first node) + the stage nodes
    let curY = null;
    for (let i = 0; i < total; i++) {
      const n = i + 1;
      const bi = Math.floor(i / perMap); // 0-based biome
      const sub = (i % perMap) + 1; // 1..perMap
      const label = bi + 1 + '-' + sub; // e.g. "3-2"
      const p = pts[i];
      const reached = n <= info.maxReached;
      const isCur = n === info.current;
      if (isCur) curY = p.y;

      if (sub === 1) {
        // biome banner — a centred "region label" sitting just above the first
        // node of each biome (nodes z-index above it if they ever overlap)
        html +=
          '<div class="ssTag" style="top:' + (p.y - V * 0.5) + 'px">' +
          (bi + 1) + '. ' + info.mapNames[bi] + '</div>';
      }

      const cls = 'ssNode' + (isCur ? ' cur' : '') + (reached ? '' : ' locked');
      const style = 'left:' + p.x.toFixed(1) + 'px;top:' + p.y.toFixed(1) + 'px';
      if (reached) {
        html += '<button class="' + cls + '" style="' + style + '" data-n="' + n + '" title="STAGE ' + label + '">' + label + '</button>';
      } else {
        html += '<span class="' + cls + '" style="' + style + '" title="未到達">🔒</span>';
      }
    }

    map.style.height = H + 'px';
    map.innerHTML = html;

    map.querySelectorAll('button.ssNode').forEach((b) => {
      b.addEventListener('click', () => {
        if (global.TBHGame) global.TBHGame.goToStage(parseInt(b.dataset.n, 10));
        if (onPick) onPick();
      });
    });

    // centre the current stage in the scroll viewport
    if (curY != null) listEl.scrollTop = Math.max(0, curY - listEl.clientHeight / 2);
  }

  global.StageSelect = { render };
})(window);
