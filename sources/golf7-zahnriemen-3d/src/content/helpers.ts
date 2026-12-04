/** Small builders that keep the step files readable. No logic, only data shapes. */
import type { KnownToolId } from '../core/manifest';
import type { EffectId, Interaction, PartId, Task, TaskAction } from '../core/types';

/** Appended to every value that is not confirmed by a VW document. */
export const CHECK = 'Richtwert – im Reparaturleitfaden prüfen';

/** Spec rows that say where the torque values of a step come from. None of these is the Golf manual. */
export const FROM_SKODA = { label: 'Herkunft der Werte', value: 'Škoda-Leitfaden zum gleichen Motor, nicht der Golf-Leitfaden' };
export const FROM_MAKERS = { label: 'Herkunft der Werte', value: 'Teile- und Werkzeughersteller, kein VW-Dokument – vor echter Arbeit prüfen' };

/** `numbered('bottom.sumpBolt', 3)` -> sumpBolt1, sumpBolt2, sumpBolt3 */
export const numbered = (base: string, count: number): PartId[] =>
  Array.from({ length: count }, (_, i) => `${base}${i + 1}`);

export interface Extra {
  then?: TaskAction[];
  hint?: string;
  interaction?: Interaction;
  ordered?: boolean;
}

const list = (targets: PartId | PartId[]): PartId[] => (Array.isArray(targets) ? targets : [targets]);

function task(
  each: Task['each'],
  id: string,
  label: string,
  tool: KnownToolId,
  targets: PartId | PartId[],
  extra: Extra,
): Task {
  const { interaction = { type: 'click' }, then, hint, ordered } = extra;
  return {
    id,
    label,
    tool,
    targets: list(targets),
    each,
    interaction,
    ...(then ? { then } : {}),
    ...(hint ? { hint } : {}),
    ...(ordered ? { ordered } : {}),
  };
}

export const remove = (id: string, label: string, tool: KnownToolId, targets: PartId | PartId[], extra: Extra = {}): Task =>
  task('remove', id, label, tool, targets, extra);

/** Refit (or set in place) a part that is used again. */
export const install = (id: string, label: string, tool: KnownToolId, targets: PartId | PartId[], extra: Extra = {}): Task =>
  task('install', id, label, tool, targets, extra);

/** Fit a new part in place of the old one. */
export const fitNew = (id: string, label: string, tool: KnownToolId, targets: PartId | PartId[], extra: Extra = {}): Task => ({
  ...task('install', id, label, tool, targets, extra),
  condition: 'new',
});

/** Work on a part without changing whether it is fitted. */
export const use = (id: string, label: string, tool: KnownToolId, targets: PartId | PartId[], extra: Extra = {}): Task =>
  task('use', id, label, tool, targets, extra);

/** Tighten with the torque wrench, optionally followed by an angle. */
export const torque = (
  id: string,
  label: string,
  targets: PartId | PartId[],
  nm: number,
  degrees?: number,
  extra: Extra = {},
): Task =>
  use(id, label, 'torqueWrench', targets, {
    ...extra,
    interaction: degrees === undefined ? { type: 'torque', nm } : { type: 'torque', nm, degrees },
  });

/** A point the player has to acknowledge; nothing to click on the car. */
export const confirm = (id: string, label: string, tool: KnownToolId = 'hand', extra: Extra = {}): Task =>
  use(id, label, tool, [], extra);

/** Waiting shown as a time-lapse. */
export const wait = (id: string, label: string, seconds: number, holdLabel: string, extra: Extra = {}): Task =>
  use(id, label, 'hand', [], { ...extra, interaction: { type: 'hold', seconds, label: holdLabel } });

export const quiz = (
  id: string,
  label: string,
  question: string,
  options: string[],
  correct: number,
  explain: string,
): Task => use(id, label, 'hand', [], { interaction: { type: 'choice', question, options, correct, explain } });

export const fx = (effect: EffectId, to: number, seconds?: number): TaskAction =>
  seconds === undefined ? { do: 'effect', effect, to } : { do: 'effect', effect, to, seconds };

export const put = (part: PartId, condition?: 'new'): TaskAction =>
  condition ? { do: 'install', part, condition } : { do: 'install', part };

/** Raise or lower the car on the control panel of the lift. */
export const liftTo = (id: string, label: string, to: 'down' | 'mid' | 'up', hint?: string): Task =>
  use(id, label, 'hand', 'workshop.liftButton', { then: [{ do: 'lift', to }], hint });
