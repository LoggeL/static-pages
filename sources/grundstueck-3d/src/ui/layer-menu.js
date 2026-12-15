// Ebenenmenü: alles, was in den Ansichten ein- und ausblendbar ist.
import { $ } from './toast.js';
import { popover } from './popover.js';

// [Schlüssel, Name, Taste, Farbmarke]
const GROUPS = [
  ['Grundstück', [
    ['bounds', 'Grenzen', 'G'], ['buildings', 'Gebäude', 'B'], ['sewer', 'Kanal & Schutzstreifen', 'K'],
    ['baugrenze', 'Baugrenze', 'R'], ['aerial', 'Luftbild'], ['vegetation', 'Bewuchs'],
  ]],
  ['Haus', [
    ['house', 'Hausentwurf', 'P'], ['furniture', 'Möbel'],
    ['water', 'Trinkwasser', null, 'water'], ['power', 'Strom', null, 'power'],
  ]],
  ['Beschriftung', [['labels', 'Namen & Werte'], ['dimensions', 'Maßketten']]],
];

export function createLayerMenu(app) {
  const { store, actions, cfg } = app;
  const menu = $('layer-menu');
  const absent = new Set([!cfg.boundaries.length && 'bounds', !cfg.buildings.length && 'buildings'].filter(Boolean));
  menu.innerHTML = GROUPS.map(([title, rows]) => `
    <fieldset><legend>${title}</legend>${rows.filter(([key]) => !absent.has(key)).map(([key, label, shortcut, mark]) => `
      <label class="check"><input type="checkbox" data-layer="${key}">
        <span>${label}</span>${mark ? `<i class="key key-${mark}" aria-hidden="true"></i>` : ''}${shortcut ? `<kbd>${shortcut}</kbd>` : ''}
      </label>`).join('')}</fieldset>`).join('')
    + `<p class="menu-note">Leitungen: Entwurf, Netzanschlusspunkte offen. „Dach“ zeigt die Hausanschlüsse, EG, OG und Schnitt die Verteilung im Haus.</p>
       <button type="button" class="btn small" id="service-plans">Leitungsplan öffnen</button>`;

  function sync() {
    for (const input of menu.querySelectorAll('[data-layer]')) input.checked = !!store.state.layers[input.dataset.layer];
  }
  const pop = popover({ button: $('btn-layers'), menu, onOpen: sync });
  menu.addEventListener('change', (e) => {
    const key = e.target.dataset.layer;
    if (key) actions.setLayers({ [key]: e.target.checked });
  });
  $('service-plans').addEventListener('click', () => {
    pop.close();
    const { water, power } = store.state.layers;
    if (!water && !power) actions.setLayers({ water: true, power: true });
    actions.openPlanDialog(store.state.level === 'og' ? 'og' : 'eg');
  });
  store.subscribe((changed) => { if (changed.has('layers')) sync(); });
  sync();
}
