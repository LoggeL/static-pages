// Baut Haus und Umgebung wie die Modellansicht und gibt sie als GLB aus. Gesteuert von
// tools/export_house.mjs: window.__export(name) liefert die Datei als Base64.
//   house  → public/Hausentwurf-214.glb  (nur Haus, Haus-lokal, kleine Texturen)
//   web    → public/blender/haus.glb     (Haus mit Leitungen als eigene Knoten, level/service in extras)
//   render → Eingabe für tools/blender_render.py (Haus und Gelände in Weltkoordinaten)
//   meta   → Lage, Sonne und Öffnungen für die Kameras und das Licht in Blender
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadScene } from '../src/core/scene.js';
import { loadGround } from '../src/core/ground.js';
import { computeSitePlacement } from '../src/core/site.js';
import { HOUSE_SPEC as SPEC } from '../src/house/spec.js';
import { designServices } from '../src/house/services.js';
import { createMaterials } from '../src/views/model/materials.js';
import { createHouseModel } from '../src/views/model/house/index.js';
import { createLayout } from '../src/views/model/house/exterior/layout.js';
import { createSiteModel } from '../src/views/model/site/index.js';
import { deriveLayout } from '../src/views/model/site/layout.js';
import { SUN_DIRECTION } from '../src/views/model/render-rig.js';

// Kantenlänge der Texturen je Ziel [Farbe, Normalen, Rauheit]
const PROFILES = {
  house: { sizes: [256, 192, 128], compact: true },
  web: { sizes: [512, 256, 128], compact: true },
  render: { sizes: [1024, 512, 512], compact: false },
};

const log = document.getElementById('log');
const base = '/';
const cfg = await loadScene(base);
const ground = await loadGround(cfg, base);
const placement = computeSitePlacement(cfg, ground, SPEC, cfg.sewer.corridor_m);
const materials = createMaterials({ quality: 'high' });

const parcel = cfg.boundaries.find((b) => b.name === 'Flurstück 214');
const serviceDesign = designServices(SPEC, parcel.points.map(([x, , z]) => {
  const [u, v] = placement.transform.toLocalXZ(x, z);
  return [u + SPEC.footprint.length / 2, v + SPEC.footprint.width / 2];
}));

const site = createSiteModel({ cfg, ground, placement, spec: SPEC, materials, quality: 'high' });
site.apply({
  level: 'full', scope: 'site', neighbors: true, vegetation: true,
  bounds: false, sewer: false, baugrenze: false, water: false, power: false, house: true,
});

const house = createHouseModel({ spec: SPEC, materials, quality: 'high', serviceDesign });
house.setGround((lx, lz) => {
  const [x, z] = placement.transform.toWorldXZ(lx, lz);
  return site.groundHeight(x, z) - placement.center[1];
});
house.setLevel('full');
house.setFurniture(true);
house.setServices({ water: true, power: true });

const houseRoot = new THREE.Group();
houseRoot.add(house.group);
function placeHouse(world) {
  houseRoot.position.fromArray(world ? placement.center : [0, 0, 0]);
  houseRoot.rotation.y = world ? placement.rotationY : 0;
  houseRoot.updateMatrixWorld(true);
}

// ---------------------------------------------------------------------------
// Texturen: DataTexture → Canvas (Größe je Ziel). glTF erwartet Normalen mit +Y „nach oben im
// Bild“, die erzeugten Karten zeigen mit +Y Richtung +v, deshalb wird Grün gespiegelt.
// ---------------------------------------------------------------------------
function makeTextureConverter(profile) {
  const cache = new Map();
  return (texture, role) => {
    let byRole = cache.get(texture);
    if (!byRole) cache.set(texture, (byRole = {}));
    if (byRole[role]) return byRole[role];
    const { data, width, height } = texture.image;
    const pixels = new Uint8ClampedArray(data.length);
    pixels.set(data);
    if (role === 'normal') for (let i = 1; i < pixels.length; i += 4) pixels[i] = 255 - pixels[i];
    // Rauheit in Grün, Metall-Faktor (Blau) voll durchlassen
    if (role === 'orm') for (let i = 0; i < pixels.length; i += 4) { pixels[i] = 255; pixels[i + 2] = 255; }
    const full = new OffscreenCanvas(width, height);
    full.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0);
    const max = profile.sizes[role === 'color' ? 0 : role === 'normal' ? 1 : 2];
    const scale = Math.min(1, max / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(full, 0, 0, canvas.width, canvas.height);
    const out = new THREE.CanvasTexture(canvas);
    out.flipY = false;
    out.wrapS = texture.wrapS;
    out.wrapT = texture.wrapT;
    out.repeat.copy(texture.repeat);
    out.offset.copy(texture.offset);
    out.colorSpace = texture.colorSpace;
    out.userData.mimeType = 'image/jpeg';
    byRole[role] = out;
    return out;
  };
}

function makeMaterialConverter(profile) {
  const texture = makeTextureConverter(profile);
  const cache = new Map();
  return (m, name = m.name) => {
    const key = `${m.uuid}|${name}`;
    let out = cache.get(key);
    if (out) return out;
    if (name === 'glass') {
      out = new THREE.MeshStandardMaterial({ name, color: '#aec6cb', roughness: 0.04, transparent: true, opacity: 0.28 });
    } else {
      out = new THREE.MeshStandardMaterial({
        name,
        color: m.color.clone(),
        roughness: m.roughness ?? 1,
        metalness: m.metalness ?? 0,
        vertexColors: m.vertexColors,
        side: m.side,
      });
      if (m.emissive && m.emissive.getHex()) {
        out.emissive.copy(m.emissive);
        out.emissiveIntensity = m.emissiveIntensity;
      }
      if (m.map) out.map = texture(m.map, 'color');
      if (m.normalMap) {
        out.normalMap = texture(m.normalMap, 'normal');
        out.normalScale.copy(m.normalScale);
      }
      if (m.roughnessMap) out.roughnessMap = out.metalnessMap = texture(m.roughnessMap, 'orm');
    }
    cache.set(key, out);
    return out;
  };
}

// ---------------------------------------------------------------------------
// Sichtbare Meshes einsammeln, je Geschoss/Teil/Material zusammenfassen
// ---------------------------------------------------------------------------
function houseMeta(mesh) {
  const u = mesh.userData;
  if (u.layer) { // Innenausbau
    const service = u.layer.startsWith('svc-') ? u.layer.slice(4) : null;
    let level = u.level;
    if (u.layer === 'roofCeil') level = 'deckeOg';
    else if (u.layer === 'floor' && u.level === 'og') level = 'deckeEg';
    else if (u.layer === 'stair') level = 'treppe';
    return { level, service, part: u.layer, material: u.material, frontCut: false };
  }
  for (let n = mesh; n; n = n.parent) {
    if (n.userData.side) {
      const { side, level } = n.userData;
      return { level, service: null, part: `wand-${side}`, frontCut: level !== 'dach' && (side === 'east' || side === 'south') };
    }
    if (n.name === 'dach' || n.name === 'fallrohr') return { level: 'dach', service: null, part: n.name, frontCut: false };
    if (n.name === 'zugaenge' || n.name === 'sockel') return { level: 'sockel', service: null, part: n.name, frontCut: false };
  }
  return { level: 'sockel', service: null, part: 'haus', frontCut: false };
}

function visibleMeshes(root) {
  const list = [];
  root.updateMatrixWorld(true);
  root.traverseVisible((o) => { if (o.isMesh && !o.userData.ghost) list.push(o); });
  return list;
}

// Instanzfarben gehen beim Export verloren: ähnliche Töne bündeln, je Ton eine eigene Instanzgruppe.
function splitByColor(mesh, k) {
  const n = mesh.count;
  if (!mesh.instanceColor) return [{ ids: [...Array(n).keys()], color: new THREE.Color(1, 1, 1) }];
  const colors = Array.from({ length: n }, (_, i) => new THREE.Color().fromBufferAttribute(mesh.instanceColor, i));
  const order = colors.map((c, i) => i).sort((a, b) => colors[a].getHSL({}).l - colors[b].getHSL({}).l);
  let centers = Array.from({ length: Math.min(k, n) }, (_, j) => colors[order[Math.floor(((j + 0.5) * n) / Math.min(k, n))]].clone());
  let groups = [];
  for (let pass = 0; pass < 8; pass++) {
    groups = centers.map(() => []);
    colors.forEach((c, i) => {
      let best = 0, d = Infinity;
      centers.forEach((m, j) => {
        const e = (c.r - m.r) ** 2 + (c.g - m.g) ** 2 + (c.b - m.b) ** 2;
        if (e < d) { d = e; best = j; }
      });
      groups[best].push(i);
    });
    centers = groups.map((ids, j) => {
      if (!ids.length) return centers[j];
      const sum = ids.reduce((s, i) => [s[0] + colors[i].r, s[1] + colors[i].g, s[2] + colors[i].b], [0, 0, 0]);
      return new THREE.Color(...sum.map((v) => v / ids.length));
    });
  }
  return groups.map((ids, j) => ({ ids, color: centers[j] })).filter((g) => g.ids.length);
}

function normalise(mesh) {
  let g = mesh.geometry.clone();
  if (g.index) g = g.toNonIndexed();
  for (const key of Object.keys(g.attributes)) {
    if (!['position', 'normal', 'uv', 'color'].includes(key)) g.deleteAttribute(key);
  }
  g.clearGroups();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.applyMatrix4(mesh.matrixWorld);
  return g;
}

// Normalen auf Länge 1; für die Download-Dateien als Bytes (KHR_mesh_quantization), das spart ein Viertel.
function finish(g, compact) {
  g.normalizeNormals();
  if (compact) {
    const n = g.attributes.normal;
    const q = new THREE.BufferAttribute(new Int8Array(n.count * 3), 3, true);
    for (let i = 0; i < n.count; i++) q.setXYZ(i, n.getX(i), n.getY(i), n.getZ(i));
    g.setAttribute('normal', q);
  }
  return g;
}

// entries: [{ mesh, key (Gruppenname), material (konvertiert), userData }]
function assemble(target, entries, compact) {
  const groups = new Map();
  for (const e of entries) {
    const { mesh, material, userData } = e;
    if (mesh.isInstancedMesh) {
      const k = mesh.count > 100 ? 7 : 5;
      const shared = finish(mesh.geometry.clone(), compact);
      splitByColor(mesh, k).forEach((tone, j) => {
        const mat = material.clone();
        mat.name = `${material.name}#${j}`;
        mat.color.multiply(tone.color);
        const out = new THREE.InstancedMesh(shared, mat, tone.ids.length);
        const m = new THREE.Matrix4();
        tone.ids.forEach((id, i) => { mesh.getMatrixAt(id, m); out.setMatrixAt(i, m); });
        mesh.matrixWorld.decompose(out.position, out.quaternion, out.scale);
        out.name = `${e.key} ${j}`;
        out.userData = { ...userData };
        target.add(out);
      });
      continue;
    }
    const attrs = mesh.geometry.attributes.color ? 'c' : '';
    const id = `${e.key}|${material.uuid}|${attrs}`;
    let group = groups.get(id);
    if (!group) groups.set(id, (group = { name: e.key, material, userData, geos: [] }));
    group.geos.push(normalise(mesh));
  }
  for (const { name, material, userData, geos } of groups.values()) {
    const merged = mergeGeometries(geos, false);
    if (!merged) throw new Error(`Zusammenfassen fehlgeschlagen: ${name}`);
    const mesh = new THREE.Mesh(finish(mergeVertices(merged, 1e-4), compact), material);
    mesh.name = `${name} · ${material.name}`;
    mesh.userData = { ...userData };
    target.add(mesh);
  }
}

function houseEntries(convert, filter) {
  return visibleMeshes(houseRoot).map((mesh) => ({ mesh, meta: houseMeta(mesh) })).filter(({ meta }) => filter(meta)).map(({ mesh, meta }) => {
    const { level, service, part, frontCut } = meta;
    const name = meta.material || mesh.material.name;
    return {
      mesh,
      key: service ? `${level} · ${part}` : `${level} · ${part}${frontCut ? ' · Schnitt' : ''}`,
      material: convert(mesh.material, name),
      userData: service ? { level, frontCut: false, service } : { level, frontCut },
    };
  });
}

// ---------------------------------------------------------------------------
// Gelände für die Renderings: ohne Anschnitt und Sockelplatte, dafür bis zum Horizont fortgesetzt
// ---------------------------------------------------------------------------
function siteEntries(convert) {
  const grass = materials.get('grass');
  const tinted = (name, color) => {
    const m = grass.clone();
    m.color.multiply(new THREE.Color(color));
    return convert(m, name);
  };
  const meadow = tinted('meadow', '#dfe0bd');
  const neighbourRoof = materials.get('neighborRoof');
  const list = [];
  let n = 0;
  for (const mesh of visibleMeshes(site.group)) {
    if (mesh.name === 'anschnitt' || mesh.name === 'sockelplatte') continue;
    let material;
    let key = mesh.name || mesh.parent.name;
    let source = mesh.material;
    if (mesh.name === 'land' || mesh.name === 'land213') material = meadow;
    else if (mesh.name === 'garden') material = tinted('grass', '#eef0d6');
    else if (mesh.name === 'lawn') material = convert(grass, 'grass');
    else if (source.name === 'neighborRoof') {
      // im Rendering mit Deckung statt blasser Modellfläche
      const roof = neighbourRoof.clone();
      roof.color.set(n++ % 2 ? '#b28f80' : '#8f8a86');
      material = convert(roof, 'neighborRoof');
    } else if (source.name === 'foliage') material = convert(source, 'foliage');
    else material = convert(source, source.name || key);
    if (mesh.parent.name === 'nachbargebaeude') key = 'nachbarn';
    // Bäume einzeln lassen, damit Blender sie je Krone belauben kann
    else if (source.name === 'foliage') key = `laub ${mesh.id}`;
    list.push({ mesh, key, material, userData: { context: true } });
  }
  return list;
}

function skirt(convert) {
  const layout = deriveLayout({ cfg, placement, spec: SPEC });
  const { x0, x1, z0, z1 } = layout.patch;
  const ring = [];
  const side = (a, b) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.ceil(len / 0.5);
    for (let i = 0; i < n; i++) ring.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
  };
  side([x0, z0], [x1, z0]);
  side([x1, z0], [x1, z1]);
  side([x1, z1], [x0, z1]);
  side([x0, z1], [x0, z0]);
  const c = [(x0 + x1) / 2, (z0 + z1) / 2];
  const heights = ring.map(([x, z]) => site.groundHeight(x, z));
  const mean = heights.reduce((s, h) => s + h, 0) / heights.length;
  const clampToPatch = (x, z) => [Math.min(x1 - 0.3, Math.max(x0 + 0.3, x)), Math.min(z1 - 0.3, Math.max(z0 + 0.3, z))];
  // Ringe: Rand, 18 m und 400 m nach außen
  const at = (i, ringIndex) => {
    const [x, z] = ring[i];
    const dx = x - c[0], dz = z - c[1];
    const len = Math.hypot(dx, dz);
    const d = [0, 18, 400][ringIndex];
    const y = [heights[i], heights[i] * 0.75 + mean * 0.25, mean - 0.6][ringIndex];
    return [x + (dx / len) * d, y, z + (dz / len) * d];
  };
  const buckets = new Map();
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length;
    const mid = clampToPatch((ring[i][0] + ring[j][0]) / 2, (ring[i][1] + ring[j][1]) / 2);
    const kind = layout.surfaceBelow(...mid) === 'asphalt' ? 'asphalt' : 'meadow';
    if (!buckets.has(kind)) buckets.set(kind, []);
    for (let r = 0; r < 2; r++) {
      const a = at(i, r), b = at(j, r), d = at(j, r + 1), e = at(i, r + 1);
      for (const tri of [[a, b, d], [a, d, e]]) {
        const [p, q, s] = tri;
        const up = (q[2] - p[2]) * (s[0] - p[0]) - (q[0] - p[0]) * (s[2] - p[2]);
        buckets.get(kind).push(...(up > 0 ? [p, q, s] : [p, s, q]));
      }
    }
  }
  return [...buckets].map(([kind, pts]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(pts.flatMap((p) => [p[0], p[2]]), 2));
    g.computeVertexNormals();
    let material = materials.get(kind === 'asphalt' ? 'asphalt' : 'grass');
    if (kind === 'meadow') {
      material = material.clone();
      material.color.multiply(new THREE.Color('#dfe0bd'));
    }
    const mesh = new THREE.Mesh(g, material);
    mesh.updateMatrixWorld();
    return { mesh, key: 'umland', material: convert(material, kind), userData: { context: true } };
  });
}

// ---------------------------------------------------------------------------
// Ausgabe
// ---------------------------------------------------------------------------
function build(target) {
  const profile = PROFILES[target];
  const convert = makeMaterialConverter(profile);
  const scene = new THREE.Scene();
  scene.name = 'Wohnhaus 214';
  if (target === 'house') {
    placeHouse(false);
    assemble(scene, houseEntries(convert, (m) => !m.service), profile.compact);
  } else if (target === 'web') {
    placeHouse(false);
    assemble(scene, houseEntries(convert, () => true), profile.compact);
  } else {
    placeHouse(true);
    // Von den Leitungen nur die Deckenleuchten
    assemble(scene, houseEntries(convert, (m) => !m.service || m.material === 'lamp'), profile.compact);
    assemble(scene, [...siteEntries(convert), ...skirt(convert)], profile.compact);
  }
  return scene;
}

function meta() {
  placeHouse(true);
  const layout = createLayout(SPEC);
  const world = (p) => houseRoot.localToWorld(new THREE.Vector3(...p)).toArray();
  const openings = layout.openings.map((o) => {
    const f = layout.frames[o.side];
    const mid = (o.s0 + o.s1) / 2;
    const y = (o.y0 + o.y1) / 2;
    return {
      id: o.id,
      level: o.level,
      side: o.side,
      width: o.s1 - o.s0,
      height: o.y1 - o.y0,
      outside: world(f.map(mid, y, -0.04)),
      inside: world(f.map(mid, y, SPEC.footprint.wallExt - 0.03)),
    };
  });
  const lamps = serviceDesign.routes
    .filter((r) => r.system === 'power' && r.mark === 'outlet' && r.id.includes('licht'))
    .map((r) => {
      const [u, v, y] = r.points[r.points.length - 1];
      return world([u - SPEC.footprint.length / 2, y, v - SPEC.footprint.width / 2]);
    });
  return {
    sun: SUN_DIRECTION.toArray(),
    center: placement.center,
    rotationY: placement.rotationY,
    length: SPEC.footprint.length,
    width: SPEC.footprint.width,
    wallExt: SPEC.footprint.wallExt,
    okffOg: SPEC.heights.okffOg,
    ridgeTopY: SPEC.heights.ridgeTopY,
    openings,
    lamps,
  };
}

const base64 = (buffer) => new Promise((resolve) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
  reader.readAsDataURL(new Blob([buffer]));
});

window.__export = async (target) => {
  if (target === 'meta') return base64(JSON.stringify(meta(), null, 1));
  const scene = build(target);
  // Der Exporter meldet jede Byte-Normale als „nicht normiert“ (Rundung), das ist hier gewollt.
  const { warn } = console;
  console.warn = (first, ...rest) => { if (!String(first).includes('normalized normal')) warn(first, ...rest); };
  const buffer = await new GLTFExporter().parseAsync(scene, { binary: true, maxTextureSize: 4096 }).finally(() => { console.warn = warn; });
  log.textContent += `\n${target}: ${(buffer.byteLength / 1e6).toFixed(2)} MB`;
  return base64(buffer);
};
window.__ready = true;
log.textContent = 'bereit';
