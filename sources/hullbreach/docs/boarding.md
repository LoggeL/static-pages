# Boarding

Shuttles with marines take a ship instead of destroying it. `src/sim/boarding.js` is the fight, everything else shows it.

| File | What |
| --- | --- |
| `src/sim/boarding.js` | `Boarding` (in `world.systems`, reachable as `world.boarding`), `Pod` (shuttle), `Action` (fight aboard one ship), all numbers in `BOARD` |
| `src/features/boarding.js` | keys L and B, messages, alarm, damage control actions, docked shuttles, figures, carbine, ride along |
| `src/ui/boarding.js`, `src/ui/damage.js` | panel with deck plan, squads on plans (`SquadLayer`), crosshair on foot; Tab with bolt, vent, squad |
| `src/deckfight.js` | the fight as seen by somebody aboard: figures per squad, lines of sight, shots, health. No drawing, runs in Node |
| `src/ship/marine.js` | figure in parts (`aim`, `ready`, `rest`, `leg`) and the carbine |
| `src/walk.js` | walking, doors, ladders, airlocks |

## Interface
- `check(from, to)` gives `null` or `{ code, text }` (German reason). `launch(from, to, n = 0, { force })` gives the number of shuttles; `force` skips the check, not the shield.
- `land(ship, side, men, room, by)` puts a squad aboard without a shuttle, for missions and tests. `capture(ship, side, men, by)` changes sides at once.
- `on(ship)` is the running `Action`; `actions.get(ship)` also the finished one (`over`: `captured`, `repelled`, `lost`).
- `lock(ship, room, on)`, `order(ship, room)`, `marines(ship)`, `odds(men, ship)`; `auto = false` keeps captains from boarding.
- `ship.mods.marines` scales the marines of a ship, `ship.noncombat` makes the crew nearly harmless.
- Events: `board`, `boardClamp { ship, room, pod }`, `boardBreach`, `boardLost { pod }`, `boardRoom { ship, room, side }`, `captured { ship, from, to, by, own }`, `repelled { ship, side }`.
- After a capture `ship.side` is new and `ship.captured = { from, by, at }`; `ship.hull.side` keeps the paint.

## Rules
1. A standing shield side stops shuttles. They wait 1350 m away, out of reach of the point defence, up to 60 s for a side to fall and prefer the side whose point defence is silent.
2. Clamp, 3.5 s of cutting, a hole into the room behind, then the squad (8 to 12) is in.
3. Every room is fought for by whoever is in it. Marines first, then the crew, which gives up when it is hopeless.
4. The attackers win when they hold bridge and combat centre for 8 s, or half the crew's rooms with the bridge, or when hardly any crew is left.
5. Shut doors take intruders 6 s to cut, bolted ones 11 s. The player bolts at most 4 rooms. Marines wear suits: a room that lost its air hardly hurts them, an open vent kills after 2 s. Bolting and venting together works: 12 of 12 in 24 s.
6. Captains bolt command rooms, vent now and then, and board a ship with an open side when the odds are good.
7. Ships do not shell a ship that has their own marines aboard (`hush`, through `ship.release`), and spare one that is nearly done while own shuttles fly to it.
8. A garrison shrinks with its ship: `fit(ship)` counts lost crew, airless or lost quarters and armouries, and dead command rooms. `guard(ship)` is what a party would meet, `odds(men, ship)` the chance; below .2 the panel says "Besatzung zu stark, erst Räume zerstören".
9. A raid on the player is decided once per battle (`fate`, on normal in about 60 % of them) and starts when one of his shield sides is open, with at most 36 marines. The next one comes three minutes later at the earliest.

## Airlocks
`airlock(door)` is true for every door or hatch with an intact hangar on exactly one side. The bulkhead stays shut for the air (`closed` is not touched). Squads need 1.5 s instead of cutting, a person on foot waits 1.35 s until the door opens, it closes behind them. A bolted airlock has to be cut and then leaks. In the hangar everybody wears a suit: no losses, no loss of oxygen. A closed airlock stops shots.

## On foot
B leads aboard the ship where the own party fights, else into the shuttle under way, else to a captured ship in the crosshair, else through the own ship. `DeckFight` plays the rooms up to three doors away with at most 44 figures. The numbers of the squads stay the truth: figures fall when a squad loses men, only what the player hits is taken from the squads (`Action.shoot`, `Action.crewLoss`). At health 0 the player is back on the bridge.
The lamps of rooms exist only in the hull shader, so figures get the light of their room as instance state.

## Measured
- Cost per step 0.004 ms on average on cruisers, 0.02 ms on `bastion`; 43 figures 0.01 to 0.02 ms per frame of logic and 0.03 ms to draw.
- Men landed against captures, 5 runs each: cruiser with full crew 18: 0, 24: 4, 36: 5; at 70 % crew 18: 4; destroyer 8: 0, 18: 3; battleship 36: 0. A fight takes 45 to 100 s.
- `bastion` (60 marines, 860 crew): 55 men at once fail against a whole one. With about half the crew gone 27 defenders are left, 36 men win 2 of 3 times, 44 always. Six simulated station assaults, all ships sending parties once 25 to 40 % of the crew were gone: 4 captured, 1 undecided, 1 destroyed meanwhile.
- Raids on normal, 12 simulated battles: shuttles started in 6, men came aboard in 4, one player ship was taken (nobody bolts or vents there).

## Tests
`node tools/boarding-test.mjs`: shield, capture, defence, venting and bolts, point defence, on foot, carrier with an open hangar. `node tools/walk-test.mjs`: all ways, and two airlocks with an airless hangar between them.
