/** Shields: which side is hit, what holds, what gets through, how energy moves. `--tactics` prints a table of torpedo tactics. */
import * as THREE from 'three';
import { PIPS, SIDES } from '../src/sim/shield.js';
import { WEAPONS } from '../src/sim/weapons.js';
import { World } from '../src/sim/world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), DT = 1 / 60;
let bad = 0; const ok = (name, pass, info = '') => { if (!pass) bad++; console.log(`${pass ? 'ok  ' : 'FEHL'} ${name}${info ? ` (${info})` : ''}`); };
const log = []; const world = (seed = 1) => { log.length = 0; return new World({ seed, onEvent: (n, x) => log.push([n, x]) }); };
const ship = (w, classId, side, pos, yaw = 0, skill = .58) => w.addShip({ classId, side, name: classId, pos, quat: new THREE.Quaternion().setFromAxisAngle(UP, yaw), skill, seed: w.nextId * 7 });
const quiet = (s) => { for (const t of s.turrets) t.alive = false; };

if (!process.argv.includes('--tactics')) {
  // one shot from each direction meets the side that looks at it
  const from = [V(0, 0, -900), V(0, 0, 900), V(-900, 0, 0), V(900, 0, 0)];
  for (let i = 0; i < 4; i++) {
    const w = world(), T = ship(w, 'cruiser', 1, V()), O = { side: 0, vel: V(), stats: { hits: 0 } }; quiet(T); const n = T.body.cells.length;
    w.fire(O, 'cannon', from[i], from[i].clone().negate().normalize(), { ...WEAPONS.cannon, spread: 0 }); for (let k = 0; k < 90; k++) w.step(DT);
    const h = log.filter((l) => l[0] === 'shield').map((l) => l[1].side); ok(`Schuss trifft ${SIDES[i]}`, h.length === 1 && h[0] === i && T.body.cells.length === n && T.comp.rooms.every((r) => !r.breach), h.map((k) => SIDES[k]).join(', '));
  }
  { const w = world(), T = ship(w, 'cruiser', 1, V()), O = { side: 0, vel: V(), stats: { hits: 0 } }; quiet(T); T.shield.down[3] = 9; T.shield.q[3] = 0;
    for (let k = 0; k < 6; k++) w.fire(O, 'heavy', V(700, 0, k * 12 - 36), V(-1, 0, 0), { ...WEAPONS.heavy, spread: 0 }); for (let k = 0; k < 90; k++) w.step(DT); ok('Gebrochene Seite lässt Treffer durch', T.comp.rooms.some((r) => r.breach > 0)); }
  { const w = world(), T = ship(w, 'cruiser', 1, V()), O = { side: 0, vel: V(), stats: { hits: 0 } }; quiet(T); for (let k = 0; k < 4; k++) w.fire(O, 'rail', V(700, 0, k * 12 - 24), V(-1, 0, 0), { ...WEAPONS.rail, spread: 0 });
    for (let k = 0; k < 40; k++) w.step(DT); ok('Railgun schlägt gedämpft durch den Schild', T.shield.q[3] < 1 && O.stats.hits > 0, `${O.stats.hits} Treffer`); }
  { const w = world(), T = ship(w, 'corvette', 1, V()); quiet(T); const S = T.shield; S.q = [.2, .2, .2, .2]; const t = (p) => { S.q = [.2, .2, .2, .2]; S.set(...p); for (let k = 0; k < 300; k++) S.step(DT); return S.q.reduce((a, b) => a + b); }; const a = t([0, 3, 3]), b = t([2, 2, 2]), c = t([4, 1, 1]);
    ok('Mehr Energie lädt den Schild schneller', a < b && b < c, [a, b, c].map((x) => x.toFixed(2)).join(' < '));
    S.even(); S.focus = 0; S.q = [.3, 1, 1, 1]; for (let k = 0; k < 600; k++) S.step(DT); ok('Verstärkte Seite zieht Ladung ab', S.q[0] > 1 && S.q[1] < .9, S.q.map((q) => q.toFixed(2)).join(' '));
    let sum = true; for (let k = 0; k < 40; k++) { S.boost(['shield', 'engine', 'weapon'][(k * 7) % 3]); const p = Object.values(S.pips); if (p.reduce((x, y) => x + y) !== PIPS || p.some((x) => x < 0 || x > 4)) sum = false; } ok('Es bleiben immer sechs Energiepunkte', sum); }
  { const w = world(), T = ship(w, 'cruiser', 1, V()); quiet(T); const p = V(T.shield.axes.x * .8, 0, 0); ok('Wer im Schild ist, schießt darunter durch', T.shield.enter(p, V()) === null && T.shield.enter(V(700, 0, 0), V()) !== null); }
  // the player is told what became of every missile, so each launch has to end in exactly one report
  { const w = world(3), A = ship(w, 'cruiser', 0, V(0, 0, 1500)), B = ship(w, 'cruiser', 1, V(-200, 0, 0), Math.PI / 2), C = ship(w, 'corvette', 1, V(500, 60, 200)); for (const s of [A, B, C]) { s.holdFire = true; for (const t of s.turrets) if (t.type !== 'pdc') t.alive = false; }
    for (let k = 0; k < 60 * 67; k++) { if (k % 240 === 0 && k < 1200) { const T = k % 480 ? C : B; A.salvo(T, 6); A.torpedo(T); if (k === 240) B.shield.q.fill(0), B.shield.down.fill(30); } w.step(DT); }
    const ends = new Map(); for (const [n, x] of log) if (n === 'strike' || n === 'intercept') ends.set(x.m, (ends.get(x.m) || 0) + 1); const all = log.filter((l) => l[0] === 'launch').map((l) => l[1].m);
    const kinds = ['strike', 'intercept'].map((n) => log.filter((l) => l[0] === n).length); ok('Jeder Start endet mit genau einer Meldung', all.length > 20 && all.every((m) => ends.get(m) === 1), `${all.length} Starts, ${kinds[0]} Einschläge, ${kinds[1]} Abschüsse, ${all.filter((m) => !ends.has(m)).length} ohne, ${[...ends.values()].filter((n) => n > 1).length} doppelt`); }
} else {
  const rows = [['Torpedo auf vollen Schild', {}], ['Torpedo auf offene Seite', { open: 1 }], ['offene Seite, Raketen zugleich', { open: 1, salvo: 0 }], ['offene Seite, Raketen 1,5 s danach', { open: 1, salvo: 1.5 }], ['offene Seite, Raketen 3 s später', { open: 1, salvo: 3 }], ['offene Seite, Raketen 1,5 s davor', { open: 1, salvo: 0, wait: 1.5 }], ['offene Seite, 2 Torpedos', { open: 1, two: 1 }], ['Ziel ohne Nahbereichsabwehr', { open: 1, nopdc: 1 }], ['6 Raketen auf vollen Schild', { only: 1, salvo: 0 }], ['voller Schild, Raketen und Torpedo', { salvo: 0 }]];
  for (const cls of process.argv.includes('--one') ? [process.argv.at(-1)] : ['destroyer', 'cruiser']) for (const [name, o] of rows) {
    const N = 10, r = { shield: 0, hit: 0, shot: 0, miss: 0, cells: 0, broke: 0 }; let eta = 0;
    for (let k = 0; k < N; k++) {
      const w = world(k + 1), D = o.dist || 1800, A = ship(w, 'cruiser', 0, V(0, 0, D)), T = ship(w, cls, 1, V(), Math.PI / 2); A.holdFire = true; for (const t of A.turrets) t.alive = false; for (const t of T.turrets) if (t.type !== 'pdc' || o.nopdc) t.alive = false;
      const S = T.shield, side = S.facing(A.pos), n0 = T.body.cells.length, hold = () => { if (o.open) { S.q[side] = 0; S.down[side] = 9; } }; let tor = 0;
      for (let t = 0; t < 26; t += DT) { hold(); if (!o.only && !tor && t >= (o.wait || 0)) A.torpedo(T), tor = 1; if (o.two && t > 3.5 && tor < 2) { A.torpT = 0; A.torpedo(T); tor = 2; } if (o.salvo !== undefined && !A.done && t >= o.salvo) { A.done = 1; A.salvo(T, 6); } w.step(DT); }
      for (const [e, x] of log) { if (e === 'strike' && x.m.side === 0 && (o.only || x.m.kind === 'torpedo')) { if (x.shield) r.shield++; else if (x.ship) { r.hit++; eta += x.m.age; } else r.miss++; } if (e === 'intercept' && x.m.side === 0 && (o.only || x.m.kind === 'torpedo')) r.shot++; if (e === 'shieldDown' && x.ship === T) r.broke++; }
      r.cells += n0 - T.body.cells.length;
    }
    console.log(`${cls.padEnd(10)} ${name.padEnd(34)} Treffer ${r.hit}  Schild ${r.shield}  abgeschossen ${r.shot}  vorbei ${r.miss}  Seite gebrochen ${r.broke}  Teile je Lauf ${(r.cells / N).toFixed(0)}${r.hit ? `  Flugzeit ${(eta / r.hit).toFixed(1)} s` : ''}`);
  }
}
if (bad) process.exitCode = 1;
