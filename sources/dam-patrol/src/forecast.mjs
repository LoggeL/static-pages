import { forecast } from './weather.mjs';
import { ico, sprite } from './icons.mjs';
import { specs, types } from './engineering.mjs';

const routes = ['Split', 'Upper', 'Lower'];
const sources = ['Inlet', 'Upper spring', 'Lower spring', 'Rain'];
const seconds = (n) => Number(n.toFixed(1)) + 's';
const amount = (n) => Math.round(n).toLocaleString('en-US');
const fraction = (n) => Number(n.toFixed(1));
const half = (n) => Math.round(n * 2) / 2;
const bounded = (n, min, max) => Math.min(max, Math.max(min, n));

function direction(i) {
  if (!i) return ico('fork');
  return `<svg class="ico" viewBox="0 0 64 64" aria-hidden="true">
    <path d="M7 32H20Q30 32 41 21L53 9M33 9H53V29" transform="${i === 2 ? 'translate(0 64) scale(1 -1)' : ''}"
      stroke="currentColor" fill="none" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

// Integrate the same rectangular pulses as the solver. At every boundary,
// split the chart into constant-rate intervals, including overlapping peaks.
function hydrograph(f) {
  const events = [
    ...f.pulses.map(([a, d, v]) => [a, d, v, 0]),
    ...f.springs,
    [0, f.duration, f.rain / f.duration, 3],
  ];
  const breaks = [...new Set(events.flatMap(([a, d]) => [a, a + d]))].sort((a, b) => a - b);
  const peakAt = [],
    volumes = [0, 0, 0, 0];
  const steps = breaks.slice(1).map((end, i) => {
    const start = breaks[i],
      rates = [0, 0, 0, 0];
    for (const [a, d, v, k] of events) {
      if (a <= start && a + d > start) rates[k] += v * f.scale;
    }
    let top = 0;
    const series = rates.map((rate, k) => {
      volumes[k] += rate * (end - start);
      top += rate;
      return top;
    });
    peakAt.push(top);
    return { start, end, series };
  });
  const peak = Math.max(...peakAt);
  const x = (t) => Math.round((1000 * t) / f.duration);
  const y = (r) => Math.round(100 - (94 * r) / peak);
  const layers = [],
    legend = [];
  for (const [k, label] of sources.entries()) {
    if (!volumes[k]) continue;
    // Layer each cumulative height behind the previous one so the series
    // stack without seams at shared boundaries.
    const path = steps.map(({ start, end, series }) => `L${x(start)} ${y(series[k])}H${x(end)}`).join('');
    layers.unshift(`<path class="fc-source-${k}" d="M0 100${path}V100Z"/>`);
    legend.push(`<span><i class="fc-source-${k}"></i>${label} ${amount(volumes[k])}</span>`);
  }
  const ridge = steps.map(({ start, end, series }) => `L${x(start)} ${y(series[3])}H${x(end)}`).join('');
  const marks = [0, 0.25, 0.5, 0.75, 1]
    .map((t) => `<span style="left:${100 * t}%">${seconds(f.duration * t)}</span>`)
    .join('');
  return {
    peak,
    legend: legend.join(''),
    graph: `<div class="fc-chart">
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" role="img"
        aria-label="Inflow for ${seconds(f.duration)}, peaking at ${fraction(peak)} water per second">
        <path class="fc-grid" d="M0 25H1000M0 50H1000M0 75H1000M250 0V100M500 0V100M750 0V100"/>
        ${layers.join('')}
        <path class="fc-ridge" d="M0 100${ridge}" vector-effect="non-scaling-stroke"/>
      </svg>
      <div class="fc-pins" aria-hidden="true"></div>
      <div class="fc-axis">${marks}</div>
    </div>`,
  };
}

function waveCard(f) {
  const chart = hydrograph(f);
  const velocity =
    f.current[1] !== 1 || f.current[2] !== 1
      ? `<div class="fc-current">Speed · Upper ${Math.round(f.current[1] * 100)}% · Lower ${Math.round(f.current[2] * 100)}%</div>`
      : '';
  return `<div class="fc-water">
    <div class="fc-stats">
      <strong>${ico('wave')}${f.name}</strong>
      <span>${amount(f.volume)} water · Peak ${fraction(chart.peak)}/s</span>
    </div>
    <div class="fc-hint">${f.hint}</div>
    ${chart.graph}
    <div class="fc-key"><div>${chart.legend}</div>${velocity}</div>
  </div>
  ${f.hazard ? `<div class="fc-advice"><strong>${f.hazardName}</strong> ${f.hazardHint}</div>` : ''}`;
}

function nextDetails(f) {
  const streamList = [
    ...f.pulses.map(([a, d, v]) => [a, d, v, 0]),
    ...f.springs,
    ...(f.rain ? [[0, f.duration, f.rain / f.duration, 3]] : []),
  ].sort((a, b) => a[0] - b[0]);
  const entries = streamList
    .map(
      ([start, duration, rate, source]) =>
        `<div><i class="fc-source-${source}"></i>
      <span>${sources[source]}</span>
      <span>${seconds(start)} to ${seconds(start + duration)}</span>
      <strong>${fraction(rate * f.scale)}/s</strong>
    </div>`,
    )
    .join('');
  return `<div class="fc-caption">Inflow schedule</div>
    <div class="fc-schedule">${entries}</div>
    <div class="fc-bottom"><span>Set this gate plan between waves.</span>
      <button type="button" class="btn wood" data-view="0">Back to current wave</button>
    </div>`;
}

function readOnly(g) {
  const pending = g.plan.filter((p) => p.time > g.time);
  return `<div class="fc-caption">Gate at ${seconds(g.time)}</div>
    <div class="fc-active">
      <strong>${direction(g.route)} ${routes[g.route]}</strong>
      ${pending.length ? pending.map((p) => `<span>${seconds(p.time)} · ${routes[p.route]}</span>`).join('') : 'No more switches'}
    </div>
    <div class="fc-bottom"><span>${amount(g.removed)} stopped · ${amount(g.water)} in the river</span>
      <button type="button" class="btn lime" data-close>Resume</button>
    </div>`;
}

function row(i, value, max) {
  const title = i ? `Switch ${i}` : 'Opening gate';
  const options = routes
    .map(
      (name, r) =>
        `<button type="button" aria-pressed="${value.route === r}" data-route="${r}" aria-label="${title}, ${name}">
      <span>${direction(r)}${name}</span>
      ${i === 0 ? '<small hidden></small>' : ''}
    </button>`,
    )
    .join('');
  const timing =
    i === 0
      ? '<div>Start<small>Switches run automatically.</small></div>'
      : `<span class="fc-number">${i}</span>
     <output for="fc-when-${i}">${seconds(value.time)}</output>
     <input type="range" id="fc-when-${i}" value="${value.time}" min=".5" max="${max}" step=".5"
       aria-label="${title} time" aria-valuetext="${seconds(value.time)} after the wave starts" />`;
  return `<div class="fc-move" data-row="${i}">
    <div class="fc-time">${timing}</div>
    <div class="fc-routing" role="group" aria-label="${title}">${options}</div>
    ${i ? `<button type="button" class="fc-remove" data-remove aria-label="Remove switch ${i}">${ico('close')}</button>` : ''}
  </div>`;
}

function breached(result, hp) {
  if (typeof result.breach === 'boolean') return result.breach;
  return Number.isFinite(result.after) ? result.after <= 0 : result.leak >= hp - 0.00001;
}

function estimate(result, hp) {
  const hit = result.leak,
    breach = breached(result, hp);
  const left = Math.max(1, Math.round(Number.isFinite(result.after) ? result.after : hp - hit));
  const resultText = breach
    ? `Breach · ${amount(hit)} leaked`
    : hit < 0.5
      ? `No leaks · ${left} HP`
      : `${amount(hit)} leaked · ${left} HP left`;
  return `<strong class="${breach ? 'fc-breach' : hit < 0.5 ? 'fc-safe' : ''}">${ico('heart')}${resultText}</strong>
    <small>Without powers · ${amount(result.stopped)} stopped in ${seconds(result.seconds)}</small>`;
}

// Only known tower types, upgrade names and finite values go into the report.
// The challenge title from the save is inserted separately as plain text.
const value = (n) => (Number.isFinite(n) ? Math.max(0, n) : 0);
const count = (n, label) => amount(value(n)) + ' ' + label + (n === 1 ? '' : 's');
const support = (t) => t.kind === 'mill' || t.kind === 'frost';
const idle = (t) => !value(t.stopped) && !(support(t) && value(t.active));

function reportMap(g, rows) {
  if (!g.map?.channels || !g.pads) return '';
  const river = g.map.channels
    .map((path) => 'M' + path.map(([x, y]) => `${value(x)} ${value(y)}`).join('L'))
    .join('');
  const pads = g.pads
    .map(({ x, y }, id) => {
      const occupants = rows.filter((t) => t.id === id);
      if (!occupants.length) return `<circle cx="${value(x)}" cy="${value(y)}" r="20" fill="#ffffff52"/>`;
      const fill = occupants.every(idle) ? '#ff9774' : '#ffe488';
      return `<g transform="translate(${value(x)} ${value(y)})">
        <circle r="62" fill="${fill}" stroke="#102e33" stroke-width="10"/>
        <text y="25" text-anchor="middle">${id + 1}</text>
      </g>`;
    })
    .join('');
  return `<svg class="fc-map" viewBox="155 145 1380 670" role="img" aria-label="Tower positions by pad number">
    <path d="${river}" stroke="#53d8df" stroke-width="52" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    ${pads}
  </svg>`;
}

function towerResult(t, duration, total) {
  const stopped = value(t.stopped),
    active = value(t.active);
  const spec = specs[t.kind].find((s) => s.id === t.spec);
  const level = bounded(Math.floor(value(t.level)), 1, 3);
  const uptime = duration ? amount(100 * Math.min(1, active / duration)) + '% of wave' : '';
  const water = (stopped > 0 && stopped < 0.5 ? '&lt;1' : amount(stopped)) + ' stopped';
  const main = idle(t)
    ? 'Idle'
    : support(t)
      ? seconds(active) + (t.kind === 'mill' ? ' powered' : ' chilling')
      : water;
  let detail = '';
  if (support(t)) detail = stopped ? water : uptime;
  else if (t.kind === 'grove') detail = '+' + count(t.earned, 'coin');
  else if (total) detail = amount(100 * Math.min(1, stopped / total)) + '% of total';
  return `<div class="fc-tower${idle(t) ? ' fc-idle' : ''}">
    ${sprite(t.kind)}
    <div><strong>Pad ${t.id + 1} · ${types[t.kind].name}</strong>
      <small>Lv ${level}${spec ? ' · ' + spec.name : ''}${t.sold ? ' · Sold' : ''}</small>
    </div>
    <div><strong>${main}</strong><small>${idle(t) ? '' : detail}</small></div>
  </div>`;
}

function reportCard(g) {
  const { last } = g,
    { report } = last;
  const rows = (Array.isArray(report.rows) ? report.rows : [])
    .filter(
      (t) =>
        typeof t?.kind === 'string' &&
        Object.hasOwn(types, t.kind) &&
        Number.isSafeInteger(t.id) &&
        t.id >= 0 &&
        t.id < (g.pads?.length ?? 20),
    )
    .sort((a, b) => a.id - b.id);
  const duration = value(report.seconds),
    removed = value(last.removed),
    bonus = value(report.bonus);
  const interest = value(last.interest);
  let advice = 'Compare fixed gates to see how routing changes the next wave.';
  if (rows.some(support)) advice = 'Support time counts when a mill powers allies or frost chills water.';
  if (rows.some((t) => idle(t) && !t.sold))
    advice = 'Idle towers are marked in orange. Try steering water into their range.';
  if (rows.some((t) => t.kind === 'mill' && idle(t) && !t.sold))
    advice = 'An idle mill needs moving water and another tower in range.';
  return `<div class="fc-water fc-report">
      <div>
        <div class="fc-stats"><strong>${ico('wave')}Wave ${amount(value(last.wave))} · ${seconds(duration)}</strong></div>
        <div class="fc-balance">${amount(removed)} stopped · ${amount(value(last.leaked))} leaked</div>
        <div class="fc-hint">${amount(Math.max(0, removed - bonus))} by towers · ${amount(bonus)} by other effects</div>
        <div class="fc-hint">${ico('coin')} +${amount(value(last.reward))} reward${interest ? ' including ' + amount(interest) + ' interest' : ''}</div>
        <div class="fc-actions">
          <span>${ico('slap')} ${count(report.slaps, 'slap')}</span>
          <span>${ico('vortex')} ${count(report.casts, 'cast')}</span>
          <span>${ico('fork')} ${count(report.turns, 'turn')}</span>
        </div>
      </div>
      ${reportMap(g, rows)}
    </div>
    <div class="fc-tools">
      <div class="fc-caption">Tower performance</div>
      <div class="fc-advice fc-challenge"><span></span><em class="${last.goal ? 'fc-safe' : ''}">${last.goal ? 'Complete' : 'Missed'}</em></div>
    </div>
    <div class="fc-results">${rows.map((t) => towerResult(t, duration, removed)).join('') || 'No towers on this wave.'}</div>
    <div class="fc-bottom"><span>${advice}</span>
      <button type="button" class="btn wood" data-view="0">Back to planner</button>
    </div>`;
}

// Until Apply, even the starting direction exists only in this dialog.
// A prediction runs on a separate simulation supplied by the game. Cache
// identical routes for instant comparisons and wait for drag release.
export function openForecast({ dialog, g, predict, onApply, onClose }) {
  const build = g.mode === 'build',
    f = g.f;
  const max = Math.floor(f.duration * 2) / 2;
  const travel = g.paths?.[0]?.len / f.speed;
  let route = g.route,
    plan = g.plan.map(({ time, route }) => ({ time, route }));
  const history = g.last?.report && typeof g.last.report === 'object' && !Array.isArray(g.last.report);
  let view = 0,
    compare = false;
  const cache = new Map();
  function trial(start, moves) {
    const key = JSON.stringify([start, moves]);
    if (!cache.has(key))
      cache.set(
        key,
        predict(
          start,
          moves.map((p) => ({ ...p })),
        ),
      );
    return cache.get(key);
  }

  dialog.className = 'panel forecast-dialog';
  dialog.innerHTML = `<div class="fc-shell">
    <button type="button" id="dialog-close" class="wood roundbtn dismiss" aria-label="Close forecast" data-close>${ico('close')}</button>
    <div class="fc-head">
      <h2 id="modalTitle">${sprite('compass')}Gate planner</h2>
      <div class="fc-views${history ? ' fc-history' : ''}" role="group" aria-label="Forecast wave">
        ${history ? '<button type="button" data-view="2">Last wave</button>' : ''}
        <button type="button" data-view="0">Wave ${g.wave}</button>
        <button type="button" data-view="1">Next · ${g.wave + 1}</button>
      </div>
    </div>
    <div class="fc-body"></div>
  </div>`;
  const shell = dialog.querySelector('.fc-shell');
  const find = (sel) => shell.querySelector(sel);
  const all = (sel) => shell.querySelectorAll(sel);
  const body = find('.fc-body');
  function pins() {
    const elapsed =
      !build && g.time < f.duration
        ? `<span class="fc-now" style="left:${(100 * g.time) / f.duration}%"></span>`
        : '';
    find('.fc-pins').innerHTML =
      plan
        .map(
          (p, i) =>
            `<span class="fc-pin" style="left:${(100 * p.time) / f.duration}%"><i class="fc-number">${i + 1}</i></span>`,
        )
        .join('') + elapsed;
  }
  function updateTrial() {
    const result = trial(route, plan);
    find('.fc-outcome').innerHTML = estimate(result, g.hp);
    const goal = find('.fc-challenge em');
    if (goal) {
      goal.hidden = typeof result.goal !== 'boolean';
      goal.textContent = result.goal && !breached(result, g.hp) ? 'On track' : 'At risk';
      goal.classList.toggle('fc-safe', goal.textContent === 'On track');
    }
  }
  function comparisons() {
    find('[data-compare]').setAttribute('aria-pressed', String(compare));
    for (const el of all('[data-row="0"] [data-route]')) {
      const note = el.querySelector('small');
      note.hidden = !compare;
      if (compare) {
        const result = trial(+el.dataset.route, []);
        note.textContent = breached(result, g.hp)
          ? 'Breach · ' + amount(result.leak)
          : result.leak < 0.5
            ? 'No leaks'
            : amount(result.leak) + ' leaked';
      }
    }
    find('.fc-compare-note').hidden = !compare;
  }
  function refreshMoves() {
    find('.fc-moves').innerHTML = row(0, { route }, max) + plan.map((p, i) => row(i + 1, p, max)).join('');
    find('[data-add]').disabled = plan.length >= 2;
    pins();
    comparisons();
    updateTrial();
  }
  function render() {
    for (const tab of all('.fc-views button'))
      tab.setAttribute('aria-pressed', String(+tab.dataset.view === view));
    if (view === 2 && history) {
      body.innerHTML = reportCard(g);
      find('.fc-challenge span').textContent =
        typeof g.last.challenge === 'string' ? g.last.challenge : 'Objective';
      dialog.scrollTop = 0;
      return;
    }
    const next = view === 1;
    const wf = next ? forecast(g.wave + 1, g.mapId, g.difficulty) : f;
    const challenge =
      !next && g.challenge
        ? '<div class="fc-advice fc-challenge"><strong></strong><span></span><em hidden></em></div>'
        : '';
    body.innerHTML =
      waveCard(wf) +
      challenge +
      (next
        ? nextDetails(wf)
        : !build
          ? readOnly(g)
          : `<div class="fc-tools">
        <div class="fc-caption">Gate timing${travel ? `<small>Inlet to gate ≈ ${seconds(travel)}</small>` : ''}</div>
        <button type="button" data-compare>Compare fixed gates</button>
        <button type="button" class="blue" data-add>${ico('plus')}Add switch</button>
      </div>
      <div class="fc-compare-note" hidden>Start row shows leaks with the gate held in one position.</div>
      <div class="fc-moves"></div>
      <div class="fc-bottom">
        <div class="fc-outcome" aria-live="polite"></div>
        <button type="button" class="btn lime" data-save>${ico('tick')}Apply plan</button>
      </div>`);
    if (challenge) {
      find('.fc-challenge strong').textContent = g.challenge.name;
      find('.fc-challenge span').textContent = g.challenge.desc;
    }
    if (!next) {
      if (build) refreshMoves();
      else pins();
    }
    dialog.scrollTop = 0;
  }
  function addMove() {
    if (plan.length >= 2) return;
    // Prefer a gap between incoming surges. With one existing switch, use
    // the larger unscheduled interval so neither handle is pinned in place.
    const prev = plan[0]?.time ?? 0;
    const before = prev > max / 2;
    const start = before ? 0 : prev,
      end = before ? prev : max;
    const mid = half((start + end) / 2);
    const candidates = f.pulses.map(([a]) => half(a)).filter((t) => t > start + 1 && t < end - 1);
    candidates.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
    const time = bounded(candidates[0] ?? mid, start + 0.5, end - 0.5);
    const first = before || !plan.length;
    const lastRoute = first ? route : plan[0].route;
    const followRoute = before ? plan[0].route : -1;
    const target = [1, 2, 0].find((k) => k !== lastRoute && k !== followRoute);
    plan.splice(first ? 0 : 1, 0, { time, route: target });
    refreshMoves();
    find('#fc-when-' + (first ? 1 : 2)).focus({ preventScroll: true });
  }
  shell.addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button || button.disabled) return;
    const data = button.dataset;
    if ('close' in data) return onClose();
    if ('view' in data) {
      view = +data.view;
      render();
      if (!button.isConnected) find('.fc-views [aria-pressed="true"]').focus({ preventScroll: true });
      return;
    }
    if (!build || view) return;
    if ('save' in data)
      return onApply(
        route,
        plan.map((p) => ({ ...p })),
      );
    if ('compare' in data) {
      compare = !compare;
      comparisons();
      return;
    }
    if ('add' in data) return addMove();
    const move = button.closest('[data-row]');
    if (!move) return;
    const i = +move.dataset.row;
    if ('remove' in data) {
      plan.splice(i - 1, 1);
      refreshMoves();
      find('[data-add]').focus({ preventScroll: true });
    } else if ('route' in data) {
      if (i === 0) route = +data.route;
      else plan[i - 1].route = +data.route;
      for (const option of move.querySelectorAll('[data-route]')) {
        option.setAttribute('aria-pressed', String(option === button));
      }
      updateTrial();
    }
  });
  shell.addEventListener('input', (e) => {
    const input = e.target;
    if (!build || view || input.type !== 'range') return;
    const row = input.closest('[data-row]'),
      i = Number(row.dataset.row) - 1;
    const t = bounded(+input.value, (plan[i - 1]?.time ?? 0) + 0.5, (plan[i + 1]?.time ?? max + 0.5) - 0.5);
    input.value = String(t);
    if (t === plan[i].time) return;
    plan[i].time = t;
    input.setAttribute('aria-valuetext', seconds(t) + ' after the wave starts');
    row.querySelector('output').textContent = seconds(t);
    pins();
    const goal = find('.fc-challenge em');
    if (goal) goal.hidden = true;
    find('.fc-outcome').textContent = 'Release to forecast';
  });
  shell.addEventListener('pointerup', (e) => {
    if (build && !view && e.target.type === 'range') updateTrial();
  });
  shell.addEventListener('change', (e) => {
    if (build && !view && e.target.type === 'range') updateTrial();
  });
  render();
}
