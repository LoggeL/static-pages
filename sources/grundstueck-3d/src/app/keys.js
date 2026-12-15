// Tastenkürzel. Bewegungstasten gehen zuerst an die Ansicht; was sie nicht nimmt, verschiebt den Plan.
import { TOOL_KEYS } from './measure-controller.js';

const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const PAN = {
  ArrowLeft: [-0.15, 0], KeyA: [-0.15, 0], ArrowRight: [0.15, 0], KeyD: [0.15, 0],
  ArrowUp: [0, -0.15], KeyW: [0, -0.15], ArrowDown: [0, 0.15], KeyS: [0, 0.15],
};
// Umschalt+1…4 wählt das Geschoss (die Ziffern allein sind die Messwerkzeuge)
const LEVEL_CODES = { Digit1: 'full', Digit2: 'og', Digit3: 'eg', Digit4: 'cutaway' };
const LAYER_KEYS = { g: 'bounds', k: 'sewer', b: 'buildings', p: 'house', r: 'baugrenze' };

export function installKeys(app) {
  const { store, manager, actions, measure, cfg } = app;
  const { state } = store;

  addEventListener('keydown', (e) => {
    const view = manager.view;
    const t = e.target;
    if (!view || document.querySelector('dialog[open]') || t instanceof HTMLInputElement) return;
    if (t.closest?.('.menu, [role="tablist"]')) return; // Menüs und Reiter haben eigene Pfeiltasten
    if (e.metaKey || e.ctrlKey || e.altKey) { view.clearKeys(); return; }
    if (e.shiftKey && LEVEL_CODES[e.code]) { if (!e.repeat) actions.setLevel(LEVEL_CODES[e.code]); e.preventDefault(); return; }
    const arrow = e.code.startsWith('Arrow');
    if (MOVE_CODES.has(e.code) && view.keyDown(e.code) !== false) {
      if (arrow) e.preventDefault();
      manager.markMoved();
      return;
    }
    if (PAN[e.code]) {
      view.panBy(...PAN[e.code]);
      manager.markMoved();
      if (arrow) e.preventDefault();
      return;
    }
    const key = e.key.toLowerCase();
    if (key === '+' || key === '=') { view.zoomBy(app.zoomIn); manager.markMoved(); return; }
    if (key === '-' || key === '_') { view.zoomBy(1 / app.zoomIn); manager.markMoved(); return; }
    if (TOOL_KEYS[key]) { measure.setTool(TOOL_KEYS[key]); return; }
    if (key === 'escape') { if (state.tool === 'nav' && state.panel && !actions.wide()) actions.showPanel(false); else measure.escape(); return; }
    if (key === 'backspace' && state.draft?.points.length) { measure.undoPoint(); e.preventDefault(); return; }
    if (key === 'enter' && state.tool === 'area' && !t.closest?.('button, a, li, summary')) { measure.finishArea(); return; }
    if (e.repeat) return;
    if (key === 'h') { view.home(); manager.markHome(); return; }
    if (key === 't') { view.topView(); manager.markMoved(); return; }
    if (key === 'v') { actions.toggleView(); return; }
    if (key === 'm') { actions.togglePanel(); return; }
    if (LAYER_KEYS[key]) {
      const layer = LAYER_KEYS[key];
      if ((layer === 'bounds' && !cfg.boundaries.length) || (layer === 'buildings' && !cfg.buildings.length)) return;
      actions.toggleLayer(layer);
      return;
    }
    if (key === 'f') { actions.focusHouse(); return; }
    if (key === 'l') { actions.openPlanDialog(); return; }
    if (key === '?') actions.openHelp();
  });
  addEventListener('keyup', (e) => manager.view?.keyUp(e.code));
  addEventListener('blur', () => manager.view?.clearKeys());
}
