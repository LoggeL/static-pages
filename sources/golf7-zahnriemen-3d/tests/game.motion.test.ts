import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { EngineRun, IDLE_RPM } from '../src/core/engineRun';
import { CAR, LIFT } from '../src/core/layout';
import { createMaterials } from '../src/core/materials';
import type { Sound, Task } from '../src/core/types';
import { LiveInteraction } from '../src/game/live';
import { ToolView } from '../src/game/toolView';
import { SceneWorld } from '../src/game/world';
import { wheelMotion } from '../src/models/car/parts-wheel';
import { atCorner } from '../src/models/car/wheels';

const silent: Sound = { play() {}, loop() {}, setMuted() {} };

function setupWheel() {
  const car = new THREE.Group();
  const floor = new THREE.Group();
  const wheel = new THREE.Group();
  atCorner(wheel, -1, CAR.frontAxleZ);
  car.add(wheel);
  let y = 0;
  const handle = wheelMotion(wheel, floor, () => y);
  const world = new SceneWorld(new THREE.Scene(), [{
    id: 'car', car, world: floor, parts: [handle],
    effects: { liftHeight: value => { y = value; } },
  }], [{ id: handle.id, label: 'Rad', initial: 'mounted', kind: 'component', module: 'car' }], silent);
  const parked = floor.getObjectByName('car.storedWheel')!;
  world.setLift('mid', false);
  return { world, handle, wheel, parked };
}

describe('Vorderrad', () => {
  it('zieht das Rad axial von der Nabe, kippt es erst im Freien und bleibt über dem Boden', () => {
    const { wheel, parked, handle, world } = setupWheel();
    const start = wheel.position.clone();
    const up = new THREE.Vector3(0, 1, 0);
    const normal = new THREE.Vector3();
    const centre = new THREE.Vector3();
    world.registry.set(handle.id, 'removed');
    for (let frame = 0; frame < 147; frame++) {
      world.update(0.01);
      wheel.getWorldPosition(centre);
      normal.set(0, 0, 1).applyQuaternion(wheel.quaternion);
      const vertical = Math.abs(normal.dot(up));
      const height = CAR.wheelRadius * Math.sqrt(Math.max(0, 1 - vertical ** 2)) + CAR.tyreWidth / 2 * vertical;
      expect(centre.y).toBeGreaterThanOrEqual(height - 1e-7);
      if (centre.x > start.x - 0.1) {
        expect(centre.y).toBeCloseTo(CAR.wheelRadius + LIFT.mid);
        expect(centre.z).toBeCloseTo(start.z);
      }
      if (vertical > 0.01) expect(centre.x).toBeLessThan(-CAR.halfWidth - CAR.wheelRadius);
      expect(wheel.visible).not.toBe(parked.visible);
    }
    expect(parked.visible).toBe(true);
    expect(centre.distanceTo(parked.position)).toBeLessThan(1e-6);
    expect(normal.dot(up)).toBeCloseTo(1);
  });

  it('lässt das abgelegte Rad beim Hub und bei der Einbauvorschau liegen und kehrt zur Nabe zurück', () => {
    const { wheel, parked, handle, world } = setupWheel();
    const start = wheel.position.clone();
    world.registry.set(handle.id, 'removed', false);
    const position = parked.getWorldPosition(new THREE.Vector3());
    for (const lift of ['up', 'down', 'mid'] as const) {
      world.setLift(lift, false);
      expect(parked.getWorldPosition(new THREE.Vector3())).toEqual(position);
      expect(parked.visible).toBe(true);
    }
    world.syncPreviews(new Set([handle.id]));
    expect(parked.visible).toBe(true);
    expect(wheel.position.distanceTo(start)).toBeLessThan(1e-6);
    world.apply([{ kind: 'part', part: handle.id, state: 'mounted' }]);
    world.update(0.01);
    expect(parked.visible).toBe(false);
    expect(wheel.getWorldPosition(new THREE.Vector3()).distanceTo(position)).toBeLessThan(0.001);
    for (let i = 0; i < 150; i++) world.update(0.01);
    expect(wheel.visible).toBe(true);
    expect(wheel.position.distanceTo(start)).toBeLessThan(1e-6);
  });
});

describe('Werkzeug und Minispiel', () => {
  function interaction(spec: Task['interaction']) {
    const scene = new THREE.Scene();
    const world = new SceneWorld(scene, [], [], silent);
    const tool = new ToolView(scene, () => null, createMaterials());
    const live = new LiveInteraction(world, silent, tool, {
      id: 'test', label: 'Prüfung', tool: 'torqueWrench', targets: ['bolt'], each: 'use', interaction: spec,
    });
    return { world, tool, live };
  }

  it('verarbeitet den Folgewinkel als Winkel ab dem Klick des Drehmomentschlüssels', () => {
    const { tool, live } = interaction({ type: 'torque', nm: 20, degrees: 45 });
    const trace = vi.spyOn(tool, 'setTurn');
    live.progress(20);
    const click = trace.mock.lastCall![0];
    live.angleAfterTorque(20);
    live.angleAfterTorque(45);
    expect(trace.mock.lastCall![0] - click).toBeCloseTo(Math.PI / 4);
    live.finish(true);
    live.angleAfterTorque(68);
    expect(trace).toHaveBeenCalledTimes(3);
  });

  it('setzt die Kurbelwelle bei Abbruch ohne Winkelsprung auf die Ausgangslage zurück', () => {
    const { world, live } = interaction({ type: 'crank', turns: 2 });
    live.progress(263);
    expect(world.value('crankAngle')).toBeCloseTo(263);
    live.finish(false);
    expect(world.value('crankAngle')).toBe(0);
  });
});

describe('Probelauf', () => {
  it('dreht nach dem Anlassen mit der Leerlaufdrehzahl und läuft beim Abstellen aus', () => {
    const run = new EngineRun();
    run.setRunning(true);
    run.update(0.5);
    expect(run.speed).toBeGreaterThan(0);
    expect(run.speed).toBeLessThan(IDLE_RPM * 6);
    run.update(0.36);
    expect(run.speed).toBeGreaterThan(IDLE_RPM * 6);
    run.update(1.5);
    const start = run.angle;
    run.update(1);
    expect(run.angle - start).toBeCloseTo(IDLE_RPM * 6);
    run.setRunning(false);
    run.update(0.2);
    expect(run.speed).toBeGreaterThan(0);
    expect(run.speed).toBeLessThan(IDLE_RPM * 6);
    run.update(0.4);
    expect(run.speed).toBe(0);
    const stop = run.angle;
    expect(stop).toBeGreaterThan(start + IDLE_RPM * 6);
    expect(run.update(1)).toBe(false);
    expect(run.angle).toBe(stop);
  });

  it('startet bei einem Sprung zum Probelauf direkt im Leerlauf und setzt beim Verlassen zurück', () => {
    const run = new EngineRun();
    run.setRunning(true, true);
    run.update(1);
    expect(run.angle).toBeCloseTo(IDLE_RPM * 6);
    run.setRunning(false, true);
    expect(run.update(1)).toBe(false);
    expect(run.angle).toBe(0);
  });
});
