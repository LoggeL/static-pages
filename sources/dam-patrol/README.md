# Dam Patrol

[Play on Static Pages](https://loggel.github.io/static-pages/dam-patrol/)

Keep floodwater away from the timber dam on the right. Every unit of water that gets through costs one dam point. Finish ten waves with the dam standing to win. You can continue in endless mode.

## Play

Open Dam-Patrol.html in a modern desktop browser. It contains the game, artwork, fonts and sounds. It runs offline. Progress is saved in browser storage when available. Reloading during a wave returns to the last building phase. From the pause menu, Restart clears that run.

Drag a tower to a + pad, or click the tower and the pad in either order. Clicking a built tower opens its upgrades and sale price. Click the wave counter for a forecast. An easy first placement is a pump at the top of the central island and a grove at the bottom.

| Control | Action |
| --- | --- |
| 1, 2, 3, 4 | Select the pump, frost tower, boiler or grove |
| Click the fork or press W | Cycle between split flow, upper fork and lower fork |
| Click the water | Slap a surge upstream |
| Q, then click | Aim a tail slap |
| E, then click or drag | Create a whirlpool. Drag the spiral to steer it |
| Space | Start the next wave, pause or resume |
| P, F, M | Pause, change speed or toggle audio |
| Escape | Cancel a selection, close a panel or pause |
| H | Show the guide |

The gate only directs water that reaches the fork after you turn it. Rain enters both branches. A frost tower slows the water in its reach. A boiler does more work on deep or chilled water. A grove has limited storage, releases filled storage gradually and earns coins as it absorbs water. A pump works continuously and prioritizes the water closest to the dam.

## Build and test

Use Node.js 22 or newer and npm in the source directory.

```sh
npm ci
npm test
npm run build
```

Open dist/Dam-Patrol.html. No network connection is needed to play. The build bundles the JavaScript with esbuild and embeds both PNGs and the Latin subsets of Lilita One and Nunito. The font licenses are in the HTML. The artwork and original prompts are in art/.

For Static Pages, copy `dist/Dam-Patrol.html` to `../../public/dam-patrol/index.html` and run `npm run build` at the repository root. GitHub Pages serves the committed `docs/` directory.

## Simulation

src/river.mjs divides the four stretches of river into finite volumes. The simulation runs at 60 steps per simulated second. Local water level, friction, slope, frost and impulses affect transport speed. The flow leaving a cell enters the next one, splits at the gate or counts against the dam. Towers and whirlpools remove water. A final residual film below 0.035 units is counted as drained. test.mjs checks the balance of inflow, removal, leaks and remaining water after each step.

This is a game model of flow along fixed channels. It does not simulate flooding over the banks. src/paint.mjs draws the surface and effects using the simulated volume and velocity. src/app.mjs handles input, controls, wave transitions and checkpoints. src/sound.mjs synthesizes the sound effects using Web Audio.
