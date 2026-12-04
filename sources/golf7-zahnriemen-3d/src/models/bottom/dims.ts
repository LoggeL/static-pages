/**
 * Positions used inside the underside module (car space, metres). Everything derives from
 * core/layout.ts; this file only adds the detail positions the underside needs.
 */
import * as THREE from 'three';
import { ENGINE } from '../../core/layout';

export const CRANK_Y = ENGINE.crankY;
export const CRANK_Z = ENGINE.crankZ;
export const FLANGE_Y = ENGINE.panFlangeY;

/** Outline of the oil pan sealing flange (without the bolt ears). */
export const PAN = {
  /** Flange ring: outer and inner rectangle in X/Z. */
  outer: { x0: -0.517, x1: 0.016, z0: 1.226, z1: 1.494 },
  inner: { x0: -0.491, x1: -0.034, z0: 1.244, z1: 1.476 },
  /** Outer faces of the two end walls of the pan body. */
  wallX0: -0.497,
  wallX1: -0.028,
  /** Wall thickness. */
  wall: 0.006,
  /** Underside of the flange ring; the bolt heads sit here. */
  ringY: 0.342,
} as const;

/** Drain boss face (the plug head sits below this point). */
export const DRAIN = new THREE.Vector3(-0.25, 0.1915, 1.43);
/** Oil level / temperature sender G266 in the floor of the deep part. */
export const SENSOR = new THREE.Vector3(-0.17, 0.2, 1.287);

export const FILTER = {
  x: -0.12,
  z: ENGINE.crankZ + 0.17,
  /** Bottom face of the screw cap. */
  capBottomY: 0.404,
} as const;

/** Oil-belt sprockets: pitch radii. */
export const BELT = {
  crankR: 0.034,
  pumpR: 0.044,
  pitch: 0.009525,
  width: 0.01,
} as const;

// ---------------------------------------------------------------------------
// Bolt positions
// ---------------------------------------------------------------------------

const END_X = -0.505;
const REAR_END_X = -0.006;
const FRONT_Z = 1.502;
const REAR_Z = 1.218;
const SIDE_X = [-0.45, -0.375, -0.29, -0.205, -0.12, -0.044];
const BELT_END_Z = [1.462, 1.397, 1.323, 1.258];

type XZ = [number, number];
const B = BELT_END_Z.map((z): XZ => [END_X, z]);
const F = SIDE_X.map((x): XZ => [x, FRONT_Z]);
const R = SIDE_X.map((x): XZ => [x, REAR_Z]);
const G: XZ[] = [
  [REAR_END_X, 1.41],
  [REAR_END_X, 1.31],
];

/**
 * Oil pan bolts in tightening order 1..18: first the four bolts into the front sealing flange
 * (crosswise), then the long sides from the middle outwards, crosswise, last the gearbox end.
 */
export const SUMP_BOLTS: XZ[] = [
  B[1], B[2], B[0], B[3],
  F[2], R[3], R[2], F[3], F[1], R[4], R[1], F[4], F[0], R[5], R[0], F[5],
  G[0], G[1],
];

/** The three bolts through the pan into the gearbox: axis along X, heads facing -X. */
export const GEARBOX_BOLTS: THREE.Vector3[] = [
  new THREE.Vector3(-0.012, 0.296, 1.262),
  new THREE.Vector3(-0.012, 0.296, 1.36),
  new THREE.Vector3(-0.012, 0.296, 1.458),
];

/** Flange bolts 1..6 as in the repair drawing: 1 lower left (rear), over the top, 6 lower right. */
export const FLANGE_BOLTS: { u: number; v: number }[] = [
  { u: -0.118, v: -0.043 },
  { u: -0.106, v: 0.036 },
  { u: -0.043, v: 0.082 },
  { u: 0.043, v: 0.082 },
  { u: 0.106, v: 0.036 },
  { u: 0.118, v: -0.043 },
];

/** Oil pump bolts (vertical, heads facing down at y = PUMP_BOLT_Y). */
export const PUMP_BOLTS: XZ[] = [
  [-0.425, 1.405],
  [-0.435, 1.261],
  [-0.376, 1.261],
];
export const PUMP_BOLT_Y = 0.297;
/** Which pump bolts run through a dowel sleeve. */
export const DOWEL_AT: XZ[] = [PUMP_BOLTS[0], PUMP_BOLTS[2]];
/** Oil outlet port of the pump (O-ring on the block face). */
export const PUMP_PORT: XZ = [-0.398, 1.302];

/** Main bearing and cylinder positions along the crankshaft. */
export const MAIN_BEARINGS = [-0.396, -0.308, -0.22, -0.132, -0.044];
export const CYLINDERS = [-0.352, -0.264, -0.176, -0.088];
