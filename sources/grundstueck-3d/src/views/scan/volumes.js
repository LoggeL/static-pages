// Räume, die das neue Haus belegt, in Haus-lokalen Koordinaten – abgeleitet aus spec.js.
// Splats darin werden ausgeblendet (Shader in splat-fx.js) und beim Messen übersprungen
// (pick-worker.js). Ohne three.js und DOM, damit der Worker es importieren kann.

export const EXTENT_K = 1.4; // so viele Sigma eines Splats dürfen nicht in einen Raum ragen

// minH: nur ausblenden, was mindestens so hoch über dem Boden liegt (null: immer)
const box = (name, x0, x1, y0, y1, z0, z1, minH = null) => ({ name, min: [x0, y0, z0], max: [x1, y1, z1], minH });

export function buildVolumes(spec) {
  const L = spec.footprint.length, W = spec.footprint.width;
  const hl = L / 2, hw = W / 2;
  const h = spec.heights;
  const eg = spec.levels.eg.openings;
  const out = [];
  // Baukörper (Wände, Sockel, Räume) und alles über dem Grundriss bis weit über den First
  out.push(box('haus', -hl - 0.06, hl + 0.06, -3, h.eaveWallY + 0.4, -hw - 0.06, hw + 0.06));
  out.push(box('dach', -hl - 0.1, hl + 0.1, h.eaveHofUnderY - 0.25, 30, -hw - 0.1, hw + spec.roof.overhangEast + 0.2));

  // Außentreppe Hof/Kanal samt Podest und Geländer (Grundfläche aus spec.entrance.side)
  const side = spec.entrance.side.exteriorFootprintLocal;
  const xs = side.map((p) => p[0]), zs = side.map((p) => p[1]);
  out.push(box('hoftreppe', Math.min(...xs) - 0.15, Math.max(...xs) + 0.15, -3, 2.4, Math.min(...zs) - 0.1, Math.max(...zs) + 0.15));

  // Gartenstufe samt Austritt vor der Gartentür
  const g = spec.entrance.garden.exteriorFootprintLocal;
  const gz = g.map((p) => p[1]);
  const gDoor = eg.find((o) => o.id === spec.entrance.garden.openingId);
  const z0 = Math.min(...gz, gDoor.s0 - hw), z1 = Math.max(...gz, gDoor.s1 - hw);
  out.push(box('gartenstufe', hl, hl + 0.45, -1, 2.4, z0 - 0.05, z1 + 0.05));
  out.push(box('gartenzugang', hl, hl + 1.6, -2, 2.6, z0 - 0.2, z1 + 0.2, 0.12));

  // Zugang zur Haustür an der Dautengasse (Split-Level: Schwelle auf -1,44 m)
  const main = eg.find((o) => o.id === spec.entrance.main.openingId);
  out.push(box('haustuer', -hl - 1.4, -hl, -3, 1.2, main.s0 - hw - 0.2, main.s1 - hw + 0.2, 0.12));

  // Baufeld: Bewuchs, der direkt an den Fassaden steht (Boden bleibt)
  out.push(box('baufeld', -hl - 0.9, hl + 1.3, -3, 30, -hw - 0.35, hw + 1.5, 0.35));
  return out;
}

// Höhe des Bodens (Welt) an (x, z) aus dem Raster von core/ground.js – nächste Zelle, wie im Shader.
export function groundAt(grid, x, z) {
  const j = Math.min(grid.cols - 1, Math.max(0, Math.floor((x - grid.x0) / grid.cell)));
  const i = Math.min(grid.rows - 1, Math.max(0, Math.floor((z - grid.z0) / grid.cell)));
  return grid.H[i * grid.cols + j];
}

// Raster ohne Lücken: Zellen ohne Höhe erhalten den Mittelwert ihrer Nachbarn.
export function filledGrid(ground) {
  const { x0, z0, cell, cols, rows } = ground;
  const H = Float32Array.from(ground.H);
  let holes = [];
  for (let k = 0; k < H.length; k++) if (!Number.isFinite(H[k])) holes.push(k);
  while (holes.length && holes.length < H.length) {
    const next = [], set = [];
    for (const k of holes) {
      const i = Math.floor(k / cols), j = k % cols;
      let sum = 0, n = 0;
      for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) {
        if (a < 0 || b < 0 || a >= rows || b >= cols) continue;
        const v = H[a * cols + b];
        if (Number.isFinite(v)) { sum += v; n++; }
      }
      if (n) set.push([k, sum / n]); else next.push(k);
    }
    for (const [k, v] of set) H[k] = v;
    holes = next;
  }
  return { x0, z0, cell, cols, rows, H };
}

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// Schwellen der Dichte (Splats je 1 Mio. in der Nachbarschaft): darunter gilt ein Splat als verloren
export const LONELY = [30, 110];

/*
 * Restdeckkraft nach dem Aufräumen der Aufnahmefehler (nur solange das Haus gezeigt wird).
 * Dieselbe Regel steht in GLSL in splat-fx.js – beide gemeinsam ändern.
 * h: Höhe über Boden, r: Abstand zum Haus im Grundriss, big/mid/small: Sigma (lokal), sky: 0..1,
 * a: Deckkraft, density: Wert aus dem Dichteraster.
 */
export function cleanupAlpha(h, r, big, mid, sky, a, density) {
  let k = 1;
  const away = smooth(1, 5, r);
  k *= 1 - away * smooth(0.22, 0.45, big);
  k *= 1 - away * smooth(0.1, 0.25, big) * (1 - smooth(0.08, 0.22, mid / big));
  k *= 1 - sky * smooth(0.04, 0.1, big) * away;
  k *= 1 - smooth(2.6, 4.5, h) * smooth(4, 9, r);
  k *= 1 - smooth(0.8, 1.8, h) * smooth(9, 15, r);
  if (density !== null) {
    const lonely = 1 - smooth(LONELY[0], LONELY[1], density);
    k *= 1 - lonely * Math.max(smooth(0.25, 0.6, h) * smooth(0.8, 2.5, r), smooth(5, 8, r));
  }
  k *= 1 - (1 - smooth(0.12, 0.5, a * k)) * smooth(3, 9, r); // blasse Schleier
  k *= 1 - smooth(17, 27, r);
  return k;
}

export function densityAt(d, x, h, z) {
  const ix = Math.floor((x - d.x0) / d.cell), iy = Math.floor((h - d.hMin) / d.cell), iz = Math.floor((z - d.z0) / d.cell);
  if (ix < 0 || ix >= d.nx || iy < 0 || iy >= d.ny || iz < 0 || iz >= d.nz) return 0;
  return d.data[(iy * d.nz + iz) * d.nx + ix];
}

/*
 * Maske der ausgeblendeten Splats, gleiche Regel wie der Shader.
 * spec: { volumes, matrix (Splat-lokal → Haus-lokal, 16, spaltenweise), world (Splat-lokal → Welt),
 *         grid, maxH (null oder: alles höher als maxH über Boden ausgeblendet),
 *         cleanup (null oder { hl, hw, density }) }
 */
export function splatMask(spec, C, S, Q, A = null) {
  const n = C.length / 3;
  const mask = new Uint8Array(n);
  const M = spec.matrix, Wm = spec.world, vols = spec.volumes;
  const p = [0, 0, 0], ext = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const i3 = 3 * i, i4 = 4 * i;
    const x = C[i3], y = C[i3 + 1], z = C[i3 + 2];
    for (let a = 0; a < 3; a++) p[a] = M[a] * x + M[4 + a] * y + M[8 + a] * z + M[12 + a];
    const wx = Wm[0] * x + Wm[4] * y + Wm[8] * z + Wm[12];
    const wy = Wm[1] * x + Wm[5] * y + Wm[9] * z + Wm[13];
    const wz = Wm[2] * x + Wm[6] * y + Wm[10] * z + Wm[14];
    const h = wy - groundAt(spec.grid, wx, wz);
    if (spec.maxH !== null && h > spec.maxH) { mask[i] = 1; continue; }
    const cl = spec.cleanup;
    if (cl && A) {
      const r = Math.hypot(Math.max(0, Math.abs(p[0]) - cl.hl), Math.max(0, Math.abs(p[2]) - cl.hw));
      const s0 = S[i3], s1 = S[i3 + 1], s2 = S[i3 + 2];
      const big = Math.max(s0, s1, s2), mid = s0 + s1 + s2 - big - Math.min(s0, s1, s2);
      const density = cl.density ? densityAt(cl.density, wx, h, wz) : null;
      // Himmelsfarbe kennt der Worker nicht; diese Flecken sind fast alle auch vereinzelt
      if (cleanupAlpha(h, r, big, mid, 0, A[i], density) * A[i] < 0.08) { mask[i] = 1; continue; }
    }
    if (!vols.length) continue;
    // Sigma-Ausdehnung entlang der Hausachsen: Zeilenbetrag von M · R(q) · diag(sigma)
    const qx = Q[i4], qy = Q[i4 + 1], qz = Q[i4 + 2], qw = Q[i4 + 3];
    const R = [
      1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy + qw * qz), 2 * (qx * qz - qw * qy),
      2 * (qx * qy - qw * qz), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz + qw * qx),
      2 * (qx * qz + qw * qy), 2 * (qy * qz - qw * qx), 1 - 2 * (qx * qx + qy * qy),
    ];
    for (let a = 0; a < 3; a++) {
      let sum = 0;
      for (let c = 0; c < 3; c++) {
        const v = (M[a] * R[3 * c] + M[4 + a] * R[3 * c + 1] + M[8 + a] * R[3 * c + 2]) * S[i3 + c];
        sum += v * v;
      }
      ext[a] = EXTENT_K * Math.sqrt(sum);
    }
    for (const v of vols) {
      if (v.minH !== null && h <= v.minH) continue;
      // unter dem Boden liegende Ausdehnung von Bodensplats zählt nicht für „nur über Boden“
      const e = v.minH === null ? ext : [Math.min(ext[0], 0.3), Math.min(ext[1], 0.3), Math.min(ext[2], 0.3)];
      if (p[0] > v.min[0] - e[0] && p[0] < v.max[0] + e[0]
        && p[1] > v.min[1] - e[1] && p[1] < v.max[1] + e[1]
        && p[2] > v.min[2] - e[2] && p[2] < v.max[2] + e[2]) { mask[i] = 1; break; }
    }
  }
  return mask;
}
