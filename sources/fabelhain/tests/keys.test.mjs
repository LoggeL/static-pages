import test from 'node:test';
import assert from 'node:assert/strict';
import { KEY_BINDINGS, normalizedKeys, keyLabel, assignKey, actionFor } from '../src/keys.js';

const defaults = Object.freeze({
  fight: ' ',
  roll: 'd',
  xp: 'f',
  lock: 'l',
  sell: 'e',
  undo: 'z',
  forge: 'i',
  book: 'b',
  help: '?',
  mute: 'm',
  map: 'k',
  options: 'o',
});

function checkKeys(keys) {
  const actions = Object.keys(defaults);
  assert.deepEqual(Object.keys(keys).sort(), actions.sort());
  assert.equal(new Set(Object.values(keys)).size, actions.length);
  assert.deepEqual(normalizedKeys(JSON.parse(JSON.stringify(keys))), keys);
  for (const [action, key] of Object.entries(keys)) {
    assert.ok(keyLabel(key), action);
    assert.equal(actionFor(keys, { key }), action);
  }
}

test('Alle bisherigen Kürzel sowie K und O stehen ohne gespeicherte Einstellungen zur Verfügung', () => {
  assert.equal(KEY_BINDINGS.length, Object.keys(defaults).length);
  assert.deepEqual(normalizedKeys(), defaults);
  assert.deepEqual(normalizedKeys(null), defaults);
  for (const { action, key, label } of KEY_BINDINGS) {
    assert.equal(key, defaults[action]);
    assert.ok(label.length > 3);
    assert.equal(actionFor(undefined, { key }), action);
  }
  assert.equal(keyLabel(' '), 'Leertaste');
  assert.equal(keyLabel('Escape'), 'Esc');
  assert.equal(keyLabel('?'), '?');
  assert.equal(keyLabel('1'), '1');
  assert.equal(keyLabel(undefined), '');
  assert.equal(actionFor(defaults, { key: 'q' }), null);
  const copy = normalizedKeys();
  copy.undo = 'q';
  assert.deepEqual(normalizedKeys(), defaults);
});

test('Die Belegung folgt dem eingegebenen Zeichen auf der deutschen Tastatur', () => {
  assert.equal(actionFor(defaults, { code: 'KeyY', key: 'Z', shiftKey: true }), 'undo');
  assert.equal(actionFor(defaults, { code: 'KeyZ', key: 'y' }), null);
  assert.equal(actionFor(defaults, { code: 'Minus', key: '?', shiftKey: true }), 'help');
  for (const [original, expected, label] of [
    ['Ä', 'ä', 'Ä'],
    ['O\u0308', 'ö', 'Ö'],
    ['ü', 'ü', 'Ü'],
    ['ẞ', 'ß', 'ß'],
    ['ß', 'ß', 'ß'],
    ['Y', 'y', 'Y'],
    ['?', '?', '?'],
    ['!', '!', '!'],
    ['+', '+', '+'],
    ['#', '#', '#'],
    ['6', '6', '6'],
    ['0', '0', '0'],
    [' ', ' ', 'Leertaste'],
  ]) {
    const event = Object.freeze({ key: original, shiftKey: true });
    const { keys } = assignKey(defaults, 'options', event);
    assert.equal(keys.options, expected);
    assert.equal(keyLabel(keys.options), label);
    assert.equal(actionFor(keys, event), 'options');
    assert.equal(actionFor(keys, { key: expected }), 'options');
    checkKeys(keys);
  }
});

test('Jedes belegte Kürzel lässt sich ohne Verlust der anderen Aktion tauschen', () => {
  for (const [action, previous] of Object.entries(defaults)) {
    for (const [other, key] of Object.entries(defaults)) {
      const { keys } = assignKey(defaults, action, { key });
      assert.deepEqual(keys, { ...defaults, [action]: key, [other]: previous });
      assert.notEqual(keys, defaults);
      checkKeys(keys);
    }
  }
  const a = assignKey(defaults, 'fight', { key: 'ä' }).keys;
  assert.equal(actionFor(a, { key: ' ' }), null);
  const b = assignKey(a, 'lock', { key: 'Ä' }).keys;
  assert.equal(b.lock, 'ä');
  assert.equal(b.fight, 'l');
  assert.equal(a.fight, 'ä');
});

test('Reservierte Kürzel erklären den Konflikt und lösen keine frei belegbare Aktion aus', () => {
  const blocked = [
    ...Array.from({ length: 5 }, (_, i) => [{ key: String(i + 1), code: 'Numpad' + (i + 1) }, /Shop/]),
    [{ key: 'Escape' }, /Esc/],
    [{ key: 'Tab' }, /Menü/],
    [{ key: 'Enter' }, /Menü/],
    [{ key: 'Z', metaKey: true }, /Rückgängig/],
    [{ key: 'z', ctrlKey: true }, /Rückgängig/],
    [{ key: 'x', ctrlKey: true }, /Strg/],
    [{ key: 'd', metaKey: true }, /⌘/],
    [{ key: 'f', altKey: true }, /Alt/],
    [{ key: 'Shift' }, /Umschalt/],
    [{ key: 'AltGraph' }, /Alt/],
    [{ key: 'm', repeat: true }, /einmal/],
    [{ key: 'b', isComposing: true }, /Zeichen/],
    [{ key: 'Dead' }, /Zeichen/],
  ];
  for (const [event, expected] of blocked) {
    const result = assignKey(defaults, 'roll', event);
    assert.match(result.error, expected);
    assert.equal(result.keys, undefined);
    assert.equal(actionFor(defaults, event), null);
  }
  for (const action of ['buy', 'buy-1', 'escape', 'constructor', '__proto__', null, 42]) {
    assert.match(assignKey(defaults, action, { key: 'x' }).error, /Aktion/);
  }
});

test('Beschädigte, doppelte und unvollständige Einstellungen ergeben eine vollständige eindeutige Belegung', () => {
  for (const bad of [false, null, undefined, 1234, 'd', ['a', 'x'], Object.create({ help: 'x' })]) {
    assert.deepEqual(normalizedKeys(bad), defaults);
  }
  const cyclic = Object.freeze({ roll: 'f', xp: 'l', lock: 'D', extra: 'k' });
  assert.deepEqual(normalizedKeys(cyclic), { ...defaults, roll: 'f', xp: 'l', lock: 'd' });
  assert.deepEqual(normalizedKeys({ fight: 'D' }), { ...defaults, fight: 'd', roll: ' ' });
  const partial = normalizedKeys({ fight: 'D', roll: 'D', xp: 'Ö', undo: 'ö', forge: '5', book: null });
  assert.equal(partial.fight, 'd');
  assert.equal(partial.roll, ' ');
  assert.equal(partial.xp, 'ö');
  assert.equal(partial.undo, 'z');
  assert.equal(partial.forge, 'i');
  checkKeys(partial);
  for (const invalid of [
    undefined,
    null,
    12,
    true,
    [],
    {},
    '',
    '\n',
    '\t',
    '\u200b',
    '\u3164',
    '\u00a0',
    'Escape',
    'KeyD',
    'Ctrl+M',
    'F5',
    'Home',
    'constructor',
    '<img>',
  ]) {
    assert.deepEqual(normalizedKeys({ fight: invalid }), defaults);
    assert.equal(actionFor(defaults, { key: invalid }), null);
    assert.ok(assignKey(defaults, 'fight', { key: invalid }).error);
  }
  assert.equal(actionFor(defaults, null), null);
  assert.ok(assignKey(defaults, 'fight', null).error);
});
