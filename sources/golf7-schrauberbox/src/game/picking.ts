/**
 * What is under the pointer, and what stands between the camera and a target.
 * Hidden and see-through things never block; small targets are caught by screen distance.
 */
import * as THREE from 'three';
import type { PartId } from '../core/types';
import { RIGHT_FENDER } from './clutter';
import { raycastMesh } from './raycast';
import type { SceneWorld } from './world';

export interface Pick {
  part: PartId | null;
  /** World position of the hit, when the ray hit something. */
  point: THREE.Vector3 | null;
}

export interface PickOptions {
  /** Parts the player is meant to hit right now. They get the benefit of the doubt. */
  targets: ReadonlySet<PartId>;
  /** Catch radius around a target's anchor, CSS pixels. */
  radius: number;
}

/** A hit this much in front of a target's anchor still counts as "on the target's surface". */
const SURFACE = 0.12;
/** Parts smaller than this are hit exactly or not at all. */
const SMALL = 0.04;

function visible(object: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = object; o; o = o.parent) if (!o.visible) return false;
  return true;
}

function seeThrough(material: THREE.Material | THREE.Material[]): boolean {
  const m = Array.isArray(material) ? material[0] : material;
  if (!m) return true;
  return m.visible === false || m.colorWrite === false || (m.transparent && m.opacity < 0.45);
}

export class Picker {
  /** Objects currently drawn translucent: clicks go through them. */
  ghosted: ReadonlySet<THREE.Object3D> = new Set();
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();

  constructor(
    private readonly world: SceneWorld,
    private readonly camera: THREE.PerspectiveCamera,
  ) {}

  /** Visible, solid meshes under `from` along the current ray, nearest first. */
  private cast(far = Infinity, from: THREE.Object3D[] = this.world.roots): THREE.Intersection[] {
    this.raycaster.far = far;
    const hits: THREE.Intersection[] = [];
    const walk = (node: THREE.Object3D): void => {
      if (!node.visible) return;
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh === true && !mesh.userData.noPick && !seeThrough(mesh.material)) {
        raycastMesh(this.raycaster, mesh, hits);
      }
      for (const child of node.children) walk(child);
    };
    for (const root of from) if (!root.parent || visible(root.parent)) walk(root);
    return hits.sort((a, b) => a.distance - b.distance);
  }

  private isGhost(object: THREE.Object3D): boolean {
    for (let o: THREE.Object3D | null = object; o; o = o.parent) if (this.ghosted.has(o)) return true;
    return false;
  }

  private aim(x: number, y: number, width: number, height: number): void {
    this.ndc.set((x / width) * 2 - 1, -(y / height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
  }

  /** Solid hits under a screen point, ghosted things removed unless they are wanted. */
  private under(x: number, y: number, width: number, height: number, targets: ReadonlySet<PartId>): THREE.Intersection[] {
    this.aim(x, y, width, height);
    const previews = this.world.previewIds;
    return this.cast().filter((hit) => {
      if (!this.isGhost(hit.object)) return true;
      const id = this.world.registry.idOf(hit.object);
      return id !== null && (targets.has(id) || previews.has(id));
    });
  }

  private screenOf(point: THREE.Vector3, width: number, height: number): { x: number; y: number } | null {
    const p = point.clone().project(this.camera);
    if (p.z > 1 || p.z < -1) return null;
    return { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height };
  }

  pick(x: number, y: number, width: number, height: number, options: PickOptions): Pick {
    const { targets, radius } = options;
    const idOf = (hit: THREE.Intersection | undefined): PartId | null =>
      hit ? this.world.registry.idOf(hit.object) : null;
    const hits = this.under(x, y, width, height, targets);
    const first = hits[0];
    const firstId = idOf(first);
    const result = (part: PartId | null): Pick => ({ part, point: first?.point.clone() ?? null });

    // A neighbouring lift button or the emergency stop must never snap to the active switch.
    if (first?.object.userData.blockAssist) return result(firstId);
    if (firstId && targets.has(firstId)) return result(firstId);
    // flush or overlapping surfaces: a target right behind the first thing wins
    for (const hit of hits) {
      if (!first || hit.distance > first.distance + 0.012) break;
      const id = idOf(hit);
      if (id && targets.has(id)) return result(id);
    }

    // near enough to a target's anchor on screen, and not behind something solid
    let best: { id: PartId; d: number } | null = null;
    const anchor = new THREE.Vector3();
    for (const id of targets) {
      if (!this.world.anchor(id, anchor)) continue;
      const s = this.screenOf(anchor, width, height);
      if (!s) continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d > radius || (best && d >= best.d)) continue;
      if (first && first.distance < anchor.distanceTo(this.camera.position) - SURFACE) continue;
      best = { id, d };
    }
    if (best) {
      // a small neighbour that was hit squarely beats a target that was only nearly hit
      const neighbour = firstId !== null && this.world.radius(firstId) < SMALL;
      if (!neighbour || best.d < radius * 0.35) return result(best.id);
      return result(firstId);
    }

    // thin or oddly shaped targets: look a little around the pointer
    if (targets.size) {
      const r = radius * 0.55;
      const objects = [...targets].map((id) => this.world.object(id)).filter((o) => o !== null);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const px = x + Math.cos(a) * r;
        const py = y + Math.sin(a) * r;
        // asking the targets alone is cheap; only then look what is in front of them
        this.aim(px, py, width, height);
        if (!this.cast(Infinity, objects).length) continue;
        const id = idOf(this.under(px, py, width, height, targets)[0]);
        if (id && targets.has(id)) return result(id);
      }
    }
    return result(firstId);
  }

  // ---- occlusion ------------------------------------------------------------

  /**
   * The things to turn translucent so that the targets can be seen from the current camera.
   * The first target is probed carefully, the others with a single ray each.
   */
  occluders(targets: PartId[]): THREE.Object3D[] {
    const result = new Set<THREE.Object3D>();
    const keep = new Set<THREE.Object3D>();
    for (const id of targets) {
      const object = this.world.object(id);
      if (object) keep.add(object);
    }
    const eye = this.camera.position;
    this.raycaster.camera = this.camera;
    const anchor = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const side = new THREE.Vector3();
    const up = new THREE.Vector3();
    const sample = new THREE.Vector3();
    const projected = new THREE.Vector3();

    targets.slice(0, 6).forEach((id, index) => {
      if (!this.world.anchor(id, anchor)) return;
      projected.copy(anchor).project(this.camera);
      if (Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1 || Math.abs(projected.z) > 1) return;
      dir.copy(anchor).sub(eye).normalize();
      side.crossVectors(dir, THREE.Object3D.DEFAULT_UP);
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
      side.normalize();
      up.crossVectors(side, dir).normalize();
      const r = Math.min(0.03, this.world.radius(id) * 0.55);
      const offsets = index === 0 ? [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, 0]];
      // Count distinct rays per part. A thin edge clipped by just one peripheral
      // ray does not justify turning the whole component transparent.
      const votes = new Map<THREE.Object3D, number>();
      for (const [a, b] of offsets) {
        sample.copy(anchor).addScaledVector(side, a * r).addScaledVector(up, b * r);
        const distance = sample.distanceTo(eye);
        this.raycaster.set(eye, dir.copy(sample).sub(eye).normalize());
        const seen = new Set<THREE.Object3D>();
        for (const hit of this.cast(distance - Math.min(0.018, r * 0.65))) {
          // A target's anchor can be inside it. Stop at its visible surface so
          // components behind the near face cannot be selected as blockers.
          if (this.partOfAny(hit.object, keep)) break;
          const unit = this.unit(hit.object, keep);
          if (!unit || seen.has(unit)) continue;
          seen.add(unit);
          if (a === 0 && b === 0) result.add(unit);
          else votes.set(unit, (votes.get(unit) ?? 0) + 1);
        }
      }
      for (const [object, count] of votes) if (count >= 2) result.add(object);
    });
    return [...result];
  }

  /**
   * Body panels between the camera and any of these world points: the painted shell (the car module's
   * group 'car.shell') and the right-hand fender. Clear only panels crossing a sightline.
   */
  shellBlockers(points: THREE.Vector3[], across: boolean, wholeDrive = false): THREE.Object3D[] {
    const fender: THREE.Object3D[] = [];
    this.world.carRoot.traverse((o) => {
      if (RIGHT_FENDER.has(o.name)) fender.push(o);
    });
    const shell = this.world.carRoot.getObjectByName('car.shell');
    const roots = shell ? [shell, ...fender.filter((o) => o.parent !== shell)] : fender;
    const found = new Set<THREE.Object3D>();
    const eye = this.camera.position;
    const dir = new THREE.Vector3();
    this.raycaster.camera = this.camera;
    for (const point of points) {
      const far = point.distanceTo(eye) - 0.03;
      if (far <= 0) continue;
      this.raycaster.set(eye, dir.copy(point).sub(eye).normalize());
      for (const hit of this.cast(far, roots)) found.add(hit.object);
    }
    // Keep seams together with the painted skin. The inner rail also contains
    // disjoint brackets and cable runs which must not all vanish as a unit.
    if (across && (wholeDrive || [...found].some((o) => RIGHT_FENDER.has(o.name) && o.name !== 'car.bay.rightRail'))) {
      for (const o of fender) if (o.name !== 'car.bay.rightRail') found.add(o);
    }
    return [...found];
  }

  private partOfAny(object: THREE.Object3D, set: ReadonlySet<THREE.Object3D>): boolean {
    for (let o: THREE.Object3D | null = object; o; o = o.parent) if (set.has(o)) return true;
    return false;
  }

  /** What to ghost for a blocking mesh: its whole part, or just the mesh. Never the building. */
  private unit(mesh: THREE.Object3D, keep: ReadonlySet<THREE.Object3D>): THREE.Object3D | null {
    const id = this.world.registry.idOf(mesh);
    const part = id ? this.world.object(id) : null;
    if (part) {
      // a part that carries one of the targets cannot be ghosted as a whole
      for (const target of keep) for (let o = target.parent; o; o = o.parent) if (o === part) return mesh;
      return part;
    }
    if (!this.world.carRoot.getObjectById(mesh.id)) {
      const geometry = (mesh as THREE.Mesh).geometry;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      if ((geometry.boundingSphere?.radius ?? 0) > 1.5) return null;
    }
    return mesh;
  }
}

/** The fewest objects that cover everything under `roots` except what `keep` contains. */
export function everythingBut(roots: THREE.Object3D[], keep: ReadonlySet<THREE.Object3D>): THREE.Object3D[] {
  const holdsKept = new Set<THREE.Object3D>();
  for (const object of keep) for (let o = object.parent; o; o = o.parent) holdsKept.add(o);
  const result: THREE.Object3D[] = [];
  const walk = (node: THREE.Object3D): void => {
    if (keep.has(node)) return;
    if (holdsKept.has(node) || roots.includes(node)) {
      // a mesh that carries a kept child cannot be ghosted without ghosting the child
      for (const child of node.children) walk(child);
      return;
    }
    result.push(node);
  };
  for (const root of roots) walk(root);
  return result;
}
