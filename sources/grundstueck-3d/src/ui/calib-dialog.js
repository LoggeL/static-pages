// Dialog „Maßstab kalibrieren“: fragt die echte Länge der angetippten Strecke ab.
import './dialogs.css';
import { fmtLen } from '../core/measure.js';
import { $ } from './toast.js';

const parseNumber = (s) => {
  const v = Number(String(s).trim().replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(v) ? v : NaN;
};

function create() {
  const dlg = document.createElement('dialog');
  dlg.id = 'calib-dialog';
  dlg.setAttribute('aria-labelledby', 'calib-title');
  // „Übernehmen“ ist die Standardschaltfläche des Formulars: Enter im Eingabefeld löst sie aus.
  dlg.innerHTML = `
    <form method="dialog">
      <h2 id="calib-title">Maßstab kalibrieren</h2>
      <p>Gemessener Abstand der beiden Punkte: <b id="calib-measured"></b></p>
      <label for="calib-input">Tatsächliche Länge in Metern</label>
      <input id="calib-input" inputmode="decimal" autocomplete="off" value="2,00">
      <p class="note">Tipp: mehrere Referenzstrecken an verschiedenen Stellen erhöhen die Genauigkeit – der Faktor wird über alle gemittelt.</p>
      <menu>
        <button type="button" id="calib-cancel" class="btn">Abbrechen</button>
        <button value="ok" id="calib-ok" class="btn primary">Übernehmen</button>
      </menu>
    </form>`;
  $('app').append(dlg);
  const input = dlg.querySelector('#calib-input');
  dlg.querySelector('#calib-ok').addEventListener('click', (e) => {
    if (!(parseNumber(input.value) > 0)) { e.preventDefault(); input.classList.add('invalid'); input.focus(); }
  });
  dlg.querySelector('#calib-cancel').addEventListener('click', () => dlg.close('cancel'));
  input.addEventListener('input', () => input.classList.remove('invalid'));
  return dlg;
}

// Liefert die bekannte Länge in Metern oder null (abgebrochen oder unplausibel und verworfen)
export function openCalibration(measured) {
  const dlg = $('calib-dialog') ?? create();
  const input = dlg.querySelector('#calib-input');
  return new Promise((resolve) => {
    dlg.querySelector('#calib-measured').textContent = fmtLen(measured);
    input.classList.remove('invalid');
    dlg.addEventListener('close', () => {
      if (dlg.returnValue !== 'ok') { resolve(null); return; }
      const known = parseNumber(input.value);
      const ratio = known / measured;
      const plausible = ratio > 0.5 && ratio < 2;
      const ok = known > 0 && (plausible || confirm(
        `Die eingegebene Länge (${fmtLen(known)}) weicht stark vom gemessenen Abstand (${fmtLen(measured)}) ab. Trotzdem als Maßstab übernehmen?`));
      resolve(ok ? known : null);
    }, { once: true });
    dlg.returnValue = 'cancel';
    dlg.showModal();
    input.select();
  });
}
