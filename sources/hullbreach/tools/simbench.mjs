/**
 * Speed of the simulation without graphics: six against six with two stations. Prints average, p99 and worst step and the ten slowest steps with --slow.
 * `node tools/simbench.mjs [seconds] [seed] [--slow] [--late]`; --late breaks shields and hulls first, so that the battle starts where it gets expensive.
 * SRC=path/to/src measures another copy of the sources.
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';

const src = path.resolve(process.env.SRC || new URL('../src', import.meta.url).pathname), load = (f) => import(pathToFileURL(path.join(src, f)).href);
const { Captain } = await load('sim/ai.js'), { StationCaptain } = await load('sim/station.js'), { World } = await load('sim/world.js'), { CLASSES } = await load('ship/classes.js');
const num = process.argv.slice(2).filter((a) => !a.startsWith('--')).map(Number), seconds = num[0] || 60, seed = num[1] || 4, late = process.argv.includes('--late'), slow = process.argv.includes('--slow');
const FLEET = ['cruiser', 'carrier', 'battleship', 'destroyer', 'destroyer', 'corvette'];
/** Stations of the game, or a battleship that stands still as long as there are none. */
const stand = (id) => { if (CLASSES[id]) return id; const k = `bench-${id}`; CLASSES[k] ||= { ...CLASSES.battleship, id: k, station: true, engines: [], vmax: 0, accel: 0, turn: 0, fighters: 0 }; return k; };

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), DT = 1 / 60, N = Math.round(seconds * 60);

/** The same battle again: every step does the same work each time, so the fastest of three runs is what the step itself costs and not what else the machine did. */
function battle(ms) {
  const log = {}, w = new World({ seed, onEvent: (n) => { log[n] = (log[n] || 0) + 1; } });
  const add = (classId, side, pos, yaw, k) => { const s = w.addShip({ classId, side, name: `${side ? 'F' : 'E'}-${classId}`, pos, quat: new THREE.Quaternion().setFromAxisAngle(UP, yaw), seed: k }); w.captains.push(new (s.fixed ? StationCaptain : Captain)(s)); return s; };
  for (const side of [0, 1]) FLEET.forEach((id, i) => add(id, side, V((i - 2.5) * 420, i * 60, side ? -1500 : 1500), side ? Math.PI : 0, i + 1 + side * 10));
  add(stand('bastion'), 0, V(-600, -350, 2100), 0, 40); add(stand('dock'), 1, V(600, 350, -2100), Math.PI, 41);
  for (let i = 0; i < 110; i++) { const a = i * 2.4, R = 900 + (i * 97) % 3200; w.asteroids.push({ pos: V(Math.cos(a) * R, ((i * 61) % 900) - 450 + 700 * (i & 1 ? 1 : -1), Math.sin(a) * R), vel: V(0, 0, 0), r: 14 + (i * 7) % 40, hp: 400, alive: true, quat: new THREE.Quaternion(), spin: V(.01, .02, 0), kind: 0 }); }
  if (late) for (const s of w.ships) { s.shield.q.fill(.05); const r = s.rand; for (let i = 0; i < 26; i++) { const l = s.body.surface, c = l[Math.floor(r() * l.length)], p = [0, 0, 0]; s.hull.localCentre(c, p); w.wound(s.body, s.body.toWorld(V(...p), V()), 5 + r() * 5, 330, 1, 30); } }
  for (let i = 0; i < N; i++) { const a = performance.now(); w.step(DT); const t = performance.now() - a; if (t < ms[i]) ms[i] = t; }
  return { w, log };
}
const ms = new Float64Array(N).fill(1e9), t0 = performance.now(); let w, log; for (let k = 0; k < (process.argv.includes('--once') ? 1 : 3); k++) ({ w, log } = battle(ms));
const P = Math.round(N / 6), part = [0, 1, 2, 3, 4, 5].map((k) => ms.subarray(k * P, (k + 1) * P).reduce((a, b) => a + b, 0) / P), order = [...ms.keys()].sort((a, b) => ms[b] - ms[a]), avg = ms.reduce((a, b) => a + b) / N, over = (k) => order.filter((i) => ms[i] > k).length;
console.log(`Schritt im Mittel ${avg.toFixed(3)} ms, p99 ${ms[order[Math.floor(order.length * .01)]].toFixed(2)} ms, schlimmster ${ms[order[0]].toFixed(2)} ms, über 3 ms: ${over(3)}, über 5 ms: ${over(5)} (${N} Schritte, zusammen ${((performance.now() - t0) / 1000).toFixed(1)} s)`);
console.log(`Verlauf ${part.map((x) => x.toFixed(2)).join(' ')} ms | Schiffe ${w.ships.filter((s) => !s.dead).length}/${w.ships.length}, Trümmer ${w.bodies.length}, Schüsse ${w.shots.length}, Raketen ${w.missiles.length}, Jäger ${w.craft.length} | ${['death', 'explosion', 'split', 'crash', 'launch'].map((k) => `${k} ${log[k] || 0}`).join(', ')}`);
if (slow) console.log(order.slice(0, 10).map((i) => `${(i / 60).toFixed(2)} s: ${ms[i].toFixed(2)} ms`).join('\n'));
if (w.bodies.some((b) => !Number.isFinite(b.pos.x + b.quat.w + b.omega.x))) { console.error('NaN'); process.exit(1); }
