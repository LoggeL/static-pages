/** Does every key still reach the ship? Presses them one after another in a running battle of the real game, headless and muted. `node tools/keys.mjs` */
import { capture } from './shot.mjs';
const press = (code) => `dispatchEvent(new KeyboardEvent('keydown', { code: '${code}', key: 'x' })); dispatchEvent(new KeyboardEvent('keyup', { code: '${code}', key: 'x' })); await new Promise((r) => setTimeout(r, 420));`;
const CASES = [
  ['KeyC', 'game.camMode', 'camera'], ['KeyC', 'game.camMode', 'camera again'], ['KeyT', 'game.player.target ? 1 : 0', 'target'], ['KeyG', 'game.world.missiles.length', 'missiles'],
  ['KeyV', 'game.mode', 'fighter'], ['KeyV', 'game.mode', 'back from the fighter'], ['KeyB', 'game.mode', 'walk'], ['KeyB', 'game.mode', 'back on the bridge'], ['Tab', '!!game.ui.damageOpen', 'damage control'], ['Tab', '!!game.ui.damageOpen', 'damage control closed'],
  ['KeyM', 'game.overlay', 'map'], ['KeyM', 'game.overlay', 'map closed'], ['KeyI', 'game.overlay', 'command view'], ['KeyI', 'game.overlay', 'command view closed'], ['KeyC', 'game.camMode', 'camera after the command view'], ['KeyO', 'game.overlay', 'photo'], ['KeyO', 'game.overlay', 'photo closed'], ['KeyB', 'game.mode', 'walk after the command view'],
];
const steps = [{ wait: 'window.READY' }, { eval: `await game.start({ ship: 'cruiser', map: 'orbit', size: 'duel', difficulty: 'easy', now: true, seed: 5 }); for (const s of game.world.ships) s.shield.cap *= 90; window.OUT = [];` }, { wait: 'game.world.time > 2' }];
for (const [code, look, name, after] of CASES) { if (code === 'KeyT') steps.push({ eval: 'game.player.target = null' }); steps.push({ eval: `{ const a = String(${look}); ${press(code)} const b = String(${after || look}); OUT.push([${JSON.stringify(name)}, '${code}', a, b, a !== b]); }` }); }
const { errors, logs } = await capture('src/main.js', [...steps, { eval: `console.log('KEYS' + JSON.stringify(OUT))` }]);
const out = JSON.parse(logs.map(String).find((l) => l.includes('KEYS')).replace(/^[\s\S]*?KEYS/, ''));
for (const [name, code, a, b, ok] of out) if (!ok) { console.log(`FEHLER ${code} (${name}): ${a} -> ${b}`); process.exitCode = 1; }
console.log(`${out.filter((x) => x[4]).length} von ${out.length} Tasten wirken`); if (errors.length) { console.log(errors.slice(0, 3).join('\n').slice(0, 900)); process.exitCode = 1; }
