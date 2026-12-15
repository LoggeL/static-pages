// Start: Szene laden und prüfen, Module verdrahten, Plan zeigen, Messungen und Hash anwenden.
import { loadScene } from '../core/scene.js';
import { loadGround } from '../core/ground.js';
import { MeasureStore } from '../core/measure.js';
import { unifyPlanHeights } from '../core/snap.js';
import { Overlay } from '../ui/overlay.js';
import { $, toast, introToast, showFatal, storageProblem } from '../ui/toast.js';
import { createControls } from '../ui/controls.js';
import { createLayerMenu } from '../ui/layer-menu.js';
import { createPanel } from '../ui/panel.js';
import { createMeasureList } from '../ui/measure-list.js';
import { WALL_H } from '../ui/site-facts.js';
import { fitPad } from '../ui/layout.js';
import { createStore } from './store.js';
import { createViewManager } from './view-manager.js';
import { createDrawing } from './drawing.js';
import { createHouse } from './house.js';
import { createActions } from './actions.js';
import { createMeasure } from './measure-controller.js';
import { createProfileSync } from './profile-sync.js';
import { installKeys } from './keys.js';
import { parseHash } from './router.js';
import { installTestHooks } from './test-hooks.js';

const BASE = import.meta.env.BASE_URL;
const ZOOM_IN = 1.5; // zoomBy(f): f > 1 vergrößert in allen Ansichten

export async function boot() {
  let cfg;
  try {
    cfg = await loadScene(BASE);
  } catch (err) {
    console.error(err);
    showFatal(err.name === 'SceneError' ? 'Die Szenenbeschreibung ist fehlerhaft.' : 'Die Szenenbeschreibung konnte nicht geladen werden.', err.message);
    return;
  }
  // Eine Höhe je Planpunkt für Einrasten und Zeichnen (Regel in snap.js, README „Maßstab, Grenzen und Kanal“)
  const unified = unifyPlanHeights(cfg);
  if (unified.merged) console.info(`Planpunkte: ${unified.merged} mehrfach eingetragene Ecken auf eine Höhe gebracht (größte Abweichung ${unified.maxSpread.toFixed(3)} m, ${unified.lineVerts} Linienpunkte angepasst).`);
  $('title').textContent = cfg.title;
  $('subtitle').textContent = cfg.subtitle;
  document.title = `${cfg.title} – Plan, 2,5D und 3D`;

  const stats = { renders: 0, overlayBuilds: 0, frames2d: 0, firstMap: 0 };
  const measures = new MeasureStore();
  const store = createStore({ corridor: cfg.sewer.corridor_m });
  const overlay = new Overlay($('overlay'), $('labels'));
  overlay.setStatic({ boundaries: cfg.boundaries, buildings: cfg.buildings, sewer: cfg.sewer, wallH: WALL_H });
  overlay.setCorridor(cfg.sewer.corridor_m);
  measures.onStorageError = (err, action) => storageProblem('messungen', err,
    `Messungen werden in diesem Browser nicht gespeichert: ${err.name} (beim ${action === 'lesen' ? 'Lesen' : action === 'sichern' ? 'Sichern' : 'Schreiben'}).`);

  const groundP = loadGround(cfg, BASE);
  groundP.catch((err) => {
    console.error(err);
    showFatal('Das Bodenmodell der Karte konnte nicht geladen werden.', err.message);
  });

  // Gemeinsamer Kontext: Module greifen über `app` aufeinander zu
  const app = {
    cfg, base: BASE, path: new URL(BASE, location.href).pathname, stats, measures, store, overlay, toast,
    zoomIn: ZOOM_IN,
    coarse: matchMedia('(pointer: coarse)').matches,
    loading: null,
    status: (text) => { $('status').textContent = text || ''; },
  };

  app.house = createHouse({ store, cfg, groundP, overlay });
  const house = app.house.ready.catch((err) => {
    console.error('Hausentwurf konnte nicht geladen werden:', err);
    toast(`Hausentwurf konnte nicht geladen werden: ${err.message}`, 5000, true);
  });
  let ground;
  try {
    ground = app.ground = await groundP;
  } catch { return; } // Vollbild-Fehler steht schon da
  await house;

  app.manager = createViewManager({
    store,
    viewsEl: $('views'),
    baseOpts: () => ({ cfg, base: BASE, ground, stats, placement: app.house.placement }),
    events: {
      draw: () => app.drawing.draw(),
      tap: (...a) => app.measure.onTap(...a),
      double: (...a) => app.measure.onDouble(...a),
      hover: (...a) => app.measure.onHover(...a),
      leave: () => app.measure.onLeave(),
      resize: (w, h) => { overlay.setSize(w, h); },
      toast,
      fitPad,
      status: app.status,
      viewChange: () => app.drawing.scaleBar(),
      pickState: (entry) => {
        store.set({ pickState: entry.pickState, pickError: entry.pickError });
        app.measure.refresh();
        if (entry.pickState === 'failed') app.profileSync();
      },
      contextLost: (entry) => app.loading?.contextLost(entry),
      activated: (entry) => activated(entry),
    },
  });
  app.drawing = createDrawing({ store, overlay, measures, manager: app.manager, stats });
  app.actions = createActions(app);
  app.measure = createMeasure({ store, cfg, measures, manager: app.manager, drawing: app.drawing, actions: app.actions });
  const profile = createProfileSync({ store, measures, manager: app.manager, ground, drawing: app.drawing, measure: app.measure });
  app.profileSync = profile.sync;

  // Nach jedem Ansichtswechsel: Overlay-Größe, Messzustand, Profil, Statuszeile
  function activated(entry) {
    store.set({ view: entry.kind, pickState: entry.pickState, pickError: entry.pickError, marker: null });
    app.status(entry.status);
    overlay.setSize(entry.view.proj.w, entry.view.proj.h);
    app.measure.invalidateHover();
    app.measure.refresh();
    app.profileSync(true);
    entry.view.requestOverlay();
    app.drawing.draw();
    app.actions.activated(entry);
  }

  app.stepCorridor = (delta) => {
    app.house.setCorridor(store.state.corridor + delta);
    app.manager.sync({ corridor: store.state.corridor, placement: app.house.placement });
    app.drawing.dirty();
  };

  const list = createMeasureList({
    store, measures,
    calibrationText: cfg.calibration.text,
    onActivate: (item) => {
      app.measure.select(item.id);
      app.manager.view.focusOn(item.points);
      app.manager.markMoved();
      app.profileSync();
    },
    onChange: () => { app.profileSync(); app.drawing.dirty(); },
  });
  app.controls = createControls(app);
  createLayerMenu(app);
  createPanel(app);
  store.subscribe((changed) => {
    if (changed.has('selected') || changed.has('profileClosed')) { app.profileSync(); app.drawing.dirty(); }
  });
  installKeys(app);
  installTestHooks(app);

  const report = measures.restore({ pathname: app.path, frame: cfg.frame, legacyIds: cfg.storage.legacy_ids });
  const messages = restoreMessages(report);
  list.render();
  app.controls.render();

  try {
    await app.manager.start();
  } catch (err) {
    console.error(err);
    showFatal('Die Plan-Ansicht konnte nicht gestartet werden.', err.message);
    return;
  }
  stats.firstMap ||= performance.now();

  // Qualität, Geräteprüfung und Ladekarten holen, sobald der Plan steht
  const loading = await app.actions.ensureLoading().catch((err) => {
    console.error(err);
    toast(`Die 3D-Funktionen konnten nicht geladen werden: ${err.message}`, 6000, true);
    return null;
  });
  if (loading) messages.push(...loading.messages);
  const route = parseHash(location.hash);
  if (messages.length) toast(messages.join(' '), 9000, report.broken.length > 0 || !!loading?.messages.length);
  else if (!route) firstVisitHint(app);

  addEventListener('hashchange', () => app.actions.applyRoute(parseHash(location.hash)));
  await app.actions.applyRoute(route);
  app.actions.startRouting();
  window.__ready = true;
}

function restoreMessages(report) {
  const messages = [];
  if (report.migrated) messages.push('Messungen aus der bisherigen Version übernommen.');
  if (report.broken.length) {
    const n = (kind) => report.broken.filter((x) => x.kind === kind).length;
    const parts = [];
    if (n('daten')) parts.push('Die gespeicherten Messungen waren unlesbar und wurden nicht geladen');
    if (n('messung')) parts.push(n('messung') === 1 ? '1 gespeicherte Messung war unlesbar und wurde nicht geladen'
      : `${n('messung')} gespeicherte Messungen waren unlesbar und wurden nicht geladen`);
    if (n('kalibrierung')) parts.push(n('kalibrierung') === 1 ? 'Die gespeicherte Kalibrierung war unlesbar und wurde nicht übernommen'
      : `${n('kalibrierung')} gespeicherte Kalibrierungen waren unlesbar und wurden nicht übernommen`);
    messages.push(parts.join('; ') + (report.backupKey ? ` (Sicherung unter „${report.backupKey}“).` : ' (Sicherung nicht möglich).'));
  }
  return messages;
}

// Einmal je Sitzung: wie man sich im Plan bewegt
function firstVisitHint(app) {
  let seen = false;
  try {
    seen = !!sessionStorage.getItem('grundstueck-viewer:seen');
    sessionStorage.setItem('grundstueck-viewer:seen', '1');
  } catch (err) {
    storageProblem('sitzung', err, `Der Browser erlaubt keinen Sitzungsspeicher (${err.name}).`);
  }
  if (seen) return;
  introToast(app.coarse ? 'Ein Finger verschiebt, zwei Finger zoomen. Oben die Ansicht wählen: Plan, 2,5D, 3D oder Scan.'
    : 'Ziehen verschiebt, Mausrad zoomt. Oben die Ansicht wählen: Plan, 2,5D, 3D oder Scan.', 5200);
}
