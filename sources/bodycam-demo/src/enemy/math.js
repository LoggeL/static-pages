// Kleine Mathe-Helfer für die Gegner. Konvention intern: "heading" h mit Vorwärts = (sin h, 0, cos h),
// also genau rotation.y eines Modells, das in Ruhe nach +Z schaut. Vertrags-yaw -> heading = yaw + PI.
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth01 = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const smoothstep = (e0, e1, x) => smooth01((x - e0) / (e1 - e0));
export const damp = (cur, target, rate, dt) => target + (cur - target) * Math.exp(-rate * dt);
export const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));
export const approachAngle = (cur, target, maxStep) => {
  const d = wrapAngle(target - cur);
  return Math.abs(d) <= maxStep ? target : cur + Math.sign(d) * maxStep;
};

export function makeRng(seed = 1) {
  let s = seed >>> 0 || 1;
  const rng = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.range = (a, b) => a + (b - a) * rng();
  rng.int = n => Math.min(n - 1, Math.floor(rng() * n));
  rng.pick = arr => arr[rng.int(arr.length)];
  rng.gauss = () => {
    const u = Math.max(1e-9, rng()), v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
  };
  return rng;
}

// Gedämpfte Feder für einen Skalar (semi-implizit, stabil bei dt <= 1/30 für k <= 600).
export class Spring {
  constructor(k = 120, c = 18, x = 0) { this.k = k; this.c = c; this.x = x; this.v = 0; }
  step(target, dt) {
    let n = Math.ceil(dt / (1 / 120));
    const h = dt / n;
    while (n-- > 0) {
      this.v += (this.k * (target - this.x) - this.c * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  // wie step, aber auf dem Kreis
  stepAngle(target, dt) {
    const t = this.x + wrapAngle(target - this.x);
    return this.step(t, dt);
  }
}

export const UP = new THREE.Vector3(0, 1, 0);
export const dirFromYawPitch = (h, p, out = new THREE.Vector3()) =>
  out.set(Math.sin(h) * Math.cos(p), Math.sin(p), Math.cos(h) * Math.cos(p));
export const headingOf = v => Math.atan2(v.x, v.z);
export const pitchOf = v => Math.atan2(v.y, Math.hypot(v.x, v.z));

const _e = new THREE.Euler();
// Ry(yaw) * Rx(pitch) * Rz(roll); pitch > 0 = nach vorn neigen, roll > 0 = Richtung -X (rechts) neigen.
export function quatYPR(yaw, pitch, roll, out) {
  _e.set(pitch, yaw, roll, 'YXZ');
  return out.setFromEuler(_e);
}

const _bx = new THREE.Vector3(), _by = new THREE.Vector3(), _bz = new THREE.Vector3(), _bm = new THREE.Matrix4();
// Orthonormalbasis mit Y = dir und Z ~ pole.
export function frameQuat(dir, pole, out) {
  _by.copy(dir).normalize();
  _bz.copy(pole).addScaledVector(_by, -pole.dot(_by));
  if (_bz.lengthSq() < 1e-8) {
    _bz.set(0, 0, 1).addScaledVector(_by, -_by.z);
    if (_bz.lengthSq() < 1e-8) _bz.set(1, 0, 0).addScaledVector(_by, -_by.x);
  }
  _bz.normalize();
  _bx.crossVectors(_by, _bz);
  _bm.makeBasis(_bx, _by, _bz);
  return out.setFromRotationMatrix(_bm);
}

// Orientierung für etwas, dessen lokales -Z nach fwd und +Y nach up zeigen soll (Gewehr).
export function aimQuat(fwd, up, out) {
  _bz.copy(fwd).normalize().negate();
  _by.copy(up).addScaledVector(_bz, -up.dot(_bz)).normalize();
  _bx.crossVectors(_by, _bz);
  _bm.makeBasis(_bx, _by, _bz);
  return out.setFromRotationMatrix(_bm);
}

// Strahl gegen Kapsel. Rückgabe: Abstand t >= 0 oder -1.
export function rayCapsule(ro, rd, a, b, r) {
  const bax = b.x - a.x, bay = b.y - a.y, baz = b.z - a.z;
  const oax = ro.x - a.x, oay = ro.y - a.y, oaz = ro.z - a.z;
  const baba = bax * bax + bay * bay + baz * baz;
  const bard = bax * rd.x + bay * rd.y + baz * rd.z;
  const baoa = bax * oax + bay * oay + baz * oaz;
  const rdoa = rd.x * oax + rd.y * oay + rd.z * oaz;
  const oaoa = oax * oax + oay * oay + oaz * oaz;
  const qa = baba - bard * bard;
  let qb = baba * rdoa - baoa * bard;
  let qc = baba * oaoa - baoa * baoa - r * r * baba;
  let h = qb * qb - qa * qc;
  if (h < 0) return -1;
  if (qa > 1e-9) {
    const t = (-qb - Math.sqrt(h)) / qa;
    const y = baoa + t * bard;
    if (y > 0 && y < baba) return t >= 0 ? t : (baba * oaoa - baoa * baoa < r * r * baba && baoa > 0 && baoa < baba ? 0 : -1);
  }
  // Endkappen
  let best = -1;
  for (let k = 0; k < 2; k++) {
    const cx = k ? ro.x - b.x : oax, cy = k ? ro.y - b.y : oay, cz = k ? ro.z - b.z : oaz;
    const bb = rd.x * cx + rd.y * cy + rd.z * cz;
    const cc = cx * cx + cy * cy + cz * cz - r * r;
    const hh = bb * bb - cc;
    if (hh > 0) {
      let t = -bb - Math.sqrt(hh);
      if (t < 0 && cc < 0) t = 0;
      if (t >= 0 && (best < 0 || t < best)) best = t;
    }
  }
  return best;
}

export function closestOnSegment(p, a, b, out) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const l2 = abx * abx + aby * aby + abz * abz;
  const t = l2 > 1e-12 ? clamp(((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / l2, 0, 1) : 0;
  return out.set(a.x + abx * t, a.y + aby * t, a.z + abz * t);
}

// Kleinster Abstand Punkt <-> Strecke in der Ebene xz.
export function distXZPointSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 1e-12 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}

export const toVec3 = (v, out = new THREE.Vector3()) =>
  Array.isArray(v) ? out.set(v[0], v[1], v[2]) : out.set(v.x, v.y, v.z);
