// Wohnmöbel: Sofa (mit Rücken laut Plan), Eckbank, Esstisch und Bett.
import { roundRect } from './frame.js';

const EDGES = {
  // Kante → [quer zur Kante: 'u' oder 'v', Richtung nach innen]
  left: ['u', 1], right: ['u', -1], top: ['v', 1], bottom: ['v', -1],
};

const touches = (a, b) => a.u0 < b.u1 + 0.02 && a.u1 > b.u0 - 0.02 && a.v0 < b.v1 + 0.02 && a.v1 > b.v0 - 0.02;
const edgeValue = (f, e) => (e === 'left' ? f.u0 : e === 'right' ? f.u1 : e === 'top' ? f.v0 : f.v1);

// Welche Seiten eine Sitzecke als Rücken bzw. Armlehne bekommt (Eckstück erbt den Rücken des Nachbarn).
export function sofaSides(f, all) {
  const others = all.filter((o) => o !== f && o.kind === 'sofa' && touches(f, o));
  const backs = [f.back || 'bottom'];
  for (const o of others) {
    const b = o.back;
    if (b && !backs.includes(b) && Math.abs(edgeValue(f, b) - edgeValue(o, b)) < 0.03) backs.push(b);
  }
  const ends = EDGES[backs[0]][0] === 'u' ? ['top', 'bottom'] : ['left', 'right'];
  const arms = ends.filter((e) => !backs.includes(e) && !others.some((o) => {
    const opposite = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }[e];
    return Math.abs(edgeValue(f, e) - edgeValue(o, opposite)) < 0.03;
  }));
  return { backs, arms };
}

// Streifen der Breite t entlang einer Kante, begrenzt auf den Bereich r
function strip(r, edge, t, offset = 0) {
  if (edge === 'left') return { ...r, u0: r.u0 + offset, u1: r.u0 + offset + t };
  if (edge === 'right') return { ...r, u0: r.u1 - offset - t, u1: r.u1 - offset };
  if (edge === 'top') return { ...r, v0: r.v0 + offset, v1: r.v0 + offset + t };
  return { ...r, v0: r.v1 - offset - t, v1: r.v1 - offset };
}
function shrink(r, edge, t) {
  if (edge === 'left') return { ...r, u0: r.u0 + t };
  if (edge === 'right') return { ...r, u1: r.u1 - t };
  if (edge === 'top') return { ...r, v0: r.v0 + t };
  return { ...r, v1: r.v1 - t };
}
// in gleich große Kissen teilen
function cushions(r, along, max, fn) {
  const len = along === 'u' ? r.u1 - r.u0 : r.v1 - r.v0;
  const n = Math.max(1, Math.ceil(len / max - 0.08));
  for (let i = 0; i < n; i++) {
    const a = i / n;
    const b = (i + 1) / n;
    fn(along === 'u'
      ? { ...r, u0: r.u0 + len * a + 0.004, u1: r.u0 + len * b - 0.004 }
      : { ...r, v0: r.v0 + len * a + 0.004, v1: r.v0 + len * b - 0.004 }, i);
  }
}
const longAxis = (r) => (r.u1 - r.u0 > r.v1 - r.v0 ? 'u' : 'v');

export function sofa(part, f, floor, all) {
  const { backs, arms } = sofaSides(f, all);
  const y = (z) => floor + z;
  const box = (mat, r, y0, y1, radius = 0.02, seg = 1) => part.box(mat, r.u0, r.v0, r.u1, r.v1, y(y0), y(y1), radius, seg);
  const full = { u0: f.u0, v0: f.v0, u1: f.u1, v1: f.v1 };

  // Holzfüße und Unterbau
  for (const u of [f.u0 + 0.07, f.u1 - 0.07]) {
    for (const v of [f.v0 + 0.07, f.v1 - 0.07]) part.cyl('wood', [u, v, y(0)], [u, v, y(0.075)], 0.018, 0.028, 8);
  }
  box('fabric', full, 0.07, 0.27, 0.035);

  // Rückengestell, dann Armlehnen
  let seat = full;
  for (const b of backs) box('fabric', strip(full, b, 0.11), 0.25, 0.66, 0.045, 2);
  for (const b of backs) seat = shrink(seat, b, 0.11);
  for (const a of arms) {
    let r = strip(full, a, 0.17);
    for (const b of backs) r = shrink(r, b, 0.11);
    box('fabric', r, 0.25, 0.6, 0.06, 2);
    seat = shrink(seat, a, 0.17);
  }

  // Sitzkissen (lassen Platz für die Rückenkissen)
  cushions(seat, longAxis(seat), 0.8, (r) => box('fabric', r, 0.27, 0.45, 0.055, 2));

  // Rückenkissen
  backs.forEach((b, i) => {
    let r = strip(seat, b, 0.19);
    if (i > 0) r = shrink(r, backs[0], 0.19);
    cushions(r, EDGES[b][0] === 'u' ? 'v' : 'u', 0.75, (c) => box('fabric', c, 0.44, f.h, 0.075, 2));
  });

  // Zierkissen in den Ecken am Rücken
  const along = EDGES[backs[0]][0] === 'u' ? 'v' : 'u';
  let p = strip(seat, backs[0], 0.12, 0.17);
  const size = 0.38;
  const ends = arms.length ? arms : [along === 'u' ? 'left' : 'top'];
  for (const e of ends) {
    const r = strip(p, e, size, 0.04);
    box('fabricAccent', r, 0.45, 0.75, 0.055, 2);
  }
}

// Eckbank: Holzkorpus, Sitzpolster und gepolsterte Rückwand
export function bench(part, f, floor, all) {
  const { backs } = sofaSides(f, all);
  const y = (z) => floor + z;
  const box = (mat, r, y0, y1, radius = 0.008, seg = 1) => part.box(mat, r.u0, r.v0, r.u1, r.v1, y(y0), y(y1), radius, seg);
  const full = { u0: f.u0, v0: f.v0, u1: f.u1, v1: f.v1 };
  let seat = full;
  for (const b of backs) seat = shrink(seat, b, 0.05);
  let plinth = full;
  for (const e of Object.keys(EDGES)) if (!backs.includes(e)) plinth = shrink(plinth, e, 0.06);
  box('steel', plinth, 0, 0.08, 0);
  box('wood', full, 0.08, 0.38, 0.012);
  for (const b of backs) box('wood', strip(full, b, 0.05), 0.38, f.h, 0.014);
  cushions(seat, longAxis(seat), 0.66, (r) => box('fabric', r, 0.38, 0.47, 0.035, 2));
  backs.forEach((b, i) => {
    let r = strip(seat, b, 0.085);
    if (i > 0) r = shrink(r, backs[0], 0.085);
    cushions(r, EDGES[b][0] === 'u' ? 'v' : 'u', 0.66, (c) => box('fabric', c, 0.49, f.h - 0.035, 0.038, 2));
  });
}

export function table(fr, f) {
  const h = f.h;
  fr.extrude('wood', roundRect(0, fr.W, 0, fr.D, 0.09, 6), h - 0.042, h, { bevel: 0.009 });
  fr.box('wood', 0.11, fr.W - 0.11, 0.11, fr.D - 0.11, h - 0.11, h - 0.04, 0.004);
  for (const [a, sa] of [[0.11, -1], [fr.W - 0.11, 1]]) {
    for (const [d, sd] of [[0.11, -1], [fr.D - 0.11, 1]]) fr.cyl('wood', [a + sa * 0.025, d + sd * 0.025, 0], [a, d, h - 0.05], 0.021, 0.037, 10);
  }
  // Obstschale auf einem Läufer
  const m = fr.W / 2;
  const c = fr.D / 2;
  fr.box('fabric', m - 0.2, m + 0.2, 0.14, fr.D - 0.14, h, h + 0.004);
  fr.cyl('ceramic', [m, c, h + 0.004], [m, c, h + 0.07], 0.075, 0.17, 24);
  [[-0.055, -0.02], [0.055, -0.035], [0.005, 0.055]].forEach(([a, d], i) => fr.ball(i === 1 ? 'fabric' : 'fabricAccent', [m + a, c + d, h + 0.092], 0.048));
}

// Tisch/Bett: Liege mit Kopfteil an der Dautengasse-Wand
export function bed(fr, f) {
  const { W, D } = fr;
  for (const a of [0.07, W - 0.07]) for (const d of [0.08, D - 0.08]) fr.cyl('wood', [a, d, 0], [a, d, 0.13], 0.022, 0.032, 10);
  fr.box('wood', 0, W, 0, D, 0.12, 0.28, 0.02);
  fr.box('wood', 0, W, 0, 0.055, 0.12, f.h, 0.022);
  fr.box('ceramic', 0.02, W - 0.02, 0.055, D - 0.02, 0.27, 0.46, 0.055, 2);
  fr.box('ceramic', 0.11, W - 0.11, 0.09, 0.47, 0.45, 0.57, 0.058, 2);
  fr.box('fabric', -0.01, W + 0.01, 0.62, D + 0.008, 0.29, 0.515, 0.05, 2);
  fr.box('ceramic', -0.014, W + 0.014, 0.6, 0.73, 0.49, 0.524, 0.016);
  fr.box('fabricAccent', -0.018, W + 0.018, D - 0.5, D - 0.17, 0.33, 0.535, 0.03);
}
