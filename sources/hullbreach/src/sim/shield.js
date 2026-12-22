import * as THREE from 'three';

/** Sides of the ship in the order used everywhere: bow, stern, port, starboard. */
export const SIDES = ['Bug', 'Heck', 'Backbord', 'Steuerbord'];
export const PIPS = 6, PIP_MAX = 4;
/** What 0 to 4 points of energy do. Two points each is the neutral setting. */
export const GAIN = { shield: [0, .5, 1, 1.6, 2.3], engine: [.55, .8, 1, 1.18, 1.35], weapon: [.5, .78, 1, 1.22, 1.45] };
/** Charge a hit takes out of the side it meets. Missiles are the shield breakers. */
export const DRAIN = { pdc: 2.5, gun: 5, cannon: 60, heavy: 170, rail: 120, missile: 310, torpedo: 560 };
const DOWN = 9, FOCUS_CAP = 1.4;

const share = new Float64Array(4);
const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();

/** Four independent shield sides around one ship, fed by the reactor. */
export class Shield {
  constructor(ship) {
    this.ship = ship; this.cap = (ship.cls.spec.shield ?? 1000) * ship.mods.shield; this.regen = this.cap / 26; this.q = this.cap ? [1, 1, 1, 1] : [0, 0, 0, 0]; this.down = [0, 0, 0, 0]; this.focus = -1;
    this.pips = { shield: 2, engine: 2, weapon: 2 };
    // ellipsoid that just encloses the undamaged hull
    const B = ship.body, h = B.half, l = [0, 0, 0]; this.mid = B.mid.clone(); let k = 1;
    for (const c of B.surface) { ship.hull.localCentre(c, l); k = Math.max(k, Math.hypot((Math.abs(l[0] - B.mid.x) + 2) / h.x, (Math.abs(l[1] - B.mid.y) + 1.6) / h.y, (Math.abs(l[2] - B.mid.z) + 2) / h.z)); }
    this.axes = h.clone().multiplyScalar(k).addScalar(5); this.radius = Math.max(this.axes.x, this.axes.y, this.axes.z) + this.mid.distanceTo(B.com) + 20;   // around the centre of mass, which wanders with damage
  }

  /** Side that faces a direction given in the ship frame, pointing away from the hull. */
  sideOf(x, z) { return Math.abs(z) >= Math.abs(x) ? (z < 0 ? 0 : 1) : (x < 0 ? 2 : 3); }
  /** Side of this ship that looks at a point in space. */
  facing(p) { const B = this.ship.body; B.dirLocal(a.copy(p).sub(B.pos), a); return this.sideOf(a.x, a.z); }
  up(i) { return this.down[i] <= 0 && this.q[i] > 0; }

  gain(k) { return GAIN[k][this.pips[k]]; }

  /** Move one point of energy to a system. The fuller of the other two pays, `keep` breaks ties. */
  boost(k) {
    const p = this.pips; if (p[k] >= PIP_MAX) return false;
    const [x, y] = Object.keys(p).filter((n) => n !== k).sort((m, n) => p[n] - p[m] || (m === this.lastPaid ? 1 : -1)); void y; if (!p[x]) return false;
    p[x]--; p[k]++; this.lastPaid = x; return true;
  }
  even() { this.pips.shield = this.pips.engine = this.pips.weapon = 2; }
  set(shield, engine, weapon) { this.pips.shield = shield; this.pips.engine = engine; this.pips.weapon = weapon; }

  step(dt) {
    if (!this.cap) return;   // a class without generators
    const { ship, q, down } = this, live = ship.dead ? 0 : ship.power * (.3 + .7 * Math.min(1, (ship.crewNow ?? ship.crewMax) / (ship.crewMax || 1)));   // somebody has to run the generators
    if (!live) { for (let i = 0; i < 4; i++) q[i] = Math.max(0, q[i] - dt * .5); return; }
    const f = this.focus, g = this.gain('shield'), own = f < 0 ? 1 : FOCUS_CAP;
    for (let i = 0; i < 4; i++) if (down[i] > 0) { if (g > 0) down[i] -= dt * live * (.6 + .4 * g) * (f === i ? 1.35 : 1); if (down[i] <= 0) { down[i] = 0; q[i] = .12; ship.world.emit('shieldUp', { ship, side: i }); } }
    // a chosen side draws charge from the other three
    if (f >= 0 && !down[f]) for (let i = 0; i < 4; i++) if (i !== f && !down[i] && q[i] > .4 && q[f] < FOCUS_CAP) { const m = Math.min(dt * .05, q[i] - .4, FOCUS_CAP - q[f]); q[i] -= m; q[f] += m * .9; }
    if (!g) { for (let i = 0; i < 4; i++) if (q[i] > .35) q[i] -= dt * .025; return; }
    let need = 0; const w = share; w[0] = w[1] = w[2] = w[3] = 0; for (let i = 0; i < 4; i++) if (!down[i] && q[i] < (i === f ? own : 1)) need += (w[i] = f < 0 ? 1 : i === f ? 6 : .7);
    if (need) for (let i = 0; i < 4; i++) if (w[i]) q[i] = Math.min(i === f ? own : 1, q[i] + dt * this.regen / this.cap * g * live * w[i] / need);
    for (let i = 0; i < 4; i++) if (q[i] > (i === f ? own : 1)) q[i] = Math.max(i === f ? own : 1, q[i] - dt * .03);
  }

  /** Point where a path enters the shield, or null when it stays outside, starts inside or meets a broken side. */
  enter(from, to) {
    const B = this.ship.body; B.toLocal(from, a); B.toLocal(to, b); const A = this.axes; d.copy(b).sub(a); a.sub(this.mid);
    const px = a.x / A.x, py = a.y / A.y, pz = a.z / A.z, dx = d.x / A.x, dy = d.y / A.y, dz = d.z / A.z, C = px * px + py * py + pz * pz - 1; if (C <= 0) return null;
    const P = px * dx + py * dy + pz * dz; if (P >= 0) return null; const Q = dx * dx + dy * dy + dz * dz, D = P * P - Q * C; if (D < 0) return null;
    const t = (-P - Math.sqrt(D)) / Q; if (t > 1) return null;
    const side = this.sideOf(-d.x, -d.z); if (!this.up(side)) return null;
    return { side, x: px + dx * t, y: py + dy * t, z: pz + dz * t, t };
  }

  /** The surroundings gnaw at a side. False when there is no shield in the way. */
  wear(side, amount) {
    if (!this.cap || !this.up(side)) return false; if ((this.q[side] -= amount) <= 0) { this.q[side] = 0; this.down[side] = DOWN; this.ship.world.emit('shieldDown', { ship: this.ship, side, hit: null }); } return true;
  }
  /** Side that looks in a direction of space. */
  towards(dir) { this.ship.body.dirLocal(a.copy(dir), a); return this.sideOf(a.x, a.z); }

  /** Take a hit. Returns true when the side held, false when it broke and lets the shot through. */
  absorb(hit, kind, scale = 1) {
    const { side } = hit, cost = DRAIN[kind] * scale / this.cap, { ship } = this; let held = true;
    this.q[side] -= cost; if (this.q[side] <= 0) { held = this.q[side] > -cost * .25; this.q[side] = 0; this.down[side] = DOWN; ship.world.emit('shieldDown', { ship, side, hit }); }
    ship.world.emit('shield', { ship, side, hit, kind, power: DRAIN[kind] * scale }); return held;
  }
}
