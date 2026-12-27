/** What is seen through the windows and when the camera goes into the driver's seat. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ghPanel } from './body';
import { badge } from './details';
import type { CarMaterials } from './materials';
import { tessellate, type P2 } from './surface';
import { group } from './part-util';
import { ghX, patchColumns, roofPoint, windscreenPoint } from './shape';
import { range } from './math';
import { addPair, Batch, place, rod, tubeGeo, vec } from './util';

export const STEERING = { centre: vec(0.37, 0.835, 0.235), tilt: 0.42 } as const;

export function buildInterior(m: CarMaterials): THREE.Group {
  const root = new THREE.Group();
  root.name = 'car.interior';
  const batch = new Batch();
  const rbox = (w: number, h: number, d: number, r: number): THREE.BufferGeometry => new RoundedBoxGeometry(w, h, d, 1, r);

  // Nest each movable assembly at its mechanical pivot. Coordinates passed to
  // Batch stay in vehicle space, so the trim still lines up with the fixed car.
  function movable(id: string, origin: THREE.Vector3, build: (b: Batch) => void): void {
    const node = group(id, origin.x, origin.y, origin.z);
    const b = new Batch();
    build(b);
    for (const mesh of b.into(node, id + '.mesh')) mesh.geometry.translate(-origin.x, -origin.y, -origin.z);
    root.add(node);
  }

  // dashboard: side profile extruded across the car
  const profile = new THREE.Shape();
  profile.moveTo(0.8, 0.945);
  profile.quadraticCurveTo(0.66, 0.965, 0.545, 0.93);
  profile.quadraticCurveTo(0.49, 0.915, 0.488, 0.87);
  profile.lineTo(0.5, 0.74);
  profile.quadraticCurveTo(0.505, 0.665, 0.565, 0.645);
  profile.lineTo(0.8, 0.62);
  profile.closePath();
  const dash = new THREE.ExtrudeGeometry(profile, {
    depth: 1.464,
    bevelEnabled: true,
    bevelSize: 0.012,
    bevelThickness: 0.012,
    bevelSegments: 2,
    curveSegments: 10,
  });
  dash.rotateY(-Math.PI / 2).translate(0.732, 0, 0);
  batch.add(m.interior, dash);
  // The dashboard top follows the curved seal at the foot of the windscreen.
  const ledge = (u: number, t: number, out: THREE.Vector3): THREE.Vector3 => {
    const end = windscreenPoint(u, 0.016, new THREE.Vector3());
    end.y -= 0.003;
    return out.set(0.755 * u, 0.949, 0.754).lerp(end, t);
  };
  addPair(root, tessellate({
    columns: patchColumns(), rows: () => [0, 0.25, 0.5, 0.75, 1],
    point: ledge, sign: -1,
  }), m.interior, 'dashTop');
  for (const sign of [-1, 1]) {
    const line = (t: number, from: number, to: number) => range(from, to, 0.05).map(u => {
      const p = ledge(u, t, new THREE.Vector3());
      p.x *= sign;
      return p;
    });
    batch.add(m.blackTrim, tubeGeo(line(0.99, 0, 1), 0.0045, 24, 8));
    for (const t of [0.41, 0.47, 0.53]) batch.add(m.blackPlastic, tubeGeo(line(t, 0.08, 0.8), 0.0026, 24, 6));
  }
  // instrument binnacle, centre screen, vents, trim strip
  batch.add(m.blackPlastic, place(rbox(0.279, 0.083, 0.139, 0.019), 0.37, 0.903, 0.533));
  batch.add(m.blackTrim, place(rbox(0.255, 0.156, 0.009, 0.003), 0, 0.853, 0.48));
  movable('car.radio', vec(0, 0.85, 0.47), (b) => {
    b.add(m.blackPlastic, place(rbox(0.258, 0.164, 0.032, 0.007), 0, 0.85, 0.471, -0.08));
    b.add(m.blackGloss, place(rbox(0.19, 0.132, 0.012, 0.005), 0, 0.85, 0.454, -0.08));
    for (const x of [-0.111, 0.111]) {
      b.add(m.chrome, rod(vec(x, 0.804, 0.438), vec(x, 0.804, 0.458), 0.012));
      b.add(m.blackTrim, rod(vec(x, 0.804, 0.437), vec(x, 0.804, 0.44), 0.01));
      for (let i = 0; i < 5; i++) b.add(m.blackTrim, place(rbox(0.022, 0.013, 0.006, 0.002), x, 0.838 + 0.018 * i, 0.452 - 0.0014 * i));
    }
  });
  batch.add(m.chrome, place(new THREE.BoxGeometry(0.72, 0.008, 0.006), -0.36, 0.8, 0.482));
  for (const x of [-0.66, -0.18, 0.18, 0.66]) {
    batch.add(m.blackGloss, place(rbox(0.1, 0.05, 0.02, 0.008), x, 0.88, 0.478));
    batch.add(m.chrome, place(new THREE.BoxGeometry(0.07, 0.005, 0.004), x, 0.88, 0.466));
  }

  // centre console and gear lever
  batch.add(m.interior, place(rbox(0.2, 0.26, 0.2, 0.03), 0, 0.62, 0.46), place(rbox(0.22, 0.16, 0.62, 0.04), 0, 0.42, 0.06));
  batch.add(m.blackGloss, rod(vec(0, 0.5, 0.24), vec(0, 0.6, 0.22), 0.012));
  batch.add(m.blackTrim, place(rbox(0.19, 0.017, 0.18, 0.007), 0, 0.506, 0.242));
  batch.add(m.blackPlastic, new THREE.CylinderGeometry(0.015, 0.065, 0.064, 16).translate(0, 0.542, 0.236));
  for (const x of [-0.065, 0, 0.065]) {
    batch.add(m.chrome, rod(vec(x, 0.683, 0.338), vec(x, 0.683, 0.37), 0.026));
    batch.add(m.blackTrim, rod(vec(x, 0.683, 0.337), vec(x, 0.683, 0.34), 0.024));
    batch.add(m.whiteish, place(new THREE.BoxGeometry(0.002, 0.009, 0.002), x, 0.699, 0.336));
  }
  for (const z of [-0.115, 0]) {
    batch.add(m.blackTrim, new THREE.CylinderGeometry(0.049, 0.049, 0.006, 20).translate(0, 0.501, z));
    batch.add(m.blackGloss, new THREE.TorusGeometry(0.048, 0.004, 6, 24).rotateX(Math.PI / 2).translate(0, 0.505, z));
  }
  movable('car.shiftKnob', vec(0, 0.62, 0.218), (b) => {
    b.add(m.blackPlastic, new THREE.SphereGeometry(0.032, 16, 12).translate(0, 0.62, 0.218));
    b.add(m.chrome, new THREE.TorusGeometry(0.022, 0.0025, 6, 24).rotateX(Math.PI / 2).translate(0, 0.643, 0.218));
    b.add(m.blackGloss, new THREE.CylinderGeometry(0.02, 0.02, 0.01, 24).translate(0, 0.646, 0.218));
    b.add(m.whiteish, place(new THREE.BoxGeometry(0.02, 0.001, 0.001), 0, 0.651, 0.218));
    for (const x of [-0.01, 0, 0.01]) b.add(m.whiteish, place(new THREE.BoxGeometry(0.001, 0.001, 0.016), x, 0.651, 0.218));
  });

  // steering wheel and column
  const q = new THREE.Quaternion().setFromAxisAngle(vec(1, 0, 0), STEERING.tilt);
  const m4 = new THREE.Matrix4().compose(STEERING.centre, q, vec(1, 1, 1));
  const wheelParts = [
    new THREE.TorusGeometry(0.18, 0.016, 12, 48),
    rbox(0.14, 0.1, 0.05, 0.025),
    new THREE.BoxGeometry(0.3, 0.03, 0.018).translate(0, -0.008, 0.004),
    new THREE.BoxGeometry(0.036, 0.14, 0.018).translate(0, -0.11, 0.004),
  ];
  movable('car.steeringWheel', STEERING.centre, (b) => {
    for (const g of wheelParts) b.add(m.blackPlastic, g.applyMatrix4(m4));
    b.add(m.chrome, new THREE.TorusGeometry(0.02, 0.0025, 8, 24).translate(0, 0, -0.027).applyMatrix4(m4));
    b.add(m.blackGloss, new THREE.CircleGeometry(0.018, 24).rotateY(Math.PI).translate(0, 0, -0.027).applyMatrix4(m4));
    for (const side of [-1, 1]) {
      b.add(m.chrome, new THREE.BoxGeometry(0.004, 0.096, 0.004).translate(side * 0.015, -0.102, -0.008).applyMatrix4(m4));
      b.add(m.blackGloss, rbox(0.053, 0.038, 0.012, 0.005).translate(side * 0.105, -0.005, -0.009).applyMatrix4(m4));
      for (let i = -1; i <= 1; i++) {
        b.add(m.blackTrim, rbox(0.013, 0.027, 0.005, 0.002).translate(side * 0.105 + 0.016 * i, -0.005, -0.016).applyMatrix4(m4));
        b.add(m.whiteish, new THREE.BoxGeometry(0.006, 0.002, 0.001).translate(side * 0.105 + 0.016 * i, -0.005, -0.019).applyMatrix4(m4));
      }
    }
  });
  const roundel = badge(m, 0.017);
  roundel.position.set(0, 0, -0.029).applyQuaternion(q);
  roundel.rotation.set(STEERING.tilt, Math.PI, 0);
  root.getObjectByName('car.steeringWheel')!.add(roundel);
  batch.add(m.blackPlastic, rod(vec(0.37, 0.828, 0.255), vec(0.37, 0.745, 0.52), 0.032), place(rbox(0.1, 0.085, 0.1, 0.025), 0.37, 0.795, 0.36, 0.3));
  // indicator stalks
  for (const s of [1, -1]) batch.add(m.blackPlastic, rod(vec(0.37 + s * 0.045, 0.805, 0.345), vec(0.37 + s * 0.16, 0.82, 0.31), 0.009));
  // pedals
  for (const [x, w] of [
    [0.5, 0.05],
    [0.4, 0.07],
    [0.27, 0.045],
  ]) {
    batch.add(m.blackPlastic, place(rbox(w, 0.08, 0.016, 0.006), x, 0.37, 0.7, -0.5));
    batch.add(m.darkSteel, rod(vec(x, 0.4, 0.71), vec(x, 0.56, 0.78), 0.007));
  }

  // Front seats, rail carriers and separate headrests. Rails stay bolted to
  // the floor as the runner and seat slide out of the doorway.
  for (const sign of [1, -1]) {
    const side = sign > 0 ? 'L' : 'R';
    const x = sign * 0.375;
    batch.add(m.interior, place(rbox(0.635, 0.026, 1.71, 0.009), sign * 0.443, 0.257, -0.04));
    for (const dx of [-0.168, 0.168]) {
      batch.add(m.darkSteel, place(rbox(0.04, 0.042, 0.57, 0.008), x + dx, 0.289, -0.074));
      batch.add(m.blackTrim, place(rbox(0.018, 0.006, 0.54, 0.002), x + dx, 0.311, -0.074));
      for (const z of [-0.34, 0.185]) batch.add(m.zinc, new THREE.CylinderGeometry(0.011, 0.011, 0.006, 6).translate(x + dx, 0.315, z));
    }
    movable('car.seatF' + side, vec(x, 0.31, -0.05), (b) => {
      b.add(m.blackPlastic, place(rbox(0.414, 0.096, 0.425, 0.022), x, 0.367, -0.04));
      b.add(m.seat, place(rbox(0.416, 0.12, 0.46, 0.05), x, 0.45, -0.02, -0.07));
      b.add(m.seat, place(rbox(0.39, 0.6, 0.11, 0.05), x, 0.76, -0.33, -0.22));
      for (const offset of [-0.198, 0.198]) {
        b.add(m.interior, place(rbox(0.078, 0.5, 0.16, 0.033), x + offset, 0.73, -0.305, -0.22));
        b.add(m.interior, place(rbox(0.078, 0.108, 0.46, 0.034), x + offset, 0.47, -0.02, -0.07));
      }
      for (let i = -2; i <= 2; i++) {
        b.add(m.interior, place(rbox(0.298, 0.003, 0.004, 0.001), x, 0.509 + i * 0.005, -0.022 + i * 0.071, -0.07));
        b.add(m.interior, place(rbox(0.302, 0.003, 0.004, 0.001), x, 0.767 + i * 0.078, -0.275 - i * 0.0175, -0.22));
      }
      const outer = x + sign * 0.219;
      b.add(m.blackTrim, rod(vec(outer - 0.024, 0.419, -0.216), vec(outer + 0.024, 0.419, -0.216), 0.044));
      b.add(m.blackPlastic, place(rbox(0.027, 0.027, 0.135, 0.009), outer, 0.387, 0.042, -0.05));
      b.add(m.blackTrim, place(rbox(0.026, 0.122, 0.05, 0.008), x - sign * 0.242, 0.49, -0.183, 0.29));
      b.add(m.redPlastic, place(rbox(0.02, 0.014, 0.035, 0.004), x - sign * 0.242, 0.548, -0.166, 0.29));
    });
    movable('car.headrestF' + side, vec(x, 1.14, -0.42), (b) => {
      b.add(m.seat, place(rbox(0.24, 0.17, 0.09, 0.04), x, 1.14, -0.42, -0.1));
      for (const d of [-0.054, 0.054]) b.add(m.chrome, rod(vec(x + d, 1.012, -0.39), vec(x + d, 1.08, -0.41), 0.006));
    });
  }

  // The rear plinth ends between the wheel housings. Its two cheeks follow
  // the rear aperture and cover the gap between the carpet and arch trim.
  batch.add(m.interior, place(rbox(1.132, 0.214, 0.51, 0.023), 0, 0.355, -0.982));
  const cheek = new THREE.Shape([
    [0.808, 0.251], [0.824, 0.314], [1.207, 0.765], [1.398, 0.765],
    [1.398, 0.697], [1.211, 0.693], [1.085, 0.606], [0.989, 0.489], [0.92, 0.251],
  ].map(([z, y]) => new THREE.Vector2(z, y)));
  for (const x of [0.571, -0.773]) {
    const trim = new THREE.ExtrudeGeometry(cheek, { depth: 0.202, bevelEnabled: false });
    batch.add(m.interior, trim.rotateY(Math.PI / 2).translate(x, 0, 0));
  }
  // Rear bench. The left 60% section carries the centre headrest.
  batch.add(m.seat, place(rbox(1.133, 0.14, 0.44, 0.06), 0, 0.5, -0.9, -0.1));
  for (const [side, x, width, rests] of [['L', 0.219, 0.691, [0.44, 0]], ['R', -0.349, 0.434, [-0.44]]] as const) {
    movable('car.backrestR' + side, vec(x, 0.635, -1.152), (b) => {
      b.add(m.seat, place(rbox(width, 0.52, 0.116, 0.048), x, 0.798, -1.202, -0.3));
      b.add(m.interior, place(rbox(width - 0.058, 0.466, 0.018, 0.009), x, 0.778, -1.256, -0.3));
      for (const cx of rests) {
        b.add(m.seat, place(rbox(0.202, 0.128, 0.087, 0.034), cx, 1.093, -1.3, -0.15));
        batch.add(m.blackPlastic, place(rbox(0.032, 0.024, 0.062, 0.007), cx, 0.572, -0.989));
        batch.add(m.redPlastic, place(rbox(0.023, 0.012, 0.03, 0.004), cx, 0.586, -0.995));
      }
    });
  }
  movable('car.parcelShelf', vec(0, 0.955, -1.58), (b) => {
    b.add(m.interior, place(rbox(1.108, 0.025, 0.399, 0.01), 0, 0.955, -1.58));
    b.add(m.blackPlastic, place(rbox(1.082, 0.016, 0.026, 0.007), 0, 0.94, -1.754));
  });
  batch.add(m.interior, place(new THREE.BoxGeometry(1.14, 0.012, 0.7), 0, 0.45, -1.55));

  // Fixed door sills and load-bearing centre pillars stay when the doors go.
  for (const sign of [1, -1]) {
    batch.add(m.interior, place(rbox(0.194, 0.269, 0.48, 0.024), sign * 0.674, 0.851, -1.427));
    batch.add(m.innerPaint, place(rbox(0.143, 0.081, 1.67, 0.012), sign * 0.791, 0.262, -0.003));
    batch.add(m.blackTrim, place(rbox(0.093, 0.048, 1.627, 0.013), sign * 0.761, 0.3, -0.002));
    batch.add(m.interior, place(rbox(0.137, 0.636, 0.125, 0.017), sign * 0.701, 0.568, 0.863));
    batch.add(m.interior, place(rbox(0.097, 0.558, 0.069, 0.012), sign * 0.762, 0.571, 0.837, -0.072));
    batch.add(m.underfloor, place(rbox(0.043, 0.484, 0.058, 0.012), sign * 0.739, 0.511, 0.793, -0.03));
    batch.add(m.chrome, place(rbox(0.029, 0.002, 0.661, 0.001), sign * 0.766, 0.325, 0.26));
    const pillar = [
      vec(sign * 0.771, 0.293, -0.252), vec(sign * 0.765, 0.655, -0.29),
      vec(sign * 0.754, 0.932, -0.341), vec(sign * (ghX(-0.385, 1.174) - 0.059), 1.174, -0.385),
      vec(sign * (ghX(-0.418, 1.356) - 0.053), 1.356, -0.418),
    ];
    batch.add(m.interior, tubeGeo(pillar, 0.046, 26, 8));
    batch.add(m.blackTrim, tubeGeo(pillar.map(v => v.clone().add(vec(sign * 0.016, 0, 0))), 0.031, 26, 8));
    batch.add(m.blackTrim, rod(vec(sign * 0.704, 1.131, -0.368), vec(sign * 0.684, 0.312, -0.239), 0.014, 6));
    batch.add(m.steel, place(rbox(0.034, 0.064, 0.014, 0.005), sign * 0.684, 0.738, -0.302, -0.14));
  }
  // rear view mirror
  batch.add(m.blackPlastic, place(rbox(0.19, 0.065, 0.03, 0.015), 0, 1.31, 0.14, 0.1), tubeGeo([vec(0, 1.335, 0.15), vec(0, 1.37, 0.17)], 0.008, 4, 6));
  batch.into(root, 'car.interior');

  // inner trim of pillars and roof lining, so no body paint shows from inside
  const windows: P2[][] = [
    [
      [-1.31, 0.94],
      [0.6, 0.94],
      [0.6, 1.0],
      [0.12, 1.31],
      [-1.13, 1.335],
      [-1.31, 1.08],
    ],
  ];
  const liningMat = m.interior.clone();
  liningMat.side = THREE.BackSide;
  addPair(root, ghPanel({ holes: windows, offset: -0.02 }), liningMat, 'pillarTrim');
  const lining = tessellate({
    columns: patchColumns(),
    rows: () => range(0, 1, 0.125),
    point: roofPoint,
    sign: 1,
    offset: -0.022,
    h: 2e-4,
  });
  addPair(root, lining, liningMat, 'headliner');
  return root;
}
