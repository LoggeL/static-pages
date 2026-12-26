/** The endless cam belt, its printed back and the free loop during removal and fitting. */
import * as THREE from 'three';
import { createToothedBelt } from '../../core/belt';
import type { Materials } from '../../core/materials';
import type { PartHandle } from '../../core/types';
import {
  BELT_BACK, BELT_PATH, BELT_PITCH, BELT_TEETH, BELT_TOOTH, BELT_WIDTH,
  CAM, HPP, TENS, UPPER, WHEELS,
} from './dims';
import { beltPrintNew, beltPrintWorn } from './mats';
import { handle, smooth } from './util';

const REPEAT = 4;

export interface TimingBelt {
  setTravel(s: number): void;
  setLaid(progress: number): void;
  setAdjustment(offset: number): void;
}

export function buildBelt(parent: THREE.Object3D, parts: PartHandle[], shared: Materials): TimingBelt {
  const {length: L, arcs} = BELT_PATH;
  const worn = shared.wornBelt.clone();
  worn.color.set(0x302c28);
  worn.roughness = 0.94;
  const fresh = shared.newBelt.clone();
  fresh.color.set(0x17191c);
  fresh.roughness = 0.68;
  function print(map: THREE.Texture, roughness: number): THREE.MeshStandardMaterial {
    map.repeat.x = REPEAT;
    return new THREE.MeshStandardMaterial({
      map, transparent: true, depthWrite: false, roughness, metalness: 0,
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    });
  }
  const wornPrint = print(beltPrintWorn(), 0.95);
  const newPrint = print(beltPrintNew(), 0.65);
  const belt = createToothedBelt({
    pulleys: WHEELS, width: BELT_WIDTH, thickness: BELT_BACK, toothHeight: BELT_TOOTH,
    toothPitch: BELT_PITCH, toothCount: BELT_TEETH, material: worn, backPrint: wornPrint,
  });

  const object = belt.group;
  parent.add(object);
  const firstArc = arcs[0].end;
  // The lower guide rides on the free span. It is not a separate laying step.
  const stops = [0, firstArc, ...[TENS, CAM, UPPER, HPP].map((w) =>
    firstArc + L - arcs[WHEELS.indexOf(w)].start), L];
  const covered = (p: number): number => {
    const x = THREE.MathUtils.clamp(p, 0, 1) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(x));
    return THREE.MathUtils.lerp(stops[i], stops[i + 1], x - i);
  };

  let laying = false;
  let effect = 1;
  let removal = 0;
  let installedNew = false;
  let freshInstalled = false;
  const setRubber = (isNew: boolean): void => {
    if (isNew === freshInstalled) return;
    freshInstalled = isNew;
    belt.setMaterial(isNew ? fresh : worn);
    belt.setBackPrint(isNew ? newPrint : wornPrint);
  };

  // Do not cut the belt to depict a partial installation. Keep both ends of
  // the loose span tangent to the seated part and lift it clear of the rims.
  // The first bend starts at the crank. The second follows the player's hand.
  const refresh = (): void => {
    setRubber(installedNew || laying);
    const seated = laying ? covered(effect) : L * (1 - smooth(removal / 0.9));
    const unseated = L - seated;
    if (unseated < 1e-5) {
      belt.setBend(null);
      return;
    }
    const peeled = smooth((0.07 - seated) / 0.07);
    const pull = laying ? 0 : 0.008 * smooth((removal - 0.8) / 0.2);
    belt.setBend((s) => {
      const d = (s - firstArc + L) % L;
      const u = smooth(Math.min(d, unseated - d) / 0.107);
      const free = u + (1 - u) * peeled;
      return {
        lift: free * 0.052 + pull,
        sag: smooth((free - 0.65) / 0.35) * (0.008 + pull * 0.65),
      };
    });
  };

  handle(parts, 'timing.belt', object, {
    anchor: [CAM.x + CAM.r * Math.cos(2.09), CAM.y + CAM.r * Math.sin(2.09), 0.008],
    dir: [-0.82, 0.42, 0.39], distance: 0.72,
    pose: (t) => {
      removal = t;
      if ((t === 0 || t === 1) && effect >= 0.9999) laying = false;
      refresh();
    },
  }).setCondition = (condition) => {
    installedNew = condition === 'new';
    setRubber(installedNew || laying);
  };

  let travel = 0;
  const hpp = arcs[WHEELS.indexOf(HPP)];
  const cam = arcs[WHEELS.indexOf(CAM)];
  return {
    setTravel(s) {
      if (Math.abs(s - travel) < 1e-7) return;
      travel = s;
      belt.setTravel(s);
      const offset = -s / (L / REPEAT);
      wornPrint.map!.offset.x = offset;
      newPrint.map!.offset.x = offset;
    },
    setAdjustment(offset) {
      // The teeth at the crank stay in their grooves. The small change of
      // phase over the loose spans is taken up when the tensioner is set.
      belt.setPhase(offset ? s => {
        if (s < hpp.start) return offset * smooth((s - firstArc) / (hpp.start - firstArc));
        if (s > cam.end) return offset * smooth((L - s) / (L - cam.end));
        return offset;
      } : null);
    },
    setLaid(progress) {
      effect = progress;
      if (progress < 0.9999) {
        laying = true;
        object.visible = progress > 0.001;
      }
      if (progress >= 0.9999 && removal === 0) laying = false;
      refresh();
    },
  };
}
