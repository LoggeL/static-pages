import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { coverInTheWay, lookingAtEngine, sightPoints, standsBefore } from '../src/game/clutter';

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

describe('what gets out of the way of the engine', () => {
  const sprocket = v(-0.55, 0.8, 1.3);

  it('puts the fender cover aside when looking across it from the right', () => {
    expect(coverInTheWay(v(-1.35, 1.15, 1.45), sprocket, [sprocket])).toBe(true);
  });

  it('keeps the complete belt in view even after all upper pulley targets are handled', () => {
    const eye = v(-1.3, 0.69, 1.36);
    const look = v(-0.55, 0.59, 1.36);
    const last = v(-0.55, 0.55, 1.41);
    expect(coverInTheWay(eye, look, [last])).toBe(false);
    expect(coverInTheWay(eye, look, [last], true)).toBe(true);
    expect(coverInTheWay(v(-0.4, 2.2, 1.4), look, [last], true)).toBe(false);
  });

  it('leaves it alone when the engine bay is seen from above', () => {
    expect(coverInTheWay(v(-0.45, 2.3, 1.9), v(-0.12, 0.76, 1.38), [])).toBe(false);
  });

  it('leaves it alone from underneath and from across the workshop', () => {
    expect(coverInTheWay(v(-0.7, -0.6, 1.7), v(-0.4, 0.3, 1.36), [])).toBe(false);
    expect(coverInTheWay(v(-4, 2.4, 3.5), v(0, 0.7, 0.15), [])).toBe(false);
  });

  it('notices the open bonnet between the eye and the work, also right after it moved', () => {
    const lid = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    lid.add(panel);
    const tank = v(0, 0.9, 0.9);
    // never rendered yet: its matrices are brought up to date first
    lid.position.set(0, 1.8, 1.2);
    panel.rotation.x = -Math.PI / 2;
    expect(standsBefore(lid, v(0, 2.7, 1.5), [tank])).toBe(true);
    expect(standsBefore(lid, v(0, 1.3, 2.4), [tank])).toBe(false);
  });

  it('knows whether the camera looks at the engine or at the wheel', () => {
    expect(lookingAtEngine(sprocket)).toBe(true);
    expect(lookingAtEngine(v(-0.87, 0.32, 1.32))).toBe(false);
    expect(lookingAtEngine(v(0, 0.7, 0.15))).toBe(false);
  });

  it('keeps the looked-at point and the targets in sight', () => {
    const wanted = v(-0.4, 0.5, 1.5);
    const points = sightPoints(sprocket, [wanted]);
    expect(points.some((p) => p.equals(sprocket))).toBe(true);
    expect(points.some((p) => p.equals(wanted))).toBe(true);
    expect(points.length).toBeGreaterThan(5);
  });
});
