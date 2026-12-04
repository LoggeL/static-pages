/** Noise insulation panel under the engine bay and its six Torx screws. */
import * as THREE from 'three';
import {
  bake,
  box,
  cyl,
  label,
  planXZ,
  planRect,
  plateY,
  rbox,
  torus,
  type Kit,
} from './kit';

export const UNDERTRAY_Y = 0.145;

/** Screw positions (x, z), numbers 1..6: front, sides, rear. */
export const UNDERTRAY_SCREWS: [number, number][] = [
  [-0.43, 1.955],
  [0.43, 1.955],
  [-0.565, 1.53],
  [0.565, 1.53],
  [-0.465, 1.135],
  [0.465, 1.135],
];

export function buildUndertray(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const y = UNDERTRAY_Y;
  const outline: [number, number][] = [
    [-0.56, 1.085],
    [-0.2, 1.085],
    [-0.15, 1.13],
    [0.15, 1.13],
    [0.2, 1.085],
    [0.56, 1.085],
    [0.605, 1.13],
    [0.615, 1.4],
    [0.62, 1.72],
    [0.575, 1.93],
    [0.46, 2.015],
    [0.2, 2.045],
    [-0.2, 2.045],
    [-0.46, 2.015],
    [-0.575, 1.93],
    [-0.62, 1.72],
    [-0.615, 1.4],
    [-0.605, 1.13],
  ];
  const shape = planXZ(outline);
  // air outlet slots
  for (let i = 0; i < 5; i++) {
    const x = -0.14 + i * 0.07;
    shape.holes.push(planRect(x - 0.013, x + 0.013, 1.17, 1.25, 0.012, new THREE.Path()));
  }
  g.add(plateY(shape, y, 0.0055, kit.undertray, 0.0015, 8));

  // raised edges at the sides and the front lip
  const edge = (a: [number, number], b: [number, number]): void => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const wall = rbox([0.008, 0.034, length], [(a[0] + b[0]) / 2, y + 0.019, (a[1] + b[1]) / 2], kit.undertray, 0.003);
    wall.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
    g.add(wall);
  };
  edge([-0.605, 1.14], [-0.617, 1.72]);
  edge([-0.617, 1.72], [-0.575, 1.925]);
  edge([0.605, 1.14], [0.617, 1.72]);
  edge([0.617, 1.72], [0.575, 1.925]);
  edge([-0.455, 2.012], [-0.2, 2.04]);
  edge([-0.2, 2.04], [0.2, 2.04]);
  edge([0.2, 2.04], [0.455, 2.012]);

  // pressed stiffening ribs, visible from below
  const rib = (x: number, z: number, w: number, d: number, yaw = 0): void => {
    const m = rbox([w, 0.0065, d], [x, y - 0.0022, z], kit.undertrayRib, 0.0032);
    m.rotation.y = yaw;
    g.add(m);
  };
  for (const x of [-0.5, -0.36, 0.36, 0.5]) rib(x, 1.53, 0.045, 0.52);
  for (const z of [1.33, 1.83]) rib(0, z, 0.6, 0.04);
  rib(-0.17, 1.58, 0.035, 0.5, 0.5);
  rib(0.17, 1.58, 0.035, 0.5, -0.5);
  for (const x of [-0.3, -0.1, 0.1, 0.3]) rib(x, 1.945, 0.1, 0.03);
  // diamond field in the middle
  for (let i = -2; i <= 2; i++) {
    for (let k = -1; k <= 1; k++) rib(i * 0.052 + (k & 1) * 0.026, 1.58 + k * 0.05, 0.026, 0.026, Math.PI / 4);
  }
  // louvres over the slots
  for (let i = 0; i < 5; i++) rib(-0.14 + i * 0.07, 1.262, 0.034, 0.012);

  // service flap with its two quarter-turn fasteners
  const flap = planRect(-0.43, -0.22, 1.64, 1.79, 0.02, new THREE.Shape()) as THREE.Shape;
  g.add(plateY(flap, y - 0.004, 0.004, kit.undertray, 0.0012, 8));
  for (const x of [-0.4, -0.25]) {
    g.add(cyl(0.013, 0.003, [x, y - 0.005, 1.66], kit.undertrayRib, 'y', 20));
    g.add(box([0.018, 0.0016, 0.0035], [x, y - 0.0072, 1.66], kit.recess));
  }
  // screw seats
  for (const [x, z] of UNDERTRAY_SCREWS) {
    g.add(cyl(0.027, 0.004, [x, y - 0.001, z], kit.undertrayRib, 'y', 24));
    g.add(torus(0.0235, 0.0022, [x, y - 0.0028, z], kit.undertrayRib, 'y', 6, 28));
    g.add(cyl(0.006, 0.0006, [x, y - 0.0033, z], kit.hole, 'y', 12));
  }
  // moulding stamps and road film
  const stamp = label(['PP-TV20', '5Q0 825 237'], 'rgba(150,155,162,0.8)', 0.11, 0.045, 38);
  stamp.rotation.set(Math.PI / 2, 0, Math.PI);
  stamp.position.set(0.3, y - 0.0004, 1.67);
  g.add(stamp);
  return bake(g);
}
