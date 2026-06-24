/* TBH - STEP 4: inventory / 図鑑 UI (DOM)
 *
 * A DOM panel that appears above the band when expanded. Built by iterating
 * Collection.SPECIES, so new species show up automatically. The actual window
 * resize is done by the main process (via the preload `tbh` bridge); here we
 * just toggle the panel and re-render its rows.
 */
(function (global) {
  let expanded = false;
  let panel = null;
  let listEl = null;
  let toggleBtn = null;

  function build() {
    // toggle handle (sits on the band; not part of the draggable region)
    toggleBtn = document.createElement('button');
    toggleBtn.id = 'invToggle';
    toggleBtn.textContent = '🎒 インベントリ';
    toggleBtn.title = 'インベントリを開く / 閉じる';
    toggleBtn.addEventListener('click', () => setExpanded(!expanded));
    document.body.appendChild(toggleBtn);

    // panel
    panel = document.createElement('div');
    panel.id = 'inventory';
    panel.innerHTML =
      '<div id="invHeader"><span>インベントリ / 図鑑</span>' +
      '<button id="invClose" title="閉じる">✕</button></div>' +
      '<div id="invList"></div>';
    document.body.appendChild(panel);
    listEl = panel.querySelector('#invList');
    panel.querySelector('#invClose').addEventListener('click', () => setExpanded(false));

    // clicking the band itself toggles the inventory (the requested gesture);
    // dragging the window is handled by the separate #dragHandle grip.
    const gameEl = document.getElementById('game');
    if (gameEl) gameEl.addEventListener('click', () => setExpanded(!expanded));

    Collection.onChange(render);
    render();
    setExpanded(false); // start collapsed
  }

  function setExpanded(v) {
    expanded = v;
    panel.style.display = v ? 'flex' : 'none';
    toggleBtn.classList.toggle('open', v);
    toggleBtn.textContent = v ? '🎒 とじる' : '🎒 インベントリ';
    if (global.tbh && global.tbh.setExpanded) global.tbh.setExpanded(v);
    if (v) render();
  }

  function render() {
    if (!listEl) return;
    listEl.innerHTML = Collection.SPECIES.map((sp) => {
      const have = Collection.shardsOf(sp.id);
      const need = sp.shardsNeeded;
      const released = Collection.isReleased(sp.id);
      const shown = Math.min(have, need);

      let action = '';
      if (released) action = '<span class="invDone">仲間済み</span>';
      else if (Collection.canRelease(sp.id))
        action = '<button class="invRelease" data-id="' + sp.id + '">仲間にする</button>';

      const ready = !released && have >= need ? ' ready' : '';
      return (
        '<div class="invRow' + ready + '">' +
        '<span class="invName">' + sp.name + 'のカケラ</span>' +
        '<span class="invCount">' + shown + ' / ' + need + '</span>' +
        '<span class="invAction">' + action + '</span>' +
        '</div>'
      );
    }).join('');

    listEl.querySelectorAll('button.invRelease').forEach((btn) => {
      btn.addEventListener('click', () => {
        Collection.release(btn.dataset.id);
        render();
      });
    });
  }

  if (document.readyState !== 'loading') build();
  else document.addEventListener('DOMContentLoaded', build);
})(window);
