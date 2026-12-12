// Stable item and asset IDs. A recipe is one unordered pair of base components.
export const GEAR_SLOTS = 3;
export const BAG_LIMIT = 30;
const components = [
  ['Glutrubin', { atk: 10 }],
  ['Heilblatt', { hp: 16 }],
  ['Stahlschild', { shield: 18 }],
  ['Blitzfeder', { speed: 10 }],
  ['Zauberkugel', { skill: 20 }],
  ['Fluttropfen', { mana: 25 }],
];
const forged = [
  ['Sonnenkern', { atk: 25 }],
  ['Dornenrose', { atk: 13, hp: 17 }],
  ['Glutpanzer', { atk: 13, shield: 20 }],
  ['Phönixfeder', { atk: 14, crit: 16 }],
  ['Sternenring', { atk: 12, skill: 24 }],
  ['Blutmond', { atk: 13, drain: 12 }],
  ['Lebenskrone', { hp: 36 }],
  ['Waldwacht', { hp: 17, shield: 18 }],
  ['Windstiefel', { hp: 16, speed: 14 }],
  ['Waldgeist', { hp: 18, skill: 22 }],
  ['Quellkelch', { hp: 17, mana: 30 }],
  ['Frostwall', { shield: 38 }],
  ['Sturmhelm', { shield: 18, speed: 14 }],
  ['Runenmantel', { shield: 20, skill: 22 }],
  ['Gezeitenmuschel', { shield: 21, mana: 30 }],
  ['Donnerflügel', { speed: 25 }],
  ['Himmelskompass', { speed: 12, skill: 24 }],
  ['Sturmflakon', { speed: 12, energy: 6 }],
  ['Astralkugel', { skill: 45 }],
  ['Mondkette', { skill: 24, mana: 30 }],
  ['Meereskrone', { mana: 40, energy: 5 }],
];
const labels = {
  hp: 'max. LP',
  atk: 'Angriff',
  speed: 'Angriffstempo',
  skill: 'Fähigkeitsstärke',
  shield: 'Startschild',
  crit: 'Krit-Chance',
  drain: 'Lebensraub',
  mana: 'Startmana',
  energy: 'Mana je Angriff',
};
export function bonusText(stats) {
  return Object.entries(stats)
    .filter(([, value]) => value > 0)
    .map(([key, value]) => '+' + value + (key === 'mana' || key === 'energy' ? ' ' : ' % ') + labels[key])
    .join(' · ');
}

const pairList = [];
for (let a = 0; a < components.length; a++) for (let b = a; b < components.length; b++) pairList.push([a, b]);

export const ITEMS = [...components, ...forged].map(([name, stats], id) => ({
  id,
  name,
  stats,
  desc: bonusText(stats),
  parts: pairList[id - components.length] ?? null,
}));

const validIndex = (index, length) => Number.isInteger(index) && index >= 0 && index < length;
const itemOK = (id) => validIndex(id, ITEMS.length);

export function recipe(a, b) {
  if (!validIndex(a, components.length) || !validIndex(b, components.length)) return -1;
  const first = Math.min(a, b),
    second = Math.max(a, b);
  return components.length + pairList.findIndex(([i, j]) => i === first && j === second);
}

export function gearStats(unit) {
  const sums = { hp: 0, atk: 0, speed: 0, skill: 0, shield: 0, crit: 0, drain: 0, mana: 0, energy: 0 };
  for (const id of unit?.gear ?? []) {
    if (!itemOK(id)) continue;
    const stats = ITEMS[id].stats;
    for (const field in stats) sums[field] += stats[field];
  }
  return sums;
}

// Resolve and validate both ends before any mutation. Bag and equipment are packed arrays.
// Returning equipment always works, even if the purchase limit has been reached.
function bagItem(s, index) {
  if (s?.phase !== 'prep' || !Array.isArray(s.bag) || !validIndex(index, s.bag.length)) return null;
  const id = s.bag[index];
  return itemOK(id) ? ITEMS[id] : null;
}
function wearer(s, uid) {
  if (s?.phase !== 'prep' || !Array.isArray(s.bag) || !Array.isArray(s.roster)) return null;
  const unit = s.roster.find((u) => u.uid === uid);
  if (!unit || uid <= 0) return null;
  if (unit.gear != null && (!Array.isArray(unit.gear) || unit.gear.length > GEAR_SLOTS)) return null;
  return unit;
}

export function equip(s, uid, bagIndex, slot = -1) {
  const item = bagItem(s, bagIndex),
    unit = wearer(s, uid);
  if (!item || !unit || (slot !== -1 && !validIndex(slot, GEAR_SLOTS))) return false;
  const gear = unit.gear ?? [];
  if (slot === -1 || slot >= gear.length) {
    if (gear.length === GEAR_SLOTS) return false;
    s.bag.splice(bagIndex, 1);
    gear.push(item.id);
    unit.gear = gear;
    return { kind: 'equip', id: item.id, uid, slot: gear.length - 1 };
  }
  const old = gear[slot];
  if (!itemOK(old)) return false;
  const next = recipe(old, item.id);
  if (next !== -1) {
    s.bag.splice(bagIndex, 1);
    gear[slot] = next;
    return { kind: 'combine', id: next, uid, slot };
  }
  if (old === item.id) return false;
  s.bag[bagIndex] = old;
  gear[slot] = item.id;
  return { kind: 'swap', id: item.id, uid, slot, returned: old };
}

export function unequip(s, uid, slot) {
  const unit = wearer(s, uid);
  if (!validIndex(slot, unit?.gear?.length ?? 0)) return false;
  const id = unit.gear[slot];
  if (!itemOK(id)) return false;
  unit.gear.splice(slot, 1);
  s.bag.push(id);
  return { kind: 'unequip', id, uid, index: s.bag.length - 1 };
}

export function combine(s, firstIndex, secondIndex) {
  if (firstIndex === secondIndex) return false;
  const first = bagItem(s, firstIndex),
    second = bagItem(s, secondIndex);
  if (!first || !second) return false;
  const id = recipe(first.id, second.id);
  if (id === -1) return false;
  s.bag[firstIndex] = id;
  s.bag.splice(secondIndex, 1);
  return { kind: 'combine', id, index: firstIndex - Number(secondIndex < firstIndex) };
}

export function dismantle(s, index) {
  const item = bagItem(s, index);
  if (!item?.parts) return false;
  s.bag.splice(index, 1, ...item.parts);
  return { kind: 'dismantle', id: item.parts[0], index, parts: [...item.parts] };
}
