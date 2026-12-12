// The controller handles Esc, shop slots 1 through 5 and Ctrl/Cmd+Z.
export const KEY_BINDINGS = Object.freeze(
  [
    { action: 'fight', label: 'Kampf starten oder pausieren', key: ' ' },
    { action: 'roll', label: 'Shop erneuern', key: 'd' },
    { action: 'xp', label: 'EP kaufen oder Team trainieren', key: 'f' },
    { action: 'lock', label: 'Angebote sperren oder freigeben', key: 'l' },
    { action: 'sell', label: 'Ausgewähltes Monster verkaufen', key: 'e' },
    { action: 'undo', label: 'Letzte Aktion rückgängig machen', key: 'z' },
    { action: 'forge', label: 'Schmiede öffnen', key: 'i' },
    { action: 'book', label: 'Monsterbuch öffnen', key: 'b' },
    { action: 'help', label: 'Spielregeln öffnen', key: '?' },
    { action: 'mute', label: 'Ton umschalten', key: 'm' },
    { action: 'map', label: 'Karte öffnen', key: 'k' },
    { action: 'options', label: 'Einstellungen öffnen', key: 'o' },
  ].map(Object.freeze)
);

const defaults = Object.fromEntries(KEY_BINDINGS.map(({ action, key }) => [action, key]));
const shopDigit = (key) => /^[1-5]$/.test(key);

// Use the typed character, not the physical key. Shift can produce a distinct
// symbol (e.g. ? on a German keyboard), but letter case is immaterial.
function character(raw) {
  if (typeof raw !== 'string') return null;
  if (raw === ' ') return raw;
  const key = raw.normalize('NFC').toLowerCase();
  return /^[\p{L}\p{N}\p{P}\p{S}]$/u.test(key) && !/\p{Default_Ignorable_Code_Point}/u.test(key) ? key : null;
}

export function keyLabel(raw) {
  if (raw === 'Escape') return 'Esc';
  const key = character(raw);
  if (!key) return '';
  if (key === ' ') return 'Leertaste';
  if (key === 'ß') return 'ß';
  return key.toUpperCase();
}

function owner(keys, key) {
  return KEY_BINDINGS.find(({ action }) => keys[action] === key)?.action ?? null;
}

function bind(keys, action, key) {
  const other = owner(keys, key);
  if (other) keys[other] = keys[action];
  keys[action] = key;
}

// A partial or damaged save must never leave an action unbound. Swapping the
// existing owner also handles permutations of the defaults without collisions.
export function normalizedKeys(raw) {
  const keys = { ...defaults };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return keys;
  const seen = new Set();
  for (const { action } of KEY_BINDINGS) {
    if (!Object.hasOwn(raw, action)) continue;
    const key = character(raw[action]);
    if (!key || shopDigit(key) || seen.has(key)) continue;
    seen.add(key);
    bind(keys, action, key);
  }
  return keys;
}

function readKey(event) {
  const raw = event?.key;
  if (event?.repeat) return { error: 'Lass die Taste los und drücke sie einmal.' };
  if (event?.isComposing || raw === 'Dead' || raw === 'Process')
    return { error: 'Wähle eine Taste, die direkt ein Zeichen eingibt.' };
  if ((event?.ctrlKey || event?.metaKey) && character(raw) === 'z')
    return { error: 'Strg+Z und ⌘+Z sind für Rückgängig reserviert.' };
  if (
    event?.ctrlKey ||
    event?.metaKey ||
    event?.altKey ||
    ['Control', 'Alt', 'AltGraph', 'Meta'].includes(raw)
  )
    return { error: 'Drücke eine Taste ohne Strg, Alt oder ⌘.' };
  if (raw === 'Escape') return { error: 'Esc bleibt zum Schließen und Abbrechen reserviert.' };
  if (raw === 'Enter' || raw === 'Tab')
    return { error: 'Eingabe und Tab sind für die Menübedienung reserviert.' };
  if (raw === 'Shift') return { error: 'Drücke zusammen mit Umschalt eine Zeichentaste.' };
  const key = character(raw);
  if (!key) return { error: 'Wähle einen Buchstaben, eine Ziffer, ein Satzzeichen oder die Leertaste.' };
  if (shopDigit(key)) return { error: 'Die Tasten 1 bis 5 sind für Käufe im Shop reserviert.' };
  return { key };
}

export function assignKey(current, action, event) {
  if (typeof action !== 'string' || !Object.hasOwn(defaults, action))
    return { error: 'Diese Aktion hat keine frei belegbare Taste.' };
  const input = readKey(event);
  if (input.error) return input;
  const keys = normalizedKeys(current);
  bind(keys, action, input.key);
  return { keys };
}

export function actionFor(keys, event) {
  const { key } = readKey(event);
  return key ? owner(normalizedKeys(keys), key) : null;
}
