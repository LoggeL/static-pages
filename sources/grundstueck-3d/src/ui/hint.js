// Hinweisleiste über den Werkzeugen und der Zustand der Werkzeugknöpfe.
import { $, escapeHtml } from './toast.js';

const HINTS = {
  dist: ['Ersten Punkt der Strecke antippen', 'Zweiten Punkt antippen'],
  height: ['Ersten Punkt antippen (z. B. am Boden)', 'Zweiten Punkt antippen (z. B. Oberkante)'],
  calib: ['Anfang einer bekannten Strecke antippen (z. B. eine Wegkante)', 'Ende der Strecke antippen (gegenüberliegende Wegkante)'],
};

// pick: Zustand der Punktbestimmung, nur im Scan (sonst null)
export function renderHint({ tool, n, pick, pickError }) {
  const el = $('hint');
  let html = '';
  let err = false;
  if (tool !== 'nav' && pick === 'failed') {
    html = `<span>Messen im Scan nicht möglich: ${escapeHtml(pickError)}. Im Plan messen.</span><button type="button" data-act="toPlan">Zum Plan</button>`;
    err = true;
  } else if (tool !== 'nav' && pick === 'preparing') {
    html = '<span>Messwerkzeug wird vorbereitet …</span>';
  } else if (tool === 'area') {
    if (n === 0) html = '<span>Eckpunkte der Fläche nacheinander antippen</span>';
    else if (n < 3) html = `<span>${n} von mindestens 3 Eckpunkten gesetzt</span>`;
    else html = `<span>${n} Eckpunkte</span><button type="button" class="go" data-act="finish">Fläche schließen</button>`;
  } else if (HINTS[tool]) {
    html = `<span>${HINTS[tool][Math.min(n, 1)]}</span>`;
  }
  if (n > 0 && !err) html += '<button type="button" data-act="undo">Rückgängig</button><button type="button" data-act="cancel">Abbrechen</button>';
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
  el.classList.toggle('show', !!html);
  el.classList.toggle('action', n > 0 || err);
  el.classList.toggle('error', err);
}

export function renderToolbar(tool, blocked) {
  for (const b of document.querySelectorAll('.toolbar [data-tool]')) {
    const on = b.dataset.tool === tool;
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-disabled', String(blocked && b.dataset.tool !== 'nav'));
  }
}
