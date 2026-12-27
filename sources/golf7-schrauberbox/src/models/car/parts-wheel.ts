/** Four road wheels with their five bolts, and the original right-front wheel arch liner. */
import * as THREE from 'three';
import { bolt } from '../../core/geometry';
import { CAR } from '../../core/layout';
import type { PartHandle } from '../../core/types';
import { wellGeometry } from './chassis';
import { smoothstep } from './math';
import type { CarMaterials } from './materials';
import { group, span, view } from './part-util';
import { ARCH } from './shape';
import { mirrorX } from './surface';
import { add, Batch, merge, tubeGeo, vec } from './util';
import { atCorner, BOLT_CIRCLE, BOLT_SEAT, boltAngle, buildWheel } from './wheels';

export type Corner = 'FR' | 'FL' | 'RL' | 'RR';

export function wheelMotion(
  wheel: THREE.Group,
  world: THREE.Group,
  liftHeight: () => number,
  corner: Corner = 'FR',
): PartHandle {
  const side = corner.endsWith('L') ? 1 : -1;
  const front = corner.startsWith('F');
  const id = 'car.wheel' + corner;
  const home = wheel.position.clone();
  const fitted = wheel.quaternion.clone();
  // Share the wheel geometry, without its five separate bolt handles. The stored
  // wheel rests face up next to the trolley and stays put as the lift moves.
  const stored = wheel.clone();
  stored.name = corner === 'FR' ? 'car.storedWheel' : 'car.storedWheel' + corner;
  stored.visible = false;
  stored.userData.partId = id;
  // On the driver's side the two rolling tool cabinets occupy the outer aisle.
  stored.position.set(side < 0 ? CAR.storedWheelX : 1.48, CAR.tyreWidth / 2, front ? CAR.storedWheelZ : -CAR.storedWheelZ);
  stored.quaternion.copy(fitted).multiply(new THREE.Quaternion().setFromAxisAngle(vec(1, 0, 0), -Math.PI / 2));
  wheel.userData.storagePoint = stored.position.clone();
  world.add(stored);

  return {
    id,
    object: wheel,
    duration: 1.45,
    pose(t, preview) {
      // Pull axially until clear of the hub and arch. Only then tip the
      // wheel over and lower it to floor height, reversing on installation.
      const clear = span(t, 0, 0.32);
      const carry = span(t, 0.16, 0.96);
      const lower = span(t, 0.26, 1);
      const tilt = span(t, side < 0 ? 0.45 : 0.56, 0.92);
      const a = tilt * Math.PI / 2;
      const support = CAR.wheelRadius * Math.cos(a) + CAR.tyreWidth / 2 * Math.sin(a);
      const height = liftHeight();
      wheel.position.set(
        THREE.MathUtils.lerp(home.x + side * 0.25 * clear, stored.position.x, carry),
        Math.max(support, THREE.MathUtils.lerp(home.y + height, support, lower)) - height,
        THREE.MathUtils.lerp(home.z, stored.position.z, carry),
      );
      wheel.quaternion.slerpQuaternions(fitted, stored.quaternion, tilt);
      stored.visible = preview === true || t === 1;
    },
    anchor: vec(0, 0, 0.075),
    view: view(side * 0.95, 0.16, front ? 0.27 : -0.27, 1.55),
  };
}

// One shared draw geometry for the twenty rotating wheel bolts, including the
// length of shank through the wheel casting and the threaded section at its end.
let lugGeometry: THREE.BufferGeometry | undefined;
function wheelBolt(material: THREE.Material): THREE.BufferGeometry {
  if (lugGeometry) return lugGeometry;
  const lug = bolt({ head: 0.019, length: 0.077, material });
  const pieces = lug.children.map(child => {
    child.updateMatrix();
    return (child as THREE.Mesh).geometry.clone().applyMatrix4(child.matrix);
  });
  for (let k = 0; k < 10; k++) {
    pieces.push(new THREE.TorusGeometry(0.0058, 0.00055, 3, 10).translate(0, 0, -0.076 + k * 0.0016));
  }
  lugGeometry = merge(pieces);
  return lugGeometry;
}

export function wheelParts(
  m: CarMaterials,
  root: THREE.Group,
  world: THREE.Group,
  liftHeight: () => number,
  corner: Corner = 'FR',
): PartHandle[] {
  const side = corner.endsWith('L') ? 1 : -1;
  const front = corner.startsWith('F');
  const wheel = group('car.wheel' + corner);
  wheel.add(buildWheel(m));
  atCorner(wheel, side, front ? CAR.frontAxleZ : CAR.rearAxleZ);
  root.add(wheel);
  // Clone for the floor before adding the bolts. The other three corners have
  // a side/axle suffix, while the guided job keeps its existing save keys.
  const parts: PartHandle[] = [wheelMotion(wheel, world, liftHeight, corner)];
  for (let i = 0; i < 5; i++) {
    const a = boltAngle(i);
    const id = 'car.wheelBolt' + (corner === 'FR' ? '' : corner) + (i + 1);
    const part = group(id, Math.cos(a) * BOLT_CIRCLE, Math.sin(a) * BOLT_CIRCLE, BOLT_SEAT);
    add(part, wheelBolt(m.zinc), m.zinc, 'wheelBolt');
    wheel.add(part);
    parts.push({
      id,
      object: part,
      removeOffset: vec(0, 0, 0.096),
      spinAxis: vec(0, 0, 1),
      anchor: vec(0, 0, 0.016),
      view: view(side, 0.1, front ? 0.12 : -0.12, 0.65),
    });
  }
  return parts;
}

export function linerParts(m: CarMaterials, root: THREE.Group): PartHandle[] {
  const z0 = CAR.frontAxleZ;
  const liner = group('car.liner');
  root.add(liner);

  // pressed in at the top, under the body-side bolts of the engine mount
  // The cut-out also has to clear the caliper as the liner slides off.
  const shell = wellGeometry(z0, ARCH.front, 0.685, 0.87, -8, 188, 0.202, (x, degrees) =>
    x < 0.77 ? 0.044 * smoothstep(38, 62, degrees) * (1 - smoothstep(120, 142, degrees)) : 0,
  );
  const batch = new Batch();
  batch.add(m.liner, mirrorX(shell.barrel), mirrorX(shell.wall));
  const at = (x: number, r: number, degrees: number): THREE.Vector3 => {
    const a = THREE.MathUtils.degToRad(degrees);
    return vec(x, ARCH.y + Math.sin(a) * r, z0 + Math.cos(a) * r);
  };
  // pressed ribs on the visible side
  for (const r of [0.22, 0.29]) {
    const pts = Array.from({ length: 13 }, (_, i) => at(-0.686, r, 6 + i * 14));
    batch.add(m.liner, tubeGeo(pts, 0.004, 48, 6));
  }
  for (const degrees of [30, 90, 150]) batch.add(m.liner, tubeGeo([at(-0.686, 0.207, degrees), at(-0.686, 0.31, degrees)], 0.004, 2, 6));

  const screws: [THREE.Vector3, boolean][] = [
    [at(-0.855, 0.358, 14), true],
    [at(-0.855, 0.358, 55), true],
    [at(-0.855, 0.358, 125), true],
    [at(-0.855, 0.358, 166), true],
    [at(-0.707, 0.337, 40), false],
    [at(-0.707, 0.337, 140), false],
  ];
  for (const [p, onLip] of screws) {
    if (onLip) {
      const degrees = THREE.MathUtils.radToDeg(Math.atan2(p.y - ARCH.y, p.z - z0));
      const centre = at(-0.85, 0.366, degrees);
      const tab = new THREE.BoxGeometry(0.006, 0.042, 0.036);
      tab.rotateX(-THREE.MathUtils.degToRad(degrees - 90));
      batch.add(m.liner, tab.translate(centre.x, centre.y, centre.z));
    } else {
      batch.add(m.liner, new THREE.CylinderGeometry(0.017, 0.019, 0.023, 20).rotateZ(Math.PI / 2).translate(p.x + 0.011, p.y, p.z));
    }
  }
  batch.into(liner, 'linerShell');

  const home = liner.position.clone();
  const anchor = vec(-0.686, ARCH.y + 0.232, z0);
  const parts: PartHandle[] = [
    {
      id: 'car.liner',
      object: liner,
      duration: 0.95,
      pose(t) {
        // Flex the plastic ends inward to unhook the arch lip. Keep the hub
        // inside the opening until even the inner wall is clear of the car.
        const flex = 0.06 * (span(t, 0, 0.18) - span(t, 0.77, 1));
        liner.position.copy(home);
        liner.scale.z = 1 - flex;
        liner.position.z += z0 * flex;
        liner.position.x -= 0.3 * span(t, 0.14, 0.84);
        liner.position.y -= 0.021 * span(t, 0, 0.2) + 0.199 * span(t, 0.69, 1);
      },
      anchor,
      view: view(-0.96, 0.04, 0.28, 1.35),
    },
  ];

  const screwMaterial = new THREE.MeshStandardMaterial({ color: 0x959ca5, roughness: 0.4, metalness: 0.9 });
  screws.forEach(([p], i) => {
    const screw = group(`car.linerScrew${i + 1}`, p.x - 0.001, p.y, p.z);
    const body = bolt({ head: 0.013, length: 0.02, material: screwMaterial, drive: 'torx' });
    body.rotation.y = -Math.PI / 2;
    screw.add(body);
    // wide washer so that the screw reads against the black liner
    add(screw, new THREE.CylinderGeometry(0.0115, 0.0115, 0.0018, 24).rotateZ(Math.PI / 2).translate(0.0008, 0, 0), m.darkSteel, 'washer');
    liner.add(screw);
    parts.push({
      id: `car.linerScrew${i + 1}`,
      object: screw,
      removeOffset: vec(-0.055, 0, 0),
      spinAxis: vec(-1, 0, 0),
      anchor: vec(-0.01, 0, 0),
      // looking slightly toward the arch side the screw sits on, so the lip does not cover it
      view: view(-0.97, -0.1, p.z > z0 ? -0.2 : 0.2, 0.65),
    });
  });
  return parts;
}
