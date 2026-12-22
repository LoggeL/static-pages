import { add, cross, dot, len, mad, mix, mul, norm, sub, TAU } from '../math.js';
import { LAYER, MAT } from './builder.js';
import { frame, hatch, insetEach, Kit, lamp, louvre, middle, move, newell, planesOf, plates, seams, solid, split, turnY, turnZ } from './turrets.js';

const FWD = [0, 0, -1], BACK = [0, 0, 1], UP = [0, 1, 0], DOWN = [0, -1, 0], RIGHT = [1, 0, 0];

/* ------------------------------------------------------------------ */
/* Shapes for airframes                                                */
/* ------------------------------------------------------------------ */

/** Symmetric cross-section from its right half, listed from top to bottom. */
const section = (z, half) => [...half.map(([x, y]) => [x, y, z]), ...half.slice().reverse().map(([x, y]) => [-x, y, z])];
const octagon = (cx, cy, r, z, k = 0.42) => [[k, 1], [1, k], [1, -k], [k, -1], [-k, -1], [-1, -k], [-1, k], [-k, 1]].map(([x, y]) => [cx + x * r, cy + y * r, z]);

/**
 * Skin over cross-sections running from the nose to the tail, split into flush plates with dark seams.
 * style(band, facet, centre, normal) returns a material slot, or undefined for an opening. seam 0 = no joints.
 */
function loft(b, rings, style, { seam = 0.014, cuts = [], caps = [true, true] } = {}) {
  const n = rings[0].length, faces = [];
  for (let k = 0; k + 1 < rings.length; k++) {
    for (let j = 0; j < n; j++) {
      const i = (j + 1) % n, A = rings[k], B = rings[k + 1];
      const pts = [A[j], B[j], B[i], A[i]].filter((p, q, all) => len(sub(p, all[(q + 1) % 4])) > 1e-4);
      if (pts.length > 2 && style(k, j, middle(pts)) !== undefined) faces.push({ k, j, pts, n: newell(pts) });
    }
  }
  b.skin = true;
  if (seam) for (const f of faces) plates(b, [f], typeof cuts === 'function' ? cuts(f.k, f.j) : cuts, (m) => style(f.k, f.j, m), { flush: seam, min: 0.004 });
  else for (const f of faces) b.part(style(f.k, f.j, middle(f.pts))).poly(f.pts, 235, f.n);
  b.part(MAT.DARK);
  if (caps[0]) b.poly(rings[0], 170);
  if (caps[1]) b.poly(rings[rings.length - 1].slice().reverse(), 150);
  b.skin = false;
}

/** Cross-section of a loft at any z between its rings. */
function sectionAt(rings, z) {
  for (let k = 0; k + 1 < rings.length; k++) {
    const a = rings[k][0][2], c = rings[k + 1][0][2];
    if (z >= a && z <= c) return rings[k].map((p, i) => mix(p, rings[k + 1][i], (z - a) / (c - a)));
  }
  return rings[0];
}

/** Hull section closed over the dorsal volume that sits on it. */
function fullSection(hull, top, z) {
  const a = sectionAt(hull, z), n = a.length / 2;
  if (z < top[0][0][2]) return a;
  const c = sectionAt(top, z);
  return [c[0], c[1], ...a.slice(1, 2 * n - 1), c[4], c[5]];
}

/**
 * Wing, fin or tailplane: planform [[x, z], ...] in the XZ plane with thickness +-t(x) and wedge edges.
 * edges[i] is the wedge width of the edge from point i to i+1 (0 = square cut). Returns the flat upper and lower faces.
 */
function blade(b, plan, t, edges, { mat = MAT.PAINT2, shell = null } = {}) {
  let pts = plan.map(([x, z]) => [x, 0, z]), e = edges;
  if (newell(pts)[1] < 0) { pts = pts.slice().reverse(); const k = pts.length; e = pts.map((_, i) => edges[(2 * k - 2 - i) % k]); }
  const flat = insetEach(pts, UP, e);
  const top = flat.map((p) => [p[0], t(p[0]), p[2]]), low = flat.map((p) => [p[0], -t(p[0]), p[2]]);
  b.skin = true;
  if (shell !== null) { b.part(shell).poly(top, 230); b.poly(low.slice().reverse(), 200); }
  b.part(mat);
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    if (e[i] === 0) { b.poly([low[i], low[j], top[j], top[i]], 160); continue; }
    b.poly([pts[i], pts[j], top[j], top[i]], 235); b.poly([pts[j], pts[i], low[i], low[j]], 200);
  }
  b.skin = false;
  return [{ n: newell(top), pts: top }, { n: mul(newell(low), -1), pts: low.slice().reverse() }];
}

/** Plates on the faces of a blade: [x cuts], [z cuts or planes], style. */
const cover = (b, faces, cuts, style, seam) => { b.skin = true; plates(b, faces, cuts, style, { flush: seam, min: 0.004 }); b.skin = false; };

/** Attitude thruster quad on a surface. dirs are nozzle directions in the local frame of the block. */
function rcs(b, o, n, dirs, s = 1, f = FWD) {
  b.put(frame(o, n, f), () => {
    b.part(MAT.PAINT2, true).brush({ side: [[-0.17 * s, -0.03], [-0.11 * s, 0.08 * s], [0.11 * s, 0.08 * s], [0.17 * s, -0.03]], x: [-0.09 * s, 0.09 * s] }, { skip: (m) => m[1] < -0.9 });
    b.part(MAT.DARK, true);
    for (const d of dirs) b.lathe(mad([0, 0.045 * s, 0], d, 0.05 * s), d, [[0.02 * s, 0.022 * s], [0.13 * s, 0.05 * s], [0.05 * s, 0]], 5);
  });
}

/** Thin formation light from p to q. */
const strip = (b, p, q, n, w = 0.035) => b.part(MAT.LAMP, true).bar(p, q, w, 0.016, n);

/** Engine bell with throat, cooled liner, petals and actuators; exhaust along +Z. z0 = root, z1 = exit. */
function bell(b, x, y, z0, z1, r, seg = 14, rods = 5) {
  const L = z1 - z0, o = [x, y, z0];
  b.part(MAT.DARK).lathe(o, BACK, [[-0.1, r * 1.12], [L * 0.16, r * 1.16], [L * 0.2, r * 0.95]], seg);
  b.part(MAT.STEEL).lathe(o, BACK, [[L * 0.15, r * 0.94], [L * 0.45, r * 1.1], [L, r * 1.03], [L, r * 0.97]], seg);
  b.part(MAT.PIPE).lathe(o, BACK, [[L, r * 0.97], [L * 0.62, r * 0.85], [L * 0.26, r * 0.55]], seg, { ao: 150 });
  b.part(MAT.NOZZLE).lathe(o, BACK, [[L * 0.26, r * 0.55], [L * 0.12, r * 0.36], [L * 0.07, 0]], seg);
  b.part(MAT.DARK, true);
  for (let i = 0; i < rods; i++) {
    const a = ((i + 0.5) / rods) * TAU, d = [Math.cos(a), Math.sin(a), 0];
    b.bar(mad([x, y, z0 + L * 0.16], d, r * 1.12), mad([x, y, z0 + L * 0.72], d, r * 1.1), r * 0.12, r * 0.12, d, false);
  }
}

/** Seated pilot, hips at the local origin, facing -Z. */
function pilot(b, x, y, z) {
  b.put(move(x, y, z), () => {
    // Seat with headrest, then suit, harness, helmet.
    b.part(MAT.DARK, true).brush({ side: [[0.06, -0.1], [0.16, 0.95], [0.28, 0.95], [0.24, -0.1]], x: [-0.24, 0.24] }, { skip: (n) => n[1] < -0.9 });
    b.brush({ x: [-0.24, 0.24], y: [-0.2, -0.08], z: [-0.42, 0.24] }, { skip: (n) => n[1] < -0.9 });
    b.part(MAT.STEEL, true).brush({ side: [[0.02, 0.6], [0.04, 0.84], [0.17, 0.84], [0.14, 0.6]], x: [-0.13, 0.13] });
    b.part(MAT.FABRIC, true).brush({ side: [[-0.12, -0.08], [-0.16, 0.3], [-0.08, 0.5], [0.08, 0.5], [0.08, -0.08]], front: [[-0.17, -0.08], [-0.22, 0.42], [-0.12, 0.52], [0.12, 0.52], [0.22, 0.42], [0.17, -0.08]] }, { skip: (n) => n[1] < -0.9 || n[2] > 0.9 });
    b.both(() => {
      b.bar([0.23, 0.42, 0], [0.28, 0.16, -0.12], 0.11, 0.11, FWD, false); b.bar([0.28, 0.18, -0.08], [0.22, 0.14, -0.4], 0.09, 0.09, UP);
      b.bar([0.1, 0, -0.05], [0.13, 0.12, -0.48], 0.15, 0.14, UP); b.bar([0.13, 0.1, -0.44], [0.13, -0.28, -0.7], 0.11, 0.11, UP, false);
    });
    b.part(MAT.STRIPE, true); for (const s of [-1, 1]) b.bar([s * 0.1, 0.51, -0.075], [s * 0.05, 0.02, -0.15], 0.05, 0.02, [0, 0.2, -1], false);
    b.part(MAT.PAINT, true).lathe([0, 0.49, -0.02], UP, [[0, 0.1], [0.06, 0.13], [0.16, 0.155], [0.27, 0.12], [0.33, 0]], 8);
    b.lens().brush({ side: [[-0.12, 0.58], [-0.185, 0.61], [-0.19, 0.69], [-0.14, 0.76], [-0.04, 0.76], [-0.04, 0.58]], front: [[-0.12, 0.58], [-0.13, 0.7], [-0.08, 0.76], [0.08, 0.76], [0.13, 0.7], [0.12, 0.58]] }, { skip: (n) => n[2] > 0.9 });
  });
}

/**
 * Open cockpit tub under a framed canopy. Canopy rings are right halves [sill, shoulder, top].
 * The panes go into a separate builder, so a renderer without transparency simply leaves them out.
 */
function cockpit(b, glass, { rings, floor, foot, nose, crew, bar = 0.05, sideBar = false }) {
  const first = rings[0], last = rings[rings.length - 1];
  const z0 = first.z, z1 = last.z, s0 = first.p[0], s1 = last.p[0];
  b.part(MAT.DARK).poly([[-foot, floor, z0], [-foot, floor, z1], [foot, floor, z1], [foot, floor, z0]], 130);
  b.part(MAT.MACHINE);
  b.both(() => b.poly([[s0[0], s0[1], z0], [foot, floor, z0], [foot, floor, z1], [s1[0], s1[1], z1]], 150));
  b.poly([[-foot, floor, z0], [foot, floor, z0], [s0[0], s0[1], z0], [nose[0], nose[1], z0], [-nose[0], nose[1], z0], [-s0[0], s0[1], z0]], 120);
  b.part(MAT.DARK).poly([[foot, floor, z1], [-foot, floor, z1], ...last.p.map(([x, y]) => [-x, y, z1]), ...last.p.slice().reverse().map(([x, y]) => [x, y, z1])], 170);
  // Instrument panel under a glare shield, side consoles.
  const zp = z0 + (z1 - z0) * 0.32, w = s0[0] * 0.86, yp = s0[1] + 0.02;
  b.part(MAT.DARK, true).brush({ side: [[z0 + 0.05, yp - 0.3], [z0 + 0.05, yp + 0.03], [zp, yp + 0.13], [zp + 0.05, yp + 0.09], [zp - 0.06, yp - 0.4]], x: [-w, w] }, { skip: (n) => n[2] < -0.9 });
  const count = crew.length > 1 ? 5 : 3;
  for (let i = 0; i < count; i++) {
    const c = -w + ((i + 0.5) / count) * 2 * w, h = (w / count) * 0.84, q = 0.225;
    b.part(MAT.SCREEN, true).poly([[c - h, yp - 0.21, zp - 0.012], [c + h, yp - 0.21, zp - 0.012], [c + h, yp - 0.21 + q, zp + 0.043], [c - h, yp - 0.21 + q, zp + 0.043]], 255);
  }
  b.both(() => {
    b.part(MAT.DARK, true).brush({ x: [foot * 0.72, foot + 0.06], y: [floor, floor + 0.42], z: [zp + 0.1, z1 - 0.35] }, { skip: (n) => n[1] < -0.9 });
    b.part(MAT.SCREEN, true).poly([[foot * 0.76, floor + 0.425, zp + 0.5], [foot + 0.02, floor + 0.425, zp + 0.5], [foot + 0.02, floor + 0.425, zp + 0.2], [foot * 0.76, floor + 0.425, zp + 0.2]], 255);
  });
  for (const x of crew) pilot(b, x, floor + 0.22, z1 - 0.52);
  // Frames: bows across, rails along.
  const P = (r, i, s) => [r.p[i][0] * s, r.p[i][1], r.z];
  b.part(MAT.PAINT2);
  rings.forEach((r, k) => {
    if (k === 0) return;
    const line = [P(r, 0, 1), P(r, 1, 1), P(r, 2, 1), P(r, 2, -1), P(r, 1, -1), P(r, 0, -1)];
    for (let i = 0; i < 5; i++) b.bar(line[i], line[i + 1], bar * 1.7, bar, norm(sub(mix(line[i], line[i + 1], 0.5), [0, s0[1], r.z])), false);
  });
  for (let k = 0; k + 1 < rings.length; k++) {
    for (const s of [1, -1]) {
      for (const i of k === 0 || sideBar ? [0, 1, 2] : [0, 2]) b.bar(P(rings[k], i, s), P(rings[k + 1], i, s), i === 0 ? bar * 1.8 : bar, bar, i === 2 ? UP : [s, 0.6, 0], false);
    }
    const a = section(rings[k].z, rings[k].p.slice().reverse()), c = section(rings[k + 1].z, rings[k + 1].p.slice().reverse()), n = a.length;
    for (let j = 0; j < n; j++) {
      if (j === 2) continue;
      const i = (j + 1) % n;
      glass.part(MAT.WINDOW).poly([a[j], c[j], c[i], a[i]], 255);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Ordnance                                                            */
/* ------------------------------------------------------------------ */

/** Missile body centred on the origin, seeker to -Z. detail 0 is the version that hangs under a wing. */
function missile(b, L, r, detail) {
  const o = [0, 0, L / 2], seg = detail ? 11 : 7;
  const tube = (mat, ...profile) => b.part(mat).lathe(o, FWD, profile.map(([t, q]) => [t, q * r]), seg);
  if (detail) {
    tube(MAT.STEEL, [0.02, 0.62], [0, 0.72], [0.16, 0.8]);
    tube(MAT.NOZZLE, [0.26, 0], [0.02, 0.62]);
    tube(MAT.PAINT2, [0.14, 0.8], [0.2, 1], [L * 0.4, 1]);
    tube(MAT.DARK, [L * 0.4, 1], [L * 0.4, 0.93], [L * 0.408, 0.93], [L * 0.408, 1]);
    tube(MAT.PAINT, [L * 0.408, 1], [L * 0.47, 1]); tube(MAT.HAZARD, [L * 0.47, 1], [L * 0.49, 1]); tube(MAT.PAINT, [L * 0.49, 1], [L * 0.7, 1]);
  } else {
    tube(MAT.DARK, [0.25, 0], [0.02, 0.75], [0.12, 1]);
    tube(MAT.PAINT2, [0.12, 1], [L * 0.4, 1]); tube(MAT.PAINT, [L * 0.4, 1], [L * 0.7, 1]);
  }
  tube(MAT.STRIPE, [L * 0.7, 1], [L * 0.735, 1]);
  tube(MAT.PAINT, [L * 0.735, 1], [L * 0.88, 1]);
  if (detail) tube(MAT.DARK, [L * 0.88, 1], [L * 0.882, 0.96], [L * 0.93, 0.86], [L * 0.965, 0.64], [L * 0.985, 0.42]);
  else tube(MAT.DARK, [L * 0.88, 1], [L * 0.95, 0.74], [L * 0.985, 0.42]);
  b.lens().lathe(o, FWD, (detail ? [[0.985, 0.42], [0.995, 0.26], [1, 0]] : [[0.985, 0.42], [1, 0]]).map(([t, q]) => [t * L, q * r]), seg);
}

/** Cruciform fins. outline = [[distance from the tail, radius], ...] with the root last; wedge edges only when detailed. */
function fins(b, L, outline, count, t, phase = 0, mat = MAT.PAINT2, detail = 1) {
  const plan = outline.map(([a, q]) => [q, L / 2 - a]);
  for (let i = 0; i < count; i++) {
    b.put(turnZ((i / count) * TAU + phase), () => {
      if (detail) blade(b, plan, () => t, [t * 2.5, t * 1.2, t * 2.5, 0], { mat, shell: mat });
      else b.part(mat).brush({ plan, y: [-t, t] }, { skip: (n) => n[0] < -0.9 });
    });
  }
}

function shortMissile(b, L = 4.5, r = 0.16) {
  missile(b, L, r, 0);
  fins(b, L, [[0.1, r * 0.9], [0.2, 0.44], [0.42, 0.44], [0.8, r * 0.9]], 4, 0.014, TAU / 8, MAT.PAINT2, 0);
}

/** Drifting sensor mine: faceted shell in two halves, sensor horns all around, status lamps at both poles. */
function mine() {
  const b = new Kit(711, 4), R = 0.7;
  const shell = [[0.05, 0.95], [0.05, 1], [0.34, 0.93], [0.68, 0.72], [0.9, 0.42], [0.96, 0.2]].map(([t, q]) => [t * R, q * R]);
  for (const s of [1, -1]) {
    const d = [0, s, 0];
    b.part(s > 0 ? MAT.PAINT : MAT.PAINT2).lathe([0, 0, 0], d, shell, 10, { flat: true });
    b.part(MAT.DARK).lathe([0, 0, 0], d, [[0.96 * R, 0.2 * R], [1.04 * R, 0.19 * R], [1.04 * R, 0.13 * R], [0.98 * R, 0]], 8);
    b.part(MAT.STRIPE, true).lathe([0, 0, 0], d, [[0.36 * R, 0.929 * R], [0.46 * R, 0.867 * R]], 10, { flat: true });
    lamp(b, [0, s * R * 1.0, 0], d, 0.085);
  }
  b.part(MAT.DARK).lathe([0, 0, 0], UP, [[-0.05 * R, 0.97 * R], [0.05 * R, 0.97 * R]], 20);
  b.part(MAT.STEEL, true); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; b.put(turnY(a, 0, 0, 0), () => b.box(0, 0, -0.985 * R, 0.07, 0.075, 0.035)); }
  // Horns: six on the equator, four above, four below.
  const horns = [...Array(6)].map((_, i) => [(i / 6) * TAU, 0]);
  for (let i = 0; i < 4; i++) for (const s of [1, -1]) horns.push([((i + 0.5) / 4) * TAU, s * 0.82]);
  for (const [a, e] of horns) {
    const d = [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
    b.part(MAT.DARK).lathe([0, 0, 0], d, [[R * 0.88, 0.13], [R * 1.05, 0.115], [R * 1.08, 0.07]], 7);
    b.part(MAT.STEEL).lathe([0, 0, 0], d, [[R * 1.04, 0.062], [1.05, 0.03], [1.05, 0.05], [1.12, 0.045], [1.2, 0]], 6);
  }
  // Seekers between the horns.
  for (let i = 0; i < 3; i++) { const a = ((i + 0.25) / 3) * TAU, d = norm([Math.sin(a), 0.42, -Math.cos(a)]); b.part(MAT.STEEL, true).lathe([0, 0, 0], d, [[R * 0.9, 0.11], [R * 1.0, 0.1], [R * 1.0, 0.075]], 9); b.lens().lathe([0, 0, 0], d, [[R * 1.0, 0.075], [R * 1.03, 0.045], [R * 1.05, 0]], 9); }
  return { body: b.finish(1), length: 2.4, nozzle: [0, 0, 1.2] };
}

/** Decoy: canister with unfolded reflector petals, a heat source at the tail and a bundle of foil. */
function decoy() {
  const b = new Kit(721, 5), L = 1.3, r = 0.17, o = [0, 0, L / 2];
  b.part(MAT.STEEL).lathe(o, FWD, [[0.02, r * 0.62], [0, r * 0.8], [0.09, r]], 10);
  b.part(MAT.NOZZLE).lathe(o, FWD, [[0.14, 0], [0.02, r * 0.62]], 10);
  b.part(MAT.PAINT).lathe(o, FWD, [[0.09, r], [0.42, r]], 10); b.part(MAT.HAZARD).lathe(o, FWD, [[0.42, r], [0.52, r]], 10);
  b.part(MAT.DARK).lathe(o, FWD, [[0.52, r], [0.52, r * 0.7], [0.84, r * 0.7], [0.84, r]], 10);
  b.part(MAT.PAINT2).lathe(o, FWD, [[0.84, r], [1.12, r], [1.24, r * 0.7]], 10);
  b.lens().lathe(o, FWD, [[1.24, r * 0.7], [1.29, r * 0.42], [L, 0]], 10);
  // Foil streaming out of the open bay, petals with corner reflectors.
  b.part(MAT.STEEL, true);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, d = [Math.cos(a), Math.sin(a), 0], z = -0.02 - (i % 3) * 0.09, l = 0.26 + (i % 4) * 0.05; b.bar(mad([0, 0, z], d, r * 0.6), mad([0, 0, z + 0.1], d, r + l), 0.05, 0.006, BACK); }
  for (let i = 0; i < 4; i++) b.put(turnZ((i + 0.5) / 4 * TAU), () => {
    b.part(MAT.PAINT2).brush({ side: [[-0.12, r * 0.95], [-0.16, r * 1.1], [0.3, 0.47], [0.34, 0.45]], x: [-0.085, 0.085] });
    b.part(MAT.STRIPE, true).box(0, 0.37, 0.165, 0.087, 0.03, 0.05);
  });
  return { body: b.finish(1), length: L, nozzle: [0, 0, L / 2] };
}

/** 'missile' | 'torpedo' | 'mine' | 'decoy' */
export function buildMissile(type) {
  if (type === 'mine') return mine();
  if (type === 'decoy') return decoy();
  if (type === 'torpedo') {
    const b = new Kit(701, 3), L = 8, r = 0.3;
    missile(b, L, r, 1);
    fins(b, L, [[0.12, r * 0.9], [0.05, 0.74], [0.55, 0.74], [1.15, r * 0.9]], 4, 0.028, TAU / 8);
    // Strapped booster tanks, divert thrusters amidships, conduits, armoured shoulder.
    for (let i = 0; i < 4; i++) {
      b.put(turnZ((i / 4) * TAU), () => {
        b.part(MAT.STEEL).lathe([r + 0.06, 0, L / 2 - 0.35], FWD, [[0, 0.03], [0.06, 0.11], [1.75, 0.11], [1.95, 0.03]], 6);
        b.part(MAT.DARK, true).lathe([r - 0.03, 0, -1.55], RIGHT, [[0, 0.075], [0.08, 0.07], [0.02, 0]], 6);
        b.part(MAT.PAINT2, true).bar([0.215, 0.215, 1.75], [0.215, 0.215, -2.4], 0.07, 0.05, [1, 1, 0]);
      });
    }
    b.part(MAT.PAINT2).lathe([0, 0, L / 2], FWD, [[5.36, r], [5.42, r * 1.06], [5.66, r * 1.06], [5.72, r]], 12);
    return { body: b.finish(1), length: L, nozzle: [0, 0, L / 2] };
  }
  const b = new Kit(702, 4), L = 4.5, r = 0.16;
  missile(b, L, r, 1);
  fins(b, L, [[0.08, r * 0.9], [0.05, 0.47], [0.3, 0.47], [0.62, r * 0.9]], 4, 0.014, TAU / 8);
  fins(b, L, [[1.5, r * 0.9], [1.62, 0.34], [2.2, 0.34], [2.95, r * 0.9]], 4, 0.012, TAU / 8, MAT.PAINT);
  for (const s of [-1, 1]) b.part(MAT.PAINT2, true).bar([s * r, 0, 1.6], [s * r, 0, -1.2], 0.05, 0.035, [s, 0, 0]);
  return { body: b.finish(1), length: L, nozzle: [0, 0, L / 2] };
}

/* ------------------------------------------------------------------ */
/* Interceptor: slim chined hull, one pilot, two engines, swept wings   */
/* ------------------------------------------------------------------ */

function interceptor() {
  const b = new Kit(501, 2.6), glass = new Kit(502, 2.6);
  const hull = [
    section(-6.72, [[0.05, 0], [0.1, -0.03], [0.14, -0.1], [0.1, -0.17], [0.05, -0.2]]),
    section(-5.5, [[0.16, 0.19], [0.36, 0.09], [0.56, -0.13], [0.38, -0.37], [0.16, -0.44]]),
    section(-4.1, [[0.28, 0.42], [0.54, 0.28], [0.86, -0.08], [0.6, -0.5], [0.28, -0.6]]),
    section(-1.6, [[0.34, 0.58], [0.66, 0.4], [1.2, -0.02], [0.84, -0.62], [0.42, -0.76]]),
    section(0.6, [[0.46, 0.72], [0.9, 0.5], [1.66, 0.04], [1.1, -0.68], [0.6, -0.86]]),
    section(3.4, [[0.5, 0.74], [0.95, 0.5], [1.62, 0.04], [1.1, -0.64], [0.6, -0.8]]),
    section(5.3, [[0.42, 0.56], [0.8, 0.4], [1.2, 0.02], [0.85, -0.44], [0.45, -0.56]]),
  ];
  const open = (k, j) => k === 2 && (j === 0 || j === 8 || j === 9);
  loft(b, hull, (k, j, m) => {
    if (open(k, j) || (j === 9 && (k === 3 || k === 4))) return undefined;   // cockpit, spine
    if (j === 4 && k >= 1) return Math.abs(m[0]) < 0.62 && ((m[2] > -4.0 && m[2] < -2.7) || (m[2] > 1.0 && m[2] < 2.9)) ? MAT.PAINT2 : MAT.PAINT;
    if (k === 1 && m[2] > -5.05 && m[2] < -4.75) return MAT.STRIPE;
    return j >= 3 && j <= 5 ? MAT.PAINT2 : MAT.PAINT;
  }, {
    cuts: (k, j) => {
      if (k === 1) return j === 4 ? [] : seams(2, -5.05, -4.8);
      if (j === 4 && k === 2) return [...seams(2, -3.95, -2.75), ...seams(0, 0)];
      if (j === 4 && k === 4) return [...seams(2, 1.05, 2.85), ...seams(0, 0)];
      if (k === 2) return seams(2, -2.7);
      return k === 3 ? seams(2, -0.6) : k === 4 ? seams(2, 2.0) : [];
    },
  });
  // Gear doors, flush in flight, with hinge blocks; blade aerials.
  const belly = (x, z) => [x, z < -1.6 ? -0.6 - (z + 4.1) * 0.064 : -0.76 - (z + 1.6) * 0.0455, z];
  b.both(() => {
    b.part(MAT.PAINT, true).panel([belly(0.02, -3.85), belly(0.24, -3.85), belly(0.24, -2.85), belly(0.02, -2.85)], 0.02, 0, 0.02, 0);
    b.part(MAT.PAINT, true).panel([[0.05, -0.852, 1.1], [0.52, -0.852, 1.1], [0.52, -0.825, 2.8], [0.05, -0.825, 2.8]], 0.025, 0, 0.02, 0);
    b.part(MAT.STEEL, true); for (const z of [1.35, 2.5]) b.box(0.56, -0.85, z, 0.05, 0.03, 0.07, false);
  });
  b.part(MAT.STEEL, true); for (const z of [-0.6, 3.5]) b.brush({ side: [[z, -0.75], [z + 0.12, -1.02], [z + 0.24, -1.02], [z + 0.34, -0.75]], x: [-0.015, 0.015] }, { skip: (n) => n[1] > 0.9 });
  // Nose sensor and seeker window.
  b.part(MAT.DARK).lathe([0, -0.1, -6.7], FWD, [[0, 0.13], [0.14, 0.1], [0.27, 0.04], [0.28, 0]], 8);
  b.part(MAT.STEEL, true).lathe([0, -0.5, -4.85], [0, -1, -0.15], [[-0.05, 0.17], [0.05, 0.17], [0.08, 0.14]], 9);
  b.lens().lathe([0, -0.5, -4.85], [0, -1, -0.15], [[0.08, 0.14], [0.16, 0.1], [0.2, 0]], 9);

  // Dorsal spine from the seat bulkhead to the tail.
  const spine = [
    section(-1.6, [[0.22, 1.0], [0.5, 0.82], [0.66, 0.4]]), section(-0.5, [[0.25, 1.05], [0.54, 0.86], [0.78, 0.46]]),
    section(2.2, [[0.22, 0.98], [0.46, 0.84], [0.72, 0.56]]), section(4.9, [[0.12, 0.7], [0.24, 0.62], [0.4, 0.5]])];
  loft(b, spine, (k, j) => (j === 2 ? undefined : j === 5 && k === 1 ? MAT.PAINT2 : MAT.PAINT), { caps: [false, true], cuts: (k) => (k === 1 ? seams(2, 0.9) : []) });
  louvre(b, frame([0, 1.055, 0.35], [0, 1, 0.03]), 0.17, 0.42, 5);
  b.part(MAT.STEEL, true).lathe([0, 0.98, 1.9], [0, 1, 0.3], [[0, 0.03], [0.6, 0.01]], 4);

  b.tag = 'cockpit';
  cockpit(b, glass, {
    rings: [{ z: -4.1, p: [[0.52, 0.29], [0.38, 0.38], [0.2, 0.43]] }, { z: -3.2, p: [[0.585, 0.335], [0.47, 0.74], [0.2, 0.88]] },
      { z: -2.35, p: [[0.625, 0.375], [0.51, 0.84], [0.22, 1.02]] }, { z: -1.6, p: [[0.66, 0.4], [0.5, 0.82], [0.22, 1.0]] }],
    floor: -0.42, foot: 0.42, nose: [0.28, 0.42], crew: [0],
  });

  b.both((s) => {
    const side = s > 0 ? 'R' : 'L';
    // Cannon in a cheek fairing.
    b.tag = 'body';
    b.part(MAT.PAINT2).brush({ side: [[-4.7, -0.34], [-4.4, -0.2], [-2.6, -0.16], [-2.0, -0.34], [-2.6, -0.56], [-4.4, -0.56]], plan: [[0.6, -4.7], [0.92, -4.35], [1.02, -2.6], [0.8, -2.0], [0.6, -2.0]] }, { bevel: 0.05, skip: (n) => n[0] < -0.9 });
    b.part(MAT.STEEL).lathe([0.76, -0.36, -4.5], FWD, [[0, 0.075], [0.45, 0.07], [0.47, 0.045], [1.3, 0.04], [1.3, 0.055], [1.45, 0.055], [1.45, 0.03], [1.2, 0]], 7);
    rcs(b, [0.42, 0.03, -5.35], [0.65, 0.76, 0], [[0, 1, 0], [1, 0.2, 0]], 0.85);
    rcs(b, [0.42, -0.33, -5.35], [0.65, -0.76, 0], [[0, 1, 0], [-1, 0.2, 0]], 0.85);
    strip(b, [0.8, 0.14, -3.1], [0.86, 0.16, -2.6], [0.75, 0.66, 0]);
    lamp(b, [0.5, 0.74, 0.0], [0.5, 0.86, 0], 0.03);

    // Wing with drooped tip, tip pod and two missile rails.
    b.tag = `wing${side}`;
    b.put(turnZ(-0.12, 1.4, 0.06, 0), () => {
      const t = (x) => 0.135 - x * 0.022;
      const plan = [[0, -0.9], [1.0, 0.75], [3.5, 2.75], [3.5, 4.0], [0.9, 4.3], [0, 4.15]];
      const faces = blade(b, plan, t, [0.22, 0.2, 0, 0.12, 0.12, 0]);
      // the upper faces have a concave corner at the kink, so the first joint runs through it
      const kink = faces[0].pts.reduce((a, q) => (Math.hypot(q[0] - 1.05, q[2] - 0.95) < Math.hypot(a[0] - 1.05, a[2] - 0.95) ? q : a));
      const cut = [...seams(0, kink[0], 2.35, 2.7), ...seams(2, 3.35)];
      cover(b, faces, cut, (m) => (m[0] > 2.35 && m[0] < 2.7 ? MAT.STRIPE : m[2] > 3.35 ? MAT.PAINT2 : MAT.PAINT), 0.012);
      loft(b, [octagon(3.6, 0, 0.05, 1.7), octagon(3.6, 0, 0.17, 2.2), octagon(3.6, 0, 0.19, 4.2), octagon(3.6, 0, 0.1, 4.75)], (k, j) => (j >= 2 && j <= 4 ? MAT.PAINT2 : MAT.PAINT), { seam: 0 });
      rcs(b, [3.6, 0.18, 4.0], UP, [[0, 1, 0], [0, 0.25, 1]], 0.75);
      rcs(b, [3.6, -0.18, 4.0], DOWN, [[0, 1, 0], [0, 0.25, 1]], 0.75);
      lamp(b, [3.79, 0, 2.9], RIGHT, 0.045);
      for (const [x, z] of [[1.15, 1.7], [2.2, 2.6]]) {
        b.part(MAT.PAINT2).brush({ side: [[z - 1.0, -0.05], [z - 0.7, -0.33], [z + 1.0, -0.33], [z + 1.3, -0.05]], x: [x - 0.045, x + 0.045] }, { skip: (n) => n[1] > 0.9 });
        b.part(MAT.STEEL, true).box(x, -0.345, z, 0.06, 0.025, 1.35);
        b.put(move(x, -0.54, z - 0.3), () => shortMissile(b));
      }
    });

    // Engine nacelle, bell, canted radiator fin, ventral strake.
    b.tag = `eng${side}`;
    const ex = 1.06, ey = 0.02;
    loft(b, [octagon(ex, ey, 0.3, 1.7), octagon(ex, ey, 0.66, 2.7), octagon(ex, ey, 0.74, 4.6), octagon(ex, ey, 0.7, 5.6), octagon(ex, ey, 0.6, 5.95)],
      (k, j, m) => (k === 2 && j !== 7 && j !== 3 ? MAT.DARK : k === 1 && m[2] > 4.3 ? MAT.STRIPE : j >= 2 && j <= 4 ? MAT.PAINT2 : MAT.PAINT), { cuts: (k) => (k === 1 ? seams(2, 4.3) : []) });
    b.part(MAT.RADIATOR, true);
    for (let i = 0; i < 5; i++) b.box(ex + 0.74, ey, 4.72 + i * 0.16, 0.05, 0.26, 0.03);
    bell(b, ex, ey, 5.9, 6.98, 0.47);
    b.put([[Math.cos(1.13), Math.sin(1.13), 0], [Math.sin(1.13), -Math.cos(1.13), 0], [0, 0, -1], [ex + 0.36, ey + 0.55, 0]], () => {
      // local x runs up the fin, local z points forward
      const t = (x) => 0.075 - x * 0.022;
      const faces = blade(b, [[-0.1, -3.0], [2.0, -4.7], [2.0, -5.95], [-0.1, -5.7]], t, [0.14, 0.05, 0.1, 0]);
      cover(b, faces, [...seams(0, 0.25, 1.35, 1.6), [norm([1.7, 0, 2.1]), -2.65], [norm([0.25, 0, 2.1]), -5.35]], (m) => (m[0] > 1.35 && m[0] < 1.6 ? MAT.STRIPE : m[0] > 0.25 && m[0] < 1.35 && dot(m, norm([1.7, 0, 2.1])) < -2.65 && dot(m, norm([0.25, 0, 2.1])) > -5.35 ? MAT.RADIATOR : MAT.PAINT), 0.012);
      lamp(b, [2.0, 0, -5.4], RIGHT, 0.03);
    });
    b.put(turnZ(-1.0, ex + 0.45, ey - 0.6, 0), () => blade(b, [[-0.1, 3.9], [0.62, 4.75], [0.62, 5.4], [-0.1, 5.55]], () => 0.035, [0.1, 0.04, 0.08, 0], { shell: MAT.PAINT2 }));
  });
  // Tail block between the bells.
  b.tag = 'body';
  b.part(MAT.MACHINE).brush({ side: [[5.2, 0.4], [6.0, 0.24], [6.25, 0.1], [6.25, -0.1], [6.0, -0.24], [5.2, -0.4]], x: [-0.3, 0.3] }, { bevel: 0.05, skip: (n) => n[2] < -0.9 });
  lamp(b, [0, 0, 6.25], BACK, 0.05);
  strip(b, [-0.2, 0.41, 5.32], [0.2, 0.41, 5.32], UP);

  const nacelle = (s) => octagon(1.06 * s, 0.02, 0.66, 2.75);
  const wingRoot = (s) => [[1.75, 0.18, -0.2], [1.75, 0.18, 4.0], [1.75, -0.12, 4.0], [1.75, -0.12, -0.2]].map(([x, y, z]) => [x * s, y, z]);
  const zCut = (z, dir, depth) => ({ n: [0, 0, dir], d: z * dir, shape: fullSection(hull, spine, z), depth });
  const parts = [
    { take: ['body'], cuts: [zCut(-4.45, 1)] },
    { take: ['body', 'cockpit'], cuts: [zCut(-4.4, -1, 0.28), zCut(-1.1, 1, 0.45)] },
    { take: ['body'], cuts: [zCut(-1.05, -1), zCut(3.0, 1)] },
    { take: ['body'], cuts: [zCut(3.05, -1)] },
    ...[1, -1].map((s) => ({ take: [s > 0 ? 'wingR' : 'wingL'], cuts: [{ n: [-s, 0, 0], d: -1.85, shape: wingRoot(s), thin: true }] })),
    ...[1, -1].map((s) => ({ take: [s > 0 ? 'engR' : 'engL'], cuts: [{ n: FWD, d: -2.65, shape: nacelle(s) }] })),
  ].map((p, i) => tear(b, p, 510 + i));
  return {
    body: b.finish(1), glass: glass.finish(1), parts,
    engines: [{ pos: [1.06, 0.02, 6.98], r: 0.47 }, { pos: [-1.06, 0.02, 6.98], r: 0.47 }],
    guns: [[0.76, -0.36, -5.95], [-0.76, -0.36, -5.95]], length: 14,
  };
}

/* ------------------------------------------------------------------ */
/* Bomber: broad armoured body, side-by-side crew, shoulder engines,    */
/* radiator bridge between the nacelles, open torpedo bay               */
/* ------------------------------------------------------------------ */

function bomber() {
  const b = new Kit(601, 2), glass = new Kit(602, 2);
  const hull = [
    section(-9.1, [[0.5, -0.38], [0.78, -0.52], [0.88, -0.74], [0.74, -0.98], [0.46, -1.1]]),
    section(-7.6, [[0.78, 0.22], [1.08, 0.04], [1.3, -0.5], [1.05, -1.18], [0.66, -1.38]]),
    section(-5.4, [[0.9, 0.5], [1.24, 0.3], [1.66, -0.36], [1.36, -1.28], [0.95, -1.52]]),
    section(-3.4, [[1.0, 1.1], [1.6, 0.8], [2.0, -0.2], [1.72, -1.28], [1.1, -1.52]]),
    section(4.4, [[1.0, 1.15], [1.6, 0.85], [2.0, -0.2], [1.72, -1.28], [1.1, -1.52]]),
    section(7.1, [[0.8, 0.85], [1.3, 0.6], [1.6, -0.12], [1.35, -0.9], [0.85, -1.1]]),
  ];
  const bay = [-4.7, 3.9];
  loft(b, hull, (k, j, m) => {
    if (k === 1 && (j === 0 || j === 8 || j === 9)) return undefined;
    if (j === 9 && (k === 2 || (k === 3 && m[2] < 3.3))) return null;   // below the dorsal deck
    if (k >= 2 && k <= 3 && j === 4) return undefined;
    if (k === 0 && m[2] > -8.0 && j !== 4) return MAT.STRIPE;
    if (k === 3 && m[2] > 3.9) return MAT.STRIPE;
    return j >= 3 && j <= 5 ? MAT.PAINT2 : (k === 3 && (j === 1 || j === 7) && m[2] > 0) ? MAT.PAINT2 : MAT.PAINT;
  }, {
    seam: 0.018,
    cuts: (k, j) => {
      if (k === 0) return j === 4 ? [] : seams(2, -8.0);
      if (k === 1) return seams(2, -6.4);
      if (k === 3) return seams(2, ...(j === 9 ? [3.3] : [0]), 3.9);
      return k === 4 ? seams(2, 5.8) : [];
    },
  });
  // Belly around the open bay, bay walls, frames, doors.
  const y0 = -1.52, yc = -0.72, bx = 0.98;
  b.part(MAT.PAINT2);
  b.poly([[0.95, y0, -5.4], [-0.95, y0, -5.4], [-1.02, y0, bay[0]], [1.02, y0, bay[0]]].reverse(), 200);
  b.poly([[1.1, y0, 4.4], [1.1, y0, bay[1]], [-1.1, y0, bay[1]], [-1.1, y0, 4.4]].reverse(), 200);
  b.both(() => {
    b.part(MAT.PAINT2).poly([[bx, y0, bay[0]], [bx, y0, bay[1]], [1.1, y0, bay[1]], [1.1, y0, -3.4], [1.02, y0, bay[0]]].reverse(), 200);
    b.part(MAT.DARK).poly([[bx, y0, bay[0]], [bx, yc, bay[0]], [bx, yc, bay[1]], [bx, y0, bay[1]]].reverse(), 120);
    b.part(MAT.STEEL, true);
    for (let i = 0; i < 4; i++) { const z = bay[0] + 1.2 + i * 2.05; b.box(bx - 0.05, (y0 + yc) / 2, z, 0.05, (yc - y0) / 2, 0.05); }
    b.part(MAT.PIPE, true).bar([bx - 0.12, yc - 0.12, bay[0]], [bx - 0.12, yc - 0.12, bay[1]], 0.07, 0.07, UP, false);
    // Door leaf hanging open.
    b.put(turnZ(-1.25, bx + 0.05, y0 + 0.02, 0), () => {
      b.part(MAT.PAINT2).brush({ x: [0, 0.84], y: [-0.035, 0.03], z: [bay[0] + 0.05, bay[1] - 0.05] }, { bevel: 0.03, only: (p, q) => p[1] < -0.5 || q[1] < -0.5 });
      b.part(MAT.HAZARD, true).brush({ x: [0.76, 0.86], y: [-0.045, 0.04], z: [bay[0] + 0.05, bay[1] - 0.05] });
      b.part(MAT.DARK, true);
      for (let i = 0; i < 4; i++) b.box(0.4, 0.05, bay[0] + 1.2 + i * 2.05, 0.34, 0.03, 0.05);
      b.bar([0.45, 0.05, -2.6], [0.1, 0.7, -2.6], 0.05, 0.05, FWD, false); b.bar([0.45, 0.05, 1.9], [0.1, 0.7, 1.9], 0.05, 0.05, FWD, false);
    });
    // Torpedo on its rack.
    b.put(move(0.47, -1.2, -0.38), () => {
      missile(b, 7.9, 0.3, 0);
      fins(b, 7.9, [[0.12, 0.27], [0.1, 0.5], [0.55, 0.5], [0.95, 0.27]], 4, 0.025, TAU / 8, MAT.PAINT2, 0);
    });
    b.part(MAT.STEEL, true); for (const z of [-2.6, 1.6]) b.box(0.47, -0.84, z, 0.09, 0.12, 0.28);
  });
  b.part(MAT.DARK).poly([[-bx, yc, bay[0]], [bx, yc, bay[0]], [bx, yc, bay[1]], [-bx, yc, bay[1]]], 90);
  b.poly([[-bx, y0, bay[0]], [bx, y0, bay[0]], [bx, yc, bay[0]], [-bx, yc, bay[0]]], 120);
  b.poly([[bx, y0, bay[1]], [-bx, y0, bay[1]], [-bx, yc, bay[1]], [bx, yc, bay[1]]], 120);
  b.part(MAT.LAMP, true); for (const z of [-3.4, -0.4, 2.6]) b.poly([[-0.05, yc - 0.01, z], [0.05, yc - 0.01, z], [0.05, yc - 0.01, z + 0.5], [-0.05, yc - 0.01, z + 0.5]], 255);

  // Nose: sensor face, chin turret with twin barrels.
  b.part(MAT.DARK).brush({ side: [[-9.4, -0.62], [-9.4, -0.86], [-9.05, -1.0], [-9.05, -0.46]], front: [[-0.62, -1], [-0.7, -0.74], [-0.42, -0.44], [0.42, -0.44], [0.7, -0.74], [0.62, -1]] }, { skip: (n) => n[2] > 0.9 });
  b.lens(); for (const [x, r] of [[-0.3, 0.1], [0, 0.13], [0.3, 0.1]]) b.lathe([x, -0.74, -9.4], FWD, [[0, r], [0.03, r * 0.8], [0.04, 0]], 8);
  b.part(MAT.PAINT2).lathe([0, -1.2, -8.0], DOWN, [[-0.05, 0.42], [0.2, 0.42], [0.3, 0.34]], 10, { flat: true });
  b.part(MAT.STEEL).lathe([0, -1.5, -8.0], DOWN, [[-0.02, 0.32], [0.14, 0.27], [0.24, 0.14], [0.26, 0]], 10);
  b.both(() => b.part(MAT.STEEL).lathe([0.13, -1.56, -8.1], FWD, [[0.1, 0.08], [0.55, 0.07], [0.57, 0.045], [1.42, 0.04], [1.44, 0.06], [1.62, 0.055], [1.5, 0]], 6));

  b.tag = 'cockpit';
  cockpit(b, glass, {
    rings: [{ z: -7.6, p: [[1.05, 0.05], [0.9, 0.16], [0.62, 0.24]] }, { z: -6.75, p: [[1.12, 0.13], [0.96, 0.78], [0.52, 0.98]] },
      { z: -6.0, p: [[1.18, 0.22], [1.0, 0.98], [0.5, 1.24]] }, { z: -5.4, p: [[1.22, 0.3], [1.0, 1.02], [0.5, 1.3]] }],
    floor: -0.62, foot: 0.9, nose: [0.78, 0.22], crew: [-0.46, 0.46], bar: 0.07, sideBar: true,
  });
  b.part(MAT.PAINT2); for (let k = 0; k < 3; k++) { const y = [0.24, 0.98, 1.24, 1.3], z = [-7.6, -6.75, -6.0, -5.4]; b.bar([0, y[k], z[k]], [0, y[k + 1], z[k + 1]], 0.08, 0.07, UP, false); }

  // Dorsal deck and gun ball.
  b.tag = 'body';
  const deck = [section(-5.4, [[0.5, 1.3], [1.0, 1.02], [1.24, 0.3]]), section(-3.4, [[0.58, 1.72], [1.12, 1.42], [1.5, 0.84]]), section(0.8, [[0.58, 1.74], [1.12, 1.44], [1.5, 0.86]]), section(3.4, [[0.42, 1.34], [0.9, 1.2], [1.35, 0.95]])];
  loft(b, deck, (k, j) => (j === 2 ? undefined : k === 1 && j === 5 ? MAT.PAINT2 : MAT.PAINT), { seam: 0.018, caps: [false, true], cuts: (k) => (k === 1 ? seams(2, -1.9) : []) });
  b.part(MAT.STEEL).lathe([0, 1.74, -0.9], UP, [[-0.05, 0.62], [0.08, 0.62], [0.12, 0.54]], 11);
  b.part(MAT.PAINT2).brush({ side: [[-1.3, 1.84], [-1.42, 2.02], [-1.12, 2.3], [-0.6, 2.32], [-0.4, 2.1], [-0.42, 1.84]], front: [[-0.42, 1.84], [-0.46, 2.06], [-0.28, 2.33], [0.28, 2.33], [0.46, 2.06], [0.42, 1.84]] }, { skip: (n) => n[1] < -0.9 });
  for (const x of [-0.16, 0.16]) b.part(MAT.STEEL).lathe([x, 2.08, -1.3], FWD, [[0, 0.07], [0.3, 0.06], [0.32, 0.035], [1.05, 0.03], [1.05, 0]], 6);
  b.lens().poly([[-0.07, 2.14, -1.345], [-0.07, 2.24, -1.24], [0.07, 2.24, -1.24], [0.07, 2.14, -1.345]], 255);
  hatch(b, frame([0, 1.5, 2.1].map((v, i) => (i === 1 ? 1.585 : v)), [0, 0.988, 0.153]), 0.3);
  for (const [x, l] of [[0.34, 1.1], [-0.34, 0.8]]) b.part(MAT.STEEL, true).lathe([x, 1.7, 0.6], [0, 1, 0.25], [[0, 0.03], [l, 0.01]], 4);
  lamp(b, [0, 1.76, -2.6], UP, 0.05);

  b.both((s) => {
    const side = s > 0 ? 'R' : 'L';
    b.tag = 'body';
    // Crew door with grab bars, thrusters, lights.
    const door = (y, z) => [1.6 + 0.4 * (0.8 - y), y, z];
    b.part(MAT.PAINT2, true).panel([door(-0.05, -3.05), door(-0.05, -2.1), door(0.66, -2.1), door(0.66, -3.05)], 0.03, 0, 0.03, 0);
    for (const z of [-3.2, -1.95]) { b.part(MAT.HAZARD, true).bar(add(door(0.1, z), [0.07, 0.03, 0]), add(door(0.6, z), [0.07, 0.03, 0]), 0.035, 0.035, RIGHT); }
    rcs(b, [1.02, -0.05, -8.2], [0.8, 0.6, 0], [[0, 1, 0], [1, 0.2, 0]], 1.4);
    rcs(b, [1.02, -0.98, -8.0], [0.85, -0.52, 0], [[0, 1, 0], [-1, 0.2, 0]], 1.4);
    strip(b, [1.4, 0.03, -6.3], [1.47, 0.05, -5.7], [0.86, 0.5, 0], 0.045);
    b.part(MAT.PIPE, true).pipe([[1.86, -0.86, -3.2], [1.9, -0.86, 3.2], [1.72, -0.72, 5.6]], 0.05, 4);
    // Aux engine in the tail.
    bell(b, 0.72, -0.16, 7.05, 8.1, 0.42, 8, 0);
    // Stub wing with rocket box, missile and armoured tip.
    b.tag = `wing${side}`;
    b.put(turnZ(-0.07, 1.85, -0.34, 0), () => {
      const t = (x) => 0.21 - x * 0.022;
      const faces = blade(b, [[0, -2.9], [1.5, -2.3], [4.1, -1.1], [4.1, 1.5], [0, 2.4]], t, [0.3, 0.3, 0, 0.18, 0]);
      cover(b, faces, [...seams(0, 2.9, 3.3), ...seams(2, -0.4)], (m) => (m[0] > 2.9 && m[0] < 3.3 ? MAT.STRIPE : m[2] < -0.4 ? MAT.PAINT : MAT.PAINT2), 0.016);
      loft(b, [octagon(4.3, 0, 0.12, -2.4), octagon(4.3, 0, 0.3, -1.9), octagon(4.3, 0, 0.34, 1.7), octagon(4.3, 0, 0.2, 2.3)], (k, j) => (j >= 2 && j <= 4 ? MAT.PAINT2 : MAT.PAINT), { seam: 0 });
      rcs(b, [4.3, 0.36, -1.3], UP, [[0, 1, 0], [0, 0.25, -1]], 1.2);
      rcs(b, [4.3, -0.36, -1.3], DOWN, [[0, 1, 0], [0, 0.25, -1]], 1.2);
      lamp(b, [4.66, 0, 0], RIGHT, 0.06);
      // Launcher box, 2 x 2 tubes.
      b.part(MAT.PAINT2).brush({ side: [[-1.0, -0.1], [-0.8, -0.3], [0.9, -0.3], [1.1, -0.1]], x: [1.35, 1.55] }, { skip: (n) => n[1] > 0.9 });
      b.part(MAT.PAINT2).brush({ x: [0.98, 1.92], y: [-0.95, -0.28], z: [-1.6, 1.3], cut: [[[1, -1, 0], 2.72], [[-1, -1, 0], -0.18]] });
      b.part(MAT.DARK, true);
      for (let i = 0; i < 4; i++) b.lathe([1.24 + (i % 2) * 0.42, -0.775 + Math.floor(i / 2) * 0.32, -1.6], FWD, [[0, 0.15], [0.05, 0.135], [0.006, 0]], 7);
      b.part(MAT.HAZARD, true).box(1.45, -0.62, -1.3, 0.485, 0.345, 0.05);
      b.part(MAT.PAINT2).brush({ side: [[-0.9, -0.05], [-0.6, -0.4], [0.8, -0.4], [1.0, -0.05]], x: [2.95, 3.07] }, { skip: (n) => n[1] > 0.9 });
      b.put(move(3.01, -0.58, -0.2), () => shortMissile(b));
    });
    // Shoulder nacelle on a deep pylon.
    b.tag = `eng${side}`;
    const ex = 3.0, ey = 1.12;
    b.part(MAT.PAINT2).brush({ front: [[1.5, 0.2], [1.5, 0.95], [2.4, 1.6], [2.6, 0.7]], plan: [[1.4, 1.2], [2.6, 1.9], [2.6, 6.2], [1.4, 6.6]] }, { skip: (n) => n[0] > 0.99 });
    loft(b, [octagon(ex, ey, 0.55, 0.7, 0.5), octagon(ex, ey, 0.96, 1.5, 0.5), octagon(ex, ey, 1.04, 4.0, 0.5), octagon(ex, ey, 1.04, 6.4, 0.5), octagon(ex, ey, 0.9, 7.5, 0.5)],
      (k, j) => (k === 2 && (j === 1 || j === 5) ? MAT.DARK : j >= 2 && j <= 4 ? MAT.PAINT2 : MAT.PAINT), { seam: 0.018, cuts: (k, j) => (k === 1 && j !== 3 ? seams(2, 2.6) : []) });
    b.part(MAT.DARK, true).lathe([ex, ey, 0.72], FWD, [[0, 0.4], [0.06, 0.38], [0.05, 0.3], [-0.12, 0]], 9);
    b.part(MAT.RADIATOR, true); for (let i = 0; i < 5; i++) b.box(ex + 1.06, ey, 4.35 + i * 0.42, 0.07, 0.44, 0.05, true);
    bell(b, ex, ey, 7.4, 9.2, 0.8, 13);
    lamp(b, [ex + 1.08, ey, 3.3], RIGHT, 0.06);
    // Fin that carries the radiator bridge.
    b.part(MAT.PAINT).brush({ side: [[5.3, 2.1], [6.7, 3.55], [8.6, 3.55], [8.3, 2.1]], x: [ex - 0.09, ex + 0.09] }, { bevel: 0.06, only: (p, q) => Math.min(p[2], q[2]) < -0.5, skip: (n) => n[1] < -0.9 });
    b.part(MAT.STRIPE, true).brush({ side: [[6.35, 2.95], [6.6, 3.2], [8.5, 3.2], [8.45, 2.95]], x: [ex - 0.1, ex + 0.1] }, { skip: (n) => Math.abs(n[1]) > 0.9 });
  });
  b.tag = 'bridge';
  b.put(move(0, 3.5, 0), () => {
    const faces = blade(b, [[-3.5, 6.9], [-3.0, 6.6], [3.0, 6.6], [3.5, 6.9], [3.5, 8.5], [-3.5, 8.5]], () => 0.075, [0.1, 0.16, 0.1, 0.06, 0.12, 0.06]);
    cover(b, faces, [...seams(0, -2.85, 2.85), ...seams(2, 7.0, 8.2)], (m) => (Math.abs(m[0]) < 2.85 && m[2] > 7.0 && m[2] < 8.2 ? MAT.RADIATOR : MAT.PAINT), 0.016);
    b.part(MAT.RADIATOR, true); for (let i = 0; i < 9; i++) b.box(-2.6 + i * 0.65, 0.1, 7.6, 0.02, 0.05, 0.52, true);
    lamp(b, [0, 0, 8.5], BACK, 0.05);
    b.both(() => lamp(b, [3.5, 0, 7.8], RIGHT, 0.05));
  });
  b.tag = 'body';
  b.part(MAT.MACHINE).brush({ side: [[7.0, 0.7], [7.6, 0.62], [7.9, 0.45], [7.9, 0.3], [7.0, 0.3]], x: [-0.9, 0.9] }, { bevel: 0.06, skip: (n) => n[2] < -0.9 });

  const zCut = (z, dir, depth) => ({ n: [0, 0, dir], d: z * dir, shape: fullSection(hull, deck, z), depth });
  const parts = [
    { take: ['body', 'cockpit'], cuts: [zCut(-4.6, 1, 0.75)] },
    { take: ['body'], cuts: [zCut(-4.55, -1), zCut(1.4, 1)] },
    { take: ['body'], cuts: [zCut(1.45, -1)] },
    ...[1, -1].map((s) => ({ take: [s > 0 ? 'wingR' : 'wingL'], cuts: [{ n: [-s, 0, 0], d: -2.3, shape: [[2.2, -0.16, -2.5], [2.2, -0.16, 2.1], [2.2, -0.55, 2.1], [2.2, -0.55, -2.5]].map(([x, y, z]) => [x * s, y, z]), thin: true }] })),
    ...[1, -1].map((s) => ({ take: [s > 0 ? 'engR' : 'engL'], cuts: [{ n: FWD, d: -1.7, shape: octagon(3 * s, 1.12, 0.96, 1.8, 0.5) }] })),
    { take: ['bridge'], cuts: [{ n: RIGHT, d: 2.7, shape: [[2.6, 3.57, 6.75], [2.6, 3.57, 8.4], [2.6, 3.43, 8.4], [2.6, 3.43, 6.75]], thin: true }, { n: [-1, 0, 0], d: 2.7, shape: [[-2.6, 3.57, 6.75], [-2.6, 3.57, 8.4], [-2.6, 3.43, 8.4], [-2.6, 3.43, 6.75]], thin: true }] },
  ].map((p, i) => tear(b, p, 610 + i));
  return {
    body: b.finish(1), glass: glass.finish(1), parts,
    engines: [{ pos: [3, 1.12, 9.2], r: 0.8 }, { pos: [-3, 1.12, 9.2], r: 0.8 }, { pos: [0.72, -0.16, 8.1], r: 0.42 }, { pos: [-0.72, -0.16, 8.1], r: 0.42 }],
    guns: [[0.13, -1.56, -9.72], [-0.13, -1.56, -9.72]], length: 19,
  };
}

/* ------------------------------------------------------------------ */
/* Assault shuttle: armoured box behind a cutting collar, engine pods    */
/* on both flanks, grapple arms, troop doors                            */
/* ------------------------------------------------------------------ */

function shuttle() {
  const b = new Kit(901, 1.9), glass = new Kit(902, 1.9);
  const hull = [
    section(-6.3, [[0.95, 1.3], [1.6, 0.85], [1.82, -0.1], [1.6, -1.05], [0.95, -1.45]]),
    section(-4.7, [[1.15, 1.62], [2.0, 1.1], [2.25, -0.1], [2.0, -1.3], [1.2, -1.75]]),
    section(3.9, [[1.2, 1.7], [2.1, 1.15], [2.35, -0.1], [2.1, -1.35], [1.3, -1.8]]),
    section(6.5, [[0.95, 1.25], [1.55, 0.85], [1.75, -0.1], [1.55, -1.05], [0.95, -1.35]]),
  ];
  const door = (z) => z > -3.0 && z < -1.05;
  loft(b, hull, (k, j, m) => {
    if (k === 1 && m[2] > -4.35 && m[2] < -3.75) return MAT.STRIPE;
    if (k === 1 && (j === 1 || j === 7) && door(m[2])) return MAT.DARK;
    return j >= 3 && j <= 5 ? MAT.PAINT2 : k === 0 && (j === 1 || j === 7) ? MAT.PAINT2 : MAT.PAINT;
  }, { seam: 0.022, cuts: (k, j) => (k === 1 ? [...seams(2, -4.35, -3.75), ...(j === 1 || j === 7 ? seams(2, -3.0, -1.05, 1.2) : seams(2, -1.7, 0.9)), ...(j === 9 ? seams(0, 0) : [])] : k === 2 ? seams(2, 5.2) : []) });
  b.part(MAT.DARK).lathe([0, -0.08, -6.25], FWD, [[0, 1.42], [0.24, 1.42]], 16);
  // Docking collar: buffer ring, clamps, cutting crown, hatch at the bottom of the bore.
  b.part(MAT.PAINT2).lathe([0, -0.08, -6.3], FWD, [[0, 1.2], [0.1, 1.62], [0.62, 1.72], [0.86, 1.72], [0.9, 1.6]], 16);
  b.part(MAT.HAZARD).lathe([0, -0.08, -7.18], FWD, [[0, 1.6], [0.02, 1.66], [0.24, 1.66], [0.26, 1.6]], 16);
  b.part(MAT.STEEL).lathe([0, -0.08, -7.44], FWD, [[0, 1.6], [0.06, 1.5], [0.42, 1.44], [0.46, 1.36], [0.42, 1.26], [-0.2, 1.22]], 20);
  b.part(MAT.DARK).lathe([0, -0.08, -7.24], FWD, [[0, 1.22], [-0.62, 1.2], [-0.62, 0]], 16, { ao: 120 });
  b.part(MAT.PAINT2, true).lathe([0, -0.08, -6.62], FWD, [[0, 0.98], [0.1, 0.9], [0.1, 0]], 8, { flat: true });
  b.part(MAT.STEEL, true).lathe([0, -0.08, -6.72], FWD, [[0, 0.34], [0.08, 0.3], [0.08, 0]], 8); b.bar([-0.62, -0.08, -6.76], [0.62, -0.08, -6.76], 0.12, 0.08); b.bar([0, 0.54, -6.76], [0, -0.7, -6.76], 0.12, 0.08, RIGHT);
  for (let i = 0; i < 18; i++) b.put(turnZ((i / 18) * TAU, 0, -0.08, 0), () => b.part(i % 3 ? MAT.STEEL : MAT.DARK, true).brush({ side: [[-7.8, 1.27], [-7.8, 1.45], [-8.12, 1.36], [-8.12, 1.3]], x: [-0.13, 0.13] }, { skip: (n) => n[2] > 0.9 }));
  for (let i = 0; i < 4; i++) b.put(turnZ(((i + 0.5) / 4) * TAU, 0, -0.08, 0), () => {
    // Grapple arm folded along the bow, ram and claw.
    b.part(MAT.PAINT2).brush({ side: [[-4.6, 1.72], [-4.75, 2.18], [-5.4, 2.32], [-6.9, 2.12], [-6.9, 1.86], [-5.4, 1.82]], x: [-0.26, 0.26] }, { bevel: 0.05 });
    b.part(MAT.STEEL).lathe([-0.36, 2.02, -5.0], RIGHT, [[0, 0], [0, 0.25], [0.72, 0.25], [0.72, 0]], 9);
    b.part(MAT.STEEL, true).bar([0, 1.86, -5.3], [0, 1.94, -7.0], 0.14, 0.14, RIGHT);
    b.part(MAT.DARK).brush({ side: [[-6.8, 1.88], [-6.8, 2.14], [-7.6, 2.06], [-8.05, 1.74], [-7.55, 1.82]], x: [-0.17, 0.17] });
  });

  // Armoured cupola for two pilots with slit windows.
  b.tag = 'cockpit';
  b.part(MAT.DARK).brush({ side: [[-4.4, 1.5], [-3.5, 2.36], [-2.3, 2.42], [-1.6, 1.6]], front: [[-1.15, 1.5], [-0.84, 2.44], [0.84, 2.44], [1.15, 1.5]] }, { skip: (n) => n[1] < -0.9, ao: 150 });
  const cup = solid(planesOf({ side: [[-4.62, 1.5], [-3.62, 2.44], [-2.25, 2.5], [-1.45, 1.58]], front: [[-1.27, 1.5], [-0.92, 2.52], [0.92, 2.52], [1.27, 1.5]] })).filter((f) => f.n[1] > -0.9);
  const pane = (m, n) => m[1] > 1.86 && m[1] < 2.2 && (n[2] < -0.4 ? Math.abs(m[0]) < 0.8 && Math.abs(m[0]) > 0.05 : Math.abs(n[0]) > 0.8 && m[2] > -3.75 && m[2] < -2.6);
  plates(b, cup, [...seams(1, 1.86, 2.2), ...seams(0, -0.8, -0.05, 0.05, 0.8), ...seams(2, -3.75, -2.6)], (m, n) => (pane(m, n) ? undefined : n[1] > 0.95 || n[2] < -0.4 ? MAT.PAINT : MAT.PAINT2), { h: 0.05, gap: 0.004, bevel: 0.02, sink: 0.12, min: 0.002 });
  for (const f of cup) for (const pts of [f.pts].flatMap((p) => { let l = [p]; for (const c of [...seams(1, 1.86, 2.2), ...seams(0, -0.8, -0.05, 0.05, 0.8), ...seams(2, -3.75, -2.6)]) l = l.flatMap((q) => split(q, c).filter(Boolean)); return l; })) if (pane(middle(pts), f.n)) { b.part(MAT.WINDOW, true).poly(pts.map((q) => mad(q, f.n, -0.1)), 200, f.n); glass.part(MAT.WINDOW).poly(pts.map((q) => mad(q, f.n, 0.01)), 255, f.n); }
  hatch(b, frame([0, 2.5, -2.75], [0, 1, 0.04]), 0.36);
  b.part(MAT.STEEL, true).lathe([0.6, 2.4, -2.2], [0, 1, 0.25], [[0, 0.04], [1.25, 0.012]], 4); b.lathe([-0.6, 2.4, -2.2], [0, 1, 0.25], [[0, 0.04], [0.8, 0.012]], 4);
  lamp(b, [0, 2.52, -2.3], UP, 0.06);

  // Dorsal: bolted armour, radiator bed, roof hatch. Ventral: skids and landing lamp.
  b.tag = 'body';
  b.part(MAT.PAINT).panel([[-1.0, 1.7, -1.1], [-1.0, 1.72, 0.7], [1.0, 1.72, 0.7], [1.0, 1.7, -1.1]], 0.12, 0, 0.09);
  hatch(b, frame([0, 1.83, -0.2], UP), 0.46);
  b.part(MAT.DARK).panel([[-0.95, 1.72, 1.15], [-0.95, 1.735, 3.6], [0.95, 1.735, 3.6], [0.95, 1.72, 1.15]], 0.1, 0, 0.05);
  b.part(MAT.RADIATOR, true); for (let i = 0; i < 9; i++) b.box(0, 1.92, 1.35 + i * 0.255, 0.86, 0.12, 0.035, true);
  b.part(MAT.PAINT2, true); for (const x of [-0.93, 0.93]) b.bar([x, 1.9, 1.15], [x, 1.9, 3.6], 0.09, 0.16);
  b.both((s) => {
    const side = s > 0 ? 'R' : 'L';
    b.tag = 'body';
    // Troop door with hazard frame, grab bars and a lit tread.
    const wall = (y, z, o = 0) => [2.27 + (z + 4.7) * 0.0116 - Math.abs(y + 0.1) * (y > -0.1 ? 0.21 : 0.21) + o, y, z];
    b.part(MAT.PAINT2, true).panel([wall(-0.1, -2.9), wall(-0.1, -1.15), wall(1.0, -1.15), wall(1.0, -2.9)].reverse(), 0.07, 0, 0.05, 0.03);
    b.part(MAT.HAZARD, true); for (const z of [-3.02, -1.03]) b.bar(wall(-0.08, z, 0.03), wall(1.04, z, 0.03), 0.1, 0.07, FWD);
    b.part(MAT.STEEL, true).bar(wall(0.45, -2.7, 0.13), wall(0.45, -1.35, 0.13), 0.05, 0.05); b.part(MAT.DARK, true).box(2.42, -0.28, -2.02, 0.16, 0.05, 0.86);
    b.part(MAT.LAMP, true).bar(wall(1.1, -2.4, 0.04), wall(1.1, -1.65, 0.04), 0.07, 0.05, RIGHT);
    // Chin autocannon in an armoured blister.
    b.part(MAT.PAINT2).brush({ side: [[-5.9, -1.3], [-5.5, -0.92], [-4.0, -0.92], [-3.4, -1.3], [-4.0, -1.62], [-5.5, -1.62]], x: [1.5, 2.28] }, { bevel: 0.08, skip: (n) => n[0] < -0.9 });
    b.part(MAT.STEEL).lathe([1.95, -1.28, -5.65], FWD, [[0, 0.15], [0.42, 0.13], [0.44, 0.075], [1.25, 0.065], [1.27, 0.1], [1.5, 0.1], [1.5, 0.05], [1.3, 0]], 8);
    // Skid under the belly.
    b.part(MAT.PAINT2).brush({ side: [[-3.9, -1.7], [-3.6, -2.08], [2.9, -2.08], [3.3, -1.7]], x: [0.72, 1.02] }, { bevel: 0.05, skip: (n) => n[1] > 0.9 });
    b.part(MAT.STEEL, true).box(0.87, -2.12, -0.35, 0.19, 0.045, 3.05);
    // Large manoeuvring thrusters at bow and stern: the shuttle has to match a tumbling hull.
    for (const z of [-5.35, 5.55]) { const w = z < 0 ? 1.62 : 1.5; rcs(b, [w, z < 0 ? 1.12 : 1.02, z], [0.66, 0.75, 0], [[0, 1, 0], [1, 0.25, 0]], 2.1); rcs(b, [w, z < 0 ? -1.3 : -1.2, z], [0.66, -0.75, 0], [[0, 1, 0], [-1, 0.25, 0]], 2.1); }
    // Small main engine in the tail.
    bell(b, 0.8, -0.05, 6.45, 7.7, 0.62, 12, 5);

    // Engine pod on a deep pylon with a braking nozzle in its bow.
    b.tag = `eng${side}`;
    const ex = 3.42, ey = 0.05;
    b.part(MAT.PAINT2).brush({ front: [[1.9, -0.75], [1.9, 0.75], [2.7, 0.62], [2.7, -0.6]], plan: [[1.9, -0.6], [2.7, 0.0], [2.7, 4.6], [1.9, 5.2]] }, { skip: (n) => Math.abs(n[0]) > 0.99 });
    b.part(MAT.PIPE, true).pipe([[2.05, 0.92, 0.4], [2.6, 1.0, 0.7], [2.9, 0.98, 1.2]], 0.1, 6); b.pipe([[2.05, 0.92, 0.8], [2.6, 1.0, 1.1], [2.9, 0.98, 1.6]], 0.1, 6);
    loft(b, [octagon(ex, ey, 0.78, -1.9, 0.5), octagon(ex, ey, 1.12, -1.0, 0.5), octagon(ex, ey, 1.2, 2.2, 0.5), octagon(ex, ey, 1.2, 5.0, 0.5), octagon(ex, ey, 1.0, 6.0, 0.5)],
      (k, j, m) => (k === 1 && m[2] > 0.6 && m[2] < 1.1 ? MAT.STRIPE : k === 2 && (j === 1 || j === 5) ? MAT.DARK : j >= 2 && j <= 4 ? MAT.PAINT2 : MAT.PAINT), { seam: 0.02, cuts: (k, j) => (k === 1 ? seams(2, 0.6, 1.1) : k === 2 && j !== 1 && j !== 5 ? seams(2, 3.6) : []) });
    b.part(MAT.RADIATOR, true); for (let i = 0; i < 6; i++) b.box(ex + 1.21, ey, 2.55 + i * 0.42, 0.09, 0.5, 0.06, true);
    b.part(MAT.STEEL).lathe([ex, ey, -1.86], FWD, [[0, 0.62], [0.14, 0.6], [0.3, 0.5], [0.3, 0.44]], 12); b.part(MAT.NOZZLE).lathe([ex, ey, -2.16], BACK, [[0, 0.44], [0.4, 0.22], [0.42, 0]], 12);
    bell(b, ex, ey, 5.85, 7.9, 0.92, 14);
    for (const y of [1, -1]) rcs(b, [ex, ey + y * 1.2, 4.6], [0, y, 0], [[0, 1, 0], [y, 0.3, 0]], 1.8);
    lamp(b, [ex + 1.22, ey, 1.6], RIGHT, 0.07); strip(b, [ex + 0.92, ey + 0.95, -0.7], [ex + 0.96, ey + 1.0, 0.2], [0.7, 0.7, 0], 0.06);
  });
  b.tag = 'body';
  b.part(MAT.MACHINE).brush({ side: [[6.3, 0.9], [6.9, 0.72], [7.05, 0.5], [7.05, -0.6], [6.9, -0.85], [6.3, -1.0]], x: [-0.24, 0.24] }, { bevel: 0.05, skip: (n) => n[2] < -0.9 });
  lamp(b, [0, 0.55, 7.05], BACK, 0.06);

  const zCut = (z, dir, depth) => ({ n: [0, 0, dir], d: z * dir, shape: sectionAt(hull, z), depth });
  const parts = [
    { take: ['body', 'cockpit'], cuts: [zCut(-3.4, 1)] },
    { take: ['body', 'cockpit'], cuts: [zCut(-3.35, -1), zCut(1.3, 1)] },
    { take: ['body'], cuts: [zCut(1.35, -1)] },
    ...[1, -1].map((s) => ({ take: [s > 0 ? 'engR' : 'engL'], cuts: [{ n: [-s, 0, 0], d: -2.25, shape: [[2.25, 0.7, -0.3], [2.25, 0.7, 4.8], [2.25, -0.7, 4.8], [2.25, -0.7, -0.3]].map(([x, y, z]) => [x * s, y, z]), thin: true }] })),
  ].map((p, i) => tear(b, p, 910 + i));
  return {
    body: b.finish(1), glass: glass.finish(1), parts,
    engines: [{ pos: [3.42, 0.05, 7.9], r: 0.92 }, { pos: [-3.42, 0.05, 7.9], r: 0.92 }, { pos: [0.8, -0.05, 7.7], r: 0.62 }, { pos: [-0.8, -0.05, 7.7], r: 0.62 }],
    guns: [[1.95, -1.28, -7.15], [-1.95, -1.28, -7.15]], length: 16,
  };
}

/* ------------------------------------------------------------------ */
/* Wreck pieces                                                        */
/* ------------------------------------------------------------------ */

const THICK = 0.04;
/** Lamps go out when a craft breaks up. */
const DEAD = new Set([MAT.NAV, MAT.LAMP, MAT.SCREEN]);
const PAINTED = new Set([MAT.PAINT, MAT.PAINT2, MAT.STRIPE, MAT.HAZARD]);
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
/** Ragged offset of a fracture, a function of position so that neighbouring triangles tear along the same line. */
function rag(p, seed) {
  let v = 0;
  for (const [f, a] of [[1.3, 0.36], [3.3, 0.24]]) {
    const q = [p[0] * f + seed, p[1] * f, p[2] * f], i = q.map(Math.floor), w = q.map((x, k) => x - i[k]);
    let s = 0;
    for (let c = 0; c < 8; c++) {
      const d = [c & 1, (c >> 1) & 1, c >> 2];
      s += hash(i[0] + d[0], i[1] + d[1], i[2] + d[2]) * (d[0] ? w[0] : 1 - w[0]) * (d[1] ? w[1] : 1 - w[1]) * (d[2] ? w[2] : 1 - w[2]);
    }
    v += (s - 0.5) * 2 * a;
  }
  return v;
}

/**
 * Cut one wreck piece out of a finished craft. Every cut keeps n.p < d, along a ragged line; the skin gets an
 * inner side and curls at the edge, and frames, stringers and torn cables show inside the opening.
 */
function tear(src, { take, cuts }, seed) {
  src.end();
  const k = new Kit(seed, 1), REACH = 0.6;
  const P = src.pos.a, N = src.nrm.a, U = src.uv.a, X = src.aux.a, I = src.idx.a;
  const dist = (p, c) => dot(p, c.n) - c.d;
  const cutsAt = cuts.map((c, i) => {
    const mid = middle(c.shape);
    // small sections get smaller teeth and thinner frames
    return { ...c, seed: seed * 0.37 + i * 11.3, mid, k: c.thin ? 0.8 : Math.min(1, Math.max(...c.shape.map((p) => len(sub(p, mid)))) / 1.5) };
  });
  const curl = (p) => {
    for (const c of cutsAt) {
      const s = -(dist(p, c) + rag(p, c.seed) * c.k);
      if (s > 0.5 || s < -0.01) continue;
      const out = sub(p, c.mid), flat = norm(mad(out, c.n, -dot(out, c.n))), w = (1 - Math.max(0, s) / 0.5) ** 2;
      p = mad(p, flat, w * c.k * (rag(mul(p, 1.7), c.seed + 5) * 0.5 + 0.03));
    }
    return p;
  };
  for (let q = 0; q < src.pieces.length; q++) {
    const piece = src.pieces[q], end = q + 1 < src.pieces.length ? src.pieces[q + 1].tri : src.key.n;
    if (!take.includes(piece.tag)) continue;
    const small = piece.layer === LAYER.GREEBLE, lips = [];
    let list = [], cutOpen = false;
    for (let t = piece.tri; t < end; t++) {
      const v = [0, 1, 2].map((e) => {
        const i = I[t * 3 + e];
        return { p: [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], n: [N[i * 4] / 127, N[i * 4 + 1] / 127, N[i * 4 + 2] / 127], u: U[i * 2], v: U[i * 2 + 1], ao: X[i * 4] };
      });
      v.mat = X[I[t * 3] * 4 + 3];
      list.push(v);
    }
    for (const c of cutsAt) {
      const work = list; list = [];
      while (work.length) {
        const t = work.pop(), s = t.map((v) => dist(v.p, c));
        if (Math.min(...s) > REACH) continue;
        if (Math.max(...s) < -REACH) { list.push(t); continue; }
        const e = [0, 1, 2].map((i) => len(sub(t[(i + 1) % 3].p, t[i].p))), m = e.indexOf(Math.max(...e));
        if (e[m] > (piece.skin ? 0.3 + 0.33 * c.k : small ? 1.5 : 1.1)) {
          const a = t[m], b = t[(m + 1) % 3], d = t[(m + 2) % 3];
          const h = { p: mix(a.p, b.p, 0.5), n: norm(mix(a.n, b.n, 0.5)), u: (a.u + b.u) / 2, v: (a.v + b.v) / 2, ao: a.ao };
          work.push(Object.assign([a, h, d], { mat: t.mat }), Object.assign([h, b, d], { mat: t.mat }));
          continue;
        }
        const r = t.map((v, i) => s[i] + rag(v.p, c.seed) * c.k), poly = [], lip = [];
        for (let i = 0; i < 3; i++) {
          const j = (i + 1) % 3;
          if (r[i] <= 0) poly.push(t[i]);
          if ((r[i] < 0) !== (r[j] < 0) && r[i] !== r[j]) {
            const w = r[i] / (r[i] - r[j]);
            poly.push({ p: mix(t[i].p, t[j].p, w), n: norm(mix(t[i].n, t[j].n, w)), u: t[i].u + (t[j].u - t[i].u) * w, v: t[i].v + (t[j].v - t[i].v) * w, ao: t[i].ao });
            lip.push(poly[poly.length - 1]);
          }
        }
        for (let i = 2; i < poly.length; i++) list.push(Object.assign([poly[0], poly[i - 1], poly[i]], { mat: t.mat }));
        if (lip.length === 2) { cutOpen = true; if (!small) lips.push([...lip, c.n]); }
      }
    }
    if (!list.length) continue;
    k.part(piece.mat, small); k.uvOff = [0, 0]; k.tint = X[piece.start * 4 + 2]; k.unlit = !!piece.lens;
    for (const t of list) {
      const m = middle(t.map((v) => v.p)), gap = Math.max(...cutsAt.map((c) => dist(m, c)));
      // Soot around the fracture, bare metal on the inside of the skin.
      const soot = PAINTED.has(t.mat) && gap > -REACH && cutsAt.some((c) => dist(m, c) + rag(m, c.seed) * c.k > -0.1 - 0.3 * c.k * hash(Math.floor(m[0] * 5), Math.floor(m[1] * 5), Math.floor(m[2] * 5)));
      k.mat = soot || DEAD.has(t.mat) || (t.mat === MAT.WINDOW && !piece.lens) ? MAT.DARK : t.mat;
      const i = t.map((v) => k.vert(curl(v.p), v.n, v.u, v.v, v.ao));
      k.tri(i[0], i[1], i[2]);
      if (!(piece.skin || (cutOpen && !small)) || gap < -1.25 || (t.mat === MAT.DARK && piece.mat !== MAT.DARK)) continue;
      k.mat = MAT.STEEL;
      const f = t.map((v) => k.vert(curl(mad(v.p, v.n, -THICK)), mul(v.n, -1), v.u, v.v, 120));
      k.tri(f[0], f[2], f[1]);
    }
    // Broken edge of the plate, as thick as the gap between skin and lining.
    k.mat = MAT.STEEL;
    for (const [a, b, n] of lips) {
      const q = [curl(a.p), curl(b.p), curl(mad(b.p, b.n, -THICK)), curl(mad(a.p, a.n, -THICK))];
      k.poly(dot(newell(q), n) > 0 ? q : q.reverse(), 200);
    }
  }
  for (const c of cutsAt) guts(k, c);
  return k.finish(1);
}

/** Bulkhead, ring frame, bent stringers and torn cables inside a fracture. */
function guts(k, { n, d, shape, mid, thin, k: size, depth = thin ? 0.55 : 1.15 * size }) {
  const r = k.rand, onto = (p, depth) => mad(p, n, d - dot(p, n) - depth);
  const face = dot(newell(shape), n) > 0 ? shape : shape.slice().reverse();
  const scale = (s, depth) => face.map((p) => onto(mad(mid, sub(p, mid), s), depth));
  k.part(MAT.MACHINE).poly(scale(thin ? 0.8 : 0.95, depth), 120);
  k.part(MAT.DARK).poly(scale(thin ? 0.8 : 0.95, depth + 0.03).reverse(), 120);
  const ring = scale(thin ? 0.82 : 0.9, depth * 0.5);
  if (!thin) { k.part(MAT.STEEL, true); ring.forEach((p, i) => k.bar(p, ring[(i + 1) % ring.length], 0.05 * size, 0.12 * size, n, false)); }
  // Stringers stick out of the break by different lengths and are bent.
  const spars = thin ? [0.12, 0.35, 0.6, 0.85].flatMap((t) => [mix(face[0], face[1], t), mix(face[3], face[2], t)].map((p) => mix(p, mid, 0.22))) : face.map((p) => mix(p, mid, 0.12));
  for (const p of spars) {
    const out = norm(sub(p, mid)), a = onto(p, depth), m = onto(p, r() * 0.35 * size), e = mad(mad(m, n, (0.1 + r() * 0.36) * size), out, (r() - 0.55) * 0.5 * size);
    k.part(MAT.STEEL, true); k.bar(a, m, 0.05 * size, 0.09 * size, out, false); k.bar(m, e, 0.045 * size, 0.08 * size, out);
  }
  for (let i = 0; i < (thin ? 2 : 5); i++) {
    const p = mix(mid, face[Math.floor(r() * face.length)], 0.15 + r() * 0.55), pts = [onto(p, depth)];
    let q = onto(p, 0.35 * size);
    for (let s = 0; s < 3; s++) { pts.push(q); q = add(mad(q, n, (0.1 + r() * 0.26) * size), [(r() - 0.5) * 0.45, (r() - 0.6) * 0.45, (r() - 0.5) * 0.45].map((v) => v * size)); }
    k.part(i % 2 ? MAT.PIPE : MAT.DARK, true).pipe(pts, thin ? 0.02 : 0.032 * size, 4);
  }
  if (thin) return;
  for (let i = 0; i < 3; i++) {
    const p = onto(mix(mid, face[Math.floor(r() * face.length)], 0.45), depth - 0.15 * size);
    k.part(i ? MAT.MACHINE : MAT.PAINT2, true).box(p[0], p[1], p[2], (0.12 + r() * 0.14) * size, (0.1 + r() * 0.12) * size, (0.16 + r() * 0.1) * size);
  }
}

/** Every type buildCraft and buildMissile know. props.js makes instance sets for each. */
export const CRAFT_TYPES = ['interceptor', 'bomber', 'shuttle'], MISSILE_TYPES = ['missile', 'torpedo', 'mine', 'decoy'];

/** 'interceptor' | 'bomber' | 'shuttle'. Extra to the contract: glass = canopy panes for a transparent material. */
export function buildCraft(type) { return { interceptor, bomber, shuttle }[type](); }

/* ------------------------------------------------------------------ */
/* Door                                                                */
/* ------------------------------------------------------------------ */

/** Sliding pressure door, 1.4 x 2.3 m, origin at the floor centre, the same on both faces. */
export function buildDoor() {
  const b = new Kit(801, 1); b.indoor = true;
  const c = 0.13, W = 0.7, H = 2.3;
  const outline = (w, y0, y1, k) => [[-w + k, y0], [-w, y0 + k], [-w, y1 - k], [-w + k, y1], [w - k, y1], [w, y1 - k], [w, y0 + k], [w - k, y0]];
  b.part(MAT.PAINT2).brush({ front: outline(W, 0, H, c), z: [-0.04, 0.04] }, { ao: 220 });
  const face = () => {
    // Raised frame, ribs, inner panels.
    b.part(MAT.STEEL);
    for (const s of [-1, 1]) b.brush({ x: s > 0 ? [W - 0.12, W - 0.01] : [0.01 - W, 0.12 - W], y: [c, H - c], z: [0.04, 0.075] }, { skip: (n) => n[2] < -0.9 });
    for (const [y0, y1] of [[0.01, 0.12], [H - 0.12, H - 0.01], [0.62, 0.7], [1.24, 1.32]]) b.brush({ x: y0 < 0.5 || y0 > 2 ? [c - W, W - c] : [0.12 - W, W - 0.12], y: [y0, y1], z: [0.04, 0.07] }, { skip: (n) => n[2] < -0.9 });
    b.part(MAT.WALL).panel([[-0.52, 0.17, 0.04], [0.52, 0.17, 0.04], [0.52, 0.57, 0.04], [-0.52, 0.57, 0.04]], 0.016, 0.005, 0.02, 0);
    b.part(MAT.WALL).panel([[-0.52, 0.75, 0.04], [0.1, 0.75, 0.04], [0.1, 1.19, 0.04], [-0.52, 1.19, 0.04]], 0.016, 0.005, 0.02, 0);
    b.density = 3;
    b.part(MAT.HAZARD).panel([[-0.56, 0.625, 0.07], [0.56, 0.625, 0.07], [0.56, 0.695, 0.07], [-0.56, 0.695, 0.07]], 0.003, 0, 0.002, 0);
    b.part(MAT.HAZARD).panel([[-0.56, 1.245, 0.07], [0.56, 1.245, 0.07], [0.56, 1.315, 0.07], [-0.56, 1.315, 0.07]], 0.003, 0, 0.002, 0);
    b.density = 1;
    // Porthole with bolted ring.
    b.part(MAT.STEEL).lathe([0, 1.75, 0.04], BACK, [[0, 0.27], [0.04, 0.26], [0.045, 0.19], [0.01, 0.18]], 14);
    b.lens().lathe([0, 1.75, 0.05], BACK, [[0, 0.18], [0.004, 0]], 14);
    // Locking lever on its plate, status light.
    b.part(MAT.DARK).brush({ x: [0.2, 0.48], y: [0.8, 1.16], z: [0.04, 0.06] }, { skip: (n) => n[2] < -0.9 });
    b.part(MAT.STEEL).lathe([0.34, 0.98, 0.06], BACK, [[0, 0.055], [0.05, 0.05], [0.05, 0]], 8);
    b.part(MAT.STRIPE).bar([0.36, 0.96, 0.1], [0.25, 1.1, 0.1], 0.035, 0.03, BACK);
    b.part(MAT.SCREEN).poly([[0.38, 1.08, 0.062], [0.45, 1.08, 0.062], [0.45, 1.13, 0.062], [0.38, 1.13, 0.062]], 255);
  };
  face();
  b.put(turnY(Math.PI), face);
  return { leaf: b.finish(1) };
}
