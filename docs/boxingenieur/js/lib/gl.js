/* bx/gl — eigene, kleine WebGL2-Engine der Seite. Keine Abhängigkeiten.
   Koordinaten: rechtshändig, y nach oben. Winkel in Radiant. Farben: '#rrggbb' oder [r,g,b] 0..1.

   Szene:     const R = createRenderer(canvas)   // null, wenn WebGL2 fehlt -> Fallback zeigen!
              const scene = new Scene({ sky, ground, sun:{dir,color}, lights:[{position,color,range}], fog:{color,near,far} })
              const cam = new Camera({ fov, position:[x,y,z], target:[x,y,z] })
              const m = new Mesh(box(1,1,1), material({ color:'#c2f970' })); scene.add(m)
              m.position/rotation/scale sind veränderbare Arrays [x,y,z]; m.visible; m.add(child)
              R.render(scene, cam)   // passt Canvas-Größe/DPR selbst an
*/

/* ---------- Vektoren ---------- */
export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};

export function color(c) {
  if (Array.isArray(c)) return c;
  let s = String(c).replace('#', '');
  if (s.length === 3) s = s.replace(/./g, '$&$&');
  const n = parseInt(s, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/* ---------- Matrizen (column-major) ---------- */
export const M = {
  identity: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  multiply(a, b, out = new Float32Array(16)) {
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      for (let r = 0; r < 4; r++) out[c * 4 + r] = a[r] * b0 + a[4 + r] * b1 + a[8 + r] * b2 + a[12 + r] * b3;
    }
    return out;
  },
  perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
  },
  lookAt(eye, target, up = [0, 1, 0]) {
    const z = V.norm(V.sub(eye, target));
    let x = V.cross(up, z);
    if (V.len(x) < 1e-6) x = [1, 0, 0];
    x = V.norm(x);
    const y = V.cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, eye), -V.dot(y, eye), -V.dot(z, eye), 1]);
  },
  /* Rotationsreihenfolge: Ry * Rx * Rz (Gieren, Nicken, Rollen) */
  compose(p, r, s, out = new Float32Array(16)) {
    const cx = Math.cos(r[0]), sx = Math.sin(r[0]), cy = Math.cos(r[1]), sy = Math.sin(r[1]), cz = Math.cos(r[2]), sz = Math.sin(r[2]);
    const S = typeof s === 'number' ? [s, s, s] : s;
    out[0] = (cy * cz + sy * sx * sz) * S[0]; out[1] = cx * sz * S[0]; out[2] = (-sy * cz + cy * sx * sz) * S[0]; out[3] = 0;
    out[4] = (-cy * sz + sy * sx * cz) * S[1]; out[5] = cx * cz * S[1]; out[6] = (sy * sz + cy * sx * cz) * S[1]; out[7] = 0;
    out[8] = sy * cx * S[2]; out[9] = -sx * S[2]; out[10] = cy * cx * S[2]; out[11] = 0;
    out[12] = p[0]; out[13] = p[1]; out[14] = p[2]; out[15] = 1;
    return out;
  },
  invert(m) {
    const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return M.identity();
    det = 1 / det;
    return new Float32Array([
      (a11 * b11 - a12 * b10 + a13 * b09) * det, (a02 * b10 - a01 * b11 - a03 * b09) * det, (a31 * b05 - a32 * b04 + a33 * b03) * det, (a22 * b04 - a21 * b05 - a23 * b03) * det,
      (a12 * b08 - a10 * b11 - a13 * b07) * det, (a00 * b11 - a02 * b08 + a03 * b07) * det, (a32 * b02 - a30 * b05 - a33 * b01) * det, (a20 * b05 - a22 * b02 + a23 * b01) * det,
      (a10 * b10 - a11 * b08 + a13 * b06) * det, (a01 * b08 - a00 * b10 - a03 * b06) * det, (a30 * b04 - a31 * b02 + a33 * b00) * det, (a21 * b02 - a20 * b04 - a23 * b00) * det,
      (a11 * b07 - a10 * b09 - a12 * b06) * det, (a00 * b09 - a01 * b07 + a02 * b06) * det, (a31 * b01 - a30 * b03 - a32 * b00) * det, (a20 * b03 - a21 * b01 + a22 * b00) * det,
    ]);
  },
  point(m, p) {
    const x = p[0], y = p[1], z = p[2], w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w];
  },
  dir(m, p) {
    return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]];
  },
  normal(m, out = new Float32Array(9)) {
    const a = [m[0], m[1], m[2]], b = [m[4], m[5], m[6]], c = [m[8], m[9], m[10]];
    const x = V.cross(b, c), y = V.cross(c, a), z = V.cross(a, b), d = V.dot(a, x) || 1;
    for (let i = 0; i < 3; i++) { out[i] = x[i] / d; out[3 + i] = y[i] / d; out[6 + i] = z[i] / d; }
    return out;
  },
};

/* ---------- Geometrien: {positions, normals, uvs, indices} ---------- */
function geo(p, n, u, i) {
  return { positions: new Float32Array(p), normals: new Float32Array(n), uvs: new Float32Array(u), indices: new Uint32Array(i), version: 0 };
}
function grid(cols, rows, fn) {
  const p = [], n = [], u = [], idx = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const v = fn(i / cols, j / rows);
    p.push(...v[0]); n.push(...v[1]); u.push(i / cols, j / rows);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  return geo(p, n, u, idx);
}

export function plane(w = 1, h = 1, cols = 1, rows = 1) {
  return grid(cols, rows, (u, v) => [[(u - 0.5) * w, (v - 0.5) * h, 0], [0, 0, 1]]);
}
export function box(w = 1, h = 1, d = 1) {
  const s = [w / 2, h / 2, d / 2];
  const faces = [[[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
    [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]]];
  const p = [], n = [], u = [], idx = [];
  faces.forEach(([N, T, B], f) => {
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      for (let k = 0; k < 3; k++) p.push((N[k] + T[k] * a + B[k] * b) * s[k]);
      n.push(...N); u.push((a + 1) / 2, (b + 1) / 2);
    }
    const o = f * 4; idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  });
  return geo(p, n, u, idx);
}
export function sphere(r = 0.5, cols = 32, rows = 20) {
  return grid(cols, rows, (u, v) => {
    const t = u * Math.PI * 2, f = v * Math.PI - Math.PI / 2;
    const d = [Math.cos(f) * Math.cos(t), Math.sin(f), -Math.cos(f) * Math.sin(t)];
    return [V.scale(d, r), d];
  });
}
/* Rotationskörper. profile = [[radius, y], ...] von unten nach oben. Punkt doppeln = harte Kante. */
export function lathe(profile, seg = 40, arc = Math.PI * 2) {
  const L = profile.length;
  const segN = [];
  for (let i = 0; i < L - 1; i++) {
    const dr = profile[i + 1][0] - profile[i][0], dy = profile[i + 1][1] - profile[i][1], l = Math.hypot(dr, dy);
    segN.push(l < 1e-6 ? null : [dy / l, -dr / l]);
  }
  const vn = profile.map((_, i) => {
    const a = segN[i - 1], b = segN[i];
    const x = (a ? a[0] : 0) + (b ? b[0] : 0), y = (a ? a[1] : 0) + (b ? b[1] : 0), l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  });
  const p = [], n = [], u = [], idx = [];
  for (let j = 0; j <= seg; j++) {
    const t = (j / seg) * arc, c = Math.cos(t), s = -Math.sin(t);
    for (let i = 0; i < L; i++) {
      p.push(profile[i][0] * c, profile[i][1], profile[i][0] * s);
      n.push(vn[i][0] * c, vn[i][1], vn[i][0] * s);
      u.push(j / seg, i / (L - 1));
    }
  }
  for (let j = 0; j < seg; j++) for (let i = 0; i < L - 1; i++) {
    const a = j * L + i, b = a + L;
    idx.push(a, b, b + 1, a, b + 1, a + 1);
  }
  return geo(p, n, u, idx);
}
export function cylinder(rTop = 0.5, rBottom = 0.5, h = 1, seg = 32, { open = false } = {}) {
  const side = [[rBottom, -h / 2], [rTop, h / 2]];
  return lathe(open ? side : [[0, -h / 2], [rBottom, -h / 2], ...side, [rTop, h / 2], [0, h / 2]], seg);
}
/* Torus liegt in der XY-Ebene. */
export function torus(R = 1, r = 0.25, seg = 48, tubeSeg = 16, arc = Math.PI * 2) {
  return grid(seg, tubeSeg, (u, v) => {
    const a = u * arc, b = v * Math.PI * 2;
    const n = [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)];
    return [[R * Math.cos(a) + r * n[0], R * Math.sin(a) + r * n[1], r * n[2]], n];
  });
}
/* Rohr/Seil entlang von Punkten [[x,y,z],...]. */
export function tube(points, radius = 0.05, radial = 10, { closed = false } = {}) {
  const pts = closed ? [...points, points[0]] : points, L = pts.length;
  const tang = pts.map((_, i) => {
    const a = pts[closed ? (i - 1 + L - 1) % (L - 1) : Math.max(0, i - 1)];
    const b = pts[closed ? (i + 1) % (L - 1) : Math.min(L - 1, i + 1)];
    return V.norm(V.sub(b, a));
  });
  let normal = V.norm(V.cross(tang[0], Math.abs(tang[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const p = [], n = [], u = [], idx = [];
  for (let i = 0; i < L; i++) {
    const t = tang[i];
    normal = V.norm(V.sub(normal, V.scale(t, V.dot(normal, t))));
    const bin = V.cross(t, normal);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const d = V.add(V.scale(normal, Math.cos(a)), V.scale(bin, Math.sin(a)));
      p.push(...V.add(pts[i], V.scale(d, radius))); n.push(...d); u.push(i / (L - 1), j / radial);
    }
  }
  const row = radial + 1;
  for (let i = 0; i < L - 1; i++) for (let j = 0; j < radial; j++) {
    const a = i * row + j, b = a + row;
    idx.push(a, b, b + 1, a, b + 1, a + 1);
  }
  return geo(p, n, u, idx);
}
function triangulate(poly) {
  const area = poly.reduce((s, a, i) => { const b = poly[(i + 1) % poly.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
  const ids = poly.map((_, i) => i);
  if (area < 0) ids.reverse();
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const tris = [];
  let guard = 0;
  while (ids.length > 3 && guard++ < 2000) {
    let cut = false;
    for (let i = 0; i < ids.length; i++) {
      const ia = ids[(i - 1 + ids.length) % ids.length], ib = ids[i], ic = ids[(i + 1) % ids.length];
      const a = poly[ia], b = poly[ib], c = poly[ic];
      if (cr(a, b, c) <= 0) continue;
      if (ids.some((k) => k !== ia && k !== ib && k !== ic && cr(a, b, poly[k]) >= 0 && cr(b, c, poly[k]) >= 0 && cr(c, a, poly[k]) >= 0)) continue;
      tris.push(ia, ib, ic); ids.splice(i, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (ids.length === 3) tris.push(...ids);
  return { tris, area };
}
/* 2D-Kontur [[x,y],...] zu Körper der Tiefe depth (entlang z, zentriert). */
export function extrude(shape, depth = 0.2) {
  const { tris, area } = triangulate(shape);
  const p = [], n = [], u = [], idx = [];
  const xs = shape.map((s) => s[0]), ys = shape.map((s) => s[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 || 1, h = Math.max(...ys) - y0 || 1;
  for (const [z, nz] of [[depth / 2, 1], [-depth / 2, -1]]) {
    const o = p.length / 3;
    for (const [x, y] of shape) { p.push(x, y, z); n.push(0, 0, nz); u.push((x - x0) / w, (y - y0) / h); }
    for (const t of tris) idx.push(o + t);
  }
  for (let i = 0; i < shape.length; i++) {
    const a = shape[i], b = shape[(i + 1) % shape.length];
    const s = area >= 0 ? 1 : -1, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = ((b[1] - a[1]) / l) * s, ny = (-(b[0] - a[0]) / l) * s, o = p.length / 3;
    p.push(a[0], a[1], depth / 2, b[0], b[1], depth / 2, b[0], b[1], -depth / 2, a[0], a[1], -depth / 2);
    for (let k = 0; k < 4; k++) n.push(nx, ny, 0);
    u.push(0, 1, 1, 1, 1, 0, 0, 0);
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  return geo(p, n, u, idx);
}
/* Geometrie verschieben/drehen/skalieren (neue Kopie) */
export function transform(g, { position = [0, 0, 0], rotation = [0, 0, 0], scale = 1 } = {}) {
  const m = M.compose(position, rotation, scale), nm = M.normal(m);
  const p = [], n = [];
  for (let i = 0; i < g.positions.length; i += 3) {
    p.push(...M.point(m, [g.positions[i], g.positions[i + 1], g.positions[i + 2]]));
    const x = g.normals[i], y = g.normals[i + 1], z = g.normals[i + 2];
    n.push(...V.norm([nm[0] * x + nm[3] * y + nm[6] * z, nm[1] * x + nm[4] * y + nm[7] * z, nm[2] * x + nm[5] * y + nm[8] * z]));
  }
  return geo(p, n, g.uvs, g.indices);
}
/* Mehrere Geometrien zu einer (weniger Draw-Calls) */
export function merge(list) {
  const p = [], n = [], u = [], idx = [];
  for (const g of list) {
    const o = p.length / 3;
    for (const v of g.positions) p.push(v);
    for (const v of g.normals) n.push(v);
    for (const v of g.uvs) u.push(v);
    for (const v of g.indices) idx.push(v + o);
  }
  return geo(p, n, u, idx);
}
/* n Punkte zufällig auf der Oberfläche einer Geometrie (für Partikelformen) */
export function sampleSurface(g, count) {
  const P = g.positions, I = g.indices, areas = [];
  let total = 0;
  const at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  for (let t = 0; t < I.length; t += 3) {
    const a = at(I[t]);
    total += V.len(V.cross(V.sub(at(I[t + 1]), a), V.sub(at(I[t + 2]), a))) / 2;
    areas.push(total);
  }
  const out = new Float32Array(count * 3);
  for (let k = 0; k < count; k++) {
    const r = Math.random() * total;
    let lo = 0, hi = areas.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (areas[mid] < r) lo = mid + 1; else hi = mid; }
    const a = at(I[lo * 3]), b = at(I[lo * 3 + 1]), c = at(I[lo * 3 + 2]);
    let u = Math.random(), v = Math.random();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    for (let j = 0; j < 3; j++) out[k * 3 + j] = a[j] + (b[j] - a[j]) * u + (c[j] - a[j]) * v;
  }
  return out;
}

/* ---------- Texturen & Material ---------- */
export function texture(source) {
  const t = { source: null, version: 0, ready: false };
  t.update = () => { t.version++; };
  if (typeof source === 'string') {
    const img = new Image();
    img.onload = () => { t.source = img; t.ready = true; t.version++; };
    img.src = source;
  } else if (source) {
    t.source = source; t.ready = true; t.version = 1;
  }
  return t;
}
/* Text als Textur (für Beschriftungen in 3D). Liefert {tex, aspect, canvas, set(text)} */
export function textTexture(text, { size = 96, weight = 800, font = 'Manrope, system-ui, sans-serif', color: col = '#ffffff', background = null, pad = 24, width = 0 } = {}) {
  const c = document.createElement('canvas'), x = c.getContext('2d');
  const tex = texture(c);
  const out = { tex, canvas: c, aspect: 1 };
  out.set = (str) => {
    x.font = `${weight} ${size}px ${font}`;
    const lines = String(str).split('\n');
    c.width = width || Math.ceil(Math.max(...lines.map((l) => x.measureText(l).width)) + pad * 2);
    c.height = Math.ceil(lines.length * size * 1.2 + pad * 2);
    x.font = `${weight} ${size}px ${font}`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    if (background) { x.fillStyle = background; x.fillRect(0, 0, c.width, c.height); }
    x.fillStyle = col;
    lines.forEach((l, i) => x.fillText(l, c.width / 2, pad + size * 1.2 * (i + 0.5)));
    out.aspect = c.width / c.height;
    tex.update();
  };
  out.set(text);
  document.fonts?.ready.then(() => out.set(text));
  return out;
}
export function material(o = {}) {
  return {
    color: '#ffffff', emissive: '#000000', metal: 0, shine: 40, spec: 0.3, rim: 0.12, rimColor: '#c2f970',
    opacity: 1, unlit: false, map: null, doubleSide: false, additive: false, depthWrite: true, depthTest: true, ...o,
  };
}

/* ---------- Szenenbaum ---------- */
export class Node3D {
  constructor() {
    this.position = [0, 0, 0]; this.rotation = [0, 0, 0]; this.scale = [1, 1, 1];
    this.visible = true; this.children = []; this.parent = null;
    this.matrix = M.identity(); this.world = M.identity();
  }
  add(...nodes) { for (const n of nodes) { n.parent?.remove(n); n.parent = this; this.children.push(n); } return this; }
  remove(n) { const i = this.children.indexOf(n); if (i >= 0) { this.children.splice(i, 1); n.parent = null; } return this; }
  updateWorld(parent) {
    M.compose(this.position, this.rotation, this.scale, this.matrix);
    if (parent) M.multiply(parent, this.matrix, this.world); else this.world.set(this.matrix);
    for (const c of this.children) c.updateWorld(this.world);
  }
  traverse(fn) { if (!this.visible) return; fn(this); for (const c of this.children) c.traverse(fn); }
}
export class Group extends Node3D {}
export class Mesh extends Node3D {
  constructor(geometry, mat = material()) { super(); this.geometry = geometry; this.material = mat; this.isMesh = true; }
}
/* Liniensegmente: positions = [x1,y1,z1, x2,y2,z2, ...], colors optional je Vertex */
export class Lines extends Node3D {
  constructor({ positions, colors = null, color: col = '#c2f970', opacity = 1, additive = false }) {
    super();
    this.isLines = true; this.color = col; this.opacity = opacity; this.additive = additive;
    this.set(positions, colors);
  }
  set(positions, colors = this.colors) {
    this.positions = positions instanceof Float32Array ? positions : new Float32Array(positions);
    this.colors = colors ? (colors instanceof Float32Array ? colors : new Float32Array(colors)) : null;
    this.version = (this.version || 0) + 1;
  }
}
/* GPU-Partikel mit Morphing (A -> B), Zeigerabstoßung und Flimmern.
   Veränderbar: mix 0..1, burst, jitter, size (Welt-Einheiten), opacity, pointer [ndcX,ndcY], force, radius, time */
export class Points extends Node3D {
  constructor({ positions, colors = null, color: col = '#c2f970', sizes = null, size = 0.03, opacity = 1, additive = true }) {
    super();
    this.isPoints = true;
    this.count = positions.length / 3;
    this.a = new Float32Array(positions); this.b = new Float32Array(positions);
    this.ca = colors ? new Float32Array(colors) : fill(this.count, color(col));
    this.cb = new Float32Array(this.ca);
    this.data = new Float32Array(this.count * 2);
    for (let i = 0; i < this.count; i++) { this.data[i * 2] = Math.random(); this.data[i * 2 + 1] = sizes ? sizes[i] : 0.6 + Math.random() * 0.8; }
    Object.assign(this, { size, opacity, additive, mix: 1, burst: 0.25, jitter: 0.006, pointer: [9, 9], force: 0.12, radius: 0.3, time: 0, version: 1 });
  }
  /* Neue Zielform. Aktueller Zwischenstand wird Startform, danach mix von 0 nach 1 animieren. */
  morphTo(positions, colors = null) {
    for (let i = 0; i < this.count; i++) {
      let m = Math.min(1, Math.max(0, this.mix * 1.6 - this.data[i * 2] * 0.6));
      m = m * m * (3 - 2 * m);
      for (let k = 0; k < 3; k++) {
        const j = i * 3 + k;
        this.a[j] += (this.b[j] - this.a[j]) * m;
        this.ca[j] += (this.cb[j] - this.ca[j]) * m;
      }
    }
    for (let j = 0; j < this.b.length; j++) this.b[j] = positions[j % positions.length];
    if (colors) for (let j = 0; j < this.cb.length; j++) this.cb[j] = colors[j % colors.length];
    else this.cb.set(this.ca);
    this.mix = 0; this.version++;
  }
}
function fill(n, c) { const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); return a; }

export class Scene extends Node3D {
  constructor({ sky = '#9fb6aa', ground = '#141c19', sun = { dir: [0.5, 0.8, 0.6], color: '#ffffff' }, lights = [], fog = null } = {}) {
    super();
    Object.assign(this, { sky, ground, sun, lights, fog });
  }
}

export class Camera {
  constructor({ fov = 45, near = 0.1, far = 100, position = [0, 0, 5], target = [0, 0, 0] } = {}) {
    Object.assign(this, { fov, near, far, position, target, aspect: 1, width: 1, height: 1 });
    this.update(1);
  }
  update(aspect = this.aspect) {
    this.aspect = aspect;
    this.view = M.lookAt(this.position, this.target);
    this.proj = M.perspective((this.fov * Math.PI) / 180, aspect, this.near, this.far);
    this.viewProj = M.multiply(this.proj, this.view);
  }
  /* Weltpunkt -> CSS-Pixel im Canvas (für HTML-Labels) */
  project(p) {
    const m = this.viewProj;
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    const [x, y, z] = M.point(m, p);
    return { x: (x * 0.5 + 0.5) * this.width, y: (-y * 0.5 + 0.5) * this.height, z, visible: w > 0 && z < 1 };
  }
  ray(ndcX, ndcY) {
    const inv = M.invert(this.viewProj);
    const a = M.point(inv, [ndcX, ndcY, -1]), b = M.point(inv, [ndcX, ndcY, 1]);
    return { origin: a, dir: V.norm(V.sub(b, a)) };
  }
}

/* Trefferprüfung: liefert {mesh, point, distance} oder null. ndc: -1..1, y nach oben */
export function raycast(camera, ndcX, ndcY, meshes) {
  const ray = camera.ray(ndcX, ndcY);
  let best = null;
  const test = (mesh) => {
    if (!mesh.visible) return;
    mesh.children.forEach(test);
    if (!mesh.isMesh) return;
    const inv = M.invert(mesh.world);
    const o = M.point(inv, ray.origin), d = M.dir(inv, ray.dir);
    const P = mesh.geometry.positions, I = mesh.geometry.indices;
    for (let t = 0; t < I.length; t += 3) {
      const at = (k) => [P[I[t + k] * 3], P[I[t + k] * 3 + 1], P[I[t + k] * 3 + 2]];
      const a = at(0), e1 = V.sub(at(1), a), e2 = V.sub(at(2), a), pv = V.cross(d, e2), det = V.dot(e1, pv);
      if (Math.abs(det) < 1e-10) continue;
      const tv = V.sub(o, a), u = V.dot(tv, pv) / det;
      if (u < 0 || u > 1) continue;
      const qv = V.cross(tv, e1), v = V.dot(d, qv) / det;
      if (v < 0 || u + v > 1) continue;
      const dist = V.dot(e2, qv) / det;
      if (dist > 0 && (!best || dist < best.distance)) best = { mesh, distance: dist, point: V.add(ray.origin, V.scale(ray.dir, dist)) };
    }
  };
  (Array.isArray(meshes) ? meshes : [meshes]).forEach(test);
  return best;
}

/* ---------- Shader ---------- */
const MESH_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal; layout(location=2) in vec2 aUv;
uniform mat4 uModel, uViewProj; uniform mat3 uNormalMat;
out vec3 vW; out vec3 vN; out vec2 vUv;
void main(){ vec4 w=uModel*vec4(aPos,1.0); vW=w.xyz; vN=uNormalMat*aNormal; vUv=aUv; gl_Position=uViewProj*w; }`;
const MESH_FS = `#version 300 es
precision highp float;
in vec3 vW; in vec3 vN; in vec2 vUv; out vec4 o;
uniform vec3 uColor, uEmissive, uCam, uSky, uGround, uSunDir, uSunColor, uRimColor, uFogColor;
uniform float uOpacity, uShine, uSpec, uRim, uUnlit, uMetal, uUseTex, uDouble, uFogNear, uFogFar;
uniform vec3 uLPos[4]; uniform vec3 uLColor[4]; uniform float uLRange[4]; uniform int uLCount;
uniform sampler2D uTex;
void main(){
  vec4 base=vec4(uColor,uOpacity);
  if(uUseTex>0.5) base*=texture(uTex,vUv);
  if(base.a<0.004) discard;
  vec3 col;
  if(uUnlit>0.5){ col=base.rgb+uEmissive; }
  else {
    vec3 N=normalize(vN), Vd=normalize(uCam-vW);
    if(uDouble>0.5 && dot(N,Vd)<0.0) N=-N;
    vec3 diff=mix(uGround,uSky,N.y*0.5+0.5)*0.75, spec=vec3(0.0);
    vec3 L=normalize(uSunDir); float nl=max(dot(N,L),0.0);
    diff+=uSunColor*nl*0.85;
    spec+=uSunColor*pow(max(dot(N,normalize(L+Vd)),0.0),uShine)*step(0.001,nl);
    for(int i=0;i<4;i++){
      if(i>=uLCount) break;
      vec3 d=uLPos[i]-vW; float len=length(d); vec3 l=d/max(len,0.0001);
      float att=clamp(1.0-len/uLRange[i],0.0,1.0); att*=att;
      float k=max(dot(N,l),0.0);
      diff+=uLColor[i]*k*att*1.6;
      spec+=uLColor[i]*pow(max(dot(N,normalize(l+Vd)),0.0),uShine)*att*step(0.001,k);
    }
    col=base.rgb*diff + spec*uSpec*mix(vec3(1.0),base.rgb,uMetal);
    if(uMetal>0.0){
      vec3 r=reflect(-Vd,N);
      vec3 env=mix(uGround*0.6,uSky,smoothstep(-0.4,0.8,r.y));
      env+=vec3(1.0,0.95,0.85)*pow(max(dot(r,normalize(vec3(0.6,0.5,0.6))),0.0),12.0)*0.9;
      env+=vec3(0.7,0.85,1.0)*pow(max(dot(r,normalize(vec3(-0.8,0.2,0.4))),0.0),24.0)*0.6;
      env+=smoothstep(0.08,0.0,abs(r.y-0.25))*0.25;
      col=mix(col, base.rgb*env*1.35 + spec*uSpec*base.rgb, uMetal);
    }
    col+=uRimColor*pow(1.0-clamp(dot(N,Vd),0.0,1.0),3.0)*uRim + uEmissive;
  }
  if(uFogFar>0.0) col=mix(col,uFogColor,smoothstep(uFogNear,uFogFar,length(uCam-vW)));
  o=vec4(col*base.a,base.a);
}`;
const LINE_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aColor;
uniform mat4 uModel, uViewProj; out vec3 vC;
void main(){ vC=aColor; gl_Position=uViewProj*uModel*vec4(aPos,1.0); }`;
const LINE_FS = `#version 300 es
precision mediump float; in vec3 vC; uniform float uOpacity; out vec4 o;
void main(){ o=vec4(vC*uOpacity,uOpacity); }`;
const POINT_VS = `#version 300 es
layout(location=0) in vec3 aA; layout(location=1) in vec3 aB; layout(location=2) in vec3 aCa; layout(location=3) in vec3 aCb; layout(location=4) in vec2 aData;
uniform mat4 uModel, uView, uProj;
uniform float uMix, uBurst, uJitter, uSize, uTime, uScale, uForce, uRadius, uAspect;
uniform vec2 uPointer;
out vec3 vC;
void main(){
  float s=aData.x;
  float m=clamp(uMix*1.6-s*0.6,0.0,1.0); m=m*m*(3.0-2.0*m);
  vec3 p=mix(aA,aB,m);
  p+=sin(m*3.14159265)*uBurst*vec3(sin(s*91.0+uTime),cos(s*57.0),sin(s*33.0));
  p+=uJitter*vec3(sin(uTime*1.3+s*40.0),cos(uTime*1.1+s*70.0),sin(uTime*0.9+s*20.0));
  vec4 mv=uView*uModel*vec4(p,1.0);
  vec4 clip=uProj*mv;
  vec2 ndc=clip.xy/clip.w;
  vec2 d=ndc-uPointer; d.x*=uAspect;
  float dist=length(d);
  float push=uForce*(1.0-smoothstep(0.0,uRadius,dist));
  vec2 dir=dist>0.0001?d/dist:vec2(0.0,1.0);
  ndc+=vec2(dir.x/uAspect,dir.y)*push*(0.6+s*0.8);
  gl_Position=vec4(ndc*clip.w,clip.z,clip.w);
  gl_PointSize=max(1.0,uSize*aData.y*uScale/max(-mv.z,0.1));
  vC=mix(aCa,aCb,m)+push*1.5;
}`;
const POINT_FS = `#version 300 es
precision mediump float; in vec3 vC; uniform float uOpacity; out vec4 o;
void main(){
  float r=length(gl_PointCoord-0.5);
  float a=smoothstep(0.5,0.15,r)*uOpacity;
  if(a<0.01) discard;
  o=vec4(vC*a,a);
}`;

/* ---------- Renderer ---------- */
export function createRenderer(canvas, { alpha = true, maxDpr = 2 } = {}) {
  const gl = canvas.getContext('webgl2', { alpha, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;

  const compile = (vs, fs) => {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(prog));
    const u = {};
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(prog, i).name;
      u[name.replace('[0]', '')] = gl.getUniformLocation(prog, name);
    }
    return { prog, u };
  };
  const P = { mesh: compile(MESH_VS, MESH_FS), line: compile(LINE_VS, LINE_FS), point: compile(POINT_VS, POINT_FS) };
  const geos = new Map(), texs = new Map(), lines = new Map(), points = new Map();

  const buffer = (data, loc, size, usage) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    return b;
  };
  const freeEntry = (e) => { gl.deleteVertexArray(e.vao); e.buffers.forEach((b) => gl.deleteBuffer(b)); };
  const upload = (cache, key, version, build) => {
    let e = cache.get(key);
    if (e && e.version === version) { gl.bindVertexArray(e.vao); return e; }
    if (e) freeEntry(e);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    e = { vao, version, ...build() };
    cache.set(key, e);
    return e;
  };
  const geometry = (g) => upload(geos, g, g.version, () => {
    const usage = g.version ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW;
    const buffers = [buffer(g.positions, 0, 3, usage), buffer(g.normals, 1, 3, usage), buffer(g.uvs, 2, 2, usage)];
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.indices, usage);
    buffers.push(ib);
    return { buffers, count: g.indices.length };
  });
  const bindTexture = (t) => {
    let e = texs.get(t);
    if (!e) { e = { tex: gl.createTexture(), version: -1 }; texs.set(t, e); }
    gl.bindTexture(gl.TEXTURE_2D, e.tex);
    if (e.version !== t.version) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t.source);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      e.version = t.version;
    }
  };

  const R = {
    gl, canvas, width: 1, height: 1, dpr: 1,
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
      const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
      R.width = w; R.height = h; R.dpr = dpr;
    },
    render(scene, camera) {
      R.resize();
      camera.width = R.width; camera.height = R.height;
      camera.update(R.width / R.height);
      scene.updateWorld();
      const opaque = [], clear = [], lns = [], pts = [];
      scene.traverse((n) => {
        if (n.isMesh) (n.material.opacity < 1 || n.material.additive || n.material.map ? clear : opaque).push(n);
        else if (n.isLines) lns.push(n);
        else if (n.isPoints) pts.push(n);
      });
      const depthOf = (n) => { const v = camera.view, m = n.world; return v[2] * m[12] + v[6] * m[13] + v[10] * m[14] + v[14]; };
      clear.sort((a, b) => depthOf(a) - depthOf(b));

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND);
      const blend = (add) => gl.blendFunc(gl.ONE, add ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);

      const u = P.mesh.u;
      gl.useProgram(P.mesh.prog);
      gl.uniformMatrix4fv(u.uViewProj, false, camera.viewProj);
      gl.uniform3fv(u.uCam, camera.position);
      gl.uniform3fv(u.uSky, color(scene.sky));
      gl.uniform3fv(u.uGround, color(scene.ground));
      gl.uniform3fv(u.uSunDir, scene.sun.dir);
      gl.uniform3fv(u.uSunColor, color(scene.sun.color));
      const L = scene.lights.slice(0, 4);
      gl.uniform1i(u.uLCount, L.length);
      if (L.length) {
        gl.uniform3fv(u.uLPos, L.flatMap((l) => l.position));
        gl.uniform3fv(u.uLColor, L.flatMap((l) => color(l.color).map((c) => c * (l.intensity ?? 1))));
        gl.uniform1fv(u.uLRange, L.map((l) => l.range ?? 10));
      }
      gl.uniform3fv(u.uFogColor, color(scene.fog?.color || '#000'));
      gl.uniform1f(u.uFogNear, scene.fog?.near ?? 0);
      gl.uniform1f(u.uFogFar, scene.fog?.far ?? 0);

      const nm = new Float32Array(9);
      const drawMesh = (mesh) => {
        const m = mesh.material, tex = m.map?.ready ? m.map : null;
        if (m.map && !tex) return;
        const g = geometry(mesh.geometry);
        gl.uniformMatrix4fv(u.uModel, false, mesh.world);
        gl.uniformMatrix3fv(u.uNormalMat, false, M.normal(mesh.world, nm));
        gl.uniform3fv(u.uColor, color(m.color));
        gl.uniform3fv(u.uEmissive, color(m.emissive));
        gl.uniform3fv(u.uRimColor, color(m.rimColor));
        gl.uniform1f(u.uOpacity, m.opacity);
        gl.uniform1f(u.uShine, m.shine);
        gl.uniform1f(u.uSpec, m.spec);
        gl.uniform1f(u.uRim, m.rim);
        gl.uniform1f(u.uMetal, m.metal);
        gl.uniform1f(u.uUnlit, m.unlit ? 1 : 0);
        gl.uniform1f(u.uDouble, m.doubleSide ? 1 : 0);
        gl.uniform1f(u.uUseTex, tex ? 1 : 0);
        if (tex) bindTexture(tex);
        if (m.depthTest) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST);
        blend(m.additive);
        gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_INT, 0);
      };
      opaque.forEach(drawMesh);

      if (lns.length) {
        gl.useProgram(P.line.prog);
        gl.uniformMatrix4fv(P.line.u.uViewProj, false, camera.viewProj);
        gl.depthMask(false); gl.enable(gl.DEPTH_TEST);
        for (const l of lns) {
          const e = upload(lines, l, l.version, () => ({
            buffers: [buffer(l.positions, 0, 3, gl.DYNAMIC_DRAW), buffer(l.colors || fill(l.positions.length / 3, color(l.color)), 1, 3, gl.DYNAMIC_DRAW)],
            count: l.positions.length / 3,
          }));
          gl.uniformMatrix4fv(P.line.u.uModel, false, l.world);
          gl.uniform1f(P.line.u.uOpacity, l.opacity);
          blend(l.additive);
          gl.drawArrays(gl.LINES, 0, e.count);
        }
        gl.depthMask(true);
      }

      if (clear.length) {
        gl.useProgram(P.mesh.prog);
        for (const mesh of clear) {
          gl.depthMask(mesh.material.depthWrite && !mesh.material.additive);
          drawMesh(mesh);
        }
        gl.depthMask(true);
      }

      if (pts.length) {
        const pu = P.point.u;
        gl.useProgram(P.point.prog);
        gl.uniformMatrix4fv(pu.uView, false, camera.view);
        gl.uniformMatrix4fv(pu.uProj, false, camera.proj);
        gl.uniform1f(pu.uAspect, camera.aspect);
        gl.uniform1f(pu.uScale, canvas.height * 0.5 * camera.proj[5]);
        gl.enable(gl.DEPTH_TEST); gl.depthMask(false);
        for (const p of pts) {
          const e = upload(points, p, p.version, () => ({
            buffers: [buffer(p.a, 0, 3, gl.DYNAMIC_DRAW), buffer(p.b, 1, 3, gl.DYNAMIC_DRAW), buffer(p.ca, 2, 3, gl.DYNAMIC_DRAW), buffer(p.cb, 3, 3, gl.DYNAMIC_DRAW), buffer(p.data, 4, 2, gl.STATIC_DRAW)],
            count: p.count,
          }));
          gl.uniformMatrix4fv(pu.uModel, false, p.world);
          for (const [k, v] of [['uMix', p.mix], ['uBurst', p.burst], ['uJitter', p.jitter], ['uSize', p.size], ['uTime', p.time], ['uForce', p.force], ['uRadius', p.radius], ['uOpacity', p.opacity]]) gl.uniform1f(pu[k], v);
          gl.uniform2fv(pu.uPointer, p.pointer);
          blend(p.additive);
          gl.drawArrays(gl.POINTS, 0, e.count);
        }
        gl.depthMask(true);
      }
      gl.bindVertexArray(null);
    },
    dispose() {
      [geos, lines, points].forEach((c) => { c.forEach(freeEntry); c.clear(); });
      texs.forEach((e) => gl.deleteTexture(e.tex)); texs.clear();
    },
  };
  R.resize();
  return R;
}

/* Kamera per Ziehen umkreisen (horizontal; vertikal nur mit Maus, Touch scrollt die Seite).
   const o = orbit(canvas, cam, { radius:6, theta:0, phi:0.35 }); pro Frame o.update(dt) */
export function orbit(el, camera, opts = {}) {
  const s = {
    target: camera.target, radius: 6, theta: 0, phi: 0.3, minPhi: -0.05, maxPhi: 1.3,
    minTheta: -Infinity, maxTheta: Infinity, auto: 0, damping: 6, dragging: false, ...opts,
  };
  let vt = 0, vp = 0, lx = 0, ly = 0;
  el.style.touchAction = 'pan-y';
  el.style.cursor = 'grab';
  el.addEventListener('pointerdown', (e) => {
    s.dragging = true; lx = e.clientX; ly = e.clientY; vt = vp = 0;
    el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing';
  });
  el.addEventListener('pointermove', (e) => {
    if (!s.dragging) return;
    vt = -(e.clientX - lx) * 0.006;
    vp = e.pointerType === 'mouse' ? (e.clientY - ly) * 0.005 : 0;
    s.theta += vt; s.phi += vp; lx = e.clientX; ly = e.clientY;
  });
  const end = () => { s.dragging = false; el.style.cursor = 'grab'; };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  s.update = (dt = 0.016) => {
    if (!s.dragging) {
      const k = Math.exp(-s.damping * dt);
      vt *= k; vp *= k;
      s.theta += vt + s.auto * dt; s.phi += vp;
    }
    s.theta = Math.min(s.maxTheta, Math.max(s.minTheta, s.theta));
    s.phi = Math.min(s.maxPhi, Math.max(s.minPhi, s.phi));
    const t = s.target, c = Math.cos(s.phi);
    camera.position = [t[0] + Math.sin(s.theta) * c * s.radius, t[1] + Math.sin(s.phi) * s.radius, t[2] + Math.cos(s.theta) * c * s.radius];
    camera.target = t;
  };
  s.update(0);
  return s;
}
