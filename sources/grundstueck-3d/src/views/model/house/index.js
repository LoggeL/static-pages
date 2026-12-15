// Setzt Außenhülle und Innenausbau zum Hausmodell zusammen (Haus-lokale Koordinaten).
import * as THREE from 'three';
import { HOUSE_SPEC } from '../../../house/spec.js';
import { createExterior } from './exterior/index.js';
import { createInterior } from './interior/index.js';
import { SIDES, SIDE_NORMAL } from './constants.js';

// serviceDesign: Ergebnis von designServices() aus house/services.js (Leitungen), darf fehlen.
export function createHouseModel({ spec = HOUSE_SPEC, materials, quality = 'high', serviceDesign = null }) {
  const exterior = createExterior({ spec, materials, quality });
  const interior = createInterior({ spec, materials, quality, serviceDesign });
  const group = new THREE.Group();
  group.name = 'haus';
  group.add(exterior.group, interior.group);

  const state = { level: 'full', furniture: true, services: { water: false, power: false } };
  const view = [1, 0];
  let hidden = new Set();

  // Beim Puppenhaus fallen die Außenwände weg, deren Normale zur Kamera zeigt.
  const hiddenSides = () => new Set(state.level === 'cutaway'
    ? SIDES.filter((s) => SIDE_NORMAL[s][0] * view[0] + SIDE_NORMAL[s][1] * view[1] > 0.25)
    : []);

  function apply() {
    hidden = hiddenSides();
    exterior.apply({ level: state.level, hiddenSides: hidden });
    interior.apply({ level: state.level, hiddenSides: hidden, furniture: state.furniture, services: state.services });
  }
  apply();

  return {
    group,
    setLevel(level) { state.level = level; apply(); },
    setViewDirection(dx, dz) {
      const len = Math.hypot(dx, dz) || 1;
      view[0] = dx / len;
      view[1] = dz / len;
      if (state.level !== 'cutaway') return false;
      const next = hiddenSides();
      if (next.size === hidden.size && [...next].every((s) => hidden.has(s))) return false;
      apply();
      return true; // Sichtbarkeit hat sich geändert, neu zeichnen
    },
    setFurniture(visible) { state.furniture = !!visible; apply(); },
    setServices(services) { state.services = { water: !!services?.water, power: !!services?.power }; apply(); },
    setGround(fn) { exterior.setGround(fn); },
    getBounds(level = state.level) {
      const { length, width } = spec.footprint;
      const top = level === 'full' ? spec.heights.ridgeCapTopY : level === 'eg' ? 1.4 : level === 'og' ? spec.heights.okffOg + 1.4 : spec.heights.eaveWallY;
      return new THREE.Box3(new THREE.Vector3(-length / 2, -1.8, -width / 2), new THREE.Vector3(length / 2, top, width / 2));
    },
    dispose() { exterior.dispose(); interior.dispose(); group.removeFromParent(); },
  };
}
