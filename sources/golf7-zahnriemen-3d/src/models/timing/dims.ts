/**
 * Positions of the timing drive and the auxiliary drive in "face coordinates" (see faceGroup):
 * u toward the nose of the car, v up (both from the crankshaft axis), w out of the engine (car -X)
 * from the plane of the timing belt.
 */
import { createBeltPath, type BeltPulley } from '../../core/belt';
import { ENGINE } from '../../core/layout';

export const PLANE = ENGINE.timingBeltX;
/** Face w of a car x. */
export const wOf = (x: number): number => PLANE - x;
/** Car point of a face point. */
export const car = (u: number, v: number, w: number): [number, number, number] => [PLANE - w, ENGINE.crankY + v, ENGINE.crankZ + u];

/** Block end face. */
export const W_BLOCK = wOf(ENGINE.blockMinX);
/** Plane of the poly-V belt. */
export const W_AUX = wOf(ENGINE.auxBeltX);

export const BELT_TEETH = 145;
/** Belt back above the pitch line, and tooth height below it. */
export const BELT_BACK = 0.0022;
export const BELT_TOOTH = 0.0028;
export const BELT_WIDTH = 0.025;

export interface Wheel extends BeltPulley {
  /** Tooth count of toothed wheels. */
  teeth: number;
}

const wheel = (x: number, y: number, r: number, wrap: 1 | -1, teeth = 0): Wheel => ({ x, y, r, wrap, teeth });

// The centre positions are model estimates, not dimensions for machining.
// The pitch circles and 145-tooth loop determine the fit.
export const BELT_PITCH = 0.009525;
const pitchRadius = (teeth: number): number => (teeth * BELT_PITCH) / (Math.PI * 2);
export const CRANK = wheel(0, 0, pitchRadius(22), 1, 22);
export const WP = wheel(0.055, 0.16, 0.029, -1);
export const HPP = wheel(0.15, 0.295, pitchRadius(22), 1, 22);
export const UPPER = wheel(0.055, 0.322, 0.0275, -1);
export const CAM = wheel(-0.09, 0.346, pitchRadius(44), 1, 44);
export const TENS = wheel(-0.042, 0.239, 0.037, -1);
export const LOWER = wheel(-0.029, 0.106, 0.0196, -1);

/** Belt travel order of createBeltPath (counter-clockwise; the engine runs the other way). */
export const WHEELS: Wheel[] = [CRANK, WP, HPP, UPPER, CAM, TENS, LOWER];

// Fit the centre distances to the specified timing belt without inflating the teeth.
let lo = 0.98;
let hi = 1.02;
for (let i = 0; i < 32; i++) {
  const scale = (lo + hi) / 2;
  const path = createBeltPath(WHEELS.map(w => ({ ...w, x: w.x * scale, y: w.y * scale })));
  if (path.length > BELT_TEETH * BELT_PITCH) hi = scale;
  else lo = scale;
}
for (const w of WHEELS) {
  w.x *= (lo + hi) / 2;
  w.y *= (lo + hi) / 2;
}
export const BELT_PATH = createBeltPath(WHEELS);

/** Outer radius of a smooth wheel running on the belt back. */
export const smoothRadius = (w: Wheel): number => w.r - BELT_BACK - 0.0006;

// Auxiliary (poly-V) drive.
export const AUX_DAMPER = wheel(0, 0, 0.073, 1);
export const AUX_AC = wheel(0.198, -0.059, 0.056, 1);
export const AUX_ALT = wheel(0.191, 0.15, 0.031, 1);
export const AUX_TENS = wheel(0.12, 0.074, 0.034, -1);
export const AUX_PIVOT = { x: 0.093, y: 0.071 };
/** Swing of the tensioner arm when relaxing the belt (radians, about the pivot). */
export const AUX_SWING = 0.6;

export const AUX_BACK = 0.0018;
export const AUX_RIB = 0.0032;

/** Engine support bracket bolts (face u, v). */
export const BRACKET_BOLTS: [number, number][] = [
  [-0.014, 0.284],
  [0.015, 0.227],
  [0.078, 0.271],
];

/** Locking points: where the pins sit at top dead centre (face u, v). */
export const CAM_LOCK = { angle: -149, radius: 0.043 };
export const HPP_LOCK = { angle: 197, radius: 0.042 };
export const TENSION_SOCKET = { angle: 234, radius: 0.0155 };
export const TENSION_PIN = { angle: -44, radius: 0.0157 };
/** Bore of the front sealing flange that takes the pin of T10490 (owned by the bottom module). */
export const CRANK_BORE = { u: 0.004, v: 0.056, w: wOf(-0.505) };

export const onCircle = (cx: number, cy: number, radius: number, degrees: number): [number, number] => {
  const a = (degrees * Math.PI) / 180;
  return [cx + radius * Math.cos(a), cy + radius * Math.sin(a)];
};
