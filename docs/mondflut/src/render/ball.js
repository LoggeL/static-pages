// Erkennt die Wasserkugel am Mond, damit Wasser-Renderer und Effekte sie gleich inszenieren.
// Liest nur Partikel, ändert nichts an der Simulation.

const SEARCH = 13; // Zellen um den Mond für den Schwerpunkt
const BINS = 24; // Ringe zu je einer Zelle um den Schwerpunkt
const rings = new Float32Array(BINS);

const smooth = (lo, hi, v) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

// Liefert { x, y, r, n, strength }: Mittelpunkt und Radius in Zellen, Wassermenge und wie sehr es eine freie Kugel ist.
// Nur ein ziehender Mond (Gezeiten, Aufsaugen) trägt eine Kugel; ein See direkt darunter zählt nicht.
export function measureBall(sim, moon) {
  const mx = moon.x;
  const my = moon.y;
  const none = { x: mx, y: my, r: 6, n: 0, strength: 0 };
  if (!sim || !(moon.action > 0) || moon.tool === 'frost') return none;
  const { x, y, state, count } = sim;
  let sx = 0;
  let sy = 0;
  let near = 0;
  for (let i = 0; i < count; i++) {
    if (state[i]) continue;
    const dx = x[i] - mx;
    const dy = y[i] - my;
    if (dx * dx + dy * dy > SEARCH * SEARCH) continue;
    sx += dx;
    sy += dy;
    near++;
  }
  if (near < 80) return none;
  const cx = mx + sx / near;
  const cy = my + sy / near;

  rings.fill(0);
  for (let i = 0; i < count; i++) {
    if (state[i]) continue;
    const dx = x[i] - cx;
    const dy = y[i] - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 < BINS * BINS) rings[Math.sqrt(d2) | 0]++;
  }

  // Radius: erster Ring, in dem das Wasser deutlich dünner wird als ruhendes (4 Partikel je Zelle²).
  let r = 0;
  let n = 0;
  while (r < BINS - 6 && (r < 4 || rings[r] / (Math.PI * (2 * r + 1)) > 1.7)) n += rings[r++];

  // Frei hängend nur, wenn ringsum wenig Wasser ist – sonst steckt der Mond einfach im Meer.
  let outer = 0;
  for (let k = r + 2; k < r + 6; k++) outer += rings[k];
  outer /= Math.PI * ((r + 6) ** 2 - (r + 2) ** 2);

  const centered = 1 - smooth(4.5, 8, Math.hypot(cx - mx, cy - my));
  const strength = smooth(130, 560, n) * (1 - smooth(0.75, 1.9, outer)) * centered;
  return { x: cx, y: cy, r: Math.max(5, r), n, strength };
}
