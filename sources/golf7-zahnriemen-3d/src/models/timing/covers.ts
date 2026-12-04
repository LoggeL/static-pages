/** Upper and lower timing belt covers with their spring clips and screws. Face coordinates. */
import * as THREE from 'three';
import type { PartHandle } from '../../core/types';
import { WP } from './dims';
import { screw } from './fasteners';
import type { Mats } from './mats';
import { circle, extrudeG, handle, label, polyShape, rad, ringShape, Sculpt, v3, type V3 } from './util';

type P = [number, number];

const COVER_BACK = -0.022;
const LOWER_FRONT = 0.0315;
const UPPER_FRONT = 0.0325;
const PLATE = 0.0032;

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
    [0.207, 0.282],
    [0.207, 0.352],
    [0.195, 0.383],
    [0.171, 0.397],
    [0.1, 0.409],
    [0.02, 0.4405],
    [-0.062, 0.464],
    [-0.095, 0.481],
    [-0.15, 0.481],
    [-0.179, 0.466],
    [-0.197, 0.43],
    [-0.197, 0.282],
  ];
  const upperPlate = polyShape([
    ...upperOuter,
    // bottom edge with the two notches (counter-clockwise, left to right)
    [-0.033, 0.282],
    [-0.031, 0.301],
    [-0.024, 0.307],
    [-0.008, 0.307],
    [-0.001, 0.301],
    [0.001, 0.282],
    [0.035, 0.282],
    [0.037, 0.309],
    [0.044, 0.315],
    [0.06, 0.315],
    [0.067, 0.309],
    [0.069, 0.282],
  ]);

  const upperObj = new THREE.Group();
  {
    const s = new Sculpt();
    s.add(extrudeG(upperPlate, UPPER_FRONT, UPPER_FRONT + PLATE, 0.0012), mats.cover);
    s.add(extrudeG(band(upperOuter, 0.0028), COVER_BACK, UPPER_FRONT + 0.001, 0.0006), mats.cover);
    const front = UPPER_FRONT + PLATE;
    // embossed domes over the two sprockets and stiffening ribs
    s.add(extrudeG(ringShape(0.058, 0.0535), front - 0.0006, front + 0.0022, 0.001), mats.coverRib, { at: [-0.125, 0.406, 0] });
    s.add(extrudeG(ringShape(0.04, 0.036), front - 0.0006, front + 0.0022, 0.001), mats.coverRib, { at: [0.151, 0.339, 0] });
    rib(s, mats.coverRib, [[-0.176, 0.3], [-0.176, 0.37]], front);
    rib(s, mats.coverRib, [[-0.15, 0.296], [-0.05, 0.296]], front);
    rib(s, mats.coverRib, [[-0.062, 0.435], [0.105, 0.39]], front);
    rib(s, mats.coverRib, [[0.085, 0.3], [0.185, 0.3]], front);
    rib(s, mats.coverRib, [[-0.05, 0.32], [-0.068, 0.37]], front);
    rib(s, mats.coverRib, [[0.095, 0.315], [0.085, 0.37]], front);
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
    text.position.set(0.02, 0.348, front + 0.0004);
    const code = label(['> PP-GF30 <'], 0.05, 0.009, { color: '#767d87' });
    code.position.set(-0.125, 0.4, front + 0.0004);
    upperObj.add(text, code);
  }
  face.add(upperObj);
  handle(parts, 'timing.upperCover', upperObj, {
    anchor: [0.015, 0.385, UPPER_FRONT + PLATE + 0.001],
    dir: [-0.78, 0.62, 0.06],
    distance: 0.72,
    path: [
      [0, 0.07, 0.003],
      [0, 0.22, 0.012],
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
    [-0.073, 0.245],
    [-0.073, 0.004],
    [-0.067, -0.034],
    [-0.04, -0.056],
    [-0.006, -0.062],
    [0.028, -0.06],
    [0.056, -0.048],
    [0.073, -0.022],
    [0.076, 0.02],
    [0.076, 0.245],
  ];
  const lowerPlate = polyShape(lowerLine);
  lowerPlate.holes.push(circle(0.037, 0, 0, true));

  const screws: P[] = [
    [-0.058, 0.224],
    [0.061, 0.224],
    [-0.055, -0.016],
    [0.054, -0.026],
  ];

  const lowerObj = new THREE.Group();
  {
    const s = new Sculpt();
    s.add(extrudeG(lowerPlate, LOWER_FRONT, LOWER_FRONT + PLATE, 0.0012, 20), mats.cover);
    s.add(extrudeG(band(lowerLine, 0.0028), COVER_BACK, LOWER_FRONT + 0.001, 0.0006), mats.cover);
    const front = LOWER_FRONT + PLATE;
    // lips at the open top edge
    s.box(0.149, 0.006, 0.004, mats.coverRib, [0.0015, 0.2425, front + 0.0006], 0.0012);
    // sealing lip around the hub
    s.torus(0.0392, 0.0022, mats.rubber, [0, 0, front], 'z', 56);
    s.add(extrudeG(ringShape(0.048, 0.044), front - 0.0006, front + 0.0022, 0.001), mats.coverRib);
    rib(s, mats.coverRib, [[-0.052, 0.04], [-0.052, 0.19]], front);
    rib(s, mats.coverRib, [[-0.018, 0.06], [-0.045, 0.2]], front);
    rib(s, mats.coverRib, [[0.052, 0.05], [0.052, 0.19]], front);
    rib(s, mats.coverRib, [[-0.052, 0.19], [0.052, 0.19]], front);
    rib(s, mats.coverRib, [[-0.018, 0.06], [0.052, 0.11]], front);
    s.add(extrudeG(ringShape(0.036, 0.0325), front - 0.0006, front + 0.0018, 0.0008), mats.coverRib, { at: [WP.x, WP.y, 0] });
    for (const [u, v] of screws) {
      s.add(extrudeG(ringShape(0.0132, 0.0045), front - 0.0006, front + 0.0014, 0.0006), mats.coverRib, { at: [u, v, 0] });
    }
    lowerObj.add(s.group('lowerCover'));
    const code = label(['> PP-GF30 <'], 0.048, 0.009, { color: '#767d87' });
    code.position.set(0.012, 0.145, front + 0.0004);
    lowerObj.add(code);
  }
  face.add(lowerObj);
  handle(parts, 'timing.lowerCover', lowerObj, {
    anchor: [-0.02, 0.12, LOWER_FRONT + PLATE + 0.001],
    dir: [-0.98, -0.1, 0.16],
    distance: 0.66,
    path: [
      [0, 0, 0.007],
      [0, -0.08, 0.022],
      [0, -0.25, 0.03],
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
