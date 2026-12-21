/** Can a person really walk through every ship? Checks reachability of all rooms and steers a walker through doors and ladders. */
import * as THREE from 'three';
import { DIRS } from '../src/ship/generate.js';
import { World } from '../src/sim/world.js';
import { Walk } from '../src/walk.js';

let bad = 0;
for (const id of process.argv.slice(2).length ? process.argv.slice(2) : ['corvette', 'destroyer', 'cruiser', 'carrier', 'battleship']) {
  const w = new World({ seed: 4 }), s = w.addShip({ classId: id, side: 0, name: id, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), seed: 3 }), { cls } = s, walk = new Walk(s), start = walk.cell;
  for (const r of s.comp.rooms) if (r.type !== 'hangar') r.p = 101;
  const prev = new Map([[start, -1]]), q = [start]; let floorless = 0;
  for (let i = 0; i < q.length; i++) for (let d = 0; d < 6; d++) { const c = q[i], n = cls.neighbour(c, d); if (n < 0 || prev.has(n) || cls.room[n] < 0) continue; const x = cls.wall[c * 6 + d]; if (x === 1) continue; if (d === 2 && x === 0) floorless++; prev.set(n, c * 6 + d); q.push(n); }
  const reach = new Set(q.map((c) => cls.room[c])), miss = cls.rooms.filter((r) => !reach.has(r.id));
  // steer to six rooms far apart
  let ok = 0, tries = 0; const goals = cls.rooms.filter((r) => reach.has(r.id) && r.type !== 'hangar').filter((_, i, a) => i % Math.ceil(a.length / 6) === 0), fails = [];
  for (const g of goals) {
    tries++; const W = new Walk(s), target = g.cells.find((c) => prev.has(c)); const path = []; for (let c = target; prev.get(c) !== -1; ) { const k = prev.get(c); path.unshift([k % 6, c]); c = (k / 6) | 0; }
    let t = 0, i = 0; for (; t < 240 && i < path.length && !W.done; t += 1 / 60) {
      const [d, n] = path[i]; if (W.cell === n && !W.climb) { i++; continue; }
      const D = DIRS[d], p = cls.centre(W.cell), inp = { lookX: 0, lookY: 0, fwd: 0, side: 0, boost: false, up: false, down: false }; let tx = p[0], tz = p[2];
      if (d === 2) inp.up = true; else if (d === 3) inp.down = true; else { const o = d < 2 ? W.pos.z - p[2] : W.pos.x - p[0]; if (Math.abs(o) < .15) { tx = p[0] + D[0] * 4; tz = p[2] + D[2] * 4; } }
      const dx = tx - W.pos.x, dz = tz - W.pos.z, l = Math.hypot(dx, dz); if (l > .08) { inp.side = dx / l * Math.min(1, l * 2); inp.fwd = -dz / l * Math.min(1, l * 2); } W.yaw = 0; W.step(1 / 60, inp);
    }
    if (i >= path.length) ok++; else fails.push(`${g.name}#${g.id} Schritt ${i}/${path.length} ${W.done || 'steckt fest'} Richtung ${path[i]?.[0]}`);
  }
  const good = miss.length === 0 && ok === tries; if (!good) bad++;
  console.log(`${good ? 'ok  ' : 'FAIL'} ${id}: ${reach.size}/${cls.rooms.length} Räume erreichbar, ${ok}/${tries} Wege gelaufen${floorless ? `, ${floorless} Zellen hoher Hallen` : ''}${miss.length ? ` | fehlt: ${[...new Set(miss.map((r) => r.type))].join(', ')}` : ''}${fails.length ? ` | ${fails.join('; ')}` : ''}`);
}
process.exit(bad ? 1 : 0);
