/**
 * Raycasting that stays fast with the whole workshop in the scene. three.js tests every triangle of
 * every mesh whose bounds the ray crosses; here the triangles of a mesh are bundled into small boxes
 * (built on first use), so that only the few boxes along the ray are opened.
 */
import * as THREE from 'three';

/** Meshes below this many triangles are left to three.js. */
const MIN_TRIANGLES = 160;
/** Triangles per box. */
const BUNDLE = 24;
/** A geometry rewritten more often than this is animated: bundling it again each time does not pay. */
const MAX_REBUILDS = 4;

interface Bundles {
  version: string;
  rebuilds: number;
  /** Triangle numbers, neighbours next to each other. */
  order: Uint32Array;
  /** Six numbers per box: min x, y, z, max x, y, z. */
  boxes: Float32Array;
}

const cache = new WeakMap<THREE.BufferGeometry, Bundles>();
const sphere = new THREE.Sphere();
const inverse = new THREE.Matrix4();
const local = new THREE.Ray();
const box = new THREE.Box3();
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const point = new THREE.Vector3();

function versionOf(geometry: THREE.BufferGeometry): string {
  const position = geometry.attributes.position as THREE.BufferAttribute & { data?: { version: number } };
  return `${position.data?.version ?? position.version}.${position.count}.${geometry.index?.version ?? 0}.${geometry.index?.count ?? 0}`;
}

/** Spread the low 10 bits so that two other numbers fit in between. */
function spread(v: number): number {
  let x = v & 1023;
  x = (x | (x << 16)) & 0x030000ff;
  x = (x | (x << 8)) & 0x0300f00f;
  x = (x | (x << 4)) & 0x030c30c3;
  x = (x | (x << 2)) & 0x09249249;
  return x;
}

function build(geometry: THREE.BufferGeometry, triangles: number): Pick<Bundles, 'order' | 'boxes'> {
  const position = geometry.attributes.position;
  const index = geometry.index;
  const corner = (t: number, k: number): number => (index ? index.getX(t * 3 + k) : t * 3 + k);
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const bounds = geometry.boundingBox!;
  const scale = new THREE.Vector3().subVectors(bounds.max, bounds.min);
  const cell = (value: number, min: number, size: number): number =>
    size > 0 ? THREE.MathUtils.clamp(Math.floor(((value - min) / size) * 1023), 0, 1023) : 0;

  // order the triangles along a space filling curve, then cut the row into bundles
  const keys = new Float64Array(triangles);
  for (let t = 0; t < triangles; t++) {
    a.fromBufferAttribute(position, corner(t, 0));
    b.fromBufferAttribute(position, corner(t, 1));
    c.fromBufferAttribute(position, corner(t, 2));
    point.copy(a).add(b).add(c).divideScalar(3);
    const code =
      spread(cell(point.x, bounds.min.x, scale.x)) |
      (spread(cell(point.y, bounds.min.y, scale.y)) << 1) |
      (spread(cell(point.z, bounds.min.z, scale.z)) << 2);
    // code and triangle number in one sortable number (both fit into a double exactly)
    keys[t] = code * 0x400000 + t;
  }
  keys.sort();
  const order = new Uint32Array(triangles);
  const boxes = new Float32Array(Math.ceil(triangles / BUNDLE) * 6);
  for (let i = 0; i < triangles; i++) order[i] = keys[i] % 0x400000;
  for (let start = 0, n = 0; start < triangles; start += BUNDLE, n += 6) {
    box.makeEmpty();
    for (let i = start; i < Math.min(start + BUNDLE, triangles); i++) {
      for (let k = 0; k < 3; k++) box.expandByPoint(point.fromBufferAttribute(position, corner(order[i], k)));
    }
    box.expandByScalar(1e-5);
    box.min.toArray(boxes, n);
    box.max.toArray(boxes, n + 3);
  }
  return { order, boxes };
}

function bundlesOf(geometry: THREE.BufferGeometry, triangles: number): Bundles | null {
  const version = versionOf(geometry);
  const known = cache.get(geometry);
  if (known?.version === version) return known;
  const rebuilds = known ? known.rebuilds + 1 : 0;
  if (rebuilds > MAX_REBUILDS) return null;
  const made: Bundles = { version, rebuilds, ...build(geometry, triangles) };
  cache.set(geometry, made);
  return made;
}

/** The material of the triangle that starts at this index, honouring geometry groups. */
function materialAt(mesh: THREE.Mesh, start: number): THREE.Material | null {
  const material = mesh.material;
  if (!Array.isArray(material)) return material;
  const group = mesh.geometry.groups.find((g) => start >= g.start && start < g.start + g.count);
  return group ? (material[group.materialIndex ?? 0] ?? null) : null;
}

/** Like `mesh.raycast`: appends the hits (distance, point, object) to `hits`. */
export function raycastMesh(raycaster: THREE.Raycaster, mesh: THREE.Mesh, hits: THREE.Intersection[]): void {
  const geometry = mesh.geometry;
  const position = geometry.attributes.position;
  if (!position) return;
  const index = geometry.index;
  const triangles = Math.floor((index ? index.count : position.count) / 3);
  const special =
    (mesh as THREE.InstancedMesh).isInstancedMesh ||
    (mesh as THREE.SkinnedMesh).isSkinnedMesh ||
    (mesh as unknown as { isBatchedMesh?: boolean }).isBatchedMesh ||
    Boolean(geometry.morphAttributes.position);
  if (special || triangles < MIN_TRIANGLES || triangles >= 0x400000) {
    mesh.raycast(raycaster, hits);
    return;
  }
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  sphere.copy(geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld);
  if (!raycaster.ray.intersectsSphere(sphere)) return;
  const bundles = bundlesOf(geometry, triangles);
  if (!bundles) {
    mesh.raycast(raycaster, hits);
    return;
  }
  local.copy(raycaster.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());

  const { order, boxes } = bundles;
  const from = geometry.drawRange.start;
  const to = from + geometry.drawRange.count;
  for (let start = 0, n = 0; start < triangles; start += BUNDLE, n += 6) {
    box.min.fromArray(boxes, n);
    box.max.fromArray(boxes, n + 3);
    if (!local.intersectsBox(box)) continue;
    for (let i = start; i < Math.min(start + BUNDLE, triangles); i++) {
      const first = order[i] * 3;
      if (first < from || first >= to) continue;
      const material = materialAt(mesh, first);
      if (!material) continue;
      a.fromBufferAttribute(position, index ? index.getX(first) : first);
      b.fromBufferAttribute(position, index ? index.getX(first + 1) : first + 1);
      c.fromBufferAttribute(position, index ? index.getX(first + 2) : first + 2);
      const hit =
        material.side === THREE.BackSide
          ? local.intersectTriangle(c, b, a, true, point)
          : local.intersectTriangle(a, b, c, material.side === THREE.FrontSide, point);
      if (!hit) continue;
      point.applyMatrix4(mesh.matrixWorld);
      const distance = raycaster.ray.origin.distanceTo(point);
      if (distance < raycaster.near || distance > raycaster.far) continue;
      hits.push({ distance, point: point.clone(), object: mesh });
    }
  }
}
