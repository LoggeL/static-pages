import * as THREE from 'three';
import { rng, smooth } from '../../math.js';
import { makeNoise, wrapMotion } from './rocks.js';
import { Mesher, PLATING, sceneryMaterial } from './metal.js';

const PAINT = [0.60, 0.60, 0.58], STEEL = [0.32, 0.32, 0.33], SOOT = [0.045, 0.042, 0.040], PRIMER = [0.30, 0.12, 0.05], AMBER = [0.50, 0.24, 0.05];

/** Torn plate: a bent grid whose outline is bitten off by noise, painted outside, primer inside, with a few ribs left. */
function plate(seed, nx, ny, bend) {
  const M = new Mesher(), n = makeNoise(seed), r = rng(seed), LIMIT = 0.80;
  const level = (x, y) => Math.max(Math.abs(x), Math.abs(y)) + 0.55 * n(x * 2.6, y * 2.6, 0) + 0.2 * n(x * 9, y * 9, 1), grid = new Map();
  // border vertices slide inwards onto the tear line, so the outline does not follow the grid
  const P = (i, j, o = 0) => {
    const key = i * 64 + j; let p = grid.get(key);
    if (!p) { let x = i / nx * 2 - 1, y = j / ny * 2 - 1; if (level(x, y) > LIMIT) { let lo = 0.55, hi = 1; for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; if (level(x * m, y * m) > LIMIT) hi = m; else lo = m; } x *= lo; y *= lo; } p = [x, y * ny / nx, bend * (x * x * 0.5 + 0.35 * n(x * 1.6, y * 1.6, 3)) + 0.05 * n(x * 5, y * 5, 7)]; grid.set(key, p); }
    return [p[0], p[1], p[2] + o];
  };
  const keep = (i, j) => level((i + 0.5) / nx * 2 - 1, (j + 0.5) / ny * 2 - 1) < LIMIT;
  const burnt = (i, j) => 1 - 0.88 * smooth(0.52, 0.88, level(i / nx * 2 - 1, j / ny * 2 - 1)), inside = r.chance(0.5) ? PRIMER : STEEL;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    if (!keep(i, j)) continue; const s = [burnt(i, j), burnt(i + 1, j), burnt(i + 1, j + 1), burnt(i, j + 1)];
    M.shade(M.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), PAINT), s); M.shade(M.quad(P(i, j + 1, -0.03), P(i + 1, j + 1, -0.03), P(i + 1, j, -0.03), P(i, j, -0.03), inside), [s[3], s[2], s[1], s[0]]);
    for (const [a, b, c, d, k, l] of [[i, j, i, j + 1, i - 1, j], [i + 1, j + 1, i + 1, j, i + 1, j], [i + 1, j, i, j, i, j - 1], [i, j + 1, i + 1, j + 1, i, j + 1]]) if (!keep(k, l)) M.quad(P(a, b), P(c, d), P(c, d, -0.03), P(a, b, -0.03), STEEL);
    if (j % 4 === 1 && i % 2 === 0) M.strut(P(i, j, -0.09), P(Math.min(nx, i + 2), j, -0.09), 0.055, STEEL);
  }
  return M;
}

/** coarse: for pieces of a few metres, of which there are thousands and which are rarely seen from close up. */
function pieces(coarse) {
  const out = coarse ? [plate(3, 5, 5, 0.5), plate(8, 6, 4, 0.9), plate(21, 4, 6, -0.6)] : [plate(3, 9, 9, 0.5), plate(8, 12, 7, 0.9), plate(21, 7, 11, -0.6)]; let M = new Mesher();
  M.at(0, 0.10, 0, [0.13, 0.02, 1], STEEL); M.at(0, -0.10, 0, [0.13, 0.02, 1], STEEL); M.at(0, 0, 0, [0.018, 0.10, 1], STEEL); M.strut([0, 0.1, 0.6], [0.4, 0.45, 0.75], 0.07, PRIMER); out.push(M);
  M = new Mesher(); M.truss([-1, 0, 0], [1, 0, 0], 0.34, coarse ? 2 : 3, 0.05, STEEL); M.strut([0.9, 0.1, 0.1], [1.25, 0.4, -0.1], 0.05, SOOT); out.push(M);
  M = new Mesher(); for (const [y, z, q, c] of [[0, 0, 0.14, PAINT], [0.24, 0.05, 0.08, AMBER], [-0.05, 0.25, 0.09, STEEL]]) M.lathe([-0.9, y, z], [0.8 + z, y, z], [[0, q * 0.8], [0, q], [0.3, q], [0.3, q * 1.25], [0.34, q * 1.25], [0.34, q], [1, q], [1, q * 0.8]], 9, c); out.push(M);
  M = new Mesher(); M.at(0, 0, 0, [0.42, 0.34, 0.8], [0.20, 0.17, 0.13], 0, 0.97); M.at(0, 0, 0.82, [0.34, 0.27, 0.03], STEEL); for (const x of [-0.28, 0, 0.28]) for (const y of [-1, 1]) M.at(x, 0.35 * y, 0, [0.035, 0.025, 0.78], SOOT); M.at(0, 0, 0, [0.44, 0.36, 0.05], AMBER); out.push(M);
  M = new Mesher(); M.lathe([0, -0.4, 0], [0, 0.5, 0], [[0, 0.3], [0, 0.55], [0.2, 0.56], [0.22, 0.4], [0.75, 0.34], [0.78, 0.2], [1, 0.17], [1, 0]], 12, STEEL); M.strut([0.3, 0.1, 0], [0.8, 0.5, 0.2], 0.06, SOOT); out.push(M);
  return out;
}

/** Drifting wreckage around the camera: plates, beams, pipes. Same wrapping motion as the small rocks. */
export function createScrap({ shared, count, box, sizes, seed, power = 2 }) {
  const r = rng(seed), group = new THREE.Group(), w = wrapMotion(null), geos = [], mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.25, roughness: 0.52 });
  const U = { uNoise: shared.uNoise, uEye: shared.uEye, uTime: shared.uTime, uAvoidA: shared.uAvoidA, uAvoidB: shared.uAvoidB, uAvoidN: shared.uAvoidN, uBox: { value: new THREE.Vector3(...box) }, uLevel: { value: new THREE.Vector2() }, uFlow: { value: new THREE.Vector3() } };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 iLook; varying vec3 vObj, vObjN; varying vec2 vTint;\n${w.head}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${w.normal}\nvObj = position*iPos.w+iLook.x*37.0; vTint = iLook.yz; vObjN = normal;`).replace('#include <begin_vertex>', w.position);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler3D uNoise; varying vec3 vObj, vObjN; varying vec2 vTint;\n${PLATING}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat seam, ppx; vec2 puv; vec3 pl = plating(vObj, vObjN, 2.3, seam, puv, ppx); diffuseColor.rgb *= (0.86+0.24*pl.x)*(1.0-0.5*seam);\nfloat g1 = texture(uNoise, vObj*0.07).r, g2 = texture(uNoise, vObj*0.6).g; float burn = smoothstep(0.02,0.30,g1+0.25*g2+vTint.y*0.25-0.05); diffuseColor.rgb = mix(diffuseColor.rgb*vTint.x*(1.0+0.7*g2), vec3(0.028,0.025,0.023), burn*0.85);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness+0.35*burn-0.3*g2, 0.2, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness*(1.0-0.7*burn);');
  };
  mat.customProgramCacheKey = () => 'hb-scrap';
  const share = [0.2, 0.2, 0.2, 0.12, 0.09, 0.09, 0.03, 0.07], FINE = 0.09;   // the largest pieces carry the full mesh
  for (const coarse of [false, true]) pieces(coarse).forEach((M, k) => {
    const src = M.geometry(), g = new THREE.InstancedBufferGeometry(), n = Math.round(count * share[k] * (coarse ? 1 - FINE : FINE)); if (!n) return; g.index = src.index; for (const a of ['position', 'normal', 'color']) g.setAttribute(a, src.attributes[a]);
    const p = new Float32Array(n * 4), s = new Float32Array(n * 4), l = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const u = coarse ? r() * (1 - FINE) : 1 - r() * FINE, size = sizes[0] * (1 - u * (1 - (sizes[0] / sizes[1]) ** power)) ** (-1 / power), z = r.range(-1, 1), a = r.range(0, 6.2832), q = Math.sqrt(1 - z * z);
      p.set([r(), r(), r(), size], i * 4); s.set([q * Math.cos(a), z, q * Math.sin(a), r.range(0.05, 1.1) / (0.7 + size * 0.2)], i * 4); l.set([r(), r.range(0.6, 1.2), r.range(-1, 1), 0], i * 4);
    }
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(p, 4)); g.setAttribute('iSpin', new THREE.InstancedBufferAttribute(s, 4)); g.setAttribute('iLook', new THREE.InstancedBufferAttribute(l, 4)); g.instanceCount = n; geos.push(g);
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
  });
  return { group, dispose() { mat.dispose(); for (const g of geos) g.dispose(); } };
}

/** One broken hull: a lofted body cut off at a ragged frame, skin partly stripped, decks and frames showing. Axis Z, length in metres. */
function hulk(M, matrix, { seed, length, width, height, from, to, strip }) {
  const r = rng(seed), n = makeNoise(seed), N = Math.max(8, Math.round((to - from) * length / 9)), v = new THREE.Vector3(), T = (p) => v.set(p[0], p[1], p[2]).applyMatrix4(matrix).toArray();
  const taper = (t) => { const a = Math.min(1, Math.max(0.10, (1 - Math.abs(t)) * 3)); return a ** 0.6; };
  const sec = (t, s = 1) => { const w = width * taper(t) * s, h = height * taper(t) * s, z = t * length / 2; return [[-w * 0.55, h], [w * 0.55, h], [w, h * 0.2], [w, -h * 0.35], [w * 0.5, -h], [-w * 0.5, -h], [-w, -h * 0.35], [-w, h * 0.2]].map(([x, y]) => [x, y, z]); };
  const at = (i) => from + (to - from) * i / N, S = 5;
  for (let i = 0; i < N; i++) {
    const a = sec(at(i)), b = sec(at(i + 1)), endT = Math.min(i, N - 1 - i) / N;
    for (let k = 0; k < 8; k++) {
      const m = (k + 1) % 8; M.strut(T(a[k]), T(a[m]), 1.4, STEEL); if (i % 2 === 0) M.strut(T(a[k]), T(b[k]), 1.2, STEEL);
      for (let q = 0; q < S; q++) { // skin panels
        const f = n(i * 0.33, k * 0.9 + q * 0.2, 1) + 0.5 * n(i * 1.1, k * 2 + q * 0.7, 4) + (endT < 0.10 ? 0.5 - endT * 4 : 0); if (f > strip) continue;
        const L = (p, o, t) => [p[0] + (o[0] - p[0]) * t, p[1] + (o[1] - p[1]) * t, p[2] + (o[2] - p[2]) * t], A = L(a[k], a[m], q / S), B = L(a[k], a[m], (q + 1) / S), C = L(b[k], b[m], (q + 1) / S), D = L(b[k], b[m], q / S);
        const c = r.chance(0.05) ? PRIMER : r.chance(0.06) ? STEEL : PAINT, dim = 1 - 0.78 * smooth(strip - 0.38, strip, f); M.shade(M.quad(T(D), T(C), T(B), T(A), c), [dim, dim, dim, dim]); const I = (p) => [p[0] * 0.985, p[1] * 0.985, p[2]]; M.quad(T(I(A)), T(I(B)), T(I(C)), T(I(D)), SOOT);
      }
    }
    if (i % 2 === 0) for (const y of [-0.45, 0.02, 0.5]) { const w = width * taper(at(i)) * 0.86, h = height * taper(at(i)) * y, z = at(i) * length / 2, z2 = at(Math.min(N, i + 2)) * length / 2; if (n(i * 0.5, y * 5, 9) < 0.35) { M.quad(T([-w, h, z2]), T([w, h, z2]), T([w, h, z]), T([-w, h, z]), STEEL); M.quad(T([-w, h - 0.6, z]), T([w, h - 0.6, z]), T([w, h - 0.6, z2]), T([-w, h - 0.6, z2]), SOOT); } }
  }
  const up = sec(0)[0][1]; if (from < -0.1 && to > 0.1) { const m = new THREE.Matrix4(); M.box(m.copy(matrix).multiply(new THREE.Matrix4().makeTranslation(0, up + height * 0.35, length * 0.06)), [width * 0.4, height * 0.4, length * 0.11], PAINT, 0, 0.7); M.box(m.copy(matrix).multiply(new THREE.Matrix4().makeTranslation(0, up + height * 0.95, length * 0.05)), [width * 0.24, height * 0.24, length * 0.05], STEEL, 0, 0.8); }
}

/** Dead fleet in the distance, about 4 km and more from the battle. One merged mesh. */
export function createHulks(shared, { count, seed }) {
  const M = new Mesher(), r = rng(seed), m = new THREE.Matrix4(), q = new THREE.Quaternion(), parts = [[-1, -0.12], [0.08, 1], [-0.55, 0.45], [-1, 0.62], [-0.3, 1]];
  for (let i = 0; i < count; i++) {
    const a = i / count * 6.2832 + r.range(-0.2, 0.2), d = r.range(4300, 8000), L = r.range(260, 620), p = new THREE.Vector3(Math.cos(a) * d, r.range(-1500, 1300), Math.sin(a) * d); q.set(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize();
    const [from, to] = parts[i % parts.length]; hulk(M, m.compose(p, q, new THREE.Vector3(1, 1, 1)), { seed: seed + i * 7, length: L, width: L * r.range(0.06, 0.085), height: L * r.range(0.05, 0.075), from, to, strip: r.range(0.18, 0.42) });
  }
  const geo = M.geometry(), mat = sceneryMaterial(shared, { cell: 11, metalness: 0.4, roughness: 0.62 });
  const mesh = new THREE.Mesh(geo, mat); mesh.matrixAutoUpdate = false;
  return { mesh, dispose() { geo.dispose(); mat.dispose(); } };
}
