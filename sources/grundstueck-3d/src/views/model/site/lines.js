// Grenzen, hintere Baugrenze und Kanal (mit Schutzstreifen) als auf das Gelände gelegte Geometrie
// mit Tiefentest: Haus, Treppen und Gebäude verdecken sie richtig.
import * as THREE from 'three';
import { OFFICIAL_BAUGRENZE, baugrenzeZAt } from '../../../core/baugrenze.js';
import { ptInPoly, distPtSeg } from '../../../core/site.js';
import { PALETTE } from '../../../ui/palette.js';
import { partition, drape, ribbons } from './geometry.js';
import { ringSegments, rect } from './layout.js';

const xz = (p) => [p[0], p[2]];

// Diagonale Streifen, 0,8 m Raster (UV in Metern); Alpha trägt Fläche und Strich.
function hatchTexture() {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const t = ((x + y) % n) / n;
      data.set([255, 255, 255, t < 0.11 ? 165 : 34], (y * n + x) * 4);
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.repeat.set(1 / 0.8, 1 / 0.8);
  tex.needsUpdate = true;
  return tex;
}

export function createLines({ cfg, layout, height, xs, zs, materials, corridor }) {
  const groups = { bounds: new THREE.Group(), baugrenze: new THREE.Group(), sewer: new THREE.Group() };
  groups.bounds.name = 'grenzen';
  groups.baugrenze.name = 'baugrenze';
  groups.sewer.name = 'kanal';
  const owned = [];
  const { patch, p214 } = layout;

  const flat = (color, opacity = 1, order = 2) => {
    const m = new THREE.MeshBasicMaterial({
      color, toneMapped: false, side: THREE.DoubleSide, transparent: opacity < 1, opacity,
      depthWrite: opacity >= 1, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order * 2,
    });
    owned.push(m);
    return m;
  };
  const add = (group, geometry, material, order = 2) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = order;
    mesh.userData.noPick = true; // Messen soll das Gelände darunter treffen
    group.add(mesh);
    owned.push(geometry);
    return mesh;
  };
  const inPatch = (x, z) => x > patch.x0 + 0.05 && x < patch.x1 - 0.05 && z > patch.z0 + 0.05 && z < patch.z1 - 0.05;
  // Unter dem Haus liegt kein Gelände.
  const open = (x, z) => inPatch(x, z) && !ptInPoly([x, z], layout.house);

  const closed = (p) => [...p, p[0]];
  // knapp über den Trittplatten, damit die Grenze durchgehend bleibt
  add(groups.bounds, ribbons([layout.p213, layout.p214, layout.p215].map(closed), 0.09, height, 0.043, { keep: open }),
    flat(PALETTE.boundary));
  add(groups.bounds, ribbons(layout.neighbourLines, 0.045, height, 0.022, { step: 0.5, keep: open }), flat('#6f7a72', 0.45));

  // Baugrenze innerhalb von 214, mit Band der Einpass-Unsicherheit
  const bg = OFFICIAL_BAUGRENZE;
  const line = [];
  for (let x = -7; x <= 6; x += 0.25) {
    const z = baugrenzeZAt(x, bg);
    if (ptInPoly([x, z], p214)) line.push([x, z]);
  }
  add(groups.baugrenze, ribbons([line], 0.11, height, 0.045, { keep: open }), flat(PALETTE.baugrenze), 3);
  const half = bg.uncertainty_m * Math.hypot(1, bg.equation.slope);
  const x0 = -7, x1 = 6;
  const band = [[x0, baugrenzeZAt(x0, bg) - half], [x0, baugrenzeZAt(x0, bg) + half],
    [x1, baugrenzeZAt(x1, bg) + half], [x1, baugrenzeZAt(x1, bg) - half]];
  const bandTris = partition(xs, zs, [...ringSegments(band), ...ringSegments(p214), ...ringSegments(layout.house)],
    (x, z) => (ptInPoly([x, z], band) && ptInPoly([x, z], p214) && !ptInPoly([x, z], layout.house) ? 'b' : null),
    { x0, x1, z0: -4, z1: 0 }).get('b') || [];
  add(groups.baugrenze, drape(bandTris, height, 0.018), flat(PALETTE.baugrenze, 0.13), 1);

  // Kanal
  const inner = rect(patch.x0 + 0.05, patch.z0 + 0.05, patch.x1 - 0.05, patch.z1 - 0.05);
  const pipes = cfg.sewer.pipes.map((p) => ({ own: p.own_m > 0, pts: p.points.map(xz) }));
  add(groups.sewer, ribbons(pipes.map((p) => p.pts), 0.075, height, 0.05, { keep: open }), flat(PALETTE.sewer, 0.9), 3);
  add(groups.sewer, ribbons(cfg.sewer.connections.map((c) => c.map(xz)), 0.04, height, 0.036, { keep: open, dash: [0.45, 0.25], step: 0.15 }),
    flat(PALETTE.sewer, 0.5), 2);

  const coverGeo = new THREE.CylinderGeometry(0.36, 0.38, 0.05, 24);
  const ringGeo = new THREE.TorusGeometry(0.41, 0.022, 6, 32).rotateX(Math.PI / 2);
  owned.push(coverGeo, ringGeo);
  const ringMat = flat(PALETTE.sewer);
  for (const hole of cfg.sewer.manholes) {
    const [x, , z] = hole.at;
    if (!ptInPoly([x, z], inner)) continue;
    const y = height(x, z);
    const cover = new THREE.Mesh(coverGeo, materials.get('manhole'));
    cover.position.set(x, y + 0.035, z);
    cover.receiveShadow = true;
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(x, y + 0.055, z);
    ring.userData.noPick = true;
    groups.sewer.add(cover, ring);
  }

  // Schutzstreifen: beidseitig um die eigenen Leitungsstücke, nur auf unseren drei Flurstücken
  // Schraffur statt Volltonfläche: liest sich als Planzeichen, nicht als Weg
  const hatch = hatchTexture();
  owned.push(hatch);
  const corridorMat = flat(PALETTE.corridor, 0.99, 1);
  corridorMat.map = hatch;
  const axes = pipes.filter((p) => p.own).map((p) => [p.pts[0], p.pts[p.pts.length - 1]]);
  let strip = null, edge = null, below = null, houseShown = true;
  const edgeMat = flat(PALETTE.corridor, 0.7, 2);
  const setCorridor = (m) => {
    for (const old of [strip, edge, below]) {
      if (old) { old.removeFromParent(); old.geometry.dispose(); }
    }
    strip = edge = below = null;
    if (!(m > 0)) return;
    const outlines = [];
    for (const [a, b] of axes) {
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const ring = [];
      for (let i = 0; i <= 12; i++) {
        const t = ang + Math.PI / 2 + (Math.PI * i) / 12;
        ring.push([a[0] + Math.cos(t) * m, a[1] + Math.sin(t) * m]);
      }
      for (let i = 0; i <= 12; i++) {
        const t = ang - Math.PI / 2 + (Math.PI * i) / 12;
        ring.push([b[0] + Math.cos(t) * m, b[1] + Math.sin(t) * m]);
      }
      outlines.push(ring);
    }
    const ownLand = [layout.p213, layout.p214, layout.p215];
    const wanted = (x, z) => axes.some(([a, b]) => distPtSeg([x, z], a, b) <= m) && ownLand.some((p) => ptInPoly([x, z], p));
    const segments = [...outlines, ...ownLand, layout.house].flatMap(ringSegments);
    // Teil unter dem Haus getrennt: nur sichtbar, wenn das Haus ausgeblendet ist
    const parts = partition(xs, zs, segments, (x, z) => (!wanted(x, z) ? null : ptInPoly([x, z], layout.house) ? 'h' : 's'),
      { x0: -16, x1: 10, z0: -30, z1: 14 });
    strip = add(groups.sewer, drape(parts.get('s') || [], height, 0.02), corridorMat, 1);
    below = add(groups.sewer, drape(parts.get('h') || [], height, 0.02), corridorMat, 1);
    below.visible = !houseShown;
    // gestrichelter Rand macht den Streifen auch auf hellem Kies lesbar
    edge = add(groups.sewer, ribbons(outlines.map(closed), 0.035, height, 0.028, {
      step: 0.2, dash: [0.5, 0.3],
      keep: (x, z) => open(x, z) && ownLand.some((p) => ptInPoly([x, z], p))
        && !axes.some(([a, b]) => distPtSeg([x, z], a, b) < m - 0.03),
    }), edgeMat, 2);
  };
  setCorridor(corridor);

  return {
    groups,
    setCorridor,
    setHouseShown(value) {
      houseShown = value;
      if (below) below.visible = !value;
    },
    dispose() {
      strip?.geometry.dispose();
      edge?.geometry.dispose();
      below?.geometry.dispose();
      owned.forEach((o) => o.dispose());
    },
  };
}
