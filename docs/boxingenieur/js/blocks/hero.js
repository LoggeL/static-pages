/* Hero: ein Partikelfeld, drei Formen (Anlage, neuronales Netz, Boxhandschuh).
   Ingenieur/Entwickler: Infopunkte an der Figur. Kämpfer: jeder Klick ins Feld ist ein Schlag. */
import { createRenderer, Scene, Camera, Points, M } from '../lib/gl.js';

const MODES = ['eng', 'dev', 'fight'];
const HEX = { eng: '#c2f970', dev: '#63e3ff', fight: '#ff5141' };
const RGB = { eng: [0.7, 0.96, 0.36], dev: [0.27, 0.82, 1], fight: [1, 0.22, 0.17] };
const CYCLE = 8;
const FOV = 32;
const TAN = Math.tan((FOV * Math.PI) / 360);
const TAU = Math.PI * 2;

/* ---------- Formen (Koordinaten etwa -1..1, y nach oben, z nach vorn) ---------- */
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const unit = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const LIGHT = unit(-0.55, 0.55, 0.62);
const HALF = unit(LIGHT[0], LIGHT[1], LIGHT[2] + 1);
const shade = (n) => 0.14 + 0.66 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) + 0.6 * Math.pow(1 - Math.abs(n[2]), 3);
const at = (p) => [p[0], p[1], p[2] || 0];

/* Sammelt gewichtete Bausteine. Jeder liefert [x, y, z, Helligkeit, Weißanteil]. */
function sketch(R) {
  const parts = [];
  const add = (w, fn, fill = false) => parts.push({ w, fn, fill });
  const jit = (t) => (R() + R() - 1) * t;
  const line = (a, b, { i = 1, k = 1, t = 0.0035, white = 0 } = {}) => {
    const A = at(a), B = at(b);
    add(Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) * k, () => {
      const u = R();
      return [A[0] + (B[0] - A[0]) * u + jit(t), A[1] + (B[1] - A[1]) * u + jit(t), A[2] + (B[2] - A[2]) * u + jit(t), i, white];
    });
  };
  const path = (pts, o) => { for (let n = 1; n < pts.length; n++) line(pts[n - 1], pts[n], o); };
  /* Ellipsenbogen; plane 'xy' steht zur Kamera, 'xz' liegt waagerecht (Rückseite gedimmt) */
  const ring = (c, rx, ry, { plane = 'xy', from = 0, to = TAU, i = 1, k = 1, back = 0.3, t = 0.0028, white = 0 } = {}) => {
    const [x, y, z] = at(c);
    add((to - from) * ((rx + ry) / 2) * k, () => {
      const a = from + (to - from) * R(), cs = Math.cos(a), sn = Math.sin(a);
      return plane === 'xz'
        ? [x + cs * rx + jit(t), y + jit(t), z + sn * ry, sn < 0 ? i * back : i, white]
        : [x + cs * rx + jit(t), y + sn * ry + jit(t), z + jit(t), i, white];
    });
  };
  const surf = (w, fn) => add(w, () => fn(R), true);

  /* share = Anteil der Partikel auf Konturen; sie liegen immer in den vorderen Plätzen */
  function build(n, base, share) {
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const fillRange = (list, from, to, contour) => {
      const count = to - from, total = list.reduce((sum, p) => sum + p.w, 0);
      const order = new Uint32Array(count);
      for (let i = 0; i < count; i++) order[i] = from + i;
      for (let i = count - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; const t = order[i]; order[i] = order[j]; order[j] = t; }
      let p = 0, acc = list[0].w;
      for (let i = 0; i < count; i++) {
        const goal = ((i + 0.5) / count) * total;
        while (acc < goal && p < list.length - 1) acc += list[++p].w;
        const v = list[p].fn(), o = order[i] * 3;
        pos[o] = v[0]; pos[o + 1] = v[1]; pos[o + 2] = v[2];
        /* sehr dunkle Punkte würden den Hintergrund abdunkeln */
        const light = contour ? 0.46 + 0.54 * v[3] : 0.24 + 0.6 * v[3];
        const white = contour ? Math.max(v[4], 0.1) : v[4];
        for (let c = 0; c < 3; c++) col[o + c] = Math.min(1, (base[c] + (1 - base[c]) * white) * light);
      }
    };
    const fills = parts.filter((p) => p.fill), cut = fills.length ? Math.round(n * share) : n;
    fillRange(parts.filter((p) => !p.fill), 0, cut, true);
    if (fills.length) fillRange(fills, cut, n, false);
    return { pos, col };
  }
  return { add, line, path, ring, surf, build };
}

/* 1 · Verfahrenstechnische Anlage: Kolonne, Kondensator, Rücklaufbehälter, Pumpe, Rührkessel, Kugeltanks */
function plant(S) {
  const { line, path, ring, surf } = S;
  const upright = (x, y0, y1, r, head, fill = 1) => {
    surf((y1 - y0) * r * 9 * fill, (R) => {
      let a = R() * TAU;
      if (Math.sin(a) < 0 && R() < 0.65) a = -a;
      const n = [Math.cos(a), 0, Math.sin(a)];
      return [x + n[0] * r, y0 + R() * (y1 - y0), n[2] * r, shade(n) * 0.62, 0];
    });
    for (const [y, dir] of [[y1, 1], [y0, -1]]) {
      surf(r * r * 7 * fill, (R) => {
        const a = R() * TAU, f = Math.asin(R()), c = Math.cos(f);
        const n = unit(c * Math.cos(a), dir * Math.sin(f) * (r / head), c * Math.sin(a));
        return [x + r * c * Math.cos(a), y + dir * head * Math.sin(f), r * c * Math.sin(a), shade(n) * 0.65, 0];
      });
      ring([x, y], r, head, { from: dir > 0 ? 0 : Math.PI, to: dir > 0 ? Math.PI : TAU, k: 1.5 });
      ring([x, y], r, r, { plane: 'xz', i: 0.8, k: 0.8 });
    }
    line([x - r, y0], [x - r, y1], { k: 3.2, t: 0.003 });
    line([x + r, y0], [x + r, y1], { k: 3.2, t: 0.003 });
  };
  const lying = (x0, x1, y, r, head) => {
    surf((x1 - x0) * r * 8, (R) => {
      let a = R() * TAU;
      if (Math.cos(a) < 0 && R() < 0.65) a = Math.PI - a;
      const n = [0, Math.sin(a), Math.cos(a)];
      return [x0 + R() * (x1 - x0), y + n[1] * r, n[2] * r, shade(n) * 0.6, 0];
    });
    line([x0, y + r], [x1, y + r], { k: 2.8 });
    line([x0, y - r], [x1, y - r], { k: 2.8 });
    ring([x0, y], head, r, { from: Math.PI / 2, to: Math.PI * 1.5, k: 2.8 });
    ring([x1, y], head, r, { from: -Math.PI / 2, to: Math.PI / 2, k: 2.8 });
    for (const x of [x0, x1]) line([x, y - r * 1.16], [x, y + r * 1.16], { i: 0.95, k: 1.2 });
  };
  const ball = (x, y, r) => {
    surf(r * r * 7, (R) => {
      const u = R() * 2 - 1, a = R() * TAU, q = Math.sqrt(1 - u * u);
      const n = [q * Math.cos(a), u, q * Math.sin(a)];
      return [x + n[0] * r, y + n[1] * r, n[2] * r, shade(n) * 0.62, 0];
    });
    ring([x, y], r, r, { k: 2.8 });
    ring([x, y], r, r, { plane: 'xz', i: 0.9, k: 1.1 });
    ring([x, y], r * 0.45, r, { i: 0.45, k: 0.45 });
    for (const d of [-0.7, 0.7]) line([x + d * r, y - r * 0.7], [x + d * r * 1.08, y - r * 1.55], { k: 1.3 });
    line([x - r * 0.72, y - r * 1.05], [x + r * 0.74, y - r * 1.4], { i: 0.5, k: 0.7 });
  };
  const pipes = [];
  const pipe = (pts) => {
    pipes.push(pts);
    for (let n = 1; n < pts.length; n++) {
      line(pts[n - 1], pts[n], { k: 2.6, t: 0.0042, white: 0.14 });
      if (n < pts.length - 1) ring(pts[n], 0.014, 0.014, { k: 2, white: 0.3 });
    }
  };
  const valve = (x, y, vertical) => {
    const a = 0.038, b = 0.026;
    const P = (u, v) => (vertical ? [x + v, y + u, 0.02] : [x + u, y + v, 0.02]);
    path([P(-a, -b), P(a, b), P(a, -b), P(-a, b), P(-a, -b)], { k: 1.6, white: 0.5 });
    line(P(0, 0), P(0, 0.055), { k: 1.2 });
    line(P(-0.022, 0.055), P(0.022, 0.055), { k: 1.2 });
  };
  const gauge = (x, y, tx, ty) => {
    ring([x, y], 0.042, 0.042, { k: 1.7, white: 0.3 });
    line([x - 0.042, y], [x + 0.042, y], { k: 0.9, i: 0.7 });
    line([tx, ty], [x + Math.sign(tx - x) * 0.042, y], { k: 0.7, i: 0.55 });
  };

  /* Kolonne mit Böden, Bühnen und Standzarge */
  const cx = -0.42, r = 0.13;
  upright(cx, -0.66, 0.66, r, 0.09);
  for (let y = -0.55; y < 0.62; y += 0.11) ring([cx, y], r, r, { plane: 'xz', i: 0.85, k: 1.4, back: 0.16, white: 0.15 });
  for (const y of [0.44, -0.11]) {
    ring([cx, y], r * 1.75, r * 1.75, { plane: 'xz', k: 1.7, back: 0.3 });
    ring([cx, y + 0.085], r * 1.75, r * 1.75, { plane: 'xz', i: 0.8, k: 1, back: 0.25 });
    for (const a of [0, 0.3, 0.7, 1]) {
      const p = [cx + Math.cos(a * Math.PI) * r * 1.75, y, Math.sin(a * Math.PI) * r * 1.75];
      line(p, [p[0], y + 0.085, p[2]], { k: 1.6 });
    }
  }
  line([cx - r * 0.85, -0.7], [cx - r * 1.15, -0.97], { k: 3 });
  line([cx + r * 0.85, -0.7], [cx + r * 1.15, -0.97], { k: 3 });
  ring([cx, -0.97], r * 1.15, r * 1.15, { plane: 'xz', k: 1.8 });

  /* Kopf der Kolonne: Brüden, Kondensator, Rücklaufbehälter, Pumpe */
  pipe([[cx, 0.75], [cx, 0.95], [0.1, 0.95], [0.1, 0.845]]);
  lying(-0.08, 0.3, 0.75, 0.095, 0.05);
  for (const d of [-0.042, 0, 0.042]) line([-0.06, 0.75 + d, 0.1], [0.28, 0.75 + d, 0.1], { i: 0.75, k: 0.8, white: 0.3 });
  pipe([[0.2, 0.655], [0.2, 0.515]]);
  lying(0.0, 0.34, 0.425, 0.09, 0.055);
  for (const x of [0.06, 0.28]) line([x, 0.335], [x, 0.27], { k: 1.3 });
  pipe([[0.17, 0.335], [0.17, 0.165]]);
  ring([0.17, 0.1], 0.065, 0.065, { k: 2, white: 0.2 });
  path([[0.135, 0.152], [0.106, 0.1], [0.135, 0.048]], { k: 1.5 });
  line([0.11, 0.03], [0.23, 0.03], { k: 1.2 });
  pipe([[0.105, 0.1], [-0.12, 0.1], [-0.12, 0.27], [cx + r, 0.27]]);
  valve(-0.02, 0.1);

  /* Destillat in den Kugeltank */
  pipe([[0.4, 0.425], [0.57, 0.425], [0.57, 0.73]]);
  valve(0.48, 0.425);
  ball(0.57, 0.87, 0.14);

  /* Sumpf: Verdampfer und Produktleitung */
  lying(-0.12, 0.2, -0.62, 0.09, 0.05);
  for (const d of [-0.04, 0, 0.04]) line([-0.1, -0.62 + d, 0.1], [0.18, -0.62 + d, 0.1], { i: 0.7, k: 0.7, white: 0.3 });
  pipe([[cx, -0.75], [cx, -0.85], [0.04, -0.85], [0.04, -0.71]]);
  pipe([[0.04, -0.53], [0.04, -0.4], [cx + r, -0.4]]);
  pipe([[0.04, -0.85], [0.52, -0.85]]);
  valve(0.3, -0.85);

  /* Rührkessel mit Antrieb und Rührer */
  const kx = -0.9;
  upright(kx, -0.76, -0.4, 0.17, 0.09, 0.45);
  path([[kx - 0.205, -0.46], [kx - 0.205, -0.78], [kx - 0.12, -0.87]], { i: 0.7, k: 0.9 });
  path([[kx + 0.205, -0.46], [kx + 0.205, -0.78], [kx + 0.12, -0.87]], { i: 0.7, k: 0.9 });
  for (const d of [-0.13, 0.13]) line([kx + d, -0.83], [kx + d * 1.15, -0.97], { k: 1.3 });
  path([[kx - 0.065, -0.22], [kx + 0.065, -0.22], [kx + 0.065, -0.11], [kx - 0.065, -0.11], [kx - 0.065, -0.22]], { k: 1.7, white: 0.2 });
  line([kx, -0.22], [kx, -0.69, 0.05], { k: 1.8, white: 0.5 });
  for (const s of [-1, 1]) path([[kx, -0.69, 0.05], [kx + 0.1 * s, -0.655, 0.12], [kx + 0.1 * s, -0.725, 0.12], [kx, -0.69, 0.05]], { k: 1.6, white: 0.5 });
  pipe([[cx - 0.29, -0.55], [-0.65, -0.55], [-0.65, 0.04], [cx - r, 0.04]]);
  pipe([[kx + 0.17, -0.55], [-0.65, -0.55]]);
  valve(-0.65, -0.24, true);

  /* Vorlage links oben */
  ball(-0.91, 0.43, 0.155);
  pipe([[-0.91, 0.275], [-0.91, 0.1], [-1.02, 0.1], [-1.02, -0.31]]);
  valve(-1.02, -0.1, true);

  gauge(-0.17, 0.56, cx + r, 0.5);

  line([-1.12, -0.98], [0.52, -0.98], { i: 0.7, k: 1.2 });
  return pipes;
}

/* 2 · Neuronales Netz 4-6-6-3 */
function network(S, R) {
  const { line, ring, surf } = S;
  const layers = [4, 6, 6, 3], xs = [-0.76, -0.33, 0.1, 0.53], nodes = [], edges = [];
  layers.forEach((n, l) => {
    for (let i = 0; i < n; i++) nodes.push({ l, p: [xs[l], (i - (n - 1) / 2) * 0.32, (R() - 0.5) * 0.36], out: [] });
  });
  for (const a of nodes) for (const b of nodes) {
    if (b.l !== a.l + 1) continue;
    const w = Math.pow(R(), 2.2);
    const e = { a, b, w };
    a.out.push(e); edges.push(e);
    const d = unit(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]);
    line(
      [a.p[0] + d[0] * 0.085, a.p[1] + d[1] * 0.085, a.p[2] + d[2] * 0.085],
      [b.p[0] - d[0] * 0.085, b.p[1] - d[1] * 0.085, b.p[2] - d[2] * 0.085],
      { i: 0.16 + 0.7 * w, k: 0.3 + 0.42 * w, t: 0.0016 + w * 0.002, white: w > 0.6 ? 0.25 : 0 },
    );
  }
  for (const { p } of nodes) {
    ring(p, 0.084, 0.084, { k: 4.6, white: 0.42, t: 0.0032 });
    line([p[0] - 0.002, p[1], p[2]], [p[0] + 0.002, p[1], p[2]], { k: 40, t: 0.026, white: 0.6 });
    surf(0.1, (r) => {
      const a = r() * TAU, q = Math.sqrt(r()) * 0.075;
      return [p[0] + Math.cos(a) * q, p[1] + Math.sin(a) * q, p[2], 0.3, 0];
    });
  }
  return { nodes, edges };
}

/* 3 · Boxhandschuh: aufgeblasene Kontur mit Daumen, Nähten, Manschette und Schnürung */
function spline(pts, sub = 7) {
  const out = [], last = pts.length - 1;
  for (let i = 0; i < last; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(last, i + 2)];
    for (let s = 0; s < sub; s++) {
      const t = s / sub, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  out.push(pts[last]);
  return out;
}
const inside = (poly, x, y) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
const edgeDist = (poly, x, y) => {
  let best = 1e9;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j], b = poly[i], dx = b[0] - a[0], dy = b[1] - a[1];
    const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - a[0] - dx * u, y - a[1] - dy * u));
  }
  return best;
};

const TILT = 0.34;
const tilt = (x, y, z = 0) => [x * Math.cos(TILT) - y * Math.sin(TILT) + 0.04, x * Math.sin(TILT) + y * Math.cos(TILT), z];

function glove(S) {
  const { surf, add } = S;
  const mitt = spline([[-0.3, -0.4], [-0.42, -0.2], [-0.5, 0.08], [-0.53, 0.38], [-0.58, 0.66], [-0.43, 0.9], [-0.12, 1.02], [0.24, 0.99], [0.55, 0.83], [0.71, 0.55], [0.72, 0.24], [0.62, -0.04], [0.47, -0.25], [0.39, -0.4]]);
  const thumb = spline([[-0.22, -0.38], [-0.46, -0.33], [-0.66, -0.18], [-0.78, 0.05], [-0.8, 0.28], [-0.7, 0.43], [-0.55, 0.42], [-0.47, 0.28], [-0.43, 0.09], [-0.31, -0.05], [-0.16, -0.15], [-0.11, -0.28], [-0.22, -0.38]]);
  const puff = (poly, x, y, rad, height) => {
    const d = Math.min(edgeDist(poly, x, y), rad);
    return (height * Math.sqrt(d * (2 * rad - d))) / rad;
  };
  const mittZ = (x, y) => puff(mitt, x, y, 0.38, 0.34);
  const thumbZ = (x, y) => 0.22 + puff(thumb, x, y, 0.15, 0.15);
  const dot = (x, y, z, i, white) => [...tilt(x, y, z), i, white];

  const body = (poly, zf, box, weight, lift = 0, covered = null) => surf(weight, (R) => {
    let x, y;
    do { x = box[0] + R() * (box[2] - box[0]); y = box[1] + R() * (box[3] - box[1]); } while (!inside(poly, x, y) || covered?.(x, y));
    const e = 0.02, z = zf(x, y);
    const n = unit(-(zf(x + e, y) - zf(x - e, y)) / (2 * e), -(zf(x, y + e) - zf(x, y - e)) / (2 * e), 1);
    const spec = Math.pow(Math.max(0, n[0] * HALF[0] + n[1] * HALF[1] + n[2] * HALF[2]), 22);
    const back = R() < 0.12;
    const i = (lift + 0.2 + 0.72 * Math.pow(Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]), 1.5) + 0.65 * Math.pow(1 - n[2], 2)) * (back ? 0.4 : 1);
    return dot(x, y, back ? -z * 0.8 : z, Math.min(1, i), spec * 0.6);
  });
  /* Was der Daumen verdeckt, bleibt leer: die dunkle Fuge trennt ihn sichtbar ab */
  const behind = (x, y) => inside(thumb, x, y) || edgeDist(thumb, x, y) < 0.055;
  body(mitt, mittZ, [-0.6, -0.42, 0.75, 1.04], 17, 0, behind);
  body(thumb, thumbZ, [-0.83, -0.4, -0.08, 0.46], 4.2, 0.1);

  const outline = (poly, z, { k = 1, i = 1, white = 0, t = 0.004, covered } = {}) => {
    for (let n = 1; n < poly.length; n++) {
      const a = poly[n - 1], b = poly[n];
      if (covered?.((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue;
      add(Math.hypot(b[0] - a[0], b[1] - a[1]) * k, () => {
        const u = Math.random(), x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u;
        return dot(x + (Math.random() - 0.5) * t * 2, y + (Math.random() - 0.5) * t * 2, typeof z === 'function' ? z(x, y) : z, i, white);
      });
    }
  };
  outline(mitt, 0, { k: 4.6, white: 0.32, covered: (x, y) => inside(thumb, x, y) });
  outline(thumb, 0.24, { k: 4.6, white: 0.38 });
  /* Ziernähte */
  const stitch = (pts, zf) => {
    const p = spline(pts, 9);
    for (let n = 1; n < p.length; n += 2) outline([p[n - 1], p[n]], (x, y) => zf(x, y) + 0.015, { k: 2.2, white: 0.55, t: 0.0025 });
  };
  stitch([[-0.42, 0.6], [-0.18, 0.75], [0.14, 0.76], [0.42, 0.62], [0.53, 0.38], [0.5, 0.1], [0.36, -0.2]], mittZ);
  stitch([[-0.66, 0.33], [-0.66, 0.1], [-0.52, -0.09], [-0.34, -0.19], [-0.2, -0.24]], thumbZ);

  /* Manschette */
  const cuff = [[-0.33, -0.45], [0.41, -0.45], [0.4, -0.62], [0.385, -0.74], [0.4, -0.86], [0.44, -1.02], [-0.36, -1.02], [-0.32, -0.86], [-0.305, -0.74], [-0.32, -0.62], [-0.33, -0.45]];
  const cuffZ = (x) => 0.24 * Math.sqrt(Math.max(0, 1 - Math.pow((x - 0.04) / 0.41, 2)));
  const stripe = (y) => (y > -0.56 && y < -0.5) || (y < -0.94 && y > -0.98);
  surf(5, (R) => {
    let x, y;
    do { x = -0.36 + R() * 0.8; y = -1.02 + R() * 0.57; } while (!inside(cuff, x, y));
    const q = Math.max(-0.99, Math.min(0.99, (x - 0.04) / 0.41));
    const n = unit(q, 0, Math.sqrt(1 - q * q));
    const lace = x > -0.11 && x < 0.19 && y < -0.57 && y > -0.92;
    return dot(x, y, cuffZ(x), stripe(y) ? 0.95 : lace ? 0 : 0.12 + shade(n) * 0.75, stripe(y) ? 0.75 : 0);
  });
  outline(cuff, cuffZ, { k: 4.6, white: 0.34 });
  outline([[-0.3, -0.4], [0.39, -0.4]], 0.1, { k: 2, white: 0.15 });
  const lz = (x) => cuffZ(x) + 0.03;
  for (const x of [-0.08, 0.16]) outline([[x, -0.59], [x, -0.9]], lz, { k: 1.8, white: 0.4 });
  for (let k = 0; k < 3; k++) {
    const y0 = -0.605 - k * 0.095, y1 = y0 - 0.092;
    outline([[-0.08, y0], [0.16, y1]], lz, { k: 3.2, white: 0.85 });
    outline([[0.16, y0], [-0.08, y1]], lz, { k: 3.2, white: 0.85 });
  }
  return mitt.map(([x, y]) => tilt(x, y, 0.02));
}

/* ---------- Block ---------- */
export default function (root, bx) {
  const { env, clamp, damp, ease } = bx;
  const q = (s) => root.querySelector(s);
  const still = env.reducedMotion;
  const small = env.coarse || root.clientWidth < 760;
  const N = small ? 7400 : 16500, NDUST = small ? 320 : 850;

  const switcher = q('.b-hero-switch');
  const glCanvas = q('.b-hero-gl'), anchor = q('.b-hero-anchor'), portrait = q('.b-hero-portrait'), aura = q('.b-hero-aura');
  const visual = q('.b-hero-visual');
  const buttons = [...root.querySelectorAll('.b-hero-modes button')];
  const fx = bx.fit(q('.b-hero-fx'));
  const ptr = bx.pointer(root);

  /* normierte Formen einmal erzeugen */
  const shapes = {};
  let pipes, net, rimPath;
  {
    const R = seeded(7); const S = sketch(R); pipes = plant(S); shapes.eng = S.build(N, RGB.eng, 0.86);
    const R2 = seeded(19); const S2 = sketch(R2); net = network(S2, R2); shapes.dev = S2.build(N, RGB.dev, 0.86);
    const R3 = seeded(31); const S3 = sketch(R3); rimPath = glove(S3); shapes.fight = S3.build(N, RGB.fight, 0.62);
  }

  let R = null;
  try { R = createRenderer(glCanvas); } catch (err) { console.warn('[hero] WebGL nicht verfügbar', err); }
  const scene = R && new Scene();
  const cam = R && new Camera({ fov: FOV });

  let W = 0, H = 0, lay = null, origin = [0, 0], points = null, dust = null, dustPos = null;
  const target = {};
  let mode = 'eng', auto = !still, clock = 0, anim = null, dustMix = 1, entered = false;
  let px = 0, py = 0, shakeAmp = 0, hit = null, flow = 0, jab = 0, swayT = 0, scrollShift = 0;
  let headerH = 72, stageBox = null, switchTop = 0, obstacles = [];
  const rings = [], pulses = [], flashes = new Map();
  const rnd = seeded(5);

  const offsetIn = (el) => {
    let x = 0, y = 0;
    for (let e = el; e && e !== root; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  };

  function dustColors(m) {
    const col = new Float32Array(NDUST * 3), c = RGB[m], r = seeded(11);
    for (let i = 0; i < NDUST; i++) {
      const white = r() * 0.4, k = 0.2 + r() * r() * 0.5;
      for (let j = 0; j < 3; j++) col[i * 3 + j] = (c[j] + (1 - c[j]) * white) * k;
    }
    return col;
  }

  /* Formen an die Bühne anpassen (Weltkoordinaten = CSS-Pixel, Ursprung Canvas-Mitte) */
  function measure() {
    const w = glCanvas.clientWidth, h = glCanvas.clientHeight;
    if (!w || !h) return false;
    const a = offsetIn(anchor);
    if (!a.w || !a.h) return false;
    if (lay && Math.abs(w - W) < 2 && Math.abs(h - H) < 2 && Math.abs(a.w - lay.aw) < 2 && Math.abs(a.h - lay.ah) < 2) return false;
    W = w; H = h;
    headerH = parseFloat(getComputedStyle(root).getPropertyValue('--header-h')) || 72;
    stageBox = offsetIn(visual);
    switchTop = offsetIn(switcher).y;
    /* was Karten am Desktop nicht verdecken sollen: Text stark, Gesicht weniger */
    const face = offsetIn(portrait);
    obstacles = ['.b-hero-title', '.b-hero-lead', '.b-hero-btns'].map((sel) => [offsetIn(q(sel)), 10]);
    obstacles.push([{ x: face.x + face.w * 0.32, y: face.y, w: face.w * 0.36, h: face.h * 0.27 }, 1]);
    closeSpot();
    const narrow = W <= 980;
    const s = Math.min(a.h / 2.06, a.w / (narrow ? 1.62 : 1.55));
    const cx = a.x + a.w / 2, cy = a.y + a.h / 2;
    const tune = narrow
      ? { eng: [0.25, 0, 0.9], dev: [0.01, 0, 1], fight: [0.04, 0, 1] }
      : { eng: [0.15, 0, 1], dev: [-0.055, -0.02, 1.02], fight: [-0.12, -0.02, 0.95] };
    lay = { aw: a.w, ah: a.h };
    for (const m of MODES) {
      const [dx, dy, k] = tune[m];
      lay[m] = { x: cx + dx * s - W / 2, y: H / 2 - cy - dy * s, s: s * k };
    }
    origin = [lay.fight.x, lay.fight.y];
    for (const m of MODES) {
      const src = shapes[m].pos, out = new Float32Array(N * 3), L = lay[m];
      for (let i = 0; i < N * 3; i += 3) {
        out[i] = L.x - origin[0] + src[i] * L.s;
        out[i + 1] = L.y - origin[1] + src[i + 1] * L.s;
        out[i + 2] = src[i + 2] * L.s;
      }
      target[m] = out;
    }
    if (R) {
      const D = H / (2 * TAN);
      cam.near = D * 0.1; cam.far = D * 4; cam.position = [0, 0, D];
    }
    return true;
  }

  /* Punktgröße folgt der Formgröße, sonst verklumpen kleine Bühnen */
  const dotSize = () => (small ? 2.55 : 2.95) * clamp(lay.fight.s / (small ? 165 : 275), 0.68, 1.3);

  function init() {
    if (!R) { entered = true; return; }
    const cloud = new Float32Array(N * 3), r = seeded(3);
    for (let i = 0; i < N * 3; i += 3) {
      cloud[i] = (r() - 0.5) * W * 1.5 - origin[0];
      cloud[i + 1] = (r() - 0.5) * H * 1.4 - origin[1];
      cloud[i + 2] = (r() - 0.7) * 1100;
    }
    const sizes = new Float32Array(N);
    /* vordere Plätze = Konturen: größer; hintere = Füllung: fein */
    for (let i = 0; i < N; i++) {
      const base = i < N * 0.62 ? 0.98 : i < N * 0.86 ? 0.84 : 0.6;
      sizes[i] = r() < 0.006 ? 1.8 + r() * 0.8 : base + r() * 0.34;
    }
    points = new Points({ positions: still ? target[mode] : cloud, colors: shapes[mode].col, sizes, size: dotSize(), opacity: 0.95 });
    points.burst = 0; points.jitter = still ? 0 : 0.55;
    points.position = [origin[0], origin[1], 0];
    if (!still) {
      points.morphTo(target[mode], shapes[mode].col);
      points.burst = lay[mode].s * 0.3;
      anim = { t: 0, dur: 2.5, curve: (k) => k, then: () => { entered = true; } };
    } else entered = true;

    dustPos = new Float32Array(NDUST * 3);
    for (let i = 0; i < NDUST * 3; i += 3) {
      dustPos[i] = (r() - 0.5) * W * 1.25;
      dustPos[i + 1] = (r() - 0.5) * H * 1.15;
      dustPos[i + 2] = (r() - 0.65) * 900;
    }
    dust = new Points({ positions: dustPos, colors: dustColors(mode), size: small ? 2.1 : 2.4, opacity: 0.55 });
    dust.burst = 0; dust.jitter = still ? 0 : 13;
    scene.add(dust, points);
  }

  /* Neue Zielform oder neue Bühnengröße übernehmen */
  function relayout() {
    if (!measure()) return;
    if (!points) return;
    points.position = [origin[0], origin[1], 0];
    points.size = dotSize();
    if (anim) { points.b.set(target[mode]); points.version++; }
    else { points.morphTo(target[mode], shapes[mode].col); points.mix = 1; }
  }

  /* Vorlesegeräte hören nur die sichtbare Unterzeile */
  const lines = [...root.querySelectorAll('.b-hero-sub [data-mode]')];
  const speak = () => { for (const l of lines) l.setAttribute('aria-hidden', String(l.dataset.mode !== mode)); };
  speak();

  function setMode(next, byUser) {
    if (byUser && auto) { auto = false; for (const b of buttons) b.style.removeProperty('--p'); }
    clock = 0;
    if (next === mode) return false;
    closeSpot();
    mode = next;
    root.dataset.mode = mode;
    if (mode !== 'fight') { rings.length = 0; hit = null; shakeAmp = 0; root.classList.remove('is-hit'); }
    for (const b of buttons) {
      const on = b.dataset.mode === mode;
      b.setAttribute('aria-pressed', String(on));
      if (on && auto) b.style.setProperty('--p', '0'); else b.style.removeProperty('--p');
    }
    speak();
    pulses.length = 0; flashes.clear(); flow = 0; jab = 0;
    if (points) {
      if (still) { points.morphTo(target[mode], shapes[mode].col); points.mix = 1; }
      else {
        points.morphTo(target[mode], shapes[mode].col);
        points.burst = lay[mode].s * 0.24;
        anim = { t: 0, dur: 1.75, curve: (k) => k, then: null };
        entered = true;
      }
      dust.morphTo(dustPos, dustColors(mode));
      dustMix = still ? 1 : 0; dust.mix = dustMix;
    }
    return true;
  }

  /* Schlag (nur Kämpfer): Stoßwelle, Funken, Form zerspringt und setzt sich wieder zusammen */
  function punch(x, y, clientX, clientY, power = 1) {
    if (mode !== 'fight') return;
    bx.sfx('punch', power);
    bx.burst(clientX, clientY, { color: HEX[mode], count: Math.round(34 * power), power: 1.05 * power });
    bx.shake(visual, 8 * power);
    if (still) return;
    rings.push({ x, y, t: 0 });
    shakeAmp = 13 * power;
    hit = { x, y, t: 0 };
    root.classList.add('is-hit');
    setTimeout(() => root.classList.remove('is-hit'), 90);
    if (!points) return;
    const base = target[mode], col = shapes[mode].col, L = lay[mode];
    const hx = x - W / 2 - origin[0], hy = H / 2 - y - origin[1];
    const reach = L.s * 0.9, force = L.s * 0.55 * power;
    const out = Float32Array.from(base), lit = Float32Array.from(col);
    let touched = 0;
    for (let i = 0; i < N * 3; i += 3) {
      const dx = base[i] - hx, dy = base[i + 1] - hy, d = Math.hypot(dx, dy);
      if (d > reach) continue;
      touched++;
      const near = 1 - d / reach, f = near * near * force * (0.35 + rnd() * 1.3);
      out[i] += (dx / (d || 1)) * f + (rnd() - 0.5) * f * 0.5;
      out[i + 1] += (dy / (d || 1)) * f + (rnd() - 0.5) * f * 0.5;
      out[i + 2] += (rnd() - 0.35) * f * 1.6;
      for (let c = 0; c < 3; c++) lit[i + c] += (1 - lit[i + c]) * near * 0.85;
    }
    if (!touched) return;
    points.morphTo(out, lit);
    points.burst = 0;
    anim = {
      t: 0, dur: 0.2, curve: ease.out,
      then: () => {
        points.morphTo(base, col);
        points.burst = L.s * 0.05;
        anim = { t: 0, dur: 1.15, curve: (k) => k, then: null };
      },
    };
    entered = true;
  }

  /* Schlag auf die Mitte der Figur (erneuter Druck auf „Kämpfer“, auch per Tastatur) */
  function punchFigure() {
    if (!lay) return;
    const L = lay.fight, r = root.getBoundingClientRect();
    const x = W / 2 + L.x + (rnd() - 0.5) * L.s * 0.6, y = H / 2 - L.y + (rnd() - 0.5) * L.s * 0.6;
    punch(x, y, r.left + x, r.top + y);
  }

  for (const b of buttons) {
    b.addEventListener('click', () => {
      bx.sfx('tick');
      const again = mode === 'fight' && b.dataset.mode === 'fight';
      if (setMode(b.dataset.mode, true)) bx.sfx('whoosh', 0.7);
      else if (again) punchFigure();
    });
  }

  /* ---------- Infopunkte ---------- */
  const spotLayer = q('.b-hero-spots');
  const spots = [...spotLayer.children].map((li) => ({
    li, btn: li.querySelector('button'), card: li.querySelector('.b-hero-card'), mode: li.dataset.mode,
    p: li.dataset.node ? net.nodes[Number(li.dataset.node)].p : li.dataset.at.split(',').map(Number),
    x: 0, y: 0, on: false,
  }));
  let open = null, pinned = false, closing = 0;

  /* Karte neben den Punkt legen, ohne Kopfzeile, Umschalter, Überschrift oder Buttons zu verdecken */
  function placeCard(s) {
    const cw = s.card.offsetWidth, ch = s.card.offsetHeight, top = headerH + 6;
    let x, y;
    if (W <= 980) {
      const bottom = stageBox.y + stageBox.h - 14;
      /* im Querformat liegt der Text links neben der Bühne */
      x = clamp(s.x - cw / 2, Math.max(14, Math.min(stageBox.x, W - cw - 14)), W - cw - 14);
      y = s.y + 28;
      if (y + ch > bottom) y = s.y - 28 - ch;
      y = clamp(y, top, Math.max(top, bottom - ch));
    } else {
      /* rechts, links, darunter, darüber: die erste Lage, die nichts Wichtiges verdeckt;
         die Beschriftung des Punktes bleibt frei */
      const lw = s.btn.querySelector('span').offsetWidth, side = s.li.dataset.side;
      const gap = (own) => (side === own ? lw + 22 : side === 't' || side === 'b' ? Math.max(22, lw / 2 + 10) : 22);
      const low = Math.max(top, switchTop - 8 - ch), level = clamp(s.y - 30, top, low);
      const mid = clamp(s.x - cw / 2, 14, W - cw - 40);
      let best = Infinity;
      for (const [cx, cy] of [
        [s.x + gap('r'), level], [s.x - gap('l') - cw, level],
        [mid, clamp(s.y + (side === 'b' ? 66 : 30), top, low)], [mid, clamp(s.y - (side === 't' ? 66 : 30) - ch, top, low)],
      ]) {
        let cost = Math.max(0, cx + cw - (W - 40)) * 1000 + Math.max(0, 14 - cx) * 1000;
        for (const [o, weight] of obstacles) {
          const dx = Math.min(cx + cw, o.x + o.w) - Math.max(cx, o.x), dy = Math.min(cy + ch, o.y + o.h) - Math.max(cy, o.y);
          if (dx > 0 && dy > 0) cost += dx * dy * weight;
        }
        if (cost < best) { best = cost; x = cx; y = cy; }
        if (!cost) break;
      }
    }
    s.card.style.left = `${Math.round(x - s.x)}px`;
    s.card.style.top = `${Math.round(y - s.y)}px`;
  }

  function closeSpot() {
    clearTimeout(closing);
    if (!open) return;
    open.li.classList.remove('is-open');
    open.btn.setAttribute('aria-expanded', 'false');
    open = null; pinned = false; clock = 0;
  }
  function openSpot(s) {
    clearTimeout(closing);
    if (open === s || !s.on) return;
    closeSpot();
    open = s;
    s.li.classList.add('is-open');
    s.btn.setAttribute('aria-expanded', 'true');
    placeCard(s);
    bx.sfx('pop', 0.6);
  }

  for (const s of spots) {
    s.li.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') openSpot(s); });
    s.li.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse' || pinned || open !== s) return;
      clearTimeout(closing);
      closing = setTimeout(closeSpot, 450);
    });
    s.btn.addEventListener('click', () => {
      if (open === s && pinned) { closeSpot(); return; }
      openSpot(s);
      pinned = open === s;
    });
    s.li.addEventListener('focusin', () => openSpot(s));
    s.li.addEventListener('focusout', (e) => { if (e.relatedTarget && !s.li.contains(e.relatedTarget) && open === s) closeSpot(); });
    s.card.addEventListener('click', () => {
      /* gleicher Anker wie zuvor: ohne Hash-Wechsel würde der Kern den Tab nicht umschalten */
      if (location.hash === s.card.hash) history.replaceState(null, '', location.pathname + location.search);
      closeSpot();
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !open) return;
    const b = open.btn, inside = open.li.contains(document.activeElement);
    if (inside) b.focus();
    closeSpot();
  });
  document.addEventListener('click', (e) => { if (open && !open.li.contains(e.target) && !root.contains(e.target)) closeSpot(); });

  root.addEventListener('click', (e) => {
    if (e.target.closest('.b-hero-spot')) return;
    if (e.target.closest('a, button, .b-hero-copy, .b-hero-band, .b-hero-switch')) { closeSpot(); return; }
    if (String(getSelection())) return;
    const r = root.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (mode === 'fight') { punch(x, y, e.clientX, e.clientY); return; }
    /* Klick auf die Figur öffnet den nächstgelegenen Infopunkt */
    let best = null, dist = 80;
    for (const s of spots) {
      const d = s.on ? Math.hypot(s.x - x, s.y - (y - scrollShift)) : Infinity;
      if (d < dist) { best = s; dist = d; }
    }
    if (best && best !== open) { openSpot(best); pinned = open === best; } else closeSpot();
  });

  function placeSpots(settled) {
    for (const s of spots) {
      const on = s.mode === mode && settled > 0.8;
      if (on !== s.on) { s.on = on; s.li.classList.toggle('is-on', on); if (!on && open === s) closeSpot(); }
      if (!on || open) continue;
      const p = screen(s.p);
      s.x = p.x; s.y = p.y;
      s.li.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    }
  }

  /* ---------- 2D-Ebene: Fluss in Rohren, Signale im Netz, Glanzlicht am Handschuh, Stoßwellen ---------- */
  const sprites = {};
  function sprite(m) {
    if (sprites[m]) return sprites[m];
    const c = document.createElement('canvas');
    c.width = c.height = 48;
    const x = c.getContext('2d'), g = x.createRadialGradient(24, 24, 0, 24, 24, 24);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.16, 'rgba(255,255,255,.85)');
    g.addColorStop(0.3, `${HEX[m]}99`); g.addColorStop(1, `${HEX[m]}00`);
    x.fillStyle = g; x.fillRect(0, 0, 48, 48);
    return (sprites[m] = c);
  }
  const glowAt = (ctx, p, size, alpha) => { ctx.globalAlpha = alpha; ctx.drawImage(sprite(mode), p.x - size / 2, p.y - size / 2, size, size); };

  /* Formkoordinate -> Pixel im Canvas */
  function screen(p) {
    const L = lay[mode];
    const local = [L.x - origin[0] + p[0] * L.s, L.y - origin[1] + p[1] * L.s, (p[2] || 0) * L.s];
    if (!R) return { x: W / 2 + origin[0] + local[0], y: H / 2 - origin[1] - local[1] };
    return cam.project(M.point(points.world, local));
  }

  function drawFx(dt, settled) {
    const { ctx } = fx;
    if (!fx.w || !lay || (R && !points)) return;
    ctx.clearRect(0, 0, fx.w, fx.h);
    if (!R) {
      /* Ersatz ohne WebGL2: nur Konturpunkte (liegen vorn im Puffer) */
      const src = shapes[mode], L = lay[mode];
      for (let i = 0; i < Math.floor(N * 0.62) * 3; i += 6) {
        ctx.fillStyle = `rgb(${src.col[i] * 255} ${src.col[i + 1] * 255} ${src.col[i + 2] * 255})`;
        ctx.fillRect(W / 2 + L.x + src.pos[i] * L.s, H / 2 - L.y - src.pos[i + 1] * L.s, 2, 2);
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    const k = settled, size = small ? 11 : 13;
    if (k > 0.01 && !still) {
      flow += dt;
      if (mode === 'eng') {
        const gap = small ? 56 : 96;
        for (const path of pipes) {
          const pts = path.map(screen);
          let done = 0;
          for (let n = 1; n < pts.length; n++) {
            const a = pts[n - 1], b = pts[n], len = Math.hypot(b.x - a.x, b.y - a.y);
            for (let d = gap - ((done - flow * 70) % gap + gap) % gap; d < len; d += gap) {
              glowAt(ctx, { x: a.x + ((b.x - a.x) * d) / len, y: a.y + ((b.y - a.y) * d) / len }, size, k * 0.95);
            }
            done += len;
          }
        }
      } else if (mode === 'dev') {
        if (pulses.length < (small ? 8 : 14) && rnd() < dt * 12) {
          const starts = net.nodes.filter((n) => n.l === 0), n = starts[(rnd() * starts.length) | 0];
          pulses.push({ e: n.out[(rnd() * n.out.length) | 0], t: 0, v: 1.3 + rnd() * 0.9 });
        }
        for (let i = pulses.length - 1; i >= 0; i--) {
          const s = pulses[i];
          s.t += dt * s.v;
          if (s.t >= 1) {
            flashes.set(s.e.b, 1);
            const out = s.e.b.out;
            if (out.length && rnd() < 0.85) { s.e = out[(rnd() * out.length) | 0]; s.t = 0; } else pulses.splice(i, 1);
            continue;
          }
          const a = screen(s.e.a.p), b = screen(s.e.b.p);
          for (let j = 0; j < 6; j++) {
            const t = s.t - j * 0.035;
            if (t < 0) break;
            glowAt(ctx, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, size * (1.05 - j * 0.11), k * (1 - j * 0.16));
          }
        }
        for (const [node, life] of flashes) {
          const v = life - dt * 2.2;
          if (v <= 0) { flashes.delete(node); continue; }
          flashes.set(node, v);
          glowAt(ctx, screen(node.p), lay.dev.s * 0.26 * (1.2 - v * 0.3), k * v * 0.8);
        }
      } else {
        /* Glanzlicht läuft um die Faust */
        const n = rimPath.length;
        for (const off of [0, 0.5]) {
          const head = ((flow * 0.32 + off) % 1) * n;
          for (let j = 0; j < 22; j++) {
            const i = Math.floor(head - j * 0.8);
            if (i < 0) break;
            glowAt(ctx, screen(rimPath[i]), size * (1.15 - j * 0.04), k * (1 - j / 22) * 0.8);
          }
        }
      }
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const s = rings[i];
      s.t += dt;
      const t = s.t / 0.6;
      if (t >= 1) { rings.splice(i, 1); continue; }
      const rad = 16 + ease.out(t) * Math.min(340, W * 0.55), fade = (1 - t) * (1 - t);
      ctx.strokeStyle = HEX[mode];
      ctx.globalAlpha = fade * 0.9; ctx.lineWidth = 2 + 5 * fade;
      ctx.beginPath(); ctx.arc(s.x, s.y, rad, 0, TAU); ctx.stroke();
      ctx.globalAlpha = fade * 0.3; ctx.lineWidth = 26 * fade;
      ctx.beginPath(); ctx.arc(s.x, s.y, rad * 0.82, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = fade * 0.5; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(s.x, s.y, rad * 1.14, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  let settled = 0, lastScroll = -1, ready = false;
  function frame(dt, t) {
    if (!ready) {
      if (!lay && !measure()) return;
      init(); ready = true;
    }

    if (anim) {
      anim.t += dt;
      const k = Math.min(1, anim.t / anim.dur);
      points.mix = anim.curve(k);
      if (k >= 1) { const next = anim.then; anim = null; next?.(); }
    }
    settled = !anim || (anim.dur < 1.3 && anim.t > 0.6) ? Math.min(1, settled + dt * 2.2) : 0;

    if (auto && entered && !open) {
      clock += dt;
      const b = buttons[MODES.indexOf(mode)];
      b.style.setProperty('--p', (clock / CYCLE).toFixed(3));
      if (clock >= CYCLE) setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length], false);
    }

    const live = ptr.inside && !still;
    /* offene Karte: Figur hält still */
    if (!open) {
      px = damp(px, live ? clamp(ptr.nx, -1, 1) : 0, 3.5, dt);
      py = damp(py, live ? clamp(ptr.ny, -1, 1) : 0, 3.5, dt);
      swayT += dt;
    }

    /* Parallaxe: Ebenen wandern gegeneinander */
    const sy = still ? 0 : Math.min(scrollY, H);
    if (!still) {
      portrait.style.transform = `translate3d(${(-px * 11).toFixed(2)}px, ${(py * 5 + sy * 0.12).toFixed(2)}px, 0)`;
      aura.style.transform = `translate3d(${(px * 14).toFixed(2)}px, ${(-py * 8).toFixed(2)}px, 0)`;
      if (sy !== lastScroll) {
        lastScroll = sy;
        const shift = `0 ${(sy * 0.2).toFixed(1)}px`;
        glCanvas.style.translate = shift; fx.canvas.style.translate = shift; spotLayer.style.translate = shift;
        scrollShift = sy * 0.2;
      }
    }

    if (R && points) {
      shakeAmp *= Math.exp(-9 * dt);
      const sx = (Math.random() - 0.5) * shakeAmp * 2, sk = (Math.random() - 0.5) * shakeAmp * 2;
      const D = H / (2 * TAN);
      cam.position = [px * 46 + sx, py * 30 + sk, D];
      cam.target = [sx, sk, 0];

      /* Handschuh schlägt von selbst Jabs */
      let thrust = 0;
      if (mode === 'fight' && !anim && !still) {
        jab += dt;
        const c = (jab % 2.6) - 1.5;
        if (c > 0 && c < 0.5) thrust = c < 0.13 ? ease.out(c / 0.13) : 1 - ease.inOut((c - 0.13) / 0.37);
      }
      const s = lay[mode].s;
      points.position = [origin[0] - thrust * s * 0.07, origin[1] + thrust * s * 0.02, thrust * s * 0.3];
      /* Der Ursprung liegt abseits der Kameraachse: Tiefe beim Jab ausgleichen */
      if (thrust) { const f = 1 - points.position[2] / D; points.position[0] *= f; points.position[1] *= f; }
      points.rotation[1] = still ? 0 : Math.sin(swayT * 0.5) * (mode === 'fight' ? 0.22 : 0.1) + px * (mode === 'fight' ? 0.2 : 0.12);
      points.rotation[0] = 0.12 - py * 0.07;
      points.time = t;

      if (dustMix < 1) { dustMix = Math.min(1, dustMix + dt / 1.6); dust.mix = dustMix; }
      dust.time = still ? 0 : t * 0.32;
      dust.rotation[1] = still ? 0 : Math.sin(t * 0.07) * 0.09 + px * 0.04;

      const over = live && !hit && !open;
      let force = over ? (mode === 'fight' ? 92 : 24) / H : 0, radius = (mode === 'fight' ? 250 : 150) / H, at0 = [ptr.nx, ptr.ny];
      if (hit) {
        hit.t += dt;
        const k = hit.t / 0.5;
        if (k >= 1) hit = null;
        else { at0 = [(hit.x / W) * 2 - 1, 1 - (hit.y / H) * 2]; force = (150 / H) * (1 - k); radius = (90 + ease.out(k) * 720) / H; }
      }
      points.force = dust.force = still ? 0 : damp(points.force === 0.12 ? 0 : points.force, force, hit ? 40 : 7, dt);
      points.radius = dust.radius = radius;
      if (over || hit) points.pointer = dust.pointer = at0;

      R.render(scene, cam);
    }
    drawFx(dt, settled);
    placeSpots(settled);
  }

  let pending = 0;
  const later = () => { clearTimeout(pending); pending = setTimeout(relayout, 60); };
  new ResizeObserver(later).observe(root);
  new ResizeObserver(later).observe(anchor);
  document.fonts?.ready.then(later);

  bx.loop(root, frame);
}
