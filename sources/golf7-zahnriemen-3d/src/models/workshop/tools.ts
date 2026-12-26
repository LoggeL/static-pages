/**
 * Hand tools shown at a part while the player works. Dimensions in metres, true to life.
 * Convention (see ToolModel): working end at the origin, +Z points away from the part, handles run
 * toward +Y. Every tool is built once and handed out as a cheap clone.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { discZ, extrude, latheZ, mesh } from '../../core/geometry';
import { CAR } from '../../core/layout';
import type { Materials } from '../../core/materials';
import type { CreateToolModel, ToolId } from '../../core/types';
import { canvasTexture, FONT, paint } from './util';

type Build = (m: Materials) => THREE.Group;

// ---------------------------------------------------------------------------
// shared pieces
// ---------------------------------------------------------------------------

function at<T extends THREE.Object3D>(object: T, x: number, y: number, z: number): T {
  object.position.set(x, y, z);
  return object;
}

/** Cylinder along Y from y0 to y1. The offset lives in the geometry, so positioning stays free. */
function rod(r: number, y0: number, y1: number, material: THREE.Material, segments = 20, r1 = r): THREE.Mesh {
  const g = new THREE.CylinderGeometry(r1, r, y1 - y0, segments);
  g.translate(0, (y0 + y1) / 2, 0);
  return mesh(g, material);
}

/** Cylinder along Z from z0 to z1. */
function pin(r: number, z0: number, z1: number, material: THREE.Material, segments = 24): THREE.Mesh {
  const m = discZ(r, z1 - z0, material, segments);
  m.geometry.translate(0, 0, (z0 + z1) / 2);
  return m;
}

function block(w: number, h: number, d: number, material: THREE.Material, radius = 0.003): THREE.Mesh {
  return mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 2.01, h / 2.01, d / 2.01)), material);
}

function polygon(points: [number, number][]): THREE.Shape {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  return shape;
}

function star(count: number, outer: number, inner: number, path: THREE.Path = new THREE.Shape()): THREE.Path {
  for (let i = 0; i <= count * 2; i++) {
    const a = (i / (count * 2)) * Math.PI * 2;
    const r = i % 2 ? inner : outer;
    if (i === 0) path.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else path.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return path;
}

function circleWithHole(outer: number, hole: THREE.Path): THREE.Shape {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outer, 0, Math.PI * 2, false);
  shape.holes.push(hole);
  return shape;
}

/** Soft rubber grip along Y with a coloured collar. */
function grip(r: number, y0: number, y1: number, m: Materials, collar: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.add(rod(r, y0 + 0.008, y1 - r * 0.6, m.rubber));
  g.add(rod(r * 1.06, y0, y0 + 0.008, collar));
  const end = mesh(new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), m.rubber);
  end.scale.y = 0.6;
  end.position.y = y1 - r * 0.6;
  g.add(end);
  for (let y = y0 + 0.022; y < y1 - r; y += 0.012) g.add(rod(r * 1.025, y, y + 0.0035, m.rubber));
  return g;
}

/** The drive turns independently of the housing on the return stroke. */
function drive(...parts: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  g.name = 'tool.drive';
  g.add(...parts);
  return g;
}

/** Socket with a twelve-point mouth at z = 0. */
function socket(r: number, length: number, m: Materials): THREE.Group {
  const g = new THREE.Group();
  const mouth = circleWithHole(r, star(12, r * 0.79, r * 0.71, new THREE.Path()));
  g.add(at(extrude(mouth, 0.012, m.steel, 0.0007), 0, 0, 0.006));
  g.add(pin(r * 0.99, 0.0118, length, m.steel, 32));
  g.add(pin(r * 0.8, 0.0116, 0.0122, m.darkSteel));
  g.add(pin(r * 1.045, length * 0.6, length * 0.6 + 0.005, m.darkSteel, 32));
  g.add(pin(r * 1.03, length - 0.003, length, m.chrome, 32));
  // Shallow machining lines and an alignment stripe make the drive's rotation legible.
  for (const z of [0.012, length - 0.006]) g.add(pin(r, z, z + 0.0007, m.darkSteel, 32));
  g.add(at(block(0.002, 0.0008, 0.009, m.toolRed, 0.0003), 0, r * 0.99, 0.006));
  return g;
}

/** Ratchet whose square drive starts at z0; handle toward +Y. */
function ratchet(z0: number, length: number, m: Materials, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const s = scale;
  const zc = z0 + 0.008 + 0.009 * s;
  g.add(at(block(0.0095 * s, 0.0095 * s, 0.012, m.darkSteel, 0.001), 0, 0, z0 + 0.003));
  g.add(at(discZ(0.0215 * s, 0.017 * s, m.chrome, 36), 0, 0, zc));
  g.add(at(discZ(0.0165 * s, 0.002, m.darkSteel, 36), 0, 0, zc + 0.0092 * s));
  g.add(at(discZ(0.006 * s, 0.004, m.steel, 20), 0, 0, zc + 0.01 * s));
  const lever = block(0.0065 * s, 0.017 * s, 0.004, m.steel, 0.002);
  lever.position.set(0.004 * s, 0.006 * s, zc + 0.012 * s);
  lever.rotation.z = -0.55;
  g.add(lever);
  const neck = polygon([
    [-0.014 * s, 0.012 * s],
    [0.014 * s, 0.012 * s],
    [0.0072 * s, 0.062],
    [-0.0072 * s, 0.062],
  ]);
  g.add(at(extrude(neck, 0.011 * s, m.chrome, 0.002), 0, 0, zc));
  const gripStart = length - 0.095;
  g.add(at(rod(0.0072 * s, 0.056, gripStart + 0.01, m.chrome), 0, 0, zc));
  g.add(at(grip(0.0135 * s, gripStart, length, m, m.toolRed), 0, 0, zc));
  return g;
}

/** Combination spanner: ring end at the origin, open jaw at the far end. */
export function spanner(size: number, m: Materials): THREE.Group {
  const g = new THREE.Group();
  const k = size / 17;
  const length = 0.21 * (0.45 + 0.55 * k);
  const ringR = 0.0135 * k;
  const ring = circleWithHole(ringR, star(12, size / 2000, (size / 2000) * 0.9, new THREE.Path()));
  g.add(extrude(ring, 0.0095 * k, m.chrome, 0.0012 * k));
  const shank = polygon([
    [-0.0055 * k, ringR * 0.9],
    [0.0055 * k, ringR * 0.9],
    [0.0075 * k, length - 0.014 * k],
    [-0.0075 * k, length - 0.014 * k],
  ]);
  g.add(extrude(shank, 0.0055 * k, m.chrome, 0.0012 * k));
  g.add(at(block(0.0035 * k, length * 0.45, 0.0062 * k, m.steel, 0.001), 0, length * 0.5, 0));
  const jawR = 0.0165 * k;
  const jaw = new THREE.Shape();
  const gap = (size / 2000) * 1.0;
  const a = Math.asin(Math.min(0.9, gap / jawR));
  // C-shaped head, opening upward
  jaw.absarc(0, 0, jawR, Math.PI / 2 + a, Math.PI / 2 - a + Math.PI * 2, false);
  jaw.lineTo(gap, -gap * 0.2);
  jaw.absarc(0, -gap * 0.2, gap, 0, -Math.PI, true);
  jaw.closePath();
  const head = extrude(jaw, 0.0075 * k, m.chrome, 0.0012 * k);
  head.position.y = length;
  head.rotation.z = -0.26;
  g.add(head);
  return g;
}

// ---------------------------------------------------------------------------
// the tools
// ---------------------------------------------------------------------------

function gloveParts(g: THREE.Group) {
  const glove = new THREE.MeshStandardMaterial({ color: 0x474e5a, roughness: 0.74, metalness: 0 });
  const grips = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.6, metalness: 0 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xc8501c, roughness: 0.55, metalness: 0.05 });
  const sleeve = new THREE.MeshStandardMaterial({ color: 0x24405e, roughness: 0.9, metalness: 0 });

  const bone = (a: THREE.Vector3, b: THREE.Vector3, r: number, material: THREE.Material): void => {
    const d = new THREE.Vector3().subVectors(b, a);
    const part = mesh(new THREE.CapsuleGeometry(r, d.length(), 5, 14), material);
    part.position.copy(a).addScaledVector(d, 0.5);
    part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    g.add(part);
  };
  const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  return { glove, grips, accent, sleeve, bone, v };
}

function hand(): THREE.Group {
  const g = new THREE.Group();
  const { glove, grips, accent, sleeve, bone, v } = gloveParts(g);

  // four fingers, slightly curled toward the part
  const fingers: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, number][] = [
    [v(-0.03, 0.082, 0.04), v(-0.027, 0.05, 0.036), v(-0.018, 0.024, 0.024), v(-0.011, 0.006, 0.008), 0.0105],
    [v(-0.008, 0.088, 0.044), v(-0.004, 0.052, 0.042), v(0.002, 0.024, 0.029), v(0.006, 0.006, 0.01), 0.011],
    [v(0.015, 0.086, 0.043), v(0.021, 0.054, 0.042), v(0.027, 0.029, 0.032), v(0.029, 0.012, 0.018), 0.0105],
    [v(0.036, 0.08, 0.04), v(0.045, 0.056, 0.038), v(0.051, 0.037, 0.031), v(0.052, 0.022, 0.022), 0.0095],
  ];
  for (const [a, b, c, d, r] of fingers) {
    bone(a, b, r * 1.04, glove);
    bone(b, c, r, glove);
    bone(c, d, r * 0.95, grips);
    const knuckle = block(r * 1.7, r * 1.9, r * 0.9, accent, r * 0.45);
    knuckle.position.copy(a).add(v(0, -0.006, r * 0.8));
    g.add(knuckle);
  }
  // thumb
  bone(v(-0.034, 0.12, 0.034), v(-0.052, 0.084, 0.024), 0.016, glove);
  bone(v(-0.052, 0.084, 0.024), v(-0.047, 0.052, 0.01), 0.0125, glove);
  bone(v(-0.047, 0.052, 0.01), v(-0.036, 0.032, -0.002), 0.0112, grips);
  // palm: one metacarpal per finger plus the ball of the thumb, then the wrist
  fingers.forEach(([knuckle], i) => bone(v((i - 1.5) * 0.012, 0.146, 0.047), knuckle, 0.0135, glove));
  bone(v(-0.016, 0.145, 0.042), v(-0.034, 0.115, 0.033), 0.018, glove);
  bone(v(-0.016, 0.115, 0.038), v(0.022, 0.115, 0.038), 0.017, glove);
  const pad = block(0.05, 0.03, 0.008, grips, 0.004);
  pad.position.set(0.004, 0.124, 0.057);
  g.add(pad);
  bone(v(0, 0.152, 0.043), v(0, 0.182, 0.05), 0.027, glove);
  const cuff = mesh(new THREE.CylinderGeometry(0.033, 0.032, 0.036, 24), accent);
  cuff.position.set(0, 0.196, 0.054);
  cuff.rotation.x = 0.13;
  cuff.scale.z = 0.78;
  g.add(cuff);
  const arm = mesh(new THREE.CylinderGeometry(0.043, 0.036, 0.15, 24), sleeve);
  arm.position.set(0, 0.285, 0.066);
  arm.rotation.x = 0.13;
  arm.scale.z = 0.82;
  g.add(arm);
  return g;
}

/** Wheel-local grip. Fingers on the tread, thumbs on the outboard sidewall. */
function wheelGrips(): THREE.Group {
  const pair = new THREE.Group();
  const right = new THREE.Group();
  const { glove, grips, accent, sleeve, bone, v } = gloveParts(right);
  const tread = CAR.wheelRadius;
  const face = CAR.tyreWidth / 2;
  // Follow the circumference across the width of the palm. Bend the knuckles
  // around the radiused shoulder so the fingertips can lie flat on the tread.
  const fingerLengths = [0.073, 0.083, 0.078, 0.061];
  for (const [i, length] of fingerLengths.entries()) {
    const y = (1.5 - i) * 0.021;
    const r = i === 3 ? 0.0095 : 0.0105;
    const x = Math.sqrt((tread + r + 0.0005) ** 2 - y * y);
    const knuckle = v(x + 0.0015, y, 0.075);
    const mid = v(x + 0.001, y, 0.075 - 0.51 * length);
    const tip = v(x, y, 0.075 - length);
    const shoulder = v(x - 0.008, y * 0.94, 0.1);
    bone(knuckle, mid, r, glove);
    bone(mid, tip, r, grips);
    bone(shoulder, knuckle, 0.012, glove);
    bone(shoulder, v(0.309, y * 0.66 - 0.014, 0.151), 0.014, glove);
    const guard = block(0.009, 0.017, 0.022, accent, 0.004);
    guard.rotation.y = -0.39;
    right.add(at(guard, x + 0.009, y, 0.085));
  }
  // Ball of the thumb and textured contact patch facing the outer bead.
  bone(v(0.309, 0.006, 0.15), v(0.286, 0.028, face + 0.022), 0.019, glove);
  bone(v(0.286, 0.028, face + 0.022), v(0.258, 0.043, face + 0.014), 0.013, glove);
  bone(v(0.258, 0.043, face + 0.014), v(0.24, 0.052, face + 0.012), 0.0118, grips);
  bone(v(0.309, -0.013, 0.146), v(0.309, -0.024, 0.172), 0.026, glove);
  const pad = block(0.009, 0.056, 0.034, grips, 0.004);
  pad.rotation.set(0.25, -0.19, 0);
  right.add(at(pad, 0.328, -0.007, 0.123));
  const cuff = mesh(new THREE.CylinderGeometry(0.033, 0.032, 0.024, 24), accent);
  const arm = mesh(new THREE.CylinderGeometry(0.041, 0.035, 0.069, 24), sleeve);
  cuff.rotation.x = arm.rotation.x = Math.PI / 2 + 0.46;
  cuff.scale.x = arm.scale.x = 0.84;
  right.add(at(cuff, 0.309, -0.028, 0.181), at(arm, 0.309, -0.048, 0.222));
  const left = right.clone();
  left.scale.x = -1;
  pair.add(left, right);
  return pair;
}

const ratchetTool: Build = (m) => {
  const g = new THREE.Group();
  g.add(drive(socket(0.011, 0.042, m)), ratchet(0.04, 0.21, m));
  return g;
};

const torx: Build = (m) => {
  const g = new THREE.Group();
  const bit = star(6, 0.0042, 0.003) as THREE.Shape;
  g.add(drive(
    at(extrude(bit, 0.024, m.darkSteel, 0.0005), 0, 0, 0.012),
    at(socket(0.0085, 0.028, m), 0, 0, 0.022),
  ), ratchet(0.05, 0.2, m));
  return g;
};

const xzn: Build = (m) => {
  const g = new THREE.Group();
  const bit = star(12, 0.0052, 0.0042) as THREE.Shape;
  g.add(drive(
    at(extrude(bit, 0.03, m.darkSteel, 0.0004), 0, 0, 0.015),
    pin(0.0058, 0.029, 0.062, m.darkSteel),
    at(socket(0.009, 0.028, m), 0, 0, 0.058),
  ), ratchet(0.086, 0.21, m));
  return g;
};

const allen: Build = (m) => {
  const g = new THREE.Group();
  const path = new THREE.CurvePath<THREE.Vector3>();
  const v = (y: number, z: number): THREE.Vector3 => new THREE.Vector3(0, y, z);
  path.add(new THREE.LineCurve3(v(0, 0), v(0, 0.03)));
  path.add(new THREE.QuadraticBezierCurve3(v(0, 0.03), v(0, 0.044), v(0.014, 0.044)));
  path.add(new THREE.LineCurve3(v(0.014, 0.044), v(0.165, 0.044)));
  g.add(mesh(new THREE.TubeGeometry(path, 90, 0.0036, 6, false), m.darkSteel));
  g.add(pin(0.0036, -0.0001, 0.0012, m.darkSteel, 6));
  g.add(at(rod(0.0036, -0.001, 0.001, m.darkSteel, 6), 0, 0.165, 0.044));
  g.add(at(rod(0.0062, 0.075, 0.158, m.toolRed, 14), 0, 0, 0.044));
  return g;
};

const spannerTool: Build = (m) => {
  const wrench = spanner(17, m);
  // Deep ring for the crank bolt recessed behind the damper face.
  const bore = circleWithHole(0.0154, star(12, 0.01225, 0.0105, new THREE.Path()));
  const offset = at(extrude(bore, 0.072, m.steel, 0.0005), 0, 0, -0.038);
  offset.name = 'tool.deepRing';
  offset.visible = false;
  wrench.add(offset);
  return wrench;
};

/** A short open end can slide onto the sender hex without trapping its cable. */
const sensorSpanner: Build = (m) => {
  const tool = new THREE.Group();
  const jaw = new THREE.Shape();
  const gap = 0.0097;
  const radius = 0.016;
  const angle = Math.asin(gap / radius);
  jaw.absarc(0, 0, radius, angle - Math.PI / 2, 1.5 * Math.PI - angle, false);
  jaw.lineTo(-gap, 0.006);
  jaw.lineTo(0, 0.012);
  jaw.lineTo(gap, 0.006);
  jaw.closePath();
  tool.add(extrude(jaw, 0.0075, m.chrome, 0.00025));
  tool.add(at(block(0.014, 0.128, 0.006, m.chrome, 0.0028), 0, 0.077, 0));
  tool.add(at(block(0.006, 0.087, 0.0063, m.steel, 0.001), 0, 0.068, 0));
  tool.add(at(block(0.017, 0.015, 0.007, m.chrome, 0.003), 0, 0.135, 0));
  return tool;
};

const impact: Build = (m) => {
  const g = new THREE.Group();
  const body = paint(0x1d4f9e, 0.42, 0.15);
  g.add(drive(
    socket(0.0148, 0.045, m),
    at(block(0.0125, 0.0125, 0.014, m.darkSteel, 0.001), 0, 0, 0.049),
    pin(0.011, 0.054, 0.062, m.steel),
  ));
  g.add(latheZ([[0.001, 0.06], [0.022, 0.061], [0.031, 0.08], [0.033, 0.108], [0.001, 0.109]], m.castAluminium, 36));
  g.add(latheZ([[0.001, 0.104], [0.036, 0.106], [0.04, 0.12], [0.04, 0.178], [0.035, 0.198], [0.018, 0.205], [0.001, 0.205]], body, 36));
  g.add(pin(0.0412, 0.112, 0.119, m.rubber, 36));
  for (let i = 0; i < 5; i++) {
    for (const side of [-1, 1]) {
      g.add(at(block(0.003, 0.024, 0.004, m.blackPlastic, 0.001), side * 0.0395, 0, 0.152 + i * 0.008));
    }
  }
  g.add(pin(0.022, 0.2, 0.208, m.rubber));

  const handle = new THREE.Group();
  handle.position.set(0, 0.028, 0.135);
  handle.rotation.x = 0.19;
  handle.add(at(block(0.032, 0.115, 0.045, m.rubber, 0.015), 0, 0.056, 0));
  handle.add(at(block(0.036, 0.04, 0.052, body, 0.012), 0, 0.01, 0));
  handle.add(at(block(0.012, 0.03, 0.014, m.toolRed, 0.005), 0, 0.037, -0.025));
  handle.add(at(block(0.048, 0.024, 0.07, m.blackPlastic, 0.008), 0, 0.122, -0.004));
  handle.add(at(block(0.074, 0.048, 0.112, m.blackPlastic, 0.012), 0, 0.157, -0.01));
  handle.add(at(block(0.076, 0.008, 0.114, body, 0.003), 0, 0.148, -0.01));
  for (let i = 0; i < 3; i++) {
    handle.add(at(block(0.004, 0.005, 0.004, paint(0x35d05a, 0.4, 0), 0.001), 0.0372, 0.163, -0.03 + i * 0.009));
  }
  g.add(handle);
  return g;
};

const torqueWrench: Build = (m) => {
  const g = new THREE.Group();
  g.add(drive(socket(0.012, 0.045, m)));
  g.add(at(block(0.0125, 0.0125, 0.012, m.darkSteel, 0.001), 0, 0, 0.047));
  const zc = 0.062;
  g.add(at(discZ(0.025, 0.022, m.chrome, 40), 0, 0, zc));
  g.add(at(discZ(0.018, 0.003, m.darkSteel, 36), 0, 0, zc + 0.012));
  g.add(at(discZ(0.007, 0.006, m.steel, 18), 0, 0, zc + 0.013));
  const shaft = new THREE.Group();
  shaft.name = 'tool.shaft';
  shaft.position.z = zc;
  shaft.add(at(block(0.025, 0.045, 0.017, m.chrome, 0.005), 0, 0.036, 0));
  shaft.add(rod(0.0115, 0.05, 0.31, m.chrome));
  shaft.add(rod(0.0135, 0.085, 0.092, m.darkSteel));
  const scale = canvasTexture(512, 256, (c, w, h) => {
    c.fillStyle = '#dfe3e8';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#14161a';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 30px ${FONT}`;
    for (let u = 0; u < 4; u++) {
      const x0 = (u / 4) * w;
      for (let i = 0; i < 17; i++) {
        c.fillRect(x0 + w / 8 - (i % 4 ? 8 : 15), 12 + i * 14.5, i % 4 ? 16 : 30, 2.5);
      }
      c.fillText(String(40 + u * 20), x0 + w / 8 - 40, 42);
      c.fillText('Nm', x0 + w / 8 - 40, h - 40);
    }
  });
  const sleeve = new THREE.MeshStandardMaterial({ map: scale, roughness: 0.35, metalness: 0.6 });
  shaft.add(rod(0.0142, 0.292, 0.345, sleeve, 32));
  shaft.add(rod(0.0152, 0.343, 0.352, m.chrome, 32));
  shaft.add(grip(0.0175, 0.352, 0.455, m, m.darkSteel));
  shaft.add(rod(0.012, 0.455, 0.476, m.toolRed));
  g.add(shaft);
  return g;
};

const counterHold: Build = (m) => {
  const g = new THREE.Group();
  const steel = m.darkSteel;
  const fork = polygon([
    [-0.029, 0.012],
    [-0.023, 0.003],
    [-0.0168, 0.005],
    [-0.012, 0.036],
    [0.012, 0.036],
    [0.0168, 0.005],
    [0.023, 0.003],
    [0.029, 0.012],
    [0.018, 0.092],
    [-0.018, 0.092],
  ]);
  g.add(at(extrude(fork, 0.011, steel, 0.0015), 0, 0, 0.012));
  for (const side of [-1, 1]) {
    // 30° and 150° bores on the 46.4 mm pitch circle of the modeled sprockets.
    const x = side * 0.0232 * Math.cos(Math.PI / 6);
    g.add(at(pin(0.0039, -0.022, 0.008, m.steel), x, 0.0116, 0));
    g.add(at(pin(0.005, 0.0175, 0.023, m.steel, 6), x, 0.0116, 0));
  }
  g.add(at(block(0.032, 0.34, 0.009, steel, 0.003), 0, 0.25, 0.012));
  for (let i = 0; i < 4; i++) g.add(at(discZ(0.006, 0.0095, m.blackPlastic, 18), 0, 0.12 + i * 0.028, 0.0122));
  g.add(at(discZ(0.012, 0.018, m.steel, 6), 0, 0.075, 0.016));
  g.add(at(grip(0.016, 0.34, 0.46, m, m.toolRed), 0, 0, 0.012));
  return g;
};

const crankSocket: Build = (m) => {
  const g = new THREE.Group();
  g.add(drive(socket(0.0158, 0.056, m)));
  g.add(at(block(0.0125, 0.0125, 0.012, m.darkSteel, 0.001), 0, 0, 0.058));
  g.add(pin(0.0155, 0.062, 0.074, m.chrome));
  // flex head
  for (const side of [-1, 1]) g.add(at(block(0.007, 0.034, 0.022, m.chrome, 0.003), side * 0.011, 0.008, 0.084));
  g.add(at(rod(0.0055, -0.016, 0.016, m.steel), 0, 0, 0.084).rotateZ(Math.PI / 2));
  const bar = new THREE.Group();
  bar.position.z = 0.086;
  bar.add(rod(0.012, 0.016, 0.05, m.chrome));
  bar.add(rod(0.0092, 0.048, 0.36, m.chrome));
  bar.add(grip(0.015, 0.35, 0.47, m, m.toolRed));
  g.add(bar);
  return g;
};

const lockSet: Build = (m) => {
  const g = new THREE.Group();
  g.add(latheZ([[0.0005, 0], [0.0028, 0.003], [0.0032, 0.028], [0.0005, 0.028]], m.chrome, 24));
  g.add(pin(0.0068, 0.026, 0.04, m.steel));
  g.add(pin(0.0092, 0.04, 0.066, m.zinc, 28));
  for (let i = 0; i < 6; i++) g.add(pin(0.0099, 0.043 + i * 0.0037, 0.0448 + i * 0.0037, m.darkSteel, 28));
  g.add(pin(0.005, 0.066, 0.074, m.steel));
  const ring = mesh(new THREE.TorusGeometry(0.015, 0.0032, 12, 36), m.toolRed);
  ring.rotation.y = Math.PI / 2;
  ring.position.z = 0.088;
  g.add(ring);
  // warning tag on a short cord
  const cord = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.014, 0.092),
    new THREE.Vector3(0.004, 0.034, 0.094),
    new THREE.Vector3(0, 0.05, 0.088),
  ]);
  g.add(mesh(new THREE.TubeGeometry(cord, 20, 0.0008, 6, false), m.blackPlastic));
  const tagTexture = canvasTexture(128, 200, (c, w, h) => {
    c.fillStyle = '#c5231c';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#fff';
    c.lineWidth = 5;
    c.strokeRect(8, 8, w - 16, h - 16);
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.font = `800 24px ${FONT}`;
    c.fillText('ABSTECK-', w / 2, h * 0.45);
    c.fillText('STIFT', w / 2, h * 0.6);
    c.beginPath();
    c.arc(w / 2, 28, 9, 0, Math.PI * 2);
    c.fill();
  });
  const tag = block(0.028, 0.044, 0.0016, new THREE.MeshStandardMaterial({ map: tagTexture, roughness: 0.6 }), 0.0006);
  tag.position.set(0, 0.072, 0.088);
  g.add(tag);
  return g;
};

const tensionerKey: Build = (m) => {
  const g = new THREE.Group();
  const coat = paint(0x1c5bb8, 0.35, 0.55);
  // 6 mm across flats. Keep the neck narrow for the socket on the
  // adjacent tensioner nut while the eccentric is held stationary.
  g.add(pin(0.00345, 0, 0.036, m.darkSteel, 6));
  const lever = new THREE.Shape();
  lever.moveTo(-0.0033, 0);
  lever.absarc(0, 0, 0.0033, Math.PI, Math.PI * 2, false);
  lever.lineTo(0.0075, 0.04);
  lever.lineTo(0.0075, 0.165);
  lever.absarc(0, 0.18, 0.017, -1.11, Math.PI + 1.11, false);
  lever.lineTo(-0.0075, 0.04);
  lever.closePath();
  const eye = new THREE.Path();
  eye.absarc(0, 0.18, 0.0085, 0, Math.PI * 2, true);
  lever.holes.push(eye);
  g.add(at(extrude(lever, 0.007, coat, 0.0004), 0, 0, 0.031));
  g.add(at(rod(0.0085, 0.07, 0.14, m.rubber), 0, 0, 0.031));
  return g;
};

const clampPliers: Build = (m) => {
  const g = new THREE.Group();
  const pivot = 0.06;
  for (const side of [-1, 1]) {
    // jaw: tip at the origin, crossing over at the joint
    const jaw = polygon([
      [side * 0.019, 0.004],
      [side * 0.01, -0.004],
      [side * 0.006, 0.008],
      [side * 0.013, 0.028],
      [-side * 0.006, pivot],
      [side * 0.008, pivot + 0.006],
      [side * 0.025, 0.03],
    ]);
    g.add(at(extrude(jaw, 0.0065, m.darkSteel, 0.001), 0, 0, side * 0.0034));
    g.add(at(discZ(0.0058, 0.012, m.steel, 18), side * 0.012, 0, side * 0.0034));
    g.add(at(discZ(0.0022, 0.013, m.blackPlastic, 12), side * 0.012, 0, side * 0.0034));
    // handle of the same lever, on the other side of the joint
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, pivot, side * 0.0034),
      new THREE.Vector3(-side * 0.014, pivot + 0.035, side * 0.0034),
      new THREE.Vector3(-side * 0.027, pivot + 0.09, 0),
      new THREE.Vector3(-side * 0.022, pivot + 0.17, 0),
    ]);
    g.add(mesh(new THREE.TubeGeometry(curve, 30, 0.0043, 10, false), m.darkSteel));
    const sleeve = new THREE.CatmullRomCurve3(curve.getPoints(30).slice(15));
    g.add(mesh(new THREE.TubeGeometry(sleeve, 24, 0.0075, 12, false), m.toolRed));
    const end = mesh(new THREE.SphereGeometry(0.0075, 12, 8), m.toolRed);
    end.position.copy(curve.getPoint(1));
    g.add(end);
  }
  g.add(at(discZ(0.009, 0.017, m.steel, 24), 0, pivot + 0.002, 0));
  g.add(at(discZ(0.0035, 0.019, m.darkSteel, 6), 0, pivot + 0.002, 0));
  return g;
};

const scraper: Build = (m) => {
  const g = new THREE.Group();
  const tool = new THREE.Group();
  tool.rotation.x = 0.42;
  const blade = polygon([
    [-0.024, 0],
    [0.024, 0],
    [0.019, 0.038],
    [0.009, 0.056],
    [-0.009, 0.056],
    [-0.019, 0.038],
  ]);
  tool.add(extrude(blade, 0.0028, paint(0xe8b01a, 0.4, 0.05), 0.0009));
  tool.add(at(block(0.047, 0.006, 0.0012, m.whitePlastic, 0.0004), 0, 0.003, 0));
  tool.add(at(block(0.024, 0.016, 0.011, m.blackPlastic, 0.003), 0, 0.06, 0));
  const handle = block(0.028, 0.12, 0.017, m.toolBlue, 0.008);
  handle.position.y = 0.126;
  tool.add(handle);
  tool.add(at(block(0.0295, 0.066, 0.0185, m.rubber, 0.008), 0, 0.13, 0));
  tool.add(at(discZ(0.0045, 0.02, m.blackPlastic, 18), 0, 0.176, 0));
  g.add(tool);
  return g;
};

const sealantGun: Build = (m) => {
  const g = new THREE.Group();
  g.add(latheZ([[0.0004, 0], [0.0022, 0.001], [0.0075, 0.052], [0.009, 0.062], [0.0004, 0.062]], m.whitePlastic, 24));
  const bead = mesh(new THREE.SphereGeometry(0.0027, 12, 8), m.sealant);
  bead.scale.z = 1.5;
  g.add(bead);
  g.add(pin(0.012, 0.058, 0.074, m.blackPlastic));
  const labelMap = canvasTexture(512, 256, (c, w, h) => {
    c.fillStyle = '#b8231c';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#f2f2ef';
    c.fillRect(0, h * 0.3, w, h * 0.4);
    c.fillStyle = '#1b1d22';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `800 34px ${FONT}`;
    for (let i = 0; i < 2; i++) c.fillText('DICHTMITTEL', w * (0.25 + i * 0.5), h * 0.5);
  });
  // text runs around the cartridge
  const label = new THREE.MeshStandardMaterial({ map: labelMap, roughness: 0.45, metalness: 0.1 });
  g.add(pin(0.0245, 0.074, 0.275, label, 36));
  g.add(pin(0.027, 0.072, 0.082, m.darkSteel, 36));
  // frame
  for (const side of [-1, 1]) {
    g.add(at(block(0.004, 0.012, 0.2, m.darkSteel, 0.001), side * 0.0265, 0, 0.175));
  }
  g.add(at(discZ(0.03, 0.007, m.darkSteel, 36), 0, 0, 0.279));
  g.add(pin(0.0045, 0.282, 0.37, m.chrome));
  g.add(at(rod(0.004, -0.022, 0.022, m.toolRed), 0, 0, 0.368).rotateZ(Math.PI / 2));
  const handle = new THREE.Group();
  handle.position.set(0, 0.026, 0.268);
  handle.rotation.x = 0.26;
  handle.add(at(block(0.024, 0.115, 0.03, m.toolRed, 0.01), 0, 0.055, 0));
  handle.add(at(block(0.026, 0.07, 0.032, m.rubber, 0.01), 0, 0.072, 0));
  g.add(handle);
  const trigger = block(0.012, 0.095, 0.011, m.darkSteel, 0.004);
  trigger.position.set(0, 0.07, 0.236);
  trigger.rotation.x = 0.02;
  g.add(trigger);
  g.add(at(block(0.016, 0.024, 0.048, m.darkSteel, 0.004), 0, 0.028, 0.255));
  return g;
};

const assemblyTool: Build = (m) => {
  const g = new THREE.Group();
  const holes = (r: number, count: number, hole: number, shape: THREE.Shape): void => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + 0.5;
      const path = new THREE.Path();
      path.absarc(Math.cos(a) * r, Math.sin(a) * r, hole, 0, Math.PI * 2, true);
      shape.holes.push(path);
    }
  };
  const centre = new THREE.Path();
  centre.absarc(0, 0, 0.028, 0, Math.PI * 2, true);
  const flange = circleWithHole(0.062, centre);
  holes(0.047, 6, 0.0065, flange);
  g.add(at(extrude(flange, 0.012, m.machinedAluminium, 0.0015), 0, 0, 0.006));
  g.add(latheZ([[0.028, -0.014], [0.033, -0.012], [0.033, 0.02], [0.028, 0.02]], m.zinc, 40));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    g.add(at(pin(0.004, -0.018, 0, m.chrome), Math.cos(a) * 0.047, Math.sin(a) * 0.047, 0));
    g.add(at(pin(0.0075, 0.012, 0.018, m.steel, 6), Math.cos(a) * 0.047, Math.sin(a) * 0.047, 0));
  }
  g.add(at(block(0.066, 0.018, 0.01, m.darkSteel, 0.002), 0, 0, 0.025));
  g.add(pin(0.0095, 0.02, 0.105, m.steel));
  for (let z = 0.04; z < 0.07; z += 0.0035) g.add(pin(0.0103, z, z + 0.0016, m.darkSteel));
  g.add(pin(0.022, 0.072, 0.088, m.zinc, 6));
  g.add(pin(0.014, 0.1, 0.116, m.darkSteel));
  g.add(at(rod(0.0055, -0.025, 0.12, m.chrome), 0, 0, 0.108));
  const knob = mesh(new THREE.SphereGeometry(0.0095, 14, 10), m.toolRed);
  g.add(at(knob, 0, 0.122, 0.108));
  return g;
};

const funnel: Build = (m) => {
  const g = new THREE.Group();
  const plastic = new THREE.MeshStandardMaterial({
    color: 0x2f7fd4,
    roughness: 0.35,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  g.add(
    latheZ(
      [
        [0.0085, 0],
        [0.0105, 0.001],
        [0.0115, 0.055],
        [0.015, 0.07],
        [0.066, 0.128],
        [0.071, 0.131],
        [0.069, 0.137],
        [0.063, 0.134],
        [0.012, 0.072],
        [0.0085, 0.056],
        [0.0085, 0],
      ],
      plastic,
      40,
    ),
  );
  for (let i = 0; i < 5; i++) g.add(pin(0.0126, 0.016 + i * 0.008, 0.019 + i * 0.008, plastic));
  g.add(at(block(0.024, 0.045, 0.004, plastic, 0.0015), 0, 0.088, 0.13));
  const mesh2 = mesh(new THREE.TorusGeometry(0.03, 0.0012, 6, 32), m.zinc);
  g.add(at(mesh2, 0, 0, 0.092));
  for (const a of [0, Math.PI / 3, (Math.PI * 2) / 3]) {
    const bar = block(0.06, 0.001, 0.001, m.zinc, 0.0004);
    bar.rotation.z = a;
    g.add(at(bar, 0, 0, 0.092));
  }
  return g;
};

const tester: Build = (m) => {
  const g = new THREE.Group();
  const plug = polygon([
    [-0.0225, 0.009],
    [0.0225, 0.009],
    [0.018, -0.009],
    [-0.018, -0.009],
  ]);
  g.add(at(extrude(plug, 0.018, m.blackPlastic, 0.0012), 0, 0, 0.009));
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 8; i++) {
      g.add(at(block(0.0018, 0.0036, 0.002, m.brass, 0.0004), -0.014 + i * 0.004, row ? 0.004 : -0.004, 0.0002));
    }
  }
  g.add(at(block(0.05, 0.024, 0.032, m.greyPlastic, 0.007), 0, 0, 0.033));
  g.add(pin(0.0065, 0.048, 0.068, m.rubber));
  const cable = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0.066),
    new THREE.Vector3(0.01, 0.005, 0.12),
    new THREE.Vector3(0.05, 0.03, 0.12),
    new THREE.Vector3(0.035, 0.07, 0.1),
    new THREE.Vector3(0, 0.092, 0.1),
  ]);
  g.add(mesh(new THREE.TubeGeometry(cable, 48, 0.0042, 10, false), m.rubber));

  const device = new THREE.Group();
  device.position.set(0, 0.19, 0.1);
  device.add(block(0.125, 0.195, 0.032, m.blackPlastic, 0.014));
  const bumper = paint(0xd96a16, 0.55, 0.05);
  for (const side of [-1, 1]) {
    device.add(at(block(0.012, 0.05, 0.037, bumper, 0.005), side * 0.06, 0.072, 0));
    device.add(at(block(0.012, 0.05, 0.037, bumper, 0.005), side * 0.06, -0.072, 0));
  }
  const screenMap = canvasTexture(360, 460, (c, w, h) => {
    c.fillStyle = '#0d1626';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1f5fbf';
    c.fillRect(0, 0, w, 64);
    c.fillStyle = '#fff';
    c.font = `700 30px ${FONT}`;
    c.fillText('Diagnose', 20, 42);
    c.font = `600 24px ${FONT}`;
    c.fillStyle = '#9fb4d8';
    c.fillText('Motorsteuergerät', 20, 110);
    c.fillStyle = '#4ee08a';
    c.font = `800 30px ${FONT}`;
    c.fillText('0 Fehler gespeichert', 20, 158);
    const rows: [string, string][] = [
      ['Drehzahl', '830 1/min'],
      ['Kühlmittel', '89 °C'],
      ['Öltemperatur', '84 °C'],
      ['Bordspannung', '14,2 V'],
    ];
    c.font = `500 23px ${FONT}`;
    rows.forEach(([k, v], i) => {
      const y = 220 + i * 52;
      c.fillStyle = '#16233a';
      c.fillRect(12, y - 30, w - 24, 44);
      c.fillStyle = '#c8d4ea';
      c.fillText(k, 22, y);
      c.textAlign = 'right';
      c.fillText(v, w - 22, y);
      c.textAlign = 'left';
    });
  });
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.098, 0.125),
    new THREE.MeshStandardMaterial({
      color: 0x000000,
      emissive: 0xffffff,
      emissiveMap: screenMap,
      emissiveIntensity: 0.8,
      roughness: 0.15,
    }),
  );
  screen.position.set(0, 0.018, 0.0165);
  device.add(screen);
  for (let i = 0; i < 3; i++) device.add(at(discZ(0.008, 0.004, m.greyPlastic, 18), -0.028 + i * 0.028, -0.065, 0.017));
  g.add(device);
  return g;
};

const BUILDERS: Record<string, Build> = {
  hand,
  wheelGrips,
  ratchet: ratchetTool,
  torx,
  xzn,
  allen,
  spanner: spannerTool,
  sensorSpanner,
  impact,
  torqueWrench,
  counterHold,
  crankSocket,
  lockSet,
  tensionerKey,
  clampPliers,
  scraper,
  sealantGun,
  assemblyTool,
  funnel,
  tester,
};

const cache = new WeakMap<Materials, Map<ToolId, THREE.Group>>();

export const createToolModel: CreateToolModel = (tool, materials) => {
  const build = BUILDERS[tool];
  if (!build) return null;
  let tools = cache.get(materials);
  if (!tools) cache.set(materials, (tools = new Map()));
  let prototype = tools.get(tool);
  if (!prototype) {
    prototype = build(materials);
    prototype.name = `tool.${tool}`;
    tools.set(tool, prototype);
  }
  const object = prototype.clone();
  const socketBase: Record<string, number> = { ratchet: 0.04, torx: 0.05, xzn: 0.086, crankSocket: 0.056, torqueWrench: 0.045 };
  const seat = socketBase[tool];
  if (seat) {
    // The clearance check picks the length of the socket extension.
    const extension = pin(0.007, seat - 0.002, seat + 0.093, materials.chrome);
    extension.name = 'tool.extension';
    extension.userData.seat = seat;
    extension.visible = false;
    object.add(extension);
  }
  // A tool lying over the part must never swallow the click on that part.
  object.traverse((o) => {
    o.raycast = () => {};
  });
  return { object };
};
