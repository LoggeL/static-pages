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
  /** Arc-length contact interval on each pulley, in the same order as the input. */
  arcs: { start: number; end: number }[];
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

  let length = 0;
  const arcs: BeltPath['arcs'] = [];
  for (const segment of segments) {
    if (segment.kind === 'arc') arcs.push({ start: length, end: length + segment.len });
    length += segment.len;
  }

  return {
    length,
    arcs,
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
  /** Fixed count when the pitch is defined by a specific belt. */
  toothCount?: number;
  /** Optional overlay material that follows the back of a flexible belt. */
  backPrint?: THREE.Material;
  material: THREE.Material;
  /**
   * Lay the belt on against the travel direction: setProgress() then starts with pulley 0's wrap and
   * grows toward the last pulley of the list, then the one before it, and so on.
   */
  layBackwards?: boolean;
}

/** Local axial and vertical deflection, in metres, relative to the installed path. */
export type BeltBend = (s: number) => { lift: number; sag: number };

export interface ToothedBelt {
  group: THREE.Group;
  path: BeltPath;
  /** Move the belt along its path (metres), e.g. while the crankshaft turns. */
  setTravel(s: number): void;
  /** 0..1: draw only part of the loop (starting at pulley 0), for laying the belt on. */
  setProgress(p: number): void;
  setMaterial(material: THREE.Material): void;
  setBackPrint(material: THREE.Material): void;
  /** Lift part of the continuous loop out of the pulley plane. */
  setBend(bend: BeltBend | null): void;
  /** Displace the teeth over the adjustable sprockets, leaving the crank engaged. */
  setPhase(phase: ((s: number) => number) | null): void;
}

const SAMPLES = 420;

export function createToothedBelt(opts: ToothedBeltOptions): ToothedBelt {
  const { pulleys, width, thickness, toothHeight, toothPitch } = opts;
  const path = createBeltPath(pulleys);
  const group = new THREE.Group();

  // Back band: a rectangular cross-section swept along the path (4 faces, hard edges).
  const vCount = (SAMPLES + 1) * 2;
  const positions = new THREE.BufferAttribute(new Float32Array(4 * vCount * 3), 3);
  const normals = new THREE.BufferAttribute(new Float32Array(4 * vCount * 3), 3);
  const indices: number[] = [];
  const faces = [
    // [offset along outward normal, z] pairs for the two edges of each face, plus the face normal (n, z)
    { a: [thickness, width / 2], b: [thickness, -width / 2], n: [1, 0] },
    { a: [-0.0008, -width / 2], b: [-0.0008, width / 2], n: [-1, 0] },
    { a: [-0.0008, width / 2], b: [thickness, width / 2], n: [0, 1] },
    { a: [thickness, -width / 2], b: [-0.0008, -width / 2], n: [0, -1] },
  ];
  for (let f = 0; f < faces.length; f++) {
    for (let i = 0; i < SAMPLES; i++) {
      const k = f * vCount + i * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.setAttribute('normal', normals);
  geometry.setIndex(indices);
  const material = opts.material.clone();
  material.side = THREE.DoubleSide;
  const band = new THREE.Mesh<THREE.BufferGeometry, THREE.Material[]>(geometry, [material]);
  band.castShadow = true;
  band.receiveShadow = true;
  group.add(band);
  let strip: THREE.Mesh<THREE.BufferGeometry, THREE.Material> | undefined;
  if (opts.backPrint) {
    // Reuse the outer face's vertices: the lettering cannot detach from the band.
    const skin = new THREE.BufferGeometry();
    skin.setAttribute('position', positions);
    skin.setAttribute('normal', normals);
    const uv = new THREE.BufferAttribute(new Float32Array(vCount * 2), 2);
    for (let i = 0; i <= SAMPLES; i++) {
      uv.setXY(2 * i, i / SAMPLES, 1);
      uv.setXY(2 * i + 1, i / SAMPLES, 0);
    }
    skin.setAttribute('uv', uv);
    skin.setIndex(indices.slice(0, SAMPLES * 6));
    strip = new THREE.Mesh(skin, opts.backPrint);
    strip.renderOrder = 1;
    group.add(strip);
  }

  const toothCount = toothHeight > 0 ? (opts.toothCount ?? Math.floor(path.length / toothPitch)) : 0;
  const pitch = toothCount ? path.length / toothCount : 0;
  let teeth: THREE.InstancedMesh | null = null;
  if (toothCount) {
    // A broad root and radiused flanks engage the rounded valleys of the sprockets.
    const toothProfile = new THREE.Shape();
    const half = pitch * 0.3;
    toothProfile.moveTo(-half, 0);
    toothProfile.quadraticCurveTo(-half * 0.82, toothHeight, -half * 0.24, toothHeight);
    toothProfile.lineTo(half * 0.24, toothHeight);
    toothProfile.quadraticCurveTo(half * 0.82, toothHeight, half, 0);
    toothProfile.closePath();
    const tooth = new THREE.ExtrudeGeometry(toothProfile, {depth: width, bevelEnabled: false, curveSegments: 4});
    tooth.translate(0, 0, -width / 2);
    teeth = new THREE.InstancedMesh(tooth, material, toothCount);
    teeth.castShadow = true;
    teeth.receiveShadow = true;
    teeth.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    teeth.frustumCulled = false;
    group.add(teeth);
  }

  let travel = 0;
  let progress = 1;
  const m = new THREE.Matrix4();
  let bend: BeltBend | null = null;
  let phase: ((s: number) => number) | null = null;
  const pos = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const inward = new THREE.Vector3();
  const lateral = new THREE.Vector3();
  // Path tangent, inward normal and width direction form the tooth's local frame.
  function frame(s: number): void {
    const p = path.at(s);
    tangent.set(p.dx, p.dy, 0);
    pos.set(p.x, p.y, 0);
    if (bend) {
      const h = 0.0004;
      const a = bend(s - h);
      const b = bend(s + h);
      const c = bend(s);
      tangent.y -= (b.sag - a.sag) / (2 * h);
      tangent.z = (b.lift - a.lift) / (2 * h);
      tangent.normalize();
      pos.y -= c.sag;
      pos.z += c.lift;
    }
    inward.set(-tangent.y, tangent.x, 0).normalize();
    lateral.crossVectors(tangent, inward);
  }

  function sweep(): void {
    for (let i = 0; i <= SAMPLES; i++) {
      frame((i / SAMPLES) * path.length);
      for (let f = 0; f < faces.length; f++) {
        const face = faces[f];
        for (let edge = 0; edge < 2; edge++) {
          const index = f * vCount + i * 2 + edge;
          const [off, z] = edge ? face.b : face.a;
          positions.setXYZ(index, pos.x - inward.x * off + lateral.x * z,
            pos.y - inward.y * off + lateral.y * z, pos.z + lateral.z * z);
          normals.setXYZ(index, -inward.x * face.n[0] + lateral.x * face.n[1],
            -inward.y * face.n[0] + lateral.y * face.n[1], lateral.z * face.n[1]);
        }
      }
    }
    positions.needsUpdate = true;
    normals.needsUpdate = true;
    geometry.computeBoundingSphere();
    geometry.boundingBox = null;
    if (strip) {
      strip.geometry.boundingBox = null;
      strip.geometry.boundingSphere = geometry.boundingSphere;
    }
  }
  sweep();

  // arc length at which pulley 0's wrap ends (the first segment of the path)
  const firstArc = path.arcs[0].end;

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
    if (progress === 1) geometry.addGroup(0, 4 * perFace, 0);
    else for (let f = 0; f < 4; f++) {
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
      if (progress !== 1 && !visibleRanges.some(([a, b]) => s >= a && s <= b)) continue;
      frame(phase ? s + phase(s) : s);
      teeth.setMatrixAt(visible++, m.makeBasis(tangent, inward, lateral).setPosition(pos));
    }
    teeth.count = visible;
    teeth.instanceMatrix.needsUpdate = true;
    teeth.boundingSphere = null;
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
    setBend(next) {
      if (!next && !bend) return;
      bend = next;
      sweep();
      update();
    },
    setPhase(next) {
      phase = next;
      update();
    },
    setBackPrint(next) {
      if (strip) strip.material = next;
    },
    setMaterial(next) {
      material.copy(next);
      material.side = THREE.DoubleSide;
      material.needsUpdate = true;
    },
  };
}
