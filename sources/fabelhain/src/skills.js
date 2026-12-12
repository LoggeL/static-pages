import { CREATURES as C, STARS } from './data.js';

// Damage and direct healing use the caster's attack. Shield ratios use its max HP.
// These same values drive the combat rules and the numbers in the field guide.
export const SPELLS = [
  { damage: 1.65, dot: 0.52 }, // Zundri
  { damage: 2.15, splash: 1.2 }, // Quelli
  { damage: 1, shield: 0.19, stun: 800 }, // Mooshorn
  { chain: [1.85, 1.25, 0.9] }, // Voltaki
  { damage: 2.4, leech: 0.5 }, // Noxili
  { damage: 1.45, splash: 0.95, stun: 1050 }, // Kiesling
  { shield: 0.16, dot: 0.52 }, // Lavaro
  { heal: 4.8 }, // Perlot
  { damage: 1.7, splash: 1.25, targets: 2, stun: 1050 }, // Sporino
  { ward: 2.35, targets: 2, mana: 22 }, // Wolki
  { damage: 1.95, execute: 1.6 }, // Dämmerwolf
  { damage: 2.25, weak: 4000 }, // Schuppan
  { damage: 1.2, dot: 0.45, spread: 0.38 }, // Glutdrako
  { damage: 2.35, execute: 4.7, threshold: 0.4 }, // Riffzahn
  { heal: 0.99 }, // Blütenreh
  { damage: 1.65, stun: 1050 }, // Donneroch
  { heal: 2.45, haste: 4000, speed: 1.35, targets: 2 }, // Lunaflirr
  { damage: 1.05, hits: 3 }, // Kristallix
  { heal: 0.95, dot: 0.6 }, // Sonnenpfau
  { shield: 0.2, cover: 0.115 }, // Wogart
  { damage: 1.85, splash: 1.2, leech: 0.42, targets: 3, radius: 2 }, // Dornluchs
  { damage: 1.9, splash: 1.05, stun: 1300, targets: 5 }, // Himmelswyrm
  { weak: 4000, recovery: 0.3, radius: 2 }, // Ursaun
  { heal: 3.6, ward: 3 }, // Bernherz
  { damage: 1.15, leech: 0.5, passive: 0.25, stun: 1000, radius: 2 }, // Wurzelkönig
  { dot: 0.57, interval: 0.62 }, // Aschmähne
  { damage: 1.15, shield: 0.23 }, // Astravor
  { damage: 2.1 }, // Nussbold
  { damage: 1.3, dot: 0.48 }, // Glutkröte
  { damage: 1.43, mana: 16, targets: 3 }, // Irrlicht
  { damage: 1.4, targets: 3, weak: 3000 }, // Tiefenflut
  { chain: [1.85, 1.45, 1.1, 0.85], stun: 700 }, // Sturmfeder
  { damage: 1.3, shield: 0.08, radius: 2 }, // Bruchhorn
];
export const WEAKNESS = 0.25;
export const BURN_TIMES = [750, 1500, 2250];
export const PHASE_LIMITS = [0.68, 0.34];

export const PATTERNS = {
  24: {
    kind: 'roots',
    name: 'Wurzelbruch',
    power: [0.19, 0.22, 0.26],
    stun: [0, 250, 450],
    titles: ['Laubkrone', 'Dornenwall', 'Urwuchs'],
    phases: [
      'Wurzeln brechen zweimal unter der dichtesten Gruppe hervor.',
      'Der erste Treffer hält die Gruppe 0,25 s lang fest.',
      'Die Wurzeln greifen schneller und halten 0,45 s fest.',
    ],
  },
  25: {
    kind: 'fire',
    name: 'Glutbahn',
    power: [0.25, 0.27, 0.3],
    titles: ['Funkenflug', 'Flammensturm', 'Höllenglut'],
    phases: [
      'Eine Feuerspur zieht zweimal durch die vollste Spalte.',
      'Zwei Spalten brennen. Unter 50 % LP schlägt der Löwe schneller zu.',
      'Drei Spalten brennen gleichzeitig.',
    ],
  },
  26: {
    kind: 'stars',
    name: 'Sternenschauer',
    power: [0.29, 0.32, 0.35],
    mana: 10,
    titles: ['Mondsichel', 'Finsternis', 'Sternenbruch'],
    phases: [
      'Sterne treffen die Felder der zwei stärksten Angreifer.',
      'Drei Felder glühen. Unter 50 % LP erhält Astravor einen Schild.',
      'Vier Felder glühen. Der Einschlag raubt 10 Mana.',
    ],
  },
  30: {
    kind: 'tide',
    name: 'Flutwelle',
    power: [0.32, 0.35, 0.38],
    titles: ['Brandung', 'Springflut', 'Sturmflut'],
    phases: [
      'Die Flut trifft die dichteste Reihe zweimal.',
      'Die erste Welle drückt Gegner ein Feld zurück, sofern Platz ist.',
      'Die Flut erfasst zwei benachbarte Reihen und drückt Gegner zurück.',
    ],
  },
  31: {
    kind: 'storm',
    name: 'Kettengewitter',
    power: [0.31, 0.34, 0.37],
    reach: 2,
    titles: ['Aufladung', 'Donnerfront', 'Orkan'],
    phases: [
      'Ein Blitz verbindet zwei Ziele mit höchstens zwei Feldern Abstand.',
      'Der Blitz springt auf bis zu vier Felder über.',
      'Die Kette erfasst bis zu sechs Felder. Große Abstände unterbrechen sie.',
    ],
  },
  32: {
    kind: 'quake',
    name: 'Schollenbruch',
    power: [0.36, 0.42, 0.44],
    titles: ['Vorbeben', 'Bruchlinie', 'Bergsturz'],
    phases: [
      'Der innere Ring bebt im Abstand von einem Feld.',
      'Das Beben trifft den äußeren Ring in zwei Feldern Abstand.',
      'Beide Ringe brechen gleichzeitig auf.',
    ],
  },
};

export function bossPhases(id) {
  return PATTERNS[id]?.phases.slice() ?? [];
}
export function phaseNames(id) {
  return PATTERNS[id]?.titles.slice() ?? [];
}

const decimal = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
const sec = (ms) => decimal(ms / 1000) + ' s';
const percent = (n) => decimal(n * 100) + ' %';
const finite = (n, fallback) => (Number.isFinite(n) ? n : fallback);

// Values before overkill, type advantage, temporary debuffs, crits and late-fight escalation.
export function skillText(unit) {
  const u = typeof unit === 'number' ? { id: unit } : unit;
  const c = C[u?.id],
    p = SPELLS[u?.id];
  if (!c || !p) return '';
  const scale = STARS[u.star] || 1;
  const attack = finite(u.atk, Math.round(c.atk * scale));
  const hp = finite(u.max, Math.round(c.hp * scale));
  const skill = finite(u.skill, 1),
    support = finite(u.support, 1);
  const dmg = (n = p.damage) => Math.round(attack * n * skill);
  const heal = (n = p.heal) => Math.round(attack * n * support);
  const shield = (n = p.shield) => Math.round(hp * n * support);
  const ticks = (n = p.dot) => BURN_TIMES.length + ' × ' + dmg(n);
  const weak = () => sec(p.weak) + ' lang ' + percent(WEAKNESS) + ' weniger Schaden';
  const chain = () => p.chain.map((x) => dmg(x)).join(' / ');
  switch (c.id) {
    case 0:
      return `${dmg()} Schaden sofort, danach ${ticks()} Brandschaden.`;
    case 1:
      return `${dmg()} Schaden am Ziel und ${dmg(p.splash)} an jedem direkten Nachbarn.`;
    case 2:
      return `${shield()} Schildpunkte für sich selbst. Das Ziel nimmt ${dmg()} Schaden und ist ${sec(p.stun)} betäubt.`;
    case 3:
      return `Der Blitz springt auf bis zu drei Gegner über und verursacht der Reihe nach ${chain()} Schaden.`;
    case 4:
      return `${dmg()} Schaden. Heilt sich um ${percent(p.leech * support)} des verursachten Schadens.`;
    case 5:
      return `${dmg()} Schaden und ${sec(p.stun)} Betäubung am Ziel. Nachbarn erleiden ${dmg(p.splash)} Schaden.`;
    case 6:
      return `${shield()} Schildpunkte für sich selbst und ${ticks()} Brandschaden an allen angrenzenden Feinden.`;
    case 7:
      return `Heilt das Teammitglied mit dem niedrigsten Lebensanteil um ${heal()} LP.`;
    case 8:
      return `Trifft zwei Gegner für ${dmg()} und ${dmg(p.splash)} Schaden. Beide schlafen ${sec(p.stun)} lang.`;
    case 9:
      return `Die zwei am schwersten verletzten Verbündeten erhalten je ${heal(p.ward)} Schildpunkte und ${p.mana} Mana.`;
    case 10:
      return `Springt zum schwächsten Gegner. Je mehr LP ihm fehlen, desto höher der Schaden (${dmg()} bis ${dmg(p.damage + p.execute)}).`;
    case 11:
      return `Zerstört den Schild und trifft für ${dmg()} Schaden. Das Ziel verursacht ${weak()}.`;
    case 12:
      return `${dmg()} Schaden und ${ticks()} Brandschaden am Ziel. Nachbarn erleiden ${ticks(p.spread)} Brandschaden.`;
    case 13:
      return `${dmg()} Schaden. Hat das Ziel weniger als ${percent(p.threshold)} LP, steigt der Schaden auf ${dmg(p.execute)}.`;
    case 14:
      return `Heilt alle im Team um je ${heal()} LP.`;
    case 15:
      return `Alle angrenzenden Gegner erleiden ${dmg()} Schaden und sind ${sec(p.stun)} betäubt.`;
    case 16:
      return `Heilt zwei Teammitglieder um je ${heal()} LP. Sie greifen ${sec(p.haste)} lang ${percent(p.speed - 1)} schneller an.`;
    case 17:
      return `${p.hits} Splitter mit je ${dmg()} Schaden. Fällt das Ziel, treffen übrige Splitter den nächsten Gegner.`;
    case 18:
      return `Heilt alle im Team um je ${heal()} LP. Der stärkste Gegner erleidet ${ticks()} Brandschaden.`;
    case 19:
      return `Erhält ${shield()} Schildpunkte. Angrenzende Verbündete erhalten je ${shield(p.cover)}.`;
    case 20:
      return `${dmg()} Schaden am Ziel und ${dmg(p.splash)} an bis zu zwei nahen Gegnern. Heilt sich um ${percent(p.leech * support)} des Schadens.`;
    case 21:
      return `${dmg()} Schaden und ${sec(p.stun)} Betäubung am Ziel. Bis zu vier weitere Gegner erleiden je ${dmg(p.splash)} Schaden.`;
    case 22:
      return `Gegner im Umkreis von zwei Feldern verursachen ${weak()}. Heilt ${percent(p.recovery * support)} der fehlenden LP.`;
    case 23:
      return `Heilt das schwächste Teammitglied um ${heal()} LP und gibt ihm ${heal(p.ward)} Schildpunkte.`;
    case 24:
      return `${dmg()} Schaden und ${sec(p.stun)} Betäubung im Umkreis von zwei Feldern. Heilt sich um ${percent(p.leech)} des Fähigkeitsschadens und ${percent(p.passive)} des Angriffsschadens.`;
    case 25:
      return `Alle Gegner erleiden ${ticks()} Brandschaden. Unter 50 % LP verkürzt sich die Angriffszeit um ${percent(1 - p.interval)}.`;
    case 26:
      return `${dmg()} Schaden an jedem Gegner. Unter 50 % LP erhält Astravor einmalig ${shield()} Schildpunkte.`;
    case 27:
      return `Trifft den Gegner mit dem niedrigsten Lebensanteil für ${dmg()} Schaden.`;
    case 28:
      return `Springt zur hinteren Reihe. Gegner am Landepunkt erleiden ${dmg()} Schaden und ${ticks()} Brandschaden.`;
    case 29:
      return `Trifft bis zu drei Gegner für je ${dmg()} Schaden und stiehlt jedem bis zu ${p.mana} Mana.`;
    case 30:
      return `Die drei stärksten Angreifer erleiden je ${dmg()} Schaden und verursachen ${weak()}.`;
    case 31:
      return `Der Blitz trifft bis zu vier Gegner für ${chain()} Schaden. Das erste Ziel ist ${sec(p.stun)} betäubt.`;
    case 32:
      return `Erhält ${shield()} Schildpunkte. Gegner im Umkreis von zwei Feldern erleiden je ${dmg()} Schaden.`;
  }
}
