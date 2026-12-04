/**
 * Right engine mount with its bracket on the block, the support bridge 10-222 A and the EGR cooler
 * pipe that is fixed to the mount.
 */
import * as THREE from 'three';
import type { PartHandle } from '../../core/types';
import { BRACKET_BOLTS, W_BLOCK } from './dims';
import { nut, screw } from './fasteners';
import type { Mats } from './mats';
import { aimZ, extrudeG, handle, label, polyShape, roundPoly, Sculpt, torusG, type V3, v3 } from './util';

export function buildMount(
  mats: Mats,
  face: THREE.Group,
  engine: THREE.Group,
  root: THREE.Group,
  parts: PartHandle[],
): void {
  // -------------------------------------------------------------------------
  // Engine support bracket (face coordinates): three legs reach through the belt loop
  // -------------------------------------------------------------------------
  const pads = new Sculpt();
  for (const [u, v] of BRACKET_BOLTS) {
    pads.cyl(0.0138, 0.0022, mats.blockPad, [u, v, W_BLOCK + 0.001], 'z', 20);
    pads.cyl(0.0052, 0.0006, mats.screwRecess, [u, v, W_BLOCK + 0.0022], 'z', 12);
  }
  face.add(pads.group('bracketPads'));

  const bracketObj = new THREE.Group();
  {
    const s = new Sculpt();
    const plate = roundPoly(
      [
        [-0.03, 0.276],
        [-0.004, 0.249],
        [0.029, 0.249],
        [0.068, 0.284],
        [0.07, 0.336],
        [-0.006, 0.336],
        [-0.03, 0.308],
      ],
      0.012,
    );
    s.add(extrudeG(plate, 0.0445, 0.062, 0.0022, 8), mats.cast);
    for (const [u, v] of BRACKET_BOLTS) {
      s.cyl(0.0108, 0.128, mats.cast, [u, v, -0.019], 'z', 20);
      s.cyl(0.0126, 0.004, mats.machined, [u, v, 0.0615], 'z', 20);
      s.cyl(0.0045, 0.0006, mats.screwRecess, [u, v, 0.0636], 'z', 12);
    }
    // pad that carries the engine mount, with ribs down to the plate
    s.box(0.076, 0.018, 0.052, mats.cast, [0.032, 0.327, 0.07], 0.004);
    for (const u of [-0.002, 0.032, 0.066]) {
      s.add(
        extrudeG(
          polyShape([
            [0.052, 0.282],
            [0.094, 0.32],
            [0.052, 0.32],
          ]),
          -0.0028,
          0.0028,
          0.0008,
        ),
        mats.cast,
        // profile drawn in (w, v), turned so that its X axis points along w
        { at: [u, 0, 0], rot: [0, -Math.PI / 2, 0] },
      );
    }
    for (const u of [0.005, 0.05]) {
      s.cyl(0.0095, 0.002, mats.machined, [u, 0.3365, 0.077], 'y', 18);
      s.cyl(0.0052, 0.0006, mats.screwRecess, [u, 0.3377, 0.077], 'y', 12);
    }
    bracketObj.add(s.group('mountBracket'));
    const number = label(['04L 199 207'], 0.05, 0.01, { color: '#33363b' });
    number.position.set(0.012, 0.283, 0.0625);
    bracketObj.add(number);
  }
  face.add(bracketObj);
  handle(parts, 'timing.mountBracket', bracketObj, {
    anchor: [0.024, 0.318, 0.063],
    dir: [-0.68, 0.72, 0.1],
    distance: 0.62,
    path: [
      [0, 0, 0.105],
      [0, 0.09, 0.12],
      [0, 0.24, 0.13],
    ],
  });

  BRACKET_BOLTS.forEach(([u, v], i) => {
    const bolt = screw(mats, { head: 0.0094, height: 0.0082, flange: 0.0118, drive: 'hex', length: 0.055, thread: 0.0048, singleUse: true });
    bolt.group.position.set(u, v, 0.0636);
    face.add(bolt.group);
    handle(parts, `timing.bracketBolt${i + 1}`, bolt.group, {
      anchor: [0, 0, bolt.top],
      dir: [-0.75, 0.66, i === 0 ? -0.06 : 0.08],
      distance: 0.5,
      remove: [0, 0, 0.1],
      spin: true,
      wear: bolt.wear,
    });
  });

  // -------------------------------------------------------------------------
  // Engine mount (car coordinates): between the bracket and the right longitudinal member
  // -------------------------------------------------------------------------
  const mountObj = new THREE.Group();
  const AXIS_X = -0.678;
  const AXIS_Z = 1.376;
  {
    const s = new Sculpt();
    // arm on the engine bracket
    const armShape = roundPoly(
      [
        [-0.607, 1.352],
        [-0.66, 1.34],
        [-0.668, 1.43],
        [-0.607, 1.434],
      ],
      0.008,
    );
    // plan view shape drawn in (x, z) and extruded upward
    const flat = (shape: THREE.Shape, y0: number, y1: number, material: THREE.Material, bevel = 0.002): void => {
      s.add(extrudeG(shape, -y1, -y0, bevel), material, { rot: [Math.PI / 2, 0, 0] });
    };
    flat(armShape, 0.7565, 0.778, mats.cast);
    // hydraulic bearing: aluminium shell, rubber collar, steel core
    s.cyl(0.046, 0.072, mats.cast, [AXIS_X, 0.738, AXIS_Z], 'y', 36);
    s.cyl(0.049, 0.007, mats.cast, [AXIS_X, 0.708, AXIS_Z], 'y', 36);
    s.cyl(0.041, 0.012, mats.rubber, [AXIS_X, 0.779, AXIS_Z], 'y', 36);
    s.cyl(0.029, 0.01, mats.cast, [AXIS_X, 0.789, AXIS_Z], 'y', 30);
    s.cyl(0.012, 0.009, mats.zinc, [AXIS_X, 0.797, AXIS_Z], 'y', 6);
    s.torus(0.0462, 0.0022, mats.cast, [AXIS_X, 0.762, AXIS_Z], 'y', 40);
    s.box(0.045, 0.019, 0.07, mats.cast, [-0.645, 0.766, 1.39], 0.006);
    // flange on the longitudinal member
    const flange = roundPoly(
      [
        [-0.755, 1.288],
        [-0.72, 1.288],
        [-0.69, 1.33],
        [-0.69, 1.425],
        [-0.72, 1.462],
        [-0.755, 1.462],
      ],
      0.012,
    );
    flat(flange, 0.692, 0.712, mats.cast);
    for (const z of [1.34, 1.412]) s.box(0.05, 0.034, 0.008, mats.cast, [-0.712, 0.72, z], 0.002, [0, 0, -0.35]);
    // lug of the side screw
    s.box(0.036, 0.034, 0.05, mats.cast, [-0.682, 0.743, 1.318], 0.007);
    for (const z of [1.305, 1.445]) s.cyl(0.0135, 0.002, mats.machined, [-0.7355, 0.7127, z], 'y', 20);
    for (const z of [1.37, 1.416]) s.cyl(0.0125, 0.002, mats.machined, [-0.6225, 0.7788, z], 'y', 20);
    mountObj.add(s.group('engineMount'));
    const sticker = label(['1K0 199 262'], 0.05, 0.012, { color: '#26282c', background: '#e9e6da' });
    sticker.position.set(AXIS_X - 0.0463, 0.742, AXIS_Z);
    sticker.rotation.y = -Math.PI / 2;
    mountObj.add(sticker);
  }
  engine.add(mountObj);
  handle(parts, 'timing.engineMount', mountObj, {
    anchor: [AXIS_X, 0.7985, AXIS_Z],
    dir: [-0.48, 0.85, 0.2],
    distance: 0.68,
    path: [
      [0, 0.12, 0],
      [-0.06, 0.26, 0],
    ],
  });
  const mountBolts: { at: V3; axis: V3; dir: V3 }[] = [
    { at: [-0.7355, 0.7137, 1.305], axis: [0, 1, 0], dir: [-0.42, 0.9, 0.06] },
    { at: [-0.7355, 0.7137, 1.445], axis: [0, 1, 0], dir: [-0.42, 0.9, 0.1] },
    { at: [-0.682, 0.743, 1.2925], axis: [0, 0, -1], dir: [-0.42, 0.68, -0.6] },
    { at: [-0.6225, 0.7798, 1.37], axis: [0, 1, 0], dir: [-0.42, 0.9, 0.06] },
    { at: [-0.6225, 0.7798, 1.416], axis: [0, 1, 0], dir: [-0.42, 0.9, 0.1] },
  ];
  mountBolts.forEach((m, i) => {
    const bolt = screw(mats, { head: 0.0102, height: 0.0092, flange: 0.0132, drive: 'hex', length: 0.05, thread: 0.0052, singleUse: true });
    bolt.group.position.set(...m.at);
    aimZ(bolt.group, m.axis);
    engine.add(bolt.group);
    handle(parts, `timing.mountBolt${i + 1}`, bolt.group, {
      anchor: [0, 0, bolt.top],
      dir: m.dir,
      distance: 0.5,
      remove: [m.axis[0] * 0.09, m.axis[1] * 0.09, m.axis[2] * 0.09],
      spin: true,
      wear: bolt.wear,
    });
  });

  // -------------------------------------------------------------------------
  // Support bridge 10-222 A: rests on both fender seams, spindle hooked into the lifting eye
  // -------------------------------------------------------------------------
  const bridge = new THREE.Group();
  const BAR_Y = 1.122;
  const BAR_Z = 1.19;
  const HOOK_X = -0.335;
  {
    const s = new Sculpt();
    s.box(1.72, 0.046, 0.046, mats.toolBlack, [0, BAR_Y, BAR_Z], 0.006);
    for (const side of [-1, 1]) {
      const x = side * 0.82;
      s.box(0.07, 0.062, 0.062, mats.bridgePaint, [x, BAR_Y, BAR_Z], 0.008);
      // adjustable leg and rubber foot on the fender seam
      s.cyl(0.015, 0.15, mats.toolSteel, [x, 1.035, BAR_Z], 'y', 16);
      s.cyl(0.021, 0.035, mats.toolBlack, [x, 1.082, BAR_Z], 'y', 6);
      s.cyl(0.026, 0.014, mats.toolBlack, [x, 0.962, BAR_Z], 'y', 20);
      s.box(0.056, 0.015, 0.14, mats.bridgePaint, [x, 0.95, BAR_Z], 0.005);
      s.box(0.052, 0.012, 0.136, mats.rubber, [x, 0.937, BAR_Z], 0.004);
      s.cyl(0.0042, 0.09, mats.toolSteel, [x, BAR_Y + 0.036, BAR_Z], 'z', 10);
    }
    // carriage and spindle
    s.box(0.066, 0.07, 0.07, mats.bridgePaint, [HOOK_X, BAR_Y, BAR_Z], 0.01);
    s.cyl(0.0095, 0.27, mats.toolSteel, [HOOK_X, 1.09, BAR_Z], 'y', 14);
    for (let i = 0; i < 20; i++) s.torus(0.0096, 0.0012, mats.toolSteel, [HOOK_X, 1.168 + i * 0.0032, BAR_Z], 'y', 18);
    s.cyl(0.022, 0.02, mats.toolBlack, [HOOK_X, 1.168, BAR_Z], 'y', 6);
    s.cyl(0.013, 0.022, mats.toolBlack, [HOOK_X, 1.23, BAR_Z], 'y', 12);
    s.cyl(0.0075, 0.16, mats.toolSteel, [HOOK_X, 1.234, BAR_Z], 'z', 12);
    for (const side of [-1, 1]) s.cyl(0.012, 0.02, mats.toolRed, [HOOK_X, 1.234, BAR_Z + side * 0.08], 'z', 12);
    // shackle and hook
    s.cyl(0.014, 0.025, mats.toolBlack, [HOOK_X, 0.953, BAR_Z], 'y', 16);
    s.tube(
      [
        [HOOK_X, 0.945, BAR_Z],
        [HOOK_X, 0.915, BAR_Z],
        [HOOK_X, 0.892, BAR_Z + 0.011],
        [HOOK_X, 0.874, BAR_Z + 0.002],
        [HOOK_X, 0.879, BAR_Z - 0.013],
        [HOOK_X, 0.894, BAR_Z - 0.015],
      ],
      0.0058,
      mats.toolYellow,
      28,
      10,
    );
    bridge.add(s.group('supportBridge'));
    for (const x of [-0.58, 0.25]) {
      const text = label(['10-222 A'], 0.13, 0.03, { color: '#161616', background: '#f2c21c' });
      text.position.set(x, BAR_Y, BAR_Z + 0.0236);
      bridge.add(text);
      const top = label(['10-222 A'], 0.13, 0.03, { color: '#161616', background: '#f2c21c' });
      top.rotation.x = -Math.PI / 2;
      top.position.set(x, BAR_Y + 0.0236, BAR_Z);
      bridge.add(top);
    }
  }
  root.add(bridge);
  handle(parts, 'timing.supportBridge', bridge, {
    anchor: [HOOK_X, 1.235, BAR_Z],
    dir: [-0.5, 0.6, 0.62],
    distance: 1.35,
    remove: [0, 0.32, 0],
  });

  // -------------------------------------------------------------------------
  // EGR cooler pipe: from the cooler past the rear side of the engine mount (it stays clear of the
  // belt drive), held there by one nut and one screw
  // -------------------------------------------------------------------------
  const egr = new Sculpt();
  egr.tube(
    [
      [-0.425, 0.66, 1.12],
      [-0.54, 0.668, 1.138],
      [-0.63, 0.668, 1.185],
      [-0.663, 0.662, 1.232],
      [-0.666, 0.65, 1.272],
      [-0.652, 0.6, 1.284],
      [-0.61, 0.54, 1.266],
      [-0.53, 0.496, 1.246],
      [-0.43, 0.49, 1.236],
    ],
    0.0105,
    mats.pipe,
    72,
    12,
  );
  for (const [x, y, z] of [
    [-0.43, 0.66, 1.122],
    [-0.44, 0.49, 1.236],
  ]) {
    egr.cyl(0.0145, 0.014, mats.darkSteel, [x, y, z], 'x', 20);
  }
  // clamps with tabs
  egr.add(torusG(0.0116, 0.0026, v3(-0.45, 0, 0.9), 8, 28), mats.zinc, { at: [-0.6475, 0.6665, 1.208] });
  egr.add(torusG(0.0116, 0.0026, v3(-0.05, -0.2, 0.98), 8, 28), mats.zinc, { at: [-0.665, 0.658, 1.252] });
  egr.box(0.024, 0.004, 0.017, mats.darkSteel, [-0.652, 0.652, 1.208], 0.0015);
  egr.box(0.004, 0.03, 0.017, mats.darkSteel, [-0.6795, 0.667, 1.252], 0.0015);
  // thread of the stud under the first clamp
  egr.cyl(0.0036, 0.016, mats.steel, [-0.652, 0.644, 1.208], 'y', 10);
  engine.add(egr.group('egrPipe'));

  const egrNut = nut(mats, { head: 0.0092, height: 0.0078, flange: 0.011, bore: 0.0038 });
  egrNut.group.position.set(-0.652, 0.65, 1.208);
  aimZ(egrNut.group, [0, -1, 0]);
  engine.add(egrNut.group);
  handle(parts, 'timing.egrNut', egrNut.group, {
    anchor: [0, 0, egrNut.top],
    dir: [-0.62, -0.74, -0.26],
    distance: 0.42,
    remove: [0, -0.05, 0],
    spin: true,
  });

  const egrScrew = screw(mats, { head: 0.0082, height: 0.0064, flange: 0.0102, drive: 'hex', length: 0.016, thread: 0.0036 });
  egrScrew.group.position.set(-0.682, 0.677, 1.252);
  aimZ(egrScrew.group, [-1, 0, 0]);
  engine.add(egrScrew.group);
  handle(parts, 'timing.egrScrew', egrScrew.group, {
    anchor: [0, 0, egrScrew.top],
    dir: [-0.93, -0.3, -0.2],
    distance: 0.42,
    remove: [-0.055, 0, 0],
    spin: true,
  });

  // strap from the mount flange back to the pipe clamps
  const strap = new Sculpt();
  strap.box(0.004, 0.022, 0.016, mats.zinc, [-0.684, 0.683, 1.252], 0.0015);
  strap.box(0.004, 0.014, 0.048, mats.zinc, [-0.686, 0.694, 1.272], 0.0015);
  strap.box(0.016, 0.004, 0.022, mats.zinc, [-0.692, 0.699, 1.292], 0.0015);
  mountObj.add(strap.group('egrStrap'));
}
