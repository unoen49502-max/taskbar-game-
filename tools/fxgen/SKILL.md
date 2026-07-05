---
name: pixel-fx-generator
description: Generate coarse pixel-art VFX sprite-sheets procedurally with Python (attack/impact effects and elemental magic — fire, ice, thunder, dark, holy, poison, wind; from small hits up to ultimate spells like meteor/blizzard). Use whenever the user wants a dot/pixel effect, an attack/spell animation, a sprite sheet for hits or magic, or asks to add an element/resolution variant to existing effects. Covers the frame skeleton, per-element palettes & shape logic, coarseness control, and the mandatory headless-render → self-review loop. For the taskbar-game / マジエチ Phaser+Electron pipeline.
---

# Pixel-FX generator

Build sprite-sheet VFX as code, not by hand. Each effect = a horizontal strip of
N frames, drawn at low logical resolution and quantized to chunky blocks. This
skill encodes the proven pipeline so you don't rederive it each session.

## Hard conventions (don't relearn)
- **Sprite SHEETS, not particle emitters.** One strip, N frames, +X facing.
- **Timing:** 35ms/frame → Phaser `frameRate` ≈ 28 (24 for big/heavy spells).
- **Coarse look:** draw low-res, then `Canvas.coarsen(block=2)`. Doubling the
  canvas (32→64→128) with block=2 keeps chunk size while adding detail.
- **Style unity:** colors are palette **indices**; assigning an index IS the
  quantization. Never blend free RGB. Palettes live in `references/palettes.json`.
- **Lifecycle arc:** 発動(cast) → 本体(body) → 着弾/burst → 霧散(fade). Always
  include cast and fade — not just the body.

## Workflow (follow in order)
1. Read `references/recipes.md` and pick the element row (shape logic + break-up).
2. `from fxgen import Canvas, build, load_palette` (scripts/ is the import path).
3. Write `frame(f)` returning a `Canvas`, composing primitives:
   `disk, ring, ell_ring, line, tongue, sphere, shard, chunk, dither, column, scatter`.
   Map frames onto the lifecycle phases for the chosen N (12 or 16).
4. `build(name, frame, palette, S=64, nf=12, block=2, outdir="out")`.
5. **REQUIRED self-review:** `view` the generated `{name}_frames.png` contact
   sheet AND `{name}.gif`, then check every item in the recipes.md self-review
   checklist (silhouette, banding, motion arc, palette unity, coarseness, cast+fade).
   Fix and re-render. **Never decide it's done from the code alone.**
6. Only then present `{name}_sheet.png` (the game asset) + the gif.

## Resolution tiers
- 32px / 8 frames → small hits (打撃, 斬撃, status icons).
- 64px / 12 frames → standard spells (fire, ice, single bolt).
- 128px / 16 frames → ultimate (meteor, blizzard); gif_ms≈90.

## Phaser integration
```js
this.load.spritesheet('fx_<name>', 'effects/<name>_sheet.png',
  { frameWidth: S, frameHeight: S });
this.anims.create({ key:'<name>',
  frames: this.anims.generateFrameNumbers('fx_<name>', { start:0, end:nf-1 }),
  frameRate: 28 });
```
Split phases into separate anims (e.g. fall-loop vs burst) by slicing start/end.

## Files
- `scripts/fxgen.py` — Canvas primitives + `build` (render + contact sheet + gif).
- `references/palettes.json` — per-element index palettes (+ rock/smoke add-ons).
- `references/recipes.md` — lifecycle skeleton, element→shape table, burst recipe,
  direction rules, self-review checklist.

## Extending
New element = add a palette to palettes.json + a row to recipes.md (shape logic +
break-up). New ultimate = bump S/nf and reuse `column`/`scatter`/burst. Keep the
self-review loop regardless of how routine it feels.
