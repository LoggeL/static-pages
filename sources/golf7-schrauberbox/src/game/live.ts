/**
 * What happens in the 3D world while a minigame is open: effects follow the player's progress,
 * the tool turns, and everything goes back when the player cancels.
 */
import * as THREE from 'three';
import type { EffectId, MinigameHooks, Sound, SoundId, Task } from '../core/types';
import { crankEnd, SWITCH_EFFECTS } from './logic';
import type { ToolView } from './toolView';
import type { SceneWorld } from './world';

/** Without new progress for this long, the player has let go. */
const LET_GO = 0.25;

export class LiveInteraction implements MinigameHooks {
  private readonly start = new Map<EffectId, number>();
  private readonly ramps: { effect: EffectId; to: number }[] = [];
  private value = 0;
  private idle = 0;
  private holding = false;
  private clicks = 0;
  private active = true;
  private angleStage = false;

  constructor(
    private readonly world: SceneWorld,
    private readonly sound: Sound,
    private readonly tool: ToolView,
    private readonly task: Task,
  ) {
    const it = task.interaction;
    const remember = (effect: EffectId): void => {
      if (!this.start.has(effect)) this.start.set(effect, world.value(effect));
    };
    if (it.type === 'hold') {
      for (const action of task.then ?? []) {
        if (action.do !== 'effect' || SWITCH_EFFECTS.has(action.effect) || action.effect === it.flow) continue;
        remember(action.effect);
        this.ramps.push({ effect: action.effect, to: action.to });
      }
      if (it.flow) remember(it.flow);
    }
    if (it.type === 'crank') remember('crankAngle');
    if (it.type === 'tension') remember('tensionerPointer');
  }

  private holdSound(): SoundId | null {
    const it = this.task.interaction;
    if (it.type !== 'hold') return null;
    // draining fluids are audible through the world's own loop
    if (it.flow) return null;
    if (this.task.tool === 'funnel' || this.task.tool === 'sealantGun') return 'pour';
    return null;
  }

  private setHolding(holding: boolean): void {
    if (this.holding === holding) return;
    this.holding = holding;
    const it = this.task.interaction;
    if (it.type !== 'hold') return;
    if (it.flow) this.world.setEffect(it.flow, holding ? 1 : 0);
    const sound = this.holdSound();
    if (sound) this.sound.loop(sound, holding);
  }

  /** A ratchet-like click every `step` units of progress. */
  private tick(amount: number, step: number, id: SoundId): void {
    const clicks = Math.floor(Math.abs(amount) / step);
    if (clicks !== this.clicks) this.sound.play(id);
    this.clicks = clicks;
  }

  progress(value: number): void {
    if (!this.active || !Number.isFinite(value)) return;
    const it = this.task.interaction;
    switch (it.type) {
      case 'hold': {
        const p = THREE.MathUtils.clamp(value, 0, 1);
        if (p > this.value + 1e-5) {
          this.idle = 0;
          this.setHolding(true);
        }
        for (const ramp of this.ramps) {
          this.world.setEffect(ramp.effect, THREE.MathUtils.lerp(this.start.get(ramp.effect) ?? 0, ramp.to, p));
        }
        this.tool.setTurn(Math.sin(p * it.seconds * 5) * 0.06);
        break;
      }
      case 'torque': {
        const share = it.nm ? THREE.MathUtils.clamp(value / it.nm, 0, 1.4) : 0;
        this.tool.setTurn(share * 0.8);
        this.tick(value, Math.max(1, it.nm / 8), 'ratchet');
        break;
      }
      case 'angle':
        this.tool.setTurn(THREE.MathUtils.degToRad(value));
        this.tick(value, 15, 'ratchet');
        break;
      case 'crank': {
        const from = this.start.get('crankAngle') ?? 0;
        const span = crankEnd(from, it.turns) - from;
        const total = it.turns * 360 || span || 360;
        const turned = span * THREE.MathUtils.clamp(value / total, 0, 1);
        this.world.setEffect('crankAngle', from + turned);
        this.tool.setTurn(THREE.MathUtils.degToRad(turned));
        this.tick(turned, 45, 'ratchet');
        break;
      }
      case 'tension': {
        const pointer = THREE.MathUtils.clamp(value, -1, 1);
        this.world.setEffect('tensionerPointer', pointer);
        this.tool.setTurn(pointer * 0.7);
        this.tick(pointer, 0.2, 'ratchet');
        break;
      }
      default:
        break;
    }
    this.value = value;
  }

  angleAfterTorque(degrees: number): void {
    const it = this.task.interaction;
    if (!this.active || it.type !== 'torque' || !it.degrees || !Number.isFinite(degrees)) return;
    if (!this.angleStage) {
      this.angleStage = true;
      this.clicks = 0;
    }
    const startAngle = THREE.MathUtils.clamp(this.value / it.nm, 0, 1.4) * 0.8;
    this.tool.setTurn(startAngle + THREE.MathUtils.degToRad(degrees));
    this.tick(degrees, 15, 'ratchet');
  }

  update(dt: number): void {
    if (!this.holding) return;
    this.idle += dt;
    if (this.idle > LET_GO) this.setHolding(false);
  }

  /** The minigame is over. A cancelled one leaves no trace. */
  finish(completed: boolean): void {
    if (!this.active) return;
    this.setHolding(false);
    this.active = false;
    if (completed) {
      if (this.task.interaction.type === 'torque') this.sound.play('torqueClick');
      this.tool.release();
      return;
    }
    for (const [effect, value] of this.start) this.world.setEffect(effect, value);
    this.tool.hide();
  }
}
