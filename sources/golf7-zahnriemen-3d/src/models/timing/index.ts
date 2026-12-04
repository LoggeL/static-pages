/**
 * Engine and timing drive of the EA288 1.6 TDI (module id 'timing'): block, head and attachments,
 * auxiliary drive, timing belt drive, covers, engine mount and the special tools that stay fitted.
 */
import * as THREE from 'three';
import { ENGINE, faceGroup } from '../../core/layout';
import type { BuildModule, PartHandle } from '../../core/types';
import { buildAux } from './aux';
import { buildCovers } from './covers';
import { buildDrive } from './drive';
import { buildEngine } from './engine';
import { buildLocks } from './locks';
import { createMats } from './mats';
import { buildMount } from './mount';
import { buildSensors } from './sensors';
import { VIEWS } from './views';

/** Crankshaft degrees per second while the engine idles (slowed down so the wheels stay readable). */
const IDLE_SPEED = 560;

export const build: BuildModule = ({ materials }) => {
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
  engine.add(buildEngine(mats));
  const drive = buildDrive(mats, materials, face, parts);
  buildCovers(mats, face, parts);
  const aux = buildAux(mats, materials, face, drive.crankRot, parts);
  buildMount(mats, face, engine, root, parts);
  buildLocks(mats, face, parts);
  buildSensors(mats, engine, parts);
  for (const part of parts) {
    const view = VIEWS[part.id];
    if (view) part.view.dir.set(...view).normalize();
  }

  let angle = 0;
  let running = false;
  let spun = 0;
  const turn = (): void => {
    drive.setCrank(angle + spun);
    aux.setCrank(angle + spun);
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
      engineRunning(value) {
        running = value > 0.5;
        if (!running) {
          spun = 0;
          engine.position.set(0, 0, 0);
          turn();
        }
      },
      tensionerPointer(value) {
        drive.setPointer(value);
      },
      timingBeltProgress(value) {
        drive.setBeltProgress(value);
      },
    },
    update(dt, time) {
      if (!running) return;
      spun = (spun + dt * IDLE_SPEED) % 7200;
      turn();
      engine.position.set(0, Math.sin(time * 87) * 0.0005, Math.sin(time * 61) * 0.0004);
    },
  };
};
