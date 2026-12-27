/**
 * Meshing of analytic surfaces. A surface is a function (u, v) -> point; panels are cut out of it with
 * polygons in (u, v), so shut lines, windows, lamp openings and wheel arches get exact edges while the
 * normals come from the function itself and never depend on the triangulation.
 */
import * as THREE from 'three';

export type P2 = readonly [number, number];
export type Poly = P2[];
export type SurfaceFn = (u: number, v: number, out: THREE.Vector3) => THREE.Vector3;

export interface TessOptions {
  columns: number[];
  /** v values of one column; every column must return the same number of values, ascending. */
  rows: (u: number) => number[];
  point: SurfaceFn;
  /** Normal = cross(dP/du, dP/dv) * sign. */
  sign?: 1 | -1;
  /** Keep only what lies inside these polygons. */
  only?: Poly[];
  /** Cut these polygons away. */
  holes?: Poly[];
  /** Shift along the normal (negative = inward). */
  offset?: number;
  /** Step for the numeric derivatives. */
  h?: number;
}

interface Tri {
  poly: Poly;
  minU: number;
  maxU: number;
  minV: number;
  maxV: number;
}

function signedArea(poly: Poly): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

function bounds(poly: Poly): Tri {
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const [u, v] of poly) {
    minU = Math.min(minU, u);
    maxU = Math.max(maxU, u);
    minV = Math.min(minV, v);
    maxV = Math.max(maxV, v);
  }
  return { poly, minU, maxU, minV, maxV };
}

/** Counter clockwise triangles of a simple polygon. */
function triangles(poly: Poly): Tri[] {
  const contour = poly.map(([u, v]) => new THREE.Vector2(u, v));
  const faces = THREE.ShapeUtils.triangulateShape(contour, []);
  const out: Tri[] = [];
  for (const f of faces) {
    let tri: Poly = f.map((i) => [contour[i].x, contour[i].y] as P2);
    const a = signedArea(tri);
    if (Math.abs(a) < 1e-10) continue;
    if (a < 0) tri = [tri[0], tri[2], tri[1]];
    out.push(bounds(tri));
  }
  return out;
}

/** Part of `poly` on one side of the line a->b (left side when `left`). */
function clipHalf(poly: Poly, a: P2, b: P2, left: boolean): Poly {
  const out: P2[] = [];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const sgn = left ? 1 : -1;
  const side = (p: P2): number => sgn * (dx * (p[1] - a[1]) - dy * (p[0] - a[0]));
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const sp = side(p);
    const sq = side(q);
    if (sp >= 0) out.push(p);
    if (sp * sq < 0) {
      const t = sp / (sp - sq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}

function usable(poly: Poly): boolean {
  return poly.length >= 3 && Math.abs(signedArea(poly)) > 2e-8;
}

function intersect(subject: Poly, clip: Poly): Poly {
  let out = subject;
  for (let i = 0; i < clip.length && out.length; i++) {
    out = clipHalf(out, clip[i], clip[(i + 1) % clip.length], true);
  }
  return out;
}

function subtract(subject: Poly, clip: Poly): Poly[] {
  const out: Poly[] = [];
  let rest = subject;
  for (let i = 0; i < clip.length; i++) {
    const a = clip[i];
    const b = clip[(i + 1) % clip.length];
    const outside = clipHalf(rest, a, b, false);
    if (usable(outside)) out.push(outside);
    rest = clipHalf(rest, a, b, true);
    if (!usable(rest)) break;
  }
  return out;
}

function overlaps(a: Tri, b: Tri): boolean {
  return a.minU < b.maxU && a.maxU > b.minU && a.minV < b.maxV && a.maxV > b.minV;
}

function inside(poly: Poly, u: number, v: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a[1] > v !== b[1] > v && u < ((b[0] - a[0]) * (v - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
}

const turn = (a: P2, b: P2, c: P2): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/**
 * Does the outline of `poly` reach into the (counter clockwise) triangle? If not, the triangle is
 * either entirely inside or entirely outside and must not be cut up by the polygon's triangulation.
 */
function crosses(poly: Poly, tri: Poly): boolean {
  const [a, b, c] = tri;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    if (turn(a, b, p) >= 0 && turn(b, c, p) >= 0 && turn(c, a, p) >= 0) return true;
    for (const [m, n] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      if (turn(m, n, p) * turn(m, n, q) <= 0 && turn(p, q, m) * turn(p, q, n) <= 0) return true;
    }
  }
  return false;
}

interface Shape {
  outline: Tri;
  parts: Tri[];
}

const shape = (poly: Poly): Shape => ({ outline: bounds(poly), parts: triangles(poly) });

export class GeometryBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly indices: number[] = [];
  private readonly seen = new Map<string, number>();

  vertex(p: THREE.Vector3, n: THREE.Vector3, u = 0, v = 0): number {
    const key = `${Math.round(p.x * 2e4)},${Math.round(p.y * 2e4)},${Math.round(p.z * 2e4)},${Math.round(n.x * 60)},${Math.round(n.y * 60)},${Math.round(n.z * 60)}`;
    let i = this.seen.get(key);
    if (i === undefined) {
      i = this.positions.length / 3;
      this.positions.push(p.x, p.y, p.z);
      this.normals.push(n.x, n.y, n.z);
      this.uvs.push(u, v);
      this.seen.set(key, i);
    }
    return i;
  }

  /** Add a triangle, winding chosen so that it faces along its vertex normals. */
  triangle(a: number, b: number, c: number): void {
    if (a === b || b === c || a === c) return;
    const p = this.positions;
    const n = this.normals;
    const abx = p[b * 3] - p[a * 3];
    const aby = p[b * 3 + 1] - p[a * 3 + 1];
    const abz = p[b * 3 + 2] - p[a * 3 + 2];
    const acx = p[c * 3] - p[a * 3];
    const acy = p[c * 3 + 1] - p[a * 3 + 1];
    const acz = p[c * 3 + 2] - p[a * 3 + 2];
    const fx = aby * acz - abz * acy;
    const fy = abz * acx - abx * acz;
    const fz = abx * acy - aby * acx;
    if (fx * fx + fy * fy + fz * fz < 1e-18) return;
    const dot =
      fx * (n[a * 3] + n[b * 3] + n[c * 3]) +
      fy * (n[a * 3 + 1] + n[b * 3 + 1] + n[c * 3 + 1]) +
      fz * (n[a * 3 + 2] + n[b * 3 + 2] + n[c * 3 + 2]);
    if (dot >= 0) this.indices.push(a, b, c);
    else this.indices.push(a, c, b);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    g.setIndex(this.indices);
    g.computeBoundingSphere();
    return g;
  }
}

export function tessellate(o: TessOptions): THREE.BufferGeometry {
  const sign = o.sign ?? 1;
  const offset = o.offset ?? 0;
  // small step: creases have rows only millimetres apart and the difference must not straddle them
  const h = o.h ?? 2e-5;
  const only = o.only?.map(shape);
  const holes = o.holes?.map(shape) ?? [];
  const builder = new GeometryBuilder();
  const du = new THREE.Vector3();
  const dv = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const nrm = new THREE.Vector3();

  const normalAt = (u: number, v: number, out: THREE.Vector3): THREE.Vector3 => {
    for (let k = 1; k <= 64; k *= 4) {
      const e = h * k;
      o.point(u + e, v, du).sub(o.point(u - e, v, tmp));
      o.point(u, v + e, dv).sub(o.point(u, v - e, tmp));
      out.crossVectors(du, dv);
      const len = out.length();
      if (len > 1e-14) return out.multiplyScalar(sign / len);
    }
    return out.set(0, 1, 0);
  };

  const emit = (poly: Poly): void => {
    let cu = 0;
    let cv = 0;
    for (const [u, v] of poly) {
      cu += u;
      cv += v;
    }
    cu /= poly.length;
    cv /= poly.length;
    const ids = poly.map(([u, v]) => {
      // the normal is taken just inside the piece, so edges along a crease stay sharp
      normalAt(u + (cu - u) * 0.03, v + (cv - v) * 0.03, nrm);
      o.point(u, v, pos);
      if (offset) pos.addScaledVector(nrm, offset);
      return builder.vertex(pos, nrm, u, v);
    });
    for (let i = 1; i + 1 < ids.length; i++) builder.triangle(ids[0], ids[i], ids[i + 1]);
  };

  const handle = (a: P2, b: P2, c: P2): void => {
    let tri: Poly = [a, b, c];
    const area = signedArea(tri);
    if (Math.abs(area) < 2e-8) return;
    if (area < 0) tri = [a, c, b];
    const box = bounds(tri);
    const centre: P2 = [(tri[0][0] + tri[1][0] + tri[2][0]) / 3, (tri[0][1] + tri[1][1] + tri[2][1]) / 3];
    let pieces: Poly[] = [tri];
    if (only) {
      pieces = [];
      for (const k of only) {
        if (!overlaps(box, k.outline)) continue;
        if (!crosses(k.outline.poly, tri)) {
          if (inside(k.outline.poly, centre[0], centre[1])) pieces.push(tri);
          continue;
        }
        for (const t of k.parts) {
          if (!overlaps(box, t)) continue;
          const part = intersect(tri, t.poly);
          if (usable(part)) pieces.push(part);
        }
      }
    }
    for (const hole of holes) {
      if (!pieces.length) break;
      if (!overlaps(box, hole.outline)) continue;
      if (!crosses(hole.outline.poly, tri)) {
        if (inside(hole.outline.poly, centre[0], centre[1])) pieces = [];
        continue;
      }
      for (const t of hole.parts) {
        if (!overlaps(box, t)) continue;
        pieces = pieces.flatMap((p) => (usable(intersect(p, t.poly)) ? subtract(p, t.poly) : [p]));
      }
    }
    for (const p of pieces) emit(p);
  };

  let prevRows = o.rows(o.columns[0]);
  for (let i = 0; i + 1 < o.columns.length; i++) {
    const u0 = o.columns[i];
    const u1 = o.columns[i + 1];
    const nextRows = o.rows(u1);
    for (let k = 0; k + 1 < prevRows.length; k++) {
      const a: P2 = [u0, prevRows[k]];
      const b: P2 = [u1, nextRows[k]];
      const c: P2 = [u1, nextRows[k + 1]];
      const d: P2 = [u0, prevRows[k + 1]];
      handle(a, b, c);
      handle(a, c, d);
    }
    prevRows = nextRows;
  }
  return builder.build();
}

/** Mirror across the YZ plane (x -> -x). */
export function mirrorX(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = source.clone();
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  for (let i = 0; i < p.count; i++) {
    p.setX(i, -p.getX(i));
    n.setX(i, -n.getX(i));
  }
  const index = g.getIndex();
  if (index) {
    for (let i = 0; i < index.count; i += 3) {
      const b = index.getX(i + 1);
      index.setX(i + 1, index.getX(i + 2));
      index.setX(i + 2, b);
    }
  } else {
    for (const attribute of Object.values(g.attributes) as THREE.BufferAttribute[]) {
      const size = attribute.itemSize;
      const a = attribute.array;
      for (let i = 0; i < attribute.count; i += 3) {
        for (let k = 0; k < size; k++) {
          const b = a[(i + 1) * size + k];
          a[(i + 1) * size + k] = a[(i + 2) * size + k];
          a[(i + 2) * size + k] = b;
        }
      }
    }
  }
  g.computeBoundingSphere();
  return g;
}

/** Quads covering a polyline with a given width, in (u, v) space. */
export function strip(points: P2[], width: number): Poly[] {
  const quads: Poly[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [au, av] = points[i];
    const [bu, bv] = points[i + 1];
    const len = Math.hypot(bu - au, bv - av);
    if (len < 1e-6) continue;
    const tu = (bu - au) / len;
    const tv = (bv - av) / len;
    const nu = -tv * (width / 2);
    const nv = tu * (width / 2);
    const e = width * 0.35;
    const a: P2 = [au - tu * e, av - tv * e];
    const b: P2 = [bu + tu * e, bv + tv * e];
    quads.push([
      [a[0] - nu, a[1] - nv],
      [b[0] - nu, b[1] - nv],
      [b[0] + nu, b[1] + nv],
      [a[0] + nu, a[1] + nv],
    ]);
  }
  return quads;
}

/** Closed polyline version of `strip`. */
export function outline(poly: Poly, width: number): Poly[] {
  return strip([...poly, poly[0]], width);
}

/** Rounds the corners of a polygon (quadratic fillets of radius r in parameter units). */
export function rounded(poly: Poly, r: number, steps = 4): Poly {
  const out: P2[] = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p = poly[(i + n - 1) % n];
    const c = poly[i];
    const q = poly[(i + 1) % n];
    const l1 = Math.hypot(p[0] - c[0], p[1] - c[1]);
    const l2 = Math.hypot(q[0] - c[0], q[1] - c[1]);
    const a = Math.min(r, l1 * 0.45) / (l1 || 1);
    const b = Math.min(r, l2 * 0.45) / (l2 || 1);
    const s: P2 = [c[0] + (p[0] - c[0]) * a, c[1] + (p[1] - c[1]) * a];
    const e: P2 = [c[0] + (q[0] - c[0]) * b, c[1] + (q[1] - c[1]) * b];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      out.push([
        (1 - t) * (1 - t) * s[0] + 2 * t * (1 - t) * c[0] + t * t * e[0],
        (1 - t) * (1 - t) * s[1] + 2 * t * (1 - t) * c[1] + t * t * e[1],
      ]);
    }
  }
  return out;
}

/** Move every vertex toward (positive) or away from the centroid by `d`. Approximate inset. */
export function inset(poly: Poly, d: number): Poly {
  let cu = 0;
  let cv = 0;
  for (const [u, v] of poly) {
    cu += u;
    cv += v;
  }
  cu /= poly.length;
  cv /= poly.length;
  const orientation = Math.sign(signedArea(poly)) || 1;
  const n = poly.length;
  return poly.map((c, i) => {
    const p = poly[(i + n - 1) % n];
    const q = poly[(i + 1) % n];
    const edge = (a: P2, b: P2): [number, number] => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(-(b[1] - a[1]) / len) * orientation, ((b[0] - a[0]) / len) * orientation];
    };
    const a = edge(p, c);
    const b = edge(c, q);
    let mu = a[0] + b[0];
    let mv = a[1] + b[1];
    const len = Math.hypot(mu, mv) || 1;
    mu /= len;
    mv /= len;
    const cos = Math.max(0.45, mu * a[0] + mv * a[1]);
    return [c[0] + (mu * d) / cos, c[1] + (mv * d) / cos] as P2;
  });
}

/** Vertical band between the outer and inner edge of an opening: walls of recesses. */
export function walls(
  point: SurfaceFn,
  poly: Poly,
  from: number,
  to: number,
  sign: 1 | -1,
  segment = 0.03,
): THREE.BufferGeometry {
  const dense: P2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / segment));
    for (let k = 0; k < n; k++) dense.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  const du = new THREE.Vector3();
  const dv = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const at = (p: P2, depth: number): THREE.Vector3 => {
    const e = 3e-4;
    point(p[0] + e, p[1], du).sub(point(p[0] - e, p[1], tmp));
    point(p[0], p[1] + e, dv).sub(point(p[0], p[1] - e, tmp));
    const n = new THREE.Vector3().crossVectors(du, dv).normalize().multiplyScalar(sign);
    return point(p[0], p[1], new THREE.Vector3()).addScaledVector(n, depth);
  };
  const positions: number[] = [];
  const indices: number[] = [];
  dense.forEach((p) => {
    const a = at(p, from);
    const b = at(p, to);
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
  });
  const n = dense.length;
  for (let i = 0; i < n; i++) {
    const a = i * 2;
    const b = ((i + 1) % n) * 2;
    indices.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((positions.length / 3) * 2).fill(0), 2));
  g.computeBoundingSphere();
  return g;
}
