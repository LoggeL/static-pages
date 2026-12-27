import { DEFAULT_FINISH, nextLook, normalizeFinish, OPTIONS, PALETTES, plateCaption, type Finish } from '../sandbox/finishOptions';
import { h, icon } from './dom';
import './finish.css';

export interface FinishPanel extends HTMLElement {
  refresh(next: Finish): void;
}

const CHECK = 'm5 12 4 4 10-10';
const MIX = 'M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3-1 5-4m4-5c1-2 2-3 4-3h3m-3-3 3 3-3 3';
const RESET = 'M3 5v5h5m-5 0a9 9 0 1 1 1 7';
const COLOR = 'm13 7 4 4-9 9H4v-4Zm-2-2 8 8m-4-4 4-5a2 2 0 1 1 3 3l-5 4';

export function createFinishPanel(finish: Finish, change: (next: Finish) => void): FinishPanel {
  const panel = h('div', { class: 'sb-finish' });
  let active = normalizeFinish(finish);
  const updates: Array<() => void> = [];
  const set = (key: string, value: string): void => {
    if (active[key] !== value) change({ ...active, [key]: value });
  };

  const mix = h('button', { 'data-look': 'mix', onclick: () => change(nextLook(active)) },
    icon(MIX, 'sb-icon'), 'Nächster Look');
  const reset = h('button', { 'data-look': 'stock', title: 'Alle Farben und Lichter zurücksetzen',
    onclick: () => change({ ...DEFAULT_FINISH }) }, icon(RESET, 'sb-icon'), 'Serie');
  updates.push(() => {
    reset.disabled = Object.keys(DEFAULT_FINISH).every((key) => active[key] === DEFAULT_FINISH[key]);
  });

  function palette(key: keyof typeof PALETTES, title: string): HTMLElement {
    const choices = PALETTES[key];
    const label = h('span');
    const swatches = h('div', { class: 'sf-swatches', role: 'group', 'aria-label': title });
    for (const [hex, name] of choices) {
      const button = h('button', { 'data-color': hex, 'aria-label': title + ' ' + name, title: name,
        onclick: () => set(key, hex) }, icon(CHECK, 'sb-icon'));
      button.style.setProperty('--swatch', hex);
      button.style.setProperty('--mark', contrast(hex));
      updates.push(() => button.setAttribute('aria-pressed', String(active[key] === hex)));
      swatches.append(button);
    }
    const input = h('input', { type: 'color', 'aria-label': title + ' frei wählen', title: 'Eigene Farbe' });
    input.addEventListener('change', () => set(key, input.value));
    const custom = h('label', { class: 'sf-custom', title: 'Eigene Farbe' }, input, icon(COLOR, 'sb-icon'));
    swatches.append(custom);
    updates.push(() => {
      const hex = active[key];
      const picked = choices.find(([value]) => value === hex);
      label.textContent = picked ? picked[1] : hex.toUpperCase();
      input.value = hex;
      custom.classList.toggle('is-chosen', !picked);
      custom.style.setProperty('--swatch', hex);
      custom.style.setProperty('--mark', contrast(hex));
    });
    return h('div', { 'data-finish': key }, h('div', { class: 'sf-heading' }, title, label), swatches);
  }

  function options(key: 'surface' | 'stripes' | 'lights', title: string): HTMLElement {
    const buttons = h('div', { class: 'sf-choice', role: 'group', 'aria-label': title });
    for (const [id, label] of OPTIONS[key]) {
      const button = h('button', { 'data-option': id, onclick: () => set(key, id) },
        key === 'stripes' && id !== 'none' ? h('span', { class: 'sf-stripes' }) : null, label);
      updates.push(() => button.setAttribute('aria-pressed', String(active[key] === id)));
      buttons.append(button);
    }
    return h('div', { 'data-finish': key },
      key === 'surface' ? null : h('div', { class: 'sf-heading' }, title), buttons);
  }

  function toggle(key: 'roof' | 'tint' | 'hazard'): HTMLElement {
    const [[off], [on, label]] = OPTIONS[key];
    const button = h('button', { 'data-finish': key, role: 'switch', class: 'sf-toggle',
      onclick: () => set(key, active[key] === off ? on : off) }, h('span'), label);
    updates.push(() => button.setAttribute('aria-checked', String(active[key] === on)));
    return button;
  }

  const caption = h('input', { type: 'text', maxlength: 10, autocomplete: 'off', spellcheck: 'false',
    enterkeyhint: 'done', 'aria-label': 'Schriftzug vorn und hinten', placeholder: DEFAULT_FINISH.plate });
  const sign = h('form', { class: 'sf-plate', 'data-finish': 'plate' }, caption,
    h('button', { type: 'submit', title: 'Schriftzug auf beide Schilder übernehmen' }, icon(CHECK, 'sb-icon'), 'Setzen'));
  sign.addEventListener('submit', event => {
    event.preventDefault();
    caption.value = plateCaption(caption.value);
    caption.blur();
    set('plate', caption.value);
  });
  updates.push(() => {
    if (document.activeElement !== caption) caption.value = active.plate;
  });

  panel.append(
    h('div', { class: 'sf-actions' }, mix, reset),
    palette('paint', 'Lack'), options('surface', 'Oberfläche'),
    options('stripes', 'Rennstreifen'),
    h('div', { class: 'sf-extras' }, toggle('roof'), toggle('tint')),
    palette('rim', 'Felgen'), palette('caliper', 'Bremssättel'), palette('seat', 'Sitze'),
    options('lights', 'Licht'), toggle('hazard'),
    h('div', {}, h('div', { class: 'sf-heading' }, 'Schriftzug vorn und hinten'), sign),
  );

  const refresh = (next: Finish): void => {
    active = normalizeFinish(next);
    for (const update of updates) update();
  };
  refresh(active);
  return Object.assign(panel, { refresh });
}

/** Black or white check marks retain contrast over a custom sRGB swatch. */
function contrast(hex: string): string {
  const rgb = parseInt(hex.slice(1), 16);
  const lightness = (rgb >> 16) * 0.299 + ((rgb >> 8) & 255) * 0.587 + (rgb & 255) * 0.114;
  return lightness > 135 ? '#161b23' : '#fff';
}
