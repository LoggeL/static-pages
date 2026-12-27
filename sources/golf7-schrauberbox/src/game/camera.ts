/**
 * Orbit camera with smooth fly-tos. It keeps above the floor and outside the engine, follows the car
 * on the lift and puts what it looks at into the middle of the area that the UI leaves free.
 */
import * as THREE from 'three';
import { CAR, ENGINE } from '../core/layout';
import type { CameraPreset } from '../core/types';
import { WHEELS } from '../models/timing/dims';

export const MIN_DISTANCE = 0.16;
export const MAX_DISTANCE = 11;
export const FLOOR_CLEARANCE = 0.08;
const POLE = 0.06;
// Workshop clearance inside the lockers and shelves along the walls and below the ducts.
const ROOM_MIN = new THREE.Vector3(-4.65, 0, -4.05);
const ROOM_MAX = new THREE.Vector3(3.08, 3.3, 4.96);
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
  /** A full-car shot fits the available screen with its lens, inside the workshop walls. */
  overview?: boolean;
  /** A dedicated interior shot, reached by a cut instead of flying through the windscreen. */
  cabin?: boolean;
  /** Re-fit a fixed composition when the task sheet or viewport changes. */
  work?: 'timing' | 'auxiliary' | 'wheel';
  zoom?: number;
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

// Keep the lens, not the target, out of the solid car. Separate the lower nose from
// the passenger cell so that we can still inspect the engine from directly above.
const BODY = [
  new THREE.Box3(new THREE.Vector3(-CAR.halfWidth, 0.12, CAR.tailZ), new THREE.Vector3(CAR.halfWidth, CAR.roofY, 0.84)),
  new THREE.Box3(new THREE.Vector3(-CAR.halfWidth, 0.11, 0.8), new THREE.Vector3(CAR.halfWidth, 0.96, CAR.noseZ)),
];
for (const x of [-CAR.trackHalf, CAR.trackHalf]) {
  for (const z of [CAR.frontAxleZ, CAR.rearAxleZ]) {
    BODY.push(new THREE.Box3(
      new THREE.Vector3(x - CAR.tyreWidth / 2, 0, z - CAR.wheelRadius),
      new THREE.Vector3(x + CAR.tyreWidth / 2, CAR.wheelRadius * 2, z + CAR.wheelRadius),
    ));
  }
}
const POSTS = [-1.35, 1.35].map((x) =>
  new THREE.Box3(new THREE.Vector3(x - 0.12, 0, -0.17), new THREE.Vector3(x + 0.12, 2.98, 0.17)),
);
for (const box of [...BODY, ...POSTS]) box.expandByScalar(0.035);
const CABIN = new THREE.Box3(new THREE.Vector3(-0.74, 0.29, -1.32), new THREE.Vector3(0.79, 1.32, 0.73));
const DASH = new THREE.Box3(new THREE.Vector3(0.2, 0.5, 0.22), new THREE.Vector3(0.7, 0.89, 0.62));

// The foot of the engine bridge sits above the timing face. A steep view can
// put it almost against the lens, even though a single ray to the bolt is clear.
const BRIDGE_FOOT = new THREE.Box3(new THREE.Vector3(-0.96, 0.88, 1.05), new THREE.Vector3(-0.7, 1.26, 1.36));

/** Find the closest legal radius. Overlapping parts must be treated as one solid:
 * moving out of the nose must not put the camera inside the windscreen. */
function clearRadius(target: THREE.Vector3, dir: THREE.Vector3, distance: number, lift: number): number {
  const local = target.clone();
  local.y -= lift;
  const eye = local.clone().addScaledVector(dir, distance);
  const inBody = BODY.some((box) => box.containsPoint(eye));
  eye.y += lift;
  if (!inBody && !POSTS.some((box) => box.containsPoint(eye))) return distance;

  const ranges: [number, number][] = [];
  for (const box of BODY) {
    const range = slab(local, dir, box.min, box.max);
    if (range) ranges.push(range);
  }
  for (const box of POSTS) {
    const range = slab(target, dir, box.min, box.max);
    if (range) ranges.push(range);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < ranges.length; i++) {
    const near = ranges[i][0];
    let far = ranges[i][1];
    while (i + 1 < ranges.length && ranges[i + 1][0] <= far) far = Math.max(far, ranges[++i][1]);
    if (distance >= near && distance <= far) {
      return near >= MIN_DISTANCE && distance - near < far - distance ? near : far;
    }
  }
  return distance;
}

/** Keep the lens clear of the car, lift and workshop walls, also while the lift is moving. */
export function constrainOrbit(
  target: THREE.Vector3,
  azimuth: number,
  polar: number,
  distance: number,
  lift: number,
  cabin = false,
): { polar: number; distance: number } {
  const d = THREE.MathUtils.clamp(distance, MIN_DISTANCE, MAX_DISTANCE);
  const highest = Math.acos(THREE.MathUtils.clamp((ROOM_MAX.y - target.y) / d, -1, 1));
  const lowest = Math.acos(THREE.MathUtils.clamp((FLOOR_CLEARANCE - target.y) / d, -1, 1));
  const p = THREE.MathUtils.clamp(polar, Math.max(highest, POLE), Math.min(lowest, Math.PI - POLE));
  const dir = directionOf(azimuth, p);
  if (cabin) {
    const local = target.clone();
    local.y -= lift;
    const interval = slab(local, dir, CABIN.min, CABIN.max);
    if (interval && interval[0] <= 0) return { polar: p, distance: Math.max(MIN_DISTANCE, Math.min(d, interval[1])) };
  }
  const wall = slab(target, dir, ROOM_MIN, ROOM_MAX);
  const radius = clearRadius(target, dir, Math.min(d, wall?.[1] ?? d), lift);
  const y = target.y + dir.y * radius;
  if (y >= FLOOR_CLEARANCE - 1e-8 && y <= ROOM_MAX.y + 1e-8) return { polar: p, distance: radius };

  // At the floor, stepping back along a sloped ray can only go underground.
  // Keep the eye on this plane and continue horizontally around any body panels.
  const level = target.clone();
  level.y = THREE.MathUtils.clamp(y, FLOOR_CLEARANCE, ROOM_MAX.y);
  const dy = level.y - target.y;
  directionOf(azimuth, Math.PI / 2, dir);
  const horizontal = clearRadius(level, dir, Math.sin(p) * radius, lift);
  return { polar: Math.atan2(horizontal, dy), distance: Math.hypot(horizontal, dy) };
}

const PRESETS: Record<Exclude<CameraPreset, 'timing'>, { target: [number, number, number]; dir: [number, number, number]; distance: number }> = {
  overview: { target: [0.05, 0.56, 0.78], dir: [-0.38, 0.255, 0.925], distance: 4.5 },
  bay: { target: [-0.12, 0.76, 1.38], dir: [-0.3, 0.84, 0.46], distance: 1.9 },
  wheelArch: { target: [-0.72, 0.46, 1.32], dir: [-0.96, 0.18, 0.2], distance: 1.5 },
  underside: { target: [-0.18, 0.28, 1.28], dir: [-0.34, -0.86, 0.36], distance: 1.5 },
};

const ease = (t: number): number => t * t * (3 - 2 * t);

function clonePose(pose: CameraPose): CameraPose {
  return { ...pose, target: pose.target.clone() };
}

/** Shortest way around the circle from a to b. */
function turn(a: number, b: number): number {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

export class CameraRig {
  /** Slow sweep for the title and finish screens. */
  spin = 0;

  private idlePhase = 0;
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
    this.resizeWorkView();
  }

  setInsets(insets: Insets): void {
    const { left, right, top, bottom } = this.insets;
    if (left === insets.left && right === insets.right && top === insets.top && bottom === insets.bottom) return;
    this.insets = { ...insets };
    this.resizeWorkView();
  }

  private resizeWorkView(): void {
    const work = this.goal.work;
    if (!work) return;
    const pose = work === 'wheel' ? this.wheelWorkView() : this.beltView(work);
    this.goal.distance = pose.distance;
    this.goal.zoom = pose.zoom;
    if (this.tween) this.tween.to = clonePose(this.goal);
  }

  /** Buttons that float on the view: a point under or right next to one does not count as shown. */
  setKeepOut(rects: ScreenRect[]): void {
    this.keepOut = rects;
  }

  /** The part of the viewport not covered by UI, in CSS pixels. */
  freeRect(): { x: number; y: number; width: number; height: number } {
    const { top, right, bottom, left } = this.insets;
    // The title card on shorter phones can legitimately leave just 120 px above it.
    const width = Math.max(this.width * 0.35, this.width - left - right);
    const height = Math.max(this.goal.overview ? Math.min(120, this.height * 0.35) : this.height * 0.35, this.height - top - bottom);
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
    return out.clamp(TARGET_MIN, TARGET_MAX);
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
    this.goal.work = undefined;
    const target = this.worldTarget(this.goal);
    this.goal.target.set(target.x, target.y - this.offsetOf(this.goal), target.z);
    if (!commitAngle) return;
    this.goal.polar = constrainOrbit(target, this.goal.azimuth, this.goal.polar, this.goal.distance, this.lift, this.goal.cabin).polar;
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
    const perPixel = (2 * this.goal.distance * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)) / (this.height * this.camera.zoom);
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
    const real = constrainOrbit(target, this.goal.azimuth, this.goal.polar, before, this.lift, this.goal.cabin).distance;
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
    this.idlePhase = 0;
    // A continuous path between these spaces would pass through the closed body.
    if (instant || Boolean(this.current.cabin) !== Boolean(to.cabin)) {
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
    if (travel < 0.002 && angle < 0.005 && zoom < 0.005) {
      this.current = clonePose(to);
      this.tween = null;
      return;
    }
    const duration = THREE.MathUtils.clamp(0.28 + travel * 0.28 + angle * 0.24 + zoom * 0.19, 0.33, 1.65);
    // pull back a little on long ways so the camera does not plough through the car
    const arc = to.cabin ? 0 : THREE.MathUtils.clamp((travel - 0.2) / Math.max(from.distance, to.distance, 0.5), 0, 0.45);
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
    const nominal = Math.max(...views.map((v) => v.distance));
    const local = center.clone();
    local.y -= this.lift;
    if (dir.x < -0.4 && dir.y > 0.42 && local.y < 0.89 && local.x > -0.67 && local.x < -0.44) {
      const obstruction = slab(local, dir, BRIDGE_FOOT.min, BRIDGE_FOOT.max);
      if (obstruction && obstruction[0] < nominal * this.distanceScale()) {
        // Look along the pulley axis below the bracket, keeping the belt and
        // pointer readable without removing the support from the scene.
        const slope = THREE.MathUtils.clamp((0.84 - local.y) / (local.x + 0.82), 0.08, 0.3);
        dir.set(-1, slope, THREE.MathUtils.clamp(dir.z, -0.1, 0.22)).normalize();
      }
    }
    const { azimuth, polar } = anglesOf(dir);
    let distance = nominal * this.distanceScale();
    if (points.length > 1) {
      // Frame the actual projected width, height and depth instead of treating a
      // row of fasteners like a sphere and multiplying the phone margin twice.
      const free = this.freeRect();
      const right = new THREE.Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
      const up = new THREE.Vector3().crossVectors(dir, right).normalize();
      const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
      const offset = new THREE.Vector3();
      for (const point of points) {
        offset.copy(point).sub(center);
        const horizontal = (Math.abs(offset.dot(right)) + 0.015) / free.width;
        const vertical = (Math.abs(offset.dot(up)) + 0.015) / free.height;
        distance = Math.max(distance, offset.dot(dir) + Math.max(horizontal, vertical) * this.height / (tan * 0.78));
      }
    }
    center.y -= follow ? this.lift : 0;
    const cabin = follow && DASH.containsPoint(center);
    return {
      target: center,
      follow,
      cabin,
      azimuth,
      polar,
      distance: THREE.MathUtils.clamp(distance, MIN_DISTANCE, cabin ? 0.56 : MAX_DISTANCE),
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
    if (!views.every((v) => v.dir.clone().normalize().dot(mean) > 0.45)) return false;
    // A six-screw undertray can fit the screen while each fastener is too far to
    // use. In that case the caller follows the next accessible screw individually.
    const pose = this.framing(points, views, false);
    const { polar, distance } = constrainOrbit(pose.target, pose.azimuth, pose.polar, pose.distance, this.lift);
    const eye = directionOf(pose.azimuth, polar).multiplyScalar(distance).add(pose.target);
    return points.every((point, i) => this.inRange(eye, point, views[i], 0));
  }

  private inRange(eye: THREE.Vector3, point: THREE.Vector3, view: ViewHint, closest: number): boolean {
    const toCamera = eye.clone().sub(point);
    const away = toCamera.length();
    const scale = this.distanceScale();
    // The full-size wheel and the six liner screws are spread across the
    // wheel arch. They stay distinct on a phone even at a wider working distance.
    const limit = view.distance >= 0.6 ? 2.45 : 1.75;
    if (away > Math.max(view.distance * scale * limit, 0.5) || away < Math.min(view.distance * 0.35, MIN_DISTANCE)) return false;
    if (away < view.distance * scale * closest) return false;
    return toCamera.normalize().dot(view.dir.clone().normalize()) >= 0.45;
  }

  /**
   * Is this world point already shown well enough that the camera can stay where it is?
   * `closest` also rejects a close-up: nearer than this share of the usual distance.
   */
  shows(point: THREE.Vector3, view: ViewHint, closest = 0): boolean {
    const pose = this.pose();
    const target = this.worldTarget(pose);
    const { polar, distance } = constrainOrbit(target, pose.azimuth, pose.polar, pose.distance, this.lift, pose.cabin);
    const probe = this.probe;
    probe.position.copy(directionOf(pose.azimuth, polar)).multiplyScalar(distance).add(target);
    probe.lookAt(target);
    probe.updateMatrixWorld(true);
    probe.projectionMatrix.copy(this.camera.projectionMatrix);

    const onDrive = pose.work === 'timing' && Math.abs(point.x - ENGINE.timingBeltX) < 0.06
      && Math.abs(point.z - ENGINE.crankZ) < 0.22 && Math.abs(point.y - this.lift - 0.62) < 0.26;
    if (!onDrive && !this.inRange(probe.position, point, view, closest)) return false;
    const projected = point.clone().project(probe);
    if (projected.z < -1 || projected.z > 1) return false;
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

  /** Observe both the hub and the wheel on the floor, from clear of its carrying path. */
  wheelWorkView(): CameraPose {
    const points: THREE.Vector3[] = [];
    for (const sign of [-1, 1]) {
      const r = sign * CAR.wheelRadius;
      const hubY = this.lift + CAR.wheelRadius;
      points.push(
        new THREE.Vector3(-CAR.trackHalf, hubY + r, CAR.frontAxleZ),
        new THREE.Vector3(-CAR.trackHalf, hubY, CAR.frontAxleZ + r),
        new THREE.Vector3(CAR.storedWheelX + r, CAR.tyreWidth / 2, CAR.storedWheelZ),
        new THREE.Vector3(CAR.storedWheelX, CAR.tyreWidth / 2, CAR.storedWheelZ + r),
      );
    }
    const pose = this.framing(points, [{ dir: new THREE.Vector3(-0.74, 0.39, 0.62), distance: 1.75 }], false);
    // On a phone the dolly would hit the wall behind the trolley. Back up
    // only as far as the aisle allows and fit the rest with the lens.
    const distance = Math.min(pose.distance, 3.65);
    return { ...pose, distance, work: 'wheel', zoom: distance / pose.distance };
  }

  /** Keep all six lay-on points and the outer rim of the cam pulley in one
   * shot. The envelope stays constant as the remaining targets shrink. */
  beltView(belt: 'timing' | 'auxiliary'): CameraPose {
    if (belt === 'auxiliary') {
      // The wheel and liner are back in place when the engine starts.
      // Look through the bonnet opening at the long upper belt span.
      return {
        target: new THREE.Vector3(ENGINE.auxBeltX, 0.55, ENGINE.crankZ + 0.11),
        ...anglesOf(new THREE.Vector3(-0.22, 1, 0.11)),
        distance: 0.555,
        follow: true,
        work: belt,
      };
    }
    const points: THREE.Vector3[] = [];
    for (const { x, y, r } of WHEELS) {
      for (const edge of [-1, 1]) {
        const cy = this.lift + ENGINE.crankY + y;
        const cz = ENGINE.crankZ + x;
        points.push(new THREE.Vector3(ENGINE.timingBeltX, cy + edge * r, cz));
        points.push(new THREE.Vector3(ENGINE.timingBeltX, cy, cz + edge * r));
      }
    }
    const pose = this.framing(points, [{ dir: new THREE.Vector3(-1, 0.16, 0.07), distance: 0.69 }], true);
    return { ...pose, work: belt };
  }

  preset(preset: CameraPreset): CameraPose {
    if (preset === 'timing') return this.beltView('timing');
    const p = PRESETS[preset];
    const dir = new THREE.Vector3(...p.dir);
    const { azimuth, polar } = anglesOf(dir);
    return {
      overview: preset === 'overview',
      target: new THREE.Vector3(...p.target),
      follow: true,
      azimuth,
      polar,
      distance: preset === 'overview' ? p.distance : Math.min(MAX_DISTANCE, p.distance * this.distanceScale()),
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
      if (this.spin && this.goal.overview) {
        // A full revolution repeatedly puts a lift column in front of the Golf. Dolly gently
        // between two clear front three-quarter views, without crossing the control pedestal.
        this.idlePhase += this.spin * dt * 3;
        const [x, , z] = PRESETS.overview.dir;
        const heading = Math.atan2(x, z) - 0.063 * Math.sin(this.idlePhase);
        this.goal.azimuth += turn(this.goal.azimuth, heading);
      }
      const k = 1 - Math.exp(-dt * 20);
      this.current.target.lerp(this.goal.target, k);
      this.current.azimuth += (this.goal.azimuth - this.current.azimuth) * k;
      this.current.polar += (this.goal.polar - this.current.polar) * k;
      this.current.distance += (this.goal.distance - this.current.distance) * k;
    }
    this.applyShift(dt);

    const target = this.worldTarget();
    const { polar, distance } = constrainOrbit(target, this.current.azimuth, this.current.polar, this.current.distance, lift, this.current.cabin);
    this.camera.position.copy(directionOf(this.current.azimuth, polar)).multiplyScalar(distance).add(target);
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();
  }

  /** Move the optical centre into the middle of the free area. */
  private applyShift(dt: number): void {
    const free = this.freeRect();
    // A longer orbit would move the eye into the shelving. Fit the full car, including its
    // mirrors and bumper, by varying the lens for the actual unobstructed width AND height.
    const zoom = this.goal.overview ? Math.min(free.width * 0.99, free.height * 1.28) / this.height : this.goal.zoom ?? 1;
    if (Math.abs(zoom - this.camera.zoom) > 0.0001) {
      this.camera.zoom = !this.shiftReady || Math.abs(zoom - this.camera.zoom) < 0.002
        ? zoom
        : THREE.MathUtils.lerp(this.camera.zoom, zoom, 1 - Math.exp(-dt * 8));
      this.camera.updateProjectionMatrix();
    }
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
