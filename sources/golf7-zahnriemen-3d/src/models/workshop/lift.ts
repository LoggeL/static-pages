/**
 * Two post lift. Nothing of it may reach into x -2.35..-1.45, z -0.45..0.45: another module puts a
 * service table there. Columns at x = ±1.35, z = 0; the carriages with their four swivel arms follow the
 * lift height, the rubber pads reach the sill points (±0.78, 0.17, ±0.85) at height 0. The control
 * box on the passenger side column is the clickable part "workshop.liftButton".
 */
import * as THREE from 'three';
import type { Materials } from '../../core/materials';
import type { PartHandle } from '../../core/types';
import { bake, box, canvasTexture, cyl, FONT, noShadow, paint, pipe, rbox, sign } from './util';

const COLUMN_X = 1.35;
const COLUMN_H = 2.9;
const PIVOT = { x: 1.19, z: 0.12 } as const;
const PAD = { x: 0.78, z: 0.85, top: 0.17 } as const;

export interface Lift {
  group: THREE.Group;
  button: PartHandle;
  setHeight(metres: number): void;
  update(dt: number, time: number): void;
}

function hazardMaterial(): THREE.MeshStandardMaterial {
  const map = canvasTexture(256, 128, (c, w, h) => {
    c.fillStyle = '#e0aa16';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#15161a';
    for (let x = -h; x < w + h; x += 64) {
      c.beginPath();
      c.moveTo(x, h);
      c.lineTo(x + 32, h);
      c.lineTo(x + 32 + h, 0);
      c.lineTo(x + h, 0);
      c.closePath();
      c.fill();
    }
  });
  return new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.1 });
}

function columns(materials: Materials): THREE.Group {
  const root = new THREE.Group();
  const shell = paint(0x3a424e, 0.38, 0.55);
  const inner = paint(0x171a1f, 0.65, 0.4);
  const hazard = hazardMaterial();

  for (const s of [-1, 1]) {
    const x = s * COLUMN_X;
    root.add(box([0.026, COLUMN_H, 0.3], [x + s * 0.087, COLUMN_H / 2, 0], shell));
    for (const t of [-1, 1]) {
      root.add(rbox([0.2, COLUMN_H, 0.034], [x, COLUMN_H / 2, t * 0.133], shell, 0.01));
      root.add(box([0.018, COLUMN_H, 0.052], [x - s * 0.09, COLUMN_H / 2, t * 0.092], shell));
    }
    root.add(box([0.012, COLUMN_H, 0.23], [x + s * 0.068, COLUMN_H / 2, 0], inner));
    // safety latch rack visible inside the slot
    for (let y = 0.18; y < 2.3; y += 0.095) {
      root.add(box([0.02, 0.028, 0.05], [x + s * 0.052, y, 0], materials.darkSteel));
    }
    root.add(rbox([0.2, 0.09, 0.34], [x, COLUMN_H + 0.035, 0], shell, 0.015));

    // base plate with anchors
    const plateX = x - s * 0.06;
    root.add(rbox([0.32, 0.016, 0.6], [plateX, 0.008, 0], materials.darkSteel, 0.004));
    for (const bx of [-0.12, 0.12]) {
      for (const bz of [-0.245, 0.245]) {
        root.add(cyl(0.028, 0.006, [plateX + bx, 0.019, bz], materials.zinc));
        root.add(cyl(0.017, 0.018, [plateX + bx, 0.031, bz], materials.zinc, 'y', 6));
        root.add(cyl(0.008, 0.01, [plateX + bx, 0.045, bz], materials.steel, 'y', 8));
      }
    }
    // hazard marking at the foot
    for (const t of [-1, 1]) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.22), hazard);
      face.position.set(x, 0.15, t * 0.1512);
      if (t < 0) face.rotation.y = Math.PI;
      root.add(face);
    }
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.22), hazard);
    outer.position.set(x + s * 0.1012, 0.15, 0);
    outer.rotation.y = (s * Math.PI) / 2;
    root.add(outer);

    const capacity = sign(0.15, 0.2, (c, w, h) => {
      c.fillStyle = '#eef0f1';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#e0aa16';
      c.beginPath();
      c.moveTo(w / 2, h * 0.07);
      c.lineTo(w * 0.86, h * 0.48);
      c.lineTo(w * 0.14, h * 0.48);
      c.closePath();
      c.fill();
      c.fillStyle = '#15161a';
      c.textAlign = 'center';
      c.font = `800 ${h * 0.2}px ${FONT}`;
      c.fillText('!', w / 2, h * 0.43);
      c.font = `800 ${h * 0.17}px ${FONT}`;
      c.fillText('3,5 t', w / 2, h * 0.68);
      c.font = `600 ${h * 0.075}px ${FONT}`;
      c.fillText('Aufnahmepunkte', w / 2, h * 0.82);
      c.fillText('beachten', w / 2, h * 0.92);
    }, 1200);
    capacity.position.set(x, 1.72, 0.1512);
    root.add(capacity);
  }

  // hydraulic power unit on the outer face of the driver side column
  const px = COLUMN_X + 0.19;
  root.add(rbox([0.17, 0.34, 0.22], [px, 0.78, -0.02], materials.darkSteel, 0.045, 3));
  root.add(cyl(0.075, 0.24, [px, 1.07, -0.02], paint(0x2a2f37, 0.4, 0.7)));
  for (let i = 0; i < 6; i++) root.add(cyl(0.082, 0.008, [px, 0.98 + i * 0.036, -0.02], materials.darkSteel));
  root.add(cyl(0.025, 0.03, [px + 0.05, 0.96, 0.05], materials.brass));
  root.add(box([0.03, 0.5, 0.18], [COLUMN_X + 0.105, 0.86, -0.02], materials.darkSteel));
  root.add(
    pipe(
      [
        [px, 0.62, 0],
        [px + 0.02, 0.4, 0.06],
        [1.47, 0.35, 0.11],
        [1.462, 0.75, 0.11],
        [1.462, 2.4, 0.08],
      ],
      0.011,
      materials.hose,
    ),
  );
  return root;
}

/** Crossbar between the column heads. Casts no shadow: it would only stripe the car. */
function overhead(materials: Materials): THREE.Group {
  const root = new THREE.Group();
  const shell = paint(0x3a424e, 0.38, 0.55);
  // overhead crossbar with the equalising lines
  root.add(rbox([2 * COLUMN_X + 0.2, 0.1, 0.12], [0, COLUMN_H + 0.12, 0], shell, 0.02));
  root.add(rbox([2.3, 0.035, 0.05], [0, COLUMN_H + 0.02, 0], materials.rubber, 0.017));
  root.add(
    pipe(
      [
        [-1.39, 2.6, 0],
        [-1.33, 3.03, -0.05],
        [-0.9, 3.09, -0.075],
        [0.9, 3.09, -0.075],
        [1.33, 3.03, -0.05],
        [1.39, 2.6, 0],
      ],
      0.012,
      materials.hose,
      48,
    ),
  );
  return noShadow(root);
}

/** Carriages and arms at lift height 0. */
function carriages(materials: Materials): THREE.Group {
  const root = new THREE.Group();
  const red = paint(0xa5271f, 0.36, 0.45);
  const dark = paint(0x23272e, 0.45, 0.6);

  for (const s of [-1, 1]) {
    root.add(rbox([0.085, 0.46, 0.2], [s * 1.255, 0.29, 0], dark, 0.012));
    root.add(rbox([0.04, 0.5, 0.29], [s * 1.2, 0.3, 0], red, 0.012));
    root.add(rbox([0.1, 0.07, 0.34], [s * 1.205, 0.09, 0], red, 0.015));
    for (const y of [0.18, 0.46]) {
      for (const t of [-1, 1]) {
        root.add(cyl(0.012, 0.012, [s * 1.177, y, t * 0.11], materials.zinc, 'x', 10));
      }
    }

    for (const t of [-1, 1]) {
      const px = s * PIVOT.x;
      const pz = t * PIVOT.z;
      const dx = s * PAD.x - px;
      const dz = t * PAD.z - pz;
      const length = Math.hypot(dx, dz);

      root.add(cyl(0.06, 0.092, [px, 0.088, pz], red, 'y', 24));
      root.add(cyl(0.026, 0.024, [px, 0.145, pz], materials.zinc, 'y', 16));

      const arm = new THREE.Group();
      arm.position.set(px, 0, pz);
      arm.rotation.y = Math.atan2(-dz, dx);
      arm.add(rbox([0.52, 0.064, 0.092], [0.28, 0.087, 0], red, 0.01));
      arm.add(rbox([0.045, 0.07, 0.1], [0.53, 0.087, 0], dark, 0.008));
      arm.add(rbox([length - 0.46, 0.046, 0.07], [(length + 0.46) / 2, 0.087, 0], dark, 0.008));
      for (let i = 0; i < 4; i++) {
        arm.add(cyl(0.007, 0.002, [0.56 + i * 0.055, 0.111, 0], materials.blackPlastic, 'y', 10));
      }
      // toothed arm lock at the pivot
      for (let i = -3; i <= 3; i++) {
        const a = i * 0.2;
        arm.add(box([0.014, 0.014, 0.012], [Math.cos(a) * 0.072, 0.128, Math.sin(a) * 0.072], materials.zinc));
      }
      // pad
      arm.add(cyl(0.052, 0.066, [length, 0.087, 0], dark, 'y', 24));
      arm.add(cyl(0.025, 0.036, [length, 0.136, 0], materials.zinc, 'y', 16));
      for (let i = 0; i < 4; i++) arm.add(cyl(0.028, 0.004, [length, 0.124 + i * 0.008, 0], materials.steel, 'y', 16));
      arm.add(cyl(0.066, 0.012, [length, PAD.top - 0.02, 0], materials.darkSteel, 'y', 28));
      arm.add(cyl(0.06, 0.014, [length, PAD.top - 0.007, 0], materials.rubber, 'y', 28));
      root.add(arm);
    }
  }
  return root;
}

function controlBox(materials: Materials): { object: THREE.Group; led: THREE.MeshStandardMaterial } {
  const object = new THREE.Group();
  object.name = 'workshop.liftButton';
  const yellow = paint(0xe2ac17, 0.45, 0.2);
  object.add(rbox([0.21, 0.39, 0.01], [0, 0, -0.042], yellow, 0.004));
  object.add(rbox([0.18, 0.32, 0.07], [0, 0, -0.004], paint(0x585f69, 0.42, 0.5), 0.016, 3));

  const face = sign(
    0.16,
    0.3,
    (c, w, h) => {
      c.fillStyle = '#d4d7dc';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#3a4048';
      c.lineWidth = 4;
      c.strokeRect(5, 5, w - 10, h - 10);
      c.fillStyle = '#171a20';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `800 ${w * 0.1}px ${FONT}`;
      c.fillText('HEBEBÜHNE', w / 2, h * 0.075);
      c.font = `700 ${w * 0.085}px ${FONT}`;
      c.fillText('NOT-HALT', w / 2, h * 0.355);
      c.textAlign = 'left';
      c.fillText('▲ HEBEN', w * 0.5, h * 0.56);
      c.fillText('▼ SENKEN', w * 0.5, h * 0.79);
    },
    1600,
    0.5,
  );
  face.position.z = 0.0315;
  object.add(face);

  // emergency stop
  object.add(cyl(0.036, 0.008, [0, 0.069, 0.036], yellow, 'z', 28));
  object.add(cyl(0.017, 0.016, [0, 0.069, 0.046], materials.darkSteel, 'z', 18));
  const red = paint(0xd01f17, 0.3, 0.15);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.03, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), red);
  dome.rotation.x = Math.PI / 2;
  dome.scale.y = 0.55;
  dome.position.set(0, 0.069, 0.056);
  object.add(dome, cyl(0.03, 0.006, [0, 0.069, 0.053], red, 'z', 24));

  const button = (y: number, color: number): void => {
    object.add(cyl(0.028, 0.01, [-0.036, y, 0.036], materials.chrome, 'z', 24));
    object.add(cyl(0.022, 0.018, [-0.036, y, 0.046], paint(color, 0.32, 0.1), 'z', 24));
  };
  button(-0.018, 0x21a24a);
  button(-0.087, 0x262a31);

  const led = new THREE.MeshStandardMaterial({ color: 0x331f05, emissive: 0xffa514, emissiveIntensity: 0.25 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.01, 14, 10), led);
  lamp.position.set(0.058, -0.133, 0.035);
  object.add(lamp);
  // cable gland and lead
  object.add(cyl(0.016, 0.03, [0, -0.17, -0.01], materials.blackPlastic));
  object.add(
    pipe(
      [
        [0, -0.18, -0.01],
        [0.01, -0.32, -0.015],
        [0.045, -0.55, -0.045],
        [0.04, -0.9, -0.045],
      ],
      0.008,
      materials.hose,
    ),
  );
  object.position.set(-COLUMN_X + 0.012, 1.22, 0.198);
  return { object, led };
}

export function buildLift(materials: Materials): Lift {
  const group = new THREE.Group();
  group.name = 'workshop.lift';
  const fixed = bake(columns(materials), 'workshop.liftColumns');
  const moving = bake(carriages(materials), 'workshop.liftArms');
  const control = controlBox(materials);
  group.add(fixed, bake(overhead(materials), 'workshop.liftBridge'), moving, control.object);

  let height = 0;
  let active = 0;
  return {
    group,
    button: {
      id: 'workshop.liftButton',
      object: control.object,
      anchor: new THREE.Vector3(0, 0, 0.06),
      view: { dir: new THREE.Vector3(-0.38, 0.14, 0.91).normalize(), distance: 0.95 },
    },
    setHeight(metres) {
      if (Math.abs(metres - height) > 1e-5) active = 0.25;
      height = metres;
      moving.position.y = metres;
    },
    update(dt, time) {
      active = Math.max(0, active - dt);
      control.led.emissiveIntensity = active > 0 ? (Math.sin(time * 12) > 0 ? 3 : 0.4) : 0.25;
    },
  };
}
