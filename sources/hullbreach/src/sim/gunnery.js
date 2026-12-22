import * as THREE from 'three';
import { clamp } from '../math.js';
import { buildTurret, TURRET_TYPES } from '../ship/turrets.js';
import { LANCE } from './beam.js';
import { SHELL } from './hazards.js';
import { lead, WEAPONS } from './weapons.js';

const V = () => new THREE.Vector3();
const a = V(), b = V(), c3 = V(), d = V(), e = V(), f = V();
export const GROUP_ORDER = ['beam', 'heavy', 'rail', 'cannon', 'pdc'];
const SALVO = { pdc: 1, cannon: 2, rail: 1, heavy: 3 }, GUN = {}, NO_MODEL = { pivot: [0, 4.5, 0], muzzles: [[0, 0, -18.75]] };
for (const t of GROUP_ORDER) { const m = TURRET_TYPES.includes(t) ? buildTurret(t) : NO_MODEL; GUN[t] = { p: m.pivot, m: m.muzzles, tip: Math.max(...m.muzzles.map((x) => -x[2])) }; }
const probe = [0, 0, 0], pull = V();
/** Guns range in on a target: the first salvos scatter by this many radians, after 6 s (close) to 24 s (3 km) on the same target only the skill of the gunners counts. */
const WILD = .03;
void WEAPONS;

/** Turrets of a ship: aiming, firing arcs, fire control. Mixed into Ship.prototype. */
export const GUNNERY = {
  ...LANCE,
  /** Mount pose in world space. */
  mountWorld(t, out) { const p = t.m.pos; return this.body.toWorld(a.set(p[0], p[1], p[2]), out); },
  /** Elevation axis of a mount in world space, taken from the model. What is aimed from here meets the crosshair exactly. */
  axisWorld(t, out) { const p = GUN[t.type].p; return this.body.toWorld(a.set(t.m.pos[0], t.m.pos[1] + p[1] * t.m.up, t.m.pos[2]), out); },
  muzzle(t, k, out, dir) {
    const u = t.m.up, G = GUN[t.type], o = G.m[k % G.m.length], cy = Math.cos(t.yaw), sy = Math.sin(t.yaw), cp = Math.cos(t.pitch), sp = Math.sin(t.pitch);
    const p = t.m.pos, x = G.p[0] + o[0], y = G.p[1] + cp * o[1] - sp * o[2], z = G.p[2] + sp * o[1] + cp * o[2];
    dir.set(-sy * cp * u, sp * u, -cy * cp); out.set((cy * x + sy * z) * u + p[0], y * u + p[1], -sy * x + cy * z + p[2]);
    this.body.toWorld(out, out); this.body.dirWorld(dir, dir); return out;
  },

  clear(t) {  // own superstructure in the line of fire?
    const u = t.m.up, G = GUN[t.type], cy = Math.cos(t.yaw), sy = Math.sin(t.yaw), cp = Math.cos(t.pitch), sp = Math.sin(t.pitch);
    const x = -sy * cp * u, y = sp * u, z = -cy * cp, X = t.m.pos[0] + sy * G.p[2] * u, Y = t.m.pos[1] + G.p[1] * u, Z = t.m.pos[2] + cy * G.p[2], p = probe, own = this.hull.owner;
    for (let s = G.tip * .8; s < 150; s += 3.1) { p[0] = X + x * s; p[1] = Y + y * s; p[2] = Z + z * s; const c = this.cls.cellAt(p); if (c >= 0 && own[c] === this.body.slot && this.cls.inside(p[0], p[1], p[2], -.3)) return false; }
    return true;
  },

  /** Where to aim at a target with weapon w from point `from`: ahead of it and above the bend that gravity puts into the path of a shell. out.t: seconds of flight. */
  leadOn(tgt, w, out, from = this.pos, at = tgt.pos) {
    const H = this.world.hazards; lead(from, this.vel, at, tgt.vel, w.speed, out); if (H?.pull && out.t > .05) this.bend(from, out, out.t, tgt, out); return out;
  },

  /** Adds the bend to `out`: half of pull times flight time squared, less what the target falls itself (engines may hold it). Pull is taken half way. */
  bend(from, to, time, tgt, out) {
    if (!(this.world.hazards.pull(c3.copy(from).lerp(to, .5), pull.set(0, 0, 0), SHELL), pull.lengthSq() > .01)) return out;
    const k = tgt.fall ? clamp(tgt.fall.dot(pull) / pull.lengthSq()) : 0; return out.addScaledVector(pull, -.5 * time * time * (1 - k));
  },

  /** Only where the surroundings act: how far fire control sees (sight 0..1 on the range of radar guided weapons) and how the ship is really accelerated (fall). */
  feel(dt) {
    const H = this.world.hazards; if (!this.fall) { this.fall = V(); this.was = V().copy(this.vel); this.sight = 1; this.sightT = 0; }
    pull.copy(this.vel).sub(this.was).multiplyScalar(1 / dt).sub(this.fall); this.fall.addScaledVector(pull, Math.min(1, dt * 1.5)); this.was.copy(this.vel);
    if ((this.sightT -= dt) <= 0) { this.sightT = .25; const t = this.target; this.sight = t && !t.gone && H.lockRange ? clamp(H.lockRange(this, t)) : 1; }
  },

  gunnery(dt) {
    if (this.world.hazards) this.feel(dt);
    const { world } = this, sight = world.hazards ? this.sight : 1, slot = this.body.slot, ready = (.25 + .75 * this.power) * this.shield.gain('weapon') * this.mods.reload, ctl = .4 + .6 * Math.max(this.fn.cic, this.fn.sensors * .7);
    const tgt = this.target && !this.target.gone ? this.target : null;
    if (tgt !== this.rangedOn) { this.rangedOn = tgt; this.ranged = 0; } else if (tgt && this.ranged < 1) this.ranged = Math.min(1, this.ranged + dt / (6 + 18 * Math.min(1, tgt.pos.distanceTo(this.pos) / 3000)));
    for (const t of this.turrets) {
      if (!t.alive) continue;
      if (this.hull.owner[t.cell] !== slot) { t.alive = false; if (t.phase) this.lanceEnd(t, 1); world.emit('turretLost', { ship: this, t }); continue; }
      if (t.type === 'beam') { this.lance(t, dt, ready, tgt); continue; }
      t.cool -= dt * ready; t.recoil *= Math.exp(-dt * (t.type === 'heavy' ? 2.2 : 5));
      const w = t.w; this.mountWorld(t, b); let fire = false, has = false;
      if ((t.think -= dt) <= 0) {
        t.think = .22 + this.rand() * .12; t.blocked = !this.clear(t);
        if (t.type === 'pdc') { t.target = world.pdcTarget(this, t, b); if ((!t.target || t.target.cls) && world.gadgets?.mines.length) t.target = world.gadgets.prey(this.side, b, this.body.dirWorld(d.set(0, t.m.up, 0), d)) || t.target; }
        const k = (1 - this.skill) * (t.type === 'pdc' ? .011 : .0085) + (1 - ctl) * .012 + (t.type === 'pdc' ? 0 : (1 - (this.ranged || 0)) * WILD); t.err.set((this.rand() - .5) * k, (this.rand() - .5) * k, (this.rand() - .5) * k);
      }
      if (t.type === 'pdc') {
        const x = t.target; if (x && !x.gone) { lead(b, this.vel, x.pos, x.vel, w.speed, f); has = true; fire = f.distanceTo(b) < w.range * 1.05; }
      } else if (this.player && this.manual === t.type) { f.copy(this.aim); has = true; fire = this.trigger; }
      else if (tgt && tgt.pos.distanceTo(b) < w.range * sight) { world.aimAt(this, tgt, e); this.leadOn(tgt, w, f, b, e); has = true; fire = !this.holdFire; }
      let yaw = t.rest, pitch = .06;
      if (has) {
        e.copy(f).sub(b).normalize(); if (!(this.player && this.manual === t.type)) e.add(t.err).normalize();
        this.body.dirLocal(e, e); const u = t.m.up; yaw = Math.atan2(-e.x * u, -e.z); pitch = Math.asin(clamp(e.y * u, -1, 1));
      }
      if (t.m.arc !== undefined) { const A = t.m.arc * Math.PI / 180; let off = yaw - t.rest; off = Math.atan2(Math.sin(off), Math.cos(off)); if (Math.abs(off) > A || Math.abs(pitch) > A) { fire = false; yaw = t.rest + clamp(off, -A, A); pitch = clamp(pitch, -A, A); } }
      let dy = yaw - t.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); const pc = clamp(pitch, -.1, 1.45), m = w.turn * dt * (.3 + .7 * this.power);
      t.yaw += clamp(dy, -m, m); t.pitch += clamp(pc - t.pitch, -m, m);
      const tol = t.type === 'pdc' ? .03 : .012; t.aligned = has && Math.abs(dy) < tol + m && Math.abs(pitch - t.pitch) < tol + m;
      if (fire && t.aligned && t.cool <= 0 && !t.blocked && this.ammo[t.type] > 0) {
        const n = SALVO[t.type]; t.cool = w.reload * (t.type === 'pdc' ? 1 : .92 + this.rand() * .16); if (t.type === 'pdc' && this.rand() < .02) t.cool = .7;
        t.recoil = 1; this.ammo[t.type] -= n;
        for (let k = 0; k < n; k++) { this.muzzle(t, k, a, d); world.fire(this, t.type, a, d, w); }
        if (t.type === 'heavy' || t.type === 'rail') this.body.impulse(e.copy(d).multiplyScalar(-(t.type === 'heavy' ? 1.1e6 : 6e5)), a);
        if (this.player && t.type !== 'pdc') this.stats.shots += n;
      }
    }
  },
};
