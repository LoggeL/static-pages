// Menüs, HUD und Meldungen von MONDFLUT. Reines DOM und SVG, keine Abhängigkeiten.
import { DEFAULT_THEME } from '../config.js';

// Reihenfolge = Tasten 1/2/3 (siehe input.js).
const TOOL_ORDER = ['tide', 'cloud', 'frost'];
const TOOLS = {
  tide: { name: 'Gezeiten', key: '1', primary: 'Ziehen', secondary: 'Stoßen' },
  cloud: { name: 'Wolke', key: '2', primary: 'Aufsaugen', secondary: 'Regnen' },
  frost: { name: 'Frost', key: '3', primary: 'Gefrieren', secondary: 'Tauen' },
};
const OPEN_ALL_KEY = 'mondflut.openAll';

// ---------------------------------------------------------------------------
// Symbole (alle selbst gezeichnet)

const line = (body, box = 32, width = 2.2) =>
  `<svg class="mf-icon" viewBox="0 0 ${box} ${box}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

const STAR_PATH = 'M12 2.4l2.9 5.9 6.5 1-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-1z';
const SHARD_PATH = 'M12 1.5c1.2 5.9 3.1 8.4 8.5 10.5-5.4 2.1-7.3 4.6-8.5 10.5-1.200-5.9-3.1-8.4-8.500-10.500C8.900 9.900 10.8 7.4 12 1.5z';

const ICONS = {
  tide: line(`<circle cx="16" cy="7" r="5" fill="currentColor" stroke="none"/>
    <path d="M3 24.500c8 0 7-8.500 13-8.5s5 8.500 13 8.500z" fill="currentColor" fill-opacity=".25"/>
    <path d="M3 29.500c2.2 0 2.7-1.5 5-1.500s2.800 1.500 5 1.500 2.700-1.500 5-1.500 2.800 1.5 5 1.5 2.7-1.5 5-1.5" opacity=".6"/>`),
  cloud: line(`<path d="M9.500 19.500h13.2a5.3 5.3 0 0 0 .5-10.580A7.600 7.600 0 0 0 8.800 10.600a4.500 4.500 0 0 0 .7 8.900z" fill="currentColor" fill-opacity=".18"/>
    <path d="M11 23.500l-1.300 3.5M17.200 23.500l-1.300 3.5M23.400 23.500l-1.300 3.5"/>`),
  frost: line(`<path d="M16 3v26M4.700 9.500l22.600 13M4.700 22.500l22.600-13"/>
    <path d="M12.5 4.800L16 8l3.5-3.200M12.5 27.200L16 24l3.500 3.200M4.300 14.200l4.600-1.500-1-4.700M27.700 17.800l-4.6 1.5 1 4.7M7.9 24l1-4.7-4.600-1.500M24.100 8l-1 4.700 4.600 1.500"/>`),
  pause: line('<path d="M11.5 8v16M20.5 8v16"/>', 32, 4),
  play: line('<path d="M11 7.500l13 8.5-13 8.500z" fill="currentColor"/>', 32, 2.5),
  sound: line(`<path d="M5 12.500h5l7-6v19l-7-6H5z" fill="currentColor" fill-opacity=".25"/>
    <path d="M21.500 12a5.500 5.500 0 0 1 0 8M25 8.500a10.500 10.500 0 0 1 0 15"/>`),
  muted: line('<path d="M5 12.500h5l7-6v19l-7-6H5z" fill="currentColor" fill-opacity=".25"/><path d="M21.500 12.500l7 7M28.500 12.500l-7 7"/>'),
  restart: line('<path d="M7.500 12.5A9.5 9.5 0 1 1 6.500 17"/><path d="M6.500 6.500v6.500H13"/>'),
  back: line('<path d="M19.500 7l-9 9 9 9"/>', 32, 3),
  next: line('<path d="M7 16h17M17.5 8.500L25 16l-7.500 7.500"/>', 32, 2.8),
  worlds: line(`<circle cx="16" cy="16" r="7.500"/><path d="M8.800 18.800C4.600 21.300 2.700 23.700 3.700 25c1.600 2.1 8.400-.200 15.200-5S30.100 9.800 28.500 7.700c-.900-1.200-3.600-.900-7 .500"/>`),
  home: line('<path d="M5 15L16 6l11 9M8.500 13v13h15V13"/>'),
  lock: line('<rect x="7" y="14" width="18" height="13" rx="3.5" fill="currentColor" fill-opacity=".3"/><path d="M11 14v-3.5a5 5 0 0 1 10 0V14"/>'),
  swap: line('<path d="M10.500 6v19M5.500 11l5-5 5 5M21.500 26V7M16.500 21l5 5 5-5"/>'),
  clock: line('<circle cx="16" cy="16" r="11"/><path d="M16 10v6.500l4.5 2.500"/>'),
  check: line('<path d="M7 17l6 6 12-13"/>', 32, 3.6),
  chevron: line('<path d="M9 13l7 7 7-7"/>', 32, 3),
  star: `<svg class="mf-icon mf-star" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${STAR_PATH}"/></svg>`,
  shard: `<svg class="mf-icon mf-shard" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${SHARD_PATH}"/></svg>`,
};

// ---------------------------------------------------------------------------
// DOM-Helfer

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'html') el.innerHTML = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((c) => c !== undefined && c !== null && c !== false));
  return el;
}

const icon = (name) => h('span', { class: 'mf-ic', html: ICONS[name] });

function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const safeColor = (c, fallback) => (typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c) ? c : fallback);
let uid = 0;

// ---------------------------------------------------------------------------
// Illustrationen

// Der schläfrige Mond, wahlweise froh oder betrübt. Mittelpunkt (50,50), Radius 49.
function moonBody(id, mood = 'sleepy') {
  const ink = '#5b466f';
  const eyes = mood === 'happy'
    ? '<path d="M28 52q8-10 16 0M56 52q8-10 16 0"/>'
    : mood === 'sad'
      ? `<path d="M26 44q9-1 16-8M74 44q-9-1-16-8"/><g fill="${ink}"><circle cx="35" cy="53" r="2.4"/><circle cx="65" cy="53" r="2.4"/></g>`
      : '<path d="M28 49q8 8 16 0M56 49q8 8 16 0"/>';
  const mouth = mood === 'happy'
    ? `<path d="M40 63q10 12 20 0z" fill="${ink}"/>`
    : mood === 'sad' ? '<path d="M42 72q8-7 16 0"/>' : '<path d="M43 66q7 5 14 0"/>';
  return `<defs><radialGradient id="${id}" cx=".36" cy=".3" r=".8">
      <stop offset="0" stop-color="#fffdf0"/><stop offset=".6" stop-color="#f6e6b4"/><stop offset="1" stop-color="#d3b27e"/>
    </radialGradient></defs>
    <circle cx="50" cy="50" r="49" fill="url(#${id})"/>
    <g fill="#c9a870" opacity=".42"><circle cx="68" cy="25" r="8"/><circle cx="25" cy="73" r="6"/><circle cx="79" cy="66" r="4.5"/><circle cx="43" cy="17" r="3.5"/></g>
    <g fill="#f29c9c" opacity=".5"><ellipse cx="23" cy="62" rx="8" ry="5"/><ellipse cx="77" cy="62" rx="8" ry="5"/></g>
    <g fill="none" stroke="${ink}" stroke-width="4.2" stroke-linecap="round">${eyes}${mouth}</g>`;
}

function moonArt(mood) {
  return h('div', {
    class: `mf-mood mf-mood--${mood}`,
    html: `<svg viewBox="-12 -12 124 124" aria-hidden="true">${moonBody(`mf-mm${++uid}`, mood)}
      ${mood === 'sad' ? '<path class="mf-tear" d="M30 60c5 7 6 10 3 13s-8 1-8-3 3-6 5-10z" fill="#7be9de"/>' : ''}</svg>`,
  });
}

// Schriftzug: eigene Buchstaben als dicke, runde Striche; das „O“ ist der Mond.
const LETTERS = {
  M: [108, 'M11 89V11L54 58L97 11V89'],
  O: [100, null],
  N: [92, 'M11 89V11L81 89V11'],
  D: [90, 'M11 11H38C64 11 79 27 79 50S64 89 38 89H11Z'],
  F: [72, 'M11 89V11H61M11 49H50'],
  L: [68, 'M11 11V89H58'],
  U: [90, 'M11 11V55C11 76 25 89 45 89S79 76 79 55V11'],
  T: [80, 'M11 11H69M40 11V89'],
};
const GAP = 17;
const wordWidth = (word) => [...word].reduce((w, c) => w + LETTERS[c][0] + GAP, -GAP);

function wave(y, amp, width) {
  let d = `M-130 ${y}q16-${amp} 32 0`;
  for (let x = -130 + 32; x < width + 130; x += 32) d += 't32 0';
  return `${d}V140H-130Z`;
}

function logoWord(word, x, y) {
  const id = `mf-lg${++uid}`;
  const width = wordWidth(word);
  let cx = 0;
  let strokes = '';
  let moon = '';
  for (const c of word) {
    const [w, d] = LETTERS[c];
    if (d) strokes += `<path transform="translate(${cx})" d="${d}"/>`;
    else {
      moon = `<g transform="translate(${cx})"><circle class="mf-halo" cx="50" cy="50" r="86" fill="url(#${id}-halo)"/>
        ${moonBody(`${id}-moon`)}
        <g class="mf-orbit"><path d="M50 -20c4 5 6 7 6 10a6 6 0 0 1-12 0c0-3 2-5 6-10z" fill="#8ff6ea"/></g></g>`;
    }
    cx += w + GAP;
  }
  const g = (attrs) => `<g fill="none" stroke-linecap="round" stroke-linejoin="round" ${attrs}>${strokes}</g>`;
  return `<g transform="translate(${x} ${y})">
    <defs>
      <linearGradient id="${id}-fill" x1="0" y1="0" x2="0" y2="100" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#d9fff8"/><stop offset=".42" stop-color="#7cf0e3"/><stop offset=".72" stop-color="#35c3d8"/><stop offset="1" stop-color="#2a79d0"/>
      </linearGradient>
      <radialGradient id="${id}-halo"><stop offset=".45" stop-color="#fff0bd" stop-opacity=".45"/><stop offset="1" stop-color="#fff0bd" stop-opacity="0"/></radialGradient>
      <mask id="${id}-mask" maskUnits="userSpaceOnUse" x="-20" y="-20" width="${width + 40}" height="140">${g('stroke="#fff" stroke-width="21"')}</mask>
    </defs>
    ${[[52, 0.06], [44, 0.1], [37, 0.18]].map(([w, o]) => g(`stroke="#2fd3d6" stroke-width="${w}" opacity="${o}"`)).join('')}
    ${g('stroke="#0b1742" stroke-width="31"')}
    ${g('stroke="#f0fffc" stroke-width="26"')}
    <g mask="url(#${id}-mask)">
      <rect x="-20" y="-20" width="${width + 40}" height="140" fill="url(#${id}-fill)"/>
      <path class="mf-wave mf-wave--a" d="${wave(52, 11, width)}" fill="#1f8fc4" opacity=".55"/>
      <path class="mf-wave mf-wave--b" d="${wave(68, 9, width)}" fill="#17519f" opacity=".7"/>
      <path class="mf-wave mf-wave--a" d="${wave(52, 11, width)}" fill="none" stroke="#eafffb" stroke-width="2.5" opacity=".7"/>
    </g>
    ${moon}
  </g>`;
}

function logo() {
  const a = wordWidth('MOND');
  const b = wordWidth('FLUT');
  const wide = a + 34 + b;
  return h('div', {
    class: 'mf-logo', role: 'img', 'aria-label': 'Mondflut',
    html: `<svg class="mf-logo-wide" viewBox="-30 -34 ${wide + 60} 168" aria-hidden="true">${logoWord('MOND', 0, 0)}${logoWord('FLUT', a + 34, 0)}</svg>
      <svg class="mf-logo-tall" viewBox="-30 -34 ${a + 60} 298" aria-hidden="true">${logoWord('MOND', 0, 0)}${logoWord('FLUT', (a - b) / 2, 130)}</svg>`,
  });
}

// Kleiner Planet für die Levelauswahl; das Motiv folgt der neuen Idee jeder Welt.
const MOTIFS = [
  // Flut
  '<path d="M-16-25c6 0 8-4 10-9 2-4 4-7 8-7 5 0 7 5 3 7-2-3-5-1-4 3 2 6 8 7 15 6-9 6-24 6-32 0z" class="w"/><circle cx="17" cy="-43" r="5.5" fill="#f8ecc0"/>',
  // Leuchtturm
  '<path d="M-3-40L-30-49V-33zM3-40L30-49V-33z" fill="#ffd37a" opacity=".4"/><path d="M-6-26l2-14h8l2 14z" fill="#f4efe6"/><path d="M-5-31h10l.5 4h-11z" fill="#e8705f"/><rect x="-4" y="-45" width="8" height="5" fill="#ffd37a"/><path d="M-5.500-45L0-50l5.500 5z" fill="#e8705f"/>',
  // Brände
  '<path d="M-14-26v-9l7-6 7 6v9z" fill="#f4e6d4"/><rect x="-10" y="-33" width="5" height="5" fill="#ffb347"/><path d="M9-26c-7 0-7-8-3-12 0 3 2 4 3 3-2-6 1-10 5-13-1 5 5 8 5 14 0 5-4 8-10 8z" fill="#ff8a4c"/><path d="M10-26c-4 0-4-5-1-8 1 2 2 2 3 1 3 3 2 7-2 7z" fill="#ffe08a"/>',
  // Arche
  '<path d="M-14-35h28l-5 9h-18z" fill="#c9875a"/><path d="M-6-35v-7h12v7z" fill="#f4e6d4"/><path d="M-8-42l8-5 8 5z" fill="#e8705f"/><rect x="-2.500" y="-40" width="5" height="4" fill="#ffd37a"/>',
  // Frostdamm
  '<path d="M-12-26l-3-10 5-6 4 7 1 9zM-3-26l-2-17 6-8 5 9-1 16zM8-26l1-11 6-4 3 7-3 8z" fill="#cdeeff" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>',
  // Wal
  '<path d="M-17-34c1-10 22-12 26-1 3 0 4-3 3-7 4 1 5 3 6 2 1-2 3-3 6-3 0 5-3 7-7 7-2 11-12 12-20 11-8-1-13-3-14-9z" fill="#8fb4f0"/><circle cx="-9" cy="-34" r="1.7" fill="#17224f"/><path d="M-7-46c-3-4-6-3-7-1M-7-46c3-4 6-3 7-1M-7-45v2" fill="none" stroke="#dffcff" stroke-width="1.6" stroke-linecap="round"/>',
  // Lavaschlote
  '<path d="M-15-26l9-17h12l9 17z" fill="#4a3550"/><path d="M-6-43h12l-2 6-2-3-3 8-2-7z" fill="#ff8a4c"/><circle cx="-7" cy="-49" r="2.200" fill="#ffb347"/><circle cx="3" cy="-52" r="3" fill="#ff8a4c"/><circle cx="11" cy="-47" r="1.700" fill="#ffe08a"/>',
  // Sonnenwurm
  '<path d="M-44 12C-46-26-16-52 14-42s36 38 23 52" fill="none" stroke="#ff9a4c" stroke-width="7" stroke-linecap="round"/><path d="M-44 12C-46-26-16-52 14-42s36 38 23 52" fill="none" stroke="#ffe08a" stroke-width="2.500" stroke-linecap="round" stroke-dasharray="1 7"/><circle cx="37" cy="10" r="7.500" fill="#ffb347"/><circle cx="35" cy="9" r="1.800" fill="#3a1830"/><circle cx="40.500" cy="8" r="1.500" fill="#3a1830"/>',
];

// Küstenlinie wie im Spiel: Berge ragen aus dem Meer, Mulden laufen voll. Oben bleibt Platz fürs Motiv.
function coast(index) {
  const pts = Array.from({ length: 36 }, (_, i) => {
    const a = (i / 36) * Math.PI * 2 - Math.PI / 2;
    const fromTop = Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2));
    const calm = 1 - Math.exp(-((fromTop / 0.7) ** 2));
    const r = 30 + calm * (7.5 * Math.sin(3 * a + index * 1.9) + 2.6 * Math.sin(5 * a + index) - 3);
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  const f = (v) => v.toFixed(1);
  const mid = (i) => {
    const [a, b] = [pts[i % 36], pts[(i + 1) % 36]];
    return `${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2)}`;
  };
  return `M${mid(35)}${pts.map(([x, y], i) => `Q${f(x)} ${f(y)} ${mid(i)}`).join('')}Z`;
}

function planetArt(theme = {}, index = 0) {
  const t = { ...DEFAULT_THEME };
  for (const key of Object.keys(t)) {
    if (key !== 'sky') t[key] = safeColor(theme[key], t[key]);
  }
  const id = `mf-pl${++uid}`;
  return `<svg class="mf-planet" viewBox="-50 -50 100 100" aria-hidden="true">
    <defs>
      <radialGradient id="${id}a"><stop offset=".55" stop-color="${t.waterShallow}" stop-opacity=".35"/><stop offset="1" stop-color="${t.waterShallow}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${id}s" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="${t.soil}"/><stop offset="1" stop-color="${t.soilDeep}"/></radialGradient>
      <linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.waterShallow}"/><stop offset="1" stop-color="${t.waterDeep}"/></linearGradient>
    </defs>
    <circle r="50" fill="url(#${id}a)"/>
    <circle r="33" fill="url(#${id}w)"/>
    <path d="${coast(index)}" fill="url(#${id}s)" stroke="${t.rim}" stroke-width="3.2" stroke-linejoin="round"/>
    <g fill="#000" opacity=".16"><circle cx="-8" cy="6" r="6"/><circle cx="12" cy="14" r="4"/><circle cx="8" cy="-9" r="3"/></g>
    <circle r="33" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="1.2"/>
    <g class="mf-motif" style="--w:${t.waterShallow}">${MOTIFS[index % MOTIFS.length]}</g>
  </svg>`;
}

// ---------------------------------------------------------------------------

export function createUI(root, handlers = {}) {
  const call = (name, ...args) => handlers[name]?.(...args);
  root.classList.add('mf-ui');

  const hud = h('div', { class: 'mf-hud', hidden: true });
  const overlays = h('div', { class: 'mf-overlays' });
  const toasts = h('div', { class: 'mf-toasts', role: 'status', 'aria-live': 'polite' });
  root.replaceChildren(hud, overlays, toasts);

  let overlayKind = null;
  let muted = false;
  let invert = false;
  let currentLevel = null;
  let knownLevels = [];
  let refs = null; // HUD-Elemente
  let openAll = false;
  try {
    openAll = localStorage.getItem(OPEN_ALL_KEY) === '1';
  } catch {
    // Speicher gesperrt: Schalter gilt nur für diese Sitzung
  }

  // Eingabeart merken: Fokusring nur bei Tastatur, Touch-Bedienelemente nur bei Touch.
  const setTouch = (on) => root.classList.toggle('mf-touch', on);
  setTouch(window.matchMedia('(pointer: coarse)').matches);
  window.addEventListener('pointerdown', (e) => {
    root.classList.remove('mf-kbd');
    setTouch(e.pointerType !== 'mouse');
  }, true);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' || e.key === 'Enter' || e.key.startsWith('Arrow')) root.classList.add('mf-kbd');
  }, true);
  // Eine beim Spielen gehaltene Taste darf keinen neu erschienenen Knopf auslösen.
  root.addEventListener('keydown', (e) => {
    if (e.repeat && (e.key === ' ' || e.key === 'Enter')) e.preventDefault();
  });

  // ---------- gemeinsame Bausteine ----------

  function button(label, { iconName, kind = '', onClick, ...attrs } = {}) {
    return h('button', { type: 'button', class: `mf-btn ${kind}`, onclick: onClick, ...attrs },
      iconName && icon(iconName), label && h('span', { class: 'mf-label' }, label));
  }

  function muteButton(extra = '', withLabel = false) {
    const el = h('button', {
      type: 'button',
      class: `mf-btn mf-mute ${withLabel ? '' : 'mf-iconbtn'} ${extra}`,
      onclick: () => call('onMute'),
      // Nach einem Mausklick soll die Leertaste weiter den Mond steuern, nicht den Ton schalten
      onmousedown: (e) => e.preventDefault(),
    });
    el.dataset.label = withLabel ? '1' : '';
    paintMute(el);
    return el;
  }

  function paintMute(el) {
    el.replaceChildren(icon(muted ? 'muted' : 'sound'));
    if (el.dataset.label) el.append(h('span', { class: 'mf-label' }, muted ? 'Ton aus' : 'Ton an'));
    el.setAttribute('aria-label', muted ? 'Ton einschalten (Taste M)' : 'Ton ausschalten (Taste M)');
    el.title = muted ? 'Ton einschalten (M)' : 'Ton ausschalten (M)';
  }

  function closeOverlay() {
    overlays.replaceChildren();
    overlayKind = null;
    hud.inert = false;
    root.removeAttribute('data-screen');
  }

  function openOverlay(kind, element, focusTarget) {
    overlays.replaceChildren(element);
    overlayKind = kind;
    hud.inert = true;
    root.dataset.screen = kind;
    focusTarget?.focus({ preventScroll: true });
  }

  function screen(kind, label, ...children) {
    return h('section', { class: `mf-screen mf-${kind}`, role: 'dialog', 'aria-label': label }, ...children);
  }

  const card = (kind, label, ...children) => {
    const el = screen(kind, label, h('div', { class: 'mf-card' }, ...children));
    el.classList.add('mf-dim');
    return el;
  };

  function hideHUD() {
    hud.hidden = true;
    hud.replaceChildren();
    refs = null;
    root.classList.remove('mf-playing');
  }

  // ---------- Ladehinweis ----------

  function showLoading(text) {
    toasts.replaceChildren();
    openOverlay('loading', screen('loading', 'Lädt',
      moonArt('sleepy'),
      h('p', { class: 'mf-tagline', role: 'status' }, text)));
    overlays.firstChild.classList.add('mf-dim');
  }

  // ---------- Titel ----------

  function showTitle() {
    hideHUD();
    toasts.replaceChildren();
    const play = button('Spielen', { iconName: 'play', kind: 'mf-primary mf-big', onClick: () => call('onPlay') });
    openOverlay('title', screen('title', 'Mondflut, Hauptmenü',
      h('div', { class: 'mf-corner' }, muteButton()),
      h('header', { class: 'mf-title-head' },
        logo(),
        h('p', { class: 'mf-subtitle' }, 'Du bist der Mond')),
      h('div', { class: 'mf-title-foot' },
        h('div', { class: 'mf-row' },
          play,
          button('Freies Spiel', { iconName: 'worlds', onClick: () => call('onSandbox') })),
        h('p', { class: 'mf-claim' }, 'Zieh am Meer. Trag den Regen. Rette winzige Welten.'))), play);
  }

  // ---------- Levelauswahl ----------

  const WIDE = [[8, 70], [20, 32], [32, 74], [44, 36], [56, 76], [68, 35], [80, 78], [91, 38]];
  const TALL = [[27, 8], [72, 19.5], [30, 31.5], [71, 43.5], [28, 55.5], [72, 67.5], [29, 79.5], [70, 90.5]];

  // Position für Welt i; reicht auch, falls es einmal mehr als acht sind.
  function spot(table, i, n) {
    if (n === table.length) return table[i];
    const p = n > 1 ? i / (n - 1) : 0.5;
    return table === WIDE ? [8 + p * 83, i % 2 ? 30 : 68] : [i % 2 ? 72 : 28, 7 + p * 85];
  }

  function showLevels(levels = [], progress = {}) {
    hideHUD();
    toasts.replaceChildren();
    knownLevels = levels;
    const n = levels.length;
    const done = (i) => {
      const p = progress?.[levels[i]?.id];
      return !!p && (p.stars > 0 || p.best != null);
    };
    const unlocked = (i) => openAll || i === 0 || done(i) || done(i - 1);
    const total = levels.reduce((sum, l) => sum + (progress?.[l.id]?.stars || 0), 0);
    const nextIndex = Math.max(0, levels.findIndex((_, i) => !done(i)));

    const info = h('p', { class: 'mf-info', 'aria-live': 'polite' });
    const describe = (i) => {
      const level = levels[i];
      const best = progress?.[level.id]?.best;
      if (!unlocked(i)) info.textContent = `Noch verschlossen. Rette zuerst „${levels[i - 1].name}“.`;
      else info.textContent = [level.tagline, best != null && `Bestzeit ${formatTime(best)}`].filter(Boolean).join(' · ');
    };

    const nodes = levels.map((level, i) => {
      const [x, y] = spot(WIDE, i, n);
      const [tx, ty] = spot(TALL, i, n);
      const stars = progress?.[level.id]?.stars || 0;
      const node = h('button', {
        type: 'button',
        class: 'mf-world',
        onclick: () => (unlocked(i) ? call('onLevel', i) : describe(i)),
        onpointerenter: () => describe(i),
        onfocus: () => describe(i),
      },
      h('span', { class: 'mf-globe', html: planetArt(level.theme, i) }),
      h('span', { class: 'mf-lockbadge', html: ICONS.lock }),
      h('span', { class: 'mf-world-name' }, h('b', {}, `${i + 1}`), ` ${level.name ?? ''}`),
      h('span', { class: 'mf-world-stars', html: [0, 1, 2].map((s) => ICONS.star.replace('mf-star', s < stars ? 'mf-star on' : 'mf-star')).join('') }));
      node.dataset.stars = stars;
      return h('li', { style: `--x:${x}%;--y:${y}%;--tx:${tx}%;--ty:${ty}%;--i:${i}` }, node);
    });

    const refreshLocks = () => nodes.forEach((li, i) => {
      const node = li.firstChild;
      const open = unlocked(i);
      node.classList.toggle('mf-locked', !open);
      node.classList.toggle('mf-next', open && i === nextIndex && !done(i));
      node.setAttribute('aria-disabled', String(!open));
      node.setAttribute('aria-label',
        `Welt ${i + 1}: ${levels[i].name}, ${open ? `${node.dataset.stars} von 3 Sternen` : 'verschlossen'}`);
    });
    refreshLocks();

    const path = (table) => levels.map((_, i) => `${i ? 'L' : 'M'}${spot(table, i, n).join(' ')}`).join('');
    const lines = (table, cls) => h('div', {
      class: `mf-lines ${cls}`,
      html: `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${path(table)}"/></svg>`,
    });

    const toggle = h('button', {
      type: 'button', class: 'mf-switch', role: 'switch', 'aria-checked': String(openAll),
      onclick: () => {
        openAll = !openAll;
        toggle.setAttribute('aria-checked', String(openAll));
        try {
          localStorage.setItem(OPEN_ALL_KEY, openAll ? '1' : '0');
        } catch {
          // egal
        }
        refreshLocks();
        info.textContent = openAll ? 'Alle Welten sind offen.' : 'Welten öffnen sich wieder der Reihe nach.';
      },
    }, h('span', { class: 'mf-knob', 'aria-hidden': 'true' }), h('span', {}, 'Alle Welten öffnen'));

    const view = screen('levels', 'Levelauswahl',
      h('header', { class: 'mf-levels-head' },
        button('', { iconName: 'back', kind: 'mf-iconbtn', 'aria-label': 'Zurück zum Titel', onClick: () => call('onMenu') }),
        h('div', {},
          h('h2', {}, 'Welten'),
          h('p', { class: 'mf-total', html: `${ICONS.star.replace('mf-star', 'mf-star on')} <span>${total} / ${n * 3}</span>` })),
        muteButton()),
      h('div', { class: 'mf-sky' },
        lines(WIDE, 'mf-lines-wide'), lines(TALL, 'mf-lines-tall'),
        h('ol', {}, nodes)),
      h('footer', { class: 'mf-levels-foot' },
        info,
        h('div', { class: 'mf-row' },
          button('Schöpfung · freies Spiel', { iconName: 'worlds', onClick: () => call('onSandbox') }),
          toggle)));

    // Pfeiltasten wandern von Welt zu Welt.
    view.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        call('onMenu');
        return;
      }
      const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      const at = nodes.findIndex((li) => li.firstChild === document.activeElement);
      if (!dir || at < 0) return;
      e.preventDefault();
      nodes[(at + dir + n) % n].firstChild.focus();
    });

    openOverlay('levels', view, nodes[nextIndex]?.firstChild);
    if (n) describe(nextIndex);
  }

  // ---------- Level-Intro ----------

  function showIntro(level = {}, onGo) {
    currentLevel = level;
    const index = knownLevels.findIndex((l) => l === level || (l.id !== undefined && l.id === level.id));
    let started = false;
    const go = button('Los geht’s', {
      iconName: 'play', kind: 'mf-primary mf-big',
      onClick: () => {
        if (started) return;
        started = true;
        closeOverlay();
        onGo?.();
      },
    });
    const tools = TOOL_ORDER.filter((t) => level.tools?.includes(t));
    openOverlay('intro', card('intro', `Einführung: ${level.name ?? ''}`,
      h('p', { class: 'mf-kicker' }, index >= 0 ? `Welt ${index + 1} von ${knownLevels.length}` : level.par ? 'Neue Welt' : 'Freies Spiel'),
      h('h2', {}, level.name ?? ''),
      level.tagline && h('p', { class: 'mf-tagline' }, level.tagline),
      h('div', { class: 'mf-story' }, [].concat(level.intro ?? []).map((text) => h('p', {}, text))),
      tools.length > 0 && h('ul', { class: 'mf-intro-tools', 'aria-label': 'Werkzeuge' }, tools.map((t) => h('li', {},
        icon(t),
        h('span', {},
          h('b', {}, TOOLS[t].name, h('kbd', { class: 'mf-desk' }, TOOLS[t].key)),
          h('small', {}, `${TOOLS[t].primary} · ${TOOLS[t].secondary}`))))),
      h('div', { class: 'mf-row mf-intro-actions' },
        button('', { iconName: 'back', kind: 'mf-iconbtn', 'aria-label': 'Zurück zu den Welten', title: 'Zurück zu den Welten', onClick: leave('onLevels') }),
        go),
      level.par > 0 && h('p', { class: 'mf-fine' }, `Richtzeit ${formatTime(level.par)}`)), go);
  }

  // ---------- HUD ----------

  function showHUD(level = {}) {
    currentLevel = level;
    if (overlayKind === 'title' || overlayKind === 'levels') closeOverlay();
    toasts.replaceChildren();
    hud.hidden = false;
    root.classList.add('mf-playing');

    const count = h('span', { class: 'mf-count' });
    const list = h('ul', { class: 'mf-goal-list', 'aria-label': 'Ziele' });
    const head = h('button', {
      type: 'button', class: 'mf-goals-head', 'aria-expanded': 'true',
      onmousedown: (e) => e.preventDefault(),
      onclick: () => {
        const collapsed = goalsBox.classList.toggle('mf-collapsed');
        head.setAttribute('aria-expanded', String(!collapsed));
      },
    }, h('span', { class: 'mf-level-name' }, level.name ?? 'Ziele'), count, icon('chevron'));
    const goalsBox = h('aside', { class: 'mf-goals mf-panel' }, head, list);

    const time = h('span', { class: 'mf-time' }, '0:00');
    const par = h('span', { class: 'mf-par' }, level.par > 0 ? `Richtzeit ${formatTime(level.par)}` : 'ohne Eile');
    const clock = h('div', { class: 'mf-chip mf-clock mf-panel' }, icon('clock'), h('span', {}, time, par));
    const shards = h('div', { class: 'mf-chip mf-shards mf-panel', hidden: true, role: 'img' });
    const status = h('div', { class: 'mf-status' },
      shards,
      clock,
      muteButton('mf-panel'),
      button('', {
        iconName: 'pause', kind: 'mf-iconbtn mf-panel', 'aria-label': 'Pause (Taste Esc)', title: 'Pause (Esc)',
        onmousedown: (e) => e.preventDefault(),
        onClick: () => call('onPause'),
      }));

    const toolRow = h('div', { class: 'mf-tools mf-panel', role: 'toolbar', 'aria-label': 'Werkzeuge' });
    const swapLabel = h('span', { class: 'mf-swap-label' });
    const swap = h('button', {
      type: 'button', class: 'mf-swap', 'aria-pressed': String(invert),
      onclick: () => {
        invert = !invert;
        swap.setAttribute('aria-pressed', String(invert));
        paintAction();
        call('onInvert', invert);
      },
    }, icon('swap'), swapLabel);
    const hint = h('p', { class: 'mf-actions mf-desk' });
    const dock = h('div', { class: 'mf-dock' }, hint, h('div', { class: 'mf-dock-row' }, toolRow));

    hud.replaceChildren(goalsBox, status, dock);
    refs = {
      count, list, head, goalsBox, time, par, clock, shards, toolRow, swap, swapLabel, hint,
      tools: new Map(), toolsKey: '', tool: null, goals: [], goalsKey: null, shardKey: '',
      par_: level.par || 0,
    };
    syncTools(level.tools ?? TOOL_ORDER);
    updateHUD({ goals: [], tool: refs.tools.keys().next().value, time: 0 });
  }

  function syncTools(tools) {
    const list = TOOL_ORDER.filter((t) => tools.includes(t));
    const key = list.join();
    if (key === refs.toolsKey) return;
    refs.toolsKey = key;
    refs.tool = null;
    refs.tools.clear();
    const buttons = list.map((tool) => {
      const def = TOOLS[tool];
      const value = h('span', { class: 'mf-value' });
      const el = h('button', {
        type: 'button',
        class: `mf-tool mf-tool-${tool}`,
        'aria-pressed': 'false',
        'aria-label': `${def.name} (Taste ${def.key})`,
        title: `${def.name} (${def.key}) – links: ${def.primary}, rechts: ${def.secondary}`,
        onmousedown: (e) => e.preventDefault(), // Maus soll den Tastaturfokus nicht umsetzen
        onclick: () => call('onTool', tool),
      },
      tool !== 'tide' && h('span', { class: 'mf-fill', 'aria-hidden': 'true' }),
      h('kbd', { class: 'mf-desk', 'aria-hidden': 'true' }, def.key),
      icon(tool),
      h('span', { class: 'mf-tool-name' }, def.name),
      value);
      refs.tools.set(tool, { el, value, level: -1 });
      return el;
    });
    refs.toolRow.replaceChildren(...buttons, refs.swap);
  }

  function paintAction() {
    if (!refs) return;
    const def = TOOLS[refs.tool];
    if (!def) return;
    const first = invert ? def.secondary : def.primary;
    setText(refs.swapLabel, first);
    refs.swap.setAttribute('aria-label', `Erster Finger: ${first}. Antippen zum Umkehren.`);
    refs.hint.replaceChildren(
      h('span', {}, h('i', { class: 'mf-mouse mf-mouse-l' }), `${def.primary}`),
      h('span', {}, h('i', { class: 'mf-mouse mf-mouse-r' }), `${def.secondary}`));
  }

  function setMeter(tool, fraction, text) {
    const entry = refs.tools.get(tool);
    if (!entry) return;
    const level = Math.round(Math.max(0, Math.min(1, fraction)) * 100);
    if (level === entry.level) return;
    entry.level = level;
    entry.el.style.setProperty('--fill', level / 100);
    entry.el.classList.toggle('mf-low', tool === 'frost' && level < 20);
    entry.el.classList.toggle('mf-full', tool === 'cloud' && level >= 99);
    setText(entry.value, text ?? `${level} %`);
  }

  function updateGoals(goals) {
    const key = goals.map((g) => g.key).join('|');
    if (key !== refs.goalsKey) {
      refs.goalsKey = key;
      refs.goals = goals.map(() => {
        const label = h('span', { class: 'mf-goal-label' });
        const detail = h('span', { class: 'mf-goal-detail' });
        const bar = h('i');
        const li = h('li', { class: 'mf-goal' },
          h('span', { class: 'mf-goal-mark', html: ICONS.check }),
          label, detail,
          h('span', { class: 'mf-bar', 'aria-hidden': 'true' }, bar));
        return { li, label, detail, bar, progress: -1 };
      });
      refs.list.replaceChildren(...refs.goals.map((g) => g.li));
      if (!goals.length && !refs.par_) {
        refs.list.replaceChildren(h('li', { class: 'mf-goal-free' }, 'Freies Spiel. Alles ist erlaubt.'));
      }
      refs.goalsBox.classList.toggle('mf-many', goals.length > 3);
    }
    let finished = 0;
    goals.forEach((goal, i) => {
      const row = refs.goals[i];
      if (goal.done) finished++;
      setText(row.label, goal.label ?? '');
      setText(row.detail, String(goal.detail ?? ''));
      const progress = goal.done ? 1 : Math.round(Math.max(0, Math.min(1, goal.progress || 0)) * 200) / 200;
      if (progress !== row.progress) {
        row.progress = progress;
        row.bar.style.transform = `scaleX(${progress})`;
      }
      row.li.classList.toggle('mf-done', !!goal.done);
    });
    setText(refs.count, goals.length ? `${finished}/${goals.length}` : '');
  }

  function updateHUD(state = {}) {
    if (!refs) return;
    if (state.tools) syncTools(state.tools);
    const tool = state.tool ?? state.moon?.tool;
    if (tool && tool !== refs.tool && refs.tools.has(tool)) {
      refs.tool = tool;
      for (const [name, entry] of refs.tools) entry.el.setAttribute('aria-pressed', String(name === tool));
      paintAction();
    }
    const moon = state.moon;
    refs.tools.get(refs.tool)?.el.classList.toggle('mf-active', !!moon?.action);
    for (const [name, entry] of refs.tools) {
      if (name !== refs.tool) entry.el.classList.remove('mf-active');
    }
    if (moon) {
      setMeter('cloud', moon.cloudMax ? moon.cloud / moon.cloudMax : 0);
      setMeter('frost', moon.frost ?? 0);
    }
    if (state.goals) updateGoals(state.goals);
    if (state.time !== undefined) {
      setText(refs.time, formatTime(state.time));
      const par = state.par ?? refs.par_;
      refs.clock.classList.toggle('mf-over', par > 0 && state.time > par);
    }
    if (state.shards) {
      const { found = 0, total = 0 } = state.shards;
      const key = `${found}/${total}`;
      if (key !== refs.shardKey) {
        refs.shardKey = key;
        refs.shards.hidden = total === 0;
        refs.shards.setAttribute('aria-label', `Sternsplitter: ${found} von ${total}`);
        refs.shards.innerHTML = total > 5
          ? `${ICONS.shard.replace('mf-shard', 'mf-shard on')}<span>${found}/${total}</span>`
          : Array.from({ length: total }, (_, i) => ICONS.shard.replace('mf-shard', i < found ? 'mf-shard on' : 'mf-shard')).join('');
      }
    }
  }

  // ---------- Pause, Sieg, Niederlage ----------

  const leave = (name) => () => {
    closeOverlay();
    call(name);
  };

  function controlsHelp() {
    const row = (keys, text) => [h('dt', {}, keys), h('dd', {}, text)];
    const k = (t) => h('kbd', {}, t);
    return h('div', { class: 'mf-help' },
      h('h3', {}, 'Steuerung'),
      h('dl', { class: 'mf-desk' },
        row('Maus', 'führt den Mond'),
        row(['Linke Taste ', k('Leertaste')], 'ziehen, aufsaugen, gefrieren'),
        row(['Rechte Taste ', k('Shift'), ' ', k('X')], 'stoßen, regnen, tauen'),
        row([k('1'), ' ', k('2'), ' ', k('3'), ' Mausrad'], 'Werkzeug wechseln'),
        row([k('Esc'), ' ', k('R'), ' ', k('M')], 'Pause, neu starten, Ton')),
      h('dl', { class: 'mf-finger' },
        row('Ein Finger', 'führt den Mond (er schwebt darüber) und wirkt'),
        row('Zweiter Finger', 'Gegenaktion'),
        row('Umkehr-Knopf', 'vertauscht, was der erste Finger tut'),
        row('Werkzeugleiste', 'Werkzeug wechseln')));
  }

  function showPause() {
    const resume = button('Weiter', { iconName: 'play', kind: 'mf-primary', onClick: leave('onResume') });
    openOverlay('pause', card('pause', 'Pause',
      h('h2', {}, 'Pause'),
      currentLevel?.name && h('p', { class: 'mf-tagline' }, currentLevel.name),
      h('div', { class: 'mf-pause-grid' },
        h('div', { class: 'mf-stack' },
          resume,
          button('Neu starten', { iconName: 'restart', onClick: leave('onRestart') }),
          button('Welten', { iconName: 'worlds', onClick: leave('onLevels') }),
          button('Hauptmenü', { iconName: 'home', onClick: leave('onMenu') }),
          muteButton('', true)),
        h('div', { class: 'mf-side' },
          currentLevel?.hint && h('p', { class: 'mf-hint' }, h('b', {}, 'Tipp: '), currentLevel.hint),
          controlsHelp()))), resume);
  }

  function showWin(result = {}) {
    const stars = Math.max(0, Math.min(3, result.stars || 0));
    const shards = result.shards ?? { found: 0, total: 0 };
    const last = !result.hasNext;
    const next = result.hasNext
      ? button('Nächste Welt', { iconName: 'next', kind: 'mf-primary mf-big', onClick: leave('onNext') })
      : button('Zu den Welten', { iconName: 'worlds', kind: 'mf-primary mf-big', onClick: leave('onLevels') });
    const stat = (label, value, note) => h('div', {}, h('dt', {}, label), h('dd', {}, value), note && h('small', {}, note));
    openOverlay('win', card('win', 'Welt gerettet',
      moonArt('happy'),
      h('h2', {}, last ? 'Das All ist gerettet!' : 'Welt gerettet!'),
      h('p', { class: 'mf-tagline' }, result.level?.name ?? currentLevel?.name ?? ''),
      h('div', {
        class: 'mf-win-stars', role: 'img', 'aria-label': `${stars} von 3 Sternen`,
        html: [0, 1, 2].map((i) => ICONS.star.replace('mf-star', i < stars ? 'mf-star on' : 'mf-star')).join(''),
      }),
      h('dl', { class: 'mf-stats' },
        stat('Zeit', formatTime(result.time), result.par > 0 && `Richtzeit ${formatTime(result.par)}`),
        shards.total > 0 && stat('Sternsplitter', `${shards.found}/${shards.total}`,
          shards.found >= shards.total ? 'alle gefunden' : 'noch welche versteckt')),
      h('div', { class: 'mf-row' },
        next,
        button('Noch einmal', { iconName: 'restart', onClick: leave('onRestart') }),
        !last && button('Welten', { iconName: 'worlds', onClick: leave('onLevels') }))), next);
  }

  function showLose(reason) {
    const retry = button('Noch einmal', { iconName: 'restart', kind: 'mf-primary mf-big', onClick: leave('onRestart') });
    openOverlay('lose', card('lose', 'Nicht geschafft',
      moonArt('sad'),
      h('h2', {}, 'Oje …'),
      h('p', { class: 'mf-reason' }, reason || 'Diese Welt braucht noch einen Versuch.'),
      currentLevel?.hint && h('p', { class: 'mf-hint' }, h('b', {}, 'Tipp: '), currentLevel.hint),
      h('div', { class: 'mf-row' },
        retry,
        button('Welten', { iconName: 'worlds', onClick: leave('onLevels') }))), retry);
  }

  // ---------- Meldungen ----------

  function toast(text, duration = 2400) {
    if (!text) return;
    const same = [...toasts.children].find((el) => el.textContent === text);
    same?.remove();
    const el = h('div', { class: 'mf-toast' }, text);
    toasts.append(el);
    while (toasts.children.length > 2) toasts.firstChild.remove();
    setTimeout(() => el.classList.add('mf-gone'), duration);
    setTimeout(() => el.remove(), duration + 500);
  }

  function setMuted(value) {
    muted = !!value;
    root.querySelectorAll('.mf-mute').forEach(paintMute);
  }

  return {
    showLoading,
    showTitle,
    showLevels,
    showIntro,
    showHUD,
    updateHUD,
    showPause,
    showWin,
    showLose,
    hide: closeOverlay,
    toast,
    setMuted,
  };
}
