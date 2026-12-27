/**
 * Engine and timing drive of the EA288 1.6 TDI (module id 'timing'): block, head and attachments,
 * auxiliary drive, timing belt drive, covers, engine mount and the special tools that stay fitted.
 */
import * as THREE from 'three';
import { EngineRun, IDLE_RPM } from '../../core/engineRun';
import { ENGINE, faceGroup } from '../../core/layout';
import type { BuildModule, PartHandle } from '../../core/types';
import { buildAux } from './aux';
import { buildCovers } from './covers';
import { buildDrive } from './drive';
import { buildEngine, setCamAngle } from './engine';
import { buildLocks } from './locks';
import { createMats } from './mats';
import { buildMount } from './mount';
import { buildSensors } from './sensors';
import { VIEWS } from './views';

export const build: BuildModule = ({ materials, motor }) => {
  const mats = createMats(materials);
  const root = new THREE.Group();
  root.name = 'timing';
  /** Everything that shakes when the engine runs. */
  const engine = new THREE.Group();
  engine.name = 'timing.engine';
  root.add(engine);
  const face = faceGroup(ENGINE.timingBeltX);
  face.name = 'timing.face';
  engine.add(face);

  const parts: PartHandle[] = [];
  engine.add(buildEngine(mats, parts));
  const drive = buildDrive(mats, materials, face, parts);
  buildCovers(mats, face, parts);
  const aux = buildAux(mats, materials, face, drive.crankRot, parts);
  buildMount(mats, face, engine, root, parts);
  const setLockAngle = buildLocks(mats, face, parts);
  buildSensors(mats, engine, parts);
  for (const part of parts) {
    const view = VIEWS[part.id];
    if (view) part.view.dir.set(...view).normalize();
  }

  let angle = 0;
  const run = motor ?? new EngineRun();
  const belt = parts.find(p => p.id === 'timing.auxBelt')?.object;
  const turn = (): void => {
    drive.setCrank(angle + run.angle);
    setCamAngle(engine, angle + run.angle);
    if (belt?.visible) aux.setCrank(angle + run.angle);
  };
  turn();

  return {
    id: 'timing',
    car: root,
    parts,
    effects: {
      crankAngle(value) {
        angle = value;
        turn();
      },
      engineRunning(value, restoring) {
        run.setRunning(value > 0.5, restoring);
        if (restoring) {
          engine.position.set(0, 0, 0);
          turn();
        }
      },
      tensionerPointer(value) {
        drive.setPointer(value);
        setLockAngle(value);
      },
      auxBeltMark(value) {
        aux.setMark(value);
      },
      sprocketAdjustment(value) {
        drive.setAdjustment(value);
      },
      timingBeltProgress(value) {
        drive.setBeltProgress(value);
      },
    },
    update(dt) {
      if (!run.update(dt)) return;
      turn();
      const phase = THREE.MathUtils.degToRad(run.angle);
      const amplitude = Math.min(1, run.speed / (IDLE_RPM * 6));
      engine.position.set(0, Math.sin(2 * phase) * amplitude * 0.0005, Math.sin(phase) * amplitude * 0.0004);
    },
  };
};
