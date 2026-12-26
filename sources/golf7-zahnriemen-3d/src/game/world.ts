/**
 * The 3D side of the world state: parts (through the PartRegistry), effects with ramps, the lift,
 * previews of parts that still have to be fitted, and the looping sounds that follow from all that.
 */
import * as THREE from 'three';
import { LIFT } from '../core/layout';
import { PartRegistry } from '../core/registry';
import type { EffectId, ModelModule, PartDef, PartId, Sound, SoundId } from '../core/types';
import { EFFECT_DEFAULTS, SWITCH_EFFECTS, type Change, type LiftPos, type WorldState } from './logic';

interface Ramp {
  to: number;
  seconds: number;
  time: number;
  from: number | null;
}

/** Metres per second of the lift (the ends are eased). */
const LIFT_SPEED = 0.5;
const PROGRESS_EFFECTS: EffectId[] = ['timingBeltProgress', 'oilBeltProgress'];

export class SceneWorld {
  readonly registry: PartRegistry;
  /** Everything that goes up with the lift. */
  readonly carRoot = new THREE.Group();
  /** Roots to raycast against. */
  readonly roots: THREE.Object3D[] = [];
  liftY = 0;

  private liftMove: { from: number; to: number; time: number; duration: number } | null = null;
  private readonly values = new Map<EffectId, number>();
  private readonly ramps = new Map<EffectId, Ramp[]>();
  private readonly fresh = new Set<PartId>();
  private readonly home = new Map<PartId, { position: THREE.Vector3; quaternion: THREE.Quaternion }>();
  private readonly radii = new Map<PartId, number>();
  private readonly previews = new Set<PartId>();
  private readonly loops = new Map<SoundId, boolean>();
  private loopsAllowed = true;
  private time = 0;

  constructor(
    scene: THREE.Scene,
    modules: ModelModule[],
    defs: PartDef[],
    private readonly sound: Sound,
  ) {
    this.registry = new PartRegistry(defs);
    this.carRoot.name = 'game.car';
    scene.add(this.carRoot);
    this.roots.push(this.carRoot);
    for (const module of modules) {
      if (module.car) this.carRoot.add(module.car);
      if (module.world) {
        scene.add(module.world);
        this.roots.push(module.world);
      }
    }
    // remember the mounted pose before the registry moves parts that start out removed
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const size = new THREE.Vector3();
    for (const module of modules) {
      for (const handle of module.parts) {
        this.home.set(handle.id, {
          position: handle.object.position.clone(),
          quaternion: handle.object.quaternion.clone(),
        });
        box.setFromObject(handle.object);
        this.radii.set(handle.id, box.isEmpty() ? 0.03 : box.getSize(size).length() / 2);
      }
    }
    for (const module of modules) this.registry.add(module);
    this.registry.effect('liftHeight', 0);
  }

  // ---- effects --------------------------------------------------------------

  value(effect: EffectId): number {
    return this.values.get(effect) ?? EFFECT_DEFAULTS[effect];
  }

  /** Set an effect right away, cancelling any ramp on it. */
  setEffect(effect: EffectId, value: number): void {
    this.ramps.delete(effect);
    this.write(effect, value);
  }

  /** Ramps on the same effect run one after another. */
  rampEffect(effect: EffectId, to: number, seconds: number): void {
    const queue = this.ramps.get(effect);
    if (!queue && seconds <= 0) {
      this.write(effect, to);
      return;
    }
    const ramp: Ramp = { to, seconds, time: 0, from: null };
    if (queue) queue.push(ramp);
    else this.ramps.set(effect, [ramp]);
  }

  private write(effect: EffectId, value: number, quiet = false): void {
    const before = this.value(effect);
    this.values.set(effect, value);
    this.registry.effect(effect, value, quiet);
    if (effect === 'engineRunning' && value > 0.5 && before <= 0.5 && !quiet && this.loopsAllowed) {
      this.sound.play('engineStart');
    }
    this.syncLoops();
  }

  private updateRamps(dt: number): void {
    for (const [effect, queue] of this.ramps) {
      const ramp = queue[0];
      const isSwitch = SWITCH_EFFECTS.has(effect);
      if (ramp.from === null) {
        ramp.from = this.value(effect);
        // a switch turns on at the start of its time and off at the end of it
        if (isSwitch && ramp.to > ramp.from) this.write(effect, ramp.to);
      }
      ramp.time += dt;
      const k = ramp.seconds > 0 ? Math.min(1, ramp.time / ramp.seconds) : 1;
      if (k >= 1) {
        this.write(effect, ramp.to);
        queue.shift();
        if (!queue.length) this.ramps.delete(effect);
      } else if (!isSwitch) {
        this.write(effect, THREE.MathUtils.lerp(ramp.from, ramp.to, k));
      }
    }
  }

  // ---- sounds ---------------------------------------------------------------

  /** Switch all world loops off (hidden tab, menus) or back to what the state asks for. */
  setLoopsAllowed(allowed: boolean): void {
    this.loopsAllowed = allowed;
    this.syncLoops();
  }

  private loop(id: SoundId, on: boolean): void {
    if ((this.loops.get(id) ?? false) === on) return;
    this.loops.set(id, on);
    this.sound.loop(id, on);
  }

  private syncLoops(): void {
    const allowed = this.loopsAllowed;
    this.loop('engineIdle', allowed && this.value('engineRunning') > 0.5);
    this.loop('drain', allowed && (this.value('oilFlow') > 0.5 || this.value('coolantFlow') > 0.5));
    this.loop('lift', allowed && this.liftMove !== null);
  }

  // ---- lift -----------------------------------------------------------------

  setLift(position: LiftPos, animate: boolean): void {
    const to = LIFT[position];
    if (!animate) {
      this.liftMove = null;
      this.placeLift(to);
      this.syncLoops();
      return;
    }
    if (this.liftMove?.to === to) return;
    const distance = Math.abs(to - this.liftY);
    this.liftMove = distance < 1e-4 ? null : { from: this.liftY, to, time: 0, duration: Math.max(0.9, distance / LIFT_SPEED) };
    this.syncLoops();
  }

  get liftMoving(): boolean {
    return this.liftMove !== null;
  }

  /** The height the lift is at or heading for. */
  get liftTarget(): number {
    return this.liftMove?.to ?? this.liftY;
  }

  private placeLift(y: number): void {
    this.liftY = y;
    this.carRoot.position.y = y;
    this.carRoot.updateMatrixWorld(true);
    this.registry.effect('liftHeight', y);
  }

  private updateLift(dt: number): void {
    const move = this.liftMove;
    if (!move) return;
    move.time += dt;
    const k = Math.min(1, move.time / move.duration);
    this.placeLift(THREE.MathUtils.lerp(move.from, move.to, k * k * (3 - 2 * k)));
    if (k >= 1) {
      this.liftMove = null;
      this.syncLoops();
    }
  }

  // ---- parts ----------------------------------------------------------------

  /** Carry out changes. `snap` lists parts that appear in place without their animation. */
  apply(changes: Change[], animate = true, snap?: ReadonlySet<PartId>): void {
    for (const change of changes) {
      switch (change.kind) {
        case 'fresh':
          this.dropPreview(change.part);
          this.fresh.add(change.part);
          this.registry.setCondition(change.part, 'new');
          break;
        case 'part':
          this.dropPreview(change.part);
          this.registry.set(change.part, change.state, animate && !snap?.has(change.part));
          break;
        case 'effect':
          if (animate) {
            const seconds = change.seconds ?? (SWITCH_EFFECTS.has(change.effect) ? 0 : 0.5);
            this.rampEffect(change.effect, change.value, seconds);
          } else {
            this.setEffect(change.effect, change.value);
          }
          break;
        case 'lift':
          this.setLift(change.to, animate);
          break;
      }
    }
  }

  /** Put the scene into exactly this state, without animations. */
  restore(state: WorldState): void {
    for (const id of [...this.previews]) this.dropPreview(id);
    this.ramps.clear();
    // only effects that were ever sent need to go back to their default
    const effects = new Set<EffectId>([...this.values.keys(), ...state.effects.keys()]);
    for (const effect of effects) this.write(effect, state.effects.get(effect) ?? EFFECT_DEFAULTS[effect], true);
    this.setLift(state.lift, false);
    for (const [id, part] of state.parts) this.registry.set(id, part, false);
    for (const id of [...this.fresh]) {
      if (state.fresh.has(id)) continue;
      this.registry.setCondition(id, 'old');
      this.fresh.delete(id);
    }
    for (const id of state.fresh) {
      this.fresh.add(id);
      this.registry.setCondition(id, 'new');
    }
    // a half laid belt must stay visible although its part is not fitted yet
    for (const effect of PROGRESS_EFFECTS) {
      const value = state.effects.get(effect);
      if (value !== undefined && value > 0 && value < 1) this.registry.effect(effect, value);
    }
  }

  /**
   * Show the given removed parts at their mounted place, so that the player can see (and click)
   * where they go. Parts still animating are picked up once they are gone. True when it changed.
   */
  syncPreviews(wanted: ReadonlySet<PartId>): boolean {
    let changed = false;
    for (const id of [...this.previews]) {
      if (wanted.has(id)) continue;
      this.dropPreview(id);
      changed = true;
    }
    for (const id of wanted) {
      if (this.previews.has(id)) continue;
      const handle = this.registry.handle(id);
      if (!handle || handle.object.visible || this.registry.state(id) !== 'removed') continue;
      if (handle.pose) {
        handle.pose(0, true);
      } else {
        const home = this.home.get(id);
        if (home) {
          handle.object.position.copy(home.position);
          handle.object.quaternion.copy(home.quaternion);
        }
      }
      handle.object.visible = true;
      this.previews.add(id);
      changed = true;
    }
    return changed;
  }

  private dropPreview(id: PartId): void {
    if (!this.previews.delete(id)) return;
    this.registry.set(id, this.registry.state(id), false);
  }

  get previewIds(): ReadonlySet<PartId> {
    return this.previews;
  }

  object(id: PartId): THREE.Object3D | null {
    return this.registry.handle(id)?.object ?? null;
  }

  /**
   * World position of the part's anchor: where it is now (a preview already stands in its mounted
   * place), or where it goes when it is not drawn at all.
   */
  anchor(id: PartId, out = new THREE.Vector3()): THREE.Vector3 | null {
    const handle = this.registry.handle(id);
    if (!handle) return null;
    if (!handle.object.visible) return this.registry.anchorWorld(id, out);
    handle.object.updateWorldMatrix(true, false);
    return handle.object.localToWorld(out.copy(handle.anchor));
  }

  /** Rough size of a part (bounding sphere radius at the mounted pose). */
  radius(id: PartId): number {
    return this.radii.get(id) ?? 0.03;
  }

  isOnCar(id: PartId): boolean {
    for (let o = this.object(id); o; o = o.parent) if (o === this.carRoot) return true;
    return false;
  }

  /** World direction pointing out of the part: the way a bolt comes out and a tool comes in. */
  outward(id: PartId, out = new THREE.Vector3()): THREE.Vector3 {
    const handle = this.registry.handle(id);
    if (!handle) return out.set(0, 1, 0);
    const view = handle.view.dir.clone().normalize();
    const parent = new THREE.Quaternion();
    handle.object.parent?.getWorldQuaternion(parent);
    if (handle.spinAxis) {
      const home = this.home.get(id)?.quaternion ?? handle.object.quaternion;
      out.copy(handle.spinAxis).applyQuaternion(home).applyQuaternion(parent).normalize();
      return out.dot(view) < 0 ? out.negate() : out;
    }
    if (handle.removeOffset && handle.removeOffset.lengthSq() > 1e-8) {
      out.copy(handle.removeOffset).applyQuaternion(parent).normalize();
      if (out.dot(view) > 0.35) return out;
    }
    return out.copy(view);
  }

  get settled(): boolean {
    return !this.liftMove && !this.ramps.size && !this.registry.busy;
  }

  update(dt: number): void {
    this.time += dt;
    this.updateLift(dt);
    this.updateRamps(dt);
    this.registry.update(dt, this.time);
  }
}
