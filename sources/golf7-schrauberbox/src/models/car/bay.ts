/**
 * Engine bay around the transverse engine. Separate batches for the parts that can be lifted out.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { group } from './part-util';
import { range } from './math';
import type { CarMaterials } from './materials';
import { topY } from './shape';
import { add, Batch, canvasTexture, place, rod, tubeGeo, vec } from './util';

export const BATTERY = {
  min: vec(0.31, 0.665, 0.915),
  max: vec(0.57, 0.855, 1.09),
  negative: vec(0.53, 0.871, 0.955),
  positive: vec(0.35, 0.871, 0.955),
} as const;

export const STRUT = { x: 0.662, y: 0.828, z: 0.868, r: 0.082 } as const;

const rbox = (w: number, h: number, d: number, r: number): THREE.BufferGeometry => new RoundedBoxGeometry(w, h, d, 1, r);
const cyl = (r0: number, r1: number, h: number, n = 24): THREE.BufferGeometry => new THREE.CylinderGeometry(r0, r1, h, n);

/** Solid of revolution about the vertical axis; points are [radius, y]. */
function turned(points: [number, number][], n = 32): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(r, y)),
    n,
  );
}

function strutTower(batch: Batch, m: CarMaterials, s: 1 | -1): void {
  const x = s * STRUT.x;
  const { y, z, r } = STRUT;
  batch.add(
    m.innerPaint,
    turned([
      [r + 0.028, -0.2],
      [r + 0.012, -0.07],
      [r + 0.004, -0.025],
      [r - 0.008, -0.008],
      [r - 0.03, 0.0],
      [0.036, 0.002],
      [0.033, -0.008],
      [0.001, -0.008],
    ]).translate(x, y, z),
  );
  batch.add(m.rubber, turned([[0.031, -0.008], [0.027, 0.012], [0.001, 0.014]]).translate(x, y, z));
  batch.add(m.darkSteel, cyl(0.009, 0.009, 0.014, 10).translate(x, y + 0.018, z));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + (s > 0 ? 0.5 : 2.6);
    const bx = x + Math.cos(a) * 0.055;
    const bz = z + Math.sin(a) * 0.055;
    batch.add(m.zinc, cyl(0.011, 0.011, 0.002, 16).translate(bx, y + 0.002, bz), cyl(0.0068, 0.0068, 0.012, 6).translate(bx, y + 0.008, bz));
  }
}

function radiatorTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 256, (c, w, h) => {
    c.fillStyle = '#25282d';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#4a5058';
    for (let y = 4; y < h; y += 9) c.fillRect(0, y, w, 3);
    c.fillStyle = '#17191d';
    for (let x = 0; x < w; x += 6) c.fillRect(x, 0, 2, h);
  });
}

function frontEnd(root: THREE.Group, batch: Batch, m: CarMaterials): void {
  // slam panel with the hood latch
  batch.add(m.bayBlack, place(rbox(1.2, 0.045, 0.06, 0.012), 0, 0.715, 1.955));
  for (const s of [1, -1]) {
    batch.add(m.bayBlack, tubeGeo([vec(s * 0.58, 0.715, 1.955), vec(s * 0.69, 0.75, 1.88), vec(s * 0.755, 0.79, 1.74)], 0.022, 10, 8));
    batch.add(m.bayBlack, place(rbox(0.045, 0.34, 0.045, 0.01), s * 0.5, 0.54, 1.96));
  }
  batch.add(m.steel, place(rbox(0.1, 0.03, 0.045, 0.008), 0, 0.748, 1.955));
  batch.add(m.darkSteel, new THREE.TorusGeometry(0.013, 0.004, 8, 16).translate(0, 0.766, 1.962));
  // closing panel between slam panel and bumper skin
  batch.add(m.bayBlack, place(new THREE.BoxGeometry(0.86, 0.008, 0.09), 0, 0.69, 2.015, 0.12));
  // front rails and crash bar
  for (const s of [1, -1]) {
    batch.add(m.innerPaint, place(rbox(0.09, 0.11, 0.3, 0.012), s * 0.535, 0.46, 1.865));
    batch.add(m.darkSteel, place(rbox(0.11, 0.1, 0.07, 0.01), s * 0.53, 0.49, 2.035));
  }
  batch.add(m.darkSteel, tubeGeo([vec(-0.62, 0.5, 2.005), vec(-0.36, 0.5, 2.085), vec(0.36, 0.5, 2.085), vec(0.62, 0.5, 2.005)], 0.036, 40, 10));

  // Slim, separately removable layers of the cooling pack.
  const radiator = group('bay.radiator');
  const condenser = group('bay.condenser');
  const fans = group('bay.fanPack');
  const shroud = new Batch();
  const harness = group('bay.fanLoom');
  const upper = group('bay.upperHose');
  const intake = group('bay.airDuct');
  root.add(radiator, condenser, fans, harness, upper, intake);
  const core = new THREE.MeshStandardMaterial({ map: radiatorTexture(), roughness: 0.6, metalness: 0.5 });
  add(radiator, new THREE.BoxGeometry(0.74, 0.37, 0.028).translate(-0.04, 0.5, 1.862), core, 'radiator');
  for (const x of [-0.435, 0.355]) add(radiator, rbox(0.055, 0.4, 0.05, 0.012).translate(x, 0.5, 1.862), m.blackPlastic);
  add(condenser, new THREE.BoxGeometry(0.72, 0.34, 0.016).translate(-0.04, 0.495, 1.9), core, 'condenser');
  const panel = new THREE.Shape();
  panel.moveTo(-0.4, 0.32);
  panel.lineTo(0.32, 0.32);
  panel.lineTo(0.32, 0.68);
  panel.lineTo(-0.4, 0.68);
  panel.closePath();
  for (const [x, r] of [
    [-0.18, 0.15],
    [0.17, 0.12],
  ]) {
    const opening = new THREE.Path();
    opening.absarc(x, 0.5, r - 0.003, 0, Math.PI * 2, true);
    panel.holes.push(opening);
    shroud.add(m.blackPlastic, new THREE.TorusGeometry(r, 0.009, 8, 40).translate(x, 0.5, 1.822));
    shroud.add(m.blackPlastic, cyl(0.044, 0.044, 0.04, 20).rotateX(Math.PI / 2).translate(x, 0.5, 1.81));
    for (let i = 0; i < 7; i++) {
      const blade = new THREE.BoxGeometry(r - 0.044, 0.045, 0.004);
      blade.rotateX(0.5).translate((r - 0.044) / 2 + 0.038, 0, 0);
      blade.rotateZ((i / 7) * Math.PI * 2).translate(x, 0.5, 1.815);
      shroud.add(m.greyPlastic, blade);
    }
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3;
      shroud.add(m.blackPlastic, rod(vec(x, 0.5, 1.794), vec(x + r * Math.cos(a), 0.5 + r * Math.sin(a), 1.82), 0.006, 6));
    }
  }
  shroud.add(m.blackPlastic, new THREE.ExtrudeGeometry(panel, {
    depth: 0.01, bevelEnabled: false, curveSegments: 20,
  }).translate(0, 0, 1.828));
  shroud.into(fans, 'shroud');
  const loom = new Batch();
  // Fan harness and retaining clips, following the top edge of the shroud.
  loom.add(m.blackTrim, tubeGeo([vec(-0.358, 0.637, 1.751), vec(-0.329, 0.702, 1.74), vec(-0.24, 0.72, 1.731), vec(0.021, 0.714, 1.721), vec(0.147, 0.688, 1.73), vec(0.16, 0.535, 1.805)], 0.009, 32, 8));
  for (const x of [-0.258, -0.062, 0.07]) {
    loom.add(m.greyPlastic, rbox(0.017, 0.034, 0.068, 0.005).translate(x, 0.712, 1.748));
  }
  loom.into(harness, 'fanWiring');
  const hose = new Batch();
  // upper radiator hose on the gearbox side
  hose.add(m.hose, tubeGeo([vec(0.34, 0.665, 1.845), vec(0.36, 0.681, 1.79), vec(0.34, 0.679, 1.73), vec(0.3, 0.678, 1.704)], 0.024, 30, 12));
  for (const p of [vec(0.351, 0.676, 1.822), vec(0.321, 0.678, 1.714)]) hose.add(m.zinc, new THREE.TorusGeometry(0.025, 0.0035, 8, 20).rotateX(1).translate(p.x, p.y, p.z));
  hose.add(m.hose, tubeGeo([vec(0.06, 0.762, 1.432), vec(0.12, 0.765, 1.47), vec(0.168, 0.73, 1.56), vec(0.174, 0.67, 1.628), vec(0.223, 0.666, 1.683), vec(0.3, 0.678, 1.704)], 0.022, 44, 14));
  hose.add(m.zinc, new THREE.TorusGeometry(0.0225, 0.0025, 8, 24).rotateY(1.03).translate(0.078, 0.764, 1.443));
  hose.into(upper, 'upperRadiatorHose');
  // spigot for the lower hose at the right radiator tank
  add(radiator, rod(vec(-0.418, 0.325, 1.86), vec(-0.41, 0.325, 1.792), 0.02), m.blackPlastic);
  const duct = new Batch();

  // Front fresh-air collector over the radiator. A narrow central slot
  // leaves the bonnet latch accessible behind the upper grille.
  duct.add(m.blackPlastic, rbox(0.908, 0.069, 0.171, 0.024).translate(-0.02, 0.762, 1.823));
  duct.add(m.bayBlack, rbox(0.921, 0.024, 0.175, 0.011).translate(-0.02, 0.793, 1.823));
  duct.add(m.blackTrim, rbox(0.89, 0.008, 0.01, 0.003).translate(-0.02, 0.805, 1.889));
  for (const x of [-0.454, 0.414]) {
    for (const z of [1.772, 1.869]) {
      duct.add(m.blackTrim, cyl(0.012, 0.014, 0.005, 18).translate(x, 0.806, z));
      duct.add(m.darkSteel, cyl(0.0065, 0.0065, 0.004, 6).translate(x, 0.81, z));
    }
  }
  for (const x of [-0.34, 0.255]) {
    duct.add(m.blackPlastic, rbox(0.043, 0.09, 0.07, 0.015).translate(x, 0.702, 1.864));
  }
  duct.into(intake, 'intakeDuct');
  const warning = canvasTexture(384, 120, (c, w, h) => {
    c.fillStyle = '#181a1d';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#e6c245';
    c.fillRect(0, 0, w, 44);
    c.fillStyle = '#181a1d';
    c.font = 'bold 33px Arial, sans-serif';
    c.fillText('ACHTUNG', 16, 34);
    c.fillStyle = '#f3f4f3';
    c.font = 'bold 22px Arial, sans-serif';
    c.fillText('Lüfter kann auch bei', 16, 76);
    c.fillText('Motorstillstand anlaufen', 16, 105);
  });
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.137, 0.043), new THREE.MeshStandardMaterial({ map: warning, roughness: 0.55 }));
  tag.rotation.x = -Math.PI / 2;
  tag.position.set(-0.333, 0.8055, 1.84);
  intake.add(tag);

  // headlight housings seen from behind
  for (const s of [1, -1]) {
    const housing = group(s > 0 ? 'car.headlightHousing.L' : 'car.headlightHousing.R');
    root.add(housing);
    const lamp = new Batch();
    lamp.add(m.blackPlastic, place(rbox(0.2, 0.1, 0.075, 0.025), s * 0.53, 0.71, 2.033));
    lamp.add(m.blackPlastic, place(rbox(0.11, 0.095, 0.07, 0.025), s * 0.664, 0.727, 1.986, 0, s * 0.5, 0));
    lamp.add(m.greyPlastic, cyl(0.032, 0.032, 0.025, 20).rotateX(Math.PI / 2).translate(s * 0.55, 0.69, 1.988));
    lamp.into(housing, 'housing');
    batch.add(m.hose, tubeGeo([vec(s * 0.55, 0.687, 1.974), vec(s * 0.563, 0.664, 1.901), vec(s * 0.6, 0.64, 1.8), vec(s * 0.7, 0.62, 1.76)], 0.006, 12, 5));
  }
}

function firewall(root: THREE.Group, batch: Batch, m: CarMaterials): void {
  batch.add(m.bayBlack, place(new THREE.BoxGeometry(1.42, 0.62, 0.016), 0, 0.615, 0.795));
  batch.add(m.innerPaint, place(rbox(1.44, 0.035, 0.07, 0.012), 0, 0.918, 0.815));
  // heat insulation and pressed ribs
  batch.add(m.greyPlastic, place(rbox(0.7, 0.36, 0.014, 0.006), -0.06, 0.52, 0.81));
  for (const y of [0.74, 0.78]) batch.add(m.bayBlack, place(rbox(1.36, 0.014, 0.012, 0.005), 0, y, 0.806));
  for (const [x, y] of [
    [-0.58, 0.62],
    [-0.4, 0.8],
    [0.1, 0.72],
    [0.56, 0.6],
  ]) {
    batch.add(m.rubber, new THREE.TorusGeometry(0.026, 0.008, 8, 20).translate(x, y, 0.808));
  }
  // Folded foil at the top of the bulkhead. Pressed dimples catch light
  // across the shallow bend without a mesh per embossment.
  const foil = canvasTexture(128, 128, (c, w, h) => {
    c.fillStyle = '#90908b';
    c.fillRect(0, 0, w, h);
    for (let row = -1; row < 8; row++) {
      for (let col = -1; col < 8; col++) {
        const x = 8 + col * 16 + (row & 1) * 8;
        const y = 8 + row * 16;
        const highlight = c.createLinearGradient(x, y - 7, x, y + 7);
        highlight.addColorStop(0, '#696a67');
        highlight.addColorStop(0.46, '#adaca3');
        highlight.addColorStop(0.87, '#c8c7c1');
        highlight.addColorStop(1, '#82817e');
        c.fillStyle = highlight;
        c.beginPath();
        c.arc(x, y, 7, 0, Math.PI * 2);
        c.fill();
      }
    }
  });
  foil.wrapS = foil.wrapT = THREE.RepeatWrapping;
  foil.repeat.set(10, 4);
  const shield = new THREE.PlaneGeometry(0.573, 0.222, 16, 8);
  const points = shield.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i);
    const y = points.getY(i);
    points.setZ(i, 0.028 * Math.cos(7 * x) + 0.048 * Math.max(0, 1 - (y + 0.11) * 12));
  }
  shield.computeVertexNormals();
  shield.translate(-0.124, 0.722, 0.838);
  add(root, shield, new THREE.MeshStandardMaterial({ map: foil, roughness: 0.59, metalness: 0.55 }), 'heatShield');
  for (const x of [-0.32, -0.081, 0.124]) {
    batch.add(m.darkSteel, cyl(0.012, 0.013, 0.006, 14).rotateX(Math.PI / 2).translate(x, 0.795, 0.841 + 0.028 * Math.cos(7 * (x + 0.124))));
  }
  // Rubber feed-through and ferrules for the filter lines.
  batch.add(m.blackPlastic, rbox(0.078, 0.033, 0.066, 0.006).translate(-0.362, 0.84, 0.834));
  for (const x of [-0.382, -0.362, -0.342]) {
    batch.add(m.darkSteel, cyl(0.009, 0.009, 0.014, 12).rotateX(Math.PI / 2).translate(x, 0.84, 0.867));
  }
  // plenum cover below the windscreen
  batch.add(m.blackPlastic, place(rbox(1.38, 0.012, 0.075, 0.004), 0, 0.944, 0.832, 0.12));
}

function innerFenders(batch: Batch, m: CarMaterials): void {
  for (const s of [1, -1]) {
    // upper longitudinal under the fender edge with its bolt points
    const rail: THREE.Vector3[] = range(0.84, 1.72, 0.11).map((z) => vec(s * 0.789, topY(0.789, z) - 0.058, z));
    batch.add(m.innerPaint, tubeGeo(rail, 0.02, 24, 8));
    for (const z of [1.02, 1.24, 1.46, 1.66]) {
      const y = topY(0.789, z) - 0.036;
      batch.add(m.zinc, cyl(0.011, 0.011, 0.003, 14).translate(s * 0.789, y, z), cyl(0.006, 0.006, 0.01, 6).translate(s * 0.789, y + 0.005, z));
    }
    // seal strip along the rail
    batch.add(m.rubber, tubeGeo(rail.map((p) => p.clone().add(vec(s * 0.022, 0.012, 0))), 0.007, 24, 5));
    // wheel house between firewall and strut tower
    batch.add(m.innerPaint, place(new THREE.BoxGeometry(0.014, 0.17, 0.17), s * 0.74, 0.79, 0.88));
  }
  // on the gearbox side a closed wall down to the wheel well
  batch.add(m.innerPaint, place(new THREE.BoxGeometry(0.012, 0.15, 0.78), 0.742, 0.76, 1.27));
  batch.add(m.innerPaint, place(new THREE.BoxGeometry(0.012, 0.3, 0.2), 0.7, 0.56, 1.78));
}

function battery(root: THREE.Group, batch: Batch, m: CarMaterials): void {
  const { min, max } = BATTERY;
  const w = max.x - min.x;
  const h = max.y - min.y;
  const d = max.z - min.z;
  const cx = (min.x + max.x) / 2;
  const cz = (min.z + max.z) / 2;
  const unit = group('bay.battery');
  const cover = group('bay.positiveCover');
  root.add(unit, cover);
  const body = new Batch();
  body.add(m.batteryCase, rbox(w, h, d, 0.012).translate(cx, min.y + h / 2, cz));
  body.add(m.batteryTop, rbox(w - 0.012, 0.016, d - 0.012, 0.005).translate(cx, max.y + 0.004, cz));
  // ribs, cell caps, handle
  for (let i = 0; i < 7; i++) body.add(m.batteryCase, new THREE.BoxGeometry(0.008, h - 0.03, 0.004).translate(min.x + 0.022 + i * 0.036, min.y + h / 2, max.z));
  for (let i = 0; i < 6; i++) body.add(m.batteryCase, cyl(0.012, 0.012, 0.006, 18).translate(min.x + 0.035 + i * 0.038, max.y + 0.014, cz + 0.056));
  body.add(m.blackPlastic, tubeGeo([vec(min.x + 0.03, max.y + 0.006, cz + 0.078), vec(cx, max.y + 0.018, cz + 0.08), vec(max.x - 0.03, max.y + 0.006, cz + 0.078)], 0.005, 16, 6));
  // posts
  for (const p of [BATTERY.negative, BATTERY.positive]) {
    body.add(m.zinc, cyl(0.0085, 0.0095, 0.028, 16).translate(p.x, p.y + 0.006, p.z));
    body.add(m.batteryCase, cyl(0.018, 0.018, 0.006, 20).translate(p.x, max.y + 0.014, p.z));
  }
  // The removable cap conceals a split ring. Its lead is drawn by the terminal animation.
  const cap = new Batch();
  const p = BATTERY.positive;
  cap.add(m.redPlastic, rbox(0.065, 0.036, 0.055, 0.014).translate(p.x, p.y + 0.016, p.z));
  cap.add(m.redPlastic, new THREE.BoxGeometry(0.022, 0.003, 0.004).translate(0.35, 0.906, 0.955), new THREE.BoxGeometry(0.004, 0.003, 0.022).translate(0.35, 0.906, 0.955));
  cap.into(cover, 'positiveCover');
  batch.add(m.blackTrim, tubeGeo([vec(0.28, 0.858, 0.995), vec(0.277, 0.752, 1.043), vec(0.3, 0.683, 1.155), vec(0.528, 0.687, 1.157), vec(0.581, 0.74, 1.14), vec(0.606, 0.761, 1.14)], 0.012, 28, 8));
  body.add(m.batteryTop, rbox(0.011, 0.178, 0.188, 0.005).translate(min.x - 0.002, 0.766, cz));
  body.add(m.batteryTop, rbox(0.011, 0.178, 0.188, 0.005).translate(max.x + 0.002, 0.766, cz));
  body.add(m.batteryTop, rbox(0.274, 0.178, 0.013, 0.005).translate(cx, 0.766, max.z + 0.001));
  for (const x of [min.x - 0.004, max.x + 0.004]) {
    body.add(m.blackTrim, rbox(0.012, 0.012, 0.18, 0.004).translate(x, 0.855, cz));
  }
  body.add(m.blackTrim, rbox(0.277, 0.012, 0.011, 0.004).translate(cx, 0.855, max.z + 0.001));
  body.into(unit, 'batteryBody');
  // ground point on the body
  batch.add(m.zinc, cyl(0.013, 0.013, 0.008, 12).rotateZ(Math.PI / 2).translate(0.6, 0.76, 0.915));
  // tray
  batch.add(m.bayBlack, rbox(w + 0.03, 0.03, d + 0.02, 0.008).translate(cx, min.y - 0.012, cz));
  batch.add(m.bayBlack, new THREE.BoxGeometry(0.2, 0.2, 0.012).translate(cx, min.y - 0.12, min.z + 0.02));

  const label = canvasTexture(256, 160, (c, cw, ch) => {
    c.fillStyle = '#d9dde2';
    c.fillRect(0, 0, cw, ch);
    c.fillStyle = '#1b3f8a';
    c.fillRect(0, 0, cw, 46);
    c.fillStyle = '#ffffff';
    c.font = '800 30px Arial, sans-serif';
    c.textAlign = 'center';
    c.fillText('EFB START-STOP', cw / 2, 34);
    c.fillStyle = '#17191d';
    c.font = '800 44px Arial, sans-serif';
    c.fillText('12 V  68 Ah', cw / 2, 100);
    c.font = '600 24px Arial, sans-serif';
    c.fillText('380 A (EN)', cw / 2, 138);
  });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.08), new THREE.MeshStandardMaterial({ map: label, roughness: 0.5 }));
  plate.rotation.x = -Math.PI / 2;
  plate.position.set(cx, max.y + 0.0128, cz - 0.002);
  unit.add(plate);
}

function leftSide(root: THREE.Group, batch: Batch, m: CarMaterials): void {
  // brake booster, master cylinder and fluid reservoir
  batch.add(m.blackPlastic, turned([[0.001, 0], [0.07, 0], [0.098, 0.018], [0.1, 0.045], [0.001, 0.048]]).rotateX(Math.PI / 2).translate(0.2, 0.8, 0.8));
  batch.add(m.aluminium, cyl(0.022, 0.022, 0.07, 18).rotateX(Math.PI / 2).translate(0.2, 0.815, 0.875));
  batch.add(m.tankPlastic, rbox(0.075, 0.048, 0.062, 0.016).translate(0.2, 0.868, 0.872));
  batch.add(m.yellowPlastic, cyl(0.02, 0.022, 0.016, 20).translate(0.2, 0.899, 0.872));
  batch.add(m.darkSteel, tubeGeo([vec(0.22, 0.81, 0.9), vec(0.3, 0.78, 0.9), vec(0.36, 0.62, 0.86), vec(0.44, 0.56, 0.82)], 0.004, 24, 5));
  // The fuse carrier sits below the lid rather than filling the box.
  const lid = group('bay.fuseBoxLid');
  const box = group('bay.fuseBox');
  root.add(lid, box);
  const enclosure = new Batch();
  enclosure.add(m.blackPlastic, rbox(0.12, 0.056, 0.2, 0.012).translate(0.665, 0.758, 1.14));
  for (const x of [0.608, 0.722]) enclosure.add(m.blackPlastic, rbox(0.006, 0.048, 0.199, 0.002).translate(x, 0.802, 1.14));
  for (const z of [1.043, 1.237]) enclosure.add(m.blackPlastic, rbox(0.111, 0.048, 0.006, 0.002).translate(0.665, 0.802, z));
  enclosure.into(box, 'fuseEnclosure');
  const upper = new Batch();
  upper.add(m.blackPlastic, rbox(0.125, 0.024, 0.206, 0.01).translate(0.665, 0.835, 1.14));
  upper.add(m.batteryTop, rbox(0.109, 0.004, 0.191, 0.002).translate(0.665, 0.846, 1.14));
  for (const z of [1.08, 1.119, 1.158, 1.197]) {
    upper.add(m.greyPlastic, rbox(0.022, 0.041, 0.016, 0.003).translate(0.605, 0.816, z));
    upper.add(m.blackTrim, rbox(0.008, 0.039, 0.01, 0.002).translate(0.592, 0.816, z));
  }
  upper.into(lid, 'fuseCover');
  // Loom running down the inside of the fuse box and its mounting platform.
  batch.add(m.blackTrim, tubeGeo([vec(0.6, 0.811, 1.185), vec(0.558, 0.802, 1.217), vec(0.52, 0.77, 1.23), vec(0.493, 0.69, 1.226), vec(0.465, 0.618, 1.251)], 0.012, 16, 8));
  batch.add(m.bayBlack, rbox(0.25, 0.02, 0.14, 0.009).translate(0.589, 0.661, 1.231));
  batch.add(m.innerPaint, rbox(0.065, 0.1, 0.188, 0.014).translate(0.67, 0.697, 1.195));
  // engine control unit
  batch.add(m.aluminium, rbox(0.045, 0.14, 0.17, 0.008).translate(0.7, 0.701, 0.954));
  for (let i = 0; i < 5; i++) batch.add(m.aluminium, new THREE.BoxGeometry(0.012, 0.12, 0.006).translate(0.672, 0.701, 0.894 + i * 0.03));
}

function looms(batch: Batch, m: CarMaterials): void {
  // main harness along the firewall with branches
  const main = [vec(-0.55, 0.88, 0.815), vec(-0.28, 0.9, 0.822), vec(0.05, 0.875, 0.818), vec(0.34, 0.9, 0.825), vec(0.62, 0.87, 0.835), vec(0.724, 0.81, 1.015)];
  batch.add(m.blackTrim, tubeGeo(main, 0.014, 60, 8));
  batch.add(m.blackTrim, tubeGeo([vec(0.34, 0.9, 0.825), vec(0.4, 0.8, 0.86), vec(0.44, 0.68, 0.9), vec(0.46, 0.5, 1.02)], 0.011, 24, 6));
  batch.add(m.blackTrim, tubeGeo([vec(0.724, 0.81, 1.015), vec(0.726, 0.7, 1.053), vec(0.728, 0.709, 1.23), vec(0.72, 0.8, 1.35), vec(0.7, 0.76, 1.66), vec(0.62, 0.7, 1.84)], 0.01, 36, 6));
  batch.add(m.blackTrim, tubeGeo([vec(-0.28, 0.9, 0.822), vec(-0.26, 0.8, 0.87), vec(-0.24, 0.72, 0.96), vec(-0.2, 0.7, 1.08)], 0.01, 24, 6));
  for (const p of [vec(-0.42, 0.89, 0.819), vec(0.2, 0.888, 0.822), vec(0.5, 0.884, 0.83)]) batch.add(m.greyPlastic, rbox(0.045, 0.034, 0.034, 0.008).translate(p.x, p.y, p.z));
  // vacuum and breather pipes
  batch.add(m.hose, tubeGeo([vec(0.3, 0.82, 0.815), vec(0.0, 0.8, 0.84), vec(-0.2, 0.76, 0.9), vec(-0.25, 0.72, 1.07)], 0.009, 30, 8));
  // coolant pipes to the heater
  for (const x of [-0.12, -0.04]) batch.add(m.hose, tubeGeo([vec(x, 0.66, 0.81), vec(x + 0.01, 0.65, 0.93), vec(x + 0.05, 0.62, 1.09)], 0.018, 20, 10));
}

export function buildBay(m: CarMaterials): THREE.Group {
  const root = new THREE.Group();
  root.name = 'car.bay';
  const batch = new Batch();
  firewall(root, batch, m);
  innerFenders(batch, m);
  strutTower(batch, m, 1);
  strutTower(batch, m, -1);
  battery(root, batch, m);
  leftSide(root, batch, m);
  looms(batch, m);
  frontEnd(root, batch, m);
  // washer reservoir hidden under the right headlight, its filler tube is a part of its own
  batch.add(m.tankPlastic, rbox(0.12, 0.13, 0.12, 0.03).translate(-0.664, 0.52, 1.775));
  batch.into(root, 'car.bay');
  return root;
}
