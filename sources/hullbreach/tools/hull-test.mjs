/** Compact hull buffers: every triangle is in exactly one range, packed vertices decode to the originals, damage finds every cell it can reach. */
import { WIDTH } from '../src/ship/builder.js';
import { buildClass } from '../src/ship/generate.js';
import { EXT, packHull, packNormal, TIERS, unpack } from '../src/ship/pack.js';

let bad = 0; const ok = (name, pass, info = '') => { if (!pass) bad++; if (!pass || info) console.log(`${pass ? 'ok  ' : 'FEHL'} ${name}${info ? ` (${info})` : ''}`); };
const f = (v, d = 2) => v.toFixed(d), pick = process.argv.slice(2);

{ let worst = 1; for (let i = 0; i < 20000; i++) { const z = 1 - 2 * (i + .5) / 20000, a = i * 2.399963, r = Math.sqrt(1 - z * z), n = [r * Math.cos(a), r * Math.sin(a), z], e = packNormal(...n); let X = (e << 24 >> 24) / 127, Y = (e << 16 >> 24) / 127; const Z = 1 - Math.abs(X) - Math.abs(Y);
  if (Z < 0) { const p = (1 - Math.abs(Y)) * (X < 0 ? -1 : 1), q = (1 - Math.abs(X)) * (Y < 0 ? -1 : 1); X = p; Y = q; } worst = Math.min(worst, (X * n[0] + Y * n[1] + Z * n[2]) / Math.hypot(X, Y, Z)); }
  ok('normals in two bytes', worst > Math.cos(.012), `${f(Math.acos(worst) * 180 / Math.PI)} degrees off at most`); }

for (const id of pick.length ? pick : ['corvette', 'cruiser', 'battleship', 'bastion', 'stretched']) {
  // no class has a piece that reaches further than 32 m from its centre, so one is made: such pieces are stored in coarser units
  const long = id === 'stretched', cls = buildClass(long ? 'frigate' : id); if (long) for (const [p, d] of [[3, 40], [4, 70], [5, 150]]) cls.geo.position[cls.geo.starts[p] * 3 + 2] += d;
  const parts = [cls.geo, cls.geoIn].map((g) => ({ ...g })), t = performance.now(), P = packHull(cls), ms = performance.now() - t, { index, offsets, order, rank, blocks, start, blockAt, sphere, voxels } = P, R = order.length, u = {};

  // ranges: complete, without gaps or overlap, in the right tier and cell
  let at = 0, gaps = 0; for (let k = 0; k < TIERS; k++) { if (offsets[k][0] !== at) gaps++; for (let r = 0; r < R; r++) if (offsets[k][r + 1] < offsets[k][r]) gaps++; at = offsets[k][R]; }
  ok(`${id}: ranges join without gaps and end at the last triangle`, !gaps && at === index.length && index.length === P.tris * 3);
  let base = 0, wrong = 0, sized = 0; const want = new Float64Array(P.tris); let w = 0;
  parts.forEach((g) => { for (let i = 0; i < g.tris; i++) { want[w++] = (g.index[i * 3] + base) * 3 + (g.index[i * 3 + 1] + base) * 5 + (g.index[i * 3 + 2] + base) * 7; if (g.tier[i] >= EXT) sized++; } base += g.verts; });
  const have = new Float64Array(P.tris); for (let k = 0; k < TIERS; k++) for (let r = 0; r < R; r++) for (let i = offsets[k][r]; i < offsets[k][r + 1]; i += 3) {
    have[i / 3] = index[i] * 3 + index[i + 1] * 5 + index[i + 2] * 7; if (P.piece[(P.vert[index[i] * 4 + 3] & 0xffffff) * 4 + 3] % 0x1000000 !== order[r] || (index[i] >= parts[0].verts) !== (k >= EXT)) wrong++; }
  want.sort(); have.sort(); let lost = 0; for (let i = 0; i < want.length; i++) if (want[i] !== have[i]) lost++;
  ok(`${id}: every triangle exactly once`, !lost, `${P.tris} in ${TIERS} tiers, packed in ${f(ms, 0)} ms`); ok(`${id}: triangles in the range of their cell and layer`, !wrong && !sized, wrong ? `${wrong} wrong` : '');

  const units = [0, 0, 0, 0]; for (let i = 0; i < P.pieces; i++) units[P.piece[i * 4 + 2] >>> 3 & 3]++; ok(`${id}: units`, long ? units.slice(1).every((x) => x > 0) : units[0] === P.pieces, long ? units.join(' ') : '');

  // vertices
  let dp = 0, dn = 1, da = 0, ds = 0, dc = 0, duv = 0, out = 0, blind = 0; base = 0; const { org, vs } = cls;
  for (const g of parts) {
    for (let p = 0; p < g.starts.length; p++) for (let v = g.starts[p], e = g.starts[p + 1] ?? g.verts, u0 = NaN, v0 = NaN; v < e; v++) {
      unpack(P, base + v, u); const x = g.position[v * 3], y = g.position[v * 3 + 1], z = g.position[v * 3 + 2]; dp = Math.max(dp, Math.abs(u.x - x), Math.abs(u.y - y), Math.abs(u.z - z));
      const a = g.normal[v * 4], b = g.normal[v * 4 + 1], c = g.normal[v * 4 + 2]; dn = Math.min(dn, (u.nx * a + u.ny * b + u.nz * c) / (Math.hypot(a, b, c) || 1));
      if (u.ao !== g.aux[v * 4] || u.tint !== g.aux[g.starts[p] * 4 + 2] || u.mat !== g.aux[v * 4 + 3] || u.inner !== (g.aux[v * 4 + 1] ? 1 : 0) || u.cell !== g.owner[p]) da++;
      ds = Math.max(ds, Math.abs(u.seed - g.piece[p * 4 + 3])); dc = Math.max(dc, Math.abs(u.cx - g.piece[p * 4]), Math.abs(u.cy - g.piece[p * 4 + 1]), Math.abs(u.cz - g.piece[p * 4 + 2]));
      const mu = u.u - g.uv[v * 2], mv = u.v - g.uv[v * 2 + 1]; if (v === g.starts[p]) { u0 = mu; v0 = mv; } duv = Math.max(duv, Math.abs(mu - u0), Math.abs(mv - v0));
      const r = rank[g.owner[p]], k = blockAt[r] * 4; if (Math.hypot(x - sphere[k], y - sphere[k + 1], z - sphere[k + 2]) > sphere[k + 3] + .002) out++;
      const o = r * 6, i = (x - org[0]) / vs[0] - .5, j = (y - org[1]) / vs[1] - .5, l = (z - org[2]) / vs[2] - .5, [X, Y, Z] = cls.vdim, cl = (q, n) => Math.min(n - 1, Math.max(0, q));
      if (cl(Math.floor(i), X) < voxels[o] || cl(Math.floor(i) + 1, X) > voxels[o + 3] || cl(Math.floor(j), Y) < voxels[o + 1] || cl(Math.floor(j) + 1, Y) > voxels[o + 4] || cl(Math.floor(l), Z) < voxels[o + 2] || cl(Math.floor(l) + 1, Z) > voxels[o + 5]) blind++;
    }
    base += g.verts;
  }
  ok(`${id}: vertices decode`, dp < (long ? .0082 : .0006) && dn > .9998 && !da && ds < 1e-5 && dc < .0006 && duv < .0026, `position ${f(dp * 1000)} mm, normal ${f(Math.acos(Math.min(1, dn)) * 180 / Math.PI)} degrees, uv ${f(duv * 1000)} mm${da ? `, ${da} attributes wrong` : ''}`);
  ok(`${id}: blocks enclose their cells`, !out && start[blocks] === R, out ? `${out} outside` : ''); ok(`${id}: damage finds every cell it reaches`, !blind, blind ? `${blind} missed` : '');
}
ok('tiers get finer', WIDTH.every((x, i) => !i || x < WIDTH[i - 1]));
process.exitCode = bad ? 1 : 0;
