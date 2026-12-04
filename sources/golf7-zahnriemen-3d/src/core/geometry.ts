import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function roundedBox(w: number, h: number, d: number, radius: number, material: THREE.Material): THREE.Mesh {
  return mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, w / 2.01, h / 2.01, d / 2.01)), material);
}

/** Cylinder whose axis is local Z. */
export function discZ(radius: number, depth: number, material: THREE.Material, segments = 40): THREE.Mesh {
  const g = new THREE.CylinderGeometry(radius, radius, depth, segments);
  g.rotateX(Math.PI / 2);
  return mesh(g, material);
}

/** Solid of revolution around local Z. Profile points are [radius, z]. */
export function latheZ(profile: [number, number][], material: THREE.Material, segments = 56): THREE.Mesh {
  const g = new THREE.LatheGeometry(
    profile.map(([r, z]) => new THREE.Vector2(r, z)),
    segments,
  );
  g.rotateX(Math.PI / 2);
  return mesh(g, material);
}

/** Extrude a 2D shape (local XY) along Z, centred on z = 0, with a small bevel. */
export function extrude(shape: THREE.Shape, depth: number, material: THREE.Material, bevel = 0.002): THREE.Mesh {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.0005, depth - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 24,
  });
  g.translate(0, 0, -Math.max(0.0005, depth - bevel * 2) / 2);
  return mesh(g, material);
}

export function tube(points: THREE.Vector3[], radius: number, material: THREE.Material, segments = 64): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  return mesh(new THREE.TubeGeometry(curve, segments, radius, 14, false), material);
}

export interface BoltOptions {
  /** Width across flats of the head, metres. */
  head: number;
  /** Shank length, metres. */
  length: number;
  material: THREE.Material;
  drive?: 'hex' | 'torx' | 'nut';
}

/**
 * Bolt or nut. Axis is local Z, the head faces +Z, the head's underside sits at z = 0 and the shank
 * runs toward -Z. To remove it, move it along +Z and spin it around Z.
 */
export function bolt({ head, length, material, drive = 'hex' }: BoltOptions): THREE.Group {
  const group = new THREE.Group();
  const headHeight = head * 0.55;
  const flange = discZ(head * 0.74, head * 0.14, material, 28);
  flange.position.z = head * 0.07;
  group.add(flange);
  const headGeo = new THREE.CylinderGeometry(head * 0.55, head * 0.57, headHeight, 6);
  headGeo.rotateX(Math.PI / 2);
  const headMesh = mesh(headGeo, material);
  headMesh.position.z = head * 0.14 + headHeight / 2;
  group.add(headMesh);
  if (drive === 'torx' || drive === 'nut') {
    const recess = discZ(head * (drive === 'torx' ? 0.24 : 0.3), head * 0.06, new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.6, metalness: 0.5 }), drive === 'torx' ? 6 : 24);
    recess.position.z = head * 0.14 + headHeight + 0.0002;
    group.add(recess);
  }
  if (drive !== 'nut' && length > 0) {
    const shank = discZ(head * 0.3, length, material, 16);
    shank.position.z = -length / 2;
    group.add(shank);
  }
  return group;
}

/** Orient an object built with its axis on local +Z so that +Z points along `dir`. */
export function pointZ(object: THREE.Object3D, dir: THREE.Vector3): void {
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
}
