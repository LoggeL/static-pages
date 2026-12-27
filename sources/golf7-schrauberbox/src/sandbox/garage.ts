import * as THREE from 'three';
import type { GameDeps, Ui } from '../core/types';
import type { CameraRig, Insets } from '../game/camera';
import { initialWorld, type Rules } from '../game/logic';
import { toolSound } from '../game/text';
import type { ToolView } from '../game/toolView';
import type { SceneWorld } from '../game/world';
import { Tooltip } from '../ui/overlay';
import { SandboxHud } from '../ui/sandbox';
import { actionLabel, makeCatalog, planChange } from './catalog';
import type { Finishes } from './finish';
import { DEFAULT_FINISH, normalizeFinish, type Finish } from './finishOptions';
import { SandboxFocus } from './focus';
import { assemble, doors, sceneState, SCENES, type Operation } from './plan';
import { bareHub, engineBlock, GarageHistory, Parking, stock, supported, WHEEL, type Catalog, type GarageState } from './session';
import type { FreeCamera, FreeRow, SandboxCommand, SandboxPreset, SandboxView } from './ui';

interface Host {
  world: SceneWorld;
  rig: CameraRig;
  tools: ToolView;
  paint: Finishes;
  deps: GameDeps;
  rules: Rules;
  ui: Ui;
  home(): void;
  mute(): void;
  muted(): boolean;
}

const NONE = new Set<string>();
const LIFT = 'workshop.liftButton';
const UP = 'workshop.lift.up';
const DOWN = 'workshop.lift.down';
const IGNITION = 'car.ignition';
const BRIDGE = 'timing.supportBridge';
const WHEEL_SET = ['FR', 'FL', 'RR', 'RL'];

/**
 * Free play owns its own snapshots and never advances a repair task.
 * It shares the actual car, tool animations and renderer with guided play.
 */
export class Garage {
  readonly hud: SandboxHud;
  private readonly catalog: Catalog;
  private readonly ids: Set<string>;
  private readonly history: GarageHistory;
  private readonly parking: Parking;
  private readonly focus: SandboxFocus;
  private readonly paint: Finishes;
  private readonly tooltip = new Tooltip();
  private selected: string | null = null;
  private looking = false;
  private camera: FreeCamera | null = null;
  private xray = false;
  private photo = false;
  private spin = false;
  private ghost = new Set<THREE.Object3D>();
  private ghostKey = '';
  private ghostWait = 0;
  private hovering: string | null = null;
  private hoverWait = 0;
  private pointer: {x:number; y:number} | null = null;
  private progress: string | null = null;
  private job: { motions: Operation['motions']; cursor: number } | null = null;
  private displayed: GarageState | null = null;
  private rows: FreeRow[] = [];
  private disposeInspector: (() => void) | null = null;
  private active = false;
  private snapshot = 0;

  constructor(private readonly host: Host) {
    const { world, deps, rig } = host;
    this.catalog = makeCatalog(deps.parts, world.registry.all(), deps.procedure);
    this.ids = new Set([...this.catalog.keys(), LIFT, UP, DOWN, IGNITION]);
    this.history = new GarageHistory(this.catalog);
    this.parking = new Parking(this.catalog);
    this.focus = new SandboxFocus(world, rig, deps.stage);
    this.paint = host.paint;
    this.hud = new SandboxHud(deps.container, cmd => this.send(cmd));
    deps.container.querySelector('.g7')?.append(this.tooltip.el);
  }

  get saved(): boolean { return this.history.changed; }
  get inspecting(): boolean { return !!this.disposeInspector; }
  private get data(): GarageState { return this.history.current; }
  private get running(): boolean { return this.host.world.value('engineRunning') > 0.5; }

  /** Show the player's colour scheme on a complete car. The training car stays stock. */
  showcase(on: boolean): void {
    this.paint.apply(on ? { ...this.data.finish, lights: 'off', hazard: 'off' } : DEFAULT_FINISH);
  }

  enter(): void {
    this.active = true;
    this.host.world.object(LIFT)?.userData.freeControls?.(true);
    this.camera = 'overview';
    this.restore();
    this.render();
    this.layout();
    this.focus.overview(true);
  }

  leave(): void {
    this.active = false;
    this.host.world.object(LIFT)?.userData.freeControls?.(false);
    this.snapshot++;
    this.disposeInspector?.();
    this.disposeInspector = null;
    this.clear();
    this.host.world.setEffect('engineRunning', 0);
    this.host.world.setLoopsAllowed(true);
    this.paint.apply(DEFAULT_FINISH);
    this.selected = this.job = null;
    this.xray = this.photo = this.spin = this.looking = false;
    this.progress = null;
    this.hud.render(null);
  }

  private clear(): void {
    const { world, deps: { stage }, tools } = this.host;
    this.pointer = null;
    this.hover(null);
    tools.hide();
    stage.highlight('target', []);
    stage.ghost([]);
    stage.setWorkLight(null);
    this.ghostKey = '';
    this.ghost.clear();
    this.ghostWait = 0;
    world.syncPreviews(NONE);
  }

  private restore(keepEngine = false): void {
    const { rules, world, rig } = this.host;
    this.clear();
    this.job = null;
    this.progress = null;
    this.looking = false;
    const state = initialWorld(rules);
    state.lift = this.data.lift;
    for (const id of this.data.removed) state.parts.set(id, 'removed');
    if (supported(this.data.removed)) state.parts.set(BRIDGE, 'mounted');
    state.effects.set('oilBeltProgress', 0);
    state.effects.set('crankAngle', this.data.angle);
    state.effects.set('engineRunning', keepEngine && this.running && !engineBlock(this.data.removed, this.catalog) ? 1 : 0);
    world.restore(state);
    this.paint.apply(this.data.finish);
    rig.update(0, world.liftY);
    this.visuals();
  }

  view(): SandboxView {
    // Hover and camera movement do not change the dependency graph.
    if (this.data.removed !== this.displayed?.removed) {
      this.rows = Array.from(this.catalog, ([id, info]) => {
        const removed = this.data.removed.has(id);
        const before = planChange(this.catalog, this.data.removed, id).slice(0, -1);
        return { ...info, id, removed, before, action: actionLabel(id, info, removed) };
      });
      this.displayed = this.data;
    }
    return {
      slots: this.parking.all.map(slot => slot && ({
        plate: slot.state.finish.plate, paint: slot.state.finish.paint,
        thumbnail: slot.thumbnail, altered: slot.state.removed.size,
      })),
      rows: this.rows, selected: this.selected, lift: this.data.lift,
      engine: this.running, engineBlock: engineBlock(this.data.removed, this.catalog),
      xray: this.xray, muted: this.host.muted(), busy: !!this.job,
      canUndo: this.history.canUndo, canRedo: this.history.canRedo, finish: this.data.finish,
      camera: this.camera, presets: SCENES, progress: this.progress, photo: this.photo, spin: this.spin,
    };
  }

  private render(): void {
    if (this.active) this.hud.render(this.view());
  }

  layout(): Insets {
    // Don't move the part away from the second tap just to make room for its card.
    const inset = this.hud.insets(!this.looking && !this.job);
    this.host.rig.setInsets(inset);
    this.host.rig.setKeepOut(this.hud.keepOut());
    return inset;
  }

  private say(message: string, warn = false): void {
    this.host.ui.toast(message, warn ? 'warn' : 'info');
  }

  private select(id: string | null, frame = false): void {
    if (id && !this.catalog.has(id)) return;
    this.selected = id;
    this.looking = !!id && frame;
    this.hover(null);
    this.render();
    this.layout();
    this.visuals();
    if (id && frame) {
      this.camera = null;
      this.focus.focus(id);
      this.render();
    }
  }

  private visuals(): void {
    const { world, deps: { stage } } = this.host;
    const id = this.photo || this.job ? null : this.selected;
    const preview = id && this.looking && this.data.removed.has(id) && !this.catalog.get(id)?.hinge;
    world.syncPreviews(preview ? new Set([id]) : NONE);
    const object = id ? world.object(id) : null;
    stage.highlight('target', object?.visible ? [object] : []);
    stage.setWorkLight(id && this.looking ? world.anchor(id) : null);
    this.ghostKey = '';
    this.ghostWait = 0;
  }

  private viewCamera(to: FreeCamera, instant = false): void {
    this.camera = to;
    this.looking = false;
    this.spin = false;
    const { rig } = this.host;
    this.selected = null;
    if (to === 'overview') this.focus.overview(instant);
    else if (to === 'rear' || to === 'side' || to === 'interior') this.focus.preset(to, instant);
    else rig.flyTo(rig.preset(to), instant);
    this.visuals();
  }

  userCamera(): void {
    this.pointer = null;
    this.hover(null);
    if (this.camera || this.spin) {
      this.camera = null;
      this.spin = false;
      this.render();
    }
  }

  private hover(id: string | null): void {
    const { deps: { stage, container } } = this.host;
    const point = this.pointer;
    const object = id === null ? null : this.host.world.object(id);
    if (this.hovering !== id) {
      this.hovering = id;
      stage.highlight('hover', object?.visible && id !== this.selected ? [object] : []);
      stage.renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
    }
    const label = id === UP ? 'Bühne anheben' : id === DOWN ? 'Bühne absenken' : id === LIFT ? 'Hebebühne' : id === IGNITION ? 'Zündung' : id && this.catalog.get(id)?.label;
    this.tooltip.set(label && point ? { label, ...point } : null, container.clientWidth, container.clientHeight);
  }

  mouse(point: { x: number; y: number } | null): void {
    this.pointer = point;
    if (!point) this.hover(null);
  }

  tap(x: number, y: number, touch: boolean, inspect = false): void {
    if (this.photo || this.job || this.inspecting) return;
    const id = this.focus.pick(x, y, this.ids, this.ghost, touch);
    if (id === LIFT || id === UP || id === DOWN) {
      const up = id === UP || (id === LIFT && this.data.lift !== 'up');
      const to = up ? (this.data.lift === 'down' ? 'mid' : 'up') : (this.data.lift === 'up' ? 'mid' : 'down');
      this.send({ type: 'lift', to });
    } else if (id === IGNITION) this.send({ type: 'engine' });
    else if (id && inspect) this.send({type:'inspect', id});
    else if (id && this.selected === id) this.send({ type:'assembly', id });
    else this.select(id);
  }

  key(e: KeyboardEvent): boolean {
    if (this.inspecting || e.repeat) return false;
    if ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase())) {
      this.send({type: e.shiftKey || e.key.toLowerCase() === 'y' ? 'redo' : 'undo'});
      return true;
    }
    return this.hud.key(e.key);
  }

  private prepare(state: GarageState): void {
    if (this.running && engineBlock(state.removed, this.catalog)) {
      this.host.world.setEffect('engineRunning', 0);
      this.say('Motor für die Demontage abgestellt.');
    }
  }

  private begin({next, motions}: Operation): void {
    if (!motions.length) return;
    this.clear();
    this.prepare(next);
    this.history.commit(next);
    this.looking = false;
    this.job = { motions, cursor: 0 };
    this.step();
  }

  private step(): void {
    const job = this.job;
    if (!job) return;
    const { world, deps: { sound, stage }, tools } = this.host;
    const motion = job.motions[job.cursor++];
    if (!motion) {
      this.job = null;
      this.progress = null;
      this.visuals();
      this.render();
      return;
    }
    let label: string;
    if (motion.kind === 'lift') {
      world.setLift(motion.to, true);
      label = 'Hebebühne';
    } else if (motion.kind === 'support') {
      world.registry.set(BRIDGE, motion.fit ? 'mounted' : 'removed', true);
      label = 'Abfangbrücke';
    } else {
      const id = motion.ids[0];
      const info = this.catalog.get(id)!;
      const tool = info.tool ?? 'hand';
      const handle = world.registry.handle(id);
      const position = world.anchor(id);
      const axis = world.outward(id);
      if (WHEEL.test(id)) {
        this.focus.wheelTransfer(id);
        this.camera = null;
      }
      for (const part of motion.ids) world.registry.set(part, motion.remove ? 'removed' : 'mounted', true);
      if (position && handle && !info.hinge && motion.ids.length === 1) {
        tools.stroke(tool, {
          position, axis, handle, cameraUp: new THREE.Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 1),
          action: motion.remove ? 'remove' : 'install', lookup: key => world.registry.handle(key),
        });
      }
      sound.play(info.kind === 'belt' ? 'belt' : toolSound(tool));
      label = info.label;
    }
    this.progress = job.motions.length > 1 ? job.cursor + '/' + job.motions.length + ' · ' + label : null;
    this.render();
  }

  private change(id: string, assisted: boolean): void {
    const plan = planChange(this.catalog, this.data.removed, id);
    if (!plan.length) {
      this.say('Dieses Teil lässt sich in der aktuellen Position nicht bewegen.', true);
      return;
    }
    this.selected = id;
    if (plan.length > 1 && !assisted) {
      this.say('Zuerst ' + this.catalog.get(plan[0])!.label + ' lösen.');
      this.select(id);
      return;
    }
    this.begin(assemble(this.catalog, this.data, plan));
  }

  private lift(to: GarageState['lift']): void {
    if (to === this.data.lift) return;
    if (to === 'down' && bareHub(this.data.removed)) {
      const missing = WHEEL_SET.find(corner => this.data.removed.has('car.wheel' + corner));
      this.say('Vor dem Absenken alle vier Räder montieren.', true);
      if (missing) this.select('car.wheel' + missing);
      return;
    }
    const control = this.host.world.object(LIFT);
    control?.userData.setLiftDirection?.(to === 'up' || this.data.lift === 'down' ? 'up' : 'down');
    this.begin({ next: { ...this.data, lift: to }, motions: [{kind:'lift', to}] });
  }

  private preset(id: SandboxPreset | 'reset'): void {
    this.history.commit(id === 'reset' ? stock() : sceneState(this.catalog, this.data, id));
    this.selected = null;
    this.xray = false;
    this.restore();
    this.viewCamera(id === 'brakes' ? 'wheelArch' : id === 'engine' ? 'bay' : id === 'timing' ? 'timing' : 'overview');
    this.host.deps.sound.play('click');
    this.render();
  }

  private changePaint(finish: Finish): void {
    const next = normalizeFinish(finish);
    if (['paint', 'surface', 'stripes', 'rim', 'roof', 'plate'].some(key => this.data.finish[key] !== next[key])) {
      this.xray = this.looking = false;
      this.selected = null;
      this.visuals();
    }
    this.history.commit({ ...this.data, finish: next });
    this.host.deps.stage.ghost([]);
    this.paint.apply(this.data.finish);
    this.ghostKey = '';
    this.ghostWait = 0;
    this.render();
  }

  private engine(): void {
    const block = engineBlock(this.data.removed, this.catalog);
    if (!this.running && block) {
      this.say(block, true);
      return;
    }
    this.host.world.setEffect('engineRunning', this.running ? 0 : 1);
    this.render();
  }

  private crank(): void {
    if (this.running) { this.say('Zum Drehen von Hand den Motor abstellen.'); return; }
    if (['timing.belt', 'timing.camSprocket', 'timing.hppSprocket', 'bottom.oilBelt'].some(id => this.data.removed.has(id))) {
      this.say('Zum Durchdrehen zuerst den Riementrieb vervollständigen.', true);
      return;
    }
    if (['timing.crankSprocket', 'timing.crankBolt'].some(id => this.data.removed.has(id))) {
      this.say('Kurbelwellenrad und Schraube einbauen.', true);
      return;
    }
    const target = this.data.angle + 180;
    this.host.world.rampEffect('crankAngle', target, 0.85);
    this.host.deps.sound.play('ratchet');
    this.history.commit({ ...this.data, angle: target });
    this.job = { motions: [], cursor: 0 };
    this.render();
  }

  send(cmd: SandboxCommand): void {
    if (!this.active || this.inspecting) return;
    switch (cmd.type) {
      case 'home': this.host.home(); return;
      case 'mute': this.host.mute(); this.render(); return;
      case 'cancel':
        if (!this.job) return;
        return this.send({type:'undo'});
      case 'complete':
        if (this.job) { this.restore(true); this.render(); }
        return;
      case 'undo': case 'redo':
        if (this.history.move(cmd.type)) {
          this.restore(true);
          this.render();
        }
        return;
      case 'camera':
        this.viewCamera(cmd.to);
        if (!this.job && cmd.to === 'underside' && this.data.lift !== 'up') this.lift('up');
        else if (!this.job && cmd.to === 'bay' && !this.data.removed.has('car.hood')) this.change('car.hood', true);
        else this.render();
        return;
      case 'xray':
        this.xray = !this.xray;
        this.visuals();
        this.render();
        return;
    }
    if (this.job) return;
    switch (cmd.type) {
      case 'select': this.select(cmd.id, cmd.focus); return;
      case 'focus': this.select(cmd.id, true); return;
      case 'inspect': void this.inspect(cmd.id); return;
      case 'toggle': case 'assembly': this.change(cmd.id, cmd.type === 'assembly'); return;
      case 'doors': this.begin(doors(this.catalog, this.data)); return;
      case 'preset': this.preset(cmd.id); return;
      case 'reset': this.preset('reset'); return;
      case 'retrieve': {
        const saved = this.parking.all[cmd.index];
        if (!saved) return;
        this.history.commit(saved.state);
        this.selected = null;
        this.xray = false;
        this.restore();
        this.viewCamera('overview');
        this.render();
        this.say('Umbau von Platz ' + (cmd.index + 1) + ' geladen.');
        return;
      }
      case 'park': case 'vacate': {
        const save = cmd.type === 'park';
        const ok = save ? this.parking.save(cmd.index, this.data, this.thumbnail()) : this.parking.remove(cmd.index);
        this.render();
        if (ok) this.say('Platz ' + (cmd.index + 1) + (save ? ' gespeichert.' : ' freigegeben.'));
        else this.say('Der Browser hat die Änderung am Stellplatz nicht gespeichert.', true);
        return;
      }
      case 'finish': this.changePaint(cmd.finish); return;
      case 'lift': this.lift(cmd.to); return;
      case 'engine': this.engine(); return;
      case 'crank': this.crank(); return;
      case 'rev': this.host.deps.motor?.rev(); return;
      case 'photo':
        this.photo = !this.photo;
        this.spin = false;
        this.hover(null);
        this.visuals();
        this.render();
        this.layout();
        return;
      case 'spin':
        this.spin = !this.spin;
        this.render();
        return;
      case 'capture': this.capture(); return;
    }
  }

  private async inspect(id: string): Promise<void> {
    const handle = this.host.world.registry.handle(id);
    const info = this.catalog.get(id);
    if (!handle || !info) return;
    this.select(id);
    const epoch = ++this.snapshot;
    this.host.world.setLoopsAllowed(false);
    this.disposeInspector = () => {};
    const finish = (): void => {
      if (!this.active || epoch !== this.snapshot) return;
      this.disposeInspector = null;
      this.host.world.setLoopsAllowed(!document.hidden);
      this.visuals();
    };
    try {
      const { openInspector } = await import('./inspector');
      if (!this.active || epoch !== this.snapshot) return;
      const { stage, container } = this.host.deps;
      stage.ghost([]);
      this.disposeInspector = openInspector({
        root: container, handle, label: info.label, detail: info.detail, env: stage.scene.environment, close: finish,
      });
    } catch (error) {
      console.error('[workbench]', error);
      finish();
      this.say('Die Teileansicht konnte nicht geöffnet werden.', true);
    }
  }

  private thumbnail(): string {
    const { stage } = this.host.deps;
    this.hover(null);
    stage.highlight('target', []);
    try {
      stage.render(0);
      const canvas = stage.renderer.domElement;
      const preview = document.createElement('canvas');
      preview.width = 224;
      preview.height = 144;
      const ctx = preview.getContext('2d');
      if (!ctx) return '';
      const { left, top, right, bottom } = this.hud.insets(true);
      const sx = canvas.width / window.innerWidth;
      const sy = canvas.height / window.innerHeight;
      const w = canvas.width - (left + right) * sx;
      const h = canvas.height - (top + bottom) * sy;
      const scale = Math.min(Math.max(w / preview.width, h / preview.height),
        canvas.width / preview.width, canvas.height / preview.height);
      const width = preview.width * scale;
      const height = preview.height * scale;
      const x = THREE.MathUtils.clamp(left * sx + (w - width) / 2, 0, canvas.width - width);
      const y = THREE.MathUtils.clamp(top * sy + (h - height) / 2, 0, canvas.height - height);
      ctx.drawImage(canvas, x, y, width, height, 0, 0, preview.width, preview.height);
      return preview.toDataURL('image/jpeg', 0.79);
    } catch {
      return '';
    } finally {
      this.visuals();
    }
  }

  private capture(): void {
    // Read before WebGL releases the back buffer. Only the 3D canvas is saved.
    const { stage } = this.host.deps;
    this.hover(null);
    stage.highlight('target', []);
    stage.render(0);
    const canvas = stage.renderer.domElement;
    canvas.toBlob(blob => {
      if (!blob) { this.say('Das Bild konnte nicht erstellt werden.', true); return; }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Golf-VII-Schrauberbox-' + Date.now() + '.png';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    }, 'image/png');
    this.visuals();
  }

  /** Called after the world updates and before the camera settles. */
  update(dt: number): void {
    this.paint.update(dt);
    const { motor, sound } = this.host.deps;
    if (motor && this.running) sound.engineSpeed?.(motor.rpm);
    this.focus.spin(this.spin ? dt : 0);
    if (this.job && this.host.world.settled) this.step();
  }

  /** Reprobe only when the view changes. Never ghost a loose part while it is moving. */
  afterCamera(dt: number): void {
    const { deps: { stage }, rig } = this.host;
    if (rig.pose().cabin) stage.setWorkLight(rig.worldTarget());
    this.ghostWait -= dt;
    if (this.ghostWait <= 0 && !this.job) {
      const target = this.looking || this.xray ? this.selected : null;
      const key = [target, this.xray, ...stage.camera.position.toArray(), ...stage.camera.quaternion.toArray()]
        .map(val => typeof val === 'number' ? Math.round(val * 90) : val).join('|');
      if (key !== this.ghostKey) {
        this.ghostKey = key;
        this.ghostWait = 0.13;
        stage.ghost([]);
        this.ghost = new Set(this.focus.ghosts(target, this.xray));
        stage.ghost([...this.ghost]);
        this.focus.restoreGhostStrength();
      }
    }
    this.hoverWait -= dt;
    if (!this.photo && !this.job && this.pointer && this.hoverWait <= 0) {
      this.hoverWait = 0.08;
      const { x, y } = this.pointer;
      this.hover(this.focus.pick(x, y, this.ids, this.ghost, false));
    }
  }
}
