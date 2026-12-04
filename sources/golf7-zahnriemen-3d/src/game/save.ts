/** Save/resume in localStorage. Every access may fail (private mode, blocked storage, full quota). */
import type { GameMode, PartId, ToolId } from '../core/types';
import type { Rules, Score } from './logic';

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
        const index = rules.tasks.findIndex((t) => t.task.id === data.taskId);
        if (index < 0) return null;
        const task = rules.tasks[index].task;
        let handled = Array.isArray(data.handled) ? data.handled.filter((p) => task.targets.includes(p)) : [];
        if (handled.length >= task.targets.length) handled = [];
        return {
          index,
          data: {
            v: 1,
            mode: data.mode === 'exam' ? 'exam' : 'guide',
            taskId: task.id,
            handled,
            tool: typeof data.tool === 'string' ? data.tool : task.tool,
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
