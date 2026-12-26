/**
 * Right engine mount with its bracket on the block, the support bridge 10-222 A and the nearby
 * EGR cooler pipe.
 */
import * as THREE from 'three';
import type { PartHandle } from '../../core/types';
import { topY } from '../car/shape';
import { BRACKET_BOLTS, W_BLOCK } from './dims';
import { nut, screw } from './fasteners';
import type { Mats } from './mats';
import { aimZ, extrudeG, handle, label, polyShape, roundPoly, Sculpt, span, torusG, type V3, v3 } from './util';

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
        [-0.04, 0.295],
        [-0.025, 0.268],
        [0.005, 0.213],
        [0.025, 0.213],
        [0.089, 0.262],
        [0.093, 0.283],
        [0.069, 0.336],
        [-0.006, 0.336],
      ],
      0.012,
    );
    s.add(extrudeG(plate, 0.0445, 0.058, 0.0022, 8), mats.cast);
    // Stiffening webs on the loaded edges of the casting.
    for (const [x0, y0, x1, y1] of [
      [-0.014, 0.284, 0.015, 0.227], [0.015, 0.227, 0.078, 0.271],
      [0.016, 0.249, 0.068, 0.286], [0.059, 0.316, 0.076, 0.278],
      [-0.009, 0.292, 0.008, 0.316],
    ]) {
      const a = Math.atan2(y1 - y0, x1 - x0);
      s.box(Math.hypot(x1-x0, y1-y0), 0.0052, 0.0058, mats.cast,
        [(x0+x1)/2, (y0+y1)/2, 0.059], 0.0016, [0, 0, a]);
    }
    for (const [u, v] of BRACKET_BOLTS) {
      s.cyl(0.0108, 0.1445, mats.cast, [u, v, -0.011], 'z', 20);
      s.cyl(0.0126, 0.004, mats.machined, [u, v, 0.0615], 'z', 20);
      s.cyl(0.0045, 0.0006, mats.screwRecess, [u, v, 0.0636], 'z', 12);
    }
    // pad that carries the engine mount, with ribs down to the plate
    s.box(0.076, 0.018, 0.052, mats.cast, [0.032, 0.327, 0.07], 0.004);
    for (const u of [0.002, 0.032, 0.058]) {
      s.add(
        extrudeG(
          polyShape([
            [0.052, 0.299],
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
    const number = label(['AlSi'], 0.022, 0.007, { color: '#33363b' });
    number.position.set(0.025, 0.287, 0.0584);
    bracketObj.add(number);
  }
  face.add(bracketObj);
  handle(parts, 'timing.mountBracket', bracketObj, {
    anchor: [0.024, 0.318, 0.063],
    dir: [-0.68, 0.72, 0.1],
    distance: 0.62,
    path: [
      [0, 0, 0.098],
      [0.012, 0.14, 0.098],
      [0.02, 0.27, 0.098],
      [0.024, 0.37, 0.075],
    ],
  });

  BRACKET_BOLTS.forEach(([u, v], i) => {
    const bolt = screw(mats, { head: 0.0094, height: 0.0082, flange: 0.0118, drive: 'hex', length: 0.055, thread: 0.0048, singleUse: true });
    bolt.group.position.set(u, v, 0.0636);
    // Bolt 2 cannot clear the inner body rail. It backs out only enough to
    // release the casting and travels with the bracket during extraction.
    const captive = i === 1;
    (captive ? bracketObj : face).add(bolt.group);
    handle(parts, `timing.bracketBolt${i + 1}`, bolt.group, {
      anchor: [0, 0, bolt.top],
      dir: [-0.75, 0.66, i === 0 ? -0.06 : 0.08],
      distance: 0.5,
      remove: [0, 0, captive ? 0.019 : 0.071],
      keepVisible: captive,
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
    const sticker = label(['G7 · R'], 0.05, 0.012, { color: '#26282c', background: '#e9e6da' });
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
      [0, 0.052, 0],
      [0.025, 0.161, 0.004],
      [0.033, 0.345, 0.039],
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
  const hook = new THREE.Group();
  bridge.add(hook);
  const BAR_Y = 1.122;
  const BAR_Z = 1.19;
  const HOOK_X = -0.335;
  {
    const s = new Sculpt();
    s.box(1.72, 0.046, 0.046, mats.toolBlack, [0, BAR_Y, BAR_Z], 0.006);
    for (const side of [-1, 1]) {
      const x = side * 0.82;
      s.box(0.07, 0.062, 0.062, mats.bridgePaint, [x, BAR_Y, BAR_Z], 0.008);
      // Swivelling feet follow the curved wing and the protective mat.
      const surface = topY(x, BAR_Z) + (side < 0 ? 0.006 : 0);
      const dx = (topY(x + 0.01, BAR_Z) - topY(x - 0.01, BAR_Z)) / 0.02;
      const dz = (topY(x, BAR_Z + 0.01) - topY(x, BAR_Z - 0.01)) / 0.02;
      const tilt: V3 = [-Math.atan(dz), 0, Math.atan(dx)];
      const padTop = surface + 0.027;
      s.cyl(0.015, BAR_Y - padTop, mats.toolSteel, [x, (BAR_Y + padTop) / 2, BAR_Z], 'y', 16);
      s.cyl(0.021, 0.035, mats.toolBlack, [x, 1.082, BAR_Z], 'y', 6);
      s.add(new THREE.SphereGeometry(0.018, 16, 10), mats.toolBlack, { at: [x, padTop, BAR_Z] });
      s.box(0.056, 0.015, 0.14, mats.bridgePaint, [x, surface + 0.0195, BAR_Z], 0.005, tilt);
      s.box(0.052, 0.012, 0.136, mats.rubber, [x, surface + 0.006, BAR_Z], 0.004, tilt);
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
    bridge.add(s.group('supportBridge'));
    // The articulated shackle first passes behind the lifting eye. Only the
    // horizontal section of the hook passes through its bore.
    const tip = new Sculpt();
    tip.cyl(0.014, 0.025, mats.toolBlack, [HOOK_X, 0.953, BAR_Z], 'y', 16);
    tip.tube(
      [
        [HOOK_X, 0.945, BAR_Z],
        [HOOK_X, 0.914, BAR_Z - 0.012],
        [HOOK_X, 0.891, BAR_Z - 0.015],
        [HOOK_X, 0.884, BAR_Z - 0.009],
        [HOOK_X, 0.884, BAR_Z + 0.009],
        [HOOK_X, 0.889, BAR_Z + 0.013],
      ],
      0.0053,
      mats.toolYellow,
      30,
      10,
    );
    const shackle = tip.group('bridgeHook');
    shackle.position.set(0, -0.942, -BAR_Z);
    hook.add(shackle);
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
    pose: (t) => {
      // Unload the hook, clear the bore and then carry the beam out under
      // the open bonnet. The installation follows this path in reverse.
      const release = span(t, 0.06, 0.25);
      const lift = span(t, 0.25, 0.52);
      const carry = span(t, 0.52, 1);
      hook.position.set(0, 0.942 - 0.004 * span(t, 0, 0.08) * (1 - lift), BAR_Z);
      hook.rotation.x = 0.43 * release * (1 - span(t, 0.4, 0.52));
      bridge.position.set(0, 0.068 * lift + 0.15 * carry, 0.016 * span(t, 0.4, 0.52) + 0.34 * carry);
    },
  }).duration = 1.35;

  // -------------------------------------------------------------------------
  // EGR cooler pipe on a separate stationary support behind the mount.
  // -------------------------------------------------------------------------
  const egr = new Sculpt();
  egr.tube(
    [
      [-0.425, 0.66, 1.12],
      [-0.532, 0.641, 1.133],
      [-0.611, 0.644, 1.151],
      [-0.636, 0.662, 1.188],
      [-0.663, 0.662, 1.232],
      [-0.666, 0.65, 1.272],
      [-0.65, 0.595, 1.22],
      [-0.61, 0.54, 1.211],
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

  // A fixed stay carries the pipe clamp behind the end of the cylinder head.
  const strap = new Sculpt();
  strap.box(0.004, 0.022, 0.016, mats.zinc, [-0.684, 0.683, 1.252], 0.0015);
  strap.box(0.004, 0.014, 0.048, mats.zinc, [-0.686, 0.694, 1.232], 0.0015);
  strap.box(0.016, 0.004, 0.022, mats.zinc, [-0.692, 0.699, 1.212], 0.0015);
  strap.rod([-0.692, 0.699, 1.212], [-0.639, 0.685, 1.135], 0.0045, mats.darkSteel, 10);
  strap.rod([-0.639, 0.685, 1.135], [-0.462, 0.685, 1.135], 0.0045, mats.darkSteel, 10);
  engine.add(strap.group('egrStrap'));
}
