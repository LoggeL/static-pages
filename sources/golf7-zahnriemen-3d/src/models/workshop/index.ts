/** The workshop around the car: building, equipment, two post lift, drain pans and fender cover. */
import * as THREE from 'three';
import type { Materials } from '../../core/materials';
import type { BuildModule } from '../../core/types';
import { buildFurniture } from './furniture';
import { buildLift } from './lift';
import { coolantPan, fenderCover, oilDrainPan } from './parts';
import { buildRoom, ROOM, SIDES, type Side } from './room';

/** Decoration far from the car never needs to be hit by the pointer. */
function unpickable(root: THREE.Object3D): THREE.Object3D {
  root.traverse((o) => {
    o.raycast = () => {};
  });
  return root;
}

/** How far the camera is inside the room, seen from each wall. */
const CLEARANCE: Record<Side, (p: THREE.Vector3) => number> = {
  left: (p) => p.x - ROOM.x0,
  right: (p) => ROOM.x1 - p.x,
  back: (p) => p.z - ROOM.z0,
  front: (p) => ROOM.z1 - p.z,
};

/** Dolls house view: show only while the camera is on the room side (see the stage). */
function cutaway(object: THREE.Object3D, test: (camera: THREE.Vector3) => boolean): THREE.Object3D {
  object.userData.cutaway = (camera: THREE.Camera): boolean => test(camera.position);
  return object;
}

function building(materials: Materials): THREE.Group {
  const group = new THREE.Group();
  group.name = 'workshop.building';
  const room = buildRoom();
  const furniture = buildFurniture(materials);
  group.add(room.floor, furniture.centre);
  group.add(cutaway(room.ceiling, (p) => p.y < ROOM.h - 0.45));
  for (const side of SIDES) {
    const clearance = CLEARANCE[side];
    group.add(cutaway(room.sides[side], (p) => clearance(p) > 0.15));
    group.add(cutaway(furniture.sides[side], (p) => clearance(p) > 0.85));
  }
  return group;
}

export const build: BuildModule = ({ materials }) => {
  const world = new THREE.Group();
  world.name = 'workshop';
  const car = new THREE.Group();
  car.name = 'workshop.car';

  const lift = buildLift(materials);
  const oil = oilDrainPan(materials);
  const coolant = coolantPan(materials);
  const cover = fenderCover(materials);

  world.add(unpickable(building(materials)));
  world.add(lift.group, oil.part.object, coolant.part.object);
  car.add(cover.object);

  return {
    id: 'workshop',
    world,
    car,
    parts: [lift.button, oil.part, coolant.part, cover],
    effects: {
      liftHeight: (metres) => lift.setHeight(metres),
      oilPanFill: (level) => oil.setFill(level),
      coolantFlow: (on) => coolant.setFlow(on > 0.5),
      coolantPanFill: (level) => coolant.setFill(level),
    },
    update(dt, time) {
      lift.update(dt, time);
      coolant.update(dt, time);
    },
  };
};
