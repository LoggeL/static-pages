// Einmalige Auswertung je geladener Stufe:
// - Dichteraster über Grund: vereinzelte Splats (Schwebeteile aus der Aufnahme) lassen sich damit
//   erkennen und ausblenden (splat-fx.js, beim Messen volumes.js),
// - mittlere Bodenfarbe, damit der ergänzte Boden farblich an den Scan anschließt.
import { groundAt } from './volumes.js';

export const DENSITY = { cell: 0.4, nx: 120, ny: 20, nz: 120, hMin: -1 };
const COLOR = { cell: 1, nx: 48, nz: 48 };
const SLICE = 40000;

const pause = () => new Promise((r) => setTimeout(r, 0));

// Summe über je drei Nachbarzellen entlang einer Achse
function box3(src, stride, len) {
  const out = new Float32Array(src.length);
  for (let k = 0; k < src.length; k++) {
    const i = Math.floor(k / stride) % len;
    out[k] = src[k] + (i > 0 ? src[k - stride] : 0) + (i < len - 1 ? src[k + stride] : 0);
  }
  return out;
}

/* grid: lückenloses Geländeraster, center: Hausmitte (Welt). Ergebnis:
 * density { data (Uint8, Splats je 1 Mio. in der 27er-Nachbarschaft, gekappt), x0, z0, …DENSITY },
 * colors  { data (Float32 r, g, b, Gewicht je Zelle), x0, z0, …COLOR } */
export async function analyzeScan(mesh, { grid, center }) {
  const src = mesh.extSplats ?? mesh.packedSplats;
  const n = src.numSplats;
  const { cell, nx, ny, nz, hMin } = DENSITY;
  const x0 = center[0] - (nx * cell) / 2, z0 = center[2] - (nz * cell) / 2;
  const cx0 = center[0] - (COLOR.nx * COLOR.cell) / 2, cz0 = center[2] - (COLOR.nz * COLOR.cell) / 2;
  const count = new Float32Array(nx * ny * nz);
  const colors = new Float32Array(COLOR.nx * COLOR.nz * 4);
  mesh.updateMatrixWorld(true);
  const M = mesh.matrixWorld.elements;
  const scale = mesh.scale.x;

  for (let i = 0; i < n;) {
    for (const end = Math.min(n, i + SLICE); i < end; i++) {
      const s = src.getSplat(i); // geteiltes Objekt, keine Allokation je Splat
      if (s.opacity < 0.2) continue;
      const big = Math.max(s.scales.x, s.scales.y, s.scales.z) * scale;
      if (big > 0.35) continue;
      const { x, y, z } = s.center;
      const wx = M[0] * x + M[4] * y + M[8] * z + M[12];
      const wy = M[1] * x + M[5] * y + M[9] * z + M[13];
      const wz = M[2] * x + M[6] * y + M[10] * z + M[14];
      const h = wy - groundAt(grid, wx, wz);
      const ix = Math.floor((wx - x0) / cell), iy = Math.floor((h - hMin) / cell), iz = Math.floor((wz - z0) / cell);
      if (ix >= 0 && ix < nx && iy >= 0 && iy < ny && iz >= 0 && iz < nz) count[(iy * nz + iz) * nx + ix]++;
      if (h > -0.3 && h < 0.3 && s.opacity > 0.5) {
        const u = Math.floor((wx - cx0) / COLOR.cell), v = Math.floor((wz - cz0) / COLOR.cell);
        if (u >= 0 && u < COLOR.nx && v >= 0 && v < COLOR.nz) {
          const k = (v * COLOR.nx + u) * 4;
          colors[k] += s.color.r; colors[k + 1] += s.color.g; colors[k + 2] += s.color.b; colors[k + 3]++;
        }
      }
    }
    await pause();
  }

  const sum = box3(box3(box3(count, 1, nx), nx, nz), nx * nz, ny);
  const data = new Uint8Array(sum.length);
  const perMillion = 1e6 / n;
  for (let k = 0; k < sum.length; k++) data[k] = Math.min(255, Math.round(sum[k] * perMillion));
  // Farben mitteln; Gewicht 1 erst bei genügend Splats in der Zelle
  const enough = 60 * (n / 1e6);
  for (let k = 0; k < colors.length; k += 4) {
    const w = colors[k + 3];
    if (w) { colors[k] /= w; colors[k + 1] /= w; colors[k + 2] /= w; }
    colors[k + 3] = Math.min(1, w / enough);
  }
  return {
    density: { data, x0, z0, cell, nx, ny, nz, hMin },
    colors: { data: colors, x0: cx0, z0: cz0, ...COLOR },
  };
}
