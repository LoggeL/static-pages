import * as THREE from 'three';
import { clamp } from '../math.js';

const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V();

/** Fastest approach in m/s at which cranes and hoses still take hold; once connected they follow a little longer. */
export const DOCK_SPEED = 25;
const HOLD_SPEED = 32, TICK = .25, FULL = 60;   // FULL: seconds for a complete load of ammunition at rearm 1

const GUNS = new Set(['pdc', 'cannon', 'rail', 'heavy', 'beam']);

/** How much a class can hurt somebody, for the choice of targets. */
export function menace(cls) {
  if (cls.menace === undefined) { let m = cls.missiles.length * .25 + cls.tubes.length * 2 + (cls.spec.fighters || 0) * .4; for (const t of cls.mounts) m += { heavy: 6, rail: 4, cannon: 2, beam: 14, pdc: .15 }[t.type] || 0; cls.menace = m; }
  return cls.menace;
}

/** Station-keeping, services and tanks. Mixed into Ship.prototype. */
export const STATION = {
  /** The present pose becomes the place the station holds. */
  moor() { this.anchor = { pos: this.body.origin.clone(), quat: this.body.quat.clone() }; if (this.body.heft === 1) { this.body.heft = 6; this.body.refresh(); } },
  /** From here on it is a wreck like any other. */
  unmoor() { if (!this.anchor) return; this.anchor = null; this.body.heft = 1; if (!this.body.dead) this.body.refresh(); },

  /** Thrusters pull the hull back to its anchor: heavy, critically damped, asleep when there is nothing to do. */
  keep(dt) {
    const B = this.body, A = this.anchor, W = .22, pw = .3 + .7 * this.power;
    a.copy(B.com).applyQuaternion(A.quat).add(A.pos).sub(B.pos);
    if (a.lengthSq() < 1e-6 && B.vel.lengthSq() < 1e-7) B.vel.set(0, 0, 0);
    else { b.copy(a).multiplyScalar(W * W).addScaledVector(B.vel, -2 * W); const l = b.length(), lim = 3 * pw; B.vel.addScaledVector(b, dt * (l > lim ? lim / l : 1)); }
    q.copy(B.quat).conjugate().premultiply(A.quat); const s = q.w < 0 ? -2 : 2; a.set(q.x * s, q.y * s, q.z * s);
    if (a.lengthSq() < 1e-9 && B.omega.lengthSq() < 1e-10) { B.omega.set(0, 0, 0); this.rcs.set(0, 0, 0); return; }
    b.copy(a).multiplyScalar(W * W).addScaledVector(B.omega, -2 * W); const l = b.length(), lim = .012 * pw; if (l > lim) b.multiplyScalar(lim / l);
    B.omega.addScaledVector(b, dt); this.rcs.lerp(B.dirLocal(b, c).multiplyScalar(1 / lim), .05);
  },

  /** 0 to 1: what cranes and workshops of a station still manage. */
  works() {
    if (!this.service || this.dead || this.power < .15) return 0; const { cls, hull } = this;
    if (!cls.dockCells) cls.dockCells = (cls.docks || []).map((d) => { let best = -1, bd = 1e9; const l = [0, 0, 0]; for (const k of cls.cells) { hull.localCentre(k, l); const D = (l[0] - d.pos[0]) ** 2 + (l[1] - d.pos[1]) ** 2 + (l[2] - d.pos[2]) ** 2; if (D < bd) { bd = D; best = k; } } return best; });
    let up = 0; for (const k of cls.dockCells) if (hull.owner[k] === this.body.slot) up++;
    return this.fn.workshop * (cls.dockCells.length ? .3 + .7 * up / cls.dockCells.length : 1) * clamp(this.power * 1.2) * clamp((this.hullFraction() - .5) * 4);
  },
  /** Distance from centre to centre at which the station reaches a ship. */
  reach() { return Math.max(this.service?.radius || 0, this.radius + 150); },

  /** What stands between a ship and the help of this station: 'ok', 'fast', 'far' or 'off' (nothing to expect here). */
  serviceState(ship, hold = 1) {
    if (!this.service || this.dead || ship === this || ship.fixed || ship.dead || ship.side !== this.side || this.works() < .08) return 'off';
    if (ship.pos.distanceToSquared(this.pos) > (this.reach() * (hold > 1 ? 1.08 : 1)) ** 2) return 'far';
    return ship.vel.distanceToSquared(this.vel) > (hold > 1 ? HOLD_SPEED : DOCK_SPEED) ** 2 ? 'fast' : 'ok';
  },
  /** Would the station serve this ship at its present place and speed? */
  canServe(ship) { return this.serviceState(ship) === 'ok'; },

  /** Fill level of all magazines, 0 to 1. */
  ammoLevel() { let s = 0, n = 0; for (const k in this.ammoMax) if (this.ammoMax[k] > 0 && (!GUNS.has(k) || this.groups.includes(k))) { s += clamp(this.ammo[k] / this.ammoMax[k]); n++; } return n ? s / n : 1; },
};
const q = new THREE.Quaternion();

/** Repairs, rearms and recharges ships next to a station. Runs a few times per second as part of world.systems. */
export class Services {
  constructor(world) { this.world = world; this.t = 0; }

  step(dt) {
    if ((this.t -= dt) > 0) return; this.t += TICK; const { ships } = this.world; let any = false; for (const s of ships) if (s.service) { any = true; break; } if (!any) return;
    for (const ship of ships) {
      if (ship.fixed) continue; let st = ship.served; if (st && st.serviceState(ship, 2) !== 'ok') st = null;
      if (!st) for (const s of ships) if (s.service && s.canServe(ship)) { st = s; break; }
      if (st !== ship.served) { if (ship.served) this.world.emit('dock', { ship, station: ship.served, on: false }); ship.served = st; if (st) { ship.care ||= { mending: 0, ammo: 0 }; this.world.emit('dock', { ship, station: st, on: true }); } }
      if (st) this.serve(st, ship, TICK);
    }
  }

  serve(st, ship, dt) {
    const k = st.works(), R = k * (st.service.repair ?? 1), A = k * (st.service.rearm ?? 1), care = ship.care, S = ship.shield, { comp, hull } = ship; care.mending = Math.max(0, care.mending - dt);
    if (R > 0) {
      for (const r of comp.rooms) { if (r.lost || r.type === 'hangar') continue; if (r.shock > 0) { r.shock = Math.max(0, r.shock - .06 * R * dt); care.mending = 1; } if (r.fire > 0) { r.fire = Math.max(0, r.fire - .2 * R * dt); care.mending = 1; } if (!r.breach && !r.vent && r.p < 101) r.p = Math.min(101, r.p + 5 * R * dt); }
      ship.reserve = Math.min(1, ship.reserve + .02 * R * dt);
      const l = hull.mend(ship.body, Math.max(1, Math.round(26 * R)), 24); if (l.length) { comp.touchCells(l); care.mending = 1; }
      for (let i = 0; i < 4; i++) { if (S.down[i] > 0) S.down[i] = Math.max(.01, S.down[i] - dt * .8 * R); else if (S.cap && S.q[i] < 1) S.q[i] = Math.min(1, S.q[i] + dt * S.regen / S.cap * 1.3 * R); }
    }
    if (A > 0) { const rest = ship.restock ||= {}; for (const n in ship.ammoMax) { const max = ship.ammoMax[n]; if (!(ship.ammo[n] < max)) { rest[n] = 0; continue; } const x = (rest[n] || 0) + max * A * dt / FULL, i = Math.floor(x); rest[n] = x - i; ship.ammo[n] = Math.min(max, ship.ammo[n] + i); } }
    care.ammo = ship.ammoLevel();
  }
}

/** Runs a station: fire control, shields, missiles and fighters, never moves. Same interface as Captain in ai.js. */
export class StationCaptain {
  constructor(ship) { this.ship = ship; this.t = ship.rand() * .5; this.mt = 5 + ship.rand() * 6; this.tt = 8 + ship.rand() * 8; this.wt = 2 + ship.rand() * 4; this.foes = []; this.load = [0, 0, 0, 0]; this.sum = 4; this.level = 0; this.calm = 0; ship.alarm = { level: 0, foe: null, at: -999 }; }

  step(dt) {
    const s = this.ship; if (s.dead) return;
    if ((this.t -= dt) <= 0) { this.t += .5; this.think(); }
    this.mt -= dt; this.tt -= dt; this.wt -= dt; const t = s.target; if (!t || t.gone) return; const dist = t.pos.distanceTo(s.pos);
    if (this.mt <= 0) { this.mt = 11 + s.rand() * 10 - s.skill * 4; const x = this.weakest() || t; if (x.pos.distanceTo(s.pos) < 6000) s.salvo(x, s.cls.spec.salvoAI ?? s.cls.spec.salvo ?? 6); }
    if (this.tt <= 0) { this.tt = 3; const S = t.shield, i = S.facing(s.pos); if (dist < 3200 && (!S.up(i) || S.q[i] < .3) && s.torpedo(t)) this.tt = 9 + s.rand() * 8; }
    if (s.wing && this.wt <= 0) { this.wt = 11; if (dist < 6500) { let out = 0; for (const x of s.world.craft) if (x.home === s && !x.gone) out++; const n = Math.min(4, (s.cls.spec.wingOut ?? 12) - out); if (n > 0) s.launchWing(n); } }
  }

  /** A missile volley is worth most where a shield is already open. */
  weakest() { const s = this.ship; for (const x of this.foes) { const S = x.shield, i = S.facing(s.pos); if (!x.fixed && (!S.up(i) || S.q[i] < .3)) return x; } return null; }

  think() {
    const s = this.ship, w = s.world, foes = this.foes; foes.length = 0;
    for (const x of w.ships) if (x.side !== s.side && !x.dead) { const d = x.pos.distanceTo(s.pos); if (d > 7500) continue; x.stationRank = d / (1 + menace(x.cls) / 45) * (x === s.target ? .8 : 1) * (.6 + .4 * x.health()); foes.push(x); }
    foes.sort((x, y) => x.stationRank - y.stationRank); const foe = foes[0] || null; if (foe !== s.target) { s.target = foe; s.aimCell = -1; } else if (s.rand() < .1) s.aimCell = -1;
    // guns that cannot see the main target take the next one they can; gunnery.js uses t.prey when it is set
    for (const t of s.turrets) { if (!t.alive || t.type === 'pdc') continue; if (t.blocked || !t.prey || t.prey.gone || !foes.includes(t.prey)) { const i = t.blocked && t.prey ? foes.indexOf(t.prey) + 1 : 0; t.prey = foes[i % Math.min(foes.length || 1, 4)] || null; } else if (t.prey !== foe && s.rand() < .08) t.prey = foe; }
    this.energy(foe); this.watch(foe);
    if (s.wing) { let near = false; for (const x of w.craft) if (x.side !== s.side && !x.gone && x.pos.distanceToSquared(s.pos) < 6.8e6) { near = true; break; } s.wing.order = !near && foe && foe.pos.distanceTo(s.pos) < 5000 ? 'attack' : 'defend'; }
  }

  /** Engines need nothing here, so shields and guns share everything. The side under the heaviest guns is reinforced. */
  energy(foe) {
    const s = this.ship, S = s.shield, L = this.load; S.focus = -1; if (!foe || s.skill < .35) { S.set(3, 0, 3); return; }
    L.fill(0); let all = 0; for (const x of this.foes) { const m = (1 + menace(x.cls)) * clamp(1.5 - x.pos.distanceTo(s.pos) / 4000); L[S.facing(x.pos)] += m; all += m; }
    let k = 0, low = 1; for (let i = 0; i < 4; i++) { if (L[i] > L[k]) k = i; if (L[i] > all * .15) low = Math.min(low, S.down[i] > 0 ? 0 : S.q[i]); }
    if (all && L[k] > all * .55 && S.q[k] < .9) S.focus = k;
    if (low < .4) S.set(4, 0, 2); else if (low > .8 && all) S.set(2, 0, 4); else S.set(3, 0, 3);
  }

  /** Calls for help: 1 under fire, 2 a shield side is gone, 3 close to the end. ship.alarm keeps the last call for the captains around. */
  watch(foe) {
    const s = this.ship, S = s.shield, sum = S.q[0] + S.q[1] + S.q[2] + S.q[3] + s.hullFraction() * 40, hit = sum < this.sum - .015; this.sum = sum;
    if (hit) this.calm = 0; else if ((this.calm += .5) > 45) this.level = 0;
    const l = s.countdown !== null || s.health() < .45 ? 3 : hit && S.down.some((x) => x > 0) ? 2 : hit ? 1 : 0; if (hit && foe) { s.alarm.at = s.world.time; s.alarm.foe = foe; }
    if (l > this.level) { this.level = l; s.alarm.level = l; s.world.emit('distress', { ship: s, foe, level: l }); } else if (!this.level) s.alarm.level = 0;
  }
}
