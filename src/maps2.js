/* TBH - map_2 loader (candy-forest / crystal-cave / starry-beach / toy-town)
 *
 * Each map's original <script> was wrapped into a factory `window.__MAP_<name>`
 * (see src/maps2/*.js) with one patch: the internal `const cam=t*SPEED` was
 * replaced by `const cam=window.__CAM`, so scrolling is driven by our game
 * camera while the animation clock (t) stays real-time. We run the factory in a
 * tiny sandbox: a fake document whose getElementById('main') returns the target
 * canvas (a Phaser CanvasTexture's canvas), createElement delegates to the real
 * document, and requestAnimationFrame is a no-op (we drive frames ourselves).
 */
(function (global) {
  function create(name, mainCanvas) {
    const factory = global['__MAP_' + name];
    if (!factory) {
      // eslint-disable-next-line no-console
      console.error('[maps2] factory not found:', name);
      return null;
    }
    const realDoc = global.document;
    const strip = realDoc.createElement('canvas');
    strip.width = 256;
    strip.height = 78;
    const fakeDoc = {
      getElementById: (id) => (id === 'main' ? mainCanvas : id === 'strip' ? strip : null),
      createElement: (tag) => realDoc.createElement(tag),
    };
    const win = { __CAM: 0 };
    const noop = function () { return 0; };
    factory(fakeDoc, win, noop); // defines win.frame / win.__L
    return win;
  }

  global.Maps2 = { create };
})(window);
