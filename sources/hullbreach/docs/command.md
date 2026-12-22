# Captains, tactical map, command view, photo mode, markers

## Captains (`src/sim/ai.js`)
- `Captain` steers every capital ship that the player does not hold. `fleetOf(world, side)` is what the captains of a side know together, refreshed once a second: line, escorts, axis to the enemy, cruise speed, common target `focus`, volley.
- Roles by `roleOf(ship)`: `line` flies abreast in the order the ships already have, `escort` (shorter than 125 m) covers one of the two most valuable ships and shoots down missiles, `carrier` stays 900 m behind, `cargo` runs.
- Common target: near, hurt, shield open. Small ships count for less (`spec.priority`) and fewer guns join on them, the player is spared a little (less by poor captains). Before that rule all three enemies of a squadron battle shot at the corvette from the second second on; it died within a minute in 16 of 16 runs, now 3 to 7 of 16 and never first.
- Two sides down or hull below 40 %: back behind the line or to a yard (`pullBack`), light ships already with one side down and two enemies on them. Back in the line when the shields stand.
- Nobody storms ahead of the player's ship (`wait`), unless nothing has been lost for 75 s: `Fleet.press` then brings everybody closer, so that no battle stands still.
- Skill changes reaction and discipline, never what a ship can do. Forces of nature: `world.hazards.guide(captain)` before the way around hulls and rocks, `side(ship)` for the shield.
- Orders: `give(type, target, pos)`, `queue(type, target, pos)` (behind the present one, five deep, in `orders`). Types `free attack guard move hold retreat dock board`. `board` goes alongside, breaks the shield side and sends marines, spares the hull. Events `orderDone { ship, order, why: arrived | target | lost | empty, more }` and `pullBack { ship }`.
- `pilot(dt)` is the autopilot of the player's ship: course and thrust only.
- Missions extend the class; `navigate pick think give avoid cover order` keep their names.
- 0.02 ms per step for 14 ships. Equal squadrons 21 to 19 in 40 battles, about 100 s each.

## Orders by the player (`src/features/command.js`, `game.command`)
Selection (`sel`), numbers 1 to 9 for the whole battle, `command(type, target, pos, add)`, `arm('guard' | 'board')`, `takeOver(ship)`, `manual()`, `setSpeed(0 | .25 | 1)`, `swap('map' | 'rts')`. Map and command view share all of it, the parts of their interface are in `src/ui/fleet.js` (`OrderBar`, `shieldIcon`, `Plot`). An order to the flagship is an autopilot course, W A S D R F Q E end it.

## Tactical map, key M (`src/ui/command.js`, `src/ui/zones.js`)
Rotatable plot on a canvas with the real outlines of the hulls, shield arcs, trails, courses, weapon ranges, stems for height, zones of the forces of nature. The scene behind it is not drawn (`game.covered`). Opens in slow motion. 0.07 ms per frame.

## Command view, key I (`src/features/rts.js`, `src/ui/rts.js`)
- Free camera over the real picture. `camera()` places it in front of everything else and keeps it 14 m off hulls and rocks; on closing it lets the game place its own camera and blends for .6 s.
- Opens on the whole own fleet and up to five of the nearest enemies, all of it between the header and the cards (`over`, `fit`), and rides along until somebody moves the camera.
- Left: choose, frame, double click for all of a class. Right: order by what lies there, dragging turns. Shift: afterwards; with the right button held the pointer sets the height. On a yard Shift means dock.
- `player.player` is false while the view is open: the captain does everything. `helm()` gives it back with the energy as it was; with an order of its own the ship stays on autopilot.
- Rings and lines are in the scene (`src/render/strokes.js`: `game.strokes`, two instanced meshes, visible and hidden part, at most four draw calls), bars and names on a canvas. The shadow map follows `rts.gaze`.
- Forces of nature as dashed outlines (`Outlines` in `src/ui/zones.js`), amber where it happens now; `danger(world, point, ships)` names a place where an order would end badly, the pointer shows it in red.
- Cost against normal flight (fleet battle, 1600x900, 7.4 to 8.3 ms per frame): 8.1 ms from 1 km, 7.0 from 4 km, 8.4 from 10 km; 0.1 ms of it is the view itself.

## Photo mode, key O (`src/features/photo.js`, `src/ui/photo.js`)
`timeScale` 0, own camera, lens, roll, exposure, formats, PNG straight after rendering in the same task. Everything returns as it was.

## Markers (`src/ui/markers.js`)
Own round, enemy pointed, second outline for stations, bar for freighters, former shape inside captured ships, amber brackets for places. Labels take free places in order of importance and keep off the panels, also off the log. 0.12 ms with 60 contacts.

## Test
`tools/command-test.mjs`, 6 to 8 s: orders, queue, fleets without collisions, retreat and return, cost, the smallest ship is not hunted by all, framing on opening, picking, right clicks, the helm, taking over, deadly places.
