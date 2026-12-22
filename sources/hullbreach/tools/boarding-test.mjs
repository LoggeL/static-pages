/** Boarding, headless: shields stop shuttles, squads go through doors, vacuum kills, a captured ship really changes sides, nobody appears or vanishes. */
import * as THREE from 'three';
import { Captain } from '../src/sim/ai.js';
import { airlock, BOARD, Boarding, layout } from '../src/sim/boarding.js';
import { World } from '../src/sim/world.js';
import { DeckFight } from '../src/deckfight.js';
import { rng } from '../src/math.js';
import { Walk } from '../src/walk.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), dt = 1 / 60; let bad = 0, spent = 0, steps = 0, peak = 0;
const ok = (c, text) => { if (!c) { bad++; console.log('FEHL', text); } else console.log('ok  ', text); };

function battle(list, seed = 5) {
  const log = [], w = new World({ seed, onEvent: (name, data) => log.push({ name, data, t: w.time }) }); w.log = log;
  const ships = list.map(([classId, side, pos, o = {}], i) => { const s = w.addShip({ classId, side, name: `S${i}`, pos, quat: new THREE.Quaternion(), seed: seed + i, skill: o.skill ?? .6 }); s.player = !!o.player; if (!o.guns) for (const t of s.turrets) t.alive = false; return s; });
  const b = new Boarding(w); b.auto = false; const run = b.step.bind(b); b.step = (d) => { const t = performance.now(); run(d); const ms = performance.now() - t; spent += ms; steps++; if (steps > 300 && ms > peak) peak = ms; }; return { w, b, ships, log };
}
/** Marines of one side wherever they are; must stay the same all the time. */
const count = ({ w, b }, side) => { let n = b.dead[side]; for (const s of w.ships) if (s.side === side) n += b.marines(s); for (const [, A] of b.actions) if (!A.over) for (const s of A.squads) if (s.side === side) n += s.n + s.hurt; for (const p of new Set([...w.craft, ...b.docked])) if (p.pod && p.side === side) n += p.men; for (const q of b.queue) if (q.from.side === side) n += q.men; return n; };
const open = (s, i) => { s.shield.q[i] = 0; s.shield.down[i] = 9; };
const finite = (w) => w.bodies.every((x) => Number.isFinite(x.pos.x + x.vel.x + x.quat.w)) && w.craft.every((x) => Number.isFinite(x.pos.x + x.vel.x + x.quat.w));
/** Runs until `until` returns true, checks the books on the way. */
function run(B, seconds, each = () => {}, until = () => false) {
  const { w, ships } = B, start = [count(B, 0), count(B, 1)], crew = ships.map((s) => s.comp.crew() + s.lostCrew); let books = true, minus = false, i = 0;
  for (; i < seconds * 60 && !until(); i++) { each(i); w.step(dt); if (i % 20 === 0) { if (count(B, 0) !== start[0] || count(B, 1) !== start[1]) books = false; ships.forEach((s, k) => { if (s.comp.crew() + s.lostCrew !== crew[k]) books = false; for (const r of s.comp.rooms) if (r.crew < 0) minus = true; }); if (!finite(w)) minus = true; } }
  return { books, minus, t: i / 60 };
}
const seen = (B, name) => B.log.filter((e) => e.name === name);

{ // 1. a standing shield
  const B = battle([['cruiser', 0, V(700, 0, 0)], ['cruiser', 1, V(0, 0, 0)]]), [s, t] = B.ships, c = B.b.check(s, t); ok(c?.code === 'shield', 'a standing shield side is the reason given'); ok(B.b.launch(s, t) === 0, 'no start against a standing side');
  const all = B.b.marines(s), n = B.b.launch(s, t, 2, { force: true }); let inside = false; const r = run(B, 85, () => { for (const p of B.w.craft) if (p.pod && p.state === 'fly') { const l = t.body.toLocal(p.pos, V()).sub(t.shield.mid).divide(t.shield.axes); if (l.lengthSq() < .98) inside = true; } }, () => B.w.craft.length === 0 && !B.b.queue.length);
  ok(n === 2 && !inside && !seen(B, 'boardClamp').length, 'shuttles stay outside a standing shield'); ok(seen(B, 'shield').length || r.t > BOARD.wait, 'they wait, then turn back'); ok(B.b.marines(s) === all && r.books, `marines are aboard again (${B.b.marines(s)})`);
}
{ // 2. an open side, the way through doors, capture
  const B = battle([['battleship', 0, V(800, 0, 0)], ['cruiser', 1, V(0, 0, 0)], ['destroyer', 1, V(0, 300, 900)], ['cruiser', 0, V(900, 0, 600)]]), [s, t, u, v] = B.ships; const caps = B.ships.map((x) => new Captain(x, B.w)); void caps;
  for (const r of t.comp.rooms) r.crew = Math.floor(r.crew * .7); open(t, 3); ok(!B.b.check(s, t), 'an open side allows it'); ok(B.b.launch(s, t) === 3, 'three shuttles from a battleship');
  const doors = new Set(t.cls.doors.flatMap((d) => [`${d.a}-${d.b}`, `${d.b}-${d.a}`])), was = new Map(); let jump = false, off = false;
  t.ammo.rail = 40; const r = run(B, 150, () => { open(t, 3); for (const x of [s, v]) { x.target = t; x.holdFire = true; } u.target = s; u.holdFire = true; const A = B.b.on(t); if (!A) return; for (const q of A.squads) { const o = was.get(q.id); if (o !== undefined && o !== q.room && !doors.has(`${o}-${q.room}`)) jump = true; was.set(q.id, q.room); } const k = t.has.bridge[0]; if (A.hold[k.id] && t.fn.bridge < .35) off = true; }, () => t.side === 0);
  ok(seen(B, 'boardClamp').length === 3 && seen(B, 'boardBreach').length === 3, 'they clamp on and cut the hull'); ok(!jump && was.size > 3, 'squads move through doors only'); ok(off, 'a held bridge gives no orders'); ok(t.side === 0 && t.captured?.from === 1, `captured after ${r.t.toFixed(0)} s`); ok(r.books && !r.minus, 'the books are right');
  const none = B.w.captains.every((c) => c.ship.side !== 0 || !c.foes?.includes(t)) && B.w.ships.every((x) => x.side !== 0 || (x.target !== t && x.turrets.every((g) => g.target !== t && g.prey !== t))) && B.w.craft.every((c) => c.side !== 0 || c.target !== t); ok(none, 'nobody of the new side aims at it'); ok(!t.dead && t.comp.crew() > 0, 'the ship is whole and its crew alive');
  const hole = Math.max(...t.comp.rooms.filter((x) => seen(B, 'boardBreach').some((e) => e.data.room === x)).map((x) => x.breach)); ok(hole < .05, 'the cut is sealed again'); const again = run(B, 30); ok(!B.w.ships.some((x) => x.side === 0 && x.target === t) && s.target !== t && again.books && !t.dead, 'half a minute later still nobody does'); ok(B.w.nearestFoe(t, 1e5)?.side === 1 && B.b.check(s, t)?.code === 'own', 'its enemies are the others now');
}
{ // 3. enough defenders
  const B = battle([['cruiser', 0, V(700, 0, 0)], ['carrier', 1, V(0, 0, 0)]]), [s, t] = B.ships; open(t, 3); B.b.launch(s, t); const r = run(B, 120, () => open(t, 3), () => seen(B, 'repelled').length); ok(seen(B, 'repelled').length === 1 && t.side === 1, `a full crew throws them out after ${r.t.toFixed(0)} s`); ok(r.books && !r.minus && B.b.marines(t) > 0, 'the books are right');
}
{ // 4. vacuum as a weapon, bolted doors
  const die = (vent) => { const B = battle([['corvette', 0, V(5000, 0, 0)], ['cruiser', 1, V(0, 0, 0), { player: true }]]), t = B.ships[1]; t.marines = 0; const room = t.comp.rooms.find((r) => r.type === 'crew' && r.p > 90), A = B.b.land(t, 0, 12, room.id) && B.b.on(t); room.crew = 0; B.b.lock(t, room.id, true); room.vent = vent; run(B, 24); return A.men(0); }; const air = die(false), none = die(true);
  ok(air >= 11 && none < 6, `venting a bolted room kills intruders: ${12 - none} of 12, without it ${12 - air}`);
  const B = battle([['corvette', 0, V(5000, 0, 0)], ['cruiser', 1, V(0, 0, 0), { player: true }]]), t = B.ships[1]; for (let i = 0; i < 5; i++) B.b.lock(t, 20 + i, true); ok(t.bolts.size === BOARD.bolts, `at most ${BOARD.bolts} rooms bolted`); B.b.land(t, 0, 10, 40); const q = B.b.order(t, 60); const r = run(B, 40, () => {}, () => q.s.room === 60); ok(q.on && q.s.room === 60, `a squad follows an order in ${r.t.toFixed(0)} s`);
}
{ // 5. a flying shuttle is a target
  const B = battle([['cruiser', 0, V(1400, 0, 0)], ['cruiser', 1, V(0, 0, 0), { guns: true }]]), [s, t] = B.ships; open(t, 3); B.b.launch(s, t); const r = run(B, 40, () => open(t, 3)); ok(seen(B, 'boardLost').length > 0, `intact point defence shoots shuttles down (${seen(B, 'boardLost').length} of 2)`); ok(r.books && !r.minus, 'the books are right');
}
{ // 6. the same fight on foot
  const B = battle([['corvette', 0, V(5000, 0, 0)], ['cruiser', 1, V(0, 0, 0)]], 8), [, t] = B.ships, room = t.comp.rooms.find((r) => r.type === 'corridor' && r.def.cells.length > 4), r0 = rng(4); t.skill = .3; const by = t.cls.doors.filter((d) => d.a === room.id || d.b === room.id); const next = t.comp.rooms[by[0].a === room.id ? by[0].b : by[0].a];
  B.b.land(t, 0, 12, next.id); B.b.land(t, 0, 12, room.id); const A = B.b.on(t), W = new Walk(t, next), D = new DeckFight(W, A, 0), still = { lookX: 0, lookY: 0, fwd: 0, side: 0, boost: false, up: false, down: false }; let seen0 = 0, cost = 0, lost = 0, wrong = 0, nan = false, foes = 0;
  const r = run(B, 40, () => { let foe = null; for (const g of D.groups.values()) if (g.side === 1 && !g.done) for (const f of g.figs) if (D.sees(f, W.pos.x, W.pos.y + 1.3, W.pos.z)) foe = f; if (foe) { foes++; W.yaw = Math.atan2(-(foe.x - W.pos.x), -(foe.z - W.pos.z)); W.pitch = Math.atan2(foe.y + 1.1 - W.pos.y - 1.68, Math.hypot(foe.x - W.pos.x, foe.z - W.pos.z)); } if (W.done === 'hurt') { W.done = null; D.health = 1; lost++; } W.done = null; W.oxygen = 1; W.step(dt, still);
    const c0 = performance.now(); D.step(dt, !!foe, r0); cost += performance.now() - c0; seen0 = Math.max(seen0, D.count); for (const g of D.groups.values()) { if (g.s && !g.done && g.s.room === g.room && g.figs.length !== g.s.n && !A.over) wrong++; for (const f of g.figs) { if (!Number.isFinite(f.x + f.y + f.z + f.yaw)) nan = true; const at = t.cls.cellAt([f.x, f.y + .5, f.z]); if (at < 0 || t.cls.room[at] < 0) wrong++; } } });
  ok(seen0 >= 24 && !nan && wrong === 0, `figures follow the squads and stay inside the rooms (${seen0} at once)`); ok(D.kills > 0 && foes > 0, `the player's shots count: ${D.kills} hit, wounded ${lost} times himself`); ok(r.books && !r.minus, 'the books are right'); ok(cost / 2400 < .2, `figures cost ${(cost / 2400).toFixed(3)} ms per frame`);
}
{ // 7. a carrier: rooms that are reached only through the open hangar
  const B = battle([['corvette', 0, V(5000, 0, 0)], ['carrier', 1, V(0, 0, 0)]], 9), [, t] = B.ships, { rooms, doors } = t.comp, { adj } = layout(t.cls); for (const r of rooms) if (adj[r.id].length > 1 || r.type === 'bridge' || r.type === 'cic') r.crew = 0; t.marines = 0; t.player = true; run(B, 3);
  const reach = new Set([t.has.bridge[0].id]), q = [...reach]; for (const k of q) for (const e of adj[k]) if (rooms[e.o].type !== 'hangar' && !reach.has(e.o)) { reach.add(e.o); q.push(e.o); } const cut = rooms.filter((r) => r.type !== 'hangar' && !reach.has(r.id)), F = B.b.reach(t);
  const start = cut.reduce((x, r) => (F[r.id] < F[x.id] ? r : x)), locks = doors.filter(airlock), p0 = locks.map((d) => Math.max(d.A.p, d.B.p)); ok(cut.length > 100 && cut.every((r) => F[r.id] < 1e8), `${cut.length} of ${rooms.length} rooms lie behind the hangar, all within reach`);
  B.b.land(t, 0, 12, start.id); const A = B.b.on(t); let least = 99, inHall = 0, cycles = 0, last = false; const r = run(B, 110, () => { least = Math.min(least, A.men(0)); const s = A.squads.find((x) => x.side === 0); if (!s) return; if (rooms[s.room].type === 'hangar') inHall += dt; if (s.lock && s.cut > 0 && !last) cycles++; last = s.lock && s.cut > 0; }, () => t.side === 0);
  ok(cycles >= 2 && inHall > 2 && least === 12, `a squad crosses the airless hangar in ${inHall.toFixed(0)} s, nobody dies (${least} of 12)`); ok(t.side === 0 && r.books, `and takes the bridge after ${r.t.toFixed(0)} s`);
  ok(locks.every((d, i) => airlock(d) && Math.max(d.A.p, d.B.p) > p0[i] - 3), 'the airlocks keep the air in');
  const d = locks.find((x) => x.kind === 'door'), W = new Walk(t, d.A.type === 'hangar' ? d.B : d.A), D = new DeckFight(W, A, 0), c = t.cls.centre(d.c), N = [[1, 0, 0], [-1, 0, 0], 0, 0, [0, 0, 1], [0, 0, -1]][d.d], shot = () => D.sight(c[0], c[1], c[2], N[0], 0, N[2], 20), a = shot(); W.open[d.id] = 1; ok(a <= 2.01 && shot() > 3, 'no shot passes a closed airlock');
}
{ // 8. a bastion: out of reach as long as it is whole, within reach of three parties once whole sectors are gone
  const storm = (hits) => {
    const B = battle([['corvette', 0, V(9000, 0, 0)], ['bastion', 1, V(0, 0, 0)]], 6), [s, t] = B.ships, { rooms } = t.comp; if (hits) { const L = rooms.filter((r) => ['crew', 'armory', 'corridor', 'mess'].includes(r.type)).sort((p, q) => p.def.centre[2] - q.def.centre[2]); for (let i = 0; i < hits; i++) B.w.explode(t.body.toWorld(V(...L[i * 4].def.centre), V()), V(0, 0, 0), { r: 11, power: 300, body: t.body, inside: true }); run(B, 6); }
    const guard = B.b.guard(t), odds = B.b.odds(36, t), F = B.b.reach(t), E = layout(t.cls).entries.filter((e) => e.f === 5 && !rooms[e.room].lost && F[e.room] < 1e8).sort((p, q) => F[p.room] - F[q.room]); for (let i = 0; i < 4; i++) B.b.land(t, 0, 11, E[i * 2].room, s); const A = B.b.on(t), r = run(B, 170, undefined, () => !!A.over || t.dead);
    return { over: t.dead ? 'dead' : A.over, guard, odds, share: t.comp.crew() / t.crewMax, left: A.men(1), books: r.books };
  }, whole = storm(0), torn = storm(40);
  ok(whole.over === 'repelled' && whole.left > 30, `44 marines cannot take a whole bastion (${whole.guard.toFixed(0)} defenders, ${whole.left} left, odds ${whole.odds.toFixed(2)})`); ok(torn.over === 'captured' && torn.guard < whole.guard * .7, `after heavy hits they can (${torn.guard.toFixed(0)} defenders, odds ${torn.odds.toFixed(2)})`); ok(whole.books && torn.books, 'the books are right');
}
{ // 9. a raid on the player: only through an open side, not again within three minutes; nobody shells a ship with own marines aboard
  const B = battle([['cruiser', 0, V(0, 0, 0), { player: true }], ['cruiser', 1, V(900, 0, 0)], ['lancer', 1, V(900, 200, 500)]], 7), [p, c1, c2] = B.ships; for (const s of [c1, c2]) { s.target = p; s.ammo.missile = s.ammo.torpedo = 0; B.w.captains.push(new Captain(s, B.w)); } B.b.auto = true; B.b.fate = { on: true, t: 1, skill: .58 }; let calm = 0, held = false;
  run(B, 12); calm = seen(B, 'board').length; run(B, 60, () => { open(p, 3); if (B.b.on(p) && c1.hush && c1.holdFire) held = true; }); const first = seen(B, 'board'), again = () => seen(B, 'board').some((e) => e.t > first[0].t + 10);
  ok(calm === 0 && first.length > 0, `a raid waits for an open side (${first.length} shuttles)`); ok(seen(B, 'boardClamp').length > 0 && held, 'its ships hold their fire while it is aboard'); B.b.fate.on = true; run(B, 60, () => open(p, 3)); ok(!again() && B.b.fate.t > first[0].t + 179, 'no second one within three minutes');
}
const mean = spent / steps; ok(mean < .1, `cost ${mean.toFixed(3)} ms per step, peak ${peak.toFixed(1)} ms`);
process.exit(bad ? 1 : 0);
