// Küchenzeile: Unterschränke mit Arbeitsplatte, Spüle, Kochfeld und Hochschränke.
import { barHandle, postHandle, carcass, panel, roundRect } from './frame.js';

const H = 0.9;
const TOP = 0.038;

function base(fr) {
  carcass(fr, H - TOP, 'kitchenFront', { plinth: 0.1 });
  // Nischenrückwand bis zur Schnitthöhe
  fr.box('floorTile', 0, fr.W, 0, 0.012, H, 1.19);
}

function worktop(fr) {
  fr.box('kitchenTop', 0, fr.W, 0, fr.D + 0.014, H - TOP, H, 0.003);
}

function drawers(fr, splits) {
  for (let i = 0; i + 1 < splits.length; i++) {
    panel(fr, 'kitchenFront', 0, fr.W, splits[i], splits[i + 1]);
    barHandle(fr, fr.W * 0.28, fr.W * 0.72, splits[i + 1] - 0.055);
  }
}

// Spülmaschine oder freie Arbeitsfläche – entschieden über die Beschriftung der Plandaten
export function kitchen(fr, f) {
  base(fr);
  worktop(fr);
  if (f.id === 'og_k_spuelm') {
    panel(fr, 'kitchenFront', 0, fr.W, 0.103, H - TOP);
    fr.box('steel', 0.03, fr.W - 0.03, fr.D - 0.002, fr.D + 0.001, 0.805, 0.84);
    fr.ball('appliance', [fr.W - 0.09, fr.D + 0.002, 0.822], 0.008);
    barHandle(fr, fr.W * 0.18, fr.W * 0.82, 0.755);
    return;
  }
  drawers(fr, [0.103, 0.36, 0.615, H - TOP]);
  // Schneidbrett und Vorratsgläser
  fr.box('wood', fr.W * 0.18, fr.W * 0.66, 0.32, 0.64, H, H + 0.022, 0.008);
  [[0.72, 0.17, 0.052, 0.17], [0.86, 0.19, 0.045, 0.12]].forEach(([a, d, r, h]) => {
    fr.cyl('ceramic', [fr.W * a, d, H], [fr.W * a, d, H + h], r);
    fr.cyl('wood', [fr.W * a, d, H + h], [fr.W * a, d, H + h + 0.02], r * 0.92);
  });
}

export function kitchenSink(fr) {
  base(fr);
  const m = fr.W / 2;
  for (const [a0, a1] of [[0, m], [m, fr.W]]) panel(fr, 'kitchenFront', a0, a1, 0.103, H - TOP);
  postHandle(fr, m - 0.05, 0.56, 0.78);
  postHandle(fr, m + 0.05, 0.56, 0.78);

  // Arbeitsplatte mit Ausschnitt, darunter das Becken
  const basin = [0.14, fr.W - 0.14, 0.24, fr.D - 0.13];
  const [a0, a1, d0, d1] = basin;
  fr.extrude('kitchenTop', [[0, 0], [fr.W, 0], [fr.W, fr.D + 0.014], [0, fr.D + 0.014]], H - TOP, H,
    { holes: [roundRect(a0, a1, d0, d1, 0.05)] });
  const depth = H - 0.17;
  fr.box('steel', a0 - 0.004, a1 + 0.004, d0 - 0.004, d1 + 0.004, depth - 0.008, depth);
  fr.extrude('steel', roundRect(a0 - 0.006, a1 + 0.006, d0 - 0.006, d1 + 0.006, 0.055), depth, H - 0.004,
    { holes: [roundRect(a0 + 0.006, a1 - 0.006, d0 + 0.006, d1 - 0.006, 0.044)] });
  fr.cyl('steel', [m, (d0 + d1) / 2, depth], [m, (d0 + d1) / 2, depth + 0.004], 0.035);
  fr.extrude('zinc', roundRect(a0 - 0.022, a1 + 0.022, d0 - 0.022, d1 + 0.022, 0.065), H, H + 0.006,
    { holes: [roundRect(a0, a1, d0, d1, 0.05)] });

  // Bogenarmatur
  fr.cyl('zinc', [m, 0.12, H], [m, 0.12, H + 0.05], 0.027, 0.022);
  fr.tube('zinc', [[m, 0.12, H + 0.04], [m, 0.12, H + 0.25], [m, 0.17, H + 0.31], [m, 0.28, H + 0.3], [m, 0.32, H + 0.22]], 0.013,
    { segments: 24, radial: 10 });
  fr.cyl('zinc', [m + 0.022, 0.12, H + 0.035], [m + 0.09, 0.12, H + 0.06], 0.008);
}

export function kitchenHob(fr) {
  base(fr);
  worktop(fr);
  drawers(fr, [0.103, 0.37, 0.62, H - TOP]);
  const a0 = 0.13;
  const a1 = fr.W - 0.13;
  const d0 = 0.15;
  const d1 = fr.D - 0.11;
  fr.extrude('darkGlass', roundRect(a0, a1, d0, d1, 0.025), H, H + 0.008);
  const wa = a1 - a0;
  const wd = d1 - d0;
  [[0.27, 0.28, 0.105], [0.73, 0.28, 0.08], [0.27, 0.72, 0.08], [0.73, 0.72, 0.095]].forEach(([x, z, r]) => {
    fr.ring('zinc', a0 + wa * x, d0 + wd * z, H + 0.009, r, 0.004);
    fr.ring('zinc', a0 + wa * x, d0 + wd * z, H + 0.009, r * 0.55, 0.002);
  });
  for (let i = 0; i < 4; i++) {
    const a = a0 + wa * 0.35 + i * 0.065;
    fr.cyl('appliance', [a, d1 - 0.03, H + 0.008], [a, d1 - 0.03, H + 0.011], 0.012);
  }
  // Topf auf der hinteren Platte
  const pa = a0 + wa * 0.27;
  const pd = d0 + wd * 0.28;
  fr.cyl('zinc', [pa, pd, H + 0.01], [pa, pd, H + 0.12], 0.095, 0.1, 20);
  fr.cyl('appliance', [pa, pd, H + 0.12], [pa, pd, H + 0.135], 0.103, 0.08, 20);
  fr.ball('steel', [pa, pd, H + 0.145], 0.016);
  for (const s of [-1, 1]) fr.box('steel', pa + s * 0.098, pa + s * 0.14, pd - 0.03, pd + 0.03, H + 0.095, H + 0.11, 0.006);
}

export function kitchenTall(fr, f) {
  const h = f.h;
  carcass(fr, h, 'kitchenFront', { plinth: 0.1 });
  if (f.id === 'og_k_kuehl') {
    panel(fr, 'kitchenFront', 0, fr.W, 0.103, 0.78);
    panel(fr, 'kitchenFront', 0, fr.W, 0.78, h);
    postHandle(fr, 0.09, 0.42, 0.72);
    postHandle(fr, 0.09, 0.95, 1.55);
    return;
  }
  // Backofen in Augenhöhe
  panel(fr, 'kitchenFront', 0, fr.W, 0.103, 0.74);
  barHandle(fr, fr.W * 0.25, fr.W * 0.75, 0.66);
  panel(fr, 'appliance', 0.03, fr.W - 0.03, 0.74, 1.42);
  fr.box('darkGlass', 0.09, fr.W - 0.09, fr.D - 0.004, fr.D + 0.004, 0.8, 1.22, 0.003);
  barHandle(fr, 0.12, fr.W - 0.12, 1.27);
  fr.box('darkGlass', fr.W / 2 - 0.09, fr.W / 2 + 0.09, fr.D - 0.004, fr.D + 0.004, 1.325, 1.385);
  for (const a of [0.15, 0.22, fr.W - 0.22, fr.W - 0.15]) {
    fr.cyl('steel', [a, fr.D - 0.004, 1.355], [a, fr.D + 0.02, 1.355], 0.02);
  }
  panel(fr, 'kitchenFront', 0, fr.W, 1.42, h);
  postHandle(fr, 0.09, 1.5, 1.85);
}
