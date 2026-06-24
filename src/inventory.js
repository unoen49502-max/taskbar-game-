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

    // The band does double duty: DRAG it to move the window, CLICK it (no drag)
    // to toggle the inventory. We detect which by how far the pointer moved.
    bindBandDragClick(document.getElementById('game'));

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

  // Drag-vs-click on the band: mousedown remembers the screen pos and tells
  // main the drag origin; while the button is held we move the window by the
  // pointer delta; on release, if the pointer barely moved it counts as a click
  // and toggles the inventory.
  function bindBandDragClick(el) {
    if (!el) return;
    const DRAG_THRESHOLD = 4; // px before it's treated as a drag, not a click
    let drag = null;

    el.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      drag = { sx: e.screenX, sy: e.screenY, moved: false };
      if (global.tbh && global.tbh.dragStart) global.tbh.dragStart();
    });
    window.addEventListener('mousemove', (e) => {
      if (!drag) return;
      const dx = e.screenX - drag.sx;
      const dy = e.screenY - drag.sy;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) > DRAG_THRESHOLD) drag.moved = true;
      if (drag.moved && global.tbh && global.tbh.dragMove) global.tbh.dragMove(dx, dy);
    });
    window.addEventListener('mouseup', () => {
      if (!drag) return;
      const wasClick = !drag.moved;
      drag = null;
      if (wasClick) setExpanded(!expanded);
    });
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
