/** Oil / vacuum pump with sprocket and intake, windage tray, oil-bath belt. */
import * as THREE from 'three';
import { createToothedBelt, type BeltPulley, type ToothedBelt } from '../../core/belt';
import { mesh } from '../../core/geometry';
import { ENGINE, faceGroup } from '../../core/layout';
import { BELT, CRANK_Y, CRANK_Z, FLANGE_Y, PUMP_BOLTS, PUMP_BOLT_Y, PUMP_PORT } from './dims';
import {
  bake,
  beam,
  box,
  boltShape,
  circlePath,
  cyl,
  fixedBolt,
  latheY,
  pipe,
  planRect,
  plateX,
  plateY,
  rbox,
  rng,
  torus,
  type Kit,
} from './kit';
import { gearShape } from './underside';

const AXIS_Y = ENGINE.oilPumpY;
const AXIS_Z = ENGINE.oilPumpZ;

export interface Pump {
  object: THREE.Group;
  /** Rotating sprocket; rotation.x turns it. */
  sprocket: THREE.Group;
  anchor: THREE.Vector3;
}

export function buildOilPump(kit: Kit): Pump {
  const body = new THREE.Group();
  const y = AXIS_Y;
  const z = AXIS_Z;

  // main housing: oil pump section in front, vacuum pump drum behind
  // the flanks stay inside the pan walls and leave the heads of the mounting screws free
  body.add(rbox([0.072, 0.058, 0.058], [-0.415, 0.283, 1.298], kit.pumpAlu, 0.016, 3));
  body.add(cyl(0.031, 0.05, [-0.43, y - 0.005, z + 0.009], kit.pumpAlu, 'x', 30));
  body.add(cyl(0.033, 0.006, [-0.453, y - 0.005, z + 0.009], kit.pumpAlu, 'x', 30));
  body.add(cyl(0.024, 0.02, [-0.375, y - 0.008, z + 0.006], kit.pumpAlu, 'x', 28));
  body.add(cyl(0.018, 0.01, [-0.362, y - 0.008, z + 0.006], kit.pumpAlu, 'x', 24));
  body.add(rbox([0.062, 0.05, 0.03], [-0.405, 0.278, 1.325], kit.pumpAlu, 0.012, 3));
  // pressure relief valve plug
  body.add(cyl(0.0105, 0.012, [-0.405, 0.262, 1.342], kit.darkSteel, 'z', 6));
  // cast ribs on the underside
  for (const dz of [-0.016, 0, 0.016]) body.add(rbox([0.066, 0.006, 0.0045], [-0.413, 0.2525, z + dz], kit.pumpAlu, 0.0018));
  // rear cover with screws
  const screw = boltShape(0.0068, 0, 'torx');
  for (const [dx, dz] of [
    [-0.443, -0.01],
    [-0.443, 0.022],
    [-0.39, 0.022],
    [-0.39, -0.008],
  ]) {
    body.add(cyl(0.006, 0.006, [dx, 0.2515, z + dz], kit.pumpAlu, 'y', 12));
    body.add(fixedBolt(screw, kit.zinc, kit.recess, [dx, 0.2485, z + dz], [0, -1, 0]));
  }

  // bolt towers: the three screws run through them into the block
  PUMP_BOLTS.forEach(([bx, bz], i) => {
    const top = FLANGE_Y - 0.0046;
    body.add(cyl(0.0102, top - PUMP_BOLT_Y, [bx, (top + PUMP_BOLT_Y) / 2, bz], kit.pumpAlu, 'y', 18));
    body.add(cyl(0.011, 0.004, [bx, PUMP_BOLT_Y + 0.002, bz], kit.face, 'y', 18));
    if (i === 0) {
      // projecting mounting arm
      body.add(beam([-0.416, 0.309, 1.318], [bx, 0.309, bz - 0.008], 0.022, 0.015, kit.pumpAlu, 0.005));
      body.add(beam([-0.416, 0.292, 1.33], [bx, 0.308, bz - 0.012], 0.006, 0.006, kit.pumpAlu, 0.002));
    } else {
      body.add(beam([bx, 0.311, bz + 0.004], [bx + 0.004, 0.3, z - 0.025], 0.017, 0.016, kit.pumpAlu, 0.005));
    }
  });
  // pressure port with its seat for the sealing ring
  body.add(cyl(0.017, 0.038, [PUMP_PORT[0], FLANGE_Y - 0.023, PUMP_PORT[1]], kit.pumpAlu, 'y', 22));

  // intake pipe with suction bell and strainer in the deepest part of the pan
  body.add(
    pipe(
      [
        [-0.385, 0.272, 1.312],
        [-0.352, 0.268, 1.322],
        [-0.318, 0.252, 1.346],
        [-0.268, 0.2425, 1.36],
        [-0.23, 0.2445, 1.36],
      ],
      0.0135,
      kit.sheet,
      36,
      14,
    ),
  );
  body.add(cyl(0.019, 0.008, [-0.37, 0.271, 1.315], kit.pumpAlu, 'x', 20));
  body.add(fixedBolt(screw, kit.zinc, kit.recess, [-0.364, 0.256, 1.322], [0, -1, 0]));
  const bell = latheY(
    [
      [0.036, 0.2135],
      [0.038, 0.2175],
      [0.033, 0.2205],
      [0.02, 0.231],
      [0.0145, 0.243],
      [0.0145, 0.252],
    ],
    kit.black,
    28,
  );
  bell.material = Object.assign(kit.black.clone(), { side: THREE.DoubleSide, color: new THREE.Color(0x2c3036) });
  bell.position.set(-0.222, 0, 1.36);
  body.add(bell);
  body.add(cyl(0.0145, 0.002, [-0.222, 0.252, 1.36], kit.black, 'y', 20));
  // strainer mesh
  body.add(cyl(0.033, 0.001, [-0.222, 0.2158, 1.36], kit.recess, 'y', 30));
  for (let k = -3; k <= 3; k++) {
    const half = Math.sqrt(Math.max(0, 0.033 ** 2 - (k * 0.0085) ** 2));
    body.add(box([0.001, 0.0008, half * 2], [-0.222 + k * 0.0085, 0.2148, 1.36], kit.steel));
    body.add(box([half * 2, 0.0008, 0.001], [-0.222, 0.2146, 1.36 + k * 0.0085], kit.steel));
  }
  body.add(torus(0.035, 0.0026, [-0.222, 0.215, 1.36], kit.black, 'y', 8, 36));

  // shaft stub toward the sprocket
  body.add(cyl(0.012, 0.012, [-0.4575, y, z], kit.journal, 'x', 20));

  // ---- sprocket ------------------------------------------------------------
  const wheel = new THREE.Group();
  const teeth = Math.round((Math.PI * 2 * BELT.pumpR) / BELT.pitch);
  const outline = gearShape(BELT.pumpR - 0.0009, BELT.pumpR - 0.0038, teeth);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    outline.holes.push(circlePath(0.025 * Math.cos(a), 0.025 * Math.sin(a), 0.0078));
  }
  wheel.add(plateX(outline, -0.4745, 0.0125, 0, 0, kit.sprocket, 0.0006));
  wheel.add(cyl(0.0155, 0.0036, [-0.4756, 0, 0], kit.sprocket, 'x', 30));
  const centre = boltShape(0.015, 0, 'hex');
  wheel.add(fixedBolt(centre, kit.darkSteel, kit.recess, [-0.4772, 0, 0], [-1, 0, 0]));
  wheel.add(box([0.001, 0.006, 0.0025], [-0.4748, 0.034, 0], kit.yellowPaint));
  const sprocket = bake(wheel);
  sprocket.position.set(0, y, z);

  const object = new THREE.Group();
  object.add(bake(body), sprocket);
  return { object, sprocket, anchor: new THREE.Vector3(-0.415, 0.251, 1.29) };
}

/** Windage tray (Schwallblech) that sits in the pan below the crankshaft. */
export function buildBaffle(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const x0 = -0.352;
  const x1 = -0.142;
  const z0 = 1.256;
  const z1 = 1.464;
  const shape = planRect(x0, x1, z0, z1, 0.018, new THREE.Shape()) as THREE.Shape;
  // return slots
  for (const x of [-0.33, -0.296, -0.262, -0.228, -0.194, -0.16]) {
    for (const [a, b] of [
      [1.275, 1.34],
      [1.38, 1.445],
    ]) {
      shape.holes.push(planRect(x - 0.0065, x + 0.0065, a, b, 0.006, new THREE.Path()));
    }
  }
  g.add(plateY(shape, 0.3035, 0.0035, kit.sheet, 0.0008, 3));
  // raised edges and beads
  for (const z of [z0 + 0.002, z1 - 0.002]) g.add(rbox([x1 - x0 - 0.034, 0.014, 0.0028], [(x0 + x1) / 2, 0.3105, z], kit.sheet, 0.001));
  for (const x of [x0 + 0.002, x1 - 0.002]) g.add(rbox([0.0028, 0.014, z1 - z0 - 0.034], [x, 0.3105, 1.36], kit.sheet, 0.001));
  g.add(rbox([x1 - x0 - 0.02, 0.003, 0.012], [(x0 + x1) / 2, 0.3025, 1.36], kit.sheet, 0.0014));
  for (const x of [-0.313, -0.245, -0.177]) {
    for (const z of [1.3075, 1.4125]) g.add(rbox([0.006, 0.0028, 0.062], [x, 0.3025, z], kit.sheet, 0.0013));
  }
  // snap-in tabs reaching up to the crankcase
  for (const [x, z] of [
    [-0.34, 1.258],
    [-0.34, 1.462],
    [-0.152, 1.258],
    [-0.152, 1.462],
  ]) {
    g.add(box([0.012, 0.04, 0.0025], [x, 0.325, z], kit.sheet));
    g.add(cyl(0.007, 0.004, [x, 0.3015, z], kit.black, 'y', 14));
  }
  return bake(g);
}

// ---------------------------------------------------------------------------
// Oil-pump belt
// ---------------------------------------------------------------------------

const PUMP_U = AXIS_Z - CRANK_Z;
const PUMP_V = AXIS_Y - CRANK_Y;

const TIGHT: BeltPulley[] = [
  { x: 0, y: 0, r: BELT.crankR, wrap: 1 },
  { x: PUMP_U, y: PUMP_V, r: BELT.pumpR, wrap: 1 },
];
/** Pump lifted off: the loop just hangs on the crankshaft sprocket. */
const LOOSE: BeltPulley[] = [
  { x: 0, y: 0, r: BELT.crankR, wrap: 1 },
  { x: -0.022, y: -0.2065, r: 0.013, wrap: 1 },
];

export interface BeltSet {
  /** Face-frame group; position = home pose. */
  group: THREE.Group;
  tight: ToothedBelt;
  loose: ToothedBelt;
  setLoose(loose: boolean): void;
  setProgress(p: number): void;
  setTravel(s: number): void;
}

export function buildBeltSet(material: THREE.Material, decorate?: (path: ToothedBelt['path']) => THREE.Object3D): BeltSet {
  const group = faceGroup(ENGINE.oilBeltX);
  const make = (pulleys: BeltPulley[]): ToothedBelt =>
    createToothedBelt({
      pulleys,
      width: BELT.width,
      thickness: 0.0028,
      toothHeight: 0.0028,
      toothPitch: BELT.pitch,
      material,
    });
  const tight = make(TIGHT);
  const loose = make(LOOSE);
  const extraTight = decorate?.(tight.path);
  const extraLoose = decorate?.(loose.path);
  if (extraTight) tight.group.add(extraTight);
  if (extraLoose) loose.group.add(extraLoose);
  loose.group.visible = false;
  group.add(tight.group, loose.group);
  return {
    group,
    tight,
    loose,
    setLoose(value) {
      tight.group.visible = !value;
      loose.group.visible = value;
    },
    setProgress(p) {
      tight.setProgress(p);
      loose.setProgress(p);
    },
    setTravel(s) {
      tight.setTravel(s);
      loose.setTravel(s);
    },
  };
}

/** Instanced decoration placed along a belt path: printed dashes or wear marks. */
export function beltMarks(
  path: ToothedBelt['path'],
  material: THREE.Material,
  kind: 'print' | 'wear',
): THREE.InstancedMesh {
  const random = rng(kind === 'print' ? 4 : 17);
  const count = kind === 'print' ? 40 : 34;
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const instanced = new THREE.InstancedMesh(geometry, material, count);
  const matrix = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < count; i++) {
    const s = kind === 'print' ? (i / count) * path.length : random() * path.length;
    const p = path.at(s);
    q.setFromAxisAngle(zAxis, Math.atan2(p.dy, p.dx));
    // sit on the back of the belt (outward = right of travel)
    const off = 0.003;
    const position = new THREE.Vector3(p.x + p.dy * off, p.y - p.dx * off, 0);
    const scale = new THREE.Vector3();
    if (kind === 'print') scale.set(i % 5 === 0 ? 0.008 : 0.0045, 0.0007, 0.0024);
    else {
      scale.set(0.0008 + random() * 0.0012, 0.0008, 0.003 + random() * 0.0075);
      position.z = (random() - 0.5) * 0.004;
    }
    instanced.setMatrixAt(i, matrix.compose(position, q, scale));
  }
  instanced.frustumCulled = false;
  return instanced;
}

// ---------------------------------------------------------------------------
// Dowel sleeves and pump sealing ring
// ---------------------------------------------------------------------------

export function sleeveMesh(material: THREE.Material): THREE.Mesh {
  const profile: [number, number][] = [
    [0.0064, -0.0075],
    [0.0088, -0.0075],
    [0.0098, -0.0062],
    [0.0098, 0.0062],
    [0.0088, 0.0075],
    [0.0064, 0.0075],
    [0.0064, -0.0075],
  ];
  return mesh(
    new THREE.LatheGeometry(
      profile.map(([r, y]) => new THREE.Vector2(r, y)),
      24,
    ),
    material,
  );
}
