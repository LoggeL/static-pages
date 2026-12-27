/**
 * Right-front diesel filter and its two line retainers.
 * During access the lines stay connected and travel with the complete housing.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { bolt } from '../../core/geometry';
import type { PartHandle, PartId } from '../../core/types';
import type { CarMaterials } from './materials';
import { group, Hose, span, view } from './part-util';
import { Batch, canvasTexture, vec } from './util';

/** Clear of the fender cover, whose inner edge is at x = -0.684. */
const HOME = vec(-0.618, 0.754, 1.643);
const ASIDE = vec(-0.214, 0.978, 1.445);
const ASIDE_TILT = THREE.MathUtils.degToRad(-81);
const EAR_Y = 0.04;
const BOLTS: [PartId, THREE.Vector3, 'hex' | 'nut'][] = [
  ['car.fuelFilterBolt1', vec(-0.659, 0.7975, 1.585), 'hex'],
  ['car.fuelFilterBolt2', vec(-0.557, 0.7975, 1.687), 'hex'],
  ['car.fuelFilterNut', vec(-0.553, 0.7975, 1.617), 'nut'],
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
  // Flanged cap, five recessed lid screws and the three fuel line elbows.
  batch.add(m.darkSteel, cyl(0.054, 0.052, 0.008).translate(0, 0.056, 0));
  batch.add(can, cyl(0.054, 0.054, 0.007, 40).translate(0, 0.063, 0));
  batch.add(can, cyl(0.042, 0.046, 0.004, 32).translate(0, 0.067, 0));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.24;
    const x = Math.cos(a) * 0.047;
    const z = Math.sin(a) * 0.047;
    batch.add(m.darkSteel, cyl(0.0046, 0.0058, 0.004, 10).translate(x, 0.068, z));
    batch.add(m.gap, cyl(0.0025, 0.0025, 0.001, 6).translate(x, 0.07, z));
  }
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.021;
    const z = -i * 0.009;
    batch.add(m.steel, cyl(0.007, 0.0085, 0.016, 14).translate(x, 0.076, z));
    batch.add(m.blackPlastic, new RoundedBoxGeometry(0.017, 0.018, 0.034, 2, 0.006).translate(x, 0.086, z - 0.008));
    batch.add(m.blackPlastic, cyl(0.009, 0.009, 0.02, 14).rotateX(Math.PI / 2).translate(x, 0.086, z - 0.027));
    batch.add(i === 0 ? m.bluePlastic : m.greyPlastic, cyl(0.0098, 0.0098, 0.006, 14).rotateX(Math.PI / 2).translate(x, 0.086, z - 0.021));
  }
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
  const carrier = new THREE.Shape();
  carrier.absarc(0, 0, 0.077, 0, 2 * Math.PI, false);
  const relief = new THREE.Path();
  relief.absarc(0, 0, 0.056, 0, 2 * Math.PI, true);
  carrier.holes.push(relief);
  const carrierPlate = new THREE.ExtrudeGeometry(carrier, {
    depth: 0.003, bevelEnabled: false, curveSegments: 22,
  }).rotateX(-Math.PI / 2);
  holder.add(m.darkSteel, carrierPlate.translate(HOME.x, 0.765, HOME.z));
  holder.add(m.darkSteel, new THREE.CylinderGeometry(0.077, 0.076, 0.018, 40, 1, true).translate(HOME.x, 0.757, HOME.z));
  for (const [, p, drive] of BOLTS) {
    holder.add(m.darkSteel, cyl(0.011, 0.014, 0.024, 18).translate(p.x, 0.778, p.z));
    if (drive === 'nut') holder.add(m.steel, cyl(0.0036, 0.0036, 0.018, 10).translate(p.x, 0.795, p.z));
    else holder.add(m.gap, new THREE.CircleGeometry(0.0045, 12).rotateX(-Math.PI / 2).translate(p.x, 0.7902, p.z));
  }
  for (const z of [1.605, 1.682]) {
    holder.add(m.innerPaint, new RoundedBoxGeometry(0.056, 0.014, 0.034, 1, 0.004).translate(-0.702, 0.751, z));
    holder.add(m.innerPaint, new RoundedBoxGeometry(0.014, 0.138, 0.034, 1, 0.004).translate(-0.723, 0.686, z));
    holder.add(m.zinc, cyl(0.007, 0.007, 0.007, 6).translate(-0.715, 0.761, z));
  }
  holder.add(m.innerPaint, new THREE.BoxGeometry(0.069, 0.025, 0.198).translate(-0.72, 0.61, 1.651));
  holder.into(root, 'fuelBracket');

  // -- bolts and nut ---------------------------------------------------------
  const parts: PartHandle[] = [];
  for (const [id, p, drive] of BOLTS) {
    const fastener = group(id, p.x, p.y, p.z);
    const body = bolt({ head: 0.013, length: 0.018, material: m.zinc, drive });
    body.rotation.x = -Math.PI / 2;
    fastener.add(body);
    root.add(fastener);
    parts.push({
      id,
      object: fastener,
      removeOffset: vec(0, 0.06, 0),
      spinAxis: vec(0, 1, 0),
      anchor: vec(0, 0.012, 0),
      // from straight above: the fender cover blocks any view from the side
      view: view(0.05, 0.9, 0.43, 0.55),
    });
  }

  // Both retaining clips stay around the hoses when released. Their pick mesh
  // is independent of the hoses, so the two targets stay distinct on touch screens.
  const retainers = [
    { id: 'car.fuelLineA', at: vec(-0.423, 0.875, 1.06), free: vec(-0.354, 0.841, 1.026) },
    { id: 'car.fuelLineB', at: vec(-0.521, 0.923, 1.361), free: vec(-0.478, 0.941, 1.364) },
  ].map(({ id, at, free }) => {
    const clip = group(id, at.x, at.y, at.z);
    const clipBatch = new Batch();
    clipBatch.add(m.greyPlastic, new RoundedBoxGeometry(0.063, 0.005, 0.014, 1, 0.002).translate(0, -0.009, 0));
    clipBatch.add(m.blackPlastic, new RoundedBoxGeometry(0.063, 0.005, 0.014, 1, 0.002).translate(0, 0.009, 0));
    for (const x of [-0.03, -0.01, 0.01, 0.03]) {
      clipBatch.add(m.blackPlastic, new THREE.BoxGeometry(0.0035, 0.018, 0.014).translate(x, 0, 0));
    }
    clipBatch.add(m.greyPlastic, new THREE.BoxGeometry(0.011, 0.007, 0.01).translate(-0.028, 0.013, 0));
    clipBatch.into(clip, 'retainer');
    root.add(clip);
    return { id, at, free, clip, t: 0 };
  });
  const hoses = [-1, 0, 1].map((i) => ({
    hose: new Hose(root, m.hose, 0.007, 44),
    port: vec(i * 0.021, 0.086, -i * 0.009 - 0.035),
    offset: i * 0.02,
  }));

  hoses.forEach(({ hose }, i) => { hose.mesh.name = `filterHose${i + 1}`; });

  let filterT = 0;
  const updateLines = (): void => {
    filter.updateMatrix();
    const [a, b] = retainers;
    // Keep clips square to the free run. After release the forward one
    // follows the filter across the head instead of staying over the belt.
    a.clip.position.copy(a.at).lerp(a.free, a.t);
    b.clip.position.copy(b.at).lerp(b.free, b.t).lerp(vec(-0.18, 0.986, 1.29), filterT);
    b.clip.position.y += 0.084 * Math.sin(filterT * Math.PI);
    b.clip.quaternion.copy(filter.quaternion);
    for (const { hose, port, offset } of hoses) {
      const start = port.clone().applyMatrix4(filter.matrix);
      const bend = start.clone().add(vec(0.003, 0.004, -0.039));
      const middle = vec(offset, 0, 0).applyQuaternion(b.clip.quaternion).add(b.clip.position);
      const near = a.clip.position.clone().add(vec(offset, 0, 0));
      const spanPoint = middle.clone().lerp(near, 0.49);
      spanPoint.y = Math.max(middle.y, near.y) + 0.031;
      spanPoint.x -= 0.039 * (1 - filterT);
      spanPoint.z += 0.022 * a.t;
      spanPoint.x += 0.026 * a.t;
      spanPoint.lerp(vec(-0.273 + offset, 0.953, 1.208), filterT);
      const guide = vec(-0.442 + offset + 0.053 * a.t, 0.918 + 0.011 * a.t, 1.123);
      guide.lerp(vec(-0.278 + offset, 0.856, 1.089), filterT);
      // Lift the free span over the exhaust temperature sender before laying it down.
      guide.y += 0.024 * Math.sin(filterT * Math.PI);
      hose.set([
        start, bend, middle, spanPoint, guide, near,
        vec(-0.407 + offset, 0.856, 0.954), vec(-0.362 + offset, 0.84, 0.867),
      ]);
    }
  };

  parts.push({
    id: 'car.fuelFilter',
    object: filter,
    pose(t) {
      // Lift straight up out of the three mounting bosses; rotate only once
      // the bottom of the can is above the pump and drive cover.
      const k = span(t, 0.39, 1);
      filterT = k;
      filter.position.copy(HOME).lerp(ASIDE, k);
      filter.position.y += 0.218 * span(t, 0, 0.39) * (1 - k) + 0.104 * Math.sin(Math.PI * k);
      filter.rotation.set(0, 0, ASIDE_TILT * k);
      updateLines();
    },
    hideWhenRemoved: false,
    anchor: vec(0.01, 0.067, 0.027),
    view: view(0.1, 0.88, 0.47, 0.63),
  });
  for (const line of retainers) {
    parts.push({
      id: line.id,
      object: line.clip,
      pose(t) {
        line.t = span(t, 0, 1);
        updateLines();
      },
      hideWhenRemoved: false,
      anchor: vec(0, 0.011, 0),
      view: view(0.08, 0.93, 0.3, 0.49),
    });
  }
  return parts;
}
