import type { Buff } from './progression'
export interface Relic {
  id: string
  name: string
  effect: string
  kind: 'common' | 'secret' | 'boss'
  buff: Buff
  gift?: { gold?: number; health?: number; refill?: boolean; reroll?: number }
}
function relic(
  id: string,
  name: string,
  effect: string,
  buff: Buff,
  kind: Relic['kind'] = 'common',
  gift?: Relic['gift'],
): Relic {
  return { id, name, effect, buff, kind, gift }
}
export const relics = [
  relic('needle', 'Splitterzahn', 'Stahltürme durchbohren ihre Ziele mit 32 % mehr Schaden.', { steel: 0.32 }),
  relic('hearth', 'Funkenwiege', 'Brennende Gegner nehmen 80 % mehr Brandschaden. Feuertreffer +15 %.', {
    burns: 0.8,
    fire: 0.15,
  }),
  relic(
    'nail',
    'Nagel aus Reif',
    'Reifspitzen bremsen um weitere 12 Prozentpunkte und verursachen +20 % Frostschaden.',
    { slow: 0.12, frost: 0.2 },
  ),
  relic('coil', 'Himmelsleiter', '+35 % Blitzschaden. Alle Türme erhalten +4 % Reichweite.', {
    shock: 0.35,
    range: 0.04,
  }),
  relic('pupil', 'Eulenauge', 'Alle Türme erhalten +14 % Reichweite.', { range: 0.14 }),
  relic(
    'lamb',
    'Warmes Herz',
    'Die Zuflucht erhält 5 zusätzliche Leben. Heilt außerdem sofort 3 Schäden.',
    { life: 5 },
    'common',
    { health: 3 },
  ),
  relic('grace', 'Morgentau', 'Regeneriere nach jeder Welle 1 Leben.', { healing: 1 }),
  relic('rune', 'Knochenwürfel', 'Die Chance auf Volltreffer steigt um 14 Prozentpunkte.', { crit: 0.14 }),
  relic(
    'purse',
    'Goldener Ablass',
    'Nimm sofort 160 Gold. Turmaufwertungen kosten 5 % weniger.',
    { upgrade: -0.05 },
    'common',
    { gold: 160 },
  ),
  relic('fervor', 'Fluch der Eile', 'Deine Türme schießen 25 % schneller. Gegner laufen 8 % schneller.', {
    speed: 0.25,
    foeSpeed: 0.08,
  }),
  relic('bellows', 'Letzter Atem', 'Unter halbem Leben der Zuflucht verursachen Türme +45 % Schaden.', {
    damageLow: 0.45,
  }),
  relic(
    'seal',
    'Zweites Siegel',
    'Zauber laden 16 % schneller. Alle Zauber sind sofort bereit.',
    { cooldown: -0.16 },
    'common',
    { refill: true },
  ),
  relic('oil', 'Gesalbte Räder', 'Alle Türme schießen 14 % schneller.', { speed: 0.14 }),
  relic('embers', 'Sturm im Glas', '+30 % Schaden durch Zauber. Sie wirken 20 % länger.', {
    power: 0.3,
    spellTime: 0.2,
  }),
  relic('chisel', 'Stein des Maurers', '−16 % Baukosten und −10 % Kosten für Aufwertungen.', {
    build: -0.16,
    upgrade: -0.1,
  }),
  relic('hungry', 'Seelenhunger', 'Nach dem Lauf erhältst du +35 % Seelen. Gegner haben 8 % mehr Leben.', {
    souls: 0.35,
    foeHP: 0.08,
  }),
  relic('crack', 'Riss im Panzer', 'Ignoriere bis zu 18 Prozentpunkte positiver Resistenzen.', {
    pierce: 0.18,
  }),
  relic('throne', 'Leerer Thron', 'Bosse erleiden 32 % mehr Schaden. Du hast 0,15 s länger Zeit zum Kontern.', {
    boss: 0.32,
    parry: 0.15,
  }),
  relic('stormglass', 'Schmelztiegel', 'Elementare Reaktionen verursachen doppelten Schaden.', { synergy: 1 }),
  relic('stash', 'Zehnt des Königs', 'Erhalte am Wellenende 12 % Zinsen auf dein Gold, bis zu 75 Gold.', {
    interest: 0.12,
  }),
  relic(
    'shadow',
    'Schleiertuch',
    'Verstärkt Licht, Gift und Schatten um 25 %. Gift wirkt zusätzlich 40 % stärker.',
    { sun: 0.25, blight: 0.25, abyss: 0.25, poison: 0.4 },
  ),
  relic('ruby', 'Aderlass', 'Kritische Treffer lassen das Ziel für 45 % des Treffers nachbluten.', {
    bleed: 0.45,
  }),
  relic(
    'bounty',
    'Rotes Kopfgeld',
    'Erhalte 22 % mehr Gold pro Gegner und sofort 55 Gold.',
    { wealth: 0.22 },
    'common',
    { gold: 55 },
  ),
  relic(
    'fair',
    'Feilscherspiel',
    'Erhalte 2 neue Würfe für die nächste Auswahl und sofort 90 Gold.',
    {},
    'common',
    { gold: 90, reroll: 2 },
  ),
  relic(
    'fullmoon',
    'Nachtsichel',
    'Jeder Abschuss verkürzt alle aktiven Zauberpausen um 0,35 s.',
    { spellOnKill: 0.35 },
    'secret',
  ),
  relic(
    'torrent',
    'Anbruch',
    'Deine Türme feuern zu Beginn jeder Welle 10 s lang doppelt so schnell.',
    { haste: 10 },
    'secret',
  ),
  relic(
    'mantle',
    'Grabesruhe',
    'Die Zuflucht wehrt den ersten Durchbruch jeder Welle ab.',
    { guard: 1 },
    'secret',
  ),
  relic(
    'mercy',
    'Letzte Ölung',
    'Türme richten gewöhnliche Gegner unter 17 % Leben sofort hin.',
    { overkill: 0.17 },
    'secret',
  ),
  relic(
    'rain',
    'Wiederkehr',
    'Nach jeder Welle verringert sich die Abklingzeit aller Zauber um weitere 12 s.',
    { firstCast: 12 },
    'secret',
  ),
  relic(
    'altar',
    'Seelengrab',
    'Alle Türme verursachen +23 % Schaden. Die Zuflucht verliert sofort 3 Leben, mindestens 1 bleibt.',
    { damage: 0.23 },
    'secret',
    { health: -3 },
  ),
  relic(
    'burden',
    'Bleiernes Herz',
    '+42 % Turmschaden, aber 15 % kürzere Reichweite.',
    { damage: 0.42, range: -0.15 },
    'boss',
  ),
  relic(
    'blessing',
    'Kostbares Blut',
    'Alle Zauber sind sofort bereit. Zauber laden 24 % schneller und treffen 55 % härter. Turmtempo −8 %.',
    { cooldown: -0.24, power: 0.55, speed: -0.08 },
    'boss',
    { refill: true },
  ),
  relic(
    'crow',
    'Rabenkrone',
    '+15 % Chance auf Volltreffer. Kritische Schläge richten zusätzlich 80 % Grundschaden an.',
    { crit: 0.15, critDmg: 0.8 },
    'boss',
  ),
  relic(
    'torch',
    'Fackel der Büßer',
    'Ein tödlicher Treffer erweckt dich einmal mit 12 Leben. Heile jetzt 4 Leben.',
    { revive: 12 },
    'boss',
    { health: 4 },
  ),
  relic(
    'weight',
    'Ewiger Winter',
    'Alle Gegner bewegen sich 18 % langsamer. Rückstöße werden 50 % stärker.',
    { foeSpeed: -0.18, repulse: 0.5 },
    'boss',
  ),
  relic(
    'scales',
    'Schuld und Sühne',
    'Erhalte 300 Gold. +22 Gold je Welle. Die Gegner erhalten 12 % mehr Leben.',
    { income: 22, foeHP: 0.12 },
    'boss',
    { gold: 300 },
  ),
  relic(
    'charcoal',
    'Gebrochene Kette',
    '−60 % Dauer von Turmbetäubungen. Alle Türme schießen 22 % schneller.',
    { stun: -0.6, speed: 0.22 },
    'boss',
  ),
  relic(
    'song',
    'Echo des Jägers',
    '+45 % Schaden gegen Bosse. Bei jeder erfolgreichen Parade erhältst du 55 Gold.',
    { boss: 0.45, goldOnParry: 55 },
    'boss',
  ),
  relic(
    'tooth',
    'Schwarzer Dorn',
    '+20 % Turmschaden und +40 % Seelen. Die Feinde bewegen sich 12 % schneller.',
    { damage: 0.2, souls: 0.4, foeSpeed: 0.12 },
    'boss',
  ),
]
export const relicById: Record<string, Relic> = Object.fromEntries(relics.map(r => [r.id, r]))
export const offerWave = (wave: number) => [0, 2, 4].includes(wave % 5)
