import * as THREE from 'three';
import { clamp, rng } from '../math.js';
import { Body, collide, collideRock } from './body.js';
import { Craft } from './craft.js';
import { BODY, CRAFT as FLYER, Grid, MASK, MISSILE, ROCK, SIZE } from './grid.js';
import { Ship } from './ship.js';
import { Services } from './station.js';
import { DRAIN } from './shield.js';
import { WEAPONS } from './weapons.js';

const V = () => new THREE.Vector3();
const a = V(), b = V(), c3 = V(), d = V(), e = V(), n0 = V(), la = V(), lb = V(), ld = V(), h0 = V();
const lc = [0, 0, 0], at = V(), pose = { x: 0, y: 0, z: 0, q: null }, slice = new Float32Array(1024), sliceN = new Uint16Array(1024);
const from = V();
/** Narrow a stretch of a ray to a slab around m of half-width h. */
function clip(span, p, d, m, h) {
  if (Math.abs(d) < 1e-7) return Math.abs(p - m) <= h;
  let u = (m - h - p) / d, v = (m + h - p) / d; if (u > v) { const x = u; u = v; v = x; } if (u > span[0]) span[0] = u; if (v < span[1]) span[1] = v; return span[0] <= span[1];
}
/** Mass of a rock by radius cubed (porous, or nobody would see one move) and the momentum a hit gives it per unit of power and radius. */
export const ROCK_MASS = 2600; const PUSH = 1e5;
const TEAR = 80;     // cells that may tear loose in one step
const NOFX = new Proxy({}, { get: () => () => {} });

/** The battle. Pure simulation: rendering, sound and UI listen through fx and emit(). */
export class World {
  constructor({ seed = 1, fx = NOFX, onEvent = null, onPieces = null } = {}) {
    this.rand = rng(seed); this.fx = fx; this.onEvent = onEvent; this.onPieces = onPieces; this.time = 0; this.nextId = 1;
    this.ships = []; this.bodies = []; this.craft = []; this.missiles = []; this.asteroids = []; this.env = null; this.captains = [];
    this.shots = []; this.free = []; this.crushT = new Map(); this.blasts = [];
    /** Objects with step(dt) that run at the end of every step. */
    this.systems = [new Services(this)]; this.grid = new Grid(); this.span = [0, 0];
    this.hazards = null;      // forces of the surroundings, src/sim/hazards.js
    this.deadRock = 0; this.tick = 0; this.waves = []; this.torn = []; this.tornAt = null; this.tearLeft = Infinity;     // no limit outside of step(), for hulks and tests

    for (let i = 0; i < 2600; i++) this.free.push({ pos: V(), vel: V(), prev: V(), kind: 'pdc', side: 0, age: 0, life: 0, pen: 0, w: null, owner: null, inside: null, depth: 0, carved: 0 });
  }
  emit(name, data) { this.onEvent?.(name, data); }

  /** Everything in opt reaches the ship and stays in ship.opt: { classId, side, pos, quat, name, skill, seed, mods, ... } */
  addShip(opt) { const s = new Ship(this, opt); this.ships.push(s); this.bodies.push(s.body); return s; }

  // --- shooting ------------------------------------------------------------------------
  fire(owner, type, pos, dir, w) {
    const s = this.free.pop(); if (!s) return;
    const k = w.spread * (owner.player ? .6 : 1);
    s.pos.copy(pos); s.prev.copy(pos); d.set(dir.x + (this.rand() - .5) * 2 * k, dir.y + (this.rand() - .5) * 2 * k, dir.z + (this.rand() - .5) * 2 * k).normalize();
    s.vel.copy(owner.vel).addScaledVector(d, w.speed); s.type = type; s.kind = type === 'gun' ? 'pdc' : type; s.side = owner.side; s.age = 0; s.life = w.range / w.speed * 1.35; s.pen = w.pen; s.w = w; s.owner = owner; s.inside = null; s.depth = 0; s.carved = -9;
    this.shots.push(s);
    this.fx.muzzle(pos, d, owner.vel, w.size, s.kind); this.emit('shot', { owner, type, pos });
  }

  missile(owner, kind, pos, dir, vel, target) {
    const w = WEAPONS[kind];
    const m = { id: this.nextId++, kind, w, owner, side: owner.side, pos: pos.clone(), vel: vel.clone(), dir: dir.clone(), quat: new THREE.Quaternion().setFromUnitVectors(a.set(0, 0, -1), dir), target, hp: w.hp, age: 0, gone: false, aim: V().set(this.rand() - .5, this.rand() - .5, this.rand() - .5), delay: owner.cls ? .55 : .25, radius: 3 }; this.missiles.push(m);
    this.fx.muzzle(pos, dir, owner.vel, kind === 'torpedo' ? 2.4 : 1.6, 'missile'); this.emit('launch', { owner, kind, pos, m });
  }

  spawnCraft(home, type, pos, dir, hangar) {
    const v = home.body.velAt(pos, a).addScaledVector(dir, hangar.dir[2] < 0 ? 95 : 30); const x = new Craft(this, home, type, pos, dir, v);
    if (Math.abs(hangar.dir[1]) > .5) { x.quat.copy(home.body.quat); x.timer = 1.1; } else if (hangar.dir[2] < -.5) x.quat.copy(home.body.quat);   // side and stern gates: nose first
    this.craft.push(x); this.emit('craft', { craft: x }); return x;
  }

  nearestFoe(who, range) { let best = null, bd = range; for (const s of this.ships) if (s.side !== who.side && !s.dead) { const k = s.pos.distanceTo(who.pos); if (k < bd) { bd = k; best = s; } } return best; }

  /** Closest own station that can still repair and rearm, at any distance: a goal for ships in need. station.canServe(ship) says whether place and speed are right. */
  serviceFor(ship, range = Infinity) { let best = null, bd = range; for (const s of this.ships) if (s.service) { const st = s.serviceState(ship); if (st === 'off') continue; const k = s.pos.distanceTo(ship.pos); if (k < bd) { bd = k; best = s; } } return best; }

  /** A living cell of the target, so that fire walks over the hull instead of always hitting the centre. */
  aimAt(who, target, out) {
    if (!target.cls) return out.copy(target.pos);
    if (who.aimCell === undefined || who.aimCell < 0 || target.hull.owner[who.aimCell] !== target.body.slot) { const l = target.body.surface; who.aimCell = l[Math.floor(this.rand() * l.length)] ?? -1; if (who.aimCell < 0) return out.copy(target.pos); }
    target.hull.localCentre(who.aimCell, lc); return target.body.toWorld(h0.set(lc[0] * .7, lc[1] * .7, lc[2] * .85), out);
  }

  pdcTarget(ship, t, from) {
    let best = null, bs = 1; const up = ship.body.dirWorld(e.set(0, t.m.up, 0), e), ux = up.x, uy = up.y, uz = up.z, fx = from.x, fy = from.y, fz = from.z, { missiles, craft } = this, { side } = ship;
    for (let i = 0; i < missiles.length; i++) {
      const m = missiles[i]; if (m.side === side || m.gone) continue; const p = m.pos, dx = p.x - fx, dy = p.y - fy, dz = p.z - fz, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 1500 * 1500) continue; const l = Math.sqrt(d2); if (dx * ux + dy * uy + dz * uz < -.12 * l) continue;
      const s = l / 1500 * (.5 * (m.kind === 'torpedo' ? .7 : 1) * (.8 + .4 * ((m.id * 5 + t.i * 3) % 7) / 7)); if (s < bs) { bs = s; best = m; }
    }
    for (let i = 0; i < craft.length; i++) {
      const x = craft[i]; if (x.side === side || x.gone) continue; const p = x.pos, dx = p.x - fx, dy = p.y - fy, dz = p.z - fz, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 1250 * 1250) continue; const l = Math.sqrt(d2); if (dx * ux + dy * uy + dz * uz < -.12 * l) continue;
      const s = l / 1250 * (.9 * (.8 + .4 * ((x.id * 5 + t.i * 3) % 7) / 7)); if (s < bs) { bs = s; best = x; }
    }
    if (!best && !ship.hush && ship.target && !ship.target.gone && ship.target.cls) { const x = ship.target; if (x.pos.distanceTo(from) < 1050) { c3.copy(x.pos).sub(from); if (c3.dot(up) > -.1 * c3.length()) best = x; } }
    return best;
  }

  // --- damage ----------------------------------------------------------------------------
  enclosed(hull, c) { const { nb } = hull.cls; for (let o = c * 6, e = o + 6; o < e; o++) if (nb[o] < 0 || hull.owner[nb[o]] < 0) return false; return true; }

  tearLoose(body, c, origin, power) {
    const { hull } = body, { cls } = hull; if (hull.owner[c] !== body.slot) return;
    const inner = this.enclosed(hull, c); hull.localCentre(c, lc); body.toWorld(a.set(lc[0], lc[1], lc[2]), b);
    body.velAt(b, c3); const k = clamp(power / 300, .1, 1.6);
    if (origin) { d.copy(b).sub(origin); const l = d.length() || 1; d.multiplyScalar(1 / l); } else d.set(this.rand() - .5, this.rand() - .5, this.rand() - .5).normalize();
    c3.addScaledVector(d, (2 + this.rand() * 13) * k); c3.x += (this.rand() - .5) * 3; c3.y += (this.rand() - .5) * 3; c3.z += (this.rand() - .5) * 3;
    const o = body.origin; pose.x = o.x; pose.y = o.y; pose.z = o.z; pose.q = body.quat; hull.detach(c, this.time, inner ? .22 : 50 + this.rand() * 70, pose, c3, 1 + this.rand() * 5 * k, .5 + this.rand() * 2.4 * k);
    body.structDirty = true;
    const ship = body.ship; if (!ship) return;
    const id = cls.room[c]; ship.stats.damage++;
    if (id >= 0) {
      const r = ship.comp.rooms[id]; if (r.crew > 0) { let left = 1; for (const x of r.def.cells) if (hull.owner[x] === body.slot) left++; const lost = Math.min(r.crew, Math.ceil(r.crew / left)); r.crew -= lost; ship.casualties(lost, 'blast'); }
      if (r.type === 'tank' && !r.cooked && ship.rand() < .22) this.lightTank(ship, r, .4 + ship.rand() * 1.6);
      if (r.type === 'magazine' && !r.cooked && ship.rand() < .07 && ship.ammo.heavy + ship.ammo.missile + ship.ammo.cannon > 40) { r.cooked = true; ship.cook.push({ t: .5 + ship.rand() * 1.8, room: r }); this.emit('magazine', { ship }); }
    }
    ship.comp.touchCell(c);
  }

  /** Tear a cell loose now, or in one of the next steps when this one already had its share: big blasts must not stop the game. */
  tear(body, c, origin, power) {
    if (this.tearLeft > 0) { this.tearLeft--; this.tearLoose(body, c, origin, power); return; }
    if (body.hull.owner[c] !== body.slot || body.hull.due[c]) return; body.hull.due[c] = 1; body.pending++; this.torn.push(body, c, origin && (this.tornAt ||= origin.clone()), power);
  }
  /** What the steps before left over. */
  tearRest() {
    const l = this.torn; if (!l.length) return; let i = 0;
    for (; i < l.length && this.tearLeft > 0; i += 4) { const body = l[i], c = l[i + 1], { hull } = body; body.pending--; hull.due[c] = 0; const o = hull.owner[c]; if (o >= 0) { this.tearLeft--; this.tearLoose(hull.bodies[o], c, l[i + 2], l[i + 3]); } }
    if (i === l.length) l.length = 0; else { l.copyWithin(0, i); l.length -= i; }
  }

  /** Carve material out of one body and tear loose what no longer holds. Returns the number of cells lost. from and to pick a shell of the sphere. */
  wound(body, world, r, power, heat = 1, push = power, from = 0, to = 1) {
    const { hull } = body; body.toLocal(world, la); const px = la.x, py = la.y, pz = la.z, list = hull.carve(px, py, pz, r, power / hull.armor, heat, body.slot, from, to); let n = 0; this.tornAt = null;
    for (let i = 0; i < list.length; i++) { const c = list[i]; if (hull.failed(c)) { this.tear(body, c, world, push); n++; } }
    if (body.ship) body.ship.comp.touchCells(list);
    return n;
  }

  explode(pos, vel, { r, power, kind = 'he', shooter = null, body = null, inside = false, fx = true }) {
    // the front of a big one takes a few steps to run through the hull
    const parts = r > 17 ? Math.min(7, Math.ceil((r - 10) / 6)) : 1; if (parts > 1) this.waves.push({ pos: pos.clone(), vel: vel.clone(), r, power, k: 1, n: parts });
    for (let i = 0; i < this.bodies.length; i++) {
      const B = this.bodies[i]; if (B.dead || B.pos.distanceToSquared(pos) > (B.radius + r) ** 2) continue;
      const n = this.wound(B, pos, r, power, 1, power, 0, 1 / parts);
      if (n || B === body || (parts > 1 && this.near(B, pos, r * .6))) { d.copy(B.pos).sub(pos).normalize().multiplyScalar(power * r * 4200); if (B.cells.length > 5) B.impulse(d, pos); }
      const s = B.ship; if (s && !s.gone) {
        B.toLocal(pos, lb); if (shooter?.stats && shooter.side !== s.side) shooter.stats.hits++;
        const reach = r * 1.7, rooms = s.comp.rooms; for (let i = 0; i < rooms.length; i++) { const m = rooms[i], q = m.def.centre; if (m.lost || (q[0] - lb.x) ** 2 + (q[1] - lb.y) ** 2 + (q[2] - lb.z) ** 2 > (reach + m.half + .1) ** 2) continue; const D = Math.hypot(q[0] - lb.x, q[1] - lb.y, q[2] - lb.z) - Math.cbrt(m.def.volume) * .5; if (D > reach) continue; const k = clamp(1 - Math.max(0, D) / reach) * clamp(power / 420, .08, 1.3); m.shock = Math.min(1, m.shock + k * .55); if (inside && m.p > 40 && s.rand() < k * .75) m.fire = Math.max(m.fire, .18 + k * .35); if (m.crew && k > .25) { const dead = Math.floor(m.crew * k * .35 * s.rand()); m.crew -= dead; s.casualties(dead, 'blast'); } }
        this.emit('hit', { ship: s, pos, power, r, cells: n, inside });
      }
    }
    for (const x of this.craft) if (!x.gone) { const D = x.pos.distanceTo(pos); if (D < r * 2.2 + x.radius) x.hit(power * .5 * (1 - D / (r * 2.2 + x.radius)) + 4); }
    for (const x of this.missiles) if (!x.gone && x.pos.distanceTo(pos) < r * 1.3 && x.age > .5) { x.hp -= power * .35; if (x.hp <= 0) { x.gone = true; this.emit('intercept', { m: x, by: null }); this.blasts.push({ t: .05, pos: x.pos.clone(), vel: x.vel.clone(), r: 3, power: 40, kind: 'missile' }); } }
    for (let i = 0; i < this.asteroids.length; i++) { const x = this.asteroids[i]; if (x.alive && x.pos.distanceTo(pos) < x.r + r) this.hurtRock(i, power * r * .05, pos, vel, power * r * PUSH); }
    this.hazards?.blast?.(pos, r);
    if (fx) { this.fx.explosion(pos, vel, r * (kind === 'reactor' ? 1.5 : 1.15), inside ? 'internal' : kind); this.emit('explosion', { pos, r, kind, inside, power }); }
  }

  /** Does a body have material within r of a point? */
  near(B, pos, r) { B.toLocal(pos, lb); const l = B.surface, { px, py, pz } = B.hull.cls; for (let i = 0; i < l.length; i++) { const c = l[i]; if ((px[c] - lb.x) ** 2 + (py[c] - lb.y) ** 2 + (pz[c] - lb.z) ** 2 < r * r) return true; } return false; }
  stepWaves(dt) {
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]; w.pos.addScaledVector(w.vel, dt); for (let k = 0; k < this.bodies.length; k++) { const B = this.bodies[k]; if (!B.dead && B.pos.distanceToSquared(w.pos) < (B.radius + w.r) ** 2) this.wound(B, w.pos, w.r, w.power, 1, w.power, w.k / w.n, (w.k + 1) / w.n); }
      if (++w.k >= w.n) this.waves.splice(i, 1);
    }
  }

  /** Damage and push of a rock. J: momentum in N s along `way`, or away from pos when there is none. */
  hurtRock(i, dmg, pos, vel, J = 0, way = null) {
    const x = this.asteroids[i]; if (!x?.alive) return; x.hp -= dmg;
    if (J) { if (way) d.copy(way); else d.copy(x.pos).sub(pos); const l = d.length() || 1; x.vel.addScaledVector(d, Math.min(60, J / (ROCK_MASS * x.r ** 3)) / l); const v = x.vel.length(); if (v > 180) x.vel.multiplyScalar(180 / v); } this.fx.dust(pos, d.copy(x.vel).addScaledVector(n0.copy(pos).sub(x.pos).normalize(), 6), Math.min(14, 2 + dmg * .12));
    if (x.hp <= 0) { this.fx.dust(x.pos, x.vel, x.r * 1.1); this.breakRock(i); this.emit('rock', { pos: x.pos, r: x.r }); }
    void vel;
  }

  /** A rock falls apart; the pieces take its speed along. With burst(rock) the map only shows the dust, without it the map makes the pieces as well. */
  breakRock(i) {
    const { env } = this, x = this.asteroids[i]; if (env?.breakAsteroid && !env.burst) { env.breakAsteroid(i); return; }
    env?.burst?.(x); x.alive = false; x.hp = 0; if (x.r < 19) return;
    const n = x.r > 60 ? 5 : 3, R = this.rand, turn = R() * 6.283, size = x.r * Math.cbrt(.75 / n);
    for (let k = 0; k < n; k++) {
      const z = 1 - 2 * (k + .5) / n, t = turn + k * 2.39996, s = Math.sqrt(1 - z * z), out = 2 + R() * 4 + 60 / (size + 6); a.set(Math.cos(t) * s, z, Math.sin(t) * s);
      this.addRock(b.copy(a).multiplyScalar(x.r * .62).add(x.pos), c3.copy(x.vel).addScaledVector(a, out), Math.max(12, size * (.85 + R() * .3)), x.kind, x.look?.[2] || 0, .3 * Math.min(1.5, 30 / size));
    }
  }

  /** One more rock, in the place of one that is gone where possible. */
  addRock(pos, vel, r, kind = 'rock', heat = 0, spin = .05) {
    const K = this.asteroids, R = this.rand; let i = this.deadRock; while (i < K.length && K[i].alive) i++; this.deadRock = i + 1; if (i >= 600) return null;
    return (K[i] = { pos: pos.clone(), vel: vel.clone(), r, hp: r * r * .9, alive: true, quat: new THREE.Quaternion(R() - .5, R() - .5, R() - .5, R() - .5).normalize(), spin: V().set(R() - .5, R() - .5, R() - .5).multiplyScalar(spin * 2), kind, shape: Math.floor(R() * 4), look: [R(), .78 + R() * .42, heat] });
  }

  /** Rocks move and turn; the quick ones among them crash into others. */
  stepRocks(dt) {
    const K = this.asteroids, n = K.length; this.tick = (this.tick + 1) % 4; if (rocks.length < n * 4) { rocks = new Float64Array(n * 8); fast = new Int32Array(n * 2); } let m = 0;
    for (let i = 0; i < n; i++) {
      const x = K[i], o = i * 4; if (!x.alive) { rocks[o + 3] = -1e9; if (i < this.deadRock) this.deadRock = i; continue; } const v = x.vel, p = x.pos; p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt; if ((i + this.tick) % 4 === 0) spin(x, dt * 4);
      rocks[o] = p.x; rocks[o + 1] = p.y; rocks[o + 2] = p.z; rocks[o + 3] = x.r + 4; if (v.x * v.x + v.y * v.y + v.z * v.z > 64) fast[m++] = i;
    }
    for (let k = this.tick & 1; k < m; k += 2) {
      const i = fast[k], o = i * 4, x = rocks[o], y = rocks[o + 1], z = rocks[o + 2], r = rocks[o + 3] - 8;
      for (let j = 0, e = 0; j < n; j++, e += 4) { const dx = rocks[e] - x, dy = rocks[e + 1] - y, dz = rocks[e + 2] - z, q = r + rocks[e + 3]; if (dx * dx + dy * dy + dz * dz < q * q && q > 0 && j !== i) this.rockHit(i, j); }
    }
  }
  rockHit(i, j) {
    const A = this.asteroids[i], B = this.asteroids[j]; if (!A.alive || !B.alive) return; const N = n1.copy(B.pos).sub(A.pos), l = N.length() || 1, ma = A.r ** 3, mb = B.r ** 3, over = A.r + B.r - l; if (over <= 0) return; N.multiplyScalar(1 / l);
    A.pos.addScaledVector(N, -over * mb / (ma + mb)); B.pos.addScaledVector(N, over * ma / (ma + mb)); const v = N.dot(A.vel) - N.dot(B.vel); if (v <= 0) return; const J = 1.35 * v * ma * mb / (ma + mb); A.vel.addScaledVector(N, -J / ma); B.vel.addScaledVector(N, J / mb);
    if (v < 6) return; const p = N.multiplyScalar(A.r).add(A.pos).clone(); this.hurtRock(i, 4 * v * mb / (ma + mb) * Math.min(1, B.r / 20), p, B.vel); this.hurtRock(j, 4 * v * ma / (ma + mb) * Math.min(1, A.r / 20), p, A.vel); this.emit('rockHit', { pos: p, speed: v, r: Math.min(A.r, B.r) });
  }

  /** A fuel tank has been torn open: it goes up after t seconds. */
  lightTank(ship, room, t) { if (room.cooked) return; room.cooked = true; ship.cook.push({ t, room }); this.emit('tank', { ship, room, t }); }

  /** The piece of a hull that holds a room today, which need not be the main body. */
  bodyOf(ship, def) { const { owner, bodies } = ship.hull; for (const c of def.cells) if (owner[c] >= 0) return bodies[owner[c]]; return ship.body; }

  /** One tank explodes, neighbours follow with a delay, everybody near takes a beating. */
  tankBlast(ship, room) {
    const B = this.bodyOf(ship, room.def); if (B.dead) return; const p = B.toWorld(a.set(...room.def.centre), b).clone(), v = B.velAt(p, V()), size = Math.cbrt(room.def.volume), R = clamp(size * 1.5, 14, 32);
    this.explode(p, v, { r: R, power: 560, kind: 'torpedo', body: B }); this.emit('tankBlast', { ship, room, pos: p, r: R });
    for (const o of ship.has.tank) if (o !== room && !o.cooked) { const q = o.def.centre, D = Math.hypot(q[0] - room.def.centre[0], q[1] - room.def.centre[1], q[2] - room.def.centre[2]) - Math.cbrt(o.def.volume) * .5; if (D < R * 1.5 && ship.rand() < .85) this.lightTank(ship, o, .5 + ship.rand() * 1.9 + Math.max(0, D) * .02); }
    this.shock(p, R * 6, 420, ship);
  }

  /** Pressure and splinters of a big blast for ships in the vicinity: takes shield charge, tears at bare hulls, pushes. */
  shock(pos, reach, power, from = null) {
    for (const s of this.ships) {
      if (s === from || s.gone) continue; const D = s.pos.distanceTo(pos) - s.radius * .6; if (D > reach) continue; const k = clamp(1 - Math.max(0, D) / reach), S = s.shield, hit = S.enter(pos, s.pos);
      s.body.impulse(d.copy(s.pos).sub(pos).normalize().multiplyScalar(s.body.mass / s.body.heft * 3 * k), s.pos);
      if (hit && S.absorb(hit, 'torpedo', power * k / DRAIN.torpedo)) continue;
      const l = s.body.surface; let best = -1, bd = 1e12; s.body.toLocal(pos, la); for (let i = 0; i < 14 && l.length; i++) { const c = l[Math.floor(this.rand() * l.length)]; s.hull.localCentre(c, lc); const q = (lc[0] - la.x) ** 2 + (lc[1] - la.y) ** 2 + (lc[2] - la.z) ** 2; if (q < bd) { bd = q; best = c; } }
      if (best >= 0) { s.hull.localCentre(best, lc); this.blasts.push({ t: .05 + this.rand() * .25, body: s.body, local: V().set(lc[0], lc[1], lc[2]), r: 3 + 5 * k, power: power * .6 * k + 60, kind: 'he' }); }
    }
    for (const x of this.craft) if (!x.gone && x.pos.distanceTo(pos) < reach * .5) x.hit(80);
  }

  cookOff(ship, k) {
    if (k.room.type === 'tank') { this.tankBlast(ship, k.room); return; }
    const q = k.room.def.centre; ship.body.toWorld(a.set(...q), b); const p = b.clone(); if (ship.body.dead) return;
    ship.ammo.heavy *= .4; ship.ammo.missile = Math.floor(ship.ammo.missile * .4); ship.ammo.cannon *= .5;
    this.explode(p, ship.vel, { r: 10 + this.cellsScale(ship) * 5, power: 480, kind: 'torpedo', body: ship.body, inside: false }); this.emit('cook', { ship, pos: p });
  }
  cellsScale(ship) { return clamp(ship.hull.total / 3000, .2, 1.6); }

  reactorBlast(ship) {
    const r = ship.failing || ship.has.reactor?.[0], p = (r ? ship.body.toWorld(a.set(...r.def.centre), b) : ship.pos).clone(), R = 24 + this.cellsScale(ship) * 22;
    ship.countdown = null; this.killShip(ship, 'reactor');
    this.explode(p, ship.vel, { r: R, power: 900, kind: 'reactor', body: ship.body });
    // the pressure wave runs along the keel and opens the hull in several places
    for (let i = 0; i < 5; i++) { const c = ship.cls.cells[Math.floor(this.rand() * ship.cls.cells.length)]; ship.hull.localCentre(c, lc); this.blasts.push({ t: .25 + this.rand() * 2.6, body: ship.body, local: V().set(lc[0] * .6, lc[1] * .6, lc[2]), r: 9 + this.rand() * 9, power: 420, kind: 'internal' }); }
    for (const x of this.ships) if (x !== ship && !x.dead) { const D = x.pos.distanceTo(p) - x.radius; if (D < R * 2.4) x.body.impulse(d.copy(x.pos).sub(p).normalize().multiplyScalar(x.body.mass / x.body.heft * 4), x.pos); }
  }

  killShip(ship, why) {
    if (ship.dead) return; ship.dead = true; ship.gone = true; ship.deadAt = this.time; ship.power = 0; ship.countdown = null; ship.launchQ.length = 0; if (ship.wing) ship.wing.queue.length = 0; ship.unmoor();
    for (let i = 0; i < 4; i++) { const l = ship.body.cells, c = l[Math.floor(this.rand() * l.length)]; if (c === undefined) break; ship.hull.localCentre(c, lc); this.blasts.push({ t: 1 + this.rand() * 14, body: ship.body, local: V().set(...lc), r: 5 + this.rand() * 6, power: 260, kind: 'internal' }); }
    this.emit('death', { ship, why });
  }

  killCraft(x) {
    if (x.gone) return; x.gone = true; x.killed = true; this.fx.explosion(x.pos, x.vel, x.radius * 1.3, 'fighter'); this.fx.shards(x.pos, x.vel, 26, 26, .8, .9); this.emit('craftLost', { craft: x });
  }

  crush(A, B, hits, speed, P, N) {
    const key = A.hull.seed * 1e6 + A.slot * 1000 + B.slot + (B.ship?.id || 0) * 7.13 + (A.ship?.id || 0) * 3.31; if ((this.crushT.get(key) || -1) > this.time) return; this.crushT.set(key, this.time + .11);
    const mA = A.mass / A.heft, mB = B.mass / B.heft, ka = clamp(2 * mB / (mA + mB), .12, 1.25), kb = clamp(2 * mA / (mA + mB), .12, 1.25), pw = Math.min(900, (speed - 3) * 15), m = hits.length / 5, take = Math.min(m, 9);
    for (let i = 0; i < take; i++) { const o = Math.floor(this.rand() * m) * 5; a.set(hits[o + 2], hits[o + 3], hits[o + 4]); const p = a.clone(); this.wound(A, p, 3.8, pw * ka, .45, 90); this.wound(B, p, 3.8, pw * kb, .45, 90); if (i < 4) { A.velAt(p, b); this.fx.shards(p, b, 7, 9, .7, .5); this.fx.impact(p, N, b, clamp(speed / 14, .6, 3.5), 'kinetic'); } }
    this.emit('crash', { a: A.ship, b: B.ship, speed, pos: P });
  }

  crushRock(A, rock, hits, speed, P, N) {
    const key = A.hull.seed * 1e6 + A.slot * 1000 + (A.ship?.id || 0) * 3.31 + .5; if ((this.crushT.get(key) || -1) > this.time) return; this.crushT.set(key, this.time + .11);
    // a standing shield side takes most of it
    let soft = 1; const S = A.ship && !A.ship.dead && A.ship.body === A ? A.ship.shield : null, hit = S && S.enter(rock.pos, A.pos); if (hit) soft = S.absorb(hit, 'torpedo', Math.min(1600, speed * rock.r * .7) / DRAIN.torpedo) ? .2 : .6;
    const m = hits.length / 5, take = Math.min(m, soft < .5 ? 3 : 9), pw = Math.min(900, (speed - 2) * 17) * soft;
    for (let i = 0; i < take; i++) { const o = Math.floor(this.rand() * m) * 5, p = V().set(hits[o + 2], hits[o + 3], hits[o + 4]); this.wound(A, p, 3.8, pw, .4, 90); if (i < 3) { this.fx.shards(p, A.vel, 6, 8, .7, .4); this.fx.dust(p, rock.vel, 5); } }
    this.hurtRock(this.asteroids.indexOf(rock), speed * 3, P, A.vel); this.emit('crash', { a: A.ship, b: null, speed, pos: P }); void N;
  }

  /** Pieces that lost contact become bodies of their own. */
  structure(B) {
    if (B.pending > 0) { B.structTimer = 0; return; }     // cells that are about to go still count here
    B.structDirty = false; const { hull } = B, { cls } = hull, { n } = cls, ship = B.ship;
    // a hull bends at its weakest frame: a slice with too little material left gives way
    if (B.cells.length > 150) {
      const { iz } = cls; if (!cls.slice) { cls.slice = new Float32Array(n[2]); for (const c of cls.cells) cls.slice[iz[c]] += cls.cellHard[c]; }
      const s = slice, cnt = sliceN; s.fill(0, 0, n[2]); cnt.fill(0, 0, n[2]); let total = 0;
      for (const c of B.cells) if (hull.owner[c] === B.slot) { const z = iz[c]; s[z] += cls.cellHard[c] * hull.integrity(c); cnt[z]++; total++; }
      let acc = 0; const load = 1 + Math.min(1, B.omega.length() * 1.4);
      for (let z = 0; z < n[2]; z++) { const f = acc / total; acc += cnt[z]; if (!cnt[z] || f < .1 || f > .9) continue; const lever = 4 * f * (1 - f); if (s[z] / cls.slice[z] < .24 * lever * load) { for (const c of B.cells) if (iz[c] === z && hull.owner[c] === B.slot) this.tear(B, c, null, 60); if (ship) this.emit('snap', { ship, z }); if (B.pending > 0) { B.structDirty = true; return; } break; } }
    }
    const parts = hull.islands(B.slot, B.cells), slots = [B.slot];
    if (!parts.length) { B.cells = []; B.dead = true; return; }
    const parentVel = B.vel.clone(), parentPos = B.pos.clone(), O = B.omega.clone();
    for (let i = 1; i < parts.length; i++) {
      const p = parts[i];
      if (p.length < 9 || this.bodies.length > 74) { for (const c of p) this.tearLoose(B, c, null, 40); continue; }
      const slot = hull.bodies.length; for (const c of p) { hull.owner[c] = slot; hull.drawOwner[c] = slot; }
      const K = new Body(hull, slot); hull.bodies.push(K); K.quat.copy(B.quat); K.origin.copy(B.origin);
      K.pos.copy(K.com).applyQuaternion(K.quat).add(B.origin); K.sync();
      K.vel.copy(K.pos).sub(parentPos).cross(O).negate().add(parentVel); K.omega.copy(O);
      d.copy(K.pos).sub(parentPos).normalize(); const kick = 1.2 + this.rand() * 3; K.vel.addScaledVector(d, kick); K.omega.x += (this.rand() - .5) * .16; K.omega.y += (this.rand() - .5) * .16; K.omega.z += (this.rand() - .5) * .16;
      B.vel.addScaledVector(d, -kick * K.mass / B.mass); K.born = this.time; this.bodies.push(K); slots.push(slot);
      if (ship) { ship.comp.touchCells(p); this.emit('split', { ship, cells: p.length, pos: K.pos }); }
    }
    B.refresh(); if (slots.length > 1) this.onPieces?.(hull, slots);
  }

  // --- projectiles ---------------------------------------------------------------------------
  /** Walk a shot through the damage field of a body. Returns true when it is spent. */
  pierce(s, B, from, to) {
    const { hull } = B, { cls } = hull, { org, vs, vdim, hard, n } = cls, slot = B.slot, own = hull.owner;
    B.toLocal(from, la); B.toLocal(to, lb); ld.copy(lb).sub(la); const L = ld.length(); if (L < 1e-4) return false; ld.multiplyScalar(1 / L);
    const Px = la.x, Py = la.y, Pz = la.z, Dx = ld.x, Dy = ld.y, Dz = ld.z, span = this.span; span[0] = 0; span[1] = L;
    if (!clip(span, Px, Dx, B.mid.x, B.half.x) || !clip(span, Py, Dy, B.mid.y, B.half.y) || !clip(span, Pz, Dz, B.mid.z, B.half.z)) return false;
    const w = s.w, step = .45, t0 = span[0], t1 = span[1];
    for (let t = t0; t <= t1; t += step) {
      if (s.inside === B) { s.depth += step; if (w.fuse && s.depth > w.fuse) { B.toWorld(at.set(Px + Dx * t, Py + Dy * t, Pz + Dz * t), at); this.detonate(s, at, B, true); return true; } }
      const x = Math.floor((Px + Dx * t - org[0]) / vs[0]), y = Math.floor((Py + Dy * t - org[1]) / vs[1]), z = Math.floor((Pz + Dz * t - org[2]) / vs[2]);
      if (x < 0 || y < 0 || z < 0 || x >= vdim[0] || y >= vdim[1] || z >= vdim[2]) continue;
      if (own[(x >> 2) + n[0] * ((y >> 2) + n[1] * (z >> 2))] !== slot) continue;
      const v = x + vdim[0] * (y + vdim[1] * z), h = hard[v]; if (!h || hull.dmg[v * 2] > 185) continue;
      const cost = h * (1 - hull.dmg[v * 2] / 255) * hull.armor; B.toWorld(at.set(Px + Dx * t, Py + Dy * t, Pz + Dz * t), at);
      const first = s.inside !== B;
      if (first) { s.inside = B; s.depth = 0; s.carved = -9; B.velAt(at, c3); this.fx.impact(at, n0.copy(s.vel).normalize().negate(), c3, w.size || 2, s.kind === 'rail' ? 'kinetic' : s.kind === 'pdc' ? 'pdc' : 'he'); if (s.owner?.stats && B.ship && B.ship.side !== s.side && s.type !== 'pdc') s.owner.stats.hits++; if (B.ship && s.kind !== 'pdc') this.emit('hit', { ship: B.ship, pos: at, power: w.power * .4, r: 2, cells: 0, inside: false }); else if (B.ship) this.emit('tick', { ship: B.ship, pos: at }); }
      if (s.pen >= cost) {
        s.pen -= cost; if (t - s.carved > 1.1 || first) { s.carved = t; this.wound(B, at, w.blast ? 1.3 : w.r, w.blast ? 260 : w.power, 1, 90); if (s.kind === 'rail' && this.rand() < .3) { B.velAt(at, c3); this.fx.shards(at, c3.addScaledVector(n0.copy(s.vel).normalize(), 40), 5, 16, .5, 1); } }
        if (B.ship && s.kind === 'rail') { const id = cls.room[(x >> 2) + n[0] * ((y >> 2) + n[1] * (z >> 2))]; if (id >= 0) { const r = B.ship.comp.rooms[id]; r.shock = Math.min(1, r.shock + .12); if (r.p > 40 && B.ship.rand() < .02) r.fire = .2; } }
        continue;
      }
      if (w.blast || s.missile) { this.detonate(s, at, B, s.depth > 2.5); return true; }
      this.wound(B, at, w.r, w.power, .8, 60); if (s.kind === 'rail') { B.impulse(d.copy(s.vel).multiplyScalar(700), at); }
      return true;
    }
    if (s.inside === B && t1 < L) { s.inside = null; if (s.kind === 'rail') { B.toWorld(at.set(Px + Dx * t1, Py + Dy * t1, Pz + Dz * t1), at); B.velAt(at, c3); this.fx.shards(at, c3.addScaledVector(n0.copy(s.vel).normalize(), 60), 14, 22, .6, 1); } }
    return false;
  }

  detonate(s, pos, body, inside) { const w = s.w; if (s.m) s.m.gone = true; this.explode(pos.clone(), body ? body.velAt(pos, V()) : s.vel, { r: w.r, power: w.power, kind: s.missile || 'he', shooter: s.owner, body, inside }); }

  /** Everything a shot or missile can meet goes into the grid once per step, in the order bodies, missiles, craft, rocks. */
  fillGrid() {
    const G = this.grid, { asteroids: K, craft: F, missiles: M, bodies: B } = this; G.clear();
    for (let i = K.length - 1; i >= 0; i--) { const x = K[i]; if (x.alive) { ball.radius = x.r; G.add(ROCK, x, i, x.pos, ball, 0); } }
    for (let i = F.length - 1; i >= 0; i--) { const x = F[i]; if (!x.gone) G.add(FLYER, x, i, x.pos, x, 6); }
    for (let i = M.length - 1; i >= 0; i--) { const x = M[i]; if (!x.gone) G.add(MISSILE, x, i, x.pos, none, 11); }
    for (let i = B.length - 1; i >= 0; i--) { const x = B[i]; if (!x.dead) G.add(BODY, x, i, x.pos, x.ship && x.ship.shield.radius > x.radius ? x.ship.shield : x, 0); }
  }

  stepShots(dt) {
    const list = this.shots, { head, next, item, kind, ref, index, X, Y, Z, R } = this.grid;
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i], P = s.pos, vx = s.vel.x, vy = s.vel.y, vz = s.vel.z, px = P.x, py = P.y, pz = P.z; s.age += dt; s.prev.x = px; s.prev.y = py; s.prev.z = pz; P.x = px + vx * dt; P.y = py + vy * dt; P.z = pz + vz * dt; let done = s.age > s.life;
      if (!done) {
        const v2 = (vx * vx + vy * vy + vz * vz) * dt, light = s.kind === 'pdc' || s.kind === 'cannon';
        // G.at() written out: a call would box three numbers for every shot
        for (let e = head[(Math.imul(Math.floor(px / SIZE), 73856093) ^ Math.imul(Math.floor(py / SIZE), 19349663) ^ Math.imul(Math.floor(pz / SIZE), 83492791)) & MASK]; e >= 0; e = next[e]) {
          const o = item[e], k = kind[o]; if (!light && (k === MISSILE || k === FLYER)) continue;
          // closest point of this step's path to the centre
          const ox = X[o], oy = Y[o], oz = Z[o], u = clamp(((ox - px) * vx + (oy - py) * vy + (oz - pz) * vz) / v2, 0, 1), w = dt * u, cx = px + vx * w, cy = py + vy * w, cz = pz + vz * w, D = (cx - ox) * (cx - ox) + (cy - oy) * (cy - oy) + (cz - oz) * (cz - oz), r = R[o];
          if (D > r * r) continue; const x = ref[o];
          if (k === BODY) { if (this.shotBody(s, x, D, dt)) { done = true; break; } }
          else if (k === MISSILE) {
            const m = x; if (m.side === s.side || m.gone || (s.kind === 'pdc' && D >= 3.4 * 3.4)) continue; m.hp -= s.kind === 'cannon' ? 25 : s.type === 'gun' ? 3 : 1; done = true;
            if (m.hp <= 0) { m.gone = true; m.shot = true; this.fx.explosion(m.pos, m.vel, m.kind === 'torpedo' ? 6 : 3.2, 'missile'); this.fx.shards(m.pos, m.vel, 8, 14, .4, .9); this.emit('intercept', { m, by: s.owner }); } break;
          } else if (k === FLYER) {
            const q = x.radius + (s.kind === 'cannon' ? 6 : 0); if (x.side === s.side || x.gone || D >= q * q) continue;
            x.lastHit = s.owner; b.set(cx, cy, cz); x.hit(s.type === 'gun' ? 13 : s.kind === 'pdc' ? 9 : 120, s.vel); this.fx.impact(b, n0.copy(s.vel).normalize().negate(), x.vel, .4, 'pdc'); done = true; break;
          } else {
            if (!x.alive || D >= r * r * .92) continue; b.set(cx, cy, cz).sub(x.pos).setLength(r).add(x.pos); if (s.w.blast) this.detonate(s, b, null, false); else this.hurtRock(index[o], s.w.power * .04, b, s.vel, s.w.power * s.w.r * PUSH, s.vel); done = true; break;
          }
        }
      }
      if (done) { list[i] = list[list.length - 1]; list.pop(); s.owner = null; this.free.push(s); }
    }
  }

  /** A shot passes close to a body: shield first, then the hull. D: squared distance of its path to the centre. True when the shot is spent. */
  shotBody(s, B, D, dt) {
    if (B.dead || (s.age < .25 && B.ship === s.owner && s.inside !== B)) return false;
    const S = B.ship && B.ship !== s.owner && s.inside !== B ? B.ship.shield : null, reach = S ? Math.max(S.radius, B.radius) : B.radius; if (D > reach * reach) return false; void dt;
    if (S) { const hit = S.enter(s.prev, s.pos); if (hit) { const kind = s.type; if (S.absorb(hit, kind)) { if (kind === 'rail') s.pen *= .4; else { s.pos.lerpVectors(s.prev, s.pos, hit.t); return true; } } } }
    return this.pierce(s, B, s.prev, s.pos);
  }

  stepMissiles(dt) {
    const G = this.grid, { next, item, kind, ref } = G;
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i]; if (m.gone) { this.missiles.splice(i, 1); continue; }
      m.age += dt; const w = m.w; if (m.target?.gone) { m.target = m.target.cls || this.rand() < .02 ? this.nearestFoe(m, 5000) : m.target; if (m.target?.gone) m.target = null; }
      const t = m.target, burn = m.age > m.delay;
      if (t && burn) {
        a.copy(t.pos); if (t.cls) { const h = t.body.half; b.set(m.aim.x * h.x * 1.1, m.aim.y * h.y, m.aim.z * h.z * 1.5).add(t.body.mid); t.body.toWorld(b, a); }
        b.copy(a).sub(m.pos); const dist = b.length(); c3.copy(t.vel).sub(m.vel); const closing = Math.max(40, -c3.dot(b) / dist), tgo = dist / closing;
        // steer for the predicted miss: proportional navigation with a cap on turn rate
        d.copy(b).addScaledVector(c3, Math.min(tgo, 6)).multiplyScalar(1.6).addScaledVector(b, .55).normalize();
        const ang = m.dir.angleTo(d); if (ang > 1e-4) m.dir.lerp(d, Math.min(1, w.turn * dt / ang)).normalize();
        if (!t.cls && dist < 14) { this.detonate({ w: { ...w, r: 9, power: 130 }, owner: m.owner, missile: 'missile', vel: m.vel, m }, m.pos, null, false); m.gone = true; this.emit('strike', { m, ship: t, shield: false }); continue; }
      }
      if (burn) { const sp = m.vel.dot(m.dir); m.vel.addScaledVector(m.dir, clamp(w.top - sp, 0, w.accel * dt)); c3.copy(m.vel).addScaledVector(m.dir, -m.vel.dot(m.dir)); const l = c3.length(); if (l > .01) m.vel.addScaledVector(c3, -Math.min(1, w.accel * .55 * dt / l)); }
      m.quat.setFromUnitVectors(a.set(0, 0, -1), m.dir); b.copy(m.pos); from.copy(b); m.pos.addScaledVector(m.vel, dt);
      if (m.age > w.life) { m.gone = true; this.emit('strike', { m, ship: null, shield: false }); this.fx.explosion(m.pos, m.vel, 2, 'missile'); continue; }
      const s = m.s || (m.s = { w, pen: w.pen, inside: null, depth: 0, carved: -9, vel: m.vel, owner: m.owner, side: m.side, kind: 'missile', missile: m.kind, type: m.kind, m });
      for (let e = G.at(b.x, b.y, b.z); e >= 0 && !m.gone; e = next[e]) {
        const o = item[e]; if (kind[o] === ROCK) { const x = ref[o]; if (x.alive && x.pos.distanceToSquared(m.pos) < (x.r + 2) ** 2) { this.detonate(s, m.pos, null, false); m.gone = true; this.emit('strike', { m, ship: null, shield: false }); } continue; }
        if (kind[o] !== BODY) continue; const B = ref[o];
        if (B.dead || (m.age < 1.6 && (B.ship === m.owner || B.ship === m.owner.home))) continue; const S = B.ship && B.ship.side !== m.side ? B.ship.shield : null;
        if (B.pos.distanceToSquared(m.pos) > (Math.max(B.radius, S ? S.radius : 0) + 14) ** 2) continue; b.copy(from);
        const hit = S && S.enter(b, m.pos);
        if (hit && S.absorb(hit, m.kind)) { m.pos.lerpVectors(b, m.pos, hit.t); m.gone = true; this.emit('strike', { m, ship: B.ship, side: hit.side, shield: true }); this.fx.explosion(m.pos, B.ship.vel, m.kind === 'torpedo' ? 9 : 4, 'missile'); break; }
        if (this.pierce(s, B, b, m.pos)) { m.gone = true; this.emit('strike', { m, ship: B.ship, shield: false }); break; }
      }
    }
  }

  // --- main step ----------------------------------------------------------------------------------
  step(dt) {
    if (this.fx) this.fx.time = this.time;     // effects are born where things are now: until integrate() that is the old time, a ship at 200 m/s covers 3 m in one step
    this.time += dt; this.tearLeft = TEAR; this.tearRest(); this.stepWaves(dt);
    const { captains, ships, craft } = this; for (let i = 0; i < captains.length; i++) if (!captains[i].ship.player) captains[i].step(dt);
    for (let i = 0; i < ships.length; i++) ships[i].step(dt);
    for (let i = 0; i < craft.length; i++) craft[i].step(dt);
    for (let i = this.blasts.length - 1; i >= 0; i--) { const k = this.blasts[i]; if ((k.t -= dt) > 0) continue; this.blasts.splice(i, 1); let p = k.pos, v = k.vel; if (k.body) { if (k.body.dead) continue; p = k.body.toWorld(k.local, V()); v = k.body.velAt(p, V()); } this.explode(p, v, { ...k, body: k.body || null, inside: k.kind === 'internal' }); }
    for (let i = 0; i < this.bodies.length; i++) if (!this.bodies[i].dead) this.bodies[i].integrate(dt);
    if (this.fx) this.fx.time = this.time;
    const K = this.asteroids; this.stepRocks(dt);
    const L = this.bodies;
    // coarse test on plain numbers with a few metres to spare, because contacts push bodies while the loop runs
    for (let i = 0; i < L.length; i++) {
      const A = L[i]; if (A.dead) continue; const { x, y, z } = A.pos, r = A.radius;
      for (let j = i + 1; j < L.length; j++) { const B = L[j], p = B.pos, dx = p.x - x, dy = p.y - y, dz = p.z - z, q = r + B.radius + 8; if (dx * dx + dy * dy + dz * dz > q * q || B.dead || (A.hull === B.hull && this.time - Math.max(A.born, B.born) < 2.5)) continue; collide(A, B, this); }
      for (let k = 0, n = K.length; k < n; k++) { const o = k * 4, dx = rocks[o] - x, dy = rocks[o + 1] - y, dz = rocks[o + 2] - z, q = r + rocks[o + 3]; if (q > 0 && dx * dx + dy * dy + dz * dz < q * q && K[k].alive) collideRock(A, K[k], this); }
    }
    this.fillGrid(); this.stepShots(dt); this.stepMissiles(dt);
    let left = 8000;     // cells whose structure is checked in one step
    for (let i = 0, n = L.length; i < n; i++) { const B = L[i]; B.structTimer -= dt; if (B.structDirty && B.structTimer <= 0 && !B.dead && left > 0) { left -= B.cells.length; B.structTimer = .14; this.structure(B); } }
    this.tearLeft = Infinity;
    for (let i = L.length - 1; i >= 0; i--) if (L[i].dead && !L[i].ship) L.splice(i, 1);
    for (let i = 0; i < craft.length; i++) if (!craft[i].gone && craft[i].mode !== 'launch') this.craftHits(craft[i]);
    for (let i = craft.length - 1; i >= 0; i--) if (craft[i].gone) craft.splice(i, 1);
    this.crushT.size > 400 && this.crushT.clear();
    for (let i = 0; i < this.systems.length; i++) this.systems[i].step(dt);
  }

  /** A fighter against hulls and rocks. */
  craftHits(x) {
    const L = this.bodies, { x: px, y: py, z: pz } = x.pos;
    for (let i = 0; i < L.length; i++) {
      const B = L[i], p = B.pos, dx = p.x - px, dy = p.y - py, dz = p.z - pz; if (B.dead || dx * dx + dy * dy + dz * dz > B.radius * B.radius || (x.mode === 'return' && B.ship === x.home)) continue;
      const { cls, owner } = B.hull; B.toLocal(x.pos, la); const c = cls.cellAt([la.x, la.y, la.z]); if (c >= 0 && owner[c] === B.slot && cls.inside(la.x, la.y, la.z, .4)) { this.explode(x.pos.clone(), x.vel, { r: 4, power: 110, kind: 'fighter', body: B }); x.hit(1e4); return; }
    }
    for (let k = 0, n = this.asteroids.length; k < n; k++) { const o = k * 4, dx = rocks[o] - px, dy = rocks[o + 1] - py, dz = rocks[o + 2] - pz, r = rocks[o + 3] - 2; if (r > 0 && dx * dx + dy * dy + dz * dz < r * r && this.asteroids[k].alive) { x.hit(1e4); return; } }
  }
}
/** Turn a rock by its slow spin; small angles, so the quaternion can be advanced directly. */
function spin(x, dt) {
  const w = x.spin, q = x.quat, hx = w.x * dt * .5, hy = w.y * dt * .5, hz = w.z * dt * .5, qx = q.x, qy = q.y, qz = q.z, qw = q.w; if (hx * hx + hy * hy + hz * hz < 1e-13) return;
  const nx = qx + hx * qw + hy * qz - hz * qy, ny = qy + hy * qw + hz * qx - hx * qz, nz = qz + hz * qw + hx * qy - hy * qx, nw = qw - hx * qx - hy * qy - hz * qz, l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + nw * nw); q.set(nx * l, ny * l, nz * l, nw * l);
}
const n1 = V(); let rocks = new Float64Array(1024), fast = new Int32Array(512); const ball = { radius: 1.5 }, none = { radius: 0 };
