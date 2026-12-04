/**
 * Auxiliary drive: vibration damper with its four screws, poly-V belt, spring tensioner with locking
 * pin, alternator and air conditioning compressor. Face coordinates.
 */
import * as THREE from 'three';
import { createBeltPath, type BeltPath, type BeltPulley } from '../../core/belt';
import type { Materials } from '../../core/materials';
import type { PartHandle } from '../../core/types';
import {
  AUX_AC,
  AUX_ALT,
  AUX_BACK,
  AUX_DAMPER,
  AUX_PIVOT,
  AUX_RIB,
  AUX_SWING,
  AUX_TENS,
  onCircle,
  W_AUX,
  W_BLOCK,
} from './dims';
import { screw } from './fasteners';
import type { Mats } from './mats';
import {
  boxG,
  canvasTexture,
  capsule,
  circle,
  extrudeG,
  handle,
  latheZ,
  rad,
  ringShape,
  rng,
  Sculpt,
  type V3,
} from './util';

export interface AuxDrive {
  setCrank(degrees: number): void;
}

const HW = 0.0107;

/** Outline of a six rib pulley; `r` is the pitch radius of the belt, `bore` the inner radius. */
function ribbedProfile(r: number, bore: number, lip = 0.0006): [number, number][] {
  const peak = r - 0.00135;
  const root = r - AUX_RIB - 0.0002;
  const w0 = W_AUX - HW;
  const points: [number, number][] = [
    [bore, w0 - 0.0035],
    [peak + lip, w0 - 0.0035],
    [peak + lip, w0 - 0.0006],
    [peak, w0],
  ];
  for (let k = 0; k < 6; k++) {
    const c = w0 + 0.00178 + k * 0.00356;
    points.push([root, c - 0.00058], [root, c + 0.00058], [peak, c + 0.00178]);
  }
  points.push([peak + lip, w0 + 0.022], [peak + lip, w0 + 0.025], [bore, w0 + 0.025], [bore, w0 - 0.0035]);
  return points;
}

const SAMPLES = 180;

/** Cross section swept along the path: flat back, six V ribs toward the pulleys. */
function ribbedBelt(path: BeltPath): THREE.BufferGeometry {
  const section: [number, number][] = [
    [HW, AUX_BACK],
    [-HW, AUX_BACK],
    [-HW, -0.0012],
  ];
  for (let k = 0; k < 6; k++) {
    const c = -HW + 0.00178 + k * 0.00356;
    section.push([c - 0.00055, -AUX_RIB], [c + 0.00055, -AUX_RIB], [c + 0.00178, -0.0012]);
  }
  section.push([HW, AUX_BACK]);
  const positions: number[] = [];
  const normals: number[] = [];
  const index: number[] = [];
  for (let k = 0; k + 1 < section.length; k++) {
    const [z0, n0] = section[k];
    const [z1, n1] = section[k + 1];
    const len = Math.hypot(z1 - z0, n1 - n0);
    const Nz = (n1 - n0) / len;
    const Nn = -(z1 - z0) / len;
    const base = positions.length / 3;
    for (let i = 0; i <= SAMPLES; i++) {
      const p = path.at((i / SAMPLES) * path.length * (i === SAMPLES ? 0.999999 : 1));
      const ox = p.dy;
      const oy = -p.dx;
      for (const [z, n] of [
        [z0, n0],
        [z1, n1],
      ]) {
        positions.push(p.x + ox * n, p.y + oy * n, W_AUX + z);
        normals.push(ox * Nn, oy * Nn, Nz);
      }
    }
    for (let i = 0; i < SAMPLES; i++) {
      const a = base + i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setIndex(index);
  return g;
}

function backStrip(path: BeltPath, repeat: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const p = path.at((i / SAMPLES) * path.length * (i === SAMPLES ? 0.999999 : 1));
    const ox = p.dy;
    const oy = -p.dx;
    const off = AUX_BACK + 0.0002;
    for (const [z, v] of [
      [HW * 0.82, 1],
      [-HW * 0.82, 0],
    ]) {
      positions.push(p.x + ox * off, p.y + oy * off, W_AUX + z);
      normals.push(ox, oy, 0);
      uvs.push((i / SAMPLES) * repeat, v);
    }
  }
  for (let i = 0; i < SAMPLES; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  return g;
}

function auxPrint(fresh: boolean): THREE.CanvasTexture {
  const random = rng(fresh ? 3 : 11);
  const t = canvasTexture(1024, 48, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.textBaseline = 'middle';
    ctx.font = '700 26px Arial, Helvetica, sans-serif';
    if (fresh) {
      ctx.fillStyle = 'rgba(240,242,246,0.95)';
      ctx.fillText('6 PK · EPDM · KEILRIPPENRIEMEN', 30, h / 2);
      ctx.fillStyle = 'rgba(80,190,255,0.95)';
      ctx.fillRect(600, 8, 130, 10);
      ctx.fillRect(600, 30, 130, 10);
    } else {
      ctx.fillStyle = 'rgba(190,180,165,0.2)';
      ctx.fillText('6 PK', 80, h / 2);
      for (let i = 0; i < 380; i++) {
        ctx.fillStyle = `rgba(150,138,115,${0.04 + random() * 0.18})`;
        ctx.fillRect(random() * w, random() * h, 3 + random() * 26, 1 + random() * 1.4);
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      for (let i = 0; i < 40; i++) {
        const x = random() * w;
        const y = random() * h * 0.5;
        ctx.lineWidth = 1 + random() * 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (random() - 0.5) * 8, y + 12 + random() * 24);
        ctx.stroke();
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function buildAux(
  mats: Mats,
  shared: Materials,
  face: THREE.Group,
  crankRot: THREE.Group,
  parts: PartHandle[],
): AuxDrive {
  const pol = (radius: number, degrees: number): [number, number] => onCircle(0, 0, radius, degrees);

  // -------------------------------------------------------------------------
  // Vibration damper
  // -------------------------------------------------------------------------
  const damperObj = new THREE.Group();
  {
    const hub = new Sculpt();
    hub.add(
      latheZ(
        [
          [0.0139, 0.0178],
          [0.0295, 0.0178],
          [0.0312, 0.0198],
          [0.0312, 0.044],
          [0.0505, 0.05],
          [0.0505, 0.0805],
          [0.0488, 0.0835],
          [0.0462, 0.0825],
          [0.044, 0.0635],
          [0.0345, 0.055],
          [0.0139, 0.055],
          [0.0139, 0.0178],
        ],
        56,
      ),
      mats.paintBlack,
    );
    // lightening slots between the screws
    for (const a of [0, 90, 180, 270]) {
      hub.add(extrudeG(capsule(0.0362, -0.006, 0.0036, 0.0362, 0.006, 0.0036), 0.0556, 0.0595, 0.0004), mats.screwRecess, { rot: [0, 0, rad(a)] });
    }
    damperObj.add(hub.group('damperHub'));
    const rubber = new Sculpt();
    rubber.add(latheZ([[0.0505, 0.06], [0.0538, 0.0765], [0.0572, 0.06]], 56), mats.rubber);
    damperObj.add(rubber.group());
    const rim = new Sculpt();
    const outer = ribbedProfile(AUX_DAMPER.r, 0.057);
    rim.add(latheZ(outer, 72, 30), mats.darkSteel);
    // front face of the pulley ring with its balancing holes
    const w1 = W_AUX - HW + 0.025;
    rim.add(extrudeG(ringShape(0.0698, 0.0575), w1 - 0.001, w1 + 0.0012, 0.0006, 40), mats.paintBlack);
    for (const a of [20, 80, 200, 250, 325]) {
      const [u, v] = pol(0.0638, a);
      rim.cyl(0.0042, 0.0004, mats.screwRecess, [u, v, w1 + 0.0013], 'z', 14);
    }
    rim.box(0.003, 0.0105, 0.0008, mats.markYellow, [0, 0.0638, w1 + 0.0014]);
    damperObj.add(rim.group('damperRim'));
  }
  crankRot.add(damperObj);
  handle(parts, 'timing.damper', damperObj, {
    anchor: [0.0, 0.0635, W_AUX + 0.016],
    dir: [-0.97, 0.12, 0.2],
    distance: 0.55,
    remove: [0, 0, 0.13],
  });

  [45, 135, 225, 315].forEach((angle, i) => {
    const bolt = screw(mats, { head: 0.0068, height: 0.0064, flange: 0.0082, drive: 'twelve', length: 0.045, thread: 0.0038, singleUse: true });
    const [u, v] = pol(0.022, angle);
    bolt.group.position.set(u, v, 0.055);
    crankRot.add(bolt.group);
    handle(parts, `timing.damperBolt${i + 1}`, bolt.group, {
      anchor: [0, 0, bolt.top],
      dir: [-0.99, 0.07, 0.1],
      distance: 0.36,
      remove: [0, 0, 0.1],
      spin: true,
      wear: bolt.wear,
    });
  });

  // -------------------------------------------------------------------------
  // Alternator
  // -------------------------------------------------------------------------
  const rotors: { object: THREE.Group; ratio: number }[] = [];
  const rotorAt = (w: BeltPulley): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(w.x, w.y, 0);
    face.add(g);
    rotors.push({ object: g, ratio: (w.wrap * AUX_DAMPER.r) / w.r });
    return g;
  };
  const fixed = new Sculpt();
  {
    const { x, y } = AUX_ALT;
    // end shields and stator pack
    fixed.add(latheZ([[0.012, 0.046], [0.038, 0.046], [0.058, 0.036], [0.061, 0.022], [0.061, 0.012], [0.012, 0.012]], 40), mats.cast, { at: [x, y, 0] });
    fixed.cyl(0.0585, 0.042, mats.sinterDark, [x, y, -0.009], 'z', 40);
    for (let i = 0; i < 7; i++) fixed.torus(0.0587, 0.0011, mats.darkSteel, [x, y, -0.028 + i * 0.0065], 'z', 48);
    fixed.add(latheZ([[0.012, -0.075], [0.044, -0.075], [0.058, -0.062], [0.061, -0.03], [0.012, -0.03]], 40), mats.cast, { at: [x, y, 0] });
    // ventilation slots following the slope of the end shield
    const slope = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan(0.5));
    for (let i = 0; i < 12; i++) {
      const a = i * 30 + 8;
      const [u, v] = onCircle(x, y, 0.047, a);
      const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rad(a)).multiply(slope);
      fixed.add(boxG(0.018, 0.0058, 0.0016), mats.screwRecess, { at: [u, v, 0.0417], quat: turn });
    }
    for (const a of [45, 165, 285]) {
      const [u, v] = onCircle(x, y, 0.056, a);
      fixed.cyl(0.0042, 0.008, mats.zinc, [u, v, 0.03], 'z', 6);
    }
    // mounting ears toward the block
    for (const dv of [-0.052, 0.052]) {
      fixed.box(0.045, 0.02, 0.036, mats.cast, [x - 0.052, y + dv, -0.035], 0.007);
      fixed.cyl(0.0085, 0.02, mats.zinc, [x - 0.04, y + dv, -0.012], 'z', 6);
    }
    const rotor = rotorAt(AUX_ALT);
    const s = new Sculpt();
    s.add(latheZ(ribbedProfile(AUX_ALT.r, 0.008), 40, 30), mats.steel);
    s.cyl(0.011, 0.012, mats.darkSteel, [0, 0, W_AUX + 0.0185], 'z', 6);
    s.cyl(0.006, 0.014, mats.zinc, [0, 0, W_AUX + 0.021], 'z', 12);
    s.cyl(0.0075, 0.022, mats.steel, [0, 0, W_AUX - 0.024], 'z', 16);
    s.box(0.0035, 0.012, 0.0006, mats.markWhite, [0, 0.019, W_AUX + 0.0146]);
    rotor.add(s.group('alternatorPulley'));
  }

  // -------------------------------------------------------------------------
  // Air conditioning compressor
  // -------------------------------------------------------------------------
  {
    const { x, y } = AUX_AC;
    fixed.add(latheZ([[0.02, 0.046], [0.032, 0.044], [0.046, 0.032], [0.052, 0.02], [0.052, -0.07], [0.047, -0.086], [0.047, -0.115], [0.02, -0.12]], 40), mats.cast, {
      at: [x, y, 0],
    });
    for (let i = 0; i < 6; i++) {
      const a = i * 60 + 20;
      const [u, v] = onCircle(x, y, 0.05, a);
      fixed.rod([u, v, -0.082], [u, v, 0.012], 0.0075, mats.cast, 10);
      fixed.cyl(0.0048, 0.007, mats.zinc, [u, v, 0.015], 'z', 6);
    }
    // ports and refrigerant lines
    fixed.box(0.04, 0.02, 0.032, mats.cast, [x + 0.014, y + 0.052, -0.07], 0.006);
    fixed.tube(
      [
        [x + 0.014, y + 0.06, -0.07],
        [x + 0.03, y + 0.092, -0.075],
        [x + 0.045, y + 0.11, -0.12],
        [x + 0.07, y + 0.12, -0.2],
        // forward to the condenser
        [x + 0.16, y + 0.1, -0.245],
        [x + 0.32, y + 0.075, -0.25],
      ],
      0.0095,
      mats.machined,
      40,
      10,
    );
    fixed.tube(
      [
        [x - 0.002, y + 0.06, -0.082],
        [x + 0.01, y + 0.082, -0.1],
        [x + 0.02, y + 0.088, -0.15],
        [x + 0.05, y + 0.06, -0.26],
        [x + 0.16, y + 0.025, -0.29],
        [x + 0.32, y + 0.015, -0.29],
      ],
      0.012,
      mats.hose,
      40,
      10,
    );
    for (const dv of [-0.04, 0.045]) fixed.box(0.05, 0.022, 0.03, mats.cast, [x - 0.055, y + dv, -0.06], 0.007);
    const rotor = rotorAt(AUX_AC);
    const s = new Sculpt();
    s.add(latheZ(ribbedProfile(AUX_AC.r, 0.04), 56, 30), mats.darkSteel);
    s.add(latheZ([[0.012, W_AUX - 0.016], [0.0405, W_AUX - 0.014], [0.0405, W_AUX - 0.009], [0.012, W_AUX - 0.009]], 40), mats.paintBlack);
    // decoupling plate in front of the pulley
    s.add(extrudeG(ringShape(0.036, 0.014), W_AUX - 0.002, W_AUX + 0.002, 0.0008, 28), mats.sinterDark);
    for (const a of [90, 210, 330]) {
      const [u, v] = pol(0.028, a);
      s.cyl(0.0062, 0.0062, mats.rubber, [u, v, W_AUX + 0.002], 'z', 14);
      s.cyl(0.0032, 0.008, mats.zinc, [u, v, W_AUX + 0.002], 'z', 6);
    }
    s.cyl(0.011, 0.014, mats.steel, [0, 0, W_AUX - 0.001], 'z', 12);
    rotor.add(s.group('acPulley'));
  }

  // -------------------------------------------------------------------------
  // Tensioner: housing (fixed), swinging arm with roller, locking pin
  // -------------------------------------------------------------------------
  const arm = { x: AUX_TENS.x - AUX_PIVOT.x, y: AUX_TENS.y - AUX_PIVOT.y };
  const LUG: [number, number] = [0.0145, 0.0262];
  const swung = (x: number, y: number): [number, number] => [
    x * Math.cos(AUX_SWING) - y * Math.sin(AUX_SWING),
    x * Math.sin(AUX_SWING) + y * Math.cos(AUX_SWING),
  ];
  const ear = swung(...LUG);
  const EAR: [number, number] = [AUX_PIVOT.x + ear[0], AUX_PIVOT.y + ear[1]];
  {
    const { x, y } = AUX_PIVOT;
    fixed.add(latheZ([[0.006, 0.012], [0.02, 0.014], [0.0225, 0.02], [0.0225, 0.0425], [0.017, 0.0445], [0.006, 0.0445]], 32), mats.cast, { at: [x, y, 0] });
    fixed.box(0.04, 0.03, 0.03, mats.cast, [x + 0.006, y - 0.004, -0.002], 0.008);
    fixed.rod([x + 0.008, y - 0.006, W_BLOCK], [x + 0.008, y - 0.006, 0.004], 0.014, mats.cast, 14);
    // ear with the bore for the locking pin
    const shape = capsule(x, y, 0.012, EAR[0], EAR[1], 0.0085);
    shape.holes.push(circle(0.0032, EAR[0], EAR[1], true));
    fixed.add(extrudeG(shape, 0.036, 0.043, 0.0008), mats.cast);
    fixed.cyl(0.0031, 0.0004, mats.screwRecess, [EAR[0], EAR[1], 0.036], 'z', 12);
  }
  face.add(fixed.group('aux.static'));

  const tensObj = new THREE.Group();
  tensObj.position.set(AUX_PIVOT.x, AUX_PIVOT.y, 0);
  const tensRoller = new THREE.Group();
  tensRoller.position.set(arm.x, arm.y, 0);
  {
    const s = new Sculpt();
    s.add(extrudeG(capsule(0, 0, 0.0168, arm.x, arm.y, 0.012), 0.046, 0.0558, 0.0016), mats.cast);
    const lug = capsule(0, 0, 0.01, LUG[0], LUG[1], 0.0082);
    lug.holes.push(circle(0.0032, LUG[0], LUG[1], true));
    s.add(extrudeG(lug, 0.045, 0.0515, 0.0008), mats.cast);
    s.add(latheZ([[0.006, 0.0555], [0.014, 0.0555], [0.0125, 0.0585], [0.006, 0.0585]], 24), mats.zinc);
    s.cyl(0.0075, 0.004, mats.steel, [0, 0, 0.06], 'z', 6);
    tensObj.add(s.group('tensionerArm'));
    const roller = new Sculpt();
    const r = AUX_TENS.r - AUX_BACK - 0.0004;
    roller.add(
      latheZ(
        [
          [0.009, W_AUX - 0.0125],
          [r - 0.0015, W_AUX - 0.0125],
          [r, W_AUX - 0.011],
          [r, W_AUX + 0.011],
          [r - 0.0015, W_AUX + 0.0125],
          [r - 0.006, W_AUX + 0.0125],
          [r - 0.0068, W_AUX + 0.0085],
          [0.009, W_AUX + 0.0085],
          [0.009, W_AUX - 0.0125],
        ],
        44,
      ),
      mats.plastic,
    );
    roller.add(extrudeG(ringShape(0.0168, 0.0105), W_AUX + 0.0084, W_AUX + 0.0098, 0.0004, 24), mats.sinterDark);
    for (let i = 0; i < 6; i++) roller.add(boxG(0.006, 0.0018, 0.0012), mats.coverRib, { at: [...pol(0.0205, i * 60), W_AUX + 0.009], rot: [0, 0, rad(i * 60)] });
    tensRoller.add(roller.group('auxRoller'));
    const hex = new Sculpt();
    // 16 mm hex for the ring spanner
    hex.add(latheZ([[0.0001, W_AUX + 0.008], [0.0112, W_AUX + 0.008], [0.0112, W_AUX + 0.011], [0.0001, W_AUX + 0.011]], 28), mats.zinc);
    hex.add(latheZ([[0.0001, W_AUX + 0.011], [0.0092, W_AUX + 0.011], [0.0092, W_AUX + 0.0188], [0.0078, W_AUX + 0.0204], [0.0001, W_AUX + 0.0204]], 6), mats.screw);
    const hexGroup = hex.group('auxHex');
    hexGroup.position.set(arm.x, arm.y, 0);
    tensObj.add(tensRoller, hexGroup);
    rotors.push({ object: tensRoller, ratio: (AUX_TENS.wrap * AUX_DAMPER.r) / AUX_TENS.r });
  }
  face.add(tensObj);

  // -------------------------------------------------------------------------
  // Belt: one shape tensioned, one relaxed
  // -------------------------------------------------------------------------
  const wheels: BeltPulley[] = [AUX_DAMPER, AUX_AC, AUX_ALT, AUX_TENS];
  const relaxedAt = swung(arm.x, arm.y);
  const relaxedWheels: BeltPulley[] = [
    AUX_DAMPER,
    AUX_AC,
    AUX_ALT,
    { ...AUX_TENS, x: AUX_PIVOT.x + relaxedAt[0], y: AUX_PIVOT.y + relaxedAt[1] },
  ];
  const tight = createBeltPath(wheels);
  const slack = createBeltPath(relaxedWheels);
  const REPEAT = 4;

  const oldRubber = shared.wornBelt.clone();
  oldRubber.color.set(0x302c27);
  oldRubber.roughness = 0.93;
  oldRubber.side = THREE.DoubleSide;
  const newRubber = shared.newBelt.clone();
  newRubber.color.set(0x111215);
  newRubber.roughness = 0.52;
  newRubber.side = THREE.DoubleSide;
  const printOld = new THREE.MeshStandardMaterial({ map: auxPrint(false), transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide });
  const printNew = new THREE.MeshStandardMaterial({ map: auxPrint(true), transparent: true, depthWrite: false, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide });

  const beltObj = new THREE.Group();
  const looks = [tight, slack].map((path) => {
    const group = new THREE.Group();
    const body = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(ribbedBelt(path), oldRubber);
    body.castShadow = true;
    body.receiveShadow = true;
    const strip = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(backStrip(path, REPEAT), printOld);
    strip.renderOrder = 1;
    group.add(body, strip);
    beltObj.add(group);
    return { group, body, strip };
  });
  looks[1].group.visible = false;
  face.add(beltObj);

  // anchor: middle of the span between tensioner and damper
  let anchor: V3 = [0.03, 0.08, W_AUX + 0.006];
  let best = Infinity;
  for (let s = 0; s < tight.length; s += 0.003) {
    const p = tight.at(s);
    const d = Math.hypot(p.x - 0.03, p.y - 0.085);
    if (d < best) {
      best = d;
      anchor = [p.x, p.y, W_AUX + 0.006];
    }
  }
  handle(parts, 'timing.auxBelt', beltObj, {
    anchor,
    dir: [-0.97, 0.16, 0.18],
    distance: 0.7,
    path: [
      [0, 0, 0.04],
      [0, -0.06, 0.055],
      [0, -0.2, 0.06],
    ],
  }).setCondition = (condition) => {
    for (const look of looks) {
      look.body.material = condition === 'new' ? newRubber : oldRubber;
      look.strip.material = condition === 'new' ? printNew : printOld;
    }
  };

  handle(parts, 'timing.auxTensioner', tensObj, {
    anchor: [arm.x, arm.y, W_AUX + 0.021],
    dir: [-0.97, 0.16, 0.18],
    distance: 0.5,
    keepVisible: true,
    pose: (t) => {
      tensObj.rotation.z = AUX_SWING * t;
      looks[0].group.visible = t < 0.5;
      looks[1].group.visible = t >= 0.5;
    },
  });

  // locking pin T10060 A
  const pin = new THREE.Group();
  pin.position.set(EAR[0], EAR[1], 0.0515);
  {
    const s = new Sculpt();
    s.cyl(0.00285, 0.034, mats.toolSteel, [0, 0, -0.002], 'z', 14);
    s.cyl(0.0052, 0.006, mats.toolSteel, [0, 0, 0.017], 'z', 14);
    s.torus(0.0098, 0.0027, mats.toolRed, [0.0, 0.0, 0.0285], 'y', 28);
    s.cyl(0.0038, 0.006, mats.toolRed, [0, 0, 0.0205], 'z', 14);
    pin.add(s.group('auxLockPin'));
  }
  face.add(pin);
  handle(parts, 'timing.auxLockPin', pin, {
    anchor: [0, 0, 0.03],
    dir: [-0.94, 0.2, 0.28],
    distance: 0.42,
    remove: [0, 0, 0.07],
  });

  return {
    setCrank(degrees) {
      const t = rad(degrees);
      for (const r of rotors) r.object.rotation.z = -t * r.ratio;
      const travel = (-t * AUX_DAMPER.r) / (tight.length / REPEAT);
      printOld.map!.offset.x = -travel;
      printNew.map!.offset.x = -travel;
    },
  };
}
