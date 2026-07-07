/* TBH - STEP 9-c (UI): 装備合成のウィンドウ。
 *
 *  メインメニュー(#inventory)の「左横」に、ワールドマップ(#mapwindow)と同じ作りの別ウィンドウ
 *  として開く。開くとウィンドウ幅を広げ(setWidth)、メニューを右へずらして左側に合成窓を出す。
 *  合成ロジックは equipment.js (同レア need 個 → 1段上1個)。ここは表示と操作だけ。
 */
(function (global) {
  let win = null; // 合成ウィンドウ要素 (遅延生成)
  let lastResult = null; // 直近の合成結果 (ワクワク表示用)

  function ensure() {
    if (win) return;
    win = document.createElement('div');
    win.id = 'fusewindow';
    win.innerHTML =
      '<div id="fwHeader"><span id="fwTitle">そうび合成</span>' +
      '<button id="fwClose" title="閉じる">✕</button></div>' +
      '<div id="fwBody"></div>';
    document.body.appendChild(win);
    win.querySelector('#fwClose').addEventListener('click', close);
    win.style.display = 'none';
    // ドロップ/変換/合成で個数が変わったら、開いていれば作り直す
    if (global.Equipment && global.Equipment.onChange) {
      global.Equipment.onChange(() => { if (isOpen()) render(); });
    }
  }

  function isOpen() {
    return !!win && win.style.display !== 'none';
  }

  function open() {
    ensure();
    if (global.StageSelect && global.StageSelect.closeMap) global.StageSelect.closeMap(); // マップとは排他
    if (global.InheritWindow && global.InheritWindow.close) global.InheritWindow.close(); // 昇華窓と排他
    if (global.MergeWindow && global.MergeWindow.close) global.MergeWindow.close(); // 合体窓と排他
    win.style.display = 'flex';
    if (global.tbh && global.tbh.setWidth) global.tbh.setWidth(true); // ウィンドウを広げる
    const inv = document.getElementById('inventory');
    if (inv) inv.classList.add('shifted'); // メニューを右へずらして左に合成窓を出す
    lastResult = null;
    render();
  }

  function close() {
    if (win) win.style.display = 'none';
    const inv = document.getElementById('inventory');
    if (inv) inv.classList.remove('shifted');
    if (global.tbh && global.tbh.setWidth) global.tbh.setWidth(false);
  }

  function render() {
    const Eq = global.Equipment;
    if (!win || !Eq) return;
    const body = win.querySelector('#fwBody');
    const counts = Eq.countsByRarity(); // 非ロック・ストックのレア別個数 (装着中は除外済み)
    const need = Eq.FUSE.need;
    let rows = '';
    for (const r of Eq.RARITIES) {
      const nxt = Eq.nextRarity(r);
      if (!nxt) continue; // legendary は合成先が無い
      const c = counts[r] || 0;
      const can = c >= need;
      const extra = c > need ? ' (+' + (c - need) + ')' : '';
      rows +=
        '<div class="fwRow' + (can ? ' ready' : '') + '">' +
        '<span class="fwDot" style="background:' + Eq.RARITY_COLOR[r] + '"></span>' +
        '<span class="fwName">' + Eq.RARITY_JP[r] + '</span>' +
        '<span class="fwCount">' + Math.min(c, need) + '/' + need + extra + '</span>' +
        '<span class="fwArrow">→ <b style="color:' + Eq.RARITY_COLOR[nxt] + '">' + Eq.RARITY_JP[nxt] + '</b></span>' +
        '<button class="eqAction fw-fuse' + (can ? ' go' : '') + '" data-fuse="' + r + '"' + (can ? '' : ' disabled') + '>合成</button>' +
        '</div>';
    }
    let result;
    if (lastResult) {
      // 合成でできた装備の性能を表示: 種別/属性の副題 + stat一覧(base+affix合算)
      const tot = Eq.itemTotals(lastResult);
      const statStr = Object.keys(tot)
        .map((k) => '<span class="fwStat">' + (Eq.STAT_JP[k] || k) + ' +' + tot[k] + (Eq.PCT_STATS[k] ? '%' : '') + '</span>')
        .join('');
      const tName = Eq.typeName(lastResult);
      const ele = lastResult.element ? Eq.ELEMENT_JP[lastResult.element] + '属性' : '';
      const sub = [tName, ele].filter(Boolean).join(' ・ ');
      result = '<div class="fwResult">' +
          '<img class="slotThumb" src="' + Eq.iconPath(lastResult.icon) + '" alt="">' +
          '<div class="fwResInfo">' +
            '<div class="fwResName" style="color:' + Eq.RARITY_COLOR[lastResult.rarity] + '">✨ ' + lastResult.name + ' を入手！</div>' +
            (sub ? '<div class="fwResSub">' + sub + '</div>' : '') +
            (statStr ? '<div class="fwResStats">' + statStr + '</div>' : '') +
          '</div>' +
        '</div>';
    } else {
      result = '<div class="fwHint">同レアを ' + need + ' 個集めると合成できます。<br>ロック中・装着中は素材になりません。</div>';
    }
    // 下の余白に工房の背景イラストを飾る (margin-top:auto で下端に寄せ、文字とは被らない)
    body.innerHTML = '<div class="fwIntro">同レア ' + need + ' 個 → 1段上 1個</div>' + rows + result +
      '<div class="fwArt" aria-hidden="true"></div>';
    body.querySelectorAll('.fw-fuse').forEach((b) => {
      b.addEventListener('click', () => {
        const made = Eq.fuse(b.dataset.fuse);
        if (made) { lastResult = made; celebrateIfHigh(made); } // 結果を表示 (emit→onChange でも render されるが先に確定)
        render();
      });
    });
  }

  // 高レア(エピック以上)の装備ができたら「できた！」演出を出す。合成はレアが1段上がる=
  // エピック以上は素材の積み重ねが要る=お祝いに値する希少成果。
  function celebrateIfHigh(item) {
    const Eq = global.Equipment;
    if (!Eq || !item || !global.Celebrate) return;
    const rars = Eq.RARITIES || [];
    const idx = rars.indexOf(item.rarity);
    if (idx < 0 || idx < rars.indexOf('epic')) return; // エピック未満は静かに
    global.Celebrate.show({
      tier: (Eq.RARITY_JP && Eq.RARITY_JP[item.rarity]) || '',
      title: '✨ ' + item.name + ' 完成！',
      subtitle: '高レア装備ができた！',
      color: (Eq.RARITY_COLOR && Eq.RARITY_COLOR[item.rarity]) || '#ffcf3a',
      thumb: Eq.iconPath ? Eq.iconPath(item.icon) : '',
    });
  }

  global.FuseWindow = { open, close, render, isOpen };
})(window);
