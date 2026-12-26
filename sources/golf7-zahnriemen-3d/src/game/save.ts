/** Save/resume in localStorage. Every access may fail (private mode, blocked storage, full quota). */
import type { GameMode, PartId, ToolId } from '../core/types';
import { isOrdered, type Rules, type Score } from './logic';

export interface SaveData {
  v: 1;
  mode: GameMode;
  taskId: string;
  handled: PartId[];
  tool: ToolId;
  score: Score;
  elapsed: number;
  xray: boolean;
}

export interface LoadedSave {
  data: SaveData;
  /** Index of the saved task in the current procedure. */
  index: number;
}

export type StorageGetter = () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;

export function createSaves(rules: Rules, storage: StorageGetter = () => globalThis.localStorage) {
  // different procedures (the development fixture) must not overwrite each other
  const key = `golf7-zr.save.${rules.procedure.steps[0]?.id ?? 'x'}`;

  const read = (k: string): string | null => {
    try {
      return storage()?.getItem(k) ?? null;
    } catch {
      return null;
    }
  };
  const put = (k: string, value: string | null): void => {
    try {
      if (value === null) storage()?.removeItem(k);
      else storage()?.setItem(k, value);
    } catch {
      /* storage unavailable: the game simply does not remember */
    }
  };
  const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0);

  return {
    load(): LoadedSave | null {
      const raw = read(key);
      if (!raw) return null;
      try {
        const data = JSON.parse(raw) as Partial<SaveData>;
        if (data.v !== 1) return null;
        if (typeof data.taskId !== 'string') return null;
        let index = rules.tasks.findIndex((t) => t.task.id === data.taskId);
        const relocate = index < 0;
        if (relocate) {
          const step = rules.procedure.resumeSteps?.[data.taskId.split('.')[0]];
          index = rules.tasks.findIndex(t => t.step.id === step);
          if (index < 0) return null;
        }
        const task = rules.tasks[index].task;
        const done = !relocate && Array.isArray(data.handled) ? new Set(data.handled) : new Set<PartId>();
        // An older route may have had a different number or order of pulleys.
        const firstGap = task.targets.findIndex(id => !done.has(id));
        let handled = isOrdered(task)
          ? task.targets.slice(0, Math.max(firstGap, 0))
          : task.targets.filter(id => done.has(id));
        if (handled.length >= task.targets.length) handled = [];
        return {
          index,
          data: {
            v: 1,
            mode: data.mode === 'exam' ? 'exam' : 'guide',
            taskId: task.id,
            handled,
            tool: !relocate && data.tool && rules.procedure.tools.some(tool => tool.id === data.tool)
              ? data.tool
              : data.mode === 'exam' ? 'hand' : task.tool,
            score: {
              mistakes: num(data.score?.mistakes),
              points: num(data.score?.points),
              weight: num(data.score?.weight),
            },
            elapsed: num(data.elapsed),
            xray: data.xray === true,
          },
        };
      } catch {
        return null;
      }
    },
    write(data: SaveData): void {
      put(key, JSON.stringify(data));
    },
    clear(): void {
      put(key, null);
    },
  };
}

export type Saves = ReturnType<typeof createSaves>;
