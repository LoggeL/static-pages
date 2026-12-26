/** Right front corner: wheel with its five bolts, wheel arch liner with its six screws. */
import * as THREE from 'three';
import { bolt } from '../../core/geometry';
import { CAR } from '../../core/layout';
import type { PartHandle, PartId } from '../../core/types';
import { wellGeometry } from './chassis';
import { smoothstep } from './math';
import type { CarMaterials } from './materials';
import { group, span, view } from './part-util';
import { ARCH } from './shape';
import { mirrorX } from './surface';
import { add, Batch, tubeGeo, vec } from './util';
import { atCorner, BOLT_CIRCLE, BOLT_SEAT, boltAngle, buildHub, buildWheel } from './wheels';

export function wheelMotion(wheel: THREE.Group, world: THREE.Group, liftHeight: () => number): PartHandle {
  const home = wheel.position.clone();
  const fitted = wheel.quaternion.clone();
  // Share the wheel geometry, without its five separate bolt handles. The stored
  // wheel rests face up next to the trolley and stays put as the lift moves.
  const stored = wheel.clone();
  stored.name = 'car.storedWheel';
  stored.visible = false;
  stored.traverse(node => { node.raycast = () => {}; });
  stored.position.set(CAR.storedWheelX, CAR.tyreWidth / 2, CAR.storedWheelZ);
  stored.quaternion.copy(fitted).multiply(new THREE.Quaternion().setFromAxisAngle(vec(1, 0, 0), -Math.PI / 2));
  world.add(stored);

  return {
    id: 'car.wheelFR',
    object: wheel,
    duration: 1.45,
    pose(t, preview) {
      // Pull axially until clear of the hub and arch. Only then tip the
      // wheel over and lower it to floor height, reversing on installation.
      const clear = span(t, 0, 0.32);
      const carry = span(t, 0.16, 0.96);
      const lower = span(t, 0.26, 1);
      const tilt = span(t, 0.45, 0.92);
      const a = tilt * Math.PI / 2;
      const support = CAR.wheelRadius * Math.cos(a) + CAR.tyreWidth / 2 * Math.sin(a);
      const height = liftHeight();
      wheel.position.set(
        THREE.MathUtils.lerp(home.x - 0.25 * clear, stored.position.x, carry),
        THREE.MathUtils.lerp(home.y + height, support, lower) - height,
        THREE.MathUtils.lerp(home.z, stored.position.z, carry),
      );
      wheel.quaternion.slerpQuaternions(fitted, stored.quaternion, tilt);
      stored.visible = preview === true || t === 1;
    },
    anchor: vec(0, 0, 0.075),
    view: view(-0.95, 0.16, 0.27, 1.55),
  };
}

export function wheelParts(m: CarMaterials, root: THREE.Group, world: THREE.Group, liftHeight: () => number): PartHandle[] {
  const hub = buildHub(m, true);
  atCorner(hub, -1, CAR.frontAxleZ);
  root.add(hub);

  const wheel = group('car.wheelFR');
  wheel.add(buildWheel(m));
  atCorner(wheel, -1, CAR.frontAxleZ);
  root.add(wheel);
  const parts: PartHandle[] = [wheelMotion(wheel, world, liftHeight)];

  const boltMaterial = new THREE.MeshStandardMaterial({ color: 0xaab0b8, roughness: 0.32, metalness: 0.92 });
  for (let i = 0; i < 5; i++) {
    const a = boltAngle(i);
    const part = group(`car.wheelBolt${i + 1}`, Math.cos(a) * BOLT_CIRCLE, Math.sin(a) * BOLT_CIRCLE, BOLT_SEAT);
    part.add(bolt({ head: 0.019, length: 0.028, material: boltMaterial }));
    wheel.add(part);
    parts.push({
      id: `car.wheelBolt${i + 1}` as PartId,
      object: part,
      removeOffset: vec(0, 0, 0.075),
      spinAxis: vec(0, 0, 1),
      anchor: vec(0, 0, 0.016),
      view: view(-1, 0.1, 0.12, 0.65),
    });
  }
  return parts;
}

export function linerParts(m: CarMaterials, root: THREE.Group): PartHandle[] {
  const z0 = CAR.frontAxleZ;
  const liner = group('car.liner');
  root.add(liner);

  // pressed in at the top, under the body-side bolts of the engine mount
  const shell = wellGeometry(z0, ARCH.front, 0.695, 0.87, -8, 188, 0, (x, degrees) =>
    x < 0.77 ? 0.044 * smoothstep(38, 62, degrees) * (1 - smoothstep(120, 142, degrees)) : 0,
  );
  const batch = new Batch();
  batch.add(m.liner, mirrorX(shell.barrel), mirrorX(shell.wall));
  const at = (x: number, r: number, degrees: number): THREE.Vector3 => {
    const a = THREE.MathUtils.degToRad(degrees);
    return vec(x, ARCH.y + Math.sin(a) * r, z0 + Math.cos(a) * r);
  };
  // pressed ribs on the visible side
  for (const r of [0.2, 0.29]) {
    const pts = Array.from({ length: 13 }, (_, i) => at(-0.7, r, 6 + i * 14));
    batch.add(m.liner, tubeGeo(pts, 0.007, 48, 6));
  }
  for (const degrees of [30, 90, 150]) batch.add(m.liner, tubeGeo([at(-0.699, 0.18, degrees), at(-0.699, 0.31, degrees)], 0.006, 2, 6));

  const screws: [THREE.Vector3, boolean][] = [
    [at(-0.855, 0.358, 14), true],
    [at(-0.855, 0.358, 55), true],
    [at(-0.855, 0.358, 125), true],
    [at(-0.855, 0.358, 166), true],
    [at(-0.707, 0.25, 40), false],
    [at(-0.707, 0.25, 140), false],
  ];
  for (const [p, onLip] of screws) {
    if (onLip) {
      const degrees = THREE.MathUtils.radToDeg(Math.atan2(p.y - ARCH.y, p.z - z0));
      const centre = at(-0.85, 0.366, degrees);
      const tab = new THREE.BoxGeometry(0.006, 0.042, 0.036);
      tab.rotateX(-THREE.MathUtils.degToRad(degrees - 90));
      batch.add(m.liner, tab.translate(centre.x, centre.y, centre.z));
    } else {
      batch.add(m.liner, new THREE.CylinderGeometry(0.019, 0.022, 0.012, 20).rotateZ(Math.PI / 2).translate(p.x + 0.004, p.y, p.z));
    }
  }
  batch.into(liner, 'linerShell');

  const home = liner.position.clone();
  const anchor = vec(-0.704, ARCH.y + 0.232, z0);
  const parts: PartHandle[] = [
    {
      id: 'car.liner',
      object: liner,
      duration: 0.95,
      pose(t) {
        liner.position.copy(home);
        liner.position.x -= 0.3 * span(t, 0.2, 1);
        liner.position.y -= 0.1 * span(t, 0, 0.5) + 0.12 * span(t, 0.5, 1);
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
      id: `car.linerScrew${i + 1}` as PartId,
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
