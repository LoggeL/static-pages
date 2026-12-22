import * as THREE from 'three';
import { clamp, rng } from '../math.js';
import { Body, collide, collideRock } from './body.js';
import { Craft } from './craft.js';
import { Ship } from './ship.js';
import { WEAPONS } from './weapons.js';

const V = () => new THREE.Vector3();
const a = V(), b = V(), c3 = V(), d = V(), e = V(), n0 = V(), la = V(), lb = V(), ld = V(), h0 = V();
const lc = [0, 0, 0];
const NOFX = new Proxy({}, { get: () => () => {} });

/** The battle. Pure simulation: rendering, sound and UI listen through fx and emit(). */
export class World {
  constructor({ seed = 1, fx = NOFX, onEvent = null, onPieces = null } = {}) {
    this.rand = rng(seed); this.fx = fx; this.onEvent = onEvent; this.onPieces = onPieces; this.time = 0; this.nextId = 1;
    this.ships = []; this.bodies = []; this.craft = []; this.missiles = []; this.asteroids = []; this.env = null; this.captains = [];
    this.shots = []; this.free = []; this.crushT = new Map(); this.blasts = [];
    for (let i = 0; i < 2600; i++) this.free.push({ pos: V(), vel: V(), prev: V(), kind: 'pdc', side: 0, age: 0, life: 0, pen: 0, w: null, owner: null, inside: null, depth: 0, carved: 0 });
  }
  emit(name, data) { this.onEvent?.(name, data); }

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
    if (Math.abs(hangar.dir[1]) > .5) { x.quat.copy(home.body.quat); x.timer = 1.1; } else x.quat.copy(home.body.quat);
    this.craft.push(x); this.emit('craft', { craft: x }); return x;
  }

  nearestFoe(who, range) { let best = null, bd = range; for (const s of this.ships) if (s.side !== who.side && !s.dead) { const k = s.pos.distanceTo(who.pos); if (k < bd) { bd = k; best = s; } } return best; }

  /** A living cell of the target, so that fire walks over the hull instead of always hitting the centre. */
  aimAt(who, target, out) {
    if (!target.cls) return out.copy(target.pos);
    if (who.aimCell === undefined || who.aimCell < 0 || target.hull.owner[who.aimCell] !== target.body.slot) { const l = target.body.surface; who.aimCell = l[Math.floor(this.rand() * l.length)] ?? -1; if (who.aimCell < 0) return out.copy(target.pos); }
    target.hull.localCentre(who.aimCell, lc); return target.body.toWorld(h0.set(lc[0] * .7, lc[1] * .7, lc[2] * .85), out);
  }

  pdcTarget(ship, t, from) {
    let best = null, bs = 1; const up = ship.body.dirWorld(e.set(0, t.m.up, 0), e);
    const test = (x, range, weight) => { c3.copy(x.pos).sub(from); const l = c3.length(); if (l > range || c3.dot(up) < -.12 * l) return; const s = l / range * weight; if (s < bs) { bs = s; best = x; } };
    for (const m of this.missiles) if (m.side !== ship.side && !m.gone) test(m, 1500, .5 * (m.kind === 'torpedo' ? .7 : 1) * (.8 + .4 * ((m.id * 5 + t.i * 3) % 7) / 7));
    for (const x of this.craft) if (x.side !== ship.side && !x.gone) test(x, 1250, .9 * (.8 + .4 * ((x.id * 5 + t.i * 3) % 7) / 7));
    if (!best && ship.target && !ship.target.gone && ship.target.cls) { const x = ship.target; if (x.pos.distanceTo(from) < 1050) { c3.copy(x.pos).sub(from); if (c3.dot(up) > -.1 * c3.length()) best = x; } }
    return best;
  }

  // --- damage ----------------------------------------------------------------------------
  enclosed(hull, c) { const { cls } = hull; for (let f = 0; f < 6; f++) { const k = cls.neighbour(c, f); if (k < 0 || hull.owner[k] < 0) return false; } return true; }

  tearLoose(body, c, origin, power) {
    const { hull } = body, { cls } = hull; if (hull.owner[c] !== body.slot) return;
    const inner = this.enclosed(hull, c); hull.localCentre(c, lc); body.toWorld(a.set(lc[0], lc[1], lc[2]), b);
    body.velAt(b, c3); const k = clamp(power / 300, .1, 1.6);
    if (origin) { d.copy(b).sub(origin); const l = d.length() || 1; d.multiplyScalar(1 / l); } else d.set(this.rand() - .5, this.rand() - .5, this.rand() - .5).normalize();
    c3.addScaledVector(d, (2 + this.rand() * 13) * k); c3.x += (this.rand() - .5) * 3; c3.y += (this.rand() - .5) * 3; c3.z += (this.rand() - .5) * 3;
    const o = body.origin; hull.detach(c, this.time, inner ? .22 : 50 + this.rand() * 70, { x: o.x, y: o.y, z: o.z, q: body.quat }, c3, 1 + this.rand() * 5 * k, .5 + this.rand() * 2.4 * k);
    body.structDirty = true;
    const ship = body.ship; if (!ship) return;
    const id = cls.room[c]; ship.stats.damage++;
    if (id >= 0) {
      const r = ship.comp.rooms[id], left = r.def.cells.reduce((s, x) => s + (hull.owner[x] === body.slot ? 1 : 0), 0) + 1, lost = Math.min(r.crew, Math.ceil(r.crew / left)); r.crew -= lost; ship.casualties(lost, 'blast');
      if (r.type === 'magazine' && !r.cooked && ship.rand() < .07 && ship.ammo.heavy + ship.ammo.missile + ship.ammo.cannon > 40) { r.cooked = true; ship.cook.push({ t: .5 + ship.rand() * 1.8, room: r }); this.emit('magazine', { ship }); }
    }
    ship.comp.touchCells([c]);
  }

  /** Carve material out of one body and tear loose what no longer holds. Returns the number of cells lost. */
  wound(body, world, r, power, heat = 1, push = power) {
    const { hull } = body; body.toLocal(world, la); const px = la.x, py = la.y, pz = la.z, list = hull.carve(px, py, pz, r, power, heat, body.slot).slice(); let n = 0;
    for (const c of list) if (hull.failed(c)) { this.tearLoose(body, c, world, push); n++; }
    if (body.ship) body.ship.comp.touchCells(list);
    return n;
  }

  explode(pos, vel, { r, power, kind = 'he', shooter = null, body = null, inside = false, fx = true }) {
    for (const B of this.bodies) {
      if (B.dead || B.pos.distanceToSquared(pos) > (B.radius + r) ** 2) continue;
      const n = this.wound(B, pos, r, power);
      if (n || B === body) { d.copy(B.pos).sub(pos).normalize().multiplyScalar(power * r * 4200); if (B.cells.length > 5) B.impulse(d, pos); }
      const s = B.ship; if (s && !s.gone) {
        B.toLocal(pos, lb); if (shooter?.stats && shooter.side !== s.side) shooter.stats.hits++;
        const reach = r * 1.7; for (const m of s.comp.rooms) { if (m.lost) continue; const q = m.def.centre, D = Math.hypot(q[0] - lb.x, q[1] - lb.y, q[2] - lb.z) - Math.cbrt(m.def.volume) * .5; if (D > reach) continue; const k = clamp(1 - Math.max(0, D) / reach) * clamp(power / 420, .08, 1.3); m.shock = Math.min(1, m.shock + k * .55); if (inside && m.p > 40 && s.rand() < k * .75) m.fire = Math.max(m.fire, .18 + k * .35); if (m.crew && k > .25) { const dead = Math.floor(m.crew * k * .35 * s.rand()); m.crew -= dead; s.casualties(dead, 'blast'); } }
        this.emit('hit', { ship: s, pos, power, r, cells: n, inside });
      }
    }
    for (const x of this.craft) if (!x.gone) { const D = x.pos.distanceTo(pos); if (D < r * 2.2 + x.radius) x.hit(power * .5 * (1 - D / (r * 2.2 + x.radius)) + 4); }
    for (const x of this.missiles) if (!x.gone && x.pos.distanceTo(pos) < r * 1.3 && x.age > .5) { x.hp -= power * .35; if (x.hp <= 0) { x.gone = true; this.emit('intercept', { m: x, by: null }); this.blasts.push({ t: .05, pos: x.pos.clone(), vel: x.vel.clone(), r: 3, power: 40, kind: 'missile' }); } }
    for (let i = 0; i < this.asteroids.length; i++) { const x = this.asteroids[i]; if (x.alive && x.pos.distanceTo(pos) < x.r + r) this.hurtRock(i, power * r * .05, pos, vel); }
    if (fx) { this.fx.explosion(pos, vel, r * (kind === 'reactor' ? 1.5 : 1.15), inside ? 'internal' : kind); this.emit('explosion', { pos, r, kind, inside, power }); }
  }

  hurtRock(i, dmg, pos, vel) {
    const x = this.asteroids[i]; if (!x?.alive) return; x.hp -= dmg; this.fx.dust(pos, d.copy(x.vel).addScaledVector(n0.copy(pos).sub(x.pos).normalize(), 6), Math.min(14, 2 + dmg * .12));
    if (x.hp <= 0) { this.fx.dust(x.pos, x.vel, x.r * 1.1); this.env?.breakAsteroid(i); this.emit('rock', { pos: x.pos, r: x.r }); }
    void vel;
  }

  cookOff(ship, k) {
    const q = k.room.def.centre; ship.body.toWorld(a.set(...q), b); const p = b.clone(); if (ship.body.dead) return;
    ship.ammo.heavy *= .4; ship.ammo.missile = Math.floor(ship.ammo.missile * .4); ship.ammo.cannon *= .5;
    this.explode(p, ship.vel, { r: 10 + this.cellsScale(ship) * 5, power: 480, kind: 'torpedo', body: ship.body, inside: false }); this.emit('cook', { ship, pos: p });
  }
  cellsScale(ship) { return clamp(ship.hull.total / 3000, .2, 1.6); }

  reactorBlast(ship) {
    const r = ship.cls.rooms.find((x) => x.type === 'reactor'), p = ship.body.toWorld(a.set(...r.centre), b).clone(), R = 24 + this.cellsScale(ship) * 22;
    ship.countdown = null; this.killShip(ship, 'reactor');
    this.explode(p, ship.vel, { r: R, power: 900, kind: 'reactor', body: ship.body });
    // the pressure wave runs along the keel and opens the hull in several places
    for (let i = 0; i < 5; i++) { const c = ship.cls.cells[Math.floor(this.rand() * ship.cls.cells.length)]; ship.hull.localCentre(c, lc); this.blasts.push({ t: .25 + this.rand() * 2.6, body: ship.body, local: V().set(lc[0] * .6, lc[1] * .6, lc[2]), r: 9 + this.rand() * 9, power: 420, kind: 'internal' }); }
    for (const x of this.ships) if (x !== ship && !x.dead) { const D = x.pos.distanceTo(p) - x.radius; if (D < R * 2.4) x.body.impulse(d.copy(x.pos).sub(p).normalize().multiplyScalar(x.body.mass * 4), x.pos); }
  }

  killShip(ship, why) {
    if (ship.dead) return; ship.dead = true; ship.gone = true; ship.deadAt = this.time; ship.power = 0; ship.countdown = null; ship.launchQ.length = 0; if (ship.wing) ship.wing.queue.length = 0;
    for (let i = 0; i < 4; i++) { const l = ship.body.cells, c = l[Math.floor(this.rand() * l.length)]; if (c === undefined) break; ship.hull.localCentre(c, lc); this.blasts.push({ t: 1 + this.rand() * 14, body: ship.body, local: V().set(...lc), r: 5 + this.rand() * 6, power: 260, kind: 'internal' }); }
    this.emit('death', { ship, why });
  }

  killCraft(x) {
    if (x.gone) return; x.gone = true; x.killed = true; this.fx.explosion(x.pos, x.vel, x.radius * 1.3, 'fighter'); this.fx.shards(x.pos, x.vel, 26, 26, .8, .9); this.emit('craftLost', { craft: x });
  }

  crush(A, B, hits, speed, P, N) {
    const key = A.hull.seed * 1e6 + A.slot * 1000 + B.slot + (B.ship?.id || 0) * 7.13 + (A.ship?.id || 0) * 3.31; if ((this.crushT.get(key) || -1) > this.time) return; this.crushT.set(key, this.time + .11);
    const ka = clamp(2 * B.mass / (A.mass + B.mass), .12, 1.25), kb = clamp(2 * A.mass / (A.mass + B.mass), .12, 1.25), pw = Math.min(900, (speed - 3) * 15), m = hits.length / 5, take = Math.min(m, 9);
    for (let i = 0; i < take; i++) { const o = Math.floor(this.rand() * m) * 5; a.set(hits[o + 2], hits[o + 3], hits[o + 4]); const p = a.clone(); this.wound(A, p, 3.8, pw * ka, .45, 90); this.wound(B, p, 3.8, pw * kb, .45, 90); if (i < 4) { A.velAt(p, b); this.fx.shards(p, b, 7, 9, .7, .5); this.fx.impact(p, N, b, clamp(speed / 14, .6, 3.5), 'kinetic'); } }
    this.emit('crash', { a: A.ship, b: B.ship, speed, pos: P });
  }

  crushRock(A, rock, hits, speed, P, N) {
    const key = A.hull.seed * 1e6 + A.slot * 1000 + (A.ship?.id || 0) * 3.31 + .5; if ((this.crushT.get(key) || -1) > this.time) return; this.crushT.set(key, this.time + .11);
    const m = hits.length / 5, take = Math.min(m, 9), pw = Math.min(900, (speed - 2) * 17);
    for (let i = 0; i < take; i++) { const o = Math.floor(this.rand() * m) * 5, p = V().set(hits[o + 2], hits[o + 3], hits[o + 4]); this.wound(A, p, 3.8, pw, .4, 90); if (i < 3) { this.fx.shards(p, A.vel, 6, 8, .7, .4); this.fx.dust(p, rock.vel, 5); } }
    this.hurtRock(this.asteroids.indexOf(rock), speed * 3, P, A.vel); this.emit('crash', { a: A.ship, b: null, speed, pos: P }); void N;
  }

  /** Pieces that lost contact become bodies of their own. */
  structure(B) {
    B.structDirty = false; const { hull } = B, { cls } = hull, { n } = cls, nxy = n[0] * n[1], ship = B.ship;
    // a hull bends at its weakest frame: a slice with too little material left gives way
    if (B.cells.length > 150) {
      if (!cls.slice) { cls.slice = new Float32Array(n[2]); for (const c of cls.cells) cls.slice[Math.floor(c / nxy)] += cls.cellHard[c]; }
      const s = new Float32Array(n[2]), cnt = new Uint16Array(n[2]); let total = 0;
      for (const c of B.cells) if (hull.owner[c] === B.slot) { const z = Math.floor(c / nxy); s[z] += cls.cellHard[c] * hull.integrity(c); cnt[z]++; total++; }
      let acc = 0; const load = 1 + Math.min(1, B.omega.length() * 1.4);
      for (let z = 0; z < n[2]; z++) { const f = acc / total; acc += cnt[z]; if (!cnt[z] || f < .1 || f > .9) continue; const lever = 4 * f * (1 - f); if (s[z] / cls.slice[z] < .24 * lever * load) { for (const c of B.cells) if (hull.owner[c] === B.slot && Math.floor(c / nxy) === z) this.tearLoose(B, c, null, 60); if (ship) this.emit('snap', { ship, z }); break; } }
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
    let t0 = 0, t1 = L; const M = [B.mid.x, B.mid.y, B.mid.z], H = [B.half.x, B.half.y, B.half.z], P = [la.x, la.y, la.z], D = [ld.x, ld.y, ld.z];
    for (let i = 0; i < 3; i++) { if (Math.abs(D[i]) < 1e-7) { if (Math.abs(P[i] - M[i]) > H[i]) return false; continue; } let u = (M[i] - H[i] - P[i]) / D[i], v = (M[i] + H[i] - P[i]) / D[i]; if (u > v) { const x = u; u = v; v = x; } if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) return false; }
    const w = s.w, step = .45, at = V();
    for (let t = t0; t <= t1; t += step) {
      if (s.inside === B) { s.depth += step; if (w.fuse && s.depth > w.fuse) { B.toWorld(at.set(P[0] + D[0] * t, P[1] + D[1] * t, P[2] + D[2] * t), at); this.detonate(s, at, B, true); return true; } }
      const x = Math.floor((P[0] + D[0] * t - org[0]) / vs[0]), y = Math.floor((P[1] + D[1] * t - org[1]) / vs[1]), z = Math.floor((P[2] + D[2] * t - org[2]) / vs[2]);
      if (x < 0 || y < 0 || z < 0 || x >= vdim[0] || y >= vdim[1] || z >= vdim[2]) continue;
      if (own[(x >> 2) + n[0] * ((y >> 2) + n[1] * (z >> 2))] !== slot) continue;
      const v = x + vdim[0] * (y + vdim[1] * z), h = hard[v]; if (!h || hull.dmg[v * 2] > 185) continue;
      const cost = h * (1 - hull.dmg[v * 2] / 255); B.toWorld(at.set(P[0] + D[0] * t, P[1] + D[1] * t, P[2] + D[2] * t), at);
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
    if (s.inside === B && t1 < L) { s.inside = null; if (s.kind === 'rail') { B.toWorld(at.set(P[0] + D[0] * t1, P[1] + D[1] * t1, P[2] + D[2] * t1), at); B.velAt(at, c3); this.fx.shards(at, c3.addScaledVector(n0.copy(s.vel).normalize(), 60), 14, 22, .6, 1); } }
    return false;
  }

  detonate(s, pos, body, inside) { const w = s.w; if (s.m) s.m.gone = true; this.explode(pos.clone(), body ? body.velAt(pos, V()) : s.vel, { r: w.r, power: w.power, kind: s.missile || 'he', shooter: s.owner, body, inside }); }

  stepShots(dt) {
    const list = this.shots;
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i]; s.age += dt; s.prev.copy(s.pos); s.pos.addScaledVector(s.vel, dt); let done = s.age > s.life;
      if (!done) {
        const len = s.vel.length() * dt;
        for (const B of this.bodies) {
          if (B.dead || (s.age < .25 && B.ship === s.owner && s.inside !== B)) continue;
          // segment against bounding sphere
          a.copy(B.pos).sub(s.prev); const k = clamp(a.dot(s.vel) / (s.vel.lengthSq() * dt), 0, 1); b.copy(s.prev).addScaledVector(s.vel, dt * k);
          const S = B.ship && B.ship !== s.owner && s.inside !== B ? B.ship.shield : null, reach = S ? Math.max(S.radius, B.radius) : B.radius;
          if (b.distanceToSquared(B.pos) > reach * reach) continue;
          if (S) { const hit = S.enter(s.prev, s.pos); if (hit) { const kind = s.type; if (S.absorb(hit, kind)) { if (kind === 'rail') s.pen *= .4; else { s.pos.lerpVectors(s.prev, s.pos, hit.t); done = true; break; } } } }
          if (this.pierce(s, B, s.prev, s.pos)) { done = true; break; }
        }
        if (!done && (s.kind === 'pdc' || s.kind === 'cannon')) {
          const dmg = s.type === 'gun' ? 13 : s.kind === 'pdc' ? 9 : 120, reach = s.kind === 'pdc' ? 3.4 : 11;
          const near = (x, r) => { a.copy(x.pos).sub(s.prev); const k = clamp(a.dot(s.vel) / (s.vel.lengthSq() * dt), 0, 1); return b.copy(s.prev).addScaledVector(s.vel, dt * k).distanceToSquared(x.pos) < r * r; };
          for (const m of this.missiles) if (m.side !== s.side && !m.gone && near(m, reach)) { m.hp -= s.kind === 'cannon' ? 25 : s.type === 'gun' ? 3 : 1; done = true; if (m.hp <= 0) { m.gone = true; m.shot = true; this.fx.explosion(m.pos, m.vel, m.kind === 'torpedo' ? 6 : 3.2, 'missile'); this.fx.shards(m.pos, m.vel, 8, 14, .4, .9); this.emit('intercept', { m, by: s.owner }); } break; }
          if (!done) for (const x of this.craft) if (x.side !== s.side && !x.gone && near(x, x.radius + (s.kind === 'cannon' ? 6 : 0))) { x.lastHit = s.owner; x.hit(dmg, s.vel); this.fx.impact(b, n0.copy(s.vel).normalize().negate(), x.vel, .4, 'pdc'); done = true; break; }
        }
        if (!done) for (let k = 0; k < this.asteroids.length; k++) { const x = this.asteroids[k]; if (!x.alive) continue; a.copy(x.pos).sub(s.prev); const l = a.length(); if (l > x.r + len) continue; const u = clamp(a.dot(s.vel) / (s.vel.lengthSq() * dt), 0, 1); b.copy(s.prev).addScaledVector(s.vel, dt * u); if (b.distanceToSquared(x.pos) < x.r * x.r * .92) { b.sub(x.pos).setLength(x.r).add(x.pos); if (s.w.blast) this.detonate(s, b.clone(), null, false); else this.hurtRock(k, s.w.power * .04, b.clone(), s.vel); done = true; break; } }
      }
      if (done) { list[i] = list[list.length - 1]; list.pop(); s.owner = null; this.free.push(s); }
    }
  }

  stepMissiles(dt) {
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
      m.quat.setFromUnitVectors(a.set(0, 0, -1), m.dir); b.copy(m.pos); m.pos.addScaledVector(m.vel, dt);
      if (m.age > w.life) { m.gone = true; this.emit('strike', { m, ship: null, shield: false }); this.fx.explosion(m.pos, m.vel, 2, 'missile'); continue; }
      const s = m.s || (m.s = { w, pen: w.pen, inside: null, depth: 0, carved: -9, vel: m.vel, owner: m.owner, side: m.side, kind: 'missile', missile: m.kind, type: m.kind, m });
      for (const B of this.bodies) {
        if (B.dead || (m.age < 1.6 && (B.ship === m.owner || B.ship === m.owner.home))) continue; const S = B.ship && B.ship.side !== m.side ? B.ship.shield : null;
        if (B.pos.distanceToSquared(m.pos) > (Math.max(B.radius, S ? S.radius : 0) + 14) ** 2) continue;
        const hit = S && S.enter(b, m.pos);
        if (hit && S.absorb(hit, m.kind)) { m.pos.lerpVectors(b, m.pos, hit.t); m.gone = true; this.emit('strike', { m, ship: B.ship, side: hit.side, shield: true }); this.fx.explosion(m.pos, B.ship.vel, m.kind === 'torpedo' ? 9 : 4, 'missile'); break; }
        if (this.pierce(s, B, b, m.pos)) { m.gone = true; this.emit('strike', { m, ship: B.ship, shield: false }); break; }
      }
      if (!m.gone) for (let k = 0; k < this.asteroids.length; k++) { const x = this.asteroids[k]; if (x.alive && x.pos.distanceToSquared(m.pos) < (x.r + 2) ** 2) { this.detonate(s, m.pos.clone(), null, false); m.gone = true; this.emit('strike', { m, ship: null, shield: false }); break; } }
    }
  }

  // --- main step ----------------------------------------------------------------------------------
  step(dt) {
    this.time += dt;
    for (const c of this.captains) if (!c.ship.player) c.step(dt);
    for (const s of this.ships) s.step(dt);
    for (const x of this.craft) x.step(dt);
    for (let i = this.blasts.length - 1; i >= 0; i--) { const k = this.blasts[i]; if ((k.t -= dt) > 0) continue; this.blasts.splice(i, 1); let p = k.pos, v = k.vel; if (k.body) { if (k.body.dead) continue; p = k.body.toWorld(k.local, V()); v = k.body.velAt(p, V()); } this.explode(p, v, { ...k, body: k.body || null, inside: k.kind === 'internal' }); }
    for (const B of this.bodies) if (!B.dead) B.integrate(dt);
    for (const x of this.asteroids) if (x.alive) { x.pos.addScaledVector(x.vel, dt); const w = x.spin; a.copy(w); const l = a.length() * dt; if (l > 1e-6) { const q = Q.setFromAxisAngle(a.normalize(), l); x.quat.premultiply(q).normalize(); } }
    const L = this.bodies;
    for (let i = 0; i < L.length; i++) { if (L[i].dead) continue; for (let j = i + 1; j < L.length; j++) if (!L[j].dead && !(L[i].hull === L[j].hull && this.time - Math.max(L[i].born, L[j].born) < 2.5)) collide(L[i], L[j], this); for (const x of this.asteroids) if (x.alive) collideRock(L[i], x, this); }
    this.stepShots(dt); this.stepMissiles(dt);
    for (const B of [...L]) { B.structTimer -= dt; if (B.structDirty && B.structTimer <= 0 && !B.dead) { B.structTimer = .14; this.structure(B); } }
    for (let i = L.length - 1; i >= 0; i--) if (L[i].dead && !L[i].ship) L.splice(i, 1);
    for (const x of this.craft) if (!x.gone && x.mode !== 'launch') { for (const B of L) { if (B.dead || B.pos.distanceToSquared(x.pos) > B.radius * B.radius) continue; if (x.mode === 'return' && B.ship === x.home) continue; B.toLocal(x.pos, la); const c = B.hull.cls.cellAt([la.x, la.y, la.z]); if (c >= 0 && B.hull.owner[c] === B.slot && B.hull.cls.inside(la.x, la.y, la.z, .4)) { this.explode(x.pos.clone(), x.vel, { r: 4, power: 110, kind: 'fighter', body: B }); x.hit(1e4); break; } } if (!x.gone) for (const r of this.asteroids) if (r.alive && r.pos.distanceToSquared(x.pos) < (r.r + 2) ** 2) { x.hit(1e4); break; } }
    for (let i = this.craft.length - 1; i >= 0; i--) if (this.craft[i].gone) this.craft.splice(i, 1);
    this.crushT.size > 400 && this.crushT.clear();
  }
}
const Q = new THREE.Quaternion();
