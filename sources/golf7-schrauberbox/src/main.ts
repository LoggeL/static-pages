/** Assemble the workshop and start the simulation. */
import { createSound } from './audio';
import { PROCEDURE } from './content/procedure';
import { EngineRun } from './core/engineRun';
import { PARTS } from './core/manifest';
import { createMaterials } from './core/materials';
import { createGame } from './game';
import { build as buildBottom } from './models/bottom';
import { build as buildCar } from './models/car';
import { build as buildTiming } from './models/timing';
import { build as buildWorkshop } from './models/workshop';
import { createToolModel } from './models/workshop/tools';
import { createStage } from './render/stage';
import { createUi } from './ui';
import { freeDefinitions } from './sandbox/parts';

async function main(): Promise<void> {
  const container = document.getElementById('app');
  if (!container) throw new Error('#app missing');
  const materials = createMaterials();
  const stage = createStage(container);
  const motor = new EngineRun();
  const modules = await Promise.all(
    [buildWorkshop, buildCar, buildTiming, buildBottom].map((build) => build({ materials, motor })),
  );
  // ?fixture=1 swaps in a tiny sample world for engine/UI development.
  const sample = import.meta.env.DEV && new URLSearchParams(location.search).has('fixture')
    ? await import('./core/sample')
    : null;
  if (sample) modules.push(await sample.buildSample({ materials }));
  const parts = [...PARTS, ...freeDefinitions(modules)];
  createGame({
    container,
    stage,
    modules,
    parts: sample ? [...parts, ...sample.SAMPLE_PARTS] : parts,
    procedure: sample ? sample.SAMPLE_PROCEDURE : PROCEDURE,
    createUi,
    createToolModel,
    sound: createSound(),
    motor,
    materials,
  });
}

void main();
