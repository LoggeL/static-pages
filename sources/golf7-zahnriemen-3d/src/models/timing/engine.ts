/**
 * Static engine above the oil pan flange: cylinder block, head, head cover with injectors and rail,
 * intake with charge air cooler, exhaust side with turbocharger, coolant pipes and wiring.
 * Car coordinates.
 */
import * as THREE from 'three';
import { ENGINE } from '../../core/layout';
import { car, HPP } from './dims';
import type { Mats } from './mats';
import { G495_AXIS, G495_SEAT, OIL_NECK } from './sensors';
import { circle, extrudeG, label, latheZ, polyShape, ringShape, roundPoly, Sculpt, torusG, v3, type V3 } from './util';

const X0 = ENGINE.blockMinX;
const X1 = ENGINE.blockMaxX;
const CYL = [-0.36, -0.272, -0.184, -0.096];

/** Corrugated protective tube. */
function loom(s: Sculpt, mats: Mats, points: V3[], radius: number): void {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => v3(...p)),
    false,
    'centripetal',
  );
  const length = curve.getLength();
  s.tube(points, radius * 0.9, mats.plastic, Math.round(length * 90), 8);
  const rings = Math.floor(length / 0.012);
  for (let i = 1; i < rings; i++) {
    const t = i / rings;
    const p = curve.getPointAt(t);
    s.add(torusG(radius * 0.92, radius * 0.18, curve.getTangentAt(t), 4, 8), mats.plastic, { at: [p.x, p.y, p.z] });
  }
}

/** Hose clamp (worm drive band). */
function clamp(s: Sculpt, mats: Mats, at: V3, dir: V3, radius: number): void {
  s.add(torusG(radius, 0.0022, v3(...dir), 6, 28), mats.zinc, { at });
  s.box(0.009, 0.006, 0.008, mats.zinc, [at[0], at[1] + radius, at[2]], 0.0015);
}

/** Air filter housing, its fresh-air inlet and the metered intake on the gearbox side. */
function induction(s: Sculpt, mats: Mats): void {
  // Clear the upper radiator hose underneath the inner-front corner of the box.
  s.slab([0.284, 0.632, 1.332], [0.604, 0.794, 1.617], mats.plastic, 0.027);
  s.slab([0.226, 0.777, 1.314], [0.621, 0.798, 1.634], mats.connector, 0.009);
  s.slab([0.232, 0.797, 1.32], [0.615, 0.856, 1.624], mats.intake, 0.018);
  // Moulded steps across the five raised channels on the lid.
  for (let i = 0; i < 5; i++) {
    const z = 1.357 + i * 0.057;
    s.box(0.321, 0.012, 0.033, mats.intake, [0.429, 0.855, z], 0.005);
    s.box(0.168, 0.009, 0.031, mats.coverRib, [0.505, 0.863, z], 0.003);
    s.box(0.024, 0.007, 0.031, mats.coverRib, [0.416, 0.862, z], 0.002, [0, 0, 0.31]);
  }
  for (const z of [1.343, 1.475, 1.601]) {
    for (const x of [0.231, 0.616]) {
      s.cyl(0.012, 0.059, mats.plastic, [x, 0.814, z], 'y', 14);
      s.cyl(0.006, 0.003, mats.darkSteel, [x, 0.844, z], 'y', 12);
      s.cyl(0.003, 0.001, mats.screwRecess, [x, 0.8456, z], 'y', 6);
    }
  }
  for (let i = 0; i < 11; i++) {
    s.box(0.005, 0.036, 0.02, mats.intake, [0.265 + 0.031 * i, 0.814, 1.626], 0.002);
  }
  s.slab([0.312, 0.711, 1.587], [0.427, 0.789, 1.771], mats.plastic, 0.018);
  for (let i = 0; i < 5; i++) s.box(0.12, 0.08, 0.005, mats.plastic, [0.37, 0.752, 1.654 + i * 0.015], 0.002);

  // The flow sensor and its plug sit on the outlet, leading to a flexible
  // bellows above the gearbox and the compressor inlet behind the head.
  const path: V3[] = [
    [0.304, 0.807, 1.359], [0.275, 0.816, 1.287], [0.249, 0.855, 1.219],
    [0.198, 0.865, 1.168], [0.116, 0.855, 1.113], [0.071, 0.833, 1.057],
    [0.073, 0.736, 1.04], [0.047, 0.672, 1.087], [-0.011, 0.67, 1.129],
  ];
  s.tube(path, 0.043, mats.hose, 52, 18);
  const c = new THREE.CatmullRomCurve3(path.map((p) => v3(...p)), false, 'centripetal');
  for (let i = 0; i < 14; i++) {
    const t = 0.267 + 0.017 * i;
    const p = c.getPointAt(t);
    s.add(torusG(0.043, 0.0036, c.getTangentAt(t), 5, 20), mats.plastic, { at: [p.x, p.y, p.z] });
  }
  for (const t of [0.095, 0.238, 0.523, 0.879]) {
    const p = c.getPointAt(t);
    const v = c.getTangentAt(t);
    clamp(s, mats, [p.x, p.y, p.z], [v.x, v.y, v.z], 0.045);
  }
  s.box(0.05, 0.033, 0.059, mats.plastic, [0.26, 0.878, 1.253], 0.008);
  s.box(0.042, 0.012, 0.046, mats.greyPlastic, [0.26, 0.897, 1.253], 0.003);
  s.box(0.025, 0.024, 0.041, mats.connector, [0.292, 0.878, 1.253], 0.004);
  for (const z of [1.239, 1.267]) s.cyl(0.0033, 0.003, mats.steel, [0.252, 0.904, z], 'y', 8);
  loom(s, mats, [[0.299, 0.878, 1.253], [0.328, 0.881, 1.241], [0.326, 0.856, 1.193], [0.309, 0.8, 1.134], [0.325, 0.769, 1.12]], 0.0075);
  // Guide the small control branch back to the fuse harness along the battery tray.
  loom(s, mats, [[0.478, 0.617, 1.25], [0.431, 0.652, 1.196], [0.303, 0.7, 1.193], [0.165, 0.714, 1.256], [0.121, 0.642, 1.286], [0.133, 0.554, 1.344]], 0.013);
  s.box(0.232, 0.032, 0.131, mats.paintBlack, [0.365, 0.641, 1.198], 0.01);
  s.box(0.077, 0.1, 0.079, mats.cast, [0.342, 0.582, 1.231], 0.009);
  for (const x of [0.274, 0.457]) s.cyl(0.009, 0.014, mats.zinc, [x, 0.662, 1.194], 'y', 6);
  s.tube([[0.16, 0.856, 1.11], [0.115, 0.887, 1.124], [0.046, 0.875, 1.158], [0.021, 0.85, 1.219]], 0.011, mats.hose, 22, 10);
  // Breather on the head and the return hose, below the removable trim.
  s.tube([[-0.19, 0.903, 1.243], [-0.179, 0.902, 1.2], [-0.068, 0.892, 1.183], [0.026, 0.856, 1.21]], 0.0095, mats.hose, 24, 10);
  s.box(0.045, 0.048, 0.054, mats.plastic, [0.016, 0.841, 1.219], 0.009);
}

export function buildEngine(mats: Mats): THREE.Group {
  const root = new THREE.Group();
  root.name = 'engine.static';

  // -------------------------------------------------------------------------
  // Cylinder block
  // -------------------------------------------------------------------------
  const block = new Sculpt();
  block.slab([X0, ENGINE.panFlangeY, 1.23], [X1, 0.699, 1.49], mats.block, 0.009);
  // stiffening ribs on both long sides (the front face keeps room for the oil filter)
  for (const x of [-0.41, -0.318, -0.226, -0.02]) {
    block.slab([x - 0.006, 0.36, 1.485], [x + 0.006, 0.66, 1.498], mats.block, 0.004);
  }
  block.slab([-0.455, 0.572, 1.485], [X1, 0.585, 1.5], mats.block, 0.004);
  for (const x of [-0.41, -0.318, -0.226, -0.134, -0.042]) {
    block.slab([x - 0.006, 0.36, 1.221], [x + 0.006, 0.66, 1.235], mats.block, 0.004);
  }
  block.slab([-0.455, 0.47, 1.22], [X1, 0.484, 1.235], mats.block, 0.004);
  block.slab([X0, 0.62, 1.22], [X1, 0.636, 1.235], mats.block, 0.004);
  // core plugs
  for (const x of [-0.364, -0.272, -0.18, -0.088]) {
    block.cyl(0.021, 0.006, mats.block, [x, 0.556, 1.228], 'z', 28);
    block.cyl(0.016, 0.003, mats.blockPad, [x, 0.556, 1.2245], 'z', 28);
  }
  // gearbox flange
  block.slab([X1 - 0.014, 0.37, 1.2], [X1, 0.7, 1.52], mats.block, 0.006);
  // timing end face: cast bosses and ribs well away from the crankshaft seal area
  for (const [u, v, r] of [
    [-0.108, 0.255, 0.014],
    [0.1, 0.262, 0.014],
    [-0.104, 0.155, 0.012],
    [0.098, 0.15, 0.012],
    [-0.104, 0.064 + 0.075, 0.009],
    [0.085, 0.215, 0.009],
  ]) {
    block.cyl(r, 0.008, mats.block, [X0 - 0.002, ENGINE.crankY + v, ENGINE.crankZ + u], 'x', 20);
    block.cyl(r * 0.45, 0.002, mats.blockPad, [X0 - 0.0065, ENGINE.crankY + v, ENGINE.crankZ + u], 'x', 12);
  }
  for (const [a, b] of [
    [
      [-0.104, 0.155],
      [-0.108, 0.255],
    ],
    [
      [0.098, 0.15],
      [0.1, 0.262],
    ],
    [
      [-0.05, 0.12],
      [0.06, 0.15],
    ],
    [
      [-0.108, 0.255],
      [-0.05, 0.215],
    ],
  ]) {
    block.rod(
      [X0 + 0.001, ENGINE.crankY + a[1], ENGINE.crankZ + a[0]],
      [X0 + 0.001, ENGINE.crankY + b[1], ENGINE.crankZ + b[0]],
      0.0055,
      mats.block,
      8,
    );
  }
  root.add(block.group('block'));
  const castNo = label(['04L 103 021 · 1.6 TDI'], 0.13, 0.018, { color: '#b9bdc2' });
  castNo.rotation.y = Math.PI;
  castNo.position.set(-0.2, 0.652, 1.2285);
  root.add(castNo);

  // -------------------------------------------------------------------------
  // Cylinder head
  // -------------------------------------------------------------------------
  const head = new Sculpt();
  head.slab([X0, 0.698, 1.228], [X1, 0.706, 1.492], mats.sinterDark);
  head.slab([X0, 0.705, 1.19], [X1, 0.842, 1.47], mats.head, 0.016);
  head.slab([X0 + 0.004, 0.832, 1.196], [X1 - 0.004, 0.848, 1.466], mats.head, 0.005);
  for (const x of [-0.405, -0.318, -0.228, -0.138, -0.046]) {
    // webs and head bolt towers on both sides
    head.slab([x - 0.008, 0.71, 1.182], [x + 0.008, 0.836, 1.196], mats.head, 0.005);
    head.slab([x - 0.008, 0.71, 1.466], [x + 0.008, 0.836, 1.478], mats.head, 0.005);
  }
  for (const x of CYL) {
    head.cyl(0.027, 0.012, mats.head, [x, 0.755, 1.185], 'z', 24);
    head.cyl(0.0225, 0.012, mats.head, [x, 0.785, 1.473], 'z', 24);
  }
  root.add(head.group('head'));

  // -------------------------------------------------------------------------
  // Cylinder head cover
  // -------------------------------------------------------------------------
  const cover = new Sculpt();
  cover.slab([X0 + 0.006, 0.845, 1.208], [X1 - 0.006, 0.857, 1.456], mats.headCover, 0.004);
  cover.slab([X0 + 0.012, 0.85, 1.214], [X1 - 0.012, 0.887, 1.448], mats.headCover, 0.022);
  cover.slab([X0 + 0.03, 0.878, 1.243], [X1 - 0.03, 0.894, 1.31], mats.headCover, 0.008);
  cover.slab([X0 + 0.03, 0.878, 1.362], [X1 - 0.03, 0.894, 1.425], mats.headCover, 0.008);
  for (let i = 0; i < 7; i++) {
    const x = -0.17 + i * 0.024;
    cover.slab([x, 0.888, 1.37], [x + 0.008, 0.898, 1.418], mats.headCover, 0.003);
  }
  for (const x of [-0.435, -0.34, -0.23, -0.12, -0.015]) {
    for (const z of [1.2105, 1.4535]) {
      cover.cyl(0.0085, 0.006, mats.headCover, [x, 0.8585, z], 'y', 16);
      cover.cyl(0.0048, 0.005, mats.zinc, [x, 0.862, z], 'y', 6);
    }
  }
  // oil filler neck
  cover.cyl(0.0235, 0.025, mats.headCover, [OIL_NECK[0], OIL_NECK[1] - 0.0115, OIL_NECK[2]], 'y', 28);
  cover.cyl(0.016, 0.001, mats.screwRecess, [OIL_NECK[0], OIL_NECK[1] + 0.0013, OIL_NECK[2]], 'y', 24);
  // vacuum reservoir / breather dome
  cover.cyl(0.032, 0.024, mats.headCover, [-0.19, 0.896, 1.252], 'y', 32);
  cover.cyl(0.024, 0.007, mats.greyPlastic, [-0.19, 0.9105, 1.252], 'y', 28);
  root.add(cover.group('headCover'));
  // -------------------------------------------------------------------------
  // Injectors, common rail and high pressure lines
  // -------------------------------------------------------------------------
  const fuel = new Sculpt();
  CYL.forEach((x) => {
    fuel.cyl(0.017, 0.012, mats.rubber, [x, 0.89, 1.335], 'y', 20);
    fuel.cyl(0.0105, 0.03, mats.steel, [x, 0.905, 1.335], 'y', 16);
    fuel.box(0.042, 0.007, 0.018, mats.zinc, [x + 0.012, 0.897, 1.335], 0.002);
    fuel.cyl(0.0052, 0.008, mats.darkSteel, [x + 0.027, 0.903, 1.335], 'y', 6);
    fuel.box(0.017, 0.017, 0.02, mats.connector, [x, 0.924, 1.335], 0.004);
    fuel.box(0.012, 0.012, 0.016, mats.connector, [x, 0.924, 1.316], 0.003);
    fuel.box(0.006, 0.003, 0.008, mats.tabGreen, [x, 0.931, 1.316], 0.001);
    // high pressure line from the rail
    fuel.tube(
      [
        [x - 0.006, 0.908, 1.343],
        [x - 0.016, 0.912, 1.37],
        [x - 0.028, 0.899, 1.41],
        [x - 0.012, 0.888, 1.448],
        [x - 0.012, 0.874, 1.46],
      ],
      0.0034,
      mats.zinc,
      26,
      8,
    );
    fuel.cyl(0.0068, 0.01, mats.steel, [x - 0.012, 0.878, 1.461], 'y', 6);
  });
  // return rail
  for (let i = 0; i + 1 < CYL.length; i++) {
    fuel.tube(
      [
        [CYL[i] + 0.006, 0.93, 1.328],
        [(CYL[i] + CYL[i + 1]) / 2, 0.915, 1.31],
        [CYL[i + 1] - 0.006, 0.93, 1.328],
      ],
      0.0034,
      mats.hose,
      14,
      6,
    );
  }
  fuel.cyl(0.0135, 0.33, mats.darkSteel, [-0.215, 0.866, 1.462], 'x', 20);
  for (const x of [-0.34, -0.09]) fuel.box(0.022, 0.012, 0.03, mats.zinc, [x, 0.852, 1.458], 0.003);
  fuel.cyl(0.011, 0.02, mats.steel, [-0.388, 0.866, 1.462], 'x', 6);
  fuel.cyl(0.01, 0.026, mats.connector, [-0.037, 0.866, 1.462], 'x', 16);
  // Tie the line into the pump union and the end fitting of the rail.
  const outlet = car(HPP.x + 0.004, HPP.y + 0.073, -0.12);
  fuel.cyl(0.0085, 0.011, mats.steel, outlet, 'y', 6);
  fuel.tube(
    [
      outlet,
      [-0.425, 0.828, 1.515],
      [-0.425, 0.862, 1.512],
      [-0.424, 0.875, 1.487],
      [-0.413, 0.867, 1.465],
      [-0.395, 0.866, 1.462],
    ],
    0.0045,
    mats.zinc,
    28,
    8,
  );
  root.add(fuel.group('fuel'));

  // -------------------------------------------------------------------------
  // Wiring
  // -------------------------------------------------------------------------
  const wires = new Sculpt();
  loom(wires, mats, [
    [0.012, 0.902, 1.36],
    [-0.06, 0.903, 1.298],
    [-0.14, 0.904, 1.3],
    [-0.23, 0.903, 1.296],
    [-0.31, 0.903, 1.3],
    [-0.352, 0.902, 1.306],
  ], 0.0085);
  for (const x of CYL) {
    wires.tube(
      [
        [x + 0.012, 0.902, 1.299],
        [x + 0.004, 0.915, 1.305],
        [x, 0.924, 1.312],
      ],
      0.0032,
      mats.hose,
      8,
      6,
    );
  }
  loom(wires, mats, [
    [0.012, 0.902, 1.36],
    [0.036, 0.87, 1.33],
    [0.04, 0.82, 1.25],
    [0.036, 0.75, 1.19],
  ], 0.011);
  wires.box(0.034, 0.026, 0.044, mats.connector, [0.01, 0.9, 1.37], 0.006);
  root.add(wires.group('wiring'));

  // -------------------------------------------------------------------------
  // Intake manifold with integrated charge air cooler (toward the nose)
  // -------------------------------------------------------------------------
  const intake = new Sculpt();
  induction(intake, mats);
  intake.slab([-0.33, 0.728, 1.518], [-0.002, 0.805, 1.588], mats.intake, 0.028);
  intake.slab([-0.315, 0.8, 1.526], [-0.02, 0.815, 1.58], mats.intake, 0.006);
  for (let i = 0; i < 11; i++) {
    const x = -0.3 + i * 0.026;
    intake.slab([x, 0.812, 1.53], [x + 0.007, 0.822, 1.576], mats.intake, 0.002);
  }
  for (const x of [-0.3, -0.215, -0.128, -0.042]) {
    intake.tube(
      [
        [x, 0.762, 1.535],
        [x, 0.795, 1.51],
        [x, 0.789, 1.47],
      ],
      0.025,
      mats.intake,
      14,
      14,
    );
    intake.cyl(0.0048, 0.006, mats.zinc, [x - 0.036, 0.806, 1.5], 'y', 6);
  }
  intake.slab([-0.345, 0.752, 1.472], [0.004, 0.818, 1.485], mats.intake, 0.004);
  // water connections of the charge air cooler, down to their stubs on the block
  for (const x of [-0.27, -0.07]) {
    intake.tube(
      [
        [x, 0.75, 1.58],
        [x + 0.012, 0.73, 1.612],
        [x + 0.045, 0.69, 1.62],
        [x + 0.075, 0.665, 1.57],
        [x + 0.08, 0.662, 1.488],
      ],
      0.011,
      mats.hose,
      28,
      10,
    );
    intake.cyl(0.015, 0.012, mats.cast, [x + 0.08, 0.662, 1.492], 'z', 14);
    clamp(intake, mats, [x + 0.004, 0.741, 1.594], [0.4, -0.55, 0.72], 0.0125);
  }
  // throttle body and charge pipe
  intake.cyl(0.034, 0.05, mats.cast, [0.02, 0.766, 1.553], 'x', 28);
  intake.box(0.03, 0.05, 0.04, mats.connector, [0.018, 0.806, 1.545], 0.008);
  intake.tube(
    [
      [0.04, 0.766, 1.553],
      [0.085, 0.755, 1.565],
      [0.105, 0.69, 1.6],
      [0.09, 0.56, 1.628],
      [0.06, 0.45, 1.62],
      [0.055, 0.385, 1.545],
      [0.075, 0.375, 1.44],
    ],
    0.031,
    mats.hose,
    60,
    18,
  );
  clamp(intake, mats, [0.055, 0.764, 1.556], [1, -0.2, 0.2], 0.033);
  clamp(intake, mats, [0.092, 0.575, 1.625], [-0.12, -1, 0.1], 0.033);
  root.add(intake.group('intake'));

  // -------------------------------------------------------------------------
  // Exhaust side (toward the bulkhead): manifold, turbocharger, EGR cooler
  // -------------------------------------------------------------------------
  const exhaust = new Sculpt();
  for (const x of CYL) {
    exhaust.tube(
      [
        [x, 0.755, 1.19],
        [x + 0.004, 0.752, 1.16],
        [x + 0.03, 0.742, 1.142],
      ],
      0.019,
      mats.exhaust,
      10,
      12,
    );
  }
  exhaust.tube(
    [
      [-0.37, 0.744, 1.14],
      [-0.23, 0.742, 1.138],
      [-0.13, 0.725, 1.132],
      [-0.12, 0.69, 1.128],
    ],
    0.026,
    mats.exhaust,
    36,
    14,
  );
  // elbow that carries the temperature sender
  const seat = v3(...G495_SEAT);
  const axis = v3(...G495_AXIS).normalize();
  exhaust.tube(
    [
      [-0.35, 0.744, 1.14],
      [-0.39, 0.766, 1.142],
      [-0.405, 0.797, 1.168],
    ],
    0.019,
    mats.exhaust,
    16,
    12,
  );
  const low = seat.clone().addScaledVector(axis, -0.018);
  exhaust.rod([low.x, low.y, low.z], [seat.x, seat.y, seat.z], 0.0125, mats.exhaust, 16);
  // turbine housing, centre housing, compressor
  exhaust.add(torusG(0.034, 0.021, 'x', 14, 36), mats.exhaust, { at: [-0.128, 0.67, 1.13] });
  exhaust.cyl(0.026, 0.05, mats.exhaust, [-0.125, 0.67, 1.13], 'x', 20);
  exhaust.cyl(0.024, 0.04, mats.cast, [-0.086, 0.67, 1.13], 'x', 20);
  for (let i = 0; i < 4; i++) exhaust.cyl(0.03, 0.0035, mats.cast, [-0.1 + i * 0.008, 0.67, 1.13], 'x', 20);
  exhaust.add(torusG(0.037, 0.022, 'x', 14, 36), mats.cast, { at: [-0.048, 0.67, 1.13] });
  exhaust.cyl(0.027, 0.045, mats.cast, [-0.03, 0.67, 1.13], 'x', 24);
  exhaust.tube(
    [
      [-0.048, 0.71, 1.13],
      [-0.02, 0.755, 1.13],
      [0.05, 0.775, 1.14],
      [0.095, 0.745, 1.18],
      [0.1, 0.66, 1.22],
      [0.07, 0.58, 1.25],
    ],
    0.022,
    mats.hose,
    28,
    14,
  );
  // outlet toward the particulate filter
  exhaust.tube(
    [
      [-0.148, 0.655, 1.13],
      [-0.12, 0.615, 1.135],
      [-0.05, 0.6, 1.14],
      [0.02, 0.585, 1.178],
    ],
    0.027,
    mats.exhaust,
    28,
    14,
  );
  // boost pressure actuator with rod
  exhaust.cyl(0.022, 0.04, mats.paintBlack, [-0.075, 0.748, 1.108], 'y', 24);
  exhaust.cyl(0.0245, 0.005, mats.zinc, [-0.075, 0.748, 1.108], 'y', 24);
  exhaust.rod([-0.075, 0.728, 1.108], [-0.115, 0.675, 1.104], 0.003, mats.steel, 8);
  // heat shield with pressed ribs
  exhaust.slab([-0.345, 0.766, 1.112], [-0.095, 0.808, 1.182], mats.heatShield, 0.018);
  for (let i = 0; i < 5; i++) {
    const x = -0.32 + i * 0.048;
    exhaust.slab([x, 0.804, 1.12], [x + 0.016, 0.813, 1.174], mats.heatShield, 0.004);
  }
  for (const x of [-0.31, -0.13]) exhaust.cyl(0.0055, 0.006, mats.zinc, [x, 0.815, 1.147], 'y', 6);
  // EGR cooler
  exhaust.slab([-0.43, 0.598, 1.104], [-0.29, 0.684, 1.176], mats.cast, 0.016);
  for (let i = 0; i < 8; i++) exhaust.slab([-0.42 + i * 0.016, 0.594, 1.101], [-0.414 + i * 0.016, 0.688, 1.176], mats.cast, 0.002);
  exhaust.rod([-0.31, 0.64, 1.17], [-0.31, 0.64, 1.232], 0.02, mats.cast, 14);
  root.add(exhaust.group('exhaust'));

  // -------------------------------------------------------------------------
  // Coolant pipes, thermostat, lifting eye
  // -------------------------------------------------------------------------
  const cool = new Sculpt();
  cool.slab([0.018, 0.712, 1.34], [0.058, 0.8, 1.45], mats.greyPlastic, 0.014);
  cool.cyl(0.024, 0.026, mats.greyPlastic, [0.052, 0.762, 1.43], 'x', 24);
  cool.tube(
    [
      [0.06, 0.762, 1.432],
      [0.12, 0.765, 1.47],
      [0.16, 0.74, 1.56],
      // to the upper radiator hose that the car body ends above the gearbox
      [0.24, 0.752, 1.64],
      [0.3, 0.74, 1.712],
    ],
    0.022,
    mats.hose,
    44,
    14,
  );
  clamp(cool, mats, [0.078, 0.764, 1.443], [1, 0, 0.6], 0.0225);
  // port for the lower radiator hose whose engine end the car module draws
  cool.tube(
    [
      [-0.47, 0.62, 1.66],
      [-0.448, 0.65, 1.625],
      [-0.432, 0.66, 1.56],
      [-0.43, 0.66, 1.488],
    ],
    0.022,
    mats.greyPlastic,
    24,
    12,
  );
  cool.tube(
    [
      [0.04, 0.795, 1.37],
      [0.05, 0.85, 1.33],
      [0.045, 0.875, 1.24],
      [0.0, 0.87, 1.15],
      [-0.03, 0.82, 1.11],
      [-0.03, 0.72, 1.105],
    ],
    0.0095,
    mats.hose,
    28,
    10,
  );
  // metal pipe along the rear of the block back to the pump
  cool.tube(
    [
      [0.035, 0.73, 1.4],
      [0.045, 0.69, 1.28],
      [0.01, 0.655, 1.205],
      [-0.12, 0.605, 1.202],
      [-0.27, 0.6, 1.2],
      [-0.4, 0.575, 1.21],
      [-0.452, 0.56, 1.235],
    ],
    0.0145,
    mats.darkSteel,
    60,
    12,
  );
  for (const x of [-0.37, -0.17]) cool.box(0.016, 0.03, 0.03, mats.zinc, [x, 0.601, 1.214], 0.004);
  // lifting eye at the rear of the head, used by the support bridge
  const eye = roundPoly(
    [
      [-0.362, 0.808],
      [-0.318, 0.808],
      [-0.315, 0.888],
      [-0.322, 0.899],
      [-0.348, 0.899],
      [-0.356, 0.888],
    ],
    0.009,
  );
  eye.holes.push(circle(0.0112, -0.335, 0.8805, true));
  cool.add(extrudeG(eye, 1.1865, 1.1935, 0.0012), mats.zinc);
  cool.cyl(0.0085, 0.007, mats.darkSteel, [-0.34, 0.822, 1.183], 'z', 6);
  root.add(cool.group('coolant'));

  // -------------------------------------------------------------------------
  // Small details on the end faces: sensor and plugs
  // -------------------------------------------------------------------------
  const extra = new Sculpt();
  extra.add(latheZ([[0.0001, 0], [0.011, 0], [0.011, 0.012], [0.006, 0.016], [0.006, 0.03], [0.0001, 0.03]], 20), mats.brass, {
    at: [-0.1, 0.66, 1.502],
  });
  extra.add(extrudeG(ringShape(0.016, 0), 0, 0.006, 0.0012), mats.blockPad, { at: [-0.37, 0.52, 1.49] });
  extra.add(extrudeG(polyShape([[-0.012, -0.012], [0.012, -0.012], [0.012, 0.012], [-0.012, 0.012]]), 0, 0.016, 0.003), mats.connector, {
    at: [-0.39, 0.665, 1.49],
  });
  root.add(extra.group('endDetails'));
  return root;
}
