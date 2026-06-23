/* TBH - attack effects (STEP: 殴る/衝撃 のドットアニメ)
 *
 * Frame-by-frame pixel animations generated entirely in code (no art assets):
 * each frame is drawn pixel-by-pixel into its own texture, then registered as a
 * one-shot Phaser animation. Inspired by lib/weapon-fx's drawing primitives,
 * but that library is for ranged bullets; this is a self-contained melee FX.
 *
 * Public API (global `AttackFx`):
 *   AttackFx.generate(scene)          // call once in create(); builds textures+anims
 *   AttackFx.punch(scene, x, y, opt)  // impact "POW" starburst at (x,y)
 *   AttackFx.shock(scene, x, y, opt)  // expanding shockwave ring at (x,y)
 *   opt = { scale, depth, flipX }     // all optional
 */
(function (global) {
  const FW = 32; // frame canvas size (logical px); scaled up on display (crisp)
  const FH = 32;
  const CX = 16; // frame centre
  const CY = 16;

  // tuning ------------------------------------------------------------------
  const FX = {
    punchFps: 28, // frame-send speed of the punch starburst
    shockFps: 26, // frame-send speed of the shockwave
    scale: 2, // default integer upscale (nearest-neighbour / crisp)
    depth: 30, // draw above the units
  };

  // palette (pink-hero flavoured) ------------------------------------------
  const C = {
    white: 0xffffff,
    hot: 0xffe2f1,
    pink: 0xff5fa2,
    mag: 0xff2e88,
    gold: 0xffe064,
  };

  // --- pixel drawing primitives (one pixel = one fillRect) ---
  function px(g, x, y, color, a) {
    if (a <= 0) return;
    g.fillStyle(color, a);
    g.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  // filled pixel disc
  function disc(g, cx, cy, r, color, a) {
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y <= r * r) px(g, cx + x, cy + y, color, a);
      }
    }
  }
  // pixel ring (optionally elliptical via ry); step in degrees = dash density
  function ringPx(g, cx, cy, rx, ry, color, a, step) {
    for (let d = 0; d < 360; d += step) {
      const t = (d * Math.PI) / 180;
      px(g, cx + Math.cos(t) * rx, cy + Math.sin(t) * ry, color, a);
    }
  }
  // a spike: a line of pixels from centre outward along ang, fading at the tip
  function spike(g, cx, cy, ang, from, to, color, a) {
    for (let d = from; d <= to; d++) {
      const f = 1 - (d - from) / (to - from + 0.001);
      px(g, cx + Math.cos(ang) * d, cy + Math.sin(ang) * d, color, a * (0.45 + 0.55 * f));
    }
  }

  const D = Math.PI / 4; // 45deg
  const CARDINALS = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  const DIAGONALS = [D, 3 * D, 5 * D, 7 * D];

  // ---- PUNCH (impact starburst) frames ----
  const punchFrames = [
    (g) => {
      // f0: bright spark forming
      disc(g, CX, CY, 2, C.white, 1);
      for (const a of CARDINALS) spike(g, CX, CY, a, 2, 4, C.hot, 1);
    },
    (g) => {
      // f1: 8-point burst, short
      disc(g, CX, CY, 2, C.white, 1);
      for (const a of CARDINALS) spike(g, CX, CY, a, 2, 7, C.mag, 1);
      for (const a of DIAGONALS) spike(g, CX, CY, a, 2, 5, C.pink, 0.95);
    },
    (g) => {
      // f2: full flash — long cardinal spikes, white core, faint ring
      disc(g, CX, CY, 3, C.white, 1);
      disc(g, CX, CY, 1, C.gold, 1);
      for (const a of CARDINALS) spike(g, CX, CY, a, 3, 12, C.mag, 1);
      for (const a of DIAGONALS) spike(g, CX, CY, a, 3, 8, C.pink, 0.9);
      ringPx(g, CX, CY, 6, 6, C.hot, 0.5, 30);
    },
    (g) => {
      // f3: breaking apart — hollow core, spikes become outer dashes
      ringPx(g, CX, CY, 4, 4, C.white, 0.5, 45);
      for (const a of CARDINALS) spike(g, CX, CY, a, 8, 13, C.mag, 0.8);
      for (const a of DIAGONALS) px(g, CX + Math.cos(a) * 9, CY + Math.sin(a) * 9, C.pink, 0.7);
    },
    (g) => {
      // f4: scattered fading sparks
      for (let i = 0; i < 8; i++) {
        const a = i * D + 0.3;
        const d = 11 + (i % 2) * 2;
        px(g, CX + Math.cos(a) * d, CY + Math.sin(a) * d, i % 2 ? C.pink : C.gold, 0.35);
      }
    },
  ];

  // ---- SHOCK (expanding wave) frames; ring grows + thins, slightly flat ----
  const shockFrames = [
    (g) => {
      ringPx(g, CX, CY, 3, 2.4, C.white, 0.95, 5);
      ringPx(g, CX, CY, 4, 3.2, C.white, 0.7, 8);
    },
    (g) => {
      ringPx(g, CX, CY, 6, 4.8, C.white, 0.85, 6);
      ringPx(g, CX, CY, 4, 3.2, C.hot, 0.45, 12);
    },
    (g) => {
      ringPx(g, CX, CY, 9, 7, C.hot, 0.7, 7);
    },
    (g) => {
      ringPx(g, CX, CY, 12, 9.4, C.pink, 0.5, 11);
    },
    (g) => {
      ringPx(g, CX, CY, 15, 11.7, C.pink, 0.3, 16);
    },
  ];

  function buildAnim(scene, key, frameFns, fps) {
    const frames = [];
    for (let i = 0; i < frameFns.length; i++) {
      const texKey = key + '_' + i;
      if (!scene.textures.exists(texKey)) {
        const g = scene.make.graphics({ x: 0, y: 0, add: false });
        frameFns[i](g);
        g.generateTexture(texKey, FW, FH);
        g.destroy();
      }
      frames.push({ key: texKey });
    }
    if (!scene.anims.exists(key)) {
      scene.anims.create({ key, frames, frameRate: fps, repeat: 0, hideOnComplete: true });
    }
  }

  function generate(scene) {
    buildAnim(scene, 'fx_punch', punchFrames, FX.punchFps);
    buildAnim(scene, 'fx_shock', shockFrames, FX.shockFps);
  }

  function play(scene, key, x, y, opt) {
    opt = opt || {};
    const s = scene.add
      .sprite(x, y, key + '_0')
      .setOrigin(0.5)
      .setDepth(opt.depth != null ? opt.depth : FX.depth)
      .setScale(opt.scale != null ? opt.scale : FX.scale);
    if (opt.flipX) s.setFlipX(true);
    s.play(key);
    s.once('animationcomplete', () => s.destroy());
    return s;
  }

  global.AttackFx = {
    FX,
    generate,
    punch: (scene, x, y, opt) => play(scene, 'fx_punch', x, y, opt),
    shock: (scene, x, y, opt) => play(scene, 'fx_shock', x, y, opt),
  };
})(window);
