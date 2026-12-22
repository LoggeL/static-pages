import { campaignBrief, planCampaign } from './campaign.js';
import { MAPS } from './maps.js';
import { CLASSES } from './ship/classes.js';
import { SCRIPTS, planOf, station } from './missions/modes.js';
import { planTraining } from './missions/training.js';
import { SKILL, WORTH, compose, flagship, manned, nameOf, worth } from './missions/forces.js';

export { nameOf, SKILL };

/** A full battle fleet. The player's ship takes the place of the one it resembles most, so both sides always bring about the same. */
const FLEET = ['battleship', 'carrier', 'cruiser', 'destroyer', 'corvette', 'corvette'];
/** Swaps of equal worth for the enemy, one of them now and then. */
const SWAPS = [[['cruiser'], ['lancer']], [['destroyer'], ['frigate', 'corvette']], [['corvette', 'corvette'], ['frigate']]];
const without = (list, id) => { let k = list.indexOf(id); if (k < 0) list.forEach((x, i) => { if (k < 0 || Math.abs(WORTH[x] - WORTH[id]) <= Math.abs(WORTH[list[k]] - WORTH[id])) k = i; }); return list.filter((_, i) => i !== k); };
const FLEETS = {
  duel: { friend: () => [], foe: (id) => [id === 'carrier' || id === 'lancer' ? 'cruiser' : id] },
  squadron: { friend: () => ['destroyer', 'corvette'], foe: (id) => ({ corvette: ['destroyer', 'corvette', 'corvette'], frigate: ['destroyer', 'frigate', 'corvette'], destroyer: ['destroyer', 'destroyer', 'corvette'], cruiser: ['cruiser', 'destroyer', 'corvette'], lancer: ['cruiser', 'destroyer', 'corvette'], battleship: ['battleship', 'destroyer', 'frigate'] }[id] || [id, 'destroyer', 'corvette']) },
  fleet: { friend: (id) => without(FLEET, id), foe: (id, r) => { let l = FLEET; const w = SWAPS[Math.floor(r() * SWAPS.length * 2)]; if (w) { for (const x of w[0]) l = without(l, x); l = [...l, ...w[1]]; } return [...l].sort((x, y) => WORTH[y] - WORTH[x]); } },
};

/** What the menu offers. `brief` is read while the battle loads. */
export const MODES = {
  battle: { name: 'Gefecht', start: 'Gefecht starten', text: 'Zwei Verbände treffen aufeinander. Wer übrig bleibt, gewinnt.' },
  defend: { name: 'Stationsverteidigung', start: 'Auftrag starten', text: 'Halte eine eigene Station gegen mehrere Wellen, bis der Entsatz kommt.',
    brief: ['Die Station Arkona deckt den Zugang zu diesem System. Die Aufklärung meldet mehrere Angriffsgruppen, die nacheinander aus verschiedenen Richtungen springen.', 'Der Kreuzer Nordstern ist als Entsatz unterwegs. Halt die Station, bis er eintrifft, oder schlag vorher alle Wellen ab.', 'Bleib in Reichweite der Stationsgeschütze. Jede Welle wird mit ihrer Richtung angekündigt.'] },
  assault: { name: 'Stationssturm', start: 'Auftrag starten', text: 'Brich eine feindliche Station, bevor ihre Verstärkung eintrifft.',
    brief: ['Von der Station Ostrog aus versorgt der Gegner seine Schiffe. Sie hat schwere Geschütze nach allen Seiten, starke Schilde und eigenes Geleit.', 'Schalte die Station aus oder nimm sie mit einem Enterkommando. Nach zweieinhalb Minuten rechnet die Aufklärung mit der ersten Verstärkung.', 'Greif ein einzelnes Schildsegment an und bleib an dieser Seite, statt die Station zu umkreisen.'] },
  convoy: { name: 'Geleitzug', start: 'Auftrag starten', text: 'Bring Frachter durch mehrere Hinterhalte zum Sprungpunkt.',
    brief: ['Ein Geleitzug mit Ersatzteilen und Reaktorstoff muss durch dieses System zum Sprungpunkt. Die Frachter sind langsam und fast unbewaffnet.', 'Unterwegs ist mit Überfällen zu rechnen. Mindestens die Hälfte der Frachter muss durchkommen.', 'Bleib dicht am Geleitzug. Am Sprungpunkt brauchen die Antriebe noch eine Viertelminute zum Laden.'] },
  survival: { name: 'Letzter Stand', start: 'Auftrag starten', text: 'Wellen ohne Ende, jede stärker als die vorige. Die Werft flickt dich dazwischen.',
    brief: ['Der Rückzug ist abgeschnitten, Entsatz gibt es nicht. Hinter dir liegt nur noch die Werft Tessin.', 'Die Wellen werden mit jedem Mal stärker. Dazwischen repariert und bestückt die Werft jedes Schiff, das langsam längsseits kommt.', 'Gezählt werden die überstandenen Wellen.'] },
  training: { name: 'Übung', start: 'Übung starten', text: 'Ruhiges Gelände mit Zielen und Lektionen, ohne Uhr und ohne Niederlage.',
    brief: ['Vor dir liegen vier Ziele: Anton ohne Schild, Berta mit stehendem Schild, Cäsar auf einer weiten Runde und ein Schwarm Drohnen. Keins davon schießt, solange du es nicht einschaltest.', 'U öffnet die Übungsleiste: Lektionen, Reparatur, Schiffswechsel, echte Gegner.', 'Die Übung endet nie von selbst. Geht dein Schiff verloren, steht es nach drei Sekunden wieder am Start.'] },
};
export const MODE_ORDER = ['battle', 'defend', 'assault', 'convoy', 'survival', 'training'];
export const STATION_CHOICE = [['none', 'Keine'], ['own', 'Eigene'], ['both', 'Beide Seiten']];

/** What the loading screen says: { ship, head, title, text: [sentences], start }. */
export function briefOf(o) {
  if (o.mode === 'campaign') return campaignBrief(o); const m = MODES[o.mode] || MODES.battle;
  return { ship: o.ship, head: `${CLASSES[o.ship].name}, ${MAPS[o.map].name}`, title: m.brief ? m.name : MAPS[o.map].name, text: [...(m.brief || []), MAPS[o.map].effect].filter(Boolean), start: o.mode === 'training' ? 'Übung beginnen' : m.brief ? 'Auftrag beginnen' : 'Gefecht beginnen' };
}

/**
 * Who fights whom. o = { ship, map, size, difficulty, mode, ... } from the menu, env = the map, r = seeded random numbers.
 * Returns {
 *   friends, foes: [{ classId, name, skill?, pos?, quat?, vel?, mods?, tag?, order? }]   without pos they line up at the spawn of their side; friends[0] is the player
 *   stations: [{ classId, side, name, pos, quat }],
 *   arrival?               how the own fleet appears, see docs/arrival.md
 *   reserve: [classId]     classes that may arrive later, built while loading
 *   rules: { check(game) => null | { won, text } }   asked ten times a second
 *   mission?               the Mission in charge, see src/missions/engine.js; src/features/missions.js starts it
 * }
 */
export function planBattle(o, env, r) {
  if (o.mode === 'campaign') return planCampaign(o, env, r);
  if (o.mode === 'training') return planTraining(o, env, r);
  if (SCRIPTS[o.mode]) return planOf(SCRIPTS[o.mode](o, env, r));
  const F = FLEETS[o.size] || FLEETS.squadron, friends = [o.ship, ...F.friend(o.ship)], foes = F.foe(o.ship, r), place = Array.isArray(o.stations) ? null : o.stations || 'none';
  if (o.size !== 'duel') { const half = r() < .5; if (o.difficulty === 'hard') { if (half) foes.push('corvette'); } else if (o.size === 'fleet') { if (half || o.difficulty === 'easy') foes.pop(); } else if (half && o.difficulty !== 'easy' && foes.includes('corvette')) foes[foes.indexOf('corvette')] = 'frigate'; }   // a corvette more or less, the rest is the skill of the crews
  // the own station fights along, so the enemy brings somebody for it
  if (place === 'own') foes.push(...compose(Math.max(4, worth(friends) * .8) * .7, r, { max: 2 }));
  const list = (l, side) => l.map((classId, i) => ({ classId, name: nameOf(side, i), skill: side ? SKILL[o.difficulty] : .6, ...(side || i ? null : { mods: flagship(o) }) }));
  const fort = manned('bastion', Math.max(4, worth(friends) * .8)), stations = place ? [...(place !== 'none' ? [station('bastion', env, 0, 'Arkona', { mods: fort })] : []), ...(place === 'both' ? [station('bastion', env, 1, 'Ostrog', { mods: fort, skill: SKILL[o.difficulty] })] : [])] : o.stations;
  return { friends: list(friends, 0), foes: list(foes, 1), stations, reserve: [], rules: LAST_SHIP };
}

/** The battle ends when one side has no fighting ship left. Freighters and other noncombatants do not count. */
export const LAST_SHIP = {
  check(game) {
    let fr = 0, fo = 0; for (const s of game.world.ships) if (!s.dead && !s.noncombat) { if (s.side) fo++; else fr++; }
    return fo === 0 ? { won: true, text: 'Das Feld gehört uns' } : fr === 0 ? { won: false, text: 'Der Verband ist geschlagen' } : null;
  },
};
