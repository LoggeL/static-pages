// Das neue Haus im Lageplan als Dachaufsicht, mit Außentreppen und Gartenstufe (aus HOUSE_SPEC).
// Gezeichnet in Planmaßen (u, v); die Matrix setzt sie nach placement in die Welt.
import './house.css';
import { HOUSE_SPEC as spec } from '../../house/spec.js';
import { SUN, SHADE, line, ring, path, tex, sweep } from './site-art.js';
import { dimension, fmt } from './dims.js';

const { length: L, width: W } = spec.footprint;
const box = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
const rect = (u0, v0, u1, v1, cls) => path(ring(box(u0, v0, u1, v1)), cls);

export function roofMarkup({ placement }) {
  const tf = placement.transform, { cos, sin, cx, cz } = tf;
  const [u0, v0, u1, v1] = spec.roof.eaveRectPlan;
  const mid = W / 2;
  const e = tf.cx - (L / 2) * cos - (W / 2) * sin, f = cz + (L / 2) * sin - (W / 2) * cos;
  // Schattenrichtung aus der Welt ins Hauslokal drehen
  const sh = [SHADE[0] * cos - SHADE[1] * sin, SHADE[0] * sin + SHADE[1] * cos];
  // Welche Dachseite liegt in der Sonne? Normale der Hofseite in der Welt = (sin, cos)
  const hofLit = sin * SUN[0] + cos * SUN[1] > 0;
  const eave = box(u0, v0, u1, v1);
  const { side, garden, main } = spec.entrance;
  const stair = [side.stair.bottomPad, ...side.stair.steps, side.landing];
  const stairD = stair.map((q) => ring(box(q.u0, q.v0, q.u1, q.v1))).join('');
  const rails = side.railingSegments.map((r) => line([[r.u0, r.v0], [r.u1, r.v1]])).join('');

  let courses = '';
  for (let v = v0 + 0.27; v < mid - 0.1; v += 0.27) courses += line([[u0, v], [u1, v]]);
  for (let v = v1 - 0.27; v > mid + 0.1; v -= 0.27) courses += line([[u0, v], [u1, v]]);
  let caps = '';
  for (let u = u0 + 0.4; u < u1; u += 0.4) caps += line([[u, mid - 0.11], [u, mid + 0.11]]);

  const door = main.plan[1];
  let s = `<g class="house" transform="matrix(${cos} ${-sin} ${sin} ${cos} ${e} ${f})">`;
  s += `<defs><pattern id="pl-tiles" width=".3" height=".54" patternUnits="userSpaceOnUse"><path class="tile-joint" d="M.08 0V.27M.23 .27V.54"/></pattern></defs>`;
  const shade = (k) => path(sweep(eave, sh[0] * k, sh[1] * k), 'sh');
  s += `<g class="shadow">${shade(3.4)}${shade(2)}</g>`;
  // Außentreppe Hof (unter dem Dachüberstand) und Gartenstufe
  s += path(stairD, 'stone') + path(rails, 'rail') + garden.steps.map((q) => rect(q.u0, q.v0, q.u1, q.v1, 'stone')).join('');
  // Dachflächen
  s += rect(u0, v0, u1, mid, hofLit ? 'roof dim' : 'roof lit') + rect(u0, mid, u1, v1, hofLit ? 'roof lit' : 'roof dim');
  s += path(courses, 'courses') + tex(ring(eave), 'pl-tiles');
  // Ortgänge, Rinnen: Hof außen vorgehängt, Grenzwand innenliegend (kein Überstand)
  s += rect(u0, v0, u0 + 0.14, v1, 'verge') + rect(u1 - 0.14, v0, u1, v1, 'verge');
  s += rect(u0, v0 + 0.02, u1, v0 + 0.14, 'gutter') + rect(u0, v1, u1, v1 + 0.11, 'gutter');
  s += path(line([[u0, mid], [u1, mid]]), 'ridge-case') + path(line([[u0, mid], [u1, mid]]), 'ridge-cap') + path(caps, 'courses ridge-ticks');
  s += path(ring(eave), 'outline');
  // verdeckte Kanten unter dem Dach: Außenwand und Treppe
  s += path(ring(box(0, 0, L, W)), 'hidden') + path(ring(box(stair[0].u0, W, side.landing.u1, Math.min(v1, stair[0].v1))), 'hidden');
  // Eingang an der Gasse
  s += path(`${line([[-0.95, door], [-0.12, door]])}${line([[-0.4, door - 0.22], [-0.08, door], [-0.4, door + 0.22]])}`, 'entry');
  return `${s}</g>`;
}

export function roofAnno({ placement, cam, screen, layers }) {
  const tf = placement.transform;
  const at = (u, v) => screen(...tf.toWorldXZ(u - L / 2, v - W / 2));
  const out = { svg: '', boxes: [] };
  if (layers.dimensions && L / cam.mpp > 110) {
    dimension(at(0, 0), at(L, 0), pick(at, [0, 0], [L, 0], [L / 2, -1]) * 26, `${fmt(L)} m`, out);
    dimension(at(L, 0), at(L, W), pick(at, [L, 0], [L, W], [L + 1, W / 2]) * 30, `${fmt(W)} m`, out);
  }
  if (layers.labels && W / cam.mpp > 90) {
    const [x, y] = at(-1.2, spec.entrance.main.plan[1]);
    const [ax, ay] = at(0, spec.entrance.main.plan[1]);
    const d = Math.hypot(x - ax, y - ay) || 1;
    const lx = ax + (x - ax) / d * (d + 24), ly = ay + (y - ay) / d * (d + 24);
    out.svg += `<text class="anno-t" x="${lx}" y="${ly}">Eingang</text>`;
    out.boxes.push([lx - 26, ly - 8, 52, 16]);
  }
  // Dach als weiches Hindernis: nur Maße und der Kanalkonflikt dürfen darauf liegen
  const roof = spec.roof.eaveRectPlan;
  const corners = [at(roof[0], roof[1]), at(roof[2], roof[1]), at(roof[2], roof[3]), at(roof[0], roof[3])];
  const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]);
  out.boxes.push([Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), true]);
  if (layers.labels && W / cam.mpp > 170) {
    const [x, y] = at(L * 0.5, W * 0.25);
    out.svg += `<text class="roof-t" x="${x}" y="${y}">Satteldach ${spec.roof.pitchDeg}°</text>`;
    out.boxes.push([x - 46, y - 9, 92, 18]);
  }
  return out;
}

// Vorzeichen des Versatzes, sodass die Maßlinie auf der Seite von `outside` liegt
function pick(at, a, b, outside) {
  const p = at(...a), q = at(...b), o = at(...outside);
  return (q[0] - p[0]) * (o[1] - p[1]) - (q[1] - p[1]) * (o[0] - p[0]) > 0 ? 1 : -1;
}
