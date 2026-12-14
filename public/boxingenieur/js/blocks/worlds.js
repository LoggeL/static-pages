/* Block „worlds“: vier Stationen als drehbare 3D-Miniaturwelt. */
import { createRenderer, Scene, Camera, Mesh, Group, Lines, Points, material, texture, textTexture, box, sphere, cylinder, plane, torus, lathe, tube, extrude, merge, transform, raycast, color } from '../lib/gl.js';

const TAU = Math.PI * 2;
const HALF = Math.PI / 2;
const FOV = 30;
const ACCENT = ['#c2f970', '#63e3ff', '#a98bff', '#ffc04d'];
const YAW = [-0.46, 0.14, -0.14, 0.46];          // Blickrichtung je Insel (= Kamerawinkel im Nahflug)
const TOP = [3.0, 2.72, 3.0, 3.75];              // Höhe der Schilder über der Insel
const FLOOR = -1.2;                             // Hallenboden unter den Inseln
const WIDE = [[-5.6, 0, 1.5], [-2.3, 0, -3.1], [2.3, 0, -3.1], [5.6, 0, 1.5]];
const SQUARE = [[-2.9, 0, -3.2], [2.9, 0, -3.2], [2.9, 0, 3.2], [-2.9, 0, 3.2]];
const TALL = [[-1.65, 0, -5.5], [1.65, 0, -2.0], [-1.65, 0, 1.75], [1.65, 0, 5.3]];

export default function (root, bx) {
  const { env, clamp, lerp, damp, rand, ease, $, $$ } = bx;
  const view = $('.b-worlds-view', root), canvas = $('canvas', view);
  const cardBox = $('.b-worlds-cards', root), cards = $$('.b-worlds-card', root);
  const switches = $$('.b-worlds-switch', root), labels = $$('.b-worlds-label', root);
  const homeBtn = $('.b-worlds-home', root);

  let focus = -1;
  let world = null;                               // wird nur mit WebGL gefüllt

  /* ---------- Auswahl (funktioniert auch ohne 3D) ---------- */
  function select(i) {
    if (i === focus) { world?.activate(i); return; }
    focus = i;
    switches.forEach((s, k) => s.setAttribute('aria-pressed', String(k === i)));
    cards.forEach((c, k) => c.classList.toggle('is-active', k === i));
    cardBox.classList.toggle('is-open', i >= 0);
    homeBtn.hidden = i < 0;
    bx.sfx(i < 0 ? 'tick' : 'whoosh', 0.6);
    world?.fly(i);
  }
  switches.forEach((s, i) => s.addEventListener('click', () => select(focus === i ? -1 : i)));
  labels.forEach((l, i) => l.addEventListener('click', () => select(i)));
  homeBtn.addEventListener('click', () => { select(-1); canvas.focus({ preventScroll: true }); });
  $('.b-worlds-close', root).addEventListener('click', () => { const was = focus; select(-1); switches[was]?.focus({ preventScroll: true }); });
  $('.b-worlds-next', root).addEventListener('click', () => select((focus + 1) % 4));
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && focus >= 0) { const was = focus; select(-1); switches[was]?.focus({ preventScroll: true }); }
  });

  const R = createRenderer(canvas, { maxDpr: env.coarse ? 1.75 : 2 });
  if (!R) { root.classList.add('is-nogl'); return; }
  world = build();

  /* =====================================================================
     Die Welt
     ===================================================================== */
  function build() {
    const scene = new Scene({
      sky: '#c4ddd1', ground: '#14231f', sun: { dir: [0.38, 0.82, 0.55], color: '#e4efe8' },
      lights: ACCENT.map((c) => ({ position: [0, 3, 0], color: c, range: 5.4, intensity: 0.75 })),
      fog: { color: '#0a1412', near: 18, far: 44 },
    });
    const cam = new Camera({ fov: FOV, near: 0.6, far: 90 });
    const bills = [];                              // Sprites, die zur Kamera schauen

    /* ---------- Helfer ---------- */
    const rgb = (c, k = 1) => color(c).map((v) => v * k);
    const mix = (a, b, t) => { const A = color(a), B = color(b); return [0, 1, 2].map((i) => A[i] + (B[i] - A[i]) * t); };
    const mat = (c, o = {}) => material({ color: color(c), ...o });
    const glowMat = (c, o = {}) => material({ color: color(c), unlit: true, ...o });
    const add = (parent, geo, m, p, r, s) => {
      const n = new Mesh(geo, m);
      if (p) n.position = [...p];
      if (r) n.rotation = [...r];
      if (s !== undefined) n.scale = Array.isArray(s) ? [...s] : [s, s, s];
      parent.add(n);
      return n;
    };
    const group = (parent, p, r) => {
      const g = new Group();
      if (p) g.position = [...p];
      if (r) g.rotation = [...r];
      parent.add(g);
      return g;
    };
    const at = (geo, position, rotation, scale) => transform(geo, { position, rotation, scale });
    const unitBox = box(1, 1, 1), quad = plane(1, 1);

    const gradient = (stops) => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      stops.forEach(([o, a]) => g.addColorStop(o, `rgba(255,255,255,${a})`));
      x.fillStyle = g;
      x.fillRect(0, 0, 128, 128);
      return texture(c);
    };
    const glowTex = gradient([[0, 1], [0.18, 0.55], [0.5, 0.13], [1, 0]]);
    const softTex = gradient([[0, 0.9], [0.55, 0.45], [1, 0]]);

    const sprite = (parent, c, size, opacity = 1, yaw = 0, p) => {
      const m = add(parent, quad, material({ map: glowTex, color: color(c), unlit: true, additive: true, depthWrite: false, opacity }), p, null, size);
      bills.push({ m, yaw });
      return m;
    };
    const shadow = (parent, x, z, size, opacity = 0.55, y = 0.058) =>
      add(parent, quad, material({ map: softTex, color: [0, 0, 0], unlit: true, depthWrite: false, opacity }), [x, y, z], [-HALF, 0, 0], size);

    /* flacher Ikosaeder mit harten Kanten */
    function ico(r) {
      const f = (1 + Math.sqrt(5)) / 2;
      const v = [[-1, f, 0], [1, f, 0], [-1, -f, 0], [1, -f, 0], [0, -1, f], [0, 1, f], [0, -1, -f], [0, 1, -f], [f, 0, -1], [f, 0, 1], [-f, 0, -1], [-f, 0, 1]]
        .map((p) => { const l = Math.hypot(...p); return p.map((c) => (c / l) * r); });
      const faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
      const positions = [], normals = [], uvs = [], indices = [], edges = [], seen = new Set();
      faces.forEach((face) => {
        const n = [0, 1, 2].map((k) => (v[face[0]][k] + v[face[1]][k] + v[face[2]][k]) / 3), l = Math.hypot(...n);
        face.forEach((i, k) => {
          positions.push(...v[i]);
          normals.push(n[0] / l, n[1] / l, n[2] / l);
          uvs.push(0, 0);
          indices.push(indices.length);
          const j = face[(k + 1) % 3], key = i < j ? `${i}-${j}` : `${j}-${i}`;
          if (!seen.has(key)) { seen.add(key); edges.push(...v[i], ...v[j]); }
        });
      });
      return { geo: { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs), indices: new Uint32Array(indices), version: 0 }, edges, corners: v };
    }

    /* liegende Scheibe aus einer 2D-Kontur */
    const slab = (shape, depth) => transform(extrude(shape, depth), { rotation: [-HALF, 0, 0] });
    const octagon = (r) => Array.from({ length: 8 }, (_, k) => { const a = ((k + 0.5) / 8) * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; });
    const rimPath = (r, y) => {
      const c = octagon(r), out = [];
      c.forEach((a, i) => {
        const b = c[(i + 1) % c.length];
        for (const t of [0.04, 0.5, 0.96]) out.push([lerp(a[0], b[0], t), y, lerp(a[1], b[1], t)]);
      });
      return out;
    };

    /* ---------- Gemeinsame Werkstoffe ---------- */
    const steel = mat('#34464a', { metal: 0.65, shine: 70, spec: 0.8, rim: 0.2, rimColor: '#bfe8d8' });
    const darkSteel = mat('#1c2a2b', { metal: 0.45, shine: 50, spec: 0.5, rim: 0.22, rimColor: '#7fb8a2' });
    const chrome = mat('#c3d3cc', { metal: 0.82, shine: 90, spec: 1, rim: 0.2, rimColor: '#ffffff' });
    const paint = mat('#e6eee8', { shine: 60, spec: 0.45, rim: 0.3, rimColor: '#d5fff0' });
    const black = mat('#0a1110', { shine: 30, spec: 0.2, rim: 0.1 });

    /* =============================== Inseln =============================== */
    const islands = ACCENT.map((accent, i) => {
      const g = group(scene);
      const rimM = glowMat(accent);
      const slabM = mat('#213430', { metal: 0.3, shine: 60, spec: 0.45, rim: 0.35, rimColor: accent });
      add(g, slab(octagon(2.02), 0.24), slabM, [0, -0.12, 0]);
      add(g, slab(octagon(1.86), 0.05), mat('#172722', { spec: 0.12, shine: 20, rim: 0.03 }), [0, 0.022, 0]);
      add(g, slab(octagon(1.72), 0.14), mat('#0e1a17', { spec: 0.2, rim: 0.2, rimColor: accent }), [0, -0.31, 0]);
      add(g, tube(rimPath(2.025, -0.005), 0.024, 6, { closed: true }), rimM);
      // Sockel bis zum Boden
      const plinth = mat('#1a2a26', { metal: 0.2, shine: 30, spec: 0.3, rim: 0.14, rimColor: accent });
      add(g, slab(octagon(1.42), 0.74), plinth, [0, -0.75, 0]);
      add(g, slab(octagon(1.66), 0.1), plinth, [0, FLOOR + 0.05, 0]);
      shadow(g, 0, 0, 5.6, 0.62, FLOOR + 0.006);
      // Raster auf der Deckplatte
      const lp = [];
      for (let v = -1.5; v <= 1.51; v += 0.375) {
        const e = Math.min(1.68, 2.34 - Math.abs(v));
        lp.push(-e, 0.05, v, e, 0.05, v, v, 0.05, -e, v, 0.05, e);
      }
      g.add(new Lines({ positions: lp, color: mix(accent, '#132520', 0.5), opacity: 0.2 }));
      // Statuslämpchen an der Kante
      const lampA = glowMat(accent), lampB = glowMat(accent);
      const lampsA = [], lampsB = [];
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU, r = 2.02 * Math.cos(TAU / 16) + 0.008;
        for (let n = -2; n <= 2; n++) {
          const geo = at(box(0.075, 0.035, 0.02), [Math.sin(a) * r + Math.cos(a) * n * 0.13, -0.13, Math.cos(a) * r - Math.sin(a) * n * 0.13], [0, a, 0]);
          ((k + n + 8) % 2 ? lampsA : lampsB).push(geo);
        }
      }
      add(g, merge(lampsA), lampA);
      add(g, merge(lampsB), lampB);

      const content = group(g, null, [0, YAW[i], 0]);
      content.scale = [1.1, 1.1, 1.1];
      // Bodenbeschriftung
      const t = textTexture(['BUILD', 'UNDERSTAND', 'CONNECT', 'DELIVER'][i], { size: 72, color: accent, pad: 8 });
      const decal = add(content, quad, material({ map: t.tex, unlit: true, depthWrite: false, opacity: 0.82 }), i ? [0, 0.062, 1.54] : [0.66, 0.062, 1.2], [-HALF, 0, 0]);
      const fitDecal = () => { decal.scale = [0.235 * t.aspect, 0.235, 1]; };
      fitDecal();
      document.fonts?.ready.then(() => requestAnimationFrame(fitDecal));

      // Trefferfläche für Antippen
      const proxy = new Mesh(cylinder(2.05, 1.7, 3.3, 10));
      return { g, content, accent, rimM, lampA, lampB, proxy, pulse: 0, hot: 0, sink: 0, time: i * 1.3 };
    });

    const stations = [buildAgent(islands[0]), buildData(islands[1]), buildConnect(islands[2]), buildDeliver(islands[3])];

    /* ============================ 01 · BUILD ============================ */
    function buildAgent(isl) {
      const c = isl.content, acc = isl.accent;
      const armPaint = mat('#e9f2e6', { shine: 70, spec: 0.55, rim: 0.35, rimColor: acc });
      const lime = mat(acc, { shine: 50, spec: 0.4, emissive: rgb(acc, 0.18) });
      const BX = -0.66, BZ = 0.02, SH = 0.56, L1 = 0.95, L2 = 0.86, GR = 0.24;

      // Roboterarm
      shadow(c, BX, BZ, 1.35);
      add(c, lathe([[0, 0], [0.42, 0], [0.42, 0.09], [0.34, 0.17], [0.28, 0.17], [0.28, 0.23], [0, 0.23]], 28), darkSteel, [BX, 0.04, BZ]);
      add(c, torus(0.385, 0.016, 40, 6), glowMat(acc), [BX, 0.15, BZ], [HALF, 0, 0]);
      const turn = group(c, [BX, 0.27, BZ]);
      add(turn, cylinder(0.22, 0.25, 0.17, 24), armPaint, [0, 0.07, 0]);
      add(turn, merge([at(box(0.07, 0.3, 0.24), [-0.14, 0.25, 0]), at(box(0.07, 0.3, 0.24), [0.14, 0.25, 0])]), armPaint);
      const shoulder = group(turn, [0, SH - 0.27, 0]);
      const jointX = (r, w) => at(cylinder(r, r, w, 22), [0, 0, 0], [0, 0, HALF]);
      add(shoulder, jointX(0.14, 0.44), steel);
      add(shoulder, jointX(0.065, 0.48), glowMat(acc));
      add(shoulder, merge([at(box(0.06, L1, 0.17), [-0.085, L1 / 2, 0]), at(box(0.06, L1, 0.17), [0.085, L1 / 2, 0])]), armPaint);
      add(shoulder, box(0.11, L1 * 0.62, 0.08), darkSteel, [0, L1 * 0.5, 0]);
      add(shoulder, box(0.236, 0.34, 0.03), lime, [0, L1 * 0.52, 0.07]);
      const elbow = group(shoulder, [0, L1, 0]);
      add(elbow, jointX(0.115, 0.34), steel);
      add(elbow, jointX(0.05, 0.37), glowMat(acc));
      add(elbow, cylinder(0.055, 0.095, L2, 20), armPaint, [0, L2 / 2, 0]);
      add(elbow, torus(0.085, 0.022, 24, 8), lime, [0, L2 * 0.45, 0], [HALF, 0, 0]);
      const wrist = group(elbow, [0, L2, 0]);
      add(wrist, jointX(0.07, 0.2), steel);
      add(wrist, box(0.26, 0.055, 0.12), darkSteel, [0, 0.09, 0]);
      const fingers = [-1, 1].map((s) => {
        const f = add(wrist, merge([at(box(0.035, 0.17, 0.09), [0, 0.19, 0]), at(box(0.05, 0.035, 0.09), [-s * 0.014, 0.27, 0])]), chrome, [s * 0.1, 0, 0]);
        return f;
      });
      const tipGlow = sprite(c, acc, 0.5, 0.0, YAW[0]);

      // Förderband mit Aufgaben-Würfeln
      const PX = -0.14, PZ = 0.88, STEP = 0.36;
      shadow(c, PX, 1.25, 1.2, 0.4);
      add(c, merge([at(box(0.4, 0.09, 1.04), [PX, 0.13, 1.15]), at(box(0.035, 0.07, 1.08), [PX - 0.215, 0.18, 1.15]), at(box(0.035, 0.07, 1.08), [PX + 0.215, 0.18, 1.15]),
        at(box(0.07, 0.1, 0.07), [PX - 0.14, 0.07, 0.72]), at(box(0.07, 0.1, 0.07), [PX + 0.14, 0.07, 0.72]), at(box(0.07, 0.1, 0.07), [PX - 0.14, 0.07, 1.57]), at(box(0.07, 0.1, 0.07), [PX + 0.14, 0.07, 1.57])]), darkSteel);
      const belt = Array.from({ length: 7 }, () => add(c, box(0.37, 0.012, 0.045), steel, [PX, 0.178, 1]));
      const cubeM = () => mat(acc, { emissive: rgb(acc, 0.32), shine: 60, rim: 0.6, rimColor: '#ffffff' });
      const cubeGeo = box(0.19, 0.19, 0.19);
      const queue = [0, 1, 2].map(() => add(c, cubeGeo, cubeM(), [PX, 0.28, PZ]));
      const carried = add(c, cubeGeo, cubeM(), [PX, 0.28, PZ]);

      // Agentenkern auf Sockel
      const CX = 0.86, CZ = -0.46, CY = 1.86;
      shadow(c, CX, CZ, 1.3);
      add(c, lathe([[0, 0], [0.45, 0], [0.45, 0.08], [0.27, 0.17], [0.19, 0.4], [0.33, 0.48], [0.33, 0.53], [0, 0.53]], 8), darkSteel, [CX, 0.04, CZ]);
      add(c, torus(0.3, 0.018, 32, 6), glowMat(acc), [CX, 0.58, CZ], [HALF, 0, 0]);
      const beam = add(c, cylinder(0.16, 0.26, CY - 0.62, 20, { open: true }), glowMat(acc, { opacity: 0.12, additive: true, depthWrite: false, doubleSide: true }), [CX, (CY + 0.5) / 2, CZ]);
      const core = group(c, [CX, CY, CZ]);
      const solid = ico(0.25), shell = ico(0.4);
      const heart = add(core, solid.geo, mat('#7fc238', { emissive: rgb(acc, 0.32), shine: 40, spec: 0.7, rim: 0.7, rimColor: '#ffffff' }));
      const cage = new Lines({ positions: shell.edges, color: acc, opacity: 0.85, additive: true });
      core.add(cage);
      const nodeM = glowMat(acc);
      add(core, merge(shell.corners.map((p) => at(sphere(0.022, 8, 6), p))), nodeM);
      const ringA = add(core, torus(0.6, 0.011, 64, 6), glowMat(acc));
      const ringB = add(core, torus(0.72, 0.007, 64, 6), glowMat(mix(acc, '#ffffff', 0.4)));
      const coreGlow = sprite(c, acc, 1.9, 0.5, YAW[0], [CX, CY, CZ]);
      const sats = [0, 1, 2].map((k) => {
        const m = add(c, ico(0.085).geo, mat('#e6f7d4', { emissive: rgb(acc, 0.35), shine: 60 }));
        const link = add(c, cylinder(0.008, 0.008, 1, 6, { open: true }), glowMat(mix(acc, '#173024', 0.35)));
        const halo = sprite(c, acc, 0.42, 0.7, YAW[0]);
        return { m, link, halo, a: (k / 3) * TAU, tilt: -0.34 + k * 0.34 };
      });

      // Ablauf des Arms: [Zeit, x, y, z (Greiferspitze), offen]
      const DROP = [CX, 0.69, CZ], OVER = [CX - 0.04, 1.02, CZ + 0.02], PICK = [PX, 0.3, PZ], HOVER = [PX, 0.86, PZ];
      const KEYS = [[0, OVER, 1], [0.95, HOVER, 1], [1.35, PICK, 1], [1.62, PICK, 0], [2.05, HOVER, 0], [3.05, OVER, 0], [3.45, DROP, 0], [3.66, DROP, 1], [4.4, OVER, 1]];
      const cyl = (p) => [Math.atan2(p[0] - BX, p[2] - BZ), Math.hypot(p[0] - BX, p[2] - BZ), p[1]];

      return (t) => {
        const cycle = t % 4.4;
        let k = 0;
        while (k < KEYS.length - 2 && cycle > KEYS[k + 1][0]) k++;
        const [t0, a, o0] = KEYS[k], [t1, b, o1] = KEYS[k + 1];
        const f = ease.inOut(clamp((cycle - t0) / (t1 - t0)));
        const A = cyl(a), B = cyl(b);
        const yaw = lerp(A[0], B[0], f), r = lerp(A[1], B[1], f), y = lerp(A[2], B[2], f), open = lerp(o0, o1, f);

        // inverse Kinematik (Ellbogen oben), Greifer zeigt nach unten
        const h = y + GR - SH, d = clamp(Math.hypot(r, h), 0.2, L1 + L2 - 0.002);
        const beta = Math.acos(clamp((d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1));
        const e1 = Math.atan2(h, r) + Math.atan2(L2 * Math.sin(beta), L1 + L2 * Math.cos(beta));
        turn.rotation[1] = yaw;
        shoulder.rotation[0] = HALF - e1;
        elbow.rotation[0] = beta;
        wrist.rotation[0] = Math.PI - (HALF - e1) - beta;
        fingers.forEach((fg, n) => { fg.position[0] = (n ? 1 : -1) * (0.092 + open * 0.05); });
        const tip = [BX + Math.sin(yaw) * r, y, BZ + Math.cos(yaw) * r];
        tipGlow.position = tip;

        // Würfel: greifen, tragen, in den Kern geben
        const holding = cycle >= 1.5 && cycle < 3.56;
        tipGlow.material.opacity = holding ? 0.55 : 0;
        if (holding) {
          carried.position = [tip[0], tip[1] - 0.01, tip[2]];
          carried.rotation = [0, yaw, 0];
          carried.scale = [1, 1, 1];
          carried.visible = true;
        } else if (cycle >= 3.56) {
          const u = clamp((cycle - 3.56) / 0.62);
          const e = ease.inOut(u);
          carried.position = [lerp(DROP[0], CX, e), lerp(DROP[1], CY, e), lerp(DROP[2], CZ, e)];
          carried.rotation = [u * 3, u * 5, 0];
          const s = 1 - u * u;
          carried.scale = [s, s, s];
          carried.visible = u < 1;
          if (u > 0.82 && !carried.fed) { carried.fed = true; isl.pulse = 1; }
        } else carried.visible = false;
        if (cycle < 3) carried.fed = false;

        // Förderband rückt nach
        const slide = ease.inOut(clamp((cycle - 1.95) / 1.0));
        queue.forEach((q, n) => {
          const taken = cycle >= 1.5;
          const slot = taken ? n + 1 - slide : n;
          q.position = [PX, 0.28, PZ + slot * STEP];
          q.visible = slot < 2.6;
          const grow = n === 2 && taken ? clamp(slide * 1.4) : 1;
          q.scale = [grow, grow, grow];
          q.material.emissive = rgb(acc, n === 0 && !taken ? 0.34 : 0.1);
        });
        belt.forEach((s, n) => { s.position[2] = 0.68 + ((n * 0.15 - (slide + Math.floor(t / 4.4)) * STEP) % 1.02 + 1.02) % 1.02; });

        // Kern
        const p = isl.pulse;
        const float = Math.sin(t * 1.5) * 0.045;
        core.position[1] = CY + float;
        core.rotation = [t * 0.23, t * 0.42, 0];
        heart.rotation = [-t * 0.7, -t * 0.9, 0];
        const s = 1 + p * 0.28 + Math.sin(t * 3) * 0.025;
        core.scale = [s, s, s];
        heart.material.emissive = rgb(acc, 0.3 + p * 0.55);
        ringA.rotation = [HALF + Math.sin(t * 0.6) * 0.45, t * 0.8, 0];
        ringB.rotation = [0.6, -t * 0.55, t * 0.4];
        coreGlow.position[1] = CY + float;
        coreGlow.material.opacity = 0.34 + p * 0.45;
        beam.material.opacity = 0.09 + p * 0.22 + Math.sin(t * 5) * 0.015;
        sats.forEach((sat, n) => {
          const ang = sat.a + t * (0.75 + p * 0.9);
          const q = [CX + Math.cos(ang) * 0.95, CY + float + Math.sin(ang) * sat.tilt * 0.95, CZ + Math.sin(ang) * 0.62];
          sat.m.position = q;
          sat.m.rotation = [t * 2 + n, t * 1.3, 0];
          sat.halo.position = q;
          const dx = q[0] - CX, dy = q[1] - (CY + float), dz = q[2] - CZ, len = Math.hypot(dx, dy, dz);
          sat.link.position = [CX + dx / 2, CY + float + dy / 2, CZ + dz / 2];
          sat.link.rotation = [Math.acos(dy / len), Math.atan2(dx, dz), 0];
          sat.link.scale = [1, len, 1];
          sat.halo.material.opacity = 0.45 + 0.4 * Math.max(0, Math.sin(t * 4 - n * 2));
        });
      };
    }

    /* ========================== 02 · UNDERSTAND ========================== */
    function buildData(isl) {
      const c = isl.content, acc = isl.accent;
      const NX = 6, NZ = 4, SP = 0.36, OX = 0.02, OZ = 0.28;
      shadow(c, OX, OZ, 3.0, 0.4);
      add(c, box(NX * SP + 0.2, 0.06, NZ * SP + 0.2), darkSteel, [OX, 0.075, OZ]);
      const bars = [];
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
        const x = OX + (i - (NX - 1) / 2) * SP, z = OZ + (j - (NZ - 1) / 2) * SP;
        const m = mat(acc, { shine: 70, spec: 0.5, rim: 0.35, rimColor: '#ffffff' });
        const bar = add(c, unitBox, m, [x, 0.3, z]);
        const cap = add(c, unitBox, glowMat(mix(acc, '#ffffff', 0.3)), [x, 0.5, z], null, [0.25, 0.016, 0.25]);
        bars.push({ bar, cap, m, i, j });
      }
      // Achsen
      const AX = OX - (NX * SP) / 2 - 0.2, AZ = OZ - (NZ * SP) / 2 - 0.22;
      const ticks = [at(box(0.035, 2.0, 0.035), [AX, 1.06, AZ]), at(box(NX * SP + 0.4, 0.035, 0.035), [OX + 0.02, 0.09, AZ]), at(box(0.035, 0.035, NZ * SP + 0.35), [AX, 0.09, OZ - 0.04])];
      for (let k = 1; k <= 5; k++) ticks.push(at(box(0.11, 0.018, 0.018), [AX + 0.04, 0.09 + k * 0.37, AZ]));
      add(c, merge(ticks), chrome);
      const gridL = [];
      for (let k = 1; k <= 5; k++) gridL.push(AX, 0.09 + k * 0.37, AZ, OX + (NX * SP) / 2 + 0.2, 0.09 + k * 0.37, AZ);
      c.add(new Lines({ positions: gridL, color: acc, opacity: 0.16, additive: true }));

      // Prognosekurve hinter den Balken
      const X0 = AX + 0.12, X1 = OX + (NX * SP) / 2 + 0.16, CZ = AZ + 0.05;
      const fy = (u) => 0.62 + 1.12 * (u * u * (3 - 2 * u)) + 0.1 * Math.sin(u * 9.5) * (1 - u * 0.5);
      const pt = (u) => [lerp(X0, X1, u), fy(u), CZ];
      const SEG = 30, curveM = glowMat('#dffaff');
      const segs = Array.from({ length: SEG }, (_, k) => add(c, tube([pt(k / SEG), pt((k + 0.5) / SEG), pt((k + 1) / SEG)], 0.028, 7), curveM));
      const band = [];
      for (let k = 0; k < 40; k++) {
        const a = k / 40, b = (k + 1) / 40, wa = 0.09 + a * 0.12, wb = 0.09 + b * 0.12;
        const A = pt(a), B = pt(b);
        band.push(A[0], A[1] + wa, CZ, B[0], B[1] + wb, CZ, A[0], A[1] - wa, CZ, B[0], B[1] - wb, CZ);
        if (k % 2 === 0) band.push(A[0], A[1] + wa, CZ, A[0], A[1] - wa, CZ);
      }
      c.add(new Lines({ positions: band, color: acc, opacity: 0.32, additive: true }));
      const dot = add(c, sphere(0.075, 16, 10), glowMat('#ffffff'));
      const dotGlow = sprite(c, acc, 0.75, 0.9, YAW[1]);

      // Datenpunkte: Wolke wird zu Struktur
      const N = env.coarse ? 260 : 520;
      const chaos = new Float32Array(N * 3), shaped = new Float32Array(N * 3), cols = new Float32Array(N * 3);
      const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
      for (let k = 0; k < N; k++) {
        chaos.set([rand(X0, X1), rand(0.45, 2.25), rand(AZ, OZ + 0.7)], k * 3);
        const u = Math.random(), p = pt(u), w = 0.07 + u * 0.09;
        shaped.set([p[0] + gauss() * 0.04, p[1] + gauss() * w * 1.5, CZ + gauss() * 0.12], k * 3);
        cols.set(mix(acc, '#ffffff', Math.random() * 0.55), k * 3);
      }
      const cloud = new Points({ positions: chaos, colors: cols, size: 0.045, opacity: 0.95 });
      cloud.burst = 0.18;
      cloud.jitter = 0.022;
      c.add(cloud);

      // Lupe
      const lens = group(c);
      add(lens, torus(0.31, 0.042, 48, 10), chrome);
      add(lens, cylinder(0.3, 0.3, 0.008, 36), glowMat(acc, { opacity: 0.13, additive: true, depthWrite: false }), null, [HALF, 0, 0]);
      add(lens, torus(0.22, 0.008, 24, 4, 1.1), glowMat('#ffffff'), [0, 0, 0.02], [0, 0, 1.75]);
      add(lens, cylinder(0.045, 0.055, 0.42, 14), darkSteel, [0.35, -0.35, 0], [0, 0, HALF / 2]);
      add(lens, cylinder(0.062, 0.062, 0.07, 14), glowMat(acc), [0.24, -0.24, 0], [0, 0, HALF / 2]);

      let structured = false, morphT = 0;
      const setShape = (v) => { if (structured === v) return; structured = v; cloud.morphTo(v ? shaped : chaos); morphT = 0; };
      let forceUntil = -1;
      const update = (t, dt) => {
        const phase = t % 8;
        setShape(t < forceUntil ? true : phase > 2.6 && phase < 6.8);
        morphT += dt;
        cloud.mix = dt ? clamp(morphT / 1.5) : 1;
        cloud.time = t;

        bars.forEach(({ bar, cap, m, i, j }) => {
          const grow = (i + 0.6) / NX;
          const h = clamp(0.1 + grow * 0.82 * (0.82 + 0.18 * Math.sin(t * 0.9 + j * 1.1)) + 0.09 * Math.sin(t * 1.9 + i * 1.7 + j * 2.3) - j * 0.035 + (j === NZ - 1 ? -0.02 : 0), 0.08, 1.15) * (1 - (j === NZ - 1 ? 0.3 : 0) * (1 - grow)) * (1 + isl.pulse * 0.12);
          bar.scale = [0.25, h, 0.25];
          bar.position[1] = 0.1 + h / 2;
          cap.position[1] = 0.11 + h;
          const k = clamp(h / 1.05);
          m.color = mix('#14557a', acc, k);
          m.emissive = rgb(acc, k * k * 0.14);
        });

        const draw = (t % 8) / 2.4;
        segs.forEach((s, k) => { s.visible = t < 0.01 || k / SEG < draw || t % 8 > 2.4; });
        const u = (t * 0.17) % 1;
        const p = pt(u);
        dot.position = p;
        dotGlow.position = p;
        dot.visible = dotGlow.visible = segs[Math.min(SEG - 1, Math.floor(u * SEG))].visible;
        lens.position = [0.42 + Math.sin(t * 0.55) * 0.62, 1.12 + Math.sin(t * 0.9) * 0.13, 0.78 + Math.cos(t * 0.55) * 0.12];
        lens.rotation = [-0.15, Math.sin(t * 0.55) * 0.28, 0];
      };
      update.activate = (t) => { forceUntil = t + 4; };
      return update;
    }

    /* ============================ 03 · CONNECT ============================ */
    function buildConnect(isl) {
      const c = isl.content, acc = isl.accent;

      // Zahnradgetriebe
      const M_ = 0.098;
      const gearShape = (n) => {
        const rp = (M_ * n) / 2, ro = rp + M_ * 0.86, rr = rp - M_ * 1.02, step = TAU / n, out = [];
        for (let k = 0; k < n; k++) for (const [da, r] of [[-0.34, rr], [-0.17, ro], [0.17, ro], [0.34, rr]]) out.push([Math.cos((k + da) * step) * r, Math.sin((k + da) * step) * r]);
        return out;
      };
      const makeGear = (n, pos, col) => {
        const g = group(c, pos), rp = (M_ * n) / 2;
        add(g, extrude(gearShape(n), 0.2), mat(col, { metal: 0.45, shine: 70, spec: 0.8, rim: 0.4, rimColor: '#ffffff', emissive: rgb(col, 0.07) }));
        add(g, torus(rp * 0.68, 0.02, 48, 8), darkSteel, [0, 0, 0.105]);
        add(g, merge(Array.from({ length: 5 }, (_, k) => at(cylinder(rp * 0.15, rp * 0.15, 0.012, 14), [Math.cos((k / 5) * TAU) * rp * 0.44, Math.sin((k / 5) * TAU) * rp * 0.44, 0.102], [HALF, 0, 0]))), black);
        add(g, cylinder(rp * 0.21, rp * 0.21, 0.3, 20), chrome, null, [HALF, 0, 0]);
        add(g, cylinder(rp * 0.085, rp * 0.085, 0.33, 14), glowMat(acc), null, [HALF, 0, 0]);
        return g;
      };
      const NA = 15, NB = 10, NC = 8, GZ = -0.55;
      const pa = [-0.5, 1.06, GZ];
      const thAB = 0.4, dAB = (M_ * (NA + NB)) / 2;
      const pb = [pa[0] + Math.cos(thAB) * dAB, pa[1] + Math.sin(thAB) * dAB, GZ];
      const thBC = -0.95, dBC = (M_ * (NB + NC)) / 2;
      const pc = [pb[0] + Math.cos(thBC) * dBC, pb[1] + Math.sin(thBC) * dBC, GZ];
      const gears = [makeGear(NA, pa, '#7a57e8'), makeGear(NB, pb, '#d6ccfb'), makeGear(NC, pc, acc)];
      const frac = (v) => v - Math.floor(v);
      const B0 = thAB + Math.PI - ((0.5 - frac((thAB * NA) / TAU)) * TAU) / NB;
      const C0 = thBC + Math.PI - ((0.5 - frac(((thBC - B0) * NB) / TAU)) * TAU) / NC;
      add(c, merge([pa, pb, pc].flatMap((p) => [at(box(0.13, p[1], 0.09), [p[0], p[1] / 2 + 0.03, GZ - 0.22]), at(cylinder(0.07, 0.07, 0.22, 12), [p[0], p[1], GZ - 0.16], [HALF, 0, 0]), at(box(0.34, 0.07, 0.24), [p[0], 0.075, GZ - 0.22])])), darkSteel);
      shadow(c, 0, GZ, 2.6, 0.45);
      sprite(c, acc, 2.6, 0.13, YAW[2], [0, 1.15, GZ - 0.35]);

      // Brücke zwischen Anlage und Anwendung
      const BZ = 0.82, arc = (u) => [lerp(-0.7, 0.7, u), 0.22 + 0.27 * Math.sin(Math.PI * u), BZ];
      const deck = [[-0.74, 0.05], [-0.56, 0.05]];
      for (let k = 1; k < 12; k++) deck.push([-0.56 + (1.12 * k) / 12, 0.05 + 0.33 * Math.sin((Math.PI * k) / 12)]);
      deck.push([0.56, 0.05], [0.74, 0.05]);
      for (let k = 12; k >= 0; k--) { const p = arc(k / 12); deck.push([p[0] * 1.057, p[1]]); }
      add(c, extrude(deck, 0.34), mat('#6d5fb0', { metal: 0.25, shine: 50, spec: 0.5, rim: 0.45, rimColor: '#e4dcff' }), [0, 0, BZ]);
      const railPts = (dz, dy) => Array.from({ length: 17 }, (_, k) => { const p = arc(k / 16); return [p[0], p[1] + dy, p[2] + dz]; });
      add(c, merge([tube(railPts(-0.16, 0.19), 0.015, 6), tube(railPts(0.16, 0.19), 0.015, 6)]), glowMat('#d9ceff'));
      add(c, merge([tube(railPts(-0.17, 0.005), 0.022, 6), tube(railPts(0.17, 0.005), 0.022, 6)]), glowMat(acc));
      const posts = [];
      for (let k = 0; k <= 6; k++) for (const dz of [-0.16, 0.16]) { const p = arc(k / 6); posts.push(at(box(0.022, 0.19, 0.022), [p[0], p[1] + 0.095, p[2] + dz])); }
      add(c, merge(posts), chrome);

      // linkes Ufer: die Anlage (Fachbereich)
      const fx = -1.12;
      shadow(c, fx, BZ, 1.15);
      add(c, box(0.58, 0.36, 0.52), paint, [fx, 0.23, BZ]);
      add(c, merge([0, 1].map((k) => at(extrude([[0, 0], [0.29, 0], [0.29, 0.19], [0, 0.015]], 0.52), [fx - 0.29 + k * 0.29, 0.41, BZ]))), mat('#8567dc', { shine: 40, rim: 0.4, rimColor: acc }));
      add(c, merge([-0.17, 0, 0.17].map((dx) => at(box(0.1, 0.11, 0.012), [fx + dx, 0.24, BZ + 0.265]))), glowMat('#ffe7a8'));
      add(c, cylinder(0.055, 0.075, 0.62, 16), steel, [fx - 0.17, 0.72, BZ - 0.12]);
      add(c, cylinder(0.064, 0.064, 0.06, 16), glowMat(acc), [fx - 0.17, 0.98, BZ - 0.12]);
      const smoke = Array.from({ length: 5 }, () => {
        const m = add(c, quad, material({ map: softTex, color: color('#c9d6d0'), unlit: true, depthWrite: false, opacity: 0.2 }), null, null, 0.2);
        bills.push({ m, yaw: YAW[2] });
        return m;
      });

      // rechtes Ufer: die Anwendung (Bildschirm)
      const sx = 1.14;
      shadow(c, sx, BZ, 1.0);
      add(c, merge([at(cylinder(0.2, 0.24, 0.05, 24), [sx, 0.08, BZ]), at(box(0.08, 0.34, 0.05), [sx, 0.26, BZ - 0.05])]), steel);
      add(c, box(0.72, 0.48, 0.07), darkSteel, [sx, 0.64, BZ - 0.02], [0, -0.16, 0]);
      const screen = makeScreen('#a98bff', 'chart');
      const scr = group(c, [sx, 0.64, BZ - 0.02], [0, -0.16, 0]);
      add(scr, quad, material({ map: screen.tex, unlit: true }), [0, 0, 0.042], null, [0.65, 0.41, 1]);
      const appGlow = sprite(c, acc, 1.0, 0.2, YAW[2], [sx, 0.66, BZ + 0.02]);

      const walkers = Array.from({ length: 4 }, (_, k) => ({
        m: add(c, sphere(0.058, 12, 8), glowMat(k % 2 ? '#ffffff' : acc)),
        halo: sprite(c, acc, 0.42, 0.85, YAW[2]),
        dir: k % 2 ? -1 : 1, off: k / 4,
      }));

      let spin = 0;
      return (t, dt) => {
        spin += dt * (0.55 + isl.pulse * 2.6 + isl.hot * 0.35);
        const aA = spin, aB = B0 - (aA * NA) / NB, aC = C0 - ((aB - B0) * NB) / NC;
        gears[0].rotation[2] = aA; gears[1].rotation[2] = aB; gears[2].rotation[2] = aC;
        walkers.forEach((w) => {
          const u0 = (t * 0.24 + w.off) % 1, u = w.dir > 0 ? u0 : 1 - u0;
          const p = arc(u);
          p[1] += 0.08; p[2] += w.dir * 0.07;
          w.m.position = p; w.halo.position = p;
          const fade = clamp(Math.sin(Math.PI * u0) * 3);
          w.m.scale = [fade, fade, fade];
          w.halo.material.opacity = 0.85 * fade;
        });
        smoke.forEach((s, k) => {
          const u = (t * 0.28 + k / 5) % 1;
          s.position = [fx - 0.17 + Math.sin(u * 4 + k) * 0.06 + u * 0.14, 1.06 + u * 0.7, BZ - 0.12];
          const sc = 0.12 + u * 0.32;
          s.scale = [sc, sc, sc];
          s.material.opacity = 0.34 * (1 - u) * clamp(u * 5);
        });
        screen.draw(t);
        appGlow.material.opacity = 0.16 + 0.08 * Math.sin(t * 2.4) + isl.pulse * 0.3;
      };
    }

    /* kleiner Bildschirminhalt (schematisch, ohne echte Daten) */
    function makeScreen(accent, kind) {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 160;
      const x = cv.getContext('2d'), tex = texture(cv);
      let last = -9;
      const draw = (t) => {
        if (Math.abs(t - last) < 0.14) return;
        last = t;
        x.fillStyle = '#0d1b18'; x.fillRect(0, 0, 256, 160);
        x.fillStyle = '#1d322c'; x.fillRect(0, 0, 256, 26);
        x.fillStyle = accent; x.fillRect(10, 9, 56, 8);
        x.fillStyle = '#56706a'; for (let k = 0; k < 3; k++) x.fillRect(206 + k * 14, 10, 8, 6);
        if (kind === 'chart') {
          x.strokeStyle = 'rgba(220,240,225,.12)'; x.lineWidth = 1;
          for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(14, 46 + k * 28); x.lineTo(242, 46 + k * 28); x.stroke(); }
          x.strokeStyle = accent; x.lineWidth = 6; x.lineJoin = 'round'; x.beginPath();
          for (let k = 0; k <= 12; k++) {
            const y = 118 - k * 4.6 - Math.sin(k * 0.9 + t * 2) * 13;
            if (k) x.lineTo(14 + k * 19, y); else x.moveTo(14, y);
          }
          x.stroke();
          x.fillStyle = '#c2f970'; x.fillRect(14, 140, 60 + ((t * 30) % 90), 8);
        } else {
          const step = Math.floor(t * 1.6) % 5;
          for (let k = 0; k < 4; k++) {
            const y = 40 + k * 29;
            x.fillStyle = k < step ? accent : '#29443c'; x.fillRect(14, y, 18, 18);
            if (k < step) { x.strokeStyle = '#1a1200'; x.lineWidth = 4; x.beginPath(); x.moveTo(17, y + 9); x.lineTo(22, y + 14); x.lineTo(29, y + 5); x.stroke(); }
            x.fillStyle = k < step ? '#dcebe3' : '#5b766d'; x.fillRect(42, y + 5, [150, 118, 176, 96][k], 8);
          }
        }
        tex.update();
      };
      draw(0);
      return { tex, draw };
    }

    /* ============================ 04 · DELIVER ============================ */
    function buildDeliver(isl) {
      const c = isl.content, acc = isl.accent;
      const PX = 0.42, PZ = -0.18, BASE = 0.34;
      const amber = mat(acc, { shine: 60, spec: 0.5, rim: 0.4, rimColor: '#fff2d0', emissive: rgb(acc, 0.14) });

      // Startplattform
      shadow(c, PX, PZ, 2.0, 0.5);
      add(c, lathe([[0, 0], [0.68, 0], [0.68, 0.07], [0.56, 0.15], [0, 0.15]], 36), darkSteel, [PX, 0.04, PZ]);
      add(c, torus(0.44, 0.02, 48, 6), glowMat(acc), [PX, 0.195, PZ], [HALF, 0, 0]);
      const hazA = [], hazB = [];
      for (let k = 0; k < 20; k++) {
        const a = (k / 20) * TAU;
        (k % 2 ? hazA : hazB).push(at(box(0.2, 0.014, 0.1), [PX + Math.sin(a) * 0.78, 0.058, PZ + Math.cos(a) * 0.78], [0, a, 0]));
      }
      add(c, merge(hazA), amber);
      add(c, merge(hazB), black);
      const lamps = [-0.2, 0, 0.2].map((dx) => ({
        m: add(c, sphere(0.042, 10, 8), glowMat('#3a3120'), [PX + dx, 0.14, PZ + 0.66]),
        halo: sprite(c, acc, 0.3, 0, YAW[3], [PX + dx, 0.14, PZ + 0.69]),
      }));

      // Startturm
      const TX = PX - 0.62, TZ = PZ - 0.38;
      const tower = [];
      for (const dx of [-0.11, 0.11]) for (const dz of [-0.1, 0.1]) tower.push(at(box(0.035, 1.75, 0.035), [TX + dx, 0.9, TZ + dz]));
      for (let k = 0; k < 6; k++) {
        const y = 0.2 + k * 0.29;
        tower.push(at(box(0.255, 0.025, 0.025), [TX, y, TZ + 0.1]), at(box(0.025, 0.025, 0.23), [TX + 0.11, y, TZ]),
          at(box(0.34, 0.018, 0.018), [TX, y + 0.145, TZ + 0.1], [0, 0, k % 2 ? 0.92 : -0.92]));
      }
      tower.push(at(box(0.32, 0.05, 0.3), [TX, 1.79, TZ]));
      add(c, merge(tower), steel);
      const beacon = sprite(c, '#ff5141', 0.4, 1, YAW[3], [TX, 1.89, TZ]);
      add(c, sphere(0.045, 10, 8), glowMat('#ff5141'), [TX, 1.86, TZ]);
      const armG = group(c, [TX, 1.22, TZ]);
      add(armG, box(0.5, 0.05, 0.07), amber, [0.25, 0, 0]);
      add(armG, box(0.05, 0.11, 0.15), darkSteel, [0.51, 0, 0]);
      const armBase = Math.atan2(-(PZ - TZ), PX - TX);

      // Rakete
      const rocket = group(c, [PX, BASE, PZ]);
      add(rocket, lathe([[0, 0], [0.19, 0], [0.27, 0.11], [0.305, 0.42], [0.295, 0.78], [0.23, 1.1]], 32), paint);
      add(rocket, lathe([[0.23, 1.1], [0.17, 1.27], [0.085, 1.42], [0.03, 1.49], [0, 1.5]], 32), amber);
      add(rocket, torus(0.3, 0.022, 36, 8), amber, [0, 0.3, 0], [HALF, 0, 0]);
      add(rocket, torus(0.232, 0.014, 36, 6), darkSteel, [0, 1.1, 0], [HALF, 0, 0]);
      add(rocket, lathe([[0.17, -0.13], [0.12, 0.0], [0.19, 0.02]], 24), mat('#55666a', { metal: 0.8, shine: 80, spec: 1, doubleSide: true }));
      const fin = extrude([[0, -0.02], [0.24, -0.2], [0.25, 0.08], [0, 0.46]], 0.045);
      add(rocket, merge([0.52, 0.52 + TAU / 3, 0.52 + (2 * TAU) / 3].map((a) => at(at(fin, [0.25, 0.04, 0]), [0, 0, 0], [0, a, 0]))), amber);
      add(rocket, torus(0.105, 0.03, 32, 10), chrome, [0, 0.76, 0.292]);
      add(rocket, sphere(0.098, 20, 14), mat('#1b5f78', { emissive: '#0e3a4a', shine: 120, spec: 1.2, rim: 0.7, rimColor: '#ffffff' }), [0, 0.76, 0.248]);
      add(rocket, merge([-1, 1].map((s) => at(sphere(0.016, 8, 6), [s * 0.11, 0.57, 0.285]))), darkSteel);
      const flameGeo = lathe([[0, -1], [0.045, -0.8], [0.13, -0.3], [0.115, -0.04], [0, 0]], 20);
      const flameOut = add(rocket, flameGeo, glowMat('#ff7a2a', { additive: true, opacity: 0.75, depthWrite: false }), [0, -0.11, 0]);
      const flameIn = add(rocket, flameGeo, glowMat('#fff1b8', { additive: true, opacity: 0.95, depthWrite: false }), [0, -0.11, 0]);
      const flameGlow = sprite(c, acc, 1.2, 0.6, YAW[3]);
      const puffs = Array.from({ length: env.coarse ? 12 : 20 }, () => {
        const m = add(c, quad, material({ map: softTex, color: color('#e6d9c4'), unlit: true, depthWrite: false, opacity: 0 }), null, null, 0.2);
        bills.push({ m, yaw: YAW[3] });
        return { m, life: 1, v: [0, 0, 0], max: 1 };
      });

      // Werkbank mit Laptop: hier entsteht die Software
      const bench = group(c, [-0.93, 0.04, 0.8], [0, 0.42, 0]);
      shadow(bench, 0, 0, 1.3, 0.5, 0.018);
      add(bench, box(0.86, 0.055, 0.52), mat('#c99c5c', { shine: 20, spec: 0.2, rim: 0.25, rimColor: acc }), [0, 0.42, 0]);
      add(bench, merge([[-0.38, -0.21], [0.38, -0.21], [-0.38, 0.21], [0.38, 0.21]].map(([x, z]) => at(box(0.045, 0.4, 0.045), [x, 0.2, z]))), steel);
      add(bench, box(0.46, 0.028, 0.3), chrome, [-0.07, 0.463, 0.05]);
      add(bench, box(0.38, 0.006, 0.16), darkSteel, [-0.07, 0.48, 0.03]);
      const lid = group(bench, [-0.07, 0.47, -0.1], [-0.2, 0, 0]);
      add(lid, box(0.46, 0.31, 0.022), steel, [0, 0.155, 0]);
      const laptop = makeScreen('#ffc04d', 'list');
      add(lid, quad, material({ map: laptop.tex, unlit: true }), [0, 0.157, 0.014], null, [0.42, 0.265, 1]);
      add(bench, cylinder(0.045, 0.04, 0.1, 16), amber, [0.3, 0.5, 0.08]);
      add(bench, torus(0.032, 0.009, 16, 6), amber, [0.35, 0.5, 0.08]);
      sprite(c, acc, 0.9, 0.16, YAW[3], [-0.95, 0.72, 0.86]);

      // die Box: fertig zum Ausliefern
      const parcel = group(c, [1.32, 0.05, 0.78], [0, -0.45, 0]);
      shadow(parcel, 0, 0, 0.8, 0.5, 0.012);
      add(parcel, box(0.42, 0.32, 0.38), mat('#b98a4e', { shine: 15, spec: 0.15, rim: 0.2, rimColor: acc }), [0, 0.17, 0]);
      add(parcel, merge([at(box(0.09, 0.006, 0.386), [0, 0.333, 0]), at(box(0.09, 0.32, 0.006), [0, 0.17, 0.193])]), amber);

      let clock = 1.2, spawn = 0;
      const update = (t, dt) => {
        clock = (clock + dt) % 7.4;
        const k = clock;
        const up = ease.inOut(clamp((k - 2.45) / 1.75)), down = ease.inOut(clamp((k - 4.9) / 1.7));
        const lift = (up - down) * 1.28;
        const thrust = clamp((k - 2.0) / 0.45) * (1 - clamp((k - 6.55) / 0.3));
        const shakeX = thrust && k < 2.9 ? Math.sin(t * 70) * 0.012 : 0;
        const hover = lift > 0.8 ? Math.sin(t * 4) * 0.025 : 0;
        rocket.position = [PX + shakeX, BASE + lift + hover, PZ];
        rocket.rotation = [0, Math.sin(k * 0.9) * 0.12 * (lift > 0.1 ? 1 : 0), Math.sin(t * 3.1) * 0.014 * lift];
        const flick = 0.86 + Math.sin(t * 41) * 0.09 + Math.sin(t * 67) * 0.06;
        const power = 0.07 + thrust * (k > 4.9 ? 0.72 : 1);
        const len = Math.min(0.62 * power * flick, BASE + lift - 0.13);
        flameOut.scale = [0.75 + thrust * 0.45, len, 0.75 + thrust * 0.45];
        flameIn.scale = [0.4 + thrust * 0.3, len * 0.62, 0.4 + thrust * 0.3];
        flameGlow.position = [PX, BASE + lift - 0.2, PZ + 0.04];
        flameGlow.material.opacity = 0.12 + thrust * 0.68 * flick;
        const gs = 0.55 + thrust * 1.15;
        flameGlow.scale = [gs, gs, gs];
        armG.rotation[1] = armBase - clamp((k - 1.7) / 0.5) * (1 - clamp((k - 6.7) / 0.5)) * 1.5;
        lamps.forEach((l, n) => {
          const on = k > 0.45 + n * 0.45 && k < 2.6;
          const col = on ? '#ffe39a' : k >= 2.6 && k < 6.6 ? '#c2f970' : '#3a3120';
          l.m.material.color = color(col);
          l.halo.material.color = color(col);
          l.halo.material.opacity = col === '#3a3120' ? 0 : 0.7;
        });
        beacon.material.opacity = Math.sin(t * 5) > 0 ? 0.95 : 0.15;

        spawn -= dt;
        const smoky = thrust > 0.4 && lift < 0.85;
        puffs.forEach((p) => {
          if (p.life >= p.max) {
            if (smoky && spawn <= 0) {
              spawn = 0.045;
              const a = rand(0, TAU), s = rand(0.5, 1.1);
              p.life = 0; p.max = rand(0.6, 1.15);
              p.v = [Math.sin(a) * s, rand(0.04, 0.3), Math.cos(a) * s];
              p.m.position = [PX + Math.sin(a) * 0.12, 0.26, PZ + Math.cos(a) * 0.12];
            } else { p.m.visible = false; return; }
          }
          p.life += dt;
          const u = clamp(p.life / p.max);
          p.m.visible = true;
          for (let n = 0; n < 3; n++) p.m.position[n] += p.v[n] * dt * (1 - u * 0.7);
          const sc = 0.16 + u * 0.6;
          p.m.scale = [sc, sc, sc];
          p.m.material.opacity = 0.34 * (1 - u) * clamp(u * 6);
        });
        parcel.position[1] = 0.05 + Math.max(0, Math.sin(t * 2.2)) * 0.02 + isl.pulse * 0.22;
        laptop.draw(t);
      };
      update.activate = () => { if (clock < 1.7 || clock > 6.9) clock = 1.75; };
      update.pose = () => { clock = 1.2; };
      return update;
    }

    /* =============================== Rohre =============================== */
    const PIPE_N = env.coarse ? 3 : 5;
    const bez = (P, t) => {
      const u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
      return [0, 1, 2].map((k) => a * P[0][k] + b * P[1][k] + d * P[2][k] + e * P[3][k]);
    };
    const wheels = [];
    function makePipes(layout, links) {
      const root3 = group(scene);
      const pipes = links.map(([from, to, sag, bow]) => {
        const g3 = group(root3);
        const A = layout[from], B = layout[to];
        const dx = B[0] - A[0], dz = B[2] - A[2], l = Math.hypot(dx, dz), dir = [dx / l, dz / l];
        const P0 = [A[0] + dir[0] * 1.84, -0.19, A[2] + dir[1] * 1.84];
        const P3 = [B[0] - dir[0] * 1.84, -0.19, B[2] - dir[1] * 1.84];
        const span = Math.hypot(P3[0] - P0[0], P3[2] - P0[2]) * 0.34;
        const P = [P0, [P0[0] + dir[0] * span, -0.19 - sag, P0[2] + dir[1] * span + bow], [P3[0] - dir[0] * span, -0.19 - sag, P3[2] - dir[1] * span + bow], P3];
        const pts = Array.from({ length: 49 }, (_, k) => bez(P, k / 48));
        const col = ACCENT[from];
        add(g3, tube(pts, 0.032, 6), glowMat(mix(col, '#0b1714', 0.5)));
        add(g3, tube(pts, 0.105, 12), mat('#9fd8c8', { opacity: 0.17, shine: 90, spec: 1.2, rim: 0.9, rimColor: col, depthWrite: false }));
        const flange = torus(0.128, 0.03, 22, 8);
        const orient = (u) => {
          const p = bez(P, u), q = bez(P, u + 0.01), d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], n = Math.hypot(...d);
          return { p, rot: [-Math.asin(d[1] / n), Math.atan2(d[0], d[2]), 0] };
        };
        add(g3, merge([0.015, 0.27, 0.73, 0.975].map((u) => { const o = orient(u); return at(flange, o.p, o.rot); })), steel);
        // Handventil in der Mitte
        const mid = bez(P, 0.5);
        const along = bez(P, 0.51), yawMid = Math.atan2(along[0] - mid[0], along[2] - mid[2]);
        add(g3, merge([at(cylinder(0.15, 0.15, 0.26, 18), mid, [HALF, yawMid, 0]), at(cylinder(0.022, 0.022, 0.24, 8), [mid[0], mid[1] + 0.22, mid[2]])]), darkSteel);
        const post = mid[1] - 0.12 - FLOOR;
        add(g3, merge([at(box(0.09, post, 0.09), [mid[0], FLOOR + post / 2, mid[2]]), at(box(0.34, 0.05, 0.34), [mid[0], FLOOR + 0.03, mid[2]])]), steel);
        const wheel = group(g3, [mid[0], mid[1] + 0.33, mid[2]]);
        add(wheel, merge([at(torus(0.14, 0.022, 24, 6), [0, 0, 0], [HALF, 0, 0]), box(0.28, 0.02, 0.03), box(0.03, 0.02, 0.28)]), mat(col, { emissive: rgb(col, 0.25), shine: 50 }));
        wheels.push(wheel);
        const packets = Array.from({ length: PIPE_N }, (_, k) => ({
          core: add(g3, sphere(0.062, 10, 8), glowMat(mix(col, '#ffffff', 0.45))),
          halo: sprite(g3, col, 0.62, 0.95),
          off: k / PIPE_N,
        }));
        return { g: g3, from, to, P, packets, run: rand(0, 1) };
      });
      return { root: root3, pipes };
    }

    /* =============================== Hallenboden =============================== */
    add(scene, quad, mat('#152320', { spec: 0.04, shine: 12, rim: 0 }), [0, FLOOR, 0], [-HALF, 0, 0], 90);
    const gp = [];
    for (let v = -18; v <= 18; v += 1.5) gp.push(-18, FLOOR + 0.004, v, 18, FLOOR + 0.004, v, v, FLOOR + 0.004, -18, v, FLOOR + 0.004, 18);
    scene.add(new Lines({ positions: gp, color: '#344b44', opacity: 0.55 }));

    /* =============================== Kamera =============================== */
    const overview = { theta: 0, phi: 0.4, radius: 20, target: [0, 0.5, 0] };
    const cur = { theta: 0, phi: 0.4, radius: 26, target: [0, 0.5, 0] };
    const off = { theta: 0, phi: 0, v: 0 };
    let tween = null, W = 0, H = 0, tall = false, layout = WIDE, pipeSet = null, dirty = true;
    const pipeSets = {};
    let cardRect = null, labelSize = [];

    function applyLayout() {
      const shape = W / H < 1 ? 'tall' : W / H < 1.45 ? 'square' : 'wide';
      tall = shape === 'tall';
      layout = { tall: TALL, square: SQUARE, wide: WIDE }[shape];
      islands.forEach((isl, i) => {
        isl.g.position = [...layout[i]];
        isl.proxy.position = [layout[i][0], layout[i][1] + 1.15, layout[i][2]];
        isl.proxy.updateWorld();
        scene.lights[i].position = [layout[i][0] + 0.2, layout[i][1] + 2.7, layout[i][2] + 1.3];
      });
      pipeSets[shape] ??= makePipes(layout, {
        tall: [[0, 1, 0.7, 0], [1, 2, 0.7, 0], [2, 3, 0.7, 0]],
        square: [[0, 1, 0.75, 0], [1, 2, 0.75, 0], [2, 3, 0.75, 0], [3, 0, 0.75, 0]],
        wide: [[0, 1, 0.75, 0], [1, 2, 0.8, 0], [2, 3, 0.75, 0], [3, 0, 0.9, 2.7]],
      }[shape]);
      for (const k in pipeSets) pipeSets[k].root.visible = k === shape;
      pipeSet = pipeSets[shape];
      fitOverview();
    }

    /* Abstand und Höhe so wählen, dass alle Inseln samt Schildern ins Bild passen.
       Grundwert für den Schwenkbereich, dazu eine Tabelle rundum: beim Drehen atmet die Kamera mit. */
    let ring = [];
    function fitOverview() {
      const aspect = W / H, phi = tall ? 0.74 : 0.46;
      const probe = new Camera({ fov: FOV, near: 0.6, far: 200 });
      const pts = [];
      layout.forEach((p, i) => {
        for (const dx of [-2.02, 2.02]) pts.push([p[0] + dx, -0.2, p[2]]);
        for (const dz of [-2.02, 2.02]) pts.push([p[0], -0.2, p[2] + dz]);
        for (const d of [-1.66, 1.66]) pts.push([p[0] + d, FLOOR, p[2]], [p[0], FLOOR, p[2] + d]);
        pts.push([p[0], topOf(i) + (tall ? 0.45 : 0.6), p[2]]);
      });
      if (layout === WIDE) pts.push([0, -0.9, 3.7]);            // vorderes Rücklaufrohr
      const top = 1 - (tall ? 70 : 44) / H, bottom = -1 + (tall ? 50 : 26) / H;
      const th = Math.tan((FOV * Math.PI) / 360);
      const solve = (thetas) => {
        let r = 24, ty = 0.5;
        for (let n = 0; n < 16; n++) {
          let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
          for (const theta of thetas) {
            probe.position = [Math.sin(theta) * Math.cos(phi) * r, ty + Math.sin(phi) * r, Math.cos(theta) * Math.cos(phi) * r];
            probe.target = [0, ty, 0];
            probe.update(aspect);
            for (const p of pts) {
              const q = probe.project(p);
              const x = q.x * 2 - 1, y = 1 - q.y * 2;            // width/height der Sonde = 1
              x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
            }
          }
          ty += (((y0 + y1) / 2 - (top + bottom) / 2) * r * th) / Math.cos(phi);
          const k = Math.max(Math.max(-x0, x1) / (tall ? 1.0 : 0.975), (y1 - y0) / (top - bottom));
          r *= 1 + (k - 1) * 0.85;
        }
        return { radius: r, ty };
      };
      const base = solve([-swayAmp(), 0, swayAmp()]);
      ring = Array.from({ length: 24 }, (_, k) => solve([(k / 24) * TAU]));
      Object.assign(overview, { phi, radius: base.radius, target: [0, base.ty, 0] });
    }

    function overviewAt(theta) {
      const u = ((((theta / TAU) % 1) + 1) % 1) * ring.length;
      const k = Math.floor(u) % ring.length, f = u - Math.floor(u);
      const a = ring[k], b = ring[(k + 1) % ring.length];
      const w = ease.inOut(clamp((Math.abs(wrapPi(theta)) - swayAmp()) / 0.5));
      const radius = Math.max(overview.radius, lerp(a.radius, b.radius, f));
      return {
        radius: lerp(overview.radius, Math.min(radius, overview.radius * 1.5), w),
        target: [0, lerp(overview.target[1], lerp(a.ty, b.ty, f), w), 0],
      };
    }

    const topOf = (i) => (layout === WIDE ? TOP[i] : [2.75, 2.5, 2.75, 3.1][i]);

    function goal() {
      if (focus < 0) return overview;
      const p = layout[focus], yaw = YAW[focus];
      const side = W >= 760;                                      // Karte rechts oder unten
      const th = Math.tan((FOV * Math.PI) / 360), aspect = W / H;
      const cardH = cardRect ? cardRect.h : 220;
      let radius, target = [p[0], p[1] + 0.92, p[2]];
      if (side) {
        const free = W - 390;
        radius = Math.max(4.9 / (2 * th * (free / H)), 5.0 / (2 * th));
        const shift = (195 / W) * 2 * radius * th * aspect;
        target = [target[0] + Math.cos(yaw) * shift, target[1], target[2] - Math.sin(yaw) * shift];
      } else {
        const free = Math.max(200, H - cardH - 44);
        radius = Math.max(4.15 / (2 * th * aspect), (4.1 * H) / (free * 2 * th));
        const shift = ((cardH - 26) / 2 / H) * 2 * radius * th;
        target[1] -= shift / Math.cos(0.42);
      }
      return { theta: yaw, phi: side ? 0.38 : 0.42, radius, target };
    }

    /* steht Insel i im Nahflug zwischen Kamera und Ziel? */
    function blocks(i) {
      if (focus < 0 || i === focus) return 0;
      const yaw = YAW[focus] + off.theta;
      const dx = layout[i][0] - layout[focus][0], dz = layout[i][2] - layout[focus][2];
      return dx * Math.sin(yaw) + dz * Math.cos(yaw) > 2.2 ? 1 : 0;
    }

    const wrapPi = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
    let swayT = 0, lastTouch = -99, clock = 0;

    function fly(i) {
      const g = goal();
      const from = { theta: g.theta + wrapPi(cur.theta - g.theta), phi: cur.phi, radius: cur.radius, target: [...cur.target] };
      off.theta = off.phi = off.v = 0;
      swayT = 0;
      lastTouch = clock;
      const travel = Math.hypot(g.target[0] - from.target[0], g.target[2] - from.target[2]);
      tween = { from, k: 0, dur: env.reducedMotion ? 0.01 : 1.35, bump: env.reducedMotion ? 0 : Math.min(3.2, travel * 0.32) };
      if (i >= 0) api.activate(i);
    }

    /* =============================== Eingabe =============================== */
    const ndcOf = (e) => {
      const r = canvas.getBoundingClientRect();
      return [((e.clientX - r.left) / (r.width || 1)) * 2 - 1, 1 - ((e.clientY - r.top) / (r.height || 1)) * 2];
    };
    const proxies = islands.map((i) => i.proxy);
    const pick = (e) => {
      const [x, y] = ndcOf(e), hit = raycast(cam, x, y, proxies);
      return hit ? proxies.indexOf(hit.mesh) : -1;
    };
    let hover = -1, dragging = false, travelled = 0, downAt = 0;
    const setHover = (i) => {
      if (i === hover) return;
      hover = i;
      canvas.classList.toggle('is-pointing', i >= 0);
      labels.forEach((l, k) => l.classList.toggle('is-hover', k === i));
    };
    const touch = () => {
      // laufendes Schwenken übernehmen, damit nichts springt
      off.theta += sway();
      swayT = 0;
      lastTouch = clock;
    };

    bx.drag(canvas, {
      start: (s) => {
        dragging = true; travelled = 0; downAt = performance.now(); off.v = 0;
        touch();
        if (tween) { off.theta = cur.theta - goal().theta; off.phi = cur.phi - goal().phi; tween = null; }
        if (s.event.pointerType !== 'mouse') setHover(pick(s.event));
      },
      move: (s) => {
        travelled += Math.abs(s.dx) + Math.abs(s.dy);
        if (travelled < 4) return;
        setHover(-1);
        const d = -s.dx * (env.coarse ? 0.0085 : 0.0062);
        off.theta += d;
        off.v = d;
        if (s.event.pointerType === 'mouse') {
          const base = goal().phi;
          off.phi = clamp(off.phi + s.dy * 0.0045, 0.16 - base, base + (focus < 0 ? 0.3 : 0.5) - base);
        }
        lastTouch = clock;
      },
      end: (s) => {
        dragging = false;
        lastTouch = clock;
        if (s.event.pointerType !== 'mouse') setHover(-1);
        if (s.event.type === 'pointercancel') { off.v = 0; return; }
        if (travelled < 9 && performance.now() - downAt < 700) {
          off.v = 0;
          const i = pick(s.event);
          if (i >= 0) {
            bx.burst(s.event.clientX, s.event.clientY, { color: ACCENT[i], count: 18, power: 0.7 });
            bx.sfx('pop');
            select(i);
          } else if (focus >= 0) select(-1);
        }
      },
    });
    canvas.addEventListener('pointermove', (e) => { if (!dragging && e.pointerType === 'mouse') setHover(pick(e)); });
    canvas.addEventListener('pointerleave', () => { if (!dragging) setHover(-1); });
    canvas.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      if (!d) return;
      e.preventDefault();
      touch();
      off.v = d * 0.035;
    });
    labels.forEach((l, i) => {
      l.addEventListener('pointerenter', () => setHover(i));
      l.addEventListener('pointerleave', () => setHover(-1));
    });

    function swayAmp() { return tall ? 0.07 : 0.13; }
    function sway() {
      if (env.reducedMotion) return 0;
      return Math.sin(swayT * 0.21) * (focus < 0 ? swayAmp() : 0.12);
    }

    /* =============================== Größe =============================== */
    const measure = () => {
      const w = view.clientWidth, h = view.clientHeight;
      if (!w || !h) return;
      labelSize = labels.map((l) => [l.offsetWidth, l.offsetHeight]);
      const side = w >= 760;
      const cw = cardBox.offsetWidth, ch = cardBox.offsetHeight;
      cardRect = side ? { x0: w - cw - 20, y0: (h - ch) / 2, x1: w - 20, y1: (h + ch) / 2, h: ch } : { x0: 8, y0: h - ch - 8, x1: w - 8, y1: h - 8, h: ch };
      if (w === W && h === H) return;
      W = w; H = h; dirty = true;
    };
    const ro = new ResizeObserver(() => { measure(); if (dirty && W) frame(0.016); });
    ro.observe(view);
    ro.observe(cardBox);
    document.fonts?.ready.then(measure);

    /* =============================== Schilder =============================== */
    function placeLabels() {
      labels.forEach((el, i) => {
        const p = layout[i];
        const q = cam.project([p[0], p[1] + topOf(i), p[2]]);
        const gone = islands[i].sink > 0.05;
        const [lw, lh] = labelSize[i] || [100, 40];
        const tail = tall ? 9 : 16;
        let x = q.x, y = q.y - tail;
        let o = q.visible && !gone ? 1 : 0;
        if (focus >= 0) {
          o = i === focus ? 0 : 0.7;
          if (cardRect && x + lw / 2 > cardRect.x0 - 6 && x - lw / 2 < cardRect.x1 && y > cardRect.y0 - 6 && y - lh < cardRect.y1) o = 0;
          if (x < -10 || x > W + 10 || y < 20 || y > H) o = 0;
          const base = cam.project([p[0], p[1], p[2]]);
          if (!base.visible || base.x < 20 || base.x > W - 20 || base.y > H - 20) o = 0;
          if (cardRect && base.x > cardRect.x0 && base.x < cardRect.x1 && base.y > cardRect.y0 - 90 && base.y < cardRect.y1 + 90) o = 0;
          if (W < 760) o = 0;
        }
        x = clamp(x, lw / 2 + 6, W - lw / 2 - 6);
        y = clamp(y, lh + (focus >= 0 ? 62 : 40), H - 6);
        el.style.transform = `translate3d(${(x - lw / 2).toFixed(1)}px, ${(y - lh).toFixed(1)}px, 0)`;
        el.style.opacity = o;
        el.style.visibility = o ? 'visible' : 'hidden';
        el.style.zIndex = String(Math.round(1000 - q.z * 999));
      });
    }

    /* =============================== Bildschleife =============================== */
    let animT = 0, fogK = 0;
    function frame(dt) {
      if (!view.clientWidth || !view.clientHeight) return;
      if (dirty) {
        dirty = false;
        const first = !pipeSet;
        applyLayout();
        if (first) {
          Object.assign(cur, goal(), { target: [...goal().target] });
          if (!env.reducedMotion && focus < 0) { cur.radius *= 1.3; cur.theta -= 0.7; cur.phi += 0.16; tween = { from: { ...cur, target: [...cur.target] }, k: 0, dur: 2.4, bump: 0, intro: true }; }
        }
      }
      clock += dt;
      const still = env.reducedMotion;
      const adt = still ? 0 : dt;
      animT += adt;

      // Kamera
      if (!dragging) {
        off.theta += off.v * dt * 60;
        off.v *= Math.exp(-5.5 * dt);
        if (clock - lastTouch > 5) swayT += adt;
      }
      const g = goal();
      const want = { theta: g.theta + off.theta + sway(), phi: clamp(g.phi + off.phi, 0.12, 1.15), radius: g.radius, target: g.target };
      if (focus < 0 && ring.length) {
        Object.assign(want, overviewAt(want.theta));
        want.radius *= 1 + Math.max(0, want.phi - overview.phi) * 0.8;   // steiler von oben: etwas Abstand
      }
      if (tween) {
        // der Anflug zu Beginn wartet, bis die Welt wirklich zu sehen ist
        if (!tween.intro || seen) tween.k = Math.min(1, tween.k + dt / tween.dur);
        const e = tween.intro ? ease.out(tween.k) : ease.inOut(tween.k);
        cur.theta = lerp(tween.from.theta, want.theta, e);
        cur.phi = lerp(tween.from.phi, want.phi, e);
        cur.radius = lerp(tween.from.radius, want.radius, e) + Math.sin(Math.PI * e) * tween.bump;
        cur.target = [0, 1, 2].map((k) => lerp(tween.from.target[k], want.target[k], e));
        if (tween.k >= 1) tween = null;
      } else {
        cur.theta = damp(cur.theta, want.theta, 16, dt);
        cur.phi = damp(cur.phi, want.phi, 12, dt);
        cur.radius = damp(cur.radius, want.radius, 8, dt);
        cur.target = [0, 1, 2].map((k) => damp(cur.target[k], want.target[k], 8, dt));
      }
      const cp = Math.cos(cur.phi);
      cam.target = cur.target;
      cam.position = [cur.target[0] + Math.sin(cur.theta) * cp * cur.radius, cur.target[1] + Math.sin(cur.phi) * cur.radius, cur.target[2] + Math.cos(cur.theta) * cp * cur.radius];
      fogK = damp(fogK, focus >= 0 ? 1 : 0, 3, dt);            // im Nahflug tritt der Rest zurück
      scene.fog.near = cur.radius * lerp(1.02, 0.98, fogK);
      scene.fog.far = cur.radius * lerp(2.25, 1.85, fogK);

      // Inseln und Stationen
      islands.forEach((isl, i) => {
        const active = i === focus, lit = active || i === hover;
        isl.hot = damp(isl.hot, lit ? 1 : 0, 9, dt);
        isl.pulse = Math.max(0, isl.pulse - dt * 1.4);
        const speed = active ? 1.15 : 1;
        const sunk = blocks(i);
        isl.sink = env.reducedMotion ? sunk : damp(isl.sink, sunk, 3.2, dt);
        const y = layout[i][1] - isl.sink * isl.sink * 9;
        if (Math.abs(isl.g.position[1] - y) > 0.001) {
          isl.g.position[1] = y;
          isl.proxy.position[1] = y + 1.15;
          isl.proxy.updateWorld();
          scene.lights[i].position[1] = y + 2.7;
        }
        isl.g.visible = isl.sink < 0.97;
        isl.time += adt * speed;
        stations[i](isl.time, adt * speed);
        const rest = focus >= 0 && !active ? 0.5 : 0.82;
        isl.rimM.color = rgb(isl.accent, Math.min(1, lerp(rest, 0.98, isl.hot) + isl.pulse * 0.2));
        isl.rimM.emissive = rgb('#ffffff', isl.pulse * 0.16);
        const blink = Math.floor(animT * 1.8 + i) % 2;
        isl.lampA.color = rgb(isl.accent, blink ? 0.95 : 0.22);
        isl.lampB.color = rgb(isl.accent, blink ? 0.22 : 0.95);
        scene.lights[i].intensity = (focus >= 0 && !active ? 0.4 : 0.68) + isl.hot * 0.22 + isl.pulse * 0.6;
      });

      // Lichtpakete
      pipeSet.pipes.forEach((pipe) => {
        const sink = Math.max(islands[pipe.from].sink, islands[pipe.to].sink);
        pipe.g.position[1] = -sink * sink * 9;
        pipe.g.visible = sink < 0.97;
        const boost = focus === pipe.from || focus === pipe.to || hover === pipe.from ? 2.4 : 1;
        pipe.run += adt * 0.13 * boost;
        pipe.packets.forEach((pk) => {
          const u = (pipe.run + pk.off) % 1;
          const p = bez(pipe.P, u);
          pk.core.position = p;
          pk.halo.position = p;
          const s = clamp(Math.sin(Math.PI * u) * 4);
          pk.core.scale = [s, s, s];
          pk.halo.material.opacity = 0.9 * s;
        });
      });
      wheels.forEach((w, i) => { w.rotation[1] = animT * (i % 2 ? -0.7 : 0.7); });

      // Sprites zur Kamera drehen
      for (const b of bills) { b.m.rotation[0] = -cur.phi; b.m.rotation[1] = cur.theta - b.yaw; }

      R.render(scene, cam);
      placeLabels();
    }

    let seen = false;
    new IntersectionObserver(([e], io) => { if (e.isIntersecting) { seen = true; io.disconnect(); } }, { threshold: 0.3 }).observe(view);
    bx.loop(view, (dt) => frame(dt));
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); root.classList.add('is-nogl'); });

    const api = {
      fly,
      activate(i) {
        islands[i].pulse = 1;
        stations[i].activate?.(islands[i].time);
      },
    };
    if (env.reducedMotion) {
      // ruhige, aussagekräftige Standpose
      islands.forEach((isl, i) => { isl.time = [1.75, 4.4, 1.3, 1.2][i]; });
      stations[3].pose();
      animT = 0.4;
    }
    measure();
    return api;
  }
}
