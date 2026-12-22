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
    this.pending = 0;   // cells waiting in world.torn
    this.heft = 1;      // station-keeping makes a hull harder to push than its mass alone
    this.refresh(true);
  }

  /** Recompute mass, centre, inertia and the list of outer cells. */
  refresh(first = false) {
    const { hull, slot, surface } = this, { mass, nb, px, py, pz } = hull.cls, own = hull.owner;
    let m = 0, x = 0, y = 0, z = 0, k = 0; const src = first ? hull.cls.cells : this.cells, cells = this.cells;
    for (let i = 0, l = src.length; i < l; i++) { const c = src[i]; if (own[c] !== slot) continue; cells[k++] = c; const w = mass[c]; m += w; x += px[c] * w; y += py[c] * w; z += pz[c] * w; }
    cells.length = k; if (!k) { this.dead = true; return; }
    const old = t3.copy(this.com);
    this.com.set(x / m, y / m, z / m); this.mass = m * this.heft;
    let ix = 0, iy = 0, iz = 0, r = 0, x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9, out = 0; const { x: gx, y: gy, z: gz } = this.com;
    for (let i = 0; i < k; i++) {
      const c = cells[i], X = px[c], Y = py[c], Z = pz[c], w = mass[c], dx = X - gx, dy = Y - gy, dz = Z - gz, d = dx * dx + dy * dy + dz * dz;
      ix += w * (dy * dy + dz * dz + 2.2); iy += w * (dx * dx + dz * dz + 2.7); iz += w * (dx * dx + dy * dy + 2.2); if (d > r) r = d;
      if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; if (Z < z0) z0 = Z; if (Z > z1) z1 = Z;
      for (let o = c * 6, e = o + 6; o < e; o++) { const n = nb[o]; if (n < 0 || own[n] !== slot) { surface[out++] = c; break; } }
    }
    surface.length = out;
    this.inertia.set(ix, iy, iz).multiplyScalar(this.heft); this.inv.set(1 / this.inertia.x, 1 / this.inertia.y, 1 / this.inertia.z); this.radius = Math.sqrt(r) + 3.2;
    this.mid.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); this.half.set((x1 - x0) / 2 + 2, (y1 - y0) / 2 + 1.6, (z1 - z0) / 2 + 2);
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

const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
const p = V(), lp = V(), N = V(), P = V(), va = V(), vb = V(), J = V(), T = V(), g = V(), cc = V();
const hits = [];

/** Contact between two lattice bodies: outer cells of the smaller one against the occupancy of the larger one. */
export function collide(a, b, world) {
  if (a.surface.length > b.surface.length) { const s = a; a = b; b = s; }
  if (a.pos.distanceToSquared(b.pos) > (a.radius + b.radius) ** 2) return;
  b.toLocal(a.pos, lp).sub(b.mid);
  const R = a.radius; if (Math.abs(lp.x) > b.half.x + R || Math.abs(lp.y) > b.half.y + R || Math.abs(lp.z) > b.half.z + R) return;
  const { cls } = b.hull, { n, org } = cls, own = b.hull.owner, { px, py, pz } = a.hull.cls, mine = a.hull.owner, list = a.surface; hits.length = 0; N.set(0, 0, 0); P.set(0, 0, 0);
  // one matrix from lattice to lattice sorts out the cells that are nowhere near
  const e = m2.compose(b.origin, b.quat, one).invert().multiply(m1.compose(a.origin, a.quat, one)).elements, x0 = b.mid.x - b.half.x - .1, x1 = b.mid.x + b.half.x + .1, y0 = b.mid.y - b.half.y - .1, y1 = b.mid.y + b.half.y + .1, z0 = b.mid.z - b.half.z - .1, z1 = b.mid.z + b.half.z + .1;
  for (let i = 0; i < list.length; i++) {
    const c = list[i], qx = px[c], qy = py[c], qz = pz[c], ux = e[0] * qx + e[4] * qy + e[8] * qz + e[12]; if (ux < x0 || ux > x1) continue; const uz = e[2] * qx + e[6] * qy + e[10] * qz + e[14]; if (uz < z0 || uz > z1) continue; const uy = e[1] * qx + e[5] * qy + e[9] * qz + e[13]; if (uy < y0 || uy > y1) continue;
    if (mine[c] !== a.slot) continue;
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

/** Sphere (asteroid) against a body. True when they touch. */
export function collideRock(a, rock, world) {
  const d2 = a.pos.distanceToSquared(rock.pos); if (d2 > (a.radius + rock.r) ** 2) return false;
  a.toLocal(rock.pos, lp).sub(a.mid);
  if (Math.abs(lp.x) > a.half.x + rock.r || Math.abs(lp.y) > a.half.y + rock.r || Math.abs(lp.z) > a.half.z + rock.r) return false;
  hits.length = 0; P.set(0, 0, 0); const r2 = (rock.r + 1) ** 2;
  a.toLocal(rock.pos, lp); const { px, py, pz } = a.hull.cls, X = lp.x, Y = lp.y, Z = lp.z, near = (rock.r + 1.1) ** 2;
  for (const c of a.surface) {
    const dx = px[c] - X, dy = py[c] - Y, dz = pz[c] - Z; if (dx * dx + dy * dy + dz * dz > near || a.hull.owner[c] !== a.slot) continue;
    a.hull.localCentre(c, lc); a.toWorld(cc.set(lc[0], lc[1], lc[2]), p);
    if (p.distanceToSquared(rock.pos) < r2) { P.add(p); hits.push(c, -1, p.x, p.y, p.z); }
  }
  if (!hits.length) return false;
  P.multiplyScalar(5 / hits.length); N.copy(P).sub(rock.pos).normalize();
  const rm = 2600 * rock.r ** 3, k = 1 / a.mass, l = 1 / rm;
  a.pos.addScaledVector(N, .6 * k / (k + l)); rock.pos.addScaledVector(N, -.6 * l / (k + l)); a.sync();
  a.velAt(P, va).sub(rock.vel); const vn = va.dot(N); if (vn >= 0) return true;
  const j = -1.15 * vn / (a.invMassAt(P, N) + l); J.copy(N).multiplyScalar(j); a.impulse(J, P); rock.vel.addScaledVector(J, -l);
  if (-vn > 4) world.crushRock(a, rock, hits, -vn, P, N); return true;
}
