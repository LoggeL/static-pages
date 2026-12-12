import { type SpellId, type TowerId, spellIds, towerIds, spells, towers } from './arsenal'
import { type Kind, type Boss, foeIds } from './bestiary'
import { maps } from './maps'

export const baseStats = {
  life: 20,
  gold: 180,
  damage: 1,
  speed: 1,
  range: 1,
  crit: 0.04,
  boss: 1,
  critDmg: 1.75,
  steel: 1,
  fire: 1,
  frost: 1,
  shock: 1,
  sun: 1,
  blight: 1,
  abyss: 1,
  power: 1,
  cooldown: 1,
  healing: 0,
  income: 0,
  wealth: 1,
  souls: 1,
  upgrade: 1,
  build: 1,
  parry: 0,
  slow: 0,
  revive: 0,
  haste: 0,
  spellTime: 1,
  foeSpeed: 1,
  foeHP: 1,
  guard: 0,
  damageLow: 0,
  overkill: 0,
  burns: 1,
  poison: 1,
  stun: 1,
  pierce: 0,
  firstCast: 0,
  goldOnParry: 0,
  spellOnKill: 0,
  synergy: 1,
  bleed: 0,
  rerolls: 0,
  repulse: 1,
  interest: 0,
}
export type Stats = typeof baseStats
export type Buff = Partial<Stats>
export function addStats(target: Stats, add: Buff, level = 1) {
  for (const key of Object.keys(add) as (keyof Stats)[]) target[key] += (add[key] ?? 0) * level
}
type Category = 'talents' | 'spaces' | 'units' | 'paths' | 'magic' | 'gear' | 'pacts' | 'regions'
export interface Node {
  id: string
  tab: Category
  title: string
  desc: string
  costs: number[]
  gate: number
  icon: number
  buff?: Buff
  requires?: string
}
export interface Gear {
  name: string
  desc: string
  cost: number
  buff: Buff
}
export const gearSlots = ['Helm', 'Brust', 'Hände', 'Ring']
export const sets = [
  {
    name: 'Wache',
    bg: 'shrine',
    two: '+10 % Stahlschaden',
    four: 'Eine zweite Chance mit 8 Leben',
    bonus: { steel: 0.1 },
    full: { revive: 8 },
    gate: 0,
  },
  {
    name: 'Raureif',
    bg: 'shrine-frost',
    two: '10 % kürzere Zauberpausen',
    four: '+22 % Zauberkraft und +30 % Zauberdauer',
    bonus: { cooldown: -0.1 },
    full: { power: 0.22, spellTime: 0.3 },
    gate: 0,
  },
  {
    name: 'Dornbund',
    bg: 'shrine-thorn',
    two: '+12 % Gold für Abschüsse',
    four: '+40 % kritischer Schaden und +8 % Volltrefferchance',
    bonus: { wealth: 0.12 },
    full: { critDmg: 0.4, crit: 0.08 },
    gate: 3,
  },
  {
    name: 'Sonnenhof',
    bg: 'shrine-sun',
    two: '+18 % Schaden gegen Bosse',
    four: '+18 % Schaden und 12 Gold bei jeder Parade',
    bonus: { boss: 0.18 },
    full: { damage: 0.18, goldOnParry: 12 },
    gate: 10,
  },
] as const
export const gear: Gear[] = [
  { name: 'Helm der Wacht', desc: '+2 Leben', cost: 12, buff: { life: 2 } },
  { name: 'Eisenwams', desc: '+4 Leben', cost: 25, buff: { life: 4 } },
  { name: 'Rauhände', desc: '+7 % Angriffstempo', cost: 35, buff: { speed: 0.07 } },
  { name: 'Eidring', desc: '+0,18 s für Paraden', cost: 50, buff: { parry: 0.18 } },
  { name: 'Nordkapuze', desc: '+18 % Zauberkraft', cost: 26, buff: { power: 0.18 } },
  {
    name: 'Wintermantel',
    desc: '+18 % Frostschaden und +5 % Verlangsamung',
    cost: 45,
    buff: { frost: 0.18, slow: 0.05 },
  },
  { name: 'Eisgriff', desc: '+17 % Blitzschaden', cost: 62, buff: { shock: 0.17 } },
  { name: 'Taureif', desc: '8 % kürzere Zauberpausen', cost: 75, buff: { cooldown: -0.08 } },
  { name: 'Blattmaske', desc: '+4 % Chance auf Volltreffer', cost: 38, buff: { crit: 0.04 } },
  {
    name: 'Dornenhaut',
    desc: '+24 % Giftschaden und +10 % Schattenschaden',
    cost: 65,
    buff: { blight: 0.24, abyss: 0.1 },
  },
  { name: 'Rindenklauen', desc: '−7 % Baukosten', cost: 75, buff: { build: -0.07 } },
  { name: 'Grüner Schwur', desc: '+35 Startgold', cost: 95, buff: { gold: 35 } },
  { name: 'Mittagskrone', desc: '+9 % Turmschaden', cost: 95, buff: { damage: 0.09 } },
  { name: 'Sonnenschild', desc: '+5 Leben und +22 % Lichtschaden', cost: 120, buff: { life: 5, sun: 0.22 } },
  { name: 'Lichtfinger', desc: '+12 % Angriffstempo', cost: 155, buff: { speed: 0.12 } },
  { name: 'Tagessiegel', desc: '+14 % Seelen', cost: 175, buff: { souls: 0.14 } },
]
export const pacts = [
  { name: 'Freie Wacht', desc: 'Beginne ohne weiteren Schwur.', effect: {}, gate: 0, cost: 0, icon: 7 },
  {
    name: 'Bluteid',
    desc: 'Nur 8 Grundleben. Dafür +27 % Turmschaden und +18 % Seelen.',
    effect: { life: -12, damage: 0.27, souls: 0.18 },
    gate: 0,
    cost: 55,
    icon: 3,
  },
  {
    name: 'Pfad der Hexe',
    desc: '−16 % Turmschaden. Zauber wirken 45 % länger, laden 25 % schneller und treffen 40 % härter.',
    effect: { damage: -0.16, spellTime: 0.45, cooldown: -0.25, power: 0.4 },
    gate: 4,
    cost: 85,
    icon: 11,
  },
  {
    name: 'Gier des Königs',
    desc: 'Gegner haben 24 % mehr Leben. +65 Startgold, +25 % Gold für Abschüsse und +32 % Seelen.',
    effect: { foeHP: 0.24, gold: 65, wealth: 0.25, souls: 0.32 },
    gate: 7,
    cost: 105,
    icon: 9,
  },
  {
    name: 'Nachtwache',
    desc: 'Alle Gegner laufen 20 % schneller. +36 % Schaden beim Konter und +66 % Seelen.',
    effect: { foeSpeed: 0.2, souls: 0.66 },
    gate: 15,
    cost: 190,
    icon: 12,
  },
] as const
export const nodes: Node[] = [
  {
    id: 'might',
    tab: 'talents',
    title: 'Klingeneid',
    desc: 'Turmschaden +6 % je Rang.',
    costs: [15, 30, 55, 90, 145, 220, 330, 490],
    gate: 0,
    icon: 10,
    buff: { damage: 0.06 },
  },
  {
    id: 'purse',
    tab: 'talents',
    title: 'Wegzehrung',
    desc: 'Startgold +20 je Rang.',
    costs: [14, 30, 60, 95, 160, 250],
    gate: 0,
    icon: 9,
    buff: { gold: 20 },
  },
  {
    id: 'health',
    tab: 'talents',
    title: 'Glutherz',
    desc: 'Leben der Zuflucht +2 je Rang.',
    costs: [10, 24, 46, 80, 120, 190],
    gate: 0,
    icon: 8,
    buff: { life: 2 },
  },
  {
    id: 'command',
    tab: 'talents',
    title: 'Taktgefühl',
    desc: 'Angriffstempo +5 % je Rang.',
    costs: [20, 40, 65, 125, 205, 340],
    gate: 0,
    icon: 4,
    buff: { speed: 0.05 },
  },
  {
    id: 'reach',
    tab: 'talents',
    title: 'Fernsicht',
    desc: 'Reichweite +3 % je Rang.',
    costs: [32, 55, 90, 160],
    gate: 0,
    icon: 6,
    buff: { range: 0.03 },
  },
  {
    id: 'income',
    tab: 'talents',
    title: 'Zollrecht',
    desc: 'Nach jeder Welle +6 Gold je Rang.',
    costs: [22, 50, 100, 180],
    gate: 0,
    icon: 15,
    buff: { income: 6 },
  },
  {
    id: 'parry',
    tab: 'talents',
    title: 'Ruhige Hand',
    desc: 'Das Zeitfenster für Paraden steigt um 0,10 s je Rang.',
    costs: [26, 58, 98],
    gate: 3,
    icon: 7,
    buff: { parry: 0.1 },
  },
  {
    id: 'wizard',
    tab: 'talents',
    title: 'Bannschrift',
    desc: 'Zauberkraft +10 % je Rang.',
    costs: [30, 60, 110, 180, 270],
    gate: 0,
    icon: 11,
    buff: { power: 0.1 },
  },
  {
    id: 'giant',
    tab: 'talents',
    title: 'Königsmord',
    desc: 'Schaden gegen Bosse +10 % je Rang.',
    costs: [32, 68, 124, 202, 305],
    gate: 4,
    icon: 12,
    buff: { boss: 0.1 },
  },
  {
    id: 'harvest',
    tab: 'talents',
    title: 'Seelenlese',
    desc: '+8 % Seelen je Rang.',
    costs: [50, 100, 155, 250],
    gate: 5,
    icon: 14,
    buff: { souls: 0.08 },
  },
  {
    id: 'forging',
    tab: 'talents',
    title: 'Meisterschmied',
    desc: 'Aufwertungen kosten 4 % weniger je Rang.',
    costs: [75, 130, 225, 370],
    gate: 7,
    icon: 0,
    buff: { upgrade: -0.04 },
  },
  {
    id: 'veil',
    tab: 'talents',
    title: 'Schleierbruch',
    desc: 'Alle Schadensarten durchdringen je Rang 4 Prozentpunkte positiver Resistenz.',
    costs: [80, 160, 290, 450],
    gate: 10,
    icon: 5,
    buff: { pierce: 0.04 },
  },
  {
    id: 'towerSlots',
    tab: 'spaces',
    title: 'Turmplätze',
    desc: 'Je Rang einen weiteren Turmtyp im Baumenü mitführen. Anfangs vier, höchstens sechs.',
    costs: [45, 130],
    gate: 0,
    icon: 9,
  },
  {
    id: 'magicSlots',
    tab: 'spaces',
    title: 'Zauberplätze',
    desc: 'Je Rang einen weiteren Zauber ausrüsten. Anfangs zwei, höchstens vier.',
    costs: [60, 155],
    gate: 0,
    icon: 11,
  },
  {
    id: 'gloves',
    tab: 'spaces',
    title: 'Handschuhplatz',
    desc: 'Schaltet den dritten Rüstungsplatz frei. Passende Handschuhe findest du in der Rüstkammer.',
    costs: [26],
    gate: 0,
    icon: 10,
  },
  {
    id: 'ring',
    tab: 'spaces',
    title: 'Ringplatz',
    desc: 'Erlaubt Ringe und damit den Bonus eines vollständigen Sets.',
    costs: [55],
    gate: 0,
    icon: 15,
  },
  {
    id: 'reroll',
    tab: 'spaces',
    title: 'Neuer Wurf',
    desc: 'Die angebotenen Relikte einmal je Rang und Lauf kostenlos neu ziehen.',
    costs: [35, 70, 130],
    gate: 0,
    icon: 14,
    buff: { rerolls: 1 },
  },
  {
    id: 'rank4',
    tab: 'paths',
    title: 'Baukunst IV',
    desc: 'Alle Türme lassen sich bis Stufe IV ausbauen.',
    costs: [55],
    gate: 3,
    icon: 9,
  },
  {
    id: 'rank5',
    tab: 'paths',
    title: 'Baukunst V',
    desc: 'Alle Türme lassen sich bis Stufe V ausbauen.',
    costs: [150],
    gate: 7,
    icon: 15,
    requires: 'rank4',
  },
  {
    id: 'legacy',
    tab: 'paths',
    title: 'Verbotene Reliquien',
    desc: 'Ergänzt die Auswahl um sechs mächtige Relikte.',
    costs: [85],
    gate: 5,
    icon: 12,
  },
  ...towerIds
    .slice(4)
    .map((id): Node => ({
      id: 'tower-' + id,
      tab: 'units',
      title: towers[id].name,
      desc: towers[id].desc,
      costs: [towers[id].unlock],
      gate: towers[id].gate,
      icon: 0,
    })),
  ...towerIds.map((id, i): Node => ({
    id: 'path-' + id,
    tab: 'paths',
    title: towers[id].b[0],
    desc: towers[id].name + ' III · ' + towers[id].b[1],
    costs: [i < 4 ? 30 : 65],
    gate: 0,
    icon: i,
    requires: i < 4 ? undefined : 'tower-' + id,
  })),
  ...spellIds
    .slice(2)
    .map((id, i): Node => ({
      id: 'spell-' + id,
      tab: 'magic',
      title: spells[id].name,
      desc: spells[id].desc,
      costs: [spells[id].cost],
      gate: spells[id].gate,
      icon: i + 2,
    })),
  ...gear.map((g, i): Node => ({
    id: 'gear-' + i,
    tab: 'gear',
    title: g.name,
    desc: g.desc,
    costs: [g.cost],
    gate: sets[Math.floor(i / 4)].gate,
    icon: i,
    requires: i % 4 === 2 ? 'gloves' : i % 4 === 3 ? 'ring' : undefined,
  })),
  ...pacts
    .slice(1)
    .map((p, i): Node => ({
      id: 'pact-' + (i + 1),
      tab: 'pacts',
      title: p.name,
      desc: p.desc,
      costs: [p.cost],
      gate: p.gate,
      icon: p.icon,
    })),
  ...maps
    .slice(1)
    .map((m, i): Node => ({
      id: 'map-' + (i + 1),
      tab: 'regions',
      title: m.name,
      desc: m.text,
      costs: [i ? 105 : 45],
      gate: m.require,
      icon: 0,
    })),
]
export const nodeById: Record<string, Node> = Object.fromEntries(nodes.map(n => [n.id, n]))
export interface LogEntry {
  region: number
  waves: number
  kills: number
  souls: number
  parries: number
  date: number
  retreat: boolean
}
export interface Profile {
  souls: number
  best: number
  kills: number
  parries: number
  earned: number
  runs: number
  levels: Record<string, number>
  seen: Partial<Record<Kind, number>>
  slain: Partial<Record<Kind, number>>
  kit: {
    gear: number[]
    towers: TowerId[]
    spells: SpellId[]
    region: number
    pact: number
    echo?: Boss | null
  }
  history: LogEntry[]
  records: number[]
  trophies: string[]
  found: string[]
}
export function newProfile(): Profile {
  return {
    souls: 0,
    best: 0,
    kills: 0,
    parries: 0,
    earned: 0,
    runs: 0,
    levels: {},
    seen: {},
    slain: {},
    kit: {
      echo: null,
      gear: [-1, -1, -1, -1],
      towers: towerIds.slice(0, 4),
      spells: spellIds.slice(0, 2),
      region: 0,
      pact: 0,
    },
    history: [],
    records: [0, 0, 0],
    trophies: [],
    found: [],
  }
}
export const maxRank = (p: Profile) => (p.levels.rank5 ? 5 : p.levels.rank4 ? 4 : 3)
export const towerSlots = (p: Profile) => 4 + (p.levels.towerSlots || 0)
export const magicSlots = (p: Profile) => 2 + (p.levels.magicSlots || 0)
export const ownedTower = (p: Profile, id: TowerId) =>
  !!(towers[id] && (!towers[id].unlock || p.levels['tower-' + id]))
export const ownedSpell = (p: Profile, id: SpellId) =>
  !!(spells[id] && (!spells[id].cost || p.levels['spell-' + id]))
export const price = (p: Profile, n: Node) => n.costs[p.levels[n.id] || 0]
export function lockReason(p: Profile, n: Node) {
  if (p.best < n.gate) return 'Welle ' + n.gate + ' überstehen'
  if (n.requires && !p.levels[n.requires]) return 'Zuerst ' + nodeById[n.requires].title
  return ''
}
export function buy(p: Profile, id: string) {
  const n = nodeById[id]
  if (!n || lockReason(p, n)) return false
  const cost = price(p, n)
  if (cost === undefined || p.souls < cost) return false
  p.souls -= cost
  p.levels[id] = (p.levels[id] || 0) + 1
  const [cat, index] = id.split('-')
  if (cat === 'gear' && p.kit.gear[+index % 4] === -1) p.kit.gear[+index % 4] = +index
  if (cat === 'tower' && p.kit.towers.length < towerSlots(p)) p.kit.towers.push(index as TowerId)
  if (cat === 'spell' && p.kit.spells.length < magicSlots(p)) p.kit.spells.push(index as SpellId)
  return true
}
export function gearCount(p: Profile, s: number) {
  return p.kit.gear.filter(i => Math.floor(i / 4) === s).length
}
export function statsFor(p: Profile) {
  const stats = { ...baseStats }
  nodes.forEach(n => {
    if (n.buff && p.levels[n.id]) addStats(stats, n.buff, p.levels[n.id])
  })
  p.kit.gear.forEach(i => {
    if (i >= 0) addStats(stats, gear[i].buff)
  })
  sets.forEach((s, i) => {
    const count = gearCount(p, i)
    if (count >= 2) addStats(stats, s.bonus)
    if (count === 4) addStats(stats, s.full)
  })
  addStats(stats, pacts[p.kit.pact].effect)
  return stats
}
export interface Feat {
  id: string
  title: string
  desc: string
  reward: number
  icon: number
  test: (p: Profile, log: LogEntry) => boolean
}
export const feats: Feat[] = [
  {
    id: 'blood',
    title: 'Erstes Licht',
    desc: 'Überstehe eine Welle.',
    reward: 10,
    icon: 0,
    test: (_, l) => l.waves >= 1,
  },
  {
    id: 'slayer',
    title: 'Die Stille danach',
    desc: 'Besiege Malkor.',
    reward: 25,
    icon: 12,
    test: p => !!p.slain.bell,
  },
  {
    id: 'reply',
    title: 'Gegenschlag',
    desc: 'Pariere drei Bossangriffe in einem Lauf.',
    reward: 30,
    icon: 7,
    test: (_, l) => l.parries >= 3,
  },
  { id: 'red', title: 'Brautgabe', desc: 'Besiege Ilva.', reward: 40, icon: 13, test: p => !!p.slain.widow },
  {
    id: 'tracks',
    title: 'Spuren im Schnee',
    desc: 'Halte 10 Wellen am Reifsee.',
    reward: 65,
    icon: 1,
    test: p => p.records[1] >= 10,
  },
  {
    id: 'silver',
    title: 'Geweih aus Eis',
    desc: 'Besiege Orun.',
    reward: 65,
    icon: 14,
    test: p => !!p.slain.stag,
  },
  {
    id: 'ash',
    title: 'Rost und Ruß',
    desc: 'Besiege Garos.',
    reward: 90,
    icon: 3,
    test: p => !!p.slain.furnace,
  },
  {
    id: 'dust',
    title: 'Kein Grab blieb leer',
    desc: 'Töte insgesamt 1.000 Feinde.',
    reward: 60,
    icon: 10,
    test: p => p.kills >= 1000,
  },
  {
    id: 'pyre',
    title: 'Hinter der Sonne',
    desc: 'Überstehe 15 Wellen im Glutdom.',
    reward: 120,
    icon: 9,
    test: p => p.records[2] >= 15,
  },
  {
    id: 'skin',
    title: 'Mondsplitter',
    desc: 'Besiege Syrith.',
    reward: 120,
    icon: 5,
    test: p => !!p.slain.serpent,
  },
  {
    id: 'bestiary',
    title: 'Letzter Zeuge',
    desc: 'Begegne allen 19 Arten.',
    reward: 110,
    icon: 11,
    test: p => foeIds.every(k => p.seen[k]),
  },
  {
    id: 'sun',
    title: 'Aschenschwur',
    desc: 'Besiege Aureth.',
    reward: 240,
    icon: 15,
    test: p => !!p.slain.saint,
  },
  {
    id: 'dawn',
    title: 'Ein weiterer Morgen',
    desc: 'Überstehe Welle 35.',
    reward: 300,
    icon: 4,
    test: p => p.best >= 35,
  },
]
