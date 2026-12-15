// Plan-Dialog: Grundrisse, Dachaufsicht und Schnitte mit Skizzen- und Leitungsüberlagerung.
// Die Zeichnungen liefert der HouseController (house/plan2d.js, erst beim Öffnen geladen).
import './dialogs.css';
import { $, escapeHtml } from './toast.js';
import { formatHash, writeHash } from '../app/router.js';
import { fitDrawing, useGround } from '../house/plan2d.js';

const TABS = [['eg', 'EG'], ['og', 'OG'], ['dach', 'Dach 35°'], ['section-cross', 'Querschnitt'], ['section-long', 'Längsschnitt']];
const HASHES = ['#grundriss', '#leitungen', '#leitungen-og', '#planabgleich', '#planabgleich-og'];
const dec = (v) => v.toFixed(2).replace('.', ',');

let app = null;
let gen = 0;
let shown = '';
let fitted = '';

const zoomed = () => $('plan-stage').classList.contains('zoomed');
// Zeichnung auf die aktuelle Breite legen; nur neu, wenn sich Breite oder Fensterhöhe ändern
function fit(force) {
  const stage = $('plan-stage');
  const key = `${stage.clientWidth}|${window.innerHeight}|${zoomed()}`;
  if (!force && key === fitted) return;
  fitted = key;
  fitDrawing(stage, zoomed());
}

function create() {
  const dlg = document.createElement('dialog');
  dlg.id = 'plan-dialog';
  dlg.setAttribute('aria-labelledby', 'plan-dialog-title');
  dlg.innerHTML = `
    <div class="plan-shell">
      <header class="plan-head">
        <div>
          <h2 id="plan-dialog-title">Grundriss, Schnitt &amp; Bemaßung</h2>
          <p class="plan-sub" id="plan-sub">Modellabgeleitete Maße · Flurstück 214 · Entwurf, keine baurechtliche Zusicherung</p>
        </div>
        <div class="plan-actions">
          <a class="btn small" href="./Hausentwurf-Wattenheim.pdf" target="_blank" rel="noopener">Planheft (PDF)</a>
          <a class="btn small" href="./blender/haus.glb" download="Wohnhaus-214.glb">3D-Modell (GLB)</a>
          <a class="btn small" href="./blender/Wohnhaus-214.blend" download="Wohnhaus-214.blend">Blender</a>
          <button type="button" id="plan-close" class="btn small" aria-label="Dialog schließen"><span>Schließen</span> ×</button>
        </div>
      </header>
      <div class="plan-tabs" role="tablist" aria-label="Planansicht wählen">
        ${TABS.map(([id, label]) => `<button type="button" role="tab" data-ptab="${id}" aria-controls="plan-stage">${label}</button>`).join('')}
      </div>
      <div class="plan-body">
        <div class="plan-tools">
          <div id="plan-layers" class="plan-layers">
            <label><input type="checkbox" id="sketch-switch"> <i class="key key-sketch" aria-hidden="true"></i> <span>Skizze<span class="wide-only"> überlagern</span></span></label>
            <label><input type="checkbox" data-service-switch="water"> <i class="key key-water" aria-hidden="true"></i> Trinkwasser</label>
            <label><input type="checkbox" data-service-switch="power"> <i class="key key-power" aria-hidden="true"></i> Strom</label>
          </div>
          <button type="button" class="btn small" id="plan-zoom" aria-controls="plan-stage" aria-pressed="false"><span><span class="wide-only">Zeichnung </span><span id="plan-zoom-t">vergrößern</span></span></button>
        </div>
        <p id="service-explain" class="layer-note" hidden>Leitungsentwurf · W = Wasserzähler, E = Elektroverteilung im HWR. Kreise zeigen Abgänge, Rauten die offenen Anschlusspunkte an der Straßengrenze. Lage und Tiefe im Bestand sind offen. <a href="https://www.vg-l.de/kommunale-betriebe/wasserversorgung/faq-wasser/" target="_blank" rel="noopener">VG-Werke Wasser</a> · <a href="https://www.keep-gmbh.com/de/strom/" target="_blank" rel="noopener">KEEP Planauskunft</a></p>
        <p id="sketch-explain" class="layer-note" hidden></p>
        <div class="plan-stage" id="plan-stage" tabindex="0" role="tabpanel" aria-label="Zeichnung"><p class="plan-loading">Plan wird geladen …</p></div>
        <div id="plan-meta"></div>
      </div>
    </div>`;
  $('app').append(dlg);

  dlg.querySelector('[role="tablist"]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ptab]');
    if (b) render(b.dataset.ptab);
  });
  dlg.querySelector('[role="tablist"]').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const i = TABS.findIndex(([id]) => id === app.store.state.planTab);
    const [id] = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
    render(id);
    dlg.querySelector(`[data-ptab="${id}"]`).focus();
  });
  for (const input of dlg.querySelectorAll('[data-service-switch]')) {
    input.addEventListener('change', () => app.actions.setServices({ [input.dataset.serviceSwitch]: input.checked }));
  }
  $('sketch-switch').addEventListener('change', (e) => app.actions.setServices({ sketch: e.target.checked }));
  $('plan-zoom').addEventListener('click', () => {
    const stage = $('plan-stage');
    const on = stage.classList.toggle('zoomed');
    $('plan-zoom').setAttribute('aria-pressed', String(on));
    $('plan-zoom-t').textContent = on ? 'verkleinern' : 'vergrößern';
    fit(true);
    // von der Mitte aus weiterschieben
    stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
    stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2;
  });
  new ResizeObserver(() => { if (dlg.open) requestAnimationFrame(() => fit()); }).observe($('plan-stage'));
  window.addEventListener('resize', () => { if (dlg.open) fit(); });
  $('plan-close').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  // Wurde der Dialog über einen Link geöffnet, soll Neuladen ihn nicht wieder öffnen
  dlg.addEventListener('close', () => {
    if (HASHES.includes(location.hash.toLowerCase())) writeHash(formatHash(app.store.state));
  });
  app.store.subscribe((changed) => {
    if (dlg.open && (changed.has('layers') || changed.has('sketch'))) render(app.store.state.planTab);
  });
  return dlg;
}

function controls() {
  const { planTab, layers, sketch } = app.store.state;
  for (const b of document.querySelectorAll('#plan-dialog [data-ptab]')) {
    const on = b.dataset.ptab === planTab;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
  }
  for (const input of document.querySelectorAll('#plan-dialog [data-service-switch]')) input.checked = !!layers[input.dataset.serviceSwitch];
  const floor = planTab === 'eg' || planTab === 'og';
  $('plan-layers').hidden = !floor;
  $('sketch-switch').checked = sketch;
  $('service-explain').hidden = !floor || !(layers.water || layers.power);
  $('sketch-explain').hidden = !floor || !sketch;
}

async function render(tab) {
  app.store.set({ planTab: tab });
  controls();
  const mine = ++gen;
  try {
    const ctrl = await app.house.ready;
    if (mine !== gen) return;
    const { length, width } = ctrl.spec.footprint;
    const size = `${dec(length)} × ${dec(width)} m`;
    $('plan-sub').textContent = `Modellabgeleitete Maße (${size}) · Flurstück 214 · Entwurf, keine baurechtliche Zusicherung`;
    $('sketch-explain').textContent = `Magenta zeigt die von Hand nachgezeichneten Linien der jeweiligen Fotovorlage. Jede Skizze ist an den vier Außenecken auf ${size} eingepasst. Die Gebäudetiefe ist ein Entwurfsmaß.`;
    const canvas = document.createElement('div'), meta = document.createElement('div');
    const { layers, sketch } = app.store.state;
    useGround(ctrl.ground);
    await ctrl.renderPlanDialog(tab, { canvas, meta }, { water: layers.water, power: layers.power, sketch });
    if (mine !== gen) return;
    const stage = $('plan-stage');
    // beim Umschalten von Ebenen den Ausschnitt behalten, bei neuem Reiter von vorn
    const [x, y] = tab === shown ? [stage.scrollLeft, stage.scrollTop] : [0, 0];
    shown = tab;
    stage.replaceChildren(...canvas.childNodes);
    fit(true);
    stage.scrollLeft = x;
    stage.scrollTop = y;
    $('plan-meta').replaceChildren(...meta.childNodes);
  } catch (err) {
    console.error('Planansicht fehlgeschlagen:', err);
    if (mine === gen) $('plan-stage').innerHTML = `<p class="plan-loading">Planansicht konnte nicht geladen werden: ${escapeHtml(err.message)}</p>`;
  }
}

export function openPlanDialog(context, tab) {
  app = context;
  const dlg = $('plan-dialog') ?? create();
  if (!dlg.open) dlg.showModal();
  render(tab);
  // Fokus auf den gewählten Reiter statt auf den ersten Download-Link
  dlg.querySelector(`[data-ptab="${tab}"]`)?.focus({ preventScroll: true });
}
