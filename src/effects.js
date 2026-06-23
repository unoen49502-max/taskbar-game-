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
    enemyFps: 24, // frame-send speed of the (subdued) enemy hit
    scale: 2, // default integer upscale (nearest-neighbour / crisp)
    enemyScale: 1.65, // enemy hit is smaller than the player's punch (a bit more visible)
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

  // ENEMY hit palette — subdued but with a bit of chroma (cool violet), so it
  // reads clearly without competing with the player's hot-pink punch
  const M = {
    pale: 0xdcc4f0, // light lilac
    grey: 0xa45fd0, // saturated muted violet
    dusk: 0x6a2ea8, // deep violet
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

  const CARDINALS = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  const DIAGONALS = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4];

  // --- chunky block primitives (deliberately low-detail / deformed) ---
  // one s×s block, centred on (x,y)
  function blk(g, x, y, s, color, a) {
    if (a <= 0) return;
    const h = Math.floor(s / 2);
    g.fillStyle(color, a);
    g.fillRect(Math.round(x) - h, Math.round(y) - h, s, s);
  }
  // a thick arm: a few blocks stepping outward along ang (from..to)
  function armBlk(g, cx, cy, ang, from, to, step, s, color, a) {
    for (let d = from; d <= to; d += step) {
      blk(g, cx + Math.cos(ang) * d, cy + Math.sin(ang) * d, s, color, a);
    }
  }
  // blocks spaced evenly around an ellipse (count blocks)
  function ringBlk(g, cx, cy, rx, ry, count, s, color, a) {
    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 2;
      blk(g, cx + Math.cos(t) * rx, cy + Math.sin(t) * ry, s, color, a);
    }
  }

  // ---- PUNCH (impact) frames — a simple 4-point star, finer pixels ----
  const punchFrames = [
    (g) => {
      // f0: bright core forming
      blk(g, CX, CY, 3, C.white, 1);
      for (const a of CARDINALS) blk(g, CX + Math.cos(a) * 4, CY + Math.sin(a) * 4, 2, C.pink, 1);
    },
    (g) => {
      // f1: clean 4-point burst (finer, more steps)
      blk(g, CX, CY, 3, C.white, 1);
      for (const a of CARDINALS) armBlk(g, CX, CY, a, 3, 10, 2, 2, C.mag, 1);
    },
    (g) => {
      // f2: opened up — outer cardinal tips + a small diagonal diamond
      blk(g, CX, CY, 2, C.hot, 0.9);
      for (const a of CARDINALS) blk(g, CX + Math.cos(a) * 11, CY + Math.sin(a) * 11, 2, C.mag, 0.95);
      for (const a of DIAGONALS) blk(g, CX + Math.cos(a) * 6, CY + Math.sin(a) * 6, 2, C.pink, 0.85);
    },
    (g) => {
      // f3: fading tips
      for (const a of CARDINALS) blk(g, CX + Math.cos(a) * 12, CY + Math.sin(a) * 12, 2, C.pink, 0.4);
    },
  ];

  // ---- SHOCK (expanding wave) — one clean ring, slightly flat, finer dots ----
  const shockFrames = [
    (g) => ringBlk(g, CX, CY, 5, 4, 12, 2, C.white, 0.9),
    (g) => ringBlk(g, CX, CY, 9, 7, 14, 2, C.hot, 0.6),
    (g) => ringBlk(g, CX, CY, 13, 10, 18, 2, C.pink, 0.35),
  ];

  // ---- ENEMY HIT — tiny deformed puff: a small muted cross, finer ----
  const enemyHitFrames = [
    (g) => {
      // f0: dull core + stubby cross
      blk(g, CX, CY, 3, M.pale, 0.95);
      for (const a of CARDINALS) blk(g, CX + Math.cos(a) * 3, CY + Math.sin(a) * 3, 2, M.grey, 0.85);
    },
    (g) => {
      // f1: cross pops out one notch
      blk(g, CX, CY, 2, M.pale, 0.8);
      for (const a of CARDINALS) blk(g, CX + Math.cos(a) * 5, CY + Math.sin(a) * 5, 3, M.grey, 0.85);
    },
    (g) => {
      // f2: fade
      for (const a of CARDINALS) blk(g, CX + Math.cos(a) * 6, CY + Math.sin(a) * 6, 2, M.dusk, 0.45);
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
    buildAnim(scene, 'fx_enemy_hit', enemyHitFrames, FX.enemyFps);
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
    enemyHit: (scene, x, y, opt) =>
      play(scene, 'fx_enemy_hit', x, y, Object.assign({ scale: FX.enemyScale }, opt)),
  };
})(window);
