/**
 * The running game without a browser: real Game, real three.js scene and raycasting, with a fake
 * stage, fake UI and pointer events dispatched on a fake canvas.
 */
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMaterials } from '../src/core/materials';
import { buildSample, SAMPLE_PARTS, SAMPLE_PROCEDURE } from '../src/core/sample';
import type {
  GameView,
  MinigameHooks,
  MinigameResult,
  MinigameSpec,
  ModelModule,
  Procedure,
  Task,
  UiCallbacks,
} from '../src/core/types';
import { createGame } from '../src/game';

type Listener = (event: Record<string, unknown>) => void;

let clock = 0;

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

beforeEach(() => {
  clock = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {}, innerWidth: 1280, innerHeight: 800 });
  vi.stubGlobal('document', { hidden: false, addEventListener() {} });
  vi.stubGlobal('localStorage', fakeStorage());
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function boot(procedure: Procedure = SAMPLE_PROCEDURE, extraBolts = 0) {
  const listeners = new Map<string, Listener>();
  let loop: (() => void) | null = null;
  const canvas = {
    style: { setProperty() {} } as Record<string, unknown>,
    addEventListener: (type: string, fn: Listener) => void listeners.set(type, fn),
    removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    setPointerCapture() {},
  };
  const camera = new THREE.PerspectiveCamera(42, 1.6, 0.02, 60);
  const ghosted: THREE.Object3D[][] = [];
  const marked: THREE.Object3D[][] = [];
  const stage = {
    renderer: { domElement: canvas, setAnimationLoop: (fn: () => void) => (loop = fn) },
    scene: new THREE.Scene(),
    camera,
    render: () => stage.scene.updateMatrixWorld(),
    resize(w: number, h: number) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    highlight: (kind: string, objects: THREE.Object3D[]) => void (kind === 'target' && marked.push(objects)),
    ghost: (objects: THREE.Object3D[]) => void ghosted.push(objects),
    setWorkLight() {},
    dispose() {},
  };

  const ui = {
    view: null as GameView | null,
    callbacks: null as unknown as UiCallbacks,
    toasts: [] as string[],
    marker: null as { x: number; y: number; onScreen: boolean } | null,
    minigames: [] as { spec: MinigameSpec; hooks: MinigameHooks; resolve(r: MinigameResult): void }[],
    modal: false,
    closed: 0,
  };
  const sounds: string[] = [];
  const loops = new Map<string, boolean>();

  const module = (await buildSample({ materials: createMaterials() })) as ModelModule;
  const effects: Record<string, number> = {};
  const names = ['crankAngle', 'tensionerPointer', 'timingBeltProgress', 'oilFlow', 'oilPanFill', 'liftHeight'] as const;
  module.effects = Object.fromEntries(names.map((n) => [n, (v: number) => (effects[n] = v)]));

  // more bolts in the same row, for the series that are long enough to be finished in one go
  const defs = [...SAMPLE_PARTS];
  const first = module.parts.find((p) => p.id === 'fx.bolt1')!;
  for (let n = 4; n < 4 + extraBolts; n++) {
    const object = first.object.clone();
    object.position.set(-0.625, 0.52 + (n - 3) * 0.07, 1.36);
    module.car!.add(object);
    module.parts.push({ ...first, id: `fx.bolt${n}`, object });
    defs.push({ ...SAMPLE_PARTS[1], id: `fx.bolt${n}`, label: `Schraube ${n}` });
  }

  createGame({
    container: { clientWidth: 1280, clientHeight: 800 } as HTMLElement,
    stage: stage as never,
    modules: [module],
    parts: defs,
    procedure,
    createUi: (_root, _procedure, callbacks) => {
      ui.callbacks = callbacks;
      return {
        render: (view) => void (ui.view = view),
        setMarker: (m) => void (ui.marker = m),
        toast: (text) => void ui.toasts.push(text),
        minigame: (spec, hooks) => new Promise((resolve) => ui.minigames.push({ spec, hooks, resolve })),
        insets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
        closeMinigame: () => void ui.closed++,
        modalOpen: () => ui.modal,
        destroy() {},
      };
    },
    createToolModel: () => ({ object: new THREE.Group() }),
    sound: { play: (id) => void sounds.push(id), loop: (id, on) => void loops.set(id, on), setMuted() {} },
    materials: createMaterials(),
  });

  const api = window.__game! as NonNullable<Window['__game']> & {
    screenOf(id: string): { x: number; y: number; onScreen: boolean } | null;
  };
  const run = async (seconds: number): Promise<void> => {
    for (let t = 0; t < seconds; t += 1 / 30) {
      clock += 1000 / 30;
      loop!();
    }
    await Promise.resolve();
  };
  const pointer = (type: string, x: number, y: number, extra: Record<string, unknown> = {}): void =>
    listeners.get(type)!({
      clientX: x,
      clientY: y,
      pointerId: 1,
      isPrimary: true,
      pointerType: 'mouse',
      button: 0,
      buttons: type === 'pointerup' ? 0 : 1,
      shiftKey: false,
      ...extra,
    });
  const tapAt = async (x: number, y: number): Promise<void> => {
    pointer('pointerdown', x, y);
    pointer('pointerup', x, y);
    await run(0.1);
  };
  /** Look straight at the part, then click it. */
  const tap = async (id: string): Promise<void> => {
    api.focus(id);
    await run(0.1);
    const p = api.screenOf(id)!;
    await tapAt(p.x, p.y);
  };
  const part = (id: string): THREE.Object3D => module.parts.find((p) => p.id === id)!.object;

  await run(0.2);
  return { api, ui, run, tap, tapAt, pointer, part, camera, stage, effects, sounds, loops, ghosted, marked };
}

describe('a play-through by tapping', () => {
  it('shows the title once the first frames are drawn', async () => {
    const g = await boot();
    expect(window.__ready).toBe(true);
    expect(g.ui.view!.screen).toBe('title');
    expect(g.ui.view!.canResume).toBe(false);
  });

  it('equips the tool in guide mode, highlights and removes tapped bolts', async () => {
    const g = await boot();
    g.ui.callbacks.start('guide');
    await g.run(3);
    expect(g.ui.view).toMatchObject({ screen: 'play', activeTaskId: 's1.bolts', tool: 'ratchet', recommendedTool: 'ratchet' });
    expect(g.marked.at(-1)).toHaveLength(3);
    expect(g.ui.marker?.onScreen).toBe(true);

    // all three are in view after the automatic flight
    for (const id of ['fx.bolt1', 'fx.bolt2', 'fx.bolt3']) {
      const p = g.api.screenOf(id)!;
      expect(p.onScreen, id).toBe(true);
      await g.tapAt(p.x + 6, p.y - 4);
      await g.run(1);
    }
    expect(g.api.state()).toMatchObject({ activeTaskId: 's1.cover', done: ['s1.bolts'] });
    expect(g.part('fx.bolt1').visible).toBe(false);
    expect(g.ui.view!.mistakes).toBe(0);
  });

  it('does not treat a camera drag as a tap', async () => {
    const g = await boot();
    g.ui.callbacks.start('guide');
    await g.run(3);
    const p = g.api.screenOf('fx.bolt2')!;
    const before = g.camera.position.clone();
    g.pointer('pointerdown', p.x, p.y);
    g.pointer('pointermove', p.x + 80, p.y + 30);
    g.pointer('pointerup', p.x + 80, p.y + 30);
    await g.run(0.5);
    expect(g.ui.view!.handled.size).toBe(0);
    expect(g.camera.position.distanceTo(before)).toBeGreaterThan(0.05);
  });

  it('counts a wrong tool and a wrong part', async () => {
    const g = await boot();
    g.ui.callbacks.start('guide');
    g.ui.callbacks.selectTool('hand');
    await g.tap('fx.bolt1');
    expect(g.ui.toasts.at(-1)).toBe('Dafür brauchst du: Knarre.');
    expect(g.ui.view!.mistakes).toBe(1);
    g.ui.callbacks.selectTool('ratchet');
    await g.tap('fx.plug');
    expect(g.ui.view!.mistakes).toBe(2);
    expect(g.ui.view!.handled.size).toBe(0);
    expect(g.ui.view!.accuracy).toBeLessThan(100);
  });

  it('gives no highlight, marker or tool in exam mode', async () => {
    const g = await boot();
    g.ui.callbacks.start('exam');
    await g.run(1);
    expect(g.ui.view).toMatchObject({ tool: 'hand', recommendedTool: null });
    expect(g.ui.marker).toBeNull();
    expect(g.marked.flat()).toHaveLength(0);
    await g.tap('fx.bolt1');
    expect(g.ui.toasts.at(-1)).toBe('Falsches Werkzeug.');
    g.ui.callbacks.selectTool('ratchet');
    await g.tap('fx.bolt1');
    expect(g.ui.view!.handled.has('fx.bolt1')).toBe(true);
    g.ui.callbacks.skip();
    await g.run(2);
    expect(g.ui.view!.handled.size).toBe(2);
    expect(g.ui.view!.mistakes).toBe(2);
  });

  it('opens the knowledge question by itself and reopens it after cancelling', async () => {
    const g = await boot();
    g.ui.callbacks.start('guide');
    for (let i = 0; i < 2; i++) {
      g.ui.callbacks.skip();
      g.ui.callbacks.skip();
      g.ui.callbacks.skip();
      await g.run(2);
    }
    await g.run(2);
    expect(g.api.state().activeTaskId).toBe('s1.quiz');
    expect(g.ui.minigames).toHaveLength(1);
    expect(g.ui.minigames[0].spec).toMatchObject({ type: 'choice', title: 'Verständnisfrage' });
    g.ui.minigames[0].resolve({ completed: false, accuracy: 0 });
    await g.run(3);
    expect(g.ui.minigames).toHaveLength(1);
    g.ui.callbacks.focusTarget();
    await g.run(0.2);
    expect(g.ui.minigames).toHaveLength(2);
    g.ui.minigames[1].resolve({ completed: true, accuracy: 0 });
    await g.run(0.2);
    expect(g.api.state()).toMatchObject({ stepIndex: 1, activeTaskId: 's2.drain' });
    // a wrong first answer is a mistake
    expect(g.ui.view!.mistakes).toBe(1);
    await g.run(4);
    expect(g.effects.liftHeight).toBeCloseTo(1.25);
  });

  it('follows a held drain live, undoes it when cancelled and finishes it', async () => {
    const g = await boot();
    g.api.gotoStep(1);
    await g.run(0.5);
    await g.tap('fx.plug');
    expect(g.ui.minigames).toHaveLength(1);
    const first = g.ui.minigames[0];
    first.hooks.progress(0.5);
    expect(g.effects.oilFlow).toBe(1);
    expect(g.effects.oilPanFill).toBeCloseTo(0.5);
    expect(g.loops.get('drain')).toBe(true);
    await g.run(0.6);
    expect(g.effects.oilFlow, 'flow stops when released').toBe(0);
    first.resolve({ completed: false, accuracy: 0 });
    await g.run(0.2);
    expect(g.effects.oilPanFill).toBe(0);
    expect(g.ui.view!.handled.size).toBe(0);

    await g.tap('fx.plug');
    g.ui.minigames[1].hooks.progress(1);
    g.ui.minigames[1].resolve({ completed: true, accuracy: 1 });
    await g.run(1);
    expect(g.effects.oilPanFill).toBe(1);
    expect(g.effects.oilFlow).toBe(0);
    expect(g.api.state().activeTaskId).toBe('s2.route');
  });

  it('runs a torque series as one minigame and then plain clicks', async () => {
    const series: Task = {
      id: 'series',
      label: 'Schrauben anziehen',
      tool: 'torqueWrench',
      targets: ['fx.bolt1', 'fx.bolt2', 'fx.bolt3'],
      each: 'use',
      interaction: { type: 'torque', nm: 9 },
      ordered: true,
    };
    const g = await boot({
      ...SAMPLE_PROCEDURE,
      steps: [{ ...SAMPLE_PROCEDURE.steps[0], tasks: [series] }],
    });
    g.ui.callbacks.start('guide');
    await g.tap('fx.bolt2');
    expect(g.ui.toasts.at(-1)).toContain('Reihenfolge beachten');
    await g.tap('fx.bolt1');
    expect(g.ui.minigames).toHaveLength(1);
    g.ui.minigames[0].resolve({ completed: true, accuracy: 0.8 });
    await g.run(0.2);
    expect(g.ui.view!.handled.size).toBe(1);
    g.sounds.length = 0;
    await g.tap('fx.bolt2');
    await g.tap('fx.bolt3');
    expect(g.ui.minigames).toHaveLength(1);
    expect(g.sounds.filter((s) => s === 'torqueClick')).toHaveLength(2);
    expect(g.api.state().screen).toBe('finished');
  });

  it('says what has to come off first', async () => {
    const both: Task = {
      id: 'both',
      label: 'Alles ab',
      tool: 'hand',
      targets: ['fx.cover', 'fx.bolt1', 'fx.bolt2', 'fx.bolt3'],
      each: 'remove',
      interaction: { type: 'click' },
    };
    const g = await boot({ ...SAMPLE_PROCEDURE, steps: [{ ...SAMPLE_PROCEDURE.steps[0], tasks: [both] }] });
    g.ui.callbacks.start('guide');
    await g.tap('fx.cover');
    expect(g.ui.toasts.at(-1)).toBe('Erst 3× Schraube ausbauen.');
    expect(g.ui.view!.handled.size).toBe(0);
  });
});

describe('clock and minigames', () => {
  it('stops the clock while a dialog is open', async () => {
    const g = await boot();
    g.ui.callbacks.start('guide');
    await g.run(2);
    const before = g.ui.view!.elapsed;
    expect(before).toBeGreaterThan(1.5);
    g.ui.modal = true;
    await g.run(5);
    g.ui.modal = false;
    await g.run(0.5);
    expect(g.ui.view!.elapsed - before).toBeLessThan(1.2);
  });

  it('closes an open minigame when the position changes under it', async () => {
    const g = await boot();
    g.api.gotoStep(1);
    await g.run(0.5);
    await g.tap('fx.plug');
    expect(g.ui.minigames).toHaveLength(1);
    g.api.gotoStep(0);
    expect(g.ui.closed).toBe(1);
    g.ui.minigames[0].resolve({ completed: true, accuracy: 1 });
    await g.run(0.2);
    expect(g.api.state()).toMatchObject({ stepIndex: 0, activeTaskId: 's1.bolts' });
  });
});

describe('finishing a series in one go', () => {
  const bolts = ['fx.bolt1', 'fx.bolt2', 'fx.bolt3', 'fx.bolt4', 'fx.bolt5', 'fx.bolt6'];
  const procedure = (task: Partial<Task>): Procedure => ({
    ...SAMPLE_PROCEDURE,
    blockedBy: {},
    steps: [
      {
        ...SAMPLE_PROCEDURE.steps[0],
        tasks: [
          { id: 'many', label: 'Sechs Schrauben', tool: 'ratchet', targets: bolts, each: 'remove', interaction: { type: 'click' }, ...task },
          { id: 'after', label: 'Abdeckung', tool: 'hand', targets: ['fx.cover'], each: 'remove', interaction: { type: 'click' } },
        ],
      },
    ],
  });

  it('is offered after two by hand and does the rest', async () => {
    const g = await boot(procedure({}), 3);
    g.ui.callbacks.start('guide');
    await g.run(3);
    await g.tap('fx.bolt1');
    await g.run(1);
    expect(g.ui.view!.restCount).toBe(0);
    g.ui.callbacks.finishRest!();
    await g.run(0.5);
    expect(g.ui.view!.handled.size, 'not offered yet, so nothing happens').toBe(1);

    await g.tap('fx.bolt2');
    await g.run(1);
    expect(g.ui.view!.restCount).toBe(4);
    g.ui.callbacks.finishRest!();
    expect(g.ui.view!.restCount, 'no second button while it runs').toBe(0);
    await g.run(4);
    expect(g.api.state()).toMatchObject({ activeTaskId: 'after', done: ['many'] });
    for (const id of bolts) expect(g.part(id).visible, id).toBe(false);
    expect(g.ui.view!.mistakes).toBe(0);
  });

  it('asks for three by hand in the exam', async () => {
    const g = await boot(procedure({}), 3);
    g.ui.callbacks.start('exam');
    g.ui.callbacks.selectTool('ratchet');
    await g.tap('fx.bolt1');
    await g.tap('fx.bolt2');
    expect(g.ui.view!.restCount).toBe(0);
    await g.tap('fx.bolt3');
    expect(g.ui.view!.restCount).toBe(3);
    g.ui.callbacks.finishRest!();
    await g.run(3);
    expect(g.api.state().activeTaskId).toBe('after');
  });

  it('finishes a torque series in its order without more minigames', async () => {
    const g = await boot(procedure({ tool: 'torqueWrench', each: 'use', ordered: true, interaction: { type: 'torque', nm: 9 } }), 3);
    g.ui.callbacks.start('guide');
    await g.tap('fx.bolt1');
    g.ui.minigames[0].resolve({ completed: true, accuracy: 1 });
    await g.run(0.2);
    await g.tap('fx.bolt2');
    g.sounds.length = 0;
    g.ui.callbacks.finishRest!();
    await g.run(3);
    expect(g.ui.minigames).toHaveLength(1);
    expect(g.sounds.filter((s) => s === 'torqueClick')).toHaveLength(4);
    expect(g.api.state().activeTaskId).toBe('after');
  });
});

describe('automation', () => {
  it('plays the whole fixture and then reports false', async () => {
    const g = await boot();
    g.api.start('guide');
    let count = 0;
    while (await g.api.autoTask()) count++;
    expect(count).toBe(SAMPLE_PROCEDURE.steps.flatMap((s) => s.tasks).length);
    expect(g.api.state().screen).toBe('finished');
    expect(g.ui.minigames).toHaveLength(0);
    await g.run(8);
    expect(g.effects.crankAngle).toBe(720);
    expect(g.effects.tensionerPointer).toBe(0);
    expect(g.effects.timingBeltProgress).toBe(1);
    expect(g.part('fx.cover').visible).toBe(true);
    expect(g.part('fx.plug').visible).toBe(false);
  });

  it('throws when the content is blocked', async () => {
    const blocked: Procedure = { ...SAMPLE_PROCEDURE, blockedBy: { 'fx.bolt1': ['fx.plug'] } };
    const g = await boot(blocked);
    g.api.start('guide');
    // bolts 2 and 3 are fine, bolt 1 is not: nothing must be half done
    await expect(g.api.autoTask()).rejects.toThrow(/s1\.bolts.*fx\.bolt1.*Erst Ablassschraube ausbauen/);
    expect(g.ui.view!.handled.size).toBe(0);
  });

  it('rebuilds the exact world when jumping forwards and back', async () => {
    const g = await boot();
    const poses = (): string[] =>
      SAMPLE_PARTS.map((p) => {
        const o = g.part(p.id);
        return `${p.id}:${o.visible}:${o.position.toArray().map((v) => v.toFixed(3))}`;
      });
    g.api.start('guide');
    const atStart = poses();
    while (g.api.state().stepIndex === 0) await g.api.autoTask();
    await g.run(6);
    const atStepTwo = poses();
    while (await g.api.autoTask()) await g.run(0.1);

    g.api.gotoStep(1);
    await g.run(0.1);
    expect(poses()).toEqual(atStepTwo);
    expect(g.api.state()).toMatchObject({ screen: 'play', stepId: 's2', activeTaskId: 's2.drain', done: ['s1.bolts', 's1.cover', 's1.quiz'] });
    expect(g.effects.liftHeight).toBe(1.25);
    expect(g.effects.oilPanFill).toBe(0);
    expect(g.effects.crankAngle).toBe(0);

    g.api.gotoStep(0);
    await g.run(0.1);
    expect(poses()).toEqual(atStart);
    expect(g.effects.liftHeight).toBe(0);
  });
});

describe('save and resume', () => {
  it('continues where the player stopped, also within a task', async () => {
    const first = await boot();
    first.ui.callbacks.start('exam');
    first.ui.callbacks.selectTool('ratchet');
    await first.tap('fx.bolt2');
    await first.tap('fx.plug');
    await first.run(6);

    const second = await boot();
    expect(second.ui.view!.canResume).toBe(true);
    second.ui.callbacks.resume();
    await second.run(0.5);
    expect(second.ui.view).toMatchObject({ screen: 'play', mode: 'exam', activeTaskId: 's1.bolts', tool: 'ratchet', mistakes: 1 });
    expect([...second.ui.view!.handled]).toEqual(['fx.bolt2']);
    expect(second.part('fx.bolt2').visible).toBe(false);

    second.ui.callbacks.restart();
    await second.run(0.2);
    expect(second.ui.view).toMatchObject({ screen: 'title', canResume: false });
    expect(second.part('fx.bolt2').visible).toBe(true);
  });

  it('forgets the save once finished', async () => {
    const g = await boot();
    g.api.start('guide');
    while (await g.api.autoTask());
    expect((await boot()).ui.view!.canResume).toBe(false);
  });
});

describe('checks without a target', () => {
  it('are confirmed by the task card button, not by a stray tap', async () => {
    const check: Task = { id: 'look', label: 'Alles dicht?', tool: 'hand', targets: [], each: 'use', interaction: { type: 'click' } };
    const g = await boot({ ...SAMPLE_PROCEDURE, steps: [{ ...SAMPLE_PROCEDURE.steps[0], tasks: [check] }] });
    g.ui.callbacks.start('guide');
    await g.run(2);
    await g.tapAt(640, 400);
    expect(g.api.state()).toMatchObject({ screen: 'play', activeTaskId: 'look' });
    g.ui.callbacks.focusTarget();
    await g.run(0.2);
    expect(g.api.state().screen).toBe('finished');
  });
});

describe('occlusion', () => {
  it('keeps a double sided cover ghosted although ghosts are single sided', async () => {
    const g = await boot();
    g.api.start('guide');
    await g.run(3);
    // a sheet between camera and first bolt that can only be hit from behind, as covers can
    const bolt = new THREE.Vector3();
    g.part('fx.bolt1').getWorldPosition(bolt);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ side: THREE.BackSide }));
    sheet.position.copy(g.camera.position).lerp(bolt, 0.5);
    sheet.lookAt(bolt);
    g.stage.scene.getObjectByName('game.car')!.add(sheet);
    // the stage swaps in a single sided ghost material, like the real one does
    const solid = sheet.material;
    const ghost = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.FrontSide });
    g.stage.ghost = (objects: THREE.Object3D[]) => {
      sheet.material = objects.includes(sheet) ? ghost : solid;
    };
    for (let i = 0; i < 4; i++) {
      g.pointer('pointerdown', 600, 400);
      g.pointer('pointermove', 600 + (i % 2 ? -30 : 30), 400);
      g.pointer('pointerup', 600 + (i % 2 ? -30 : 30), 400);
      await g.run(1);
      expect(sheet.material, `after move ${i}`).toBe(ghost);
    }
    await g.tap('fx.bolt1');
    expect(g.ui.view!.handled.has('fx.bolt1')).toBe(true);
  });
});

describe('install targets', () => {
  it('shows the missing part where it goes and fits it as new on click', async () => {
    const g = await boot();
    g.api.start('guide');
    while (g.api.state().activeTaskId !== 's2.cover') await g.api.autoTask();
    await g.run(4);
    // preview: visible at its mounted place although not fitted yet
    expect(g.part('fx.cover').visible).toBe(true);
    expect(g.part('fx.cover').position.x).toBeCloseTo(-0.6);
    expect(g.ghosted.at(-1)).toContain(g.part('fx.cover'));
    await g.tap('fx.cover');
    expect(g.api.state().screen).toBe('finished');
    expect(g.ghosted.at(-1)).toEqual([]);
  });
});
