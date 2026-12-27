/**
 * Sprockets, idlers, tensioner and water pump: everything the timing belt runs on, built in face
 * coordinates (u, v in the belt plane, w out of the engine).
 */
import * as THREE from 'three';
import type { Materials } from '../../core/materials';
import type { PartHandle } from '../../core/types';
import { buildBelt } from './belt';
import {
  BELT_PATH,
  BELT_PITCH,
  BELT_TEETH,
  CAM,
  CAM_LOCK,
  CRANK,
  HPP,
  HPP_LOCK,
  LOWER,
  onCircle,
  smoothRadius,
  TENS,
  TENSION_PIN,
  TENSION_SOCKET,
  UPPER,
  W_BLOCK,
  WP,
  type Wheel,
} from './dims';
import { nut, screw } from './fasteners';
import type { Mats } from './mats';
import {
  arcSlot,
  boxG,
  circle,
  cylG,
  extrudeG,
  handle,
  label,
  latheZ,
  polyShape,
  rad,
  ringShape,
  rng,
  Sculpt,
  threadG,
  torusG,
  wear,
} from './util';

export interface Drive {
  /** Absolute crankshaft angle in degrees, clockwise seen from the timing side. */
  setCrank(degrees: number): void;
  setPointer(value: number): void;
  setAdjustment(value: number): void;
  setBeltProgress(progress: number): void;
  /** Turns with the crankshaft; origin on its axis. */
  crankRot: THREE.Group;
}

/** Angle (around the wheel centre) where the first wrapped belt tooth sits at zero travel. */
function toothPhase(w: Wheel): number {
  const found: number[] = [];
  for (let i = 0; i < BELT_TEETH; i++) {
    const p = BELT_PATH.at(i * BELT_PITCH);
    if (Math.abs(Math.hypot(p.x - w.x, p.y - w.y) - w.r) < 0.0001) found.push(Math.atan2(p.y - w.y, p.x - w.x));
  }
  return found[Math.floor(found.length / 2)] ?? 0;
}

/** Outline of a toothed rim whose grooves take the belt teeth. */
function toothOutline(w: Wheel): THREE.Shape {
  const pitch = (Math.PI * 2) / w.teeth;
  const phase = toothPhase(w);
  const outer = w.r - 0.00095;
  const root = w.r - 0.00325;
  const half = (BELT_PITCH * 0.34) / w.r;
  const points: [number, number][] = [];
  // Rounded valley flanks, with a short flat land between two teeth.
  const profile: [number, number][] = [
    [-1.23, outer], [-1.03, outer - 0.00018], [-0.88, outer - 0.00062],
    [-0.74, root + 0.00083], [-0.52, root + 0.00024], [-0.24, root],
    [0.24, root], [0.52, root + 0.00024], [0.74, root + 0.00083],
    [0.88, outer - 0.00062], [1.03, outer - 0.00018], [1.23, outer],
  ];
  for (let k = 0; k < w.teeth; k++) {
    const a = phase + k * pitch;
    for (const [f, r] of profile) points.push([r * Math.cos(a + f * half), r * Math.sin(a + f * half)]);
    const land = a + pitch / 2;
    points.push([outer * Math.cos(land), outer * Math.sin(land)]);
  }
  return polyShape(points);
}

const pol = (radius: number, degrees: number): [number, number] => onCircle(0, 0, radius, degrees);

/** Hub with the fork that the locking pin passes through; sits behind the sprocket web. */
function forkHub(s: Sculpt, mats: Mats, angle: number, radius: number, hubRadius: number, pin: number, front = -0.004): void {
  s.lathe(
    [
      [0.0001, -0.03],
      [hubRadius * 0.7, -0.03],
      [hubRadius * 0.7, -0.017],
      [hubRadius, -0.016],
      [hubRadius, front],
      [0.0001, front],
    ],
    mats.sinterDark,
  );
  // lug with a U shaped slot, open toward the outside
  const tip = radius + pin + 0.0055;
  const w = pin + 0.0065;
  const lug = new THREE.Shape();
  lug.moveTo(0, -w * 1.15);
  lug.lineTo(tip - 0.002, -w);
  lug.quadraticCurveTo(tip, -w, tip, -w + 0.002);
  lug.lineTo(tip, -pin - 0.0003);
  lug.lineTo(radius, -pin - 0.0003);
  lug.absarc(radius, 0, pin + 0.0003, -Math.PI / 2, Math.PI / 2, true);
  lug.lineTo(tip, pin + 0.0003);
  lug.lineTo(tip, w - 0.002);
  lug.quadraticCurveTo(tip, w, tip - 0.002, w);
  lug.lineTo(0, w * 1.15);
  lug.closePath();
  s.add(extrudeG(lug, front - 0.01, front - 0.0005, 0.0007), mats.toolSteel, { rot: [0, 0, rad(angle)] });
}

export function buildDrive(
  mats: Mats,
  shared: Materials,
  face: THREE.Group,
  parts: PartHandle[],
): Drive {
  const random = rng(5);

  // -------------------------------------------------------------------------
  // Static studs, bosses and housings on the engine face
  // -------------------------------------------------------------------------
  const fixed = new Sculpt();

  // camshaft nose with seal carrier
  fixed.add(cylG(0.016, 0.016, 0.062, 'z', 28), mats.steel, { at: [CAM.x, CAM.y, -0.056] });
  fixed.add(latheZ([[0.017, W_BLOCK], [0.037, W_BLOCK], [0.037, -0.074], [0.031, -0.068], [0.022, -0.068], [0.022, -0.072], [0.017, -0.072]], 36), mats.cast, {
    at: [CAM.x, CAM.y, 0],
  });
  fixed.add(torusG(0.019, 0.0022, 'z', 8, 32), mats.rubber, { at: [CAM.x, CAM.y, -0.07] });
  for (const a of [35, 150, 270]) {
    const [u, v] = onCircle(CAM.x, CAM.y, 0.043, a);
    fixed.add(cylG(0.009, 0.01, 0.012, 'z', 14), mats.cast, { at: [u, v, W_BLOCK + 0.006] });
    fixed.add(cylG(0.0052, 0.0052, 0.007, 'z', 6), mats.zinc, { at: [u, v, -0.07] });
  }

  // boss with the bore for the camshaft locking pin
  const camLockAt = onCircle(CAM.x, CAM.y, CAM_LOCK.radius, CAM_LOCK.angle);
  const hppLockAt = onCircle(HPP.x, HPP.y, HPP_LOCK.radius, HPP_LOCK.angle);
  for (const [u, v, from] of [
    [camLockAt[0], camLockAt[1], W_BLOCK],
    [hppLockAt[0], hppLockAt[1], -0.07],
  ]) {
    fixed.add(cylG(0.0085, 0.0105, -0.036 - from, 'z', 20), mats.cast, { at: [u, v, (-0.036 + from) / 2] });
    fixed.add(torusG(0.0055, 0.0012, 'z', 6, 24), mats.machined, { at: [u, v, -0.036] });
    fixed.add(cylG(0.0044, 0.0044, 0.0006, 'z', 16), mats.screwRecess, { at: [u, v, -0.0358] });
  }

  // high pressure pump: housing behind the sprocket, flange and outlet
  fixed.add(latheZ([[0.012, -0.172], [0.034, -0.17], [0.042, -0.155], [0.042, -0.092], [0.036, -0.086], [0.036, -0.074], [0.047, -0.072], [0.047, -0.058], [0.022, -0.056], [0.018, -0.036], [0.0001, -0.036]], 36), mats.cast, {
    at: [HPP.x, HPP.y, 0],
  });
  for (const a of [40, 165, 300]) {
    const [u, v] = onCircle(HPP.x, HPP.y, 0.041, a);
    fixed.add(cylG(0.0095, 0.0095, 0.018, 'z', 12), mats.cast, { at: [u, v, -0.065] });
    fixed.add(cylG(0.006, 0.006, 0.007, 'z', 6), mats.zinc, { at: [u, v, -0.053] });
  }
  for (const a of [80, 200, 320]) {
    const [u, v] = onCircle(HPP.x, HPP.y, 0.04, a);
    fixed.rod([HPP.x, HPP.y, -0.12], [u * 1 + (u - HPP.x) * 0.12, v + (v - HPP.y) * 0.12, -0.12], 0.012, mats.castDark, 14);
  }
  fixed.box(0.07, 0.05, 0.05, mats.castDark, [HPP.x - 0.03, HPP.y - 0.015, -0.11], 0.01);
  // high pressure outlet union
  fixed.cyl(0.011, 0.02, mats.steel, [HPP.x + 0.004, HPP.y + 0.05, -0.12], 'y', 6);
  fixed.cyl(0.007, 0.016, mats.zinc, [HPP.x + 0.004, HPP.y + 0.066, -0.12], 'y', 12);

  // studs and spacer bosses of idlers and tensioner
  const stud = (w: Wheel, boss: number, bossEnd: number, thread: number, end: number): void => {
    fixed.add(cylG(boss * 0.82, boss, bossEnd - W_BLOCK, 'z', 24), mats.cast, { at: [w.x, w.y, (bossEnd + W_BLOCK) / 2] });
    if (thread > 0) {
      fixed.add(cylG(thread * 0.96, thread * 0.96, end - bossEnd - 0.012, 'z', 14), mats.steel, { at: [w.x, w.y, (end - 0.012 + bossEnd) / 2] });
      fixed.add(threadG(thread, 0.016, thread * 0.34, 12), mats.zinc, { at: [w.x, w.y, end] });
    }
  };
  stud(LOWER, 0.012, -0.0165, 0.0045, 0.0285);
  stud(TENS, 0.014, -0.034, 0.0042, 0.0315);
  stud(UPPER, 0.012, -0.0165, 0, 0);
  // recess boss that takes the nose of the tensioner base plate
  const nose = onCircle(TENS.x, TENS.y, 0.055, 164);
  fixed.box(0.022, 0.018, -0.036 - W_BLOCK, mats.cast, [nose[0], nose[1] - 0.001, (-0.036 + W_BLOCK) / 2], 0.004);
  fixed.box(0.0075, 0.012, 0.0012, mats.screwRecess, [nose[0], nose[1] + 0.001, -0.0355]);

  // water pump bore in the block
  fixed.add(extrudeG(ringShape(0.052, 0.037), W_BLOCK, W_BLOCK + 0.001, 0), mats.blockPad, { at: [WP.x, WP.y, 0] });
  fixed.add(cylG(0.037, 0.037, 0.001, 'z', 36), mats.screwRecess, { at: [WP.x, WP.y, W_BLOCK + 0.0003] });
  for (const a of [30, 150, 270]) {
    const [u, v] = onCircle(WP.x, WP.y, 0.05, a);
    fixed.add(cylG(0.0105, 0.012, 0.004, 'z', 18), mats.blockPad, { at: [u, v, W_BLOCK + 0.001] });
    fixed.add(cylG(0.0042, 0.0042, 0.0006, 'z', 12), mats.screwRecess, { at: [u, v, W_BLOCK + 0.0031] });
  }
  // Reinforced timing face. The cast webs stay behind the moving loop.
  const ribs: [number, number, number, number][] = [
    [CAM.x, CAM.y + 0.027, -0.027, 0.383],
    [CAM.x, CAM.y - 0.032, TENS.x, TENS.y],
    [-0.027, 0.383, UPPER.x, UPPER.y],
    [UPPER.x, UPPER.y, HPP.x, HPP.y],
    [UPPER.x, UPPER.y, 0.078, 0.271],
    [WP.x, WP.y + 0.041, 0.078, 0.271],
    [TENS.x, TENS.y, WP.x - 0.041, WP.y + 0.028],
    [LOWER.x, LOWER.y, WP.x - 0.043, WP.y - 0.025],
    [LOWER.x, LOWER.y, -0.071, 0.064],
    [-0.066, 0.202, LOWER.x, LOWER.y],
    [-0.066, 0.202, -0.094, 0.159],
    [-0.094, 0.159, -0.087, 0.067],
  ];
  for (const [ax, ay, bx, by] of ribs) {
    fixed.box(Math.hypot(bx - ax, by - ay), 0.006, 0.014, mats.castDark,
      [(ax + bx) / 2, (ay + by) / 2, W_BLOCK + 0.006], 0.0016,
      [0, 0, Math.atan2(by - ay, bx - ax)]);
  }
  for (const [u, v] of [[-0.027, 0.383], [-0.066, 0.202], [-0.094, 0.159], [-0.087, 0.067]]) {
    fixed.cyl(0.0105, 0.016, mats.castDark, [u, v, W_BLOCK + 0.007], 'z', 20);
    fixed.cyl(0.008, 0.001, mats.machined, [u, v, W_BLOCK + 0.015], 'z', 20);
    fixed.cyl(0.0048, 0.0011, mats.screwRecess, [u, v, W_BLOCK + 0.0151], 'z', 14);
  }
  face.add(fixed.group('drive.static'));

  // -------------------------------------------------------------------------
  // Crankshaft sprocket (the crank nose itself belongs to the bottom module)
  // -------------------------------------------------------------------------
  const crankRot = new THREE.Group();
  face.add(crankRot);

  const crankObj = new THREE.Group();
  {
    const s = new Sculpt();
    const rim = toothOutline(CRANK);
    rim.holes.push(circle(0.0215, 0, 0, true));
    s.add(extrudeG(rim, -0.0135, -0.009, 0.0004), mats.sinter);
    const web = toothOutline(CRANK);
    const flange = ringShape(0.0296, 0.0148);
    web.holes.push(circle(0.0085, 0, 0, true));
    for (const a of [45, 135, 225, 315]) {
      const [x, y] = pol(0.0245, a);
      web.holes.push(circle(0.004, x, y, true));
      flange.holes.push(circle(0.004, x, y, true));
    }
    s.add(extrudeG(web, -0.009, 0.0135, 0.0006), mats.sinter);
    // belt guide flange at the back, hub toward the engine
    s.add(extrudeG(ringShape(CRANK.r + 0.0036, 0.0215), -0.0166, -0.0136, 0.0008), mats.sinter);
    s.add(latheZ([[0.0215, -0.022], [0.0268, -0.022], [0.028, -0.02], [0.028, -0.0166], [0.0215, -0.0166]], 36), mats.sinter);
    // front face ring with the four threaded holes of the damper screws
    s.add(extrudeG(flange, 0.0135, 0.017, 0.0004, 18), mats.sinterDark);
    for (const a of [45, 135, 225, 315]) {
      const [u, v] = pol(0.0245, a);
      s.add(torusG(0.0046, 0.0009, 'z', 6, 18), mats.machined, { at: [u, v, 0.0171] });
      s.add(cylG(0.004, 0.004, 0.0006, 'z', 14), mats.screwRecess, { at: [u, v, -0.0088] });
    }
    // A projecting dowel keys the damper to one position.
    s.lathe([[0, 0.017], [0.00295, 0.017], [0.00295, 0.022], [0.00255, 0.0225], [0, 0.0225]],
      mats.machined, [0, 0.0225, 0], 16);
    s.box(0.002, 0.006, 0.0006, mats.markWhite, [0, -0.0235, 0.0172]);
    crankObj.add(s.group('crankSprocket'));
  }
  crankRot.add(crankObj);
  handle(parts, 'timing.crankSprocket', crankObj, {
    anchor: [0.024, 0.008, 0.017],
    dir: [-0.96, 0.14, 0.24],
    distance: 0.42,
    remove: [0, 0, 0.09],
  });

  const crankBolt = screw(mats, { head: 0.0115, height: 0.0145, flange: 0.0134, drive: 'twelve', length: 0.03, thread: 0.0072, singleUse: true });
  crankBolt.group.position.set(0, 0, 0.0136);
  crankRot.add(crankBolt.group);
  handle(parts, 'timing.crankBolt', crankBolt.group, {
    anchor: [0, 0, crankBolt.top],
    dir: [-0.97, 0.12, 0.2],
    distance: 0.36,
    remove: [0, 0, 0.085],
    spin: true,
    wear: crankBolt.wear,
  });

  // -------------------------------------------------------------------------
  // Camshaft sprocket
  // -------------------------------------------------------------------------
  const camRot = new THREE.Group();
  camRot.position.set(CAM.x, CAM.y, 0);
  face.add(camRot);
  {
    const hub = new Sculpt();
    forkHub(hub, mats, CAM_LOCK.angle, CAM_LOCK.radius, 0.0205, 0.0042);
    camRot.add(hub.group('camHub'));
  }
  const camObj = new THREE.Group();
  {
    const s = new Sculpt();
    const rim = toothOutline(CAM);
    rim.holes.push(circle(0.055, 0, 0, true));
    s.add(extrudeG(rim, -0.0135, 0.0135, 0.00048, 36), mats.sinter);
    s.add(torusG(0.057, 0.001, 'z', 8, 64), mats.machined, { at: [0, 0, 0.0132] });
    // The stamped web has nine circular openings and one elongated opening
    // above the cam drive dog. Both the fork and the oblong screw slot are visible.
    const web = ringShape(0.0558, 0.0085);
    for (let i = 1; i < 10; i++) {
      const [u, v] = pol(CAM_LOCK.radius, CAM_LOCK.angle + i * 36);
      web.holes.push(circle(0.0092, u, v, true));
    }
    web.holes.push(arcSlot(0.0365, 0.0495, CAM_LOCK.angle - 6, CAM_LOCK.angle + 6));
    for (const c of [30, 150, 270]) {
      const [u, v] = pol(0.0232, c);
      web.holes.push(circle(0.004, u, v, true));
    }
    web.holes.push(arcSlot(0.0216, 0.0296, CAM_LOCK.angle - 13, CAM_LOCK.angle + 12));
    s.add(extrudeG(web, -0.0015, 0.0045, 0.00055, 19), mats.sinter);
    for (const c of [30, 150, 270]) {
      const [u, v] = pol(0.0232, c);
      s.add(torusG(0.0044, 0.0005, 'z', 6, 18), mats.machined, { at: [u, v, 0.0045] });
    }
    // centre boss and machined seat of the central screw
    s.lathe([[0.0085, 0.0045], [0.019, 0.0045], [0.0182, 0.0078], [0.0085, 0.0078]], mats.machined);
    // timing mark on the rim
    s.box(0.0025, 0.008, 0.0006, mats.markWhite, [0, 0.0598, 0.0143]);
    camObj.add(s.group('camSprocket'));
    // darker inside of the rim so that the windows read as depth
    camObj.add(new Sculpt().add(extrudeG(ringShape(0.0551, 0.0536), -0.0132, 0.0125, 0.0002, 36), mats.sinterDark).group());
  }
  const camFloat = new THREE.Group();
  camFloat.name = 'timing.camAdjuster';
  camFloat.add(camObj);
  camRot.add(camFloat);
  handle(parts, 'timing.camSprocket', camObj, {
    anchor: [...pol(0.0585, 150), 0.0136],
    dir: [-0.82, 0.42, 0.39],
    distance: 0.52,
    remove: [0, 0, 0.09],
  });

  const camBolt = screw(mats, { head: 0.0118, height: 0.0105, flange: 0.0162, drive: 'hex', length: 0.04, thread: 0.0062 });
  camBolt.group.position.set(0, 0, 0.0079);
  camRot.add(camBolt.group);
  handle(parts, 'timing.camBolt', camBolt.group, {
    anchor: [0, 0, camBolt.top],
    dir: [-0.82, 0.42, 0.39],
    distance: 0.42,
    remove: [0, 0, 0.075],
    spin: true,
  });

  const fix = screw(mats, { head: 0.006, height: 0.0048, flange: 0.0072, drive: 'torx', length: 0.012, thread: 0.0034, singleUse: true });
  const fixAt = pol(0.0256, CAM_LOCK.angle + 2);
  fix.group.position.set(fixAt[0], fixAt[1], 0.0046);
  camRot.add(fix.group);
  handle(parts, 'timing.camFixScrew', fix.group, {
    anchor: [0, 0, fix.top],
    dir: [-0.82, 0.42, 0.39],
    distance: 0.34,
    remove: [0, 0, 0.035],
    spin: true,
    wear: fix.wear,
  });

  // -------------------------------------------------------------------------
  // High pressure pump sprocket (two parts: hub with fork, adjustable toothed ring)
  // -------------------------------------------------------------------------
  const hppRot = new THREE.Group();
  hppRot.position.set(HPP.x, HPP.y, 0);
  face.add(hppRot);
  {
    const hub = new Sculpt();
    forkHub(hub, mats, HPP_LOCK.angle, HPP_LOCK.radius, 0.015, 0.0038, -0.013);
    hub.add(threadG(0.0068, 0.03, 0.0017, 14), mats.zinc, { at: [0, 0, 0.0268] });
    hppRot.add(hub.group('hppHub'));
  }
  const hppObj = new THREE.Group();
  {
    // The locating fork lies to the left of the rim, not inside a drive hole.
    // The web, tooth flanks and reference mark are a single rigid sprocket.
    const body = new Sculpt();
    const rim = toothOutline(HPP);
    rim.holes.push(circle(0.0072, 0, 0, true));
    for (const c of [30, 150, 270]) {
      const [u, v] = pol(0.0232, c);
      rim.holes.push(circle(0.004, u, v, true));
    }
    body.add(extrudeG(rim, -0.0128, 0.0132, 0.0005, 14), mats.sinter);
    body.lathe([[0.0072, 0.0132], [0.0172, 0.0132], [0.0165, 0.014], [0.0072, 0.014]], mats.machined);
    body.torus(0.0186, 0.0005, mats.sinterDark, [0, 0, 0.0133], 'z', 40);
    hppObj.add(body.group('hppSprocket'));
  }
  const hppFloat = new THREE.Group();
  hppFloat.name = 'timing.hppAdjuster';
  hppFloat.add(hppObj);
  hppRot.add(hppFloat);
  handle(parts, 'timing.hppSprocket', hppObj, {
    anchor: [...pol(0.0275, 120), 0.0133],
    dir: [-0.9, 0.43, 0.08],
    distance: 0.44,
    remove: [0, 0, 0.09],
  });

  // The radial index on the disc points towards the fork in the hub.
  const markObj = new THREE.Group();
  {
    const s = new Sculpt();
    const a = HPP_LOCK.angle;
    for (const angle of [a - 10, a + 10]) {
      s.box(0.0048, 0.001, 0.00055, mats.sinterDark, [...pol(0.0245, angle), 0.01335], 0, [0, 0, rad(angle)]);
    }
    s.box(0.008, 0.0013, 0.0005, mats.markWhite, [...pol(0.024, a), 0.01355], 0, [0, 0, rad(a)]);
    s.box(0.0013, 0.0065, 0.0005, mats.markWhite, [...pol(0.024, a), 0.01358], 0, [0, 0, rad(a)]);
    markObj.add(s.group('hppMark'));
  }
  hppObj.add(markObj);
  handle(parts, 'timing.hppMark', markObj, {
    anchor: [...pol(0.024, HPP_LOCK.angle), 0.0137],
    dir: [-0.93, 0.36, 0.07],
    distance: 0.3,
    keepVisible: true,
  });

  const hppNut = nut(mats, { head: 0.0136, height: 0.0112, flange: 0.0165, bore: 0.0069 });
  hppNut.group.position.set(0, 0, 0.0141);
  hppRot.add(hppNut.group);
  handle(parts, 'timing.hppNut', hppNut.group, {
    // on the end of the pump shaft, which stands proud of the nut
    anchor: [0, 0, hppNut.top + 0.0015],
    dir: [-0.92, 0.39, 0.04],
    distance: 0.4,
    remove: [0, 0, 0.07],
    spin: true,
  });

  // -------------------------------------------------------------------------
  // Smooth idlers
  // -------------------------------------------------------------------------
  function idler(w: Wheel): { object: THREE.Group; rotor: THREE.Group; wearing: ReturnType<typeof wear> } {
    const r = smoothRadius(w);
    const object = new THREE.Group();
    object.position.set(w.x, w.y, 0);
    const rotor = new THREE.Group();
    const s = new Sculpt();
    s.lathe(
      [
        [0.0122, -0.0136],
        [r - 0.0016, -0.0136],
        [r, -0.012],
        [r, 0.012],
        [r - 0.0016, 0.0136],
        [r - 0.0042, 0.0136],
        [r - 0.0048, 0.0105],
        [0.0122, 0.0105],
      ],
      mats.pulleyOld,
      [0, 0, 0],
      48,
    );
    const seal = new Sculpt();
    seal.add(extrudeG(ringShape(0.0124, 0.0072), 0.0098, 0.0112, 0.0003), mats.sealOld);
    const rivets = new Sculpt();
    for (let i = 0; i < 5; i++) {
      const [u, v] = pol(0.0098, i * 72 + 15);
      rivets.cyl(0.0009, 0.001, mats.steel, [u, v, 0.0113], 'z', 8);
    }
    rotor.add(s.group(), seal.group(), rivets.group());
    const inner = new Sculpt();
    inner.lathe([[0.0048, -0.0165], [0.0085, -0.0165], [0.0085, 0.0118], [0.0072, 0.013], [0.0048, 0.013]], mats.machined);
    inner.lathe([[0.0048, 0.013], [0.0105, 0.013], [0.0098, 0.016], [0.0048, 0.016]], mats.zinc);
    object.add(rotor, inner.group());
    // grime on the old roller
    const dirt = new Sculpt();
    for (let i = 0; i < 9; i++) {
      const a = random() * 360;
      const [u, v] = pol(r - 0.0028 - random() * 0.001, a);
      dirt.add(boxG(0.0016 + random() * 0.003, 0.0012 + random() * 0.002, 0.0004), mats.grime, { at: [u, v, 0.0137], rot: [0, 0, random() * 3] });
    }
    const grime = dirt.group();
    rotor.add(grime);
    const wearing = wear();
    wearing.swap(rotor, mats.pulleyOld, mats.pulleyNew);
    wearing.swap(rotor, mats.sealOld, mats.sealNew);
    wearing.only(grime, 'old');
    face.add(object);
    return { object, rotor, wearing };
  }

  const lower = idler(LOWER);
  handle(parts, 'timing.lowerIdler', lower.object, {
    anchor: [-0.0146, 0.003, 0.0136],
    dir: [-0.97, 0.16, -0.18],
    distance: 0.42,
    remove: [0, 0, 0.085],
    wear: lower.wearing,
  });
  const lowerNut = nut(mats, { head: 0.0094, height: 0.0095, flange: 0.0106, bore: 0.0046, singleUse: true });
  lowerNut.group.position.set(LOWER.x, LOWER.y, 0.016);
  face.add(lowerNut.group);
  handle(parts, 'timing.lowerIdlerNut', lowerNut.group, {
    anchor: [0, 0, lowerNut.top],
    dir: [-0.97, 0.16, -0.16],
    distance: 0.38,
    remove: [0, 0, 0.055],
    spin: true,
    wear: lowerNut.wear,
  });

  const upper = idler(UPPER);
  handle(parts, 'timing.upperIdler', upper.object, {
    anchor: [0.0165, 0.003, 0.0136],
    dir: [-0.9, 0.43, 0.05],
    distance: 0.42,
    remove: [0, 0, 0.085],
    wear: upper.wearing,
  });
  const upperBolt = screw(mats, { head: 0.0092, height: 0.0072, flange: 0.0108, drive: 'hex', length: 0.036, thread: 0.0046, singleUse: true });
  upperBolt.group.position.set(UPPER.x, UPPER.y, 0.016);
  face.add(upperBolt.group);
  handle(parts, 'timing.upperIdlerBolt', upperBolt.group, {
    anchor: [0, 0, upperBolt.top],
    dir: [-0.91, 0.41, 0.03],
    distance: 0.36,
    remove: [0, 0, 0.07],
    spin: true,
    wear: upperBolt.wear,
  });

  // -------------------------------------------------------------------------
  // Tensioner (type with alloy eccentric, pointer and notch window)
  // -------------------------------------------------------------------------
  const POINTER_ANGLE = 14;
  const tensObj = new THREE.Group();
  tensObj.position.set(TENS.x, TENS.y, 0);
  const tensRotor = new THREE.Group();
  const eccentric = new THREE.Group();
  eccentric.name = 'timing.eccentric';
  const tensWear = wear();
  {
    const r = smoothRadius(TENS);
    // base plate with nose
    const base = new Sculpt();
    base.add(extrudeG(ringShape(0.027, 0.0046), -0.0235, -0.017, 0.001), mats.darkSteel);
    const lug = onCircle(0, 0, 0.055, 164);
    base.add(extrudeG(polyShape([pol(0.02, 139), pol(0.056, 159), pol(0.056, 169), pol(0.02, 188)]), -0.0235, -0.019, 0.0006), mats.darkSteel);
    base.box(0.0062, 0.0095, 0.019, mats.darkSteel, [lug[0], lug[1] + 0.001, -0.031], 0.0012);
    // arm that carries the window in front of the roller
    base.add(extrudeG(polyShape([pol(0.018, -6), pol(0.0455, 3), pol(0.0455, 15), pol(0.018, 26)]), -0.0235, -0.019, 0.0006), mats.darkSteel);
    tensObj.add(base.group());

    const rotor = new Sculpt();
    rotor.lathe(
      [
        [0.0198, -0.0138],
        [r - 0.0018, -0.0138],
        [r, -0.012],
        [r, 0.012],
        [r - 0.0018, 0.0138],
        [r - 0.0055, 0.0138],
        [r - 0.0063, 0.0102],
        [0.0198, 0.0102],
      ],
      mats.pulleyOld,
      [0, 0, 0],
      56,
    );
    rotor.add(extrudeG(ringShape(0.0202, 0.0166), 0.0092, 0.0106, 0.0003), mats.sealOld);
    for (let i = 0; i < 6; i++) {
      const [u, v] = pol(0.0236, i * 60);
      rotor.cyl(0.0014, 0.001, mats.screwRecess, [u, v, 0.0104], 'z', 10);
    }
    tensRotor.add(rotor.group());
    tensObj.add(tensRotor);

    const ecc = new Sculpt();
    ecc.lathe([[0.0046, -0.017], [0.013, -0.017], [0.013, 0.011], [0.0162, 0.012], [0.0162, 0.0178], [0.0152, 0.0192], [0.0046, 0.0192]], mats.castDark);
    ecc.lathe([[0.0046, 0.019], [0.0118, 0.019], [0.0112, 0.0203], [0.0046, 0.0203]], mats.machined);
    // 6 mm hex socket for the adjusting key, with a bright collar
    const socket = pol(TENSION_SOCKET.radius, TENSION_SOCKET.angle);
    ecc.lathe([[0.0036, 0.0188], [0.0062, 0.0188], [0.0058, 0.0214], [0.0036, 0.0214]], mats.clip, [socket[0], socket[1], 0], 6);
    ecc.cyl(0.0036, 0.0006, mats.screwRecess, [socket[0], socket[1], 0.0205], 'z', 6);
    ecc.add(extrudeG(new THREE.Shape(arcSlot(0.011, 0.022, 207, 259).getPoints(10)), 0.0166, 0.0193, 0.0007), mats.castDark);
    for (const angle of [211, 257]) {
      ecc.cyl(0.00125, 0.0006, mats.screwRecess, [...pol(0.0166, angle), 0.0194], 'z', 12);
    }
    ecc.cyl(0.00225, 0.0006, mats.screwRecess, [...pol(TENSION_PIN.radius, TENSION_PIN.angle), 0.01945], 'z', 12);
    eccentric.add(ecc.group());
    tensObj.add(eccentric);

    const dirt = new Sculpt();
    for (let i = 0; i < 10; i++) {
      const a = random() * 360;
      const [u, v] = pol(r - 0.0035 - random() * 0.0016, a);
      dirt.add(boxG(0.002 + random() * 0.004, 0.0014 + random() * 0.0024, 0.0004), mats.grime, { at: [u, v, 0.014], rot: [0, 0, random() * 3] });
    }
    const grime = dirt.group();
    tensRotor.add(grime);
    tensWear.swap(tensRotor, mats.pulleyOld, mats.pulleyNew);
    tensWear.swap(tensRotor, mats.sealOld, mats.sealNew);
    tensWear.swap(eccentric, mats.castDark, mats.cast);
    tensWear.only(grime, 'old');
  }
  face.add(tensObj);
  const socketAt = pol(TENSION_SOCKET.radius, TENSION_SOCKET.angle);
  const tensionHandle = handle(parts, 'timing.tensioner', tensObj, {
    anchor: [socketAt[0], socketAt[1], 0.0215],
    dir: [-0.9, 0.4, -0.17],
    distance: 0.42,
    remove: [0, 0, 0.09],
    wear: tensWear,
  });

  // pointer and notch window: their own part so that they can be checked
  const pointerObj = new THREE.Group();
  const needle = new THREE.Group();
  {
    const window = new Sculpt();
    const at = (radial: number, tangential: number): [number, number] => {
      const a = rad(POINTER_ANGLE);
      return [radial * Math.cos(a) - tangential * Math.sin(a), radial * Math.sin(a) + tangential * Math.cos(a)];
    };
    // The two cheeks sit behind the belt. The index tip projects clear of its back.
    const plate: [number, number][] = [at(0.0335, -0.0115), at(0.048, -0.0115), at(0.048, 0.0115), at(0.0335, 0.0115)];
    window.add(extrudeG(polyShape(plate), -0.0192, -0.0168, 0.0006), mats.paintBlack);
    for (const side of [-1, 1]) {
      const cheek: [number, number][] = [
        at(0.0407, side * 0.0024),
        at(0.0475, side * 0.0024),
        at(0.0475, side * 0.0082),
        at(0.0407, side * 0.0058),
      ];
      window.add(extrudeG(polyShape(side > 0 ? cheek : cheek.reverse()), -0.0168, -0.0143, 0.0003), mats.machined);
    }
    pointerObj.add(window.group());

    const s = new Sculpt();
    s.add(
      extrudeG(polyShape([[0.015, -0.0024], [0.039, -0.0028], [0.0468, -0.0005], [0.0468, 0.0005], [0.039, 0.0028], [0.015, 0.0024]]), -0.0166, -0.0136, 0.0003),
      mats.markYellow,
      { rot: [0, 0, rad(POINTER_ANGLE)] },
    );
    needle.add(s.group());
    pointerObj.add(needle);
  }
  tensObj.add(pointerObj);
  handle(parts, 'timing.tensionPointer', pointerObj, {
    anchor: [...pol(0.045, POINTER_ANGLE), -0.0136],
    dir: [-0.96, 0.24, -0.1],
    distance: 0.27,
    keepVisible: true,
  });

  const tensNut = nut(mats, { head: 0.0092, height: 0.0092, flange: 0.0114, bore: 0.0043, singleUse: true });
  tensNut.group.position.set(TENS.x, TENS.y, 0.0204);
  face.add(tensNut.group);
  handle(parts, 'timing.tensionerNut', tensNut.group, {
    anchor: [0, 0, tensNut.top],
    dir: [-0.92, 0.37, -0.13],
    distance: 0.36,
    remove: [0, 0, 0.055],
    spin: true,
    wear: tensNut.wear,
  });

  // -------------------------------------------------------------------------
  // Water pump with its switchable coolant valve N489
  // -------------------------------------------------------------------------
  const pumpObj = new THREE.Group();
  pumpObj.position.set(WP.x, WP.y, 0);
  const pumpRotor = new THREE.Group();
  const pumpWear = wear();
  const VALVE: [number, number] = [0.058, -0.02];
  {
    const r = smoothRadius(WP);
    const pulley = new Sculpt();
    pulley.lathe(
      [
        [0.0085, 0.006],
        [0.017, 0.006],
        [0.019, 0.0025],
        [r - 0.005, 0.0025],
        [r - 0.0036, 0.0136],
        [r - 0.0012, 0.0136],
        [r, 0.012],
        [r, -0.012],
        [r - 0.0012, -0.0136],
        [r - 0.004, -0.0136],
        [r - 0.005, -0.002],
        [0.0085, -0.002],
      ],
      mats.pulleyOld,
      [0, 0, 0],
      56,
    );
    for (let i = 0; i < 4; i++) {
      const [u, v] = pol(0.0215, i * 90 + 20);
      pulley.cyl(0.0038, 0.001, mats.screwRecess, [u, v, 0.0027], 'z', 14);
    }
    pulley.lathe([[0.0001, 0.006], [0.0085, 0.006], [0.0078, 0.0125], [0.0001, 0.0125]], mats.steel);
    pumpRotor.add(pulley.group());

    const body = new Sculpt();
    // bearing neck and flange
    body.lathe([[0.012, -0.056], [0.024, -0.054], [0.022, -0.024], [0.0165, -0.019], [0.0165, -0.0145], [0.006, -0.0145], [0.006, -0.056]], mats.pumpOld);
    const flange = ringShape(0.047, 0.012);
    body.add(extrudeG(flange, W_BLOCK + 0.001, -0.0725, 0.0014, 24), mats.pumpOld);
    for (const a of [30, 150, 270]) {
      const ear = new THREE.Shape();
      const [u, v] = pol(0.05, a);
      ear.absarc(u, v, 0.0112, 0, Math.PI * 2, false);
      ear.holes.push(circle(0.0045, u, v, true));
      body.add(extrudeG(ear, W_BLOCK + 0.001, -0.0732, 0.0012), mats.pumpOld);
    }
    body.lathe([[0.024, -0.0725], [0.036, -0.0725], [0.033, -0.061], [0.024, -0.054]], mats.pumpOld);
    for (let i = 0; i < 6; i++) {
      const a = i * 60 + 8;
      body.add(boxG(0.017, 0.004, 0.012), mats.pumpOld, { at: [...pol(0.027, a), -0.066], rot: [0, 0, rad(a)] });
    }
    // spigot that sits in the block bore, with the seal ring
    body.add(cylG(0.0352, 0.0352, 0.018, 'z', 40), mats.pumpOld, { at: [0, 0, W_BLOCK - 0.008] });
    pumpObj.add(body.group());
    const seal = new Sculpt();
    seal.add(torusG(0.0362, 0.0021, 'z', 8, 48), mats.sealOld, { at: [0, 0, W_BLOCK - 0.002] });
    pumpObj.add(seal.group());
    // impeller, hidden in the block until the pump is pulled out
    const vanes = new Sculpt();
    vanes.add(cylG(0.03, 0.03, 0.004, 'z', 32), mats.steel, { at: [0, 0, W_BLOCK - 0.02] });
    for (let i = 0; i < 8; i++) {
      const a = i * 45;
      vanes.add(boxG(0.022, 0.0025, 0.016), mats.steel, { at: [...pol(0.019, a), W_BLOCK - 0.03], rot: [0, 0, rad(a + 35)] });
    }
    vanes.add(cylG(0.008, 0.012, 0.02, 'z', 16), mats.steel, { at: [0, 0, W_BLOCK - 0.03] });
    pumpRotor.add(vanes.group());

    // solenoid valve N489
    const valve = new Sculpt();
    const [vu, vv] = VALVE;
    valve.box(0.03, 0.018, 0.012, mats.pumpOld, [0.045, -0.015, -0.078], 0.004, [0, 0, rad(-19)]);
    valve.cyl(0.0132, 0.03, mats.connector, [vu, vv, -0.0575], 'z', 20);
    valve.cyl(0.0145, 0.004, mats.zinc, [vu, vv, -0.07], 'z', 20);
    valve.cyl(0.009, 0.004, mats.steel, [vu, vv, -0.041], 'z', 14);
    valve.box(0.0165, 0.012, 0.016, mats.greyPlastic, [vu, vv + 0.0155, -0.058], 0.003);
    pumpObj.add(valve.group());

    const sticker = label(['N489', 'G7·1.6 TDI'], 0.022, 0.011, { color: '#17191c', background: '#eef0ea' });
    sticker.position.set(-0.012, -0.031, -0.0723);
    pumpObj.add(sticker);

    // dried coolant from a weeping seal on the old pump
    const crust = new Sculpt();
    for (let i = 0; i < 22; i++) {
      const a = 250 + random() * 50 - (i % 3) * 14;
      const radius = 0.017 + random() * 0.016;
      const [u, v] = pol(radius, a);
      const w = radius < 0.023 ? -0.028 - random() * 0.02 : -0.0722;
      crust.add(new THREE.IcosahedronGeometry(0.0012 + random() * 0.0022, 0), mats.crust, { at: [u, v, w], scale: [1, 1.3, 0.45] });
    }
    const crustGroup = crust.group();
    pumpObj.add(crustGroup);

    pumpWear.swap(pumpObj, mats.pumpOld, mats.pumpNew);
    pumpWear.swap(pumpObj, mats.sealOld, mats.gasketNew);
    pumpWear.swap(pumpRotor, mats.pulleyOld, mats.pulleyNew);
    pumpWear.only(crustGroup, 'old');
    pumpWear.only(sticker, 'new');
    pumpObj.add(pumpRotor);
  }
  face.add(pumpObj);
  handle(parts, 'timing.waterPump', pumpObj, {
    anchor: [...pol(0.027, 200), 0.0138],
    dir: [-0.93, 0.35, 0.08],
    distance: 0.5,
    remove: [0, 0, 0.14],
    wear: pumpWear,
  });

  [30, 150, 270].forEach((angle, i) => {
    const bolt = screw(mats, { head: 0.0088, height: 0.0068, flange: 0.0103, drive: 'hex', length: 0.026, thread: 0.0042, singleUse: true });
    const [u, v] = onCircle(WP.x, WP.y, 0.05, angle);
    bolt.group.position.set(u, v, -0.0732);
    face.add(bolt.group);
    handle(parts, `timing.waterPumpBolt${i + 1}`, bolt.group, {
      anchor: [0, 0, bolt.top],
      // the lowest screw sits under the pulley and is seen from below
      dir: i === 2 ? [-0.9, -0.43, 0.04] : [-0.95, 0.3, i === 0 ? 0.08 : -0.06],
      distance: 0.4,
      remove: [0, 0, 0.1],
      spin: true,
      wear: bolt.wear,
    });
  });

  // plug of the valve with its lead
  const plugObj = new THREE.Group();
  plugObj.position.set(WP.x + VALVE[0], WP.y + VALVE[1] + 0.0215, -0.058);
  {
    const s = new Sculpt();
    s.box(0.019, 0.019, 0.019, mats.connector, [0, 0.0085, 0], 0.003);
    s.box(0.021, 0.005, 0.021, mats.connector, [0, 0.001, 0], 0.0015);
    s.box(0.009, 0.012, 0.004, mats.tabPurple, [0, 0.01, 0.0108], 0.001);
    s.cyl(0.0068, 0.008, mats.rubber, [0, 0.0215, 0], 'y', 14);
    s.tube(
      [
        [0, 0.023, 0],
        [0.001, 0.036, -0.003],
        [0.01, 0.044, -0.016],
        [0.022, 0.05, -0.03],
      ],
      0.0042,
      mats.rubber,
      18,
      8,
    );
    plugObj.add(s.group('valvePlug'));
  }
  face.add(plugObj);
  handle(parts, 'timing.valvePlug', plugObj, {
    anchor: [0, 0.012, 0.012],
    dir: [-0.82, 0.52, 0.24],
    distance: 0.38,
    remove: [0.004, 0.03, 0.012],
    keepVisible: true,
  });
  {
    // rest of the lead, running back to the harness
    const s = new Sculpt();
    const [u, v] = [WP.x + VALVE[0] + 0.022, WP.y + VALVE[1] + 0.0715];
    s.tube(
      [
        [u, v, -0.088],
        [u + 0.002, v + 0.012, -0.1],
      ],
      0.0042,
      mats.rubber,
      6,
      8,
    );
    face.add(s.group());
  }

  // -------------------------------------------------------------------------
  // Belt
  // -------------------------------------------------------------------------
  const belt = buildBelt(face, parts, shared);

  return {
    crankRot,
    setCrank(degrees) {
      const t = rad(degrees);
      crankRot.rotation.z = -t;
      camRot.rotation.z = -t / 2;
      hppRot.rotation.z = (-t * CRANK.r) / HPP.r;
      lower.rotor.rotation.z = (t * CRANK.r) / LOWER.r;
      upper.rotor.rotation.z = (t * CRANK.r) / UPPER.r;
      tensRotor.rotation.z = (t * CRANK.r) / TENS.r;
      pumpRotor.rotation.z = (t * CRANK.r) / WP.r;
      belt.setTravel(-t * CRANK.r);
    },
    setAdjustment(value) {
      // Only the toothed discs move in the available play. The drive dogs,
      // locking pins, screws and shaft centres must not follow the rim.
      const offset = -THREE.MathUtils.clamp(value, 0, 1) * 0.0043;
      camFloat.rotation.z = offset / CAM.r;
      hppFloat.rotation.z = offset / HPP.r;
      belt.setAdjustment(offset);
    },
    setPointer(value) {
      const a = THREE.MathUtils.clamp(value, -1, 1) * 0.27;
      needle.rotation.z = a;
      eccentric.rotation.z = -THREE.MathUtils.clamp(value, -1, 1) * 0.53;
      tensionHandle.anchor.set(socketAt[0], socketAt[1], 0.0215).applyQuaternion(eccentric.quaternion);
    },
    setBeltProgress(progress) {
      belt.setLaid(progress);
    },
  };
}
