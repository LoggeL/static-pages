/**
 * Wheels (two-tone alloys with five split spokes: polished face, black flanks) and what sits behind them. Local frame of a corner:
 * origin at the wheel centre, +Z out of the car, +X forward on the right side of the car.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAR } from '../../core/layout';
import { badge } from './details';
import type { CarMaterials } from './materials';
import { add, merge, rod, vec } from './util';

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
  const face: number[] = [];
  const flank: number[] = [];
  const rings: THREE.Vector3[][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = 0.066 + t * (0.205 - 0.066);
    const angle = a0 + (a1 - a0) * t ** 0.8;
    const radial = vec(Math.cos(angle), Math.sin(angle), 0);
    const across = vec(-Math.sin(angle), Math.cos(angle), 0);
    const w = 0.0195 - 0.004 * Math.sin(Math.PI * t) + 0.004 * Math.max(0, t - 0.8) * 5;
    const z = 0.056 + 0.024 * t - 0.007 * Math.sin(Math.PI * t);
    const c = radial.multiplyScalar(r);
    const pt = (side: number, depth: number): THREE.Vector3 =>
      c
        .clone()
        .addScaledVector(across, side * w * 0.5)
        .setZ(z - depth);
    rings.push([pt(-1.05, 0.03), pt(-1, 0.004), pt(-0.6, 0), pt(0.6, 0), pt(1, 0.004), pt(1.05, 0.03)]);
  }
  const tri = (list: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void => {
    list.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < 5; k++) {
      const a = rings[i][k];
      const b = rings[i + 1][k];
      const c = rings[i + 1][k + 1];
      const d = rings[i][k + 1];
      const list = k === 0 || k === 4 ? flank : face;
      tri(list, a, c, d);
      tri(list, a, b, c);
    }
  }
  const make = (positions: number[]): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.computeVertexNormals();
    return g;
  };
  return { face: make(face), flank: make(flank) };
}

interface WheelGeometry {
  tyre: THREE.BufferGeometry;
  alloy: THREE.BufferGeometry;
  black: THREE.BufferGeometry;
  dark: THREE.BufferGeometry;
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
  const tyre = latheCrease(
    [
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
    ],
    44,
  );
  const barrel = latheCrease(
    [
      [0.19, -0.075],
      [0.204, -0.084],
      [0.214, -0.09],
      [0.217, -0.095],
      [0.19, -0.095],
      [0.182, -0.06],
      [0.178, 0.02],
      [0.19, 0.06],
      [0.197, 0.078],
    ],
    56,
    0.8,
  );
  const lip = latheCrease(
    [
      [0.197, 0.078],
      [0.2, 0.088],
      [0.209, 0.0945],
      [0.217, 0.092],
      [0.214, 0.083],
      [0.209, 0.078],
    ],
    56,
    0.8,
  );
  const hub = latheCrease(
    [
      [0.0, 0.058],
      [0.072, 0.058],
      [0.08, 0.052],
      [0.083, 0.032],
      [0.083, 0.012],
      [0.04, 0.012],
    ],
    40,
  );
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
  const dish = latheCrease(
    [
      [0.04, 0.0],
      [0.16, -0.004],
      [0.181, 0.018],
    ],
    40,
  );
  const recesses: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const a = boltAngle(i);
    recesses.push(
      new THREE.CircleGeometry(0.0155, 20).translate(Math.cos(a) * BOLT_CIRCLE, Math.sin(a) * BOLT_CIRCLE, 0.0583),
    );
  }
  cached = { tyre, alloy, black, dark: dish, recess: merge(recesses) };
  return cached;
}

/** A complete wheel without its bolts. */
export function buildWheel(m: CarMaterials): THREE.Group {
  const g = new THREE.Group();
  const geo = wheelGeometry();
  add(g, geo.tyre, m.tyre, 'tyre');
  add(g, geo.alloy, m.wheelFace, 'rim');
  add(g, geo.black, m.wheelBlack, 'rimBlack');
  add(g, geo.dark, m.well, 'rimInside');
  add(g, geo.recess, m.alloyDark, 'boltSeats');
  const cap = latheCrease(
    [
      [0.0, 0.07],
      [0.029, 0.069],
      [0.0325, 0.064],
      [0.033, 0.058],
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
  disc.push(ring(-0.047, -0.038), ring(-0.064, -0.055));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    disc.push(new THREE.BoxGeometry(0.055, 0.006, 0.01).translate(0.105, 0, -0.051).rotateZ(a));
  }
  add(g, merge(disc), m.disc, 'brakeDisc');
  const hat = latheCrease(
    [
      [0.098, -0.038],
      [0.075, -0.037],
      [0.071, -0.006],
      [0.066, -0.002],
      [0.05, -0.002],
    ],
    40,
  );
  add(g, hat, m.discHat, 'discHat');
  const face = [
    latheCrease(
      [
        [0.06, -0.002],
        [0.05, 0.007],
        [0.034, 0.008],
        [0.0325, 0.018],
        [0.027, 0.02],
        [0.0, 0.02],
      ],
      32,
    ),
  ];
  add(g, merge(face), m.steel, 'hubFace');
  const holes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const a = boltAngle(i);
    holes.push(
      new THREE.CircleGeometry(0.0085, 16).translate(Math.cos(a) * BOLT_CIRCLE, Math.sin(a) * BOLT_CIRCLE, 0.0001),
      new THREE.RingGeometry(0.0085, 0.0115, 16).translate(Math.cos(a) * BOLT_CIRCLE, Math.sin(a) * BOLT_CIRCLE, 0.0002),
    );
  }
  add(g, merge(holes), m.gap, 'hubThreads');
  // CV joint nut in the centre
  add(g, new THREE.CylinderGeometry(0.018, 0.018, 0.016, 12).rotateX(Math.PI / 2).translate(0, 0, 0.026), m.darkSteel, 'hubNut');

  if (front) {
    // caliper behind the axle
    const shape = new THREE.Shape();
    const a0 = Math.PI - 0.62;
    const a1 = Math.PI + 0.62;
    shape.absarc(0, 0, R + 0.016, a0, a1, false);
    shape.absarc(0, 0, R - 0.055, a1, a0, true);
    const caliper = new THREE.ExtrudeGeometry(shape, {
      depth: 0.056,
      bevelEnabled: true,
      bevelSize: 0.005,
      bevelThickness: 0.005,
      bevelSegments: 2,
      curveSegments: 14,
    }).translate(0, 0, -0.079);
    add(g, caliper, m.caliper, 'caliper');
    const knuckle: THREE.BufferGeometry[] = [
      new THREE.CylinderGeometry(0.055, 0.062, 0.03, 20).rotateX(Math.PI / 2).translate(0, 0, -0.07),
      rod(vec(0, -0.04, -0.075), vec(0.005, -0.105, -0.085), 0.024),
      rod(vec(0, 0.035, -0.07), vec(-0.02, 0.1, -0.09), 0.022),
    ];
    add(g, merge(knuckle), m.darkSteel, 'knuckle');
    add(g, new THREE.SphereGeometry(0.027, 12, 10).translate(0.005, -0.1, -0.09), m.darkSteel, 'balljoint');
  } else {
    add(g, new THREE.CylinderGeometry(0.062, 0.062, 0.03, 20).rotateX(Math.PI / 2).translate(0, 0, -0.075), m.darkSteel, 'rearCarrier');
    add(g, new THREE.BoxGeometry(0.07, 0.09, 0.05).translate(-0.115, 0.02, -0.052), m.caliper, 'rearCaliper');
  }
  return g;
}

/** Place a corner group: side -1 is the car's right. */
export function atCorner(object: THREE.Object3D, side: 1 | -1, z: number): void {
  object.position.set(side * CAR.trackHalf, CAR.wheelRadius, z);
  object.rotation.set(0, (side * Math.PI) / 2, 0);
}
