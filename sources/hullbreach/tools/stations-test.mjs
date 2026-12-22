/** The four stations: they build within budget, hang together, can be walked, are airtight, their guns can fire, a cruiser fits the berth. Ships stay as they were. `node tools/stations-test.mjs pin` prints new pins. */
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { CLASSES } from '../src/ship/classes.js';
import { ROOM_NAMES } from '../src/ship/classes.js';
import { buildClass } from '../src/ship/generate.js';
import { STATIONS, STATION_ORDER } from '../src/ship/stations.js';
import { GUNNERY } from '../src/sim/gunnery.js';
import { World } from '../src/sim/world.js';

let bad = 0; const ok = (name, pass, info = '') => { if (!pass) bad++; if (!pass || info) console.log(`${pass ? 'ok  ' : 'FEHL'} ${name}${info ? ` (${info})` : ''}`); };
const need = { bastion: ['reactor', 'hangar', 'magazine', 'bridge', 'cic'], dock: ['reactor', 'workshop', 'magazine', 'bridge', 'hangar'], habitat: ['reactor', 'garden', 'shop', 'medbay', 'crew', 'bridge'], refinery: ['reactor', 'tank', 'workshop', 'bridge'] };
ok('all four are there', ['bastion', 'dock', 'habitat', 'refinery'].every((id) => STATION_ORDER.includes(id) && CLASSES[id] === STATIONS[id]));
const w = new World({ seed: 1 });
for (const id of STATION_ORDER) {
  const t0 = performance.now(), c = buildClass(id), ms = performance.now() - t0, S = c.spec;
  ok(`${id} budget`, c.cells.length <= 9000 && c.count <= 65535 && ms < 4000, `${c.cells.length} Zellen, ${c.rooms.length} Räume, ${ms.toFixed(0)} ms`);
  ok(`${id} spec`, S.station && S.text && S.kind && !S.turn && !S.accel && !c.engines.length && S.crew > 0 && S.shield > 0 && S.range > 0 && c.rooms.every((r) => ROOM_NAMES[r.type]) && need[id].every((k) => c.rooms.some((r) => r.type === k)));
  // one piece, and every room can be reached through doors
  const seen = new Uint8Array(c.count), q = [c.cells[0]]; seen[q[0]] = 1; for (let i = 0; i < q.length; i++) for (let d = 0; d < 6; d++) { const n = c.neighbour(q[i], d); if (n >= 0 && c.type[n] && !seen[n]) { seen[n] = 1; q.push(n); } } ok(`${id} hangs together`, q.length === c.cells.length, q.length === c.cells.length ? '' : `${c.cells.length - q.length} lose Zellen`);
  const next = c.rooms.map(() => []); for (const x of c.doors) { next[x.a].push(x.b); next[x.b].push(x.a); } const met = new Set([0]); for (const r of met) for (const o of next[r]) met.add(o); ok(`${id} rooms reachable`, met.size === c.rooms.length, met.size === c.rooms.length ? '' : `${met.size} von ${c.rooms.length}`);
  const s = w.addShip({ classId: id, side: 0, name: id, pos: new THREE.Vector3(STATION_ORDER.indexOf(id) * 3000, 0, 0), quat: new THREE.Quaternion(), seed: 3 });
  const open = s.comp.rooms.filter((r) => { s.comp.probe(r.id); return r.breach > 0 && r.type !== 'hangar'; }); ok(`${id} airtight`, !open.length, open.slice(0, 4).map((r) => `${r.type} bei ${c.centre(r.cells[0]).map(Math.round)}`).join(', '));
  // turrets stand on the hull and see most of their hemisphere
  const low = []; for (const m of s.turrets) { let free = 0, n = 0; for (const p of [0, .2, .5, .9, 1.3]) for (let a = 0; a < 16; a++) { m.yaw = a / 16 * Math.PI * 2; m.pitch = p; n++; if (GUNNERY.clear.call(s, m)) free++; } if (free / n < .5) low.push(`${m.type} ${(free / n).toFixed(2)}`); } ok(`${id} fields of fire`, !low.length, low.join(', '));
  ok(`${id} turrets stand on hull`, c.mounts.every((m) => c.type[m.cell] && c.inside(m.pos[0], m.pos[1] - m.up * .8, m.pos[2], 0) && !c.inside(m.pos[0], m.pos[1] + m.up * .8, m.pos[2], 0)));
  if (id === 'bastion') for (const k of ['heavy', 'rail', 'cannon', 'pdc']) ok(`bastion ${k} above and below`, c.mounts.some((m) => m.type === k && m.up > 0) && c.mounts.some((m) => m.type === k && m.up < 0));
  if (id === 'dock') {
    const K = buildClass('cruiser'), X = K.cells.map((k) => K.centre(k)); ok('berths', c.docks.length === 2 && S.service.repair > 0 && S.service.radius > 0);
    for (const b of c.docks) { let hit = 0; const yaw = Math.atan2(-b.dir[0], -b.dir[2]), C = Math.cos(yaw), N = Math.sin(yaw); for (const p of X) { const k = c.cellAt([b.pos[0] + p[0] * C + p[2] * N, b.pos[1] + p[1], b.pos[2] - p[0] * N + p[2] * C]); if (k >= 0 && c.type[k]) hit++; } ok('a cruiser fits the berth', !hit, hit ? `${hit} Zellen stoßen an` : ''); }
  }
  if (id === 'refinery') ok('tanks and flare', c.rooms.filter((r) => r.type === 'tank').length >= 4 && c.flares.length > 0 && c.flares.every((f) => c.type[f.cell]));
}
// ships: same data must give the same rooms, doors, mounts and strength as before the stations came
const PINS = { corvette: ['ee49744ecbfa', 'e3d3d6a6517b'], destroyer: ['67e2a66412f2', '6f9dd8e7b2f1'], cruiser: ['a3d0c431e660', '71910d81b879'], carrier: ['f6a44302b33f', 'f46a527790f0'], battleship: ['3480e168171a', '665eaae99955'] };
const H = (...x) => { const k = createHash('sha1'); for (const v of x) k.update(ArrayBuffer.isView(v) ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : JSON.stringify(v)); return k.digest('hex').slice(0, 12); }, now = {};
for (const id of ['corvette', 'destroyer', 'cruiser', 'carrier', 'battleship']) { const c = buildClass(id), { n, y0, seed, volumes, rooms } = c.spec; now[id] = [H({ n, y0, seed, volumes, rooms }), H(c.type, c.room, c.wall, c.mass, c.cellHard, c.rooms.map((r) => [r.type, r.cells]), c.doors.map((d) => [d.a, d.b, d.kind]))]; }
if (process.argv[2] === 'pin') console.log(JSON.stringify(now)); else for (const id in PINS) { if (now[id][0] !== PINS[id][0]) console.log(`     ${id}: Daten geändert, Vergleich entfällt (node tools/stations-test.mjs pin)`); else ok(`${id} unchanged`, now[id][1] === PINS[id][1], 'gleich gebaut'); }
process.exitCode = bad ? 1 : 0;
