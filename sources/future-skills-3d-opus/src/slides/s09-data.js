// S09 · Daten: Bausteine des RENOLIT-Kompetenzmodells (Fakt laut Kursfolie 49/51 – dort OHNE Verbindungslinien
// zu den Future-Skills-Profilen) und UNSERE eigene Zuordnung (didaktisches Modell) samt Handlung aus dem erfundenen Museumsfall.

/** Die zehn Bausteine – Wortlaut wie auf Kursfolie 49/51. `lines` = Umbruch wie auf der Folie. */
export const BLOCKS = [
  { key: 'kunde', name: 'Interne & Externe Kundenorientierung', lines: ['Interne & Externe', 'Kundenorientierung'] },
  { key: 'verant', name: 'Verantwortungsbewusstsein', lines: ['Verantwortungs-', 'bewusstsein'] },
  { key: 'komm', name: 'Kommunikatives Verhalten', lines: ['Kommunikatives', 'Verhalten'] },
  { key: 'digital', name: 'Digitale Fähigkeiten', lines: ['Digitale Fähigkeiten'] },
  { key: 'motiv', name: 'Motivation & Entwicklung', lines: ['Motivation &', 'Entwicklung'] },
  { key: 'fach', name: 'Fachwissen', lines: ['Fachwissen'] },
  { key: 'ergebnis', name: 'Ergebnisorientierung', lines: ['Ergebnis-', 'orientierung'] },
  { key: 'wandel', name: 'Veränderungsbereitschaft', lines: ['Veränderungs-', 'bereitschaft'] },
  { key: 'fuehrung', name: 'Führungskompetenz', lines: ['Führungs-', 'kompetenz'] },
  { key: 'selbst', name: 'Selbstmanagement', lines: ['Selbstmanagement'] },
];
export const BY_KEY = Object.fromEntries(BLOCKS.map((b) => [b.key, b]));

/** Anordnung wie auf der Kursfolie: 3 Spalten × 4 Zeilen, Mitte = Modell. [Spalte, Zeile] */
export const GRID_WIDE = {
  kunde: [0, 0], digital: [0, 1], fach: [0, 2], wandel: [0, 3],
  verant: [1, 0], fuehrung: [1, 3],
  komm: [2, 0], motiv: [2, 1], ergebnis: [2, 2], selbst: [2, 3],
};
/** Hochformat: Modell oben, darunter 2 Spalten × 5 Zeilen (gleiche Reihenfolge links/rechts). */
export const GRID_TALL = {
  kunde: [0, 1], digital: [0, 2], fach: [0, 3], wandel: [0, 4], verant: [0, 5],
  komm: [1, 1], motiv: [1, 2], ergebnis: [1, 3], selbst: [1, 4], fuehrung: [1, 5],
};

export const COMP = {
  dt: { key: 'dt', sym: '◐', name: 'Design Thinking', full: 'Design-Thinking-Kompetenz', verb: 'gemeinsam gestalten', cls: 'k-dt' },
  inno: { key: 'inno', sym: '↗', name: 'Innovation', full: 'Innovationskompetenz', verb: 'wagen & verankern', cls: 'k-inno' },
};

/**
 * Eigene Zuordnung (didaktisches Modell, nicht von RENOLIT).
 * Reihenfolge = Reihenfolge, in der die Kegel einschwenken.
 */
export const OURS = {
  dt: ['kunde', 'komm', 'motiv'],
  inno: ['wandel', 'ergebnis', 'verant', 'fuehrung'],
};

/** Je Verbindung eine sehr kurze, konkrete Handlung aus dem (erfundenen) Museumsfall. */
export const ACTS = {
  kunde: 'Die Schülerin fragen statt raten.',
  komm: 'Die Aufsicht erzählen lassen.',
  motiv: 'Mit der Klasse gemeinsam nachbessern.',
  wandel: 'Den ersten Test scheitern lassen.',
  ergebnis: 'Prüfkriterium vorher festlegen.',
  verant: 'Die Aufsicht übernimmt den Pilot.',
  fuehrung: 'Die Direktorin gibt den Pilot frei.',
};

export const compOf = (key) => (OURS.dt.includes(key) ? 'dt' : OURS.inno.includes(key) ? 'inno' : null);
export const OPEN = BLOCKS.map((b) => b.key).filter((k) => !compOf(k)); // digital, fach, selbst
