# Ships: classes, models, deck plan

Files: `src/ship/classes.js`, `src/ship/turrets.js`, `src/ship/craft.js`, `src/ui/deckplan.js`, `dev/models.js`, `tools/classes-test.mjs`.

## New classes
| | Sperber `frigate` | Gungnir `lancer` | Albatros `freighter` |
| --- | --- | --- | --- |
| Length, mass | 88 m, 11 kt | 196 m, 49 kt | 165 m, 16 kt |
| Rooms, triangles outside + inside | 31, 25k + 82k | 144, 82k + 370k | 57, 106k + 198k |
| Armour, shield | 58, 900 | 104, 3500 | 26, 700 |
| Guns | 2 rail, 1 cannon, 14 pdc | lance, 2 rail, 3 cannon, 10 pdc | 2 pdc |
| Missiles, torpedoes, decoys, mines | 14, 4, 6, 5 | 36, 4, 4, 0 | 0, 0, 3, 0 |

- Fields every class needs: see the header of `classes.js`. New: `decoys`, `mines`, `marines`, `arc` on a turret (degrees to each side of the bow), `mat: [main, second]` and `armor` (factor) on a volume.
- The lance stands on a low foredeck between two armoured bow prongs; its barrel looks over the bow. Its housing with eight rings runs along the back, the capacitor rooms lie below.
  The CIC is deep in the hull and the magazine far aft on purpose: in the first version one railgun hit from ahead cooked off the magazine and took the whole bow with it.
- Freighter: every container is a volume of its own that fills lattice cells exactly (`snug()`) and touches the ship at one cell, the end of a cross tunnel. Shoot that cell and the container is gone.
  A wall that reaches 12 cm into a neighbouring cell makes that cell structure and ties both together; `classes-test` counts the cells that hold a container.
- `ORDER` is the menu, `freighter` is not in it. A class in `ORDER` needs an entry in `PLANS` (`src/ui/tips.js`), the test checks that.

## Balance
Measured with decoys and mines, start at 3800 m, 24 duels each. The spread is about ten percentage points, so do not tune on fewer.
| Duel | Won by the first | Mean length |
| --- | --- | --- |
| frigate : corvette | 20 of 24 | 46 s |
| frigate : destroyer | 0 of 24 | 46 s |
| lancer : cruiser, captain keeps the bow on the target beyond 900 m | 14 of 24 | 137 s |
| lancer : cruiser, captain as he is | 1 of 24 | 70 s |
| lancer : cruiser, start at 1300 m | 4 of 24 | 84 s |
| cruiser : freighter, start at 2600 m | 12 of 12 | 20 s |

The lancer lives from its bow. As long as `beam.js` sets `wantNose` only when the shield side is already open, a captain turns away between burns and loses; a player who holds the bow does not.

## Models
`buildTurret('beam')` (drawn at size 1, built at 1.3: pivot 5.85 m, lens 24.4 m ahead; lens and slits glow with the throttle value), `buildCraft('shuttle')`, `buildMissile('mine' | 'decoy')`.
Lists: `TURRET_TYPES`, `CRAFT_TYPES`, `MISSILE_TYPES`. `dev/models.js` shows each one, `window.sheet([...])` several, `window.holes(name)` counts pixels that look through a model.

## Deck plan
- `analyse(plan)` holds everything that never changes and is cached per plan. State that changes belongs to the `DeckPlan`, since HUD and damage screen share the analysis.
- `update()` looks at the ship five times a second: one code per room, one checksum per deck. Only decks that changed are drawn again; the compact version draws both views.
- More than 28 cells across (stations): one deck large, the others as thumbnails to click. The large one is the deck of the room pointed at, a clicked one, the worst hit or the main deck.
  The compact version shows the part around the player when he walks, otherwise the whole deck.
- Cost for 89 x 20 x 89 cells with 4000 rooms, in Node with a dummy canvas: analysis and first drawing 6 to 10 ms, idle 0.02 ms, redraw 0.1 to 0.6 ms (before: 2.8 ms, and 0.14 ms idle in the HUD).
