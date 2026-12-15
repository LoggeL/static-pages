// Lade- und Fehlerkarte über der Werkzeugleiste. Die Karte selbst ist keine Live-Region (der Fortschritt
// ändert sich je Datenblock); angesagt werden Phasenwechsel und 25-%-Schritte über #load3d-live,
// ein Fehler macht die Karte zur role="alert".
import { MB } from '../core/format.js';
import { $ } from './toast.js';

export function createLoadCard() {
  const el = document.createElement('div');
  el.id = 'load3d';
  el.className = 'load3d';
  el.hidden = true;
  el.innerHTML = `
    <div class="load3d-row"><span class="spinner" aria-hidden="true"></span><strong id="load3d-title"></strong></div>
    <div class="bar" id="load3d-barbox" hidden><i id="load3d-bar"></i></div>
    <small id="load3d-text"></small>
    <div class="load3d-actions">
      <button type="button" id="load3d-cancel" class="btn small">Abbrechen</button>
      <button type="button" id="load3d-retry" class="btn small primary" hidden>Erneut versuchen</button>
      <button type="button" id="load3d-prev" class="btn small" hidden>Vorherige Stufe laden</button>
      <button type="button" id="load3d-low" class="btn small" hidden>Mit Stufe „Niedrig“ neu laden</button>
      <button type="button" id="load3d-stay" class="btn small" hidden>Schließen</button>
    </div>`;
  $('loadslot').append(el);
  let liveStep = -1;
  const announce = (text) => { $('load3d-live').textContent = text; };

  const card = {
    show(title, { cancel = null } = {}) {
      el.hidden = false;
      el.classList.remove('error');
      el.removeAttribute('role');
      liveStep = -1;
      announce(title);
      $('load3d-title').textContent = title;
      $('load3d-text').textContent = '';
      $('load3d-barbox').hidden = true;
      $('load3d-bar').style.width = '0%';
      for (const id of ['load3d-retry', 'load3d-prev', 'load3d-low', 'load3d-stay']) $(id).hidden = true;
      $('load3d-cancel').hidden = !cancel;
      $('load3d-cancel').onclick = cancel;
    },
    text(t) { if (!el.hidden && !el.classList.contains('error')) $('load3d-text').textContent = t; },
    phase2(tier) {
      $('load3d-barbox').hidden = false;
      $('load3d-text').textContent = `Modell: 0,0 von ${MB(tier.bytes)} MB`;
    },
    progress(phase, got, total, tier) {
      // Eine Fehlerkarte (z. B. Kontextverlust während des Ladens) nie mit Fortschritt überschreiben
      if (el.hidden || el.classList.contains('error')) return;
      if (phase === 'download') {
        $('load3d-title').textContent = `Modell „${tier.label}“ wird geladen …`;
        $('load3d-barbox').hidden = false;
        $('load3d-bar').style.width = `${((got / total) * 100).toFixed(0)}%`;
        $('load3d-text').textContent = `Modell: ${MB(got)} von ${MB(total)} MB`;
        const step = Math.floor((got / total) * 4);
        if (step !== liveStep) { liveStep = step; announce(`Modell „${tier.label}“: ${step * 25} % von ${MB(total)} MB geladen`); }
      } else if (phase === 'decode') {
        $('load3d-title').textContent = 'Modell wird entpackt …';
        $('load3d-bar').style.width = '100%';
        $('load3d-cancel').hidden = true;
        announce('Modell wird entpackt');
      }
    },
    error(msg, { retry = null, prev = null, low = null, lowLabel, stay = null, title = 'Die 3D-Ansicht konnte nicht geladen werden.' }) {
      el.hidden = false;
      el.classList.add('error');
      announce('');
      el.setAttribute('role', 'alert');
      $('load3d-title').textContent = title;
      $('load3d-text').textContent = msg;
      $('load3d-barbox').hidden = true;
      $('load3d-cancel').hidden = true;
      const set = (id, fn, label) => {
        const b = $(id);
        b.hidden = !fn;
        b.onclick = fn ? () => { card.hide(); fn(); } : null;
        if (label) b.textContent = label;
      };
      set('load3d-retry', retry);
      set('load3d-prev', prev);
      set('load3d-low', low, lowLabel);
      set('load3d-stay', stay?.[1] ?? null, stay?.[0]);
    },
    hide() { el.hidden = true; el.removeAttribute('role'); announce(''); },
  };
  return card;
}
