/**
 * Replays the whole procedure on its own little world model and checks that the job makes sense:
 * valid ids, nothing removed or fitted twice, obstructions respected, new parts where required,
 * the car ends as it started, and the order of the important work is right.
 */
import { describe, expect, it } from 'vitest';
import { PROCEDURE } from '../src/content/procedure';
import { PARTS, TOOL_IDS } from '../src/core/manifest';
import type { EffectId, PartId, Step, Task, TaskAction } from '../src/core/types';
import { createRules, validate } from '../src/game/logic';
import { createSaves } from '../src/game/save';

const parts = new Map(PARTS.map((p) => [p.id, p]));
const blockedBy = PROCEDURE.blockedBy;
const flat = PROCEDURE.steps.flatMap((step) => step.tasks.map((task) => ({ step, task })));
const indexById = new Map(flat.map((f, i) => [f.task.id, i]));

const numbered = (base: string, n: number): PartId[] => Array.from({ length: n }, (_, i) => `${base}${i + 1}`);
const LOCKS = ['timing.crankLock', 'timing.camLock', 'timing.pumpLock'];
const TOOL_PARTS = PARTS.filter((p) => p.kind === 'tool').map((p) => p.id);
const DRAIN_PANS = ['workshop.oilDrainPan', 'workshop.coolantPan'];
const DEFAULTS: Record<EffectId, number> = {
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

interface Snapshot {
  mounted: Set<PartId>;
  fresh: Set<PartId>;
  effects: Record<EffectId, number>;
  lift: Step['lift'];
}

function replay(): { before: Snapshot[]; end: Snapshot; problems: string[] } {
  const mounted = new Set(PARTS.filter((p) => p.initial === 'mounted').map((p) => p.id));
  const fresh = new Set<PartId>();
  const effects = { ...DEFAULTS };
  let lift: Step['lift'] = 'down';
  const problems: string[] = [];
  const before: Snapshot[] = [];
  const snapshot = (): Snapshot => ({ mounted: new Set(mounted), fresh: new Set(fresh), effects: { ...effects }, lift });

  /** Parts that are refitted somewhere; only those can be "missing" when a blocker goes back. */
  const refitted = new Set<PartId>();
  for (const { task } of flat) {
    if (task.each === 'install') task.targets.forEach((t) => refitted.add(t));
    for (const a of task.then ?? []) if (a.do === 'install') refitted.add(a.part);
  }

  const remove = (part: PartId, where: string): void => {
    if (!mounted.has(part)) problems.push(`${where}: ${part} ist schon ausgebaut`);
    const blockers = (blockedBy[part] ?? []).filter((b) => mounted.has(b));
    if (blockers.length) problems.push(`${where}: ${part} ausbauen, aber noch montiert: ${blockers.join(', ')}`);
    mounted.delete(part);
  };
  const install = (part: PartId, condition: 'new' | undefined, where: string): void => {
    if (mounted.has(part)) problems.push(`${where}: ${part} ist schon montiert`);
    const missing = Object.entries(blockedBy)
      .filter(([, blockers]) => blockers.includes(part))
      .map(([p]) => p)
      .filter((p) => refitted.has(p) && parts.get(p)?.initial === 'mounted' && !mounted.has(p));
    if (missing.length) problems.push(`${where}: ${part} montieren, aber vorher fehlt: ${missing.join(', ')}`);
    if (parts.get(part)?.singleUse && condition !== 'new') problems.push(`${where}: Einwegteil ${part} ohne 'new'`);
    if (condition === 'new') fresh.add(part);
    mounted.add(part);
  };
  const act = (action: TaskAction, where: string): void => {
    if (action.do === 'remove') remove(action.part, where);
    else if (action.do === 'install') install(action.part, action.condition, where);
    else if (action.do === 'effect') effects[action.effect] = action.to;
    else {
      if (effects.engineRunning) problems.push(`${where}: Bühne bewegt sich bei laufendem Motor`);
      lift = action.to;
    }
  };

  for (const { step, task } of flat) {
    if (step.lift !== lift) problems.push(`${step.id}: Bühne steht auf ${lift}, der Schritt erwartet ${step.lift}`);
    lift = step.lift;
    before.push(snapshot());
    const it = task.interaction;
    for (const target of task.targets) {
      if (task.each === 'remove') remove(target, task.id);
      else if (task.each === 'install') install(target, task.condition, task.id);
      else if (!mounted.has(target)) {
        problems.push(`${task.id}: arbeitet an ausgebautem Teil ${target}`);
      }
    }
    if (it.type === 'crank') effects.crankAngle = Math.ceil((effects.crankAngle + it.turns * 360 - 1e-6) / 360) * 360;
    if (it.type === 'tension') effects.tensionerPointer = 0;
    if (it.type === 'route' && it.drives) effects[it.drives] = 1;
    for (const action of task.then ?? []) act(action, task.id);
  }
  return { before, end: snapshot(), problems };
}

const run = replay();

const at = (taskId: string): number => {
  const i = indexById.get(taskId);
  if (i === undefined) throw new Error(`unbekannte Aufgabe ${taskId}`);
  return i;
};
/** World as it is when the task begins. */
const when = (taskId: string): Snapshot => run.before[at(taskId)];
const expectOrder = (...ids: string[]): void => {
  for (let i = 1; i < ids.length; i++) {
    expect(at(ids[i - 1]), `${ids[i - 1]} muss vor ${ids[i]} liegen`).toBeLessThan(at(ids[i]));
  }
};
const expectMounted = (taskId: string, ...ids: PartId[]): void => {
  for (const id of ids) expect(when(taskId).mounted.has(id), `${taskId}: ${id} muss montiert sein`).toBe(true);
};
const expectRemoved = (taskId: string, ...ids: PartId[]): void => {
  for (const id of ids) expect(when(taskId).mounted.has(id), `${taskId}: ${id} muss weg sein`).toBe(false);
};
const tasksWhere = (predicate: (task: Task) => boolean): Task[] => flat.map((f) => f.task).filter(predicate);
const removesPart = (task: Task, part: PartId): boolean =>
  (task.each === 'remove' && task.targets.includes(part)) ||
  (task.then ?? []).some((a) => a.do === 'remove' && a.part === part);
const firstRemoval = (part: PartId): string => {
  const task = flat.find((f) => removesPart(f.task, part));
  if (!task) throw new Error(`${part} wird nie ausgebaut`);
  return task.task.id;
};

describe('Aufbau', () => {
  it('führt in 33 Schritten durch acht zusammenhängende Phasen', () => {
    expect(PROCEDURE.steps).toHaveLength(33);
    expect(PROCEDURE.phases).toHaveLength(8);
    const order = PROCEDURE.steps.map((s) => s.phase).filter((p, i, all) => p !== all[i - 1]);
    expect(order).toEqual(PROCEDURE.phases.map((p) => p.id));
  });

  it('hat eindeutige Ids', () => {
    for (const ids of [
      PARTS.map((p) => p.id),
      flat.map((f) => f.task.id),
      PROCEDURE.steps.map((s) => s.id),
      PROCEDURE.tools.map((t) => t.id),
      PROCEDURE.sources.map((s) => s.id),
    ]) {
      expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    }
  });

  it('verwendet nur bekannte Teile, Werkzeuge und Quellen', () => {
    const toolIds: readonly string[] = TOOL_IDS;
    const sources = new Set(PROCEDURE.sources.map((s) => s.id));
    const defined = new Set(PROCEDURE.tools.map((t) => t.id));
    const unknown: string[] = [];
    for (const { step, task } of flat) {
      if (!toolIds.includes(task.tool) || !defined.has(task.tool)) unknown.push(`${task.id}: ${task.tool}`);
      for (const t of task.targets) if (!parts.has(t)) unknown.push(`${task.id}: ${t}`);
      for (const a of task.then ?? []) {
        if ((a.do === 'install' || a.do === 'remove') && !parts.has(a.part)) unknown.push(`${task.id}: ${a.part}`);
      }
      if (new Set(task.targets).size !== task.targets.length) unknown.push(`${task.id}: Ziel doppelt`);
      for (const s of step.sources ?? []) if (!sources.has(s)) unknown.push(`${step.id}: Quelle ${s}`);
    }
    for (const [part, blockers] of Object.entries(blockedBy)) {
      for (const id of [part, ...blockers]) if (!parts.has(id)) unknown.push(`blockedBy: ${id}`);
    }
    expect(unknown).toEqual([]);
  });

  it('beschreibt jedes benutzte Werkzeug mit eigenem Symbol', () => {
    const used = new Set(flat.map((f) => f.task.tool));
    expect(new Set(PROCEDURE.tools.map((t) => t.id))).toEqual(used);
    const icons = PROCEDURE.tools.map((t) => t.icon);
    expect(new Set(icons).size).toBe(icons.length);
    for (const icon of icons) expect(icon.startsWith('M')).toBe(true);
  });

  it('beschränkt den Auftrag auf den Zahnriemensatz und die dafür nötigen Nebenarbeiten', () => {
    const bottom = new Set(flat.flatMap(({ task }) => task.targets).filter(id => id.startsWith('bottom.')));
    expect(bottom).toEqual(new Set(['bottom.timingKit', 'bottom.undertray', ...numbered('bottom.undertrayScrew', 6)]));
    for (const part of ['timing.waterPump', 'timing.crankBolt', 'bottom.oilBelt', 'bottom.oilPump', 'bottom.sump']) {
      expect(tasksWhere(task => removesPart(task, part)), part).toEqual([]);
      expect(run.end.fresh.has(part), part).toBe(false);
    }
    for (const state of [...run.before, run.end]) {
      for (const pan of DRAIN_PANS) expect(state.mounted.has(pan), pan).toBe(false);
      for (const id of ['oilFlow', 'oilPanFill', 'oilBeltProgress', 'coolantFlow', 'coolantPanFill'] as const) {
        expect(state.effects[id], id).toBe(DEFAULTS[id]);
      }
    }
  });

  it('hat 8 bis 10 sinnvolle Wissensfragen', () => {
    const quizzes = tasksWhere((t) => t.interaction.type === 'choice');
    expect(quizzes.length).toBeGreaterThanOrEqual(8);
    expect(quizzes.length).toBeLessThanOrEqual(10);
    for (const task of quizzes) {
      if (task.interaction.type !== 'choice') continue;
      expect(task.interaction.options.length).toBeGreaterThanOrEqual(3);
      expect(task.interaction.options[task.interaction.correct]).toBeTruthy();
      expect(task.interaction.explain.length).toBeGreaterThan(40);
    }
  });
});

describe('Durchlauf', () => {
  it('baut nichts doppelt aus oder ein, beachtet Hindernisse und die Bühnenhöhe', () => {
    expect(run.problems).toEqual([]);
  });

  it('besteht auch die Prüfung der Spiellogik', () => {
    expect(validate(createRules(PROCEDURE, PARTS))).toEqual([]);
  });

  it('steckt die Nockenwelle nur ab, wenn sie wirklich auf OT steht', () => {
    // two crank revolutions are one camshaft revolution
    const locking = flat.map((f, i) => ({ ...f, i })).filter((f) => f.task.targets.includes('timing.camLock') && f.task.each === 'install');
    expect(locking.length).toBeGreaterThanOrEqual(2);
    for (const { task, i } of locking) expect(run.before[i].effects.crankAngle % 720, task.id).toBe(0);
  });

  it('endet im Ausgangszustand', () => {
    const wrong = PARTS
      .filter((p) => run.end.mounted.has(p.id) !== (p.initial === 'mounted'))
      .map((p) => p.id);
    expect(wrong).toEqual([]);
    expect(run.end.lift).toBe('down');
    for (const [effect, value] of Object.entries(run.end.effects)) {
      if (effect === 'crankAngle') expect(value % 720).toBe(0);
      else if (effect === 'auxBeltMark') expect(value).toBe(1);
      else expect(value, effect).toBe(DEFAULTS[effect as EffectId]);
    }
  });

  it('erneuert jedes Einwegteil, das ausgebaut wurde', () => {
    for (const part of PARTS.filter((p) => p.singleUse)) {
      if (!flat.some(({ task }) => removesPart(task, part.id))) continue;
      expect(run.end.mounted.has(part.id), part.id).toBe(true);
      expect(run.end.fresh.has(part.id), part.id).toBe(true);
    }
  });

  it('zieht jede eingesetzte Schraube und Mutter danach auch an', () => {
    const loose: string[] = [];
    flat.forEach(({ task }, i) => {
      if (task.each !== 'install') return;
      for (const part of task.targets) {
        const kind = parts.get(part)?.kind;
        if (kind !== 'bolt' && kind !== 'nut') continue;
        const tightened = flat.slice(i + 1).some(
          (f) => f.task.each === 'use' && f.task.targets.includes(part) && f.task.tool !== 'hand',
        );
        if (!tightened) loose.push(part);
      }
    });
    expect(loose).toEqual([]);
  });

  it('hebt und senkt nur am Bedienpult und am Ende eines Schritts', () => {
    for (const step of PROCEDURE.steps) {
      step.tasks.forEach((task, i) => {
        if (!(task.then ?? []).some((a) => a.do === 'lift')) return;
        expect(task.targets, task.id).toEqual(['workshop.liftButton']);
        expect(i, `${task.id} muss die letzte Aufgabe sein`).toBe(step.tasks.length - 1);
      });
    }
  });

  it('löst und zieht die Radschrauben mit dem Rad am Boden', () => {
    expect(when('wheelLoosen.bolts').lift).toBe('down');
    expect(when('bayOn.wheel').lift).toBe('down');
    expectMounted('bayOn.wheel', 'car.wheelFR');
    expectOrder('wheelLoosen.bolts', 'wheelLoosen.lift', 'wheelOff.bolts', 'wheelOn.bolts', 'wheelOn.lift', 'bayOn.wheel');
  });
});

describe('Zugang und Steuertrieb', () => {
  it('stützt den Motor vor dem Lösen des Lagers und bis zur vollständigen Montage ab', () => {
    flat.forEach(({ task }, i) => {
      const mounted = run.before[i].mounted;
      if ([...numbered('timing.mountBolt', 5), ...numbered('timing.bracketBolt', 3)].some(id => !mounted.has(id))) {
        expect(mounted.has('timing.supportBridge'), task.id).toBe(true);
      }
    });
    expectOrder('undertrayOff.cover', 'room.tankPlug', 'room.tank', 'room.filter', 'mountOff.bridge',
      'mountOff.tension', 'mountOff.mountBolts', 'mountOff.mount', 'sensors.cover',
      'mountOff.bracketBolts', 'mountOff.bracket', 'auxBelt.mark');
    expectOrder('mountOn.bracket', 'mountOn.bracketBolts', 'mountOn.bracketStage1',
      'mountOn.bracketStage2', 'mountOn.bracketStage3', 'bayOn.cover', 'mountOn.mount',
      'mountOn.bolts', 'mountOn.tighten', 'mountOn.bridge', 'topOn.filter', 'topOn.tank', 'topOn.tankPlug');
  });

  it('markiert den Nebenriemen und legt ihn mit derselben Laufrichtung wieder auf', () => {
    expectOrder('auxBelt.mark', 'auxBelt.swing', 'auxBelt.pin', 'auxBelt.off', 'damper.hold', 'damper.bolts',
      'damper.off', 'damper.auxBolts', 'damper.auxBracket', 'damper.cover', 'tdc.turn');
    expect(firstRemoval('timing.auxBelt')).toBe('auxBelt.off');
    expect(when('auxBelt.mark').effects.auxBeltMark).toBe(0);
    for (const id of ['auxBelt.off', 'auxOn.belt']) {
      expectMounted(id, 'timing.auxLockPin');
      expect(when(id).effects.auxBeltMark).toBe(1);
    }
    expectOrder('coversDamper.cover', 'coversDamper.auxBracket', 'coversDamper.auxTorque',
      'coversDamper.damper', 'coversDamper.torque', 'auxOn.belt', 'auxOn.pin', 'auxOn.release', 'mountOn.bracket');
    expect(run.end.fresh.has('timing.auxBelt')).toBe(false);
  });

  it('entspannt bei arretierter Kurbelwelle und steckt die beiden Naben nach der Riemenabnahme ab', () => {
    expectOrder('tdc.turn', 'tdc.crankLock', 'relax.nut', 'relax.back', 'relax.pin', 'relax.stop',
      'beltOff.camHold', 'beltOff.camBolt', 'beltOff.belt', 'sprockets.camLock', 'sprockets.fixScrew',
      'sprockets.fixNew', 'sprockets.hppHold', 'sprockets.hppNut', 'sprockets.align', 'sprockets.pumpLock',
      'beltOff.pin', 'beltOff.tensioner', 'rollers.torque', 'rollers.pin', 'beltOn.locks');
    expectMounted('beltOff.belt', 'timing.crankLock', 'timing.tensionerPin');
    expectRemoved('beltOff.belt', 'timing.camLock', 'timing.pumpLock', 'timing.mountBracket',
      'timing.upperCover', 'timing.lowerCover', 'timing.damper');
    expectMounted('beltOff.tensioner', ...LOCKS);
  });

  it('legt den Riemen bei festgesetzten Naben auf und prüft das Spiel der Räder', () => {
    const route = flat[at('beltOn.route')].task;
    expect(route.interaction).toEqual({ type: 'route', drives: 'timingBeltProgress' });
    expect(route.targets).toEqual(['timing.crankSprocket', 'timing.tensioner', 'timing.camSprocket',
      'timing.upperIdler', 'timing.hppSprocket', 'timing.waterPump']);
    expectOrder('beltOn.locks', 'beltOn.stops', 'beltOn.route', 'beltOn.cam', 'beltOn.slot', 'beltOn.mark',
      'tension.pin', 'tension.set', 'tension.torque', 'preTorque.camHold', 'preTorque.cam', 'preTorque.hpp');
    expectMounted('beltOn.route', ...LOCKS, 'timing.waterPump', 'timing.tensionerPin', 'timing.lowerIdler');
    expectRemoved('beltOn.route', 'timing.belt');
    expect(when('beltOn.route').effects.sprocketAdjustment).toBe(1);
    expect(when('beltOn.slot').effects.sprocketAdjustment).toBe(0);
    for (const id of ['timing.belt', 'timing.camFixScrew', 'timing.upperIdler', 'timing.lowerIdler', 'timing.tensioner']) {
      expect(when('beltOn.cam').fresh.has(id), id).toBe(true);
    }
  });

  it('dreht den Motor ausschließlich mit Riemen und freien Wellen', () => {
    const cranks = tasksWhere(t => t.interaction.type === 'crank');
    expect(cranks.map(t => t.id)).toEqual(['tdc.turn', 'turnCheck.turn', 'repeatCheck.turn', 'finalCheck.turn']);
    for (const task of cranks) {
      expect(task.interaction).toMatchObject({ turns: task.id === 'tdc.turn' ? 1.5 : 2 });
      expectMounted(task.id, 'timing.belt', 'timing.crankSprocket');
      expectRemoved(task.id, ...LOCKS, 'timing.tensionerPin');
    }
  });

  it('prüft dreimal und hält beim Endanzug jeweils am zugehörigen Rad gegen', () => {
    for (const id of ['turnCheck', 'repeatCheck', 'finalCheck']) {
      expectOrder(id + '.turn', id + '.crank', id + '.cam', id + '.pump', id + '.pointer');
      expectMounted(id + '.pointer', 'timing.crankLock', 'timing.camLock');
      expectRemoved(id + '.pointer', 'timing.pumpLock');
      expect(when(id + '.turn').effects.tensionerPointer).toBe(0);
    }
    expectOrder('preTorque.hpp', 'turnCheck.unlock', 'turnCheck.turn', 'turnCheck.pointer', 'repeatCheck.unlock',
      'repeatCheck.turn', 'repeatCheck.pointer', 'finalTorque.unlock', 'finalTorque.camHold', 'finalTorque.cam',
      'finalTorque.hppHold', 'finalTorque.hpp', 'finalTorque.crank', 'finalCheck.turn', 'finalCheck.pointer',
      'finalCheck.unlock', 'finalTorque.fix', 'finalCheck.count', 'coversDamper.cover');
    for (const id of ['finalTorque.cam', 'finalTorque.hpp']) {
      expectRemoved(id, 'timing.camLock', 'timing.pumpLock');
      expectMounted(id, 'timing.crankLock');
    }
    expectRemoved('finalTorque.fix', ...LOCKS);
  });

  it('zieht die Motorstütze in drei geordneten Durchgängen und das Rad über Kreuz an', () => {
    const stages = [{ type: 'torque', nm: 7 }, { type: 'torque', nm: 40 }, { type: 'angle', degrees: 180 }];
    stages.forEach((interaction, i) => {
      const stage = flat[at('mountOn.bracketStage' + (i + 1))].task;
      expect(stage.ordered).toBe(true);
      expect(stage.targets).toEqual(numbered('timing.bracketBolt', 3));
      expect(stage.interaction).toEqual(interaction);
    });
    expectOrder('undertrayOn.cover', 'wheelOn.liner', 'wheelOn.wheel', 'wheelOn.bolts', 'wheelOn.snug',
      'wheelOn.lift', 'bayOn.wheel');
    for (const id of ['wheelOn.snug', 'bayOn.wheel']) {
      expect(flat[at(id)].task.ordered).toBe(true);
      expect(flat[at(id)].task.targets).toEqual([1, 3, 5, 2, 4].map(n => 'car.wheelBolt' + n));
    }
  });
});

describe('Spielstände', () => {
  const rules = createRules(PROCEDURE, PARTS);
  const load = (taskId: string, handled: string[]) => createSaves(rules, () => ({
    getItem: () => JSON.stringify({ v: 1, taskId, handled, tool: 'funnel', mode: 'guide', elapsed: 125 }),
    setItem() {}, removeItem() {},
  })).load();

  it('nimmt alte Spielstände an einem gültigen Schritt mit passendem Werkzeug wieder auf', () => {
    const loaded = load('oilPumpOff.belt', ['bottom.oilBelt']);
    expect(loaded?.index).toBe(at('rollers.upper'));
    expect(loaded?.data).toMatchObject({ taskId: 'rollers.upper', handled: [], elapsed: 125, tool: 'hand' });
    expect(load('unknown.part', [])).toBeNull();
  });

  it('übernimmt beim Auflegen nur eine lückenlose Folge bereits bearbeiteter Räder', () => {
    const route = flat[at('beltOn.route')].task.targets;
    expect(load('beltOn.route', [route[0], route[2], route[4]])?.data.handled).toEqual(route.slice(0, 1));
    expect(load('beltOn.route', route.slice(0, 4))?.data.handled).toEqual(route.slice(0, 4));
    expect(load('beltOn.route', route)?.data.handled).toEqual([]);
  });
});

describe('Motorstart und Abschluss', () => {
  it('startet den Motor genau einmal und mit geschlossenen Abdeckungen und ohne Werkzeug', () => {
    const starts = tasksWhere((t) => (t.then ?? []).some((a) => a.do === 'effect' && a.effect === 'engineRunning' && a.to > 0));
    expect(starts.map((t) => t.id)).toEqual(['firstStart.start']);
    expectRemoved('firstStart.start', ...TOOL_PARTS, ...DRAIN_PANS);
    expectMounted(
      'firstStart.start',
      'car.batteryClamp',
      'car.coolantCap',
      'car.coolantHose',
      'car.wheelFR',
      'timing.oilFillCap',
      'timing.belt',
      'timing.auxBelt',
      'timing.engineMount',
      'timing.upperCover',
      'timing.lowerCover',
      'bottom.drainPlug',
      'bottom.filterCap',
      'bottom.sump',
    );
    expect(when('firstStart.start').lift).toBe('down');
    expectOrder('finalCheck.unlock', 'bayOn.wheel', 'firstStart.sweep', 'firstStart.start', 'firstStart.run',
      'firstStart.stop', 'handover.engineCover', 'handover.fender', 'handover.hood', 'handover.document');
    expect(when('firstStart.run').effects.engineRunning).toBe(1);
    expect(when('handover.engineCover').effects.engineRunning).toBe(0);
  });

  it('entfernt alle Werkzeuge, Wannen und Schoner wieder', () => {
    for (const id of [...TOOL_PARTS, ...DRAIN_PANS, 'workshop.fenderCover', 'bottom.benchSump', 'bottom.benchFlange']) {
      expect(run.end.mounted.has(id), id).toBe(false);
    }
  });
});
