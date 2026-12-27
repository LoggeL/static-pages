/** Shared handling for loose hardware in the engine bay. Coordinates are in car space. */
import * as THREE from 'three';
import type { FreeInfo, FreePart } from '../../sandbox/parts';
import { group, span, view } from './part-util';

type XYZ = [number, number, number];
type Motion = Omit<FreeInfo, 'zone' | 'label'> & {
  /** Initial straight withdrawal stroke and optional second stroke once clear. */
  pull?: XYZ;
  carry?: XYZ;
  turn?: XYZ;
  /** Direction and range of the close-up. */
  look?: [number, number, number, number];
  duration?: number;
};

export function hardware(
  node: THREE.Group, id: string, label: string, seat: XYZ,
  {
    pull = [0, 0.095, 0], carry = [0, 0.055, 0.048], turn = [0.09, 0, 0],
    look = [0.14, 1, 0.46, 0.52], duration = 0.72, needs = ['car.hood'], ...info
  }: Motion = {},
): FreePart {
  // The merged meshes are authored in car coordinates. Keep the extraction pivot at the
  // socket (especially important when rotating a screw or swinging a long hose aside).
  const pivot = group(id, ...seat);
  node.parent?.add(pivot);
  pivot.add(node);
  node.position.sub(pivot.position);
  const home = pivot.position.clone();
  const up = new THREE.Vector3(...pull);
  const travel = new THREE.Vector3(...carry);
  const handle: FreePart = {
    id, object: pivot, anchor: new THREE.Vector3(),
    free: { label, zone: 'engine', needs, ...info },
    view: view(...look), duration, removeOffset: up,
  };
  if (info.kind === 'bolt' || info.kind === 'nut') {
    handle.spinAxis = up.clone().normalize();
  } else {
    handle.pose = (t) => {
      const lifted = span(t, 0, 0.57);
      const clear = span(t, 0.43, 1);
      pivot.position.copy(home).addScaledVector(up, lifted).addScaledVector(travel, clear);
      pivot.rotation.set(turn[0] * clear, turn[1] * clear, turn[2] * clear);
    };
  }
  return handle;
}
