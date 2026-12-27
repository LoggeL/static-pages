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
  alongPath,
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
  setMark(value: number): void;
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
    const seating = ringShape(0.0312, 0.0162);
    seating.holes.push(circle(0.00345, 0, 0.0225, true));
    for (const a of [45, 135, 225, 315]) seating.holes.push(circle(0.0043, ...pol(0.0245, a), true));
    hub.add(extrudeG(seating, 0.0181, 0.055, 0.00055, 20), mats.sinterDark);
    hub.add(
      latheZ(
        [
          [0.0311, 0.044],
          [0.0505, 0.05],
          [0.0505, 0.0805],
          [0.0488, 0.0835],
          [0.0462, 0.0825],
          [0.044, 0.0635],
          [0.0345, 0.055],
          [0.0311, 0.055],
          [0.0311, 0.044],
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
    // Come off the register, then pass between the compressor and knuckle.
    path: [[0, 0, 0.027], [0.044, -0.039, 0.028], [0.068, -0.089, 0.029],
      [0.085, -0.134, 0.032], [0.148, -0.196, 0.069]],
  });

  [45, 135, 225, 315].forEach((angle, i) => {
    const bolt = screw(mats, { head: 0.0068, height: 0.0064, flange: 0.0082, drive: 'twelve', length: 0.045, thread: 0.0038, singleUse: true });
    const [u, v] = pol(0.0245, angle);
    bolt.group.position.set(u, v, 0.055);
    crankRot.add(bolt.group);
    handle(parts, `timing.damperBolt${i + 1}`, bolt.group, {
      anchor: [0, 0, bolt.top],
      dir: [-0.99, 0.07, 0.1],
      distance: 0.415,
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
    // Open cast end shield. Copper windings sit below the radial webs.
    const center: V3 = [x, y, 0];
    fixed.lathe([[0.012, 0.046], [0.0335, 0.046], [0.036, 0.044], [0.037, 0.027], [0.012, 0.012]], mats.cast, center);
    fixed.lathe([[0.055, 0.018], [0.055, 0.036], [0.058, 0.036], [0.061, 0.027], [0.061, 0.012]], mats.cast, center);
    fixed.cyl(0.0585, 0.052, mats.darkSteel, [x, y, -0.004], 'z', 40);
    for (const r of [0.041, 0.0455, 0.05]) fixed.torus(r, 0.002, mats.copper, [x, y, 0.024], 'z', 48);
    for (let i = 0; i < 7; i++) fixed.torus(0.0587, 0.0011, mats.darkSteel, [x, y, -0.028 + i * 0.0065], 'z', 48);
    fixed.lathe([[0.012, -0.075], [0.044, -0.075], [0.058, -0.062], [0.061, -0.03], [0.012, -0.03]], mats.cast, center);
    const slope = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.41);
    for (let i = 0; i < 18; i++) {
      const a = i * 20 + 5;
      const [u, v] = onCircle(x, y, 0.046, a);
      const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rad(a)).multiply(slope);
      fixed.add(boxG(0.027, i % 6 === 0 ? 0.011 : 0.0058, 0.014, 0.0016), mats.cast, { at: [u, v, 0.033], quat: turn });
      if (i % 6 === 0) {
        const [bx, by] = onCircle(x, y, 0.052, a);
        fixed.cyl(0.0064, 0.012, mats.cast, [bx, by, 0.033], 'z', 14);
        fixed.cyl(0.0042, 0.005, mats.zinc, [bx, by, 0.041], 'z', 6);
      }
    }
    // mounting ears toward the block
    for (const dv of [-0.052, 0.052]) {
      fixed.box(0.045, 0.02, 0.036, mats.cast, [x - 0.052, y + dv, -0.035], 0.007);
      fixed.cyl(0.0085, 0.02, mats.zinc, [x - 0.04, y + dv, -0.012], 'z', 6);
    }
    const rotor = rotorAt(AUX_ALT);
    const s = new Sculpt();
    s.add(latheZ(ribbedProfile(AUX_ALT.r, 0.008), 48, 30), mats.darkSteel);
    s.torus(0.023, 0.0011, mats.sinterDark, [0, 0, W_AUX + 0.014], 'z', 40);
    s.lathe([[0, 0.084], [0.021, 0.084], [0.021, 0.088], [0.019, 0.09], [0.015, 0.091], [0, 0.091]], mats.paintBlack);
    s.torus(0.016, 0.0006, mats.plastic, [0, 0, W_AUX + 0.0208], 'z', 36);
    s.cyl(0.0075, 0.022, mats.steel, [0, 0, W_AUX - 0.024], 'z', 16);
    s.box(0.0022, 0.0052, 0.0006, mats.paintGrey, [0, 0.012, W_AUX + 0.021]);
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
  const LUG: [number, number] = [-0.008, 0.028];
  const swung = (x: number, y: number): [number, number] => [
    x * Math.cos(AUX_SWING) - y * Math.sin(AUX_SWING),
    x * Math.sin(AUX_SWING) + y * Math.cos(AUX_SWING),
  ];
  const ear = swung(...LUG);
  const EAR: [number, number] = [AUX_PIVOT.x + ear[0], AUX_PIVOT.y + ear[1]];
  face.add(fixed.group('aux.static'));
  // The spring, arm and locking pin travel off the engine as one pinned unit.
  const bracket = new THREE.Group();
  face.add(bracket);
  const bolts: [number, number][] = [[0.101, 0.143], [0.146, 0.042]];
  {
    const fixed = new Sculpt();
    const seats = new Sculpt();
    const { x, y } = AUX_PIVOT;
    for (const [u, v] of bolts) {
      const ear = capsule(x, y, 0.024, u, v, 0.011);
      ear.holes.push(circle(0.0045, u, v, true));
      fixed.add(extrudeG(ear, 0.011, 0.023, 0.0014, 14), mats.cast);
      fixed.add(extrudeG(ringShape(0.0116, 0.0045), 0.004, 0.027, 0.0007), mats.machined, { at: [u, v, 0] });
      fixed.rod([x, y, 0.034], [x + 0.84 * (u - x), y + 0.84 * (v - y), 0.022], 0.0034, mats.cast, 10);
      seats.add(extrudeG(ringShape(0.0112, 0.0044), W_BLOCK, 0.00395, 0.00065), mats.castDark, { at: [u, v, 0] });
      seats.cyl(0.0044, 0.0005, mats.screwRecess, [u, v, -0.024], 'z', 14);
    }
    face.add(seats.group('aux.seats'));
    fixed.add(latheZ([[0.006, 0.012], [0.02, 0.014], [0.0225, 0.02], [0.0225, 0.0425], [0.017, 0.0445], [0.006, 0.0445]], 32), mats.cast, { at: [x, y, 0] });
    fixed.torus(0.0219, 0.0011, mats.darkSteel, [x, y, 0.037], 'z', 32);
    fixed.torus(0.023, 0.001, mats.machined, [x, y, 0.029], 'z', 32);
    fixed.cyl(0.025, 0.013, mats.cast, [x, y, 0.018], 'z', 32);
    // ear with the bore for the locking pin
    const shape = capsule(x, y, 0.012, EAR[0], EAR[1], 0.0085);
    shape.holes.push(circle(0.0032, EAR[0], EAR[1], true));
    fixed.add(extrudeG(shape, 0.036, 0.043, 0.0008), mats.cast);
    bracket.add(fixed.group('aux.springCase'));
  }
  handle(parts, 'timing.auxBracket', bracket, {
    anchor: [AUX_PIVOT.x - 0.007, AUX_PIVOT.y - 0.014, 0.043],
    dir: [-0.99, -0.06, 0.12],
    distance: 0.48,
    path: [[0, 0, 0.048], [0.003, -0.055, 0.083], [0.013, -0.12, 0.084]],
  });
  bolts.forEach(([u, v], i) => {
    const bolt = screw(mats, { head: 0.0078, height: 0.0072, flange: 0.0095, drive: 'hex', length: 0.04, thread: 0.004, singleUse: true });
    bolt.group.position.set(u, v, 0.027);
    face.add(bolt.group);
    handle(parts, `timing.auxBracketBolt${i + 1}`, bolt.group, {
      anchor: [0, 0, bolt.top],
      dir: [-0.98, 0.04, i === 0 ? -0.1 : 0.15],
      distance: 0.38,
      remove: [0, 0, 0.058],
      spin: true,
      wear: bolt.wear,
    });
  });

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
    for (let i = 0; i < 14; i++) {
      const a = i * 360 / 14;
      roller.add(boxG(0.009, 0.0015, 0.0024), mats.coverRib, { at: [...pol(0.0208, a), W_AUX + 0.009], rot: [0, 0, rad(a)] });
    }
    roller.torus(0.027, 0.0008, mats.coverRib, [0, 0, W_AUX + 0.012], 'z', 32);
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
  bracket.add(tensObj);

  // -------------------------------------------------------------------------
  // The belt follows the tensioner arm around its pivot. The free span sags as slack develops.
  // -------------------------------------------------------------------------
  const wheels: BeltPulley[] = [AUX_DAMPER, AUX_AC, AUX_ALT, AUX_TENS];
  const tight = createBeltPath(wheels);
  const pathAt = (t: number, clear = false): BeltPath => {
    const cs = Math.cos(t * AUX_SWING);
    const sn = Math.sin(t * AUX_SWING);
    const x = AUX_PIVOT.x + cs * arm.x - sn * arm.y;
    const y = AUX_PIVOT.y + sn * arm.x + cs * arm.y;
    const path = createBeltPath([AUX_DAMPER, AUX_AC, AUX_ALT, { ...AUX_TENS, x, y }].map(w =>
      clear ? { ...w, r: w.r + (w.wrap === 1 ? 0.0034 : 0.0008) } : w));
    // Free length settles into a shallow gravity curve along the lower run.
    const start = path.arcs[0].end;
    const span = path.arcs[1].start - start;
    const sag = Math.sqrt(Math.max(0, tight.length - path.length) * span * 0.35);
    return {
      ...path,
      at(s) {
        const p = path.at(s);
        const u = (s - start) / span;
        if (u <= 0 || u >= 1) return p;
        const w = Math.PI * u;
        const slope = -(Math.PI * sag / span) * Math.sin(2 * w);
        const height = sag * Math.sin(w) ** 2;
        const norm = Math.hypot(p.dx, p.dy + slope);
        return { x: p.x, y: p.y - height, dx: p.dx / norm, dy: (p.dy + slope) / norm };
      },
    };
  };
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
  const body = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(ribbedBelt(tight), oldRubber);
  const strip = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(backStrip(tight, REPEAT), printOld);
  const steps = 4;
  for (const mesh of [body, strip]) {
    const geometry = mesh.geometry;
    geometry.morphAttributes.position = [];
    geometry.morphAttributes.normal = [];
    for (let i = 1; i <= steps + 1; i++) {
      const path = i > steps ? pathAt(1, true) : pathAt(i / steps);
      const shape = mesh === body ? ribbedBelt(path) : backStrip(path, REPEAT);
      geometry.morphAttributes.position.push(shape.getAttribute('position') as THREE.BufferAttribute);
      geometry.morphAttributes.normal.push(shape.getAttribute('normal') as THREE.BufferAttribute);
      shape.dispose();
    }
    mesh.updateMorphTargets();
  }
  body.castShadow = true;
  body.receiveShadow = true;
  strip.renderOrder = 1;
  // One chalk arrow on the existing belt. It uses the same surface and
  // arm morphs as the belt print, so it travels with the actual rubber.
  const chalk = canvasTexture(2048, 48, (ctx, w, h) => {
    ctx.strokeStyle = '#fffbe4';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.translate(w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(46, 1);
    ctx.lineTo(-45, -1);
    ctx.lineTo(-23, -18);
    ctx.moveTo(-44, 0);
    ctx.lineTo(-24, 17);
    ctx.stroke();
  });
  chalk.repeat.x = 1 / REPEAT;
  chalk.wrapS = THREE.RepeatWrapping;
  const mark = new THREE.Mesh(strip.geometry, new THREE.MeshStandardMaterial({
    map: chalk, transparent: true, depthWrite: false, roughness: 0.96, opacity: 0,
    polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide,
  }));
  mark.renderOrder = 2;
  mark.name = 'aux.directionMark';
  mark.visible = false;
  beltObj.add(body, strip, mark);
  face.add(beltObj);

  // anchor: middle of the span between tensioner and damper
  const chalkAt = (tight.arcs[3].end + tight.length) / 2;
  const markPoint = tight.at(chalkAt);
  const anchor: V3 = [markPoint.x, markPoint.y, W_AUX + 0.006];
  let swing = 0;
  let lift = 0;
  const morph = (): void => {
    for (let i = 0; i <= steps; i++) {
      const amount = i === steps ? lift : (1 - lift) * Math.max(0, 1 - Math.abs(swing * steps - (i + 1)));
      for (const surface of [body, strip, mark]) surface.morphTargetInfluences![i] = amount;
    }
  };
  const pathOut: V3[] = [
    [0, 0, 0.037],
    [0.065, -0.034, 0.037],
    [0.11, -0.078, 0.037],
    [0.158, -0.165, 0.061],
  ];
  handle(parts, 'timing.auxBelt', beltObj, {
    anchor,
    dir: [-0.97, 0.16, 0.18],
    distance: 0.7,
    pose: (t) => {
      // Free the ribs from the grooves before moving the belt axially.
      lift = THREE.MathUtils.smoothstep(t, 0, 0.17);
      morph();
      alongPath(pathOut, (t - 0.17) / 0.83, beltObj.position);
    },
  }).setCondition = (condition) => {
    body.material = condition === 'new' ? newRubber : oldRubber;
    strip.material = condition === 'new' ? printNew : printOld;
  };

  handle(parts, 'timing.auxTensioner', tensObj, {
    anchor: [arm.x, arm.y, W_AUX + 0.021],
    dir: [-0.97, 0.16, 0.18],
    distance: 0.5,
    keepVisible: true,
    pose: (t) => {
      tensObj.rotation.z = AUX_SWING * t;
      swing = t;
      morph();
    },
  });

  // locking pin T10060 A
  const pin = new THREE.Group();
  pin.position.set(EAR[0], EAR[1], 0.0515);
  {
    const s = new Sculpt();
    s.cyl(0.00285, 0.034, mats.toolSteel, [0, 0, -0.002], 'z', 14);
    s.cyl(0.0052, 0.006, mats.toolSteel, [0, 0, 0.017], 'z', 14);
    s.tube([[0, 0, 0.017], [0, 0, 0.025], [-0.003, -0.001, 0.027], [-0.051, -0.005, 0.041]],
      0.00255, mats.toolSteel, 18, 8);
    s.rod([-0.022, -0.0022, 0.032], [-0.051, -0.005, 0.041], 0.0033, mats.toolRed, 12);
    pin.add(s.group('auxLockPin'));
  }
  bracket.add(pin);
  handle(parts, 'timing.auxLockPin', pin, {
    anchor: [-0.016, -0.0016, 0.031],
    dir: [-0.94, 0.2, 0.28],
    distance: 0.42,
    remove: [0, 0, 0.07],
  });

  return {
    setMark(value) {
      mark.visible = value > 0;
      mark.material.opacity = THREE.MathUtils.clamp(value, 0, 1);
    },
    setCrank(degrees) {
      const t = rad(degrees);
      for (const r of rotors) r.object.rotation.z = -t * r.ratio;
      const travel = (-t * AUX_DAMPER.r) / (tight.length / REPEAT);
      printOld.map!.offset.x = -travel;
      printNew.map!.offset.x = -travel;
      // The removed drive does not follow the crank while timing is checked.
      // Return the arrow to its marked span for assembly, then carry it at idle.
      chalk.offset.x = 0.5 - chalkAt / tight.length - travel / REPEAT;
    },
  };
}
