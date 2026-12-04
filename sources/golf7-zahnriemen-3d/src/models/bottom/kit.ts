/** Local materials, textures and geometry helpers of the underside module. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mesh } from '../../core/geometry';
import type { Materials } from '../../core/materials';

// ---------------------------------------------------------------------------
// Random and textures
// ---------------------------------------------------------------------------

export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

type Draw = (ctx: CanvasRenderingContext2D, size: number, random: () => number) => void;

function texture(size: number, seed: number, draw: Draw, repeat = 1): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!, size, rng(seed));
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Light speckle (cast skin) plus optional oil stains, meant to multiply the base colour. */
function castTexture(seed: number, stains: number, speckle: number, repeat = 1): THREE.CanvasTexture {
  return texture(
    512,
    seed,
    (ctx, size, random) => {
      ctx.fillStyle = '#f2f2f0';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < speckle; i++) {
        const v = 190 + Math.floor(random() * 65);
        ctx.fillStyle = `rgba(${v},${v},${v},0.55)`;
        const r = 0.6 + random() * 1.8;
        ctx.fillRect(random() * size, random() * size, r, r);
      }
      for (let i = 0; i < stains; i++) {
        const x = random() * size;
        const y = random() * size;
        const r = 8 + random() * random() * 70;
        // draw wrapped so the texture tiles
        for (const dx of [-size, 0, size]) {
          for (const dy of [-size, 0, size]) {
            const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
            const a = 0.07 + random() * 0.2;
            g.addColorStop(0, `rgba(96,66,28,${a})`);
            g.addColorStop(0.7, `rgba(110,82,40,${a * 0.5})`);
            g.addColorStop(1, 'rgba(110,82,40,0)');
            ctx.fillStyle = g;
            ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
          }
        }
      }
    },
    repeat,
  );
}

function feltTexture(seed: number, repeat: number): THREE.CanvasTexture {
  return texture(
    256,
    seed,
    (ctx, size, random) => {
      ctx.fillStyle = '#d8d8d8';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 5200; i++) {
        const v = Math.floor(110 + random() * 145);
        ctx.strokeStyle = `rgba(${v},${v},${v},0.6)`;
        ctx.lineWidth = 0.8;
        const x = random() * size;
        const y = random() * size;
        const a = random() * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5);
        ctx.stroke();
      }
    },
    repeat,
  );
}

/** Dimpled aluminium foil of the heat shields. */
function dimpleTexture(repeat: number): THREE.CanvasTexture {
  return texture(
    128,
    5,
    (ctx, size) => {
      ctx.fillStyle = '#e8e8e8';
      ctx.fillRect(0, 0, size, size);
      for (let x = 0; x < 8; x++) {
        for (let y = 0; y < 8; y++) {
          const cx = x * 16 + (y % 2) * 8 + 4;
          const cy = y * 16 + 8;
          const g = ctx.createRadialGradient(cx - 2, cy - 2, 0, cx, cy, 7);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(1, '#a8a8a8');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx, cy, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    repeat,
  );
}

/** Text printed on a flat label (transparent background). */
export function labelTexture(lines: string[], color: string, w = 256, h = 128, font = 34): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.font = `700 ${font}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => ctx.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * font * 1.15));
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function label(lines: string[], color: string, width: number, height: number, font = 34): THREE.Mesh {
  const material = new THREE.MeshStandardMaterial({
    map: labelTexture(lines, color, 256, Math.round((256 * height) / width), font),
    transparent: true,
    depthWrite: false,
    roughness: 0.6,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  m.name = 'label';
  return m;
}

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------

function std(color: number, roughness: number, metalness: number, map?: THREE.Texture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, map: map ?? null });
}

export function createKit(m: Materials) {
  const panMap = castTexture(11, 30, 5000, 1);
  const blockMap = castTexture(23, 22, 5000, 1);
  const felt = feltTexture(7, 1);

  return {
    shared: m,

    // metals
    panAlu: std(0xaeb2b6, 0.5, 0.78, panMap),
    panAluDouble: Object.assign(std(0xaeb2b6, 0.5, 0.78, panMap), { side: THREE.DoubleSide }),
    panInside: Object.assign(std(0x8d7f66, 0.3, 0.75, panMap), { side: THREE.DoubleSide }),
    face: std(0xbfc3c8, 0.36, 0.92),
    blockAlu: std(0x8e9296, 0.58, 0.72, blockMap),
    gearAlu: std(0x9a9ea3, 0.6, 0.7, blockMap),
    pumpAlu: std(0xb9bcc0, 0.46, 0.8, panMap),
    iron: std(0x5d5a56, 0.55, 0.75, blockMap),
    journal: std(0xd2d4d6, 0.18, 1),
    sprocket: std(0x8f949b, 0.32, 0.95),
    sheet: std(0x6f747b, 0.42, 0.85),
    darkSteel: m.darkSteel,
    steel: m.steel,
    zinc: std(0xcfd3d4, 0.3, 0.9),
    /** Yellow chromate: the bolts the player has to find. */
    boltZinc: std(0xe0cf9a, 0.28, 0.9),
    boltBright: std(0xe4e8ec, 0.24, 0.92),
    boltBlack: std(0x4b5059, 0.34, 0.9),
    boltUsed: std(0x6b5638, 0.55, 0.75),
    plugUsed: std(0x978a6c, 0.46, 0.8),
    recess: std(0x14161a, 0.6, 0.5),
    hole: std(0x050608, 0.9, 0.2),
    brass: m.brass,

    // underside
    subframe: std(0x191b1f, 0.42, 0.55),
    exhaust: std(0x8d8175, 0.42, 0.85, blockMap),
    dpf: std(0xa49d94, 0.36, 0.9, blockMap),
    foil: std(0xc6c9cd, 0.42, 0.88, dimpleTexture(5)),
    undertray: std(0x3a3e45, 0.7, 0.08, felt),
    undertrayRib: std(0x2f333a, 0.55, 0.1),
    felt: std(0x575a60, 0.96, 0.0, felt),
    clip: std(0xd9d6cc, 0.5, 0.05),
    black: m.blackPlastic,
    grey: m.greyPlastic,
    rubber: m.rubber,
    hose: m.hose,
    grime: m.grime,

    // filter
    filterCap: std(0x24272c, 0.4, 0.1),
    filterHex: std(0x3a3f47, 0.35, 0.15),
    paperOld: std(0x3d2a12, 0.55, 0.05),
    paperNew: std(0xf0dfa8, 0.75, 0),
    ringOld: std(0x4a3a28, 0.5, 0.15),
    ringNew: std(0x2fa566, 0.28, 0.05),

    // flange
    flangeOld: std(0x6f6a60, 0.55, 0.2, blockMap),
    flangeNew: std(0xaeb4bd, 0.42, 0.35),
    sealOld: std(0x241a12, 0.5, 0.1),
    sealNew: std(0x151719, 0.35, 0.05),
    ptfeOld: std(0x5a4a33, 0.5, 0.05),
    ptfeNew: std(0x3d7f86, 0.4, 0.05),

    sleeveTool: std(0x2767c4, 0.28, 0.7),
    residue: std(0x8d3d2c, 0.62, 0.05),
    bead: Object.assign(std(0xd0342a, 0.28, 0.02), {
      emissive: new THREE.Color(0x3a0703),
    }),
    beltOld: m.wornBelt,
    beltNew: m.newBelt,
    print: std(0xe8e6da, 0.6, 0),
    yellowPaint: std(0xf2c21c, 0.5, 0.05),
    sensorBody: std(0x2a2d33, 0.45, 0.2),
    plugBody: std(0x16171a, 0.4, 0.08),
    plugLatch: std(0xd9782a, 0.45, 0.05),
  };
}

export type Kit = ReturnType<typeof createKit>;

// ---------------------------------------------------------------------------
// Primitives (car space unless noted)
// ---------------------------------------------------------------------------

export type V3 = [number, number, number];

export function at<T extends THREE.Object3D>(object: T, x: number, y: number, z: number): T {
  object.position.set(x, y, z);
  return object;
}

export function box(size: V3, pos: V3, material: THREE.Material): THREE.Mesh {
  return at(mesh(new THREE.BoxGeometry(...size), material), ...pos);
}

export function rbox(size: V3, pos: V3, material: THREE.Material, radius = 0.006, segments = 1): THREE.Mesh {
  const r = Math.min(radius, size[0] / 2.05, size[1] / 2.05, size[2] / 2.05);
  return at(mesh(new RoundedBoxGeometry(size[0], size[1], size[2], segments, r), material), ...pos);
}

/** Cylinder along a world axis. `r2` is the radius at the positive end. */
export function cyl(
  r: number,
  length: number,
  pos: V3,
  material: THREE.Material,
  axis: 'x' | 'y' | 'z' = 'y',
  segments = 20,
  r2 = r,
): THREE.Mesh {
  const g = new THREE.CylinderGeometry(r2, r, length, segments);
  if (axis === 'x') g.rotateZ(-Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  return at(mesh(g, material), ...pos);
}

/** Solid of revolution around X. Profile: [radius, x] pairs with x ascending for outward normals. */
export function latheX(profile: [number, number][], material: THREE.Material, segments = 32): THREE.Mesh {
  const g = new THREE.LatheGeometry(
    profile.map(([r, x]) => new THREE.Vector2(r, x)),
    segments,
  );
  g.rotateZ(-Math.PI / 2);
  return mesh(g, material);
}

/** Solid of revolution around Y. Profile: [radius, y]. */
export function latheY(profile: [number, number][], material: THREE.Material, segments = 28): THREE.Mesh {
  const g = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
  );
  return mesh(g, material);
}

export function torus(
  r: number,
  tubeRadius: number,
  pos: V3,
  material: THREE.Material,
  axis: 'x' | 'y' | 'z' = 'y',
  radial = 8,
  tubular = 32,
): THREE.Mesh {
  const g = new THREE.TorusGeometry(r, tubeRadius, radial, tubular);
  if (axis === 'y') g.rotateX(Math.PI / 2);
  if (axis === 'x') g.rotateY(Math.PI / 2);
  return at(mesh(g, material), ...pos);
}

export function pipe(points: V3[], radius: number, material: THREE.Material, segments = 40, radial = 10): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(...p)),
    false,
    'centripetal',
  );
  return mesh(new THREE.TubeGeometry(curve, segments, radius, radial, false), material);
}

/** A box beam between two points (square-ish cross section). */
export function beam(a: V3, b: V3, width: number, height: number, material: THREE.Material, radius = 0.006): THREE.Mesh {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const length = va.distanceTo(vb);
  const m = rbox([width, height, length], [0, 0, 0], material, radius);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.lookAt(vb);
  return m;
}

export function roundedRect(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  r: number,
  path: THREE.Path = new THREE.Shape(),
): THREE.Path {
  path.moveTo(x0 + r, y0);
  path.lineTo(x1 - r, y0);
  path.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
  path.lineTo(x1, y1 - r);
  path.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
  path.lineTo(x0 + r, y1);
  path.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(x0, y0 + r);
  path.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

export function circlePath(x: number, y: number, r: number): THREE.Path {
  const p = new THREE.Path();
  p.absarc(x, y, r, 0, Math.PI * 2, true);
  return p;
}

function extrudeShape(shape: THREE.Shape, thickness: number, bevel: number, curve: number): THREE.ExtrudeGeometry {
  const depth = Math.max(0.0004, thickness - bevel * 2);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 1,
    curveSegments: curve,
  });
  g.translate(0, 0, bevel);
  return g;
}

/**
 * Horizontal plate: the shape is drawn in (x, -z) — use `planXZ` to build it — and occupies
 * y0 .. y0 + thickness.
 */
export function plateY(
  shape: THREE.Shape,
  y0: number,
  thickness: number,
  material: THREE.Material,
  bevel = 0.001,
  curve = 12,
): THREE.Mesh {
  const g = extrudeShape(shape, thickness, bevel, curve);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0, 0);
  return mesh(g, material);
}

/**
 * Plate on the engine end face: the shape is drawn in face coordinates (u = z - crankZ, v = y - crankY)
 * and the plate occupies x0 .. x0 + thickness.
 */
export function plateX(
  shape: THREE.Shape,
  x0: number,
  thickness: number,
  originY: number,
  originZ: number,
  material: THREE.Material,
  bevel = 0.001,
  curve = 16,
): THREE.Mesh {
  const g = extrudeShape(shape, thickness, bevel, curve);
  // local (x, y, z) -> world (z, y, x): u -> +Z, extrusion -> +X
  g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
  // the mapping above mirrors the geometry: restore outward-facing triangles
  flipWinding(g);
  g.translate(x0, originY, originZ);
  return mesh(g, material);
}

function flipWinding(g: THREE.BufferGeometry): void {
  for (const name of Object.keys(g.attributes)) {
    const a = g.getAttribute(name) as THREE.BufferAttribute;
    const size = a.itemSize;
    const arr = a.array as Float32Array;
    for (let i = 0; i < a.count; i += 3) {
      for (let k = 0; k < size; k++) {
        const j1 = (i + 1) * size + k;
        const j2 = (i + 2) * size + k;
        const tmp = arr[j1];
        arr[j1] = arr[j2];
        arr[j2] = tmp;
      }
    }
  }
}

/** Shape in plan view from (x, z) points, for `plateY`. */
export function planXZ(points: [number, number][]): THREE.Shape {
  return new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
}

export function planRect(x0: number, x1: number, z0: number, z1: number, r: number, path?: THREE.Path): THREE.Path {
  return roundedRect(x0, x1, -z1, -z0, r, path);
}

// ---------------------------------------------------------------------------
// Bolts
// ---------------------------------------------------------------------------

export interface BoltShape {
  geometry: THREE.BufferGeometry;
  /** Distance of the head's top face from the seating face. */
  top: number;
}

/**
 * One merged bolt: washer face, hex head, drive recess (material group 1) and a threaded shank.
 * Axis local Z, head toward +Z, seating face at z = 0.
 */
export function boltShape(
  head: number,
  length: number,
  drive: 'hex' | 'torx' | 'allen' | 'xzn' = 'torx',
  shankRadius = head * 0.29,
): BoltShape {
  const parts: THREE.BufferGeometry[] = [];
  const washerH = head * 0.16;
  const headH = head * 0.5;
  const add = (g: THREE.BufferGeometry, z: number): THREE.BufferGeometry => {
    g.rotateX(Math.PI / 2);
    g.translate(0, 0, z);
    return g.index ? g.toNonIndexed() : g;
  };
  parts.push(add(new THREE.CylinderGeometry(head * 0.7, head * 0.76, washerH, 18), washerH / 2));
  const headGeo = add(new THREE.CylinderGeometry(head * 0.52, head * 0.56, headH, drive === 'allen' ? 22 : 6), washerH + headH / 2);
  if (drive !== 'allen') headGeo.computeVertexNormals();
  parts.push(headGeo);
  // shank with a few thread ridges so the removed bolt reads as a screw (length 0: head only)
  if (length > 0) parts.push(add(new THREE.CylinderGeometry(shankRadius, shankRadius, length, 10, 1, false), -length / 2));
  const ridges = Math.min(5, Math.floor(length / 0.004));
  for (let i = 0; i < ridges; i++) {
    const ridge = new THREE.TorusGeometry(shankRadius, shankRadius * 0.17, 3, 10);
    ridge.translate(0, 0, -length + 0.002 + i * 0.0036);
    parts.push(ridge.toNonIndexed());
  }
  const body = mergeGeometries(parts)!;
  const sides = drive === 'torx' ? 6 : drive === 'xzn' ? 12 : drive === 'allen' ? 6 : 20;
  const recessR = drive === 'hex' ? head * 0.28 : head * 0.27;
  const recess = add(new THREE.CylinderGeometry(recessR, recessR, 0.0006, sides), washerH + headH + 0.0003);
  const geometry = mergeGeometries([body, recess], true)!;
  return { geometry, top: washerH + headH };
}

export function boltMesh(shape: BoltShape, head: THREE.Material, recess: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(shape.geometry, [head, recess]);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A fixed bolt head (decoration) at `pos`, pointing along `dir`. */
export function fixedBolt(shape: BoltShape, material: THREE.Material, recess: THREE.Material, pos: V3, dir: V3): THREE.Mesh {
  const m = boltMesh(shape, material, recess);
  m.position.set(...pos);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...dir).normalize());
  return m;
}

// ---------------------------------------------------------------------------
// Static batching
// ---------------------------------------------------------------------------

/**
 * Merge all meshes below `group` that share a material into one mesh each (draw call saving).
 * Only for content that never moves relative to the group. Meshes named "label", instanced meshes
 * and meshes with material arrays are kept as they are.
 */
export function bake(group: THREE.Group): THREE.Group {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert();
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const keep: THREE.Object3D[] = [];
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (m.name === 'label' || (m as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material) || !m.visible) {
      keep.push(m);
      return;
    }
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, m.matrixWorld));
    if (!g.getAttribute('uv')) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    }
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    }
    g.clearGroups();
    let list = buckets.get(m.material);
    if (!list) buckets.set(m.material, (list = []));
    list.push(g);
  });
  const kept = keep.map((o) => {
    o.updateMatrixWorld(true);
    const matrix = new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld);
    return { o, matrix };
  });
  group.clear();
  for (const [material, list] of buckets) {
    const merged = mergeGeometries(list);
    if (!merged) continue;
    group.add(mesh(merged, material));
  }
  for (const { o, matrix } of kept) {
    matrix.decompose(o.position, o.quaternion, o.scale);
    group.add(o);
  }
  return group;
}
