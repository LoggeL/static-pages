/** The accelerated raycast must find exactly what three.js finds. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { raycastMesh } from '../src/game/raycast';

/** Deterministic pseudo random numbers. */
function random(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
}

function compare(mesh: THREE.Mesh, rays = 200): number {
  mesh.updateMatrixWorld(true);
  const next = random(7);
  const raycaster = new THREE.Raycaster();
  let found = 0;
  const key = (h: THREE.Intersection): string => h.distance.toFixed(5);
  for (let i = 0; i < rays; i++) {
    const origin = new THREE.Vector3(next(), next(), next()).normalize().multiplyScalar(4);
    const aim = new THREE.Vector3(next(), next(), next()).multiplyScalar(0.8).add(mesh.position);
    raycaster.set(origin, aim.sub(origin).normalize());
    const mine: THREE.Intersection[] = [];
    raycastMesh(raycaster, mesh, mine);
    const theirs: THREE.Intersection[] = [];
    mesh.raycast(raycaster, theirs);
    expect(mine.map(key).sort(), `ray ${i}`).toEqual(theirs.map(key).sort());
    found += mine.length;
  }
  return found;
}

describe('raycastMesh', () => {
  it('agrees with three.js on indexed, transformed meshes of every side', () => {
    for (const side of [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide]) {
      const mesh = new THREE.Mesh(new THREE.TorusKnotGeometry(0.7, 0.22, 90, 12), new THREE.MeshBasicMaterial({ side }));
      mesh.position.set(0.2, -0.1, 0.3);
      mesh.rotation.set(0.4, 1.1, -0.3);
      mesh.scale.set(1.2, 0.8, 1);
      expect(compare(mesh)).toBeGreaterThan(50);
    }
  });

  it('honours geometry groups, draw ranges and rewritten vertices', () => {
    const geometry = new THREE.BoxGeometry(1, 1, 1, 8, 8, 8).toNonIndexed();
    const materials = Array.from({ length: 6 }, (_, i) => new THREE.MeshBasicMaterial({ side: i % 2 ? THREE.DoubleSide : THREE.FrontSide }));
    const mesh = new THREE.Mesh(geometry, materials);
    expect(compare(mesh)).toBeGreaterThan(50);
    geometry.setDrawRange(0, Math.floor(geometry.attributes.position.count / 2));
    compare(mesh);
    geometry.setDrawRange(0, Infinity);
    geometry.scale(0.5, 1.4, 1);
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    expect(compare(mesh)).toBeGreaterThan(20);
  });
});
