/** Lamp internals, in the local frame of each opening. All distances in metres. */
import * as THREE from 'three';
import type { CarMaterials } from './materials';
import { mirrorX } from './surface';
import { Batch, vec } from './util';

type LampFrame = (x: number, y: number, depth: number) => { p: THREE.Vector3; n: THREE.Vector3 };

/** A recessed projector and a fluted high beam reflector sit behind each outer cover.
 * The lens' normal follows the corner of the car; the barrels point closer to straight ahead. */
export function addOptics(nose: THREE.Group, m: CarMaterials, frame: LampFrame): void {
  const left = new Batch();
  const right = new Batch();
  const projector = new THREE.MeshPhysicalMaterial({
    color: 0x112941,
    roughness: 0.1,
    metalness: 0.6,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.65,
  });
  projector.name = 'car.projector';
  const facets = m.reflector.clone();
  facets.flatShading = true;
  const forward = vec(0, 0, 1);
  function optic(x: number, y: number, radius: number, outer: boolean): void {
    const { p, n } = frame(x, y, outer ? -0.024 : -0.019);
    const axis = n.lerp(forward, 0.26).normalize();
    const rotation = new THREE.Quaternion().setFromUnitVectors(forward, axis);
    const pair = (material: THREE.Material, geo: THREE.BufferGeometry): void => {
      geo.applyQuaternion(rotation).translate(p.x, p.y, p.z);
      left.add(material, geo);
      right.add(material, mirrorX(geo));
    };
    const turned = (profile: [number, number][], n = 32): THREE.LatheGeometry =>
      new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r * radius, z)), n).rotateX(Math.PI / 2);

    pair(m.blackGloss, turned([[1.09, -0.028], [1.09, -0.002], [1, 0.001], [0.86, 0], [0.83, -0.025]]));
    pair(m.lampSilver, turned([[1.02, -0.011], [1, 0.001], [0.94, 0.002], [0.86, -0.001], [0.82, -0.006]]));
    pair(m.chrome, new THREE.TorusGeometry(radius * 0.945, 0.0019, 6, 32).translate(0, 0, 0.002));
    if (outer) {
      pair(m.blackTrim, turned([[0.89, -0.003], [0.68, -0.003], [0.54, -0.011], [0, -0.011]]));
      pair(m.reflector, turned([[0.72, -0.003], [0.695, 0.001], [0.635, 0.001], [0.6, -0.005]]));
      pair(projector, new THREE.SphereGeometry(radius * 0.63, 24, 16).scale(1, 1, 0.55).translate(0, 0, -0.003));
    } else {
      pair(facets, turned([[0.9, -0.004], [0.8, -0.011], [0.57, -0.016], [0.32, -0.02], [0.05, -0.023]], 22));
      pair(m.bulb, new THREE.SphereGeometry(0.008, 12, 8).translate(0, 0, -0.01));
      pair(m.lampShade, new THREE.CylinderGeometry(0.008, 0.009, 0.006, 14).rotateX(Math.PI / 2).translate(0, 0, -0.002));
    }
  }
  optic(0.651, 0.749, 0.049, true);
  optic(0.514, 0.716, 0.036, false);
  left.into(nose, 'lampOptics.L');
  right.into(nose, 'lampOptics.R');
}
