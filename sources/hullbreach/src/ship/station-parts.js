import { add, cross, len, mad, mix, mul, norm, sub, TAU } from '../math.js';
import { LAYER, MAT } from './builder.js';
import { person } from './interior.js';
import { apply, copies, trace } from './shapes.js';

const { GREEBLE, INTERIOR } = LAYER;

/**
 * Open structure on the outside of a station: trusses, solar wings, radiators, masts, dishes, pipes, cranes. Everything is made of short pieces
 * and every piece belongs to a thin frame cell, so guns can cut it member by member and what loses its hold drifts away.
 * k: { b, rand, org, CELL, at, n, type, thin, cellAt, nearestCell }
 */
export class Kit {
  constructor(k) { Object.assign(this, k); this.m = null; }

  /** Lattice cell at a point; empty ones become thin frame cells. Tips of antennas may reach beyond the lattice and hang on the last cell inside. */
  cell(p) { const c = this.cellAt(p); if (c < 0) { const { org, CELL, n } = this; return this.nearestCell(p.map((v, i) => Math.max(org[i] + 1, Math.min(org[i] + n[i] * CELL[i] - 1, v)))); } if (!this.type[c]) { this.type[c] = 1; this.thin[c] = 1; } return c; }
  /** Marks an unbroken chain of cells, so that the part hangs together. */
  line(p, q) { const { n } = this; trace(p, q, this.org, this.CELL, (x, y, z) => { if (x < 0 || y < 0 || z < 0 || x >= n[0] || y >= n[1] || z >= n[2]) return; const c = this.at(x, y, z); if (!this.type[c]) { this.type[c] = 1; this.thin[c] = 1; } }); }

  begin(p, mat, hard = 6) { this.b.begin(this.cell(p), GREEBLE, mat, hard); return this.b; }

  /** Straight member with rectangular section, cut into pieces of about one cell. */
  bar(p, q, w, h, mat, hard = 8, up = null, piece = 4) {
    const D = sub(q, p), l = len(D); if (l < .05) return; const W = mul(D, 1 / l), U = norm(cross(up || (Math.abs(W[1]) > .9 ? [1, 0, 0] : [0, 1, 0]), W)), V = cross(W, U), n = Math.max(1, Math.round(l / piece));
    for (let i = 0; i < n; i++) { const o = mix(p, q, (i + .5) / n); this.begin(o, mat, hard).obox(o, U, V, W, w / 2, h / 2, l / n / 2); }
  }
  tube(p, q, r, mat, hard = 8, seg = 8, piece = 4) { const l = len(sub(q, p)), n = Math.max(1, Math.round(l / piece)); for (let i = 0; i < n; i++) { const a = mix(p, q, i / n), b = mix(p, q, (i + 1) / n); this.begin(mix(a, b, .5), mat, hard).cyl(a, b, r, r, seg, i === 0, i === n - 1); } }

  /** Rod without end faces, for members that run into others. */
  rod(p, q, r, mat, hard, ref = null) {
    const D = sub(q, p), l = len(D), W = mul(D, 1 / l), U = norm(cross(ref || (Math.abs(W[1]) > .9 ? [1, 0, 0] : [0, 1, 0]), W)), V = cross(W, U), b = this.begin(mix(p, q, .5), mat, hard), C = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, c]) => mad(mul(U, a * r), V, c * r));
    for (let k = 0; k < 4; k++) { const a = C[k], c = C[(k + 1) % 4]; b.quad(add(p, c), add(p, a), add(q, a), add(q, c), 235); }
  }

  /** Box truss with four chords. w across, h along `up`. */
  truss(p, q, w = 3, h = w, { mat = MAT.PAINT2, r = .2, step = 4, up = null, brace = MAT.STEEL, hard = 10 } = {}) {
    const D = sub(q, p), l = len(D), W = mul(D, 1 / l), U = norm(cross(up || (Math.abs(W[1]) > .9 ? [1, 0, 0] : [0, 1, 0]), W)), V = cross(W, U), n = Math.max(1, Math.round(l / step));
    const P = (i, a, c) => mad(mad(mix(p, q, i / n), U, a * w / 2), V, c * h / 2), C = [[1, 1], [-1, 1], [-1, -1], [1, -1]]; this.line(p, q);
    for (let i = 0; i <= n; i++) for (let f = 0; f < 4; f++) {
      const [a, c] = C[f], [d, g] = C[(f + 1) % 4], s = P(i, a, c), e = P(i, d, g); this.rod(s, e, r * .6, brace, 4, W); if (i === n) continue;
      const t = P(i + 1, a, c); if (w > 4 || h > 4) this.line(s, t); this.rod(s, t, r, mat, hard, V); if ((i + f) % 2) this.rod(e, t, r * .45, brace, 4, W); else this.rod(s, P(i + 1, d, g), r * .45, brace, 4, W);
    }
  }

  /** Solar wing: spar along `dir`, blankets on both sides lying in the plane of dir and side. */
  solar(p, dir, side, length, half, start = 3) {
    const W = norm(dir), S = norm(side), N = cross(W, S), end = mad(p, W, start + length), n = Math.max(1, Math.round(length / 4)), m = Math.max(1, Math.round(half / 4)), L = length / n, H = (half - .5) / m;
    this.line(p, end); this.bar(p, end, .5, .5, MAT.STEEL, 8, N); this.begin(p, MAT.PAINT2, 12).obox(mad(p, W, start * .5), S, N, W, .9, .9, start * .4);
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
      this.line(mad(p, W, start + (i + .5) * L), mad(mad(p, W, start + (i + .5) * L), S, s * half));
      for (let j = 0; j < m; j++) {
        const o = mad(mad(p, W, start + (i + .5) * L), S, s * (.5 + (j + .5) * H)); this.begin(o, MAT.RADIATOR, 5).obox(o, W, N, S, L / 2 - .09, .05, H / 2 - .03);
        this.begin(o, MAT.PIPE, 0); for (const e of [-.25, .25]) { this.b.obox(mad(o, W, e * L), W, N, S, .035, .075, H / 2); } for (const e of [-.5, 0, .5]) this.b.obox(mad(o, S, e * H), W, N, S, L / 2, .07, .035);
      }
      const e = mad(mad(p, W, start + (i + .5) * L), S, s * half); this.begin(e, MAT.STEEL, 5).obox(e, W, N, S, L / 2, .13, .1);
    }
    this.begin(end, MAT.NAV, 0).obox(end, S, N, W, .18, .18, .18);
  }

  /** Heat radiator: stiff ribbed panels between two header pipes. */
  radiator(p, dir, side, length, half) {
    const W = norm(dir), S = norm(side), N = cross(W, S), n = Math.max(1, Math.round(length / 4)), L = length / n; this.line(p, mad(p, W, length));
    for (const s of [-1, 1]) this.tube(mad(p, S, s * .5), mad(mad(p, W, length), S, s * .5), .2, MAT.PIPE, 8);
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
      const m = Math.max(1, Math.round(half / 4)), H = (half - .9) / m; this.line(mad(p, W, (i + .5) * L), mad(mad(p, W, (i + .5) * L), S, s * half));
      for (let j = 0; j < m; j++) { const o = mad(mad(p, W, (i + .5) * L), S, s * (.9 + (j + .5) * H)); this.begin(o, MAT.PAINT, 7).obox(o, W, N, S, L / 2 - .1, .09, H / 2 - .02); this.begin(o, MAT.STEEL, 0); for (const e of [-.36, -.12, .12, .36]) this.b.obox(mad(o, W, e * L), W, N, S, .05, .16, H / 2); }
      const e = mad(mad(p, W, (i + .5) * L), S, s * half); this.begin(e, MAT.PIPE, 6).cyl(mad(e, W, -L / 2), mad(e, W, L / 2), .16, .16, 6, true, true);
    }
  }

  /** Dish antenna that looks along dir. */
  dish(p, dir, r, arm = r * .7) {
    const W = norm(dir), o = mad(p, W, arm); this.line(p, mad(o, W, r * .95)); const b = this.begin(o, MAT.PAINT2, 8); b.cyl(p, o, r * .14, r * .1, 8); b.cyl(mad(o, W, -r * .08), mad(o, W, r * .1), r * .24, r * .3, 12);
    const R = [[.02, .12], [.12, .5], [.27, .8], [.45, 1]]; this.begin(mad(o, W, r * .3), MAT.PAINT, 6);
    for (let i = 0; i < 3; i++) { const a = mad(o, W, r * (R[i][0] + .08)), c = mad(o, W, r * (R[i + 1][0] + .08)); b.cyl(a, c, r * R[i][1], r * R[i + 1][1], 22, false, false); b.cyl(mad(a, W, .06), mad(c, W, .02), r * R[i][1], r * R[i + 1][1] - .05, 22, i === 0, false, true); }
    const U = norm(cross(Math.abs(W[1]) > .9 ? [1, 0, 0] : [0, 1, 0], W)), V = cross(W, U), f = mad(o, W, r * .95); this.begin(f, MAT.STEEL, 2); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .4; b.cyl(mad(mad(mad(o, W, r * .46), U, Math.cos(a) * r * .86), V, Math.sin(a) * r * .86), f, r * .025, r * .025, 5); } b.cyl(mad(f, W, -r * .1), mad(f, W, r * .06), r * .1, r * .07, 8);
  }

  /** Lattice mast with antennas and a beacon. */
  mast(p, dir, h, w = 1.4) {
    const W = norm(dir), U = norm(cross(Math.abs(W[1]) > .9 ? [1, 0, 0] : [0, 1, 0], W)), V = cross(W, U), top = mad(p, W, h), r = this.rand; this.truss(p, mad(p, W, h * .72), w, w, { r: .1, step: 3, hard: 5 });
    for (let i = 0; i < 3; i++) { const o = mad(p, W, h * (.3 + i * .2)), a = r() * TAU, D = add(mul(U, Math.cos(a)), mul(V, Math.sin(a))); this.begin(o, MAT.PAINT2, 4).obox(mad(o, D, w * .9), D, W, cross(D, W), w * .5, .5, .6); }
    this.begin(mad(p, W, h * .8), MAT.STEEL, 3); this.b.cyl(mad(p, W, h * .7), top, .16, .05, 6); for (const e of [.78, .86, .93]) this.b.obox(mad(p, W, h * e), U, W, V, h * .11 * (1.7 - e), .05, .05); this.begin(top, MAT.NAV, 0).obox(top, U, W, V, .16, .16, .16);
  }

  /** Pipes side by side along a path, with flanges and stands towards the hull (in = direction to the hull). */
  pipes(path, r = .4, count = 3, side = [1, 0, 0], inn = null, mats = [MAT.PIPE, MAT.STEEL, MAT.PAINT2]) {
    for (let j = 0; j < count; j++) {
      const off = (j - (count - 1) / 2) * r * 2.7, L = path.map((p) => mad(p, side, off)), mt = mats[j % mats.length];
      for (let i = 0; i + 1 < L.length; i++) { this.tube(L[i], L[i + 1], r, mt, 7, 10); const l = len(sub(L[i + 1], L[i])), D = norm(sub(L[i + 1], L[i])); for (let s = 2; s < l; s += 8) { const o = mad(L[i], D, s); this.begin(o, MAT.DARK, 3).cyl(mad(o, D, -.12), mad(o, D, .12), r * 1.3, r * 1.3, 10); } }
    }
    if (inn) for (let i = 0; i + 1 < path.length; i++) { const l = len(sub(path[i + 1], path[i])), D = norm(sub(path[i + 1], path[i])); for (let s = 4; s < l; s += 8) { const o = mad(path[i], D, s); this.begin(o, MAT.STEEL, 5).obox(mad(o, inn, r * 1.4), side, inn, D, count * r * 1.4, r * .5, .18); this.b.obox(mad(o, inn, r * 2.4), side, inn, D, r * .6, r * 1.2, .14); } }
  }

  /** Flood light: housing with a bright face that looks along dir. */
  lamp(p, dir, w = 1, h = .5) { const W = norm(dir), U = norm(cross(Math.abs(W[1]) > .9 ? [1, 0, 0] : [0, 1, 0], W)), V = cross(W, U); this.begin(p, MAT.DARK, 3).obox(p, U, V, W, w / 2 + .1, h / 2 + .1, .22); this.begin(p, MAT.LAMP, 0).obox(mad(p, W, .24), U, V, W, w / 2, h / 2, .04); }

  /** Guard rail along a line on a deck; up points away from the deck. */
  rail(p, q, up = [0, 1, 0], h = 1.1) {
    const l = len(sub(q, p)), n = Math.max(1, Math.round(l / 2.4)), W = norm(sub(q, p)), U = cross(up, W); for (let i = 0; i < n; i++) { const a = mix(p, q, i / n), b = mix(p, q, (i + 1) / n), o = mix(a, b, .5); this.begin(o, MAT.HAZARD, 0); for (const e of [.55, 1]) this.b.obox(mad(o, up, h * e), U, up, W, .035, .035, l / n / 2, true); this.b.obox(mad(a, up, h / 2), U, up, W, .035, h / 2, .035, true); }
  }

  /** Stack of cargo containers: nu along U, nv along V, standing on p. */
  containers(p, U, V, N, nu, nv, nn = 1, size = [6, 2.6, 2.5]) {
    const r = this.rand; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) for (let l = 0; l < nn; l++) {
      if (r.chance(.12)) continue; const o = mad(mad(mad(p, U, (i - (nu - 1) / 2) * (size[0] + .25)), V, (j - (nv - 1) / 2) * (size[1] + .2)), N, (l + .5) * (size[2] + .12)), mt = r.pick([MAT.CRATE, MAT.PAINT2, MAT.PAINT, MAT.STRIPE, MAT.DARK, MAT.PAINT2]), hu = size[0] / 2, hv = size[1] / 2, hn = size[2] / 2;
      this.begin(o, mt, 7).obox(o, U, V, N, hu, hv, hn); this.begin(o, mt === MAT.DARK ? MAT.STEEL : MAT.DARK, 0); for (let e = -2; e <= 2; e++) this.b.obox(mad(mad(o, N, hn), U, e * hu * .42), U, V, N, .07, hv * .96, .06, true); for (const s of [-1, 1]) this.b.obox(mad(o, U, s * hu), U, V, N, .06, hv + .05, hn + .05);
    }
  }

  /** Docking collar with a round hatch and clamps. */
  port(p, dir, r = 2.2, l = 2.4) {
    const W = norm(dir), U = norm(cross(Math.abs(W[1]) > .9 ? [1, 0, 0] : [0, 1, 0], W)), V = cross(W, U), e = mad(p, W, l), b = this.begin(mad(p, W, l * .4), MAT.PAINT2, 20); b.cyl(mad(p, W, -.6), mad(p, W, l * .55), r * 1.25, r * 1.1, 18, false, true); this.begin(mad(p, W, l * .8), MAT.STEEL, 14).cyl(mad(p, W, l * .5), e, r, r, 18, false, false); b.cyl(mad(p, W, l * .7), e, r * .82, r * .82, 18, false, false, true);
    this.begin(mad(p, W, l * .7), MAT.HAZARD, 0).cyl(mad(p, W, l * .7), mad(p, W, l * .72), r * .82, r * .82, 18); for (let i = 0; i < 6; i++) { const a = (i + .5) / 6 * TAU, D = add(mul(U, Math.cos(a)), mul(V, Math.sin(a))); this.begin(mad(e, W, -.2), MAT.DARK, 4).obox(mad(mad(e, W, -.1), D, r * 1.1), D, W, cross(D, W), .22, .5, .25); }
    this.begin(e, MAT.LAMP, 0); for (const s of [-1, 1]) b.obox(mad(mad(p, W, l * .58), U, s * r * 1.02), U, V, W, .12, .4, .1);
  }

  /** Travelling bridge crane: twin girders, trolley at t (0 to 1), hook on cables `drop` metres below. */
  crane(e, v) {
    const p = v(e.from), q = v(e.to), W = norm(sub(q, p)), up = [0, 1, 0], S = cross(up, W), g = e.gauge || 2.6, l = len(sub(q, p)), o = mix(p, q, e.t ?? .5); this.line(p, q);
    for (const s of [-1, 1]) { this.bar(mad(p, S, s * g / 2), mad(q, S, s * g / 2), .8, 1.5, MAT.STRIPE, 9, up); this.bar(mad(mad(p, S, s * g / 2), up, .8), mad(mad(q, S, s * g / 2), up, .8), .3, .12, MAT.STEEL, 0, up); this.rail(mad(mad(p, S, s * (g / 2 + .3)), up, .75), mad(mad(q, S, s * (g / 2 + .3)), up, .75), up, 1); }
    for (const c of [p, q]) { this.begin(c, MAT.DARK, 14).obox(c, W, up, S, 1, 1.1, g / 2 + 1.2); this.begin(c, MAT.HAZARD, 0); for (const s of [-1, 1]) this.b.obox(mad(c, S, s * (g / 2 + 1.25)), W, up, S, 1.04, .5, .1); }
    this.begin(o, MAT.MACHINE, 10).obox(mad(o, up, 1.1), W, up, S, 1.8, .55, g / 2 + .6); this.b.cyl(mad(mad(o, up, 1.9), S, -1.1), mad(mad(o, up, 1.9), S, 1.1), .55, .55, 12); this.begin(o, MAT.LAMP, 0).obox(mad(o, up, -.9), W, up, S, 1.2, .05, .3);
    const hook = mad(o, up, -(e.drop ?? 7)); this.line(o, hook); this.begin(mix(o, hook, .5), MAT.DARK, 2); for (const [i, j] of [[-.5, -.4], [.5, -.4], [-.5, .4], [.5, .4]]) this.b.cyl(mad(mad(o, W, i), S, j), mad(mad(hook, W, i * .6), S, j * .6), .05, .05, 4, false, false);
    this.begin(hook, MAT.HAZARD, 6).obox(hook, W, up, S, .9, .55, .5); this.begin(hook, MAT.STEEL, 4).cyl(mad(hook, up, -.5), mad(hook, up, -1.3), .16, .12, 6); this.b.obox(mad(mad(hook, up, -1.5), W, .25), W, up, S, .5, .13, .12);
    const cab = mad(mad(mix(p, q, e.cab ?? .12), up, -1.9), S, -g / 2 - .6); this.begin(cab, MAT.PAINT, 8).taper(mad(cab, up, -1), W, up, S, 1.3, 1, 2.1, .85, .85); this.begin(cab, MAT.WINDOW, 0); for (const [D, h, u] of [[W, 1.17, S], [mul(W, -1), 1.17, S], [mul(S, -1), .92, W]]) this.b.obox(mad(cab, D, h), u, up, D, .7, .5, .05); void l;
  }

  /** Clamp that holds a ship: telescopic arm from `from` to `to` with a padded head. */
  clamp(e, v) {
    const p = v(e.from), q = v(e.to), W = norm(sub(q, p)), l = len(sub(q, p)), up = Math.abs(W[1]) > .9 ? [0, 0, 1] : [0, 1, 0], S = cross(up, W), k = e.k || 1; this.line(p, q);
    this.begin(mad(p, W, 1), MAT.PAINT2, 20).obox(mad(p, W, .8), S, up, W, 1.9 * k, 1.9 * k, .9); this.bar(p, mad(p, W, l * .62), 1.9 * k, 1.9 * k, MAT.PAINT, 14, up); this.bar(mad(p, W, l * .5), mad(p, W, l - .5), 1.2 * k, 1.2 * k, MAT.STEEL, 12, up); this.begin(mad(p, W, l * .62), MAT.HAZARD, 0).obox(mad(p, W, l * .62), S, up, W, 1.06 * k, 1.06 * k, .22);
    for (const s of [-1, 1]) this.tube(mad(mad(p, up, s * 1.7 * k), W, .8), mad(mad(p, up, s * .8 * k), W, l * .8), .17 * k, MAT.PIPE, 5, 8);
    this.begin(q, MAT.DARK, 12).obox(mad(q, W, -.35), S, up, W, 2.4 * k, 1.5 * k, .3); this.begin(q, MAT.HAZARD, 0); for (const s of [-1, 1]) this.b.obox(mad(mad(q, W, -.3), S, s * 1.9 * k), S, up, W, .3, 1.55 * k, .34); this.begin(q, MAT.FABRIC, 4).obox(q, S, up, W, 1.4 * k, 1.2 * k, .12);
  }

  /** Bright strip of lamps along a line; dir is where it shines. */
  strip(e, v) { const p = v(e.from), q = v(e.to), D = norm(v(e.dir)), l = len(sub(q, p)), W = norm(sub(q, p)), S = cross(D, W), n = Math.max(1, Math.round(l / (e.step || 4))); for (let i = 0; i < n; i++) { const o = mix(p, q, (i + .5) / n); this.begin(o, MAT.DARK, 3).obox(o, S, D, W, .4, .22, l / n / 2 - .25); this.begin(o, MAT.LAMP, 0).obox(mad(o, D, .24), S, D, W, .2, .05, l / n / 2 - .5); } }

  /** Walkway with a railing around a round tank: r inner radius, w width, axis upright. */
  gallery(e, v) {
    const o = v(e.at), r = e.r, w = e.w || 1.3, n = Math.max(12, Math.round(r * 1.6)), up = [0, 1, 0], P = (i, R) => { const a = i / n * TAU; return [o[0] + Math.cos(a) * R, o[1], o[2] + Math.sin(a) * R]; };
    for (let i = 0; i < n; i++) {
      const a = P(i, r + w / 2), c = P(i + 1, r + w / 2), m = mix(a, c, .5), D = norm(sub(c, a)), N = cross(up, D); this.begin(m, MAT.STEEL, 5).obox(m, D, up, N, len(sub(c, a)) / 2 + .1, .07, w / 2);
      this.line(m, P(i + .5, r - 1.5)); this.rail(P(i, r + w), P(i + 1, r + w), up); if (i % 2 === 0) this.rod(mad(a, up, -.05), mad(P(i, r - .6), up, -1.6), .1, MAT.STEEL, 4);
    }
  }

  /** Pressure vessel: domed ends, belts, manhole; `tie` leads to the hull that carries it, `foot` sets it on saddles. */
  vessel(e, v) {
    const p = v(e.from), q = v(e.to), r = e.r, W = norm(sub(q, p)), o = mix(p, q, .5), mat = MAT[e.mat || 'PAINT']; this.line(p, q); this.begin(o, mat, 16).cyl(p, q, r, r, 18, false, false);
    for (const [c, D] of [[p, mul(W, -1)], [q, W]]) { let last = r, at = c; for (const [h, k] of [[.24, .92], [.42, .7], [.52, .38], [.55, .02]]) { const t = mad(c, D, h * r); this.b.cyl(at, t, last, k * r, 18, false, false); at = t; last = k * r; } }
    for (const t of [.12, .5, .88]) { this.begin(mix(p, q, t), t === .5 ? MAT.STRIPE : MAT.DARK, 4).cyl(mad(mix(p, q, t), W, -.25), mad(mix(p, q, t), W, .25), r + .07, r + .07, 18); }
    const U = Math.abs(W[1]) > .9 ? [1, 0, 0] : [0, 1, 0]; this.begin(mix(p, q, .3), MAT.STEEL, 4).cyl(mad(mix(p, q, .3), U, r - .2), mad(mix(p, q, .3), U, r + .5), r * .28, r * .28, 10); if (e.foot) for (const t of [.2, .8]) { const c = mix(p, q, t), S = cross(W, U); this.begin(c, MAT.DARK, 10).obox(mad(c, U, -(r + e.foot) / 2 - r * .2), W, U, S, .4, (e.foot - r * .4 + r) / 2, r * .8); }
    if (e.tie) for (const t of [.2, .8]) { const c = mix(p, q, t), d = add(c, v(e.tie)); this.line(c, d); this.bar(c, d, 1.1, 1.1, MAT.DARK, 12, W); }
  }

  /** Flare tip: burner with wind shield and pilot flames. The big flame is a plume of the effects at cls.flares. */
  flare(e, v) {
    const p = v(e.at), W = norm(v(e.dir)), r = e.r, U = norm(cross(Math.abs(W[1]) > .9 ? [1, 0, 0] : [0, 1, 0], W)), V = cross(W, U), q = this.rand; (this.flares ||= []).push({ pos: p, dir: W, r, cell: this.nearestCell(p) });
    this.begin(p, MAT.DARK, 14).cyl(mad(p, W, -r * 1.6), p, r * .7, r, 14); this.b.cyl(mad(p, W, -r * .5), mad(p, W, -r * .1), r * 1.25, r * 1.25, 14); this.begin(p, MAT.HAZARD, 0).cyl(mad(p, W, -r * 1.5), mad(p, W, -r * 1.2), r * .86, r * .9, 14);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, D = add(mul(U, Math.cos(a)), mul(V, Math.sin(a))), T = cross(W, D); this.begin(p, MAT.STEEL, 5).obox(mad(mad(p, D, r * 1.25), W, r * .35), T, W, D, r * .36, r * .7, .06); }
    this.begin(p, MAT.LAMP, 0).cyl(mad(p, W, -r * .3), mad(p, W, -r * .1), r * .8, r * .8, 14);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, D = add(mul(U, Math.cos(a) * r * .55), mul(V, Math.sin(a) * r * .55)), h = r * q.range(.5, 1.1); this.begin(p, MAT.LAMP, 0).cyl(add(p, D), mad(mad(p, D, 1.1), W, h), r * .14, .02, 6, false, false); }
  }

  /** Run a list of data entries: { part, ..., turn, mirror }. Points and directions follow the placement of the copy. */
  run(list) {
    for (const e of list) for (const m of copies(e)) {
      const v = (p) => p && apply(m, p); this.m = m;
      switch (e.part) {
        case 'truss': this.truss(v(e.from), v(e.to), e.w, e.h, { ...e.opt, up: v(e.up) }); break;
        case 'solar': this.solar(v(e.at), v(e.dir), v(e.side), e.length, e.half, e.start); break;
        case 'radiator': this.radiator(v(e.at), v(e.dir), v(e.side), e.length, e.half); break;
        case 'dish': this.dish(v(e.at), v(e.dir), e.r, e.arm); break;
        case 'mast': this.mast(v(e.at), v(e.dir || [0, 1, 0]), e.h, e.w); break;
        case 'pipes': this.pipes(e.path.map(v), e.r, e.count, v(e.side), v(e.inn), e.mats); break;
        case 'lamp': this.lamp(v(e.at), v(e.dir), e.w, e.h); break;
        case 'rail': for (let i = 0; i + 1 < e.path.length; i++) this.rail(v(e.path[i]), v(e.path[i + 1]), v(e.up || [0, 1, 0])); break;
        case 'containers': this.containers(v(e.at), v(e.U), v(e.V), v(e.N), ...e.n); break;
        case 'port': this.port(v(e.at), v(e.dir), e.r, e.l); break;
        case 'bar': this.bar(v(e.from), v(e.to), e.w, e.h ?? e.w, MAT[e.mat || 'STEEL'], e.hard ?? 10, v(e.up)); break;
        case 'tube': this.tube(v(e.from), v(e.to), e.r, MAT[e.mat || 'STEEL'], e.hard ?? 10, e.seg ?? 10); break;
        default: if (this[e.part]) this[e.part](e, v); else throw new Error(`unknown part ${e.part}`);
      }
    }
  }
}

/** Furniture of the room types that only stations have; everything else comes from interior.js. Returns true when the cell is done. */
export function furnishStation(g, c) {
  const { rooms, room } = g; if (room[c] < 0) return false; const R = rooms[room[c]], f = R.type === 'tank' ? tank : R.type === 'garden' ? garden : R.type === 'shop' ? shop : null; if (!f) return false;
  f(g, c, R, g.centre(c)); return f === tank;
}
const PLANT = () => MAT.PLANT ?? MAT.CRATE;

/** Beds with vegetables under lamps, now and then a tree that grows through the hall. */
function garden(g, c, R, [x, y, z]) {
  const { b, rand, wall } = g, y0 = y - 1.6; if (!wall[c * 6 + 3]) return; if (wall[c * 6 + 3] === 2 || wall[c * 6 + 2] === 2) return;
  const tall = !wall[c * 6 + 2], leaf = (o, r, h) => { b.begin(c, INTERIOR, PLANT(), 0); b.cyl(o, [o[0], o[1] + h, o[2]], r, r * .25, 7, true, true); };
  if (tall && rand.chance(.45)) {
    b.begin(c, INTERIOR, MAT.PAINT2, 4); b.cyl([x, y0 + .08, z], [x, y0 + .6, z], 1.35, 1.45, 10); b.begin(c, INTERIOR, MAT.PIPE, 3); const h = rand.range(2.4, 3.4); b.cyl([x, y0 + .5, z], [x, y0 + h, z], .17, .1, 6);
    for (let i = 0; i < 4; i++) { const a = rand() * TAU, r = i ? .75 : 0; leaf([x + Math.cos(a) * r, y0 + h - .5 + i * .35, z + Math.sin(a) * r], rand.range(.8, 1.2), rand.range(.9, 1.5)); }
  } else for (const s of [-1, 1]) {
    b.begin(c, INTERIOR, MAT.PAINT2, 4); b.box(x + s * 1.05, y0 + .34, z, .5, .26, 1.7); b.begin(c, INTERIOR, MAT.CRATE, 0); b.box(x + s * 1.05, y0 + .61, z, .44, .03, 1.62);
    for (let i = 0; i < 6; i++) leaf([x + s * 1.05 + rand.range(-.2, .2), y0 + .62, z - 1.4 + i * .56], rand.range(.17, .32), rand.range(.35, .9)); if (!tall) { b.begin(c, INTERIOR, MAT.LAMP, 0); b.box(x + s * 1.05, y0 + 2.3, z, .09, .04, 1.5); }
  }
  if (rand.chance(.15)) person(b, c, INTERIOR, MAT, [x, y0 + .08, z + rand.range(-1, 1)], rand() * TAU);
}

/** Stalls and counters along the walls. */
function shop(g, c, R, [x, y, z]) {
  const { b, rand, wall } = g, y0 = y - 1.6; if (!wall[c * 6 + 3] || wall[c * 6 + 3] === 2 || wall[c * 6 + 2] === 2) return; let n = 0;
  for (const d of [0, 1, 4, 5]) {
    if (wall[c * 6 + d] !== 1 || n > 1) continue; n++; const D = [[1, 0, 0], [-1, 0, 0], 0, 0, [0, 0, 1], [0, 0, -1]][d], N = mul(D, -1), T = cross([0, 1, 0], N), P = (u, h, o) => mad(mad([x + D[0] * 2, y0 + h, z + D[2] * 2], T, u), N, o), Y = [0, 1, 0];
    b.begin(c, INTERIOR, rand.pick([MAT.PAINT2, MAT.STRIPE, MAT.CRATE]), 4); b.obox(P(0, .5, 1.15), T, Y, N, 1.5, .42, .28); b.begin(c, INTERIOR, MAT.STEEL, 2); b.obox(P(0, .95, 1.15), T, Y, N, 1.6, .04, .36);
    b.begin(c, INTERIOR, MAT.DARK, 3); for (const h of [.6, 1.2, 1.8]) b.obox(P(0, h, .32), T, Y, N, 1.6, .03, .2); for (let i = 0; i < 9; i++) { b.begin(c, INTERIOR, rand.pick([MAT.CRATE, MAT.STRIPE, MAT.PAINT, MAT.FABRIC, MAT.HAZARD]), 0); const h = rand.range(.12, .24); b.obox(P(-1.35 + (i % 3) * 1.1 + rand.range(-.1, .2), [.63, 1.23, 1.83][(i / 3) | 0] + h, .32), T, Y, N, rand.range(.15, .4), h, .15); }
    b.begin(c, INTERIOR, MAT.SCREEN, 0); b.obox(P(0, 2.55, .5), T, Y, N, 1.3, .22, .05); if (rand.chance(.6)) person(b, c, INTERIOR, MAT, P(rand.range(-.8, .8), .08, .75), Math.atan2(D[0], D[2])); if (rand.chance(.5)) person(b, c, INTERIOR, MAT, P(rand.range(-1, 1), .08, 1.9), Math.atan2(N[0], N[2]));
  }
  if (!n) { b.begin(c, INTERIOR, MAT.FABRIC, 3); b.box(x, y0 + .45, z, .9, .06, .3); b.begin(c, INTERIOR, MAT.STEEL, 3); for (const s of [-1, 1]) b.box(x + s * .7, y0 + .24, z, .05, .2, .25); if (rand.chance(.5)) person(b, c, INTERIOR, MAT, [x + .3, y0 + .05, z], Math.PI, true); }
}

/** Fuel tank: a cold inner vessel with baffles against sloshing and a pump tower hangs in an insulated hull; between them runs a grating. */
function tank(g, c, R, [x, y, z]) {
  const { b, rand, wall, centre } = g, y0 = y - 1.6, W = (d) => wall[c * 6 + d], I = INTERIOR;
  if (!R.vessel) {
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const k of R.cells) { const p = centre(k); for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); } }
    const o = mul(add(lo, hi), .5), h = mul(sub(hi, lo), .5), has = new Set(R.cells), r = [Math.max(2, h[0] - .4), Math.max(1.6, h[1] - .6), Math.max(2, h[2] - .4)], into = (p) => { const k = g.cellAt(p); return has.has(k) ? k : R.cells[0]; }; R.vessel = r;
    // a long tank is a cylinder with round ends: the extra length sits in the middle
    let m = Math.min(r[0], r[2]), fit = 1; const ex = r[0] - m, ez = r[2] - m;
    // shrink until no corner of the stepped hall pierces the shell
    for (const k of R.cells) { const p = centre(k); for (let d = 0; d < 6; d++) if (wall[k * 6 + d]) for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) { const f = [u * 2, v * 1.6, u * 2], ax = d >> 1; f[ax] = (d & 1 ? -1 : 1) * [2, 1.6, 2][ax]; if (ax === 0) { f[1] = u * 1.6; f[2] = v * 2; } if (ax === 1) f[2] = v * 2; const X = Math.max(0, Math.abs(p[0] + f[0] - o[0]) - ex) / m, Y = (p[1] + f[1] - o[1]) / r[1], Z = Math.max(0, Math.abs(p[2] + f[2] - o[2]) - ez) / m; fit = Math.min(fit, Math.hypot(X, Y, Z)); } }
    m *= fit * .97; r[1] *= fit * .97; const at = (u, v, f = 1) => { const a = u * TAU, e = (v - .5) * Math.PI, X = Math.cos(a), Z = Math.sin(a), C = Math.cos(e); return [o[0] + (X * C * m + Math.sign(Math.abs(X) < 1e-6 ? 0 : X) * ex) * f, o[1] + Math.sin(e) * r[1] * f, o[2] + (Z * C * m + Math.sign(Math.abs(Z) < 1e-6 ? 0 : Z) * ez) * f]; };
    const nu = 28, nv = Math.max(6, Math.round(r[1] * Math.PI / 3)), pu = (i) => i / nu, lv = (j) => .02 + .96 * j / nv;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const q = (f) => [at(pu(i), lv(j), f), at(pu(i), lv(j + 1), f), at(pu(i + 1), lv(j + 1), f), at(pu(i + 1), lv(j), f)], A = q(1), B = q(.975), k = into(mix(A[0], A[2], .5)); b.begin(k, I, j === nv >> 1 ? MAT.STRIPE : MAT.PAINT, 14); b.quad(...A); b.begin(k, I, (i + j) % 7 ? MAT.PAINT2 : MAT.STEEL, 0); b.quad(B[3], B[2], B[1], B[0], 215);
    }
    for (const v of [.3, .5, .7]) for (let i = 0; i < nu; i++) { const A = at(pu(i), v, .97), B = at(pu(i + 1), v, .97), C = at(pu(i + 1), v, .78), D = at(pu(i), v, .78); for (const q of [A, B, C, D]) q[1] = A[1]; b.begin(into(mix(A, C, .5)), I, MAT.STEEL, 3); b.quad(A, B, C, D); b.quad(D, C, B, A, 150); }
    const Y = r[1] * .93, foot = into([o[0], o[1] - Y, o[2]]); for (const [dx, dz] of [[-.8, -.8], [.8, -.8], [.8, .8], [-.8, .8]]) { b.begin(into(o), I, MAT.PIPE, 6); b.cyl([o[0] + dx, o[1] - Y, o[2] + dz], [o[0] + dx, o[1] + Y, o[2] + dz], .16, .16, 7); }
    for (let t = -Y + 1.4; t < Y; t += 1.6) { const p = [o[0], o[1] + t, o[2]]; b.begin(into(p), I, MAT.STEEL, 3); for (const s of [-1, 1]) { b.box(p[0] + s * .8, p[1], p[2], .05, .05, .8); b.box(p[0], p[1], p[2] + s * .8, .8, .05, .05); } } b.begin(foot, I, MAT.MACHINE, 12); b.cyl([o[0], o[1] - Y, o[2]], [o[0], o[1] - Y + 1.5, o[2]], 1.5, 1.2, 12); b.begin(foot, I, MAT.HAZARD, 0); b.cyl([o[0], o[1] - Y + 1.5, o[2]], [o[0], o[1] - Y + 1.65, o[2]], 1.22, 1.22, 12);
    for (const s of [-1, 1]) { b.begin(into(o), I, MAT.LAMP, 0); b.box(o[0] + s * .95, o[1] + Y * .35, o[2], .06, Y * .5, .1); }
  }
  for (let d = 0; d < 6; d++) {
    const w = W(d); if (!w) continue; const D = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]][d], N = mul(D, -1), h = d === 2 || d === 3 ? 1.6 : 2, o = mad([x, y, z], D, h - .1), T = Math.abs(D[1]) > .5 ? [1, 0, 0] : [0, 1, 0], S = cross(T, N), a = Math.abs(D[1]) > .5 ? 2 : 1.6, q = (u0, u1, v0, v1) => b.quad(mad(mad(o, S, u0), T, v0), mad(mad(o, S, u0), T, v1), mad(mad(o, S, u1), T, v1), mad(mad(o, S, u1), T, v0), 225);
    b.begin(c, I, d === 3 ? MAT.FLOOR : MAT.CRATE, 0);   // foam insulation has the colour of straw
    if (w === 1) q(2, -2, -a, a); else if (d === 2 || d === 3) { q(2, .65, -a, a); q(-.65, -2, -a, a); q(.65, -.65, -a, -.65); q(.65, -.65, .65, a); b.begin(c, I, MAT.HAZARD, 0); for (const s of [-1, 1]) { b.box(x + s * .7, o[1], z, .06, .05, .76); b.box(x, o[1], z + s * .7, .76, .05, .06); } } else { q(2, .72, -a, a); q(-.72, -2, -a, a); q(.72, -.72, .78, a); b.begin(c, I, MAT.HAZARD, 0); for (const s of [-1, 1]) b.obox(mad(mad(o, S, s * .8), T, -.4), S, T, N, .09, 1.2, .14); b.obox(mad(o, T, .85), S, T, N, .89, .09, .14); }
    if (w === 1 && d !== 3) { b.begin(c, I, MAT.STEEL, 6); for (const s of [-1, 1]) b.obox(mad(mad(o, S, s * 1.9), N, .05), S, T, N, .06, a, .08); }
  }
  if (W(2) === 2) { b.begin(c, I, MAT.STEEL, 0); for (const s of [-1, 1]) b.box(x + s * .26, y + .1, z + .55, .03, 1.65, .03); for (let i = 0; i < 10; i++) b.box(x, y0 + .3 + i * .33, z + .55, .26, .018, .018); }
  if (W(2)) { b.begin(c, I, MAT.LAMP, 0); b.box(x, y + 1.38, z, .7, .04, .14); }
  if (W(3) === 1) { b.begin(c, I, MAT.HAZARD, 0); b.box(x, y0 + 1.05, z + 1.9, 2, .03, .03); b.box(x - 1.9, y0 + .55, z + 1.9, .03, .5, .03); if (rand.chance(.25)) { b.begin(c, I, MAT.PIPE, 5); b.cyl([x + 1, y0 + .1, z], [x + 1, y0 + 2.6, z], .2, .2, 8); b.begin(c, I, MAT.HAZARD, 0); b.cyl([x + .75, y0 + 1.3, z], [x + .68, y0 + 1.3, z], .3, .3, 10); } if (rand.chance(.08)) person(b, c, I, MAT, [x - .4, y0 + .08, z + .8], rand() * TAU); }
}
