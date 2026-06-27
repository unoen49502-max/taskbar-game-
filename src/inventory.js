/* TBH - STEP 4: inventory / 図鑑 UI (DOM) on a transparent overlay
 *
 * The window is a big transparent, click-through overlay (Taskbar-Hero style).
 * The inventory is just DOM drawn into the empty area above the band — opening
 * it shows the panel; it never resizes the window. A small hit-test watches the
 * cursor and tells main to enable mouse input only over drawn regions (band,
 * panel, button), so the transparent areas stay click-through to the desktop.
 */
(function (global) {
  const tbh = global.tbh || {};
  let expanded = false;
  let panel = null;
  let listEl = null;
  let toggleBtn = null;
  let currentTab = 'inv'; // 'inv' (items) | 'dex' (図鑑) | 'stage'
  let tipEl = null; // hover tooltip for items
  let statTimer = null; // refreshes the stats panel while the menu is open
  const GRID_MIN = 15; // pad the grid out to at least this many slots
  const PORTRAIT_COUNT = 6; // ../assets/portraits/may_1..N.png (waist-up cut-outs)

  // Show a random standing portrait on the menu's right edge (changes each open).
  function pickPortrait() {
    const img = panel && panel.querySelector('#menuPortrait');
    if (!img) return;
    const n = 1 + Math.floor(Math.random() * PORTRAIT_COUNT);
    img.src = '../assets/portraits/may_' + n + '.png';
  }

  function build() {
    // open/close button, floating in the transparent area above the band
    // single menu button, parked at the left edge inside the taskbar band
    toggleBtn = document.createElement('button');
    toggleBtn.id = 'invToggle';
    toggleBtn.textContent = '☰';
    toggleBtn.title = 'メニュー';
    toggleBtn.addEventListener('click', () => setExpanded(!expanded));
    if (tbh.bgOnly) toggleBtn.style.display = 'none'; // background-snapshot mode
    document.body.appendChild(toggleBtn);

    // one panel above the band: header, tabs (items / 図鑑 / ステージ), then the list
    panel = document.createElement('div');
    panel.id = 'inventory';
    panel.innerHTML =
      '<div id="invHeader"><span id="invTitle">インベントリ</span>' +
      '<button id="invClose" title="閉じる">✕</button></div>' +
      '<div id="invBody">' +
      '<div id="invMain">' +
      '<div id="invTabs">' +
      '<button class="invTab" data-tab="inv">インベントリ</button>' +
      '<button class="invTab" data-tab="dex">図鑑</button>' +
      '<button class="invTab" data-tab="stage">ステージ</button>' +
      '</div>' +
      '<div id="invList"></div>' +
      '</div>' +
      '<div id="invSide">' +
      '<img id="menuPortrait" alt="" draggable="false">' +
      '<div id="invEquip">' +
      '<div class="eqTitle">そうび</div>' +
      '<div class="eqSlots">' +
      '<div class="eqSlot empty" title="ぶき（みそうび）"><span class="eqHint">ぶき</span></div>' +
      '<div class="eqSlot empty" title="ぼうぐ（みそうび）"><span class="eqHint">ぼうぐ</span></div>' +
      '<div class="eqSlot empty" title="そうしょく（みそうび）"><span class="eqHint">かざり</span></div>' +
      '</div>' +
      '<div class="eqTitle">ステータス</div>' +
      '<div class="statRows">' +
      '<div class="statRow"><span class="statK">Lv</span><span class="statV" data-stat="level">-</span></div>' +
      '<div class="statRow"><span class="statK">HP</span><span class="statV" data-stat="hp">-</span></div>' +
      '<div class="statRow"><span class="statK">ATK</span><span class="statV" data-stat="atk">-</span></div>' +
      '<div class="statRow"><span class="statK">XP</span><span class="statV" data-stat="xp">-</span></div>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '</div>';
    document.body.appendChild(panel);
    listEl = panel.querySelector('#invList');
    // hover tooltip (appended to body so it can overflow the panel)
    tipEl = document.createElement('div');
    tipEl.id = 'invTip';
    tipEl.style.display = 'none';
    document.body.appendChild(tipEl);
    listEl.addEventListener('mouseover', (e) => {
      const slot = e.target.closest && e.target.closest('.invSlot[data-sp]');
      if (slot) showTip(slot.dataset.sp, slot.getBoundingClientRect());
    });
    listEl.addEventListener('mouseout', (e) => {
      const slot = e.target.closest && e.target.closest('.invSlot[data-sp]');
      if (slot && !slot.contains(e.relatedTarget)) hideTip();
    });
    panel.querySelector('#invClose').addEventListener('click', () => setExpanded(false));
    panel.querySelectorAll('.invTab').forEach((b) => {
      b.addEventListener('click', () => {
        currentTab = b.dataset.tab;
        render();
      });
    });

    bindClickThrough();
    bindBandDrag(document.getElementById('game'));
    // close this panel when another (stage select) opens
    global.addEventListener('tbh:openpanel', (e) => {
      if (e.detail !== 'inventory') setExpanded(false, true);
    });
    Collection.onChange(render);
    render();
    setExpanded(false);
    // the battle scene may finish loading after the menu is built; refresh the
    // open menu when it signals ready so the stage tab isn't stuck on 読み込み中.
    global.addEventListener('tbh:ready', () => {
      if (expanded) render();
    });
  }

  function setExpanded(v, silent) {
    expanded = v;
    panel.style.display = v ? 'flex' : 'none';
    toggleBtn.classList.toggle('open', v);
    if (v) {
      pickPortrait(); // a fresh random portrait each time the menu opens
      render(); // refresh (esp. the ステージ tab, which reads live game state)
      updateStats();
      if (!statTimer) statTimer = setInterval(updateStats, 700); // keep stats live
      if (!silent) global.dispatchEvent(new CustomEvent('tbh:openpanel', { detail: 'inventory' }));
    } else {
      hideTip();
      if (statTimer) {
        clearInterval(statTimer);
        statTimer = null;
      }
    }
  }

  // right-side panel: pull the player's live stats from the battle scene
  function updateStats() {
    const g = global.TBHGame;
    if (!g || !g.getPlayerStats || !panel) return;
    const s = g.getPlayerStats();
    const set = (k, v) => {
      const el = panel.querySelector('.statV[data-stat="' + k + '"]');
      if (el) el.textContent = v;
    };
    set('level', s.level);
    set('hp', s.hp + '/' + s.maxHp);
    set('atk', s.atk);
    set('xp', s.xp + '/' + s.xpToNext);
  }

  const ROLE_JP = {
    wall: '壁', physical: '物理', ailment: '状態異常', tank: 'タンク',
    support: '支援', magic: '魔法', allround: '万能',
  };

  // item description tooltip, shown on slot hover (name + rarity + role + desc,
  // and for released species the 全体ランク + 個体数 — confirms an individual exists)
  function showTip(id, rect) {
    if (!tipEl) return;
    const sp = Collection.speciesById ? Collection.speciesById(id) : Collection.SPECIES.find((x) => x.id === id);
    if (!sp) return;
    const have = Collection.shardsOf(sp.id);
    const released = Collection.isReleased(sp.id);
    const stars = '★'.repeat(sp.rarity) + '☆'.repeat(Math.max(0, 5 - sp.rarity));
    let html =
      '<div class="tipName">' + sp.name + '</div>' +
      '<div class="tipStars">' + stars + '</div>' +
      '<div class="tipDesc">' + (sp.desc || '') + '</div>' +
      '<div class="tipMeta">ロール: ' + (ROLE_JP[sp.role] || sp.role) + ' ・ ' + sp.family + '</div>';
    if (released) {
      const dep = Collection.isDeployed && Collection.isDeployed(sp.id);
      html += '<div class="tipMeta gold">なかま ×' + Collection.individualCount(sp.id) +
        ' ・ ランク ' + (Collection.bestRankOf(sp.id) || '-') + (dep ? ' ・ 編成中' : '') + '</div>';
      html += '<div class="tipMeta">' + (dep ? 'クリックで編成からはずす' : 'クリックで編成する') + '</div>';
    } else if (Collection.canRelease(sp.id)) {
      html += '<div class="tipMeta gold">カケラ ' + have + '/' + sp.shardsNeeded + ' ・ クリックで仲間に！</div>';
    } else {
      html += '<div class="tipMeta">カケラ ' + have + '/' + sp.shardsNeeded + '</div>';
    }
    tipEl.innerHTML = html;
    tipEl.style.display = 'block';
    const tr = tipEl.getBoundingClientRect();
    let left = rect.left + rect.width / 2 - tr.width / 2;
    let top = rect.top - tr.height - 8;
    left = Math.max(4, Math.min(left, window.innerWidth - tr.width - 4));
    if (top < 4) top = rect.bottom + 8; // flip below if there's no room above
    tipEl.style.left = left + 'px';
    tipEl.style.top = top + 'px';
  }
  function hideTip() {
    if (tipEl) tipEl.style.display = 'none';
  }

  // Click-through hit-test: main forwards mouse-move events even while ignoring
  // them, so on every move we check whether the cursor is over a drawn region
  // and flip click-through accordingly. Only the band, panel and button take
  // input; everywhere else stays transparent + click-through to the desktop.
  function bindClickThrough() {
    const SELECTOR = '#game, #inventory, #invToggle, #mapwindow, #settings, #settingsToggle, #loopToggle';
    let ignoring = null; // unknown until first move
    const apply = (x, y) => {
      const el = document.elementFromPoint(x, y);
      const overUI = !!(el && el.closest(SELECTOR));
      const wantIgnore = !overUI;
      if (wantIgnore !== ignoring) {
        ignoring = wantIgnore;
        if (tbh.setIgnore) tbh.setIgnore(wantIgnore);
      }
    };
    window.addEventListener('mousemove', (e) => apply(e.clientX, e.clientY));
    // also re-check after a click (the panel may have just opened/closed)
    window.addEventListener('mouseup', (e) => apply(e.clientX, e.clientY));
  }

  // Left-press the band to grab and move the whole overlay. Pointer capture
  // keeps the move ticks coming even as the window slides under the cursor;
  // main does the actual move from the real cursor position.
  function bindBandDrag(el) {
    if (!el) return;
    let drag = null;
    const end = () => {
      if (!drag) return;
      try {
        el.releasePointerCapture(drag.id);
      } catch (_) {}
      drag = null;
      if (tbh.dragEnd) tbh.dragEnd();
    };
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      drag = { id: e.pointerId };
      try {
        el.setPointerCapture(e.pointerId);
      } catch (_) {}
      if (tbh.dragStart) tbh.dragStart();
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      // Safety: if the primary button is no longer held (e.g. the pointerup was
      // lost crossing monitors), stop — otherwise the window would keep
      // following the cursor as if still grabbed.
      if ((e.buttons & 1) === 0) {
        end();
        return;
      }
      if (tbh.dragMove) tbh.dragMove(e.movementX, e.movementY);
    });
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
    // a final backstop: any button-release anywhere ends a stuck drag
    window.addEventListener('pointerup', end);
    window.addEventListener('blur', end);
  }

  function thumb(sp, extra) {
    return '<img class="slotThumb" src="' + sp.thumb + '" alt="" draggable="false"' + (extra || '') + '>';
  }
  function pad(html, count) {
    for (let i = count; i < GRID_MIN; i++) html += '<div class="invSlot empty"></div>';
    return html;
  }

  function render() {
    if (!listEl) return;
    // tab highlight + title
    panel.querySelectorAll('.invTab').forEach((b) => b.classList.toggle('on', b.dataset.tab === currentTab));
    const titleEl = panel.querySelector('#invTitle');
    if (titleEl)
      titleEl.textContent =
        currentTab === 'dex' ? '図鑑' : currentTab === 'stage' ? 'ステージ' : 'インベントリ';

    // ステージ tab: an area picker. Choosing an area closes the menu and opens
    // the tall world-map window (StageSelect owns that window).
    if (currentTab === 'stage') {
      listEl.classList.remove('grid');
      // keep the menu open: the map window opens beside it (battle + menu on the
      // left, map on the right), so no close callback is passed
      if (global.StageSelect) global.StageSelect.renderItems(listEl);
      return;
    }

    listEl.classList.add('grid');
    if (currentTab === 'dex') renderDex();
    else renderInventory();
  }

  // 図鑑: every species. 欠片が貯まったら「解放」(gold glow→click)で仲間化。
  // 仲間化済みは ★レアリティ＋全体ランク表示、クリックで編成 ON/OFF (最大3)。
  function renderDex() {
    let html = '';
    let n = 0;
    for (const sp of Collection.SPECIES) {
      const have = Collection.shardsOf(sp.id);
      const need = sp.shardsNeeded;
      const released = Collection.isReleased(sp.id);
      const ready = Collection.canRelease(sp.id);
      const deployed = Collection.isDeployed && Collection.isDeployed(sp.id);
      const rank = Collection.bestRankOf(sp.id);
      const cls =
        'invSlot' + (released ? ' done' : '') + (ready ? ' ready' : '') + (deployed ? ' deployed' : '');
      const badge = released
        ? '<span class="slotBadge rarity">★' + Collection.rarityOf(sp.id) + '</span>'
        : '<span class="slotBadge">' + Math.min(have, need) + '/' + need + '</span>';
      const rankTag = released && rank ? '<span class="slotTag done">' + rank + '</span>' : '';
      const readyTag = ready ? '<span class="slotTag ready">解放</span>' : '';
      const partyTag = deployed ? '<span class="slotTag party">編成</span>' : '';
      html += '<div class="' + cls + '" data-sp="' + sp.id + '">' +
        thumb(sp) + badge + rankTag + readyTag + partyTag + '</div>';
      n++;
    }
    listEl.innerHTML = pad(html, n);
    listEl.querySelectorAll('.invSlot[data-sp]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.dataset.sp;
        if (Collection.canRelease(id)) Collection.release(id); // 欠片で仲間化
        else if (Collection.isReleased(id)) Collection.toggleDeploy(id); // 編成 ON/OFF
        render();
      });
    });
  }

  // インベントリ: owned カケラ as item stacks (thumbnail + count), padded with empties
  function renderInventory() {
    let html = '';
    let n = 0;
    for (const sp of Collection.SPECIES) {
      const have = Collection.shardsOf(sp.id);
      if (have <= 0) continue;
      html += '<div class="invSlot" data-sp="' + sp.id + '">' + thumb(sp) +
        '<span class="slotBadge">×' + have + '</span></div>';
      n++;
    }
    listEl.innerHTML = pad(html, n);
  }

  if (document.readyState !== 'loading') build();
  else document.addEventListener('DOMContentLoaded', build);
})(window);
