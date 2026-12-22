/** Captains: orders are obeyed, fleets do not ram each other, hurt ships fall back and return, and all of it stays cheap. Command view: picking, clicks, queue, the helm. */
import * as THREE from 'three';
import { Captain } from '../src/sim/ai.js';
import { StationCaptain } from '../src/sim/station.js';
import { World } from '../src/sim/world.js';
import { CLASSES } from '../src/ship/classes.js';
import { Command } from '../src/features/command.js';
import { Rts } from '../src/features/rts.js';
import { Hazards } from '../src/sim/hazards.js';
import { HAZARDS } from '../src/render/env/hazards.js';
import { danger } from '../src/ui/zones.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), DT = 1 / 60, UP = V(0, 1, 0);
let bad = 0; const ok = (name, pass, info = '') => { if (!pass) bad++; console.log(`${pass ? 'ok  ' : 'FEHL'} ${name}${info ? ` (${info})` : ''}`); };
const log = [], world = (seed = 3) => { log.length = 0; return new World({ seed, onEvent: (n, x) => log.push([n, x]) }); }, events = (n) => log.filter((l) => l[0] === n).map((l) => l[1]);
const add = (w, classId, side, pos, yaw = side ? Math.PI : 0, skill = .6) => { const s = w.addShip({ classId, side, name: classId, pos, quat: new THREE.Quaternion().setFromAxisAngle(UP, yaw), skill, seed: w.nextId * 7 }); w.captains.push(new (s.fixed ? StationCaptain : Captain)(s)); return s; };
const run = (w, t, f) => { for (let i = 0; i < t * 60; i++) { if (f?.(i) === false) break; w.step(DT); } }, tame = (s) => { for (const t of s.turrets) t.alive = false; s.wing = null; s.ammo.missile = s.ammo.torpedo = 0; };
const finite = (w) => w.ships.every((s) => [s.pos.x, s.pos.y, s.pos.z, s.vel.x, s.input.yaw, s.input.pitch, s.input.throttle, s.body.quat.w].every(Number.isFinite));
CLASSES.tYard = { ...CLASSES.battleship, id: 'tYard', station: true, engines: [], vmax: 0, accel: 0, turn: 0, service: { repair: 1, rearm: 1, radius: 420 } };

{ // attack: the far, unattractive target instead of the near one
  const w = world(), s = add(w, 'cruiser', 0, V(0, 0, 2200)), near = add(w, 'destroyer', 1, V(-700, 0, 0)), far = add(w, 'corvette', 1, V(1500, 200, -900)); tame(near); tame(far); s.captain.give('attack', far); let wrong = 0; const D = s.pos.distanceTo(far.pos);
  run(w, 150, () => { if (far.dead) return false; if (w.time > 2 && s.target !== far) wrong++; }); ok('Angriff gilt dem befohlenen Ziel', !wrong && far.health() < 1, `Abstand ${D.toFixed(0)} auf ${s.pos.distanceTo(far.pos).toFixed(0)} m, Rumpf ${(far.health() * 100).toFixed(0)} %`);
  if (!far.dead) w.killShip(far, 'break'); run(w, 3); ok('Danach wieder freie Jagd', events('orderDone').some((x) => x.why === 'target') && s.captain.order.type === 'free' && s.target === near);
}
{ // guard: a ship that crosses the field
  const w = world(), s = add(w, 'corvette', 0, V(1500, 0, 900)), x = add(w, 'cruiser', 0, V(0, 0, 1500)); x.captain.give('move', null, V(0, 0, -2500)); s.captain.give('guard', x); let far = 0, close = 1e9;
  run(w, 45, () => { const D = s.pos.distanceTo(x.pos); if (w.time > 25) far = Math.max(far, D); close = Math.min(close, D); }); ok('Geleit bleibt in der Nähe', far < x.radius + s.radius + 420 && close > x.radius + s.radius * .5, `${close.toFixed(0)} bis ${far.toFixed(0)} m`);
}
{ // move and hold
  const w = world(), s = add(w, 'destroyer', 0, V()), p = V(1700, 300, -1500); s.captain.give('move', null, p); run(w, 60, () => !(s.captain.arrived && s.vel.length() < 8)); ok('Verlegen kommt an und bleibt stehen', s.pos.distanceTo(p) < 180 && s.vel.length() < 9 && events('orderDone')[0]?.why === 'arrived', `${s.pos.distanceTo(p).toFixed(0)} m daneben nach ${w.time.toFixed(0)} s`);
  const h = world(), q = add(h, 'cruiser', 0, V(0, 0, 900)), foe = add(h, 'destroyer', 1, V(0, 0, -900)); q.captain.give('hold'); let off = 0; const p0 = q.pos.clone(); run(h, 30, () => { off = Math.max(off, q.pos.distanceTo(p0)); }); ok('Halten hält und schießt', off < 200 && q.target === foe && foe.shield.q.some((x) => x < .9), `${off.toFixed(0)} m Abweichung`);
}
{ // retreat, and dock at a yard that repairs
  const w = world(), s = add(w, 'cruiser', 0, V(0, 0, 900)), foe = add(w, 'cruiser', 1, V(0, 0, -900)); tame(foe); foe.captain.give('hold'); s.captain.give('retreat'); run(w, 50); const D = s.pos.distanceTo(foe.pos); ok('Rückzug gewinnt Abstand', D > 4200, `1800 auf ${D.toFixed(0)} m in 50 s`);
  const y = world(), st = add(y, 'tYard', 0, V()), c = add(y, 'destroyer', 0, V(300, 120, 2300)); c.ammo.cannon = 0; c.captain.give('dock', st); run(y, 75, () => !(c.served && c.captain.arrived)); const v = c.vel.length(); run(y, 6);
  ok('Andocken: in Reichweite, langsam und bedient', c.served === st && v < 25 && c.ammo.cannon > 0 && !events('crash').length && events('orderDone').some((x) => x.why === 'arrived'), `${c.pos.distanceTo(st.pos).toFixed(0)} m, ${v.toFixed(1)} m/s nach ${y.time.toFixed(0)} s`);
}
{ // two fleets close in through a station and a handful of rocks
  const w = world(5), mine = ['battleship', 'cruiser', 'carrier', 'destroyer', 'destroyer', 'corvette', 'corvette'], r = w.rand; add(w, 'tYard', 0, V(150, 0, 700)); tame(w.ships[0]); const rock = (x, y, z, R) => w.asteroids.push({ pos: V(x, y, z), vel: V(), r: R, hp: 1e9, alive: true, quat: new THREE.Quaternion(), spin: V(), kind: 0 });
  rock(-600, 20, 1100, 160); rock(700, -40, 300, 120); rock(-250, 60, -300, 90); rock(1100, 0, 1500, 200); for (const side of [0, 1]) mine.forEach((id, i) => add(w, id, side, V((i % 2 ? 1 : -1) * Math.ceil(i / 2) * 330, (r() - .5) * 200, (side ? -1 : 1) * (2300 + r() * 250))));
  let cost = 0, n = 0, wide = 0; const caps = w.captains.slice(1); w.captains = [{ ship: {}, step(dt) { const t = performance.now(); for (const k of caps) k.step(dt); if (w.time > 2) { cost += performance.now() - t; n++; } } }];
  run(w, 42, () => { if (w.time > 12 && w.time < 14) wide = Math.max(wide, ...w.ships.slice(1, 8).map((s) => s.pos.distanceTo(w.ships[1].pos))); });
  const own = events('crash').filter((x) => x.a && x.b && x.a.side === x.b.side && !x.a.dead && !x.b.dead).length, hard = events('crash').filter((x) => !x.b && !x.a?.dead).length;
  ok('Verband rammt weder Freund noch Fels', !own && !hard && finite(w), `${own} Freunde, ${hard} Felsen, Verband ${wide.toFixed(0)} m weit`); ok('Vierzehn Kapitäne unter 0,1 ms je Schritt', cost / n < .1, `${(cost / n).toFixed(3)} ms`);
}
{ // two sides gone: back behind the others, then into the line again
  const w = world(7), s = add(w, 'destroyer', 0, V(0, 0, 1000)); add(w, 'cruiser', 0, V(500, 0, 1300)); add(w, 'battleship', 0, V(-500, 0, 1300)); const foe = add(w, 'cruiser', 1, V(0, 0, -1300)); for (const x of w.ships) if (x !== s) tame(x); foe.captain.give('hold');
  run(w, 3); s.shield.q.fill(0); s.shield.down.fill(9); let back = 0, most = 0; const d0 = s.pos.distanceTo(foe.pos); run(w, 45, () => { most = Math.max(most, s.pos.distanceTo(foe.pos)); if (s.captain.recover) back = w.time; }); const up = s.shield.q.every((q) => q > .4);
  run(w, 45, () => s.pos.distanceTo(foe.pos) > most - 500); ok('Angeschlagenes Schiff geht zurück und kommt wieder', events('pullBack').length >= 1 && most > d0 + 500 && up && !s.captain.recover && s.pos.distanceTo(foe.pos) < most - 400, `${d0.toFixed(0)} auf ${most.toFixed(0)} m, frei nach ${back.toFixed(0)} s, wieder bei ${s.pos.distanceTo(foe.pos).toFixed(0)} m`);
}
{ // three against three: the enemy fleet does not spend its first minute on the smallest ship
  const w = world(11); for (const side of [0, 1]) ['cruiser', 'destroyer', 'corvette'].forEach((id, i) => add(w, id, side, V([0, -430, 430][i], 0, side ? -1300 : 1300))); const cv = w.ships[2]; let most = 0, all = 0;
  run(w, 14, (i) => { if (i % 30) return; const n = w.ships.filter((s) => s.side && !s.dead && s.target === cv).length; most = Math.max(most, n); if (n === 3) all++; }); ok('Der Gegner stürzt sich nicht geschlossen auf die Korvette', !all && !cv.dead, `höchstens ${most} von 3 zielen auf sie`);
}
{ // the command view without a screen: real logic, the interface is a dummy
  const w = world(21), P = add(w, 'cruiser', 0, V(0, 0, 900)), k = add(w, 'destroyer', 0, V(700, 0, 900)), st = add(w, 'tYard', 0, V(-1500, 0, 1500)), foe = add(w, 'cruiser', 1, V(0, 0, -900)); tame(foe); tame(st); foe.captain.give('hold'); P.player = true; const said = [];
  const cam = new THREE.PerspectiveCamera(46, 16 / 9, 1, 6e4), ui = { message: (t) => said.push(t), setOverlay() {} }, view = { listT: 0, w: 1600, hh: 900, floor: 760, open() {}, close() {}, note() {}, edge: () => ({ x: 0, y: 0 }), forget() {}, autopilot() {} };
  const g = { world: w, player: P, camera: cam, overlay: null, timeScale: 1, mode: 'ship', H: { contacts: [] }, ui, audio: { play() {} }, input: { has: () => false, axis: () => 0, lock() {} }, openOverlay(n) { if (this.overlay) return false; this.overlay = n; return true; }, closeOverlay() { this.overlay = null; this.timeScale = 1; }, setTarget(t) { P.target = t; }, cameraFrame() { cam.position.copy(P.pos).add(V(0, 120, 500)); } };
  const make = (T, o) => Object.assign(Object.create(T.prototype), { game: g, view, shown: false }, o), cmd = g.command = make(Command, { sel: new Set(), fleet: [], nums: new Map(), told: new Map(), said: 0, pace: { map: .25, rts: 1 }, can: {}, armed: null, piloting: false, lent: false, flag: P, trackT: 0 });
  const rts = g.rts = make(Rts, { cam: { x: 0, y: 0, z: 0, d: 1500, yaw: 0, pitch: .6 }, goal: { x: 0, y: 0, z: 0, d: 1500, yaw: 0, pitch: .6 }, mid: V(), fly: 0, from: { pos: V(), quat: new THREE.Quaternion(), fov: 55, near: 1 }, gaze: { pos: V(), r: 0, body: null }, eye: V(), ghost: { on: false, pos: V(), lift: 0, base: V() }, gap: 1e9, out: ['', ''], follow: null, back: 0 });
  const look = () => { rts.fly = 0; rts.steer(5); rts.steer(5); rts.camera(cam, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }, at = (p) => { const q = p.clone().project(cam); return [(q.x * .5 + .5) * 1600, (.5 - q.y * .5) * 900]; }, right = (p, shift = false) => { const [x, y] = at(p), o = rts.pick(x, y); rts.order(o, o ? null : rts.spot(x, y), shift); };
  P.shield.set(4, 1, 1); const pips = JSON.stringify(P.shield.pips); cmd.refresh(); rts.open(); look(); const lie = [P, k, foe].map((s) => at(s.pos)); ok('Beim Öffnen liegt der Verband frei über den Karten, der Gegner darüber', lie.every(([x, y]) => x > 80 && x < 1520 && y > 40 && y < 720) && lie[2][1] < Math.min(lie[0][1], lie[1][1]) - 150, lie.map((l) => l.map(Math.round).join('/')).join(', '));
  { const G = { ...rts.goal }, far = [1500, 3000, 4000, 5000].every((D) => { const l = [P, { pos: V(P.pos.x, P.pos.y, P.pos.z - D), radius: 110 }], good = rts.fit(l, 5200); Object.assign(rts.cam, rts.goal); rts.camera(cam, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const [y0, y1] = l.map((s) => at(s.pos)[1]); return good && y0 < 740 && y1 > 40 && y0 - y1 > 200; }); Object.assign(rts.goal, G); ok('Auch weit entfernte Gegner passen mit ins Bild', far, '1,5 bis 5 km'); }
  { const G = { ...rts.goal }, near = rts.goal.d, late = add(w, 'corvette', 0, V(-900, 0, 1500)); tame(late); w.ships.splice(w.ships.indexOf(late), 1); w.ships.splice(1, 0, late); rts.steer(.01); const [x, y] = (look(), at(late.pos)); ok('Wer noch einspringt, kommt mit ins Bild', x > 40 && y < 760 && cmd.fleet.includes(late) && rts.goal.d > near && cmd.fleet.every((s, i) => cmd.number(s) === i), `${Math.round(near)} auf ${Math.round(rts.goal.d)} m`); late.pos.set(0, 0, 30000); w.ships.splice(w.ships.indexOf(late), 1); cmd.refresh(); rts.over(); Object.assign(rts.goal, G); }
  rts.goal.d = 5200; rts.goal.z = 0; look(); ok('Kommandosicht: Klick trifft jedes Schiff', w.ships.every((s) => rts.pick(...at(s.pos)) === s) && !rts.pick(5, 5) && !P.player, `${w.ships.length} Schiffe aus ${(rts.eye.distanceTo(P.pos) / 1000).toFixed(1)} km`);
  rts.select(k, false, false); const only = cmd.sel.size === 1 && cmd.sel.has(k); right(foe.pos); const atk = k.captain.order.type === 'attack' && k.captain.order.target === foe; right(P.pos); const grd = k.captain.order.type === 'guard' && k.captain.order.target === P; right(st.pos, true); const dck = k.captain.order.type === 'dock';
  const p1 = V(1400, 0, 1300), p2 = V(1400, 0, 100); right(p1); const mv = k.captain.order.type === 'move' && k.captain.order.pos.distanceTo(p1) < 40; right(p2, true); right(foe.pos, true); ok('Rechtsklick gibt den passenden Befehl', only && atk && grd && dck && mv, 'Angriff, Geleit, Andocken, Verlegen');
  for (let i = 0; i < 6; i++) right(p1, true); const full = k.captain.orders.length === 5; k.captain.orders.length = 2; run(w, 80, () => k.captain.order.type !== 'attack'); ok('Befehle werden der Reihe nach ausgeführt', full && events('orderDone').filter((x) => x.ship === k && x.why === 'arrived').length === 2 && k.captain.order.target === foe, `nach ${w.time.toFixed(0)} s beim Angriff`);
  // without an order the helm comes back at once, with one the autopilot goes on until somebody steers
  const used = JSON.stringify(P.shield.pips) !== pips; rts.close(); const free = P.player && !cmd.piloting && g.overlay === null && used && JSON.stringify(P.shield.pips) === pips; rts.open(); cmd.sel.clear(); cmd.sel.add(P); right(V(-300, 0, 2600)); rts.close(); const kept = P.player && cmd.piloting && P.captain.order.type === 'move'; g.input.has = (c) => c === 'KeyA'; cmd.input(DT);
  ok('Ruder kommt zurück, Energie wie zuvor', free && kept && !cmd.piloting && P.captain.order.type === 'free'); rts.open(); cmd.sel.clear(); cmd.sel.add(k); g.take = (s) => { P.player = false; g.player = s; s.player = true; }; cmd.takeOver(); ok('Anderes Schiff übernehmen', g.player === k && k.player && !P.player && g.overlay === null && P.captain.order.type === 'free');
}
{ // where a move order would be the end of the ship, the pointer says so
  const w = world(5), s = add(w, 'cruiser', 0, V()), h = HAZARDS.blackhole[0], o = HAZARDS.orbit[0]; w.hazards = new Hazards(w, HAZARDS.blackhole); const to = V().copy(h.pos).normalize(), hole = danger(w, to.clone().multiplyScalar(11000), [s]), safe = danger(w, V(500, 0, 0), [s]); w.hazards = new Hazards(w, HAZARDS.orbit);
  ok('Tödliche Orte werden angesagt', !!hole && !safe && !!danger(w, V().copy(o.up).multiplyScalar(o.top - 300), [s]) && !danger(w, V(), [s]), hole);
}
if (bad) process.exitCode = 1;
