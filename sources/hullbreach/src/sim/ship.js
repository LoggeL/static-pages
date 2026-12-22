import * as THREE from 'three';
import { clamp, rng } from '../math.js';
import { buildClass } from '../ship/generate.js';
import { Hull } from '../ship/hull.js';
import { Body } from './body.js';
import { Compartments } from './rooms.js';
import { buildTurret } from '../ship/turrets.js';
import { Shield } from './shield.js';
import { lead, WEAPONS } from './weapons.js';

const V = () => new THREE.Vector3();
const a = V(), b = V(), c3 = V(), d = V(), e = V(), f = V(), q = new THREE.Quaternion();
const VMAX = { corvette: 170, destroyer: 130, cruiser: 100, carrier: 80, battleship: 72 };
export const GROUP_ORDER = ['heavy', 'rail', 'cannon', 'pdc'];
const SALVO = { pdc: 1, cannon: 2, rail: 1, heavy: 3 }, GUN = {};
for (const t of GROUP_ORDER) { const m = buildTurret(t); GUN[t] = { p: m.pivot, m: m.muzzles, tip: Math.max(...m.muzzles.map((x) => -x[2])) }; }

export class Ship {
  constructor(world, { classId, side, pos, quat, name, skill = .6, seed = 1 }) {
    this.world = world; this.cls = buildClass(classId); this.classId = classId; this.side = side; this.name = name; this.skill = skill; this.id = world.nextId++;
    this.rand = rng(seed * 7919 + this.id);
    this.hull = new Hull(this.cls, side, seed); this.body = new Body(this.hull, 0); this.body.ship = this; this.hull.bodies = [this.body];
    this.body.quat.copy(quat); this.body.pos.copy(pos); this.body.sync();
    this.power = 1; this.repairRate = .012; this.reserve = 1; this.dead = false; this.deadAt = 0; this.countdown = null;
    this.fn = { engine: 1, reactor: 1, bridge: 1, cic: 1, magazine: 1, sensors: 1, life: 1, medbay: 1, hangar: 1 };
    this.comp = new Compartments(this);
    this.input = { throttle: 0, yaw: 0, pitch: 0, roll: 0, strafe: 0, boost: false }; this.assist = true;
    this.vmax = VMAX[classId]; this.accelNow = 0; this.thrust = 0; this.rcs = V(); this.engineLeft = 1;
    this.player = false; this.manual = null; this.trigger = false; this.aim = V(); this.target = null; this.aimCell = -1;
    this.turrets = this.cls.mounts.map((m, i) => ({
      i, type: m.type, w: WEAPONS[m.type], m, cell: m.cell, yaw: m.pos[2] > this.cls.zMin + this.cls.length * .55 && m.type !== 'pdc' ? Math.PI : 0, pitch: .06, cool: this.rand() * 2, recoil: 0, alive: true,
      blocked: false, target: null, think: this.rand() * .3, aligned: false, err: V(), slot: 0, rest: m.pos[2] > this.cls.zMin + this.cls.length * .55 && m.type !== 'pdc' ? Math.PI : 0,
    }));
    this.groups = GROUP_ORDER.filter((t) => this.turrets.some((x) => x.type === t));
    this.ammo = { pdc: 9000, cannon: 900, rail: 160, heavy: 420, ...this.cls.spec.ammo }; this.ammoMax = { ...this.ammo };
    this.launchQ = []; this.launchT = 0; this.torpT = 0; this.launcher = 0;
    const n = this.cls.spec.fighters || 0; const bombers = Math.floor(n * .32);
    this.wing = n ? { stock: { interceptor: n - bombers, bomber: bombers }, max: n, order: 'attack', queue: [], timer: 0, out: 0 } : null;
    this.kills = 0; this.lostCrew = 0; this.crewMax = this.cls.spec.crew; this.fnT = 0; this.compT = this.rand() * .06; this.coolT = this.rand() * .2; this.hot = [];
    this.stats = { hits: 0, shots: 0, damage: 0, breaches: 0 }; this.cook = []; this.shield = new Shield(this);
  }

  get pos() { return this.body.pos; }
  get vel() { return this.body.vel; }
  get radius() { return this.body.radius; }
  forward(out) { return out.set(0, 0, -1).applyQuaternion(this.body.quat); }
  hullFraction() { return this.body.cells.length / this.hull.total; }
  /** 1 undamaged, 0 lost. A ship is done at about half its structure. */
  health() { return clamp((this.hullFraction() - .5) / .5); }

  localImpulse(J, p) { this.body.impulse(d.copy(J).applyQuaternion(this.body.quat), this.body.toWorld(p, e)); }
  casualties(n) { this.lostCrew += n; }
  onBreach(r) { this.stats.breaches++; this.world.emit('breach', { ship: this, room: r }); }

  functions() {
    const sum = {}, cnt = {}; for (const r of this.comp.rooms) { sum[r.type] = (sum[r.type] || 0) + (r.lost ? 0 : clamp((r.hp - .25) / .65) * (1 - r.shock)); cnt[r.type] = (cnt[r.type] || 0) + 1; }
    for (const k in this.fn) this.fn[k] = cnt[k] ? sum[k] / cnt[k] : 1;
    this.power = this.dead ? 0 : clamp(this.fn.reactor * 1.15);
    let on = 0, all = 0; for (const g of this.cls.engines) { all += g.r * g.r; if (this.hull.owner[g.cell] === this.body.slot) on += g.r * g.r; } this.engineLeft = on / all;
    this.crewNow = this.comp.crew(); this.repairRate = .02 * clamp(this.crewNow / this.crewMax + .1) * (this.player ? 1.2 : 1);
    if (this.dead) return;
    const reactor = this.comp.rooms.find((r) => r.type === 'reactor');
    if (this.countdown === null && (reactor.lost || reactor.hp < .42)) { this.countdown = 9; this.world.emit('reactor', { ship: this }); }
    const command = this.fn.bridge < .05 && this.fn.cic < .05 && this.groups.length && (this.comp.rooms.some((r) => r.type === 'cic') || this.classId === 'corvette');
    // without power for this long nobody gets the guns back
    if (this.power > .06) this.litAt = this.world.time; const dark = this.world.time - (this.litAt ?? this.world.time) > 22;
    if (this.hullFraction() < .5 || this.crewNow < this.crewMax * .1 || command || dark) this.world.killShip(this, this.hullFraction() < .5 ? 'break' : command ? 'command' : dark ? 'power' : 'crew');
  }

  step(dt) {
    const { world } = this; if (this.body.dead) { if (!this.dead) world.killShip(this, 'break'); return; }
    if ((this.fnT -= dt) <= 0) { this.fnT = .25; this.functions(); }
    if ((this.compT -= dt) <= 0) { this.compT += 1 / 15; this.comp.step(1 / 15); }
    if ((this.coolT -= dt) <= 0) { this.coolT += .25; if (this.hull.hot.length) this.hull.cool(.25); }
    for (let i = this.cook.length - 1; i >= 0; i--) if ((this.cook[i].t -= dt) <= 0) { const k = this.cook[i]; this.cook.splice(i, 1); world.cookOff(this, k); }
    this.shield.step(dt);
    if (this.dead) { this.thrust *= Math.exp(-dt); return; }
    if (this.countdown !== null) { this.countdown -= dt; if (this.countdown <= 0) { world.reactorBlast(this); return; } }
    this.fly(dt); this.gunnery(dt); this.launchers(dt);
  }

  fly(dt) {
    const B = this.body, i = this.input, drive = this.shield.gain('engine'), eng = this.engineLeft * (.15 + .85 * this.fn.engine) * (.2 + .8 * this.power), helm = (.35 + .65 * Math.max(this.fn.bridge, this.fn.cic * .8)) * (.4 + .6 * drive);
    const mr = clamp(this.cls.totalMass / B.mass, 1, 1.8), turn = this.cls.spec.turn * helm;
    b.copy(B.omega).applyQuaternion(q.copy(B.quat).conjugate());
    const acc = this.cls.spec.turn * 1.3 * dt * (.3 + .7 * this.power);
    a.set(clamp(i.pitch * turn - b.x, -acc, acc), clamp(-i.yaw * turn - b.y, -acc, acc), clamp(-i.roll * turn * 1.4 - b.z, -acc, acc));
    this.rcs.lerp(c3.copy(a).multiplyScalar(1 / (acc || 1)), .2);
    B.omega.add(a.applyQuaternion(B.quat));
    const A = this.cls.spec.accel * eng * mr * drive, fwd = this.forward(d), top = this.vmax * drive * (i.boost ? 1.6 : 1) * clamp(eng * 1.4, 0, 1);
    let acc1 = 0;
    if (this.assist) {
      c3.copy(fwd).multiplyScalar(i.throttle * top).sub(B.vel); const along = c3.dot(fwd);
      acc1 = clamp(along * 1.5, -A * .5, A * (i.boost ? 1.5 : 1));
      c3.addScaledVector(fwd, -along); const side = c3.length(), lim = A * .38; if (side > .01) B.vel.addScaledVector(c3, Math.min(1, lim * dt / side));
      if (i.strafe) B.vel.addScaledVector(e.set(1, 0, 0).applyQuaternion(B.quat), i.strafe * A * .5 * dt);
    } else acc1 = i.throttle * A * (i.throttle < 0 ? .5 : i.boost ? 1.5 : 1);
    B.vel.addScaledVector(fwd, acc1 * dt); this.accelNow = acc1;
    const want = A > .01 ? clamp(acc1 / this.cls.spec.accel, 0, 1.5) * .85 + (this.assist && i.throttle > 0 ? i.throttle * .25 * eng : 0) : 0;
    this.thrust += (want - this.thrust) * Math.min(1, dt * 3);
  }

  /** Mount pose in world space. */
  mountWorld(t, out) { return this.body.toWorld(a.set(...t.m.pos), out); }
  muzzle(t, k, out, dir) {
    const u = t.m.up, G = GUN[t.type], o = G.m[k % G.m.length], cy = Math.cos(t.yaw), sy = Math.sin(t.yaw), cp = Math.cos(t.pitch), sp = Math.sin(t.pitch);
    const yaw = (x, y, z, to) => to.set((cy * x + sy * z) * u, y * u, -sy * x + cy * z);
    yaw(0, sp, -cp, dir);
    yaw(G.p[0] + o[0], G.p[1] + cp * o[1] - sp * o[2], G.p[2] + sp * o[1] + cp * o[2], out).add(c3.set(t.m.pos[0], t.m.pos[1], t.m.pos[2]));
    this.body.toWorld(out, out); this.body.dirWorld(dir, dir); return out;
  }

  clear(t) {  // own superstructure in the line of fire?
    const u = t.m.up, G = GUN[t.type], cy = Math.cos(t.yaw), sy = Math.sin(t.yaw), cp = Math.cos(t.pitch), sp = Math.sin(t.pitch);
    const x = -sy * cp * u, y = sp * u, z = -cy * cp, X = t.m.pos[0] + sy * G.p[2] * u, Y = t.m.pos[1] + G.p[1] * u, Z = t.m.pos[2] + cy * G.p[2], p = [0, 0, 0], own = this.hull.owner;
    for (let s = G.tip * .8; s < 150; s += 3.1) { p[0] = X + x * s; p[1] = Y + y * s; p[2] = Z + z * s; const c = this.cls.cellAt(p); if (c >= 0 && own[c] === this.body.slot && this.cls.inside(p[0], p[1], p[2], -.3)) return false; }
    return true;
  }

  gunnery(dt) {
    const { world } = this, slot = this.body.slot, ready = (.25 + .75 * this.power) * this.shield.gain('weapon'), ctl = .4 + .6 * Math.max(this.fn.cic, this.fn.sensors * .7);
    const tgt = this.target && !this.target.gone ? this.target : null;
    for (const t of this.turrets) {
      if (!t.alive) continue;
      if (this.hull.owner[t.cell] !== slot) { t.alive = false; world.emit('turretLost', { ship: this, t }); continue; }
      t.cool -= dt * ready; t.recoil *= Math.exp(-dt * (t.type === 'heavy' ? 2.2 : 5));
      const w = t.w; this.mountWorld(t, b); let fire = false, has = false;
      if ((t.think -= dt) <= 0) {
        t.think = .22 + this.rand() * .12; t.blocked = !this.clear(t);
        if (t.type === 'pdc') t.target = world.pdcTarget(this, t, b);
        const k = (1 - this.skill) * (t.type === 'pdc' ? .011 : .0085) + (1 - ctl) * .012; t.err.set((this.rand() - .5) * k, (this.rand() - .5) * k, (this.rand() - .5) * k);
      }
      if (t.type === 'pdc') {
        const x = t.target; if (x && !x.gone) { lead(b, this.vel, x.pos, x.vel, w.speed, f); has = true; fire = f.distanceTo(b) < w.range * 1.05; }
      } else if (this.player && this.manual === t.type) { f.copy(this.aim); has = true; fire = this.trigger; }
      else if (tgt && tgt.pos.distanceTo(b) < w.range) { world.aimAt(this, tgt, e); lead(b, this.vel, e, tgt.vel, w.speed, f); has = true; fire = !this.holdFire; }
      let yaw = t.rest, pitch = .06;
      if (has) {
        e.copy(f).sub(b).normalize(); if (!(this.player && this.manual === t.type)) e.add(t.err).normalize();
        this.body.dirLocal(e, e); const u = t.m.up; yaw = Math.atan2(-e.x * u, -e.z); pitch = Math.asin(clamp(e.y * u, -1, 1));
      }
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
  }

  /** Queue a missile salvo. */
  salvo(target, n) {
    let k = 0; const live = this.cls.missiles.filter((m) => this.hull.owner[m.cell] === this.body.slot);
    if (!live.length) return 0;
    while (k < n && this.ammo.missile - this.launchQ.length > 0) { this.launchQ.push({ target, m: live[this.launcher++ % live.length] }); k++; }
    return k;
  }

  torpedo(target) {
    if (this.torpT > 0 || this.ammo.torpedo <= 0) return false;
    const live = this.cls.tubes.filter((m) => this.hull.owner[m.cell] === this.body.slot); if (!live.length) return false;
    const m = live[this.launcher++ % live.length]; this.ammo.torpedo--; this.torpT = WEAPONS.torpedo.reload; this.launch('torpedo', m, target); return true;
  }

  launch(kind, m, target) {
    this.body.toWorld(a.set(...m.pos), b); this.body.dirWorld(a.set(...m.dir), d);
    this.world.missile(this, kind, b, d, this.body.velAt(b, e).addScaledVector(d, kind === 'torpedo' ? 45 : 38), target);
  }

  launchers(dt) {
    this.launchT -= dt; this.torpT -= dt * (.3 + .7 * this.power) * this.shield.gain('weapon');
    if (this.launchQ.length && this.launchT <= 0) { this.launchT = WEAPONS.missile.reload; const x = this.launchQ.shift(); if (this.hull.owner[x.m.cell] === this.body.slot && this.ammo.missile > 0) { this.ammo.missile--; this.launch('missile', x.m, x.target); } }
    const w = this.wing; if (!w) return;
    w.timer -= dt; if (w.queue.length && w.timer <= 0) {
      const live = this.cls.hangars.filter((h) => { const r = this.comp.rooms[h.room]; return !r.lost && r.hp > .35; }); if (!live.length) { w.queue.length = 0; return; }
      const type = w.queue.shift(); if (w.stock[type] <= 0) return; w.stock[type]--; w.timer = 1.5 / live.length; const h = live[this.launcher++ % live.length];
      this.body.toWorld(a.set(...h.inner), b); this.body.dirWorld(a.set(...h.dir), d); this.world.spawnCraft(this, type, b, d, h);
    }
  }

  launchWing(n) { const w = this.wing; if (!w) return 0; let k = 0; const left = { ...w.stock }; for (const t of w.queue) left[t]--; while (k < n) { const t = left.interceptor > 0 && (k % 3 !== 2 || left.bomber <= 0) ? 'interceptor' : left.bomber > 0 ? 'bomber' : null; if (!t) break; left[t]--; w.queue.push(t); k++; } return k; }
}
