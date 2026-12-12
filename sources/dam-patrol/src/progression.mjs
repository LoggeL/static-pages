import { tracks, research, stars, reachable, mapCost, wins, challenge } from './unlocks.mjs';
import { maps, CAMPAIGN_LENGTH, forecast } from './river.mjs';
import { atlas, ico, sprite } from './icons.mjs';

const art = (name) => (atlas[name] ? sprite(name) : ico(name));
const buttonClose =
  '<button aria-label="Close dialog" id="dialog-close" class="wood roundbtn dismiss">' +
  ico('close') +
  '</button>';
const heading = (icon, title, detail) =>
  buttonClose +
  '<header class="book-head">' +
  sprite(icon) +
  '<h2 id="modalTitle">' +
  title +
  '</h2>' +
  detail +
  '</header>';
const pocket = (n) => '<span class="star-price">' + sprite('star') + n + '</span>';

export function openPaths({ dialog, g, profile, focus, onClose, onLearn }) {
  let selected =
    research[focus] ||
    Object.values(research).find(
      (n) => !g.has(n.id) && reachable(profile, n) && stars(profile) >= n.cost,
    ) ||
    Object.values(research).find((n) => !g.has(n.id) && reachable(profile, n)) ||
    research.mill;
  dialog.className = 'panel book paths-book';
  const display = (after = false) => {
    const balance = stars(profile);
    const node = ([id]) => {
      const n = research[id],
        owned = g.has(id),
        ready = reachable(profile, n);
      return `<button data-node="${id}" class="talent ${owned ? 'owned' : ready ? 'ready' : 'locked'}" aria-label="${n.name}, ${owned ? 'unlocked' : n.cost + ' stars'}" aria-pressed="${selected.id === id}">
        <span class="medal">${art(n.icon)}</span>
        <span class="talent-name">${n.name}</span>
        ${owned ? '<span class="oak-check">' + ico('tick') + '</span>' : (ready ? '' : ico('lock')) + pocket(n.cost)}
      </button>`;
    };
    const lane = ({ name, color, nodes }) => {
      const found = nodes.map(([id]) => g.has(id));
      return `<div class="talent-lane" style="--path:${color}">
        <div class="track-name">${name}<small>${found.filter(Boolean).length} / 4</small></div>
        <div class="tree">
          <svg class="bridges" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
            <path d="M170 50 H312 V25 H499 M312 50 V75 H499 M500 25 H688 V50 H830 M500 75 H688 V50"/>
            ${found[0] ? '<path class="lit" d="M170 50 H312 V25 H499 M312 50 V75 H499"/>' : ''}
            ${found[1] ? '<path class="lit" d="M500 25 H688 V50 H830"/>' : ''}
            ${found[2] ? '<path class="lit" d="M500 75 H688 V50 H830"/>' : ''}
          </svg>
          ${nodes.map(node).join('')}
        </div></div>`;
    };
    const n = selected,
      owned = g.has(n.id),
      ready = reachable(profile, n);
    const needs = n.needs.map((k) => research[k].name).join(' or ');
    const canBuy = !owned && ready && balance >= n.cost && g.mode === 'build' && !g.practice;
    const hint = g.practice
      ? 'Every path is active in the sandbox.'
      : g.mode !== 'build'
        ? 'Unlock between waves.'
        : owned
          ? 'Permanent on every map.'
          : !ready
            ? 'Requires ' + needs + '.'
            : balance < n.cost
              ? 'Earn ' + (n.cost - balance) + ' more ' + (n.cost - balance === 1 ? 'star' : 'stars') + '.'
              : 'Permanent on every map.';
    const help = g.practice
      ? 'Try every upgrade here. Campaign stars and unlocks stay separate.'
      : 'Earn a star for each first clear and each bonus goal. Either middle branch leads to the final skill.';
    dialog.innerHTML =
      heading('hammer', 'Unlock paths', pocket(g.practice ? '∞' : balance)) +
      '<div class="book-help">' +
      help +
      '</div>' +
      '<div class="lanes">' +
      tracks.map(lane).join('') +
      '</div>' +
      `<div class="book-detail ${after ? 'just-earned' : ''}" aria-live="polite">
        <span class="book-illustration">${art(n.icon)}</span>
        <div class="book-copy"><span>${n.name} <small>${hint}</small></span><p>${n.desc}</p></div>
        ${owned ? '<button class="btn lime" data-return>' + ico('tick') + ' Done</button>' : `<button data-learn class="btn lime" ${canBuy ? '' : 'disabled'}>${canBuy ? 'Unlock' : ico('lock') + ' Locked'} ${pocket(n.cost)}</button>`}
      </div>`;
    dialog.querySelector('#dialog-close').onclick = onClose;
    dialog.querySelector('[data-return]')?.addEventListener('click', onClose);
    for (const btn of dialog.querySelectorAll('[data-node]'))
      btn.onclick = (e) => {
        selected = research[btn.dataset.node];
        display();
        if (!e.detail) dialog.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
      };
    dialog.querySelector('[data-learn]')?.addEventListener('click', () => {
      if (canBuy && onLearn(n.id)) {
        display(true);
        dialog.querySelector('[data-return]').focus({ preventScroll: true });
      }
    });
  };
  display();
}
export function openMaps({ dialog, g, profile, onClose, checkpointFor, archiveFor, onReplay, onTravel }) {
  const done = wins(profile),
    regions = Object.values(maps);
  let mode = g.practice ? 'sandbox' : g.difficulty,
    selected = g.mapId,
    number = Math.min(CAMPAIGN_LENGTH, g.wave);
  dialog.className = 'panel book maps-book';
  const activeMode = g.practice ? 'sandbox' : g.difficulty;
  const pickWave = (id, mode) => Math.min(CAMPAIGN_LENGTH, checkpointFor(id + ':' + mode)?.wave || 1);
  function paint() {
    const sandbox = mode === 'sandbox',
      current = selected === g.mapId && activeMode === mode && !sandbox && !g.replay;
    const allowed = sandbox || done >= mapCost[selected];
    const rec = profile.records[selected + ':' + mode];
    const slot = checkpointFor(selected + ':' + mode);
    const modeTab = (id, label) =>
      `<button data-mode="${id}" aria-pressed="${id === mode}">${label}</button>`;
    const card = ({ id, name, label }) => {
      const locked = !sandbox && mapCost[id] > done,
        best = profile.records[id + ':' + mode]?.best || 0;
      const progress = sandbox
        ? 'All waves'
        : locked
          ? ico('lock') + ' ' + done + ' / ' + mapCost[id] + ' clears'
          : best >= 12
            ? ico('flag') + ' Cleared · ' + best
            : best
              ? best + ' / 12 cleared'
              : 'Ready';
      return `<button data-map="${id}" class="region ${locked ? 'unopened' : ''}" aria-pressed="${id === selected}">
        <span class="region-view" style="background-image:var(--${id})"><span>${progress}</span></span>
        <span class="region-title">${name}</span><small>${label}</small>
      </button>`;
    };
    const info = sandbox
      ? 'Pick any wave. Try all upgrades with 5,000 coins. Sandbox runs never change your saves.'
      : (mode === 'expert' ? '15% more water and 5% faster currents. ' : '') +
        'Each map and difficulty has its own save. First clears open new maps.';
    const replay = !sandbox && allowed && archiveFor(selected + ':' + mode, number);
    const f = forecast(number, selected, mode);
    const trail = Array.from({ length: CAMPAIGN_LENGTH }, (_, i) => {
      const award = (rec?.objectives || 0) & (1 << i);
      const clear = (rec?.best || 0) > i;
      return `<button data-wave="${i + 1}" class="wave-step ${clear ? 'cleared' : ''}" aria-pressed="${i + 1 === number}" aria-label="Wave ${i + 1}${award ? ', star earned' : clear ? ', cleared' : ''}">${i + 1}${award ? sprite('star') : ''}</button>`;
    }).join('');
    const action = sandbox
      ? 'Try wave ' + number
      : current
        ? 'Resume'
        : !allowed
          ? ico('lock') + ' Locked'
          : slot
            ? 'Resume wave ' + slot.wave
            : 'Start map';
    const note = !allowed
      ? 'Clear ' +
        (mapCost[selected] - done) +
        ' more distinct ' +
        (mapCost[selected] - done === 1 ? 'wave' : 'waves') +
        ' to unlock this map.'
      : maps[selected].note;
    const tip =
      g.mode === 'running' && !g.practice
        ? 'Switching runs will restart this wave when you return.'
        : replay
          ? 'Replay this wave for practice or a missing star. Your campaign stays saved.'
          : sandbox
            ? 'Select your starting wave'
            : 'Inspect a wave or replay a clear · ' +
              ((rec?.objectives || 0).toString(2).split('1').length - 1) +
              ' / 12 bonus stars';
    dialog.innerHTML =
      heading(
        'map',
        'River maps',
        '<div class="map-tabs">' +
          modeTab('normal', 'Campaign') +
          modeTab('expert', 'Expert') +
          modeTab('sandbox', 'Sandbox') +
          '</div>',
      ) +
      '<div class="book-help">' +
      info +
      '</div><div class="regions">' +
      regions.map(card).join('') +
      '</div>' +
      '<div class="region-about">' +
      note +
      '</div>' +
      `<div class="trail-help">${tip}</div><div class="river-trail">${trail}</div>
       <div class="book-detail">
       <span class="book-illustration">${ico('wave')}</span>
       <div class="book-copy"><span>${f.name} <small>${Math.round(f.volume)} water · ${f.hazardName}</small></span>
       <p>${challenge(number).desc}</p></div>
       <div class="map-actions">${replay ? `<button class="btn blue" data-replay>Replay wave ${number}</button>` : ''}<button class="btn lime" data-go ${allowed ? '' : 'disabled'}>${action}</button></div></div>`;
    dialog.querySelector('#dialog-close').onclick = onClose;
    const bind = (attr, select) => {
      for (const b of dialog.querySelectorAll('[data-' + attr + ']'))
        b.onclick = (e) => {
          select(b.dataset[attr]);
          paint();
          if (!e.detail)
            dialog.querySelector('[data-' + attr + '][aria-pressed=true]')?.focus({ preventScroll: true });
        };
    };
    bind('map', (id) => {
      selected = id;
      if (!sandbox) number = pickWave(id, mode);
    });
    bind('mode', (id) => {
      mode = id;
      if (id !== 'sandbox') number = pickWave(selected, id);
    });
    bind('wave', (i) => (number = Number(i)));
    dialog
      .querySelector('[data-replay]')
      ?.addEventListener('click', () => onReplay(selected + ':' + mode, number));
    dialog.querySelector('[data-go]').onclick = () => {
      if (current) return onClose();
      if (allowed) onTravel(selected, mode, number);
    };
  }
  paint();
}
