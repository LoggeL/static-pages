// Sammelt Flächen je Material und baut daraus wenige Meshes (ein Draw Call je Material).
// Alle UVs sind Meter (u waagerecht, v Höhe bzw. Gefällelinie), siehe ARCHITECTURE.md.
import * as THREE from 'three';

const EPS = 1e-6;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const normalize = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

// Meter-UV aus Punkt und Flächennormale: senkrechte/geneigte Flächen (u quer, v hoch), waagerechte (x, z).
function uvFor(p, n) {
  if (Math.abs(n[1]) > 0.99) return [p[0], p[2]];
  const u = normalize([n[2], 0, -n[0]]);
  const v = cross(n, u);
  return [dot(p, u), dot(p, v)];
}

export function createBuilder() {
  const buckets = new Map();
  const bucket = (mat) => {
    let b = buckets.get(mat);
    if (!b) buckets.set(mat, (b = { p: [], n: [], uv: [] }));
    return b;
  };
  const push = (b, p, n, uv) => {
    b.p.push(p[0], p[1], p[2]);
    b.n.push(n[0], n[1], n[2]);
    b.uv.push(uv[0], uv[1]);
  };

  // Ebenes, konvexes Vieleck; Umlaufsinn wird an der gewünschten Außenrichtung ausgerichtet.
  function face(mat, pts, outward) {
    if (pts.length < 3) return;
    let nrm = [0, 0, 0];
    for (let i = 1; i < pts.length - 1; i++) {
      const c = cross(sub(pts[i], pts[0]), sub(pts[i + 1], pts[0]));
      nrm = [nrm[0] + c[0], nrm[1] + c[1], nrm[2] + c[2]];
    }
    if (Math.hypot(...nrm) < 1e-9) return;
    nrm = normalize(nrm);
    let list = pts;
    if (dot(nrm, outward) < 0) {
      list = [...pts].reverse();
      nrm = [-nrm[0], -nrm[1], -nrm[2]];
    }
    const b = bucket(mat);
    for (let i = 1; i < list.length - 1; i++) {
      for (const p of [list[0], list[i], list[i + 1]]) push(b, p, nrm, uvFor(p, nrm));
    }
  }

  // Dreieck mit eigenen Normalen (weiche Rundungen); uvs optional.
  function smoothTri(mat, pts, normals, uvs) {
    const geo = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
    const avg = [0, 1, 2].map((k) => normals[0][k] + normals[1][k] + normals[2][k]);
    const order = dot(geo, avg) < 0 ? [0, 2, 1] : [0, 1, 2];
    const b = bucket(mat);
    for (const i of order) push(b, pts[i], normals[i], uvs ? uvs[i] : uvFor(pts[i], normals[i]));
  }
  function smoothQuad(mat, pts, normals, uvs) {
    for (const t of [[0, 1, 2], [0, 2, 3]]) {
      smoothTri(mat, t.map((i) => pts[i]), t.map((i) => normals[i]), uvs && t.map((i) => uvs[i]));
    }
  }

  // Konvexer Körper aus Flächen [{ pts, n }]; oberhalb von clipY abgeschnitten, Schnitt als „wallCut“.
  function solid(mat, faces, clipY = Infinity) {
    if (!faces.some((f) => f.pts.some((p) => p[1] > clipY + EPS))) {
      for (const f of faces) face(mat, f.pts, f.n);
      return;
    }
    const cap = [];
    for (const f of faces) {
      const out = [];
      for (let i = 0; i < f.pts.length; i++) {
        const a = f.pts[i];
        const b = f.pts[(i + 1) % f.pts.length];
        const ina = a[1] <= clipY + EPS;
        const inb = b[1] <= clipY + EPS;
        if (ina) out.push(a);
        if (ina !== inb) {
          const t = (clipY - a[1]) / (b[1] - a[1]);
          const q = [a[0] + (b[0] - a[0]) * t, clipY, a[2] + (b[2] - a[2]) * t];
          out.push(q);
          cap.push(q);
        } else if (ina && Math.abs(a[1] - clipY) <= EPS) cap.push(a);
      }
      // Flächen, die ganz in der Schnittebene liegen, ersetzt der Deckel
      if (out.length >= 3 && !out.every((p) => Math.abs(p[1] - clipY) <= EPS)) face(mat, out, f.n);
    }
    if (cap.length >= 3) face('wallCut', hullXZ(cap), [0, 1, 0]);
  }

  // Konvexe Hülle in der Grundrissebene (Schnittfläche eines konvexen Körpers).
  function hullXZ(points) {
    const pts = [...points].sort((a, b) => a[0] - b[0] || a[2] - b[2]);
    const turn = (o, a, b) => (a[0] - o[0]) * (b[2] - o[2]) - (a[2] - o[2]) * (b[0] - o[0]);
    const half = (list) => {
      const h = [];
      for (const p of list) {
        while (h.length >= 2 && turn(h[h.length - 2], h[h.length - 1], p) <= 1e-10) h.pop();
        h.push(p);
      }
      h.pop();
      return h;
    };
    return [...half(pts), ...half([...pts].reverse())];
  }

  function box(mat, a, b, clipY = Infinity) {
    const x0 = Math.min(a[0], b[0]);
    const x1 = Math.max(a[0], b[0]);
    const y0 = Math.min(a[1], b[1]);
    const y1 = Math.max(a[1], b[1]);
    const z0 = Math.min(a[2], b[2]);
    const z1 = Math.max(a[2], b[2]);
    if (x1 - x0 < EPS || y1 - y0 < EPS || z1 - z0 < EPS || y0 >= clipY) return;
    solid(mat, [
      { n: [-1, 0, 0], pts: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]] },
      { n: [1, 0, 0], pts: [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]] },
      { n: [0, -1, 0], pts: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]] },
      { n: [0, 1, 0], pts: [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]] },
      { n: [0, 0, -1], pts: [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]] },
      { n: [0, 0, 1], pts: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]] },
    ], clipY);
  }

  // Prisma: konvexer Umriss [[a,b]] wird entlang e gezogen; map(a,b,e) liefert [x,y,z] (rechtwinklig).
  function prism(mat, outline, map, e0, e1, clipY = Infinity) {
    let area = 0;
    for (let i = 0; i < outline.length; i++) {
      const [a0, b0] = outline[i];
      const [a1, b1] = outline[(i + 1) % outline.length];
      area += a0 * b1 - a1 * b0;
    }
    const sign = area > 0 ? 1 : -1;
    const o = map(0, 0, 0);
    const faces = [];
    for (let i = 0; i < outline.length; i++) {
      const [a0, b0] = outline[i];
      const [a1, b1] = outline[(i + 1) % outline.length];
      const len = Math.hypot(a1 - a0, b1 - b0);
      if (len < EPS) continue;
      const na = (sign * (b1 - b0)) / len;
      const nb = (-sign * (a1 - a0)) / len;
      faces.push({
        n: normalize(sub(map(na, nb, 0), o)),
        pts: [map(a0, b0, e0), map(a1, b1, e0), map(a1, b1, e1), map(a0, b0, e1)],
      });
    }
    const dir = normalize(sub(map(0, 0, e1 > e0 ? 1 : -1), o));
    faces.push({ n: dir, pts: outline.map(([a, b]) => map(a, b, e1)) });
    faces.push({ n: [-dir[0], -dir[1], -dir[2]], pts: outline.map(([a, b]) => map(a, b, e0)) });
    solid(mat, faces, clipY);
  }

  // Rundstab zwischen zwei Punkten, mit Endscheiben.
  function rod(mat, a, b, r, segments = 8) {
    const axis = normalize(sub(b, a));
    const length = Math.hypot(...sub(b, a));
    const side = normalize(cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const up = cross(axis, side);
    const ring = [];
    for (let i = 0; i <= segments; i++) {
      const t = (i / segments) * Math.PI * 2;
      ring.push([0, 1, 2].map((k) => side[k] * Math.cos(t) + up[k] * Math.sin(t)));
    }
    const at = (p, n) => [p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r];
    for (let i = 0; i < segments; i++) {
      const n0 = ring[i];
      const n1 = ring[i + 1];
      const u0 = (i / segments) * 2 * Math.PI * r;
      const u1 = ((i + 1) / segments) * 2 * Math.PI * r;
      smoothQuad(mat, [at(a, n0), at(a, n1), at(b, n1), at(b, n0)], [n0, n1, n1, n0], [[u0, 0], [u1, 0], [u1, length], [u0, length]]);
    }
    face(mat, ring.slice(0, segments).map((n) => at(a, n)), [-axis[0], -axis[1], -axis[2]]);
    face(mat, ring.slice(0, segments).map((n) => at(b, n)), axis);
  }

  function geometry(mat) {
    const b = buckets.get(mat);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    g.computeBoundingSphere();
    return g;
  }

  // Ein Mesh je Material in die Gruppe hängen.
  function build(materials, group) {
    for (const mat of buckets.keys()) {
      if (!buckets.get(mat).p.length) continue;
      const mesh = new THREE.Mesh(geometry(mat), materials.get(mat));
      mesh.name = `${group.name}:${mat}`;
      mesh.castShadow = mat !== 'glass';
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }

  return { face, smoothTri, smoothQuad, solid, box, prism, rod, geometry, build };
}

// Geometrien einer Gruppe freigeben (Materialien gehören der Fabrik).
export function disposeGroup(group) {
  group.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    o.geometry?.dispose();
  });
  group.removeFromParent();
}
