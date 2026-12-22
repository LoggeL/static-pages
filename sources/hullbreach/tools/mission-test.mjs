/**
 * Missions without a browser: every mode starts, waves arrive, objectives change, success and failure can both be reached, a campaign survives saving.
 *   node tools/mission-test.mjs                                          the test
 *   node tools/mission-test.mjs --play defend:cruiser:squadron:normal 3   three battles with captains on both sides, for the balance
 */
import os from 'node:os';
import * as THREE from 'three';
import { briefOf, planBattle } from '../src/battle.js';
import * as C from '../src/campaign.js';
import { rng } from '../src/math.js';
import { STORY } from '../src/missions/story.js';
import { Captain } from '../src/sim/ai.js';
import { HAZARDS } from '../src/render/env/hazards.js';
import { LAYOUT } from '../src/render/env/placement.js';
import { Hazards } from '../src/sim/hazards.js';
import { StationCaptain } from '../src/sim/station.js';
import { World } from '../src/sim/world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), DT = 1 / 60;
/** The places of a map as the game sees them, without anything to draw. */
const envOf = (map) => ({ spawn: { friend: { pos: V(0, 0, 1900), dir: V(0, 0, -1) }, foe: { pos: V(0, 0, -1900), dir: V(0, 0, 1) } }, sites: LAYOUT[map].sites, wrecks: LAYOUT[map].wrecks || [], hazards: HAZARDS[map] || [], asteroids: [] });

/** What the missions need from the game, with captains on every ship. */
export class Stub {
  constructor(o) {
    const seed = o.seed || 3; this.o = o; const ENV = this.env = envOf(o.map || 'orbit'); this.log = {}; this.jumps = 0; this.jump = { arrive: () => { this.jumps++; }, depart: () => { this.jumps++; } }; this.audio = { play() {} }; this.said = [];
    this.world = new World({ seed, onEvent: (n, x) => { this.log[n] = (this.log[n] || 0) + 1; this.plan?.mission?.event(n, x); if (o.trace && n === 'death') console.log(`  ${this.world.time.toFixed(0)}s ${x.ship.side ? 'F' : 'E'} ${x.ship.classId} ${x.ship.name} ${x.why}`); } });
    if (o.nature !== false) { const H = new Hazards(this.world, ENV.hazards, { strength: o.difficulty === 'easy' ? 2 / 3 : 1 }), f = H.lockRange; H.lockRange = (p, t) => f.call(H, p.pos ? p : { pos: p }, t); } const plan = planBattle(o, ENV, rng(seed)), all = []; let k = 0;
    for (const [side, list] of [[0, plan.friends], [1, plan.foes]]) { const sp = side ? ENV.spawn.foe : ENV.spawn.friend, q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, -1), sp.dir); list.forEach((x, i) => { const off = i ? (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 430 : 0; all.push([x, this.spawnShip({ side, quat: q, vel: V().copy(sp.dir).multiplyScalar(40), seed: seed + k++ * 7, ...x, pos: x.pos || V(off, i * 20, sp.pos.z) })]); }); }
    for (const x of plan.stations) all.push([x, this.spawnShip({ seed: seed + 400 + k++, ...x })]);
    this.plan = plan; this.player = this.world.ships[0]; plan.mission?.start(this, all);
  }
  spawnShip(o) { const s = this.world.addShip({ skill: .6, seed: this.world.nextId * 13, ...o }); if (o.vel) s.vel.copy(o.vel); this.world.captains.push(s.fixed ? new StationCaptain(s) : this.world.ships.length === 1 ? new Pilot(s, this) : new Captain(s)); return s; }
  removeShip(s) { const W = this.world, drop = (l, x) => { const i = l.indexOf(x); if (i >= 0) l.splice(i, 1); }; s.dead = s.gone = s.left = true; drop(W.ships, s); for (const B of s.hull.bodies) drop(W.bodies, B); W.captains = W.captains.filter((c) => c.ship !== s); }
  run(limit, each = null) { let r = null; while (this.world.time < limit && !(r = this.plan.rules.check(this))) { this.world.step(DT); each?.(this); } return r; }
}
/** The player's ship in a test: fights like everybody else and otherwise goes where the mission needs it. */
class Pilot extends Captain {
  constructor(ship, game) { super(ship); this.game = game; }
  think() { const p = this.game.plan?.mission?.goto?.(), want = p && this.foeD > 3200 ? p : null, O = this.order; if (want ? O.type !== 'move' || O.pos.distanceTo(want) > 1 : O.type === 'move') this.give(want ? 'move' : 'free', null, want); super.think(); }
}
/** Spends the material the way a careful player would. */
function shop(s) {
  C.repair(s, s.ship, true); for (const x of s.fleet) C.repair(s, x, true);
  for (let guard = 0; guard < 30; guard++) {
    const own = C.offers(s).filter((id) => C.refit(s, id) !== null && !['carrier', 'lancer'].includes(id)).at(-1); if (own && s.material >= C.refit(s, own) && C.refit(s, own, true) !== null) continue;
    const k = ['armor', 'shield', 'reload', 'engine'].map((x) => [C.upgrade(s, x) ?? 99, x]).sort((p, q) => p[0] - q[0])[0], esc = C.offers(s).filter((id) => C.hire(s, id) !== null && C.hire(s, id) <= s.material && !['carrier'].includes(id)).at(-1);
    if (s.fleet.length < 2 + s.log.length * .5 && esc) { C.hire(s, esc, true); continue; } if (k[0] <= s.material && C.upgrade(s, k[1], true) !== null) continue; break;
  }
}
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
if (process.argv[2] === '--campaign') {   // --campaign difficulty n
  const [, , , difficulty = 'normal', n = '1', trace] = process.argv;
  for (let seed = 1; seed <= Number(n); seed++) {
    let s = C.fresh(difficulty), tries = 0; const row = [];
    while (!s.done && tries < 24) {
      shop(s); const o = C.optionsOf(s), m = C.current(s), g = new Stub({ ...o, seed: seed * 100 + tries, trace }); tries++; const r = g.run(1100), k = g.plan.mission; row.push(`${m.id}[${s.ship.cls.slice(0, 5)}+${s.fleet.map((x) => x.cls.slice(0, 4)).join(',')} ${s.material}M] ${r ? (r.won ? 'SIEG' : 'verl') : 'OFFEN'} ${clock(g.world.time)} ${k.objectives.filter((x) => x.optional).map((x) => (x.state === 'done' ? '+' : '-')).join('')}`);
      if (!r) break; s = C.settle(s, k, m.id); if (s.lost) { if (s.lost.after && tries % 2 === 0) s = C.accept(s); else s = C.repeat(s); }
    }
    console.log(`#${seed} ${difficulty} ${s.done ? C.epilogue(s).title : 'nicht beendet'}\n   ${row.join('\n   ')}`);
  } process.exit(0);
}
const play = process.argv.indexOf('--play');
if (play >= 0) {
  const [spec, n = '2', trace] = process.argv.slice(play + 1), [mode, ships, size = 'squadron', diffs = 'normal'] = spec.split(':');
  for (const ship of ships.split(',')) for (const difficulty of diffs.split(',')) { let won = 0; for (let seed = 1; seed <= Number(n); seed++) {
    const t = performance.now(), g = new Stub({ mode, ship, size, difficulty, seed: seed * 17, trace, op: ship }), r = g.run(1200), m = g.plan.mission, fr = m ? m.alive('friends').length : 0; if (r?.won) won++;
    console.log(`${spec.split(':')[0]} ${ship} ${size} ${difficulty} #${seed}: ${r ? (r.won ? 'SIEG' : 'verloren') : 'offen'} ${Math.floor(g.world.time / 60)}:${String(Math.floor(g.world.time % 60)).padStart(2, '0')} Welle ${m?.waveN}/${m?.cleared} eigene ${fr} Spieler ${g.player.dead ? 'tot' : `${(g.player.health() * 100).toFixed(0)}%`} Station ${m?.all('station')[0] ? (m.all('station')[0].dead ? 'tot' : `${(m.all('station')[0].health() * 100).toFixed(0)}%`) : '-'} ${m?.objectives.map((o) => `${o.id}:${o.state}`).join(' ')} (${((performance.now() - t) / 1000).toFixed(1)} s)`);
  } console.log(`  -> ${won} von ${n}`); }
}
if (play < 0) test();

function test() {
  const t0 = performance.now(), ok = (x, what) => { if (!x) { console.error(`FEHLER: ${what}`); process.exitCode = 1; } }, T = (k) => { if (process.argv.includes('-v')) console.log(k, ((performance.now() - t0) / 1000).toFixed(1)); };
  const sound = (g, what) => { for (const s of g.world.ships) ok([s.pos.x, s.pos.y, s.pos.z, s.vel.x, s.vel.y, s.vel.z, s.body.quat.w, s.health(), s.input.throttle].every(Number.isFinite), `${what}: ${s.classId} ${s.name} has NaN`); for (const m of g.plan.mission?.marks || []) ok(Number.isFinite(m.pos?.x ?? 0), `${what}: mark ${m.id}`); };

  // --- the rules alone: the mission runs, the ships stand still, and somebody dies when the test says so
  const kill = (g, s) => { if (s.dead) return; s.dead = true; s.deadAt = g.world.time; g.plan.mission.event('death', { ship: s, why: 'test' }); };
  const run = (g, seconds, each) => { const m = g.plan.mission, end = m.time + seconds; while (m.time < end && !m.result) { m.step(.1); g.world.time += .1; each?.(m); } return m.result; };
  const base = { ship: 'cruiser', size: 'duel', difficulty: 'normal', map: 'orbit', seed: 5 }, start = (x) => new Stub({ ...base, ...x }), foes = (g) => { for (const s of g.plan.mission.alive('foes')) kill(g, s); }, state = (g, id) => g.plan.mission.objective(id).state;
  for (const mode of ['defend', 'assault', 'convoy', 'survival']) {
    let g = start({ mode }), m = g.plan.mission, r = null; ok(m.objectives.length > 1 && m.summary().objectives.length > 1, `${mode}: no objectives`); ok(briefOf({ ...base, mode }).text.length > 1, `${mode}: no briefing`);
    if (mode === 'assault') { run(g, 5, () => foes(g)); ok(state(g, 'guard') === 'done', 'assault: guard'); kill(g, m.all('station')[0]); run(g, 2); ok(state(g, 'counter') === 'new', 'assault: no counterattack'); r = run(g, 90, () => foes(g)); }
    else if (mode === 'convoy') r = run(g, 400, () => { foes(g); for (const s of m.alive('cargo')) { const k = s.captain, d = k.goal.clone().sub(s.pos), l = d.length(); if (l > 300) s.pos.add(d.multiplyScalar(Math.min(1, 8 / l))); else k.there = true; } });
    else r = run(g, mode === 'survival' ? 260 : 700, () => foes(g));
    ok(g.jumps > 0 && m.names[1] > 0, `${mode}: nobody arrived`);
    if (mode === 'survival') { ok(!r && m.cleared >= 4, `survival: ${m.cleared} waves cleared`); ok(m.summary().headline, 'survival: headline'); } else ok(r?.won, `${mode}: cannot be won (${r?.text})`);
    // flying on after the result: nobody arrives, nothing is said, nothing changes
    if (r) { const was = JSON.stringify([m.result, m.books, m.summary()]), n = m.names[1]; for (let i = 0; i < 1500; i++) m.step(.1); for (const s of m.alive('friends')) kill(g, s); m.step(.3); ok(JSON.stringify([m.result, m.books, m.summary()]) === was && m.names[1] === n && !m.radio.length && !m.queue.length, `${mode}: goes on after the result`); }
    if (mode === 'defend') { ok(m.cleared === 4 && state(g, 'waves') === 'done' && state(g, 'relief') === 'done', 'defend: waves'); g = start({ mode }); r = run(g, 700, (k) => { if (k.waveN > 3) foes(g); }); ok(r?.won && state(g, 'relief') === 'done', 'defend: the relief does not count'); }
    if (mode === 'convoy') ok(m.through === 3 && state(g, 'all') === 'done', `convoy: ${m.through} through`);
    g = start({ mode }); m = g.plan.mission; run(g, 3); if (mode === 'defend') kill(g, m.all('station')[0]); else if (mode === 'convoy') m.all('cargo').slice(0, 2).forEach((s) => kill(g, s)); else for (const s of m.alive('friends')) kill(g, s); r = run(g, 5); ok(r && !r.won, `${mode}: cannot be lost`);
  } T('rules');
  { const g = start({ mode: 'assault' }), m = g.plan.mission, s = m.all('station')[0]; s.side = 0; s.captured = { from: 1, by: null, at: 0 }; m.event('captured', { ship: s, from: 1, to: 0 }); run(g, 3); ok(state(g, 'station') === 'done' && m.taken, 'assault: a captured station does not count'); }

  // --- campaign: storage, yard, defeat with its consequences, both endings
  const mem = new Map(); Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) } });
  { const s = C.fresh('normal'); C.save(s); ok(JSON.stringify(C.load()) === JSON.stringify(s), 'campaign: saving changes the state'); mem.set('hullbreach.campaign', '{broken'); ok(C.load() === null, 'campaign: broken storage'); C.wipe();
    s.material = 60; s.ship.hull = .5; ok(C.repair(s, s.ship, true) > 0 && s.ship.hull === 1 && C.repair(s, s.ship) === null, 'yard: repair'); ok(C.upgrade(s, 'armor', true) === 4 && C.modsOf(s.ship).armor === 1.12, 'yard: upgrade'); const n = s.fleet.length; ok(C.hire(s, 'corvette', true) === 4 && s.fleet.length === n + 1, 'yard: escort'); s.material = 0; ok(C.hire(s, 'corvette', true) === null, 'yard: sells for nothing'); }
  const seen = new Set();
  for (const gate of [true, false]) {
    let s = C.fresh('normal'); s.ship.hull = .7; s.ship.crew = .7; s.fleet[0].hull = .5;
    for (let i = 0; i < 12 && !s.done; i++) {
      const def = C.current(s), o = C.optionsOf(s); ok(def && C.campaignBrief(o).text.every((x) => typeof x === 'string' && x.length > 10), `campaign: briefing ${def?.id}`); const g = new Stub({ ...o, seed: 11 + i }), m = g.plan.mission, [me, mate] = g.world.ships; seen.add(def.id);
      if (!i) ok(Math.abs(me.health() - .7) < .08 && mate.health() < .66 && me.comp.crew() < me.crewMax * .8, 'campaign: old damage is gone');
      run(g, 6); if (gate) for (let k = 0; k < 6 * 60; k++) g.world.step(DT); sound(g, `campaign ${def.id}`); m.result = null;
      const lose = def.id === 'geleit' || (def.id === 'tor' && !gate), before = s.fleet.length, first = g.world.ships.find((x) => x.name === s.fleet[0]?.name); if (def.id === 'arkona' && first) kill(g, first); m.end(!lose, 'test'); s = C.save(C.settle(s, m, def.id)); ok(JSON.stringify(C.load()) === JSON.stringify(s), 'campaign: saving in between');
      if (lose) { ok(s.lost && s.fleet.length === before && C.current(s).id === def.id, 'campaign: a defeat can be repeated'); s = C.accept(s); ok(!s.log.at(-1).won && C.current(s).id !== def.id, 'campaign: a defeat can be accepted'); } else if (def.id === 'arkona' && first) ok(s.log.at(-1).lost.includes(first.name), 'campaign: lost ships come back');
    }
    ok(s.done && C.current(s) === null && C.epilogue(s).text.length > 1, 'campaign: no end'); ok(s.log.at(-1)?.id === (gate ? 'durchbruch' : 'nachhut'), 'campaign: wrong ending');
  } ok(seen.size === STORY.length, `campaign: only ${[...seen]}`); T('campaign');

  // --- real battles for a while: every mode with captains on all ships, on different maps, with every class somewhere
  const classes = new Set(), plan = [['defend', 'lancer', 'squadron', 'hard', 'comet', 32], ['assault', 'battleship', 'squadron', 'normal', 'blackhole', 32], ['convoy', 'frigate', 'squadron', 'normal', 'rings', 55], ['survival', 'carrier', 'squadron', 'normal', 'binary', 32], ['battle', 'cruiser', 'duel', 'normal', 'nebula', 30]];
  for (const [mode, ship, size, difficulty, map, time] of plan) { const g = new Stub({ mode, ship, size, difficulty, map, stations: 'both', seed: 7 }); g.run(time); for (const s of g.world.ships) classes.add(s.classId); ok(g.world.time > 15, `${mode}: over after ${g.world.time.toFixed(0)} s`); sound(g, mode); T(mode); }
  ok(classes.size >= 9, `only ${[...classes]} took part`);
  const sec = (performance.now() - t0) / 1000; const busy = os.loadavg()[0] > os.cpus().length; ok(sec < 20 || busy, `takes ${sec.toFixed(1)} s`); if (busy && sec >= 20) console.log(`missions: ${sec.toFixed(1)} s, not judged, the machine is overloaded`); console.log(process.exitCode ? 'missions: failed' : `missions: ok (${sec.toFixed(1)} s)`);
}
