// Fenster und Außentüren samt Sandsteingewänden. Alles in Wandkoordinaten (s, y, t von außen);
// das lichte Maß zwischen den Gewänden entspricht genau der Öffnung aus spec.js.

// Überstände vor der Putzfläche. An den Giebeln sind höchstens 2 cm erlaubt (Baulinie),
// zum Hof hin darf das Gesims kräftiger vorstehen.
const PROUD = {
  east: { jamb: 0.022, lintel: 0.03, sill: 0.055 },
  other: { jamb: 0.013, lintel: 0.016, sill: 0.019 },
};
const SILL_H = 0.09;
// Haustürgewände: auch der Sockel richtet sich danach
export const FRONT_DOOR = { jamb: 0.125, depth: 0.22 };
const FRAME_T = 0.2; // Anschlag des Blendrahmens hinter der Putzfläche

function tools(b, frame, clip) {
  const map = frame.map;
  return {
    box: (mat, s0, s1, y0, y1, t0, t1) => b.box(mat, map(s0, y0, t0), map(s1, y1, t1), clip),
    // Umriss [s,t], senkrecht gezogen (Gewände)
    upright: (mat, outline, y0, y1) => b.prism(mat, outline, (s, t, y) => map(s, y, t), y0, y1, clip),
    // Umriss [t,y], waagerecht gezogen (Sturz, Bank)
    beam: (mat, outline, s0, s1) => b.prism(mat, outline, (t, y, s) => map(s, y, t), s0, s1, clip),
    rod: (mat, p, q, r) => b.rod(mat, map(...p), map(...q), r),
  };
}

// Gewände mit kleiner Fase an der inneren Vorderkante, optional mit Lagerfuge.
function surround(w, o, side, { jambW, lintelH, depth, from, joint = false }) {
  const { s0, s1, y1 } = o;
  const p = PROUD[side] || PROUD.other;
  const c = 0.018;
  const inset = 0.004;
  const pieces = joint ? [[from, (from + y1) / 2 - 0.0025], [(from + y1) / 2 + 0.0025, y1 - inset]] : [[from, y1 - inset]];
  for (const [a, z] of pieces) {
    w.upright('sandstone', [[s0 - jambW, -p.jamb], [s0 + inset - c, -p.jamb], [s0 + inset, -p.jamb + c], [s0 + inset, depth], [s0 - jambW, depth]], a, z);
    w.upright('sandstone', [[s1 + jambW, -p.jamb], [s1 - inset + c, -p.jamb], [s1 - inset, -p.jamb + c], [s1 - inset, depth], [s1 + jambW, depth]], a, z);
  }
  const yb = y1 - inset;
  w.beam('sandstone', [[-p.lintel, yb + c], [-p.lintel + c, yb], [depth, yb], [depth, y1 + lintelH], [-p.lintel, y1 + lintelH]], s0 - jambW - 0.012, s1 + jambW + 0.012);
}

// Farblich abgesetzte Sohlbank mit Gefälle und Tropfkante (B-Plan).
function sill(w, o, side, jambW) {
  const { s0, s1, y0 } = o;
  const p = (PROUD[side] || PROUD.other).sill;
  w.beam('sandstone', [[-p, y0 + 0.008], [FRAME_T, y0 + 0.022], [FRAME_T, y0 - SILL_H], [-p + 0.022, y0 - SILL_H], [-p, y0 - SILL_H + 0.022]], s0 - jambW - 0.012, s1 + jambW + 0.012);
}

function blindFrame(w, mat, o, width, t0, t1, withSill = true) {
  const { s0, s1, y0, y1 } = o;
  const in5 = 0.005; // in die Wand eingebunden, damit keine Fuge durchscheint
  w.box(mat, s0 - in5, s0 + width, y0, y1, t0, t1);
  w.box(mat, s1 - width, s1 + in5, y0, y1, t0, t1);
  w.box(mat, s0 + width, s1 - width, y1 - width, y1 + in5, t0, t1);
  if (withSill) w.box(mat, s0 + width, s1 - width, y0 - in5, y0 + width, t0, t1);
}

// Ein Flügel: Rahmen, Glas, Wetterschenkel
function sash(w, a, c, yb, yt, { stile = 0.052, bottom = 0.07, drip = true }) {
  const t0 = 0.186;
  const t1 = 0.252;
  w.box('windowFrame', a, a + stile, yb, yt, t0, t1);
  w.box('windowFrame', c - stile, c, yb, yt, t0, t1);
  w.box('windowFrame', a + stile, c - stile, yt - stile, yt, t0, t1);
  w.box('windowFrame', a + stile, c - stile, yb, yb + bottom, t0, t1);
  w.box('glass', a + stile, c - stile, yb + bottom, yt - stile, 0.222, 0.23);
  if (drip) w.box('windowFrame', a + 0.008, c - 0.008, yb + 0.014, yb + 0.036, t0 - 0.022, t0);
}

// Zweiflügliges Fenster mit Mittelpfosten (Stulp)
function windowUnit(w, o, side, detail) {
  const { s0, s1, y0, y1 } = o;
  const f = 0.048;
  const m = (s0 + s1) / 2;
  surround(w, o, side, { jambW: 0.095, lintelH: 0.14, depth: 0.16, from: y0 + 0.006 });
  sill(w, o, side, 0.095);
  blindFrame(w, 'windowFrame', o, f, FRAME_T, 0.275);
  sash(w, s0 + f, m - 0.002, y0 + f, y1 - f, { drip: detail });
  sash(w, m + 0.002, s1 - f, y0 + f, y1 - f, { drip: detail });
  w.box('windowFrame', m - 0.022, m + 0.022, y0 + f + 0.01, y1 - f - 0.01, 0.174, 0.188);
}

function threshold(w, o) {
  w.box('sandstone', o.s0 + 0.004, o.s1 - 0.004, o.y0, o.y0 + 0.022, -0.006, 0.3);
}

// Drücker mit Langschild auf der Außenseite
function handle(w, s, y, face) {
  w.box('steel', s - 0.022, s + 0.022, y - 0.11, y + 0.07, face - 0.008, face);
  w.rod('steel', [s, y + 0.025, face - 0.008], [s, y + 0.025, face - 0.05], 0.011);
  w.rod('steel', [s + 0.008, y + 0.025, face - 0.045], [s - 0.125, y + 0.025, face - 0.045], 0.011);
}

// Holzblatt als Rahmenkonstruktion: vertiefte Füllungen mit abgefasten Spiegeln und ein
// Lichtausschnitt mit Sprossen. Die Vertiefungen geben bei Streiflicht echte Schatten.
function framedLeaf(w, { a, c, yb, yt, face, back, stile, panels, glass, cross }) {
  const pa = a + stile;
  const pc = c - stile;
  w.box('doorWood', a, pa, yb, yt, face, back);
  w.box('doorWood', pc, c, yb, yt, face, back);
  let y = yb;
  for (const [p0, p1] of [...panels, glass]) {
    w.box('doorWood', pa, pc, y, p0, face, back);
    y = p1;
  }
  w.box('doorWood', pa, pc, y, yt, face, back);
  for (const [p0, p1] of panels) {
    w.box('doorWood', pa, pc, p0, p1, face + 0.022, back);
    w.upright('doorWood', [[pa + 0.035, face + 0.022], [pa + 0.07, face + 0.006], [pc - 0.07, face + 0.006], [pc - 0.035, face + 0.022]], p0 + 0.04, p1 - 0.04);
  }
  const [g0, g1] = glass;
  const m = (pa + pc) / 2;
  w.box('glass', pa, pc, g0, g1, face + 0.022, face + 0.03);
  w.box('doorWood', m - 0.012, m + 0.012, g0, g1, face + 0.006, face + 0.022);
  if (cross) w.box('doorWood', pa, pc, (g0 + g1) / 2 - 0.012, (g0 + g1) / 2 + 0.012, face + 0.008, face + 0.022);
}

// Haustür: tief in der Laibung, Holz mit zwei Füllungen und Oberlicht im Blatt
function frontDoor(w, o, side, detail) {
  const { s0, s1, y0, y1 } = o;
  surround(w, o, side, { jambW: FRONT_DOOR.jamb, lintelH: 0.18, depth: FRONT_DOOR.depth, from: y0, joint: true });
  const f = 0.075;
  blindFrame(w, 'doorWood', o, f, 0.232, 0.31, false);
  const a = s0 + f - 0.002;
  const c = s1 - f + 0.002;
  const face = 0.264;
  framedLeaf(w, {
    a, c, yb: y0 + 0.004, yt: y1 - f + 0.002, face, back: 0.31, stile: 0.135,
    panels: [[y0 + 0.19, y0 + 0.73], [y0 + 0.88, y0 + 1.31]], glass: [y0 + 1.45, y0 + 1.95],
  });
  w.box('doorWood', a, c, y0 + 0.004, y0 + 0.12, face - 0.016, face);
  handle(w, c - 0.062, y0 + 1.05, face);
  if (detail) w.box('steel', (a + c) / 2 - 0.15, (a + c) / 2 + 0.15, y0 + 0.775, y0 + 0.825, face - 0.007, face);
}

function sideDoor(w, o, side) {
  const { s0, s1, y0, y1 } = o;
  surround(w, o, side, { jambW: 0.11, lintelH: 0.16, depth: 0.18, from: y0, joint: true });
  const f = 0.062;
  blindFrame(w, 'doorWood', o, f, 0.205, 0.285, false);
  const a = s0 + f - 0.002;
  const c = s1 - f + 0.002;
  const face = 0.232;
  framedLeaf(w, {
    a, c, yb: y0 + 0.022, yt: y1 - f + 0.002, face, back: 0.278, stile: 0.11,
    panels: [[y0 + 0.21, y0 + 0.93]], glass: [y0 + 1.19, y0 + 1.95], cross: true,
  });
  handle(w, c - 0.055, y0 + 1.05, face);
  threshold(w, o);
}

// Verglaste Gartentür in weißem Rahmen
function gardenDoor(w, o, side) {
  const { s0, s1, y0, y1 } = o;
  surround(w, o, side, { jambW: 0.1, lintelH: 0.15, depth: 0.16, from: y0 });
  const f = 0.05;
  blindFrame(w, 'windowFrame', o, f, FRAME_T, 0.275, false);
  const a = s0 + f;
  const c = s1 - f;
  const yb = y0 + 0.022;
  const yt = y1 - f;
  sash(w, a, c, yb, yt, { stile: 0.082, bottom: 0.2, drip: false });
  w.box('windowFrame', a + 0.082, c - 0.082, y0 + 0.92, y0 + 0.985, 0.186, 0.252);
  w.box('windowFrame', a + 0.008, c - 0.008, yb + 0.02, yb + 0.046, 0.164, 0.186);
  handle(w, c - 0.042, y0 + 1.07, 0.186);
  threshold(w, o);
}

export function buildOpening(b, frame, o, clip, detail) {
  if (o.y0 - SILL_H >= clip) return;
  const w = tools(b, frame, clip);
  if (o.mainEntrance) frontDoor(w, o, frame.side, detail);
  else if (o.sideEntrance) sideDoor(w, o, frame.side);
  else if (o.gardenEntrance) gardenDoor(w, o, frame.side);
  else windowUnit(w, o, frame.side, detail);
}
