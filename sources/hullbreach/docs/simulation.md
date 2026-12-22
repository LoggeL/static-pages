# Simulation core: stations, speed, forces of nature

## Stations (`src/sim/station.js`, `src/features/stations.js`, `src/ui/stations.js`)
- `ship.fixed` keeps a hull in its place, `StationCaptain` leads it. `station.canServe(ship)` and `world.serviceFor(ship)` say who supplies whom (repair, ammunition, decoys and mines from `ship.ammo` / `ammoMax`).
- `ship.alarm` and the event `distress` report an attack. Rooms of type `tank` burn and explode.
- `world.systems` is the list of extra systems, each with `step(dt)`.

## Speed
- Work has a budget per step: tearing 80 cells, statics 8000 cells, leak search 110, cooling 5000 voxels. Blast waves take up to 7 steps through a hull.
- `src/sim/grid.js`: hash grid for shots and missiles, `add(kind, ref, index, p, r, extra)`.
- No closures and no new vectors in hot loops. Fractional numbers handed to functions that are not inlined end up on the heap too, so `Hole.pull` works with plain locals.
- `node tools/simbench.mjs [--late] [--once] [--slow]`, `SRC=` measures another copy. The same battle runs three times, the smallest value of each step counts.

## Rocks (`src/sim/world.js`)
- `hurtRock(i, dmg, pos, vel, J, way)` pushes and damages, `addRock(pos, vel, r, kind, heat, spin)` reuses dead places (at most 600), `breakRock(i)` makes moving fragments when the map offers `env.burst(rock)`, otherwise
  `env.breakAsteroid(i)`. Event `rockHit` { pos, speed, r }.

## Forces of nature (`src/sim/hazards.js`)
Data: `src/render/env/hazards.js`, the thinking behind them: `docs/hazards-design.md`. `new Hazards(world, env.hazards, { strength })` registers itself as `world.hazards` and in `world.systems`. One class per kind: air, stream, storm,
derelict, lava, hole, jets, flare. Own random numbers from `world.rand`. Slow effects run four times a second, gravity every step, for rocks and shells every fourth.

| Call | Meaning |
| --- | --- |
| `list` | the forces with `type, data, phase, t, n` |
| `pull(p, out, what)` | acceleration in m/s²; `what`: `SHIP`, `LOOSE`, `SHELL`, `ROCK` |
| `lockRange(from, target)` | factor 0..1 for the range of target seeking |
| `avoid(ship, out)`, `guide(captain)` | urgency and direction; `guide` runs at the end of `think()` |
| `side(ship)`, `target(ship)` | shield side towards the danger; whether the next bolt hits this ship |
| `report(ship)` | { type, state, rank, t, k, side, dist } or null |
| `zone(p)`, `reach(s, t)`, `thrust(s)` | zone at a place, distance and thrust of a ship |

Events: `hazard` { type, phase, t, n, rock }, `lightning` { ship, from, to, side }, `pelt` { ship, side, k }, `boulder` { i, pos, r, ship }, `derelict` { pos, r, ship }, `swallowed` { ship, craft, body, rock, pos, how }.
`killShip` knows the reasons `hole` and `air`.

`src/features/hazards.js` hands `hazard`, `lightning`, `boulder`, `derelict` and `swallowed` on to `env.react?.(name, e)`, plays the sounds and hides what was swallowed. On "Leicht" everything is a third weaker.
`src/ui/hazards.js` holds all texts in `REPORT` (kind, state) and shows exactly one line, only on the bridge.

## Tests
`tools/hazard-test.mjs` (2 s), `tools/station-test.mjs`, `tools/simbench.mjs`.

## Open
- The yard replaces neither crew nor lost fighters. Fighter pilots see no line about the surroundings.
- The step still leaves some garbage, most of it from `gunnery.js`.
