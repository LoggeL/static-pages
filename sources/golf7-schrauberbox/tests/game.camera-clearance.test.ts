import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAR, ENGINE, LIFT } from '../src/core/layout';
import { CameraRig, constrainOrbit, directionOf, FLOOR_CLEARANCE } from '../src/game/camera';
import { coverInTheWay } from '../src/game/clutter';
import { Picker } from '../src/game/picking';
import { SceneWorld } from '../src/game/world';
import { ARCH } from '../src/models/car/shape';
import { WHEELS } from '../src/models/timing/dims';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function cameraAt(width: number, height: number, left = 0, bottom = 0): CameraRig {
  const rig = new CameraRig(new THREE.PerspectiveCamera(42, width / height, 0.02, 60));
  rig.setViewport(width, height);
  rig.setInsets({ left, bottom, right: 0, top: 0 });
  return rig;
}

describe('workshop camera paths', () => {
  it.each([
    [1280, 800, 481, 0],
    [390, 844, 0, 419],
    [844, 390, 430, 0],
    [320, 568, 0, 448],
  ])('keeps the Golf in view throughout the idle sweep at %i × %i', (width, height, left, bottom) => {
    const rig = cameraAt(width, height, left, bottom);
    rig.flyTo(rig.preset('overview'), true);
    rig.spin = 0.06;
    const column = new THREE.Box3(v(-1.45, 0, -0.15), v(-1.25, 2.98, 0.15));
    const landmarks = [
      v(-0.74, 0.17, 2.04), v(0.74, 0.17, 2.04), v(0, 0.16, CAR.noseZ),
      v(-0.75, 0.82, -1.93), v(0.75, 0.82, -1.93), v(0, CAR.roofY, -1),
      v(-CAR.trackHalf, 0, CAR.frontAxleZ), v(CAR.trackHalf, 0, CAR.frontAxleZ),
    ];
    for (let i = 0; i < 38; i++) {
      rig.update(1, 0);
      for (const point of landmarks) {
        const p = point.clone().project(rig.camera);
        const x = (1 + p.x) * width / 2;
        const y = (1 - p.y) * height / 2;
        expect(x > left && x < width && y > 0 && y < height - bottom).toBe(true);
        const eye = rig.camera.position;
        const ray = new THREE.Ray(eye, point.clone().sub(eye).normalize());
        const crossing = ray.intersectBox(column, new THREE.Vector3());
        expect(!crossing || crossing.distanceTo(eye) > point.distanceTo(eye)).toBe(true);
      }
    }
  });

  it('keeps the lens outside the body and lift even when the orbit meets the floor', () => {
    const targets = [v(-0.545, 0.65, 1.28), v(0.53, 0.74, 1.33), v(0.21, 0.23, 0.92), v(0, 0.5, 0.06)];
    for (const lift of Object.values(LIFT)) {
      for (const focus of targets) {
        const target = focus.clone().add(v(0, lift, 0));
        for (let i = 0; i < 240; i++) {
          const azimuth = i * 2.4;
          const { polar, distance } = constrainOrbit(target, azimuth, (i % 23) * 0.14, [0.16, 0.35, 1.4, 10][i % 4], lift);
          const eye = directionOf(azimuth, polar).multiplyScalar(distance).add(target);
          const { x, y, z } = eye;
          const h = y - lift;
          const nose = z >= 0.8 && z <= CAR.noseZ && h > 0.11 && h < 0.96;
          const cabin = z >= CAR.tailZ && z <= 0.84 && h > 0.12 && h < CAR.roofY;
          const pillar = Math.abs(Math.abs(x) - 1.35) < 0.12 && Math.abs(z) < 0.17 && y < 2.98;
          const wall = x < -4.651 || x > 3.081 || z < -4.051 || z > 4.961;
          expect(wall || pillar || (Math.abs(x) < CAR.halfWidth && (nose || cabin))).toBe(false);
          expect(y >= FLOOR_CLEARANCE - 1e-6 && y < 3.301).toBe(true);
        }
      }
    }
  });

  it('cuts between the ignition and the exterior instead of passing through the windscreen', () => {
    const rig = cameraAt(1280, 800);
    rig.flyTo(rig.preset('overview'), true);
    rig.update(0, 0);
    const key = rig.framing([v(0.29, 0.77, 0.33)], [{ dir: v(-0.9, 0.2, -0.38), distance: 0.45 }], true);
    rig.flyTo(key);
    rig.update(0, 0);
    expect(rig.moving).toBe(false);
    expect(rig.camera.position.z).toBeLessThan(0.4);
    rig.flyTo(rig.preset('bay'));
    rig.update(0, 0);
    expect(rig.moving).toBe(false);
    expect(rig.camera.position.y).toBeGreaterThan(CAR.roofY);
  });

  it('looks below the bridge foot for the tensioner and keeps the fender cover on for the crank', () => {
    const rig = cameraAt(1280, 800);
    rig.update(0, LIFT.mid);
    const tensioner = v(-0.57, LIFT.mid + 0.65, 1.31);
    const view = { dir: v(-0.61, 0.79, -0.11), distance: 0.45 };
    rig.flyTo(rig.framing([tensioner], [view], true), true);
    rig.update(0, LIFT.mid);
    expect(rig.camera.position.y - LIFT.mid).toBeLessThan(0.90);
    expect(rig.shows(tensioner, view)).toBe(true);
    expect(coverInTheWay(v(-1.1, 0.57, 1.43), v(-0.58, 0.42, 1.36), [])).toBe(false);
  });

  it.each([
    [1366, 850, 360, 99, 126],
    [390, 844, 0, 0, 285],
    [320, 568, 0, 0, 253],
  ])('keeps the wheel transfer and timing drive clear of the UI at %i × %i', (width, height, left, right, bottom) => {
    const rig = cameraAt(width, height);
    const lift = LIFT.mid;
    rig.update(0, lift);
    const visible = (point: THREE.Vector3): void => {
      const p = point.clone().project(rig.camera);
      const x = (1 + p.x) * width / 2;
      const y = (1 - p.y) * height / 2;
      const free = rig.freeRect();
      expect(x).toBeGreaterThan(free.x + 5);
      expect(x).toBeLessThan(free.x + free.width - 5);
      expect(y).toBeGreaterThan(free.y + 5);
      expect(y).toBeLessThan(free.y + free.height - 5);
    };
    rig.flyTo(rig.wheelWorkView(), true);
    rig.setInsets({ left, right, top: 60, bottom });
    rig.update(1, lift);
    const hub = v(-CAR.trackHalf, lift + CAR.wheelRadius, CAR.frontAxleZ);
    const floor = v(CAR.storedWheelX, CAR.tyreWidth / 2, CAR.storedWheelZ);
    expect(new THREE.Line3(hub, floor).closestPointToPoint(rig.camera.position, true, v(0, 0, 0))
      .distanceTo(rig.camera.position)).toBeGreaterThan(1.3);
    for (let i = 0; i < 32; i++) {
      const a = i * Math.PI / 16;
      const r = CAR.wheelRadius;
      visible(hub.clone().add(v(0, r * Math.cos(a), r * Math.sin(a))));
      visible(floor.clone().add(v(r * Math.cos(a), 0, r * Math.sin(a))));
    }

    rig.flyTo(rig.beltView('timing'), true);
    for (const extra of [0, 40]) {
      rig.setInsets({ left, right, top: 60, bottom: bottom + extra });
      rig.update(1, lift);
      for (const { x, y, r } of WHEELS) {
        const c = v(ENGINE.timingBeltX, ENGINE.crankY + lift + y, ENGINE.crankZ + x);
        for (const sign of [-1, 1]) {
          visible(c.clone().add(v(0, r * sign, 0)));
          visible(c.clone().add(v(0, 0, r * sign)));
        }
      }
    }
  });

  it('looks through the open bonnet when the wheel and liner are back in place', () => {
    const rig = cameraAt(390, 844, 0, 266);
    rig.flyTo(rig.beltView('auxiliary'), true);
    rig.update(1, 0);
    const eye = rig.camera.position;
    expect(eye.y).toBeGreaterThan(1);
    expect(eye.x).toBeGreaterThan(-0.77);
    expect(eye.x).toBeLessThan(ENGINE.auxBeltX);
    expect(eye.z).toBeGreaterThan(ENGINE.crankZ);
  });

  it('keeps all six liner screws in the same shot on a phone', () => {
    const rig = cameraAt(390, 844, 0, 281);
    const points = [14, 55, 125, 166, 40, 140].map((deg, i) => {
      const radius = i < 4 ? 0.358 : 0.337;
      const a = THREE.MathUtils.degToRad(deg);
      return v(i < 4 ? -0.866 : -0.718, ARCH.y + radius * Math.sin(a), CAR.frontAxleZ + radius * Math.cos(a));
    });
    const hints = points.map(p => ({ dir: v(-0.97, -0.1, p.z > CAR.frontAxleZ ? -0.2 : 0.2), distance: 0.65 }));
    expect(rig.fitsTogether(points, hints)).toBe(true);
    rig.flyTo(rig.framing(points, hints, true), true);
    rig.update(1, 0);
    expect(points.every((p, i) => rig.shows(p, hints[i]))).toBe(true);
  });

  it('focuses one screw when a group would have to be viewed from too far away', () => {
    const rig = cameraAt(390, 844, 0, 270);
    const screws = [v(-0.43, 1.38, 1.96), v(0.43, 1.38, 1.96)];
    const views = screws.map(() => ({ dir: v(0, -1, 0.05), distance: 0.48 }));
    expect(rig.fitsTogether(screws, views)).toBe(false);
    expect(rig.fitsTogether([screws[0], screws[0].clone().add(v(0.1, 0, 0))], views)).toBe(true);
  });
});

describe('assist and cutaway rays', () => {
  function pickerFor(button: THREE.Mesh, ...other: THREE.Mesh[]): Picker {
    const group = new THREE.Group();
    group.add(button, ...other);
    const id = 'workshop.liftButton';
    const handle = { id, object: button, anchor: v(0, 0, 0), view: { dir: v(0, 0, 1), distance: 1 } };
    const world = new SceneWorld(
      new THREE.Scene(),
      [{ id: 'workshop', world: group, parts: [handle] }],
      [{ id, label: 'Hebebühne', module: 'workshop', kind: 'control', initial: 'mounted' }],
      { play() {}, loop() {}, setMuted() {} },
    );
    const camera = new THREE.PerspectiveCamera(90, 1, 0.02, 60);
    camera.position.z = 1;
    camera.updateMatrixWorld();
    return new Picker(world, camera);
  }

  it('does not snap the emergency stop to the lift button 32 px away', () => {
    const button = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.01));
    const stop = button.clone();
    button.position.x = 0.04;
    stop.position.x = -0.04;
    stop.userData.blockAssist = true;
    const picker = pickerFor(button, stop);
    const options = { targets: new Set(['workshop.liftButton']), radius: 36 };
    expect(picker.pick(384, 400, 800, 800, options).part).toBeNull();
    expect(picker.pick(416, 400, 800, 800, options).part).toBe('workshop.liftButton');
    expect(picker.pick(400, 400, 800, 800, options).part).toBe('workshop.liftButton');
  });

  it('leaves a grazing edge and objects behind the target surface solid', () => {
    const button = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1));
    const behind = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.002));
    behind.position.z = 0.03;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.1, 0.002));
    edge.position.set(0.0255, 0, 0.15);
    const picker = pickerFor(button, behind, edge);
    expect(picker.occluders(['workshop.liftButton'])).toEqual([]);
    edge.position.x = 0;
    edge.updateMatrixWorld();
    expect(picker.occluders(['workshop.liftButton'])).toEqual([edge]);
  });
});
