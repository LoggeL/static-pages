/** Starts real battles through the game itself, headless and muted, and reports page errors. `node tools/smoke.mjs [out.png] ['{"map":"rings"}']` */
import { capture } from './shot.mjs';
const [out = 'shots/smoke.png', opt = '{}'] = process.argv.slice(2), o = { ship: 'cruiser', map: 'orbit', size: 'squadron', difficulty: 'normal', now: true, seed: 5, ...JSON.parse(opt) };
const { errors, logs } = await capture('src/main.js', [{ wait: 'window.READY' }, { sleep: 400 }, { shot: out.replace('.png', '-menu.png') }, { eval: `await game.start(${JSON.stringify(o)})` }, { wait: 'game.world && game.world.time > 6' }, { shot: out }, { log: '({ t: game.world.time, ships: game.world.ships.length, fps: Math.round(game.fps), state: game.state })' }]);
if (logs.length) console.log(logs.slice(-8).join('\n')); if (errors.length) { console.error(errors.slice(0, 6).join('\n').slice(0, 3000)); process.exitCode = 1; }
