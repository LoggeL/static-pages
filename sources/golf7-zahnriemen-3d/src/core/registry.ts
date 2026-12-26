import * as THREE from 'three';
import type { EffectId, ModelModule, PartDef, PartHandle, PartId } from './types';

interface Entry {
  def: PartDef;
  handle: PartHandle;
  home: THREE.Vector3;
  homeQuat: THREE.Quaternion;
  /** current and wanted removal amount, 0 mounted .. 1 removed */
  t: number;
  goal: number;
  spin: boolean;
}

/** Owns the mounted/removed state of every part and animates it. */
export class PartRegistry {
  private readonly entries = new Map<PartId, Entry>();
  private readonly modules: ModelModule[] = [];

  constructor(private readonly defs: PartDef[]) {}

  add(module: ModelModule): void {
    this.modules.push(module);
    for (const handle of module.parts) {
      const def = this.defs.find((d) => d.id === handle.id);
      if (!def) {
        console.warn(`[parts] ${module.id}: "${handle.id}" is not in the manifest`);
        continue;
      }
      handle.object.userData.partId = handle.id;
      const entry: Entry = {
        def,
        handle,
        home: handle.object.position.clone(),
        homeQuat: handle.object.quaternion.clone(),
        t: 0,
        goal: 0,
        spin: Boolean(handle.spinAxis),
      };
      this.entries.set(handle.id, entry);
      this.set(handle.id, def.initial, false);
    }
  }

  missing(): PartId[] {
    return this.defs.filter((d) => !this.entries.has(d.id)).map((d) => d.id);
  }

  has(id: PartId): boolean {
    return this.entries.has(id);
  }

  def(id: PartId): PartDef | undefined {
    return this.defs.find((d) => d.id === id);
  }

  handle(id: PartId): PartHandle | undefined {
    return this.entries.get(id)?.handle;
  }

  all(): PartHandle[] {
    return [...this.entries.values()].map((e) => e.handle);
  }

  state(id: PartId): 'mounted' | 'removed' {
    const entry = this.entries.get(id);
    if (!entry) return this.def(id)?.initial ?? 'mounted';
    return entry.goal === 0 ? 'mounted' : 'removed';
  }

  set(id: PartId, state: 'mounted' | 'removed', animate = true): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    entry.goal = state === 'mounted' ? 0 : 1;
    entry.handle.object.visible = true;
    // also apply when already at the goal: otherwise a part flipped twice between frames stays visible
    if (!animate || entry.t === entry.goal) {
      entry.t = entry.goal;
      this.apply(entry);
    }
  }

  setCondition(id: PartId, condition: 'old' | 'new'): void {
    this.entries.get(id)?.handle.setCondition?.(condition);
  }

  /** World position of the part's anchor at its mounted pose (stable while the part animates). */
  anchorWorld(id: PartId, out = new THREE.Vector3()): THREE.Vector3 | null {
    const entry = this.entries.get(id);
    if (!entry) return null;
    const { object, anchor } = entry.handle;
    const parent = object.parent;
    out.copy(anchor).multiply(object.scale).applyQuaternion(entry.homeQuat).add(entry.home);
    if (parent) {
      parent.updateWorldMatrix(true, false);
      out.applyMatrix4(parent.matrixWorld);
    }
    return out;
  }

  /** The part a scene object belongs to. */
  idOf(object: THREE.Object3D | null): PartId | null {
    for (let o = object; o; o = o.parent) {
      if (typeof o.userData.partId === 'string') return o.userData.partId as PartId;
    }
    return null;
  }

  effect(id: EffectId, value: number, restoring = false): void {
    for (const module of this.modules) module.effects?.[id]?.(value, restoring);
  }

  get busy(): boolean {
    for (const e of this.entries.values()) if (e.t !== e.goal) return true;
    return false;
  }

  update(dt: number, time: number): void {
    for (const entry of this.entries.values()) {
      if (entry.t === entry.goal) continue;
      const step = dt / (entry.handle.duration ?? 0.7);
      entry.t = entry.goal > entry.t ? Math.min(entry.goal, entry.t + step) : Math.max(entry.goal, entry.t - step);
      this.apply(entry);
    }
    for (const module of this.modules) module.update?.(dt, time);
  }

  private apply(entry: Entry): void {
    const { handle, t } = entry;
    const eased = t * t * (3 - 2 * t);
    if (handle.pose) {
      handle.pose(eased);
    } else {
      handle.object.position.copy(entry.home);
      handle.object.quaternion.copy(entry.homeQuat);
      if (handle.spinAxis) {
        // Seat the socket, break loose, spin out the thread and finally
        // withdraw the fastener. Refit traverses the same motion in reverse.
        const turn = THREE.MathUtils.smoothstep(t, 0.15, 0.4);
        const spin = THREE.MathUtils.smoothstep(t, 0.48, 0.77);
        const pull = THREE.MathUtils.smoothstep(t, 0.71, 0.99);
        handle.object.rotateOnAxis(handle.spinAxis, 0.65 * turn + (Math.PI * 6 - 0.65) * spin);
        if (handle.removeOffset) handle.object.position.addScaledVector(handle.removeOffset, 0.01 * turn + 0.24 * spin + 0.75 * pull);
      } else if (handle.removeOffset) {
        handle.object.position.addScaledVector(handle.removeOffset, eased);
      }
    }
    handle.object.visible = !(t === 1 && (handle.hideWhenRemoved ?? true));
  }
}
