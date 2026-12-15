// Dargestellte Geländehöhe: auf den eigenen Flurstücken und am Haus gilt das Messraster (nur leicht
// entrauscht), weiter weg wird kräftig geglättet (Messreste von Bewuchs). Abgetragen wird nur, wo eine
// Stufe oder Schwelle sonst verdeckt wäre.
// Alle Flächen, Linien und groundHeight() nutzen dasselbe.
import { distToPoly } from './layout.js';

const STEP = 0.25;

function rawGrid(ground, patch) {
  const cols = Math.round((patch.x1 - patch.x0) / STEP) + 1;
  const rows = Math.round((patch.z1 - patch.z0) / STEP) + 1;
  const v = new Float32Array(cols * rows);
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const r = ground.sample(patch.x0 + j * STEP, patch.z0 + i * STEP);
      v[i * cols + j] = r && !r.error && Number.isFinite(r.y) ? r.y : NaN;
    }
  }
  return { v, cols, rows };
}

// Lücken (ohne Höhe oder unter dem Haus) glatt aus dem Rand füllen.
function fillHoles({ v, cols, rows }) {
  const holes = [];
  for (let k = 0; k < v.length; k++) if (Number.isNaN(v[k])) holes.push(k);
  if (!holes.length) return;
  const around = (k) => {
    const i = Math.floor(k / cols), j = k % cols, out = [];
    if (j > 0) out.push(k - 1);
    if (j < cols - 1) out.push(k + 1);
    if (i > 0) out.push(k - cols);
    if (i < rows - 1) out.push(k + cols);
    return out;
  };
  let open = holes.slice();
  while (open.length) {
    const next = [], found = [];
    for (const k of open) {
      let s = 0, n = 0;
      for (const m of around(k)) if (!Number.isNaN(v[m])) { s += v[m]; n++; }
      if (n) found.push([k, s / n]);
      else next.push(k);
    }
    if (!found.length) { for (const k of next) v[k] = 0; break; }
    for (const [k, y] of found) v[k] = y;
    open = next;
  }
  for (let it = 0; it < 250; it++) {
    for (const k of holes) {
      let s = 0, n = 0;
      for (const m of around(k)) { s += v[m]; n++; }
      v[k] += (s / n - v[k]) * 1.6;
    }
  }
}

// Median über 3 x 3 Stützen im Abstand von `stride` Zellen.
function median({ v, cols, rows }, stride) {
  const out = new Float32Array(v.length);
  const win = [];
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      win.length = 0;
      for (let a = -stride; a <= stride; a += stride) {
        for (let b = -stride; b <= stride; b += stride) {
          const y = Math.max(0, Math.min(rows - 1, i + a)), x = Math.max(0, Math.min(cols - 1, j + b));
          win.push(v[y * cols + x]);
        }
      }
      win.sort((p, q) => p - q);
      out[i * cols + j] = win[4];
    }
  }
  return out;
}

function gauss(v, cols, rows, sigma) {
  const r = Math.ceil((sigma * 2.5) / STEP);
  const w = [];
  for (let d = -r; d <= r; d++) w.push(Math.exp(-((d * STEP) ** 2) / (2 * sigma * sigma)));
  const sum = w.reduce((a, b) => a + b, 0);
  const pass = (src, dx, dz) => {
    const out = new Float32Array(src.length);
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        let s = 0;
        for (let d = -r; d <= r; d++) {
          const y = Math.max(0, Math.min(rows - 1, i + d * dz)), x = Math.max(0, Math.min(cols - 1, j + d * dx));
          s += src[y * cols + x] * w[d + r];
        }
        out[i * cols + j] = s / sum;
      }
    }
    return out;
  };
  return pass(pass(v, 1, 0), 0, 1);
}

// Einzelne hohe Messzellen sind Sträucher, keine Geländeform: an den weiträumigen Median binden.
function despike(v, cols, rows, tolerance) {
  const every = 4, reach = 14, stride = 2; // 1-m-Stützen, Fenster ±3,5 m
  const cw = Math.ceil((cols - 1) / every) + 1, ch = Math.ceil((rows - 1) / every) + 1;
  const med = new Float32Array(cw * ch);
  const win = [];
  for (let i = 0; i < ch; i++) {
    for (let j = 0; j < cw; j++) {
      win.length = 0;
      for (let a = -reach; a <= reach; a += stride) {
        const y = i * every + a;
        for (let b = -reach; b <= reach; b += stride) {
          const x = j * every + b;
          if (y >= 0 && y < rows && x >= 0 && x < cols) win.push(v[y * cols + x]);
        }
      }
      win.sort((p, q) => p - q);
      med[i * cw + j] = win[win.length >> 1];
    }
  }
  const out = new Float32Array(v.length);
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const ci = Math.min(ch - 2, Math.floor(i / every)), cj = Math.min(cw - 2, Math.floor(j / every));
      const ti = i / every - ci, tj = j / every - cj, k = ci * cw + cj;
      const m = (med[k] * (1 - tj) + med[k + 1] * tj) * (1 - ti) + (med[k + cw] * (1 - tj) + med[k + cw + 1] * tj) * ti;
      const y = v[i * cols + j];
      out[i * cols + j] = Math.max(m - tolerance, Math.min(m + tolerance, y));
    }
  }
  return out;
}

// Nur Abtrag: an der Fläche auf die Höhe des Bauteils, daneben mit steiler Böschung zurück.
function applyPads(v, cols, rows, patch, pads) {
  for (const pad of pads) {
    for (let i = 0; i < rows; i++) {
      const z = patch.z0 + i * STEP;
      for (let j = 0; j < cols; j++) {
        const x = patch.x0 + j * STEP;
        const k = i * cols + j;
        if (v[k] > pad.y) v[k] = Math.min(v[k], pad.y + distToPoly([x, z], pad.poly) * pad.slope);
      }
    }
  }
}

const locate = (arr, x) => {
  let lo = 0, hi = arr.length - 2;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (arr[m] <= x) lo = m; else hi = m - 1;
  }
  return lo;
};

// xs/zs: Gitterlinien des Geländenetzes. height() interpoliert genau auf diesem Netz.
export function createHeightfield({ ground, patch, own, pads, xs, zs }) {
  const g = rawGrid(ground, patch);
  const { cols, rows } = g;
  const weight = new Float32Array(cols * rows); // 0 = wie gemessen, 1 = geglättet
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const p = [patch.x0 + j * STEP, patch.z0 + i * STEP];
      const d = Math.min(...own.map((parcel) => distToPoly(p, parcel)));
      const t = Math.max(0, Math.min(1, (d - 0.5) / 3));
      weight[i * cols + j] = t * t * (3 - 2 * t);
    }
  }
  fillHoles(g);
  const near = gauss(despike(g.v, cols, rows, 0.9), cols, rows, 0.2);
  const far = gauss(despike(median(g, 2), cols, rows, 0.35), cols, rows, 1.15);
  const fine = near.map((y, k) => y + (far[k] - y) * weight[k]);
  applyPads(fine, cols, rows, patch, pads);

  const bil = (x, z) => {
    const fx = Math.max(0, Math.min(cols - 1.001, (x - patch.x0) / STEP));
    const fz = Math.max(0, Math.min(rows - 1.001, (z - patch.z0) / STEP));
    const j = Math.floor(fx), i = Math.floor(fz), tx = fx - j, tz = fz - i, k = i * cols + j;
    return (fine[k] * (1 - tx) + fine[k + 1] * tx) * (1 - tz) + (fine[k + cols] * (1 - tx) + fine[k + cols + 1] * tx) * tz;
  };

  const nx = xs.length, H = new Float32Array(nx * zs.length);
  let min = Infinity, max = -Infinity;
  zs.forEach((z, i) => xs.forEach((x, j) => {
    const y = bil(x, z);
    H[i * nx + j] = y;
    min = Math.min(min, y);
    max = Math.max(max, y);
  }));

  const height = (x, z) => {
    const cx = Math.max(xs[0], Math.min(xs[nx - 1], x));
    const cz = Math.max(zs[0], Math.min(zs[zs.length - 1], z));
    const j = locate(xs, cx), i = locate(zs, cz), k = i * nx + j;
    const tx = (cx - xs[j]) / (xs[j + 1] - xs[j]), tz = (cz - zs[i]) / (zs[i + 1] - zs[i]);
    return (H[k] * (1 - tx) + H[k + 1] * tx) * (1 - tz) + (H[k + nx] * (1 - tx) + H[k + nx + 1] * tx) * tz;
  };

  return { height, min, max };
}
