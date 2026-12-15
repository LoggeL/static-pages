// Schränke, Regale und Geräte.
import { barHandle, postHandle, carcass, panel } from './frame.js';

// Waschmaschine und Trockner nebeneinander
export function appliance(fr, f) {
  const half = fr.W / 2;
  const h = f.h;
  for (const [a0, a1] of [[0, half - 0.012], [half + 0.012, fr.W]]) {
    const m = (a0 + a1) / 2;
    const face = fr.D - 0.03;
    for (const a of [a0 + 0.06, a1 - 0.06]) for (const d of [0.07, face - 0.07]) fr.cyl('steel', [a, d, 0], [a, d, 0.03], 0.022);
    fr.box('windowFrame', a0, a1, 0, face, 0.025, h, 0.018);
    fr.box('appliance', a0 + 0.015, a1 - 0.015, face - 0.004, face + 0.005, h - 0.15, h - 0.025, 0.004);
    fr.cyl('zinc', [a1 - 0.1, face, h - 0.088], [a1 - 0.1, face + 0.028, h - 0.088], 0.032);
    fr.box('darkGlass', m - 0.06, m + 0.07, face, face + 0.009, h - 0.11, h - 0.066, 0.002);
    fr.box('zinc', a0 + 0.04, a0 + 0.17, face, face + 0.009, h - 0.108, h - 0.068, 0.004);
    fr.cyl('darkGlass', [m, face - 0.002, 0.39], [m, face + 0.012, 0.39], 0.16, 0.15, 28);
    fr.porthole('zinc', m, face + 0.008, 0.39, 0.175, 0.024);
    fr.porthole('steel', m, face + 0.014, 0.39, 0.11, 0.006);
    fr.box('zinc', m + 0.165, m + 0.205, face, face + 0.028, 0.36, 0.42, 0.01);
  }
}

// Technikschrank im HWR
function plant(fr, h) {
  carcass(fr, h, 'windowFrame', { plinth: 0.08 });
  const m = fr.W / 2;
  panel(fr, 'windowFrame', 0, m, 0.083, h);
  panel(fr, 'windowFrame', m, fr.W, 0.083, h);
  postHandle(fr, m - 0.07, 0.85, 1.15);
  postHandle(fr, m + 0.07, 0.85, 1.15);
  fr.box('darkGlass', m * 0.3, m * 0.72, fr.D - 0.004, fr.D + 0.004, 1.38, 1.54, 0.004);
  fr.ball('zinc', [m * 0.64, fr.D + 0.004, 1.34], 0.009);
  fr.porthole('zinc', m * 1.5, fr.D, 1.45, 0.065, 0.011);
  fr.cyl('ceramic', [m * 1.5, fr.D - 0.002, 1.45], [m * 1.5, fr.D + 0.004, 1.45], 0.06, 0.06, 24);
  fr.box('steel', m * 1.5 - 0.004, m * 1.5 + 0.004, fr.D + 0.004, fr.D + 0.008, 1.45, 1.495);
  for (let y = 0.2; y < 0.5; y += 0.055) fr.box('steel', m + 0.12, fr.W - 0.12, fr.D - 0.004, fr.D + 0.002, y, y + 0.018);
}

// Garderobe: geschlossener Schrankteil, daneben Sitzbank mit Schuhfach und Haken
function wardrobe(fr, h) {
  const split = fr.W * 0.45;
  const D = fr.D;
  fr.box('kitchenFront', 0, fr.W, 0, 0.022, 0, h);
  fr.box('steel', 0.02, split - 0.02, 0.02, D - 0.07, 0, 0.09);
  fr.box('kitchenFront', 0, split, 0.02, D - 0.022, 0.09, h - 0.03, 0.004);
  panel(fr, 'kitchenFront', 0, split, 0.093, h - 0.03);
  postHandle(fr, split - 0.07, 0.88, 1.2);
  fr.box('wood', 0, fr.W, 0, D, h - 0.03, h, 0.006);
  fr.box('wood', fr.W - 0.03, fr.W, 0.02, D, 0, h - 0.03, 0.006);
  // Schuhfach, Sitzbrett, Polster, Hutablage
  const a0 = split;
  const a1 = fr.W - 0.03;
  fr.box('wood', a0, a1, 0.02, D - 0.02, 0.09, 0.115);
  fr.box('wood', a0, a1, 0.02, D, 0.41, 0.45, 0.006);
  fr.box('fabric', a0 + 0.02, a1 - 0.02, 0.05, D - 0.015, 0.45, 0.505, 0.025, 2);
  fr.box('wood', a0, a1, 0.02, 0.36, 1.7, 1.725, 0.004);
  fr.box('wood', a0, a1, 0.02, 0.04, 1.5, 1.6, 0.004);
  const span = a1 - a0;
  for (let i = 0; i < 4; i++) {
    const a = a0 + span * (0.14 + i * 0.24);
    fr.cyl('zinc', [a, 0.035, 1.55], [a, 0.1, 1.55], 0.009);
    fr.ball('zinc', [a, 0.103, 1.55], 0.016);
  }
  // Jacken an zwei Haken
  [['fabricAccent', 0.14, 0.82], ['fabric', 0.62, 0.95]].forEach(([mat, t, bottom]) => {
    const a = a0 + span * t;
    fr.box(mat, a - 0.13, a + 0.13, 0.055, 0.2, bottom, 1.43, 0.06, 2);
    fr.box(mat, a - 0.07, a + 0.07, 0.05, 0.15, 1.4, 1.54, 0.045, 2);
  });
  // Schuhe und Korb
  [0.12, 0.25].forEach((o) => fr.box('wood', a0 + o, a0 + o + 0.1, 0.16, 0.44, 0.115, 0.2, 0.04, 2));
  [0.48, 0.61].forEach((o) => fr.box('steel', a0 + o, a0 + o + 0.1, 0.16, 0.44, 0.115, 0.19, 0.04, 2));
  fr.box('wood', a0 + 0.08, a0 + 0.42, 0.04, 0.32, 1.725, 1.9, 0.05, 2);
}

export function cabinet(fr, f) {
  const h = f.h;
  if (f.id === 'eg_wp') return plant(fr, h);
  if (f.id === 'eg_gard') return wardrobe(fr, h);
  carcass(fr, h - 0.028, 'kitchenFront', { plinth: 0.08 });
  fr.box('wood', -0.004, fr.W + 0.004, 0, fr.D + 0.006, h - 0.028, h, 0.006);
  if (h > 1.5) {
    panel(fr, 'kitchenFront', 0, fr.W, 0.083, h - 0.03);
    postHandle(fr, fr.W - 0.09, 0.9, 1.25);
    for (let y = 0.16; y < 0.3; y += 0.045) fr.box('steel', 0.14, fr.W - 0.14, fr.D - 0.003, fr.D + 0.001, y, y + 0.012);
    return undefined;
  }
  const m = fr.W / 2;
  panel(fr, 'kitchenFront', 0, m, 0.083, h - 0.03);
  panel(fr, 'kitchenFront', m, fr.W, 0.083, h - 0.03);
  postHandle(fr, m - 0.055, 0.52, 0.72);
  postHandle(fr, m + 0.055, 0.52, 0.72);
  // gefaltete und gerollte Handtücher
  for (let i = 0; i < 3; i++) fr.box(i === 1 ? 'fabricAccent' : 'ceramic', 0.09, 0.39, 0.18, 0.56, h + i * 0.042, h + i * 0.042 + 0.04, 0.018);
  for (const [a, mat] of [[0.56, 'fabric'], [0.69, 'ceramic']]) fr.cyl(mat, [a, 0.2, h + 0.058], [a, 0.54, h + 0.058], 0.058, 0.058, 18);
  return undefined;
}

function openShelf(fr, h) {
  const { W, D } = fr;
  const posts = [0, W / 2 - 0.016, W - 0.032];
  for (const a of posts) {
    for (const d of [0.005, D - 0.04]) fr.box('steel', a, a + 0.032, d, d + 0.035, 0, h, 0.004);
  }
  const levels = [0.14, 0.56, 0.98, 1.4, h - 0.025];
  for (const y of levels) fr.box('wood', 0.004, W - 0.004, 0, D, y, y + 0.025, 0.004);
  // Kisten, Körbe und Gläser, fest verteilt
  const items = [
    [0, 0.08, 0.36, 0.26, 'wood'], [0, 0.5, 0.32, 0.3, 'wood'], [0, 1.12, 0.44, 0.22, 'fabric'], [0, 1.62, 0.3, 0.28, 'appliance'],
    [1, 0.1, 0.3, 0.2, 'fabric'], [1, 1.1, 0.36, 0.27, 'wood'], [1, 1.52, 0.4, 0.18, 'fabricAccent'],
    [2, 0.14, 0.42, 0.24, 'appliance'], [2, 0.62, 0.3, 0.24, 'fabric'], [2, 1.5, 0.36, 0.3, 'wood'],
  ];
  for (const [lvl, a, w, hh, mat] of items) {
    if (a + w > W - 0.04) continue;
    const y = levels[lvl] + 0.025;
    fr.box(mat, a, a + w, 0.07, D - 0.035, y, y + hh, 0.022);
    fr.box('steel', a + w * 0.36, a + w * 0.64, D - 0.037, D - 0.032, y + hh * 0.62, y + hh * 0.7);
  }
  for (const [lvl, a, r, hh] of [[1, 0.52, 0.06, 0.2], [1, 0.66, 0.05, 0.14], [1, 0.8, 0.06, 0.2], [2, 1.12, 0.05, 0.18], [2, 1.25, 0.05, 0.18], [3, 0.2, 0.09, 0.13]]) {
    const y = levels[lvl] + 0.025;
    fr.cyl('ceramic', [a, D * 0.55, y], [a, D * 0.55, y + hh], r);
    fr.cyl('zinc', [a, D * 0.55, y + hh], [a, D * 0.55, y + hh + 0.02], r * 0.9);
  }
}

function sideboard(fr, h) {
  const { W, D } = fr;
  for (const a of [0.06, W / 2, W - 0.06]) for (const d of [0.06, D - 0.1]) fr.cyl('steel', [a, d, 0], [a, d, 0.13], 0.014, 0.022, 8);
  fr.box('wood', 0, W, 0, D - 0.022, 0.12, h - 0.028, 0.006);
  fr.box('wood', -0.006, W + 0.006, 0, D + 0.008, h - 0.028, h, 0.008);
  const n = 4;
  for (let i = 0; i < n; i++) {
    const a0 = (W * i) / n;
    const a1 = (W * (i + 1)) / n;
    panel(fr, 'kitchenFront', a0 + 0.004, a1 - 0.004, 0.13, h - 0.038);
    const knob = i % 2 === 0 ? a1 - 0.07 : a0 + 0.07;
    fr.cyl('zinc', [knob, D - 0.004, 0.52], [knob, D + 0.022, 0.52], 0.012);
    fr.ball('zinc', [knob, D + 0.024, 0.52], 0.017);
  }
  // Bücherstapel, Schale und zwei Körbe auf der Platte
  [['fabricAccent', 0.3, 0.035], ['ceramic', 0.27, 0.03], ['fabric', 0.24, 0.035]].reduce((y, [mat, w, hh]) => {
    fr.box(mat, 0.22, 0.22 + w, 0.2, 0.44, y, y + hh, 0.004);
    return y + hh;
  }, h);
  fr.cyl('ceramic', [W * 0.45, D * 0.45, h], [W * 0.45, D * 0.45, h + 0.09], 0.07, 0.15, 24);
  for (const a of [W * 0.66, W * 0.83]) fr.box('fabric', a - 0.19, a + 0.19, 0.12, 0.52, h, h + 0.2, 0.05, 2);
}

export function shelf(fr, f) {
  if (f.h > 1.2) openShelf(fr, f.h);
  else sideboard(fr, f.h);
}
