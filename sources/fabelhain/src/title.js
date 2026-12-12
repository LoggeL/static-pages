import { icon as I } from './icons.js';
import { $, url } from './media.js';
import { options, journal } from './storage.js';
import { STARTS } from './game.js';
import { BIOMES, MODES, waveAt } from './data.js';

const utility = (action, name, icon, v = '') =>
  `<button type="button" class="title-tool" data-act="${action}" ${v ? 'data-v="' + v + '"' : ''} title="${name}" aria-label="${name}">${I(icon)}</button>`;
const leaf = `<svg aria-hidden="true" viewBox="0 0 96 24" fill="currentColor"><path d="M1 1c23 16 50 19 95 11C55 25 25 21 1 1Z"/><path d="M14 13q10 3 19 7-14 3-19-7m19 8q9 0 18-1-8 7-18 1M9 2c13 2 14 10 23 11C19 14 15 7 9 2ZM32 9q13 0 20 7-15 0-20-7Z"/></svg>`;
const titleButton = (action, icon, label, extra = '') =>
  `<button type="button" class="title-key" data-act="${action}">${I(icon)}<span>${label}</span>${extra || I('right', 'title-chevron')}</button>`;
const floatingLights = Array.from(
  { length: 31 },
  (_, i) =>
    `<i style="--dx:${(i * 47.6 + 7) % 100}%;--dy:${(i * 31.7 + 6) % 98}%;--d:${6 + (i % 7) * 1.15}s;--t:-${(i * 3.09) % 12}s;--size:${[2, 3, 2, 4, 2][i % 5]}px"></i>`
).join('');
export function showTitle(s, hasRun, parked = false) {
  const node = $('title-screen');
  if (!node.querySelector('.title-art'))
    node.innerHTML = `
  <picture class="title-art"><source media="(max-aspect-ratio: 1/1)" srcset="${url('titelhoch')}"><source media="(max-aspect-ratio: 5/3)" srcset="${url('titeltal')}"><img fetchpriority="high" src="${url('titelwald')}" alt="" draggable="false"></picture>
  <div class="title-shadow"></div>
  <div class="title-lights" aria-hidden="true">${floatingLights}</div>
  <div class="title-wrap">
    <div class="title-heading">
      <div class="title-crest"><i></i>${I('crest')}<i></i></div>
      <h1>Fabelhain</h1>
      <div class="title-sub">${leaf}<span>Monster-Arena</span>${leaf}</div>
    </div>
    <div class="title-actions">
      <button type="button" class="title-key title-start" data-act="resume">
        ${I('play')}<span><b id="title-cta"></b><small id="title-info"></small></span>${I('right', 'title-chevron')}
      </button>
      ${titleButton('new', 'map', 'Neue Reise')}
      ${titleButton('duels', 'crown', 'Bossarena')}
      ${titleButton('book', 'book', 'Monsterbuch', '<small id="title-count"></small>')}
      ${titleButton('options', 'gear', 'Einstellungen')}
      <div class="title-extra"><button type="button" data-act="files">${I('save')}Spielstand</button><i></i><button type="button" data-act="help">${I('help')}Spielregeln</button></div>
    </div>
  </div>
  <div class="title-tools"></div>`;
  $('title-count').textContent = journal.found.filter(Boolean).length + ' / 24';
  $('title-cta').textContent = !hasRun
    ? 'Schnellstart'
    : parked
      ? 'Kampf fortsetzen'
      : s.phase === 'defeat'
        ? 'Ergebnis ansehen'
        : 'Weiterspielen';
  $('title-info').textContent = hasRun
    ? 'Welle ' + (s.wave + 1) + ' · ' + BIOMES[waveAt(s.wave).biome].name
    : MODES[options.mode].name + ' · ' + STARTS[options.starter].name;
  syncTitleTools();
}
export function syncTitleTools() {
  const tools = $('title-screen').querySelector('.title-tools');
  if (!tools) return;
  const full = document.fullscreenElement || document.webkitFullscreenElement;
  const previous = tools.querySelector(':focus')?.dataset.act;
  tools.innerHTML =
    utility('mute', options.mute ? 'Ton einschalten' : 'Ton ausschalten', options.mute ? 'mute' : 'speaker') +
    (document.fullscreenEnabled || document.webkitFullscreenEnabled
      ? utility('toggle', full ? 'Vollbild beenden' : 'Vollbild', full ? 'exit' : 'full', 'full')
      : '');
  if (previous) tools.querySelector('[data-act="' + previous + '"]')?.focus({ preventScroll: true });
}
