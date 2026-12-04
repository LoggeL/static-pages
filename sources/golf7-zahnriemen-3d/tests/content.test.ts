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

const parts = new Map(PARTS.map((p) => [p.id, p]));
const blockedBy = PROCEDURE.blockedBy;
const flat = PROCEDURE.steps.flatMap((step) => step.tasks.map((task) => ({ step, task })));
const indexById = new Map(flat.map((f, i) => [f.task.id, i]));

const numbered = (base: string, n: number): PartId[] => Array.from({ length: n }, (_, i) => `${base}${i + 1}`);
const LOCKS = ['timing.crankLock', 'timing.camLock', 'timing.pumpLock'];
const TOOL_PARTS = PARTS.filter((p) => p.kind === 'tool').map((p) => p.id);
const DRAIN_PANS = ['workshop.oilDrainPan', 'workshop.coolantPan'];
/** Old sealant that is scraped off and of course never comes back. */
const GONE_FOR_GOOD = new Set(['bottom.residueBlock', 'bottom.residueSump']);
/** 'use' tasks that deliberately point at a part that is currently off (shown as a preview). */
const USE_WHILE_REMOVED = new Set(['oilPumpOn.route', 'fillOil.pour']);

const DEFAULTS: Record<EffectId, number> = {
  crankAngle: 0,
  engineRunning: 0,
  tensionerPointer: 0,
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
      else if (!mounted.has(target) && !USE_WHILE_REMOVED.has(task.id)) {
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
  it('hat 30 bis 50 Schritte in zusammenhängenden Phasen', () => {
    expect(PROCEDURE.steps.length).toBeGreaterThanOrEqual(30);
    expect(PROCEDURE.steps.length).toBeLessThanOrEqual(50);
    const order = PROCEDURE.steps.map((s) => s.phase).filter((p, i, all) => p !== all[i - 1]);
    expect(order).toEqual(PROCEDURE.phases.map((p) => p.id));
  });

  it('hat eindeutige Ids', () => {
    for (const ids of [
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
    for (const tool of used) expect(PROCEDURE.tools.map((t) => t.id)).toContain(tool);
    const icons = PROCEDURE.tools.map((t) => t.icon);
    expect(new Set(icons).size).toBe(icons.length);
    for (const icon of icons) expect(icon.startsWith('M')).toBe(true);
  });

  it('benutzt jedes Teil des Manifests', () => {
    const used = new Set<PartId>();
    for (const { task } of flat) {
      task.targets.forEach((t) => used.add(t));
      for (const a of task.then ?? []) if (a.do === 'install' || a.do === 'remove') used.add(a.part);
    }
    expect(PARTS.map((p) => p.id).filter((id) => !used.has(id))).toEqual([]);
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
    const wrong = PARTS.filter((p) => !GONE_FOR_GOOD.has(p.id))
      .filter((p) => run.end.mounted.has(p.id) !== (p.initial === 'mounted'))
      .map((p) => p.id);
    expect(wrong).toEqual([]);
    for (const id of GONE_FOR_GOOD) expect(run.end.mounted.has(id)).toBe(false);
    expect(run.end.lift).toBe('down');
    for (const [effect, value] of Object.entries(run.end.effects)) {
      if (effect === 'crankAngle') expect(value % 360).toBe(0);
      else expect(value, effect).toBe(DEFAULTS[effect as EffectId]);
    }
  });

  it('erneuert jedes Einwegteil, das ausgebaut wurde', () => {
    for (const part of PARTS.filter((p) => p.singleUse)) {
      firstRemoval(part.id);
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

  it('lässt das Auto nie auf eine Auffangwanne herunter', () => {
    flat.forEach(({ task }, i) => {
      if (!(task.then ?? []).some((a) => a.do === 'lift' && a.to === 'down')) return;
      for (const pan of DRAIN_PANS) expect(run.before[i].mounted.has(pan), `${task.id}: ${pan}`).toBe(false);
    });
    expectMounted('waterPump.off', 'workshop.coolantPan');
    expectMounted('sumpOff.sump', 'workshop.oilDrainPan');
    expectMounted('oilDrain.plug', 'workshop.oilDrainPan');
  });

  it('löst und zieht die Radschrauben mit dem Rad am Boden', () => {
    expect(when('wheelLoosen.bolts').lift).toBe('down');
    expect(when('bayOn.wheel').lift).toBe('down');
    expectMounted('bayOn.wheel', 'car.wheelFR');
    expectOrder('wheelLoosen.bolts', 'wheelLoosen.lift', 'wheelOff.bolts', 'wheelOn.bolts', 'wheelOn.lift', 'bayOn.wheel');
  });
});

describe('Reihenfolge Steuertrieb', () => {
  it('steckt alles ab, bevor am Trieb etwas gelöst wird', () => {
    for (const id of ['sprockets.fixScrew', 'sprockets.camBolt', 'sprockets.hppNut', 'relax.nut', 'beltOff.belt']) {
      expectMounted(id, ...LOCKS);
    }
  });

  it('fängt den Motor ab, solange Lager oder Ölwanne fehlen', () => {
    flat.forEach(({ task }, i) => {
      const s = run.before[i];
      const hanging =
        numbered('timing.mountBolt', 5).some((b) => !s.mounted.has(b)) || !s.mounted.has('bottom.sump');
      if (hanging) expect(s.mounted.has('timing.supportBridge'), task.id).toBe(true);
    });
    expectOrder('mountOff.bridge', 'mountOff.mountBolts', 'mountOff.mount', 'mountOff.bracket', 'beltOff.belt');
    expectOrder('mountOn.rail', 'mountOn.side', 'mountOn.toBracket', 'mountOn.bridge');
  });

  it('nimmt den Riemen erst bei entspanntem Spanner, gelösten Rädern und ohne Motorstütze ab', () => {
    expectOrder('sprockets.camBolt', 'relax.back', 'relax.pin', 'beltOff.belt');
    expectOrder('sprockets.hppNut', 'relax.back');
    expectMounted('beltOff.belt', 'timing.tensionerPin');
    expectRemoved('beltOff.belt', 'timing.mountBracket', 'timing.upperCover', 'timing.lowerCover', 'timing.damper');
  });

  it('wechselt die Wasserpumpe erst nach abgelassenem Kühlmittel', () => {
    expectOrder('coolantDrain.flow', 'room.tank');
    expectOrder('coolantDrain.flow', 'beltOff.belt', 'waterPump.off', 'waterPump.on', 'waterPump.torque');
    expectOrder('waterPump.torque', 'wheelOn.hose', 'fillCoolant.suck');
    expectOrder('waterPump.torque', 'crankSprocketOff.lock');
  });

  it('dreht den Motor nur mit Riemen und ohne Werkzeuge im Trieb', () => {
    const cranks = tasksWhere((t) => t.interaction.type === 'crank');
    expect(cranks.length).toBe(3);
    for (const task of cranks) {
      expectMounted(task.id, 'timing.belt', 'timing.crankSprocket');
      expectRemoved(task.id, ...LOCKS, 'timing.tensionerPin', 'bottom.guideSleeve');
    }
  });

  it('legt den neuen Riemen erst auf, wenn Pumpe, Ölseite und Kurbelwellenrad fertig sind', () => {
    expectMounted(
      'beltOn.route',
      ...LOCKS,
      'bottom.sump',
      'bottom.frontFlange',
      'bottom.oilPump',
      'bottom.oilBelt',
      'bottom.drainPlug',
      'timing.crankSprocket',
      'timing.crankBolt',
      'timing.waterPump',
      'timing.upperIdler',
      'timing.lowerIdler',
      'timing.tensioner',
      'timing.tensionerNut',
      'timing.tensionerPin',
    );
    for (const id of ['timing.waterPump', 'timing.crankBolt', 'bottom.frontFlange', 'bottom.sump']) {
      expect(when('beltOn.route').fresh.has(id) || id === 'bottom.sump', id).toBe(true);
    }
    expectOrder(
      'waterPump.torque',
      'oilPumpOn.torque',
      'flangeOn.torque',
      'sumpTorque.stage3',
      'crankSprocketOn.torque',
      'crankSprocketOn.lock',
      'rollers.torque',
      'beltOn.route',
      'beltOn.mark',
    );
  });

  it('spannt, zieht vor, dreht, prüft, zieht fest und prüft noch einmal', () => {
    expectOrder(
      'beltOn.route',
      'tension.pin',
      'tension.set',
      'tension.torque',
      'preTorque.cam',
      'preTorque.hpp',
      'turnCheck.unlock',
      'turnCheck.turn',
      'turnCheck.crank',
      'turnCheck.cam',
      'turnCheck.pump',
      'finalTorque.unlock',
      'finalTorque.cam',
      'finalTorque.hpp',
      'finalTorque.fix',
      'finalCheck.turn',
      'finalCheck.lock',
      'finalCheck.unlock',
      'mountOn.bracket',
      'mountOn.mount',
      'coversDamper.cover',
      'coversDamper.damper',
      'auxOn.belt',
    );
    // the locking pins never serve as counter-holders
    for (const id of ['finalTorque.cam', 'finalTorque.hpp']) expectRemoved(id, ...LOCKS);
    expect(when('turnCheck.turn').effects.tensionerPointer).toBe(0);
  });
});

describe('Reihenfolge Ölseite', () => {
  it('lässt das Öl ab, bevor die Wanne kommt', () => {
    expectOrder('oilDrain.plug', 'oilDrain.flow', 'sumpOff.gearbox', 'sumpOff.bolts', 'sumpOff.sump', 'sumpOff.baffle');
  });

  it('baut in der richtigen Reihenfolge aus', () => {
    expectOrder(
      'beltOff.belt',
      'crankSprocketOff.lock',
      'crankSprocketOff.bolt',
      'sumpOff.sump',
      'flangeOff.flange',
      'oilPumpOff.pump',
      'oilPumpOff.belt',
      'clean.block',
      'oilPumpOn.route',
    );
    // 3359 and T10492 stay in while the oil side is open
    for (const id of ['crankSprocketOff.bolt', 'sumpOff.sump', 'oilPumpOn.route', 'crankSprocketOn.torque']) {
      expectMounted(id, 'timing.camLock', 'timing.pumpLock');
    }
  });

  it('baut Riemen und Pumpe, dann Flansch, dann Wanne ein', () => {
    expectOrder(
      'oilPumpOn.seals',
      'oilPumpOn.route',
      'oilPumpOn.torque',
      'flangeOn.sleeve',
      'flangeOn.bead',
      'flangeOn.take',
      'flangeOn.flange',
      'flangeOn.sleeveOff',
      'flangeOn.torque',
      'sumpOn.baffle',
      'sumpOn.bead',
      'sumpOn.sump',
      'sumpOn.gearbox',
      'sumpTorque.stage1',
      'sumpTorque.stage2',
      'sumpTorque.stage3',
      'sumpFinish.drain',
      'sumpFinish.cure',
      'crankSprocketOn.sprocket',
      'crankSprocketOn.torque',
      'crankSprocketOn.lock',
    );
    expectOrder('clean.block', 'flangeOn.bead');
    expectOrder('clean.sump', 'sumpOn.bead');
    expectMounted('flangeOn.flange', 'bottom.guideSleeve');
    expect(when('flangeOn.take').effects.flangeBead).toBe(1);
    expect(when('sumpOn.sump').effects.sealantBead).toBe(1);
    expectRemoved('sumpOn.sump', 'bottom.benchSump', 'bottom.residueSump', 'bottom.residueBlock');
    expectRemoved('crankSprocketOn.sprocket', 'bottom.guideSleeve');
  });

  it('zieht die Wanne in Stufen und in Schraubenreihenfolge an', () => {
    const sump = numbered('bottom.sumpBolt', 18);
    for (const [id, nm] of [
      ['sumpTorque.stage1', 5],
      ['sumpTorque.stage3', 13],
    ] as const) {
      const task = flat[at(id)].task;
      expect(task.ordered).toBe(true);
      expect(task.targets).toEqual(sump);
      expect(task.interaction).toEqual({ type: 'torque', nm });
    }
    expect(flat[at('sumpTorque.stage2')].task.interaction).toEqual({ type: 'torque', nm: 40 });
  });

  it('füllt Öl erst nach der Aushärtezeit ein', () => {
    expectOrder('sumpTorque.stage3', 'sumpFinish.cure', 'fillOil.pour', 'firstStart.start');
    expectOrder('sumpFinish.drainTorque', 'fillOil.pour');
    expectOrder('oilFilter.capTorque', 'fillOil.pour');
    expectMounted('fillOil.pour', 'bottom.sump', 'bottom.drainPlug', 'bottom.filterCap', 'bottom.filterElement');
  });
});

describe('Motorstart und Abschluss', () => {
  it('startet den Motor genau einmal und nur fertig, befüllt und ohne Werkzeug', () => {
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
    expectOrder('finalCheck.unlock', 'fillCoolant.suck', 'fillOil.pour', 'firstStart.start', 'firstStart.stop');
    expectOrder('bayOn.wheel', 'firstStart.start');
    expectOrder('firstStart.stop', 'leakCheck.look', 'leakCheck.undertray', 'handover.drive', 'handover.document');
  });

  it('entfernt alle Werkzeuge, Wannen und Schoner wieder', () => {
    for (const id of [...TOOL_PARTS, ...DRAIN_PANS, 'workshop.fenderCover', 'bottom.benchSump', 'bottom.benchFlange']) {
      expect(run.end.mounted.has(id), id).toBe(false);
    }
  });
});
