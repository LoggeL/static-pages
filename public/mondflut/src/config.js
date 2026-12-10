// Gemeinsame Konstanten. Weltkoordinaten = Gitterzellen der Simulation, y zeigt nach unten.
export const WORLD = 200; // Kantenlänge der quadratischen Welt
export const CX = 100; // Planetenmittelpunkt
export const CY = 100;
export const PLANET_R = 46; // nominaler Planetenradius
export const SKY_R = 92; // unsichtbare Außenhülle für Wasser und Körper
export const GRAVITY = 32; // Zellen/s², immer zum Mittelpunkt
export const MAX_PARTICLES = 16000;
export const PARTICLE_SPACING = 0.5; // ≈ 4 Partikel pro Zelle
export const DT = 1 / 60;
export const ICE_SECONDS = 20;

export const VIEW_SIZE = 168; // sichtbare Weltlänge an der kürzeren Bildschirmkante
export const MOON_MIN_R = 24;
export const MOON_MAX_R = 82;
export const MOON_RADIUS = 20; // Wirkradius der Werkzeuge
export const CLOUD_MAX = 1400; // Wasserpartikel, die in der Wolke Platz haben
export const MAX_DPR = 1.5;

export const DEFAULT_THEME = {
  sky: ['#070b1f', '#1a1448'],
  nebula: '#3b2a7a',
  soil: '#6b4a5c',
  soilDeep: '#241a33',
  rim: '#7fd08a',
  rock: '#7d7a99',
  waterShallow: '#58e6d9',
  waterDeep: '#12408f',
  foam: '#eafffb',
  accent: '#ffd37a',
};
