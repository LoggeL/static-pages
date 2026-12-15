import './overlay.css';
import { evaluate, fmtLen, dist } from '../core/measure.js';
import { clipSegment, clipPolygon, screenAt, toScreen, inside, boxOutside, bbox } from '../core/clip.js';
import { COLORS, NF1, NF2 } from '../core/format.js';

// Zeichnet Messungen und Beschriftungen als SVG/HTML über die Ansichten. Ohne three.js.
// Nur mit scene.lines !== false auch Grenzen, Bestand, Kanal, Baugrenze und Grundriss (Scan-Ansicht), dort
// hinter dem Haus nur angedeutet (proj.occluder);
// Plan- und Modellansicht zeichnen das selbst. Beschriftungen werden nach Wichtigkeit ausgedünnt und
// weichen den Bedienelementen über der Zeichnung aus.

const f1 = (v) => v.toFixed(1);
const xy = (p) => `${f1(p[0])},${f1(p[1])}`;
const path = (d, cls) => (d ? `<path class="${cls}" d="${d}"/>` : '');
// helle Unterlage, damit Linien auch auf dem Foto lesbar bleiben
const cased = (d, cls) => (d ? `<path class="halo ${cls}" d="${d}"/><path class="${cls}" d="${d}"/>` : '');

function group(points) {
  return { pts: points, C: points.map(() => new Float64Array(4)), box: bbox(points) };
}
function project(g, proj) { for (let i = 0; i < g.pts.length; i++) proj.toClip(g.pts[i], g.C[i]); }

function pathOf(C, closed, proj) {
  const n = C.length;
  let d = '', open = false;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = C[i], b = C[(i + 1) % n];
    const r = clipSegment(a, b, proj);
    if (!r) { open = false; continue; }
    const [t0, t1] = r;
    if (!(open && t0 === 0)) d += `M${xy(t0 === 0 ? toScreen(a, proj) : screenAt(a, b, t0, proj))}`;
    d += `L${xy(t1 === 1 ? toScreen(b, proj) : screenAt(a, b, t1, proj))}`;
    open = t1 === 1;
  }
  return d;
}

// Sichtbarer Teil eines Vielecks am Bildschirm, immer gleich herum (Flächen vereinigen sich dann ohne Löcher)
function screenPoly(V, proj) {
  const s = clipPolygon(V, proj);
  if (!s) return null;
  let a = 0;
  for (let i = 0; i < s.length; i++) { const p = s[i], q = s[(i + 1) % s.length]; a += p[0] * q[1] - q[0] * p[1]; }
  if (a < 0) s.reverse();
  return s;
}
const polyD = (s) => (s ? `M${s.map(xy).join('L')}Z` : '');
const polySub = (V, proj) => polyD(screenPoly(V, proj));

function within([x, y], poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j];
    if ((ay > y) !== (by > y) && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) c = !c;
  }
  return c;
}

// Berührt das Rechteck [x0, y0, x1, y1] das Vieleck? (Ecken, Mitte oder ein Eckpunkt des Vielecks)
function rectHits([x0, y0, x1, y1], poly) {
  return poly.some(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1)
    || [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [(x0 + x1) / 2, (y0 + y1) / 2]].some((p) => within(p, poly));
}

// Bedienelemente, unter denen keine Beschriftung liegen darf
const HUD = '.levels, .scope, .presets, .viewctl, .toolbar, .scalebar, .status, .hint, .profile, .load3d';

// Schriftmaße je Klasse: [Schriftgröße, Gewicht, Innenabstand x, y] – wie in overlay.css
const TYPE = {
  main: [13, 700, 9, 3], seg: [11.5, 600, 6, 2], name: [12.5, 700, 9, 4], side: [10.5, 600, 5, 0], nb: [11, 600, 2, 0],
};
const BASE_TYPE = [11.5, 600, 7, 2];
let measureCtx = null;
const widths = new Map();
function textWidth(text, size, weight) {
  const key = `${weight} ${size} ${text}`;
  let w = widths.get(key);
  if (w === undefined) {
    measureCtx ??= document.createElement('canvas').getContext('2d');
    measureCtx.font = `${weight} ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    w = measureCtx.measureText(text).width;
    if (widths.size > 600) widths.clear();
    widths.set(key, w);
  }
  return w;
}
function boxSize(cls, text, sub) {
  const [size, weight, px, py] = TYPE[cls.split(' ')[0]] || BASE_TYPE;
  const w = Math.max(textWidth(text, size, weight), sub ? textWidth(sub, 10.5, 500) : 0);
  return [Math.ceil(w) + 2 * px + 3, (sub ? 29 : 15) + 2 * py + 2];
}
const overlaps = (a, b) => a[0] < b[2] + 2 && a[2] > b[0] - 2 && a[1] < b[3] + 2 && a[3] > b[1] - 2;

export class Overlay {
  constructor(svg, labels) {
    this.svg = svg;
    this.labels = labels;
    svg.classList.add('ov-svg');
    labels.classList.add('ov-labels');
    this.w = 1; this.h = 1;
    this.labelSig = '';
    this.c = new Float64Array(4);
    this.builds = 0;
    this.baugrenze = null;
    this.house = null;
    this.bounds = []; this.buildings = []; this.pipes = []; this.conns = []; this.corr = [];
    this.sewer = { manholes: [] };
    this.last = null;
    // Die Maßstabsleiste und Hinweise erscheinen erst nach dem Zeichnen: dann neu setzen
    if (globalThis.ResizeObserver) {
      const watch = new ResizeObserver(() => { if (this.last) this.place(this.last); });
      for (const el of labels.parentElement?.querySelectorAll(HUD) ?? []) watch.observe(el);
    }
  }

  // Kästen der sichtbaren Bedienelemente in Koordinaten der Zeichnung
  hud() {
    const o = this.labels.getBoundingClientRect();
    const out = [];
    for (const el of this.labels.parentElement?.querySelectorAll(HUD) ?? []) {
      const r = el.getBoundingClientRect();
      if (r.width && r.height) out.push([r.left - o.left - 2, r.top - o.top - 2, r.width + 4, r.height + 4]);
    }
    return out;
  }

  setSize(w, h) {
    this.w = w; this.h = h;
    this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  }

  setStatic({ boundaries, buildings, sewer, wallH }) {
    this.bounds = boundaries.map((b) => ({
      b,
      rings: [...(b.points ? [{ g: group(b.points), closed: true }] : []), ...(b.lines || []).map((l) => ({ g: group(l), closed: false }))],
    }));
    for (const B of this.bounds) B.box = bbox(B.rings.flatMap((r) => r.g.pts));
    this.buildings = buildings.map((b) => {
      const g = group(b.points);
      return { b, g, box: g.box, topY: Math.max(...b.points.map((p) => p[1])) + wallH };
    });
    this.sewer = sewer;
    this.pipes = sewer.pipes.map((p) => ({ p, g: group(p.points) }));
    this.conns = sewer.connections.map((c) => group(c));
    this.corrWidth = null;
  }

  // Amtliche rückwärtige blaue Baugrenze (±0,5 m Unsicherheitsband)
  setBaugrenze(bg) {
    if (!bg) { this.baugrenze = null; return; }
    this.baugrenze = {
      meta: bg.meta, line: group(bg.line), bandFront: group(bg.bandFront), bandBack: group(bg.bandBack),
      bandPoly: group(bg.bandPoly), labelAt: bg.labelAt, box: bbox(bg.bandPoly),
    };
  }

  // Maßstäblicher Hausgrundriss / Dachaufsicht + DN250-Konfliktzone
  setHouse(h) {
    if (!h) { this.house = null; return; }
    const many = (list) => (list || []).map((p) => group(p));
    this.house = {
      mode: h.mode,
      services: (h.services || []).map((r) => ({ ...r, g: group(r.points) })),
      serviceStations: (h.serviceStations || []).map((st) => ({ ...st, pt: st.point })),
      showRoof: !!h.showRoof,
      footprint: group(h.footprint), eaves: group(h.eaves), ridge: group(h.ridge),
      walls: (h.walls || []).map((w) => ({ ext: w.ext, g: group(w.poly) })),
      openings: (h.openings || []).map((o) => ({ kind: o.kind, g: group([o.a, o.b]) })),
      stairSteps: many(h.stairSteps),
      exteriorParts: many(h.exteriorParts),
      stairOpening: h.stairOpening ? group(h.stairOpening) : null,
      rooms: h.rooms || [],
      entrance: h.entrance ? { g: group([h.entrance.from, h.entrance.to]), label: h.entrance.label, at: h.entrance.from } : null,
      dims: h.dims || null,
      conflictPoly: h.conflictPoly ? group(h.conflictPoly) : null,
      conflictLabel: h.conflictLabel || null,
      cutLine: h.cutLine ? group(h.cutLine) : null,
      box: bbox([...h.footprint, ...h.eaves, ...(h.exteriorParts || []).flat()]),
    };
  }

  setCorridor(w) {
    if (w === this.corrWidth) return;
    this.corrWidth = w;
    this.corr = [];
    if (!(w > 0)) return;
    for (const { p } of this.pipes) {
      const pts = p.points;
      const L = [], R = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        let nx = -(b[2] - a[2]), nz = b[0] - a[0];
        const len = Math.hypot(nx, nz) || 1; nx /= len; nz /= len;
        L.push([pts[i][0] + nx * w, pts[i][1], pts[i][2] + nz * w]);
        R.push([pts[i][0] - nx * w, pts[i][1], pts[i][2] - nz * w]);
      }
      const quads = [];
      for (let i = 0; i < pts.length - 1; i++) quads.push(group([L[i], L[i + 1], R[i + 1], R[i]]));
      for (const c of [pts[0], pts[pts.length - 1]]) {
        const ring = [];
        for (let t = 0; t < 20; t++) { const ang = (t / 20) * Math.PI * 2; ring.push([c[0] + w * Math.cos(ang), c[1], c[2] + w * Math.sin(ang)]); }
        quads.push(group(ring));
      }
      this.corr.push({ quads, edges: [group(L), group(R)], box: bbox([...L, ...R, ...quads.flatMap((q) => q.pts)]) });
    }
  }

  // scene: { k, selectedId, lines, showBounds, showBuildings, showSewer, showBaugrenze, showHouse, services, items, draft, marker }
  render(scene, proj) {
    this.builds++;
    const svg = [];
    const out = { lab: [], obstacles: [...(proj.obstacles?.() || [])], lines: scene.lines !== false, behind: [], plan: !!proj.houseDrawn };
    for (const face of proj.occluder?.() || []) {
      const s = screenPoly(face.map((p) => proj.toClip(p, new Float64Array(4))), proj);
      if (s) out.behind.push(s);
    }
    // Im Grundriss der Planansicht gehören Lageplan-Linien und -Namen nicht ins Bild
    if (!proj.floorPlan) {
      if (scene.showBuildings) this.drawBuildings(svg, out, proj);
      if (scene.showSewer) this.drawSewer(svg, out, proj);
      if (scene.showBaugrenze && this.baugrenze) this.drawBaugrenze(svg, out, proj);
      if (scene.showBounds) for (const B of this.bounds) this.drawBoundary(B, svg, out, proj);
      if (scene.showHouse && this.house) this.drawHouse(svg, out, proj, scene.showSewer);
      if (out.lines && scene.services && this.house) this.drawServices(svg, proj, scene.services);
    }
    // Planlinien, die hinter dem Haus liegen, nur angedeutet; Messungen folgen danach und bleiben voll
    if (out.behind.length && svg.length) {
      const size = `width="${this.w}" height="${this.h}"`;
      svg.unshift(`<mask id="ov-behind" maskUnits="userSpaceOnUse" x="0" y="0" ${size}><rect ${size} fill="#fff"/><path class="ov-occ" d="${out.behind.map(polyD).join('')}"/></mask><g mask="url(#ov-behind)">`);
      svg.push('</g>');
    }
    for (const it of scene.items) this.drawItem(it, scene.k, it.id === scene.selectedId, svg, out, proj);
    if (scene.draft) this.drawItem(scene.draft, scene.k, false, svg, out, proj);
    if (scene.marker) {
      const c = proj.toClip(scene.marker, this.c);
      if (inside(c, proj, 8)) { const s = toScreen(c, proj); svg.push(`<circle class="marker" cx="${f1(s[0])}" cy="${f1(s[1])}" r="6"/>`); }
    }
    this.svg.innerHTML = `${svg.join('')}<g class="ov-leads"></g>`;
    this.last = out;
    this.place(out);
  }

  // Beschriftungen setzen, dazu die Führungslinien der abgesetzten Hinweise
  place(out) {
    const list = this.declutter(out);
    this.setLabels(list);
    const leads = this.svg.lastElementChild;
    if (!leads) return;
    leads.innerHTML = list.filter((l) => l.lead).map(({ lead: [x, y], r }) => {
      const px = Math.min(r[2], Math.max(r[0], x)), py = Math.min(r[3], Math.max(r[1], y));
      return `<path class="ov-lead" d="M${f1(x)},${f1(y)}L${f1(px)},${f1(py)}"/><circle class="ov-lead-dot" cx="${f1(x)}" cy="${f1(y)}" r="3"/>`;
    }).join('');
  }

  // Wichtige zuerst setzen; was sonst überdecken würde, weicht aus oder entfällt (Messmaße entfallen nie)
  // Hindernisse: [x, y, w, h, weich] – auf weichen (Dach) liegen nur Labels mit `over`
  declutter({ lab, obstacles, behind, plan }) {
    const placed = [...this.hud(), ...obstacles].map(([x, y, w, h, soft]) => Object.assign([x, y, x + w, y + h], { soft }));
    const shown = [];
    for (const l of lab.sort((a, b) => b.prio - a.prio)) {
      const [w, h] = boxSize(l.cls, l.text, l.sub);
      const [x, y] = l.at;
      const spots = l.find ? l.find(w, h) : l.anchor === 'point'
        ? [[x, y - h / 2 - 9], [x, y + h / 2 + 9], [x + w / 2 + 10, y], [x - w / 2 - 10, y]]
        : l.anchor === 'left'
          ? [[x - w / 2 - 4, y], [x - w / 2 - 4, y - h], [x - w / 2 - 4, y + h], [x + w / 2, y - h], [x + w / 2, y - 2 * h]]
          // Flurstücksnamen dürfen weiter ausweichen, sie gelten für die ganze Fläche
          : [[x, y], [x, y - h - 3], [x, y + h + 3], [x + w / 2 + 6, y], [x - w / 2 - 6, y], [x, y + 2 * h + 6], ...(l.cls.startsWith('name') ? [[x, y - 1.6 * h], [x, y - 2 * h - 6], [x, y - 3 * h - 9], [x + w + 8, y], [x - w - 8, y]] : [])];
      // Beschriftung einer Linie oder eines Nachbarhauses, das hinter dem neuen Haus liegt, entfällt
      if (l.ground && behind.some((s) => within(l.at, s))) continue;
      // dieselbe Seitenlänge zweier Nachbarflurstücke nur einmal zeigen
      if (shown.some((o) => o.text === l.text && Math.hypot(o.x - x, o.y - y) < 40)) continue;
      // am Rand hereinschieben statt abschneiden
      const seen = x > -10 && x < this.w + 10;
      if (!seen && l.prio < 90) continue;
      // Grundstücksnamen nie über das Haus im 3D-Bild
      const clear = /^(name|nb|side)/.test(l.cls) ? behind : l.avoid ? [l.avoid] : [];
      let spot = null;
      for (let [cx, cy, lead] of l.spots ? spots.slice(0, l.spots) : spots) {
        if (seen) cx = Math.min(Math.max(cx, w / 2 + 3), this.w - w / 2 - 3);
        const r = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
        if (r[0] > this.w || r[2] < 0 || r[1] > this.h || r[3] < 0) continue;
        // oben und unten lässt sich nichts hereinschieben: angeschnitten entfällt
        if (l.prio < 90 && (r[1] < 1 || r[3] > this.h - 1)) continue;
        if (clear.some((s) => rectHits(r, s))) continue;
        if (!placed.some((p) => !(p.soft && l.over) && overlaps(r, p))) { spot = [cx, cy, r, lead]; break; }
      }
      // Im Lageplan bleibt das eigene Flurstück benannt, notfalls auf dem Dach
      const here = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
      if (!spot && plan && seen && l.cls === 'name own' && !placed.some((p) => !p.soft && overlaps(here, p))) spot = [x, y, here];
      if (!spot && l.prio >= 100) spot = [x, y, here];
      if (!spot) continue;
      placed.push(spot[2]);
      shown.push({ ...l, x: spot[0], y: spot[1], r: spot[2], lead: spot[3] });
    }
    // Messungen liegen zuoberst
    return shown.reverse();
  }

  setLabels(list) {
    const sig = list.map((l) => `${l.cls}|${l.text}|${l.sub || ''}|${l.color || ''}`).join('\u0001');
    const tf = (l) => `translate(${f1(l.x)}px,${f1(l.y)}px) translate(-50%,-50%)`;
    if (sig === this.labelSig && this.labels.childElementCount === list.length) {
      const ch = this.labels.children;
      for (let i = 0; i < list.length; i++) ch[i].style.transform = tf(list[i]);
      return;
    }
    this.labelSig = sig;
    this.labels.innerHTML = list.map((l) => `<div class="mlabel ${l.cls}" style="transform:${tf(l)}${l.color ? `;--c:${l.color}` : ''}">${l.text}${l.sub ? `<small>${l.sub}</small>` : ''}</div>`).join('');
  }

  // Label am Weltpunkt p, falls sichtbar und nah genug
  tag(out, p, text, cls, prio, proj, { maxDist = Infinity, sub, anchor, spots, over, ground } = {}) {
    const c = proj.toClip(p, this.c);
    if (!inside(c, proj, 40) || proj.labelDist(p) > maxDist) return;
    out.lab.push({ at: toScreen(c, proj), text, sub, cls, prio, anchor, spots, over, ground });
  }
  dot(svg, p, proj, cls, r) {
    const c = proj.toClip(p, this.c);
    if (!inside(c, proj, r + 2)) return;
    const s = toScreen(c, proj);
    svg.push(`<circle class="${cls}" cx="${f1(s[0])}" cy="${f1(s[1])}" r="${r}"/>`);
  }
  // Bildschirmpixel je Meter am Punkt p (perspektivisch richtig genug für Schwellen)
  pxPerM(p, proj) {
    const a = proj.toClip(p, this.c);
    if (!inside(a, proj, 40)) return 0;
    const s = toScreen(a, proj);
    let best = 0;
    for (const q of [[p[0] + 1, p[1], p[2]], [p[0], p[1], p[2] + 1]]) {
      const c = proj.toClip(q, this.c);
      if (c[3] > proj.near) { const t = toScreen(c, proj); best = Math.max(best, Math.hypot(t[0] - s[0], t[1] - s[1])); }
    }
    return best;
  }

  drawBoundary(B, svg, out, proj) {
    const b = B.b;
    if (boxOutside(B.box, proj)) return;
    const secondary = b.style === 'secondary';
    if (out.lines) {
      let d = '';
      for (const r of B.rings) { project(r.g, proj); d += pathOf(r.g.C, r.closed, proj); }
      svg.push(secondary ? path(d, 'boundary secondary') : cased(d, 'boundary'));
      for (const c of b.corners || []) this.dot(svg, c, proj, 'corner', 3.6);
    }
    for (const sd of b.sides || []) {
      const text = `${NF2.format(sd.length)} m`;
      // Seitenlängen erst, wenn die Seite deutlich länger als ihre Beschriftung ist
      if (sd.length * this.pxPerM(sd.at, proj) > 150) this.tag(out, sd.at, text, 'side', 30, proj, { spots: 5, ground: true });
    }
    for (const l of b.labels || []) this.tag(out, l.at, l.text, 'nb', 20, proj, { maxDist: 90, spots: 1, ground: true });
    if (b.center) {
      const nr = b.name.replace(/\D+/g, '');
      const extra = nr === '215' ? ' · Grünfläche' : nr === '214' ? ' (dig.)' : '';
      const far = proj.labelDist(b.center) > 75;
      this.tag(out, b.center, b.name, `name${nr === '214' ? ' own' : ''}`, nr === '214' ? 80 : nr === '215' ? 76 : 74, proj,
        { sub: b.area_m2 && !far ? `${NF1.format(b.area_m2)} m²${extra}` : undefined });
    }
  }

  drawBaugrenze(svg, out, proj) {
    const bg = this.baugrenze;
    if (!bg || boxOutside(bg.box, proj)) return;
    if (out.lines) {
      project(bg.bandPoly, proj);
      svg.push(path(polySub(bg.bandPoly.C, proj), 'bg-band'));
      project(bg.bandFront, proj);
      project(bg.bandBack, proj);
      svg.push(path(pathOf(bg.bandFront.C, false, proj) + pathOf(bg.bandBack.C, false, proj), 'bg-edge'));
      project(bg.line, proj);
      svg.push(cased(pathOf(bg.line.C, false, proj), 'bg-line'));
    }
    // Im Lageplan steht der Name links am Linienende (außerhalb des Grundstücks ist Platz)
    let at = bg.labelAt, anchor = 'point';
    if (proj.houseDrawn) {
      const ends = [bg.line.pts[0], bg.line.pts.at(-1)];
      at = proj.toClip(ends[0], this.c)[0] < proj.toClip(ends[1], this.c)[0] ? ends[0] : ends[1];
      anchor = 'left';
    }
    this.tag(out, at, bg.meta.shortLabel || 'Baugrenze ±0,5 m', 'bg', 48, proj, { maxDist: 60, anchor, ground: true });
  }

  drawServices(svg, proj, active) {
    const { mode, services, serviceStations } = this.house;
    for (const r of services) {
      if (!active[r.system] || boxOutside(r.g.box, proj)) continue;
      const inView = proj.topDown
        ? (mode === 'cutaway' || r.level === mode || (r.level === 'site' && mode !== 'og'))
        : r.level === 'site';
      if (!inView) continue;
      project(r.g, proj);
      const d = pathOf(r.g.C, false, proj);
      if (!d) continue;
      const end = r.g.C.at(-1);
      let marker = '';
      if (r.mark !== 'junction' && inside(end, proj)) {
        const [x, y] = toScreen(end, proj);
        marker = `<circle class="svc-end" cx="${f1(x)}" cy="${f1(y)}" r="3" stroke="${r.color}"/>`;
      }
      svg.push(`<g data-service="${r.system}" data-route="${r.id}"><path class="svc-case" d="${d}"/><path class="svc" d="${d}" stroke="${r.color}" stroke-dasharray="${r.dash}"/>${marker}</g>`);
    }
    if (proj.topDown && (mode === 'eg' || mode === 'cutaway')) {
      for (const st of serviceStations || []) {
        if (!active[st.system]) continue;
        const c = proj.toClip(st.pt, this.c);
        if (!inside(c, proj, 12)) continue;
        const [x, y] = toScreen(c, proj);
        svg.push(`<g class="station" data-station="${st.id}" data-service="${st.system}"><rect x="${f1(x - 7)}" y="${f1(y - 7)}" width="14" height="14" rx="4" fill="${st.color}"/><text x="${f1(x)}" y="${f1(y + 3.6)}">${st.id}</text></g>`);
      }
    }
  }

  drawHouse(svg, out, proj, showSewer) {
    const H = this.house;
    if (!H || boxOutside(H.box, proj)) return;
    const poly = (g) => { project(g, proj); return polySub(g.C, proj); };
    const edge = (g, closed = true) => { project(g, proj); return pathOf(g.C, closed, proj); };
    // In der Perspektive trägt das 3D-Modell das Haus; dort höchstens die Konfliktfläche am Kanal
    if (!proj.topDown) {
      if (out.lines && showSewer && H.conflictPoly) svg.push(path(poly(H.conflictPoly), 'house-conflict'));
      return;
    }
    const own = !proj.houseDrawn; // Plan-Ansicht beschriftet und zeichnet das Haus selbst

    if (out.lines) {
      if (H.showRoof) {
        svg.push(path(poly(H.eaves), 'house-roof-fill'));
        svg.push(path(edge(H.footprint), 'house-footprint-dash'));
        svg.push(cased(edge(H.eaves), 'house-roof-edge'));
        svg.push(path(edge(H.ridge, false), 'house-ridge'));
      } else {
        svg.push(path(poly(H.footprint), 'house-floor-fill'));
        let ext = '', int = '', win = '', door = '', stair = '';
        for (const w of H.walls) { const p = poly(w.g); if (w.ext) ext += p; else int += p; }
        for (const o of H.openings) { const p = edge(o.g, false); if (o.kind === 'window') win += p; else door += p; }
        for (const st of H.stairSteps) stair += edge(st);
        svg.push(path(ext, 'house-wall-ext'), path(int, 'house-wall-int'), path(win, 'house-win'), path(door, 'house-door'), path(stair, 'house-stair'));
        if (H.stairOpening) svg.push(path(edge(H.stairOpening), 'house-stair-open'));
        if (H.cutLine) svg.push(path(edge(H.cutLine, false), 'house-cut'));
        svg.push(cased(edge(H.footprint), 'house-footprint-edge'));
      }
      let steps = '';
      for (const ep of H.exteriorParts) steps += edge(ep);
      svg.push(path(steps, 'house-stair'));
      if (showSewer && H.conflictPoly) {
        svg.push(path(poly(H.conflictPoly), 'house-conflict'));
        svg.push(path(edge(H.conflictPoly), 'house-conflict-edge'));
      }
      if (H.entrance) {
        project(H.entrance.g, proj);
        const [A, B] = H.entrance.g.C;
        const r = clipSegment(A, B, proj);
        if (r) {
          const a = screenAt(A, B, r[0], proj), b = screenAt(A, B, r[1], proj);
          const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
          const ux = dx / len, uy = dy / len;
          const h1 = [b[0] - ux * 8 + uy * 5, b[1] - uy * 8 - ux * 5];
          const h2 = [b[0] - ux * 8 - uy * 5, b[1] - uy * 8 + ux * 5];
          svg.push(path(`M${xy(a)}L${xy(b)}M${xy(h1)}L${xy(b)}L${xy(h2)}`, 'house-entry'));
        }
      }
    }

    if (showSewer && H.conflictPoly && H.conflictLabel) this.conflictTag(out, proj);
    if (!own) return;
    if (!H.showRoof && out.lines) {
      for (const rm of H.rooms) this.tag(out, rm.at, rm.name, 'room', 42, proj, { maxDist: 28, sub: `${NF1.format(rm.areaM2)} m²`, spots: 1 });
    }
    if (H.entrance) this.tag(out, H.entrance.at, H.entrance.label || 'Eingang', 'house', 44, proj, { maxDist: 42 });
    if (H.dims) {
      this.tag(out, H.dims.lengthAt, H.dims.length, 'house', 46, proj, { maxDist: 55, spots: 3 });
      this.tag(out, H.dims.widthAt, H.dims.width, 'house', 46, proj, { maxDist: 55, spots: 3 });
    }
  }

  // Hinweis außerhalb des Hauses neben dem schraffierten Streifen, mit Führungslinie (nie mitten aufs Dach)
  conflictTag(out, proj) {
    const H = this.house, { at, text } = H.conflictLabel;
    const c = proj.toClip(at, this.c);
    if (!inside(c, proj, 40) || proj.labelDist(at) > (proj.houseDrawn ? 110 : 48)) return;
    const a = toScreen(c, proj);
    const poly = (g) => { project(g, proj); return screenPoly(g.C, proj); };
    const strip = poly(H.conflictPoly), house = poly(H.showRoof ? H.eaves : H.footprint);
    if (!strip || !house) return;
    // n zeigt vom Haus zum Streifen (Hofseite), t läuft am Streifen entlang
    const mid = house.reduce((m, p) => [m[0] + p[0] / house.length, m[1] + p[1] / house.length], [0, 0]);
    const d = Math.hypot(a[0] - mid[0], a[1] - mid[1]) || 1;
    const n = [(a[0] - mid[0]) / d, (a[1] - mid[1]) / d], t = [-n[1], n[0]];
    const reach = (list, v) => list.map((p) => (p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1]);
    const along = reach(strip, t), length = Math.max(...along) - Math.min(...along), outer = Math.max(...reach(house, n));
    const find = (w, h) => {
      const half = Math.abs(n[0]) * w / 2 + Math.abs(n[1]) * h / 2;
      return [12, 34, 64].flatMap((gap) => [0.3, -0.3, 0, 0.46, -0.46].map((k) => {
        const from = [a[0] + t[0] * k * length, a[1] + t[1] * k * length], off = outer + gap + half;
        return [from[0] + n[0] * off, from[1] + n[1] * off, from];
      }));
    };
    // Kurzform auf schmalen Bildschirmen und wenn das Haus klein erscheint
    const small = this.w < 600 || this.pxPerM(at, proj) < 20;
    const [head, ...rest] = text.split(': ');
    out.lab.push({ at: a, text: small ? '! DN250' : head, sub: small || !rest.length ? undefined : rest.join(': '), cls: 'conflict', prio: 82, over: true, find, avoid: house });
  }

  // Nur Grundrisse am Boden: 2,5 m hohe Kästen lagen über dem neuen Haus und dem Scan
  drawBuildings(svg, out, proj) {
    let fill = '', fillOwn = '', line = '', lineOwn = '';
    for (const { b, g, box, topY } of this.buildings) {
      if (boxOutside(box, proj)) continue;
      // Über 3D-Modellen steht der Name am Dach, sonst auf dem Grundriss
      const onRoof = !out.lines && !proj.topDown;
      if (b.name) this.tag(out, onRoof ? [b.center[0], topY, b.center[2]] : b.center, b.name, 'house', b.own ? 38 : 35, proj, { maxDist: 90, spots: 3, ground: true });
      if (!out.lines) continue;
      project(g, proj);
      const area = polySub(g.C, proj), edge = pathOf(g.C, true, proj);
      if (b.own) { fillOwn += area; lineOwn += edge; } else { fill += area; line += edge; }
    }
    svg.push(path(fill, 'bwall'), path(fillOwn, 'bwall own'), cased(line, 'building'), cased(lineOwn, 'building own'));
  }

  drawSewer(svg, out, proj) {
    if (out.lines) {
      let fill = '', edge = '', axis = '', conn = '';
      for (const C of this.corr) {
        if (boxOutside(C.box, proj)) continue;
        for (const q of C.quads) { project(q, proj); fill += polySub(q.C, proj); }
        for (const e of C.edges) { project(e, proj); edge += pathOf(e.C, false, proj); }
      }
      for (const { g } of this.pipes) { if (boxOutside(g.box, proj)) continue; project(g, proj); axis += pathOf(g.C, false, proj); }
      for (const g of this.conns) { if (boxOutside(g.box, proj)) continue; project(g, proj); conn += pathOf(g.C, false, proj); }
      svg.push(path(fill, 'corridor'), path(edge, 'corridor-edge'), cased(conn, 'sewer conn'), cased(axis, 'sewer'));
    }
    for (const { p, g } of this.pipes) {
      if (boxOutside(g.box, proj)) continue;
      const mid = p.points[Math.floor(p.points.length / 2)];
      const depth = p.depth_from != null && p.depth_to != null
        ? ` · Sohle ${NF1.format(Math.min(p.depth_from, p.depth_to))}–${NF1.format(Math.max(p.depth_from, p.depth_to))} m` : '';
      const near = proj.labelDist(mid) < 36;
      this.tag(out, mid, near ? p.dn : p.dn.split(' ').slice(0, 2).join(' '), 'sewer', 55, proj,
        { maxDist: 62, ground: true, sub: near ? `${NF2.format(p.length)} m · ${NF1.format(p.slope_permille)} ‰${depth}` : undefined });
    }
    for (const m of this.sewer.manholes) {
      const c = proj.toClip(m.at, this.c);
      if (!inside(c, proj, 40)) continue;
      const s = toScreen(c, proj);
      if (out.lines) svg.push(`<circle class="manhole" cx="${f1(s[0])}" cy="${f1(s[1])}" r="6"/>`);
      out.obstacles.push([s[0] - 7, s[1] - 7, 14, 14]);
      if (proj.labelDist(m.at) > 80) continue;
      const near = proj.labelDist(m.at) < 30;
      const info = [m.depth != null ? `${NF2.format(m.depth)} m tief` : '', m.note || ''].filter(Boolean).join(' · ');
      out.lab.push({ at: s, text: near ? `Schacht ${m.name}` : m.name, sub: near && info ? info : undefined, cls: 'sewer', prio: 52, anchor: 'point', ground: true });
    }
  }

  drawItem(it, k, selected, svg, out, proj) {
    const color = COLORS[it.type];
    if (!color) throw new Error(`Overlay: unbekannter Messtyp "${it.type}"`);
    const hover = it.draft && it.hover ? it.hover : null;
    const all = hover ? [...it.points, hover] : it.points;
    if (!all.length) return;
    const V = all.map((p) => proj.toClip(p, new Float64Array(4)));
    const cls = `m ${it.draft ? 'draft' : ''} ${selected ? 'sel' : ''}`;

    const line = (a, b, dash = false) => {
      const r = clipSegment(a, b, proj);
      if (!r) return null;
      const p = screenAt(a, b, r[0], proj), q = screenAt(a, b, r[1], proj);
      const d = `x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(q[0])}" y2="${f1(q[1])}"`;
      svg.push(`<line class="${cls} halo" ${d}/>`);
      svg.push(`<line class="${cls}" ${d} stroke="${color}"${dash ? ' stroke-dasharray="6 5"' : ''}/>`);
      return { mid: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], px: Math.hypot(q[0] - p[0], q[1] - p[1]) };
    };
    const label = (pos, text, kind) => {
      if (pos) out.lab.push({ at: pos, text, cls: `${kind}${it.draft ? ' draft' : ''}`, color, over: true, prio: kind === 'main' ? (selected || it.draft ? 110 : 100) : 90 });
    };

    if (it.type === 'dist' || it.type === 'calib') {
      for (let i = 1; i < V.length; i++) {
        const s = line(V[i - 1], V[i], it.draft && hover && i === V.length - 1);
        if (s) label(s.mid, fmtLen(dist(all[i - 1], all[i]) * k), 'main');
      }
    } else if (it.type === 'height' && V.length >= 2) {
      const a = all[0], b = all[1];
      const dh = (b[1] - a[1]) * k;
      const est = !it.draft && it.src && evaluate(it, k).estimated;
      const main = `${dh >= 0 ? '↑' : '↓'} ${fmtLen(Math.abs(dh))}${est ? ' (geschätzt)' : ''}`;
      if (proj.topDown) {
        const s = line(V[0], V[1], true);
        if (s) label(s.mid, main, 'main');
      } else {
        const H = proj.toClip([b[0], a[1], b[2]], new Float64Array(4));
        line(V[0], V[1], true);
        const sh = line(V[0], H);
        const sv = line(H, V[1]);
        const horiz = Math.hypot(b[0] - a[0], b[2] - a[2]) * k;
        if (sv) label(sv.mid, main, 'main');
        if (sh && sh.px > 46) label(sh.mid, fmtLen(horiz), 'seg');
      }
    } else if (it.type === 'area') {
      const n = V.length;
      if (n >= 3) {
        const s = clipPolygon(V, proj);
        if (s) svg.push(`<polygon class="${cls} fill" points="${s.map(xy).join(' ')}" fill="${color}"/>`);
      }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        if (j === 0 && n < 3) break;
        const closing = j === 0 && it.draft;
        const s = line(V[i], V[j], closing || (it.draft && hover && j === n - 1));
        if (s && s.px > 46 && !closing) label(s.mid, fmtLen(dist(all[i], all[j]) * k), 'seg');
      }
      if (n >= 3) {
        const e = evaluate({ type: 'area', points: all, closed: true }, k);
        const cw = [0, 0, 0];
        for (const p of all) { cw[0] += p[0] / n; cw[1] += p[1] / n; cw[2] += p[2] / n; }
        const c = proj.toClip(cw, this.c);
        if (inside(c, proj, 0)) label(toScreen(c, proj), e.primary, 'main');
      }
    }

    V.forEach((c, i) => {
      if (!inside(c, proj, 12)) return;
      const [x, y] = toScreen(c, proj);
      out.obstacles.push([x - 6, y - 6, 12, 12]);
      const isHover = hover && i === V.length - 1;
      if (isHover && it.hoverSnap) svg.push(`<circle class="snap-case" cx="${f1(x)}" cy="${f1(y)}" r="9"/><circle class="snap" cx="${f1(x)}" cy="${f1(y)}" r="9"/>`);
      svg.push(`<circle class="${cls} dot ${isHover ? 'hover' : ''}" cx="${f1(x)}" cy="${f1(y)}" r="${isHover ? 4 : 5}" fill="${color}"/>`);
    });
  }
}
