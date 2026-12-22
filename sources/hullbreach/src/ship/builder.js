import { add, cross, dot, len, mad, mix, mul, norm, sub, TAU } from '../math.js';

export const LAYER = { HULL: 0, GREEBLE: 1, INTERIOR: 2 };

/** Material slots. The shader reads colour, metalness and roughness per slot. */
export const MAT = {
  PAINT: 0, PAINT2: 1, STRIPE: 2, DARK: 3, STEEL: 4, WINDOW: 5, NAV: 6,
  WALL: 7, FLOOR: 8, MACHINE: 9, SCREEN: 10, LAMP: 11, REACTOR: 12, FABRIC: 13,
  HAZARD: 14, PIPE: 15, RADIATOR: 16, DECK: 17, NOZZLE: 18, CRATE: 19,
};

/**
 * Detail tiers: how wide a surface looks at best. A distant view leaves out whole tiers once they are thinner than a pixel.
 * WIDTH[t] is the widest thing in tier t, so tier t may go when WIDTH[t] shrinks below a pixel.
 */
export const WIDTH = [4, 2, 1, .5, .25, .12];
const GLOW = new Set([MAT.LAMP, MAT.WINDOW, MAT.NAV, MAT.REACTOR]);   // lights stay visible long after their shape is gone

class Grow {
  constructor(Type, size) { this.Type = Type; this.a = new Type(size); this.n = 0; }
  room(k) {
    if (this.n + k <= this.a.length) return;
    const next = new this.Type(Math.max(this.a.length * 2, this.n + k));
    next.set(this.a); this.a = next;
  }
  done() { return this.a.slice(0, this.n); }
  view() { return this.a.subarray(0, this.n); }
}

/**
 * Collects a ship's triangles. Every triangle belongs to a structural cell and
 * to a piece (a plate, a beam, a bunk), so the shader can throw the real parts
 * of a destroyed cell into space without any CPU work.
 */
export class GeoBuilder {
  constructor(rand) {
    this.rand = rand;
    this.pos = new Grow(Float32Array, 3 * 65536);
    this.nrm = new Grow(Int8Array, 4 * 65536);
    this.uv = new Grow(Float32Array, 2 * 65536);
    this.piece = new Grow(Float32Array, 4 * 4096);      // x, y, z, seed: per vertex in small models, per piece in hulls
    this.starts = new Grow(Uint32Array, 4096);          // hulls: first vertex of each piece
    this.owner = new Grow(Uint32Array, 4096);           // hulls: cell of each piece
    this.tier = new Grow(Uint8Array, 65536);
    this.aux = new Grow(Uint8Array, 4 * 65536);
    this.idx = new Grow(Uint32Array, 3 * 65536);
    this.key = new Grow(Uint32Array, 65536);
    this.vn = 0;
    this.c = 0; this.layer = 0; this.mat = 0; this.tint = 128; this.start = 0;
    this.uvOff = [0, 0];
    this.onTri = null;
    this.hard = 0;
    this.w = Infinity;                                  // width of the surface that is being added, see WIDTH
    this.hull = new.target === GeoBuilder;              // hulls store their pieces once, see pack.js; models derive from this class
  }

  /** Start a new rigid piece inside cell c. */
  begin(c, layer, mat, hard = 0) {
    this.end();
    this.c = c; this.layer = layer; this.mat = mat; this.hard = hard;
    this.tint = 96 + Math.floor(this.rand() * 64);
    this.uvOff = [this.rand() * 40, this.rand() * 40];
    return this;
  }

  end() {
    const n = this.vn - this.start;
    if (n > 0) {
      let x = 0, y = 0, z = 0;
      const p = this.pos.a;
      for (let i = this.start; i < this.vn; i++) { x += p[i * 3]; y += p[i * 3 + 1]; z += p[i * 3 + 2]; }
      x /= n; y /= n; z /= n;
      const seed = this.rand(), times = this.hull ? 1 : n;
      this.piece.room(times * 4);
      for (let i = 0; i < times; i++) {
        const o = this.piece.n; const a = this.piece.a;
        a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = seed;
        this.piece.n += 4;
      }
      if (this.hull) { this.starts.room(1); this.starts.a[this.starts.n++] = this.start; this.owner.room(1); this.owner.a[this.owner.n++] = this.c; }
    }
    this.start = this.vn;
  }

  vert(p, n, u, v, ao = 255) {
    this.pos.room(3); this.nrm.room(4); this.uv.room(2); this.aux.room(4);
    let o = this.pos.n; this.pos.a[o] = p[0]; this.pos.a[o + 1] = p[1]; this.pos.a[o + 2] = p[2]; this.pos.n += 3;
    o = this.nrm.n; this.nrm.a[o] = n[0] * 127; this.nrm.a[o + 1] = n[1] * 127; this.nrm.a[o + 2] = n[2] * 127; this.nrm.n += 4;
    o = this.uv.n; this.uv.a[o] = u + this.uvOff[0]; this.uv.a[o + 1] = v + this.uvOff[1]; this.uv.n += 2;
    o = this.aux.n;
    this.aux.a[o] = ao; this.aux.a[o + 1] = this.layer === LAYER.INTERIOR ? 1 : 0;
    this.aux.a[o + 2] = this.tint; this.aux.a[o + 3] = this.mat; this.aux.n += 4;
    return this.vn++;
  }

  tri(a, b, c) {
    this.idx.room(3); this.key.room(1); this.tier.room(1);
    const o = this.idx.n; this.idx.a[o] = a; this.idx.a[o + 1] = b; this.idx.a[o + 2] = c; this.idx.n += 3;
    this.key.a[this.key.n++] = this.c * 3 + this.layer;
    const w = this.w, lit = GLOW.has(this.mat) && w >= .1;
    this.tier.a[this.tier.n++] = lit || w >= 2 ? 0 : w >= 1 ? 1 : w >= .5 ? 2 : w >= .25 ? 3 : w >= .12 ? 4 : 5;
    if (this.onTri && this.hard > 0) this.onTri(a, b, c, this.hard, this.layer);
  }

  /** Planar quad a-b-c-d, counter-clockwise seen from outside. UVs in metres. */
  quad(a, b, c, d, ao = 255) {
    let n = cross(sub(b, a), sub(d, a));
    if (len(n) < 1e-6) n = cross(sub(c, b), sub(a, b));
    if (len(n) < 1e-6) n = cross(sub(d, c), sub(b, c));
    if (len(n) < 1e-7) return;
    n = norm(n);
    const eu = len(sub(b, a)) > 1e-5 ? norm(sub(b, a)) : norm(sub(c, d));
    const ev = cross(n, eu);
    const f = (p) => [dot(sub(p, a), eu), dot(sub(p, a), ev)];
    const ua = [0, 0], ub = f(b), uc = f(c), ud = f(d), old = this.w;
    if (old === Infinity) this.w = Math.min(Math.max(ub[0], uc[0], ud[0], 0) - Math.min(ub[0], uc[0], ud[0], 0), Math.max(ub[1], uc[1], ud[1], 0) - Math.min(ub[1], uc[1], ud[1], 0));
    const i = this.vert(a, n, ua[0], ua[1], ao), j = this.vert(b, n, ub[0], ub[1], ao);
    const k = this.vert(c, n, uc[0], uc[1], ao), l = this.vert(d, n, ud[0], ud[1], ao);
    this.tri(i, j, k); this.tri(i, k, l); this.w = old;
  }

  /** Raised armour plate on quad a-b-c-d with a chamfered rim. */
  plate(a, b, c, d, n, h, gap, bevel = 0.12) {
    const m = mul(add(add(a, b), add(c, d)), 0.25);
    const inset = (p, by, up) => {
      const dir = sub(m, p); const l = len(dir) || 1;
      return mad(mad(p, dir, Math.min(0.45, by / l)), n, up);
    };
    const lo = [a, b, c, d].map((p) => inset(p, gap, -0.12));
    const hi = [a, b, c, d].map((p) => inset(p, gap + bevel * 1.2, h));
    this.quad(hi[0], hi[1], hi[2], hi[3]);
    if (this.layer !== LAYER.INTERIOR) this.w = .3;      // the rims of two neighbours form one visible seam
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(lo[i], lo[j], hi[j], hi[i], 190);
    }
    this.w = Infinity;
    return hi;
  }

  /** Box from centre, half sizes and three axes. */
  obox(o, X, Y, Z, hx, hy, hz, skipBottom = false, ao = 230) {
    const p = (sx, sy, sz) => mad(mad(mad(o, X, sx * hx), Y, sy * hy), Z, sz * hz);
    const A = p(-1, -1, 1), B = p(1, -1, 1), C = p(1, 1, 1), D = p(-1, 1, 1);
    const E = p(-1, -1, -1), F = p(1, -1, -1), G = p(1, 1, -1), H = p(-1, 1, -1);
    this.quad(A, B, C, D, ao); this.quad(F, E, H, G, ao);
    this.quad(B, F, G, C, ao); this.quad(E, A, D, H, ao);
    this.quad(D, C, G, H, 255);
    if (!skipBottom) this.quad(E, F, B, A, 170);
  }

  box(x, y, z, hx, hy, hz, skipBottom = false) {
    this.obox([x, y, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], hx, hy, hz, skipBottom);
  }

  /** Box with tapered top, the usual shape of housings and deckhouses. */
  taper(o, X, Y, Z, hx, hz, h, tx, tz) {
    const lo = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => mad(mad(o, X, a * hx), Z, b * hz));
    const hi = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => mad(mad(mad(o, X, a * hx * tx), Z, b * hz * tz), Y, h));
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(lo[i], lo[j], hi[j], hi[i], 215); }
    this.quad(hi[0], hi[1], hi[2], hi[3]);
  }

  /** Cylinder or cone from p0 to p1. inside=true flips it into a tube bore. */
  cyl(p0, p1, r0, r1, seg = 10, cap0 = true, cap1 = true, inside = false) {
    const ax = norm(sub(p1, p0));
    const t = Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const X = norm(cross(t, ax)), Y = cross(ax, X);
    const L = len(sub(p1, p0));
    const ring = (p, r, a) => mad(mad(p, X, Math.cos(a) * r), Y, Math.sin(a) * r);
    const slope = (r0 - r1) / (L || 1);
    let pi = -1, pj = -1; const wide = 2 * Math.max(r0, r1);
    this.w = Math.min(wide, L);
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * TAU;
      let n = norm(add(add(mul(X, Math.cos(a)), mul(Y, Math.sin(a))), mul(ax, slope)));
      if (inside) n = mul(n, -1);
      const u = (a * Math.max(r0, r1));
      const i = this.vert(ring(p0, r0, a), n, u, 0, 220), j = this.vert(ring(p1, r1, a), n, u, L);
      if (s > 0) {
        if (inside) { this.tri(pi, pj, j); this.tri(pi, j, i); } else { this.tri(pi, i, j); this.tri(pi, j, pj); }
      }
      pi = i; pj = j;
    }
    const cap = (p, r, n, flip) => {
      this.w = 2 * r;
      const c = this.vert(p, n, 0, 0); let q = -1;
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * TAU;
        const i = this.vert(ring(p, r, a), n, Math.cos(a) * r, Math.sin(a) * r);
        if (s > 0) { if (flip) this.tri(c, i, q); else this.tri(c, q, i); }
        q = i;
      }
    };
    if (cap0) cap(p0, r0, mul(ax, -1), true);
    if (cap1) cap(p1, r1, ax, false);
    this.w = Infinity;
  }

  pipe(points, r, seg = 6) {
    for (let i = 0; i + 1 < points.length; i++) this.cyl(points[i], points[i + 1], r, r, seg, i === 0, true);
  }

  /**
   * cells = 1: a small model as plain attributes, triangles sorted by layer (range).
   * Otherwise the raw lists of a hull, which pack.js turns into the compact form for the graphics card; the builder is empty afterwards.
   */
  finish(cells) {
    this.end();
    if (cells > 1) return this.release();
    const keys = this.key.view(), idx = this.idx.view(), n = keys.length, count = [0, 0, 0], cur = [0, 0, 0], sorted = new Uint32Array(idx.length), range = new Uint32Array(6);
    for (let i = 0; i < n; i++) count[keys[i]]++;
    for (let l = 0, o = 0; l < 3; l++) { cur[l] = o * 3; range[l * 2] = o * 3; range[l * 2 + 1] = count[l] * 3; o += count[l]; }
    for (let i = 0; i < n; i++) { const l = keys[i], o = cur[l]; cur[l] += 3; sorted[o] = idx[i * 3]; sorted[o + 1] = idx[i * 3 + 1]; sorted[o + 2] = idx[i * 3 + 2]; }
    let piece = this.piece.done();
    if (this.hull) { const a = piece, st = this.starts.view(); piece = new Float32Array(this.vn * 4); for (let p = 0; p < st.length; p++) for (let v = st[p], e = st[p + 1] ?? this.vn; v < e; v++) for (let k = 0; k < 4; k++) piece[v * 4 + k] = a[p * 4 + k]; }
    return { position: this.pos.done(), normal: this.nrm.done(), uv: this.uv.done(), piece, aux: this.aux.done(), index: sorted, range, verts: this.vn, tris: n };
  }

  release() {
    const out = {
      position: this.pos.view(), normal: this.nrm.view(), uv: this.uv.view(), aux: this.aux.view(), index: this.idx.view(), key: this.key.view(), tier: this.tier.view(),
      piece: this.piece.view(), starts: this.starts.view(), owner: this.owner.view(), verts: this.vn, tris: this.key.n,
    };
    for (const k of ['pos', 'nrm', 'uv', 'aux', 'idx', 'key', 'tier', 'piece', 'starts', 'owner']) this[k] = null;    // the class keeps the builder alive in its closures
    this.onTri = null; return out;
  }
}
