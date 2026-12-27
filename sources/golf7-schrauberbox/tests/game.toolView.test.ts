import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAR } from '../src/core/layout';
import { createMaterials } from '../src/core/materials';
import { PartRegistry } from '../src/core/registry';
import type { PartHandle } from '../src/core/types';
import { planLever } from '../src/game/toolClearance';
import { ToolView, type ToolSpot } from '../src/game/toolView';
import { createToolModel } from '../src/models/workshop/tools';

function fixture() {
  const scene = new THREE.Scene();
  const materials = createMaterials();
  const view = new ToolView(scene, createToolModel, materials);
  const position = new THREE.Vector3(0, 0.06, 0);
  const cameraUp = new THREE.Vector3(0, 1, 0);
  const axis = new THREE.Vector3(0, 0, 1);
  const spot: ToolSpot = { position, cameraUp, axis, action: 'use' };
  const holder = scene.getObjectByName('game.tool')!;
  return { scene, materials, view, spot, holder };
}

describe('tool clearance and motion', () => {
  it('carries the wheel at both shoulders through the tilt and lets go at the floor', () => {
    const { scene, view, spot, holder } = fixture();
    const car = new THREE.Group();
    car.position.y = 1.2;
    const object = new THREE.Group();
    object.rotation.y = -Math.PI / 2;
    scene.add(car);
    car.add(object);
    const handle: PartHandle = {
      id: 'car.wheelFR', object, duration: 1.45, anchor: new THREE.Vector3(0, 0, 0.075),
      view: { dir: new THREE.Vector3(-1, 0, 0), distance: 1.55 },
    };
    view.stroke('hand', { ...spot, handle, action: 'remove' });
    const pair = holder.getObjectByName('tool.wheelGrips')!;
    expect(pair.children).toHaveLength(2);
    expect(pair.children[0].position.x).toBeLessThan(0);
    object.position.set(-1.6, -0.5, 1.3);
    object.rotateX(-Math.PI / 3);
    view.update(0.9);
    expect(holder.position.distanceTo(object.getWorldPosition(new THREE.Vector3()))).toBeLessThan(1e-6);
    expect(holder.quaternion.angleTo(object.getWorldQuaternion(new THREE.Quaternion()))).toBeLessThan(1e-6);
    pair.updateWorldMatrix(true, true);
    const inverse = pair.matrixWorld.clone().invert();
    const point = new THREE.Vector3();
    // Outer envelope of the tyre section, skipping tread grooves.
    const section = [[0.068, CAR.wheelRadius], [0.084, 0.312], [0.095, 0.302], [0.102, 0.284], [0.1025, 0.252]]
      .map(([z, radius]) => [z * CAR.tyreWidth / 0.205, radius]);
    for (const hand of pair.children) {
      let nearest = Infinity;
      let clearance = Infinity;
      hand.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        const transform = inverse.clone().multiply(node.matrixWorld);
        const pos = node.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          point.fromBufferAttribute(pos, i).applyMatrix4(transform);
          const r = Math.hypot(point.x, point.y);
          if (point.z < section[0][0]) nearest = Math.min(nearest, r);
          for (let j = 1; j < section.length; j++) {
            const [a, ra] = section[j - 1], [b, rb] = section[j];
            if (point.z >= a && point.z < b) {
              const radius = THREE.MathUtils.mapLinear(point.z, a, b, ra, rb);
              clearance = Math.min(clearance, r - radius);
            }
          }
        }
      });
      expect(nearest).toBeGreaterThanOrEqual(CAR.wheelRadius);
      expect(nearest).toBeLessThan(CAR.wheelRadius + 0.002);
      expect(clearance).toBeGreaterThanOrEqual(0);
    }
    view.update(0.51);
    expect(pair.children[1].position.z).toBeGreaterThan(0.03);
    view.update(0.05);
    expect(view.visible).toBe(false);
  });

  it('keeps the handle out of the side wall and above the floor throughout the stroke', () => {
    const { scene, view, spot, holder } = fixture();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.02, 2, 1));
    wall.position.x = 0.07;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(2, 0.02, 1));
    floor.position.y = -0.01;
    scene.add(floor, wall);
    view.stroke('ratchet', spot);
    const ratchet = holder.getObjectByName('tool.ratchet')!;
    const start = ratchet.localToWorld(new THREE.Vector3(0, 0.19, 0.057));
    let moved = 0;
    for (let i = 0; i < 68; i++) {
      view.update(0.01);
      const grip = ratchet.localToWorld(new THREE.Vector3(0, 0.19, 0.057));
      expect(grip.x + 0.014).toBeLessThan(0.06);
      expect(grip.y - 0.014).toBeGreaterThan(0);
      expect(ratchet.scale.lengthSq()).toBeCloseTo(3);
      moved = Math.max(moved, Math.abs(grip.x - start.x));
    }
    expect(moved).toBeGreaterThan(0.03);
    view.update(0.03);
    expect(view.visible).toBe(false);
  });

  it('uses the transformed instances and finds an extension for a recessed bolt', () => {
    const { scene } = fixture();
    const rim = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 4);
    for (let i = 0; i < 4; i++) {
      const wall = new THREE.Matrix4().makeScale(0.22, 0.02, 0.024).setPosition(0, 0.09, 0.057);
      rim.setMatrixAt(i, wall.premultiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2 * i)));
    }
    scene.add(rim);
    const plan = planLever(scene, undefined, new THREE.Matrix4(), { length: 0.21, depth: 0.057, radius: 0.015, extend: true }, 0, 0.34, 0, 0.05);
    expect(plan.extension).toBeGreaterThan(0.027);
    expect(plan.halfSweep).toBeCloseTo(0.34);
  });

  it('keeps the adjusting key aligned with the eccentric and never duplicates an installed pin', () => {
    const { scene, holder, view, spot } = fixture();
    const object = new THREE.Group();
    const eccentric = new THREE.Group();
    eccentric.name = 'timing.eccentric';
    object.add(eccentric);
    scene.add(object);
    const handle: PartHandle = {
      id: 'timing.tensioner', object, anchor: new THREE.Vector3(-0.009, -0.012, 0.0215),
      view: { dir: spot.axis, distance: 0.4 },
    };
    view.stroke('tensionerKey', { ...spot, handle });
    const key = holder.getObjectByName('tool.tensionerKey')!;
    const initial = key.getWorldQuaternion(new THREE.Quaternion());
    eccentric.rotation.z = 0.45;
    handle.anchor.applyQuaternion(eccentric.quaternion);
    view.update(0.35);
    expect(key.getWorldQuaternion(new THREE.Quaternion()).angleTo(initial)).toBeCloseTo(0.45);
    expect(key.position.z).toBe(0);
    expect(holder.position.distanceTo(handle.anchor)).toBeCloseTo(0.002, 6);
    view.stroke('lockSet', { ...spot, handle: { ...handle, id: 'timing.tensionerPin' }, action: 'install' });
    expect(view.visible).toBe(false);
    expect(holder.getObjectByName('tool.lockSet')).toBeUndefined();
  });

  it('uses the shorter bit holder instead of extending through a brake disc', () => {
    const { scene } = fixture();
    const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.018, 48));
    brake.rotation.x = Math.PI / 2;
    brake.position.z = 0.085;
    scene.add(brake);
    const plan = planLever(scene, undefined, new THREE.Matrix4(),
      { length: 0.20, depth: 0.067, radius: 0.015, extend: true, compact: 0.024 }, -0.5, 0.34, 0.05, 0.055);
    expect(plan.extension).toBeLessThan(0);
    expect(plan.lift).toBeGreaterThan(0.01);
    expect(plan.lift + plan.extension + 0.067 + 0.015).toBeLessThan(0.076);
  });

  it('keeps the socket on a withdrawing fastener and leaves the shared material untouched', () => {
    const { scene, materials, view, spot, holder } = fixture();
    const registry = new PartRegistry([{ id: 'bolt', label: 'Schraube', module: 'car', initial: 'mounted', kind: 'bolt' }]);
    const object = new THREE.Group();
    object.position.copy(spot.position);
    object.rotation.y = -Math.PI / 2;
    scene.add(object);
    const handle: PartHandle = {
      id: 'bolt', object, anchor: new THREE.Vector3(0, 0, 0.01), spinAxis: spot.axis,
      removeOffset: new THREE.Vector3(-0.09, 0, 0), view: { dir: new THREE.Vector3(-1, 0, 0), distance: 0.6 },
    };
    registry.add({ id: 'car', parts: [handle] });
    registry.set('bolt', 'removed');
    view.stroke('ratchet', { ...spot, handle, action: 'remove' });
    const socket = holder.getObjectByName('tool.drive')!;
    const axis = new THREE.Vector3(0, 0, 1).transformDirection(socket.matrixWorld);
    for (let i = 1; i < 70; i++) {
      registry.update(0.01, i / 100);
      view.update(0.01);
      socket.updateWorldMatrix(true, false);
      axis.set(0, 0, 1).transformDirection(socket.matrixWorld);
      expect(axis.x).toBeCloseTo(-1);
      const anchor = object.localToWorld(handle.anchor.clone());
      if (i >= 12 && i <= 56) expect(socket.getWorldPosition(new THREE.Vector3()).distanceTo(anchor)).toBeCloseTo(0.0065, 6);
      expect(materials.chrome.opacity).toBe(1);
      expect(materials.chrome.transparent).toBe(false);
    }
    registry.update(0.03, 0.72);
    expect(object.visible).toBe(false);
    expect(object.position.x).toBeCloseTo(-0.09);
  });

  it('spins the drive without whirling the impact body', () => {
    const { holder, view, spot } = fixture();
    view.stroke('impact', spot);
    const body = holder.getObjectByName('tool.impact')!;
    const drive = holder.getObjectByName('tool.drive')!;
    const initial = body.getWorldQuaternion(new THREE.Quaternion());
    view.update(0.24);
    expect(body.getWorldQuaternion(new THREE.Quaternion()).angleTo(initial)).toBeCloseTo(0);
    expect(Math.abs(drive.rotation.z)).toBeGreaterThan(0.1);
  });

  it('re-indexes the long handle through two crank revolutions', () => {
    const { holder, view, spot } = fixture();
    view.hold('crankSocket', spot);
    view.update(0.2);
    const bar = holder.getObjectByName('tool.crankSocket')!.parent!;
    const drive = holder.getObjectByName('tool.drive')!;
    for (let i = 0; i <= 200; i++) {
      const angle = Math.PI * 4 * i / 200;
      view.setTurn(angle);
      view.update(0.01);
      expect(Math.abs(bar.rotation.z)).toBeLessThanOrEqual(0.53);
      expect(bar.rotation.z + drive.rotation.z).toBeCloseTo(-angle, 7);
    }
    view.release();
    view.update(0.2);
    expect(view.visible).toBe(false);
  });

  it('seats the counterhold on the sprocket axis and clears it with the primary tool', () => {
    const { scene, holder, view, spot } = fixture();
    const object = new THREE.Group();
    scene.add(object);
    const gear: PartHandle = {
      id: 'timing.camSprocket', object, anchor: new THREE.Vector3(-0.05, 0.02, 0.014),
      view: { dir: spot.axis, distance: 0.5 },
    };
    view.stroke('ratchet', { ...spot, taskId: 'beltOff.camBolt', lookup: id => id === gear.id ? gear : undefined });
    const support = scene.getObjectByName('game.counterhold')!;
    expect(support.visible).toBe(true);
    expect(support.position.x).toBeCloseTo(0);
    expect(support.position.y).toBeCloseTo(0);
    expect(holder.visible).toBe(true);
    view.hide();
    expect(support.visible).toBe(false);
  });
});
