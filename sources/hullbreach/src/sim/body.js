import * as THREE from 'three';
import { CELL } from '../ship/generate.js';

const V = () => new THREE.Vector3();
const t0 = V(), t1 = V(), t2 = V(), t3 = V(), qi = new THREE.Quaternion(), dq = new THREE.Quaternion();
const lc = [0, 0, 0];

/** One rigid piece of a hull. pos is the centre of mass; local coordinates are the ship's lattice frame. */
export class Body {
  constructor(hull, slot) {
    this.hull = hull; this.slot = slot; this.ship = null;
    this.pos = V(); this.quat = new THREE.Quaternion(); this.vel = V(); this.omega = V();
    this.com = V(); this.mass = 1; this.inv = V(); this.inertia = V(); this.radius = 1; this.cells = []; this.surface = [];
    this.origin = V(); this.half = V(); this.mid = V();
    this.structDirty = false; this.structTimer = 0; this.dead = false; this.born = 0;
    this.refresh(true);
  }

  /** Recompute mass, centre, inertia and the list of outer cells. */
  refresh(first = false) {
    const { hull, slot } = this, { cls } = hull, { n } = cls, nxy = n[0] * n[1];
    const cells = []; let m = 0, x = 0, y = 0, z = 0;
    const src = first ? cls.cells : this.cells;
    for (const c of src) { if (hull.owner[c] !== slot) continue; cells.push(c); hull.localCentre(c, lc); const w = cls.mass[c]; m += w; x += lc[0] * w; y += lc[1] * w; z += lc[2] * w; }
    this.cells = cells; if (!cells.length) { this.dead = true; return; }
    const old = t3.copy(this.com);
    this.com.set(x / m, y / m, z / m); this.mass = m;
    let ix = 0, iy = 0, iz = 0, r = 0; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    this.surface.length = 0;
    for (const c of cells) {
      hull.localCentre(c, lc); const w = cls.mass[c], dx = lc[0] - this.com.x, dy = lc[1] - this.com.y, dz = lc[2] - this.com.z;
      ix += w * (dy * dy + dz * dz + 2.2); iy += w * (dx * dx + dz * dz + 2.7); iz += w * (dx * dx + dy * dy + 2.2);
      r = Math.max(r, dx * dx + dy * dy + dz * dz);
      for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], lc[i]); hi[i] = Math.max(hi[i], lc[i]); }
      const cx = c % n[0], cy = Math.floor(c / n[0]) % n[1], o = hull.owner;
      if (cx === 0 || cy === 0 || c < nxy || cx === n[0] - 1 || cy === n[1] - 1 || c + nxy >= o.length || o[c - 1] !== slot || o[c + 1] !== slot || o[c - n[0]] !== slot || o[c + n[0]] !== slot || o[c - nxy] !== slot || o[c + nxy] !== slot) this.surface.push(c);
    }
    this.inertia.set(ix, iy, iz); this.inv.set(1 / ix, 1 / iy, 1 / iz); this.radius = Math.sqrt(r) + 3.2;
    this.mid.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2); this.half.set((hi[0] - lo[0]) / 2 + 2, (hi[1] - lo[1]) / 2 + 1.6, (hi[2] - lo[2]) / 2 + 2);
    if (first) this.pos.copy(this.com);
    else {  // the frame stays where it is, so the centre of mass moves inside it
      const d = t0.copy(this.com).sub(old).applyQuaternion(this.quat);
      this.vel.add(t1.crossVectors(this.omega, d)); this.pos.add(d);
    }
    this.sync();
  }

  sync() { this.origin.copy(this.com).applyQuaternion(this.quat).negate().add(this.pos); }
  toWorld(p, out) { return out.copy(p).applyQuaternion(this.quat).add(this.origin); }
  toLocal(p, out) { return out.copy(p).sub(this.origin).applyQuaternion(qi.copy(this.quat).conjugate()); }
  dirWorld(d, out) { return out.copy(d).applyQuaternion(this.quat); }
  dirLocal(d, out) { return out.copy(d).applyQuaternion(qi.copy(this.quat).conjugate()); }
  velAt(p, out) { return out.copy(p).sub(this.pos).cross(this.omega).negate().add(this.vel); }

  impulse(J, p) {
    this.vel.addScaledVector(J, 1 / this.mass);
    t0.copy(p).sub(this.pos).cross(J).applyQuaternion(qi.copy(this.quat).conjugate()).multiply(this.inv).applyQuaternion(this.quat);
    this.omega.add(t0);
  }

  /** Inverse effective mass along n at p. */
  invMassAt(p, n) {
    t0.copy(p).sub(this.pos).cross(n).applyQuaternion(qi.copy(this.quat).conjugate());
    return 1 / this.mass + t0.x * t0.x * this.inv.x + t0.y * t0.y * this.inv.y + t0.z * t0.z * this.inv.z;
  }

  integrate(dt) {
    this.pos.addScaledVector(this.vel, dt);
    const w = t0.copy(this.omega).applyQuaternion(qi.copy(this.quat).conjugate()), I = this.inertia;
    // torque-free precession of an uneven body
    t1.set((I.y - I.z) * w.y * w.z * this.inv.x, (I.z - I.x) * w.z * w.x * this.inv.y, (I.x - I.y) * w.x * w.y * this.inv.z);
    if (!this.ship || this.ship.dead) w.addScaledVector(t1, dt);
    const l = w.length(); if (l > 3) w.multiplyScalar(3 / l);
    this.omega.copy(w).applyQuaternion(this.quat);
    const a = this.omega.length() * dt; if (a > 1e-7) { dq.setFromAxisAngle(t2.copy(this.omega).normalize(), a); this.quat.premultiply(dq).normalize(); }
    this.sync();
  }
}

const p = V(), lp = V(), N = V(), P = V(), va = V(), vb = V(), J = V(), T = V(), g = V(), cc = V();
const hits = [];

/** Contact between two lattice bodies: outer cells of the smaller one against the occupancy of the larger one. */
export function collide(a, b, world) {
  if (a.surface.length > b.surface.length) { const s = a; a = b; b = s; }
  if (a.pos.distanceToSquared(b.pos) > (a.radius + b.radius) ** 2) return;
  b.toLocal(a.pos, lp).sub(b.mid);
  const R = a.radius; if (Math.abs(lp.x) > b.half.x + R || Math.abs(lp.y) > b.half.y + R || Math.abs(lp.z) > b.half.z + R) return;
  const { cls } = b.hull, { n, org } = cls, own = b.hull.owner; hits.length = 0; N.set(0, 0, 0); P.set(0, 0, 0);
  for (const c of a.surface) {
    if (a.hull.owner[c] !== a.slot) continue;
    a.hull.localCentre(c, lc); a.toWorld(cc.set(lc[0], lc[1], lc[2]), p); b.toLocal(p, lp);
    const x = Math.floor((lp.x - org[0]) / CELL[0]), y = Math.floor((lp.y - org[1]) / CELL[1]), z = Math.floor((lp.z - org[2]) / CELL[2]);
    if (x < 0 || y < 0 || z < 0 || x >= n[0] || y >= n[1] || z >= n[2]) continue;
    const k = x + n[0] * (y + n[1] * z); if (own[k] !== b.slot) continue;
    g.set(0, 0, 0);
    if (x + 1 >= n[0] || own[k + 1] !== b.slot) g.x++; if (x === 0 || own[k - 1] !== b.slot) g.x--;
    if (y + 1 >= n[1] || own[k + n[0]] !== b.slot) g.y++; if (y === 0 || own[k - n[0]] !== b.slot) g.y--;
    const s = n[0] * n[1]; if (z + 1 >= n[2] || own[k + s] !== b.slot) g.z++; if (z === 0 || own[k - s] !== b.slot) g.z--;
    N.add(g); P.add(p); hits.push(c, k, p.x, p.y, p.z);
  }
  if (!hits.length) return;
  const m = hits.length / 5; P.multiplyScalar(1 / m);
  if (N.lengthSq() < .01) N.copy(a.pos).sub(b.pos); else N.applyQuaternion(b.quat);
  N.normalize();
  resolve(a, b, m, world);
}

function resolve(a, b, m, world) {
  a.velAt(P, va); b.velAt(P, vb); va.sub(vb); const vn = va.dot(N);
  const k = 1 / a.mass, l = 1 / b.mass, push = Math.min(1.2, .12 + m * .03) / (k + l);
  a.pos.addScaledVector(N, push * k); b.pos.addScaledVector(N, -push * l); a.sync(); b.sync();
  if (vn >= 0) return;
  const j = -1.12 * vn / (a.invMassAt(P, N) + b.invMassAt(P, N)); J.copy(N).multiplyScalar(j);
  T.copy(va).addScaledVector(N, -vn); const vt = T.length();
  if (vt > .1) { T.multiplyScalar(-1 / vt); const jt = Math.min(j * .3, vt / (a.invMassAt(P, T) + b.invMassAt(P, T))); J.addScaledVector(T, jt); }
  a.impulse(J, P); b.impulse(J.negate(), P);
  const speed = -vn + vt * .25;
  if (speed > 5) world.crush(a, b, hits, speed, P, N);
}

/** Sphere (asteroid) against a body. */
export function collideRock(a, rock, world) {
  const d2 = a.pos.distanceToSquared(rock.pos); if (d2 > (a.radius + rock.r) ** 2) return;
  a.toLocal(rock.pos, lp).sub(a.mid);
  if (Math.abs(lp.x) > a.half.x + rock.r || Math.abs(lp.y) > a.half.y + rock.r || Math.abs(lp.z) > a.half.z + rock.r) return;
  hits.length = 0; P.set(0, 0, 0); const r2 = (rock.r + 1) ** 2;
  for (const c of a.surface) {
    if (a.hull.owner[c] !== a.slot) continue;
    a.hull.localCentre(c, lc); a.toWorld(cc.set(lc[0], lc[1], lc[2]), p);
    if (p.distanceToSquared(rock.pos) < r2) { P.add(p); hits.push(c, -1, p.x, p.y, p.z); }
  }
  if (!hits.length) return;
  P.multiplyScalar(5 / hits.length); N.copy(P).sub(rock.pos).normalize();
  const rm = 9000 * rock.r ** 3, k = 1 / a.mass, l = 1 / rm;
  a.pos.addScaledVector(N, .6 * k / (k + l)); rock.pos.addScaledVector(N, -.6 * l / (k + l)); a.sync();
  a.velAt(P, va).sub(rock.vel); const vn = va.dot(N); if (vn >= 0) return;
  const j = -1.15 * vn / (a.invMassAt(P, N) + l); J.copy(N).multiplyScalar(j); a.impulse(J, P); rock.vel.addScaledVector(J, -l);
  if (-vn > 4) world.crushRock(a, rock, hits, -vn, P, N);
}
