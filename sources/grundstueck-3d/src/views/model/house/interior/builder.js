// Sammelt Geometrie in Plankoordinaten (u, v, Höhe) und fasst sie je Geschoss, Schicht und
// Material zu einem Mesh zusammen, damit wenige Zeichenaufrufe reichen.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const UP = new THREE.Vector3(0, 1, 0);
// Sehr ähnliche Oberflächen teilen sich ein Mesh
const ALIAS = { appliance: 'zinc' };
const FURN_ALIAS = { windowFrame: 'kitchenFront', stairWood: 'wood' };
const SERVICE_ALIAS = { windowFrame: 'ceramic', darkGlass: 'steel' };

export function createBuilder({ length, width, low }) {
  const buckets = new Map();
  const X = (u) => u - length / 2;
  const Z = (v) => v - width / 2;
  // Punkt [u, v, y] in Haus-lokale Koordinaten
  const P = (p) => new THREE.Vector3(X(p[0]), p[2], Z(p[1]));

  function push(level, layer, name, geo) {
    let mat = ALIAS[name] || name;
    if (layer.startsWith('furn')) mat = FURN_ALIAS[mat] || mat;
    if (layer.startsWith('svc-')) mat = SERVICE_ALIAS[mat] || mat;
    const key = `${level}:${layer}:${mat}`;
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { level, layer, mat, geos: [] }));
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    }
    g.clearGroups();
    b.geos.push(g);
  }

  function prismGeometry(poly, bottom, top) {
    let pts = poly.map(([u, v], i) => ({
      x: X(u), z: Z(v),
      y0: typeof bottom === 'function' ? bottom(u, v, i) : bottom,
      y1: typeof top === 'function' ? top(u, v, i) : top,
    }));
    let area = 0;
    pts.forEach((a, i) => { const c = pts[(i + 1) % pts.length]; area += a.x * c.z - c.x * a.z; });
    if (area > 0) pts = pts.slice().reverse(); // gegen den Uhrzeigersinn von oben gesehen
    const pos = [];
    const tri = (a, b, c) => pos.push(...a, ...b, ...c);
    const T = (p) => [p.x, p.y1, p.z];
    const B = (p) => [p.x, p.y0, p.z];
    for (let i = 1; i + 1 < pts.length; i++) {
      tri(T(pts[0]), T(pts[i]), T(pts[i + 1]));
      tri(B(pts[0]), B(pts[i + 1]), B(pts[i]));
    }
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (a.y1 - a.y0 > 1e-4) tri(B(a), B(b), T(a));
      if (b.y1 - b.y0 > 1e-4) tri(B(b), T(b), T(a));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  }

  function at(level, layer) {
    const api = {
      level,
      layer: (name) => at(level, name),
      // Quader; r > 0 rundet die Kanten
      box(mat, u0, v0, u1, v1, y0, y1, r = 0, seg = 1) {
        const w = Math.abs(u1 - u0);
        const d = Math.abs(v1 - v0);
        const h = Math.abs(y1 - y0);
        if (w < 1e-4 || d < 1e-4 || h < 1e-4) return;
        const radius = Math.min(r, 0.49 * Math.min(w, h, d));
        const g = radius > 0.002 && !low
          ? new RoundedBoxGeometry(w, h, d, seg, radius)
          : new THREE.BoxGeometry(w, h, d);
        g.translate(X((u0 + u1) / 2), (y0 + y1) / 2, Z((v0 + v1) / 2));
        push(level, layer, mat, g);
      },
      // nach oben (up = true) oder unten zeigende Rechteckfläche
      quad(mat, u0, v0, u1, v1, y, up = true) {
        const g = new THREE.PlaneGeometry(Math.abs(u1 - u0), Math.abs(v1 - v0));
        g.rotateX(up ? -Math.PI / 2 : Math.PI / 2);
        g.translate(X((u0 + u1) / 2), y, Z((v0 + v1) / 2));
        push(level, layer, mat, g);
      },
      // Zylinder bzw. Kegelstumpf zwischen zwei Punkten
      cyl(mat, a, b, r, rTop = r, seg = 12, open = false) {
        const pa = P(a);
        const dir = P(b).sub(pa);
        const len = dir.length();
        if (len < 1e-4) return;
        const g = new THREE.CylinderGeometry(rTop, r, len, low ? Math.max(6, seg >> 1) : seg, 1, open);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
        const mid = pa.add(P(b)).multiplyScalar(0.5);
        g.translate(mid.x, mid.y, mid.z);
        push(level, layer, mat, g);
      },
      ball(mat, p, r, scaleY = 1) {
        const g = new THREE.SphereGeometry(r, low ? 8 : 12, low ? 6 : 8);
        g.scale(1, scaleY, 1);
        g.translate(X(p[0]), p[2], Z(p[1]));
        push(level, layer, mat, g);
      },
      // Körper über Vieleck; bottom/top dürfen je Ecke verschieden sein (schräge Untersicht)
      prism(mat, poly, bottom, top) {
        push(level, layer, mat, prismGeometry(poly, bottom, top));
      },
      // Rohr/Handlauf durch Punkte; smooth = weiche Kurve statt Polygonzug
      tube(mat, points, r, { segments = 8, radial = 8, smooth = true } = {}) {
        if (points.length < 2) return;
        const vs = points.map(P);
        let curve;
        if (smooth) curve = new THREE.CatmullRomCurve3(vs, false, 'centripetal');
        else {
          curve = new THREE.CurvePath();
          for (let i = 1; i < vs.length; i++) curve.add(new THREE.LineCurve3(vs[i - 1], vs[i]));
        }
        push(level, layer, mat, new THREE.TubeGeometry(curve, Math.max(2, segments), r, low ? 6 : radial, false));
      },
      torus(mat, center, radius, tube, axis = 'y', seg = 20) {
        const g = new THREE.TorusGeometry(radius, tube, low ? 4 : 6, low ? 12 : seg);
        if (axis === 'y') g.rotateX(Math.PI / 2);
        else if (axis === 'u') g.rotateY(Math.PI / 2);
        g.translate(X(center[0]), center[2], Z(center[1]));
        push(level, layer, mat, g);
      },
      // Grundriss-Umriss (Punkte [u, v], optional Löcher) senkrecht extrudiert
      extrude(mat, outline, y0, y1, { bevel = 0, holes = [] } = {}) {
        const toShape = (pts) => pts.map(([u, v]) => new THREE.Vector2(X(u), Z(v)));
        const shape = new THREE.Shape(toShape(outline));
        holes.forEach((h) => shape.holes.push(new THREE.Path(toShape(h))));
        const b = low ? 0 : bevel;
        const g = new THREE.ExtrudeGeometry(shape, {
          depth: Math.max(0.001, y1 - y0 - 2 * b),
          bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2,
          curveSegments: low ? 6 : 10,
        });
        g.rotateX(Math.PI / 2); // Umriss liegt in (x, z), Extrusion zeigt nach unten
        g.translate(0, y1 - b, 0);
        push(level, layer, mat, g);
      },
    };
    return api;
  }

  // UV in Metern je Dreieck: Projektion entlang der Hauptachse der Flächennormale.
  function metreUV(g) {
    const pos = g.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const n = new THREE.Vector3();
    const t = new THREE.Vector3();
    for (let i = 0; i + 2 < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      n.subVectors(c, b).cross(t.subVectors(a, b));
      const ax = Math.abs(n.x);
      const ay = Math.abs(n.y);
      const az = Math.abs(n.z);
      [a, b, c].forEach((p, k) => {
        const j = (i + k) * 2;
        if (ay >= ax && ay >= az) { uv[j] = p.x; uv[j + 1] = p.z; }
        else if (ax >= az) { uv[j] = p.z; uv[j + 1] = p.y; }
        else { uv[j] = p.x; uv[j + 1] = p.y; }
      });
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }

  function finalize(resolve, group) {
    const meshes = [];
    for (const [key, b] of buckets) {
      const geometry = mergeGeometries(b.geos, false);
      b.geos.forEach((g) => g.dispose());
      if (!geometry) continue;
      metreUV(geometry);
      geometry.computeBoundingSphere();
      const material = resolve(b.mat);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = `innen:${key}`;
      mesh.userData = { level: b.level, layer: b.layer, material: b.mat };
      mesh.castShadow = !material.transparent;
      mesh.receiveShadow = true;
      group.add(mesh);
      meshes.push(mesh);
    }
    buckets.clear();
    return meshes;
  }

  return { at, finalize, low };
}
