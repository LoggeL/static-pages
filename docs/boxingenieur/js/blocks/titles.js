/* Trophäen-Halle: stilisierte Meistergürtel, Pokal und Medaillen aus eigener Geometrie. */
import { createRenderer, Scene, Camera, Mesh, Group, Points, material, texture, plane, sphere, box, lathe, torus, tube, extrude, merge, transform, M, V } from '../lib/gl.js';

const TAU = Math.PI * 2;
const HALF = Math.PI / 2;

/* ---------- Geometrie ---------- */

/* Geschlossene Ringe nacheinander verbinden. Doppelte Ringe ergeben harte Kanten. */
function loft(rings, flat = false) {
  const rows = rings.length, n = rings[0].length;
  const P = [], N = [], I = [];
  const face = (a, b, c) => V.cross(V.sub(b, a), V.sub(c, a));
  const acc = flat ? null : rings.map((r) => r.map(() => [0, 0, 0]));
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < n; i++) {
    const k = (i + 1) % n;
    for (const tri of [[[j, i], [j, k], [j + 1, k]], [[j, i], [j + 1, k], [j + 1, i]]]) {
      const pts = tri.map(([y, x]) => rings[y][x]), f = face(...pts);
      if (flat) {
        if (V.len(f) < 1e-9) continue;
        const nn = V.norm(f), o = P.length / 3;
        for (const p of pts) { P.push(...p); N.push(...nn); }
        I.push(o, o + 1, o + 2);
      } else {
        for (const [y, x] of tri) { const s = acc[y][x]; s[0] += f[0]; s[1] += f[1]; s[2] += f[2]; }
        I.push(...tri.map(([y, x]) => y * n + x));
      }
    }
  }
  if (!flat) for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { P.push(...rings[j][i]); N.push(...V.norm(acc[j][i])); }
  return { positions: new Float32Array(P), normals: new Float32Array(N), uvs: new Float32Array((P.length / 3) * 2), indices: new Uint32Array(I), version: 0 };
}

const outline = (n, fn) => Array.from({ length: n }, (_, i) => fn((i / n) * TAU));
const circle = (r, n = 64) => outline(n, (a) => [Math.cos(a) * r, Math.sin(a) * r]);
const oval = (rx, ry, p = 2, n = 72) => outline(n, (a) => {
  const c = Math.cos(a), s = Math.sin(a);
  return [Math.sign(c) * Math.abs(c) ** (2 / p) * rx, Math.sign(s) * Math.abs(s) ** (2 / p) * ry];
});
const starShape = (r, inner, points = 5, turn = HALF) => outline(points * 2, (a) => {
  const i = Math.round((a / TAU) * points * 2), rr = i % 2 ? inner : r;
  return [Math.cos(a + turn) * rr, Math.sin(a + turn) * rr];
});

/* Relief: Umriss wird zur Mitte hin skaliert; profile = [[Skalierung, Höhe], ...] von außen nach innen. */
function relief(shape, profile, [cx, cy, cz] = [0, 0, 0], flat = false) {
  return loft(profile.map(([t, h]) => shape.map(([x, y]) => [cx + x * t, cy + y * t, cz + h])), flat);
}

/* Um eine senkrechte Achse nach hinten biegen (Gürtelrundung). */
function bend(g, R) {
  const P = g.positions, N = g.normals;
  for (let i = 0; i < P.length; i += 3) {
    const a = P[i] / R, s = Math.sin(a), c = Math.cos(a), r = R + P[i + 2], nx = N[i], nz = N[i + 2];
    P[i] = s * r; P[i + 2] = c * r - R;
    N[i] = nx * c + nz * s; N[i + 2] = -nx * s + nz * c;
  }
  return g;
}
const bendAt = ([x, y, z], R) => { const a = x / R, r = R + z; return [Math.sin(a) * r, y, Math.cos(a) * r - R]; };

const rotZ = (shape, a) => { const c = Math.cos(a), s = Math.sin(a); return shape.map(([x, y]) => [x * c - y * s, x * s + y * c]); };

/* ---------- Gemalte Gravuren ---------- */
const painters = [];
function painted(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d'), tex = texture(c);
  const draw = () => { x.clearRect(0, 0, w, h); x.textAlign = 'center'; x.textBaseline = 'middle'; paint(x, w, h); tex.update(); };
  draw();
  painters.push(draw);
  return tex;
}
function raised(x) {
  x.fillStyle = '#fff6d6';
  x.shadowColor = 'rgba(38,18,0,.95)'; x.shadowBlur = 9; x.shadowOffsetY = 5;
}
const font = (size, weight = 800) => `${weight} ${size}px Manrope, system-ui, sans-serif`;
function goldFill(x, y0, y1) {
  const g = x.createLinearGradient(0, y0, 0, y1);
  [[0, '#fff6d2'], [0.35, '#f5c65a'], [0.6, '#ffe7a4'], [1, '#d19a36']].forEach(([s, c]) => g.addColorStop(s, c));
  return g;
}
function arcText(x, text, cx, cy, r, center, dir, size) {
  x.font = font(size);
  const gap = size * 0.1, widths = [...text].map((ch) => x.measureText(ch).width + gap);
  let a = center - (dir * (widths.reduce((s, w) => s + w, 0) - gap)) / 2 / r;
  [...text].forEach((ch, i) => {
    const mid = a + (dir * (widths[i] - gap)) / 2 / r;
    x.save();
    x.translate(cx + Math.cos(mid) * r, cy + Math.sin(mid) * r);
    x.rotate(mid + (dir * Math.PI) / 2);
    x.fillText(ch, 0, 0);
    x.restore();
    a += (dir * widths[i]) / r;
  });
}

/* ---------- Materialien ---------- */
const metal = (col, extra = {}) => material({ color: col, metal: 0.78, shine: 60, spec: 1.15, rim: 0.3, rimColor: '#ffe3a1', ...extra });
const goldMat = () => metal('#ffc650', { emissive: '#140b00' });
const goldLight = () => metal('#ffe09a', { metal: 0.7, emissive: '#1c1203' });
const goldDeep = () => metal('#c48a2a', { metal: 0.85 });
const silverMat = () => metal('#e3e9ee', { rimColor: '#ffffff' });
const bronzeMat = () => metal('#d8854a', { rimColor: '#ffc49a' });
const enamel = (col = '#120d0a') => material({ color: col, spec: 0.55, shine: 90, rim: 0.32, rimColor: '#8a6a2c' });

/* ---------- Gürtel ---------- */
function makeBelt({ leather, leatherRim, plate = goldMat, plateLight = goldLight, plateDeep = goldDeep, field = '#130e0b', top, bottom, year, gems = ['#e0222c', '#2b6dff'], crowned = true, R = 3.1 }) {
  const g = new Group();
  const add = (geo, mat) => { const m = new Mesh(bend(geo, R), mat); g.add(m); return m; };
  const decal = (w, h, pos, tex) => add(transform(plane(w, h, 40, 6), { position: pos }), material({ map: tex, unlit: true, depthWrite: false }));
  const L = 3.12, D = 0.14, F = D / 2;
  const smooth = (t) => t * t * (3 - 2 * t);
  const half = (x) => { const a = Math.abs(x); return a < 1.15 ? 0.8 : a < 2.25 ? 0.8 - 0.3 * smooth((a - 1.15) / 1.1) : 0.5; };

  /* Leder */
  const section = (x, k = 1, kz = 1) => {
    const h = half(x) * k, b = 0.045;
    return [[h - b, F], [h * 0.5, F], [0, F], [-h * 0.5, F], [-(h - b), F], [-h, F - b], [-h, -F + b], [-(h - b), -F], [0, -F], [h - b, -F], [h, -F + b], [h, F - b]]
      .map(([y, z]) => [x, y, z * kz]);
  };
  const rings = [section(-L - 0.13, 0.02, 0), section(-L - 0.11, 0.62, 0.7), section(-L - 0.06, 0.9)];
  for (let i = 0; i <= 90; i++) rings.push(section(-L + (2 * L * i) / 90));
  rings.push(section(L + 0.06, 0.9), section(L + 0.11, 0.62, 0.7), section(L + 0.13, 0.02, 0));
  add(loft(rings), material({ color: leather, spec: 0.3, shine: 18, rim: 0.42, rimColor: leatherRim }));

  /* Goldkeder und Nähte */
  for (const s of [1, -1]) {
    add(tube(Array.from({ length: 91 }, (_, i) => { const x = -L + (2 * L * i) / 90; return [x, s * (half(x) - 0.04), F + 0.004]; }), 0.017, 6), plateDeep());
  }
  const stitches = [];
  for (let x = -L + 0.05; x < L; x += 0.115) {
    for (const s of [1, -1]) {
      const slope = (half(x + 0.05) - half(x - 0.05)) / 0.1;
      stitches.push(transform(box(0.062, 0.017, 0.012), { position: [x, s * (half(x) - 0.105), F + 0.004], rotation: [0, 0, Math.atan(slope * s)] }));
    }
  }
  add(merge(stitches), material({ color: '#e6c57c', spec: 0.2, emissive: '#1a1305' }));
  /* Rückseite: Nähte, Keder und Prägung – wer den Gürtel umdreht, findet sie */
  add(merge(stitches.map((s) => transform(s, { position: [0, 0, -D - 0.008] }))), material({ color: '#e6c57c', spec: 0.2, emissive: '#1a1305' }));
  for (const s of [1, -1]) {
    add(tube(Array.from({ length: 91 }, (_, i) => { const x = -L + (2 * L * i) / 90; return [x, s * (half(x) - 0.04), -F - 0.004]; }), 0.017, 6), plateDeep());
  }
  add(transform(plane(3, 0.75, 48, 4), { position: [0, 0, -F - 0.012], rotation: [0, Math.PI, 0] }), material({ map: painted(1200, 300, (c, w, h) => {
    c.fillStyle = goldFill(c, 40, h - 40);
    c.font = font(74); c.fillText('ENGINEERING MINDSET.', w / 2, h * 0.35, w - 60);
    c.fillText('FIGHTER’S HEART.', w / 2, h * 0.67, w - 60);
  }), unlit: true, depthWrite: false }));

  /* Druckknöpfe an den Enden */
  const studs = [];
  for (const x of [-2.93, -2.68, 2.68, 2.93]) for (const y of [-0.17, 0.17]) {
    studs.push(relief(circle(0.075, 24), [[1, 0], [0.95, 0.035], [0.7, 0.062], [0.35, 0.074], [0.001, 0.078]], [x, y, F]));
  }
  add(merge(studs), plate());

  /* Seitenplatten mit Handschuh-Emblem */
  for (const s of [-1, 1]) {
    const x = s * 1.78, shield = oval(0.44, 0.6, 3.2);
    add(relief(shield, [[1.02, 0], [1, 0.055], [1, 0.055], [0.95, 0.095], [0.88, 0.1], [0.83, 0.065]], [x, 0, F]), plate());
    add(relief(shield, [[0.83, 0.065], [0.55, 0.085], [0.001, 0.095]], [x, 0, F]), enamel(field));
    const part = (geo, position, scale, rz = 0) => transform(geo, { position: [x + position[0] * s, position[1], F + position[2]], rotation: [0, 0, rz * s], scale });
    add(merge([
      part(sphere(0.5, 24, 16), [0.02, 0.13, 0.09], [0.36, 0.36, 0.17]),
      part(sphere(0.5, 20, 12), [-0.14, 0.04, 0.12], [0.14, 0.24, 0.13], -0.5),
      part(box(1, 1, 1), [0.015, -0.11, 0.1], [0.25, 0.1, 0.07]),
    ]), plate());
    decal(0.62, 0.22, [x, -0.3, F + 0.11], painted(360, 128, (c, w, h) => {
      c.font = font(86); c.fillStyle = goldFill(c, 24, 104); c.fillText(year, w / 2, h / 2 + 4);
    }));
    /* kleine Rosetten */
    const sx = s * 2.4;
    add(relief(circle(0.21, 40), [[1, 0], [1, 0.035], [1, 0.035], [0.86, 0.06], [0.7, 0.04]], [sx, 0, F]), plate());
    add(relief(circle(0.21, 40), [[0.7, 0.04], [0.001, 0.058]], [sx, 0, F]), enamel(field));
    add(relief(starShape(0.13, 0.055), [[1, 0.055], [0.001, 0.11]], [sx, 0, F], true), plateLight());
  }

  /* Mittelplatte: Schild mit Zacken */
  const bump = (a, at, width, amount) => amount * Math.max(0, 1 - Math.abs(a - at) / width);
  const crest = outline(192, (a) => {
    const r = 1 + 0.022 * Math.cos(a * 24) + bump(a, HALF, 0.24, 0.13) + bump(a, HALF - 0.5, 0.2, 0.07) + bump(a, HALF + 0.5, 0.2, 0.07) + bump(a, 3 * HALF, 0.34, 0.09);
    return [Math.cos(a) * 1.21 * r, Math.sin(a) * 1.07 * r];
  });
  add(relief(crest, [[1.045, -0.01], [1.035, 0.045], [1.035, 0.045], [0.985, 0.05]], [0, 0, F]), plateDeep());
  add(relief(crest, [[1, 0.04], [1, 0.085], [1, 0.085], [0.965, 0.135], [0.925, 0.152], [0.885, 0.136], [0.855, 0.095]], [0, 0, F]), plate());
  add(relief(crest, [[0.855, 0.095], [0.7, 0.112], [0.45, 0.124], [0.2, 0.13], [0.001, 0.132]], [0, 0, F]), enamel(field));
  add(relief(circle(0.64, 96), [[1, 0.1], [0.97, 0.17], [0.93, 0.186], [0.88, 0.17], [0.85, 0.13]], [0, 0, F]), plate());
  add(relief(circle(0.55, 96), [[1, 0.12], [0.93, 0.165], [0.72, 0.198], [0.45, 0.22], [0.2, 0.23], [0.001, 0.232]], [0, 0, F]), plateDeep());
  add(relief(starShape(0.37, 0.155), [[1, 0.2], [1, 0.235], [1, 0.235], [0.001, 0.325]], [0, 0.015, F], true), plateLight());

  /* Lorbeer */
  const leaves = [];
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const a = -HALF + s * (0.22 + i * 0.27), tilt = a + s * (HALF - 0.5);
    const rad = 0.445 + (i % 2 ? 0.028 : -0.02);
    leaves.push(relief(rotZ(oval(0.078 - i * 0.003, 0.028, 2, 14), tilt), [[1, 0.2], [0.6, 0.235], [0.001, 0.248]], [Math.cos(a) * rad, Math.sin(a) * rad, F]));
  }
  add(merge(leaves), plateLight());

  /* Krone */
  if (crowned) {
    const crown = [[-0.3, 0], [0.3, 0], [0.37, 0.27], [0.19, 0.13], [0.11, 0.33], [0, 0.17], [-0.11, 0.33], [-0.19, 0.13], [-0.37, 0.27]];
    add(transform(extrude(crown, 0.06), { position: [0, 0.99, F + 0.17] }), plate());
    add(merge([[-0.37, 0.27], [-0.11, 0.33], [0.11, 0.33], [0.37, 0.27]].map(([x, y]) => transform(sphere(0.042, 14, 10), { position: [x, 0.99 + y, F + 0.17] }))), plateLight());
  }

  /* Schrift im Emailfeld */
  decal(2.1, 1.92, [0, 0, F + 0.138], painted(1050, 960, (c, w, h) => {
    const px = 500, cx = w / 2, cy = h / 2;
    c.fillStyle = goldFill(c, cy - 0.9 * px, cy - 0.6 * px);
    arcText(c, top, cx, cy, 0.752 * px, -HALF, 1, 0.135 * px);
    c.fillStyle = goldFill(c, cy + 0.6 * px, cy + 0.9 * px);
    arcText(c, bottom, cx, cy, 0.766 * px, HALF, -1, 0.135 * px);
  }));

  /* Edelsteine (facettiert) */
  const gemSpots = [0, 0.52, 2.62, Math.PI, 3.67, 4.22, 5.2, 5.76];
  const stones = [[], []], settings = [];
  const anchors = [];
  gemSpots.forEach((a, i) => {
    const r = 0.925 * (1 + 0.022 * Math.cos(a * 24));
    const p = [Math.cos(a) * 1.21 * r, Math.sin(a) * 1.07 * r, F + 0.15];
    settings.push(relief(circle(0.082, 20), [[1, -0.02], [0.92, 0.025], [0.7, 0.012]], p));
    stones[i % 2].push(relief(circle(0.062, 8), [[1, 0.005], [0.62, 0.055], [0.001, 0.068]], p, true));
    anchors.push({ p: bendAt([p[0], p[1], p[2] + 0.08], R), n: [Math.sin(p[0] / R), 0, Math.cos(p[0] / R)] });
  });
  add(merge(settings), plateLight());
  stones.forEach((list, i) => add(merge(list), material({ color: gems[i], spec: 1.6, shine: 120, rim: 0.7, rimColor: '#ffffff', emissive: i ? '#06122e' : '#2a0305' })));
  for (const [x, y] of [...(crowned ? [[0, 1.2], [-0.37, 1.27], [0.37, 1.27]] : [[0, 1.05]]), [-1.78, 0.55], [1.78, 0.55], [-2.4, 0.18], [2.4, 0.18], [0.3, 0.15], [-0.75, -0.65]]) {
    anchors.push({ p: bendAt([x, y, F + 0.25], R), n: [Math.sin(x / R), 0, Math.cos(x / R)] });
  }
  g.anchors = anchors;
  return g;
}

/* ---------- Pokal ---------- */
function makeCup() {
  const g = new Group();
  const add = (geo, mat) => { const m = new Mesh(geo, mat); g.add(m); return m; };
  add(lathe([[0, -1.02], [0.58, -1.02], [0.6, -0.97], [0.56, -0.92], [0.56, -0.92], [0.44, -0.87], [0.26, -0.82], [0.15, -0.72], [0.1, -0.58], [0.085, -0.42], [0.11, -0.34],
    [0.19, -0.28], [0.19, -0.23], [0.11, -0.18], [0.09, -0.1], [0.14, -0.05], [0.36, 0.03], [0.55, 0.19], [0.675, 0.41], [0.748, 0.65], [0.79, 0.9], [0.83, 1.1], [0.915, 1.17],
    [0.93, 1.21], [0.9, 1.235], [0.84, 1.22], [0.77, 1.12], [0.73, 0.9], [0.66, 0.6], [0.52, 0.33], [0.3, 0.17], [0, 0.12]], 64), goldMat());
  for (const [y, r] of [[1.1, 0.838], [0.03, 0.375], [-0.92, 0.565]]) add(transform(torus(r, 0.022, 64, 8), { position: [0, y, 0], rotation: [HALF, 0, 0] }), goldLight());
  const bez = (p0, p1, p2, p3, t) => { const u = 1 - t; return [0, 1, 2].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]); };
  for (const s of [-1, 1]) {
    const pts = Array.from({ length: 33 }, (_, i) => bez([0.78 * s, 1.0, 0], [1.55 * s, 1.2, 0], [1.42 * s, 0.25, 0], [0.53 * s, 0.17, 0], i / 32));
    add(tube(pts, 0.062, 14), goldMat());
    add(transform(sphere(0.095, 20, 14), { position: [0.8 * s, 1.0, 0] }), goldLight());
  }
  add(relief(starShape(0.17, 0.072), [[1, 0], [0.001, 0.075]], [0, 0.27, 0.635], true), goldLight());
  /* Gravurband auf dem Kelch */
  const arc = 2.3;
  const band = transform(lathe([[0.716, 0.52], [0.754, 0.65], [0.779, 0.82]], 48, arc), { rotation: [0, 3 * HALF - arc / 2, 0] });
  add(band, material({ map: painted(1024, 184, (c, w, h) => {
    raised(c); c.font = font(86); c.fillText('WAKO WORLD CUP', w / 2, h / 2, w - 180);
    c.shadowColor = 'transparent';
  }), unlit: true, depthWrite: false }));
  /* Sockel mit Schild */
  add(lathe([[0, -1.45], [0.9, -1.45], [0.9, -1.45], [0.9, -1.36], [0.9, -1.36], [0.84, -1.33], [0.84, -1.33], [0.8, -1.09], [0.8, -1.09], [0.72, -1.02], [0.72, -1.02], [0, -1.02]], 72), enamel('#17100b'));
  add(transform(torus(0.842, 0.024, 72, 8), { position: [0, -1.33, 0], rotation: [HALF, 0, 0] }), goldDeep());
  add(transform(torus(0.805, 0.018, 72, 8), { position: [0, -1.09, 0], rotation: [HALF, 0, 0] }), goldDeep());
  add(transform(box(1.34, 0.34, 0.08), { position: [0, -1.22, 0.86] }), goldDeep());
  add(transform(plane(1.29, 0.3), { position: [0, -1.22, 0.903] }), material({ map: painted(1032, 240, (c, w, h) => {
    c.fillStyle = goldFill(c, 0, h); c.fillRect(0, 0, w, h);
    c.strokeStyle = '#6b470c'; c.lineWidth = 6; c.strokeRect(14, 14, w - 28, h - 28);
    c.fillStyle = '#241501';
    c.font = font(86); c.fillText('AUSTRIAN CLASSICS', w / 2, h * 0.37, w - 70);
    c.font = font(66); c.fillText('INNSBRUCK · 2023', w / 2, h * 0.73, w - 70);
  }), unlit: true, depthWrite: false }));

  g.anchors = [[0.55, 1.2, 0.72], [-0.6, 1.2, 0.68], [0, 1.23, 0.93], [1.25, 0.8, 0.08], [-1.25, 0.8, 0.08], [-0.35, 0.55, 0.72], [0.1, -0.24, 0.2], [0.45, -0.98, 0.45], [0, 0.3, 0.72]]
    .map((p) => ({ p, n: V.norm([p[0], 0, p[2] + 0.3]) }));
  g.base = -1.45;
  return g;
}

/* ---------- Medaillen ---------- */
function makeMedals() {
  const g = new Group();
  const bar = transform(lathe([[0, -2.35], [0.05, -2.35], [0.05, 2.35], [0, 2.35]], 20), { rotation: [0, 0, HALF] });
  g.add(new Mesh(transform(bar, { position: [0, 1.36, 0] }), goldDeep()));
  g.add(new Mesh(merge([-2.4, 2.4].map((x) => transform(sphere(0.13, 24, 16), { position: [x, 1.36, 0] }))), goldMat()));
  const de = ['#2a2522', '#d0281f', '#f2bc36'], eu = ['#1d4fb8', '#eef2ff', '#1d4fb8'];
  const list = [
    { x: -1.74, y: -1.68, r: 0.55, mat: goldMat, ribbon: de, over: 'DEUTSCHER MEISTER', year: '2018' },
    { x: -0.58, y: -1.88, r: 0.55, mat: goldMat, ribbon: de, over: 'DEUTSCHER MEISTER', year: '2019' },
    { x: 0.58, y: -1.6, r: 0.51, mat: bronzeMat, ribbon: eu, over: 'EUSA · BRONZE', year: '2019' },
    { x: 1.74, y: -1.8, r: 0.55, mat: goldMat, ribbon: de, over: 'DEUTSCHER MEISTER', year: '2021' },
  ];
  const swings = [];
  g.anchors = [];
  list.forEach((m, i) => {
    const pivot = new Group();
    pivot.position = [m.x, 1.34, i % 2 ? -0.06 : 0.06];
    g.add(pivot);
    const add = (geo, mat) => pivot.add(new Mesh(geo, mat));
    const end = m.y + m.r + 0.08;
    /* Band: zwei schräge Bahnen in drei Farben */
    for (const s of [-1, 1]) m.ribbon.forEach((col, k) => {
      const w = 0.095, off = (k - 1) * w;
      const quad = [[s * 0.27 + off - w / 2, 0], [off * 0.45 + s * 0.02 - w * 0.23, end], [off * 0.45 + s * 0.02 + w * 0.23, end], [s * 0.27 + off + w / 2, 0]];
      add(transform(extrude(quad, 0.022), { position: [0, 0, s * 0.02] }), material({ color: col, spec: 0.25, shine: 20, rim: 0.2, rimColor: '#ffe7b0' }));
    });
    add(transform(box(0.66, 0.11, 0.13), { position: [0, 0, 0] }), m.mat());
    add(transform(torus(0.085, 0.028, 32, 10), { position: [0, m.y + m.r + 0.04, 0] }), m.mat());
    const disc = circle(m.r, 80);
    add(relief(disc, [[0.001, -0.055], [1, -0.055], [1, -0.055], [1, 0.035], [1, 0.035], [0.955, 0.082], [0.9, 0.086], [0.855, 0.045]], [0, m.y, 0]), m.mat());
    add(relief(disc, [[0.855, 0.045], [0.6, 0.066], [0.3, 0.078], [0.001, 0.082]], [0, m.y, 0]), m.mat());
    add(relief(starShape(0.15 * (m.r / 0.53), 0.064 * (m.r / 0.53)), [[1, 0.075], [0.001, 0.14]], [0, m.y + m.r * 0.42, 0], true), m.mat());
    const beads = [];
    for (let k = 0; k < 36; k++) { const a = (k / 36) * TAU; beads.push(transform(sphere(0.017, 8, 6), { position: [Math.cos(a) * m.r * 0.79, m.y + Math.sin(a) * m.r * 0.79, 0.06] })); }
    add(merge(beads), m.mat());
    add(transform(plane(m.r * 1.7, m.r * 1.7, 2, 2), { position: [0, m.y, 0.095] }), material({ map: painted(600, 600, (c, w) => {
      raised(c);
      c.font = font(162); c.fillText(m.year, w / 2, w * 0.515);
      arcText(c, m.over, w / 2, w / 2, w * 0.375, HALF, -1, 43);
      c.shadowColor = 'transparent';
    }), unlit: true, depthWrite: false }));
    swings.push({ pivot, a: 0, v: 0, phase: i * 1.7, len: -m.y });
    g.anchors.push({ p: [m.x + 0.2, 1.34 + m.y + m.r * 0.7, 0.16], n: [0, 0, 1] }, { p: [m.x - 0.3, 1.34 + m.y - m.r * 0.5, 0.16], n: [0, 0, 1] });
  });
  g.swings = swings;
  return g;
}

/* ---------- Funkeln ---------- */
function starTexture() {
  return painted(128, 128, (c) => {
    const glow = c.createRadialGradient(64, 64, 0, 64, 64, 30);
    glow.addColorStop(0, 'rgba(255,255,255,1)'); glow.addColorStop(0.25, 'rgba(255,236,180,.8)'); glow.addColorStop(1, 'rgba(255,200,90,0)');
    c.fillStyle = glow; c.fillRect(0, 0, 128, 128);
    for (const [w, h] of [[62, 2.4], [2.4, 62]]) {
      c.beginPath(); c.moveTo(64 - w, 64); c.quadraticCurveTo(64, 64 - h, 64 + w, 64); c.quadraticCurveTo(64, 64 + h, 64 - w, 64);
      if (h > w) { c.beginPath(); c.moveTo(64, 64 - h); c.quadraticCurveTo(64 + w, 64, 64, 64 + h); c.quadraticCurveTo(64 - w, 64, 64, 64 - h); }
      c.fillStyle = '#fff6dc'; c.fill();
    }
  });
}

/* ---------- Szene ---------- */
function createHall(canvas, bx) {
  const R = createRenderer(canvas, { maxDpr: bx.env.coarse ? 1.75 : 2 });
  if (!R) return null;
  const scene = new Scene({
    sky: '#ffe2a6', ground: '#2a1906',
    sun: { dir: [-0.4, 0.55, 0.75], color: '#fff0d0' },
    lights: [
      { position: [2, 1.6, 2.8], color: '#ffd488', range: 9, intensity: 0.85 },
      { position: [-3.6, -0.3, 1.4], color: '#ff7a32', range: 7.5, intensity: 0.65 },
      { position: [3.4, 2.2, 0.4], color: '#cfe4ff', range: 8, intensity: 0.7 },
      { position: [0, 3, -1.5], color: '#ffeab8', range: 8, intensity: 0.8 },
    ],
  });
  const camera = new Camera({ fov: 30, position: [0, 0.9, 8], target: [0, -0.12, 0] });

  /* Podest */
  const plinth = new Group();
  plinth.position = [0, -1.62, 0];
  plinth.scale = [0.94, 0.72, 0.94];
  plinth.add(
    new Mesh(lathe([[0, -0.5], [1.86, -0.5], [1.86, -0.5], [1.86, -0.4], [1.86, -0.4], [1.72, -0.34], [1.72, -0.34], [1.66, -0.09], [1.66, -0.09], [1.56, 0], [1.56, 0], [0, 0]], 96), material({ color: '#1c130a', spec: 0.6, shine: 50, rim: 0.3, rimColor: '#f4c55c' })),
    new Mesh(transform(torus(1.62, 0.028, 128, 8), { position: [0, -0.03, 0], rotation: [HALF, 0, 0] }), metal('#ffc650', { emissive: '#2a1a02' })),
    new Mesh(transform(torus(1.8, 0.018, 128, 8), { position: [0, -0.37, 0], rotation: [HALF, 0, 0] }), goldDeep()),
  );
  scene.add(plinth);

  /* Goldstaub im Lichtkegel */
  const count = bx.env.coarse ? 130 : 320;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const y = bx.rand(-1.6, 3.2), spread = 1.2 + (3.2 - y) * 0.6, a = bx.rand(0, TAU), r = Math.sqrt(Math.random()) * spread;
    pos.set([Math.cos(a) * r, y, Math.sin(a) * r * 0.55 - 0.4], i * 3);
  }
  const dust = new Points({ positions: pos, color: '#ffd27a', size: 0.032, opacity: 0.6 });
  dust.burst = 0; dust.jitter = 0.09; dust.force = 0;
  scene.add(dust);

  /* Objekte: eines je Station */
  const wrap = (model, y = 0) => { const w = new Group(); model.position[1] += y; w.add(model); w.model = model; w.visible = false; scene.add(w); return w; };
  const double = () => {
    const a = makeBelt({ leather: '#17110d', leatherRim: '#c9953e', top: 'DEUTSCHER MEISTER', bottom: 'ISKA · 2025', year: '2025', gems: ['#e0222c', '#f4f7ff'], crowned: false });
    const b = makeBelt({ leather: '#5c100e', leatherRim: '#ff7357', top: 'DEUTSCHER MEISTER', bottom: 'WKN · 2025', year: '2025', gems: ['#2b6dff', '#f4f7ff'], crowned: false });
    a.scale = [0.68, 0.68, 0.68]; b.scale = [0.68, 0.68, 0.68];
    a.position = [-0.14, 0.76, -0.3]; a.rotation = [0, 0, 0.035];
    b.position = [0.14, -0.72, 0.3]; b.rotation = [0, 0, -0.035];
    const g = new Group();
    g.add(a, b);
    g.parts = [a, b];
    g.anchors = g.parts.flatMap((node) => node.anchors.map((spot) => ({ ...spot, node })));
    return g;
  };
  const builders = {
    belt: () => wrap(makeBelt({ leather: '#1a120c', leatherRim: '#d9a24a', top: 'EUROPAMEISTER', bottom: 'WKA · PROFI · 2026', year: '2026' }), 0.06),
    double: () => wrap(double()),
    silver: () => wrap(makeBelt({ leather: '#6d1210', leatherRim: '#ff8266', plate: silverMat, plateLight: () => metal('#f4f8fb', { metal: 0.66, emissive: '#111317' }), plateDeep: () => metal('#a9b4bd', { metal: 0.85 }), field: '#0e1420', top: 'EUROPAMEISTER', bottom: 'WKN · AMATEUR · 2024', year: '2024', gems: ['#ff3a3a', '#35a4ff'] }), 0.06),
    cup: () => wrap(makeCup(), -0.17),
    medals: () => wrap(makeMedals(), 0.02),
  };
  const built = {};
  const get = (key) => (built[key] ||= builders[key]());

  /* Funkeln */
  const star = starTexture();
  const sparkles = Array.from({ length: bx.env.coarse ? 4 : 7 }, (_, i) => {
    const m = new Mesh(plane(1, 1), material({ map: star, unlit: true, additive: true, depthTest: false, opacity: 0.99 }));
    m.visible = false;
    scene.add(m);
    return { m, t: -i * 0.23, life: 0.9, anchor: null, size: 0.5 };
  });

  return { R, scene, camera, plinth, dust, get, sparkles };
}

/* ---------- Block ---------- */
export default function (root, bx) {
  const { env, clamp, damp, rand, ease } = bx;
  const stage = bx.$('.titles-stage', root), view = bx.$('.titles-view', root), canvas = bx.$('.titles-canvas', root);
  const buttons = bx.$$('.titles-year', root);
  const ghost = bx.$('.titles-ghost', root), wave = bx.$('.titles-wave', root), plaque = bx.$('.titles-plaque', root);
  const plaqueYear = bx.$('.titles-plaque-year', root), plaqueTitle = bx.$('.titles-plaque-title', root), plaqueText = bx.$('.titles-plaque-text', root);
  const names = { belt: 'Meistergürtel 2026', double: 'zwei Meistergürtel 2025', silver: 'Meistergürtel 2024', cup: 'Pokal 2023', medals: 'vier Medaillen 2018 bis 2021' };

  let hall = null;
  try { hall = createHall(canvas, bx); } catch (err) { console.warn('titles: 3D nicht verfügbar', err); }

  let current = 'belt', next = null, phase = 'in', phaseT = 0;
  if (hall) {
    view.classList.add('is-3d');
    hall.get(current);
    document.fonts?.load('800 80px Manrope').then(() => painters.forEach((draw) => draw())).catch(() => {});
    /* übrige Objekte in Leerlaufpausen vorbauen */
    const rest = ['double', 'silver', 'cup', 'medals'];
    const later = window.requestIdleCallback || ((f) => setTimeout(f, 120));
    const build = () => { const k = rest.shift(); if (!k) return; hall.get(k); later(build); };
    later(build);
  }

  /* ----- Konfetti ----- */
  const sheet = bx.fit(bx.$('.titles-confetti', root));
  let bits = [];
  const palettes = {
    belt: ['#ffd76a', '#fff3c4', '#e0a232', '#ff5141', '#ffffff'],
    double: ['#ffd76a', '#22201f', '#e0332a', '#fff3c4', '#e0a232'],
    silver: ['#eef3f8', '#b9c6d3', '#ff5141', '#63e3ff', '#ffffff'],
    cup: ['#ffd76a', '#fff3c4', '#e0a232', '#c2f970', '#ffffff'],
    medals: ['#ffd76a', '#d8854a', '#e0332a', '#fff3c4', '#e0a232'],
  };
  const confetti = (colors) => {
    if (env.reducedMotion || !sheet.w) return;
    const { w, h } = sheet, count = w < 600 ? 90 : 190;
    for (let i = 0; i < count; i++) {
      const left = i % 2 === 0;
      bits.push({
        x: left ? -8 : w + 8, y: h * rand(0.55, 0.85), vx: (left ? 1 : -1) * rand(0.1, 0.95) * w * 1.05, vy: -rand(0.45, 1.55) * h * 1.25,
        r: rand(0, TAU), vr: rand(-9, 9), f: rand(0, TAU), vf: rand(6, 15), w: rand(6, 12), h: rand(3, 6.5), c: colors[i % colors.length], t: 0, life: rand(1.5, 2.7),
      });
    }
    bits = bits.slice(-420);
  };
  let dirty = false;
  const drawConfetti = (dt) => {
    if (!bits.length && !dirty) return;
    const { ctx, w, h } = sheet;
    ctx.clearRect(0, 0, w, h);
    const drag = Math.exp(-1.9 * dt);
    bits = bits.filter((b) => (b.t += dt) < b.life);
    for (const b of bits) {
      b.vx *= drag; b.vy = b.vy * drag + 560 * dt;
      b.x += b.vx * dt + Math.sin(b.f) * 0.6; b.y += b.vy * dt; b.r += b.vr * dt; b.f += b.vf * dt;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (b.life - b.t) * 2);
      ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.scale(1, Math.cos(b.f));
      ctx.fillStyle = b.c; ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      ctx.restore();
    }
    dirty = bits.length > 0;
  };

  /* ----- Drehen & Kippen ----- */
  let yaw = 0, pitch = 0, vyaw = 0, dragging = false, travel = 0, lastMove = 0, lastInput = -10, now = 0, idle = 1, kick = 0;
  const hover = { x: 0, y: 0, tx: 0, ty: 0 };
  const touched = () => { lastInput = now; };
  bx.drag(view, {
    start: () => { dragging = true; travel = 0; vyaw = 0; lastMove = performance.now(); view.classList.add('is-dragging'); touched(); },
    move: (s) => {
      const t = performance.now(), dt = Math.max(8, t - lastMove) / 1000;
      lastMove = t;
      travel += Math.abs(s.dx) + Math.abs(s.dy);
      yaw += s.dx * 0.0095;
      vyaw = clamp((s.dx * 0.0095) / dt, -14, 14);
      if (s.event.pointerType === 'mouse') pitch = clamp(pitch + s.dy * 0.007, -0.75, 0.75);
      kick = clamp(kick - s.dx * 0.004, -2.5, 2.5);
      touched();
    },
    end: (s) => {
      dragging = false;
      view.classList.remove('is-dragging');
      if (performance.now() - lastMove > 90) vyaw = 0;
      if (travel < 7 && s.event.type === 'pointerup') spin(s.event.clientX, s.event.clientY);
      touched();
    },
  });
  view.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = view.getBoundingClientRect();
    if (!r.width) return;
    hover.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
    hover.ty = ((e.clientY - r.top) / r.height) * 2 - 1;
  });
  view.addEventListener('pointerleave', () => { hover.tx = hover.ty = 0; });
  view.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight') vyaw += k === 'ArrowLeft' ? -2.6 : 2.6;
    else if (k === 'ArrowUp' || k === 'ArrowDown') pitch = clamp(pitch + (k === 'ArrowUp' ? -0.18 : 0.18), -0.75, 0.75);
    else if (k === 'Enter' || k === ' ') { const r = view.getBoundingClientRect(); spin(r.left + r.width / 2, r.top + r.height / 2); }
    else return;
    e.preventDefault();
    touched();
  });
  function spin(x, y) {
    vyaw = env.reducedMotion ? 0 : 13.5;
    kick += 1.4;
    bx.sfx('whoosh', 0.7);
    bx.burst(x, y, { color: '#ffd76a', count: 26, power: 0.85 });
    touched();
  }

  /* ----- Stationen ----- */
  const ring = () => {
    if (env.reducedMotion) return;
    wave.animate([{ transform: 'scale(.25)', opacity: 0.85 }, { transform: 'scale(2.6)', opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.15,.7,.3,1)' });
  };
  function select(button) {
    const key = button.dataset.object;
    const r = button.getBoundingClientRect();
    bx.burst(r.left + r.width / 2, r.top + 14, { color: '#ffd76a', count: 18, power: 0.7 });
    const active = next || current;
    if (key === active) { const s = stage.getBoundingClientRect(); spin(s.left + s.width / 2, s.top + s.height * 0.45); confetti(palettes[key]); return; }

    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    const year = bx.$('.titles-num', button).textContent;
    plaqueYear.textContent = year;
    plaqueTitle.textContent = bx.$('.titles-short', button).textContent;
    plaqueText.textContent = button.parentElement.querySelector('.titles-detail').textContent;
    ghost.textContent = year;
    ghost.classList.toggle('is-long', year.length > 4);
    view.setAttribute('aria-label', `Trophäe: ${names[key]}. Mit den Pfeiltasten drehen und kippen.`);

    if (!env.reducedMotion) {
      plaque.animate([{ opacity: 0, translate: '-18px 0' }, { opacity: 1, translate: '0 0' }], { duration: 450, easing: 'cubic-bezier(.2,.8,.2,1)' });
      ghost.animate([{ opacity: 0, scale: '1.18' }, { opacity: 1, scale: '1' }], { duration: 600, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    bx.sfx('bell', 1.3);
    ring();
    bx.shake(stage, 5);
    vyaw = 0; pitch = 0;
    lastInput = -10;

    if (!hall || env.reducedMotion) {
      if (hall) { hall.get(current).visible = false; hall.get(key); }
      current = key; next = null; phase = null; yaw = 0;
    } else {
      next = key;
      if (phase !== 'out') { phase = 'out'; phaseT = 0; }
    }
    confetti(palettes[key]);
  }
  buttons.forEach((button, i) => {
    button.addEventListener('click', () => select(button));
    button.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const b = buttons[(i + d + buttons.length) % buttons.length];
      b.focus(); select(b);
    });
  });

  /* ----- Begrüßung, sobald die Bühne wirklich im Bild ist ----- */
  const welcome = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting || entry.intersectionRatio < 0.6) return;
    welcome.disconnect();
    requestAnimationFrame(() => { confetti(palettes[current]); ring(); });
  }, { threshold: 0.6 });
  welcome.observe(stage);

  /* ----- Schleife ----- */
  const size = { w: 0, h: 0, reserve: 0 };
  new ResizeObserver(([entry]) => {
    size.w = entry.contentRect.width; size.h = entry.contentRect.height;
    size.reserve = parseFloat(getComputedStyle(view).getPropertyValue('--reserve')) || 0; // Platz unten für Boden und Schild
  }).observe(view);
  bx.loop(stage, (dt, t) => {
    now = t;
    drawConfetti(dt);
    if (!hall || !size.w) return;
    const { R, scene, camera, plinth, dust } = hall;

    /* Kamera passend zum Seitenverhältnis */
    const free = Math.max(1, size.h - size.reserve), aspect = size.w / free;
    const tan = Math.tan((camera.fov * Math.PI) / 360), narrow = aspect < 1.5;
    const fit = Math.max((narrow ? 1.92 : 2) / tan, (narrow ? 2.6 : 3.1) / (tan * aspect));
    const dist = (fit * size.h) / free, aim = -0.2 - fit * tan * (size.reserve / free);
    camera.target = [0, aim, 0];
    camera.position = [0, aim + dist * 0.14, dist];

    /* Wechsel-Animation */
    let scale = 1, extra = 0, lift = 0;
    if (phase === 'out') {
      phaseT += dt / 0.22;
      const k = Math.min(1, phaseT);
      scale = 1 - 0.55 * k * k; extra = 2.2 * k * k; lift = -0.25 * k;
      if (phaseT >= 1) { hall.get(current).visible = false; current = next; next = null; phase = 'in'; phaseT = 0; yaw = 0; kick += 2; }
    }
    if (phase === 'in') {
      phaseT += dt / 0.9;
      const k = Math.min(1, phaseT), o = ease.out(k);
      if (env.reducedMotion) phaseT = 1;
      else { scale = 0.45 + 0.55 * ease.back(k); extra = -(1 - o) * 4.4; lift = (1 - o) * 0.55; }
      if (phaseT >= 1) phase = null;
    }

    if (!dragging) {
      yaw += vyaw * dt;
      vyaw *= Math.exp(-2.3 * dt);
      if (Math.abs(vyaw) < 1.4 && t - lastInput > 1.6) { yaw = damp(yaw, Math.round(yaw / TAU) * TAU, 2.2, dt); pitch = damp(pitch, 0, 2.2, dt); }
    }
    idle = damp(idle, !dragging && t - lastInput > 2 && !env.reducedMotion ? 1 : 0, 1.4, dt);
    hover.x = damp(hover.x, env.reducedMotion || dragging ? 0 : hover.tx, 5, dt);
    hover.y = damp(hover.y, env.reducedMotion || dragging ? 0 : hover.ty, 5, dt);

    const obj = hall.get(current);
    obj.visible = true;
    obj.scale = [scale, scale, scale];
    obj.position = [0, lift + (env.reducedMotion ? 0 : Math.sin(t * 1.1) * 0.025), 0];
    obj.rotation = [pitch + hover.y * 0.16 + Math.sin(t * 0.41) * 0.07 * idle, yaw + extra + hover.x * 0.26 + Math.sin(t * 0.52) * 0.4 * idle, 0];

    const model = obj.model;
    if (model.parts) model.parts.forEach((p, i) => { p.rotation[1] = env.reducedMotion ? 0 : Math.sin(t * 0.8 + i * 2.4) * 0.07; });
    if (model.swings) for (const s of model.swings) {
      s.v += (-s.a * 16 / s.len - s.v * 0.9 + kick * 1.6) * dt;
      s.a = clamp(s.a + s.v * dt, -0.32, 0.32);
      s.pivot.rotation[2] = s.a + (env.reducedMotion ? 0 : Math.sin(t * 1.3 + s.phase) * 0.028);
    }
    kick *= Math.exp(-7 * dt);

    plinth.rotation[1] = yaw * 0.25;
    scene.lights[0].position = env.reducedMotion ? [2, 1.6, 2.8] : [Math.sin(t * 0.75) * 3.6, 1.3 + Math.sin(t * 0.5) * 0.8, 2.6];
    dust.time = env.reducedMotion ? 0 : t * 0.7;
    dust.rotation[1] = env.reducedMotion ? 0 : Math.sin(t * 0.08) * 0.5;

    /* Funkeln an Edelsteinen und Kanten */
    const anchors = model.anchors;
    for (const s of hall.sparkles) {
      s.t += env.reducedMotion ? 0 : dt;
      if (s.t >= s.life || (s.anchor && s.owner !== current)) {
        s.t = -rand(0.05, 0.9); s.anchor = null;
      }
      if (s.t >= 0 && !s.anchor) { s.anchor = anchors[(Math.random() * anchors.length) | 0]; s.owner = current; s.life = rand(0.55, 1.1); s.size = rand(0.32, 0.7); }
      s.m.visible = false;
      if (!s.anchor || s.t < 0 || phase) continue;
      const world = (s.anchor.node || model).world;
      const n = V.norm(M.dir(world, s.anchor.n));
      if (n[2] < 0.35) continue;
      const p = M.point(world, s.anchor.p), k = Math.sin((s.t / s.life) * Math.PI), size = s.size * k;
      s.m.visible = true;
      s.m.position = [p[0], p[1], p[2] + 0.12];
      s.m.scale = [size, size, size];
      s.m.rotation = [0, 0, s.t * 0.7];
      s.m.material.opacity = Math.min(0.99, k * n[2]);
    }

    R.render(scene, camera);
  });
}
