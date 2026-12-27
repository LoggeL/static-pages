/** Small helpers for the workshop module: primitives, canvas textures and static batching. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mesh } from '../../core/geometry';

export type Vec3 = [number, number, number];

function place<T extends THREE.Object3D>(object: T, at: Vec3): T {
  object.position.set(at[0], at[1], at[2]);
  return object;
}

export function box(size: Vec3, at: Vec3, material: THREE.Material): THREE.Mesh {
  return place(mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material), at);
}

export function rbox(size: Vec3, at: Vec3, material: THREE.Material, radius = 0.01, segments = 2): THREE.Mesh {
  const r = Math.min(radius, size[0] / 2.01, size[1] / 2.01, size[2] / 2.01);
  return place(mesh(new RoundedBoxGeometry(size[0], size[1], size[2], segments, r), material), at);
}

/** Cylinder along `axis` (default Y). */
export function cyl(
  radius: number,
  length: number,
  at: Vec3,
  material: THREE.Material,
  axis: 'x' | 'y' | 'z' = 'y',
  segments = 20,
  radiusEnd = radius,
): THREE.Mesh {
  const g = new THREE.CylinderGeometry(radiusEnd, radius, length, segments);
  if (axis === 'x') g.rotateZ(-Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  return place(mesh(g, material), at);
}

export function pipe(points: Vec3[], radius: number, material: THREE.Material, segments = 40, radial = 8): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(...p)),
    false,
    'centripetal',
  );
  return mesh(new THREE.TubeGeometry(curve, segments, radius, radial, false), material);
}

/** Rounded rectangle outline in the XY plane, centred on the origin. */
export function roundedRect(w: number, h: number, r: number, path: THREE.Shape | THREE.Path = new THREE.Shape()) {
  const x = -w / 2;
  const y = -h / 2;
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y);
  path.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  path.lineTo(x + w, y + h - r);
  path.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  path.lineTo(x + r, y + h);
  path.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(x, y + r);
  path.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

export function paint(color: number, roughness = 0.45, metalness = 0.35): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

export function canvas2d(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')!];
}

export function canvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  color = true,
): THREE.CanvasTexture {
  const [canvas, ctx] = canvas2d(w, h);
  draw(ctx, w, h);
  const texture = new THREE.CanvasTexture(canvas);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export const FONT = "'Helvetica Neue', 'Segoe UI', Roboto, Arial, sans-serif";

/** A flat printed sign or poster facing +Z. */
export function sign(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  pixelsPerMetre = 600,
  roughness = 0.75,
): THREE.Mesh {
  const texture = canvasTexture(Math.round(width * pixelsPerMetre), Math.round(height * pixelsPerMetre), draw);
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness, metalness: 0 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  m.receiveShadow = true;
  return m;
}

/** Deterministic pseudo random numbers, so the workshop looks the same on every visit. */
export function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Merge all meshes below `root` that share a material (and shadow flags) into one mesh each.
 * Only for static content; instanced meshes are carried over unchanged.
 */
export function bake(root: THREE.Object3D, name: string): THREE.Group {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<
    string,
    { material: THREE.Material; cast: boolean; receive: boolean; list: THREE.BufferGeometry[] }
  >();
  const result = new THREE.Group();
  result.name = name;
  const keep: THREE.Object3D[] = [];

  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if ((m as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material)) {
      keep.push(m);
      return;
    }
    const material = m.material as THREE.Material;
    const key = `${material.uuid}|${m.castShadow}|${m.receiveShadow}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { material, cast: m.castShadow, receive: m.receiveShadow, list: [] };
      buckets.set(key, bucket);
    }
    const geometry = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, m.matrixWorld));
    for (const attribute of Object.keys(geometry.attributes)) {
      if (!['position', 'normal', 'uv'].includes(attribute)) geometry.deleteAttribute(attribute);
    }
    geometry.clearGroups();
    bucket.list.push(geometry);
  });

  for (const bucket of buckets.values()) {
    const merged = mergeGeometries(bucket.list, false);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, bucket.material);
    m.castShadow = bucket.cast;
    m.receiveShadow = bucket.receive;
    result.add(m);
    for (const g of bucket.list) g.dispose();
  }
  for (const o of keep) {
    new THREE.Matrix4().multiplyMatrices(toRoot, o.matrixWorld).decompose(o.position, o.quaternion, o.scale);
    result.add(o);
  }
  return result;
}

/** Switch shadow casting off for a whole subtree (walls, ceiling, light fittings). */
export function noShadow<T extends THREE.Object3D>(root: T): T {
  root.traverse((o) => {
    o.castShadow = false;
  });
  return root;
}
