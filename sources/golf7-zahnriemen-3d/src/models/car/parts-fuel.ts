/**
 * Fuel filter on the right of the bay: two quick couplings with their lines, two bolts and a nut.
 * The filter is not disconnected from the car; undone, it is laid aside on top of the engine.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { bolt } from '../../core/geometry';
import type { PartHandle, PartId } from '../../core/types';
import type { CarMaterials } from './materials';
import { group, Hose, span, view } from './part-util';
import { add, Batch, canvasTexture, rod, vec } from './util';

/** Clear of the fender cover, whose inner edge is at x = -0.684. */
const HOME = vec(-0.6, 0.8, 1.04);
const ASIDE = vec(-0.24, 0.962, 1.17);
const ASIDE_TILT = THREE.MathUtils.degToRad(-76);
/** Height of the mounting ears above the filter origin. */
const EAR_Y = 0.04;
const BOLTS: [PartId, THREE.Vector3, 'hex' | 'nut'][] = [
  ['car.fuelFilterBolt1', vec(-0.654, 0.8435, 1.09), 'hex'],
  ['car.fuelFilterBolt2', vec(-0.532, 0.8435, 1.058), 'hex'],
  ['car.fuelFilterNut', vec(-0.582, 0.8435, 0.972), 'nut'],
];

const cyl = (r0: number, r1: number, h: number, n = 28): THREE.BufferGeometry => new THREE.CylinderGeometry(r0, r1, h, n);

export function fuelParts(m: CarMaterials, root: THREE.Group): PartHandle[] {
  const filter = group('car.fuelFilter', HOME.x, HOME.y, HOME.z);
  root.add(filter);

  const can = new THREE.MeshStandardMaterial({ color: 0xb9bfc6, roughness: 0.34, metalness: 0.85 });
  const batch = new Batch();
  batch.add(
    can,
    new THREE.LatheGeometry(
      [
        [0.001, -0.097],
        [0.03, -0.095],
        [0.045, -0.088],
        [0.05, -0.074],
        [0.05, 0.05],
        [0.047, 0.058],
        [0.001, 0.058],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      32,
    ),
  );
  batch.add(m.blackPlastic, cyl(0.053, 0.053, 0.02).translate(0, 0.064, 0), cyl(0.044, 0.052, 0.008).translate(0, 0.078, 0));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    batch.add(m.blackPlastic, new THREE.BoxGeometry(0.006, 0.024, 0.008).rotateY(-a).translate(Math.cos(a) * 0.053, 0.064, Math.sin(a) * 0.053));
  }
  for (const x of [-0.02, 0.02]) batch.add(m.blackPlastic, cyl(0.0085, 0.01, 0.016, 14).translate(x, 0.087, 0));
  batch.add(m.darkSteel, cyl(0.008, 0.008, 0.012, 6).translate(0, 0.085, -0.025));
  // clamping collar with three ears
  batch.add(m.darkSteel, new THREE.CylinderGeometry(0.0525, 0.0525, 0.022, 32, 1, true).translate(0, EAR_Y - 0.008, 0));
  for (const [, p] of BOLTS) {
    const to = vec(p.x - HOME.x, EAR_Y - 0.001, p.z - HOME.z);
    const flat = Math.hypot(to.x, to.z);
    const ear = new THREE.BoxGeometry(flat - 0.045, 0.006, 0.022);
    ear.translate((flat + 0.045) / 2, 0, 0);
    ear.rotateY(-Math.atan2(to.z, to.x)).translate(0, to.y, 0);
    batch.add(m.darkSteel, ear, cyl(0.012, 0.012, 0.006, 18).translate(to.x, to.y, to.z));
  }
  batch.into(filter, 'fuelFilter');

  const label = canvasTexture(256, 128, (c, w, h) => {
    c.fillStyle = '#e8e9ea';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#17191d';
    c.font = '800 36px Arial, sans-serif';
    c.textAlign = 'center';
    c.fillText('DIESEL', w / 2, 50);
    c.font = '600 20px Arial, sans-serif';
    c.fillText('Kraftstofffilter', w / 2, 82);
    for (let x = 40; x < w - 40; x += 7) c.fillRect(x, 96, x % 3 === 0 ? 4 : 2, 22);
  });
  const sticker = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0504, 0.0504, 0.066, 24, 1, true, -Math.PI / 2 - 0.8, 1.6),
    new THREE.MeshStandardMaterial({ map: label, roughness: 0.5 }),
  );
  sticker.position.y = -0.025;
  filter.add(sticker);

  // bracket on the body that stays behind
  const holder = new Batch();
  for (const [, p] of BOLTS) {
    holder.add(m.innerPaint, cyl(0.011, 0.011, 0.01, 18).translate(p.x, 0.8305, p.z));
    holder.add(m.innerPaint, rod(vec(p.x, 0.826, p.z), vec(-0.665, 0.755, 0.975), 0.007, 10));
    holder.add(m.gap, new THREE.CircleGeometry(0.0045, 12).rotateX(-Math.PI / 2).translate(p.x, 0.8357, p.z));
  }
  holder.add(m.innerPaint, new THREE.BoxGeometry(0.03, 0.14, 0.05).translate(-0.676, 0.72, 0.96));
  holder.into(root, 'fuelBracket');

  // -- bolts and nut ---------------------------------------------------------
  const parts: PartHandle[] = [];
  for (const [id, p, drive] of BOLTS) {
    const fastener = group(id, p.x, p.y, p.z);
    const body = bolt({ head: 0.013, length: 0.018, material: m.zinc, drive });
    if (drive === 'nut') {
      const stud = add(body, cyl(0.0036, 0.0036, 0.02, 10).rotateX(Math.PI / 2).translate(0, 0, 0.006), m.steel, 'stud');
      stud.userData.noPick = true;
    }
    body.rotation.x = -Math.PI / 2;
    fastener.add(body);
    root.add(fastener);
    parts.push({
      id,
      object: fastener,
      pose(t) {
        fastener.position.set(p.x, p.y + 0.06 * t, p.z);
        fastener.rotation.y = t * Math.PI * 8;
      },
      anchor: vec(0, 0.012, 0),
      // from straight above: the fender cover blocks any view from the side
      view: view(0.05, 0.9, 0.43, 0.55),
    });
  }

  // -- lines with quick couplings -------------------------------------------
  interface Line {
    id: PartId;
    port: THREE.Vector3;
    rest: THREE.Vector3;
    near: THREE.Vector3;
    end: THREE.Vector3;
    ring: THREE.Material;
    t: number;
    coupling: THREE.Group;
    hose: Hose;
    anchor: THREE.Vector3;
  }
  const lines: Line[] = (
    [
      ['car.fuelLineA', vec(-0.02, 0.096, 0), vec(-0.648, 0.93, 0.972), vec(-0.555, 0.93, 0.85), vec(-0.28, 0.855, 0.835), m.whiteish],
      ['car.fuelLineB', vec(0.02, 0.096, 0), vec(-0.556, 0.948, 0.966), vec(-0.49, 0.945, 0.848), vec(-0.26, 0.885, 0.848), m.bluePlastic],
    ] as const
  ).map(([id, port, rest, near, end, ring]) => {
    const line = group(id);
    root.add(line);
    const coupling = group('coupling');
    line.add(coupling);
    const cb = new Batch();
    cb.add(m.blackPlastic, cyl(0.0125, 0.0125, 0.028, 18).translate(0, 0.012, 0));
    cb.add(m.blackPlastic, cyl(0.0085, 0.01, 0.014, 14).translate(0, 0.031, 0));
    cb.add(ring, cyl(0.0138, 0.0138, 0.008, 18).translate(0, 0.019, 0));
    // squeeze tabs
    for (const s of [1, -1]) cb.add(ring, new RoundedBoxGeometry(0.006, 0.018, 0.012, 2, 0.002).translate(s * 0.0148, 0.008, 0));
    cb.into(coupling, 'coupling');
    const hose = new Hose(line, m.hose, 0.0075, 36);
    return { id, port, rest, near, end, ring, t: 0, coupling, hose, anchor: new THREE.Vector3() };
  });

  const up = vec(0, 1, 0);
  const upright = new THREE.Quaternion();
  const updateLines = (): void => {
    filter.updateMatrix();
    for (const line of lines) {
      const k = span(line.t, 0, 1);
      const at = line.port.clone().applyMatrix4(filter.matrix);
      at.lerp(line.rest, k);
      at.y += 0.045 * Math.sin(Math.PI * k);
      line.coupling.position.copy(at);
      line.coupling.quaternion.copy(filter.quaternion).slerp(upright, k);
      const axis = up.clone().applyQuaternion(line.coupling.quaternion);
      const top = at.clone().addScaledVector(axis, 0.036);
      const bend = top.clone().addScaledVector(axis, 0.022);
      const middle = bend.clone().lerp(line.near, 0.5);
      middle.y = Math.max(bend.y, line.near.y) + 0.012;
      line.hose.set([top, bend, middle, line.near, line.end]);
      line.anchor.copy(at).addScaledVector(axis, 0.02);
    }
  };

  let filterT = 0;
  const poseFilter = (t: number): void => {
    filterT = t;
    const k = span(filterT, 0, 1);
    filter.position.copy(HOME).lerp(ASIDE, k);
    filter.position.y += 0.11 * Math.sin(Math.PI * k);
    filter.rotation.set(0, 0, ASIDE_TILT * k);
    updateLines();
  };

  parts.push({
    id: 'car.fuelFilter',
    object: filter,
    pose: poseFilter,
    hideWhenRemoved: false,
    anchor: vec(-0.012, 0.05, 0.05),
    view: view(0.1, 0.88, 0.47, 0.85),
  });
  for (const line of lines) {
    parts.push({
      id: line.id,
      object: line.coupling.parent!,
      pose(t) {
        line.t = t;
        updateLines();
      },
      hideWhenRemoved: false,
      anchor: line.anchor,
      view: view(0.08, 0.89, 0.45, 0.6),
    });
  }
  return parts;
}
