/**
 * Static underside hardware that makes the view from below read as a car: subframe, anti-roll bar,
 * steering rack, pendulum support, drive shafts, lower control arms, exhaust, lower hoses.
 * (Hubs, floor and wheel wells belong to the car module.)
 * Everything stays clear of the lines of sight to the oil pan bolts.
 */
import * as THREE from 'three';
import {
  bake,
  beam,
  boltShape,
  box,
  cyl,
  fixedBolt,
  latheY,
  pipe,
  planXZ,
  plateY,
  rbox,
  torus,
  type Kit,
  type V3,
} from './kit';

/** Rubber bellows around a CV joint, axis from `a` toward `b`. */
function boot(kit: Kit, a: V3, b: V3, big: number, small: number): THREE.Mesh {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const length = from.distanceTo(to);
  const profile: THREE.Vector2[] = [];
  const folds = 5;
  for (let i = 0; i <= folds * 2; i++) {
    const t = i / (folds * 2);
    const r = THREE.MathUtils.lerp(big, small, t) * (i % 2 ? 0.76 : 1);
    profile.push(new THREE.Vector2(r, t * length));
  }
  const m = new THREE.Mesh(new THREE.LatheGeometry(profile, 22), kit.rubber);
  m.castShadow = true;
  m.position.copy(from);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
  return m;
}

function rod(a: V3, b: V3, radius: number, material: THREE.Material, segments = 18): THREE.Mesh {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const m = cyl(radius, from.distanceTo(to), [0, 0, 0], material, 'y', segments);
  m.position.copy(from).add(to).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
  return m;
}

export function buildScenery(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const bolt = boltShape(0.022, 0, 'xzn');
  const down = (x: number, y: number, z: number): void => {
    g.add(fixedBolt(bolt, kit.darkSteel, kit.recess, [x, y, z], [0, -1, 0]));
  };

  // ---- subframe ------------------------------------------------------------
  const frame = planXZ([
    [-0.52, 0.84],
    [-0.2, 0.9],
    [0.2, 0.9],
    [0.52, 0.84],
    [0.56, 0.92],
    [0.5, 1.0],
    [0.47, 1.095],
    [0.39, 1.095],
    [0.36, 1.0],
    [0.24, 0.975],
    [-0.24, 0.975],
    [-0.36, 1.0],
    [-0.39, 1.095],
    [-0.47, 1.095],
    [-0.5, 1.0],
    [-0.56, 0.92],
  ]);
  g.add(plateY(frame, 0.196, 0.042, kit.subframe, 0.012, 8));
  for (const side of [-1, 1]) {
    // pressed recess, rubber mounts and body bolts
    g.add(rbox([0.13, 0.006, 0.05], [side * 0.3, 0.1945, 0.945], kit.subframe, 0.003));
    g.add(cyl(0.042, 0.02, [side * 0.5, 0.196, 0.905], kit.subframe, 'y', 24));
    g.add(cyl(0.026, 0.012, [side * 0.5, 0.186, 0.905], kit.rubber, 'y', 20));
    down(side * 0.5, 0.18, 0.905);
    down(side * 0.43, 0.196, 1.07);
    down(side * 0.19, 0.192, 0.93);
  }
  // anti-roll bar
  g.add(
    pipe(
      [
        [-0.63, 0.25, 1.17],
        [-0.55, 0.263, 0.985],
        [-0.42, 0.265, 0.955],
        [0, 0.27, 0.955],
        [0.42, 0.265, 0.955],
        [0.55, 0.263, 0.985],
        [0.63, 0.25, 1.17],
      ],
      0.0115,
      kit.darkSteel,
      60,
    ),
  );
  for (const x of [-0.36, 0.36]) g.add(rbox([0.05, 0.05, 0.05], [x, 0.262, 0.955], kit.subframe, 0.014));
  // steering rack and tie rods
  g.add(cyl(0.024, 0.62, [0, 0.318, 1.02], kit.gearAlu, 'x', 18));
  g.add(cyl(0.038, 0.09, [0.2, 0.322, 1.015], kit.gearAlu, 'x', 20));
  for (const side of [-1, 1]) {
    g.add(boot(kit, [side * 0.31, 0.318, 1.02], [side * 0.44, 0.318, 1.025], 0.032, 0.014));
    g.add(rod([side * 0.43, 0.318, 1.024], [side * 0.66, 0.3, 1.09], 0.008, kit.darkSteel, 10));
  }

  // ---- lower control arms --------------------------------------------------
  // pressed steel, kept behind the oil pan: ball joint at the hub, two bushes at the subframe
  for (const side of [-1, 1]) {
    const ballZ = side < 0 ? 1.323 : 1.313;
    const outline: [number, number][] = [
      [0.705, ballZ - 0.018],
      [0.69, ballZ + 0.022],
      [0.662, ballZ + 0.016],
      [0.56, 1.205],
      [0.455, 1.135],
      [0.418, 1.12],
      [0.424, 1.082],
      [0.49, 1.088],
      [0.53, 1.06],
      [0.518, 0.985],
      [0.515, 0.93],
      [0.562, 0.922],
      [0.6, 1.075],
      [0.66, 1.215],
    ];
    g.add(plateY(planXZ(outline.map(([x, z]) => [side * x, z])), 0.207, 0.019, kit.subframe, 0.004, 4));
    g.add(cyl(0.028, 0.03, [side * 0.685, 0.216, ballZ], kit.darkSteel, 'y', 20));
    down(side * 0.685, 0.201, ballZ);
    g.add(cyl(0.027, 0.055, [side * 0.44, 0.218, 1.102], kit.rubber, 'x', 20));
    down(side * 0.44, 0.191, 1.102);
    g.add(cyl(0.037, 0.034, [side * 0.538, 0.216, 0.945], kit.rubber, 'y', 24));
    down(side * 0.538, 0.199, 0.945);
    // coupling rod up to the anti-roll bar
    g.add(rod([side * 0.625, 0.222, 1.176], [side * 0.628, 0.252, 1.17], 0.009, kit.darkSteel, 10));
  }

  // ---- pendulum support (gearbox to subframe) ------------------------------
  g.add(cyl(0.034, 0.045, [0.185, 0.245, 0.985], kit.rubber, 'x', 22));
  g.add(cyl(0.04, 0.036, [0.185, 0.245, 0.985], kit.subframe, 'x', 24));
  g.add(beam([0.185, 0.248, 1.0], [0.185, 0.28, 1.235], 0.034, 0.03, kit.gearAlu, 0.012));
  g.add(rbox([0.07, 0.03, 0.05], [0.185, 0.29, 1.255], kit.gearAlu, 0.01));
  down(0.185, 0.273, 1.248);

  // ---- drive shafts --------------------------------------------------------
  // right: intermediate shaft behind the block, bearing bracket, shaft to the wheel
  g.add(rod([0.062, 0.322, 1.17], [-0.12, 0.317, 1.157], 0.0165, kit.darkSteel));
  g.add(cyl(0.032, 0.024, [-0.105, 0.317, 1.158], kit.gearAlu, 'x', 24));
  g.add(beam([-0.105, 0.325, 1.17], [-0.105, 0.37, 1.222], 0.02, 0.022, kit.gearAlu, 0.006));
  g.add(boot(kit, [-0.122, 0.317, 1.157], [-0.2, 0.316, 1.157], 0.037, 0.019));
  g.add(rod([-0.19, 0.316, 1.157], [-0.54, 0.314, 1.175], 0.0145, kit.steel));
  g.add(boot(kit, [-0.6, 0.314, 1.19], [-0.53, 0.314, 1.172], 0.04, 0.019));
  g.add(rod([-0.595, 0.314, 1.19], [-0.665, 0.316, 1.3], 0.022, kit.darkSteel));
  // left
  g.add(boot(kit, [0.238, 0.322, 1.215], [0.32, 0.32, 1.235], 0.044, 0.019));
  g.add(rod([0.31, 0.32, 1.232], [0.58, 0.316, 1.3], 0.0145, kit.steel));
  g.add(boot(kit, [0.65, 0.316, 1.318], [0.57, 0.316, 1.298], 0.042, 0.019));

  // ---- exhaust -------------------------------------------------------------
  // front section with particulate filter, then through the tunnel to the rear silencer
  const path: V3[] = [
    [0.02, 0.585, 1.18],
    [0.06, 0.52, 1.13],
    [0.065, 0.43, 1.108],
    [0.07, 0.34, 1.09],
    [0.07, 0.285, 1.025],
    [0.055, 0.275, 0.94],
    [0.012, 0.268, 0.85],
    [0.0, 0.26, 0.815],
  ];
  g.add(pipe(path, 0.029, kit.exhaust, 56, 14));
  g.add(
    pipe(
      [
        [0, 0.26, 0.815],
        [-0.02, 0.255, 0.3],
        [-0.02, 0.255, -0.55],
        [0.08, 0.23, -0.85],
        [0.16, 0.2, -1.13],
        [0.2, 0.235, -1.36],
        [0.23, 0.29, -1.6],
        [0.28, 0.31, -1.8],
      ],
      0.028,
      kit.exhaust,
      72,
      10,
    ),
  );
  g.add(cyl(0.06, 0.34, [-0.02, 0.255, 0.28], kit.sheet, 'z', 20));
  for (const z of [0.11, 0.45]) g.add(torus(0.06, 0.004, [-0.02, 0.255, z], kit.zinc, 'z', 6, 24));
  const silencer = cyl(0.095, 0.52, [0, 0, 0], kit.sheet, 'x', 24);
  silencer.scale.z = 0.76;
  silencer.rotation.x = Math.PI / 2;
  silencer.position.set(0.28, 0.31, -1.84);
  g.add(silencer);
  g.add(rod([0.44, 0.285, -1.9], [0.47, 0.268, -1.975], 0.025, kit.darkSteel));
  g.add(box([0.19, 0.004, 0.66], [0, 0.318, 0.22], kit.foil));
  // particulate filter right behind the engine
  const dpf = latheY(
    [
      [0.001, -0.1],
      [0.032, -0.095],
      [0.062, -0.07],
      [0.064, 0.07],
      [0.045, 0.095],
      [0.03, 0.105],
    ],
    kit.dpf,
    26,
  );
  dpf.position.set(0.066, 0.45, 1.115);
  dpf.rotation.x = -0.12;
  g.add(dpf);
  for (const dy of [-0.066, 0.066]) g.add(torus(0.0655, 0.0045, [0.066, 0.45 + dy, 1.115 - dy * 0.12], kit.sheet, 'y', 8, 30));
  g.add(cyl(0.006, 0.04, [0.12, 0.49, 1.11], kit.brass, 'x', 8));
  g.add(pipe([[0.14, 0.49, 1.11], [0.18, 0.5, 1.12], [0.2, 0.56, 1.16]], 0.0035, kit.hose, 14, 6));
  // flexible decoupling element and clamp
  const flex = latheY(
    Array.from({ length: 13 }, (_, i): [number, number] => [i % 2 ? 0.04 : 0.034, -0.042 + i * 0.007]),
    kit.sheet,
    22,
  );
  flex.rotation.x = Math.PI / 2 - 0.1;
  flex.rotation.z = 0.5;
  flex.position.set(0.04, 0.264, 0.9);
  g.add(flex);
  g.add(torus(0.031, 0.004, [0.004, 0.26, 0.83], kit.zinc, 'z', 6, 24));
  // heat shield between exhaust and engine
  g.add(box([0.17, 0.2, 0.0025], [0.07, 0.43, 1.205], kit.foil));

  // ---- lower hoses and pipes ----------------------------------------------
  // radiator bottom hose
  const hose: V3[] = [
    [0.34, 0.3, 1.88],
    [0.31, 0.285, 1.75],
    [0.2, 0.3, 1.66],
    [0.1, 0.375, 1.625],
    [0.055, 0.45, 1.56],
    [0.015, 0.47, 1.48],
  ];
  g.add(pipe(hose, 0.022, kit.hose, 50));
  for (const p of [hose[0], hose[4]]) g.add(torus(0.0228, 0.0028, p, kit.zinc, p === hose[0] ? 'z' : 'x', 6, 22));
  // charge air pipe along the front
  g.add(
    pipe(
      [
        [-0.37, 0.45, 1.72],
        [-0.35, 0.31, 1.745],
        [-0.27, 0.25, 1.755],
        [0.05, 0.232, 1.765],
        [0.3, 0.248, 1.765],
        [0.41, 0.3, 1.82],
      ],
      0.027,
      kit.black,
      60,
    ),
  );
  for (const [x, y, z] of [
    [-0.338, 0.298, 1.748],
    [0.2, 0.238, 1.765],
  ] as V3[]) {
    const band = torus(0.0282, 0.0032, [x, y, z], kit.zinc, 'x', 6, 26);
    if (x < 0) band.rotation.z = -0.9;
    g.add(band);
  }
  // wiring conduit along the front lower edge
  g.add(
    pipe(
      [
        [0.4, 0.4, 1.55],
        [0.18, 0.43, 1.58],
        [0.02, 0.5, 1.56],
        [-0.04, 0.6, 1.53],
      ],
      0.008,
      kit.hose,
      30,
      8,
    ),
  );
  return bake(g);
}
