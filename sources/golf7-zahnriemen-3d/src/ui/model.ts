/** Read-only helpers around the procedure and the current view, plus the German instruction text. */
import { PARTS } from '../core/manifest';
import type { CameraPreset, GameView, PartId, Procedure, Step, Task, ToolDef } from '../core/types';
import { coarsePointer, num } from './dom';

export interface UiOptions {
  /** Overrides the manifest lookup for part names (used by the demo page). */
  partLabel?(id: PartId): string | undefined;
}

export class Model {
  private readonly tools: Map<string, ToolDef>;
  private readonly labels = new Map(PARTS.map((p) => [p.id, p.label]));

  constructor(
    readonly procedure: Procedure,
    private readonly options: UiOptions = {},
  ) {
    this.tools = new Map(procedure.tools.map((t) => [t.id, t]));
  }

  tool(id: string | null | undefined): ToolDef | undefined {
    return id ? this.tools.get(id) : undefined;
  }

  partLabel(id: PartId): string | undefined {
    return this.options.partLabel?.(id) ?? this.labels.get(id);
  }

  step(view: GameView): Step | undefined {
    return this.procedure.steps[view.stepIndex];
  }

  activeTask(view: GameView): Task | undefined {
    const step = this.step(view);
    return step?.tasks.find((t) => t.id === view.activeTaskId);
  }

  phaseTitle(id: string): string {
    return this.procedure.phases.find((p) => p.id === id)?.title ?? '';
  }

  doneCount(step: Step, view: GameView): number {
    return step.tasks.reduce((n, t) => n + (view.done.has(t.id) ? 1 : 0), 0);
  }

  stepDone(index: number, view: GameView): boolean {
    const step = this.procedure.steps[index];
    return index < view.stepIndex || (step.tasks.length > 0 && this.doneCount(step, view) === step.tasks.length);
  }

  /** Per phase: how far the player is, 0..1, and whether the current step is in it. */
  phaseProgress(view: GameView): { id: string; title: string; fraction: number; current: boolean; size: number }[] {
    const currentPhase = this.step(view)?.phase;
    return this.procedure.phases.map((phase) => {
      let total = 0;
      let done = 0;
      this.procedure.steps.forEach((step, index) => {
        if (step.phase !== phase.id) return;
        const weight = Math.max(1, step.tasks.length);
        total += weight;
        done += this.stepDone(index, view) ? weight : this.doneCount(step, view);
      });
      return {
        id: phase.id,
        title: phase.title,
        fraction: total ? done / total : 0,
        current: phase.id === currentPhase,
        size: this.procedure.steps.filter((s) => s.phase === phase.id).length,
      };
    });
  }
}

/** "Knarre" -> "die Knarre" is too error-prone in German, so tool names are always shown after a colon. */
export const CAMERA_PRESETS: { id: CameraPreset; label: string; icon: string }[] = [
  { id: 'overview', label: 'Übersicht', icon: 'M3 15.500v-3l2.500-1 3-4h6l4 4 2.500.800v3.200h-2.500M3 15.500h2.500m4 0h5M7.500 13.500a2 2 0 100 4 2 2 0 000-4zm9 0a2 2 0 100 4 2 2 0 000-4z' },
  { id: 'bay', label: 'Motorraum', icon: 'M3 10l2-5h14l2 5M5 10h14v9H5zM8 14h8M8 16.500h8' },
  { id: 'wheelArch', label: 'Radhaus', icon: 'M3 19v-4a9 9 0 0118 0v4M12 13a4 4 0 100 8 4 4 0 000-8z' },
  { id: 'underside', label: 'Unterboden', icon: 'M3 5h18M6 5v5h12V5M12 21v-7m0 0l-3.500 3.500M12 14l3.500 3.500' },
  { id: 'timing', label: 'Steuertrieb', icon: 'M7 3.500a3.500 3.500 0 100 7 3.500 3.500 0 000-7zM17 3.500a3.500 3.500 0 100 7 3.500 3.500 0 000-7zM12 14a3.500 3.500 0 100 7 3.500 3.500 0 000-7zM3.800 8.500L9 19m11.200-10.500L15 19M7 3.500h10' },
];

export function taskCounter(task: Task, view: GameView): { done: number; total: number } | null {
  const total = task.targets.length;
  if (!total) return null;
  if (view.done.has(task.id)) return { done: total, total };
  if (view.activeTaskId !== task.id) return { done: 0, total };
  return { done: task.targets.filter((t) => view.handled.has(t)).length, total };
}

export interface Instruction {
  /** One sentence: what to do now. */
  text: string;
  /** Name of the next thing to tap, if it is unambiguous. */
  target?: string;
}

/** What the player has to do for the active task. Exam mode gives nothing away. */
export function instruction(model: Model, task: Task, view: GameView): Instruction {
  const tap = coarsePointer() ? 'Tippe auf' : 'Klicke auf';
  const i = task.interaction;
  if (i.type === 'choice') return { text: 'Beantworte die Wissensfrage.' };
  // Nothing on the car to click: the card carries a button for these.
  if (!task.targets.length) {
    if (i.type === 'click') return { text: 'Prüfe den Punkt und bestätige ihn.' };
    return { text: i.type === 'hold' ? 'Starte und halte dann gedrückt.' : 'Starte die Aufgabe.' };
  }
  if (view.mode === 'exam') {
    return { text: 'Wähle das passende Werkzeug und dann das richtige Teil am Auto.' };
  }

  const open = task.targets.filter((t) => !view.handled.has(t));
  const next = task.ordered || i.type === 'route' || open.length === 1 ? open[0] : undefined;
  const target = next ? model.partLabel(next) : undefined;
  const what = target
    ? 'das markierte Teil'
    : open.length > 1
      ? `die markierten Teile (noch ${open.length})`
      : 'das markierte Teil';

  switch (i.type) {
    case 'click':
      return { text: `${tap} ${what}.`, target };
    case 'hold':
      return { text: `${tap} ${what}, dann gedrückt halten.`, target };
    case 'torque':
      return {
        text: `${tap} ${what} und ziehe mit ${num(i.nm, i.nm % 1 ? 1 : 0)} Nm${i.degrees ? ` + ${i.degrees}°` : ''} an.`,
        target,
      };
    case 'angle':
      return { text: `${tap} ${what} und drehe ${i.degrees}° weiter.`, target };
    case 'crank':
      return {
        text: `${tap} ${what} und drehe den Motor ${i.turns === 1 ? 'eine Umdrehung' : `${num(i.turns, i.turns % 1 ? 1 : 0)} Umdrehungen`}.`,
        target,
      };
    case 'tension':
      return { text: `${tap} ${what} und stelle den Zeiger in die Kerbe.`, target };
    case 'route':
      // Timing belt and oil pump belt: the stations are not always wheels.
      return { text: `${tap} die Teile in der richtigen Reihenfolge.`, target };
  }
}
