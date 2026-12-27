/**
 * Parts in the engine bay: hood, engine cover, battery clamp, coolant expansion tank with its cap
 * and the vacuum filler, washer filler neck.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { PartHandle } from '../../core/types';
import { BATTERY } from './bay';
import { buildHood, buildScuttleInfill } from './body';
export { engineCoverPart } from './engine-trim';
import type { CarMaterials } from './materials';
import { group, Hose, span, view } from './part-util';
import { topY } from './shape';
import { add, Batch, canvasTexture, rod, tubeGeo, vec } from './util';

const rbox = (w: number, h: number, d: number, r: number): THREE.BufferGeometry => new RoundedBoxGeometry(w, h, d, 2, r);
const cyl = (r0: number, r1: number, h: number, n = 24): THREE.BufferGeometry => new THREE.CylinderGeometry(r0, r1, h, n);

// ---------------------------------------------------------------------------
// Hood
// ---------------------------------------------------------------------------

const HINGE = vec(0, 0.99, 0.9);
const HOOD_OPEN = THREE.MathUtils.degToRad(60);

export function hoodPart(m: CarMaterials, root: THREE.Group): PartHandle {
  const pivot = group('car.hood', HINGE.x, HINGE.y, HINGE.z);
  const panel = buildHood(m);
  panel.position.copy(HINGE).negate();
  pivot.add(panel);
  root.add(pivot);

  // A gas spring pivots on the side rail behind the support beam.
  const foot = vec(0.726, 0.884, 0.991);
  const eyeClosed = vec(0.693, topY(0.693, 1.541) - 0.024, 1.541).sub(HINGE);
  const rodGroup = group('car.hood.strut');
  const bar = add(rodGroup, cyl(0.0048, 0.0048, 1, 12), m.machined, 'hoodPiston');
  const barrel = add(rodGroup, cyl(0.011, 0.011, 0.406, 16), m.blackPlastic, 'hoodGasSpring');
  const seal = add(rodGroup, cyl(0.0118, 0.012, 0.009, 16), m.greyPlastic, 'strutCollar');
  const socket = add(rodGroup, new THREE.SphereGeometry(0.013, 12, 8), m.blackPlastic, 'movingSocket');
  add(rodGroup, new THREE.SphereGeometry(0.012, 12, 8).translate(foot.x, foot.y, foot.z), m.blackPlastic, 'fixedSocket');
  const rail = vec(0.788, topY(0.788, foot.z) - 0.057, foot.z);
  add(rodGroup, rod(foot, vec(rail.x, foot.y - 0.013, foot.z), 0.009, 10), m.zinc, 'strutStud');
  add(rodGroup, rbox(0.018, rail.y - foot.y + 0.026, 0.041, 0.005)
    .translate(rail.x, (rail.y + foot.y) / 2 - 0.013, rail.z), m.innerPaint, 'strutMount');
  add(pivot, rod(eyeClosed, eyeClosed.clone().add(vec(0.031, 0.012, 0)), 0.009, 10), m.zinc, 'hoodStud');
  root.add(rodGroup);
  const axis = vec(1, 0, 0);
  const up = vec(0, 1, 0);
  const infill = buildScuttleInfill(m);
  root.add(infill);

  const pose = (t: number): void => {
    infill.visible = t < 0.02;
    const angle = -HOOD_OPEN * t;
    pivot.rotation.x = angle;
    const eye = eyeClosed.clone().applyAxisAngle(axis, angle).add(HINGE);
    const dir = eye.clone().sub(foot);
    const length = dir.length();
    dir.normalize();
    socket.position.copy(eye);
    const exposed = Math.max(0, length - 0.401);
    bar.scale.y = exposed;
    bar.position.copy(foot).addScaledVector(dir, exposed * 0.5);
    bar.quaternion.setFromUnitVectors(up, dir);
    barrel.position.copy(eye).addScaledVector(dir, -0.203);
    barrel.quaternion.copy(bar.quaternion);
    seal.position.copy(eye).addScaledVector(dir, -0.404);
    seal.quaternion.copy(bar.quaternion);
  };

  return {
    id: 'car.hood',
    object: pivot,
    pose,
    hideWhenRemoved: false,
    anchor: vec(0, topY(0, 2.08), 2.08).sub(HINGE),
    view: view(-0.35, 0.5, 0.79, 2.5),
  };
}

// ---------------------------------------------------------------------------
// Battery negative clamp
// ---------------------------------------------------------------------------

export function batteryClampPart(m: CarMaterials, root: THREE.Group): PartHandle {
  const post = BATTERY.negative;
  const ground = vec(0.6, 0.763, 0.915);
  const aside = vec(0.614, 0.888, 0.997);
  const part = group('car.batteryClamp');
  const clamp = group('batteryClamp.head');
  part.add(clamp);
  root.add(part);

  const batch = new Batch();
  // split ring around the post with its clamping ears and nut
  const ring = new THREE.TorusGeometry(0.0135, 0.0052, 10, 28, Math.PI * 1.86);
  ring.rotateX(Math.PI / 2).rotateY(-0.22);
  batch.add(m.zinc, ring.translate(0, 0.008, 0));
  for (const s of [1, -1]) batch.add(m.zinc, rbox(0.016, 0.011, 0.005, 0.0015).translate(-0.022, 0.008, s * 0.006));
  batch.add(m.darkSteel, cyl(0.0025, 0.0025, 0.026, 10).rotateX(Math.PI / 2).translate(-0.025, 0.008, 0));
  batch.add(m.steel, cyl(0.0068, 0.0068, 0.006, 6).rotateX(Math.PI / 2).translate(-0.025, 0.008, 0.0125));
  batch.add(m.blackPlastic, rbox(0.03, 0.016, 0.024, 0.006).translate(0.019, 0.008, -0.006));
  batch.into(clamp, 'batteryClamp');
  const minus = canvasTexture(64, 64, (c) => {
    c.fillStyle = '#17191d';
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = '#f2f4f6';
    c.fillRect(10, 27, 44, 10);
  });
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 0.018), new THREE.MeshStandardMaterial({ map: minus }));
  tag.rotation.x = -Math.PI / 2;
  tag.position.set(0.021, 0.0165, -0.006);
  clamp.add(tag);

  const cable = new Hose(part, m.hose, 0.0095, 30);
  add(part, new THREE.TorusGeometry(0.012, 0.0045, 8, 18).rotateY(Math.PI / 2).translate(ground.x + 0.006, ground.y, ground.z), m.zinc, 'groundEye');

  const anchor = post.clone();
  const pose = (t: number): void => {
    const lift = span(t, 0, 0.4);
    const move = span(t, 0.35, 1);
    clamp.position.copy(post);
    clamp.position.y += 0.05 * lift;
    clamp.position.lerp(aside, move);
    clamp.rotation.set(0, -1.2 * move, 0.35 * move);
    anchor.copy(clamp.position).add(vec(0, 0.012, 0));
    const lug = vec(0.03, 0.008, -0.01).applyEuler(clamp.rotation).add(clamp.position);
    cable.set([
      lug,
      vec(lug.x + 0.035, lug.y + 0.012, lug.z - 0.02),
      vec(0.635, 0.85, 0.9),
      vec(ground.x + 0.02, ground.y + 0.012, ground.z),
    ]);
  };

  return {
    id: 'car.batteryClamp',
    object: part,
    pose,
    hideWhenRemoved: false,
    anchor,
    view: view(-0.15, 0.82, 0.55, 0.75),
  };
}

// ---------------------------------------------------------------------------
// Coolant expansion tank, cap, vacuum filler
// ---------------------------------------------------------------------------

export interface CoolantSystem {
  parts: PartHandle[];
  setFlow(on: boolean): void;
  update(dt: number): void;
}

const TANK = vec(-0.535, 0.839, 1.052);

export function coolantTankParts(m: CarMaterials, root: THREE.Group): CoolantSystem {
  const tank = group('car.coolantTank', TANK.x, TANK.y, TANK.z);
  root.add(tank);

  const shellMaterial = m.tankPlastic.clone();
  shellMaterial.opacity = 0.69;
  shellMaterial.roughness = 0.47;
  // Welded, oblate reservoir with its level sender on the rear shoulder.
  add(tank, new THREE.SphereGeometry(1, 40, 24).scale(0.085, 0.06, 0.083), shellMaterial, 'tankShell');
  const fluid = new THREE.LatheGeometry(
    Array.from({ length: 14 }, (_, i) => new THREE.Vector2(i === 13 ? 0 : 0.082, (i - 12) * 0.005)), 32,
  );
  const liquid = add(tank, fluid, m.coolant, 'tankCoolant');
  liquid.castShadow = false;
  const batch = new Batch();
  batch.add(m.whiteish, new THREE.TorusGeometry(0.086, 0.0035, 6, 40).rotateX(Math.PI / 2).scale(1, 1, 0.977));
  for (const x of [-0.092, 0.092]) batch.add(m.whiteish, rbox(0.022, 0.008, 0.034, 0.003).translate(x, -0.004, 0));
  batch.add(m.whiteish, cyl(0.025, 0.029, 0.02, 24).translate(0, 0.058, 0));
  for (let i = 0; i < 3; i++) batch.add(m.whiteish, new THREE.TorusGeometry(0.0255, 0.0018, 6, 28).rotateX(Math.PI / 2).translate(0, 0.056 + i * 0.005, 0));
  // Main outlet, small return line and the two locking ears on the rear edge.
  batch.add(m.whiteish, cyl(0.011, 0.012, 0.033, 14).rotateZ(-Math.PI / 2).translate(0.071, -0.023, 0.035));
  batch.add(m.whiteish, cyl(0.006, 0.007, 0.033, 12).rotateX(-Math.PI / 2).translate(-0.048, 0.031, -0.066));
  for (const x of [-0.053, 0.053]) {
    batch.add(m.whiteish, rbox(0.021, 0.026, 0.025, 0.004).translate(x, 0.006, -0.061));
    batch.add(m.whiteish, new THREE.TorusGeometry(0.01, 0.0033, 5, 14).translate(x, 0.022, -0.066));
  }
  // Level sensor socket at the bulkhead side. The harness stays on the car.
  batch.add(m.whiteish, rbox(0.032, 0.039, 0.024, 0.006).translate(0, 0.047, -0.059));
  batch.add(m.greyPlastic, rbox(0.025, 0.015, 0.018, 0.003).translate(0, 0.069, -0.059));
  for (const x of [-0.006, 0.006]) batch.add(m.brass, new THREE.BoxGeometry(0.003, 0.009, 0.002).translate(x, 0.08, -0.059));
  batch.into(tank, 'tankDetails');
  const marks = canvasTexture(128, 128, (c) => {
    c.clearRect(0, 0, 128, 128);
    c.fillStyle = '#23272e';
    c.font = '700 24px Arial, sans-serif';
    c.textAlign = 'left';
    for (const [text, y] of [
      ['MAX', 40],
      ['MIN', 92],
    ] as const) {
      c.fillRect(8, y - 3, 56, 5);
      c.fillText(text, 70, y + 7);
    }
  });
  const scale = new THREE.Mesh(
    new THREE.PlaneGeometry(0.07, 0.07, 10, 10),
    new THREE.MeshBasicMaterial({ map: marks, transparent: true, depthWrite: false }),
  );
  // Wrap the scale onto the curved front rather than floating a square label beside it.
  const marksPosition = scale.geometry.getAttribute('position');
  for (let i = 0; i < marksPosition.count; i++) {
    const x = marksPosition.getX(i);
    const y = marksPosition.getY(i);
    marksPosition.setZ(i, 0.0838 * Math.sqrt(1 - (x / 0.085) ** 2 - (y / 0.06) ** 2));
  }
  scale.rotation.y = -0.52;
  tank.add(scale);

  // static clips of the tank on the body
  const clips = new Batch();
  for (const x of [-0.092, 0.092]) clips.add(m.bayBlack, new THREE.BoxGeometry(0.015, 0.057, 0.035).translate(TANK.x + x, TANK.y - 0.036, TANK.z - 0.009));
  clips.add(m.bayBlack, new THREE.BoxGeometry(0.2, 0.012, 0.025).translate(TANK.x, TANK.y - 0.067, TANK.z - 0.029));
  clips.add(m.bayBlack, new THREE.BoxGeometry(0.03, 0.012, 0.228).translate(TANK.x, TANK.y - 0.067, TANK.z - 0.138));
  clips.into(root, 'tankHolder');

  const plug = group('car.coolantTankPlug');
  root.add(plug);
  const plugSeat = TANK.clone().add(vec(0, 0.075, -0.059));
  const plugPark = vec(-0.607, 0.9, 0.938);
  const plugBody = new Batch();
  plugBody.add(m.blackPlastic, rbox(0.031, 0.026, 0.022, 0.005).translate(0, 0.007, 0));
  plugBody.add(m.greyPlastic, rbox(0.013, 0.021, 0.006, 0.002).translate(0, 0.011, 0.012));
  plugBody.add(m.redPlastic, new THREE.BoxGeometry(0.009, 0.003, 0.006).translate(0, 0.021, 0.012));
  plugBody.into(plug, 'coolantLevelPlug');
  const wire = new Hose(root, m.blackTrim, 0.0045, 18);
  wire.mesh.name = 'levelSenderWire';
  const posePlug = (t: number): void => {
    const sweep = span(t, 0.4, 1);
    plug.position.copy(plugSeat).lerp(plugPark, sweep);
    plug.position.y += 0.039 * span(t, 0, 0.4) * (1 - sweep);
    plug.rotation.x = -1.05 * sweep;
    const start = vec(0, 0.019, 0).applyEuler(plug.rotation).add(plug.position);
    wire.set([
      start, start.clone().add(vec(0, 0.013, -0.014)),
      vec(-0.59, 0.923, 0.905), vec(-0.561, 0.882, 0.823),
    ]);
  };

  const feed = new Hose(root, m.hose, 0.0125, 32);
  const vent = new Hose(root, m.hose, 0.0065, 36);

  feed.mesh.name = 'expansionOutlet';
  vent.mesh.name = 'expansionVent';
  const asidePosition = vec(-0.151, 0.974, 1.148);
  const tankAnchor = vec(-0.02, 0.052, 0.05);
  const poseTank = (t: number): void => {
    const k = span(t, 0, 1);
    const sweep = span(t, 0.32, 1);
    tank.position.copy(TANK).lerp(asidePosition, sweep);
    tank.position.z += (0.039 * span(t, 0, 0.24) + 0.03 * span(t, 0.29, 0.53)) * (1 - sweep);
    tank.position.y += 0.137 * span(t, 0.06, 0.32) * (1 - sweep) + 0.05 * Math.sin(Math.PI * sweep) + 0.019 * span(t, 0.3, 0.435) * (1 - sweep);
    tank.rotation.set(0.05 * k, 0.23 * Math.sin(Math.PI * t) - 0.35 * sweep, -0.08 * k);
    tank.updateMatrix();
    const a = vec(0.085, -0.023, 0.035).applyMatrix4(tank.matrix);
    const b = vec(-0.048, 0.031, -0.08).applyMatrix4(tank.matrix);
    feed.set([
      a,
      a.clone().add(vec(0.023, -0.009, -0.008)),
      vec(-0.346 + 0.278 * sweep, 0.78 + 0.064 * k, 0.985 + 0.074 * sweep),
      vec(-0.27, 0.72 + 0.06 * k, 0.9),
      vec(-0.126, 0.66, 0.882),
    ]);
    vent.set([
      b,
      b.clone().add(vec(-0.007, -0.034, -0.008)),
      vec(b.x - 0.003, Math.min(0.945, b.y - 0.056), b.z - 0.015),
      vec(-0.475 + 0.2 * sweep, 0.913, 0.897),
      vec(-0.27, 0.925, 0.836),
      vec(-0.14, 0.885, 0.83),
    ]);
  };

  // -- cap -------------------------------------------------------------------
  const cap = group('car.coolantCap', 0, 0.078, 0);
  tank.add(cap);
  const capBody = new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.45, metalness: 0.05 });
  const capBatch = new Batch();
  capBatch.add(capBody, cyl(0.034, 0.036, 0.02, 32).translate(0, 0, 0));
  capBatch.add(capBody, cyl(0.026, 0.033, 0.006, 32).translate(0, 0.013, 0));
  capBatch.add(capBody, rbox(0.012, 0.015, 0.068, 0.005).translate(0, 0.018, 0));
  capBatch.add(m.greyPlastic, rbox(0.004, 0.003, 0.056, 0.001).translate(0, 0.025, 0));
  capBatch.into(cap, 'coolantCap');
  const warning = canvasTexture(128, 128, (c) => {
    c.strokeStyle = '#e0cf8b';
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(64, 15);
    c.lineTo(116, 107);
    c.lineTo(12, 107);
    c.closePath();
    c.stroke();
    c.fillStyle = '#e0cf8b';
    c.fillRect(59, 46, 10, 28);
    c.fillRect(59, 80, 10, 10);
  });
  const sticker = new THREE.Mesh(new THREE.CircleGeometry(0.009, 20), new THREE.MeshStandardMaterial({ map: warning, alphaTest: 0.3, roughness: 0.4 }));
  sticker.rotation.x = -Math.PI / 2;
  sticker.position.set(-0.016, 0.0162, 0);
  cap.add(sticker);

  // -- vacuum filler (VAS 6096 style) ---------------------------------------
  const filler = group('car.vacuumFiller', 0, 0.062, 0);
  tank.add(filler);
  const fb = new Batch();
  fb.add(m.blackPlastic, cyl(0.036, 0.04, 0.026, 28).translate(0, 0.008, 0));
  fb.add(m.rubber, cyl(0.043, 0.043, 0.006, 28).translate(0, -0.002, 0));
  fb.add(m.aluminium, cyl(0.014, 0.014, 0.05, 18).translate(0, 0.045, 0));
  fb.add(m.aluminium, rbox(0.044, 0.036, 0.036, 0.008).translate(0, 0.082, 0));
  // venturi nozzle with silencer, air inlet with valve lever, filling hose
  fb.add(m.aluminium, cyl(0.011, 0.011, 0.07, 16).rotateZ(Math.PI / 2).translate(0.052, 0.082, 0));
  fb.add(m.darkSteel, cyl(0.017, 0.017, 0.04, 20).rotateZ(Math.PI / 2).translate(0.102, 0.082, 0));
  fb.add(m.brass, cyl(0.009, 0.009, 0.036, 6).rotateZ(Math.PI / 2).translate(-0.039, 0.082, 0));
  fb.add(m.redPlastic, rbox(0.012, 0.008, 0.052, 0.003).translate(-0.04, 0.097, 0.016));
  fb.add(m.brass, cyl(0.007, 0.007, 0.012, 12).translate(-0.04, 0.09, 0));
  fb.add(m.bluePlastic, tubeGeo([vec(-0.057, 0.082, 0), vec(-0.1, 0.09, -0.004), vec(-0.135, 0.06, -0.03), vec(-0.14, 0.0, -0.07)], 0.007, 24, 8));
  fb.add(m.whiteish, tubeGeo([vec(0, 0.082, -0.018), vec(0.01, 0.09, -0.06), vec(0.05, 0.05, -0.1), vec(0.09, -0.04, -0.09)], 0.0075, 24, 8));
  fb.add(m.steel, cyl(0.006, 0.006, 0.03, 10).translate(0, 0.11, 0));
  fb.add(m.steel, cyl(0.036, 0.036, 0.022, 32).rotateX(Math.PI / 2).translate(0, 0.152, 0));
  fb.into(filler, 'vacuumFiller');
  const dial = canvasTexture(256, 256, (c) => {
    c.fillStyle = '#f4f5f6';
    c.beginPath();
    c.arc(128, 128, 128, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#17191d';
    c.fillStyle = '#17191d';
    c.font = '700 28px Arial, sans-serif';
    c.textAlign = 'center';
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (0.75 + (i / 10) * 1.5);
      c.lineWidth = i % 5 === 0 ? 7 : 4;
      c.beginPath();
      c.moveTo(128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96);
      c.lineTo(128 + Math.cos(a) * 118, 128 + Math.sin(a) * 118);
      c.stroke();
    }
    c.fillText('bar', 128, 178);
    c.fillText('0', 62, 196);
    c.fillText('-1', 194, 196);
    c.fillStyle = '#b32420';
    c.save();
    c.translate(128, 128);
    c.rotate(Math.PI * 0.3);
    c.beginPath();
    c.moveTo(-6, 12);
    c.lineTo(0, -92);
    c.lineTo(6, 12);
    c.fill();
    c.restore();
  });
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.032, 36), new THREE.MeshStandardMaterial({ map: dial, roughness: 0.25 }));
  face.position.set(0, 0.152, 0.0115);
  filler.add(face);

  // -- fill level ------------------------------------------------------------
  let level = 0.6;
  let drained = false;
  let flowing = false;
  // The game also calls pose(0) to preview where a removed part goes. Only a fitting that was
  // animated (passed through values between 1 and 0) counts as really done.
  let capT = 0;
  let fillerT = 0;
  let fillerUsed = false;
  const fitted = (before: number, t: number): boolean => t === 0 && before > 0 && before < 1;
  const applyLevel = (): void => {
    // A flat meniscus and curved lower shell. Each lathe strip has 13 rows plus a centre point.
    const positions = fluid.getAttribute('position');
    for (let col = 0; col <= 32; col++) {
      const angle = col * Math.PI / 16;
      for (let row = 0; row <= 13; row++) {
        const unit = -1 + Math.min(row, 12) / 12 * 2 * level;
        const radius = row === 13 ? 0 : Math.sqrt(Math.max(0, 1 - unit * unit));
        positions.setXYZ(col * 14 + row, 0.082 * radius * Math.sin(angle), 0.057 * unit, 0.08 * radius * Math.cos(angle));
      }
    }
    positions.needsUpdate = true;
    fluid.computeVertexNormals();
    fluid.computeBoundingSphere();
  };
  applyLevel();

  return {
    parts: [
      {
        id: 'car.coolantTankPlug',
        object: plug,
        pose: posePlug,
        hideWhenRemoved: false,
        anchor: vec(0, 0.016, 0.012),
        view: view(-0.2, 1, 0.75, 0.49),
      },
      {
        id: 'car.coolantTank',
        object: tank,
        pose: poseTank,
        hideWhenRemoved: false,
        anchor: tankAnchor,
        view: view(-0.45, 0.8, 0.45, 0.85),
      },
      {
        id: 'car.coolantCap',
        object: cap,
        pose(t) {
          cap.position.set(0, 0.078 + 0.012 * span(t, 0, 0.6) + 0.08 * span(t, 0.55, 1), 0);
          cap.rotation.y = span(t, 0, 0.65) * Math.PI * 3;
          // topped up and closed counts as filled
          if (fitted(capT, t) && !flowing) drained = false;
          capT = t;
        },
        anchor: vec(0, 0.018, 0),
        view: view(-0.4, 0.84, 0.4, 0.65),
      },
      {
        id: 'car.vacuumFiller',
        object: filler,
        pose(t) {
          filler.position.set(0, 0.062 + 0.18 * t, 0);
          if (fitted(fillerT, t)) fillerUsed = true;
          // the coolant is in once the tool comes off again
          else if (fillerUsed && t > 0) {
            fillerUsed = false;
            if (!flowing) drained = false;
          }
          fillerT = t;
        },
        anchor: vec(0, 0.13, 0.012),
        view: view(-0.3, 0.55, 0.78, 0.75),
      },
    ],
    setFlow(on) {
      flowing = on;
      if (on) drained = true;
    },
    update(dt) {
      const target = flowing || drained ? 0.04 : 0.6;
      if (Math.abs(target - level) < 1e-4) return;
      level += Math.sign(target - level) * Math.min(Math.abs(target - level), dt * 0.18);
      applyLevel();
    },
  };
}

// ---------------------------------------------------------------------------
// Washer filler neck
// ---------------------------------------------------------------------------

export function washerNeckPart(m: CarMaterials, root: THREE.Group): PartHandle {
  const home = vec(-0.635, 0.808, 1.739);
  const neck = group('car.washerNeck', home.x, home.y, home.z);
  root.add(neck);
  const tube = [vec(-0.017, -0.185, 0.002), vec(-0.017, -0.12, 0.002), vec(-0.004, -0.05, 0.001), vec(0, 0, 0)];
  add(neck, tubeGeo(tube, 0.017, 24, 14), m.blackPlastic, 'washerTube');
  const batch = new Batch();
  for (let i = 0; i < 5; i++) {
    const p = new THREE.CatmullRomCurve3(tube, false, 'centripetal').getPointAt(0.2 + i * 0.1);
    batch.add(m.blackPlastic, new THREE.TorusGeometry(0.0175, 0.0022, 6, 18).rotateX(Math.PI / 2 + 0.25).translate(p.x, p.y, p.z));
  }
  batch.add(m.bluePlastic, cyl(0.027, 0.027, 0.018, 28).translate(0, 0.008, 0));
  batch.add(m.bluePlastic, cyl(0.022, 0.027, 0.006, 28).translate(0, 0.02, 0));
  batch.add(m.bluePlastic, rbox(0.016, 0.008, 0.022, 0.003).translate(-0.027, 0.014, 0));
  batch.into(neck, 'washerNeck');
  const symbol = canvasTexture(128, 128, (c) => {
    c.fillStyle = '#1c57b8';
    c.fillRect(0, 0, 128, 128);
    c.strokeStyle = '#ffffff';
    c.lineWidth = 7;
    // windscreen with spray
    c.beginPath();
    c.moveTo(24, 92);
    c.quadraticCurveTo(64, 68, 104, 92);
    c.moveTo(24, 92);
    c.lineTo(34, 44);
    c.quadraticCurveTo(64, 28, 94, 44);
    c.lineTo(104, 92);
    c.stroke();
    for (const dx of [-18, 0, 18]) {
      c.beginPath();
      c.moveTo(64, 82);
      c.lineTo(64 + dx, 52);
      c.stroke();
    }
  });
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.02, 28), new THREE.MeshStandardMaterial({ map: symbol, roughness: 0.4 }));
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.0233;
  neck.add(top);
  // grommet in the reservoir stays on the car
  add(root, new THREE.TorusGeometry(0.019, 0.006, 8, 20).rotateX(Math.PI / 2).translate(home.x - 0.017, home.y - 0.182, home.z + 0.002), m.rubber, 'washerGrommet');
  add(root, rod(vec(-0.652, 0.57, 1.741), vec(home.x - 0.017, home.y - 0.19, home.z + 0.002), 0.016), m.blackPlastic, 'washerStub');

  return {
    id: 'car.washerNeck',
    object: neck,
    pose(t) {
      neck.position.copy(home);
      neck.position.y += 0.25 * span(t, 0, 0.79);
      neck.position.x += 0.073 * span(t, 0.67, 1);
      neck.rotation.z = -0.18 * span(t, 0.76, 1);
    },
    anchor: vec(0, 0.024, 0),
    view: view(-0.25, 0.8, 0.55, 0.65),
  };
}
