// Planetengelände als Signed-Distance-Feld auf den Gitterknoten. Negativ = fest, Einheit = Zellen.
import { WORLD, CX, CY, SKY_R } from '../config.js';

export const MAT = { SOIL: 0, ROCK: 1, SAND: 2, SNOW: 3, BASALT: 4, BRASS: 5 };

const N = WORLD + 1;
const FAR = 1000;

export const polar = (angle, r) => ({ x: CX + Math.cos(angle) * r, y: CY + Math.sin(angle) * r });
export const angleOf = (x, y) => Math.atan2(y - CY, x - CX);
export const radiusOf = (x, y) => Math.hypot(x - CX, y - CY);

function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}

export class Terrain {
  constructor() {
    this.sdf = new Float32Array(N * N).fill(FAR);
    this.mat = new Uint8Array(N * N);
    this.version = 0; // Renderer laden neu hoch, wenn sich der Wert ändert
  }

  // Ersetzt das Gelände durch einen Planeten mit dem Höhenprofil radiusFn(angle), angle in [-PI, PI].
  // matFn(angle, depth) bestimmt das Material; depth = Tiefe unter der Oberfläche.
  setPlanet(radiusFn, matFn = () => MAT.SOIL) {
    const S = 1024;
    const step = (Math.PI * 2) / S;
    const R = new Float32Array(S);
    const px = new Float32Array(S);
    const py = new Float32Array(S);
    for (let i = 0; i < S; i++) {
      const a = i * step - Math.PI;
      R[i] = radiusFn(a);
      const p = polar(a, R[i]);
      px[i] = p.x;
      py[i] = p.y;
    }
    for (let gy = 0; gy < N; gy++) {
      for (let gx = 0; gx < N; gx++) {
        const r = Math.hypot(gx - CX, gy - CY);
        const a = Math.atan2(gy - CY, gx - CX);
        const i0 = Math.floor((a + Math.PI) / step) % S;
        const rough = r - R[i0];
        let d = rough;
        if (Math.abs(rough) < 16) {
          const k = Math.min(S >> 1, Math.ceil(18 / Math.max(r, 8) / step));
          let best = FAR;
          for (let j = -k; j <= k; j++) {
            const s = (i0 + j + S) % S;
            const t = (s + 1) % S;
            const dist = segmentDistance(gx, gy, px[s], py[s], px[t], py[t]);
            if (dist < best) best = dist;
          }
          d = rough < 0 ? -best : best;
        }
        const idx = gy * N + gx;
        this.sdf[idx] = d;
        this.mat[idx] = matFn(a, Math.max(0, -d));
      }
    }
    this.version++;
  }

  // Vereinigt (add) oder entfernt (carve) eine Kapsel von (x1,y1) nach (x2,y2) mit Radius r.
  _capsule(x1, y1, x2, y2, r, mat, carve) {
    const margin = r + 8;
    const minX = Math.max(0, Math.floor(Math.min(x1, x2) - margin));
    const maxX = Math.min(WORLD, Math.ceil(Math.max(x1, x2) + margin));
    const minY = Math.max(0, Math.floor(Math.min(y1, y2) - margin));
    const maxY = Math.min(WORLD, Math.ceil(Math.max(y1, y2) + margin));
    for (let gy = minY; gy <= maxY; gy++) {
      for (let gx = minX; gx <= maxX; gx++) {
        const idx = gy * N + gx;
        const d = segmentDistance(gx, gy, x1, y1, x2, y2) - r;
        if (carve) {
          if (-d > this.sdf[idx]) this.sdf[idx] = -d;
        } else if (d < this.sdf[idx]) {
          this.sdf[idx] = d;
          if (d < 0.75) this.mat[idx] = mat;
        }
      }
    }
    this.version++;
  }

  addCircle(x, y, r, mat = MAT.ROCK) {
    this._capsule(x, y, x, y, r, mat, false);
  }

  addCapsule(x1, y1, x2, y2, r, mat = MAT.ROCK) {
    this._capsule(x1, y1, x2, y2, r, mat, false);
  }

  carveCircle(x, y, r) {
    this._capsule(x, y, x, y, r, 0, true);
  }

  carveCapsule(x1, y1, x2, y2, r) {
    this._capsule(x1, y1, x2, y2, r, 0, true);
  }

  // Bilinear interpolierter Abstand zum Gelände.
  dist(x, y) {
    if (!(x >= 0 && y >= 0 && x < WORLD && y < WORLD)) return FAR;
    const ix = x | 0;
    const iy = y | 0;
    const fx = x - ix;
    const fy = y - iy;
    const i = iy * N + ix;
    const s = this.sdf;
    const top = s[i] + (s[i + 1] - s[i]) * fx;
    const bottom = s[i + N] + (s[i + N + 1] - s[i + N]) * fx;
    return top + (bottom - top) * fy;
  }

  // Nach außen zeigende, normierte Oberflächennormale.
  normal(x, y) {
    let nx = this.dist(x + 0.5, y) - this.dist(x - 0.5, y);
    let ny = this.dist(x, y + 0.5) - this.dist(x, y - 0.5);
    let len = Math.hypot(nx, ny);
    if (len < 1e-6) {
      nx = x - CX;
      ny = y - CY;
      len = Math.hypot(nx, ny) || 1;
    }
    return { x: nx / len, y: ny / len };
  }

  material(x, y) {
    const ix = Math.max(0, Math.min(WORLD, Math.round(x)));
    const iy = Math.max(0, Math.min(WORLD, Math.round(y)));
    return this.mat[iy * N + ix];
  }

  isSolid(x, y) {
    return this.dist(x, y) < 0;
  }

  // Äußerster fester Radius entlang des Strahls vom Mittelpunkt (0, wenn dort nichts ist).
  surfaceR(angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    for (let r = SKY_R; r > 0; r -= 0.5) {
      if (this.dist(CX + c * r, CY + s * r) < 0) {
        let lo = r;
        let hi = r + 0.5;
        for (let k = 0; k < 6; k++) {
          const mid = (lo + hi) / 2;
          if (this.dist(CX + c * mid, CY + s * mid) < 0) lo = mid;
          else hi = mid;
        }
        return lo;
      }
    }
    return 0;
  }
}
