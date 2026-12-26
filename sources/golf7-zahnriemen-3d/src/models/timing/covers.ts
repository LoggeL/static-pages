/** Upper and lower timing belt covers with their spring clips and screws. Face coordinates. */
import * as THREE from 'three';
import type { PartHandle } from '../../core/types';
import { CAM, HPP, LOWER, W_BLOCK, WP } from './dims';
import { screw } from './fasteners';
import type { Mats } from './mats';
import { circle, extrudeG, handle, label, polyShape, rad, ringShape, roundPoly, Sculpt, v3, type V3 } from './util';

type P = [number, number];

const COVER_BACK = -0.022;
const LOWER_FRONT = 0.0315;
const UPPER_FRONT = 0.0325;
const PLATE = 0.0032;
const SEAM = 0.211;

/** Seat of the G505 pipe screw on the upper cover (face u, v, w of the holder tab). */
export const PIPE_SCREW: V3 = [0.008, 0.425, 0.0415];

/** Band of constant width running inside an open polyline: the side wall of a cover. */
function band(line: P[], width: number): THREE.Shape {
  const inner: P[] = line.map((p, i) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    // the polyline runs counter-clockwise: the inside is on its left
    return [p[0] - (dy / len) * width, p[1] + (dx / len) * width];
  });
  return polyShape([...line, ...inner.reverse()]);
}

function rib(s: Sculpt, material: THREE.Material, points: P[], w: number, width = 0.0035, height = 0.0022): void {
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    const len = Math.hypot(bx - ax, by - ay);
    s.box(len + width * 0.8, width, height, material, [(ax + bx) / 2, (ay + by) / 2, w + height / 2 - 0.0003], width * 0.3, [0, 0, Math.atan2(by - ay, bx - ax)]);
  }
}

export function buildCovers(mats: Mats, face: THREE.Group, parts: PartHandle[]): void {
  // -------------------------------------------------------------------------
  // Upper cover: open toward the bottom, notched around the engine support bracket
  // -------------------------------------------------------------------------
  const upperOuter: P[] = [
    [0.207, SEAM + 0.006], [0.207, 0.352], [0.203, 0.363], [0.19, 0.376],
    [0.173, 0.383], [0.115, 0.394], [0.085, 0.407], [0.02, 0.4405],
    [-0.062, 0.464], [-0.095, 0.481], [-0.15, 0.481], [-0.166, 0.476],
    [-0.183, 0.461], [-0.194, 0.443], [-0.197, 0.43], [-0.197, SEAM + 0.03],
  ];
  const upperPlate = roundPoly([
    ...upperOuter,
    // Stepped clearance for the three through-bosses of the support.
    [-0.181, SEAM + 0.017], [-0.112, SEAM], [-0.029, SEAM],
    [-0.028, 0.294], [-0.022, 0.3], [-0.006, 0.3], [0, 0.294],
    [0, 0.243], [0.023, 0.243], [0.029, 0.237], [0.03, SEAM],
    [0.062, SEAM], [0.063, 0.28], [0.068, 0.286],
    [0.087, 0.286], [0.093, 0.28], [0.094, SEAM],
    [0.169, SEAM + 0.003], [0.192, SEAM + 0.004],
  ], 0.004);

  const upperObj = new THREE.Group();
  {
    const s = new Sculpt();
    s.add(extrudeG(upperPlate, UPPER_FRONT, UPPER_FRONT + PLATE, 0.0012), mats.cover);
    s.add(extrudeG(band(upperOuter, 0.0028), COVER_BACK, UPPER_FRONT + 0.001, 0.0006), mats.cover);
    const front = UPPER_FRONT + PLATE;
    // Pressed-in circular beads and stiffening webs.
    for (const w of [CAM, HPP]) {
      s.add(extrudeG(ringShape(w.r + 0.004, w.r - 0.0004), front - 0.0006, front + 0.0022, 0.001, 26),
        mats.coverRib, { at: [w.x, w.y, 0] });
      s.cyl(w.r - 0.0015, 0.0012, mats.cover, [w.x, w.y, front + 0.0002], 'z', 40);
    }
    rib(s, mats.coverRib, [[-0.18, 0.248], [-0.18, 0.407], [-0.157, 0.443]], front);
    rib(s, mats.coverRib, [[-0.16, 0.23], [-0.086, 0.23], [-0.086, 0.276]], front);
    rib(s, mats.coverRib, [[-0.075, 0.426], [-0.042, 0.416], [0.064, 0.386], [0.159, 0.363]], front);
    rib(s, mats.coverRib, [[0.109, 0.235], [0.191, 0.235], [0.191, 0.319]], front);
    rib(s, mats.coverRib, [[0.107, 0.256], [0.123, 0.269]], front);
    rib(s, mats.coverRib, [[0.043, 0.247], [0.043, 0.308], [0.063, 0.329], [0.11, 0.329]], front);
    rib(s, mats.coverRib, [[-0.025, 0.37], [0.073, 0.37]], front);
    // rolled edge
    rib(s, mats.coverRib, upperOuter.map(([x, y]): P => [x * 0.985 + 0.0001, y - (y > 0.36 ? 0.004 : 0)]), front, 0.004, 0.0016);
    // seat of the pressure pipe holder
    s.cyl(0.0105, 0.0035, mats.coverRib, [PIPE_SCREW[0], PIPE_SCREW[1], front + 0.0012], 'z', 20);
    // clip noses
    for (const [u, v, a] of [
      [-0.122, 0.481, 90],
      [0.207, 0.33, 0],
      [-0.197, 0.372, 180],
    ]) {
      const at: V3 = [u + Math.cos(rad(a)) * 0.0015, v + Math.sin(rad(a)) * 0.0015, 0.021];
      s.box(0.006, 0.022, 0.012, mats.coverRib, at, 0.0015, [0, 0, rad(a)]);
    }
    upperObj.add(s.group('upperCover'));
    const text = label(['1.6 TDI'], 0.07, 0.02, { color: '#9aa1ab' });
    text.position.set(0.033, 0.349, front + 0.0006);
    const code = label(['> PP-GF30 <'], 0.05, 0.009, { color: '#767d87' });
    code.position.set(CAM.x, CAM.y + 0.025, front + 0.0011);
    upperObj.add(text, code);
  }
  face.add(upperObj);
  handle(parts, 'timing.upperCover', upperObj, {
    anchor: [0.015, 0.385, UPPER_FRONT + PLATE + 0.001],
    dir: [-0.78, 0.62, 0.06],
    distance: 0.72,
    path: [
      // Slide above the support first, then forward of the crossbar.
      [0, 0.139, 0.001],
      [0.019, 0.164, 0.042],
      [0.07, 0.187, 0.064],
      [0.087, 0.32, 0.078],
    ],
  });

  // -------------------------------------------------------------------------
  // Spring clips: hinge behind the cover, wire reaching over its edge
  // -------------------------------------------------------------------------
  const clips: { u: number; v: number; angle: number; dir: V3; foot: P }[] = [
    { u: -0.122, v: 0.481, angle: 90, dir: [-0.62, 0.78, -0.08], foot: [-0.108, 0.452] },
    { u: 0.207, v: 0.33, angle: 0, dir: [-0.62, 0.62, 0.48], foot: [0.122, 0.316] },
    { u: -0.197, v: 0.372, angle: 180, dir: [-0.64, 0.6, -0.48], foot: [-0.122, 0.362] },
  ];
  const lugs = new Sculpt();
  clips.forEach((c, i) => {
    const nx = Math.cos(rad(c.angle));
    const ny = Math.sin(rad(c.angle));
    const hinge: V3 = [c.u + nx * 0.0085, c.v + ny * 0.0085, -0.029];
    const object = new THREE.Group();
    object.position.set(...hinge);
    // local: X along the hinge pin, Y away from the cover edge, Z out of the engine
    object.rotation.z = rad(c.angle - 90);
    const s = new Sculpt();
    s.cyl(0.0032, 0.026, mats.clip, [0, 0, 0], 'x', 12);
    for (const side of [-1, 1]) {
      s.tube(
        [
          [side * 0.0095, 0, 0],
          [side * 0.0095, 0.0016, 0.03],
          [side * 0.0095, 0.0008, 0.066],
          [side * 0.0095, -0.006, 0.0715],
          [side * 0.0095, -0.017, 0.07],
        ],
        0.0018,
        mats.clip,
        24,
        7,
      );
    }
    // grip plate to lever it open
    s.box(0.022, 0.0036, 0.026, mats.clip, [0, 0.0022, 0.053], 0.0012);
    s.box(0.022, 0.0075, 0.0036, mats.clip, [0, 0.0055, 0.067], 0.0012);
    s.box(0.022, 0.012, 0.0026, mats.clip, [0, -0.0095, 0.0705], 0.001);
    object.add(s.group('clip'));
    face.add(object);
    const home = object.quaternion.clone();
    const turn = new THREE.Quaternion();
    handle(parts, `timing.coverClip${i + 1}`, object, {
      anchor: [0, 0.006, 0.056],
      dir: c.dir,
      distance: 0.4,
      keepVisible: true,
      pose: (t) => {
        turn.setFromAxisAngle(v3(1, 0, 0), -1.82 * t);
        object.quaternion.copy(home).multiply(turn);
      },
    });
    // lug on the engine that carries the hinge
    lugs.box(0.03, 0.009, 0.01, mats.castDark, [hinge[0] - nx * 0.001, hinge[1] - ny * 0.001, -0.036], 0.002, [0, 0, rad(c.angle - 90)]);
    // pressed steel stay from the lug to the cylinder head
    const elbow: V3 = [hinge[0] - nx * 0.007, hinge[1] - ny * 0.007, -0.066];
    lugs.rod([hinge[0] - nx * 0.002, hinge[1] - ny * 0.002, -0.036], elbow, 0.0046, mats.castDark, 8);
    lugs.rod(elbow, [c.foot[0], c.foot[1], -0.083], 0.0046, mats.castDark, 8);
    lugs.cyl(0.0092, 0.007, mats.castDark, [c.foot[0], c.foot[1], -0.0828], 'z', 14);
    lugs.cyl(0.0048, 0.004, mats.zinc, [c.foot[0], c.foot[1], -0.078], 'z', 6);
  });
  face.add(lugs.group('clipLugs'));

  // -------------------------------------------------------------------------
  // Lower cover: open toward the top, hole for the damper hub
  // -------------------------------------------------------------------------
  const lowerLine: P[] = [
    [-0.096, SEAM], [-0.093, 0.188], [-0.087, 0.159], [-0.079, 0.127],
    [-0.067, 0.081], [-0.071, 0.058], [-0.071, 0.043], [-0.066, 0.033],
  ];
  for (let a = 156; a <= 384; a += 6) {
    lowerLine.push([0.069 * Math.cos(rad(a)), 0.069 * Math.sin(rad(a))]);
  }
  lowerLine.push(
    [0.065, 0.042], [0.06, 0.068], [0.059, 0.083], [0.065, 0.105],
    [0.083, 0.135], [0.086, 0.154], [0.09, 0.17], [0.111, 0.183],
    [0.1145, 0.195], [0.1145, SEAM],
  );
  const screws: P[] = [[-0.066, 0.135], [0.102, 0.198], [-0.057, 0.046], [0.05, 0.035]];
  const lowerPlate = polyShape(lowerLine);
  lowerPlate.holes.push(circle(0.037, 0, 0, true));
  for (const [u, v] of screws) lowerPlate.holes.push(circle(0.0045, u, v, true));

  const lowerObj = new THREE.Group();
  {
    const s = new Sculpt();
    s.add(extrudeG(lowerPlate, LOWER_FRONT, LOWER_FRONT + PLATE, 0.0012, 20), mats.cover);
    s.add(extrudeG(band(lowerLine, 0.0028), COVER_BACK, LOWER_FRONT + 0.001, 0.0006), mats.cover);
    const front = LOWER_FRONT + PLATE;
    // The top edge seats against the upper cover. The small nose locates
    // it at the backing plate beside the belt.
    s.box(0.205, 0.0045, 0.0036, mats.coverRib, [0.009, SEAM - 0.0025, front], 0.0012);
    s.box(0.009, 0.014, 0.004, mats.coverRib, [-0.088, SEAM + 0.002, LOWER_FRONT - 0.002], 0.0012);
    s.torus(0.0392, 0.0022, mats.rubber, [0, 0, front], 'z', 56);
    for (const [x, y, ro, ri] of [
      [0, 0, 0.048, 0.0445], [0, 0, 0.056, 0.053],
      [WP.x, WP.y, 0.029, 0.0255], [LOWER.x, LOWER.y, 0.023, 0.0197],
    ]) {
      s.add(extrudeG(ringShape(ro, ri), front - 0.0005, front + 0.0021, 0.0008, 24),
        mats.coverRib, { at: [x, y, 0] });
    }
    rib(s, mats.coverRib, [[-0.063, 0.063], [-0.066, 0.122]], front);
    rib(s, mats.coverRib, [[-0.058, 0.141], [-0.042, 0.167], [-0.039, 0.198]], front);
    rib(s, mats.coverRib, [[0.004, 0.055], [-0.006, 0.106], [0.029, 0.144]], front);
    rib(s, mats.coverRib, [[0.041, 0.056], [0.051, 0.106], [0.061, 0.132]], front);
    rib(s, mats.coverRib, [[0.079, 0.172], [0.099, 0.19]], front);
    const bosses = new Sculpt();
    for (const [u, v] of screws) {
      s.add(extrudeG(ringShape(0.0117, 0.0045), front - 0.0006, front + 0.0014, 0.0006), mats.coverRib, { at: [u, v, 0] });
      bosses.add(extrudeG(ringShape(0.008, 0.0038), W_BLOCK, LOWER_FRONT, 0.0006), mats.castDark, { at: [u, v, 0] });
    }
    face.add(bosses.group('coverBosses'));
    // Breakaway guide slot below the crank opening.
    s.box(0.011, 0.004, 0.0005, mats.screwRecess, [0.009, -0.05, front + 0.0002], 0.0006);
    s.box(0.009, 0.002, 0.0018, mats.coverRib, [0.009, -0.052, front + 0.0004]);
    lowerObj.add(s.group('lowerCover'));
    const code = label(['> PP-GF30 <'], 0.048, 0.009, { color: '#767d87' });
    code.position.set(-0.006, 0.175, front + 0.0004);
    lowerObj.add(code);
  }
  face.add(lowerObj);
  handle(parts, 'timing.lowerCover', lowerObj, {
    anchor: [-0.02, 0.12, LOWER_FRONT + PLATE + 0.001],
    dir: [-0.98, -0.1, 0.16],
    distance: 0.66,
    path: [
      [0, 0, 0.072],
      [0.016, -0.05, 0.072],
      [0.07, -0.12, 0.073],
    ],
  });

  screws.forEach(([u, v], i) => {
    const bolt = screw(mats, { head: 0.0084, height: 0.0058, flange: 0.0104, drive: 'torx', length: 0.022, thread: 0.0036 });
    bolt.group.position.set(u, v, LOWER_FRONT + PLATE + 0.0012);
    face.add(bolt.group);
    handle(parts, `timing.lowerCoverBolt${i + 1}`, bolt.group, {
      anchor: [0, 0, bolt.top],
      dir: [-0.98, v < 0 ? -0.12 : 0.05, 0.14],
      distance: 0.4,
      remove: [0, 0, 0.065],
      spin: true,
    });
  });
}
