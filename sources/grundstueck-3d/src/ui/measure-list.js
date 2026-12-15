// Messliste in der Seitenleiste: anwählen, löschen, CSV, Maßstab.
import { evaluate, fmtFactor } from '../core/measure.js';
import { COLORS } from '../core/format.js';
import { $, escapeHtml, toast } from './toast.js';

export function createMeasureList({ store, measures, calibrationText, onActivate, onChange }) {
  const { state } = store;
  const list = $('list');

  function render() {
    const k = measures.k;
    if (state.selected && !measures.items.some((i) => i.id === state.selected)) store.set({ selected: null });
    const focused = document.activeElement?.closest?.('#list li')?.dataset.id;
    list.innerHTML = measures.items.map((it) => {
      const e = evaluate(it, k);
      const extra = e.secondary ? `<span class="extra">${e.secondary}</span>` : '';
      const sel = it.id === state.selected;
      return `<li data-id="${escapeHtml(it.id)}" class="${sel ? 'sel' : ''}">
        <button type="button" class="row" aria-pressed="${sel}" aria-label="${escapeHtml(it.name)}: ${e.primary}">
          <span class="swatch" style="background:${COLORS[it.type]}"></span>
          <span class="name">${escapeHtml(it.name)}</span>
          <span class="value">${e.primary}</span>${extra}
        </button>
        <button type="button" class="del" data-del="${escapeHtml(it.id)}" title="Messung löschen" aria-label="${escapeHtml(it.name)} löschen">×</button>
      </li>`;
    }).join('');
    if (focused) list.querySelector(`li[data-id="${CSS.escape(focused)}"] .row`)?.focus({ preventScroll: true });
    const n = measures.items.length;
    $('empty').hidden = n > 0;
    $('btn-export').disabled = n === 0;
    $('btn-clear').disabled = n === 0;
    const badge = $('count-badge');
    badge.hidden = n === 0;
    badge.textContent = String(n);
    renderCalibration();
  }

  function renderCalibration() {
    $('calib-text').textContent = calibrationText;
    const n = measures.calibPairs.length;
    $('calib-user').hidden = n === 0;
    if (n) {
      $('calib-user-text').textContent = `Eigene Kalibrierung: Faktor ${fmtFactor(measures.k)} (${n} Referenz${n > 1 ? 'en' : ''})`
        + ' – Planmaße (Grenzen, Gebäude, Kanal) und das Bodenmodell bleiben im Planmaßstab.';
    }
  }

  list.addEventListener('click', (e) => {
    const del = e.target.closest('[data-del]');
    if (del) { measures.remove(del.dataset.del); return; }
    const li = e.target.closest('li[data-id]');
    const item = li && measures.items.find((i) => i.id === li.dataset.id);
    if (item) onActivate(item);
  });
  $('btn-calib-reset').addEventListener('click', () => { measures.resetCalibration(); toast('Eigene Kalibrierung entfernt.'); });
  $('btn-clear').addEventListener('click', () => {
    if (measures.items.length && confirm('Alle Messungen löschen?')) { store.set({ selected: null }); measures.clear(); }
  });
  $('btn-export').addEventListener('click', () => {
    const blob = new Blob([measures.toCSV()], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'grundstueck-messungen.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });

  measures.addEventListener('change', () => { render(); onChange(); });
  store.subscribe((changed) => { if (changed.has('selected')) render(); });
  return { render };
}
