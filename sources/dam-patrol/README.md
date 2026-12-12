# Dam Patrol

Stop the river before it reaches the beavers’ dam. Water hitting the dam costs one point per unit. Survive 12 waves in a region to win, then continue in endless mode.

Open `Dam-Patrol.html` in a recent browser. The game works offline.

## A first run

Place a pump on the top half of Willow Valley’s center island and a grove on its lower half. Click **Plan** next to the wave number to compare the damage from splitting the flow or diverting it up or down. Try scheduling two switches between the peaks. The simulation includes your defenses, unlocks, scheduled turns and repairs. It leaves out powers you haven’t used yet.

Start the wave. Tap moving water to knock it upstream or drag a whirlpool along a crest. Click **Tactics** to freeze time while you place towers, change priorities, aim powers or turn the gate. Click **Resume** to let water move again. Open **Plan** and select **Last wave** for a numbered map and a breakdown of drained volume, support time, earnings and idle towers.

## Unlocking regions and abilities

You start with two stars. Choose a water mill, a cistern or Cold snap under **Paths**. A first clear and a completed bonus goal each earn one star per campaign wave, map and difficulty. Each of the three research trees splits into two choices. Either choice opens the final skill, and you can return for the other. Permanent upgrades apply across campaigns. The perks offered after waves 3, 6 and 9 apply to that run.

| Map | Opens after | What to watch for |
| --- | --- | --- |
| Willow Valley | Available at the start | Balanced forks, then rain and side springs |
| Copper Gorge | 3 first clears | The lower fork is 2.4 times as long as the shortcut. Watch for springs on the long bend |
| Frostfall Pass | 7 first clears | The outlet is short. Cover both paths before they join |

**Maps** tracks the 12 bonus stars on each map. Select a cleared wave with an archived starting layout to try the goal again. Replay uses that wave’s original building budget and your current research. Only a previously unclaimed star carries back. **Expert** adds 15% water and 5% current speed. **Sandbox** lets you try any of the 36 waves with all paths and 5,000 coins, without saving over a campaign.

## Branches and mastery

Drag a card to a plus pad or click the pad and card in either order. Open a built tower to compare two paths. The dashed circle shows current reach. The gold ring previews the upgrade. Buy a branch at level 2, then master that branch at level 3. Selling returns 80% of your investment. Targeting can favor the water closest to the dam, the deepest pool or one fork.

| Tower | First path and mastery | Second path and mastery |
| --- | --- | --- |
| Pump | Surge motor rewards depth. Water hammer knocks surges back | Screened intake resists silt. Vacuum bank stores unused suction |
| Frost | Glacier concentrates chill. Ice dam holds a deep pool in place | Rime resists heat. Shatter turns a tail slap into water removal |
| Boiler | Flash jets fire fast. Chain flare can hit a second pool | Geyser boils chilled water. Steam field leaves a draining cloud |
| Grove | Orchard earns more coins. Nectar repairs the dam | Willow slows the river. Graft spreads roots into an ally’s reach |
| Mill | Flywheel holds power. Overdrive cuts ability cooldowns | Grid extends range. Relay passes power through neighbors |
| Cistern | Silo increases storage. Storm hatch catches water across the map | Aquifer drains into bedrock. A full tank opens a Sinkhole |

Pumps empty nearby cisterns. A mill draws power from moving water and boosts towers in range. Look for gold bolts on powered defenses. An orange triangle marks a weather penalty. After the first two pumps or groves, an extra tower adds half the normal throughput, shared evenly by that type. A screen protects a pump from silt. Rime protects frost from heat. Deep freeze weakens boilers.

## Controls

| Key | Action |
| --- | --- |
| 1 to 6 | Pump, frost, boiler, grove, mill or cistern |
| W | Cycle the gate between split, upper and lower |
| Q or click water | Aim a tail slap |
| E | Cast a whirlpool, then drag to steer |
| Space | Start the wave, freeze time or resume |
| G, U, R | Plan, Paths, Maps |
| P, F, M | Pause menu, change speed, toggle audio |
| H, Escape | Guide, cancel or close |

## Saving

The browser stores unlocks, wave archives and a separate checkpoint per map and difficulty on this device when local storage is available. Reloading mid-wave returns to the last building phase. Pending perk and victory screens also survive a reload. Restart resets only the current run. Sandbox and replay layouts are temporary. A downloaded copy uses separate storage from the hosted page.

On the first launch, a previous Willow Valley save on the same origin imports automatically. Towers that already had upgrades get their first branch at the same level. Historical clears count toward map unlocks and stars. Older saves have no archive for previously played waves beyond wave one.

## Build and test

Use Node.js 22 or newer and npm in this directory.

```sh
npm ci
npm test
npm run build
```

Open `dist/Dam-Patrol.html`. The build bundles the game with esbuild and embeds five WebP assets and the Latin subsets of Lilita One and Nunito. The HTML includes both font licenses. The original image generation prompts are in `art/`. The images were generated as PNGs and encoded as WebP for distribution. Sounds are synthesized with Web Audio.

## Simulation

`src/river.mjs` advances a finite volume model at 60 steps per simulated second. The flow leaving a cell enters the next one, splits at a gate or counts against the dam. Surface gradients, friction, cold and impulses change the flow. Rain and timed springs add volume directly to specific branches. Towers and whirlpools remove water. Residual film below 0.035 units is counted as drained. The model follows fixed channels and does not simulate flooding over the banks.

`src/engineering.mjs` owns the towers and their interactions. `src/weather.mjs` defines the storms. `src/unlocks.mjs` tracks permanent progression. The tests cover water conservation, schedules, forecasts, equipment, unlocks, checkpoint compatibility, all 36 campaign goals and endless mode.
