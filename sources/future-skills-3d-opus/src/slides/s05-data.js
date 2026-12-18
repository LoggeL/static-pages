import { HMW_DEFAULT } from '../core/story.js';
// S05 · gemeinsame Daten für 3D-Szene und 2D-Grundriss.
// Phasennamen exakt wie auf hpi.de/d-school/themen/design-thinking/ (geprüft 18.12.2026).
export const PHASES = [
  { key: 'verstehen', name: 'Verstehen' },
  { key: 'beobachten', name: 'Beobachten' },
  { key: 'sichtweise', name: 'Sichtweise definieren' },
  { key: 'ideen', name: 'Ideen finden' },
  { key: 'prototyp', name: 'Prototypen entwickeln' },
  { key: 'testen', name: 'Testen' },
];
export const LAST = PHASES.length - 1;

// Grundriss: sechs Räume auf einem Ring, 01 vorne links, im Uhrzeigersinn
// (von oben gesehen) nach hinten und wieder nach vorne rechts zu 06.
// Winkel θ: Position = (R·sinθ, 0, R·cosθ); +z zeigt zum Publikum.
export const RING_R = 5.4;
export const ANGLES = [-30, -90, -150, 150, 90, 30].map((d) => (d * Math.PI) / 180);

export const PROTO = {
  lampe: 'Taschenlampen-Tour',
  raetsel: 'Rätselkiste',
  kurator: 'Klasse kuratiert',
};
export const PROTO_DEFAULT = 'lampe';
export { HMW_DEFAULT };

// Store-Wert „hmw“ (aus S04) robust lesen: String oder Objekt.
export function readHmw(v) {
  let t = null;
  if (typeof v === 'string') t = v;
  else if (v && typeof v === 'object') t = v.text || v.question || v.q || v.label || null;
  if (!t || typeof t !== 'string') return null;
  t = t.replace(/\s+/g, ' ').trim();
  if (!t) return null;
  return t;
}

export function readProto(v) {
  const k = typeof v === 'string' ? v : v && typeof v === 'object' ? v.key || v.id : null;
  return PROTO[k] ? k : null;
}
