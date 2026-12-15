// Satteldach 35°: Tonziegel, First, Ortgang, Sparrenköpfe und halbrunde Zinkrinne am Hof,
// verdeckte Kastenrinne mit Attika bündig an der Grenze. Maße kommen aus spec.js (heights, roof).
import * as THREE from 'three';
import { createBuilder } from './builder.js';

const TILE_COVER = 0.3;   // Deckbreite, wird auf die Hauslänge aufgeteilt
const TILE_LEN = 0.4;     // Ziegellänge
const TILE_GAUGE = 0.34;  // sichtbare Länge (Lattweite), wird auf die Sparrenlänge aufgeteilt
const TILT = 0.022;       // Auflage am unteren Ende auf der Reihe darunter

// Querschnitt einer Doppelmuldenfalzpfanne (Anteil der Breite, Höhe)
const PROFILE = [[0, 0.004], [0.045, 0.022], [0.115, 0.02], [0.19, 0.004], [0.34, 0], [0.45, 0.005], [0.52, 0.017], [0.59, 0.005], [0.72, 0], [0.87, 0.004], [0.955, 0.019], [1, 0.006]];

// Grenzwandseite: Breite von Attika und Kastenrinne, davor enden die Ziegel
const BOUNDARY_GUTTER_W = 0.235;
const ATTIKA_W = 0.055;
const GUTTER_R = 0.056;

const boundaryTileZ = (layout) => layout.halfW - BOUNDARY_GUTTER_W;
// Achse der Hofrinne: knapp vor der Traufkante, bleibt in der Hülle aus spec.footprint.envelope3DLocal
const gutterZ = (layout) => layout.halfW + layout.spec.roof.overhangEast + 0.035;

function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Punkt auf der Dachfläche: d Abstand vom First entlang des Gefälles, n Abstand nach außen
function slopePoint(layout, side, x, d, n = 0) {
  const { cos, sin } = layout;
  return [x, layout.spec.heights.ridgeTopY - d * sin + n * cos, side * (d * cos + n * sin)];
}

function rows(dEnd) {
  const count = Math.round(dEnd / TILE_GAUGE);
  const pitch = dEnd / count;
  return Array.from({ length: count }, (_, i) => {
    const lower = dEnd - i * pitch;
    return [Math.max(0, lower - TILE_LEN), lower];
  });
}

function tileGeometry(width) {
  const b = createBuilder();
  const h = (i, t) => PROFILE[i][1] - 0.046 + TILT * t;
  const normals = PROFILE.map((_, i) => {
    let nx = 0;
    let ny = 0;
    for (const j of [i - 1, i]) {
      if (j < 0 || j >= PROFILE.length - 1) continue;
      const dx = (PROFILE[j + 1][0] - PROFILE[j][0]) * width;
      const dy = PROFILE[j + 1][1] - PROFILE[j][1];
      const l = Math.hypot(dx, dy);
      nx += -dy / l;
      ny += dx / l;
    }
    const l = Math.hypot(nx, ny);
    return [nx / l, ny / l, -TILT / TILE_LEN];
  });
  for (let i = 0; i < PROFILE.length - 1; i++) {
    const x0 = PROFILE[i][0] * width;
    const x1 = PROFILE[i + 1][0] * width;
    b.smoothQuad(
      'roofTile',
      [[x0, h(i, 0), 0], [x1, h(i + 1, 0), 0], [x1, h(i + 1, 1), TILE_LEN], [x0, h(i, 1), TILE_LEN]],
      [normals[i], normals[i + 1], normals[i + 1], normals[i]],
      [[x0, 0], [x1, 0], [x1, TILE_LEN], [x0, TILE_LEN]],
    );
    // Stirnkante unten: sie wirft die Schattenlinie jeder Reihe
    const n = [0, 0, 1];
    b.smoothQuad(
      'roofTile',
      [[x0, h(i, 1), TILE_LEN], [x1, h(i + 1, 1), TILE_LEN], [x1, h(i + 1, 1) - 0.022, TILE_LEN], [x0, h(i, 1) - 0.022, TILE_LEN]],
      [n, n, n, n],
      [[x0, TILE_LEN], [x1, TILE_LEN], [x1, TILE_LEN + 0.022], [x0, TILE_LEN + 0.022]],
    );
  }
  return b.geometry('roofTile');
}

function tiles(layout, material) {
  const cols = Math.round(layout.L / TILE_COVER);
  const width = layout.L / cols;
  const slopes = [
    { side: 1, rows: rows((layout.halfW + layout.spec.roof.overhangEast) / layout.cos) },
    { side: -1, rows: rows(boundaryTileZ(layout) / layout.cos) },
  ];
  const count = slopes.reduce((s, sl) => s + sl.rows.length * cols, 0);
  const mesh = new THREE.InstancedMesh(tileGeometry(width), material, count);
  mesh.name = 'dachziegel';
  const rnd = random(214);
  const m = new THREE.Matrix4();
  const color = new THREE.Color();
  const { cos, sin } = layout;
  let k = 0;
  for (const { side, rows: list } of slopes) {
    const across = new THREE.Vector3(side, 0, 0);
    const normal = new THREE.Vector3(0, cos, side * sin);
    const down = new THREE.Vector3(0, -sin, side * cos);
    for (const [d0, d1] of list) {
      for (let c = 0; c < cols; c++) {
        const x = side > 0 ? -layout.halfL + c * width : layout.halfL - c * width;
        m.makeBasis(across, normal, down.clone().multiplyScalar((d1 - d0) / TILE_LEN));
        m.setPosition(...slopePoint(layout, side, x, d0));
        mesh.setMatrixAt(k, m);
        // Brennfarbe streut von Ziegel zu Ziegel, einzelne sind dunkler
        const f = (rnd() < 0.08 ? 0.8 : 0.9) + rnd() * 0.18;
        const warm = rnd() - 0.5;
        color.setRGB(f * (1 + warm * 0.06), f * (1 - warm * 0.08), f * (1 - warm * 0.1));
        mesh.setColorAt(k, color);
        k++;
      }
    }
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  return mesh;
}

// Flache Ersatzdachhaut für quality 'low' (Ziegel kommen aus der Textur)
function flatCover(b, layout) {
  for (const [side, dEnd] of [[1, (layout.halfW + layout.spec.roof.overhangEast) / layout.cos], [-1, boundaryTileZ(layout) / layout.cos]]) {
    b.face('roofTile', [
      slopePoint(layout, side, -layout.halfL, 0, -0.012),
      slopePoint(layout, side, layout.halfL, 0, -0.012),
      slopePoint(layout, side, layout.halfL, dEnd, -0.012),
      slopePoint(layout, side, -layout.halfL, dEnd, -0.012),
    ], [0, layout.cos, side * layout.sin]);
  }
}

// Quer zur Firstachse: Umriss [z, y] von x0 bis x1 gezogen
const across = (b, mat, outline, x0, x1) => b.prism(mat, outline, (z, y, x) => [x, y, z], x0, x1);

function deck(b, layout) {
  for (const [side, zEnd] of [[1, layout.halfW + layout.spec.roof.overhangEast - 0.008], [-1, boundaryTileZ(layout)]]) {
    const top = (z, n) => layout.roofTop(z) - n / layout.cos;
    across(b, 'roofRidge', [[0, top(0, 0.078)], [side * zEnd, top(zEnd, 0.078)], [side * zEnd, top(zEnd, 0.062)], [0, top(0, 0.062)]], -layout.halfL + 0.02, layout.halfL - 0.02);
  }
}

// Ortgang: bündige Randziegel mit kurzem Lappen über der Giebelkante, darunter das Ortgangbrett
function verge(b, layout, detail) {
  const outline = [[-0.012, -0.15], [-0.012, 0], [0.008, 0.012], [0.052, 0.012], [0.074, 0.004], [0.128, -0.014], [0.128, -0.034], [0.016, -0.034], [0.016, -0.15]];
  const tri = THREE.ShapeUtils.triangulateShape(outline.map(([a, c]) => new THREE.Vector2(a, c)), []);
  let area = 0;
  outline.forEach(([a, c], i) => {
    const [a2, c2] = outline[(i + 1) % outline.length];
    area += a * c2 - a2 * c;
  });
  const sign = Math.sign(area);
  const hof = (layout.halfW + layout.spec.roof.overhangEast) / layout.cos;
  const boundary = (layout.halfW - 0.015 * layout.sin) / layout.cos;
  for (const [side, dEnd] of [[1, hof], [-1, boundary]]) {
    const list = detail ? rows(dEnd) : [[0, dEnd]];
    for (const inward of [1, -1]) {
      const edge = -inward * layout.halfL;
      for (const [d0, d1] of list) {
        const at = ([a, n], lower) => slopePoint(layout, side, edge + inward * a, lower ? d1 : d0, lower ? n : n - TILT);
        outline.forEach((p, i) => {
          const q = outline[(i + 1) % outline.length];
          const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
          const na = (sign * (q[1] - p[1])) / len;
          const nn = (-sign * (q[0] - p[0])) / len;
          b.face('roofTile', [at(p, false), at(q, false), at(q, true), at(p, true)], [inward * na, nn * layout.cos, side * nn * layout.sin]);
        });
        for (const t of tri) b.face('roofTile', t.map((i) => at(outline[i], true)), [0, -layout.sin, side * layout.cos]);
      }
    }
  }

  // Ortgangbrett zwischen Putz und Randziegel
  const hofZ = layout.halfW + layout.spec.roof.overhangEast - 0.006;
  for (const [side, zEnd] of [[1, hofZ], [-1, layout.halfW - ATTIKA_W]]) {
    const lo = (z) => layout.roofUnder(z) - 0.012;
    const hi = (z) => layout.roofTop(z) - 0.07 / layout.cos;
    const shape = [[0, lo(0)], [side * zEnd, lo(zEnd)], [side * zEnd, hi(zEnd)], [0, hi(0)]];
    across(b, 'roofWood', shape, layout.halfL - 0.025, layout.halfL + 0.005);
    across(b, 'roofWood', shape, -layout.halfL - 0.005, -layout.halfL + 0.025);
  }
}

// Offener Traufüberstand zum Hof: Sparrenköpfe, Schalung, Traufbohle
function hofEave(b, layout, detail) {
  const { halfW, halfL, roofUnder: under } = layout;
  const zWall = halfW - 0.13;
  const zEnd = halfW + layout.spec.roof.overhangEast - 0.008;
  const rafterTop = 0.172;
  const count = detail ? 16 : 9;
  for (let i = 0; i < count; i++) {
    const x = -halfL + 0.05 + (i / (count - 1)) * (layout.L - 0.1);
    // Lotschnitt am Sparrenkopf: die Unterkante der Traufe liegt bei heights.eaveHofUnderY
    across(b, 'roofWood', [
      [zWall, under(zWall)],
      [zEnd, under(zEnd)],
      [zEnd, under(zEnd) + rafterTop],
      [zWall, under(zWall) + rafterTop],
    ], x - 0.045, x + 0.045);
  }
  across(b, 'roofWood', [[zWall, under(zWall) + rafterTop], [zEnd, under(zEnd) + rafterTop], [zEnd, under(zEnd) + 0.2], [zWall, under(zWall) + 0.2]], -halfL + 0.02, halfL - 0.02);
  across(b, 'roofWood', [
    [zEnd - 0.028, under(zEnd - 0.028) + 0.2],
    [zEnd, under(zEnd) + 0.2],
    [zEnd, layout.roofTop(zEnd) - 0.075],
    [zEnd - 0.028, layout.roofTop(zEnd - 0.028) - 0.075],
  ], -halfL + 0.02, halfL - 0.02);
  // Putz bis unter die Schalung zwischen den Sparren
  const wallTop = layout.spec.heights.eaveWallY;
  across(b, 'plaster', [[zWall, wallTop], [halfW, wallTop], [halfW, under(halfW) + rafterTop], [zWall, under(zWall) + rafterTop]], -halfL + 0.004, halfL - 0.004);
}

// Grenzwand: Attika bündig, Kastenrinne dahinter, kein Überbau
function boundaryGutter(b, layout) {
  const { halfL, halfW, cos } = layout;
  const wallTop = layout.spec.heights.eaveWallY;
  const capTop = layout.spec.heights.eaveBoundaryTopY;
  const face = -halfW;
  b.box('plaster', [-halfL, wallTop, face], [halfL, capTop - 0.02, face + ATTIKA_W]);
  across(b, 'zinc', [[face, capTop - 0.02], [face + ATTIKA_W + 0.022, capTop - 0.02], [face + ATTIKA_W + 0.022, capTop - 0.012], [face, capTop]], -halfL, halfL);
  const x0 = -halfL + 0.02;
  const x1 = halfL - 0.02;
  const floor = wallTop + 0.1;
  const tileEnd = boundaryTileZ(layout);
  b.box('zinc', [x0, floor - 0.012, face + ATTIKA_W], [x1, floor, -tileEnd]);
  b.box('zinc', [x0, floor, face + ATTIKA_W], [x1, capTop - 0.02, face + ATTIKA_W + 0.006]);
  // Traufblech unter die unterste Ziegelreihe
  const lip = tileEnd - 0.07;
  b.face('zinc', [
    [x0, floor, -tileEnd],
    [x1, floor, -tileEnd],
    [x1, layout.roofTop(lip) - 0.07 / cos, -lip],
    [x0, layout.roofTop(lip) - 0.07 / cos, -lip],
  ], [0, 0.3, -1]);
}

// Vorgehängte halbrunde Rinne nur am Hof
function hofGutter(b, layout, detail) {
  const { halfL } = layout;
  const r = GUTTER_R;
  const z = gutterZ(layout);
  const y = gutterY(layout);
  const seg = detail ? 10 : 6;
  const arc = (radius, a, x) => [x, y + radius * Math.sin(a), z + radius * Math.cos(a)];
  for (let i = 0; i < seg; i++) {
    const a0 = Math.PI + (i / seg) * Math.PI;
    const a1 = Math.PI + ((i + 1) / seg) * Math.PI;
    for (const [radius, dir] of [[r, 1], [r - 0.004, -1]]) {
      const n0 = [0, dir * Math.sin(a0), dir * Math.cos(a0)];
      const n1 = [0, dir * Math.sin(a1), dir * Math.cos(a1)];
      b.smoothQuad('zinc', [arc(radius, a0, -halfL), arc(radius, a0, halfL), arc(radius, a1, halfL), arc(radius, a1, -halfL)], [n0, n0, n1, n1]);
    }
  }
  const cap = Array.from({ length: seg + 1 }, (_, i) => {
    const a = Math.PI + (i / seg) * Math.PI;
    return [r * Math.cos(a), r * Math.sin(a)];
  });
  for (const [x0, x1] of [[-halfL, -halfL + 0.006], [halfL - 0.006, halfL]]) {
    b.prism('zinc', cap, (a, c, x) => [x, y + c, z + a], x0, x1);
  }
  for (const a of [-r + 0.002, r]) b.rod('zinc', [-halfL, y, z + a], [halfL, y, z + a], a > 0 ? 0.0068 : 0.004, 6);
  if (!detail) return;
  for (let x = -halfL + 0.35; x < halfL - 0.1; x += 0.737) {
    for (let i = 0; i < seg; i++) {
      const a0 = Math.PI + (i / seg) * Math.PI;
      const a1 = Math.PI + ((i + 1) / seg) * Math.PI;
      const n0 = [0, Math.sin(a0), Math.cos(a0)];
      const n1 = [0, Math.sin(a1), Math.cos(a1)];
      b.smoothQuad('zinc', [arc(r + 0.004, a0, x - 0.014), arc(r + 0.004, a0, x + 0.014), arc(r + 0.004, a1, x + 0.014), arc(r + 0.004, a1, x - 0.014)], [n0, n0, n1, n1]);
    }
    b.rod('zinc', [x, y, z - r], [x, y + 0.075, z - r - 0.04], 0.006, 5);
  }
}

function gutterY(layout) {
  return layout.roofTop(layout.halfW + layout.spec.roof.overhangEast) - 0.05;
}

// Firstziegel mit Muffe, seitlich die Firstanschlussstreifen
function ridge(layout, material, detail) {
  const { ridgeCapRadius: R, ridgeCapLift: lift } = layout.spec.roof;
  const y = layout.spec.heights.ridgeTopY + lift;
  const count = detail ? Math.round(layout.L / 0.34) : 1;
  const len = layout.L / count;
  const collar = detail ? 0.05 : 0;
  const seg = detail ? 10 : 6;
  const limit = (105 * Math.PI) / 180;
  const b = createBuilder();
  const point = (x, r, a) => [x, r * Math.cos(a), r * Math.sin(a)];
  const bands = detail ? [[0, collar, R, R], [collar, len, R - 0.006, R - 0.004]] : [[0, len, R, R]];
  for (let i = 0; i < seg; i++) {
    const a0 = -limit + (i / seg) * 2 * limit;
    const a1 = -limit + ((i + 1) / seg) * 2 * limit;
    const n0 = [0, Math.cos(a0), Math.sin(a0)];
    const n1 = [0, Math.cos(a1), Math.sin(a1)];
    for (const [x0, x1, r0, r1] of bands) {
      b.smoothQuad('roofRidge', [point(x0, r0, a0), point(x1, r1, a0), point(x1, r1, a1), point(x0, r0, a1)], [n0, n0, n1, n1]);
    }
    // Muffenringe schließen den Versatz zwischen den Steinen
    if (!detail) continue;
    for (const [x, n] of [[collar, 1], [0, -1]]) {
      b.face('roofRidge', [point(x, R, a0), point(x, R, a1), point(x, R - 0.008, a1), point(x, R - 0.008, a0)], [n, 0, 0]);
    }
  }
  const mesh = new THREE.InstancedMesh(b.geometry('roofRidge'), material, count);
  mesh.name = 'first';
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, m.makeTranslation(-layout.halfL + i * len, y, 0));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function ridgeTrim(b, layout) {
  const { ridgeCapRadius: R, ridgeCapLift: lift } = layout.spec.roof;
  const y = layout.spec.heights.ridgeTopY + lift;
  const limit = (105 * Math.PI) / 180;
  // Endscheibe am Giebel (Firstanfänger): deckt Firststein, Anschlussstreifen und Ortgangstoß
  const w = 0.15;
  const top = (z) => layout.roofTop(z) + 0.017;
  const plate = [
    ...Array.from({ length: 11 }, (_, i) => {
      const a = -limit + (i / 10) * 2 * limit;
      return [R * Math.sin(a), y + R * Math.cos(a)];
    }),
    [w, top(w)],
    [w, top(w) - 0.11],
    [0, layout.roofTop(0) - 0.12],
    [-w, top(w) - 0.11],
    [-w, top(w)],
  ];
  for (const x of [-layout.halfL, layout.halfL]) {
    const dir = Math.sign(x);
    extrudeX(b, 'roofRidge', plate, x - dir * 0.012, x + dir * 0.016);
  }
  for (const side of [1, -1]) {
    const outer = (x) => slopePoint(layout, side, x, 0.17, -0.004);
    const inner = (x) => [x, y - 0.006, side * R * 0.9];
    const x0 = -layout.halfL + 0.01;
    const x1 = layout.halfL - 0.01;
    b.face('roofRidge', [inner(x0), inner(x1), outer(x1), outer(x0)], [0, 1, side * 0.4]);
  }
}

// Beliebiger (auch einspringender) Umriss [z, y], in x-Richtung gezogen
function extrudeX(b, mat, outline, x0, x1) {
  const pts = outline.map(([z, y]) => new THREE.Vector2(z, y));
  const sign = THREE.ShapeUtils.isClockWise(pts) ? -1 : 1;
  const lo = Math.min(x0, x1);
  const hi = Math.max(x0, x1);
  outline.forEach(([z0, y0], i) => {
    const [z1, y1] = outline[(i + 1) % outline.length];
    const len = Math.hypot(z1 - z0, y1 - y0);
    if (len < 1e-6) return;
    const nz = (sign * (y1 - y0)) / len;
    const ny = (-sign * (z1 - z0)) / len;
    b.face(mat, [[lo, y0, z0], [hi, y0, z0], [hi, y1, z1], [lo, y1, z1]], [0, ny, nz]);
  });
  for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) {
    for (const [x, n] of [[lo, -1], [hi, 1]]) b.face(mat, t.map((i) => [x, outline[i][1], outline[i][0]]), [n, 0, 0]);
  }
}

export function buildRoof({ layout, materials, quality }) {
  const detail = quality !== 'low';
  const group = new THREE.Group();
  group.name = 'dach';
  const b = createBuilder();
  deck(b, layout);
  verge(b, layout, detail);
  hofEave(b, layout, detail);
  boundaryGutter(b, layout);
  hofGutter(b, layout, detail);
  ridgeTrim(b, layout);
  if (!detail) flatCover(b, layout);
  b.build(materials, group);
  if (detail) group.add(tiles(layout, materials.get('roofTile')));
  group.add(ridge(layout, materials.get('roofRidge'), detail));
  return group;
}

// Fallrohr am Hof: Schwanenhals zurück an die Wand, unten mit Auslaufbogen
export function buildDownpipe({ layout, materials, ground }) {
  const group = new THREE.Group();
  group.name = 'fallrohr';
  const b = createBuilder();
  const x = layout.halfL - 0.36;
  const z = gutterZ(layout);
  const yOut = gutterY(layout) - GUTTER_R;
  const wall = layout.halfW + 0.062;
  const floor = ground(x, wall + 0.06);
  const pts = [
    [x, yOut + 0.012, z],
    [x, yOut - 0.08, z],
    [x, yOut - 0.42, wall],
    [x, floor + 0.24, wall],
    [x, floor + 0.09, wall + 0.12],
  ].map((p) => new THREE.Vector3(...p));
  const path = new THREE.CurvePath();
  let last = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const a = p.clone().add(pts[i - 1].clone().sub(p).setLength(0.06));
    const c = p.clone().add(pts[i + 1].clone().sub(p).setLength(0.06));
    path.add(new THREE.LineCurve3(last, a));
    path.add(new THREE.QuadraticBezierCurve3(a, p, c));
    last = c;
  }
  path.add(new THREE.LineCurve3(last, pts[pts.length - 1]));
  const tube = new THREE.TubeGeometry(path, 120, 0.042, 10, false);
  const uv = tube.attributes.uv;
  const length = path.getLength();
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 2 * Math.PI * 0.042, uv.getX(i) * length);
  const mesh = new THREE.Mesh(tube, materials.get('zinc'));
  mesh.name = 'fallrohr:rohr';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  // Rinnenstutzen und Rohrschellen
  b.rod('zinc', [x, yOut - 0.02, z], [x, yOut + 0.016, z], 0.05, 10);
  const hi = yOut - 0.6;
  for (const y of [hi, (hi + floor) / 2, floor + 0.55]) {
    if (y < floor + 0.4) continue;
    b.rod('zinc', [x, y - 0.016, wall], [x, y + 0.016, wall], 0.049, 10);
    b.rod('zinc', [x, y, layout.halfW], [x, y, wall], 0.012, 6);
  }
  b.build(materials, group);
  return group;
}
