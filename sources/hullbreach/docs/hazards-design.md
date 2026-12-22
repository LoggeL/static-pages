# The surroundings act on the battle

Wish of the player: "die Umgebungssachen sollen auch Effekte haben wie das Asteroidenfeld, der Event Horizon, ...". Every map gets an own force of nature that changes how one fights there.

Principles
- Physical and visible: what hurts can be seen, and what can be seen acts. Same rules for both sides, captains know them too.
- Foreseeable: events are announced 8 to 12 s ahead with direction and advice; permanent zones show on HUD and map before they hurt.
- Usable: every effect is also a weapon or a shelter for somebody who thinks. Never a random kill. On "easy" effects are a third weaker (`World.hazards.strength`).
- Cheap: at most 0.1 ms per step and 0.2 ms per frame, no allocation per step, no extra passes.

| Map | Force | What it does | How to use it |
| --- | --- | --- | --- |
| orbit | `air` upper atmosphere and gravity | below a level the ship brakes, its underside heats up and glows, shields drain, wrecks and pieces sink and burn up with trails | stay high; push damaged enemies down; escaping missiles burn |
| rings | `stream` ice and rock | dust pelts the shield side that faces the flight direction above about 80 m/s inside the ring plane; every few minutes a dense stream of boulders crosses the field; rocks that are hit by heavy guns, blasts or ships are really pushed and crush what they meet | slow down in the plane, fight above it, hide behind big rocks, shoot rocks at the enemy |
| nebula | `storm` charged gas | lock range of missiles and radar shrinks inside gas; discharges strike the ship with the highest shield charge nearby and knock out one shield side for some seconds; explosions light gas pockets | lower the shield in time or keep a rock nearer to the clouds; break contact in the gas |
| graveyard | `derelict` wrecks and lava | hulks still hold ammunition and reactors and blow up when shot (chain); glowing chunks of the broken planet burst in eruptions, heat harms ships close by | use hulks as mines, keep away from them |
| blackhole | `hole` gravity | everything falls: ships, wrecks, rocks, craft, missiles, shells curve; stronger towards the hole; near it tides tear at hull cells and the disc heats shields; beyond the point of no return no engine helps, what crosses the horizon is gone (redshift, stretched, no explosion) | keep speed and distance, shoot ahead of the bend, cripple engines of ships below you |
| comet | `jets` gas and ice | geysers of the nucleus and gusts in the tail push ships sideways, ice hail hits the side facing the head of the comet; dense streaks hide ships from locks | turn a strong shield side into the wind, use gusts to gain speed |
| binary | `flare` radiation | flares about every 90 s, announced; the wave drains the shield side facing the stars, then heats the hull, blinds locks for a few seconds, fighters outside suffer | go into the shadow of a rock, a station or a big ship, or turn the strongest side to the star |

## Split
- **welt**: `env.hazards = [{ type, ...numbers in world coordinates }]` per map (data in `src/render/env/placement.js` or a small data file that runs in Node), everything one sees of it, and `env.react(name, data)` for events. The sky must agree with the simulation:
  the black hole for example has a real place `pos` about 12 to 16 km away with `horizon` radius, so direction and apparent size change when a ship flies towards it. Sounds: `flare_warn`, `flare`, `lightning`, `pelt`, `gust`, `stream`, `deep` (groaning hull near the hole or in the air), `swallowed`.
  `maps.js`: field `effect`, one German sentence that says what the place does and what to do about it (menu, loading screen, briefing).
- **kern**: `src/sim/hazards.js`, `class Hazards { constructor(world, list) }` with `step(dt)`, registered in `world.systems` and as `world.hazards`. Gravity and drag enter bodies, craft, missiles, shots, rocks. `src/features/hazards.js` + `src/ui/hazards.js`: one calm line on the HUD
  (name, countdown, direction, advice; zone state such as "Schwerkraft 38 %, Rückkehr noch möglich"), warnings as messages, forwarding events to `env.react`. World queries for others: `pull(pos, out)`, `avoid(ship, out)` direction and urgency to steer away or into shelter, `lockRange(from, target)` factor 0..1, `zone(pos)`.
- **kommando**: captains use `avoid` in `steer` or before it, map and photo mode show zones (`world.hazards.list`: type, pos, radius or plane).
- **arsenal**: missiles, guided weapons and aiming use `lockRange` and `pull` (shells aimed at far targets allow for the bend).
- **auftraege**: menu and briefing show `MAPS[id].effect`; spawns, stations and jump points of missions lie outside deadly zones.

Events: `hazard` { type, phase: 'warn' | 'on' | 'off', t, pos, dir }, `lightning` { ship, from, to, side }, `pelt` { ship, side, k }, `swallowed` { ship | craft }, `derelict` { pos, r }.
