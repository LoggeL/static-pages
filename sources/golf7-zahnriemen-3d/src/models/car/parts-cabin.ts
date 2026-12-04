/** Controls in the cabin: diagnostic socket under the dashboard, ignition key, instrument lights. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { PartHandle } from '../../core/types';
import type { CarMaterials } from './materials';
import { group, span, view } from './part-util';
import { add, Batch, canvasTexture, tubeGeo, vec } from './util';

export interface Cabin {
  parts: PartHandle[];
  setRunning(on: boolean): void;
}

const rbox = (w: number, h: number, d: number, r: number): THREE.BufferGeometry => new RoundedBoxGeometry(w, h, d, 2, r);

export function cabinParts(m: CarMaterials, root: THREE.Group): Cabin {
  // -- OBD socket, left of the steering column under the dashboard ------------
  const port = group('car.diagPort', 0.63, 0.615, 0.54);
  root.add(port);
  const purple = new THREE.MeshStandardMaterial({ color: 0x6c4a9c, roughness: 0.45 });
  const outline = (w: number, w2: number, h: number): THREE.Shape =>
    new THREE.Shape([
      new THREE.Vector2(-w / 2, h / 2),
      new THREE.Vector2(w / 2, h / 2),
      new THREE.Vector2(w2 / 2, -h / 2),
      new THREE.Vector2(-w2 / 2, -h / 2),
    ]);
  const shell = outline(0.05, 0.04, 0.022);
  shell.holes.push(new THREE.Path(outline(0.042, 0.033, 0.014).getPoints()));
  add(port, new THREE.ExtrudeGeometry(shell, { depth: 0.016, bevelEnabled: false }).translate(0, 0, -0.008), purple, 'obdShell');
  const batch = new Batch();
  batch.add(m.blackGloss, new THREE.ShapeGeometry(outline(0.043, 0.034, 0.015)).rotateY(Math.PI).translate(0, 0, 0.001));
  batch.add(purple, new THREE.BoxGeometry(0.034, 0.0032, 0.008).translate(0, 0, -0.003));
  for (let i = 0; i < 8; i++) {
    for (const y of [0.0042, -0.0042]) batch.add(m.brass, new THREE.BoxGeometry(0.0018, 0.0016, 0.006).translate(-0.0147 + i * 0.0042, y, -0.004));
  }
  batch.add(m.blackPlastic, rbox(0.075, 0.046, 0.012, 0.004).translate(0, 0.001, 0.014));
  batch.into(port, 'diagPort');
  // knee panel that carries the socket
  add(root, rbox(0.17, 0.075, 0.018, 0.006).translate(0.64, 0.632, 0.565), m.blackPlastic, 'kneePanel');
  add(root, tubeGeo([vec(0.64, 0.585, 0.553), vec(0.665, 0.578, 0.546), vec(0.69, 0.59, 0.553)], 0.006, 12, 6), m.redPlastic, 'hoodRelease');

  // -- ignition lock on the right of the steering column ----------------------
  const home = vec(0.31, 0.764, 0.37);
  const axis = vec(-0.42, 0.18, -0.89).normalize();
  const lock = group('car.ignition', home.x, home.y, home.z);
  lock.quaternion.setFromUnitVectors(vec(0, 0, 1), axis);
  root.add(lock);
  const along = (g: THREE.BufferGeometry, z: number): THREE.BufferGeometry => g.rotateX(Math.PI / 2).translate(0, 0, z);
  add(lock, along(new THREE.CylinderGeometry(0.019, 0.021, 0.045, 28), -0.012), m.blackPlastic, 'lockHousing');
  add(lock, new THREE.TorusGeometry(0.0155, 0.0028, 10, 32).translate(0, 0, 0.012), m.chrome, 'lockRing');
  const key = group('ignitionKey', 0, 0, 0.012);
  lock.add(key);
  const kb = new Batch();
  kb.add(m.steel, along(new THREE.CylinderGeometry(0.0055, 0.0055, 0.016, 14), 0.006));
  kb.add(m.blackPlastic, rbox(0.012, 0.034, 0.046, 0.005).translate(0, 0, 0.036));
  kb.add(m.chrome, rbox(0.0135, 0.003, 0.034, 0.001).translate(0, 0, 0.036));
  kb.into(key, 'ignitionKey');
  const emblem = new THREE.Mesh(new THREE.CircleGeometry(0.007, 24), new THREE.MeshStandardMaterial({ color: 0x1b3f8a, roughness: 0.3, metalness: 0.4 }));
  emblem.rotation.y = -Math.PI / 2;
  emblem.position.set(-0.0063, 0, 0.044);
  key.add(emblem);

  // -- instrument cluster ----------------------------------------------------
  const dials = canvasTexture(512, 160, (c, w, h) => {
    c.fillStyle = '#05070a';
    c.fillRect(0, 0, w, h);
    c.textAlign = 'center';
    for (const [cx, label] of [
      [104, '1/min'],
      [408, 'km/h'],
    ] as const) {
      c.strokeStyle = '#e8edf5';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(cx, 84, 66, Math.PI * 0.75, Math.PI * 2.25);
      c.stroke();
      for (let i = 0; i <= 12; i++) {
        const a = Math.PI * (0.75 + (i / 12) * 1.5);
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * 54, 84 + Math.sin(a) * 54);
        c.lineTo(cx + Math.cos(a) * 66, 84 + Math.sin(a) * 66);
        c.stroke();
      }
      c.fillStyle = '#e8edf5';
      c.font = '600 18px Arial, sans-serif';
      c.fillText(label, cx, 128);
      c.strokeStyle = '#d6342c';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(cx, 84);
      c.lineTo(cx - 40, 118);
      c.stroke();
    }
    c.fillStyle = '#9fc6ff';
    c.font = '700 26px Arial, sans-serif';
    c.fillText('0.0 km', w / 2, 66);
    c.fillStyle = '#f0a21a';
    c.beginPath();
    c.arc(w / 2 - 40, 118, 9, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#d6342c';
    c.beginPath();
    c.arc(w / 2 + 40, 118, 9, 0, Math.PI * 2);
    c.fill();
  });
  const cluster = new THREE.MeshStandardMaterial({
    color: 0x2a2e35,
    map: dials,
    emissive: 0xffffff,
    emissiveMap: dials,
    emissiveIntensity: 0,
    roughness: 0.2,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.056), cluster);
  screen.rotation.y = Math.PI;
  screen.position.set(0.37, 0.945, 0.4785);
  root.add(screen);

  let keyOn = false;
  let running = false;
  const light = (): void => {
    cluster.emissiveIntensity = running ? 1.1 : keyOn ? 0.55 : 0;
  };

  return {
    parts: [
      {
        id: 'car.diagPort',
        object: port,
        // a socket does not move; the tester is plugged in by the game
        pose() {},
        hideWhenRemoved: false,
        anchor: vec(0, 0, -0.01),
        view: view(0.18, 0.1, -0.98, 0.45),
      },
      {
        id: 'car.ignition',
        object: lock,
        pose(t) {
          key.rotation.z = -Math.PI * 0.38 * span(t, 0, 1);
          keyOn = t > 0.5;
          light();
        },
        hideWhenRemoved: false,
        anchor: vec(0, 0, 0.05),
        // from the right of the wheel rim, otherwise a spoke covers the lock
        view: view(-0.76, 0.3, -0.58, 0.45),
      },
    ],
    setRunning(on) {
      running = on;
      // the procedure only 'uses' the lock, so the key follows the engine
      key.rotation.z = on ? -Math.PI * 0.38 : 0;
      light();
    },
  };
}
