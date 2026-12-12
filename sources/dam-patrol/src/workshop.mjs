import { types, price, stats, specs, describe } from './engineering.mjs';
import { ico, sprite } from './icons.mjs';

// Each path gets its own stamp, also shown on the tower's completed upgrade.
const metal = '#ffd75a',
  ice = '#9cfaff',
  light = '#fff5cb';
const path = (d, fill = 'none', stroke = '#3e241e', w = 3) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
const dot = (x, y, r, fill, stroke = '#45271b') =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="3"/>`;
const svg = (art) =>
  `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">${art}</svg>`;
const snow = Array.from(
  { length: 6 },
  (_, index) =>
    `<g transform="rotate(${index * 60} 32 32)">${path('M32 32V7 M22 13L32 21 42 13', 'none', '#e7ffff', 5)}</g>`,
).join('');
const marks = {
  pressure:
    dot(32, 32, 25, metal) +
    dot(32, 32, 18, light) +
    path('M17 33Q17 22 26 19 M32 17Q45 18 47 31', 'none', '#27b8b1', 5) +
    path('M35 32L47 16 28 27 26 36 34 36Z', '#ff6640') +
    dot(31, 33, 5, '#513722'),
  screen:
    path('M27 13H40Q54 13 54 28V55H36V33Q36 30 32 30H27Z', '#49d9dd') +
    path('M31 18H42Q48 18 49 24', 'none', ice, 4) +
    path('M24 8H34V36H24Z M32 44H58V53H32Z', metal) +
    path('M5 22H17 M8 11L17 15 M8 33L17 29', 'none', light, 4),
  glacier:
    path('M8 48L4 25 21 34 31 5 44 31 58 22 55 46 33 58Z', '#67c7ff', '#163465') +
    path('M21 34L31 5 44 31 33 58Z', '#43edff', '#163465') +
    path('M31 7L31 40 22 34Z M8 30L22 38 14 43Z M55 28L46 36 48 45Z', '#f0ffff', 'none'),
  rime: snow + dot(32, 32, 7, '#68eaff', '#e9ffff'),
  jets:
    path('M8 51Q2 36 22 10Q18 20 25 23Q36 18 36 5Q64 27 41 50L26 59Z', '#ff6421') +
    path('M14 49L28 34 29 42 47 25Q44 55 26 55Z', metal, 'none') +
    path('M37 56Q48 39 59 34Q57 54 37 56Z', light),
  geyser:
    path('M17 55Q22 45 8 32L25 37 19 14 33 29 48 7 44 33 59 23Q43 48 45 55Z', '#ff932b') +
    path('M24 54L19 43 29 46 32 33 37 44 46 39 38 54Z', light, 'none') +
    path('M8 55H55', 'none', metal, 5) +
    dot(9, 18, 5, light) +
    dot(32, 9, 4, metal),
  orchard:
    path('M31 27L34 7 M32 20Q16 22 12 9Q29 5 32 20Z', '#aff35b') +
    path('M32 23Q54 13 55 34Q52 59 33 54Q14 61 10 34Q11 16 32 23Z', '#ff7740') +
    path('M17 35Q17 28 24 28', 'none', light, 5) +
    dot(47, 11, 6, metal),
  willow:
    path('M15 54Q20 36 39 14 M23 38Q33 41 45 34', 'none', '#fff4ba', 5) +
    path(
      'M29 30Q8 31 12 11Q28 12 29 30Z M30 29Q27 7 51 6Q52 29 30 29Z M37 36Q52 23 58 44Q46 51 37 36Z',
      '#b7ed55',
    ) +
    path('M22 44Q15 35 6 46Q10 55 22 44Z', '#69c344'),
  flywheel:
    dot(32, 32, 25, metal) +
    dot(32, 32, 17, '#915328') +
    path('M35 3L13 36H28L24 61 52 24H36L42 3Z', light) +
    path('M32 24L24 31H32L30 44 41 29H32Z', '#ffd843', 'none'),
  grid:
    path('M31 14L12 45 52 45Z M31 14L31 45', 'none', light, 5) +
    dot(31, 14, 9, metal) +
    dot(12, 45, 9, '#71f8ff') +
    dot(52, 45, 9, '#71f8ff') +
    dot(31, 45, 6, metal),
  silo:
    path('M12 17Q32 0 52 17V51Q33 62 12 51Z', '#d58d3f') +
    path('M22 13V50 M39 13V53', 'none', '#63391d', 3) +
    path('M9 17H55V25H9Z M9 41H55V49H9Z', metal) +
    path('M32 23Q17 40 32 42Q46 41 32 23Z', '#60ecfe'),
  aquifer:
    path('M32 4Q10 29 19 38Q33 49 45 36Q52 28 32 4Z', '#62edff') +
    path('M29 21L24 29 M5 43Q14 38 22 43T40 43T59 43 M6 54Q14 49 22 54T40 54T58 54', 'none', '#f0ffff', 5),
};
const star = svg(
  path('M32 3L41 21 61 24 46 39 50 59 32 50 14 59 18 39 3 24 23 21Z', 'currentColor', '#572f17', 4) +
    path('M32 9L32 32 11 26 25 25Z', '#fff2ab', 'none'),
);
const targets = [
  ['front', 'Near dam', 'Prioritize the water closest to the dam'],
  ['deep', 'Deepest', 'Prioritize the deepest pool'],
  ['upper', 'Upper', 'Prefer the upper fork when it has water'],
  ['lower', 'Lower', 'Prefer the lower fork when it has water'],
];
const stamp = (id) => `<span class="wk-stamp">${svg(marks[id] || marks.pressure)}</span>`;
const coins = (count) => `<span class="wk-coins">${ico('coin')}${count}</span>`;
const canTarget = (kind) => kind !== 'mill' && kind !== 'frost';
const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
const views = new WeakMap();

// Stats describe the tower before map-wide modifiers. Keep compared paths
// on the same basis as the current level and show shared penalties separately.
const readout = (t, values = t) =>
  (t.efficiency < 1 || t.penalty < 1 || t.boost > 0.005 ? 'Base ' : '') + values.readout;

function liveDetails(t) {
  const live = describe(t);
  if (!(t.efficiency < 1)) return live;
  const reason =
    t.kind === 'pump'
      ? 'More than two pumps share a discharge pipe, reducing suction for each pump.'
      : 'More than two groves share the soil, reducing storage, intake and drainage.';
  return live.replace(
    /Crowding [^·\s]+/,
    (text) => `<span class="wk-warning" title="${reason}">${text}</span>`,
  );
}

function priorityRow(t) {
  if (!canTarget(t.kind)) return '';
  const current = t.priority ?? (['boiler', 'cistern'].includes(t.kind) ? 'deep' : 'front');
  return `<div class="wk-target" role="group" aria-label="Target priority">
    <strong>Target</strong>
    ${targets
      .map(
        ([value, name, tip]) =>
          `<button data-priority="${value}" aria-pressed="${current === value}" title="${tip}">${name}</button>`,
      )
      .join('')}
  </div>`;
}

function pathDetails(kind, choice, values) {
  // The leaf perk doubles each grove path's coin limit.
  return kind === 'grove'
    ? choice.desc.replace(/\d+ (?:base )?coins per wave/, values.goldLimit + ' coins per wave')
    : choice.desc;
}

function pathChoices(t, options, bonuses) {
  return `<div class="wk-ribbon">Choose a path<span class="wk-delta"></span></div>
    <div class="wk-choices" role="group" aria-label="Level two upgrade paths">
      ${options
        .map((opt, index) => {
          const values = stats(t.kind, 2, bonuses, opt.id);
          return `
        <button class="wk-route" data-choice="${index}" aria-controls="wk-preview">
          <span class="wk-name">${stamp(opt.id)}${opt.name}</span>
          <span class="wk-copy">${pathDetails(t.kind, opt, values)}</span>
          <span class="wk-number">${readout(t, values)}</span>
          ${ico('tick', 'wk-check')}
        </button>`;
        })
        .join('')}
    </div>`;
}

function currentPath(t, choice) {
  return `<div class="wk-owned">${stamp(choice.id)}
    <div><strong>${choice.name}</strong><div class="wk-copy">${pathDetails(t.kind, choice, t)}</div></div>
  </div>`;
}

function capstone(t, choice, bonuses) {
  const maxed = t.level === 3;
  const rate = t.level === 2 ? readout(t, stats(t.kind, 3, bonuses, choice.id)) : '';
  return `<span class="wk-seal">${star}</span>
    <div class="wk-captext">
      <div class="wk-captitle"><span>${maxed ? 'Mastered' : 'Level 3'}</span>${choice.capName}
        ${t.level === 2 ? '<small class="wk-delta"></small>' : ''}
      </div>
      <div class="wk-copy">${choice.capDesc}</div>
      ${rate ? `<div class="wk-number">${rate}</div>` : ''}
    </div>`;
}

// Return a layout callback that can be reused after viewport changes. The
// overlay floats beside the sprite, staying between the HUD and the build bar.
function positioner(panel, stage, t, unit) {
  return function position() {
    if (panel.hidden) return;
    const rect = stage.getBoundingClientRect();
    const scale = rect.width / 1672;
    const x = rect.left + t.x * scale;
    const y = rect.top + (t.y - 42) * scale;
    const safeTop = (document.getElementById('hud')?.getBoundingClientRect().bottom || 0) + 10;
    const safeBottom = (document.getElementById('dock')?.getBoundingClientRect().top || innerHeight) - 16;
    const room = safeBottom - safeTop;
    const u = parseFloat(getComputedStyle(document.documentElement).fontSize) || unit;
    const base = clamp(u * 18.5, 13, 23);
    const edge = 9;
    const maxH = innerHeight - edge * 2 - 7;
    // Keep controls legible on phones even when the dock takes two rows.
    panel.style.fontSize = base + 'px';
    panel.style.maxHeight = maxH + 'px';
    if (panel.offsetHeight > room && base > 13) {
      panel.style.fontSize = Math.max(13, (base * room) / panel.offsetHeight - 0.1) + 'px';
    }
    const w = panel.offsetWidth;
    const h = panel.offsetHeight;
    const minY = Math.max(edge, Math.min(safeTop, innerHeight - h - edge - 7));
    const maxY = Math.max(minY, safeBottom - h);
    const right = x <= innerWidth * 0.5;
    const gap = 96 * scale;
    let left = right ? x + gap : x - gap - w;
    let top = y - h * 0.45;
    const beside = left >= edge && left + w <= innerWidth - edge;
    if (!beside) {
      left = x - w / 2;
      top = y < (minY + maxY + h) / 2 ? y + gap : y - gap - h;
    }
    top = clamp(top, minY, maxY);
    left = Math.round(clamp(left, edge, innerWidth - w - edge));
    top = Math.round(top);
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
    panel.style.setProperty('--wk-pointer', clamp(y - top, 36, h - 36) + 'px');
    panel.dataset.pointer = beside ? (right ? 'left' : 'right') : '';
    // The white map ring shows the current reach. Preview the selected
    // path's radius in gold, even before the player can afford it.
    const next = views.get(panel).nextRange;
    if (next) {
      const r = next * scale;
      const yc = rect.top + t.y * scale;
      panel.style.setProperty('--wk-ring-x', x - left - (panel.clientLeft || 0) + 'px');
      panel.style.setProperty('--wk-ring-y', yc - top - (panel.clientTop || 0) + 'px');
      panel.style.setProperty('--wk-diameter', 2 * r + 'px');
      panel.style.setProperty(
        '--wk-clip',
        'inset(' +
          Math.max(0, safeTop - yc + r) +
          'px -4px ' +
          Math.max(0, yc + r - safeBottom) +
          'px -4px)',
      );
    }
  };
}

export function openWorkshop({ panel, g, id, unit, stage, onUpgrade, onSell, onPriority, onClose }) {
  const t = g.towers[id];
  const options = specs[t.kind];
  const old = views.get(panel);
  const same = old?.tower === t;
  const branching = t.level === 1;
  const choice = options.find((o) => o.id === t.spec) || (same && old.choice) || options[0];
  const view = { tower: t, choice, nextRange: 0 };
  views.set(panel, view);
  const cost = t.level < 3 ? price(t.kind, t.level) : 0;
  const shortage = Math.max(0, cost - g.coins);
  const live = liveDetails(t);
  const total = canTarget(t.kind)
    ? `<span class="wk-tally">${ico('wave')}${Math.floor(t.total || 0)} stopped</span>`
    : '';
  const stars = Array.from(
    { length: 3 },
    (_, i) => `<i class="${i < t.level ? 'earned' : ''}">${star}</i>`,
  ).join('');
  const buy =
    t.level === 3
      ? '<button class="wk-buy lime" data-done>Done</button>'
      : `<button class="wk-buy lime" data-upgrade ${shortage ? 'disabled' : ''}>
        ${shortage ? 'Need ' + shortage + ' more' : t.level === 2 ? 'Master' : 'Upgrade'}
          ${coins(cost)}
      </button>`;
  panel.hidden = false;
  panel.classList.add('dp-workshop');
  panel.setAttribute('aria-label', types[t.kind].name + ' workshop');
  panel.style.setProperty('--wk-tint', types[t.kind].color);
  panel.innerHTML = `
    ${t.level < 3 ? '<span aria-hidden="true" class="wk-ring"></span>' : ''}
    <div class="wk-frame">
      <div class="wk-head">
        <span class="wk-portrait">${sprite(t.kind)}</span>
        <div class="wk-heading">
          <div class="wk-label">${types[t.kind].name}
            <span class="wk-rank" aria-label="Level ${t.level} of 3">${stars}</span>
          </div>
          <span class="wk-rate">${readout(t)}</span>
        </div>
        ${g.mode === 'running' ? '<span class="wk-paused">Paused</span>' : ''}
        <button class="wk-close wood" aria-label="Close workshop" data-close>${ico('close')}</button>
      </div>
      <div class="wk-main">
        ${live || total ? `<div class="wk-status"><span>${live || ''}</span>${total}</div>` : ''}
        ${priorityRow(t)}
        ${branching ? pathChoices(t, options, g.bonuses) : currentPath(t, choice)}
        <div class="wk-cap" id="wk-preview" aria-live="polite"></div>
      </div>
      <div class="wk-actions">
        <button class="wk-sell red" data-sell>Sell ${coins(Math.floor(t.spent * 0.8))}</button>
        ${buy}
      </div>
    </div>`;
  const position = positioner(panel, stage, t, unit);
  const buttons = panel.querySelectorAll('button');
  const choices = panel.querySelectorAll('[data-choice]');
  const upgrade = panel.querySelector('[data-upgrade]');
  const preview = panel.querySelector('#wk-preview');
  function select(index) {
    view.choice = options[index];
    choices.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
    preview.innerHTML = capstone(t, view.choice, g.bonuses);
    if (upgrade) {
      view.nextRange = stats(t.kind, t.level + 1, g.bonuses, view.choice.id).range;
      const gain = Math.round((view.nextRange / t.range - 1) * 100);
      const badge = panel.querySelector('.wk-delta');
      badge.textContent = 'Range ' + (gain >= 0 ? '+' : '') + gain + '%';
      badge.title = 'The gold ring includes level and path bonuses';
      const what = branching ? view.choice.name : view.choice.capName;
      upgrade.setAttribute(
        'aria-label',
        'Upgrade to ' + what + ' for ' + cost + ' coins' + (shortage ? ', need ' + shortage + ' more' : ''),
      );
    }
    position();
  }
  buttons.forEach((button) => {
    button.addEventListener('keydown', (event) => {
      if (event.key === ' ' || event.key === 'Enter') event.stopPropagation();
    });
    button.addEventListener('click', (event) => {
      event.preventDefault();
      const data = button.dataset;
      if (data.choice !== undefined) select(Number(data.choice));
      else if (data.priority !== undefined) {
        if (data.priority !== t.priority) {
          onPriority(data.priority);
          if (!event.detail)
            panel.querySelector(`[data-priority="${data.priority}"]`)?.focus({ preventScroll: true });
        }
      } else if (data.upgrade !== undefined) {
        if (t.level < 3 && g.coins >= price(t.kind, t.level)) onUpgrade(view.choice.id);
      } else if (data.sell !== undefined) onSell();
      else onClose();
    });
  });
  select(options.indexOf(choice));
  if (document.activeElement?.classList.contains('spot')) {
    (choices[0] || panel.querySelector('[data-close]')).focus({ preventScroll: true });
  }
  return position;
}
