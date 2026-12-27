import * as THREE from 'three';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PARTS } from '../src/core/manifest';
import { createMaterials } from '../src/core/materials';
import { CameraRig } from '../src/game/camera';
import { Picker } from '../src/game/picking';
import { SceneWorld } from '../src/game/world';
import { buildBay } from '../src/models/car/bay';
import { buildShell } from '../src/models/car/body';
import { buildDetails } from '../src/models/car/details';
import { freeDoors } from '../src/models/car/free-doors';
import { freeExterior } from '../src/models/car/free-exterior';
import { buildInterior } from '../src/models/car/interior';
import { createCarMaterials } from '../src/models/car/materials';
import { hoodPart } from '../src/models/car/parts-bay';
import { freeDefinitions, type FreePart } from '../src/sandbox/parts';

// Canvas labels do not affect the fitted panels, their hinges or the pick rays.
vi.mock('../src/models/car/util', async importOriginal => ({
  ...await importOriginal<typeof import('../src/models/car/util')>(),
  canvasTexture: () => new THREE.Texture(),
}));

const scene = new THREE.Scene();
const car = new THREE.Group();
let world: SceneWorld;
let exterior: FreePart[];
const set = (id: string, off = true) => world.registry.set(id, off ? 'removed' : 'mounted', false);

beforeAll(() => {
  const m = createCarMaterials(createMaterials());
  car.add(buildShell(m), buildBay(m), buildDetails(m), buildInterior(m));
  const hood = hoodPart(m, car);
  const doors = freeDoors(m, car);
  exterior = freeExterior(m, car);
  const mod = { id: 'car' as const, car, parts: [hood, ...doors, ...exterior] };
  for (const handle of mod.parts) handle.pose?.(0);
  const defs = [...PARTS.filter(p => p.id === hood.id), ...freeDefinitions([mod])];
  world = new SceneWorld(scene, [mod], defs, { play() {}, loop() {}, setMuted() {} });
});

beforeEach(() => {
  for (const handle of world.registry.all()) set(handle.id, false);
  scene.updateMatrixWorld(true);
});

describe('Karosserie und Gepäckraum', () => {
  it('macht auch freigelegte Bauteile aus der jeweiligen Arbeitsansicht direkt anklickbar', () => {
    const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 30);
    const picker = new Picker(world, camera);
    expect(world.registry.missing()).toEqual([]);
    for (const { id, view, free } of exterior) {
      const removed = new Set<string>();
      const prepare = (key: string) => {
        if (removed.has(key)) return;
        const handle = world.registry.handle(key) as FreePart;
        expect(handle, key).toBeDefined();
        for (const dep of handle.free?.needs ?? []) prepare(dep);
        set(key);
        removed.add(key);
      };
      for (const dep of free.needs ?? []) prepare(dep);
      scene.updateMatrixWorld(true);
      const point = world.anchor(id)!;
      camera.position.copy(point).addScaledVector(view.dir, view.distance);
      camera.lookAt(point);
      camera.updateMatrixWorld(true);
      expect(picker.pick(320, 320, 640, 640, { targets: new Set(), radius: 0 }).part, id).toBe(id);
      for (const key of [...removed].reverse()) set(key, false);
    }
  });

  it('behält beim Öffnen, Aushängen und Einbauen die richtigen Bauteile an der Klappe', () => {
    for (const name of ['hood', 'tailgate']) {
      const id = 'car.' + name;
      const assembly = world.object(id + 'Carrier')!;
      const flap = world.object(id)!;
      const closed = world.anchor(id)!;
      expect(assembly.getObjectById(flap.id)).toBe(flap);
      expect(assembly.getObjectByName(name === 'hood' ? 'hoodGasSpring' : 'hatchCylinder')).toBeDefined();
      set(id);
      expect(world.anchor(id)!.y).toBeGreaterThan(closed.y + 0.7);
      expect(flap.visible).toBe(true);
      set(id + 'Carrier');
      expect(assembly.visible).toBe(false);
      set(id + 'Carrier', false);
      set(id, false);
      expect(world.anchor(id)!.distanceTo(closed)).toBeLessThan(1e-6);
    }
    const hatch = world.object('car.tailgate')!;
    expect(hatch.getObjectByName('hatchWiper')).toBeDefined();
    for (const side of ['L', 'R']) {
      expect(hatch.getObjectByName('hatchLamp.' + side)).toBeDefined();
      expect(hatch.getObjectByName('fixedLamp.' + side)).toBeUndefined();
      expect(world.object('car.headlight' + side)!.getObjectByName('car.headlightHousing.' + side)).toBeDefined();
    }
  });

  it('erreicht die Haube beim Öffnen und Schließen im geführten Auftrag', () => {
    const id = 'car.hood';
    const { view } = world.registry.handle(id)!;
    for (const [width, height] of [[1366, 840], [390, 844]]) {
      const camera = new THREE.PerspectiveCamera(42, width / height, 0.01, 30);
      const rig = new CameraRig(camera);
      const picker = new Picker(world, camera);
      rig.setViewport(width, height);
      for (const open of [false, true]) {
        set(id, open);
        scene.updateMatrixWorld(true);
        rig.flyTo(rig.framing([world.anchor(id)!], [view], true), true);
        rig.update(0.01, 0);
        const hit = picker.pick(width / 2, height / 2, width, height, { targets: new Set(), radius: 0 });
        expect(hit.part).toBe(id);
      }
    }
  });

  it('führt die Scheibenwischer beim Abziehen an der offenen Haube vorbei', () => {
    set('car.hood');
    scene.updateMatrixWorld(true);
    const hood = world.object('car.hood')!;
    const ray = new THREE.Raycaster();
    for (const side of ['L', 'R']) {
      const part = world.registry.handle('car.wiper' + side)!;
      const travel = part.removeOffset!;
      ray.far = travel.length();
      ray.ray.direction.copy(travel).normalize();
      let hits = 0;
      // Each vertex follows a straight line. Check its entire travel.
      part.object.traverseVisible(mesh => {
        if (!(mesh instanceof THREE.Mesh)) return;
        const positions = mesh.geometry.attributes.position;
        for (let i = 0; i < positions.count; i++) {
          ray.ray.origin.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
          if (ray.intersectObject(hood).length) hits++;
        }
      });
      expect(hits, part.id).toBe(0);
    }
  });

  it('hebt Notrad, Ladeboden und Werkzeug über die Ladekante', () => {
    for (const item of ['bootFloor', 'spareWheel', 'jackKit']) {
      const part = world.registry.handle('car.' + item)!;
      const bounds = new THREE.Box3();
      for (let frame = 0; frame <= 32; frame++) {
        part.pose!(frame / 32);
        bounds.setFromObject(part.object);
        if (bounds.min.z < -1.91) expect(bounds.min.y, item).toBeGreaterThan(0.66);
      }
      expect(bounds.max.z, item).toBeLessThan(-2);
    }
  });
});
