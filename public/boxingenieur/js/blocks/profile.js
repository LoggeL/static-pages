/* Kopf der Expertise-Seite: Verfahrenstechnik und Software & KI aufeinanderziehen -> „Industrial AI“. */
import {
  createRenderer, Scene, Camera, Mesh, Group, Lines, Points, material,
  box, sphere, cylinder, torus, tube, lathe, merge, transform, sampleSurface, M,
} from '../lib/gl.js';

const TAU = Math.PI * 2;
const LIME = [0.761, 0.976, 0.439];
const CYAN = [0.388, 0.89, 1];
const WHITE = [0.93, 0.97, 0.95];
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

export default function (root, bx) {
  initStage(root, bx);
  initTiles(root, bx);
}

/* ================= Geometrie-Bausteine ================= */

/* Rohr mit runden Bögen entlang einer eckigen Linie (alle Punkte in der XY-Ebene) */
function pipe(pts, r = 0.045, bend = 0.12) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1];
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const p0 = mix3(b, a, Math.min(0.45, bend / la)), p1 = mix3(b, c, Math.min(0.45, bend / lc));
    for (let s = 0; s <= 5; s++) {
      const t = s / 5;
      out.push(mix3(mix3(p0, b, t), mix3(b, p1, t), t));
    }
  }
  out.push(pts[pts.length - 1]);
  return tube(out, r, 10);
}
const at = (g, position, rotation = [0, 0, 0]) => transform(g, { position, rotation });

/* Destillationskolonne mit Böden, Kondensator, Rücklauf und Verdampfer */
function buildColumn(bubbleCount) {
  const group = new Group();
  const metal = material({ color: '#a9c4b5', metal: 0.82, shine: 70, spec: 0.8, rim: 0.3 });
  const glass = material({ color: '#1b2a12', additive: true, opacity: 0.62, rim: 1.05, rimColor: '#c2f970', doubleSide: true, spec: 0.9, shine: 130 });
  const lime = material({ color: '#7fae3c', emissive: '#283c10', spec: 0.6, rim: 0.5 });
  const amber = material({ color: '#c98f2c', emissive: '#4a2c05', metal: 0.35, shine: 60, rim: 0.4, rimColor: '#ffc04d' });

  const shellGeo = lathe([[0, -1.52], [0.2, -1.49], [0.34, -1.41], [0.42, -1.26], [0.42, 1.26], [0.34, 1.41], [0.2, 1.49], [0, 1.52]], 40);

  const steel = [];
  for (const y of [-1.26, -0.42, 0.42, 1.26]) steel.push(at(torus(0.43, 0.036, 40, 8), [0, y, 0], [Math.PI / 2, 0, 0]));
  steel.push(at(cylinder(0.31, 0.4, 0.4, 28, { open: true }), [0, -1.68, 0]));
  steel.push(at(cylinder(0.56, 0.56, 0.07, 32), [0, -1.9, 0]));
  // Kopfprodukt -> Kondensator -> Rücklauf
  steel.push(pipe([[0, 1.5, 0], [0, 1.82, 0], [0.9, 1.82, 0], [0.9, 1.5, 0]]));
  steel.push(pipe([[0.9, 1.3, 0], [0.9, 0.98, 0], [0.4, 0.98, 0]]));
  steel.push(pipe([[0.9, 1.0, 0], [1.3, 1.0, 0]], 0.035));
  // Sumpf -> Verdampfer -> Dampf zurück
  steel.push(pipe([[0, -1.5, 0], [0, -1.68, 0], [0.9, -1.68, 0], [0.9, -1.45, 0]]));
  steel.push(pipe([[0.9, -1.2, 0], [0.9, -0.92, 0], [0.4, -0.92, 0]]));
  // Zulauf
  steel.push(pipe([[-0.82, -0.02, 0], [-0.42, -0.02, 0]], 0.05));
  steel.push(at(cylinder(0.085, 0.085, 0.05, 16), [-0.47, -0.02, 0], [0, 0, Math.PI / 2]));
  for (const x of [0.6, 1.2]) steel.push(at(torus(0.205, 0.022, 28, 8), [x, 1.42, 0], [0, Math.PI / 2, 0]));

  const trays = [];
  [-0.98, -0.6, -0.22, 0.16, 0.54, 0.92].forEach((y, i) => trays.push(at(cylinder(0.33, 0.33, 0.032, 28), [i % 2 ? 0.055 : -0.055, y, 0])));

  const heat = [
    at(cylinder(0.2, 0.2, 0.55, 24), [0.9, -1.32, 0], [0, 0, Math.PI / 2]),
  ];
  const cool = [at(cylinder(0.185, 0.185, 0.66, 24), [0.9, 1.42, 0], [0, 0, Math.PI / 2])];
  const coolMat = material({ color: '#4f97a6', emissive: '#082a33', metal: 0.5, shine: 70, rim: 0.6, rimColor: '#63e3ff' });

  group.add(new Mesh(merge(steel), metal), new Mesh(merge(trays), lime), new Mesh(merge(heat), amber), new Mesh(merge(cool), coolMat), new Mesh(shellGeo, glass));

  // aufsteigende Blasen
  const bubbleGeo = sphere(0.03, 8, 6);
  const bubbleMat = material({ color: '#c2f970', unlit: true, additive: true, opacity: 0.75 });
  const bubbles = [];
  for (let i = 0; i < bubbleCount; i++) {
    const m = new Mesh(bubbleGeo, bubbleMat);
    m.userData = { a: Math.random() * TAU, r: Math.random() * 0.26, y: Math.random(), v: 0.12 + Math.random() * 0.22, s: 0.5 + Math.random() };
    bubbles.push(m); group.add(m);
  }
  const animate = (t, speed = 1) => {
    for (const b of bubbles) {
      const u = b.userData, k = (u.y + t * u.v * speed) % 1;
      b.position[0] = Math.cos(u.a + t * 1.4) * u.r; b.position[2] = Math.sin(u.a + t * 1.4) * u.r;
      b.position[1] = -1.22 + k * 2.42;
      const s = u.s * Math.min(1, Math.sin(k * Math.PI) * 2.2);
      b.scale[0] = b.scale[1] = b.scale[2] = s;
    }
  };
  return { group, shellGeo, animate };
}

/* Phenol: Benzolring mit OH-Gruppe */
function buildMolecule() {
  const group = new Group();
  const R = 0.33;
  const ring = Array.from({ length: 6 }, (_, i) => [Math.cos((i * TAU) / 6 + TAU / 12) * R, Math.sin((i * TAU) / 6 + TAU / 12) * R, 0]);
  const out = ring.map((p) => mul3(p, 1.82));
  const oh = mul3(ring[1], 1.86), ohH = [oh[0] - 0.22, oh[1] + 0.09, 0];
  const bond = (a, b, r = 0.026) => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    return transform(cylinder(r, r, Math.hypot(dx, dy), 8), { position: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0], rotation: [0, 0, Math.atan2(dy, dx) - Math.PI / 2] });
  };
  const bonds = [];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % 6];
    bonds.push(bond(p, q));
    if (i % 2 === 0) bonds.push(bond(mul3(p, 0.74), mul3(q, 0.74), 0.018));
    bonds.push(bond(p, i === 1 ? oh : out[i], 0.022));
  });
  bonds.push(bond(oh, ohH, 0.02));
  const carbon = material({ color: '#55705f', metal: 0.65, shine: 60, spec: 0.9, rim: 0.7 });
  const hydrogen = material({ color: '#e9f4e6', shine: 50, spec: 0.5, rim: 0.3 });
  const oxygen = material({ color: '#ff5141', emissive: '#3a0a06', shine: 60, spec: 0.7, rim: 0.4, rimColor: '#ff9a8f' });
  group.add(
    new Mesh(merge(ring.map((p) => at(sphere(0.108, 20, 14), p))), carbon),
    new Mesh(merge([...out.filter((_, i) => i !== 1), ohH].map((p) => at(sphere(0.064, 14, 10), p))), hydrogen),
    new Mesh(at(sphere(0.122, 22, 14), oh), oxygen),
    new Mesh(merge(bonds), material({ color: '#c4d8ca', metal: 0.75, shine: 80, rim: 0.3 })),
  );
  return group;
}

function segments(list) {
  const p = [];
  for (const [a, b] of list) p.push(...a, ...b);
  return p;
}
const CUBE_EDGES = (() => {
  const c = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) c.push([x, y, z]);
  const e = [];
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) if (c[i].filter((v, k) => v !== c[j][k]).length === 1) e.push([c[i], c[j]]);
  return { corners: c, edges: e };
})();

/* Netzgitter / Würfelschwarm mit laufenden Datenpulsen */
function buildLattice(pulseCount) {
  const group = new Group(), inner = new Group(), frame = new Group(), frame2 = new Group();
  const N = 4, SP = 0.56;
  const geo = box(0.15, 0.15, 0.15);
  const nodes = [], edges = [];
  const pos = (i, j, k) => [(i - 1.5) * SP, (j - 1.5) * SP, (k - 1.5) * SP];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) {
    const p = pos(i, j, k), em = [0, 0, 0];
    const mesh = new Mesh(geo, material({ color: '#0f4150', emissive: em, rim: 1, rimColor: '#63e3ff', spec: 0.9, shine: 60 }));
    mesh.position = p;
    inner.add(mesh);
    nodes.push({ mesh, p, em });
    if (i < N - 1) edges.push([p, pos(i + 1, j, k)]);
    if (j < N - 1) edges.push([p, pos(i, j + 1, k)]);
    if (k < N - 1) edges.push([p, pos(i, j, k + 1)]);
  }
  const net = new Lines({ positions: segments(edges), color: '#2d8ea6', opacity: 0.5, additive: true });
  inner.add(net);

  const pulseGeo = sphere(0.036, 8, 6);
  const pulseMat = material({ color: '#d8fbff', unlit: true, additive: true, opacity: 0.95 });
  const pulses = Array.from({ length: pulseCount }, () => {
    const m = new Mesh(pulseGeo, pulseMat);
    inner.add(m);
    return { m, e: (Math.random() * edges.length) | 0, k: Math.random(), v: 1.2 + Math.random() * 2 };
  });

  const S = 1.2;
  frame.add(new Lines({ positions: segments(CUBE_EDGES.edges.map(([a, b]) => [mul3(a, S), mul3(b, S)])), color: '#63e3ff', opacity: 0.55, additive: true }));
  frame.add(new Mesh(merge(CUBE_EDGES.corners.map((c) => at(box(0.09, 0.09, 0.09), mul3(c, S)))), material({ color: '#63e3ff', emissive: '#175a6a' })));
  frame2.add(new Lines({ positions: segments(CUBE_EDGES.edges.map(([a, b]) => [mul3(a, 0.98), mul3(b, 0.98)])), color: '#2a6f86', opacity: 0.45, additive: true }));
  group.add(inner, frame, frame2);

  const animate = (t, dt, energy) => {
    const ox = Math.sin(t * 0.7) * 0.9, oy = Math.cos(t * 0.53) * 0.9, oz = Math.sin(t * 0.91) * 0.9;
    for (const n of nodes) {
      const d = Math.hypot(n.p[0] - ox, n.p[1] - oy, n.p[2] - oz);
      const a = Math.pow(Math.max(0, Math.sin(d * 3.4 - t * (3.6 + energy * 4))), 8);
      n.em[0] = 0.01 + a * 0.5; n.em[1] = 0.07 + a * 0.8; n.em[2] = 0.1 + a * 0.84;
      const s = 0.85 + a * 0.55;
      n.mesh.scale[0] = n.mesh.scale[1] = n.mesh.scale[2] = s;
    }
    for (const p of pulses) {
      p.k += dt * p.v * (1 + energy * 2);
      if (p.k >= 1) {
        const end = edges[p.e][1];
        const next = [];
        edges.forEach((e, i) => { if (e[0] === end) next.push(i); });
        p.e = next.length ? next[(Math.random() * next.length) | 0] : (Math.random() * edges.length) | 0;
        p.k = 0;
      }
      const [a, b] = edges[p.e];
      p.m.position = mix3(a, b, p.k);
    }
  };
  return { group, inner, frame, frame2, nodes, animate };
}

/* Geodätische Kugel (Ikosaeder, einmal unterteilt) */
function icosphere(r) {
  const t = (1 + Math.sqrt(5)) / 2;
  const unit = (p) => { const l = Math.hypot(...p); return [p[0] / l, p[1] / l, p[2] / l]; };
  const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(unit);
  const faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const cache = new Map(), pairs = new Map();
  const mid = (a, b) => {
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (!cache.has(key)) { v.push(unit(mix3(v[a], v[b], 0.5))); cache.set(key, v.length - 1); }
    return cache.get(key);
  };
  for (const [a, b, c] of faces) {
    const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    for (const tri of [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]) {
      for (let i = 0; i < 3; i++) {
        const x = tri[i], y = tri[(i + 1) % 3];
        pairs.set(x < y ? `${x}-${y}` : `${y}-${x}`, [x, y]);
      }
    }
  }
  const verts = v.map((p) => mul3(p, r));
  return { verts, edges: [...pairs.values()].map(([a, b]) => [verts[a], verts[b]]) };
}

const RINGS = [
  { r: 2.1, rot: [Math.PI / 2 + 0.34, 0, 0.3], color: '#c2f970', rgb: LIME, speed: 1.5 },
  { r: 2.3, rot: [Math.PI / 2 - 0.3, 0, -0.42], color: '#63e3ff', rgb: CYAN, speed: -1.15 },
  { r: 1.98, rot: [Math.PI / 2 + 0.05, 0, 1.12], color: '#dffcef', rgb: WHITE, speed: 0.9 },
];
const ringMatrix = RINGS.map((q) => M.compose([0, 0, 0], q.rot, [1, 1, 1]));

/* Die neue Form: Kolonne im Netz, umkreist von drei Bahnen */
function buildFusion(bubbleCount) {
  const group = new Group();
  const core = buildColumn(bubbleCount);
  core.group.scale = [0.76, 0.76, 0.76];
  core.group.position = [-0.2, 0.02, 0];

  const shell = new Group();
  const ico = icosphere(1.66);
  shell.add(new Lines({ positions: segments(ico.edges), color: '#3fb6d3', opacity: 0.42, additive: true }));
  shell.add(new Mesh(merge(ico.verts.map((p) => at(box(0.055, 0.055, 0.055), p))), material({ color: '#bff4ff', emissive: '#2a7f93', unlit: false })));
  const pulseGeo = sphere(0.04, 8, 6);
  const pulseMat = material({ color: '#e9fdff', unlit: true, additive: true });
  const pulses = Array.from({ length: 16 }, () => {
    const m = new Mesh(pulseGeo, pulseMat);
    shell.add(m);
    return { m, e: (Math.random() * ico.edges.length) | 0, k: Math.random(), v: 1 + Math.random() * 2 };
  });

  const orbits = RINGS.map((q, i) => {
    const holder = new Group();
    holder.add(new Mesh(torus(q.r, 0.011, 96, 6), material({ color: q.color, unlit: true, additive: true, opacity: 0.7 })));
    holder.rotation = [...q.rot];
    const bead = new Mesh(sphere(0.085, 16, 10), material({ color: '#ffffff', emissive: q.color, unlit: true }));
    const halo = new Mesh(sphere(0.19, 16, 10), material({ color: q.color, unlit: true, additive: true, opacity: 0.28 }));
    holder.add(bead, halo);
    group.add(holder);
    return { q, bead, halo, a: i * 2.1 };
  });
  group.add(core.group, shell);

  const animate = (t, dt) => {
    core.animate(t, 1.6);
    core.group.rotation[1] = t * 0.5;
    shell.rotation = [t * 0.11, -t * 0.34, 0];
    for (const p of pulses) {
      p.k += dt * p.v;
      if (p.k >= 1) { p.k = 0; p.e = (Math.random() * ico.edges.length) | 0; }
      p.m.position = mix3(ico.edges[p.e][0], ico.edges[p.e][1], p.k);
    }
    for (const o of orbits) {
      o.a += dt * o.q.speed;
      const p = [Math.cos(o.a) * o.q.r, Math.sin(o.a) * o.q.r, 0];
      o.bead.position = p; o.halo.position = p;
    }
  };
  return { group, animate };
}

/* ================= Partikel ================= */
function swarmLeft(n, shellGeo) {
  const p = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const surf = sampleSurface(shellGeo, n);
  for (let i = 0; i < n; i++) {
    const halo = i % 4 === 0;
    const k = halo ? 1.5 + Math.random() * 1.1 : 1.04 + Math.random() * 0.12;
    p[i * 3] = surf[i * 3] * k; p[i * 3 + 1] = surf[i * 3 + 1] * (halo ? 1.06 : 1); p[i * 3 + 2] = surf[i * 3 + 2] * k;
    col.set(mul3(LIME, halo ? 0.34 : 0.42), i * 3);
  }
  return { p, col };
}
function swarmRight(n) {
  const p = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    let q;
    if (i % 3) {
      const [a, b] = CUBE_EDGES.edges[(Math.random() * 12) | 0];
      q = mul3(mix3(a, b, Math.random()), 1.2 + (Math.random() - 0.5) * 0.06);
    } else {
      const u = Math.random() * 2 - 1, a = Math.random() * TAU, s = Math.sqrt(1 - u * u), r = 1.25 + Math.random() * 0.5;
      q = [Math.cos(a) * s * r, u * r, Math.sin(a) * s * r];
    }
    p.set(q, i * 3);
    col.set(mul3(CYAN, i % 3 ? 0.5 : 0.34), i * 3);
  }
  return { p, col };
}
function fusionTargets(n) {
  const p = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const grad = (x) => mix3(LIME, CYAN, Math.min(1, Math.max(0, x / 3.6 + 0.5)));
  for (let i = 0; i < n; i++) {
    const kind = Math.random();
    let q, c;
    if (kind < 0.5) { // drei Bahnen
      const k = (Math.random() * 3) | 0, ring = RINGS[k], a = Math.random() * TAU;
      const w = Math.pow(Math.random(), 2.4) * 0.17, b = Math.random() * TAU;
      q = M.point(ringMatrix[k], [Math.cos(a) * (ring.r + Math.cos(b) * w), Math.sin(a) * (ring.r + Math.cos(b) * w), Math.sin(b) * w]);
      c = mul3(ring.rgb, 0.3 + Math.random() * 0.4);
    } else if (kind < 0.74) { // Hülle
      const u = Math.random() * 2 - 1, a = Math.random() * TAU, s = Math.sqrt(1 - u * u), r = 1.7 + Math.random() * 0.07;
      q = [Math.cos(a) * s * r, u * r, Math.sin(a) * s * r];
      c = mul3(grad(q[0]), 0.36);
    } else { // Wirbelscheibe
      const arm = (Math.random() * 3) | 0, d = Math.pow(Math.random(), 0.8), r = 1.9 + d * 1.35;
      const a = (arm * TAU) / 3 + d * 3.2 + (Math.random() - 0.5) * 0.7;
      q = [Math.cos(a) * r, -0.25 + (Math.random() - 0.5) * 0.2 * (1.2 - d) + Math.sin(a) * 0.12, Math.sin(a) * r * 0.72];
      c = mul3(grad(q[0]), 0.55 * (1.1 - d));
    }
    p.set(q, i * 3); col.set(c, i * 3);
  }
  return { p, col };
}

/* ================= Bühne ================= */
function initStage(root, bx) {
  const { env, clamp, damp, rand, ease, $, $$, loop, fit, pointer, drag, sfx, burst, shake } = bx;
  const stage = $('.pf-stage', root);
  const glCanvas = $('.pf-gl', stage), fxCanvas = $('.pf-fx', stage);
  const labelL = $('.pf-label--l', stage), labelR = $('.pf-label--r', stage);
  const button = $('.pf-connect', stage), range = $('.pf-range', stage), status = $('.pf-status', stage);
  const calm = env.reducedMotion;
  const small = env.coarse || innerWidth < 700;

  const R = createRenderer(glCanvas, { maxDpr: small ? 1.75 : 2 });
  const size = { w: 0, h: 0, lw: 140, rw: 110 };
  const fxs = fit(fxCanvas, (s) => { size.w = s.w; size.h = s.h; size.lw = labelL.offsetWidth; size.rw = labelR.offsetWidth; });
  document.fonts?.ready.then(() => { size.lw = labelL.offsetWidth; size.rw = labelR.offsetWidth; });
  stage.classList.add('is-live');

  const FOV = 32, CAM = [0, 1.15, 11.5], LOOK = [0, -0.1, 0];
  const HALF = Math.tan((FOV * Math.PI) / 360) * Math.hypot(CAM[1] - LOOK[1], CAM[2]);
  const Y = 0.36; // Höhe der Körpermitte
  const YF = 0.66; // Höhe der verschmolzenen Form

  /* ---------- Szene ---------- */
  let scene, cam, lamps, left, right, column, molecule, lattice, fusion, swarmL, swarmR, cloud, dataL, dataR, startCol, target3, stars, pads, floor, waves, moleculeHolder;
  const NS = small ? 750 : 1400;          // je Körper
  const NF = NS * 2 + (small ? 900 : 2200); // Verschmelzung

  if (R) {
    lamps = [
      { position: [-4, 1, 2.4], color: '#c2f970', range: 6.5, intensity: 1 },
      { position: [4, 1, 2.4], color: '#63e3ff', range: 6.5, intensity: 1 },
      { position: [0, 0.6, 2.6], color: '#eafff6', range: 8, intensity: 0 },
    ];
    scene = new Scene({ sky: '#93cbb7', ground: '#0c1813', sun: { dir: [0.35, 0.75, 0.65], color: '#d9ece0' }, lights: lamps });
    cam = new Camera({ fov: FOV, position: [...CAM], target: LOOK });

    // Bodengitter
    const gp = [], gc = [];
    const shade = (x, z) => mul3([0.3, 0.55, 0.45], 0.55 * Math.max(0, 1 - Math.hypot(x / 11, (z + 1) / 6)));
    for (let x = -12; x <= 12; x++) for (let z = -7; z < 4; z++) { gp.push(x, 0, z, x, 0, z + 1); gc.push(...shade(x, z), ...shade(x, z + 1)); }
    for (let z = -7; z <= 4; z++) for (let x = -12; x < 12; x++) { gp.push(x, 0, z, x + 1, 0, z); gc.push(...shade(x, z), ...shade(x + 1, z)); }
    floor = new Lines({ positions: gp, colors: gc, opacity: 0.75, additive: true });
    floor.position = [0, -2.05, 0];
    scene.add(floor);

    // Sternenstaub
    const sn = small ? 260 : 620, sp = new Float32Array(sn * 3), sc = new Float32Array(sn * 3);
    for (let i = 0; i < sn; i++) {
      sp.set([rand(-13, 13), rand(-2, 4.6), rand(-9, -2.5)], i * 3);
      sc.set(mul3(mix3(LIME, CYAN, clamp(sp[i * 3] / 14 + 0.5)), rand(0.2, 0.65)), i * 3);
    }
    stars = new Points({ positions: sp, colors: sc, size: 0.045 });
    Object.assign(stars, { burst: 0, jitter: 0.08, force: 0.05 });
    scene.add(stars);

    // Plattformen
    pads = [LIME, CYAN].map((col) => {
      const g = new Group();
      const seg = (r0, r1, n, gap) => {
        const out = [];
        for (let i = 0; i < n; i++) {
          if (gap && i % gap === 0) continue;
          const a = (i / n) * TAU, b = ((i + 1) / n) * TAU;
          out.push([[Math.cos(a) * r0, 0, Math.sin(a) * r0], [Math.cos(b) * r1, 0, Math.sin(b) * r1]]);
        }
        return segments(out);
      };
      const ticks = [];
      for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; ticks.push([[Math.cos(a) * 1.28, 0, Math.sin(a) * 1.28], [Math.cos(a) * 1.38, 0, Math.sin(a) * 1.38]]); }
      const a = new Lines({ positions: seg(1.18, 1.18, 72), color: col, opacity: 0.6, additive: true });
      const b = new Lines({ positions: [...seg(0.86, 0.86, 60, 5), ...segments(ticks)], color: col, opacity: 0.36, additive: true });
      g.add(a, b);
      g.userData = { a, b };
      scene.add(g);
      return g;
    });

    left = new Group(); right = new Group();
    column = buildColumn(small ? 14 : 24);
    column.group.position = [0.12, 0, 0];
    molecule = buildMolecule();
    moleculeHolder = new Group();
    moleculeHolder.add(molecule);
    left.add(column.group, moleculeHolder);
    lattice = buildLattice(small ? 10 : 18);
    right.add(lattice.group);
    scene.add(left, right);

    fusion = buildFusion(small ? 10 : 18);
    fusion.group.visible = false;
    scene.add(fusion.group);

    dataL = swarmLeft(NS, column.shellGeo);
    dataR = swarmRight(NS);
    swarmL = new Points({ positions: dataL.p, colors: dataL.col, size: 0.036 });
    swarmR = new Points({ positions: dataR.p, colors: dataR.col, size: 0.036 });
    for (const s of [swarmL, swarmR]) Object.assign(s, { burst: 0, jitter: calm ? 0 : 0.035, force: 0.09, radius: 0.28 });
    scene.add(swarmL, swarmR);

    target3 = fusionTargets(NF);
    startCol = new Float32Array(NF * 3);
    startCol.set(dataL.col, 0); startCol.set(dataR.col, NS * 3);
    for (let i = NS * 2; i < NF; i++) startCol.set(mul3(WHITE, 0.55), i * 3);
    cloud = new Points({ positions: target3.p, colors: target3.col, size: 0.038 });
    Object.assign(cloud, { visible: false, jitter: calm ? 0 : 0.02, force: 0.1, radius: 0.3 });
    scene.add(cloud);

    // Schockwellen in 3D
    waves = [[0, 0, 0], [Math.PI / 2, 0, 0]].map((rot) => {
      const m = new Mesh(torus(1, 0.0045, 128, 6), material({ color: '#d9fff0', unlit: true, additive: true, opacity: 0 }));
      m.rotation = rot; m.visible = false;
      scene.add(m);
      return m;
    });
  } else {
    stage.classList.add('is-nogl');
  }

  /* ---------- Zustand ---------- */
  let c = 0, goal = 0, fused = false, modeT = 10, dragging = false, side = -1, fromFused = false, moved = 0;
  let engaged = false, interacted = false, seen = 0, demoT = -1, shock = -1, shockK = 1, spin = 0, notch = 0, zap = 1.2;
  let sliderOwns = false, sliderHeld = false, phase = 0, latPhase = 0, shown = -1;
  const lay = { S: 1, F: 1, narrow: false, start: 5, contact: 1.2, ppu: 80, travel: 300, x: 5 };

  function layout() {
    const w = size.w || 1, h = size.h || 1;
    const hw = (HALF * w) / h;
    lay.S = clamp(hw / 4.1, 0.74, 1.14);
    lay.narrow = hw < 4;
    lay.F = clamp((hw - 0.1) / 2.5, 0.8, 1.18);
    lay.start = clamp(hw - 1.55 * lay.S - 0.05, 1.45, 5.6);
    lay.contact = 1.02 * lay.S;
    lay.ppu = h / (2 * HALF);
    lay.travel = Math.max(120, (lay.start - lay.contact) * lay.ppu);
    lay.x = lay.start + (lay.contact - lay.start) * c;
  }
  const project = (p) => (R ? cam.project(p) : { x: size.w / 2 + p[0] * lay.ppu, y: size.h / 2 - (p[1] - LOOK[1]) * lay.ppu });

  /* Körper an die aktuelle Position setzen */
  function place(t) {
    const { S, x } = lay;
    const k = fused ? 1 - clamp(modeT / 0.2) : modeT < 0.35 ? 0 : ease.back(clamp((modeT - 0.35) / 0.6));
    const tremble = !calm && !fused && c > 0.66 ? (c - 0.66) * 0.12 : 0;
    const bob = calm ? 0 : Math.sin(t * 1.1) * 0.06;
    [[left, -1, bob], [right, 1, -bob]].forEach(([g, s, b]) => {
      g.position = [s * x + rand(-1, 1) * tremble, Y + b + rand(-1, 1) * tremble, 0];
      g.rotation = [0, 0, s * c * c * 0.09];
      const sc = S * k * (1 + (g.userData?.hover || 0) * 0.05);
      g.scale = [sc, sc, sc];
      g.visible = k > 0.002;
    });
    return k;
  }

  /* Schwarm-Positionen (Weltkoordinaten) in das Koordinatensystem der Verschmelzungswolke umrechnen */
  function swarmStart(at = c) {
    const out = new Float32Array(NF * 3);
    const keep = [left.scale, right.scale, left.position, right.position];
    const x = lay.start + (lay.contact - lay.start) * at;
    left.scale = right.scale = [lay.S, lay.S, lay.S];
    left.position = [-x, Y, 0]; right.position = [x, Y, 0];
    scene.updateWorld();
    const local = (w) => [w[0] / lay.F, (w[1] - YF) / lay.F, w[2] / lay.F];
    [[left, dataL.p, 0], [right, dataR.p, NS]].forEach(([g, data, o]) => {
      for (let i = 0; i < NS; i++) out.set(local(M.point(g.world, [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]])), (i + o) * 3);
    });
    for (let i = NS * 2; i < NF; i++) out.set([rand(-0.25, 0.25), rand(-0.7, 0.7), rand(-0.25, 0.25)], i * 3);
    [left.scale, right.scale, left.position, right.position] = keep;
    return out;
  }
  function rotatedTargets() {
    const out = new Float32Array(NF * 3), cs = Math.cos(spin), sn = Math.sin(spin);
    for (let i = 0; i < NF * 3; i += 3) {
      const x = target3.p[i], z = target3.p[i + 2];
      out[i] = x * cs + z * sn; out[i + 1] = target3.p[i + 1]; out[i + 2] = -x * sn + z * cs;
    }
    return out;
  }

  function impact(strength = 1) {
    shock = 0; shockK = strength;
    if (calm) return;
    const r = stage.getBoundingClientRect();
    const p = project([0, YF, 0]);
    if (strength >= 1) {
      shake(stage, 16);
      burst(r.left + p.x, r.top + p.y, { color: '#c2f970', count: 46, power: 1.7 });
      burst(r.left + p.x, r.top + p.y, { color: '#63e3ff', count: 46, power: 1.3 });
      sfx('punch', 1.3); sfx('bell', 0.9); setTimeout(() => sfx('success', 0.8), 420);
    } else {
      burst(r.left + p.x, r.top + p.y, { color: '#e9fff5', count: 18, power: 0.8 });
      sfx('pop', 1);
    }
  }

  function fuse() {
    fused = true; c = 1; goal = 1; modeT = 0; spin = 0; demoT = demoT >= 0 ? -2 : demoT;
    layout();
    if (R) {
      place(0);
      cloud.b.set(swarmStart()); cloud.cb.set(startCol); cloud.mix = 1;
      cloud.morphTo(target3.p, target3.col);
      if (calm) cloud.mix = 1;
      cloud.rotation = [0, 0, 0];
      cloud.visible = true;
      swarmL.visible = swarmR.visible = false;
    }
    stage.classList.add('is-fused');
    button.textContent = 'Trennen';
    status.textContent = 'Verbunden: Industrial AI.';
    if (sliderOwns) { range.value = 100; range.style.setProperty('--fill', '100%'); }
    impact(1);
  }

  function split() {
    fused = false; modeT = 0;
    layout();
    if (R) {
      cloud.b.set(rotatedTargets()); cloud.cb.set(target3.col); cloud.mix = 1;
      cloud.rotation = [0, 0, 0];
      cloud.morphTo(swarmStart(Math.min(c, goal)), startCol);
      cloud.visible = true;
    }
    stage.classList.remove('is-fused');
    button.textContent = 'Verbinden';
    status.textContent = 'Getrennt: Verfahrenstechnik sowie Software und KI.';
    sfx('whoosh', 1);
  }

  /* ---------- Eingaben ---------- */
  const touched = () => { interacted = true; if (demoT > -1) demoT = -2; };

  button.addEventListener('click', () => {
    touched(); sliderOwns = false;
    goal = fused ? 0 : 1;
    if (!fused) sfx('whoosh', 0.8);
  });
  range.addEventListener('pointerdown', () => { sliderHeld = true; });
  range.addEventListener('input', () => {
    touched(); sliderOwns = true;
    goal = Number(range.value) / 100;
    range.style.setProperty('--fill', `${range.value}%`);
  });
  const sliderRelease = () => {
    if (!sliderHeld) return;
    sliderHeld = false;
    if (sliderOwns && goal > (fused ? 0.86 : 0.72)) { goal = 1; sliderOwns = false; }
  };
  addEventListener('pointerup', sliderRelease);
  addEventListener('pointercancel', sliderRelease);

  drag(stage, {
    start(s) {
      if (s.event.target.closest('button, input, a')) return false;
      dragging = true; engaged = false; moved = 0; fromFused = fused;
      side = s.x < size.w / 2 ? -1 : 1;
      stage.classList.add('is-grabbing');
    },
    move(s) {
      moved += Math.abs(s.dx) + Math.abs(s.dy);
      let step = s.dx;
      if (!engaged) {
        if (Math.abs(s.tx) < 4 || (s.event.pointerType !== 'mouse' && Math.abs(s.ty) > Math.abs(s.tx))) return;
        engaged = true; step = s.tx;
        touched(); sliderOwns = false;
        // In der Mitte gegriffen: die erste Bewegung bestimmt die Seite beim Trennen
        if (fused && Math.abs(s.x - s.tx - size.w / 2) < 70) side = Math.sign(s.tx);
      }
      c = clamp(c - (side * step) / lay.travel);
      goal = c;
    },
    end(s) {
      dragging = false;
      stage.classList.remove('is-grabbing');
      const up = s.event.type === 'pointerup';
      if (up && moved < 6) { // Antippen
        touched(); sliderOwns = false;
        if (fused) impact(0.5);
        else { goal = c + 0.36 > 0.72 ? 1 : c + 0.36; sfx('pop', 0.8); }
        return;
      }
      if (!engaged) return;
      if (fused) goal = 1;
      else goal = !up ? c : fromFused ? Math.min(c, 0.45) : c > 0.7 ? 1 : c;
    },
  });

  const ptr = pointer(stage);

  /* ---------- Funken, Feldlinien, Blitz (2D-Ebene) ---------- */
  const arcs = [];
  const zigzag = () => {
    let o = [0, 0], amp = 1;
    for (let k = 0; k < 4; k++) {
      const n = [];
      for (let i = 0; i < o.length - 1; i++) n.push(o[i], (o[i] + o[i + 1]) / 2 + rand(-amp, amp));
      n.push(o[o.length - 1]);
      o = n; amp *= 0.56;
    }
    return o;
  };
  const newArc = () => ({
    a: [rand(0.1, 0.75), rand(-1.25, 1.25), rand(-0.3, 0.5)],
    b: (Math.random() * 64) | 0,
    life: rand(0.1, 0.3), t: 0, off: zigzag(), regen: 0, fork: Math.random() < 0.35 ? [rand(0.25, 0.7), rand(-1, 1)] : null,
  });

  function anchorA(a) {
    if (!R) return project([-lay.x + a[0] * lay.S * 0.6, Y + a[1] * lay.S, 0]);
    return project(M.point(column.group.world, [a[0] * 0.55, a[1], a[2]]));
  }
  function anchorB(i) {
    if (!R) return project([lay.x - lay.S * 0.7, Y + (((i % 8) - 3.5) / 3.5) * lay.S, 0]);
    // bevorzugt Knoten auf der inneren Seite
    let best = null;
    for (let k = 0; k < 3; k++) {
      const p = M.point(lattice.inner.world, lattice.nodes[(i + k * 21) % 64].p);
      if (!best || p[0] < best[0]) best = p;
    }
    return project(best);
  }

  function strokeGlow(ctx, path, style, alpha, width) {
    ctx.strokeStyle = style;
    for (const [w, a] of [[11, 0.07], [4.5, 0.2], [1.3, 1]]) {
      ctx.lineWidth = w * width; ctx.globalAlpha = a * alpha;
      ctx.stroke(path);
    }
  }
  function glow(ctx, x, y, r, inner, outer = 'rgba(0,0,0,0)') {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, inner); g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /* Fallback ohne WebGL2: Kolonne, Netz und neue Form als flache Zeichnung */
  function drawFlat(ctx, t, pl, pr, mid) {
    const u = lay.ppu * lay.S;
    const column = (x, y, k) => {
      ctx.globalAlpha = 1; ctx.strokeStyle = '#c2f970'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(x - 0.42 * k, y - 1.5 * k, 0.84 * k, 3 * k, 0.42 * k); ctx.stroke();
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(x - 0.3 * k, y + (i * 0.38 - 0.95) * k); ctx.lineTo(x + 0.3 * k, y + (i * 0.38 - 0.95) * k); ctx.stroke(); }
    };
    const dots = (x, y, r, n) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + t * 0.3;
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 3 + i);
        ctx.fillStyle = '#63e3ff'; ctx.fillRect(x + Math.cos(a) * r - 3, y + Math.sin(a) * r - 3, 6, 6);
      }
    };
    if (!fused) {
      glow(ctx, pl.x, pl.y, 1.5 * u, 'rgba(194,249,112,.28)');
      glow(ctx, pr.x, pr.y, 1.5 * u, 'rgba(99,227,255,.28)');
      column(pl.x, pl.y, u);
      for (let i = 0; i < 16; i++) {
        ctx.globalAlpha = 0.45 + 0.55 * Math.max(0, Math.sin(t * 3 - (i % 4) - ((i / 4) | 0)));
        ctx.fillStyle = '#63e3ff'; ctx.fillRect(pr.x + ((i % 4) - 1.5) * 0.55 * u - 5, pr.y + (((i / 4) | 0) - 1.5) * 0.55 * u - 5, 10, 10);
      }
    } else {
      const k = lay.ppu * lay.F;
      glow(ctx, mid.x, mid.y, 2.2 * k, 'rgba(170,245,200,.28)');
      column(mid.x, mid.y, k * 0.76);
      dots(mid.x, mid.y, 1.66 * k, 28);
      RINGS.forEach((q, i) => {
        ctx.globalAlpha = 0.8; ctx.strokeStyle = q.color; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(mid.x, mid.y, q.r * k, q.r * k * 0.26, (i - 1) * 0.38, 0, TAU); ctx.stroke();
      });
    }
    ctx.globalAlpha = 1;
  }

  function overlay(dt, t, bodyK) {
    const { ctx, w, h } = fxs;
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const mid = project([0, fused ? YF : Y, 0]);
    const pl = project([-lay.x, Y, 0]), pr = project([lay.x, Y, 0]);

    if (!R) drawFlat(ctx, t, pl, pr, mid);

    if (!fused && bodyK > 0.6) {
      const appear = clamp((bodyK - 0.6) / 0.4);
      // magnetische Feldlinien
      const x0 = pl.x + 0.55 * lay.S * lay.ppu, x1 = pr.x - 0.8 * lay.S * lay.ppu;
      if (x1 > x0 + 10) {
        const grad = ctx.createLinearGradient(x0, 0, x1, 0);
        grad.addColorStop(0, '#c2f970'); grad.addColorStop(1, '#63e3ff');
        ctx.strokeStyle = grad; ctx.lineWidth = 1.2;
        ctx.setLineDash([2, 11]); ctx.lineDashOffset = -t * (18 + c * 90);
        for (let k = -2; k <= 2; k++) {
          const bend = k * (34 + 20 * (1 - c)) * lay.S;
          ctx.globalAlpha = (0.2 + c * 0.45) * appear * (1 - Math.abs(k) * 0.2);
          ctx.beginPath(); ctx.moveTo(x0, mid.y + k * 16);
          ctx.bezierCurveTo(x0 + (x1 - x0) * 0.3, mid.y + bend * 2, x0 + (x1 - x0) * 0.7, mid.y + bend * 2, x1, mid.y + k * 16);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }
      // Energiekugel in der Mitte
      if (c > 0.3) {
        const e = (c - 0.3) / 0.7;
        ctx.globalAlpha = appear;
        glow(ctx, mid.x, mid.y, (20 + e * e * 150) * (1 + Math.sin(t * 34) * 0.07 * e), `rgba(225,255,240,${0.75 * e * e})`);
      }
      // Funkenbrücken
      let want = c < 0.1 ? 0 : 1 + Math.floor(Math.pow((c - 0.1) / 0.9, 1.6) * (small ? 9 : 14));
      zap -= dt;
      if (want === 0 && zap < 0 && !calm) { arcs.push(newArc()); zap = rand(0.7, 1.9); }
      if (calm) want = Math.min(want, 2);
      for (let i = arcs.length - 1; i >= 0; i--) if ((arcs[i].t += dt) > arcs[i].life) arcs.splice(i, 1);
      while (arcs.length < want) arcs.push(newArc());
      for (const arc of arcs) {
        const A = anchorA(arc.a), B = anchorB(arc.b);
        if ((arc.regen -= dt) < 0) { arc.off = zigzag(); arc.regen = 0.055; }
        const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
        const amp = Math.min(46, len * 0.11);
        const pt = (i) => [A.x + (dx * i) / 16 + nx * arc.off[i] * amp, A.y + (dy * i) / 16 + ny * arc.off[i] * amp];
        const path = new Path2D();
        path.moveTo(A.x, A.y);
        for (let i = 1; i <= 16; i++) path.lineTo(...pt(i));
        if (arc.fork) {
          const [f, dir] = arc.fork, [fx0, fy0] = pt(Math.round(f * 16));
          path.moveTo(fx0, fy0);
          path.lineTo(fx0 + dx * 0.07 + nx * dir * 24, fy0 + dy * 0.07 + ny * dir * 24);
          path.lineTo(fx0 + dx * 0.12 + nx * dir * 52, fy0 + dy * 0.12 + ny * dir * 52);
        }
        const grad = ctx.createLinearGradient(A.x, A.y, B.x, B.y);
        grad.addColorStop(0, '#c2f970'); grad.addColorStop(0.5, '#f4fffb'); grad.addColorStop(1, '#63e3ff');
        const fade = Math.sin((arc.t / arc.life) * Math.PI) * 0.5 + 0.5;
        strokeGlow(ctx, path, grad, (0.4 + c * 0.6) * fade * appear, 0.8 + c * 0.6);
        ctx.globalAlpha = fade * appear;
        glow(ctx, A.x, A.y, 9 + c * 8, 'rgba(194,249,112,.85)');
        glow(ctx, B.x, B.y, 9 + c * 8, 'rgba(99,227,255,.85)');
      }
    } else arcs.length = 0;

    if (fused) { // Kern leuchtet
      ctx.globalAlpha = clamp(modeT - 0.4) * (0.8 + Math.sin(t * 2.2) * 0.2);
      glow(ctx, mid.x, mid.y, 150 * lay.F, 'rgba(120,230,190,.2)');
    }

    if (shock >= 0 && !calm) {
      const k = shock / 1.25;
      const flash = Math.max(0, 1 - shock / 0.55);
      if (flash > 0 && shockK >= 1) {
        const fr = Math.max(w * 0.42, 260);
        ctx.save();
        ctx.translate(mid.x, mid.y); ctx.scale(1, Math.min(1, (h * 0.52) / fr));
        ctx.globalAlpha = flash * flash;
        glow(ctx, 0, 0, fr, 'rgba(255,255,255,.98)');
        ctx.restore();
        // anamorphotischer Lichtstreifen
        ctx.save();
        ctx.translate(mid.x, mid.y); ctx.scale(1, 0.018 + flash * 0.02);
        ctx.globalAlpha = flash;
        glow(ctx, 0, 0, w * 0.75, 'rgba(210,255,245,1)');
        ctx.restore();
      }
      for (let i = 0; i < 3; i++) {
        const q = clamp((shock - i * 0.11) / 0.95);
        if (q <= 0 || q >= 1) continue;
        const r = ease.out(q) * Math.max(w * 0.55, 340) * shockK;
        ctx.globalAlpha = (1 - q) * (1 - q) * (i ? 0.7 : 1);
        ctx.strokeStyle = ['#ffffff', '#c2f970', '#63e3ff'][i];
        ctx.lineWidth = (1 - q) * (1 - q) * 11 * shockK + 1;
        ctx.beginPath(); ctx.ellipse(mid.x, mid.y, r, r * (i === 0 ? 0.62 : 0.28), 0, 0, TAU); ctx.stroke();
      }
      if (k >= 1) shock = -1;
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function labels() {
    const W = size.w, k = fused ? 0 : clamp(1 - (c - 0.66) / 0.24) * clamp((modeT - 0.4) / 0.4);
    [[labelL, -1, size.lw], [labelR, 1, size.rw]].forEach(([el, s, lw]) => {
      const p = project([s * lay.x, Y - 2.5 * lay.S, 0]);
      let px = clamp(p.x - lw / 2, 8, Math.max(8, W - lw - 8));
      px = s < 0 ? Math.min(px, W / 2 - lw - 4) : Math.max(px, W / 2 + 4);
      const bar = Math.min(440, W - 28) / 2 + 8;
      const overBar = px + lw > W / 2 - bar && px < W / 2 + bar;
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${Math.min(p.y, size.h - (overBar ? 124 : 58)).toFixed(1)}px, 0)`;
      el.style.opacity = k.toFixed(3);
    });
  }

  /* ---------- Bildschleife ---------- */
  loop(stage, (dt, t) => {
    if (!size.w) return;
    seen += dt; modeT += dt;
    if (shock >= 0) shock += dt;
    layout();

    // Demo: einmal von selbst verschmelzen
    if (!interacted && !calm && demoT === -1 && seen > 1.5) demoT = 0;
    if (demoT >= 0) {
      demoT += dt;
      c = demoT < 2.2 ? 0.8 * ease.inOut(clamp(demoT / 2.2)) : 0.8 + 0.2 * Math.pow(clamp((demoT - 2.2) / 0.8), 3);
      if (demoT >= 3) c = 1;
      goal = c;
    } else if (!dragging) {
      if (goal >= 1 && c < 1 && !calm) c = Math.min(1, c + dt * (0.4 + c * c * 2.6)); // magnetisch: beschleunigt
      else c = damp(c, goal, calm ? 30 : 10, dt);
      if (Math.abs(goal - c) < 0.0008) c = goal;
    }
    if (!fused && c >= 0.985) fuse();
    else if (fused && c < 0.86) split();
    layout();

    const n = Math.floor(c * 9);
    if (n !== notch) { if (!fused && n > notch && c > 0.2) sfx(c > 0.7 ? 'buzz' : 'tick', 0.35 + c * 0.4); notch = n; }

    stage.classList.toggle('is-near', c > 0.22);
    const pct = Math.round(c * 100);
    if (!sliderOwns && pct !== shown) {
      shown = pct;
      range.value = pct;
      range.style.setProperty('--fill', `${pct}%`);
      range.setAttribute('aria-valuetext', fused ? 'verbunden' : pct > 55 ? 'nah' : 'getrennt');
    } else if (sliderOwns) shown = -1;

    const slow = calm ? 0.12 : 1;
    const boost = 1 + c * c * 3;
    phase += dt * slow * boost; latPhase += dt * slow;
    let bodyK = fused ? 0 : modeT < 0.35 ? 0 : ease.back(clamp((modeT - 0.35) / 0.6));

    if (R) {
      const near = ptr.inside && !dragging ? ptr.nx : 0;
      left.userData = { hover: damp(left.userData?.hover || 0, near < -0.12 && !fused ? 1 : 0, 9, dt) };
      right.userData = { hover: damp(right.userData?.hover || 0, near > 0.12 && !fused ? 1 : 0, 9, dt) };
      bodyK = place(t);

      // Verfahrenstechnik
      column.group.rotation = [0, Math.sin(phase * 0.42) * 0.42, 0];
      column.animate(t * slow, 1 + c * 2);
      moleculeHolder.position = [lay.narrow ? -0.74 : -1.02, (lay.narrow ? 1.02 : 0.66) + Math.sin(phase * 0.9) * 0.09, lay.narrow ? 0.7 : 0.55];
      moleculeHolder.scale = lay.narrow ? [0.84, 0.84, 0.84] : [1, 1, 1];
      molecule.rotation = [0.35 + Math.sin(phase * 0.5) * 0.45, Math.sin(phase * 0.62) * 0.9, phase * 0.35];
      // Software & KI
      lattice.inner.rotation = [0.42 + Math.sin(latPhase * 0.3) * 0.14, 0.6 + phase * 0.26, 0];
      lattice.frame.rotation = [phase * 0.11 + 0.3, -phase * 0.19, 0.12];
      lattice.frame2.rotation = [-phase * 0.16, phase * 0.13, 0.7];
      lattice.animate(t * slow, dt * slow, c);

      // Plattformen
      const pad = fused ? clamp(modeT / 0.7) : 1 - clamp(modeT / 0.6);
      pads.forEach((g, i) => {
        const s = i ? 1 : -1, grow = 1 + ease.inOut(pad) * (i ? 0.5 : 0.75);
        g.position = [s * lay.x * (1 - ease.inOut(pad)), Y - 1.98 * lay.S, 0];
        g.scale = [lay.S * grow, 1, lay.S * grow];
        g.userData.a.rotation[1] = t * 0.12 * s * slow;
        g.userData.b.rotation[1] = -t * 0.3 * s * slow * boost;
      });

      // Schwärme
      const showSwarm = !fused && (modeT > 0.85 || calm);
      for (const [s, g] of [[swarmL, left], [swarmR, right]]) {
        s.visible = showSwarm;
        s.position = g.position; s.rotation = [0, Math.sin(t * 0.3) * 0.3 * slow * (g === left ? 1 : -1), g.rotation[2]];
        s.scale = [lay.S, lay.S, lay.S];
        s.time = t * slow;
      }

      // Verschmelzung
      const coreK = fused ? (calm ? 1 : ease.back(clamp((modeT - 0.55) / 0.75))) : 1 - clamp(modeT / 0.22);
      fusion.group.visible = coreK > 0.002;
      const stretch = fused ? 1 + (1 - c) * 1.5 : 1;
      if (cloud.visible) {
        if (cloud.mix < 1) cloud.mix = Math.min(1, cloud.mix + dt / (calm ? 0.3 : fused ? 1.55 : 0.85));
        cloud.burst = fused ? 1.5 : 0.45;
        cloud.time = t * slow;
        if (fused) spin += dt * 0.24 * slow * cloud.mix * cloud.mix;
        cloud.rotation = [0, fused ? spin : 0, 0];
        cloud.position = [0, YF, 0];
        cloud.scale = [lay.F * stretch, lay.F / Math.sqrt(stretch), lay.F];
        if (!fused && (cloud.mix >= 1 || calm)) cloud.visible = false;
      }
      if (fusion.group.visible) {
        fusion.group.position = [0, YF, 0];
        fusion.group.rotation = [0, spin, 0];
        fusion.group.scale = [lay.F * coreK * stretch, (lay.F * coreK) / Math.sqrt(stretch), lay.F * coreK];
        fusion.animate(t * slow, dt * slow);
      }

      // Licht
      const flash = shock >= 0 ? Math.max(0, 1 - shock / 0.8) * shockK : 0;
      lamps[0].position = [fused ? -2.6 : -lay.x + 0.9, 1, 2.2];
      lamps[1].position = [fused ? 2.6 : lay.x - 0.9, 1, 2.2];
      lamps[2].intensity = (fused ? 0.5 : c * c * c * 1.3) + (calm ? 0 : flash * 3.5);

      waves.forEach((m, i) => {
        const q = shock >= 0 && !calm ? clamp((shock - i * 0.08) / 1.1) : 0;
        m.visible = q > 0 && q < 1;
        const r = 0.3 + ease.out(q) * 6.5 * shockK;
        m.position = [0, fused ? YF : Y, 0];
        m.scale = [r, r, r];
        m.material.opacity = (1 - q) * (1 - q) * 0.85;
      });

      // Kamera: leichte Parallaxe
      const px = ptr.inside && !calm ? ptr.nx : 0, py = ptr.inside && !calm ? ptr.ny : 0;
      cam.position = [damp(cam.position[0], CAM[0] + px * 0.55, 4, dt), damp(cam.position[1], CAM[1] + py * 0.3, 4, dt), CAM[2]];
      const rep = ptr.inside ? [ptr.nx, ptr.ny] : [9, 9];
      swarmL.pointer = swarmR.pointer = cloud.pointer = stars.pointer = rep;
      stars.time = t * slow * 0.5;
      R.render(scene, cam);
    } else if (shock > 1.3) shock = -1;

    overlay(dt, t, bodyK);
    labels();
  });
}

/* ================= Lebendige Sprungkacheln ================= */
function initTiles(root, bx) {
  const { env, clamp, damp, $, $$, loop, fit } = bx;
  const L = '#c2f970', C = '#63e3ff', V = '#a98bff', A = '#ffc04d', I = '#eef3ea';

  const dot = (x, px, py, r, col, a = 1) => { x.globalAlpha = a; x.fillStyle = col; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); x.globalAlpha = 1; };
  const line = (x, pts, col, width = 1.5, a = 1) => {
    x.globalAlpha = a; x.strokeStyle = col; x.lineWidth = width; x.beginPath();
    pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)));
    x.stroke(); x.globalAlpha = 1;
  };
  const rrect = (x, px, py, w, h, r, col, fill, width = 1.5) => {
    x.beginPath(); x.roundRect(px, py, w, h, r);
    if (fill) { x.fillStyle = fill; x.fill(); }
    x.strokeStyle = col; x.lineWidth = width; x.stroke();
  };

  const draw = {
    agents(x, w, h, t, hv) {
      const cx = w / 2, cy = h / 2 + 2;
      const nodes = [[-0.34, -0.26], [0.33, -0.3], [0.36, 0.26], [-0.32, 0.3]].map(([dx, dy], i) => [cx + dx * w + Math.sin(t + i * 2) * 3, cy + dy * h + Math.cos(t * 1.2 + i) * 2.5]);
      nodes.forEach(([nx, ny], i) => {
        line(x, [[cx, cy], [nx, ny]], L, 1, 0.3);
        const k = (t * 0.55 + i * 0.27) % 1, back = Math.floor(t * 0.55 + i * 0.27) % 2;
        const q = back ? 1 - k : k;
        dot(x, cx + (nx - cx) * q, cy + (ny - cy) * q, 2.8, back ? C : L);
        rrect(x, nx - 11, ny - 8, 22, 16, 4, C, '#0f1f20', 1.2);
        line(x, [[nx - 6, ny - 2], [nx + 6, ny - 2]], C, 1.2, 0.8);
        line(x, [[nx - 6, ny + 3], [nx + 1 + Math.sin(t * 3 + i) * 3, ny + 3]], C, 1.2, 0.5);
      });
      dot(x, cx, cy, 19 + Math.sin(t * 3) * 2 + hv * 3, L, 0.14);
      x.beginPath();
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + t * 0.4; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * 12, cy + Math.sin(a) * 12); }
      x.closePath(); x.fillStyle = L; x.fill();
      dot(x, cx, cy, 4, '#0a100e');
    },
    sensor(x, w, h, t) {
      const f = (u) => h * 0.54 - (Math.sin(u * 0.043) * 0.62 + Math.sin(u * 0.019 + 1.4) * 0.38) * h * 0.27;
      const off = t * 26, now = w * 0.74;
      for (const [k, a] of [[0, 0.2], [1, 0.13]]) {
        const pts = [];
        for (let u = 0; u <= w; u += 4) pts.push([u, h * (0.3 + k * 0.45) + Math.sin((u + off) * (0.13 + k * 0.05)) * 5 + Math.sin((u + off) * 0.31) * 3]);
        line(x, pts, I, 1, a);
      }
      const seen = [], next = [];
      for (let u = 0; u <= now; u += 3) seen.push([u, f(u + off)]);
      for (let u = now; u <= w; u += 3) next.push([u, f(u + off)]);
      x.fillStyle = 'rgba(99,227,255,.14)'; x.beginPath();
      next.forEach(([u, v], i) => x[i ? 'lineTo' : 'moveTo'](u, v - 3 - (u - now) * 0.28));
      [...next].reverse().forEach(([u, v]) => x.lineTo(u, v + 3 + (u - now) * 0.28));
      x.fill();
      line(x, seen, C, 2.2);
      x.setLineDash([3, 4]); line(x, next, C, 2); x.setLineDash([]);
      const gap = 38;
      for (let u = gap - (off % gap); u < now - 6; u += gap) { const id = Math.round((u + off) / gap); dot(x, u, f(u + off) + Math.sin(id * 7.3) * 5, 2.8, A); }
      line(x, [[now, 10], [now, h - 8]], I, 1, 0.22);
      dot(x, now, f(now + off), 8, C, 0.25); dot(x, now, f(now + off), 3.6, '#fff');
    },
    batch(x, w, h, t) {
      const f = (p) => h * 0.84 - h * 0.62 * (1 / (1 + Math.exp(-(p - 0.26) * 16)) - 0.42 / (1 + Math.exp(-(p - 0.77) * 22)));
      const x0 = 12, x1 = w - 12;
      const curve = (to, wob, amp) => {
        const pts = [];
        for (let i = 0; i <= 60; i++) { const p = (i / 60) * to; pts.push([x0 + p * (x1 - x0), f(p) + Math.sin(p * 17 + wob) * amp]); }
        return pts;
      };
      const band = curve(1, 0, 0);
      x.fillStyle = 'rgba(169,139,255,.17)'; x.beginPath();
      band.forEach(([u, v], i) => x[i ? 'lineTo' : 'moveTo'](u, v - 8));
      [...band].reverse().forEach(([u, v]) => x.lineTo(u, v + 8));
      x.fill();
      line(x, curve(1, 2, 3.5), I, 1, 0.18); line(x, curve(1, 4.4, 4), I, 1, 0.14);
      for (const p of [0.26, 0.77]) line(x, [[x0 + p * (x1 - x0), 12], [x0 + p * (x1 - x0), h - 6]], I, 1, 0.12);
      const p = Math.min(1, (t * 0.17) % 1.18), run = curve(p, 1.1, 2.2);
      line(x, run, V, 2.6);
      const [hx, hy] = run[run.length - 1];
      dot(x, hx, hy, 9, V, 0.3); dot(x, hx, hy, 3.6, '#fff');
    },
    flux(x, w, h, t) {
      const s = Math.min(1, w / 210), cx = w / 2, cy = h / 2 + 3;
      const rx = cx - 44 * s, colx = cx + 30 * s;
      const pipes = [
        [[8, cy + 4], [rx - 17, cy + 4]],
        [[rx + 17, cy + 4], [colx - 9, cy + 4]],
        [[colx, cy - 34], [colx, 9], [w - 10, 9]],
        [[colx, cy + 34], [colx, h - 6], [w - 10, h - 6]],
      ];
      pipes.forEach((p, i) => {
        line(x, p, L, 1.4, 0.3);
        x.setLineDash([4, 9]); x.lineDashOffset = -t * 30;
        line(x, p, i === 3 ? A : i === 2 ? C : L, 2.2);
        x.setLineDash([]);
      });
      x.beginPath(); x.arc(rx, cy + 4, 17, 0, TAU); x.fillStyle = '#14241a'; x.fill(); x.strokeStyle = L; x.lineWidth = 1.8; x.stroke();
      const b = Math.cos(t * 5) * 10;
      line(x, [[rx, cy - 20], [rx, cy + 9]], I, 1.5, 0.8);
      line(x, [[rx - b, cy + 9], [rx + b, cy + 9]], I, 2.5, 0.9);
      rrect(x, colx - 9, cy - 34, 18, 68, 9, L, '#14241a', 1.8);
      for (let i = 0; i < 5; i++) line(x, [[colx - 6, cy - 22 + i * 11], [colx + 6, cy - 22 + i * 11]], L, 1, 0.5);
      for (let i = 0; i < 4; i++) { const k = (t * 0.45 + i * 0.25) % 1; dot(x, colx + Math.sin(i * 9) * 4, cy + 28 - k * 56, 1.8, C, Math.sin(k * Math.PI)); }
    },
    voice(x, w, h, t) {
      const cy = h / 2 + 3, ww = w * 0.46, n = 13;
      for (let i = 0; i < n; i++) {
        const u = 12 + (i / (n - 1)) * (ww - 16);
        const env2 = Math.sin((i / (n - 1)) * Math.PI) * 0.8 + 0.2;
        const amp = 3 + Math.abs(Math.sin(t * 4.1 + i * 1.7) * Math.sin(t * 2.3 + i * 0.6)) * h * 0.34 * env2;
        line(x, [[u, cy - amp], [u, cy + amp]], A, 3, 0.55 + env2 * 0.45);
      }
      const ax = ww + 8 + (Math.sin(t * 4) + 1) * 1.5;
      line(x, [[ax - 3, cy], [ax + 9, cy]], I, 1.5, 0.7); line(x, [[ax + 4, cy - 5], [ax + 9, cy], [ax + 4, cy + 5]], I, 1.5, 0.7);
      const px = ww + 28, pw = Math.max(40, w - px - 12), ph = h - 18;
      rrect(x, px, 11, pw, ph, 6, A, '#211b0e', 1.4);
      const k = (t * 0.55) % 1.9;
      for (let i = 0; i < 4; i++) {
        const g = clamp((k - i * 0.24) * 3.5);
        if (g > 0) line(x, [[px + 9, 23 + i * 11], [px + 9 + (pw - 18) * [0.85, 0.6, 0.72, 0.5][i] * g, 23 + i * 11]], I, 3, 0.6);
      }
      const done = clamp((k - 1.1) * 4);
      if (done > 0) line(x, [[px + pw - 9 - (pw - 18) * 0.42 * done, ph + 2], [px + pw - 9, ph + 2]], L, 4);
    },
  };

  const tiles = $$('canvas[data-tile]', root).map((canvas, i) => {
    const tile = { kind: canvas.dataset.tile, t: 1.7 + i * 0.9, hv: 0, on: false, s: null };
    const paint = () => {
      const s = tile.s;
      if (!s || !s.w) return;
      s.ctx.clearRect(0, 0, s.w, s.h);
      s.ctx.lineCap = 'round'; s.ctx.lineJoin = 'round';
      draw[tile.kind](s.ctx, s.w, s.h, tile.t, tile.hv);
    };
    tile.paint = paint;
    tile.s = fit(canvas, (s) => { tile.s = s; paint(); });
    paint();
    const link = canvas.closest('a');
    const set = (on) => () => { tile.on = on; };
    link.addEventListener('pointerenter', set(true)); link.addEventListener('pointerleave', set(false));
    link.addEventListener('focus', set(true)); link.addEventListener('blur', set(false));
    link.addEventListener('click', () => bx.sfx('tick'));
    return tile;
  });
  if (env.reducedMotion) return;
  loop($('.pf-tiles', root), (dt) => {
    for (const tile of tiles) {
      tile.hv = damp(tile.hv, tile.on ? 1 : 0, 8, dt);
      tile.t += dt * (1 + tile.hv * 1.8);
      tile.paint();
    }
  });
}
