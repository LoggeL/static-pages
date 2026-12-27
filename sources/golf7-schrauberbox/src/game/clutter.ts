/**
 * What has to get out of the way while the player looks at the engine: the fender cover, which
 * protects exactly the fender the camera hovers over when it looks at the timing drive from the
 * side and the painted panels around it. The bridge stays visible unless it really obscures a target.
 */
import * as THREE from 'three';
import type { PartId } from '../core/types';

export const FENDER_COVER: PartId = 'workshop.fenderCover';

/**
 * The open bonnet stands behind the engine bay: a camera looking down at the back of the bay from
 * high up looks through it. It is not drawn while it is in the way (a ghost that size is a veil).
 */
export const HOOD: PartId = 'car.hood';

const lid = new THREE.Raycaster();

/** Is `object` between the eye and any of the points? World space. */
export function standsBefore(object: THREE.Object3D, eye: THREE.Vector3, points: readonly THREE.Vector3[]): boolean {
  // it may just have been moved, before anything was drawn
  object.updateWorldMatrix(true, true);
  return points.some((point) => {
    const distance = eye.distanceTo(point);
    lid.set(eye, point.clone().sub(eye).normalize());
    lid.far = distance - 0.06;
    return lid.intersectObject(object, true).length > 0;
  });
}

/** Is this look at the engine one from the right-hand side, across the fender? Car space. */
export function fromTheSide(eye: THREE.Vector3, look: THREE.Vector3): boolean {
  return lookingAtEngine(look) && eye.x < -0.75 && eye.distanceTo(look) < NEAR
    && look.x - eye.x > Math.abs(eye.y - look.y) * 0.65;
}

/**
 * The meshes that make up the right-hand front fender (names from the car module). They go clear
 * together: a thin gap strip left standing alone would run across the view like a rod.
 */
export const RIGHT_FENDER: ReadonlySet<string> = new Set([
  'fenderTop.R',
  'frontFender.R',
  'hoodSideGap.R',
  'archFront.R',
  'gaps.R',
  'car.bay.rightRail',
]);

/** The seam, seals and inner wall under the right-hand fender, in car space. */
export const RIGHT_RAIL = new THREE.Box3(new THREE.Vector3(-0.95, 0.55, 0.85), new THREE.Vector3(-0.66, 1.05, 1.95));

/**
 * Cut the triangles inside `region` out of the (merged) meshes under `root` into meshes of their
 * own, called `name`, so that one side of the car can turn clear without the rest of the bay.
 * Vertex data is shared; only the index lists are new. Returns how many meshes were split off.
 */
export function splitOff(root: THREE.Object3D, region: THREE.Box3, name: string): number {
  root.updateWorldMatrix(true, true);
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !(mesh as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(mesh.material)) meshes.push(mesh);
  });
  const corner = new THREE.Vector3();
  const centre = new THREE.Vector3();
  let count = 0;
  for (const mesh of meshes) {
    const geometry = mesh.geometry;
    const position = geometry.attributes.position;
    if (!position) continue;
    const index = geometry.index;
    const total = index ? index.count : position.count;
    const inside: number[] = [];
    const outside: number[] = [];
    for (let first = 0; first + 2 < total; first += 3) {
      const ids = [0, 1, 2].map((k) => (index ? index.getX(first + k) : first + k));
      centre.set(0, 0, 0);
      for (const id of ids) centre.add(corner.fromBufferAttribute(position, id));
      centre.divideScalar(3).applyMatrix4(mesh.matrixWorld);
      (region.containsPoint(centre) ? inside : outside).push(...ids);
    }
    if (!inside.length) continue;
    count++;
    if (!outside.length) {
      mesh.name = name;
      continue;
    }
    const withIndex = (list: number[]): THREE.BufferGeometry => {
      const part = new THREE.BufferGeometry();
      for (const [key, attribute] of Object.entries(geometry.attributes)) part.setAttribute(key, attribute);
      part.setIndex(list);
      return part;
    };
    const cut = new THREE.Mesh(withIndex(inside), mesh.material);
    cut.name = name;
    cut.castShadow = mesh.castShadow;
    cut.receiveShadow = mesh.receiveShadow;
    cut.position.copy(mesh.position);
    cut.quaternion.copy(mesh.quaternion);
    cut.scale.copy(mesh.scale);
    mesh.geometry = withIndex(outside);
    mesh.parent?.add(cut);
    cut.updateWorldMatrix(false, false);
  }
  return count;
}

/** Car-space box around the cover as it lies on the fender (see models/workshop/parts.ts). */
const COVER = new THREE.Box3(new THREE.Vector3(-0.93, 0.69, 0.99), new THREE.Vector3(-0.77, 0.98, 1.74));

/** From farther away the engine is not what is being looked at, and the cover belongs to the picture. */
const NEAR = 2.6;

/** Where the camera has to look for the player to be working on (or looking into) the engine. */
const ENGINE_REGION = new THREE.Box3(new THREE.Vector3(-0.67, 0.15, 1.02), new THREE.Vector3(0.5, 1.05, 1.82));

export function lookingAtEngine(look: THREE.Vector3): boolean {
  return ENGINE_REGION.containsPoint(look);
}

/** What should stay in sight while looking at the engine, in car space. */
export function sightPoints(look: THREE.Vector3, wanted: readonly THREE.Vector3[]): THREE.Vector3[] {
  // Sample the area actually being worked on. Probing the entire timing drive
  // used to erase the fender even for low, unobstructed shots of the crank.
  const span = 0.075;
  const points = [look, ...wanted].map((p) => p.clone());
  for (const sign of [-1, 1]) {
    const y = look.clone();
    const z = look.clone();
    y.y += sign * span;
    z.z += sign * span;
    points.push(y, z);
  }
  return points;
}

const ray = new THREE.Ray();
const hit = new THREE.Vector3();

/**
 * Does the cover stand between the eye and the engine? All points in car space: the camera, the point
 * it looks at, and whatever the player has to see right now.
 */
export function coverInTheWay(
  eye: THREE.Vector3, look: THREE.Vector3, wanted: readonly THREE.Vector3[], wholeDrive = false,
): boolean {
  // While routing the belt the top span is still relevant after its last pulley was selected.
  if (wholeDrive && fromTheSide(eye, look)) return true;
  if (eye.distanceTo(look) > NEAR || !lookingAtEngine(look)) return false;
  if (COVER.containsPoint(eye)) return true;
  const blocks = (point: THREE.Vector3): boolean => {
    ray.origin.copy(eye);
    ray.direction.copy(point).sub(eye).normalize();
    return ray.intersectBox(COVER, hit) !== null && hit.distanceTo(eye) < point.distanceTo(eye) - 0.03;
  };
  return blocks(look) || wanted.some(blocks);
}
