import { add, cross, dot, len, mad, mul, norm, rng, sub, TAU } from '../math.js';
import { GeoBuilder, LAYER, MAT } from './builder.js';

/* ------------------------------------------------------------------ */
/* Modelling kit, shared with craft.js                                 */
/* ------------------------------------------------------------------ */

/** Rigid transforms are [xAxis, yAxis, zAxis, origin]. */
export const move = (x, y, z) => [[1, 0, 0], [0, 1, 0], [0, 0, 1], [x, y, z]];
export const turnX = (a, x = 0, y = 0, z = 0) => [[1, 0, 0], [0, Math.cos(a), Math.sin(a)], [0, -Math.sin(a), Math.cos(a)], [x, y, z]];
export const turnY = (a, x = 0, y = 0, z = 0) => [[Math.cos(a), 0, -Math.sin(a)], [0, 1, 0], [Math.sin(a), 0, Math.cos(a)], [x, y, z]];
export const turnZ = (a, x = 0, y = 0, z = 0) => [[Math.cos(a), Math.sin(a), 0], [-Math.sin(a), Math.cos(a), 0], [0, 0, 1], [x, y, z]];
const MIRROR = [[-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]];
const turnDir = (T, v) => [
  T[0][0] * v[0] + T[1][0] * v[1] + T[2][0] * v[2],
  T[0][1] * v[0] + T[1][1] * v[1] + T[2][1] * v[2],
  T[0][2] * v[0] + T[1][2] * v[1] + T[2][2] * v[2]];
export const apply = (T, p) => add(turnDir(T, p), T[3]);

/** Frame on a surface: local +Y is the normal n, local -Z points along f. */
export function frame(o, n, f = [0, 0, -1]) {
  const Y = norm(n);
  const Z = norm(mul(sub(f, mul(Y, dot(f, Y))), -1));
  return [cross(Y, Z), Y, Z, o];
}

/** GeoBuilder with a transform stack. Mirrored transforms keep the winding outward. */
export class Kit extends GeoBuilder {
  constructor(seed, density = 1, size = 1) {
    super(rng(seed)); this.size = size;   // drawn at 1, built at size
    this.T = null; this.mirrored = false;
    this.pieces = []; this.tag = 'body'; this.skin = false; this.indoor = false;
    this.density = density;   // texture metres per real metre: small models need finer panel lines
  }

  /** Start a separate rigid part. fine = small detail that a distant model can drop. */
  part(mat, fine = false) {
    this.begin(0, this.indoor ? LAYER.INTERIOR : fine ? LAYER.GREEBLE : LAYER.HULL, mat);
    this.pieces.push({ start: this.vn, tri: this.key.n, tag: this.tag, skin: this.skin, mat, layer: this.layer });
    return this;
  }

  vert(p, n, u, v, ao) {
    u *= this.density * this.size; v *= this.density * this.size;
    if (this.T) { p = apply(this.T, p); n = turnDir(this.T, n); }
    return super.vert(this.size === 1 ? p : mul(p, this.size), n, u, v, ao);
  }

  /** Dark lens instead of a lit window: the shader lights window pieces by their random seed. */
  lens() { this.part(MAT.WINDOW, true); this.unlit = this.pieces[this.pieces.length - 1].lens = true; return this; }

  end() {
    const from = this.piece?.n ?? 0;
    super.end();
    if (this.unlit) for (let i = from + 3; i < this.piece.n; i += 4) this.piece.a[i] = 0.2;
    this.unlit = false;
  }

  tri(a, b, c) { if (this.mirrored) super.tri(a, c, b); else super.tri(a, b, c); }

  put(T, fn) {
    const old = this.T;
    this.T = old ? [turnDir(old, T[0]), turnDir(old, T[1]), turnDir(old, T[2]), apply(old, T[3])] : T;
    fn(this);
    this.T = old;
  }

  /** Run fn for the right side and again mirrored to the left. */
  both(fn) {
    fn(1);
    const old = this.mirrored; this.mirrored = !old;
    this.put(MIRROR, () => fn(-1));
    this.mirrored = old;
  }

  /** Flat convex polygon, counter-clockwise from outside. The texture runs along the length of the model. */
  poly(pts, ao = 235, normal = null) {
    const n = normal || newell(pts);
    const f = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const eu = norm(sub(f, mul(n, dot(f, n)))), ev = cross(n, eu);
    let first = -1, prev = -1;
    for (let k = 0; k < pts.length; k++) {
      const i = this.vert(pts[k], n, dot(pts[k], eu), dot(pts[k], ev), ao);
      if (k === 0) first = i;
      if (k > 1) this.tri(first, prev, i);
      prev = i;
    }
  }

  /** Raised plate with a chamfered rim on a convex polygon. */
  panel(pts, h = 0.03, gap = 0.012, bevel = 0.03, sink = 0.02) {
    const n = newell(pts);
    pts = blunt(pts, (gap + bevel) * 1.3);
    const lo = inset(pts, n, gap).map((p) => mad(p, n, -sink));
    const hi = inset(pts, n, gap + bevel).map((p) => mad(p, n, h));
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length;
      this.poly([lo[i], lo[j], hi[j], hi[i]], 205);
    }
    this.poly(hi, 245, n);
    return hi;
  }

  /**
   * Flush plate: dark seam strips along one side of every joint, no relief and no shell underneath.
   * Neighbours share their borders exactly, so the skin stays closed and cannot flicker at long range.
   */
  seam(pts, w) {
    const n = newell(pts), k = pts.length, g = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
    const G = mad(g, cross(g, n), 0.5), mat = this.mat;
    const cut = pts.map((p, i) => dot(cross(sub(pts[(i + 1) % k], p), n), G) > 0);
    const m = middle(pts); let room = Infinity;
    for (let i = 0; i < k; i++) room = Math.min(room, dot(sub(m, pts[i]), norm(cross(n, sub(pts[(i + 1) % k], pts[i])))));
    let hi = insetEach(pts, n, cut.map((c) => (c ? Math.min(w, room * 0.6) : 0)));
    if (hi.some((p, i) => dot(sub(hi[(i + 1) % k], p), sub(pts[(i + 1) % k], pts[i])) < 0)) hi = pts;   // sliver: no room for a strip
    this.poly(hi, 240, n);
    this.mat = MAT.DARK;
    for (let i = 0; i < k; i++) if (cut[i]) { const j = (i + 1) % k; this.poly([pts[i], pts[j], hi[j], hi[i]], 150, n); }
    this.mat = mat;
  }

  /** Surface of revolution around o + d. profile = [[along, radius], ...]; running backwards gives inner walls. */
  lathe(o, d, profile, seg = 12, { flat = false, ao = 225, phase = 0.5 } = {}) {
    const ax = norm(d);
    const X = norm(cross(Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], ax)), Y = cross(ax, X);
    const dir = (s) => { const a = ((s + phase) / seg) * TAU; return add(mul(X, Math.cos(a)), mul(Y, Math.sin(a))); };
    let along = 0;
    for (let k = 0; k + 1 < profile.length; k++) {
      const [t0, r0] = profile[k], [t1, r1] = profile[k + 1];
      const dt = t1 - t0, dr = r1 - r0, L = Math.hypot(dt, dr);
      if (L < 1e-6) continue;
      const at = (q, t, r) => mad(mad(o, ax, t), q, r);
      if (flat) {
        for (let s = 0; s < seg; s++) {
          const a = dir(s), b = dir(s + 1);
          const q = [at(a, t0, r0), at(b, t0, r0), at(b, t1, r1), at(a, t1, r1)];
          this.poly(r0 < 1e-6 ? [q[0], q[2], q[3]] : r1 < 1e-6 ? [q[0], q[1], q[2]] : q, ao);
        }
      } else {
        let pi = -1, pj = -1;
        for (let s = 0; s <= seg; s++) {
          const q = dir(s), n = add(mul(q, dt / L), mul(ax, -dr / L));
          const u = (s / seg) * TAU * Math.max(r0, r1);
          const i = this.vert(at(q, t0, r0), n, along, u, ao), j = this.vert(at(q, t1, r1), n, along + L, u, ao);
          if (s > 0) {
            if (r0 > 1e-6) this.tri(pi, i, j);
            if (r1 > 1e-6) this.tri(pi, j, pj);
          }
          pi = i; pj = j;
        }
      }
      along += L;
    }
  }

  /** Bar with a rectangular section from p to q; up fixes the roll. */
  bar(p, q, w, h = w, up = [0, 1, 0], ends = true) {
    const Z = norm(sub(p, q));
    const X = norm(cross(Math.abs(dot(up, Z)) > 0.98 ? [1, 0, 0] : up, Z)), Y = cross(Z, X);
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const a = c.map(([x, y]) => mad(mad(p, X, x * w / 2), Y, y * h / 2)), b = c.map(([x, y]) => mad(mad(q, X, x * w / 2), Y, y * h / 2));
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.poly([a[j], a[i], b[i], b[j]], 220); }
    if (ends) { this.poly(a); this.poly([b[3], b[2], b[1], b[0]]); }
  }

  /** Convex solid; see solid(). bevel chamfers its edges, skip(n, centre) leaves hidden faces out. */
  brush(spec, { bevel = 0, skip = null, ao = 230, only = null } = {}) {
    const faces = solid(planesOf(spec), bevel, only);
    for (const f of faces) if (!skip || !skip(f.n, middle(f.pts))) this.poly(f.pts, ao, f.n);
    return faces;
  }
}

export function newell(pts) {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return norm([x, y, z]);
}
export const middle = (pts) => mul(pts.reduce(add, [0, 0, 0]), 1 / pts.length);
const area = (pts) => {
  let s = [0, 0, 0];
  for (let i = 1; i + 1 < pts.length; i++) s = add(s, cross(sub(pts[i], pts[0]), sub(pts[i + 1], pts[0])));
  return len(s) / 2;
};

/** Merge corners that sit closer together than d, so that insets cannot fold over. */
function blunt(pts, d) {
  const out = pts.slice();
  for (let i = 0; i < out.length && out.length > 3; i++) {
    const j = (i + 1) % out.length;
    if (len(sub(out[j], out[i])) >= d) continue;
    out[i] = mul(add(out[i], out[j]), 0.5); out.splice(j, 1); i = -1;
  }
  return out;
}

/** Move every edge of a convex polygon inward by d. */
export function inset(pts, n, d) {
  const k = pts.length, m = middle(pts);
  const inn = pts.map((p, i) => norm(cross(n, sub(pts[(i + 1) % k], p))));
  let room = Infinity;
  for (let i = 0; i < k; i++) room = Math.min(room, dot(sub(m, pts[i]), inn[i]));
  d = Math.min(d, room * 0.6);
  return pts.map((p, i) => {
    const a = inn[(i + k - 1) % k], b = inn[i];
    return mad(p, add(a, b), d / Math.max(1e-3, 1 + dot(a, b)));
  });
}

/** The same with its own distance for every edge i -> i+1. */
export function insetEach(pts, n, d) {
  const k = pts.length, inn = pts.map((p, i) => norm(cross(n, sub(pts[(i + 1) % k], p))));
  return pts.map((p, i) => {
    const a = inn[(i + k - 1) % k], b = inn[i], da = d[(i + k - 1) % k], db = d[i], c = dot(a, b), det = 1 - c * c;
    return det < 1e-3 ? mad(p, a, (da + db) / 2) : mad(mad(p, a, (da - c * db) / det), b, (db - c * da) / det);
  });
}

/** Split a convex polygon at the plane [n, d]: [inside, outside], either may be null. */
export function split(pts, [n, d]) {
  const lo = [], hi = [];
  const s = pts.map((p) => dot(p, n) - d);
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length, a = s[i], b = s[j];
    if (a <= 1e-6) lo.push(pts[i]);
    if (a >= -1e-6) hi.push(pts[i]);
    if ((a < -1e-6 && b > 1e-6) || (a > 1e-6 && b < -1e-6)) { const c = mad(pts[i], sub(pts[j], pts[i]), a / (a - b)); lo.push(c); hi.push(c); }
  }
  return [lo.length > 2 && area(lo) > 1e-6 ? lo : null, hi.length > 2 && area(hi) > 1e-6 ? hi : null];
}

/**
 * Planes [n, d] with n.p <= d. A solid is the intersection of its three drawings:
 * side [[z, y]], front [[x, y]] and plan [[x, z]], all convex, plus ranges x, y, z and free planes cut.
 */
export function planesOf({ side, front, plan, x, y, z, cut }) {
  const out = [];
  const outline = (pts, map) => {
    const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      let n = [b[1] - a[1], a[0] - b[0]];
      if (n[0] * (a[0] - c[0]) + n[1] * (a[1] - c[1]) < 0) n = [-n[0], -n[1]];
      const N = norm(map(n)); out.push([N, dot(N, map(a))]);
    }
  };
  if (side) outline(side, ([a, b]) => [0, b, a]);
  if (front) outline(front, ([a, b]) => [a, b, 0]);
  if (plan) outline(plan, ([a, b]) => [a, 0, b]);
  [x, y, z].forEach((r, i) => {
    if (!r) return;
    const n = [0, 0, 0]; n[i] = 1;
    out.push([n, r[1]], [mul(n, -1), -r[0]]);
  });
  if (cut) out.push(...cut.map(([n, d]) => { const l = len(n); return [mul(n, 1 / l), d / l]; }));
  return out;
}

/** Move all planes inward, for the dark core below a layer of plates. */
export const shrink = (planes, by) => planes.map(([n, d]) => [n, d - by]);

/** Faces { n, pts } of a convex solid given by planes, with all sharp edges chamfered to the given width. */
export function solid(planes, bevel = 0, only = null) {
  const build = (list) => {
    const faces = [];
    list.forEach(([n, d], i) => {
      for (let j = 0; j < i; j++) if (dot(n, list[j][0]) > 0.99999 && Math.abs(d - list[j][1]) < 1e-4) return;
      const u = norm(cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n)), v = cross(n, u), o = mul(n, d), S = 500;
      let pts = [mad(mad(o, u, -S), v, -S), mad(mad(o, u, S), v, -S), mad(mad(o, u, S), v, S), mad(mad(o, u, -S), v, S)];
      for (let j = 0; j < list.length && pts; j++) if (j !== i) pts = split(pts, list[j])[0];
      if (!pts) return;
      pts = pts.filter((p, k) => len(sub(p, pts[(k + 1) % pts.length])) > 1e-4);
      if (pts.length > 2 && area(pts) > 1e-6) faces.push({ n, pts });
    });
    return faces;
  };
  const faces = build(planes);
  if (!bevel) return faces;
  const extra = [];
  for (let i = 0; i < faces.length; i++) {
    for (let j = 0; j < i; j++) {
      const c = dot(faces[i].n, faces[j].n);
      if (c > 0.9 || (only && !only(faces[i].n, faces[j].n))) continue;
      const shared = faces[i].pts.filter((p) => faces[j].pts.some((q) => len(sub(p, q)) < 1e-3));
      if (shared.length < 2) continue;
      const n = norm(add(faces[i].n, faces[j].n));
      extra.push([n, dot(n, shared[0]) - (bevel / 2) * Math.sqrt((1 - c) / (1 + c + 1e-6))]);
    }
  }
  return build([...planes, ...extra]);
}

/**
 * Cover faces with separate armour plates. cuts are seam planes; style(centre, normal, polygon) returns a
 * material slot, or null to leave the spot open.
 */
export function plates(b, faces, cuts, style, { h = 0.03, gap = 0.012, bevel = 0.03, sink = 0.02, min = 0.02, flush = 0 } = {}) {
  for (const f of faces) {
    let list = [f.pts];
    for (const c of cuts) list = list.flatMap((p) => split(p, c).filter(Boolean));
    for (const pts of list) {
      if (area(pts) < min) continue;
      const mat = style(middle(pts), f.n, pts);
      if (mat === null || mat === undefined) continue;
      b.part(mat);
      if (flush) b.seam(pts, flush); else b.panel(pts, h, gap, bevel, sink);
    }
  }
}

/** Seam planes across one axis. */
export const seams = (axis, ...at) => at.map((d) => { const n = [0, 0, 0]; n[axis] = 1; return [n, d]; });

/** Armoured hatch with hinge and grip on a surface frame. */
export function hatch(b, T, r, mat = MAT.PAINT2) {
  b.put(T, () => {
    b.part(mat, true).lathe([0, 0, 0], [0, 1, 0], [[0, r], [0.05, r], [0.08, r * 0.86], [0.08, 0]], 10);
    b.part(MAT.DARK, true).bar([-r * 0.35, 0.1, 0], [r * 0.35, 0.1, 0], 0.05, 0.05);
    b.part(MAT.STEEL, true).box(0, 0.05, r * 1.02, r * 0.35, 0.05, r * 0.12, true);
  });
}

/** Louvred vent, w along local X, l along local Z. */
export function louvre(b, T, w, l, n, mat = MAT.PAINT2) {
  b.put(T, () => {
    b.part(MAT.DARK, true).poly([[-w, 0.012, l], [w, 0.012, l], [w, 0.012, -l], [-w, 0.012, -l]], 120);
    b.part(mat, true);
    for (let i = 0; i < n; i++) {
      const z = -l + ((i + 0.5) / n) * 2 * l, s = (l / n) * 0.85;
      b.poly([[-w, 0.015, z + s], [w, 0.015, z + s], [w, 0.052, z - s], [-w, 0.052, z - s]], 235);
      b.poly([[w, 0.015, z - s], [-w, 0.015, z - s], [-w, 0.052, z - s], [w, 0.052, z - s]], 160);
      b.poly([[w, 0.015, z + s], [w, 0.015, z - s], [w, 0.052, z - s]], 200); b.poly([[-w, 0.015, z - s], [-w, 0.015, z + s], [-w, 0.052, z - s]], 200);
    }
  });
}

/** Ladder from local origin up along +Y, standing off along +Z. */
export function ladder(b, T, height, rungs, w = 0.2, r = 0.035) {
  b.put(T, () => {
    b.part(MAT.STEEL, true);
    for (const x of [-w, w]) b.bar([x, 0, 0.16], [x, height, 0.16], r, r, [0, 0, 1]);
    for (let i = 0; i < rungs; i++) { const y = ((i + 0.5) / rungs) * height; b.bar([-w, y, 0.16], [w, y, 0.16], r, r, [0, 1, 0], false); }
    for (const y of [0.1 * height, 0.9 * height]) for (const x of [-w, w]) b.bar([x, y, 0], [x, y, 0.16], r, r, [0, 1, 0], false);
  });
}

/** Small navigation lamp, a faceted glowing dome. */
export function lamp(b, p, n = [0, 1, 0], r = 0.05, mat = MAT.NAV) {
  b.part(mat, true).lathe(p, n, [[-0.01, r * 1.1], [r * 1.1, r * 0.85], [r * 1.5, 0]], 5);
}

/* ------------------------------------------------------------------ */
/* Turrets                                                             */
/* ------------------------------------------------------------------ */

const FWD = [0, 0, -1], UP = [0, 1, 0], RIGHT = [1, 0, 0];

function pdc() {
  const b = new Kit(101, 4.5);
  b.part(MAT.DARK).lathe([0, 0, 0], UP, [[0, 0], [0, 0.64]], 14);
  // Bolted ring, turntable and the two cradle arms.
  b.part(MAT.STEEL).lathe([0, 0, 0], UP, [[0, 0.64], [0.08, 0.64], [0.1, 0.5]], 14);
  b.part(MAT.PAINT).lathe([0, 0, 0], UP, [[0.09, 0.55], [0.26, 0.55], [0.36, 0.44], [0.36, 0]], 8, { flat: true });
  const arm = [[-0.34, 0.3], [-0.2, 0.92], [-0.09, 1.1], [0.11, 1.1], [0.22, 0.95], [0.36, 0.3]];
  b.both(() => {
    b.part(MAT.PAINT).brush({ side: arm, x: [0.23, 0.35] }, { bevel: 0.04, only: (p, q) => p[0] > 0.9 || q[0] > 0.9, skip: (n) => n[1] < -0.9 });
    b.part(MAT.STEEL).lathe([0.3, 0.94, 0], RIGHT, [[0, 0.13], [0.1, 0.12], [0.1, 0]], 8);
  });
  // Ammunition drum on the right, chute into the receiver.
  b.part(MAT.PAINT2).lathe([0.39, 0.66, 0.1], RIGHT, [[0, 0], [0, 0.24], [0.03, 0.28], [0.32, 0.28], [0.35, 0.2], [0.35, 0]], 11);
  b.part(MAT.HAZARD, true).lathe([0.47, 0.66, 0.1], RIGHT, [[0, 0.284], [0.07, 0.284]], 10);
  b.part(MAT.MACHINE, true).bar([0.56, 0.86, 0.12], [0.52, 1.22, 0.14], 0.17, 0.09, [0, 0, 1]);
  b.bar([0.53, 1.2, 0.14], [0.3, 1.27, 0.14], 0.17, 0.08, [0, 1, 0], false);
  b.bar([0.32, 1.27, 0.14], [0.05, 1.13, 0.14], 0.17, 0.08, [0, 1, 0], false);
  // Fire-control box on the left with the electro-optical sight.
  b.part(MAT.PAINT2).brush({ side: [[-0.22, 0.5], [-0.22, 0.86], [-0.08, 0.98], [0.34, 0.98], [0.34, 0.5]], x: [-0.7, -0.4] }, { bevel: 0.03, only: (p, q) => p[0] < -0.9 || q[0] < -0.9 });
  b.part(MAT.DARK).brush({ side: [[-0.12, 0.98], [-0.15, 1.02], [-0.15, 1.17], [-0.12, 1.2], [0.12, 1.18], [0.12, 0.98]], x: [-0.66, -0.46] }, { skip: (n) => n[1] < -0.9 });
  b.lens().poly([[-0.64, 1.03, -0.153], [-0.64, 1.16, -0.153], [-0.48, 1.16, -0.153], [-0.48, 1.03, -0.153]], 255);
  louvre(b, frame([-0.7, 0.74, 0.08], [-1, 0, 0]), 0.14, 0.18, 3, MAT.STEEL);
  // Search radar dome on its mast.
  b.part(MAT.PAINT2).brush({ side: [[0.38, 0.3], [0.42, 1.16], [0.62, 1.16], [0.56, 0.3]], x: [-0.11, 0.11] }, { skip: (n) => Math.abs(n[1]) > 0.9 });
  b.part(MAT.DARK).lathe([0, 1.14, 0.5], UP, [[0, 0.12], [0.05, 0.22], [0.09, 0.22], [0.1, 0.19]], 10);
  b.part(MAT.PAINT).lathe([0, 1.23, 0.5], UP, [[0, 0.2], [0.15, 0.2], [0.27, 0.16], [0.34, 0.09], [0.37, 0]], 10);
  b.part(MAT.PIPE, true).pipe([[-0.13, 0.36, 0.42], [-0.2, 0.62, 0.42], [-0.38, 0.72, 0.36]], 0.025, 4);

  const g = new Kit(102, 4.5);
  g.part(MAT.PAINT2).brush({ side: [[-0.34, -0.1], [-0.34, 0.12], [-0.22, 0.18], [0.3, 0.18], [0.36, 0.08], [0.36, -0.12], [0.2, -0.17], [-0.2, -0.17]], front: [[-0.2, -0.13], [-0.2, 0.13], [-0.15, 0.18], [0.15, 0.18], [0.2, 0.13], [0.2, -0.13], [0.15, -0.17], [-0.15, -0.17]] });
  g.part(MAT.DARK).lathe([0, 0, -0.33], FWD, [[0, 0.15], [0.14, 0.15], [0.18, 0.12], [0.18, 0]], 9);
  g.part(MAT.STEEL);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + TAU / 4, x = Math.cos(a) * 0.08, y = Math.sin(a) * 0.08;
    g.lathe([x, y, -0.5], FWD, [[0, 0.029], [1.05, 0.026], [1.05, 0]], 4);
  }
  for (const [z, r, w] of [[-0.86, 0.122, 0.05], [-1.36, 0.118, 0.07]]) g.part(MAT.DARK, true).lathe([0, 0, z], FWD, [[0, 0], [0, r], [w, r], [w, 0]], 8);
  return { b, g, pivot: [0, 0.94, 0], muzzles: [[0, 0.08, -1.55]], recoil: 0.025, height: 1.6 };
}

/**
 * Armoured gun house: a dark core with slots for the barrels, covered by separate plates.
 * o: { form, slots: [[x0, x1], ...], zc (front wall of the slots), lip (height of the sill), cuts, style, plate }
 */
function gunHouse(b, o) {
  const inSlot = (x) => o.slots.some(([a, c]) => x > a && x < c);
  const edges = [...new Set(o.slots.flat())].sort((p, q) => p - q);
  const under = (n) => n[1] < -0.9;
  const full = planesOf(o.form), base = shrink(full, o.plate.sink);
  const core = (extra, hide) => { for (const f of solid([...base, ...planesOf(extra)])) if (!(hide && hide(f.n))) b.poly(f.pts, 110, f.n); };
  b.part(MAT.DARK);
  core({ z: [o.zc, 50] });
  const xs = [-50, ...edges, 50];
  for (let i = 0; i + 1 < xs.length; i++) {
    const x = [xs[i], xs[i + 1]];
    const slot = inSlot((Math.max(x[0], -20) + Math.min(x[1], 20)) / 2);
    core(slot ? { x, y: [-50, o.lip], z: [-50, o.zc] } : { x, z: [-50, o.zc] }, (n) => n[2] > 0.99);
  }
  const faces = solid(full);
  const cutAll = (list, cuts) => cuts.reduce((l, c) => l.flatMap((p) => split(p, c).filter(Boolean)), list);
  for (const f of faces) {
    if (under(f.n)) continue;
    const list = split(f.pts, seams(2, o.zc)[0]).flatMap((half, i) => {
      if (!half) return [];
      if (i === 1) return cutAll([half], o.cuts(f.n));
      return cutAll([half], seams(0, ...edges)).flatMap((p) => (inSlot(middle(p)[0]) ? [split(p, seams(1, o.lip)[0])[0]].filter(Boolean) : [p]));
    });
    plates(b, list.map((pts) => ({ n: f.n, pts })), [], o.style, o.plate);
  }
}

function cannon() {
  const b = new Kit(201, 1.8);
  b.part(MAT.STEEL).lathe([0, 0, 0], UP, [[0, 0], [0, 1.86], [0.18, 1.86], [0.24, 1.62]], 20);
  b.part(MAT.DARK).lathe([0, 0, 0], UP, [[0.2, 1.62], [0.46, 1.62]], 16);
  gunHouse(b, {
    form: {
      side: [[-2.3, 0.42], [-2.6, 0.86], [-0.98, 2.02], [1.0, 2.1], [2.55, 1.84], [2.95, 1.3], [2.8, 0.86], [2.1, 0.42]],
      front: [[-1.65, 0.42], [-2.26, 0.98], [-2.18, 1.2], [-1.3, 2.12], [1.3, 2.12], [2.18, 1.2], [2.26, 0.98], [1.65, 0.42]],
      plan: [[-1.25, -2.62], [-2.27, -1.1], [-2.27, 1.7], [-1.45, 2.96], [1.45, 2.96], [2.27, 1.7], [2.27, -1.1], [1.25, -2.62]],
    },
    slots: [[-0.98, -0.28], [0.28, 0.98]], zc: -0.98, lip: 0.8,
    cuts: (n) => (n[1] > 0.95 ? [...seams(0, 0.18), ...seams(2, 0.7)] : Math.abs(n[0]) > 0.5 ? seams(2, 0.7) : []),
    style: (m, n) => (n[1] < -0.3 || (n[2] > 0.5 && n[1] < 0.5) ? MAT.PAINT2 : MAT.PAINT),
    plate: { h: 0.045, gap: 0.014, bevel: 0.04, sink: 0.08 },
  });
  const roof = (x, z) => [x, z < 1 ? 2.1 - (1.0 - z) * 0.0404 + 0.045 : 2.1 - (z - 1) * 0.168 + 0.045, z];
  b.both(() => {
    // Recognition band across the side plates, decoy launchers on the cheeks, cable run.
    b.part(MAT.STRIPE, true).panel([[2.2, 1.24, 1.5], [2.2, 1.24, 0.85], [1.72, 1.74, 0.85], [1.72, 1.74, 1.5]].map((p) => mad(p, [0.72, 0.69, 0], 0.04)), 0.03, 0, 0.02);
    b.put(turnY(-0.79, 2.0, 1.02, -1.62), () => {
      b.part(MAT.DARK, true).brush({ x: [-0.27, 0.27], y: [-0.13, 0.13], z: [-0.14, 0.14] }, { skip: (n) => n[2] > 0.9 });
      b.part(MAT.STEEL, true);
      for (const x of [-0.16, 0, 0.16]) b.lathe([x, 0.02, -0.12], [0, 0.35, -1], [[0, 0.065], [0.18, 0.065], [0.18, 0.045], [0.08, 0]], 5);
    });
    b.part(MAT.PIPE, true).pipe([[2.02, 0.6, -1.0], [2.02, 0.6, 1.4], [1.7, 0.58, 2.2]], 0.045, 4);
  });
  // Gunner's sight, commander's cupola, hatch, vent, aerial.
  b.part(MAT.PAINT2).brush({ side: [[-0.72, 1.95], [-0.72, 2.36], [-0.58, 2.48], [0.0, 2.44], [0.16, 2.0]], x: [-1.22, -0.62] }, { bevel: 0.05, only: (p, q) => p[1] > 0.5 || q[1] > 0.5, skip: (n) => n[1] < -0.9 });
  b.lens().poly([[-1.15, 2.13, -0.725], [-1.15, 2.33, -0.725], [-0.69, 2.33, -0.725], [-0.69, 2.13, -0.725]], 255);
  b.part(MAT.PAINT2).lathe(roof(0.76, 0.35), UP, [[-0.05, 0.42], [0.14, 0.42], [0.24, 0.3], [0.24, 0]], 10, { flat: true });
  b.lens();
  for (const a of [-0.63, 0, 0.63]) b.put(turnY(a, 0.76, 2.1, 0.35), () => b.poly([[-0.09, 0.07, -0.41], [-0.09, 0.15, -0.41], [0.09, 0.15, -0.41], [0.09, 0.07, -0.41]], 255));
  hatch(b, frame(roof(-0.55, 1.45), [0, 0.986, 0.165]), 0.3);
  louvre(b, frame(roof(0.62, 1.75), [0, 0.986, 0.165]), 0.42, 0.28, 4);
  b.part(MAT.STEEL, true).lathe(roof(1.05, 2.3), UP, [[0, 0.04], [1.1, 0.012]], 4);
  lamp(b, roof(-1.05, 2.2), UP, 0.05);
  b.put(turnY(Math.PI, 0, 1.2, 2.93), () => {
    b.part(MAT.DARK, true).brush({ x: [-0.62, 0.62], y: [-0.28, 0.32], z: [-0.09, 0.2] }, { bevel: 0.05, only: (p, q) => p[2] < -0.9 || q[2] < -0.9, skip: (n) => n[2] > 0.9 });
    b.part(MAT.HAZARD, true).box(0, 0.4, -0.02, 0.6, 0.035, 0.03);
  });

  const g = new Kit(202, 1.8);
  const L = 5.75;
  for (const x of [-0.63, 0.63]) {
    g.part(MAT.PAINT2).lathe([x - 0.32, 0, 0], RIGHT, [[0, 0], [0, 0.62], [0.64, 0.62], [0.64, 0]], 14);
    g.part(MAT.DARK).lathe([x, 0, 0], FWD, [[0.5, 0.28], [0.8, 0.18]], 10);
    g.part(MAT.PAINT2).lathe([x, 0, 0], FWD, [[0.7, 0.185], [1.8, 0.165], [1.84, 0.13], [2.92, 0.118]], 10);
    g.part(MAT.PAINT).lathe([x, 0, 0], FWD, [[2.88, 0.115], [2.98, 0.18], [3.62, 0.18], [3.7, 0.11]], 10);
    g.part(MAT.PAINT2).lathe([x, 0, 0], FWD, [[3.68, 0.112], [5.1, 0.1]], 10);
    g.part(MAT.STEEL).lathe([x, 0, 0], FWD, [[5.08, 0.1], [5.12, 0.165], [5.32, 0.165], [5.34, 0.105], [5.46, 0.105], [5.48, 0.165], [L, 0.15], [L, 0.062]], 10);
    g.part(MAT.DARK).lathe([x, 0, 0], FWD, [[L, 0.062], [L - 0.4, 0.06], [L - 0.4, 0]], 8);
  }
  g.part(MAT.DARK, true).box(0, 0.05, -0.2, 0.32, 0.12, 0.3);
  return { b, g, pivot: [0, 1.3, -0.98], muzzles: [[-0.63, 0, -L], [0.63, 0, -L]], recoil: 0.42, height: 2.48 };
}

function rail() {
  const b = new Kit(301, 1.6);
  b.part(MAT.STEEL).lathe([0, 0, 0], UP, [[0, 0], [0, 2.05], [0.22, 2.05], [0.3, 1.7]], 20);
  b.part(MAT.DARK).lathe([0, 0, 0], UP, [[0.24, 1.7], [0.5, 1.7]], 16);
  // Turntable with a well between the cheeks for the breech.
  b.part(MAT.PAINT2).brush({ plan: [[-1.4, -2.1], [-2.1, -1.2], [-2.1, 1.9], [-1.5, 2.6], [1.5, 2.6], [2.1, 1.9], [2.1, -1.2], [1.4, -2.1]], y: [0.42, 0.6] }, { ao: 190 });
  const cheek = [[-2.0, 0.58], [-1.86, 1.05], [-0.66, 2.62], [-0.3, 2.86], [0.4, 2.86], [0.78, 2.62], [1.75, 1.2], [1.9, 0.58]];
  b.both(() => {
    b.part(MAT.DARK); for (const f of solid([...shrink(planesOf({ side: cheek }), 0.07), ...planesOf({ x: [0.62, 1.13] })])) if (f.n[1] > -0.9) b.poly(f.pts, 150, f.n);
    const skin = solid(planesOf({ side: cheek, x: [0.6, 1.2] })).filter((f) => f.n[0] > -0.5 && f.n[1] > -0.9);
    plates(b, skin, seams(1, 1.42), (m, n) => (n[0] > 0.9 || n[1] > 0.4 ? MAT.PAINT : MAT.PAINT2), { h: 0.05, gap: 0.014, bevel: 0.05, sink: 0.07, min: 0.03 });
    // Trunnion with cap and bolts.
    b.part(MAT.STEEL).lathe([1.22, 2.2, 0], RIGHT, [[0, 0.52], [0.18, 0.46], [0.18, 0.32], [0.36, 0.28], [0.36, 0]], 12);
    b.part(MAT.DARK, true);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.lathe([1.39, 2.2 + Math.sin(a) * 0.39, Math.cos(a) * 0.39], RIGHT, [[0, 0.05], [0.06, 0.05], [0.06, 0]], 4); }
    // Capacitor bank under a bus bar.
    for (let i = 0; i < 4; i++) {
      const z = -0.95 + i * 0.66;
      b.part(i % 2 ? MAT.PAINT2 : MAT.PAINT).lathe([1.65, 0.6, z], UP, [[0, 0.27], [0.72, 0.27], [0.82, 0]], 9);
      b.part(MAT.STRIPE, true).lathe([1.65, 1.08, z], UP, [[0, 0.277], [0.12, 0.277]], 9);
      b.part(MAT.STEEL, true).lathe([1.65, 1.4, z], UP, [[0, 0.07], [0.15, 0.05]], 4);
    }
    b.part(MAT.PIPE, true).box(1.65, 1.55, 0.05, 0.09, 0.035, 1.25);
    b.part(MAT.PIPE, true).pipe([[1.65, 1.56, 0.1], [1.56, 1.85, 0.05], [1.5, 2.1, 0.02]], 0.06, 5);
    // Radiator stack at the rear corner.
    b.part(MAT.RADIATOR, true);
    for (let i = 0; i < 5; i++) b.box(0.95 + i * 0.17, 0.98, 2.12, 0.03, 0.4, 0.3, true);
    b.part(MAT.PIPE, true).pipe([[0.86, 1.4, 2.12], [1.72, 1.4, 2.12]], 0.05, 5);
  });
  // Director head on the right cheek, lamp on the left.
  b.part(MAT.PAINT2).brush({ side: [[-0.42, 2.85], [-0.42, 3.16], [-0.28, 3.3], [0.3, 3.26], [0.36, 2.85]], x: [0.66, 1.16] }, { bevel: 0.05, only: (p, q) => p[1] > 0.5 || q[1] > 0.5, skip: (n) => n[1] < -0.9 });
  b.lens().poly([[0.73, 2.97, -0.425], [0.73, 3.13, -0.425], [1.09, 3.13, -0.425], [1.09, 2.97, -0.425]], 255);
  lamp(b, [-0.9, 2.92, 0.1], UP, 0.05);

  const g = new Kit(302, 1.6);
  const M = 9.35;
  // Breech housing with plated flanks and injector.
  const breech = { side: [[-1.15, -0.4], [-1.15, 0.36], [-0.9, 0.52], [1.1, 0.52], [1.5, 0.3], [1.5, -0.3], [1.2, -0.46], [-0.9, -0.46]], front: [[-0.34, -0.47], [-0.54, -0.27], [-0.54, 0.3], [-0.32, 0.53], [0.32, 0.53], [0.54, 0.3], [0.54, -0.27], [0.34, -0.47]] };
  g.part(MAT.DARK); for (const f of solid(planesOf(breech).map(([n, d]) => [n, Math.abs(n[2]) > 0.9 ? d : d - 0.06]))) g.poly(f.pts, 140, f.n);
  plates(g, solid(planesOf(breech)), seams(2, 0.35), (m, n) => (Math.abs(n[2]) > 0.9 ? null : n[1] > 0.4 ? MAT.PAINT : MAT.PAINT2), { h: 0.03, gap: 0.01, bevel: 0.025, sink: 0.06, min: 0.06 });
  g.part(MAT.STEEL).lathe([0, 0, 1.48], [0, 0, 1], [[0, 0.26], [0.1, 0.26], [0.13, 0.18], [0.22, 0.16], [0.22, 0]], 9);
  // Two conductor rails held by yokes and tapering armoured beams.
  for (const s of [-1, 1]) g.part(MAT.STEEL).brush({ side: [[-1.1, -0.17], [-1.1, 0.17], [-M, 0.12], [-M, -0.12]], x: s < 0 ? [-0.27, -0.085] : [0.085, 0.27] }, { skip: (n) => n[2] > 0.9 });
  g.part(MAT.PIPE, true).box(0, 0, -4.9, 0.09, 0.05, 3.8);
  const h = (z) => 0.5 - 0.23 * ((-z - 1.15) / (M - 1.75));
  const yokes = [-1.3, -2.5, -3.7, -4.9, -6.1, -7.3, -8.5];
  yokes.forEach((z, i) => {
    const y = h(z) + 0.035, w = 0.43 - i * 0.012, c = 0.13;
    g.part(i % 2 ? MAT.STEEL : MAT.PAINT2).brush({ front: [[w, y - c], [w - c, y], [c - w, y], [-w, y - c], [-w, c - y], [c - w, -y], [w - c, -y], [w, c - y]], z: [z - 0.1, z + 0.1] });
    if (i + 1 === yokes.length) return;
    const z1 = yokes[i + 1];
    for (const s of [1, -1]) {
      g.part(s > 0 ? MAT.PAINT : MAT.PAINT2).brush({
        side: [[z - 0.1, 0.19 * s], [z - 0.1, h(z) * s], [z1 + 0.1, h(z1) * s], [z1 + 0.1, 0.17 * s]],
        cut: [[[1, 1.1 * s, 0], 0.26 + 1.1 * (h(z) - 0.06)], [[-1, 1.1 * s, 0], 0.26 + 1.1 * (h(z) - 0.06)], [[1, 0, 0], 0.32], [[-1, 0, 0], 0.32]],
      }, { skip: (n) => Math.abs(n[2]) > 0.9 });
    }
    if (i < 4) {
      g.part(MAT.RADIATOR, true);
      for (let k = 0; k < 4; k++) for (const s of [-1, 1]) g.brush({ x: s > 0 ? [0.27, 0.4] : [-0.4, -0.27], y: [-0.15, 0.15], z: [z - 0.36 - k * 0.19, z - 0.29 - k * 0.19] }, { skip: (n) => n[0] * s < -0.9 || Math.abs(n[1]) > 0.9 });
    }
  });
  for (const s of [-1, 1]) g.part(MAT.PIPE, true).pipe([[s * 0.5, -0.3, -0.9], [s * 0.4, -0.37, -1.6], [s * 0.34, -0.26, -7.4]], 0.045, 5);
  // Arc horns at the muzzle.
  for (const s of [-1, 1]) g.part(MAT.DARK).brush({ side: [[-M + 0.75, 0.13 * s], [-M + 0.65, 0.3 * s], [-M + 0.08, 0.26 * s], [-M - 0.02, 0.13 * s]], x: [-0.2, 0.2] });
  g.part(MAT.STRIPE, true).brush({ x: [-0.27, 0.27], y: [0.54, 0.57], z: [-0.3, 0.1] }, { skip: (n) => n[1] < -0.9 });
  return { b, g, pivot: [0, 2.2, 0], muzzles: [[0, 0, -M]], recoil: 0.3, height: 3.3 };
}

function heavy() {
  const b = new Kit(401);
  // Barbette with shadow gap and roller path.
  b.part(MAT.PAINT2).lathe([0, 0, 0], UP, [[0, 0], [0, 4.75], [0.44, 4.75], [0.55, 4.55], [0.55, 4.3]], 24);
  b.part(MAT.DARK).lathe([0, 0, 0], UP, [[0.5, 4.3], [0.98, 4.3]], 20);
  const P = [0, 2.45, -2.4], X = [-2.55, 0, 2.55], hw = 0.86;
  gunHouse(b, {
    form: {
      side: [[-4.5, 0.92], [-5.3, 1.6], [-2.45, 4.12], [0.8, 4.4], [4.3, 4.02], [5.7, 3.05], [5.7, 1.8], [4.5, 0.92]],
      front: [[-4.1, 0.92], [-5.25, 1.75], [-5.05, 2.35], [-3.5, 4.42], [3.5, 4.42], [5.05, 2.35], [5.25, 1.75], [4.1, 0.92]],
      plan: [[-3.41, -5.32], [-5.26, -2.7], [-5.26, 3.1], [-3.5, 5.72], [3.5, 5.72], [5.26, 3.1], [5.26, -2.7], [3.41, -5.32]],
    },
    slots: X.map((x) => [x - hw, x + hw]), zc: P[2], lip: 1.36,
    cuts: (n) => (n[1] > 0.95 ? seams(0, -1.25, 1.25) : Math.abs(n[0]) > 0.7 ? seams(2, 0.9) : n[2] > 0.5 && n[1] > 0.4 ? seams(0, 0) : []),
    style: (m, n) => (n[1] < -0.3 || (n[2] > 0.6 && n[1] < 0.6) ? MAT.PAINT2 : MAT.PAINT),
    plate: { h: 0.09, gap: 0.025, bevel: 0.07, sink: 0.16 },
  });
  const roof = (x, z) => [x, (z < 0.8 ? 4.4 - (0.8 - z) * 0.0862 : 4.4 - (z - 0.8) * 0.1086) + 0.09, z];
  const tilt = (z) => (z < 0.8 ? [0, 0.996, -0.086] : [0, 0.994, 0.108]);
  b.both(() => {
    // Rangefinder ear.
    b.part(MAT.PAINT2).brush({ side: [[2.0, 2.5], [1.8, 2.9], [2.0, 3.4], [2.5, 3.6], [3.2, 3.5], [3.45, 3.0], [3.2, 2.5]], x: [3.6, 5.75] }, { bevel: 0.12, only: (p, q) => p[0] > 0.9 || q[0] > 0.9, skip: (n) => n[0] < -0.9 });
    b.part(MAT.DARK, true).brush({ side: [[1.62, 2.72], [1.62, 3.2], [2.1, 3.3], [2.1, 2.62]], x: [5.1, 5.62] }, { skip: (n) => n[2] > 0.9 });
    b.lens().poly([[5.18, 2.8, 1.61], [5.18, 3.12, 1.61], [5.54, 3.12, 1.61], [5.54, 2.8, 1.61]], 255);
    // Recognition band on the flank.
    b.part(MAT.STRIPE, true).panel([[4.96, 2.47, -0.1], [4.96, 2.47, -1.5], [3.72, 4.13, -1.5], [3.72, 4.13, -0.1]].map((p) => mad(p, [0.8, 0.6, 0], 0.08)), 0.06, 0, 0.03);
    // Sighting hood, mushroom vents, louvres, conduit, ladder.
    b.part(MAT.PAINT2).brush({ side: [[-1.55, 4.1], [-1.45, 4.62], [-1.1, 4.74], [-0.5, 4.74], [-0.2, 4.3]], x: [2.55, 3.15] }, { bevel: 0.07, only: (p, q) => p[1] > 0.5 || q[1] > 0.5, skip: (n) => n[1] < -0.9 });
    b.lens().poly([[2.64, 4.42, -1.505], [2.64, 4.58, -1.475], [3.06, 4.58, -1.475], [3.06, 4.42, -1.505]], 255);
    for (const [x, z] of [[1.0, 3.6], [2.5, 3.6]]) b.part(MAT.PAINT2, true).lathe(roof(x, z), UP, [[-0.05, 0.16], [0.2, 0.16], [0.18, 0.3], [0.28, 0.28], [0.34, 0]], 8);
    louvre(b, frame([2.2, 2.45, 5.8], [0, 0, 1], UP), 0.75, 0.45, 5);
    b.part(MAT.PIPE, true).pipe([[3.4, 1.05, 4.75], [4.75, 1.3, 2.9], [4.8, 1.3, -2.4]], 0.09, 5);
    ladder(b, frame([4.32, 1.0, 4.5], [0, 1, 0], [-0.83, 0, -0.55]), 2.6, 5, 0.24, 0.05);
    lamp(b, roof(3.2, 0.2), UP, 0.08);
    hatch(b, frame(roof(1.45, 1.5), tilt(1.5)), 0.48);
  });
  // Armoured rangefinder tube through the roof, director periscope, rear door.
  b.part(MAT.PAINT2).brush({ side: [[1.98, 4.2], [2.2, 4.55], [2.85, 4.48], [3.05, 4.1]], x: [-3.3, 3.3] }, { bevel: 0.1, only: (p, q) => p[1] > 0.5 || q[1] > 0.5, skip: (n) => n[1] < -0.9 });
  b.part(MAT.DARK, true).lathe(roof(0, 0.2), UP, [[-0.05, 0.3], [0.22, 0.3], [0.5, 0.2], [0.5, 0]], 9);
  b.lens().poly([[-0.12, 4.66, -0.06], [-0.12, 4.82, -0.02], [0.12, 4.82, -0.02], [0.12, 4.66, -0.06]], 255);
  b.part(MAT.DARK, true).brush({ x: [-0.62, 0.62], y: [1.78, 3.0], z: [5.6, 5.92] }, { bevel: 0.1, only: (p, q) => p[2] > 0.9 || q[2] > 0.9, skip: (n) => n[2] < -0.9 });
  b.part(MAT.HAZARD, true).box(0, 3.12, 5.84, 0.62, 0.05, 0.05);

  const g = new Kit(402);
  const L = 12;
  for (const x of X) {
    g.part(MAT.PAINT2).lathe([x - 0.82, 0, 0], RIGHT, [[0, 0], [0, 1.5], [1.64, 1.5], [1.64, 0]], 16);
    // Canvas blast bag in folds.
    g.part(MAT.FABRIC).lathe([x, 0, 0], FWD, [[1.2, 0.8], [1.68, 0.84], [1.84, 0.7], [2.04, 0.78], [2.2, 0.62], [2.4, 0.68], [2.52, 0.54]], 12);
    g.part(MAT.PAINT2).lathe([x, 0, 0], FWD, [[2.4, 0.56], [5.4, 0.5], [5.5, 0.43], [8.6, 0.37]], 14);
    g.part(MAT.STEEL, true).lathe([x, 0, 0], FWD, [[8.55, 0.37], [8.58, 0.41], [8.8, 0.41], [8.83, 0.36]], 14);
    g.part(MAT.PAINT2).lathe([x, 0, 0], FWD, [[8.8, 0.365], [11.3, 0.325]], 14);
    g.part(MAT.STEEL).lathe([x, 0, 0], FWD, [[11.28, 0.325], [11.42, 0.41], [L - 0.06, 0.41], [L, 0.36], [L, 0.2]], 14);
    g.part(MAT.DARK).lathe([x, 0, 0], FWD, [[L, 0.2], [L - 1.1, 0.19], [L - 1.1, 0]], 10);
  }
  return { b, g, pivot: P, muzzles: X.map((x) => [x, 0, -L]), recoil: 0.95, height: 4.9 };
}

/**
 * Particle lance: accelerator chamber between two cheeks, a long emitter in magnet rings, a focusing head with four prongs.
 * Spinal weapon of the lancer and turret on stations, so the tail is short enough to clear the deck at full elevation.
 * NOZZLE parts (lens, slits between the rings) glow with the throttle value of the instance: 0 idle, 1 charged or burning.
 */
function beam() {
  const K = 1.3, b = new Kit(451, 1, K);
  b.part(MAT.PAINT2).lathe([0, 0, 0], UP, [[0, 0], [0, 4.2], [0.34, 4.2], [0.46, 3.95], [0.46, 3.7]], 24);
  b.part(MAT.DARK).lathe([0, 0, 0], UP, [[0.4, 3.7], [0.72, 3.7]], 20);
  b.part(MAT.PAINT2).brush({ plan: [[-2.3, -3.9], [-3.85, -2.3], [-3.85, 2.5], [-2.7, 3.9], [2.7, 3.9], [3.85, 2.5], [3.85, -2.3], [2.3, -3.9]], y: [0.62, 0.95] }, { bevel: 0.08, only: (p, q) => p[1] > 0.9 || q[1] > 0.9, skip: (n) => n[1] < -0.9, ao: 195 });
  const cheek = [[-3.3, 0.93], [-3.05, 1.75], [-1.35, 5.15], [-0.75, 5.6], [0.75, 5.6], [1.35, 5.2], [2.9, 2.5], [3.15, 0.93]];
  b.both(() => {
    b.part(MAT.DARK); for (const f of solid([...shrink(planesOf({ side: cheek }), 0.1), ...planesOf({ x: [1.98, 3.0], cut: [[[1, 0.42, 0], 4.64]] })])) if (f.n[1] > -0.9) b.poly(f.pts, 150, f.n);
    const skin = solid(planesOf({ side: cheek, x: [1.95, 3.1], cut: [[[1, 0.42, 0], 4.75]] })).filter((f) => f.n[0] > -0.5 && f.n[1] > -0.9);
    plates(b, skin, [...seams(1, 2.35), ...seams(2, 0.1)], (m, n) => (n[1] > 0.3 || (n[0] > 0.8 && m[1] > 2.35) ? MAT.PAINT : MAT.PAINT2), { h: 0.07, gap: 0.02, bevel: 0.06, sink: 0.1, min: 0.05 });
    // Trunnion with bolted cap.
    b.part(MAT.STEEL).lathe([2.95, 4.5, 0], RIGHT, [[0, 0.86], [0.26, 0.78], [0.26, 0.55], [0.5, 0.48], [0.5, 0]], 14);
    b.part(MAT.DARK, true);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; b.lathe([3.2, 4.5 + Math.sin(a) * 0.66, Math.cos(a) * 0.66], RIGHT, [[0, 0.07], [0.09, 0.07], [0.09, 0]], 4); }
    b.part(MAT.STRIPE, true).panel([[3.11, 1.35, 0.95], [3.11, 1.35, 0.35], [3.11, 2.15, 0.35], [3.11, 2.15, 0.95]].reverse().map((p) => mad(p, RIGHT, 0.05)).reverse(), 0.03, 0, 0.02);
    // Capacitor bank behind the cheek, bus bar, feed into the trunnion.
    for (let i = 0; i < 3; i++) {
      const x = 1.0 + i * 0.86, z = 3.12 - i * 0.12;
      b.part(i % 2 ? MAT.PAINT2 : MAT.PAINT).lathe([x, 0.94, z], UP, [[0, 0.37], [1.15, 0.37], [1.3, 0.22], [1.3, 0]], 10);
      b.part(MAT.HAZARD, true).lathe([x, 1.72, z], UP, [[0, 0.38], [0.14, 0.38]], 10);
      b.part(MAT.STEEL, true).lathe([x, 2.2, z], UP, [[0, 0.09], [0.24, 0.07]], 5);
    }
    b.part(MAT.PIPE, true).bar([0.75, 2.46, 3.16], [2.95, 2.46, 2.84], 0.2, 0.08);
    b.part(MAT.PIPE, true).pipe([[2.7, 2.46, 2.86], [3.3, 2.75, 2.2], [3.38, 3.7, 0.9], [3.34, 4.2, 0.35]], 0.12, 6);
    // Coolant feed from the deck into the chamber, radiator stack in front of the cheek.
    b.part(MAT.PIPE, true).pipe([[1.55, 0.95, -2.2], [1.55, 2.3, -2.2], [1.5, 2.9, -1.7]], 0.15, 6); b.pipe([[1.12, 0.95, -2.2], [1.12, 2.2, -2.2], [1.2, 2.9, -1.6]], 0.11, 6);
    b.part(MAT.RADIATOR, true); for (let i = 0; i < 6; i++) b.box(3.5, 1.45, -1.55 + i * 0.3, 0.3, 0.5, 0.05, true);
    b.part(MAT.STEEL, true).bar([3.5, 1.98, -1.7], [3.5, 1.98, 0.1], 0.66, 0.07);
    lamp(b, [2.45, 5.66, 0.2], UP, 0.08);
  });
  // Director head on the right cheek, cable trunk across the front of the turntable.
  b.part(MAT.PAINT2).brush({ side: [[-0.62, 5.6], [-0.62, 6.15], [-0.42, 6.36], [0.45, 6.3], [0.55, 5.6]], x: [2.05, 2.8] }, { bevel: 0.07, only: (p, q) => p[1] > 0.5 || q[1] > 0.5, skip: (n) => n[1] < -0.9 });
  b.lens().poly([[2.14, 5.8, -0.625], [2.14, 6.1, -0.625], [2.7, 6.1, -0.625], [2.7, 5.8, -0.625]], 255);
  b.part(MAT.MACHINE, true).brush({ side: [[-3.4, 0.93], [-3.2, 1.35], [-2.3, 1.35], [-2.1, 0.93]], x: [-1.7, 1.7] }, { bevel: 0.06, skip: (n) => n[1] < -0.9 });

  const g = new Kit(452, 1, K);
  const Z0 = -2.5, Z1 = -17.2, LENS = -18.75, TIP = -21;
  // Accelerator chamber: plated octagon with injector and heat exchanger at the back.
  const chamber = { side: [[2.5, -1.2], [3.1, -0.7], [3.1, 0.75], [2.4, 1.38], [-1.9, 1.38], [-2.7, 0.95], [-2.7, -0.95], [-1.9, -1.34], [1.6, -1.34]], front: [[-0.75, -1.38], [-1.5, -0.75], [-1.5, 0.75], [-0.8, 1.42], [0.8, 1.42], [1.5, 0.75], [1.5, -0.75], [0.75, -1.38]] };
  g.part(MAT.DARK); for (const f of solid(shrink(planesOf(chamber), 0.09))) g.poly(f.pts, 140, f.n);
  plates(g, solid(planesOf(chamber)), [...seams(2, -0.9, 1.05)], (m, n) => (Math.abs(n[2]) > 0.95 ? MAT.PAINT2 : n[1] < -0.3 ? MAT.PAINT2 : m[2] > 1.05 && Math.abs(n[0]) > 0.9 ? MAT.PAINT2 : MAT.PAINT), { h: 0.05, gap: 0.02, bevel: 0.045, sink: 0.09, min: 0.06 });
  g.part(MAT.STEEL).lathe([0, 0, 3.05], [0, 0, 1], [[0, 0.62], [0.16, 0.6], [0.2, 0.42], [0.42, 0.36], [0.42, 0]], 12);
  g.part(MAT.STRIPE, true).brush({ x: [-0.72, 0.72], y: [1.42, 1.485], z: [0.2, 0.75] }, { skip: (n) => n[1] < -0.9 });
  louvre(g, frame([0, 1.47, 1.7], UP), 0.6, 0.45, 5);
  g.both(() => {
    louvre(g, frame([1.555, 0, 1.75], RIGHT, FWD), 0.45, 0.5, 5, MAT.STEEL);
    g.part(MAT.PIPE, true).pipe([[0.42, -0.2, 3.2], [0.9, -0.2, 3.45], [1.2, -0.62, 3.0], [1.42, -0.98, 2.3], [1.42, -1.1, -1.5]], 0.1, 6);
  });
  // Emitter: dark tube, magnet rings that get smaller to the front, glowing slits between them.
  g.part(MAT.DARK).lathe([0, 0, Z0], FWD, [[0, 0.8], [-Z1 + Z0, 0.56]], 14);
  const N = 8, step = (Z0 - Z1) / N, R = (z) => 1.52 - 0.34 * ((Z0 - z) / (Z0 - Z1));
  for (let i = 0; i < N; i++) {
    const z = Z0 - 0.42 - i * step, r = R(z), w = 0.92;
    g.part(i % 3 === 1 ? MAT.PAINT2 : MAT.PAINT).lathe([0, 0, z], FWD, [[0, 0.6], [0, r - 0.16], [0.14, r], [w - 0.14, r], [w, r - 0.16], [w, 0.6]], 8, { flat: true });
    g.part(MAT.STEEL).lathe([0, 0, z - w], FWD, [[-0.02, r - 0.34], [0.16, r - 0.34], [0.16, 0.6]], 16);
    g.part(MAT.PIPE, true); for (const a of [0.24, 0.42]) g.lathe([0, 0, z - w - a], FWD, [[0, 0.6], [0, r - 0.52], [0.1, r - 0.52], [0.1, 0.6]], 12);
    if (i % 2 === 0) g.part(MAT.NOZZLE, true).lathe([0, 0, z - w - 0.62], FWD, [[0, 0.62], [0, 0.72], [0.09, 0.72], [0.09, 0.62]], 12);
    // Clamps on the corners of the ring.
    if (i % 2) { g.part(MAT.DARK, true); for (const [x, y] of [[1, 0], [-1, 0], [0, -1]]) g.box(x * (r + 0.02), y * (r + 0.02), z - w / 2, x ? 0.07 : 0.26, y ? 0.07 : 0.26, 0.26); }
  }
  // Backbone above and tray below hold the rings together, coolant lines run along the flanks.
  for (let i = 0; i + 1 < N; i++) {
    const z = Z0 - 0.42 - i * step - 0.86, z1 = z - step + 1.0, y = R(z);
    g.part(i % 2 ? MAT.PAINT2 : MAT.PAINT).brush({ side: [[z, y - 0.42], [z, y - 0.06], [z1, y - 0.12], [z1, y - 0.46]], x: [-0.36, 0.36] }, { bevel: 0.05, only: (p, q) => p[1] > 0.5 || q[1] > 0.5, skip: (n) => Math.abs(n[2]) > 0.9 });
    g.part(MAT.MACHINE, true).brush({ x: [-0.3, 0.3], y: [0.42 - y, 0.68 - y], z: [z1, z] }, { skip: (n) => Math.abs(n[2]) > 0.9 });
  }
  g.both(() => {
    for (const [a, r, m] of [[0.42, 0.095, MAT.PIPE], [0.05, 0.075, MAT.STEEL], [-0.3, 0.095, MAT.PIPE]]) g.part(m, true).pipe([[1.35, a + 0.3, Z0 + 0.4], [1.36 * 0.98, a, Z0 - 0.25], [0.98, a * 0.8, Z1 + 0.5], [0.7, a * 0.6, Z1 - 0.3]], r, 5);
  });
  // Focusing head: collar, four prongs around the open lens, field coils between them.
  g.part(MAT.PAINT2).lathe([0, 0, Z1 + 0.15], FWD, [[0, 0.7], [0.1, 1.05], [0.42, 1.42], [1.3, 1.42], [1.42, 1.3], [1.42, 0.86]], 8, { flat: true });
  g.part(MAT.STRIPE, true).lathe([0, 0, Z1 - 0.45], FWD, [[0, 1.43], [0.26, 1.43]], 8, { flat: true });
  g.part(MAT.STEEL).lathe([0, 0, Z1 - 1.2], FWD, [[0, 1.12], [0.32, 1.06], [0.36, 0.92], [0.36, 0.74]], 16);
  g.part(MAT.DARK).lathe([0, 0, LENS], FWD, [[0.02, 0.74], [-0.42, 0.56]], 16, { ao: 130 });
  g.part(MAT.NOZZLE).lathe([0, 0, LENS + 0.42], FWD, [[0, 0.57], [0.16, 0.34], [0.2, 0]], 16);
  for (let i = 0; i < 4; i++) g.put(turnZ((i + 0.5) / 4 * TAU), () => {
    g.part(MAT.PAINT).brush({ side: [[-18.1, 0.98], [-18.1, 1.5], [-18.9, 1.62], [-20.3, 1.34], [TIP, 0.86], [TIP, 0.7], [-20.2, 0.84], [-19.2, 0.94]], x: [-0.3, 0.3], cut: [[[1, 0.55, 0], 1.02], [[-1, 0.55, 0], 1.02]] }, { bevel: 0.05 });
    g.part(MAT.STEEL, true).brush({ side: [[-18.9, 0.8], [-18.9, 0.96], [-20.6, 0.8], [-20.6, 0.68]], x: [-0.13, 0.13] });
    g.part(MAT.DARK, true).box(0, 1.6, -18.7, 0.18, 0.07, 0.4);
  });
  g.part(MAT.STEEL, true).lathe([0, 0, -19.55], FWD, [[0, 1.24], [0.14, 1.24], [0.14, 1.12], [0, 1.12], [0, 1.24]], 16);
  return { b, g, pivot: [0, 4.5 * K, 0], muzzles: [[0, 0, LENS * K]], recoil: 0, height: 6.4 * K };
}

/** Every type buildTurret knows. props.js makes one instance set for each. */
/** How far the lance reaches out in front of its mount, for whoever frames the whole ship. */
export const LANCE = 27.3;
export const TURRET_TYPES = ['pdc', 'cannon', 'rail', 'heavy', 'beam'];

export function buildTurret(type) {
  const { b, g, pivot, muzzles, recoil, height } = { pdc, cannon, rail, heavy, beam }[type]();
  return { yaw: b.finish(1), gun: g.finish(1), pivot, muzzles, recoil, height };
}
