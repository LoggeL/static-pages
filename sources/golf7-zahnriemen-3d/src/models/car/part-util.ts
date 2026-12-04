/** Helpers shared by the car-side parts of the job. */
import * as THREE from 'three';
import { tubeGeo } from './util';

export const view = (x: number, y: number, z: number, distance: number): { dir: THREE.Vector3; distance: number } => ({
  dir: new THREE.Vector3(x, y, z).normalize(),
  distance,
});

/** 0 below a, 1 above b, smooth in between. */
export const span = (t: number, a: number, b: number): number => {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

export const group = (name: string, x = 0, y = 0, z = 0): THREE.Group => {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  return g;
};

/** A hose whose path changes while a part is moved. */
export class Hose {
  readonly mesh: THREE.Mesh;

  constructor(
    parent: THREE.Object3D,
    material: THREE.Material,
    private readonly radius: number,
    private readonly segments = 28,
  ) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    parent.add(this.mesh);
  }

  set(points: THREE.Vector3[]): void {
    this.mesh.geometry.dispose();
    this.mesh.geometry = tubeGeo(points, this.radius, this.segments, 10);
  }
}
