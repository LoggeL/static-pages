// Leitungen über den Grundrissen im Plan-Dialog, in der Grafik der Plan-Ansicht (house.css).
import { systems } from './services.js';

const esc = (s) => String(s)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');

const ORDER = { supply: 0, junction: 1, outlet: 2, riser: 3 };

function project2D(points) {
  const out = [];
  for (const [u, v] of points) {
    const prev = out.at(-1);
    if (!prev || prev[0] !== u || prev[1] !== v) out.push([u, v]);
  }
  return out;
}

const circle = (u, v, r, cls) => '<circle class="' + cls + '" cx="' + u + '" cy="' + v + '" r="' + r + '"/>';

export function servicePlanMarkup(design, floor, active) {
  const routes = design.routes
    .filter((r) => active[r.system] && (r.level === floor || (floor === 'eg' && r.level === 'site')))
    .sort((a, b) => (ORDER[a.mark] ?? 1) - (ORDER[b.mark] ?? 1));
  const stations = design.stations.filter((st) => floor === st.level && active[st.system]);
  if (!routes.length && !stations.length) return '';

  const paths = [];
  for (const r of routes) {
    const sys = systems[r.system];
    const projected = project2D(r.points);
    const [u, v] = projected.at(-1);
    let strokes = '';
    if (projected.length >= 2) {
      const d = 'M' + projected.map((p) => p.join(' ')).join('L');
      strokes = '<path class="svc-case" d="' + d + '"/><path class="svc ' + r.system + '" d="' + d + '"/>';
    }
    let marker = '';
    if (r.mark === 'outlet') {
      marker = circle(u, v, 0.06, 'svc-end ' + r.system);
    } else if (r.mark === 'riser') {
      marker = circle(u, v, 0.1, 'svc-end ' + r.system) + circle(u, v, 0.035, 'svc-dot ' + r.system);
    }
    if (r.level === 'site') {
      const [x, y] = projected[0];
      marker += '<path class="svc-end ' + r.system + '" d="M' + x + ' ' + (y - .11) + 'l.11 .11l-.11 .11l-.11 -.11Z"/>';
    }
    paths.push(
      '<g data-service="' + r.system + '" data-route="' + esc(r.id) + '">' +
      '<title>' + esc(sys.title + ' · ' + r.label) + '</title>' +
      strokes + marker + '</g>'
    );
  }
  // Zähler und Verteiler bleiben in jeder Größe gleich groß (Inhalt in px, plan2d.fitDrawing skaliert)
  for (const st of stations) {
    const [x, y] = st.point;
    paths.push(
      '<g class="station ' + st.system + ' px-mark" data-u="' + x + '" data-v="' + y + '" transform="translate(' + x + ' ' + y + ') scale(.02)" data-station="' + esc(st.id) + '" data-service="' + st.system + '">' +
      '<title>' + esc(st.label) + '</title>' +
      '<circle r="9"/><text>' + esc(st.id) + '</text>' +
      '</g>'
    );
  }
  return '<g data-layer="services">' + paths.join('') + '</g>';
}
