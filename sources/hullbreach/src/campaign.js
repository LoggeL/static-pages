import { CLASSES } from './ship/classes.js';
import { MAPS } from './maps.js';
import { WORTH, armed, nameOf, worth } from './missions/forces.js';
import { planOf } from './missions/modes.js';
import { STORY, ending } from './missions/story.js';

/**
 * The campaign as plain data in localStorage: own ship, escorts with their wear, material, flags of the story.
 * state = { v, difficulty, material, ship: { name, cls, hull, crew, up: { armor: 0..3, ... } }, fleet: [{ id, name, cls, hull, crew }], flags, log: [{ id, won, text, lost, gain, note }], next, lost?, done }
 * After a defeat `state.lost` holds { id, after: state if the player accepts it }; until then the mission can be repeated from where it began.
 */
const KEY = 'hullbreach.campaign', VERSION = 1;
export const MAX_ESCORTS = 5;
export const UPGRADES = {
  armor: { name: 'Panzerung', f: [1, 1.12, 1.24, 1.36], cost: [4, 7, 11] }, shield: { name: 'Schildgeneratoren', f: [1, 1.15, 1.3, 1.45], cost: [4, 7, 11] },
  engine: { name: 'Triebwerke', f: [1, 1.1, 1.2, 1.3], cost: [3, 5, 8] }, reload: { name: 'Ladeautomaten', f: [1, 1.12, 1.24, 1.36], cost: [4, 7, 11] },
  repair: { name: 'Reparaturtrupps', f: [1, 1.3, 1.6, 2], cost: [3, 5, 8] }, missiles: { name: 'Lenkwaffenvorrat', f: [1, 1.25, 1.5, 1.75], cost: [2, 4, 6] },
  torpedoes: { name: 'Torpedovorrat', f: [1, 1.34, 1.67, 2], cost: [2, 4, 6] }, marines: { name: 'Enterkommando', f: [1, 1.4, 1.8, 2.2], cost: [2, 4, 6] },
};
/** class: [price as the own ship, price as an escort, missions done before the yard offers it] */
const YARD = { corvette: [0, 4, 0], frigate: [5, 6, 1], destroyer: [9, 9, 2], cruiser: [15, 15, 3], lancer: [16, 16, 4], carrier: [16, 16, 4], battleship: [25, 26, 6] };
const LEVEL = { easy: 1.2, normal: 1, hard: .9 }, copy = (x) => JSON.parse(JSON.stringify(x));

// --- storage --------------------------------------------------------------------------------------------
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
export function load() {
  try { const s = JSON.parse(store()?.getItem(KEY) || 'null'); return s && s.v === VERSION && s.ship && CLASSES[s.ship.cls] && Array.isArray(s.fleet) && Array.isArray(s.log) ? s : null; } catch { return null; }
}
export function save(s) { try { store()?.setItem(KEY, JSON.stringify(s)); } catch { /* storage may be blocked, the campaign then lasts as long as the page */ } return s; }
export function wipe() { try { store()?.removeItem(KEY); } catch { /* see above */ } }
export const fresh = (difficulty = 'normal') => ({ v: VERSION, difficulty, material: 5, ship: { name: nameOf(0, 0), cls: 'corvette', hull: 1, crew: 1, up: {} }, fleet: [{ id: 1, name: nameOf(0, 1), cls: 'corvette', hull: 1, crew: 1 }], flags: {}, log: [], next: 2, lost: null, done: false });

// --- the way through the story ------------------------------------------------------------------------------
export const storyOf = (id) => STORY.find((m) => m.id === id);
/** Mission to fly next. */
export const current = (s) => (s.done ? null : STORY.find((m) => !s.log.some((l) => l.id === m.id) && (!m.when || m.when(s)) && !(m.final && s.log.length < STORY.findIndex((x) => x.final))) || null);
export const epilogue = (s) => (s.done ? ending(s) : null);
/** What game.start() needs to fly it. */
export function optionsOf(s) { const m = current(s); return { mode: 'campaign', mission: m.id, map: m.map, size: m.size, difficulty: s.difficulty, ship: s.ship.cls, campaign: copy(s) }; }

export function campaignBrief(o) {
  const m = storyOf(o.mission), s = o.campaign; return { ship: o.ship, head: `${s.ship.name}, ${m.place}`, title: m.name, text: [...m.brief(s), MAPS[m.map].effect].filter(Boolean), start: 'Auftrag beginnen' };
}

export function modsOf(ship) { const m = {}; for (const k in ship.up) if (UPGRADES[k]) m[k] = UPGRADES[k].f[ship.up[k]] || 1; return m; }
export function planCampaign(o, env, r) {
  const s = o.campaign, m = storyOf(o.mission), entry = (x, more) => ({ classId: x.cls, name: x.name, skill: .6, tag: 'fleet', hull: x.hull, crew: x.crew, ...more });
  const friends = [entry(s.ship, { cid: 0, mods: modsOf(s.ship) }), ...s.fleet.map((x) => entry(x, { cid: x.id }))];
  // the enemy follows the story for the greater part and the strength of the task force for the rest, so that good housekeeping pays off
  return planOf(m.make(o, env, r, { friends, power: (m.plan * .6 + worth(friends) * .4) * Math.max(.7, .93 ** (s.tries || 0)), state: s }));
}

// --- after a mission ------------------------------------------------------------------------------------------
/** Books the result into a copy of the state. The crews patch up what they can, so nobody starts with less than 72 % of the hull. m = the Mission that has ended. */
export function settle(s, m, id) {
  const won = !!m.result?.won, def = storyOf(id), n = copy(s); n.lost = null; n.tries = 0; const lost = [], notes = [];
  for (const { cid, gone, hull, crew } of m.books) {
    const x = cid ? n.fleet.find((k) => k.id === cid) : n.ship; if (!x) continue;
    if (!gone) { x.hull = Math.min(1, Math.round((hull * .28 + .72) * 100) / 100); x.crew = Math.min(1, Math.round((crew * .6 + .4) * 100) / 100); }
    else if (cid) { n.fleet.splice(n.fleet.indexOf(x), 1); lost.push(x.name); }
    else { x.hull = .72; x.crew = .6; notes.push(`Die ${x.name} wurde schwer beschädigt geborgen.`); }
  }
  let gain = Math.round(def.reward * LEVEL[s.difficulty] * (won ? 1 : .4)), prize = 0; if (won) for (const o of m.objectives) if (o.optional && o.state === 'done') gain += 2;
  for (const id of m.prizes) prize += Math.round((WORTH[id] || 1) * 1.5); if (prize) notes.push(`Prisen bringen ${prize} Material.`);
  def.after?.(n, m, won); const more = def.extra?.(n); if (more) notes.push(more); n.material += gain + prize;
  n.log.push({ id, won, text: def.log[won ? 0 : 1], lost, gain: gain + prize, note: notes.join(' ') }); if (def.final && won) n.done = true;
  // a task force that has been shot to pieces gets replacements, or the campaign would be lost long before its end
  const to = current(n); let sent = [], force = worth([{ classId: n.ship.cls }, ...n.fleet.map((x) => ({ classId: x.cls }))]);
  while (to && n.fleet.length < MAX_ESCORTS && sent.length < 2 && force < to.plan * .72) { const gap = to.plan * .72 - force, id = ['destroyer', 'frigate', 'corvette'].find((x) => armed(x) && WORTH[x] <= gap + 1) || 'corvette', name = spare(n); n.fleet.push({ id: n.next++, name, cls: id, hull: 1, crew: 1 }); force += WORTH[id]; sent.push(`${name} (${CLASSES[id].kind})`); }
  // the rear guard starts from the home yard; without this a lost attack on the gate would lead into a finale that cannot be won
  if (to?.home) { for (const x of [n.ship, ...n.fleet]) x.hull = x.crew = 1; n.log.at(-1).note = [n.log.at(-1).note, 'Die Werft setzt den ganzen Verband instand.'].filter(Boolean).join(' '); }
  if (sent.length) n.log.at(-1).note = [n.log.at(-1).note, `Brandt schickt ${lost.length ? 'Ersatz' : 'Verstärkung'}: ${sent.join(' und ')}.`].filter(Boolean).join(' ');
  if (won) return n;
  const back = copy(s); back.lost = { id, after: def.final ? null : n }; return back;
}
/** A name nobody in this campaign has carried yet. */
function spare(s) { const used = new Set([s.ship.name, 'Nordstern', ...s.fleet.map((x) => x.name), ...s.log.flatMap((l) => l.lost)]); let i = 1; while (used.has(nameOf(0, i))) i++; return nameOf(0, i); }
export const accept = (s) => s.lost?.after || s;
/** Every further attempt meets a slightly weaker enemy, down to 70 %, and the crews had time to repair. No mission can become a dead end. */
const patch = (x) => ({ ...x, hull: Math.min(1, x.hull + .1), crew: Math.min(1, x.crew + .15) });
export const repeat = (s) => ({ ...s, lost: null, tries: (s.tries || 0) + 1, ship: patch(s.ship), fleet: s.fleet.map(patch) });

// --- yard: every function returns the price or null if it cannot be bought, and buys when `go` is set -------------------
const pay = (s, price, go, f) => { if (price === null) return null; if (go) { if (s.material < price) return null; s.material -= price; f(); } return price; };
export const wearOf = (x) => { const w = WORTH[x.cls] || 1; return x.hull > .995 && x.crew > .995 ? null : Math.max(1, Math.ceil((1 - x.hull) * (3 + w * 2.4) + (1 - x.crew) * (.5 + w * .3))); };
export const repair = (s, x, go) => pay(s, wearOf(x), go, () => { x.hull = x.crew = 1; });
export const upgrade = (s, k, go) => { const l = s.ship.up[k] || 0; return pay(s, UPGRADES[k].cost[l] ?? null, go, () => { s.ship.up[k] = l + 1; }); };
export const offers = (s) => Object.keys(YARD).filter((id) => armed(id) && s.log.length >= YARD[id][2]);
/** The old ship is taken in part exchange; upgrades and crew move over. */
export const refit = (s, id, go) => { const p = YARD[id][0], q = YARD[s.ship.cls]?.[0] ?? 0; return pay(s, p <= q ? null : Math.max(2, Math.round(p - q * .6)), go, () => { s.ship.cls = id; s.ship.hull = s.ship.crew = 1; }); };
export const hire = (s, id, go) => pay(s, s.fleet.length >= MAX_ESCORTS ? null : YARD[id][1], go, () => {
  s.fleet.push({ id: s.next++, name: spare(s), cls: id, hull: 1, crew: 1 });
});
