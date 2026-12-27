/** Mesh helpers shared inside the car module. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mirrorX } from './surface';

export function add(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  name = '',
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Merge geometries that only need position and normal. */
export function merge(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const clean = geometries
    .filter((g) => g.getAttribute('position')?.count)
    .map((g) => {
      const c = g.index ? g.toNonIndexed() : g.clone();
      for (const name of Object.keys(c.attributes)) if (name !== 'position' && name !== 'normal') c.deleteAttribute(name);
      return c;
    });
  const merged = mergeGeometries(clean, false);
  merged.computeBoundingSphere();
  return merged;
}

export type Side = 'both' | 'left' | 'right';

/**
 * Add a panel built for the +X half, and/or its mirror image. +X is the car's left (driver) side,
 * -X the right side.
 */
export function addPair(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry | THREE.BufferGeometry[],
  material: THREE.Material,
  name: string,
  side: Side = 'both',
): THREE.Mesh[] {
  const list = Array.isArray(geometry) ? geometry : [geometry];
  if (!list.some((g) => g.getAttribute('position')?.count)) return [];
  const g = list.length === 1 ? list[0] : merge(list);
  const out: THREE.Mesh[] = [];
  if (side !== 'right') out.push(add(parent, g, material, `${name}.L`));
  if (side !== 'left') out.push(add(parent, mirrorX(g), material, `${name}.R`));
  return out;
}

/** Position and rotate a geometry in one go (baked into the vertices). */
export function place(
  geometry: THREE.BufferGeometry,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.BufferGeometry {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz));
  m.setPosition(x, y, z);
  return geometry.applyMatrix4(m);
}

/** Collects static geometry per material and turns it into few meshes. */
export class Batch {
  private readonly lists = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(material: THREE.Material, ...geometries: THREE.BufferGeometry[]): void {
    let list = this.lists.get(material);
    if (!list) this.lists.set(material, (list = []));
    list.push(...geometries);
  }

  into(parent: THREE.Object3D, name: string): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const [material, list] of this.lists) out.push(add(parent, merge(list), material, name));
    this.lists.clear();
    return out;
  }
}

export function canvasTexture(
  width: number,
  height: number,
  draw: (c: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d')!;
  draw(c, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export const vec = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Smooth tube through points. */
export function tubeGeo(points: THREE.Vector3[], radius: number, segments = 32, radial = 8): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  return new THREE.TubeGeometry(curve, segments, radius, radial, false);
}

/** Cylinder between two points. */
export function rod(a: THREE.Vector3, b: THREE.Vector3, radius: number, segments = 16, radiusB = radius): THREE.BufferGeometry {
  const dir = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(radiusB, radius, dir.length(), segments);
  const q = new THREE.Quaternion().setFromUnitVectors(vec(0, 1, 0), dir.clone().normalize());
  const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, vec(1, 1, 1));
  return g.applyMatrix4(m);
}
