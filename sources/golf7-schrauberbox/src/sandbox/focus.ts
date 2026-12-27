/** Picking and work views shared by the free workshop and its photo mode. */
import * as THREE from 'three';
import { CAR, ENGINE } from '../core/layout';
import type { Stage } from '../core/types';
import { anglesOf, CameraRig, constrainOrbit, directionOf, type CameraPose } from '../game/camera';
import { fromTheSide, sightPoints } from '../game/clutter';
import { everythingBut, Picker } from '../game/picking';
import { raycastMesh } from '../game/raycast';
import type { SceneWorld } from '../game/world';
import type { FreePart } from './parts';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const DRIVE = ['camSprocket', 'crankSprocket', 'hppSprocket', 'tensioner', 'waterPump', 'lowerIdler', 'upperIdler', 'belt']
  .map(name => 'timing.' + name);
// The right-hand mount and damper bolts span gaps between the pulley centres.
// A ray through the centre alone misses them, leaving isolated bolts in the way.
const DRIVE_OBSTRUCTION = /^timing\.(?:mountBracket|engineMount|(?:bracket|mount)Bolt\d+|damper(?:Bolt\d+)?|(?:upper|lower)Cover(?:Bolt\d+)?|coverClip\d+|aux(?:Belt|Bracket(?:Bolt\d+)?|Tensioner))$/;
const WHEEL = /^car\.wheel([FR])([LR])$/;
const STORED = /^car\.storedWheel([FR][LR])?$/;
const transparent = (m: THREE.Material): boolean => !m.visible || !m.colorWrite || (m.transparent && m.opacity < 0.4);

interface Surface {
  id: string | null;
  distance: number;
  assist: boolean;
}

export class SandboxFocus {
  private readonly ray = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly picker: Picker;
  private readonly hits: THREE.Intersection[] = [];
  private spinAzimuth: number | null = null;
  private readonly faded = new Map<THREE.Object3D, boolean | undefined>();

  constructor(private readonly world: SceneWorld, private readonly rig: CameraRig, private readonly stage: Stage) {
    this.picker = new Picker(world, stage.camera);
  }

  /** Trace actual triangles. A socket hidden behind a panel must never win on screen distance alone. */
  private surface(ids: ReadonlySet<string> | null, ghost: ReadonlySet<THREE.Object3D>): Surface {
    const ray = this.ray;
    const hits = this.hits;
    const previews = this.world.previewIds;
    const answer: Surface = { id: null, distance: Infinity, assist: true };
    const walk = (o: THREE.Object3D, parent: string | null, onCar: boolean): void => {
      if (!o.visible || o.userData.noPick) return;
      const part = o.userData.partId as string | undefined;
      if (ghost.has(o) && !(part && previews.has(part))) return;
      let id = part && (!ids || ids.has(part)) ? part : parent;
      if (!onCar && o.name.startsWith('car.storedWheel')) {
        const parked = STORED.exec(o.name);
        if (parked) {
          const wheel = 'car.wheel' + (parked[1] ?? 'FR');
          if (ids?.has(wheel)) id = wheel;
        }
      }
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.layers.test(ray.layers)) {
        const m = mesh.material;
        if (!(Array.isArray(m) ? m.every(transparent) : transparent(m))) {
          hits.length = 0;
          raycastMesh(ray, mesh, hits);
          for (const hit of hits) {
            if (hit.distance >= answer.distance) continue;
            answer.distance = hit.distance;
            answer.id = id;
            answer.assist = onCar && !o.userData.blockAssist;
            ray.far = hit.distance;
          }
        }
      }
      for (const child of o.children) walk(child, id, onCar);
    };
    for (const root of this.world.roots) walk(root, null, root === this.world.carRoot);
    return answer;
  }

  pick(x: number, y: number, ids: ReadonlySet<string>, ghost: ReadonlySet<THREE.Object3D>, touch: boolean): string | null {
    const { camera, renderer } = this.stage;
    const { clientWidth: width, clientHeight: height } = renderer.domElement;
    if (!ids.size || !width || !height || !(x >= 0 && y >= 0 && x < width && y < height)) return null;
    const at = (px: number, py: number): Surface => {
      this.pointer.set(2 * px / width - 1, 1 - 2 * py / height);
      this.ray.setFromCamera(this.pointer, camera);
      this.ray.near = camera.near;
      this.ray.far = camera.far;
      return this.surface(ids, ghost);
    };
    const hit = at(x, y);
    if (!hit.assist || (hit.id && this.world.radius(hit.id) < 0.07)) return hit.id;
    // Once close enough to work, let a fingertip catch a small visible fastener
    // beside the point of contact. Validate the candidate with a second depth test.
    if (touch || !hit.id) {
      let best = touch ? 12 : 4;
      const p = new THREE.Vector3();
      const near = new THREE.Vector2();
      let candidate: string | null = null;
      for (const id of ids) {
        const handle = this.world.registry.handle(id);
        if (!handle?.object.visible || this.world.radius(id) > 0.1) continue;
        p.copy(handle.anchor).applyMatrix4(handle.object.matrixWorld);
        const d = p.distanceTo(camera.position);
        if (d > 2 || d > hit.distance + 0.04) continue;
        p.project(camera);
        if (Math.abs(p.z) > 1) continue;
        const sx = (1 + p.x) * width / 2;
        const sy = (1 - p.y) * height / 2;
        const offset = Math.hypot(sx - x, sy - y);
        if (offset >= best) continue;
        best = offset;
        candidate = id;
        near.set(sx, sy);
      }
      if (candidate) {
        const centre = at(near.x, near.y);
        if (centre.id === candidate) return candidate;
        // A nut has a hole. A tap centred on the exposed stud should work
        // only if the nut itself is also visible around that same stud.
        if (!hit.id && !centre.id && centre.assist && this.world.registry.def(candidate)?.kind === 'nut') {
          const focal = height * camera.zoom / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
          const r = 0.4 * this.world.radius(candidate) * focal / centre.distance;
          for (const sign of [-1, 1]) {
            if (at(near.x + r * sign, near.y).id === candidate || at(near.x, near.y + r * sign).id === candidate) {
              return candidate;
            }
          }
        }
      }
    }
    return hit.id;
  }

  /** A turntable revolves around the centre of the car, not the last screw inspected. */
  spin(dt: number): void {
    if (dt <= 0) {
      this.spinAzimuth = null;
      return;
    }
    const entering = this.spinAzimuth === null;
    if (entering) this.spinAzimuth = this.rig.pose().azimuth;
    else if (this.rig.moving) return;
    const azimuth = this.spinAzimuth! + dt * 0.225;
    this.spinAzimuth = azimuth;
    const pose: CameraPose = {
      follow: true, target: v(0, 0.61, 0.07 + 0.43 * Math.cos(azimuth)), distance: 4.75,
      azimuth, polar: 1.28,
    };
    const points: THREE.Vector3[] = [];
    // The front of the silhouette is lower than the cabin. A box as high
    // as the roof over the nose would force a needless zoom-out in front.
    for (const sign of [-1, 1]) {
      const x = sign * CAR.halfWidth;
      const y = this.world.liftY;
      points.push(
        v(x, y, CAR.frontAxleZ), v(x, y, CAR.rearAxleZ),
        v(x, y + 0.14, CAR.noseZ), v(x, y + 0.82, CAR.noseZ),
        v(x, y + 0.14, CAR.tailZ), v(x, y + 1.2, CAR.tailZ),
        v(x, y + CAR.roofY, -1.4), v(x, y + CAR.roofY, 0.3),
      );
    }
    for (const id of ['car.hood', 'car.tailgate', 'car.doorFR', 'car.doorFL', 'car.doorRR', 'car.doorRL']) {
      const carrier = id.startsWith('car.door') ? id.replace('door', 'doorCarrier') : id + 'Carrier';
      if (this.world.registry.state(id) !== 'removed' || this.world.registry.state(carrier) === 'removed') continue;
      const anchor = this.world.anchor(id);
      if (anchor) points.push(anchor);
    }
    this.fit(pose, points, 1.3);
    this.rig.flyTo(pose, !entering);
  }

  /** Keep a clear view of both the passenger side and the front bumper, beside the lift post. */
  overview(instant = false): void {
    this.rig.flyTo({
      overview: true, follow: true, target: v(0.055, this.world.registry.state('car.hood') === 'removed' ? 0.8 : 0.63, 0.7),
      ...anglesOf(v(-0.43, 0.36, 0.91)), distance: 4.65,
    }, instant);
  }

  preset(to: 'rear' | 'side' | 'interior', instant = false): void {
    if (to === 'interior') {
      // Look through the upper opening of the wheel at both dials. The
      // radio stays in view to the right, even beside the phone toolbar.
      const target = v(0.24, 0.815, 0.37);
      const dir = v(0.33, 1.01, -0.245).sub(target);
      const widthScale = this.rig.freeRect().width / this.stage.renderer.domElement.clientHeight;
      this.rig.flyTo({
        cabin: true, follow: true, target, ...anglesOf(dir), distance: dir.length(),
        zoom: Math.min(0.735 / this.rig.distanceScale(), 0.77 * widthScale),
      }, instant);
      return;
    }
    if (to === 'rear') {
      this.rig.flyTo({
        overview: true, follow: true, target: v(-0.04, 0.55, -0.39),
        ...anglesOf(v(0.39, 0.28, -0.95)), distance: 4.5,
      }, instant);
      return;
    }
    const lift = this.world.liftY;
    const edges = [CAR.tailZ, CAR.noseZ].flatMap(z => [v(0.9, lift, z), v(0.9, lift + CAR.roofY, z)]);
    const pose = this.rig.framing(edges, [{dir: v(1, 0.29, -0.064), distance: 2.2}], true);
    this.fit(pose, edges);
    this.rig.flyTo(pose, instant);
  }

  /** When the wall limits dolly travel, fit the same silhouette with the lens. */
  private fit(pose: CameraPose, points: THREE.Vector3[], maxZoom = 1): void {
    const target = this.rig.worldTarget(pose);
    const { distance, polar } = constrainOrbit(target, pose.azimuth, pose.polar, pose.distance, this.world.liftY, pose.cabin);
    const dir = directionOf(pose.azimuth, polar);
    const right = v(Math.cos(pose.azimuth), 0, -Math.sin(pose.azimuth));
    const up = new THREE.Vector3().crossVectors(dir, right);
    const free = this.rig.freeRect();
    const height = this.stage.renderer.domElement.clientHeight;
    const focal = height / (2 * Math.tan(THREE.MathUtils.degToRad(this.stage.camera.fov / 2)));
    let zoom = maxZoom;
    for (const point of points) {
      const offset = point.clone().sub(target);
      const depth = distance - offset.dot(dir);
      const span = Math.max(Math.abs(offset.dot(right)) / free.width, Math.abs(offset.dot(up)) / free.height);
      if (span > 0) zoom = Math.min(zoom, 0.43 * depth / (focal * span));
    }
    pose.distance = distance;
    pose.polar = polar;
    pose.zoom = Math.max(0.12, zoom);
  }

  /** Frame both ends of a removal, even when the lift is fully extended. */
  wheelTransfer(id: string, instant = false): void {
    const side = WHEEL.exec(id);
    const wheel = this.world.object(id);
    if (!side || !wheel) return;
    const x = side[2] === 'R' ? -1 : 1;
    const z = side[1] === 'F' ? 1 : -1;
    const r = CAR.wheelRadius;
    const hub = v(x * CAR.trackHalf, this.world.liftY + r, z > 0 ? CAR.frontAxleZ : CAR.rearAxleZ);
    const stored: THREE.Vector3 = wheel.userData.storagePoint ?? v(CAR.storedWheelX, CAR.tyreWidth / 2, CAR.storedWheelZ);
    const points: THREE.Vector3[] = [];
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      points.push(hub.clone().add(v(0, r * Math.cos(a), r * Math.sin(a))));
      points.push(stored.clone().add(v(r * Math.cos(a), 0, r * Math.sin(a))));
    }
    // The red toolbox occupies the diagonal path at the front left.
    const dir = id === 'car.wheelFL' ? v(0.74, 0.48, 0.045) : v(x * 0.74, 0.39, z * 0.62);
    const pose = this.rig.framing(points, [{ dir, distance: 1.75 }], false);
    this.fit(pose, points);
    this.rig.flyTo(pose, instant);
  }

  /** A closed door hides the hinges. Its panel is the useful landmark until opened. */
  private landmark(id: string): string {
    if (!/^car\.(?:hood|tailgate|door)Carrier/.test(id)) return id;
    const panel = id.replace('Carrier', '');
    return this.world.registry.state(panel) === 'mounted' && this.world.object(panel) ? panel : id;
  }

  focus(id: string, instant = false): void {
    id = this.landmark(id);
    const handle = this.world.registry.handle(id);
    const anchor = this.world.anchor(id);
    if (!handle || !anchor) return;
    if (id === 'timing.belt') {
      this.rig.flyTo(this.rig.beltView('timing'), instant);
      return;
    }
    const pose = this.rig.framing([anchor], [handle.view], this.world.isOnCar(id));
    // Wide panels have off-centre handles. Frame the panel itself, including
    // both ends of a bumper in portrait, without changing its pick anchor.
    if (handle.object.visible && this.world.radius(id) > 0.35
        && (id === 'car.hood' || (handle as Partial<FreePart>).free?.zone === 'body')) {
      const bounds = new THREE.Box3().setFromObject(handle.object, true);
      if (!bounds.isEmpty()) {
        const { min, max } = bounds;
        const corners: THREE.Vector3[] = [];
        for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) {
          corners.push(v(x, y, min.z), v(x, y, max.z));
        }
        // Hinge knuckles and gas struts are only exposed from a narrow angle.
        if (!id.includes('Carrier')) {
          bounds.getCenter(pose.target);
          if (pose.follow) pose.target.y -= this.world.liftY;
        }
        this.fit(pose, corners);
      }
    }
    if (id === 'car.radio' || id === 'car.shiftKnob') {
      pose.cabin = true;
      pose.distance = Math.min(0.52, pose.distance);
    }
    this.rig.flyTo(pose, instant);
  }

  /** The ghost shader reads this once when it swaps a mesh's material. */
  private fade(object: THREE.Object3D): void {
    object.traverse(o => {
      if (!(o as THREE.Mesh).isMesh || o.userData.faintGhost) return;
      this.faded.set(o, o.userData.faintGhost);
      o.userData.faintGhost = true;
    });
  }

  /** Mounting previews and the guided repair retain their normal opacity. */
  restoreGhostStrength(): void {
    for (const [o, flag] of this.faded) {
      if (flag === undefined) delete o.userData.faintGhost;
      else o.userData.faintGhost = flag;
    }
    this.faded.clear();
  }

  /** Probe before applying the ghost materials, so a ghost never hides itself from the next probe. */
  ghosts(id: string | null, xray: boolean): THREE.Object3D[] {
    if (id) id = this.landmark(id);
    const target = id && this.world.object(id);
    const hide = new Set<THREE.Object3D>();
    // From the side the nearest lift post and trolley cover both doors.
    // Fade just these workshop props, never a wall or the actual car.
    const eye = this.stage.camera.position;
    const look = this.rig.worldTarget();
    if (Math.abs(eye.x) > 1.46 && Math.abs(look.x) < 1.27) {
      const side = Math.sign(eye.x);
      const z = THREE.MathUtils.lerp(eye.z, look.z, (eye.x - 1.35 * side) / (eye.x - look.x));
      const clearance = this.spinAzimuth !== null ? 3.2 : id?.startsWith('car.doorCarrier') ? 1.36 : 0.94;
      if (Math.abs(z) < clearance) {
        const props = ['workshop.liftColumns', 'workshop.liftArms', 'workshop.liftPanel',
          side > 0 ? 'workshop.equipment' : 'bottom.world'];
        for (const name of props) {
          const object = this.stage.scene.getObjectByName(name);
          if (!object) continue;
          this.fade(object);
          hide.add(object);
        }
      }
    }
    if (xray) {
      const keep = new Set<THREE.Object3D>();
      for (const h of this.world.registry.all()) {
        const zone = (h as Partial<FreePart>).free?.zone;
        if (zone === 'body' || WHEEL.test(h.id) || this.world.registry.def(h.id)?.kind === 'cover') continue;
        keep.add(h.object);
      }
      if (target) keep.add(target);
      for (const obj of everythingBut([this.world.carRoot], keep)) hide.add(obj);
    }
    // The timing preset has no task marker. Probe the entire belt path
    // including the upper cam wheel, well above the wheel arch opening.
    const local = look.clone().setY(look.y - this.world.liftY);
    const nearDrive = Math.abs(local.x - ENGINE.timingBeltX) < 0.045
      && Math.abs(local.z - ENGINE.crankZ) < 0.11 && Math.abs(local.y - 0.6) < 0.12;
    if (this.rig.pose().work === 'timing' || (nearDrive && (!id || id === 'timing.belt'))) {
      const points = sightPoints(local, []).map(p => p.setY(p.y + this.world.liftY));
      for (const part of DRIVE) {
        const point = this.world.anchor(part);
        if (point) points.push(point);
      }
      const side = fromTheSide(eye.clone().setY(eye.y - this.world.liftY), local);
      for (const object of this.picker.shellBlockers(points, side, true)) hide.add(object);
      for (const object of this.picker.occluders(DRIVE)) hide.add(object);
      if (side) {
        for (const h of this.world.registry.all()) {
          if (!h.object.visible || h.id === id) continue;
          if (h.id === 'car.wheelFR' || h.id === 'car.liner' || DRIVE_OBSTRUCTION.test(h.id)) {
            this.fade(h.object);
            hide.add(h.object);
          }
        }
      }
    }
    if (id && target && target.visible) {
      for (const o of this.picker.occluders([id])) hide.add(o);
      // The guide leaves a tolerance around each anchor. In the sandbox thin
      // layers such as the filter cap can sit just 4 mm above the wanted part.
      const point = this.world.anchor(id);
      if (point) {
        this.ray.set(eye, point.clone().sub(eye).normalize());
        this.ray.near = this.stage.camera.near;
        this.ray.far = eye.distanceTo(point) - 0.0005;
        const first = this.surface(null, hide);
        if (first.assist && first.id && first.id !== id) {
          const blocker = this.world.object(first.id);
          if (blocker && !blocker.getObjectById(target.id) && !target.getObjectById(blocker.id)) hide.add(blocker);
        }
      }
    }
    for (const part of this.world.previewIds) {
      const object = this.world.object(part);
      if (object) hide.add(object);
    }
    return [...hide];
  }
}
