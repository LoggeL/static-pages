import * as THREE from 'three';
import { clamp } from '../math.js';
import { lead, WEAPONS } from './weapons.js';

const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V(), d = V(), e = V(), up = V(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), O = V();
export const CRAFT = {
  interceptor: { name: 'Abfangjäger', accel: 78, top: 330, turn: 1.9, hp: 60, missiles: 4, torpedoes: 0, r: 6, len: 14 },
  bomber: { name: 'Bomber', accel: 46, top: 230, turn: 1.05, hp: 130, missiles: 2, torpedoes: 2, r: 8, len: 19 },
  shuttle: { name: 'Enterfähre', accel: 40, top: 130, turn: .8, hp: 90, missiles: 0, torpedoes: 0, r: 8, len: 16 },
};

/** Interceptor or bomber. Point mass with a steerable body, good enough for the scale of a fleet action. */
export class Craft {
  constructor(world, home, type, pos, dir, vel) {
    this.world = world; this.id = world.nextId++; this.home = home; this.side = home.side; this.type = type; this.s = CRAFT[type]; this.name = this.s.name;
    this.pos = pos.clone(); this.vel = vel.clone(); this.quat = new THREE.Quaternion().setFromUnitVectors(a.set(0, 0, -1), dir);
    this.rate = V(); this.hp = this.s.hp; this.gone = false; this.age = 0; this.throttle = 1; this.cool = 0; this.mcool = 3 + world.rand() * 4; this.missiles = this.s.missiles; this.torpedoes = this.s.torpedoes;
    this.target = null; this.mode = 'launch'; this.timer = 1.6; this.think = world.rand(); this.away = V(); this.player = false; this.input = { pitch: 0, yaw: 0, roll: 0, throttle: 1, fire: false, boost: false }; this.radius = this.s.r; this.smoke = 0; this.jink = world.rand() * 6;
  }
  forward(o) { return o.set(0, 0, -1).applyQuaternion(this.quat); }

  step(dt) {
    const { world, s } = this; this.age += dt; this.cool -= dt; this.mcool -= dt;
    let goal = null, speed = s.top;
    if (this.player && (this.mode !== 'launch' || (this.timer -= dt) <= 0)) { this.mode = 'free'; this.pilot(dt); }
    else if (this.player) this.throttle = 1;
    else {
      if ((this.think -= dt) <= 0) { this.think = .5 + world.rand() * .4; this.decide(); }
      const t = this.target;
      if (this.mode === 'launch') { this.timer -= dt; if (this.timer <= 0) this.mode = 'free'; }
      else if (this.mode === 'evade') { this.timer -= dt; goal = a.copy(this.pos).addScaledVector(this.away, 500); if (this.timer <= 0) this.mode = 'free'; }
      else if (this.mode === 'return') goal = this.dock(dt);
      else if (t && !t.gone) {
        const dist = t.pos.distanceTo(this.pos), big = !!t.cls;
        if (big) world.aimAt(this, t, b); else b.copy(t.pos);
        goal = lead(this.pos, this.vel, b, t.vel, WEAPONS.gun.speed, a);
        const off = this.forward(d).angleTo(e.copy(goal).sub(this.pos));
        if (this.type === 'bomber' && big && this.torpedoes > 0 && dist < 2300 && off < .2 && this.mcool <= 0) { this.torpedoes--; this.mcool = 5; world.missile(this, 'torpedo', b.copy(this.pos).addScaledVector(d, 4), d, c.copy(this.vel).addScaledVector(d, 25), t); }
        else if (this.missiles > 0 && dist < 1900 && dist > 250 && off < .35 && this.mcool <= 0 && world.rand() < dt * .8) { this.missiles--; this.mcool = 6; world.missile(this, 'missile', b.copy(this.pos).addScaledVector(d, 3), d, c.copy(this.vel).addScaledVector(d, 25), t); }
        if (off < (big ? .07 : .045) && dist < WEAPONS.gun.range) this.shoot();
        if (dist < (big ? t.radius * .75 + 130 : 90)) { this.mode = 'evade'; this.timer = big ? 3.4 : 1.6; this.away.set(world.rand() - .5, world.rand() - .5, world.rand() - .5).normalize().addScaledVector(d, .9).normalize(); if (big) this.away.addScaledVector(e.copy(this.pos).sub(t.pos).normalize(), .9).normalize(); }
        speed = big ? s.top : clamp(dist * .9 + 120, 160, s.top);
      } else goal = a.copy(this.home.pos).addScaledVector(this.home.vel, 1).add(e.set(Math.sin(this.id + this.age * .2) * 420, 120, Math.cos(this.id + this.age * .2) * 420));
      if (goal) { this.avoid(goal); this.steer(goal, dt); }
      this.throttle += (1 - this.throttle) * dt * 2;
    }
    // thrust along the nose, lateral thrusters pull the flight path after it
    const f = this.forward(d), top = speed * (this.player && this.mode !== 'launch' ? this.input.throttle * (this.input.boost ? 1.5 : 1) : 1);
    c.copy(f).multiplyScalar(top).sub(this.vel); const along = c.dot(f), acc = s.accel * dt; c.addScaledVector(f, -along);
    this.vel.addScaledVector(f, clamp(along, -acc * .7, acc * (this.input.boost ? 1.6 : 1))); const l = c.length(); if (l > .01) this.vel.addScaledVector(c, Math.min(1, acc * .75 / l));
    if (this.player) this.throttle = clamp(this.input.throttle + (this.input.boost ? .6 : 0), .05, 1.6);
    this.pos.addScaledVector(this.vel, dt);
    this.smoke = clamp(1 - this.hp / s.hp);
  }

  pilot(dt) {
    const i = this.input, k = this.s.turn; this.rate.lerp(a.set(i.pitch * k, -i.yaw * k, -i.roll * k * 1.7), 1 - Math.exp(-dt * 6));
    q.setFromEuler(new THREE.Euler(this.rate.x * dt, this.rate.y * dt, this.rate.z * dt)); this.quat.multiply(q).normalize();
    if (i.fire) this.shoot();
  }

  steer(goal, dt) {
    e.copy(goal).sub(this.pos).normalize(); up.set(0, 1, 0).applyQuaternion(this.quat).lerp(e, .35).lerp(b.set(0, 1, 0), .1);
    m4.lookAt(O, e, up); q.setFromRotationMatrix(m4); const ang = this.quat.angleTo(q); if (ang > 1e-4) this.quat.slerp(q, Math.min(1, this.s.turn * dt / ang));
  }

  /** Bend the goal around hulls and rocks on the flight path. */
  avoid(goal) {
    const w = this.world; e.copy(this.vel); const v = e.length(); if (v < 1) return; e.multiplyScalar(1 / v);
    const test = (p, r) => { b.copy(p).sub(this.pos); const t = b.dot(e); if (t < -r || t > v * 2.6 + r) return; c.copy(e).multiplyScalar(t).sub(b); const m = c.length(); if (m > r) return; if (m < .1) c.set(0, 1, 0); goal.copy(this.pos).addScaledVector(e, 60).addScaledVector(c.normalize(), 160); };
    for (const x of w.bodies) if (x.cells.length > 40 && !(this.mode === 'launch' && x === this.home.body)) test(x.pos, Math.min(x.radius, x.half.x * 2.2 + 40) + 18);
    for (const x of w.asteroids) if (x.alive && x.pos.distanceToSquared(this.pos) < 1.2e6) test(x.pos, x.r + 25);
  }

  dock(dt) {
    const h = this.home; if (h.dead || h.gone) { this.mode = 'free'; return null; }
    const g = h.cls.hangars[this.id % h.cls.hangars.length]; h.body.toWorld(b.set(...g.pos), a); const D = h.body.dirWorld(b.set(...g.dir), c), dist = a.distanceTo(this.pos);
    if (dist < 45) { this.gone = true; this.docked = true; h.wing.stock[this.type]++; return null; }
    if (dist > 260) a.addScaledVector(D, 200);
    void dt; return a;
  }

  decide() {
    const w = this.world, order = this.home.wing?.order || 'attack';
    if (this.home.dead) this.home = w.ships.find((s) => s.side === this.side && !s.dead && s.wing) || this.home;
    if (this.mode === 'launch' || this.mode === 'evade') return;
    if ((order === 'return' || (!this.missiles && !this.torpedoes && this.hp < this.s.hp * .4)) && !this.home.dead && this.home.wing) { this.mode = 'return'; return; }
    if (this.mode === 'return') this.mode = 'free';
    const foeCraft = (range, from) => { let best = null, bd = range; for (const x of w.craft) if (x.side !== this.side && !x.gone) { const k = x.pos.distanceTo(from) * (.8 + .4 * ((x.id * 7 + this.id * 13) % 10) / 10); if (k < bd) { bd = k; best = x; } } return best; };
    if (this.type === 'interceptor') { const t = order === 'defend' ? foeCraft(2600, this.home.pos) : foeCraft(1500, this.pos); if (t) { this.target = t; return; } }
    if (order === 'defend' && this.type === 'interceptor') { this.target = null; return; }
    const t = this.home.target && !this.home.target.gone && this.home.target.cls ? this.home.target : null;
    this.target = t || w.nearestFoe(this, 1e5) || foeCraft(1e5, this.pos);
  }

  shoot() {
    if (this.cool > 0) return; this.cool = WEAPONS.gun.reload; const f = this.forward(d); this.gun = !this.gun;
    a.set(this.gun ? 1.3 : -1.3, -.35, -this.s.len * .46).applyQuaternion(this.quat).add(this.pos); this.world.fire(this, 'gun', a, f, WEAPONS.gun);
  }

  hit(dmg, vel) { if (this.gone) return; this.hp -= dmg; if (vel) this.vel.addScaledVector(vel, .0006 * dmg); if (this.hp <= 0) this.world.killCraft(this); }
}
void q2;
