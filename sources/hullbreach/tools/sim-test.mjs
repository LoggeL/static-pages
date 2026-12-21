/** Headless battle: checks that ships fight, lose air, break up and that nothing turns into NaN. */
import * as THREE from 'three';
import { Captain } from '../src/sim/ai.js';
import { World } from '../src/sim/world.js';

const args = process.argv.slice(2);
const sides = (args[0] || 'cruiser,destroyer:battleship').split(':').map((s) => s.split(','));
const seconds = Number(args[1] || 180);
const log = {}, notes = []; const w = new World({ seed: Number(args[2] || 3), onEvent: (n, d) => { log[n] = (log[n] || 0) + 1; if (['death', 'reactor', 'cook', 'snap', 'split'].includes(n)) notes.push(`${w.time.toFixed(1)}s ${n} ${d.ship?.name || ''} ${d.why || ''}${d.cells || ''}`); } });
const face = [new THREE.Quaternion(), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)];
sides.forEach((list, side) => list.forEach((id, i) => { const s = w.addShip({ classId: id, side, name: `${side ? 'F' : 'E'}-${id}${i}`, pos: new THREE.Vector3((i - (list.length - 1) / 2) * 420, i * 60, side ? -1900 : 1900), quat: face[side], seed: i + 1 + side * 10 }); w.captains.push(new Captain(s)); }));
const dt = 1 / 60; let worst = 0, sum = 0, n = 0; const every = Math.round(seconds / 12);
for (let t = 0; t < seconds; t += dt) {
  const a = performance.now(); w.step(dt); const ms = performance.now() - a; worst = Math.max(worst, ms); sum += ms; n++;
  if (n % (every * 60) === 0) console.log(`${w.time.toFixed(0)}s  avg ${(sum / n).toFixed(2)}ms worst ${worst.toFixed(1)}ms shots ${w.shots.length} msl ${w.missiles.length} craft ${w.craft.length} bodies ${w.bodies.length} | ` + w.ships.map((s) => `${s.name}${s.dead ? '†' : ''} h${(s.hullFraction() * 100).toFixed(0)} air${(s.comp.air * 100).toFixed(0)} cr${s.comp.crew()} pw${s.power.toFixed(1)} br${s.comp.rooms.filter((r) => r.breach > 0).length} f${s.comp.rooms.filter((r) => r.fire > 0).length} t${s.turrets.filter((x) => x.alive).length}`).join(' | '));
}
console.log(JSON.stringify(log)); console.log(notes.slice(0, 40).join('\n'));
const bad = w.bodies.some((b) => !Number.isFinite(b.pos.x + b.quat.w + b.omega.x)); if (bad) { console.error('NaN in bodies'); process.exit(1); }
if (!log.hit || !log.breach) { console.error('no hits or breaches'); process.exit(1); }
