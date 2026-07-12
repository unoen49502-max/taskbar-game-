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
  let currentTab = 'inv'; // 'inv' (items) | 'party' (仲間) | 'breed' (配合) | 'dex' (図鑑) | 'stage'
  let breedA = null, breedB = null; // 配合タブ: 選択中の親2体 (uid)
  let breedAllowed = false; // 直近プレビューの実行可否
  let equipSlot = null; // 装備タブで「スロット選択中」のスロット (weapon/armor/accessory)。null=一覧
  let convertMode = false; // 経験値変換モード (ON=タイルクリックで選択, OFF=クリックで装着)
  const convertSel = new Set(); // 個別変換で選択中の装備id
  let pendingBulk = null; // 一括変換の確認待ち {rarity, ids, count, xp}
  let toolMsg = ''; // 合成/変換の結果メッセージ (1回表示)
  let sortKey = 'acq'; // 装備一覧の並び替えキー: 'acq'(入手順) | 'rarity' | 各stat(atk/def/magic/...)
  let sortDir = 'desc'; // 'desc'(降順=新しい/高い順・既定) | 'asc'(昇順)
  let partySort = 'num'; // 仲間の並び替え: 'num'(No.順) | 'family'(種族) | 'level' | 'rarity' | 各stat
  let partyDir = 'asc'; // 仲間ソート方向
  let dexSort = 'default'; // 図鑑の並び替え: 'default'(No.順) | 'family'(種族) | 'rarity'
  let tipEl = null; // hover tooltip for items
  let statTimer = null; // refreshes the stats panel while the menu is open
  const GRID_MIN = 15; // pad the grid out to at least this many slots
  const PORTRAIT_COUNT = 6; // ../assets/portraits/may_1..N.png (waist-up cut-outs)
  const MAIN_PORTRAIT_RATE = 0.7; // may_g がメイン立ち絵 (約70%で表示)

  // タブ定義 (アイコン＋ラベル)。タブボタンとタイトルバーの単一ソース。
  const TAB_DEFS = [
    { id: 'inv', icon: '🎒', label: 'インベントリ' },
    { id: 'party', icon: '🐾', label: '仲間' },
    { id: 'breed', icon: '🧬', label: '配合' },
    { id: 'dex', icon: '📖', label: '図鑑' },
    { id: 'stage', icon: '🗺️', label: 'ステージ' },
  ];

  // メニューを開くたびにキャラが言う一言 (吹き出し用)。ゆるくてかわいい配信者/魔法少女トーン。
  // 改行は「\n」で区切りのいい位置に明示 (吹き出しは white-space:pre-line で描く)。
  const MAY_LINES = [
    'きょうもがんばろー！', 'えらんでくれて\nありがとっ', 'つよくなってる\n…かも？',
    'つぎのステージ、\nいこ！', 'そうびキラキラ〜✨', 'みんな、\nついてきて！',
    'カケラあつめよっ', 'わたし、\nがんばるね！', 'てきさん、\nまけないぞ',
    'ふぁいとーっ！', 'ちょっと\n休憩する？', 'なかま、ふえたね♪',
    'きょうの調子は\nどう？', 'いっしょに\nレベルアップ！',
  ];

  // Show a standing portrait on the menu's right edge (changes each open).
  // may_g を基本(約70%)に、残りは may_1..6 からランダムで出す。開くたびにセリフも変える。
  function pickPortrait() {
    const img = panel && panel.querySelector('#menuPortrait');
    if (!img) return;
    if (Math.random() < MAIN_PORTRAIT_RATE) {
      img.src = '../assets/portraits/may_g.png';
    } else {
      const n = 1 + Math.floor(Math.random() * PORTRAIT_COUNT);
      img.src = '../assets/portraits/may_' + n + '.png';
    }
    const bubble = panel && panel.querySelector('#heroBubble');
    if (bubble) bubble.textContent = MAY_LINES[Math.floor(Math.random() * MAY_LINES.length)];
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
    // レイアウト(参考: アイドルRPGの英雄パネル): 上=ヒーローパネル(立ち絵中央＋装備を左右に
    // ＋ステータス)、中=タブ＋大きなアイテムグリッド、下=丸いアクションボタン列。
    panel.innerHTML =
      // 閉じる: タイトルを中央寄せにするため別出しでパネル右上に固定 (一番大きいウィンドウの角)
      '<button id="invClose" title="閉じる">✕</button>' +
      '<div id="invHeader"><span id="invTitle">インベントリ</span></div>' +
      // --- ヒーローパネル: 左に大きな立ち絵(主役)、右に装備＋ステータスを整理して配置 ---
      '<div id="invHero">' +
      '<div class="heroPortrait">' +
      '<div class="heroBubble" id="heroBubble"></div>' +
      '<img id="menuPortrait" alt="" draggable="false">' +
      '<span class="heroLv">Lv <b class="statV" data-stat="level">-</b></span>' +
      '</div>' +
      '<div class="heroRight">' +
      '<div class="heroSec">そうび</div>' +
      '<div class="heroEquip">' +
      '<div class="eqSlot empty" data-eqslot="weapon" title="ぶき"><span class="eqHint">ぶき</span></div>' +
      '<div class="eqSlot empty" data-eqslot="armor" title="ぼうぐ"><span class="eqHint">ぼうぐ</span></div>' +
      '<div class="eqSlot empty" data-eqslot="accessory" title="かざり"><span class="eqHint">かざり</span></div>' +
      '</div>' +
      '<div class="heroStats">' +
      // HP/XP は数値だけだと残量がひと目で分からない → ゲージバー＋数値重ねで表示
      '<div class="heroVitals">' +
      '<div class="vRow"><span class="vIcn">❤️</span><span class="vLbl">HP</span>' +
      '<span class="vTrack"><span class="vFill hp" data-bar="hp"></span><span class="vTxt statV" data-stat="hp">-</span></span></div>' +
      '<div class="vRow"><span class="vIcn">⭐</span><span class="vLbl">XP</span>' +
      '<span class="vTrack"><span class="vFill xp" data-bar="xp"></span><span class="vTxt statV" data-stat="xp">-</span></span></div>' +
      '</div>' +
      // 残りのステータスは「アイコン＋ラベル＋数値」のチップで整理 (何の数字かが直感で分かる)
      '<div class="hStat"><span class="statI">⚔️</span><span class="statK">物攻</span><span class="statV" data-stat="atk">-</span></div>' +
      '<div class="hStat"><span class="statI">🛡️</span><span class="statK">物防</span><span class="statV" data-stat="def">-</span></div>' +
      '<div class="hStat"><span class="statI">✨</span><span class="statK">魔攻</span><span class="statV" data-stat="magic">-</span></div>' +
      '<div class="hStat"><span class="statI">🔮</span><span class="statK">魔防</span><span class="statV" data-stat="magicRes">-</span></div>' +
      '<div class="hStat"><span class="statI">⚡</span><span class="statK">攻速</span><span class="statV" data-stat="atkSpd">-</span></div>' +
      '<div class="hStat"><span class="statI">💥</span><span class="statK">クリ</span><span class="statV" data-stat="crit">-</span></div>' +
      '</div>' +
      '</div>' +
      '</div>' +
      // --- タブ (アイコン＋ラベル: 文字だけの羅列より初見で押す場所が分かる) ---
      '<div id="invTabs">' +
      TAB_DEFS.map((t) =>
        '<button class="invTab" data-tab="' + t.id + '">' +
        '<span class="tabIcn">' + t.icon + '</span><span class="tabLbl">' + t.label + '</span></button>').join('') +
      '</div>' +
      // --- アイテムグリッド(タブ内容) ---
      '<div id="invList"></div>';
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
        convertMode = false; convertSel.clear(); pendingBulk = null;
        if (global.FuseWindow) global.FuseWindow.close(); // タブ切替で合成窓を閉じる
        if (global.InheritWindow) global.InheritWindow.close(); // タブ切替で昇華窓を閉じる
        if (global.MergeWindow) global.MergeWindow.close(); // タブ切替で合体窓を閉じる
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
      if (global.FuseWindow) global.FuseWindow.close(); // メニューを閉じたら合成窓も閉じる
      if (global.InheritWindow) global.InheritWindow.close(); // 昇華窓も閉じる
      if (global.MergeWindow) global.MergeWindow.close(); // 合体窓も閉じる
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
      // 同じ data-stat が複数(立ち絵のLvバッジ等)あっても全て更新する
      panel.querySelectorAll('.statV[data-stat="' + k + '"]').forEach((el) => { el.textContent = v; });
    };
    set('level', s.level);
    set('hp', s.hp + '/' + s.maxHp);
    set('atk', s.atk);
    set('def', s.def);
    set('magic', s.magic);
    set('magicRes', s.magicRes);
    set('atkSpd', s.atkSpd + '/秒');
    set('crit', s.critRate + '% ×' + (s.critDmg / 100).toFixed(2)); // クリ率×倍率を1枠に
    set('xp', s.xp + '/' + s.xpToNext);
    // HP/XP ゲージの塗り幅を更新 (0〜100% にクランプ)
    const bar = (k, num, den) => {
      const el = panel.querySelector('.vFill[data-bar="' + k + '"]');
      if (el) el.style.width = Math.max(0, Math.min(100, den > 0 ? (num / den) * 100 : 0)) + '%';
    };
    bar('hp', s.hp, s.maxHp);
    bar('xp', s.xp, s.xpToNext);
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
  // 個体のパッシブを整形。採用中(equipped)を「剛力2 / 頑健1」、未採用を「(蝕み1)」で表示。
  function passiveSlotsText(ind) {
    const defs = (Collection && Collection.PASSIVE_DEFS) || {};
    const arr = (ind && ind.passives) || [];
    const tl = (t) => (Collection.passiveTierLabel ? Collection.passiveTierLabel(t) : '★' + (t || 1));
    const label = (p) => (defs[p.family] ? defs[p.family].name : p.family) + tl(p.tier);
    const on = arr.filter((p) => p && p.equipped).map(label);
    const off = arr.filter((p) => p && !p.equipped).map((p) => '(' + label(p) + ')');
    if (!on.length && !off.length) return 'なし';
    return on.concat(off).join(' / ') || 'なし';
  }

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
      '<div class="tipMeta">パッシブ: ' + passiveSlotsText(ind) + '</div>' +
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
    const SELECTOR = '#game, #inventory, #invToggle, #mapwindow, #fusewindow, #inheritwindow, #mergewindow, #confirmModal, #offlineModal, #settings, #settingsToggle, #loopToggle';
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
    // 色違い(hue)は元サムネに CSS filter:hue-rotate を掛けて表示 (戦闘は postFX と同方式)
    const hue = sp && sp.hue ? ' style="filter:hue-rotate(' + sp.hue + 'deg) saturate(1.12)"' : '';
    return '<img class="slotThumb" src="' + sp.thumb + '" alt="" draggable="false"' + hue + (extra || '') + '>';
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
    if (titleEl) {
      const t = TAB_DEFS.find((d) => d.id === currentTab) || TAB_DEFS[0];
      titleEl.textContent = t.icon + ' ' + t.label;
    }

    // ステージ tab: an area picker. Choosing an area closes the menu and opens
    // the tall world-map window (StageSelect owns that window).
    if (currentTab === 'stage') {
      listEl.classList.remove('grid');
      listEl.classList.remove('party');
      // keep the menu open: the map window opens beside it (battle + menu on the
      // left, map on the right), so no close callback is passed
      if (global.StageSelect) global.StageSelect.renderItems(listEl);
      return;
    }

    if (currentTab === 'breed') { // 配合タブ: 2親配合の専用レイアウト (grid ではない)
      listEl.classList.remove('grid'); listEl.classList.remove('party');
      renderBreed();
      return;
    }
    listEl.classList.add('grid');
    // 仲間タブは 1マスを大きく＝キャラグラを見やすく (バッジ配置も専用調整)
    listEl.classList.toggle('party', currentTab === 'party');
    if (currentTab === 'dex') renderDex();
    else if (currentTab === 'party') renderParty();
    else renderInventory();
  }

  // 図鑑: 遭遇した種族だけ載る。欠片が貯まったら「解放」(gold glow→click)で仲間化
  // (同種を何体でも)。編成は「仲間」タブで個体ごとに行う。
  function renderDex() {
    let html = '';
    let n = 0;
    for (const sp of sortDexSpecies(Collection.SPECIES)) {
      if (!Collection.isSeen(sp.id)) continue; // 未遭遇は非表示
      const have = Collection.shardsOf(sp.id);
      const need = sp.shardsNeeded;
      const released = Collection.isReleased(sp.id);
      const ready = Collection.canRelease(sp.id);
      const count = Collection.individualCount(sp.id);
      const rank = Collection.bestRankOf(sp.id);
      // レア4+進化専用種は欠片入手不可 → 「進化専用」を示す (欠片カウントは出さない)
      const evoOnly = Collection.canRecruitByDrop && !Collection.canRecruitByDrop(sp.id);
      const cls = 'invSlot' + (released ? ' done' : '') + (ready ? ' ready' : '');
      // 未解放はカケラ進捗を「ゲージ＋数字」一体のバーで表示 (数字だけの羅列より直感的)。
      // 解放済み/進化専用は従来どおり ★レア度バッジ。
      const badge = (released || evoOnly)
        ? '<span class="slotBadge rarity">★' + Collection.rarityOf(sp.id) + '</span>'
        : '';
      const shardBar = (!released && !ready && !evoOnly)
        ? '<span class="shardBar"><i style="width:' + Math.round(Math.min(1, have / need) * 100) + '%"></i>' +
          '<b>' + Math.min(have, need) + '/' + need + '</b></span>'
        : '';
      const rankTag = released && rank ? '<span class="slotTag done">' + rank + '</span>' : '';
      const readyTag = ready ? '<span class="slotTag ready">解放</span>'
        : (!released && evoOnly ? '<span class="slotTag lock">進化専用</span>' : '');
      const countTag = count > 1 ? '<span class="slotTag party">×' + count + '</span>' : '';
      html += '<div class="' + cls + '" data-sp="' + sp.id + '">' +
        thumb(sp) + badge + shardBar + rankTag + readyTag + countTag + '</div>';
      n++;
    }
    const dexTools = '<div class="invTools"><div class="toolRow">' +
      tabSortHtml(DEX_SORTS, dexSort, 'dexSortSel', null, null) +
      '<span class="toolSpace"></span>' +
      '<span class="toolHint">カケラを集めて、金色に光ったらタップで仲間に！</span>' +
      '</div></div>';
    listEl.innerHTML = dexTools + pad(html, n);
    const dsel = listEl.querySelector('.dexSortSel');
    if (dsel) dsel.addEventListener('change', () => { dexSort = dsel.value; render(); });
    listEl.querySelectorAll('.invSlot[data-sp]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.dataset.sp;
        if (Collection.canRelease(id)) Collection.release(id); // 欠片で仲間化 (何体でも)
        render();
      });
    });
  }

  // special(ロール変化)の表示ラベル/バッジ。文字列の単一ソースは game.js の SPECIAL_DEFS[key].label
  // (未対応キーは生キーでフォールバック)。ツールチップ・装備スロット・在庫タイルが同じ定義を参照。
  function specialLabel(key) {
    const d = global.SPECIAL_DEFS && global.SPECIAL_DEFS[key];
    return (d && d.label) || key;
  }
  function specialBadge(it) {
    return it && it.special ? '<span class="slotTag special">' + specialLabel(it.special) + '</span>' : '';
  }

  // 右パネルのメインキャラ装備スロット(3個)を最新化。装備中ならアイコン＋色枠＋ロック印＋special
  // バッジ、空ならヒント。選択中(候補一覧を開いている)スロットは強調。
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
          '<img class="slotThumb sm" src="' + Eq.iconPath(it.icon) + '" alt="" draggable="false" onerror="this.style.opacity=0.2">' +
          specialBadge(it) +
          (it.locked ? '<span class="slotTag lock">🔒</span>' : '');
      } else {
        el.className = 'eqSlot empty' + sel;
        el.innerHTML = '<span class="eqHint">' + HINT[slot] + '</span>';
      }
    });
  }

  // 装備タイル1個のHTML (アイコン＋レアリティ色枠＋種別タグ＋ロック印)。selected=変換選択中。
  function eqTileHtml(Eq, it, selected) {
    return (
      '<div class="invSlot eq rar-' + it.rarity + (selected ? ' sel' : '') + '" data-eq="' + it.id + '">' +
      '<img class="slotThumb" src="' + Eq.iconPath(it.icon) + '" alt="" draggable="false" onerror="this.style.opacity=0.2">' +
      '<span class="slotTag slotkind">' + (Eq.SLOT_JP[it.slot] || it.slot) + '</span>' +
      specialBadge(it) +
      (it.locked ? '<span class="slotTag lock">🔒</span>' : '') +
      (selected ? '<span class="selMark">✓</span>' : '') +
      '</div>'
    );
  }

  // 装備タブ上部のツールバー (個別変換モード / 一括変換 / 結果メッセージ)。
  // 合成は下部アクションボタン「合成」から専用ウィンドウで行う。
  // 装備一覧の並び替え。key: 'acq'(入手順=id連番) / 'rarity'(レア度) / 各stat(base+affix合計)。
  function itemSortValue(Eq, it, key) {
    if (key === 'rarity') return Eq.rarityIndex(it.rarity);
    if (key === 'acq') return Number(String(it.id || 'eq_0').replace('eq_', '')) || 0;
    return (Eq.itemTotals(it)[key] || 0); // stat: 基礎+affix の合計値
  }
  function sortItems(Eq, items) {
    const arr = items.slice();
    arr.sort((a, b) => {
      const va = itemSortValue(Eq, a, sortKey), vb = itemSortValue(Eq, b, sortKey);
      if (va !== vb) return sortDir === 'asc' ? va - vb : vb - va;
      return itemSortValue(Eq, b, 'acq') - itemSortValue(Eq, a, 'acq'); // 同値は新しい順で安定化
    });
    return arr;
  }

  // 並び替えコントロールのHTML (入手順/レア度/各stat × 昇順降順)。インライン片
  // (行なし) を返し、呼び出し側が行に組み込む。全装備一覧と個別スロット選択で共用。
  function sortInlineHtml(Eq) {
    const sortEntries = [['acq', '入手順'], ['rarity', 'レア度']]
      .concat(Object.keys(Eq.STAT_JP).map((s) => [s, Eq.STAT_JP[s]]));
    const sortOpts = sortEntries.map(([k, label]) =>
      '<option value="' + k + '"' + (k === sortKey ? ' selected' : '') + '>' + label + '</option>').join('');
    return '<span class="toolLbl">並び</span>' +
      '<select class="sortSel bulkSel">' + sortOpts + '</select>' +
      '<button class="eqAction" data-sortdir title="昇順/降順を切替">' + (sortDir === 'asc' ? '▲' : '▼') + '</button>';
  }
  function sortControlsHtml(Eq) {
    return '<div class="toolRow">' + sortInlineHtml(Eq) + '</div>';
  }
  // 並び替えコントロールの配線 (listEl 内の .sortSel / [data-sortdir])。両モードで共用。
  function bindSortControls() {
    const sortSel = listEl.querySelector('.sortSel');
    if (sortSel) sortSel.addEventListener('change', () => { sortKey = sortSel.value; render(); });
    const sortdir = listEl.querySelector('[data-sortdir]');
    if (sortdir) sortdir.addEventListener('click', () => { sortDir = sortDir === 'asc' ? 'desc' : 'asc'; render(); });
  }

  // 仲間タブの並び替え: No.順/種族/Lv/レア度/各ステータス。family は文字列比較。
  const PARTY_SORTS = [
    ['num', 'No.順'], ['family', '種族'], ['level', 'Lv'], ['rarity', 'レア度'],
    ['hp', 'HP'], ['atk', '物攻'], ['def', '物防'], ['magic', '魔攻'], ['magicRes', '魔防'],
  ];
  function partySortValue(ind, key) {
    if (key === 'num') return ind.num;
    if (key === 'level') return ind.level || 1;
    const sp = Collection.speciesById(ind.speciesId);
    if (key === 'family') return sp ? (sp.family || '') : '';
    if (key === 'rarity') return sp ? (sp.rarity || 1) : 1;
    return (Collection.statsOf(ind)[key]) || 0; // 各ステータス
  }
  function sortPartyList(list) {
    const arr = list.slice();
    arr.sort((a, b) => {
      const va = partySortValue(a, partySort), vb = partySortValue(b, partySort);
      let c = (typeof va === 'string' || typeof vb === 'string')
        ? String(va).localeCompare(String(vb), 'ja') : va - vb;
      if (partyDir === 'desc') c = -c;
      return c !== 0 ? c : a.num - b.num; // 同値は No.順で安定化
    });
    return arr;
  }
  // 図鑑タブの並び替え: No.順(既定=species順)/種族/レア度。
  const DEX_SORTS = [['default', 'No.順'], ['family', '種族'], ['rarity', 'レア度']];
  function sortDexSpecies(species) {
    if (dexSort === 'default') return species;
    const arr = species.slice();
    arr.sort((a, b) => {
      if (dexSort === 'family') return String(a.family || '').localeCompare(String(b.family || ''), 'ja');
      if (dexSort === 'rarity') return (b.rarity || 1) - (a.rarity || 1); // 高レア順
      return 0;
    });
    return arr;
  }
  // 汎用: 仲間/図鑑用の並び替えコントロール (インライン片)。dir付きは dirAttr を渡す。
  function tabSortHtml(entries, curKey, selClass, dirAttr, curDir) {
    const opts = entries.map(([k, label]) =>
      '<option value="' + k + '"' + (k === curKey ? ' selected' : '') + '>' + label + '</option>').join('');
    const dirBtn = dirAttr
      ? '<button class="eqAction" data-' + dirAttr + ' title="昇順/降順を切替">' + (curDir === 'asc' ? '▲' : '▼') + '</button>'
      : '';
    return '<span class="toolLbl">並び</span>' +
      '<select class="' + selClass + ' bulkSel">' + opts + '</select>' + dirBtn;
  }

  // インベントリ上部のツールバー。初見の情報量を絞るため、常時見せるのは
  // 「⚒合成 / ♻変換 / 並び」の3つだけ。変換の細かい操作(選択・レア度一括)は
  // 変換モードON中だけサブ行で展開する。
  function renderInvTools(Eq) {
    const opts = Eq.RARITIES.map((r) => '<option value="' + r + '">' + Eq.RARITY_JP[r] + '以下</option>').join('');
    let html = '<div class="invTools">' +
      '<div class="toolRow">' +
        '<button class="toolBtn" data-fuseopen title="同じレア度の装備3つで、1ランク上の装備を作る">⚒️ 合成</button>' +
        '<button class="toolBtn' + (convertMode ? ' on' : '') + '" data-cmode title="いらない装備を経験値(EXP)に変える">♻️ 変換' + (convertMode ? '中' : '') + '</button>' +
        '<span class="toolSpace"></span>' + sortInlineHtml(Eq) +
      '</div>';
    // 変換モード中のみ: 個別選択の実行バー ＋ レア度一括
    if (convertMode) {
      const pv = Eq.previewIds([...convertSel]);
      html += '<div class="toolRow sub">' +
        '<span class="toolHint">タップで選択 →</span>' +
        '<button class="eqAction go" data-convsel' + (pv.count ? '' : ' disabled') + '>' + pv.count + '個を変換 (+' + pv.xp + ' EXP)</button>' +
        '<button class="eqAction" data-convclear>クリア</button>' +
        '<span class="toolSpace"></span>' +
        '<select class="raritySel bulkSel">' + opts + '</select>' +
        '<button class="eqAction" data-bulk>まとめて変換</button>' +
        '</div>';
    }
    // 一括変換: 確認待ちバー
    if (pendingBulk) {
      html += '<div class="toolRow confirm">' +
        '<span class="toolLbl">' + Eq.RARITY_JP[pendingBulk.rarity] + '以下 ' + pendingBulk.count + '個 → +' + pendingBulk.xp + ' EXP</span>' +
        '<button class="eqAction go" data-bulkrun>実行</button>' +
        '<button class="eqAction" data-bulkcancel>やめる</button>' +
        '</div>';
    }
    if (toolMsg) html += '<div class="toolRow"><span class="toolMsg">' + toolMsg + '</span></div>';
    return html + '</div>';
  }

  // ツールバーのボタン群を配線。合成/個別変換/一括変換の実行＋経験値付与(game経由)。
  function bindInvTools(Eq) {
    const q = (s) => listEl.querySelector(s);
    const fopen = q('[data-fuseopen]');
    if (fopen) fopen.addEventListener('click', () => { if (global.FuseWindow) global.FuseWindow.open(); });
    const cmode = q('[data-cmode]');
    if (cmode) cmode.addEventListener('click', () => { convertMode = !convertMode; convertSel.clear(); pendingBulk = null; toolMsg = ''; render(); });
    bindSortControls(); // 並び替え(共通)
    const bulk = q('[data-bulk]');
    if (bulk) bulk.addEventListener('click', () => {
      const sel = q('.raritySel'); // .bulkSel は並び替えセレクトにも付くため専用クラスで引く
      const r = sel ? sel.value : 'common';
      const ids = Eq.bulkIdsAtOrBelow(r);
      const pv = Eq.previewIds(ids);
      if (!pv.count) { toolMsg = '対象なし (ロック中・装着中は除外)'; pendingBulk = null; render(); return; }
      pendingBulk = { rarity: r, ids, count: pv.count, xp: pv.xp }; // 確認してから実行
      render();
    });
    const convsel = q('[data-convsel]');
    if (convsel) convsel.addEventListener('click', () => {
      const res = Eq.convertIds([...convertSel]);
      convertSel.clear();
      if (res.count && global.TBHGame) global.TBHGame.awardEquipmentXp(res.xp);
      toolMsg = res.count ? res.count + '個を変換 → +' + res.xp + ' EXP' : '対象なし';
      render();
    });
    const convclear = q('[data-convclear]');
    if (convclear) convclear.addEventListener('click', () => { convertSel.clear(); render(); });
    const brun = q('[data-bulkrun]');
    if (brun) brun.addEventListener('click', () => {
      const res = Eq.convertIds(pendingBulk.ids);
      if (res.count && global.TBHGame) global.TBHGame.awardEquipmentXp(res.xp);
      toolMsg = res.count + '個を一括変換 → +' + res.xp + ' EXP';
      pendingBulk = null;
      render();
    });
    const bcancel = q('[data-bulkcancel]');
    if (bcancel) bcancel.addEventListener('click', () => { pendingBulk = null; render(); });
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
        '</div>' +
        '<div class="invTools chooserTools">' + sortControlsHtml(Eq) + '</div>'; // 個別ページでも並び替え可
      let grid = '';
      for (const it of sortItems(Eq, cands)) grid += eqTileHtml(Eq, it);
      html += '<div class="chooserGrid">' + (grid || '<div class="invEmpty">このスロットの装備はありません。</div>') + '</div>';
      listEl.innerHTML = html;
      listEl.classList.remove('grid');
      const back = listEl.querySelector('.eqAction.back');
      if (back) back.addEventListener('click', () => { equipSlot = null; render(); });
      const off = listEl.querySelector('.eqAction.off');
      if (off) off.addEventListener('click', () => { Eq.unequip(equipSlot); render(); });
      bindSortControls(); // 並び替え配線
      bindEqTiles(Eq, true);
      return;
    }

    // --- 未選択: ツールバー(合成/変換) + 全装備の一覧 ---
    listEl.classList.add('grid');
    const tools = renderInvTools(Eq);
    if (!all.length) {
      listEl.innerHTML = tools + '<div class="invEmpty">装備品はまだありません。<br>敵を倒すとドロップします。<br>右のスロットを選ぶと装着できます。</div>';
      bindInvTools(Eq);
      return;
    }
    let html = tools;
    for (const it of sortItems(Eq, all)) {
      html += eqTileHtml(Eq, it, convertMode && convertSel.has(it.id)); // sortKey/sortDir順
    }
    listEl.innerHTML = pad(html, all.length);
    bindInvTools(Eq);
    bindEqTiles(Eq, false);
  }

  // 装備タイルの操作: ホバー=詳細(＋差分) / 右クリック=ロック切替。
  // 左クリックは 変換モードON=選択トグル(ロックは不可) / OFF=装着。chooser内は常に装着。
  function bindEqTiles(Eq, chooser) {
    listEl.querySelectorAll('.invSlot[data-eq]').forEach((el) => {
      const id = el.dataset.eq;
      el.addEventListener('mouseover', () => showEquipTip(id, el.getBoundingClientRect()));
      el.addEventListener('mouseout', (e) => { if (!el.contains(e.relatedTarget)) hideTip(); });
      el.addEventListener('click', () => {
        if (!chooser && convertMode) {
          const it = Eq.byId(id);
          if (it && it.locked) { toolMsg = 'ロック中は変換できません'; render(); return; }
          if (convertSel.has(id)) convertSel.delete(id); else convertSel.add(id);
          render();
          return;
        }
        if (Eq.equip(id)) { equipSlot = null; hideTip(); render(); }
      });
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
      ? '<div class="tipMeta gold">特殊: ' + specialLabel(it.special) + '</div>'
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
    const typeStr = Eq.typeName ? Eq.typeName(it) : '';
    const eleStr = (it.element && Eq.ELEMENT_JP) ? Eq.ELEMENT_JP[it.element] + '属性' : '';
    tipEl.innerHTML =
      '<div class="tipName" style="color:' + col + '">' + it.name + (it.locked ? ' 🔒' : '') + '</div>' +
      '<div class="tipMeta">' + (Eq.SLOT_JP[it.slot] || it.slot) + (typeStr ? '・' + typeStr : '') +
        ' ・ ' + (Eq.RARITY_JP[it.rarity] || it.rarity) + '</div>' +
      (eleStr ? '<div class="tipMeta gold">' + eleStr + '（属性ダメージ＋状態異常 / 基礎値やや低め）</div>' : '') +
      baseHtml + affixHtml + specialHtml + diffHtml + lockHtml;
    placeTip(rect);
  }

  // 仲間: 入手個体を若い順 (No.昇順) に並べる。各マスに No. と Lv、編成中なら編成枠
  // 番号を表示。クリックで編成 ON/OFF (最大 PARTY_MAX)。ホバーで Lv/ステータス/スキル。
  function cdSeconds() {
    return Collection.switchCooldownMs ? Collection.switchCooldownMs() : 0;
  }

  function renderParty() {
    const list = sortPartyList(Collection.individualsSorted());
    if (list.length === 0) {
      listEl.innerHTML = '<div class="invEmpty">まだ仲間がいません。<br>図鑑でカケラを集めて仲間にしよう。</div>';
      return;
    }
    const cd = cdSeconds();
    const note = cd > 0
      ? '<div class="invNote cooldown" id="partyCd">編成切り替え クールタイム ' + (cd / 1000).toFixed(1) + '秒</div>'
      : '';
    // パッシブ昇華・枠管理ウィンドウを開くツール行 (装備合成と同じ作りの別窓)。
    // 操作説明は小さめのヒント行に分離 (ボタンと同列に並べると羅列で読みにくい)。
    const tools = '<div class="invTools">' +
      '<div class="toolRow">' +
      '<button class="toolBtn" data-inhopen title="パッシブの強化と、パッシブ枠の管理">✨ パッシブ強化</button>' +
      '<span class="toolSpace"></span>' +
      tabSortHtml(PARTY_SORTS, partySort, 'partySortSel', 'partysortdir', partyDir) +
      '</div>' +
      '<div class="toolRow"><span class="toolHint">タップで編成に入れる / はずす ・ 右クリックでロック🔒 ・ 配合は「🧬 配合」タブで</span></div>' +
      '</div>';
    let html = '';
    let n = 0;
    for (const ind of list) {
      const sp = Collection.speciesById(ind.speciesId);
      if (!sp) continue;
      const dep = Collection.isDeployedUid(ind.uid);
      const slot = Collection.partySlot(ind.uid); // 0 if not deployed
      const down = global.TBHGame && global.TBHGame.allyDownRemain ? global.TBHGame.allyDownRemain(ind.uid) : 0;
      const locked = Collection.isLocked && Collection.isLocked(ind.uid);
      const cls = 'invSlot' + (dep ? ' deployed' : '') + (cd > 0 ? ' cooling' : '') + (down > 0 ? ' downed' : '');
      const numBadge = '<span class="slotBadge">No.' + ind.num + '</span>';
      const lvTag = '<span class="slotTag done">Lv' + ind.level + '</span>';
      const slotTag = dep ? '<span class="slotTag party">' + slot + '</span>' : '';
      const downTag = down > 0 ? '<span class="slotTag downtag">復活 ' + down + '</span>' : '';
      const lockTag = locked ? '<span class="slotTag lock">🔒</span>' : '';
      html += '<div class="' + cls + '" data-uid="' + ind.uid + '">' +
        thumb(sp) + numBadge + lvTag + slotTag + downTag + lockTag + '</div>';
      n++;
    }
    listEl.innerHTML = note + tools + pad(html, n);
    const psel = listEl.querySelector('.partySortSel');
    if (psel) psel.addEventListener('change', () => { partySort = psel.value; render(); });
    const pdir = listEl.querySelector('[data-partysortdir]');
    if (pdir) pdir.addEventListener('click', () => { partyDir = partyDir === 'asc' ? 'desc' : 'asc'; render(); });
    const inh = listEl.querySelector('[data-inhopen]');
    if (inh) inh.addEventListener('click', () => { if (global.InheritWindow) global.InheritWindow.open(); });
    const mrg = listEl.querySelector('[data-mergeopen]');
    if (mrg) mrg.addEventListener('click', () => { if (global.MergeWindow) global.MergeWindow.open(); });
    listEl.querySelectorAll('.invSlot[data-uid]').forEach((el) => {
      el.addEventListener('click', () => {
        const uid = el.dataset.uid;
        // 復活中の仲間は編成から外せない
        if (Collection.isDeployedUid(uid) && global.TBHGame && global.TBHGame.isAllyDown && global.TBHGame.isAllyDown(uid)) {
          render();
          return;
        }
        Collection.toggleDeploy(uid); // クールタイム中は内部で弾かれる
        render();
      });
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (Collection.toggleLock) Collection.toggleLock(el.dataset.uid); // 右クリックでロック切替
        render();
      });
    });
  }

  // 配合タブ用の色/系統名 (mergewindow と同系統の定義)
  const BREED_RARITY_COLOR = { 1: '#c9d2da', 2: '#5fe06a', 3: '#4aa8ff', 4: '#b95fe0', 5: '#ffcf3a' };
  const breedRarCol = (r) => BREED_RARITY_COLOR[Math.max(1, Math.min(5, r || 1))];
  const BREED_FAM_JP = {
    slime: 'スライム', beast: 'けもの', plant: 'しょくぶつ', spore: 'キノコ', insect: 'むし', undead: 'アンデッド',
    sweets: 'スイーツ', golem: 'ゴーレム', aquatic: 'すいせい', crystal: 'クリスタル', eye: 'め', object: 'もの',
    demon: 'あくま', ghost: 'ゴースト', dragon: 'ドラゴン', angel: 'てんし', bird: 'とり',
  };
  const breedFamJp = (f) => BREED_FAM_JP[f] || f || '—';

  // 配合(DQMライク2親配合)タブ。2親を選ぶ→判定プレビュー→実行。素材プールから交互にセット。
  function renderBreed() {
    const C = Collection;
    const list = C.individualsSorted ? C.individualsSorted() : [];
    if (!list.length) {
      listEl.innerHTML = '<div class="invEmpty">まだ仲間がいません。<br>図鑑でカケラを集めて仲間にしよう。</div>';
      return;
    }
    if (breedA && !C.indByUid(breedA)) breedA = null;
    if (breedB && !C.indByUid(breedB)) breedB = null;

    const slotHtml = (uid, slot) => {
      if (!uid) return '<div class="breedSlot empty"><span class="breedSlotLbl">親' + slot + '</span><span class="breedPlus">＋</span></div>';
      const ind = C.indByUid(uid); const sp = C.speciesById(ind.speciesId);
      return '<div class="breedSlot" data-bclear="' + uid + '" title="クリックで外す">' + thumb(sp) +
        '<span class="breedSlotName">' + (sp ? sp.name : uid) + '</span>' +
        '<span class="slotTag done">Lv' + ind.level + (ind.plus ? ' +' + ind.plus : '') + '</span></div>';
    };

    let preview;
    breedAllowed = false;
    if (breedA && breedB) {
      const pv = C.breedPreview(breedA, breedB);
      if (!pv.ok) {
        preview = '<div class="breedMsg warn">' + pv.reason + '</div>';
      } else {
        const KIND = { special: '✨ 特殊配合', tierup: '⬆ 1位上げ', plus: '＋ランク上昇', lateral: '⇄ 横ブレンド' };
        const kindCls = pv.rankUp ? (pv.kind === 'special' ? 'spc' : 'up') : 'lat';
        const toName = (pv.to.name || '') + (pv.kind === 'plus' ? ' +' + pv.plus : '');
        breedAllowed = pv.allowed;
        preview = '<div class="breedResult">' +
          '<div class="breedBadge ' + kindCls + '">' + (KIND[pv.kind] || '') + '</div>' +
          '<div class="breedChild">' + thumb(pv.to) +
            '<div class="breedChildInfo">' +
              '<div class="breedChildName" style="color:' + breedRarCol(pv.to.rarity) + '">' + toName + '</div>' +
              '<div class="breedChildSub"><span style="color:' + breedRarCol(pv.to.rarity) + '">★' + pv.to.rarity + '</span> ・ ' + breedFamJp(pv.to.family) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="breedNote">継承: パッシブ統合／個体値・上乗せは良い方／Lv1リセット</div>' +
          (pv.allowed ? '' : '<div class="breedMsg warn">' + pv.reason + '</div>') +
        '</div>';
      }
    } else {
      preview = '<div class="breedHint">親を2体えらぶと結果が出ます。<br>“適応する組み合わせ”なら低レアでも1位上げ。<br>ランクUP配合は両親Lv10以上が必要。</div>';
    }

    let pool = '';
    for (const ind of list) {
      const sp = C.speciesById(ind.speciesId); if (!sp) continue;
      const elig = C.breedEligible ? C.breedEligible(ind.uid) : true;
      const sel = ind.uid === breedA ? ' selA' : ind.uid === breedB ? ' selB' : '';
      const cls = 'invSlot' + (elig ? '' : ' cooling') + sel;
      const lvTag = '<span class="slotTag done">Lv' + ind.level + (ind.plus ? '+' + ind.plus : '') + '</span>';
      const lockTag = C.isLocked && C.isLocked(ind.uid) ? '<span class="slotTag lock">🔒</span>' : '';
      const depTag = C.isDeployedUid(ind.uid) ? '<span class="slotTag party">編</span>' : '';
      const selMark = sel ? '<span class="breedSelMark">' + (sel === ' selA' ? 'A' : 'B') + '</span>' : '';
      pool += '<div class="' + cls + '" data-bpick="' + ind.uid + '">' + thumb(sp) + lvTag + lockTag + depTag + selMark + '</div>';
    }

    const goDis = !(breedA && breedB && breedAllowed);
    listEl.innerHTML =
      '<div class="breedWrap">' +
        '<div class="breedParents">' + slotHtml(breedA, 'A') + '<div class="breedX">×</div>' + slotHtml(breedB, 'B') + '</div>' +
        '<div class="breedPreview">' + preview + '</div>' +
        '<button class="eqAction big breedGo" data-breedgo' + (goDis ? ' disabled' : '') + '>🧬 配合する</button>' +
        '<div class="ihSecLbl">素材プール (ロック中・編成中は選べません)</div>' +
        '<div class="breedPool grid">' + pool + '</div>' +
      '</div>';

    listEl.querySelectorAll('[data-bpick]').forEach((el) => el.addEventListener('click', () => {
      const uid = el.dataset.bpick;
      if (C.breedEligible && !C.breedEligible(uid)) return;
      if (uid === breedA) breedA = null;
      else if (uid === breedB) breedB = null;
      else if (!breedA) breedA = uid;
      else if (!breedB) breedB = uid;
      else { breedA = breedB; breedB = uid; } // 2枠埋まっていれば古い方を押し出す
      render();
    }));
    listEl.querySelectorAll('[data-bclear]').forEach((el) => el.addEventListener('click', () => {
      const u = el.dataset.bclear; if (u === breedA) breedA = null; else if (u === breedB) breedB = null; render();
    }));
    const go = listEl.querySelector('[data-breedgo]');
    if (go && !goDis) go.addEventListener('click', () => {
      const res = C.breedExecute(breedA, breedB);
      if (res && res.ok) {
        const sp = C.speciesById(res.toId);
        breedA = null; breedB = null;
        if (global.Celebrate) global.Celebrate.show({
          tier: sp ? '★' + sp.rarity : '', title: '✨ ' + (sp ? sp.name : res.toId) + (res.plus ? ' +' + res.plus : '') + ' 誕生！',
          subtitle: '配合成功！', color: breedRarCol(sp ? sp.rarity : 1), thumb: sp ? sp.thumb : '',
        });
      }
      render();
    });
  }

  // while the 仲間 tab is open and a switch cooldown is ticking, refresh the
  // countdown label; re-render once when it ends to re-enable the slots.
  let lastDownSig = '';
  function tickParty() {
    if (!expanded || currentTab !== 'party' || !panel) return;
    // 復活中の仲間のカウント/ロック状態が変わったら再描画
    const sig = global.TBHGame && global.TBHGame.partyDownInfo ? global.TBHGame.partyDownInfo() : '';
    if (sig !== lastDownSig) { lastDownSig = sig; render(); return; }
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
