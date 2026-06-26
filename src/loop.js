/* TBH - stage loop toggle (DOM overlay)
 *
 * A larger ON/OFF button parked to the RIGHT of the settings (gear) button at
 * the band's left edge. When ON, clearing a stage replays the SAME stage instead
 * of advancing (farm mode). The state is remembered in localStorage and re-applied
 * to the battle scene whenever it signals ready. Click-through for #loopToggle is
 * handled by inventory.js.
 */
(function (global) {
  const tbh = global.tbh || {};
  let on = false;
  let btn = null;

  function build() {
    btn = document.createElement('button');
    btn.id = 'loopToggle';
    btn.title = '同じステージをループ (ON/OFF)';
    btn.innerHTML = '<span class="loopIcn">🔁</span><span class="loopState">OFF</span>';
    btn.addEventListener('click', () => setOn(!on));
    if (tbh.bgOnly) btn.style.display = 'none';
    document.body.appendChild(btn);

    const stored = global.localStorage && localStorage.getItem('tbh:loop');
    setOn(stored === '1', true); // restore (no re-save), also applies to scene
    // re-apply whenever the scene (re)loads
    global.addEventListener('tbh:ready', apply);
  }

  function apply() {
    const g = global.TBHGame;
    if (g && g.setLoop) g.setLoop(on);
  }

  function setOn(v, silent) {
    on = !!v;
    if (btn) {
      btn.classList.toggle('on', on);
      const st = btn.querySelector('.loopState');
      if (st) st.textContent = on ? 'ON' : 'OFF';
    }
    if (!silent && global.localStorage) localStorage.setItem('tbh:loop', on ? '1' : '0');
    apply();
  }

  if (document.readyState !== 'loading') build();
  else document.addEventListener('DOMContentLoaded', build);
})(window);
