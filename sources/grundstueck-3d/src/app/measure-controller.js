// Messablauf: Werkzeug wählen, Punkte antippen (mit Einrasten), Vorschau unter dem Mauszeiger,
// Maßstab kalibrieren. Die Daten liegen im MeasureStore (core/measure.js).
import { dist, fmtFactor } from '../core/measure.js';
import { snapAt } from '../core/snap.js';
import { $, toast } from '../ui/toast.js';
import { renderHint, renderToolbar } from '../ui/hint.js';
import { siteHidden } from './drawing.js';

// Plan-Punkte tragen nur geschätzte Höhen und liegen im Planmaßstab: bei „Höhe“ und „Maßstab“ nicht einrasten
const SNAP_TOOLS = new Set(['dist', 'area']);
export const TOOL_KEYS = { 1: 'nav', 2: 'dist', 3: 'area', 4: 'height', 5: 'calib' };
const newDraft = (type) => ({ type, points: [], src: [], hover: null });

export function createMeasure({ store, cfg, measures, manager, drawing, actions }) {
  const { state } = store;
  let hoverGen = 0, hoverNext = null, hoverBusy = false;
  let chain = Promise.resolve();

  const blocked = () => manager.kind === 'scan' && !siteHidden(state, manager.view) && state.pickState === 'failed';
  const blockedToast = () => toast(`Messen im Scan nicht möglich: ${state.pickError}. Im Plan messen.`, 4000, true);

  function invalidateHover() {
    hoverGen++;
    hoverNext = null;
    if (state.draft) state.draft.hover = null;
  }

  function updateHint() {
    const view = manager.view;
    renderHint({
      tool: state.tool,
      n: state.draft?.points.length || 0,
      pick: view?.kind === 'scan' && !siteHidden(state, view) ? state.pickState : null,
      pickError: state.pickError,
    });
  }
  function updateToolbar() { renderToolbar(state.tool, blocked()); }
  function refresh() { updateToolbar(); updateHint(); }

  function warmPicker() {
    if (state.tool !== 'nav' && manager.kind === 'scan') manager.view.warmPicker?.();
  }

  function setTool(tool) {
    if (tool !== 'nav' && blocked()) { blockedToast(); return; }
    store.set({ tool, draft: tool === 'nav' ? null : newDraft(tool) });
    invalidateHover();
    $('app').dataset.tool = tool;
    // Auf schmalen Bildschirmen nähme die Seitenleiste der Zeichnung den Platz zum Antippen
    if (tool !== 'nav' && !actions.wide()) actions.showPanel(false);
    warmPicker();
    refresh();
    drawing.dirty();
  }

  function undoPoint() {
    if (!state.draft?.points.length) return;
    state.draft.points.pop();
    state.draft.src.pop();
    invalidateHover();
    updateHint();
    drawing.dirty();
  }
  function cancelDraft() {
    if (!state.draft) return;
    state.draft.points = [];
    state.draft.src = [];
    invalidateHover();
    updateHint();
    drawing.dirty();
  }
  // Escape: erst den Entwurf verwerfen, dann das Werkzeug
  function escape() {
    if (state.draft?.points.length) cancelDraft();
    else setTool('nav');
  }

  const select = (id) => { store.set({ selected: id, profileClosed: null }); };

  // Klicks werden nacheinander abgearbeitet, weil das Picking asynchron ist.
  function queue(fn) {
    chain = chain.then(fn).catch((e) => { console.error(e); toast(`Fehler: ${e.message}`, 5000, true); });
    return chain;
  }

  function snapLayers() {
    if (siteHidden(state, manager.view)) return {};
    const L = state.layers;
    return {
      buildings: L.buildings ? cfg.buildings : null,
      boundaries: L.bounds ? cfg.boundaries : null,
      manholes: L.sewer ? cfg.sewer.manholes : null,
    };
  }
  function overlayXY(x, y) { const r = $('overlay').getBoundingClientRect(); return [x - r.left, y - r.top]; }

  // Neuer Eintrag: anwählen und in der Liste zeigen (schmal: nur zählen, sonst wäre die Zeichnung weg)
  function added(item) {
    select(item.id);
    if (actions.wide()) actions.showPanel(true, 'measure');
    else store.set({ profileClosed: item.id });
  }

  // Räumlich darf ein Planpunkt am Boden keinen sichtbaren Treffer verdrängen, der deutlich woanders liegt
  // (Fassade, Dach, verdeckter Punkt). Im Scan gilt das nur fürs Hausmodell – Splats sind dafür zu unruhig.
  async function snapOrHit(view, snap, x, y, opts) {
    const snapped = { point: snap.slice(), src: 'p' };
    if (view.kind === 'plan' || (view.kind === 'scan' && state.pickState !== 'ready')) return snapped;
    const hit = await view.pickAt(x, y, opts);
    if (hit.error || (view.kind === 'scan' && hit.src !== 'h')) return snapped;
    const elsewhere = Math.abs(hit.point[1] - snap[1]) > 0.6
      || Math.hypot(hit.point[0] - snap[0], hit.point[2] - snap[2]) > Math.max(1, 30 * view.metersPerPixel());
    return elsewhere ? hit : snapped;
  }

  async function handleClick(x, y, touch = false, noSnap = false) {
    if (state.tool === 'nav' || !state.draft) return;
    if (blocked()) { blockedToast(); return; }
    const draft = state.draft;
    const view = manager.view;
    const [sx, sy] = overlayXY(x, y);
    let snap = !noSnap && SNAP_TOOLS.has(state.tool) ? snapAt(view.proj, snapLayers(), sx, sy, touch) : null;
    const last = draft.points[draft.points.length - 1];
    if (snap && last && dist(last, snap) < 1e-4) snap = null; // derselbe Planpunkt noch einmal: Oberfläche nehmen
    const discard = () => toast('Punkt verworfen – die Ansicht wurde während der Messung gewechselt.', 3600, true);
    let hit;
    try {
      hit = snap ? await snapOrHit(view, snap, x, y, { multi: true, touch }) : await view.pickAt(x, y, { multi: true, touch });
    } catch (err) {
      // Die Ansicht wurde während der Punktbestimmung gewechselt oder freigegeben: Punkt verwerfen, sagen warum
      if (manager.view !== view) { console.error(err); discard(); return; }
      throw err;
    }
    if (manager.view !== view) { discard(); return; }
    if (state.draft !== draft) return; // Werkzeug wurde inzwischen gewechselt
    if (hit.error) { toast(hit.error, 3600, true); return; }
    const p = hit.point;
    if (draft.points.length && dist(draft.points[draft.points.length - 1], p) < 1e-4) return;
    draft.points.push(p);
    draft.src.push(hit.src);
    invalidateHover();
    if (hit.src === 'p') {
      toast('Auf Planpunkt eingerastet (Höhe dort nur geschätzt).', 1800);
    } else if (hit.src === 'e') {
      toast('Höhe hier nur aus dem Plan geschätzt.', 2200);
    } else if (hit.src === 's') {
      // Warnen nur bei wirklich dünnen Stellen; halbtransparente Flächen sind bei echten Splats normal
      if (hit.opacity < 0.25 || (hit.spread != null && hit.spread > 0.6)) {
        toast('Unscharfe Stelle (Bewuchs oder Lücke) – der Punkt ist hier weniger genau.', 2800, true);
      } else if (hit.scatter > Math.max(0.35, 0.05 * hit.dist)) {
        toast('Flacher Blickwinkel – für genauere Maße näher heran oder steiler von oben antippen.', 2800, true);
      }
    }
    if ((draft.type === 'dist' || draft.type === 'height') && draft.points.length === 2) {
      const item = measures.add(draft.type, draft.points, draft.src);
      store.set({ draft: newDraft(draft.type) });
      added(item);
    } else if (draft.type === 'calib' && draft.points.length === 2) {
      updateHint();
      drawing.dirty();
      await askCalibration(draft.points);
      if (state.draft === draft) store.set({ draft: newDraft('calib') });
    }
    updateHint();
    drawing.dirty();
  }

  function finishArea() {
    const d = state.draft;
    if (!d || d.type !== 'area') return;
    if (d.points.length >= 3) {
      const item = measures.add('area', d.points, d.src);
      store.set({ draft: newDraft('area') });
      invalidateHover();
      added(item);
    } else {
      toast('Eine Fläche braucht mindestens drei Eckpunkte.', 2200, true);
    }
    updateHint();
    drawing.dirty();
  }

  async function askCalibration(points) {
    const raw = dist(points[0], points[1]);
    const measured = raw * measures.k;
    if (!(measured >= 0.05)) {
      toast('Die Referenzstrecke ist zu kurz – bitte zwei deutlich getrennte Punkte wählen.', 3200, true);
      return;
    }
    const { openCalibration } = await import('../ui/calib-dialog.js');
    const known = await openCalibration(measured);
    if (known === null) return;
    measures.addCalibration(raw, known);
    const n = measures.calibPairs.length;
    toast(`Maßstab angepasst: Faktor ${fmtFactor(measures.k)} (${n} Referenz${n > 1 ? 'en' : ''}).`, 3600);
  }

  const onTap = (x, y, touch, alt) => { queue(() => handleClick(x, y, touch, alt)); };
  function onDouble(x, y) {
    if (state.tool === 'area') { queue(finishArea); return; }
    if (state.tool === 'nav') queue(() => { manager.view.doubleAt(x, y); manager.markMoved(); });
  }

  // Vorschau unter dem Mauszeiger (nur mit Maus; auf Touch-Geräten gibt es kein Hover)
  function onHover(x, y, alt) {
    if (state.tool === 'nav' || !state.draft || blocked()) return;
    const view = manager.view;
    if (view.kind === 'scan' && !siteHidden(state, view) && state.pickState !== 'ready') { warmPicker(); return; }
    hoverNext = [x, y, alt];
    if (hoverBusy) return;
    hoverBusy = true;
    const mesh = view.mesh; // wechselt mit der Qualitätsstufe (neuer Picker)
    (async () => {
      try {
        while (hoverNext) {
          const [hx, hy, halt] = hoverNext; hoverNext = null;
          const gen = hoverGen, draft = state.draft;
          const [sx, sy] = overlayXY(hx, hy);
          const snap = !halt && SNAP_TOOLS.has(state.tool) ? snapAt(view.proj, snapLayers(), sx, sy) : null;
          const hit = snap ? await snapOrHit(view, snap, hx, hy, { multi: false }) : await view.pickAt(hx, hy, { multi: false });
          if (gen === hoverGen && draft && state.draft === draft) {
            draft.hoverSnap = hit.src === 'p';
            draft.hover = hit.error ? null : hit.point;
            drawing.dirty();
          }
        }
      } catch (err) {
        // Erwartet: Ansicht gewechselt oder Picker freigegeben (Qualitätswechsel, Scan geschlossen) – dann ist
        // die Vorschau ohnehin hinfällig. Ein Ausfall des Pickers selbst meldet onPickState('failed').
        if (manager.view !== view || view.mesh !== mesh) console.info('Vorschau verworfen, die Ansicht wurde gewechselt:', err.message);
        else if (state.pickState === 'failed') console.error(err);
        else { console.error(err); toast(`Vorschau unter dem Mauszeiger fehlgeschlagen: ${err.message}`, 4000, true); }
      } finally { hoverBusy = false; }
    })();
  }
  function onLeave() {
    const had = state.draft?.hover;
    invalidateHover();
    if (had) drawing.dirty();
  }

  return {
    setTool, undoPoint, cancelDraft, escape, finishArea: () => queue(finishArea), select,
    onTap, onDouble, onHover, onLeave,
    invalidateHover, refresh, updateHint, warmPicker, blocked, blockedToast,
  };
}
