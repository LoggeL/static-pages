// Geometriebausteine. Flächengrenzen werden exakt in die Rasterzellen geschnitten, damit Wiese,
// Kies, Pflaster und Asphalt scharfe Kanten haben, ohne übereinanderliegende Flächen.
import * as THREE from 'three';

export function gridLines(a, b, d0, d1, fine, coarse) {
  const out = [a];
  let x = a;
  while (x < b - 1e-6) {
    const dense = x >= d0 - 1e-6 && x < d1 - 1e-6;
    const step = dense ? fine : coarse;
    let next = x + step;
    if (x < d0 - 1e-6 && next > d0) next = d0;
    if (dense && next > d1) next = d1;
    if (next > b - step * 0.3) next = b;
    out.push(next);
    x = next;
  }
  return out;
}

function segmentHitsCell(a, b, x0, z0, x1, z1) {
  let t0 = 0, t1 = 1;
  const d = [b[0] - a[0], b[1] - a[1]];
  const lim = [[-d[0], a[0] - x0], [d[0], x1 - a[0]], [-d[1], a[1] - z0], [d[1], z1 - a[1]]];
  for (const [p, q] of lim) {
    if (Math.abs(p) < 1e-12) { if (q < 1e-6) return false; continue; }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t1 - t0 < 1e-7) return false;
  }
  return true;
}

function splitConvex(poly, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
  const s = poly.map((p) => (dx * (p[1] - a[1]) - dz * (p[0] - a[0])) / len);
  if (s.every((v) => v > -1e-5) || s.every((v) => v < 1e-5)) return [poly];
  const pos = [], neg = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const sp = s[i], sq = s[(i + 1) % poly.length];
    if (sp >= 0) pos.push(p);
    if (sp <= 0) neg.push(p);
    if ((sp > 0 && sq < 0) || (sp < 0 && sq > 0)) {
      const t = sp / (sp - sq);
      const m = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      pos.push(m);
      neg.push(m);
    }
  }
  return [pos, neg].filter((pl) => pl.length >= 3);
}

// Rasterzellen an den Segmenten teilen und je Teilstück die Region bestimmen.
// Ergebnis: Map Region -> [x, z, x, z, …] (Dreiecke, von oben gegen den Uhrzeigersinn).
export function partition(xs, zs, segments, classify, limit = null) {
  const cellSegs = new Map();
  const nx = xs.length - 1;
  for (const [a, b] of segments) {
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[1], b[1]), z1 = Math.max(a[1], b[1]);
    for (let i = 0; i < zs.length - 1; i++) {
      if (zs[i + 1] < z0 || zs[i] > z1) continue;
      for (let j = 0; j < nx; j++) {
        if (xs[j + 1] < x0 || xs[j] > x1) continue;
        if (!segmentHitsCell(a, b, xs[j], zs[i], xs[j + 1], zs[i + 1])) continue;
        const key = i * nx + j;
        if (!cellSegs.has(key)) cellSegs.set(key, []);
        cellSegs.get(key).push([a, b]);
      }
    }
  }
  const out = new Map();
  for (let i = 0; i < zs.length - 1; i++) {
    for (let j = 0; j < nx; j++) {
      if (limit && (xs[j + 1] < limit.x0 || xs[j] > limit.x1 || zs[i + 1] < limit.z0 || zs[i] > limit.z1)) continue;
      let pieces = [[[xs[j], zs[i]], [xs[j], zs[i + 1]], [xs[j + 1], zs[i + 1]], [xs[j + 1], zs[i]]]];
      for (const [a, b] of cellSegs.get(i * nx + j) || []) pieces = pieces.flatMap((p) => splitConvex(p, a, b));
      for (const piece of pieces) {
        let cx = 0, cz = 0;
        for (const p of piece) { cx += p[0]; cz += p[1]; }
        const region = classify(cx / piece.length, cz / piece.length);
        if (region == null) continue;
        if (!out.has(region)) out.set(region, []);
        const buf = out.get(region);
        for (let k = 1; k < piece.length - 1; k++) {
          buf.push(piece[0][0], piece[0][1], piece[k][0], piece[k][1], piece[k + 1][0], piece[k + 1][1]);
        }
      }
    }
  }
  return out;
}

export function geometryFrom(pos, normals, uvs, colors) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (normals) g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  if (uvs) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  if (!normals) g.computeVertexNormals();
  return g;
}

// Auf das Gelände gelegte Fläche; UV in Metern, Normalen aus dem Höhenverlauf.
export function drape(tris, height, offset = 0) {
  const pos = [], nor = [], uv = [];
  const e = 0.3;
  for (let i = 0; i < tris.length; i += 2) {
    const x = tris[i], z = tris[i + 1];
    pos.push(x, height(x, z) + offset, z);
    const dx = (height(x + e, z) - height(x - e, z)) / (2 * e);
    const dz = (height(x, z + e) - height(x, z - e)) / (2 * e);
    const len = Math.hypot(dx, 1, dz);
    nor.push(-dx / len, 1 / len, -dz / len);
    uv.push(x, z);
  }
  return geometryFrom(pos, nor, uv);
}

// Linienzug in gleichmäßige Stücke teilen: [[x, z, s], …]
export function resample(points, step) {
  const out = [];
  let s = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(len / step));
    for (let k = i ? 1 : 0; k <= n; k++) {
      out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, s + (len * k) / n]);
    }
    s += len;
  }
  return out;
}

// Flache Bänder entlang mehrerer Linienzüge, dem Gelände folgend.
export function ribbons(lines, width, height, offset, { step = 0.25, keep = null, dash = null } = {}) {
  const tris = [];
  const h = width / 2;
  for (const line of lines) {
    const pts = resample(line, step);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
      if (len < 1e-6) continue;
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      if (keep && !keep(mx, mz)) continue;
      if (dash && ((a[2] + b[2]) / 2) % (dash[0] + dash[1]) > dash[0]) continue;
      const ux = dx / len, uz = dz / len, nx = -uz * h, nz = ux * h;
      // leicht überlappen, damit an Knicken keine Kerben entstehen
      const e = Math.min(h, len);
      const ax = a[0] - ux * e * 0.5, az = a[1] - uz * e * 0.5, bx = b[0] + ux * e * 0.5, bz = b[1] + uz * e * 0.5;
      tris.push(ax + nx, az + nz, ax - nx, az - nz, bx - nx, bz - nz, ax + nx, az + nz, bx - nx, bz - nz, bx + nx, bz + nz);
    }
  }
  return drape(tris, height, offset);
}

// Anschnitt-Wände entlang eines von oben gegen den Uhrzeigersinn laufenden Rings.
// bands: [{ d0, d1|null (bis baseY), top: THREE.Color, bottom: THREE.Color }] in Tiefe unter Gelände.
export function cutFaces(ring, height, baseY, bands) {
  const pos = [], nor = [], col = [], uv = [];
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
    if (len < 1e-6) continue;
    const n = [-dz / len, 0, dx / len];
    const ha = height(a[0], a[1]), hb = height(b[0], b[1]);
    for (const band of bands) {
      const at = Math.max(baseY, ha - band.d0), bt = Math.max(baseY, hb - band.d0);
      const ab = band.d1 == null ? baseY : Math.max(baseY, ha - band.d1);
      const bb = band.d1 == null ? baseY : Math.max(baseY, hb - band.d1);
      const quad = [[a, ab, s, band.bottom], [b, bb, s + len, band.bottom], [b, bt, s + len, band.top], [a, at, s, band.top]];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const [p, y, u, c] = quad[k];
        pos.push(p[0], y, p[1]);
        nor.push(...n);
        col.push(c.r, c.g, c.b);
        uv.push(u, y);
      }
    }
    s += len;
  }
  return geometryFrom(pos, nor, uv, col);
}
