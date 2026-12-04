/** German wording and the tool -> sound mapping. */
import type { PartDef, SoundId, Task, ToolId } from '../core/types';

export const num = (value: number): string => value.toLocaleString('de-DE', { maximumFractionDigits: 1 });

/** What tapping a target of this task does, for the hover tooltip. */
export function verbFor(task: Task): string {
  const it = task.interaction;
  switch (it.type) {
    case 'click':
      return task.each === 'remove' ? 'Ausbauen' : task.each === 'install' ? 'Einbauen' : 'Antippen';
    case 'hold':
      return it.label;
    case 'torque':
      return `Anziehen: ${num(it.nm)} Nm${it.degrees ? ` + ${num(it.degrees)}°` : ''}`;
    case 'angle':
      return `${num(it.degrees)}° weiterdrehen`;
    case 'crank':
      return 'Motor durchdrehen';
    case 'tension':
      return 'Spanner einstellen';
    case 'route':
      return 'Riemen führen';
    case 'choice':
      return 'Wissensfrage';
  }
}

export function partDetail(def: PartDef | undefined, fresh: boolean, preview: boolean): string | undefined {
  if (preview) return 'Hier wird montiert';
  if (fresh) return 'Neu';
  if (def?.singleUse) return 'Einwegteil – wird erneuert';
  return undefined;
}

export function toolSound(tool: ToolId): SoundId {
  if (tool === 'impact') return 'impact';
  if (tool === 'torqueWrench') return 'torqueClick';
  if (tool === 'sealantGun' || tool === 'funnel') return 'pour';
  if (['ratchet', 'torx', 'xzn', 'allen', 'spanner', 'crankSocket', 'tensionerKey', 'counterHold'].includes(tool)) return 'ratchet';
  return 'click';
}

export const TEXT = {
  handled: 'Das ist schon erledigt.',
  wrongOrder: 'Falsche Reihenfolge.',
  nextInOrder: (label: string) => `Reihenfolge beachten – als Nächstes: ${label}.`,
  wrongTool: 'Falsches Werkzeug.',
  needTool: (name: string) => `Dafür brauchst du: ${name}.`,
  notYet: 'Das ist noch nicht dran.',
  notYetNow: (task: string) => `Noch nicht. Jetzt: ${task}`,
  wrongPart: 'Das ist nicht das richtige Teil.',
  unrelated: (label: string) => `${label} – gerade nicht dran.`,
  skipped: 'Übersprungen – zählt als Fehler.',
  noAid: 'Im Prüfungsmodus gibt es keine Zielhilfe.',
  stepDone: (n: number, title: string) => `Schritt ${n} geschafft: ${title}`,
  lift: { down: 'Die Hebebühne fährt runter.', mid: 'Die Hebebühne fährt auf Arbeitshöhe.', up: 'Die Hebebühne fährt hoch.' },
  underside: 'Von unten siehst du erst etwas, wenn die Bühne oben ist.',
  hoodClosed: 'Die Motorhaube ist noch zu.',
  xrayOn: 'Röntgenblick an.',
  xrayOff: 'Röntgenblick aus.',
  resumed: 'Spielstand geladen.',
  noSave: 'Kein Spielstand gefunden – es geht von vorn los.',
};
