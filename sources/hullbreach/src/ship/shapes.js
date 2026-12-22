import { add, cross, dot, lerp, mad, mul, norm, sub, TAU } from '../math.js';

/**
 * Volumes of a station. Ships only know lofts along z; here every volume has its own frame U V W (right, up, along) and one of three forms:
 *   loft   { at, axis | dir | to, sec: [st, ...] }                 the eight-sided cross-section of the ships; st.z runs along W
 *   round  { at, axis | dir | to, sides, r: [[w, radius], ...] }   drums, tanks, spheres; the radius is measured to the flat of a side
 *   ring   { at, R, sides, sec: [st] }                             closed polygon around the vertical axis, x of the section points outwards
 * axis: 'x' '-x' 'y' '-y' 'z' '-z', dir: degrees from +x towards +z in the horizontal plane, to: end point.
 * turn: n copies around the vertical axis (only: [k, ...] keeps some of them), mirror: 'x', 'y', 'xz' ... adds mirror images.
 */
export const sec = (z, W, yT, yB, ch = 1, cb = ch, sh = ch, sb = cb) => ({ z, W, wt: W - sh, wb: W - sb, yT, yB, s1: yT - ch, s2: yB + cb });

const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const near0 = (x) => { const r = Math.round(x); return Math.abs(x - r) < 1e-9 ? r : x; };
const rotY = (a) => { const c = near0(Math.cos(a)), s = near0(Math.sin(a)); return [c, 0, -s, 0, 1, 0, s, 0, c]; };
export const apply = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]];

/** Placement matrices of all copies of an entry. */
export function copies(e) {
  let out = [ID];
  if (e.turn) out = Array.from({ length: e.turn }, (_, k) => k).filter((k) => !e.only || e.only.includes(k)).map((k) => rotY((k * TAU) / e.turn + (e.phase || 0) * TAU / 360));
  for (const a of e.mirror || '') { const i = 'xyz'.indexOf(a) * 3; out = out.flatMap((m) => [m, m.map((v, k) => (k >= i && k < i + 3 ? -v : v))]); }
  return out;
}

const AXES = {
  x: [[0, 0, -1], [0, 1, 0], [1, 0, 0]], '-x': [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], y: [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
  '-y': [[1, 0, 0], [0, 0, 1], [0, -1, 0]], z: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], '-z': [[-1, 0, 0], [0, 1, 0], [0, 0, -1]],
};
export function frameOf(e) {
  if (e.to) { const W = norm(sub(e.to, e.at)), U = norm(cross(Math.abs(W[1]) > .95 ? [0, 0, 1] : [0, 1, 0], W)); return [U, cross(W, U), W]; }
  if (e.dir !== undefined) { const a = e.dir * TAU / 360, c = near0(Math.cos(a)), s = near0(Math.sin(a)); return [[s, 0, -c], [0, 1, 0], [c, 0, s]]; }
  return AXES[e.axis || 'z'];
}

export const outline = (s) => [[s.wt, s.yT], [s.W, s.s1], [s.W, s.s2], [s.wb, s.yB], [-s.wb, s.yB], [-s.W, s.s2], [-s.W, s.s1], [-s.wt, s.yT]];

function sectionAt(S, w) {
  if (w < S[0].z || w > S[S.length - 1].z) return null; let i = 0; while (i < S.length - 2 && w > S[i + 1].z) i++;
  const a = S[i], b = S[i + 1], t = (w - a.z) / (b.z - a.z || 1); return t === 0 ? a : t === 1 ? b : { z: w, W: lerp(a.W, b.W, t), wt: lerp(a.wt, b.wt, t), wb: lerp(a.wb, b.wb, t), yT: lerp(a.yT, b.yT, t), yB: lerp(a.yB, b.yB, t), s1: lerp(a.s1, b.s1, t), s2: lerp(a.s2, b.s2, t) };
}
function inSection(s, u, v, m) {
  if (v > s.yT - m || v < s.yB + m) return false; let w = s.W;
  if (v > s.s1) w = lerp(s.W, s.wt, (v - s.s1) / (s.yT - s.s1 || 1)); else if (v < s.s2) w = lerp(s.W, s.wb, (s.s2 - v) / (s.s2 - s.yB || 1));
  return Math.abs(u) < w - m;
}

/** All faces of a shape as quads [a, b, c, d]: a to b runs along the shape, a to d across. ref is a point inside. */
function makeShape(e, m, copy) {
  const [U, V, W] = frameOf(e).map((v) => apply(m, v)), o = apply(m, e.at || [0, 0, 0]), P = (u, v, w) => mad(mad(mad(o, U, u), V, v), W, w), faces = [];
  const loc = (x, y, z, A) => (x - o[0]) * A[0] + (y - o[1]) * A[1] + (z - o[2]) * A[2];
  const shape = { ...e, copy, m, U, V, W, o, P, faces, name: e.name || '' };
  if (e.r) {
    const N = e.sides || 16, step = TAU / N, k = 1 / Math.cos(step / 2), R = e.r, pt = (i, [w, r]) => { const a = (i - .5) * step; return P(Math.cos(a) * r * k, Math.sin(a) * r * k, w); };
    for (let j = 0; j + 1 < R.length; j++) { const a = R[j], b = R[j + 1]; for (let i = 0; i < N; i++) faces.push({ q: [pt(i, a), pt(i, b), pt(i + 1, b), pt(i + 1, a)], ref: P(0, 0, (a[0] + b[0]) / 2 + (Math.abs(a[0] - b[0]) < .01 ? (j ? -2 : 2) : 0)), f: i, row: j }); }
    for (const end of [0, 1]) { const r = R[end ? R.length - 1 : 0]; if (r[1] < .3) continue; for (let i = 0; i < N / 2 - 1; i++) faces.push({ q: [pt(i, r), pt(i + 1, r), pt(N - 2 - i, r), pt(N - 1 - i, r)], ref: P(0, 0, r[0] + (end ? -2 : 2)), f: -1, end: 1 + end }); }
    shape.inside = (x, y, z, m0 = 0) => {
      const w = loc(x, y, z, W); if (w < R[0][0] + m0 || w > R[R.length - 1][0] - m0) return false; let i = 0; while (i < R.length - 2 && w > R[i + 1][0]) i++;
      const a = R[i], b = R[i + 1], r = lerp(a[1], b[1], (w - a[0]) / (b[0] - a[0] || 1)) - m0, u = loc(x, y, z, U), v = loc(x, y, z, V), l = Math.sqrt(u * u + v * v); if (l > r * k) return false; if (l < r) return true;
      let t = Math.atan2(v, u); t -= Math.round(t / step) * step; return l * Math.cos(t) < r;
    };
  } else if (e.R) {
    const N = e.sides || 24, step = TAU / N, k = 1 / Math.cos(step / 2), S = e.sec[0], L = outline(S), pt = (i, [u, v]) => { const a = (i - .5) * step; return P(Math.cos(a) * (e.R + u) * k, v, Math.sin(a) * (e.R + u) * k); };
    for (let i = 0; i < N; i++) for (let f = 0; f < 8; f++) { const g = (f + 1) % 8; faces.push({ q: [pt(i, L[f]), pt(i + 1, L[f]), pt(i + 1, L[g]), pt(i, L[g])], ref: mul(add(pt(i, [0, (S.yT + S.yB) / 2]), pt(i + 1, [0, (S.yT + S.yB) / 2])), .5), f, row: i }); }
    // the ring lies in the plane of U and W seen from above
    shape.P = (a, u, v) => P(Math.cos(a) * (e.R + u), v, Math.sin(a) * (e.R + u));
    shape.inside = (x, y, z, m0 = 0) => {
      const v = loc(x, y, z, V); if (v > S.yT - m0 || v < S.yB + m0) return false; const a = loc(x, y, z, U), b = loc(x, y, z, W), l = Math.sqrt(a * a + b * b); if (l < (e.R - S.W) * .98 || l > (e.R + S.W) * k + 1) return false;
      let t = Math.atan2(b, a); t -= Math.round(t / step) * step; return inSection(S, l * Math.cos(t) - e.R, v, m0);
    };
  } else {
    const S = e.sec;
    for (let j = 0; j + 1 < S.length; j++) { const A = outline(S[j]).map(([u, v]) => P(u, v, S[j].z)), B = outline(S[j + 1]).map(([u, v]) => P(u, v, S[j + 1].z)), ref = P(0, (S[j].yT + S[j].yB + S[j + 1].yT + S[j + 1].yB) / 4, (S[j].z + S[j + 1].z) / 2); for (let f = 0; f < 8; f++) { const g = (f + 1) % 8; faces.push({ q: [A[f], B[f], B[g], A[g]], ref, f, row: j }); } }
    for (const end of [0, 1]) { if (e.mouth && !end) continue; const s = S[end ? S.length - 1 : 0], R = outline(s).map(([u, v]) => P(u, v, s.z)), ref = P(0, (s.yT + s.yB) / 2, s.z + (end ? -3 : 3)); for (const q of [[R[7], R[0], R[1], R[6]], [R[6], R[1], R[2], R[5]], [R[5], R[2], R[3], R[4]]]) faces.push({ q, ref, f: -1, end: 1 + end }); }
    shape.inside = (x, y, z, m0 = 0) => { const s = sectionAt(S, loc(x, y, z, W)); return !!s && inSection(s, loc(x, y, z, U), loc(x, y, z, V), m0); };
  }
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const f of faces) for (const p of f.q) for (let i = 0; i < 3; i++) { if (p[i] < lo[i]) lo[i] = p[i]; if (p[i] > hi[i]) hi[i] = p[i]; }
  if (e.mouth) for (const [u, v] of outline(e.sec[0])) { const p = P(u, v, e.sec[0].z); for (let i = 0; i < 3; i++) { if (p[i] < lo[i]) lo[i] = p[i]; if (p[i] > hi[i]) hi[i] = p[i]; } }
  shape.lo = lo; shape.hi = hi; return shape;
}

export const makeShapes = (list) => list.flatMap((e) => copies(e).map((m, i) => makeShape(e, m, i)));

/** Cells of the lattice along a straight line, each one sharing a face with the next. */
export function trace(p0, p1, org, size, visit) {
  const a = [0, 1, 2].map((i) => (p0[i] - org[i]) / size[i]), b = [0, 1, 2].map((i) => (p1[i] - org[i]) / size[i]), c = a.map(Math.floor), e = b.map(Math.floor), d = [0, 1, 2].map((i) => b[i] - a[i]);
  const s = d.map(Math.sign), t = [0, 1, 2].map((i) => (d[i] ? ((d[i] > 0 ? c[i] + 1 : c[i]) - a[i]) / d[i] : 1e9)), dt = d.map((v) => (v ? Math.abs(1 / v) : 1e9));
  visit(c[0], c[1], c[2]);
  for (let n = Math.abs(e[0] - c[0]) + Math.abs(e[1] - c[1]) + Math.abs(e[2] - c[2]); n > 0; n--) { const i = t[0] < t[1] ? (t[0] < t[2] ? 0 : 2) : t[1] < t[2] ? 1 : 2; c[i] += s[i]; t[i] += dt[i]; visit(c[0], c[1], c[2]); }
}
export { dot };
