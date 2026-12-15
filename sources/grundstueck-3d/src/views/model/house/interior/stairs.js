// U-Treppe EG ↔ OG, Split-Level-Eingangslauf und alle innenliegenden Geländer.
import { CUT_HEIGHT } from '../constants.js';

const TREAD = 0.045;  // Trittstufe
const NOSE = 0.028;   // Überstand der Stufenkante
const SOFFIT = 0.075; // Laufplatte unter der Stufenlinie (senkrecht gemessen)
const CUT_CAP = 0.008; // dunkle Schnittfläche, wie bei den Wänden

// Gerades Geländer auf ebenem Boden: Pfosten, dünne Stäbe, flacher Holzhandlauf.
export function guardRail(part, a, b, floor, height, { step = 0.11 } = {}) {
  const du = b[0] - a[0];
  const dv = b[1] - a[1];
  const len = Math.hypot(du, dv);
  const at = (t) => [a[0] + du * t, a[1] + dv * t];
  const posts = Math.max(1, Math.ceil(len / 1.15));
  for (let i = 0; i <= posts; i++) {
    const [u, v] = at(i / posts);
    part.box('steel', u - 0.022, v - 0.022, u + 0.022, v + 0.022, floor, floor + height - 0.04, 0.006);
    part.box('steel', u - 0.035, v - 0.035, u + 0.035, v + 0.035, floor, floor + 0.012);
  }
  const bars = Math.max(1, Math.round(len / step));
  for (let i = 1; i < bars; i++) {
    const [u, v] = at(i / bars);
    part.cyl('steel', [u, v, floor + 0.09], [u, v, floor + height - 0.04], 0.008, 0.008, 6);
  }
  const along = Math.abs(du) > Math.abs(dv);
  const railBox = (mat, half, y0, y1) => {
    const u0 = Math.min(a[0], b[0]) - (along ? 0.025 : half);
    const u1 = Math.max(a[0], b[0]) + (along ? 0.025 : half);
    const v0 = Math.min(a[1], b[1]) - (along ? half : 0.025);
    const v1 = Math.max(a[1], b[1]) + (along ? half : 0.025);
    part.box(mat, u0, v0, u1, v1, y0, y1, 0.008);
  };
  railBox('stairWood', 0.032, floor + height - 0.045, floor + height);
  railBox('steel', 0.009, floor + 0.078, floor + 0.098);
}

// Läufe samt Wangen, Handläufen und Pfosten; alles oberhalb von cap wird abgeschnitten.
function uFlights(part, spec, cap) {
  const st = spec.stairs;
  const limit = cap - CUT_CAP;
  const { v0, u1 } = st.box;
  const sp = st.spindle;
  const [pu, pv] = sp.pivot;
  const rise = st.riseM;
  const tread = st.treadStraightM;
  const straight = st.steps.filter((s) => s.flight === 'right').length;
  const winders = st.steps.filter((s) => s.flight === 'winder').length;
  const top = spec.heights.okffOg;

  // Lauflänge in Stufen an einem Punkt – daraus die durchlaufende schräge Untersicht
  const walk = (step, u, v) => {
    if (step.flight === 'right') return (v - v0) / tread;
    if (step.flight === 'left') return straight + winders + (pv - v) / tread;
    if (Math.hypot(u - pu, v - pv) < 0.03) return step.index - 0.5;
    let a = Math.atan2(v - pv, u - pu);
    if (a < -0.1) a += Math.PI * 2;
    return Math.min(step.index, Math.max(step.index - 1, straight + a / (Math.PI / winders)));
  };
  const soffit = (s) => Math.max(0, s * rise - SOFFIT);

  for (const step of st.steps) {
    if (step.yTop - rise >= limit) continue; // liegt ganz über dem Schnitt
    const treadY = step.yTop - TREAD;
    part.prism('plasterInner', step.poly, (u, v) => Math.min(limit, soffit(walk(step, u, v))), Math.min(limit, treadY));
    // Vorderkante (die ersten beiden Ecken) ragt über die darunterliegende Stufe
    let nu = 0;
    let nv = step.flight === 'right' ? -NOSE : NOSE;
    if (step.flight === 'winder') {
      const a = ((step.index - straight - 1) * Math.PI) / winders;
      nu = Math.sin(a) * NOSE;
      nv = -Math.cos(a) * NOSE;
    }
    const nosed = step.poly.map(([u, v], i) => (i < 2 ? [u + nu, v + nv] : [u, v]));
    if (treadY < limit) part.prism('stairWood', nosed, Math.min(treadY, cap - TREAD), Math.min(cap, step.yTop));
    if (step.yTop > cap) {
      // Schnittkante: schmales dunkles Band an der Seite, an der der Lauf weitergeht
      const a = ((step.index - straight) * Math.PI) / winders;
      const du = Math.sin(a) * 0.07;
      const dv = -Math.cos(a) * 0.07;
      const [first, last] = [nosed[0], step.poly[step.poly.length - 1]];
      part.prism('wallCut', [first, [first[0] + du, first[1] + dv], [last[0] + du, last[1] + dv], last], limit, cap + 0.002);
    }
  }

  // Wangen am Treppenauge, dazu Geländerstäbe und Handläufe
  const flights = [
    { u: [sp.u0 + 0.105, sp.u1], s: (v) => (v - v0) / tread, v: [v0 - 0.02, pv] },
    { u: [sp.u0, sp.u0 + 0.035], s: (v) => straight + winders + (pv - v) / tread, v: [v0, pv] },
  ];
  const nosing = (s) => (s + 1) * rise; // Linie über die Stufenkanten
  for (const f of flights) {
    const poly = [[f.u[0], f.v[0]], [f.u[1], f.v[0]], [f.u[1], f.v[1]], [f.u[0], f.v[1]]];
    const under = (u, v) => Math.max(0, soffit(f.s(v)) - 0.015);
    if (Math.min(under(0, f.v[0]), under(0, f.v[1])) < limit) {
      part.prism('stairWood', poly,
        (u, v) => Math.min(limit, under(u, v)),
        (u, v) => Math.min(limit, top - 0.002, nosing(f.s(v)) + 0.05));
    }
    const u = (f.u[0] + f.u[1]) / 2;
    const rail = (v) => [u, v, nosing(f.s(v)) + 0.9];
    // Handlauf vom tieferen Ende bis höchstens zum Schnitt
    const [low, high] = [rail(f.v[0] + 0.02), rail(pv - 0.02)].sort((a, b) => a[2] - b[2]);
    const railCap = cap - 0.026;
    if (low[2] < railCap) {
      const t = Math.min(1, (railCap - low[2]) / (high[2] - low[2]));
      const end = low.map((c, i) => c + (high[i] - c) * t);
      part.tube('stairWood', [low, end], 0.026, { segments: 2, smooth: false, radial: 10 });
    }
    const count = 9;
    for (let i = 1; i < count; i++) {
      const v = f.v[0] + ((f.v[1] - f.v[0]) * i) / count;
      const y0 = Math.min(top - 0.01, nosing(f.s(v)) + 0.04);
      const y1 = Math.min(cap, nosing(f.s(v)) + 0.89);
      if (y1 - y0 > 0.03) part.cyl('steel', [u, v, y0], [u, v, y1], 0.008, 0.008, 6);
    }
  }

  // Pfosten: Antritt, Spindel in der Wendung, Austritt (trägt den oberen Lauf)
  const post = (u, v, height) => {
    if (height > cap + CUT_CAP) {
      part.box('stairWood', u - 0.05, v - 0.05, u + 0.05, v + 0.05, 0, limit);
      part.box('wallCut', u - 0.05, v - 0.05, u + 0.05, v + 0.05, limit, cap);
      return;
    }
    part.box('stairWood', u - 0.05, v - 0.05, u + 0.05, v + 0.05, 0, height, 0.012);
    part.box('stairWood', u - 0.062, v - 0.062, u + 0.062, v + 0.062, height, height + 0.028, 0.008);
  };
  post(sp.u1 - 0.018, v0 - 0.035, rise + 1.0);
  post(pu, pv + 0.005, nosing(straight + winders) + 0.98);
  // Der Austrittspfosten trägt nur den oberen Lauf und fällt mit ihm weg
  if (top < cap) post(sp.u0 + 0.018, v0 - 0.035, top + 1.02);
}

function uStair(builder, spec) {
  const st = spec.stairs;
  const { u0, v0, u1 } = st.box;
  const sp = st.spindle;
  const top = spec.heights.okffOg;

  // In der EG-Ansicht endet die Treppe wie die Wände an der Schnittebene
  uFlights(builder.at('eg', 'stairFull'), spec, Infinity);
  uFlights(builder.at('eg', 'stairCut'), spec, CUT_HEIGHT);

  // Antrittskante am Austritt im OG
  builder.at('og', 'floor').box('stairWood', u0, v0 - 0.07, sp.u0, v0 + NOSE, top - 0.04, top + 0.005, 0.008);

  // Schutzgeländer um das Treppenloch (Austritt bleibt offen)
  const rails = builder.at('og', 'rails');
  for (const r of st.railingSegments) {
    if (r.kind === 'parapet-rail') guardRail(rails, [r.u0, r.v0 - 0.03], [r.u1, r.v1 - 0.04], top, st.railingHeightM);
    else guardRail(rails, [sp.u0 + 0.09, r.v0 - 0.035], [u1 - 0.035, r.v1 - 0.035], top, st.railingHeightM);
  }
}

function entrance(builder, spec) {
  const main = spec.entrance.main;
  const part = builder.at('eg', 'stair');
  const ground = builder.at('eg', 'floor');
  const { landing, stair } = main;
  const floorY = landing.yTop;
  const base = landing.yBottom;

  // Eingangspodest mit Fliesen
  ground.box('concrete', landing.u0, landing.v0, landing.u1, landing.v1, base, floorY - 0.02);
  ground.box('floorScreed', landing.u0, landing.v0, landing.u1, landing.v1, floorY - 0.02, floorY - 0.003);
  ground.quad('floorTile', landing.u0, landing.v0, landing.u1, landing.v1, floorY);

  for (const step of stair.steps) {
    part.box('plasterInner', step.u0, step.v0, step.u1, step.v1, base, step.yTop - 0.042);
    part.box('stairWood', step.u0 - NOSE, step.v0, step.u1, step.v1, step.yTop - 0.042, step.yTop, 0.008);
  }
  const topU = stair.box.u1;
  // Austrittskante und Abschlussprofile rund um den Schacht
  part.box('stairWood', topU - NOSE, landing.v0, topU + 0.05, landing.v1, -0.042, 0.004, 0.008);
  part.box('stairWood', landing.u0, landing.v1 - 0.012, topU + 0.05, landing.v1 + 0.04, -0.03, 0.004, 0.006);
  part.box('stairWood', 2.165, landing.v0 - 0.04, topU + 0.05, landing.v0 + 0.012, -0.03, 0.004, 0.006);

  // Schachtwände bis Unterkante Podest
  for (const w of main.enclosingWalls) {
    const u1 = w.id === 'split_wall_back' ? w.u1 : topU + 0.115;
    part.box('plasterInner', w.u0, w.v0, u1, w.v1, base, -0.014);
  }

  const rails = part;
  for (const r of main.railingSegments) {
    if (r.kind === 'level-guardrail') {
      const out = r.id === 'split_rail_wc' ? -0.04 : 0.04; // Pfosten stehen auf dem Boden, nicht im Schacht
      guardRail(rails, [r.u0 + 0.025, r.v0 + out], [r.u1, r.v1 + out], r.y0, r.heightM);
      continue;
    }
    // Wandhandlauf am Eingangslauf
    const y = (u) => r.y0 + ((u - r.u0) * (r.y1 - r.y0)) / (r.u1 - r.u0) + r.heightM;
    const v = r.v0;
    rails.tube('steel', [[r.u0 - 0.2, v, y(r.u0)], [r.u0, v, y(r.u0)], [r.u1, v, y(r.u1)], [r.u1 + 0.06, v, y(r.u1)]], 0.021,
      { segments: 40, smooth: false, radial: 10 });
    for (const u of [r.u0 - 0.14, r.u0 + 0.45]) {
      const yy = y(Math.max(u, r.u0));
      rails.cyl('steel', [u, v, yy - 0.02], [u, v, yy - 0.07], 0.007);
      rails.cyl('steel', [u, v, yy - 0.07], [u, landing.v1, yy - 0.07], 0.007);
    }
    const uTop = r.u1 - 0.04;
    rails.cyl('steel', [uTop, v, -stair.riseM], [uTop, v, y(uTop) - 0.02], 0.012);
  }
}

export function buildStairs(builder, spec) {
  uStair(builder, spec);
  entrance(builder, spec);
}
