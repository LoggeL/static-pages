/** Battle maps. Plain data so the menu can read it without pulling in three. effect: what the place does to a battle and what to do about it. */
export const MAPS = {
  orbit: {
    id: 'orbit', name: 'Thalassa',
    text: 'Niedriger Orbit über einer Ozeanwelt: freies Schussfeld, hartes Sonnenlicht und eine Werft am Horizont.',
    effect: 'Unter dem Gefechtsfeld beginnt die Lufthülle, die alles bremst und verbrennt, was hineinsinkt: Bleib oben und dräng beschädigte Gegner nach unten.',
  },
  rings: {
    id: 'rings', name: 'Koros',
    text: 'Mitten im Ringsystem eines Gasriesen, wo Eis- und Felsbrocken Deckung geben und jede Flucht verengen.',
    effect: 'In der Ringebene zermürbt Staub den Schild in Flugrichtung, und ab und zu kreuzt ein Strom aus Felsen das Feld: Kämpf darüber oder flieg dort langsam.',
  },
  nebula: {
    id: 'nebula', name: 'Veil-Nebel',
    text: 'Leuchtende Gasfronten und dunkle Staubwände, dazwischen träge Asteroiden und fernes Wetterleuchten.',
    effect: 'Geladene Gaswolken stören die Zielerfassung, und Blitze schlagen in das Schiff mit dem stärksten Schild: Tauch darin unter, aber senk vorher den Schild.',
  },
  graveyard: {
    id: 'graveyard', name: 'Schiffsfriedhof',
    text: 'Unter einem Roten Zwerg treiben die Wracks einer verlorenen Flotte vor einem geborstenen Planeten.',
    effect: 'In den Wracks liegen noch Munition und Reaktoren, und glühende Brocken brechen auf: Beschieß sie, wenn der Gegner danebensteht, und halt selbst Abstand.',
  },
  blackhole: {
    id: 'blackhole', name: 'Ereignishorizont',
    text: 'Am Rand eines Schwarzen Lochs, das einen Stern zerreißt und das Licht des ganzen Himmels verbiegt.',
    effect: 'Das Schwarze Loch zieht Schiffe, Trümmer und Geschosse zu sich: Halt Abstand, ziel höher und schieß Gegnern den Antrieb weg, die ihm näher sind als du.',
  },
  comet: {
    id: 'comet', name: 'Schweif',
    text: 'Im Schweif eines Riesenkometen reißt der Sternenwind Eis und Gas mit sich, und kantige Eisblöcke geben Deckung im Gegenlicht.',
    effect: 'Böen und Fontänen schieben Schiffe zur Seite, und Eishagel trifft die Seite zum Kern: Dreh den stärksten Schild in den Wind und nutz die Böen als Rückenwind.',
  },
  binary: {
    id: 'binary', name: 'Zwillingsglut',
    text: 'Zwei Sterne zerren aneinander und an einer Lavawelt: blaues Licht von rechts, rote Glut von links, Mondbruchstücke dazwischen.',
    effect: 'Etwa alle 90 Sekunden rollt eine Strahlungswelle über das Feld: Geh vorher in den Schatten eines Brockens oder dreh den stärksten Schild zum Stern.',
  },
};
export const MAP_ORDER = ['orbit', 'rings', 'nebula', 'graveyard', 'blackhole', 'comet', 'binary'];
