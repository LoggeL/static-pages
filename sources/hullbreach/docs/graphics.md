# Picture: levels, resolution, shadows, post, props

`tools/passes.mjs` shows where the time of a frozen battle frame goes, pass by pass (`--case fleet:orbit:cruiser:bastion --at 14 --quality 0`), `--levels` compares the levels, `--root` another copy of the game. `tools/quality-test.mjs` tests the logic without a browser.
Measuring: many pictures in a row with one sync at the end. With a sync after every picture the GPU waits and clocks down, and light pictures look twice as expensive. Always in pairs, with `--alone`: a second program on the GPU
turned the same 10 ms picture into one of 350 ms.

## Levels (`src/render/quality.js`)
One table for everything: 0 low, 1 medium, 2 high. Pixel ratio, samples, bloom levels, ambient occlusion, shadow map, smallest prop, reach of the hull tiers. Whoever needs a new cost knob adds a column there.
- `settings.quality` is always a number. `settings.auto`: 0 the player chose, 1 still to be measured, 2 measured. `game.guess()` times six pictures of the menu at the highest level behind the loading screen and takes `levelFor(ms)`;
  after a battle `game.judge()` goes down one level if even the smallest resolution was too slow. It never goes up by itself; choosing "Automatisch" again measures again. A choice of the player is never touched.
- The environment and the effects read the level when they are created, so a change takes effect there with the next battle; everything else changes at once.

## Dynamic resolution (`src/render/scale.js`, `pipeline.setScale`)
`ScaleControl.sample(dt, work)` turns frame times into a share .55..1 of the full resolution. Goal is 60 pictures a second; faster displays change nothing. Decisions every .2 s on the mean without the worst frame, so a hiccup is ignored.
Up again by trial, with growing pauses after a failed one. If less resolution does not help (JavaScript is the brake, 30 or 50 Hz display) it goes back to full and accepts the pace.
`work` is simulation and scene update only: drawing calls wait for the GPU when that is the brake.
The way back up is a trial; steps that hold make the next one larger and sooner, a failure starts over with small ones (from the lowest size to full in about 7 s once the load is gone). `settings.dynamic` switches it off.
- Targets never change their size. `pipeline.fit()` narrows the viewports; `pipeline.w, h` are the pixels in use, `width, height` those of the canvas. In the shaders of the post chain `vUv` is 0..1 over the picture and `use` turns it into a texture position
  that never reads outside. A shader that needs the size of the picture takes it from `renderTarget.viewport` (as `syncViewport` in `fx/shared.js`), not from the target or the canvas.
- The last pass scales up with a five-tap Catmull-Rom filter. Low has no samples and smooths edges there instead.
- `LOD.bias` of the hulls follows level and resolution, because the triangles of the hulls are the largest part of a frame.

## Order of a frame (`src/render/pipeline.js`)
1. Shadow map, before the screen target is bound. 2. Sky and scene in one pass (R11F_G11F_B10F, multisampled) with one resolve of colour and depth, only of the area in use. 3. Depth at half resolution, gas (only when some is alive), ambient occlusion
(not on low). 4. Bloom pyramid. 5. Final picture on the canvas. three.js resolves a multisampled target after every `render()`; the pipeline sets `samples` to 0 for that moment and resolves once itself.

## Shadows (`src/render/shadow.js`)
- Depth texture with hardware comparison: four fetches replace the 4x4 filter of three.js with the same result, low takes one. Point lights that are off and surfaces that face away from the sun cost nothing.
- `SunShadow.aim()` lets the map stick to the ship it was drawn for and draws it again only when something in it has drifted by more than `slack` metres or after `every` frames. Call `renew()` when something jumps.
- `SunShadow.covers(pos, radius)` tells whether a thing can throw a shadow into the map. `game.present` uses it per hull, `props` per instance.
- Point lights cast no shadow and shine through walls, so a muzzle flash also lights the bridge from inside.
- A scene with an own sun (`dev/*`) gets the same map through `adoptShadows()`.

## Props (`src/render/props.js`)
`begin(view)` gets the camera; then `put`, `ship`, `parked`, `craftAt`, `missileAt`, `door` leave out what is outside the picture or smaller than `least` pixels. Without a view everything is drawn. Every model has up to three versions: whole, without parts under .8 m, without parts
under 2.4 m; the version follows from the size on screen. Casters come first in every buffer, and the shadow pass draws only those. New types need nothing special: list them in `TURRET_TYPES`, `CRAFT_TYPES` or `MISSILE_TYPES`.

## Shields (`src/render/shieldview.js`)
Drawn only while something glows, culled like any mesh, with a coarser sphere from afar. The vertex shader marks where a hit or a breaking side can reach (`vNear`), the rest is skipped before any noise is computed. Whoever widens the glow has to widen the reach there.

## Rules for new effects
- Gas goes into `fx.gas` (half resolution), everything else into the scene. No own render target, no own pass. Point lights only through `fx.light` (8 at most, 4 on low); a new light in the scene compiles every material again.
- Buffers that change every frame are uploaded whole (`needsUpdate`), not in ranges: a partial update of a buffer the GPU still reads costs more on Metal than drawing it.
- Objects that show rarely stay in the scene with `visible = false` and are drawn once behind the loading screen (`warm`).
