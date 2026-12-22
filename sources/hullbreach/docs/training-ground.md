# Training ground ("Übung")

Mode `training`. `planBattle` hands over to `planTraining(o, env, r)` in `src/missions/training.js`.
`rules.check` always returns null, so the battle never ends by itself; the pause menu leaves it ("Übung beenden").

## Parts

- `src/missions/training.js`: plan, targets, `Ground`, lessons. Runs in Node, needs only `spawnShip`, `removeShip`, `take` and `player` of the game.
- `src/features/training.js`: key **U**, forwards every simulation event to the ground, keeps finished lessons in `localStorage` (`hullbreach.training`).
- `src/ui/training.js`: the bar, the hint in the objective block, the instruction beside the plan of damage control (which hides the HUD).
- `tools/training-test.mjs`: all of it with a scripted player. `--show frigate rings [lesson]` prints one ship's lessons with times and every word of the instructor.

The plan carries an ordinary `Mission` without objectives. It gives arrivals, radio, marks and the 5 Hz tick; the running lesson step is its only objective.

## Ground

| call | what it does |
| --- | --- |
| `set(key, on)` | switches `ammo`, `safe`, `fire`, `nature`; "nature" takes `world.hazards` out of the world and puts it back |
| `renew({ classId, home, pose })` | a fresh ship takes over: same class is a repair, another class a change. It keeps place, speed, target and fighters; `home` puts it at the start |
| `resetTargets()` | all targets new, one hull per tick so that no frame pays for all of them |
| `call(classId, n, level)`, `dismiss()` | real enemies by jump, six at most; send them away |
| `begin(id)`, `leave()` | lessons |

Targets: Anton (destroyer, no shield, moored), Berta (cruiser, shields, moored), Cäsar (corvette on a lap), five drones. `Dummy` is their captain:
no target and no ammunition unless "Ziele schießen zurück" is on or a step asks for it (`hot`). Destroyed targets come back 12 s after the last one is gone.
The start looks for the direction with the fewest rocks between ship and targets, on every map.

`renew` and `resetTargets` also drop charges and torpedoes that were meant for the old hull. Invulnerable means: armour 1e7 plus a guard around `world.tear`; shields still work.

## Lessons

A lesson starts from the same state every time: fresh ship (at the start or `at: [target, metres]`), fresh targets, no enemies, endless ammunition, own hull protected.
A step is data:

```
{ id, text, why, hint, after, max,        // texts may be functions of the lesson L; hint comes after `after` seconds; max shows a counter
  when(ship), quiet, hot,                 // quiet: only the chosen guns fire; hot: tag of the target that shoots back
  enter(L), tick(L, dt), on: { event(L, data) }, done(L), leave(L) }
```

`done` looks at the simulation, never at keys. `L.s` is empty at the start of each step, `L.no(text)` tells why something failed, at most every 6 s.
A new step needs a hand in `HANDS` of the test, which plays every lesson and also checks that nothing moves on when nobody does anything.
If a target dies in the middle of a step, a new one arrives and the step goes on.

Rules the lessons rely on (keep the texts right when these change): shield side down 9 s and back with 12 %, missile 310 and torpedo 560 against a
shield, point defence against ships up to 1050 m (hence 1150 m in the torpedo lesson), decoys burn 3.6 s and work from 4 to 1.5 s, boarding range 1500 m, mines sense 160 m.
