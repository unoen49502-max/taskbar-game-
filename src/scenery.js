/* TBH - animated scenery (1:1 port of volcano-bg-v8 drawLake / beach-bg-v4
 * drawWater + drawShore + drawGulls). The originals composite every layer onto
 * a 256x128 canvas each frame; here the same compose runs into a Phaser
 * CanvasTexture, with the per-layer scroll driven by the camera (camX) instead
 * of time (t). Animation phase still uses t. Static layers come from the loaded
 * layer PNGs (passed as source images). Sky is omitted (band top transparent).
 */
(function (global) {
  const W = 256;
  const H = 128;

  // --- shared pixel helpers (verbatim from the source HTMLs) ---
  const hx = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const hs = (a) => '#' + a.map((v) => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, '0')).join('');
  function mix(a, b, t) {
    const A = hx(a), B = hx(b);
    return hs([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
  }
  const R = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x | 0, y | 0, w, h); };
  const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const bay = (x, y) => BAY[((y & 3) << 2) + (x & 3)] / 16;
  const dp = (g, x, y, a, b, f) => { R(g, x, y, 1, 1, bay(x | 0, y | 0) < f ? b : a); };
  function ell(g, cx, cy, rx, ry, c) {
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
      if ((x * x) / (rx * rx || 1) + (y * y) / (ry * ry || 1) <= 1) R(g, cx + x, cy + y, 1, 1, c);
    }
  }
  const ss = (a, b, x) => { let t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function mul(s) {
    return function () {
      s |= 0; s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const wrap = (x, fn) => { x = ((x % W) + W) % W; fn(x - W); fn(x); fn(x + W); };
  // draw a 256-wide source image with seamless horizontal scroll offset
  const layd = (g, c, off) => { off = ((off % W) + W) % W; g.drawImage(c, -off, 0); g.drawImage(c, W - off, 0); };

  // ==========================================================================
  // VOLCANO — live lava lake + embers
  // ==========================================================================
  function makeVolcano(imgs) {
    const SEA = 70;
    const P = {
      lavaMid: '#d2521a', lavaBright: '#ff8e2c', lavaHot: '#ffe488',
      crustA: '#46200f', crustB: '#5c2a16', crustC: '#311407',
      seam: '#ff7e26', seamHot: '#ffd25a', crack: '#ff7a2a', gSh: '#140b12',
      ember: '#ffb24a', ember2: '#ff7a2a',
    };
    const LAKE = { top: SEA + 3, bot: SEA + 12, islands: [] };
    {
      const rs = mul(71);
      for (let i = 0; i < 95; i++) {
        const y = LAKE.top + rs() * (LAKE.bot - LAKE.top);
        const ty = (y - LAKE.top) / (LAKE.bot - LAKE.top);
        LAKE.islands.push({ x: rs() * W, y, rx: 1 + Math.round(rs() * (1 + ty * 2.4)), drift: rs() * 0.5 - 0.25, sh: rs(), ph: rs() * 6.28 });
      }
    }
    // approximate vents (the original derived these from the procedural ground)
    const VENTS = [];
    { const rv = mul(7); for (let i = 0; i < 40; i++) VENTS.push((rv() * W) | 0); }
    const EM = [];
    {
      const re = mul(202);
      for (let i = 0; i < 46; i++) {
        const vx = VENTS[(re() * VENTS.length) | 0];
        EM.push({ x: (((vx + (re() * 44 - 22)) % W) + W) % W, y: re() * H, sp: 0.12 + re() * 0.5, ph: re() * 6.28, amp: 0.4 + re() * 1.3, big: re() < 0.25 });
      }
    }
    function drawLake(g, t, scroll) {
      const { top, bot } = LAKE;
      for (let y = top; y < bot; y++) {
        const ty = (y - top) / (bot - top);
        const base = mix(P.lavaMid, P.lavaBright, ty * 0.55);
        for (let x = 0; x < W; x++) {
          const wx = x + scroll;
          const flow = Math.sin(wx * 0.13 + y * 0.7 + t * 0.06) + 0.5 * Math.sin(wx * 0.05 - y - t * 0.04);
          const c = mix(base, P.lavaHot, ss(0.6, 1.4, flow) * 0.55);
          dp(g, x, y, mix(c, P.lavaMid, 0.2), mix(c, P.lavaHot, 0.3), 0.5 + 0.2 * Math.sin(wx * 0.4 + y + t * 0.05));
        }
      }
      for (let x = 0; x < W; x++) {
        const v = 0.5 + 0.5 * Math.sin((x + scroll) * 0.22 + t * 0.05);
        dp(g, x, top - 1, mix(P.seam, P.crustB, 0.4), mix(P.seamHot, P.lavaHot, 0.4), 0.3 + v * 0.5);
      }
      for (const is of LAKE.islands) {
        const ty = (is.y - top) / (bot - top), ry = Math.max(0, Math.round(is.rx * 0.38));
        // crust islands are DRAWN at this x, so subtract scroll to move LEFT with
        // the world (the molten base is coordinate-sampled at x+scroll, which
        // already moves left; +scroll here made the islands drift the wrong way).
        const x = is.x - scroll + t * is.drift;
        const flick = 0.5 + 0.5 * Math.sin(t * 0.12 + is.ph);
        const edge = mix(P.seam, P.seamHot, (1 - ty) * 0.5 + flick * 0.5), crust = mix(P.crustA, P.crustB, is.sh);
        wrap(x, (ox) => { ell(g, ox | 0, is.y | 0, is.rx, ry, edge); ell(g, ox | 0, is.y | 0, Math.max(0, is.rx - 1), Math.max(0, ry), crust); });
      }
      for (let x = 0; x < W; x++) {
        const wx = x + scroll;
        R(g, x, bot, 1, 1, P.crustC);
        if ((((wx * 5) | 0) % 9) === 0) R(g, x, bot, 1, 1, mix(P.crack, P.crustC, 0.4));
        R(g, x, bot + 1, 1, 1, mix(P.gSh, P.crustC, 0.5));
      }
    }
    function drawEmbers(g, t) {
      for (const e of EM) {
        const y = (((e.y - t * e.sp) % H) + H) % H;
        const x = e.x + Math.sin(t * e.sp * 0.6 + e.ph) * e.amp;
        const yy = y | 0;
        if (yy < SEA - 6) continue;
        const c = yy > SEA + 20 ? P.ember : P.ember2;
        wrap(x, (ox) => { R(g, ox | 0, yy, 1, 1, c); if (e.big) R(g, ox | 0, yy - 1, 1, 1, mix(c, P.lavaHot, 0.5)); });
      }
    }
    return function (g, camX, t) {
      g.clearRect(0, 0, W, H);
      if (imgs.far) layd(g, imgs.far, camX * 0.16);
      // Original mid-distance scroll (0.4). The "flowing" came mostly from the
      // convection animation (drifting crust + shimmer) running on its own clock
      // even while the character stands still, so slow that down (t * 0.45) — the
      // lake reads as gently bubbling rather than racing past the character.
      drawLake(g, t * 0.45, camX * 0.4);
      if (imgs.gnd) layd(g, imgs.gnd, camX * 0.75); // slower ground feed
      drawEmbers(g, t);
    };
  }

  // ==========================================================================
  // BEACH — live ocean + shore + gulls
  // ==========================================================================
  function makeBeach(imgs) {
    const SEA = 60, SHORE = 92, SUNX = 72;
    const P = {
      sky: [{ p: 0, c: '#1f8ae0' }, { p: 0.5, c: '#54b6ee' }, { p: 0.8, c: '#a3e2f4' }, { p: 1, c: '#e2f7f4' }],
      wFar: '#1f86c6', wMid: '#1aa8d6', wShallow: '#2ed9bf', wShallow2: '#69e8cf', wDeep: '#166a9e',
      wHi: '#c6f0fc', foam: '#f4ffff', foamSh: '#bfeaf2', glit: '#fff6c8',
      wet: '#c6a06a', wetHi: '#d8b888', sand: '#f0d79a', gullDk: '#536676', haze: '#bcdcea',
    };
    const PHA = new Float32Array(SHORE + 2);
    { let a = 0; for (let y = SEA; y <= SHORE; y++) { const ty = ss(SEA, SHORE, y); a += 6.283 / (2.2 + 4.6 * ty); PHA[y] = a; } }
    const base_at = (ty) => (ty < 0.55 ? mix(P.wFar, P.wMid, ty / 0.55) : mix(P.wMid, P.wShallow, (ty - 0.55) / 0.45));
    function drawWater(g, t, scroll) {
      for (let y = SEA; y < SHORE; y++) {
        const ty = ss(SEA, SHORE, y);
        let base = base_at(ty);
        base = mix(base, P.haze, ss(SEA + 16, SEA, y) * 0.55);
        for (let x = 0; x < W; x++) R(g, x, y, 1, 1, base);
      }
      for (let x = 0; x < W; x++) { R(g, x, SEA, 1, 1, mix(P.haze, P.foam, 0.45)); R(g, x, SEA - 1, 1, 1, mix(P.sky[3].c, P.foam, 0.3)); }
      const swell = (wx) => Math.sin(wx * 0.013 + t * 0.03) + 0.5 * Math.sin(wx * 0.027 - t * 0.024 + 1);
      for (let y = SEA + 2; y < SHORE; y++) {
        const ty = ss(SEA, SHORE, y); const fade = 1 - ss(SEA + 18, SEA, y) * 0.72;
        for (let x = 0; x < W; x++) {
          const wx = x + scroll, sw = swell(wx);
          const ph = PHA[y] + 0.9 * Math.sin(wx * 0.07 + t * 0.05) + 0.4 * Math.sin(wx * 0.17 - t * 0.04 + y) + sw * 0.85;
          const v = Math.sin(ph);
          const hl = mix(mix(P.wHi, P.foam, ty * 0.55), base_at(ty), 1 - fade);
          if (v > 0.84) { let c = v > 0.95 ? mix(hl, P.foam, 0.6) : hl; if (sw > 1.05 && v > 0.9 && ty > 0.2) c = P.foam; R(g, x, y, 1, 1, c); }
          else if (v < -0.93 && fade > 0.5) { R(g, x, y, 1, 1, mix(P.wDeep, base_at(ty), 0.4)); }
        }
      }
      for (let y = SHORE - 7; y < SHORE; y++) {
        const ty = ss(SHORE - 7, SHORE, y);
        for (let x = 0; x < W; x++) {
          const wx = x + scroll;
          const fz = Math.sin(wx * 0.18 + t * 0.1 + y * 0.6) + 0.4 * Math.sin(wx * 0.4 - t * 0.08);
          if (fz > 1.3 - ty * 0.8) R(g, x, y, 1, 1, ty > 0.6 ? P.foam : mix(P.wShallow2, P.foam, 0.4));
        }
      }
      for (let y = SEA + 1; y < SHORE; y++) {
        const ty = ss(SEA, SHORE, y); const spread = 1 + Math.round(ty * 4);
        const fl = Math.sin(y * 1.6 + t * 0.32) + Math.sin(y * 0.5 + t * 0.2);
        if (fl > 0.7) {
          const gx = SUNX + Math.round(Math.sin(y * 0.5 + t * 0.1) * spread);
          R(g, gx, y, 1, 1, P.glit);
          if (fl > 1.2) R(g, gx + 1, y, 1, 1, mix(P.glit, P.foam, 0.4));
          if (ty > 0.45 && fl > 1.0) R(g, gx - 1, y, 1, 1, P.glit);
        }
      }
    }
    function drawShore(g, t, scroll) {
      const adv = Math.sin(t * 0.045) * 3.0;
      for (let x = 0; x < W; x++) {
        const wx = x + scroll;
        const baseE = SHORE - 2 + Math.round(2 * Math.sin(wx * 0.06) + 1.2 * Math.sin(wx * 0.15 + 1));
        const edge = Math.round(baseE + adv + 1.4 * Math.sin(wx * 0.3 + t * 0.12));
        for (let y = edge + 1; y < edge + 6; y++) R(g, x, y, 1, 1, mix(P.wet, P.sand, (y - edge) / 6));
        R(g, x, edge + 1, 1, 1, mix(P.wetHi, P.foam, 0.3));
        if (((wx * 2) | 0) % 3) R(g, x, edge - 2, 1, 1, mix(P.wShallow2, P.foam, 0.5));
        if (((wx * 7 + edge * 3) | 0) % 4 !== 0) R(g, x, edge, 1, 1, P.foam);
        R(g, x, edge - 1, 1, 1, ((wx * 5) | 0) % 3 ? P.foam : P.foamSh);
        if (((wx * 3 + edge) | 0) % 5 === 0) R(g, x, edge - 3, 1, 1, P.foamSh);
        if (((wx * 11) | 0) % 7 === 0) R(g, x, edge, 1, 1, P.foamSh);
      }
    }
    const GULLS = [];
    { const rg = mul(9); for (let i = 0; i < 4; i++) GULLS.push({ x: rg() * W, y: 14 + rg() * 26, sp: 0.15 + rg() * 0.2, ph: rg() * 6.28, sz: rg() < 0.5 ? 1 : 0 }); }
    function drawGulls(g, t) {
      for (const b of GULLS) {
        const x = (((b.x + t * b.sp) % W) + W) % W;
        const y = b.y + Math.sin(t * 0.06 + b.ph) * 2;
        const up = (Math.floor(t * 0.18 + b.ph) & 1) === 0;
        wrap(x, (ox) => {
          const X = ox | 0, Y = y | 0; R(g, X, Y, 1, 1, P.gullDk);
          if (up) { R(g, X - 1, Y - 1, 1, 1, P.gullDk); R(g, X + 1, Y - 1, 1, 1, P.gullDk); if (b.sz) { R(g, X - 2, Y - 1, 1, 1, P.gullDk); R(g, X + 2, Y - 1, 1, 1, P.gullDk); } }
          else { R(g, X - 1, Y, 1, 1, P.gullDk); R(g, X + 1, Y, 1, 1, P.gullDk); R(g, X - 2, Y + 1, 1, 1, P.gullDk); R(g, X + 2, Y + 1, 1, 1, P.gullDk); }
        });
      }
    }
    return function (g, camX, t) {
      g.clearRect(0, 0, W, H);
      if (imgs.far) layd(g, imgs.far, camX * 0.16);
      drawWater(g, t, camX * 0.4);
      if (imgs.gnd) layd(g, imgs.gnd, camX * 0.75); // slower ground feed
      drawShore(g, t, camX * 0.75);
      drawGulls(g, t);
      if (imgs.palm) layd(g, imgs.palm, camX * 0.75);
    };
  }

  global.Scenery = { W, H, makeVolcano, makeBeach };
})(window);
