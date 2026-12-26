import * as THREE from 'three';

/**
 * Shared coordinate frame. All modules MUST position their content with these values.
 *
 * Units: metres. Y is up. The car's nose points to +Z.
 * Right-hand side of the car (passenger side in Germany, timing-belt side of the engine) is -X.
 * "Car space" = the group that is raised by the lift. At lift height 0 car space equals world space,
 * with y = 0 on the workshop floor (tyres touch the floor).
 */
export const CAR = {
  noseZ: 2.2,
  tailZ: -2.055,
  halfWidth: 0.9,
  roofY: 1.45,
  frontAxleZ: 1.318,
  rearAxleZ: -1.319,
  trackHalf: 0.775,
  wheelRadius: 0.316,
  tyreWidth: 0.205,
  /** Wheel laid face up beside the trolley, in workshop coordinates. */
  storedWheelX: -1.91,
  storedWheelZ: 1.02,
} as const;

/** Engine placement (transverse EA288, timing drive on the -X side). */
export const ENGINE = {
  /** Crankshaft axis runs parallel to X through (y, z). */
  crankY: 0.42,
  crankZ: 1.36,
  /** Plane (x) of the oil-pump belt, directly on the block face, behind the front sealing flange. */
  oilBeltX: -0.468,
  /** Mid plane of the front crankshaft sealing flange. */
  sealFlangeX: -0.5,
  /** Mid plane of the camshaft timing belt. */
  timingBeltX: -0.545,
  /** Mid plane of the poly-V auxiliary belt and vibration damper. */
  auxBeltX: -0.615,
  /** Cylinder block: x from blockMinX to blockMaxX, y from panFlangeY to deckY, z = crankZ ± halfDepth. */
  blockMinX: -0.46,
  blockMaxX: 0.02,
  halfDepth: 0.13,
  panFlangeY: 0.35,
  deckY: 0.70,
  headTopY: 0.9,
  /** Lowest point of the oil pan. */
  sumpBottomY: 0.2,
  /** Oil/vacuum pump sprocket axis (inside the oil pan). */
  oilPumpY: 0.28,
  oilPumpZ: 1.285,
} as const;

/** Volume reserved for the engine: the car body must not put geometry in here. */
export const ENGINE_BAY_KEEPOUT = {
  min: new THREE.Vector3(-0.68, 0.16, 1.1),
  max: new THREE.Vector3(0.45, 0.945, 1.7),
} as const;

export const LIFT = {
  down: 0,
  /** Wheel at chest height. */
  mid: 0.6,
  /** Standing under the car for the oil pan. */
  up: 1.25,
} as const;

/**
 * "Face frame": a group whose local XY plane is parallel to the timing-drive face.
 * local +X = toward the car's nose (to the right when looking at the engine from the passenger side),
 * local +Y = up, local +Z = out of the engine toward the viewer (car -X).
 * Its origin is on the crankshaft axis, in the plane x = planeX.
 */
export function faceGroup(planeX: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(planeX, ENGINE.crankY, ENGINE.crankZ);
  group.rotation.y = -Math.PI / 2;
  return group;
}
