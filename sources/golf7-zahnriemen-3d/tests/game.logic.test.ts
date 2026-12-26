/** Pure rules of the game engine: replay, blockedBy, completion, scoring, saving. */
import { describe, expect, it } from 'vitest';
import { SAMPLE_PARTS, SAMPLE_PROCEDURE } from '../src/core/sample';
import type { PartDef, Procedure, Task } from '../src/core/types';
import {
  accuracy,
  allowedTargets,
  applyCompletion,
  applyTarget,
  autoTarget,
  blockedMessage,
  blockersFor,
  checkTarget,
  cloneWorld,
  crankEnd,
  createRules,
  describeParts,
  enterStep,
  enterTask,
  initialWorld,
  replay,
  restCount,
  stepStart,
  taskProblems,
  validate,
  type Rules,
  type WorldState,
} from '../src/game/logic';
import { createSaves, type SaveData } from '../src/game/save';

const rules = createRules(SAMPLE_PROCEDURE, SAMPLE_PARTS);
const task = (id: string, from: Rules = rules): Task => from.tasks.find((t) => t.task.id === id)!.task;
const indexOf = (id: string): number => rules.tasks.findIndex((t) => t.task.id === id);
const plain = (w: WorldState) => ({
  parts: [...w.parts].sort(),
  fresh: [...w.fresh].sort(),
  effects: [...w.effects].sort(),
  lift: w.lift,
});

/** Play the procedure one change at a time, the way the game does it. */
function play(until: number): WorldState {
  const world = initialWorld(rules);
  let step = -1;
  for (let i = 0; i <= until && i < rules.tasks.length; i++) {
    const flat = rules.tasks[i];
    if (flat.stepIndex !== step) {
      step = flat.stepIndex;
      enterStep(world, flat.step);
    }
    enterTask(world, flat.task);
    if (i === until) break;
    flat.task.targets.forEach((part, k) => applyTarget(rules, world, flat.task, part, k + 1));
    applyCompletion(rules, world, flat.task);
  }
  return world;
}

describe('replay', () => {
  it('rebuilds exactly the world that playing produces, at every task', () => {
    for (let i = 0; i <= rules.tasks.length; i++) {
      expect(plain(replay(rules, i)), `task ${i}`).toEqual(plain(play(i)));
    }
  });

  it('starts with the manifest state and the car down', () => {
    const world = replay(rules, 0);
    expect(world.parts.get('fx.cover')).toBe('mounted');
    expect(world.lift).toBe('down');
    expect(world.effects.size).toBe(0);
  });

  it('applies removals, step lift, effects and new condition', () => {
    const afterDrain = replay(rules, indexOf('s2.route'));
    expect(afterDrain.lift).toBe('up');
    expect(afterDrain.parts.get('fx.plug')).toBe('removed');
    expect(afterDrain.parts.get('fx.bolt2')).toBe('removed');
    expect(afterDrain.effects.get('oilPanFill')).toBe(1);
    expect(afterDrain.effects.get('oilFlow')).toBe(0);
    expect(afterDrain.effects.get('timingBeltProgress')).toBe(0);

    const end = replay(rules, rules.tasks.length);
    expect(end.parts.get('fx.cover')).toBe('mounted');
    expect(end.fresh.has('fx.cover')).toBe(true);
    expect(end.effects.get('crankAngle')).toBe(720);
    expect(end.effects.get('tensionerPointer')).toBe(0);
    expect(end.effects.get('timingBeltProgress')).toBe(1);
  });

  it('restores a half finished task', () => {
    const world = replay(rules, indexOf('s2.route'), ['fx.pulley1', 'fx.pulley2']);
    expect(world.effects.get('timingBeltProgress')).toBeCloseTo(2 / 3);
    const bolts = replay(rules, 0, ['fx.bolt2']);
    expect(bolts.parts.get('fx.bolt2')).toBe('removed');
    expect(bolts.parts.get('fx.bolt1')).toBe('mounted');
  });

  it('finds the first task of a step', () => {
    expect(stepStart(rules, 0)).toBe(0);
    expect(stepStart(rules, 1)).toBe(indexOf('s2.drain'));
    expect(stepStart(rules, 9)).toBe(rules.tasks.length);
  });
});

describe('crank', () => {
  it('turns at least the wanted revolutions and ends at TDC', () => {
    expect(crankEnd(0, 2)).toBe(720);
    expect(crankEnd(720, 2)).toBe(1440);
    expect(crankEnd(90, 2)).toBe(1080);
    expect(crankEnd(0, 0)).toBe(0);
    expect(Object.is(crankEnd(0, 0), 0)).toBe(true);
  });
});

describe('blockedBy', () => {
  it('forbids removing a part while its blockers are in place', () => {
    const world = initialWorld(rules);
    expect(blockersFor(rules, world, 'fx.cover', 'remove')).toEqual(['fx.bolt1', 'fx.bolt2', 'fx.bolt3']);
    world.parts.set('fx.bolt1', 'removed');
    world.parts.set('fx.bolt2', 'removed');
    expect(blockersFor(rules, world, 'fx.cover', 'remove')).toEqual(['fx.bolt3']);
    world.parts.set('fx.bolt3', 'removed');
    expect(blockersFor(rules, world, 'fx.cover', 'remove')).toEqual([]);
  });

  it('forbids refitting a blocker before the part behind it is back', () => {
    const procedure: Procedure = {
      ...SAMPLE_PROCEDURE,
      steps: [
        {
          ...SAMPLE_PROCEDURE.steps[0],
          tasks: [
            { id: 'a', label: 'a', tool: 'hand', targets: ['fx.bolt1', 'fx.cover'], each: 'remove', interaction: { type: 'click' } },
            { id: 'b', label: 'b', tool: 'hand', targets: ['fx.bolt1', 'fx.cover'], each: 'install', interaction: { type: 'click' } },
          ],
        },
      ],
      blockedBy: { 'fx.cover': ['fx.bolt1'] },
    };
    const r = createRules(procedure, SAMPLE_PARTS);
    const world = replay(r, 1);
    expect(blockersFor(r, world, 'fx.bolt1', 'install')).toEqual(['fx.cover']);
    expect(blockersFor(r, world, 'fx.cover', 'install')).toEqual([]);
    // unordered task: the automated player picks the one that is possible
    expect(autoTarget(r, world, task('b', r), new Set())).toBe('fx.cover');
    expect(taskProblems(r, world, task('b', r), new Set())).toEqual([]);
    // ordered task in the wrong order: reported
    const ordered: Task = { ...task('b', r), ordered: true };
    expect(autoTarget(r, world, ordered, new Set())).toBeNull();
    expect(taskProblems(r, world, ordered, new Set())[0]).toContain('fx.bolt1');
    expect(taskProblems(r, world, ordered, new Set())[0]).toContain('Erst Abdeckung wieder einbauen.');
  });

  it('also checks the then-actions', () => {
    const sample = task('s1.quiz');
    const world = initialWorld(rules);
    const withThen: Task = { ...sample, then: [{ do: 'remove', part: 'fx.pulley1' }] };
    expect(taskProblems(rules, world, withThen, new Set()).join()).toContain('then remove fx.pulley1');
  });

  it('accepts the sample procedure and reports broken references', () => {
    expect(validate(rules)).toEqual([]);
    const broken: Procedure = { ...SAMPLE_PROCEDURE, blockedBy: { 'fx.nothing': ['fx.bolt1'] } };
    expect(validate(createRules(broken, SAMPLE_PARTS)).join()).toContain('fx.nothing');
  });

  it('writes a helpful German message', () => {
    expect(blockedMessage(rules, 'remove', ['fx.bolt1', 'fx.bolt2', 'fx.bolt3'])).toBe('Erst 3× Schraube ausbauen.');
    expect(blockedMessage(rules, 'install', ['fx.cover'])).toBe('Erst Abdeckung wieder einbauen.');
    expect(describeParts(rules, ['fx.cover', 'fx.plug'])).toBe('Abdeckung und Ablassschraube');
    const tools: PartDef[] = [{ id: 't', module: 'timing', label: 'Absteckstift', kind: 'tool', initial: 'removed' }];
    expect(blockedMessage(createRules(SAMPLE_PROCEDURE, tools), 'remove', ['t'])).toBe('Erst Absteckstift entfernen.');
  });
});

describe('checking a tap', () => {
  const world = initialWorld(rules);
  const bolts = task('s1.bolts');
  const route = task('s2.route');

  it('accepts the right part with the right tool', () => {
    expect(checkTarget(rules, world, bolts, 'fx.bolt2', new Set(), 'ratchet')).toEqual({ ok: true });
  });
  it('rejects wrong part, wrong tool and repeats', () => {
    expect(checkTarget(rules, world, bolts, 'fx.plug', new Set(), 'ratchet')).toMatchObject({ code: 'notTarget' });
    expect(checkTarget(rules, world, bolts, 'fx.bolt2', new Set(), 'hand')).toMatchObject({ code: 'tool' });
    expect(checkTarget(rules, world, bolts, 'fx.bolt2', new Set(['fx.bolt2']), 'ratchet')).toMatchObject({ code: 'handled' });
  });
  it('enforces the order of routes', () => {
    expect(allowedTargets(route, new Set())).toEqual(['fx.pulley1']);
    expect(checkTarget(rules, world, route, 'fx.pulley2', new Set(), 'hand')).toMatchObject({
      code: 'order',
      expected: 'fx.pulley1',
    });
    expect(checkTarget(rules, world, route, 'fx.pulley2', new Set(['fx.pulley1']), 'hand')).toEqual({ ok: true });
  });
  it('rejects a blocked part', () => {
    expect(checkTarget(rules, world, task('s1.cover'), 'fx.cover', new Set(), 'hand')).toMatchObject({
      code: 'blocked',
      blockers: ['fx.bolt1', 'fx.bolt2', 'fx.bolt3'],
    });
  });
});

describe('completion', () => {
  it('resets the belt instantly before the first lay-on point', () => {
    const world = initialWorld(rules);
    expect(enterTask(world, task('s2.route'))).toEqual([
      { kind: 'effect', effect: 'timingBeltProgress', value: 0, seconds: 0 },
    ]);
  });

  it('drives the route effect per target and reports changes', () => {
    const world = replay(rules, indexOf('s2.route'));
    const route = task('s2.route');
    expect(applyTarget(rules, world, route, 'fx.pulley1', 1)).toEqual([
      { kind: 'effect', effect: 'timingBeltProgress', value: 1 / 3 },
    ]);
  });

  it('marks parts new on install and always replaces single-use parts', () => {
    const parts = SAMPLE_PARTS.map((p) => (p.id === 'fx.plug' ? { ...p, singleUse: true } : p));
    const r = createRules(SAMPLE_PROCEDURE, parts);
    const world = initialWorld(r);
    world.parts.set('fx.plug', 'removed');
    const install: Task = { id: 'i', label: 'i', tool: 'hand', targets: ['fx.plug'], each: 'install', interaction: { type: 'click' } };
    expect(applyTarget(r, world, install, 'fx.plug', 1)).toEqual([
      { kind: 'fresh', part: 'fx.plug' },
      { kind: 'part', part: 'fx.plug', state: 'mounted' },
    ]);
  });

  it('completes the ramped effects with the first target of a held series', () => {
    const world = initialWorld(rules);
    const series: Task = {
      id: 'h',
      label: 'h',
      tool: 'hand',
      targets: ['fx.bolt1', 'fx.bolt2'],
      each: 'remove',
      interaction: { type: 'hold', seconds: 2, label: 'x' },
      then: [{ do: 'effect', effect: 'oilPanFill', to: 1, seconds: 2 }],
    };
    applyTarget(rules, world, series, 'fx.bolt1', 1);
    expect(world.effects.get('oilPanFill')).toBe(1);
  });

  it('runs lift and effect actions in order', () => {
    const world = initialWorld(rules);
    const t: Task = {
      id: 'l',
      label: 'l',
      tool: 'hand',
      targets: [],
      each: 'use',
      interaction: { type: 'click' },
      then: [
        { do: 'lift', to: 'mid' },
        { do: 'effect', effect: 'engineRunning', to: 1 },
        { do: 'effect', effect: 'engineRunning', to: 0, seconds: 3 },
      ],
    };
    const changes = applyCompletion(rules, world, t);
    expect(changes.map((c) => c.kind)).toEqual(['lift', 'effect', 'effect']);
    expect(world.lift).toBe('mid');
    expect(world.effects.get('engineRunning')).toBe(0);
  });

  it('keeps the original world when only checking', () => {
    const world = initialWorld(rules);
    const copy = cloneWorld(world);
    taskProblems(rules, world, task('s1.bolts'), new Set());
    expect(plain(world)).toEqual(plain(copy));
  });
});

describe('score', () => {
  it('is 100 without mistakes and drops with them', () => {
    expect(accuracy({ mistakes: 0, points: 0, weight: 0 })).toBe(100);
    expect(accuracy({ mistakes: 0, points: 40, weight: 40 })).toBe(100);
    const one = accuracy({ mistakes: 1, points: 40, weight: 40 });
    expect(one).toBeLessThan(100);
    expect(one).toBeGreaterThan(90);
    expect(accuracy({ mistakes: 1, points: 0, weight: 0 })).toBeLessThan(80);
    expect(accuracy({ mistakes: 0, points: 20, weight: 40 })).toBeLessThan(70);
  });
});

describe('saving', () => {
  const memory = () => {
    const map = new Map<string, string>();
    return {
      map,
      storage: {
        getItem: (k: string) => map.get(k) ?? null,
        setItem: (k: string, v: string) => void map.set(k, v),
        removeItem: (k: string) => void map.delete(k),
      },
    };
  };
  const data: SaveData = {
    v: 1,
    mode: 'exam',
    taskId: 's1.bolts',
    handled: ['fx.bolt2'],
    tool: 'ratchet',
    score: { mistakes: 2, points: 5, weight: 6 },
    elapsed: 91,
    xray: true,
  };

  it('round-trips and clears', () => {
    const { storage } = memory();
    const saves = createSaves(rules, () => storage);
    expect(saves.load()).toBeNull();
    saves.write(data);
    expect(saves.load()).toEqual({ data, index: 0 });
    saves.clear();
    expect(saves.load()).toBeNull();
  });

  it('ignores damaged or outdated saves', () => {
    const { storage, map } = memory();
    const saves = createSaves(rules, () => storage);
    saves.write({ ...data, taskId: 'gone' });
    expect(saves.load()).toBeNull();
    for (const key of map.keys()) map.set(key, '{nonsense');
    expect(saves.load()).toBeNull();
  });

  it('survives storage that throws', () => {
    const saves = createSaves(rules, () => {
      throw new Error('blocked');
    });
    expect(() => saves.write(data)).not.toThrow();
    expect(saves.load()).toBeNull();
    expect(() => saves.clear()).not.toThrow();
  });
});

describe('rest of a series', () => {
  const series = (ids: string[], extra: Partial<Task> = {}): Task => ({
    id: 'series',
    label: 'Serie',
    tool: 'ratchet',
    targets: ids,
    each: 'remove',
    interaction: { type: 'click' },
    ...extra,
  });
  const bolts = series(['x.bolt1', 'x.bolt2', 'x.bolt3', 'x.bolt4', 'x.bolt5', 'x.bolt6']);
  const done = (n: number): Set<string> => new Set(bolts.targets.slice(0, n));

  it('is offered after two by hand, in the exam after three', () => {
    expect(restCount(bolts, done(1), 'guide')).toBe(0);
    expect(restCount(bolts, done(2), 'guide')).toBe(4);
    expect(restCount(bolts, done(2), 'exam')).toBe(0);
    expect(restCount(bolts, done(3), 'exam')).toBe(3);
  });

  it('is not worth a button for the last one', () => {
    expect(restCount(bolts, done(5), 'guide')).toBe(0);
  });

  it('never replaces thinking: mixed parts and belt routes stay manual', () => {
    const mixed = series(['x.bolt1', 'x.bolt2', 'x.nut1', 'x.clip1', 'x.hose']);
    expect(restCount(mixed, new Set(mixed.targets.slice(0, 2)), 'guide')).toBe(0);
    const route = series(bolts.targets, { each: 'use', interaction: { type: 'route', drives: 'timingBeltProgress' } });
    expect(restCount(route, done(2), 'guide')).toBe(0);
  });
});
