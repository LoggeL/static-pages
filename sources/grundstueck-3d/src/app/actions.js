// Absichten des Nutzers: Ansicht, Geschoss, Umfang, Ebenen, Seitenleiste, Dialoge. Jede Änderung
// wandert an die aktive Ansicht, ins Overlay und (nach dem Start) in den Hash.
import { formatHash, writeHash } from './router.js';
import { $, toast, dismissIntro } from '../ui/toast.js';

const wideLayout = () => matchMedia('(min-width: 721px) and (min-height: 520px)').matches;

export function createActions(app) {
  const { store, manager, drawing, house } = app;
  const { state } = store;
  let lastSpatial = '3d';
  let routeLive = false; // erst nach dem ersten Route-Anwenden schreiben, alte Links bleiben stehen

  const writeRoute = () => { if (routeLive) writeHash(formatHash(state)); };

  // Die Ladelogik ist ein eigener Chunk; der erste Zugriff holt ihn
  let loading = null, loadingP = null;
  function ensureLoading() {
    loadingP ??= import('./loading.js').then(({ createLoading }) => {
      loading = createLoading(app);
      app.loading = loading;
      return loading;
    }).catch((err) => { loadingP = null; throw err; });
    return loadingP;
  }

  // ---------------------------------------------------------------- Ansicht
  // Bei schnellen Klicks zählt nur der letzte: Ältere Wünsche geben nach jedem Warten auf
  let request = 0;
  async function showView(kind, options = {}) {
    const mine = ++request;
    const current = () => mine === request;
    dismissIntro();
    if (kind === 'plan') {
      await manager.cancelJob();
      if (!current()) return false;
      const from = manager.kind;
      loading?.hideCard();
      if (from === 'plan') return true;
      const errors = manager.showPlan();
      loading?.released(errors, from);
      return true;
    }
    let l;
    try {
      l = await ensureLoading();
    } catch (err) {
      console.error(err);
      toast(`Die Ansicht konnte nicht geladen werden: ${err.message}`, 6000, true);
      return false;
    }
    if (!current()) return false;
    const from = manager.kind;
    const ok = await l.open(kind, options, current);
    if (ok && from === 'scan' && manager.kind !== 'scan') l.released([], from);
    return ok;
  }
  const toPlan = () => showView('plan');
  // Taste V: Plan ↔ zuletzt genutzte räumliche Ansicht
  function toggleView() {
    if (manager.job) { toast('Wird gerade geladen – „Abbrechen“ in der Ladekarte beendet das.', 3000); return; }
    showView(manager.kind === 'plan' ? lastSpatial : 'plan');
  }
  function activated(entry) {
    if (entry.kind !== 'plan') lastSpatial = entry.kind;
    writeRoute();
  }

  // ---------------------------------------------------------------- Geschoss und Umfang
  function setLevel(level) {
    if (level === state.level) return;
    store.set({ level });
    const patch = { level };
    if (level !== 'full' && !state.layers.house) {
      store.set({ layers: { ...state.layers, house: true } });
      patch.layers = { ...state.layers };
    }
    house.levelChanged();
    manager.sync(patch);
    afterSceneChange();
    writeRoute();
  }

  function applyScope(scope) {
    store.set({ scope });
    const patch = { scope };
    // „Nur Haus“ ohne Haus wäre leer: die Ebene gehört dann dazu
    if (scope === 'house' && !state.layers.house) {
      store.set({ layers: { ...state.layers, house: true } });
      patch.layers = { ...state.layers };
    }
    manager.sync(patch);
    afterSceneChange();
    writeRoute();
  }
  async function setScope(scope) {
    if (scope === state.scope) return;
    // Zurück zum Grundstück im Scan: Der Splat wurde im Nur-Haus-Modus vielleicht nie geladen
    if (scope === 'site' && loading?.needsSplat()) { loading.returnToSite(); return; }
    applyScope(scope);
  }

  function afterSceneChange() {
    app.measure.invalidateHover();
    app.profileSync(true);
    app.measure.refresh();
    drawing.dirty();
  }

  // ---------------------------------------------------------------- Ebenen
  function setLayers(patch) {
    const layers = { ...state.layers, ...patch };
    store.set({ layers });
    $('app').dataset.labels = String(layers.labels);
    manager.sync({ layers: { ...layers } });
    drawing.dirty();
    if ('water' in patch || 'power' in patch) writeRoute();
    // Wer im „Nur Haus“-Modus das Haus ausblendet, will das Grundstück sehen
    if (patch.house === false && state.scope === 'house') setScope('site');
  }
  const toggleLayer = (key) => setLayers({ [key]: !state.layers[key] });

  // Alte Schnittstelle: Leitungen (und Skizze) aus Links und dem Plan-Dialog
  function setServices(next = {}) {
    const patch = {};
    if ('water' in next) patch.water = !!next.water;
    if ('power' in next) patch.power = !!next.power;
    if (Object.keys(patch).length) setLayers(patch);
    if ('sketch' in next) store.set({ sketch: !!next.sketch });
  }

  // ---------------------------------------------------------------- Seitenleiste und Haus
  function showPanel(show, tab = state.panelTab) {
    store.set({ panel: show, panelTab: tab });
  }
  const togglePanel = () => showPanel(!state.panel);

  async function focusHouse({ closeNarrow = false } = {}) {
    await house.ready;
    if (!state.layers.house) setLayers({ house: true });
    if (closeNarrow && !wideLayout()) showPanel(false);
    manager.view?.focusHouse();
    manager.markMoved();
    drawing.dirty();
  }

  // Aus der 360°-Tour: „Modell isolieren“
  async function isolate(level) {
    await house.ready;
    showPanel(false);
    setLevel(level);
    if (!state.layers.house) setLayers({ house: true });
    await setScope('house');
    if (manager.kind === 'plan') await showView('3d');
    if (manager.kind !== 'plan') manager.view.focusHouse();
  }

  // ---------------------------------------------------------------- Dialoge
  async function openPlanDialog(tab = state.planTab) {
    try {
      const { openPlanDialog: open } = await import('../ui/plan-dialog.js');
      manager.view?.clearKeys();
      open(app, tab);
    } catch (err) {
      console.error(err);
      toast(`Planansicht konnte nicht geladen werden: ${err.message}`, 5000, true);
    }
  }
  async function openTour(room = state.level === 'og' ? 'og' : 'eg') {
    dismissIntro();
    try {
      const { openTour: open } = await import('../ui/tour.js');
      manager.view?.clearKeys();
      open(room, (mode) => isolate(mode));
    } catch (err) {
      console.error(err);
      toast(`360°-Innenräume konnten nicht geladen werden: ${err.message}`, 5000, true);
    }
  }
  async function openHelp() {
    const { openHelp: open } = await import('../ui/help-dialog.js');
    manager.view?.clearKeys();
    open();
  }

  // ---------------------------------------------------------------- Route aus dem Hash
  async function applyRoute(route) {
    const tourDialog = $('blender-dialog'), planDialog = $('plan-dialog');
    if (route?.dialog !== 'tour' && tourDialog?.open) tourDialog.close();
    if (route?.dialog !== 'plan' && planDialog?.open) planDialog.close();
    if (!route) return;
    if (route.services) setServices(route.services);
    if ('sketch' in route) store.set({ sketch: route.sketch });
    if (route.dialog === 'plan') { await openPlanDialog(route.planTab); return; }
    if (route.dialog === 'tour') { await openTour(route.room); return; }
    setLevel(route.level);
    await setScope(route.scope);
    const ok = await showView(route.view);
    if (!ok || !manager.view) return;
    // Geschoss und Umfang noch einmal setzen: Der Ansichtswechsel kann sie angepasst haben
    if (route.focusHouse) await focusHouse({ closeNarrow: true });
    else if (route.preset === 'top') { manager.view.focusHouse(); manager.view.topView(); }
    else if (route.scope === 'house' && route.view !== 'plan') manager.view.focusHouse();
  }

  return {
    ensureLoading, showView, toPlan, toggleView, activated,
    setLevel, setScope, applyScope, setLayers, toggleLayer, setServices,
    showPanel, togglePanel, focusHouse, isolate, wide: wideLayout,
    openPlanDialog, openTour, openHelp, applyRoute,
    startRouting() { routeLive = true; },
  };
}
