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
  // The tread map uses a 205 mm master section. Match the fitted width while
  // retaining the UVs, tyre radius and the face of the rim.
  tyre.scale(1, 1, CAR.tyreWidth / 0.205);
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
  }
  cached = { tyre, alloy, black, recess: merge(recesses) };
  return cached;
}

/** The five bolts are separate handles on the road wheels. */
export function buildWheel(m: CarMaterials): THREE.Group {
  const g = new THREE.Group();
  const geo = wheelGeometry();
  add(g, geo.tyre, m.tyre, 'tyre');
  add(g, geo.alloy, m.wheelFace, 'rim');
  add(g, geo.black, m.wheelBlack, 'rimBlack');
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

/** The lathed tracks are concentric even on the end faces of a vented
 * disc. A one-row shared texture keeps them stable when the camera recedes. */
function frictionRing(disc: THREE.Group, rotor: THREE.BufferGeometry[], radius: number, base: THREE.MeshStandardMaterial): void {
  if (!base.map) {
    const n = 256;
    const pixels = new Uint8Array(4 * n);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const line = 216 + Math.round(14 * Math.sin(i * i * 0.37) + 4 * Math.cos(i * 0.47));
      const lip = t < 0.07 || t > 0.943;
      pixels.set(lip ? [152, 134, 120, 255] : [line, line, line, 255], i * 4);
    }
    const texture = new THREE.DataTexture(pixels, n, 1);
    texture.generateMipmaps = true;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.needsUpdate = true;
    base.map = texture;
    base.roughnessMap = texture;
    base.color.set(0xa6a7a5);
    base.roughness = 0.5;
  }
  const geo = merge(rotor);
  const position = geo.getAttribute('position');
  const uv = new Float32Array(2 * position.count);
  for (let i = 0; i < position.count; i++) {
    uv[i * 2] = (Math.hypot(position.getX(i), position.getY(i)) - 0.074) / (radius - 0.074);
    uv[i * 2 + 1] = 0.5;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  add(disc, geo, base, 'frictionRing');
}

/** A brake assembly in the wheel's local coordinate system. All fasteners point
 * along +Z, on both sides. Only the asymmetric castings turn to face the rear. */
export function buildBrake(m: CarMaterials, front: boolean, side: 1 | -1) {
  const root = new THREE.Group();
  root.name = 'car.brake';
  const unit = (name: string, aft = false): THREE.Group => {
    const group = new THREE.Group();
    group.name = name;
    if (aft && side > 0) group.rotation.z = Math.PI;
    root.add(group);
    return group;
  };
  const disc = unit('brakeDisc');
  const screw = unit('discScrew');
  const axle = unit('hub');
  const centreBolt = unit('hubNut');
  const shield = unit('dustShield', true);
  const caliper = unit('caliper', true);
  const pads = unit('brakePads', true);
  const carrier = unit('brakeCarrier', true);
  const spring = front ? unit('padSpring', true) : null;
  const r = front ? 0.14 : 0.128;
  const back = front ? -0.064 : -0.049;

  // Front vented rotor and solid rear rotor. The bell, its holes and the
  // concentric polishing marks all come off with the disc, not with the hub.
  const ring = (z0: number, z1: number): THREE.BufferGeometry =>
    latheCrease([
      [0.074, z0], [r - 0.002, z0], [r, z0 + 0.002], [r, z1 - 0.002],
      [r - 0.002, z1], [0.074, z1], [0.074, z0],
    ], 56);
  const rotor = [ring(front ? -0.047 : back, -0.038)];
  if (front) {
    rotor.push(ring(back, -0.055));
    for (let i = 0; i < 30; i++) {
      rotor.push(new THREE.BoxGeometry(0.055, 0.005, 0.008).translate(0.105, 0, -0.051).rotateZ(i * Math.PI / 15));
    }
  }
  frictionRing(disc, rotor, r, m.disc);
  const drilled = (radius: number, bore: number, z: number, depth: number): THREE.BufferGeometry => {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, radius, 0, Math.PI * 2, false);
    const hole = (x: number, y: number, size: number): void => {
      const cut = new THREE.Path();
      cut.absarc(x, y, size, 0, 2 * Math.PI, true);
      shape.holes.push(cut);
    };
    hole(0, 0, bore);
    for (let i = 0; i < 5; i++) {
      const a = boltAngle(i);
      hole(Math.cos(a) * BOLT_CIRCLE, Math.sin(a) * BOLT_CIRCLE, 0.0078);
    }
    hole(0, BOLT_CIRCLE, 0.0037);
    return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, z);
  };
  const bell = latheCrease([
    [0.085, -0.0378], [0.081, -0.036], [0.078, -0.007], [0.074, -0.002],
    [0.072, -0.008], [0.074, -0.042], [0.085, -0.042], [0.085, -0.0378],
  ], 48);
  add(disc, merge([bell, drilled(0.074, 0.0296, -0.008, 0.006)]), m.discHat, 'discHat');
  const wear = [0.089, 0.094, r - 0.009, r - 0.005].map(radius =>
    new THREE.RingGeometry(radius, radius + 0.00055, 60).translate(0, 0, -0.0378));
  for (let i = 0; i < 5; i++) {
    const a = boltAngle(i);
    wear.push(new THREE.RingGeometry(0.0078, 0.009, 18).translate(Math.cos(a) * BOLT_CIRCLE, Math.sin(a) * BOLT_CIRCLE, -0.00185));
  }
  add(disc, merge(wear), m.steel, 'wear');
  // Recessed retaining screw, flush with the wheel mounting surface.
  screw.position.set(0, BOLT_CIRCLE, -0.002);
  const screwProfile = latheCrease([
    [0, -0.016], [0.003, -0.016], [0.003, -0.003], [0.0068, -0.0004],
    [0.0068, 0.00025], [0, 0.00025],
  ], 20);
  add(screw, screwProfile, m.zinc, 'screwHead');
  const bit = new THREE.Shape();
  for (let i = 0; i <= 12; i++) {
    const radius = i % 2 ? 0.0018 : 0.0034;
    const a = i * Math.PI / 6;
    if (i === 0) bit.moveTo(radius, 0);
    else bit.lineTo(radius * Math.cos(a), radius * Math.sin(a));
  }
  add(screw, new THREE.ShapeGeometry(bit).translate(0, 0, 0.00035), m.gap, 'torx');

  // Bearing flange with real bores. Only the stationary axle stub is left
  // when the bearing and its twelve-point centre bolt have been pulled.
  const sleeve = latheCrease([
    [0.014, -0.057], [0.041, -0.057], [0.041, -0.02], [0.045, -0.018],
    [0.029, -0.018], [0.029, 0.013], [0.027, 0.015], [0.02, 0.015],
    [0.019, 0.006], [0.014, 0.006], [0.014, -0.057],
  ], 40);
  add(axle, merge([sleeve, drilled(0.070, 0.029, -0.019, 0.011)]), m.steel, 'bearingFlange');
  centreBolt.position.z = 0.006;
  const head = new THREE.Shape();
  for (let i = 0; i <= 24; i++) {
    const radius = i % 2 ? 0.0147 : 0.017;
    const a = i * Math.PI / 12;
    if (i === 0) head.moveTo(radius, 0);
    else head.lineTo(radius * Math.cos(a), radius * Math.sin(a));
  }
  add(centreBolt, merge([
    new THREE.ExtrudeGeometry(head, { depth: 0.011, bevelSize: 0.0006, bevelThickness: 0.0006, bevelSegments: 1 }).translate(0, 0, 0.003),
    rod(vec(0, 0, 0), vec(0, 0, 0.003), 0.0184, 32),
    rod(vec(0, 0, -0.052), vec(0, 0, 0), 0.0078),
  ]), m.darkSteel, 'centreBolt');
  const knuckle = [
    rod(vec(0, 0, -0.086), vec(0, 0, -0.057), 0.058, 24),
    latheCrease([[0.013, -0.058], [0.013, 0.004], [0.008, 0.004], [0.008, -0.058]], 24),
  ];
  if (front) {
    knuckle.push(
      rod(vec(0, -0.04, -0.075), vec(0.005, -0.105, -0.085), 0.024),
      rod(vec(0, 0.035, -0.07), vec(-0.02, 0.1, -0.09), 0.022),
      new THREE.SphereGeometry(0.027, 12, 10).translate(0.005, -0.1, -0.09),
    );
  } else {
    knuckle.push(rod(vec(0, 0, -0.114), vec(0, 0, -0.085), 0.036, 16));
  }
  add(root, merge(knuckle), m.darkSteel, 'knuckle');

  // Sections of an annulus. Casting, inner and outer pad, and carrier
  // surround the disc without intersecting the swept friction surfaces.
  function sector(inner: number, outer: number, z0: number, z1: number, angle: number, centre = Math.PI): THREE.BufferGeometry {
    const path = new THREE.Shape();
    path.absarc(0, 0, outer, centre - angle, centre + angle, false);
    path.absarc(0, 0, inner, centre + angle, centre - angle, true);
    const bevel = Math.min(0.0015, (z1 - z0) * 0.24);
    return new THREE.ExtrudeGeometry(path, {
      depth: z1 - z0 - 2 * bevel, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1,
      curveSegments: angle > 1 ? 24 : 6,
    }).translate(0, 0, z0 + bevel);
  }
  const cheek = r - 0.021;
  const casting = [
    sector(r + 0.006, r + 0.018, back - 0.015, -0.017, 0.45),
    sector(0.092, r + 0.014, -0.027, -0.014, 0.47),
    sector(r + 0.004, r + 0.011, -0.015, -0.0115, 0.365),
    sector(0.094, 0.099, -0.015, -0.011, 0.415),
    sector(0.092, r + 0.014, back - 0.017, back - 0.011, 0.47),
  ];
  for (const sign of [-1, 1]) {
    const y = sign * 0.038;
    casting.push(
      rod(vec(-cheek, y, -0.021), vec(-cheek, y, -0.009), 0.014, 14, 0.0115),
      rod(vec(-0.094, sign * 0.019, -0.014), vec(-cheek, y, -0.014), 0.0045, 8, 0.005),
      rod(vec(-cheek, y, -0.014), vec(-r - 0.006, sign * 0.027, -0.014), 0.004, 8),
    );
  }
  add(caliper, merge(casting), m.caliper, 'caliperCasting');
  add(caliper, merge([-1, 1].flatMap(s => [
    rod(vec(-cheek, s * 0.038, -0.009), vec(-cheek, s * 0.038, -0.007), 0.005, 10),
    new THREE.TorusGeometry(0.008, 0.0007, 4, 12).translate(-cheek, s * 0.038, -0.0087),
  ])), m.darkSteel, 'guideEnds');
  if (spring) {
    const clips = [-1, 1].map(s => tubeGeo([
      vec(-cheek + 0.006, 0, -0.005), vec(-cheek + 0.006, s * 0.017, -0.005),
      vec(-cheek - 0.011, s * 0.03, -0.005), vec(-cheek - 0.014, s * 0.047, -0.01),
      vec(-cheek - 0.009, s * 0.049, -0.02),
    ], 0.0019, 14, 6));
    add(spring, merge(clips), m.zinc, 'padSpring');
  }
  add(pads, merge([
    sector(0.094, r - 0.006, -0.03775, -0.031, 0.41),
    sector(0.094, r - 0.006, back - 0.007, back - 0.00025, 0.41),
  ]), m.darkSteel, 'frictionLining');
  add(pads, merge([
    sector(0.092, r - 0.004, -0.031, -0.028, 0.46),
    sector(0.092, r - 0.004, back - 0.01, back - 0.007, 0.46),
    ...[-1, 1].map(sign => sector(0.099, r - 0.012, -0.029, -0.0275, 0.105, Math.PI + sign * 0.264)),
  ]), m.alloyDark, 'padBacks');
  const arms: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const a = Math.PI + s * 0.59;
    arms.push(
      sector(0.087, r + 0.011, -0.036, -0.022, 0.084, a),
      sector(0.087, r + 0.011, back - 0.017, back - 0.002, 0.084, a),
      sector(r + 0.004, r + 0.013, back - 0.012, -0.024, 0.082, a),
    );
  }
  arms.push(sector(0.081, 0.089, back - 0.017, back - 0.002, 0.64));
  add(carrier, merge(arms), m.alloyDark, 'carrier');
  add(shield, merge([
    sector(0.079, r + 0.002, back - 0.012, back - 0.0105, 2.37, 0),
    sector(r + 0.001, r + 0.003, back - 0.0115, back - 0.003, 2.37, 0),
    sector(r - 0.016, r - 0.013, back - 0.011, back - 0.0075, 2.16, 0),
    ...[-1.85, -0.9, 0, 0.9, 1.85].map(a =>
      sector(0.084, r - 0.023, back - 0.011, back - 0.008, 0.034, a)),
  ]), m.darkSteel, 'splashGuard');

  return { root, disc, screw, axle, centreBolt, shield, caliper, pads, carrier, spring, r };
}

/** Place a corner group: side -1 is the car's right. */
export function atCorner(object: THREE.Object3D, side: 1 | -1, z: number): void {
  object.position.set(side * CAR.trackHalf, CAR.wheelRadius, z);
  object.rotation.set(0, (side * Math.PI) / 2, 0);
}
