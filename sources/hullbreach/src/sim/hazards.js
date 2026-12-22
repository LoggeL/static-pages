import * as THREE from 'three';
import { clamp, rng, smooth } from '../math.js';
import { airDepth, boulder, inFlare, inGas, inGust, inStreak, onLane } from '../render/env/hazards.js';
import { collideRock } from './body.js';

/**
 * The surroundings act on the battle. Numbers and geometry come from src/render/env/hazards.js, so that picture and simulation agree; this file holds what they do.
 *
 *   world.hazards = new Hazards(world, env.hazards, { strength })     strength 2/3 on "easy"
 *   list                       one object per force: { type, data, phase, t, n, ... }
 *   pull(p, out, what)         acceleration at a point in m/s²; what: SHIP (craft and missiles too), LOOSE (wrecks), SHELL, ROCK
 *   lockRange(from, target)    0..1, how much of its range the search of a missile or a gun has left; both need pos
 *   avoid(ship, out)           urgency 0..1 and in out the direction to steer: away from danger or into shelter
 *   guide(captain)             the same applied to captain.dir, throttle and boost; call it after every think()
 *   side(ship)                 shield side that is about to suffer, or -1
 *   target(ship)               true when the next bolt would strike this ship: lower the shields
 *   thrust(ship)               acceleration the engines still give
 *   zone(p)                    { type, k } of the strongest force at a point, type null when there is none
 *   report(ship)               what the bridge has to say about it, for the HUD; see REPORT in src/ui/hazards.js
 * Events: hazard { type, phase, t, n, rock }, lightning { ship, from, to, side }, pelt { ship, side, k }, boulder { i, pos, r, ship }, derelict { pos, r, ship }, swallowed { ship, craft, body, rock, pos, how }
 */
export const SHIP = 0, LOOSE = 1, SHELL = 2, ROCK = 3;
const V = () => new THREE.Vector3(), SLOW = .25;
const a = V(), b = V(), c = V(), d = V(), e = V(), P = V(), away = V(), UP = new THREE.Vector3(0, 1, 0), lane = { s: 0, d: 0 };

class Force {
  constructor(H, data) { this.H = H; this.world = H.world; this.data = data; this.type = data.type; this.phase = 'off'; this.n = -1; this.t = data.every ? data.first - (data.warn || 0) : 0; this.R = { type: this.type, state: '', rank: 0, t: 0, k: 0, side: -1, dist: 0 }; }
  /** Runs first, every, warn and lasts. */
  clock(dt) {
    if (!this.data.every) return; const h = this.data; if (this.phase === 'on') this.age += dt; if ((this.t -= dt) > 0) return;
    if (this.phase === 'off') { this.n++; this.phase = h.warn ? 'warn' : 'on'; this.t += h.warn || h.lasts || 1; } else if (this.phase === 'warn') { this.phase = 'on'; this.t += h.lasts; } else { this.phase = 'off'; this.t += h.every - (h.lasts || 1) - (h.warn || 0); }
    if (this.phase === 'on') this.age = 0; if (this.begin(this.phase) === false) return; this.world.emit('hazard', { type: this.type, phase: this.phase, t: this.t, n: this.n, rock: this.rock });
  }
  begin() {}
  step() {}
  slow() {}
  pull() {}
  lock() { return 1; }
  at() { return 0; }
  avoid() { return 0; }
  side() { return -1; }
  report() { return null; }
  say(state, rank, t = 0, k = 0, side = -1, dist = 0) { const { R } = this; R.state = state; R.rank = rank; R.t = t; R.k = k; R.side = side; R.dist = dist; return R; }
}

/** Upper atmosphere: brakes, heats the underside, burns what falls. */
class Air extends Force {
  constructor(H, h) { super(H, h); this.pulls = true; this.up = V().copy(h.up); this.down = this.up.clone().negate(); }
  at(p) { return airDepth(this.data, p); }
  pull(p, out, what) { const k = this.at(p); out.addScaledVector(this.up, -(this.data.pull * k + (what === LOOSE ? .25 : 0))); }
  step(dt) { if ((this.beat = (this.beat || 0) + 1) & 1) return; const { bodies, craft } = this.world; for (let i = 0; i < bodies.length; i++) if (!bodies[i].dead) this.brake(bodies[i], dt * 2, .0011); for (let i = 0; i < craft.length; i++) this.brake(craft[i], dt * 2, .0016); }
  brake(x, dt, c) { const k = this.at(x.pos); if (k > 0) x.vel.multiplyScalar(1 / (1 + c * k * x.vel.length() * dt)); }
  slow(dt) {
    const { H, world, down } = this, { bodies, craft, missiles } = world;
    for (let i = 0; i < bodies.length; i++) {
      const B = bodies[i]; if (B.dead) continue; const k = this.at(B.pos); if (k <= 0) continue; const s = B.ship;
      if (s && !s.dead && !s.fixed) {
        let open = false; for (let j = 0; j < 4; j++) if (!s.shield.wear(j, .13 * k * dt * H.strength)) open = true;
        H.scorch(B, down, 6, 0, .5 + k * .5, dt * 3); if (open) H.scorch(B, down, 3.4, 60 + 130 * k, 1, dt * 5 * k); if (k >= 1 && B.pos.dot(this.up) < this.data.deep - 400) H.swallow(B, 'air');
      } else if (!s?.fixed || s.dead) {
        if (k >= 1 && B.pos.dot(this.up) < this.data.deep) { H.swallow(B, 'air'); continue; }
        if (k > .12) { world.fx.shards(B.pos, B.vel, 2, B.radius * .6, .7, 1); H.scorch(B, down, 6, 0, 1, dt * 4); H.tear(B, down, Math.min(9, dt * k * (12 + B.cells.length / 18)), 60); }
      }
    }
    for (let i = 0; i < craft.length; i++) { const x = craft[i], k = this.at(x.pos); if (k > .08 && !x.gone) x.hit(26 * k * dt * H.strength); }
    for (let i = 0; i < missiles.length; i++) { const m = missiles[i], k = this.at(m.pos); if (k > .05 && !m.gone && (m.hp -= 50 * k * dt) <= 0) { m.gone = true; world.fx.explosion(m.pos, m.vel, 3, 'missile'); world.emit('intercept', { m, by: null }); } }
  }
  avoid(s, out) { const h = s.pos.dot(this.up), v = s.vel.dot(this.up), low = h + Math.min(0, v) * 10 - this.data.top - s.radius; if (low > 320) return 0; const f = s.forward(a); out.copy(f).addScaledVector(this.up, -f.dot(this.up)).normalize().addScaledVector(this.up, .5 + clamp(-low / 700) * 1.6).normalize(); return clamp((320 - low) / 500, 0, 1); }
  report(s) { const k = this.at(s.pos), v = s.vel.dot(this.up), left = s.pos.dot(this.up) - this.data.top; if (k > 0) return this.say(this.data.pull * k > this.H.thrust(s) * 1.4 ? 'sink' : 'in', 3 + k, 0, k); return left < 450 && v < 4 ? this.say('near', 1, 0, 0, -1, left) : null; }
}

/** Dust in the ring plane and streams of boulders across the field. */
class Stream extends Force {
  constructor(H, h) { super(H, h); this.broken = new Uint8Array(h.count); this.ball = { pos: V(), vel: V(), r: 1, alive: true, quat: new THREE.Quaternion() }; this.away = V(); }
  get lane() { return this.data.lanes[this.n % this.data.lanes.length]; }
  begin(phase) { if (phase === 'on') this.broken.fill(0); }
  at(p) { const { layer } = this.data, k = 1 - Math.abs(p.y - layer.y) / layer.half; return k > 0 ? Math.min(1, k * 2.5) : 0; }
  dust(s) { const k = this.at(s.pos), v = k ? s.vel.length() : 0; return v > this.data.layer.fast ? k * clamp((v - this.data.layer.fast) / 45) : 0; }
  slow(dt) {
    this.beat = !this.beat; for (const s of this.world.ships) {
      if (s.dead || s.fixed) continue; const k = this.dust(s); if (k <= 0) continue; const i = s.shield.towards(s.vel); if (!s.shield.wear(i, .085 * k * dt * this.H.strength)) this.H.scorch(s.body, c.copy(s.vel).normalize(), 2.6, 95, .4, dt * 2.2 * k); if (this.beat) this.world.emit('pelt', { ship: s, side: i, k });
    }
  }
  step() {
    if (this.phase !== 'on') return; const { data: h, world, ball, broken } = this, G = world.grid, l = this.lane, { next, item, kind, ref, index } = G; this.beat2 = !this.beat2; ball.vel.copy(l.dir).multiplyScalar(h.speed);
    for (let i = this.beat2 ? 1 : 0; i < h.count; i += 2) {
      if (broken[i]) continue; ball.r = boulder(h, this.n, i, this.age, ball.pos); const p = ball.pos, r = ball.r;
      for (let q = G.at(p.x, p.y, p.z); q >= 0; q = next[q]) {
        const o = item[q], x = ref[o], K = kind[o]; if (x.dead || x.gone || x.alive === false) continue; const D = x.pos.distanceToSquared(p); let hit = null;
        if (K === 0) { if (D < (x.radius + r) ** 2 && collideRock(x, ball, world)) hit = x; ball.vel.copy(l.dir).multiplyScalar(h.speed); }
        else if (K === 3) { if (D < (x.r + r) ** 2) { hit = x; world.hurtRock(index[o], r * r * .5, a.copy(p), ball.vel, 2600 * r ** 3 * h.speed, l.dir); } } else if (D < (r + 4) ** 2) { if (K === 2) x.hit(1e4); else { x.gone = true; world.emit('strike', { m: x, ship: null, shield: false }); } }
        if (!hit) continue; broken[i] = 1; world.fx.dust(p, ball.vel, r); world.emit('boulder', { i, pos: p.clone(), r, ship: hit.ship || null }); break;
      }
    }
  }
  /** Seconds until the boulders reach a ship (0 while they pass), or -1 when they miss it or are through. */
  due(s) { const h = this.data; if (this.phase === 'off') return -1; onLane(this.lane, s.pos, lane); if (lane.d > h.r + s.radius * .7 + 50) return -1; const age = this.phase === 'on' ? this.age : -this.t, head = h.speed * age - h.reach - lane.s; return head > h.length + s.radius ? -1 : Math.max(0, -head / h.speed); }
  avoid(s, out) { const t = this.due(s); if (t < 0) return 0; const l = this.lane; out.copy(s.pos).sub(l.pos).addScaledVector(a.copy(l.dir), -lane.s); if (out.lengthSq() < 1600) out.copy(UP).addScaledVector(a, -a.y); out.normalize(); return t > 25 ? .35 : .75; }
  side(s) { return this.due(s) >= 0 ? s.shield.towards(a.copy(this.lane.dir).negate()) : -1; }
  report(s) {
    const t = this.due(s), k = this.dust(s); if (t >= 0) return this.say(t > 0 ? 'stream' : 'inside', 5, t, 1, this.side(s)); if (k > 0) return this.say('dust', 3, 0, k, s.shield.towards(s.vel)); if (this.phase === 'warn') return this.say('miss', 1, this.t);
    return this.at(s.pos) > 0 && s.vel.length() > this.data.layer.fast * .85 ? this.say('limit', 1, 0, 0, -1, this.data.layer.fast) : null;
  }
}

/** Charged gas: bolts seek the strongest shield nearby, missiles see little, explosions light pockets. */
class Storm extends Force {
  constructor(H, h) { super(H, h); this.quiet = 0; this.from = V(); this.to = V(); }
  at(p) { return inGas(this.data, p); }
  lock(p) { return 1 - .65 * this.at(p); }
  /** What a bolt looks for. */
  charge(s) { const { q, down, pips, cap } = s.shield; if (!cap) return .05; let k = 0; for (let i = 0; i < 4; i++) if (down[i] <= 0) k += q[i]; return k * .25 * (.3 + .35 * pips.shield); }
  begin(phase) { if (phase === 'on') this.bolt(); return false; }
  /** The ship that would be struck now; this.cloud is where the bolt comes from. */
  victim() {
    let best = null, bs = .04; const { clouds, reach } = this.data; for (const s of this.world.ships) if (!s.dead) { const q = this.charge(s); for (const k of clouds) { const D = Math.max(0, a.copy(s.pos).sub(k.pos).length() - k.r - s.radius * .5); if (D > reach) continue; const v = q * (1 - .4 * D / reach); if (v > bs) { bs = v; best = s; this.cloud = k; } } } return best;
  }
  bolt() {
    const s = this.victim(), { world, H, from, to } = this; if (!s) return; const k = this.cloud; c.copy(s.pos).sub(k.pos); const D = c.length() || 1; c.multiplyScalar(1 / D); if (D > k.r) from.copy(k.pos).addScaledVector(c, k.r); else from.copy(s.pos).addScaledVector(d.set(H.rand() - .5, .6, H.rand() - .5).normalize(), 380);
    // whatever stands closer to the cloud takes it instead
    d.copy(s.pos).sub(from); const L = d.length() || 1; d.multiplyScalar(1 / L); const K = world.asteroids; for (let i = 0; i < K.length; i++) { const x = K[i]; if (!x.alive || x.r < 22) continue; const t = e.copy(x.pos).sub(from).dot(d); if (t < 0 || t > L || e.lengthSq() - t * t > (x.r + 40) ** 2) continue; world.emit('lightning', { ship: null, from: from.clone(), to: x.pos.clone().addScaledVector(d, -x.r), side: -1 }); world.hurtRock(i, 260, x.pos, x.vel); return; }
    const S = s.shield, i = S.towards(a.copy(d).negate()), up = S.up(i); to.copy(s.pos).addScaledVector(d, -s.radius * (up ? .55 : .3)); world.emit('lightning', { ship: s, from: from.clone(), to: to.clone(), side: i });
    if (up) { S.wear(i, 9); S.down[i] = 4 + 3 * H.strength; } else H.scorch(s.body, a.copy(d).negate(), 5, 190, 1, 1);
    const l = s.comp.rooms; for (let n = 0; n < 3; n++) { const r = l[Math.floor(H.rand() * l.length)]; if (!r.lost) r.shock = Math.min(1, r.shock + (up ? .12 : .4) * H.strength); }
  }
  blast(p, r) { const w = this.world; if (r < 8 || w.time < this.quiet || this.at(p) < .25 || this.H.rand() > .55) return; this.quiet = w.time + 1.4; const R = this.H.rand; w.blasts.push({ t: .15 + R() * .3, pos: p.clone().add(a.set(R() - .5, R() - .5, R() - .5).multiplyScalar(150)), vel: V(), r: 14, power: 130 * this.H.strength, kind: 'torpedo' }); }
  target(s) { return s === this.next; }
  slow() { this.next = this.phase === 'off' && this.t < 9 ? this.victim() : null; }
  report(s) { const k = this.at(s.pos); if (s === this.next) return this.say('bolt', 4, this.t, k); return k > .15 ? this.say('gas', 1, 0, this.lock(s.pos)) : null; }
}

/** Hulks of the map still hold ammunition and reactors. */
class Derelict extends Force {
  constructor(H, h) {
    super(H, h); this.loads = []; for (const s of H.hulks) { this.settle(s, 1e9); const l = [...(s.has.magazine || []), ...(s.has.reactor || [])].filter((r) => !r.lost && r.hp > .55).slice(0, 3); for (const room of l) this.loads.push({ s, room, hp: room.hp, t: -1 }); }
  }
  /** Hulks are not stepped with the ships, so their rooms are looked at here. */
  settle(s, n) { const { comp } = s; while (n-- > 0 && comp.queueAt < comp.queue.length) comp.probe(comp.queue[comp.queueAt++]); if (comp.queueAt >= comp.queue.length) comp.queue.length = comp.queueAt = 0; }
  live(s) { for (const x of this.loads) if (x.s === s && x.t !== -2) return true; return false; }
  slow(dt) {
    const { world, H } = this; for (const s of H.hulks) if (s.comp.queue.length) this.settle(s, 2);
    for (const x of this.loads) {
      if (x.t === -2) continue; if (x.t === -1) { if (x.room.lost || x.room.hp < x.hp - .13) x.t = .4 + H.rand() * 1.3; continue; } if ((x.t -= dt) > 0) continue; x.t = -2; if (x.s.body.dead) continue;
      const R = this.data.r * x.s.cls.length, B = world.bodyOf(x.s, x.room.def), p = B.toWorld(a.set(...x.room.def.centre), V()); world.emit('derelict', { pos: p, r: R, ship: x.s }); world.explode(p, B.vel.clone(), { r: 24, power: 520, kind: 'reactor', body: B }); world.shock(p, R, 520 * H.strength, x.s);
      for (const o of this.loads) if (o !== x && o.t === -1) { const D = o.s.pos.distanceTo(p); if (o.s === x.s ? H.rand() < .6 : D < R) o.t = .6 + H.rand() * 1.6; }
    }
  }
  near(s) { let best = 1e9; this.at0 = null; for (const x of this.loads) if (x.t !== -2 && !x.s.body.dead) { const D = x.s.pos.distanceTo(s.pos) - this.data.r * x.s.cls.length - s.radius * .6; if (D < best) { best = D; this.at0 = x; } } return best; }
  avoid(s, out) { const D = this.near(s); if (D > 60) return 0; out.copy(s.pos).sub(this.at0.s.pos).normalize(); return this.at0.t >= 0 ? .8 : .3; }
  report(s) { const D = this.near(s); return D < 0 ? this.say(this.at0.t >= 0 ? 'chain' : 'hulk', this.at0.t >= 0 ? 5 : 2, 0, 0, -1, this.at0.s.pos.distanceTo(s.pos)) : null; }
}

/** Glowing chunks of a broken planet: hot to pass, and now and then one bursts. */
class Lava extends Force {
  hot(x) { return x.alive && (x.look?.[2] || 0) >= this.data.hot; }
  begin(phase) {
    const { world, data: h, H } = this, K = world.asteroids;
    if (phase === 'warn') { this.rock = null; let n = 0; for (const x of K) if (this.hot(x) && x.r < 130) { let near = 1e9; for (const s of world.ships) if (!s.dead) near = Math.min(near, x.pos.distanceTo(s.pos)); if (near < 1800 && H.rand() * ++n < 1) this.rock = x; } }
    const x = this.rock; if (!x?.alive) { this.rock = null; return false; } if (phase !== 'on') return true;
    const i = K.indexOf(x), R = x.r * h.burst[0] + h.burst[1], p = x.pos.clone(); world.explode(p, x.vel, { r: Math.min(30, x.r * .5), power: 260, kind: 'torpedo' }); world.shock(p, R, 420 * H.strength);
    if (x.alive) world.hurtRock(i, 1e6, p, x.vel); return true;
  }
  heat(x, p) { const h = this.data, D = x.pos.distanceTo(p), R = x.r * h.near[0] + h.near[1]; return D < R ? clamp((R - D) / (R - x.r) * 1.6) : 0; }
  slow(dt) {
    const { world, H } = this, K = world.asteroids; for (const s of world.ships) {
      if (s.dead) continue; s.scorched = 0; for (let i = 0; i < K.length; i++) { const x = K[i]; if (!x.alive || !this.hot(x)) continue; const k = this.heat(x, s.pos); if (k <= 0) continue; s.scorched = Math.max(s.scorched, k); a.copy(x.pos).sub(s.pos).normalize(); if (!s.shield.wear(s.shield.towards(a), .07 * k * dt * H.strength)) H.scorch(s.body, a, 3, 90, 1, dt * 1.4 * k); }
    }
  }
  avoid(s, out) {
    const x = this.rock; if (x?.alive && this.phase === 'warn' && x.pos.distanceTo(s.pos) < x.r * this.data.burst[0] + this.data.burst[1] + s.radius + 60) { out.copy(s.pos).sub(x.pos).normalize(); return .8; }
    if (!s.scorched) return 0; out.set(0, 0, 0); for (const y of this.world.asteroids) if (this.hot(y)) { const k = this.heat(y, s.pos); if (k > 0) out.addScaledVector(a.copy(s.pos).sub(y.pos).normalize(), k); } if (out.lengthSq() < 1e-6) return 0; out.normalize(); return .25 + .35 * s.scorched;
  }
  report(s) {
    const x = this.rock; if (x?.alive && this.phase === 'warn') { const D = x.pos.distanceTo(s.pos) - s.radius * .6, R = x.r * this.data.burst[0] + this.data.burst[1]; if (D < R + 250) return this.say(D < R ? 'burst' : 'burstNear', D < R ? 5 : 2, this.t, 0, s.shield.facing(x.pos), D); } return s.scorched > 0 ? this.say('hot', 3, 0, s.scorched) : null;
  }
}

/** Black hole: everything falls. */
class Hole extends Force {
  constructor(H, h) { super(H, h); this.pulls = this.bends = true; this.pos = V().copy(h.pos); this.axis = V().copy(h.disc.axis); this.home = h.mu / this.pos.lengthSq(); }
  at(p) { return clamp(this.data.mu / this.pos.distanceToSquared(p) / 6); }
  /** The rocks of the map have been on their way round for ages: they only feel what exceeds the weight in the middle of the field. */
  pull(p, out, what) {   // plain numbers: called for every shell, vectors would leave garbage
    const o = this.pos, x = o.x - p.x, y = o.y - p.y, z = o.z - p.z, l2 = x * x + y * y + z * z || 1, g = this.data.mu / l2, k = (what === ROCK ? Math.max(0, g - this.home) : Math.min(g, 400)) / Math.sqrt(l2);
    out.x += x * k; out.y += y * k; out.z += z * k;
  }
  /** Heat of the disc, 0..1. */
  disc(p) { const { disc: k } = this.data; a.copy(p).sub(this.pos); const l = a.length(); return l > k.inner && l < k.outer && Math.abs(a.dot(this.axis)) < k.half * l ? 1 - .6 * (l - k.inner) / (k.outer - k.inner) : 0; }
  slow(dt) {
    const { world, H, data: h } = this, { bodies, craft, missiles, asteroids: K } = world, in2 = h.horizon ** 2;
    for (let i = 0; i < bodies.length; i++) {
      const B = bodies[i]; if (B.dead) continue; const D2 = B.pos.distanceToSquared(this.pos); if (D2 < in2) { H.swallow(B, 'hole'); continue; } if (D2 > h.disc.outer ** 2) continue; const D = Math.sqrt(D2), s = B.ship, k = this.disc(B.pos); b.copy(this.pos).sub(B.pos).multiplyScalar(1 / D);
      if (k > 0) { if (!s || s.dead || !s.shield.wear(s.shield.towards(b), .09 * k * dt * H.strength)) H.scorch(B, b, 3.4, 110 * k, 1, dt * 2 * k); }
      if (D < h.tide) { const t = (h.tide - D) / (h.tide - h.horizon); H.tear(B, H.rand() < .5 ? b : b.negate(), Math.min(12, dt * t * t * (6 + B.cells.length / 30)), 20); }
    }
    for (let i = 0; i < craft.length; i++) if (!craft[i].gone && craft[i].pos.distanceToSquared(this.pos) < in2) { const x = craft[i]; x.gone = x.killed = true; world.emit('swallowed', { craft: x, pos: x.pos, how: 'hole' }); }
    for (let i = 0; i < missiles.length; i++) if (!missiles[i].gone && missiles[i].pos.distanceToSquared(this.pos) < in2) { missiles[i].gone = true; world.emit('strike', { m: missiles[i], ship: null, shield: false }); }
    for (let i = 0; i < K.length; i++) if (K[i].alive && K[i].pos.distanceToSquared(this.pos) < in2) { K[i].alive = false; world.emit('swallowed', { rock: K[i], pos: K[i].pos, how: 'hole' }); }
  }
  /** Can a ship still get away on its own? Falls along the line to the hole with the bow turning outwards first. */
  escapes(s, late = 0) {
    const { mu, horizon } = this.data; a.copy(s.pos).sub(this.pos); let l = a.length(); a.multiplyScalar(1 / l); let v = s.vel.dot(a), wait = Math.acos(clamp(s.forward(c).dot(a), -1, 1)) / (s.turn * .8 || .01) + late; const A = this.H.thrust(s) * 1.45;
    for (let t = 0; t < 120; t += .5) { const g = mu / (l * l), acc = (t < wait ? 0 : A) - g; v += acc * .5; l += v * .5; if (l < horizon * 1.05) return false; if (v > 0 && acc > 0) return true; } return true;
  }
  avoid(s, out) { const D = out.copy(s.pos).sub(this.pos).length(), g = this.data.mu / (D * D), k = smooth(.26, .55, g / (this.H.thrust(s) || .01)); if (k <= 0) return 0; out.multiplyScalar(1 / D); return k; }
  report(s) { const D = s.pos.distanceTo(this.pos), k = this.data.mu / (D * D) / (this.H.thrust(s) * 1.45 || .01); if (k < .12) return null; const back = this.escapes(s); return this.say(!back ? 'lost' : !this.escapes(s, 7) ? 'late' : this.disc(s.pos) > 0 ? 'disc' : 'pull', !back ? 6 : k > .3 ? 4 : 1, 0, k, -1, D); }
}

/** Tail of a comet: hail from ahead, gusts and geysers that push, dense streaks that hide. */
class Jets extends Force {
  constructor(H, h) { super(H, h); this.pulls = true; this.wind = V().copy(h.wind); this.head = this.wind.clone().negate(); }
  get lane() { return this.data.lanes[this.n % this.data.lanes.length]; }
  gust(p) { return this.phase === 'on' ? inGust(this.data, this.n, this.age, p) : 0; }
  at(p) { return Math.max(this.gust(p), inStreak(this.data, p) * .5); }
  pull(p, out, what) { if (what >= SHELL) return; const k = this.gust(p); if (k > 0) out.addScaledVector(a.copy(this.lane.dir), this.data.push * k); if (what === LOOSE) out.addScaledVector(this.wind, .15); }
  lock(p) { return 1 - .75 * inStreak(this.data, p); }
  slow(dt) {
    this.beat = ((this.beat || 0) + 1) % 4; for (const s of this.world.ships) {
      if (s.dead) continue; const k = this.gust(s.pos), i = s.shield.towards(k > .2 ? a.copy(this.lane.dir).negate() : this.head); if (!s.shield.wear(i, (.0045 + .05 * k) * dt * this.H.strength) && k > .1) this.H.scorch(s.body, a.copy(this.lane.dir).negate(), 2.8, 90, 0, dt * 2 * k);
      if (k > .1 || !this.beat) this.world.emit('pelt', { ship: s, side: i, k: Math.max(k, .08) });
    }
  }
  /** Seconds until the head of a gust arrives, 0 inside, -1 when it misses. */
  due(s) { const h = this.data; if (this.phase === 'off') return -1; onLane(this.lane, s.pos, lane); if (lane.d > h.r) return -1; const age = this.phase === 'on' ? this.age : -this.t, back = h.speed * age - h.reach - lane.s; return back > h.length ? -1 : Math.max(0, -back / h.speed); }
  side(s) { return this.due(s) >= 0 ? s.shield.towards(a.copy(this.lane.dir).negate()) : s.shield.towards(this.head); }
  report(s) { const t = this.due(s), g = this.phase !== 'off' && this.lane.geyser; if (t >= 0) return this.say(t > 0 ? (g ? 'geyser' : 'gust') : 'blown', 4, t, 1, this.side(s)); const k = inStreak(this.data, s.pos); return k > .2 ? this.say('hidden', 2, 0, k) : null; }
}

/** Flares of two stars: drain the side that faces them, then heat the hull. Shadow protects. */
class Flare extends Force {
  constructor(H, h) { super(H, h); this.dir = V(); this.blind = 0; }
  begin(phase) { if (phase !== 'off') this.dir.copy(this.data.from[this.n % this.data.from.length].dir); if (phase === 'warn') for (const s of this.world.ships) s.shelter = undefined; }
  at(p) { return this.phase === 'on' ? inFlare(this.data, this.n, this.age, p) : 0; }
  lock(p) { return 1 - .85 * Math.min(1, this.at(p) * 1.6); }
  /** How much of a ball of radius r is in the light of the flaring star, 0..1. */
  light(p, r, self = null) {
    let k = 1; const { asteroids: K, bodies: L } = this.world, D = this.dir; for (let i = 0; i < K.length && k > 0; i++) if (K[i].alive) k = Math.min(k, this.behind(K[i].pos, K[i].r, p, r, D)); for (let i = 0; i < L.length && k > 0; i++) if (!L[i].dead && L[i] !== self && L[i].radius > r * .8) k = Math.min(k, this.behind(L[i].pos, L[i].radius * .55, p, r, D)); return k;
  }
  behind(o, R, p, r, D) { const x = o.x - p.x, y = o.y - p.y, z = o.z - p.z, t = x * D.x + y * D.y + z * D.z; if (t <= 0) return 1; const m = Math.sqrt(Math.max(0, x * x + y * y + z * z - t * t)); return clamp((m - R + r * .5) / r); }
  slow(dt) {
    if (this.phase !== 'on') return; const { world, H } = this, gain = (this.data.from[this.n % this.data.from.length].hot ? 1.15 : .85) * H.strength;
    for (const s of world.ships) { if (s.dead) continue; const f = this.at(s.pos); s.lit = f > 0 ? this.light(s.pos, s.radius * .6, s.body) : 1; const k = f * s.lit; if (k < .02) continue; if (!s.shield.wear(s.shield.towards(this.dir), .42 * k * dt * gain)) H.scorch(s.body, this.dir, 3.6, 135, 1, dt * 5 * k * gain); }
    for (const x of world.craft) { if (x.gone) continue; const f = this.at(x.pos); if (f > .02 && x.mode !== 'launch') x.hit(20 * f * dt * gain * this.light(x.pos, 10)); }
  }
  /** Seconds until the front reaches a point. */
  due(p) { if (this.phase === 'off') return -1; const h = this.data, back = h.speed * (this.phase === 'on' ? this.age : -this.t) - h.reach + this.dir.dot(p); return back > h.speed * h.burn ? -1 : Math.max(0, -back / h.speed); }
  side(s) { return this.due(s.pos) >= 0 ? s.shield.towards(this.dir) : -1; }
  avoid(s, out) {
    const t = this.due(s.pos); if (t < 0) return 0;
    if (s.shelter === undefined) { s.shelter = null; let bd = this.H.reach(s, t + 1); for (const x of this.world.asteroids) if (x.alive && x.r > s.radius * .75) { const D = b.copy(x.pos).addScaledVector(this.dir, -(x.r + s.radius + 70)).distanceTo(s.pos); if (D < bd) { bd = D; s.shelter = x; } } }
    const x = s.shelter; if (!x?.alive) return 0; out.copy(x.pos).addScaledVector(this.dir, -(x.r + s.radius + 70)).sub(s.pos); const D = out.length(); out.multiplyScalar(1 / (D || 1)); return D > 60 ? .85 : .2;
  }
  report(s) {
    if (this.phase === 'off') return null; const t = this.due(s.pos), i = s.shield.towards(this.dir); if (t < 0) return null; if (t > 0) return this.say(this.light(s.pos, s.radius * .6, s.body) < .25 ? 'safe' : 'warn', 5, t, 1, i); return (s.lit ?? 1) < .25 ? this.say('shade', 3, 0, 0, i) : this.say('burn', 5, 0, this.at(s.pos), i);
  }
}

const FORCES = { air: Air, stream: Stream, storm: Storm, derelict: Derelict, lava: Lava, hole: Hole, jets: Jets, flare: Flare };
const NONE = { type: null, k: 0 };

export class Hazards {
  constructor(world, list = [], { strength = 1, hulks = world.hulks || [] } = {}) {
    this.world = world; this.strength = strength; this.hulks = hulks; this.rand = rng(1 + Math.floor(world.rand() * 1e9)); this.list = list.filter((h) => FORCES[h.type]).map((h) => new FORCES[h.type](this, h)); this.pulls = this.list.filter((f) => f.pulls); this.bends = this.pulls.filter((f) => f.bends);
    this.beat = 0; this.t = SLOW; world.hazards = this; world.systems.push(this);
  }

  step(dt) {
    const { list } = this; this.beat = (this.beat + 1) & 3; if (this.pulls.length) this.move(dt); for (let i = 0; i < list.length; i++) { list[i].clock(dt); list[i].step(dt); }
    if ((this.t -= dt) <= 0) { this.t += SLOW; for (let i = 0; i < list.length; i++) list[i].slow(SLOW); }
  }

  /** Gravity and wind. Rocks and shells take turns, four steps at once. */
  move(dt) {
    const { bodies, craft, missiles, asteroids: K, shots } = this.world, { beat } = this;
    for (let i = 0; i < bodies.length; i++) { const B = bodies[i], s = B.ship; if (B.dead) continue; const live = s && !s.dead; if (live && s.fixed) continue; this.pull(B.pos, P, live ? SHIP : LOOSE); B.vel.addScaledVector(P, dt); }
    for (let i = 0; i < craft.length; i++) { this.pull(craft[i].pos, P, SHIP); craft[i].vel.addScaledVector(P, dt); } for (let i = 0; i < missiles.length; i++) { this.pull(missiles[i].pos, P, SHIP); missiles[i].vel.addScaledVector(P, dt); }
    if (!this.bends.length) return; if (beat === 1) for (let i = 0; i < K.length; i++) if (K[i].alive) { this.pull(K[i].pos, P, ROCK); K[i].vel.addScaledVector(P, dt * 4); } if (beat === 3) for (let i = 0; i < shots.length; i++) { this.pull(shots[i].pos, P, SHELL); shots[i].vel.addScaledVector(P, dt * 4); }
  }

  pull(p, out, what = SHIP) { out.x = out.y = out.z = 0; const l = what >= SHELL ? this.bends : this.pulls; for (let i = 0; i < l.length; i++) l[i].pull(p, out, what); return out; }
  lockRange(from, target) { let k = 1; for (const f of this.list) k = Math.min(k, f.lock(from.pos), target?.pos ? f.lock(target.pos) : 1); return k; }
  zone(p) { NONE.type = null; NONE.k = 0; for (const f of this.list) { const k = f.at(p); if (k > NONE.k) { NONE.k = k; NONE.type = f.type; } } return NONE; }
  avoid(ship, out) { let k = 0; if (ship.fixed || ship.dead) return 0; for (const f of this.list) { const u = f.avoid(ship, e); if (u > k) { k = u; out.copy(e); } } return k; }
  side(ship) { for (const f of this.list) { const i = f.side(ship); if (i >= 0) return i; } return -1; }
  target(ship) { for (const f of this.list) if (f.target?.(ship)) return true; return false; }
  report(ship) { let best = null; for (const f of this.list) { const r = f.report(ship); if (r && (!best || r.rank > best.rank)) best = r; } return best; }
  blast(p, r) { for (let i = 0; i < this.list.length; i++) this.list[i].blast?.(p, r); }

  /** Let a captain act on it. Returns the urgency. */
  guide(captain) {
    const k = this.avoid(captain.ship, d); if (k < .05) return 0; captain.dir.multiplyScalar(1 - k).addScaledVector(d, k * 1.3).normalize(); const ahead = captain.ship.forward(a).dot(d); captain.throttle = Math.max(captain.throttle * (1 - k), k * clamp(ahead * 1.5 + .3, .1, 1)); captain.boost = k > .6 ? ahead > .3 : captain.boost && k < .3; captain.still = false; return k;
  }

  thrust(s) { return s.fixed || s.dead ? 0 : s.accel * s.engineLeft * (.15 + .85 * s.fn.engine) * (.2 + .8 * s.power) * s.shield.gain('engine') * clamp(s.cls.totalMass / s.body.mass, 1, 1.8); }
  /** Metres a ship can cover in t seconds, with time to turn. */
  reach(s, t) { const A = this.thrust(s), v = s.vmax * 1.3, on = Math.max(0, t - 1.2 / (s.turn || 1)); return Math.min(v * on, .5 * A * on * on + s.vel.length() * t * .4); }

  /** Heat (and with power damage) somewhere on the side of a hull that faces `dir`. chance: how likely in this call. */
  scorch(B, dir, r, power, heat, chance) {
    if (chance < 1 && this.rand() > chance) return; const l = B.surface, { px, py, pz } = B.hull.cls; if (!l.length) return; B.dirLocal(a.copy(dir), a); const x = a.x, y = a.y, z = a.z; let best = -1, bs = -1e9;
    for (let i = 0; i < 9; i++) { const k = l[Math.floor(this.rand() * l.length)], v = (px[k] - B.com.x) * x + (py[k] - B.com.y) * y + (pz[k] - B.com.z) * z + this.rand() * 14; if (v > bs) { bs = v; best = k; } }
    B.toWorld(a.set(px[best] + x * 2, py[best] + y * 1.6, pz[best] + z * 2), c); this.world.wound(B, c, r, power * (power ? this.strength : 0), heat, 20);
  }

  /** Tear n cells (may be a fraction) off the side that faces dir. */
  tear(B, dir, n, power) {
    n = Math.floor(n + this.rand()); const l = B.surface, { px, py, pz } = B.hull.cls; if (n <= 0 || !l.length) return; B.dirLocal(a.copy(dir), a); const x = a.x, y = a.y, z = a.z; away.copy(B.pos).addScaledVector(dir, -B.radius * 2);
    while (n-- > 0) { let best = -1, bs = -1e9; for (let i = 0; i < 6; i++) { const k = l[Math.floor(this.rand() * l.length)], v = px[k] * x + py[k] * y + pz[k] * z; if (v > bs) { bs = v; best = k; } } this.world.tear(B, best, away, power); }
  }

  /** A body is gone for good: behind the horizon or burnt up. No explosion, nothing is left. */
  swallow(B, how) {
    const s = B.ship && B.ship.body === B && !B.ship.dead ? B.ship : null, was = B.ship && B.ship.body === B ? B.ship : null; if (s) this.world.killShip(s, how); B.dead = true; this.world.emit('swallowed', { ship: was, body: B, pos: B.pos.clone(), how });
  }
}
