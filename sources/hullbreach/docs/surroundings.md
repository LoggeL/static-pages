# Surroundings: maps, sites, jump effect, visible forces of nature, sounds

Files: `src/maps.js`, `src/render/environment.js`, `src/render/env/*`, `src/render/jump.js`, `src/audio.js`, `src/audio/*`, `dev/{env,audio,jump}.js`, `tools/env-test.mjs`, `tools/audio-check.mjs`.

## Jump (`src/render/jump.js`)
`game.jump.arrive({ pos, dir, length, vel? })` and `depart(...)`. One draw call for up to six jumps at once, nothing is drawn when none runs. The caller shows or hides the ship at `BLINK` (0.9 s), the effect ends after `DURATION` (2.4 s).

## Sites (`src/render/env/placement.js`)
- `env.sites`: `{ side, pos, quat }`, side 0 behind the own fleet, 1 behind the enemy, -1 open to both. The first open site has the best backdrop seen from the own fleet.
- `LAYOUT[map]` holds everything the simulation touches: sites, collidable rocks, wrecks. It needs no WebGL, so `env-test` checks it: 450 m free around a site, 320 m along the spawn lines, no rock in a wreck.
- `makeRoom(list, pos, r)` moves rocks out of the way when somebody places something large elsewhere.

## Maps
`comet` (nucleus with jets, two tails) and `binary` (red giant, bridge of gas, capture disc, lava world) are new. A map is one file with a builder `map(ctx)`, registered in `BUILD` of `environment.js`, with entries in `maps.js`, `LAYOUT` and `HAZARDS`. `env-test` fails when one is missing.
A builder returns `{ sunDir, sunColor, sunIntensity, exposure, envIntensity, field?, rubble?, dust, update(time, dt), sync?(), react?(name, data), avoid?(list), dispose() }`.

## Forces of nature
- `env/hazards.js` is plain data plus the formulas that both sides use: `airDepth, inGas, boulder, onLane, inGust, inStreak, inFlare`. `src/sim/hazards.js` (kern) hurts ships with them, `env/forces.js` draws them. Change a number there and picture and damage change together.
- `env.react(name, data)`: `hazard { type, phase, n, rock }`, `lightning { from, to }`, `boulder { i, pos, r }`. `n` picks the lane or the star, `rock` is the index in `env.asteroids`.
- Timing: the picture of a stream, gust or flare is a function of the time since `on`. After `warn` it starts by itself `h.warn` seconds later; `on` corrects it.

| Map | What one sees |
| --- | --- |
| orbit | haze layers at the top of the air, a bow shock and a wake around hulls that sink into it |
| rings | dust layer, boulders with dust trails, they burst when they hit |
| nebula | seven charged clouds that flicker, bolts with three strikes |
| graveyard | heat halos in the true danger radius, eruptions |
| blackhole | the hole stands 12 km away and grows as one flies there; lensing, disc and gas are computed for every distance |
| comet | dense streaks, gusts that run through a lane, faster grains inside them |
| binary | a front of light that runs through the battle, dark behind rocks of 70 m and more: that is the shelter |

- Every effect is one or two instanced draw calls without work on the CPU, except `createSheath` (eight hulls) and `createLavaWorks` (list of hot rocks).
- What waits for an event is drawn once behind the loading screen (`asleep` in `environment.js`), so the first bolt or eruption builds no shader. It is enough to add the mesh to `ctx.group` hidden.
- `rock.heat` (0 to 1) says how hot a rock of the graveyard is.

## Sounds
- New one-shots and loops are listed in `env-test`, which also fails when any file plays a name that does not exist.
- `lead` in a recipe: seconds before the blow. `jump_in` and `jump_out` have 0.9 s of build-up. With `own: true` they start at the blow, so call them at `BLINK`. For other ships call them together with `arrive` or `depart`.
- `beam` belongs to the start of the burn (2.5 s). The charging is `beam_hum` with a level up to about 0.75, burning is 1.
- `flare` belongs to phase `on`: it swells for five seconds, as long as the front needs to the middle of the battle.
- `hyperspace`: set the level to 1 in the tunnel and to 0 at the exit. It rises without end by itself.
- The bank renders in the background (about 7 s, 112 MB). After each slice of work both lanes pause for 14 ms, so a frame meets at most one slice (longest 9.5 ms).
- `node tools/audio-check.mjs` measures level, spectrum, tails, seams and clipping offline and draws the sheets. Nobody has listened to the sounds yet.
