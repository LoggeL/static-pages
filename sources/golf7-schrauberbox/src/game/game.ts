/**
 * The game itself: which task is active, what a tap does, and everything that follows from it
 * (world changes, camera, highlights, marker, score, saving). The rules live in logic.ts.
 */
import * as THREE from 'three';
import { LIFT } from '../core/layout';
import type {
  CameraPreset,
  GameDebugApi,
  GameDeps,
  GameMode,
  GameView,
  Interaction,
  MinigameResult,
  MinigameSpec,
  PartId,
  Task,
  ToolId,
  Ui,
  UiCallbacks,
} from '../core/types';
import { CameraRig, type Insets, type ViewHint } from './camera';
import {
  coverInTheWay,
  FENDER_COVER,
  HOOD,
  fromTheSide,
  lookingAtEngine,
  RIGHT_FENDER,
  RIGHT_RAIL,
  sightPoints,
  splitOff,
  standsBefore,
} from './clutter';
import { attachInput, type InputHandlers } from './input';
import { LiveInteraction } from './live';
import {
  accuracy,
  allowedTargets,
  applyCompletion,
  applyTarget,
  autoTarget,
  blockedMessage,
  blockersFor,
  checkTarget,
  createRules,
  emptyScore,
  enterStep,
  enterTask,
  initialWorld,
  isOrdered,
  partLabel,
  pendingTargets,
  replay,
  restCount,
  stepStart,
  targetBlockers,
  taskProblems,
  validate,
  type FlatTask,
  type Rules,
  type TargetCheck,
  type WorldState,
} from './logic';
import { markerAt } from './marker';
import { everythingBut, Picker } from './picking';
import { createSaves, type Saves } from './save';
import { partDetail, TEXT, toolSound, verbFor } from './text';
import { ToolView, type ToolSpot } from './toolView';
import { SceneWorld } from './world';
import { Garage } from '../sandbox/garage';
import { Finishes } from '../sandbox/finish';
import { hasGarageSave } from '../sandbox/session';
import type { SandboxCommand } from '../sandbox/ui';

/**
 * Who is doing the work: the player, the "do it for me" button, "finish the rest" of a series, or an
 * automated play-through.
 */
type Source = 'player' | 'skip' | 'rest' | 'auto';
type Timer = { tag: string; left: number; run: () => void };
interface CameraOptions {
  /** Fly even if the targets are already visible. */
  force?: boolean;
  instant?: boolean;
  /** A new task: want to see all of its targets, not just the next one. */
  whole?: boolean;
  /** A step begins here, or the game was loaded into this task. */
  arriving?: boolean;
}

const MINIGAMES: ReadonlySet<Interaction['type']> = new Set(['hold', 'torque', 'angle', 'crank', 'tension', 'choice']);
const PRESET_KEYS: CameraPreset[] = ['overview', 'bay', 'wheelArch', 'underside', 'timing'];
/** Seconds between two handles of "finish the rest": quick, but each one can be seen going. */
const REST_PACE = 0.7;
const TITLE_SPIN = 0.06;
const NO_PARTS: ReadonlySet<PartId> = new Set();

export class Game implements UiCallbacks {
  private readonly rules: Rules;
  private readonly finishes: Finishes;
  private garage: Garage | null = null;
  private readonly garageSave = hasGarageSave();
  private readonly world: SceneWorld;
  private readonly rig: CameraRig;
  private readonly picker: Picker;
  private readonly tools: ToolView;
  private readonly saves: Saves;
  private readonly ui: Ui;
  private readonly canvas: HTMLElement;

  // ---- what the player sees ---------------------------------------------------
  private screen: GameView['screen'] = 'loading';
  private mode: GameMode = 'guide';
  private logic: WorldState;
  private index = 0;
  private handled = new Set<PartId>();
  private tool: ToolId;
  private score = emptyScore();
  private elapsed = 0;
  private xray = false;
  private muted = false;
  private preset: CameraPreset | null = null;
  private hover: GameView['hover'] = null;
  private canResume = false;

  // ---- bookkeeping ------------------------------------------------------------
  /** Bumped whenever the play position is thrown away; late async results check it. */
  private session = 0;
  private busy: 'minigame' | 'skip' | 'rest' | 'travel' | null = null;
  private live: LiveInteraction | null = null;
  /** Driven by window.__game: nothing opens on its own. */
  private automation = false;
  private timers: Timer[] = [];
  private clock = 0;
  private lastFrame = 0;
  private frames = 0;
  private width = 1;
  private height = 1;
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private insetsWait = 0;
  private saveWait = 0;
  private uiDirty = true;
  private shownSecond = -1;
  private visualsDirty = true;
  private ghostKey = '';
  private highlightKeys = { target: '', hover: '' };
  private occluders: THREE.Object3D[] = [];
  private occlusionKey = '';
  private hoodKey = '';
  private occlusionWait = 0;
  private markerPart: PartId | null = null;
  private light: THREE.Vector3 | null = null;
  private pointer: { x: number; y: number; until?: number } | null = null;
  private pointerDirty = false;
  private hoverWait = 0;
  private dragging = false;
  private lastMistake = { key: '', at: -10 };
  private focusKey = '';

  constructor(private readonly deps: GameDeps) {
    const { stage, modules, parts, procedure, container, sound } = deps;
    this.rules = createRules(procedure, parts);
    this.world = new SceneWorld(stage.scene, modules, parts, sound);
    this.finishes = new Finishes(this.world.carRoot);
    const bay = this.world.carRoot.getObjectByName('car.bay');
    if (bay) splitOff(bay, RIGHT_RAIL, 'car.bay.rightRail');
    this.world.carRoot.traverse((o) => {
      if (RIGHT_FENDER.has(o.name)) o.userData.faintGhost = true;
    });
    this.reportProblems();
    this.rig = new CameraRig(stage.camera);
    this.picker = new Picker(this.world, stage.camera);
    this.tools = new ToolView(stage.scene, deps.createToolModel, deps.materials);
    this.saves = createSaves(this.rules);
    this.logic = initialWorld(this.rules);
    this.tool = procedure.tools.some((t) => t.id === 'hand') ? 'hand' : (procedure.tools[0]?.id ?? 'hand');
    this.canResume = this.saves.load() !== null;
    this.canvas = stage.renderer.domElement;
    this.ui = deps.createUi(container, procedure, this.callbacks());
    this.resize();
    this.rig.flyTo(this.rig.preset('overview'), true);
    this.rig.spin = TITLE_SPIN;
    attachInput(this.canvas, this.inputHandlers());
    this.watchWindow();
    if (this.garageSave) this.getGarage().showcase(true);
    window.__game = this.debugApi();
    this.render();
    stage.renderer.setAnimationLoop(this.frame);
  }

  private reportProblems(): void {
    const missing = this.world.registry.missing();
    if (missing.length) console.warn(`[game] ${missing.length} Teile ohne 3D-Modell:`, missing.join(', '));
    const problems = validate(this.rules);
    if (problems.length) console.warn(`[game] Ablauf prüfen:\n${problems.join('\n')}`);
  }

  private callbacks(): UiCallbacks {
    return {
      start: (mode) => this.start(mode),
      sandbox: () => this.sandbox(),
      home: () => this.home(),
      resume: () => this.resume(),
      restart: () => this.restart(),
      selectTool: (tool) => this.selectTool(tool),
      focusTarget: () => this.focusTarget(),
      skip: () => this.skip(),
      camera: (preset) => this.camera(preset),
      toggleXray: () => this.toggleXray(),
      toggleMute: () => this.toggleMute(),
      jumpToStep: (index) => this.jumpToStep(index),
      finishRest: () => this.finishRest(),
    };
  }

  // ===========================================================================
  // Read-only state
  // ===========================================================================

  private get flat(): FlatTask | undefined {
    return this.rules.tasks[this.index];
  }

  private get task(): Task | null {
    return this.screen === 'play' ? (this.flat?.task ?? null) : null;
  }

  private get stepIndex(): number {
    if (this.screen === 'title' || this.screen === 'loading') return 0;
    return this.flat?.stepIndex ?? Math.max(0, this.rules.procedure.steps.length - 1);
  }

  private doneIds(): string[] {
    if (this.screen === 'title' || this.screen === 'loading') return [];
    return this.rules.tasks.slice(0, this.index).map((t) => t.task.id);
  }

  private view(): GameView {
    const task = this.task;
    return {
      screen: this.screen,
      sandboxSaved: this.garage?.saved ?? this.garageSave,
      mode: this.mode,
      stepIndex: this.stepIndex,
      done: new Set(this.doneIds()),
      activeTaskId: task?.id ?? null,
      handled: new Set(this.handled),
      tool: this.tool,
      recommendedTool: this.mode === 'guide' && task ? task.tool : null,
      hover: this.hover,
      elapsed: this.elapsed,
      mistakes: this.score.mistakes,
      accuracy: accuracy(this.score),
      xray: this.xray,
      muted: this.muted,
      camera: this.preset,
      canResume: this.canResume,
      moving: this.busy === 'travel' || this.world.liftMoving,
      restCount: task && !this.busy ? restCount(task, this.handled, this.mode) : 0,
    };
  }

  private render(): void {
    this.uiDirty = false;
    this.shownSecond = Math.floor(this.elapsed);
    this.ui.render(this.view());
  }

  private toolName(id: ToolId): string {
    return this.rules.procedure.tools.find((t) => t.id === id)?.name ?? id;
  }

  private viewOf(id: PartId): ViewHint {
    return this.world.registry.handle(id)?.view ?? { dir: new THREE.Vector3(-1, 0.4, 0.4), distance: 1 };
  }

  private shows(id: PartId, closest = 0): boolean {
    const point = this.world.anchor(id);
    return point !== null && this.rig.shows(point, this.viewOf(id), closest);
  }

  // ===========================================================================
  // Starting, loading, finishing
  // ===========================================================================

  /** Drop everything that belongs to the current play position. */
  private abort(): void {
    if (this.screen === 'sandbox') this.garage?.leave();
    else if (this.screen === 'title') this.garage?.showcase(false);
    this.insetsWait = 0;
    this.session++;
    this.timers = [];
    this.live?.finish(false);
    this.live = null;
    this.busy = null;
    this.tools.hide();
    this.clearVisuals();
    this.hover = null;
    this.pointer = null;
    this.markerPart = null;
    this.occluders = [];
    this.focusKey = '';
    this.world.setLoopsAllowed(true);
  }

  /** Rebuild the world for a play position. */
  private load(index: number, handled: PartId[] = []): void {
    this.index = index;
    this.handled = new Set(handled);
    this.logic = replay(this.rules, index, handled);
    this.world.restore(this.logic);
    this.rig.update(0, this.world.liftY);
  }

  start(mode: GameMode): void {
    this.abort();
    this.mode = mode;
    this.score = emptyScore();
    this.elapsed = 0;
    this.xray = false;
    this.preset = null;
    this.index = 0;
    this.handled = new Set();
    this.logic = initialWorld(this.rules);
    this.world.restore(this.logic);
    this.rig.spin = 0;
    if (!this.flat) return;
    this.screen = 'play';
    this.tool = this.rules.procedure.tools.some((t) => t.id === 'hand') ? 'hand' : this.tool;
    if (mode === 'exam') this.rig.flyTo(this.rig.preset('overview'));
    this.activate('advance', true);
    this.persist();
    this.render();
  }

  resume(): void {
    const saved = this.saves.load();
    if (!saved) {
      this.ui.toast(TEXT.noSave, 'info');
      this.start(this.mode);
      return;
    }
    const { data, index } = saved;
    this.abort();
    this.mode = data.mode;
    this.score = { ...data.score };
    this.elapsed = data.elapsed;
    this.xray = data.xray;
    this.preset = null;
    this.screen = 'play';
    this.load(index, data.handled);
    this.tool = data.tool;
    this.rig.spin = 0;
    this.activate('load', true);
    this.ui.toast(TEXT.resumed, 'info');
    this.render();
  }

  private getGarage(): Garage {
    return this.garage ??= new Garage({
      world: this.world, paint: this.finishes, deps: this.deps, rules: this.rules, rig: this.rig, tools: this.tools, ui: this.ui,
      home: () => this.home(), mute: () => this.toggleMute(), muted: () => this.muted,
    });
  }

  sandbox(): void {
    if (this.screen === 'sandbox') return;
    this.persist();
    this.abort();
    this.screen = 'sandbox';
    this.rig.spin = 0;
    this.logic = initialWorld(this.rules);
    this.world.restore(this.logic);
    this.hover = null;
    this.setLight(null);
    this.updateClutter();
    const garage = this.getGarage();
    this.render();
    garage.enter();
  }

  restart(): void {
    this.saves.clear();
    this.home(false);
  }

  home(preserve = true): void {
    if (preserve) this.persist();
    this.abort();
    this.automation = false;
    this.screen = 'title';
    this.index = 0;
    this.handled = new Set();
    this.score = emptyScore();
    this.elapsed = 0;
    this.xray = false;
    this.preset = null;
    this.logic = initialWorld(this.rules);
    this.world.restore(this.logic);
    this.rig.update(0, this.world.liftY);
    this.garage?.showcase(true);
    this.canResume = !!this.saves.load();
    this.rig.flyTo(this.rig.preset('overview'));
    this.rig.spin = TITLE_SPIN;
    this.render();
  }

  jumpToStep(stepIndex: number): void {
    this.jump(stepIndex, false);
  }

  private jump(stepIndex: number, instant: boolean): void {
    const steps = this.rules.procedure.steps.length;
    if (!steps || !Number.isFinite(stepIndex)) return;
    const index = stepStart(this.rules, THREE.MathUtils.clamp(Math.floor(stepIndex), 0, steps - 1));
    if (index >= this.rules.tasks.length) return;
    if (this.screen !== 'play') {
      this.score = emptyScore();
      this.elapsed = 0;
    }
    this.abort();
    this.screen = 'play';
    this.preset = null;
    this.rig.spin = 0;
    this.load(index);
    this.activate('load', true, instant);
    this.persist();
    this.render();
  }

  private finish(): void {
    this.screen = 'finished';
    this.timers = [];
    this.busy = null;
    this.live = null;
    this.xray = false;
    this.hover = null;
    this.pointer = null;
    this.markerPart = null;
    this.occluders = [];
    this.clearVisuals();
    this.saves.clear();
    this.canResume = false;
    this.preset = null;
    this.rig.flyTo(this.rig.preset('overview'));
    this.after(2, 'spin', () => (this.rig.spin = TITLE_SPIN * 2));
    this.after(12, 'quiet', () => this.world.setLoopsAllowed(false));
    this.deps.sound.play('success');
    this.render();
  }

  private persist(): void {
    this.saveWait = 0;
    const flat = this.flat;
    if (this.screen !== 'play' || !flat) return;
    this.saves.write({
      v: 1,
      mode: this.mode,
      taskId: flat.task.id,
      handled: [...this.handled],
      tool: this.tool,
      score: this.score,
      elapsed: Math.round(this.elapsed),
      xray: this.xray,
    });
    this.canResume = true;
  }

  // ===========================================================================
  // Task flow
  // ===========================================================================

  /**
   * Make the task at `index` the active one. 'advance' = reached by playing (apply what entering it
   * changes), 'load' = the world was rebuilt and already has it.
   */
  private activate(how: 'advance' | 'load', stepChanged: boolean, instant = false): void {
    const flat = this.flat;
    if (!flat) return;
    const { task, step } = flat;
    if (how === 'advance') {
      if (stepChanged) {
        // the step says how high the car has to be; move there if it is not already
        enterStep(this.logic, step);
        // let the last movement play out before the lift starts
        this.after(0.7, 'lift', () => {
          if (Math.abs(LIFT[this.logic.lift] - this.world.liftTarget) > 0.01) this.ui.toast(TEXT.lift[this.logic.lift], 'info');
          this.world.setLift(this.logic.lift, true);
        });
      }
      this.world.apply(enterTask(this.logic, task), true);
    }
    const lift = task.then?.find(action => action.do === 'lift');
    if (lift?.do === 'lift') {
      const control = this.world.object('workshop.liftButton');
      control?.userData.setLiftDirection?.(LIFT[lift.to] > LIFT[step.lift] ? 'up' : 'down');
    }
    if (this.mode === 'guide') this.tool = task.tool;
    this.markerPart = null;
    this.occlusionKey = '';
    this.visualsDirty = true;
    this.focusKey = '';

    const previous = this.rules.tasks[this.index - 1]?.task;
    const travel = previous && previous.each !== 'use'
      ? Math.max(0, ...previous.targets.map(id => this.world.registry.handle(id)?.duration ?? 0))
      : 0;
    const delay = how === 'load' ? 0 : Math.max(travel, stepChanged ? 0.95 : 0.7);
    const damper = task.targets.includes('timing.damperBolt1');
    const camera: CameraOptions = { whole: true, force: damper || how === 'load', instant, arriving: how === 'load' || stepChanged };
    if (!task.targets.length && (this.logic.effects.get('engineRunning') ?? 0) > 0.5) {
      // Observe the running drive through the open bonnet.
      const show = (): void => this.rig.flyTo(this.rig.beltView('auxiliary'), instant);
      if (how === 'load') show();
      else this.after(delay, 'camera', show);
    } else if (this.mode === 'guide') {
      if (how === 'load') this.runCamera(camera);
      else this.planCamera(delay, camera);
    } else if (how === 'load') {
      this.rig.flyTo(this.rig.preset('overview'), instant);
    }
    // a question or a wait opens by itself; a mere check waits for the button in the task card
    if (!task.targets.length && MINIGAMES.has(task.interaction.type) && !this.automation) {
      this.after(delay + 0.5, 'open', () => this.openWhenReady());
    }
  }

  private openWhenReady(): void {
    if (this.world.liftMoving || this.busy) {
      this.after(0.3, 'open', () => this.openWhenReady());
      return;
    }
    void this.performUntargeted('player');
  }

  private completeTask(source: Source): void {
    const flat = this.flat;
    if (!flat) return;
    const { task } = flat;
    const changes = applyCompletion(this.rules, this.logic, task);
    this.clearVisuals();
    // a belt that was just routed is already lying on the pulleys: do not fly it in again
    const it = task.interaction;
    const snap = new Set<PartId>();
    if (it.type === 'route' && it.drives) {
      for (const c of changes) {
        if (c.kind === 'part' && c.state === 'mounted' && this.rules.parts.get(c.part)?.kind === 'belt') snap.add(c.part);
      }
    }
    this.world.apply(changes, true, snap);
    this.index++;
    this.handled = new Set();
    const next = this.flat;
    if (!next) {
      this.finish();
      return;
    }
    const stepChanged = next.stepIndex !== flat.stepIndex;
    if (stepChanged && source !== 'auto') {
      this.deps.sound.play('success');
      const lift = changes.find(change => change.kind === 'lift');
      if (lift?.kind === 'lift') this.ui.toast(TEXT.lift[lift.to], 'info');
      else this.ui.toast(TEXT.stepDone(flat.stepIndex + 1, flat.step.title), 'success');
    }
    this.activate('advance', stepChanged);
    this.persist();
    this.render();
  }

  /** One target is done. */
  private commit(task: Task, part: PartId, source: Source, spot: ToolSpot | null): void {
    this.clearVisuals();
    this.handled.add(part);
    this.world.apply(applyTarget(this.rules, this.logic, task, part, this.handled.size), true);
    if (source !== 'auto') {
      this.feedback(task, part, source, spot);
      // Keep the part solid until it has cleared the next working area.
      // Otherwise the ray to a screw behind the wheel ghosts the wheel in transit.
      if (task.each !== 'use' && task.targets.length === 1 && this.world.radius(part) >= 0.09 && this.world.registry.busy) {
        this.busy = 'travel';
        this.setHover(null);
      }
    }
    // let a skipped drain be seen
    const it = task.interaction;
    if (source === 'skip' && it.type === 'hold' && it.flow && this.handled.size === 1) {
      this.world.setEffect(it.flow, 1);
      this.world.rampEffect(it.flow, 0, 1.6);
    }
    if (this.handled.size >= task.targets.length) {
      this.completeTask(source);
      return;
    }
    this.markerPart = null;
    this.occlusionKey = '';
    if (this.mode === 'guide' && source !== 'rest') {
      // The first fastener's minigame may have zoomed in on its head.
      this.planCamera(0.4, { whole: this.handled.size === 1 && MINIGAMES.has(task.interaction.type) });
    }
    this.persist();
    this.render();
  }

  private feedback(task: Task, part: PartId, source: Source, spot: ToolSpot | null): void {
    const { sound } = this.deps;
    const type = task.interaction.type;
    if (type === 'route') {
      sound.play('belt');
      return;
    }
    if (type === 'click' || source === 'skip') {
      sound.play(toolSound(task.tool));
      if (spot) this.tools.stroke(task.tool, spot);
    } else if (this.handled.size > 1) {
      // the rest of a series: a quick turn of the wrench and its click, no second minigame
      sound.play(type === 'torque' || type === 'angle' ? 'torqueClick' : 'click');
      if (spot) this.tools.stroke(task.tool, spot);
    }
    // (for the first one the minigame has already shown the tool and made the noise)
    const kind = this.rules.parts.get(part)?.kind;
    if (task.each === 'remove' && (kind === 'component' || kind === 'cover' || kind === 'pulley')) {
      this.after((this.world.registry.handle(part)?.duration ?? 0.7) - 0.1, 'drop', () => sound.play('drop'));
    }
  }

  private spotFor(part: PartId): ToolSpot | null {
    const position = this.world.anchor(part);
    if (!position) return null;
    const axis = this.world.outward(part);
    const cameraUp = new THREE.Vector3().setFromMatrixColumn(this.deps.stage.camera.matrixWorld, 1);
    return {
      position, axis, cameraUp,
      handle: this.world.registry.handle(part),
      lookup: (id: PartId) => this.world.registry.handle(id),
      action: this.task?.each,
      taskId: this.task?.id,
    };
  }

  /**
   * Carry out one target. When a person does it, the first target of a task runs the minigame; it
   * stands for the whole series, so the following ones in the series are applied directly.
   */
  private async perform(part: PartId, source: Source): Promise<boolean> {
    const task = this.task;
    if (!task) return false;
    const spot = this.spotFor(part);
    if (source === 'player') {
      let quality = 1;
      let weight = 1;
      if (MINIGAMES.has(task.interaction.type) && this.handled.size === 0) {
        const result = await this.runMinigame(task, part, spot);
        if (!result) return false;
        quality = result.accuracy;
        weight = 4;
        if (task.interaction.type === 'choice' && quality < 0.999) this.score.mistakes++;
      }
      this.score.points += quality * weight;
      this.score.weight += weight;
    }
    this.commit(task, part, source, spot);
    return true;
  }

  /** Tasks without targets: confirmations and knowledge questions. */
  private async performUntargeted(source: Source): Promise<boolean> {
    const task = this.task;
    if (!task || task.targets.length || this.busy) return false;
    this.timers = this.timers.filter((t) => t.tag !== 'open');
    if (source === 'player') {
      let quality = 1;
      let weight = 1;
      if (MINIGAMES.has(task.interaction.type)) {
        const result = await this.runMinigame(task, null, null);
        if (!result) return false;
        quality = result.accuracy;
        weight = 4;
        if (task.interaction.type === 'choice' && quality < 0.999) this.score.mistakes++;
      } else {
        this.deps.sound.play('click');
      }
      this.score.points += quality * weight;
      this.score.weight += weight;
    }
    this.completeTask(source);
    return true;
  }

  /** null = cancelled, or the game has moved on meanwhile. */
  private async runMinigame(task: Task, part: PartId | null, spot: ToolSpot | null): Promise<MinigameResult | null> {
    const session = this.session;
    const live = new LiveInteraction(this.world, this.deps.sound, this.tools, task);
    this.busy = 'minigame';
    this.live = live;
    this.setHover(null);
    this.timers = this.timers.filter((t) => t.tag !== 'camera');
    if (spot) this.tools.hold(task.tool, spot);
    if (part) this.centreOn(part);
    this.render();

    let result: MinigameResult;
    try {
      const spec = { ...task.interaction, title: task.label } as MinigameSpec;
      result = await this.ui.minigame(spec, {
        progress: (value) => live.progress(value),
        initialPointer: this.world.value('tensionerPointer'),
        angleAfterTorque: (degrees) => live.angleAfterTorque(degrees),
      });
    } catch (error) {
      console.error(error);
      result = { completed: false, accuracy: 0 };
    }
    if (session !== this.session) return null;
    live.finish(result.completed);
    this.live = null;
    this.busy = null;
    this.visualsDirty = true;
    if (!result.completed) {
      this.render();
      return null;
    }
    const quality = Number.isFinite(result.accuracy) ? THREE.MathUtils.clamp(result.accuracy, 0, 1) : 1;
    return { completed: true, accuracy: quality };
  }

  /** Before a minigame: bring the part to the middle of what stays visible. */
  private centreOn(part: PartId): void {
    const point = this.world.anchor(part);
    if (!point) return;
    const free = this.rig.freeRect();
    const p = point.clone().project(this.deps.stage.camera);
    const x = ((p.x + 1) / 2) * this.width - (free.x + free.width / 2);
    const y = ((1 - p.y) / 2) * this.height - (free.y + free.height / 2);
    if (this.shows(part) && Math.hypot(x, y) < Math.min(free.width, free.height) * 0.18) return;
    this.rig.flyTo(this.rig.framing([point], [this.viewOf(part)], this.world.isOnCar(part)));
  }

  // ===========================================================================
  // What a tap means
  // ===========================================================================

  private tap(x: number, y: number, touch: boolean): void {
    const task = this.task;
    this.rig.grab();
    if (!task || this.busy || this.world.liftMoving) return;
    if (!task.targets.length) {
      // reopening a closed minigame is harmless; ticking off a check must not happen by a stray tap
      if (MINIGAMES.has(task.interaction.type)) void this.performUntargeted('player');
      return;
    }
    const targets = new Set(pendingTargets(task, this.handled));
    const { part } = this.picker.pick(x, y, this.width, this.height, { targets, radius: touch ? 36 : 22 });
    if (part) this.actOn(part);
  }

  private actOn(part: PartId): void {
    const task = this.task;
    if (!task || this.busy || this.world.liftMoving) return;
    const check = checkTarget(this.rules, this.logic, task, part, this.handled, this.tool);
    if (check.ok) void this.perform(part, 'player');
    else this.reject(task, part, check);
  }

  private reject(task: Task, part: PartId, check: Exclude<TargetCheck, { ok: true }>): void {
    const exam = this.mode === 'exam';
    switch (check.code) {
      case 'handled':
        this.ui.toast(TEXT.handled, 'info');
        return;
      case 'order':
        this.mistake(`order:${part}`, exam ? TEXT.wrongOrder : TEXT.nextInOrder(partLabel(this.rules, check.expected)), 'warn');
        return;
      case 'tool':
        this.mistake(`tool:${part}`, exam ? TEXT.wrongTool : TEXT.needTool(this.toolName(task.tool)), 'error');
        return;
      case 'blocked':
        this.mistake(`blocked:${part}`, blockedMessage(this.rules, task.each as 'remove' | 'install', check.blockers), 'warn');
        return;
      case 'notTarget':
        this.wrongPart(task, part);
    }
  }

  private wrongPart(task: Task, part: PartId): void {
    const exam = this.mode === 'exam';
    const later = this.rules.tasks.slice(this.index + 1).find((t) => t.task.targets.includes(part));
    if (later) {
      const action = later.task.each;
      const blockers = action === 'use' ? [] : blockersFor(this.rules, this.logic, part, action);
      const text =
        !exam && action !== 'use' && blockers.length
          ? blockedMessage(this.rules, action, blockers)
          : exam
            ? TEXT.notYet
            : TEXT.notYetNow(task.label);
      this.mistake(`part:${part}`, text, 'warn');
    } else if (exam) {
      this.mistake(`part:${part}`, TEXT.wrongPart, 'warn');
    } else {
      // in guide mode looking around is free
      this.ui.toast(TEXT.unrelated(partLabel(this.rules, part)), 'info');
    }
  }

  private mistake(key: string, text: string, kind: 'warn' | 'error'): void {
    this.ui.toast(text, kind);
    // hammering on the same spot is one mistake
    if (this.lastMistake.key === key && this.clock - this.lastMistake.at < 2) return;
    this.lastMistake = { key, at: this.clock };
    this.score.mistakes++;
    this.deps.sound.play('error');
    this.persist();
    this.render();
  }

  // ===========================================================================
  // UI callbacks
  // ===========================================================================

  selectTool(tool: ToolId): void {
    if (this.tool === tool || !this.rules.procedure.tools.some((t) => t.id === tool)) return;
    this.tool = tool;
    this.deps.sound.play('click');
    this.persist();
    this.render();
  }

  focusTarget(): void {
    const task = this.task;
    if (!task || this.busy || this.world.liftMoving) return;
    if (!task.targets.length) {
      void this.performUntargeted('player');
      return;
    }
    if (this.mode === 'exam') {
      this.ui.toast(TEXT.noAid, 'info');
      return;
    }
    // asking twice goes from the overview of all targets to the next one alone
    const key = `${this.index}:${this.handled.size}`;
    const closer = this.focusKey === key;
    this.focusKey = closer ? '' : key;
    const next = this.markerPart ?? allowedTargets(task, this.handled)[0];
    const point = next ? this.world.anchor(next) : null;
    if (closer && point) {
      this.rig.flyTo(this.rig.framing([point], [this.viewOf(next)], this.world.isOnCar(next)));
    } else {
      this.runCamera({ force: true });
    }
    this.preset = null;
    this.render();
  }

  skip(): void {
    const task = this.task;
    if (!task || this.busy || this.world.liftMoving) return;
    if (this.mode === 'exam') {
      this.score.mistakes++;
      this.ui.toast(TEXT.skipped, 'warn');
    }
    if (!task.targets.length) {
      void this.performUntargeted('skip');
      return;
    }
    const part = autoTarget(this.rules, this.logic, task, this.handled) ?? allowedTargets(task, this.handled)[0];
    if (!part) return;
    this.tool = task.tool;
    this.timers = this.timers.filter((t) => t.tag !== 'camera');
    const point = this.world.anchor(part);
    if (!point || this.shows(part)) {
      void this.perform(part, 'skip');
      return;
    }
    // show the place first, then do it
    this.busy = 'skip';
    this.rig.flyTo(this.rig.framing([point], [this.viewOf(part)], this.world.isOnCar(part)));
    this.after(1, 'skip', () => {
      this.busy = null;
      void this.perform(part, 'skip');
    });
    this.render();
  }

  /** "Rest erledigen": the remaining targets of a series, one after the other. */
  finishRest(): void {
    const task = this.task;
    if (!task || this.busy || !restCount(task, this.handled, this.mode)) return;
    this.busy = 'rest';
    this.tool = task.tool;
    this.setHover(null);
    this.timers = this.timers.filter((t) => t.tag !== 'camera');
    // let the player see them go, if they are not all in the picture already
    const pending = pendingTargets(task, this.handled).filter((id) => this.world.registry.has(id));
    const unseen = this.mode === 'guide' && !pending.every((id) => this.shows(id));
    if (unseen) this.runCamera({ force: true, whole: true });
    const next = (): void => {
      if (this.task !== task) return;
      const part = autoTarget(this.rules, this.logic, task, this.handled);
      if (!part || pendingTargets(task, this.handled).length === 1) this.busy = null;
      if (!part) {
        this.render();
        return;
      }
      this.commit(task, part, 'rest', this.spotFor(part));
      if (this.busy === 'rest') this.after(REST_PACE, 'rest', next);
    };
    this.after(unseen || this.tools.visible ? REST_PACE : 0.05, 'rest', next);
    this.render();
  }

  camera(preset: CameraPreset): void {
    this.timers = this.timers.filter((t) => t.tag !== 'camera');
    this.rig.flyTo(this.rig.preset(preset));
    this.preset = preset;
    this.focusKey = '';
    if (preset === 'underside' && this.screen === 'play' && this.logic.lift !== 'up') this.ui.toast(TEXT.underside, 'info');
    if (preset === 'bay' && this.screen === 'play' && this.logic.parts.get('car.hood') === 'mounted') {
      this.ui.toast(TEXT.hoodClosed, 'info');
    }
    this.render();
  }

  toggleXray(): void {
    this.xray = !this.xray;
    this.visualsDirty = true;
    this.occlusionKey = '';
    if (this.screen === 'play') this.ui.toast(this.xray ? TEXT.xrayOn : TEXT.xrayOff, 'info');
    this.persist();
    this.render();
  }

  toggleMute(): void {
    this.muted = !this.muted;
    this.deps.sound.setMuted(this.muted);
    this.render();
  }

  // ===========================================================================
  // Camera planning
  // ===========================================================================

  private after(seconds: number, tag: string, run: () => void): void {
    this.timers = this.timers.filter((t) => t.tag !== tag);
    this.timers.push({ tag, left: seconds, run });
  }

  private planCamera(delay: number, options: CameraOptions): void {
    this.after(delay, 'camera', () => this.runCamera(options));
  }

  /** Move to the targets of the active task, unless they can be seen well enough already. */
  private runCamera({ force = false, instant = false, whole = false, arriving = false }: CameraOptions): void {
    const task = this.task;
    if (!task || (this.dragging && !force)) return;
    // a part that is still to be fitted gets framed where its preview stands
    if (this.world.syncPreviews(this.previewsWanted())) this.visualsDirty = true;
    let pending = pendingTargets(task, this.handled).filter((id) => this.world.registry.has(id));
    if (!pending.length) {
      // Nothing to look at (a question, a confirmation). Within a step the view stays where the work
      // was; on arriving at a step it shows where the work is going to happen.
      if (!arriving) return;
      // (targets without a model are not stood in for by something else)
      // Keep the car in view for the initial vehicle check. The next action
      // frames the parts trolley only after the player confirms the engine.
      if (this.index === 0) {
        this.rig.flyTo(this.rig.preset('overview'), instant);
        return;
      }
      pending = task.targets.length ? [] : this.upcomingParts();
      if (!pending.length) {
        if (force) this.rig.flyTo(this.rig.preset('overview'), instant);
        return;
      }
    }
    const next = allowedTargets(task, this.handled).find((id) => pending.includes(id)) ?? pending[0];
    const anchor = (id: PartId): THREE.Vector3 => this.world.anchor(id)!;

    if (next === 'car.wheelFR' && task.targets.length === 1) {
      this.rig.flyTo(this.rig.wheelWorkView(), instant);
      this.preset = null;
      this.uiDirty = true;
      return;
    }
    if (task.interaction.type === 'route' && task.interaction.drives === 'timingBeltProgress') {
      // Keep every pulley in frame, even on the last segment of the belt.
      if (whole || force || !this.shows(next)) {
        this.rig.flyTo(this.rig.beltView('timing'), instant);
        this.preset = null;
        this.uiDirty = true;
      }
      return;
    }
    const together = this.rig.fitsTogether(pending.map(anchor), pending.map((id) => this.viewOf(id)));
    const group = together ? pending : [next];
    const follow = group.every((id) => this.world.isOnCar(id));

    // a camera that stays behind while the car goes up shows nothing for long
    const leftBehind = this.world.liftMoving && follow && !this.rig.pose().follow;
    if (!force && !leftBehind) {
      let fine: boolean;
      // a new step does not start in the close-up the last one ended with
      if (whole) fine = group.every((id) => this.shows(id, arriving ? 0.75 : 0));
      else if (isOrdered(task)) fine = this.shows(next);
      else fine = pending.some((id) => this.shows(id));
      if (fine) return;
    }
    const pose = this.rig.framing(
      group.map(anchor),
      group.map((id) => this.viewOf(id)),
      follow,
    );
    this.rig.flyTo(pose, instant);
    if (this.preset !== null) {
      this.preset = null;
      this.uiDirty = true;
    }
  }

  /** The targets of the next task of this step that has something to show. */
  private upcomingParts(): PartId[] {
    const { tasks } = this.rules;
    const step = this.flat?.stepIndex;
    for (let i = this.index + 1; i < tasks.length && tasks[i].stepIndex === step; i++) {
      const parts = tasks[i].task.targets.filter((id) => this.world.registry.has(id));
      if (parts.length) return parts;
    }
    return [];
  }

  private userCamera(): void {
    if (this.screen === 'sandbox') this.garage?.userCamera();
    this.timers = this.timers.filter((t) => t.tag !== 'camera' && t.tag !== 'spin');
    this.focusKey = '';
    if (this.preset !== null) {
      this.preset = null;
      this.uiDirty = true;
    }
  }

  // ===========================================================================
  // Input
  // ===========================================================================

  private inputHandlers(): InputHandlers {
    return {
      orbit: (dx, dy) => {
        this.userCamera();
        this.rig.orbit(dx, dy);
      },
      pan: (dx, dy) => {
        this.userCamera();
        this.rig.pan(dx, dy);
      },
      zoom: (factor, x, y) => {
        this.userCamera();
        this.rig.zoom(factor, x, y);
      },
      tap: (x, y, touch) => {
        if (this.screen === 'sandbox') return this.garage?.tap(x,y,touch);
        if (touch) this.pointer = null;
        this.tap(x, y, touch);
      },
      hover: (point) => {
        if (this.screen === 'sandbox') return this.garage?.mouse(point);
        this.pointer = point;
        this.pointerDirty = true;
      },
      longPress: (x, y) => {
        if (this.screen === 'sandbox') return this.garage?.tap(x,y,true,true);
        this.pointer = { x, y, until: this.clock + 2.5 };
        this.pointerDirty = true;
        this.hoverWait = 0;
      },
      dragging: (active) => {
        this.dragging = active;
        this.canvas.style.cursor = active ? 'grabbing' : 'grab';
        if (active) {
          this.userCamera();
          this.rig.grab();
          if (this.screen === 'sandbox') this.garage?.mouse(null);
          this.setHover(null);
        }
      },
      key: (event) => this.key(event),
    };
  }

  private key(event: KeyboardEvent): boolean {
    if (this.screen === 'loading' || this.busy === 'minigame') return false;
    if (this.screen === 'sandbox') {
      if (this.garage?.inspecting) return false;
      if (this.garage?.key(event)) return true;
    }
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [1, 0],
      ArrowRight: [-1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    };
    const arrow = arrows[event.key];
    if (arrow) {
      this.userCamera();
      if (event.shiftKey) this.rig.pan(arrow[0] * 40, arrow[1] * 40);
      else this.rig.orbit(arrow[0] * 40, arrow[1] * 40);
      return true;
    }
    if (event.key === '+' || event.key === '=' || event.key === 'PageUp') {
      this.userCamera();
      this.rig.zoom(0.85);
      return true;
    }
    if (event.key === '-' || event.key === 'PageDown') {
      this.userCamera();
      this.rig.zoom(1.18);
      return true;
    }
    if (this.screen !== 'play' || event.repeat) return false;
    const preset = PRESET_KEYS[Number(event.key) - 1];
    if (preset) {
      this.camera(preset);
      return true;
    }
    switch (event.key.toLowerCase()) {
      case 'f':
        this.focusTarget();
        return true;
      case 'x':
        this.toggleXray();
        return true;
      case 'r':
        this.finishRest();
        return true;
      case 'm':
        this.toggleMute();
        return true;
      case 'enter':
        this.keyAct();
        return true;
      default:
        return false;
    }
  }

  /** Enter: work on the marked target (guide) or on whatever is in the middle of the view (exam). */
  private keyAct(): void {
    const task = this.task;
    if (!task || this.busy || this.world.liftMoving) return;
    if (!task.targets.length) {
      void this.performUntargeted('player');
    } else if (this.mode === 'guide') {
      const part = this.markerPart ?? allowedTargets(task, this.handled)[0];
      if (part && this.shows(part)) this.actOn(part);
      else this.focusTarget();
    } else {
      const free = this.rig.freeRect();
      this.tap(free.x + free.width / 2, free.y + free.height / 2, true);
    }
  }

  // ===========================================================================
  // Per frame
  // ===========================================================================

  private watchWindow(): void {
    const resize = (): void => this.resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(this.deps.container);
    window.addEventListener('pagehide', () => this.persist());
    document.addEventListener('visibilitychange', () => {
      const { renderer } = this.deps.stage;
      if (document.hidden) {
        this.persist();
        this.world.setLoopsAllowed(false);
        renderer.setAnimationLoop(null);
      } else {
        this.lastFrame = 0;
        this.world.setLoopsAllowed(this.screen !== 'finished');
        renderer.setAnimationLoop(this.frame);
      }
    });
  }

  private resize(): void {
    const width = this.deps.container.clientWidth || window.innerWidth;
    const height = this.deps.container.clientHeight || window.innerHeight;
    if (!width || !height) return;
    this.insetsWait = 0;
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.deps.stage.resize(width, height);
    this.rig.setViewport(width, height);
  }

  private readonly frame = (): void => {
    const now = performance.now();
    const real = this.lastFrame ? (now - this.lastFrame) / 1000 : 0;
    this.lastFrame = now;
    const dt = Math.min(real, 0.05);
    this.clock += dt;
    // reading the help or the step list must not cost time
    if (this.screen === 'play' && !this.ui.modalOpen?.()) {
      this.elapsed += Math.min(real, 0.5);
      this.saveWait += dt;
      if (this.saveWait > 5) this.persist();
    }

    if (this.screen === 'sandbox' && this.garage) {
      if (this.garage.inspecting) return;
      this.world.update(dt);
      this.garage.update(dt);
      this.insetsWait -= dt;
      if (this.insetsWait <= 0) {
        this.insetsWait = 0.16;
        this.insets = this.garage.layout();
      }
      this.rig.update(dt, this.world.liftY);
      this.garage.afterCamera(dt);
      this.tools.update(dt);
      this.deps.stage.render(dt);
      return;
    }
    const wasLifting = this.world.liftMoving;
    this.runTimers(dt);
    this.world.update(dt);
    if (wasLifting !== this.world.liftMoving) this.uiDirty = true;
    if (this.busy === 'travel' && !this.world.registry.busy) {
      this.busy = null;
      this.visualsDirty = this.uiDirty = true;
      this.occlusionWait = 0;
      this.occlusionKey = '';
    }
    this.live?.update(dt);

    this.insetsWait -= dt;
    if (this.insetsWait <= 0) {
      this.insetsWait = 0.2;
      this.insets = this.ui.insets();
      this.rig.setInsets(this.insets);
      this.rig.setKeepOut(this.ui.keepOut?.() ?? []);
    }
    this.rig.update(dt, this.world.liftY);
    this.updateClutter();

    if (this.world.syncPreviews(this.previewsWanted())) this.visualsDirty = true;
    this.updateOcclusion(dt);
    if (this.visualsDirty) this.applyVisuals();
    this.tools.update(dt);
    this.updateHover(dt);
    this.updateGuides();
    this.deps.stage.render(dt);

    if (this.frames < 3 && ++this.frames === 3) {
      if (this.screen === 'loading') {
        this.screen = 'title';
        this.render();
      }
      window.__ready = true;
    }
    if (this.uiDirty || (this.screen === 'play' && Math.floor(this.elapsed) !== this.shownSecond)) this.render();
  };

  private runTimers(dt: number): void {
    if (!this.timers.length) return;
    const due: Timer[] = [];
    this.timers = this.timers.filter((timer) => {
      timer.left -= dt;
      if (timer.left > 0) return true;
      due.push(timer);
      return false;
    });
    const session = this.session;
    for (const timer of due) if (session === this.session) timer.run();
  }

  /** Removed parts to show at their mounted place. */
  private previewsWanted(): ReadonlySet<PartId> {
    const task = this.task;
    if (!task || this.busy === 'travel') return NO_PARTS;
    const wanted = new Set<PartId>();
    const add = (id: PartId): void => {
      if (this.logic.parts.get(id) === 'removed') wanted.add(id);
    };
    for (const id of pendingTargets(task, this.handled)) add(id);
    if (this.mode === 'exam') {
      // all mounting places of this step, so that the places alone give nothing away
      const step = this.flat!.stepIndex;
      for (let i = this.index + 1; i < this.rules.tasks.length && this.rules.tasks[i].stepIndex === step; i++) {
        const other = this.rules.tasks[i].task;
        if (other.each === 'install') other.targets.forEach(add);
      }
    }
    return wanted;
  }

  private get wholeDrive(): boolean {
    const interaction = this.task?.interaction;
    return (interaction?.type === 'route' && interaction.drives === 'timingBeltProgress')
      || this.rig.pose().work === 'timing';
  }

  /** What would hide the engine is not drawn for as long as it would: see clutter.ts. */
  private updateClutter(): void {
    const task = this.task;
    const lift = this.world.liftY;
    const inCar = (point: THREE.Vector3): THREE.Vector3 => point.setY(point.y - lift);
    const eye = inCar(this.deps.stage.camera.position.clone());
    const look = inCar(this.rig.worldTarget());
    const wants = (id: PartId): boolean => task === null || task.targets.includes(id);
    const draw = (id: PartId, show: boolean): void => {
      const object = this.world.object(id);
      if (!object || object.children.every((child) => child.visible === show)) return;
      for (const child of object.children) child.visible = show;
      this.occlusionKey = '';
    };
    const wanted = task
      ? pendingTargets(task, this.handled)
          .filter((id) => this.world.isOnCar(id))
          .map((id) => inCar(this.world.anchor(id)!))
      : [];
    draw(FENDER_COVER, wants(FENDER_COVER) || !coverInTheWay(eye, look, wanted, this.wholeDrive));
    this.updateHood(wants(HOOD));
  }

  /** Raycasting the bonnet costs a little, so only when the view or the work has changed. */
  private updateHood(wanted: boolean): void {
    const object = this.world.object(HOOD);
    if (!object) return;
    const eye = this.deps.stage.camera.position;
    const look = this.rig.worldTarget();
    const key = [...eye.toArray(), ...look.toArray()].map((v) => Math.round(v * 20)).join() + `|${this.index}|${this.handled.size}|${this.screen}|${wanted}|${this.world.settled}`;
    if (key === this.hoodKey) return;
    this.hoodKey = key;
    const targets = this.task
      ? pendingTargets(this.task, this.handled)
          .map((id) => this.world.anchor(id))
          .filter((point): point is THREE.Vector3 => point !== null)
      : [];
    // from farther away the open bonnet is part of the picture
    // (a camera below the hinge can never have the bonnet in front of it)
    const high = eye.y - this.world.liftY > 1.15;
    const close = !wanted && high && this.logic.parts.get(HOOD) === 'removed' && eye.distanceTo(look) < 2.4;
    const hide = close && standsBefore(object, eye, [look, ...targets]);
    if (object.children.every((child) => child.visible !== hide)) return;
    for (const child of object.children) child.visible = !hide;
    this.occlusionKey = '';
  }

  // ---- highlights and ghosting ------------------------------------------------

  private clearVisuals(): void {
    const { stage } = this.deps;
    stage.ghost([]);
    stage.highlight('target', []);
    stage.highlight('hover', []);
    this.picker.ghosted = new Set();
    this.ghostKey = '';
    this.highlightKeys = { target: '', hover: '' };
    this.visualsDirty = true;
  }

  private objects(ids: Iterable<PartId>): THREE.Object3D[] {
    const result: THREE.Object3D[] = [];
    for (const id of ids) {
      const object = this.world.object(id);
      if (object) result.push(object);
    }
    return result;
  }

  private highlight(kind: 'hover' | 'target', objects: THREE.Object3D[]): void {
    const key = objects.map((o) => o.id).join();
    if (key === this.highlightKeys[kind]) return;
    this.highlightKeys[kind] = key;
    this.deps.stage.highlight(kind, objects);
  }

  private applyVisuals(): void {
    this.visualsDirty = false;
    const task = this.task;
    const guide = this.mode === 'guide' && this.busy !== 'travel';
    this.highlight('target', task && guide ? this.objects(allowedTargets(task, this.handled)) : []);

    const ghost = new Set(this.objects(this.world.previewIds));
    if (task && this.xray) {
      // exam: only the bodywork and engine become clear, all parts stay solid
      const keep = guide ? pendingTargets(task, this.handled) : this.world.registry.all().map((h) => h.id);
      for (const object of everythingBut([this.world.carRoot], new Set(this.objects(keep)))) ghost.add(object);
    } else {
      for (const object of this.occluders) ghost.add(object);
    }
    const list = [...ghost];
    const key = list
      .map((o) => o.id)
      .sort((a, b) => a - b)
      .join();
    if (key === this.ghostKey) return;
    this.ghostKey = key;
    this.deps.stage.ghost(list);
    this.picker.ghosted = ghost;
  }

  private updateOcclusion(dt: number): void {
    if (this.busy === 'travel') return;
    this.occlusionWait -= dt;
    const task = this.task;
    const ids = task && !this.xray && task.id === 'firstStart.run'
      ? ['timing.auxBelt']
      : task && this.mode === 'guide' && !this.xray ? allowedTargets(task, this.handled) : [];
    const lift = this.world.liftY;
    const look = this.rig.worldTarget();
    // body panels in front of the engine are cleared away in either mode: they give nothing away
    const atEngine = task !== null && !this.xray && lookingAtEngine(look.clone().setY(look.y - lift));
    if (!ids.length && !atEngine) {
      if (this.occluders.length) {
        this.occluders = [];
        this.visualsDirty = true;
      }
      this.occlusionKey = '';
      return;
    }
    // casting rays is not free: not while dragging, and rarely while the camera flies
    if (this.occlusionWait > 0 || this.dragging) return;
    if (this.markerPart && ids.includes(this.markerPart)) ids.splice(ids.indexOf(this.markerPart), 1), ids.unshift(this.markerPart);
    const eye = this.deps.stage.camera.position;
    const key = [
      ids.join(),
      this.wholeDrive,
      Math.round(eye.x * 25),
      Math.round(eye.y * 25),
      Math.round(eye.z * 25),
      Math.round(look.x * 25),
      Math.round(look.y * 25),
      Math.round(look.z * 25),
      Math.round(lift * 20),
      this.world.settled,
      this.world.previewIds.size,
    ].join('|');
    if (key === this.occlusionKey) return;
    this.occlusionKey = key;
    this.occlusionWait = this.rig.moving ? 0.45 : 0.2;
    // Probe the real materials: a ghost is single sided, so a ghosted cover would hide itself from
    // the rays, count as out of the way and turn solid again. Nothing is drawn in between.
    const shown = [...this.picker.ghosted];
    this.deps.stage.ghost([]);
    const found = new Set(this.picker.occluders(ids));
    if (atEngine) {
      const wanted = (task ? pendingTargets(task, this.handled) : [])
        .filter((id) => this.world.isOnCar(id))
        .map((id) => this.world.anchor(id)!);
      const carLook = look.clone().setY(look.y - lift);
      const points = sightPoints(carLook, []).map((p) => p.setY(p.y + lift));
      const eyeInCar = eye.clone().setY(eye.y - lift);
      for (const panel of this.picker.shellBlockers([...points, ...wanted], fromTheSide(eyeInCar, carLook), this.wholeDrive)) found.add(panel);
    }
    this.deps.stage.ghost(shown);
    const next = [...found];
    if (next.length !== this.occluders.length || next.some((o) => !this.occluders.includes(o))) {
      this.occluders = next;
      this.visualsDirty = true;
    }
  }

  // ---- marker, lamp, hover ----------------------------------------------------

  private chooseMarker(task: Task): PartId | null {
    const allowed = allowedTargets(task, this.handled).filter((id) => this.world.registry.has(id));
    if (!allowed.length) return null;
    const camera = this.deps.stage.camera;
    const at = (id: PartId) => markerAt(this.world.anchor(id)!, camera, this.width, this.height, this.insets);
    // stay on a target while it is in sight, else take the first visible one in list order
    if (this.markerPart && allowed.includes(this.markerPart) && at(this.markerPart).onScreen) return this.markerPart;
    return allowed.find((id) => at(id).onScreen) ?? allowed[0];
  }

  private setLight(point: THREE.Vector3 | null): void {
    if (!point && !this.light) return;
    if (point && this.light && point.distanceToSquared(this.light) < 1e-4) return;
    this.light = point ? point.clone() : null;
    this.deps.stage.setWorkLight(this.light);
  }

  private updateGuides(): void {
    const task = this.task;
    if (!task || this.mode !== 'guide' || this.busy === 'travel') {
      this.markerPart = null;
      this.ui.setMarker(null);
      // in the exam the lamp follows the eyes, not the answer
      this.setLight(task ? this.rig.worldTarget() : null);
      return;
    }
    this.markerPart = this.chooseMarker(task);
    const point = this.markerPart ? this.world.anchor(this.markerPart) : null;
    this.setLight(point ?? (task.id === 'firstStart.run' ? this.rig.worldTarget() : null));
    if (!point || this.busy === 'minigame') {
      this.ui.setMarker(null);
      return;
    }
    this.ui.setMarker(markerAt(point, this.deps.stage.camera, this.width, this.height, this.insets));
  }

  private describe(part: PartId): { label: string; detail?: string } {
    const task = this.task;
    const label = partLabel(this.rules, part);
    if (task && this.mode === 'guide' && task.targets.includes(part) && !this.handled.has(part)) {
      const blockers = targetBlockers(this.rules, this.logic, task, part);
      if (blockers.length) return { label, detail: blockedMessage(this.rules, task.each as 'remove' | 'install', blockers) };
      const tool = this.rules.procedure.tools.find((t) => t.id === task.tool);
      return { label, detail: tool ? `${verbFor(task)} · ${tool.short || tool.name}` : verbFor(task) };
    }
    const detail = partDetail(this.rules.parts.get(part), this.logic.fresh.has(part), this.world.previewIds.has(part));
    return detail ? { label, detail } : { label };
  }

  private setHover(part: PartId | null, x = 0, y = 0): void {
    this.highlight('hover', part ? this.objects([part]) : []);
    const next = part ? { ...this.describe(part), x: Math.round(x), y: Math.round(y) } : null;
    const old = this.hover;
    if (next?.label === old?.label && next?.detail === old?.detail && next?.x === old?.x && next?.y === old?.y) return;
    this.hover = next;
    this.uiDirty = true;
  }

  private updateHover(dt: number): void {
    this.hoverWait -= dt;
    if (this.pointer?.until !== undefined && this.clock > this.pointer.until) this.pointer = null;
    const pointer = this.pointer;
    if (!pointer || this.screen !== 'play' || this.busy || this.dragging) {
      if (this.hover || this.highlightKeys.hover) this.setHover(null);
      if (this.screen === 'play' && !this.dragging) this.canvas.style.cursor = 'grab';
      return;
    }
    // what is under a resting pointer changes too (camera flights, parts coming off): look again
    const changing = this.rig.moving || !this.world.settled || (this.hover !== null && !this.highlightKeys.hover);
    // throttled; a resting pointer over a resting scene is only checked twice a second
    if (this.hoverWait > 0 || (!this.pointerDirty && !changing && this.hoverWait > -0.4)) return;
    this.hoverWait = 0.08;
    this.pointerDirty = false;
    const task = this.task;
    const targets = task && this.mode === 'guide' ? new Set(pendingTargets(task, this.handled)) : NO_PARTS;
    const { part } = this.picker.pick(pointer.x, pointer.y, this.width, this.height, { targets, radius: 18 });
    this.setHover(part, pointer.x, pointer.y);
    this.canvas.style.cursor = part && task?.targets.includes(part) ? 'pointer' : 'grab';
  }

  // ===========================================================================
  // Automation (window.__game)
  // ===========================================================================

  /** For the debug API, which may cut in while a minigame is open or a series is running. */
  private dropWork(): void {
    if (!this.busy) return;
    const minigame = this.busy === 'minigame';
    this.session++;
    this.live?.finish(false);
    this.live = null;
    this.busy = null;
    if (!minigame) return;
    this.ui.closeMinigame?.();
    this.render();
  }

  private async autoTask(): Promise<boolean> {
    this.automation = true;
    if (this.screen === 'title' || this.screen === 'loading') this.start('guide');
    const task = this.task;
    if (!task) return false;
    this.dropWork();
    this.timers = this.timers.filter((t) => t.tag !== 'open' && t.tag !== 'skip' && t.tag !== 'rest');
    const problems = taskProblems(this.rules, this.logic, task, this.handled);
    if (problems.length) throw new Error(`[autoTask] ${task.id}: ${problems.join('; ')}`);
    const missing = task.targets.filter((id) => !this.world.registry.has(id));
    if (missing.length) console.warn(`[autoTask] ${task.id}: Ziele ohne 3D-Modell: ${missing.join(', ')}`);

    if (!task.targets.length) return this.performUntargeted('auto');
    const index = this.index;
    this.tool = task.tool;
    while (this.screen === 'play' && this.index === index) {
      const part = autoTarget(this.rules, this.logic, task, this.handled);
      if (!part) throw new Error(`[autoTask] ${task.id}: kein Ziel möglich`);
      const check = checkTarget(this.rules, this.logic, task, part, this.handled, this.tool);
      if (!check.ok) throw new Error(`[autoTask] ${task.id}: ${part} abgelehnt (${check.code})`);
      await this.perform(part, 'auto');
    }
    return true;
  }

  private debugApi(): GameDebugApi {
    const api = {
      start: (mode: GameMode): void => {
        this.automation = true;
        this.start(mode);
      },
      state: () => ({
        screen: this.screen,
        stepIndex: this.stepIndex,
        stepId: this.rules.procedure.steps[this.stepIndex]?.id ?? '',
        activeTaskId: this.task?.id ?? null,
        done: this.doneIds(),
      }),
      autoTask: () => this.autoTask(),
      sandbox: (command?: SandboxCommand) => {
        if (this.screen !== 'sandbox') this.sandbox();
        if (command) this.garage?.send(command);
        return this.garage?.view();
      },
      gotoStep: (index: number): void => {
        this.automation = true;
        this.dropWork();
        if (this.screen !== 'play') this.start(this.mode);
        this.jump(index, true);
      },
      focus: (part: PartId): void => {
        const point = this.world.anchor(part);
        if (!point) return;
        this.userCamera();
        this.rig.update(0, this.world.liftY);
        this.rig.flyTo(this.rig.framing([point], [this.viewOf(part)], this.world.isOnCar(part)), true);
        this.rig.update(0, this.world.liftY);
      },
      /** Extra for tests: where a part's anchor is on screen, in CSS pixels. */
      screenOf: (part: PartId): { x: number; y: number; onScreen: boolean } | null => {
        const point = this.world.anchor(part);
        return point ? markerAt(point, this.deps.stage.camera, this.width, this.height, this.insets) : null;
      },
    };
    return api;
  }
}
