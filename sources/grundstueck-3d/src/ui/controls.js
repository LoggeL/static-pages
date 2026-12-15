// Kopfzeile und Bedienelemente auf der Zeichnung: Ansicht, Geschoss, Umfang, Blickpunkte,
// Drehen/Zoomen. Buttons spiegeln nur den Zustand; Klicks gehen an die Aktionen.
import { $ } from './toast.js';

// Welche Kamera-Knöpfe in welcher Ansicht Sinn ergeben
const CAMERA = {
  plan: ['zoomIn', 'zoomOut', 'home'],
  iso: ['rotateLeft', 'rotateRight', 'zoomIn', 'zoomOut', 'top', 'home'],
  '3d': ['zoomIn', 'zoomOut', 'top', 'home'],
  scan: ['zoomIn', 'zoomOut', 'top', 'home'],
};

export function createControls(app) {
  const { store, manager, actions, measure } = app;
  const { state } = store;
  const views = document.querySelector('.views');
  const levels = document.querySelector('.levels');
  const scope = document.querySelector('.scope');
  const presets = document.querySelector('.presets');
  const camera = document.querySelector('.viewctl');

  function render() {
    const kind = state.view;
    for (const b of views.querySelectorAll('button')) {
      const on = b.dataset.view === kind;
      b.setAttribute('aria-pressed', String(on));
      const loading = b.dataset.view === state.pending && !on;
      b.classList.toggle('loading', loading);
      b.setAttribute('aria-busy', String(loading));
    }
    // Im Plan gibt es keinen Schnitt: Er zeigt dort den EG-Grundriss
    const level = kind === 'plan' && state.level === 'cutaway' ? 'eg' : state.level;
    for (const b of levels.querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(b.dataset.level === level));
      if (b.dataset.level === 'full') {
        b.textContent = kind === 'plan' ? 'Lageplan' : 'Dach';
        b.title = kind === 'plan' ? 'Lageplan mit Dachaufsicht (Umschalt+1)' : 'Ganzes Haus mit Dach (Umschalt+1)';
      }
      if (b.dataset.level === 'cutaway') b.hidden = kind === 'plan';
    }
    for (const b of scope.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.scope === state.scope));
    presets.hidden = !(kind === '3d' || kind === 'scan');
    for (const b of camera.querySelectorAll('button')) b.hidden = !CAMERA[kind].includes(b.dataset.act);
    const app$ = $('app');
    app$.dataset.view = kind;
    app$.dataset.level = state.level;
    app$.dataset.scope = state.scope;
    app$.dataset.pending = state.pending || '';
  }

  views.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-view]');
    if (!b) return;
    if (b.getAttribute('aria-disabled') === 'true') { actions.ensureLoading().then(() => app.toast(b.title, 4000, true)); return; }
    actions.showView(b.dataset.view);
  });
  levels.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-level]');
    if (b) actions.setLevel(b.dataset.level);
  });
  scope.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-scope]');
    if (b) actions.setScope(b.dataset.scope);
  });
  presets.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-preset]');
    if (!b || !manager.view) return;
    manager.view.setViewpoint(b.dataset.preset);
    manager.markMoved();
  });

  const run = {
    zoomIn: (v) => v.zoomBy(app.zoomIn),
    zoomOut: (v) => v.zoomBy(1 / app.zoomIn),
    rotateLeft: (v) => v.rotateBy(-1),
    rotateRight: (v) => v.rotateBy(1),
    top: (v) => v.topView(),
    home: (v) => v.home(),
  };
  camera.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b || !manager.view) return;
    run[b.dataset.act](manager.view);
    if (b.dataset.act === 'home') manager.markHome();
    else manager.markMoved();
  });

  for (const b of document.querySelectorAll('.toolbar [data-tool]')) {
    b.addEventListener('click', () => {
      if (b.getAttribute('aria-disabled') === 'true') { measure.blockedToast(); return; }
      measure.setTool(b.dataset.tool);
    });
  }
  $('hint').addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'finish') measure.finishArea();
    else if (act === 'undo') measure.undoPoint();
    else if (act === 'cancel') measure.cancelDraft();
    else if (act === 'toPlan') actions.toPlan();
  });

  $('btn-panel').addEventListener('click', () => actions.togglePanel());
  $('btn-help').addEventListener('click', () => actions.openHelp());
  $('btn-plans').addEventListener('click', () => actions.openPlanDialog());
  $('btn-tour').addEventListener('click', () => actions.openTour());

  store.subscribe((changed) => {
    if (['view', 'pending', 'level', 'scope'].some((k) => changed.has(k))) render();
  });
  return { render };
}
