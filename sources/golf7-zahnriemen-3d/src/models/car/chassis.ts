/**
 * Wheel wells, floor and what is seen of the car from below. Nothing here may sit under or around the
 * engine: from z = 0.86 forward the underside belongs to the engine modules.
 */
import * as THREE from 'three';
import { CAR } from '../../core/layout';
import { ARCH } from './shape';
import type { CarMaterials } from './materials';
import { Batch, place, rod, tubeGeo, vec } from './util';

/**
 * Arched shell of a wheel well from the arch lip inward: barrel between |x| = inner and outer, plus
 * the closing wall on the inner side. Built for the +X side.
 */
export function wellGeometry(
  axle: number,
  radius: number,
  inner: number,
  outer: number,
  from = -8,
  to = 188,
  hole = 0,
  /** local dent into the shell: depth in metres at section position x and arch angle in degrees */
  dent?: (x: number, degrees: number) => number,
): { barrel: THREE.BufferGeometry; wall: THREE.BufferGeometry } {
  const positions: number[] = [];
  const indices: number[] = [];
  const steps = 36;
  // cross section from the outer lip to the inner wall: [x, radius]
  const section: [number, number][] = [
    [outer, radius + 0.004],
    [outer - 0.014, radius + 0.008],
    [outer - 0.05, radius + 0.01],
    [(outer + inner) / 2, radius + 0.012],
    [inner + 0.062, radius + 0.011],
    [inner + 0.035, radius + 0.008],
    [inner + 0.008, radius - 0.012],
    [inner, radius - 0.04],
  ];
  const n = section.length;
  for (let i = 0; i <= steps; i++) {
    const degrees = from + ((to - from) * i) / steps;
    const a = THREE.MathUtils.degToRad(degrees);
    for (const [x, full] of section) {
      const r = dent ? Math.max(Math.min(full, radius - 0.04), full - dent(x, degrees)) : full;
      positions.push(x, ARCH.y + Math.sin(a) * r, axle + Math.cos(a) * r);
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k + 1 < n; k++) {
      const a = i * n + k;
      const b = a + n;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const barrel = new THREE.BufferGeometry();
  barrel.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  barrel.setIndex(indices);
  barrel.computeVertexNormals();

  const r = radius - 0.04;
  const shape = new THREE.Shape();
  const a0 = THREE.MathUtils.degToRad(from);
  const a1 = THREE.MathUtils.degToRad(to);
  shape.moveTo(Math.cos(a0) * r, Math.sin(a0) * r);
  shape.absarc(0, 0, r, a0, a1, false);
  if (hole > 0) {
    shape.lineTo(-hole, Math.sin(a1) * r);
    shape.absarc(0, 0, hole, Math.PI, 0, true);
  }
  shape.closePath();
  const wall = new THREE.ShapeGeometry(shape, 24);
  // shape x -> car z, shape y -> car y
  wall.rotateY(-Math.PI / 2).translate(inner, ARCH.y, axle);
  return { barrel, wall };
}

export function buildChassis(m: CarMaterials): THREE.Group {
  const root = new THREE.Group();
  root.name = 'car.chassis';
  const batch = new Batch();

  // static wheel wells: front left and both rear ones (front right is the removable liner)
  const left = wellGeometry(CAR.frontAxleZ, ARCH.front, 0.69, 0.87);
  batch.add(m.liner, left.barrel, left.wall);
  for (const s of [1, -1]) {
    const rear = wellGeometry(CAR.rearAxleZ, ARCH.rear, 0.575, 0.87);
    for (const g of [rear.barrel, rear.wall]) {
      if (s < 0) g.scale(-1, 1, 1);
      batch.add(m.liner, g);
    }
  }

  const slab = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry =>
    new THREE.BoxGeometry(w, h, d).translate(x, y, z);

  // cabin floor with centre tunnel
  for (const s of [1, -1]) batch.add(m.underfloor, slab(0.64, 0.014, 1.74, s * 0.44, 0.235, -0.04));
  batch.add(m.underfloor, slab(0.014, 0.1, 1.74, 0.12, 0.28, -0.04), slab(0.014, 0.1, 1.74, -0.12, 0.28, -0.04));
  batch.add(m.underfloor, slab(0.254, 0.014, 1.74, 0, 0.33, -0.04));
  // stiffening beads and rails
  for (const s of [1, -1]) {
    batch.add(m.underfloor, slab(0.06, 0.03, 1.7, s * 0.6, 0.215, -0.04), slab(0.07, 0.05, 1.4, s * 0.3, 0.21, 0.02));
    for (const z of [-0.6, -0.2, 0.2, 0.55]) batch.add(m.underfloor, slab(0.4, 0.018, 0.05, s * 0.45, 0.222, z));
  }
  // rear floor and tank
  batch.add(m.underfloor, slab(1.14, 0.016, 0.76, 0, 0.392, -1.31));
  batch.add(m.underfloor, slab(1.12, 0.17, 0.016, 0, 0.315, -0.91));
  batch.add(m.underfloor, slab(1.14, 0.016, 0.3, 0, 0.405, -1.8));
  batch.add(m.blackPlastic, place(new THREE.BoxGeometry(0.62, 0.1, 0.3), -0.2, 0.31, -1.08));

  // torsion beam rear axle with springs and dampers
  batch.add(m.bayBlack, tubeGeo([vec(-0.66, 0.3, -1.19), vec(-0.45, 0.27, -1.12), vec(0.45, 0.27, -1.12), vec(0.66, 0.3, -1.19)], 0.035, 24, 10));
  for (const s of [1, -1]) {
    batch.add(m.bayBlack, rod(vec(s * 0.62, 0.3, -0.92), vec(s * 0.66, 0.318, CAR.rearAxleZ), 0.03));
    batch.add(m.darkSteel, rod(vec(s * 0.5, 0.25, -1.4), vec(s * 0.52, 0.55, -1.5), 0.019));
    const coil: THREE.Vector3[] = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2 * 5;
      coil.push(vec(s * 0.46 + Math.cos(a) * 0.048, 0.26 + (i / 96) * 0.14, -1.24 + Math.sin(a) * 0.048));
    }
    batch.add(m.darkSteel, tubeGeo(coil, 0.0085, 90, 5));
  }

  // fuel and brake lines
  for (const x of [-0.2, -0.22]) batch.add(m.darkSteel, tubeGeo([vec(x, 0.222, 0.82), vec(x, 0.224, 0), vec(x - 0.04, 0.23, -0.85)], 0.005, 30, 5));

  batch.into(root, 'car.chassis');
  return root;
}
