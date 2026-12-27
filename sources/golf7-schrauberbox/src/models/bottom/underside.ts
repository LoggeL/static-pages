/**
 * Fixed engine hardware below the pan flange: pan rail, lower crankcase with crankshaft webs,
 * crank nose with the pressed-on oil-belt sprocket, bell housing and gearbox.
 */
import * as THREE from 'three';
import { CRANK_Y, CRANK_Z, CYLINDERS, DOWEL_AT, FLANGE_Y, MAIN_BEARINGS, PAN, PUMP_BOLTS, PUMP_PORT, SUMP_BOLTS, BELT } from './dims';
import {
  bake,
  beam,
  box,
  boltShape,
  circlePath,
  cyl,
  fixedBolt,
  latheX,
  pipe,
  planRect,
  planXZ,
  plateX,
  plateY,
  rbox,
  torus,
  type Kit,
} from './kit';

/** Toothed wheel outline in face coordinates. */
export function gearShape(tipR: number, rootR: number, teeth: number): THREE.Shape {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const pts: [number, number][] = [
      [rootR, a],
      [rootR, a + step * 0.3],
      [tipR, a + step * 0.42],
      [tipR, a + step * 0.78],
      [rootR, a + step * 0.9],
    ];
    for (const [r, angle] of pts) {
      const x = r * Math.cos(angle);
      const y = r * Math.sin(angle);
      if (i === 0 && angle === a) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
  }
  shape.closePath();
  return shape;
}

export function buildLowerCrankcase(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const railY = FLANGE_Y - 0.0016;

  // machined sealing rail, seen once the pan is off
  const rail = planXZ([
    [-0.46, 1.229],
    [0.015, 1.229],
    [0.015, 1.491],
    [-0.46, 1.491],
  ]);
  rail.holes.push(planRect(-0.447, PAN.inner.x1, PAN.inner.z0 + 0.001, PAN.inner.z1 - 0.001, 0.016, new THREE.Path()));
  g.add(plateY(rail, railY, 0.0022, kit.face, 0.0004));
  for (const [x, z] of SUMP_BOLTS) {
    if (x < -0.46) continue; // those go into the front sealing flange
    g.add(cyl(0.0115, 0.0022, [x, railY + 0.0011, z], kit.face));
    g.add(cyl(0.0046, 0.0006, [x, railY - 0.0001, z], kit.hole, 'y', 14));
  }

  // dark roof of the crankcase: everything the player sees "inside" hangs below it
  g.add(box([0.425, 0.0012, 0.236], [-0.2465, FLANGE_Y - 0.0004, CRANK_Z], kit.recess));

  const capBolt = boltShape(0.011, 0, 'xzn');
  MAIN_BEARINGS.forEach((x) => {
    // bearing cap with its two bolts
    g.add(rbox([0.026, 0.016, 0.13], [x, FLANGE_Y - 0.008, CRANK_Z], kit.iron, 0.004));
    g.add(rbox([0.03, 0.019, 0.062], [x, FLANGE_Y - 0.0095, CRANK_Z], kit.iron, 0.007));
    for (const dz of [-0.05, 0.05]) {
      g.add(fixedBolt(capBolt, kit.darkSteel, kit.recess, [x, FLANGE_Y - 0.016, CRANK_Z + dz], [0, -1, 0]));
    }
  });

  // crankshaft: counterweights, webs, journals and connecting rods peeking out of the crankcase
  const weight = (depth: number, halfWidth: number): THREE.Shape => {
    const top = FLANGE_Y - CRANK_Y;
    const s = new THREE.Shape();
    s.moveTo(-halfWidth, top);
    s.quadraticCurveTo(-halfWidth * 0.96, top - depth * 1.02, 0, top - depth);
    s.quadraticCurveTo(halfWidth * 0.96, top - depth * 1.02, halfWidth, top);
    s.closePath();
    return s;
  };
  CYLINDERS.forEach((x, i) => {
    const outer = i === 0 || i === 3;
    for (const dx of [-0.021, 0.021]) {
      g.add(plateX(weight(outer ? 0.029 : 0.014, outer ? 0.058 : 0.034), x + dx - 0.007, 0.014, CRANK_Y, CRANK_Z, kit.iron, 0.0025));
    }
    if (outer) {
      g.add(cyl(0.013, 0.03, [x, FLANGE_Y + 0.003, CRANK_Z], kit.journal, 'x'));
    } else {
      // crank pin at its lowest point with the big end of the connecting rod
      g.add(cyl(0.019, 0.03, [x, FLANGE_Y - 0.004, CRANK_Z], kit.journal, 'x'));
      g.add(cyl(0.029, 0.018, [x, FLANGE_Y + 0.001, CRANK_Z], kit.steel, 'x', 24));
      g.add(rbox([0.018, 0.012, 0.074], [x, FLANGE_Y - 0.008, CRANK_Z], kit.steel, 0.003));
      for (const dz of [-0.031, 0.031]) {
        g.add(fixedBolt(capBolt, kit.darkSteel, kit.recess, [x, FLANGE_Y - 0.013, CRANK_Z + dz], [0, -1, 0]));
      }
    }
    // piston cooling jet
    g.add(cyl(0.0065, 0.008, [x + 0.032, FLANGE_Y - 0.005, 1.272], kit.brass, 'y', 10));
    g.add(
      pipe(
        [
          [x + 0.032, FLANGE_Y - 0.007, 1.272],
          [x + 0.024, FLANGE_Y - 0.013, 1.285],
          [x + 0.012, FLANGE_Y - 0.008, 1.3],
        ],
        0.0022,
        kit.brass,
        10,
        6,
      ),
    );
  });

  // pads for the pump bolts and the pressure port of the pump
  for (const [x, z] of PUMP_BOLTS) {
    g.add(cyl(0.0115, 0.004, [x, FLANGE_Y - 0.002, z], kit.face));
    g.add(cyl(0.0045, 0.0006, [x, FLANGE_Y - 0.0043, z], kit.hole, 'y', 12));
  }
  for (const [x, z] of DOWEL_AT) g.add(torus(0.0105, 0.001, [x, FLANGE_Y - 0.0043, z], kit.recess));
  g.add(cyl(0.0185, 0.0035, [PUMP_PORT[0], FLANGE_Y - 0.00175, PUMP_PORT[1]], kit.face));
  g.add(cyl(0.0095, 0.0006, [PUMP_PORT[0], FLANGE_Y - 0.0038, PUMP_PORT[1]], kit.hole, 'y', 16));
  // oil gallery plugs
  for (const x of [-0.3, -0.13]) {
    g.add(cyl(0.008, 0.004, [x, FLANGE_Y - 0.002, 1.256], kit.brass, 'y', 14));
  }
  return bake(g);
}

/** Crank nose with oil-belt sprocket. Origin on the crank axis so that rotation.x turns it. */
export function buildCrankNose(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const teeth = Math.round((Math.PI * 2 * BELT.crankR) / BELT.pitch);
  g.add(plateX(gearShape(BELT.crankR - 0.0009, BELT.crankR - 0.0038, teeth), -0.4742, 0.0128, 0, 0, kit.sprocket, 0.0006));
  g.add(cyl(0.0356, 0.0016, [-0.4608, 0, 0], kit.sprocket, 'x', 36));
  g.add(cyl(0.029, 0.0024, [-0.4752, 0, 0], kit.sprocket, 'x', 36));
  // ground running surface of the shaft seal
  g.add(cyl(0.0272, 0.046, [-0.499, 0, 0], kit.journal, 'x', 36));
  g.add(cyl(0.0255, 0.002, [-0.523, 0, 0], kit.journal, 'x', 36));
  // seat of the camshaft-belt sprocket with its two flats
  g.add(cyl(0.021, 0.012, [-0.529, 0, 0], kit.steel, 'x', 30));
  g.add(box([0.012, 0.004, 0.012], [-0.529, 0.0215, 0], kit.steel));
  g.add(cyl(0.0105, 0.0008, [-0.5353, 0, 0], kit.recess, 'x', 24));
  g.add(cyl(0.0078, 0.0008, [-0.5357, 0, 0], kit.hole, 'x', 18));
  // timing mark so that turning the crankshaft is visible
  g.add(box([0.0008, 0.007, 0.003], [-0.5353, 0.0155, 0], kit.yellowPaint));
  const baked = bake(g);
  baked.position.set(0, CRANK_Y, CRANK_Z);
  return baked;
}

export function buildGearbox(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const bell = latheX(
    [
      [0.03, 0.0185],
      [0.176, 0.0185],
      [0.178, 0.022],
      [0.178, 0.033],
      [0.167, 0.037],
      [0.158, 0.075],
      [0.137, 0.115],
      [0.112, 0.145],
      [0.108, 0.165],
      [0.116, 0.175],
      [0.116, 0.19],
      [0.105, 0.195],
      [0.103, 0.29],
      [0.112, 0.296],
      [0.112, 0.31],
      [0.09, 0.32],
      [0.082, 0.39],
      [0.06, 0.418],
      [0.001, 0.422],
    ],
    kit.gearAlu,
    44,
  );
  bell.position.set(0, CRANK_Y, CRANK_Z);
  g.add(bell);

  // stiffening ribs on the lower half of the bell
  for (const angle of [-150, -122, -58, -30]) {
    const a = THREE.MathUtils.degToRad(angle);
    const point = (r: number, x: number): [number, number, number] => [x, CRANK_Y + r * Math.sin(a), CRANK_Z + r * Math.cos(a)];
    g.add(beam(point(0.17, 0.035), point(0.116, 0.162), 0.008, 0.012, kit.gearAlu, 0.003));
  }
  // flange bolts around the joint
  const bolt = boltShape(0.016, 0, 'hex');
  for (const angle of [-160, -135, -45, -18, 20, 70, 110, 160]) {
    const a = THREE.MathUtils.degToRad(angle);
    const y = CRANK_Y + 0.16 * Math.sin(a);
    const z = CRANK_Z + 0.16 * Math.cos(a);
    g.add(cyl(0.016, 0.02, [0.047, y, z], kit.gearAlu, 'x', 14));
    g.add(fixedBolt(bolt, kit.zinc, kit.recess, [0.057, y, z], [1, 0, 0]));
  }
  // differential bulge with the two output flanges, low and behind
  g.add(rbox([0.15, 0.13, 0.12], [0.15, 0.33, 1.255], kit.gearAlu, 0.05, 3));
  g.add(cyl(0.062, 0.03, [0.085, 0.322, 1.215], kit.gearAlu, 'x', 24));
  g.add(cyl(0.045, 0.02, [0.065, 0.322, 1.172], kit.darkSteel, 'x', 20));
  g.add(cyl(0.062, 0.03, [0.222, 0.322, 1.215], kit.gearAlu, 'x', 24));
  // gearbox oil drain and filler plugs
  const plug = boltShape(0.018, 0, 'allen');
  g.add(fixedBolt(plug, kit.darkSteel, kit.recess, [0.23, CRANK_Y - 0.109, 1.37], [0, -1, 0]));
  g.add(fixedBolt(plug, kit.darkSteel, kit.recess, [0.155, 0.3, 1.318], [0, -0.6, -0.8]));
  // lower reinforcement under the main body
  for (const z of [1.31, 1.36, 1.41]) g.add(box([0.12, 0.012, 0.008], [0.245, CRANK_Y - 0.104, z], kit.gearAlu));
  // joint face ring
  const ring = new THREE.Shape();
  ring.absarc(0, 0, 0.181, 0, Math.PI * 2, false);
  ring.holes.push(circlePath(0, 0, 0.15));
  g.add(plateX(ring, 0.0182, 0.004, CRANK_Y, CRANK_Z, kit.darkSteel, 0.0006, 48));
  return bake(g);
}
