"""
fxgen.py - procedural pixel-art VFX toolkit (sprite-sheet based).

Design conventions baked in (do not relearn these per session):
  * Sprite SHEETS, not particle emitters. One horizontal strip of N frames.
  * 35ms/frame target  ->  Phaser frameRate ~28 (or 24 for big/heavy spells).
  * Effects face +X (right); rotate at draw time in-engine for other directions.
  * COARSE look = draw at low logical res, then Canvas.coarsen(block) quantizes
    to chunky NxN blocks. Doubling S keeps chunk size if you keep block=2.
  * STYLE UNITY = colors are palette INDICES; assigning indices == quantization.
    Never blend free RGB. Pull element palettes from references/palettes.json.
  * Lifecycle arc per effect:  発動(cast) -> 本体(body) -> 着弾/burst -> 霧散(fade).
  * ALWAYS render headless, then view the *_frames.png contact sheet and the
    *.gif, and self-review (banding / readability / motion arc / palette / the
    silhouette read) BEFORE presenting. Never judge "done" from code alone.

Usage:
    from fxgen import Canvas, build, load_palette
    PAL = load_palette("fire")           # list of RGBA tuples, index 0 = transparent
    def frame(f):
        c = Canvas(64)
        c.sphere(32,32,12,[(1.0,6),(.7,4),(.4,3),(.15,1)])
        return c
    build("fire", frame, PAL, S=64, nf=12, outdir="out")
"""
import numpy as np
from PIL import Image
import math, os, random, json

PALDIR = os.path.join(os.path.dirname(__file__), "..", "references")

def load_palette(name):
    with open(os.path.join(PALDIR, "palettes.json")) as fh:
        data = json.load(fh)
    return [tuple(c) for c in data[name]]

class Canvas:
    def __init__(self, S):
        self.S = S
        self.b = np.zeros((S, S), np.uint8)

    # ---- primitives (val = palette index) ----
    def disk(self, cx, cy, r, val):
        if r < 0: return
        S = self.S; y, x = np.ogrid[0:S, 0:S]
        self.b[(x-cx)**2 + (y-cy)**2 <= r*r] = val

    def ring(self, cx, cy, r, w, val):
        S = self.S; y, x = np.ogrid[0:S, 0:S]; d = (x-cx)**2 + (y-cy)**2
        self.b[(d <= r*r) & (d > (r-w)**2)] = val

    def ell_ring(self, cx, cy, rx, ry, w, val):
        S = self.S; y, x = np.ogrid[0:S, 0:S]
        d  = ((x-cx)/rx)**2 + ((y-cy)/ry)**2
        d2 = ((x-cx)/max(1, rx-w))**2 + ((y-cy)/max(1, ry-w))**2
        self.b[(d <= 1) & (d2 > 1)] = val

    def line(self, x0, y0, x1, y1, r, val):
        n = int(max(abs(x1-x0), abs(y1-y0)))
        for i in range(n+1):
            t = i/max(1, n)
            self.disk(int(round(x0+(x1-x0)*t)), int(round(y0+(y1-y0)*t)), r, val)

    def tongue(self, cx, cy, ang, r0, length, width, val, wob=0.0, wamp=2.4):
        """Flame/energy lick from radius r0 outward along ang, tapering."""
        n = int(length)
        for i in range(n):
            t = i/max(1, n); rr = r0+i; w = max(0.0, width*(1-t))
            x = cx + math.cos(ang)*rr + math.sin(ang*3+wob)*wamp*t
            y = cy + math.sin(ang)*rr + math.cos(ang*3+wob)*wamp*t
            self.disk(int(round(x)), int(round(y)), int(round(w)), val)

    def sphere(self, cx, cy, R, bands, ox=0):
        """Concentric filled bands. bands = [(frac, val), ...] outer->inner.
        ox offsets inner bands toward +X for a comet/leading-edge look."""
        for frac, col in bands:
            self.disk(cx + int(ox*(1-frac)), cy, int(R*frac), col)

    def shard(self, bx, by, h, half_w, grow, val_face, val_edge, val_hi, lean=0.0):
        """Upward faceted ice/crystal spike. grow in [0,1] for thrust animation."""
        S = self.S; H = h*grow
        if H <= 1: return
        tipy = by - H
        for yy in range(int(by), int(tipy)-1, -1):
            t = (by-yy)/max(1, H); wcur = half_w*(1-t)
            if wcur < 0: continue
            cxc = bx + lean*grow*t
            x0 = int(round(cxc-wcur)); x1 = int(round(cxc+wcur))
            for xx in range(x0, x1+1):
                if 0 <= xx < S and 0 <= yy < S:
                    rel = (xx-(cxc-wcur))/max(1, 2*wcur)
                    self.b[yy, xx] = val_hi if rel < .30 else (val_face if rel < .62 else val_edge)
            if 0 <= x0 < S and 0 <= yy < S: self.b[yy, x0] = val_edge
            if 0 <= x1 < S and 0 <= yy < S: self.b[yy, x1] = val_edge

    def chunk(self, cx, cy, size, col, edge):
        """Angular debris fragment (diamond) - ice shards, rock, etc."""
        S = self.S
        for yy in range(-size, size+1):
            wcur = size-abs(yy)
            for xx in range(-wcur, wcur+1):
                X, Y = cx+xx, cy+yy
                if 0 <= X < S and 0 <= Y < S:
                    self.b[Y, X] = edge if (abs(xx) == wcur or abs(yy) == size) else col

    def dither(self, cx, cy, rx, ry, val, seed, dens=0.55):
        """Checker-dither inside an ellipse - frost / smoke texture, ordered look."""
        S = self.S; random.seed(seed); y, x = np.ogrid[0:S, 0:S]
        m = (((x-cx)/rx)**2 + ((y-cy)/max(1, ry))**2 <= 1)
        ys, xs = np.where(m)
        for i in range(len(xs)):
            if (xs[i]+ys[i]) % 2 == 0 and random.random() < dens:
                self.b[ys[i], xs[i]] = val

    def column(self, cx, base, h, wid, bands, f=0, wob=4):
        """Rising flame/energy column. bands = [(width_frac, height_frac, val)...] outer->inner."""
        S = self.S
        for wf, hf, val in bands:
            w = max(1, int(wid*wf))
            for x in range(cx-w, cx+w+1):
                dx = (x-cx)/max(1, w); prof = max(0.0, 1-dx*dx)
                n = math.sin(x*1.4+f*1.3)*wob if val == bands[0][2] else 0
                top = int(base-(prof*h*hf+n))
                for y in range(top, base+1):
                    if 0 <= x < S and 0 <= y < S: self.b[y, x] = val

    def scatter(self, cx, cy, step, n, cols, seed, spread=2.7, v=(6, 7),
                gravity=0.7, rise=0.0, size_seq=None, edge=None):
        """Debris/ember burst with ballistic motion. Call per fade frame with step=1,2,3..."""
        random.seed(seed)
        for k in range(n):
            a = -(0.15 + random.random()*spread)
            sp = v[0] + random.random()*v[1]
            dx = math.cos(a)*sp*step
            dy = math.sin(a)*sp*step + gravity*step*step - rise*step
            x = int(cx+dx); y = int(cy+dy)
            if not (0 <= x < self.S and 0 <= y < self.S): continue
            sz = (size_seq[min(len(size_seq)-1, step)] if size_seq else 1) + random.choice([0, 0, 1])
            col = random.choice(cols)
            if sz <= 0: self.b[y, x] = col
            elif edge is not None: self.chunk(x, y, max(1, sz), col, edge)
            else: self.disk(x, y, sz, col)

    # ---- ordered (Bayer) dithering + glow primitives (quality pass) ----
    _BAYER4 = np.array([[0, 8, 2, 10], [12, 4, 14, 6],
                        [3, 11, 1, 9], [15, 7, 13, 5]], np.float64) / 16.0

    def _bayer(self):
        """SxS tile of Bayer thresholds in [0,1) — deterministic, clean gradients."""
        S = self.S; idx = np.arange(S) % 4
        return Canvas._BAYER4[np.ix_(idx, idx)]

    def grad(self, heat, ramp):
        """Map a heat field (SxS float, 1=core .. 0=edge) onto a palette ramp
        (outer/coolest -> inner/hottest) with ORDERED Bayer dither at the band
        boundaries. Kills concentric banding; only paints where heat>0."""
        ramp = np.asarray(ramp); n = len(ramp)
        B = self._bayer(); h = np.clip(heat, 0, 1)
        lf = h * (n - 1); base = np.floor(lf).astype(int); frac = lf - base
        idx = np.clip(base + (B < frac).astype(int), 0, n - 1)
        m = heat > 0
        self.b[m] = ramp[idx][m]

    def orb(self, cx, cy, R, ramp, ox=0, oy=0):
        """Glowing sphere done right: white-hot core offset toward the light
        (ox,oy), concentric hue-shifted rings, Bayer-dithered transitions.
        ramp = [coolest_outer, ..., hottest_inner] palette indices."""
        S = self.S; y, x = np.ogrid[0:S, 0:S]
        inside = (x - cx) ** 2 + (y - cy) ** 2 <= R * R
        doff = np.sqrt((x - cx - ox) ** 2 + (y - cy - oy) ** 2)
        heat = np.clip(1.0 - doff / max(1e-3, R), 0, 1)
        heat = np.where(inside, np.maximum(heat, 1e-3), 0.0)   # inside always drawn
        self.grad(heat, ramp)

    def billow(self, cx, cy, R, ramp, phase=0.0, lobes=7, rise=0.0, spread=0.5,
               seed=1, lightx=-0.30, lighty=-0.34, squash=0.7):
        """VOLUMETRIC billowing mass = a cluster of overlapping light-shaded
        lobes (each an orb lit from a shared direction). Back/upper lobes are
        drawn first and get a cooler ramp (no hot core) => they read as behind;
        front/lower lobes occlude them => depth. `phase` (pass the frame index)
        rotates + roils the cluster so the surface boils, and `rise` lifts it —
        this frame-to-frame churn is what makes fire/smoke read as 3D, not flat."""
        random.seed(seed)
        specs = []
        for i in range(lobes):
            a0 = i * (2 * math.pi / lobes) + random.uniform(-0.35, 0.35)
            rad = R * spread * (0.5 + 0.5 * random.random())
            lr = R * (0.42 + 0.30 * random.random())
            wob = random.uniform(0, 6.28)
            specs.append((a0, rad, lr, wob))
        specs.append((0.0, 0.0, R * 0.80, 0.0))          # central core lobe
        drawn = []
        for a0, rad, lr, wob in specs:
            a = a0 + phase * 0.22
            rr = rad * (0.82 + 0.18 * math.sin(phase * 0.85 + wob))
            lx = cx + math.cos(a) * rr
            ly = cy + math.sin(a) * rr * squash - rise
            cr = lr * (0.88 + 0.12 * math.sin(phase * 1.05 + wob))
            drawn.append((ly, lx, cr))
        drawn.sort(key=lambda t: t[0])                    # back(top) first -> front(bottom) last
        nback = max(1, len(drawn) // 3)
        for j, (ly, lx, cr) in enumerate(drawn):
            rmp = ramp if j >= nback else ramp[:max(2, len(ramp) - 2)]   # back lobes: cool, no hot core
            self.orb(int(round(lx)), int(round(ly)), max(2, int(round(cr))), rmp,
                     ox=lightx * cr, oy=lighty * cr)

    def halo(self, cx, cy, r0, r1, val):
        """Dithered bloom: a soft glow ring from r0 (dense) fading to transparent
        at r1. Fakes additive light bleed in a limited palette (no blending)."""
        S = self.S; y, x = np.ogrid[0:S, 0:S]
        d = np.sqrt((x - cx) ** 2 + (y - cy) ** 2)
        t = np.clip(1 - (d - r0) / max(1e-3, r1 - r0), 0, 1)
        m = (d >= r0) & (d <= r1) & (self._bayer() < t)
        self.b[m] = val

    def odither(self, cx, cy, rx, ry, val, dens=0.5, falloff=False):
        """Ordered (Bayer) dither inside an ellipse — clean structured texture
        (smoke / frost / dust) instead of random static. falloff=True makes it
        dense at the center and thin out toward the edge."""
        S = self.S; y, x = np.ogrid[0:S, 0:S]
        e = ((x - cx) / rx) ** 2 + ((y - cy) / max(1, ry)) ** 2
        t = np.clip((1 - e) * dens * 1.7, 0, 1) if falloff else np.full((S, S), dens)
        m = (e <= 1) & (self._bayer() < t)
        self.b[m] = val

    def outline(self, val):
        """Add a 1px outline (palette index val) around the current non-zero
        silhouette. For SOLID matter (ice shards, rock debris) so it pops against
        a busy background. Do NOT use on glowy/additive effects."""
        b = self.b; filled = b > 0
        edge = np.zeros_like(filled)
        edge[1:, :] |= filled[:-1, :]; edge[:-1, :] |= filled[1:, :]
        edge[:, 1:] |= filled[:, :-1]; edge[:, :-1] |= filled[:, 1:]
        edge &= ~filled
        self.b[edge] = val

    def coarsen(self, block=2):
        if block <= 1: return self
        S = self.S; out = self.b.copy()
        for yy in range(0, S, block):
            for xx in range(0, S, block):
                blk = self.b[yy:yy+block, xx:xx+block]
                v, c = np.unique(blk, return_counts=True); o = np.argsort(-c)
                pick = v[o[0]]
                if pick == 0 and len(v) > 1: pick = v[o[1]]
                out[yy:yy+block, xx:xx+block] = pick
        self.b = out
        return self


def _to_rgba(idx, pal, S):
    o = np.zeros((S, S, 4), np.uint8)
    for i, c in enumerate(pal): o[idx == i] = c
    return o

def build(name, frame_fn, palette, S=64, nf=12, block=2, outdir="out",
          gif_ms=80, preview_scale=6, bg=(40, 40, 48)):
    """Render all frames -> {name}_sheet.png (game asset), {name}_frames.png
    (contact sheet for self-review), {name}.gif (motion review).
    frame_fn(f) must return a Canvas. Coarsening is applied here if not already."""
    os.makedirs(outdir, exist_ok=True)
    rgba = []
    for f in range(nf):
        c = frame_fn(f)
        if block > 1: c.coarsen(block)
        rgba.append(_to_rgba(c.b, palette, S))
    sheet = np.concatenate(rgba, axis=1)
    Image.fromarray(sheet, "RGBA").save(f"{outdir}/{name}_sheet.png")
    # contact sheet: wrap into rows of <=8 for readability
    per = min(8, nf); rows = []
    for r in range(0, nf, per):
        strip = list(rgba[r:r+per])
        while len(strip) < per: strip.append(np.zeros((S, S, 4), np.uint8))
        rows.append(np.concatenate(strip, axis=1))
    grid = np.concatenate(rows, axis=0)
    big = Image.fromarray(grid, "RGBA").resize(
        (grid.shape[1]*preview_scale, grid.shape[0]*preview_scale), Image.NEAREST)
    chk = np.zeros((big.size[1], big.size[0], 4), np.uint8); cc = 24
    for yy in range(0, big.size[1], cc):
        for xx in range(0, big.size[0], cc):
            chk[yy:yy+cc, xx:xx+cc] = (*[v+16 for v in bg], 255) if ((xx//cc)+(yy//cc)) % 2 == 0 else (*bg, 255)
    base = Image.fromarray(chk, "RGBA"); base.alpha_composite(big)
    base.convert("RGB").save(f"{outdir}/{name}_frames.png")
    gif = []
    gscale = max(3, 320//S)
    for r in rgba:
        im = Image.fromarray(r, "RGBA").resize((S*gscale, S*gscale), Image.NEAREST)
        bb = Image.new("RGBA", im.size, (*[v-12 for v in bg], 255)); bb.alpha_composite(im)
        gif.append(bb.convert("P", palette=Image.ADAPTIVE))
    gif[0].save(f"{outdir}/{name}.gif", save_all=True, append_images=gif[1:],
                duration=gif_ms, loop=0, disposal=2)
    return f"{outdir}/{name}_sheet.png"
