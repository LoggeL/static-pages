import { accessOnly } from './catalog';
import type { LiftPos } from '../game/logic';
import type { FreeInfo } from './parts';
import { DEFAULT_FINISH, normalizeFinish, type Finish } from './finishOptions';

export type Catalog = ReadonlyMap<string, FreeInfo>;
export interface GarageState {
  removed: ReadonlySet<string>;
  lift: LiftPos;
  finish: Finish;
  angle: number;
}
export const WHEEL = /^car\.wheel[FR][LR]$/;
export const DOOR = /^car\.door[FR][LR]$/;
export const MOUNT = /^timing\.(mountBolt\d|bracketBolt\d|engineMount|mountBracket)$/;
const SAVE = 'golf7.schrauberbox.v1';
const HISTORY_LIMIT = 90;

export function stock(): GarageState {
  return { removed: new Set(), lift: 'down', finish: { ...DEFAULT_FINISH }, angle: 0 };
}

export function bareHub(ids: ReadonlySet<string>): boolean {
  for (const id of ids) if (WHEEL.test(id)) return true;
  return false;
}

export function supported(ids: ReadonlySet<string>): boolean {
  for (const id of ids) if (MOUNT.test(id)) return true;
  return false;
}

export function togglePart(state: GarageState, id: string): GarageState {
  const removed = new Set(state.removed);
  if (!removed.delete(id)) removed.add(id);
  return { ...state, removed };
}

/** A motor without a complete drive can still be explored, but can't run. */
export function engineBlock(ids: ReadonlySet<string>, catalog: Catalog): string | null {
  for (const id of ids) {
    const part = catalog.get(id);
    if (!part || !['engine', 'timing', 'bottom'].includes(part.zone)) continue;
    if (/^(car\.(engineCover|hood|washerNeck)|bottom\.undertray(Screw\d+)?|timing\.(upperCover|lowerCover(Bolt\d+)?|coverClip\d))$/.test(id)) continue;
    return part.label + ' vor dem Motorstart wieder einbauen.';
  }
  return null;
}

function pack(state: GarageState) {
  return { ...state, removed: [...state.removed].sort() };
}

function unpack(raw: unknown, catalog: Catalog): GarageState | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<ReturnType<typeof pack>>;
  if (!Array.isArray(data.removed) || data.removed.length > 2000) return null;
  const removed = new Set(data.removed.filter(id => typeof id === 'string' && catalog.has(id)));
  // A new game version may split an existing assembly into separate fasteners.
  for (const id of removed) {
    for (const required of catalog.get(id)?.needs ?? []) {
      const part = catalog.get(required);
      if (part && !accessOnly(required, id)) removed.add(required);
    }
  }
  if (supported(removed) && catalog.has('car.hood')) removed.add('car.hood');
  const lift = data.lift === 'up' ? 'up' : data.lift === 'mid' || bareHub(removed) ? 'mid' : 'down';
  const angle = typeof data.angle === 'number' && Number.isFinite(data.angle) ? (data.angle % 720 + 720) % 720 : 0;
  return { removed, lift, angle, finish: normalizeFinish(data.finish) };
}
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const browserStorage = (): Store => localStorage;

export function hasGarageSave(storage = browserStorage): boolean {
  try {
    const data = JSON.parse(storage().getItem(SAVE) ?? 'null');
    return data?.version === 1 && Array.isArray(data.current?.removed);
  } catch { return false; }
}

/** A whole assembly is one undo operation, even if its many animations are interrupted. */
export class GarageHistory {
  private past: GarageState[] = [];
  private future: GarageState[] = [];
  current: GarageState = stock();
  constructor(catalog: Catalog, private readonly storage: () => Store = browserStorage) {
    try {
      const data = JSON.parse(storage().getItem(SAVE) ?? 'null');
      if (data?.version !== 1) return;
      const present = unpack(data.current, catalog);
      if (!present) return;
      this.current = present;
      const load = (stack: unknown): GarageState[] => Array.isArray(stack)
        ? stack.slice(-HISTORY_LIMIT).map(s => unpack(s, catalog)).filter((s): s is GarageState => s !== null)
        : [];
      this.past = load(data.past);
      this.future = load(data.future);
    } catch { /* Private browsing can disable storage. The current session still works. */ }
  }

  get canUndo(): boolean { return this.past.length > 0; }
  get canRedo(): boolean { return this.future.length > 0; }
  get changed(): boolean { return this.canUndo || this.canRedo || !this.same(stock()); }

  private same(s: GarageState): boolean {
    const c = this.current;
    return c.lift === s.lift && c.angle === s.angle && c.removed.size === s.removed.size &&
      [...c.removed].every(id => s.removed.has(id)) &&
      Object.keys(DEFAULT_FINISH).every(key => c.finish[key] === s.finish[key]);
  }

  commit(next: GarageState): void {
    if (this.same(next)) return;
    this.past.push(this.current);
    if (this.past.length > HISTORY_LIMIT) this.past.shift();
    this.future = [];
    this.current = next;
    this.persist();
  }

  move(action: 'undo' | 'redo'): boolean {
    const [from, to] = action === 'undo' ? [this.past, this.future] : [this.future, this.past];
    const next = from.pop();
    if (!next) return false;
    to.push(this.current);
    this.current = next;
    this.persist();
    return true;
  }

  private persist(): void {
    const current = pack(this.current);
    try {
      this.storage().setItem(SAVE, JSON.stringify({
        version: 1, current, past: this.past.map(pack), future: this.future.map(pack),
      }));
    } catch {
      try { this.storage().setItem(SAVE, JSON.stringify({ version: 1, current })); } catch { /* Memory only. */ }
    }
  }
}

export interface ParkingSpace {
  state: GarageState;
  thumbnail: string;
}

const SPACES = 3;
const spaceKey = (index: number) => SAVE + '.slot.' + index;
function validIndex(index: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < SPACES;
}

function safeThumbnail(value: unknown): string {
  return typeof value === 'string' && value.length < 64000 && /^data:image\/jpeg;base64,[a-z0-9+/]+=*$/i.test(value) ? value : '';
}

/** Manual saves are independent from both the undo stack and the training car. */
export class Parking {
  private spaces: (ParkingSpace | null)[];

  constructor(catalog: Catalog, private readonly storage: () => Store = browserStorage) {
    this.spaces = Array.from({ length: SPACES }, (_, index) => {
      try {
        const data = JSON.parse(storage().getItem(spaceKey(index)) ?? 'null');
        const state = unpack(data?.state, catalog);
        return state ? { state, thumbnail: safeThumbnail(data.thumbnail) } : null;
      } catch {
        return null;
      }
    });
  }

  get all(): readonly (ParkingSpace | null)[] { return this.spaces; }

  /** A failed write must never discard an existing car, even for the current session. */
  save(index: number, state: GarageState, picture: string): boolean {
    if (!validIndex(index)) return false;
    const thumbnail = safeThumbnail(picture);
    for (const image of thumbnail ? [thumbnail, ''] : ['']) {
      try {
        this.storage().setItem(spaceKey(index), JSON.stringify({ state: pack(state), thumbnail: image }));
        this.spaces[index] = { state, thumbnail: image };
        return true;
      } catch { /* Retry without the image before reporting a storage failure. */ }
    }
    return false;
  }

  remove(index: number): boolean {
    if (!validIndex(index)) return false;
    try {
      this.storage().removeItem(spaceKey(index));
      this.spaces[index] = null;
      return true;
    } catch { return false; }
  }
}
