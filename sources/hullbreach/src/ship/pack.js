import { WIDTH } from './builder.js';

/**
 * Turns the raw triangle lists of a ship class into the compact form that all hulls of the class share on the graphics card.
 *
 * vert    4 x uint32 per vertex: offset from the piece centre (3 x int16), normal (octahedral, 2 x int8), uv (2 x int16), ambient light (8 bit), piece number (24 bit)
 * piece   4 x uint32 per piece, read as a texture: centre in millimetres (3 x 21 bit), tint, seed, material, unit, inner, cell
 * index   triangles ordered by tier, then by cell in the order of `order`, so that a run of neighbouring cells is one range in every tier
 *
 * Positions are whole millimetres in the frame of the ship: equal positions stay equal in different plates, no cracks.
 */
export const CHUNK = 4;                // cells per edge of a block that is culled as a whole
export const PIECE_W = 2048;           // width of the piece texture
export const UV = 400;                 // steps per metre of the texture coordinates
export const EXT = WIDTH.length, TIERS = EXT * 2;      // tiers 0 to 5 are the outside, 6 to 11 the inside

const clamp16 = (v) => (v > 32767 ? 32767 : v < -32768 ? -32768 : v);

/** Octahedral normal in two signed bytes, nearest of the four neighbours. */
export function packNormal(x, y, z) {
  const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let u = x / l, v = y / l;
  if (z < 0) { const a = (1 - Math.abs(v)) * (u < 0 ? -1 : 1), b = (1 - Math.abs(u)) * (v < 0 ? -1 : 1); u = a; v = b; }
  const u0 = Math.floor(u * 127), v0 = Math.floor(v * 127), n = Math.hypot(x, y, z) || 1; let best = -2, out = 0;
  for (let i = 0; i < 4; i++) {
    const a = Math.min(127, u0 + (i & 1)), b = Math.min(127, v0 + (i >> 1)); let X = a / 127, Y = b / 127; const Z = 1 - Math.abs(X) - Math.abs(Y);
    if (Z < 0) { const p = (1 - Math.abs(Y)) * (X < 0 ? -1 : 1), q = (1 - Math.abs(X)) * (Y < 0 ? -1 : 1); X = p; Y = q; }
    const d = (X * x + Y * y + Z * z) / (Math.hypot(X, Y, Z) * n); if (d > best) { best = d; out = (a & 255) | (b & 255) << 8; }
  }
  return out;
}

/** The inverse of what is stored, for tests: { x, y, z, nx, ny, nz, u, v, ao, mat, tint, inner, seed, cell, cx, cy, cz } */
export function unpack(P, i, out = {}) {
  const a = P.vert, o = i * 4, id = a[o + 3] & 0xffffff, k = id * 4, K = P.piece, s = K[k + 2] >>> 3 & 3, cx = (K[k] | 0) >> 11, cy = (K[k + 1] | 0) >> 11, cz = (K[k + 2] | 0) >> 11;
  out.x = (cx + ((a[o] << 16 >> 16) << s)) / 1000; out.y = (cy + (((a[o] | 0) >> 16) << s)) / 1000; out.z = (cz + ((a[o + 1] << 16 >> 16) << s)) / 1000;
  let X = (a[o + 1] << 8 >> 24) / 127, Y = ((a[o + 1] | 0) >> 24) / 127; const Z = 1 - Math.abs(X) - Math.abs(Y);
  if (Z < 0) { const p = (1 - Math.abs(Y)) * (X < 0 ? -1 : 1), q = (1 - Math.abs(X)) * (Y < 0 ? -1 : 1); X = p; Y = q; } const l = Math.hypot(X, Y, Z); out.nx = X / l; out.ny = Y / l; out.nz = Z / l;
  out.u = (a[o + 2] << 16 >> 16) / UV; out.v = ((a[o + 2] | 0) >> 16) / UV; out.ao = a[o + 3] >>> 24;
  out.tint = K[k] & 255; out.seed = ((K[k + 1] & 2047) << 5 | K[k + 3] >>> 24 & 31) / 65535; out.mat = K[k + 2] >>> 5 & 63; out.inner = K[k + 2] & 1; out.cell = K[k + 3] & 0xffffff; out.cx = cx / 1000; out.cy = cy / 1000; out.cz = cz / 1000;
  return out;
}

export function packHull(cls) {
  const { n: [nx, ny, nz], org, vs, vdim, cells, count, geo, geoIn } = cls, parts = [geo, geoIn], verts = geo.verts + geoIn.verts, tris = geo.tris + geoIn.tris;

  // cells in blocks, blocks along the longest side of the hull
  const dim = [Math.ceil(nx / CHUNK), Math.ceil(ny / CHUNK), Math.ceil(nz / CHUNK)], axes = [0, 1, 2].sort((a, b) => dim[b] - dim[a]), stride = [0, 0, 0];
  stride[axes[2]] = 1; stride[axes[1]] = dim[axes[2]]; stride[axes[0]] = dim[axes[2]] * dim[axes[1]];
  const blockOf = (c) => (c % nx / CHUNK | 0) * stride[0] + ((c / nx | 0) % ny / CHUNK | 0) * stride[1] + ((c / (nx * ny) | 0) / CHUNK | 0) * stride[2];
  const order = Int32Array.from(cells), key = new Float64Array(count); for (const c of cells) key[c] = blockOf(c) * count + c;
  order.sort((a, b) => key[a] - key[b]);
  const rank = new Int32Array(count).fill(-1), start = [0]; for (let i = 0; i < order.length; i++) { rank[order[i]] = i; if (i && blockOf(order[i]) !== blockOf(order[i - 1])) start.push(i); } start.push(order.length);
  const blocks = start.length - 1, blockAt = new Uint16Array(order.length); for (let k = 0; k < blocks; k++) blockAt.fill(k, start[k], start[k + 1]);

  // vertices, pieces, extent of what belongs to each cell
  let np = 0; for (const g of parts) np += g.starts.length;
  const vert = new Uint32Array(verts * 4), rows = Math.ceil(np / PIECE_W), piece = new Uint32Array(rows * PIECE_W * 4), box = new Float32Array(order.length * 6); for (let i = 0; i < box.length; i += 6) { box[i] = box[i + 1] = box[i + 2] = 1e9; box[i + 3] = box[i + 4] = box[i + 5] = -1e9; }
  let base = 0, id = 0, lastN = NaN, lastO = 0;
  for (const g of parts) {
    const { position: P, normal: N, uv: T, aux: A, piece: C, starts, owner } = g, N32 = new Int32Array(N.buffer, N.byteOffset, g.verts);
    for (let p = 0; p < starts.length; p++, id++) {
      const v0 = starts[p], v1 = p + 1 < starts.length ? starts[p + 1] : g.verts, b = rank[owner[p]] * 6;
      let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9, u0 = 1e9, u1 = -1e9, w0 = 1e9, w1 = -1e9;
      for (let v = v0; v < v1; v++) {
        const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], u = T[v * 2], w = T[v * 2 + 1];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; if (u < u0) u0 = u; if (u > u1) u1 = u; if (w < w0) w0 = w; if (w > w1) w1 = w;
      }
      if (x0 < box[b]) box[b] = x0; if (y0 < box[b + 1]) box[b + 1] = y0; if (z0 < box[b + 2]) box[b + 2] = z0; if (x1 > box[b + 3]) box[b + 3] = x1; if (y1 > box[b + 4]) box[b + 4] = y1; if (z1 > box[b + 5]) box[b + 5] = z1;
      const cx = Math.round(C[p * 4] * 1000), cy = Math.round(C[p * 4 + 1] * 1000), cz = Math.round(C[p * 4 + 2] * 1000), seed = Math.min(65535, Math.round(C[p * 4 + 3] * 65535));
      const far = Math.max(cx - x0 * 1000, x1 * 1000 - cx, cy - y0 * 1000, y1 * 1000 - cy, cz - z0 * 1000, z1 * 1000 - cz), s = far < 32760 ? 0 : far < 65520 ? 1 : far < 131040 ? 2 : 3;
      // textures repeat without a visible origin, so a piece that leaves the range is simply moved back into it
      const du = u1 * UV > 32767 || u0 * UV < -32768 ? (u0 + u1) / 2 : 0, dw = w1 * UV > 32767 || w0 * UV < -32768 ? (w0 + w1) / 2 : 0;
      const k = id * 4, a = v0 * 4;
      piece[k] = cx << 11 | A[a + 2]; piece[k + 1] = cy << 11 | seed >> 5; piece[k + 2] = cz << 11 | A[a + 3] << 5 | s << 3 | (A[a + 1] ? 1 : 0); piece[k + 3] = owner[p] | (seed & 31) << 24;
      for (let v = v0; v < v1; v++) {
        const o = (base + v) * 4, x = clamp16(Math.round(P[v * 3] * 1000) - cx >> s), y = clamp16(Math.round(P[v * 3 + 1] * 1000) - cy >> s), z = clamp16(Math.round(P[v * 3 + 2] * 1000) - cz >> s);
        if (N32[v] !== lastN) { lastN = N32[v]; lastO = packNormal(N[v * 4], N[v * 4 + 1], N[v * 4 + 2]); }
        vert[o] = x & 65535 | y << 16; vert[o + 1] = z & 65535 | lastO << 16;
        vert[o + 2] = clamp16(Math.round((T[v * 2] - du) * UV)) & 65535 | clamp16(Math.round((T[v * 2 + 1] - dw) * UV)) << 16; vert[o + 3] = id | A[v * 4] << 24;
      }
    }
    base += g.verts;
  }

  // triangles: counting sort by tier and rank
  const R = order.length, offsets = []; for (let t = 0; t < TIERS; t++) offsets.push(new Uint32Array(R + 1));
  parts.forEach((g, q) => { const { key: K, tier } = g; for (let i = 0; i < K.length; i++) offsets[q * EXT + tier[i]][rank[K[i] / 3 | 0] + 1]++; });
  let sum = 0; for (const o of offsets) { o[0] = sum; for (let i = 1; i <= R; i++) o[i] = sum += o[i] * 3; }
  const index = new Uint32Array(tris * 3), cur = offsets.map((o) => o.slice(0, R)); base = 0;
  parts.forEach((g, q) => {
    const { key: K, tier, index: I } = g;
    for (let i = 0; i < K.length; i++) { const u = cur[q * EXT + tier[i]], r = rank[K[i] / 3 | 0], o = u[r]; u[r] = o + 3; index[o] = I[i * 3] + base; index[o + 1] = I[i * 3 + 1] + base; index[o + 2] = I[i * 3 + 2] + base; }
    base += g.verts;
  });

  // bounding spheres of the blocks and the voxels that can tear the geometry of a cell
  const sphere = new Float32Array(blocks * 4), voxels = new Int16Array(R * 6), wide = [];
  for (let k = 0; k < blocks; k++) {
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let r = start[k]; r < start[k + 1]; r++) { const b = r * 6; if (box[b] > box[b + 3]) continue; x0 = Math.min(x0, box[b]); y0 = Math.min(y0, box[b + 1]); z0 = Math.min(z0, box[b + 2]); x1 = Math.max(x1, box[b + 3]); y1 = Math.max(y1, box[b + 4]); z1 = Math.max(z1, box[b + 5]); }
    if (x0 > x1) { x0 = x1 = y0 = y1 = z0 = z1 = 0; } sphere[k * 4] = (x0 + x1) / 2; sphere[k * 4 + 1] = (y0 + y1) / 2; sphere[k * 4 + 2] = (z0 + z1) / 2; sphere[k * 4 + 3] = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + .01;
  }
  for (let r = 0; r < R; r++) {
    const b = r * 6, c = order[r], at = [c % nx, (c / nx | 0) % ny, c / (nx * ny) | 0]; let far = false; if (box[b] > box[b + 3]) { for (let i = 0; i < 3; i++) { voxels[b + i] = 1; voxels[b + 3 + i] = 0; } continue; }
    for (let i = 0; i < 3; i++) {
      const lo = Math.max(0, Math.floor((box[b + i] - org[i]) / vs[i] - .5) - 1), hi = Math.min(vdim[i] - 1, Math.ceil((box[b + 3 + i] - org[i]) / vs[i] - .5) + 1); voxels[b + i] = lo; voxels[b + 3 + i] = hi;
      if ((lo >> 2) < at[i] - 1 || (hi >> 2) > at[i] + 1) far = true;
    }
    if (far) wide.push(r);                // reaches further than the neighbouring cells
  }
  return { vert, piece, rows, index, offsets, order, rank, start: Int32Array.from(start), blocks, blockAt, sphere, voxels, wide: Int32Array.from(wide), verts, tris, pieces: np };
}
