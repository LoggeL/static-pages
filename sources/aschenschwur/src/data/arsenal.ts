export const elements = {
  steel: { name: 'Stahl', color: '#e4d7ba' },
  fire: { name: 'Feuer', color: '#ff9b59' },
  frost: { name: 'Frost', color: '#7adfff' },
  shock: { name: 'Blitz', color: '#c4a0ff' },
  sun: { name: 'Licht', color: '#ffe385' },
  blight: { name: 'Gift', color: '#b8e378' },
  abyss: { name: 'Schatten', color: '#ee93f3' },
}
export type Element = keyof typeof elements
export const towerIds = ['bow', 'fire', 'frost', 'storm', 'sun', 'plague', 'bell', 'mortar'] as const
export type TowerId = (typeof towerIds)[number]
export const spellIds = ['meteor', 'freeze', 'heal', 'curse', 'haste', 'void', 'chain', 'ward'] as const
export type SpellId = (typeof spellIds)[number]
export interface Turret {
  name: string
  element: Element
  cost: number
  interval: number
  damage: number
  range: number
  title: string
  desc: string
  a: [string, string]
  b: [string, string]
  unlock: number
  gate: number
}
export const towers: Record<TowerId, Turret> = {
  bow: {
    name: 'Wachturm',
    element: 'steel',
    cost: 65,
    interval: 0.79,
    damage: 18,
    range: 255,
    title: 'Einzelziel',
    desc: 'Schnelle Bolzen mit großer Reichweite. Gegen einzelne Läufer besonders wirksam.',
    a: ['Doppelsehne', 'Ein zweiter Bolzen trifft einen anderen Gegner mit 80 % Schaden.'],
    b: ['Königsjäger', '+65 % Schaden gegen Bosse und Eliten. Jeder vierte Schuss ist ein Volltreffer.'],
    unlock: 0,
    gate: 0,
  },
  fire: {
    name: 'Scheiterhain',
    element: 'fire',
    cost: 95,
    interval: 1.75,
    damage: 30,
    range: 213,
    title: 'Flächenbrand',
    desc: 'Feuerbälle treffen Gruppen im Umkreis von 80 und setzen sie für 2,5 s in Brand.',
    a: ['Flammenmeer', 'Der Explosionsradius steigt auf 122. Der Brand hält doppelt so lange.'],
    b: ['Ascheregen', 'Bei jedem zweiten Schuss regnet ein weiterer Feuerball auf die Nachhut.'],
    unlock: 0,
    gate: 0,
  },
  frost: {
    name: 'Reifspitze',
    element: 'frost',
    cost: 80,
    interval: 1.13,
    damage: 19,
    range: 205,
    title: 'Verlangsamung',
    desc: 'Eis verlangsamt ein Ziel 2 s lang um 38 %. Bosse wehren die Hälfte der Verlangsamung ab.',
    a: ['Eisfeld', 'Frost erfasst alle Gegner im Umkreis von 83.'],
    b: ['Gletscherbruch', '+60 % Schaden. Jeder dritte Treffer friert das Ziel für 1 s ein.'],
    unlock: 0,
    gate: 0,
  },
  storm: {
    name: 'Sturmspule',
    element: 'shock',
    cost: 115,
    interval: 1.46,
    damage: 30,
    range: 224,
    title: 'Kettenblitz',
    desc: 'Springt auf bis zu zwei weitere Ziele in der Nähe über. Jeder Sprung behält 72 % Schaden.',
    a: ['Gewitter', 'Bis zu fünf Sprünge. Jeder Sprung behält 85 % Schaden.'],
    b: ['Donnerkeil', 'Keine Sprünge. Der Hauptschlag trifft mit 220 % Kraft und ignoriert Blitzresistenz.'],
    unlock: 0,
    gate: 0,
  },
  sun: {
    name: 'Sonnenaltar',
    element: 'sun',
    cost: 125,
    interval: 1.25,
    damage: 26,
    range: 214,
    title: 'Strahlenaura',
    desc: 'Strahlt Licht aus und beschleunigt andere Türme in 230 Reichweite um 16 %. Nur die stärkste Aura zählt.',
    a: ['Mittagssonne', 'Alle Türme im Umkreis von 280 feuern 28 % schneller.'],
    b: ['Gericht', 'Licht richtet 130 % mehr Schaden bei Gegnern unter halbem Leben an.'],
    unlock: 50,
    gate: 0,
  },
  plague: {
    name: 'Pestkelch',
    element: 'blight',
    cost: 85,
    interval: 0.98,
    damage: 12,
    range: 226,
    title: 'Vergiftung',
    desc: 'Jeder Treffer hinterlässt 5 s Gift. Bis zu fünf Stapel. Senkt die Heilung des Ziels um 70 %.',
    a: ['Pesthauch', 'Ein vergifteter Gegner gibt Gift beim Tod an alle im Umkreis von 115 weiter.'],
    b: ['Ätzendes Blut', 'Vergiftete Ziele erleiden 26 % mehr Schaden aus allen Quellen.'],
    unlock: 35,
    gate: 0,
  },
  bell: {
    name: 'Nachtglocke',
    element: 'abyss',
    cost: 140,
    interval: 2.55,
    damage: 41,
    range: 184,
    title: 'Schallwelle',
    desc: 'Ein Schlag trifft alle Gegner in Reichweite. Jeder dritte Schlag stößt normale Feinde zurück.',
    a: ['Totenklage', 'Reichweite +24 %. Jeder zweite Schlag stößt Feinde zurück.'],
    b: ['Seelenzehrung', '+50 % Schaden. Die Glocke bringt pro Todesstoß 3 zusätzliches Gold.'],
    unlock: 90,
    gate: 5,
  },
  mortar: {
    name: 'Bollwerk',
    element: 'steel',
    cost: 155,
    interval: 3.0,
    damage: 86,
    range: 290,
    title: 'Belagerung',
    desc: 'Schwere Geschosse treffen im Umkreis von 92 und verringern Stahlresistenz für 4 s um 40 Prozentpunkte.',
    a: ['Trümmerhagel', 'Explosionsradius 132. Erhöht den Schaden um 18 %.'],
    b: ['Mauerbrecher', 'Doppelter Schaden am Hauptziel. Durchschlägt sämtliche Schilde.'],
    unlock: 145,
    gate: 10,
  },
}
export const spellKeys = ['Q', 'E', 'R', 'F']
export interface Spell {
  name: string
  desc: string
  cd: number
  radius: number
  cost: number
  gate: number
  hue: string
}
export const spells: Record<SpellId, Spell> = {
  meteor: {
    name: 'Sternenfall',
    desc: 'Ein Meteor schlägt ein und verbrennt alle im Zielkreis. Der Schaden steigt mit der Welle.',
    cd: 24,
    radius: 182,
    cost: 0,
    gate: 0,
    hue: '#ff9057',
  },
  freeze: {
    name: 'Winterbann',
    desc: 'Friert Gegner im Zielkreis 4 s lang ein. Bosse erstarren für 1,6 s.',
    cd: 30,
    radius: 228,
    cost: 0,
    gate: 0,
    hue: '#8ae9ff',
  },
  heal: {
    name: 'Lebensfunke',
    desc: 'Stellt sofort 4 Leben der Zuflucht wieder her.',
    cd: 54,
    radius: 0,
    cost: 35,
    gate: 0,
    hue: '#87ebb3',
  },
  curse: {
    name: 'Blutsiegel',
    desc: 'Verflucht die Opfer 8 s lang. Sie erleiden 65 % mehr Schaden.',
    cd: 29,
    radius: 196,
    cost: 50,
    gate: 0,
    hue: '#ff8172',
  },
  haste: {
    name: 'Stundenschlag',
    desc: 'Alle Türme feuern für 9 s mit 75 % mehr Tempo.',
    cd: 36,
    radius: 0,
    cost: 75,
    gate: 3,
    hue: '#ffe185',
  },
  void: {
    name: 'Leerenriss',
    desc: 'Wirft alle im Kreis 270 Schritte zurück. Bosse weichen 65 Schritte. Verursacht Schattenschaden.',
    cd: 31,
    radius: 220,
    cost: 100,
    gate: 5,
    hue: '#db93ff',
  },
  chain: {
    name: 'Himmelszorn',
    desc: 'Trifft die 12 vordersten Gegner mit Blitzschaden. Einzelziele erleiden doppelte Wucht.',
    cd: 24,
    radius: 0,
    cost: 125,
    gate: 7,
    hue: '#99bbff',
  },
  ward: {
    name: 'Goldene Wacht',
    desc: 'Die Zuflucht wehrt 5 s lang jeden Durchbruch ab und alle Türme verlieren ihre Betäubung.',
    cd: 45,
    radius: 0,
    cost: 155,
    gate: 10,
    hue: '#ffdb83',
  },
}
export const priorityTypes = ['first', 'strong', 'weak', 'last'] as const
export type Aim = (typeof priorityTypes)[number]
export const priorities = { first: 'Erster', strong: 'Stärkster', weak: 'Schwächster', last: 'Letzter' }
export const rankScale = [0, 1, 1.66, 2.52, 3.98, 5.85]
export const rankCost = [0, 1, 0.9, 1.55, 2.65, 4.0]
export const rNum = ['', 'I', 'II', 'III', 'IV', 'V', 'VI']
