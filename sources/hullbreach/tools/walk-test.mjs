/** Can a person really walk through every ship? Checks reachability of all rooms and steers a walker through doors and ladders. */
import * as THREE from 'three';
import { DIRS } from '../src/ship/generate.js';
import { airlock } from '../src/sim/boarding.js';
import { World } from '../src/sim/world.js';
import { Walk } from '../src/walk.js';

let bad = 0;
/** Steers W along [direction, cell] steps; returns how many it managed. each() sees every step. */
function follow(W, path, each) {
  const { cls } = W.ship; let t = 0, i = 0; for (; t < 240 && i < path.length && !W.done; t += 1 / 60) {
    const [d, n] = path[i]; if (W.cell === n && !W.climb) { i++; continue; }
    const D = DIRS[d], p = cls.centre(W.cell), inp = { lookX: 0, lookY: 0, fwd: 0, side: 0, boost: false, up: false, down: false }; let tx = p[0], tz = p[2];
    if (d === 2) inp.up = true; else if (d === 3) inp.down = true; else { const o = d < 2 ? W.pos.z - p[2] : W.pos.x - p[0]; if (Math.abs(o) < .15) { tx = p[0] + D[0] * 4; tz = p[2] + D[2] * 4; } }
    const dx = tx - W.pos.x, dz = tz - W.pos.z, l = Math.hypot(dx, dz); if (l > .08) { inp.side = dx / l * Math.min(1, l * 2); inp.fwd = -dz / l * Math.min(1, l * 2); } W.yaw = 0; W.step(1 / 60, inp); each?.(t);
  }
  return i;
}
for (const id of process.argv.slice(2).length ? process.argv.slice(2) : ['corvette', 'destroyer', 'cruiser', 'carrier', 'battleship']) {
  const w = new World({ seed: 4 }), s = w.addShip({ classId: id, side: 0, name: id, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), seed: 3 }), { cls } = s, walk = new Walk(s), start = walk.cell;
  for (const r of s.comp.rooms) r.p = 101; for (const d of s.comp.doors) d.closed = 0;   // only the way is tested here, not the bulkheads to an open hangar
  const prev = new Map([[start, -1]]), q = [start]; let floorless = 0;
  for (let i = 0; i < q.length; i++) for (let d = 0; d < 6; d++) { const c = q[i], n = cls.neighbour(c, d); if (n < 0 || prev.has(n) || cls.room[n] < 0) continue; const x = cls.wall[c * 6 + d]; if (x === 1) continue; if (d === 2 && x === 0) floorless++; prev.set(n, c * 6 + d); q.push(n); }
  const reach = new Set(q.map((c) => cls.room[c])), miss = cls.rooms.filter((r) => !reach.has(r.id));
  // steer to six rooms far apart
  let ok = 0, tries = 0; const goals = cls.rooms.filter((r) => reach.has(r.id) && r.type !== 'hangar').filter((_, i, a) => i % Math.ceil(a.length / 6) === 0), fails = [];
  for (const g of goals) {
    tries++; const W = new Walk(s), target = g.cells.find((c) => prev.has(c)); const path = []; for (let c = target; prev.get(c) !== -1; ) { const k = prev.get(c); path.unshift([k % 6, c]); c = (k / 6) | 0; }
    const i = follow(W, path);
    if (i >= path.length) ok++; else fails.push(`${g.name}#${g.id} Schritt ${i}/${path.length} ${W.done || 'steckt fest'} Richtung ${path[i]?.[0]}`);
  }
  const good = miss.length === 0 && ok === tries; if (!good) bad++;
  console.log(`${good ? 'ok  ' : 'FAIL'} ${id}: ${reach.size}/${cls.rooms.length} Räume erreichbar, ${ok}/${tries} Wege gelaufen${floorless ? `, ${floorless} Zellen hoher Hallen` : ''}${miss.length ? ` | fehlt: ${[...new Set(miss.map((r) => r.type))].join(', ')}` : ''}${fails.length ? ` | ${fails.join('; ')}` : ''}`);
}
// The hangar as it is in a battle: open to space. Its doors are airlocks, from a corridor in, through the hall and out on another side.
if (process.argv.length < 3) for (const id of ['cruiser', 'carrier']) {
  const w = new World({ seed: 4 }), s = w.addShip({ classId: id, side: 0, name: id, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), seed: 3 }), { cls } = s, locks = s.comp.doors.filter((d) => airlock(d) && d.kind === 'door'); for (let i = 0; i < 180; i++) w.step(1 / 60);
  const H = locks[0].A.type === 'hangar' ? locks[0].A : locks[0].B, own = locks.filter((d) => d.A === H || d.B === H), out = (d) => (d.A === H ? d.B : d.A), from = out(own[0]), last = own[own.length - 1], to = out(last), W = new Walk(s, from), prev = new Map([[W.cell, -1]]), q = [W.cell];
  for (let i = 0; i < q.length; i++) for (let d = 0; d < 6; d++) { const c = q[i], n = cls.neighbour(c, d), r = n < 0 ? -1 : cls.room[n], x = cls.wall[c * 6 + d]; if (r < 0 || prev.has(n) || x === 1) continue; if (x === 2) { const e = W.doorAt.get(c * 6 + d); if (e !== own[0] && e !== last) continue; } prev.set(n, c * 6 + d); q.push(n); }
  const path = [], end = to.def.cells.find((c) => prev.has(c)); for (let c = end; c !== undefined && prev.get(c) !== -1; ) { const k = prev.get(c); path.unshift([k % 6, c]); c = (k / 6) | 0; }
  let wait = 0, least = 1; const p0 = [from.p, to.p]; const i = follow(W, path, () => { w.step(1 / 60); if (W.prompt.startsWith('Schleuse')) wait += 1 / 60; least = Math.min(least, W.oxygen); });
  for (let k = 0; k < 90; k++) { w.step(1 / 60); W.step(1 / 60, { lookX: 0, lookY: 0, fwd: 0, side: 0, boost: false, up: false, down: false }); } const shut = own.every((d) => d.closed > .99 && (W.near(d) || W.open[d.id] < .02));
  const good = path.length > 0 && i === path.length && !W.done && least === 1 && wait > 2 && wait < 3.4 && shut && from.p >= p0[0] - .5 && to.p >= p0[1] - .5 && H.p === 0; if (!good) bad++;
  console.log(`${good ? 'ok  ' : 'FAIL'} ${id}: durch zwei Schleusen und den luftleeren Hangar, ${wait.toFixed(1)} s gewartet, Druck ${from.p.toFixed(0)} und ${to.p.toFixed(0)} kPa${W.done ? ` | ${W.done}` : ''}${i < path.length ? ` | Schritt ${i}/${path.length} ${JSON.stringify(path[i])} ${W.prompt}` : ''}${shut ? '' : ' | Schleuse offen'}`);
}
process.exit(bad ? 1 : 0);
