/** Balance table: how long do duels last and how do they end? `--bare` leaves out decoys and mines. */
import * as THREE from 'three';
import { Captain } from '../src/sim/ai.js';
import { Gadgets } from '../src/sim/gadgets.js';
import { World } from '../src/sim/world.js';
const args = process.argv.slice(2), bare = args.includes('--bare'), pick = args.filter((x) => x !== '--bare'), pairs = pick.length ? pick : ['corvette:corvette', 'destroyer:destroyer', 'cruiser:cruiser', 'carrier:cruiser', 'battleship:battleship', 'destroyer,destroyer,corvette:cruiser', 'cruiser,destroyer:battleship'];
for (const p of pairs) for (const seed of [1, 2]) {
  const ends = []; const w = new World({ seed, onEvent: (n, d) => { if (n === 'death') ends.push(`${w.time.toFixed(0)}s ${d.ship.side ? 'F' : 'E'} ${d.ship.classId} (${d.why}) Rumpf ${(d.ship.hullFraction() * 100).toFixed(0)}%`); } }); if (!bare) new Gadgets(w);
  p.split(':').forEach((l, side) => l.split(',').forEach((id, i, all) => { const s = w.addShip({ classId: id, side, name: id, pos: new THREE.Vector3((i - (all.length - 1) / 2) * 420, i * 60, side ? -1900 : 1900), quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), side ? Math.PI : 0), seed: i + seed * 5 + side * 10 }); w.captains.push(new Captain(s)); }));
  let t = 0, worst = 0, sum = 0; for (; t < 600; t += 1 / 60) { const a = performance.now(); w.step(1 / 60); const ms = performance.now() - a; worst = Math.max(worst, ms); sum += ms; if (new Set(w.ships.filter((s) => !s.dead).map((s) => s.side)).size < 2) break; }
  console.log(`${p} #${seed}: ${t.toFixed(0)}s  avg ${(sum / t / 60).toFixed(2)} worst ${worst.toFixed(0)}ms | ${ends.join('; ')} | übrig: ${w.ships.filter((s) => !s.dead).map((s) => `${s.classId} ${(s.hullFraction() * 100).toFixed(0)}% Luft ${(s.comp.air * 100).toFixed(0)}`).join(', ')}`);
}
