/**
 * Static equipment around the bay. Kept clear on purpose:
 *   x < -0.9, 0.4 < z < 2.4            nothing tall (the camera works there)
 *   x -2.35..-1.45, z -0.45..0.45      reserved for the underside module's service table
 *   under the car                      empty
 */
import * as THREE from 'three';
import { latheZ, mesh } from '../../core/geometry';
import type { Materials } from '../../core/materials';
import { posters } from './posters';
import { ROOM, SIDES, wallFrame, type Side } from './room';
import { createToolModel, spanner } from './tools';
import { bake, box, canvasTexture, cyl, FONT, noShadow, paint, pipe, random, rbox, sign, type Vec3 } from './util';

interface Palette {
  red: THREE.Material;
  blue: THREE.Material;
  grey: THREE.Material;
  dark: THREE.Material;
  yellow: THREE.Material;
  wood: THREE.Material;
  card: THREE.Material;
  white: THREE.Material;
  pink: THREE.Material;
  black: THREE.Material;
}

function palette(materials: Materials): Palette {
  const rnd = random(11);
  const woodMap = canvasTexture(512, 128, (c, w, h) => {
    c.fillStyle = '#b48552';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) {
      c.strokeStyle = rnd() > 0.5 ? 'rgba(95,60,30,0.35)' : 'rgba(225,185,130,0.3)';
      c.lineWidth = 0.5 + rnd() * 1.8;
      const y = rnd() * h;
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(w * 0.3, y + rnd() * 6 - 3, w * 0.6, y + rnd() * 6 - 3, w, y + rnd() * 4 - 2);
      c.stroke();
    }
    c.fillStyle = 'rgba(40,28,18,0.35)';
    for (let i = 1; i < 4; i++) c.fillRect(0, (h / 4) * i, w, 1.5);
  });
  return {
    red: paint(0xa8231d, 0.32, 0.4),
    blue: paint(0x285a94, 0.38, 0.4),
    grey: paint(0x868d96, 0.42, 0.55),
    dark: paint(0x30353d, 0.5, 0.5),
    yellow: paint(0xdfa615, 0.45, 0.2),
    wood: new THREE.MeshStandardMaterial({ map: woodMap, roughness: 0.55, metalness: 0 }),
    card: paint(0xa77c50, 0.85, 0),
    white: paint(0xd9dcdf, 0.5, 0),
    pink: paint(0xc9357c, 0.3, 0),
    black: materials.blackPlastic,
  };
}

function put(object: THREE.Object3D, at: Vec3, rotationY = 0): THREE.Object3D {
  object.position.set(...at);
  object.rotation.y = rotationY;
  return object;
}

function caster(materials: Materials, at: Vec3): THREE.Group {
  const g = new THREE.Group();
  g.add(cyl(0.04, 0.032, [0, 0.04, 0], materials.rubber, 'x', 18));
  g.add(cyl(0.017, 0.038, [0, 0.04, 0], materials.zinc, 'x', 12));
  g.add(box([0.05, 0.05, 0.012], [0, 0.065, 0.026], materials.zinc));
  g.add(box([0.06, 0.012, 0.06], [0, 0.092, 0], materials.zinc));
  g.position.set(...at);
  return g;
}

/** A labelled cardboard box with its printed side facing +Z. */
function parcel(p: Palette, size: Vec3, title: string, subtitle: string): THREE.Group {
  const g = new THREE.Group();
  g.add(rbox(size, [0, size[1] / 2, 0], p.card, 0.006, 1));
  const label = sign(
    size[0] * 0.82,
    size[1] * 0.66,
    (c, w, h) => {
      c.fillStyle = '#f2f3f4';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#1d4f9e';
      c.fillRect(0, 0, w, h * 0.2);
      c.fillStyle = '#16181d';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `800 ${Math.min(h * 0.24, (w / title.length) * 1.55)}px ${FONT}`;
      c.fillText(title, w / 2, h * 0.46);
      c.font = `500 ${Math.min(h * 0.17, (w / subtitle.length) * 1.7)}px ${FONT}`;
      c.fillText(subtitle, w / 2, h * 0.74);
      for (let i = 0; i < 34; i++) c.fillRect(w * 0.2 + i * w * 0.018, h * 0.86, w * (i % 3 ? 0.006 : 0.012), h * 0.1);
    },
    1100,
  );
  label.position.set(0, size[1] / 2, size[2] / 2 + 0.001);
  g.add(label);
  return g;
}

function canister(p: Palette, materials: Materials, body: THREE.Material, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.add(rbox([0.17 * scale, 0.25 * scale, 0.1 * scale], [0, 0.125 * scale, 0], body, 0.025 * scale));
  g.add(cyl(0.022 * scale, 0.035 * scale, [-0.045 * scale, 0.265 * scale, 0], materials.blackPlastic, 'y', 12));
  g.add(rbox([0.08 * scale, 0.025 * scale, 0.032 * scale], [0.03 * scale, 0.262 * scale, 0], body, 0.01 * scale, 1));
  g.add(box([0.14 * scale, 0.1 * scale, 0.002], [0, 0.11 * scale, 0.051 * scale], p.white));
  return g;
}

// ---------------------------------------------------------------------------

function toolTrolley(p: Palette, materials: Materials): THREE.Group {
  const g = new THREE.Group();
  const w = 0.76;
  const d = 0.46;
  g.add(rbox([w, 0.76, d], [0, 0.49, 0], p.red, 0.02));
  const heights = [0.07, 0.07, 0.09, 0.09, 0.13, 0.19];
  let y = 0.86;
  for (const h of heights) {
    y -= h + 0.008;
    g.add(rbox([w - 0.07, h, 0.012], [0, y + h / 2, d / 2], p.red, 0.004, 1));
    g.add(box([w - 0.09, 0.016, 0.018], [0, y + h - 0.012, d / 2 + 0.012], materials.machinedAluminium));
  }
  g.add(cyl(0.007, 0.01, [w / 2 - 0.06, 0.835, d / 2 + 0.008], materials.chrome, 'z', 12));
  g.add(rbox([w + 0.03, 0.045, d + 0.03], [0, 0.893, 0], materials.blackPlastic, 0.012));
  g.add(box([w - 0.05, 0.006, d - 0.05], [0, 0.918, 0], materials.rubber));
  for (const side of [-1, 1]) g.add(box([0.012, 0.03, d + 0.01], [side * (w / 2 + 0.008), 0.925, 0], p.red));
  // push handle
  g.add(
    pipe(
      [
        [w / 2, 0.82, -0.16],
        [w / 2 + 0.07, 0.84, -0.15],
        [w / 2 + 0.07, 0.84, 0.15],
        [w / 2, 0.82, 0.16],
      ],
      0.013,
      materials.chrome,
      30,
    ),
  );
  for (const x of [-0.31, 0.31]) for (const z of [-0.16, 0.16]) g.add(caster(materials, [x, 0, z]));

  // tools lying on the mat
  const lay = (id: string, x: number, z: number, angle: number, lift = 0.025): void => {
    const model = createToolModel(id, materials);
    if (!model) return;
    const flat = new THREE.Group();
    model.object.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    flat.add(model.object);
    flat.position.set(x, 0.921 + lift, z);
    flat.rotation.y = angle;
    g.add(flat);
  };
  lay('ratchet', -0.2, -0.1, 0.15);
  lay('torqueWrench', -0.27, 0.09, Math.PI);
  for (let i = 0; i < 4; i++) {
    const s = spanner(10 + i * 3, materials);
    s.rotation.x = -Math.PI / 2;
    s.position.set(0.08 + i * 0.055, 0.927, 0.12);
    g.add(s);
  }
  const rail = rbox([0.28, 0.022, 0.05], [0.18, 0.932, -0.11], materials.darkSteel, 0.006, 1);
  g.add(rail);
  for (let i = 0; i < 7; i++) {
    g.add(cyl(0.011 + i * 0.0007, 0.04, [0.07 + i * 0.037, 0.96, -0.11], materials.chrome, 'y', 14));
  }
  return g;
}

function partsTrolley(p: Palette, materials: Materials): THREE.Group {
  const g = new THREE.Group();
  const w = 0.9;
  const d = 0.5;
  for (const y of [0.24, 0.56, 0.88]) {
    g.add(box([w, 0.02, d], [0, y, 0], p.dark));
    for (const z of [-d / 2, d / 2]) g.add(box([w, 0.055, 0.016], [0, y + 0.025, z], p.blue));
    for (const x of [-w / 2, w / 2]) g.add(box([0.016, 0.055, d], [x, y + 0.025, 0], p.blue));
  }
  for (const x of [-w / 2, w / 2]) {
    for (const z of [-d / 2, d / 2]) {
      g.add(box([0.032, 0.85, 0.032], [x, 0.52, z], p.blue));
      g.add(caster(materials, [x, 0, z]));
    }
  }
  const add = (o: THREE.Object3D, x: number, y: number, z: number, r = 0): void => {
    g.add(put(o, [x, y, z], r));
  };
  add(parcel(p, [0.36, 0.17, 0.28], 'ZAHNRIEMENSATZ', 'Riemen · Rollen · Schrauben'), -0.22, 0.89, 0.04, 0.06);
  add(parcel(p, [0.24, 0.2, 0.22], 'WASSERPUMPE', 'mit Dichtung'), 0.2, 0.89, 0.02, -0.1);
  add(parcel(p, [0.3, 0.1, 0.26], 'ÖLPUMPENRIEMEN', 'ölbadtauglich'), -0.18, 0.57, 0.05, -0.04);
  add(parcel(p, [0.26, 0.09, 0.26], 'DICHTFLANSCH', 'Kurbelwelle · vorn'), 0.22, 0.57, 0.04, 0.08);
  // tray with old fasteners
  g.add(rbox([0.34, 0.035, 0.24], [-0.2, 0.268, 0], materials.zinc, 0.012, 1));
  const rnd = random(5);
  for (let i = 0; i < 16; i++) {
    const bolt = cyl(0.006, 0.05, [-0.33 + rnd() * 0.26, 0.292, -0.08 + rnd() * 0.16], materials.darkSteel, 'x', 8);
    bolt.rotation.y = rnd() * Math.PI;
    g.add(bolt);
  }
  add(canister(p, materials, p.pink), 0.18, 0.25, 0.03, -0.2);
  add(canister(p, materials, p.dark), 0.35, 0.25, -0.05, 0.15);
  return g;
}

function workbench(p: Palette, materials: Materials): THREE.Group {
  // local: x along the wall, z out of the wall into the room
  const g = new THREE.Group();
  const w = 2.7;
  const d = 0.72;
  g.add(rbox([w, 0.055, d], [0, 0.9, d / 2 + 0.01], p.wood, 0.006, 1));
  g.add(box([w, 0.14, 0.02], [0, 0.99, 0.02], p.grey));
  for (const x of [-w / 2 + 0.06, -0.15, w / 2 - 0.06]) {
    for (const z of [0.08, d - 0.05]) g.add(box([0.06, 0.875, 0.06], [x, 0.437, z], p.dark));
  }
  g.add(box([w - 0.1, 0.025, d - 0.12], [0, 0.22, d / 2], p.dark));
  // drawer stack on the right
  g.add(box([0.68, 0.6, d - 0.1], [0.93, 0.56, d / 2], p.grey));
  for (let i = 0; i < 4; i++) {
    g.add(rbox([0.62, 0.13, 0.014], [0.93, 0.35 + i * 0.145, d - 0.035], p.blue, 0.004, 1));
    g.add(box([0.22, 0.016, 0.02], [0.93, 0.39 + i * 0.145, d - 0.02], materials.machinedAluminium));
  }
  for (let i = 0; i < 3; i++) {
    g.add(rbox([0.36, 0.2, 0.42], [-1.05 + i * 0.42, 0.335, 0.34], i === 1 ? p.red : p.blue, 0.02, 1));
  }
  // vice
  const vice = new THREE.Group();
  vice.position.set(-1.05, 0.928, d - 0.12);
  vice.add(cyl(0.075, 0.03, [0, 0.015, 0], p.blue, 'y', 18));
  vice.add(rbox([0.09, 0.08, 0.2], [0, 0.07, 0], p.blue, 0.015));
  vice.add(rbox([0.13, 0.07, 0.045], [0, 0.135, -0.06], p.blue, 0.008));
  vice.add(rbox([0.13, 0.07, 0.045], [0, 0.135, 0.07], p.blue, 0.008));
  vice.add(box([0.12, 0.022, 0.008], [0, 0.158, -0.034], materials.steel));
  vice.add(box([0.12, 0.022, 0.008], [0, 0.158, 0.044], materials.steel));
  vice.add(cyl(0.016, 0.12, [0, 0.08, 0.15], materials.steel, 'z', 12));
  vice.add(cyl(0.006, 0.17, [0, 0.08, 0.2], materials.chrome, 'x', 8));
  g.add(vice);
  // things on the bench
  const cans: [number, THREE.Material][] = [
    [-0.55, p.red],
    [-0.46, p.yellow],
    [-0.38, p.blue],
  ];
  for (const [x, m] of cans) {
    g.add(cyl(0.033, 0.19, [x, 1.023, 0.17], m, 'y', 16));
    g.add(cyl(0.014, 0.035, [x, 1.135, 0.17], materials.blackPlastic, 'y', 10));
  }
  g.add(put(parcel(p, [0.3, 0.14, 0.22], 'DICHTMITTEL', 'für Ölwanne'), [0.15, 0.928, 0.24], -0.15));
  g.add(rbox([0.34, 0.025, 0.24], [0.62, 0.941, 0.42], materials.blackPlastic, 0.01, 1));
  g.add(rbox([0.2, 0.012, 0.16], [0.64, 0.96, 0.42], p.red, 0.005, 1));
  // gooseneck lamp
  g.add(cyl(0.07, 0.02, [1.18, 0.938, 0.2], p.dark, 'y', 18));
  g.add(
    pipe(
      [
        [1.18, 0.94, 0.2],
        [1.19, 1.25, 0.18],
        [1.08, 1.38, 0.28],
        [0.98, 1.34, 0.38],
      ],
      0.01,
      materials.chrome,
      24,
    ),
  );
  const shade = mesh(new THREE.CylinderGeometry(0.035, 0.085, 0.1, 20, 1, true), p.dark);
  shade.position.set(0.96, 1.31, 0.4);
  shade.rotation.z = -0.35;
  g.add(shade);

  // pegboard with hanging tools
  const holes = sign(
    2.5,
    1.05,
    (c, cw, ch) => {
      c.fillStyle = '#c9ccd1';
      c.fillRect(0, 0, cw, ch);
      c.fillStyle = '#5b626c';
      for (let x = 14; x < cw; x += 28) for (let y = 14; y < ch; y += 28) c.fillRect(x - 3, y - 3, 6, 6);
      // shadow outlines show where each tool belongs
      c.fillStyle = 'rgba(55,60,70,0.28)';
      const px = (m: number): number => (m / 2.5) * cw;
      for (let i = 0; i < 6; i++) c.fillRect(px(1.62 + i * 0.12), ch * 0.56, px(0.035), ch * (0.34 - i * 0.025));
      c.beginPath();
      c.arc(px(0.28), ch * 0.7, px(0.14), 0, Math.PI * 2);
      c.arc(px(0.28), ch * 0.7, px(0.09), 0, Math.PI * 2, true);
      c.fill();
    },
    420,
    0.6,
  );
  holes.position.set(0, 1.72, 0.025);
  g.add(holes);
  g.add(box([2.56, 0.035, 0.05], [0, 2.265, 0.025], p.dark));
  for (let i = 0; i < 8; i++) {
    const s = spanner(8 + i * 2, materials);
    s.rotation.z = Math.PI;
    s.position.set(-1.1 + i * 0.1, 2.13, 0.05);
    g.add(s);
  }
  const hang = (id: string, x: number, y: number): void => {
    const model = createToolModel(id, materials);
    if (!model) return;
    // head up, handle down, flat against the board
    const holder = new THREE.Group();
    model.object.rotation.y = Math.PI / 2;
    holder.add(model.object);
    holder.rotation.z = Math.PI;
    holder.position.set(x, y, 0.07);
    g.add(holder);
  };
  hang('ratchet', -0.2, 2.15);
  hang('counterHold', 0.05, 2.16);
  hang('crankSocket', 0.25, 2.16);
  hang('clampPliers', 0.5, 2.1);
  // hammers
  for (let i = 0; i < 2; i++) {
    const x = 0.75 + i * 0.17;
    g.add(rbox([0.1, 0.035, 0.035], [x, 2.08, 0.055], i ? p.black : materials.darkSteel, 0.008, 1));
    g.add(cyl(0.013, 0.3, [x, 1.93, 0.055], p.wood, 'y', 10));
  }
  // coiled hose
  const coil = mesh(new THREE.TorusGeometry(0.115, 0.018, 8, 36), p.yellow);
  coil.position.set(-0.97, 1.46, 0.055);
  g.add(coil);
  return g;
}

function shelving(p: Palette, materials: Materials, seed: number, width = 1.8): THREE.Group {
  const g = new THREE.Group();
  const rnd = random(seed);
  const d = 0.5;
  for (const x of [-width / 2, 0, width / 2]) {
    for (const z of [0.03, d]) g.add(box([0.04, 2.2, 0.04], [x, 1.1, z], p.blue));
  }
  for (const y of [0.15, 0.68, 1.21, 1.74]) {
    g.add(box([width, 0.025, d], [0, y, d / 2 + 0.02], p.grey));
    g.add(box([width, 0.05, 0.015], [0, y, d + 0.025], p.yellow));
    let x = -width / 2 + 0.05;
    while (x < width / 2 - 0.2) {
      const pick = rnd();
      const w = 0.17 + rnd() * 0.2;
      const base = y + 0.0125;
      if (pick < 0.42) {
        const h = 0.14 + rnd() * 0.2;
        g.add(rbox([w, h, 0.36], [x + w / 2, base + h / 2, 0.27], p.card, 0.006, 1));
        g.add(box([w * 0.6, h * 0.34, 0.004], [x + w / 2, base + h * 0.55, 0.452], p.white));
        x += w + 0.04;
      } else if (pick < 0.74) {
        const body = [p.dark, p.pink, p.blue, p.red, p.white][Math.floor(rnd() * 5)];
        g.add(put(canister(p, materials, body), [x + 0.085, base, 0.34], rnd() * 0.3 - 0.15));
        x += 0.21;
      } else if (pick < 0.88) {
        const bin = rnd() > 0.5 ? p.red : p.blue;
        g.add(rbox([w, 0.17, 0.4], [x + w / 2, base + 0.085, 0.28], bin, 0.015, 1));
        g.add(box([w * 0.7, 0.04, 0.008], [x + w / 2, base + 0.14, 0.485], p.black));
        x += w + 0.04;
      } else {
        x += 0.12;
      }
    }
  }
  return g;
}

function tyre(materials: Materials, rim: boolean): THREE.Group {
  const g = new THREE.Group();
  const profile: [number, number][] = [
    [0.205, -0.085],
    [0.25, -0.1],
    [0.295, -0.099],
    [0.314, -0.08],
    [0.316, -0.04],
    [0.306, -0.034],
    [0.316, -0.028],
    [0.316, 0.028],
    [0.306, 0.034],
    [0.316, 0.04],
    [0.314, 0.08],
    [0.295, 0.099],
    [0.25, 0.1],
    [0.205, 0.085],
  ];
  g.add(latheZ(profile, materials.rubber, 36));
  if (rim) {
    g.add(latheZ([[0.208, -0.09], [0.215, 0.088], [0.19, 0.09], [0.185, -0.06]], materials.castAluminium, 32));
    g.add(cyl(0.06, 0.035, [0, 0, 0.055], materials.castAluminium, 'z', 20));
    for (let i = 0; i < 5; i++) {
      const spoke = box([0.036, 0.16, 0.022], [0, 0, 0], materials.castAluminium);
      const a = (i / 5) * Math.PI * 2;
      spoke.position.set(Math.sin(a) * 0.12, Math.cos(a) * 0.12, 0.058);
      spoke.rotation.z = -a;
      g.add(spoke);
    }
  }
  return g;
}

function tyreRack(p: Palette, materials: Materials): THREE.Group {
  const g = new THREE.Group();
  for (const x of [-0.65, 0.65]) {
    for (const z of [0.08, 0.5]) g.add(box([0.045, 1.9, 0.045], [x, 0.95, z], p.dark));
  }
  for (const y of [0.18, 1.12]) {
    for (const z of [0.16, 0.42]) g.add(cyl(0.022, 1.35, [0, y, z], p.grey, 'x', 10));
    for (let i = 0; i < (y < 1 ? 5 : 4); i++) {
      const t = tyre(materials, i % 2 === 0);
      t.rotation.y = Math.PI / 2;
      t.position.set(-0.46 + i * 0.23, y + 0.295, 0.29);
      g.add(t);
    }
  }
  return g;
}

function compressor(p: Palette, materials: Materials): THREE.Group {
  const g = new THREE.Group();
  g.add(cyl(0.2, 0.8, [0, 0.36, 0], p.red, 'x', 28));
  for (const x of [-0.4, 0.4]) {
    const cap = mesh(new THREE.SphereGeometry(0.2, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), p.red);
    cap.rotation.z = x < 0 ? Math.PI / 2 : -Math.PI / 2;
    cap.scale.y = 0.45;
    cap.position.set(x, 0.36, 0);
    g.add(cap);
    g.add(box([0.05, 0.18, 0.3], [x * 0.75, 0.09, 0], p.dark));
  }
  g.add(rbox([0.55, 0.04, 0.24], [0, 0.58, 0], p.dark, 0.01));
  g.add(rbox([0.18, 0.2, 0.18], [-0.12, 0.7, 0], materials.castAluminium, 0.03));
  for (let i = 0; i < 5; i++) g.add(box([0.2, 0.01, 0.2], [-0.12, 0.66 + i * 0.03, 0], materials.castAluminium));
  g.add(cyl(0.09, 0.2, [0.16, 0.7, 0], p.dark, 'x', 20));
  g.add(cyl(0.045, 0.025, [0.3, 0.62, 0.13], materials.chrome, 'z', 18));
  g.add(cyl(0.038, 0.028, [0.3, 0.62, 0.132], p.white, 'z', 18));
  g.add(
    pipe(
      [
        [0.35, 0.56, 0.1],
        [0.55, 0.4, 0.2],
        [0.62, 0.06, 0.22],
        [0.3, 0.02, 0.45],
        [-0.1, 0.02, 0.38],
        [0.05, 0.02, 0.52],
      ],
      0.012,
      p.yellow,
      48,
    ),
  );
  return g;
}

function drum(p: Palette, materials: Materials, body: THREE.Material, label: string): THREE.Group {
  const g = new THREE.Group();
  g.add(cyl(0.21, 0.6, [0, 0.4, 0], body, 'y', 32));
  for (const y of [0.11, 0.29, 0.51, 0.69]) g.add(cyl(0.217, 0.022, [0, y, 0], body, 'y', 32));
  g.add(cyl(0.2, 0.012, [0, 0.705, 0], materials.darkSteel, 'y', 32));
  // dolly
  g.add(box([0.46, 0.03, 0.46], [0, 0.085, 0], p.dark));
  for (const x of [-0.18, 0.18]) for (const z of [-0.18, 0.18]) g.add(caster(materials, [x, -0.02, z]));
  // hand pump and delivery spout
  g.add(cyl(0.028, 0.3, [0.07, 0.86, 0], materials.zinc, 'y', 14));
  g.add(rbox([0.09, 0.07, 0.07], [0.07, 1.04, 0], p.red, 0.015));
  g.add(cyl(0.009, 0.24, [-0.04, 1.08, 0], materials.chrome, 'x', 8));
  g.add(cyl(0.02, 0.07, [-0.17, 1.08, 0], materials.rubber, 'x', 10));
  g.add(
    pipe(
      [
        [0.09, 1.04, 0.04],
        [0.2, 1.1, 0.12],
        [0.28, 0.9, 0.2],
        [0.24, 0.62, 0.18],
      ],
      0.012,
      materials.hose,
      28,
    ),
  );
  g.add(cyl(0.008, 0.12, [0.245, 0.56, 0.18], materials.chrome, 'y', 8));
  const sticker = sign(0.24, 0.16, (c, w, h) => {
    c.fillStyle = '#f0f1ee';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#16181d';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const [a, b] = label.split('|');
    c.font = `800 ${h * 0.26}px ${FONT}`;
    c.fillText(a, w / 2, h * 0.35);
    c.font = `600 ${h * 0.2}px ${FONT}`;
    c.fillText(b, w / 2, h * 0.72);
  });
  sticker.position.set(0, 0.4, 0.2195);
  g.add(sticker);
  return g;
}

/** Wheeled waste oil collector with its funnel run down (parked). */
function oilCollector(p: Palette, materials: Materials): THREE.Group {
  const g = new THREE.Group();
  g.add(cyl(0.2, 0.52, [0, 0.38, 0], p.grey, 'y', 28));
  const dome = mesh(new THREE.SphereGeometry(0.2, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), p.grey);
  dome.scale.y = 0.35;
  dome.position.y = 0.64;
  g.add(dome);
  g.add(box([0.46, 0.03, 0.36], [0, 0.11, 0], p.dark));
  for (const x of [-0.19, 0.19]) for (const z of [-0.14, 0.14]) g.add(caster(materials, [x, 0, z]));
  g.add(cyl(0.022, 0.6, [0, 0.98, 0], materials.chrome, 'y', 14));
  g.add(cyl(0.03, 0.08, [0, 0.72, 0], materials.darkSteel, 'y', 14));
  g.add(
    latheZ(
      [
        [0.024, 0],
        [0.23, 0.09],
        [0.235, 0.12],
        [0.22, 0.12],
        [0.024, 0.04],
      ],
      p.red,
      28,
    ).rotateX(-Math.PI / 2).translateZ(1.25),
  );
  g.add(box([0.12, 0.2, 0.004], [0, 0.38, 0.202], p.yellow));
  g.add(
    pipe(
      [
        [-0.2, 0.55, 0],
        [-0.28, 0.6, 0],
        [-0.28, 0.85, 0],
        [-0.2, 0.9, 0],
      ],
      0.011,
      p.dark,
      20,
    ),
  );
  return g;
}

function extinguisher(p: Palette, materials: Materials): THREE.Group {
  const g = new THREE.Group();
  g.add(cyl(0.08, 0.46, [0, 0.23, 0.09], p.red, 'y', 20));
  const dome = mesh(new THREE.SphereGeometry(0.08, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), p.red);
  dome.scale.y = 0.6;
  dome.position.set(0, 0.46, 0.09);
  g.add(dome);
  g.add(cyl(0.025, 0.06, [0, 0.53, 0.09], materials.brass, 'y', 12));
  g.add(box([0.11, 0.018, 0.028], [0.03, 0.57, 0.09], p.black));
  g.add(
    pipe(
      [
        [-0.01, 0.54, 0.1],
        [-0.1, 0.5, 0.14],
        [-0.1, 0.28, 0.17],
      ],
      0.012,
      materials.hose,
      18,
    ),
  );
  g.add(box([0.1, 0.07, 0.004], [0, 0.26, 0.171], p.white));
  return g;
}

function jackStand(p: Palette, materials: Materials): THREE.Group {
  const g = new THREE.Group();
  g.add(box([0.22, 0.015, 0.22], [0, 0.008, 0], p.dark));
  const cone = mesh(new THREE.CylinderGeometry(0.035, 0.13, 0.24, 4), p.red);
  cone.rotation.y = Math.PI / 4;
  cone.position.y = 0.135;
  g.add(cone);
  g.add(cyl(0.022, 0.14, [0, 0.31, 0], materials.zinc, 'y', 10));
  g.add(box([0.09, 0.022, 0.05], [0, 0.385, 0], p.dark));
  g.add(box([0.012, 0.025, 0.05], [-0.04, 0.405, 0], p.dark));
  g.add(box([0.012, 0.025, 0.05], [0.04, 0.405, 0], p.dark));
  return g;
}

function stool(p: Palette, materials: Materials): THREE.Group {
  const g = new THREE.Group();
  g.add(cyl(0.17, 0.07, [0, 0.43, 0], materials.rubber, 'y', 28));
  g.add(cyl(0.17, 0.015, [0, 0.388, 0], p.red, 'y', 28));
  g.add(cyl(0.025, 0.28, [0, 0.24, 0], materials.chrome, 'y', 12));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const leg = box([0.2, 0.025, 0.04], [Math.cos(a) * 0.1, 0.1, Math.sin(a) * 0.1], p.dark);
    leg.rotation.y = -a;
    g.add(leg);
    g.add(cyl(0.032, 0.028, [Math.cos(a) * 0.2, 0.034, Math.sin(a) * 0.2], materials.rubber, 'x', 12));
  }
  return g;
}

function lockers(p: Palette): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.42;
    g.add(rbox([0.4, 1.8, 0.45], [x, 1.0, 0.23], i === 2 ? p.blue : p.grey, 0.008, 1));
    for (let k = 0; k < 4; k++) g.add(box([0.2, 0.012, 0.004], [x, 1.7 - k * 0.04, 0.457], p.dark));
    g.add(box([0.016, 0.09, 0.02], [x + 0.14, 1.02, 0.465], p.black));
    g.add(box([0.34, 0.1, 0.4], [x, 0.05, 0.22], p.dark));
  }
  return g;
}

function clockFace(): THREE.Group {
  const g = new THREE.Group();
  const face = sign(0.36, 0.36, (c, w) => {
    c.fillStyle = '#f6f6f3';
    c.beginPath();
    c.arc(w / 2, w / 2, w / 2, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#1b1d22';
    c.translate(w / 2, w / 2);
    for (let i = 0; i < 12; i++) {
      c.lineWidth = i % 3 ? 3 : 8;
      c.beginPath();
      c.moveTo(0, -w * 0.43);
      c.lineTo(0, -w * (i % 3 ? 0.38 : 0.35));
      c.stroke();
      c.rotate(Math.PI / 6);
    }
    const hand = (angle: number, length: number, width: number): void => {
      c.save();
      c.rotate(angle);
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(0, w * 0.04);
      c.lineTo(0, -w * length);
      c.stroke();
      c.restore();
    };
    // ten past ten
    hand((10 + 10 / 60) * (Math.PI / 6), 0.24, 12);
    hand(10 * (Math.PI / 30), 0.37, 7);
  });
  (face.material as THREE.MeshStandardMaterial).transparent = true;
  face.position.z = 0.03;
  g.add(face);
  const rim = mesh(new THREE.TorusGeometry(0.182, 0.014, 8, 40), paint(0x202329, 0.35, 0.6));
  rim.position.z = 0.028;
  g.add(rim);
  return g;
}

export interface Furniture {
  /** Things standing in the room. */
  centre: THREE.Group;
  /** Things standing along or hanging on one wall; they are cut away with it. */
  sides: Record<Side, THREE.Group>;
}

export function buildFurniture(materials: Materials): Furniture {
  const p = palette(materials);
  const room = new THREE.Group();
  const near: Record<Side, THREE.Group> = {
    left: new THREE.Group(),
    right: new THREE.Group(),
    back: new THREE.Group(),
    front: new THREE.Group(),
  };
  const print = posters();

  // ---- on the floor ---------------------------------------------------------
  room.add(put(toolTrolley(p, materials), [2.2, 0, 1.75], -Math.PI / 2 - 0.12));
  room.add(put(partsTrolley(p, materials), [2.25, 0, -1.05], -Math.PI / 2 + 0.1));
  room.add(put(stool(p, materials), [-2.9, 0, -1.55]));
  for (const [x, z] of [
    [2.75, 3.05],
    [3.05, 3.3],
  ]) {
    room.add(put(jackStand(p, materials), [x, 0, z], 0.3));
  }

  near.front.add(put(drum(p, materials, p.blue, 'MOTORÖL 5W-30|60 l · 507 00'), [2.7, 0, 4.85], Math.PI + 0.3));
  near.front.add(put(drum(p, materials, p.red, 'GETRIEBEÖL|60 l'), [3.35, 0, 4.7], Math.PI + 0.7));
  near.front.add(put(oilCollector(p, materials), [1.65, 0, 4.85], Math.PI));
  near.front.add(put(shelving(p, materials, 31, 2.1), [-0.8, 0, ROOM.z1 - 0.01], Math.PI));
  near.back.add(put(compressor(p, materials), [-4.3, 0, -4.35], 0.25));
  near.back.add(put(tyreRack(p, materials), [3.0, 0, ROOM.z0 + 0.02]));
  near.right.add(put(shelving(p, materials, 8), [ROOM.x1 - 0.01, 0, -2.9], -Math.PI / 2));
  near.right.add(put(workbench(p, materials), [ROOM.x1, 0, 0.6], -Math.PI / 2));
  near.left.add(put(lockers(p), [ROOM.x0, 0, -0.65], Math.PI / 2));

  // ---- on the walls (wall frame: x along the wall, z into the room) ----------
  const hangOn = (wall: THREE.Group, object: THREE.Object3D, x: number, y: number, z = 0.02): void => {
    object.position.set(x, y, z);
    wall.add(object);
  };
  const CX = (ROOM.x0 + ROOM.x1) / 2;
  const CZ = (ROOM.z0 + ROOM.z1) / 2;

  const right = wallFrame('right'); // local x = world z - CZ
  hangOn(right, print.banner, 0.6 - CZ, 2.8);
  hangOn(right, print.timing, 2.75 - CZ, 1.85);
  hangOn(right, print.safety, -1.07 - CZ, 1.85);
  hangOn(right, print.noSmoking, -1.2 - CZ, 1.12);
  hangOn(right, print.goggles, -0.92 - CZ, 1.12);
  hangOn(right, print.calendar, 3.5 - CZ, 1.75);
  // wall mounted hose reel
  const reel = new THREE.Group();
  reel.add(cyl(0.2, 0.12, [0, 0, 0.12], p.red, 'z', 28));
  reel.add(cyl(0.24, 0.015, [0, 0, 0.055], p.dark, 'z', 28));
  reel.add(cyl(0.24, 0.015, [0, 0, 0.19], p.dark, 'z', 28));
  reel.add(cyl(0.04, 0.04, [0, 0, 0.21], materials.zinc, 'z', 14));
  reel.add(
    pipe(
      [
        [0.16, -0.12, 0.12],
        [0.2, -0.45, 0.14],
        [0.17, -0.75, 0.16],
      ],
      0.012,
      materials.hose,
      20,
    ),
  );
  reel.add(cyl(0.025, 0.09, [0.17, -0.8, 0.16], p.yellow, 'y', 10));
  hangOn(right, reel, 4.35 - CZ, 1.75, 0.1);

  const back = wallFrame('back'); // local x = world x - CX
  hangOn(back, print.belt, -2.85 - CX, 1.8);
  hangOn(back, clockFace(), -3.7 - CX, 2.6);

  const left = wallFrame('left'); // local x = CZ - world z
  hangOn(left, extinguisher(p, materials), CZ - 2.75, 0.55, 0);
  hangOn(left, print.extinguisher, CZ - 2.75, 1.38);
  const aidBox = rbox([0.36, 0.36, 0.1], [0, 0, 0], p.white, 0.015);
  hangOn(left, aidBox, CZ - 1.35, 1.45, 0.05);
  hangOn(left, print.firstAid, CZ - 1.35, 1.45, 0.102);
  // exhaust extraction hose on its bracket
  const hose = new THREE.Group();
  hose.add(box([0.1, 0.1, 0.4], [0, 3.05, 0.2], p.dark));
  hose.add(
    pipe(
      [
        [0, 3.3, 0.38],
        [0, 2.9, 0.45],
        [0.12, 2.2, 0.36],
        [0.02, 1.6, 0.3],
        [-0.2, 1.7, 0.22],
        [-0.18, 2.2, 0.16],
      ],
      0.065,
      materials.rubber,
      70,
      12,
    ),
  );
  hangOn(left, hose, CZ + 4.35, 0, 0);

  near.right.add(noShadow(right));
  near.back.add(noShadow(back));
  near.left.add(noShadow(left));

  const sides = {} as Record<Side, THREE.Group>;
  for (const name of SIDES) sides[name] = bake(near[name], `workshop.equipment.${name}`);
  return { centre: bake(room, 'workshop.equipment'), sides };
}
