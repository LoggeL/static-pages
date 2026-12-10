// Kleine Mathe-Helfer für Kamera- und Waffengefühl.
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const clamp01 = (v) => clamp(v, 0, 1);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
export const smoother = (t) => { t = clamp01(t); return t * t * t * (t * (t * 6 - 15) + 10); };
export const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
export const rand = (a = -1, b = 1) => a + Math.random() * (b - a);
export const DEG = Math.PI / 180;

export function angleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Gedämpfte Feder (halbimplizit, in Unterschritten stabil). */
export class Spring {
  constructor(omega = 14, zeta = 0.6) {
    this.omega = omega; this.zeta = zeta;
    this.x = 0; this.v = 0; this.target = 0;
  }
  impulse(v) { this.v += v; }
  update(dt) {
    const n = Math.max(1, Math.ceil(dt / 0.004));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const a = this.omega * this.omega * (this.target - this.x) - 2 * this.zeta * this.omega * this.v;
      this.v += a * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  reset(x = 0) { this.x = x; this.v = 0; this.target = x; }
}

// 1D-Value-Noise, glatt, deterministisch.
const NOISE = new Float32Array(256).map((_, i) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
});
export function noise1(x, seed = 0) {
  const i = Math.floor(x), f = x - i;
  const a = NOISE[(i + seed * 37) & 255], b = NOISE[(i + 1 + seed * 37) & 255];
  return lerp(a, b, f * f * (3 - 2 * f));
}
export function fbm1(x, seed = 0) {
  return noise1(x, seed) * 0.65 + noise1(x * 2.13 + 5.2, seed + 1) * 0.35;
}
