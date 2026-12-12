'use strict';
const $ = (q) => document.querySelector(q);
const $$ = (q) => Array.from(document.querySelectorAll(q));
const rail = $('#rail'),
  hud = $('#hud'),
  stage = $('#stage'),
  dialog = $('#dialog'),
  field = $('#battle');
const esc = (str) =>
  String(str).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const ageIcon = {
  townIcon: ['stoneHut', 'bronzeHut', 'ironHut', 'townIcon'],
  gold: ['amber', 'amber', 'gold', 'gold'],
  iron: ['flint', 'bronzeBar', 'iron', 'iron'],
  food: ['berries', 'food', 'food', 'food'],
  bottle: ['shell', 'jar', 'jar', 'bottle'],
  helm: ['hideTent', 'bronzeHelm', 'ironHelm', 'helm'],
  swords: ['clubs', 'swords', 'swords', 'swords'],
  armor: ['hide', 'hide', 'armor', 'armor'],
  blade: ['stoneAxe', 'blade', 'blade', 'blade'],
  beer: ['fire', 'jar', 'beer', 'beer'],
  anvil: ['flint', 'bronzeBar', 'anvil', 'anvil'],
  tools: ['stoneAxe', 'tools', 'tools', 'tools'],
  crest: ['hide', 'crest', 'crest', 'crest'],
};
const artFor = (k) => ageIcon[k]?.[s.era] || k;
const pic = (k) => `<i aria-hidden="true" class="pic pic-${artFor(k)}"></i>`;
const icon = (k, size = 18) =>
  `<svg class="svg g-${k}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyphs[k] || ''}</svg>`;
const cmd = (action, label, cls = '', tip = '', off = false, extra = '') =>
  `<button type="button" class="${cls}" data-do="${action}" ${tip ? 'data-tip="' + esc(tip) + '" aria-label="' + esc(tip) + '"' : ''} ${off ? 'disabled' : ''} ${extra}>${label}</button>`;
const fmt = (v) => Math.floor(v).toLocaleString('de-DE');
const short = (v) =>
  v < 1e5 ? fmt(v) : v < 1e6 ? Math.floor(v / 1000) + ' T' : (v / 1e6).toFixed(1).replace('.', ',') + ' M';
const remaining = () => (s.job ? Math.max(0, Math.ceil((s.job.end - Date.now()) / 1000)) : 0);
const hairline = '<div class="filigree" aria-hidden="true"><i></i></div>';
const meter = (num, max, cls = '', txt = '') =>
  `<span class="meter ${cls}"><i style="width:${clamp((100 * num) / max, 0, 100)}%"></i>${txt ? '<b>' + txt + '</b>' : ''}</span>`;
const bundle = (r, price = false) =>
  `<span class="bundle">${Object.entries(r)
    .filter(([k, v]) => v)
    .map(
      ([k, v]) =>
        `<span class="${price && v > s.res[k] ? 'poor' : ''}" data-tip="${goods[k]}" aria-label="${v} ${goods[k]}">${k === 'xp' ? icon('star', 17) : pic(k)}${fmt(v)}${k === 'xp' ? ' EP' : ''}</span>`,
    )
    .join('')}</span>`;
const face = (i) => `<span class="face">${pic('face' + i)}</span>`;
const namePlace = (i) => places[i]?.name || 'Falkenwacht';
let mode = 'town',
  modal = '',
  detail = '',
  zoom = 1,
  panX = 0,
  panY = 0,
  drag = null,
  showResultData = null;
const nav = [
  ['town', 'townIcon', 'Siedlung'],
  ['world', 'map', 'Weltkarte'],
  ['roam', 'boot', 'Streifzug'],
  ['war', 'swords', 'Schlacht'],
  ['hero', 'helm', 'Held'],
  ['clan', 'crest', 'Stamm'],
  ['quests', 'scroll', 'Aufträge'],
];
const assets = [
  'alley',
  'amber',
  'anvil',
  'armor',
  'bag',
  'beer',
  'berries',
  'blade',
  'book',
  'boot',
  'bottle',
  'bronze',
  'bronzeBar',
  'bronzeHelm',
  'bronzeHut',
  'bronzeTall',
  'chest',
  'clubs',
  'crest',
  'crown',
  'face0',
  'face1',
  'face2',
  'face3',
  'face4',
  'face5',
  'face6',
  'face7',
  'face8',
  'field',
  'fire',
  'flag',
  'flint',
  'food',
  'forest',
  'gem',
  'gold',
  'helm',
  'hide',
  'hideTent',
  'iron',
  'ironHelm',
  'ironHut',
  'ironTall',
  'ironTown',
  'jar',
  'map',
  'mapTall',
  'market',
  'pendant',
  'portrait',
  'potion',
  'scroll',
  'sheet0',
  'sheet1',
  'sheet2',
  'sheet3',
  'shell',
  'shore',
  'stone',
  'stoneAxe',
  'stoneHut',
  'stoneTall',
  'swords',
  'tools',
  'town',
  'townIcon',
  'trail',
  'u00',
  'u01',
  'u02',
  'u10',
  'u11',
  'u12',
  'u20',
  'u21',
  'u22',
  'u30',
  'u31',
  'u32',
  'wild',
  'wood',
  'world',
];
function initArt() {
  const style = document.createElement('style');
  style.textContent =
    ':root{' +
    assets.map((k) => '--' + k + ':url("' + (window.packed?.[k] || 'art/' + k + '.webp') + '")').join(';') +
    '}' +
    assets.map((k) => '.pic-' + k + '{background-image:var(--' + k + ')}').join('');
  document.head.append(style);
}
function notify(text, art = 'scroll') {
  const n = document.createElement('div');
  n.className = 'notice';
  n.innerHTML = pic(art) + esc(text);
  const box = $('#toast');
  box.append(n);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => n.remove(), 3400);
}
let audio;
function chime(type = 'click') {
  if (!s.sound) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const t = audio.currentTime;
    const tones = {
      click: [430, 585],
      hit: [105, 64],
      reward: [392, 494, 587, 784],
      start: [220, 330, 440],
      error: [155, 105],
      cast: [392, 523, 659],
    }[type];
    tones.forEach((f, i) => {
      const at = t + i * (type === 'click' ? 0.04 : 0.095),
        osc = audio.createOscillator(),
        v = audio.createGain(),
        d = type === 'reward' ? 0.55 : type === 'click' ? 0.09 : 0.23;
      osc.type = type === 'hit' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, at);
      osc.frequency.exponentialRampToValueAtTime(f * (type === 'hit' ? 0.45 : 0.99), at + d);
      v.gain.setValueAtTime(0.001, at);
      v.gain.exponentialRampToValueAtTime(type === 'click' ? 0.045 : 0.088, at + 0.009);
      v.gain.exponentialRampToValueAtTime(0.001, at + d);
      osc.connect(v).connect(audio.destination);
      osc.start(at);
      osc.stop(at + d + 0.01);
    });
  } catch {}
}
function renderRail() {
  const active =
    {
      hunt: 'roam',
      street: 'roam',
      war: 'war',
      quests: 'quests',
      identity: 'hero',
      house: 'town',
      place: 'world',
    }[modal] || (nav.some(([k]) => k === modal) ? modal : mode);
  const quests = activeQuests(),
    ready = quests.filter((q) => q.val >= q.goal).length;
  rail.innerHTML = `<div class="brand"><div class="mark"><span></span>${pic('crown')}<span></span></div><div>Gassenkrone</div></div>
 <nav aria-label="Spielmenü">${nav
   .map(
     ([key, image, label], i) =>
       (i === 2 || i === 6 ? hairline : '') +
       cmd(
         'open:' + key,
         pic(image) +
           `<span>${label}</span>` +
           (key === 'quests' && quests.length
             ? `<b class="badge ${ready ? 'hot' : ''}">${ready || quests.length}</b>`
             : key === 'hero' && s.points > 0
               ? `<b class="badge hot">${s.points}</b>`
               : ''),
         'navlink ' + (key === active ? 'selected' : ''),
         '',
         false,
         `aria-label="${label}" ${key === active ? 'aria-current="page"' : ''}`,
       ),
   )
   .join('')}</nav>
 <div class="rail-foot">${cmd('open:chest', pic('chest') + `<span>Tagesschatz<small>${s.chest !== dayKey() ? 'Bereit zum Öffnen' : 'Morgen wieder'}</small></span>`, 'treasure ' + (s.chest !== dayKey() ? 'avail' : ''))}</div>`;
}
function renderHud() {
  const rate = production();
  rate.food -= cityUsePerHour();
  const bar = (ico, n, max, cls) =>
    `<span class="vital">${icon(ico, 14)}${meter(n, max, cls, fmt(n) + ' / ' + max)}</span>`;
  hud.innerHTML =
    cmd(
      'open:hero',
      `<span class="portrait">${face(s.portrait)}<b>${s.lvl}</b></span><span class="hero-meta"><strong>${esc(s.name)}${icon('chevron-down', 14)}</strong>
 ${bar('heart', s.hp, maxHp(), 'red')}
 ${bar('zap', s.energy, 100, 'green')}</span>`,
      'profile',
      'Held · Stufe ' + s.lvl + ' · ' + s.xp + ' / ' + nextLevel() + ' EP',
    ) +
    `<div class="resources">${resources.map((k) => cmd('open:storage', pic(k) + `<span><b>${short(s.res[k])}</b><small class="${k === 'gem' ? 'dim' : rate[k] < 0 ? 'rate-loss' : ''}">${k !== 'gem' ? netRateText(rate[k]) : 'Splitter'}</small></span>`, 'resource', goods[k] + ' · ' + fmt(s.res[k]) + (rate[k] ? ' · ' + netRateText(rate[k]) : ''))).join('')}</div>
 <div class="top-tools">${cmd('open:log', icon('mail', 21) + (s.read ? '' : '<i></i>'), 'tool mail', 'Nachrichten')}
 ${cmd('audio', icon(s.sound ? 'volume-2' : 'volume-x', 20), 'tool sound', s.sound ? 'Ton ausschalten' : 'Ton einschalten')}
 ${cmd('open:settings', icon('settings', 21), 'tool', 'Einstellungen')}</div>`;
}
function statsTitle() {
  const progress = eraProgress();
  return mode === 'town'
    ? `<div class="location"><h1><span>${esc(s.town)}</span>${cmd('open:rename', icon('pencil', 15), 'edit', 'Siedlung umbenennen')}</h1>
 <div class="city-vector">${cmd('open:era', pic('townIcon') + '<span>' + eras[s.era].name + '</span>' + icon('chevron-right', 14), 'age-label ' + (progress.ready ? 'advance-ready' : ''), progress.next)}${cityBadge()}<b></b>${cmd('house:barracks', icon('swords', 16) + ' ' + sum(s.army), '', 'Heer ausbilden')}</div></div>`
    : `<div class="location"><h1>Die Grenzmark</h1><div>${icon('flag', 17)} ${s.owned.length} / ${places.length} Gebiete</div></div>`;
}
function houseLabel(k, b) {
  const job = s.job?.id === k;
  return cmd(
    'house:' + k,
    `<span class="level">${s.lv[k]}</span><span>${b.name}</span>${job ? '<span class="work-badge">' + icon('hammer', 13) + ' <span data-count>' + remaining() + 's</span></span>' : canUpgrade(k) && canPay(costBuild(k)) && !s.job ? '<span class="up">' + icon('chevrons-up', 16) + '</span>' : ''}`,
    'nameplate ' + (job ? 'working' : ''),
    '',
    false,
    `style="left:${b.p[0]}%;top:${b.p[1]}%" aria-label="${b.name}, Stufe ${s.lv[k]}" data-house="${k}"`,
  );
}
function placeLabel(place, i) {
  const own = s.owned.includes(i),
    open = place.req.every((id) => s.owned.includes(id));
  return cmd(
    'place:' + i,
    `<span class="level">${icon(own ? 'flag' : open ? 'swords' : 'lock-keyhole', 15)}</span><span>${place.name}</span><small class="age-zone">${eras[place.era].name}</small>`,
    'nameplate region age' + place.era + ' ' + (own ? 'won' : open ? 'enemy' : 'locked'),
    '',
    false,
    `style="left:${place.x}%;top:${place.y}%"`,
  );
}
function updateLabels() {
  const layer = $('.labels');
  if (!layer) return;
  layer.classList.toggle('hidden-labels', !s.labels && mode === 'town');
  layer.innerHTML =
    mode === 'town'
      ? Object.entries(buildings)
          .map(([k, b]) => houseLabel(k, b))
          .join('')
      : places.map(placeLabel).join('') +
        cmd(
          'open:town',
          '<span class="level">' + icon('castle', 16) + '</span><span>' + esc(s.town) + '</span>',
          'nameplate region home',
          '',
          false,
          'style="left:50%;top:48%"',
        );
}
function cityBar() {
  const t = eraProgress();
  const tabs = [
    ['open:city', 'bag', 'Stadt'],
    ['open:plots', 'tools', 'Bauviertel'],
    ['open:era', 'book', 'Forschung'],
    ['unit:0', 'u' + s.era + 2, 'Heer'],
  ];
  return (
    '<div class="settle-tools">' +
    tabs
      .map(([a, img, label], i) =>
        cmd(
          a,
          pic(img) +
            '<span>' +
            label +
            '</span>' +
            (i === 2 && t.ready
              ? '<b>!</b>'
              : i === 2 && s.tech.project
                ? '<b data-science-time>' + Math.ceil(s.tech.project.left / 1000) + 's</b>'
                : ''),
          'settle-tool tool-' + i,
        ),
      )
      .join('') +
    '</div>'
  );
}
function updateDock() {
  if (!$('.dock')) return;
  const q = activeQuests().sort((a, b) => (b.val >= b.goal) - (a.val >= a.goal))[0];
  const ready = q && q.val === q.goal;
  let main = q
    ? cmd(
        ready ? 'open:quests' : q.go,
        `<span class="task-art">${pic('scroll')}<b>${ready ? '✓' : '!'}</b></span><span><strong>${q.name}</strong><small>${ready ? 'Belohnung abholen' : q.txt}</small></span>${icon('chevron-right', 19)}`,
        'current-task ' + (ready ? 'done' : ''),
      )
    : cmd(
        'open:quests',
        pic('crown') +
          '<span><strong>Krone der Grenzmark</strong><small>Alle Aufträge erfüllt</small></span>',
        'current-task done',
      );
  if (mode === 'world') {
    main = cmd(
      'open:town',
      pic('townIcon') +
        '<span><strong>' +
        esc(s.town) +
        '</strong><small>Zurück zur Siedlung</small></span>' +
        icon('chevron-right', 19),
      'current-task',
    );
  }
  const job =
    s.job && mode === 'town'
      ? cmd(
          'house:' + s.job.id,
          icon('hammer') + ' ' + buildings[s.job.id].name + ' · <span data-count>' + remaining() + 's</span>',
          'job-note',
        )
      : '';
  $('.dock').innerHTML =
    main + job + cityBar() + cmd('open:war', pic('swords') + '<span>Zur Schlacht</span><i></i>', 'war-cta');
}
function motes() {
  return `<div class="ambience">${[
    [47.3, 36.3],
    [42.1, 34.8],
    [50.8, 71.5],
  ]
    .map(([x, y]) => `<b class="fire" style="left:${x}%;top:${y}%"></b>`)
    .join('')}
 ${[
   [19.2, 54.7],
   [55.6, 57.5],
 ]
   .map(([x, y]) =>
     [0, 1, 2, 3]
       .map((i) => `<i class="smoke" style="left:${x}%;top:${y}%;animation-delay:-${i * 1.6}s"></i>`)
       .join(''),
   )
   .join('')}
 ${Array.from({ length: 28 }, (_, i) => `<i class="mote" style="left:${(i * 67) % 100}%;top:${36 + ((i * 29) % 64)}%;animation-delay:-${i * 1.72}s;animation-duration:${5 + (i % 6)}s"></i>`).join('')}</div>`;
}
function renderStage() {
  stage.innerHTML = `<div class="viewport"><div class="panorama ${mode}">
 ${
   mode === 'town'
     ? motes() +
       Object.entries(buildings)
         .map(
           ([k, b]) =>
             `<div data-do="house:${k}" data-area="${k}" style="clip-path:polygon(${b.area})" class="area"></div>`,
         )
         .join('')
     : ''
 }
 <div class="labels"></div></div></div>
 <div class="map-shade"></div><div class="title-slot">${statsTitle()}</div>
 <div class="maptools">${cmd('zoom:in', icon('plus', 19), 'map-tool', 'Vergrößern')}${cmd('zoom:out', icon('minus', 19), 'map-tool', 'Verkleinern')}
 ${mode === 'town' ? cmd('labels', icon(s.labels ? 'eye' : 'eye-off', 18), 'map-tool', 'Gebäudenamen ein- oder ausblenden') : ''}</div><div class="dock"></div>`;
  updateLabels();
  updateDock();
  fitMap();
}
function fitMap() {
  const view = $('.viewport'),
    map = $('.panorama');
  if (!view || !map) return;
  const w = view.clientWidth,
    h = view.clientHeight;
  map.classList.toggle('tall', w / h < 1.04);
  const width = w * zoom;
  const height = h * zoom;
  const boundX = Math.max(0, (width - w) / 2),
    boundY = Math.max(0, (height - h) / 2);
  panX = clamp(panX, -boundX, boundX);
  panY = clamp(panY, -boundY, boundY);
  map.style.width = width + 'px';
  map.style.height = height + 'px';
  map.style.transform = `translate3d(${(w - width) / 2 + panX}px,${(h - height) / 2 + panY}px,0)`;
  view.classList.toggle('pannable', boundX > 1 || boundY > 1);
  const a = $('[data-do="zoom:in"]'),
    b = $('[data-do="zoom:out"]');
  if (a) a.disabled = zoom >= 1.99;
  if (b) b.disabled = zoom <= 1.01;
}
function refresh() {
  document.body.classList.toggle('quiet', !s.motion);
  document.body.dataset.era = s.era;
  renderRail();
  renderHud();
  if (!$('.panorama')) renderStage();
  else {
    $('.title-slot').innerHTML = statsTitle();
    updateLabels();
    updateDock();
  }
  if (modal) renderDialog();
  save();
}
