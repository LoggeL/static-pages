/** Stations: they hold their place, die like ships, repair and rearm friends, their tanks go up in a chain; upgrades reach the ship. */
import * as THREE from 'three';
import { Captain } from '../src/sim/ai.js';
import { StationCaptain } from '../src/sim/station.js';
import { WEAPONS } from '../src/sim/weapons.js';
import { World } from '../src/sim/world.js';
import { CLASSES } from '../src/ship/classes.js';
import { STATION_ORDER } from '../src/ship/stations.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), DT = 1 / 60, UP = V(0, 1, 0);
let bad = 0; const ok = (name, pass, info = '') => { if (!pass) bad++; console.log(`${pass ? 'ok  ' : 'FEHL'} ${name}${info ? ` (${info})` : ''}`); };
const log = []; const world = (seed = 2) => { log.length = 0; return new World({ seed, onEvent: (n, x) => log.push([n, x]) }); }, count = (n) => log.filter((l) => l[0] === n).length;
const add = (w, classId, side, pos, yaw = 0, more = {}) => { const s = w.addShip({ classId, side, name: classId, pos, quat: new THREE.Quaternion().setFromAxisAngle(UP, yaw), skill: .6, seed: w.nextId * 7, ...more }); w.captains.push(new (s.fixed ? StationCaptain : Captain)(s)); return s; };
const run = (w, t, f) => { for (let i = 0; i < t * 60; i++) { f?.(i); w.step(DT); } }, quiet = (s) => { for (const t of s.turrets) t.alive = false; s.wing = null; s.ammo.missile = s.ammo.torpedo = 0; };
const finite = (w) => w.bodies.every((b) => Number.isFinite(b.pos.x + b.pos.y + b.pos.z + b.quat.w + b.omega.x + b.vel.x)) && w.ships.every((s) => [s.power, s.health(), s.engineLeft, s.repairRate, s.comp.air, s.accelNow, s.thrust, ...Object.values(s.fn), ...s.shield.q].every(Number.isFinite));
// stand-ins, so that the test does not depend on the models: a battleship without engines, one with fuel tanks, one without most room types
const B = CLASSES.battleship, base = { ...B, station: true, engines: [], vmax: 0, accel: 0, turn: 0, service: { repair: 1, rearm: 1, radius: 420 } };
CLASSES.tStation = { ...base, id: 'tStation' };
CLASSES.tBare = { ...base, id: 'tBare', rooms: [], turrets: [], vls: [], tubes: [], crew: 0, shield: 0, service: undefined, noncombat: true, vmax: undefined, accel: undefined, turn: undefined };
CLASSES.tTanks = { ...base, id: 'tTanks', rooms: [...B.rooms.filter((r) => r.type !== 'magazine'), ...[14, 20, 26, 32, 38, 44].map((z) => ({ type: 'tank', x: [6, 10], y: [3, 5], z: [z, z + 3] }))] };

{ // a cruiser and a rock of a ram against the anchor
  const w = world(), s = add(w, 'tStation', 0, V()), p0 = s.body.origin.clone(), foe = add(w, 'cruiser', 1, V(0, 200, 1700), 0), foe2 = add(w, 'destroyer', 1, V(300, -100, -1700), Math.PI); let far = 0;
  run(w, 35, () => { far = Math.max(far, s.body.origin.distanceTo(p0)); }); const sh = s.shield.q.map((q) => q.toFixed(2)).join(' ');
  ok('Hält unter Feuer ihren Platz', far < 6 && !s.dead && s.accelNow === 0, `größte Abweichung ${far.toFixed(2)} m, Schild ${sh}`); ok('Wehrt sich mit Geschützen und Raketen', log.some(([n, x]) => n === 'launch' && x.owner === s) && log.some(([n, x]) => n === 'shot' && x.owner === s && x.type !== 'pdc') && s.stats.hits > 0, `${s.stats.hits} Treffer, Ziel ${s.target?.classId}`);
  ok('Ruft um Hilfe', count('distress') > 0 && s.alarm.level > 0 && !!s.alarm.foe, `${count('distress')} Rufe`); ok('Alle Werte endlich', finite(w)); void foe; void foe2;
}
{
  const w = world(), s = add(w, 'tStation', 0, V()), p0 = s.body.origin.clone(), r = add(w, 'cruiser', 1, V(170, 0, 0), Math.PI / 2); w.captains.length = 0; quiet(s); quiet(r); s.shield.q.fill(0); r.vel.set(-90, 0, 0); r.assist = false; let far = 0; const n = s.body.cells.length, m = r.body.cells.length;
  run(w, 14, () => { far = Math.max(far, s.body.origin.distanceTo(p0)); }); const hit = far; run(w, 40); const rest = s.body.origin.distanceTo(p0);
  ok('Rammstoß verletzt beide', s.body.cells.length < n && r.body.cells.length < m, `Station ${n - s.body.cells.length}, Rammer ${m - r.body.cells.length} Teile`); ok('Kehrt nach dem Stoß zurück', hit > .5 && rest < .6 && s.vel.length() < .05, `${hit.toFixed(1)} m weggeschoben, danach ${rest.toFixed(2)} m daneben`);
}
{ // the end: reactor gone, thrusters off, everything drifts
  const w = world(), s = add(w, 'tStation', 1, V()); quiet(s); const c = V(...s.has.reactor[0].def.centre); s.shield.q.fill(0); s.shield.down.fill(99);
  run(w, 16, (i) => { if (i % 6 === 0 && i < 60) w.explode(s.body.toWorld(c, V()), V(), { r: 14, power: 900, kind: 'he', body: s.body }); });
  ok('Stirbt am Reaktor', s.dead && count('reactor') === 1 && count('death') === 1, log.filter((l) => l[0] === 'death').map((l) => l[1].why).join()); const v = s.vel.clone().add(V(3, 0, 0)); s.vel.copy(v); const x = s.pos.x; run(w, 4); ok('Treibt danach wie ein Wrack', s.pos.x - x > 6 && finite(w), `${(s.pos.x - x).toFixed(1)} m in 4 s, ${w.bodies.length} Teile`);
}
{ // service: hurt cruiser next to the yard
  const w = world(), s = add(w, 'tStation', 0, V()), c = add(w, 'cruiser', 0, V(0, 0, 330), Math.PI / 2); w.captains.length = 0; quiet(s); const p = [0, 0, 0];
  for (let i = 0; i < 22; i++) { const l = c.body.surface, k = l[Math.floor(c.rand() * l.length)]; c.hull.localCentre(k, p); w.wound(c.body, c.body.toWorld(V(...p), V()), 5, 300, 1, 30); } run(w, .5); for (const k in c.ammo) c.ammo[k] = 0; const torn = c.hull.alive;
  const lost = () => c.body.cells.reduce((x, k) => x + c.hull.lost[k], 0), holes = () => c.comp.rooms.filter((r) => r.breach > 0 && r.type !== 'hangar').length; c.vel.set(0, 60, 0); c.input.throttle = 0; c.assist = false;
  const state = s.serviceState(c); run(w, .5); ok('Bedient niemanden, der zu schnell ist', state === 'fast' && !c.served && !s.canServe(c) && w.serviceFor(c) === s); c.vel.set(0, 0, 0); const L = lost(), H = holes();
  run(w, 45); ok('Repariert Rumpf und schließt Lecks', c.served === s && lost() < L * .6 && holes() < H && c.hull.alive === torn, `Schaden ${L.toFixed(0)} auf ${lost().toFixed(0)}, Lecks ${H} auf ${holes()}`); ok('Füllt alle Magazine', c.ammoLevel() > .7 && c.ammo.missile > 30 && Number.isInteger(c.ammo.torpedo), `${(c.ammoLevel() * 100).toFixed(0)} %`);
  c.vel.set(0, 0, 90); run(w, 6); const d = log.filter((l) => l[0] === 'dock').map((l) => l[1].on); ok('Meldet Anfang und Ende', d.length > 1 && d[0] && !d.at(-1) && d.every((x, i) => x === !(i % 2)) && !c.served); s.has.workshop.forEach((r) => { r.lost = true; }); run(w, .5); ok('Ohne Werkstätten keine Hilfe', w.serviceFor(c) === null, `works ${s.works().toFixed(2)}`);
}
{ // tanks go up one after the other and hurt who is near
  const w = world(5), s = add(w, 'tTanks', 1, V()), n = add(w, 'destroyer', 0, V(75, 0, -20)); w.captains.length = 0; quiet(s); quiet(n); s.shield.q.fill(0); n.shield.q.fill(.1); const t = s.has.tank; run(w, 1); ok('Heile Tanks sind ruhig', count('tank') === 0); const O = { side: 0, vel: V(), stats: { hits: 0 } }, cells = n.body.cells.length;
  const q = s.body.toWorld(V(...t[2].def.centre), V()); w.explode(q, V(), { r: 9, power: 420, kind: 'torpedo', body: s.body }); const times = []; run(w, 25, () => { const k = count('tankBlast'); while (times.length < k) times.push(w.time); }); void O;
  ok('Tanks explodieren in einer Kette', times.length >= 4 && times.at(-1) - times[0] > 1, `${times.length} von ${t.length}: ${times.map((x) => x.toFixed(1)).join(' ')} s`); ok('Schiffe in der Nähe werden getroffen', n.body.cells.length < cells, `${cells - n.body.cells.length} Teile`); ok('Wrackteile und Werte endlich', finite(w));
}
{ // a hull without crew, shield and rooms, upgrades, systems
  const w = world(), s = add(w, 'tBare', 1, V()), f = add(w, 'corvette', 0, V(0, 0, 700)); let k = 0; w.systems.push({ step() { k++; } }); run(w, 10); ok('Station ohne Räume, Schild und Besatzung', finite(w) && !s.dead && !log.some(([n, x]) => n === 'shield' && x.ship === s)); ok('world.systems laufen jeden Schritt', k === 600); void f;
  const a = add(w, 'cruiser', 0, V(5000, 0, 0)), b = add(w, 'cruiser', 0, V(6000, 0, 0), 0, { mods: { armor: 1.5, shield: 1.4, engine: 1.2, missiles: 1.5, torpedoes: 2 }, note: 7 }); for (const x of [a, b]) { const p = [0, 0, 0]; x.hull.localCentre(x.body.surface[40], p); for (let i = 0; i < 4; i++) w.wound(x.body, x.body.toWorld(V(...p), V()), 6, 200); }
  ok('Ausbauten wirken', b.opt.note === 7 && b.mods.repair === 1 && b.shield.cap > a.shield.cap && b.vmax > a.vmax && b.ammo.missile === 72 && b.ammo.torpedo === 20 && b.hull.alive >= a.hull.alive && b.hull.lost.reduce((x, y) => x + y) < a.hull.lost.reduce((x, y) => x + y)); void WEAPONS;
}
for (const id of STATION_ORDER) { // the real models: they stand, defend themselves as far as they can, and their tanks burn
  const w = world(3), s = add(w, id, 0, V()), p0 = s.body.origin.clone(), f = add(w, 'destroyer', 1, V(0, 60, 1500 + s.radius)); run(w, 6); const calm = s.body.origin.distanceTo(p0) < 1 && !s.dead, t = s.has.tank; let blown = '';
  if (t) { w.explode(s.body.toWorld(V(...t[0].def.centre), V()), V(), { r: 10, power: 500, kind: 'torpedo', body: s.body }); run(w, 9); blown = `, ${count('tankBlast')} von ${t.length} Tanks`; }
  ok(`${s.cls.kind} im Gefecht`, calm && finite(w) && (!t || count('tankBlast') > 1), `${s.hull.total} Teile, Radius ${s.radius.toFixed(0)} m, Hilfe ${s.works().toFixed(2)}${blown}`); void f;
}
{ // the same seed gives the same battle, also the second time in one process
  const state = () => { const w = world(9), l = [add(w, 'destroyer', 0, V(0, 0, 900)), add(w, 'tStation', 1, V(0, 0, -300)), add(w, 'corvette', 1, V(300, 0, -900), Math.PI)]; run(w, 14); return [...l.map((s) => [s.pos.x, s.pos.y, s.pos.z, s.body.quat.x, s.hull.alive, s.comp.air, ...s.shield.q]), w.shots.length, w.missiles.length].join(); };
  const x = state(); ok('Gleicher Start, gleiches Gefecht', x === state());
}
if (bad) process.exitCode = 1;
