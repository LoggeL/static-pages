import * as THREE from 'three';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENGINE } from '../src/core/layout';
import { PARTS } from '../src/core/manifest';
import { createMaterials } from '../src/core/materials';
import { PartRegistry } from '../src/core/registry';
import type { ModelModule, PartHandle } from '../src/core/types';
import { buildBay } from '../src/models/car/bay';
import { freeEngine } from '../src/models/car/free-engine';
import { createCarMaterials } from '../src/models/car/materials';
import { CAM } from '../src/models/timing/dims';
import { buildEngine, setCamAngle } from '../src/models/timing/engine';
import { createMats } from '../src/models/timing/mats';
import { buildSensors } from '../src/models/timing/sensors';
import { freeDefinitions, type FreePart } from '../src/sandbox/parts';

// Only printed labels and surface grain need a browser. Use the actual geometry and registry.
vi.mock('../src/models/car/util', async original => ({
  ...await original<typeof import('../src/models/car/util')>(),
  canvasTexture: () => new THREE.Texture(),
}));
vi.mock('../src/models/timing/util', async original => ({
  ...await original<typeof import('../src/models/timing/util')>(),
  canvasTexture: () => new THREE.Texture(),
  grainTexture: () => new THREE.Texture(),
  label: () => new THREE.Group(),
}));

const car = new THREE.Group();
const engine = new THREE.Group();
const part = (name: string) => registry.handle('car.' + name)! as FreePart;
let registry: PartRegistry;
let free: FreePart[];

beforeAll(() => {
  const materials = createMaterials();
  const trim = createCarMaterials(materials);
  const metal = createMats(materials);
  const parts: PartHandle[] = [];
  car.add(buildBay(trim), engine);
  engine.add(buildEngine(metal, parts));
  buildSensors(metal, engine, parts);
  const modules: ModelModule[] = [
    { id: 'car', car, parts: freeEngine(trim, car) },
    { id: 'timing', car: engine, parts },
  ];
  const injected = freeDefinitions(modules);
  registry = new PartRegistry([...PARTS.filter(p => parts.some(part => part.id === p.id)), ...injected]);
  for (const module of modules) registry.add(module);
  free = injected.map(def => registry.handle(def.id)! as FreePart);
});

beforeEach(() => {
  for (const handle of registry.all()) registry.set(handle.id, 'mounted', false);
  setCamAngle(engine, 0);
  car.updateMatrixWorld(true);
});

describe('Motorraum im freien Modus', () => {
  it('setzt auch nach einer Umkehr mitten in der Bewegung jedes Bauteil auf seinen Sitz zurück', () => {
    expect(registry.missing()).toEqual([]);
    expect(new Set(free.map(p => p.id)).size).toBe(free.length);
    for (const { id, object, duration } of free) {
      const home = object.matrixWorld.clone();
      const elapsed = duration ?? 0.7;
      registry.set(id, 'removed');
      registry.update(elapsed * 0.62, 0);
      registry.set(id, 'mounted');
      registry.update(elapsed, 1);
      object.updateWorldMatrix(true, true);
      expect(object.matrixWorld.equals(home), id).toBe(true);
      registry.set(id, 'removed', false);
      expect(object.visible, id).toBe(id === 'car.batteryPositive');
      registry.set(id, 'mounted', false);
      object.updateWorldMatrix(true, true);
      expect(object.matrixWorld.equals(home), id).toBe(true);
    }
  });

  it('lässt nach dem Abnehmen des Deckels den Filter auf dem Dichtsitz liegen', () => {
    const lid = part('airboxLid');
    const filter = part('airFilter');
    const screws = free.filter(p => p.id.startsWith('car.airboxScrew'));
    expect(screws).toHaveLength(6);
    for (const screw of screws) {
      expect(lid.free.needs).toContain(screw.id);
      expect(screw.spinAxis?.y).toBe(1);
    }
    const before = new THREE.Box3().setFromObject(filter.object);
    registry.set(lid.id, 'removed', false);
    expect(filter.object.visible).toBe(true);
    expect(new THREE.Box3().setFromObject(filter.object).equals(before)).toBe(true);
    expect(before.min.y).toBeLessThan(new THREE.Box3().setFromObject(part('airbox').object).max.y);
    expect(filter.free.needs).toContain(lid.id);
  });

  it('lässt die vier Injektorbohrungen bis zum Boden der Hülsen offen', () => {
    const cover = part('camCover').object;
    const head = engine.getObjectByName('head')!;
    for (let i = 1; i <= 4; i++) {
      const center = registry.anchorWorld('car.injector' + i)!;
      const ray = new THREE.Raycaster(center, new THREE.Vector3(0, -1, 0));
      const [seat] = ray.intersectObjects([cover, head]);
      expect(seat.point.y).toBeCloseTo(0.732, 2);
    }
  });

  it('löst den G505 separat und nimmt danach den Halter zusammen mit der Haube ab', () => {
    const cover = part('camCover');
    const bracket = cover.object.getObjectByName('g505Bracket')!;
    const start = bracket.getWorldPosition(new THREE.Vector3());
    expect(cover.free.needs).toContain('timing.g505');
    registry.set('timing.g505', 'removed', false);
    expect(registry.handle('timing.g505')!.object.visible).toBe(false);
    expect(bracket.getWorldPosition(new THREE.Vector3())).toEqual(start);
    registry.set(cover.id, 'removed', false);
    expect(bracket.getWorldPosition(new THREE.Vector3()).y).toBeGreaterThan(start.y + 0.1);
    registry.set(cover.id, 'mounted', false);
    expect(registry.state('timing.g505')).toBe('removed');
    expect(bracket.getWorldPosition(new THREE.Vector3())).toEqual(start);
  });

  it('dreht die gekoppelten Wellen gegensinnig mit halber Kurbelwellendrehzahl', () => {
    const drive = engine.getObjectByName('camRotor0')!;
    const driven = engine.getObjectByName('camRotor1')!;
    const center = drive.getWorldPosition(new THREE.Vector3());
    expect(center.y).toBeCloseTo(ENGINE.crankY + CAM.y);
    expect(center.z).toBeCloseTo(ENGINE.crankZ + CAM.x);
    expect(part('camshaft').free.needs).toContain('timing.camSprocket');
    for (const degrees of [180, 360, 720, -90, 0]) {
      setCamAngle(engine, degrees);
      expect(drive.rotation.x).toBeCloseTo(THREE.MathUtils.degToRad(degrees) / 2);
      expect(driven.rotation.x).toBeCloseTo(-drive.rotation.x);
      expect(drive.getWorldPosition(new THREE.Vector3())).toEqual(center);
    }
  });
});
