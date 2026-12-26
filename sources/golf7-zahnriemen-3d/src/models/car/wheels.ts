/**
 * Wheels (two-tone alloys with five split spokes: polished face, black flanks) and what sits behind them. Local frame of a corner:
 * origin at the wheel centre, +Z out of the car, +X forward on the right side of the car.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAR } from '../../core/layout';
import { badge } from './details';
import type { CarMaterials } from './materials';
import { add, merge, rod, tubeGeo, vec } from './util';
import { tyreSurface } from './tyre';

export const BOLT_CIRCLE = 0.056;
/** z of the bolt head seats on the wheel face. */
export const BOLT_SEAT = 0.0585;
export const boltAngle = (i: number): number => Math.PI / 2 + (i * Math.PI * 2) / 5 + Math.PI / 5;

/** Solid of revolution around local Z that keeps sharp profile corners sharp. */
export function latheCrease(profile: [number, number][], segments: number, crease = 0.55): THREE.BufferGeometry {
  const normals: [number, number][] = [];
  for (let i = 0; i + 1 < profile.length; i++) {
    const dr = profile[i + 1][0] - profile[i][0];
    const dz = profile[i + 1][1] - profile[i][1];
    const len = Math.hypot(dr, dz) || 1;
    normals.push([dz / len, -dr / len]);
  }
  const positions: number[] = [];
  const normal: number[] = [];
  const indices: number[] = [];
  const blend = (i: number, other: number): [number, number] => {
    const a = normals[i];
    const b = normals[other];
    if (!b) return a;
    if (Math.acos(THREE.MathUtils.clamp(a[0] * b[0] + a[1] * b[1], -1, 1)) > crease) return a;
    const n: [number, number] = [a[0] + b[0], a[1] + b[1]];
    const len = Math.hypot(n[0], n[1]) || 1;
    return [n[0] / len, n[1] / len];
  };
  for (let i = 0; i + 1 < profile.length; i++) {
    const base = positions.length / 3;
    const ends: [[number, number], [number, number]][] = [
      [profile[i], blend(i, i - 1)],
      [profile[i + 1], blend(i, i + 1)],
    ];
    for (const [[r, z], [nr, nz]] of ends) {
      for (let k = 0; k <= segments; k++) {
        const a = (k / segments) * Math.PI * 2;
        positions.push(Math.cos(a) * r, Math.sin(a) * r, z);
        normal.push(Math.cos(a) * nr, Math.sin(a) * nr, nz);
      }
    }
    for (let k = 0; k < segments; k++) {
      const a = base + k;
      const b = base + segments + 1 + k;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(indices);
  // face the triangles along their normals
  const p = positions;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
    const u = vec(p[b * 3] - p[a * 3], p[b * 3 + 1] - p[a * 3 + 1], p[b * 3 + 2] - p[a * 3 + 2]);
    const v = vec(p[c * 3] - p[a * 3], p[c * 3 + 1] - p[a * 3 + 1], p[c * 3 + 2] - p[a * 3 + 2]);
    const f = u.cross(v);
    if (f.x * normal[a * 3] + f.y * normal[a * 3 + 1] + f.z * normal[a * 3 + 2] < 0) {
      indices[i + 1] = c;
      indices[i + 2] = b;
    }
  }
  g.setIndex(indices);
  return g;
}

/**
 * One thin spoke from the hub to the rim following a dished line, split into the polished face and
 * the black flanks.
 */
function spoke(a0: number, a1: number): { face: THREE.BufferGeometry; flank: THREE.BufferGeometry } {
  const steps = 7;
  const rings: THREE.Vector3[][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = 0.066 + t * (0.205 - 0.066);
    const angle = a0 + (a1 - a0) * t ** 0.8;
    const radial = vec(Math.cos(angle), Math.sin(angle), 0);
    const across = vec(-Math.sin(angle), Math.cos(angle), 0);
    const w = 0.026 + 0.006 * t - 0.004 * Math.sin(Math.PI * t);
    const z = 0.059 + 0.029 * t - 0.002 * Math.sin(Math.PI * t);
    const c = radial.multiplyScalar(r);
    const pt = (side: number, depth: number): THREE.Vector3 =>
      c
        .clone()
        .addScaledVector(across, side * w * 0.5)
        .setZ(z - depth);
    rings.push([pt(-1.05, 0.03), pt(-1, 0.004), pt(-0.72, 0), pt(0.72, 0), pt(1, 0.004), pt(1.05, 0.03)]);
  }
  // Share vertices along each strip to smooth the curved face. The edges of
  // the bevel stay crisp because adjacent strips have distinct normals.
  const make = (bands: number[]): THREE.BufferGeometry => {
    const positions: number[] = [];
    const indices: number[] = [];
    for (const k of bands) {
      const start = positions.length / 3;
      for (let i = 0; i <= steps; i++) {
        const p = rings[i][k];
        const q = rings[i][(k + 1) % 6];
        positions.push(p.x, p.y, p.z, q.x, q.y, q.z);
        if (i === steps) break;
        const a = start + 2 * i;
        indices.push(a, a + 2, a + 3, a, a + 3, a + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  };
  return { face: make([1, 2, 3]), flank: make([0, 4, 5]) };
}

interface WheelGeometry {
  tyre: THREE.BufferGeometry;
  alloy: THREE.BufferGeometry;
  black: THREE.BufferGeometry;
  hardware: THREE.BufferGeometry;
  recess: THREE.BufferGeometry;
}

let cached: WheelGeometry | null = null;

function wheelGeometry(): WheelGeometry {
  if (cached) return cached;
  const R = CAR.wheelRadius;
  const groove = (z: number): [number, number][] => [
    [R, z - 0.0075],
    [R - 0.0075, z - 0.005],
    [R - 0.0075, z + 0.005],
    [R, z + 0.0075],
  ];
  const profile: [number, number][] = [
    [0.21, -0.086],
    [0.222, -0.097],
    [0.252, -0.1025],
    [0.284, -0.102],
    [0.302, -0.095],
    [0.312, -0.084],
    [R - 0.001, -0.068],
    ...groove(-0.037),
    ...groove(0),
    ...groove(0.037),
    [R - 0.001, 0.068],
    [0.312, 0.084],
    [0.302, 0.095],
    [0.284, 0.102],
    [0.252, 0.1025],
    [0.246, 0.1005],
    [0.226, 0.101],
    [0.222, 0.097],
    [0.21, 0.086],
  ];
  const tyre = latheCrease(profile, 72);
  tyreSurface(tyre, profile, 72);
  // +Z is the outboard face. The inside of the barrel faces the axle.
  const barrel = latheCrease(
    [
      [0.197, 0.081],
      [0.19, 0.06],
      [0.178, 0.02],
      [0.182, -0.06],
      [0.19, -0.095],
      [0.217, -0.095],
      [0.214, -0.09],
      [0.204, -0.084],
      [0.205, 0.078],
    ],
    56,
    0.8,
  );
  const lip = latheCrease(
    [
      [0.209, 0.078],
      [0.214, 0.083],
      [0.217, 0.092],
      [0.213, 0.095],
      [0.206, 0.0945],
      [0.2, 0.088],
      [0.197, 0.078],
    ],
    56,
    0.8,
  );
  // Through holes stay open after the five wheel bolts come out, including on the
  // wheel placed face up on the workshop floor. The bolt pattern matches the hub.
  const centre = new THREE.Shape();
  centre.absarc(0, 0, 0.077, 0, 2 * Math.PI, false);
  const bore = (x: number, y: number, radius: number): void => {
    const hole = new THREE.Path();
    hole.absarc(x, y, radius, 0, 2 * Math.PI, true);
    centre.holes.push(hole);
  };
  bore(0, 0, 0.031);
  for (let i = 0; i < 5; i++) {
    const a = boltAngle(i);
    bore(Math.cos(a) * BOLT_CIRCLE, Math.sin(a) * BOLT_CIRCLE, 0.008);
  }
  const hub = new THREE.ExtrudeGeometry(centre, {
    depth: 0.057, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 1, curveSegments: 10,
  }).translate(0, 0, -0.0005);
  const faces: THREE.BufferGeometry[] = [];
  const flanks: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const a = Math.PI / 2 + (i * Math.PI * 2) / 5;
    // each pair leaves the hub almost together and opens towards the rim
    for (const side of [-1, 1]) {
      const s = spoke(a + side * 0.17, a + side * 0.37);
      faces.push(s.face);
      flanks.push(s.flank);
    }
  }
  const strip = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    const c = g.index ? g.toNonIndexed() : g;
    c.deleteAttribute('uv');
    return c;
  };
  const alloy = mergeGeometries([strip(lip), ...faces.map(strip)]);
  const black = mergeGeometries([strip(barrel), strip(hub), ...flanks.map(strip)]);
  // Leave the spaces between the spokes open to the disc and caliper.
  const fixedBolts: THREE.BufferGeometry[] = [];
  const recesses: THREE.BufferGeometry[] = [
    rod(vec(0.193, 0.036, 0.073), vec(0.181, 0.034, 0.095), 0.0046, 10),
    rod(vec(0.181, 0.034, 0.095), vec(0.178, 0.033, 0.101), 0.0052, 10),
  ];
  for (let i = 0; i < 5; i++) {
    const a = boltAngle(i);
    const x = Math.cos(a) * BOLT_CIRCLE;
    const y = Math.sin(a) * BOLT_CIRCLE;
    recesses.push(
      new THREE.RingGeometry(0.008, 0.0155, 20).translate(x, y, BOLT_SEAT - 0.0002),
      new THREE.TorusGeometry(0.016, 0.0018, 5, 18).translate(x, y, BOLT_SEAT),
    );
    fixedBolts.push(
      new THREE.CylinderGeometry(0.0105, 0.011, 0.012, 6).rotateX(Math.PI / 2).rotateZ(a * 0.41).translate(x, y, BOLT_SEAT + 0.006),
    );
  }
  cached = { tyre, alloy, black, hardware: merge(fixedBolts), recess: merge(recesses) };
  return cached;
}

/** The right front wheel has five independently removable bolts. */
export function buildWheel(m: CarMaterials, fixed = false): THREE.Group {
  const g = new THREE.Group();
  const geo = wheelGeometry();
  add(g, geo.tyre, m.tyre, 'tyre');
  add(g, geo.alloy, m.wheelFace, 'rim');
  add(g, geo.black, m.wheelBlack, 'rimBlack');
  if (fixed) add(g, geo.hardware, m.zinc, 'fixedBolts');
  add(g, geo.recess, m.alloyDark, 'boltSeats');
  const cap = latheCrease(
    [
      [0.033, 0.058],
      [0.0325, 0.064],
      [0.029, 0.069],
      [0.0, 0.07],
    ],
    32,
  );
  add(g, cap, m.wheelBlack, 'hubCap');
  const logo = badge(m, 0.024);
  logo.position.z = 0.0705;
  g.add(logo);
  return g;
}

/** Brake disc, hub, caliper, knuckle and lower arm behind a front wheel (or the rear brake). */
export function buildHub(m: CarMaterials, front: boolean): THREE.Group {
  const g = new THREE.Group();
  g.name = 'car.brake';
  const R = front ? 0.14 : 0.128;
  const disc: THREE.BufferGeometry[] = [];
  const ring = (z0: number, z1: number): THREE.BufferGeometry =>
    latheCrease(
      [
        [0.07, z0],
        [R - 0.002, z0],
        [R, z0 + 0.002],
        [R, z1 - 0.002],
        [R - 0.002, z1],
        [0.07, z1],
      ],
      48,
    );
  if (front) {
    disc.push(ring(-0.047, -0.038), ring(-0.064, -0.055));
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      disc.push(new THREE.BoxGeometry(0.055, 0.006, 0.01).translate(0.105, 0, -0.051).rotateZ(a));
    }
  } else {
    disc.push(ring(-0.049, -0.038));
  }
  add(g, merge(disc), m.disc, 'brakeDisc');
  const hat = latheCrease(
    [
      [0.086, -0.0377],
      [0.075, -0.036],
      [0.071, -0.006],
      [0.066, -0.002],
      [0.034, -0.002],
    ],
    40,
  );
  add(g, hat, m.discHat, 'discHat');
  const face = [
    latheCrease(
      [
        [0.039, -0.002],
        [0.034, -0.001],
        [0.029, 0.003],
        [0.029, 0.013],
        [0.027, 0.015],
        [0.020, 0.015],
        [0.019, 0.006],
        [0.0, 0.006],
      ],
      32,
    ),
  ];

  const holes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const a = boltAngle(i);
    holes.push(
      new THREE.CircleGeometry(0.0076, 16).translate(Math.cos(a) * BOLT_CIRCLE, Math.sin(a) * BOLT_CIRCLE, -0.0018),
    );
    face.push(new THREE.RingGeometry(0.0076, 0.009, 18).translate(Math.cos(a) * BOLT_CIRCLE, Math.sin(a) * BOLT_CIRCLE, -0.0017));
  }
  // Retaining screw between two bolt holes, and concentric wear on the friction surface.
  face.push(new THREE.CircleGeometry(0.0068, 16).translate(0, BOLT_CIRCLE, -0.0017));
  holes.push(new THREE.CircleGeometry(0.0024, 6).translate(0, BOLT_CIRCLE, -0.0015));
  for (const r of [0.089, 0.094, R - 0.009, R - 0.005]) face.push(new THREE.RingGeometry(r, r + 0.00055, 60).translate(0, 0, -0.0378));
  add(g, merge(face), m.steel, 'hubFace');
  add(g, merge(holes), m.gap, 'hubThreads');
  // CV joint nut in the centre
  add(g, new THREE.CylinderGeometry(0.016, 0.018, 0.014, 12).rotateX(Math.PI / 2).translate(0, 0, 0.013), m.darkSteel, 'hubNut');

  if (front) {
    // Two cheeks wrap around the rotor with a bridge outside its swept radius.
    const sector = (inner: number, outer: number, from: number, to: number, angle: number): THREE.BufferGeometry => {
      const outline = new THREE.Shape();
      outline.absarc(0, 0, outer, Math.PI - angle, Math.PI + angle, false);
      outline.absarc(0, 0, inner, Math.PI + angle, Math.PI - angle, true);
      return new THREE.ExtrudeGeometry(outline, {
        depth: to - from - 0.004,
        bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2, curveSegments: 8,
      }).translate(0, 0, from + 0.002);
    };
    const cast: THREE.BufferGeometry[] = [
      sector(R + 0.006, R + 0.018, -0.08, -0.019, 0.47),
      sector(0.093, R + 0.016, -0.033, -0.018, 0.54),
      sector(0.093, R + 0.016, -0.082, -0.069, 0.54),
    ];
    const pad: THREE.BufferGeometry[] = [
      sector(0.095, R - 0.005, -0.038, -0.032, 0.44),
      sector(0.095, R - 0.005, -0.07, -0.064, 0.44),
      new THREE.BoxGeometry(0.044, 0.097, 0.005).translate(-0.113, 0, -0.016),
    ];
    for (const side of [-1, 1]) {
      cast.push(new THREE.CylinderGeometry(0.016, 0.019, 0.017, 14).rotateX(Math.PI / 2).translate(-0.11, side * 0.055, -0.024));
      pad.push(new THREE.CylinderGeometry(0.007, 0.007, 0.008, 6).rotateX(Math.PI / 2).translate(-0.11, side * 0.055, -0.015));
    }
    add(g, merge(cast), m.caliper, 'caliper');
    add(g, merge(pad), m.darkSteel, 'padBack');
    const spring = [-1, 1].map(s => tubeGeo([
      vec(-0.107, 0, -0.01), vec(-0.105, s * 0.019, -0.01), vec(-0.127, s * 0.035, -0.01),
      vec(-0.133, s * 0.048, -0.014), vec(-0.127, s * 0.054, -0.026),
    ], 0.0018, 14, 6));
    add(g, merge(spring), m.zinc, 'padSpring');
    const knuckle: THREE.BufferGeometry[] = [
      new THREE.CylinderGeometry(0.055, 0.062, 0.03, 20).rotateX(Math.PI / 2).translate(0, 0, -0.07),
      rod(vec(0, -0.04, -0.075), vec(0.005, -0.105, -0.085), 0.024),
      rod(vec(0, 0.035, -0.07), vec(-0.02, 0.1, -0.09), 0.022),
    ];
    add(g, merge(knuckle), m.darkSteel, 'knuckle');
    add(g, new THREE.SphereGeometry(0.027, 12, 10).translate(0.005, -0.1, -0.09), m.darkSteel, 'balljoint');
  } else {
    add(g, new THREE.CylinderGeometry(0.062, 0.062, 0.03, 20).rotateX(Math.PI / 2).translate(0, 0, -0.075), m.darkSteel, 'rearCarrier');
    const rear = [
      new THREE.BoxGeometry(0.052, 0.09, 0.016).translate(-0.12, 0.02, -0.03),
      new THREE.BoxGeometry(0.052, 0.09, 0.016).translate(-0.12, 0.02, -0.057),
      new THREE.BoxGeometry(0.014, 0.09, 0.032).translate(-0.139, 0.02, -0.0435),
    ];
    add(g, merge(rear), m.caliper, 'rearCaliper');
  }
  return g;
}

/** Place a corner group: side -1 is the car's right. */
export function atCorner(object: THREE.Object3D, side: 1 | -1, z: number): void {
  object.position.set(side * CAR.trackHalf, CAR.wheelRadius, z);
  object.rotation.set(0, (side * Math.PI) / 2, 0);
  // On both sides the brake caliper and knuckle sit aft of the axle.
  if (object.name === 'car.brake') object.scale.x = -side;
}
