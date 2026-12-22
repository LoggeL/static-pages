import * as THREE from 'three';
import { frame, gasOf } from './fx/shared.js';
import { Particles, KIND, pack } from './fx/particles.js';
import { Volumes, VOLUME } from './fx/volumes.js';
import { Plumes } from './fx/plumes.js';
import { Streaks } from './fx/streaks.js';
import { Shards, DEBRIS } from './fx/shards.js';
import { LightPool } from './fx/lights.js';

const { GLOW, SPARK, PUFF, ICE, JET, WISP, FLARE } = KIND;
const LIMITS = [
  { gas: 5000, points: 6000, shards: 2500, volumes: 20, lights: 4, plumes: 96, streaks: 2048 },
  { gas: 10000, points: 12000, shards: 6000, volumes: 40, lights: 8, plumes: 192, streaks: 4096 },
  { gas: 18000, points: 24000, shards: 12000, volumes: 64, lights: 8, plumes: 256, streaks: 6144 },
];

const WHITE = pack(1, 1, 1), AIR = pack(.90, .95, 1), FROST = pack(.93, .97, 1), SOOT = pack(.13, .12, .115), ASH = pack(.23, .215, .205), SMOKE = pack(.38, .37, .365), HAZE = pack(.62, .66, .72), STONE = pack(.42, .38, .34);
const R = Math.random;
const spread = (a, b) => a + (b - a) * R();
/** Whole number with the right mean, so emission does not depend on the frame rate. */
const whole = (x) => { const n = Math.floor(x); return n + (R() < x - n ? 1 : 0); };

const d0 = new THREE.Vector3(), ex = new THREE.Vector3(), ey = new THREE.Vector3(), ez = new THREE.Vector3(), eye = new THREE.Vector3(), still = new THREE.Vector3();
const out = { x: 0, y: 0, z: 0 };

/** Uniform direction on the sphere. */
function ball() { const z = R() * 2 - 1, a = R() * 6.2832, q = Math.sqrt(1 - z * z); out.x = q * Math.cos(a); out.y = q * Math.sin(a); out.z = z; return out; }
function basis(dir) {
  ez.copy(dir).normalize();
  ex.set(Math.abs(ez.y) < .9 ? 0 : 1, Math.abs(ez.y) < .9 ? 1 : 0, 0).cross(ez).normalize();
  ey.crossVectors(ez, ex);
}
/** Direction inside a cone around ez; angle in radians, power > .5 gathers around the axis. */
function cone(angle, power = .5) {
  const a = R() * 6.2832, t = angle * R() ** power, s = Math.sin(t), c = Math.cos(t), u = Math.cos(a) * s, v = Math.sin(a) * s;
  out.x = ex.x * u + ey.x * v + ez.x * c; out.y = ex.y * u + ey.y * v + ez.y * c; out.z = ex.z * u + ey.z * v + ez.z * c;
  return out;
}

/** All effects of the battle. Everything moves on the GPU as a function of battle time. */
export class FX {
  constructor(scene, { quality = 2 } = {}) {
    const q = this.quality = Math.max(0, Math.min(2, quality | 0)), lim = LIMITS[q];
    this.scene = scene; this.time = this.shown = 0; this.lod = 1; this.amount = [.45, .7, 1][q];
    this.gas = new THREE.Scene();
    gasOf.set(scene, this.gas);
    this.shard = new Shards(scene, lim.shards, q);
    this.points = new Particles(scene, lim.points, q, 11, true);
    this.shots = new Streaks(scene, lim.streaks, 12);
    this.flames = new Streaks(scene, 512, 13);
    this.vapour = new Particles(this.gas, lim.gas, q, 1, false);
    this.volume = new Volumes(this.gas, lim.volumes, q, 2);
    this.hot = new Particles(this.gas, q === 2 ? 6000 : 3000, q, 3, false);        // flames and flashes over the haze
    this.plume = new Plumes(this.gas, lim.plumes, q, 4);
    this.light = new LightPool(scene, lim.lights);
    this.hasEye = false;
    this.wakes = [];                           // where each exhaust trail ended last
  }

  setSun(dir, color, intensity) {
    frame.sunDir.value.copy(dir).normalize();
    frame.sunRad.value.set(color.r, color.g, color.b).multiplyScalar(intensity / Math.PI);
  }

  /** Share of the full particle count worth spending at this distance for an effect of this size. */
  detail(pos, size) {
    if (!this.hasEye) return this.amount;
    const px = size * 900 / Math.max(1, eye.distanceTo(pos));
    return this.amount * Math.max(.12, Math.min(1, px / 40));
  }

  explosion(pos, vel, radius, kind = 'he') {
    if (kind === 'reactor') { this.reactor(pos, vel, radius); return; }
    const t = this.time, r = Math.max(.6, radius), q = this.detail(pos, r), root = Math.sqrt(r);
    const internal = kind === 'internal', fighter = kind === 'fighter', torpedo = kind === 'torpedo';
    const { x, y, z } = pos, vx = vel.x, vy = vel.y, vz = vel.z;
    const life = (.42 + .20 * root) * (internal ? 1.35 : fighter ? 1.3 : 1);
    const hot = this.hot, vap = this.vapour;

    // Flash: a point too bright to look at, gone after a few frames.
    hot.add(x, y, z, t, vx, vy, vz, .08 + .014 * root, r * 1.9, r * 12, GLOW, 9, internal ? 60 : 160, 0, WHITE, 0);
    hot.add(x, y, z, t, vx, vy, vz, .13 + .03 * root, r * 1.5, r * 3, GLOW, internal ? 2.6 : 3.4, internal ? 2 : 3.2, 0, WHITE, 0);
    if (torpedo) hot.add(x, y, z, t, vx, vy, vz, .22, r * 7, r * 4, FLARE, 8, 2.2, 0, WHITE, 0);
    // Fireball and shock.
    this.volume.add(pos, vel, t, life, r * .30, r * 1.9 / life, VOLUME.FIREBALL, internal ? 3.4 : torpedo ? 4.4 : 4.1, internal ? 46 : 80, internal || fighter ? 1.3 : .95);
    if (!internal && r > 2) this.volume.add(pos, vel, t, life * .42, r * .25, r * 5.6 / life, VOLUME.SHELL, 3.4, torpedo ? 1.1 : .7, 0);

    // Sparks fly straight and fade; nothing slows them down.
    const sparks = whole((40 + 60 * root) * q);
    for (let i = 0; i < sparks; i++) {
      const d = ball(), f = R(), v = r * (.8 + 9 * f * f) + 14, e = R(), s = .012 + .014 * root * e * e;
      this.points.add(x + d.x * r * .1, y + d.y * r * .1, z + d.z * r * .1, t, vx + d.x * v, vy + d.y * v, vz + d.z * v, spread(.25, 1.2) * (1 + .12 * root), s, 0, SPARK, spread(2.1, 3.6), 3 + 34 * R() ** 3, 0, WHITE, 0);
    }
    // Embers: slow, small, long.
    const embers = whole((10 + 16 * root) * q * (fighter ? 1.6 : 1));
    for (let i = 0; i < embers; i++) {
      const d = ball(), v = r * spread(.15, 1.7) + 3;
      this.points.add(x, y, z, t, vx + d.x * v, vy + d.y * v, vz + d.z * v, spread(1.6, 5.5) + .25 * root, .02 + .014 * root * R(), 0, SPARK, spread(1.7, 2.5), spread(3, 9), 0, WHITE, 0);
    }
    // Torn filaments of burning vapour outrun the ball, then thin into sunlit haze.
    const wisps = whole((7 + 3.2 * root) * q);
    for (let i = 0; i < wisps; i++) {
      const d = ball(), v = r * spread(.5, 1.5) / life, s = r * spread(.16, .34);
      vap.add(x + d.x * r * .12, y + d.y * r * .12, z + d.z * r * .12, t + R() * .04, vx + d.x * v, vy + d.y * v, vz + d.z * v, life * spread(1.1, 2.6), s, r * spread(.35, .8) / life, R() < .6 ? WISP : PUFF,
        spread(2, 2.9), spread(2, 7), spread(.6, 1.3), internal || fighter ? SOOT : ASH, internal || fighter ? .7 : .42);
    }
    if (fighter || torpedo) this.shards(pos, vel, whole((fighter ? 26 : 12) * q) + 3, r * 1.6 + 8, fighter ? 1.1 : .7, .9);
    else if (!internal) this.shards(pos, vel, whole((3 + root) * q), r * 3 + 12, .12 + .05 * root, .9);

    const peak = 95 * r * r * (internal ? .6 : 1);
    this.light.flash(pos, vel, t, life * .9 + .1, peak, 1, internal || fighter ? .56 : .68, internal || fighter ? .26 : .42, 3);
  }

  /** The end of a ship: blinding flash, plasma sphere behind a thin shock, long glowing rain of wreckage. */
  reactor(pos, vel, radius) {
    const t = this.time, r = Math.max(10, radius), q = this.detail(pos, r), hot = this.hot, vap = this.vapour, { x, y, z } = pos, vx = vel.x, vy = vel.y, vz = vel.z;
    const life = 3.2 + r * .055;
    hot.add(x, y, z, t, vx, vy, vz, .42, r * 9, r * 26, GLOW, 12, 800, 0, WHITE, 0);
    hot.add(x, y, z, t, vx, vy, vz, 1.5, r * 5, r * 3, GLOW, 8, 60, 0, WHITE, 0);
    hot.add(x, y, z, t, vx, vy, vz, .9, r * 11, r * 6, FLARE, 11, 7, 0, WHITE, 0);
    this.volume.add(pos, vel, t, life * .34, r * .3, r * 3.4, VOLUME.SHELL, 12, 5, 0);
    this.volume.add(pos, vel, t, life, r * .30, r * 3 / life, VOLUME.PLASMA, 8.5, 90, .30);
    this.volume.add(pos, vel, t + .05, life * 1.5, r * .2, r * 2.2 / life, VOLUME.FIREBALL, 4.6, 70, .8);

    for (let i = whole(620 * this.amount * Math.max(.4, q)); i > 0; i--) {
      const d = ball(), v = r * spread(.5, 4.6) * (.3 + R());
      this.points.add(x + d.x * r * .15, y + d.y * r * .15, z + d.z * r * .15, t, vx + d.x * v, vy + d.y * v, vz + d.z * v, spread(.8, 3.4), spread(.05, .17), 0, SPARK, spread(3, 6.5), spread(12, 40), 0, WHITE, 0);
    }
    for (let i = whole(420 * this.amount * Math.max(.4, q)); i > 0; i--) {
      const d = ball(), v = r * spread(.08, 1.2);
      this.points.add(x + d.x * r * .3, y + d.y * r * .3, z + d.z * r * .3, t, vx + d.x * v, vy + d.y * v, vz + d.z * v, spread(5, 17), spread(.05, .20), 0, SPARK, spread(1.8, 2.7), spread(4, 12), 0, WHITE, 0);
    }
    for (let i = whole(46 * Math.max(.5, q)); i > 0; i--) {
      const d = ball(), v = r * spread(.25, 1.15) / life * 1.7, s = r * spread(.14, .36);
      vap.add(x + d.x * r * .2, y + d.y * r * .2, z + d.z * r * .2, t + R() * .15, vx + d.x * v, vy + d.y * v, vz + d.z * v, life * spread(1, 2.4), s, r * spread(.12, .3), R() < .7 ? WISP : PUFF, spread(2.6, 4), spread(8, 20), spread(.8, 1.7), SMOKE, .4);
    }
    this.shards(pos, vel, whole(260 * this.amount), r * 1.5, 2.6, 1);
    this.shards(pos, vel, whole(160 * this.amount), r * .5, 4.2, .9);
    this.light.flash(pos, vel, t, 1.1, 700 * r * r, .86, .93, 1, 2.2);
    this.light.flash(pos, vel, t, life * 1.2, 70 * r * r, 1, .62, .34, 1.7);
  }

  impact(pos, normal, vel, size, kind = 'kinetic') {
    const t = this.time, q = this.detail(pos, size * 4), hot = this.hot, vap = this.vapour, s = Math.max(.12, size);
    const x = pos.x + normal.x * .08, y = pos.y + normal.y * .08, z = pos.z + normal.z * .08, vx = vel.x, vy = vel.y, vz = vel.z;
    const ricochet = kind === 'ricochet', he = kind === 'he', pdc = kind === 'pdc';
    basis(normal);
    hot.add(x + normal.x * s * .3, y + normal.y * s * .3, z + normal.z * s * .3, t, vx, vy, vz, pdc ? .05 : .08, s * (he ? 2.6 : 1.5), s * 8, GLOW, he ? 5.5 : 7.5, he ? 60 : 38, 0, WHITE, 0);
    // Spall leaves in a wide cone, most of it close to the surface.
    if (ricochet) { ez.set(normal.x + (R() - .5) * 1.6, normal.y + (R() - .5) * 1.6, normal.z + (R() - .5) * 1.6).normalize(); basis(d0.copy(ez)); }
    const n = whole((pdc ? 9 : ricochet ? 14 : 22 + 26 * s) * Math.max(.3, q));
    for (let i = 0; i < n; i++) {
      const d = cone(ricochet ? .35 : 1.35, ricochet ? .7 : .42), v = spread(12, 85) * (.55 + .35 * Math.sqrt(s)) * (.3 + R());
      this.points.add(x, y, z, t, vx + d.x * v, vy + d.y * v, vz + d.z * v, spread(.15, .75) * (1 + .2 * s), .012 + .011 * Math.sqrt(s) * (.5 + R()), 0, SPARK, spread(2.4, 4), spread(8, 24), 0, WHITE, 0);
    }
    if (pdc && q < .3) return;
    // Vaporised metal: one hot breath, then dust in sunlight.
    const m = whole((pdc ? 1.4 : ricochet ? 1 : 5 + 2.5 * s) * Math.max(.4, q));
    for (let i = 0; i < m; i++) {
      const d = cone(.9), v = s * spread(5, 17) + 3;
      vap.add(x, y, z, t + R() * .02, vx + d.x * v, vy + d.y * v, vz + d.z * v, spread(.5, 1.5) * (1 + .15 * s), s * spread(.3, .6), s * spread(3, 7) + 1, i & 1 ? WISP : PUFF, spread(2.4, 3.6), he ? 16 : 8, spread(.7, 1.5), SMOKE, .62);
    }
    if (he) this.volume.add(pos, vel, t, .28 + .1 * s, s * .35, s * 6, VOLUME.FIREBALL, 4.2, 30, .4);
    if (!pdc && s > .5) for (let i = whole((3 + 4 * s) * q); i > 0; i--) {
      const d = cone(1.1), v = spread(6, 42);
      this.shard.add(x, y, z, vx + d.x * v, vy + d.y * v, vz + d.z * v, t, spread(14, 40), s * spread(.06, .30), spread(.4, 1), spread(1, 12), DEBRIS.HULL);
    }
    this.light.flash(d0.set(x + normal.x * s, y + normal.y * s, z + normal.z * s), vel, t, pdc ? .07 : .22 + .05 * s, (pdc ? 40 : he ? 420 : 220) * s * s + 25, 1, .72, .46, 2.5);
  }

  muzzle(pos, dir, vel, size, kind = 'cannon') {
    const t = this.time, s = size, q = this.detail(pos, size * 5), hot = this.hot, vap = this.vapour, { x, y, z } = pos, vx = vel.x, vy = vel.y, vz = vel.z;
    basis(dir);
    const f = ez, rail = kind === 'rail', pdc = kind === 'pdc', heavy = kind === 'heavy', missile = kind === 'missile';
    const temp = rail ? 13 : missile ? 3.6 : heavy ? 3.9 : 4.3;
    hot.add(x + f.x * s * .5, y + f.y * s * .5, z + f.z * s * .5, t, vx, vy, vz, pdc ? .035 : rail ? .09 : .075, s * (pdc ? .9 : 1.7), s * 6, GLOW, temp + 2, pdc ? 22 : rail ? 70 : 60, 0, WHITE, 0);
    if (pdc) {
      if (R() < q * .5) vap.add(x, y, z, t, vx + f.x * 40, vy + f.y * 40, vz + f.z * 40, .28, s * .35, 9 * s + 3, JET, 3.2, 5, .5, SMOKE, .4);
      this.light.flash(pos, vel, t, .05, 70 * s * s + 15, 1, .75, .5, 1);
      return;
    }
    // Propellant gas: in vacuum it opens far wider than in air.
    const n = whole((rail ? 5 : missile ? 16 : 13) * Math.max(.4, q));
    for (let i = 0; i < n; i++) {
      const wide = i % 3 === 0, d = cone(wide ? 1.15 : .36), v = s * spread(14, wide ? 26 : 58) + 10;
      vap.add(x + d.x * s * .3, y + d.y * s * .3, z + d.z * s * .3, t + R() * .025, vx + d.x * v, vy + d.y * v, vz + d.z * v, (wide ? spread(.5, 1.3) : spread(.14, .42)) * (missile ? 2.6 : 1), s * spread(.32, .65), s * spread(4, 9) + 2, wide ? PUFF : JET,
        rail ? 7 : spread(2.6, 3.6), wide ? 0 : rail ? 7 : missile ? 4 : 16, wide ? spread(.25, .6) : spread(.8, 1.6) * (rail ? .45 : 1), missile ? AIR : SMOKE, missile ? .75 : .5);
    }
    if (rail) {
      // Plasma from the armature and arcs along the rails.
      for (let i = whole(46 * Math.max(.4, q)); i > 0; i--) {
        const d = cone(.16, 1), v = spread(120, 620);
        this.points.add(x, y, z, t, vx + d.x * v, vy + d.y * v, vz + d.z * v, spread(.08, .38), .02 + .02 * R() * s, 0, SPARK, spread(6, 14), spread(10, 34), 0, WHITE, 0);
      }
    } else for (let i = whole((missile ? 10 : 22 + 8 * s) * q); i > 0; i--) {
      const d = cone(.5, .8), v = spread(30, 190);
      this.points.add(x, y, z, t, vx + d.x * v, vy + d.y * v, vz + d.z * v, spread(.12, .6), .02 + .014 * R() * s, 0, SPARK, spread(2.6, 4), spread(8, 20), 0, WHITE, 0);
    }
    if (heavy) this.volume.add(d0.set(x + f.x * s * .8, y + f.y * s * .8, z + f.z * s * .8), vel, t, .42, s * .5, s * 7, VOLUME.FIREBALL, 4, 30, .3);
    const p = (heavy ? 900 : rail ? 700 : 420) * s * s + 60;
    this.light.flash(d0.set(x + f.x * s, y + f.y * s, z + f.z * s), vel, t, rail ? .16 : .2, p, rail ? .68 : 1, rail ? .82 : .74, rail ? 1 : .48, 2.2);
  }

  vent(pos, dir, vel, rate, dt) {
    if (rate <= .004 || dt <= 0) return;
    const t = this.time, far = this.detail(pos, 9), thick = Math.max(1, .9 / Math.sqrt(far)), vap = this.vapour, { x, y, z } = pos, vx = vel.x, vy = vel.y, vz = vel.z;
    const r = Math.sqrt(rate), push = 50 + 95 * r;
    this.plume.jet(pos, dir, .35 + .75 * r, .25 + 1.1 * r);         // the standing cone; what follows are the parts that travel
    basis(dir);
    for (let i = whole((10 + 24 * r) * far * dt); i > 0; i--) {
      const d = cone(.34, .75), v = push * spread(.6, 1.15), a = R() * dt, s = (.3 + .6 * r) * spread(.7, 1.3) * thick;
      vap.add(x + d.x * v * a, y + d.y * v * a, z + d.z * v * a, t - a, vx + d.x * v, vy + d.y * v, vz + d.z * v, spread(.6, 1.3), s, spread(8, 15) * (.5 + .5 * r), JET, 0, 0, (.25 + .7 * r) * spread(.5, 1.2), AIR, .95);
    }
    for (let i = whole((6 + 13 * r) * far * dt); i > 0; i--) {
      const d = cone(.55, .6), v = push * spread(.12, .5), a = R() * dt, s = (.4 + .8 * r) * spread(.7, 1.5) * thick;
      vap.add(x + d.x * v * a, y + d.y * v * a, z + d.z * v * a, t - a, vx + d.x * v, vy + d.y * v, vz + d.z * v, spread(1.4, 3.6), s * 1.4, spread(4, 11), R() < .75 ? WISP : PUFF, 0, 0, (.08 + .26 * r) * spread(.4, 1.1), AIR, .93);
    }
    // Moisture freezes at once and glitters while it tumbles.
    for (let i = whole((50 + 230 * r) * far * far * dt); i > 0; i--) {
      const d = cone(.52, .55), v = push * spread(.08, 1), a = R() * dt, f = R();
      this.points.add(x + d.x * v * a, y + d.y * v * a, z + d.z * v * a, t - a, vx + d.x * v, vy + d.y * v, vz + d.z * v, spread(1.4, 5.5), .016 + .10 * f ** 6, 0, ICE, 0, 0, 0, FROST, 0);
    }
    if (R() < 2.4 * r * far * dt) {
      const d = cone(.4), v = push * spread(.08, .3);
      this.shard.add(x, y, z, vx + d.x * v, vy + d.y * v, vz + d.z * v, t, 30, spread(.08, .34), 0, spread(1, 6), DEBRIS.ICE);
    }
  }

  fire(pos, vel, size, dt) {
    if (dt <= 0) return;
    const t = this.time, far = this.detail(pos, size * 1.6), hot = this.hot, { x, y, z } = pos, vx = vel.x, vy = vel.y, vz = vel.z, s = Math.max(.4, size), thick = Math.max(1, .8 / Math.sqrt(far));
    for (let i = whole(48 * far * dt); i > 0; i--) {
      const d = ball(), v = s * spread(.6, 2.6), o = s * .42 * R();
      hot.add(x + d.x * o, y + d.y * o, z + d.z * o, t - R() * dt, vx + d.x * v, vy + d.y * v, vz + d.z * v, spread(.35, .95), s * spread(.32, .75) * thick, s * spread(.6, 1.7), R() < .55 ? WISP : PUFF, spread(2.6, 3.6), spread(8, 20), spread(1, 2.2), SOOT, .38);
    }
    for (let i = whole(4.5 * far * dt); i > 0; i--) {
      const d = ball(), v = s * spread(1, 3);
      this.vapour.add(x + d.x * s * .3, y + d.y * s * .3, z + d.z * s * .3, t, vx + d.x * v, vy + d.y * v, vz + d.z * v, spread(1.4, 3.6), s * spread(.3, .6) * thick, s * spread(.5, 1), PUFF, 1.9, 2, spread(.5, 1.1), SOOT, .8);
    }
    for (let i = whole(12 * far * dt); i > 0; i--) {
      const d = ball(), v = spread(3, 26);
      this.points.add(x, y, z, t, vx + d.x * v, vy + d.y * v, vz + d.z * v, spread(.5, 2.2), .012 + .018 * R(), 0, SPARK, spread(1.9, 2.8), spread(5, 14), 0, WHITE, 0);
    }
    this.light.sustain(pos, vel, t, s * 1.5 + 3, 24 * s * s, 1, .47, .16);
  }

  /**
   * The trail this missile has left so far; run holds the metres since it was last fed. The simulation ticks at a fixed rate, so between two pictures a
   * missile may stand still or jump two ticks; speed times dt would leave gaps.
   */
  wake(pos, dx, dy, dz, speed, dt) {
    const reach = speed * Math.max(.1, dt * 2) + 1; let best = null, least = Infinity, run = 0;
    for (const e of this.wakes) {
      if (e.time === this.time) continue;                // already continued in this frame
      const x = pos.x - e.x, y = pos.y - e.y, z = pos.z - e.z, along = x * dx + y * dy + z * dz;
      if (along < -.5 || along > reach) continue;
      const aside = Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along));
      if (aside > .6 + along * .2) continue;
      const cost = aside * 3 + Math.abs(along - speed * dt);
      if (cost < least) { least = cost; best = e; run = along; }
    }
    if (!best) { this.wakes.push(best = { x: 0, y: 0, z: 0, time: 0, run: 0, next: 0 }); run = speed * dt; }
    best.time = this.time;
    best.run = run < .02 ? 0 : run;
    if (best.run) { best.x = pos.x; best.y = pos.y; best.z = pos.z; }
    return best;
  }

  trail(pos, vel, kind, dt) {
    const speed = vel.length(); if (speed < .5) return;
    const big = kind === 'torpedo', s = big ? 1.7 : 1, t = this.time;
    const dx = vel.x / speed, dy = vel.y / speed, dz = vel.z / speed;
    if (this.flames.drawn) this.flames.begin();
    const flick = .85 + .3 * R();
    this.flames.add(pos, dx, dy, dz, 6.5 * s * flick, .26 * s, 1.1, 44, 31, 18, -1.3);
    this.flames.add(pos, dx, dy, dz, 19 * s * flick, .60 * s, .7, 3.4, 1.7, .6, -1);
    this.flames.commit();
    if (dt <= 0) return;
    const wake = this.wake(pos, dx, dy, dz, speed, dt), run = wake.run; if (!run) return;
    // Exhaust lies behind as a string of long, thin clouds that spread sideways. They are set at fixed distances along the
    // path and all drag alike, so the line stays closed; far away fewer and larger ones do.
    const far = Math.max(.3, this.detail(pos, big ? 16 : 11)), thick = Math.max(1, .95 / far), gap = Math.min(1.8, speed / 16) / far, vap = this.vapour;
    let at = wake.next;
    for (let i = 0; at < run && i < 40; i++, at += gap * spread(.8, 1.2)) {
      const d = ball(), drift = spread(.2, 1.2) * s, back = run - at + 2.5 * s, long = R() < .75;
      vap.add(pos.x - dx * back + d.x * .1, pos.y - dy * back + d.y * .1, pos.z - dz * back + d.z * .1, t - (run - at) / speed,
        vel.x * .07 + d.x * drift, vel.y * .07 + d.y * drift, vel.z * .07 + d.z * drift, spread(3.4, 4.8) * (big ? 1.3 : 1), spread(.8, 1.25) * s * thick, spread(.45, 1.2) * s, long ? JET : PUFF,
        0, 0, spread(.35, .6) * (long ? .8 : .4) / Math.sqrt(thick), HAZE, .9);
    }
    wake.next = Math.max(0, at - run);
    // Close to the nozzle it still burns.
    for (let i = whole(Math.max(run / 5, 10 * dt) * far); i > 0; i--) {
      const u = R(), back = run * u + 1.5 * s;
      vap.add(pos.x - dx * back, pos.y - dy * back, pos.z - dz * back, t - u * run / speed, vel.x * .3, vel.y * .3, vel.z * .3, spread(.08, .22), .5 * s, 2.5 * s, JET, 3.6, 9, .9, SMOKE, .15);
    }
  }

  rcs(pos, dir, vel, strength, dt) {
    if (strength <= .02 || dt <= 0) return;
    const t = this.time, far = this.detail(pos, 6);
    basis(dir);
    for (let i = whole((34 + 30 * strength) * far * dt); i > 0; i--) {
      const d = cone(.34, .8), v = spread(35, 85), a = R() * dt;
      this.vapour.add(pos.x + d.x * v * a, pos.y + d.y * v * a, pos.z + d.z * v * a, t - a, vel.x + d.x * v, vel.y + d.y * v, vel.z + d.z * v, spread(.14, .42), .16 + .18 * strength, spread(5, 12), JET, 3, .8, (.4 + .9 * strength) * spread(.6, 1.2), AIR, .9);
    }
  }

  shards(pos, vel, count, spread_, size, heat = 0, kind = DEBRIS.HULL) {
    const t = this.time, reach = Math.min(1.2, size * .5);
    for (let i = 0; i < count; i++) {
      const d = ball(), f = R(), s = size * (.12 + .95 * f * f * f), v = spread_ * (.12 + 1.1 * R()) * (1.25 - .7 * f);
      this.shard.add(pos.x + d.x * reach, pos.y + d.y * reach, pos.z + d.z * reach, vel.x + d.x * v, vel.y + d.y * v, vel.z + d.z * v, t, spread(35, 90), s,
        heat * (.45 + .75 * R()), spread(.3, 7) / (.4 + s * .5), R() < .3 && kind === DEBRIS.HULL ? DEBRIS.STEEL : kind);
    }
  }

  dust(pos, vel, size) {
    const t = this.time, q = this.detail(pos, size * 3), s = Math.max(.3, size), { x, y, z } = pos;
    for (let i = whole((9 + 5 * Math.sqrt(s)) * Math.max(.35, q)); i > 0; i--) {
      const d = ball(), v = s * spread(.8, 5) + 2;
      this.vapour.add(x + d.x * s * .3, y + d.y * s * .3, z + d.z * s * .3, t, vel.x + d.x * v, vel.y + d.y * v, vel.z + d.z * v, spread(1.6, 5), s * spread(.4, .9), s * spread(.6, 1.8), R() < .7 ? PUFF : WISP, 0, 0, spread(.9, 2.2), STONE, .94);
    }
    for (let i = whole((8 + 9 * s) * q); i > 0; i--) {
      const d = ball(), v = spread(3, 30);
      this.shard.add(x + d.x * s * .3, y + d.y * s * .3, z + d.z * s * .3, vel.x + d.x * v, vel.y + d.y * v, vel.z + d.z * v, t, spread(20, 60), s * spread(.05, .34), 0, spread(.5, 6), DEBRIS.ROCK);
    }
    for (let i = whole(10 * q); i > 0; i--) {
      const d = ball(), v = spread(10, 60);
      this.points.add(x, y, z, t, vel.x + d.x * v, vel.y + d.y * v, vel.z + d.z * v, spread(.15, .5), .025, 0, SPARK, 2.8, 12, 0, WHITE, 0);
    }
  }

  setProjectiles(list, count = list.length) {
    const s = this.shots; s.begin();
    for (let i = 0; i < count; i++) {
      const p = list[i], v = p.vel, sp = Math.hypot(v.x, v.y, v.z) || 1, dx = v.x / sp, dy = v.y / sp, dz = v.z / sp, run = Math.max(.6, sp * p.age), foe = p.side === 1;
      if (p.kind === 'pdc') s.add(p.pos, dx, dy, dz, Math.min(run, 9 + sp * .013), .06, .66, 26, foe ? 10.5 : 14.5, foe ? 4.2 : 6.5, 1);
      else if (p.kind === 'rail') {
        s.add(p.pos, dx, dy, dz, Math.min(run, 40 + sp * .03), .10, .75, 46, 52, 62, .7);
        s.add(p.pos, dx, dy, dz, Math.min(run, 260), .16, .55, 1.0, 1.5, 2.6, .5);
      } else if (p.kind === 'heavy') {
        s.add(p.pos, dx, dy, dz, Math.min(run, 5), .42, 1.3, 40, foe ? 17 : 21, foe ? 6 : 8, 1.6);
        s.add(p.pos, dx, dy, dz, Math.min(run, 34), .30, .7, 5, 1.7, .5, 1);
      } else s.add(p.pos, dx, dy, dz, Math.min(run, 9 + sp * .012), .13, .85, 34, foe ? 14 : 18.5, foe ? 5 : 7.5, 1.2);
    }
    s.commit();
  }

  createPlume(radius, color) { return this.plume.create(radius, color); }

  update(time, dt, camera) {
    if (time > this.shown) { this.plume.settle(); if (this.flames.drawn) { this.flames.begin(); this.flames.commit(); } }
    this.time = this.shown = time; frame.time.value = time;
    for (let i = this.wakes.length; i-- > 0;) if (time - this.wakes[i].time > .25) { this.wakes[i] = this.wakes[this.wakes.length - 1]; this.wakes.pop(); }
    if (camera) {
      const e = camera.matrixWorld.elements;
      if (this.hasEye && dt > 1e-4) {
        still.set(e[12] - eye.x, e[13] - eye.y, e[14] - eye.z).multiplyScalar(1 / dt);
        if (still.lengthSq() < 4e6) frame.camVel.value.copy(still); else frame.camVel.value.set(0, 0, 0);   // a cut, not a move
      }
      eye.set(e[12], e[13], e[14]); this.hasEye = true;
    }
    this.vapour.update(time); this.hot.update(time); this.points.update(time); this.volume.update(time); this.shard.update(time);
    this.light.update(time, camera);
  }

  clear() {
    this.vapour.clear(); this.hot.clear(); this.points.clear(); this.volume.clear(); this.shard.clear(); this.light.clear();
    this.shots.begin(); this.shots.commit(); this.flames.begin(); this.flames.commit(); this.plume.jetCount = 0;
    this.time = this.shown = 0; frame.time.value = 0; this.wakes.length = 0;
  }

  dispose() { for (const x of [this.vapour, this.hot, this.points, this.volume, this.shard, this.light, this.plume, this.shots, this.flames]) x.dispose(); }
}
