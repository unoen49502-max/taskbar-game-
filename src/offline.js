/* TBH - オフライン放置精算の復帰画面 (DOMモーダル)
 *
 *  起動時、閉じていた時間ぶんの報酬(game.settleOffline が算出)を受け取って表示する。
 *  「○時間△分 放置していました」＋ 経験値/欠片/装備。上限到達時はその旨も表示。
 *  報酬の付与自体は settleOffline が済ませており、ここは確認用の表示だけ。
 */
(function (global) {
  let el = null;

  function ensure() {
    if (el) return;
    el = document.createElement('div');
    el.id = 'offlineModal';
    el.style.display = 'none';
    document.body.appendChild(el);
  }

  function fmtTime(h, m) {
    return (h > 0 ? h + '時間' : '') + m + '分';
  }

  function show(r) {
    if (!r) return;
    ensure();
    let rows = '<div class="ofRow"><span class="ofK">経験値</span><span class="ofV">+' + r.xp + '</span></div>' +
      '<div class="ofRow"><span class="ofK">欠片</span><span class="ofV">+' + r.shards + '</span></div>';
    if (r.equip > 0) rows += '<div class="ofRow"><span class="ofK">装備</span><span class="ofV">+' + r.equip + '</span></div>';
    const cap = r.capped ? '<div class="ofCap">(最大 ' + (r.capHours || 8) + ' 時間ぶんを精算)</div>' : '';
    el.innerHTML =
      '<div class="ofPanel">' +
      '<div class="ofTitle">おかえり！</div>' +
      '<div class="ofLead">' + fmtTime(r.hours, r.mins) + ' 放置していました</div>' +
      cap +
      '<div class="ofRows">' + rows + '</div>' +
      '<button class="ofBtn">うけとる</button>' +
      '</div>';
    el.style.display = 'flex';
    const btn = el.querySelector('.ofBtn');
    if (btn) btn.addEventListener('click', () => { el.style.display = 'none'; });
  }

  global.Offline = { show };
})(window);
