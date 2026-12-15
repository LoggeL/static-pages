// Seitenleiste mit den Reitern „Haus & Grundstück“ und „Messungen“. Sie ist anfangs zu, damit die
// Zeichnung den Platz bekommt.
import { $, escapeHtml } from './toast.js';
import { renderSiteFacts, renderCorridor } from './site-facts.js';

export function createPanel(app) {
  const { store, actions, house, cfg } = app;
  const { state } = store;
  const panel = $('panel');
  const tabs = [...panel.querySelectorAll('[role="tab"]')];

  function render() {
    panel.hidden = !state.panel;
    $('btn-panel').setAttribute('aria-expanded', String(state.panel));
    $('app').dataset.panel = state.panel ? state.panelTab : '';
    for (const t of tabs) {
      const on = t.dataset.tab === state.panelTab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      $(t.getAttribute('aria-controls')).hidden = !on;
    }
  }

  function renderHouse() {
    const box = $('house-content');
    const ctrl = house.ctrl;
    if (!ctrl) return;
    // Aufgeklappte Abschnitte beim Neuaufbau (Schutzstreifen) offen lassen
    const open = new Set([...box.querySelectorAll('details[open]')].map((d) => d.dataset.key));
    box.innerHTML = ctrl.renderPanelHtml();
    for (const d of box.querySelectorAll('details')) if (open.has(d.dataset.key)) d.open = true;
  }

  renderSiteFacts(cfg);
  renderCorridor(state.corridor);
  house.ready.then(renderHouse, (err) => {
    $('house-content').innerHTML = `<p class="h-note">Hausentwurf konnte nicht geladen werden: ${escapeHtml(err.message)}</p>`;
  });
  house.onChange(() => { renderCorridor(state.corridor); renderHouse(); });

  panel.querySelector('[role="tablist"]').addEventListener('click', (e) => {
    const t = e.target.closest('[role="tab"]');
    if (t) store.set({ panelTab: t.dataset.tab });
  });
  panel.querySelector('[role="tablist"]').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    e.stopPropagation();
    const i = tabs.findIndex((t) => t.dataset.tab === state.panelTab);
    const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    store.set({ panelTab: next.dataset.tab });
    next.focus();
  });
  $('panel-close').addEventListener('click', () => { actions.showPanel(false); $('btn-panel').focus(); });
  $('btn-house-focus').addEventListener('click', () => actions.focusHouse({ closeNarrow: true }));
  $('btn-house-plan').addEventListener('click', () => actions.openPlanDialog());
  $('btn-house-tour').addEventListener('click', () => actions.openTour());
  $('corr-minus').addEventListener('click', () => app.stepCorridor(-0.5));
  $('corr-plus').addEventListener('click', () => app.stepCorridor(0.5));
  $('btn-panel-help').addEventListener('click', () => actions.openHelp());

  store.subscribe((changed) => { if (changed.has('panel') || changed.has('panelTab')) render(); });
  render();
}
