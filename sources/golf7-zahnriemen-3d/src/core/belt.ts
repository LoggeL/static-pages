import * as THREE from 'three';

/** A pulley in the belt's local XY plane. Radius is the pitch radius (where the belt's neutral line runs). */
export interface BeltPulley {
  x: number;
  y: number;
  r: number;
  /** +1: belt wraps it counter-clockwise (pulley inside the loop, toothed side touches). -1: back-side idler. */
  wrap: 1 | -1;
}

export interface BeltPath {
  length: number;
  /** Point and unit travel direction at arc length s (wraps around). */
  at(s: number): { x: number; y: number; dx: number; dy: number };
}

type Segment =
  | { kind: 'line'; len: number; x: number; y: number; dx: number; dy: number }
  | { kind: 'arc'; len: number; cx: number; cy: number; r: number; a0: number; dir: 1 | -1 };

/** Pulleys are listed in belt travel order. The main loop must run counter-clockwise (wrap +1 pulleys). */
export function createBeltPath(pulleys: BeltPulley[]): BeltPath {
  const n = pulleys.length;
  const tangents = pulleys.map((a, i) => {
    const b = pulleys[(i + 1) % n];
    const Dx = b.x - a.x;
    const Dy = b.y - a.y;
    const L = Math.hypot(Dx, Dy);
    const ra = a.wrap * a.r;
    const rb = b.wrap * b.r;
    const alpha = Math.atan2(Dy, Dx) - Math.asin(THREE.MathUtils.clamp((rb - ra) / L, -1, 1));
    const dx = Math.cos(alpha);
    const dy = Math.sin(alpha);
    // right normal of travel direction
    const nx = dy;
    const ny = -dx;
    return {
      dx,
      dy,
      start: { x: a.x + ra * nx, y: a.y + ra * ny },
      end: { x: b.x + rb * nx, y: b.y + rb * ny },
    };
  });

  const segments: Segment[] = [];
  const TAU = Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const p = pulleys[i];
    const incoming = tangents[(i - 1 + n) % n].end;
    const outgoing = tangents[i].start;
    const a0 = Math.atan2(incoming.y - p.y, incoming.x - p.x);
    const a1 = Math.atan2(outgoing.y - p.y, outgoing.x - p.x);
    let sweep = p.wrap === 1 ? a1 - a0 : a0 - a1;
    sweep = ((sweep % TAU) + TAU) % TAU;
    segments.push({ kind: 'arc', len: sweep * p.r, cx: p.x, cy: p.y, r: p.r, a0, dir: p.wrap });
    const t = tangents[i];
    segments.push({
      kind: 'line',
      len: Math.hypot(t.end.x - t.start.x, t.end.y - t.start.y),
      x: t.start.x,
      y: t.start.y,
      dx: t.dx,
      dy: t.dy,
    });
  }

  const length = segments.reduce((sum, s) => sum + s.len, 0);

  return {
    length,
    at(s) {
      let rest = ((s % length) + length) % length;
      let seg = segments[0];
      for (const candidate of segments) {
        seg = candidate;
        if (rest <= candidate.len) break;
        rest -= candidate.len;
      }
      if (seg.kind === 'line') {
        return { x: seg.x + seg.dx * rest, y: seg.y + seg.dy * rest, dx: seg.dx, dy: seg.dy };
      }
      const a = seg.a0 + seg.dir * (rest / seg.r);
      return {
        x: seg.cx + seg.r * Math.cos(a),
        y: seg.cy + seg.r * Math.sin(a),
        dx: -Math.sin(a) * seg.dir,
        dy: Math.cos(a) * seg.dir,
      };
    },
  };
}

export interface ToothedBeltOptions {
  pulleys: BeltPulley[];
  /** Extent along local Z. */
  width: number;
  /** Belt back, outward from the pitch line. */
  thickness: number;
  /** 0 for a smooth belt. */
  toothHeight: number;
  toothPitch: number;
  material: THREE.Material;
  /**
   * Lay the belt on against the travel direction: setProgress() then starts with pulley 0's wrap and
   * grows toward the last pulley of the list, then the one before it, and so on.
   */
  layBackwards?: boolean;
}

export interface ToothedBelt {
  group: THREE.Group;
  path: BeltPath;
  /** Move the belt along its path (metres), e.g. while the crankshaft turns. */
  setTravel(s: number): void;
  /** 0..1: draw only part of the loop (starting at pulley 0), for laying the belt on. */
  setProgress(p: number): void;
  setMaterial(material: THREE.Material): void;
}

const SAMPLES = 420;

export function createToothedBelt(opts: ToothedBeltOptions): ToothedBelt {
  const { pulleys, width, thickness, toothHeight, toothPitch } = opts;
  const path = createBeltPath(pulleys);
  const group = new THREE.Group();

  // Back band: a rectangular cross-section swept along the path (4 faces, hard edges).
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const faces = [
    // [offset along outward normal, z] pairs for the two edges of each face, plus the face normal (n, z)
    { a: [thickness, width / 2], b: [thickness, -width / 2], n: [1, 0] },
    { a: [-0.0008, -width / 2], b: [-0.0008, width / 2], n: [-1, 0] },
    { a: [-0.0008, width / 2], b: [thickness, width / 2], n: [0, 1] },
    { a: [thickness, -width / 2], b: [-0.0008, -width / 2], n: [0, -1] },
  ];
  for (const face of faces) {
    const base = positions.length / 3;
    for (let i = 0; i <= SAMPLES; i++) {
      const p = path.at((i / SAMPLES) * path.length * (i === SAMPLES ? 0.999999 : 1));
      const ox = p.dy; // outward normal = right of travel
      const oy = -p.dx;
      for (const [off, z] of [face.a, face.b]) {
        positions.push(p.x + ox * off, p.y + oy * off, z);
        normals.push(ox * face.n[0], oy * face.n[0], face.n[1]);
      }
    }
    for (let i = 0; i < SAMPLES; i++) {
      const k = base + i * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  const material = opts.material.clone();
  material.side = THREE.DoubleSide;
  const band = new THREE.Mesh<THREE.BufferGeometry, THREE.Material[]>(geometry, [material]);
  band.castShadow = true;
  group.add(band);

  const toothCount = toothHeight > 0 ? Math.floor(path.length / toothPitch) : 0;
  const pitch = toothCount ? path.length / toothCount : 0;
  let teeth: THREE.InstancedMesh | null = null;
  if (toothCount) {
    const tooth = new THREE.CylinderGeometry(pitch * 0.3, pitch * 0.3, width, 10);
    tooth.rotateX(Math.PI / 2);
    tooth.scale(1, toothHeight / (pitch * 0.6), 1);
    teeth = new THREE.InstancedMesh(tooth, material, toothCount);
    teeth.castShadow = true;
    teeth.frustumCulled = false;
    group.add(teeth);
  }

  let travel = 0;
  let progress = 1;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const zAxis = new THREE.Vector3(0, 0, 1);

  // arc length at which pulley 0's wrap ends (the first segment of the path)
  let firstArc = 0;
  if (opts.layBackwards) {
    const first = pulleys[0];
    for (let s = 0; s < path.length; s += 0.001) {
      const p = path.at(s);
      if (Math.abs(Math.hypot(p.x - first.x, p.y - first.y) - first.r) > 0.0004) break;
      firstArc = s;
    }
  }

  /** Visible arc-length intervals for the current progress. */
  function intervals(): [number, number][] {
    const len = progress * path.length;
    if (!opts.layBackwards || progress >= 1) return [[0, len]];
    const from = firstArc - len;
    return from >= 0 ? [[from, firstArc]] : [[0, firstArc], [path.length + from, path.length]];
  }

  function update(): void {
    // the 4 faces are stored one after another, so a partial loop needs groups
    geometry.clearGroups();
    const perFace = SAMPLES * 6;
    const visibleRanges = intervals();
    for (let f = 0; f < 4; f++) {
      for (const [a, b] of visibleRanges) {
        const i0 = Math.round((a / path.length) * SAMPLES);
        const i1 = Math.round((b / path.length) * SAMPLES);
        geometry.addGroup(f * perFace + i0 * 6, (i1 - i0) * 6, 0);
      }
    }
    if (!teeth) return;
    let visible = 0;
    for (let i = 0; i < toothCount; i++) {
      const s = (((i * pitch + travel) % path.length) + path.length) % path.length;
      if (!visibleRanges.some(([a, b]) => s >= a && s <= b)) continue;
      const p = path.at(s);
      // inward = left of travel
      pos.set(p.x - p.dy * (toothHeight / 2), p.y + p.dx * (toothHeight / 2), 0);
      q.setFromAxisAngle(zAxis, Math.atan2(p.dy, p.dx));
      teeth.setMatrixAt(visible++, m.compose(pos, q, one));
    }
    teeth.count = visible;
    teeth.instanceMatrix.needsUpdate = true;
  }
  update();

  return {
    group,
    path,
    setTravel(s) {
      travel = s;
      update();
    },
    setProgress(p) {
      progress = THREE.MathUtils.clamp(p, 0, 1);
      update();
    },
    setMaterial(next) {
      material.copy(next);
      material.side = THREE.DoubleSide;
      material.needsUpdate = true;
    },
  };
}
