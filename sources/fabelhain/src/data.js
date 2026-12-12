// Stable numeric IDs are also used in save files and in the art atlas.
export const TYPES = [
  ['Feuer', '#ff7750', 2, 'Angriff des Teams', [12, 25, 42]],
  ['Wasser', '#51ccff', 0, 'zusätzliches Mana pro Angriff für alle', [5, 10, 16]],
  ['Natur', '#8ee254', 1, 'Heilung für das Team alle 2 Sekunden', [2, 4, 7]],
  ['Blitz', '#ffda4a', 4, 'Angriffstempo für alle', [12, 24, 40]],
  ['Nacht', '#ce91ff', 5, 'des Schadens heilt den Angreifer', [12, 24, 40]],
  ['Fels', '#ffac62', 3, 'der LP als Startschild für alle', [16, 30, 50]],
  ['Stürmer', '#ff9e7a', null, 'Chance auf kritische Treffer für Stürmer', [25, 50, 80]],
  ['Hüter', '#8bd5ff', null, 'maximale LP für Hüter', [35, 70, 110]],
  ['Magier', '#c5a6ff', null, 'Schaden durch Magierfähigkeiten', [45, 90, 150]],
  ['Heiler', '#63efc0', null, 'Heilung und Schilde von Heilern', [45, 90, 150]],
].map(([name, color, strong, desc, levels], id) => ({
  name,
  color,
  strong,
  desc,
  levels,
  id,
  steps: id < 6 ? [2, 3, 4] : [2, 4, 6],
}));
export function bonusLabel(t, i) {
  const n = t.levels[i];
  if (t.id === 2) return 'Das Team heilt alle 2 Sekunden ' + n + ' % seiner maximalen LP.';
  if (t.id === 4) return 'Alle heilen sich um ' + n + ' % ihres Schadens.';
  if (t.id === 5) return 'Alle starten mit einem Schild in Höhe von ' + n + ' % ihrer LP.';
  if (t.id === 6) return 'Stürmer treffen mit ' + n + ' % Chance kritisch (+70 % Schaden).';
  return '+' + n + (t.id === 1 ? ' ' : ' % ') + t.desc + '.';
}
export const CREATURES = [
  // Name, role, HP, attack, interval in ms, range, special, explanation, optional type
  [
    'Zundri',
    6,
    158,
    28,
    990,
    1,
    'Glutschweif',
    'Setzt sein Ziel in Brand. Trifft direkt und danach dreimal.',
  ],
  ['Quelli', 8, 118, 22, 1210, 3, 'Sprudelwelle', 'Eine Welle trifft das Ziel und alle direkt daneben.'],
  [
    'Mooshorn',
    7,
    238,
    18,
    1340,
    1,
    'Blattwall',
    'Bildet einen Schild und stößt das Ziel für kurze Zeit aus dem Takt.',
  ],
  ['Voltaki', 6, 126, 22, 900, 2, 'Blitzflug', 'Ein Blitz springt auf bis zu drei Gegner über.'],
  [
    'Noxili',
    8,
    111,
    24,
    1200,
    3,
    'Nachtbiss',
    'Entzieht dem Ziel Leben und heilt sich um die Hälfte des Schadens.',
  ],
  [
    'Kiesling',
    7,
    257,
    19,
    1440,
    1,
    'Geröllstoß',
    'Betäubt sein Ziel und trifft benachbarte Gegner mit Steinen.',
  ],
  [
    'Lavaro',
    7,
    264,
    22,
    1360,
    1,
    'Vulkanschild',
    'Erhält einen Schild und verbrennt alle angrenzenden Gegner.',
  ],
  [
    'Perlot',
    9,
    135,
    18,
    1190,
    3,
    'Heilperle',
    'Heilt den Verbündeten mit dem geringsten Lebensanteil stark.',
  ],
  [
    'Sporino',
    8,
    128,
    26,
    1250,
    3,
    'Schlummerpilz',
    'Trifft bis zu zwei Ziele und lässt sie kurz einschlafen.',
  ],
  ['Wolki', 9, 141, 17, 1160, 3, 'Gewitterwolle', 'Schützt zwei gefährdete Verbündete und gibt ihnen Mana.'],
  [
    'Dämmerwolf',
    6,
    174,
    33,
    980,
    1,
    'Mondjagd',
    'Springt zum schwächsten Gegner. Trifft verwundete Gegner besonders hart.',
  ],
  [
    'Schuppan',
    6,
    198,
    29,
    1110,
    1,
    'Rollbrecher',
    'Durchbricht den Schild seines Ziels und schwächt es für 4 Sekunden.',
  ],
  ['Glutdrako', 8, 144, 31, 1260, 3, 'Feueratem', 'Verbrennt das Ziel und seine direkten Nachbarn.'],
  [
    'Riffzahn',
    6,
    203,
    36,
    1010,
    1,
    'Flutbiss',
    'Beißt besonders kräftig zu. Unter 40 % Leben verdoppelt sich die Kraft.',
  ],
  [
    'Blütenreh',
    9,
    157,
    21,
    1210,
    4,
    'Frühlingslied',
    'Heilt das ganze Team. Die Heilung wirkt auch auf das Blütenreh.',
  ],
  [
    'Donneroch',
    7,
    302,
    24,
    1290,
    1,
    'Sturmstampfer',
    'Eine Druckwelle trifft und betäubt alle angrenzenden Feinde.',
  ],
  [
    'Lunaflirr',
    9,
    151,
    23,
    1150,
    3,
    'Sternenstaub',
    'Heilt zwei Verbündete und beschleunigt ihre Angriffe für 4 Sekunden.',
  ],
  [
    'Kristallix',
    8,
    181,
    31,
    1390,
    3,
    'Splitterhagel',
    'Drei Splitter treffen das Ziel. Jeder springt bei Bedarf zum nächsten Gegner.',
  ],
  ['Sonnenpfau', 9, 190, 28, 1230, 4, 'Feuersegen', 'Heilt das Team und entzündet den stärksten Gegner.'],
  [
    'Wogart',
    7,
    350,
    28,
    1350,
    1,
    'Wellenwacht',
    'Schützt sich und alle benachbarten Verbündeten mit einem Schild.',
  ],
  [
    'Dornluchs',
    6,
    220,
    38,
    890,
    1,
    'Rankenpranke',
    'Trifft bis zu drei nahe Gegner und heilt sich am Schaden.',
  ],
  [
    'Himmelswyrm',
    8,
    181,
    35,
    1190,
    4,
    'Himmelszorn',
    'Ein Sturm trifft bis zu fünf Gegner. Das erste Ziel wird betäubt.',
  ],
  [
    'Ursaun',
    7,
    368,
    27,
    1310,
    1,
    'Schwarzer Mond',
    'Schwächt nahe Feinde und gewinnt einen Teil seines fehlenden Lebens zurück.',
  ],
  [
    'Bernherz',
    9,
    201,
    23,
    1150,
    3,
    'Bernsteinlicht',
    'Heilt den schwächsten Verbündeten und gibt ihm einen starken Schild.',
  ],
  [
    'Wurzelkönig',
    7,
    900,
    45,
    1650,
    2,
    'Wurzelgriff',
    'Wurzeln fesseln nahe Gegner. Der König heilt sich bei jedem Treffer.',
    2,
  ],
  [
    'Aschmähne',
    6,
    1440,
    68,
    1240,
    1,
    'Sonnenbrand',
    'Setzt alle Gegner in Brand. Unter halbem Leben greift der Löwe schneller an.',
    0,
  ],
  [
    'Astravor',
    8,
    2160,
    85,
    1390,
    3,
    'Sternenfall',
    'Trifft alle Gegner. Unter halbem Leben erschafft der Drache einmalig einen Schild.',
    4,
  ],
  [
    'Nussbold',
    6,
    135,
    22,
    1100,
    1,
    'Eichelwurf',
    'Wirft eine Eichel auf den Gegner mit dem niedrigsten Lebensanteil.',
    2,
  ],
  [
    'Glutkröte',
    7,
    259,
    25,
    1250,
    1,
    'Feuerhüpfer',
    'Springt in die hintere Reihe und verbrennt Gegner am Landepunkt.',
    0,
  ],
  ['Irrlicht', 8, 145, 29, 1170, 3, 'Flüsterfluch', 'Stiehlt bis zu drei Gegnern Mana und schadet ihnen.', 4],
  [
    'Tiefenflut',
    8,
    1900,
    72,
    1520,
    3,
    'Sog',
    'Ein Strudel trifft die drei stärksten Angreifer und schwächt sie für 3 Sekunden.',
    1,
  ],
  [
    'Sturmfeder',
    6,
    1740,
    78,
    1180,
    3,
    'Donnersprung',
    'Ein Blitz springt auf bis zu vier Gegner über und betäubt den ersten.',
    3,
  ],
  [
    'Bruchhorn',
    7,
    2140,
    70,
    1650,
    2,
    'Felsmantel',
    'Erzeugt einen Schild und erschüttert den Boden unter nahen Gegnern.',
    5,
  ],
].map(([name, role, hp, atk, delay, range, spell, desc, element], id) => ({
  id,
  name,
  role,
  hp,
  atk,
  delay,
  range,
  spell,
  desc,
  element: element ?? id % 6,
  cost: id < 24 ? 1 + Math.floor(id / 6) : 0,
  boss: (id >= 24 && id < 27) || id >= 30,
  wild: id >= 24,
}));
export const RELICS = [
  ['Glutfeder', 'Alle Monster haben 15 % mehr Angriff.'],
  ['Morgenstern', 'Dein Team startet jeden Kampf mit 45 zusätzlichem Mana.'],
  ['Waldtrank', 'Alle 3 Sekunden heilt dein Team 5 % seiner maximalen LP.'],
  ['Glückstasche', 'Du bekommst sofort 5 Gold und nach jedem Sieg 2 Gold zusätzlich.'],
  ['Ruf des Rudels', 'Auf deinem Feld ist Platz für ein weiteres Monster.'],
  ['Mondsichel', 'Deine Monster heilen sich um 16 % ihres Schadens.'],
  ['Sternenschild', 'Alle starten mit einem Schild in Höhe von 25 % ihrer maximalen LP.'],
  ['Zeitsand', 'Die erste Erneuerung des Shops in jeder Vorbereitung ist kostenlos.'],
  ['Sonnenherz', 'Einmal pro Kampf kehrt das erste besiegte Teammitglied mit 55 % Leben zurück.'],
  ['Flügelschuhe', 'Deine Monster greifen 16 % schneller an.'],
  ['Smaragdring', 'Alle Monster haben 18 % mehr Leben.'],
  ['Zauberbuch', 'Fähigkeiten verursachen 28 % mehr Schaden, Heilung und Schilde.'],
].map(([name, desc], id) => ({ id, name, desc }));
export const BIOMES = [
  ['Smaragdforst', 'hain', '#8bdfa1'],
  ['Glutklippen', 'klippe', '#ffb467'],
  ['Mondgarten', 'mond', '#c8aeff'],
  ['Gezeitengrotte', 'grotte', '#68edff'],
  ['Gewittergrat', 'grat', '#ffd459'],
  ['Kristallkluft', 'kluft', '#ff96a8'],
].map(([name, key, color], id) => ({ name, key, color, id }));
export const MODES = [
  { name: 'Entspannt', hearts: 5, mult: 0.79, desc: 'Schwächere Gegner und mehr Versuche.' },
  { name: 'Abenteuer', hearts: 3, mult: 1, desc: 'Die klassische Reise mit drei Herzen.' },
  { name: 'Meister', hearts: 2, mult: 1.12, desc: 'Stärkere Gegner und nur zwei Herzen.' },
];
// Each encounter: display name, power, and [species, column, row, stars].
export const WAVES = [
  [
    'Die Waldwache',
    0.83,
    [
      [27, 1, 1],
      [4, 3, 0],
      [5, 4, 1],
    ],
  ],
  [
    'Pilzkolonie',
    0.9,
    [
      [8, 1, 0],
      [2, 2, 2],
      [8, 5, 0],
      [27, 4, 2],
    ],
  ],
  [
    'Zwielicht',
    0.97,
    [
      [10, 1, 1],
      [4, 3, 0],
      [10, 5, 1],
      [27, 3, 2],
    ],
  ],
  [
    'Der Blütenpfad',
    1,
    [
      [14, 3, 0],
      [5, 1, 2],
      [2, 5, 2],
      [8, 1, 0],
      [3, 4, 1],
    ],
  ],
  [
    'Wurzelkönig',
    1.1,
    [
      [24, 3, 1],
      [27, 1, 2],
      [27, 5, 2],
      [8, 1, 0],
      [8, 5, 0],
    ],
  ],
  [
    'Lavagrotte',
    1.08,
    [
      [6, 2, 2],
      [0, 4, 2, 2],
      [12, 3, 0],
      [28, 0, 1],
      [28, 5, 1],
    ],
  ],
  [
    'Der Felssturz',
    1.1,
    [
      [5, 1, 2, 2],
      [11, 4, 2, 2],
      [17, 2, 0],
      [12, 5, 0],
      [7, 3, 1],
    ],
  ],
  [
    'Donnerpass',
    1.24,
    [
      [15, 3, 2, 2],
      [3, 1, 1, 2],
      [3, 4, 1, 2],
      [9, 0, 0],
      [21, 3, 0],
      [9, 6, 0],
    ],
  ],
  [
    'Funkenregen',
    1.23,
    [
      [28, 0, 2, 2],
      [6, 2, 2, 2],
      [28, 6, 2, 2],
      [12, 1, 0, 2],
      [18, 3, 0],
      [12, 5, 0],
    ],
  ],
  [
    'Aschmähne',
    1.05,
    [
      [25, 3, 1],
      [6, 1, 2, 2],
      [6, 5, 2, 2],
      [12, 1, 0, 2],
      [12, 5, 0, 2],
    ],
  ],
  [
    'Die Gezeiten',
    1.25,
    [
      [19, 3, 2, 2],
      [13, 1, 2, 2],
      [13, 5, 2, 2],
      [1, 1, 0, 2],
      [7, 3, 0, 2],
      [17, 5, 0, 2],
    ],
  ],
  [
    'Fluch der Nacht',
    1.28,
    [
      [29, 1, 0, 2],
      [22, 3, 2, 2],
      [10, 0, 2, 2],
      [10, 6, 2, 2],
      [16, 3, 0, 2],
      [4, 5, 0, 2],
      [29, 4, 1],
    ],
  ],
  [
    'Die Sternwarte',
    1.33,
    [
      [21, 3, 0, 2],
      [15, 1, 2, 2],
      [15, 5, 2, 2],
      [9, 1, 0, 2],
      [23, 5, 0, 2],
      [3, 2, 1, 2],
      [3, 4, 1, 2],
    ],
  ],
  [
    'Die letzte Pforte',
    1.2,
    [
      [22, 2, 2, 2],
      [19, 4, 2, 2],
      [20, 0, 2, 2],
      [10, 6, 2, 2],
      [18, 1, 0, 2],
      [21, 3, 0, 2],
      [23, 5, 0, 2],
      [29, 4, 1, 2],
    ],
  ],
  [
    'Astravor',
    1.2,
    [
      [26, 3, 0],
      [22, 3, 2, 2],
      [20, 1, 2, 2],
      [20, 5, 2, 2],
      [29, 0, 0, 2],
      [29, 6, 0, 2],
      [16, 1, 1, 2],
      [21, 4, 1, 2],
    ],
  ],
].map(([name, power, foes], i) => ({
  name,
  power,
  biome: Math.floor(i / 5),
  boss: i % 5 === 4,
  foes: foes.map(([id, x, y, star = 1], n) => ({ id, pos: y * 7 + x, star, uid: -n - 1 })),
  reward:
    i === 14
      ? 'end'
      : [2, 4, 7, 9, 12].includes(i)
        ? 'relic'
        : [1, 3, 6, 8, 11, 13].includes(i)
          ? 'friend'
          : null,
}));
export const WIDTH = 7,
  HEIGHT = 6,
  FIELD = 42,
  HALF = 21,
  SLOTS = 8;
export const XP = [6, 10, 16, 24];
export const RATES = [
  [66, 29, 5, 0],
  [46, 38, 14, 2],
  [32, 36, 24, 8],
  [23, 33, 29, 15],
  [16, 27, 34, 23],
];
export const STARS = [null, 1, 1.72, 3.05];
export function sprite(id, star = 1) {
  return 'm' + id + '_' + (id >= 24 ? 1 : star);
}
export function traits(units) {
  const ids = new Set(units.filter((u) => u.pos < FIELD).map((u) => u.id));
  return TYPES.map((t) => {
    const contributors = [...ids].filter((i) => CREATURES[i].element === t.id || CREATURES[i].role === t.id);
    const count = contributors.length,
      tier = t.steps.filter((n) => count >= n).length;
    return { ...t, contributors, count, tier, bonus: t.levels[tier - 1] || 0 };
  });
}
export function rankBonuses(team) {
  return traits(team).map((t) => t.bonus);
}

// Extended expeditions: fixed regional themes, changing formations and seeded
// reinforcement choices. A map preview is pure and can never change a shop roll.
export const BOSS_IDS = [24, 25, 26, 30, 31, 32];
export const STORY = WAVES.length;
export const training = (s) => (s.training || 0) + Math.max(0, s.wave - STORY + 1) * 2;
export const waveRegion = (index) => Math.floor(index / 5) % BIOMES.length;
const themes = [
  [
    ['Die Rankengarde', 'Das Dornenmeer', 'Die Riesenblüte', 'Der grüne Schwur'],
    [2, 20, 20, 22, 27, 15],
    [8, 14, 27, 8, 16, 3, 7],
  ],
  [
    ['Die Glutfährte', 'Feuertanz', 'Sengende Luft', 'Sturm aus Asche'],
    [6, 0, 28, 6, 13, 22],
    [12, 18, 0, 4, 9, 12, 17],
  ],
  [
    ['Nebelgeister', 'Die Finsternis', 'Nachtschwärmer', 'Der Sternenchor'],
    [22, 10, 20, 2, 10, 15],
    [29, 4, 16, 21, 29, 17, 8],
  ],
  [
    ['An der Untiefe', 'Das Perlentor', 'Kalte Strömung', 'Die letzte Brandung'],
    [19, 13, 2, 11, 19, 10],
    [1, 7, 13, 1, 16, 17, 29],
  ],
  [
    ['Am Wolkenpass', 'Der Donnerruf', 'Funkenschwarm', 'Auge des Sturms'],
    [15, 3, 19, 20, 15, 0],
    [9, 21, 3, 9, 4, 12, 17],
  ],
  [
    ['Splitterfeld', 'Echo im Stein', 'Der Kristallsog', 'Das rote Gewölbe'],
    [5, 11, 22, 6, 11, 28],
    [17, 23, 17, 3, 12, 7, 29],
  ],
];
const lines = [
  [
    [14, 16, 18, 20],
    [1, 5, 9, 11, 3],
  ],
  [
    [15, 19, 17, 10],
    [0, 6, 8, 12, 3],
  ],
  [
    [16, 18, 7, 13],
    [2, 4, 8, 12, 3],
  ],
  [
    [14, 20, 17, 9],
    [1, 5, 11, 13, 3],
  ],
  [
    [15, 19, 17, 10],
    [0, 6, 8, 12, 3],
  ],
];
const extended = new Map();
export function waveAt(index) {
  if (index < STORY) return WAVES[index];
  if (extended.has(index)) return extended.get(index);
  const biome = waveRegion(index),
    stage = index % 5,
    boss = stage === 4,
    age = index - STORY;
  const [names, front, back] = themes[biome];
  const [vanguard, ranged] = lines[stage];
  let bits = Math.imul(index + 1, 0x9e3779b1) >>> 0;
  const choose = (list) => {
    bits = (Math.imul(1664525, bits) + 1013904223) >>> 0;
    return list[Math.floor((bits / 4294967296) * list.length)];
  };
  const foes = [];
  const add = (id, pos, star) => foes.push({ id, pos, star, uid: -1 - foes.length });
  if (boss) add(BOSS_IDS[biome], 3, biome === 0 ? 2 : 1);
  const veterans = Math.min(8, Math.floor(Math.max(0, age - 3) / 5));
  const promoted = new Set();
  const positions = Array.from({ length: 8 }, (_, i) => i);
  while (promoted.size < veterans) {
    const pos = choose(positions);
    promoted.add(pos);
    positions.splice(positions.indexOf(pos), 1);
  }
  const draft = (pool, pos, first, offset) => {
    const available = pool.filter((id) => foes.filter((x) => x.id === id).length < 2);
    const id = first ?? choose(available);
    add(id, pos, promoted.has(offset) ? 3 : 2);
  };
  for (let i = 0; i < 4; i++) draft(front, vanguard[i], i === 0 ? front[stage] : null, i);
  for (let i = 0; i < 4; i++) draft(back, ranged[i], i === 0 ? back[stage] : null, i + 4);
  if (!boss && age >= 5) draft(back, 3, undefined, 8);
  const b = Math.max(0, age - 5);
  const pace = 1.46 + 0.042 * age + 0.0011 * age * age + 0.068 * b + 0.00125 * b * b;
  const factor =
    boss && age > 5 ? [1.27, 1.1, 1.06, 1.09, 1.075, 1][biome] * (age >= 19 && age <= 44 ? 1.04 : 1) : 1;
  const power = +(pace * factor).toFixed(3);
  const w = {
    name: boss ? CREATURES[BOSS_IDS[biome]].name : names[stage],
    boss,
    power,
    biome,
    foes,
    reward: boss && index < 50 ? 'relic' : stage === 1 || stage === 3 ? 'friend' : null,
  };
  if (extended.size >= 180) extended.clear();
  extended.set(index, w);
  return w;
}
