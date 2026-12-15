// Grundrisse EG/OG aus HOUSE_SPEC: Böden je Raum, Treppen, Möbel, Wände (Poché), Fenster, Türen,
// Leitungen, Maßketten und Raumnamen. Gezeichnet in Planmaßen (u rechts = Garten, v unten = Hof),
// die Dautengasse liegt also links wie in den Plänen; im Hochformat dreht die Ansicht das Ganze,
// dann liegt sie unten.
import './house.css';
import { HOUSE_SPEC as spec } from '../../house/spec.js';
import { splitWallSegments } from '../../house/dimensions.js';
import { designServices } from '../../house/services.js';
import { line, ring, path } from './site-art.js';
import { dimension, fmt } from './dims.js';

const { length: L, width: W, wallExt: T } = spec.footprint;
const box = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
const rect = (u0, v0, u1, v1, cls, r = 0) => `<rect class="${cls}" x="${+u0.toFixed(3)}" y="${+v0.toFixed(3)}" width="${+(u1 - u0).toFixed(3)}" height="${+(v1 - v0).toFixed(3)}"${r ? ` rx="${r}"` : ''}/>`;
const circle = (u, v, r, cls) => `<circle class="${cls}" cx="${+u.toFixed(3)}" cy="${+v.toFixed(3)}" r="${r}"/>`;
const oval = (u, v, rx, ry, cls) => `<ellipse class="${cls}" cx="${+u.toFixed(3)}" cy="${+v.toFixed(3)}" rx="${+rx.toFixed(3)}" ry="${+ry.toFixed(3)}"/>`;

export const yFloor = (level) => spec.levels[level].yFloor;
// Ausschnitt in Planmetern (Hauslokal); im EG ragt die Hoftreppe heraus (tight: ohne sie)
export const extent = (level, tight) => [-L / 2, L / 2, -W / 2, W / 2 + (level === 'eg' && !tight ? spec.entrance.side.landing.depthM : 0)];
// Platz für Maßketten und Lagebezeichnungen in px: links, rechts, oben, unten am Bildschirm
export const margins = (w, turned) => (w >= 600 ? (turned ? [84, 66, 92, 88] : [84, 72, 84, 66]) : turned ? [28, 4, 30, 50] : [62, 14, 54, 32]);

const FLOORS = { eg_hwr: 'screed', eg_eingang: 'stonefloor', eg_wc: 'tile', og_bad: 'tile', og_wc: 'tile' };
const NAMES = { eg_hwr: ['HWR / Technik', 'HWR'], eg_eingang: ['Eingang', 'Eingang'], eg_diele: ['Diele', 'Diele'],
  eg_halle: ['Offener Bereich', 'Offen'], og_wohnen: ['Wohnen · Essen · Küche', 'Wohnen'], og_treppe: ['Treppenloch', ''],
  eg_treppe: ['Treppe', ''] };

const DEFS = `<defs>
<pattern id="pl-plank" width="2.4" height=".72" patternUnits="userSpaceOnUse"><path class="plank" d="M0 0H2.4M0 .18H2.4M0 .36H2.4M0 .54H2.4M.5 0V.18M1.7 .18V.36M.95 .36V.54M2.1 .54V.72"/></pattern>
<pattern id="pl-tile" width=".3" height=".3" patternUnits="userSpaceOnUse"><path class="grout" d="M0 0H.3M0 0V.3"/></pattern>
<pattern id="pl-slab" width=".45" height=".45" patternUnits="userSpaceOnUse"><path class="grout" d="M0 0H.45M0 0V.45"/></pattern>
<pattern id="pl-screed" width=".4" height=".4" patternUnits="userSpaceOnUse"><path class="screed-dot" d="M.06.07h.012M.25.14h.012M.14.29h.012M.33.34h.012"/></pattern>
</defs>`;
const TEXTURE = { wood: 'pl-plank', tile: 'pl-tile', stonefloor: 'pl-slab', screed: 'pl-screed' };

// ---------------------------------------------------------------- Möbel
function furniture(f, rooms) {
  const { u0: a, v0: b, u1: c, v1: d, kind } = f;
  const mu = (a + c) / 2, mv = (b + d) / 2, du = c - a, dv = d - b;
  // Rückseite: die Kante, die am nächsten an der Raumwand steht
  const room = rooms.flatMap((r) => r.rects).find(([x0, y0, x1, y1]) => mu >= x0 && mu <= x1 && mv >= y0 && mv <= y1);
  const gaps = room ? [['left', a - room[0]], ['right', room[2] - c], ['top', b - room[1]], ['bottom', room[3] - d]] : [['left', 0]];
  const back = f.back || gaps.sort((p, q) => p[1] - q[1])[0][0];
  // Streifen der Tiefe t entlang einer Seite
  const strip = (side, t, pad = 0) => (side === 'left' ? [a + pad, b + pad, a + pad + t, d - pad]
    : side === 'right' ? [c - pad - t, b + pad, c - pad, d - pad]
      : side === 'top' ? [a + pad, b + pad, c - pad, b + pad + t] : [a + pad, d - pad - t, c - pad, d - pad]);
  const front = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }[back];
  const horizontal = back === 'left' || back === 'right'; // Tiefe liegt entlang u
  let s = rect(a + 0.05, b + 0.06, c + 0.05, d + 0.06, 'drop', 0.05);
  if (kind === 'wc') {
    const tank = strip(back, 0.18);
    const [cu, cv] = { left: [a + 0.18 + (du - 0.18) / 2, mv], right: [c - 0.18 - (du - 0.18) / 2, mv], top: [mu, b + 0.18 + (dv - 0.18) / 2], bottom: [mu, d - 0.18 - (dv - 0.18) / 2] }[back];
    const rx = horizontal ? (du - 0.18) / 2 : du * 0.3, ry = horizontal ? dv * 0.33 : (dv - 0.18) / 2;
    s = rect(...tank, 'white', 0.04) + oval(cu, cv, rx, ry, 'white') + oval(cu, cv, rx * 0.66, ry * 0.66, 'basin');
  } else if (kind === 'sink') {
    const tap = strip(back, 0.001, 0.07);
    s += rect(a, b, c, d, 'white', 0.05) + oval(mu, mv, du * 0.34, dv * 0.34, 'basin') + circle((tap[0] + tap[2]) / 2, (tap[1] + tap[3]) / 2, 0.025, 'tap');
  } else if (kind === 'shower') {
    s = rect(a, b, c, d, 'white') + path(line([[a, b], [c, d]]) + line([[a, d], [c, b]]), 'thin') + circle(mu, mv, 0.06, 'basin')
      + path(line([[a, d], [c, d]]) + line([[a, b], [a, d]]), 'glasswall');
  } else if (kind === 'appliance') {
    s += rect(a, b, c, d, 'cab');
    for (const [x0, x1] of [[a, mu], [mu, c]]) {
      const r = Math.min(x1 - x0, dv) * 0.34;
      s += rect(x0 + 0.02, b + 0.02, x1 - 0.02, d - 0.02, 'white', 0.04) + circle((x0 + x1) / 2, mv + 0.03, r, 'basin') + circle((x0 + x1) / 2, mv + 0.03, r * 0.6, 'thin');
    }
  } else if (kind === 'sofa') {
    s += rect(a, b, c, d, 'fabric', 0.09) + rect(...strip(back, 0.2, 0.02), 'fabric-back', 0.07);
    const long = du >= dv ? du : dv, n = Math.max(1, Math.round(long / 0.8));
    let seams = '';
    for (let i = 1; i < n; i++) {
      const t = i / n;
      seams += du >= dv ? line([[a + du * t, b + (back === 'top' ? 0.22 : 0.05)], [a + du * t, d - (back === 'bottom' ? 0.22 : 0.05)]])
        : line([[a + (back === 'left' ? 0.22 : 0.05), b + dv * t], [c - (back === 'right' ? 0.22 : 0.05), b + dv * t]]);
    }
    s += path(seams, 'thin');
  } else if (kind === 'table') {
    s += rect(a, b, c, d, 'oak', 0.08) + rect(a + 0.09, b + 0.09, c - 0.09, d - 0.09, 'thin', 0.05);
  } else if (kind === 'bed-desk') {
    s += rect(a, b, c, d, 'oak', 0.05) + rect(a + 0.05, b + 0.05, c - 0.05, d - 0.05, 'linen', 0.05)
      + rect(a + 0.1, b + 0.12, a + 0.48, d - 0.12, 'white', 0.12) + rect(a + 0.62, b + 0.05, c - 0.05, d - 0.05, 'blanket', 0.04);
  } else if (kind.startsWith('kitchen')) {
    s += rect(a, b, c, d, kind === 'kitchen-tall' ? 'cab' : 'counter') + path(line(box(...strip(front, 0.06)).slice(0, 2)), 'thin');
    if (kind === 'kitchen-tall') s += path(line([[a, b], [c, d]]) + line([[a, d], [c, b]]), 'thin');
    if (kind === 'kitchen-sink') s += rect(a + 0.14, b + 0.1, c - 0.12, mv + 0.1, 'basin', 0.08) + rect(a + 0.18, mv + 0.16, c - 0.16, d - 0.08, 'thin', 0.04) + circle(a + 0.08, b + 0.3, 0.03, 'tap');
    if (kind === 'kitchen-hob') {
      s += rect(a + 0.1, b + 0.1, c - 0.1, d - 0.1, 'hob', 0.04);
      for (const [x, y, r] of [[0.32, 0.3, 0.11], [0.68, 0.3, 0.08], [0.32, 0.7, 0.08], [0.68, 0.7, 0.11]]) s += circle(a + du * x, b + dv * y, r, 'burner');
    }
  } else if (kind === 'shelf') {
    s += rect(a, b, c, d, 'cab');
    let div = '';
    const n = Math.max(2, Math.round(du / 0.55));
    for (let i = 1; i < n; i++) div += line([[a + du * i / n, b], [a + du * i / n, d]]);
    s += path(div + line([[a, mv], [c, mv]]), 'thin');
  } else {
    s += rect(a, b, c, d, 'cab') + path(line(box(...strip(front, 0.07)).slice(0, 2)) + line([[mu, b + 0.04], [mu, d - 0.04]]), 'thin');
  }
  return s;
}

// ---------------------------------------------------------------- Treppen
const arrowPath = (pts) => {
  const [a, b] = pts.slice(-2), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const x = (b[0] - a[0]) / l, y = (b[1] - a[1]) / l;
  return line(pts) + line([[b[0] - x * 0.17 - y * 0.1, b[1] - y * 0.17 + x * 0.1], b, [b[0] - x * 0.17 + y * 0.1, b[1] - y * 0.17 - x * 0.1]]);
};
const walk = (pts) => path(arrowPath(pts), 'walk') + circle(...pts[0], 0.05, 'walk-start');
const rails = (list) => path(list.map((r) => line([[r.u0, r.v0], [r.u1, r.v1]])).join(''), 'rail-case') + path(list.map((r) => line([[r.u0, r.v0], [r.u1, r.v1]])).join(''), 'rail');

function stairs(level) {
  const st = spec.stairs;
  let s = '';
  if (level === 'og') {
    const o = st.slabOpening;
    s += rect(o.u0, o.v0, o.u1, o.v1, 'void');
  }
  for (const step of st.steps) s += path(ring(step.poly), level === 'eg' && step.index > 4 ? 'tread above' : level === 'og' ? 'tread below' : 'tread');
  if (level === 'eg') {
    // Schnittlinie im Antrittslauf (etwa 1 m über dem Boden)
    const cut = st.steps[4].poly, v = cut[0][1];
    s += path(line([[cut[0][0] - 0.06, v + 0.22], [cut[1][0] + 0.06, v - 0.08]]) + line([[cut[0][0] - 0.06, v + 0.34], [cut[1][0] + 0.06, v + 0.04]]), 'cut');
    s += walk(st.walkLine) + path(line([[st.box.u0, st.box.v0], [st.box.u0, st.box.v1]]), 'thin');
    const m = spec.entrance.main;
    s += rect(m.landing.u0, m.landing.v0, m.landing.u1, m.landing.v1, 'landing');
    for (const q of m.stair.steps) s += path(ring(q.poly), 'tread');
    s += walk(m.stair.walkLine) + rails(m.railingSegments);
  } else {
    s += walk([...st.walkLine].reverse()) + rails(st.railingSegments);
  }
  return s;
}

function outdoors() {
  const { side, garden } = spec.entrance;
  let s = '';
  for (const q of [side.stair.bottomPad, ...side.stair.steps, side.landing]) s += rect(q.u0, q.v0, q.u1, q.v1, 'stone');
  for (const q of garden.steps) s += rect(q.u0, q.v0, q.u1, q.v1, 'stone');
  const y = side.landing.v0 + side.landing.depthM / 2;
  s += walk([[side.stair.box.u0 + 0.12, y], [side.stair.box.u1 + 0.15, y]]);
  return s + rails(side.railingSegments);
}

// ---------------------------------------------------------------- Wände und Öffnungen
const OUT = { west: [0, -1], east: [0, 1], south: [-1, 0], north: [1, 0] };

// Koordinaten entlang der Wand (s) und quer zur Wand (t, ab Außenfläche nach innen)
function frameOf(w, side) {
  const along = w.axis === 'u';
  const n = side ? OUT[side] : along ? [0, -1] : [-1, 0];
  const face = along ? (n[1] < 0 ? w.v0 : w.v1) : (n[0] < 0 ? w.u0 : w.u1);
  const depth = along ? w.v1 - w.v0 : w.u1 - w.u0;
  const pt = (s, t) => (along ? [s, face - n[1] * t] : [face - n[0] * t, s]);
  const quad = (s0, s1, t0, t1, cls) => path(ring([pt(s0, t0), pt(s1, t0), pt(s1, t1), pt(s0, t1)]), cls);
  return { along, depth, pt, quad };
}

function windowArt(w, o) {
  const F = frameOf(w, o.side);
  const { s0, s1 } = o;
  let s = F.quad(s0, s1, 0, F.depth, 'open');
  s += F.quad(s0 - 0.05, s1 + 0.05, -0.07, 0.03, 'sill');
  // Sandsteingewände an beiden Laibungen
  s += F.quad(s0, s0 + 0.07, 0, 0.13, 'jamb') + F.quad(s1 - 0.07, s1, 0, 0.13, 'jamb');
  s += F.quad(s0 + 0.07, s1 - 0.07, 0.1, 0.17, 'frame');
  s += path(line([F.pt(s0 + 0.07, 0.135), F.pt(s1 - 0.07, 0.135)]) + line([F.pt((s0 + s1) / 2, 0.1), F.pt((s0 + s1) / 2, 0.17)]), 'pane');
  return s + path(line([F.pt(s0, F.depth), F.pt(s1, F.depth)]), 'thin');
}

// Anschlag wie in den Plänen: Band am Ende bei „…right“, Aufschlag nach innen
function doorArt(w, o) {
  const F = frameOf(w, o.side);
  const { s0, s1 } = o, r = s1 - s0;
  const atEnd = !!o.swing?.endsWith('right');
  const sign = o.swing?.startsWith('in-neg') || o.side === 'east' || o.side === 'north' ? -1 : 1;
  const mid = F.along ? (w.v0 + w.v1) / 2 : (w.u0 + w.u1) / 2;
  const project = (a, c) => (F.along ? [(atEnd ? s1 : s0) + a, mid + c] : [mid + c, (atEnd ? s1 : s0) + a]);
  const dir = atEnd ? -1 : 1;
  const arc = Array.from({ length: 19 }, (_, i) => project(dir * r * Math.cos((i * Math.PI) / 36), sign * r * Math.sin((i * Math.PI) / 36)));
  let s = F.quad(s0, s1, 0, F.depth, o.side ? 'sill-door' : 'open');
  s += path(line(arc), 'swing');
  s += path(ring([project(0, 0), project(0, sign * r), project(dir * 0.045, sign * r), project(dir * 0.045, 0)]), 'leaf');
  if (o.glazed) s += path(line([project(dir * 0.022, sign * 0.12), project(dir * 0.022, sign * (r - 0.12))]), 'pane');
  return s;
}

function walls(level) {
  const lv = spec.levels[level];
  let solid = '', open = '';
  for (const w of lv.walls) {
    const parts = splitWallSegments(w, lv.openings);
    for (const [a, b, c, d] of parts.solid) solid += ring(box(a, b, c, d));
    for (const o of parts.openings) open += o.kind === 'window' ? windowArt(w, o) : doorArt(w, o);
  }
  return open + path(solid, 'wall');
}

// ---------------------------------------------------------------- Leitungen
function services(level, design, layers) {
  let s = '';
  for (const r of design.routes) {
    if (!layers[r.system] || !(r.level === level || (level === 'eg' && r.level === 'site'))) continue;
    const pts = r.points.map(([u, v]) => [u, v]).filter((p, i, all) => !i || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]);
    const [u, v] = pts.at(-1);
    if (pts.length > 1) s += path(line(pts), 'svc-case') + path(line(pts), `svc ${r.system}`);
    if (r.mark === 'outlet') s += circle(u, v, 0.06, `svc-end ${r.system}`);
    else if (r.mark === 'riser') s += circle(u, v, 0.1, `svc-end ${r.system}`) + circle(u, v, 0.035, `svc-dot ${r.system}`);
  }
  return s;
}

let designCache = null;
function design(c) {
  if (designCache?.placement === c.placement) return designCache.d;
  const parcel = c.cfg.boundaries.find((b) => b.name === 'Flurstück 214').points
    .map(([x, , z]) => { const [a, b] = c.placement.transform.toLocalXZ(x, z); return [a + L / 2, b + W / 2]; });
  designCache = { placement: c.placement, d: designServices(spec, parcel) };
  return designCache.d;
}

// ---------------------------------------------------------------- Zusammenbau
export function floorMarkup(c) {
  const { level, layers, placement } = c;
  const lv = spec.levels[level];
  let s = `<g class="pl-floor" transform="translate(${-L / 2} ${-W / 2})">${DEFS}`;
  s += rect(0.04, 0.1, L + 0.16, W + 0.22, 'house-shadow');
  const floor = (q, kind) => rect(...q, `floor ${kind}`) + `<g fill="url(#${TEXTURE[kind]})">${rect(...q, 'tex')}</g>`;
  s += floor([T, T, L - T, W - T], 'wood');
  for (const room of lv.rooms) {
    const kind = FLOORS[room.id];
    if (!kind) continue;
    for (const q of room.rects) s += floor(q, kind);
  }
  if (level === 'eg') s += outdoors();
  s += stairs(level);
  if (layers.furniture) s += lv.furniture.map((f) => furniture(f, lv.rooms)).join('');
  s += walls(level);
  if (layers.water || layers.power) s += services(level, design(c), layers);
  return `${s}</g>`;
}

// Teile der Strecke a → b, die keinen Beschriftungskasten berühren
function gaps(a, b, boxes) {
  const d = [b[0] - a[0], b[1] - a[1]];
  const cut = [];
  for (const [x, y, w, h] of boxes) {
    let t0 = 0, t1 = 1;
    for (const [p, q] of [[-d[0], a[0] - x + 3], [d[0], x + w + 3 - a[0]], [-d[1], a[1] - y + 2], [d[1], y + h + 2 - a[1]]]) {
      if (p === 0) { if (q < 0) t1 = -1; } else if (p < 0) t0 = Math.max(t0, q / p); else t1 = Math.min(t1, q / p);
    }
    if (t1 > t0) cut.push([t0, t1]);
  }
  const at = (t) => [a[0] + d[0] * t, a[1] + d[1] * t];
  let out = '', from = 0;
  for (const [t0, t1] of [...cut.sort((p, q) => p[0] - q[0]), [1, 1]]) {
    if (t0 > from) out += line([at(from), at(t0)]);
    from = Math.max(from, t1);
  }
  return out;
}

const FURNITURE = { 'WM / TR': 'WM · TR', Technik: 'Technik', Garderobe: 'Garderobe', G: 'G', Schrank: 'Schrank',
  Stauraum: 'Stauraum', 'Kühlschr.': 'KS', Backofen: 'BO', 'Spülmasch.': 'GS', Esstisch: 'Essen' };

export function floorAnno(c) {
  const { level, layers, screen, cam, w, h, placement, rot } = c;
  const lv = spec.levels[level];
  const ppm = 1 / cam.mpp;
  const narrow = w < 600, detail = ppm > (narrow ? 48 : 34);
  const at = (u, v) => screen(u - L / 2, v - W / 2);
  // Breite und Höhe eines Rechtecks [u0, v0, u1, v1] am Bildschirm in px
  const size = (u0, v0, u1, v1) => (rot ? [(v1 - v0) * ppm, (u1 - u0) * ppm] : [(u1 - u0) * ppm, (v1 - v0) * ppm]);
  // Richtung einer Hausseite am Bildschirm
  const dir = (du, dv) => { const a = at(0, 0), b = at(du, dv); return [(b[0] - a[0]) / ppm, (b[1] - a[1]) / ppm]; };
  const out = { svg: '', boxes: [] };
  const text = (x, y, t, cls, deg = 0, px = 6) => {
    out.svg += `<text class="${cls}" x="${x.toFixed(1)}" y="${y.toFixed(1)}"${deg ? ` transform="rotate(${deg} ${x.toFixed(1)} ${y.toFixed(1)})"` : ''}>${t}</text>`;
    const tw = t.length * px;
    out.boxes.push(deg ? [x - 7, y - tw / 2, 14, tw] : [x - tw / 2, y - 7, tw, 14]);
  };

  if (layers.labels) {
    for (const room of lv.rooms) {
      if (room.id.endsWith('_treppe')) continue; // steht neben den Stufen, unten
      const [rw, rh] = size(...room.rects[0]);
      const [full, short] = NAMES[room.id] || [room.name, room.name];
      const fit = (t) => t && t.length * 7.4 < rw - 6;
      const name = fit(full) ? full : fit(short) ? short : '';
      if (!name || rh < 18) continue;
      let two = rh > 36 && rw > 48, spot = room.labelAt;
      if (room.id === 'eg_eingang') {
        // im Türbogen, frei von Lauflinie, Türblatt und Stufen
        spot = rot ? [0.62, 4.78] : [0.92, 4.53];
        two = ppm >= 72;
      }
      const [x, y] = at(...spot);
      text(x, two ? y - 6 : y, name, 'room-t', 0, 7.4);
      if (two) text(x, y + 9, `${fmt(room.areaM2)} m²`, 'area-t');
    }
    if (ppm > 62 && layers.furniture) {
      for (const f of lv.furniture) {
        const t = FURNITURE[f.label];
        if (!t || t.length * 6 > size(f.u0, f.v0, f.u1, f.v1)[0] - 4) continue;
        // Waschmaschine und Trockner: die Trommeln füllen das Symbol, der Name steht daneben im Raum
        const [x, y] = f.kind === 'appliance' ? at((f.u0 + f.u1) / 2, f.v1 + (rot ? 26 : 10) / ppm) : at((f.u0 + f.u1) / 2, (f.v0 + f.v1) / 2);
        text(x, y, t, 'furn-t');
      }
    }
    if (ppm > 30) {
      // Treppenname und Pfeilbeschriftung über der Treppe im freien Raum statt auf den Stufen
      const st = spec.stairs, n = dir(0, -1);
      const beside = (u, lines, cls, px) => {
        const tw = Math.max(...lines.map((t) => t.length)) * px, th = lines.length * 13;
        const [ex, ey] = at(u, st.box.v0), off = Math.abs(n[0]) * tw / 2 + Math.abs(n[1]) * th / 2 + 4;
        // im OG steht kurz davor das Sofa
        if (level === 'og' && off * 2 > 0.8 * ppm) return;
        lines.forEach((t, i) => text(ex + n[0] * off, ey + n[1] * off + (i - (lines.length - 1) / 2) * 13, t, i && cls === 'room-t' ? 'area-t' : cls, 0, i ? 6 : px));
      };
      const room = lv.rooms.find((r) => r.id === `${level}_treppe`);
      const riser = ppm > 90 ? [`${st.risers} Stg. ${(st.riseM * 100).toFixed(1).replace('.', ',')}/${Math.round(st.treadMeanM * 100)}`] : [];
      if (room) beside(level === 'eg' ? 9.15 : 9.75, [NAMES[room.id][0], `${fmt(room.areaM2)} m²`, ...riser], 'room-t', 7.4);
      if (ppm > 55) {
        const start = level === 'eg' ? st.walkLine[0] : st.walkLine.at(-1);
        beside(start[0], [level === 'eg' ? 'auf' : 'ab'], 'stair-t', 6);
        if (level === 'eg') {
          const m = spec.entrance.main, label = `${m.stair.risers} Stg. auf`;
          const [x, y] = at(2.5, m.slabOpening.v1 + (rot ? label.length * 3 + 5 : 9) / ppm);
          text(x, y, label, 'stair-t');
        }
      }
    }
    for (const stn of layers.water || layers.power ? design(c).stations : []) {
      if (level !== stn.level || !layers[stn.system]) continue;
      const [x, y] = at(stn.point[0], stn.point[1]);
      out.svg += `<g class="station ${stn.system}"><circle cx="${x}" cy="${y}" r="9"/><text x="${x}" y="${y}">${stn.id}</text></g>`;
    }
  }

  // Rand des Kanal-Schutzstreifens im Erdgeschoss, soweit er durch das Haus läuft; Lücken an Beschriftungen
  const cf = level === 'eg' && layers.sewer && placement.sewer.conflictPolyXZ;
  if (cf) {
    const others = out.boxes.slice(); // der eigene Name unterbricht die Linie nicht
    if (layers.labels && ppm > 45) {
      const name = 'Schutzstreifen DN 250', tw = name.length * 6;
      const v = W - (placement.sewer.overlapActive_m + T) / 2, along = dir(1, 0);
      const deg = Math.abs(along[1]) > 0.5 ? -90 : 0;
      for (const u of [5.9, 4.6, 7.2, 3.1]) {
        const [x, y] = at(u, v), r = deg ? [x - 7, y - tw / 2, 14, tw] : [x - tw / 2, y - 7, tw, 14];
        if (out.boxes.some((o) => o[0] < r[0] + r[2] && o[0] + o[2] > r[0] && o[1] < r[1] + r[3] && o[1] + o[3] > r[1])) continue;
        text(x, y, name, 'strip-t', deg);
        break;
      }
    }
    const pts = cf.map(([x, z]) => { const [a, b] = placement.transform.toLocalXZ(x, z); return [a + L / 2, b + W / 2]; });
    const onWall = (p, q) => [[0, 0], [0, L], [1, 0], [1, W]].some(([i, val]) => Math.abs(p[i] - val) < 0.01 && Math.abs(q[i] - val) < 0.01);
    const d = pts.map((p, i) => { const q = pts[(i + 1) % pts.length]; return onWall(p, q) ? '' : gaps(at(...p), at(...q), others); }).join('');
    out.svg = `${path(d, 'strip')}${out.svg}`;
  }

  const extra = level === 'eg' ? spec.entrance.side.landing.depthM : 0;
  if (layers.dimensions) {
    const chain = (axis, fixed, cuts, off) => {
      const pts = [...new Set(cuts.map((v) => +v.toFixed(3)))].sort((a, b) => a - b);
      for (let i = 1; i < pts.length; i++) {
        const a = axis === 'u' ? at(pts[i - 1], fixed) : at(fixed, pts[i - 1]);
        const b = axis === 'u' ? at(pts[i], fixed) : at(fixed, pts[i]);
        dimension(a, b, off, fmt(pts[i] - pts[i - 1]), out);
      }
    };
    const cutsOf = (side, total) => [0, total, ...lv.openings.filter((o) => o.side === side).flatMap((o) => [o.s0, o.s1])];
    const core = lv.walls.find((q) => q.id === `${level}_${level === 'eg' ? 'hwr' : 'bath'}_east`);
    const k = narrow && !rot ? 0.7 : 1;
    // Klein dargestellt (Telefon) nur die Außenmaße; die Ketten erscheinen beim Hineinzoomen
    chain('u', 0, [0, L], (detail ? -48 : -22) * k);
    chain('v', 0, [0, W], (detail ? 48 : 22) * k);
    if (detail) {
      // Grundriss quer: oben Innenmaße, unten Hof, rechts Garten, links Dautengasse
      chain('u', 0, [0, T, core.u0, core.u1, L - T, L], -22 * k);
      chain('u', W, cutsOf('east', L), extra * ppm + 24 * k);
      chain('v', L, cutsOf('north', W), -(level === 'eg' ? 0.3 * ppm + 20 : 22) * k);
      chain('v', 0, cutsOf('south', W), 22 * k);
    }
  }
  if (layers.labels) {
    // Abstände zur Wand: Dautengasse, Garten, Grenze, Hof
    const off = !layers.dimensions ? [20, 20, 20, 20] : !detail ? (rot ? [40, 16, 46, 16] : [32, 14, 38, 16]) : narrow && !rot ? [46, 34, 58, 40] : [80, 58, 72, 52];
    const sides = [
      ['DAUTENGASSE', at(0, W / 2), dir(-1, 0), off[0]],
      ['GARTEN', at(L, W / 2), dir(1, 0), off[1] + (level === 'eg' ? 0.3 * ppm : 0)],
      ['GRENZE FLST. 215/3', at(L / 2, 0), dir(0, -1), off[2]],
      ['HOF · KANAL', at(L / 2, W), dir(0, 1), off[3] + extra * ppm],
    ];
    for (const [t, [mx, my], n, d] of narrow && !detail ? sides.slice(0, 2) : sides) {
      const x = mx + n[0] * d, y = my + n[1] * d;
      if (x < 8 || x > w - 8 || y < 8 || y > h - 8) continue;
      text(x, y, t, 'side-t', Math.abs(n[0]) > 0.5 ? (n[0] < 0 ? -90 : 90) : 0, 8.8);
    }
  }
  return out;
}
