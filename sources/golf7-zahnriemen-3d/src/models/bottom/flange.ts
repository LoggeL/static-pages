/**
 * Front sealing flange with its shaft seal (used mounted and on the bench) and the guide sleeve.
 * Built in car coordinates; the sealing face toward the block is at x = blockMinX.
 */
import * as THREE from 'three';
import { ENGINE } from '../../core/layout';
import { CRANK_Y, CRANK_Z, FLANGE_BOLTS, FLANGE_Y, SUMP_BOLTS } from './dims';
import {
  bake,
  beam,
  box,
  circlePath,
  cyl,
  label,
  latheX,
  plateX,
  rbox,
  rng,
  torus,
  type Kit,
} from './kit';

const FACE = ENGINE.blockMinX;
const VB = FLANGE_Y - CRANK_Y;

/** Hood outline grown by `g`, drawn from the bottom left over the top to the bottom right. */
function hoodTop(path: THREE.Path, g: number, vb: number): void {
  path.moveTo(-0.108 - g, vb);
  path.lineTo(-0.108 - g, -0.006);
  path.quadraticCurveTo(-0.106 - g, 0.032 + g * 0.5, -0.078 - g * 0.7, 0.047 + g * 0.7);
  path.quadraticCurveTo(-0.045 - g * 0.3, 0.07 + g, 0, 0.07 + g);
  path.quadraticCurveTo(0.045 + g * 0.3, 0.07 + g, 0.078 + g * 0.7, 0.047 + g * 0.7);
  path.quadraticCurveTo(0.106 + g, 0.032 + g * 0.5, 0.108 + g, -0.006);
  path.lineTo(0.108 + g, vb);
}

function hoodShape(g: number): THREE.Shape {
  const s = new THREE.Shape();
  hoodTop(s, g, VB);
  s.closePath();
  return s;
}

/** Open band (upside-down U) between two hood outlines. */
function hoodBand(outer: number, inner: number): THREE.Shape {
  const a = new THREE.Path();
  hoodTop(a, outer, VB);
  const b = new THREE.Path();
  hoodTop(b, inner, VB);
  const points = a.getPoints(14).concat(b.getPoints(14).reverse());
  return new THREE.Shape(points);
}

/** Centre line of the sealing face, as car-space points (for bead and residue). */
export function flangeSealPath(x: number): THREE.Vector3[] {
  const p = new THREE.Path();
  hoodTop(p, -0.0035, VB + 0.003);
  return p.getSpacedPoints(70).map((q) => new THREE.Vector3(x, CRANK_Y + q.y, CRANK_Z + q.x));
}

export interface Flange {
  group: THREE.Group;
  setCondition(condition: 'old' | 'new'): void;
}

export function buildFlange(kit: Kit, initial: 'old' | 'new'): Flange {
  const bodyMat = kit.flangeOld.clone();
  const sealMat = kit.sealOld.clone();
  const lipMat = kit.ptfeOld.clone();
  const g = new THREE.Group();
  const plate = (shape: THREE.Shape, x0: number, x1: number, material: THREE.Material, bevel = 0.0009): void => {
    g.add(plateX(shape, x0, x1 - x0, CRANK_Y, CRANK_Z, material, bevel));
  };

  // mounting rim on the block face
  plate(hoodBand(0.0065, -0.0085), -0.4715, FACE, bodyMat);
  // hood wall and front plate
  plate(hoodBand(0.0005, -0.0065), -0.4955, -0.4712, bodyMat);
  const front = hoodShape(0.0005);
  front.holes.push(circlePath(0, 0, 0.0415));
  plate(front, -0.4998, -0.4948, bodyMat, 0.0012);

  // bolt eyes
  for (const { u, v } of FLANGE_BOLTS) {
    const y = CRANK_Y + v;
    const z = CRANK_Z + u;
    g.add(cyl(0.0122, FACE + 0.4718, [(FACE - 0.4718) / 2, y, z], bodyMat, 'x', 22));
    g.add(cyl(0.0098, 0.0008, [-0.4719, y, z], kit.face, 'x', 20));
    g.add(cyl(0.0042, 0.0005, [-0.4724, y, z], kit.hole, 'x', 12));
    const toward = new THREE.Vector2(-u, -v - 0.03).normalize();
    g.add(beam([-0.466, y, z], [-0.466, y + toward.y * 0.018, z + toward.x * 0.018], 0.012, 0.011, bodyMat, 0.003));
  }

  // seal carrier around the crankshaft
  const ring = (rOuter: number, rInner: number): THREE.Shape => {
    const s = new THREE.Shape();
    s.absarc(0, 0, rOuter, 0, Math.PI * 2, false);
    s.holes.push(circlePath(0, 0, rInner));
    return s;
  };
  plate(ring(0.0485, 0.0335), -0.5072, -0.4945, bodyMat, 0.0016);
  plate(ring(0.0385, 0.0283), -0.5092, -0.5052, sealMat, 0.0012);
  plate(ring(0.0318, 0.0278), -0.5106, -0.5086, lipMat, 0.0007);
  g.add(torus(0.0415, 0.0012, [-0.5072, CRANK_Y, CRANK_Z], sealMat, 'x', 6, 48));

  // stiffening ribs on the front
  for (const [degrees, length] of [
    [18, 0.062],
    [52, 0.05],
    [90, 0.02],
    [128, 0.05],
    [162, 0.062],
    [-24, 0.064],
    [204, 0.064],
    [-52, 0.037],
    [232, 0.037],
  ]) {
    const a = THREE.MathUtils.degToRad(degrees);
    const point = (r: number): [number, number, number] => [-0.5009, CRANK_Y + r * Math.sin(a), CRANK_Z + r * Math.cos(a)];
    g.add(beam(point(0.047), point(0.047 + length), 0.0045, 0.004, bodyMat, 0.0015));
  }
  // locating bore for the crankshaft lock T10490
  g.add(cyl(0.0105, 0.006, [-0.502, CRANK_Y + 0.045, CRANK_Z + 0.045], bodyMat, 'x', 20));
  g.add(cyl(0.0052, 0.0008, [-0.5052, CRANK_Y + 0.045, CRANK_Z + 0.045], kit.hole, 'x', 14));

  // bottom rail: the four front oil pan bolts screw in here
  g.add(rbox([0.0235, 0.0165, 0.268], [-0.5034, FLANGE_Y + 0.0083, CRANK_Z], bodyMat, 0.0035));
  for (const [x, z] of SUMP_BOLTS) {
    if (x > -0.46) continue;
    g.add(cyl(0.0042, 0.0005, [x, FLANGE_Y - 0.0001, z], kit.hole, 'y', 12));
    g.add(cyl(0.008, 0.012, [x - 0.001, FLANGE_Y + 0.0205, z], bodyMat, 'y', 16));
  }
  for (const side of [-1, 1]) {
    g.add(rbox([0.034, 0.017, 0.035], [FACE - 0.0175, FLANGE_Y + 0.0085, CRANK_Z + side * 0.1135], bodyMat, 0.003));
  }
  // dowel pins on the back
  for (const i of [1, 4]) {
    const { u, v } = FLANGE_BOLTS[i];
    g.add(cyl(0.0042, 0.012, [FACE + 0.005, CRANK_Y + v - 0.019, CRANK_Z + u * 0.93], kit.zinc, 'x', 14));
  }

  const number = label(['04L 103 151 A', 'PA6-GF35'], 'rgba(20,20,22,0.8)', 0.062, 0.022, 36);
  number.rotation.y = -Math.PI / 2;
  number.position.set(-0.50015, CRANK_Y - 0.01, CRANK_Z + 0.076);
  g.add(number);

  // wear that only the old part shows: oil film and dried sealant squeezed out at the rim
  const wear = new THREE.Group();
  const random = rng(31);
  const rim = flangeSealPath(-0.4722);
  for (let i = 0; i < 26; i++) {
    const p = rim[Math.floor(random() * rim.length)];
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.0032 + random() * 0.0028, 0), kit.residue);
    blob.scale.set(0.5, 1, 1);
    blob.position.set(-0.4718, p.y + (random() - 0.3) * 0.006, p.z + (random() - 0.5) * 0.006);
    wear.add(blob);
  }
  for (const [du, dv, r] of [
    [-0.004, -0.052, 0.012],
    [0.012, -0.058, 0.008],
    [-0.062, -0.03, 0.007],
  ]) {
    wear.add(cyl(r, 0.0004, [-0.5001, CRANK_Y + dv, CRANK_Z + du], kit.grime, 'x', 14));
  }
  wear.add(box([0.0004, 0.022, 0.006], [-0.5001, CRANK_Y - 0.052, CRANK_Z + 0.001], kit.grime));

  const group = new THREE.Group();
  const wearBaked = bake(wear);
  group.add(bake(g), wearBaked);

  const setCondition = (condition: 'old' | 'new'): void => {
    const fresh = condition === 'new';
    bodyMat.copy(fresh ? kit.flangeNew : kit.flangeOld);
    sealMat.copy(fresh ? kit.sealNew : kit.sealOld);
    lipMat.copy(fresh ? kit.ptfeNew : kit.ptfeOld);
    for (const m of [bodyMat, sealMat, lipMat]) m.needsUpdate = true;
    wearBaked.visible = !fresh;
  };
  setCondition(initial);
  return { group, setCondition };
}

/** Guide sleeve T10053/1, pushed onto the crankshaft spigot. Car coordinates. */
export function buildGuideSleeve(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const sleeve = latheX(
    [
      [0.001, -0.5655],
      [0.0145, -0.5648],
      [0.0195, -0.5615],
      [0.0286, -0.5385],
      [0.0292, -0.5365],
      [0.0292, -0.5175],
      [0.0305, -0.5165],
      [0.0305, -0.5125],
      [0.0276, -0.5115],
    ],
    kit.sleeveTool,
    40,
  );
  sleeve.position.set(0, CRANK_Y, CRANK_Z);
  g.add(sleeve);
  g.add(torus(0.0292, 0.0008, [-0.531, CRANK_Y, CRANK_Z], kit.face, 'x', 6, 40));
  g.add(torus(0.0292, 0.0008, [-0.523, CRANK_Y, CRANK_Z], kit.face, 'x', 6, 40));
  const text = label(['T10053/1'], '#ffffff', 0.032, 0.009, 52);
  text.rotation.y = -Math.PI / 2;
  text.position.set(-0.56575, CRANK_Y, CRANK_Z);
  g.add(text);
  return bake(g);
}
