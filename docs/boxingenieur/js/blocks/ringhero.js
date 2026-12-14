/* ringhero – 3D-Boxring mit zupfbaren Seilen (Wellengleichung), Scheinwerfern, Publikum und drei Lichtstimmungen. */
import {
  createRenderer, Scene, Camera, Mesh, Lines, Points, M, V,
  material, texture, box, sphere, cylinder, plane, lathe,
} from '../lib/gl.js';

const HALF = 2.62;              // Seil-Ebene (halbe Kantenlänge)
const POST = 2.78;              // Pfosten
const LEVELS = [0.44, 0.76, 1.08, 1.4];
const ROPE_RGB = [[0.16, 0.42, 1], [0.92, 0.94, 0.9], [0.92, 0.94, 0.9], [1, 0.24, 0.19]];
const SEG = 28, RAD = 8, ROPE_R = 0.034;
const TAU = Math.PI * 2;
const ROUND_S = 7;

/* Lichtstimmungen. Alle Werte werden weich ineinander überblendet. */
const LOOKS = {
  show: {
    theta: 0.46, phi: 0.43, radius: 11.4, sky: [0.38, 0.44, 0.56], ground: [0.1, 0.07, 0.07], sun: [0.4, 0.44, 0.54],
    key: [1, 0.95, 0.88], keyI: 0.95, redI: 1.6, blueI: 1.6, beams: [0.55, 0.7, 0.7, 0.55, 0.55], beamO: 0.34, crowd: 0.85, flash: 1, tactic: 0,
  },
  vorbereiten: {
    theta: -0.25, phi: 0.52, radius: 10.4, sky: [0.12, 0.16, 0.24], ground: [0.03, 0.03, 0.04], sun: [0.08, 0.1, 0.17],
    key: [1, 0.82, 0.56], keyI: 1.9, redI: 0.15, blueI: 0.5, beams: [1.6, 0, 0, 0, 0], beamO: 0.55, crowd: 0.1, flash: 0, tactic: 0,
  },
  antreten: {
    theta: 0.1, phi: 0.2, radius: 10.2, sky: [0.34, 0.36, 0.46], ground: [0.1, 0.05, 0.05], sun: [0.3, 0.32, 0.42],
    key: [1, 0.96, 0.92], keyI: 1.1, redI: 2.5, blueI: 2.5, beams: [0.5, 1, 1, 0.8, 0.8], beamO: 0.42, crowd: 1, flash: 2.6, tactic: 0,
  },
  weiterlernen: {
    theta: 0.02, phi: 1.13, radius: 11.6, sky: [0.3, 0.5, 0.58], ground: [0.04, 0.07, 0.09], sun: [0.22, 0.4, 0.48],
    key: [0.66, 0.92, 1], keyI: 1.15, redI: 0.45, blueI: 1.2, beams: [0.4, 0.2, 0.2, 0.2, 0.2], beamO: 0.22, crowd: 0.28, flash: 0, tactic: 1,
  },
};

export default function (root, bx) {
  const { env, clamp, lerp, damp, rand, ease } = bx;
  const stage = root.querySelector('.ringhero-stage');
  const canvas = root.querySelector('.ringhero-canvas');
  const poster = root.querySelector('.ringhero-poster');
  const bell = root.querySelector('.ringhero-bell');
  const announce = root.querySelector('.ringhero-announce');
  const buttons = [...root.querySelectorAll('[data-phase]')];
  const calm = env.reducedMotion;
  const small = env.coarse || innerWidth < 760;

  /* ---------- Phasen (funktionieren auch ohne WebGL) ---------- */
  let phase = null, auto = !calm, idleT = 0, roundT = 0;
  const setPhase = (name) => {
    phase = name; roundT = 0;
    buttons.forEach((b) => {
      const on = b.dataset.phase === name;
      b.setAttribute('aria-pressed', String(on));
      b.style.setProperty('--p', on ? (auto ? 0 : 1) : 0);
    });
  };
  const stopAuto = () => {
    if (!auto) return;
    auto = false;
    buttons.forEach((b) => b.style.setProperty('--p', b.dataset.phase === phase ? 1 : 0));
  };
  root.addEventListener('pointerdown', stopAuto);
  root.addEventListener('keydown', stopAuto);
  buttons.forEach((b) => b.addEventListener('click', () => { stopAuto(); userReset(); setPhase(b.dataset.phase); bx.sfx('tick'); }));

  let userReset = () => {};
  const R = createRenderer(canvas, { maxDpr: env.coarse ? 1.6 : 2 });
  if (!R) {
    root.classList.add('is-fallback');
    bell.addEventListener('click', () => { bx.sfx('bell'); setPhase('antreten'); bx.shake(stage, 8); });
    return;
  }

  /* ---------- Szene ---------- */
  const scene = new Scene({
    sky: [0.3, 0.35, 0.45], ground: [0.08, 0.06, 0.06], sun: { dir: V.norm([0.35, 0.9, 0.5]), color: [0.35, 0.4, 0.5] },
    lights: [
      { position: [0.3, 2.7, 0.7], color: [1, 0.95, 0.88], range: 8.5, intensity: 1 },
      { position: [-3.5, 2.1, 3.3], color: '#ff3a2c', range: 9.6, intensity: 1.5 },
      { position: [3.5, 2.1, -3.3], color: '#2f6dff', range: 9.6, intensity: 1.5 },
      { position: [0, 1.6, 0], color: '#ffffff', range: 5, intensity: 0 },
    ],
    fog: { color: '#090d0f', near: 14, far: 34 },
  });
  const [keyL, redL, blueL, hitL] = scene.lights;

  class RingCamera extends Camera {
    update(aspect = this.aspect) {
      super.update(aspect);
      if (!this.shift) return;           // Objektivverschiebung: Ring neben die Typo setzen
      this.proj[8] = -this.shift[0]; this.proj[9] = -this.shift[1];
      this.viewProj = M.multiply(this.proj, this.view);
    }
  }
  const cam = new RingCamera({ fov: 36, near: 0.3, far: 90, position: [0, 18, 4], target: [0, 0.42, 0] });
  cam.shift = [0, 0];

  const add = (geo, mat, pos, rot, parent = scene) => {
    const m = new Mesh(geo, mat);
    if (pos) m.position = pos;
    if (rot) m.rotation = rot;
    parent.add(m);
    return m;
  };
  const cnv = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

  /* --- Ringboden mit Aufdruck --- */
  const matCanvas = cnv(1024, 1024);
  const matTex = texture(matCanvas);
  const paintMat = () => {
    const c = matCanvas.getContext('2d'), S = 1024, px = S / 6.5, inset = S / 2 - HALF * px;
    const g = c.createRadialGradient(S / 2, S / 2, 40, S / 2, S / 2, S * 0.7);
    g.addColorStop(0, '#4a5b69'); g.addColorStop(0.55, '#2e3c47'); g.addColorStop(1, '#161f26');
    c.fillStyle = g; c.fillRect(0, 0, S, S);
    const tri = (x, y, dx, dy, col) => {
      const s = 250;
      const grad = c.createLinearGradient(x, y, x + dx * s * 0.6, y + dy * s * 0.6);
      grad.addColorStop(0, col); grad.addColorStop(1, `${col}00`);
      c.fillStyle = grad; c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx * s, y); c.lineTo(x, y + dy * s); c.fill();
    };
    tri(inset, S - inset, 1, -1, '#ff3b2e'); tri(S - inset, inset, -1, 1, '#2f6dff');
    c.strokeStyle = 'rgba(235,242,235,.55)'; c.lineWidth = 6; c.strokeRect(inset + 26, inset + 26, S - 2 * inset - 52, S - 2 * inset - 52);
    c.strokeStyle = 'rgba(235,242,235,.18)'; c.lineWidth = 2; c.strokeRect(inset + 46, inset + 46, S - 2 * inset - 92, S - 2 * inset - 92);
    c.save(); c.translate(S / 2, S / 2);
    c.strokeStyle = '#ff5141'; c.lineWidth = 12; c.beginPath(); c.arc(0, 0, 292, 0, TAU); c.stroke();
    c.strokeStyle = 'rgba(235,242,235,.35)'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 318, 0, TAU); c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '800 132px Manrope, system-ui, sans-serif';
    const word = 'boxingenieur', fit = Math.min(1, 548 / c.measureText(`${word}.`).width);
    c.scale(fit, fit);
    const ww = c.measureText(word).width, dw = c.measureText('.').width;
    c.textAlign = 'left';
    c.fillStyle = '#f6f8f2'; c.fillText(word, -(ww + dw) / 2, 0);
    c.fillStyle = '#ff5141'; c.fillText('.', -(ww + dw) / 2 + ww, 0);
    c.textAlign = 'center';
    c.font = '700 40px Manrope, system-ui, sans-serif';
    c.fillStyle = 'rgba(246,248,242,.7)';
    c.fillText('K 1  -  K I C K B O X E N', 0, 130);
    c.fillText('B E R L I N', 0, -130);
    c.restore();
    c.font = '800 30px Manrope, system-ui, sans-serif'; c.fillStyle = 'rgba(246,248,242,.42)'; c.textAlign = 'center';
    c.fillText('ENGINEERING MINDSET.  FIGHTER’S HEART.', S / 2, S - inset + 38);
    for (let i = 0; i < 2600; i++) {   // Segeltuch-Körnung und Schrammen
      c.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.055)' : 'rgba(0,0,0,.12)';
      c.fillRect(Math.random() * S, Math.random() * S, rand(1, 3), rand(1, 3));
    }
    c.lineCap = 'round';
    for (let i = 0; i < 70; i++) {
      c.strokeStyle = `rgba(10,14,18,${rand(0.05, 0.16)})`; c.lineWidth = rand(2, 9);
      const x = S / 2 + rand(-320, 320), y = S / 2 + rand(-320, 320), a = rand(0, TAU);
      c.beginPath(); c.arc(x, y, rand(14, 60), a, a + rand(0.3, 1.4)); c.stroke();
    }
    matTex.update();
  };

  const skirtCanvas = cnv(2048, 256);
  const skirtTex = texture(skirtCanvas);
  const paintSkirt = () => {
    const c = skirtCanvas.getContext('2d');
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#1a242a'); g.addColorStop(1, '#070a0c');
    c.fillStyle = g; c.fillRect(0, 0, 2048, 256);
    c.fillStyle = '#ff5141'; c.fillRect(0, 0, 2048, 14);
    c.textBaseline = 'middle'; c.textAlign = 'left';
    c.font = '800 118px Manrope, system-ui, sans-serif';
    c.fillStyle = '#eef3ea'; c.fillText('boxingenieur', 120, 140);
    const w = c.measureText('boxingenieur').width;
    c.fillStyle = '#ff5141'; c.fillText('.', 120 + w, 140);
    c.textAlign = 'right';
    c.font = '800 66px Manrope, system-ui, sans-serif';
    c.fillStyle = 'rgba(238,243,234,.55)'; c.fillText('FOKUS. TIMING. TAKTIK.', 1928, 140);
    skirtTex.update();
  };
  const paint = () => { paintMat(); paintSkirt(); };
  paint();
  document.fonts?.load('800 100px Manrope').then(paint).catch(() => {});

  add(box(6.5, 0.82, 6.5), material({ map: skirtTex, shine: 20, spec: 0.12, rim: 0, emissive: '#05070a' }), [0, -0.42, 0]);
  add(plane(6.5, 6.5), material({ map: matTex, shine: 14, spec: 0.1, rim: 0, emissive: '#06090b' }), [0, 0.002, 0], [-Math.PI / 2, 0, 0]);
  add(box(6.62, 0.07, 6.62), material({ color: '#0d1216', metal: 0.4, shine: 60 }), [0, -0.055, 0]);

  /* Hallenboden mit Lichthof */
  const floorCanvas = cnv(512, 512);
  {
    const c = floorCanvas.getContext('2d');
    const glow = (x, y, r, col) => {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(0, 0, 512, 512);
    };
    glow(256, 256, 150, 'rgba(90,105,125,.55)'); glow(185, 320, 130, 'rgba(255,50,35,.42)'); glow(330, 190, 130, 'rgba(45,100,255,.42)');
    glow(256, 256, 92, 'rgba(0,0,0,.9)');
  }
  add(plane(30, 30), material({ map: texture(floorCanvas), unlit: true, depthWrite: false }), [0, -0.84, 0], [-Math.PI / 2, 0, 0]);

  /* --- Pfosten, Polster, Spanner --- */
  const steel = material({ color: '#c9d2d8', metal: 0.92, shine: 90, spec: 0.8, rim: 0.2, rimColor: '#8fb4ff' });
  const corners = [
    { x: -POST, z: POST, col: '#ff3b2e', glow: '#3a0704' },   // rote Ecke
    { x: POST, z: -POST, col: '#2b66ff', glow: '#041038' },   // blaue Ecke
    { x: POST, z: POST, col: '#dfe4df', glow: '#171a18' },
    { x: -POST, z: -POST, col: '#dfe4df', glow: '#171a18' },
  ];
  const padGeo = lathe([[0, 0], [0.12, 0], [0.165, 0.04], [0.175, 0.1], [0.175, 1.14], [0.165, 1.2], [0.12, 1.24], [0, 1.24]], 24);
  const padMats = [];
  for (const k of corners) {
    add(cylinder(0.085, 0.085, 2.45, 18), steel, [k.x, 0.4, k.z]);
    add(sphere(0.105, 16, 12), steel, [k.x, 1.64, k.z]);
    add(cylinder(0.16, 0.2, 0.09, 20), steel, [k.x, -0.79, k.z]);
    const pm = material({ color: k.col, emissive: k.glow, shine: 26, spec: 0.35, rim: 0.3, rimColor: k.col });
    padMats.push(pm);
    add(padGeo, pm, [k.x * 0.955, 0.3, k.z * 0.955]);
    for (const h of LEVELS) {
      // Spannschlösser in beide Seilrichtungen
      add(cylinder(0.052, 0.052, 0.18, 10), steel, [Math.sign(k.x) * (HALF + 0.075), h, Math.sign(k.z) * HALF], [0, 0, Math.PI / 2]);
      add(cylinder(0.052, 0.052, 0.18, 10), steel, [Math.sign(k.x) * HALF, h, Math.sign(k.z) * (HALF + 0.075)], [Math.PI / 2, 0, 0]);
    }
  }

  /* --- Seile: je eine schwingende Saite --- */
  const SIDES = [
    { a: [-HALF, HALF], b: [HALF, HALF], n: [0, 0, 1] },
    { a: [HALF, HALF], b: [HALF, -HALF], n: [1, 0, 0] },
    { a: [HALF, -HALF], b: [-HALF, -HALF], n: [0, 0, -1] },
    { a: [-HALF, -HALF], b: [-HALF, HALF], n: [-1, 0, 0] },
  ];
  const ringIdx = new Uint32Array(SEG * RAD * 6);
  for (let i = 0, o = 0; i < SEG; i++) for (let j = 0; j < RAD; j++) {
    const a = i * (RAD + 1) + j, b = a + RAD + 1;
    ringIdx.set([a, b, b + 1, a, b + 1, a + 1], o); o += 6;
  }
  const circle = Array.from({ length: RAD + 1 }, (_, j) => [Math.cos((j / RAD) * TAU), Math.sin((j / RAD) * TAU)]);
  const ropes = [];
  SIDES.forEach((s, side) => LEVELS.forEach((h, lv) => {
    const nv = (SEG + 1) * (RAD + 1);
    const geo = { positions: new Float32Array(nv * 3), normals: new Float32Array(nv * 3), uvs: new Float32Array(nv * 2), indices: ringIdx, version: 1 };
    const col = ROPE_RGB[lv];
    const mat = material({ color: col, emissive: col.map((v) => v * 0.16), shine: 40, spec: 0.55, rim: 0.35, rimColor: col });
    const rope = {
      side, lv, h, n: s.n, col, geo, mat, a: [s.a[0], h, s.a[1]], b: [s.b[0], h, s.b[1]],
      d0: new Float32Array(SEG + 1), d1: new Float32Array(SEG + 1), v0: new Float32Array(SEG + 1), v1: new Float32Array(SEG + 1),
      active: false, held: false, glow: 0, cool: 0, screen: [],
    };
    ropes.push(rope);
    add(geo, mat);
    writeRope(rope);
  }));

  function ropePoint(r, i) {
    const u = i / SEG, o = r.d0[i];
    return [r.a[0] + (r.b[0] - r.a[0]) * u + r.n[0] * o, r.h + r.d1[i], r.a[2] + (r.b[2] - r.a[2]) * u + r.n[2] * o];
  }
  function writeRope(r) {
    const P = r.geo.positions, N = r.geo.normals;
    let prev = ropePoint(r, 0), cur = prev, k = 0;
    for (let i = 0; i <= SEG; i++) {
      const next = i < SEG ? ropePoint(r, i + 1) : cur;
      const t = V.norm(V.sub(next, prev));
      const s = V.norm(V.cross(t, [0, 1, 0]));
      const up = V.cross(s, t);
      for (let j = 0; j <= RAD; j++) {
        const [c, q] = circle[j];
        for (let m = 0; m < 3; m++) {
          const d = s[m] * c + up[m] * q;
          N[k] = d; P[k] = cur[m] + d * ROPE_R; k++;
        }
      }
      prev = cur; cur = next;
    }
    r.geo.version++;
  }
  const shape = (i, u0) => { const u = i / SEG; return u < u0 ? u / u0 : (1 - u) / (1 - u0); };
  /* Auslenkung setzen (Zupfen): Dreiecksform mit Spitze bei u0 */
  function displace(r, u0, dn, dy) {
    u0 = clamp(u0, 0.08, 0.92);
    for (let i = 1; i < SEG; i++) { const s = shape(i, u0); r.d0[i] = dn * s; r.d1[i] = dy * s; r.v0[i] = r.v1[i] = 0; }
    r.active = true; r.glow = 1;
  }
  /* Impuls geben (Anschlagen) */
  function strike(r, u0, vn, vy) {
    u0 = clamp(u0, 0.08, 0.92);
    for (let i = 1; i < SEG; i++) { const s = shape(i, u0); r.v0[i] += vn * s; r.v1[i] += vy * s; }
    r.active = true; r.glow = Math.max(r.glow, 0.8);
  }
  const C2 = 300 * 300, VISC = 36, DAMP = 1.7;
  function simulate(r, dt) {
    const steps = Math.ceil(dt * 720), h = dt / steps;
    for (let s = 0; s < steps; s++) {
      for (const [d, v] of [[r.d0, r.v0], [r.d1, r.v1]]) {
        for (let i = 1; i < SEG; i++) v[i] += h * (C2 * (d[i - 1] - 2 * d[i] + d[i + 1]) + VISC * (v[i - 1] - 2 * v[i] + v[i + 1]) - DAMP * v[i]);
        for (let i = 1; i < SEG; i++) d[i] += h * v[i];
      }
    }
    let e = 0;
    for (let i = 1; i < SEG; i++) e = Math.max(e, Math.abs(r.d0[i]), Math.abs(r.d1[i]), Math.abs(r.v0[i]) * 0.004, Math.abs(r.v1[i]) * 0.004);
    if (e < 0.0025) { r.d0.fill(0); r.d1.fill(0); r.v0.fill(0); r.v1.fill(0); r.active = false; }
  }

  /* --- Traverse, Scheinwerfer, Lichtkegel --- */
  const truss = [];
  const seg3 = (a, b) => truss.push(...a, ...b);
  const TY = 4.35, TS = 3.1;
  const sq = [[-TS, TS], [TS, TS], [TS, -TS], [-TS, -TS]];
  sq.forEach(([x, z], i) => {
    const [nx, nz] = sq[(i + 1) % 4];
    for (const y of [TY, TY + 0.28]) seg3([x, y, z], [nx, y, nz]);
    for (let k = 0; k < 14; k++) {
      const p = (t) => [lerp(x, nx, t), 0, lerp(z, nz, t)];
      const a = p(k / 14), b = p((k + 0.5) / 14), c = p((k + 1) / 14);
      seg3([a[0], TY, a[2]], [b[0], TY + 0.28, b[2]]); seg3([b[0], TY + 0.28, b[2]], [c[0], TY, c[2]]);
    }
    seg3([x, TY + 0.28, z], [x, TY + 3, z]);
  });
  seg3([-TS, TY + 0.14, 0], [TS, TY + 0.14, 0]);
  const rig = new Lines({ positions: truss, color: '#8d9aa4', opacity: 0.45 });
  scene.add(rig);

  const LAMPS = [
    { from: [0, 4.3, 0], to: [0, 0, 0.1], tone: 0 },
    { from: [-TS, TY, TS], to: [0.5, 0, -0.5], tone: 1 },
    { from: [TS, TY, -TS], to: [-0.5, 0, 0.5], tone: 2 },
    { from: [TS, TY, TS], to: [-0.9, 0, -0.9], tone: 0 },
    { from: [-TS, TY, -TS], to: [0.9, 0, 0.9], tone: 0 },
  ];
  const TONES = [[255, 238, 214], [255, 74, 58], [76, 132, 255]];
  const beamCanvas = cnv(384, 256);
  {
    const c = beamCanvas.getContext('2d'), img = c.createImageData(384, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 384; x++) {
      const tone = TONES[Math.floor(x / 128)], u = ((x % 128) / 127) * 2 - 1, v = y / 255;
      const across = Math.max(0, Math.exp(-u * u * 3.6) - 0.028);
      const along = Math.pow(1 - v, 1.25) * 0.92 + 0.02;
      img.data.set([...tone, 255 * across * along * Math.min(1, (1 - v) * 4)], (y * 384 + x) * 4);
    }
    c.putImageData(img, 0, 0);
  }
  const BR = 10;
  const beamGeo = (() => {
    const nv = LAMPS.length * (BR + 1) * 2;
    const uvs = new Float32Array(nv * 2), idx = [];
    LAMPS.forEach((l, li) => {
      const base = li * (BR + 1) * 2;
      for (let k = 0; k <= BR; k++) for (let e = 0; e < 2; e++) uvs.set([(l.tone + (e ? 0.98 : 0.02)) / 3, 1 - k / BR], (base + k * 2 + e) * 2);
      for (let k = 0; k < BR; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    });
    return { positions: new Float32Array(nv * 3), normals: new Float32Array(nv * 3), uvs, indices: new Uint32Array(idx), version: 1 };
  })();
  const beamMat = material({ map: texture(beamCanvas), unlit: true, additive: true, depthWrite: false, doubleSide: true, opacity: 0.35 });
  const beams = add(beamGeo, beamMat);
  function writeBeams(widths, sweep, sweepAmt) {
    // Knoten nahe an die Kamera setzen, damit die additiven Kegel zuletzt gezeichnet werden
    const anchor = V.scale(cam.position, 0.9);
    beams.position = anchor;
    const P = beamGeo.positions;
    let o = 0;
    LAMPS.forEach((l, li) => {
      const to = sweepAmt
        ? V.lerp(l.to, [Math.cos(sweep + li * 1.7) * 2.6, 0, Math.sin(sweep * 1.3 + li * 1.7) * 2.6], sweepAmt)
        : l.to;
      const axis = V.sub(to, l.from), w = widths[li];
      for (let k = 0; k <= BR; k++) {
        const t = k / BR, c = V.add(l.from, V.scale(axis, t));
        const side = V.norm(V.cross(axis, V.sub(cam.position, c)));
        const half = w > 0.02 ? lerp(0.16, w * 1.25, t) : 0;
        for (const e of [-1, 1]) for (let m = 0; m < 3; m++) P[o++] = c[m] + side[m] * half * e - anchor[m];
      }
    });
    beamGeo.version++;
  }
  const lampMat = material({ color: '#20282e', metal: 0.7, shine: 60 });
  const lampMeshes = LAMPS.map((l) => add(cylinder(0.09, 0.14, 0.24, 16), lampMat, [l.from[0], l.from[1] + 0.14, l.from[2]]));
  const lampPos = new Float32Array(LAMPS.flatMap((l) => [l.from[0], l.from[1] - 0.04, l.from[2]]));
  const lampCol = new Float32Array(LAMPS.flatMap((l) => TONES[l.tone].map((v) => v / 255)));
  const halo = new Points({ positions: lampPos, colors: lampCol, size: 1.3, opacity: 0.22, sizes: LAMPS.map(() => 1) });
  const core = new Points({ positions: lampPos, color: '#ffffff', size: 0.3, opacity: 0.95, sizes: LAMPS.map(() => 1) });
  halo.burst = core.burst = 0; halo.jitter = core.jitter = 0;
  scene.add(halo, core);

  /* --- Publikum als Lichtpunkte --- */
  const nCrowd = small ? 1500 : 3400;
  const cp = new Float32Array(nCrowd * 3), cc = new Float32Array(nCrowd * 3);
  const PALETTE = [[0.62, 0.44, 0.28], [0.62, 0.44, 0.28], [0.4, 0.5, 0.68], [0.85, 0.86, 0.8], [0.75, 0.2, 0.16], [0.18, 0.34, 0.8], [0.26, 0.3, 0.36], [0.26, 0.3, 0.36]];
  const ROWS = 9;
  const seat = (i = Math.floor(Math.random() * nCrowd)) => {   // Ränge: klare Sitzreihen mit Aufgängen
    const row = i % ROWS, per = Math.floor(nCrowd / ROWS);
    let a = ((Math.floor(i / ROWS) + (row % 2) * 0.5 + rand(-0.22, 0.22)) / per) * TAU;
    a += Math.sin(a * 12) * 0.028;
    const r = 12.5 + row * 1.05;
    return [Math.cos(a) * r, -0.75 + row * 0.5 + rand(-0.07, 0.09), Math.sin(a) * r];
  };
  for (let i = 0; i < nCrowd; i++) {
    cp.set(seat(i), i * 3);
    const col = PALETTE[Math.floor(Math.random() * PALETTE.length)], k = rand(0.45, 1.1);
    cc.set(col.map((v) => v * k), i * 3);
  }
  const crowd = new Points({ positions: cp, colors: cc, size: 0.11, opacity: 0 });
  crowd.burst = 0; crowd.jitter = 0.028;
  scene.add(crowd);
  const tiers = [];
  for (let row = 0; row < ROWS; row++) {
    const r = 12.9 + row * 1.05, y = -0.98 + row * 0.5;
    for (let i = 0; i < 96; i++) {
      if (i % 12 === 0) continue;                 // Aufgänge
      const a = (i / 96) * TAU, b = ((i + 1) / 96) * TAU;
      tiers.push(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(b) * r, y, Math.sin(b) * r);
    }
  }
  const stands = new Lines({ positions: tiers, color: '#6f86a8', opacity: 0.13 });
  scene.add(stands);
  const flashes = Array.from({ length: small ? 4 : 7 }, () => {
    const f = new Points({ positions: new Float32Array(3), color: '#eaf2ff', size: 0.75, opacity: 0, sizes: [1] });
    f.burst = 0; f.jitter = 0; f.life = 0;
    scene.add(f);
    return f;
  });

  /* --- Staub im Licht --- */
  const nDust = small ? 380 : 1100;
  const dp = new Float32Array(nDust * 3);
  for (let i = 0; i < nDust; i++) {
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 3.5;
    dp.set([Math.cos(a) * r, rand(0.1, 4.6), Math.sin(a) * r], i * 3);
  }
  const dust = new Points({ positions: dp, color: '#ffe9cc', size: 0.022, opacity: 0.5 });
  dust.burst = 0; dust.jitter = 0.24; dust.radius = 0.28;
  scene.add(dust);

  /* --- Konfetti (Glocke) --- */
  const nConf = small ? 380 : 850;
  const conf = new Points({ positions: new Float32Array(nConf * 3), size: 0.085, opacity: 0, additive: false });
  conf.burst = 0.45; conf.jitter = 0.09;
  const CONF = [[1, 0.32, 0.25], [1, 0.32, 0.25], [0.95, 0.96, 0.92], [0.22, 0.45, 1], [1, 0.75, 0.3]];
  for (let i = 0; i < nConf; i++) {
    const col = CONF[i % CONF.length];
    conf.ca.set(col, i * 3); conf.cb.set(col, i * 3);
  }
  scene.add(conf);
  const dropConfetti = () => {
    for (let i = 0; i < nConf; i++) {
      const x = rand(-3.4, 3.4), z = rand(-3.4, 3.4);
      conf.a.set([x * 0.5, rand(4.2, 9), z * 0.5], i * 3);
      conf.b.set([x + rand(-0.5, 0.5), rand(0.02, 0.06), z + rand(-0.5, 0.5)], i * 3);
    }
    conf.mix = 0; conf.version++;
  };

  /* --- Taktik-Zeichnung (Weiterlernen): Laufwege als leuchtende Bänder --- */
  const CY = 0, RE = 1;
  const quads = [[], []];
  const line = (a, b, col) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (-(b[1] - a[1]) / l) * 0.028, nz = ((b[0] - a[0]) / l) * 0.028;
    quads[col].push([a[0] + nx, a[1] + nz, a[0] - nx, a[1] - nz, b[0] - nx, b[1] - nz, b[0] + nx, b[1] + nz]);
  };
  const bez = (p0, p1, p2, p3, col) => {
    const at = (t) => [0, 1].map((k) => (1 - t) ** 3 * p0[k] + 3 * (1 - t) ** 2 * t * p1[k] + 3 * (1 - t) * t * t * p2[k] + t ** 3 * p3[k]);
    for (let i = 0; i < 44; i += 2) line(at(i / 44), at((i + 1.35) / 44), col);
    const e = at(1), f = at(0.93), d = Math.atan2(e[1] - f[1], e[0] - f[0]);
    for (const s of [-1, 1]) line(e, [e[0] - Math.cos(d + s * 0.5) * 0.34, e[1] - Math.sin(d + s * 0.5) * 0.34], col);
  };
  const mark = (c, r, col, a0 = 0, a1 = TAU) => {
    for (let i = 0; i < 32; i++) {
      const a = lerp(a0, a1, i / 32), b = lerp(a0, a1, (i + 1) / 32);
      line([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r], [c[0] + Math.cos(b) * r, c[1] + Math.sin(b) * r], col);
    }
  };
  mark([-1.7, 1.55], 0.22, RE); mark([-1.7, 1.55], 0.3, RE);
  mark([1.45, -1.3], 0.22, CY); mark([1.45, -1.3], 0.3, CY);
  bez([-1.4, 1.45], [-0.2, 2.2], [1.5, 1.4], [1.6, 0.15], RE);
  bez([-1.6, 1.15], [-2.3, -0.2], [-1.2, -1.2], [-0.15, -0.95], RE);
  bez([1.15, -1.45], [0.2, -2.3], [-1.3, -2.1], [-1.75, -1.15], CY);
  mark([1.45, -1.3], 1.15, CY, 1.6, 3.3); mark([-1.7, 1.55], 1.05, RE, -1.25, 0.15);
  const tactics = quads.map((list, col) => {
    const positions = new Float32Array(list.length * 12), full = new Uint32Array(list.length * 6);
    list.forEach((q, i) => {
      for (let v = 0; v < 4; v++) positions.set([q[v * 2], 0, q[v * 2 + 1]], i * 12 + v * 3);
      full.set([0, 1, 2, 0, 2, 3].map((v) => v + i * 4), i * 6);
    });
    const geo = { positions, normals: new Float32Array(positions.length), uvs: new Float32Array(list.length * 8), indices: full, version: 1 };
    const mat = material({ color: col ? '#ff6a58' : '#7cecff', unlit: true, additive: true, depthWrite: false, doubleSide: true, opacity: 0 });
    const mesh = add(geo, mat, [0, 0.03, 0]);
    mesh.visible = false;
    return { mesh, geo, mat, full };
  });
  let tacticT = 0, tacticN = -1;

  /* ---------- Kamera, Licht, Zustand ---------- */
  const cur = JSON.parse(JSON.stringify(LOOKS.show));
  const user = { theta: 0, phi: 0, vt: 0, vp: 0, reset: false };
  userReset = () => { user.reset = true; user.vt = user.vp = 0; };
  let W = 1, H = 1, fitScale = 1, narrow = false, intro = calm ? 1 : 0, show = null, time = 0, posterRy = 0, posterHover = null, idlePluck = 2.5;
  const measure = () => {
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W || !H) return;
    narrow = !matchMedia('(min-width: 961px)').matches;
    const tan = Math.tan((18 * Math.PI) / 180);
    if (narrow) {
      const need = 4.35 / (tan * (W / H));
      fitScale = Math.max(1, need / 11.4);
      cam.shift = [0, 0.1];
    } else {
      const left = poster.offsetLeft, side = Math.max(24, (W - 1264) / 2), extra = Math.max(0, side - 100);
      const avail = Math.max(320, left - side + extra * 0.9);
      fitScale = Math.max(1, (H * 9.2) / (2 * tan * avail * 0.86) / 11.4);
      cam.shift = [clamp((side + left) / 2 + 196 - extra * 0.1, 0, W) / (W / 2) - 1, -0.27];
    }
  };
  new ResizeObserver(() => { measure(); render(0.016); }).observe(canvas);
  measure();

  /* ---------- Zeiger: drehen, zupfen, anschlagen ---------- */
  const local = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width || 1, h: r.height || 1 }; };
  const project = (r) => { r.screen.length = 0; for (let i = 0; i <= SEG; i += 2) r.screen.push(cam.project(ropePoint(r, i))); return r.screen; };
  const facing = (r) => r.n[0] * cam.position[0] + r.n[2] * cam.position[2] > HALF;
  function hitRope(x, y, tol) {
    let best = null;
    for (const r of ropes) {
      const s = project(r), bias = facing(r) ? 0 : tol * 0.45;
      for (let i = 1; i < s.length; i++) {
        const a = s[i - 1], b = s[i];
        if (!a.visible || !b.visible) continue;
        const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
        const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / l2, 0, 1);
        const d = Math.hypot(x - a.x - dx * t, y - a.y - dy * t);
        if (d <= tol && (!best || d + bias < best.score)) best = { r, u: (i - 1 + t) / (s.length - 1), score: d + bias };
      }
    }
    return best;
  }
  const hex = (c) => `#${c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
  function twang(r, u, cx, cy, power = 1) {
    const p = [lerp(r.a[0], r.b[0], u), r.h + 0.15, lerp(r.a[2], r.b[2], u)];
    hitL.position = p; hitL.color = r.col; hitL.intensity = 2.6 * power;
    if (cx !== undefined) bx.burst(cx, cy, { color: hex(r.col), count: Math.round(14 * power), power: 0.55 * power });
  }

  let grab = null, last = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const p = local(e), hit = hitRope(p.x, p.y, e.pointerType === 'mouse' ? 13 : 24);
    canvas.setPointerCapture(e.pointerId);
    grab = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: 0 };
    user.vt = user.vp = 0; user.reset = false;
    if (hit) {
      const r = hit.r, u = clamp(hit.u, 0.08, 0.92);
      grab.rope = r; grab.u = u; grab.anchor = [lerp(r.a[0], r.b[0], u), r.h, lerp(r.a[2], r.b[2], u)];
      r.held = true;
      displace(r, u, 0.09, 0);
      twang(r, u, e.clientX, e.clientY, 0.6);
      bx.sfx('tick', 1.4);
    }
    canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = local(e);
    const nx = (p.x / p.w) * 2 - 1, ny = 1 - (p.y / p.h) * 2;
    if (e.pointerType === 'mouse') { dust.pointer = [nx, ny]; }
    if (grab && grab.id === e.pointerId) {
      grab.moved = Math.max(grab.moved, Math.hypot(e.clientX - grab.sx, e.clientY - grab.sy));
      if (grab.rope) {
        const ray = cam.ray(nx, ny), f = V.norm(V.sub(cam.target, cam.position));
        const den = V.dot(ray.dir, f) || 1;
        const hitP = V.add(ray.origin, V.scale(ray.dir, V.dot(V.sub(grab.anchor, ray.origin), f) / den));
        const d = V.sub(hitP, grab.anchor);
        const n = grab.rope.n;
        const dn = clamp(V.dot(d, n) + Math.max(0, -d[1]) * 0.55, -0.75, 0.75), dy = clamp(d[1], -0.55, 0.55);
        grab.dn = dn; grab.dy = dy;
        displace(grab.rope, grab.u, dn, dy);
      } else {
        const dx = e.clientX - grab.x;
        user.vt = -dx * 0.0065;
        user.vp = e.pointerType === 'mouse' ? (e.clientY - grab.y) * 0.003 : 0;
        user.theta += user.vt; user.phi += user.vp;
      }
      grab.x = e.clientX; grab.y = e.clientY;
    } else if (e.pointerType === 'mouse') {
      // Darüberstreichen schlägt die Seile wie Saiten an
      if (last) {
        const mx = p.x - last.x, my = p.y - last.y, speed = Math.hypot(mx, my);
        if (speed > 2 && speed < 400) {
          for (const r of ropes) {
            if (r.cool > 0 || !facing(r)) continue;
            const s = project(r);
            for (let i = 1; i < s.length; i++) {
              const a = s[i - 1], b = s[i], ex = b.x - a.x, ey = b.y - a.y, den = mx * ey - my * ex;
              if (Math.abs(den) < 1e-6) continue;
              const t = ((a.x - last.x) * ey - (a.y - last.y) * ex) / den, q = ((a.x - last.x) * my - (a.y - last.y) * mx) / den;
              if (t < 0 || t > 1 || q < 0 || q > 1) continue;
              const u = (i - 1 + q) / (s.length - 1), k = clamp(speed / 24, 0.6, 1.2);
              strike(r, u, 10 * k, (my > 0 ? -9 : 9) * k);
              r.cool = 0.16;
              twang(r, u, undefined, undefined, 0.5 * k);
              bx.sfx('pop', 0.22 * k);
              break;
            }
          }
        }
      }
      last = { x: p.x, y: p.y };
      canvas.style.cursor = hitRope(p.x, p.y, 13) ? 'pointer' : 'grab';
    }
  });
  const release = (e) => {
    if (!grab || grab.id !== e.pointerId) return;
    const r = grab.rope;
    if (r) {
      r.held = false;
      const tap = grab.moved < 8;
      if (e.type === 'pointerup') {
        if (tap) { displace(r, grab.u, 0.42, -0.16); }
        twang(r, grab.u, e.clientX, e.clientY, tap ? 1 : 0.6 + Math.min(1, Math.hypot(grab.dn || 0, grab.dy || 0) * 1.4));
        bx.sfx('punch', 0.35);
      }
    }
    grab = null;
    canvas.style.cursor = 'grab';
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => { dust.pointer = [9, 9]; last = null; });
  canvas.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); user.reset = false; user.vt = k === 'ArrowLeft' ? 0.045 : -0.045; }
    else if (k === 'ArrowUp' || k === 'ArrowDown') { e.preventDefault(); user.reset = false; user.vp = k === 'ArrowUp' ? 0.025 : -0.025; }
    else if (k === ' ' || k === 'Enter') {
      e.preventDefault();
      const front = ropes.filter(facing);
      const r = front[Math.floor(Math.random() * front.length)] || ropes[0], u = rand(0.3, 0.7);
      displace(r, u, 0.45, -0.18);
      twang(r, u);
      bx.sfx('punch', 0.35);
    }
  });

  /* Plakat neigt sich mit */
  poster.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || calm) return;
    const r = poster.getBoundingClientRect();
    posterHover = { x: clamp((e.clientX - r.left) / r.width, 0, 1) - 0.5, y: clamp((e.clientY - r.top) / r.height, 0, 1) - 0.5 };
  });
  poster.addEventListener('pointerleave', () => { posterHover = null; });
  let prx = 0;

  /* ---------- Glocke: Licht-Show ---------- */
  bell.addEventListener('click', () => {
    stopAuto(); userReset();
    bx.sfx('bell', 1.2);
    setTimeout(() => bx.sfx('bell', 0.8), 260);
    show = { t: 0, ripple: 0 };
    setPhase(null);
    root.classList.add('is-show');
    intro = 1;
    if (!calm) {
      dropConfetti();
      announce.animate([
        { opacity: 0, scale: '1.7' },
        { opacity: 1, scale: '1', offset: 0.14 },
        { opacity: 1, scale: '1.05', offset: 0.7 },
        { opacity: 0, scale: '.9' },
      ], { duration: 1900, easing: 'cubic-bezier(.2,.8,.2,1)' });
      bx.shake(stage, 12);
      poster.querySelector('.ringhero-screen').animate(
        [{ scale: '1', filter: 'brightness(1)' }, { scale: '1.045', filter: 'brightness(1.5)', offset: 0.18 }, { scale: '1', filter: 'brightness(1)' }],
        { duration: 900, easing: 'ease-out' },
      );
      // Im Handy-Layout soll der Ring während der Show ganz sichtbar sein
      const b = stage.getBoundingClientRect();
      if (narrow && b.top < 0) stage.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  });

  /* ---------- Schleife ---------- */
  function render(dt) {
    if (!W || !H) return;
    const look = LOOKS[show ? 'show' : phase || 'show'];
    const k = calm ? 60 : 2.6;
    for (const key of ['theta', 'phi', 'radius', 'keyI', 'redI', 'blueI', 'beamO', 'crowd', 'flash', 'tactic']) cur[key] = damp(cur[key], look[key], k, dt);
    for (const key of ['sky', 'ground', 'sun', 'key', 'beams']) cur[key] = cur[key].map((v, i) => damp(v, look[key][i], k, dt));

    if (intro < 1) intro = Math.min(1, intro + dt / 3.1);
    const p = ease.inOut(intro);

    if (user.reset) { user.theta = damp(user.theta, 0, 3, dt); user.phi = damp(user.phi, 0, 3, dt); }
    else if (!grab) {
      const decay = Math.exp(-5 * dt);
      user.vt *= decay; user.vp *= decay;
      user.theta += user.vt; user.phi += user.vp;
    }

    let orbitAdd = 0, punch = 1, sweepAmt = 0, strobeR = 0, strobeB = 0;
    if (show) {
      show.t += dt;
      const q = clamp(show.t / 4.2, 0, 1), env1 = Math.sin(Math.PI * q);
      if (!calm) {
        orbitAdd = TAU * ease.inOut(q);
        punch = 1 - 0.1 * env1 + 0.12 * Math.sin(Math.PI * clamp(q * 3, 0, 1));
        sweepAmt = Math.min(1, env1 * 1.8);
        // weiche Wechselpulse (unter 3 Hz)
        const s = Math.sin(show.t * Math.PI * 2.4);
        strobeR = Math.max(0, s) * env1 * 2.6; strobeB = Math.max(0, -s) * env1 * 2.6;
        // Welle läuft einmal rundum durch die Seile
        while (show.ripple < 16 && show.t > 0.1 + show.ripple * 0.085) {
          const r = ropes[show.ripple];
          displace(r, 0.5, 0.34, show.ripple % 2 ? 0.12 : -0.12);
          show.ripple++;
        }
      }
      if (q >= 1) { show = null; root.classList.remove('is-show'); setPhase('antreten'); }
    }

    const theta0 = Math.atan2(Math.sin(cur.theta), Math.cos(cur.theta));
    const sway = calm ? 0 : Math.sin(time * 0.16) * 0.13 * (phase === 'weiterlernen' ? 0.6 : 1);
    const theta = lerp(theta0 - 2.3, theta0 + user.theta + sway, p) + orbitAdd;
    const basePhi = cur.phi + (narrow ? 0.13 : 0);
    const phi = lerp(1.48, clamp(basePhi + user.phi, 0.09, 1.42), p);
    user.phi = clamp(user.phi, 0.09 - basePhi, 1.42 - basePhi);
    const radius = lerp(19, cur.radius, p) * fitScale * punch;
    const c = Math.cos(phi);
    cam.position = [Math.sin(theta) * c * radius, cam.target[1] + Math.sin(phi) * radius, Math.cos(theta) * c * radius];

    // Licht
    scene.sky = cur.sky; scene.ground = cur.ground; scene.sun.color = cur.sun;
    scene.fog.near = radius + 2; scene.fog.far = radius + 24;
    keyL.color = cur.key; keyL.intensity = cur.keyI;
    redL.intensity = cur.redI + strobeR; blueL.intensity = cur.blueI + strobeB;
    hitL.intensity = damp(hitL.intensity, 0, 4, dt);
    beamMat.opacity = Math.min(0.95, (cur.beamO + (show ? 0.14 : 0)) * p);
    writeBeams(cur.beams, show ? show.t * 2.1 : 0, sweepAmt);
    const clear = 1 - cur.tactic;           // Vogelperspektive: Traverse aus dem Bild nehmen
    halo.opacity = (0.2 + 0.1 * cur.beamO + (strobeR + strobeB) * 0.04) * clear;
    core.opacity = 0.95 * clear;
    rig.opacity = 0.45 * clear;
    lampMeshes.forEach((m) => { m.visible = cur.tactic < 0.35; });
    crowd.scale = stands.scale = [fitScale, fitScale, fitScale];
    stands.opacity = 0.15 * cur.crowd * p;
    crowd.opacity = Math.min(1, cur.crowd * p + (show ? 0.15 : 0));
    padMats.forEach((m, i) => { m.rim = 0.3 + (i === 0 ? strobeR : i === 1 ? strobeB : 0) * 0.5; });

    // Seile
    for (const r of ropes) {
      r.cool = Math.max(0, r.cool - dt);
      if (r.active) {
        if (!r.held) simulate(r, dt);
        writeRope(r);
      }
      if (r.glow > 0) {
        r.glow = Math.max(0, r.glow - dt * 1.4);
        r.mat.emissive = r.col.map((v) => v * (0.16 + 0.6 * r.glow));
      }
    }

    // Partikel
    if (!calm) {
      dust.time += dt * 0.32; dust.rotation[1] += dt * 0.025;
      crowd.time += dt * 1.6;
      conf.time += dt * 3;
    }
    if (conf.mix < 1 && (show || conf.opacity > 0.01)) conf.mix = Math.min(1, conf.mix + dt / 3.8);
    conf.opacity = show ? Math.min(1, show.t * 5) : damp(conf.opacity, 0, 1.4, dt);
    conf.visible = conf.opacity > 0.01;
    for (const f of flashes) {
      f.life -= dt * 7;
      const rate = calm ? 0 : cur.flash + (show ? 4 : 0);
      if (f.life <= 0 && Math.random() < dt * rate * 0.45) {
        const s = seat();
        f.position = V.scale(s, fitScale); f.life = 1;
      }
      f.opacity = Math.max(0, f.life) * p;
      f.visible = f.life > 0;
    }

    // Laufwege zeichnen sich auf
    const showTactic = cur.tactic > 0.02;
    if (!showTactic) tacticT = 0;
    else if (phase === 'weiterlernen') tacticT = calm ? 1 : Math.min(1, tacticT + dt / 2.2);
    const drawn = ease.inOut(tacticT);
    const step = Math.round(drawn * 400);
    for (const t of tactics) {
      t.mesh.visible = showTactic && step > 0;
      t.mat.opacity = cur.tactic * 0.95;
      if (step !== tacticN) { t.geo.indices = t.full.subarray(0, Math.floor((t.full.length / 6) * (step / 400)) * 6); t.geo.version++; }
    }
    tacticN = step;

    R.render(scene, cam);
  }

  const loop = (dt) => {
    time += dt;
    // Auto-Demo: Runden laufen, bis jemand selbst eingreift
    if (auto && !show) {
      if (!phase) { idleT += dt; if (idleT > 8) setPhase('vorbereiten'); }
      else {
        roundT += dt;
        const i = buttons.findIndex((b) => b.dataset.phase === phase);
        buttons[i].style.setProperty('--p', Math.min(1, roundT / ROUND_S).toFixed(3));
        if (roundT >= ROUND_S) setPhase(buttons[(i + 1) % buttons.length].dataset.phase);
      }
    }
    // Ab und zu federt ein Seil von selbst
    if (!calm && !grab) {
      idlePluck -= dt;
      if (idlePluck <= 0 && intro >= 1) {
        const front = ropes.filter(facing);
        const r = front[Math.floor(Math.random() * front.length)];
        if (r) strike(r, rand(0.25, 0.75), rand(4, 7.5), rand(-2.5, 2.5));
        idlePluck = rand(2.2, 4.5);
      }
    }
    render(dt);

    // Plakat folgt dem Blickwinkel
    if (!narrow) {
      const targetRy = posterHover ? posterHover.x * 13 : -9 + Math.sin(user.theta + (calm ? 0 : Math.sin(time * 0.16) * 0.35)) * 6;
      const targetRx = posterHover ? -posterHover.y * 9 : 0;
      const ry = damp(posterRy, targetRy, 5, dt), rx = damp(prx, targetRx, 5, dt);
      if (Math.abs(ry - posterRy) > 0.01 || Math.abs(rx - prx) > 0.01) {
        poster.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
        poster.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
        poster.style.setProperty('--mx', `${(50 - ry * 4.2).toFixed(1)}%`);
      }
      posterRy = ry; prx = rx;
    } else if (poster.style.getPropertyValue('--ry')) {
      poster.style.removeProperty('--ry'); poster.style.removeProperty('--rx');
    }
  };
  bx.loop(stage, loop);
  render(0.016);
}
