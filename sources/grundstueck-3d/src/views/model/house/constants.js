// Gemeinsame Werte von Außenhülle und Innenausbau.
export const CUT_HEIGHT = 1.2;      // Schnitthöhe der Wände über dem jeweiligen Geschossboden (level 'eg'/'og')
export const SIDES = ['south', 'north', 'east', 'west']; // Schlüssel wie spec.js (keine Himmelsrichtungen)
// Außennormale je Seite in Haus-lokalen Koordinaten [x, z]
export const SIDE_NORMAL = { south: [-1, 0], north: [1, 0], east: [0, 1], west: [0, -1] };
