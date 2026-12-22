# Hulls: how they are drawn

Files: `src/ship/builder.js` (raw geometry, tier per triangle), `src/ship/pack.js` (compact buffers), `src/render/hullview.js` (what is drawn, uploads), `src/render/material.js` (three programs), `tools/hull-test.mjs`.

## Data

- One set of GPU buffers per **class**, shared by all its hulls: `prepareClass(renderer, cls)`, kept in `cls.gpu`. The JavaScript arrays are dropped after the upload, so a lost WebGL context cannot be restored without building the class again.
- 16 bytes per vertex. Positions are whole millimetres in the frame of the ship (no cracks between plates). What a whole piece shares (centre, seed, material, cell) is in a texture. Limits of the format: 64 materials, 1 km from the origin, 16 million cells.
- The index never changes. It is sorted by tier, then by cell, cells in blocks of 4x4x4. Damage, splitting and opened rooms only change which ranges are drawn.
- `uLit`, RGBA8, one texel per cell: lamp, red light, fire; alpha 0 intact, 128 damage nearby (only then the damage field is read), 255 torn off. Torn-off cells carry the number of a slot in `uLoose` instead of light. Slot 0 means gone.

## What is drawn

- Six tiers outside, six inside, by the width of the surface (`WIDTH`: 4, 2, 1, .5, .25, .12 m). A tier is dropped per block when its widest surface falls below about one pixel (`LOD.out`, `LOD.in`), with hysteresis. Lamps and windows are always in the first tier, so far wrecks keep their lit rooms.
- Blocks outside the picture, or outside the shadow map, are skipped. Camera and light arrive in `onBeforeRender` / `onBeforeShadow`; nobody has to call anything per frame except `sync(dt)`.
- `LOD.bias` scales all distances; `game.js` sets it from the quality level.
- Programs: `solid` (never discards), `torn` (blocks with damage or a cut), `loose` (torn-off cells, the only one that computes flight).

**Ranges are expensive, triangles are cheap.** The browser turns every range of a multi-draw into its own Metal draw call, about 3 us each, as much as some thousand triangles. So `emit` draws a gap along when it is shorter than `LOD.gap` indices and holds only cells of the same piece; the intact program never crosses a damaged block. The vertex shader drops torn-off cells inside a range. Whoever changes `emit` or `runs` should watch the number of ranges, not only the triangles. An unbridged late fleet battle had 4000 to 9000 of them, single pictures took seconds, and with detail forced to the maximum the WebGL context was lost.

What did not help, measured: a depth pass before the torn parts (dearer, it doubles the ranges); leaving out normal map, noise, tile texture, room lamps, environment or shadow lookup (each below the noise; all shading of the hulls together costs 0.6 to 1.7 ms). The shader was therefore left as it is.

## Changes to a hull

- `hull.grow` is replaced per instance: up to about 60 separate boxes instead of one that soon spans the ship. At most 8 boxes and 90000 voxels per hull and frame are sent, straight from `hull.dmg`, without copies.
- Opened rooms wait up to .15 s, and only one hull per 12 ms rebuilds its list of cells.
- Uploads of all hulls in a late fleet battle: about 64 KB per frame.

## Numbers

`tools/bench.mjs`, late phase, 1600x900, high, base and current state in turns, two rounds each while others were working on the machine. The current state holds the work of all parts, not only this one.

| | graveyard, battleship: base | now | orbit, cruiser: base | now |
|---|---|---|---|---|
| triangles | 15.0 / 13.6 M | 3.5 / 3.7 M | 9.1 / 8.1 M | 2.0 / 1.0 M |
| GPU per frame | 12.5 / 13.8 ms | 6.7 / 5.1 ms | 9.1 / 11.3 ms | 6.6 / 3.5 ms |
| worst frame | 37 / 56 ms | 22 / 187 ms | 40 / 41 ms | 16 / 11 ms |
| heap | 1720 MB | 624 MB | 703 / 1070 MB | 410 / 386 MB |

- This part alone, same frozen moment, hulls shown minus hidden: about 10 ms before, 2 to 3 ms now. 3913 ranges became 190.
- Worst frame: the same seeded battle three times, fastest run per frame. Only one frame is above 14.5 ms: at 30 s the rock material `hb-rock` is compiled when it is first drawn (18 to 294 ms). It belongs to the environment.
- Loading did not get faster in the graveyard (1.8 s before, 2.0 s now, with more classes). Packing takes up to .25 s per large class.

## Checks

- `node tools/hull-test.mjs [class ...]`: every triangle exactly once, ranges without gaps, vertices decode to half a millimetre, blocks enclose their cells, damage finds every cell it can reach.
- Bridged and unbridged ranges give the same picture to the pixel (full detail, all rooms drawn). Tiers against full detail on a flight towards a damaged battleship, 6000 to 170 m: at most 1.8 % of the pixels differ clearly, no change in brightness.
- Seeds are rounded to 16 bit, so screens in rooms show other random charts than before.
