// Geländeblock: Oberflächen nach Nutzung, Anschnitt-Wände mit Bodenschichten, Sockelplatte,
// Randsteine und die ruhige Standfläche für die Haus-allein-Ansicht.
import * as THREE from 'three';
import { PALETTE } from '../../../ui/palette.js';
import { ptInPoly } from '../../../core/site.js';
import { partition, drape, cutFaces, resample, geometryFrom, ribbons } from './geometry.js';
import { ringSegments, bbox } from './layout.js';

const PIT_DEPTH = 1.9; // unter OKFF EG; tiefer als das Eingangspodest (−1,74)

function collector() {
  const owned = [];
  return {
    owned,
    keep(o) { owned.push(o); return o; },
    standard(color, extra) {
      return this.keep(new THREE.MeshStandardMaterial({ color, roughness: 0.96, metalness: 0, ...extra }));
    },
    dispose() { owned.forEach((o) => o.dispose()); },
  };
}

function mesh(parent, geometry, material, { cast = false, receive = true, name = '' } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = cast;
  m.receiveShadow = receive;
  m.name = name;
  parent.add(m);
  return m;
}

// Grube unter dem Haus: nur sichtbar, wenn das Haus ausgeblendet ist.
function pit(parent, bag, house, height, bottom, material) {
  const tris = [0, 1, 2, 0, 2, 3].flatMap((i) => house[i]);
  // house läuft in lokaler Reihenfolge; Umlaufsinn für die Sicht von oben prüfen
  const cross = (house[1][0] - house[0][0]) * (house[2][1] - house[0][1]) - (house[1][1] - house[0][1]) * (house[2][0] - house[0][0]);
  const floor = cross > 0 ? [0, 2, 1, 0, 3, 2].flatMap((i) => house[i]) : tris;
  mesh(parent, bag.keep(drape(floor, () => bottom, 0)), material);
  const ring = cross > 0 ? house : house.slice().reverse();
  const pts = resample([...ring, ring[0]], 0.25).slice(0, -1).map((p) => [p[0], p[1]]);
  const dark = new THREE.Color('#5f5246');
  const walls = bag.keep(cutFaces(pts, height, bottom, [{ d0: 0, d1: null, top: dark, bottom: dark }]));
  const wallMat = bag.standard('#ffffff', { vertexColors: true, side: THREE.DoubleSide });
  mesh(parent, walls, wallMat);
}

function kerbs(parent, bag, layout, height, material) {
  const { patch, door, hofX, p214 } = layout;
  const lowered = (x) => (x > door.x0 - 0.4 && x < door.x1 + 0.4) || (x > hofX - 0.1 && x < p214[1][0]);
  const pos = [], nor = [], uv = [];
  const quad = (a, b, c, d) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(...n) || 1;
    for (const p of [a, b, c, a, c, d]) {
      pos.push(...p);
      nor.push(n[0] / len, n[1] / len, n[2] / len);
      uv.push(p[0], p[2] + p[1]);
    }
  };
  // Randstein als schmaler Balken; offset schiebt ihn von der Grenze in die Straße
  const run = (line, offset) => {
    const pts = resample(line, 0.3).filter((p) => p[0] > patch.x0 && p[0] < patch.x1);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
      if (len < 1e-4) continue;
      let nx = -dz / len, nz = dx / len;
      if (nz < 0) { nx = -nx; nz = -nz; }
      const rise = offset > 0 && lowered((a[0] + b[0]) / 2) ? 0.012 : 0.075;
      const at = (p, o, up) => [p[0] + nx * o, height(p[0] + nx * o, p[1] + nz * o) + up, p[1] + nz * o];
      const o0 = offset - 0.075, o1 = offset + 0.075;
      const A0 = at(a, o0, rise), A1 = at(a, o1, rise), B0 = at(b, o0, rise), B1 = at(b, o1, rise);
      const flip = dx < 0;
      const q = (p0, p1, p2, p3) => (flip ? quad(p3, p2, p1, p0) : quad(p0, p1, p2, p3));
      q(A0, A1, B1, B0);
      q(at(a, o0, -0.05), A0, B0, at(b, o0, -0.05));
      q(A1, at(a, o1, -0.05), at(b, o1, -0.05), B1);
    }
  };
  run(layout.streetNorth, 0.09);
  run(layout.streetSouth, -0.09);
  run([layout.streetNorth[0], layout.streetSouth[0]], 0);
  mesh(parent, bag.keep(geometryFrom(pos, nor, uv)), material, { name: 'randstein' });
}

export function createTerrain({ layout, height, minY, xs, zs, materials, corners }) {
  const group = new THREE.Group();
  group.name = 'gelaende';
  const bag = collector();
  const { patch, levels } = layout;
  const baseY = Math.min(minY, levels.okff - PIT_DEPTH) - 0.55;

  const tinted = (name, color) => {
    const m = bag.keep(materials.get(name).clone());
    m.color.multiply(new THREE.Color(color));
    return m;
  };
  const surfaces = {
    lawn: materials.get('grass'),
    garden: tinted('grass', '#e9ecd2'),
    paving: materials.get('paving'),
    gravel: materials.get('gravel'),
    asphalt: materials.get('asphalt'),
    land213: bag.standard('#abb091'),
    land: bag.standard('#bab8a6'),
  };
  const parts = partition(xs, zs, layout.surfaceSegments, layout.surfaceAt);
  for (const [key, tris] of parts) mesh(group, bag.keep(drape(tris, height)), surfaces[key], { name: key });

  // Anschnitt: Grasnarbe, Oberboden, Unterboden; Ring folgt genau den Netzknoten
  const ring = [
    ...zs.map((z) => [patch.x0, z]),
    ...xs.slice(1).map((x) => [x, patch.z1]),
    ...zs.slice(0, -1).reverse().map((z) => [patch.x1, z]),
    ...xs.slice(1, -1).reverse().map((x) => [x, patch.z0]),
  ];
  const C = (hex) => new THREE.Color(hex);
  const sides = bag.keep(cutFaces(ring, height, baseY, [
    { d0: 0, d1: 0.09, top: C('#8b9466'), bottom: C('#7d8259') },
    { d0: 0.09, d1: 0.48, top: C('#77604a'), bottom: C('#836a52') },
    { d0: 0.48, d1: 1.5, top: C('#a3876a'), bottom: C('#ab9072') },
    { d0: 1.5, d1: null, top: C('#b59c7e'), bottom: C('#a99075') },
  ]));
  const soil = bag.standard('#ffffff', { vertexColors: true });
  mesh(group, sides, soil, { receive: false, name: 'anschnitt' });

  const w = patch.x1 - patch.x0, d = patch.z1 - patch.z0;
  const plate = bag.keep(new THREE.BoxGeometry(w + 0.5, 0.45, d + 0.5));
  const slab = mesh(group, plate, bag.standard('#e6e0d2'), { cast: false, name: 'sockelplatte' });
  slab.position.set(patch.x0 + w / 2, baseY - 0.225, patch.z0 + d / 2);

  kerbs(group, bag, layout, height, materials.get('concrete'));
  pit(group, bag, layout.house, height, levels.okff - PIT_DEPTH, materials.get('soil'));

  // Haus ausgeblendet: Fläche schließen und den geplanten Umriss gestrichelt zeigen
  const lid = new THREE.Group();
  lid.name = 'hausflaeche';
  lid.visible = false;
  const under = partition(xs, zs, layout.surfaceSegments,
    (x, z) => (ptInPoly([x, z], layout.house) ? layout.surfaceBelow(x, z) : null), bbox(layout.house));
  for (const [key, tris] of under) mesh(lid, bag.keep(drape(tris, height)), surfaces[key], { name: key });
  const ink = bag.keep(new THREE.MeshBasicMaterial({
    color: PALETTE.ink2, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  }));
  const outline = bag.keep(ribbons([[...corners, corners[0]]], 0.08, height, 0.03, { step: 0.15, dash: [0.55, 0.3] }));
  mesh(lid, outline, ink, { receive: false }).userData.noPick = true;
  group.add(lid);

  return { group, lid, baseY: baseY - 0.45, dispose: bag.dispose.bind(bag) };
}

// Haus allein: runde Ecken, neutrale Fläche, gleiche Höhen wie das Gelände (Treppenfüße passen).
export function createStudio({ layout, height, xs, zs, spec, placement }) {
  const group = new THREE.Group();
  group.name = 'standflaeche';
  const bag = collector();
  const tf = placement.transform;
  const hx = spec.footprint.length / 2, hz = spec.footprint.width / 2;
  const margin = 2.6, radius = 2.4;
  const loop = [];
  const corners = [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]];
  for (const [sx, sz, q] of corners) {
    for (let i = 0; i <= 10; i++) {
      const a = (q + i / 10) * (Math.PI / 2);
      loop.push(tf.toWorldXZ(sx * (hx + margin - radius) + Math.cos(a) * radius, sz * (hz + margin - radius) + Math.sin(a) * radius));
    }
  }
  // von oben gegen den Uhrzeigersinn
  const area = loop.reduce((s, a, i) => s + a[0] * loop[(i + 1) % loop.length][1] - loop[(i + 1) % loop.length][0] * a[1], 0);
  if (area > 0) loop.reverse();
  const xsIn = loop.map((p) => p[0]), zsIn = loop.map((p) => p[1]);
  const box = { x0: Math.min(...xsIn), x1: Math.max(...xsIn), z0: Math.min(...zsIn), z1: Math.max(...zsIn) };
  const inLoop = (x, z) => {
    let inside = false;
    for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
      const a = loop[i], b = loop[j];
      if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
  };
  const parts = partition(xs, zs, [...ringSegments(loop), ...ringSegments(layout.house)],
    (x, z) => (ptInPoly([x, z], layout.house) ? 'h' : inLoop(x, z) ? 's' : null), box);
  const stone = bag.standard('#d8d4c8');
  mesh(group, bag.keep(drape(parts.get('s') || [], height)), stone);
  const lid = mesh(group, bag.keep(drape(parts.get('h') || [], height)), stone, { name: 'hausflaeche' });
  lid.visible = false;

  const ring = resample([...loop, loop[0]], 0.25).slice(0, -1).map((p) => [p[0], p[1]]);
  const bottom = Math.min(...ring.map(([x, z]) => height(x, z)), layout.levels.okff - PIT_DEPTH) - 0.2;
  const C = (hex) => new THREE.Color(hex);
  const sides = bag.keep(cutFaces(ring, height, bottom, [
    { d0: 0, d1: 0.07, top: C('#bdb7a9'), bottom: C('#bdb7a9') },
    { d0: 0.07, d1: null, top: C('#e4dfd2'), bottom: C('#d2ccbd') },
  ]));
  mesh(group, sides, bag.standard('#ffffff', { vertexColors: true }), { receive: false });
  pit(group, bag, layout.house, height, layout.levels.okff - PIT_DEPTH, bag.standard('#9a9284'));
  return { group, lid, dispose: bag.dispose.bind(bag) };
}
