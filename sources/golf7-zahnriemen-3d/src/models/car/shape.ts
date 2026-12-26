/**
 * The Golf VII body as functions. Everything is described for the +X half and mirrored.
 *
 * Lower body ("skin"): parameters (u, y). u is an unrolled length coordinate along the plan outline:
 * between the two junctions it equals z, beyond them it runs around the nose (u grows) or the tail
 * (u falls) to the centre line.
 * Top of the nose (hood and fenders): a height field over (z, x).
 * Greenhouse sides: parameters (z, y). Windscreen, roof and rear window: parameters (a, t) with
 * a = 0 on the centre line and a = 1 at the side edge.
 */
import * as THREE from 'three';
import { CAR } from '../../core/layout';
import { clamp, curve, lerp, range, smoothstep, soften, table, unique } from './math';
import type { P2, SurfaceFn } from './surface';

export const FRONT_JOINT = 1.55;
export const REAR_JOINT = -1.65;

export const ARCH = {
  y: 0.318,
  front: 0.374,
  rear: 0.368,
} as const;

// ---------------------------------------------------------------------------
// Plan curves of nose and tail (superellipses) with an arc length table
// ---------------------------------------------------------------------------

interface Cap {
  m: number;
  n: number;
  W: number;
  L: number;
  length: number;
  theta: (s: number) => number;
  arc: (theta: number) => number;
}

function makeCap(m: number, n: number, W: number, L: number): Cap {
  const steps = 4000;
  const ss = new Float64Array(steps + 1);
  const ts = new Float64Array(steps + 1);
  let px = W;
  let pz = 0;
  let s = 0;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * (Math.PI / 2);
    const x = W * Math.max(0, Math.cos(t)) ** (2 / m);
    const z = L * Math.sin(t) ** (2 / n);
    if (i) s += Math.hypot(x - px, z - pz);
    px = x;
    pz = z;
    ss[i] = s;
    ts[i] = t;
  }
  return { m, n, W, L, length: s, theta: table(ss, ts), arc: table(ts, ss) };
}

const NOSE = makeCap(3.7, 2.55, 0.885, 0.62);
const TAIL = makeCap(4.4, 3, 0.868, 0.4);

export const NOSE_LENGTH = NOSE.length;
export const TAIL_LENGTH = TAIL.length;
export const U_MAX = FRONT_JOINT + NOSE.length;
export const U_MIN = REAR_JOINT - TAIL.length;

// ---------------------------------------------------------------------------
// Profiles
// ---------------------------------------------------------------------------

/** Most forward z of the nose per height. */
export const noseZ = soften(
  curve([
    // Golf VII: an upright, blunt face; bonnet edge only slightly behind the bumper
    [0.14, 2.07],
    [0.19, 2.138],
    [0.224, 2.163],
    [0.244, 2.168],
    [0.263, 2.161],
    [0.288, 2.14],
    [0.325, 2.143],
    [0.42, 2.175],
    [0.46, 2.196],
    [0.5, CAR.noseZ],
    [0.58, 2.197],
    [0.65, 2.188],
    [0.71, 2.176],
    [0.76, 2.158],
    [0.8, 2.128],
    [0.84, 2.08],
    [0.92, 1.97],
  ]),
  0.012,
);

/** Most rearward z of the tail per height. */
export const tailZ = soften(
  curve([
    [0.16, -1.9],
    [0.28, -1.935],
    [0.36, -2.005],
    [0.44, -2.043],
    [0.55, CAR.tailZ - 0.002],
    [0.68, -2.048],
    [0.78, -2.028],
    [0.84, -2.02],
    [0.93, -2.024],
    [1.0, -2.008],
    [1.05, -1.983],
    [1.09, -1.953],
    [1.14, -1.905],
  ]),
  0.012,
);

const LOWER_CREASE = 0.39;
export const tornadoY = curve([
  [-2.2, 0.884],
  [-1.6, 0.864],
  [-1.0, 0.842],
  [-0.4, 0.829],
  [0, 0.815],
  [0.8, 0.795],
  [1.4, 0.784],
  [1.8, 0.765],
  [2.3, 0.72],
]);

const sillProfile = curve([
  [0.14, 0.77],
  [0.182, 0.822],
  [0.22, 0.85],
  [0.27, 0.868],
  [0.33, 0.871],
  [LOWER_CREASE, 0.861],
]);
const doorProfile = curve([
  [0, 0.861],
  [0.05, 0.876],
  [0.17, 0.889],
  [0.36, 0.897],
  [0.55, 0.9],
  [0.74, 0.898],
  [0.9, 0.892],
  [1, 0.884],
]);
const shoulderProfile = curve([
  [0, 0.884],
  [0.012, 0.867],
  [0.035, 0.865],
  [0.08, 0.861],
  [0.15, 0.847],
  [0.3, 0.81],
]);

function flare(y: number, z: number, axle: number, radius: number): number {
  const r = Math.hypot(z - axle, y - ARCH.y);
  // the painted ring around the arch
  const d = (r - radius - 0.04) / 0.052;
  return 0.0065 * Math.exp(-d * d) * smoothstep(0.2, 0.34, y);
}

/** Half width of the body side at height y and position z. */
export function sideX(y: number, z: number): number {
  const yt = tornadoY(z);
  let x: number;
  if (y <= LOWER_CREASE) x = sillProfile(y);
  else if (y <= yt) x = doorProfile((y - LOWER_CREASE) / (yt - LOWER_CREASE));
  else x = shoulderProfile(y - yt);
  // The door crease dies into the fender before the headlamp lens. Carrying that
  // sharp edge across the nose kinks the glass and folds the recessed lamp walls.
  const blend = smoothstep(1.75, 1.975, z);
  x = lerp(x, 0.898 - 0.28 * (y - 0.56) ** 2, blend);
  x += flare(y, z, CAR.frontAxleZ, ARCH.front) + flare(y, z, CAR.rearAxleZ, ARCH.rear);
  x -= 0.01 * smoothstep(1.15, 1.75, z) + 0.024 * smoothstep(-1.2, -1.9, z);
  return x;
}

// ---------------------------------------------------------------------------
// Hood and fender tops
// ---------------------------------------------------------------------------

const hoodCentre = soften(
  curve([
    [0.4, 1.052],
    [0.82, 1.032],
    [1.0, 1.021],
    [1.3, 0.998],
    [1.6, 0.96],
    [1.9, 0.895],
    [2.03, 0.847],
    [2.11, 0.805],
    [2.17, 0.757],
  ]),
  0.045,
);

export const hoodCreaseX = (z: number): number => lerp(0.655, 0.43, clamp((z - 0.85) / (2.08 - 0.85), 0, 1));

/** Height of hood / fender top at (x, z). */
export function topY(x: number, z: number): number {
  const ax = Math.abs(x);
  let y = hoodCentre(z) - 0.08 * x * x;
  const shoulder = Math.max(0, ax - 0.7);
  y -= 0.85 * shoulder * shoulder;
  // faded out before the nose part of the top surface starts (z 1.91), which is too coarse for it
  const strength = smoothstep(0.86, 1.1, z) * (1 - smoothstep(1.7, 1.905, z));
  const xl = hoodCreaseX(z);
  const d = Math.abs(ax - xl);
  y += 0.0085 * strength * Math.max(0, 1 - d / (ax < xl ? 0.1 : 0.028));
  // broad, shallow rise between the creases: the dipstick handle of the engine sits right below it
  y += 0.014 * smoothstep(1.05, 1.45, z) * (1 - smoothstep(1.58, 1.92, z)) * (1 - smoothstep(0.34, 0.54, ax));
  return y;
}

export const topPoint: SurfaceFn = (z, x, out) => out.set(x, topY(x, z), z);

const beltY = curve([
  [-2.1, 1.026],
  [-1.82, 1.034],
  [-1.65, 1.042],
  [-1.4, 1.034],
  [-1.1, 1.026],
  [-0.66, 1.01],
  [-0.27, 0.994],
  [0, 0.981],
  [0.46, 0.964],
  [0.9, 0.95],
]);

// ---------------------------------------------------------------------------
// The skin
// ---------------------------------------------------------------------------

const FILLET = 0.045;
const FILLET_ANGLE = THREE.MathUtils.degToRad(73);
export const FILLET_HEIGHT = FILLET * Math.sin(FILLET_ANGLE);
const FILLET_INSET = FILLET * (1 - Math.cos(FILLET_ANGLE));

/** 1 along the doors, fading out toward the middle of the nose and under the C pillar, where it would read as a ledge */
const filletScale = (u: number): number =>
  (1 - 0.92 * smoothstep(FRONT_JOINT + 0.12, FRONT_JOINT + 0.62, u)) * (1 - 0.78 * smoothstep(1.14, 1.5, -u));

function filletInset(y: number, top: number): number {
  const s = y - (top - FILLET_HEIGHT);
  if (s <= 0) return 0;
  const phi = Math.asin(Math.min(1, s / FILLET));
  return FILLET * (1 - Math.cos(phi));
}

/** z of the reference outline at u (exact between the joints). */
export function zAt(u: number): number {
  if (u > FRONT_JOINT) {
    const t = NOSE.theta(u - FRONT_JOINT);
    return FRONT_JOINT + NOSE.L * Math.sin(t) ** (2 / NOSE.n);
  }
  if (u < REAR_JOINT) {
    const t = TAIL.theta(REAR_JOINT - u);
    return REAR_JOINT - TAIL.L * Math.sin(t) ** (2 / TAIL.n);
  }
  return u;
}

function outlinePoint(u: number, y: number, inset: number, out: THREE.Vector3): THREE.Vector3 {
  if (u >= REAR_JOINT && u <= FRONT_JOINT) return out.set(sideX(y, u) - inset, y, u);
  const front = u > FRONT_JOINT;
  const cap = front ? NOSE : TAIL;
  const dir = front ? 1 : -1;
  const joint = front ? FRONT_JOINT : REAR_JOINT;
  const theta = cap.theta(Math.min(cap.length, Math.abs(u - joint)));
  const c = Math.max(0, Math.cos(theta));
  const s = Math.max(0, Math.sin(theta));
  const W = sideX(y, joint + dir * cap.L * s ** (2 / cap.n));
  const L = Math.max(0.05, Math.abs((front ? noseZ(y) : tailZ(y)) - joint));
  let x = W * c ** (2 / cap.m);
  let z = L * s ** (2 / cap.n);
  let gx = (cap.m * c ** (2 - 2 / cap.m)) / W;
  let gz = (cap.n * s ** (2 - 2 / cap.n)) / L;
  const len = Math.hypot(gx, gz) || 1;
  gx /= len;
  gz /= len;
  x -= inset * gx;
  z -= inset * gz;
  return out.set(x, y, joint + dir * z);
}

function computeTop(u: number): number {
  const z = zAt(u);
  if (u < REAR_JOINT) return lerp(beltY(REAR_JOINT), 1.031, smoothstep(0, 0.35, REAR_JOINT - u));
  const cabin = beltY(z);
  if (u <= FRONT_JOINT && z <= 0.66) return cabin;
  const p = new THREE.Vector3();
  let y = 0.85;
  for (let i = 0; i < 6; i++) {
    outlinePoint(u, y, FILLET_INSET * filletScale(u), p);
    y = topY(p.x, p.z);
  }
  return lerp(cabin, y, smoothstep(0.66, 1.06, z));
}

const topTable = (() => {
  const us = range(U_MIN, U_MAX, 0.003);
  return table(us, us.map(computeTop));
})();

/** Upper edge of the skin at u. */
export const skinTop = (u: number): number => topTable(u);

/** Lower edge of the skin at u, including the wheel arches. */
export function skinBottom(u: number): number {
  const z = zAt(u);
  let y = 0.178;
  if (u > FRONT_JOINT) y += 0.022 * smoothstep(0.25, 0.7, u - FRONT_JOINT);
  // the rear bumper starts higher than the sill
  if (z < CAR.rearAxleZ - 0.2) y = lerp(0.262, 0.33, smoothstep(0, 0.36, REAR_JOINT - u));
  for (const [axle, radius] of [
    [CAR.frontAxleZ, ARCH.front],
    [CAR.rearAxleZ, ARCH.rear],
  ] as const) {
    const dz = z - axle;
    if (Math.abs(dz) < radius) y = Math.max(y, ARCH.y + Math.sqrt(radius * radius - dz * dz));
  }
  return y;
}

export const skinPoint: SurfaceFn = (u, y, out) => {
  const uu = clamp(u, U_MIN, U_MAX);
  return outlinePoint(uu, y, filletInset(y, skinTop(uu)) * filletScale(uu), out);
};

/** Outward normal of the skin. */
export function skinNormal(u: number, y: number, out = new THREE.Vector3()): THREE.Vector3 {
  const e = 4e-4;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const du = skinPoint(Math.min(U_MAX, u + e), y, new THREE.Vector3()).sub(
    skinPoint(Math.max(U_MIN, u - e), y, a),
  );
  const dv = skinPoint(u, y + e, new THREE.Vector3()).sub(skinPoint(u, y - e, b));
  // du x dv points inward for a growing u (toward the nose)
  return out.crossVectors(dv, du).normalize();
}

/** Point on the skin, pushed `lift` metres out along the normal. */
export function onSkin(u: number, y: number, lift = 0): THREE.Vector3 {
  const p = skinPoint(u, y, new THREE.Vector3());
  if (lift) p.addScaledVector(skinNormal(u, y), lift);
  return p;
}

export function skinColumns(): number[] {
  const us = range(REAR_JOINT, FRONT_JOINT, 0.085);
  for (const [axle, radius] of [
    [CAR.frontAxleZ, ARCH.front],
    [CAR.rearAxleZ, ARCH.rear],
  ] as const) {
    for (let a = 0; a <= 180; a += 6) us.push(uAtZ(axle + radius * Math.cos(THREE.MathUtils.degToRad(a)), 0.5));
    us.push(uAtZ(axle - radius, 0.5) - 0.0015, uAtZ(axle + radius, 0.5) + 0.0015);
  }
  us.push(...range(FRONT_JOINT, U_MAX, 0.026), ...range(U_MIN, REAR_JOINT, 0.032));
  return unique(us, 0.0012);
}

export function skinRows(u: number): number[] {
  const bottom = skinBottom(u);
  const top = Math.max(skinTop(u), bottom + 0.002);
  const yt = tornadoY(zAt(u));
  const filletStart = Math.max(bottom, top - FILLET_HEIGHT);
  const bounds = [bottom];
  for (const b of [0.24, LOWER_CREASE, LOWER_CREASE + 0.024, yt, yt + 0.014, filletStart]) {
    bounds.push(clamp(b, bounds[bounds.length - 1], filletStart));
  }
  const counts = [3, 3, 1, 8, 1, 3];
  const rows = [bottom];
  for (let i = 0; i < counts.length; i++) {
    for (let k = 1; k <= counts[i]; k++) rows.push(lerp(bounds[i], bounds[i + 1], k / counts[i]));
  }
  for (let k = 1; k <= 5; k++) {
    rows.push(lerp(filletStart, top, Math.sin((FILLET_ANGLE * k) / 5) / Math.sin(FILLET_ANGLE)));
  }
  // Support the bumper's horizontal breaks. Clamp at the arches to keep columns aligned.
  for (const y of [0.224, 0.244, 0.263, 0.273, 0.28, 0.288, 0.325, 0.46, 0.5]) {
    rows.push(u < FRONT_JOINT ? bottom : clamp(y, bottom, top));
  }
  rows.sort((a, b) => a - b);
  return rows;
}

// ---------------------------------------------------------------------------
// Conversions used to describe openings in front view / side view
// ---------------------------------------------------------------------------

/** u of a point on the nose given by its front view position. */
export function uAtX(x: number, y: number): number {
  const W = sideX(y, 2);
  const theta = Math.acos(clamp(x / W, 0, 1) ** (NOSE.m / 2));
  return FRONT_JOINT + NOSE.arc(theta);
}

/** u of a point on the tail given by its rear view position. */
export function uRearAtX(x: number, y: number): number {
  const W = sideX(y, -1.9);
  const theta = Math.acos(clamp(x / W, 0, 1) ** (TAIL.m / 2));
  return REAR_JOINT - TAIL.arc(theta);
}

/** u of a point given by its side view position. */
export function uAtZ(z: number, y: number): number {
  if (z > FRONT_JOINT) {
    const s = clamp((z - FRONT_JOINT) / (noseZ(y) - FRONT_JOINT), 0, 1) ** (NOSE.n / 2);
    return FRONT_JOINT + NOSE.arc(Math.asin(s));
  }
  if (z < REAR_JOINT) {
    const s = clamp((REAR_JOINT - z) / (REAR_JOINT - tailZ(y)), 0, 1) ** (TAIL.n / 2);
    return REAR_JOINT - TAIL.arc(Math.asin(s));
  }
  return z;
}

// ---------------------------------------------------------------------------
// The edge where the skin meets the top surface / greenhouse
// ---------------------------------------------------------------------------

export interface EdgePoint {
  u: number;
  p: THREE.Vector3;
}

export function topEdge(): EdgePoint[] {
  return skinColumns().map((u) => ({ u, p: skinPoint(u, skinTop(u), new THREE.Vector3()) }));
}

const edge = (() => {
  const us = range(U_MIN, U_MAX, 0.006);
  return us.map((u) => skinPoint(u, skinTop(u), new THREE.Vector3()));
})();

const beltByZ = (() => {
  const pts = edge.filter((p) => p.z < 1.12);
  const zs: number[] = [];
  const xs: number[] = [];
  const ys: number[] = [];
  for (const p of pts) {
    if (zs.length && p.z <= zs[zs.length - 1] + 1e-5) continue;
    zs.push(p.z);
    xs.push(p.x);
    ys.push(p.y);
  }
  return { x: table(zs, xs), y: table(zs, ys), zMin: zs[0] };
})();

const tailByX = (() => {
  const pts = edge.filter((p) => p.z < -1.78).sort((a, b) => a.x - b.x);
  const xs: number[] = [];
  const ys: number[] = [];
  const zs: number[] = [];
  for (const p of pts) {
    if (xs.length && p.x <= xs[xs.length - 1] + 1e-5) continue;
    xs.push(p.x);
    ys.push(p.y);
    zs.push(p.z);
  }
  return { y: table(xs, ys), z: table(xs, zs) };
})();

export const beltEdgeX = (z: number): number => beltByZ.x(z);
export const beltEdgeY = (z: number): number => beltByZ.y(z);

// ---------------------------------------------------------------------------
// Greenhouse
// ---------------------------------------------------------------------------

export const GH_FRONT = 1.0;
export const GH_REAR = -1.885;

const roofEdge = curve([
  [-1.92, 1.0],
  [-1.885, 1.032],
  [-1.8, 1.155],
  [-1.7, 1.232],
  [-1.55, 1.33],
  [-1.3, 1.382],
  [-1.0, 1.404],
  [-0.65, 1.416],
  [-0.35, 1.418],
  [-0.1, 1.41],
  [0.02, 1.4],
  [0.15, 1.383],
  [0.29, 1.35],
  [0.47, 1.274],
  [0.66, 1.182],
  [0.8, 1.1],
  [0.91, 1.022],
  [0.99, 0.958],
  [1.06, 0.915],
]);

/** Upper edge of the side windows' surface (A pillar, roof rail, C pillar). */
export const roofEdgeY = (z: number): number => Math.max(roofEdge(z), beltEdgeY(z) + 0.0015);

const ROOF_FILLET = 0.055;
const ROOF_ANGLE = THREE.MathUtils.degToRad(52);

export function ghX(z: number, y: number): number {
  const h = Math.max(0, y - beltEdgeY(z));
  const top = roofEdgeY(z);
  let x = beltEdgeX(z) - 0.34 * h - 0.3 * h * h;
  const full = ROOF_FILLET * Math.sin(ROOF_ANGLE);
  const s = y - (top - full);
  // no rounding where the greenhouse runs out at the pillar bases
  const k = smoothstep(0.03, 0.34, top - beltEdgeY(z));
  if (s > 0 && k > 0) x -= k * ROOF_FILLET * (1 - Math.cos(Math.asin(Math.min(1, s / ROOF_FILLET))));
  return x;
}

export const ghPoint: SurfaceFn = (z, y, out) => out.set(ghX(z, y), y, z);

export function ghColumns(): number[] {
  return unique([...range(GH_REAR, -1.6, 0.036), ...range(-1.6, -0.1, 0.075), ...range(-0.1, GH_FRONT, 0.035)]);
}

export function ghRows(z: number): number[] {
  const lo = beltEdgeY(z);
  const hi = roofEdgeY(z);
  const full = ROOF_FILLET * Math.sin(ROOF_ANGLE);
  const fs = Math.max(lo, hi - full);
  const rows: number[] = [];
  for (let k = 0; k <= 8; k++) rows.push(lerp(lo, fs, k / 8));
  for (let k = 1; k <= 4; k++) rows.push(lerp(fs, hi, Math.sin((ROOF_ANGLE * k) / 4) / Math.sin(ROOF_ANGLE)));
  return rows;
}

const ghTopAt = (z: number): THREE.Vector3 => {
  const y = roofEdgeY(z);
  return new THREE.Vector3(ghX(z, y), y, z);
};

const COWL_CENTRE = { y: 1.012, z: 0.972 };
const HEADER_CENTRE = { y: 1.406, z: 0.2 };
const ROOF_END = { zEdge: -1.55, y: 1.427, z: -1.55 };
const WS_SIDE_START = 0.93;
const WS_SIDE_END = 0.1;

const cowlCorner = ghTopAt(WS_SIDE_START);
const headerCorner = ghTopAt(WS_SIDE_END);
const roofCorner = ghTopAt(ROOF_END.zEdge);
const tailCorner = ghTopAt(GH_REAR);

/** Windscreen base: z on the centre line at x. */
export function cowlZ(x: number): number {
  const a = clamp(Math.abs(x) / cowlCorner.x, 0, 1.15);
  return lerp(COWL_CENTRE.z, cowlCorner.z, a * a);
}

function cowlCurve(a: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(
    cowlCorner.x * a,
    lerp(COWL_CENTRE.y, cowlCorner.y, a * a),
    lerp(COWL_CENTRE.z, cowlCorner.z, a * a),
  );
}

function headerCurve(a: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(
    headerCorner.x * a,
    lerp(HEADER_CENTRE.y, headerCorner.y, a ** 2.4),
    lerp(HEADER_CENTRE.z, headerCorner.z, a * a),
  );
}

function roofEndCurve(a: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(roofCorner.x * a, lerp(ROOF_END.y, roofCorner.y, a ** 2.4), lerp(ROOF_END.z, roofCorner.z, a * a));
}

export const windscreenPoint: SurfaceFn = (a, t, out) => {
  const aa = clamp(a, 0, 1);
  const bottom = cowlCurve(aa, new THREE.Vector3());
  const top = headerCurve(aa, new THREE.Vector3());
  const side = ghTopAt(lerp(WS_SIDE_START, WS_SIDE_END, t));
  const edgeBottom = cowlCurve(1, new THREE.Vector3());
  const edgeTop = headerCurve(1, new THREE.Vector3());
  const w = aa ** 5;
  out.copy(bottom).lerp(top, t);
  out.x += w * (side.x - lerp(edgeBottom.x, edgeTop.x, t));
  out.y += w * (side.y - lerp(edgeBottom.y, edgeTop.y, t));
  out.z += w * (side.z - lerp(edgeBottom.z, edgeTop.z, t));
  const bulge = 0.017 * Math.sin(Math.PI * clamp(t, 0, 1)) * (1 - aa * aa);
  out.y += bulge * 0.89;
  out.z += bulge * 0.45;
  return out;
};

const roofCentre = soften(
  curve([
    [-1.7, 1.408],
    [-1.55, ROOF_END.y],
    [-1.2, 1.446],
    [-0.8, 1.452],
    [-0.4, 1.451],
    [-0.1, 1.443],
    [0.08, 1.428],
    [HEADER_CENTRE.z, HEADER_CENTRE.y],
    [0.4, 1.33],
  ]),
  0.03,
);
const roofCentreStart = roofCentre(HEADER_CENTRE.z);
const roofCentreEnd = roofCentre(ROOF_END.z);

export const roofPoint: SurfaceFn = (a, t, out) => {
  const aa = clamp(a, 0, 1);
  const tt = clamp(t, 0, 1);
  const side = ghTopAt(lerp(WS_SIDE_END, ROOF_END.zEdge, tt));
  const zc = lerp(HEADER_CENTRE.z, ROOF_END.z, tt);
  const yc =
    roofCentre(zc) + lerp(HEADER_CENTRE.y - roofCentreStart, ROOF_END.y - roofCentreEnd, tt);
  const k = aa ** 2.4;
  const groove = -0.0055 * Math.max(0, 1 - Math.abs(aa - 0.84) / 0.035) * smoothstep(0, 0.08, tt) * smoothstep(1, 0.92, tt);
  return out.set(side.x * aa, lerp(yc, side.y, k) + groove, lerp(zc, side.z, aa * aa));
};

export const roofHalfWidthAtEnd = roofCorner.x;
export const roofEndPoint = (a: number): THREE.Vector3 => roofEndCurve(a, new THREE.Vector3());

function tailCurve(a: number, out: THREE.Vector3): THREE.Vector3 {
  const x = tailCorner.x * a;
  return out.set(x, tailByX.y(x), tailByX.z(x));
}

export const rearWindowPoint: SurfaceFn = (a, t, out) => {
  const aa = clamp(a, 0, 1);
  const tt = clamp(t, 0, 1);
  const top = roofEndCurve(aa, new THREE.Vector3());
  const bottom = tailCurve(aa, new THREE.Vector3());
  const side = ghTopAt(lerp(ROOF_END.zEdge, GH_REAR, tt));
  const edgeTop = roofEndCurve(1, new THREE.Vector3());
  const edgeBottom = tailCurve(1, new THREE.Vector3());
  const w = aa ** 6;
  out.copy(top).lerp(bottom, tt);
  out.x += w * (side.x - lerp(edgeTop.x, edgeBottom.x, tt));
  out.y += w * (side.y - lerp(edgeTop.y, edgeBottom.y, tt));
  out.z += w * (side.z - lerp(edgeTop.z, edgeBottom.z, tt));
  const bulge = 0.03 * Math.sin(Math.PI * tt) * (1 - aa ** 4);
  out.y += bulge * 0.66;
  out.z -= bulge * 0.75;
  return out;
};

/** Parameter grid for the three patches: a from 0 to 1, t from 0 to 1. */
export function patchColumns(): number[] {
  return unique([...range(0, 0.7, 0.1), ...range(0.7, 1, 0.043)]);
}

/** Cowl line of the top surface as polygon in (z, x): everything behind it is not hood. */
export function cowlPolygon(forward: number, xFrom = -0.02, xTo = 0.98): P2[] {
  const pts: P2[] = [];
  for (const x of range(xFrom, xTo, 0.05)) pts.push([cowlZ(x) + forward, x]);
  pts.push([0.2, xTo], [0.2, xFrom]);
  return pts;
}
