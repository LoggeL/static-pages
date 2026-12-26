/**
 * Underside and oil side of the engine: everything below the oil pan flange, the front sealing
 * flange, the oil-bath pump belt, the oil filter module, the undertray and the bench items.
 */
import * as THREE from 'three';
import { mesh, pointZ } from '../../core/geometry';
import type { BuildModule, PartHandle } from '../../core/types';
import { BENCH_FLANGE_AT, BENCH_SUMP_AT, buildTable, buildTimingKit } from './bench';
import {
  BELT,
  CRANK_Y,
  CRANK_Z,
  DOWEL_AT,
  DRAIN,
  FILTER,
  FLANGE_BOLTS,
  FLANGE_Y,
  GEARBOX_BOLTS,
  PAN,
  PUMP_BOLTS,
  PUMP_BOLT_Y,
  PUMP_PORT,
  SUMP_BOLTS,
} from './dims';
import { buildFilterCap, buildFilterElement, buildFilterHousing } from './filter';
import { buildFlange, buildGuideSleeve, flangeSealPath } from './flange';
import { boltMesh, boltShape, createKit, cyl, rng, roundedRect, torus, type BoltShape } from './kit';
import { buildOilFlow } from './oilflow';
import { beltMarks, buildBaffle, buildBeltSet, buildOilPump, sleeveMesh } from './pump';
import { buildScenery } from './scenery';
import {
  buildBead,
  buildInsulation,
  buildPan,
  buildResidue,
  buildSensorPlug,
  lumpsAlong,
  sealPath,
} from './sump';
import { buildCrankNose, buildGearbox, buildLowerCrankcase } from './underside';
import { buildUndertray, UNDERTRAY_SCREWS, UNDERTRAY_Y } from './undertray';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const view = (x: number, y: number, z: number, distance: number): PartHandle['view'] => ({
  dir: V(x, y, z).normalize(),
  distance,
});
const smooth = (t: number): number => {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

export const build: BuildModule = ({ materials }) => {
  const kit = createKit(materials);
  const car = new THREE.Group();
  car.name = 'bottom.car';
  const world = new THREE.Group();
  world.name = 'bottom.world';
  const parts: PartHandle[] = [];

  /** Removal progress of the parts other things depend on. */
  const state = { sump: 0, flange: 0, pump: 0, belt: 0, drain: 0, filterDrain: 0, cap: 0 };
  let lastOpened: 'drain' | 'filter' = 'drain';
  let beltProgress = 0;
  let refresh = (): void => {};

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  const add = (
    id: string,
    object: THREE.Object3D,
    anchor: THREE.Vector3,
    camera: PartHandle['view'],
    extra: Partial<PartHandle> = {},
    parent: THREE.Object3D = car,
  ): PartHandle => {
    object.name = `bottom.${id}`;
    parent.add(object);
    const handle: PartHandle = { id: `bottom.${id}`, object, anchor, view: camera, ...extra };
    parts.push(handle);
    return handle;
  };

  /** Screw or bolt: head along `dir`, moved out along it while spinning. */
  const addBolt = (
    id: string,
    shape: BoltShape,
    material: THREE.Material,
    position: THREE.Vector3,
    dir: THREE.Vector3,
    travel: number,
    camera: PartHandle['view'],
  ): THREE.Mesh => {
    const m = boltMesh(shape, material, kit.recess);
    m.position.copy(position);
    pointZ(m, dir);
    add(id, m, V(0, 0, shape.top), camera, {
      removeOffset: dir.clone().multiplyScalar(travel),
      spinAxis: V(0, 0, 1),
    });
    return m;
  };

  /** Custom pose that also records the removal progress for dependent visuals. */
  const tracked = (object: THREE.Object3D, key: keyof typeof state, move: (t: number, home: THREE.Vector3) => void) => {
    const home = object.position.clone();
    return (t: number): void => {
      move(t, home);
      if ((key === 'drain' || key === 'filterDrain') && t > 0 && state[key] === 0) {
        lastOpened = key === 'drain' ? 'drain' : 'filter';
      }
      state[key] = t;
      refresh();
    };
  };

  const conditionSwitch = (material: THREE.MeshStandardMaterial, old: THREE.MeshStandardMaterial, fresh: THREE.MeshStandardMaterial) =>
    (condition: 'old' | 'new'): void => {
      material.copy(condition === 'new' ? fresh : old);
      material.needsUpdate = true;
    };

  // ---------------------------------------------------------------------------
  // Fixed hardware
  // ---------------------------------------------------------------------------

  car.add(buildLowerCrankcase(kit));
  const crankNose = buildCrankNose(kit);
  car.add(crankNose, buildGearbox(kit), buildScenery(kit), buildFilterHousing(kit));

  // ---------------------------------------------------------------------------
  // Undertray
  // ---------------------------------------------------------------------------

  const undertray = buildUndertray(kit);
  add('undertray', undertray, V(-0.03, UNDERTRAY_Y - 0.006, 1.58), view(-0.3, -1, 0.32, 1.75), {
    pose: (t) => {
      undertray.position.set(0, -0.12 * smooth(t * 2) - 0.2 * smooth(t * 2 - 1), -0.22 * smooth(t * 2 - 1));
      undertray.rotation.x = -0.12 * smooth(t);
    },
  });
  const trayShape = boltShape(0.0165, 0.016, 'torx');
  UNDERTRAY_SCREWS.forEach(([x, z], i) => {
    const screw = new THREE.Group();
    const washer = cyl(0.0185, 0.0022, [0, 0, 0.0011], kit.zinc, 'z', 26);
    const head = boltMesh(trayShape, kit.boltBright, kit.recess);
    head.position.z = 0.0022;
    screw.add(washer, head);
    screw.position.set(x, UNDERTRAY_Y - 0.0032, z);
    pointZ(screw, V(0, -1, 0));
    add(`undertrayScrew${i + 1}`, screw, V(0, 0, trayShape.top + 0.0022), view(x < 0 ? -0.18 : 0.18, -1, z > 1.8 ? 0.25 : z < 1.2 ? -0.2 : 0.05, 0.5), {
      removeOffset: V(0, -0.07, 0),
      spinAxis: V(0, 0, 1),
    });
  });

  // ---------------------------------------------------------------------------
  // Drain plug
  // ---------------------------------------------------------------------------

  const plugMetal = kit.plugUsed.clone();
  const plugSeal = kit.ringOld.clone();
  const plugShape = boltShape(0.0225, 0.0095, 'hex', 0.0068);
  const drainPlug = new THREE.Group();
  const plugBolt = boltMesh(plugShape, plugMetal, kit.recess);
  plugBolt.position.z = 0.0024;
  const plugRing = torus(0.0164, 0.0027, [0, 0, 0.0021], plugSeal, 'z', 8, 32);
  const plugGrime = cyl(0.0085, 0.0007, [0.003, 0.002, plugShape.top + 0.0025], kit.grime, 'z', 9);
  drainPlug.add(plugBolt, plugRing, plugGrime);
  drainPlug.position.copy(DRAIN);
  pointZ(drainPlug, V(0, -1, 0));
  const plugHome = drainPlug.quaternion.clone();
  const plugNew = conditionSwitch(plugSeal, kit.ringOld, kit.plugLatch);
  add('drainPlug', drainPlug, V(0, 0, plugShape.top + 0.0026), view(-0.22, -1, 0.2, 0.4), {
    pose: tracked(drainPlug, 'drain', (t, home) => {
      drainPlug.position.set(home.x + 0.05 * smooth(t * 2 - 1), home.y - 0.055 * smooth(t * 1.6), home.z);
      drainPlug.quaternion.copy(plugHome).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), t * Math.PI * 8));
    }),
    setCondition: (condition) => {
      plugMetal.copy(condition === 'new' ? kit.boltBright : kit.plugUsed);
      plugMetal.needsUpdate = true;
      plugNew(condition);
      plugGrime.visible = condition === 'old';
    },
  });
  // hanging drop at the open hole
  const drop = mesh(new THREE.SphereGeometry(0.0052, 12, 10), materials.oil);
  drop.scale.set(1, 1.35, 1);
  drop.position.set(DRAIN.x + 0.002, DRAIN.y - 0.004, DRAIN.z);
  drop.raycast = () => {};
  car.add(drop);

  // ---------------------------------------------------------------------------
  // Oil filter
  // ---------------------------------------------------------------------------

  const cap = buildFilterCap(kit);
  add('filterCap', cap, V(0, 0.3958, 0.018), view(-0.1, -1, 0.24, 0.42), {
    pose: tracked(cap, 'cap', (t, home) => {
      cap.position.set(home.x, home.y - 0.13 * smooth(t), home.z + 0.02 * smooth(t * 2 - 1));
      cap.rotation.y = t * Math.PI * 7;
    }),
  });

  const screwShape = boltShape(0.0115, 0.009, 'hex');
  const filterScrew = boltMesh(screwShape, kit.boltZinc, kit.recess);
  filterScrew.position.set(FILTER.x, 0.3957, FILTER.z);
  pointZ(filterScrew, V(0, -1, 0));
  const screwQuat = filterScrew.quaternion.clone();
  add('filterDrainScrew', filterScrew, V(0, 0, screwShape.top), view(0.08, -1, 0.28, 0.32), {
    pose: tracked(filterScrew, 'filterDrain', (t, home) => {
      filterScrew.position.set(home.x - 0.035 * smooth(t * 2 - 1), home.y - 0.045 * smooth(t * 1.6), home.z);
      filterScrew.quaternion.copy(screwQuat).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), t * Math.PI * 8));
    }),
  });

  const paper = kit.paperOld.clone();
  const element = buildFilterElement(kit, paper);
  add('filterElement', element, V(0, 0.4045, 0.022), view(-0.14, -1, 0.2, 0.42), {
    removeOffset: V(0, -0.19, 0.01),
    setCondition: conditionSwitch(paper, kit.paperOld, kit.paperNew),
  });

  const ringMaterial = kit.ringOld.clone();
  const orings = new THREE.Group();
  const bigRing = torus(0.0405, 0.0031, [0, 0.4372, 0], ringMaterial, 'y', 10, 48);
  const smallRing = torus(0.0067, 0.0019, [0, 0.3962, 0], ringMaterial, 'y', 8, 24);
  orings.add(bigRing, smallRing);
  orings.position.set(FILTER.x, 0, FILTER.z);
  add('filterORing', orings, V(0, 0.4372, 0.0405), view(-0.14, -1, 0.2, 0.37), {
    removeOffset: V(0, -0.1, 0.035),
    setCondition: conditionSwitch(ringMaterial, kit.ringOld, kit.ringNew),
  });

  // ---------------------------------------------------------------------------
  // Sensor plug and insulation shell
  // ---------------------------------------------------------------------------

  const plug = buildSensorPlug(kit);
  add('sensorPlug', plug.object, plug.anchor, view(0.12, -1, -0.38, 0.36), {
    pose: plug.pose,
    hideWhenRemoved: false,
  });

  add('sumpInsulation', buildInsulation(kit), V(-0.295, 0.1894, 1.36), view(-0.25, -1, 0.22, 0.72), {
    removeOffset: V(0, -0.2, 0),
  });

  // ---------------------------------------------------------------------------
  // Pan, its bolts and the windage tray
  // ---------------------------------------------------------------------------

  const gearShapeBolt = boltShape(0.0152, 0.034, 'allen', 0.0045);
  GEARBOX_BOLTS.forEach((p, i) => {
    addBolt(`gearboxBolt${i + 1}`, gearShapeBolt, kit.boltZinc, p.clone(), V(-1, 0, 0), 0.065, view(-0.76, -0.65, 0, 0.38));
  });

  const sumpShape = boltShape(0.0118, 0.026, 'torx', 0.0037);
  SUMP_BOLTS.forEach(([x, z], i) => {
    let camera: PartHandle['view'];
    if (x < -0.48) camera = view(-0.3, -1, 0, 0.4);
    else if (x > -0.02) camera = view(-0.28, -1, 0, 0.4);
    else if (z > CRANK_Z) camera = view(-0.05, -1, 0.26, 0.42);
    else camera = view(-0.05, -1, 0.04, 0.42);
    addBolt(`sumpBolt${i + 1}`, sumpShape, kit.boltZinc, V(x, PAN.ringY - 0.0003, z), V(0, -1, 0), 0.055, camera);
  });

  const pan = buildPan(kit);
  const benchPan = pan.clone();
  const sump = new THREE.Group();
  sump.add(pan);
  add('sump', sump, V(-0.27, 0.1935, 1.36), view(-0.3, -1, 0.3, 0.95), {
    pose: tracked(sump, 'sump', (t, home) => {
      sump.position.set(home.x - 0.02 * smooth(t), home.y - 0.012 * smooth(t * 5) - 0.3 * smooth((t - 0.2) / 0.8), home.z);
    }),
  });

  add('baffle', buildBaffle(kit), V(-0.182, 0.301, 1.43), view(-0.18, -1, 0.14, 0.6), {
    removeOffset: V(0.05, -0.2, 0),
  });

  // ---------------------------------------------------------------------------
  // Front sealing flange, its bolts and the guide sleeve
  // ---------------------------------------------------------------------------

  const flangeShape = boltShape(0.0115, 0.026, 'torx', 0.0036);
  FLANGE_BOLTS.forEach(({ u, v }, i) => {
    // from slightly above: the brake disc is in the way below; bolt 2 is looked at past the EGR pipe
    const camera = view(-0.84, v < 0 ? 0.56 : v > 0.06 ? 0.36 : 0.46, i === 1 ? 0.28 : u * 0.4, 0.44);
    addBolt(`flangeBolt${i + 1}`, flangeShape, kit.boltZinc, V(-0.4722, CRANK_Y + v, CRANK_Z + u), V(-1, 0, 0), 0.06, camera);
  });

  const flange = buildFlange(kit, 'old');
  add('frontFlange', flange.group, V(-0.501, CRANK_Y + 0.03, CRANK_Z - 0.06), view(-0.87, 0.4, -0.08, 0.43), {
    pose: tracked(flange.group, 'flange', (t, home) => {
      flange.group.position.set(home.x - 0.1 * smooth(t / 0.65), home.y - 0.14 * smooth((t - 0.55) / 0.45), home.z);
    }),
    setCondition: flange.setCondition,
  });

  add('guideSleeve', buildGuideSleeve(kit), V(-0.564, CRANK_Y, CRANK_Z), view(-0.8, 0.52, 0.28, 0.36), {
    removeOffset: V(-0.13, 0, 0),
  });

  // ---------------------------------------------------------------------------
  // Oil pump, pump bolts, dowel sleeves, sealing ring
  // ---------------------------------------------------------------------------

  const pumpShape = boltShape(0.0128, 0.049, 'xzn', 0.0037);
  PUMP_BOLTS.forEach(([x, z], i) => {
    const material = kit.boltUsed.clone();
    const paint = mesh(new THREE.BoxGeometry(0.0105, 0.0028, 0.0008), kit.yellowPaint);
    paint.position.set(0, 0.0048, pumpShape.top + 0.0007);
    paint.visible = false;
    const m = addBolt(
      `pumpBolt${i + 1}`,
      pumpShape,
      material,
      V(x, PUMP_BOLT_Y, z),
      V(0, -1, 0),
      0.075,
      view(-0.12, -1, z > CRANK_Z ? 0.16 : -0.06, 0.36),
    );
    m.add(paint);
    parts[parts.length - 1].setCondition = (condition) => {
      material.copy(condition === 'new' ? kit.boltBlack : kit.boltUsed);
      material.needsUpdate = true;
      paint.visible = condition === 'new';
    };
  });

  const pump = buildOilPump(kit);
  add('oilPump', pump.object, pump.anchor, view(-0.42, -0.9, 0.1, 0.55), {
    pose: tracked(pump.object, 'pump', (t, home) => {
      pump.object.position.set(home.x + 0.032 * smooth(t * 2.5), home.y - 0.23 * smooth((t - 0.2) / 0.8), home.z);
    }),
  });

  const sleeveMaterial = kit.boltUsed.clone();
  const sleeves = new THREE.Group();
  for (const [x, z] of DOWEL_AT) {
    const s = sleeveMesh(sleeveMaterial);
    s.position.set(x, FLANGE_Y - 0.0095, z);
    sleeves.add(s);
  }
  add('dowelSleeves', sleeves, V(DOWEL_AT[0][0], FLANGE_Y - 0.017, DOWEL_AT[0][1]), view(-0.1, -1, 0.1, 0.38), {
    removeOffset: V(0, -0.065, 0),
    setCondition: conditionSwitch(sleeveMaterial, kit.boltUsed, kit.boltZinc),
  });

  const gasketMaterial = kit.ringOld.clone();
  const gasket = torus(0.0133, 0.0027, [PUMP_PORT[0], FLANGE_Y - 0.0048, PUMP_PORT[1]], gasketMaterial, 'y', 10, 32);
  add('pumpGasket', gasket, V(0.0133, 0, 0), view(0.05, -1, 0.1, 0.34), {
    removeOffset: V(0, -0.06, 0),
    setCondition: conditionSwitch(gasketMaterial, kit.ringOld, kit.ringNew),
  });

  // ---------------------------------------------------------------------------
  // Oil-pump belt
  // ---------------------------------------------------------------------------

  const wearMaterial = new THREE.MeshStandardMaterial({ color: 0x5c4b32, roughness: 0.8 });
  const beltDecor: { print: THREE.Object3D[]; wear: THREE.Object3D[] } = { print: [], wear: [] };
  const belt = buildBeltSet(kit.beltOld, (path) => {
    const holder = new THREE.Group();
    const print = beltMarks(path, kit.print, 'print');
    const wear = beltMarks(path, wearMaterial, 'wear');
    beltDecor.print.push(print);
    beltDecor.wear.push(wear);
    holder.add(print, wear);
    return holder;
  });
  const beltCondition = (condition: 'old' | 'new'): void => {
    const material = condition === 'new' ? kit.beltNew : kit.beltOld;
    belt.tight.setMaterial(material);
    belt.loose.setMaterial(material);
    for (const o of beltDecor.print) o.visible = condition === 'new';
    for (const o of beltDecor.wear) o.visible = condition === 'old';
  };
  beltCondition('old');
  // on the front run, where the stretched and the slack belt nearly coincide
  add('oilBelt', belt.group, V(0.001, -0.08, BELT.width / 2), view(-0.82, 0.57, -0.02, 0.42), {
    pose: tracked(belt.group, 'belt', (t, home) => {
      belt.group.position.set(home.x - 0.095 * smooth(t / 0.6), home.y - 0.17 * smooth((t - 0.55) / 0.45), home.z);
    }),
    setCondition: beltCondition,
  });
  // second belt that shows the progress while the new one is being laid on
  const preview = buildBeltSet(kit.beltNew, (path) => beltMarks(path, kit.print, 'print'));
  preview.group.visible = false;
  preview.group.name = 'bottom.oilBeltPreview';
  car.add(preview.group);

  // ---------------------------------------------------------------------------
  // Sealant residue on the block
  // ---------------------------------------------------------------------------

  const railPath = roundedRect(-0.452, -0.0245, 1.2352, 1.4848, 0.022)
    .getSpacedPoints(100)
    .slice(0, -1)
    .map((p) => V(p.x, FLANGE_Y - 0.0021, p.y));
  const blockLumps = [
    buildResidue(lumpsAlong(railPath, 54, V(0, -1, 0), 0.0048, 12), kit.residue),
    buildResidue(lumpsAlong(flangeSealPath(-0.4612), 24, V(-1, 0, 0), 0.0042, 21), kit.residue),
  ];
  const blockResidue = new THREE.Group();
  const blockResidueInner = new THREE.Group();
  for (const r of blockLumps) blockResidueInner.add(r.mesh);
  blockResidue.add(blockResidueInner);
  add('residueBlock', blockResidue, V(-0.25, FLANGE_Y - 0.003, 1.485), view(-0.18, -1, 0.14, 0.7), {
    pose: (t) => {
      for (const r of blockLumps) r.scrape(t);
    },
  });

  // ---------------------------------------------------------------------------
  // Bench items (world space)
  // ---------------------------------------------------------------------------

  world.add(buildTable(kit));
  add('timingKit', buildTimingKit(kit), V(0, 0.094, 0), view(-0.4, 0.95, 0.85, 0.92), {}, world);

  const benchSump = new THREE.Group();
  benchSump.add(benchPan);
  benchSump.position.copy(BENCH_SUMP_AT);
  const sumpBead = buildBead(sealPath(0.3522), true, 0.0031, kit.bead);
  benchSump.add(sumpBead.object);
  add('benchSump', benchSump, V(-0.25, 0.351, 1.49), view(-0.55, 0.83, 0, 1.0), { removeOffset: V(0, 0.2, 0) }, world);

  const sumpLumps = buildResidue(lumpsAlong(sealPath(0.3508), 64, V(0, 1, 0), 0.0048, 5), kit.residue);
  const sumpResidue = new THREE.Group();
  sumpResidue.add(sumpLumps.mesh);
  add(
    'residueSump',
    sumpResidue,
    V(-0.4965, 0.353, 1.36),
    view(-0.45, 0.89, 0, 0.82),
    { pose: (t) => sumpLumps.scrape(t) },
    benchSump,
  );

  const benchFlange = new THREE.Group();
  const newFlange = buildFlange(kit, 'new');
  const flangeBead = buildBead(flangeSealPath(-0.4577), false, 0.0027, kit.bead);
  const lying = new THREE.Group();
  lying.add(newFlange.group, flangeBead.object);
  // sealing face (+X) up, rounded top pointing away from the viewer
  lying.quaternion
    .setFromAxisAngle(V(0, 1, 0), Math.PI)
    .multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 2));
  lying.position.set(-0.4875, 0.43, CRANK_Z).applyQuaternion(lying.quaternion).negate();
  benchFlange.add(lying);
  benchFlange.position.copy(BENCH_FLANGE_AT);
  add('benchFlange', benchFlange, V(0.035, 0.031, 0), view(-0.45, 0.89, 0, 0.6), { removeOffset: V(0, 0.2, 0) }, world);

  // ---------------------------------------------------------------------------
  // Dependent visuals and effects
  // ---------------------------------------------------------------------------

  const random = rng(3);
  const sourceDrain = { position: V(DRAIN.x, DRAIN.y - 0.001, DRAIN.z), radius: 0.0092 };
  const sourceFilter = { position: V(FILTER.x + random() * 0.0005, 0.395, FILTER.z), radius: 0.0052 };
  const flow = buildOilFlow(() => {
    const filterOpen = state.filterDrain > 0.5;
    const drainOpen = state.drain > 0.5;
    if (filterOpen && (lastOpened === 'filter' || !drainOpen)) return sourceFilter;
    return sourceDrain;
  });
  world.add(flow.object);

  let shownProgress = -1;
  refresh = (): void => {
    blockResidueInner.visible = state.sump > 0.02 || state.flange > 0.02;
    drop.visible = state.drain > 0.6;
    smallRing.visible = state.cap < 0.5;
    const loose = state.pump > 0.3;
    belt.setLoose(loose);
    preview.setLoose(loose);
    const laying = beltProgress > 0.001 && beltProgress < 0.999;
    const progress = laying ? beltProgress : 1;
    if (progress !== shownProgress) {
      shownProgress = progress;
      belt.setProgress(progress);
    }
    preview.group.visible = state.belt > 0.99 && beltProgress > 0.001;
  };
  refresh();

  let travel = 0;
  return {
    id: 'bottom',
    car,
    world,
    parts,
    effects: {
      crankAngle: (degrees) => {
        const angle = THREE.MathUtils.degToRad(degrees);
        crankNose.rotation.x = angle;
        pump.sprocket.rotation.x = (angle * BELT.crankR) / BELT.pumpR;
        const next = -angle * BELT.crankR;
        if (Math.abs(next - travel) < 0.0004) return;
        travel = next;
        belt.setTravel(travel);
        preview.setTravel(travel);
      },
      oilBeltProgress: (value) => {
        beltProgress = value;
        preview.setProgress(value);
        refresh();
      },
      oilFlow: (value) => flow.setFlow(value > 0.5),
      sealantBead: (value) => sumpBead.set(value),
      flangeBead: (value) => flangeBead.set(value),
      liftHeight: (value) => flow.setLift(value),
    },
    update(dt, time) {
      flow.update(dt, time);
    },
  };
};
