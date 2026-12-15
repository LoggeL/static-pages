// Möbel werden in eigenen Koordinaten gebaut: a = Breite entlang der Front, d = Tiefe von der
// Rückwand nach vorn, y = Höhe über Boden. So ist jede Bauform unabhängig von der Aufstellrichtung.

const AXES = {
  // Front → [Ursprung (Ecke hinten links), Achse a, Achse d]
  '+v': (f) => [[f.u0, f.v0], [1, 0], [0, 1]],
  '-v': (f) => [[f.u1, f.v1], [-1, 0], [0, -1]],
  '+u': (f) => [[f.u0, f.v1], [0, -1], [1, 0]],
  '-u': (f) => [[f.u1, f.v0], [0, 1], [-1, 0]],
};

export function frameFor(part, f, front, floor) {
  const [o, ea, ed] = AXES[front](f);
  const alongU = ea[0] !== 0;
  const W = alongU ? f.u1 - f.u0 : f.v1 - f.v0;
  const D = alongU ? f.v1 - f.v0 : f.u1 - f.u0;
  const p = (a, d) => [o[0] + ea[0] * a + ed[0] * d, o[1] + ea[1] * a + ed[1] * d];
  const p3 = ([a, d, y]) => [...p(a, d), floor + y];
  const rect = (a0, a1, d0, d1) => {
    const [u0, v0] = p(a0, d0);
    const [u1, v1] = p(a1, d1);
    return [Math.min(u0, u1), Math.min(v0, v1), Math.max(u0, u1), Math.max(v0, v1)];
  };
  return {
    W, D, floor, part, p, p3,
    box(mat, a0, a1, d0, d1, y0, y1, r = 0, seg = 1) {
      part.box(mat, ...rect(a0, a1, d0, d1), floor + y0, floor + y1, r, seg);
    },
    quad(mat, a0, a1, d0, d1, y) { part.quad(mat, ...rect(a0, a1, d0, d1), floor + y); },
    cyl(mat, a, b, r, rTop = r, seg = 12) { part.cyl(mat, p3(a), p3(b), r, rTop, seg); },
    ball(mat, q, r, scaleY = 1) { part.ball(mat, p3(q), r, scaleY); },
    tube(mat, pts, r, opts) { part.tube(mat, pts.map(p3), r, opts); },
    // liegender Ring
    ring(mat, a, d, y, radius, tube) { part.torus(mat, [...p(a, d), floor + y], radius, tube, 'y'); },
    // stehender Ring, der nach vorn zeigt
    porthole(mat, a, d, y, radius, tube) { part.torus(mat, [...p(a, d), floor + y], radius, tube, alongU ? 'v' : 'u', 28); },
    extrude(mat, outline, y0, y1, opts = {}) {
      part.extrude(mat, outline.map(([a, d]) => p(a, d)), floor + y0, floor + y1,
        { ...opts, holes: (opts.holes || []).map((h) => h.map(([a, d]) => p(a, d))) });
    },
  };
}

// Umriss eines Rechtecks mit runden Ecken, Radien [hinten links, hinten rechts, vorn rechts, vorn links]
export function roundRect(a0, a1, d0, d1, radii, steps = 5) {
  const rs = Array.isArray(radii) ? radii : [radii, radii, radii, radii];
  const corners = [
    [a0, d0, rs[0], Math.PI, 1.5 * Math.PI],
    [a1, d0, rs[1], 1.5 * Math.PI, 2 * Math.PI],
    [a1, d1, rs[2], 0, 0.5 * Math.PI],
    [a0, d1, rs[3], 0.5 * Math.PI, Math.PI],
  ];
  const out = [];
  for (const [a, d, r, from, to] of corners) {
    const rr = Math.min(r, (a1 - a0) / 2, (d1 - d0) / 2);
    if (rr < 0.002) { out.push([a, d]); continue; }
    const ca = a === a0 ? a0 + rr : a1 - rr;
    const cd = d === d0 ? d0 + rr : d1 - rr;
    for (let i = 0; i <= steps; i++) {
      const t = from + ((to - from) * i) / steps;
      out.push([ca + rr * Math.cos(t), cd + rr * Math.sin(t)]);
    }
  }
  // doppelte Punkte bei voll gerundeten Seiten entfernen
  return out.filter((q, i) => {
    const n = out[(i + 1) % out.length];
    return Math.hypot(q[0] - n[0], q[1] - n[1]) > 1e-4;
  });
}

// Waagerechter Stangengriff vor der Front
export function barHandle(fr, a0, a1, y, d = fr.D) {
  fr.cyl('zinc', [a0, d + 0.028, y], [a1, d + 0.028, y], 0.007);
  for (const a of [a0 + 0.025, a1 - 0.025]) fr.cyl('zinc', [a, d - 0.004, y], [a, d + 0.028, y], 0.005, 0.005, 8);
}

// Senkrechter Stangengriff
export function postHandle(fr, a, y0, y1, d = fr.D) {
  fr.cyl('zinc', [a, d + 0.028, y0], [a, d + 0.028, y1], 0.007);
  for (const y of [y0 + 0.025, y1 - 0.025]) fr.cyl('zinc', [a, d - 0.004, y], [a, d + 0.028, y], 0.005, 0.005, 8);
}

// Sockel (zurückgesetzt, dunkel) und Korpus
export function carcass(fr, height, mat, { plinth = 0.09, gap = 0.022, front = fr.D, a0 = 0, a1 = fr.W } = {}) {
  fr.box('steel', a0 + 0.012, a1 - 0.012, 0.01, front - 0.065, 0, plinth);
  fr.box(mat, a0, a1, 0, front - gap, plinth, height, 0.004);
}

// Frontblende mit Schattenfuge ringsum
export function panel(fr, mat, a0, a1, y0, y1, d = fr.D) {
  fr.box(mat, a0 + 0.004, a1 - 0.004, d - 0.019, d - 0.001, y0 + 0.003, y1 - 0.003, 0.005);
}
