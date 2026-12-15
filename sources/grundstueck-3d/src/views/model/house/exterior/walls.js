// Mauerwerk mit echten Öffnungen in voller Wandstärke, optional in Schnitthöhe gekappt.
// Die Flächen bilden ein durchgehendes Raster (keine T-Stöße), damit keine Haarrisse blitzen.

const EPS = 1e-6;
const unique = (list) => [...new Set(list.map((x) => +x.toFixed(5)))].sort((a, b) => a - b);

// opts: { s0, s1, bottom, top (Zahl oder Funktion), seams (s-Teilungen), levels (y-Teilungen), holes, clip,
//         thickness, split, inner ([sVon, sBis] mit sichtbarer Innenfläche), endStart, endEnd (Material
//         der Stirnflächen oder null), topMat }
export function buildWall(b, frame, opts) {
  const { s0, s1, bottom, holes = [], clip = Infinity, thickness: T, split = 0.2 } = opts;
  const topOf = typeof opts.top === 'function' ? opts.top : () => opts.top;
  const capped = (s) => Math.min(topOf(s), clip);
  const at = frame.map;
  const inward = frame.tDir;
  const out = frame.out;
  const fwd = frame.sDir;
  const back = [-fwd[0], 0, -fwd[2]];

  const cuts = unique([s0, s1, ...(opts.seams || []), ...holes.flatMap((h) => [h.s0, h.s1])])
    .filter((s) => s >= s0 - EPS && s <= s1 + EPS);
  const highest = Math.max(...cuts.map(capped));
  const levels = unique([bottom, highest, ...(opts.levels || []), ...holes.flatMap((h) => [h.y0, h.y1])]).filter((y) => y >= bottom - EPS && y <= highest + EPS);
  const open = (a, c, y) => holes.some((h) => h.s0 <= a + 1e-4 && h.s1 >= c - 1e-4 && y > h.y0 && y < h.y1);

  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i];
    const c = cuts[i + 1];
    const topA = capped(a);
    const topC = capped(c);
    for (let k = 0; k < levels.length - 1; k++) {
      const lo = levels[k];
      const hi = levels[k + 1];
      if (lo >= Math.max(topA, topC) - EPS || open(a, c, (lo + hi) / 2)) continue;
      // Zelle an der (ggf. schrägen) Oberkante beschneiden
      const rect = [[a, lo], [c, lo], [c, hi], [a, hi]];
      const limit = ([s, y]) => topA + ((topC - topA) * (s - a)) / (c - a) - y;
      const poly = [];
      rect.forEach((p, j) => {
        const q = rect[(j + 1) % 4];
        const dp = limit(p);
        const dq = limit(q);
        if (dp >= -EPS) poly.push(p);
        if ((dp > EPS && dq < -EPS) || (dp < -EPS && dq > EPS)) {
          const t = dp / (dp - dq);
          poly.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
        }
      });
      b.face('plaster', poly.map(([s, y]) => at(s, y, 0)), out);
      // Im Eckverband verdeckt; sonst flimmert die Kante der Innenfläche in der Nachbarfassade.
      if (!opts.inner || (a >= opts.inner[0] - EPS && c <= opts.inner[1] + EPS)) {
        b.face('plasterInner', poly.map(([s, y]) => at(s, y, T)), inward);
      }
    }

    // Deckel: Schnittfläche oder sichtbare Mauerkrone
    const top = Math.max(topA, topC);
    const cut = topOf(a) > clip + EPS || topOf(c) > clip + EPS;
    const mat = cut ? 'wallCut' : opts.topMat;
    if (mat && !open(a, c, top - 1e-3)) {
      b.face(mat, [at(a, topA, 0), at(c, topC, 0), at(c, topC, T), at(a, topA, T)], [0, 1, 0]);
    }
  }

  // Stirnflächen
  for (const [s, mat, n] of [[s0, opts.endStart, back], [s1, opts.endEnd, fwd]]) {
    if (!mat) continue;
    const edge = [...levels.filter((y) => y < capped(s) - EPS), capped(s)];
    for (let k = 0; k < edge.length - 1; k++) {
      b.face(mat, [at(s, edge[k], 0), at(s, edge[k], T), at(s, edge[k + 1], T), at(s, edge[k + 1], 0)], n);
    }
  }

  // Laibungen: außen Außenputz, hinter dem Fensteranschlag Innenputz
  for (const h of holes) {
    const lo = Math.max(h.y0, bottom);
    const hi = Math.min(h.y1, clip);
    if (hi <= lo + EPS) continue;
    for (const [t0, t1, mat] of [[0, split, 'plaster'], [split, T, 'plasterInner']]) {
      b.face(mat, [at(h.s0, lo, t0), at(h.s0, lo, t1), at(h.s0, hi, t1), at(h.s0, hi, t0)], fwd);
      b.face(mat, [at(h.s1, lo, t0), at(h.s1, lo, t1), at(h.s1, hi, t1), at(h.s1, hi, t0)], back);
      if (h.y0 > bottom + EPS) b.face(mat, [at(h.s0, h.y0, t0), at(h.s1, h.y0, t0), at(h.s1, h.y0, t1), at(h.s0, h.y0, t1)], [0, 1, 0]);
      if (h.y1 < clip - EPS) b.face(mat, [at(h.s0, h.y1, t0), at(h.s1, h.y1, t0), at(h.s1, h.y1, t1), at(h.s0, h.y1, t1)], [0, -1, 0]);
    }
  }
}
