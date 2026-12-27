/** The draining oil: a wobbling stream from the open hole down into the drain pan, with splashes. */
import * as THREE from 'three';
import { rng } from './kit';

export interface OilSource {
  /** Car space. */
  position: THREE.Vector3;
  radius: number;
}

export interface OilFlow {
  /** World-space group. */
  object: THREE.Group;
  setFlow(on: boolean): void;
  setLift(height: number): void;
  update(dt: number, time: number): void;
}

/** World height at which the stream disappears inside the drain pan. */
const END_Y = 0.064;
const RINGS = 56;
const SIDES = 10;
const DROPS = 26;
const SPEED = 2.4;

export function buildOilFlow(source: () => OilSource): OilFlow {
  const material = new THREE.MeshPhysicalMaterial({
    color: 0x8a520a,
    roughness: 0.06,
    metalness: 0.1,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.94,
    emissive: new THREE.Color(0x2a1400),
  });

  const position = new THREE.BufferAttribute(new Float32Array((RINGS + 1) * (SIDES + 1) * 3), 3);
  const normal = new THREE.BufferAttribute(new Float32Array((RINGS + 1) * (SIDES + 1) * 3), 3);
  position.setUsage(THREE.DynamicDrawUsage);
  normal.setUsage(THREE.DynamicDrawUsage);
  const index: number[] = [];
  for (let i = 0; i < RINGS; i++) {
    for (let j = 0; j < SIDES; j++) {
      const a = i * (SIDES + 1) + j;
      const b = a + SIDES + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setIndex(index);
  const stream = new THREE.Mesh(geometry, material);
  stream.frustumCulled = false;
  stream.raycast = () => {};

  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), material, DROPS);
  drops.frustumCulled = false;
  drops.raycast = () => {};

  const object = new THREE.Group();
  object.name = 'bottom.oilStream';
  object.add(stream, drops);
  object.visible = false;

  const random = rng(8);
  const seeds = Array.from({ length: DROPS }, () => ({ a: random() * Math.PI * 2, v: 0.25 + random() * 0.55, phase: random() }));

  let on = false;
  let lift = 0;
  let head = 0;
  let tail = 0;
  let dripLeft = 0;
  let active: OilSource = source();
  const top = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();

  const draw = (time: number): void => {
    top.copy(active.position);
    top.y += lift;
    const height = Math.max(0.02, top.y - END_Y);
    const from = Math.min(tail, height);
    const to = Math.min(head, height);
    const flowing = to - from > 0.004;
    stream.visible = flowing;
    if (flowing) {
      for (let i = 0; i <= RINGS; i++) {
        const d = from + ((to - from) * i) / RINGS;
        const f = d / height;
        let r = active.radius * (1 - 0.44 * Math.sqrt(f));
        r *= 1 + 0.16 * Math.sin(d * 55 - time * 21) * Math.min(1, f * 4);
        // rounded ends of the falling column
        const end = Math.min((to - d) / 0.02, from > 0 ? (d - from) / 0.02 : 1);
        r *= Math.sqrt(THREE.MathUtils.clamp(end, 0.05, 1));
        const wx = Math.sin(d * 13 - time * 9) * 0.0045 * f;
        const wz = Math.cos(d * 17 - time * 11) * 0.0035 * f;
        for (let j = 0; j <= SIDES; j++) {
          const a = (j / SIDES) * Math.PI * 2;
          const k = i * (SIDES + 1) + j;
          position.setXYZ(k, top.x + wx + Math.cos(a) * r, top.y - d, top.z + wz + Math.sin(a) * r);
          normal.setXYZ(k, Math.cos(a), 0, Math.sin(a));
        }
      }
      position.needsUpdate = true;
      normal.needsUpdate = true;
    }

    const splashing = head >= height && tail < height;
    const dripping = !on && dripLeft > 0;
    for (let i = 0; i < DROPS; i++) {
      const seed = seeds[i];
      s.setScalar(0);
      p.set(top.x, END_Y, top.z);
      if (splashing && i < 20) {
        const t = (time * 2.6 + seed.phase) % 1;
        p.x += Math.cos(seed.a) * seed.v * 0.09 * t;
        p.z += Math.sin(seed.a) * seed.v * 0.09 * t;
        p.y += Math.max(0, seed.v * 0.28 * t - 0.3 * t * t);
        s.setScalar(0.0032 * (1 - t * 0.7));
      } else if (dripping && i >= 20 && i < 23) {
        const t = (time * 0.9 + seed.phase) % 1;
        const hang = Math.min(1, t / 0.45);
        const fall = Math.max(0, t - 0.45);
        p.y = top.y - 0.004 * hang - 3.4 * fall * fall;
        const r = active.radius * 0.7 * hang;
        s.set(r, r * (1.1 + fall * 2.2), r);
        if (p.y < END_Y) s.setScalar(0);
      }
      drops.setMatrixAt(i, matrix.compose(p, quaternion, s));
    }
    drops.instanceMatrix.needsUpdate = true;
  };

  return {
    object,
    setFlow(value) {
      if (value === on) return;
      on = value;
      if (on) {
        active = source();
        head = 0;
        tail = 0;
        object.visible = true;
      } else {
        dripLeft = 3.5;
      }
    },
    setLift(height) {
      lift = height;
    },
    update(dt, time) {
      if (!object.visible) return;
      head += SPEED * dt * (0.35 + Math.min(1, head * 2));
      if (!on) {
        tail += SPEED * dt * (0.35 + Math.min(1, tail * 2));
        dripLeft -= dt;
        const height = active.position.y + lift - END_Y;
        if (dripLeft <= 0 && tail >= height) object.visible = false;
      }
      draw(time);
    },
  };
}
