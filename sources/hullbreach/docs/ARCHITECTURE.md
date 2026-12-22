# Hullbreach: architecture and contracts

Single-player space battle simulator. Plain ES modules, three.js 0.180 (WebGL2), esbuild bundles everything into one self-contained
`dist/index.html`. Everything is procedural: no downloaded assets, no network access at runtime. The UI language is German with correct umlauts.

Look: grounded military hard sci-fi. References: `docs/design/battle.png` (battle) and `docs/design/select.png` (ship selection).
Hard single sun, deep blacks, faceted grey-white plates, warm interior light, amber as the only accent, red only for damage.

## Conventions
- Metres, seconds, kilograms. Right-handed. Ships point to **-Z**, up is **+Y**, right is **+X**.
- `time` is battle time in seconds, starts at 0, stands still while paused. World coordinates stay within about 20 km.
- Vectors in public calls are `THREE.Vector3` in world space. Callees copy; they never keep a reference.
- Main camera: near 0.2 to 2, far 60000, fov 55. Standard (not logarithmic, not reversed) float depth.
- Colours in shaders are linear HDR. Sunlit white paint lands near 1.0. Fire, tracers and lamps go to 5 to 60 so bloom picks them up.
- There is no drag in space. Debris, sparks and gas move in straight lines from their spawn velocity. That makes analytic GPU motion
  (`x = x0 + v*t` in the vertex shader) exact, so use it instead of per-frame CPU updates.
- No allocation per frame in hot paths. No `Math.random` where a seed matters (maps, models); use `rng(seed)` from `src/math.js`.

## Files and owners
| Path | Owner |
| --- | --- |
| `src/ship/{builder,classes,generate,hull}.js`, `src/render/material.js`, `src/sim/*`, `src/main.js`, `src/walk.js` | lead |
| `src/maps.js`, `src/render/environment.js`, `dev/env.js` | environment |
| `src/render/fx.js`, `src/render/pipeline.js`, `dev/fx.js` | effects |
| `src/ui/*`, `dev/ui.js` | ui |
| `src/audio.js`, `dev/audio.js` | audio |
| `src/ship/turrets.js`, `src/ship/craft.js`, `dev/models.js` | models |

Edit only your own paths. Helper files next to them are fine. Do not commit; the lead commits.

## Testing
`node tools/shot.mjs dev/x.js '[{"wait":"window.READY"},{"shot":"shots/x.png"}]' --size 1600x900` bundles an entry, opens it headless and muted on the
real GPU and prints page errors. It queues behind other captures, so several agents can call it. Look at your screenshots with the Read tool
and iterate until the picture holds up next to the references. Never start a visible browser and never play sound on this machine.

## Environment (`src/maps.js`, `src/render/environment.js`)
```js
export const MAPS = { orbit: { id, name, text /* one German sentence */ }, ... };  // maps.js, no three import
export const MAP_ORDER = ['orbit', 'rings', 'nebula', 'graveyard', 'blackhole'];
export function createEnvironment(renderer, mapId, { quality /* 0 low, 1 medium, 2 high */ }) => ({
  farScene, farCamera,          // sky, planet, sun disc: drawn first; farCamera copies the rotation, fov and aspect of the main camera
  group,                        // THREE.Group for the main scene: asteroids, dust, stations
  sunDir, sunColor, sunIntensity,   // unit Vector3 towards the sun, THREE.Color, number for a DirectionalLight
  envMap,                       // PMREM texture for scene.environment
  envIntensity, exposure,
  sunOcclusion(cameraPos) => 0..1,  // 0 when a planet hides the sun
  asteroids: [{ pos: Vector3, vel: Vector3, r, hp, alive, quat, spin: Vector3, kind }],   // only bodies big enough to collide with, r >= 12
  syncAsteroids(),              // write the array into the instance buffers; the simulation moves pos and quat
  breakAsteroid(i) => newIndices,   // splits a body into 3 to 6 smaller ones, returns their indices ([] when too small)
  spawn: { friend: { pos, dir }, foe: { pos, dir } },     // fleets start 3 to 4.5 km apart, facing each other, away from asteroids
  wrecks: [{ classId, pos, quat, seed }],  // graveyard: 3 to 5 hulks the simulation will spawn and pre-damage; else []
  update(time, dt, camera), dispose(),
})
```

## Effects and post (`src/render/fx.js`, `src/render/pipeline.js`)
```js
export class FX {
  constructor(scene, { quality })
  setSun(dir, color, intensity)
  explosion(pos, vel, radius, kind)       // 'he' | 'missile' | 'torpedo' | 'internal' | 'fighter' | 'reactor'; radius 1 to 80 m
  impact(pos, normal, vel, size, kind)    // 'pdc' | 'kinetic' | 'he' | 'ricochet'; size 0.2 to 4 m
  muzzle(pos, dir, vel, size, kind)       // 'pdc' | 'cannon' | 'rail' | 'heavy' | 'missile'
  vent(pos, dir, vel, rate, dt)           // called each frame per breach: jet of air and ice crystals; rate 0..1
  fire(pos, vel, size, dt)                // called each frame per burning, breached compartment
  trail(pos, vel, kind, dt)               // called each frame per missile or torpedo: 'missile' | 'torpedo'; pos is the nozzle
  rcs(pos, dir, vel, strength, dt)        // thruster puff
  shards(pos, vel, count, spread, size, heat)  // generic torn metal; heat 0..1 glows and cools over about 6 s
  dust(pos, vel, size)                    // rock hit
  setProjectiles(list, count)             // each frame; items { pos, vel, kind: 'pdc'|'cannon'|'rail'|'heavy', side: 0|1, age }, vel in world space
  createPlume(radius, color) => { matrix: Matrix4 /* origin at the nozzle, exhaust along +Z */, throttle /* 0..1.6 */, visible, dispose() }
  update(time, dt, camera)
  clear()
}
export class Pipeline {
  constructor(renderer, { quality })
  setSize(width, height, pixelRatio)
  setQuality(q)
  render({ farScene, farCamera, scene, camera, sunDir, sunColor, sunVisible /* 0..1 */, exposure, time, hurt /* 0..1 */ })
}
```
The scene goes into a multisampled half-float target with depth; far scene first, clear depth, main scene, then ambient occlusion from depth, bloom, sun
glare, tone mapping, output. The pipeline owns tone mapping; the renderer keeps `NoToneMapping` and linear output inside the target.

## Models (`src/ship/turrets.js`, `src/ship/craft.js`)
Built with `GeoBuilder` from `src/ship/builder.js`; pure arrays, must also run in Node. Use the `MAT` slots for colours.
```js
export function buildTurret(type) => { yaw, gun, pivot: [x, y, z], muzzles: [[x, y, z], ...], recoil /* m */, height }   // 'pdc' | 'cannon' | 'rail' | 'heavy'
export function buildCraft(type) => { body, parts: [data, ...], engines: [{ pos: [x, y, z], r }], guns: [[x, y, z], ...], length }  // 'interceptor' | 'bomber'
export function buildMissile(type) => { body, length, nozzle: [x, y, z] }                                                         // 'missile' | 'torpedo'
export function buildDoor() => { leaf }    // sliding pressure door, 1.4 m wide, 2.3 m high, origin at the floor centre, faces +-Z
```
`yaw`, `gun`, `body`, `parts[i]`, `leaf` are the plain objects `GeoBuilder.finish(1)` returns. Turret origin sits on the mount surface, up is +Y, barrels at rest point to -Z.
The gun turns around `pivot` (given in yaw space); gun geometry and `muzzles` are relative to `pivot`.

## UI (`src/ui/index.js`)
```js
new UI(root, { classes, order, roomNames, maps, mapOrder, on })
// on: { selectShip(id), cutaway(0..1), start({ ship, map, size, difficulty }), resume(), quit(), again(), setting(key, value), room(id, action) }
ui.showMenu(); ui.showLoading(progress, text); ui.showBattle(); ui.showPause(); ui.showEnd(stats); ui.settings  // { quality, volume, sensitivity, shake }, kept in localStorage inside try/catch
ui.setShipInfo(info)       // menu figures { mass t, crew, accel, rooms, cells, tris, weapons: [[count, name]], fighters }
ui.setLabels([{ id, text, x, y, visible }])   // room labels in the cutaway view, x y are CSS pixels of the anchor point
ui.update(view, dt)        // each frame in battle
ui.message(text, level)    // 'info' | 'warn' | 'crit' | 'good'
ui.damageFrom(angle, strength)  // screen angle in radians, 0 = up
```
`view`:
```js
{
  mode: 'ship' | 'fighter' | 'walk' | 'spectate', time, width, height, fps,
  ship: { name, kind, classId, hull, air, crew, crewMax, power, speed, throttle /* -1..1 */, assist, heading /* deg */, engines, reactor, countdown /* s or null */,
          breaches, fires, repairing, plan /* { n: [nx, ny, nz], room: Int16Array, type: Uint8Array } cell index x + nx * (y + ny * z) */,
          alive /* Uint8Array per cell */, planVersion /* changes when alive or a room changes */,
          rooms: [{ id, type, name, p /* kPa, 0..101 */, fire, hp, breach /* m2 */, lost, crew, vent /* bool, player vents it */ }] },
  weapons: [{ key, name, selected, ammo, ammoMax /* null = unlimited */, ready /* 0..1 */, count, alive, auto }],
  wing: null | { stock, out, order, orderName },
  target: null | { name, kind, side, dist, closing, hull, air, status, x, y, r, onScreen, lead: { x, y, visible }, lock /* 0..1 */ },
  // target also: shield /* 0..1 of the side facing the player, null for fighters */, shieldSide, open /* that side is down */
  // ship.shield: { q: [bow, stern, port, starboard] /* 0..1, up to 1.4 when reinforced */, down /* s left */, focus /* -1 or side */, pips: { shield, engine, weapon } }
  // weapons[].eta, contacts[].eta: seconds until an own missile or torpedo arrives, otherwise null
  contacts: [{ id, kind: 'capital' | 'fighter' | 'missile' | 'torpedo', side: 0 | 1, name, dist, x, y, onScreen, targeted, rel: [x, y, z] /* m, in the player's ship frame */ }],
  reticle: { x, y, blocked, inRange, spread },
  fleet: { friends, friendsMax, foes, foesMax, kills },
  walk: null | { room, deck, pressure, oxygen /* 0..1 */, prompt },
}
```
Side 0 is the player's side.

Controls the UI has to explain: mouse aim, left click fire, right click zoom, wheel distance, W/S thrust, A/D yaw, R/F pitch, Q/E roll, Shift boost, X flight assist,
arrow keys energy (left shields, up engines, right weapons, down even), 5 to 8 reinforce one shield side, 1 to 4 weapon groups, T target under the reticle, G missiles, H torpedoes, J launch fighters, K wing order, V fly a fighter, B walk through the ship, Tab damage control, C camera, Esc pause.

## Audio (`src/audio.js`)
```js
export class AudioSystem {
  constructor(); unlock() /* on the first user gesture */; setVolume(0..1); setPaused(bool); setListener(pos, quat, inside /* bool: walking inside the ship */)
  play(name, { pos, gain, pitch, own /* bool: happened on the player's ship */ })
  setLoop(name, level /* 0..1 */)     // 'engine' | 'reactor' | 'vent' | 'fire' | 'alarm' | 'wind' | 'music' | 'music_tension'
  update(dt)
}
// one-shots: pdc, cannon, heavy, rail, missile, torpedo, launch, impact_small, impact_big, shield, shield_down, explosion, explosion_big, internal, hull_break, groan, door, decompress, step, ui_click, ui_hover, lock, warn, klaxon, kill, reactor_alarm
```
