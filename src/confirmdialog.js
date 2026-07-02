/* TBH - 最小の共通確認ダイアログ (破壊的操作の保護)。
 *
 *  ConfirmDialog.show({ title, body, okLabel, cancelLabel, onOk }) でオーバーレイ＋パネルを出し、
 *  「実行」で onOk を呼ぶ。背景クリック / 「やめる」でキャンセル。スタイルは offline.js の
 *  モーダル(.ofPanel/.ofTitle/.ofLead/.ofBtn)を流用して見た目を合わせる。
 *  進化(Lvリセット)など破壊的操作の確認に使う。商品化フェーズで他機能からも使い回せる。
 */
(function (global) {
  let el = null;
  let onOkCb = null;

  function ensure() {
    if (el) return;
    el = document.createElement('div');
    el.id = 'confirmModal';
    el.style.cssText =
      'position:fixed;inset:0;z-index:130;display:none;align-items:center;justify-content:center;background:rgba(18,18,26,.5)';
    document.body.appendChild(el);
    // 背景(オーバーレイ自身)クリックでキャンセル
    el.addEventListener('click', (e) => { if (e.target === el) hide(); });
  }

  function show(opts) {
    ensure();
    const o = opts || {};
    el.innerHTML =
      '<div class="ofPanel" style="max-width:300px">' +
      '<div class="ofTitle">' + (o.title || '確認') + '</div>' +
      '<div class="ofLead">' + (o.body || '') + '</div>' +
      '<div style="display:flex;gap:10px;justify-content:center;margin-top:12px">' +
        '<button class="ofBtn" data-cd-ok>' + (o.okLabel || '実行') + '</button>' +
        '<button class="ofBtn" data-cd-cancel style="filter:saturate(.35) brightness(.9)">' + (o.cancelLabel || 'やめる') + '</button>' +
      '</div></div>';
    onOkCb = typeof o.onOk === 'function' ? o.onOk : null;
    el.style.display = 'flex';
    el.querySelector('[data-cd-ok]').addEventListener('click', () => { const cb = onOkCb; hide(); if (cb) cb(); });
    el.querySelector('[data-cd-cancel]').addEventListener('click', hide);
  }

  function hide() {
    if (el) el.style.display = 'none';
    onOkCb = null;
  }

  global.ConfirmDialog = { show, hide };
})(window);
