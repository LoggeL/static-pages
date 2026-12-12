import { fresh, validSave, upgradeRun } from './game.js';
const KEY = 'fabelhain-run-1',
  META = 'fabelhain-book-1',
  CONFIG = 'fabelhain-options-1';
function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
function save(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
export const seed = () => crypto.getRandomValues(new Uint32Array(1))[0] || 97651;
export function load() {
  try {
    const current = upgradeRun(read(KEY));
    if (validSave(current)) return current;
  } catch {}
  return fresh(seed());
}
export const saveRun = (s) => save(KEY, s);
const num = (n, a, b, f) => (Number.isInteger(n) && n >= a && n <= b ? n : f);
const conf = read(CONFIG) || {};
export const options = {
  music: num(conf.music, 0, 100, 18),
  sfx: num(conf.sfx, 0, 100, 60),
  speed: num(conf.speed, 1, 3, 1),
  mute: !!conf.mute,
  reduce:
    conf.reduce === undefined ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : !!conf.reduce,
  values: conf.values === undefined ? true : !!conf.values,
};
export const saveOptions = () => save(CONFIG, options);
const meta = read(META) || {};
export const journal = {
  found: Array.from({ length: 24 }, (_, i) => num(meta.found?.[i], 0, 3, 0)),
  best: Array.from({ length: 3 }, (_, i) => num(meta.best?.[i], 0, 10000000, 0)),
};
export function mergeJournal(other) {
  for (const key of ['found', 'best']) {
    journal[key] = journal[key].map((n, i) => Math.max(n, other[key][i]));
  }
  return save(META, journal);
}
export function record(s) {
  let dirty = false;
  for (const u of s.roster)
    if (journal.found[u.id] < u.star) {
      journal.found[u.id] = u.star;
      dirty = true;
    }
  if (journal.best[s.mode] < s.won) {
    journal.best[s.mode] = s.won;
    dirty = true;
  }
  if (dirty) save(META, journal);
}
