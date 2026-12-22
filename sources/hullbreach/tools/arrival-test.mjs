/** Arrival out of hyperspace: who is away takes no part, skipping leads to the same places as watching, and after seven seconds everybody is there. */
import * as THREE from 'three';
import { Arrival, BRAKE, LAST, Muster, TUNNEL, formation } from '../src/features/arrival.js';
import { Captain } from '../src/sim/ai.js';
import { World } from '../src/sim/world.js';
import { buildClass } from '../src/ship/generate.js';
import { ORDER } from '../src/ship/classes.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), DT = 1 / 60, Q = [new THREE.Quaternion(), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI)];
let bad = 0; const ok = (name, pass, info = '') => { if (!pass) bad++; console.log(`${pass ? 'ok  ' : 'FEHL'} ${name}${info ? ` (${info})` : ''}`); };
const OWN = ['destroyer', 'corvette', 'corvette', 'cruiser'], FOES = ['cruiser', 'destroyer', 'corvette'];

/** The start of a battle as in game.js, without a picture. */
function battle(own = OWN, foes = FOES, log = null) {
  const w = new World({ seed: 5, onEvent: (n, x) => log?.push([n, x]) }), at = formation(buildClass(own[0]), own.slice(1).map((id) => buildClass(id)));
  own.forEach((id, i) => { const o = i ? at[i - 1] : [0, 0, 0]; add(w, id, 0, V(o[0], o[1], 1900 - o[2])); }); foes.forEach((id, i) => add(w, id, 1, V((i - 1) * 430, 0, -1900)));
  const P = w.ships[0]; P.player = true; P.input.throttle = .4; P.target = w.nearestFoe(P, 1e6); return w;
}
function add(w, classId, side, pos) { const s = w.addShip({ classId, side, name: `${classId}${w.ships.length}`, pos, quat: Q[side], skill: .6, seed: w.nextId * 7 }); s.vel.set(0, 0, side ? 40 : -40); w.captains.push(new Captain(s)); return s; }
const spot = (s) => [...s.pos.toArray(), ...s.vel.toArray(), ...s.body.quat.toArray()].map((x) => +x.toFixed(6)).join(' '), names = (w) => [w.ships, w.bodies.map((b) => b.ship), w.captains.map((c) => c.ship)].map((l) => l.map((s) => s.name).join()).join(' | ');

{ // the same battle, watched and skipped at every stage
  const plain = battle(), want = plain.ships.map(spot), order = names(plain);
  const w = battle(), all = w.ships.slice(), P = all[0], M = new Muster(w, P, { foes: true, seed: 5 }), seen = new Map(), late = []; let early = 0; w.onEvent = (n) => { if (n === 'shot' && M.x < M.until) early++; }; M.exit(); const v0 = P.vel.length(), back = P.pos.z - 1900, first = w.ships.length;
  for (let i = 0; i < 7 * 60 && !M.done; i++) { const slide = new Set(M.sliding.map((l) => l.s)); w.step(DT); M.step(DT); for (const s of all) if (!s.away && !seen.has(s)) { seen.set(s, M.x); if (s !== P) late.push(s); } for (const s of slide) if (!M.sliding.some((l) => l.s === s) && spot(s) !== want[all.indexOf(s)]) ok(`${s.name} steht an seinem Platz`, false, spot(s)); }
  ok('Austritt mit hoher Fahrt, Bremsen auf den Startplatz', first === 1 && v0 > 800 && back > 200 && BRAKE < 2, `${v0.toFixed(0)} m/s, ${back.toFixed(0)} m`);
  ok('Alle da nach höchstens sieben Sekunden', seen.size === all.length && TUNNEL + Math.max(...seen.values()) < 7 && LAST < 4, `${(TUNNEL + Math.max(...seen.values())).toFixed(2)} s`);
  ok('Im Film fällt kein Schuss, danach schon', !early && !all.some((s) => s.release > w.time));
  const mine = late.filter((s) => !s.side); ok('Große zuletzt', mine.every((s, i) => !i || s.cls.length >= mine[i - 1].cls.length), mine.map((s) => s.classId).join(', ')); ok('Reihenfolge der Listen wie ohne Sprung', names(w) === order && P.target?.name === plain.ships[0].target.name);
  for (const t of [0, .4, 1.3, 2.4, 3.2]) { const y = battle(), l = y.ships.slice(), N = new Muster(y, l[0], { foes: true, seed: 5 }); if (t) { N.exit(); while (N.x < t) { y.step(DT); N.step(DT); } } else for (const s of l) if (s.side) N.hide(s);
    const here = new Set(l.filter((s) => !s.away && !N.sliding.some((k) => k.s === s) && t)); N.finish(); const wrong = l.filter((s, i) => !here.has(s) && spot(s) !== want[i]);
    ok(`Überspringen nach ${(t ? TUNNEL + t : 1).toFixed(1)} s: gleicher Stand`, !wrong.length && names(y) === order && l.every((s) => !s.away) && N.done && !l.some((s) => s.holdFire) && y.ships[0].target?.name === plain.ships[0].target.name, wrong.map((s) => s.name).join()); }
}
{ // whoever is away neither shoots nor is shot at
  const log = [], w = battle(['destroyer', 'cruiser'], ['cruiser', 'destroyer'], log), [P, E] = w.ships, foes = w.ships.slice(2), M = new Muster(w, P, { seed: 5 }); M.hide(E); const p0 = spot(E), hp = E.health(), ammo = JSON.stringify(E.ammo); let aimed = 0, hits = 0;
  for (const f of foes) f.pos.z = -300, f.body.sync(); for (let i = 0; i < 60 * 12; i++) { w.step(DT); for (const f of foes) if (f.target === E || f.turrets.some((t) => t.target === E)) aimed++; for (const m of w.missiles) if (m.target === E) aimed++; } for (const [n, x] of log) if ((n === 'hit' || n === 'shield') && x.ship === E || n === 'shot' && x.owner === E) hits++;
  ok('Abwesende sind kein Ziel und feuern nicht', !aimed && !hits && spot(E) === p0 && E.health() === hp && JSON.stringify(E.ammo) === ammo && log.some((l) => l[0] === 'shot'), `${log.filter((l) => l[0] === 'shot').length} Schuss auf dem Feld`);
  M.show(E); w.step(DT); ok('Danach nehmen sie teil', w.ships.includes(E) && w.captains.some((c) => c.ship === E) && spot(E) !== p0);
}
{ // a rock on the way in shortens the run, a mission waits for the enemy
  const w = battle(), P = w.ships[0], sys = { step() { this.n = (this.n || 0) + 1; } }; w.systems.push(sys); w.asteroids.push({ pos: V(10, 0, 2250), vel: V(), r: 60, hp: 1e9, alive: true, quat: new THREE.Quaternion(), spin: V() }); const M = new Muster(w, P, { foes: true, seed: 5, hold: sys }); M.exit();
  const D = P.pos.z - 1900; ok('Bremsweg endet vor einem Felsen', D < 350 - 60 - P.radius && D > 60, `${D.toFixed(0)} m`); M.finish(); w.step(DT); ok('Auftrag wartet auf den Gegner', sys.n === 1);
}
{ // the formation: no two ships close to each other, and nobody rams a friend on the way to battle
  let least = 1e9; for (const id of ORDER) { const l = ['cruiser', 'carrier', 'destroyer', 'corvette', 'corvette'].map((x) => buildClass(x)), f = formation(buildClass(id), l), p = [[0, 0, 0], ...f], c = [buildClass(id), ...l]; for (let i = 0; i < p.length; i++) for (let j = 0; j < i; j++) { const dx = Math.abs(p[i][0] - p[j][0]) - (c[i].n[0] + c[j].n[0]) * 2, dy = Math.abs(p[i][1] - p[j][1]) - (c[i].n[1] + c[j].n[1]) * 1.6; least = Math.min(least, Math.max(dx, dy)); } }
  const log = [], w = battle(['battleship', 'cruiser', 'carrier', 'destroyer', 'corvette', 'corvette'], ['battleship', 'cruiser', 'destroyer'], log); w.ships[0].player = false; for (let i = 0; i < 60 * 25; i++) w.step(DT); const ram = log.filter(([n, x]) => n === 'crash' && x.a && x.b && x.a.side === x.b.side).length;
  ok('Formation hält Abstand', least > 40 && !ram, `mindestens ${least.toFixed(0)} m Luft, ${ram} Rempler in 25 s`);
}
{ // the way out: only from free flight, the own fleet leaves one by one, the flagship last, then the menu or what follows the mission
  let went = '', side = 0, out = 0; for (const next of [null, () => { went = 'next'; }]) {
    went = ''; const w = battle(OWN, []), P = w.ships[0], gone = [], none = { add() {}, remove() {} }, G = { world: w, player: P, env: {}, camera: new THREE.PerspectiveCamera(55, 1.6), input: {}, ui: { node: { classList: none }, settings: { shake: 1 } }, audio: { play() {}, setLoop() {} }, jump: { depart() {} }, views: new Map(), plumes: new Map(), mode: 'ship',
      res: { won: true, mission: next && { next: { run: next } } }, removeShip(s) { gone.push(s.classId); w.ships.splice(w.ships.indexOf(s), 1); w.captains = w.captains.filter((c) => c.ship !== s); }, quit() { went = 'menu'; } }, A = new Arrival(G);
    const early = A.press('Enter'); G.free = true; const go = A.press('Enter'); let t = 0; for (; t < 8 && !went; t += DT) { w.step(DT); A.step(DT); A.dt = DT; if (A.out) { A.camera(G.camera); const k = A.out.list.at(-1), C = G.camera, d = P.pos.clone().sub(C.position); if (k.stage === 1) { C.updateMatrixWorld(); C.updateProjectionMatrix(); side = Math.max(side, Math.abs(d.normalize().dot(P.forward(V())))); const s = P.pos.clone().project(C); out = Math.max(out, Math.abs(s.x), Math.abs(s.y), Math.abs(C.quaternion.length() - 1) * 1e3); } } await null; }
    ok(next ? 'Danach geht es mit dem Feldzug weiter' : 'Absprung aus dem freien Flug', !early && go && gone.join() === 'corvette,corvette,cruiser' && !w.ships.length && went === (next ? 'next' : 'menu') && t < 6 && Number.isFinite(G.camera.position.x + G.camera.quaternion.w), `${t.toFixed(1)} s`);
  }
  ok('Die Kamera sieht den Absprung von der Seite', side > 0 && side < .8 && out < .6, `${(Math.acos(side) * 57.3).toFixed(0)} Grad zur Flugrichtung`);
}
process.exit(bad ? 1 : 0);
