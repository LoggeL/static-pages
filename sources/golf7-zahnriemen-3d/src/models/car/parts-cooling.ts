/**
 * Lower radiator hose with its retaining clip, reached from below, and the coolant that pours out of
 * it into the drain pan on the floor.
 */
import * as THREE from 'three';
import type { PartHandle } from '../../core/types';
import type { CarMaterials } from './materials';
import { group, Hose, span, view } from './part-util';
import { add, Batch, rod, vec } from './util';

/** Radiator spigot the hose is clipped onto. */
const SPIGOT = vec(-0.41, 0.325, 1.8);
/** Mounted run from the radiator back to the engine. */
const MOUNTED = [SPIGOT, vec(-0.43, 0.318, 1.752), vec(-0.505, 0.332, 1.718), vec(-0.522, 0.45, 1.716), vec(-0.5, 0.57, 1.72)];
/** Pulled off: the radiator end hangs down and back, above the drain pan. */
const OPEN = [vec(-0.49, 0.262, 1.625), vec(-0.505, 0.292, 1.685), vec(-0.515, 0.35, 1.718), vec(-0.522, 0.45, 1.716), vec(-0.5, 0.57, 1.72)];
/** Surface of the coolant in the pan, above the workshop floor. */
const PAN_LEVEL = 0.07;

export interface CoolingSystem {
  parts: PartHandle[];
  setFlow(on: boolean): void;
  setLift(metres: number): void;
  update(dt: number, time: number): void;
}

export function coolingParts(m: CarMaterials, root: THREE.Group): CoolingSystem {
  const hosePart = group('car.coolantHose');
  root.add(hosePart);
  const hose = new Hose(hosePart, m.hose, 0.023, 48);
  const collar = group('hoseEnd');
  hosePart.add(collar);
  const cb = new Batch();
  cb.add(m.blackPlastic, new THREE.CylinderGeometry(0.0275, 0.0275, 0.03, 24, 1, true).translate(0, 0.016, 0));
  cb.add(m.zinc, new THREE.TorusGeometry(0.0262, 0.0028, 8, 28).rotateX(Math.PI / 2).translate(0, 0.036, 0));
  cb.into(collar, 'hoseEnd');
  const mouth = add(collar, new THREE.RingGeometry(0.014, 0.025, 24).rotateX(Math.PI / 2), m.rubber, 'hoseMouth');
  mouth.castShadow = false;

  // engine end of the hose and the open spigot behind it
  add(root, rod(vec(-0.5, 0.565, 1.72), vec(-0.47, 0.62, 1.66), 0.028), m.blackPlastic, 'hoseOutlet');
  add(root, rod(vec(-0.416, 0.325, 1.862), vec(-0.41, 0.325, 1.79), 0.018), m.blackPlastic, 'hoseSpigot');
  add(root, new THREE.TorusGeometry(0.019, 0.003, 8, 20).translate(-0.41, 0.325, 1.795), m.greyPlastic, 'spigotRing');

  const anchor = new THREE.Vector3();
  const end = new THREE.Vector3();
  const along = new THREE.Vector3();
  const up = vec(0, 1, 0);
  let hoseT = 0;
  const poseHose = (t: number): void => {
    hoseT = t;
    const pull = span(t, 0, 0.35);
    const drop = span(t, 0.3, 1);
    const points = MOUNTED.map((p, i) => {
      const q = p.clone();
      // first straight off the spigot, then swung down
      if (i < 2) q.z -= 0.045 * pull * (1 - drop);
      return q.lerp(OPEN[i], drop);
    });
    hose.set(points);
    end.copy(points[0]);
    along.copy(points[1]).sub(points[0]).normalize();
    collar.position.copy(end);
    collar.quaternion.setFromUnitVectors(up, along);
    anchor.copy(end).addScaledVector(along, 0.045);
  };

  const clip = group('car.coolantHoseClip', SPIGOT.x - 0.003, SPIGOT.y, SPIGOT.z - 0.012);
  root.add(clip);
  const clipMaterial = new THREE.MeshStandardMaterial({ color: 0xc9cfd5, roughness: 0.3, metalness: 0.9 });
  // spring wire clip: open ring with two bent ears pointing down
  const ring = new THREE.TorusGeometry(0.0295, 0.0036, 8, 36, Math.PI * 1.7);
  ring.rotateZ(-Math.PI / 2 + Math.PI * 0.15);
  const kb = new Batch();
  kb.add(clipMaterial, ring);
  for (const s of [1, -1]) {
    kb.add(clipMaterial, rod(vec(s * 0.0135, -0.026, 0), vec(s * 0.006, -0.047, 0.004), 0.0036, 8));
    kb.add(clipMaterial, new THREE.SphereGeometry(0.0048, 10, 8).translate(s * 0.006, -0.048, 0.004));
  }
  kb.into(clip, 'hoseClip');
  const clipHome = clip.position.clone();

  // -- the stream ------------------------------------------------------------
  const streamMaterial = m.coolant.clone();
  streamMaterial.transparent = true;
  streamMaterial.opacity = 0.82;
  streamMaterial.emissive = new THREE.Color(0x4a0c2c);
  const stream = new THREE.Mesh(new THREE.BufferGeometry(), streamMaterial);
  stream.name = 'car.coolantStream';
  stream.userData.noPick = true;
  stream.visible = false;
  stream.frustumCulled = false;
  root.add(stream);
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.006, 8, 6), streamMaterial, 14);
  drops.userData.noPick = true;
  drops.visible = false;
  drops.frustumCulled = false;
  root.add(drops);

  let flow = 0;
  let wanted = false;
  let lift = 0;
  let builtLift = Number.NaN;
  let path: THREE.CatmullRomCurve3 | null = null;
  const velocity = vec(-0.05, -0.12, -0.44);

  /** Free fall from the hose mouth down to the pan. */
  const buildStream = (): void => {
    const from = OPEN[0];
    const floor = PAN_LEVEL - lift;
    const height = Math.max(0.02, from.y - floor);
    const g = 9.81;
    const duration = (velocity.y + Math.sqrt(velocity.y * velocity.y + 2 * g * height)) / g;
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const s = (i / 16) * duration;
      points.push(vec(from.x + velocity.x * s, from.y + velocity.y * s - 0.5 * g * s * s, from.z + velocity.z * s));
    }
    path = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    stream.geometry.dispose();
    stream.geometry = new THREE.TubeGeometry(path, 48, 0.0085, 8, false);
    builtLift = lift;
  };

  const matrix = new THREE.Matrix4();
  const point = new THREE.Vector3();
  const size = new THREE.Vector3();
  const identity = new THREE.Quaternion();

  poseHose(0);

  return {
    parts: [
      {
        id: 'car.coolantHose',
        object: hosePart,
        pose: poseHose,
        hideWhenRemoved: false,
        anchor,
        view: view(-0.55, -0.7, -0.45, 0.7),
      },
      {
        id: 'car.coolantHoseClip',
        object: clip,
        pose(t) {
          clip.position.copy(clipHome);
          clip.position.y -= 0.07 * span(t, 0, 0.7);
          clip.position.z -= 0.05 * span(t, 0.4, 1);
          clip.rotation.z = 0.8 * span(t, 0.3, 1);
        },
        anchor: vec(0, -0.04, 0),
        view: view(-0.5, -0.74, -0.45, 0.55),
      },
    ],
    setFlow(on) {
      wanted = on;
    },
    setLift(metres) {
      lift = metres;
    },
    update(dt, time) {
      // nothing runs out while the hose is still on
      const target = wanted && hoseT > 0.6 ? 1 : 0;
      flow += Math.sign(target - flow) * Math.min(Math.abs(target - flow), dt * 3.5);
      const on = flow > 0.01;
      stream.visible = on;
      drops.visible = on;
      if (!on) return;
      if (builtLift !== lift) buildStream();
      // the jet thins out when starting and stopping
      const index = stream.geometry.index;
      if (index) stream.geometry.setDrawRange(0, Math.floor((index.count / 48) * Math.ceil(48 * Math.min(1, wanted ? flow : 1))));
      for (let i = 0; i < drops.count; i++) {
        const k = (time * 1.7 + i / drops.count) % 1;
        // accelerating along the path
        path!.getPoint(Math.min(1, k * k * 0.5 + k * 0.5), point);
        point.x += Math.sin(i * 12.9 + time * 9) * 0.006;
        point.z += Math.cos(i * 7.3 + time * 11) * 0.006;
        const s = flow * (0.6 + 0.6 * Math.abs(Math.sin(i * 3.7)));
        matrix.compose(point, identity, size.set(s, s * 2.2, s));
        drops.setMatrixAt(i, matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
      streamMaterial.opacity = 0.82 * flow;
    },
  };
}
