import * as THREE from 'three';
import { clamp, rng } from '../math.js';
import { buildClass } from '../ship/generate.js';
import { Hull } from '../ship/hull.js';
import { Body } from './body.js';
import { Compartments } from './rooms.js';
import { GROUP_ORDER, GUNNERY } from './gunnery.js';
import { Shield } from './shield.js';
import { STATION } from './station.js';
import { WEAPONS } from './weapons.js';

const V = () => new THREE.Vector3();
const a = V(), b = V(), c3 = V(), d = V(), e = V(), q = new THREE.Quaternion();

/** Upgrades from a campaign, all factors. */
const MODS = { armor: 1, shield: 1, engine: 1, reload: 1, repair: 1, missiles: 1, torpedoes: 1, marines: 1 };

/** Hull left (as shown to the player) below which a ship without bridge and combat centre is lost. */
const HEADLESS = .35;
const wrecked = (l) => { for (const r of l) if (!r.lost && r.hp > .28) return false; return true; };

export class Ship {
  /** opt may hold more than what is used here; the whole object stays in ship.opt. */
  constructor(world, opt) {
    const { classId, side, pos, quat, name, skill = .6, seed = 1 } = opt; this.opt = opt; this.mods = { ...MODS, ...opt.mods };
    this.world = world; this.cls = buildClass(classId); this.classId = classId; this.side = side; this.name = name; this.skill = skill; this.id = world.nextId++;
    this.rand = rng(seed * 7919 + this.id);
    this.hull = new Hull(this.cls, side, seed); this.body = new Body(this.hull, 0); this.body.ship = this; this.hull.bodies = [this.body]; this.hull.armor = this.mods.armor;
    this.body.quat.copy(quat); this.body.pos.copy(pos); this.body.sync();
    this.power = 1; this.repairRate = .012; this.reserve = 1; this.dead = false; this.deadAt = 0; this.countdown = null; this.headless = 0; this.dark = false;
    this.fn = { engine: 1, reactor: 1, bridge: 1, cic: 1, magazine: 1, sensors: 1, life: 1, medbay: 1, hangar: 1, workshop: 1 };
    this.comp = new Compartments(this); this.has = {}; for (const r of this.comp.rooms) (this.has[r.type] ||= []).push(r); this.failing = null;   // rooms by type; many ships lack some types
    this.input = { throttle: 0, yaw: 0, pitch: 0, roll: 0, strafe: 0, boost: false }; this.assist = true;
    this.accel = (this.cls.spec.accel || 0) * this.mods.engine; this.turn = (this.cls.spec.turn || 0) * this.mods.engine; this.vmax = (this.cls.spec.vmax || 0) * this.mods.engine; this.fixed = !!this.cls.spec.station; this.service = this.cls.spec.service || null; this.served = null; this.care = null; this.anchor = null; if (this.fixed) this.moor(); this.noncombat = !!this.cls.spec.noncombat; this.accelNow = 0; this.thrust = 0; this.rcs = V(); this.engineLeft = 1;
    this.player = false; this.manual = null; this.trigger = false; this.aim = V(); this.target = null; this.aimCell = -1;
    this.turrets = this.cls.mounts.map((m, i) => ({
      i, type: m.type, w: WEAPONS[m.type], m, cell: m.cell, yaw: m.pos[2] > this.cls.zMin + this.cls.length * .55 && m.type !== 'pdc' ? Math.PI : 0, pitch: .06, cool: this.rand() * 2, recoil: 0, alive: true,
      blocked: false, target: null, think: this.rand() * .3, aligned: false, err: V(), slot: 0, rest: m.pos[2] > this.cls.zMin + this.cls.length * .55 && m.type !== 'pdc' ? Math.PI : 0,
    }));
    this.groups = GROUP_ORDER.filter((t) => this.turrets.some((x) => x.type === t));
    const guns = (t) => this.turrets.filter((x) => x.type === t).length; this.ammo = { pdc: 9000, cannon: Math.max(900, 240 * guns('cannon')), rail: Math.max(160, 48 * guns('rail')), heavy: Math.max(420, 180 * guns('heavy')), missile: 0, torpedo: 0, ...this.cls.spec.ammo }; this.ammo.missile = Math.round(this.ammo.missile * this.mods.missiles); this.ammo.torpedo = Math.round(this.ammo.torpedo * this.mods.torpedoes); this.ammoMax = { ...this.ammo };
    this.launchQ = []; this.launchT = 0; this.torpT = 0; this.launcher = 0;
    const n = this.cls.spec.fighters || 0; const bombers = Math.floor(n * .32);
    this.wing = n ? { stock: { interceptor: n - bombers, bomber: bombers }, max: n, order: 'attack', queue: [], timer: 0, out: 0 } : null;
    this.kills = 0; this.lostCrew = 0; this.crewMax = this.cls.spec.crew || 0; this.fnT = 0; this.compT = this.rand() * .06; this.coolT = this.rand() * .2; this.hot = [];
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
    const { has } = this; for (const k in this.fn) { const l = has[k]; let sum = 0; if (l) for (const r of l) sum += r.lost ? 0 : clamp((r.hp - .25) / .65) * (1 - r.shock); this.fn[k] = l ? sum / l.length : 1; }
    this.power = this.dead ? 0 : clamp(this.fn.reactor * 1.15);
    let on = 0, all = 0; for (const g of this.cls.engines) { all += g.r * g.r; if (this.hull.owner[g.cell] === this.body.slot) on += g.r * g.r; } this.engineLeft = all ? on / all : 1;
    this.crewNow = this.comp.crew(); this.repairRate = .02 * clamp(this.crewNow / (this.crewMax || 1) + .1) * (this.player ? 1.2 : 1) * this.mods.repair;
    if (has.tank) for (const r of has.tank) if (!r.cooked && (r.lost || r.hp < .62)) this.world.lightTank(this, r, .3 + this.rand() * 1.4);
    if (this.dead) return;
    if (this.countdown === null && has.reactor) for (const r of has.reactor) if (r.lost || r.hp < .42) { this.countdown = 9; this.failing = r; this.world.emit('reactor', { ship: this }); break; }
    // Nobody left who gives orders. A warship steers from the engine room when bridge and combat centre are destroyed (shaken is not enough), but only as long as enough of the hull
    // that counts still stands. A station falls with its centre, an unarmed ship with its bridge
    let command = false; if (has.cic && !this.fixed) { const lost = wrecked(has.cic) && (!has.bridge || wrecked(has.bridge)); if (lost && !this.headless) this.world.emit('headless', { ship: this }); this.headless = lost ? this.headless || this.world.time : 0; command = lost && this.world.time - this.headless > 8 && this.health() < HEADLESS; }
    else command = has.cic ? this.fn.cic < .05 && (!has.bridge || this.fn.bridge < .05) : this.noncombat && !!has.bridge && this.fn.bridge < .05;
    // without power for this long nobody gets the guns back
    if (this.power > .06) { this.litAt = this.world.time; this.dark = false; } const out = this.world.time - (this.litAt ?? this.world.time), dark = out > 22; if (out > 6 && !this.dark) { this.dark = true; this.world.emit('dark', { ship: this, t: 16 }); }
    if (this.hullFraction() < .5 || this.crewNow < this.crewMax * .1 || command || dark) this.world.killShip(this, this.hullFraction() < .5 ? 'break' : command ? 'command' : dark ? 'power' : 'crew');
  }

  step(dt) {
    const { world } = this; if (this.body.dead) { if (!this.dead) world.killShip(this, 'break'); return; }
    if ((this.fnT -= dt) <= 0) { this.fnT = .25; this.functions(); }
    if ((this.compT -= dt) <= 0) { this.compT += 1 / 15; this.comp.step(1 / 15); }
    if ((this.coolT -= dt) <= 0) { this.coolT += .05; this.hull.cool(.05); }
    for (let i = this.cook.length - 1; i >= 0; i--) if ((this.cook[i].t -= dt) <= 0) { const k = this.cook[i]; this.cook.splice(i, 1); world.cookOff(this, k); }
    this.shield.step(dt);
    if (this.dead) { this.thrust *= Math.exp(-dt); return; }
    if (this.countdown !== null) { this.countdown -= dt; if (this.countdown <= 0) { world.reactorBlast(this); return; } }
    if (this.anchor) this.keep(dt); else this.fly(dt); this.gunnery(dt); this.launchers(dt);
  }

  fly(dt) {
    const B = this.body, i = this.input, drive = this.shield.gain('engine'), eng = this.engineLeft * (.15 + .85 * this.fn.engine) * (.2 + .8 * this.power), helm = (.35 + .65 * Math.max(this.fn.bridge, this.fn.cic * .8)) * (.4 + .6 * drive);
    const mr = clamp(this.cls.totalMass / B.mass, 1, 1.8), turn = this.turn * helm;
    b.copy(B.omega).applyQuaternion(q.copy(B.quat).conjugate());
    const acc = this.turn * 1.3 * dt * (.3 + .7 * this.power);
    a.set(clamp(i.pitch * turn - b.x, -acc, acc), clamp(-i.yaw * turn - b.y, -acc, acc), clamp(-i.roll * turn * 1.4 - b.z, -acc, acc));
    this.rcs.lerp(c3.copy(a).multiplyScalar(1 / (acc || 1)), .2);
    B.omega.add(a.applyQuaternion(B.quat));
    const A = this.accel * eng * mr * drive, fwd = this.forward(d), top = this.vmax * drive * (i.boost ? 1.6 : 1) * clamp(eng * 1.4, 0, 1);
    let acc1 = 0;
    if (this.assist) {
      c3.copy(fwd).multiplyScalar(i.throttle * top).sub(B.vel); const along = c3.dot(fwd);
      // faster than the engines allow for (a long turn under full thrust adds up): the thrusters take the drift out before the main engine adds more
      const over = clamp((B.vel.length() / Math.max(top, 20) - 1.05) * 2);
      acc1 = clamp(along * 1.5, -A * .5, A * (i.boost ? 1.5 : 1) * (1 - .8 * over));
      c3.addScaledVector(fwd, -along); const side = c3.length(), lim = A * (.38 + .5 * over); if (side > .01) B.vel.addScaledVector(c3, Math.min(1, lim * dt / side));
      if (i.strafe) B.vel.addScaledVector(e.set(1, 0, 0).applyQuaternion(B.quat), i.strafe * A * .5 * dt);
    } else acc1 = i.throttle * A * (i.throttle < 0 ? .5 : i.boost ? 1.5 : 1);
    B.vel.addScaledVector(fwd, acc1 * dt); this.accelNow = acc1;
    const want = A > .01 ? clamp(acc1 / this.accel, 0, 1.5) * .85 + (this.assist && i.throttle > 0 ? i.throttle * .25 * eng : 0) : 0;
    this.thrust += (want - this.thrust) * Math.min(1, dt * 3);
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
Object.assign(Ship.prototype, GUNNERY, STATION);
export { GROUP_ORDER };
