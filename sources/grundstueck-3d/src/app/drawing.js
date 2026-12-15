// Was das SVG-Overlay über der aktiven Ansicht zeigt, dazu die Maßstabsleiste.
import { NF1 } from '../core/format.js';
import { $ } from '../ui/toast.js';

const NICE = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];

// „Nur Haus“ blendet in allen Ansichten alles außer dem Haus aus – auch Grundstücksmaße
export const siteHidden = (state, view) => state.scope === 'house' && !!view;

export function createDrawing({ store, overlay, measures, manager, stats }) {
  const { state } = store;

  function visibleItems(view = manager.view) {
    return siteHidden(state, view) ? measures.items.filter((it) => it.src.every((s) => s === 'h')) : measures.items;
  }

  function draw() {
    const view = manager.view;
    if (!view) return;
    const hidden = siteHidden(state, view);
    const L = state.layers;
    const lines = !!view.overlayLines;
    // Linien zeichnet das Overlay nur über dem Scan; sonst liefert es die Beschriftungen dazu.
    const on = (key) => !hidden && L[key] && (lines || L.labels);
    const d = state.draft;
    overlay.render({
      lines,
      k: measures.k,
      selectedId: state.selected,
      showBounds: on('bounds'),
      showBuildings: on('buildings'),
      showSewer: on('sewer'),
      showBaugrenze: on('baugrenze'),
      showHouse: on('house'),
      services: lines && !hidden && L.house && (L.water || L.power) ? { water: L.water, power: L.power } : null,
      items: visibleItems(view),
      draft: d && (d.points.length || d.hover) ? { ...d, draft: true } : null,
      marker: state.marker,
    }, view.proj);
    stats.overlayBuilds++;
    scaleBar();
  }

  // Exakt im Plan, in den räumlichen Ansichten für die Tiefe in Bildmitte
  function scaleBar() {
    const el = $('scalebar');
    const mpp = (manager.view?.metersPerPixel() ?? NaN) * measures.k;
    el.hidden = !(mpp > 0 && Number.isFinite(mpp));
    if (el.hidden) return;
    const len = NICE.find((v) => v / mpp >= 56) ?? NICE[NICE.length - 1];
    el.firstElementChild.style.width = `${Math.min(220, len / mpp).toFixed(0)}px`;
    el.lastElementChild.textContent = len < 1 ? `${Math.round(len * 100)} cm` : `${NF1.format(len).replace(',0', '')} m`;
  }

  return {
    draw,
    scaleBar,
    visibleItems,
    dirty: () => manager.view?.requestOverlay(),
  };
}
