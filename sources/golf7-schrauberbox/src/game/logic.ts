/**
 * Pure game rules: task order, logical world state, replay, blockedBy and scoring.
 * No three.js and no DOM here, so that everything can be unit tested. The same functions are used
 * for playing (one change at a time) and for rebuilding a world when jumping or resuming.
 */
import type { EffectId, PartDef, PartId, Procedure, Step, Task, TaskAction, ToolId } from '../core/types';

export type LiftPos = Step['lift'];
export type PartState = 'mounted' | 'removed';

export interface FlatTask {
  task: Task;
  step: Step;
  stepIndex: number;
}

export interface Rules {
  procedure: Procedure;
  /** All tasks of all steps in playing order. */
  tasks: FlatTask[];
  parts: Map<PartId, PartDef>;
  /** blocker -> parts that need it out of the way (reverse of blockedBy). */
  dependents: Map<PartId, PartId[]>;
  /** Parts that the procedure fits (again) at some point. */
  refitted: Set<PartId>;
}

export interface WorldState {
  parts: Map<PartId, PartState>;
  /** Parts shown in their 'new' condition. */
  fresh: Set<PartId>;
  /** Only effects the procedure has touched so far. */
  effects: Map<EffectId, number>;
  lift: LiftPos;
}

/** What the 3D scene has to do after the logical state changed. */
export type Change =
  | { kind: 'part'; part: PartId; state: PartState }
  | { kind: 'fresh'; part: PartId }
  | { kind: 'effect'; effect: EffectId; value: number; seconds?: number }
  | { kind: 'lift'; to: LiftPos };

/** Value of an effect before the procedure ever sets it. */
export const EFFECT_DEFAULTS: Record<EffectId, number> = {
  crankAngle: 0,
  engineRunning: 0,
  tensionerPointer: 0,
  auxBeltMark: 0,
  sprocketAdjustment: 0,
  timingBeltProgress: 1,
  oilBeltProgress: 1,
  oilFlow: 0,
  oilPanFill: 0,
  coolantFlow: 0,
  coolantPanFill: 0,
  sealantBead: 0,
  flangeBead: 0,
  liftHeight: 0,
};

/** Effects that are switches rather than continuous values. */
export const SWITCH_EFFECTS: ReadonlySet<EffectId> = new Set<EffectId>(['engineRunning', 'oilFlow', 'coolantFlow']);

export function createRules(procedure: Procedure, parts: PartDef[]): Rules {
  const tasks = procedure.steps.flatMap((step, stepIndex) => step.tasks.map((task) => ({ task, step, stepIndex })));
  const dependents = new Map<PartId, PartId[]>();
  for (const [part, blockers] of Object.entries(procedure.blockedBy)) {
    for (const blocker of blockers) {
      const list = dependents.get(blocker) ?? [];
      list.push(part);
      dependents.set(blocker, list);
    }
  }
  const refitted = new Set<PartId>();
  for (const { task } of tasks) {
    if (task.each === 'install') for (const part of task.targets) refitted.add(part);
    for (const action of task.then ?? []) if (action.do === 'install') refitted.add(action.part);
  }
  return { procedure, tasks, parts: new Map(parts.map((p) => [p.id, p])), dependents, refitted };
}

/** Index of the first task of a step (tasks.length when there is none). */
export function stepStart(rules: Rules, stepIndex: number): number {
  const index = rules.tasks.findIndex((t) => t.stepIndex >= stepIndex);
  return index < 0 ? rules.tasks.length : index;
}

export function initialWorld(rules: Rules): WorldState {
  return {
    parts: new Map([...rules.parts.values()].map((p) => [p.id, p.initial])),
    fresh: new Set(),
    effects: new Map(),
    lift: 'down',
  };
}

export function cloneWorld(world: WorldState): WorldState {
  return {
    parts: new Map(world.parts),
    fresh: new Set(world.fresh),
    effects: new Map(world.effects),
    lift: world.lift,
  };
}

// ---------------------------------------------------------------------------
// Changing the world
// ---------------------------------------------------------------------------

function setPart(world: WorldState, changes: Change[], part: PartId, state: PartState): void {
  if (world.parts.get(part) === state) return;
  world.parts.set(part, state);
  changes.push({ kind: 'part', part, state });
}

function setEffect(world: WorldState, changes: Change[], effect: EffectId, value: number, seconds?: number): void {
  world.effects.set(effect, value);
  changes.push(seconds === undefined ? { kind: 'effect', effect, value } : { kind: 'effect', effect, value, seconds });
}

function fit(rules: Rules, world: WorldState, changes: Change[], part: PartId, condition?: 'new'): void {
  // single-use parts are always replaced by new ones when they go back in
  if (condition === 'new' || rules.parts.get(part)?.singleUse) {
    world.fresh.add(part);
    changes.push({ kind: 'fresh', part });
  }
  setPart(world, changes, part, 'mounted');
}

function applyAction(rules: Rules, world: WorldState, changes: Change[], action: TaskAction): void {
  switch (action.do) {
    case 'remove':
      setPart(world, changes, action.part, 'removed');
      break;
    case 'install':
      fit(rules, world, changes, action.part, action.condition);
      break;
    case 'effect':
      setEffect(world, changes, action.effect, action.to, action.seconds);
      break;
    case 'lift':
      world.lift = action.to;
      changes.push({ kind: 'lift', to: action.to });
      break;
  }
}

/** A new step begins. */
export function enterStep(world: WorldState, step: Step): Change[] {
  world.lift = step.lift;
  return [{ kind: 'lift', to: step.lift }];
}

/** A task becomes the active one. */
export function enterTask(world: WorldState, task: Task): Change[] {
  const changes: Change[] = [];
  if (task.interaction.type === 'route' && task.interaction.drives) {
    // Reset the hidden belt without animating it backwards across the pulleys.
    setEffect(world, changes, task.interaction.drives, 0, 0);
  }
  return changes;
}

/** One target was handled. `handledCount` includes this one. */
export function applyTarget(rules: Rules, world: WorldState, task: Task, part: PartId, handledCount: number): Change[] {
  const changes: Change[] = [];
  if (task.each === 'remove') setPart(world, changes, part, 'removed');
  else if (task.each === 'install') fit(rules, world, changes, part, task.condition);
  const it = task.interaction;
  if (it.type === 'route' && it.drives) {
    setEffect(world, changes, it.drives, task.targets.length ? handledCount / task.targets.length : 1);
  }
  // a series of targets is held only once, on the first: what the holding ramps is complete then
  if (it.type === 'hold' && handledCount === 1 && task.targets.length > 1) {
    for (const a of task.then ?? []) {
      if (a.do === 'effect' && !SWITCH_EFFECTS.has(a.effect)) setEffect(world, changes, a.effect, a.to, a.seconds);
    }
  }
  return changes;
}

/** The crankshaft only turns forwards and has to stop exactly at TDC. */
export function crankEnd(start: number, turns: number): number {
  return Math.ceil((start + turns * 360 - 1e-6) / 360) * 360 + 0;
}

function applyOutcome(world: WorldState, task: Task, changes: Change[]): void {
  const it = task.interaction;
  if (it.type === 'crank') {
    setEffect(world, changes, 'crankAngle', crankEnd(world.effects.get('crankAngle') ?? 0, it.turns));
  } else if (it.type === 'tension') {
    setEffect(world, changes, 'tensionerPointer', 0);
  } else if (it.type === 'route' && it.drives) {
    setEffect(world, changes, it.drives, 1);
  } else if (it.type === 'hold' && it.flow) {
    setEffect(world, changes, it.flow, 0);
  }
}

/** All targets are handled: the result of the interaction and the `then` actions. */
export function applyCompletion(rules: Rules, world: WorldState, task: Task): Change[] {
  const changes: Change[] = [];
  applyOutcome(world, task, changes);
  for (const action of task.then ?? []) applyAction(rules, world, changes, action);
  return changes;
}

/**
 * The world as it is when task `taskIndex` is active and `handled` of its targets are done.
 * taskIndex === tasks.length gives the finished world.
 */
export function replay(rules: Rules, taskIndex: number, handled: Iterable<PartId> = []): WorldState {
  const world = initialWorld(rules);
  let stepIndex = -1;
  const end = Math.max(0, Math.min(taskIndex, rules.tasks.length));
  const begin = (index: number): Task => {
    const flat = rules.tasks[index];
    if (flat.stepIndex !== stepIndex) {
      stepIndex = flat.stepIndex;
      enterStep(world, flat.step);
    }
    enterTask(world, flat.task);
    return flat.task;
  };
  for (let i = 0; i < end; i++) {
    const task = begin(i);
    task.targets.forEach((part, k) => applyTarget(rules, world, task, part, k + 1));
    applyCompletion(rules, world, task);
  }
  if (end < rules.tasks.length) {
    const task = begin(end);
    [...handled].forEach((part, k) => applyTarget(rules, world, task, part, k + 1));
  }
  return world;
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

/** Parts that currently prevent removing or fitting `part`. */
export function blockersFor(rules: Rules, world: WorldState, part: PartId, action: 'remove' | 'install'): PartId[] {
  if (action === 'remove') {
    if (world.parts.get(part) === 'removed') return [];
    return (rules.procedure.blockedBy[part] ?? []).filter((b) => world.parts.get(b) === 'mounted');
  }
  if (world.parts.get(part) === 'mounted') return [];
  // whatever had to wait for this part to come off has to be back in place first
  return (rules.dependents.get(part) ?? []).filter(
    (p) => rules.refitted.has(p) && rules.parts.get(p)?.initial === 'mounted' && world.parts.get(p) === 'removed',
  );
}

export function targetBlockers(rules: Rules, world: WorldState, task: Task, part: PartId): PartId[] {
  return task.each === 'use' ? [] : blockersFor(rules, world, part, task.each);
}

export function isOrdered(task: Task): boolean {
  return task.ordered === true || task.interaction.type === 'route';
}

export function pendingTargets(task: Task, handled: ReadonlySet<PartId>): PartId[] {
  return task.targets.filter((t) => !handled.has(t));
}

/** Targets the player may handle next. */
export function allowedTargets(task: Task, handled: ReadonlySet<PartId>): PartId[] {
  const pending = pendingTargets(task, handled);
  return isOrdered(task) ? pending.slice(0, 1) : pending;
}

/** How many of a series the player does by hand before the rest may be done in one go. */
export const REST_AFTER: Record<'guide' | 'exam', number> = { guide: 2, exam: 3 };

/**
 * How many targets "Rest erledigen" would take over right now, 0 = not offered. Only for series of
 * identical parts (18 sump bolts): once a couple are done, the rest shows nothing new. Different
 * parts in one task (a belt run, three locking tools) are the knowledge itself and stay by hand.
 * A rest of a single target is not worth a button.
 */
export function restCount(task: Task, handled: ReadonlySet<PartId>, mode: 'guide' | 'exam'): number {
  if (task.interaction.type === 'route' || handled.size < REST_AFTER[mode]) return 0;
  const kind = (id: PartId): string => id.replace(/\d+$/, '');
  if (!task.targets.every((id) => kind(id) === kind(task.targets[0]))) return 0;
  const pending = pendingTargets(task, handled).length;
  return pending >= 2 ? pending : 0;
}

export type TargetCheck =
  | { ok: true }
  | { ok: false; code: 'notTarget' | 'handled' | 'tool' }
  | { ok: false; code: 'order'; expected: PartId }
  | { ok: false; code: 'blocked'; blockers: PartId[] };

export function checkTarget(
  rules: Rules,
  world: WorldState,
  task: Task,
  part: PartId,
  handled: ReadonlySet<PartId>,
  tool: ToolId,
): TargetCheck {
  if (!task.targets.includes(part)) return { ok: false, code: 'notTarget' };
  if (handled.has(part)) return { ok: false, code: 'handled' };
  if (isOrdered(task)) {
    const expected = pendingTargets(task, handled)[0];
    if (expected !== part) return { ok: false, code: 'order', expected };
  }
  if (tool !== task.tool) return { ok: false, code: 'tool' };
  const blockers = targetBlockers(rules, world, task, part);
  if (blockers.length) return { ok: false, code: 'blocked', blockers };
  return { ok: true };
}

/** The target an automated player would take next, or null when every allowed one is blocked. */
export function autoTarget(rules: Rules, world: WorldState, task: Task, handled: ReadonlySet<PartId>): PartId | null {
  return allowedTargets(task, handled).find((p) => targetBlockers(rules, world, task, p).length === 0) ?? null;
}

/** Plays a task on a copy of the world and returns every blockedBy violation (German). */
export function taskProblems(rules: Rules, world: WorldState, task: Task, handled: ReadonlySet<PartId>): string[] {
  const copy = cloneWorld(world);
  const done = new Set(handled);
  const problems: string[] = [];
  while (pendingTargets(task, done).length) {
    let next = autoTarget(rules, copy, task, done);
    if (!next) {
      next = allowedTargets(task, done)[0];
      const action = task.each as 'remove' | 'install';
      const blockers = targetBlockers(rules, copy, task, next);
      problems.push(`${next} ist blockiert: ${blockedMessage(rules, action, blockers)} (${blockers.join(', ')})`);
    }
    done.add(next);
    applyTarget(rules, copy, task, next, done.size);
  }
  const changes: Change[] = [];
  applyOutcome(copy, task, changes);
  for (const action of task.then ?? []) {
    if (action.do === 'remove' || action.do === 'install') {
      const blockers = blockersFor(rules, copy, action.part, action.do);
      if (blockers.length) {
        problems.push(
          `then ${action.do} ${action.part} ist blockiert: ${blockedMessage(rules, action.do, blockers)} (${blockers.join(', ')})`,
        );
      }
    }
    applyAction(rules, copy, changes, action);
  }
  return problems;
}

/** Checks the whole procedure for broken references and ordering violations. */
export function validate(rules: Rules): string[] {
  const problems: string[] = [];
  const { procedure, parts } = rules;
  const tools = new Set(procedure.tools.map((t) => t.id));
  const ids = new Set<string>();
  const part = (id: PartId, where: string): void => {
    if (!parts.has(id)) problems.push(`${where}: unbekanntes Teil ${id}`);
  };
  for (const [id, blockers] of Object.entries(procedure.blockedBy)) {
    part(id, 'blockedBy');
    for (const b of blockers) part(b, `blockedBy.${id}`);
  }
  const world = initialWorld(rules);
  let stepIndex = -1;
  for (const flat of rules.tasks) {
    const { task } = flat;
    if (ids.has(task.id)) problems.push(`${task.id}: Aufgaben-Id doppelt`);
    ids.add(task.id);
    if (!tools.has(task.tool)) problems.push(`${task.id}: unbekanntes Werkzeug ${task.tool}`);
    for (const t of task.targets) part(t, task.id);
    if (new Set(task.targets).size !== task.targets.length) problems.push(`${task.id}: Ziel doppelt`);
    for (const a of task.then ?? []) if (a.do === 'remove' || a.do === 'install') part(a.part, `${task.id}.then`);
    if (flat.stepIndex !== stepIndex) {
      stepIndex = flat.stepIndex;
      enterStep(world, flat.step);
    }
    enterTask(world, task);
    for (const t of task.targets) {
      if (task.each === 'remove' && world.parts.get(t) === 'removed') problems.push(`${task.id}: ${t} ist schon ausgebaut`);
    }
    problems.push(...taskProblems(rules, world, task, new Set()).map((p) => `${task.id}: ${p}`));
    task.targets.forEach((t, k) => applyTarget(rules, world, task, t, k + 1));
    applyCompletion(rules, world, task);
  }
  return problems;
}

// ---------------------------------------------------------------------------
// Text and score
// ---------------------------------------------------------------------------

export function partLabel(rules: Rules, id: PartId): string {
  return rules.parts.get(id)?.label ?? id;
}

/** "3× Schraube, Abdeckung und Riemen" */
export function describeParts(rules: Rules, ids: PartId[]): string {
  const groups = new Map<string, { label: string; count: number }>();
  for (const id of ids) {
    const label = partLabel(rules, id);
    const base = label.replace(/\s+\d+$/, '');
    const group = groups.get(base);
    if (group) group.count++;
    else groups.set(base, { label, count: 1 });
  }
  const names = [...groups.entries()].map(([base, g]) => (g.count > 1 ? `${g.count}× ${base}` : g.label));
  if (names.length > 3) return `${names.slice(0, 3).join(', ')} und weitere Teile`;
  if (names.length > 1) return `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}`;
  return names[0] ?? '';
}

export function blockedMessage(rules: Rules, action: 'remove' | 'install', blockers: PartId[]): string {
  const onlyTools = blockers.every((id) => rules.parts.get(id)?.kind === 'tool');
  const verb = action === 'install' ? 'wieder einbauen' : onlyTools ? 'entfernen' : 'ausbauen';
  return `Erst ${describeParts(rules, blockers)} ${verb}.`;
}

export interface Score {
  mistakes: number;
  /** Sum of weighted execution quality. */
  points: number;
  /** Sum of weights of everything the player did. */
  weight: number;
}

export const emptyScore = (): Score => ({ mistakes: 0, points: 0, weight: 0 });

/** 0..100. A little head start so that one early slip does not look dramatic. */
export function accuracy(score: Score): number {
  const head = 8;
  const value = (100 * (head + score.points)) / (head + score.weight + 3 * score.mistakes);
  return Math.max(0, Math.min(100, Math.round(value)));
}
