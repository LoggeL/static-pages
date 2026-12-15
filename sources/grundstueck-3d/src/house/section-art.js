// Quer- und Längsschnitt aus HOUSE_SPEC: geschnittene Wände, Decken und Dach, dahinter die Ansicht mit
// Öffnungen, Treppen, Geländern und Möbeln. Zeichenkoordinaten: x = Planmeter (quer v, längs L − u),
// y = −Höhe über OKFF EG. Beschriftung und Maße entstehen in px (lesbar in jeder Größe).
import { line, ring, path, clipHalf } from '../views/plan/site-art.js';
import { dimension, fmt } from '../views/plan/dims.js';

const EPS = 1e-4;
// Aufbauten wie im 3D-Modell (views/model/house/interior): Estrich, Deckenputz, Trittstufe, Laufplatte
const SCREED = 0.075, PLASTER = 0.016, TREAD = 0.045, SOFFIT = 0.075;
// Traufdetail wie im Modell (exterior/roof.js)
const GUTTER_W = 0.235, ATTIKA_W = 0.055, GUTTER_R = 0.056, RAFTER = 0.172;
const TILED = /hwr|wc|bad|eingang|diele/;
const r = (v) => Math.round(v * 1000) / 1000;
const overlap = (a0, a1, b0, b1) => [Math.max(a0, b0), Math.min(a1, b1)];

// Schnittlagen aus den Plandaten: quer durch den oberen Treppenlauf, längs durch Haustür und
// möglichst viele Giebelfenster.
export function cutLines(spec) {
  const st = spec.stairs;
  const cross = (st.box.u0 + st.spindle.u0) / 2;
  const door = spec.levels.eg.openings.find((o) => o.id === spec.entrance.main.openingId);
  let iv = [door.s0, door.s1];
  for (const o of [...spec.levels.eg.openings, ...spec.levels.og.openings]) {
    if (o.side !== 'south' && o.side !== 'north') continue;
    const [a, b] = overlap(iv[0], iv[1], o.s0, o.s1);
    if (b - a > 0.1) iv = [a, b];
  }
  return { cross, long: (iv[0] + iv[1]) / 2 };
}

export function sectionDrawing(spec, axis, groundY) {
  const long = axis === 'long';
  const { length: L, width: W, wallExt: T } = spec.footprint;
  const h = spec.heights, roof = spec.roof, st = spec.stairs, { main } = spec.entrance;
  const { eg, og } = spec.levels;
  const cut = cutLines(spec)[axis];
  const span = long ? L : W;
  const X = (a) => r(long ? L - a : a);
  const Y = (y) => r(-y);
  // Planpunkt [u, v] → [Tiefe c (quer: u, längs: v), Lage a im Bild]
  const toCA = ([u, v]) => (long ? [v, u] : [u, v]);
  const ca = (q) => (long ? { c0: q.v0, c1: q.v1, a0: q.u0, a1: q.u1 } : { c0: q.u0, c1: q.u1, a0: q.v0, a1: q.v1 });
  const hits = (c0, c1) => cut > c0 + EPS && cut < c1 - EPS;

  const rect = (a0, a1, y0, y1, cls, rx = 0) => {
    const x = Math.min(X(a0), X(a1)), w = Math.abs(a1 - a0), t = Math.max(y0, y1), d = Math.abs(y1 - y0);
    return w < 0.002 || d < 0.002 ? '' : `<rect class="${cls}" x="${r(x)}" y="${Y(t)}" width="${r(w)}" height="${r(d)}"${rx ? ` rx="${rx}"` : ''}/>`;
  };
  const pts = (list) => list.map(([a, y]) => [X(a), Y(y)]);
  const poly = (list, cls) => path(ring(pts(list)), cls);
  const open = (list, cls) => path(line(pts(list)), cls);
  const hatched = (d, cls, id) => path(d, cls) + (d ? `<path d="${d}" fill="url(#dlg-${id})" stroke="none"/>` : '');
  const circle = (a, y, radius, cls) => `<circle class="${cls}" cx="${X(a)}" cy="${Y(y)}" r="${radius}"/>`;

  // ---------------------------------------------------------------- Dach
  const tan = Math.tan(roof.pitchRad), cos = Math.cos(roof.pitchRad);
  const thick = h.ridgeTopY - h.ridgeWallY;
  const under = (v) => h.ridgeWallY - Math.abs(v - W / 2) * tan;
  const top = (v) => under(v) + thick;

  // ---------------------------------------------------------------- Gelände
  const pit = eg.slabOpening, pitC = ca(pit);
  const pitHit = hits(pitC.c0, pitC.c1);
  const slabUnder = (a) => (pitHit && a > pitC.a0 && a < pitC.a1 ? main.landing.yBottom : -h.floorSlabEg);
  const earth = [];
  // nur knapp ums Haus, damit die Höhenkoten frei daneben stehen
  const reach = 1.15;
  for (let a = -reach; a < span + reach; a += 0.2) earth.push([a, groundY(axis, cut, a)]);
  earth.push([span + reach, groundY(axis, cut, span + reach)]);
  const gy = (a) => groundY(axis, cut, a);
  const footing = [0, span].map((a) => Math.min(gy(a), slabUnder(a === 0 ? 0.5 : span - 0.5), -h.floorSlabEg) - 0.45);
  const bottom = Math.min(...footing, ...earth.filter(([a]) => a > -1 && a < span + 1).map((p) => p[1] - 0.25), pitHit ? main.landing.yBottom - 0.35 : 0);

  let s = `<defs>
<pattern id="dlg-earth" width=".34" height=".34" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path class="s-hatch earth" d="M0 0V.34"/></pattern>
<pattern id="dlg-fill" width=".16" height=".16" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><path class="s-hatch" d="M0 0V.16"/></pattern>
<pattern id="dlg-wool" width=".2" height=".2" patternUnits="userSpaceOnUse"><path class="s-hatch wool" d="M0 .2L.1 0L.2 .2"/></pattern>
</defs>`;

  // Erdreich: außen bis zur Geländelinie, unter dem Haus höchstens bis Unterkante Bodenplatte
  const earthTop = [];
  const xs = [...new Set([...earth.map((p) => p[0]), 0, span, 0.001, span - 0.001, ...(pitHit ? [pitC.a0, pitC.a0 + 0.001, pitC.a1, pitC.a1 + 0.001] : [])])].sort((a, b) => a - b);
  for (const a of xs) earthTop.push([a, a >= 0 && a <= span ? Math.min(gy(a), slabUnder(a)) : gy(a)]);
  const low = bottom - 0.05;
  s += hatched(ring(pts([...earthTop, [xs.at(-1), low], [xs[0], low]])), 's-earth', 'earth');
  // Auffüllung zwischen Gelände und Bodenplatte (Hangsockel)
  const fill = xs.filter((a) => a >= 0 && a <= span);
  s += hatched(ring(pts([...fill.map((a) => [a, slabUnder(a)]), ...fill.reverse().map((a) => [a, Math.min(gy(a), slabUnder(a))])])), 's-infill', 'fill');

  // ---------------------------------------------------------------- Ansicht hinter der Schnittebene
  const inner = [T, span - T];
  s += rect(...inner, 0, h.egClear, 's-room');
  s += rect(...inner, h.okffOg, h.okffOg + h.ogClear, 's-room');
  // Dachraum: quer der Giebel mit Fenster, längs die Untersicht der Hofschräge mit Sparren
  if (long) {
    const head = under(cut);
    s += rect(...inner, h.eaveWallY, head, 's-attic');
    for (let i = 0; i < 16; i++) {
      const u = 0.05 + (i / 15) * (L - 0.1);
      s += rect(...overlap(u - 0.045, u + 0.045, ...inner), h.eaveWallY, head, 's-rafter');
    }
  } else {
    s += poly([[T, h.eaveWallY], [W - T, h.eaveWallY], [W - T, under(W - T)], [W / 2, under(W / 2)], [T, under(T)]], 's-attic');
  }

  // Fenster/Türen der gegenüberliegenden Wand, von innen gesehen
  const windowIn = (s0, s1, y0, y1) => {
    const m = (s0 + s1) / 2, f = 0.055;
    return rect(s0 - 0.03, s1 + 0.03, y0 - 0.05, y1 + 0.03, 's-reveal') + rect(s0, s1, y0, y1, 's-frame')
      + rect(s0 + f, m - f / 2, y0 + f, y1 - f, 's-glass') + rect(m + f / 2, s1 - f, y0 + f, y1 - f, 's-glass')
      + rect(s0 - 0.07, s1 + 0.07, y0 - 0.085, y0 - 0.045, 's-board');
  };
  const doorIn = (o, y0) => {
    const { s0, s1 } = o, y1 = y0 + o.height, f = 0.062;
    let d = rect(s0 - 0.03, s1 + 0.03, y0, y1 + 0.03, 's-reveal');
    if (o.glazed) {
      d += rect(s0, s1, y0, y1, 's-frame') + rect(s0 + 0.13, s1 - 0.13, y0 + 0.22, y0 + 0.92, 's-glass') + rect(s0 + 0.13, s1 - 0.13, y0 + 0.99, y1 - 0.13, 's-glass');
    } else {
      d += rect(s0, s1, y0, y1, 's-door') + rect(s0 + f + 0.11, s1 - f - 0.11, y0 + 0.21, y0 + 0.93, 's-panel')
        + rect(s0 + f + 0.11, s1 - f - 0.11, y0 + 1.19, y0 + 1.95, 's-glass')
        + open([[(s0 + s1) / 2, y0 + 1.19], [(s0 + s1) / 2, y0 + 1.95]], 's-muntin') + open([[s0 + f + 0.11, y0 + 1.57], [s1 - f - 0.11, y0 + 1.57]], 's-muntin');
    }
    return d + circle(long ? s0 + 0.13 : s1 - 0.13, y0 + 1.05, 0.035, 's-knob');
  };
  const farSide = long ? 'east' : 'north';
  for (const lv of [eg, og]) {
    for (const o of lv.openings) {
      if (o.side !== farSide) continue;
      const y0 = lv.yFloor + o.sillY;
      s += o.kind === 'window' ? windowIn(o.s0, o.s1, y0, y0 + o.height) : doorIn(o, y0);
    }
  }
  for (const o of roof.gableOpenings) if (!long && o.side === farSide) s += windowIn(o.s0, o.s1, o.absSillY, o.absSillY + o.height);

  // Innenwände jenseits der Schnittebene: quer zum Blick als Fläche, längs zum Blick als Wandkante
  for (const lv of [eg, og]) {
    const far = lv.walls.filter((w) => !w.ext).map((w) => ({ w, ...ca(w) })).filter((q) => q.c0 > cut + EPS)
      .sort((a, b) => b.c0 - a.c0);
    for (const q of far) {
      s += rect(q.a0, q.a1, lv.yFloor, lv.yCeiling, 's-face');
      for (const o of lv.openings.filter((x) => x.wallId === q.w.id && q.a1 - q.a0 > 0.4)) {
        s += rect(o.s0, o.s1, lv.yFloor, lv.yFloor + o.height, 's-door');
      }
    }
  }

  // Schacht des Split-Level-Eingangs: Wandfläche dahinter
  if (pitHit) s += rect(pit.u0, pit.u1, main.sillY, 0, 's-face');

  // ---------------------------------------------------------------- Möbel dahinter und in der Ebene
  const piece = (f, y) => {
    const { c0, c1, a0, a1 } = ca(f), top1 = y + f.h, k = f.kind;
    if (k === 'sofa') {
      // Rückenlehne: an einem Ende (seitlich sichtbar) oder über die ganze Breite (hinter dem Sitz)
      const end = long ? { left: a0, right: a1 }[f.back] : { top: a0, bottom: a1 }[f.back];
      const back = end === undefined ? rect(a0, a1, y + 0.3, top1, 'fabric-back', 0.08)
        : rect(end, end + (end === a0 ? 0.22 : -0.22), y + 0.1, top1, 'fabric-back', 0.08);
      return back + rect(a0, a1, y + 0.08, y + 0.45, 'fabric', 0.08);
    }
    if (k === 'table') return rect(a0 + 0.08, a0 + 0.15, y, top1 - 0.05, 'oak') + rect(a1 - 0.15, a1 - 0.08, y, top1 - 0.05, 'oak') + rect(a0, a1, top1 - 0.06, top1, 'oak', 0.02);
    if (k === 'bed-desk') return rect(a0, a1, y + 0.12, y + 0.34, 'oak', 0.03) + rect(a0 + 0.04, a1 - 0.04, y + 0.34, y + 0.52, 'blanket', 0.07)
      + rect(a0 + 0.06, a0 + 0.12, y, y + 0.12, 'oak') + rect(a1 - 0.12, a1 - 0.06, y, y + 0.12, 'oak');
    if (k === 'wc' || k === 'sink') return rect(a0, a1, y + f.h - 0.16, top1, 'white', 0.06) + rect(a0 + (a1 - a0) * 0.3, a1 - (a1 - a0) * 0.3, y, top1 - 0.16, 'white');
    if (k === 'shower') return open([[a0, y], [a0, top1], [a1, top1], [a1, y]], 'glasswall');
    const kitchen = k.startsWith('kitchen');
    let d = rect(a0, a1, y, top1, kitchen && k !== 'kitchen-tall' ? 'counter' : 'cab');
    if (kitchen && k !== 'kitchen-tall') d += rect(a0, a1, top1 - 0.04, top1, 'oak') + open([[a0 + 0.1, top1 - 0.17], [a1 - 0.1, top1 - 0.17]], 'thin');
    else if (k === 'kitchen-tall') d += open([[a0, y + 0.76], [a1, y + 0.76]], 'thin') + open([[a0, y + 1.42], [a1, y + 1.42]], 'thin');
    else if (k === 'appliance') d += circle((a0 + a1) / 2 - (a1 - a0) / 4, y + 0.4, 0.16, 'white') + circle((a0 + a1) / 2 + (a1 - a0) / 4, y + 0.4, 0.16, 'white');
    else d += open([[(a0 + a1) / 2, y + 0.05], [(a0 + a1) / 2, top1 - 0.05]], 'thin');
    if (k === 'kitchen-hob' && hits(c0, c1)) d += rect(a0 + 0.1, a1 - 0.1, top1, top1 + 0.012, 'hob');
    return d;
  };
  for (const lv of [eg, og]) {
    const list = lv.furniture.filter((f) => ca(f).c1 > cut + EPS).sort((a, b) => ca(b).c0 - ca(a).c0);
    s += `<g class="s-furn">${list.map((f) => piece(f, lv.yFloor)).join('')}</g>`;
  }
  // Maßstabsfigur 1,75 m
  const person = (a) => {
    const x = X(a);
    return `<g class="s-person"><circle cx="${x}" cy="-1.63" r=".115"/><path d="M${r(x - 0.21)} -.9V-1.33Q${r(x - 0.2)} -1.49 ${x} -1.49Q${r(x + 0.2)} -1.49 ${r(x + 0.21)} -1.33V-.9L${r(x + 0.15)} -.86V0H${r(x + 0.02)}V-.72H${r(x - 0.02)}V0H${r(x - 0.15)}V-.86Z"/></g>`;
  };
  s += person(long ? 5.9 : 1.55);

  // ---------------------------------------------------------------- U-Treppe
  const nStraight = st.steps.filter((q) => q.flight === 'right').length;
  const nWinder = st.steps.filter((q) => q.flight === 'winder').length;
  const [pu, pv] = st.spindle.pivot;
  // Lauflänge in Stufen an einem Punkt (wie im Modell), daraus die schräge Untersicht
  const walkPos = (q, u, v) => {
    if (q.flight === 'right') return (v - st.box.v0) / st.treadStraightM;
    if (q.flight === 'left') return nStraight + nWinder + (pv - v) / st.treadStraightM;
    if (Math.hypot(u - pu, v - pv) < 0.03) return q.index - 0.5;
    let a = Math.atan2(v - pv, u - pu);
    if (a < -0.1) a += Math.PI * 2;
    return Math.min(q.index, Math.max(q.index - 1, nStraight + a / (Math.PI / nWinder)));
  };
  const soffit = (q, c, a) => Math.max(0, walkPos(q, ...(long ? [a, c] : [c, a])) * st.riseM - SOFFIT);
  const beyond = [], inPlane = [];
  for (const q of st.steps) {
    const shape = q.poly.map(toCA);
    const far = clipHalf(shape, (p) => p[0] - cut);
    if (far.length > 2) {
      const as = far.map((p) => p[1]), a0 = Math.min(...as), a1 = Math.max(...as);
      const bot = (a) => Math.min(...far.filter((p) => Math.abs(p[1] - a) < 0.01).map((p) => soffit(q, p[0], a)));
      if (a1 - a0 > 0.01) beyond.push({ depth: Math.min(...far.map((p) => p[0])), d: ring(pts([[a0, q.yTop], [a1, q.yTop], [a1, bot(a1)], [a0, bot(a0)]])), top: [[a0, q.yTop], [a1, q.yTop]] });
    }
    const cross = [];
    shape.forEach((p, i) => {
      const n = shape[(i + 1) % shape.length];
      if ((p[0] - cut) * (n[0] - cut) < 0) cross.push(p[1] + ((cut - p[0]) / (n[0] - p[0])) * (n[1] - p[1]));
    });
    if (cross.length > 1) inPlane.push({ q, a0: Math.min(...cross), a1: Math.max(...cross) });
  }
  s += beyond.sort((a, b) => b.depth - a.depth).map((e) => path(e.d, 's-step') + open(e.top, 's-tread')).join('');
  // Stufen vor der Schnittebene gestrichelt: so bleibt der Lauf von EG bis OG lesbar
  for (const q of st.steps) {
    const shape = q.poly.map(toCA);
    if (shape.some((p) => p[0] > cut)) continue;
    const as = shape.map((p) => p[1]);
    s += rect(Math.min(...as), Math.max(...as), q.yTop - st.riseM, q.yTop, 's-removed');
  }
  // Geländer: Handläufe an der Spindel und Austrittspfosten
  const nosing = (n) => (n + 1) * st.riseM;
  if (!long && st.spindle.u0 > cut) {
    s += open([[st.box.v0, nosing(0) + 0.9], [pv, nosing(nStraight) + 0.9]], 's-handrail')
      + open([[pv, nosing(nStraight + nWinder) + 0.9], [st.box.v0, nosing(st.steps.length) + 0.9]], 's-handrail');
  }
  const post = (a, y0, y1) => rect(a - 0.035, a + 0.035, y0, y1, 's-post');
  if (long) {
    if (pv > cut) s += post(pu, nosing(nStraight + nWinder), nosing(nStraight + nWinder) + 0.98);
    for (const q of st.railingSegments) if (q.u0 === q.u1 && hits(q.v0, q.v1)) s += post(q.u0, h.okffOg, h.okffOg + st.railingHeightM);
  } else {
    if (st.spindle.u0 > cut) s += post(pv, 0, nosing(nStraight + nWinder) + 0.98);
    for (const q of st.railingSegments) if (q.v0 === q.v1 && q.u1 > cut) s += post(q.v0 - 0.035, h.okffOg, h.okffOg + st.railingHeightM);
  }
  // Schutzgeländer am Eingangsschacht (Hofseite) und Wandhandlauf am Lauf
  if (pitHit) {
    for (const g of main.railingSegments) {
      if (ca(g).c0 < cut) continue;
      if (g.kind === 'level-guardrail') {
        const n = Math.round((g.u1 - g.u0) / 0.12);
        let bars = '';
        for (let i = 0; i <= n; i++) {
          const a = g.u0 + 0.03 + (i / n) * (g.u1 - g.u0 - 0.06);
          bars += line(pts([[a, 0], [a, g.heightM]]));
        }
        s += path(bars, 's-baluster') + open([[g.u0, g.heightM], [g.u1, g.heightM]], 's-handrail');
      } else {
        s += open([[g.u0 - 0.2, g.y0 + g.heightM], [g.u0, g.y0 + g.heightM], [g.u1, g.y1 + g.heightM], [g.u1 + 0.06, g.y1 + g.heightM]], 's-handrail');
      }
    }
  }

  // ---------------------------------------------------------------- Geschnitten: Decken und Treppen
  const gaps = (list, a0, a1) => {
    const out = [];
    let cur = a0;
    for (const [g0, g1] of list.filter(Boolean).sort((p, q) => p[0] - q[0])) {
      if (g0 > cur + EPS) out.push([cur, g0]);
      cur = Math.max(cur, g1);
    }
    if (a1 > cur + EPS) out.push([cur, a1]);
    return out;
  };
  const holeOf = (q) => { const c = ca(q); return hits(c.c0, c.c1) ? [c.a0, c.a1] : null; };
  const roomsAt = (lv, a0, a1) => lv.rooms.filter((m) => !m.isOpening).flatMap((m) => m.rects.map((q) => {
    const c = ca({ u0: q[0], v0: q[1], u1: q[2], v1: q[3] });
    const [x0, x1] = overlap(a0, a1, c.a0, c.a1);
    return hits(c.c0, c.c1) && x1 > x0 ? { m, x0, x1 } : null;
  })).filter(Boolean);
  const covering = (lv, a0, a1) => roomsAt(lv, a0, a1).map((q) => rect(q.x0, q.x1, lv.yFloor - 0.02, lv.yFloor, TILED.test(q.m.id) ? 's-tiled' : 's-parquet')).join('');
  for (const [a0, a1] of gaps([holeOf(pit)], ...inner)) {
    s += rect(a0, a1, -h.floorSlabEg, -SCREED, 's-slab') + rect(a0, a1, -SCREED, 0, 's-screed') + covering(eg, a0, a1);
  }
  for (const [a0, a1] of gaps([holeOf(og.slabOpening)], ...inner)) {
    s += rect(a0, a1, h.egClear, h.egClear + PLASTER, 's-plaster') + rect(a0, a1, h.egClear + PLASTER, h.okffOg - SCREED, 's-slab')
      + rect(a0, a1, h.okffOg - SCREED, h.okffOg, 's-screed') + covering(og, a0, a1);
  }
  const ceil = h.okffOg + h.ogClear;
  s += rect(...inner, ceil, ceil + PLASTER, 's-plaster') + rect(...inner, ceil + PLASTER, h.eaveWallY - 0.04, 's-slab') + rect(...inner, h.eaveWallY - 0.04, h.eaveWallY, 's-screed');

  // Eingang: Podest und Lauf massiv bis Unterkante Podest, Holztritte
  if (pitHit) {
    const { landing, stair } = main, base = landing.yBottom;
    const outline = [[landing.u0, base], [landing.u0, landing.yTop], [landing.u1, landing.yTop]];
    for (const q of stair.steps) outline.push([q.u0, q.yTop], [q.u1, q.yTop]);
    outline.push([stair.box.u1, 0], [stair.box.u1 + 0.115, 0], [stair.box.u1 + 0.115, base]);
    s += poly(outline, 's-slab') + rect(landing.u0, landing.u1, landing.yTop - 0.02, landing.yTop, 's-tiled');
    for (const q of stair.steps) s += rect(q.u0 - 0.028, q.u1, q.yTop - TREAD, q.yTop, 's-wood');
    s += rect(stair.box.u1 - 0.028, stair.box.u1 + 0.115, -TREAD, 0, 's-wood');
  }
  // U-Treppe in der Ebene: Laufplatte mit schräger Untersicht und Trittstufen
  for (const { q, a0, a1 } of inPlane) {
    const mid = (a0 + a1) / 2, base = (a) => soffit(q, cut, a);
    s += poly([[a0, q.yTop - TREAD], [a1, q.yTop - TREAD], [a1, Math.min(base(a1), q.yTop - TREAD)], [mid, base(mid)], [a0, Math.min(base(a0), q.yTop - TREAD)]], 's-slab')
      + rect(a0 - 0.015, a1 + 0.015, q.yTop - TREAD, q.yTop, 's-wood');
  }

  // ---------------------------------------------------------------- Geschnittene Wände
  const sides = long ? ['south', 'north'] : ['west', 'east'];
  const openingsAt = (side) => [
    ...[eg, og].flatMap((lv) => lv.openings.filter((o) => o.side === side).map((o) => ({ ...o, y0: lv.yFloor + o.sillY }))),
    ...roof.gableOpenings.filter((o) => o.side === side).map((o) => ({ ...o, y0: o.absSillY })),
  ].filter((o) => hits(o.s0, o.s1)).map((o) => ({ ...o, y1: o.y0 + o.height }));

  sides.forEach((side, i) => {
    const out = i === 0 ? 0 : span, dir = i === 0 ? 1 : -1; // Außenfläche und Richtung nach innen
    const at = (t) => out + dir * t;
    const ops = openingsAt(side);
    const wallTop = (t) => (long ? under(cut) : under(at(t)));
    const slice = (y0, y1) => (y1 === null
      ? poly([[at(0), y0], [at(T), y0], [at(T), wallTop(T)], [at(0), wallTop(0)]], 's-wall')
      : rect(at(0), at(T), y0, y1, 's-wall'));
    let y = footing[i];
    for (const o of ops.sort((a, b) => a.y0 - b.y0)) {
      s += slice(y, o.y0);
      y = o.y1;
    }
    s += slice(y, null);
    // Öffnungen im Schnitt: Gewände aus Sandstein, Rahmen, Glas bzw. Türblatt
    const proud = side === 'east' ? 0.055 : 0.019;
    for (const o of ops) {
      const lintel = o.kind === 'window' ? 0.14 : 0.18;
      s += rect(at(0), at(T), o.y0, o.y1, 's-gap');
      s += rect(at(-0.016), at(0.16), o.y1, o.y1 + lintel, 's-stone');
      if (o.kind === 'window') {
        s += rect(at(-proud), at(0.2), o.y0 - 0.09, o.y0, 's-stone')
          + rect(at(0.2), at(0.275), o.y1 - 0.1, o.y1, 's-frame') + rect(at(0.2), at(0.275), o.y0, o.y0 + 0.12, 's-frame')
          + rect(at(0.213), at(0.239), o.y0 + 0.12, o.y1 - 0.1, 's-glass')
          + rect(at(0.2), at(T + 0.02), o.y0 - 0.02, o.y0 + 0.02, 's-board');
      } else {
        s += rect(at(0.232), at(0.31), o.y1 - 0.075, o.y1, 's-door') + rect(at(0.262), at(0.31), o.y0, o.y1 - 0.075, 's-door')
          + rect(at(0), at(T), o.y0 - (o.sillY < 0 ? 0.14 : 0.05), o.y0, 's-stone');
      }
    }
    // Sockelgesims unter OKFF EG
    if (!ops.some((o) => o.y0 < -0.1)) s += rect(at(-0.026), at(0), -0.08, 0, 's-stone');
  });

  // Geschnittene Innenwände
  for (const lv of [eg, og]) {
    for (const w of lv.walls.filter((x) => !x.ext)) {
      const q = ca(w);
      if (!hits(q.c0, q.c1)) continue;
      const door = lv.openings.find((o) => o.wallId === w.id && q.a1 - q.a0 < 0.4 && hits(o.s0, o.s1));
      s += rect(q.a0, q.a1, lv.yFloor + (door?.height || 0), lv.yCeiling, 's-wall');
    }
  }

  // ---------------------------------------------------------------- Dachaufbau
  const tile = 0.075 / cos, deck = 0.105 / cos;
  if (long) {
    const u = under(cut), o = top(cut);
    s += hatched(ring(pts([[0, u], [L, u], [L, o], [0, o]])), 's-wool', 'wool')
      + rect(T, L - T, u, u + PLASTER / cos, 's-plaster') + rect(0, L, o - deck, o - tile, 's-wood') + rect(0, L, o - tile, o, 's-tile');
    s += poly([[0, u], [L, u], [L, o], [0, o]], 's-outline') + open([[0, o], [0, h.ridgeTopY], [L, h.ridgeTopY], [L, o]], 's-removed');
  } else {
    const hof = W + roof.overhangEast, mid = W / 2;
    const band = (list, lo, hi, cls) => poly([...list.map((v) => [v, lo(v)]), ...[...list].reverse().map((v) => [v, hi(v)])], cls);
    // Dämmebene zwischen den Außenwänden, im Überstand nur Sparren und Schalung
    const body = [0, mid, W];
    s += hatched(ring(pts([[0, under(0)], [mid, under(mid)], [W, under(W)], [W, top(W) - deck], [mid, top(mid) - deck], [GUTTER_W, top(GUTTER_W) - deck], [GUTTER_W, h.eaveWallY + 0.1], [0, h.eaveWallY + 0.1]])), 's-wool', 'wool');
    s += band([T, mid, W - T], under, (v) => under(v) + PLASTER / cos, 's-plaster');
    s += band([W, hof], under, (v) => under(v) + RAFTER, 's-rafter') + band([W, hof], (v) => under(v) + RAFTER, (v) => top(v) - tile, 's-wood');
    s += band([GUTTER_W, mid, W], (v) => top(v) - deck, (v) => top(v) - tile, 's-wood');
    s += band([GUTTER_W, mid, hof], (v) => top(v) - tile, top, 's-tile');
    s += open([[hof, under(hof)], [hof, top(hof) - tile]], 's-fascia');
    s += open([...body.map((v) => [v, under(v)]), [hof, under(hof)]], 's-outline');
    // Grenzwand: Attika mit Zinkabdeckung, dahinter die innenliegende Kastenrinne
    s += rect(0, ATTIKA_W, h.eaveWallY, h.eaveBoundaryTopY - 0.02, 's-wall');
    s += poly([[0, h.eaveBoundaryTopY - 0.02], [ATTIKA_W + 0.025, h.eaveBoundaryTopY - 0.02], [ATTIKA_W + 0.025, h.eaveBoundaryTopY - 0.008], [0, h.eaveBoundaryTopY]], 's-zinc');
    s += open([[ATTIKA_W, h.eaveBoundaryTopY - 0.02], [ATTIKA_W, h.eaveWallY + 0.1], [GUTTER_W, h.eaveWallY + 0.1], [GUTTER_W - 0.07, top(GUTTER_W) - tile]], 's-zincline');
    // Vorgehängte Rinne am Hof, Fallrohr in der Ansicht
    const gz = hof + 0.035, gutter = top(hof) - 0.05;
    s += path(`M${r(gz - GUTTER_R)} ${Y(gutter)}A${GUTTER_R} ${GUTTER_R} 0 0 0 ${r(gz + GUTTER_R)} ${Y(gutter)}`, 's-zincline');
    if (cut < L - 0.36) s += open([[gz, gutter - GUTTER_R], [gz, gutter - 0.14], [W + 0.062, gutter - 0.48], [W + 0.062, gy(W + 0.1) + 0.1], [W + 0.18, gy(W + 0.18) + 0.04]], 's-pipe');
    s += circle(mid, h.ridgeTopY + roof.ridgeCapLift, roof.ridgeCapRadius, 's-tile');
    // Grundstücksgrenze an der bündigen Grenzwand
    s += open([[-0.02, gy(0) - 0.5], [-0.02, h.eaveBoundaryTopY + 0.55]], 's-boundary');
  }

  // Geländelinie (außerhalb kräftig, unter dem Haus als gestrichelter Bestand)
  const outside = (a0, a1) => [[a0, gy(a0)], ...earth.filter(([a]) => a > a0 && a < a1), [a1, gy(a1)]];
  s += open(outside(-reach, -0.026), 's-ground') + open(outside(span + 0.026, span + reach), 's-ground') + open(outside(0, span), 's-ground hidden-ground');

  // ---------------------------------------------------------------- Maße, Höhen, Namen (px)
  const x0 = long ? -0.45 : -0.3;
  const x1 = long ? L + 0.45 : W + roof.overhangEast + 0.2;
  const yTopDraw = h.ridgeCapTopY + 0.15;
  const extent = [x0, -yTopDraw, x1, -(bottom - 0.1)];
  const margins = (w) => (w < 600 ? [48, 48, 18, 62] : long ? [110, 160, 22, 86] : [160, 184, 22, 86]);

  function anno(v) {
    const narrow = v.w < 600;
    const out = { svg: '', boxes: [] };
    const S = (x, y) => [(x - v.vx) * v.ppm, (-y - v.vy) * v.ppm];
    const P = (a, y) => S(long ? L - a : a, y);
    const f = (n) => n.toFixed(1);
    const text = (x, y, t, cls) => { out.svg += `<text class="${cls}" x="${f(x)}" y="${f(y)}">${t}</text>`; };
    // toFixed wie im Hinweistext und in spec.js (Traufe UK 5,585 → 5,58)
    const signed = (n) => (Math.abs(n) < 0.005 ? '±0,00' : `${n > 0 ? '+' : '−'}${Math.abs(n).toFixed(2).replace('.', ',')}`);
    // Höhenkoten: Dreieck auf der Ebene, Wert daneben; liegt die nächsthöhere Kote zu nah, unter der Linie
    const levels = (side, list, under0 = false) => {
      // rechts im Querschnitt stehen erst die Maßketten, sonst reicht der Abstand hinter das Gelände
      const beyondEarth = Math.max(10, (reach - (side < 0 ? (long ? 0.45 : 0.3) : long ? 0.45 : 0.65)) * v.ppm + 6);
      const x = S(side < 0 ? x0 : x1, 0)[0] + side * (narrow ? 1 : side > 0 && !long ? 62 : beyondEarth);
      const sorted = [...list].sort((a, b) => a[0] - b[0]);
      sorted.forEach(([y, label, from = side < 0 ? (long ? L : 0) : (long ? 0 : W)], i) => {
        const [px, py] = P(from, y);
        const flip = under0 || (i + 1 < sorted.length && (sorted[i + 1][0] - y) * v.ppm < 16);
        out.svg += `<path class="s-lvl" d="M${f(px)} ${f(py)}H${f(x + side * 4)}"/><path class="s-mark" d="M${f(x)} ${f(py)}l-4 ${flip ? 6.5 : -6.5}h8z"/>`;
        text(x + side * (narrow ? 6 : 7), py + (flip ? 9 : -7), `${signed(y)}${label && !narrow ? `<tspan class="s-note" dx="5">${label}</tspan>` : ''}`, `dim-t ${side < 0 ? 's-end' : 's-start'}`);
      });
    };
    const chain = (x, ys, off) => {
      for (let i = 1; i < ys.length; i++) dimension([x, S(0, ys[i - 1])[1]], [x, S(0, ys[i])[1]], off, fmt(ys[i] - ys[i - 1]), out);
    };
    const heights = [0, h.egClear, h.okffOg, ceil, h.eaveWallY, h.ridgeTopY];
    const baseLevels = [[0, 'OKFF EG'], [h.okffOg, 'OKFF OG'], [h.eaveWallY, 'Wand-Traufe'], [h.ridgeTopY, 'First']];
    if (long) {
      levels(1, pitHit ? [[main.sillY, 'Eingang'], ...baseLevels] : baseLevels);
      if (!narrow) {
        const x = S(x0, 0)[0] - 30;
        chain(x, heights, -1);
        chain(x - 28, [0, h.ridgeTopY], -1);
      }
      levels(-1, [[gy(L + 0.3), 'Gelände']], true);
    } else {
      levels(-1, narrow ? [[0], [h.okffOg], [h.eaveWallY], [h.ridgeTopY]]
        : [...baseLevels, [h.eaveBoundaryTopY, 'Attika'], [gy(-0.3), 'Gelände']]);
      if (!narrow) {
        const x = S(x1, 0)[0] + 14;
        chain(x, heights, 1);
        chain(x + 28, [0, h.ridgeTopY], 1);
      }
      const hofEave = [h.eaveHofUnderY, 'Traufe UK', W + roof.overhangEast];
      levels(1, narrow ? [hofEave] : [hofEave, [gy(W + 0.3), 'Gelände']]);
    }

    // Waagerechte Kette unter der Zeichnung
    const yb = S(0, bottom - 0.1)[1] + (narrow ? 4 : 8);
    const row = (cuts, dy) => {
      const list = cuts.map((a) => [P(a, 0)[0], a]).sort((p, q) => p[0] - q[0]);
      for (let i = 1; i < list.length; i++) dimension([list[i - 1][0], yb + dy], [list[i][0], yb + dy], 1, fmt(Math.abs(list[i][1] - list[i - 1][1])), out);
    };
    if (long) {
      if (!narrow) row([0, T, main.landing.u1, main.stair.box.u1, st.box.u0, L - T, L], 0);
      row([0, L], narrow ? 0 : 24);
    } else {
      if (!narrow) row([0, T, st.box.v0, W - T, W, W + roof.overhangEast], 0);
      row(narrow ? [0, W, W + roof.overhangEast] : [0, W], narrow ? 0 : 24);
    }

    // Dachneigung am Traufpunkt
    if (!long) {
      const [ex, ey] = P(T, under(T)), len = Math.min(56, 1.1 * v.ppm);
      out.svg += `<path class="s-lvl" d="M${f(ex)} ${f(ey)}h${f(len)}"/><path class="s-angle" d="M${f(ex + len * 0.8)} ${f(ey)}A${f(len * 0.8)} ${f(len * 0.8)} 0 0 0 ${f(ex + len * 0.8 * cos)} ${f(ey - len * 0.8 * Math.sin(roof.pitchRad))}"/>`;
      text(ex + len + 12, ey - len * 0.27, `${roof.pitchDeg}°`, 'room-t');
    }

    const cm = (m) => (m * 100).toFixed(1).replace('.', ',');
    const name = (a, y, full, short, cls = 'room-t') => {
      const [x, py] = P(a, y);
      // am Telefon etwas tiefer, sonst stoßen die Namen an die Decke
      text(x, py + (narrow && cls === 'room-t' && full !== 'Dachraum' ? 3.5 : 0), narrow ? short : full, cls);
    };
    if (long) {
      name(1.8, 5.43, 'Zimmer', 'Zimmer');
      name(5.9, 5.43, 'Wohnen · Essen · Küche', 'Wohnen');
      name(9.4, 5.43, 'Treppenloch', '');
      name(v.w < 600 ? 5.7 : 5.3, 2.45, 'Offener Bereich', 'Offener Bereich');
      name(v.w < 600 ? 1.65 : 2.35, 2.45, 'Diele', 'Diele');
      name(5.5, (h.eaveWallY + under(cut)) / 2, 'Dachraum', 'Dachraum');
      if (pitHit) {
        name(1.0, -0.82, 'Split-Level', '', 'stair-t');
        name(1.0, -1.08, 'Eingang', 'Eingang', 'stair-t');
        const [x, y] = P(3.6, -0.62);
        if (!narrow) text(x, y, `${main.stair.risers} Stg. ${cm(main.stair.riseM)}/${cm(main.stair.treadM)}`, 'stair-t s-end');
      }
      if (!narrow) {
        name(9.9, 1.95, 'U-Treppe', '', 'stair-t');
        name(9.9, 1.68, `${st.risers} Stg.`, '', 'stair-t');
      }
    } else {
      name(2.2, 5.43, 'Wohnen · Essen · Küche', 'Wohnen');
      name(3.3, 2.45, 'Offener Bereich', 'Offener Bereich');
      name(W / 2, 7.72, 'Dachraum', 'Dachraum');
      if (!narrow) {
        name(3.72, 0.8, 'U-Treppe', '', 'stair-t');
        name(3.72, 0.52, `${st.risers} Stg.`, '', 'stair-t');
        name(3.72, 0.24, `${cm(st.riseM)}/${Math.round(st.treadMeanM * 100)}`, '', 'stair-t');
      }
    }

    // Blickrichtung: was links und rechts liegt
    const [lx, rx] = [S(x0, 0)[0], S(x1, 0)[0]];
    const yn = yb + (narrow ? 20 : 46);
    text(narrow ? 8 : lx, yn, long ? 'GARTEN' : narrow ? 'GRENZE' : 'GRENZE 215/3', 'side-t s-start');
    text(narrow ? v.w - 8 : rx, yn, long ? 'DAUTENGASSE' : 'HOF · KANAL', 'side-t s-end');
    const id = long ? 'B–B' : 'A–A';
    const view = long ? 'Blick zum Hof' : 'Blick zum Garten';
    text(8, v.h - 11, narrow ? `Schnitt ${id} · ${view} · Maße in m` : `Schnitt ${id} · ${long ? 'durch Haustür und Treppen' : 'durch die U-Treppe'}, ${view} · Maße und Höhen in m`, 'area-t s-start');
    return out.svg;
  }

  return { body: s, extent, margins, anno };
}
