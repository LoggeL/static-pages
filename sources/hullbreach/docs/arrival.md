# Arrival out of hyperspace

`src/features/arrival.js` (feature, first in the list), `src/render/tunnel.js` (tunnel), `tools/arrival-test.mjs`.

## Sequence (seconds after "Gefecht beginnen")

| from | what | simulation |
| --- | --- | --- |
| 0 | Tunnel. The own fleet in close formation, camera from the side to behind the ship, one line with map and countdown | stands, `game.timeScale = 0` |
| 2.4 | The mouth opens at the vanishing point, the sky of the map shows through it | stands |
| 3.0 | Exit: flash, shock ring, shake. The own ship comes in with about 1500 m/s and is at its start position at 4.7 with its start speed. HUD from 3.1 | runs |
| 4.05 to 6 | Escorts, small ones first, each with its own jump and a short run in | runs |
| last escort + 0.95 | The camera has glided to its normal place, the ship is under command | runs |
| 5 to 6.9 | In every third plain battle (by seed) the enemy jumps in as well | runs |

Any key or click up to the moment of command ends the film: `Muster.finish()` puts everybody to the place where the full sequence would have put them.

## Who is away

`Muster` is the part that touches the simulation, and it runs in Node. Ships that are away have `ship.away = true` and are **not in `world.ships`, `world.bodies` and `world.captains`**, so no other code has to ask;
they return to their old rank in these lists. Only code that keeps ships in lists of its own has to look at `away` (lamps of the stations do). While somebody is away `game.ruleT` is held, so nobody wins against an empty field,
and with `{ foes: true }` the mission itself leaves `world.systems` until the enemy is there. Nobody fires during the film: `ship.release` and `holdFire`, the same truce as after a boarding.
A run in is shortened when a rock, a wreck or a station lies on it (`runway`).

## Options

- `plan.arrival = 'jump' | 'none' | { foes: true }`, default `'jump'`. Training jumps only the first time in a session.
- `o.now` skips it, `o.arrival = true` forces it, `o.foes = true | false` decides about the enemy instead of the seed.
- `prefers-reduced-motion`: no tunnel, no shake, everybody is there and the picture fades in within 0.8 s.

## Formation

`formation(cls, [cls], gap)` places the escorts right, left, above, then further out, and far enough ahead to be in the picture behind the own ship. Every battle uses it, with or without a jump, for all friends to whom the plan
gives no `pos`; before, they stood 430 m apart to the side and slightly behind, out of sight. The tunnel uses the same formation with `gap` .42.

## The way out

In free flight after a victory Enter lets the own fleet jump away: escorts one by one, the flagship last, at most about five seconds. Any key cuts it short. After it comes the menu, or `res.mission.next.run()` (the chart of the campaign).
`gone()` waits for the end of the frame, because the menu throws the world away. With reduced motion it goes to the menu at once.
`vantage()` looks for a place beside the ship and a little above, on the sunlit side, with no ship or rock in the line of sight. `dim()` turns engines and nozzles down while the spindle closes, also for ships that leave a mission, because plumes are drawn over it.

## Picture

- Tunnel: one mesh, one material, one draw call. A triangle at the far plane intersects the ray with nested cylinders (streaks in lanes, veils of gas, the pull in the middle); whatever gets finer than a pixel turns into its mean.
  220 ribbons in real space pass between the ships. The mouth is a hole in the alpha of the same shader, `env.farScene` is drawn only while it is open.
- Light: the sun is lent out (`env.sunDir`, colour, power), reflections come from a small environment map of the tunnel baked behind the loading screen, and three slots of the light pool run from bow to stern in step with bright patches on the wall.
  `restore()` gives everything back; `game.noSun` keeps the lens flare away meanwhile.
- `game.time` runs up to `world.time` during the tunnel, so plumes and lamps flicker while the simulation stands.
- `jump.arrive({ ride: ship })` keeps the effect on a ship that brakes; the pool holds twelve jumps instead of six.
- `warm()` also shows one tracer: the first shot of a battle used to compile its shader in the middle of the action.
- Tall windows: the camera starts further back and less to the side, so that the ship stays in the picture.
- `game.js` asks for `FIRST_VERTEX_CONVENTION`. Without it Metal rewrites the indices of every flat-shaded range at its first draw, 24 to 50 ms when a big escort drops out of the jump.
