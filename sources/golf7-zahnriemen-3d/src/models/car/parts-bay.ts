/**
 * Parts in the engine bay: hood, engine cover, battery clamp, coolant expansion tank with its cap
 * and the vacuum filler, washer filler neck.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { PartHandle } from '../../core/types';
import { BATTERY } from './bay';
import { buildHood, buildScuttleInfill } from './body';
import { badge } from './details';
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

  // prop rod on the driver side: lies on the slam panel until the hood is up
  const foot = vec(0.705, 0.765, 1.72);
  const eyeClosed = vec(0.69, topY(0.69, 1.6) - 0.016, 1.6).sub(HINGE);
  const rodGroup = group('car.hood.prop');
  const bar = add(rodGroup, cyl(0.0065, 0.0065, 1, 10), m.zinc, 'propRod');
  const grip = add(rodGroup, cyl(0.011, 0.011, 0.09, 12), m.blackPlastic, 'propGrip');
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
    rodGroup.visible = t > 0.55;
    // the rod swings up from the slam panel while the hood rises
    const flat = vec(-0.2, 0.04, 0.98).normalize();
    const now = flat.lerp(dir, span(t, 0.55, 1)).normalize();
    bar.scale.y = length;
    bar.position.copy(foot).addScaledVector(now, length / 2);
    bar.quaternion.setFromUnitVectors(up, now);
    grip.position.copy(foot).addScaledVector(now, length * 0.3);
    grip.quaternion.copy(bar.quaternion);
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
// Engine cover
// ---------------------------------------------------------------------------

/** Height of the cover's top face; it falls toward the nose like the hood above it. */
const coverTop = (z: number): number => 0.956 - (z - 1.19) * 0.1;

const COVER_OUTLINE: [number, number][] = [
  [-0.43, 1.235],
  [-0.4, 1.192],
  [-0.09, 1.19],
  [0.02, 1.218],
  [0.036, 1.26],
  [0.036, 1.455],
  [0.0, 1.49],
  [-0.3, 1.492],
  [-0.34, 1.468],
  [-0.43, 1.462],
];
const OIL = { x: -0.254, z: 1.262, r: 0.044 };

function coverPlate(inset: number, thickness: number, bevel: number): THREE.BufferGeometry {
  const cx = -0.197;
  const cz = 1.34;
  const shape = new THREE.Shape(
    COVER_OUTLINE.map(([x, z]) => new THREE.Vector2(x - Math.sign(x - cx) * inset, -(z - Math.sign(z - cz) * inset))),
  );
  const hole = new THREE.Path();
  hole.absarc(OIL.x, -OIL.z, OIL.r + inset * 0.3, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments: 14,
  });
  // shape plane becomes the x/z plane, extrusion goes up
  g.rotateX(-Math.PI / 2);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - thickness - bevel + coverTop(p.getZ(i)));
  g.computeVertexNormals();
  return g;
}

export function engineCoverPart(m: CarMaterials, root: THREE.Group): PartHandle {
  const home = vec(-0.2, 0.925, 1.34);
  const cover = group('car.engineCover', home.x, home.y, home.z);
  const content = group('engineCover.mesh');
  content.position.copy(home).negate();
  cover.add(content);
  root.add(cover);

  const shell = new THREE.MeshStandardMaterial({ color: 0x1f2125, roughness: 0.55, metalness: 0.1 });
  const panel = new THREE.MeshStandardMaterial({ color: 0x3a3e45, roughness: 0.42, metalness: 0.25 });
  add(content, coverPlate(0, 0.002, 0.0035), shell, 'coverShell');
  const batch = new Batch();
  const slope = Math.atan(0.1);
  const raised = (w: number, h: number, d: number, x: number, z: number, lift: number): THREE.BufferGeometry =>
    rbox(w, h, d, Math.min(h, w, d) * 0.45)
      .rotateX(slope)
      .translate(x, coverTop(z) + lift, z);
  batch.add(panel, raised(0.17, 0.006, 0.25, -0.092, 1.343, -0.0012));
  for (let i = 0; i < 4; i++) batch.add(shell, raised(0.012, 0.005, 0.18, -0.385 + i * 0.024, 1.375, 0));
  batch.add(shell, raised(0.38, 0.005, 0.012, -0.2, 1.464, 0));
  // skirt around the edge, down over the injectors' flanks
  for (let i = 0; i < COVER_OUTLINE.length; i++) {
    const [ax, az] = COVER_OUTLINE[i];
    const [bx, bz] = COVER_OUTLINE[(i + 1) % COVER_OUTLINE.length];
    const len = Math.hypot(bx - ax, bz - az);
    const g = new THREE.BoxGeometry(len + 0.003, 0.03, 0.004);
    g.rotateY(Math.atan2(-(bz - az), bx - ax)).translate((ax + bx) / 2, 0, (az + bz) / 2);
    const p = g.getAttribute('position');
    for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) + coverTop(p.getZ(k)) - 0.019);
    batch.add(shell, g);
  }
  batch.into(content, 'engineCover');

  const lettering = canvasTexture(512, 192, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#d4d9df';
    c.font = 'italic 900 126px Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('TDI', w / 2, h / 2);
    c.fillStyle = '#c22a2a';
    c.fillRect(w * 0.68, h * 0.84, w * 0.18, 12);
  });
  const text = new THREE.Mesh(
    new THREE.PlaneGeometry(0.13, 0.05),
    new THREE.MeshStandardMaterial({ map: lettering, transparent: true, roughness: 0.35, metalness: 0.5 }),
  );
  text.rotation.x = -Math.PI / 2 + slope;
  text.position.set(-0.092, coverTop(1.385) + 0.0022, 1.385);
  content.add(text);
  const logo = badge(m, 0.03);
  logo.rotation.x = -Math.PI / 2 + slope;
  logo.position.set(-0.092, coverTop(1.285) + 0.003, 1.285);
  content.add(logo);

  return {
    id: 'car.engineCover',
    object: cover,
    pose(t) {
      cover.position.copy(home);
      cover.position.y += 0.17 * span(t, 0, 0.55) + 0.06 * span(t, 0.5, 1);
      cover.position.x += 0.4 * span(t, 0.45, 1);
      cover.rotation.z = -0.25 * span(t, 0.45, 1);
    },
    anchor: vec(0.108, coverTop(1.35) - home.y + 0.004, 0.01),
    view: view(-0.35, 0.86, 0.36, 1.15),
  };
}

// ---------------------------------------------------------------------------
// Battery negative clamp
// ---------------------------------------------------------------------------

export function batteryClampPart(m: CarMaterials, root: THREE.Group): PartHandle {
  const post = BATTERY.negative;
  const ground = vec(0.6, 0.763, 0.915);
  const aside = vec(0.625, 0.888, 1.04);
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

const TANK = vec(-0.45, 0.857, 0.945);

export function coolantTankParts(m: CarMaterials, root: THREE.Group): CoolantSystem {
  const tank = group('car.coolantTank', TANK.x, TANK.y, TANK.z);
  root.add(tank);

  const shellMaterial = m.tankPlastic.clone();
  shellMaterial.opacity = 0.5;
  add(tank, rbox(0.17, 0.1, 0.136, 0.036), shellMaterial, 'tankShell');
  const liquid = add(tank, rbox(0.158, 0.088, 0.124, 0.03), m.coolant, 'tankCoolant');
  liquid.castShadow = false;
  const batch = new Batch();
  // seam of the two halves, mounting lugs, neck
  batch.add(m.whiteish, rbox(0.176, 0.006, 0.142, 0.0025));
  for (const x of [-0.092, 0.092]) batch.add(m.whiteish, rbox(0.022, 0.008, 0.034, 0.003).translate(x, -0.004, 0));
  batch.add(m.whiteish, cyl(0.025, 0.029, 0.02, 24).translate(0, 0.058, 0));
  for (let i = 0; i < 3; i++) batch.add(m.whiteish, new THREE.TorusGeometry(0.0255, 0.0018, 6, 28).rotateX(Math.PI / 2).translate(0, 0.056 + i * 0.005, 0));
  batch.add(m.whiteish, cyl(0.011, 0.012, 0.026, 14).rotateX(Math.PI / 2).translate(0.042, -0.036, 0.07));
  batch.add(m.whiteish, cyl(0.006, 0.007, 0.022, 12).rotateX(Math.PI / 2).translate(-0.05, 0.034, -0.07));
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
    new THREE.PlaneGeometry(0.07, 0.07),
    new THREE.MeshBasicMaterial({ map: marks, transparent: true, depthWrite: false }),
  );
  scale.rotation.y = -Math.PI / 2;
  scale.position.set(-0.0856, 0.002, 0.005);
  tank.add(scale);

  // static clips of the tank on the body
  const clips = new Batch();
  for (const x of [-0.092, 0.092]) clips.add(m.bayBlack, new THREE.BoxGeometry(0.018, 0.05, 0.03).translate(TANK.x + x, TANK.y - 0.034, TANK.z));
  clips.add(m.bayBlack, new THREE.BoxGeometry(0.2, 0.012, 0.03).translate(TANK.x, TANK.y - 0.062, TANK.z));
  clips.add(m.bayBlack, new THREE.BoxGeometry(0.03, 0.012, 0.13).translate(TANK.x, TANK.y - 0.062, TANK.z - 0.08));
  clips.into(root, 'tankHolder');

  const feed = new Hose(root, m.hose, 0.0125, 32);
  const vent = new Hose(root, m.hose, 0.0065, 36);

  const asidePosition = vec(-0.12, 0.99, 0.905);
  const tankAnchor = vec(-0.02, 0.052, 0.05);
  const poseTank = (t: number): void => {
    const k = span(t, 0, 1);
    tank.position.copy(TANK).lerp(asidePosition, k);
    tank.position.y += 0.07 * Math.sin(Math.PI * k);
    tank.rotation.set(0.05 * k, -0.35 * k, -0.08 * k);
    tank.updateMatrix();
    const a = vec(0.042, -0.036, 0.082).applyMatrix4(tank.matrix);
    const b = vec(-0.05, 0.034, -0.08).applyMatrix4(tank.matrix);
    feed.set([
      a,
      a.clone().add(vec(0.012, -0.008, 0.03)),
      vec(-0.35, 0.79 + 0.12 * k, 0.99 - 0.04 * k),
      vec(-0.27, 0.72 + 0.06 * k, 0.9),
      vec(-0.13, 0.66, 0.84),
    ]);
    vent.set([
      b,
      b.clone().add(vec(0.006, 0.004, -0.028)),
      vec(-0.4 + 0.14 * k, 0.92 + 0.03 * k, 0.838),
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
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    capBatch.add(capBody, new THREE.BoxGeometry(0.007, 0.018, 0.0045).rotateY(-a).translate(Math.cos(a) * 0.0355, 0, Math.sin(a) * 0.0355));
  }
  capBatch.into(cap, 'coolantCap');
  const warning = canvasTexture(128, 128, (c) => {
    c.fillStyle = '#e3b51c';
    c.beginPath();
    c.arc(64, 64, 63, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#17191d';
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(64, 20);
    c.lineTo(108, 98);
    c.lineTo(20, 98);
    c.closePath();
    c.stroke();
    c.fillStyle = '#17191d';
    c.fillRect(59, 46, 10, 28);
    c.fillRect(59, 80, 10, 10);
  });
  const sticker = new THREE.Mesh(new THREE.CircleGeometry(0.022, 28), new THREE.MeshStandardMaterial({ map: warning, roughness: 0.4 }));
  sticker.rotation.x = -Math.PI / 2;
  sticker.position.y = 0.0162;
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
    const h = Math.max(0.04, level);
    liquid.scale.y = h;
    liquid.position.y = -0.044 + (0.088 * h) / 2;
  };
  applyLevel();

  return {
    parts: [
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
  const home = vec(-0.66, 0.8, 1.765);
  const neck = group('car.washerNeck', home.x, home.y, home.z);
  root.add(neck);
  const tube = [vec(-0.03, -0.185, 0.035), vec(-0.026, -0.12, 0.03), vec(-0.004, -0.05, 0.004), vec(0, 0, 0)];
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
  add(root, new THREE.TorusGeometry(0.019, 0.006, 8, 20).rotateX(Math.PI / 2).translate(home.x - 0.03, home.y - 0.182, home.z + 0.035), m.rubber, 'washerGrommet');
  add(root, rod(vec(-0.69, 0.57, 1.81), vec(home.x - 0.03, home.y - 0.19, home.z + 0.035), 0.016), m.blackPlastic, 'washerStub');

  return {
    id: 'car.washerNeck',
    object: neck,
    pose(t) {
      neck.position.copy(home);
      neck.position.y += 0.13 * span(t, 0, 0.7);
      neck.position.x -= 0.12 * span(t, 0.55, 1);
      neck.rotation.z = 0.35 * span(t, 0.55, 1);
    },
    anchor: vec(0, 0.024, 0),
    view: view(-0.25, 0.8, 0.55, 0.65),
  };
}
