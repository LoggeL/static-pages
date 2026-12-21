import * as THREE from 'three';
import { rng } from '../math.js';

/** Tileable hull detail: rg = normal, b = roughness offset, a = edge wear and cavity. */
export function hullTile(size = 1024, seed = 5) {
  const r = rng(seed), H = new Float32Array(size * size), R = new Float32Array(size * size).fill(.5), W = new Float32Array(size * size);
  const idx = (x, y) => (((y % size) + size) % size) * size + (((x % size) + size) % size);
  const groove = 3 * size / 1024;
  const rect = (x0, y0, w, h, dh, dr) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const e = Math.min(x, y, w - 1 - x, h - 1 - y), i = idx(x0 + x, y0 + y);
      const g = e < groove ? 0 : Math.min(1, (e - groove) / 2.5);
      H[i] = dh + g * 1.0; R[i] = .5 + dr; W[i] = e < groove ? 1 : Math.max(0, .75 - (e - groove) / 7);
    }
  };
  const bolt = (cx, cy, rad, up) => {
    for (let y = -rad - 1; y <= rad + 1; y++) for (let x = -rad - 1; x <= rad + 1; x++) {
      const d = Math.hypot(x, y); if (d > rad) continue; const i = idx(cx + x, cy + y);
      H[i] += up * Math.min(1, (rad - d) / 1.5); if (d > rad - 1.6) W[i] = Math.max(W[i], .5);
    }
  };
  const split = (x, y, w, h, n) => {
    if (n <= 0 || Math.max(w, h) < size * .1 || (n < 3 && r() < .22)) {
      rect(x, y, w, h, r.range(-.5, .7), r.range(-.16, .16));
      const m = 10 * size / 1024;
      if (r() < .55) { const step = Math.round(r.pick([22, 34, 46]) * size / 1024); for (let i = m; i < w - m; i += step) { bolt(x + i | 0, y + m | 0, 2.6, .5); bolt(x + i | 0, y + h - m | 0, 2.6, .5); } }
      if (w > size * .09 && h > size * .07 && r() < .3) { // louvre
        const lw = w * r.range(.35, .6) | 0, n2 = r.int(4, 8), lx = x + w * .2 | 0, ly = y + h * .25 | 0;
        for (let k = 0; k < n2; k++) for (let a = 0; a < lw; a++) for (let b = 0; b < 6; b++) { const i = idx(lx + a, ly + k * 11 + b); H[i] -= (1 - Math.abs(b - 3) / 3.5) * 2.2; W[i] = Math.max(W[i], .5); }
      } else if (w > size * .1 && h > size * .1 && r() < .32) rect(x + w * .3 | 0, y + h * .3 | 0, w * .36 | 0, h * .34 | 0, r.range(.4, 1.5), r.range(-.2, .2));
      return;
    }
    if (w > h * r.range(.8, 1.3)) { const k = Math.round(w * r.range(.32, .68)); split(x, y, k, h, n - 1); split(x + k, y, w - k, h, n - 1); }
    else { const k = Math.round(h * r.range(.32, .68)); split(x, y, w, k, n - 1); split(x, y + k, w, h - k, n - 1); }
  };
  split(0, 0, size, size, 6);
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, dx = (H[idx(x + 1, y)] - H[idx(x - 1, y)]) * .55, dy = (H[idx(x, y + 1)] - H[idx(x, y - 1)]) * .55, l = Math.hypot(dx, dy, 1);
    out[i * 4] = 127.5 - dx / l * 127; out[i * 4 + 1] = 127.5 - dy / l * 127; out[i * 4 + 2] = R[i] * 255; out[i * 4 + 3] = W[i] * 255;
  }
  return finish(out, size);
}

/** Tileable noise: r = soft clouds, g = streaks along u, b = fine grain, a = mid octave. */
export function noiseTile(size = 512, seed = 9) {
  const r = rng(seed), out = new Uint8Array(size * size * 4);
  const layer = (fx, fy, oct) => {
    const acc = new Float32Array(size * size); let amp = 1, sum = 0;
    for (let o = 0; o < oct; o++) {
      const gx = fx << o, gy = fy << o, g = new Float32Array(gx * gy).map(() => r());
      for (let y = 0; y < size; y++) {
        const v = y / size * gy, y0 = v | 0, ty = v - y0, sy = ty * ty * (3 - 2 * ty), ya = (y0 % gy) * gx, yb = ((y0 + 1) % gy) * gx;
        for (let x = 0; x < size; x++) {
          const u = x / size * gx, x0 = u | 0, tx = u - x0, sx = tx * tx * (3 - 2 * tx), xa = x0 % gx, xb = (x0 + 1) % gx;
          acc[y * size + x] += amp * ((g[ya + xa] * (1 - sx) + g[ya + xb] * sx) * (1 - sy) + (g[yb + xa] * (1 - sx) + g[yb + xb] * sx) * sy);
        }
      }
      sum += amp; amp *= .55;
    }
    for (let i = 0; i < acc.length; i++) acc[i] /= sum;
    return acc;
  };
  const L = [layer(4, 4, 6), layer(2, 48, 3), layer(64, 64, 2), layer(12, 12, 4)];
  for (let k = 0; k < 4; k++) {
    let lo = 1, hi = 0; for (const v of L[k]) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < size * size; i++) out[i * 4 + k] = (L[k][i] - lo) / (hi - lo) * 255;
  }
  return finish(out, size);
}

function finish(data, size) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
