import { fresh, validSave, upgradeRun } from './game.js';
import { MODES, WAVES, STORY, RELICS } from './data.js';

// Portable saves are created between battles. Keep device preferences on each device.
const format = 'fabelhain-2';
export const maxBytes = 64 * 1024;
export const exportRun = (run, journal) => JSON.stringify({ format, run, journal });
const integer = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;
const series = (a, size, max) => Array.isArray(a) && a.length === size && a.every((n) => integer(n, max));
const pick = (data, keys) => Object.fromEntries(keys.map((k) => [k, data[k]]));
const reportKeys = [
  'id',
  'star',
  'enemy',
  'damage',
  'healing',
  'blocked',
  'taken',
  'hp',
  'max',
  'skillDamage',
  'casts',
  'shielding',
];

export function readRun(text) {
  if (typeof text !== 'string' || text.length > maxBytes) return null;
  try {
    const { format: version, run: raw, journal } = JSON.parse(text);
    if (version !== format && !(version === 'fabelhain-1' && raw?.v === 1)) return null;
    const s = upgradeRun(raw);
    if (
      !validSave(s) ||
      s.phase !== 'prep' ||
      s.reward !== null ||
      !s.roster.length ||
      !s.hearts ||
      s.won !== s.wave ||
      s.hearts + s.losses !== MODES[s.mode].hearts
    )
      return null;
    if (!series(journal?.found, 24, 3) || !series(journal?.best, MODES.length, 10000000)) return null;
    const relicCount = Math.min(
      RELICS.length,
      WAVES.slice(0, s.wave).filter((w) => w.reward === 'relic').length +
        Math.floor(Math.max(0, s.wave - STORY) / 5)
    );
    if (
      s.relics.length !== relicCount ||
      new Set(s.relics).size !== relicCount ||
      (s.free && !s.relics.includes(7))
    )
      return null;
    if (s.last === null) {
      if (s.wave !== 0 || s.losses !== 0) return null;
    } else if (
      !s.last ||
      s.last.wave !== s.wave - Number(s.last.win) ||
      !integer(s.last.levels, 1) ||
      !integer(s.last.time, 120000) ||
      !s.last.units.length ||
      s.last.units.some((u) => reportKeys.slice(3).some((k) => !integer(u[k], Number.MAX_SAFE_INTEGER)))
    )
      return null;

    // Copy the known fields only. In particular, never accept presentation data on units.
    const run = pick(s, Object.keys(fresh(1)));
    run.roster = s.roster.map((u) => pick(u, ['uid', 'id', 'star', 'pos', 'gear']));
    if (s.last) {
      run.last = pick(s.last, ['wave', 'win', 'bounty', 'bonus', 'time', 'levels', 'loot', 'extra']);
      run.last.units = s.last.units.map((u) => pick(u, reportKeys));
    }
    return { run, journal: pick(journal, ['found', 'best']) };
  } catch {
    return null;
  }
}
