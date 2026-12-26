/** Special tools that stay on the engine: crankshaft stop and locking pins. Face coordinates. */
import * as THREE from 'three';
import type { PartHandle } from '../../core/types';
import { CAM, CAM_LOCK, CRANK_BORE, HPP, HPP_LOCK, onCircle, TENS, TENSION_PIN } from './dims';
import type { Mats } from './mats';
import { capsule, circle, extrudeG, handle, label, ringShape, Sculpt } from './util';

export function buildLocks(mats: Mats, face: THREE.Group, parts: PartHandle[]): (pointer: number) => void {
  // -------------------------------------------------------------------------
  // T10490: plate on the crankshaft sprocket, pin into the bore of the sealing flange
  // -------------------------------------------------------------------------
  const crank = new THREE.Group();
  {
    const { u, v, w } = CRANK_BORE;
    const s = new Sculpt();
    const plate = capsule(0, 0, 0.0292, u, v, 0.0115);
    plate.holes.push(circle(0.0162, 0, 0, true), circle(0.00345, 0, 0.0225, true));
    s.add(extrudeG(plate, 0.0176, 0.027, 0.0016, 24), mats.toolBlack);
    // Toothed finger grip around the central socket opening.
    s.add(extrudeG(ringShape(0.023, 0.0179), 0.027, 0.041, 0.001, 32), mats.toolSteel);
    for (let i = 0; i < 28; i++) {
      const [x, y] = onCircle(0, 0, 0.0229, i * 360 / 28);
      s.cyl(0.001, 0.012, mats.toolSteel, [x, y, 0.034], 'z', 8);
    }
    for (const a of [135, 315]) {
      const at = onCircle(0, 0, 0.0245, a);
      s.cyl(0.0034, 0.016, mats.toolSteel, [at[0], at[1], 0.01], 'z', 12);
      s.cyl(0.0046, 0.011, mats.toolBlack, [at[0], at[1], 0.032], 'z', 16);
      s.cyl(0.002, 0.0007, mats.screwRecess, [at[0], at[1], 0.0377], 'z', 6);
    }
    // Sliding pin with a ball knob. The small end engages the sealing flange.
    s.cyl(0.0098, 0.019, mats.toolSteel, [u, v, 0.029], 'z', 24);
    s.cyl(0.0046, 0.059 - w + 0.006, mats.toolSteel, [u, v, (0.059 + w - 0.006) / 2], 'z', 20);
    s.add(new THREE.SphereGeometry(0.012, 24, 16), mats.toolRed, { at: [u, v, 0.063] });
    crank.add(s.group('crankLock'));
    const text = label(['T10490'], 0.022, 0.006, { color: '#f4f4f4' });
    text.position.set(u * 0.535, v * 0.535, 0.0272);
    text.rotation.z = Math.atan2(v, u) - Math.PI / 2;
    crank.add(text);
  }
  face.add(crank);
  handle(parts, 'timing.crankLock', crank, {
    anchor: [CRANK_BORE.u, CRANK_BORE.v, 0.074],
    dir: [-0.92, 0.16, 0.36],
    distance: 0.42,
    remove: [0, 0, 0.11],
  });

  // -------------------------------------------------------------------------
  // The same stepped T10492 pin is used at the cam dog and at the pump hub.
  for (const [id, wheel, lock, camera] of [
    ['timing.camLock', CAM, CAM_LOCK, [-0.8, 0.58, -0.16]],
    ['timing.pumpLock', HPP, HPP_LOCK, [-0.82, 0.55, 0.16]],
  ] as const) {
    const [u, v] = onCircle(wheel.x, wheel.y, lock.radius, lock.angle);
    const pin = new THREE.Group();
    pin.position.set(u, v, 0);
    const s = new Sculpt();
    s.lathe([[0, -0.048], [0.0029, -0.048], [0.00355, -0.0473], [0.00355, -0.007],
      [0.00375, -0.0066], [0.00375, 0.026], [0, 0.026]], mats.toolSteel);
    s.lathe([[0, 0.025], [0.0094, 0.025], [0.0105, 0.026], [0.0105, 0.047],
      [0.0097, 0.048], [0, 0.048]], mats.toolBlack);
    s.torus(0.01045, 0.00045, mats.toolSteel, [0, 0, 0.029], 'z', 28);
    s.cyl(0.0023, 0.0212, mats.screwRecess, [0, 0, 0.0415], 'y', 16);
    pin.add(s.group('lockingPin'));
    const text = label(['T10492'], 0.016, 0.0052, {color: '#e9e9e7'});
    text.position.z = 0.0483;
    pin.add(text);
    face.add(pin);
    handle(parts, id, pin, {
      anchor: [0, 0, 0.048], dir: [...camera], distance: 0.4,
      remove: [0, 0, 0.074],
    });
  }

  // T10265 comes out along the bore. Its long handle stays to the right,
  // leaving the socket on the bottom left accessible to the angle key.
  const pin = new THREE.Group();
  const carrier = new THREE.Group();
  carrier.position.set(TENS.x, TENS.y, 0);
  face.add(carrier);
  const [u, v] = onCircle(0, 0, TENSION_PIN.radius, TENSION_PIN.angle);
  pin.position.set(u, v, 0);
  const s = new Sculpt();
  s.tube([[0, 0, 0.005], [0, 0, 0.073], [0.004, -0.0016, 0.078],
    [0.019, -0.0078, 0.078], [0.036, -0.0147, 0.078]], 0.00155, mats.toolSteel, 22, 8);
  s.rod([0.03, -0.0122, 0.078], [0.084, -0.0343, 0.078], 0.0032, mats.toolYellow, 12);
  pin.add(s.group('tensionerPin'));
  carrier.add(pin);
  handle(parts, 'timing.tensionerPin', pin, {
    anchor: [0.04, -0.0163, 0.078],
    dir: [-0.93, 0.28, -0.22],
    distance: 0.34,
    remove: [0, 0, 0.063],
  });
  return (pointer) => {
    carrier.rotation.z = -THREE.MathUtils.clamp(pointer, -1, 1) * 0.53;
  };
}
