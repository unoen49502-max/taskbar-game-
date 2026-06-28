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
  let currentTab = 'inv'; // 'inv' (items) | 'party' (仲間) | 'dex' (図鑑) | 'stage'
  let equipSlot = null; // 装備タブで「スロット選択中」のスロット (weapon/armor/accessory)。null=一覧
  let tipEl = null; // hover tooltip for items
  let statTimer = null; // refreshes the stats panel while the menu is open
  const GRID_MIN = 15; // pad the grid out to at least this many slots
  const PORTRAIT_COUNT = 6; // ../assets/portraits/may_1..N.png (waist-up cut-outs)
  const MAIN_PORTRAIT_RATE = 0.7; // may_g がメイン立ち絵 (約70%で表示)

  // Show a standing portrait on the menu's right edge (changes each open).
  // may_g を基本(約70%)に、残りは may_1..6 からランダムで出す。
  function pickPortrait() {
    const img = panel && panel.querySelector('#menuPortrait');
    if (!img) return;
    if (Math.random() < MAIN_PORTRAIT_RATE) {
      img.src = '../assets/portraits/may_g.png';
    } else {
      const n = 1 + Math.floor(Math.random() * PORTRAIT_COUNT);
      img.src = '../assets/portraits/may_' + n + '.png';
    }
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
      '<button class="invTab" data-tab="party">仲間</button>' +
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
      '<div class="eqSlot empty" data-eqslot="weapon" title="ぶき"><span class="eqHint">ぶき</span></div>' +
      '<div class="eqSlot empty" data-eqslot="armor" title="ぼうぐ"><span class="eqHint">ぼうぐ</span></div>' +
      '<div class="eqSlot empty" data-eqslot="accessory" title="かざり"><span class="eqHint">かざり</span></div>' +
      '</div>' +
      '<div class="eqTitle">ステータス</div>' +
      '<div class="statRows">' +
      '<div class="statRow"><span class="statK">Lv</span><span class="statV" data-stat="level">-</span></div>' +
      '<div class="statRow"><span class="statK">HP</span><span class="statV" data-stat="hp">-</span></div>' +
      '<div class="statRow"><span class="statK">物攻</span><span class="statV" data-stat="atk">-</span></div>' +
      '<div class="statRow"><span class="statK">物防</span><span class="statV" data-stat="def">-</span></div>' +
      '<div class="statRow"><span class="statK">魔攻</span><span class="statV" data-stat="magic">-</span></div>' +
      '<div class="statRow"><span class="statK">魔防</span><span class="statV" data-stat="magicRes">-</span></div>' +
      '<div class="statRow"><span class="statK">攻速</span><span class="statV" data-stat="atkSpd">-</span></div>' +
      '<div class="statRow"><span class="statK">クリ率</span><span class="statV" data-stat="critRate">-</span></div>' +
      '<div class="statRow"><span class="statK">クリ倍率</span><span class="statV" data-stat="critDmg">-</span></div>' +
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
      const u = e.target.closest && e.target.closest('.invSlot[data-uid]');
      if (u) {
        showPartyTip(u.dataset.uid, u.getBoundingClientRect());
        return;
      }
      const slot = e.target.closest && e.target.closest('.invSlot[data-sp]');
      if (slot) showTip(slot.dataset.sp, slot.getBoundingClientRect());
    });
    listEl.addEventListener('mouseout', (e) => {
      const slot = e.target.closest && e.target.closest('.invSlot[data-sp],.invSlot[data-uid]');
      if (slot && !slot.contains(e.relatedTarget)) hideTip();
    });
    panel.querySelector('#invClose').addEventListener('click', () => setExpanded(false));
    panel.querySelectorAll('.invTab').forEach((b) => {
      b.addEventListener('click', () => {
        currentTab = b.dataset.tab;
        equipSlot = null; // タブ切替で装備の選択状態を解除
        render();
      });
    });
    // メインキャラの装備スロット: クリックでそのスロットの装着候補一覧へ。ホバーで装備中の詳細。
    panel.querySelectorAll('.eqSlot[data-eqslot]').forEach((el) => {
      el.addEventListener('click', () => {
        const slot = el.dataset.eqslot;
        equipSlot = equipSlot === slot ? null : slot; // 同じスロット再クリックで解除(トグル)
        currentTab = 'inv';
        render();
      });
      el.addEventListener('mouseover', () => {
        const it = global.Equipment && global.Equipment.getEquipped(el.dataset.eqslot);
        if (it) showEquipTip(it.id, el.getBoundingClientRect());
      });
      el.addEventListener('mouseout', (e) => { if (!el.contains(e.relatedTarget)) hideTip(); });
    });

    bindClickThrough();
    bindBandDrag(document.getElementById('game'));
    // close this panel when another (stage select) opens
    global.addEventListener('tbh:openpanel', (e) => {
      if (e.detail !== 'inventory') setExpanded(false, true);
    });
    Collection.onChange(render);
    if (global.Equipment) global.Equipment.onChange(render); // 装備ドロップで一覧を更新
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
      // keep the right-side stats live and tick the 仲間 switch cooldown
      if (!statTimer) statTimer = setInterval(() => { updateStats(); tickParty(); }, 300);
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
    set('def', s.def);
    set('magic', s.magic);
    set('magicRes', s.magicRes);
    set('atkSpd', s.atkSpd + '/秒');
    set('critRate', s.critRate + '%');
    set('critDmg', '×' + (s.critDmg / 100).toFixed(2));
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
      '<div class="tipDesc">' + (sp.desc || '') + '</div>';
    // 設計書タグ (family/role) は未割り当て(null)なら表示しない
    const tags = [];
    if (sp.role) tags.push('ロール: ' + (ROLE_JP[sp.role] || sp.role));
    if (sp.family) tags.push(sp.family);
    if (tags.length) html += '<div class="tipMeta">' + tags.join(' ・ ') + '</div>';
    if (Collection.canRelease(sp.id)) {
      html += '<div class="tipMeta gold">カケラ ' + have + '/' + sp.shardsNeeded + ' ・ クリックで仲間に！</div>';
    } else {
      html += '<div class="tipMeta">カケラ ' + have + '/' + sp.shardsNeeded + '</div>';
    }
    if (released) {
      html += '<div class="tipMeta gold">なかま ×' + Collection.individualCount(sp.id) +
        ' ・ ランク ' + (Collection.bestRankOf(sp.id) || '-') + '</div>' +
        '<div class="tipMeta">編成は「仲間」タブから</div>';
    }
    tipEl.innerHTML = html;
    placeTip(rect);
  }
  // 仲間タブ: 個体ごとのツールチップ (Lv / ステータス / スキル / 編成状態)
  function showPartyTip(uid, rect) {
    if (!tipEl) return;
    const ind = Collection.indByUid(uid);
    if (!ind) return;
    const sp = Collection.speciesById(ind.speciesId);
    if (!sp) return;
    const st = Collection.statsOf(ind);
    const dep = Collection.isDeployedUid(uid);
    const slot = Collection.partySlot(uid);
    const html =
      '<div class="tipName">' + sp.name + ' <span class="tipNo">No.' + ind.num + '</span></div>' +
      '<div class="tipMeta">Lv ' + ind.level + ' ・ ランク ' + (ind.rank || '-') + '</div>' +
      '<div class="tipStatGrid">' +
      '<span class="statK">HP</span><span>' + st.hp + '</span>' +
      '<span class="statK">物攻</span><span>' + st.atk + '</span>' +
      '<span class="statK">物防</span><span>' + st.def + '</span>' +
      '<span class="statK">魔攻</span><span>' + st.magic + '</span>' +
      '<span class="statK">魔防</span><span>' + st.magicRes + '</span>' +
      '<span class="statK">移動</span><span>' + st.moveSpd + '</span>' +
      '<span class="statK">攻速</span><span>' + st.atkSpd + '</span>' +
      '<span class="statK">クリ</span><span>' + st.critRate + '% ×' + (st.critDmg / 100).toFixed(2) + '</span>' +
      '</div>' +
      '<div class="tipMeta">スキル: （未実装）</div>' +
      (cdSeconds() > 0
        ? '<div class="tipMeta">編成 ' + (dep ? slot + '番' : '外') +
          ' ・ 切り替えCT ' + (cdSeconds() / 1000).toFixed(1) + '秒'
        : '<div class="tipMeta gold">' + (dep ? '編成 ' + slot + '番 ・ クリックではずす' : 'クリックで編成する')) +
      '</div>';
    tipEl.innerHTML = html;
    placeTip(rect);
  }
  function placeTip(rect) {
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
    updateEquipSlots(); // 右パネルの装備スロット表示を最新化
    // tab highlight + title
    panel.querySelectorAll('.invTab').forEach((b) => b.classList.toggle('on', b.dataset.tab === currentTab));
    const titleEl = panel.querySelector('#invTitle');
    if (titleEl)
      titleEl.textContent =
        currentTab === 'dex' ? '図鑑' : currentTab === 'stage' ? 'ステージ'
        : currentTab === 'party' ? '仲間' : 'インベントリ';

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
    else if (currentTab === 'party') renderParty();
    else renderInventory();
  }

  // 図鑑: 遭遇した種族だけ載る。欠片が貯まったら「解放」(gold glow→click)で仲間化
  // (同種を何体でも)。編成は「仲間」タブで個体ごとに行う。
  function renderDex() {
    let html = '';
    let n = 0;
    for (const sp of Collection.SPECIES) {
      if (!Collection.isSeen(sp.id)) continue; // 未遭遇は非表示
      const have = Collection.shardsOf(sp.id);
      const need = sp.shardsNeeded;
      const released = Collection.isReleased(sp.id);
      const ready = Collection.canRelease(sp.id);
      const count = Collection.individualCount(sp.id);
      const rank = Collection.bestRankOf(sp.id);
      const cls = 'invSlot' + (released ? ' done' : '') + (ready ? ' ready' : '');
      const badge = released
        ? '<span class="slotBadge rarity">★' + Collection.rarityOf(sp.id) + '</span>'
        : '<span class="slotBadge">' + Math.min(have, need) + '/' + need + '</span>';
      const rankTag = released && rank ? '<span class="slotTag done">' + rank + '</span>' : '';
      const readyTag = ready ? '<span class="slotTag ready">解放</span>' : '';
      const countTag = count > 1 ? '<span class="slotTag party">×' + count + '</span>' : '';
      html += '<div class="' + cls + '" data-sp="' + sp.id + '">' +
        thumb(sp) + badge + rankTag + readyTag + countTag + '</div>';
      n++;
    }
    listEl.innerHTML = pad(html, n);
    listEl.querySelectorAll('.invSlot[data-sp]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.dataset.sp;
        if (Collection.canRelease(id)) Collection.release(id); // 欠片で仲間化 (何体でも)
        render();
      });
    });
  }

  // 右パネルのメインキャラ装備スロット(3個)を最新化。装備中ならアイコン＋色枠＋ロック印、
  // 空ならヒント。選択中(候補一覧を開いている)スロットは強調。
  function updateEquipSlots() {
    const Eq = global.Equipment;
    if (!Eq || !panel) return;
    const HINT = { weapon: 'ぶき', armor: 'ぼうぐ', accessory: 'かざり' };
    panel.querySelectorAll('.eqSlot[data-eqslot]').forEach((el) => {
      const slot = el.dataset.eqslot;
      const it = Eq.getEquipped(slot);
      const sel = equipSlot === slot ? ' selslot' : '';
      if (it) {
        el.className = 'eqSlot eq rar-' + it.rarity + sel;
        el.innerHTML =
          '<img class="slotThumb sm" src="' + Eq.iconPath(it.icon) + '" alt="" draggable="false">' +
          (it.locked ? '<span class="slotTag lock">🔒</span>' : '');
      } else {
        el.className = 'eqSlot empty' + sel;
        el.innerHTML = '<span class="eqHint">' + HINT[slot] + '</span>';
      }
    });
  }

  // 装備タイル1個のHTML (アイコン＋レアリティ色枠＋種別タグ＋ロック印)。
  function eqTileHtml(Eq, it) {
    return (
      '<div class="invSlot eq rar-' + it.rarity + '" data-eq="' + it.id + '">' +
      '<img class="slotThumb" src="' + Eq.iconPath(it.icon) + '" alt="" draggable="false">' +
      '<span class="slotTag slotkind">' + (Eq.SLOT_JP[it.slot] || it.slot) + '</span>' +
      (it.locked ? '<span class="slotTag lock">🔒</span>' : '') +
      '</div>'
    );
  }

  // インベントリ(装備)タブ。スロット未選択=全装備の一覧、スロット選択中=そのスロットの
  // 装着候補のみ(＋外す)。タイルをクリックで装着、右クリックでお気に入りロック切替。
  // ホバーで詳細＋(候補なら現装備との差分↑↓)を表示。
  function renderInventory() {
    const Eq = global.Equipment;
    if (!Eq) { listEl.innerHTML = '<div class="invEmpty">装備システム未読込</div>'; return; }
    const all = Eq.list();

    // --- スロット選択中: 候補一覧モード ---
    if (equipSlot) {
      const cands = all.filter((it) => it.slot === equipSlot);
      const cur = Eq.getEquipped(equipSlot);
      let html =
        '<div class="chooserBar">' +
        '<button class="eqAction back">← もどる</button>' +
        '<span class="chooserTitle">' + (Eq.SLOT_JP[equipSlot] || equipSlot) + ' を選ぶ</span>' +
        (cur ? '<button class="eqAction off">外す</button>' : '') +
        '</div>';
      let grid = '';
      for (let i = cands.length - 1; i >= 0; i--) grid += eqTileHtml(Eq, cands[i]);
      html += '<div class="chooserGrid">' + (grid || '<div class="invEmpty">このスロットの装備はありません。</div>') + '</div>';
      listEl.innerHTML = html;
      listEl.classList.remove('grid');
      const back = listEl.querySelector('.eqAction.back');
      if (back) back.addEventListener('click', () => { equipSlot = null; render(); });
      const off = listEl.querySelector('.eqAction.off');
      if (off) off.addEventListener('click', () => { Eq.unequip(equipSlot); render(); });
      bindEqTiles(Eq, true);
      return;
    }

    // --- 未選択: 全装備の一覧 ---
    listEl.classList.add('grid');
    if (!all.length) {
      listEl.innerHTML = '<div class="invEmpty">装備品はまだありません。<br>敵を倒すとドロップします。<br>右のスロットを選ぶと装着できます。</div>';
      return;
    }
    let html = '';
    for (let i = all.length - 1; i >= 0; i--) html += eqTileHtml(Eq, all[i]); // 新しい順
    listEl.innerHTML = pad(html, all.length);
    bindEqTiles(Eq, false);
  }

  // 装備タイルの操作: 左クリック=装着 / 右クリック=ロック切替 / ホバー=詳細(＋差分)。
  function bindEqTiles(Eq, chooser) {
    listEl.querySelectorAll('.invSlot[data-eq]').forEach((el) => {
      const id = el.dataset.eq;
      el.addEventListener('mouseover', () => showEquipTip(id, el.getBoundingClientRect()));
      el.addEventListener('mouseout', (e) => { if (!el.contains(e.relatedTarget)) hideTip(); });
      el.addEventListener('click', () => { if (Eq.equip(id)) { equipSlot = null; hideTip(); render(); } });
      el.addEventListener('contextmenu', (e) => { e.preventDefault(); Eq.toggleLock(id); showEquipTip(id, el.getBoundingClientRect()); render(); });
    });
  }

  // 候補と現装備(同slot)の差分: 変化する stat だけ {stat, d} で返す。
  function diffVsEquipped(Eq, cand) {
    const cur = Eq.getEquipped(cand.slot);
    if (cur && cur.id === cand.id) return null; // 装備中アイテム自身
    const ct = Eq.itemTotals(cand);
    const et = cur ? Eq.itemTotals(cur) : {};
    const keys = {};
    Object.keys(ct).forEach((k) => (keys[k] = 1));
    Object.keys(et).forEach((k) => (keys[k] = 1));
    const rows = [];
    for (const k of Object.keys(keys)) {
      const d = (ct[k] || 0) - (et[k] || 0);
      if (d !== 0) rows.push({ stat: k, d });
    }
    return rows;
  }

  // 装備の詳細ツールチップ: 名前(レアリティ色)/種別/基礎値/affix/特殊効果/差分(↑↓)/ロック。
  function showEquipTip(id, rect) {
    const Eq = global.Equipment;
    if (!tipEl || !Eq) return;
    const it = Eq.byId(id);
    if (!it) return;
    const col = Eq.RARITY_COLOR[it.rarity] || '#fff';
    const fmt = (stat, v) => (Eq.STAT_JP[stat] || stat) + ' +' + v + (Eq.PCT_STATS[stat] ? '%' : '');
    const baseKeys = Object.keys(it.base);
    const baseHtml = baseKeys.length
      ? '<div class="tipBase">基礎 ' + baseKeys.map((k) => fmt(k, it.base[k])).join(' / ') + '</div>'
      : '<div class="tipBase">基礎 なし（特殊効果スロット）</div>';
    const affixHtml = it.affixes.length
      ? it.affixes.map((a) => '<div class="tipAffix">＋ ' + fmt(a.stat, a.value) + '</div>').join('')
      : '<div class="tipAffix">追加効果なし</div>';
    const specialHtml = it.special
      ? '<div class="tipMeta gold">特殊: ' + it.special + '</div>'
      : '<div class="tipMeta">特殊効果スロット: なし</div>';
    // 現装備との差分 (変化する stat だけ ↑↓)。装備中アイテム自身なら「装備中」。
    const cur = Eq.getEquipped(it.slot);
    let diffHtml = '';
    if (cur && cur.id === it.id) {
      diffHtml = '<div class="tipMeta gold">― 装備中 ―</div>';
    } else {
      const rows = diffVsEquipped(Eq, it);
      const head = '<div class="tipMeta">' + (cur ? '持ち替え差分' : '新規装着') + '</div>';
      diffHtml = head + (rows && rows.length
        ? rows.map((r) => {
            const up = r.d > 0;
            const v = (up ? '+' : '') + r.d + (Eq.PCT_STATS[r.stat] ? '%' : '');
            return '<div class="tipAffix ' + (up ? 'diffUp' : 'diffDown') + '">' +
              (Eq.STAT_JP[r.stat] || r.stat) + ' ' + v + (up ? ' ↑' : ' ↓') + '</div>';
          }).join('')
        : '<div class="tipAffix">変化なし</div>');
    }
    const lockHtml = '<div class="tipMeta">' + (it.locked ? '🔒 ロック中 (右クリックで解除)' : '右クリックでロック') + '</div>';
    tipEl.innerHTML =
      '<div class="tipName" style="color:' + col + '">' + it.name + (it.locked ? ' 🔒' : '') + '</div>' +
      '<div class="tipMeta">' + (Eq.SLOT_JP[it.slot] || it.slot) + ' ・ ' + (Eq.RARITY_JP[it.rarity] || it.rarity) + '</div>' +
      baseHtml + affixHtml + specialHtml + diffHtml + lockHtml;
    placeTip(rect);
  }

  // 仲間: 入手個体を若い順 (No.昇順) に並べる。各マスに No. と Lv、編成中なら編成枠
  // 番号を表示。クリックで編成 ON/OFF (最大 PARTY_MAX)。ホバーで Lv/ステータス/スキル。
  function cdSeconds() {
    return Collection.switchCooldownMs ? Collection.switchCooldownMs() : 0;
  }

  function renderParty() {
    const list = Collection.individualsSorted();
    if (list.length === 0) {
      listEl.innerHTML = '<div class="invEmpty">まだ仲間がいません。<br>図鑑でカケラを集めて仲間にしよう。</div>';
      return;
    }
    const cd = cdSeconds();
    const note = cd > 0
      ? '<div class="invNote cooldown" id="partyCd">編成切り替え クールタイム ' + (cd / 1000).toFixed(1) + '秒</div>'
      : '';
    let html = '';
    let n = 0;
    for (const ind of list) {
      const sp = Collection.speciesById(ind.speciesId);
      if (!sp) continue;
      const dep = Collection.isDeployedUid(ind.uid);
      const slot = Collection.partySlot(ind.uid); // 0 if not deployed
      const cls = 'invSlot' + (dep ? ' deployed' : '') + (cd > 0 ? ' cooling' : '');
      const numBadge = '<span class="slotBadge">No.' + ind.num + '</span>';
      const lvTag = '<span class="slotTag done">Lv' + ind.level + '</span>';
      const slotTag = dep ? '<span class="slotTag party">' + slot + '</span>' : '';
      html += '<div class="' + cls + '" data-uid="' + ind.uid + '">' +
        thumb(sp) + numBadge + lvTag + slotTag + '</div>';
      n++;
    }
    listEl.innerHTML = note + pad(html, n);
    listEl.querySelectorAll('.invSlot[data-uid]').forEach((el) => {
      el.addEventListener('click', () => {
        Collection.toggleDeploy(el.dataset.uid); // クールタイム中は内部で弾かれる
        render();
      });
    });
  }

  // while the 仲間 tab is open and a switch cooldown is ticking, refresh the
  // countdown label; re-render once when it ends to re-enable the slots.
  function tickParty() {
    if (!expanded || currentTab !== 'party' || !panel) return;
    const note = panel.querySelector('#partyCd');
    const cd = cdSeconds();
    if (cd > 0) {
      if (note) note.textContent = '編成切り替え クールタイム ' + (cd / 1000).toFixed(1) + '秒';
      else render(); // cooldown started elsewhere — show the banner
    } else if (note) {
      render(); // cooldown ended — drop the banner, re-enable slots
    }
  }

  if (document.readyState !== 'loading') build();
  else document.addEventListener('DOMContentLoaded', build);
})(window);
