import {
  Flood,
  STEP,
  pads,
  types,
  W,
  H,
  clamp,
  dist,
  fork,
  stats,
  drafts,
  perks,
  price,
  forecast,
} from './river.mjs';
import { Scene } from './paint.mjs';
import { Sound } from './sound.mjs';
import { ico, sprite } from './icons.mjs';
const $ = (id) => document.getElementById(id);
const app = $('game'),
  stage = $('stage'),
  modal = $('modal'),
  dialog = $('dialog'),
  tip = $('tip'),
  panel = $('panel');
const kinds = Object.keys(types),
  powers = ['slap', 'vortex'];
const routes = ['Split flow', 'Upper fork', 'Lower fork'];

const ui = { tool: null, hover: -1, site: -1, focus: -1, snap: null };
let unit = 1,
  mapW = W,
  mapH = H,
  scene,
  room = '',
  drag = null,
  ghost = null,
  tipOwner = '',
  messageTimer,
  checkpoint = null;
const saveKey = 'dampatrol-valley-1';
let g = new Flood(),
  speed = 1,
  keys = false,
  lastFrame = 0,
  budget = 0,
  soundTime = 0,
  autoSave = false,
  lastWave = 0;
const audio = new Sound();
const txt = (id, s) => {
  if ($(id).textContent !== String(s)) $(id).textContent = s;
};
const contents = (node, s) => {
  if (node._val !== s) {
    node.innerHTML = s;
    node._val = s;
  }
};
const show = (n, visible) => {
  if (n.hidden === !!visible) n.hidden = !visible;
};
const read = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
function store(k, value) {
  try {
    if (value == null) localStorage.removeItem(k);
    else localStorage.setItem(k, value);
  } catch {}
}
function save() {
  if (g.mode !== 'build') return;
  const rec = {
    wave: g.wave,
    coins: g.coins,
    hp: g.hp,
    route: g.route,
    saved: g.saved,
    perfect: g.perfect,
    bonuses: g.bonuses,
    towers: g.towers
      .filter(Boolean)
      .map(({ id, kind, level, spent, total }) => ({ id, kind, level, spent, total })),
  };
  checkpoint = JSON.stringify(rec);
  store(saveKey, checkpoint);
}
function restore() {
  try {
    const rec = JSON.parse(checkpoint || read(saveKey));
    if (!rec || rec.wave < 1 || rec.hp <= 0) return;
    const n = new Flood();
    for (const key of ['wave', 'coins', 'hp', 'route', 'saved', 'perfect', 'bonuses']) n[key] = rec[key];
    n.f = forecast(n.wave);
    for (const a of rec.towers) {
      const t = n.tower(a.id, a.kind, a.level, a.spent);
      t.total = a.total;
    }
    g = n;
    autoSave = true;
  } catch {}
}
const click = (el, fn) => {
  el.addEventListener('click', (ev) => {
    ev.preventDefault();
    audio.enable();
    hideTip();
    fn(ev);
    if (ev.detail) el.blur();
  });
};
const hotTag = (k) => '<span class="keycap">' + k + '</span>';
function setup() {
  $('brand').insertAdjacentHTML('afterbegin', sprite('beaver'));
  $('forecast').insertAdjacentHTML('afterbegin', ico('wave'));
  $('money').insertAdjacentHTML('afterbegin', ico('coin'));
  $('health').insertAdjacentHTML('afterbegin', ico('heart'));
  $('pause').innerHTML = ico('pause');
  for (const [i, k] of kinds.entries()) {
    const data = types[k];
    $('cards').insertAdjacentHTML(
      'beforeend',
      '<button class="card" id="' +
        k +
        '" aria-label="Build ' +
        data.name +
        ' for ' +
        data.cost +
        ' coins">' +
        sprite(k) +
        hotTag(i + 1) +
        '<span class="name">' +
        data.name +
        '</span><span class="price">' +
        ico('coin') +
        data.cost +
        '</span></button>',
    );
  }
  for (const [i, k] of powers.entries()) {
    const label = i ? 'Whirlpool' : 'Tail slap';
    $('powers').insertAdjacentHTML(
      'beforeend',
      '<button class="power" id="' +
        k +
        '" aria-label="' +
        label +
        '"><span class="orb">' +
        ico(k) +
        '<span class="cooltext" hidden></span></span>' +
        hotTag(i ? 'E' : 'Q') +
        '<span class="name">' +
        label +
        '</span></button>',
    );
  }
  for (const k of [...kinds, ...powers]) {
    const el = $(k);
    el.addEventListener('pointerdown', (e) => toolDown(e, k));
    el.addEventListener('click', (e) => {
      if (!e.detail) chooseTool(k);
    });
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch' || drag || room) return;
      if (types[k]) {
        const s = stats(k, 1, g.bonuses);
        if (ui.site >= 0 && g.coins >= types[k].cost) {
          ghost = ui.tool;
          ui.tool = k;
          ui.hover = ui.site;
        }
        tooltip(el, types[k].name, types[k].text, s.readout, k);
      } else if (k === 'slap')
        tooltip(
          el,
          'Tail slap',
          'Click the moving water to shove it upstream.',
          g.tailCD + 's cooldown • Q',
          k,
        );
      else
        tooltip(
          el,
          'Whirlpool',
          'Click the river to drain water. Drag the spiral to steer it.',
          g.cd + 's cooldown • E',
          k,
        );
    });
    el.addEventListener('pointerleave', () => {
      if (ghost !== null || (ui.site >= 0 && ui.tool)) {
        ui.tool = ghost;
        ui.hover = -1;
        ghost = null;
      }
      hideTip(k);
    });
  }
  for (const p of [...pads, { ...fork, id: -2 }]) {
    const btn = document.createElement('button');
    btn.className = 'spot';
    btn.id = 'spot' + p.id;
    btn.style.cssText =
      'left:' +
      (p.x * 100) / W +
      '%;top:' +
      (p.y * 100) / H +
      '%;width:' +
      (p.id < 0 ? 6.6 : 7.3) +
      '%;height:' +
      (p.id < 0 ? 11 : 9) +
      '%';
    btn.addEventListener('click', (e) => {
      if (!e.detail && !room) field(p.x, p.y);
    });
    btn.addEventListener('focus', () => {
      if (keys) ui.hover = p.id;
    });
    btn.addEventListener('blur', () => {
      if (keys) ui.hover = -1;
    });
    $('spots').append(btn);
  }
  click($('forecast'), () => showRoom('forecast'));
  click($('pause'), () => showRoom('pause'));
  click($('speed'), changeSpeed);
  click($('start'), startAction);
  click($('guide'), () => showRoom('guide'));
  click($('sound'), toggleSound);
  hoverTip($('forecast'), () => [g.f.name, g.f.hint, Math.round(g.f.volume) + ' water • View forecast']);
  hoverTip($('health'), () => [
    'Final dam',
    'Each unit of water that reaches the dam costs one point of integrity.',
    'Keep the dam above zero.',
  ]);
  hoverTip($('money'), () => [
    'Coins',
    'Spend coins on towers and upgrades. Finish a wave without leaks for 10 extra.',
    'Groves also earn coins.',
  ]);
  hoverTip($('speed'), () => ['Game speed', 'Cycle through 1×, 2× and 3×.', 'F']);
  hoverTip($('start'), () =>
    g.mode === 'running'
      ? ['Pause', 'Take a break and review your defenses.', 'Space']
      : ['Wave ' + g.wave + ' · ' + g.f.name, g.f.hint, Math.round(g.f.volume) + ' water • Space to start'],
  );
  window.addEventListener('resize', layout);
  stage.addEventListener('pointerdown', mapDown);
  stage.addEventListener('pointerleave', () => {
    if (!drag) {
      ui.hover = -1;
      ui.snap = null;
      hideTip('fork');
    }
  });
  document.addEventListener('pointermove', pointerMove);
  document.addEventListener('pointerup', pointerUp);
  document.addEventListener('pointercancel', () => {
    drag = null;
    cancel();
  });
  document.addEventListener('pointerdown', (e) => {
    keys = false;
    audio.enable();
    hideTip();
    if (!room && !panel.hidden && !panel.contains(e.target) && !stage.contains(e.target)) ui.focus = -1;
  });
  app.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    cancel();
  });
  document.addEventListener('keydown', keyboard);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && g.mode === 'running' && !room) showRoom('pause');
  });
  audio.quiet(read('dam-patrol-muted') === '1');
}
function layout() {
  const w = innerWidth,
    h = innerHeight,
    r = w / h,
    stack = r <= 1.1;
  unit = stack ? Math.min(w / 874, h / 1132) : Math.min(w / 1626, h / 884);
  document.documentElement.style.fontSize = unit + 'px';
  const baseH = stack ? 1150 : 950;
  const pad = stack
    ? Math.max(14 * unit, (h - ((w * H) / W + 589 * unit)) * 0.32)
    : Math.max(11 * unit, Math.min(54 * unit, (h - baseH * unit) * 0.29 + 12 * unit));
  app.style.setProperty('--inset', pad + 'px');
  app.style.setProperty('--bottom', Math.max(16 * unit, pad + 4 * unit) + 'px');
  mapW = Math.min(w, h * 1.847);
  mapH = (mapW * H) / W;
  const center = stack ? h / 2 - Math.min(54 * unit, (h - mapH) * 0.14) : h / 2;
  stage.style.width = mapW + 'px';
  stage.style.height = mapH + 'px';
  stage.style.top = center + 'px';
  app.style.setProperty(
    '--msg',
    Math.max(center - mapH / 2 + (H * 0.122 * mapW) / W, pad + unit * (stack ? 235 : 93)) + 'px',
  );
  scene?.resize(mapW * Math.min(devicePixelRatio || 1, 2));
  if (ui.focus >= 0) positionPanel();
  hideTip();
}
function message(s, t = 2200) {
  clearTimeout(messageTimer);
  $('toast').innerHTML = s;
  $('toast').hidden = false;
  messageTimer = setTimeout(() => {
    $('toast').hidden = true;
  }, t);
}
function tooltip(el, title, body, small = '', owner = 'misc') {
  if (room || drag || ui.focus >= 0) return;
  tipOwner = owner;
  tip.innerHTML = '<b>' + title + '</b>' + body + (small ? '<small>' + small + '</small>' : '');
  tip.hidden = false;
  const b = el.getBoundingClientRect(),
    width = tip.offsetWidth,
    height = tip.offsetHeight;
  tip.style.left = clamp(b.x + b.width * 0.5, width / 2 + 6, innerWidth - width / 2 - 6) + 'px';
  tip.style.top =
    clamp(
      b.top > innerHeight * 0.44 ? b.top - height - 25 * unit : b.bottom + 14 * unit,
      5,
      innerHeight - height - 5,
    ) + 'px';
}
function hideTip(owner) {
  if (!owner || tipOwner === owner) {
    tip.hidden = true;
    tipOwner = '';
  }
}
function hoverTip(el, data) {
  el.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'touch') tooltip(el, ...data());
  });
  el.addEventListener('pointerleave', () => hideTip());
}
function toggleSound() {
  audio.quiet(!audio.muted);
  audio.play('tap');
  store('dam-patrol-muted', audio.muted ? '1' : '0');
  update();
}
function changeSpeed() {
  speed = (speed % 3) + 1;
  audio.play('tap');
  update();
}
function resetPointer() {
  ui.hover = -1;
  ui.snap = null;
  stage.style.cursor = '';
  drag = null;
  ghost = null;
  hideTip();
}
function cancel() {
  ui.tool = null;
  ui.site = -1;
  ui.focus = -1;
  resetPointer();
  panel.hidden = true;
  update();
}
function update() {
  const running = g.mode === 'running';
  txt('num', g.wave);
  txt('max', g.wave > 10 ? ' ∞' : ' / 10');
  txt('gold', g.coins);
  const bar = $('heartbar');
  const hp = Math.max(g.hp > 0 ? 1 : 0, Math.round(g.hp));
  bar.firstElementChild.style.width = hp + '%';
  const hpText = hp + ' / 100';
  if (bar.lastElementChild.textContent !== hpText) bar.lastElementChild.textContent = hpText;
  $('health').classList.toggle('bad', g.hp < 34);
  $('waveprog').style.width = (running ? Math.min(63, (63 * g.injected) / g.f.volume) : 0) + '%';
  txt('speed', speed + '×');
  contents($('sound'), ico(audio.muted ? 'mute' : 'sound'));
  $('sound').title = audio.muted ? 'Enable sound (M)' : 'Mute (M)';
  contents($('start'), ico(running ? 'pause' : 'play') + (running ? 'Pause' : 'Start wave'));
  $('start').className = running ? 'blue running' : 'lime';
  for (const [i, k] of [...kinds, ...powers].entries()) {
    const el = $(k);
    el.classList.toggle('chosen', ui.tool === k);
    el.setAttribute('aria-pressed', String(ui.tool === k));
    if (i < 4) el.classList.toggle('poor', g.coins < types[k].cost);
    else {
      const cd = k === 'slap' ? g.slapCool : g.cool;
      const box = el.querySelector('.cooltext');
      show(box, running && cd > 0);
      if (cd > 0) box.textContent = Math.ceil(cd) + 's';
      el.classList.toggle('ready', running && cd === 0);
    }
  }
  const hint = $('hint');
  let msg = '';
  if (ui.site >= 0) msg = 'Choose a tower for this pad';
  else if (types[ui.tool]) msg = 'Pick a <strong>+</strong> for your ' + types[ui.tool].name;
  else if (ui.tool === 'slap') msg = 'Tap the flood to push it back';
  else if (ui.tool === 'vortex') msg = 'Drag along the river to drain it';
  else if (running)
    msg = g.vortex
      ? 'Drag the whirlpool to steer it'
      : Math.round(g.removed) + ' / ' + Math.round(g.f.volume) + ' stopped';
  else if (!g.towers.some(Boolean)) msg = 'Pick a tower, then a <strong>+</strong> pad';
  else if (g.wave === 1)
    msg =
      g.towers.filter(Boolean).length === 1
        ? 'Cover both forks or turn the gate'
        : 'Press <strong>Start wave</strong> when ready';
  else msg = '<strong>' + g.f.name + '</strong> · ' + Math.round(g.f.volume) + ' water';
  contents(hint, msg);
  show(hint, !room && tip.hidden && ui.focus < 0);
  show(panel, ui.focus >= 0 && !room);
  if (ui.focus >= 0 && g.towers[ui.focus]) {
    const tt = g.towers[ui.focus],
      buy = $('improve');
    if (buy) buy.classList.toggle('poor', g.coins < price(tt.kind, tt.level));
    if ($('stat') && tt.kind !== 'frost') txt('stat', Math.floor(tt.total) + ' water stopped');
  }
  if (!running || lastWave !== g.wave) {
    for (const p of pads) {
      const el = $('spot' + p.id),
        t = g.towers[p.id];
      el.setAttribute(
        'aria-label',
        t ? types[t.kind].name + ' level ' + t.level + ', manage' : 'Build pad ' + (p.id + 1),
      );
    }
    lastWave = g.wave;
  }
  $('spot-2').setAttribute('aria-label', 'Turn gate. ' + routes[g.route]);
}
function selectedSite(id) {
  ui.tool = null;
  ui.site = ui.site === id ? -1 : id;
  ui.focus = -1;
  audio.play('tap');
  update();
}
function failure(msg) {
  audio.play('no');
  message(msg, 1700);
}
function turn() {
  g.route = (g.route + 1) % 3;
  audio.play('gate');
  scene.gate = 0.65;
  scene.fx({ type: 'gate', at: fork, label: routes[g.route] });
  save();
  update();
}
function openTower(id) {
  ui.site = -1;
  ui.tool = null;
  ui.focus = id;
  panel.hidden = false;
  const t = g.towers[id],
    type = types[t.kind],
    lvl = t.level;
  const next = lvl < 3 ? stats(t.kind, lvl + 1, g.bonuses) : null;
  panel.innerHTML =
    '<button class="wood roundbtn dismiss" id="dismiss" aria-label="Close">' +
    ico('close') +
    '</button>' +
    '<h3>' +
    type.name +
    ' · Lv. ' +
    lvl +
    '</h3><p>' +
    type.text +
    '</p>' +
    '<div class="gain">' +
    t.readout +
    (next ? ' → ' + next.readout : ' · Max') +
    '</div>' +
    '<div id="stat">' +
    (t.kind === 'frost' ? 'Cold slows every stream in range' : Math.floor(t.total) + ' water stopped') +
    '</div>' +
    '<div class="row">' +
    (next
      ? '<button id="improve" class="btn lime">Upgrade ' + ico('coin') + price(t.kind, lvl) + '</button>'
      : '') +
    '<button id="sell" class="btn red">Sell ' +
    ico('coin') +
    Math.floor(t.spent * 0.8) +
    '</button></div>';
  click($('dismiss'), cancel);
  if (next)
    click($('improve'), () => {
      if (!g.upgrade(id)) {
        failure('Need ' + (price(t.kind, t.level) - g.coins) + ' more coins');
        return;
      }
      events();
      save();
      openTower(id);
    });
  click($('sell'), () => {
    g.sell(id);
    events();
    cancel();
    save();
  });
  positionPanel();
  update();
}
function positionPanel() {
  const t = g.towers[ui.focus];
  if (!t) return;
  const rect = stage.getBoundingClientRect(),
    z = mapW / W;
  const x = rect.x + t.x * z,
    y = rect.y + t.y * z,
    w = panel.offsetWidth,
    h = panel.offsetHeight;
  let left = x < innerWidth * 0.5 ? x + 87 * z : x - 87 * z - w,
    top = y - 50 * z - h / 2;
  if (left + w > innerWidth || left < 0) {
    left = x - w / 2;
    top = y > innerHeight * 0.48 ? y - h - 93 * z : y + 53 * z;
  }
  panel.style.left = clamp(left, 5, innerWidth - w - 5) + 'px';
  panel.style.top = clamp(top, 5, innerHeight - h - 12) + 'px';
}
function tryBuild(id, k) {
  if (g.coins < types[k].cost) {
    failure('Need ' + (types[k].cost - g.coins) + ' more coins');
    return false;
  }
  if (!g.build(id, k)) return false;
  events();
  save();
  cancel();
  return true;
}
function chooseTool(k) {
  if (room) return;
  ghost = null;
  ui.focus = -1;
  if (ui.tool === k) {
    cancel();
    return;
  }
  if (types[k]) {
    if (g.coins < types[k].cost) {
      failure('Need ' + (types[k].cost - g.coins) + ' more coins');
      return;
    }
    if (ui.site >= 0) {
      tryBuild(ui.site, k);
      return;
    }
  } else {
    ui.site = -1;
    if (g.mode !== 'running') {
      message((k === 'slap' ? 'Tail slap' : 'Whirlpool') + ' is ready when the wave starts');
      return;
    }
    const cd = k === 'slap' ? g.slapCool : g.cool;
    if (cd > 0) {
      failure('Ready in ' + Math.ceil(cd) + 's');
      return;
    }
  }
  ui.tool = k;
  audio.play('tap');
  update();
}
function mapPt(e) {
  const b = stage.getBoundingClientRect();
  return { x: ((e.clientX - b.left) * W) / b.width, y: ((e.clientY - b.top) * H) / b.height };
}
function hit(x, y) {
  if (dist({ x, y }, fork) < 53) return -2;
  let best = -1,
    min = 1;
  for (const p of pads) {
    const built = !!g.towers[p.id],
      dy = y - p.y + (built ? 41 : 0);
    const d = ((x - p.x) / (built ? 80 : 70)) ** 2 + (dy / (built ? 80 : 54)) ** 2;
    if (d < min) {
      min = d;
      best = p.id;
    }
  }
  return best;
}
function field(x, y, fromDrag = false) {
  if (room) return;
  const id = hit(x, y),
    pt = g.nearest(x, y),
    d = dist(pt, { x, y });
  const targeted = ui.tool === 'vortex' || ui.tool === 'slap';
  if (targeted) {
    if (d > 139) {
      if (!fromDrag) cancel();
      return;
    }
    if (ui.tool === 'vortex' && g.cast(x, y)) {
      ui.tool = null;
      events();
      update();
      return 'cast';
    }
    if (ui.tool === 'slap') {
      if (g.slap(x, y)) {
        ui.tool = null;
        events();
        update();
      } else failure('Aim at the moving water');
    }
    return;
  }
  if (id === -2) {
    turn();
    return;
  }
  if (id >= 0) {
    if (g.towers[id]) {
      if (fromDrag) return;
      if (ui.focus === id) cancel();
      else openTower(id);
      return;
    }
    if (ui.tool) {
      tryBuild(id, ui.tool);
      return;
    }
    selectedSite(id);
    return;
  }
  if (!ui.tool && ui.focus < 0 && ui.site < 0 && g.mode === 'running' && d < pt.w + 24) {
    if (g.slap(x, y)) events();
    else if (g.slapCool > 0) message('Tail slap in ' + Math.ceil(g.slapCool) + 's', 900);
  }
  cancel();
}
function mapDown(e) {
  if (room || e.button !== 0 || drag || !e.isPrimary) return;
  e.preventDefault();
  const p = mapPt(e);
  if (g.vortex && !ui.tool && dist(p, g.vortex) < 100) {
    drag = { id: e.pointerId, vortex: true };
    return;
  }
  const act = field(p.x, p.y);
  if (act === 'cast') drag = { id: e.pointerId, vortex: true };
}
function toolDown(e, k) {
  if (e.button !== 0 || room || drag || !e.isPrimary) return;
  e.preventDefault();
  audio.enable();
  hideTip();
  if (ghost || (ui.site >= 0 && ui.tool)) {
    ui.tool = ghost;
    ghost = null;
  }
  const was = ui.site;
  chooseTool(k);
  if (ui.tool === k && was < 0) drag = { id: e.pointerId, k, x: e.clientX, y: e.clientY, moved: false };
}
function pointerMove(e) {
  if (room) return;
  const p = mapPt(e);
  if (drag && drag.id === e.pointerId) {
    if (drag.vortex) {
      g.move(p.x, p.y);
      return;
    }
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) drag.moved = true;
    if (!drag.moved) return;
  } else if (!stage.contains(e.target)) return;
  ui.hover = hit(p.x, p.y);
  const closest = g.nearest(p.x, p.y),
    d = dist(closest, p);
  ui.snap = d < 145 ? closest : null;
  if (ui.hover === -2 && !ui.tool && !drag && e.pointerType !== 'touch') {
    if (tipOwner !== 'fork')
      tooltip(
        $('spot-2'),
        routes[g.route],
        'Turn the gate to direct the next flow.',
        'Click or press W',
        'fork',
      );
  } else hideTip('fork');
  stage.style.cursor = ui.tool
    ? 'crosshair'
    : ui.hover !== -1 || (g.mode === 'running' && d < 72)
      ? 'pointer'
      : 'default';
}
function pointerUp(e) {
  if (!drag || drag.id !== e.pointerId) return;
  const d = drag;
  drag = null;
  if (d.moved && !d.vortex) {
    const p = mapPt(e);
    field(p.x, p.y, true);
  }
  if (e.pointerType === 'touch') ui.hover = -1;
  update();
}
function closeRoom() {
  room = '';
  modal.hidden = true;
  dialog.innerHTML = '';
  budget = 0;
  lastFrame = performance.now();
  audio.play('tap');
  update();
  $('hud').inert = false;
  $('dock').inert = false;
  stage.inert = false;
}
function begin() {
  closeRoom();
  cancel();
  save();
  g.start();
  events();
  update();
  if (g.wave === 1) message('Click moving water for a tail slap', 2700);
  else if (g.f.rain) message('Rain is feeding both forks!', 2400);
  else if (g.wave === 2) message('Press E, then drag to steer a whirlpool', 2900);
}
function startAction() {
  if (g.mode === 'running') {
    showRoom('pause');
    return;
  }
  if (g.mode !== 'build') return;
  if (!g.towers.some((t) => t && t.kind !== 'frost')) {
    showRoom('warning');
    return;
  }
  begin();
}
function again() {
  g = new Flood();
  speed = 1;
  scene.effects = [];
  scene.drops = [];
  scene.flash = 0;
  scene.lastLeak = 0;
  checkpoint = null;
  store(saveKey, null);
  lastWave = 0;
  closeRoom();
  cancel();
}
const btn = (id, label, style = 'lime') =>
  '<button id="dialog-' + id + '" class="btn ' + style + '">' + label + '</button>';
const guideItem = (key, label, copy) =>
  '<div class="guideItem">' +
  (types[key] ? sprite(key) : ico(key)) +
  '<span><b>' +
  label +
  '</b>' +
  copy +
  '</span></div>';
const title = (s) => '<h2 id="modalTitle">' + s + '</h2>';
function showRoom(name, back = '') {
  const previous = room;
  cancel();
  room = name;
  audio.stream(0);
  $('toast').hidden = true;
  modal.hidden = false;
  $('hud').inert = true;
  $('dock').inert = true;
  stage.inert = true;
  const resume = () => (back ? showRoom(back) : closeRoom());
  const canClose = ['pause', 'forecast', 'warning', 'guide', 'reset'].includes(name);
  const dismiss = canClose
    ? '<button aria-label="Close dialog" id="dialog-close" class="wood roundbtn dismiss">' +
      ico('close') +
      '</button>'
    : '';
  let s = '',
    handlers = { close: resume };
  if (name === 'pause') {
    s =
      sprite('beaver', 'mascot') +
      title('Paused') +
      '<p>Wave ' +
      g.wave +
      ' · ' +
      g.f.name +
      '<br>' +
      Math.max(1, Math.round(g.hp)) +
      ' dam points left</p>' +
      btn('resume', 'Resume', 'lime big') +
      '<div class="row">' +
      btn('help', 'How to play', 'wood') +
      btn('restart', 'Restart', 'red') +
      '</div>';
    handlers = {
      ...handlers,
      resume: closeRoom,
      help: () => showRoom('guide', 'pause'),
      restart: () => showRoom('reset', 'pause'),
    };
  } else if (name === 'reset') {
    s =
      title('Start over?') +
      '<p>This clears your towers and returns you to wave one.</p><div class="row">' +
      btn('back', 'Keep playing', 'wood') +
      btn('restart', 'Restart', 'red') +
      '</div>';
    handlers = { ...handlers, back: closeRoom, restart: again };
  } else if (name === 'guide') {
    s =
      title('How to play') +
      '<p>Stop the flood before it reaches the wooden dam on the right. Every unit that slips through costs one dam point. Survive ten waves to win.</p>' +
      '<div class="guideList">' +
      guideItem(
        'pump',
        'Build on a + pad',
        'Choose a tower, then a pad. Click a built tower to upgrade or sell it.',
      ) +
      guideItem(
        'fork',
        'Turn the gate',
        'Click the teal fork to split the flow or divert it to one branch.',
      ) +
      guideItem(
        'slap',
        'Tail slap',
        'Click moving water to knock it upstream. Your tail recovers in seconds.',
      ) +
      guideItem(
        'vortex',
        'Whirlpool',
        'Choose the spiral, then click the river. Drag the whirlpool to keep draining.',
      ) +
      guideItem(
        'frost',
        'Hold and boil',
        'Frost slows water. Add a boiler to vaporize the pool in powerful bursts.',
      ) +
      guideItem(
        'grove',
        'Grow your budget',
        'Groves turn water into coins. No leaks earns a bonus after each wave.',
      ) +
      '</div><div class="whisper">1 to 4 build · W gate · Q slap · E whirlpool · F speed · M sound · Space start or pause</div><div class="row">' +
      btn('back', 'Got it') +
      '</div>';
    handlers.back = resume;
  } else if (name === 'forecast') {
    const f = g.f;
    s =
      title(f.name) +
      '<div class="lead">Wave ' +
      g.wave +
      ' · ' +
      Math.round(f.volume) +
      ' water</div><p>' +
      f.hint +
      '</p><div class="whisper">' +
      Math.ceil(f.duration) +
      ' seconds of inflow · ' +
      (f.rain ? 'Rain on both forks' : 'Clear skies') +
      '<br>Gate set to ' +
      routes[g.route].toLowerCase() +
      '</div>';
    if (g.bonuses.length)
      s += '<p>Perks in play<br><b>' + g.bonuses.map((k) => perks[k].name).join(' · ') + '</b></p>';
    s += '<div class="row">' + btn('ok', g.mode === 'running' ? 'Resume' : 'Back to building') + '</div>';
    handlers.ok = closeRoom;
  } else if (name === 'warning') {
    s =
      title('No drains yet') +
      '<p>Build a pump, boiler or grove on a + pad to remove water. Frost slows the flood, but it can’t drain it.</p><div class="row">' +
      btn('back', 'Build first') +
      btn('go', 'Start anyway', 'wood') +
      '</div>';
    handlers.back = closeRoom;
    handlers.go = begin;
  } else if (name === 'perk') {
    s =
      title('Pick a perk') +
      '<p>Wave ' +
      g.wave +
      ' cleared · ' +
      g.last.reward +
      ' coins earned<br>Choose a bonus for the rest of the run.</p><div class="draft">';
    for (const key of drafts[g.wave / 3 - 1]) {
      const p = perks[key];
      s +=
        '<button class="perk" id="dialog-' +
        key +
        '">' +
        (types[p.icon] ? sprite(p.icon) : ico(p.icon)) +
        '<b>' +
        p.name +
        '</b><small>' +
        p.desc +
        '</small></button>';
      handlers[key] = () => {
        g.choose(key);
        save();
        closeRoom();
        audio.play('level');
        message(p.name + ' activated');
      };
    }
    s += '</div>';
  } else if (name === 'won' || name === 'lost') {
    const won = name === 'won',
      reached = g.wave;
    s =
      (won ? sprite('beaver', 'mascot') : ico('wave', 'mascot')) +
      title(won ? 'The dam stands!' : 'Dam breached') +
      '<p class="lead">' +
      (won
        ? 'All 10 waves survived'
        : (reached > 10 ? 'Overtime · ' : '') + 'Wave ' + reached + ' · ' + g.f.name) +
      '</p><p>' +
      Math.round(g.saved + (won ? 0 : g.removed)) +
      ' water stopped · ' +
      g.perfect +
      ' perfect waves</p>' +
      '<div class="row">' +
      (won
        ? btn('overtime', 'Keep going') + btn('restart', 'New game', 'wood')
        : btn('retry', 'Retry wave') + btn('restart', 'New game', 'wood')) +
      '</div>';
    handlers.restart = again;
    handlers.overtime = () => {
      g.next();
      save();
      closeRoom();
      message('Endless mode · Survive as long as you can');
    };
    handlers.retry = () => {
      g = new Flood();
      restore();
      scene.effects = [];
      scene.drops = [];
      scene.flash = 0;
      closeRoom();
      cancel();
    };
  }
  dialog.classList.toggle('wide', name === 'perk' || name === 'guide');
  dialog.innerHTML = dismiss + s;
  for (const [id, fn] of Object.entries(handlers)) if ($('dialog-' + id)) click($('dialog-' + id), fn);
  dialog.scrollTop = 0;
  update();
  if (keys) dialog.querySelector('.btn,.perk')?.focus({ preventScroll: true });
  if (canClose && !previous) audio.play('tap');
}
function keyboard(e) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
  const key = e.key.toLowerCase();
  keys = true;
  if (e.key === 'Tab') return;
  if (key === 'enter' && document.activeElement?.tagName === 'BUTTON') return;
  if (
    key === ' ' &&
    document.activeElement?.tagName === 'BUTTON' &&
    document.activeElement.matches(':focus-visible') &&
    room
  )
    return;
  audio.enable();
  if (room) {
    if (key === 'escape' && $('dialog-close')) $('dialog-close').click();
    else if (room === 'pause' && (key === ' ' || key === 'p')) closeRoom();
    if (key === ' ') e.preventDefault();
    return;
  }
  if (key === ' ') {
    e.preventDefault();
    startAction();
  } else if (key === 'p') showRoom('pause');
  else if (key === 'escape') {
    if (ui.tool || ui.site >= 0 || ui.focus >= 0) cancel();
    else showRoom('pause');
  } else if (key === 'w') turn();
  else if (key === 'm') toggleSound();
  else if (key === 'f') changeSpeed();
  else if (key === 'q') chooseTool('slap');
  else if (key === 'e') chooseTool('vortex');
  else if (key === '?' || key === 'h') showRoom('guide');
  else if (['1', '2', '3', '4'].includes(key)) chooseTool(kinds[Number(key) - 1]);
}
function events() {
  for (const e of g.events.splice(0)) {
    scene.fx(e);
    audio.play(e.type);
    if (e.type === 'place' || e.type === 'sell' || e.type === 'level') lastWave = -1;
    if (e.type === 'end') {
      cancel();
      if (g.mode === 'perk' || g.mode === 'won') {
        showRoom(g.mode);
        if (g.mode === 'won') {
          audio.play('won');
          store(saveKey, null);
        }
      } else {
        save();
        message(
          (e.leaked < 0.5 ? 'Perfect wave!' : 'Wave ' + e.wave + ' cleared') +
            ' &nbsp; <strong>+' +
            e.reward +
            ' coins</strong>',
          2300,
        );
      }
    } else if (e.type === 'lost') {
      showRoom('lost');
    }
  }
}
function frame(now) {
  const delta = Math.min(0.09, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  if (!room) {
    const before = g.leaked;
    let active = 0;
    if (g.mode === 'running') {
      budget += delta * speed;
      while (budget >= STEP && g.mode === 'running') {
        g.step();
        budget -= STEP;
        active += STEP;
      }
      if (g.leaked > before + 0.04) audio.play('leak');
      events();
    }
    if (now - soundTime > 100) {
      soundTime = now;
      audio.stream(g.mode === 'running' && !room ? 0.04 + Math.min(0.18, g.water * 0.0009) : 0);
      update();
    }
    scene.draw(g, ui, delta, active);
  }
  requestAnimationFrame(frame);
}
function packedImage(str) {
  const data = atob(str.slice(str.indexOf(',') + 1)),
    bytes = new Uint8Array(data.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = data.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
}
async function boot(mapURL, crewURL) {
  mapURL = packedImage(mapURL);
  crewURL = packedImage(crewURL);
  $('art').src = mapURL;
  $('sheet').src = crewURL;
  app.style.setProperty('--art', 'url("' + mapURL + '")');
  app.style.setProperty('--crew', 'url("' + crewURL + '")');
  await Promise.all([
    $('art').decode(),
    $('sheet').decode(),
    document.fonts.load('24px Lilita'),
    document.fonts.load('20px Nuni'),
  ]);
  scene = new Scene($('river'), $('art'), $('sheet'));
  restore();
  setup();
  layout();
  update();
  $('loading').remove();
  lastFrame = performance.now();
  requestAnimationFrame(frame);
  if (autoSave) message('Resumed at wave ' + g.wave);
}
boot('VALLEY_SRC', 'CREW_SRC').catch((e) => {
  console.error(e);
  $('loading').textContent = 'Reload to start Dam Patrol.';
});
