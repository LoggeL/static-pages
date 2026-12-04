/**
 * Screws and nuts. Local axis = +Z (out of the joint), z = 0 is the seat under the head,
 * the thread runs toward -Z.
 */
import * as THREE from 'three';
import type { Mats } from './mats';
import { cylG, extrudeG, latheZ, polyShape, Sculpt, threadG, torusG, wear, type Wear, circle } from './util';

export interface ScrewOptions {
  /** Corner radius of the head. */
  head: number;
  height?: number;
  /** Flange / washer radius under the head. */
  flange?: number;
  drive: 'hex' | 'twelve' | 'torx' | 'cap';
  /** Thread length and radius. */
  length: number;
  thread: number;
  material?: THREE.Material;
  /** Gets a worn and a new look. */
  singleUse?: boolean;
}

export interface Fastener {
  group: THREE.Group;
  /** z of the highest point of the head. */
  top: number;
  wear?: Wear;
}

function star(points: number, outer: number, inner: number): THREE.Shape {
  const list: [number, number][] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2;
    const r = i % 2 ? inner : outer;
    list.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  return polyShape(list);
}

export function screw(mats: Mats, o: ScrewOptions): Fastener {
  const single = o.singleUse === true;
  const material = single ? mats.boltOld : (o.material ?? mats.screw);
  const height = o.height ?? o.head * 0.95;
  const s = new Sculpt();
  let z = 0;
  if (o.flange) {
    const t = Math.max(0.0014, o.flange * 0.22);
    s.add(
      latheZ(
        [
          [0.0001, 0],
          [o.flange, 0],
          [o.flange, t * 0.6],
          [o.flange * 0.86, t],
          [0.0001, t],
        ],
        24,
      ),
      material,
    );
    z = t;
  }
  const R = o.head;
  const top = z + height;
  if (o.drive === 'hex') {
    s.add(
      latheZ(
        [
          [0.0001, z],
          [R, z],
          [R, top - R * 0.14],
          [R * 0.84, top],
          [R * 0.55, top],
          [R * 0.5, top - R * 0.12],
          [0.0001, top - R * 0.12],
        ],
        6,
      ),
      material,
    );
  } else if (o.drive === 'twelve') {
    s.add(extrudeG(star(12, R, R * 0.86), z, top, R * 0.08), material);
    s.add(cylG(R * 0.5, R * 0.5, 0.0006, 'z', 16), mats.screwRecess, { at: [0, 0, top] });
  } else {
    const rr = o.drive === 'cap' ? R * 0.92 : R;
    s.add(
      latheZ(
        [
          [0.0001, z],
          [rr, z],
          [rr, top - rr * 0.25],
          [rr * 0.72, top],
          [0.0001, top],
        ],
        20,
      ),
      material,
    );
    s.add(extrudeG(star(6, rr * 0.55, rr * 0.38), top - 0.0004, top + 0.0003, 0), mats.screwRecess);
  }
  s.add(threadG(o.thread, o.length, o.thread * 0.52, 8), material);
  const group = s.group('screw');
  const result: Fastener = { group, top };
  if (single) {
    // new screws: bright coating with a blue patch of thread locking compound
    const patch = new THREE.Mesh(new THREE.CylinderGeometry(o.thread * 1.04, o.thread * 1.04, o.length * 0.34, 12, 1, true), mats.lockPatch);
    patch.rotation.x = Math.PI / 2;
    patch.position.z = -o.length * 0.72;
    group.add(patch);
    const w = wear();
    w.swap(group, mats.boltOld, mats.boltNew);
    w.only(patch, 'new');
    result.wear = w;
  }
  return result;
}

export interface NutOptions {
  /** Corner radius. */
  head: number;
  height: number;
  flange?: number;
  bore: number;
  singleUse?: boolean;
  material?: THREE.Material;
}

export function nut(mats: Mats, o: NutOptions): Fastener {
  const single = o.singleUse === true;
  const material = single ? mats.boltOld : (o.material ?? mats.screw);
  const s = new Sculpt();
  let z = 0;
  if (o.flange) {
    const t = o.height * 0.2;
    const ring = new THREE.Shape();
    ring.absarc(0, 0, o.flange, 0, Math.PI * 2, false);
    ring.holes.push(circle(o.bore, 0, 0, true));
    s.add(extrudeG(ring, 0, t, 0.0005), material);
    z = t;
  }
  const hex: [number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    hex.push([o.head * Math.cos(a), o.head * Math.sin(a)]);
  }
  const shape = polyShape(hex);
  shape.holes.push(circle(o.bore, 0, 0, true));
  s.add(extrudeG(shape, z, o.height, o.head * 0.1), material);
  s.add(torusG(o.bore * 1.05, o.bore * 0.09, 'z', 6, 24), material, { at: [0, 0, o.height - 0.0002] });
  const group = s.group('nut');
  const result: Fastener = { group, top: o.height };
  if (single) {
    // new self locking nuts carry a coloured ring
    const ring = new THREE.Mesh(torusG(o.head * 0.62, 0.0007, 'z', 6, 24), mats.lockPatch);
    ring.position.z = o.height;
    group.add(ring);
    const w = wear();
    w.swap(group, mats.boltOld, mats.boltNew);
    w.only(ring, 'new');
    result.wear = w;
  }
  return result;
}
