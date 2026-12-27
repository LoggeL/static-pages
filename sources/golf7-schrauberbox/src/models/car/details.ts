/** Badges, plates, mirrors, door handles, wipers and other small exterior parts. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { noseFrame } from './body';
import type { CarMaterials } from './materials';
import {
  U_MIN,
  beltEdgeY,
  ghX,
  rearWindowPoint,
  roofPoint,
  skinNormal,
  skinPoint,
  uAtX,
  windscreenPoint,
} from './shape';
import { add, Batch, canvasTexture, merge, tubeGeo, vec } from './util';

/** Stylised VW roundel in the XY plane, facing +Z, radius r. */
export function badge(m: CarMaterials, r: number): THREE.Group {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(r * 0.975, r, r * 0.22, 40).rotateX(Math.PI / 2).translate(0, 0, -r * 0.11), m.blackGloss);
  const chrome: THREE.BufferGeometry[] = [new THREE.TorusGeometry(r * 0.945, r * 0.075, 6, 36).translate(0, 0, r * 0.04)];
  const stroke = (ax: number, ay: number, bx: number, by: number): void => {
    const len = Math.hypot(bx - ax, by - ay) * r;
    const box = new THREE.BoxGeometry(len + r * 0.052, r * 0.139, r * 0.11);
    box.rotateZ(Math.atan2(by - ay, bx - ax));
    box.translate(((ax + bx) / 2) * r, ((ay + by) / 2) * r, r * 0.06);
    chrome.push(box);
  };
  stroke(-0.405, 0.86, 0, 0.086);
  stroke(0.405, 0.86, 0, 0.086);
  stroke(-0.87, 0.35, -0.4, -0.83);
  stroke(-0.4, -0.83, 0, -0.07);
  stroke(0, -0.07, 0.4, -0.83);
  stroke(0.4, -0.83, 0.87, 0.35);
  add(g, merge(chrome), m.chrome);
  return g;
}

/** Face +Z along the normal while keeping the object upright. */
function orient(object: THREE.Object3D, position: THREE.Vector3, normal: THREE.Vector3): void {
  object.position.copy(position);
  const z = normal.clone().normalize();
  const x = new THREE.Vector3(0, 1, 0).cross(z).normalize();
  const y = z.clone().cross(x);
  object.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

/** A showroom plate with the model name: deliberately nothing that could pass for a registration. */
function plateTexture(): THREE.CanvasTexture {
  return canvasTexture(1040, 220, (c, w, h) => {
    c.fillStyle = '#1b1e23';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#8c939c';
    c.lineWidth = 8;
    c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = '#dfe3e8';
    c.font = '700 128px "Arial Narrow", "Roboto Condensed", Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('GOLF VII', w / 2, h / 2 + 6);
  });
}

function lettering(text: string, width: number, height: number): THREE.Mesh {
  const texture = canvasTexture(256, 96, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.font = 'italic 800 78px Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 3;
    c.strokeStyle = '#2b2f36';
    c.fillStyle = '#e8ebef';
    c.fillText(text, w / 2, h / 2);
    c.strokeText(text, w / 2, h / 2);
  });
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    metalness: 0.5,
    roughness: 0.25,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.userData.noPick = true;
  return mesh;
}

function superBox(w: number, h: number, d: number, e: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 24, 16);
  const p = g.getAttribute('position');
  const pow = (v: number): number => Math.sign(v) * Math.abs(v) ** e;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, (pow(p.getX(i)) * w) / 2, (pow(p.getY(i)) * h) / 2, (pow(p.getZ(i)) * d) / 2);
  g.computeVertexNormals();
  return g;
}

function mirrorAssembly(m: CarMaterials, s: 1 | -1): THREE.Group {
  const g = new THREE.Group();
  g.name = s > 0 ? 'car.mirror.L' : 'car.mirror.R';
  const centre = vec(s * 0.918, 1.032, 0.585);

  const shell = superBox(0.21, 0.125, 0.11, 0.68);
  const p = shell.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * s;
    const t = x / 0.105; // -1 inner .. 1 outer
    let y = p.getY(i) * (1 - 0.14 * Math.max(0, t)) + 0.006 * t;
    let z = p.getZ(i);
    // flat back for the mirror glass, rounded front swept back toward the tip
    if (z < 0) z *= 0.45;
    else z *= 1 - 0.32 * Math.max(0, t) ** 2;
    z -= 0.016 * Math.max(0, t);
    p.setXYZ(i, p.getX(i), y, z);
  }
  shell.computeVertexNormals();
  add(g, shell.translate(centre.x, centre.y, centre.z), m.paint);
  const lower = superBox(0.17, 0.03, 0.07, 0.6).translate(centre.x - s * 0.012, centre.y - 0.058, centre.z + 0.004);
  add(g, lower, m.blackTrim);
  const mirrorGlass = new THREE.MeshStandardMaterial({ color: 0x5d6875, metalness: 1, roughness: 0.06 });
  const glass = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.092, 0.006, 3, 0.003), mirrorGlass);
  glass.position.set(centre.x + s * 0.002, centre.y + 0.001, centre.z - 0.027);
  g.add(glass);
  const stalk = tubeGeo(
    [vec(s * 0.785, 0.97, 0.6), vec(s * 0.83, 0.985, 0.6), vec(s * 0.86, 1.0, 0.59)],
    0.024,
    10,
    10,
  );
  add(g, stalk, m.blackTrim);
  // side indicator, laid onto the rounded front of the shell
  const onShell = (outward: number, up: number): THREE.Vector3 => {
    const e = 0.68;
    const nx = Math.abs(outward / 0.105) ** (2 / e);
    const ny = Math.abs(up / 0.0625) ** (2 / e);
    const t = outward / 0.105;
    const outer = Math.max(0, t);
    const z = Math.max(0, 1 - nx - ny) ** (e / 2) * 0.055 * (1 - 0.32 * outer * outer) - 0.016 * outer;
    return vec(centre.x + s * outward, centre.y + up * (1 - 0.14 * outer) + 0.006 * t, centre.z + z + 0.0012);
  };
  const ind = tubeGeo(
    Array.from({ length: 9 }, (_, i) => onShell(-0.066 + i * 0.0195, 0.008)),
    0.0045,
    24,
    6,
  );
  add(g, ind, m.tailClear);
  return g;
}

function doorHandle(m: CarMaterials, s: 1 | -1, z: number, y: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'doorHandle' + (z > -0.5 ? 'Front' : 'Rear') + (s > 0 ? '.L' : '.R');
  const p = skinPoint(z, y, new THREE.Vector3());
  const n = skinNormal(z, y);
  p.x *= s;
  n.x *= s;
  const recess = new THREE.Mesh(new THREE.CircleGeometry(1, 28), m.blackTrim);
  recess.scale.set(0.112, 0.025, 1);
  recess.userData.noPick = true;
  orient(recess, p.clone().addScaledVector(n, 0.0012), n);
  const grip = new THREE.Mesh(superBox(0.212, 0.033, 0.028, 0.6), m.paint);
  grip.castShadow = true;
  orient(grip, p.clone().addScaledVector(n, 0.0125).add(vec(0, 0.003, 0)), n);
  const keyline = new THREE.Mesh(new THREE.BoxGeometry(0.186, 0.0045, 0.004), m.chrome);
  orient(keyline, p.clone().addScaledVector(n, 0.025).add(vec(0, 0.002, 0)), n);
  g.add(recess, grip, keyline);
  return g;
}

function screenAt(x: number, t: number, lift: number): THREE.Vector3 {
  const half = windscreenPoint(1, t, new THREE.Vector3()).x;
  const a = Math.min(1, Math.abs(x) / half);
  const p = windscreenPoint(a, t, new THREE.Vector3());
  if (x < 0) p.x = -p.x;
  return p.add(vec(0, lift * 0.87, lift * 0.49));
}

export function buildDetails(m: CarMaterials): THREE.Group {
  const root = new THREE.Group();
  root.name = 'car.details';

  // ---- front badge and plate
  const f = noseFrame(0, 0.706, 0.0095);
  const n = f.n.clone();
  n.x = 0;
  n.normalize();
  const front = badge(m, 0.068);
  orient(front, vec(0, f.p.y, f.p.z), n);
  front.name = 'car.frontBadge';
  root.add(front);

  const plateMaterial = new THREE.MeshStandardMaterial({ map: plateTexture(), roughness: 0.35, metalness: 0.05 });
  const plate = (position: THREE.Vector3, normal: THREE.Vector3): void => {
    const g = new THREE.Group();
    const holder = new THREE.Mesh(new RoundedBoxGeometry(0.53, 0.123, 0.012, 2, 0.004), m.blackTrim);
    holder.position.z = -0.005;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.514, 0.109), plateMaterial);
    face.position.z = 0.0015;
    g.add(holder, face);
    g.name = normal.z > 0 ? 'car.frontPlate' : 'car.rearPlate';
    orient(g, position, normal);
    root.add(g);
  };
  const pf = noseFrame(0, 0.515, 0);
  plate(vec(0, 0.513, pf.p.z + 0.008), vec(0, 0.02, 1));

  // ---- rear badge, plate, lettering
  const tailPoint = (y: number, lift: number): { p: THREE.Vector3; n: THREE.Vector3 } => {
    const normal = skinNormal(U_MIN, y);
    normal.x = 0;
    normal.normalize();
    const p = skinPoint(U_MIN, y, new THREE.Vector3()).addScaledVector(normal, lift);
    p.x = 0;
    return { p, n: normal };
  };
  const rb = tailPoint(0.935, 0.008);
  const rear = badge(m, 0.062);
  orient(rear, rb.p, rb.n);
  rear.name = 'hatchBadge';
  root.add(rear);
  const rp = tailPoint(0.505, 0.008);
  plate(rp.p, rp.n);
  for (const [text, x, y, w] of [
    ['TDI', -0.41, 0.744, 0.105],
    ['GOLF', 0.41, 0.744, 0.135],
  ] as const) {
    const label = lettering(text, w, w * 0.375);
    const u = U_MIN + Math.abs(x);
    const normal = skinNormal(u, y);
    const p = skinPoint(u, y, new THREE.Vector3()).addScaledVector(normal, 0.004);
    if (x < 0) {
      p.x = -p.x;
      normal.x = -normal.x;
    }
    orient(label, p, normal);
    label.name = 'hatchLettering';
    root.add(label);
  }

  // ---- mirrors and handles
  root.add(mirrorAssembly(m, 1), mirrorAssembly(m, -1));
  for (const s of [1, -1] as const) {
    root.add(doorHandle(m, s, -0.175, 0.866), doorHandle(m, s, -1.123, 0.893));
  }

  // ---- wipers
  const batch = new Batch();
  const frontSensors = new Batch();
  const rearSensors = new Batch();
  // The parking transducers sit nearly flush in their body-coloured surrounds.
  for (const s of [1, -1]) {
    for (const [u, y] of [
      [-2.07, 0.54], [-2.422, 0.555],
      [uAtX(0.366, 0.54), 0.54], [uAtX(0.752, 0.57), 0.57],
    ] as const) {
      const n = skinNormal(u, y);
      const q = skinPoint(u, y, new THREE.Vector3()).addScaledVector(n, 0.0015);
      n.x *= s;
      const rotation = new THREE.Quaternion().setFromUnitVectors(vec(0, 0, 1), n);
      const sensors = u < 0 ? rearSensors : frontSensors;
      sensors.add(m.blackTrim, new THREE.RingGeometry(0.0085, 0.0105, 18)
        .applyQuaternion(rotation).translate(s * q.x, q.y, q.z));
      sensors.add(m.paint, new THREE.CircleGeometry(0.0085, 18)
        .applyQuaternion(rotation).translate(s * q.x, q.y, q.z));
    }
  }
  frontSensors.into(root, 'frontSensors');
  rearSensors.into(root, 'rearSensors');
  const wiper = (fromX: number, toX: number, tFrom: number, tTo: number): void => {
    const blade = [0, 0.25, 0.5, 0.75, 1].map((k) => screenAt(fromX + (toX - fromX) * k, tFrom + (tTo - tFrom) * k, 0.016));
    batch.add(m.blackTrim, tubeGeo(blade, 0.0075, 24, 6));
    const pivot = screenAt(fromX + 0.06, 0.004, 0.012);
    const arm = [pivot, screenAt(fromX - 0.02, tFrom * 0.8, 0.028), blade[2].clone().add(vec(0, 0.012, 0.007))];
    batch.add(m.blackTrim, tubeGeo(arm, 0.0065, 16, 6));
    batch.add(m.blackTrim, new THREE.CylinderGeometry(0.016, 0.02, 0.03, 14).translate(pivot.x, pivot.y - 0.006, pivot.z));
    batch.into(root, fromX > 0 ? 'wiper.L' : 'wiper.R');
  };
  wiper(0.56, -0.02, 0.07, 0.1);
  wiper(-0.04, -0.58, 0.065, 0.12);
  // rear wiper
  const rw = (a: number, t: number, lift: number): THREE.Vector3 =>
    rearWindowPoint(a, t, new THREE.Vector3()).add(vec(0, lift * 0.65, -lift * 0.76));
  const rearBase = rw(0, 0.86, 0.012);
  batch.add(m.blackTrim, tubeGeo([rearBase, rw(0.12, 0.8, 0.022), rw(0.42, 0.74, 0.014)], 0.007, 14, 6));
  batch.add(m.blackTrim, new THREE.SphereGeometry(0.024, 14, 10).translate(rearBase.x, rearBase.y, rearBase.z));

  batch.into(root, 'hatchWiper');

  // ---- exhaust tip below the rear bumper, left side
  // Slip over the rear silencer outlet modelled in bottom/scenery.
  const exit = vec(0.471, 0.268, -2.019);
  const pipe = (r: number): THREE.BufferGeometry =>
    new THREE.CylinderGeometry(r, r, 0.071, 20, 1, true).rotateX(Math.PI / 2)
      .translate(exit.x, exit.y, exit.z + 0.0355);
  batch.add(m.darkSteel, pipe(0.032));
  batch.add(m.gap, pipe(0.027), new THREE.CircleGeometry(0.027, 20).rotateY(Math.PI)
    .translate(exit.x, exit.y, exit.z + 0.04));
  batch.add(m.steel, new THREE.TorusGeometry(0.0295, 0.0026, 8, 24).translate(exit.x, exit.y, exit.z));

  batch.into(root, 'exhaustTip');

  // The aerial ends ahead of the spoiler's swept arc when the tailgate opens.
  const aerial = new THREE.Group();
  aerial.name = 'car.aerial';
  aerial.position.copy(roofPoint(0, 0.896, new THREE.Vector3()));
  root.add(aerial);
  batch.add(m.blackTrim, new THREE.SphereGeometry(1, 20, 12).scale(0.024, 0.02, 0.055).translate(0, 0.004, 0));
  batch.add(m.blackTrim, tubeGeo([vec(0, 0.015, -0.005), vec(0, 0.092, -0.14)], 0.0048, 8, 8));
  batch.into(aerial, 'aerial');

  // ---- quarter window trim point behind the mirror
  for (const s of [1, -1]) {
    const y = beltEdgeY(0.69) + 0.035;
    add(root, new THREE.SphereGeometry(0.012, 10, 8).scale(0.4, 1, 1.4).translate(s * ghX(0.69, y), y, 0.69), m.blackGloss, 'mirrorCorner' + (s > 0 ? '.L' : '.R'));
  }
  return root;
}
