import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizedKeys } from '../src/keys.js';
import { audioLevels, preferences, shortcut, validPreference } from '../src/preferences.js';

const numeric = {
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
const toggles = {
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
const defaults = {
  ...Object.fromEntries(Object.entries(numeric).map(([key, [, , base]]) => [key, base])),
  ...toggles,
  keys: normalizedKeys(),
};

test('Fehlende oder unlesbare Einstellungen liefern eigene Standardwerte', () => {
  assert.deepEqual(preferences(null, null), defaults);
  for (const raw of [null, undefined, 'false', 0, true, [], [{ music: 4 }], Object.create(null)]) {
    assert.deepEqual(preferences(raw), defaults);
  }
  const first = preferences();
  first.keys.help = 'h';
  first.music = 0;
  assert.deepEqual(preferences(), defaults);
});

test('Alte Einstellungen behalten die Lautstärke für Effekte und übernehmen den zuletzt gespielten Pfad', () => {
  const run = Object.freeze({ mode: 0, starter: 2, speed: 2, mute: true, music: 90 });
  assert.deepEqual(preferences(null, run), { ...defaults, mode: 0, starter: 2 });
  for (const sfx of [0, 42, 100]) {
    const old = Object.freeze({ music: 0, sfx, speed: 3, mute: true, reduce: true, values: false });
    const result = preferences(old, run);
    assert.deepEqual(result, { ...defaults, ...old, ui: sfx, mode: 0, starter: 2 });
    assert.deepEqual(preferences(JSON.parse(JSON.stringify(result))), result);
  }
  assert.equal(preferences({ sfx: 42, ui: '8' }).ui, 42);
  assert.equal(preferences({ sfx: 42, ui: 0 }).ui, 0);
  assert.deepEqual(preferences({ mode: 2, starter: 1 }, run), { ...defaults, mode: 2, starter: 1 });
  assert.deepEqual(preferences({ mode: 9, starter: '1' }, run), { ...defaults, mode: 0, starter: 2 });
  assert.deepEqual(preferences({}, { mode: -1, starter: null }), defaults);
});

test('Zahleneinstellungen akzeptieren nur ganze Werte innerhalb der jeweiligen Grenzen', () => {
  for (const [key, [min, max, fallback]] of Object.entries(numeric)) {
    for (let n = min; n <= max; n++) {
      assert.equal(validPreference(key, n), true, key);
      assert.equal(preferences({ [key]: n })[key], n, key);
    }
    for (const n of [
      min - 1,
      max + 1,
      min + 0.1,
      NaN,
      Infinity,
      -Infinity,
      String(max),
      true,
      false,
      null,
      undefined,
      [min],
      {},
      '',
    ]) {
      assert.equal(validPreference(key, n), false, key);
      assert.equal(preferences({ [key]: n })[key], fallback, key);
    }
  }
  for (const key of [
    ...Object.keys(toggles),
    'keys',
    'volume',
    'constructor',
    'toString',
    '__proto__',
    null,
    0,
    ['music'],
    Object.create(null),
  ]) {
    assert.equal(validPreference(key, 1), false);
  }
});

test('Ungültige Einträge beeinflussen benachbarte Einstellungen und Tastenkürzel nicht', () => {
  for (const [key, initial] of Object.entries(toggles)) {
    assert.equal(preferences({ [key]: !initial })[key], !initial, key);
    for (const value of [0, 1, 'true', 'false', null, undefined, [], {}]) {
      assert.equal(preferences({ [key]: value })[key], initial, key);
    }
  }
  const keys = Object.freeze({ roll: 'Ü', fight: 'Escape', help: '4', xp: 'ü', bogus: 's' });
  const input = Object.freeze({ master: -1, music: 37, mute: 'true', numbers: false, extra: true, keys });
  const result = preferences(input);
  assert.deepEqual(result, {
    ...defaults,
    music: 37,
    numbers: false,
    keys: { ...defaults.keys, roll: 'ü' },
  });
  assert.deepEqual(preferences(result), result);
  assert.deepEqual(preferences(JSON.parse('{"__proto__":{"music":5},"constructor":"invalid"}')), defaults);
});

test('Die Systemeinstellung für reduzierte Bewegung gilt nur ohne ausdrückliche Auswahl', (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'matchMedia', previous);
    else delete globalThis.matchMedia;
  });
  for (const matches of [true, false]) {
    Object.defineProperty(globalThis, 'matchMedia', {
      configurable: true,
      value(query) {
        assert.equal(query, '(prefers-reduced-motion: reduce)');
        return { matches };
      },
    });
    assert.equal(preferences().reduce, matches);
    assert.equal(preferences({ reduce: 1 }).reduce, matches);
    assert.equal(preferences({ reduce: !matches }).reduce, !matches);
  }
});

test('Der Hauptregler skaliert alle drei Tonkanäle, Musik im Menü ist separat abschaltbar', () => {
  const state = Object.freeze(preferences({ master: 50, music: 30, ui: 40, sfx: 80, menuMusic: false }));
  const silent = { music: 0, ui: 0, sfx: 0 };
  const playing = { music: 0.15, ui: 0.2, sfx: 0.4 };
  assert.deepEqual(audioLevels(defaults), { music: 0.18, ui: 0.6, sfx: 0.6 });
  assert.deepEqual(audioLevels(state), playing);
  assert.deepEqual(audioLevels(state, true), { ...playing, music: 0 });
  assert.deepEqual(audioLevels({ ...state, menuMusic: true }, true), playing);
  for (const menu of [false, true]) {
    assert.deepEqual(audioLevels({ ...state, master: 0 }, menu), silent);
    assert.deepEqual(audioLevels({ ...state, mute: true }, menu), silent);
    assert.deepEqual(audioLevels(preferences({ music: 100, ui: 0, sfx: 100 }), menu), {
      music: 1,
      ui: 0,
      sfx: 1,
    });
  }
  assert.deepEqual(audioLevels(state), playing);
});

test('Tastenbeschriftungen sind in HTML-Text und Attributen sicher und bleiben im Speicher unverändert', () => {
  for (const [key, expected] of [
    ['&', '&amp;'],
    ['<', '&lt;'],
    ['>', '&gt;'],
    ['"', '&quot;'],
    ["'", '&#39;'],
    [' ', 'Leertaste'],
    ['ö', 'Ö'],
    ['ß', 'ß'],
    ['?', '?'],
  ]) {
    const { keys } = preferences({ keys: { roll: key } });
    assert.equal(shortcut(keys, 'roll'), expected);
    assert.equal(keys.roll, key);
    assert.equal(shortcut(preferences({ keys }).keys, 'roll'), expected);
  }
  assert.equal(shortcut(preferences({ keys: { help: '<img>' } }).keys, 'help'), '?');
});

test('Fehlende oder ungültige Tastenbelegungen zeigen das jeweilige Standardkürzel', () => {
  for (const keys of [null, undefined, {}, Object.create(null), { xp: 3, fight: [], help: '<img>' }]) {
    assert.equal(shortcut(keys, 'xp'), 'F');
    assert.equal(shortcut(keys, 'fight'), 'Leertaste');
    assert.equal(shortcut(keys, 'help'), '?');
  }
});
