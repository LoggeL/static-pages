# Arsenal: lance, decoys, mines

Files: `src/sim/beam.js` (mixed into ships by `gunnery.js`), `src/sim/gadgets.js` (`world.gadgets`), `src/features/gadgets.js` (keys, drawing, messages, HUD rows), `src/render/fx/beam.js` (`BeamLight`, one draw call for beams, guide beams, muzzle and flare glow, 256 instances), `src/ui/gadgets.js` (`LanceView`, brackets and note line). Stage for captures: `dev/arsenal.js`. Test and tables: `tools/arsenal-test.mjs [--tactics]`. `tools/duel.mjs` plays with decoys and mines, `--bare` without.

## Strahlenlanze (`WEAPONS.beam`, turret type `beam`, first in `GROUP_ORDER`)

Charges 1.5 s behind a faint guide beam, burns 2.5 s, reloads 26 s, reaches 3.5 km at once. More weapon energy shortens charge and reload.

- **The rule in one sentence:** the current comes out of the own shield side that faces the target (measured: a full bow of 1.0 falls to 0.79 with one shot).
- A standing shield swallows the beam completely and loses 700 charge per second. On an open side the beam melts `power` hardness per second (hard plates cost more). Scorched structural cells the beam has passed through let go (`sever`), so a finished line really parts the hull: up to the cruiser in one or two shots, carrier and battleship sometimes hold.
- Mount: `{ t: 'beam', side: 'top', arc: 9 }`, arc is the half angle in degrees around the rest direction for yaw and pitch; without `arc` it turns all round. Below 0.8 rad a mount counts as spinal.
- The beam starts at the elevation axis of the model (`axisWorld`, from `buildTurret('beam').pivot`), so it meets the crosshair exactly.
- Turret state: `phase` 0 idle, 1 charging, 2 burning; `charge`, `left`, `from`, `to`, `dir`, `hit` (0 nothing, 1 hull, 2 shield, 3 rock), `struck`, `inArc`, `done { hull, shield, cells, ship }`. `world.beams` lists turrets that charge or burn.
- Captains fire at open sides and at sides that break early in the burn; after a wait of 5 s and more also at fresher ones. A spinal lance sets `ship.wantNose = target` while it works and whenever the target is more than 900 m away, otherwise null; `ai.js` points the bow at it.
- Lancer (AI) against a cruiser, 80 duels each, both as side 0 and side 1: 44 % won from 3800 m, 35 % from 1300 m (shield 3900). With the bow on the target only beyond 1500 m and a shield of 3500 it was 13 of 48 and 6 of 48. Older figures, not measured again: destroyer 16 of 16, battleship 0 of 16.
- It burns missiles, mines and fighters in its line; asteroids stop it. A captain does not fire with a friend in the line.

## Täuschkörper (key N, `DECOY` in gadgets.js)

6 to 8 flares, 20 s pause, charges from `spec.decoys` in `ship.ammo.decoy`, so stations restock them. Every missile looks once per salvo, when it is less than 4 s away. The chance depends on brightness, on the time left (fades below 1.5 s) and on geometry: flares fly sideways and aft, so they lie in front of the ship for a missile from the stern and behind it for one from the bow.

Share that does not hit (no point defence, open shield; without decoys 0 to 7 % miss):

| thrown at | 8 s | 6 s | 5 s | 4 s | 3 s | 2 s | 1 s | 0.5 s |
|---|---|---|---|---|---|---|---|---|
| missiles from the stern | 7 % | 33 % | 56 % | 65 % | 65 % | 65 % | 47 % | 31 % |
| missiles from the side | 4 % | 29 % | 51 % | 61 % | 61 % | 60 % | 40 % | 28 % |
| missiles from the bow | 7 % | 14 % | 21 % | 31 % | 33 % | 33 % | 22 % | 13 % |
| torpedoes from the stern | 4 % | 21 % | 38 % | 38 % | 38 % | 38 % | 4 % | 4 % |

The warning line and the HUD row call for N while `ship.inbound > 0` (1.7 to 4.3 s). A deceived missile ends with one `strike { decoy: true }` or runs out. While the player flies a fighter or walks (`ship.unattended`) the ship defends itself.

## Minen (key P, `MINE`)

A string of four over the stern, one every 0.5 s, armed after 3 s, 12 s pause, charges from `spec.mines` in `ship.ammo.mine`. A mine senses enemy ships 160 m from their hull box, then becomes a missile of kind `mine` in `world.missiles`: shields, hull, point defence and reports work as usual. Point defence sees a lying mine from 260 m. Enemy mines show on the HUD from 600 m.

24 mines ahead of a pursuer whose guns are idle but whose point defence works: frigate 12 at the shield, 5 in the hull, 7 shot; destroyer 13, 8, 3; cruiser 17, 1, 6; battleship 3, 0, 21.

Missions: `world.gadgets.lay({ side, pos, vel, armed, owner })`; at most 96 lie at a time, the oldest goes first.

## Surroundings (`world.hazards`, every call guarded)

- `lockRange(from, target)`: factor on the range of automatic guns and the captain's lance (`ship.sight`, every 0.25 s) and of seekers (`Gadgets.seek`, every 0.2 s). A missile without lock (`m.lost`) flies to where it expects the target, then straight on, and takes it up again when it is near enough: whoever changes course in the gas gets away. Aiming by hand and point defence stay free.
- `pull(pos, out, SHELL)`: acceleration of a shell in m/s². `ship.leadOn(target, weapon, out)` aims ahead and above the bend, less what the target falls itself (`ship.fall`, measured); the lead marker of the player uses it too.

## Events

`beamCharge { owner, t, target }`, `beamEnd` also has `burnt`, `decoyed` also has `ship`, `decoyEnd { owner, looks, fooled }`, `mineSprung { mine, ship }`, `mine` also has `first`, `mineBlast` also has `shot`, `lockLost { m, ship }`.

50 decoys, 60 mines and a beam cost 0.01 ms per step in `Gadgets.step` and 0.04 ms per frame to draw.

Close range (added by the lead): `WEAPONS.beam.near = [600, 1700, .3]`: below 600 m the lance works with 30 % of its force, from 1700 m on with all of it, rising evenly. One shot into an open cruiser broadside removes about 330 cells at 2.5 km, 43 at 1 km and 30 at 450 m. AI duels started at 1300 m do not show this, because both captains fly out to their preferred range first.

# Balance of whole battles

Measured with `tools/survive.mjs` (`--n --limit --jobs --difficulty --map --how led,idle --seed --why`, or `mirror:a,b` for the same ships on both sides). "Led" means a captain has the player's ship; no human has played these figures.

## Who fights whom (`src/battle.js`)

- Both sides bring about the same `WORTH` (`src/missions/forces.js`), never more than 17 % apart on normal; `tools/arsenal-test.mjs` checks it. A fleet is battleship, carrier, cruiser, destroyer, two corvettes on either side. The player's ship replaces the one nearest in worth (`without`), the enemy swaps equal ships now and then (`SWAPS`).
- Difficulty is the skill of the enemy captains (.3, .58, .85, own crews .6) and one corvette: fleets on easy have one less, on normal in every second battle; squadrons and fleets on hard have one more in every second battle. In every second squadron battle on normal a frigate stands in for one of the enemy's corvettes.
- `flagship(o)`: the player's ship has stronger shields, +60 % on easy, +40 % on normal, +20 % on hard, corvette, frigate and destroyer 1.6 times as much of that. Battles and free missions, not the campaign (it has its own upgrades) and not the training ground.

## How captains fight (`src/sim/ai.js`)

- When the ships already shooting at a target are worth more than `worth(target) * (.6 + .7 * skill)`, others look for another one. Before, the whole enemy fleet took the same ship and the player's was gone in 24 to 98 s.
- An open or weak side turns away: the other flank when it has clearly more left, a flank instead of an open bow within 5.5 km. Nobody shows the stern for that any more. The deck levels itself.
- No torpedo run with a weak bow. A ship that is broadside on and would have to dodge into its own line stops instead.
- `Fleet.press` rises when nothing has been lost for 75 s, and in any case 200 s after the last enemy arrived, so that battles come to an end.

## What ends a ship (`src/sim/ship.js`)

- Bridge **and** CIC gone: event `headless { ship }`, klaxon and message, emergency helm. The ship fights on and is only lost once 8 s have passed and the hull shown is below 35 % (`HEADLESS`). Stations go by the CIC, unarmed ships by the bridge, as before.
- No power: event `dark { ship, t: 16 }` after 6 s, lost after 22 s as before.
- Engines no longer add speed beyond the top speed. Ships in a constant turn used to spiral up to three times their top speed (a corvette 720 m/s) and ended kilometres apart, which left battles open.
- Shells last: at least 240 cannon rounds, 48 rail slugs and 180 heavy shells per turret. Battleships used to be empty after four minutes.

## Ranging in (`src/sim/gunnery.js`)

Automatic guns start on a new target with up to 0.03 rad of extra scatter (`WILD`), which fades within 6 s close by and 24 s from 3 km. Point defence and the group the player aims by hand are exact at once. Whoever changes target all the time hits less.

## Figures

Thalassa, led, 420 s at most, win rate / median battle length / median life of the player's ship (shortest). Before: main at 70d020a, 12 battles each. After: 20 to 44 battles each on normal and hard, 12 on easy.

| | normal before | normal after | hard before | hard after | easy before | easy after |
|---|---|---|---|---|---|---|
| squadron corvette | 58 % / 77 s / >420 (33) | 44 % / 76 s / 133 (42) | 17 % / 51 s / 45 (30) | 40 % / 67 s / 91 (28) | 100 % / 30 s | 100 % / 55 s |
| squadron destroyer | 42 % / 71 s / 27 (16) | 78 % / 83 s / >420 (21) | 8 % / 57 s / 23 (16) | 43 % / 73 s / 83 (38) | 100 % / 68 s | 92 % / 96 s |
| squadron cruiser | 50 % / 81 s / 56 (21) | 69 % / 88 s / >420 (24) | 17 % / 83 s / 56 (21) | 42 % / 95 s / 140 (33) | 100 % / 59 s | 92 % / 80 s |
| squadron carrier | 42 % / 232 s / >420 (79) | 47 % / 191 s / >420 (128) | 0 % / 183 s / 163 (48) | 30 % / 225 s / 246 (70) | 75 % / 211 s | 83 % / 141 s |
| squadron battleship | 50 % / 198 s / >420 (92) | 81 % / 175 s / >420 (101) | 42 % / 139 s / 165 (91) | 45 % / 178 s / >420 (70) | 100 % / 124 s | 100 % / 143 s |
| fleet corvette | 8 % / 102 s / 98 (54) | 50 % / 262 s / >420 (69) | 0 % / 87 s / 76 (58) | 35 % / 216 s / 331 (66) | 17 % / 178 s | 83 % / 199 s |
| fleet destroyer | 0 % / 118 s / 91 (30) | 38 % / 291 s / 217 (55) | 8 % / 96 s / 70 (29) | 18 % / 194 s / 114 (31) | 33 % / 207 s | 100 % / 207 s |
| fleet cruiser | 0 % / 135 s / 24 (19) | 58 % / 262 s / 199 (61) | 8 % / 111 s / 23 (16) | 25 % / 226 s / 93 (53) | 67 % / 154 s | 92 % / 159 s |
| fleet carrier | 0 % / 81 s / 52 (21) | 54 % / 227 s / >420 (127) | 0 % / 81 s / 42 (22) | 30 % / 258 s / 281 (118) | 0 % / 144 s | 92 % / 181 s |
| fleet battleship | 25 % / 155 s / 60 (32) | 50 % / 272 s / >420 (114) | 17 % / 182 s / 54 (28) | 18 % / 213 s / 168 (67) | 92 % / 145 s | 100 % / 160 s |

- Rings and nebula, normal, 16 each: cruiser squadron 75 and 75 %, cruiser fleet 69 and 50 %, battleship fleet 63 and 75 %.
- Mirrored, 48 battles each (side 0 : side 1 : open after 480 s): cruiser 27:21:0, destroyer 23:25:0, cruiser with destroyer and corvette 23:25:0, a whole fleet 21:19:8. Before, 40 each: 2:38, 14:26, 25:14, 16:20.
- Idle on normal, 10 each: shortest 33 s, median 47 s (corvette in a squadron) to 202 s (carrier in a fleet).
- Missions on normal, squadron led by cruiser and destroyer, before and after: defend 18 and 15 of 20, assault 10 and 15 of 20, convoy 8 and 7 of 16, last stand 9:56 and 9:36 on average (it always ends; the second figure without the flagship's shield). Campaign: the six missions after the convoy to Koros 60 of 66 and 60 of 60; the first one 37 of 57 and 40 of 51, the convoy 25 of 39 and 19 of 40, so its raiders are 10 % weaker now (`story.js`): 22 of 40.
- Still short of the aim: in squadrons of small ships 3 to 9 % of the player's ships are lost before 45 s on normal, up to 20 % on hard, and those battles last 75 to 95 s. A fleet led by a destroyer wins less than the others.
