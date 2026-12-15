// Sanitär: WC mit Vorwandspülkasten, Waschtische, Dusche.
import { barHandle, panel, roundRect } from './frame.js';

export function wc(fr) {
  const m = fr.W / 2;
  const tank = 0.17; // Vorwandelement bis unter die Schnitthöhe
  fr.box('windowFrame', 0, fr.W, 0, tank, 0, 1.08, 0.006);
  fr.box('wood', -0.008, fr.W + 0.008, 0, tank + 0.012, 1.08, 1.11, 0.006);
  fr.box('zinc', m - 0.12, m + 0.12, tank - 0.002, tank + 0.012, 0.86, 1.02, 0.008);
  for (const s of [-1, 1]) fr.box('appliance', m + s * 0.008, m + s * 0.108, tank + 0.008, tank + 0.016, 0.875, 1.005, 0.006);

  const half = Math.min(0.185, fr.W / 2 - 0.06);
  const front = fr.D - 0.015;
  const bowl = (inset, d0) => roundRect(m - half + inset, m + half - inset, d0, front - inset,
    [0.03, 0.03, half - inset, half - inset], 8);
  // Fuß, Keramikschüssel, Sitz und Deckel
  fr.extrude('ceramic', roundRect(m - half * 0.62, m + half * 0.62, tank - 0.01, front - 0.15, [0.02, 0.02, 0.1, 0.1], 6), 0, 0.22, { bevel: 0.01 });
  fr.extrude('ceramic', bowl(0.012, tank - 0.005), 0.2, 0.385, { bevel: 0.035 });
  fr.extrude('ceramic', bowl(0, tank + 0.05), 0.385, 0.412, { bevel: 0.008 });
  fr.extrude('ceramic', bowl(0.008, tank + 0.062), 0.418, 0.44, { bevel: 0.008 });
  for (const s of [-1, 1]) fr.cyl('zinc', [m + s * 0.085, tank + 0.04, 0.405], [m + s * 0.035, tank + 0.04, 0.405], 0.014);
  // Papierrollenhalter seitlich am Vorwandelement
  fr.cyl('zinc', [0.045, tank, 0.72], [0.045, tank + 0.07, 0.72], 0.007);
  fr.cyl('ceramic', [0.02, tank + 0.062, 0.72], [0.125, tank + 0.062, 0.72], 0.048, 0.048, 16);
}

// Waschtisch mit schmalem Unterschrank; Spiegel nur, wo dahinter eine Innenwand ohne Fenster liegt.
export function sink(fr, f, ctx) {
  const m = fr.W / 2;
  const top = f.h;
  const cab = fr.D - 0.05;
  fr.box('steel', 0.05, fr.W - 0.05, 0.02, cab - 0.06, 0, 0.09);
  fr.box('wood', 0.015, fr.W - 0.015, 0, cab, 0.09, top - 0.115, 0.006);
  panel(fr, 'wood', 0.015, fr.W - 0.015, 0.092, top - 0.118, cab + 0.019);
  barHandle(fr, m - 0.09, m + 0.09, top - 0.18, cab + 0.019);

  const rim = roundRect(0, fr.W, 0, fr.D, [0.015, 0.015, 0.09, 0.09], 8);
  const bowlD0 = 0.11;
  const inner = roundRect(0.035, fr.W - 0.035, bowlD0, fr.D - 0.035, [0.05, 0.05, 0.08, 0.08], 8);
  fr.extrude('ceramic', rim, top - 0.115, top - 0.075, { bevel: 0.01 });
  fr.extrude('ceramic', rim, top - 0.075, top, { bevel: 0.008, holes: [inner] });
  fr.cyl('zinc', [m, (bowlD0 + fr.D - 0.035) / 2, top - 0.075], [m, (bowlD0 + fr.D - 0.035) / 2, top - 0.069], 0.022);

  // Einhebelarmatur
  fr.cyl('zinc', [m, 0.055, top], [m, 0.055, top + 0.1], 0.022, 0.02);
  fr.tube('zinc', [[m, 0.055, top + 0.07], [m, 0.1, top + 0.11], [m, 0.165, top + 0.085]], 0.012, { segments: 10, radial: 8 });
  fr.cyl('zinc', [m, 0.055, top + 0.1], [m, 0.02, top + 0.14], 0.007);

  if (ctx.mirror) {
    const w = Math.min(0.27, m - 0.005);
    ctx.high.box('windowFrame', m - w, m + w, 0, 0.022, 1.21, 1.86, 0.008);
    ctx.high.box('mirror', m - w + 0.02, m + w - 0.02, 0.018, 0.026, 1.23, 1.84);
  }
}

// Eckdusche: Rückwände sind Außenwand (v0) und Installationswand (u1) laut Plan
export function shower(part, f, floor) {
  const { u0, v0, u1, v1, h } = f;
  const y = (z) => floor + z;
  // Flache Duschtasse mit Rand und Ablauf
  part.box('ceramic', u0, v0, u1, v1, y(0), y(0.035), 0.008);
  part.extrude('ceramic', [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], y(0.035), y(0.06),
    { holes: [[[u0 + 0.045, v0 + 0.045], [u1 - 0.045, v0 + 0.045], [u1 - 0.045, v1 - 0.045], [u0 + 0.045, v1 - 0.045]]] });
  part.cyl('zinc', [u1 - 0.22, v0 + 0.22, y(0.035)], [u1 - 0.22, v0 + 0.22, y(0.041)], 0.055, 0.055, 20);

  // Glaswände an den offenen Seiten
  const glassTop = y(h);
  const g = 0.006;
  const post = (u, v) => part.box('zinc', u - 0.012, v - 0.012, u + 0.012, v + 0.012, y(0.06), glassTop + 0.012, 0.004);
  const uw = u0 + 0.025;
  const vw = v1 - 0.025;
  part.box('glass', uw - g, v0 + 0.01, uw + g, vw, y(0.065), glassTop);
  const doorFrom = u0 + 0.55;
  part.box('glass', uw, vw - g, doorFrom, vw + g, y(0.065), glassTop);
  part.box('glass', doorFrom + 0.012, vw - g, u1 - 0.02, vw + g, y(0.075), glassTop - 0.01);
  post(uw, vw);
  post(uw, v0 + 0.015);
  post(u1 - 0.012, vw);
  post(doorFrom, vw);
  part.box('zinc', uw, v0, uw + 0.012, vw, glassTop, glassTop + 0.012);
  part.box('zinc', uw, vw - 0.006, u1, vw + 0.006, glassTop, glassTop + 0.012);
  part.cyl('zinc', [doorFrom + 0.07, vw + 0.03, y(0.95)], [doorFrom + 0.07, vw + 0.03, y(1.25)], 0.011);
  for (const z of [0.98, 1.22]) part.cyl('zinc', [doorFrom + 0.07, vw, y(z)], [doorFrom + 0.07, vw + 0.03, y(z)], 0.007);

  // Duschsäule an der Installationswand: Thermostat, Steigrohr, Kopfbrause, Handbrause
  const v = (v0 + v1) / 2;
  const uc = u1 - 0.055;
  part.box('zinc', u1 - 0.075, v - 0.16, u1 - 0.025, v + 0.16, y(1.07), y(1.13), 0.02);
  part.cyl('zinc', [uc, v, y(1.1)], [uc, v, y(2.02)], 0.012);
  part.tube('zinc', [[uc, v, y(2.0)], [uc - 0.06, v, y(2.045)], [uc - 0.28, v, y(2.05)]], 0.012, { segments: 10 });
  part.cyl('zinc', [uc - 0.28, v, y(2.015)], [uc - 0.28, v, y(2.04)], 0.11, 0.1, 24);
  part.cyl('zinc', [uc - 0.04, v + 0.14, y(1.35)], [uc - 0.08, v + 0.14, y(1.55)], 0.016, 0.022);
  part.tube('steel', [[u1 - 0.075, v + 0.12, y(1.08)], [uc - 0.1, v + 0.2, y(0.78)], [uc - 0.04, v + 0.16, y(1.33)]], 0.008, { segments: 20 });
  part.box('wood', u1 - 0.12, v0 + 0.08, u1 - 0.02, v0 + 0.4, y(1.0), y(1.02), 0.004);
  part.cyl('fabricAccent', [u1 - 0.07, v0 + 0.16, y(1.02)], [u1 - 0.07, v0 + 0.16, y(1.19)], 0.028);
  part.cyl('ceramic', [u1 - 0.07, v0 + 0.25, y(1.02)], [u1 - 0.07, v0 + 0.25, y(1.16)], 0.028);
}
