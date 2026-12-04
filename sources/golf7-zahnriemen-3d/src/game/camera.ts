/**
 * Orbit camera with smooth fly-tos. It keeps above the floor and outside the engine, follows the car
 * on the lift and puts what it looks at into the middle of the area that the UI leaves free.
 */
import * as THREE from 'three';
import { ENGINE, ENGINE_BAY_KEEPOUT } from '../core/layout';
import type { CameraPreset } from '../core/types';

export const MIN_DISTANCE = 0.16;
export const MAX_DISTANCE = 11;
export const FLOOR_CLEARANCE = 0.08;
const POLE = 0.06;
/**
 * Where the camera itself may be: inside the workshop (walls at x -5.4..4.1, z -5..5.6) and below
 * the beams and ducts of the ceiling.
 */
const ROOM_MIN = new THREE.Vector3(-5.05, 0, -4.65);
const ROOM_MAX = new THREE.Vector3(3.75, 3.3, 5.25);
/** Allowed range for the point the camera looks at (world). */
const TARGET_MIN = new THREE.Vector3(-2.2, 0.03, -3);
const TARGET_MAX = new THREE.Vector3(2.2, 3, 3);

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** A rectangle on the viewport, in CSS pixels. */
export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface CameraPose {
  /** Looked-at point, relative to the car when `follow` is set, else in the world. */
  target: THREE.Vector3;
  follow: boolean;
  /** Angle around the vertical axis, radians, 0 = camera toward +Z. */
  azimuth: number;
  /** Angle from straight above, radians. */
  polar: number;
  distance: number;
}

export interface ViewHint {
  dir: THREE.Vector3;
  distance: number;
}

export function directionOf(azimuth: number, polar: number, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(Math.sin(polar) * Math.sin(azimuth), Math.cos(polar), Math.sin(polar) * Math.cos(azimuth));
}

export function anglesOf(dir: THREE.Vector3): { azimuth: number; polar: number } {
  const n = dir.clone().normalize();
  const polar = THREE.MathUtils.clamp(Math.acos(THREE.MathUtils.clamp(n.y, -1, 1)), POLE, Math.PI - POLE);
  return { azimuth: Math.atan2(n.x, n.z), polar };
}

/** Distance along the ray at which it enters and leaves the box, or null. */
function slab(origin: THREE.Vector3, dir: THREE.Vector3, min: THREE.Vector3, max: THREE.Vector3): [number, number] | null {
  let enter = -Infinity;
  let exit = Infinity;
  for (const axis of ['x', 'y', 'z'] as const) {
    if (Math.abs(dir[axis]) < 1e-8) {
      if (origin[axis] < min[axis] || origin[axis] > max[axis]) return null;
      continue;
    }
    const a = (min[axis] - origin[axis]) / dir[axis];
    const b = (max[axis] - origin[axis]) / dir[axis];
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
  }
  return exit >= Math.max(enter, 0) ? [enter, exit] : null;
}

/**
 * The angle and distance actually used for a wanted orbit around `target` (world space):
 * never inside the engine block, never below the floor, never outside the room.
 */
export function constrainOrbit(
  target: THREE.Vector3,
  azimuth: number,
  polar: number,
  distance: number,
  lift: number,
): { polar: number; distance: number } {
  let p = THREE.MathUtils.clamp(polar, POLE, Math.PI - POLE);
  let d = THREE.MathUtils.clamp(distance, MIN_DISTANCE, MAX_DISTANCE);
  const min = ENGINE_BAY_KEEPOUT.min.clone();
  const max = ENGINE_BAY_KEEPOUT.max.clone();
  min.y += lift;
  max.y += lift;
  const margin = 0.03;
  const dir = new THREE.Vector3();
  for (let pass = 0; pass < 2; pass++) {
    const hit = slab(target, directionOf(azimuth, p, dir), min, max);
    if (hit && d > hit[0] - margin && d < hit[1] + margin) {
      const nearer = hit[0] - margin;
      const farther = hit[1] + margin;
      d = nearer >= MIN_DISTANCE && d - nearer < farther - d ? nearer : Math.min(farther, MAX_DISTANCE);
    }
    // under the ceiling: look down less steeply rather than coming closer
    const highest = Math.acos(THREE.MathUtils.clamp((ROOM_MAX.y - target.y) / d, -1, 1));
    p = Math.max(p, Math.min(highest, Math.PI / 2));
    const lowest = Math.acos(THREE.MathUtils.clamp((FLOOR_CLEARANCE - target.y) / d, -1, 1));
    p = Math.max(POLE, Math.min(p, lowest));
    const wall = slab(target, directionOf(azimuth, p, dir), ROOM_MIN, ROOM_MAX);
    if (wall && wall[0] <= 0) d = Math.max(MIN_DISTANCE, Math.min(d, wall[1]));
  }
  return { polar: p, distance: d };
}

const PRESETS: Record<CameraPreset, { target: [number, number, number]; dir: [number, number, number]; distance: number }> = {
  overview: { target: [0, 0.7, 0.15], dir: [-0.72, 0.36, 0.62], distance: 5.4 },
  bay: { target: [-0.12, 0.76, 1.38], dir: [-0.3, 0.84, 0.46], distance: 1.9 },
  wheelArch: { target: [-0.72, 0.46, 1.32], dir: [-0.96, 0.18, 0.2], distance: 1.5 },
  underside: { target: [-0.18, 0.28, 1.28], dir: [-0.34, -0.86, 0.36], distance: 1.5 },
  timing: { target: [ENGINE.timingBeltX, 0.6, ENGINE.crankZ], dir: [-0.95, 0.24, 0.2], distance: 0.95 },
};

const ease = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function clonePose(pose: CameraPose): CameraPose {
  return { ...pose, target: pose.target.clone() };
}

/** Shortest way around the circle from a to b. */
function turn(a: number, b: number): number {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

export class CameraRig {
  /** Slow turntable for the title and finish screens, radians per second. */
  spin = 0;

  private goal: CameraPose = { target: new THREE.Vector3(0, 0.7, 0.15), follow: true, azimuth: -0.86, polar: 1.2, distance: 5.4 };
  private current = clonePose(this.goal);
  private tween: { from: CameraPose; to: CameraPose; time: number; duration: number; arc: number } | null = null;
  private width = 1;
  private height = 1;
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private keepOut: ScreenRect[] = [];
  private readonly shift = new THREE.Vector2();
  private shiftReady = false;
  private lift = 0;
  private readonly probe = new THREE.PerspectiveCamera();

  constructor(readonly camera: THREE.PerspectiveCamera) {}

  // ---- viewport ---------------------------------------------------------------

  setViewport(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.shiftReady = false;
  }

  setInsets(insets: Insets): void {
    this.insets = insets;
  }

  /** Buttons that float on the view: a point under or right next to one does not count as shown. */
  setKeepOut(rects: ScreenRect[]): void {
    this.keepOut = rects;
  }

  /** The part of the viewport not covered by UI, in CSS pixels. */
  freeRect(): { x: number; y: number; width: number; height: number } {
    const { top, right, bottom, left } = this.insets;
    // never believe the UI covers (nearly) everything
    const width = Math.max(this.width * 0.35, this.width - left - right);
    const height = Math.max(this.height * 0.35, this.height - top - bottom);
    return {
      x: THREE.MathUtils.clamp(left, 0, this.width - width),
      y: THREE.MathUtils.clamp(top, 0, this.height - height),
      width,
      height,
    };
  }

  /** How much farther than a view's nominal distance the camera has to be on this screen. */
  distanceScale(): number {
    const free = this.freeRect();
    const scale = Math.max(1, (this.height / free.height) ** 0.8, (this.height / free.width) ** 0.8);
    return Math.min(2.3, scale);
  }

  // ---- state ------------------------------------------------------------------

  get moving(): boolean {
    if (this.tween) return true;
    const a = this.current;
    const b = this.goal;
    return (
      a.target.distanceToSquared(b.target) > 1e-6 ||
      Math.abs(a.azimuth - b.azimuth) > 1e-3 ||
      Math.abs(a.polar - b.polar) > 1e-3 ||
      Math.abs(a.distance - b.distance) > 1e-3
    );
  }

  private offsetOf(pose: CameraPose): number {
    return pose.follow ? this.lift : 0;
  }

  worldTarget(pose: CameraPose = this.current, out = new THREE.Vector3()): THREE.Vector3 {
    out.copy(pose.target);
    out.y += this.offsetOf(pose);
    return out;
  }

  /** The pose the camera is heading for (a copy). */
  pose(): CameraPose {
    return clonePose(this.tween ? this.tween.to : this.goal);
  }

  // ---- user input -------------------------------------------------------------

  /** The player takes over: stop any flight or turntable where it is. */
  grab(): void {
    this.spin = 0;
    if (!this.tween) return;
    this.tween = null;
    this.goal = clonePose(this.current);
  }

  /**
   * `commitAngle`: only while orbiting is the floor/ceiling limit written into the goal. Zooming out
   * under the car lifts the view for the moment, and zooming back in brings the old angle back.
   */
  private clampGoal(commitAngle = false): void {
    const target = this.worldTarget(this.goal);
    target.clamp(TARGET_MIN, TARGET_MAX);
    this.goal.target.set(target.x, target.y - this.offsetOf(this.goal), target.z);
    if (!commitAngle) return;
    this.goal.polar = constrainOrbit(target, this.goal.azimuth, this.goal.polar, this.goal.distance, this.lift).polar;
  }

  /** Drag in CSS pixels. */
  orbit(dx: number, dy: number): void {
    this.grab();
    const k = 4.4 / Math.max(480, Math.min(this.width, this.height) * 1.1);
    this.goal.azimuth -= dx * k;
    this.goal.polar = THREE.MathUtils.clamp(this.goal.polar - dy * k, POLE, Math.PI - POLE);
    this.clampGoal(true);
  }

  /** Drag the looked-at point, in CSS pixels. */
  pan(dx: number, dy: number): void {
    this.grab();
    const perPixel = (2 * this.goal.distance * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)) / this.height;
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    this.goal.target.addScaledVector(right, -dx * perPixel).addScaledVector(up, dy * perPixel);
    this.clampGoal();
  }

  /** factor < 1 moves closer. With a screen point, zooming in heads for what is under it. */
  zoom(factor: number, x?: number, y?: number): void {
    this.grab();
    const before = this.goal.distance;
    // when the engine or floor limit holds the camera farther out, start from where it really is
    const target = this.worldTarget(this.goal);
    const real = constrainOrbit(target, this.goal.azimuth, this.goal.polar, before, this.lift).distance;
    const base = factor < 1 && real > before ? before : Math.max(before, real);
    this.goal.distance = THREE.MathUtils.clamp(base * factor, MIN_DISTANCE, MAX_DISTANCE);
    if (factor < 1 && x !== undefined && y !== undefined) {
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1), this.camera);
      const normal = this.camera.getWorldDirection(new THREE.Vector3());
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, target);
      const point = ray.ray.intersectPlane(plane, new THREE.Vector3());
      if (point) {
        const keep = this.goal.distance / base;
        target.lerp(point, 1 - keep);
        this.goal.target.set(target.x, target.y - this.offsetOf(this.goal), target.z);
      }
    }
    this.clampGoal();
  }

  // ---- flights ----------------------------------------------------------------

  flyTo(pose: CameraPose, instant = false): void {
    const to = clonePose(pose);
    // express the starting point in the same frame as the destination
    const shift = this.offsetOf(this.current) - this.offsetOf(to);
    this.current.target.y += shift;
    this.current.follow = to.follow;
    this.goal = clonePose(to);
    this.spin = 0;
    if (instant) {
      this.current = clonePose(to);
      this.tween = null;
      this.shiftReady = false;
      return;
    }
    const from = clonePose(this.current);
    to.azimuth = from.azimuth + turn(from.azimuth, to.azimuth);
    this.goal.azimuth = to.azimuth;
    const travel = from.target.distanceTo(to.target);
    const angle = Math.abs(to.azimuth - from.azimuth) + Math.abs(to.polar - from.polar);
    const zoom = Math.abs(Math.log(to.distance / from.distance));
    const duration = THREE.MathUtils.clamp(0.5 + travel * 0.3 + angle * 0.22 + zoom * 0.2, 0.55, 1.7);
    // pull back a little on long ways so the camera does not plough through the car
    const arc = THREE.MathUtils.clamp((travel - 0.25) / Math.max(from.distance, to.distance, 0.5), 0, 0.7);
    this.tween = { from, to, time: 0, duration, arc };
  }

  /** A pose looking at these world points from the direction their views prefer. */
  framing(points: THREE.Vector3[], views: ViewHint[], follow: boolean): CameraPose {
    const box = new THREE.Box3().setFromPoints(points);
    const center = box.getCenter(new THREE.Vector3());
    const dir = new THREE.Vector3();
    for (const view of views) dir.add(view.dir.clone().normalize());
    if (dir.lengthSq() < 0.04) dir.copy(views[0].dir);
    dir.normalize();
    let spread = 0;
    const offset = new THREE.Vector3();
    for (const point of points) {
      offset.copy(point).sub(center);
      offset.addScaledVector(dir, -offset.dot(dir));
      spread = Math.max(spread, offset.length());
    }
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    const nominal = Math.max(...views.map((v) => v.distance));
    const needed = points.length > 1 ? (spread + 0.06) / (tan * 0.72) : 0;
    const scale = this.distanceScale();
    const { azimuth, polar } = anglesOf(dir);
    center.y -= follow ? this.lift : 0;
    return {
      target: center,
      follow,
      azimuth,
      polar,
      distance: THREE.MathUtils.clamp(Math.max(nominal, needed) * scale, MIN_DISTANCE, MAX_DISTANCE),
    };
  }

  /** Whether several targets can share one shot. */
  fitsTogether(points: THREE.Vector3[], views: ViewHint[]): boolean {
    if (points.length < 2) return true;
    const box = new THREE.Box3().setFromPoints(points);
    if (box.getSize(new THREE.Vector3()).length() > 1.4) return false;
    const mean = new THREE.Vector3();
    for (const view of views) mean.add(view.dir.clone().normalize());
    if (mean.lengthSq() < 0.04) return false;
    mean.normalize();
    return views.every((v) => v.dir.clone().normalize().dot(mean) > 0.45);
  }

  /**
   * Is this world point already shown well enough that the camera can stay where it is?
   * `closest` also rejects a close-up: nearer than this share of the usual distance.
   */
  shows(point: THREE.Vector3, view: ViewHint, closest = 0): boolean {
    const pose = this.pose();
    const target = this.worldTarget(pose);
    const { polar, distance } = constrainOrbit(target, pose.azimuth, pose.polar, pose.distance, this.lift);
    const probe = this.probe;
    probe.position.copy(directionOf(pose.azimuth, polar)).multiplyScalar(distance).add(target);
    probe.lookAt(target);
    probe.updateMatrixWorld(true);
    probe.projectionMatrix.copy(this.camera.projectionMatrix);

    const toCamera = probe.position.clone().sub(point);
    const away = toCamera.length();
    const scale = this.distanceScale();
    if (away > Math.max(view.distance * scale * 1.75, 0.5) || away < Math.min(view.distance * 0.35, MIN_DISTANCE)) return false;
    if (away < view.distance * scale * closest) return false;
    if (toCamera.normalize().dot(view.dir.clone().normalize()) < 0.45) return false;
    const projected = point.clone().project(probe);
    if (projected.z > 1) return false;
    const x = ((projected.x + 1) / 2) * this.width;
    const y = ((1 - projected.y) / 2) * this.height;
    const free = this.freeRect();
    const mx = free.width * 0.09;
    const my = free.height * 0.09;
    if (!(x > free.x + mx && x < free.x + free.width - mx && y > free.y + my && y < free.y + free.height - my)) return false;
    // a finger next to a button hits the button, so keep a thumb's width clear of them
    const pad = 28;
    return !this.keepOut.some((r) => x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad);
  }

  preset(preset: CameraPreset): CameraPose {
    const p = PRESETS[preset];
    const dir = new THREE.Vector3(...p.dir);
    // narrow screens see the car better from more in front, which is also where the room is longest
    const free = this.freeRect();
    if (preset === 'overview' && this.width < this.height && free.width <= this.width) dir.set(-0.45, 0.32, 0.84);
    const { azimuth, polar } = anglesOf(dir);
    return {
      target: new THREE.Vector3(...p.target),
      follow: true,
      azimuth,
      polar,
      distance: Math.min(MAX_DISTANCE, p.distance * this.distanceScale()),
    };
  }

  // ---- per frame --------------------------------------------------------------

  update(dt: number, lift: number): void {
    this.lift = lift;
    if (this.tween) {
      const tween = this.tween;
      tween.time += dt;
      const t = Math.min(1, tween.time / tween.duration);
      const k = ease(t);
      this.current.target.lerpVectors(tween.from.target, tween.to.target, k);
      this.current.azimuth = THREE.MathUtils.lerp(tween.from.azimuth, tween.to.azimuth, k);
      this.current.polar = THREE.MathUtils.lerp(tween.from.polar, tween.to.polar, k);
      this.current.distance =
        tween.from.distance * (tween.to.distance / tween.from.distance) ** k * (1 + tween.arc * Math.sin(Math.PI * k));
      if (t >= 1) {
        this.tween = null;
        this.current = clonePose(this.goal);
      }
    } else {
      if (this.spin) this.goal.azimuth += this.spin * dt;
      const k = 1 - Math.exp(-dt * 20);
      this.current.target.lerp(this.goal.target, k);
      this.current.azimuth += (this.goal.azimuth - this.current.azimuth) * k;
      this.current.polar += (this.goal.polar - this.current.polar) * k;
      this.current.distance += (this.goal.distance - this.current.distance) * k;
    }
    this.applyShift(dt);

    const target = this.worldTarget();
    const { polar, distance } = constrainOrbit(target, this.current.azimuth, this.current.polar, this.current.distance, lift);
    this.camera.position.copy(directionOf(this.current.azimuth, polar)).multiplyScalar(distance).add(target);
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();
  }

  /** Move the optical centre into the middle of the free area. */
  private applyShift(dt: number): void {
    const free = this.freeRect();
    const x = free.x + free.width / 2 - this.width / 2;
    const y = free.y + free.height / 2 - this.height / 2;
    if (!this.shiftReady) {
      this.shift.set(x, y);
    } else if (Math.abs(this.shift.x - x) > 0.25 || Math.abs(this.shift.y - y) > 0.25) {
      const k = 1 - Math.exp(-dt * 8);
      this.shift.x += (x - this.shift.x) * k;
      this.shift.y += (y - this.shift.y) * k;
    } else {
      return;
    }
    this.shiftReady = true;
    if (Math.abs(this.shift.x) < 0.5 && Math.abs(this.shift.y) < 0.5) {
      if (this.camera.view?.enabled) this.camera.clearViewOffset();
    } else {
      this.camera.setViewOffset(this.width, this.height, -this.shift.x, -this.shift.y, this.width, this.height);
    }
  }
}
