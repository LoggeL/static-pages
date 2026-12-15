// Nachbargebäude als ruhige Modellkörper: echter Grundriss, angenommene Höhe, einfaches Satteldach.
// Höhen sind nicht bekannt; die Körper bleiben bewusst niedrig, gedeckt und ohne Fenster.
// Verdeckt eines das Haus, wird es niedrig aufgeschnitten gezeigt. Durchsichtige Körper würden
// Schleier und Kanten über unsere Fassade legen.
import * as THREE from 'three';
import { ptInPoly } from '../../../core/site.js';
import { PALETTE } from '../../../ui/palette.js';
import { geometryFrom, partition, drape, ribbons, resample } from './geometry.js';
import { ringSegments, bbox } from './layout.js';

const EDGE_INSET = 0.5;
const CUT = 0.42; // Schnitthöhe über Gelände: verdeckt auch flach gesehen kaum den Sockel des Hauses
const WALL = 0.32;
const REACH = 24;

function clipToRect(poly, r) {
  const planes = [
    (p) => p[0] - r.x0, (p) => r.x1 - p[0], (p) => p[1] - r.z0, (p) => r.z1 - p[1],
  ];
  let out = poly;
  for (const f of planes) {
    const next = [];
    for (let i = 0; i < out.length; i++) {
      const a = out[i], b = out[(i + 1) % out.length];
      const fa = f(a), fb = f(b);
      if (fa >= 0) next.push(a);
      if ((fa >= 0) !== (fb >= 0)) {
        const t = fa / (fa - fb);
        next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    out = next;
    if (!out.length) break;
  }
  return out;
}

const area = (p) => p.reduce((s, a, i) => {
  const b = p[(i + 1) % p.length];
  return s + (a[0] * b[1] - b[0] * a[1]) / 2;
}, 0);

// Kleinstes umschließendes Rechteck; u ist die lange Achse (Firstrichtung).
function orientedBox(pts) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.5) continue;
    const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], v = [-u[1], u[0]];
    const pu = pts.map((p) => p[0] * u[0] + p[1] * u[1]), pv = pts.map((p) => p[0] * v[0] + p[1] * v[1]);
    const u0 = Math.min(...pu), u1 = Math.max(...pu), v0 = Math.min(...pv), v1 = Math.max(...pv);
    const size = (u1 - u0) * (v1 - v0);
    if (!best || size < best.size) {
      const mu = (u0 + u1) / 2, mv = (v0 + v1) / 2;
      const c = [u[0] * mu + v[0] * mv, u[1] * mu + v[1] * mv];
      const long = u1 - u0 >= v1 - v0;
      best = { size, c, u: long ? u : v, hu: (long ? u1 - u0 : v1 - v0) / 2, hv: (long ? v1 - v0 : u1 - u0) / 2 };
    }
  }
  return best;
}

function face(buf, a, b, c) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const len = Math.hypot(...n);
  if (len < 1e-5) return;
  for (const p of [a, b, c]) {
    buf.pos.push(...p);
    buf.nor.push(n[0] / len, n[1] / len, n[2] / len);
    // Meter-UV: waagerecht entlang der Fläche, senkrecht Höhe bzw. Dachneigung
    buf.uv.push(Math.abs(n[0]) > Math.abs(n[2]) ? p[2] : p[0], Math.abs(n[1] / len) > 0.3 ? Math.hypot(p[0], p[2]) : p[1]);
  }
}

function massing(ring, height, index) {
  const samples = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5));
    for (let k = 0; k < n; k++) samples.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  const grounds = samples.map(([x, z]) => height(x, z));
  const floor = grounds.reduce((s, y) => s + y, 0) / grounds.length;
  const bottom = Math.min(...grounds) - 0.25;
  const size = Math.abs(area(ring));
  const box = orientedBox(ring);
  const shed = size < 45;
  const jitter = [0, 0.35, -0.25, 0.2, -0.1][index % 5];
  const eave = floor + (shed ? 2.4 : 4.3) + jitter;
  const ridge = eave + Math.min(shed ? 0.9 : 2.3, box.hv * 0.68);

  const walls = { pos: [], nor: [], uv: [] }, roof = { pos: [], nor: [], uv: [] };
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const ab = [a[0], bottom, a[1]], bb = [b[0], bottom, b[1]], bt = [b[0], eave, b[1]], at = [a[0], eave, a[1]];
    face(walls, ab, bb, bt);
    face(walls, ab, bt, at);
  }
  const onRidge = (p) => {
    const t = Math.max(-box.hu, Math.min(box.hu, (p[0] - box.c[0]) * box.u[0] + (p[1] - box.c[1]) * box.u[1]));
    return [box.c[0] + box.u[0] * t, ridge, box.c[1] + box.u[1] * t];
  };
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 1) % samples.length];
    const ae = [a[0], eave, a[1]], be = [b[0], eave, b[1]], qa = onRidge(a), qb = onRidge(b);
    for (const tri of [[ae, be, qb], [ae, qb, qa]]) {
      const [p, q, r] = tri;
      const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
      const ny = u[2] * v[0] - u[0] * v[2];
      const len = Math.hypot(u[1] * v[2] - u[2] * v[1], ny, u[0] * v[1] - u[1] * v[0]);
      // senkrechte Dreiecke sind Giebel und gehören zur Wand
      face(Math.abs(ny) < len * 0.12 ? walls : roof, p, q, r);
    }
  }
  // Kanten ausdrücklich: Ecken, Traufe, First und Ortgänge (statt Dreiecksnähte zu erraten)
  const lines = [];
  const seg = (a, b) => lines.push(...a, ...b);
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const at = [a[0], eave, a[1]];
    seg([a[0], bottom, a[1]], at);
    seg(at, [b[0], eave, b[1]]);
    seg(at, onRidge(a));
  }
  seg([box.c[0] - box.u[0] * box.hu, ridge, box.c[1] - box.u[1] * box.hu], [box.c[0] + box.u[0] * box.hu, ridge, box.c[1] + box.u[1] * box.hu]);
  return { walls, roof, lines };
}

// Ecken mit sehr kurzen oder geraden Kanten entfernen, sonst überschlägt sich die Innenkontur.
function simplify(ring) {
  const out = ring.slice();
  for (let i = 0; i < out.length && out.length > 3; i++) {
    const a = out[(i + out.length - 1) % out.length], b = out[i], c = out[(i + 1) % out.length];
    const ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1];
    const lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz);
    if (lu < 0.6 || Math.abs(ux * vz - uz * vx) < 0.08 * lu * lv) { out.splice(i, 1); i = -1; }
  }
  return out;
}

// Um `t` nach innen versetzte Kontur (Gehrung, bei spitzen Ecken begrenzt).
function inset(ring, t) {
  const edges = ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    let n = [-d[1], d[0]];
    if (!ptInPoly([(a[0] + b[0]) / 2 + n[0] * 0.02, (a[1] + b[1]) / 2 + n[1] * 0.02], ring)) n = [-n[0], -n[1]];
    return { a, d, n };
  });
  return ring.map((p, i) => {
    const e = edges[(i + edges.length - 1) % edges.length], f = edges[i];
    const sum = [e.n[0] + f.n[0], e.n[1] + f.n[1]];
    const k = t / Math.max(0.35, 1 + e.n[0] * f.n[0] + e.n[1] * f.n[1]);
    return [p[0] + sum[0] * k, p[1] + sum[1] * k];
  });
}

// Ausgleichsebene durch die Geländehöhen am Umriss: ein Schnitt läuft gerade, nicht über jede Bodenwelle.
function groundPlane(ring, height) {
  const pts = resample([...ring, ring[0]], 0.5).map(([x, z]) => [x, height(x, z), z]);
  const mean = [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);
  let xx = 0, zz = 0, xz = 0, xy = 0, zy = 0;
  for (const p of pts) {
    const x = p[0] - mean[0], y = p[1] - mean[1], z = p[2] - mean[2];
    xx += x * x; zz += z * z; xz += x * z; xy += x * y; zy += z * y;
  }
  const det = xx * zz - xz * xz || 1;
  const gx = (xy * zz - zy * xz) / det, gz = (zy * xx - xy * xz) / det;
  return (x, z) => mean[1] + gx * (x - mean[0]) + gz * (z - mean[2]);
}

// Abgeschnittenes Gebäude wie im Architekturschnitt: niedrige Außenwände mit dunkler Schnittkante,
// dunklerer Boden mit zwei Dachhälften und gestrichelter Firstlinie. Alles folgt dem Gelände.
function cutGeometry(footprint, height, xs, zs) {
  const ring = simplify(footprint);
  const inner = inset(ring, WALL);
  const walls = { pos: [], nor: [], uv: [] }, rim = { pos: [], nor: [], uv: [] };
  const plane = groundPlane(ring, height);
  const foot = (p, up = 0) => [p[0], height(p[0], p[1]) + up, p[1]];
  // möglichst gerade, aber nie höher über dem Boden, als der Blick auf das Haus verträgt
  const top = (p) => {
    const g = height(p[0], p[1]);
    return [p[0], Math.max(g + 0.22, Math.min(g + CUT, plane(p[0], p[1]) + CUT - 0.06)), p[1]];
  };
  const quad = (buf, a, b, c, d) => {
    face(buf, a, b, c);
    face(buf, a, c, d);
  };
  const up = (buf, a, b, c, d) => {
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    if (ny >= 0) quad(buf, a, b, c, d);
    else quad(buf, a, d, c, b);
  };
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length;
    const n = Math.max(1, Math.ceil(Math.hypot(ring[j][0] - ring[i][0], ring[j][1] - ring[i][1]) / 0.5));
    for (let k = 0; k < n; k++) {
      const a = lerp(ring[i], ring[j], k / n), b = lerp(ring[i], ring[j], (k + 1) / n);
      const c = lerp(inner[i], inner[j], (k + 1) / n), d = lerp(inner[i], inner[j], k / n);
      quad(walls, foot(a, -0.15), foot(b, -0.15), top(b), top(a));
      quad(walls, foot(c), foot(d), top(d), top(c));
      up(rim, top(a), top(b), top(c), top(d));
    }
  }
  // Boden wie im Dachaufsichtsplan: zwei unterschiedlich getönte Hälften beidseits der Firstlinie
  const box = orientedBox(ring);
  const across = (x, z) => (z - box.c[1]) * box.u[0] - (x - box.c[0]) * box.u[1];
  const end = (s) => [box.c[0] + box.u[0] * s * (box.hu - WALL), box.c[1] + box.u[1] * s * (box.hu - WALL)];
  const floor = partition(xs, zs, [...ringSegments(inner), [end(-1.2), end(1.2)]],
    (x, z) => (!ptInPoly([x, z], inner) ? null : across(x, z) > 0 ? 'a' : 'b'), bbox(ring));
  return {
    walls: geometryFrom(walls.pos, walls.nor, walls.uv),
    rim: geometryFrom(rim.pos, rim.nor, rim.uv),
    // knapp unter Grenz- und Kanallinien, damit diese durchlaufen
    floorA: drape(floor.get('a') || [], height, 0.015),
    floorB: drape(floor.get('b') || [], height, 0.015),
    ridge: ribbons([[end(-1), end(1)]], 0.13, height, 0.08, { step: 0.2, dash: [0.7, 0.35], keep: (x, z) => ptInPoly([x, z], inner) }),
  };
}

export function createBuildings({ cfg, patch, height, xs, zs, materials, occlusion }) {
  const group = new THREE.Group();
  group.name = 'nachbargebaeude';
  const inner = { x0: patch.x0 + EDGE_INSET, x1: patch.x1 - EDGE_INSET, z0: patch.z0 + EDGE_INSET, z1: patch.z1 - EDGE_INSET };
  const items = [];
  const owned = [];
  const keep = (o) => { owned.push(o); return o; };

  const wallMat = keep(materials.get('neighbor').clone());
  // Dach ohne Ziegeltextur: ein blasses Modelldach lenkt nicht vom Entwurf ab
  const roofMats = ['#9c9589', '#a8998d'].map((color) => {
    const m = keep(materials.get('neighborRoof').clone());
    m.map = m.normalMap = m.roughnessMap = null;
    m.color.set(color);
    m.roughness = 0.95;
    return m;
  });
  // Schnittkante dunkel (wie angelegt im Plan), Boden gedeckt, damit es nicht wie ein Parkplatz wirkt
  const rimMat = keep(new THREE.MeshStandardMaterial({ color: '#6b6258', roughness: 1 }));
  const floorMats = ['#a39a8d', '#8f877a'].map((color) => keep(new THREE.MeshStandardMaterial({ color, roughness: 1 })));
  const ridgeMat = keep(new THREE.MeshStandardMaterial({ color: '#645b50', roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  const lineMat = keep(new THREE.LineBasicMaterial({ color: '#7d786c', transparent: true, opacity: 0.45 }));

  cfg.buildings.forEach((b, index) => {
    let ring = b.points.map((p) => [p[0], p[2]]);
    const full = Math.abs(area(ring));
    ring = clipToRect(ring, inner).filter((p, i, all) => Math.hypot(p[0] - all[(i + 1) % all.length][0], p[1] - all[(i + 1) % all.length][1]) > 0.05);
    // Am Rand angeschnittene Reste wären nur Splitter
    if (ring.length < 3 || Math.abs(area(ring)) < Math.max(14, full * 0.4)) return;
    if (area(ring) > 0) ring.reverse(); // von oben gegen den Uhrzeigersinn
    const { walls, roof, lines } = massing(ring, height, index);
    const cut = cutGeometry(ring, height, xs, zs);
    const name = b.name || 'Nachbargebäude';

    const assemble = (parts, extra) => {
      const node = new THREE.Group();
      for (const [geometry, material] of parts) {
        const m = new THREE.Mesh(keep(geometry), material);
        m.castShadow = true;
        m.receiveShadow = true;
        m.name = name;
        Object.assign(m.userData, extra);
        node.add(m);
      }
      group.add(node);
      return node;
    };
    const whole = assemble(
      [[geometryFrom(walls.pos, walls.nor, walls.uv), wallMat], [geometryFrom(roof.pos, roof.nor, roof.uv), roofMats[index % 2]]],
      {},
    );
    whole.add(new THREE.LineSegments(keep(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3))), lineMat));
    // Messen im aufgeschnittenen Gebäude soll das Gelände darunter treffen
    const low = assemble([[cut.walls, wallMat], [cut.rim, rimMat], [cut.floorA, floorMats[0]], [cut.floorB, floorMats[1]], [cut.ridge, ridgeMat]], { noPick: true });
    low.visible = false;
    items.push({ ring, whole, low });
  });

  return {
    group,
    setViewDirection(dx, dz) {
      for (const item of items) {
        const blocks = occlusion(item.ring, dx, dz, REACH);
        item.whole.visible = !blocks;
        item.low.visible = blocks;
      }
    },
    dispose() { owned.forEach((o) => o.dispose()); },
  };
}
