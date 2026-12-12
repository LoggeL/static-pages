import {
  CREATURES as C,
  WAVES,
  XP,
  RATES,
  RELICS,
  MODES,
  FIELD,
  HALF,
  SLOTS,
  waveAt,
  STORY,
} from './data.js';
import { ITEMS, GEAR_SLOTS, BAG_LIMIT } from './gear.js';
export const STARTS = [
  { name: 'Waldpfad', units: [0, 2, 1], offers: [3, 7, 0, 4, 8] },
  { name: 'Felsenpfad', units: [3, 5, 4], offers: [6, 1, 3, 9, 11] },
  { name: 'Wolkenpfad', units: [4, 2, 3], offers: [10, 8, 4, 0, 5] },
];
export function random(s) {
  let x = s.seed | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  s.seed = x >>> 0;
  return s.seed / 4294967296;
}
export function pick(s, a) {
  return a[Math.floor(random(s) * a.length)];
}
export function sample(s, list, n) {
  const pool = [...new Set(list)],
    out = [];
  while (pool.length && out.length < n) out.push(...pool.splice(Math.floor(random(s) * pool.length), 1));
  return out;
}
export function fresh(seed, mode = 1, starter = 0) {
  const {
    units: [a, b, c],
    offers,
  } = STARTS[starter];
  return {
    v: 2,
    mode,
    starter,
    seed: seed >>> 0 || 54043,
    phase: 'prep',
    wave: 0,
    losses: 0,
    hearts: MODES[mode].hearts,
    gold: 8,
    level: 4,
    xp: 0,
    training: 0,
    bag: [0, 2, 4, 1],
    gearBought: false,
    lootSeed: lootSeed(seed),
    free: false,
    locked: false,
    shop: offers.slice(),
    uid: 4,
    roster: [
      { uid: 1, id: a, star: 1, pos: 29, gear: [] },
      { uid: 2, id: b, star: 1, pos: 24, gear: [] },
      { uid: 3, id: c, star: 1, pos: 33, gear: [] },
      { uid: 4, id: a, star: 1, pos: FIELD, gear: [] },
    ],
    relics: [],
    reward: null,
    last: null,
    won: 0,
    merges: 0,
    bought: 0,
    spent: 0,
  };
}
// Equipment has a separate random stream. Forging never rerolls the shop or a fight.
const lootSeed = (seed) => (seed ^ 0x73daa53f) >>> 0 || 7561;
function dropGear(s) {
  const rng = { seed: s.lootSeed };
  const id = Math.floor(random(rng) * 6);
  s.lootSeed = rng.seed;
  s.bag.push(id);
  return { kind: 'loot', id, index: s.bag.length - 1 };
}
export function buyGear(s) {
  if (s.phase !== 'prep' || s.gearBought || s.bag.length >= BAG_LIMIT || s.gold < 4) return false;
  s.gold -= 4;
  s.spent += 4;
  s.gearBought = true;
  return dropGear(s);
}
export const dropsGear = (index) => index < STORY || (index + 1) % 2 === 0;

// Keep existing local journeys and previously exported version-one JSON files usable.
export function upgradeRun(s) {
  if (s?.v !== 1 || !Array.isArray(s.roster)) return s;
  const next = {
    ...s,
    v: 2,
    bag: [0, 2, 4, 1],
    gearBought: false,
    training: 0,
    lootSeed: lootSeed(s.seed),
    roster: s.roster.map((u) => ({ ...u, gear: [] })),
  };
  if (s.last && Array.isArray(s.last.units))
    next.last = {
      ...s.last,
      loot: null,
      extra: 0,
      units: s.last.units.map((u) => ({ ...u, skillDamage: 0, shielding: 0, casts: 0 })),
    };
  for (let i = 0; i < Math.min(s.won, STORY); i++) dropGear(next);
  return next;
}
export function active(s) {
  return s.roster.filter((u) => u.pos < FIELD);
}
export function cap(s) {
  return s.level + Number(s.relics.includes(4));
}
export function find(s, pos) {
  return s.roster.find((u) => u.pos === pos);
}
export function byUid(s, uid) {
  return s.roster.find((u) => u.uid === uid);
}
export function owned(s, id, star = 1) {
  return s.roster.filter((u) => u.id === id && u.star === star).length;
}
export function copies(s, id) {
  return s.roster.reduce((n, u) => n + (u.id === id ? 3 ** (u.star - 1) : 0), 0);
}
export function saleValue(unit) {
  return C[unit.id].cost * 3 ** (unit.star - 1);
}
export const levelCost = (s) => XP[s.level - 4] || 0;
export const rollCost = (s) => (s.free ? 0 : 2);
export const interest = (s) => Math.min(3, Math.floor(s.gold / 10));
export const baseIncome = (s) => (waveAt(s.wave).boss ? 8 : 5) + (s.relics.includes(3) ? 2 : 0);
export const income = (s) => baseIncome(s) + interest(s);
export function shop(s) {
  const rates = RATES[s.level - 4],
    choices = [];
  const pools = rates.map((_, i) => C.filter((c) => c.cost === i + 1).map((c) => c.id));
  const team = [...new Set(s.roster.filter((u) => u.star < 3).map((u) => u.id))].filter(
    (id) => !owned(s, id, 3) && rates[C[id].cost - 1] > 0
  );
  for (let i = 0; i < 5; i++) {
    const want = team.filter((id) => !choices.includes(id) && owned(s, id, 1) >= 1);
    let p = random(s) * 100,
      t = 0;
    while (t < 3 && p >= rates[t]) {
      p -= rates[t];
      t++;
    }
    let list = pools[t].filter((id) => !owned(s, id, 3) && !choices.includes(id));
    const prefer = team.filter((id) => list.includes(id));
    if (!list.length)
      list = pools.flat().filter((id) => rates[C[id].cost - 1] && !owned(s, id, 3) && !choices.includes(id));
    if (!list.length) list = pools[t];
    // Each roll can include one extra chance to finish a pair.
    const offer =
      i === 3 && want.length && random(s) < 0.6
        ? pick(s, want)
        : pick(s, prefer.length && random(s) < 0.27 ? prefer : list);
    choices.push(offer);
  }
  s.shop = choices;
}
export function addXP(s, n) {
  const old = s.level;
  if (s.level < 8) s.xp += n;
  while (s.level < 8 && s.xp >= levelCost(s)) {
    s.xp -= levelCost(s);
    s.level++;
  }
  if (s.level === 8) s.xp = 0;
  return s.level - old;
}
export function raise(s) {
  if (s.phase !== 'prep' || s.gold < 4) return false;
  s.gold -= 4;
  s.spent += 4;
  if (s.level === 8) {
    s.training += 3;
    return { levels: 0, training: 3 };
  }
  return { levels: addXP(s, 4) };
}
export function reroll(s) {
  const price = rollCost(s);
  if (s.phase !== 'prep' || s.gold < price) return false;
  s.gold -= price;
  s.spent += price;
  s.free = false;
  s.locked = false;
  shop(s);
  return true;
}
export function firstBench(s) {
  for (let pos = FIELD; pos < FIELD + SLOTS; pos++) if (!find(s, pos)) return pos;
  return -1;
}
export function firstField(s, id) {
  if (active(s).length >= cap(s)) return -1;
  const { range } = C[id];
  const rows = range === 1 ? [3, 4, 5] : range === 2 ? [4, 3, 5] : [5, 4, 3];
  for (const row of rows)
    for (const col of [3, 2, 4, 1, 5, 0, 6]) {
      const pos = row * 7 + col;
      if (!find(s, pos)) return pos;
    }
  return -1;
}
export function placeFor(s, id) {
  const field = firstField(s, id),
    bench = firstBench(s);
  if (field !== -1 && (!active(s).some((u) => u.id === id) || bench < 0)) return field;
  return bench;
}
export function fits(s, id) {
  return owned(s, id, 1) >= 2 || placeFor(s, id) !== -1;
}
export function add(s, id) {
  const pos = placeFor(s, id);
  if (pos === -1 && owned(s, id, 1) < 2) return null;
  let unit = { uid: ++s.uid, id, pos: pos === -1 ? FIELD + SLOTS : pos, star: 1, gear: [] };
  s.roster.push(unit);
  let merges = 0;
  for (let star = 1; star < 3; star++) {
    const group = s.roster.filter((u) => u.id === id && u.star === star);
    if (group.length < 3) break;
    // Retain a deployed copy in its original hex, then prefer the oldest one.
    group.sort((a, b) => Number(a.pos >= FIELD) - Number(b.pos >= FIELD) || a.uid - b.uid);
    unit = group[0];
    unit.star++;
    // Keep the deployed unit's items, fill empty slots and return any excess.
    const gear = group.slice(0, 3).flatMap((u) => u.gear || []);
    unit.gear = gear.slice(0, GEAR_SLOTS);
    s.bag.push(...gear.slice(GEAR_SLOTS));
    s.roster = s.roster.filter((u) => u !== group[1] && u !== group[2]);
    s.merges++;
    merges++;
  }
  return { unit, merges };
}
export function buy(s, slot) {
  const id = s.shop[slot];
  if (s.phase !== 'prep' || !C[id] || C[id].wild || s.gold < C[id].cost) return false;
  const result = add(s, id);
  if (!result) return false;
  s.shop[slot] = null;
  s.gold -= C[id].cost;
  s.bought++;
  s.spent += C[id].cost;
  return result;
}
export function move(s, uid, pos) {
  const u = byUid(s, uid),
    v = find(s, pos);
  if (s.phase !== 'prep' || !u || !Number.isInteger(pos) || pos < HALF || pos >= FIELD + SLOTS || v === u)
    return false;
  if (u.pos >= FIELD && pos < FIELD && !v && active(s).length >= cap(s)) return false;
  if (v) v.pos = u.pos;
  u.pos = pos;
  return true;
}
export function sell(s, uid) {
  if (s.phase !== 'prep') return false;
  const u = byUid(s, uid);
  if (!u || s.roster.length <= 1) return false;
  const price = saleValue(u);
  s.bag.push(...(u.gear || []));
  s.gold += price;
  s.roster.splice(s.roster.indexOf(u), 1);
  return price;
}
export function rewards(s) {
  const wave = waveAt(s.wave);
  if (wave.reward === 'relic') {
    const ids = RELICS.filter((r) => !s.relics.includes(r.id)).map((r) => r.id);
    if (!ids.length) return null;
    return { type: 'relic', items: sample(s, ids, 3) };
  }
  if (wave.reward === 'friend') {
    const maxCost = s.wave < 4 ? 2 : s.wave < 8 ? 3 : 4;
    const pool = C.filter((c) => c.cost > 0 && c.cost <= maxCost && !owned(s, c.id, 3)).map((c) => c.id);
    const wild = wave.foes.map((u) => u.id).filter((id) => pool.includes(id));
    const suited = s.roster.filter((u) => u.star === 1 && pool.includes(u.id)).map((u) => u.id);
    const pair = suited.filter((id) => owned(s, id, 1) === 2);
    const items = [];
    for (let list of [pair.length ? pair : suited, wild, pool, pool, pool]) {
      if (items.length === 3) break;
      list = list.filter((id) => !items.includes(id));
      if (list.length) items.push(pick(s, list));
    }
    return { type: 'friend', items: sample(s, items, items.length) };
  }
  return null;
}
export function battleSeed(s) {
  return (s.seed ^ Math.imul(s.wave + 1, 329923) ^ Math.imul(s.losses + 1, 318211)) >>> 0 || 48721;
}
// Save the outcome before showing rewards. A reload cannot duplicate payouts.
export function finish(s, report) {
  if (s.phase !== 'prep') return false;
  const victory = report.win;
  const bounty = victory ? (s.wave === WAVES.length - 1 ? 0 : income(s)) : 4;
  const bonus = victory && bounty ? interest(s) : 0;
  s.last = {
    wave: s.wave,
    win: victory,
    bounty,
    bonus,
    time: report.time,
    loot: null,
    extra: 0,
    units: report.units.map((u) => ({
      id: u.id,
      star: u.star,
      enemy: u.enemy,
      damage: u.damage,
      healing: u.healing,
      skillDamage: u.skillDamage ?? 0,
      casts: u.casts ?? 0,
      shielding: u.shielding ?? 0,
      blocked: u.blocked,
      taken: u.taken,
      hp: u.hp,
      max: u.max,
    })),
  };
  if (victory) {
    s.won++;
    if (dropsGear(s.wave)) {
      if (s.bag.length < BAG_LIMIT) s.last.loot = dropGear(s).id;
      else {
        s.last.extra = 2;
        s.gold += 2;
      }
    }
  } else {
    s.losses++;
    s.hearts--;
  }
  if (!s.hearts || (victory && s.won === WAVES.length)) {
    s.last.bounty = 0;
    s.phase = victory ? 'victory' : 'defeat';
    s.reward = null;
    return true;
  }
  s.gold += bounty;
  s.last.levels = victory ? addXP(s, 2) : 0;
  s.reward = victory ? rewards(s) : null;
  s.phase = 'result';
  return true;
}
export function advance(s, choice = -1) {
  if (s.phase !== 'result') return false;
  let got = null;
  if (s.reward) {
    const { type, items } = s.reward;
    if (type === 'friend' && choice === -2) {
      s.gold += 3;
    } else {
      if (!items.includes(choice)) return false;
      if (type === 'friend') {
        got = add(s, choice);
        if (!got) return false;
      } else {
        s.relics.push(choice);
        if (choice === 3) s.gold += 5;
      }
    }
  }
  if (s.last.win) s.wave++;
  s.gearBought = false;
  if (!s.locked) shop(s);
  s.locked = false;
  s.free = s.relics.includes(7);
  s.phase = 'prep';
  s.reward = null;
  return { got };
}
// The story victory is a real stopping point and doubles as an opt-in to endless.
export function endless(s) {
  if (s.phase !== 'victory' || s.wave !== STORY - 1 || s.won !== STORY || !s.last?.win) return false;
  s.last.bonus = interest(s);
  s.last.bounty = income(s);
  s.last.levels = addXP(s, 2);
  s.gold += s.last.bounty;
  s.phase = 'result';
  return advance(s);
}
export function validSave(s) {
  const int = (n, l, h) => Number.isInteger(n) && n >= l && n <= h;
  const item = (id) => int(id, 0, ITEMS.length - 1);
  if (
    !s ||
    s.v !== 2 ||
    !int(s.lootSeed, 1, 4294967295) ||
    !int(s.training, 0, 1000000000) ||
    s.training % 3 !== 0 ||
    typeof s.gearBought !== 'boolean' ||
    !Array.isArray(s.bag) ||
    s.bag.length > 512 ||
    !s.bag.every(item) ||
    !int(s.mode, 0, 2) ||
    !int(s.starter, 0, 2) ||
    !int(s.wave, 0, 9999999) ||
    !int(s.seed, 1, 4294967295) ||
    !['prep', 'result', 'victory', 'defeat'].includes(s.phase) ||
    !int(s.level, 4, 8) ||
    !int(s.xp, 0, Math.max(0, levelCost(s) - 1)) ||
    !int(s.hearts, 0, MODES[s.mode].hearts) ||
    !int(s.gold, 0, 1000000000) ||
    !int(s.uid, 4, 1000000000) ||
    !['won', 'merges', 'bought', 'spent', 'losses'].every((k) => int(s[k], 0, 1000000000)) ||
    ![s.free, s.locked].every((v) => typeof v === 'boolean') ||
    !Array.isArray(s.shop) ||
    s.shop.length !== 5 ||
    !s.shop.every((i) => i === null || int(i, 0, 23)) ||
    !Array.isArray(s.relics) ||
    s.relics.length > RELICS.length ||
    new Set(s.relics).size !== s.relics.length ||
    !s.relics.every((i) => int(i, 0, 11)) ||
    !Array.isArray(s.roster) ||
    !s.roster.length
  )
    return false;
  if (
    s.roster.some(
      (u) =>
        !u ||
        !Array.isArray(u.gear) ||
        u.gear.length > GEAR_SLOTS ||
        !u.gear.every(item) ||
        !int(u.id, 0, 23) ||
        !int(u.star, 1, 3) ||
        !int(u.pos, HALF, FIELD + SLOTS - 1) ||
        !int(u.uid, 1, s.uid)
    )
  )
    return false;
  if (
    ['uid', 'pos'].some((k) => new Set(s.roster.map((u) => u[k])).size !== s.roster.length) ||
    active(s).length > cap(s)
  )
    return false;
  if (s.phase !== 'prep' && !s.last) return false;
  if (s.last) {
    const a = s.last;
    if (
      !int(a.wave, 0, 9999999) ||
      (a.loot !== null && !int(a.loot, 0, 5)) ||
      (a.extra !== 0 && (a.extra !== 2 || a.loot !== null)) ||
      (!a.win && (a.extra !== 0 || a.loot !== null)) ||
      typeof a.win !== 'boolean' ||
      !int(a.bounty, 0, 50) ||
      !int(a.bonus, 0, 3) ||
      !Number.isFinite(a.time) ||
      !Array.isArray(a.units) ||
      a.units.length > 20 ||
      a.units.some(
        (u) =>
          !u ||
          typeof u.enemy !== 'boolean' ||
          !int(u.id, 0, C.length - 1) ||
          !int(u.star, 1, 3) ||
          !['damage', 'healing', 'blocked', 'taken', 'hp', 'max', 'skillDamage', 'casts', 'shielding'].every(
            (k) => Number.isFinite(u[k])
          )
      )
    )
      return false;
  }
  if (
    s.reward &&
    (!['relic', 'friend'].includes(s.reward.type) ||
      !Array.isArray(s.reward.items) ||
      s.reward.items.length > 3 ||
      !s.reward.items.every((i) => int(i, 0, s.reward.type === 'friend' ? 23 : 11)))
  )
    return false;
  return true;
}
