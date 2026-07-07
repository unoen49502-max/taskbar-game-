/* TBH - ドロップ演出: 宝箱が落ちて開く / 欠片(クリスタル)がこぼれる ドットアニメ (コード生成・アセット不要)。
 *
 * effects.js(AttackFx) と同じ方式: フレームを1枚ずつ Graphics でピクセル描画 → テクスチャ化
 * → Phaser アニメに登録。
 *   TreasureFx.generate(scene)
 *   TreasureFx.drop(scene, x, y, {grade, color, onOpen, scale, depth})   // 宝箱
 *   TreasureFx.shardPop(scene, x, y, {color, fancy, depth})              // 欠片
 *   TreasureFx.gradeForRarity('epic') -> 0..5
 *
 * 宝箱(48x48): レア別グレード0..5でガワ/金具/宝石/中の光が変化。フタは蝶番で後ろに倒れて開き、
 * 中はレア色に発光＋コイン山。神話(5)は金具がレインボー。欠片は面取りクリスタル(白でベイクしtintで着色)。
 */
(function (global) {
  var FW = 48, FH = 48, BASE_Y = 42;
  var CFG = { fallH: 46, fallMs: 440, openFps: 16, scale: 1.0, depth: 46 };
  var WHITE = 0xffffff;

  // ---- integer color helpers ----
  function toI(c) { return typeof c === 'number' ? c : (typeof c === 'string' && c[0] === '#' ? parseInt(c.slice(1), 16) : 0xffd24a); }
  function sh(c, amt) { c = toI(c); var r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255, t = amt < 0 ? 0 : 255, k = Math.abs(amt);
    r = Math.round(r + (t - r) * k); g = Math.round(g + (t - g) * k); b = Math.round(b + (t - b) * k); return (r << 16) | (g << 8) | b; }
  function hsl(h, s, l) { h = (((h % 360) + 360) % 360) / 360; var a = s * Math.min(l, 1 - l);
    function f(n) { var k = (n + h * 12) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }
    return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255); }

  // ---- rarity palettes (base wood/metal/gem/glow → full ramp) ----
  var BASE = [
    { wood: 0x8a5a2b, metal: 0x9aa0ac, gem: 0xcfd6de, glow: 0xfff2b0 }, // 0 common
    { wood: 0x7c5a2e, metal: 0xc08b4c, gem: 0x66e678, glow: 0x8cf29a }, // 1 magical
    { wood: 0x6d5638, metal: 0xc6ced8, gem: 0x5ab6ff, glow: 0x86c6ff }, // 2 rare
    { wood: 0x5b3c6c, metal: 0xd9c264, gem: 0xc776ec, glow: 0xd79bff }, // 3 epic
    { wood: 0x8f6b20, metal: 0xffd24a, gem: 0xffe886, glow: 0xffe27a }, // 4 legendary
    { wood: 0x2b2333, metal: 0xff6a86, gem: 0xff5566, glow: 0xff728a }  // 5 mythic
  ];
  var COIN = { hi: 0xffef9c, mid: 0xf2c531, lo: 0xb07914, edge: 0x7a5310 };
  var RARITY_GRADE = { common: 0, magical: 1, rare: 2, epic: 3, legendary: 4, mythic: 5 };
  var gradeForRarity = function (r) { return RARITY_GRADE[r] != null ? RARITY_GRADE[r] : 0; };
  function pal(B, grade) {
    return {
      woodHi: sh(B.wood, 0.30), woodMid: B.wood, woodLo: sh(B.wood, -0.24), woodLo2: sh(B.wood, -0.42),
      plank: sh(B.wood, -0.5), out: sh(B.wood, -0.72),
      metalHi: sh(B.metal, 0.45), metalMid: B.metal, metalLo: sh(B.metal, -0.32), metalEdge: sh(B.metal, -0.55), rivet: sh(B.metal, 0.7),
      gem: B.gem, gemHi: sh(B.gem, 0.55), gemLo: sh(B.gem, -0.3), glow: B.glow,
      inDark: sh(B.wood, -0.62), rainbow: grade === 5
    };
  }

  // ---- chest layout (frame 48x48, base y=42, center x=24, 横長) ----
  var X0 = 8, W = 32, X1 = X0 + W, CX = 24, B1 = 13, B2 = 32, BODY_T = 28, BODY_B = 42;
  var OPEN = [{ lift: 0, faceH: 10, innerH: 0, shift: 0 }, { lift: 4, faceH: 8, innerH: 2, shift: 0 },
    { lift: 8, faceH: 6, innerH: 3, shift: 1 }, { lift: 11, faceH: 4, innerH: 4, shift: 2 }, { lift: 14, faceH: 3, innerH: 5, shift: 2 }];

  function bandSeg(R, P, x, y0, y1) {
    if (y1 - y0 <= 0) return;
    R(x - 1, y0, 4, y1 - y0, P.metalEdge);
    if (P.rainbow) {
      for (var yy = y0; yy < y1; yy++) { R(x, yy, 3, 1, hsl(yy * 20 + x * 8, 0.9, 0.62)); R(x, yy, 1, 1, WHITE, 0.3); }
    } else {
      R(x, y0, 3, y1 - y0, P.metalMid); R(x, y0, 1, y1 - y0, P.metalHi); R(x + 2, y0, 1, y1 - y0, P.metalLo);
    }
    for (var r = y0 + 2; r < y1 - 1; r += 5) { R(x, r, 2, 2, P.rainbow ? WHITE : P.rivet); R(x, r, 1, 1, WHITE, 0.6); }
  }
  function coins(R, cx, floorY, half) {
    R(cx - half, floorY - 1, half * 2, 2, COIN.lo);
    R(cx - half + 1, floorY - 2, half * 2 - 2, 1, COIN.mid);
    R(cx - half + 3, floorY - 3, half * 2 - 6, 1, COIN.mid);
    R(cx - 3, floorY - 5, 6, 2, COIN.mid); R(cx - 3, floorY - 5, 6, 1, COIN.hi);
    R(cx - 1, floorY - 7, 3, 1, COIN.mid); R(cx - 1, floorY - 7, 2, 1, COIN.hi);
    var spots = [[cx - half + 1, floorY - 1], [cx + half - 3, floorY - 1], [cx - 5, floorY - 3], [cx + 2, floorY - 3], [cx - 2, floorY - 5], [cx + half - 6, floorY - 4]];
    for (var i = 0; i < spots.length; i++) { var s = spots[i]; R(s[0], s[1], 2, 2, COIN.mid); R(s[0], s[1], 1, 1, COIN.hi); R(s[0] + 1, s[1] + 1, 1, 1, COIN.edge); }
  }

  function drawChest(R, P, open) {
    var O = OPEN[open], sf = O.shift;
    var capT = 15 - O.lift, faceT = capT + 3, faceB = faceT + O.faceH, lipB = faceB + O.innerH;
    var ih = BODY_T - lipB;
    if (ih > 0) {
      R(X0 + 2, lipB, W - 4, ih, P.inDark);
      R(X0 + 3, lipB, W - 6, ih, P.glow, 0.4); R(X0 + 6, lipB, W - 12, ih, P.glow, 0.72); R(CX - 5, lipB, 10, Math.min(ih, 4), WHITE, 0.28);
      R(X0 + 2, lipB, 1, ih, P.glow, 0.7); R(X1 - 3, lipB, 1, ih, P.glow, 0.7);
      R(X0 + 3, lipB, W - 6, 1, WHITE, 0.9);
      if (ih >= 6) coins(R, CX, BODY_T - 1, 9);
      R(X0 + 2, BODY_T - 1, W - 4, 1, P.inDark);
      if (ih >= 5) { R(X0 + 6, lipB + 1, 1, 1, WHITE, 0.95); R(X1 - 8, lipB + 2, 1, 1, WHITE, 0.85); }
    }
    // body
    R(X0 - 1, BODY_T - 1, W + 2, 15, P.out);
    R(X0, BODY_T, W, 14, P.woodMid);
    R(X0, BODY_T, W, 2, P.woodHi); R(X0, BODY_B - 3, W, 2, P.woodLo); R(X0, BODY_B - 1, W, 1, P.woodLo2);
    R(X0, BODY_T, 1, 14, P.woodLo); R(X1 - 1, BODY_T, 1, 14, P.woodLo);
    R(X0 + 9, BODY_T, 1, 14, P.plank); R(X0 + 22, BODY_T, 1, 14, P.plank);
    R(X0 + 10, BODY_T + 1, 1, 12, P.woodHi, 0.3); R(X0 + 23, BODY_T + 1, 1, 12, P.woodHi, 0.3);
    R(X0 + 4, BODY_T + 5, 3, 1, P.woodLo, 0.5); R(X1 - 7, BODY_T + 8, 3, 1, P.woodLo, 0.5);
    R(X0, BODY_B - 3, 4, 3, P.metalLo); R(X0, BODY_B - 3, 4, 1, P.metalHi); R(X0, BODY_B - 3, 1, 3, P.metalHi);
    R(X1 - 4, BODY_B - 3, 4, 3, P.metalLo); R(X1 - 4, BODY_B - 3, 4, 1, P.metalHi); R(X1 - 1, BODY_B - 3, 1, 3, P.metalEdge);
    // lid (hinged)
    R(X0 - 1, faceT, W + 2, faceB - faceT + 1, P.out);
    R(X0, faceT, W, faceB - faceT, P.woodMid);
    R(19 - sf, capT, 12, 1, P.woodMid); R(15 - sf, capT + 1, 18, 1, P.woodMid); R(11, capT + 2, 26, 1, P.woodMid);
    R(19 - sf, capT - 1, 12, 1, P.out); R(15 - sf, capT, 3, 1, P.out); R(28 - sf, capT, 3, 1, P.out);
    R(11, capT + 1, 3, 1, P.out); R(34, capT + 1, 3, 1, P.out); R(X0, capT + 2, 2, 1, P.out); R(X1 - 2, capT + 2, 2, 1, P.out);
    R(20 - sf, capT, 7, 1, P.woodHi); R(16 - sf, capT + 1, 7, 1, P.woodHi); R(12, capT + 2, 6, 1, P.woodHi); R(X0, capT + 3, W, 1, P.woodHi);
    R(X0, faceT, 1, faceB - faceT, P.woodLo); R(X1 - 1, faceT, 1, faceB - faceT, P.woodLo);
    if (O.innerH > 0) {
      R(X0, faceB, W, O.innerH, P.woodLo2);
      R(X0 + 1, faceB, W - 2, 1, P.woodLo);
      R(X0, lipB - 1, W, 1, P.out);
      R(X0 + 1, lipB - 2, W - 2, 1, P.woodHi, 0.4);
      R(X0 + 8, faceB + 1, 1, Math.max(1, O.innerH - 1), P.plank, 0.6); R(X1 - 9, faceB + 1, 1, Math.max(1, O.innerH - 1), P.plank, 0.6);
    } else {
      R(X0, faceB - 2, W, 1, P.woodLo); R(X0, faceB - 1, W, 1, P.woodLo2);
      R(X0 + 9, faceB - 4, W - 18, 1, P.plank);
    }
    bandSeg(R, P, B1, capT, faceB); bandSeg(R, P, B2, capT, faceB);
    bandSeg(R, P, B1, BODY_T, BODY_B); bandSeg(R, P, B2, BODY_T, BODY_B);
    // lock + gem
    R(19, 30, 10, 9, P.out);
    R(20, 31, 8, 7, P.metalMid); R(20, 31, 8, 1, P.metalHi); R(20, 37, 8, 1, P.metalLo); R(20, 31, 1, 7, P.metalHi); R(27, 31, 1, 7, P.metalLo);
    R(23, 35, 2, 3, P.out);
    R(22, 32, 5, 3, P.gemLo); R(22, 32, 5, 1, P.gem); R(23, 32, 3, 1, P.gemHi); R(23, 32, 1, 1, WHITE, 0.95);
  }

  // ---- shard crystal: baked grayscale (tinted per drop) ----
  function drawShardTex(R) {
    var rows = [[8, 2], [7, 4], [6, 6], [5, 8], [5, 8], [4, 10], [4, 10], [4, 10], [5, 8], [5, 8], [6, 6], [7, 4], [8, 2]];
    var y0 = 3, EDGE = 0x555a63;
    for (var i = 0; i < rows.length; i++) { R(rows[i][0] - 1, y0 + i, rows[i][1] + 2, 1, EDGE); }
    R(9, y0 - 1, 1, 1, EDGE); R(9, y0 + rows.length, 1, 1, EDGE);
    for (i = 0; i < rows.length; i++) {
      var y = y0 + i, x = rows[i][0], w = rows[i][1], rgt = x + w;
      R(x, y, 9 - x, 1, i < 4 ? 0xffffff : 0xe2e2e2);
      R(9, y, rgt - 9, 1, i < 4 ? 0xc6c6cc : 0x9a9aa6);
      if (i < 7) R(8, y, 1, 1, 0xffffff);
      R(rgt - 1, y, 1, 1, 0x74747e);
    }
    R(8, y0, 1, 2, 0xffffff); R(6, y0 + 3, 1, 1, 0xffffff); R(7, y0 + 2, 2, 1, 0xf0f0f0);
    R(8, y0 + 11, 2, 1, 0x74747e);
  }

  function mkR(gfx) { return function (x, y, w, h, color, a) { gfx.fillStyle(color, a == null ? 1 : a); gfx.fillRect(x, y, w, h); }; }
  function makeTex(scene, key, fn, w, h) {
    if (scene.textures.exists(key)) return;
    var g = scene.make.graphics({ x: 0, y: 0, add: false });
    fn(mkR(g));
    g.generateTexture(key, w, h);
    g.destroy();
  }

  function generate(scene) {
    for (var gr = 0; gr < BASE.length; gr++) {
      (function (grade) {
        var P = pal(BASE[grade], grade);
        for (var o = 0; o <= 4; o++) { (function (open) { makeTex(scene, 'tfx_chest' + grade + '_' + open, function (R) { drawChest(R, P, open); }, FW, FH); })(o); }
        if (!scene.anims.exists('tfx_open' + grade)) {
          scene.anims.create({ key: 'tfx_open' + grade, frames: [0, 1, 2, 3, 4].map(function (i) { return { key: 'tfx_chest' + grade + '_' + i }; }), frameRate: CFG.openFps, repeat: 0 });
        }
      })(gr);
    }
    makeTex(scene, 'tfx_shard', drawShardTex, 18, 20);
    if (!scene.textures.exists('tfx_spark')) {
      makeTex(scene, 'tfx_spark', function (R) { R(3, 0, 2, 8, WHITE); R(0, 3, 8, 2, WHITE); R(2, 2, 4, 4, WHITE); }, 8, 8);
    }
  }

  function clampGrade(g) { return Math.max(0, Math.min(BASE.length - 1, g | 0)); }

  // 宝箱を落として開ける。opt.grade=レア(0..5)、opt.onOpen=開いた瞬間に呼ぶ。
  function drop(scene, x, y, opt) {
    opt = opt || {};
    var grade = clampGrade(opt.grade || 0), P = pal(BASE[grade], grade);
    var scale = opt.scale != null ? opt.scale : CFG.scale;
    var depth = opt.depth != null ? opt.depth : CFG.depth;
    var tint = opt.color != null ? toI(opt.color) : P.glow;
    var originY = BASE_Y / FH;

    var shadow = scene.add.ellipse(x, y + 1, 9, 4, 0x000000, 0.32).setDepth(depth - 1).setScale(0.3);
    var chest = scene.add.sprite(x, y - CFG.fallH, 'tfx_chest' + grade + '_0')
      .setOrigin(0.5, originY).setDepth(depth).setScale(scale).setAngle(-8);

    scene.tweens.add({ targets: chest, y: y, duration: CFG.fallMs, ease: 'Bounce.Out' });
    scene.tweens.add({ targets: chest, angle: 0, duration: CFG.fallMs * 0.6, ease: 'Quad.Out' });
    scene.tweens.add({ targets: shadow, scaleX: 1, scaleY: 1, alpha: 0.4, duration: CFG.fallMs, ease: 'Quad.In' });

    scene.time.delayedCall(CFG.fallMs, function () {
      if (!chest.active) return;
      scene.tweens.add({ targets: chest, scaleY: scale * 0.82, scaleX: scale * 1.12, duration: 90, yoyo: true, ease: 'Quad.Out' });
      for (var i = 0; i < 5; i++) {
        var a = Math.PI + (i - 2) * 0.5;
        var d = scene.add.sprite(x, y - 2, 'tfx_spark').setDepth(depth - 1).setScale(0.5).setTint(0xd8b98a).setAlpha(0.8);
        scene.tweens.add({ targets: d, x: x + Math.cos(a) * (11 + Math.random() * 8), y: y - 2 - Math.random() * 4, alpha: 0, scale: 0.2, duration: 300, ease: 'Quad.Out', onComplete: (function (s) { return function () { s.destroy(); }; })(d) });
      }
      scene.time.delayedCall(150, function () { if (chest.active) chest.play('tfx_open' + grade); });
    });

    var opened = false;
    var openBurst = function () {
      if (opened) return; opened = true;
      var by = y - 13 * scale;
      var burst = scene.add.sprite(x, by, 'tfx_spark').setDepth(depth + 1).setScale(scale * 0.6).setTint(tint).setAlpha(0.95);
      scene.tweens.add({ targets: burst, scale: scale * (grade >= 4 ? 4 : 3.2), alpha: 0, angle: 90, duration: 440, ease: 'Quad.Out', onComplete: function () { burst.destroy(); } });
      var nSpark = grade >= 4 ? 11 : 7;
      for (var i = 0; i < nSpark; i++) {
        var sp = scene.add.sprite(x + (Math.random() - 0.5) * 22 * scale, by, 'tfx_spark')
          .setDepth(depth + 1).setScale(scale * (0.3 + Math.random() * 0.35)).setTint(i % 2 ? 0xffffff : tint);
        scene.tweens.add({ targets: sp, y: by - (18 + Math.random() * 22) * scale, alpha: 0, duration: 520 + Math.random() * 260, ease: 'Quad.Out', onComplete: (function (s) { return function () { s.destroy(); }; })(sp) });
      }
      if (typeof opt.onOpen === 'function') opt.onOpen();
    };
    chest.on('animationupdate', function (_a, frame) { if (frame.index >= 3) openBurst(); });
    chest.on('animationcomplete', function () {
      openBurst();
      scene.tweens.add({ targets: [chest], alpha: 0, duration: 520, delay: 420, ease: 'Quad.In', onComplete: function () { chest.destroy(); } });
      scene.tweens.add({ targets: [shadow], alpha: 0, duration: 520, delay: 420, onComplete: function () { shadow.destroy(); } });
    });
    return chest;
  }

  // 欠片(クリスタル)が弾け飛ぶ。opt.fancy=true で大きめ・数増・追いキラキラ(仲間入手用)。
  function shardPop(scene, x, y, opt) {
    opt = opt || {};
    var color = toI(opt.color != null ? opt.color : 0xffd24b);
    var fancy = !!opt.fancy;
    var depth = opt.depth != null ? opt.depth : CFG.depth;
    // flash ring
    var ring = scene.add.sprite(x, y - 2, 'tfx_spark').setDepth(depth).setScale(0.5).setTint(color).setAlpha(0.9);
    scene.tweens.add({ targets: ring, scale: fancy ? 2.8 : 1.9, alpha: 0, angle: 60, duration: 340, ease: 'Quad.Out', onComplete: function () { ring.destroy(); } });
    var n = fancy ? 5 : 2, G = 190; // 重力(px/秒^2): 山なりに落ちながら消える(途中で止めない)
    for (var i = 0; i < n; i++) {
      var hx = n > 1 ? (i - (n - 1) / 2) / ((n - 1) / 2) : 0; // -1..1
      var vx = hx * (fancy ? 56 : 48) + (Math.random() - 0.5) * 22;
      var vy = -((fancy ? 60 : 52) + Math.random() * 30);     // 上向き初速
      var sc = (fancy ? 1.3 : 0.85) * (0.85 + Math.random() * 0.3);
      var tin = (fancy && i % 3 === 2) ? 0xffffff : color;
      var life = fancy ? 1050 : 820, rot0 = Math.random() * Math.PI * 2, rdir = Math.random() < 0.5 ? -1 : 1;
      var cr = scene.add.sprite(x, y, 'tfx_shard').setDepth(depth + 1).setScale(sc).setTint(tin);
      (function (cr, vx, vy, sc, life, rot0, rdir) {
        scene.tweens.addCounter({
          from: 0, to: life, duration: life, ease: 'Linear',
          onUpdate: function (tw) {
            if (!cr.active) return;
            var lt = tw.getValue(), t = lt / 1000;
            cr.x = x + vx * t; cr.y = y + vy * t + 0.5 * G * t * t;
            cr.rotation = rot0 + rdir * 1.8 * (lt / life);
            var fs = life * 0.5, al = 1, s = sc;
            if (lt > fs) { var f = (lt - fs) / (life - fs); al = 1 - f; s = sc * (1 - 0.4 * f); }
            cr.alpha = al; cr.setScale(s);
          },
          onComplete: function () { cr.destroy(); }
        });
      })(cr, vx, vy, sc, life, rot0, rdir);
      // 打ち上げ時の短いグリント
      var gl = scene.add.sprite(x + vx * 0.12, y - 3, 'tfx_spark').setDepth(depth + 2).setScale(sc * 0.5).setTint(0xffffff);
      scene.tweens.add({ targets: gl, alpha: 0, scale: 0.1, duration: 260, ease: 'Quad.Out', onComplete: (function (s) { return function () { s.destroy(); }; })(gl) });
    }
    if (fancy) {
      for (var j = 0; j < 6; j++) {
        var s2 = scene.add.sprite(x + (Math.random() - 0.5) * 28, y, 'tfx_spark').setDepth(depth + 2).setScale(0.3 + Math.random() * 0.3).setTint(j % 2 ? 0xffffff : color);
        scene.tweens.add({ targets: s2, y: y - (16 + Math.random() * 22), alpha: 0, duration: 520 + Math.random() * 260, ease: 'Quad.Out', onComplete: (function (s) { return function () { s.destroy(); }; })(s2) });
      }
    }
  }

  global.TreasureFx = { generate: generate, drop: drop, shardPop: shardPop, gradeForRarity: gradeForRarity, CFG: CFG };
})(window);
