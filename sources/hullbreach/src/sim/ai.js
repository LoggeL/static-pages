import * as THREE from 'three';
import { clamp } from '../math.js';

const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V(), d = V(), g = V();

/** Turn the bow towards a world direction and keep the ship level. */
export function steer(ship, dir, gain = 1) {
  const B = ship.body, i = ship.input, turn = ship.cls.spec.turn; B.dirLocal(dir, a);
  const w = B.dirLocal(B.omega, b), yaw = Math.atan2(a.x, -a.z), pitch = Math.atan2(a.y, Math.hypot(a.x, a.z));
  i.yaw = clamp(yaw * 1.6 * gain + w.y / turn * .55, -1, 1); i.pitch = clamp(pitch * 1.6 * gain - w.x / turn * .55, -1, 1);
  B.dirLocal(c.set(0, 1, 0), c); i.roll = clamp(Math.atan2(c.x, Math.max(.05, c.y)) * .8 + w.z / turn * .3, -.6, .6);
}

/** Captain of a capital ship. */
export class Captain {
  constructor(ship) { this.ship = ship; this.t = ship.rand(); this.sideSign = ship.rand() < .5 ? -1 : 1; this.dir = V().set(0, 0, -1).applyQuaternion(ship.body.quat); this.throttle = .7; this.mt = 6 + ship.rand() * 10; this.tt = 12 + ship.rand() * 12; this.wt = 3 + ship.rand() * 5; }

  step(dt) {
    const s = this.ship, w = s.world; if (s.dead) return;
    if ((this.t -= dt) <= 0) { this.t = .6; this.think(); }
    steer(s, this.dir); s.input.throttle = this.throttle; s.input.boost = this.boost;
    // light ships live by not being where the shell was aimed
    const light = s.classId === 'corvette' ? 1 : s.classId === 'destroyer' ? .6 : 0; if (light) { this.jink = (this.jink ?? s.rand() * 9) + dt; s.input.strafe = Math.sin(this.jink * 1.15) + Math.sin(this.jink * .47 + 2) > 0 ? light : -light; s.input.pitch = clamp(s.input.pitch + Math.sin(this.jink * .8) * .25 * light, -1, 1); }
    const t = s.target; if (!t || t.gone) return; const dist = t.pos.distanceTo(s.pos), wall = t.shield, bare = wall ? !wall.up(wall.facing(s.pos)) || wall.q[wall.facing(s.pos)] < .25 : true;
    if ((this.mt -= dt) <= 0) { this.mt = 13 + s.rand() * 14 - s.skill * 5; if (dist < 6000) { s.salvo(t, { corvette: 2, destroyer: 6, cruiser: 6, carrier: 4, battleship: 4 }[s.classId]); if (bare && s.skill > .4 && s.torpT <= 0 && dist < 2600 && s.forward(d).dot(c.copy(t.pos).sub(s.pos).normalize()) > .6) { s.torpedo(t); this.tt = 9 + s.rand() * 10; } } }
    if ((this.tt -= dt) <= 0) { this.tt = 9 + s.rand() * 10; s.forward(d); if (!bare && s.skill > .4 && s.rand() < .8) this.tt = 1.5; else if (dist < 2600 && d.dot(c.copy(t.pos).sub(s.pos).normalize()) > .75) s.torpedo(t); }
    if (s.wing && (this.wt -= dt) <= 0) { this.wt = 16; const out = w.craft.reduce((n, x) => n + (x.home === s && !x.gone ? 1 : 0), 0); if (out < (s.classId === 'carrier' ? 18 : 6)) s.launchWing(s.classId === 'carrier' ? 8 : 3); }
  }

  /** Divide the energy between shields, engines and guns and shift the shield towards the enemy. */
  energy(foe) {
    const s = this.ship, S = s.shield; if (!foe) { S.even(); S.focus = -1; return; }
    const dist = foe.pos.distanceTo(s.pos), side = S.facing(foe.pos), left = S.down[side] > 0 ? 0 : S.q[side], pref = s.cls.spec.range; if (s.skill < .4) { S.focus = -1; return; }
    if (dist > pref * 2) S.set(2, 3, 1); else if (left < .35) S.set(3, 1, 2); else if (left < .7) S.set(2, 1, 3); else S.set(1, 1, 4);
    S.focus = left < .8 && dist < pref * 2 ? side : -1;
    // show the enemy the fresh side once the near one is gone
    if (left < .15 && side > 1 && S.q[5 - side] > .5 && s.world.time > (this.swapT || 0)) { this.swapT = s.world.time + 24; this.sideSign *= -1; }
  }

  think() {
    const s = this.ship, w = s.world; let best = null, bs = 1e9;
    for (const x of w.ships) if (x.side !== s.side && !x.dead) { const k = x.pos.distanceTo(s.pos) * (x === s.target ? .75 : 1) * (.7 + .3 * x.health()) + ({ corvette: 900, destroyer: 300 }[x.classId] || 0) * (s.cls.length > 150 ? 1 : 0); if (k < bs) { bs = k; best = x; } }
    if (best !== s.target) { s.target = best; s.aimCell = -1; }
    if (s.rand() < .12) s.aimCell = -1;
    this.energy(best);
    if (!best) { this.throttle = .15; this.boost = false; return; }
    c.copy(best.pos).sub(s.pos); const dist = c.length(); c.multiplyScalar(1 / dist);
    const pref = s.cls.spec.range * (s.health() < .35 ? 1.5 : 1), side = d.set(c.z, 0, -c.x).normalize().multiplyScalar(this.sideSign);
    const near = clamp((pref * 1.35 - dist) / (pref * .7), 0, 1.3);
    this.dir.copy(c).multiplyScalar(1 - Math.min(1, near)).addScaledVector(side, near).addScaledVector(g.set(0, 1, 0), Math.sin(s.id * 2.1 + w.time * .05) * .22);
    if (near > 1) this.dir.addScaledVector(c, -(near - 1) * 2.5);
    this.throttle = dist > pref * 1.6 ? 1 : .55; this.boost = dist > pref * 2.6;
    // keep clear of hulls and rocks
    const f = s.forward(g), v = Math.max(30, s.vel.length());
    const dodge = (p, r) => { c.copy(p).sub(s.pos); const l = c.length(), t = c.dot(f); if (t < -r || l > r + s.radius + v * 14) return; d.copy(f).multiplyScalar(clamp(t, 0, v * 14)).sub(c); const m = d.length(), need = r + s.radius * .8 + 40; if (m < need) { if (m < 1) d.set(0, 1, 0); this.dir.addScaledVector(d.normalize(), (1 - m / need) * 2.4 + .4); if (l < need * 1.1) this.throttle = Math.min(this.throttle, .35); } };
    for (const x of w.bodies) if (x !== s.body && x.cells.length > 60) dodge(x.pos, x.radius * .7);
    for (const x of w.asteroids) if (x.alive) dodge(x.pos, x.r + 20);
    this.dir.normalize();
  }
}
