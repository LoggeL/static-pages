/** Special tools that stay on the engine: crankshaft stop and locking pins. Face coordinates. */
import * as THREE from 'three';
import type { PartHandle } from '../../core/types';
import { CAM, CAM_LOCK, CRANK_BORE, HPP, HPP_LOCK, onCircle, TENS } from './dims';
import type { Mats } from './mats';
import { capsule, circle, extrudeG, handle, label, rad, Sculpt } from './util';

/** Knurled grip: a many sided cylinder with grooves. */
function knurl(s: Sculpt, material: THREE.Material, at: [number, number], radius: number, w0: number, w1: number): void {
  s.cyl(radius, w1 - w0, material, [at[0], at[1], (w0 + w1) / 2], 'z', 14);
  const n = 3;
  for (let i = 1; i <= n; i++) s.torus(radius, 0.00075, material, [at[0], at[1], w0 + ((w1 - w0) * i) / (n + 1)], 'z', 24);
}

export function buildLocks(mats: Mats, face: THREE.Group, parts: PartHandle[]): void {
  // -------------------------------------------------------------------------
  // T10490: plate on the crankshaft sprocket, pin into the bore of the sealing flange
  // -------------------------------------------------------------------------
  const crank = new THREE.Group();
  {
    const { u, v, w } = CRANK_BORE;
    const s = new Sculpt();
    const plate = capsule(0, 0, 0.0292, u, v, 0.0115);
    plate.holes.push(circle(0.0152, 0, 0, true));
    s.add(extrudeG(plate, 0.0176, 0.027, 0.0016, 24), mats.toolBlack);
    // pins into the threaded holes of the sprocket, with knurled thumb screws
    for (const a of [135, 315]) {
      const at = onCircle(0, 0, 0.022, a);
      s.cyl(0.0034, 0.016, mats.toolSteel, [at[0], at[1], 0.01], 'z', 12);
      knurl(s, mats.toolSteel, at, 0.0064, 0.027, 0.035);
    }
    // sleeve and locking pin
    s.cyl(0.0098, 0.014, mats.toolSteel, [u, v, 0.031], 'z', 20);
    s.cyl(0.0046, 0.036 - w + 0.006, mats.toolSteel, [u, v, (0.036 + w - 0.006) / 2], 'z', 16);
    knurl(s, mats.toolRed, [u, v], 0.0105, 0.039, 0.056);
    s.cyl(0.0075, 0.004, mats.toolSteel, [u, v, 0.058], 'z', 16);
    crank.add(s.group('crankLock'));
    const text = label(['T10490'], 0.034, 0.01, { color: '#f4f4f4' });
    text.position.set(u * 0.55, v * 0.55, 0.0272);
    text.rotation.z = rad(45);
    crank.add(text);
  }
  face.add(crank);
  handle(parts, 'timing.crankLock', crank, {
    anchor: [CRANK_BORE.u, CRANK_BORE.v, 0.058],
    dir: [-0.92, 0.16, 0.36],
    distance: 0.42,
    remove: [0, 0, 0.11],
  });

  // -------------------------------------------------------------------------
  // 3359: camshaft locking pin
  // -------------------------------------------------------------------------
  const cam = new THREE.Group();
  {
    const [u, v] = onCircle(CAM.x, CAM.y, CAM_LOCK.radius, CAM_LOCK.angle);
    cam.position.set(u, v, 0);
    const s = new Sculpt();
    s.cyl(0.0041, 0.066, mats.toolSteel, [0, 0, -0.016], 'z', 16);
    s.cyl(0.0078, 0.005, mats.toolSteel, [0, 0, 0.019], 'z', 20);
    knurl(s, mats.toolRed, [0, 0], 0.0088, 0.0215, 0.05);
    s.cyl(0.0062, 0.006, mats.toolSteel, [0, 0, 0.053], 'z', 16);
    s.torus(0.0092, 0.002, mats.toolSteel, [0, 0, 0.0645], 'y', 24);
    cam.add(s.group('camLock'));
    const text = label(['3359'], 0.022, 0.0085, { color: '#ffffff' });
    text.position.set(-0.0089, 0, 0.036);
    text.rotation.set(0, -Math.PI / 2, 0);
    cam.add(text);
  }
  face.add(cam);
  handle(parts, 'timing.camLock', cam, {
    anchor: [0, 0, 0.05],
    dir: [-0.8, 0.58, -0.16],
    distance: 0.46,
    remove: [0, 0, 0.09],
  });

  // -------------------------------------------------------------------------
  // T10492: high pressure pump locking pin
  // -------------------------------------------------------------------------
  const pump = new THREE.Group();
  {
    const [u, v] = onCircle(HPP.x, HPP.y, HPP_LOCK.radius, HPP_LOCK.angle);
    pump.position.set(u, v, 0);
    const s = new Sculpt();
    s.cyl(0.0036, 0.064, mats.toolSteel, [0, 0, -0.015], 'z', 16);
    s.cyl(0.0068, 0.005, mats.toolSteel, [0, 0, 0.019], 'z', 20);
    knurl(s, mats.toolBlue, [0, 0], 0.0076, 0.0215, 0.046);
    s.cyl(0.0048, 0.008, mats.toolSteel, [0, 0, 0.05], 'z', 14);
    // cross handle
    s.cyl(0.0033, 0.034, mats.toolSteel, [0, 0, 0.054], 'x', 10);
    for (const side of [-1, 1]) s.cyl(0.0045, 0.005, mats.toolBlue, [side * 0.017, 0, 0.054], 'x', 12);
    pump.add(s.group('pumpLock'));
    const text = label(['T10492'], 0.022, 0.0068, { color: '#ffffff' });
    text.position.set(0, 0.0078, 0.034);
    text.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
    pump.add(text);
  }
  face.add(pump);
  handle(parts, 'timing.pumpLock', pump, {
    anchor: [0, 0, 0.05],
    dir: [-0.82, 0.55, 0.16],
    distance: 0.44,
    remove: [0, 0, 0.09],
  });

  // -------------------------------------------------------------------------
  // T10265: pin that holds the tensioner eccentric
  // -------------------------------------------------------------------------
  const pin = new THREE.Group();
  {
    const [u, v] = onCircle(TENS.x, TENS.y, 0.0185, 285);
    pin.position.set(u, v, 0);
    const s = new Sculpt();
    s.cyl(0.0021, 0.04, mats.toolSteel, [0, 0, 0.02], 'z', 12);
    s.cyl(0.0038, 0.01, mats.toolYellow, [0, 0, 0.038], 'z', 14);
    s.torus(0.0078, 0.0018, mats.toolYellow, [0, -0.0072, 0.0445], 'x', 24);
    pin.add(s.group('tensionerPin'));
  }
  face.add(pin);
  handle(parts, 'timing.tensionerPin', pin, {
    anchor: [0, -0.008, 0.046],
    dir: [-0.93, 0.28, -0.22],
    distance: 0.3,
    remove: [0, 0, 0.065],
  });
}
