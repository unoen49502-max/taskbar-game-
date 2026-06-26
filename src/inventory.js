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

  function build() {
    // open/close button, floating in the transparent area above the band
    toggleBtn = document.createElement('button');
    toggleBtn.id = 'invToggle';
    toggleBtn.textContent = '🎒 インベントリ';
    toggleBtn.title = 'インベントリを開く / 閉じる';
    toggleBtn.addEventListener('click', () => setExpanded(!expanded));
    document.body.appendChild(toggleBtn);

    // panel, drawn above the band
    panel = document.createElement('div');
    panel.id = 'inventory';
    panel.innerHTML =
      '<div id="invHeader"><span>インベントリ / 図鑑</span>' +
      '<button id="invClose" title="閉じる">✕</button></div>' +
      '<div id="invList"></div>';
    document.body.appendChild(panel);
    listEl = panel.querySelector('#invList');
    panel.querySelector('#invClose').addEventListener('click', () => setExpanded(false));

    bindClickThrough();
    bindBandDrag(document.getElementById('game'));
    // close this panel when another (stage select) opens
    global.addEventListener('tbh:openpanel', (e) => {
      if (e.detail !== 'inventory') setExpanded(false, true);
    });
    Collection.onChange(render);
    render();
    setExpanded(false); // start closed
  }

  function setExpanded(v, silent) {
    expanded = v;
    panel.style.display = v ? 'flex' : 'none';
    toggleBtn.textContent = v ? '🎒 とじる' : '🎒 インベントリ';
    if (v && !silent) global.dispatchEvent(new CustomEvent('tbh:openpanel', { detail: 'inventory' }));
  }

  // Click-through hit-test: main forwards mouse-move events even while ignoring
  // them, so on every move we check whether the cursor is over a drawn region
  // and flip click-through accordingly. Only the band, panel and button take
  // input; everywhere else stays transparent + click-through to the desktop.
  function bindClickThrough() {
    const SELECTOR = '#game, #inventory, #invToggle, #stageselect, #stageToggle';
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
