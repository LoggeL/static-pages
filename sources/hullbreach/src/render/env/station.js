import * as THREE from 'three';
import { rng } from '../../math.js';
import { Mesher, bakeStaticShadow, createLamps, sceneryMaterial } from './metal.js';

const WHITE = [0.56, 0.56, 0.54], GREY = [0.27, 0.275, 0.28], DARK = [0.075, 0.078, 0.085], GOLD = [0.42, 0.27, 0.10], CELL = [0.012, 0.018, 0.045], AMBER = [0.60, 0.27, 0.05];

/** Orbital yard: spine, habitat ring, solar wings, tank farm and a dry dock around a half-plated hull. About 1.5 km long, scenery only. */
export function createStation(renderer, shared, { position, quaternion, sunDir }) {
  const M = new Mesher(), r = rng(404), lamps = [], red = (x, y, z, s = 9, per = 2.4, ph = 0) => lamps.push([x, y, z, 14, 1.2, 0.6, s, per, ph]), white = (x, y, z, s = 8) => lamps.push([x, y, z, 9, 8.4, 7, s, 0, 0]);
  // spine along X
  M.lathe([-520, 0, 0], [520, 0, 0], [[0, 0], [0, 20], [0.03, 34], [0.16, 34], [0.17, 24], [0.26, 24], [0.27, 40], [0.44, 40], [0.455, 27], [0.56, 27], [0.57, 36], [0.70, 36], [0.71, 22], [0.86, 22], [0.87, 32], [0.97, 32], [1, 12], [1, 0]], 28, WHITE, 1);
  for (const x of [-470, -300, -205, -70, 40, 150, 260, 330, 430]) M.lathe([x - 5, 0, 0], [x + 5, 0, 0], [[0, 36], [0, 46], [1, 46], [1, 36]], 28, GREY);
  for (let i = 0; i < 70; i++) { const x = r.range(-500, 500), a = r.range(0, 6.283), R = 33; const m = new THREE.Matrix4().makeRotationX(a).multiply(new THREE.Matrix4().makeTranslation(x, R, 0)); M.box(m, [r.range(4, 16), r.range(3, 11), r.range(3, 9)], r.pick([WHITE, GREY, GREY, DARK]), r.chance(0.3) ? 1 : 0); }
  // habitat ring in the YZ plane
  const ring = 235, tube = 25, seg = 72, sd = 10;
  const rx = -118;
  for (let i = 0; i < seg; i++) for (let j = 0; j < sd; j++) {
    const P = (a, b) => { const t = a / seg * 6.28319, u = (b + 0.5) / sd * 6.28319, q = ring + Math.cos(u) * tube; return [rx + Math.sin(u) * tube * 1.25, Math.cos(t) * q, Math.sin(t) * q]; };
    M.quad(P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), i % 12 < 1 ? AMBER : i % 4 === 0 ? GREY : WHITE, j % 5 === 0 || j === 4 || j === 9 ? 1 : 0);
  }
  for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28319, c = Math.cos(a), s = Math.sin(a); M.cyl([rx, c * 30, s * 30], [rx, c * (ring - tube + 3), s * (ring - tube + 3)], 9, 12, WHITE, 1); M.truss([rx + 26, c * 34, s * 34], [rx + 26, c * (ring - 12), s * (ring - 12)], 11, 9, 2.4, GREY); red(rx, c * (ring + tube + 3), s * (ring + tube + 3), 10, 2.4, k / 6); }
  // solar wings on two masts
  for (const x of [395, 470]) for (const s of [-1, 1]) {
    M.truss([x, s * 30, 0], [x, s * 430, 0], 12, 18, 2.6, GREY);
    for (let k = 0; k < 5; k++) for (const e of [-1, 1]) {
      const y = s * (92 + k * 78), m = new THREE.Matrix4().makeTranslation(x, y, e * 66).multiply(new THREE.Matrix4().makeRotationY(0.62)); M.box(m, [2, 35, 56], CELL);
      for (let q = -2; q <= 2; q++) M.box(m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, q * 27.5)), [2.8, 35, 0.9], GOLD);
      for (const q of [-1, 0, 1]) M.box(m.clone().multiply(new THREE.Matrix4().makeTranslation(0, q * 35, 0)), [2.8, 0.9, 56], GOLD);
    }
    red(x, s * 436, 0, 9, 3.1, s * 0.3 + 0.5);
  }
  // radiators
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) M.at(205 + k * 21, 0, s * 128, [1.4, 26, 88], [0.62, 0.62, 0.60]);
  // tank farm
  for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283, y = Math.cos(a) * 66, z = Math.sin(a) * 66; M.lathe([-262, y, z], [-178, y, z], [[0, 0], [0.04, 11], [0.16, 18], [0.84, 18], [0.96, 11], [1, 0]], 16, k % 5 === 0 ? AMBER : WHITE); M.strut([-220, y * 0.45, z * 0.45], [-220, y * 0.8, z * 0.8], 6, GREY); }
  // dry dock below the spine: cage, cradle, hull in frame
  const dy = -330, L = 330, W = 92, H = 84;
  for (const [y, z] of [[-H, -W], [-H, W], [H, -W], [H, W]]) M.truss([-L, dy + y, z], [L, dy + y, z], 15, 26, 2.8, GREY);
  for (let k = 0; k <= 6; k++) { const x = -L + k * L / 3; M.truss([x, dy + H, -W], [x, dy + H, W], 13, 8, 2.5, GREY); M.truss([x, dy - H, -W], [x, dy - H, W], 13, 8, 2.5, GREY); for (const s of [-1, 1]) { M.truss([x, dy - H, s * W], [x, dy + H, s * W], 13, 7, 2.5, GREY); white(x, dy + H - 9, s * (W - 9), 9); white(x, dy - H + 9, s * (W - 9), 7); red(x, dy - H - 9, s * W, 8, 1.7, k * 0.13); } }
  for (const x of [-190, 0, 190]) { M.truss([x, -40, 0], [x, dy + H, 0], 24, 9, 3.2, GREY); M.cyl([x + 20, -36, 0], [x + 20, dy + H, 0], 7, 12, WHITE, 1); }
  const hull = (t) => { const e = Math.max(0.12, Math.min(1, (1 - Math.abs(t * 1.02 + 0.06)) * 3.2)); return [44 * e ** 0.55, 34 * e ** 0.6]; };
  const ringAt = (t) => { const [w, h] = hull(t), x = t * 285; return [[x, dy + h, -w * 0.5], [x, dy + h, w * 0.5], [x, dy + h * 0.25, w], [x, dy - h * 0.35, w], [x, dy - h, w * 0.45], [x, dy - h, -w * 0.45], [x, dy - h * 0.35, -w], [x, dy + h * 0.25, -w]]; };
  const N = 34;
  for (let i = 0; i < N; i++) {
    const a = ringAt(-1 + 2 * i / N), b = ringAt(-1 + 2 * (i + 1) / N), skin = i < 15 ? 0.94 : i < 22 ? 0.55 : 0.12;
    for (let k = 0; k < 8; k++) { const n = (k + 1) % 8; M.strut(a[k], a[n], 3, GREY); M.strut(a[k], b[k], 2.2, GREY); if (r() < skin) M.quad(b[k], b[n], a[n], a[k], r.chance(0.12) ? [0.30, 0.13, 0.06] : r.pick([WHITE, WHITE, GREY]), 0); }
  }
  M.at(-60, dy, 0, [215, 12, 20], DARK, 1);
  for (const x of [-120, 90, 235]) { M.at(x, dy + H - 14, 0, [9, 7, W - 8], AMBER); M.strut([x, dy + H - 20, 26], [x, dy + 36, 26], 3, DARK); M.at(x, dy + H - 24, 26, [8, 6, 8], AMBER, 0); white(x, dy + H - 30, 26, 14); }
  // berths with containers, antenna farm
  for (const s of [-1, 1]) { M.truss([120, 0, s * 38], [120, 0, s * 330], 16, 15, 2.8, GREY); for (let k = 0; k < 26; k++) M.at(120 + r.pick([-19, 19]), r.pick([-9, 9]), s * (74 + Math.floor(k / 2) * 19), [8, 7.5, 8], r.pick([WHITE, GREY, AMBER, [0.10, 0.16, 0.22], GREY])); red(120, 0, s * 338, 9, 2, 0.4); }
  M.truss([-470, 30, 0], [-470, 210, 0], 9, 12, 2, GREY); M.lathe([-470, 215, 0], [-505, 250, 0], [[0, 3], [0.2, 26], [1, 46], [0.98, 45], [0.22, 24], [0, 0]], 24, WHITE); red(-470, 214, 0, 9, 1.3, 0);

  const geo = M.geometry(), matrix = new THREE.Matrix4().compose(position, quaternion, new THREE.Vector3(1, 1, 1));
  const shadow = bakeStaticShadow(renderer, geo, matrix, sunDir), mat = sceneryMaterial(shared, { shadow });
  const group = new THREE.Group(), mesh = new THREE.Mesh(geo, mat), lights = createLamps(lamps, shared);
  group.add(mesh, lights); group.position.copy(position); group.quaternion.copy(quaternion);
  return { group, dispose() { geo.dispose(); mat.dispose(); shadow.dispose(); lights.geometry.dispose(); lights.material.dispose(); } };
}
