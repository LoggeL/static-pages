// window.__app für Tests und die Messharness (tools/perf.mjs). Die Namen der früheren App bleiben.
export function installTestHooks(app) {
  const { store, manager, measures, stats, cfg, overlay, actions } = app;
  window.__app = {
    state: store.state,
    get view() { return manager.view; },
    get kind() { return manager.kind; },
    store: measures,
    ui: store,
    stats,
    cfg,
    overlay,
    get quality() { return app.loading?.quality ?? null; },
    get ground() { return app.ground; },
    get houseCtrl() { return app.house.ctrl; },
    get manager() { return manager; },
    // „3D“ der alten Oberfläche war der Scan
    open3d: (tierId) => actions.showView('scan', { tierId }),
    close3d: () => actions.toPlan(),
    showView: (kind) => actions.showView(kind),
    setTier: async (id) => (await actions.ensureLoading()).chooseQuality(id),
    setHouseMode: (mode) => actions.setLevel(mode),
    setLevel: (level) => actions.setLevel(level),
    setScope: (scope) => actions.setScope(scope),
    setLayers: (patch) => actions.setLayers(patch),
    setHouseServices: (s) => actions.setServices(s),
    focusHouse: () => actions.focusHouse(),
    openPlanDialog: (tab) => actions.openPlanDialog(tab),
  };
}
