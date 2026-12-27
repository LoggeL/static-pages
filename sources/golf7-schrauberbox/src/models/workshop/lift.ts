/**
 * Two post lift. Nothing of it may reach into x -2.35..-1.45, z -0.45..0.45: another module puts a
 * service table there. Columns at x = ±1.35, z = 0; the carriages with their four swivel arms follow the
 * lift height, the rubber pads reach the sill points (±0.78, 0.17, ±0.85) at height 0. The active
 * pushbutton on the passenger side column is the clickable part "workshop.liftButton".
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
  const shell = paint(0x414955, 0.46, 0.32);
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
    // Guides, chrome lift rod and rack behind the moving carriage.
    for (const t of [-1, 1]) {
      root.add(box([0.019, 2.73, 0.015], [x - s * 0.081, 1.41, t * 0.069], materials.steel));
      root.add(cyl(0.01, 2.73, [x + s * 0.022, 1.41, t * 0.07], materials.zinc, 'y', 10));
    }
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
    for (const t of [-1, 1]) {
      // Triangular gussets tie the welded column to its foundation plate.
      const rib = new THREE.Shape();
      rib.moveTo(0, 0);
      rib.lineTo(0.11, 0);
      rib.lineTo(0, 0.14);
      rib.closePath();
      const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(rib, { depth: 0.009, bevelEnabled: false }), shell);
      mesh.position.set(x - s * 0.068, 0.016, t * 0.149);
      mesh.rotation.y = -t * Math.PI / 2;
      root.add(mesh);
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
  const shell = paint(0x414955, 0.46, 0.32);
  // overhead crossbar with the equalising lines
  root.add(rbox([2 * COLUMN_X + 0.2, 0.1, 0.12], [0, COLUMN_H + 0.12, 0], shell, 0.02));
  root.add(rbox([2.3, 0.035, 0.05], [0, COLUMN_H + 0.02, 0], materials.rubber, 0.017));
  for (const s of [-1, 1]) {
    root.add(box([0.025, 0.08, 0.036], [s * 1.13, COLUMN_H + 0.048, 0], shell));
    root.add(cyl(0.012, 0.06, [s * 1.13, COLUMN_H + 0.022, 0], materials.zinc, 'z', 8));
  }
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
    // Narrow web through the guide slot, with a wider shoe inside the column.
    root.add(rbox([0.085, 0.46, 0.12], [s * 1.255, 0.29, 0], dark, 0.012));
    root.add(box([0.035, 0.46, 0.21], [s * 1.297, 0.29, 0], dark));
    root.add(rbox([0.04, 0.5, 0.29], [s * 1.2, 0.3, 0], red, 0.012));
    root.add(rbox([0.095, 0.07, 0.34], [s * 1.2, 0.09, 0], red, 0.015));
    // Resilient bumper on the post facing the car door.
    root.add(rbox([0.026, 0.29, 0.14], [s * 1.168, 0.325, 0], materials.rubber, 0.009, 1));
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
      // Folded flanges protect the telescopic channel. Narrow stripes mark the sweep.
      for (const side of [-1, 1]) {
        arm.add(box([0.398, 0.009, 0.008], [0.296, 0.065, side * 0.046], red));
        arm.add(box([0.11, 0.016, 0.002], [0.429, 0.091, side * 0.046], materials.zinc));
      }
      arm.add(cyl(0.059, 0.012, [0, 0.134, 0], dark, 'y', 22));
      // toothed arm lock at the pivot
      for (let i = -3; i <= 3; i++) {
        const a = i * 0.2;
        arm.add(box([0.014, 0.014, 0.012], [Math.cos(a) * 0.059, 0.134, Math.sin(a) * 0.059], materials.zinc));
      }
      // pad
      arm.add(cyl(0.052, 0.066, [length, 0.087, 0], dark, 'y', 24));
      arm.add(cyl(0.025, 0.036, [length, 0.136, 0], materials.zinc, 'y', 16));
      for (let i = 0; i < 4; i++) arm.add(cyl(0.028, 0.004, [length, 0.124 + i * 0.008, 0], materials.steel, 'y', 16));
      arm.add(cyl(0.066, 0.012, [length, PAD.top - 0.02, 0], materials.darkSteel, 'y', 28));
      // Rubber cap with raised ribs. The rib tops mate with the sill reinforcements.
      arm.add(cyl(0.06, 0.011, [length, PAD.top - 0.0085, 0], materials.rubber, 'y', 28));
      for (let k = -3; k <= 3; k++) {
        const offset = k * 0.015;
        arm.add(box([0.01, 0.003, 2 * Math.sqrt(0.055 ** 2 - offset ** 2)], [length + offset, PAD.top - 0.0015, 0], materials.rubber));
      }
      arm.add(cyl(0.019, 0.01, [length, 0.05, 0], materials.steel, 'y', 6));
      root.add(arm);
    }
  }
  return root;
}

function controlBox(materials: Materials) {
  const object = new THREE.Group();
  object.name = 'workshop.liftPanel';
  const target = new THREE.Group();
  target.name = 'workshop.liftButton';
  object.add(target);
  const yellow = paint(0xe2ac17, 0.45, 0.2);
  // The standoff keeps the backplate outside the moving arm pivot's sweep.
  object.add(box([0.14, 0.29, 0.034], [0, 0, -0.063], materials.darkSteel));
  object.add(rbox([0.21, 0.39, 0.01], [0, 0, -0.042], yellow, 0.004));
  object.add(rbox([0.18, 0.32, 0.07], [0, 0, -0.004], paint(0x585f69, 0.42, 0.5), 0.016, 3));

  const face = sign(
    0.16,
    0.3,
    (c, w, h) => {
      c.fillStyle = '#d9dde1';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#3a4048';
      c.lineWidth = 4;
      c.strokeRect(5, 5, w - 10, h - 10);
      c.fillStyle = '#171a20';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `800 ${w * 0.1}px ${FONT}`;
      c.fillText('HEBEBÜHNE', w / 2, h * 0.075);
      c.font = `800 ${w * 0.074}px ${FONT}`;
      c.fillStyle = '#8e241e';
      c.fillText('NOT-HALT', w / 2, h * 0.423);
      c.fillStyle = '#252b33';
      c.font = `700 ${w * 0.078}px ${FONT}`;
      c.textAlign = 'left';
      c.fillText('▲ HEBEN', w * 0.5, h * 0.56);
      c.fillText('▼ SENKEN', w * 0.5, h * 0.79);
      c.font = `700 ${w * 0.055}px ${FONT}`;
      c.fillText('IN BETRIEB', w * 0.405, h * 0.937);
    },
    1600,
    0.5,
  );
  face.position.z = 0.0315;
  object.add(face);

  // emergency stop
  const stop = new THREE.Group();
  stop.add(cyl(0.036, 0.008, [0, 0.069, 0.036], yellow, 'z', 28));
  stop.add(cyl(0.017, 0.016, [0, 0.069, 0.046], materials.darkSteel, 'z', 18));
  const red = paint(0xd01f17, 0.3, 0.15);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.03, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), red);
  dome.rotation.x = Math.PI / 2;
  dome.scale.y = 0.55;
  dome.position.set(0, 0.069, 0.056);
  stop.add(dome, cyl(0.03, 0.006, [0, 0.069, 0.053], red, 'z', 24));
  for (const piece of stop.children) piece.userData.blockAssist = true;
  object.add(stop);

  const button = (y: number, color: number) => {
    const group = new THREE.Group();
    group.add(cyl(0.028, 0.009, [-0.036, y, 0.036], materials.steel, 'z', 24));
    group.add(cyl(0.025, 0.009, [-0.036, y, 0.037], materials.blackPlastic, 'z', 24));
    const cap = cyl(0.022, 0.018, [-0.036, y, 0.046], paint(color, 0.38, 0.1), 'z', 24, 0.0205);
    group.add(cap);
    return { group, cap };
  };
  const keys = { up: button(-0.018, 0x21a24a), down: button(-0.087, 0x262a31) };
  // Recessed plate screws and a strain relief at the end of the cable.
  const screws = new THREE.Group();
  for (const x of [-0.069, 0.069]) {
    for (const y of [-0.14, 0.139]) {
      screws.add(cyl(0.0038, 0.002, [x, y, 0.032], materials.zinc, 'z', 10));
      screws.add(box([0.0048, 0.0008, 0.001], [x, y, 0.033], materials.darkSteel));
    }
  }
  screws.add(cyl(0.016, 0.02, [0.04, -0.9, -0.076], materials.blackPlastic, 'z', 12));
  object.add(bake(screws, 'lift.hardware'));

  const led = new THREE.MeshStandardMaterial({ color: 0x331f05, emissive: 0xffa514, emissiveIntensity: 0.25 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.01, 14, 10), led);
  lamp.position.set(0.053, -0.132, 0.034);
  object.add(lamp);
  // cable gland and lead
  object.add(cyl(0.016, 0.03, [0, -0.17, -0.01], materials.blackPlastic));
  object.add(
    pipe(
      [
        [0, -0.18, -0.01],
        [0.01, -0.32, -0.015],
        [0.045, -0.55, -0.068],
        [0.04, -0.9, -0.076],
      ],
      0.008,
      materials.hose,
    ),
  );
  object.position.set(-COLUMN_X, 1.22, 0.229);
  const anchor = new THREE.Vector3();
  const setLiftDirection = (direction: keyof typeof keys): void => {
    // Both groups share the panel's frame. Only the requested key belongs to
    // the picked part, so the outline never suggests pressing the emergency stop.
    const active = keys[direction];
    const other = keys[direction === 'up' ? 'down' : 'up'];
    for (const piece of active.group.children) piece.userData.blockAssist = false;
    for (const piece of other.group.children) piece.userData.blockAssist = true;
    target.add(active.group);
    object.add(other.group);
    anchor.set(active.cap.position.x, active.cap.position.y, 0.055);
  };
  setLiftDirection('up');
  target.userData.setLiftDirection = setLiftDirection;
  // Free play can operate both directions. The normal job still targets only its active key.
  target.userData.freeControls = (free: boolean): void => {
    for (const dir of ['up', 'down'] as const) {
      if (free) keys[dir].group.userData.partId = 'workshop.lift.' + dir;
      else delete keys[dir].group.userData.partId;
    }
  };
  return { object, target, led, keys, anchor };
}

export function buildLift(materials: Materials): Lift {
  const group = new THREE.Group();
  group.name = 'workshop.lift';
  const fixed = bake(columns(materials), 'workshop.liftColumns');
  const moving = bake(carriages(materials), 'workshop.liftArms');
  const control = controlBox(materials);
  const directions = ['up', 'down'] as const;
  group.add(fixed, bake(overhead(materials), 'workshop.liftBridge'), moving, control.object);

  let height = 0;
  let active = 0;
  let movingUp = true;
  return {
    group,
    button: {
      id: 'workshop.liftButton',
      object: control.target,
      anchor: control.anchor,
      view: { dir: new THREE.Vector3(-0.38, 0.14, 0.91).normalize(), distance: 0.76 },
    },
    setHeight(metres) {
      const delta = metres - height;
      if (Math.abs(delta) > 0.1) active = 0; // restoring a saved or selected step
      else if (Math.abs(delta) > 1e-5) {
        movingUp = delta > 0;
        active = 0.12;
      }
      height = metres;
      moving.position.y = metres;
    },
    update(dt, time) {
      active = Math.max(0, active - dt);
      const blend = 1 - Math.exp(-dt * 36);
      for (const dir of directions) {
        const pressed = active > 0 && movingUp === (dir === 'up');
        const key = control.keys[dir].cap;
        key.position.z = THREE.MathUtils.lerp(key.position.z, pressed ? 0.039 : 0.046, blend);
      }
      control.led.emissiveIntensity = active > 0 ? (Math.sin(time * 12) > 0 ? 3 : 0.4) : 0.25;
    },
  };
}
