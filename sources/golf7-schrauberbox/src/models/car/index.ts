/** The owner's car: VW Golf VII body, engine bay surroundings and the car-side parts of the job. */
import * as THREE from 'three';
import type { BuildModule, PartHandle } from '../../core/types';
import { buildBay } from './bay';
import { buildShell } from './body';
import { buildChassis } from './chassis';
import { buildDetails } from './details';
import { buildInterior } from './interior';
import { createCarMaterials } from './materials';
import { batteryClampPart, coolantTankParts, engineCoverPart, hoodPart, washerNeckPart } from './parts-bay';
import { cabinParts } from './parts-cabin';
import { coolingParts } from './parts-cooling';
import { fuelParts } from './parts-fuel';
import { linerParts, wheelParts } from './parts-wheel';
import { freeDoors } from './free-doors';
import { freeEngine } from './free-engine';
import { freeExterior } from './free-exterior';
import { freeWheels } from './free-wheels';

export const build: BuildModule = ({ materials, motor }) => {
  const m = createCarMaterials(materials);
  const car = new THREE.Group();
  car.name = 'car';
  car.add(buildShell(m), buildBay(m), buildDetails(m), buildInterior(m), buildChassis(m));

  const world = new THREE.Group();
  world.name = 'car.storage';
  let liftHeight = 0;
  const coolant = coolantTankParts(m, car);
  const cooling = coolingParts(m, car);
  const cabin = cabinParts(m, car);
  const parts: PartHandle[] = [
    hoodPart(m, car),
    engineCoverPart(m, car),
    batteryClampPart(m, car),
    ...coolant.parts,
    ...fuelParts(m, car),
    ...wheelParts(m, car, world, () => liftHeight),
    ...freeWheels(m, car, world, () => liftHeight),
    ...linerParts(m, car),
    washerNeckPart(m, car),
    ...cooling.parts,
    ...cabin.parts,
    ...freeDoors(m, car),
    ...freeExterior(m, car),
    ...freeEngine(m, car),
  ];

  // Build the mounted pose of everything that has moving hoses. Parts are handed over mounted;
  // the part registry takes off what starts removed (e.g. the vacuum filler).
  for (const part of parts) part.pose?.(0);

  return {
    id: 'car',
    car,
    world,
    parts,
    effects: {
      coolantFlow(value) {
        coolant.setFlow(value > 0.5);
        cooling.setFlow(value > 0.5);
      },
      liftHeight(metres) {
        liftHeight = metres;
        cooling.setLift(metres);
      },
      engineRunning(value) {
        cabin.setRunning(value > 0.5);
      },
    },
    update(dt, time) {
      cabin.update(dt, motor?.rpm ?? 0);
      coolant.update(dt);
      cooling.update(dt, time);
    },
  };
};
