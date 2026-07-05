# Pixel-FX recipes

Same skeleton, different shape logic + palette + break-up behavior. Pick a row,
compose the `Canvas` primitives, run `build`, then **view the contact sheet & gif
and self-review before presenting.**

## Lifecycle skeleton (map frames onto these phases)
| phase | 発動 cast | 本体 body | 着弾 burst | 霧散 fade |
|-------|----------|-----------|-----------|-----------|
| what  | gather/telegraph at origin | the spell's signature shape | impact / climax | break-up + disperse |
| frames (of 12) | 0–1 | 2–6 | 7–8 | 9–11 |
| frames (of 16) | 0–2 | 3–7 | 8–11 | 12–15 |

## Element → look
| element | palette | body shape logic | break-up (fade) | texture trick |
|---------|---------|------------------|-----------------|---------------|
| fire    | fire    | `sphere` + `tongue` licks on top + offset core (comet) | `scatter` embers + smoke | warm bands, white-hot core |
| ice     | ice     | `shard` spikes thrust up (grow 0→1) from flat `dither` frost | `scatter` w/ `chunk` (diamonds) + sparkle px | facet shade (hi/face/edge), dither frost |
| thunder | thunder | jagged precomputed bolt path, white core + blue glow halo, branch forks off the MIDDLE | dim full-bolt afterimage, then fragments | keep it THIN/sharp — do NOT over-coarsen |
| dark    | dark    | `dither` smoke blob that pulses + tendrils (`tongue` low width, wobble high) | dissolve via shrinking dither, sink/seep | murky, low-contrast, edges bleed |
| holy    | holy    | `column` of light rising + ring halos + rising spark px | particles drift UP and fade (rise>0) | green→gold, additive-feeling bright core |
| poison  | poison  | bubbling `disk` blobs (varied radii) + drip | bubbles pop into small dither puffs | sickly green + violet shadow |
| wind    | wind    | thin curved `tongue` arcs (crescents) swirling | arcs stretch and thin out | mostly outline, lots of transparency |

## Burst / explosion (shared)
Solid fiery body disk + ragged radial `tongue` spikes that start at ~`0.4*big`
so they stick OUT of a mass (not spokes-with-gaps) + bright core on top + a
shockwave `ring`/`ell_ring`. For ground impacts flatten the shockwave with
`ell_ring` (ry ≈ 0.34*rx).

## Resolution tiers (S) and coarseness
- 32px: small hits (打撃/斬撃/status). 8 frames. block=2 → effective 16.
- 64px: standard spells (fire/ice/single thunder). 12 frames.
- 128px: ultimate (meteor/blizzard). 16 frames, gif_ms≈90, frameRate 24.
Keep `block=2` across tiers so chunk SIZE stays consistent while detail scales.

## Direction
Author facing +X (right). Slashes/projectiles travel right, tails trail left
(`ox` offset / tail loop to the left). Vertical-by-nature effects (thunder strike,
ice pillar, holy column, meteor fall) author along their natural axis.

## Self-review checklist (run every time, looking at the rendered PNG)
1. Silhouette reads at a glance? (squint test)
2. Banding / unintended gaps between bands?
3. Motion arc smooth across frames (no teleport/abrupt vanish)?
4. Palette unity — only this element's indices used?
5. Coarseness matches request (too smooth → raise block; too mushy → lower)?
6. Cast and fade actually present (not just the body)?
Fix and re-render before presenting. Never判定 from code alone.
