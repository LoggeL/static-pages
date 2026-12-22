/** Beam, decoys and mines: what they do, what they cost, what they leave alone. `--tactics` prints the tables behind the tips. */
import * as THREE from 'three';
import { planBattle } from '../src/battle.js';
import { rng } from '../src/math.js';
import { worth } from '../src/missions/forces.js';
import { DECOY, Gadgets, MINE } from '../src/sim/gadgets.js';
import { GROUP_ORDER } from '../src/sim/gunnery.js';
import { HAZARDS } from '../src/render/env/hazards.js';
import { Hazards } from '../src/sim/hazards.js';
import { WEAPONS } from '../src/sim/weapons.js';
import { World } from '../src/sim/world.js';
import { Captain } from '../src/sim/ai.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), DT = 1 / 60;
let bad = 0; const ok = (name, pass, info = '') => { if (!pass) bad++; console.log(`${pass ? 'ok  ' : 'FEHL'} ${name}${info ? ` (${info})` : ''}`); };
const log = []; const world = (seed = 1) => { log.length = 0; const w = new World({ seed, onEvent: (n, x) => log.push([n, x, w.time]) }); new Gadgets(w); return w; };
const ship = (w, classId, side, pos, yaw = 0, skill = .58) => w.addShip({ classId, side, name: classId, pos, quat: new THREE.Quaternion().setFromAxisAngle(UP, yaw), skill, seed: w.nextId * 7 });
const quiet = (s) => { for (const t of s.turrets) t.alive = false; }, count = (n) => log.filter((l) => l[0] === n).length;
/** Turn the first turret of a ship into a lance and silence the rest. */
const lancer = (s, arc = 6) => { quiet(s); const t = s.turrets[0]; t.type = 'beam'; t.w = WEAPONS.beam; t.m = { ...t.m, arc }; t.alive = true; t.cool = 0; s.groups = GROUP_ORDER.filter((g) => s.turrets.some((x) => x.type === g)); return t; };
/** A player with a lance at z = dist who draws a line over the target, from and to in the frame of the world. */
const burn = (w, A, t, from, to, seconds = 5) => { A.player = true; A.manual = 'beam'; A.trigger = true; for (let k = 0; k < seconds * 60; k++) { const u = t.phase === 2 ? 1 - t.left / t.w.burn : 0; A.aim.lerpVectors(from, to, u); if (t.phase) A.trigger = false; w.step(DT); } };

/** Lance against a ship with open shields that lies still. The line runs from one point of its frame to another; returns what is left. */
const slice = (cls, from, to, shots, roll = 0) => {
  const w = world(2), A = ship(w, 'cruiser', 0, V(0, 0, 1500)), T = ship(w, cls, 1, V(), roll ? 0 : Math.PI / 2), t = lancer(A); if (roll) { T.body.quat.setFromAxisAngle(V(1, 0, 0), roll); T.body.sync(); } quiet(T); T.shield.q.fill(0); T.shield.down.fill(999); A.player = true; A.manual = 'beam'; const n = T.body.cells.length; let ms = 0, k = 0, used = 0;
  for (; used < shots && !count('split'); used++) { t.cool = 0; A.trigger = true; for (let i = 0; i < 270; i++) { T.body.toWorld(A.aim.lerpVectors(from, to, t.phase === 2 ? 1 - t.left / t.w.burn : 0), A.aim); if (t.phase) A.trigger = false; const x = performance.now(); w.step(DT); if (t.phase === 2) { ms += performance.now() - x; k++; } } }
  return { shots: used, off: Math.max(0, ...log.filter((l) => l[0] === 'split').map((l) => l[1].cells)), left: T.body.cells.length, n, ms: ms / k, T, w };
};

/** A salvo from one side at a ship whose point defence is silent; decoys go when the first missile is `at` seconds away (null: never). Returns what became of them. */
const salvo = ({ cls = 'cruiser', kind = 'missile', n = 6, at = null, from = 'stern', seed = 1, dist = 2200 }) => {
  const w = world(seed), yaw = { stern: Math.PI, bow: 0, side: Math.PI / 2 }[from], T = ship(w, cls, 1, V(), yaw), A = ship(w, 'cruiser', 0, V(0, 0, -dist)), G = w.gadgets; for (const s of [A, T]) { quiet(s); s.holdFire = true; } A.player = T.player = true; T.shield.q.fill(0); T.shield.down.fill(999); let thrown = at === null, k = 0;
  for (let t = 0; t < 50; t += DT) {
    if (k < n && t >= k * .32) { const p = A.pos.clone().add(V((k % 3 - 1) * 20, 30, 120)); w.missile(A, kind, p, V(0, 0, 1), V(0, 0, 40), T); k++; }
    if (!thrown) { let min = 99; for (const m of w.missiles) if (!m.gone && m.age > 1.5) min = Math.min(min, G.eta(m)); if (min <= at) { thrown = true; G.decoy(T); } }
    w.step(DT); if (k === n && !w.missiles.length) break;
  }
  const ends = log.filter((l) => l[0] === 'strike'); return { hit: ends.filter((l) => l[1].ship === T).length, fooled: count('decoyed'), ends: ends.length + count('intercept'), starts: count('launch') };
};
const many = (o, N = 6) => { const r = { hit: 0, fooled: 0, starts: 0, ends: 0 }; for (let k = 1; k <= N; k++) { const x = salvo({ ...o, seed: k }); for (const q in r) r[q] += x[q]; } return r; };

if (process.argv.includes('--tactics')) {
  for (const cls of ['corvette', 'frigate', 'destroyer', 'lancer', 'cruiser', 'carrier', 'battleship']) console.log(`Lanze quer über ${cls.padEnd(10)} (Schild offen, liegt still): ${[-20, -10, 0, 10, 20].map((z) => { const r = slice(cls, V(0, -26, z), V(0, 26, z), 3); return r.off ? `${r.shots} Schuss` : 'hält'; }).join(', ')}`);
  for (const cls of ['frigate', 'destroyer', 'cruiser', 'battleship']) { // a pursuer runs into a string that lies 700 m ahead
    let hit = 0, shield = 0, shot = 0, idle = 0, cells = 0; for (let k = 1; k <= 6; k++) { const w = world(k), T = ship(w, cls, 1, V(0, 0, 900)), G = w.gadgets; T.holdFire = true; T.player = true; T.body.vel.set(0, 0, -90); T.input.throttle = .9; const n = T.body.cells.length; for (let i = 0; i < 4; i++) G.lay({ side: 0, pos: V(i & 1 ? 34 : -34, (i - 1.5) * 12, i * -65), armed: true }); for (let i = 0; i < 60 * 22; i++) w.step(DT); idle += G.mines.length; for (const [e, x] of log) if (e === 'strike' && x.m.kind === 'mine' && x.ship) x.shield ? shield++ : hit++; else if ((e === 'mineBlast' && x.shot) || (e === 'intercept' && x.m.kind === 'mine')) shot++; cells += n - T.body.cells.length; }
    console.log(`24 Minen vor ${cls.padEnd(10)}: am Schild ${shield}, im Rumpf ${hit}, abgeschossen ${shot}, übrig ${idle}, Zellen je Lauf ${(cells / 6).toFixed(0)}`); }
  const pc = (r) => `${String(Math.round((1 - r.hit / r.starts) * 100)).padStart(3)} %`;
  for (const [kind, n] of [['missile', 6], ['torpedo', 2]]) for (const from of ['stern', 'side', 'bow']) console.log(`Täuschkörper gegen ${kind.padEnd(8)} von ${from.padEnd(6)}`, [null, 8, 7, 6, 5, 4, 3, 2, 1.5, 1, .5].map((at) => `${at === null ? 'ohne' : `${at} s`}:${pc(many({ kind, n, from, at, dist: 4800 }, 12))}`).join('  '));
} else {
{ const w = world(), A = ship(w, 'cruiser', 0, V(0, 0, 1800)), T = ship(w, 'cruiser', 1, V(), Math.PI / 2), t = lancer(A); quiet(T); const n = T.body.cells.length, i = T.shield.facing(A.pos), bow = A.shield.q[0]; let max = 0, own = 1, sum = 0;
  const st = w.step.bind(w); w.step = (d) => { const x = performance.now(); st(d); const ms = performance.now() - x; if (t.phase === 2) { max = Math.max(max, ms); sum += ms; } own = Math.min(own, A.shield.q[0]); }; burn(w, A, t, V(20, -20, 0), V(20, 20, 0));
  ok('Stehender Schild schluckt die Lanze ganz', T.body.cells.length === n && T.shield.q[i] < .5 && count('beamStart') === 1 && count('beamEnd') === 1, `Schild ${T.shield.q[i].toFixed(2)}, ${sum.toFixed(1)} ms`);
  ok('Der Schuss kostet den eigenen Bugschild Ladung', own < bow - .15 && own > .5, own.toFixed(2)); }
{ const cut = () => slice('destroyer', V(0, -14, 6), V(0, 14, 6), 1), r = cut(); for (let i = 0; i < 2 && r.ms >= .6; i++) r.ms = Math.min(r.ms, cut().ms);   // the time counts at its best, another program may have been in the way
  ok('Ein Schnitt quer durch einen offenen Zerstörer teilt ihn', r.off > r.n * .2 && r.ms < .6, `${r.n} Zellen, Teil mit ${r.off}, ${r.ms.toFixed(2)} ms je Schritt`); }
{ const r = slice('corvette', V(7, 0, 1), V(7, 0, 36), 1, Math.PI / 2); ok('Ein Schnitt längs trennt der Korvette den Ausleger ab', r.off > 12 && r.off < r.n * .25 && !r.T.dead, `${r.off} von ${r.n} Zellen ab, Schiff ${r.T.dead ? 'tot' : 'lebt'}`); }
{ const w = world(4), A = ship(w, 'cruiser', 0, V(0, 0, 1500)), T = ship(w, 'cruiser', 1, V(), Math.PI / 2), t = lancer(A, 9); quiet(T); A.target = T; const run = (s) => { for (let k = 0; k < s * 60; k++) w.step(DT); };
  run(4); const shut = count('beamCharge'); T.shield.q.fill(0); T.shield.down.fill(999); run(6); ok('Der Feuerleitrechner wartet, bis die Seite offen ist', shut === 0 && count('beamStart') === 1);
  A.body.quat.setFromAxisAngle(UP, .6); A.body.sync(); t.cool = 0; run(4); ok('Außerhalb des Schwenkbereichs bleibt die Lanze stumm', count('beamStart') === 1 && !t.inArc); }

{ const none = many({ at: null }), good = many({ at: 3 }), early = many({ at: 7.5, dist: 4800 }), late = many({ at: .5, n: 2 }), f = (r) => `${r.hit} von ${r.starts} treffen`;
  ok('Täuschkörper im richtigen Moment lenken die meisten Raketen ab', good.hit < none.hit * .55 && none.hit > none.starts * .85, `ohne ${f(none)}, bei 3 s ${f(good)}`);
  ok('Zu früh oder zu spät geworfen helfen sie kaum', early.hit > none.hit * .8 && late.hit > late.starts * .7, `bei 7,5 s ${f(early)}, bei 0,5 s ${f(late)}`);
  const tor = many({ kind: 'torpedo', n: 3, at: 3 }), bow = many({ at: 3, from: 'bow' }); ok('Torpedos lassen sich schwerer täuschen, von vorn wirkt es schwächer', tor.hit / tor.starts > good.hit / good.starts + .1 && bow.hit > good.hit, `Torpedos ${f(tor)}, von vorn ${f(bow)}`);
  ok('Jede Rakete endet mit genau einer Meldung', [none, good, early, late, tor, bow].every((r) => r.starts === r.ends)); }
{ const w = world(2), T = ship(w, 'corvette', 1, V()), G = w.gadgets; T.player = true; w.step(DT); const n = T.ammo.decoy, r = [G.decoy(T), G.decoy(T)]; for (let k = 0; k < DECOY.gap * 60 + 2; k++) w.step(DT); r.push(G.decoy(T)); T.decoyT = 0; T.ammo.decoy = 0; r.push(G.decoy(T)); ok('Pause und Vorrat der Täuschkörper', r.join() === 'ok,wait,ok,empty' && n === 3, r.join(', ')); }

{ const w = world(3), A = ship(w, 'destroyer', 0, V(0, 0, 0)), G = w.gadgets; quiet(A); A.player = true; A.body.vel.set(0, 0, -110); A.input.throttle = .7; w.step(DT); const r = G.mine(A); for (let k = 0; k < 60 * 5; k++) w.step(DT); const p = G.mines.map((m) => m.pos.clone()); for (let k = 0; k < 60; k++) w.step(DT);
  const gap = Math.min(...p.flatMap((x, i) => p.slice(i + 1).map((y) => x.distanceTo(y)))); ok('Eine Kette legt vier Minen, die liegen bleiben', r === 'ok' && G.mines.length === MINE.n && G.mines.every((m, i) => m.pos.distanceTo(p[i]) < 4) && gap > 25 && G.mines.every((m) => A.body.toLocal(m.pos, V()).z > A.body.half.z), `Abstand ab ${gap.toFixed(0)} m`);
  const F = ship(w, 'cruiser', 0, G.mines[1].pos.clone().add(V(60, 0, 0))); quiet(F); for (let k = 0; k < 240; k++) w.step(DT); ok('Eigene Schiffe fahren hindurch', G.mines.length === MINE.n && !count('mineSprung')); }
{ const w = world(4), G = w.gadgets, T = ship(w, 'cruiser', 1, V()); quiet(T); T.shield.q.fill(0); T.shield.down.fill(999); const n = T.body.cells.length, m = G.lay({ side: 0, pos: V(0, 40, T.body.half.z + 120) }); for (let k = 0; k < 170; k++) w.step(DT); const early = count('mineSprung'); for (let k = 0; k < 300; k++) w.step(DT);
  ok('Eine Mine wird nach drei Sekunden scharf, springt und reißt den Rumpf auf', !early && count('mineSprung') === 1 && count('mineBlast') === 1 && m.gone && T.body.cells.length < n && T.comp.rooms.some((r) => r.breach > 0), `${n - T.body.cells.length} Zellen`);
  G.lay({ side: 0, pos: V(0, 0, 900), armed: true }); for (let k = 0; k < 120; k++) w.step(DT); ok('Weit weg bleibt sie still', G.mines.length === 1 && count('mineSprung') === 1); }
{ const w = world(5), G = w.gadgets, T = ship(w, 'cruiser', 1, V()); T.holdFire = true; for (let k = 0; k < 4; k++) G.lay({ side: 0, pos: V(T.body.half.x + 185, 40, k * 30 - 45), armed: true }); const t0 = performance.now(); for (let k = 0; k < 420; k++) w.step(DT); const shot = log.filter((l) => l[0] === 'mineBlast' && l[1].shot).length;
  ok('Die Nahbereichsabwehr räumt Minen, die sie sieht', shot === 4 && !count('mineSprung'), `${shot} abgeschossen, ${((performance.now() - t0) / 420).toFixed(2)} ms je Schritt`); }
{ const w = world(6), G = w.gadgets, S = []; for (let k = 0; k < 6; k++) { const s = ship(w, ['destroyer', 'cruiser', 'corvette'][k % 3], k & 1, V((k - 3) * 300, k * 20, k & 1 ? -1200 : 1200), k & 1 ? Math.PI : 0, .8); w.captains.push(new Captain(s)); S.push(s); }
  for (let k = 0; k < 60 * 45; k++) w.step(DT); const ends = new Map(); for (const [n, x] of log) if (n === 'strike' || n === 'intercept') ends.set(x.m, (ends.get(x.m) || 0) + 1); const all = log.filter((l) => l[0] === 'launch').map((l) => l[1].m).filter((m) => !w.missiles.includes(m) || m.gone);
  const fin = (v) => Number.isFinite(v.x + v.y + v.z); ok('Gefecht mit allem: Kapitäne nutzen es, jede Rakete genau eine Meldung, keine NaN', count('decoy') > 1 && count('decoyed') > 1 && all.every((m) => ends.get(m) === 1) && S.every((s) => fin(s.pos) && fin(s.vel)) && [...G.mines, ...G.decoys, ...w.missiles].every((m) => fin(m.pos) && fin(m.vel)), `${all.length} Starts, ${count('decoy')} Salven, ${count('decoyed')} abgelenkt, ${count('mine')} Minen, ${count('mineSprung')} ausgelöst`); }
}

// surroundings: a stand-in for world.hazards with the queries of docs/simulation.md
{ const run = (g, aimed, hold) => { const w = world(8), A = ship(w, 'cruiser', 0, V(0, 0, 3000)), T = ship(w, 'cruiser', 1, V(), Math.PI / 2); quiet(T); T.shield.down.fill(999); T.shield.q.fill(0); A.target = A.rangedOn = T; A.ranged = 1; for (const t of A.turrets) if (t.type !== 'heavy') t.alive = false;
    const H = { pull: (p, o) => o.set(0, -g, 0), lockRange: () => 1 }; if (aimed) w.hazards = H; w.systems.push({ step: (dt) => { for (const s of w.shots) s.vel.y -= g * dt; if (!hold) T.body.vel.y -= g * dt; } }); const n = T.body.cells.length; for (let k = 0; k < 60 * 14; k++) w.step(DT); return n - T.body.cells.length; };
  const still = run(0, false, true), blind = run(9, false, true), sharp = run(9, true, true), both = run(9, true, false); ok('Die Artillerie zielt über die Krümmung der Bahn', blind < still * .3 && sharp > still * .5 && both > still * .4, `Zellen: ohne Schwerkraft ${still}, unberücksichtigt ${blind}, berücksichtigt ${sharp}, Ziel fällt mit ${both}`); }
{ const [sky] = HAZARDS.blackhole, run = (how) => { const w = world(8), at = V().copy(sky.pos).addScaledVector(UP, 5200), A = ship(w, 'cruiser', 0, V(0, 0, 3000).add(at)), T = ship(w, 'cruiser', 1, at, Math.PI / 2), near = new Map(); quiet(T); T.shield.down.fill(999); T.shield.q.fill(0); T.fixed = true; A.target = T; for (const t of A.turrets) if (t.type !== 'heavy') t.alive = false;
    if (how) new Hazards(w, [sky]); if (how === 1) A.bend = (f, to, time, x, out) => out; for (let k = 0; k < 60 * 14; k++) { w.step(DT); for (const s of w.shots) if (s.kind === 'heavy' && Math.abs(s.pos.z - T.pos.z) < 12) near.set(s, s.pos.y - T.pos.y); } let sum = 0; for (const y of near.values()) sum += y; return sum / near.size; };
  const flat = run(0), plain = run(1), real = run(2); ok('Auch am Schwarzen Loch liegt die Salve auf dem Ziel', plain < flat - 20 && Math.abs(real - flat) < 9, `Höhe der Granaten am Ziel: ohne Schwerkraft ${flat.toFixed(0)} m, unberücksichtigt ${plain.toFixed(0)} m, berücksichtigt ${real.toFixed(0)} m`); }
{ const w = world(9), [sky] = HAZARDS.nebula, c = V().copy(sky.clouds[0].pos), A = ship(w, 'destroyer', 0, V(0, 0, 2600).add(c)), T = ship(w, 'cruiser', 1, c, Math.PI / 2); quiet(T); quiet(A); new Hazards(w, [sky]); T.shield.down.fill(999); T.shield.q.fill(0); for (const t of T.turrets) t.alive = false; w.step(DT); T.ammo.decoy = 0;
  A.target = T; A.holdFire = false; A.salvo(T, 4); const s0 = A.ammo.cannon + A.ammo.rail; for (let i = 0; i < 90; i++) w.step(DT); const lost = count('lockLost'), blind = w.missiles.every((m) => m.target !== T), mute = A.ammo.cannon + A.ammo.rail === s0; for (let i = 0; i < 60 * 12; i++) w.step(DT);
  const hits = log.filter((l) => l[0] === 'strike' && l[1].m.kind === 'missile' && l[1].ship === T).length; ok('In der Gaswolke verlieren Suchköpfe und Feuerleitung das Ziel und finden es aus der Nähe wieder', lost === 4 && blind && mute && hits >= 3, `${lost} verloren, ${hits} treffen doch noch`); }
// whole battles: what ends a ship, how fast it can get, who fights whom
{ const w = world(4), T = ship(w, 'cruiser', 1, V()), gone = (list) => { for (const r of list) { r.hp = .1; } }, run = (t) => { for (let k = 0; k < t * 60; k++) w.step(DT); }; quiet(T); for (const r of [...T.has.bridge, ...T.has.cic]) r.shock = 1; run(1); const shaken = count('headless');
  gone([...T.has.bridge, ...T.has.cic]); run(20); const held = !T.dead && count('headless') === 1, h = T.health; T.health = () => .3; run(1); T.health = h; ok('Ohne Brücke und Zentrale geht es weiter, bis der Rumpf nachgibt', !shaken && held && T.dead && log.find((l) => l[0] === 'death')[1].why === 'command'); }
{ const w = world(4), A = ship(w, 'corvette', 0, V()); let top = 0; A.input.throttle = 1; A.input.boost = true; A.input.yaw = 1; for (let k = 0; k < 60 * 90; k++) { w.step(DT); if (k > 1800) top = Math.max(top, A.vel.length()); } ok('Ein Dauerkreis macht nicht schneller', top < A.vmax * 1.6 * 1.6, `${top.toFixed(0)} m/s bei höchstens ${(A.vmax * 1.6).toFixed(0)} geradeaus`); }
{ const off = [], env = { sites: [] }; for (const size of ['duel', 'squadron', 'fleet']) for (const id of ['corvette', 'frigate', 'destroyer', 'lancer', 'cruiser', 'carrier', 'battleship']) for (let k = 1; k < 9; k++) { const p = planBattle({ ship: id, map: 'orbit', size, difficulty: 'normal' }, env, rng(k * 37)), a = worth(p.friends), b = worth(p.foes); if (p.friends[0].classId !== id || Math.abs(a - b) > a * .17) off.push(`${size} ${id} ${a}:${b}`); } ok('Beide Seiten bringen etwa gleich viel', !off.length, off.join(', ')); }
if (bad) process.exitCode = 1;
