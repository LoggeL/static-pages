// Deep-Links. Neue Form: #plan | #iso | #3d | #scan, je mit -eg, -og, -schnitt und -haus (nur Haus).
// Die alten Links der Karte und der früheren Haus-Seite bleiben gültig (ARCHITECTURE.md).

const LEVEL_OF = { eg: 'eg', og: 'og', schnitt: 'cutaway' };
const SUFFIX_OF = { full: '', eg: '-eg', og: '-og', cutaway: '-schnitt' };
const BOTH = { water: true, power: true };

const house = (level, extra = {}) => ({ view: '3d', level, scope: 'house', ...extra });

const LEGACY = {
  '#haus': { view: '3d', level: 'full', scope: 'site', focusHouse: true },
  '#haus-isoliert': house('full'),
  '#haus-eg': house('eg'),
  '#haus-og': house('og'),
  '#haus-leitungen': house('cutaway', { services: BOTH }), // früher haus.html#leitungen
  '#eg': house('eg', { preset: 'top' }),                   // früher haus.html
  '#og': house('og', { preset: 'top' }),
  '#schnitt': house('cutaway'),
  '#grundriss': { dialog: 'plan', planTab: 'eg' },
  '#leitungen': { dialog: 'plan', planTab: 'eg', services: BOTH, sketch: false },
  '#leitungen-og': { dialog: 'plan', planTab: 'og', services: BOTH, sketch: false },
  '#planabgleich': { dialog: 'plan', planTab: 'eg', services: { water: false, power: false }, sketch: true },
  '#planabgleich-og': { dialog: 'plan', planTab: 'og', services: { water: false, power: false }, sketch: true },
  '#innen': { dialog: 'tour', room: 'eg' },
  '#innen-og': { dialog: 'tour', room: 'og' },
  '#aussen': { dialog: 'tour', room: 'aussen' },
  '#blender': { dialog: 'tour', room: 'aussen' },
};

// null = unbekannter oder leerer Hash (dann bleibt alles, wie es ist)
export function parseHash(hash) {
  const h = String(hash || '').toLowerCase();
  if (Object.hasOwn(LEGACY, h)) return { ...LEGACY[h] };
  const m = /^#(plan|iso|3d|scan)(?:-(eg|og|schnitt))?(-haus)?$/.exec(h);
  if (!m) return null;
  return { view: m[1], level: m[2] ? LEVEL_OF[m[2]] : 'full', scope: m[3] ? 'house' : 'site' };
}

export function formatHash({ view, level, scope, layers }) {
  // Die Leitungsansicht behält ihren eigenen Link, sonst fehlen Wasser und Strom nach dem Neuladen
  if (view === '3d' && level === 'cutaway' && scope === 'house' && layers?.water && layers?.power) return '#haus-leitungen';
  return `#${view}${SUFFIX_OF[level] ?? ''}${scope === 'house' ? '-haus' : ''}`;
}

// Hash ohne Neuladen und ohne Verlaufseintrag setzen (löst kein hashchange aus)
export function writeHash(hash) {
  if (location.hash === hash) return;
  history.replaceState(null, '', `${location.pathname}${location.search}${hash}`);
}
