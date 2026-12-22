/** Ship classes and models: every class builds, has all fields, keeps its air, its rooms can be reached; every model is sound and within its budget. */
import * as THREE from 'three';
import { World } from '../src/sim/world.js';
import { CLASSES, ORDER, ROOM_NAMES } from '../src/ship/classes.js';
import { STATIONS } from '../src/ship/stations.js';
import { buildClass, DIRS } from '../src/ship/generate.js';
import { buildCraft, buildDoor, buildMissile, CRAFT_TYPES, MISSILE_TYPES } from '../src/ship/craft.js';
import { buildTurret, TURRET_TYPES } from '../src/ship/turrets.js';
import { PLANS } from '../src/ui/tips.js';

let bad = 0; const ok = (name, pass, info = '') => { if (!pass) bad++; if (!pass || process.argv.includes('-v')) console.log(`${pass ? 'ok  ' : 'FEHL'} ${name}${info ? ` (${info})` : ''}`); };
const finite = (a) => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false; return true; };
/** Bounds, unit normals, index range, no triangle without area worth mentioning. */
function check(name, d, budget) {
  ok(`${name}: Zahlen endlich`, finite(d.position) && finite(d.uv) && finite(d.piece));
  let far = 0, short = 0; for (let i = 0; i < d.position.length; i++) far = Math.max(far, Math.abs(d.position[i]));
  for (let i = 0; i < d.normal.length; i += 4) if (Math.hypot(d.normal[i], d.normal[i + 1], d.normal[i + 2]) < 110) short++;
  let top = 0; for (const i of d.index) if (i > top) top = i;
  ok(`${name}: Normalen und Index`, short === 0 && top < d.verts, `${short} kurze Normalen`); ok(`${name}: höchstens ${budget} Dreiecke`, d.tris > 0 && d.tris <= budget, `${d.tris}`); return far;
}

// --- models ---------------------------------------------------------------------
const TURRET_BUDGET = { pdc: 1000, cannon: 2200, rail: 2700, heavy: 3700, beam: 7200 }, CRAFT_BUDGET = { interceptor: 5200, bomber: 6200, shuttle: 6500 }, MISSILE_BUDGET = { missile: 700, torpedo: 900, mine: 1800, decoy: 600 };
for (const t of TURRET_TYPES) {
  const m = buildTurret(t); check(`${t} Lafette`, m.yaw, TURRET_BUDGET[t]); check(`${t} Rohr`, m.gun, TURRET_BUDGET[t]); ok(`${t}: Budget`, m.yaw.tris + m.gun.tris <= TURRET_BUDGET[t], `${m.yaw.tris + m.gun.tris}`);
  ok(`${t}: Mündung vorn`, m.muzzles.length > 0 && m.muzzles.every((p) => p.length === 3 && p.every(Number.isFinite) && p[2] < -1) && m.pivot.every(Number.isFinite) && m.recoil >= 0 && m.height > 0);
  // a gun must not dig into its own deck at full elevation
  let low = 1e9; const P = m.gun.position; for (let i = 0; i < P.length; i += 3) low = Math.min(low, m.pivot[1] + P[i + 1] * Math.cos(1.4) - P[i + 2] * Math.sin(1.4)); ok(`${t}: Rohr bleibt über dem Deck`, low > -.4, low.toFixed(2));
}
for (const t of CRAFT_TYPES) {
  const m = buildCraft(t); check(t, m.body, CRAFT_BUDGET[t]); check(`${t} Glas`, m.glass, 200); m.parts.forEach((p, i) => check(`${t} Teil ${i}`, p, CRAFT_BUDGET[t] * 1.6));
  ok(`${t}: Triebwerke hinten, Kanonen vorn`, m.engines.length > 0 && m.engines.every((e) => e.pos[2] > 2 && e.r > 0) && m.guns.length > 0 && m.guns.every((g) => g[2] < -2) && m.length > 8 && m.parts.length > 2);
}
for (const t of MISSILE_TYPES) { const m = buildMissile(t); const far = check(t, m.body, MISSILE_BUDGET[t]); ok(`${t}: Länge und Düse`, m.length > .5 && far < m.length * .75 && m.nozzle[2] > 0, `${far.toFixed(2)} von ${m.length}`); }
check('Tür', buildDoor().leaf, 2000);

// --- classes --------------------------------------------------------------------
const NUMBERS = ['seed', 'y0', 'armor', 'crew', 'vmax', 'shield', 'salvo', 'priority', 'accel', 'turn', 'range', 'decoys', 'marines'], SIDES = new Set(['top', 'bottom']);
const TRIS = { corvette: 90e3, frigate: 130e3, destroyer: 330e3, lancer: 560e3, freighter: 330e3, cruiser: 800e3, carrier: 1650e3, battleship: 2500e3 };
ok('Reihenfolge im Menü', ORDER.join() === 'corvette,frigate,destroyer,lancer,cruiser,carrier,battleship' && ORDER.every((id) => CLASSES[id] && !CLASSES[id].noncombat && !CLASSES[id].station));
for (const id of ORDER) { const p = PLANS[id]; ok(`${id}: Vorgehen`, !!p && p[0].length > 5 && p[1].length === 3 && p[1].every((t) => t.length > 20 && t.length < 190)); }
for (const id of Object.keys(CLASSES).filter((k) => !STATIONS[k])) {
  const s = CLASSES[id]; ok(`${id}: Felder`, s.id === id && NUMBERS.every((k) => Number.isFinite(s[k])) && /^[A-Z]{2}$/.test(s.prefix) && s.name.length > 2 && s.kind.length > 4 && s.text.length > 40 && s.text.length < 180, NUMBERS.filter((k) => !Number.isFinite(s[k])).join());
  ok(`${id}: Täuschkörper und Minen`, s.decoys >= 3 && s.decoys <= 6 && (s.mines > 0) === ['frigate', 'destroyer'].includes(id)); ok(`${id}: Türme bekannt`, s.turrets.every((t) => TURRET_TYPES.includes(t.t) && SIDES.has(t.side)) && s.rooms.every((r) => ROOM_NAMES[r.type]));
  const c = buildClass(id), tris = c.geo.tris + c.geoIn.tris; ok(`${id}: Dreiecke`, tris < TRIS[id], `${(tris / 1e3).toFixed(0)}k`);
  ok(`${id}: Geometrie endlich`, finite(c.geo.position) && finite(c.geoIn.position));
  // one connected ship to walk through
  const p = c.rooms.map((_, i) => i), top = (i) => { while (p[i] !== i) i = p[i] = p[p[i]]; return i; }; for (const d of c.doors) p[top(d.a)] = top(d.b); ok(`${id}: alle ${c.rooms.length} Räume erreichbar`, c.rooms.every((_, i) => top(i) === top(0)));
  // the simulation finds no hole in a new ship and it keeps its air
  const w = new World({ seed: 3 }), ship = w.addShip({ classId: id, side: 0, name: id, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), seed: 1 }); for (let k = 0; k < 90; k++) w.step(1 / 60);
  const leak = ship.comp.rooms.filter((r) => r.type !== 'hangar' && (r.breach > 0 || r.p < 100)); ok(`${id}: dicht`, !leak.length && ship.comp.air > .99, leak.slice(0, 4).map((r) => `${r.type} ${r.breach.toFixed(2)} m²`).join(', '));
  // turrets stand on the skin: hull under the base, nothing above it
  const want = s.turrets.reduce((n, t) => n + (t.m ? 2 : 1), 0), lost = c.mounts.filter((m) => { const [x, y, z] = m.pos; return m.cell < 0 || !c.type[m.cell] || c.inside(x, y + m.up * 1.2, z, 0) || !c.inside(x, y - m.up * 2.2, z, 0); }); ok(`${id}: ${want} Türme auf dem Rumpf`, c.mounts.length === want && !lost.length, lost.map((m) => `${m.type} ${m.pos.map((v) => v.toFixed(0))}`).join('; '));
}
{ const l = CLASSES.lancer, b = l.turrets.filter((t) => t.t === 'beam'); ok('Gungnir: eine Lanze am Bug mit engem Winkel', b.length === 1 && b[0].arc > 0 && b[0].arc < 20 && b[0].z < 0); ok('Albatros kämpft nicht', CLASSES.freighter.noncombat === true && CLASSES.freighter.turrets.length === 2 && CLASSES.freighter.turrets.every((t) => t.t === 'pdc')); }
// every container of the freighter hangs on one cell: without it, it is loose
{ const c = buildClass('freighter'), [nx, ny] = c.n, alive = new Uint8Array(c.type.length); for (const i of c.cells) alive[i] = 1;
  const parts = () => { const seen = new Uint8Array(alive.length), out = []; for (const s of c.cells) { if (!alive[s] || seen[s]) continue; let n = 0; const q = [s]; seen[s] = 1; while (q.length) { const i = q.pop(); n++; const x = i % nx, y = Math.floor(i / nx) % ny; for (const [a, b, d] of DIRS) { const j = i + a + nx * (b + ny * d); if (x + a < 0 || x + a >= nx || y + b < 0 || y + b >= ny || j < 0 || j >= alive.length || !alive[j] || seen[j]) continue; seen[j] = 1; q.push(j); } } out.push(n); } return out.sort((a, b) => b - a); };
  const whole = parts(); let loose = 0; for (const i of c.cells) { alive[i] = 0; const q = parts(); if (q.length > 1 && q[1] >= 8 && q[1] <= 60) loose++; alive[i] = 1; } ok('Albatros: Container reißen einzeln ab', whole.length === 1 && loose >= 20, `${loose} Zellen, an denen je ein Container hängt`); }

console.log(`${bad ? `${bad} Fehler` : 'Klassen und Modelle in Ordnung'}`); if (bad) process.exitCode = 1;
