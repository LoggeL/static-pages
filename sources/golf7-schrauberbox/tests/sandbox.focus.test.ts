import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAR, ENGINE } from '../src/core/layout';
import type { PartDef, Stage } from '../src/core/types';
import { CameraRig } from '../src/game/camera';
import { SceneWorld } from '../src/game/world';
import { SandboxFocus } from '../src/sandbox/focus';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const box = (width: number, depth = 0.01) =>
  new THREE.Mesh(new THREE.BoxGeometry(width, width, depth), new THREE.MeshBasicMaterial());

function workshop(objects: Record<string, THREE.Object3D> = {}, width = 800, height = 600) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.02, 60);
  const car = new THREE.Group();
  const room = new THREE.Group();
  const parts = Object.entries(objects).map(([id, object]) => {
    if (!object.parent) car.add(object);
    return { id, object, anchor: v(), view: { dir: v(0, 0, 1), distance: 0.65 } };
  });
  const defs: PartDef[] = parts.map(({ id }) => ({
    id, module: 'car', label: id, kind: id.endsWith('Cover') ? 'cover' : id.endsWith('Nut') ? 'nut' : 'component', initial: 'mounted',
  }));
  const world = new SceneWorld(scene, [{ id: 'car', car, world: room, parts }], defs,
    { play() {}, loop() {}, setMuted() {} });
  const rig = new CameraRig(camera);
  rig.setViewport(width, height);
  const stage = { scene, camera, renderer: { domElement: { clientWidth: width, clientHeight: height } } } as unknown as Stage;
  const focus = new SandboxFocus(world, rig, stage);
  camera.position.set(0, 0, 1);
  camera.updateMatrixWorld(true);
  const ids = new Set(Object.keys(objects));
  const pick = (x = width / 2, touch = false, ghosts: THREE.Object3D[] = []) => {
    scene.updateMatrixWorld(true);
    return focus.pick(x, height / 2, ids, new Set(ghosts), touch);
  };
  const checkFrame = (point: THREE.Vector3) => {
    const rect = rig.freeRect();
    const p = point.clone().project(camera);
    const x = width * (p.x + 1) / 2;
    const y = height * (1 - p.y) / 2;
    expect(Math.abs(p.z)).toBeLessThan(1);
    expect(x).toBeGreaterThan(rect.x);
    expect(x).toBeLessThan(rect.x + rect.width);
    expect(y).toBeGreaterThan(rect.y);
    expect(y).toBeLessThan(rect.y + rect.height);
  };
  return { focus, camera, car, room, world, rig, pick, checkFrame };
}

describe('sandbox picking', () => {
  it('picks the nearest visible part and requires a clear ray even for touch assistance', () => {
    const wheel = new THREE.Group();
    const bolt = box(0.01);
    bolt.position.z = 0.025;
    wheel.add(box(0.5), bolt);
    const { pick, room } = workshop({ 'car.wheelFR': wheel, bolt });
    expect(pick()).toBe('bolt');
    expect(pick(410)).toBe('car.wheelFR');
    expect(pick(410, true)).toBe('bolt');
    const wall = box(0.6);
    wall.position.z = 0.2;
    room.add(wall);
    expect(pick()).toBeNull();
    expect(pick(410, true)).toBeNull();
    wall.userData.noPick = true;
    expect(pick()).toBe('bolt');
    wheel.visible = false;
    expect(pick(400, true)).toBeNull();
    expect(pick(-1)).toBeNull();
  });

  it('accepts a tap on a visible nut around a stud, even when the centre hole has no triangles', () => {
    const nut = new THREE.Mesh(new THREE.TorusGeometry(0.009, 0.003, 8, 24), new THREE.MeshBasicMaterial());
    const { car, pick } = workshop({ tensionerNut: nut });
    car.add(box(0.009));
    expect(pick()).toBe('tensionerNut');
    const cover = box(0.1);
    cover.position.z = 0.02;
    car.add(cover);
    expect(pick()).toBeNull();
  });

  it('looks through an x-ray panel and leaves a mounting preview clickable', () => {
    const component = box(0.2);
    const panel = box(0.35);
    panel.position.z = 0.1;
    const { world, focus, pick } = workshop({ component, upperCover: panel });
    expect(focus.ghosts(null, false)).toEqual([]);
    expect(pick()).toBe('upperCover');
    expect(pick(400, false, focus.ghosts(null, true))).toBe('component');
    world.registry.set('upperCover', 'removed', false);
    expect(pick()).toBe('component');
    world.syncPreviews(new Set(['upperCover']));
    expect(pick(400, false, focus.ghosts('upperCover', false))).toBe('upperCover');
  });

  it('reveals a selected filter directly below a thin cap without hiding it on ordinary taps', () => {
    const filter = box(0.2, 0.001);
    const cap = box(0.21, 0.002);
    cap.position.z = 0.003;
    const { focus, pick } = workshop({ filter, cap });
    expect(pick()).toBe('cap');
    expect(pick(400, false, focus.ghosts('filter', false))).toBe('filter');
    expect(pick()).toBe('cap');
  });

  it.each(['FR', 'FL', 'RR', 'RL'])('maps a parked %s wheel back to its own assembly', (corner) => {
    const id = 'car.wheel' + corner;
    const { room, pick, world } = workshop({ [id]: box(0.5) });
    world.registry.set(id, 'removed', false);
    const parked = new THREE.Group();
    parked.name = 'car.storedWheel' + (corner === 'FR' ? '' : corner);
    parked.add(box(0.5));
    room.add(parked);
    expect(pick()).toBe(id);
  });
});

describe('sandbox camera', () => {
  it('clears the wheel, fender, liner and engine mount for a timing view with no selected part', () => {
    const pulley = box(0.12);
    pulley.position.set(ENGINE.timingBeltX, 0.62, ENGINE.crankZ);
    const fender = box(0.6);
    fender.name = 'frontFender.R';
    fender.rotation.y = -Math.PI / 2;
    // Even outside the ray through the cam hub, the lip can cover the belt span.
    fender.position.set(-0.88, 0.99, ENGINE.crankZ + 0.54);
    const wheel = box(0.3);
    const liner = box(0.3);
    const mount = box(0.1);
    const { focus, rig } = workshop({
      'timing.camSprocket': pulley, 'car.frontFenderR': fender, 'car.wheelFR': wheel,
      'car.liner': liner, 'timing.engineMount': mount,
    });
    rig.flyTo(rig.beltView('timing'), true);
    rig.update(1, 0);
    const hidden = focus.ghosts(null, false);
    for (const o of [fender, wheel, liner, mount]) expect(hidden).toContain(o);
    expect(hidden).not.toContain(pulley);
    expect(wheel.userData.faintGhost).toBe(true);
    focus.restoreGhostStrength();
    expect(wheel.userData.faintGhost).toBeUndefined();
    focus.overview(true);
    rig.update(1, 0);
    expect(focus.ghosts(null, false)).toEqual([]);
  });

  it.each([[1366, 850], [390, 844], [320, 568], [844, 390]])('keeps both dials and radio in view at %i × %i', (width, height) => {
    const { focus, camera, rig, checkFrame } = workshop({}, width, height);
    rig.setInsets({ left: 0, top: 72, right: width < 600 ? 46 : 66, bottom: 88 });
    focus.preset('interior', true);
    rig.update(1, 0);
    expect(rig.pose().cabin).toBe(true);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.016, 12, 48));
    wheel.position.set(0.37, 0.835, 0.235);
    wheel.rotation.x = 0.42;
    wheel.updateMatrixWorld(true);
    const caster = new THREE.Raycaster();
    for (const [x, y, z, dx, dy] of [[0.37, 0.899, 0.462, 0.1175, 0.0345], [0, 0.85, 0.446, 0.09, 0.06]]) {
      for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
        const point = v(x + i * dx, y + j * dy, z);
        checkFrame(point);
        caster.set(camera.position, point.clone().sub(camera.position).normalize());
        expect(caster.intersectObject(wheel)).toHaveLength(0);
      }
    }
  });

  it.each([[1366, 850], [390, 844]])('orbits the complete lifted car in photo mode at %i × %i', (width, height) => {
    const { focus, camera, rig, world, checkFrame } = workshop({}, width, height);
    rig.setInsets({ left: 0, top: 50, right: 0, bottom: 82 });
    world.setLift('up', false);
    focus.overview(true);
    rig.update(1, world.liftY);
    const start = rig.pose().azimuth;
    for (let i = 0; i < 32; i++) {
      focus.spin(Math.PI / 16 / 0.225);
      rig.update(2, world.liftY);
      for (const x of [-CAR.halfWidth, CAR.halfWidth]) {
        checkFrame(v(x, world.liftY, CAR.frontAxleZ));
        checkFrame(v(x, world.liftY, CAR.rearAxleZ));
        checkFrame(v(x, world.liftY + 0.18, CAR.noseZ));
        checkFrame(v(x, world.liftY + 1.18, CAR.tailZ));
      }
      expect(camera.position.x).toBeGreaterThan(-4.66);
      expect(camera.position.x).toBeLessThan(3.09);
    }
    expect(rig.pose().azimuth - start).toBeCloseTo(2 * Math.PI);
    focus.spin(0);
    expect(rig.moving).toBe(false);
  });

  it.each([[1366, 850], [390, 844], [320, 568]])('frames the car and all wheel transfers at %i × %i', (width, height) => {
    const corners = ['FR', 'FL', 'RR', 'RL'];
    const wheels = Object.fromEntries(corners.map(corner => ['car.wheel' + corner, box(0.6)]));
    const { focus, rig, world, checkFrame } = workshop(wheels, width, height);
    rig.setInsets({ left: 0, top: 72, right: width < 600 ? 46 : 66, bottom: 88 });
    for (const lift of ['down', 'up'] as const) {
      world.setLift(lift, false);
      focus.overview(true);
      rig.update(1, world.liftY);
      for (const point of [v(0, 0.16, CAR.noseZ), v(0, CAR.roofY, -1), v(-0.78, 0.7, -1.98), v(0.78, 0.7, 2.04)]) {
        checkFrame(point.add(v(0, world.liftY, 0)));
      }
    }
    rig.setInsets({ left: 0, top: 72, right: width < 600 ? 46 : 66, bottom: 178 });
    for (const corner of corners) {
      const x = corner[1] === 'R' ? -1 : 1;
      const front = corner[0] === 'F';
      const hub = v(x * CAR.trackHalf, world.liftY + CAR.wheelRadius, front ? CAR.frontAxleZ : CAR.rearAxleZ);
      const stored = v(x < 0 ? CAR.storedWheelX : 1.48, CAR.tyreWidth / 2, front ? 1.02 : -1.02);
      const id = 'car.wheel' + corner;
      if (corner !== 'FR') wheels[id].userData.storagePoint = stored;
      focus.wheelTransfer(id, true);
      rig.update(1, world.liftY);
      for (const r of [-CAR.wheelRadius, CAR.wheelRadius]) {
        checkFrame(hub.clone().add(v(0, r, 0)));
        checkFrame(hub.clone().add(v(0, 0, r)));
        checkFrame(stored.clone().add(v(r, 0, 0)));
        checkFrame(stored.clone().add(v(0, 0, r)));
      }
    }
  });
});
