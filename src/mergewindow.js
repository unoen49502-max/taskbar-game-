/* TBH - STEP 9-d (UI v3): 個体の「合体・進化」ウィンドウ。
 *
 *  仲間タブの「🧬 がったい・進化」から、専用の別窓として開く (幅600・2カラム)。
 *  主体1体 ＋ 素材最大3体を選ぶと、投入の組み合わせで「進化」か「強化」かを事前判定し、
 *  どのモードでも「大きなビジュアル(主役のドット絵)」を主役に見せる。
 *
 *  レイアウト:
 *   左カラム(結果・非スクロール): ①主役ピッカー → 主役スリムバー → プレビュー(flex:1) → 実行ボタン(下部固定)
 *   右カラム(素材): ②素材スロット(最大3) → 素材プール(独立スクロール)
 *
 *  判定・数値はすべて Collection.mergePreview() の戻り値から描く (UI側でハードコードしない)。
 *  ロジックは collection.js。ここは表示と操作のみ。
 */
(function (global) {
  let win = null;
  let tipEl = null; // 素材ホバーの詳細ツールチップ (ルート直下に1枚)
  let selUid = null; // 主役(対象) uid
  let matSel = new Set(); // 選んだ素材 uid (最大 MERGE.maxMaterials)
  let msg = '';
  let detailOpen = false; // 強化プレビューの「詳細(全stat)」開閉

  const FAM_JP = {
    dragon: 'ドラゴン', demon: 'あくま', angel: 'てんし', golem: 'ゴーレム', aquatic: 'すいせい',
    beast: 'けもの', undead: 'アンデッド', slime: 'スライム', bird: 'とり',
  };
  const STAT_LBL = { hp: 'HP', atk: 'こうげき', def: 'ぼうぎょ', magic: 'まこう', magicRes: 'まぼう' };
  const famJp = (f) => FAM_JP[f] || f || '—';

  // キャラ★1〜5の色定義 (1か所集約)。ポートレート枠・★表示・進化前後で共用 (キャラ用の独立定義)。
  const CHAR_RARITY_COLOR = { 1: '#c9d2da', 2: '#5fe06a', 3: '#4aa8ff', 4: '#b95fe0', 5: '#ffcf3a' };
  const charRarityColor = (r) => CHAR_RARITY_COLOR[Math.max(1, Math.min(5, r || 1))];
  const SKILL_JP = { charge: 'チャージ', flurry: '連打', orb: '魔球', field: '設置', ult: '大技' };
  const skillJp = (k) => SKILL_JP[k] || k || '—';
  const pct = (v) => Math.round((v == null ? 1 : v) * 100) + '%';

  // レイアウト/演出の調整値は CSS 変数で外出し。
  const CSS = `
  #mergewindow{
    --mw-w:600px; --mw-left:1.32fr; --mw-right:1fr;
    --mw-chip:30px; --mw-slot:46px; --mw-portrait:98px; --mw-evo-portrait:88px;
    position:relative; left:0; bottom:96px; position:fixed;
    width:var(--mw-w); height:min(560px,calc(100vh - 104px));
    box-sizing:border-box; display:none; flex-direction:column; z-index:70;
    background:none; border:12px solid transparent; border-radius:0;
    border-image-source:url("../assets/ui/cpanel.png"); border-image-slice:6 fill;
    border-image-width:12px; border-image-repeat:stretch; image-rendering:pixelated;
    color:#eafaf0; padding:6px;
  }
  #mergewindow #fwBody{ flex:1; min-height:0; overflow:hidden; display:flex; flex-direction:column; padding:2px 2px 0; }
  #mergewindow .mwCols{ flex:1; min-height:0; display:grid; grid-template-columns:var(--mw-left) var(--mw-right); gap:8px; }
  /* 左カラム(結果): 非スクロール。preview だけ内部スクロール可・ボタンは常時見える */
  #mergewindow .mwLeft{ min-height:0; overflow:hidden; display:flex; flex-direction:column; gap:5px; }
  #mergewindow .mwRight{ min-height:0; display:flex; flex-direction:column; gap:4px; }
  /* ①主役ピッカー (スリムな横列) */
  #mergewindow .mwPicker{ flex:0 0 auto; }
  #mergewindow .mwChips{ display:flex; gap:4px; overflow-x:auto; padding-bottom:3px; }
  #mergewindow .mwChips .ihChipPic{ width:var(--mw-chip); height:var(--mw-chip); }
  /* 主役スリムバー */
  #mergewindow .mwHeroBar{ flex:0 0 auto; display:flex; align-items:center; gap:7px; padding:4px 7px;
    border-radius:7px; background:rgba(255,121,180,.14); box-shadow:inset 0 0 0 1px rgba(255,121,180,.4); }
  #mergewindow .mwHeroPic{ width:32px; height:32px; object-fit:contain; image-rendering:pixelated; flex:0 0 auto; }
  #mergewindow .mwHeroName{ flex:1; min-width:0; font-weight:800; color:#ffe7f2; font-size:14px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  #mergewindow .mwHeroMeta{ flex:0 0 auto; font-size:11px; color:#9fd9c0; white-space:nowrap; }
  #mergewindow .mwLockBtn{ flex:0 0 auto; width:26px; height:26px; padding:0; line-height:1; font-size:13px;
    border:none; border-radius:5px; cursor:pointer; background:#2a5f45; color:#eafaf0; }
  #mergewindow .mwLockBtn.on{ background:#c2477a; }
  /* プレビュー(flex:1)・実行ボタン(固定) */
  #mergewindow .mwPreview{ flex:1; min-height:0; overflow-y:auto; display:flex; flex-direction:column;
    background:rgba(13,34,28,.55); border-radius:9px; padding:6px; box-shadow:inset 0 0 0 1px rgba(255,210,74,.25); }
  #mergewindow .mwExec{ flex:0 0 auto; padding-top:5px; }
  /* モード帯 */
  #mergewindow .mwBanner{ font-family:"Melonano","MPLUSRounded1c",sans-serif; font-weight:800;
    text-align:center; padding:3px 0; border-radius:5px; margin-bottom:4px; letter-spacing:1px; font-size:14px; }
  #mergewindow .mwBanner.evo{ color:#5a3a00; background:linear-gradient(180deg,#ffe48a,#ffcf3a); box-shadow:inset 0 0 0 2px #b8860b; }
  #mergewindow .mwBanner.up{ color:#eafaf0; background:linear-gradient(180deg,#3a86c8,#2a5f8f); box-shadow:inset 0 0 0 2px #1c4a72; }
  #mergewindow .mwBanner.gray{ color:#e9e9f0; background:linear-gradient(180deg,#6b6b78,#484851); box-shadow:inset 0 0 0 2px #33333c; }
  /* 大ポートレート＋グロー */
  #mergewindow .mwHeroWrap{ text-align:center; margin:2px 0 4px; }
  #mergewindow .mwBig{ width:var(--mw-portrait); max-width:100%; height:auto; image-rendering:pixelated; display:inline-block; border-radius:10px; }
  #mergewindow .mwBig.up{ box-shadow:0 0 0 3px #4aa8ff, 0 0 15px rgba(74,168,255,.6); }
  #mergewindow .mwBig.evo{ box-shadow:0 0 0 3px #ffcf3a, 0 0 16px rgba(255,207,58,.7); }
  /* ゲインチップ */
  #mergewindow .mwGains{ display:flex; flex-wrap:wrap; gap:5px; justify-content:center; margin:2px 0 4px; }
  #mergewindow .mwGain{ font-size:12px; font-weight:800; color:#eafaf0; border-radius:6px; padding:2px 8px;
    background:rgba(74,168,255,.18); box-shadow:inset 0 0 0 1px rgba(127,224,164,.5);
    white-space:nowrap; font-variant-numeric:tabular-nums; }
  #mergewindow .mwGain .gk{ color:#bfe0ff; font-size:10px; margin-right:3px; font-weight:700; }
  #mergewindow .mwGain .gv{ color:#7fe0a4; }
  /* 強化度ゲージ */
  #mergewindow .mwGaugeLbl{ font-size:10px; color:#9fd9c0; text-align:center; margin-top:2px; }
  #mergewindow .mwGauge{ height:8px; border-radius:5px; background:rgba(255,255,255,.12); overflow:hidden; margin:2px 6px; }
  #mergewindow .mwGauge > i{ display:block; height:100%; background:linear-gradient(90deg,#4aa8ff,#7fe0a4); }
  /* 詳細トグル＋全stat */
  #mergewindow .mwDetailBtn{ align-self:center; font-size:11px; color:#bfe0ff; background:transparent; border:none; cursor:pointer; margin-top:3px; }
  #mergewindow .diffUp{ color:#7fe0a4; font-weight:700; }
  #mergewindow .diffDown{ color:#ff8f9e; font-weight:700; }
  #mergewindow .mwDiffRow{ display:grid; grid-template-columns:auto 1fr auto; align-items:center; gap:2px 6px; font-size:11px; margin:1px 2px; }
  #mergewindow .mwDiffK{ color:#ffb3d6; font-family:"Melonano","MPLUSRounded1c",sans-serif; }
  #mergewindow .mwDiffBA{ color:#cfe9da; font-variant-numeric:tabular-nums; text-align:right; white-space:nowrap; }
  #mergewindow .mwDiffV{ text-align:right; min-width:44px; white-space:nowrap; font-variant-numeric:tabular-nums; }
  /* 進化: from→to 横並び */
  #mergewindow .mwEvoFlow{ display:flex; align-items:center; justify-content:center; gap:8px; margin:4px 0 6px; }
  #mergewindow .mwEvoCard{ text-align:center; min-width:0; }
  #mergewindow .mwEvoBig{ width:var(--mw-evo-portrait); max-width:100%; height:auto; image-rendering:pixelated; border-radius:9px; display:block; margin:0 auto; }
  #mergewindow .mwEvoBig.res{ box-shadow:0 0 0 3px #ffcf3a, 0 0 14px rgba(255,207,58,.7); }
  #mergewindow .mwEvoArrow{ font-size:22px; font-weight:900; color:#ffd24b; flex:0 0 auto; }
  #mergewindow .mwEvoName{ font-size:12px; font-weight:700; color:#eafaf0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; margin-top:2px; }
  /* 不足: 主役→？シルエット */
  #mergewindow .mwSil{ width:var(--mw-evo-portrait); height:var(--mw-evo-portrait); border-radius:9px;
    background:rgba(255,255,255,.05); box-shadow:inset 0 0 0 2px rgba(255,255,255,.18);
    display:flex; align-items:center; justify-content:center; font-size:42px; font-weight:900; color:rgba(255,255,255,.4); margin:0 auto; }
  /* 補足テキスト */
  #mergewindow .mwNote{ font-size:11px; color:#cfe9da; text-align:center; line-height:1.5; }
  #mergewindow .mwWarn{ font-size:11px; color:#ff9aa2; text-align:center; }
  #mergewindow .mwUnmet{ font-size:11px; color:#ffe0b3; background:rgba(255,160,80,.12);
    border-radius:6px; padding:5px 8px; margin-top:5px; box-shadow:inset 0 0 0 1px rgba(255,200,120,.4); line-height:1.55; }
  #mergewindow .mwHint{ font-size:11px; color:#cfe9da; text-align:center; padding:6px; }
  /* 実行ボタン */
  #mergewindow .mwBtn{ width:100%; }
  #mergewindow .mwBtn.evo{ box-shadow:inset 0 0 0 2px #ffcf3a; }
  #mergewindow .mwBtn.up{ box-shadow:inset 0 0 0 2px #4aa8ff; }
  #mergewindow .mwBtn.evo.go{ filter:saturate(1.1) brightness(1.05); }
  /* ②素材スロット */
  #mergewindow .mwSlots{ flex:0 0 auto; display:flex; gap:5px; flex-wrap:wrap; }
  #mergewindow .mwSlot{ width:var(--mw-slot); height:var(--mw-slot); position:relative;
    border-style:solid; border-width:8px; border-color:transparent;
    border-image-source:url("../assets/ui/px_slot.png"); border-image-slice:4 fill; border-image-width:8px;
    border-image-repeat:stretch; image-rendering:pixelated; box-sizing:border-box;
    display:flex; align-items:center; justify-content:center; cursor:pointer; background:none; padding:0; }
  #mergewindow .mwSlot.empty{ opacity:.6; cursor:default; }
  #mergewindow .mwSlot .ihMatPic{ width:34px; height:34px; }
  /* 素材プール(独立スクロール) */
  #mergewindow .mwPool{ flex:1; min-height:0; overflow-y:auto; }
  #mergewindow .mwPoolGrid{ display:flex; flex-wrap:wrap; gap:5px; align-content:flex-start; }
  #mergewindow .ihMat, #mergewindow .mwSlot{ position:relative; }
  #mergewindow .mwNum{ position:absolute; top:-3px; left:-3px; z-index:2;
    background:#143b2c; color:#cfe9da; font-size:9px; font-weight:800; line-height:1.35; padding:0 3px; border-radius:3px; pointer-events:none; }
  /* ツールチップ (ルート直下・fixed でクリップ回避) */
  #mergewindow .mwTip{ position:fixed; z-index:120; display:none; pointer-events:none;
    max-width:210px; box-sizing:border-box; color:#eafaf0;
    background:linear-gradient(180deg,#17422d,#0e2a20); border-radius:6px; padding:6px 9px;
    box-shadow:inset 0 0 0 2px #ff79b4, 0 3px 8px rgba(0,0,0,.5); }
  #mergewindow .mwTipName{ font-size:13px; font-weight:800; margin-bottom:2px; }
  #mergewindow .mwTipRow{ font-size:11px; color:#cfe9da; line-height:1.4; }
  #mergewindow .mwTipWarn{ font-size:11px; color:#ffc1c1; font-weight:700; margin-top:2px; }
  /* 合体窓専用のメニュー押しやり幅 (fuse/inherit の .shifted=296px とは別クラスで干渉しない) */
  #inventory.shifted-merge{ left:612px; }
  `;

  function ensureCss() {
    if (document.getElementById('mergeWindowCss')) return;
    const st = document.createElement('style');
    st.id = 'mergeWindowCss';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function ensure() {
    if (win) return;
    ensureCss();
    win = document.createElement('div');
    win.id = 'mergewindow';
    win.innerHTML =
      '<div id="fwHeader"><span id="fwTitle">がったい・進化</span>' +
      '<button id="ihClose" title="閉じる">✕</button></div>' +
      '<div id="fwBody"></div>';
    document.body.appendChild(win);
    win.querySelector('#ihClose').addEventListener('click', close);
    win.style.display = 'none';
    // ツールチップ本体 (ルート直下。pool の overflow にクリップされない)
    tipEl = document.createElement('div');
    tipEl.className = 'mwTip';
    win.appendChild(tipEl);
    // ホバーはイベント委譲 (再描画後も効く)。TODO: touch fallback (タップで詳細パネル)
    win.addEventListener('mouseover', (e) => {
      const t = e.target.closest ? e.target.closest('.mwMat') : null;
      if (t && win.contains(t)) showTip(t);
    });
    win.addEventListener('mouseout', (e) => {
      const t = e.target.closest ? e.target.closest('.mwMat') : null;
      if (t && !t.contains(e.relatedTarget)) hideTip();
    });
    if (global.Collection && global.Collection.onChange) {
      global.Collection.onChange(() => { if (isOpen()) render(); });
    }
  }

  function isOpen() { return !!win && win.style.display !== 'none'; }

  function open() {
    ensure();
    if (global.StageSelect && global.StageSelect.closeMap) global.StageSelect.closeMap();
    if (global.FuseWindow && global.FuseWindow.close) global.FuseWindow.close();
    if (global.InheritWindow && global.InheritWindow.close) global.InheritWindow.close();
    win.style.display = 'flex';
    if (global.tbh && global.tbh.setWidth) global.tbh.setWidth('xwide'); // 幅600の2カラム用に一段広く
    const inv = document.getElementById('inventory');
    if (inv) inv.classList.add('shifted-merge');
    msg = '';
    detailOpen = false;
    render();
  }

  function close() {
    if (win) win.style.display = 'none';
    const inv = document.getElementById('inventory');
    if (inv) inv.classList.remove('shifted-merge');
    if (global.tbh && global.tbh.setWidth) global.tbh.setWidth(false);
  }

  function thumbHtml(src, cls) {
    return '<img class="' + (cls || 'ihChipPic') + '" src="' + (src || '') + '" alt="" draggable="false">';
  }

  // ===== 素材タイル (プール/スロット) =====
  function poolTileHtml(C, it) {
    const s = C.speciesById(it.speciesId);
    const lk = C.isLocked(it.uid);
    const dp = C.isDeployedUid(it.uid);
    const disabled = lk || dp;
    const sel = matSel.has(it.uid);
    const col = charRarityColor(s ? s.rarity : 1);
    const ring = sel ? '' : 'box-shadow:0 0 0 2px ' + col + ';';
    const dim = disabled ? 'opacity:.4;cursor:not-allowed;' : '';
    const tag = sel ? '<span class="ihMatTag">素材</span>'
      : (lk ? '<span class="ihMatTag" style="background:rgba(14,42,32,.85)">🔒</span>'
        : (dp ? '<span class="ihMatTag" style="background:rgba(70,140,180,.85)">編成</span>' : ''));
    const numBadge = '<span class="mwNum">No.' + it.num + '</span>';
    const clickAttr = disabled ? '' : ' data-mat="' + it.uid + '"';
    return '<button class="ihMat mwMat' + (sel ? ' use' : '') + '"' + clickAttr + ' data-uid="' + it.uid + '"' +
      ' style="' + dim + ring + '">' +
      thumbHtml(s ? s.thumb : '', 'ihMatPic') + numBadge + tag + '</button>';
  }

  function slotsHtml(C, cap) {
    const chosen = [...matSel];
    let out = '';
    for (let i = 0; i < cap; i++) {
      const uid = chosen[i];
      if (uid) {
        const it = C.indByUid(uid);
        const s = it && C.speciesById(it.speciesId);
        const col = charRarityColor(s ? s.rarity : 1);
        out += '<button class="mwSlot mwMat" data-slot="' + uid + '" data-uid="' + uid + '"' +
          ' style="box-shadow:0 0 0 2px ' + col + '" title="クリックで外す">' +
          thumbHtml(s ? s.thumb : '', 'ihMatPic') + '<span class="mwNum">No.' + (it ? it.num : '') + '</span></button>';
      } else {
        out += '<div class="mwSlot empty">＋</div>';
      }
    }
    return out;
  }

  // ===== ツールチップ =====
  function showTip(tile) {
    const C = global.Collection;
    if (!tipEl || !C) return;
    const uid = tile.dataset.uid;
    const it = C.indByUid(uid);
    if (!it) { hideTip(); return; }
    const s = C.speciesById(it.speciesId);
    const lk = C.isLocked(uid);
    const dp = C.isDeployedUid(uid);
    const col = charRarityColor(s ? s.rarity : 1);
    const iv = it.ivs || {};
    const ivTxt = 'HP' + pct(iv.hp) + ' 攻' + pct(iv.atk) + ' 防' + pct(iv.def) + ' 速' + pct(iv.spd);
    let warn = '';
    if (lk) warn = '<div class="mwTipWarn">🔒 ロック中 — 素材にできません</div>';
    else if (dp) warn = '<div class="mwTipWarn">編成中 — 素材にできません</div>';
    tipEl.innerHTML =
      '<div class="mwTipName">No.' + it.num + ' ' + (s ? s.name : uid) +
        ' <span style="color:' + col + '">★' + (s ? s.rarity || 1 : 1) + '</span></div>' +
      '<div class="mwTipRow">Lv' + it.level + ' ・ ' + skillJp(s ? s.skillType : null) + (it.rank ? ' ・ ' + it.rank : '') + '</div>' +
      '<div class="mwTipRow">個体値 ' + ivTxt + '</div>' + warn;
    placeTip(tile.getBoundingClientRect());
  }
  function hideTip() { if (tipEl) tipEl.style.display = 'none'; }
  function placeTip(rect) {
    if (!tipEl) return;
    tipEl.style.display = 'block';
    const tw = tipEl.offsetWidth, th = tipEl.offsetHeight;
    let top = rect.bottom + 6;
    if (top + th > window.innerHeight - 4) top = rect.top - th - 6; // 下端は上へ反転
    let left = rect.left;
    left = Math.max(4, Math.min(left, window.innerWidth - tw - 4));
    top = Math.max(4, top);
    tipEl.style.left = left + 'px';
    tipEl.style.top = top + 'px';
  }

  // ===== メイン描画 =====
  function render() {
    const C = global.Collection;
    if (!win || !C) return;
    hideTip();
    const body = win.querySelector('#fwBody');
    const list = C.individualsSorted ? C.individualsSorted() : [];
    if (!list.length) {
      body.innerHTML = '<div class="mwHint">まだ仲間がいません。<br>図鑑でカケラを集めて仲間にしよう。</div>';
      return;
    }
    if (!selUid || !list.some((i) => i.uid === selUid)) { selUid = list[0].uid; matSel.clear(); }
    matSel.forEach((u) => { if (u === selUid) matSel.delete(u); });

    const ind = C.indByUid(selUid);
    const sp = ind && C.speciesById(ind.speciesId);
    const cap = C.MERGE ? C.MERGE.maxMaterials : 3;
    const pv = C.mergePreview(selUid, [...matSel]);

    // --- 左カラム: 主役ピッカー → 主役バー → プレビュー → 実行ボタン ---
    const left =
      '<div class="mwLeft">' +
        pickerHtml(C, list) +
        heroBarHtml(C, ind, sp) +
        '<div class="mwPreview">' + previewHtml(C, ind, pv) + '</div>' +
        '<div class="mwExec">' + executeBtnHtml(pv) + (msg ? '<div class="mwNote" style="margin-top:4px">' + msg + '</div>' : '') + '</div>' +
      '</div>';

    // --- 右カラム: 素材スロット → 素材プール ---
    let pool = '';
    for (const it of list) { if (it.uid !== selUid) pool += poolTileHtml(C, it); }
    const right =
      '<div class="mwRight">' +
        '<div class="ihSecLbl">② 素材 (最大 ' + cap + ')</div>' +
        '<div class="mwSlots">' + slotsHtml(C, cap) + '</div>' +
        '<div class="ihSecLbl">素材プール (ロック中・編成中は選べません)</div>' +
        '<div class="mwPool"><div class="mwPoolGrid">' + pool + '</div></div>' +
      '</div>';

    // スクロール位置の保持 (プール/チップ/プレビュー内部)
    const scroll = (sel, prop) => { const e = body.querySelector(sel); return e ? e[prop] : 0; };
    const poolTop = scroll('.mwPool', 'scrollTop');
    const chipsLeft = scroll('.mwChips', 'scrollLeft');
    const prevTop = scroll('.mwPreview', 'scrollTop');

    body.innerHTML = '<div class="mwCols">' + left + right + '</div>';

    const restore = (sel, prop, val) => { const e = body.querySelector(sel); if (e) e[prop] = val; };
    restore('.mwPool', 'scrollTop', poolTop);
    restore('.mwChips', 'scrollLeft', chipsLeft);
    restore('.mwPreview', 'scrollTop', prevTop);

    bind(body, C, cap);
  }

  // ①主役ピッカー (スリムな横列)
  function pickerHtml(C, list) {
    let chips = '<div class="mwPicker"><div class="ihSecLbl">① 主役を選ぶ</div><div class="mwChips">';
    for (const it of list) {
      const s = C.speciesById(it.speciesId);
      const on = it.uid === selUid ? ' sel' : '';
      const lk = C.isLocked(it.uid) ? '<span class="ihChipLk">🔒</span>' : '';
      chips += '<button class="ihChip' + on + '" data-pick="' + it.uid + '" title="' + (s ? s.name : '') + '">' +
        thumbHtml(s ? s.thumb : '', 'ihChipPic') + lk + '</button>';
    }
    return chips + '</div></div>';
  }

  // 主役スリムバー (小さめサムネ＋名前1行＋Lv/★＋ロックアイコン)
  function heroBarHtml(C, ind, sp) {
    const rarity = sp ? sp.rarity || 1 : 1;
    const locked = C.isLocked(selUid);
    return '<div class="mwHeroBar">' +
      thumbHtml(sp ? sp.thumb : '', 'mwHeroPic') +
      '<span class="mwHeroName">' + (sp ? sp.name : selUid) + '</span>' +
      '<span class="mwHeroMeta">No.' + (ind ? ind.num : '') + ' ・ Lv' + (ind ? ind.level : 1) +
        ' ・ <span style="color:' + charRarityColor(rarity) + '">★' + rarity + '</span></span>' +
      '<button class="mwLockBtn' + (locked ? ' on' : '') + '" data-lock="' + selUid + '" title="' + (locked ? 'ロック中' : 'ロック') + '">' +
        (locked ? '🔒' : '🔓') + '</button>' +
      '</div>';
  }

  // ===== プレビュー: モード別に大ビジュアルを主役に =====
  function previewHtml(C, ind, pv) {
    const evo = pv && pv.evo;
    const mode = pv ? pv.mode : 'upgrade';
    if (mode === 'evolve') {
      return '<div class="mwBanner evo">✨ 進化します</div>' + evolveVisualHtml(C, ind, pv, evo);
    }
    if (evo) { // 強化扱いだが進化の受け皿あり=未達
      return '<div class="mwBanner gray">◇ 進化まであと少し</div>' + unmetVisualHtml(C, ind, pv, evo);
    }
    return '<div class="mwBanner up">⬆ 強化します</div>' + strengthenVisualHtml(C, ind, pv);
  }

  // 強化: 大きな主役ドット＋青光＋ゲインチップ＋強化度ゲージ＋(詳細で全stat)
  function strengthenVisualHtml(C, ind, pv) {
    const sp = C.speciesById(ind.speciesId);
    let h = '<div class="mwHeroWrap">' + thumbHtml(sp ? sp.thumb : '', 'mwBig up') + '</div>';
    const keys = (C.MERGE && C.MERGE.statKeys) || ['hp', 'atk', 'def', 'magic', 'magicRes'];
    const gains = keys.map((k) => ({ k, d: Math.round((pv.delta && pv.delta[k]) || 0) }))
      .filter((g) => g.d > 0).sort((a, b) => b.d - a.d);
    if (gains.length) {
      h += '<div class="mwGains">' + gains.map((g) =>
        '<span class="mwGain"><span class="gk">' + (STAT_LBL[g.k] || g.k) + '</span><span class="gv">+' + g.d + '</span></span>'
      ).join('') + '</div>';
      // 強化度ゲージ (現在の上乗せ＋今回delta の 対上限 平均)
      let cur = 0, cap = 0;
      for (const k of keys) { cur += ((pv.cur && pv.cur[k]) || 0) + ((pv.delta && pv.delta[k]) || 0); cap += (pv.cap && pv.cap[k]) || 0; }
      const fill = cap > 0 ? Math.min(100, Math.round(cur / cap * 100)) : 0;
      h += '<div class="mwGaugeLbl">強化度 ' + fill + '%</div><div class="mwGauge"><i style="width:' + fill + '%"></i></div>';
    } else {
      h += '<div class="mwNote">素材を選ぶと上乗せ量が出ます (上限に近いほど鈍化)</div>';
    }
    // 詳細トグル (全stat 前後＋↑↓)
    h += '<button class="mwDetailBtn" data-detail="1">' + (detailOpen ? '▲ 詳細をとじる' : '▼ 全ステータスを見る') + '</button>';
    if (detailOpen) h += detailRowsHtml(C, ind, pv, keys);
    return h;
  }

  function detailRowsHtml(C, ind, pv, keys) {
    const before = C.statsOf(ind);
    let rows = '<div style="margin-top:3px">';
    for (const k of keys) {
      const d = Math.round((pv.delta && pv.delta[k]) || 0);
      const b = Math.round(before[k] || 0);
      const a = b + d;
      rows += '<div class="mwDiffRow">' +
        '<span class="mwDiffK">' + (STAT_LBL[k] || k) + '</span>' +
        '<span class="mwDiffBA">' + b + ' → ' + a + '</span>' +
        '<span class="mwDiffV ' + (d > 0 ? 'diffUp' : '') + '">' + (d > 0 ? '+' + d + ' ↑' : '±0') + '</span>' +
        '</div>';
    }
    return rows + '</div>';
  }

  // 進化: from→to 横並び＋金光＋★色変化＋Lvリセット/引き継ぎ/分岐
  function evolveVisualHtml(C, ind, pv, evo) {
    const from = pv.from, to = pv.to;
    const fromCol = charRarityColor(from ? from.rarity : 1);
    const toCol = charRarityColor(to ? to.rarity : 1);
    let h = '<div class="mwEvoFlow">' +
      '<div class="mwEvoCard">' + thumbHtml(from ? from.thumb : '', 'mwEvoBig') +
        '<div class="mwEvoName">' + (from ? from.name : '') + '</div>' +
        '<div style="color:' + fromCol + '">★' + (from ? from.rarity : '') + '</div></div>' +
      '<div class="mwEvoArrow">→</div>' +
      '<div class="mwEvoCard">' + thumbHtml(to ? to.thumb : '', 'mwEvoBig res') +
        '<div class="mwEvoName">' + (to ? to.name : '') + '</div>' +
        '<div style="color:' + toCol + '">★' + (to ? to.rarity : '') + ' ✨</div></div>' +
      '</div>';
    h += '<div class="mwWarn">⚠ Lvが1にリセットされます</div>';
    h += '<div class="mwNote">✓ パッシブ4枠・合体の上乗せステは引き継ぎ</div>';
    if (evo && evo.kind === 'branch') {
      const hint = evo.branches.map((b) => {
        const t = C.speciesById(b.to);
        return (b.highRarity ? '高レア' : '') + famJp(b.matFamily) + '系' + b.matCount + '体→' + (t ? t.name : b.to);
      }).join(' / ');
      h += '<div class="mwNote" style="margin-top:2px">分岐: ' + hint + '</div>';
    }
    return h;
  }

  // 不足: 主役→？シルエット＋足りないものを名指し＋強化フォールバック
  function unmetVisualHtml(C, ind, pv, evo) {
    const sp = C.speciesById(ind.speciesId);
    let h = '<div class="mwEvoFlow">' +
      '<div class="mwEvoCard">' + thumbHtml(sp ? sp.thumb : '', 'mwEvoBig') +
        '<div class="mwEvoName">' + (sp ? sp.name : '') + '</div></div>' +
      '<div class="mwEvoArrow">→</div>' +
      '<div class="mwEvoCard"><div class="mwSil">？</div>' +
        '<div class="mwEvoName" style="color:#c9c9d2">進化先</div></div>' +
      '</div>';
    const items = [];
    if (!evo.levelOk) items.push('主役Lv' + evo.levelNeed + '必要 (現在' + (ind ? ind.level : 1) + ')');
    if (evo.kind === 'line') {
      if (evo.have < evo.need) items.push(famJp(evo.family) + '系 あと' + (evo.need - evo.have) + '体');
    } else if (evo.kind === 'branch') {
      for (const b of evo.branches) {
        if (b.have < b.matCount) {
          const t = C.speciesById(b.to);
          items.push((b.highRarity ? '高レア' : '') + famJp(b.matFamily) + '系 あと' + (b.matCount - b.have) + '体 → ' + (t ? t.name : b.to));
        }
      }
    }
    h += '<div class="mwUnmet"><b>進化まで:</b><br>' + (items.length ? items.map((s) => '・' + s).join('<br>') : '条件確認中') +
      '<div class="mwNote" style="margin-top:3px;color:#9aa6a2">このまま「強化」はできます。</div></div>';
    return h;
  }

  // 実行ボタン (モード連動: 進化=金 / 強化=青)
  function executeBtnHtml(pv) {
    const mode = pv ? pv.mode : 'upgrade';
    const enough = !!(pv && (mode === 'evolve' || (mode === 'upgrade' && matSel.size > 0)));
    const label = mode === 'evolve' ? '✨ 進化させる' : '⬆ 強化する';
    const cls = 'eqAction big mwBtn ' + (mode === 'evolve' ? 'evo' : 'up') + (enough ? ' go' : '');
    return '<button class="' + cls + '" data-merge="1"' + (enough ? '' : ' disabled') + '>' +
      (matSel.size ? label + ' (素材' + matSel.size + ')' : '素材を選んでください') + '</button>';
  }

  // ===== 配線 =====
  function bind(body, C, cap) {
    body.querySelectorAll('[data-pick]').forEach((b) =>
      b.addEventListener('click', () => { selUid = b.dataset.pick; matSel.clear(); msg = ''; detailOpen = false; render(); }));
    const lockBtn = body.querySelector('[data-lock]');
    if (lockBtn) lockBtn.addEventListener('click', () => { C.toggleLock(lockBtn.dataset.lock); render(); });
    body.querySelectorAll('[data-mat]').forEach((b) =>
      b.addEventListener('click', () => { addMat(b.dataset.mat, cap); }));
    body.querySelectorAll('[data-slot]').forEach((b) =>
      b.addEventListener('click', () => { matSel.delete(b.dataset.slot); msg = ''; render(); }));
    const det = body.querySelector('[data-detail]');
    if (det) det.addEventListener('click', () => { detailOpen = !detailOpen; render(); });
    const mg = body.querySelector('[data-merge]');
    if (mg) mg.addEventListener('click', doMerge);
  }

  function addMat(uid, cap) {
    if (matSel.has(uid)) matSel.delete(uid);
    else {
      if (matSel.size >= cap) { const first = matSel.values().next().value; matSel.delete(first); }
      matSel.add(uid);
    }
    msg = '';
    render();
  }

  // 実行: 進化(破壊的=Lvリセット)は確認ダイアログを挟む。強化は確認なしで即実行。
  function doMerge() {
    const C = global.Collection;
    const pv = C.mergePreview(selUid, [...matSel]);
    if (pv && pv.mode === 'evolve' && global.ConfirmDialog) {
      const toName = pv.to ? pv.to.name : '上位種';
      global.ConfirmDialog.show({
        title: '進化の確認',
        body: '<b>' + toName + '</b> に進化させます。<br>Lvが1にリセットされます（パッシブ・上乗せステは引き継ぎ）。<br>よろしいですか？',
        okLabel: '✨ 進化', cancelLabel: 'やめる',
        onOk: execMerge,
      });
      return;
    }
    execMerge();
  }

  function execMerge() {
    const C = global.Collection;
    const res = C.mergeExecute(selUid, [...matSel]);
    if (res.ok && res.mode === 'evolve') {
      const toSp = C.speciesById(res.toId);
      msg = '✨ ' + (toSp ? toSp.name : res.toId) + ' に進化！ (Lv1・パッシブ/上乗せ継承)';
      // 進化=上位種(=高個体)ができた瞬間。中央に「できた！」お祝い演出。
      if (global.Celebrate) {
        const rar = toSp ? (toSp.rarity || 1) : 1;
        global.Celebrate.show({
          tier: '★' + rar,
          title: '✨ ' + (toSp ? toSp.name : res.toId) + ' に進化！',
          subtitle: '高個体があらわれた！',
          color: charRarityColor(rar),
          thumb: toSp ? toSp.thumb : '',
        });
      }
    } else if (res.ok && res.mode === 'upgrade') {
      const parts = [];
      for (const k in (res.delta || {})) if (res.delta[k] > 0) parts.push((STAT_LBL[k] || k) + '+' + res.delta[k]);
      msg = '✅ 強化: ' + (parts.length ? parts.join(' / ') : 'わずかに上昇') + ' (素材' + res.consumed + '体)';
    } else {
      msg = '合体できません: ' + (res.reason || '不明');
    }
    matSel.clear();
    detailOpen = false;
    render();
  }

  global.MergeWindow = { open, close, render, isOpen };
})(window);
