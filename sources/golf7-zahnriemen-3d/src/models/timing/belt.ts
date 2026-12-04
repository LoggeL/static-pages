/**
 * The camshaft timing belt: the toothed loop from the core plus a printed / cracked overlay on its
 * back, with its own removal (peel off) and laying-on behaviour.
 */
import * as THREE from 'three';
import { createToothedBelt } from '../../core/belt';
import type { PartHandle } from '../../core/types';
import { BELT_BACK, BELT_PATH, BELT_TOOTH, BELT_WIDTH, CAM, CRANK, HPP, LOWER, TENS, UPPER, WHEELS, WP, type Wheel } from './dims';
import { beltPrintNew, beltPrintWorn } from './mats';
import type { Materials } from '../../core/materials';
import { handle, smooth } from './util';

const SAMPLES = 420;
const REPEAT = 6;

export interface TimingBelt {
  /** Move the belt along its path, metres. */
  setTravel(s: number): void;
  /** The timingBeltProgress effect. */
  setLaid(progress: number): void;
}

function onWheel(s: number, w: Wheel): boolean {
  const p = BELT_PATH.at(s);
  return Math.abs(Math.hypot(p.x - w.x, p.y - w.y) - w.r) < 0.00015;
}

/** Arc length at which the belt first touches a wheel, searching from `from`. */
function arcStart(w: Wheel, from: number): number {
  for (let s = from; s < BELT_PATH.length; s += 0.0005) if (onWheel(s, w)) return s;
  return BELT_PATH.length;
}

export function buildBelt(parent: THREE.Object3D, parts: PartHandle[], shared: Materials): TimingBelt {
  const L = BELT_PATH.length;
  const worn = shared.wornBelt.clone();
  worn.color.set(0x35302a);
  worn.roughness = 0.94;
  const fresh = shared.newBelt.clone();
  fresh.color.set(0x101114);
  fresh.roughness = 0.5;

  const belt = createToothedBelt({
    pulleys: WHEELS,
    width: BELT_WIDTH,
    thickness: BELT_BACK,
    toothHeight: BELT_TOOTH,
    toothPitch: L / 145.0001,
    material: worn,
    layBackwards: true,
  });

  // overlay on the belt back
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const half = BELT_WIDTH * 0.42;
  for (let i = 0; i <= SAMPLES; i++) {
    const s = (i / SAMPLES) * L * (i === SAMPLES ? 0.999999 : 1);
    const p = BELT_PATH.at(s);
    const ox = p.dy;
    const oy = -p.dx;
    const off = BELT_BACK + 0.00022;
    for (const [z, v] of [
      [half, 1],
      [-half, 0],
    ]) {
      positions.push(p.x + ox * off, p.y + oy * off, z);
      normals.push(ox, oy, 0);
      uvs.push((i / SAMPLES) * REPEAT, v);
    }
  }
  for (let i = 0; i < SAMPLES; i++) {
    const k = i * 2;
    index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);

  const overlay = (map: THREE.Texture, roughness: number): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({
      map,
      transparent: true,
      depthWrite: false,
      roughness,
      metalness: 0,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
  const wornPrint = overlay(beltPrintWorn(), 0.95);
  const newPrint = overlay(beltPrintNew(), 0.5);
  const strip = new THREE.Mesh<THREE.BufferGeometry, THREE.Material[]>(geometry, [wornPrint]);
  strip.renderOrder = 1;

  const object = new THREE.Group();
  object.add(belt.group, strip);
  parent.add(object);

  // the same bookkeeping as the core uses for a partly laid belt
  let firstArc = 0;
  for (let s = 0; s < L; s += 0.001) {
    if (!onWheel(s, CRANK)) break;
    firstArc = s;
  }
  const setStrip = (progress: number): void => {
    geometry.clearGroups();
    const len = progress * L;
    const ranges: [number, number][] =
      progress >= 1
        ? [[0, L]]
        : firstArc - len >= 0
          ? [[firstArc - len, firstArc]]
          : [
              [0, firstArc],
              [L + firstArc - len, L],
            ];
    for (const [a, b] of ranges) {
      const i0 = Math.round((a / L) * SAMPLES);
      const i1 = Math.round((b / L) * SAMPLES);
      geometry.addGroup(i0 * 6, (i1 - i0) * 6, 0);
    }
  };

  // share of the loop covered after each of the seven wheels, in laying order
  const wp = arcStart(WP, firstArc);
  const hpp = arcStart(HPP, wp);
  const upper = arcStart(UPPER, hpp);
  const cam = arcStart(CAM, upper);
  const tens = arcStart(TENS, cam);
  const lower = arcStart(LOWER, tens);
  const marks = [0, firstArc / L, ...[lower, tens, cam, upper, hpp].map((s) => (firstArc + L - s) / L), 1];
  const covered = (p: number): number => {
    const x = THREE.MathUtils.clamp(p, 0, 1) * (marks.length - 1);
    const i = Math.min(marks.length - 2, Math.floor(x));
    return THREE.MathUtils.lerp(marks[i], marks[i + 1], x - i);
  };

  let laying = false;
  let effect = 1;
  let removal = 0;
  let shown = -1;
  const refresh = (): void => {
    const progress = laying ? covered(effect) : 1 - smooth((removal - 0.12) / 0.88);
    object.position.z = laying ? 0 : 0.014 * smooth(removal / 0.2);
    if (Math.abs(progress - shown) < 1e-5) return;
    shown = progress;
    belt.setProgress(progress);
    setStrip(progress);
  };
  refresh();

  let travel = 0;

  handle(parts, 'timing.belt', object, {
    anchor: [CAM.x + CAM.r * Math.cos(2.09), CAM.y + CAM.r * Math.sin(2.09), 0.008],
    dir: [-0.82, 0.42, 0.39],
    distance: 0.72,
    pose: (t) => {
      removal = t;
      if (t === 0) laying = false;
      refresh();
    },
  }).setCondition = (condition) => {
    const isNew = condition === 'new';
    belt.setMaterial(isNew ? fresh : worn);
    strip.material[0] = isNew ? newPrint : wornPrint;
  };

  return {
    setTravel(s) {
      if (Math.abs(s - travel) < 1e-7) return;
      travel = s;
      belt.setTravel(s);
      const offset = -s / (L / REPEAT);
      wornPrint.map!.offset.x = offset;
      newPrint.map!.offset.x = offset;
    },
    setLaid(progress) {
      effect = progress;
      if (progress < 0.999) {
        laying = true;
        object.visible = progress > 0.001;
      }
      refresh();
    },
  };
}
