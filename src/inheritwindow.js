/* TBH - STEP 8-b (UI): パッシブの「継承昇華」＋「4枠の取捨選択」ウィンドウ。
 *
 *  仲間タブの「✨ パッシブ昇華・枠」から、装備合成窓と同じ作りの別窓として開く。
 *  視覚的に「主役(このキャラ) ＋ 素材(こっちのキャラ) → 結果」が分かる作りにしている:
 *   - 上段: 主役の選択 (サムネ) と、その持つパッシブ(効果テキストつき)。
 *   - パッシブを1つ選ぶと、昇華プレビュー(主役 ＋ 素材サムネ → 段+1後の効果) を表示。
 *   - 素材は「同ファミリーを持つ・ロック/編成外」の個体から選べる(クリックで選択/解除)。
 *   - 採用/外す で 4枠の取捨選択。最下部に全パッシブの効果一覧(凡例)。
 *  ロジックは collection.js。ここは表示と操作のみ。
 */
(function (global) {
  let win = null;
  let selUid = null; // 主役(対象) uid
  let selIdx = null; // 昇華するパッシブの index (主役のプール内)
  let matSel = new Set(); // 手動で選んだ素材 uid (未選択なら先頭から自動)
  let legendOpen = false; // 効果一覧の開閉
  let msg = '';

  function ensure() {
    if (win) return;
    win = document.createElement('div');
    win.id = 'inheritwindow';
    win.innerHTML =
      '<div id="fwHeader"><span id="fwTitle">パッシブ パワーアップ・枠</span>' +
      '<button id="ihClose" title="閉じる">✕</button></div>' +
      '<div id="fwBody"></div>';
    document.body.appendChild(win);
    win.querySelector('#ihClose').addEventListener('click', close);
    win.style.display = 'none';
    if (global.Collection && global.Collection.onChange) {
      global.Collection.onChange(() => { if (isOpen()) render(); });
    }
  }

  function isOpen() { return !!win && win.style.display !== 'none'; }

  function open() {
    ensure();
    if (global.StageSelect && global.StageSelect.closeMap) global.StageSelect.closeMap();
    if (global.FuseWindow && global.FuseWindow.close) global.FuseWindow.close();
    if (global.MergeWindow && global.MergeWindow.close) global.MergeWindow.close(); // 合体窓と排他
    win.style.display = 'flex';
    if (global.tbh && global.tbh.setWidth) global.tbh.setWidth(true);
    const inv = document.getElementById('inventory');
    if (inv) inv.classList.add('shifted');
    msg = '';
    render();
  }

  function close() {
    if (win) win.style.display = 'none';
    const inv = document.getElementById('inventory');
    if (inv) inv.classList.remove('shifted');
    if (global.tbh && global.tbh.setWidth) global.tbh.setWidth(false);
  }

  // family → 表示色(凡例・バッジ)。系統が一目で分かるように。
  const FAM_COLOR = {
    power: '#ff7b6b', guard: '#7bb4ff', vigor: '#7bdf8c', swift: '#ffd24b',
    crit: '#ff8ad6', erode: '#b894ff', grace: '#6fe6c7', greed: '#ffcf6f',
  };

  function thumbHtml(src, cls) {
    return '<img class="' + (cls || 'ihPic') + '" src="' + (src || '') + '" alt="" draggable="false">';
  }

  function render() {
    const C = global.Collection;
    if (!win || !C) return;
    const body = win.querySelector('#fwBody');
    const list = C.individualsSorted ? C.individualsSorted() : [];
    const defs = C.PASSIVE_DEFS || {};
    if (!list.length) {
      body.innerHTML = '<div class="fwHint">まだ仲間がいません。<br>図鑑でカケラを集めて仲間にしよう。</div>' + legendHtml(C, defs);
      bindLegend(body);
      return;
    }
    if (!selUid || !list.some((i) => i.uid === selUid)) { selUid = list[0].uid; selIdx = null; matSel.clear(); }

    const ind = C.indByUid(selUid);
    const sp = ind && C.speciesById(ind.speciesId);
    const equipped = C.countEquipped(ind);
    const slots = C.PASSIVE_SLOTS;
    const locked = C.isLocked(selUid);
    const dep = C.isDeployedUid(selUid);

    // --- 主役セレクタ (サムネのチップ) ---
    let chips = '<div class="ihSecLbl">① 主役を選ぶ</div><div class="ihChips">';
    for (const it of list) {
      const s = C.speciesById(it.speciesId);
      const on = it.uid === selUid ? ' sel' : '';
      const lk = C.isLocked(it.uid) ? '<span class="ihChipLk">🔒</span>' : '';
      chips += '<button class="ihChip' + on + '" data-pick="' + it.uid + '" title="' + (s ? s.name : '') + '">' +
        thumbHtml(s ? s.thumb : '', 'ihChipPic') + lk + '</button>';
    }
    chips += '</div>';

    // --- 主役カード ---
    const head = '<div class="ihHero">' +
      thumbHtml(sp ? sp.thumb : '', 'ihHeroPic') +
      '<div class="ihHeroInfo">' +
        '<div class="ihName">' + (sp ? sp.name : selUid) + ' <span class="tipNo">No.' + (ind ? ind.num : '') + '</span></div>' +
        '<div class="ihSub">Lv ' + (ind ? ind.level : 1) + ' ・ 採用 ' + equipped + '/' + slots + (dep ? ' ・ 編成中' : '') + '</div>' +
      '</div>' +
      '<button class="eqAction' + (locked ? ' on' : '') + '" data-lock="' + selUid + '">' + (locked ? '🔒 ロック中' : 'ロック') + '</button>' +
      '</div>';

    // --- 主役のパッシブ一覧 (効果テキストつき・クリックで昇華対象に) ---
    const info = C.inheritInfo(selUid);
    if (selIdx != null && !info[selIdx]) selIdx = null;
    let rows = '<div class="ihSecLbl">② パッシブ (クリックでパワーアップ対象を選択)</div>';
    if (!info.length) {
      rows += '<div class="fwHint">この個体はパッシブを持っていません。</div>';
    } else {
      for (const it of info) {
        const col = FAM_COLOR[it.family] || '#9fd9c0';
        const picked = selIdx === it.index ? ' picked' : '';
        const eqBtn = it.equipped
          ? '<button class="eqAction sm" data-eq="0" data-i="' + it.index + '">外す</button>'
          : '<button class="eqAction sm' + (equipped < slots ? '' : ' off') + '" data-eq="1" data-i="' + it.index + '"' + (equipped < slots ? '' : ' disabled') + '>採用</button>';
        const tag = it.atMax
          ? '<span class="ihMax">' + C.passiveTierLabel(it.tier) + '(最大)</span>'
          : '<span class="ihCanTag' + (it.canUpgrade ? ' ok' : '') + '">素材 ' + it.matCount + '/' + it.need + '</span>';
        rows += '<div class="ihPass' + picked + '" data-sel="' + it.index + '">' +
          '<span class="ihBadge" style="background:' + col + '">' + (defs[it.family] ? defs[it.family].short : '?') + '</span>' +
          '<div class="ihPassMid">' +
            '<div class="ihPassTop"><b>' + it.name + '</b> <span class="ihTier">' + C.passiveTierLabel(it.tier) + '</span>' + (it.equipped ? '<span class="ihEq">採用中</span>' : '') + '</div>' +
            '<div class="ihEff">' + it.effectNow + '</div>' +
          '</div>' + tag + eqBtn +
          '</div>';
      }
    }

    // --- 昇華プレビュー (主役 ＋ 素材 → 結果) ---
    let preview = '';
    if (selIdx != null && info[selIdx]) {
      const it = info[selIdx];
      if (it.atMax) {
        preview = '<div class="ihPrev"><div class="ihSecLbl">③ パワーアップ</div>' +
          '<div class="fwHint">この「' + it.name + '」は' + C.passiveTierLabel(it.tier) + '（最大）です。<br>' + C.passiveTierLabel(it.tier + 1) + 'の効果は今後実装予定です。</div></div>';
      } else {
        const mats = C.inheritMaterialList(selUid, it.family);
        // 消費される素材 = 手動選択(need 個) があればそれ、無ければ先頭から need 個
        let chosen = [...matSel].filter((u) => mats.some((m) => m.uid === u));
        const auto = chosen.length < it.need;
        const consume = (auto ? mats.slice(0, it.need).map((m) => m.uid) : chosen.slice(0, it.need));
        const consumeSet = new Set(consume);
        const col = FAM_COLOR[it.family] || '#9fd9c0';
        // 主役(現在) → 結果(段+1) の対比 ＋ 中央に素材サムネ
        let matPics = '';
        if (!mats.length) {
          matPics = '<div class="ihNoMat">同じ「' + it.name + '」を持つ個体がいません<br>(ロック中・編成中は素材になりません)</div>';
        } else {
          for (const m of mats) {
            const use = consumeSet.has(m.uid) ? ' use' : '';
            matPics += '<button class="ihMat' + use + '" data-mat="' + m.uid + '" title="' + m.name + ' Lv' + m.level + '">' +
              thumbHtml(m.thumb, 'ihMatPic') + (consumeSet.has(m.uid) ? '<span class="ihMatTag">素材</span>' : '') + '</button>';
          }
        }
        const enough = mats.length >= it.need;
        preview =
          '<div class="ihPrev"><div class="ihSecLbl">③ パワーアップ プレビュー</div>' +
          '<div class="ihFlow">' +
            '<div class="ihCard">' + thumbHtml(sp ? sp.thumb : '', 'ihCardPic') +
              '<div class="ihCardName">' + (sp ? sp.name : '') + '</div>' +
              '<div class="ihCardP" style="color:' + col + '">' + it.name + ' ' + C.passiveTierLabel(it.tier) + '</div>' +
              '<div class="ihCardEff">' + it.effectNow + '</div></div>' +
            '<div class="ihArrowBig">→</div>' +
            '<div class="ihCard res">' + thumbHtml(sp ? sp.thumb : '', 'ihCardPic') +
              '<div class="ihCardName">' + (sp ? sp.name : '') + '</div>' +
              '<div class="ihCardP" style="color:' + col + '">' + it.name + ' ' + C.passiveTierLabel(it.tier + 1) + ' ✨</div>' +
              '<div class="ihCardEff up">' + it.effectNext + '</div></div>' +
          '</div>' +
          '<div class="ihMatLbl">素材に使う個体 ' + Math.min(consume.length, it.need) + '/' + it.need +
            (auto && mats.length ? ' <span class="ihAuto">(自動選択中・クリックで指定)</span>' : '') + '</div>' +
          '<div class="ihMats">' + matPics + '</div>' +
          '<button class="eqAction big' + (enough ? ' go' : '') + '" data-up="' + it.index + '"' + (enough ? '' : ' disabled') + '>' +
            (enough ? '✨ ' + it.name + ' を' + C.passiveTierLabel(it.tier + 1) + 'へパワーアップ' : '素材が足りません (' + mats.length + '/' + it.need + ')') +
          '</button>' +
          '</div>';
      }
    }

    const m = msg ? '<div class="toolRow"><span class="toolMsg">' + msg + '</span></div>' : '';
    body.innerHTML = chips + head + rows + preview + m + legendHtml(C, defs);

    // --- 配線 ---
    body.querySelectorAll('[data-pick]').forEach((b) =>
      b.addEventListener('click', () => { selUid = b.dataset.pick; selIdx = null; matSel.clear(); msg = ''; render(); }));
    const lockBtn = body.querySelector('[data-lock]');
    if (lockBtn) lockBtn.addEventListener('click', () => { C.toggleLock(lockBtn.dataset.lock); render(); });
    body.querySelectorAll('[data-sel]').forEach((el) =>
      el.addEventListener('click', () => { selIdx = Number(el.dataset.sel); matSel.clear(); msg = ''; render(); }));
    body.querySelectorAll('[data-eq]').forEach((b) =>
      b.addEventListener('click', (e) => {
        e.stopPropagation(); // パッシブ選択(data-sel)へ伝播させない
        const on = b.dataset.eq === '1';
        const ok = C.setPassiveEquipped(selUid, Number(b.dataset.i), on);
        msg = ok ? '' : (on ? '採用は4枠まで (どれかを外して)' : '');
        render();
      }));
    body.querySelectorAll('[data-mat]').forEach((b) =>
      b.addEventListener('click', () => {
        const u = b.dataset.mat;
        if (matSel.has(u)) matSel.delete(u);
        else {
          if (selIdx != null && info[selIdx] && matSel.size >= info[selIdx].need) {
            const first = matSel.values().next().value; matSel.delete(first); // 上限超えは古いものと入替
          }
          matSel.add(u);
        }
        render();
      }));
    const up = body.querySelector('[data-up]');
    if (up) up.addEventListener('click', () => {
      const idx = Number(up.dataset.up);
      const fam = info[idx] && info[idx].family;
      const eligible = new Set(C.inheritMaterialUids(selUid, fam));
      const chosen = [...matSel].filter((u) => eligible.has(u));
      const res = C.inheritUpgrade(selUid, idx, chosen.length ? chosen : null);
      msg = res.ok
        ? '✨ ' + (defs[res.family] ? defs[res.family].name : res.family) + ' を' + C.passiveTierLabel(res.tier) + 'へパワーアップ！ (素材 ' + res.consumed + '体)'
        : 'パワーアップできません: ' + res.reason;
      matSel.clear();
      render();
    });
    bindLegend(body);
  }

  // 全8パッシブの効果一覧 (段1 / 段2)。「どんな効果か」をいつでも確認できる凡例。
  function legendHtml(C, defs) {
    const fams = Object.keys(defs);
    let rows = '';
    for (const f of fams) {
      const col = FAM_COLOR[f] || '#9fd9c0';
      rows += '<div class="ihLegRow">' +
        '<span class="ihBadge" style="background:' + col + '">' + defs[f].short + '</span>' +
        '<b class="ihLegName">' + defs[f].name + '</b>' +
        '<span class="ihLegEff">' + C.passiveTierLabel(1) + ': ' + C.passiveEffectAt(f, 1) + '<br>' +
          C.passiveTierLabel(2) + ': ' + C.passiveEffectAt(f, 2) + '<br>' +
          '<span class="ihLeg3">' + C.passiveTierLabel(3) + ': ' + C.passiveEffectAt(f, 3) + '</span><br>' +
          '<span class="ihLeg4">' + C.passiveTierLabel(4) + ': ' + C.passiveEffectAt(f, 4) + '</span></span>' +
        '</div>';
    }
    return '<button class="ihLegToggle" data-legtog>' + (legendOpen ? '▼' : '▶') + ' パッシブの効果一覧</button>' +
      '<div class="ihLeg" style="display:' + (legendOpen ? 'block' : 'none') + '">' + rows + '</div>';
  }
  function bindLegend(body) {
    const t = body.querySelector('[data-legtog]');
    if (t) t.addEventListener('click', () => { legendOpen = !legendOpen; render(); });
  }

  global.InheritWindow = { open, close, render, isOpen };
})(window);
