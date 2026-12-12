'use strict';
const SAVE_KEY = 'gassenkrone.2';
const PREVIOUS_KEY = 'gassenkrone.1';

// Interne IDs bleiben für Kontostände, Produktion und alte Spielstände stabil.
// Bezeichnungen werden beim Anzeigen aus der aktuellen Epoche gelesen.
const eraCap = (era = s.era) => 2 * (era + 1);
const buildLimit = (id) => (id === 'hall' ? eraCap() : Math.min(eraCap(), s.lv.hall + 1));
const unitNames = [
  ['Keulenträger', 'Schleuderin', 'Bärenkrieger'],
  ['Speerträger', 'Jägerin', 'Schildwache'],
  ['Schwertkämpfer', 'Bogenschützin', 'Panzerkrieger'],
  ['Miliz', 'Bogenschützin', 'Ritter'],
];
const unitName = (type, era = s.era) => unitNames[era][type];
const fundName = (era = s.era) => ['Muschel', 'Tongefäß', 'Krug', 'Pfandflasche'][era];
const goodsNames = {
  gold: ['Bernstein', 'Bernstein', 'Gold', 'Gold'],
  wood: 'Holz',
  iron: ['Feuerstein', 'Bronze', 'Eisen', 'Eisen'],
  food: 'Nahrung',
  gem: 'Runensplitter',
  bottle: ['Muscheln', 'Tongefäße', 'Krüge', 'Pfandflaschen'],
  potion: 'Heiltränke',
  xp: 'Erfahrung',
};
function goodsName(key, era = s.era) {
  const label = goodsNames[key];
  return Array.isArray(label) ? label[era] : label;
}
const goods = {};
for (const key of Object.keys(goodsNames))
  Object.defineProperty(goods, key, { enumerable: true, get: () => goodsName(key) });
const resources = ['gold', 'wood', 'iron', 'food', 'gem'];
const buildingNames = {
  hall: ['Stammeshütte', 'Ratshaus', 'Fürstenhalle', 'Haupthaus'],
  wood: ['Holzlager', 'Holzfällerhof', 'Sägewerk', 'Sägewerk'],
  barracks: ['Jägerlager', 'Übungsplatz', 'Heerlager', 'Kaserne'],
  pub: ['Feuerstelle', 'Marktstand', 'Gasthaus', 'Taverne'],
  smith: ['Werkplatz', 'Gießerei', 'Schmiede', 'Schmiede'],
  farm: ['Sammelplatz', 'Feldlager', 'Gehöft', 'Bauernhof'],
};
const buildingName = (id, era = s.era) => buildingNames[id][era];
// Die Erträge hier sind der Grundwert vor Beschäftigung, Außenposten und Forschung.
const hourlyBase = { gold: 90, wood: 180, iron: 100, food: 160 };
const baseRate = (resource, level) => Math.round(hourlyBase[resource] * level * (1 + s.era * 0.25));
const campReturn = (n) => Math.round((4 + n + s.era * 3) * (1 + clanBonus(0) / 100));

// Die Positionen beziehen sich auf das gemalte Motiv, in Prozent der Bildgröße.
const buildings = {
  hall: {
    get name() {
      return buildingName('hall');
    },
    icon: 'townIcon',
    p: [48, 35.8],
    area: '35% 29%, 37% 21%, 42% 14%, 48% 7%, 53% 14%,55% 11%,56% 7%,59% 2%,62% 9%,62% 29%,56% 34%,41% 34%',
    cost: [95, 110, 55],
    effect: (n) => `Gebäude bis Stufe ${Math.min(eraCap(), n + 1)} · ${gateHealth(n, s.era)} Torleben`,
    get text() {
      return (
        'Jede Stufe schafft Platz für zwei weitere Einwohner und verstärkt dein Tor.' +
        (s.era === 3 ? '' : ` Für Gebäudestufen über ${eraCap()} brauchst du die nächste Epoche.`)
      );
    },
  },
  wood: {
    get name() {
      return buildingName('wood');
    },
    icon: 'wood',
    p: [20, 48.6],
    area: '7% 45%, 8% 38%,16% 30%,24% 31%,28% 42%,33% 44%,31% 49%,14% 50%',
    cost: [35, 40, 12],
    effect: (n) => `+${baseRate('wood', n)} Holz pro Stunde`,
    get text() {
      return [
        'Die Holzsammler bringen Stämme aus dem Auwald. Damit baust du Hütten und Werkplätze.',
        'Die Holzfäller liefern Balken für die neuen Bauten in der Siedlung.',
        'Das Sägewerk verarbeitet Holz für Gebäude und Befestigungen.',
        'Das Wasserrad treibt die Säge an. Die Balken gehen an Bauleute und Handwerker.',
      ][s.era];
    },
  },
  barracks: {
    get name() {
      return buildingName('barracks');
    },
    icon: 'helm',
    p: [80.6, 46.6],
    area: '65% 42%,67% 34%,74% 32%,78% 23%,82% 30%,92% 30%,96% 35%,95% 43%,85% 47%',
    cost: [60, 80, 40],
    effect: (n) => `${6 + n * 6} Plätze · +${(n - 1) * 6} % Truppenschaden`,
    get text() {
      return (
        'Dein Heer bleibt nach jedem Kampf erhalten. Ab Stufe 2 kommen schwere Einheiten dazu.' +
        (s.era === 3 ? '' : ' Beim nächsten Epochenwechsel rüstet das ganze Heer um.')
      );
    },
  },
  pub: {
    get name() {
      return buildingName('pub');
    },
    icon: 'beer',
    p: [23, 75.2],
    area: '12% 66%,18% 55%,23% 56%,26% 52%,34% 64%,34% 74%,17% 75%',
    cost: [45, 65, 20],
    effect: (n) => `+${baseRate('gold', n)} ${goods.gold} pro Stunde · ${campReturn(n)} je ${fundName()}`,
    get text() {
      return `Tausche ${goods.bottle} gegen ${goods.gold}. Eine warme Mahlzeit füllt Leben und Energie auf.`;
    },
  },
  smith: {
    get name() {
      return buildingName('smith');
    },
    icon: 'anvil',
    p: [51.7, 79.8],
    area: '39% 69%,47% 60%,54% 60%,55% 57%,57% 57%,59% 64%,65% 71%,63% 78%,46% 79%,39% 76%',
    cost: [55, 80, 25],
    effect: (n) => `+${baseRate('iron', n)} ${goods.iron} pro Stunde · Ausrüstung bis +${2 * n}`,
    get text() {
      return `Die Handwerker liefern ${goods.iron}. Mit Runensplittern verstärkst du die Ausrüstung deines Helden.`;
    },
  },
  farm: {
    get name() {
      return buildingName('farm');
    },
    icon: 'food',
    p: [82.8, 72.7],
    area: '68% 68%,75% 59%,82% 54%,89% 46%,95% 57%,92% 67%,86% 71%,74% 71%',
    cost: [40, 50, 15],
    effect: (n) => `+${baseRate('food', n)} Nahrung pro Stunde`,
    get text() {
      return `Die Vorräte versorgen Einwohner und Heer. Achte beim Anwerben darauf, dass der Siedlung genug Nahrung bleibt.`;
    },
  },
};

const soldiers = [
  {
    get name() {
      return unitName(0);
    },
    get short() {
      return ['Keule', 'Speer', 'Schwert', 'Miliz'][s.era];
    },
    price: { gold: 18, food: 12 },
    need: 1,
    hp: 66,
    dmg: 12,
    speed: 45,
    reach: 35,
    delay: 1.04,
    cost: 18,
    info: 'Schnell und günstig im Nahkampf.',
  },
  {
    get name() {
      return unitName(1);
    },
    get short() {
      return ['Schleuder', 'Jagd', 'Bogen', 'Bogen'][s.era];
    },
    price: { gold: 30, wood: 18, food: 14 },
    need: 1,
    hp: 43,
    dmg: 16,
    speed: 39,
    reach: 205,
    delay: 1.38,
    cost: 28,
    info: 'Trifft aus sicherer Entfernung.',
  },
  {
    get name() {
      return unitName(2);
    },
    get short() {
      return ['Bär', 'Wache', 'Panzer', 'Ritter'][s.era];
    },
    price: { gold: 50, iron: 22, food: 25 },
    need: 2,
    hp: 170,
    dmg: 22,
    speed: 32,
    reach: 42,
    delay: 1.24,
    cost: 44,
    info: 'Hält an der Front viel aus.',
  },
];

const slots = [
  {
    icon: 'blade',
    get name() {
      return ['Steinaxt', 'Bronzeklinge', 'Eisenklinge', 'Gassenklinge'][s.era];
    },
    stat: 'Angriff',
    step: 4,
  },
  {
    icon: 'armor',
    get name() {
      return ['Bärenfell', 'Lederwams', 'Ringpanzer', 'Eisenwams'][s.era];
    },
    stat: 'Schutz',
    step: 2,
  },
  {
    icon: 'pendant',
    get name() {
      return ['Wolfszahn', 'Sonnenstein', 'Mondstein', 'Nachtstern'][s.era];
    },
    stat: 'Leben',
    step: 18,
  },
];
const clans = [
  {
    name: 'Die Goldfüchse',
    icon: 'gold',
    get desc() {
      return `${goods.gold} und Fundwert`;
    },
    color: '#f9c15a',
  },
  { name: 'Eisenbund', icon: 'armor', desc: 'Schaden deiner Truppen', color: '#9cc9ef' },
  {
    name: 'Die Dornwacht',
    icon: 'wood',
    get desc() {
      return `Holz, ${goods.iron} und Nahrung`;
    },
    color: '#8bc893',
  },
];
// Zwei Routen, die am Splittergrat zusammenlaufen. Die Epoche der Verteidiger
// beeinflusst die Schwierigkeit, ist aber keine Zugangssperre.
const places = [
  { name: 'Mühlenhain', x: 18, y: 28, era: 0, req: [], bonus: { wood: 95 }, foe: 'Waldjäger' },
  { name: 'Windacker', x: 57, y: 73, era: 0, req: [], bonus: { food: 95 }, foe: 'Steppenclan' },
  { name: 'Westhafen', x: 13, y: 46, era: 1, req: [0], bonus: { gold: 120 }, foe: 'Küstenbund' },
  { name: 'Erzklamm', x: 76, y: 31, era: 1, req: [1], bonus: { iron: 135 }, foe: 'Bronzewache' },
  { name: 'Rotfels', x: 81, y: 78, era: 2, req: [2], bonus: { wood: 160, food: 160 }, foe: 'Aschenbund' },
  { name: 'Frostpass', x: 55, y: 15, era: 2, req: [3], bonus: { gold: 190, iron: 160 }, foe: 'Frostwache' },
  { name: 'Splittergrat', x: 82, y: 14, era: 3, req: [4, 5], bonus: { gem: 3 }, foe: 'Runenfürst' },
];

// Die ersten 13 IDs erkennen auch alte Spielstände. Die Reihenfolge der
// nächsten Aufträge wird unabhängig davon in questOrder festgelegt.
const questList = [
  [
    'Holz für den Aufbau',
    () => `Baue ${s.era === 1 ? 'den' : 'das'} ${buildings.wood.name} auf Stufe 2 aus.`,
    () => s.lv.wood - 1,
    1,
    { gold: 80, iron: 30, xp: 25 },
    'house:wood',
  ],
  [
    'Kleinvieh macht Mist',
    () => `Sammle fünf ${goods.bottle} beim Streifzug.`,
    () => s.stats.found,
    5,
    { gold: 15, food: 20, xp: 25 },
    'open:roam',
  ],
  [
    'Verstärkung',
    'Bilde zwei weitere Einheiten aus.',
    () => s.stats.hired,
    2,
    { iron: 30, wood: 25, xp: 40 },
    'house:barracks',
  ],
  [
    'In den Runenwald',
    'Gewinne einen Heldenkampf.',
    () => s.stats.hunts,
    1,
    { potion: 2, gem: 1, xp: 45 },
    'open:roam',
  ],
  [
    'Ein Dach überm Kopf',
    () => `Baue ${['die', 'das', 'die', 'das'][s.era]} ${buildings.hall.name} auf Stufe 2 aus.`,
    () => s.lv.hall - 1,
    1,
    { gold: 35, wood: 50, xp: 40 },
    'house:hall',
  ],
  [
    'Geschickte Hände',
    'Verbessere deine Ausrüstung zweimal.',
    () => sum(s.gear),
    2,
    { iron: 45, gem: 2, xp: 40 },
    'house:smith',
  ],
  [
    'Unter einem Banner',
    'Schließe dich einem Stamm an.',
    () => (s.clan >= 0 ? 1 : 0),
    1,
    { gold: 25, food: 45, xp: 45 },
    'open:clan',
  ],
  [
    'Grenzland',
    'Erobere dein erstes Gebiet.',
    () => s.owned.length,
    1,
    { wood: 45, food: 40, xp: 55 },
    'open:world',
  ],
  [
    'Guter Tausch',
    'Tausche zehn Fundstücke ein.',
    () => s.stats.sold,
    10,
    { gold: 35, wood: 25, xp: 50 },
    'house:pub',
  ],
  [
    'Runenbrecher',
    'Besiege den ersten Runenwächter im Wald.',
    () => s.stats.hunts,
    3,
    { gem: 2, iron: 55, xp: 75 },
    'open:roam',
  ],
  [
    'Schlagkräftig',
    'Bilde eine schwere Einheit aus.',
    () => s.army[2],
    1,
    { iron: 45, food: 50, xp: 80 },
    'house:barracks',
  ],
  [
    'Zu neuen Ufern',
    'Nimm drei Gebiete ein.',
    () => s.owned.length,
    3,
    { gold: 60, wood: 75, xp: 100 },
    'open:world',
  ],
  [
    'Die Gassenkrone',
    'Vereine die sieben Gebiete unter deinem Banner.',
    () => s.owned.length,
    7,
    { gem: 40, gold: 1000, xp: 500 },
    'open:world',
  ],
  [
    'Der erste Bauplatz',
    'Stelle ein Gebäude im Bauviertel fertig.',
    () => plotsCount(),
    1,
    { food: 25, wood: 15, xp: 25 },
    'open:plots',
  ],
  [
    'Neue Erkenntnisse',
    'Erforsche deine erste Technologie.',
    () => s.tech.done.length,
    1,
    { iron: 15, gold: 10, xp: 25 },
    'open:era',
  ],
  [
    'Noch zwei am Feuer',
    'Erreiche acht Einwohner.',
    () => cityPop(),
    8,
    { food: 35, wood: 20, xp: 40 },
    'city:tab-supply',
  ],
  [
    'Das erste Metall',
    'Erreiche die Bronzezeit.',
    () => s.era,
    1,
    { gold: 35, wood: 50, iron: 25, xp: 70 },
    'open:era',
  ],
  [
    'Neue Nachbarn',
    'Bebaue drei Plätze im Bauviertel.',
    () => plotsCount(),
    3,
    { food: 50, wood: 40, xp: 50 },
    'open:plots',
  ],
  [
    'Ein wachsendes Dorf',
    'Erreiche zwölf Einwohner.',
    () => cityPop(),
    12,
    { gold: 35, wood: 50, xp: 65 },
    'city:tab-supply',
  ],
  [
    'Wissen weitergeben',
    'Erforsche insgesamt fünf Technologien.',
    () => s.tech.done.length,
    5,
    { food: 55, gem: 1, xp: 60 },
    'open:era',
  ],
  [
    'Der Schmelzofen',
    'Erreiche die Eisenzeit.',
    () => s.era,
    2,
    { gold: 65, wood: 85, iron: 45, xp: 95 },
    'open:era',
  ],
  [
    'Ein neues Viertel',
    'Bebaue fünf Plätze im Bauviertel.',
    () => plotsCount(),
    5,
    { iron: 75, wood: 70, xp: 80 },
    'open:plots',
  ],
  [
    'Jetzt sind wir eine Stadt',
    'Erreiche sechzehn Einwohner.',
    () => cityPop(),
    16,
    { gold: 55, food: 110, xp: 90 },
    'city:tab-supply',
  ],
  [
    'Die Grenzwache',
    'Nimm fünf Gebiete ein.',
    () => s.owned.length,
    5,
    { gold: 70, wood: 100, xp: 100 },
    'open:world',
  ],
  [
    'Die Zeit der Burgen',
    'Erreiche das Mittelalter.',
    () => s.era,
    3,
    { gold: 80, wood: 110, iron: 70, xp: 120 },
    'open:era',
  ],
  [
    'Gelehrte der Grenzmark',
    'Erforsche insgesamt neun Technologien.',
    () => s.tech.done.length,
    9,
    { gold: 55, gem: 3, xp: 100 },
    'open:era',
  ],
  [
    'Der letzte Vorposten',
    'Erobere sechs Gebiete.',
    () => s.owned.length,
    6,
    { food: 110, wood: 100, iron: 120, xp: 125 },
    'open:world',
  ],
];
const questOrder = [
  0, 1, 2, 13, 14, 3, 4, 15, 7, 5, 16, 6, 8, 17, 10, 9, 18, 19, 11, 20, 21, 22, 23, 24, 25, 26, 12,
];
const activeQuests = () =>
  questOrder
    .filter((id) => !s.claimed.includes(id))
    .slice(0, 3)
    .map((id) => {
      const [name, txt, progress, goal, reward, go] = questList[id];
      return {
        id,
        name,
        txt: typeof txt === 'function' ? txt() : txt,
        val: Math.min(goal, progress()),
        goal,
        reward,
        go,
      };
    });

function blank() {
  return {
    version: 2,
    era: 0,
    city: cityBlank(),
    tech: eraBlank(),
    plots: plotsBlank(),
    town: 'Falkenwacht',
    name: 'Raban',
    portrait: 0,
    lv: { hall: 1, wood: 1, pub: 1, barracks: 1, smith: 1, farm: 1 },
    res: { gold: 280, wood: 240, iron: 130, food: 180, gem: 5, potion: 3, bottle: 0 },
    job: null,
    lvl: 1,
    xp: 0,
    hp: 100,
    energy: 100,
    points: 0,
    talent: [0, 0, 0],
    gear: [0, 0, 0],
    army: [3, 2, 0],
    stats: { found: 0, sold: 0, hired: 0, hunts: 0 },
    owned: [],
    claimed: [],
    clan: -1,
    contrib: [0, 0, 0],
    chest: '',
    log: [
      {
        time: Date.now(),
        msg: 'Willkommen in der Steinzeit. Baue das Holzlager aus und teile deine Leute ein.',
      },
    ],
    read: 0,
    sound: false,
    motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    labels: true,
    last: Date.now(),
    hunt: null,
    street: null,
  };
}
const sum = (a) => a.reduce((x, y) => x + y, 0);
const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
const validInt = (n, a = 0, b = 1e7) => Number.isInteger(n) && n >= a && n <= b;
// Die ursprüngliche v1-Datei und ihr Speicherplatz bleiben unverändert.
// Der Ausbau über der aktuellen Epochengrenze bleibt aktiv. Weitere Stufen
// sind erst bei entsprechendem Forschungsstand verfügbar.
function verified(data) {
  if (data?.version === 1) {
    data = { ...data, version: 2, era: 0, city: cityBlank(), tech: eraBlank(), plots: plotsBlank() };
    if (Array.isArray(data.log) && data.log.length < 60) {
      data.log = [
        {
          time: Date.now(),
          msg: 'Deine bisherige Siedlung bleibt erhalten. Der Weg durch die Epochen beginnt in der Steinzeit.',
        },
        ...data.log,
      ];
      data.read = 0;
    }
  }
  const base = blank(),
    same = (a, b) =>
      a &&
      typeof a === 'object' &&
      Object.keys(b).every((k) => Object.hasOwn(a, k) && typeof a[k] === typeof b[k]);
  const nums = (a, n, top) => Array.isArray(a) && a.length === n && a.every((v) => validInt(v, 0, top));
  const ids = (a, n) =>
    Array.isArray(a) && a.length === new Set(a).size && a.every((x) => validInt(x, 0, n - 1));
  const positive = (n) => Number.isFinite(n) && n >= 0 && n <= 1e10;
  const demand = (ok) => {
    if (!ok) throw new Error('Ungültiger Spielstand');
  };
  demand(same(data, base) && data.version === 2 && validInt(data.last, 0, 1e14));
  demand(
    validInt(data.era, 0, 3) && cityValid(data.city) && plotsValid(data.plots) && eraValid(data.tech, data.era),
  );
  for (const k of ['res', 'lv', 'stats'])
    demand(same(data[k], base[k]) && Object.values(data[k]).every(positive));
  demand(Object.values(data.stats).every(Number.isSafeInteger));
  demand(['potion', 'bottle'].every((k) => Number.isSafeInteger(data.res[k])));
  demand(
    Object.values(data.lv).every((v) => validInt(v, 1, 8)) &&
      nums(data.army, 3, 100) &&
      nums(data.talent, 3, 10000) &&
      nums(data.gear, 3, 16) &&
      nums(data.contrib, 3, 10000),
  );
  demand(data.energy <= 100 && data.hp > 0 && data.army[0] > 0 && data.contrib.every((x) => x <= 5));
  demand(
    ['hp', 'energy', 'xp', 'points', 'read'].every((k) => positive(data[k])) &&
      validInt(data.lvl, 1, 1e5) &&
      validInt(data.portrait, 0, 2) &&
      validInt(data.clan, -1, 2),
  );
  demand(
    ids(data.owned, places.length) &&
      ids(data.claimed, questList.length) &&
      data.name.length <= 20 &&
      data.town.length <= 22,
  );
  demand(
    Array.isArray(data.log) &&
      data.log.length <= 60 &&
      data.log.every((e) => typeof e.msg === 'string' && validInt(e.time, 0, 1e14)),
  );
  const j = data.job,
    h = data.hunt,
    r = data.street;
  if (j !== null)
    demand(
      j &&
        typeof j.id === 'string' &&
        Object.hasOwn(buildings, j.id) &&
        data.lv[j.id] < 8 &&
        validInt(j.start, 0, 1e14) &&
        validInt(j.end, j.start, 1e14),
    );
  if (h !== null)
    demand(
      h &&
        ['hp', 'max', 'turn', 'focus', 'counter'].every((k) => validInt(h[k])) &&
        h.hp > 0 &&
        h.hp <= h.max &&
        h.focus <= 2 &&
        typeof h.msg === 'string',
    );
  if (r !== null) demand(r && ids(r.left, 10) && r.left.length >= 1 && r.left.length <= 5);
  return data;
}
let canSave = true,
  loadProblem = false;
function loadState() {
  try {
    const local = localStorage.getItem(SAVE_KEY) ?? localStorage.getItem(PREVIOUS_KEY);
    if (local) return verified(JSON.parse(local));
  } catch (e) {
    canSave = false;
    loadProblem = true;
  }
  return blank();
}
let s = loadState();
function save() {
  if (loadProblem) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
    canSave = true;
  } catch (e) {
    canSave = false;
  }
}

const maxHp = () => 100 + (s.lvl - 1) * 9 + s.gear[2] * 18 + s.talent[2] * 12;
const attack = () =>
  Math.round((16 + (s.lvl - 1) * 2 + s.gear[0] * 4 + s.talent[0] * 2) * (1 + techBonus('hero') / 100));
const armor = () => s.gear[1] * 2 + s.talent[1] + Math.floor(s.lvl / 3);
const nextLevel = () => 90 + (s.lvl - 1) * 35;
const armyMax = () => 6 + s.lv.barracks * 6;
const clanBonus = (i) => (i >= 0 && s.clan === i ? 15 + s.contrib[i] * 3 : 0);
const bottlePrice = () => campReturn(s.lv.pub);
const nextPlace = () =>
  places.findIndex((p, i) => !s.owned.includes(i) && p.req.every((x) => s.owned.includes(x)));
const dayKey = () => new Date().toLocaleDateString('sv-SE');
const costBuild = (id) =>
  Object.fromEntries(
    ['gold', 'wood', 'iron'].map((k, i) => [
      k,
      Math.round(buildings[id].cost[i] * Math.pow(1.34, s.lv[id] - 1)),
    ]),
  );
const costGear = (i) => ({
  gold: 40 + s.gear[i] * 32,
  iron: 25 + s.gear[i] * 18,
  gem: 1 + Math.floor(s.gear[i] / 3),
});
const timeBuild = (id) =>
  Math.max(
    1,
    Math.round(
      ((6 + (s.lv[id] - 1) * 6 + (id === 'hall' ? 4 : 0)) * cityBuildFactor()) / (1 + techBonus('build') / 100),
    ),
  );
const canPay = (c) => Object.entries(c).every(([k, n]) => s.res[k] >= n);
const canUpgrade = (id) => s.lv[id] < buildLimit(id);
function pay(c) {
  if (!canPay(c)) return false;
  for (const [k, v] of Object.entries(c)) s.res[k] -= v;
  return true;
}
function addLog(msg) {
  s.log.unshift({ msg, time: Date.now() });
  s.log.length = Math.min(50, s.log.length);
  s.read = 0;
}
function gain(reward) {
  const old = s.lvl;
  for (const [k, n] of Object.entries(reward)) {
    if (k === 'xp') s.xp += n;
    else s.res[k] += n;
  }
  while (s.xp >= nextLevel()) {
    s.xp -= nextLevel();
    s.lvl++;
    s.hp = maxHp();
    s.energy = 100;
    s.points += 2;
  }
  if (old !== s.lvl) {
    addLog('Stufe ' + s.lvl + ' erreicht. Im Heldenmenü kannst du deine Punkte verteilen.');
    notify('Stufe ' + s.lvl + ' erreicht!', 'crown');
  }
}

function production() {
  const out = {
    gold: baseRate('gold', s.lv.pub),
    wood: baseRate('wood', s.lv.wood),
    iron: baseRate('iron', s.lv.smith),
    food: baseRate('food', s.lv.farm),
    gem: 0,
  };
  for (const id of s.owned) for (const [k, n] of Object.entries(places[id].bonus)) out[k] += n;
  for (const k of resources) if (k !== 'gem') out[k] += cityPlotBonus(k);
  const adjusted = cityProduction(out);
  for (const k of resources) {
    const bonus = k === 'gem' ? 0 : clanBonus(k === 'gold' ? 0 : 2) + techBonus(k);
    adjusted[k] = Math.round(adjusted[k] * (1 + bonus / 100));
  }
  return adjusted;
}
function produce(ms) {
  if (ms <= 0) return false;
  const population = cityPop();
  let changed = false;
  // Bei langer Abwesenheit wirken Bau- und Forschungsboni erst ab dem
  // tatsächlichen Abschluss. Der Verbrauch bezieht sich auf den Bruttoertrag.
  while (ms > 0) {
    const dt = Math.min(ms, Math.max(1, plotsNextMs()), Math.max(1, eraNextMs()));
    for (const [k, v] of Object.entries(production())) s.res[k] += (v * dt) / 3600000;
    s.energy = Math.min(100, s.energy + dt / 6000);
    if (!s.hunt) s.hp = Math.min(maxHp(), s.hp + dt / 4000);
    cityTick(dt);
    const plotDone = plotsTick(dt);
    const techDone = eraTick(dt);
    if (plotDone || techDone) changed = true;
    ms -= dt;
  }
  return changed || population !== cityPop();
}

function completeBuild() {
  const id = s.job.id;
  s.job = null;
  s.lv[id]++;
  gain({ xp: 18 * s.lv[id] });
  const str = buildings[id].name + ' ist jetzt auf Stufe ' + s.lv[id] + '.';
  addLog(str);
  notify(str, buildings[id].icon);
  chime('reward');
}
function advance(t = Date.now()) {
  // Alle laufenden Vorhaben teilen sich dasselbe Zeitfenster. Auch nach
  // mehr als acht Stunden startet es am zuletzt gespeicherten Zeitpunkt.
  let elapsed = clamp(t - s.last, 0, 8 * 3600000),
    done = false;
  if (s.job && t >= s.job.end) {
    const before = clamp(s.job.end - s.last, 0, elapsed);
    produce(before);
    elapsed -= before;
    completeBuild();
    done = true;
  }
  if (produce(elapsed)) done = true;
  s.last = t;
  return done;
}

function enemy() {
  const n = s.stats.hunts,
    kind = n % 3;
  // Wiederholte Jagden sollen schrittweise schwerer werden. Die Obergrenze
  // verhindert, dass ein reiner Sammler sich den Wald dauerhaft versperrt.
  const tier = Math.min(Math.floor(n / 3), Math.floor((s.lvl - 1) / 2) + s.era * 2, 16);
  const payTier = Math.min(tier, 8);
  return {
    name: ['Wegelagerer', 'Grauwolf', 'Runenwächter'][kind],
    max: [58, 84, 135][kind] + 23 * tier,
    atk: [10, 13, 17][kind] + 2 * tier,
    face: kind + 6,
    reward: {
      gold: [45, 60, 95][kind] + payTier * 6 + s.era * 25,
      wood: [25, 35, 60][kind] + payTier * 5 + s.era * 25,
      iron: 12 + kind * 7 + s.era * 10,
      gem: kind === 2 ? 4 : 1,
      xp: 35 + kind * 15,
      ...(kind === 2 ? { potion: 1 } : {}),
    },
  };
}

function hunting(move) {
  const h = s.hunt,
    m = enemy();
  if (!h) return;
  if (move === 'heal') {
    if (s.hp >= maxHp() || !pay({ potion: 1 })) return;
    s.hp = Math.min(maxHp(), Math.floor(s.hp) + 65);
    h.msg = 'Du trinkst einen Heiltrank.';
    return;
  }
  if (move === 'ult' && h.focus < 2) return;
  const charged = h.turn % 3 === 1,
    guard = move === 'guard';
  const dealt = Math.round(attack() * (guard ? (charged ? 1.25 : 0.35) : move === 'ult' ? 2.55 : 1));
  const taken = Math.max(1, Math.round((m.atk * (charged ? 2.45 : 1) - armor()) * (guard ? 0.18 : 1)));
  h.focus = move === 'ult' ? 0 : Math.min(2, h.focus + (charged && guard ? 2 : 1));
  h.hp = Math.max(0, h.hp - dealt);
  h.turn++;
  if (h.hp > 0) s.hp = Math.max(0, s.hp - taken);
  h.msg = `${guard ? 'Konter' : 'Treffer'} · ${dealt} Schaden verursacht, ${h.hp ? Math.floor(taken) : 0} erlitten.`;
  if (h.hp === 0) {
    s.hunt = null;
    s.stats.hunts++;
    gain(m.reward);
    addLog(m.name + ' im Runenwald besiegt.');
    chime('reward');
    showResult(
      'Sieg im Runenwald',
      m.name + ' besiegt. Du bringst Beute nach Hause.',
      m.reward,
      'open:roam',
      'Weiterziehen',
    );
  } else if (!s.hp) {
    s.hunt = null;
    s.hp = 1;
    addLog('Im Runenwald unterlegen. Eine warme Mahlzeit bringt neue Kraft.');
    showResult(
      'Knapp entkommen',
      'Du bist mit einem Lebenspunkt entkommen. Stärke dich vor dem nächsten Versuch.',
      {},
      'house:pub',
      buildings.pub.name,
      false,
    );
  } else chime('hit');
}

const treasure = { gold: 120, wood: 80, food: 80, iron: 45, gem: 3, potion: 1 };

function spoils(i) {
  const n = i + 1;
  if (s.owned.includes(i)) {
    return { gold: 20 + n * 9, wood: 32 + n * 13, iron: 6 + n * 6, food: 14 + n * 4, xp: 20 + n * 3 };
  }
  return { gold: n * 24 + 50, wood: n * 18 + 40, iron: n * 14 + 22, gem: 1 + Math.ceil(n / 2), xp: 60 + n * 15 };
}
