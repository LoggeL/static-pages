# Stations

Four stations in the same lattice as the ships (cells of 4 x 3.2 x 4 m, 4 x 4 x 4 fine voxels each): rooms, doors, armour, turrets, fires and breaking apart need no special case.
`src/ship/stations.js` holds the data (`STATIONS`, `STATION_ORDER`, `STATION_ROOMS`), `classes.js` merges it. Look at one with `dev/station.js`: `load(id)`, `look(yaw, pitch, dist)`, `at(pos, target, fov)`, `cut(on, w, axis)`, `hit(pos, r, power)`, `dock(shipId, berth)`.

| id | Name | Size in m | Cells | Rooms | Guns |
| --- | --- | --- | --- | --- | --- |
| `bastion` | Ehrenfels | 212 x 67 x 212 | 7985 | 549 | 9 heavy, 7 rail, 14 cannon, 2 beam, 38 pdc, 64 missile cells, 12 fighters |
| `dock` | Helgoland | 140 x 84 x 317 | 7114 | 429 | 5 cannon, 17 pdc, 12 missile cells |
| `habitat` | Neu-Elbe | 282 x 70 x 282 | 8562 | 760 | 20 pdc |
| `refinery` | Kolm | 114 x 75 x 268 | 7332 | 285 | 2 cannon, 13 pdc |

## How a station is built
A class with `shapes` instead of `volumes` takes the station branch of `generate.js`; ships run through the old code and keep their rooms, doors and strength.
1. `src/ship/shapes.js` makes convex volumes: `sec: [...]` lofts a section along `axis` (or `dir`), `r: [[w, radius], ...]` with `sides` is a turned body, `R` with `sides` a closed ring. `turn: 4`, `phase`, `mirror: 'xz'`, `only` place copies.
2. Cells inside get rooms (`planRooms` in `src/ship/station-build.js`): `rooms` with a `box` in metres or `in: 'shape'`, then `corridors` along `path` or `ring` on every deck between `y[0]` and `y[1]`, then the rest is cut into rooms of `roomSize` with types from `must`, `zones`, `mix`.
   Cells without a way to the largest block never become rooms, so every room can be reached.
3. `shapePanels` lays plates on all faces and cuts them smaller where volumes meet. Per shape: `windows` 0..1, `bays`, `stripe: [rows]`, `dark`, `smooth`, `plate`, `armor` (factor), `glass: [rows]`, `sealed` (no rooms inside), `mouth` (open end, gate of the room with `gate: name`).
4. `parts` hang things on: `truss solar radiator dish mast pipes lamp rail containers port bar tube crane clamp strip gallery vessel flare` (class `Kit` in `src/ship/station-parts.js`). Cells they fill alone are `thin`: frame cells of little mass that break off and do not block guns.

A volume whose side lies 8 cm outside a cell boundary (x, z at 4k + 2 for odd `n`, y at 3.2k + 1.6) has rooms directly behind the armour and needs no extra frame cells; use that for long arms. `n[0] * n[1] * n[2]` stays below 65536 (16 bit cell ids).

## Extra fields
Data: `station`, `kind`, `text`, `priority`, `range`, `noncombat`, `service: { repair, rearm, radius }`, `docks: [{ pos, dir, length, mirror }]`; turrets, missile cells and parts take `turn`, `phase`, `mirror`, `only`; a turret takes `y`, the height its search for the hull starts at.
Built class: `docks` (copies resolved), `thin` (Uint8 per cell, null for ships), `flares: [{ pos, dir, r, cell }]` (empty for ships; `game.js` hangs a plume on each), `hangars[i].park: [{ pos, yaw }]` (places for parked craft).
Room types `tank` (Treibstofftank, hall with an inner vessel), `garden` (Gewächshaus), `shop` (Ladenzeile); furniture in `furnishStation`.

## Tests
`node tools/stations-test.mjs`: budget, one piece, all rooms reachable, airtight, fields of fire, a cruiser fits each berth, ships unchanged. The pins of the ships are keyed by their data: changed data skips the comparison, `node tools/stations-test.mjs pin` prints new ones.
`node tools/walk-test.mjs bastion dock habitat refinery` walks through them.
