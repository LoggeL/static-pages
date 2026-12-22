import { CLASSES } from '../ship/classes.js';
import { WEAPONS } from '../sim/weapons.js';

/** Rough fighting value of a class; a plain corvette is 1. Budgets of waves and yard prices are made of these. */
export const WORTH = { corvette: 1, frigate: 1.8, destroyer: 2.8, lancer: 5.2, cruiser: 5, carrier: 5, battleship: 8.5, freighter: 0, bastion: 18, dock: 1, habitat: 0, refinery: 1 };
/** Upgrade factors that bring a station down (or up) to a wanted fighting value: partly manned, magazines half full. */
export function manned(id, want) { const f = Math.min(1.1, Math.max(.16, want / (WORTH[id] || 8))); return { shield: f, reload: Math.min(1, f * 1.1), missiles: Math.max(.2, f), armor: .5 + .5 * Math.min(1, f) }; }
export const worth = (list) => list.reduce((s, x) => s + (WORTH[x.classId || x] ?? 2), 0);

const NAMES = [
  ['Aldebaran', 'Elbe', 'Taunus', 'Vesta', 'Kopernikus', 'Nordstern', 'Hanse', 'Weser', 'Atair', 'Rhön', 'Pallas', 'Kepler', 'Oder', 'Wega'],
  ['Karkow', 'Sable', 'Morrigan', 'Tyrann', 'Obsidian', 'Drakon', 'Varga', 'Kestrel', 'Zenobia', 'Marduk', 'Pravda', 'Vulkan', 'Hekate', 'Borealis', 'Sirin', 'Krait', 'Tamerlan', 'Nemesis', 'Volga', 'Arges', 'Styx', 'Oberon', 'Kobalt', 'Moloch'],
];
export const FREIGHTERS = ['Hilda', 'Emma Reuter', 'Bergen', 'Santa Clara', 'Margarethe', 'Lofoten'];
export const nameOf = (side, i) => { const l = NAMES[side], n = Math.floor(i / l.length); return l[i % l.length] + (n ? ` ${['II', 'III', 'IV', 'V'][Math.min(n, 4) - 1]}` : ''); };
export const SKILL = { easy: .3, normal: .58, hard: .85 };
/** How strong the enemy is compared with a normal game. */
export const PUSH = { easy: .72, normal: 1, hard: 1.14 };

/** Stronger shields for the player's ship outside the campaign, which has its own upgrades: nobody wants to lose the flagship in the first exchange. Light ships get more of it. */
const FLAG = { easy: .6, normal: .4, hard: .2 };
export const flagship = (o) => ({ shield: 1 + (FLAG[o.difficulty] ?? .4) * (WORTH[o.ship] < 3 ? 1.6 : 1) });

/** Is a class there and are all its guns known? */
export const armed = (id) => !!CLASSES[id] && (CLASSES[id].turrets || []).every((t) => WEAPONS[t.t]);

/** Ships worth about `budget`, big ones first, at most `max`. A small random share decides how the budget is cut up. */
export function compose(budget, r, { max = 5, allow = ['battleship', 'cruiser', 'lancer', 'carrier', 'destroyer', 'frigate', 'corvette'], top = 1 } = {}) {
  const can = allow.filter((id) => armed(id) && !CLASSES[id].station && !CLASSES[id].noncombat).sort((a, b) => WORTH[b] - WORTH[a]), out = []; let left = Math.max(.8, budget);
  while (left > .55 && out.length < max) {
    const slots = max - out.length, need = left / slots, fits = can.filter((id) => WORTH[id] <= left * top + .35 && !(id === 'carrier' && (!out.length || out.includes('carrier'))));
    if (!fits.length) { if (!out.length) out.push(can.at(-1)); break; }
    // big enough that the rest still fits into the free places
    const good = fits.filter((id) => WORTH[id] >= need * .8), from = good.length ? good : [fits[0]], id = from[Math.floor(r() * from.length)]; out.push(id); left -= WORTH[id];
  }
  return out.sort((a, b) => WORTH[b] - WORTH[a]);
}

/** German count of ships for the radio: "ein Kreuzer, zwei Korvetten". */
const FORMS = {
  corvette: ['eine Korvette', 'Korvetten'], frigate: ['eine Fregatte', 'Fregatten'], destroyer: ['ein Zerstörer', 'Zerstörer'], cruiser: ['ein Kreuzer', 'Kreuzer'], lancer: ['ein Lanzenkreuzer', 'Lanzenkreuzer'],
  carrier: ['ein Träger', 'Träger'], battleship: ['ein Schlachtschiff', 'Schlachtschiffe'], freighter: ['ein Frachter', 'Frachter'],
};
const NUM = ['', '', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht'];
export function shipList(ids) {
  const n = new Map(); for (const id of ids) n.set(id, (n.get(id) || 0) + 1);
  const l = [...n].map(([id, k]) => { const f = FORMS[id] || [`ein ${CLASSES[id]?.kind || 'Schiff'}`, CLASSES[id]?.kind || 'Schiffe']; return k === 1 ? f[0] : `${NUM[k] || k} ${f[1]}`; });
  return l.length > 1 ? `${l.slice(0, -1).join(', ')} und ${l.at(-1)}` : l[0] || 'nichts';
}
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
