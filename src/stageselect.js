/* TBH - stage select: an area picker (inside the menu) that opens a tall
 * idle-game WORLD MAP in its own window.
 *
 * Two layers:
 *  1) StageSelect.renderItems(listEl, closeMenu) — the menu's ステージ tab shows
 *     a list of biome "areas" (name + mini-map thumbnail + progress). Picking a
 *     reached area closes the menu and opens the map window focused there.
 *  2) The map window (#mapwindow) — a tall, vertical popup drawing every stage as
 *     a node on a serpentine trail, each biome section backed by its own map
 *     graphic. Nodes are labelled biome-substage (e.g. "3-2"); reached ones jump
 *     the battle scene (window.TBHGame.goToStage); locked ones show a lock.
 */
(function (global) {
  // serpentine geometry
  const TOP = 40;
  const BOTTOM = 30;
  const V = 52; // vertical spacing between nodes
  const R = 18; // node radius
  const MARGIN = 16; // clearance from the side walls

  let win = null; // the map window element (created lazily)

  function info() {
    const g = global.TBHGame;
    return g && g.getStageInfo ? g.getStageInfo() : null;
  }

  // ---- menu tab: area picker -------------------------------------------------
  function renderItems(listEl, closeMenu) {
    if (!listEl) return;
    const inf = info();
    if (!inf) {
      listEl.innerHTML = '<div class="ssNote">読み込み中…</div>';
      return;
    }
    const counts = inf.mapStageCounts || inf.mapNames.map(() => inf.perMap); // 背景ごとの可変ステージ数(旧固定perMapへフォールバック)
    const starts = []; { let a = 0; for (let i = 0; i < counts.length; i++) { starts.push(a); a += counts[i]; } } // 各背景の開始(0-based=stage-1)
    let html = '<div class="ssDiff">難易度: ' + (inf.difficultyName || 'ノーマル') + '</div><div class="ssAreas">';
    for (let bi = 0; bi < inf.mapNames.length; bi++) {
      const cnt = counts[bi];
      const first = starts[bi] + 1;
      const reached = first <= inf.maxReached;
      const cleared = Math.max(0, Math.min(cnt, inf.maxReached - starts[bi]));
      const hasCur = inf.current >= first && inf.current < first + cnt;
      const tile = "url('../assets/ui/mapbg_" + bi + ".png')";
      if (reached) {
        html +=
          '<button class="ssArea' + (hasCur ? ' cur' : '') + '" data-bi="' + bi + '">' +
          '<span class="ssAreaThumb" style="background-image:' + tile + '"></span>' +
          '<span class="ssAreaText"><span class="ssAreaName">' + inf.mapNames[bi] + '</span>' +
          '<span class="ssAreaSub">エリア ' + (bi + 1) + ' ・ ' + cleared + '/' + cnt + '</span></span>' +
          (hasCur ? '<span class="ssAreaTag">現在</span>' : '') +
          '</button>';
      } else {
        html +=
          '<span class="ssArea locked">' +
          '<span class="ssAreaThumb locked"></span>' +
          '<span class="ssAreaText"><span class="ssAreaName">？？？</span>' +
          '<span class="ssAreaSub">エリア ' + (bi + 1) + '</span></span>' +
          '<span class="ssAreaLock">🔒</span></span>';
      }
    }
    html += '</div>';
    listEl.innerHTML = html;
    listEl.querySelectorAll('button.ssArea').forEach((b) => {
      b.addEventListener('click', () => {
        const bi = parseInt(b.dataset.bi, 10);
        if (closeMenu) closeMenu();
        openMap(bi);
      });
    });
  }

  // ---- the tall world-map window --------------------------------------------
  function ensureWindow() {
    if (win) return;
    win = document.createElement('div');
    win.id = 'mapwindow';
    win.innerHTML =
      '<div id="mwHeader"><span id="mwTitle">ワールドマップ</span>' +
      '<button id="mwClose" title="閉じる">✕</button></div>' +
      '<div id="mwScroll"></div>';
    document.body.appendChild(win);
    win.querySelector('#mwClose').addEventListener('click', closeMap);
    win.style.display = 'none';
  }

  function openMap(focusBi) {
    ensureWindow();
    if (global.FuseWindow && global.FuseWindow.close) global.FuseWindow.close(); // 合成窓とは排他
    if (global.InheritWindow && global.InheritWindow.close) global.InheritWindow.close();
    if (global.MergeWindow && global.MergeWindow.close) global.MergeWindow.close(); // 合体窓とも排他
    win.style.display = 'flex';
    if (global.tbh && global.tbh.setWidth) global.tbh.setWidth(true); // widen window

    const inf = info();
    if (inf && win.querySelector('#mwTitle')) {
      const dif = inf.difficulty > 0 ? '【' + inf.difficultyName + '】' : '';
      win.querySelector('#mwTitle').textContent = dif + (inf.mapNames[focusBi] || 'ワールドマップ');
    }
    renderMap(win.querySelector('#mwScroll'), focusBi);
  }

  function closeMap() {
    if (win) win.style.display = 'none';
    if (global.tbh && global.tbh.setWidth) global.tbh.setWidth(false); // restore width
  }

  function renderMap(scrollEl, focusBi) {
    const inf = info();
    if (!scrollEl || !inf) return;
    const biomes = inf.mapNames.length;
    const counts = inf.mapStageCounts || inf.mapNames.map(() => inf.perMap); // 背景ごとの可変ステージ数
    const total = inf.total; // 1周のステージ数(=Σcounts=45)
    const starts = []; { let a = 0; for (let i = 0; i < counts.length; i++) { starts.push(a); a += counts[i]; } } // 各背景の開始(0-based)
    const biomeOf = (i) => { for (let b = 0; b < counts.length; b++) if (i < starts[b] + counts[b]) return b; return counts.length - 1; }; // 0-based stage index → 背景

    scrollEl.innerHTML = '<div class="ssMap"></div>';
    const map = scrollEl.querySelector('.ssMap');
    const W = map.clientWidth || 280;
    const cx = W / 2;
    const amp = Math.min(cx - R - MARGIN, W * 0.34);

    const pts = [];
    for (let i = 0; i < total; i++) pts.push({ x: cx + amp * Math.sin(i * 0.8), y: TOP + i * V });
    const H = TOP + (total - 1) * V + BOTTOM;

    let html = '';
    // per-biome background bands (each its own map graphic), contiguous top->bottom
    for (let bi = 0; bi < biomes; bi++) {
      const top = bi === 0 ? 0 : TOP + (starts[bi] - 0.5) * V;
      const bot = bi === biomes - 1 ? H : TOP + (starts[bi] + counts[bi] - 0.5) * V;
      html +=
        '<div class="ssBand" style="top:' + top + 'px;height:' + (bot - top) + 'px;' +
        "background-image:linear-gradient(rgba(8,16,14,.36),rgba(8,16,14,.36))," +
        "url('../assets/ui/mapbg_" + bi + ".png')\"></div>";
    }

    // dashed trail through every node centre
    let d = '';
    for (let i = 0; i < pts.length; i++)
      d += (i ? ' L ' : 'M ') + pts[i].x.toFixed(1) + ' ' + pts[i].y.toFixed(1);
    html +=
      '<svg class="ssTrail" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' +
      '<path d="' + d + '"/></svg>';

    // biome region tags + stage nodes
    let curY = null;
    const focusY = TOP + (starts[focusBi] + Math.floor(counts[focusBi] / 2)) * V;
    for (let i = 0; i < total; i++) {
      const n = i + 1;
      const bi = biomeOf(i);
      const sub = i - starts[bi] + 1;
      const label = bi + 1 + '-' + sub;
      const p = pts[i];
      const reached = n <= inf.maxReached;
      const isCur = n === inf.current;
      if (isCur) curY = p.y;
      if (sub === 1) {
        // hide the biome name until its first stage has been reached
        const tagName = reached ? bi + 1 + '. ' + inf.mapNames[bi] : '？？？';
        html += '<div class="ssTag" style="top:' + (p.y - V * 0.5) + 'px">' + tagName + '</div>';
      }
      const cls = 'ssNode' + (isCur ? ' cur' : '') + (reached ? '' : ' locked');
      const style = 'left:' + p.x.toFixed(1) + 'px;top:' + p.y.toFixed(1) + 'px';
      if (reached)
        html += '<button class="' + cls + '" style="' + style + '" data-n="' + n + '" title="STAGE ' + label + '">' + label + '</button>';
      else html += '<span class="' + cls + '" style="' + style + '" title="未到達">🔒</span>';
    }

    map.style.height = H + 'px';
    map.innerHTML = html;

    map.querySelectorAll('button.ssNode').forEach((b) => {
      b.addEventListener('click', () => {
        if (global.TBHGame) global.TBHGame.goToStage(parseInt(b.dataset.n, 10));
        closeMap();
      });
    });

    // open scrolled to the current stage if it's in the focused area, else to
    // the middle of the focused area
    const target = curY != null && Math.abs(curY - focusY) < counts[focusBi] * V ? curY : focusY;
    scrollEl.scrollTop = Math.max(0, target - scrollEl.clientHeight / 2);
  }

  global.StageSelect = { renderItems, openMap, closeMap };
})(window);
