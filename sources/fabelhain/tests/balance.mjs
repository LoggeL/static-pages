// Rollout with legal game actions only. The players never inspect a future roll
// or a simulated combat result when choosing their moves.
// npm run balance -- 100   (games per mode and strategy)
// MODE=1 PLAYER=plan START=0 npm run balance -- 200
// PLAYER=wyrm opts into the Himmelswyrm and spell gear stress test.
// GEAR=0 disables crafting, purchases and equipping for a comparison run.
import { pathToFileURL } from 'node:url';
import { GEAR_SLOTS, ITEMS, recipe, combine, dismantle, equip, unequip } from '../src/gear.js';
import { CREATURES as C, FIELD, WAVES, MODES, STARS, TYPES, waveAt } from '../src/data.js';
import * as G from '../src/game.js';
import { simulate, dist } from '../src/combat.js';

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const sortBy = (fn) => (a, b) => fn(b) - fn(a);
const sum = (list, fn) => list.reduce((n, x) => n + fn(x), 0);
const format = (n, digits = 1) => n.toFixed(digits);
const pct = (n, d) => (d ? format((100 * n) / d) + '%' : '   ·');
const pad = (s, n = 6) => String(s).padStart(n);
const unitPower = (u) => STARS[u.star] * (1 + C[u.id].cost * 0.15);
const onField = (u) => u.pos < FIELD;
const hasRoom = (s) => G.active(s).length < G.cap(s);
const slots = (s) =>
  s.shop
    .map((id, i) => ({ id, i }))
    .filter((x) => x.id !== null && C[x.id].cost <= s.gold && G.fits(s, x.id));

function match(id, team) {
  const c = C[id];
  if (team.some((x) => x.id === id)) return 0;
  const ids = [...new Set(team.map((u) => u.id))];
  const sameRole = ids.filter((i) => C[i].role === c.role).length;
  const sameType = ids.filter((i) => C[i].element === c.element).length;
  return (sameRole % 2 ? 1 : 0) + (sameType ? 1 : 0);
}

// Occasional buyer. Take the highlighted upgrade, fill open slots,
// pick up a single extra copy and invest in team size every other wave.
// Only reroll a shop after a loss or if the roll is free.
function casual(s, rng) {
  if (s.free || (s.last && !s.last.win)) G.reroll(s);
  for (const x of slots(s)) if (G.owned(s, x.id) === 2) G.buy(s, x.i);
  const fill = G.sample(
    rng,
    slots(s).filter((x) => !G.copies(s, x.id)),
    2
  );
  for (const x of fill) if (hasRoom(s)) G.buy(s, x.i);
  const target = G.pick(
    rng,
    slots(s).filter((x) => G.copies(s, x.id))
  );
  if (target) G.buy(s, target.i);
  if ((s.level < 8 || s.wave >= WAVES.length) && (s.wave % 2 === 1 || (s.last && !s.last.win))) G.raise(s);
  for (const u of s.roster.filter((x) => !onField(x)).sort(sortBy(unitPower))) {
    if (hasRoom(s)) G.move(s, u.uid, G.firstField(s, u.id));
  }
}

// A collector upgrades the current team, picks a useful-looking extra monster
// for an empty slot and mostly relies on automatic placement.
function basics(s) {
  const list = slots(s);
  const deployed = G.active(s);
  const score = (id) => 3 * match(id, deployed) + C[id].cost + Number(C[id].role === 7);
  const merges = list.filter((x) => G.owned(s, x.id) === 2);
  for (const x of merges) G.buy(s, x.i);
  const extras = slots(s)
    .filter((x) => !G.copies(s, x.id))
    .sort(sortBy((x) => score(x.id)));
  for (const x of extras) if (hasRoom(s)) G.buy(s, x.i);
  if (!hasRoom(s) && s.gold >= 5 && s.level < 8) G.raise(s);
  for (const x of slots(s)) if (G.copies(s, x.id) > 0) G.buy(s, x.i);
  if (s.free || s.gold >= 6) {
    G.reroll(s);
    for (const x of slots(s)) if (G.copies(s, x.id) > 0 || hasRoom(s)) G.buy(s, x.i);
  }
  for (const u of s.roster.filter((x) => !onField(x)).sort(sortBy(unitPower))) {
    const weakest = G.active(s).sort((a, b) => unitPower(a) - unitPower(b))[0];
    if (hasRoom(s)) G.move(s, u.uid, G.firstField(s, u.id));
    else if (u.star > weakest.star) G.move(s, u.uid, weakest.pos);
  }
}

// A planner balances front line, damage dealers and support. Prefer the
// current team until a purchase offers a better long-term replacement.
function merit(s, u, foes = waveAt(s.wave).foes) {
  const c = C[u.id];
  const edge =
    sum(foes, (x) =>
      TYPES[c.element].strong === C[x.id].element ? 1 : TYPES[C[x.id].element].strong === c.element ? -0.8 : 0
    ) / foes.length;
  return Math.sqrt((c.hp * c.atk) / c.delay) * STARS[u.star] * (1 + 0.17 * edge);
}
function priority(s, id) {
  const team = G.active(s);
  const c = C[id];
  const n = G.copies(s, id);
  const tank = team.filter((u) => C[u.id].role === 7).length;
  const help = team.filter((u) => C[u.id].role === 9).length;
  if (n % 3 === 2) return 50 + n;
  if (n === 1 || n === 7) return 28 + merit(s, { id, star: 1 });
  if (n >= 3) return 12 + Math.max(0, 5 - c.cost) + n;
  let points = match(id, team) * 3 + merit(s, { id, star: 1 }) * 1.7;
  if (c.role === 7 && tank < 2) points += 5;
  if (c.role === 9 && !help && team.length >= 4) points += 5;
  if (team.length < G.cap(s)) points += 21;
  return points;
}
function arrange(s) {
  const foes = waveAt(s.wave).foes;
  const power = new Map(s.roster.map((u) => [u, merit(s, u, foes)]));
  const pool = s.roster.slice(),
    chosen = [],
    limit = Math.min(G.cap(s), pool.length);
  for (let i = 0; i < limit; i++) {
    const candidate = (u) => {
      const c = C[u.id];
      const sameRole = chosen.filter((x) => C[x.id].role === c.role).length;
      const duplicate = chosen.some((x) => x.id === u.id);
      const roleBonus =
        c.role === 7 && sameRole < 2 ? 0.72 : c.role === 9 && !sameRole && limit >= 5 ? 0.68 : 0;
      const synergy = match(u.id, chosen) * 0.51;
      return power.get(u) + roleBonus + synergy - (duplicate ? 0.88 : 0);
    };
    pool.sort(sortBy(candidate));
    chosen.push(pool.shift());
  }
  for (const u of chosen)
    if (!onField(u)) {
      const replacement = G.active(s).find((x) => !chosen.includes(x));
      G.move(s, u.uid, replacement?.pos ?? G.firstField(s, u.id));
    }
  // Opposite teams meet in the centre. Split the rear line to avoid splash.
  const front = [24, 22, 25, 23, 26, 21, 27, 31, 29];
  const middle = [29, 32, 31, 30, 28, 33, 34, 37, 39];
  const back = [37, 39, 35, 41, 38, 36, 40, 30, 32];
  const used = new Set();
  const boss = foes.find((u) => C[u.id].boss)?.id;
  function spacing(p) {
    // Match the visible pattern: avoid the busiest lanes, spread out during
    // roots or lightning, and prefer back rows against short-range quakes.
    if (boss === 25) return 7 * countUsed((q) => p % 7 === q % 7);
    if (boss === 30) return 3 * countUsed((q) => Math.floor(p / 7) === Math.floor(q / 7));
    if (boss === 24 || boss === 31) return 3 * countUsed((q) => dist(p, q) <= (boss === 24 ? 1 : 2));
    return 0;
  }
  const countUsed = (pred) => [...used].filter(pred).length;
  for (const u of chosen.sort(sortBy((u) => (C[u.id].role === 7 ? 4 : C[u.id].range === 1 ? 3 : 2)))) {
    const line = C[u.id].range === 1 ? front : C[u.id].range === 2 ? middle : back;
    const pos = line
      .filter((p) => !used.has(p))
      .sort((a, b) => line.indexOf(a) + spacing(a) - line.indexOf(b) - spacing(b))[0];
    if (u.pos !== pos) G.move(s, u.uid, pos);
    used.add(pos);
  }
}
function freeBench(s) {
  // A full bench can make every purchase impossible. Keep the two copies
  // needed for an imminent evolution and sell a spare single of low value.
  if (G.firstBench(s) !== -1) return;
  const waiting = s.roster.filter((u) => !onField(u) && u.star === 1 && G.owned(s, u.id) === 1);
  const low = waiting.sort((a, b) => G.copies(s, a.id) - G.copies(s, b.id) || unitPower(a) - unitPower(b))[0];
  if (low) G.sell(s, low.uid);
}
function plan(s, rng, gearEnabled) {
  freeBench(s);
  // Buy all direct upgrades first, then time XP purchases to avoid paying
  // twice when passive XP will give the next level anyway.
  for (const x of slots(s)) if (G.owned(s, x.id) === 2) G.buy(s, x.i);
  const aim = s.wave <= 1 ? 5 : s.wave <= 5 ? 6 : s.wave <= 9 ? 7 : 8;
  const need = G.levelCost(s) - s.xp;
  const cashOut = waveAt(s.wave).boss || !s.last?.win || s.wave >= 12;
  if (s.level < aim && need > 0 && (need <= s.gold || cashOut || s.gold > 12)) {
    while (s.level < aim && s.gold >= 4 && (s.gold >= 7 || cashOut || need <= 4)) {
      if (!G.raise(s)) break;
    }
  }
  // Equip active carries early. Once the regular campaign ends, keep spare
  // cash for interest and spend surplus on permanent training, not rerolls.
  const endless = s.wave >= WAVES.length;
  const bank = endless
    ? Math.min(30, 2 * (s.wave - WAVES.length + 2))
    : cashOut
      ? 0
      : s.wave < 3
        ? 2
        : s.wave < 10
          ? 8
          : 4;
  if (gearEnabled && s.wave >= 4 && s.wave < WAVES.length && s.gold >= bank + 6) G.buyGear(s);
  for (let roll = 0; roll < 8; roll++) {
    for (let i = 0; i < 5; i++) {
      const list = slots(s)
        .filter((x) => hasRoom(s) || G.copies(s, x.id) > 0)
        .sort(sortBy((x) => priority(s, x.id)));
      if (!list.length) break;
      const x = list[0],
        copies = G.copies(s, x.id);
      if (!hasRoom(s) && copies % 3 !== 2) {
        if (s.gold - C[x.id].cost < bank && copies !== 1 && copies !== 7) break;
      }
      if (!G.buy(s, x.i)) break;
    }
    if (!s.free && (s.gold < bank + 4 || endless || (!cashOut && roll >= 1))) break;
    if (!G.reroll(s)) break;
  }
  arrange(s);
  if (endless) {
    for (let i = 0; i < 20 && s.level === 8 && s.gold >= bank + 4; i++) if (!G.raise(s)) break;
  }
}

// Optional stress case. Keep copies of Himmelswyrm from wave 11 onward,
// then recover magic components for a Mondkette and two Astralkugeln.
function wyrm(s, rng, gearEnabled) {
  const slot = s.shop.indexOf(21);
  if (s.wave >= 10 && slot >= 0 && G.copies(s, 21) < 9) G.buy(s, slot);
  plan(s, rng, gearEnabled);
  const dragon = s.roster.find((u) => u.id === 21 && u.star >= 2);
  if (!dragon) return;
  if (!onField(dragon)) {
    const replace = G.active(s)
      .filter((u) => u.star <= dragon.star && C[u.id].role !== 7)
      .sort((a, b) => a.star - b.star || C[a.id].cost - C[b.id].cost)[0];
    if (!replace) return;
    G.move(s, dragon.uid, replace.pos);
  }
  if (dragon.pos !== 38) G.move(s, dragon.uid, 38);
  const desired = [recipe(4, 5), recipe(4, 4), recipe(4, 4)];
  if (!gearEnabled || desired.every((id, i) => dragon.gear[i] === id)) return;
  const hasMagic = (id) => ITEMS[id].parts?.some((part) => part === 4 || part === 5);
  for (const u of s.roster)
    for (let k = u.gear.length - 1; k >= 0; k--)
      if (u === dragon || hasMagic(u.gear[k])) unequip(s, u.uid, k);
  for (let i = s.bag.length - 1; i >= 0; i--) if (hasMagic(s.bag[i])) dismantle(s, i);
  for (const id of desired) {
    const [a, b] = ITEMS[id].parts;
    const x = s.bag.indexOf(a),
      y = s.bag.lastIndexOf(b);
    if (x < 0 || y < 0 || x === y) continue;
    const result = combine(s, x, y);
    if (!result || !equip(s, dragon.uid, result.index))
      throw Error('Ausrüstung für Himmelswyrm fehlgeschlagen');
  }
}

function choose(s, rng, smart) {
  if (!s.reward) return undefined;
  const ids = s.reward.items.slice();
  if (s.reward.type === 'relic') {
    // Team size and team-wide buffs are useful throughout the journey.
    const preferred = [4, 6, 10, 8, 0, 9, 5, 11, 1, 7, 3, 2];
    return smart ? ids.sort((a, b) => preferred.indexOf(a) - preferred.indexOf(b))[0] : G.pick(rng, ids);
  }
  const options = ids.filter((id) => G.fits(s, id));
  const score = (id) => (smart ? priority(s, id) : G.owned(s, id) * 4 + C[id].cost);
  const id = options.sort(sortBy(score))[0];
  return id === undefined || (!hasRoom(s) && !G.copies(s, id)) ? -2 : id;
}

// Heuristic weights, not combat multipliers. New equipment is evaluated on
// its visible bonuses. A guardian favours health, a healer faster spell casts.
const weights = {
  6: {
    hp: 0.7,
    atk: 1.3,
    speed: 1.25,
    skill: 0.45,
    shield: 0.65,
    crit: 0.75,
    drain: 1.4,
    mana: 0.27,
    energy: 1.6,
  },
  7: {
    hp: 1.5,
    atk: 0.55,
    speed: 0.85,
    skill: 0.4,
    shield: 1.2,
    crit: 0.35,
    drain: 0.5,
    mana: 0.35,
    energy: 1.9,
  },
  8: {
    hp: 0.55,
    atk: 1.25,
    speed: 1.2,
    skill: 0.85,
    shield: 0.6,
    crit: 0.6,
    drain: 0.95,
    mana: 0.52,
    energy: 2.7,
  },
  9: {
    hp: 0.6,
    atk: 1.25,
    speed: 1.2,
    skill: 1.15,
    shield: 0.6,
    crit: 0.25,
    drain: 0.3,
    mana: 0.48,
    energy: 3,
  },
};
const gearValue = ITEMS.map((item) =>
  Object.fromEntries(
    Object.entries(weights).map(([role, weight]) => [
      role,
      sum(Object.entries(item.stats), ([key, n]) => weight[key] * n),
    ])
  )
);
const useGear = (s, player) => {
  const party = G.active(s);
  if (player === 'locker') {
    for (let i = 0, n = s.bag.length; i < n; i++) {
      const holder = party
        .filter((u) => u.gear.length < GEAR_SLOTS)
        .sort((a, b) => a.gear.length - b.gear.length)[0];
      if (!holder) break;
      if (!equip(s, holder.uid, 0)) throw Error('Anlegen fehlgeschlagen');
    }
    return;
  }
  // Recover items from reserves and collect components for crafting.
  for (const u of s.roster)
    for (let i = u.gear.length - 1; i >= 0; i--) {
      if (onField(u) && ITEMS[u.gear[i]].parts) continue;
      if (!unequip(s, u.uid, i)) throw Error('Ablegen fehlgeschlagen');
    }
  const available = party.filter((u) => u.gear.length < GEAR_SLOTS);
  if (!available.length) return;
  // Always fuse a pair. The planner selects the recipe with the best match.
  for (let n = Math.floor(s.bag.length / 2); n > 0; n--) {
    let pair,
      best = -1;
    for (let i = 0; i < s.bag.length; i++)
      for (let j = i + 1; j < s.bag.length; j++) {
        const id = recipe(s.bag[i], s.bag[j]);
        if (id < 0) continue;
        const score =
          player === 'plan'
            ? Math.max(...available.map((u) => gearValue[id][C[u.id].role] * unitPower(u)))
            : 1;
        if (score > best) {
          best = score;
          pair = [i, j];
        }
      }
    if (!pair) break;
    if (!combine(s, ...pair)) throw Error('Schmieden fehlgeschlagen');
  }
  for (let n = s.bag.length; n > 0; n--) {
    const id = s.bag[0];
    const value = (u) =>
      ((player === 'plan' ? gearValue[id][C[u.id].role] : 1) * unitPower(u)) / (1 + u.gear.length * 0.2);
    const holder = available.filter((u) => u.gear.length < GEAR_SLOTS).sort(sortBy(value))[0];
    if (!holder) break;
    if (!equip(s, holder.uid, 0)) throw Error('Ausrüstung konnte nicht zugewiesen werden');
  }
};

export const players = { locker: casual, basis: basics, plan, wyrm };
export function roundStats(limit = WAVES.length) {
  return Array.from({ length: limit }, () => ({
    total: 0,
    first: 0,
    firstWins: 0,
    wins: 0,
    seconds: 0,
    stars: 0,
    maxed: 0,
    gold: 0,
    size: 0,
    timeouts: 0,
    items: 0,
    forged: 0,
    trained: 0,
    relics: 0,
    margin: 0,
    healing: 0,
    blocked: 0,
    taken: 0,
  }));
}
function observe(played, s, result, first) {
  const party = G.active(s),
    items = party.flatMap((u) => u.gear);
  const own = result.units.filter((u) => !u.enemy);
  if (first) {
    played.first++;
    played.firstWins += +result.win;
  }
  played.total++;
  played.seconds += result.time / 1000;
  played.wins += +result.win;
  played.gold += s.gold;
  played.size += party.length;
  played.stars += sum(party, (u) => u.star) / party.length;
  played.maxed += party.filter((u) => u.star === 3).length;
  played.items += items.length;
  played.forged += items.filter((id) => ITEMS[id].parts).length;
  played.trained += s.training;
  played.relics += s.relics.length;
  played.margin += sum(own, (u) => u.hp) / sum(own, (u) => u.max);
  played.healing += sum(own, (u) => u.healing);
  played.blocked += sum(own, (u) => u.blocked);
  played.taken += sum(own, (u) => u.taken);
  if (result.time >= 45000) played.timeouts++;
}

// Optional checkpoints let expedition.mjs validate and restore real saves
// between actions. The game itself owns all payouts and transition rules.
export function run({ seed, mode, starter, player, rounds, gear = true, checkpoint, verbose = false }) {
  let s = G.fresh(seed, mode, starter);
  const strategy = player === 'wyrm' ? 'plan' : player;
  const rng = { seed: (seed ^ 0x14891b2d) >>> 0 || 1 };
  const save = (step) => {
    if (checkpoint) s = checkpoint(step, s);
  };
  const limit = rounds.length;
  let last = -1,
    fights = 0;
  save('start');
  while (s.phase === 'prep' && s.won < limit) {
    if (++fights > limit + MODES[mode].hearts) throw Error('Zu viele Kämpfe');
    players[player](s, rng, gear);
    if (player === 'basis' && s.level === 8 && s.wave >= WAVES.length && s.gold >= 4) G.raise(s);
    if (gear) useGear(s, strategy);
    save('ready');
    if (!G.validSave(s) || !G.active(s).length) throw Error('Ungültiger Zug in Welle ' + (s.wave + 1));
    const r = simulate(s, false);
    observe(rounds[s.wave], s, r, last !== s.wave);
    last = s.wave;
    if (verbose)
      console.log(
        pad(s.wave + 1, 3),
        r.win ? ' + ' : ' - ',
        format(r.time / 1000) + 's',
        s.gold + 'G',
        '|',
        G.active(s)
          .map((u) => C[u.id].name + u.star + '[' + u.gear.join(',') + ']')
          .join(' '),
        '|',
        s.relics.join(',')
      );
    if (!G.finish(s, r)) throw Error('Kampfabschluss abgelehnt');
    save('report');
    if (s.won >= limit || s.phase === 'defeat') break;
    if (s.phase === 'victory') {
      if (!G.endless(s)) throw Error('Endlosmodus nicht gestartet');
      save('endless');
    } else {
      if (!G.advance(s, choose(s, rng, strategy === 'plan'))) throw Error('Belohnung abgelehnt');
      save('next');
    }
  }
  if (s.won !== limit && s.phase !== 'defeat') throw Error('Vorzeitiger Abbruch in Welle ' + (s.wave + 1));
  return s;
}

export function printRounds(stats) {
  // Healing restores missing HP, whereas shields absorb damage before it
  // reaches HP. Use separate denominators to keep those effects distinct.
  console.log(
    'Nr. erreicht    Sieg   sofort  Sek.  Team  Sterne   ★★★  Gold    Teile  Kombi  Training  Relikte   Rest-LP  Limit  Geheilt  Blockiert'
  );
  for (const [i, w] of stats.entries()) {
    if (!w.total) break;
    const avg = (k, width = 6) => pad(format(w[k] / w.total, 2), width);
    console.log(
      pad(i + 1, 3),
      pad(w.first),
      pad(pct(w.wins, w.total), 8),
      pad(pct(w.firstWins, w.first)),
      avg('seconds'),
      avg('size'),
      avg('stars'),
      avg('maxed'),
      avg('gold'),
      avg('items'),
      avg('forged'),
      avg('trained', 8),
      avg('relics', 7),
      pad(pct(w.margin, w.total), 8),
      pad(w.timeouts, 4),
      pad(pct(w.healing, w.taken), 8),
      pad(pct(w.blocked, w.taken + w.blocked), 9),
      waveAt(i).name
    );
  }
}
export function selections(names = process.env.PLAYER ? [process.env.PLAYER] : ['locker', 'basis', 'plan']) {
  const result = [];
  for (const [mode] of MODES.entries()) {
    if (process.env.MODE !== undefined && mode !== Number(process.env.MODE)) continue;
    for (const player of names) {
      if (!Object.hasOwn(players, player)) throw Error('Unbekannter Spieler ' + player);
      if (process.env.PLAYER && process.env.PLAYER !== player) continue;
      result.push({ mode, player, gear: process.env.GEAR !== '0' });
    }
  }
  if (!result.length) throw Error('Unbekannter Modus oder Spieler');
  return result;
}
export function sample(index) {
  const seed = (Number(process.env.SEED ?? 0x9e3779b1) + Math.imul(index, 0x9e3779b1)) >>> 0;
  const starter = Number(process.env.START ?? index % G.STARTS.length);
  if (!G.STARTS[starter]) throw Error('Unbekanntes Startteam');
  return { seed, starter };
}
function main() {
  const n = clamp(parseInt(process.argv[2], 10) || 100, 1, 10000);
  for (const profile of selections()) {
    const rounds = roundStats();
    const wins = G.STARTS.map(() => 0),
      games = G.STARTS.map(() => 0);
    let waves = 0;
    for (let i = 0; i < n; i++) {
      const { seed, starter } = sample(i);
      const s = run({ seed, starter, ...profile, rounds, verbose: n === 1 && !process.env.SUMMARY });
      games[starter]++;
      wins[starter] += Number(s.phase === 'victory');
      waves += s.won;
    }
    console.log(
      '\n' + MODES[profile.mode].name,
      profile.player,
      profile.gear ? 'mit Ausrüstung' : 'ohne Ausrüstung',
      n + ' Partien',
      pct(
        sum(wins, (n) => n),
        n
      ) + ' geschafft',
      format(waves / n) + ' Wellen',
      G.STARTS.map((v, i) => v.name + ' ' + pct(wins[i], games[i])).join(', ')
    );
    if (!process.env.SUMMARY) printRounds(rounds);
  }
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
