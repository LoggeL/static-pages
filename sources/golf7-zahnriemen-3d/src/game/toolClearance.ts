import * as THREE from 'three';

/**
 * Radial sweep of a lever, in metres in the tool's local frame. +Z is the
 * drive axis. A wide grip needs more clearance than the neck near the socket.
 */
export interface Lever {
  length: number;
  depth: number;
  radius: number;
  start?: number;
  extend?: boolean;
  /** Axial room gained with the short bit holder in place of the standard one. */
  compact?: number;
}

export interface Clearance {
  centre: number;
  halfSweep: number;
  extension: number;
  lift: number;
}

// The fender, liner, floor and block are often single merged meshes whose
// bounds enclose the entire working area. Keep local bounds for small runs
// of their triangles. Reuse these across placements, never across revisions.
const CHUNK = 24;
const chunks = new WeakMap<THREE.BufferGeometry, { version: string; boxes: THREE.Box3[] }>();

function getChunks(g: THREE.BufferGeometry): THREE.Box3[] {
  const pos = g.attributes.position;
  const version = [pos.count, 'data' in pos ? pos.data.version : pos.version, g.index?.version].join('/');
  const cached = chunks.get(g);
  if (cached?.version === version) return cached.boxes;
  const boxes: THREE.Box3[] = [];
  const point = new THREE.Vector3();
  const n = g.index?.count ?? pos.count;
  for (let i = 0; i < n; i += CHUNK * 3) {
    const box = new THREE.Box3();
    const end = Math.min(n, i + CHUNK * 3);
    for (let j = i; j < end; j++) box.expandByPoint(point.fromBufferAttribute(pos, g.index?.getX(j) ?? j));
    boxes.push(box);
  }
  chunks.set(g, { version, boxes });
  return boxes;
}

/** Collect obstacles once when picking up the tool, never in the render loop. */
function obstacles(
  scene: THREE.Scene, skip: THREE.Object3D | undefined, inverse: THREE.Matrix4, bounds: THREE.Box3, shaftZ: number,
): { faces: number[]; stop: number } {
  const region = bounds.clone().applyMatrix4(inverse.clone().invert());
  const transform = new THREE.Matrix4();
  const box = new THREE.Box3();
  const faces: number[] = [];
  const triangle = new THREE.Triangle();
  const vertices = [triangle.a, triangle.b, triangle.c];
  // A shaft must fit all the way through. Test its corridor against actual
  // triangles; a bounding box over a hole would incorrectly seal the hole.
  const shaft = new THREE.Box3(new THREE.Vector3(-0.005, -0.005, shaftZ), new THREE.Vector3(0.005, 0.005, bounds.max.z));
  let stop = Infinity;
  const record = (): void => {
    const { min, max } = box;
    faces.push((max.x + min.x) / 2, (max.y + min.y) / 2, (max.x - min.x) / 2, (max.y - min.y) / 2, min.z, max.z);
  };

  function collect(g: THREE.BufferGeometry, matrix: THREE.Matrix4): void {
    if (!g.boundingBox) g.computeBoundingBox();
    if (!box.copy(g.boundingBox!).applyMatrix4(matrix).intersectsBox(region)) return;
    transform.multiplyMatrices(inverse, matrix);
    if (!box.copy(g.boundingBox!).applyMatrix4(transform).intersectsBox(bounds)) return;
    const groups = getChunks(g);
    const count = g.index?.count ?? g.attributes.position.count;
    for (let i = 0; i < groups.length; i++) {
      box.copy(groups[i]).applyMatrix4(transform);
      if (!box.intersectsBox(bounds)) continue;
      // The swept volumes are small. Test long strips and mixed batches
      // triangle by triangle so an opening in a body panel stays open.
      if (!box.intersectsBox(shaft) && box.max.x - box.min.x < 0.023 && box.max.y - box.min.y < 0.023 && box.max.z - box.min.z < 0.023) {
        record();
        continue;
      }
      const end = Math.min(count, (i + 1) * CHUNK * 3);
      for (let j = i * CHUNK * 3; j < end; j += 3) {
        box.makeEmpty();
        for (let k = j; k < j + 3; k++) {
          vertices[k - j].fromBufferAttribute(g.attributes.position, g.index?.getX(k) ?? k).applyMatrix4(transform);
          box.expandByPoint(vertices[k - j]);
        }
        if (box.intersectsBox(shaft) && shaft.intersectsTriangle(triangle)) stop = Math.min(stop, Math.max(shaftZ, box.min.z));
        if (box.intersectsBox(bounds)) record();
      }
    }
  }
  const instance = new THREE.Matrix4();
  function scan(node: THREE.Object3D): void {
    if (!node.visible || node === skip || node.name === 'game.tool') return;
    for (const child of node.children) scan(child);
    const mesh = node as THREE.InstancedMesh;
    if (!mesh.isMesh || mesh.userData.noPick || !mesh.geometry.attributes.position) return;
    if (!mesh.isInstancedMesh) {
      collect(mesh.geometry, mesh.matrixWorld);
      return;
    }
    // Belt teeth and fasteners are rendered as many transforms of a single
    // primitive. The raw unit cube would look like a wall around the motor.
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, instance);
      collect(mesh.geometry, instance.premultiply(mesh.matrixWorld));
    }
  }
  scene.updateMatrixWorld();
  scan(scene);
  return { faces, stop };
}

/**
 * Prefer the natural working angle. Check the entire sector occupied by the
 * stroke, including grip thickness, bolt travel and the approach. Try a short
 * throw or an extension before abandoning the lever in a closed recess.
 */
export function planLever(
  scene: THREE.Scene, skip: THREE.Object3D | undefined, basis: THREE.Matrix4, lever: Lever,
  preferred: number, swing: number, travel: number, approach: number, steps = 36,
): Clearance {
  const { length, depth, radius } = lever;
  const maxExtension = lever.extend ? 0.15 : 0;
  const reach = length + radius;
  const bounds = new THREE.Box3(
    new THREE.Vector3(-reach, -reach, depth - radius - (lever.compact ?? 0)),
    new THREE.Vector3(reach, reach, depth + radius + travel + approach + maxExtension),
  );
  const shaftZ = lever.extend ? depth - (lever.compact ?? 0) : Infinity;
  const { faces, stop } = obstacles(scene, skip, basis.clone().invert(), bounds, shaftZ);
  const start = lever.start ?? 0.018;
  const firstContact = start * Math.cos(swing);
  const fullSlack = 2 * Math.sin(swing / 2);
  const fullTangent = Math.tan(swing);
  const reachOut = approach + travel;
  let best: Clearance = { centre: preferred, halfSweep: 0, extension: 0, lift: 0 };
  let bestScore = -Infinity;
  const lengths = lever.extend ? [0, 0.018, 0.035, 0.09, 0.15] : [0];
  if (lever.compact) lengths.push(-lever.compact);
  for (const extension of lengths) {
    if (depth + extension > stop) continue;
    const zLo = depth + extension - radius;
    const zHi = depth + extension + radius;
    for (let i = 0; i < steps; i++) {
      const centre = preferred + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 2 * Math.PI / steps;
      const c = Math.cos(centre), s = Math.sin(centre);
      const ac = Math.abs(c), as = Math.abs(s);
      let halfSweep = swing;
      let slack = fullSlack, tangent = fullTangent;
      let lift = Math.min(reachOut, Math.max(0, stop - zHi - 0.001));
      let freeLength = length;
      for (let j = 0; j < faces.length; j += 6) {
        const lo = faces[j + 4];
        if (faces[j + 5] < zLo || lo > zHi + lift) continue;
        const x = faces[j], y = faces[j + 1], w = faces[j + 2], h = faces[j + 3];
        // A long wall can straddle the lever's local axes even when the
        // lever points entirely away from it. Reject on world-plane axes too.
        if (Math.abs(x) - w > radius + Math.max(0, -s * Math.sign(x) + slack) * length ||
            Math.abs(y) - h > radius + Math.max(0, c * Math.sign(y) + slack) * length) continue;
        const along = y * c - x * s;
        const margin = as * w + ac * h;
        const near = along - margin;
        const far = along + margin;
        if (near > length + 0.002 || far < firstContact) continue;
        const side = Math.abs(x * c + y * s) - (ac * w + as * h);
        const gap = side - radius;
        if (gap > far * tangent) continue;
        if (lo > zHi) {
          lift = Math.max(0, lo - zHi - 0.001);
        } else if (gap > 0) {
          tangent = gap / far;
          halfSweep = Math.atan(tangent);
          slack = 2 * Math.sin(halfSweep / 2);
        } else {
          freeLength = Math.min(freeLength, Math.max(0, near));
          halfSweep = slack = tangent = 0;
          // A blocked lever can only lose more room as we inspect later faces.
          if (bestScore >= 1 + lift * 4 + Math.min(0.015, lift) * 65) break;
        }
      }
      const clear = freeLength === length;
      const score = (clear ? 4 : freeLength / length) + halfSweep * 3 + lift * 4 + Math.min(0.015, lift) * 65
        - Math.max(0, travel - lift) * 7 - i / steps * 0.24 - Math.abs(extension) * 2;
      if (score > bestScore) {
        best = { centre, halfSweep, extension, lift };
        bestScore = score;
      }
      if (clear && halfSweep === swing && lift === reachOut) break;
    }
    if (bestScore >= 4 + swing * 3 + reachOut * 4 + Math.min(0.015, reachOut) * 65 - 0.17) break;
  }
  return best;
}
