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

export const CRANK = wheel(0, 0, 0.031, 1, 18);
export const WP = wheel(0.025, 0.199, 0.035, -1);
export const HPP = wheel(0.151, 0.339, 0.045, 1, 26);
export const UPPER = wheel(0.047, 0.386, 0.024, -1);
export const CAM = wheel(-0.125, 0.406, 0.062, 1, 36);
export const TENS = wheel(-0.08, 0.322, 0.033, -1);
export const LOWER = wheel(-0.037, 0.124, 0.024, -1);

/** Belt travel order of createBeltPath (counter-clockwise; the engine runs the other way). */
export const WHEELS: Wheel[] = [CRANK, WP, HPP, UPPER, CAM, TENS, LOWER];

// Toothed wheels get exactly the radius that belongs to their tooth count at 145 teeth on the loop.
for (let i = 0; i < 8; i++) {
  const pitch = createBeltPath(WHEELS).length / BELT_TEETH;
  for (const w of WHEELS) if (w.teeth) w.r = (w.teeth * pitch) / (Math.PI * 2);
}

export const BELT_PATH = createBeltPath(WHEELS);
export const BELT_PITCH = BELT_PATH.length / BELT_TEETH;

/** Outer radius of a smooth wheel running on the belt back. */
export const smoothRadius = (w: Wheel): number => w.r - BELT_BACK - 0.0006;

// Auxiliary (poly-V) drive.
export const AUX_DAMPER = wheel(0, 0, 0.073, 1);
export const AUX_AC = wheel(0.19, -0.02, 0.056, 1);
export const AUX_ALT = wheel(0.187, 0.172, 0.031, 1);
export const AUX_TENS = wheel(0.076, 0.106, 0.031, -1);
export const AUX_PIVOT = { x: 0.116, y: 0.128 };
/** Swing of the tensioner arm when relaxing the belt (radians, about the pivot). */
export const AUX_SWING = -0.4;

export const AUX_BACK = 0.0018;
export const AUX_RIB = 0.0032;

/** Engine support bracket bolts (face u, v). */
export const BRACKET_BOLTS: [number, number][] = [
  [-0.016, 0.29],
  [0.052, 0.298],
  [0.012, 0.262],
];

/** Locking points: where the pins sit at top dead centre (face u, v). */
export const CAM_LOCK = { angle: -120, radius: 0.037 };
export const HPP_LOCK = { angle: -90, radius: 0.026 };
/** Bore of the front sealing flange that takes the pin of T10490 (owned by the bottom module). */
export const CRANK_BORE = { u: 0.045, v: 0.045, w: wOf(-0.505) };

export const onCircle = (cx: number, cy: number, radius: number, degrees: number): [number, number] => {
  const a = (degrees * Math.PI) / 180;
  return [cx + radius * Math.cos(a), cy + radius * Math.sin(a)];
};
