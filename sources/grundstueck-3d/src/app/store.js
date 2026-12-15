// Ein Zustand für die ganze Oberfläche. Wer etwas ändert, ruft set(); Zuhörer bekommen die geänderten
// Schlüssel und bauen nur das neu, was davon abhängt.

export const DEFAULT_LAYERS = {
  bounds: true, buildings: true, sewer: true, baugrenze: true, house: true,
  water: false, power: false,
  vegetation: true, furniture: true, labels: true, dimensions: true, aerial: false,
};

export function createStore(extra = {}) {
  const state = {
    view: 'plan',        // plan | iso | 3d | scan
    pending: null,       // Ansicht, die gerade lädt
    level: 'full',       // full | og | eg | cutaway
    scope: 'site',       // site | house
    layers: { ...DEFAULT_LAYERS },
    sketch: false,       // Skizze im Plan-Dialog überlagern
    planTab: 'eg',       // eg | og | dach | section-cross | section-long
    corridor: 2,         // angenommener Schutzstreifen je Seite in m
    tool: 'nav',         // nav | dist | area | height | calib
    draft: null,         // { type, points, src, hover }
    selected: null,      // id der angewählten Messung
    marker: null,        // Stelle, auf die das Höhenprofil gerade zeigt
    profileClosed: null, // Messung, deren Profil der Nutzer weggeklickt hat
    panel: false,
    panelTab: 'house',   // house | measure
    pickState: 'idle',   // Punktbestimmung im Scan: idle | preparing | ready | failed
    pickError: null,
    tierError: null,     // unbekannte Stufe in ?tier=
    tier3d: null,        // im Scan geladene Stufe
    ...extra,
  };
  const listeners = new Set();
  return {
    state,
    set(patch) {
      const changed = new Set();
      for (const [key, value] of Object.entries(patch)) {
        if (!(key in state)) throw new Error(`Unbekannter Zustand „${key}“`);
        if (state[key] !== value) { state[key] = value; changed.add(key); }
      }
      if (changed.size) for (const fn of [...listeners]) fn(changed, state);
      return changed.size > 0;
    },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
