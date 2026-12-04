/** Oil filter module with cooler on the front face of the block; screw cap facing down. */
import * as THREE from 'three';
import { mesh } from '../../core/geometry';
import { ENGINE } from '../../core/layout';
import { FILTER } from './dims';
import {
  at,
  bake,
  box,
  boltShape,
  cyl,
  fixedBolt,
  label,
  latheY,
  pipe,
  rbox,
  torus,
  type Kit,
} from './kit';

const { x: X, z: Z } = FILTER;
const BLOCK_FRONT = ENGINE.crankZ + ENGINE.halfDepth;

export function buildFilterHousing(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const alu = kit.gearAlu;
  g.add(
    latheY(
      [
        [0.03, 0.4385],
        [0.0485, 0.4385],
        [0.0495, 0.446],
        [0.046, 0.452],
        [0.044, 0.536],
        [0.038, 0.548],
        [0.001, 0.55],
      ],
      alu,
      30,
    ).translateX(X).translateZ(Z),
  );
  g.add(cyl(0.041, 0.002, [X, 0.4402, Z], kit.hole, 'y', 28));
  g.add(torus(0.0395, 0.002, [X, 0.4384, Z], kit.face));
  // ribs around the housing
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const rib = rbox([0.005, 0.075, 0.007], [X + Math.cos(a) * 0.0455, 0.495, Z + Math.sin(a) * 0.0455], alu, 0.002);
    rib.rotation.y = -a;
    g.add(rib);
  }
  // mounting flange to the block
  g.add(rbox([0.125, 0.115, 0.02], [X, 0.52, BLOCK_FRONT + 0.01], alu, 0.007));
  g.add(rbox([0.075, 0.085, 0.032], [X, 0.515, BLOCK_FRONT + 0.028], alu, 0.01));
  const bolt = boltShape(0.012, 0, 'torx');
  for (const [dx, y] of [
    [-0.052, 0.473],
    [0.052, 0.473],
    [-0.052, 0.568],
    [0.052, 0.568],
  ]) {
    g.add(cyl(0.011, 0.022, [X + dx, y, BLOCK_FRONT + 0.011], alu, 'z', 16));
    g.add(fixedBolt(bolt, kit.zinc, kit.recess, [X + dx, y, BLOCK_FRONT + 0.022], [0, 0, 1]));
  }
  // oil cooler: stacked plates on top
  for (let i = 0; i < 9; i++) {
    g.add(rbox([0.1, 0.0042, 0.088], [X, 0.5545 + i * 0.0068, Z - 0.006], kit.face, 0.0018));
    g.add(box([0.086, 0.0028, 0.074], [X, 0.558 + i * 0.0068, Z - 0.006], kit.gearAlu));
  }
  g.add(rbox([0.106, 0.008, 0.094], [X, 0.617, Z - 0.006], alu, 0.003));
  // coolant stubs and hose
  for (const dz of [-0.025, 0.015]) g.add(cyl(0.012, 0.035, [X + 0.062, 0.592, Z + dz], kit.sheet, 'x', 16));
  g.add(
    pipe(
      [
        [X + 0.072, 0.592, Z + 0.015],
        [X + 0.115, 0.585, Z + 0.025],
        [X + 0.135, 0.545, Z + 0.015],
        [X + 0.135, 0.52, BLOCK_FRONT],
      ],
      0.0135,
      kit.hose,
      24,
    ),
  );
  // oil pressure switch
  g.add(cyl(0.009, 0.022, [X - 0.056, 0.51, Z - 0.012], kit.brass, 'x', 6));
  g.add(cyl(0.011, 0.016, [X - 0.073, 0.51, Z - 0.012], kit.black, 'x', 14));
  return bake(g);
}

/** Screw cap; origin on the cap axis (x, z), y in car coordinates. */
export function buildFilterCap(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const material = kit.filterCap;
  const shell = latheY(
    [
      [0.0265, 0.4045],
      [0.036, 0.4055],
      [0.044, 0.41],
      [0.0475, 0.4165],
      [0.0475, 0.4375],
      [0.0455, 0.4405],
      [0.042, 0.4405],
      [0.041, 0.414],
      [0.03, 0.409],
      [0.0265, 0.4045],
    ],
    material,
    40,
  );
  g.add(shell);
  g.add(cyl(0.027, 0.002, [0, 0.4048, 0], material, 'y', 30));
  // grip ribs
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rib = rbox([0.0042, 0.02, 0.005], [Math.cos(a) * 0.0478, 0.4265, Math.sin(a) * 0.0478], material, 0.0015, 1);
    rib.rotation.y = -a;
    g.add(rib);
  }
  // hexagon for the socket
  const hex = new THREE.CylinderGeometry(0.0235, 0.0225, 0.0085, 6).toNonIndexed();
  hex.computeVertexNormals();
  g.add(at(mesh(hex, kit.filterHex), 0, 0.4, 0));
  g.add(torus(0.0105, 0.0012, [0, 0.3958, 0], kit.face));
  const torque = label(['25 Nm'], '#e9ecf0', 0.03, 0.01, 60);
  torque.rotation.x = Math.PI / 2;
  torque.position.set(0, 0.40445, 0.0345);
  g.add(torque);
  const arrow = label(['◀ ZU'], '#e9ecf0', 0.022, 0.009, 56);
  arrow.rotation.x = Math.PI / 2;
  arrow.position.set(0, 0.40445, -0.0345);
  g.add(arrow);
  const cap = bake(g);
  cap.position.set(X, 0, Z);
  return cap;
}

/** Pleated paper insert with its plastic end discs; origin on the axis. */
export function buildFilterElement(kit: Kit, paper: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const pleats = 34;
  const shape = new THREE.Shape();
  for (let i = 0; i <= pleats * 2; i++) {
    const a = (i / (pleats * 2)) * Math.PI * 2;
    const r = i % 2 ? 0.027 : 0.0335;
    if (i === 0) shape.moveTo(r * Math.cos(a), r * Math.sin(a));
    else shape.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  shape.holes.push(new THREE.Path().absarc(0, 0, 0.015, 0, Math.PI * 2, true));
  const body = new THREE.ExtrudeGeometry(shape, { depth: 0.112, bevelEnabled: false });
  body.rotateX(-Math.PI / 2);
  body.translate(0, 0.412, 0);
  g.add(mesh(body, paper));
  for (const y of [0.409, 0.527]) {
    g.add(cyl(0.0322, 0.0065, [0, y, 0], kit.black, 'y', 30));
    g.add(torus(0.013, 0.0022, [0, y + (y < 0.45 ? -0.0038 : 0.0038), 0], kit.black));
  }
  g.add(cyl(0.007, 0.012, [0, 0.4025, 0], kit.black, 'y', 12));
  const baked = bake(g);
  baked.position.set(X, 0, Z);
  return baked;
}
