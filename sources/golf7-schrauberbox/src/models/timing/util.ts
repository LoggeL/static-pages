/** Geometry, texture and part-handle helpers of the timing module. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PartHandle, PartId } from '../../core/types';

export type V3 = [number, number, number];

export const v3 = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
export const rad = THREE.MathUtils.degToRad;
export const clamp01 = (t: number): number => THREE.MathUtils.clamp(t, 0, 1);
export const smooth = (t: number): number => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};
/** Progress of the sub range [a, b] of t. */
export const span = (t: number, a: number, b: number): number => smooth((t - a) / (b - a));

/** Deterministic random numbers, so that wear and grime look the same on every start. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Geometry primitives
// ---------------------------------------------------------------------------

const AXES = { x: v3(1, 0, 0), y: v3(0, 1, 0), z: v3(0, 0, 1) };
export type Axis = 'x' | 'y' | 'z' | THREE.Vector3;

const axisVec = (axis: Axis): THREE.Vector3 => (typeof axis === 'string' ? AXES[axis] : axis.clone().normalize());

// Segment counts follow the size of a feature: this keeps the whole module light enough for phones.

export function boxG(w: number, h: number, d: number, radius = 0): THREE.BufferGeometry {
  const r = Math.min(radius, w / 2.02, h / 2.02, d / 2.02);
  if (r < 0.0011) return new THREE.BoxGeometry(w, h, d);
  return new RoundedBoxGeometry(w, h, d, r >= 0.011 ? 2 : 1, r);
}

/** Segments around a circle of this radius, never more than asked for. */
function around(radius: number, wanted: number): number {
  const cap = radius < 0.0048 ? 10 : radius < 0.008 ? 14 : radius < 0.014 ? 18 : radius < 0.028 ? 24 : radius < 0.05 ? 32 : 48;
  return Math.min(wanted, cap);
}

/** Cylinder or cone, centred, along `axis`. r1 is the radius at the +axis end. */
export function cylG(r1: number, r2: number, length: number, axis: Axis = 'y', segments = 24, open = false): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r1, r2, length, around(Math.max(r1, r2), segments), 1, open);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(AXES.y, axisVec(axis)));
  return g;
}

/**
 * Solid of revolution around local Z; profile points are [radius, z]. Edges stay crisp. The profile may
 * be listed in either direction: faces always point outward.
 */
export function latheZ(profile: [number, number][], segments = 40, crease = 36): THREE.BufferGeometry {
  // signed area in the (radius, z) half plane: LatheGeometry wants it counter-clockwise
  const area = profile.reduce((sum, [r, z], i) => {
    const [r2, z2] = profile[(i + 1) % profile.length];
    return sum + r * z2 - r2 * z;
  }, 0);
  const points = area < 0 ? [...profile].reverse() : profile;
  const g = new THREE.LatheGeometry(
    points.map(([r, z]) => new THREE.Vector2(r, z)),
    around(Math.max(...points.map(([r]) => r)), segments),
  );
  g.rotateX(Math.PI / 2);
  const out = toCreasedNormals(g, rad(crease));
  g.dispose();
  return out;
}

/** Extrusion of a shape in local XY from z0 to z1. */
export function extrudeG(shape: THREE.Shape, z0: number, z1: number, bevel = 0.001, curve = 9): THREE.BufferGeometry {
  const depth = Math.max(0.0002, z1 - z0 - bevel * 2);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 1,
    curveSegments: curve,
  });
  g.translate(0, 0, z0 + bevel);
  const out = toCreasedNormals(g, rad(38));
  g.dispose();
  return out;
}

export function tubeG(points: THREE.Vector3[], radius: number, segments = 40, radial = 10): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const sides = Math.min(radial, radius < 0.0048 ? 6 : radius < 0.012 ? 8 : 12);
  const along = Math.min(segments, Math.max(6, Math.ceil(curve.getLength() / 0.007)));
  return new THREE.TubeGeometry(curve, along, radius, sides, false);
}

export function torusG(radius: number, tube: number, axis: Axis = 'z', radial = 8, segments = 36, arc = Math.PI * 2): THREE.BufferGeometry {
  const sides = Math.min(radial, tube < 0.0013 ? 4 : tube < 0.0032 ? 6 : 8);
  const g = new THREE.TorusGeometry(radius, tube, sides, Math.min(segments, radius < 0.008 ? 14 : radius < 0.016 ? 20 : radius < 0.035 ? 28 : 40), arc);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(AXES.z, axisVec(axis)));
  return g;
}

export function polyShape(points: [number, number][]): THREE.Shape {
  const s = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
}

/** Polygon with rounded corners. */
export function roundPoly(points: [number, number][], radius: number): THREE.Shape {
  const s = new THREE.Shape();
  const n = points.length;
  const P = points.map(([x, y]) => new THREE.Vector2(x, y));
  for (let i = 0; i < n; i++) {
    const prev = P[(i - 1 + n) % n];
    const cur = P[i];
    const next = P[(i + 1) % n];
    const a = prev.clone().sub(cur);
    const b = next.clone().sub(cur);
    const r = Math.min(radius, a.length() * 0.45, b.length() * 0.45);
    const p0 = cur.clone().addScaledVector(a.normalize(), r);
    const p1 = cur.clone().addScaledVector(b.normalize(), r);
    if (i === 0) s.moveTo(p0.x, p0.y);
    else s.lineTo(p0.x, p0.y);
    s.quadraticCurveTo(cur.x, cur.y, p1.x, p1.y);
  }
  s.closePath();
  return s;
}

export function circle(radius: number, x = 0, y = 0, clockwise = false): THREE.Path {
  const p = new THREE.Path();
  p.absarc(x, y, radius, 0, Math.PI * 2, clockwise);
  return p;
}

export function ringShape(outer: number, inner: number): THREE.Shape {
  const s = new THREE.Shape();
  s.absarc(0, 0, outer, 0, Math.PI * 2, false);
  if (inner > 0) s.holes.push(circle(inner, 0, 0, true));
  return s;
}

/** Curved slot or window between radii r0 and r1 from angle a0 to a1 (degrees), rounded ends. */
export function arcSlot(r0: number, r1: number, a0: number, a1: number): THREE.Path {
  const p = new THREE.Path();
  const mid = (r0 + r1) / 2;
  const half = (r1 - r0) / 2;
  const s = rad(a0);
  const e = rad(a1);
  p.absarc(0, 0, r1, s, e, false);
  p.absarc(mid * Math.cos(e), mid * Math.sin(e), half, e, e + Math.PI, false);
  p.absarc(0, 0, r0, e, s, true);
  p.absarc(mid * Math.cos(s), mid * Math.sin(s), half, s + Math.PI, s + Math.PI * 2, false);
  return p;
}

/** Capsule outline from (x0,y0) to (x1,y1) with end radii r0, r1. */
export function capsule(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): THREE.Shape {
  const s = new THREE.Shape();
  const d = Math.hypot(x1 - x0, y1 - y0);
  const base = Math.atan2(y1 - y0, x1 - x0);
  const beta = Math.acos(THREE.MathUtils.clamp((r0 - r1) / d, -1, 1));
  s.absarc(x0, y0, r0, base + beta, base - beta + Math.PI * 2, false);
  s.absarc(x1, y1, r1, base - beta, base + beta, false);
  s.closePath();
  return s;
}

/** Thread-like shank along -Z from z = 0 to z = -length. */
export function threadG(radius: number, length: number, pitch = radius * 0.5, segments = 8): THREE.BufferGeometry {
  const profile: [number, number][] = [[0.0001, -length]];
  const turns = Math.max(2, Math.floor((length * 0.72) / pitch));
  const start = -length;
  profile.push([radius * 0.8, start]);
  for (let i = 0; i < turns; i++) {
    const z = start + 0.001 + i * pitch;
    profile.push([radius, z + pitch * 0.3], [radius * 0.84, z + pitch * 0.75]);
  }
  profile.push([radius * 0.97, start + 0.002 + turns * pitch],
    [radius * 0.97, -radius * 0.14], [radius * 0.83, 0], [0, 0]);
  return latheZ(profile, segments, 30);
}

// ---------------------------------------------------------------------------
// Merging
// ---------------------------------------------------------------------------

/** World-metre box projection per triangle: gives every surface evenly scaled texture coordinates. */
function boxUV(geometry: THREE.BufferGeometry): void {
  const p = geometry.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  const e = new THREE.Vector3();
  for (let i = 0; i + 2 < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    n.subVectors(c, b).cross(e.subVectors(a, b));
    const ax = Math.abs(n.x);
    const ay = Math.abs(n.y);
    const az = Math.abs(n.z);
    [a, b, c].forEach((q, k) => {
      const o = (i + k) * 2;
      if (ax >= ay && ax >= az) {
        uv[o] = q.z;
        uv[o + 1] = q.y;
      } else if (ay >= az) {
        uv[o] = q.x;
        uv[o + 1] = q.z;
      } else {
        uv[o] = q.x;
        uv[o + 1] = q.y;
      }
    });
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export interface Place {
  at?: V3;
  /** Euler angles, radians. */
  rot?: V3;
  quat?: THREE.Quaternion;
  scale?: V3;
}

/**
 * Collects geometry per material and turns it into one mesh per material, which keeps the number of
 * draw calls low.
 */
export class Sculpt {
  private readonly bins = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(geometry: THREE.BufferGeometry, material: THREE.Material, place: Place = {}): this {
    let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    geometry.dispose();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.morphAttributes = {};
    g.clearGroups();
    const q = place.quat ?? (place.rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...place.rot)) : new THREE.Quaternion());
    const m = new THREE.Matrix4().compose(
      v3(...(place.at ?? [0, 0, 0])),
      q,
      v3(...(place.scale ?? [1, 1, 1])),
    );
    g.applyMatrix4(m);
    let list = this.bins.get(material);
    if (!list) this.bins.set(material, (list = []));
    list.push(g);
    return this;
  }

  box(w: number, h: number, d: number, material: THREE.Material, at: V3, radius = 0, rot?: V3): this {
    return this.add(boxG(w, h, d, radius), material, { at, rot });
  }

  /** Box given by its two corners. */
  slab(min: V3, max: V3, material: THREE.Material, radius = 0): this {
    return this.box(
      max[0] - min[0],
      max[1] - min[1],
      max[2] - min[2],
      material,
      [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
      radius,
    );
  }

  cyl(radius: number, length: number, material: THREE.Material, at: V3, axis: Axis = 'y', segments = 24): this {
    return this.add(cylG(radius, radius, length, axis, segments), material, { at });
  }

  /** Cylinder between two points. */
  rod(a: V3, b: V3, radius: number, material: THREE.Material, segments = 16, radiusB = radius): this {
    const from = v3(...a);
    const to = v3(...b);
    const dir = to.clone().sub(from);
    const mid = from.clone().add(to).multiplyScalar(0.5);
    return this.add(cylG(radiusB, radius, dir.length(), dir, segments), material, { at: [mid.x, mid.y, mid.z] });
  }

  tube(points: V3[], radius: number, material: THREE.Material, segments = 40, radial = 10): this {
    return this.add(
      tubeG(
        points.map((p) => v3(...p)),
        radius,
        segments,
        radial,
      ),
      material,
    );
  }

  extrude(shape: THREE.Shape, z0: number, z1: number, material: THREE.Material, bevel = 0.001, place: Place = {}): this {
    return this.add(extrudeG(shape, z0, z1, bevel), material, place);
  }

  lathe(profile: [number, number][], material: THREE.Material, at: V3 = [0, 0, 0], segments = 40): this {
    return this.add(latheZ(profile, segments), material, { at });
  }

  torus(radius: number, tube: number, material: THREE.Material, at: V3, axis: Axis = 'z', segments = 36): this {
    return this.add(torusG(radius, tube, axis, 8, segments), material, { at });
  }

  group(name = ''): THREE.Group {
    const group = new THREE.Group();
    group.name = name;
    for (const [material, list] of this.bins) {
      const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (!merged) throw new Error(`merge failed (${name})`);
      if (list.length > 1) for (const g of list) g.dispose();
      boxUV(merged);
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    this.bins.clear();
    return group;
  }
}

/** Orient local +Z of an object along a direction (in its parent's space). */
export function aimZ(object: THREE.Object3D, dir: V3): THREE.Object3D {
  object.quaternion.setFromUnitVectors(v3(0, 0, 1), v3(...dir).normalize());
  return object;
}

// ---------------------------------------------------------------------------
// Old / new appearance
// ---------------------------------------------------------------------------

export interface Wear {
  /** Mesh gets `old` or `fresh` depending on the condition. */
  swap(object: THREE.Object3D, old: THREE.Material, fresh: THREE.Material): void;
  /** Object only visible in one condition. */
  only(object: THREE.Object3D, when: 'old' | 'new'): void;
  /** Anything else that depends on the condition. */
  hook(fn: (condition: 'old' | 'new') => void): void;
  set(condition: 'old' | 'new'): void;
}

export function wear(): Wear {
  const hooks: ((condition: 'old' | 'new') => void)[] = [];
  return {
    swap(object, old, fresh) {
      const meshes: THREE.Mesh[] = [];
      object.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.material === old) meshes.push(m);
      });
      hooks.push((c) => {
        for (const m of meshes) m.material = c === 'new' ? fresh : old;
      });
    },
    only(object, when) {
      object.visible = when === 'old';
      hooks.push((c) => {
        object.visible = c === when;
      });
    },
    hook(fn) {
      hooks.push(fn);
    },
    set(condition) {
      for (const hook of hooks) hook(condition);
    },
  };
}

// ---------------------------------------------------------------------------
// Part handles
// ---------------------------------------------------------------------------

export interface PartOptions {
  /** In the object's local space. */
  anchor?: V3;
  /** Car-space direction from the anchor to the camera. */
  dir: V3;
  distance: number;
  /** Translation in the parent's space. */
  remove?: V3;
  spin?: boolean;
  /** Polyline of offsets (parent space) the part travels along when removed. */
  path?: V3[];
  pose?: (t: number) => void;
  keepVisible?: boolean;
  wear?: Wear;
}

/** Position along a polyline that starts at (0,0,0), at a fraction of its length. */
export function alongPath(path: V3[], t: number, out = new THREE.Vector3()): THREE.Vector3 {
  const points = [v3(0, 0, 0), ...path.map((p) => v3(...p))];
  let total = 0;
  for (let i = 1; i < points.length; i++) total += points[i].distanceTo(points[i - 1]);
  let rest = clamp01(t) * total;
  for (let i = 1; i < points.length; i++) {
    const len = points[i].distanceTo(points[i - 1]);
    if (rest <= len || i === points.length - 1) {
      return out.copy(points[i - 1]).lerp(points[i], len > 0 ? Math.min(1, rest / len) : 1);
    }
    rest -= len;
  }
  return out;
}

export function handle(parts: PartHandle[], id: PartId, object: THREE.Object3D, o: PartOptions): PartHandle {
  object.name = id;
  const h: PartHandle = {
    id,
    object,
    anchor: v3(...(o.anchor ?? [0, 0, 0])),
    view: { dir: v3(...o.dir).normalize(), distance: o.distance },
  };
  if (o.remove) h.removeOffset = v3(...o.remove);
  if (o.spin) h.spinAxis = v3(0, 0, 1);
  if (o.pose) h.pose = o.pose;
  if (o.path) {
    const home = object.position.clone();
    const offset = new THREE.Vector3();
    const path = o.path;
    h.pose = (t) => object.position.copy(home).add(alongPath(path, t, offset));
  }
  if (o.keepVisible) h.hideWhenRemoved = false;
  if (o.wear) h.setCondition = (c) => o.wear?.set(c);
  parts.push(h);
  return h;
}

// ---------------------------------------------------------------------------
// Textures
// ---------------------------------------------------------------------------

export function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  srgb = true,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Tiling grain used as bump map (cast surfaces, textured plastic). */
export function grainTexture(seed: number, cells: number, contrast = 1, size = 256): THREE.CanvasTexture {
  const random = rng(seed);
  const grid = (n: number): Float32Array => Float32Array.from({ length: n * n }, () => random());
  const octaves = [
    { n: cells, a: 0.55 },
    { n: cells * 2, a: 0.3 },
    { n: cells * 4, a: 0.15 },
  ].map((o) => ({ ...o, g: grid(o.n) }));
  const t = canvasTexture(
    size,
    size,
    (ctx) => {
      const img = ctx.createImageData(size, size);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          let v = 0;
          for (const { n, a, g } of octaves) {
            const fx = (x / size) * n;
            const fy = (y / size) * n;
            const x0 = Math.floor(fx);
            const y0 = Math.floor(fy);
            const tx = smooth(fx - x0);
            const ty = smooth(fy - y0);
            const at = (i: number, j: number): number => g[((j % n) * n + (i % n)) | 0];
            const top = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx;
            const bottom = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
            v += a * (top * (1 - ty) + bottom * ty);
          }
          const c = THREE.MathUtils.clamp(128 + (v - 0.5) * 255 * contrast, 0, 255);
          const o = (y * size + x) * 4;
          img.data[o] = img.data[o + 1] = img.data[o + 2] = c;
          img.data[o + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    false,
  );
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** A flat printed label (its own material), facing local +Z. */
export function label(
  lines: string[],
  width: number,
  height: number,
  options: { color?: string; background?: string; size?: number; weight?: number } = {},
): THREE.Mesh {
  const px = 1024 / Math.max(width, height);
  const w = Math.max(32, Math.round((width * px) / 2));
  const h = Math.max(32, Math.round((height * px) / 2));
  const texture = canvasTexture(w, h, (ctx) => {
    if (options.background) {
      ctx.fillStyle = options.background;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.fillStyle = options.color ?? '#e8e8e8';
    const size = options.size ?? (h / lines.length) * 0.72;
    ctx.font = `${options.weight ?? 700} ${size}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((line, i) => ctx.fillText(line, w / 2, (h * (i + 0.5)) / lines.length, w * 0.96));
  });
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    roughness: 0.6,
    metalness: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  m.userData.noPick = false;
  return m;
}
