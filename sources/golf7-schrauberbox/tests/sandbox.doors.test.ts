import * as THREE from 'three';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMaterials } from '../src/core/materials';
import { PartRegistry } from '../src/core/registry';
import { buildShell } from '../src/models/car/body';
import { buildDetails } from '../src/models/car/details';
import { freeDoors } from '../src/models/car/free-doors';
import { buildInterior } from '../src/models/car/interior';
import { createCarMaterials } from '../src/models/car/materials';
import { freeDefinitions } from '../src/sandbox/parts';

// The license plate and trim use a browser canvas. Keep the actual meshes.
vi.mock('../src/models/car/util', async importOriginal => ({
  ...await importOriginal<typeof import('../src/models/car/util')>(),
  canvasTexture: () => new THREE.Texture(),
}));

const corners = ['FL', 'FR', 'RL', 'RR'];
const car = new THREE.Group();
let registry: PartRegistry;
const part = (id: string) => registry.handle('car.' + id)!;
const operate = (id: string, open = true) => registry.set('car.' + id, open ? 'removed' : 'mounted', false);

beforeAll(() => {
  const m = createCarMaterials(createMaterials());
  car.add(buildShell(m), buildDetails(m), buildInterior(m));
  const module = { id: 'car' as const, car, parts: freeDoors(m, car) };
  registry = new PartRegistry(freeDefinitions([module]));
  registry.add(module);
});

beforeEach(() => {
  for (const handle of registry.all()) registry.set(handle.id, 'mounted', false);
  car.updateMatrixWorld(true);
});

describe('Türen und Innenraum', () => {
  it('nimmt Türgriff, Rahmen, Glas und Spiegel beim Öffnen und Aushängen mit', () => {
    expect(registry.missing()).toEqual([]);
    for (const corner of corners) {
      const door = part('door' + corner).object;
      const front = corner.startsWith('F');
      const side = corner[1];
      const suffix = (front ? 'Front.' : 'Rear.') + side;
      const glass = part('window' + corner).object;
      const before = registry.anchorWorld('car.window' + corner)!;
      expect(door.getObjectByName('doorHandle' + suffix)).toBeDefined();
      expect(door.getObjectByName('windowFrame' + suffix)).toBeDefined();
      expect(door.getObjectById(glass.id)).toBe(glass);
      if (front) expect(door.getObjectById(part('mirror' + side).object.id)).toBeDefined();
      operate('door' + corner);
      expect(door.visible).toBe(true);
      expect(Math.abs(registry.anchorWorld('car.window' + corner)!.x)).toBeGreaterThan(Math.abs(before.x) + 0.13);
      operate('doorCarrier' + corner);
      expect(door.parent!.visible).toBe(false);
      operate('doorCarrier' + corner, false);
      operate('door' + corner, false);
      expect(registry.anchorWorld('car.window' + corner)!.distanceTo(before)).toBeLessThan(1e-6);
    }
  });

  it('zeigt bei geöffneter Tür direkt auf das zugängliche Scharnier', () => {
    const ray = new THREE.Raycaster();
    for (const corner of corners) {
      operate('door' + corner);
      car.updateMatrixWorld(true);
      const carrier = part('doorCarrier' + corner);
      const centre = registry.anchorWorld(carrier.id)!;
      const { dir, distance } = carrier.view;
      ray.set(centre.addScaledVector(dir, distance), dir.clone().negate());
      const [hit] = ray.intersectObject(car);
      expect(registry.idOf(hit.object), corner).toBe(carrier.id);
      operate('door' + corner, false);
    }
  });

  it('versenkt nur das bewegliche Glas und setzt es exakt in seine Führung zurück', () => {
    for (const corner of corners) {
      const id = 'window' + corner;
      const glass = part(id).object as THREE.Mesh;
      const rest = glass.geometry.attributes.position.array.slice();
      const bounds = () => new THREE.Box3().setFromObject(glass);
      const top = bounds().max.y;
      operate(id);
      expect(glass.visible).toBe(true);
      expect(bounds().max.y).toBeLessThan(top - 0.23);
      if (corner.startsWith('R')) {
        const quarter = car.getObjectByName('glassQuarter.' + corner[1])!;
        expect(new THREE.Box3().setFromObject(quarter).max.y).toBeGreaterThan(bounds().max.y + 0.1);
      }
      operate(id, false);
      expect(glass.geometry.attributes.position.array).toEqual(rest);
    }
  });

  it('klappt jede Lehne einzeln um und zieht den Vordersitz zuerst auf den Schienen vor', () => {
    const bounds = (id: string) => new THREE.Box3().setFromObject(part(id).object);
    for (const side of ['L', 'R']) {
      const bench = 'backrestR' + side;
      const opposite = 'backrestR' + (side === 'L' ? 'R' : 'L');
      const upright = bounds(bench);
      const other = bounds(opposite);
      operate(bench);
      expect(part(bench).object.visible).toBe(true);
      expect(bounds(bench).max.y).toBeLessThan(upright.max.y - 0.25);
      expect(bounds(bench).max.z).toBeGreaterThan(upright.max.z + 0.25);
      expect(bounds(opposite)).toEqual(other);
      operate(bench, false);
      expect(bounds(bench)).toEqual(upright);

      const seat = part('seatF' + side);
      const home = seat.object.position.clone();
      seat.pose!(0.35);
      expect(seat.object.position.x).toBeCloseTo(home.x);
      expect(seat.object.position.z).toBeGreaterThan(home.z + 0.15);
      seat.pose!(1);
      expect(Math.abs(seat.object.position.x)).toBeGreaterThan(0.9);
      expect(seat.object.position.y).toBeGreaterThan(home.y + 0.08);
      seat.pose!(0);
      expect(seat.object.position).toEqual(home);
    }
  });

  it('hält Türen und Vordersitze während des Ausbaus von der Hebebühne frei', () => {
    const p = new THREE.Vector3();
    for (const corner of corners) {
      const order = ['door' + corner, 'doorCarrier' + corner];
      if (corner.startsWith('F')) order.push('seat' + corner);
      for (const id of order) {
        const handle = part(id);
        let clearance = Infinity;
        for (let frame = 0; frame <= 20; frame++) {
          handle.pose!(frame / 20);
          handle.object.updateWorldMatrix(true, true);
          handle.object.traverseVisible(mesh => {
            if (!(mesh instanceof THREE.Mesh)) return;
            const positions = mesh.geometry.attributes.position;
            for (let i = 0; i < positions.count; i++) {
              p.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
              const x = Math.abs(p.x);
              const z = Math.abs(p.z);
              if (x < 1 || z > 0.3) continue;
              const post = Math.max(1.25 - x, x - 1.45, z - 0.15);
              const slide = Math.max(1.175 - x, x - 1.37, z - 0.145, p.y - 0.55);
              const pad = Math.max(1.155 - x, x - 1.181, z - 0.07, p.y - 0.47);
              const control = Math.max(1.241 + p.x, -1.463 - p.x, 0.148 - p.z, p.z - 0.294, p.y - 1.42);
              clearance = Math.min(clearance, post, slide, pad, control);
            }
          });
        }
        expect(clearance, id).toBeGreaterThan(0.005);
        operate(id);
      }
    }
  });
});
