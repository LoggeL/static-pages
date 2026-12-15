// Lebenszyklus des Splat-Pickers: Worker erst bei Bedarf, Zustand an die App melden.
import { Picker } from './picker.js';

export function createPickService({ cfg, hooks, onReady }) {
  let picker = null, pending = null, exclusion = null;

  const service = {
    get ready() { return !!picker?.ready; },
    get picker() { return picker; },
    prepare(mesh, count) {
      if (!mesh) return Promise.reject(new Error('Kein Modell geladen'));
      if (!pending) {
        const p = picker = new Picker();
        if (cfg.picking?.tau !== undefined) p.tau = cfg.picking.tau;
        if (cfg.picking?.minOpacity !== undefined) p.minOpacity = cfg.picking.minOpacity;
        p.setExclusion(exclusion?.(mesh) ?? null);
        hooks.onPickState?.('preparing');
        pending = p.ensure(mesh, count).then(() => {
          if (p !== picker) return;
          hooks.onPickState?.('ready');
          onReady();
        }, (err) => {
          if (p === picker) { console.error(err); hooks.onPickState?.('failed', err); }
          throw err;
        });
      }
      return pending;
    },
    // make(mesh) liefert die Ausschlussregel; wird bei jeder Änderung neu gesetzt
    setExclusion(make, mesh) {
      exclusion = make;
      if (picker && mesh) picker.setExclusion(make(mesh));
    },
    // Modell wechselt: Picker samt Worker verwerfen
    reset() {
      if (!picker) return;
      picker.dispose();
      picker = null;
      pending = null;
      hooks.onPickState?.('idle');
    },
    dispose() { picker?.dispose(); picker = null; pending = null; },
  };
  return service;
}
