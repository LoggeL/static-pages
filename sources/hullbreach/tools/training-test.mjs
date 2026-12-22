/**
 * The training ground without a browser: it starts for every ship, targets keep still and do not shoot, repair and reset restore, every lesson can be done
 * by a scripted player and by nobody who only watches.
 *   node tools/training-test.mjs                    the test
 *   node tools/training-test.mjs --show frigate     lessons of one ship with times and everything the instructor says
 */
import * as THREE from 'three';
import { planBattle } from '../src/battle.js';
import { rng } from '../src/math.js';
import { LESSONS } from '../src/missions/training.js';
import { HAZARDS } from '../src/render/env/hazards.js';
import { LAYOUT, SPAWN, populate } from '../src/render/env/placement.js';
import { ORDER } from '../src/ship/classes.js';
import { Captain, steer } from '../src/sim/ai.js';
import { Boarding } from '../src/sim/boarding.js';
import { Gadgets } from '../src/sim/gadgets.js';
import { StationCaptain } from '../src/sim/station.js';
import { World } from '../src/sim/world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), DT = 1 / 60, bad = [], check = (ok, text) => { if (!ok) bad.push(text); return ok; };
/** Rocks, spawns and forces of a real map. */
function envOf(id) {
  const L = LAYOUT[id], list = []; if (L.rocks) populate(id, { list, add(pos, r, kind, o) { list.push({ pos: pos.clone(), vel: V(), spin: V(), quat: new THREE.Quaternion(), r, kind, hp: r * r, alive: true, ...o }); } });
  return { spawn: { friend: { pos: V(0, 0, SPAWN), dir: V(0, 0, -1) }, foe: { pos: V(0, 0, -SPAWN), dir: V(0, 0, 1) } }, sites: L.sites, wrecks: L.wrecks || [], asteroids: list, hazards: HAZARDS[id] };
}

/** What the training needs from game.js. */
class Stub {
  constructor(ship, map = 'orbit') {
    const env = this.env = envOf(map), o = { ship, map, mode: 'training', difficulty: 'normal' }; this.mode = 'ship'; this.camMode = 0; this.craft = null; this.said = []; this.count = { shots: 0, foeShots: 0 }; this.score = { foesMax: 0, friendsMax: 0 }; this.audio = { play() {} }; this.jump = { arrive() {}, depart() {} }; this.ui = { message: (t) => this.said.push(t) };
    const W = this.world = new World({ seed: 5, onEvent: (n, x) => { if (n === 'shot' || n === 'launch') this.count[x.owner.side ? 'foeShots' : 'shots']++; this.plan?.mission?.event(n, x); this.ground?.event(n, x); } }); W.asteroids = env.asteroids; W.env = env; new Gadgets(W);
    const plan = planBattle(o, env, rng(5)), all = [...plan.friends.map((x) => [x, this.spawnShip({ side: 0, ...x })]), ...plan.foes.map((x) => [x, this.spawnShip({ side: 1, ...x })])]; this.plan = plan; this.take(W.ships[0]); this.player.target = W.nearestFoe(this.player, 1e6); new Boarding(W);
    this.ground = plan.mission.ground; plan.mission.start(this, all);
  }
  spawnShip(o) { const W = this.world, s = W.addShip({ skill: .6, seed: W.nextId * 13 + 5, ...o }); if (o.vel) s.vel.copy(o.vel); W.captains.push(new (s.fixed ? StationCaptain : Captain)(s)); this.score[s.side ? 'foesMax' : 'friendsMax']++; return s; }
  removeShip(s) { const W = this.world, drop = (l, x) => { const i = l.indexOf(x); if (i >= 0) l.splice(i, 1); }; s.dead = s.gone = s.left = true; drop(W.ships, s); for (const B of s.hull.bodies) drop(W.bodies, B); W.captains = W.captains.filter((c) => c.ship !== s); }
  take(s) { if (this.player) this.player.player = false; this.player = s; s.player = true; s.shield.even(); s.shield.focus = -1; s.manual = s.groups[0]; s.input.throttle = Math.max(.4, s.input.throttle); }
  /** Runs until `until` is true. each: the player's hands, five times a second and before every step. */
  run(limit, until = null, each = null) { const end = this.world.time + limit; let k = 0; while (this.world.time < end) { if (each && k++ % 3 === 0) each(this.player); this.world.step(DT); if (until?.()) return true; } return !until; }
  sane() { for (const s of this.world.ships) if (!Number.isFinite(s.pos.x + s.pos.y + s.pos.z + s.vel.x + s.body.quat.w + s.shield.q[0])) return false; return this.world.craft.every((x) => Number.isFinite(x.pos.x + x.vel.x)); }
}

// --- scripted player: what a hand on the keyboard would do for each step ----------------------------------------------------------------------
const to = V(), aim = (P, t) => { if (t) P.leadOn(t, P.turrets.find((x) => x.type === P.manual).w, P.aim); }, face = (P, p) => { steer(P, to.copy(p).sub(P.pos).normalize()); };
const still = (P) => { P.wide = 0; P.input.yaw = P.input.pitch = P.input.roll = P.input.throttle = 0; P.trigger = false; }, /** Bow on, or the broadside if the own hull is in the way of every barrel. */
shoot = (P, t) => { P.target = t; if (P.turrets.every((x) => x.type !== P.manual || x.blocked)) P.wide = 1; if (P.wide) { to.copy(t.pos).sub(P.pos).normalize().cross(UP); steer(P, to); } else face(P, t.pos); aim(P, t); P.trigger = true; };
const HANDS = {
  thrust: (P) => { P.input.throttle = 1; }, turn: (P, L) => { P.input.throttle = .6; face(P, L.s.at); }, drift: (P) => { P.assist = false; P.input.throttle = 0; P.input.yaw = 1; }, stop: (P) => { still(P); P.assist = true; }, camera: (P, L) => { L.G.camMode = (L.G.camMode + 1) % 3; },
  pick: (P, L) => { P.target = L.T('bare'); }, group: (P) => { P.manual = P.groups.find((g) => g !== P.manual && g !== 'pdc'); }, hit: (P, L) => shoot(P, L.T('bare')), lead: (P, L) => shoot(P, L.T('circle')),
  break: (P, L) => { shoot(P, L.T('shield')); if (P.launchQ.length === 0 && L.t % 6 < .2) P.salvo(P.target, P.cls.spec.salvo ?? 2); }, open: (P, L) => shoot(P, L.T('shield')), pips: (P) => { still(P); P.shield.boost('shield'); }, focus: (P) => { P.shield.focus = 2; }, show: (P, L) => { to.copy(L.T('shield').pos).sub(P.pos).normalize().cross(UP); steer(P, to); },
  waste: (P, L) => { P.target = L.T('shield'); if (!L.s.sent) L.s.sent = P.torpedo(P.target); }, wasteM: (P, L) => { P.target = L.T('shield'); if (!L.s.sent) L.s.sent = P.salvo(P.target, 6); }, volley: (P, L) => { P.target = L.T('shield'); if (!P.launchQ.length) P.salvo(P.target, 1); },
  through: (P, L) => { P.target = L.T('shield'); const S = P.target.shield; if (S.up(S.facing(P.pos))) { if (!P.launchQ.length) P.salvo(P.target, 1); } else if (S.down[S.facing(P.pos)] > 6) P.torpedo(P.target); }, throughM: (P, L) => { P.target = L.T('shield'); if (!P.launchQ.length) P.salvo(P.target, 2); },
  decoy: (P, L) => { if (P.inbound > 1) L.W.gadgets.decoy(P); }, pdc: (P, L) => { P.input.throttle = 1; const x = L.ground.drones.find((y) => !y.gone); if (x) face(P, x.pos); },
  fire: (P, L) => { P.comp.rooms[L.def.room].vent = true; }, close: (P, L) => { P.comp.rooms[L.def.room].vent = false; }, leak: (P, L) => { if (P.comp.rooms[L.def.hole].breach > 0) L.W.boarding.lock(P, L.def.hole, true); },
  launch: (P) => { if (!P.wing.queue.length) P.launchWing(6); }, order: (P) => { P.wing.order = 'defend'; }, board: (P, L) => { const x = L.W.craft.find((y) => y.home === P && y.mode === 'free'); if (x) { x.player = false; L.G.craft = x; L.G.mode = 'fighter'; } }, hunt: (P, L) => { const x = L.G.craft; x.target = L.ground.drones.find((y) => !y.gone) || null; x.think = 9; }, home: (P, L) => { L.G.craft = null; L.G.mode = 'ship'; },
  near: (P, L) => { P.target = L.T('bare'); face(P, P.target.pos); P.input.throttle = P.pos.distanceTo(P.target.pos) > 1300 ? 1 : 0; }, send: (P, L) => { still(P); if (!L.W.boarding.queue.length) L.W.boarding.launch(P, P.target); }, take: (P) => still(P),
  nose: (P, L) => { P.target = L.T('bare'); face(P, P.target.pos); }, burn: (P, L) => { const t = L.T('bare'); P.target = t; face(P, t.pos); P.aim.copy(t.pos); P.aim.y += Math.sin(L.t * 3) * 14; P.trigger = true; }, wall: (P, L) => { const t = L.T('shield'); P.target = t; face(P, t.pos); P.aim.copy(t.pos); P.trigger = P.forward(V()).angleTo(to.copy(t.pos).sub(P.pos)) < .05; },
  lay: (P, L) => { P.input.throttle = 1; if (P.vel.length() > 40) L.W.gadgets.mine(P); }, lure: (P, L) => { P.input.throttle = 1; if (L.T('hunter') && L.W.gadgets.mines.length < 4) L.W.gadgets.mine(P); },
};

/** Between the loss of a target and its successor the hands rest. */
const ready = (L) => ['bare', 'shield', 'circle'].every((k) => L.T(k));

function play(g, id, show) {
  const G = g.ground, m = g.plan.mission; G.begin(id); const t0 = g.world.time; let step = null, said = null; if (show) console.log(`\n== ${id}`);
  const ok = g.run(220, () => G.done.has(id), (P) => { const L = G.lesson, r = m.radio[0]; if (show && r && r !== said) { said = r; console.log(`     ${r.who}: ${r.text}`); } if (!L || L.wait || !L.step) return; if (L.step !== step) { still(P); P.wing && (P.wing.order = 'attack'); step = L.step; if (show) console.log(`${(g.world.time - t0).toFixed(1).padStart(6)} s  ${m.title}: ${m.objectives[0].text}`); } if (ready(L)) HANDS[step.id](P, L); });
  still(g.player); if (show) console.log(`     ${m.radio.map((r) => r.text).join(' | ')}\n${(g.world.time - t0).toFixed(1).padStart(6)} s  ${ok ? 'done' : `STUCK at ${step?.id}`}`); return { ok, step: step?.id, t: g.world.time - t0 };
}

const arg = process.argv.indexOf('--show');
if (arg >= 0) { const g = new Stub(process.argv[arg + 1] || 'cruiser', process.argv[arg + 2] || 'orbit'); g.run(.5); const only = process.argv[arg + 3]; for (const l of g.ground.list()) if (!only || only === l.id) play(g, l.id, true); process.exit(0); }

// --- the ground -------------------------------------------------------------------------------------------------------------------------------------
const known = new Set(LESSONS.flatMap((l) => l.steps.map((s) => s.id))); for (const id of known) check(HANDS[id], `no scripted hand for step ${id}`);
const maps = ['orbit', 'rings'];
ORDER.forEach((ship, i) => {
  const map = maps[i & 1], g = new Stub(ship, map), G = g.ground, P = g.player, T = ['bare', 'shield', 'circle'].map((k) => G.target(k)), at = T.map((s) => s.pos.clone()), name = `${ship} on ${map}`;
  for (const s of T) { const D = s.pos.distanceTo(P.pos), off = P.forward(V()).angleTo(to.copy(s.pos).sub(P.pos)); check(D > 1000 && D < 3000 && off < .45, `${name}: ${s.name} stands ${Math.round(D)} m away, ${off.toFixed(2)} rad off the bow`); }
  g.run(6); check(!g.count.foeShots && !g.count.shots, `${name}: somebody shoots although nobody asked`); check(T[0].pos.distanceTo(at[0]) < 1 && T[1].pos.distanceTo(at[1]) < 1 && T[2].pos.distanceTo(at[2]) > 60, `${name}: targets do not keep their places`); check(!g.world.hazards && g.plan.rules.check(g) === null && P.vel.length() < 1, `${name}: not calm at the start`);
  if (i < 2) return check(g.sane(), `${name}: not a number`);
});
for (const map of Object.keys(LAYOUT)) { const env = envOf(map), p = planBattle({ ship: 'cruiser', map, mode: 'training' }, env, rng(2)); for (const x of [...p.friends, ...p.foes]) check(!env.asteroids.some((k) => k.pos.distanceTo(x.pos) < k.r + 110), `${map}: a rock where ${x.name} should be`); }

{ // repair, change, switches, loss, called enemies
  const g = new Stub('destroyer'), G = g.ground, W = g.world; g.run(.5); let P = g.player; const place = P.body.origin.clone();
  for (let i = 0; i < 14; i++) W.wound(P.body, P.pos.clone().add(V(0, 0, i * 6 - 40)), 9, 900); P.ammo.missile = 1; g.run(1); check(P.health() < .97 && P.hull.fraction !== 1, 'the test did not manage to damage the ship');
  G.renew(); P = g.player; check(P.health() === 1 && P.hull.lost.every((v) => v === 0) && P.ammo.missile === P.ammoMax.missile && P.comp.rooms.every((r) => !r.breach && !r.fire && (r.p > 99 || r.type === 'hangar')) && P.crewMax === P.comp.crew(), 'repair leaves damage'); check(P.body.origin.distanceTo(place) < 15 && W.ships.filter((s) => !s.side).length === 1 && W.bodies.filter((B) => B.ship?.side === 0).length === 1, 'repair moves the ship or leaves the old one');
  G.set('safe', true); for (let i = 0; i < 6; i++) { W.wound(P.body, P.pos.clone(), 12, 2000); W.tear(P.body, P.body.surface[i * 9], null, 300); } g.run(.5); check(P.health() === 1, 'not invulnerable'); G.set('safe', false);
  G.set('ammo', true); P.ammo.torpedo = 0; g.run(.5); check(P.ammo.torpedo === P.ammoMax.torpedo, 'ammunition runs out'); G.set('ammo', false);
  const T = G.target('bare'); W.wound(T.body, T.pos.clone(), 30, 3000); g.run(1); G.resetTargets(); g.run(1.5); check(G.target('bare') && G.target('bare') !== T && G.target('bare').health() === 1 && G.drones.filter((x) => !x.gone).length === 5 && W.ships.length === 4, 'reset does not restore the targets');
  G.set('fire', true); g.run(14); check(g.count.foeShots > 3, 'targets do not shoot back'); G.set('fire', false); g.run(3); g.count.foeShots = 0; g.run(3); check(!g.count.foeShots, 'targets do not stop shooting');
  G.set('nature', true); check(W.hazards && W.systems.includes(W.hazards), 'surroundings stay off'); g.run(1); G.set('nature', false); check(!W.hazards && !W.systems.some((s) => s.pulls), 'surroundings stay on');
  check(G.call('corvette', 2, 'hard') === 2, 'nobody answers the call'); g.run(9); const l = g.plan.mission.alive('guest'); check(l.length === 2 && l.every((s) => s.captain && s.skill > .8), 'called enemies do not arrive'); check(G.call('corvette', 9) === 4, 'too many enemies'); G.dismiss(); g.run(5); check(!g.plan.mission.alive('guest').length && !g.plan.mission.queue.length, 'called enemies stay');
  G.renew({ classId: 'corvette' }); check(g.player.classId === 'corvette' && g.score.friendsMax === 1 && g.score.foesMax === 3, `change of ship: score ${g.score.friendsMax}, ${g.score.foesMax}`); W.killShip(g.player, 'break'); g.run(2.5); check(g.player.dead, 'back too early'); g.run(1.2); check(!g.player.dead && g.player.health() === 1 && g.player.pos.distanceTo(G.place.pos) < 80 && g.plan.rules.check(g) === null, 'a lost ship does not come back'); check(g.sane(), 'not a number');
}

// --- lessons ---------------------------------------------------------------------------------------------------------------------------------------------
const spread = { fly: 'battleship', aim: 'frigate', shield: 'frigate', torpedo: 'cruiser', defence: 'corvette', damage: 'destroyer', wing: 'cruiser', board: 'cruiser', lance: 'lancer', mines: 'frigate' }, games = new Map();
for (const l of LESSONS) {
  const ship = spread[l.id], g = games.get(ship) || new Stub(ship); games.set(ship, g); g.run(.3); if (!check(g.ground.list().includes(l), `${ship} does not offer ${l.id}`)) continue;
  g.ground.begin(l.id); g.run(16); const L = g.ground.lesson; check(L && L.i === 0 && !L.wait, `${l.id} goes on although nobody does anything`); const r = play(g, l.id); check(r.ok && r.t < 170, `${l.id} with ${ship}: ${r.ok ? `takes ${Math.round(r.t)} s` : `stuck at ${r.step}`}`); check(g.player.hull.armor === g.player.mods.armor && !g.ground.lesson && g.sane(), `${l.id} leaves something behind`);
}
check(!new Stub('corvette').ground.list().some((l) => ['wing', 'board', 'lance'].includes(l.id)), 'corvette offers lessons it cannot give');
if (bad.length) { console.error(bad.join('\n')); process.exitCode = 1; } else console.log(`training ok: ${ORDER.length} ships, ${LESSONS.length} lessons, ${known.size} steps`);
