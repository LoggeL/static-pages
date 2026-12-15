// Zeichnung des Lageplans: Gelände, Gasse, Flurstücke, Bestand mit Dächern, Grenzen, Baugrenze, Kanal.
// Alles in Weltmetern (x rechts, z unten); Linien bleiben per non-scaling-stroke bildschirmfein (plan.css).
// Sämtliche Geometrie kommt aus scene.json, ground.json und placement – hier stehen keine eigenen Maße.
import { OFFICIAL_BAUGRENZE, baugrenzeZAt } from '../../core/baugrenze.js';

// Nachmittagssonne (Richtung zur Sonne in x/z); Schatten fallen entgegengesetzt
export const SUN = [0.45, -0.89];
export const SHADE = [-SUN[0], -SUN[1]];
const NHN = 314.38;

const r3 = (v) => Math.round(v * 1000) / 1000;
export const line = (pts) => `M${pts.map((p) => `${r3(p[0])} ${r3(p[1])}`).join('L')}`;
export const ring = (pts) => `${line(pts)}Z`;
export const path = (d, cls, extra = '') => (d ? `<path class="${cls}" d="${d}"${extra}/>` : '');
const xz = (p) => [p[0], p[2]];
// Musterfüllung als Attribut: url(#…) aus einer CSS-Datei wäre nicht verlässlich
export const tex = (d, id) => (d ? `<path d="${d}" fill="url(#${id})"/>` : '');

// Teil eines Polygons mit f(p) ≥ 0 (Sutherland–Hodgman)
export function clipHalf(poly, f) {
  const out = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) {
      const t = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  });
  return out;
}
const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const oriented = (p) => (area(p) < 0 ? [...p].reverse() : p);
// Schlagschatten: Grundriss entlang o verschoben (Vereinigung aller überstrichenen Flächen, nonzero)
export function sweep(poly, ox, oz) {
  const off = poly.map((p) => [p[0] + ox, p[1] + oz]);
  let d = ring(oriented(poly)) + ring(oriented(off));
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    d += ring(oriented([a, b, [b[0] + ox, b[1] + oz], [a[0] + ox, a[1] + oz]]));
  });
  return d;
}
// zwei Lagen ergeben einen weichen Rand ohne Weichzeichner
export const shadow = (poly, len, o = SHADE) => `<g class="shadow">${path(sweep(poly, o[0] * len, o[1] * len), 'sh')}${path(sweep(poly, o[0] * len * 0.6, o[1] * len * 0.6), 'sh')}</g>`;

const parcel = (cfg, n) => cfg.boundaries.find((b) => b.name === `Flurstück ${n}`);

// Die Gasse: der Streifen zwischen den Grenzlinien vor der Straßenfront von Flurstück 214
export function streetPolygon(cfg) {
  const p = parcel(cfg, 214)?.corners?.map(xz);
  if (!p) return null;
  const segs = [];
  for (const b of cfg.boundaries) {
    for (const l of [...(b.points ? [[...b.points, b.points[0]]] : []), ...(b.lines || [])]) {
      for (let i = 1; i < l.length; i++) segs.push([xz(l[i - 1]), xz(l[i])]);
    }
  }
  const [b, a] = [p[1], p[2]]; // Straßenkante: Ecke Hof → Ecke Grenzwand
  const axis = (x) => a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]) + 1.9;
  const at = (x) => {
    let n = -Infinity, s = Infinity;
    const mid = axis(x);
    for (const [u, v] of segs) {
      if ((u[0] - x) * (v[0] - x) > 0 || u[0] === v[0]) continue;
      const z = u[1] + ((x - u[0]) / (v[0] - u[0])) * (v[1] - u[1]);
      if (z < mid && z > n) n = z;
      if (z >= mid && z < s) s = z;
    }
    return s - n > 1.5 && s - n < 8 ? [x, n, s] : null;
  };
  const cols = [];
  for (const dir of [-1, 1]) {
    for (let x = a[0] + (dir < 0 ? 0.2 : 0.7); ; x += dir * 0.5) {
      const c = at(x);
      if (!c) break;
      cols[dir < 0 ? 'unshift' : 'push'](c);
    }
  }
  return cols.length > 2 ? { north: cols.map((c) => [c[0], c[1]]), south: cols.map((c) => [c[0], c[2]]), axis, x0: cols[0][0], x1: cols.at(-1)[0] } : null;
}

// Höhenlinien (1 m, m ü. NHN) aus dem Bodenraster: geglättet auf 1-m-Zellen, Marching Squares
let contourCache = null;
function contours(g) {
  if (contourCache?.g === g) return contourCache;
  const nx = g.cols >> 1, ny = g.rows >> 1, cell = g.cell * 2;
  let v = new Float32Array(nx * ny);
  for (let i = 0; i < ny; i++) {
    for (let j = 0; j < nx; j++) {
      let s = 0, n = 0;
      for (const k of [0, 1, g.cols, g.cols + 1]) {
        const c = 2 * i * g.cols + 2 * j + k;
        if (g.Q[c]) { s += g.H[c]; n++; }
      }
      v[i * nx + j] = n ? s / n + NHN : NaN;
    }
  }
  for (let pass = 0; pass < 6; pass++) {
    const out = v.slice();
    for (let i = 1; i < ny - 1; i++) {
      for (let j = 1; j < nx - 1; j++) {
        const c = i * nx + j;
        if (Number.isNaN(v[c])) continue;
        let s = 0, n = 0;
        for (const k of [c, c - 1, c + 1, c - nx, c + nx]) if (!Number.isNaN(v[k])) { s += v[k]; n++; }
        out[c] = s / n;
      }
    }
    v = out;
  }
  let d = '', major = '';
  const labels = [];
  const X = (j) => g.x0 + (j + 0.5) * cell, Z = (i) => g.z0 + (i + 0.5) * cell;
  for (let level = 300; level < 340; level++) {
    let seg = '', best = null;
    for (let i = 0; i < ny - 1; i++) {
      for (let j = 0; j < nx - 1; j++) {
        const c = i * nx + j;
        const q = [v[c], v[c + 1], v[c + nx + 1], v[c + nx]];
        if (q.some(Number.isNaN)) continue;
        const corner = [[X(j), Z(i)], [X(j + 1), Z(i)], [X(j + 1), Z(i + 1)], [X(j), Z(i + 1)]];
        const hit = [];
        for (let e = 0; e < 4; e++) {
          const a = q[e], b = q[(e + 1) % 4];
          if ((a >= level) === (b >= level)) continue;
          const t = (level - a) / (b - a), p = corner[e], n = corner[(e + 1) % 4];
          hit.push([p[0] + (n[0] - p[0]) * t, p[1] + (n[1] - p[1]) * t]);
        }
        for (let k = 0; k + 1 < hit.length; k += 2) {
          seg += line([hit[k], hit[k + 1]]);
          // Beschriftung dort, wo die Linie westlich der Grundstücke verläuft
          const off = Math.abs(hit[k][0] + 17);
          if (!best || off < best.off) best = { off, at: hit[k], level };
        }
      }
    }
    if (level % 5 === 0) major += seg; else d += seg;
    if (seg && best.off < 2) labels.push(best);
  }
  contourCache = { g, d, major, labels };
  return contourCache;
}

const DEFS = `<defs>
<radialGradient id="pl-fadeg"><stop offset=".55" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>
<mask id="pl-fade" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#pl-fadeg)"/></mask>
<pattern id="pl-lawn" width="1.3" height="1.3" patternUnits="userSpaceOnUse"><path class="tuft" d="M.2.42l.03-.13M.25.43l.09-.1M.17.42l-.05-.09M.86 1.02l.02-.12M.9 1.03l.08-.09M.82 1.01l-.05-.08M.93.3h.02M.4 1.14h.02M1.14.68h.02M.55.7h.02"/></pattern>
<pattern id="pl-pave" width=".9" height=".6" patternUnits="userSpaceOnUse"><path class="joint" d="M0 0H.9M0 .3H.9M.2 0V.3M.65 .3V.6"/></pattern>
<pattern id="pl-street" width="1.1" height="1.1" patternUnits="userSpaceOnUse"><path class="grit" d="M.1.2h.02M.6.1h.02M.35.55h.02M.9.45h.02M.15.85h.02M.7.8h.02M.5.98h.02M1 .95h.02"/></pattern>
<pattern id="pl-hatch" width=".3" height=".3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path class="hatch" d="M0 0V.3"/></pattern>
</defs>`;

// Bestandsgebäude mit Satteldach entlang der längsten Kante (Nebengebäude flach)
function building(b) {
  const poly = b.points.map(xz);
  let best = 0, u = [1, 0];
  poly.forEach((a, i) => {
    const n = poly[(i + 1) % poly.length], l = Math.hypot(n[0] - a[0], n[1] - a[1]);
    if (l > best) { best = l; u = [(n[0] - a[0]) / l, (n[1] - a[1]) / l]; }
  });
  let n = [-u[1], u[0]];
  if (n[0] * SUN[0] + n[1] * SUN[1] < 0) n = [-n[0], -n[1]]; // n zeigt zur besonnten Seite
  const across = poly.map((p) => p[0] * n[0] + p[1] * n[1]);
  const mid = (Math.min(...across) + Math.max(...across)) / 2;
  const f = (p) => p[0] * n[0] + p[1] * n[1] - mid;
  const own = b.own ? ' own' : '';
  if (b.kind === 'side') return path(ring(poly), `bld flat${own}`);
  const lit = clipHalf(poly, f), shade = clipHalf(poly, (p) => -f(p));
  const cross = [];
  poly.forEach((a, i) => {
    const c = poly[(i + 1) % poly.length], fa = f(a), fc = f(c);
    if ((fa >= 0) !== (fc >= 0)) { const t = fa / (fa - fc); cross.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]); }
  });
  cross.sort((p, q) => p[0] * u[0] + p[1] * u[1] - q[0] * u[0] - q[1] * u[1]);
  // Ziegelreihen parallel zum First
  let courses = '';
  const lo = Math.min(...across), hi = Math.max(...across);
  for (let k = mid - 0.45 * Math.floor((mid - lo) / 0.45); k < hi; k += 0.45) {
    const hits = [];
    poly.forEach((a, i) => {
      const c = poly[(i + 1) % poly.length], fa = a[0] * n[0] + a[1] * n[1] - k, fc = c[0] * n[0] + c[1] * n[1] - k;
      if ((fa >= 0) !== (fc >= 0)) { const t = fa / (fa - fc); hits.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]); }
    });
    hits.sort((p, q) => p[0] * u[0] + p[1] * u[1] - q[0] * u[0] - q[1] * u[1]);
    for (let i = 0; i + 1 < hits.length; i += 2) courses += line([hits[i], hits[i + 1]]);
  }
  return path(ring(lit), `bld lit${own}`) + path(ring(shade), `bld dim${own}`) + path(courses, 'courses')
    + (cross.length > 1 ? path(line([cross[0], cross.at(-1)]), 'ridge') : '') + path(ring(poly), `bld edge${own}`);
}

// Untergrund: alles unter dem neuen Haus. Im Grundriss (floor) nur die gedämpfte Umgebung.
export function siteMarkup(c, floor) {
  const { cfg, layers, scope, ground, placement } = c;
  // „Nur Haus“: kein Grundstück, keine Nachbarn, keine Leitungen
  if (scope === 'house') return `${DEFS}<g class="pl-site"></g>`;
  const p214 = parcel(cfg, 214), p213 = parcel(cfg, 213), p215 = parcel(cfg, 215);
  const lawn = layers.vegetation ? ' lawn' : ' lawn bare';
  const fillLawn = (poly) => path(ring(poly), lawn) + (layers.vegetation ? tex(ring(poly), 'pl-lawn') : '');
  const fillPave = (poly) => (poly.length > 2 ? path(ring(poly), 'pave') + tex(ring(poly), 'pl-pave') : '');
  let s = DEFS + '<g class="pl-site">';

  if (ground && !floor) {
    const k = contours(ground);
    // zum Rand des Bodenmodells hin ausblenden, sonst endet es als hartes Rechteck
    s += `<g mask="url(#pl-fade)">${path(k.d, 'contour')}${path(k.major, 'contour major')}</g>`;
  }
  const street = streetPolygon(cfg);
  if (street) {
    const poly = [...street.north, ...[...street.south].reverse()];
    s += path(ring(poly), 'street') + tex(ring(poly), 'pl-street') + path(line(street.north) + line(street.south), 'curb');
  }

  // Flurstücke: Garten hinter dem Haus, Hof und Vorfläche gepflastert
  if (p215?.points) s += fillLawn(p215.points.map(xz));
  if (p214?.points) {
    const poly = p214.points.map(xz);
    const tf = placement?.transform;
    if (tf) {
      const end = Math.max(...placement.cornersXZ.map((q) => tf.toLocalXZ(q[0], q[1])[0]));
      const u = (q) => end + 0.6 - tf.toLocalXZ(q[0], q[1])[0];
      s += fillLawn(clipHalf(poly, (q) => -u(q))) + fillPave(clipHalf(poly, u));
    } else s += fillLawn(poly);
  }
  if (p213?.points) {
    const poly = p213.points.map(xz);
    const own = cfg.buildings.find((b) => b.own);
    if (own) {
      const z0 = Math.min(...own.points.map((q) => q[2]));
      s += fillLawn(clipHalf(poly, (q) => z0 - q[1])) + fillPave(clipHalf(poly, (q) => q[1] - z0));
    } else s += fillLawn(poly);
  }

  if (layers.aerial && !floor) s += aerial(c);

  for (const b of cfg.boundaries) {
    if (b.lines && layers.bounds) s += path(b.lines.map((l) => line(l.map(xz))).join(''), 'nbline');
  }
  if (layers.buildings) {
    const list = cfg.buildings;
    if (!floor) s += list.map((b) => shadow(b.points.map(xz), b.kind === 'side' ? 1.3 : 2.8)).join('');
    s += list.map(building).join('');
  }

  if (!floor) {
    if (layers.baugrenze) s += baugrenze(cfg);
    if (layers.sewer) s += corridor(c);
    if (layers.bounds) {
      let thin = '', main = '', dots = '';
      for (const b of [p215, p213, p214]) {
        if (!b?.points) continue;
        const d = ring(b.points.map(xz));
        if (b === p214) main += d; else thin += d;
        dots += (b.corners || []).map((q) => `M${r3(q[0])} ${r3(q[2])}h0`).join('');
      }
      s += path(thin, 'bound') + path(main, 'bound-glow') + path(main, 'bound main')
        + path(dots, 'corner') + path(dots, 'corner-in');
    }
  }
  return `${s}</g>`;
}

function baugrenze(cfg) {
  const corners = parcel(cfg, 214)?.corners;
  if (!corners) return '';
  const xs = corners.map((q) => q[0]);
  const bg = OFFICIAL_BAUGRENZE;
  const dz = bg.uncertainty_m * Math.hypot(1, bg.equation.slope);
  const ax = [Math.min(...xs) - 0.6, (Math.min(...xs) + Math.max(...xs)) / 2, Math.max(...xs) + 0.6];
  const at = (o) => ax.map((x) => [x, baugrenzeZAt(x, bg) + o]);
  return path(ring([...at(dz), ...at(-dz).reverse()]), 'bg-band') + path(line(at(0)), 'bg-line');
}

// Schutzstreifen ±corridor: breiter Strich mit runden Enden plus gestrichelte Ränder
function corridor({ cfg, corridor: half }) {
  if (!(half > 0)) return '';
  let axis = '', edges = '';
  for (const p of cfg.sewer.pipes) {
    const pts = p.points.map(xz);
    axis += line(pts);
    for (const side of [1, -1]) {
      edges += line(pts.map((q, i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [q[0] - side * half * (b[1] - a[1]) / l, q[1] + side * half * (b[0] - a[0]) / l];
      }));
    }
  }
  return `<g class="corridor"><path d="${axis}" stroke-width="${2 * half}"/></g>${path(edges, 'corridor-edge')}`;
}

// Über dem neuen Haus: Konfliktfläche, Kanal, Schächte, Hausanschlüsse
export function siteTop(c) {
  const { cfg, layers, placement, scope } = c;
  if (scope === 'house') return '';
  let s = '<g class="pl-site">';
  if (layers.sewer) {
    const cf = placement?.sewer.conflictPolyXZ;
    if (cf && layers.house) s += path(ring(cf), 'conflict') + tex(ring(cf), 'pl-hatch');
    const conns = cfg.sewer.connections.map((l) => line(l.map(xz))).join('');
    const pipes = cfg.sewer.pipes.map((p) => line(p.points.map(xz))).join('');
    const holes = cfg.sewer.manholes.map((m) => `M${r3(m.at[0])} ${r3(m.at[2])}h0`).join('');
    s += path(conns, 'conn') + path(pipes, 'pipe-case') + path(pipes, 'pipe')
      + path(holes, 'hole') + path(holes, 'hole-in') + path(holes, 'hole-dot');
  }
  return `${s}</g>`;
}

// Orthofoto (nur auf Wunsch): sichtbare Kacheln der passenden Stufe
function aerial(c) {
  const { cfg, base, cam, w, h, dpr } = c;
  const im = cfg.map.image;
  let li = 0;
  im.levels.forEach((L, i) => { if (im.res * L.f <= (1.3 * cam.mpp) / dpr) li = i; });
  const L = im.levels[li], size = im.res * L.f * im.tile;
  const [bx, , bz] = im.bounds;
  const mx = w * cam.mpp, mz = h * cam.mpp;
  let s = '<g class="photo">';
  for (const [tx, ty] of L.tiles) {
    const x = bx + tx * size, z = bz + ty * size;
    if (x > cam.a + mx || x + size < cam.a - mx || z > cam.b + mz || z + size < cam.b - mz) continue;
    const pw = Math.min(im.tile + im.overlap, L.size[0] - tx * im.tile) * im.res * L.f;
    const ph = Math.min(im.tile + im.overlap, L.size[1] - ty * im.tile) * im.res * L.f;
    s += `<image href="${base}scene/${im.dir}t${L.f}_${tx}_${ty}.webp?v=${im.version}" x="${r3(x)}" y="${r3(z)}" width="${r3(pw)}" height="${r3(ph)}" preserveAspectRatio="none"/>`;
  }
  return `${s}</g>`;
}

// Bildschirmfeste Beschriftungen des Lageplans: Gassenname, Höhen, Hausmaße
export function siteAnno(c, roofMod) {
  const { cfg, layers, placement, ground, cam, w, screen, scope } = c;
  let svg = '';
  const boxes = [];
  const street = layers.labels && scope !== 'house' && streetPolygon(cfg);
  if (street) {
    // der Name wandert mit dem Ausschnitt, bleibt aber auf der Gasse
    const x = Math.min(street.x1 - 5, Math.max(street.x0 + 5, cam.a + Math.min(9, w * cam.mpp * 0.28)));
    const [sx, sy] = screen(x, street.axis(x) + 1.35);
    const size = Math.min(15, Math.max(9, 0.9 / cam.mpp));
    const deg = Math.atan2(street.axis(x + 1) - street.axis(x), 1) * 180 / Math.PI;
    svg += `<text class="street-name" x="${sx}" y="${sy}" font-size="${size}" transform="rotate(${deg} ${sx} ${sy})">DAUTENGASSE</text>`;
    boxes.push([sx - size * 4.6, sy - size, size * 9.2, size * 1.6]);
  }
  if (ground && layers.labels && scope !== 'house' && cam.mpp < 0.11) {
    for (const l of contours(ground).labels) {
      const [sx, sy] = screen(l.at[0], l.at[1]);
      svg += `<text class="contour-label" x="${sx}" y="${sy}">${l.level}</text>`;
    }
  }
  if (roofMod && placement && layers.house) {
    const a = roofMod.roofAnno(c);
    svg += a.svg;
    boxes.push(...a.boxes);
  }
  return { svg, boxes };
}

// Nordpfeil: Welt-+Z zeigt laut Kataster auf 58° (Dautengasse), Norden liegt im Lageplan also bei 122°
export function northArrow(tf) {
  const deg = 122 + (tf ? Math.atan2(tf.sin, tf.cos) * 180 / Math.PI : 0);
  return `<svg width="40" height="52" viewBox="-20 -20 40 52" aria-label="Nordpfeil"><circle r="17"/><g transform="rotate(${deg})"><path class="n" d="M0-14L5.5 8L0 4Z"/><path class="s" d="M0-14L-5.5 8L0 4Z"/></g><text y="29">N</text></svg>`;
}
