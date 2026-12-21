/** Battle maps. Plain data so the menu can read it without pulling in three. */
export const MAPS = {
  orbit: {
    id: 'orbit', name: 'Thalassa',
    text: 'Niedriger Orbit über einer Ozeanwelt: freies Schussfeld, hartes Sonnenlicht und eine Werft am Horizont.',
  },
  rings: {
    id: 'rings', name: 'Koros',
    text: 'Mitten im Ringsystem eines Gasriesen, wo Eis- und Felsbrocken Deckung geben und jede Flucht verengen.',
  },
  nebula: {
    id: 'nebula', name: 'Veil-Nebel',
    text: 'Leuchtende Gasfronten und dunkle Staubwände, dazwischen träge Asteroiden und fernes Wetterleuchten.',
  },
  graveyard: {
    id: 'graveyard', name: 'Schiffsfriedhof',
    text: 'Unter einem Roten Zwerg treiben die Wracks einer verlorenen Flotte vor einem geborstenen Planeten.',
  },
  blackhole: {
    id: 'blackhole', name: 'Ereignishorizont',
    text: 'Am Rand eines Schwarzen Lochs, das einen Stern zerreißt und das Licht des ganzen Himmels verbiegt.',
  },
};
export const MAP_ORDER = ['orbit', 'rings', 'nebula', 'graveyard', 'blackhole'];
