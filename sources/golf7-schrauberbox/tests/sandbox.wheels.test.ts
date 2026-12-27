import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CAR, LIFT } from '../src/core/layout';
import { PARTS } from '../src/core/manifest';
import { createMaterials } from '../src/core/materials';
import type { ModelModule } from '../src/core/types';
import { Picker } from '../src/game/picking';
import { ToolView } from '../src/game/toolView';
import { SceneWorld } from '../src/game/world';
import { freeWheels } from '../src/models/car/free-wheels';
import { createCarMaterials } from '../src/models/car/materials';
import { linerParts, wheelParts } from '../src/models/car/parts-wheel';
import { createToolModel } from '../src/models/workshop/tools';
import { freeDefinitions } from '../src/sandbox/parts';

// The tread height texture normally comes from a browser canvas. Retain all
// real wheel meshes, transform hierarchies, markers and pickable surfaces.
vi.mock('../src/models/car/tyre', async importOriginal => ({
  ...await importOriginal<typeof import('../src/models/car/tyre')>(),
  tyreCompound: () => new THREE.MeshStandardMaterial(),
}));

const corners = ['FR', 'FL', 'RR', 'RL'] as const;
const bolts = (corner: string) => [1, 2, 3, 4, 5].map(i => 'car.wheelBolt' + (corner === 'FR' ? '' : corner) + i);

function setup(withLiner = false) {
  const materials = createCarMaterials(createMaterials());
  const car = new THREE.Group();
  const floor = new THREE.Group();
  let liftHeight = 0;
  const lift = () => liftHeight;
  const standard = wheelParts(materials, car, floor, lift);
  if (withLiner) standard.push(...linerParts(materials, car));
  const extra = freeWheels(materials, car, floor, lift);
  const modules: ModelModule[] = [{
    id: 'car', car, world: floor, parts: [...standard, ...extra],
    effects: { liftHeight: value => { liftHeight = value; } },
  }];
  const defs = [...PARTS.filter(p => standard.some(s => s.id === p.id)), ...freeDefinitions(modules)];
  const scene = new THREE.Scene();
  const world = new SceneWorld(scene, modules, defs, { play() {}, loop() {}, setMuted() {} });
  world.setLift('mid', false);
  return { scene, world, floor, extra };
}

describe('Räder und Bremsen in der freien Werkstatt', () => {
  it('verknüpft alle vier Radnaben mit der richtigen Ecke und lässt jeden Ausbaupunkt direkt treffen', () => {
    const { world, scene, extra } = setup();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 30);
    const picker = new Picker(world, camera);
    const pick = (target: THREE.Vector3, offset: THREE.Vector3) => {
      scene.updateMatrixWorld(true);
      camera.position.copy(target).add(offset);
      camera.lookAt(target);
      camera.updateMatrixWorld(true);
      return picker.pick(320, 320, 640, 640, { targets: new Set(), radius: 0 }).part;
    };
    expect(world.registry.missing()).toEqual([]);
    const tested = new Set<string>();
    for (const corner of corners) {
      const id = (part: string) => 'car.' + part + corner;
      const front = corner.startsWith('F');
      const wheel = id('wheel');
      const fasteners = bolts(corner);
      const parts = [...fasteners, wheel, ...(front ? [id('padSpring')] : []),
        ...['caliper', 'brakePads', 'brakeCarrier', 'discScrew', 'brakeDisc', 'dustShield', 'hubNut', 'hub'].map(id)];
      if (corner !== 'FR') expect(extra.find(h => h.id === wheel)?.free.needs).toEqual(fasteners);
      expect(extra.find(h => h.id === id('brakeDisc'))?.free.needs).toEqual([id('brakeCarrier'), id('discScrew')]);
      expect(extra.find(h => h.id === id('hub'))?.free.needs).toEqual([id('brakeDisc'), id('hubNut')]);
      const removed = new Set<string>();
      for (const key of parts) {
        const part = world.registry.handle(key)!;
        for (const need of extra.find(h => h.id === key)?.free.needs ?? []) expect(removed.has(need), key + ' braucht ' + need).toBe(true);
        const dir = part.view.dir.clone().multiplyScalar(part.view.distance);
        expect(pick(world.anchor(key)!, dir), key).toBe(key);
        if (part.spinAxis) expect(world.outward(key).x).toBeCloseTo(corner.endsWith('L') ? 1 : -1);
        world.registry.set(key, 'removed', false);
        removed.add(key);
        tested.add(key);
      }
      const storage = world.object(wheel)!.userData.storagePoint;
      expect(pick(storage, new THREE.Vector3(0, 0.73, 0.12))).toBe(wheel);
      for (const key of parts.reverse()) {
        world.registry.set(key, 'mounted', false);
        expect(world.object(key)!.visible).toBe(true);
      }
    }
    expect(tested.size).toBe(world.registry.all().length);
    expect(tested.size).toBe(58);
  });

  it('kippt alle vier Räder erst außerhalb des Radhauses und hält die Ablage beim Anheben fest', () => {
    const { world, floor } = setup();
    for (const pos of ['down', 'mid', 'up'] as const) {
      world.setLift(pos, false);
      for (const corner of corners) {
        const id = 'car.wheel' + corner;
        const handle = world.registry.handle(id)!;
        const parked = floor.children.find(c => c.userData.partId === id)!;
        const wheel = handle.object;
        const home = wheel.position.clone();
        let floorGap = Infinity;
        let bodyGap = Infinity;
        const axis = new THREE.Vector3();
        for (let frame = 0; frame <= 100; frame++) {
          handle.pose!(frame / 100);
          axis.set(0, 0, 1).applyQuaternion(wheel.quaternion);
          const height = CAR.wheelRadius * Math.abs(axis.x) + CAR.tyreWidth / 2 * axis.y;
          floorGap = Math.min(floorGap, wheel.position.y + LIFT[pos] - height);
          if (axis.y > 0.001) {
            const width = CAR.wheelRadius * axis.y + CAR.tyreWidth / 2 * Math.abs(axis.x);
            bodyGap = Math.min(bodyGap, Math.abs(wheel.position.x) - width - CAR.halfWidth);
          }
        }
        expect(floorGap).toBeGreaterThan(-1e-6);
        expect(bodyGap).toBeGreaterThan(0.01);
        expect(axis.y).toBeCloseTo(1);
        expect(wheel.getWorldPosition(new THREE.Vector3()).distanceTo(parked.position)).toBeLessThan(1e-6);
        expect(parked.position).toEqual(wheel.userData.storagePoint);
        expect(parked.visible).toBe(true);
        handle.pose!(0);
        expect(wheel.position.distanceTo(home)).toBeLessThan(1e-6);
        expect(parked.visible).toBe(false);
      }
    }
  });

  it('hält die Radhausschale vom Reifen frei und führt sie um die Bremse herum', () => {
    const materials = createCarMaterials(createMaterials());
    const car = new THREE.Group();
    const [wheel] = wheelParts(materials, car, new THREE.Group(), () => 0);
    const [liner, ...screws] = linerParts(materials, car);
    car.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(wheel.object.getObjectByName('tyre')!);
    expect(bounds.getSize(new THREE.Vector3()).x).toBeCloseTo(CAR.tyreWidth, 5);
    expect(bounds.min.y).toBeCloseTo(0, 5);
    expect(screws).toHaveLength(6);
    const point = new THREE.Vector3();
    let gap = Infinity;
    liner.object.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      const positions = child.geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i).applyMatrix4(child.matrixWorld);
        const radius = Math.hypot(point.y - CAR.wheelRadius, point.z - CAR.frontAxleZ);
        if (radius <= CAR.wheelRadius) gap = Math.min(gap, point.x - bounds.max.x);
      }
    });
    expect(gap).toBeGreaterThan(0.002);

    // The liner must pass over the mounted rotor and caliper, even on the
    // guided route where the entire brake assembly stays in place.
    const shell = liner.object.getObjectByName('linerShell') as THREE.Mesh;
    const positions = shell.geometry.attributes.position;
    let opening = Infinity;
    for (let frame = 0; frame <= 50; frame++) {
      liner.pose!(frame / 50);
      shell.updateWorldMatrix(true, false);
      for (let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i).applyMatrix4(shell.matrixWorld);
        const depth = point.x + CAR.trackHalf;
        if (depth < -0.022 || depth > 0.1) continue;
        opening = Math.min(opening, Math.hypot(point.y - CAR.wheelRadius, point.z - CAR.frontAxleZ));
      }
    }
    expect(Number.isFinite(opening)).toBe(true);
    expect(opening).toBeGreaterThan(0.164);
  });

  it('zieht Sattel, Beläge und Träger erst über den Scheibenrand und danach nach außen', () => {
    const { world } = setup();
    for (const corner of corners) {
      const front = corner.startsWith('F');
      for (const part of ['caliper', 'brakePads', 'brakeCarrier']) {
        const handle = world.registry.handle('car.' + part + corner)!;
        const centre = handle.object.position;
        const point = new THREE.Vector3();
        let min = Infinity;
        for (let frame = 0; frame <= 40; frame++) {
          handle.pose!(frame / 40);
          for (const object of handle.object.children) {
            const positions = (object as THREE.Mesh).geometry.attributes.position;
            for (let i = 0; i < positions.count; i++) {
              point.fromBufferAttribute(positions, i).applyQuaternion(handle.object.quaternion).add(centre);
              if (point.z > (front ? -0.064 : -0.049) && point.z < -0.038) min = Math.min(min, Math.hypot(point.x, point.y));
            }
          }
        }
        expect(min, handle.id).toBeGreaterThan(front ? 0.14 : 0.128);
      }
    }
  });

  it('greift unter dem Kotflügel zu und hält den Ärmel außerhalb der Karosserie', () => {
    const { world, scene, extra } = setup(true);
    const tool = new ToolView(scene, createToolModel, createMaterials());
    const holder = scene.getObjectByName('game.tool')!;
    const point = new THREE.Vector3();
    const parts = extra.filter(h => !h.free.tool && !h.id.startsWith('car.wheel')).map(h => h.id);
    for (const id of ['car.liner', ...parts]) {
      const handle = world.registry.handle(id)!;
      const z = id === 'car.liner' || id.at(-2) === 'F' ? CAR.frontAxleZ : CAR.rearAxleZ;
      tool.stroke('hand', {
        position: world.anchor(id)!, axis: world.outward(id), handle,
        cameraUp: new THREE.Vector3(0, 1, 0), action: 'remove',
      });
      tool.update(0.2);
      holder.updateWorldMatrix(true, true);
      let radius = 0;
      holder.traverseVisible(node => {
        if (!(node instanceof THREE.Mesh)) return;
        const positions = node.geometry.attributes.position;
        for (let i = 0; i < positions.count; i++) {
          point.fromBufferAttribute(positions, i).applyMatrix4(node.matrixWorld);
          if (Math.abs(point.x) > CAR.halfWidth) continue;
          radius = Math.max(radius, Math.hypot(point.y - CAR.wheelRadius - LIFT.mid, point.z - z));
        }
      });
      expect(radius, id).toBeGreaterThan(0);
      expect(radius, id).toBeLessThan(0.36);
    }
  });
});
