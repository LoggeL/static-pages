// Hausentwurf (spec, Lage, Prüfwerte, Zeichnungen) in einem eigenen Chunk: Er kommt neben Bodenmodell
// und erster Ansicht, nicht im Start-Chunk.
export function createHouse({ store, cfg, groundP, overlay }) {
  const { state } = store;
  let ctrl = null;
  const listeners = new Set();

  const ready = Promise.all([import('../house/controller.js'), groundP]).then(([{ HouseController }, ground]) => {
    ctrl = new HouseController(cfg, ground);
    ctrl.recompute(state.corridor);
    overlay.setBaugrenze(ctrl.baugrenzeOverlay);
    overlay.setHouse(ctrl.getOverlayData(state.level));
    return ctrl;
  });

  function setCorridor(width) {
    const corridor = Math.min(6, Math.max(0, Math.round(width * 2) / 2));
    store.set({ corridor });
    overlay.setCorridor(corridor);
    if (ctrl) {
      ctrl.recompute(corridor);
      overlay.setHouse(ctrl.getOverlayData(state.level));
    }
    for (const fn of listeners) fn();
  }

  return {
    ready,
    get ctrl() { return ctrl; },
    get placement() { return ctrl?.placement ?? null; },
    levelChanged() { if (ctrl) overlay.setHouse(ctrl.getOverlayData(state.level)); },
    setCorridor,
    onChange(fn) { listeners.add(fn); },
  };
}
