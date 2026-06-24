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

  // Drag-vs-click on the band, using Pointer Events with pointer capture so the
  // moves keep arriving even after the window slides out from under the cursor
  // (plain mouse events drop once the pointer leaves the moving window).
  // pointerdown records the screen origin; while held past a small threshold we
  // move the window by the pointer delta; a release with ~no movement is a click
  // and toggles the inventory.
  function bindBandDragClick(el) {
    if (!el) return;
    const DRAG_THRESHOLD = 4; // px of movement before it counts as a drag
    const tbh = global.tbh || {};
    let drag = null;

    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      // clientX/Y is used only to tell a click from a drag; the actual window
      // move is driven by the real cursor position in the main process.
      drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false };
      try {
        el.setPointerCapture(e.pointerId);
      } catch (_) {}
      if (tbh.dragStart) tbh.dragStart();
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.moved) {
        const moved = Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy);
        if (moved > DRAG_THRESHOLD) drag.moved = true;
      }
      if (drag.moved && tbh.dragMove) tbh.dragMove(); // main follows the cursor
    });
    const end = () => {
      if (!drag) return;
      const wasClick = !drag.moved;
      try {
        el.releasePointerCapture(drag.id);
      } catch (_) {}
      drag = null;
      if (tbh.dragEnd) tbh.dragEnd();
      if (wasClick) setExpanded(!expanded);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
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
