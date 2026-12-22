# Missions and campaign

## Files
- `src/battle.js`: `MODES`, `MODE_ORDER`, `STATION_CHOICE`, `planBattle(o, env, r)`, `briefOf(o)` (title, text for the loading screen; the last line is `MAPS[id].effect`).
- `src/missions/engine.js`: class `Mission`. Runs in Node, pushes itself into `world.systems`. Objective and trigger syntax is in the header comment.
- `src/missions/modes.js`: the scripts `defend`, `assault`, `convoy`, `survival`, and for the campaign `patrol`, `search`, `evacuate`. `SCRIPTS[id](o, env, r, x)`, x overrides power, friends, def.
- `src/missions/forces.js`: `WORTH` per class, `compose(budget, r, ...)`, `manned(id, want)` (mods that bring a station to a wanted strength), radio texts for ship lists.
- `src/missions/captains.js`: convoy, raider and escort captains on top of `Captain`.
- `src/missions/story.js`: the nine missions of the campaign, flags, endings. `src/campaign.js`: state, yard, settling a battle, storage.
- `src/features/missions.js`, `src/ui/missions.js`: objective block, radio line, marks. `src/ui/campaign.js`: star chart, briefing, yard, defeat, epilogue.

## Interfaces
- `game.mission` is the running Mission or null. `mission.result` is null or `{ won, text }`; `rules.check` hands it out.
- `mission.arrive({ ids, side, at, toward, tag, order, eta })` announces ships and lets them jump in, one per step at most. Everything that may arrive must be in `plan.reserve`, so that it is built while loading.
- At `mission.end()` the books are closed (`mission.books`, `mission.prizes`). Later waves, radio lines, events and losses change nothing; the campaign is settled from the books. The block and the marks are hidden while `game.free`.
- On small windows the radio speaks from under the compass (`.hb-talk`), so the boarding panel keeps the right side; jumps and the next wave are announced in the heading of the block.
- Features may have `end(stats)`; `stats.mission = { title, text, objectives, next? }` fills the end screen, `next = { text, run }` replaces "Noch einmal".
- `ui.on.campaign` opens the campaign, `ui.panels` holds full screens of features, `ui.brief` is what the loading screen shows.
- A new mode needs a line in `MODES` and `MODE_ORDER` and a branch in `planBattle`. The row "Auftrag" has room for a sixth entry at all three sizes.
- Zones: `safe(env, p)` lifts a point out of the air and away from the black hole, `openWay(env, from, dir, len)` turns a course clear of it. Arrivals, convoy and evacuation goals use them.

## Balance
Forces are a share of the worth of the own side times `PUSH[difficulty]`. A station to be stormed is weaker when the attacker has only light guns.
Measured with AI captains on all ships, cruiser, squadron, orbit, wins of 6 battles (small samples): defend 5 on normal and 4 on hard, assault 4 and 1, convoy 4 and 2. Survival ends after 4 to 5 cleared waves, 8 to 11 minutes.
Assault with a corvette or destroyer on normal 3 of 4, defend with a battleship in a fleet 2 of 4. The AI needs 1:30 to 3 minutes for a won assault, so that mode is short of the 5 minutes that were asked for.
Campaign with AI: easy and normal reach the end with 0 to 2 lost battles, hard with 3 to 6 (three runs each, easy two). Every repeat makes the enemy 7 % weaker, down to 70 %, and patches the ships up by 10 % hull and 15 % crew. The rear guard starts from the home yard with whole ships.
Without that a flagship at 64 % hull entered it after a lost attack on the gate and lost 14 times in a row, and the last mission cannot be skipped.
AI fleets need 1 to 9 minutes for a campaign mission. No human has played any of this yet.

## Test
`node tools/mission-test.mjs` (about 6 s; `-v` prints timing): rules of every mode with success and failure, nothing moves after the result, campaign with both endings, storage, yard, and 30 to 55 s of real battle per mode with the forces of the map and a check for NaN.
`--play mode:ship,ship:size:difficulties n` and `--campaign difficulty n` play whole battles with AI captains and print the result. They are for balance and not part of the test.

## Storage
`hullbreach.campaign` (state) and `hullbreach.survival` (best result), both read and written in try/catch.
