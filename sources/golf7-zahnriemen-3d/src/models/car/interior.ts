/** What is seen through the windows and when the camera goes into the driver's seat. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ghPanel } from './body';
import type { CarMaterials } from './materials';
import { inset, tessellate, type P2 } from './surface';
import { patchColumns, roofPoint } from './shape';
import { range } from './math';
import { addPair, Batch, place, rod, tubeGeo, vec } from './util';

export const STEERING = { centre: vec(0.37, 0.835, 0.235), tilt: 0.42 } as const;

export function buildInterior(m: CarMaterials): THREE.Group {
  const root = new THREE.Group();
  root.name = 'car.interior';
  const batch = new Batch();
  const rbox = (w: number, h: number, d: number, r: number): THREE.BufferGeometry => new RoundedBoxGeometry(w, h, d, 1, r);

  // dashboard: side profile extruded across the car
  const profile = new THREE.Shape();
  profile.moveTo(0.8, 0.945);
  profile.quadraticCurveTo(0.66, 0.965, 0.545, 0.93);
  profile.quadraticCurveTo(0.49, 0.915, 0.488, 0.87);
  profile.lineTo(0.5, 0.74);
  profile.quadraticCurveTo(0.505, 0.665, 0.565, 0.645);
  profile.lineTo(0.8, 0.62);
  profile.closePath();
  const dash = new THREE.ExtrudeGeometry(profile, {
    depth: 1.5,
    bevelEnabled: true,
    bevelSize: 0.012,
    bevelThickness: 0.012,
    bevelSegments: 2,
    curveSegments: 10,
  });
  dash.rotateY(-Math.PI / 2).translate(0.75, 0, 0);
  batch.add(m.interior, dash);
  // instrument binnacle, centre screen, vents, trim strip
  batch.add(m.blackPlastic, place(rbox(0.3, 0.07, 0.13, 0.03), 0.37, 0.945, 0.545));
  batch.add(m.blackGloss, place(rbox(0.26, 0.17, 0.02, 0.008), 0.0, 0.855, 0.47, -0.08));
  batch.add(m.chrome, place(new THREE.BoxGeometry(0.72, 0.008, 0.006), -0.36, 0.8, 0.482));
  for (const x of [-0.66, -0.18, 0.18, 0.66]) {
    batch.add(m.blackGloss, place(rbox(0.1, 0.05, 0.02, 0.008), x, 0.88, 0.478));
    batch.add(m.chrome, place(new THREE.BoxGeometry(0.07, 0.005, 0.004), x, 0.88, 0.466));
  }

  // centre console and gear lever
  batch.add(m.interior, place(rbox(0.2, 0.26, 0.2, 0.03), 0, 0.62, 0.46), place(rbox(0.22, 0.16, 0.62, 0.04), 0, 0.42, 0.06));
  batch.add(m.blackGloss, rod(vec(0, 0.5, 0.24), vec(0, 0.6, 0.22), 0.012));
  batch.add(m.blackPlastic, new THREE.SphereGeometry(0.032, 16, 12).translate(0, 0.62, 0.218));

  // steering wheel and column
  const q = new THREE.Quaternion().setFromAxisAngle(vec(1, 0, 0), STEERING.tilt);
  const m4 = new THREE.Matrix4().compose(STEERING.centre, q, vec(1, 1, 1));
  const wheelParts = [
    new THREE.TorusGeometry(0.18, 0.016, 12, 48),
    rbox(0.14, 0.1, 0.05, 0.025),
    new THREE.BoxGeometry(0.3, 0.03, 0.018).translate(0, -0.008, 0.004),
    new THREE.BoxGeometry(0.036, 0.14, 0.018).translate(0, -0.11, 0.004),
  ];
  for (const g of wheelParts) batch.add(m.blackPlastic, g.applyMatrix4(m4));
  batch.add(m.chrome, new THREE.TorusGeometry(0.016, 0.0025, 8, 24).translate(0, 0, -0.027).applyMatrix4(m4));
  batch.add(m.blackPlastic, rod(vec(0.37, 0.828, 0.255), vec(0.37, 0.745, 0.52), 0.032), place(rbox(0.1, 0.085, 0.1, 0.025), 0.37, 0.795, 0.36, 0.3));
  // indicator stalks
  for (const s of [1, -1]) batch.add(m.blackPlastic, rod(vec(0.37 + s * 0.045, 0.805, 0.345), vec(0.37 + s * 0.16, 0.82, 0.31), 0.009));
  // pedals
  for (const [x, w] of [
    [0.5, 0.05],
    [0.4, 0.07],
    [0.27, 0.045],
  ]) {
    batch.add(m.blackPlastic, place(rbox(w, 0.08, 0.016, 0.006), x, 0.37, 0.7, -0.5));
    batch.add(m.darkSteel, rod(vec(x, 0.4, 0.71), vec(x, 0.56, 0.78), 0.007));
  }

  // front seats
  for (const s of [1, -1]) {
    const x = s * 0.375;
    batch.add(m.seat, place(rbox(0.44, 0.12, 0.46, 0.05), x, 0.45, -0.02, -0.07));
    batch.add(m.seat, place(rbox(0.4, 0.6, 0.11, 0.05), x, 0.76, -0.33, -0.22));
    batch.add(m.seat, place(rbox(0.24, 0.17, 0.09, 0.04), x, 1.14, -0.42, -0.1));
    for (const o of [-0.21, 0.21]) {
      batch.add(m.interior, place(rbox(0.07, 0.5, 0.15, 0.03), x + o, 0.73, -0.305, -0.22));
      batch.add(m.interior, place(rbox(0.07, 0.1, 0.46, 0.03), x + o, 0.47, -0.02, -0.07));
    }
    batch.add(m.darkSteel, rod(vec(x - 0.05, 1.0, -0.39), vec(x - 0.05, 1.08, -0.41), 0.006), rod(vec(x + 0.05, 1.0, -0.39), vec(x + 0.05, 1.08, -0.41), 0.006));
  }
  // rear bench, headrests, parcel shelf, boot trim
  batch.add(m.seat, place(rbox(1.3, 0.14, 0.44, 0.06), 0, 0.5, -0.9, -0.1));
  batch.add(m.seat, place(rbox(1.32, 0.56, 0.12, 0.05), 0, 0.77, -1.2, -0.3));
  for (const x of [-0.44, 0, 0.44]) batch.add(m.seat, place(rbox(0.2, 0.13, 0.08, 0.035), x, 1.08, -1.34, -0.15));
  batch.add(m.interior, place(rbox(1.24, 0.025, 0.4, 0.01), 0, 0.955, -1.58));
  batch.add(m.interior, place(new THREE.BoxGeometry(1.14, 0.012, 0.7), 0, 0.45, -1.55));

  // door cards and side trim
  for (const s of [1, -1]) {
    batch.add(m.interior, place(rbox(0.03, 0.56, 0.9, 0.012), s * 0.775, 0.64, 0.2));
    batch.add(m.interior, place(rbox(0.03, 0.58, 0.72, 0.012), s * 0.775, 0.65, -0.66));
    batch.add(m.blackPlastic, place(rbox(0.05, 0.045, 0.46, 0.02), s * 0.75, 0.74, 0.12), place(rbox(0.05, 0.045, 0.36, 0.02), s * 0.75, 0.75, -0.66));
    batch.add(m.interior, place(rbox(0.05, 0.62, 0.5, 0.012), s * 0.72, 0.68, -1.4));
  }
  // rear view mirror
  batch.add(m.blackPlastic, place(rbox(0.19, 0.065, 0.03, 0.015), 0, 1.31, 0.14, 0.1), tubeGeo([vec(0, 1.335, 0.15), vec(0, 1.37, 0.17)], 0.008, 4, 6));
  batch.into(root, 'car.interior');

  // inner trim of pillars and roof lining, so no body paint shows from inside
  const windows: P2[][] = [
    [
      [-1.31, 0.94],
      [0.6, 0.94],
      [0.6, 1.0],
      [0.12, 1.31],
      [-1.13, 1.335],
      [-1.31, 1.08],
    ],
  ];
  addPair(root, ghPanel({ holes: windows.map((w) => inset(w, 0)), offset: -0.02 }), m.interior, 'pillarTrim');
  const lining = tessellate({
    columns: patchColumns(),
    rows: () => range(0, 1, 0.125),
    point: roofPoint,
    sign: 1,
    offset: -0.022,
    h: 2e-4,
  });
  addPair(root, lining, m.interior, 'headliner');
  return root;
}
