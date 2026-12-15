// Zurückhaltende, rein illustrative Bepflanzung plus Bruchsteinmauer (213/214) und Trittplatten.
// Alles deterministisch. Die Blickachse der Standardansicht (az 145°) bleibt frei.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rect } from './layout.js';

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Laub aus einzelnen Blattbüscheln über einem dunklen, unregelmäßigen Kern: ausgefranste Umrisse
// statt Kugeln. Die Normalen zeigen aus der Krone heraus, so bleibt die Beleuchtung weich.
// ---------------------------------------------------------------------------
const TAU = Math.PI * 2;

function collector() {
  const pos = [], nor = [], col = [];
  return {
    tri(points, normals, color) {
      for (let i = 0; i < 3; i++) {
        pos.push(points[i].x, points[i].y, points[i].z);
        nor.push(normals[i].x, normals[i].y, normals[i].z);
        col.push(color.r, color.g, color.b);
      }
    },
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      return g;
    },
  };
}

const direction = (rnd) => {
  const y = rnd() * 2 - 1, a = rnd() * TAU, r = Math.sqrt(1 - y * y);
  return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
};

// lumps: [{ c: Vector3, r: Vector3 }]; leaf = halbe Blattlänge
function foliage(rnd, lumps, { leaves, leaf, base, accent, accentShare = 0.12 }) {
  const out = collector();
  const box = new THREE.Box3();
  for (const l of lumps) box.expandByPoint(l.c.clone().sub(l.r)).expandByPoint(l.c.clone().add(l.r));
  const center = box.getCenter(new THREE.Vector3());
  const height = Math.max(0.01, box.max.y - box.min.y);
  const shade = (p) => 0.66 + 0.5 * Math.max(0, Math.min(1, (p.y - box.min.y) / height));
  const outward = (p, l) => p.clone().sub(l.c).divide(l.r).normalize()
    .add(p.clone().sub(center).normalize()).add(new THREE.Vector3(0, 0.35, 0)).normalize();
  const color = new THREE.Color();

  // Kern: verdeckt Durchblicke und gibt Tiefe
  const core = new THREE.IcosahedronGeometry(1, 1);
  const cp = core.attributes.position;
  for (const l of lumps) {
    const seed = rnd() * 10;
    for (let i = 0; i < cp.count; i += 3) {
      const points = [0, 1, 2].map((k) => {
        const v = new THREE.Vector3().fromBufferAttribute(cp, i + k);
        const bump = 1 + 0.22 * Math.sin(v.x * 4.3 + seed) * Math.sin(v.y * 3.9 + seed * 2) * Math.sin(v.z * 4.7);
        return v.multiply(l.r).multiplyScalar(0.56 * bump).add(l.c);
      });
      // je Fläche anders getönt und kantig beleuchtet, damit keine glatten Kugeln durchscheinen
      const flat = new THREE.Triangle(...points).getNormal(new THREE.Vector3());
      color.copy(base).multiplyScalar((0.45 + rnd() * 0.3) * shade(points[0]));
      out.tri(points, points.map((p) => outward(p, l).lerp(flat, 0.7).normalize()), color);
    }
  }
  core.dispose();

  const weights = lumps.map((l) => l.r.x * l.r.y + l.r.y * l.r.z + l.r.x * l.r.z);
  const total = weights.reduce((a, b) => a + b, 0);
  const side = new THREE.Vector3(), along = new THREE.Vector3();
  lumps.forEach((l, li) => {
    const n = Math.round((leaves * weights[li]) / total);
    for (let i = 0; i < n; i++) {
      const d = direction(rnd);
      const p = d.clone().multiply(l.r).multiplyScalar(0.66 + rnd() * 0.48).add(l.c);
      // Blätter tief in einem Nachbarballen sieht niemand
      if (lumps.some((o) => o !== l && p.clone().sub(o.c).divide(o.r).length() < 0.7)) continue;
      const face = d.clone().add(direction(rnd).multiplyScalar(0.9)).normalize();
      along.crossVectors(face, direction(rnd)).normalize();
      side.crossVectors(face, along).normalize();
      const size = leaf * (0.7 + rnd() * 0.7);
      const tip = p.clone().addScaledVector(along, size), foot = p.clone().addScaledVector(along, -size);
      const left = p.clone().addScaledVector(side, size * 0.62).addScaledVector(face, size * 0.3);
      const right = p.clone().addScaledVector(side, -size * 0.62).addScaledVector(face, size * 0.3);
      color.copy(rnd() < accentShare ? accent : base).multiplyScalar(shade(p) * (0.84 + rnd() * 0.34));
      const normal = outward(p, l).add(face.multiplyScalar(0.25)).normalize();
      const normals = [normal, normal, normal];
      out.tri([foot, left, tip], normals, color);
      out.tri([foot, tip, right], normals, color);
    }
  });
  return out.geometry();
}

// Grasbüschel: gebogene Halme
function tuft(rnd, blades, base, accent) {
  const out = collector();
  const color = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < blades; i++) {
    const a = rnd() * TAU, lean = 0.2 + rnd() * 0.75, len = 0.8 + rnd() * 0.7;
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(0.045 + rnd() * 0.03);
    const root = dir.clone().multiplyScalar(rnd() * 0.35).setY(-0.45);
    const mid = root.clone().addScaledVector(dir, lean * len * 0.35).addScaledVector(up, len * 0.75);
    const tip = root.clone().addScaledVector(dir, lean * len).addScaledVector(up, len * (1.15 - lean * 0.6));
    const normal = dir.clone().multiplyScalar(0.4).add(up).normalize();
    const n = [normal, normal, normal];
    color.copy(rnd() < 0.35 ? accent : base).multiplyScalar(0.8 + rnd() * 0.4);
    const a0 = root.clone().add(side), b0 = root.clone().sub(side);
    const a1 = mid.clone().addScaledVector(side, 0.65), b1 = mid.clone().addScaledVector(side, -0.65);
    out.tri([a0, b0, b1], n, color);
    out.tri([a0, b1, a1], n, color);
    out.tri([a1, b1, tip], n, color);
  }
  return out.geometry();
}

const lump = (x, y, z, rx, ry = rx, rz = rx) => ({ c: new THREE.Vector3(x, y, z), r: new THREE.Vector3(rx, ry, rz) });

// Krone in Einheiten des Kronenradius
function crownLumps(rnd, kind) {
  const shape = {
    rund: { main: [0.7, 0.66, 0.7], ring: 5, spread: 0.6, size: 0.4, dy: 0.3, top: 0.55 },
    hoch: { main: [0.56, 0.95, 0.56], ring: 4, spread: 0.36, size: 0.36, dy: 0.7, top: 0.9 },
    breit: { main: [0.72, 0.46, 0.72], ring: 6, spread: 0.78, size: 0.36, dy: 0.2, top: 0.3 },
  }[kind];
  const lumps = [lump(0, 0, 0, ...shape.main)];
  const start = rnd() * TAU;
  for (let k = 0; k < shape.ring; k++) {
    const a = start + ((k + rnd() * 0.6) / shape.ring) * TAU;
    const d = shape.spread * (0.75 + rnd() * 0.45), s = shape.size * (0.65 + rnd() * 0.7);
    lumps.push(lump(Math.cos(a) * d, (rnd() - 0.45) * shape.dy * 2, Math.sin(a) * d, s, s * (0.75 + rnd() * 0.3), s));
  }
  lumps.push(lump((rnd() - 0.5) * 0.4, shape.top, (rnd() - 0.5) * 0.4, 0.3 + rnd() * 0.14));
  return lumps;
}

// Stamm mit drei Ästen, leicht schief
function trunkGeometry(rnd, height, r, segments) {
  const parts = [];
  const limb = (a, b, r0, r1) => {
    const axis = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(r1, r0, axis.length(), segments, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    parts.push(g);
  };
  const thick = 0.07 + r * 0.055;
  const fork = new THREE.Vector3((rnd() - 0.5) * 0.25, height * 0.72, (rnd() - 0.5) * 0.25);
  limb(new THREE.Vector3(0, -0.15, 0), fork, thick, thick * 0.7);
  const start = rnd() * TAU;
  for (let k = 0; k < 3; k++) {
    const a = start + (k / 3) * TAU + rnd() * 0.5;
    const end = new THREE.Vector3(fork.x + Math.cos(a) * r * 0.5, height + r * (0.25 + rnd() * 0.4), fork.z + Math.sin(a) * r * 0.5);
    limb(fork, end, thick * 0.55, thick * 0.18);
  }
  const g = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return g;
}

const REACH = 16; // Bäume sind niedrig, weiter weg verdecken sie nichts

// Laubfarben je Ton (Grundfarbe, Zweitfarbe): Spätherbst, gedeckt
const TINTS = {
  green: ['#7c9752', '#a9ad5e'], deep: ['#627e48', '#829451'], light: ['#8fa25c', '#c0b566'],
  ochre: ['#a98a42', '#b7693a'], straw: ['#8f8048', '#ae9c60'],
};
const tones = (name) => TINTS[name].map((c) => new THREE.Color(c));

// [x, z, Kronenradius, Gesamthöhe, Ton, Form]
const TREES = [
  [-4.3, -21.8, 1.65, 4.2, 'green', 'rund'],
  [-3.6, -27.0, 1.05, 3.5, 'ochre', 'hoch'],
  [12.6, -25.4, 2.0, 4.6, 'deep', 'rund'],
  [14.4, -16.8, 1.55, 3.0, 'light', 'breit'],
  [8.4, -27.4, 1.1, 2.8, 'green', 'breit'],
  [-12.8, -22.5, 1.5, 5.0, 'deep', 'hoch'],
  [-14.4, 6.2, 1.2, 3.3, 'ochre', 'rund'],
  [20.0, -19.5, 1.4, 3.9, 'light', 'hoch'],
];

// Gruppen aus je ein bis drei Sträuchern, damit keine Perlenketten entstehen. [x, z, Radius, Ton]
function bushSpots(layout) {
  const spots = [];
  const rnd = random(41);
  const row = (x0, z0, x1, z1, n, r, tint) => {
    for (let i = 0; i < n; i++) {
      const t = (i + 0.2 + rnd() * 0.6) / n;
      const x = x0 + (x1 - x0) * t + (rnd() - 0.5) * 0.7, z = z0 + (z1 - z0) * t + (rnd() - 0.5) * 0.7;
      const size = r * (0.6 + rnd() * 0.8);
      spots.push([x, z, size, tint]);
      const extra = Math.floor(rnd() * 3);
      for (let k = 0; k < extra; k++) {
        const a = rnd() * Math.PI * 2;
        spots.push([x + Math.cos(a) * size * 0.9, z + Math.sin(a) * size * 0.9, size * (0.45 + rnd() * 0.3), tint]);
      }
    }
  };
  row(layout.westX(-10) + 0.75, -10, layout.westX(-5) + 0.75, -4.8, 3, 0.55, 'deep');
  row(-5.6, -12.5, -6.0, -19.5, 4, 0.7, 'green');
  row(-5.3, -23.5, -5.9, -28.4, 3, 0.65, 'light');
  row(-4.3, -28.4, 5.6, -28.3, 5, 0.65, 'deep');
  row(10.4, -28.1, 16.0, -27.9, 3, 0.75, 'green');
  row(15.8, -22.5, 16.0, -12.5, 4, 0.6, 'light');
  row(-3.4, -18.6, -1.8, -19.6, 2, 0.45, 'ochre');
  row(9.8, -13.8, 12.6, -14.4, 2, 0.45, 'green');
  row(13.0, -8.6, 13.4, 0.6, 3, 0.5, 'deep');
  row(-14.6, 2.1, -10.2, 2.2, 3, 0.55, 'green');
  return spots;
}

// Vier Strauchformen (Radius 1): rundlich, ausladend, aufrecht, Gras
function bushForms(rnd, low) {
  const n = (v) => Math.round(v * (low ? 0.5 : 1));
  const shrub = (lumps, tint, leaves, leaf, accentShare) => {
    const [base, accent] = tones(tint);
    return foliage(rnd, lumps, { leaves: n(leaves), leaf: low ? leaf * 1.3 : leaf, base, accent, accentShare });
  };
  return [
    shrub([lump(0, 0, 0, 0.8, 0.7, 0.8), lump(0.5, -0.15, 0.2, 0.5), lump(-0.35, 0.25, -0.35, 0.48)], 'green', 460, 0.14, 0.15),
    shrub([lump(-0.45, -0.15, 0, 0.62, 0.45, 0.62), lump(0.45, -0.2, 0.25, 0.58, 0.4, 0.58), lump(0.1, -0.05, -0.45, 0.55, 0.45, 0.55),
      lump(0.05, 0.1, 0.1, 0.4)], 'deep', 460, 0.13, 0.1),
    shrub([lump(0, 0.1, 0, 0.55, 0.9, 0.55), lump(0.3, 0.55, 0.1, 0.34, 0.55, 0.34), lump(-0.3, -0.1, -0.15, 0.45, 0.55, 0.45)], 'light', 380, 0.14, 0.25),
    tuft(rnd, n(170), ...tones('straw')),
  ];
}

export function createVegetation({ layout, height, materials, quality, occlusion }) {
  const low = quality === 'low';
  const group = new THREE.Group();
  group.name = 'bepflanzung';
  const owned = [];
  const keep = (o) => { owned.push(o); return o; };

  const rnd = random(7);
  const leafMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, side: THREE.DoubleSide }));
  // Rückseiten behalten die nach außen gerichtete Normale, sonst werden halbe Kronen schwarz
  leafMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n  normal = normalize( vNormal ); nonPerturbedNormal = normal;');
  };
  leafMat.customProgramCacheKey = () => 'laub';
  leafMat.name = 'foliage'; // der Blender-Export erkennt das Laub am Namen
  const trunkMat = materials.get('bark');

  const trees = [];
  TREES.forEach(([x, z, r, h, tint, kind], i) => {
    const y = height(x, z);
    const [base, accent] = tones(tint);
    const lumps = crownLumps(rnd, kind);
    for (const l of lumps) { l.c.multiplyScalar(r); l.r.multiplyScalar(r); }
    const crownY = y + h - Math.max(...lumps.map((l) => l.c.y + l.r.y));
    const crown = keep(foliage(rnd, lumps, { leaves: low ? 600 : 1300, leaf: low ? 0.18 : 0.135, base, accent }));
    const mesh = new THREE.Mesh(crown, leafMat);
    mesh.position.set(x, crownY, z);
    const trunk = new THREE.Mesh(keep(trunkGeometry(rnd, Math.max(1, crownY - y - r * 0.2), r, low ? 5 : 8)), trunkMat);
    trunk.position.set(x, y, z);
    mesh.castShadow = trunk.castShadow = true;
    mesh.receiveShadow = trunk.receiveShadow = true;
    mesh.rotation.y = i * 2.4;
    group.add(mesh, trunk);
    trees.push({ ring: rect(x - r, z - r, x + r, z + r), meshes: [mesh, trunk] });
  });

  // Büsche: je Form eine Instanzgruppe; Drehung, Proportion und Farbe je Pflanze verschieden
  const forms = bushForms(random(31), low).map(keep);
  const lists = forms.map(() => []);
  const choose = random(53);
  bushSpots(layout).forEach((spot) => {
    const pick = choose(), tint = spot[3];
    // Form passt zum Farbton, dazwischen Gräser
    const form = pick < 0.15 ? 3 : tint === 'deep' ? 1 : tint === 'light' ? 2 : tint === 'ochre' ? 2 + (pick < 0.55 ? 1 : 0) : pick < 0.62 ? 0 : 1;
    lists[form].push(spot);
  });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3(), scale = new THREE.Vector3();
  const color = new THREE.Color();
  lists.forEach((list, form) => {
    if (!list.length) return;
    const mesh = keep(new THREE.InstancedMesh(forms[form], leafMat, list.length));
    list.forEach(([x, z, r], i) => {
      q.setFromAxisAngle(up, rnd() * TAU);
      const tall = 0.75 + rnd() * 0.45;
      pos.set(x, height(x, z) + r * 0.42 * tall, z);
      scale.set(r * (0.85 + rnd() * 0.35), r * tall, r * (0.85 + rnd() * 0.35));
      mesh.setMatrixAt(i, m.compose(pos, q, scale));
      const v = 0.86 + rnd() * 0.28;
      mesh.setColorAt(i, color.setRGB(v * (0.94 + rnd() * 0.16), v, v * (0.88 + rnd() * 0.2)));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  });

  return {
    group,
    // Verdeckende Bäume verschwinden ganz; halbdurchsichtig lägen sie als Schleier auf dem Haus.
    setViewDirection(dx, dz) {
      for (const tree of trees) {
        const hidden = occlusion(tree.ring, dx, dz, REACH);
        for (const mesh of tree.meshes) mesh.visible = !hidden;
      }
    },
    dispose() { owned.forEach((o) => o.dispose()); },
  };
}

// Bruchstein: Quader mit gebrochenen Kanten und unebenen Flächen.
function stoneGeometry(rnd) {
  const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2);
  const p = g.attributes.position;
  const moved = new Map();
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)];
    const key = v.join(',');
    if (!moved.has(key)) {
      // Ecken und Kanten etwas nach innen ziehen
      const outer = v.filter((c) => Math.abs(c) > 0.4).length;
      const k = outer === 3 ? 0.86 : outer === 2 ? 0.93 : 1;
      moved.set(key, v.map((c) => c * k + (rnd() - 0.5) * 0.08));
    }
    p.setXYZ(i, ...moved.get(key));
  }
  g.computeVertexNormals();
  return g;
}

// Feste Dinge im Freiraum: Mauer an der Linie 213/214 (laut Vermessungsnotiz), Trittplatten in den Garten.
export function createHardscape({ layout, height, materials }) {
  const group = new THREE.Group();
  group.name = 'aussenanlagen';
  const owned = [];
  const rnd = random(19);
  const box = new THREE.BoxGeometry(1, 1, 1);
  owned.push(box);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3(), scale = new THREE.Vector3(), color = new THREE.Color();
  const tilt = new THREE.Quaternion(), normal = new THREE.Vector3();
  const instanced = (material, list, geometry = box) => {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((it, i) => {
      q.setFromAxisAngle(up, it.angle);
      if (it.normal) q.premultiply(tilt.setFromUnitVectors(up, normal.set(...it.normal).normalize()));
      mesh.setMatrixAt(i, m.compose(pos.set(...it.pos), q, scale.set(...it.size)));
      mesh.setColorAt(i, color.setScalar(it.tone));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    owned.push(mesh);
  };

  // Mauer knapp auf der 213-Seite, damit die Grenzlinie sichtbar bleibt
  const stoneGeo = stoneGeometry(random(23));
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#ad968a', roughness: 1, flatShading: true });
  owned.push(stoneGeo, stoneMat);
  const stones = [];
  const zStart = layout.p214[0][1] + 0.15, zEnd = -2.6;
  const COURSES = 3, COURSE = 0.29;
  for (let c = 0; c < COURSES; c++) {
    let z = zStart;
    while (z < zEnd - 0.1) {
      const len = Math.min(zEnd - z, 0.34 + rnd() * 0.36);
      const zm = z + len / 2;
      const x = layout.eastX(zm) + 0.27 + (rnd() - 0.5) * 0.04;
      const angle = Math.atan2(layout.eastX(zm + 1) - layout.eastX(zm), 1) + (rnd() - 0.5) * 0.05;
      stones.push({
        pos: [x, height(x, zm) + c * COURSE + COURSE / 2 - 0.05, zm],
        size: [0.34 + rnd() * 0.08, COURSE - 0.015 + (c === COURSES - 1 ? (rnd() - 0.5) * 0.1 : 0), len - 0.015],
        angle,
        tone: 0.72 + rnd() * 0.45,
      });
      z += len;
    }
  }
  instanced(stoneMat, stones, stoneGeo);

  const slabs = [];
  const path = [[-2.9, layout.terraceRear - 0.45], [-2.75, -7.2], [-2.0, -10.4], [-1.55, -13.8], [-2.1, -17.0]];
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(len / 0.72));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const x = a[0] + (b[0] - a[0]) * t + (rnd() - 0.5) * 0.08, z = a[1] + (b[1] - a[1]) * t;
      slabs.push({
        pos: [x, height(x, z) + 0.012, z],
        // Platten liegen im Hang, sonst versinkt eine Kante
        normal: [(height(x - 0.3, z) - height(x + 0.3, z)) / 0.6, 1, (height(x, z - 0.3) - height(x, z + 0.3)) / 0.6],
        size: [0.62 + rnd() * 0.08, 0.05, 0.44],
        angle: Math.atan2(b[0] - a[0], b[1] - a[1]) + (rnd() - 0.5) * 0.12,
        tone: 0.93 + rnd() * 0.12,
      });
    }
  }
  instanced(materials.get('concrete'), slabs);

  return { group, dispose() { owned.forEach((o) => o.dispose()); } };
}
