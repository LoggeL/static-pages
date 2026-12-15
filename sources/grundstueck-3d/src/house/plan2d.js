// Zeichnungen für den Plan-Dialog: Grundrisse und Dachaufsicht mit der Grafik der Plan-Ansicht,
// Schnitte aus section-art.js. Geometrie in Metern (Planmaße u/v), Beschriftung in px; fitDrawing legt
// beides auf die tatsächliche Breite, damit die Schrift auch am Telefon lesbar bleibt.
import '../views/plan/plan.css';
import '../ui/plan-drawing.css';
import { floorMarkup, floorAnno, extent as floorExtent, margins as floorMargins } from '../views/plan/floor-art.js';
import { roofMarkup } from '../views/plan/roof-art.js';
import { dimension, fmt } from '../views/plan/dims.js';
import { sectionDrawing, cutLines } from './section-art.js';

const drawings = new Map();
let ground = null;

// Geländemodell für die Schnittlinie (ohne gilt das Profil durch die Hausmitte)
export function useGround(model) { ground = model; }

const xml = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f1 = (n) => n.toFixed(1);
// eigene Muster-IDs: die Plan-Ansicht hinter dem Dialog benutzt dieselben Namen
const ownIds = (s) => s.replaceAll('id="pl-', 'id="dlg-pl-').replaceAll('url(#pl-', 'url(#dlg-pl-');

// ---------------------------------------------------------------- Maßstab
function layout(d, width, maxHeight) {
  const [x0, y0, x1, y1] = d.extent;
  const [ml, mr, mt, mb] = d.margins(width);
  let ppm = (width - ml - mr) / (x1 - x0);
  if (maxHeight) ppm = Math.min(ppm, (maxHeight - mt - mb) / (y1 - y0));
  ppm = Math.max(ppm, 10);
  const spare = width - ml - mr - (x1 - x0) * ppm;
  return { ppm, w: width, h: Math.ceil((y1 - y0) * ppm + mt + mb), vx: x0 - (ml + spare / 2) / ppm, vy: y0 - mt / ppm };
}
const viewBox = (v) => `${v.vx} ${v.vy} ${v.w / v.ppm} ${v.h / v.ppm}`;
const annoTransform = (v) => `translate(${v.vx} ${v.vy}) scale(${1 / v.ppm})`;

function compose(id, title, description, d) {
  drawings.set(id, d);
  const v = layout(d, 960, 620);
  return `<svg xmlns="http://www.w3.org/2000/svg" class="pl-svg dwg" data-dwg="${id}" role="img" aria-label="${xml(title)}" viewBox="${viewBox(v)}" style="width:${v.w}px;height:${v.h}px"><title>${xml(title)}</title><desc>${xml(description)}</desc>${d.body}<g class="dwg-anno" transform="${annoTransform(v)}">${d.anno(v)}</g></svg>`;
}

export function fitDrawing(stage, zoomed) {
  const svg = stage.querySelector('svg[data-dwg]');
  const d = svg && drawings.get(svg.dataset.dwg);
  if (!d || !stage.clientWidth) return;
  let v = layout(d, stage.clientWidth, Math.max(360, window.innerHeight * 0.62));
  if (zoomed) {
    // vergrößert: 1,6-fach, am Telefon mindestens so groß, dass alle Maße Platz haben
    const ppm = Math.max(v.ppm * 1.6, 56);
    const [x0, y0, x1, y1] = d.extent;
    const [ml, mr, mt, mb] = d.margins(Math.max(600, (x1 - x0) * ppm));
    const width = Math.max(stage.clientWidth, Math.ceil((x1 - x0) * ppm + ml + mr));
    v = layout(d, width, (y1 - y0) * ppm + mt + mb);
  }
  svg.setAttribute('viewBox', viewBox(v));
  // als Stil, weil die Oberfläche allen SVGs Symbolgröße gibt
  svg.style.width = `${v.w}px`;
  svg.style.height = `${v.h}px`;
  const anno = svg.querySelector('.dwg-anno');
  anno.setAttribute('transform', annoTransform(v));
  anno.innerHTML = d.anno(v);
  svg.classList.toggle('narrow', v.w < 600);
  svg.append(anno); // Beschriftung über Leitungen und Skizze
  for (const m of svg.querySelectorAll('.px-mark')) m.setAttribute('transform', `translate(${m.dataset.u} ${m.dataset.v}) scale(${1 / v.ppm})`);
}

const caption = (v, long, short) => `<text class="area-t s-start" x="8" y="${v.h - 11}">${v.w < 600 ? short : long}</text>`;

// ---------------------------------------------------------------- Grundrisse
// Schnittverlauf am Rand des Grundrisses, Pfeile in Blickrichtung
function cutMarks(spec, level, v) {
  if (v.w < 600) return '';
  const { length: L, width: W } = spec.footprint;
  const cut = cutLines(spec);
  const P = (u, w) => [(u - v.vx) * v.ppm, (w - v.vy) * v.ppm];
  const extra = level === 'eg' ? spec.entrance.side.landing.depthM : 0;
  const mark = (x, y, dx, dy, t) => `<path class="s-cutmark" d="M${f1(x - dy * 9)} ${f1(y - dx * 9)}L${f1(x + dy * 9)} ${f1(y + dx * 9)}M${f1(x)} ${f1(y)}l${f1(dx * 9)} ${f1(dy * 9)}"/>`
    + `<path class="s-cutarrow" d="M${f1(x + dx * 14)} ${f1(y + dy * 14)}L${f1(x + dx * 7 - dy * 4)} ${f1(y + dy * 7 - dx * 4)}L${f1(x + dx * 7 + dy * 4)} ${f1(y + dy * 7 + dx * 4)}Z"/>`
    + `<text class="room-t" x="${f1(x - dx * 9)}" y="${f1(y - dy * 9)}">${t}</text>`;
  const [ax] = P(cut.cross, 0), [, by] = P(0, cut.long);
  return mark(ax, P(0, 0)[1] - 66, 1, 0, 'A') + mark(ax, P(0, W)[1] + extra * v.ppm + 46, 1, 0, 'A')
    + mark(P(0, 0)[0] - 66, by, 0, 1, 'B') + mark(P(L, 0)[0] + 58 + (level === 'eg' ? 0.1 * v.ppm : 0), by, 0, 1, 'B');
}

function floorDrawing(spec, level, placement) {
  const { length: L, width: W } = spec.footprint;
  const layers = { furniture: true, labels: true, dimensions: true, water: false, power: false, sewer: false };
  const ctx = { level, layers, scope: 'house', placement };
  const [x0, x1, z0, z1] = floorExtent(level);
  const name = level === 'eg' ? 'Erdgeschoss' : 'Obergeschoss';
  return {
    body: `<g transform="translate(${L / 2} ${W / 2})">${ownIds(floorMarkup(ctx))}</g>`,
    extent: [x0 + L / 2, z0 + W / 2, x1 + L / 2, z1 + W / 2],
    margins: floorMargins,
    anno(v) {
      const screen = (x, z) => [(x + L / 2 - v.vx) * v.ppm, (z + W / 2 - v.vy) * v.ppm];
      return floorAnno({ ...ctx, cam: { mpp: 1 / v.ppm }, w: v.w, h: v.h, screen }).svg
        + cutMarks(spec, level, v) + caption(v, `Grundriss ${name} · Maße in m`, `${level.toUpperCase()} · Maße in m`);
    },
  };
}

// ---------------------------------------------------------------- Dachaufsicht
function roofDrawing(spec, placement) {
  const { length: L, width: W } = spec.footprint;
  const { roof, heights: h, entrance } = spec;
  const [u0, v0, u1, v1] = roof.eaveRectPlan;
  const tf = placement?.transform ?? { cos: 1, sin: 0, cx: L / 2, cz: W / 2 };
  const { cos, sin, cx, cz } = tf;
  // roofMarkup zeichnet in die Welt; die Umkehrung holt es in Planmaße (Licht und Schatten stimmen weiter)
  const e = cx - (L / 2) * cos - (W / 2) * sin, f = cz + (L / 2) * sin - (W / 2) * cos;
  const back = `matrix(${cos} ${sin} ${-sin} ${cos} ${-(cos * e - sin * f)} ${-(sin * e + cos * f)})`;
  const body = `<rect class="house-shadow" x="${u0 + 0.06}" y="${v0 + 0.12}" width="${u1 - u0 + 0.14}" height="${v1 - v0 + 0.1}"/>`
    + `<g transform="${back}">${ownIds(roofMarkup({ placement: { transform: tf } }))}</g>`;
  const mid = W / 2;
  return {
    body,
    extent: [-1, v0, L + 0.3, W + entrance.side.landing.depthM],
    margins: (w) => (w < 600 ? [34, 46, 60, 46] : [70, 100, 74, 64]),
    anno(v) {
      const narrow = v.w < 600;
      const P = (u, w) => [(u - v.vx) * v.ppm, (w - v.vy) * v.ppm];
      const out = { svg: '', boxes: [] };
      const text = (u, w, t, cls, dx = 0, dy = 0, deg = 0) => {
        const [x, y] = P(u, w);
        const at = `x="${f1(x + dx)}" y="${f1(y + dy)}"`;
        out.svg += `<text class="${cls}" ${at}${deg ? ` transform="rotate(${deg} ${f1(x + dx)} ${f1(y + dy)})"` : ''}>${t}</text>`;
      };
      dimension(P(u0, v0), P(u1, v0), -22, fmt(u1 - u0), out);
      dimension(P(L, v0), P(L, W), -24, fmt(W), out);
      dimension(P(L, W), P(L, v1), -24, fmt(v1 - W), out);
      if (!narrow) dimension(P(L, v0), P(L, v1), -48, fmt(v1 - v0), out);
      // Gefällepfeile vom First zur Traufe
      for (const [from, to] of [[mid - 0.55, 0.85], [mid + 0.55, v1 - 0.8]]) {
        for (const u of narrow ? [L * 0.2] : [L * 0.2, L * 0.8]) {
          const [x, y0] = P(u, from), [, y1] = P(u, to), s = Math.sign(y1 - y0);
          out.svg += `<path class="s-slope" d="M${f1(x)} ${f1(y0)}V${f1(y1)}M${f1(x - 5)} ${f1(y1 - s * 8)}L${f1(x)} ${f1(y1)}l5 ${-s * 8}"/>`;
          text(u, (from + to) / 2, `${roof.pitchDeg}°`, 'roof-t', 17);
        }
      }
      text(L / 2, mid, `First +${fmt(h.ridgeTopY)}`, 'roof-t', 0, -11);
      text(L / 2, 0.42, narrow ? `+${fmt(h.eaveBoundaryTopY)}` : `Traufe Grenze +${fmt(h.eaveBoundaryTopY)} · Rinne innenliegend`, 'roof-t');
      text(L / 2, v1 - 0.42, narrow ? `+${fmt(h.eaveHofTopY)}` : `Traufe Hof +${fmt(h.eaveHofTopY)} · Rinne mit Fallrohr`, 'roof-t');
      const [px, py] = P(L - 0.36, v1 + 0.035);
      out.svg += `<circle class="gutter" cx="${f1(px)}" cy="${f1(py)}" r="4"/>`;
      if (!narrow) {
        text(entrance.side.landing.u1, W + 0.82, 'Außentreppe Hof', 'area-t s-start', 10);
        text(-0.55, entrance.main.plan[1], 'Eingang', 'anno-t', 0, -16);
      }
      text(0, mid, 'DAUTENGASSE', 'side-t', narrow ? -32 : -84, 0, -90);
      text(L, mid, 'GARTEN', 'side-t', narrow ? 38 : 76, 0, 90);
      text(L / 2, v0, 'GRENZE FLST. 215/3', 'side-t', 0, -48);
      text(L / 2, W + entrance.side.landing.depthM, 'HOF · KANAL', 'side-t', 0, 18);
      return out.svg + caption(v, `Dachaufsicht · Satteldach ${roof.pitchDeg}° · Maße in m`, `Dach ${roof.pitchDeg}°`);
    },
  };
}

export function renderFloorPlanSvg(spec, level, options = {}) {
  if (level === 'dach') {
    return compose('dach', 'Dachaufsicht', 'Satteldach mit gleicher Dachneigung auf beiden Seiten und bündiger Grenztraufe.',
      roofDrawing(spec, options.placement));
  }
  return compose(level, `Grundriss ${spec.levels[level].label}`,
    'Bemaßte Außenwände, Öffnungen, Einrichtung und Treppen aus dem Hausmodell. Dautengasse links, Garten rechts.',
    floorDrawing(spec, level, options.placement));
}

// ---------------------------------------------------------------- Schnitte
// Geländehöhe (relativ OKFF EG) entlang der Schnittlinie
function groundAlong(spec, terrain, placement) {
  const { length: L, width: W } = spec.footprint;
  return (axis, cut, a) => {
    const long = axis === 'long';
    if (ground && placement) {
      const hit = ground.sample(...placement.transform.toWorldXZ((long ? a : cut) - L / 2, (long ? cut : a) - W / 2));
      if (!hit.error) return hit.y - placement.terrain.okffEgY;
    }
    const profile = (long ? terrain.sectionLong : terrain.sectionCross) || [];
    const s = a - (long ? L : W) / 2;
    const i = profile.findIndex((p) => p.s >= s);
    if (i < 0) return profile.at(-1)?.yLocal ?? -0.5;
    const p = profile[Math.max(0, i - 1)], q = profile[i];
    return q.s === p.s ? q.yLocal : p.yLocal + ((q.yLocal - p.yLocal) * (s - p.s)) / (q.s - p.s);
  };
}

export function renderSectionSvg(spec, terrain = {}, options = {}) {
  const axis = options.axis === 'long' ? 'long' : 'cross';
  const d = sectionDrawing(spec, axis, groundAlong(spec, terrain, options.placement));
  return compose(axis, axis === 'long' ? 'Längsschnitt B–B durch Haustür und Treppen' : 'Querschnitt A–A durch die U-Treppe',
    'Geschnittene Wände, Decken und Dach in ihrer tatsächlichen Höhe, dahinter die Ansicht mit Fenstern, Türen und Treppen.', d);
}
