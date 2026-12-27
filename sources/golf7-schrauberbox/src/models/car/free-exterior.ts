/** Exterior assemblies. The same geometry is used in the workshop and in the timing-belt job. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { FreePart } from '../../sandbox/parts';
import { noseFrame } from './body';
import type { CarMaterials } from './materials';
import { group, span, view } from './part-util';
import { roofEndPoint, skinPoint, topY, windscreenPoint } from './shape';
import { add, Batch, rod, tubeGeo, vec } from './util';

const rbox = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 2, r);
const HATCH_OPEN = 1.55;
const hatchFoot = (side: number) => vec(side * 0.594, 0.935, -1.871);
const hatchEye = (side: number) => vec(side * 0.601, 1.243, -1.682);

/** Preserve the painted panels' car-space coordinates even on a pivoting part. */
function collect(car: THREE.Group, name: string, match: RegExp, pivot = vec(0, 0, 0)): THREE.Group {
  const part = group(name);
  part.position.copy(pivot);
  const items: THREE.Object3D[] = [];
  car.traverse(o => { if (match.test(o.name)) items.push(o); });
  car.add(part);
  for (const o of items) part.attach(o);
  return part;
}

/** Extract along the mount first. Large covers tilt slightly after clearing their locating tabs. */
function pull(
  object: THREE.Object3D,
  label: string,
  at: THREE.Vector3,
  camera: ReturnType<typeof view>,
  offset: THREE.Vector3,
  needs: string[] = [],
  tilt = 0,
): FreePart {
  const anchor = object.worldToLocal(at.clone());
  const part: FreePart = {
    id: object.name, object, anchor, view: camera, removeOffset: offset,
    free: { label, zone: 'body', needs },
  };
  if (tilt) {
    const home = object.position.clone();
    const rot = object.quaternion.clone();
    const centre = anchor.clone().applyQuaternion(rot).add(home);
    part.duration = 0.95;
    part.pose = t => {
      object.quaternion.copy(rot);
      object.rotateX(tilt * span(t, 0.53, 1));
      object.position.copy(anchor).applyQuaternion(object.quaternion).negate().add(centre).addScaledVector(offset, t);
    };
  }
  return part;
}

export function freeExterior(m: CarMaterials, car: THREE.Group): FreePart[] {
  const parts: FreePart[] = [];
  const node = (name: string): THREE.Object3D => car.getObjectByName(name)!;
  const front = (x: number, y: number) => noseFrame(x, y, 0).p;

  const badge = node('car.frontBadge');
  const plate = node('car.frontPlate');
  const rearPlate = node('car.rearPlate');
  const grille = node('car.grille');
  const bumper = collect(car, 'car.frontBumper', /^(frontBumper\.|lipFront\.|hoodLine\.|frontSeam\.|bumperTrim$|frontSensors$)/);
  const rear = collect(car, 'car.rearBumper', /^(rearBumper\.|lipRear\.|diffuser\.|reflex\.|rearSensors$)/);
  parts.push(
    pull(badge, 'Emblem im Kühlergrill', badge.position, view(-0.2, 0.18, 1, 0.49), vec(0, 0.018, 0.13)),
    pull(plate, 'Kennzeichen vorn', plate.position, view(-0.17, 0.21, 1, 0.95), vec(0, 0.024, 0.19)),
    pull(grille, 'Kühlergrill', front(0.23, 0.697), view(-0.24, 0.21, 1, 1.55), vec(0, 0.03, 0.26), [badge.name]),
    pull(bumper, 'Stoßfänger vorn', front(0.33, 0.576), view(-0.29, 0.29, 1, 2.85),
      vec(0, -0.045, 0.76), [grille.name, plate.name, 'car.fogLampL', 'car.fogLampR'], -0.075),
    pull(rearPlate, 'Kennzeichen hinten', rearPlate.position, view(0.1, 0.18, -1, 0.98), vec(0, 0.015, -0.19)),
    pull(rear, 'Stoßfänger hinten', vec(0.33, 0.545, -2.046), view(0.35, 0.26, -1, 2.78),
      vec(0, -0.026, -0.65), [rearPlate.name], 0.08),
  );

  for (const [side, s, label] of [['L', 1, 'links'], ['R', -1, 'rechts']] as const) {
    const headlight = node('car.headlight' + side);
    const housing = car.getObjectByName('car.headlightHousing.' + side);
    if (housing) headlight.attach(housing);
    const lens = front(0.626, 0.738);
    const fog = front(0.676, 0.418);
    const tail = skinPoint(-2.01, 0.91, new THREE.Vector3());
    for (const p of [lens, fog, tail]) p.x *= s;
    const wing = collect(car, 'car.frontFender' + side, new RegExp('^(frontFender|fenderTop|archFront|hoodSideGap)\\.' + side + '$'));
    const lamp = collect(car, 'car.tailLight' + side, new RegExp('^fixedLamp\\.' + side + '$'));
    const wiper = collect(car, 'car.wiper' + side, new RegExp('^wiper\\.' + side + '$'));
    const blade = windscreenPoint(0.386, 0.085, new THREE.Vector3());
    blade.x *= s;
    parts.push(
      pull(headlight, 'Scheinwerfer ' + label, lens, view(0.44 * s, 0.25, 1, 0.99),
        vec(0.015 * s, -0.062, 0.34), [bumper.name, 'car.hood']),
      pull(node('car.fogLamp' + side), 'Nebelscheinwerfer ' + label, fog, view(0.65 * s, 0.25, 1, 0.65),
        vec(0.12 * s, 0.023, 0.19)),
      pull(wing, 'Kotflügel vorn ' + label, vec(0.872 * s, 0.798, 1.31), view(s, 0.32, 0.17, 1.97),
        vec(0.368 * s, 0.075, 0.058), [headlight.name, 'car.hood'], 0.037),
      pull(lamp, 'Äußere Rückleuchte ' + label, tail, view(0.61 * s, 0.18, -1, 0.87),
        vec(0.069 * s, 0.014, -0.19), ['car.tailgate']),
      pull(wiper, 'Scheibenwischer ' + label, blade, view(0.64 * s, 0.92, 0.5, 1.2), vec(0.088 * s, 0.32, -0.19)),
    );
  }
  const screen = collect(car, 'car.windscreen', /^(windscreen|screenBorder|screenSeal)\./);
  const aerial = node('car.aerial');
  parts.push(
    pull(screen, 'Frontscheibe', windscreenPoint(0, 0.53, new THREE.Vector3()), view(-0.45, 0.82, 0.68, 2.29),
      vec(0, 0.5, -0.125), ['car.wiperL', 'car.wiperR'], 0.11),
    pull(aerial, 'Dachantenne', aerial.position, view(-0.51, 0.73, -0.56, 0.71), vec(0, 0.17, -0.04)),
    tailgate(m, car),
    ...boot(m, car),
    ...fuelFiller(m, car),
  );
  // The gas springs leave with the panels, the studs stay on the body.
  car.attach(node('strutMount'));
  car.attach(node('strutStud'));
  const hood = collect(car, 'car.hoodCarrier', /^car\.hood(\.strut)?$/);
  const hatch = collect(car, 'car.tailgateCarrier', /^(car\.tailgate|hatchPiston|hatchCylinder)$/);
  // Once open, the gas spring itself acts as the pick target for removal.
  const spring = (panel: string, angle: number, eye: THREE.Vector3, foot: THREE.Vector3) => {
    const hinge = node(panel).position;
    return eye.sub(hinge).applyAxisAngle(vec(1, 0, 0), angle).add(hinge).lerp(foot, 0.4);
  };
  const hoodEye = vec(0.693, topY(0.693, 1.541) - 0.024, 1.541);
  const carriers = [
    pull(hood, 'Motorhaube mit Gasfeder', spring('car.hood', -Math.PI / 3, hoodEye, vec(0.726, 0.884, 0.991)),
      view(1, 0.12, -0.35, 2.45), vec(0, 0.422, 0.68), ['car.hood']),
    pull(hatch, 'Heckklappe mit Gasfedern', spring('car.tailgate', HATCH_OPEN, hatchEye(-1), hatchFoot(-1)),
      view(-0.42, 0.06, -1, 2.52), vec(0, 0.36, -0.78), ['car.tailgate']),
  ];
  carriers[0].free.detail = 'Wähle bei geöffneter Haube die Gasfeder aus, um die ganze Haube abzunehmen.';
  carriers[1].free.detail = 'Heckscheibe, Wischer und innere Rückleuchten bleiben an der Klappe.';
  for (const part of carriers) {
    const offset = part.removeOffset!;
    // The front socket has to clear the lip of the cowl before lifting.
    const release = part.object === hood ? 0.065 : 0;
    part.duration = 1.04;
    part.pose = t => {
      part.object.position.y = offset.y * span(t, 0, 0.61);
      part.object.position.z = release * span(t, 0, 0.25) + (offset.z - release) * span(t, 0.28, 1);
    };
  }
  return [...parts, ...carriers];
}

/** Fuel flap pivots about the leading edge, exposing the screw cap inside the recessed cup. */
function fuelFiller(m: CarMaterials, car: THREE.Group): FreePart[] {
  const pivot = vec(-0.864, 0.922, -1.383);
  const flap = collect(car, 'car.fuelDoor', /^(fuelDoor|fuelDoorBack)\.R$/, pivot);
  const cap = group('car.fuelCap', -0.821, 0.918, -1.515);
  car.add(cap);
  const axis = vec(-1, 0.09, -0.05).normalize();
  const rot = new THREE.Quaternion().setFromUnitVectors(vec(0, 1, 0), axis);
  const tube = (r: number, h: number, hollow = false) => new THREE.CylinderGeometry(r, r, h, 32, 1, hollow).applyQuaternion(rot);
  const mouth = cap.position.clone().addScaledVector(axis, -0.02);
  add(car, tube(0.035, 0.045, true).translate(mouth.x, mouth.y, mouth.z), m.steel, 'fillerMouth');
  add(car, tube(0.033, 0.022).translate(mouth.x, mouth.y, mouth.z), m.gap, 'fillerThroat');
  const lip = mouth.clone().addScaledVector(axis, 0.0225);
  add(car, new THREE.TorusGeometry(0.0325, 0.003, 8, 32).rotateX(-Math.PI / 2)
    .applyQuaternion(rot).translate(lip.x, lip.y, lip.z), m.zinc, 'fillerRim');
  add(cap, tube(0.043, 0.027), m.blackTrim);
  add(cap, rbox(0.015, 0.016, 0.072, 0.004).translate(-0.015, 0, 0), m.blackPlastic);
  add(cap, rbox(0.003, 0.009, 0.037, 0.001).translate(-0.023, 0, 0), m.greenPlastic);
  const pivotArm = add(car, new THREE.CylinderGeometry(0.0065, 0.0065, 1, 10), m.blackTrim, 'fuelHinge');
  const foot = vec(-0.818, 0.918, -1.438);
  const local = vec(0.017, 0, -0.063);
  const point = new THREE.Vector3();
  const arm = new THREE.Vector3();
  const up = vec(0, 1, 0);
  const capPart = pull(cap, 'Tankverschluss', cap.position, view(-1, 0.16, -0.38, 0.45), axis.clone().multiplyScalar(0.11), [flap.name]);
  const home = cap.position.clone();
  capPart.pose = t => {
    cap.quaternion.setFromAxisAngle(axis, 1.65 * span(t, 0, 0.53));
    cap.position.copy(home).addScaledVector(axis, 0.008 * t + 0.097 * span(t, 0.37, 1));
  };
  return [
    {
      id: flap.name, object: flap, anchor: vec(-0.85, 0.926, -1.574).sub(pivot),
      hideWhenRemoved: false, view: view(-1, 0.26, -0.36, 0.88),
      free: { label: 'Tankklappe', zone: 'body', hinge: true },
      pose(t) {
        flap.position.x = pivot.x - 0.022 * span(t, 0, 0.35);
        flap.rotation.y = 1.55 * span(t, 0.16, 1);
        point.copy(local).applyQuaternion(flap.quaternion).add(flap.position);
        arm.subVectors(point, foot);
        pivotArm.scale.y = arm.length();
        pivotArm.quaternion.setFromUnitVectors(up, arm.normalize());
        pivotArm.position.lerpVectors(foot, point, 0.5);
      },
    },
    capPart,
  ];
}

/** The spoiler, rear glass, wiper, handle and inboard lights all ride the same hinge. */
function tailgate(m: CarMaterials, car: THREE.Group): FreePart {
  const hinge = roofEndPoint(0);
  const gate = collect(car, 'car.tailgate',
    /^(tailgate\.|tailPillar\.|rearBorder\.|rearWindow\.|rearSeal\.|spoiler|brakeLight3\.|hatch)/, hinge);
  const panel = new Batch();
  const fixed = new Batch();
  // Inner trim, latch and recess on the hatch.
  const inside = group('hatchTrim');
  inside.position.copy(hinge).negate();
  gate.add(inside);
  panel.add(m.interior, rbox(1.09, 0.283, 0.06, 0.026).rotateX(0.105).translate(0, 0.839, -1.948));
  panel.add(m.blackTrim, rbox(0.11, 0.058, 0.066, 0.012).translate(0, 0.687, -1.982));
  panel.add(m.steel, rod(vec(-0.03, 0.66, -1.984), vec(0.03, 0.66, -1.984), 0.008));
  for (const side of [-1, 1]) {
    const x = 0.34 * side;
    panel.add(m.blackTrim, rbox(0.16, 0.059, 0.023, 0.01).translate(x, 0.784, -1.92));
    panel.add(m.gap, rbox(0.14, 0.043, 0.012, 0.006).translate(x, 0.786, -1.907));
    panel.add(m.interior, rbox(0.151, 0.014, 0.032, 0.006).translate(x, 0.775, -1.898));
  }
  panel.into(inside, 'hatchTrim');
  // Luggage bay and load sill. The weatherstrip follows the aperture, not the hatch.
  fixed.add(m.interior, rbox(1.11, 0.196, 0.09, 0.015).translate(0, 0.547, -1.927));
  fixed.add(m.blackTrim, rbox(1.084, 0.026, 0.128, 0.009).translate(0, 0.627, -1.963));
  fixed.add(m.bayBlack, rbox(1.11, 0.11, 0.066, 0.01).translate(0, 0.483, -1.977));
  fixed.add(m.steel, rod(vec(0, 0.63, -1.977), vec(0, 0.66, -1.977), 0.009));
  const springs: Array<(angle: number) => void> = [];
  for (const s of [1, -1]) {
    // The lower bin stays inboard of the rear wheel well. The trim
    // flares out over the liner only once above the spring and tyre.
    fixed.add(m.bayBlack, rbox(0.102, 0.148, 0.615, 0.014).translate(s * 0.518, 0.524, -1.578));
    fixed.add(m.interior, rbox(0.025, 0.162, 0.584, 0.011).translate(s * 0.557, 0.665, -1.606),
      rbox(0.121, 0.214, 0.584, 0.022).translate(s * 0.606, 0.827, -1.606));
    fixed.add(m.underfloor, rbox(0.13, 0.35, 0.108, 0.027).translate(s * 0.603, 0.655, -1.882));
    fixed.add(m.blackPlastic, rbox(0.18, 0.054, 0.186, 0.019).translate(s * 0.482, 0.909, -1.636));
    for (let i = 1; i <= 16; ++i) {
      fixed.add(m.bayBlack, new THREE.BoxGeometry(0.01, 0.006, 0.076).translate(s * 0.03 * i, 0.639, -1.962));
    }
    const edge = [
      vec(0, 0.64, -1.966), vec(s * 0.452, 0.64, -1.956), vec(s * 0.552, 0.677, -1.928),
      vec(s * 0.569, 0.858, -1.922), vec(s * 0.622, 1.001, -1.88),
      vec(s * 0.624, 1.17, -1.731), vec(s * 0.592, 1.307, -1.57), vec(s * 0.484, 1.348, -1.545),
      vec(0, 1.397, -1.542),
    ];
    fixed.add(m.rubber, tubeGeo(edge, 0.013, 54));
    fixed.add(m.innerPaint, tubeGeo(edge.map(p => p.clone().add(vec(s * 0.017, 0, 0.018))), 0.025, 54));
    const base = hatchFoot(s);
    const eye = hatchEye(s).sub(hinge);
    const piston = add(car, new THREE.CylinderGeometry(0.0045, 0.0045, 1, 10), m.machined, 'hatchPiston');
    const cylinder = add(car, new THREE.CylinderGeometry(0.01, 0.01, 0.32, 12), m.blackPlastic, 'hatchCylinder');
    fixed.add(m.innerPaint, rod(base, vec(s * 0.62, 0.92, -1.91), 0.01));
    fixed.add(m.blackTrim, new THREE.SphereGeometry(0.016, 12, 8).translate(base.x, base.y, base.z));
    add(gate, new THREE.SphereGeometry(0.015, 12, 8).translate(eye.x, eye.y, eye.z), m.blackTrim, 'hatchJoint');
    const point = new THREE.Vector3();
    const direction = new THREE.Vector3();
    const xAxis = vec(1, 0, 0);
    const up = vec(0, 1, 0);
    springs.push(angle => {
      point.copy(eye).applyAxisAngle(xAxis, angle).add(hinge);
      direction.subVectors(point, base);
      const exposed = Math.max(0, direction.length() - 0.32);
      direction.normalize();
      piston.quaternion.setFromUnitVectors(up, direction);
      cylinder.quaternion.copy(piston.quaternion);
      piston.scale.y = exposed;
      piston.position.copy(base).addScaledVector(direction, exposed * 0.5);
      cylinder.position.copy(point).addScaledVector(direction, -0.16);
    });
  }
  fixed.into(car, 'car.bootTrim');
  return {
    id: gate.name, object: gate,
    anchor: vec(0, 0.932, -2.02).sub(hinge), hideWhenRemoved: false, duration: 1.12,
    free: { label: 'Heckklappe', zone: 'body', hinge: true },
    view: view(0.29, 0.22, -1, 2.75),
    pose(t) {
      gate.rotation.x = HATCH_OPEN * t;
      for (const set of springs) set(gate.rotation.x);
    },
  };
}

/** False floor with a pull strap, a narrow spare on a pressed rim and the original tool tray. */
function boot(m: CarMaterials, car: THREE.Group): FreePart[] {
  const centre = vec(-0.063, 0.523, -1.583);
  const floor = group('car.bootFloor', 0, 0.613, centre.z);
  const spare = group('car.spareWheel', centre.x, centre.y, centre.z);
  const nut = group('car.spareNut', centre.x, 0.577, centre.z);
  const kit = group('car.jackKit', 0.339, centre.y, centre.z);
  car.add(floor, spare, nut, kit);

  const b = new Batch();
  b.add(m.seat, rbox(1.068, 0.022, 0.579, 0.01));
  b.add(m.interior, rbox(1.044, 0.009, 0.547, 0.004).translate(0, 0.01, 0));
  b.add(m.blackTrim, rbox(0.181, 0.009, 0.061, 0.004).translate(0, 0.016, -0.212));
  b.add(m.gap, rbox(0.134, 0.005, 0.034, 0.002).translate(0, 0.019, -0.212));
  b.add(m.liner, tubeGeo([vec(-0.07, 0.02, -0.212), vec(-0.05, 0.044, -0.212),
    vec(0.05, 0.044, -0.212), vec(0.07, 0.02, -0.212)], 0.01, 16));
  for (const sign of [-1, 1]) {
    const x = sign * 0.476;
    for (const z of [-0.186, 0.186]) {
      b.add(m.blackTrim, rbox(0.049, 0.012, 0.068, 0.005).translate(x, 0.014, z));
      b.add(m.darkSteel, new THREE.TorusGeometry(0.016, 0.0025, 6, 18)
        .rotateX(Math.PI / 2).translate(x, 0.021, z));
    }
  }
  b.into(floor, 'cargoMat');

  const turned = (profile: [number, number][]) =>
    new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 64);
  // Real voids in the stamped wheel face, so the open centre and ventilation holes
  // are visible from either side in the parts viewer.
  const face = new THREE.Shape();
  face.absarc(0, 0, 0.157, 0, Math.PI * 2, false);
  const ringOfHoles = (count: number, radius: number, hole: number): void => {
    for (let i = 0; i < count; ++i) {
      const a = i * Math.PI * 2 / count;
      const path = new THREE.Path();
      path.absarc(radius * Math.sin(a), radius * Math.cos(a), hole, 0, Math.PI * 2, true);
      face.holes.push(path);
    }
  };
  ringOfHoles(1, 0, 0.027);
  ringOfHoles(5, 0.056, 0.0085);
  ringOfHoles(12, 0.119, 0.018);
  b.add(m.darkSteel, new THREE.ExtrudeGeometry(face, { depth: 0.005, bevelEnabled: false, curveSegments: 10 })
    .rotateX(-Math.PI / 2).translate(0, 0.028, 0));
  b.add(m.darkSteel, turned([[0.15, 0.029], [0.166, 0.035], [0.174, 0.05], [0.19, 0.05],
    [0.19, 0.044], [0.176, 0.041], [0.173, -0.041], [0.19, -0.045], [0.19, -0.05],
    [0.17, -0.05], [0.161, -0.038], [0.161, 0.024], [0.15, 0.029]]));
  b.add(m.liner, turned([[0.177, -0.044], [0.201, -0.058], [0.223, -0.064], [0.26, -0.055],
    [0.275, -0.04], [0.278, -0.019], [0.27, -0.017], [0.27, -0.013], [0.278, -0.011],
    [0.278, 0.011], [0.27, 0.013], [0.27, 0.017], [0.278, 0.019], [0.275, 0.04],
    [0.26, 0.055], [0.223, 0.064], [0.201, 0.058], [0.177, 0.044], [0.177, -0.044]]));
  b.add(m.yellowPlastic, new THREE.TorusGeometry(0.151, 0.0028, 6, 64).rotateX(Math.PI / 2).translate(0, 0.034, 0));
  b.add(m.blackTrim, new THREE.TorusGeometry(0.236, 0.002, 6, 64).rotateX(Math.PI / 2).translate(0, 0.06, 0));
  b.add(m.steel, new THREE.TorusGeometry(0.179, 0.002, 6, 64).rotateX(Math.PI / 2).translate(0, 0.049, 0));
  b.into(spare, 'spaceSaver');
  add(car, new THREE.CylinderGeometry(0.007, 0.009, 0.109, 12).translate(centre.x, 0.51, centre.z), m.zinc, 'sparePost');
  b.add(m.blackTrim, new THREE.CylinderGeometry(0.019, 0.044, 0.021, 28).translate(0, -0.01, 0));
  b.add(m.blackPlastic, rbox(0.09, 0.023, 0.019, 0.006).translate(0, 0.003, 0));
  b.into(nut, 'spareRetainer');

  // Scissor jack, wheel wrench and tow eye seated in moulded foam.
  b.add(m.liner, rbox(0.216, 0.083, 0.491, 0.012).translate(0, -0.019, 0));
  b.add(m.gap, rbox(0.185, 0.01, 0.442, 0.004).translate(0, 0.022, 0));
  b.add(m.zinc, rod(vec(-0.033, 0.052, -0.163), vec(-0.033, 0.052, 0.163), 0.006));
  for (const sign of [-1, 1]) {
    for (const end of [-1, 1]) {
      b.add(m.alloyDark, new THREE.BoxGeometry(0.019, 0.024, 0.148).rotateY(sign * end * 0.25)
        .translate(-0.033 + sign * 0.018, 0.052, end * 0.07));
    }
    b.add(m.zinc, new THREE.CylinderGeometry(0.009, 0.009, 0.006, 6).translate(-0.033, 0.067, sign * 0.14));
  }
  b.add(m.yellowPlastic, rbox(0.083, 0.012, 0.027, 0.003).translate(-0.033, 0.067, 0));
  b.add(m.machined, tubeGeo([vec(0.051, 0.043, 0.135), vec(0.051, 0.043, -0.16),
    vec(0.046, 0.043, -0.193), vec(-0.037, 0.043, -0.193)], 0.009, 18),
    rod(vec(-0.018, 0.043, -0.193), vec(-0.063, 0.043, -0.193), 0.015, 6));
  b.add(m.steel, new THREE.TorusGeometry(0.019, 0.006, 6, 24).rotateX(Math.PI / 2).translate(-0.057, 0.043, 0.193),
    rod(vec(-0.038, 0.043, 0.193), vec(0.056, 0.043, 0.193), 0.007));
  b.into(kit, 'toolTray');

  const sight = view(0.1, 0.78, -1, 1.32);
  const behind = ['car.tailgate', 'car.bootFloor'];
  const mat = pull(floor, 'Ladeboden', floor.position.clone().add(vec(0, 0.04, -0.21)), sight,
    vec(0, 0.216, -0.72), ['car.tailgate', 'car.parcelShelf']);
  const wheel = pull(spare, 'Notrad', centre.clone().add(vec(-0.121, 0.063, -0.181)), view(-0.08, 0.7, -1, 1.06),
    vec(0, 0.292, -0.81), [...behind, 'car.spareNut']);
  const retainer = pull(nut, 'Halteschraube am Notrad', nut.position, view(-0.12, 0.57, -1, 0.64), vec(0, 0.13, 0), behind);
  retainer.free.kind = 'bolt';
  retainer.free.tool = 'hand';
  retainer.spinAxis = vec(0, 1, 0);
  const tools = pull(kit, 'Bordwerkzeug', kit.position.clone().add(vec(-0.03, 0.07, 0)), view(-0.21, 0.62, -1, 0.94),
    vec(0, 0.287, -0.73), behind);
  mat.free.detail = 'Unter dem Ladeboden liegen Notrad und Bordwerkzeug.';
  tools.free.detail = 'Wagenheber, Radschlüssel und Abschleppöse liegen zusammen im Einsatz.';
  for (const part of [mat, wheel, tools, retainer]) part.free.zone = 'cabin';
  for (const part of [mat, wheel, tools]) {
    const home = part.object.position.clone();
    const offset = part.removeOffset!;
    part.duration = 0.95;
    part.pose = t => {
      // Clear the threaded post and the sill before moving out through the tailgate.
      part.object.position.copy(home);
      part.object.position.y += offset.y * span(t, 0, 0.49);
      part.object.position.z += offset.z * span(t, 0.34, 1);
      part.object.rotation.x = (part === mat ? 0.15 : 0.06) * span(t, 0, 0.42);
    };
  }
  return [mat, wheel, retainer, tools];
}
