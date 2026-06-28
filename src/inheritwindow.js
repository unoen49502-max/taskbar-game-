/* TBH - STEP 8-b (UI): パッシブの「継承昇華」＋「4枠の取捨選択」ウィンドウ。
 *
 *  仲間タブの「✨ パッシブ昇華・枠」から、装備合成窓(#fusewindow)と同じ作りの別窓として開く。
 *  - 対象個体を選び、その持つパッシブを一覧。
 *  - 採用/外す: 4枠まで採用 (どのパッシブをステに乗せるかの取捨選択)。
 *  - 昇華: 同ファミリーのパッシブを持つ別個体を素材に消費して段+1 (今回は段1→段2まで)。
 *          段2は頭打ち(段3効果は 8-c で実装予定)。ロック/編成中の個体は素材にならない。
 *  ロジックは collection.js (inheritInfo / inheritUpgrade / setPassiveEquipped 等)。ここは表示と操作。
 */
(function (global) {
  let win = null;
  let selUid = null; // 選択中の対象個体 uid
  let msg = ''; // 直近の操作結果メッセージ

  function ensure() {
    if (win) return;
    win = document.createElement('div');
    win.id = 'inheritwindow';
    win.innerHTML =
      '<div id="fwHeader"><span id="fwTitle">パッシブ昇華・枠</span>' +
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
    if (global.StageSelect && global.StageSelect.closeMap) global.StageSelect.closeMap(); // マップと排他
    if (global.FuseWindow && global.FuseWindow.close) global.FuseWindow.close(); // 合成窓と排他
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

  function render() {
    const C = global.Collection;
    if (!win || !C) return;
    const body = win.querySelector('#fwBody');
    const list = C.individualsSorted ? C.individualsSorted() : [];
    if (!list.length) {
      body.innerHTML = '<div class="fwHint">まだ仲間がいません。<br>図鑑でカケラを集めて仲間にしよう。</div>';
      return;
    }
    // 選択中個体が消えた(素材消費等)場合は先頭へ戻す
    if (!selUid || !list.some((i) => i.uid === selUid)) selUid = list[0].uid;

    // --- 対象セレクタ (横並びチップ) ---
    let chips = '<div class="ihChips">';
    for (const ind of list) {
      const sp = C.speciesById(ind.speciesId);
      const sel = ind.uid === selUid ? ' sel' : '';
      const lock = C.isLocked(ind.uid) ? ' 🔒' : '';
      chips += '<button class="ihChip' + sel + '" data-pick="' + ind.uid + '">' +
        (sp ? sp.name : ind.speciesId) + lock + '</button>';
    }
    chips += '</div>';

    // --- 選択中個体のパッシブ一覧 ---
    const ind = C.indByUid(selUid);
    const sp = ind && C.speciesById(ind.speciesId);
    const equipped = C.countEquipped(ind);
    const slots = C.PASSIVE_SLOTS;
    const dep = C.isDeployedUid(selUid);
    const locked = C.isLocked(selUid);
    let head = '<div class="ihHead">' +
      '<span class="ihName">' + (sp ? sp.name : selUid) + ' <span class="tipNo">No.' + (ind ? ind.num : '') + '</span></span>' +
      '<span class="ihSlots">採用 ' + equipped + '/' + slots + '</span>' +
      '<button class="eqAction' + (locked ? ' on' : '') + '" data-lock="' + selUid + '">' + (locked ? '🔒 ロック中' : 'ロック') + '</button>' +
      '</div>';

    const info = C.inheritInfo(selUid);
    let rows = '';
    if (!info.length) {
      rows = '<div class="fwHint">この個体はパッシブを持っていません。</div>';
    } else {
      for (const it of info) {
        const tierStr = '段' + it.tier;
        const eqBtn = it.equipped
          ? '<button class="eqAction" data-eq="0" data-i="' + it.index + '">外す</button>'
          : '<button class="eqAction' + (equipped < slots ? '' : ' off') + '" data-eq="1" data-i="' + it.index + '"' + (equipped < slots ? '' : ' disabled') + '>採用</button>';
        let upBtn;
        if (it.atMax) {
          upBtn = '<span class="ihMax">段3は今後実装</span>';
        } else {
          const can = it.canUpgrade;
          upBtn = '<button class="eqAction' + (can ? ' go' : '') + '" data-up="' + it.index + '"' + (can ? '' : ' disabled') +
            '>昇華 ' + it.matCount + '/' + it.need + '</button>';
        }
        rows += '<div class="fwRow' + (it.canUpgrade ? ' ready' : '') + '">' +
          '<span class="fwName">' + it.name + '</span>' +
          '<span class="ihTier' + (it.equipped ? ' on' : '') + '">' + tierStr + (it.equipped ? ' ●採用' : '') + '</span>' +
          '<span class="fwArrow"></span>' + eqBtn + upBtn +
          '</div>';
      }
    }
    const depNote = dep ? '<div class="fwHint">編成中の個体は継承素材になりません。</div>' : '';
    const hint = '<div class="fwHint">同ファミリーのパッシブを持つ個体を ' + (C.INHERIT ? C.INHERIT.need : 2) +
      ' 体食わせると段+1。<br>ロック中・編成中は素材になりません。</div>';
    const m = msg ? '<div class="toolRow"><span class="toolMsg">' + msg + '</span></div>' : '';

    body.innerHTML = '<div class="fwIntro">パッシブ昇華・枠管理</div>' + chips + head + rows + m + depNote + hint;

    // --- 配線 ---
    body.querySelectorAll('[data-pick]').forEach((b) =>
      b.addEventListener('click', () => { selUid = b.dataset.pick; msg = ''; render(); }));
    const lockBtn = body.querySelector('[data-lock]');
    if (lockBtn) lockBtn.addEventListener('click', () => { C.toggleLock(lockBtn.dataset.lock); render(); });
    body.querySelectorAll('[data-eq]').forEach((b) =>
      b.addEventListener('click', () => {
        const on = b.dataset.eq === '1';
        const ok = C.setPassiveEquipped(selUid, Number(b.dataset.i), on);
        msg = ok ? '' : (on ? '採用は4枠まで (どれかを外して)' : '');
        render();
      }));
    body.querySelectorAll('[data-up]').forEach((b) =>
      b.addEventListener('click', () => {
        const res = C.inheritUpgrade(selUid, Number(b.dataset.up));
        msg = res.ok
          ? '✨ ' + (C.PASSIVE_DEFS[res.family] ? C.PASSIVE_DEFS[res.family].name : res.family) + ' を段' + res.tier + 'へ昇華！ (素材 ' + res.consumed + '体)'
          : '昇華できません: ' + res.reason;
        render();
      }));
  }

  global.InheritWindow = { open, close, render, isOpen };
})(window);
