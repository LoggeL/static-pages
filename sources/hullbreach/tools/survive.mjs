/**
 * How long do ships last, and who wins? Plays battles without a browser, with the player's ship led by a captain or left alone at cruising speed.
 *   node tools/survive.mjs squadron:cruiser fleet:cruiser [--n 5] [--limit 150] [--map orbit] [--difficulty normal] [--how led,idle] [--jobs 3] [--seed 0] [--why]
 *   node tools/survive.mjs mirror:cruiser mirror:cruiser,carrier,destroyer,corvette,corvette    the same ships and captains on both sides: who has an advantage?
 * led: a captain has the ship, idle: it flies straight on and only what fires by itself fires. --why adds what the player's ship died of.
 */
import * as THREE from 'three';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { planBattle } from '../src/battle.js';
import { rng } from '../src/math.js';
import { HAZARDS } from '../src/render/env/hazards.js';
import { LAYOUT } from '../src/render/env/placement.js';
import { Captain } from '../src/sim/ai.js';
import { Gadgets } from '../src/sim/gadgets.js';
import { Hazards } from '../src/sim/hazards.js';
import { spread } from '../src/features/arrival.js';
import { buildClass } from '../src/ship/generate.js';
import { StationCaptain } from '../src/sim/station.js';
import { World } from '../src/sim/world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** One battle: { won, t, ships: [{ id, side, end, why }] }, won null when time ran out. */
function play({ spec, how, seed, limit, map, difficulty }) {
  const [size, ship] = spec.split(':'), env = { spawn: { friend: { pos: V(0, 0, 1900), dir: V(0, 0, -1) }, foe: { pos: V(0, 0, -1900), dir: V(0, 0, 1) } }, sites: LAYOUT[map].sites, wrecks: LAYOUT[map].wrecks || [], hazards: size === 'mirror' ? [] : HAZARDS[map] || [], asteroids: [] };
  const end = new Map(), W = new World({ seed, onEvent: (n, d) => { if (n === 'death') end.set(d.ship, { t: W.time, why: d.why }); } }), same = size === 'mirror' ? ship.split(',').map((classId) => ({ classId, skill: .6 })) : null;
  const plan = same ? { friends: same, foes: same } : planBattle({ ship, map, size, difficulty, mode: 'battle' }, env, rng(seed)); new Hazards(W, env.hazards, { strength: difficulty === 'easy' ? 2 / 3 : 1 }); new Gadgets(W); let i = 0;
  for (const [side, list] of [[0, plan.friends], [1, plan.foes]]) {
    const sp = side ? env.spawn.foe : env.spawn.friend, q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, -1), sp.dir), near = side || same ? null : spread(buildClass(list[0].classId), list.slice(1).map((x) => buildClass(x.classId)));   // as in the game: the escorts of the player gather around him
    list.forEach((x, j) => { const off = j ? (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 430 : 0, at = near && j ? V(near[j - 1][0], near[j - 1][1], -near[j - 1][2]).applyQuaternion(q).add(sp.pos) : V(off, j * 20, sp.pos.z), s = W.addShip({ skill: .6, side, quat: q, seed: seed + i++ * 7, ...x, pos: at }); s.vel.copy(sp.dir).multiplyScalar(40); if (i === 1 && how === 'idle') { s.player = true; s.input.throttle = .4; } else W.captains.push(new (s.fixed ? StationCaptain : Captain)(s)); });
  }
  const all = [...W.ships]; let won = null; while (W.time < limit && won === null) { W.step(1 / 60); if (all.every((s) => !s.side || s.dead)) won = true; else if (all.every((s) => s.side || s.dead)) won = false; }
  return { won, t: W.time, ships: all.map((s) => ({ id: s.classId, side: s.side, end: end.get(s)?.t ?? null, why: end.get(s)?.why })) };
}

if (!isMainThread) { parentPort.on('message', (x) => parentPort.postMessage({ k: x.k, r: play(x) })); } else {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args.splice(i, 2)[1]; }, flag = (k) => { const i = args.indexOf(`--${k}`); if (i >= 0) args.splice(i, 1); return i >= 0; };
  const n = +opt('n', 5), limit = +opt('limit', 150), map = opt('map', 'orbit'), difficulty = opt('difficulty', 'normal'), how = opt('how', 'led,idle').split(','), jobs = Math.min(4, +opt('jobs', 3)), base = +opt('seed', 0), why = flag('why');
  const list = []; for (const spec of args) for (const h of spec.startsWith('mirror') ? ['led'] : how) for (let k = 1; k <= n; k++) list.push({ k: list.length, spec, how: h, seed: (base + k) * 37, limit, map, difficulty });
  const out = new Array(list.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs, list.length) }, () => new Promise((done, fail) => { const w = new Worker(new URL(import.meta.url), { workerData }), go = () => { if (next < list.length) w.postMessage(list[next++]); else { w.terminate(); done(); } }; w.on('message', ({ k, r }) => { out[k] = r; go(); }); w.on('error', fail); go(); })));
  const middle = (l) => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1]; }, show = (t) => (t === undefined ? '-' : t >= limit ? `>${limit}` : t.toFixed(0)), pc = (x, m) => `${Math.round(x / m * 100)} %`;
  for (let i = 0; i < list.length; i += n) {
    const { spec, how: h } = list[i], R = out.slice(i, i + n), won = R.filter((r) => r.won).length, lost = R.filter((r) => r.won === false).length, times = middle(R.map((r) => (r.won === null ? limit : r.t)));
    if (spec.startsWith('mirror')) { const left = R.map((r) => r.ships.filter((s) => !s.side === !!r.won && s.end === null).length); console.log(`${spec}  Seite 0 ${won}, Seite 1 ${lost}, offen ${n - won - lost}  Mitte ${show(times)} s  Sieger behält ${(left.reduce((a, b) => a + b, 0) / n).toFixed(1)} Schiffe`); continue; }
    const mine = R.map((r) => r.ships[0].end ?? limit), first = R.map((r) => Math.min(limit, ...r.ships.filter((s) => !s.side && s.end !== null).map((s) => s.end))), sorted = [...mine].sort((a, b) => a - b);
    console.log(`${spec.padEnd(20)} ${difficulty} ${h === 'idle' ? 'untätig' : 'geführt'}  Sieg ${pc(won, n)}, Niederlage ${pc(lost, n)}, offen ${pc(n - won - lost, n)}  Dauer ${show(times)} s  Spieler lebt ${show(middle(mine))} s (kürzestes ${sorted.slice(0, 3).map(show).join(' ')}, unter 45 s ${pc(mine.filter((x) => x < 45).length, n)}), überlebt ${pc(R.filter((r) => r.ships[0].end === null).length, n)}  erster eigener Verlust ${show(middle(first))} s`);
    if (why) { const m = {}; for (const r of R) for (const s of r.ships) { const k = `${s === r.ships[0] ? 'Spieler' : s.side ? 'Gegner' : 'eigene'} ${s.id}`; (m[k] ||= []).push(s.end === null ? '-' : `${s.end.toFixed(0)}${s.why[0]}`); } for (const k in m) console.log(`    ${k.padEnd(20)} ${m[k].slice(0, 24).join(' ')}`); }
  }
}
