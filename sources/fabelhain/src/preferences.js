import { normalizedKeys, keyLabel } from './keys.js';
const limits = {
  master: [0, 100, 100],
  music: [0, 100, 18],
  sfx: [0, 100, 60],
  ui: [0, 100, 60],
  quality: [0, 2, 2],
  grid: [0, 100, 70],
  speed: [1, 3, 1],
  hints: [0, 3, 2],
  mode: [0, 2, 1],
  starter: [0, 2, 0],
};
const flags = {
  mute: false,
  menuMusic: true,
  values: true,
  numbers: true,
  castLabels: true,
  particles: true,
  colorblind: false,
  bossIntro: true,
  pauseHidden: true,
  autoReport: false,
  confirmSell: false,
  reduce: false,
};
export function preferences(raw, defaults = {}) {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const state = {};
  for (const [key, [low, high, base]] of Object.entries(limits)) {
    const valid = (n) => Number.isInteger(n) && n >= low && n <= high;
    let fallback = base;
    if ((key === 'mode' || key === 'starter') && valid(defaults?.[key])) fallback = defaults[key];
    if (key === 'ui') fallback = state.sfx;
    state[key] = valid(input[key]) ? input[key] : fallback;
  }
  for (const [key, base] of Object.entries(flags)) {
    const fallback =
      key === 'reduce'
        ? !!(globalThis.window ?? globalThis).matchMedia?.('(prefers-reduced-motion: reduce)').matches
        : base;
    state[key] = typeof input[key] === 'boolean' ? input[key] : fallback;
  }
  state.keys = normalizedKeys(input.keys);
  return state;
}
export function audioLevels(state, menu = false) {
  const scale = state.mute ? 0 : state.master / 10000;
  return {
    music: menu && !state.menuMusic ? 0 : scale * state.music,
    ui: scale * state.ui,
    sfx: scale * state.sfx,
  };
}
export function validPreference(key, n) {
  if (typeof key !== 'string') return false;
  const range = limits[key];
  return Array.isArray(range) && Number.isInteger(n) && n >= range[0] && n <= range[1];
}
export function shortcut(keys, action) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return (keyLabel(keys?.[action]) || keyLabel(normalizedKeys()[action])).replace(
    /[&<>"']/g,
    (c) => entities[c]
  );
}
