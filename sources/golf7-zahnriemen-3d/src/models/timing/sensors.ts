/** Parts on top of the engine: exhaust temperature and pressure senders, oil cap, dipstick. */
import * as THREE from 'three';
import type { PartHandle } from '../../core/types';
import { car } from './dims';
import { screw } from './fasteners';
import { PIPE_SCREW } from './covers';
import type { Mats } from './mats';
import { aimZ, canvasTexture, handle, label, Sculpt, smooth, span, torusG, v3, type V3 } from './util';

/** Where the exhaust temperature sender is screwed in, and its axis. */
export const G495_SEAT: V3 = [-0.405, 0.826, 1.158];
export const G495_AXIS: V3 = [0, 0.82, -0.572];
export const OIL_NECK: V3 = [-0.254, 0.8935, 1.262];
export const DIPSTICK: V3 = [-0.358, 0.9, 1.518];

export function buildSensors(mats: Mats, engine: THREE.Group, parts: PartHandle[]): void {
  // -------------------------------------------------------------------------
  // G495 exhaust gas temperature sender
  // -------------------------------------------------------------------------
  const g495 = new THREE.Group();
  g495.position.set(...G495_SEAT);
  const axis = v3(...G495_AXIS).normalize();
  const nutGroup = new THREE.Group();
  {
    const hex = new Sculpt();
    hex.cyl(0.0108, 0.012, mats.screw, [0, 0, 0.008], 'z', 6);
    hex.cyl(0.0088, 0.004, mats.screw, [0, 0, 0.0158], 'z', 18);
    hex.cyl(0.007, 0.016, mats.steel, [0, 0, -0.006], 'z', 12);
    nutGroup.add(hex.group('g495Nut'));
    aimZ(nutGroup, G495_AXIS);
    g495.add(nutGroup);
    const s = new Sculpt();
    const a = (d: number): V3 => [axis.x * d, axis.y * d, axis.z * d];
    s.rod(a(0.016), a(0.044), 0.0062, mats.polished, 14);
    s.rod(a(0.044), a(0.058), 0.0075, mats.connector, 14);
    const top = a(0.058);
    s.tube(
      [
        top,
        a(0.074),
        [0.02, 0.07, -0.044],
        [0.052, 0.072, -0.028],
        [0.078, 0.064, -0.012],
      ],
      0.0038,
      mats.hose,
      28,
      8,
    );
    s.box(0.024, 0.016, 0.018, mats.connector, [0.088, 0.062, -0.01], 0.004);
    s.box(0.007, 0.004, 0.012, mats.tabGreen, [0.086, 0.0715, -0.01], 0.001);
    g495.add(s.group('g495'));
  }
  engine.add(g495);
  const home = g495.position.clone();
  const spinBase = nutGroup.quaternion.clone();
  const spin = new THREE.Quaternion();
  handle(parts, 'timing.g495', g495, {
    anchor: [axis.x * 0.02, axis.y * 0.02, axis.z * 0.02],
    dir: [-0.5, 0.82, -0.26],
    distance: 0.5,
    pose: (t) => {
      spin.setFromAxisAngle(v3(0, 0, 1), span(t, 0, 0.6) * Math.PI * 8);
      nutGroup.quaternion.copy(spinBase).multiply(spin);
      g495.position.copy(home).addScaledVector(axis, span(t, 0.05, 0.6) * 0.03 + span(t, 0.6, 1) * 0.12);
    },
  });

  // -------------------------------------------------------------------------
  // G505 differential pressure sender with its two metal pipes
  // -------------------------------------------------------------------------
  const BODY: V3 = [-0.374, 0.919, 1.232];
  const screwSeat = car(PIPE_SCREW[0], PIPE_SCREW[1], PIPE_SCREW[2]);
  {
    // fixed bracket on the cylinder head cover
    const s = new Sculpt();
    s.box(0.098, 0.004, 0.044, mats.paintBlack, [BODY[0] + 0.018, 0.9015, BODY[2]], 0.0015);
    s.box(0.006, 0.016, 0.044, mats.paintBlack, [BODY[0] + 0.066, 0.894, BODY[2]], 0.0015);
    s.cyl(0.0062, 0.0075, mats.zinc, [BODY[0] + 0.038, 0.906, BODY[2]], 'y', 14);
    engine.add(s.group('g505Bracket'));
  }
  const g505 = new THREE.Group();
  {
    const s = new Sculpt();
    s.box(0.05, 0.028, 0.038, mats.connector, [BODY[0], BODY[1] - 0.001, BODY[2]], 0.005);
    s.box(0.038, 0.006, 0.03, mats.greyPlastic, [BODY[0], BODY[1] + 0.0145, BODY[2]], 0.002);
    // ear with the hole of the screw
    s.box(0.026, 0.004, 0.018, mats.connector, [BODY[0] + 0.032, 0.9105, BODY[2]], 0.0015);
    // two nipples with short hoses onto the metal pipes
    for (const dz of [-0.008, 0.008]) {
      s.cyl(0.0042, 0.016, mats.greyPlastic, [BODY[0] - 0.032, BODY[1] - 0.002, BODY[2] + dz], 'x', 10);
      s.tube(
        [
          [BODY[0] - 0.036, BODY[1] - 0.002, BODY[2] + dz],
          [BODY[0] - 0.058, BODY[1] + 0.006, BODY[2] + dz * 1.3 - 0.01],
          [-0.452, 0.9285, 1.206 + dz],
        ],
        0.0062,
        mats.hose,
        16,
        10,
      );
      const o = dz * 0.85;
      s.tube(
        [
          [-0.448, 0.9285, 1.206 + o],
          [-0.5, 0.933, 1.193 + o],
          [-0.553, 0.931, 1.188 + o],
          [-0.59, 0.912, 1.208 + o],
          [-0.595, 0.878, 1.28 + o],
          [-0.5935, 0.85 + o * 0.4, 1.336 + o * 0.6],
          [-0.5955, 0.818 + o * 0.5, 1.33],
          [-0.597, 0.775 + o, 1.265],
          [-0.595, 0.728 + o, 1.2],
          // leave the cover below its rear corner and run back toward the exhaust
          [-0.588, 0.694 + o, 1.162],
          [-0.55, 0.69 + o, 1.122],
          [-0.48, 0.688 + o, 1.094],
          [-0.4, 0.662 + o, 1.084],
        ],
        0.0036,
        mats.pipe,
        90,
        8,
      );
    }
    // clamp band holding both pipes, and the tab to the screw on the timing cover
    s.box(0.012, 0.03, 0.014, mats.zinc, [-0.594, 0.848, 1.34], 0.004);
    s.box(0.0022, 0.022, 0.04, mats.zinc, [screwSeat[0] + 0.0012, screwSeat[1], screwSeat[2] - 0.008], 0.0008);
    // quilted heat protection sleeve with its straps
    s.tube(
      [
        [-0.515, 0.6895, 1.107],
        [-0.46, 0.682, 1.0905],
        [-0.4, 0.662, 1.084],
      ],
      0.0145,
      mats.heatShield,
      30,
      12,
    );
    s.add(torusG(0.015, 0.0022, v3(-0.9, -0.05, 0.4), 8, 24), mats.darkSteel, { at: [-0.499, 0.6885, 1.101] });
    s.add(torusG(0.015, 0.0022, v3(-0.94, -0.33, 0.07), 8, 24), mats.darkSteel, { at: [-0.425, 0.671, 1.0848] });
    g505.add(s.group('g505'));
    const sticker = label(['G505'], 0.026, 0.01, { color: '#111111', background: '#eceee7' });
    sticker.rotation.x = -Math.PI / 2;
    sticker.position.set(BODY[0], BODY[1] + 0.0177, BODY[2]);
    g505.add(sticker);
  }
  engine.add(g505);
  handle(parts, 'timing.g505', g505, {
    anchor: [BODY[0] - 0.006, BODY[1] + 0.018, BODY[2]],
    dir: [-0.52, 0.84, -0.12],
    distance: 0.55,
    path: [
      [-0.03, 0.055, -0.004],
      [-0.09, 0.19, -0.04],
    ],
  });

  const g505Screw = screw(mats, { head: 0.0074, height: 0.0052, flange: 0.009, drive: 'torx', length: 0.014, thread: 0.003 });
  g505Screw.group.position.set(BODY[0] + 0.037, 0.9126, BODY[2]);
  aimZ(g505Screw.group, [0, 1, 0]);
  engine.add(g505Screw.group);
  handle(parts, 'timing.g505Screw', g505Screw.group, {
    anchor: [0, 0, g505Screw.top],
    dir: [-0.42, 0.9, -0.12],
    distance: 0.4,
    remove: [0, 0.065, 0],
    spin: true,
  });

  const pipeScrew = screw(mats, { head: 0.0076, height: 0.0052, flange: 0.0092, drive: 'torx', length: 0.014, thread: 0.003 });
  pipeScrew.group.position.set(...screwSeat);
  aimZ(pipeScrew.group, [-1, 0, 0]);
  engine.add(pipeScrew.group);
  handle(parts, 'timing.g505PipeScrew', pipeScrew.group, {
    anchor: [0, 0, pipeScrew.top],
    dir: [-0.86, 0.5, 0.12],
    distance: 0.4,
    remove: [-0.065, 0, 0],
    spin: true,
  });

  // electrical plug on the rear face of the sender
  const plug = new THREE.Group();
  plug.position.set(BODY[0], BODY[1] - 0.002, BODY[2] - 0.0275);
  {
    const s = new Sculpt();
    s.box(0.022, 0.018, 0.02, mats.connector, [0, 0, -0.001], 0.0035);
    s.box(0.025, 0.021, 0.006, mats.connector, [0, 0, 0.008], 0.002);
    s.box(0.01, 0.005, 0.013, mats.tabPurple, [0, 0.0105, -0.001], 0.0012);
    s.cyl(0.0065, 0.008, mats.rubber, [0, 0, -0.014], 'z', 12);
    s.tube(
      [
        [0, 0, -0.016],
        [0.004, -0.001, -0.028],
        [0.03, -0.01, -0.034],
        [0.062, -0.022, -0.028],
      ],
      0.0038,
      mats.hose,
      20,
      8,
    );
    plug.add(s.group('g505Plug'));
  }
  engine.add(plug);
  const plugHome = plug.position.clone();
  handle(parts, 'timing.g505Plug', plug, {
    anchor: [0, 0.012, -0.002],
    dir: [-0.4, 0.82, -0.42],
    distance: 0.38,
    keepVisible: true,
    pose: (t) => {
      plug.position.set(plugHome.x + span(t, 0.3, 1) * 0.03, plugHome.y - span(t, 0.4, 1) * 0.012, plugHome.z - smooth(t / 0.5) * 0.026);
      plug.rotation.x = -span(t, 0.4, 1) * 0.35;
    },
  });

  // -------------------------------------------------------------------------
  // Oil filler cap
  // -------------------------------------------------------------------------
  const cap = new THREE.Group();
  cap.position.set(...OIL_NECK);
  {
    const s = new Sculpt();
    s.cyl(0.0305, 0.016, mats.plastic, [0, 0.014, 0], 'y', 36);
    s.cyl(0.027, 0.004, mats.plastic, [0, 0.0235, 0], 'y', 36);
    s.cyl(0.021, 0.014, mats.plastic, [0, 0.004, 0], 'y', 24);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      s.box(0.005, 0.014, 0.005, mats.plastic, [Math.cos(a) * 0.0305, 0.014, Math.sin(a) * 0.0305], 0.0015, [0, -a, 0]);
    }
    s.torus(0.0225, 0.0028, mats.orange, [0, 0.0006, 0], 'y', 32);
    cap.add(s.group('oilCap'));
    const texture = canvasTexture(128, 128, (ctx) => {
      ctx.fillStyle = '#f0a21c';
      ctx.beginPath();
      ctx.arc(64, 64, 62, 0, Math.PI * 2);
      ctx.fill();
      // oil can symbol
      ctx.fillStyle = '#191a1c';
      ctx.beginPath();
      ctx.moveTo(30, 58);
      ctx.lineTo(48, 58);
      ctx.lineTo(54, 50);
      ctx.lineTo(72, 50);
      ctx.lineTo(72, 58);
      ctx.lineTo(108, 40);
      ctx.lineTo(112, 46);
      ctx.lineTo(82, 82);
      ctx.lineTo(44, 82);
      ctx.lineTo(44, 68);
      ctx.lineTo(30, 66);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(106, 64, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 17px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('5W-30', 64, 108);
    });
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.024, 32), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.4 }));
    face.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
    face.position.y = 0.0257;
    cap.add(face);
  }
  engine.add(cap);
  const capHome = cap.position.clone();
  handle(parts, 'timing.oilFillCap', cap, {
    anchor: [0, 0.027, 0],
    dir: [-0.4, 0.88, 0.24],
    distance: 0.55,
    pose: (t) => {
      cap.rotation.y = -span(t, 0, 0.45) * 2.2;
      cap.position.set(capHome.x - span(t, 0.6, 1) * 0.06, capHome.y + span(t, 0.35, 1) * 0.07, capHome.z);
    },
  });

  // -------------------------------------------------------------------------
  // Dipstick
  // -------------------------------------------------------------------------
  {
    const s = new Sculpt();
    s.tube(
      [
        [DIPSTICK[0] + 0.01, 0.41, 1.492],
        [DIPSTICK[0], 0.52, 1.513],
        [DIPSTICK[0], 0.75, 1.52],
        [DIPSTICK[0], DIPSTICK[1] - 0.012, DIPSTICK[2]],
      ],
      0.0062,
      mats.darkSteel,
      40,
      10,
    );
    s.cyl(0.0088, 0.014, mats.darkSteel, [DIPSTICK[0], DIPSTICK[1] - 0.012, DIPSTICK[2]], 'y', 16);
    s.box(0.05, 0.012, 0.012, mats.darkSteel, [DIPSTICK[0] + 0.02, 0.76, 1.51], 0.003);
    engine.add(s.group('dipstickTube'));
  }
  const dip = new THREE.Group();
  dip.position.set(...DIPSTICK);
  {
    const s = new Sculpt();
    s.cyl(0.0095, 0.018, mats.orange, [0, 0.003, 0], 'y', 16);
    s.cyl(0.006, 0.012, mats.orange, [0, 0.015, 0], 'y', 12);
    s.add(torusG(0.0135, 0.0045, 'x', 10, 28), mats.orange, { at: [0, 0.033, 0] });
    // blade with the level marks
    s.box(0.0022, 0.2, 0.0048, mats.steel, [0, -0.105, 0]);
    s.box(0.0028, 0.034, 0.0054, mats.sealOld, [0, -0.17, 0]);
    s.box(0.0032, 0.003, 0.006, mats.markYellow, [0, -0.152, 0]);
    s.box(0.0032, 0.003, 0.006, mats.markYellow, [0, -0.188, 0]);
    dip.add(s.group('dipstick'));
  }
  engine.add(dip);
  handle(parts, 'timing.dipstick', dip, {
    anchor: [0, 0.033, 0],
    dir: [-0.42, 0.86, 0.3],
    distance: 0.55,
    remove: [0, 0.2, 0],
    keepVisible: true,
  });
}
