import * as THREE from 'three';
import { clamp, rng } from '../math.js';
import { DIRS } from '../ship/generate.js';
import { CRAFT } from './craft.js';

/**
 * Boarding: shuttles with marines, the fight from room to room, taking a ship over.
 *
 * world.boarding.check(from, to) => null | { code, text }    why no party can start right now
 * world.boarding.launch(from, to, n, { force }) => shuttles started
 * world.boarding.land(ship, side, men, room, by)             puts a squad aboard without a shuttle (missions, tests)
 * world.boarding.on(ship) => Action | undefined              the running fight aboard a ship
 * world.boarding.lock(ship, room, on), .order(ship, room), .marines(ship)
 * Events: board, boardClamp { ship, room, pod }, boardBreach, boardLost, boardRoom, captured { ship, from, to, by }, repelled { ship, side }
 */
export const BOARD = {
  range: 1500, men: 12, least: 8, pods: 3, pause: 18, raid: 36,   // m, marines per shuttle at most and at least, shuttles per party, seconds between two parties, marines at most in a raid on the player
  hp: 1600, plate: .3, wait: 60, off: 1350, cut: 3.5,        // shuttle: hit points, share of a light round that gets through its plating, seconds and distance it waits for a shield to fall, seconds to cut the hull
  speed: 5, door: 6, bolt: 11, own: 1, lock: 1.5,           // inside: m/s, seconds for a shut door (twice as long while the air rushes out), for a bolted one, for the own crew at either, for an airlock
  hit: .05, crew: .085, civil: .02, cover: 1.35, soft: 1.5, // losses per second and marine; how a crew member fights compared to a marine; bonus for those who were there first; crew is easier to hit
  hold: 8, bolts: 4,                                        // seconds bridge and combat centre have to be held; rooms the player can bolt at once
};
const POD = { ...CRAFT.shuttle, hp: BOARD.hp }, TICK = .1, KEY = ['bridge', 'cic'], PRIZE = ['engine', 'reactor', 'magazine'], GRIP = ['engine', 'reactor', 'bridge', 'cic', 'sensors'], NOENTRY = new Set(['hangar', 'tank', 'bridge', 'cic', 'reactor']);
const NOSE = 7.5;                                           // from the middle of the shuttle to its cutting collar
const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V(), d = V(), g = V(), l = V(), h = V(), u = V(), up = V(), O = V(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const dist3 = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);

/** Doors as a graph and the places where a shuttle can clamp on. Same for all ships of a class. */
export function layout(cls) {
  if (cls.boarding) return cls.boarding;
  const { rooms, neighbour, room, wall, type, inside } = cls, adj = rooms.map(() => []), entries = [];
  cls.doors.forEach((x, i) => { const p = cls.centre(x.c), D = DIRS[x.d], at = [p[0] + D[0] * 2, p[1] + D[1] * 1.6, p[2] + D[2] * 2], m = Math.max(3, dist3(rooms[x.a].centre, at) + dist3(at, rooms[x.b].centre)); adj[x.a].push({ o: x.b, i, m }); adj[x.b].push({ o: x.a, i, m }); });
  for (const r of rooms) {
    if (NOENTRY.has(r.type)) continue;
    for (let f = 0; f < 6; f++) {
      const D = DIRS[f]; let best = null;
      for (const k of r.cells) {
        if (wall[k * 6 + f] !== 1) continue; let n = k, deep = 0; const through = [k];
        for (n = neighbour(k, f); n >= 0 && type[n]; n = neighbour(n, f)) { if (room[n] >= 0 || ++deep > 3) { deep = 99; break; } through.push(n); }
        if (deep > 3 || (best && best.deep <= deep)) continue;
        const p = cls.centre(k); let s = 1.6; while (s < 20 && inside(p[0] + D[0] * s, p[1] + D[1] * s, p[2] + D[2] * s)) s += .2;
        // room for a shuttle in front of the plating
        let clear = s < 20; for (let i = 0; i < 9 && clear; i++) { const t = s + 3 + (i % 3) * 7, w = (Math.floor(i / 3) - 1) * 4.5; if (inside(p[0] + D[0] * t + (f > 1 ? w : 0), p[1] + D[1] * t, p[2] + D[2] * t + (f > 1 ? 0 : w))) clear = false; }
        if (clear) best = { room: r.id, f, n: D, deep, cell: k, through, from: p, pos: [p[0] + D[0] * s, p[1] + D[1] * s, p[2] + D[2] * s], len: s };
      }
      if (best) entries.push(best);
    }
  }
  return cls.boarding = { adj, entries };
}

/**
 * Seconds from every room of a ship to a goal, written into D. The own crew opens doors with a code, intruders cut them.
 * foes(room) says how many defenders stand in the way.
 */
const Q = [];
export const shut = (x) => !x.broken && (x.locked || x.closed > .5);
/** Doors and hatches to an open hangar are airlocks: shut for the air, people pass one after the other. A torn-off hangar has none. */
export const airlock = (x) => (x.A.type === 'hangar') !== (x.B.type === 'hangar') && !x.broken && !x.A.lost && !x.B.lost;
/** Seconds a shut door costs a squad. */
const gate = (x, own) => !shut(x) ? 0 : airlock(x) && (own || !x.locked) ? BOARD.lock : own ? BOARD.own : x.locked ? BOARD.bolt : BOARD.door;
/** Too little air to live. In a hangar everybody wears a suit. */
const thin = (r, p = 30) => r.p < p && r.type !== 'hangar';
function flood(ship, goal, own, foes, D) {
  const { rooms, doors } = ship.comp, { adj } = layout(ship.cls); D.fill(1e9); D[goal] = 0; Q.length = 0; Q.push(goal);
  for (let i = 0; i < Q.length && i < 9000; i++) {
    const k = Q[i], r = rooms[k], base = D[k] + (thin(r) ? (own ? 45 : 6) : r.vent ? 20 : 0) + (r.fire > .3 ? 18 : 0) + (foes ? foes(k) * 1.2 : 0);
    for (const e of adj[k]) { if (rooms[e.o].lost) continue; const x = doors[e.i], w = base + e.m / BOARD.speed + gate(x, own); if (w < D[e.o] - .01) { D[e.o] = w; Q.push(e.o); } }
  }
  return D;
}

/** Assault shuttle. Flies in world.craft next to the fighters, so everything that shoots at those shoots at it as well. */
export class Pod {
  constructor(board, from, target, men, pos, vel) {
    const { world } = board; this.board = board; this.world = world; this.id = world.nextId++; this.pod = true; this.from = from; this.home = null; this.target = target; this.side = from.side; this.men = men;
    this.type = 'shuttle'; this.s = POD; this.name = POD.name; this.hp = POD.hp; this.radius = POD.r; this.pos = pos.clone(); this.vel = vel.clone(); this.quat = from.body.quat.clone();
    this.gone = false; this.age = 0; this.throttle = 1; this.smoke = 0; this.missiles = this.torpedoes = 0; this.mcool = 0; this.player = false; this.input = {};
    this.mode = 'launch';       // for the world: passes hulls, the shuttle looks after itself
    this.state = 'fly'; this.entry = null; this.side4 = 0; this.think = 0; this.t = 1; this.waited = 0; this.inside = false; this.run = false; this.last = V(); this.push = V(); this.phase = board.rand() * 9; this.near = target.body;
  }

  hit(dmg, vel) { if (this.gone) return; this.hp -= dmg < 30 ? dmg * BOARD.plate : dmg; if (vel) this.vel.addScaledVector(vel, .00002 * dmg); if (this.hp <= 0) this.lose(); }
  lose() { if (this.state === 'lost') return; this.state = 'lost'; this.world.killCraft(this); this.board.fallen(this.side, this.men, this.target); this.world.emit('boardLost', { pod: this }); this.men = 0; }

  /** Which side of the hull, which room? Open shield sides first, then what lies in front and where the point defence is silent, then the way to the bridge. */
  choose() {
    const T = this.target, S = T.shield, B = T.body, { cls, comp, hull } = T, L = layout(cls), F = this.board.reach(T); B.toLocal(this.pos, l).sub(S.mid); const len = Math.hypot(l.x / S.axes.x, l.z / S.axes.z) || 1; let side = -1, bs = -9; const N = this.board.flak(T);
    for (let i = 0; i < 4; i++) { const k = (i === 0 ? -l.z / S.axes.z : i === 1 ? l.z / S.axes.z : i === 2 ? -l.x / S.axes.x : l.x / S.axes.x) / len + (S.up(i) ? 0 : 3) + (i > 1 ? .25 : 0) - N[i] * 1.5; if (k > bs) { bs = k; side = i; } }
    let best = null, bk = 1e9; for (const e of L.entries) {
      const r = comp.rooms[e.room]; if (r.lost || F[e.room] > 1e8 || hull.owner[e.cell] !== B.slot) continue; const z = (e.pos[2] - S.mid.z) / S.axes.z, x = side === 2 ? -e.n[0] : side === 3 ? e.n[0] : 0, along = side < 2 ? (e.n[2] * (side ? 1 : -1) < 0 ? -1 : side ? z : -z) : x > .5 ? 1 : e.n[1] && (side === 2 ? -1 : 1) * e.pos[0] > -2.5 ? .5 : -1;
      if (along < .4 || this.board.taken(T, e)) continue; const k = F[e.room] * 1.1 + r.crew * .5 + r.fire * 40 - along * 14 + ((e.cell * 7 + this.id * 13) % 11);
      if (k < bk) { bk = k; best = e; }
    }
    this.entry = best; this.side4 = side; if (!best) return false; const e = best;
    this.stand ||= V(); if (side > 1) this.stand.set((side === 2 ? -1 : 1) * S.axes.x * 1.3 + S.mid.x, e.pos[1] + e.n[1] * 22, e.pos[2]); else this.stand.set(e.pos[0] + e.n[0] * 22, e.pos[1] + e.n[1] * 22, S.mid.z + (side ? 1 : -1) * S.axes.z * 1.12);
    return true;
  }

  goHome() { this.state = 'home'; this.run = false; }

  step(dt) {
    this.age += dt; this.smoke = clamp(1 - this.hp / POD.hp); const T = this.target, { world } = this;
    if (this.t > 0) { this.t -= dt; this.pos.addScaledVector(this.vel, dt); this.last.copy(T.body.toLocal(this.pos, l)); return; }
    if (this.state === 'home') { this.fetch(dt); return; }
    if (T.gone || T.left || T.side === this.side) { this.goHome(); return; }
    const B = T.body, S = T.shield;
    if ((this.think -= dt) <= 0) { this.think = .4; const e = this.entry; if (!this.inside || !e || T.hull.owner[e.cell] !== B.slot || T.comp.rooms[e.room].lost) if (!this.choose()) { this.goHome(); return; } this.dodge(); }
    const e = this.entry, open = !S.up(this.side4); B.toLocal(this.pos, l); let last = false, look = null;
    if (this.inside || this.run) { g.set(...e.n).multiplyScalar(26).add(u.set(...e.pos)); if (this.touch || l.distanceTo(g) < 14) { this.touch = true; last = true; g.set(...e.n).multiplyScalar(NOSE).add(u); } }
    else {
      // round the hull at a distance until the chosen side lies ahead
      u.copy(l).sub(S.mid).divide(S.axes).normalize(); h.copy(this.stand).sub(S.mid).divide(S.axes).normalize(); const k = u.dot(h);
      if (k < .7) { if (k < -.95) h.y += .8; g.copy(u).lerp(h, .45).normalize().multiply(S.axes); if (open) g.multiplyScalar(1.5); else g.setLength(Math.max(BOARD.off, g.length() * 1.5)); g.add(S.mid); }
      else {
        g.copy(this.stand).sub(S.mid); if (!open) g.setLength(Math.max(BOARD.off, g.length())); g.add(S.mid);                 // a standing shield: wait where the point defence does not reach
        if (open && (k > .94 || l.distanceTo(g) < 45)) { this.run = true; this.waited = 0; } else if (!open && l.distanceTo(g) < 160 && (this.waited += dt) > BOARD.wait) { this.goHome(); return; }
      }
    }
    if (this.run && !this.inside && !open) this.run = false;
    B.toWorld(g, b); const near = b.distanceTo(B.pos) < B.radius * 1.6 + 60; c.copy(near ? B.velAt(b, c) : T.vel); if (last) look = h.set(-e.n[0], -e.n[1], -e.n[2]).applyQuaternion(B.quat); this.fly(b, c, last ? 16 : POD.top, dt, look);
    B.toLocal(this.pos, l);
    if (!this.inside) {
      B.toWorld(this.last, a); const x = S.enter(a, this.pos);
      if (x) { g.set(x.x, x.y, x.z).multiplyScalar(1.015).multiply(S.axes).add(S.mid); l.copy(g); B.toWorld(g, this.pos); B.velAt(this.pos, this.vel); this.run = false; if (world.time > (this.blocked ?? -9) + 1) world.emit('shield', { ship: T, side: x.side, hit: x, kind: 'pdc', power: 60 }); this.blocked = world.time; }
      else if (((l.x - S.mid.x) / S.axes.x) ** 2 + ((l.y - S.mid.y) / S.axes.y) ** 2 + ((l.z - S.mid.z) / S.axes.z) ** 2 <= 1) this.inside = true;
    }
    this.last.copy(l);
    if (last && l.distanceTo(g.set(...e.n).multiplyScalar(NOSE).add(u.set(...e.pos))) < 2.2) this.clamp();
  }

  /** Accelerate towards a point that moves with speed v. Looks where it goes, or along `look` with the roof towards the roof of the target. */
  fly(p, v, top, dt, look) {
    a.copy(p).sub(this.pos); const L = a.length() || 1, s = Math.min(top, Math.sqrt(POD.accel * 1.1 * L) + 2), w = Math.min(1, L / 200) * 14, t = this.age * 1.3 + this.phase;
    a.multiplyScalar(s / L).add(v).addScaledVector(this.push, s); a.x += Math.sin(t) * w; a.y += Math.cos(t * .8) * w; a.sub(this.vel); const m = a.length(), lim = POD.accel * dt; this.throttle += (clamp(m / 40, .15, 1) - this.throttle) * dt * 3;
    this.vel.addScaledVector(a, Math.min(1, lim / (m || 1))); this.pos.addScaledVector(this.vel, dt);
    if (look) d.copy(look); else { if (L < 60) return; d.copy(p).sub(this.pos); }
    d.normalize(); up.set(0, 1, 0).applyQuaternion(look ? this.target.body.quat : this.quat); if (Math.abs(up.dot(d)) > .95) up.set(0, 0, 1).applyQuaternion(look ? this.target.body.quat : this.quat);
    m4.lookAt(O.set(0, 0, 0), d, up); q.setFromRotationMatrix(m4); const ang = this.quat.angleTo(q); if (ang > 1e-3) this.quat.slerp(q, Math.min(1, POD.turn * 1.6 * dt / ang));
  }

  /** Rocks on the way push the course aside. */
  dodge() {
    this.push.set(0, 0, 0); for (const x of this.world.asteroids) { if (!x.alive) continue; a.copy(this.pos).sub(x.pos); const D = a.length(), R = x.r + 60; if (D < R) this.push.addScaledVector(a, (1.4 * (1 - (D - x.r) / 60)) / (D || 1)); }
  }

  fetch(dt) {
    const { world } = this; let H = this.from; if (H.gone || H.side !== this.side) { H = null; let bd = 1e9; for (const s of world.ships) if (s.side === this.side && !s.dead) { const k = s.pos.distanceTo(this.pos); if (k < bd) { bd = k; H = s; } } if (H) this.from = H; }
    if (!H) { this.gone = true; this.board.fallen(this.side, this.men, null); this.men = 0; return; }
    if ((this.think -= dt) <= 0) { this.think = .4; this.dodge(); }
    this.fly(H.pos, H.vel, POD.top, dt, null); if (this.pos.distanceTo(H.pos) < H.radius * .6 + 25) { this.gone = true; this.board.marines(H); H.marines += this.men; this.men = 0; }
  }

  /** Contact. From here on the shuttle is part of the hull and nobody aims at it any more. */
  clamp() { this.state = 'cut'; this.gone = true; this.t = BOARD.cut; this.board.docked.push(this); this.board.action(this.target, this.side, this.from); this.pose(); this.world.emit('boardClamp', { ship: this.target, room: this.target.comp.rooms[this.entry.room], pod: this }); }
  body() { const { hull } = this.target, k = hull.owner[this.entry.cell]; return k >= 0 ? hull.bodies[k] : null; }
  pose() {
    const B = this.body(), e = this.entry; if (!B || B.dead) return false; B.toWorld(a.set(...e.n).multiplyScalar(NOSE).add(b.set(...e.pos)), this.pos); B.velAt(this.pos, this.vel); d.set(-e.n[0], -e.n[1], -e.n[2]); up.set(0, 1, 0); if (Math.abs(e.n[1]) > .5) up.set(0, 0, 1);
    m4.lookAt(O.set(0, 0, 0), d, up); this.quat.setFromRotationMatrix(m4).premultiply(B.quat); return true;
  }

  /** Cut a hole from the plating to the room, or close it again with foam. */
  bore(open) {
    const T = this.target, { hull, cls } = T, e = this.entry, B = this.body(), { vdim, org, vs, seal } = cls, cells = new Set(e.through); if (!B) return;
    if (open) { for (let s = 1.2; s < e.len + .6; s += .8) for (const k of hull.carve(e.from[0] + e.n[0] * s, e.from[1] + e.n[1] * s, e.from[2] + e.n[2] * s, 1.15, 1500, .8, B.slot)) cells.add(k); }
    else {
      const R = 1.7, lo = [], hi = []; for (let i = 0; i < 3; i++) { const p = e.from[i], z = e.pos[i]; lo[i] = Math.max(0, Math.floor((Math.min(p, z) - R - org[i]) / vs[i])); hi[i] = Math.min(vdim[i] - 1, Math.floor((Math.max(p, z) + R - org[i]) / vs[i])); }
      for (let z = lo[2]; z <= hi[2]; z++) for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0]; x <= hi[0]; x++) { const v = x + vdim[0] * (y + vdim[1] * z); if (seal[v] && hull.dmg[v * 2] > 150) { hull.dmg[v * 2] = 150; cells.add((x >> 2) + cls.n[0] * ((y >> 2) + cls.n[1] * (z >> 2))); } }
      hull.grow(lo[0], lo[1], lo[2], hi[0], hi[1], hi[2]); hull.version++;
    }
    T.comp.touchCells([...cells]);
  }

  /** Cutting, entering, sealing; afterwards the shuttle just hangs there. */
  work(dt) {
    const T = this.target; if (T.left || !this.pose()) { this.done = true; if (this.men) { this.board.fallen(this.side, this.men, T); this.men = 0; this.world.emit('boardLost', { pod: this }); } return; }
    if (this.state === 'in') return; this.t -= dt; const r = T.comp.rooms[this.entry.room];
    if (this.state === 'cut' && this.t <= 0) { this.state = 'enter'; this.t = 2.2; this.bore(true); this.world.emit('boardBreach', { ship: T, room: r, pod: this }); }
    else if (this.state === 'enter' && this.t <= 0) {
      this.state = 'in'; this.bore(false); if (!r.lost) r.p = Math.max(r.p, 72);
      if (T.gone || T.side === this.side) { this.leave(this.men); return; } this.board.land(T, this.side, this.men, this.entry.room, this.from); this.men = 0;
    }
  }

  /** Cast off with those who made it back. */
  leave(men) { this.men = men; this.state = 'home'; this.gone = false; this.done = true; this.t = 1.2; this.touch = this.run = false; d.set(...this.entry.n).applyQuaternion(this.target.body.quat); this.vel.addScaledVector(d, 22); this.world.craft.push(this); }
}

/** The fight aboard one ship. */
export class Action {
  constructor(board, ship, side, by) {
    this.board = board; this.ship = ship; this.side = side; this.by = by; this.squads = []; const n = ship.comp.rooms.length;
    this.hold = new Uint8Array(n);            // 1: the attackers have this room
    this.accA = new Float32Array(n); this.accD = new Float32Array(n); this.will = new Float32Array(n).fill(2.5); this.stash = new Map(); this.dead = [0, 0]; this.crewDead = 0; this.landed = 0; this.taken = 0;
    this.t = 0; this.capT = 0; this.age = 0; this.idle = 0; this.fields = new Map(); this.aiT = 3; this.ventT = 9; this.far = 0; this.near = 0; this.fight = 0; this.vent = -1; this.ventAt = 0; this.share = 0; this.floods = 0; this.count = (k) => this.foes(k); this.muster();
  }

  /** Off-duty marines become squads: a guard for the bridge, the others start at the armouries. */
  muster() {
    const { ship, board } = this, { rooms } = ship.comp; this.nerve = ship.captured ? 1 : .6 + .4 * board.fit(ship); const all = board.marines(ship); let left = ship.captured ? all : Math.min(all, Math.ceil(board.most(ship) * board.fit(ship))); board.fallen(ship.side, all - left, ship); ship.marines = 0; if (left < 1) return;
    const key = this.keys()[0], pool = rooms.filter((r) => !r.lost && r.p > 50 && (r.type === 'armory' || r.type === 'crew')).sort((x, y) => (x.type === 'armory' ? 0 : 1) - (y.type === 'armory' ? 0 : 1)); const guard = Math.min(10, Math.ceil(left / 3));
    if (key) { this.squad(ship.side, guard, key.id, null).guard = true; left -= guard; }
    for (let i = 0; left > 0; i++) { const n = Math.min(10, left), r = pool.length ? pool[(i * 5) % Math.min(pool.length, 12)] : key || rooms.find((x) => !x.lost); if (!r) break; this.squad(ship.side, n, r.id, null); left -= n; }
  }

  squad(side, n, room, from) {
    const r = this.ship.comp.rooms[room], s = { id: this.board.world.nextId++, side, n, hurt: 0, max: n, q: side === this.side ? 1.05 : (.9 + .2 * (this.ship.skill ?? .6)) * this.nerve, room, prev: room, to: -1, door: -1, cut: 0, cutT: 1, lock: false, t: 0, T: 1, held: 0, take: 0, hyp: 0, air: 0, shock: r.shock, alive: r.alive ?? r.def.cells.length, goal: -1, order: -1, guard: false, from, fighting: false };
    this.squads.push(s); return s;
  }

  /** Command rooms that still exist. */
  keys() { const out = []; for (const t of KEY) for (const r of this.ship.has[t] || []) if (!r.lost) { out.push(r); break; } return out; }
  men(side) { let n = 0; for (const s of this.squads) if (s.side === side) n += s.n; return n; }

  /** Seconds from every room to a goal for one side, refreshed every few seconds. */
  field(goal, side) {
    const key = goal * 2 + (side === this.side ? 1 : 0), f = this.fields.get(key) || { d: new Float32Array(this.hold.length), at: -99 }; if (this.age - f.at < 1.6 || (f.at >= 0 && this.floods > 0)) return f.d; this.floods++; f.at = this.age; this.fields.set(key, f);
    return flood(this.ship, goal, side !== this.side, side === this.side ? this.count : null, f.d);
  }
  foes(room) { let n = 0; for (const s of this.squads) if (s.side !== this.side && s.room === room) n += s.n; return n; }

  step(dt) {
    const { ship } = this; this.age += dt; if ((this.t -= dt) > 0) return; this.t += TICK; dt = TICK; this.floods = 0; if (this.t < -.5) this.t = 0;
    const { rooms, doors } = ship.comp, L = this.squads, { board } = this, rand = board.rand; let fights = 0;
    for (const s of L) if (s.n > 0) this.suffer(s, rooms[s.room], dt);
    // fights: everybody in a room at the same time
    for (const s of L) s.fighting = false;
    for (let i = 0; i < L.length; i++) {
      const s = L[i]; if (s.side !== this.side || s.n <= 0 || s.fighting) continue; const k = s.room, r = rooms[k]; let A = 0, M = 0, D = 0, first = null;
      for (const x of L) if (x.room === k && x.n > 0) { const w = x.n * x.q * (x.held > 4 ? BOARD.cover : 1); if (x.side === this.side) A += w; else { M += x.n; D += w; first ||= x; } }
      const crew = this.hold[k] || ship.captured ? 0 : r.crew, C = crew * (ship.noncombat ? BOARD.civil : BOARD.crew) * (r.type === 'bridge' || r.type === 'cic' ? 1.5 : 1); if (!M && !crew) continue;
      D += C; fights++; for (const x of L) if (x.room === k) x.fighting = true;
      this.accD[k] += A * BOARD.hit * dt * (.6 + rand() * .8); this.accA[k] += D * BOARD.hit * dt * (.6 + rand() * .8);
      while (this.accA[k] >= 1) { this.accA[k]--; this.down(this.side, k); }
      while (this.accD[k] >= 1) { this.accD[k]--; if (rand() * (M + crew * BOARD.soft) < M) this.down(ship.side, k); else if (r.crew > 0) this.crewLoss(r, 1); }
      // a crew without marines gives up once it is clear how this ends
      if (!M) { if (A > C * 2) this.will[k] -= dt * Math.min(2, A / (C * 3 + 1)); if (this.will[k] <= 0 || r.crew <= 0) this.seize(k); }
    }
    this.fight = fights;
    for (const s of L) if (s.n > 0) { s.held += dt; this.move(s, rooms, doors, dt); }
    for (let i = L.length - 1; i >= 0; i--) if (L[i].n <= 0 && !L[i].hurt) L.splice(i, 1);
    this.grip(dt); if (this.over) return; this.defend(dt); this.judge(dt);
  }

  /** One of a side falls in a room: every second one is wounded and out of the fight, the others are dead. */
  down(side, k, deadly = .5) {
    let best = null; for (const s of this.squads) if (s.side === side && s.room === k && s.n > 0 && (!best || s.n > best.n)) best = s; if (!best) return false; best.n--; if (this.board.rand() < deadly) this.fallen(side, 1); else best.hurt++; return true;
  }
  /** One man of a squad, hit by the player on foot. */
  shoot(s) { if (s.n <= 0) return; s.n--; if (this.board.rand() < .5) this.fallen(s.side, 1); else s.hurt++; }
  fallen(side, n) { this.dead[side === this.side ? 1 : 0] += n; this.board.fallen(side, n, this.ship); }
  crewLoss(r, n) { n = Math.min(n, r.crew); r.crew -= n; this.crewDead += n; this.ship.casualties(n, 'fight'); }

  /** Fire, explosions and torn rooms take marines like everybody else. Their suits last in a room without air, but not while an open hatch blows everything out. */
  suffer(s, r, dt) {
    if (r.lost) { this.fallen(s.side, s.n + s.hurt); s.n = s.hurt = 0; return; } const rand = this.board.rand;
    if (thin(r, 38)) { s.hyp += dt; if (s.hyp > 2) { s.air += dt * (r.vent ? .18 : .006) * Math.max(4, s.n + s.hurt); while (s.air >= 1 && s.n + s.hurt > 0) { s.air--; if (s.hurt && rand() < .5) s.hurt--; else if (s.n) s.n--; else s.hurt--; this.fallen(s.side, 1); } } } else s.hyp = Math.max(0, s.hyp - dt * 2);
    if (r.fire > .35 && rand() < dt * r.fire * .05 * s.n) { s.n--; this.fallen(s.side, 1); }
    const bang = r.shock - s.shock, left = r.alive ?? s.alive; if (bang > .08 && !this.hold[r.id]) { const k = Math.min(s.n, Math.floor(s.n * bang * (.4 + rand()) + rand() * .6)); s.n -= k; this.fallen(s.side, k); } s.shock = r.shock;
    if (left < s.alive) { const k = Math.min(s.n, Math.ceil(s.n * (1 - left / s.alive))); s.n -= k; this.fallen(s.side, k); } s.alive = left;
  }

  /** The attackers have a room. What it does for the ship stops working. */
  seize(k) {
    if (this.hold[k]) return; const { ship } = this, r = ship.comp.rooms[k]; this.hold[k] = 1; this.taken++; this.accA[k] = this.accD[k] = 0;
    if (r.type === 'magazine') { const n = ship.has.magazine.filter((x) => !this.hold[x.id] && !x.lost).length + 1, got = {}; for (const t in ship.ammo) if (t !== 'pdc') { got[t] = Math.floor(ship.ammo[t] / n); ship.ammo[t] -= got[t]; } this.stash.set(k, got); }
    this.board.world.emit('boardRoom', { ship, room: r, side: this.side });
  }
  release(k, tell = true) {
    if (!this.hold[k]) return; const { ship } = this, r = ship.comp.rooms[k], got = this.stash.get(k); this.hold[k] = 0; this.taken--; this.will[k] = 2.5; if (got) { for (const t in got) ship.ammo[t] += got[t]; this.stash.delete(k); } if (PRIZE.includes(r.type) || KEY.includes(r.type)) r.shock = Math.min(r.shock, .5);
    if (tell) this.board.world.emit('boardRoom', { ship, room: r, side: ship.side });
  }
  /** Held machinery stays off, held command rooms give no orders. A little is left, because a ship without any command or power counts as lost. */
  grip() {
    const { has } = this.ship; for (const t of GRIP) {
      const l = has[t]; if (!l) continue; let held = false, sum = 0; for (const r of l) if (!r.lost) { sum += clamp((r.hp - .25) / .65); if (this.hold[r.id]) held = true; } if (!held) continue;
      const k = Math.min(.9, 1 - .08 * l.length / Math.max(.01, sum)); for (const r of l) if (this.hold[r.id] && !r.lost) r.shock = Math.max(r.shock, k);
    }
  }

  move(s, rooms, doors, dt) {
    const mine = s.side === this.side, k = s.room;
    if (s.fighting) { s.cut = 0; s.to = -1; return; }
    if (s.to >= 0) {
      if (rooms[s.to].lost) { s.to = -1; return; }
      if (s.cut > 0) { if ((s.cut -= rooms[k].vent ? dt * .5 : dt) <= 0) { if (mine && !s.lock) doors[s.door].broken = true; s.t = s.T; } return; }
      if ((s.t -= dt) <= 0) { s.prev = k; s.room = s.to; s.to = -1; s.held = 0; s.take = 0; const r = rooms[s.room]; s.shock = r.shock; s.alive = r.alive ?? r.def.cells.length; }
      return;
    }
    if (mine) { if (!this.hold[k]) { if ((s.take += dt) < .8) return; this.seize(k); } } else if (this.hold[k]) { if ((s.take += dt) < 1.5) return; this.release(k); s.take = 0; }
    s.goal = mine ? this.aim(s) : this.guardAt(s); const run = (!mine && thin(rooms[k], 40)) || rooms[k].vent;
    if (s.goal < 0 || (s.goal === k && !run)) return;
    const D = this.field(s.goal, s.side); let best = null, bw = 1e8; for (const e of layout(this.ship.cls).adj[k]) {
      const r = rooms[e.o]; if (r.lost || (!mine && thin(r))) continue; const x = doors[e.i], w = D[e.o] + e.m / BOARD.speed + gate(x, !mine) + (thin(r) ? 6 : r.vent ? 20 : 0) + (r.fire > .3 ? 18 : 0) + (e.o === s.prev && !run ? 4 : 0);
      if (w < bw) { bw = w; best = e; }
    }
    if (!best) return; const x = doors[best.i]; s.to = best.o; s.door = best.i; s.T = s.t = best.m / BOARD.speed; s.cut = gate(x, !mine); s.lock = s.cut > 0 && airlock(x) && (!mine || !x.locked); s.cutT = s.cut || 1;
  }

  /** Where an attacking squad wants to go: command rooms, a third squad takes the machinery, afterwards everybody guards. */
  aim(s) {
    const keys = this.keys(); let i = 0; for (const x of this.squads) { if (x === s) break; if (x.side === this.side && x.n > 0) i++; }
    if (i % 3 === 2) { let best = -1, bd = 1e8, D = null; for (const t of PRIZE) for (const r of this.ship.has[t] || []) if (!r.lost && !this.hold[r.id]) { D ||= this.field(s.room, s.side); const w = D[r.id]; if (w < bd) { bd = w; best = r.id; } } if (best >= 0) return best; }
    let best = -1, bw = 1e8; for (const r of keys) { let w = this.field(r.id, s.side)[s.room]; const has = this.squads.some((x) => x !== s && x.side === this.side && x.n > 0 && (x.goal === r.id || x.room === r.id)); if (this.hold[r.id]) w += has ? 500 : 120; else if (has) w += 40; if (w < bw) { bw = w; best = r.id; } }
    if (best >= 0 && bw < 1e8 && !(keys.length < 2 && this.hold[best])) return best;
    // no combat centre, or no way there: the rooms with most of the crew
    let bc = 0; if (this.squads.some((x) => x !== s && x.side === this.side && x.room === best && x.n > 1) || best < 0 || !this.hold[best]) { best = -1; const { rooms } = this.ship.comp, D = this.field(s.room, s.side); for (const r of rooms) if (!r.lost && !this.hold[r.id] && r.crew > 0 && D[r.id] < 1e8) { const w = r.crew / (6 + D[r.id]); if (w > bc) { bc = w; best = r.id; } } }
    return best;
  }

  /** Where the defenders go: their order, the bridge, or the closest intruders. */
  guardAt(s) {
    if (s.order >= 0) { if (!this.ship.comp.rooms[s.order].lost) return s.order; s.order = -1; }
    const keys = this.keys(); if (s.guard || s.n < 3) { const lost = keys.find((r) => this.hold[r.id]); return lost ? lost.id : keys[0]?.id ?? -1; }
    let best = -1, bw = 1e8; for (const x of this.squads) if (x.side === this.side && x.n > 0) { const w = this.field(x.room, s.side)[s.room]; if (w < bw) { bw = w; best = x.room; } }
    if (best < 0) for (const p of this.board.docked) if (p.target === this.ship && p.men > 0) return p.entry.room;
    if (best < 0) { const lost = keys.find((r) => this.hold[r.id]); return lost ? lost.id : keys[0]?.id ?? -1; } return best;
  }

  /** What a captain does on a ship without a player: bolt doors ahead of the intruders, let the air out around them. */
  defend(dt) {
    const { ship, board } = this, { rooms } = ship.comp; if (ship.player || (this.aiT -= dt) > 0) return; this.aiT = 2.5; const skill = ship.skill ?? .5; if (skill < .35 || ship.fn.bridge + ship.fn.cic < .2) return;
    if (this.vent >= 0) { const r = rooms[this.vent]; if (r.lost || this.age - this.ventAt > 22 || !this.squads.some((s) => s.side === this.side && s.room === this.vent && s.n > 0)) { r.vent = false; this.vent = -1; } }
    const lead = this.squads.find((s) => s.side === this.side && s.n > 0); if (!lead) return;
    if (!ship.bolts?.size) for (const r of this.keys()) board.lock(ship, r.id, true);
    if (!(this.vent >= 0) && this.age > this.ventT && board.rand() < skill * .22) for (const s of this.squads) if (s.side === this.side && s.n > 0) { const r = rooms[s.room]; if (r.vent || r.type === 'corridor' && r.def.volume > 260 || KEY.includes(r.type) || (!this.hold[r.id] && r.crew > 3) || this.foes(r.id)) continue; r.vent = true; this.vent = r.id; this.ventAt = this.age; this.ventT = this.age + 34 - skill * 12; break; }
  }

  /** Has somebody won? */
  judge(dt) {
    const { ship, board } = this, { rooms } = ship.comp, keys = this.keys(); let mine = 0, theirs = 0, held = 0, crew = 0; for (const s of this.squads) if (s.side === this.side) mine += s.n; else theirs += s.n;
    for (const r of rooms) { crew += r.crew; if (this.hold[r.id]) held += r.crew; } this.share = crew ? held / crew : 1;
    if (keys[0]) { let near = 1e9; for (const s of this.squads) if (s.side === this.side && s.n > 0) near = Math.min(near, this.hold[keys[0].id] ? 0 : this.field(keys[0].id, this.side)[s.room] || 0); if (near < 1e8) { this.far = Math.max(this.far, near); this.near = near; } }
    if (!mine) { let coming = false; for (const p of board.docked) if (p.target === ship && p.men > 0) coming = true; if (coming) return; if ((this.idle += dt) > 1.5) this.end(false); return; } this.idle = 0;
    const bridge = keys.find((r) => r.type === 'bridge'), all = keys.length > 0 && keys.every((r) => this.hold[r.id]), half = this.share >= .5 && (!bridge || this.hold[bridge.id]), few = crew - held < ship.crewMax * .06 && mine > theirs * 1.5;
    let contest = false; for (const r of keys) if (this.hold[r.id] && this.foes(r.id)) contest = true;
    if ((all || half || few) && !contest) { this.capT += dt; if (this.capT >= BOARD.hold) this.end(true); } else this.capT = Math.max(0, this.capT - dt * 2);
  }

  /** 0 on arrival, 1 with the ship in hand. */
  progress() { return clamp(.8 * (this.far ? 1 - this.near / this.far : 0) + .2 * this.capT / BOARD.hold); }

  end(won) {
    const { ship, board, side } = this; if (this.over) return; this.over = won ? 'captured' : 'repelled'; for (let k = 0; k < this.hold.length; k++) this.release(k, false); if (this.vent >= 0) ship.comp.rooms[this.vent].vent = false; if (ship.bolts) for (const k of [...ship.bolts]) board.lock(ship, k, false);
    // half of the wounded are fit again when it is over; whoever is left of the loser is a prisoner
    const keep = won ? side : ship.side; let back = 0; for (const s of this.squads) { if (s.side === keep) { const k = Math.ceil(s.hurt / 2); back += s.n + k; this.fallen(s.side, s.hurt - k); s.n += k; s.hurt = 0; } else { this.fallen(s.side, s.n + s.hurt); s.n = s.hurt = 0; } } this.squads = this.squads.filter((s) => s.n > 0); this.fix = this.age + 25;
    if (won) board.capture(ship, side, back, this.by); else { ship.marines = back; board.world.emit('repelled', { ship, side }); }
  }

  /** The ship is lost or blows up: who can runs for the shuttles. */
  flee() {
    let n = 0; for (const s of this.squads) { if (s.side === this.side) { const k = Math.ceil(s.n * .6); n += k; this.fallen(s.side, s.n + s.hurt - k); } s.n = s.hurt = 0; }
    for (const p of this.board.docked) if (p.target === this.ship && p.side === this.side && !p.done && p.state === 'in' && n > 0) { const k = Math.min(BOARD.men, n); n -= k; p.leave(k); } if (n > 0) this.fallen(this.side, n); this.over = 'lost';
    for (let k = 0; k < this.hold.length; k++) this.release(k, false);
  }
}

/** All boarding of one battle. Lives in world.systems. */
export class Boarding {
  constructor(world) {
    this.world = world; world.boarding = this; (world.systems ||= []).push(this); this.actions = new Map(); this.docked = []; this.queue = []; this.dead = [0, 0]; this.thinkT = 2; this.hushT = 0; this.quiet = false; this.auto = true; this.fate = null; let r = null;
    // seeded by the ships of the battle, so that the world's own random numbers stay as they were
    this.rand = () => { if (!r) { let k = 77; for (const s of world.ships) k = (k * 31 + s.hull.seed) % 1e9; r = rng(k); } return r(); };
  }
  on(ship) { const A = this.actions.get(ship); return A && !A.over ? A : undefined; }
  /** Marines a ship set out with, and those aboard who are off duty. */
  most(ship) { return Math.round((ship.cls.spec.marines ?? (ship.cls.spec.crew || 0) / 12) * (ship.mods?.marines ?? 1)); }
  marines(ship) { return ship.marines ??= this.most(ship); }
  /** Share of its garrison a ship can still use: hits cost crew, quarters and armouries, and without command rooms nobody leads. */
  fit(ship) {
    let gone = 0, all = 0; for (const t of ['armory', 'crew']) for (const r of ship.has[t] || []) { all++; if (r.lost || thin(r, 40)) gone++; }
    return Math.min(1, ship.comp.crew() / (ship.crewMax || 1) + .1) * (1 - .5 * (all ? gone / all : 0)) * (.6 + .4 * Math.max(ship.fn.bridge, ship.fn.cic));
  }
  /** Marines who would meet a party now. */
  guard(ship) { const A = this.on(ship); return A ? A.men(ship.side) : Math.min(this.marines(ship), this.most(ship) * this.fit(ship)); }
  fallen(side, n) { this.dead[side] = (this.dead[side] || 0) + n; }
  taken(ship, e) { for (const p of this.docked) if (p.target === ship && p.entry.room === e.room && p.entry.f === e.f) return true; return false; }

  /** Point defence still firing on each side of a ship, as a share of all it had. */
  flak(ship) {
    const F = ship.flak4 ||= { at: -9, n: [0, 0, 0, 0] }; if (this.world.time - F.at < 1.5) return F.n; F.at = this.world.time; const { n } = F, S = ship.shield; n[0] = n[1] = n[2] = n[3] = 0; let all = 0;
    for (const t of ship.turrets) if (t.type === 'pdc') { all++; if (!t.alive || ship.ammo.pdc <= 0) continue; const [x, , z] = t.m.pos, X = (x - S.mid.x) / S.axes.x, Z = (z - S.mid.z) / S.axes.z; n[Math.abs(X) > Math.abs(Z) ? (X < 0 ? 2 : 3) : Z < 0 ? 0 : 1]++; }
    if (all) for (let i = 0; i < 4; i++) n[i] /= all; return n;
  }

  /** Seconds from every room of a ship to its command room, for the choice of a place to land. */
  reach(ship) {
    const A = this.on(ship); if (A) return A.field((A.keys()[0] || ship.comp.rooms[0]).id, A.side); let f = ship.reachT; if (f && this.world.time - f.at < 4) return f.d;
    f = ship.reachT ||= { at: 0, d: new Float32Array(ship.comp.rooms.length) }; f.at = this.world.time; let goal = 0; for (const t of KEY) { const k = (ship.has[t] || []).find((r) => !r.lost); if (k) { goal = k.id; break; } } return flood(ship, goal, false, null, f.d);
  }

  check(from, to) {
    const no = (code, text) => ({ code, text }); if (!to || to.gone) return no('target', 'Kein Ziel. T wählt das Schiff im Fadenkreuz.'); if (!to.cls) return no('craft', 'Entern geht nur bei Schiffen und Stationen');
    if (to.side === from.side) return no('own', `${to.name} gehört uns schon`); if (from.dead) return no('dead', 'Kein Schiff');
    if (this.most(from) < BOARD.least) return no('none', 'Dieses Schiff hat keine Marines an Bord'); if (this.on(from)) return no('busy', 'Die Marines werden an Bord gebraucht'); if (this.marines(from) < BOARD.least) return no('empty', 'Keine Marines mehr');
    const t = (from.boardT ?? -99) + BOARD.pause - this.world.time; if (t > 0) return no('wait', `Enterfähren werden beladen, noch ${Math.ceil(t)} s`);
    if (to.pos.distanceTo(from.pos) > BOARD.range) return no('far', 'Zu weit weg, höchstens 1,5 km'); if (to.shield.up(to.shield.facing(from.pos))) return no('shield', 'Schild der zugewandten Seite steht noch'); return null;
  }

  /** Shuttles of one party. Without n the ship sends what it can and keeps a third of its marines as long as it has more. */
  launch(from, to, n = 0, { force = false } = {}) {
    if (!force && this.check(from, to)) return 0; const p = this.party(from), k = Math.min(n || BOARD.pods, p.k), men = p.men; if (men < 1) return 0;
    from.marines -= k * men; from.boardT = this.world.time; for (let i = 0; i < k; i++) this.queue.push({ from, to, men, t: .1 + i * 1.1, i }); return k;
  }

  start({ from, to, men, i }) {
    if (from.dead || from.left || to.left) { this.fallen(from.side, men); return; } const B = from.body, h0 = from.cls.hangars[0], x = h0 && !from.comp.rooms[h0.room].lost ? h0 : null; let out;
    if (x) { B.toWorld(a.set(...x.pos), b); B.dirWorld(a.set(...x.dir), d); out = d; } else { B.dirLocal(c.copy(to.pos).sub(B.pos), c); const s = c.x < 0 ? -1 : 1; B.toWorld(a.set(B.mid.x + s * (B.half.x + 4), B.mid.y, B.mid.z + (i - 1) * Math.min(26, B.half.z * .4)), b); out = B.dirWorld(a.set(s, 0, 0), d); }
    const p = new Pod(this, from, to, men, b, c.copy(B.velAt(b, c)).addScaledVector(out, 30)); this.world.craft.push(p); this.world.emit('board', { from, to, pod: p });
  }

  action(ship, side, by) { let A = this.actions.get(ship); if (A && !A.over && A.side === side) return A; A = new Action(this, ship, side, by); this.actions.set(ship, A); return A; }
  land(ship, side, men, room, by = null) { const A = this.action(ship, side, by), s = A.squad(side, men, room, by); A.landed += men; return s; }

  /** Bolt the doors of a room. Bolted doors stay shut, own marines get through, intruders need longer. */
  lock(ship, room, on = !ship.bolts?.has(room)) {
    const B = ship.bolts ||= new Set(); if (on) { if (B.size >= BOARD.bolts && !B.has(room)) return false; B.add(room); } else B.delete(room); for (const x of ship.comp.doors) x.locked = B.has(x.a) || B.has(x.b); return true;
  }
  /** Send the closest free squad of the defenders to a room; it stays there. A second call for the same room lets it go. */
  order(ship, room) {
    const A = this.on(ship); if (!A || A.over) return null; const old = A.squads.find((s) => s.side === ship.side && s.order === room && s.n > 0); if (old) { old.order = -1; return { s: old, on: false }; }
    const D = A.field(room, ship.side); let best = null, bw = 1e8; for (const s of A.squads) if (s.side === ship.side && s.n > 0) { const w = D[s.room] + (s.order >= 0 ? 60 : 0) + (s.fighting ? 30 : 0); if (w < bw) { bw = w; best = s; } } if (!best) return null; best.order = room; if (!best.fighting && best.cut <= 0) best.to = -1; return { s: best, on: true, t: bw };
  }

  step(dt) {
    for (let i = this.queue.length - 1; i >= 0; i--) if ((this.queue[i].t -= dt) <= 0) this.start(this.queue.splice(i, 1)[0]);
    for (let i = this.docked.length - 1; i >= 0; i--) { const p = this.docked[i]; p.work(dt); if (p.done) this.docked.splice(i, 1); }
    for (const [ship, A] of this.actions) {
      if (ship.left) { this.actions.delete(ship); continue; }
      if (!A.over) { if (ship.dead || ship.countdown !== null) A.flee(); else A.step(dt); } else { A.age += dt; if (A.fix !== undefined && A.age > A.fix) { A.fix = undefined; for (const x of ship.comp.doors) x.broken = false; } }
      for (const x of ship.comp.doors) if (x.broken) x.closed = .7;
    }
    for (const s of this.world.ships) if (s.bolts?.size) for (const x of s.comp.doors) if (x.locked) x.closed = 1;
    for (const s of this.world.ships) if (s.release && this.world.time > s.release) { s.release = 0; s.holdFire = false; }
    if ((this.hushT -= dt) <= 0) { this.hushT = .5; this.hush(); }
    if ((this.thinkT -= dt) <= 0) { this.thinkT = 1.5; if (this.auto) this.think(); }
  }

  /** Nobody shells a ship with own marines aboard, or a battered one that own shuttles are flying to: guns that fire by themselves and captains with missiles wait. */
  hush() {
    const { world } = this; let fly = false; for (const x of world.craft) if (x.pod && x.state === 'fly') fly = true; if (!this.actions.size && !this.quiet && !fly) return; this.quiet = false;
    for (const s of world.ships) { const A = !s.dead && s.target ? this.actions.get(s.target) : null, q = !!A && !A.over && A.side === s.side || (fly && !s.dead && !!s.target && this.spare(s.target, s.side)); s.hush = q; if (q) { this.quiet = s.holdFire = true; s.release = Math.max(s.release || 0, world.time + .8); } }   // captains and the helm respect `release`
    for (const k of world.captains) if (k.ship.hush) { k.mt = Math.max(k.mt ?? 0, 2); k.tt = Math.max(k.tt ?? 0, 2); }
  }

  /** Shuttles of this side are on their way to a ship that would not survive much more. */
  spare(T, side) { if (T.health() > .45 && T.comp.crew() > T.crewMax * .4) return false; for (const x of this.world.craft) if (x.pod && x.side === side && x.target === T && x.state === 'fly') return true; return false; }

  /** What a party without a number would be: shuttles and marines in each. */
  party(from) { const have = this.marines(from), rest = Math.floor(this.most(from) / 3), send = have - rest >= BOARD.least ? have - rest : have, k = Math.min(BOARD.pods, Math.max(1, Math.floor(send / BOARD.least))); return { k, men: Math.min(BOARD.men, Math.floor(send / k)) }; }
  /** Chances of `men` once they are aboard, 0 to 1; .5 where simulated fights went either way. */
  odds(men, to) { const crew = to.comp.crew(), need = 2 + .45 * this.guard(to) + crew * (to.noncombat ? .01 : .04), x = men / need; return x * x / (1 + x * x); }

  /** Captains without a player board when a big ship is weak. Whether the player has to expect a visit is decided once per battle. */
  think() {
    const { world } = this, P = world.ships.find((s) => (s.mine || s.player) && !s.dead), t = world.time;
    if (!this.fate && P) { let skill = -1; for (const s of world.ships) if (s.side !== P.side && !s.fixed && this.most(s) >= 12) skill = Math.max(skill, s.skill); if (skill >= 0) this.fate = { on: this.rand() < .3 + skill * .55, skill, t: t + 8 + this.rand() * 25 }; }
    if (P && this.fate?.on && t > this.fate.t) this.raid(P, t);
    for (const s of world.ships) {
      if (s.player || s.dead || s.captured || s.countdown !== null || this.marines(s) < BOARD.least || this.on(s) || t - (s.boardT ?? -999) < 70) continue;
      for (const x of world.ships) {
        if (x === P || x.side === s.side || x.dead || x.countdown !== null || x.crewMax < 60 || x.pos.distanceTo(s.pos) > BOARD.range) continue; const S = x.shield; if (S.up(S.facing(s.pos))) continue;
        // friends of a party that is already aboard follow it as long as that helps
        const A = this.on(x), men = Math.min(36, this.marines(s)); if (A) { if (A.side === s.side && this.odds(A.men(s.side) + men, x) > .35 && this.rand() < .3 && this.launch(s, x, 0, { force: true })) break; continue; }
        if (x.health() < .8 && x.health() > .2 && this.odds(men, x) > .5 && this.rand() < .12 && this.launch(s, x, 0, { force: true })) break;
      }
    }
  }

  /** Visit for the player: those near enough send shuttles as soon as one of his shield sides is open, not more than he can deal with. Afterwards three minutes of peace at least. */
  raid(P, t) {
    if (P.countdown !== null || this.on(P) || P.health() < .25) return; const S = P.shield; if (S.up(0) && S.up(1) && S.up(2) && S.up(3)) return; let n = 0, men = 0;
    for (const s of this.world.ships) if (s.side !== P.side && !s.fixed && !s.dead && !s.captured && s.countdown === null && this.marines(s) >= BOARD.least && !this.on(s) && s.pos.distanceTo(P.pos) < 2600) {
      const p = this.party(s); let k = p.k; while (k > 0 && (men + k * p.men > BOARD.raid || this.odds(men + k * p.men, P) > .2 + .3 * this.fate.skill)) k--; if (!k && !n) k = 1; if (k) { n += this.launch(s, P, k, { force: true }); men += k * p.men; }
    }
    if (n) { this.fate.t = t + 180 + this.rand() * 60; this.fate.on = this.rand() < .6; this.fate.n = (this.fate.n || 0) + 1; }
  }

  /** A ship changes hands. Everything that still counts it for its old side has to let go. */
  capture(ship, side, men, by = null) {
    const { world } = this, from = ship.side; if (ship.dead || from === side) return; const A = this.actions.get(ship); if (A && !A.over) A.over = 'captured';
    const own = ship.player; ship.side = side; ship.captured = { from, by, at: world.time }; ship.marines = men; ship.player = ship.mine = false; ship.trigger = false; ship.manual = null; ship.target = null; ship.aimCell = -1; ship.launchQ.length = 0; ship.skill = Math.min(ship.skill, .3); ship.served = null; ship.input.boost = false;
    // a prize crew serves every second gun and needs a moment to find the switches
    let k = 0; for (const t of ship.turrets) { t.target = null; t.prey = null; if (t.type !== 'pdc' && t.alive && k++ % 2) { t.alive = false; t.idle = true; } } ship.holdFire = true; ship.release = world.time + 22;
    if (ship.wing) { ship.wing.queue.length = 0; ship.wing.order = 'defend'; }
    for (const s of world.ships) { if (s.target === ship && s.side === side) { s.target = null; s.aimCell = -1; } for (const t of s.turrets) { if (t.target === ship && s.side === side) t.target = null; if (t.prey === ship && s.side === side) t.prey = null; } if (s.alarm?.foe === ship && s.side === side) s.alarm.foe = null; if (s.served === ship) s.served = null; }
    const left = world.ships.find((s) => s !== ship && s.side === from && !s.dead && s.wing) || world.ships.find((s) => s !== ship && s.side === from && !s.dead);
    for (const x of world.craft) {
      if (x.target === ship && x.side === side && !x.pod) x.target = null;
      if (x.home === ship && x.side !== side && !x.pod) { x.home = left || { id: -1, side: from, dead: true, gone: true, pos: x.pos.clone(), vel: V(), wing: null, target: null, body: null, cls: null }; if (x.mode === 'return') x.mode = 'free'; x.target = null; }
    }
    // own missiles on their way to the new prize switch off
    for (const m of world.missiles) if (m.target === ship && m.side === side && !m.gone) { m.gone = true; world.fx.explosion(m.pos, m.vel, 2, 'missile'); world.emit('strike', { m, ship: null, shield: false }); }
    for (const c1 of world.captains) if (c1.ship === ship) { c1.t = 0; c1.wt = 1e9; if (c1.foes) c1.foes.length = 0; } else if (c1.foes?.includes(ship) && c1.ship.side === side) c1.foes.splice(c1.foes.indexOf(ship), 1);
    world.emit('captured', { ship, from, to: side, by, own });
  }
}
