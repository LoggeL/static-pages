import {
  Flood,
  STEP,
  types,
  W,
  H,
  clamp,
  dist,
  stats,
  drafts,
  perks,
  maps,
  snapshot,
  fromSnapshot,
  predict,
  CAMPAIGN_LENGTH,
} from './river.mjs';
import {
  research,
  award,
  stars,
  wins,
  readProfile,
  learn,
  slotKey,
  mapCost,
  reachable,
} from './unlocks.mjs';
import { openWorkshop } from './workshop.mjs';
import { openForecast } from './forecast.mjs';
import { openPaths, openMaps } from './progression.mjs';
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
const legacyKey = 'dampatrol-valley-1',
  profileKey = 'dampatrol-profile-2',
  saveKey = (slot) => 'dampatrol-checkpoint-2-' + slot;
const temporary = new Map(),
  images = {};
let tactical = false,
  earned = 0,
  regionUnlocked = '',
  migrated = false;
let profile;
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
  if (temporary.has(k)) return temporary.get(k);
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
function store(k, value) {
  temporary.set(k, value);
  try {
    if (value == null) localStorage.removeItem(k);
    else localStorage.setItem(k, value);
  } catch {}
}
function persist() {
  store(profileKey, JSON.stringify(profile));
}
// The archive captures the start of the building phase before any purchases.
// Replays get a throwaway checkpoint and can only pay an unclaimed bonus star.
const archiveKey = (slot, wave) => 'dampatrol-replay-2-' + slot + '-' + wave;
function archiveWave() {
  if (g.mode !== 'build' || g.practice || g.replay || g.wave > CAMPAIGN_LENGTH) return;
  const key = archiveKey(slotKey(g), g.wave);
  if (!read(key)) store(key, JSON.stringify({ ...snapshot(g), last: undefined }));
}
function archiveFor(slot, wave) {
  if (wave > CAMPAIGN_LENGTH || wave < 1 || !(profile.records[slot]?.best >= wave)) return;
  try {
    const r = JSON.parse(read(archiveKey(slot, wave)));
    if (r?.wave === wave && r.hp > 0 && slotKey(r) === slot && Array.isArray(r.towers)) return r;
    if (wave === 1) return snapshot(new Flood(...slot.split(':')));
  } catch {}
}
function save() {
  if (!['build', 'perk', 'won'].includes(g.mode)) return;
  checkpoint = JSON.stringify(snapshot(g));
  if (!g.practice && !g.replay) {
    archiveWave();
    profile.current = slotKey(g);
    persist();
    store(saveKey(profile.current), checkpoint);
  }
}
function checkpointFor(slot) {
  try {
    const r = JSON.parse(read(saveKey(slot)));
    if (
      !r ||
      r.practice ||
      r.replay ||
      !Number.isInteger(r.wave) ||
      r.wave < 1 ||
      r.hp <= 0 ||
      slotKey(r) !== slot ||
      !Array.isArray(r.towers)
    )
      return;
    return r;
  } catch {}
}
function load(slot) {
  const [id, difficulty] = slot.split(':');
  const r = checkpointFor(slot);
  if (r)
    try {
      g = fromSnapshot(r, profile.skills);
      autoSave = true;
      checkpoint = JSON.stringify(r);
      return;
    } catch {}
  g = new Flood(id, difficulty, profile.skills);
  autoSave = false;
}
function restore() {
  profile = readProfile(read(profileKey));
  if (!read(profileKey) && read(legacyKey))
    try {
      const rec = JSON.parse(read(legacyKey));
      if (rec?.wave >= 1 && rec.hp > 0 && Array.isArray(rec.towers)) {
        const n = fromSnapshot(rec);
        profile.records[slotKey(n)] = { best: n.wave - 1, perfect: 0, objectives: 0 };
        store(saveKey(slotKey(n)), JSON.stringify(snapshot(n)));
        migrated = true;
      }
    } catch {}
  persist();
  load(profile.current);
  archiveWave();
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
function paintSpots() {
  $('spots').replaceChildren();
  for (const p of [...g.pads, { ...g.fork, id: -2 }]) {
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
}
function setup() {
  $('brand').insertAdjacentHTML('afterbegin', sprite('beaver'));
  $('forecast').insertAdjacentHTML('afterbegin', ico('wave'));
  $('money').insertAdjacentHTML('afterbegin', ico('coin'));
  $('health').insertAdjacentHTML('afterbegin', ico('heart'));
  $('pause').innerHTML = ico('pause');
  $('maps').innerHTML = sprite('map') + 'Maps';
  $('paths').innerHTML = sprite('star') + '<span>Paths <b id="balance"></b></span>';
  click($('paths'), () => showRoom('paths'));
  click($('maps'), () => showRoom('maps'));
  click($('brief'), () => showRoom('forecast'));
  hoverTip($('maps'), () => [g.map.name, g.map.note, 'Maps, expert mode & sandbox · R']);
  hoverTip($('paths'), () => [
    'Unlock paths',
    g.practice
      ? 'All research is active in the sandbox.'
      : 'Spend stars on permanent upgrades for every region.',
    profile.skills.length + ' / 12 unlocked · U',
  ]);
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
        if (!g.available(k)) {
          tooltip(
            el,
            research[k].name,
            research[k].desc,
            'Unlock in Paths for ' + research[k].cost + ' stars',
            k,
          );
          return;
        }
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
  paintSpots();
  click($('forecast'), () => showRoom('forecast'));
  click($('pause'), () => showRoom('pause'));
  click($('speed'), changeSpeed);
  click($('start'), startAction);
  click($('guide'), () => showRoom('guide'));
  click($('sound'), toggleSound);
  hoverTip($('forecast'), () => [
    g.f.name,
    g.f.hint,
    Math.round(g.f.volume) + ' water · Plan gate turns · G',
  ]);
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
      ? [
          tactical ? 'Resume' : 'Tactical pause',
          'Freeze the river to build, turn the gate or aim a power.',
          'Space',
        ]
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
    if (!room && !panel.hidden && !panel.contains(e.target) && !stage.contains(e.target)) {
      ui.focus = -1;
      panel.hidden = true;
    }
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
  txt('max', g.wave > CAMPAIGN_LENGTH ? ' ∞' : ' / ' + CAMPAIGN_LENGTH);
  const balance = stars(profile);
  txt('balance', g.practice ? '∞' : balance);
  $('paths').classList.toggle(
    'canbuy',
    !g.practice &&
      Object.values(research).some((n) => !g.has(n.id) && n.cost <= balance && reachable(profile, n)),
  );
  const done = g.wave <= CAMPAIGN_LENGTH && profile.records[slotKey(g)]?.objectives & (1 << (g.wave - 1));
  const passed = running && g.challenge.pass(g);
  const pending = g.plan.length - (running ? g.nextTurn : 0);
  const label = g.practice
    ? 'Sandbox'
    : g.replay
      ? 'Replay'
      : g.wave > CAMPAIGN_LENGTH
        ? 'Endless'
        : g.difficulty === 'expert'
          ? 'Expert'
          : '';
  contents(
    $('brief'),
    (label ? '<em>' + label + '</em>' : '') +
      (g.wave > CAMPAIGN_LENGTH
        ? g.f.name
        : (done && !g.practice ? ico('tick') : sprite('star')) + g.challenge.desc) +
      (pending > 0 ? '<em>' + ico('fork') + pending + '</em>' : ''),
  );
  show($('brief'), ui.focus < 0);
  $('brief').classList.toggle('pass', !!(passed || (done && !g.practice)));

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
  contents(
    $('start'),
    ico(running && !tactical ? 'pause' : 'play') +
      (running ? (tactical ? 'Resume' : 'Tactics') : 'Start wave'),
  );
  $('start').className = running && !tactical ? 'blue running' : 'lime';
  for (const k of [...kinds, ...powers]) {
    const el = $(k);
    el.classList.toggle('chosen', ui.tool === k);
    el.setAttribute('aria-pressed', String(ui.tool === k));
    if (types[k]) {
      const locked = !g.available(k);
      el.classList.toggle('poor', !locked && g.coins < types[k].cost);
      el.classList.toggle('locked', locked);
      el.setAttribute(
        'aria-label',
        locked
          ? 'Unlock ' + research[k].name + ' for ' + research[k].cost + ' stars'
          : 'Build ' + types[k].name + ' for ' + types[k].cost + ' coins',
      );
      contents(
        el.querySelector('.price'),
        locked ? ico('lock') + research[k].cost + sprite('star') : ico('coin') + types[k].cost,
      );
    } else {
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
  else if (tactical) msg = 'Time frozen · build, aim or turn the gate';
  else if (running)
    msg = g.vortex
      ? 'Drag the whirlpool to steer it'
      : (g.f.hazardName && (g.f.hazard || g.f.rain) ? '<strong>' + g.f.hazardName + '</strong> · ' : '') +
        Math.round(g.removed) +
        ' / ' +
        Math.round(g.f.volume) +
        ' stopped';
  else if (!g.towers.some(Boolean)) msg = 'Pick a tower, then a <strong>+</strong> pad';
  else if (g.wave === 1)
    msg =
      g.towers.filter(Boolean).length === 1
        ? 'Tap your tower to pick its upgrade path'
        : 'Press <strong>Start wave</strong> when ready';
  else if (g.wave === 2 && !g.towers.some((t) => t?.level > 1)) msg = 'Tap a tower to compare its upgrades';
  else msg = '<strong>' + g.f.name + '</strong> · ' + Math.round(g.f.volume) + ' water';
  contents(hint, msg);
  show(hint, !room && tip.hidden && ui.focus < 0);
  show(panel, ui.focus >= 0 && !room);
  if (!running || lastWave !== g.wave) {
    for (const p of g.pads) {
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
  g.setRoute((g.route + 1) % 3);
  events();
  save();
  update();
}
let positionPanel = () => {};
function openTower(id) {
  ui.site = -1;
  ui.tool = null;
  ui.focus = id;
  panel.hidden = false;
  positionPanel = openWorkshop({
    panel,
    g,
    id,
    unit,
    stage,
    onUpgrade(spec) {
      if (g.upgrade(id, spec)) {
        events();
        save();
        openTower(id);
      }
    },
    onPriority(value) {
      g.prioritize(id, value);
      audio.play('tap');
      save();
      openTower(id);
    },
    onClose: cancel,
    onSell() {
      g.sell(id);
      events();
      cancel();
      save();
    },
  });
  update();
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
  if (types[k] && !g.available(k)) {
    showRoom('paths', '', k);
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
  if (dist({ x, y }, g.fork) < 53) return -2;
  let best = -1,
    min = 1;
  for (const p of g.pads) {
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
  tactical = false;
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
    cancel();
    tactical = !tactical;
    audio.play('tap');
    budget = 0;
    update();
    return;
  }
  if (g.mode !== 'build') return;
  if (!g.towers.some((t) => t && t.kind !== 'frost' && t.kind !== 'mill')) {
    showRoom('warning');
    return;
  }
  begin();
}
function activate() {
  tactical = false;
  speed = 1;
  budget = 0;
  lastWave = 0;
  earned = 0;
  regionUnlocked = '';
  scene.effects = [];
  scene.drops = [];
  scene.flash = scene.lastLeak = 0;
  scene.map = images[g.mapId];
  app.style.setProperty('--art', 'var(--' + g.mapId + ')');
  paintSpots();
  closeRoom();
  cancel();
  save();
  if (g.mode === 'perk' || g.mode === 'won') showRoom(g.mode);
}
function replay(slot, wave) {
  const archive = archiveFor(slot, wave);
  if (!archive) return;
  g = fromSnapshot(archive, profile.skills);
  g.replay = true;
  activate();
  message('Replay · ' + g.map.name + ' · Wave ' + g.wave);
}
function returnToRun() {
  load(profile.current);
  activate();
  message(g.map.name + ' · Back to wave ' + g.wave);
}
function again() {
  if (g.replay) {
    replay(slotKey(g), g.wave);
    return;
  }
  const { mapId, difficulty, practice } = g;
  g = new Flood(mapId, difficulty, practice ? Object.keys(research) : profile.skills, practice);
  activate();
}
function travel(mapId, mode, wave) {
  const sandbox = mode === 'sandbox';
  if (!sandbox && wins(profile) < mapCost[mapId]) return;
  if (sandbox) {
    g = new Flood(mapId, 'normal', Object.keys(research), true);
    g.wave = wave;
    g.refresh();
  } else load(mapId + ':' + mode);
  activate();
  message(
    g.map.name +
      ' · ' +
      (sandbox ? 'Sandbox' : mode === 'expert' ? 'Expert' : 'Campaign') +
      ' · Wave ' +
      g.wave,
  );
}
function retry() {
  g = fromSnapshot(JSON.parse(checkpoint), g.practice ? Object.keys(research) : profile.skills);
  activate();
}
function rewardLine() {
  return (
    (earned ? ' · +' + earned + (earned === 1 ? ' star' : ' stars') : '') +
    (regionUnlocked ? '<br>' + regionUnlocked + ' unlocked!' : '')
  );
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
function showRoom(name, back = '', focus = '') {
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
  dialog.className = 'panel';
  dialog.scrollTop = 0;
  if (name === 'forecast' || name === 'paths' || name === 'maps') {
    if (name === 'forecast')
      openForecast({
        dialog,
        g,
        predict: (route, plan) => predict(g, route, plan),
        onApply: (route, plan) => {
          g.route = route;
          g.plan = plan;
          save();
          closeRoom();
          message(
            routes[g.route] +
              (plan.length ? ' · ' + plan.length + ' timed turn' + (plan.length === 1 ? '' : 's') : ''),
          );
        },
        onClose: resume,
      });
    if (name === 'paths')
      openPaths({
        dialog,
        g,
        profile,
        focus,
        onClose: resume,
        onLearn: (id) => {
          if (!g.practice && g.mode === 'build' && learn(profile, id)) {
            g.skills = [...profile.skills];
            persist();
            save();
            audio.play('level');
            update();
            return true;
          }
          return false;
        },
      });
    if (name === 'maps')
      openMaps({
        dialog,
        g,
        profile,
        onClose: resume,
        checkpointFor,
        archiveFor,
        onTravel: travel,
        onReplay: replay,
      });
    if (keys)
      dialog
        .querySelector('button[aria-pressed=true], button:not([disabled])')
        ?.focus({ preventScroll: true });
    audio.play('tap');
    update();
    return;
  }
  const canClose = ['pause', 'warning', 'guide', 'reset'].includes(name);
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
      title(g.map.name) +
      '<p>Wave ' +
      g.wave +
      ' · ' +
      g.f.name +
      '<br>' +
      Math.max(1, Math.round(g.hp)) +
      ' dam points left</p>' +
      (g.bonuses.length
        ? '<p class="whisper">' + g.bonuses.map((k) => perks[k].name).join(' · ') + '</p>'
        : '') +
      btn('resume', 'Resume', 'lime big') +
      (g.replay || g.practice
        ? '<div class="row">' + btn('return', 'Back to campaign', 'blue') + '</div>'
        : '') +
      '<div class="row">' +
      btn('help', 'How to play', 'wood') +
      (g.mode === 'running' ? btn('retry', 'Retry wave', 'blue') : '') +
      btn('restart', 'Restart', 'red') +
      '</div>';
    handlers = {
      ...handlers,
      resume: closeRoom,
      retry,
      return: returnToRun,
      help: () => showRoom('guide', 'pause'),
      restart: () => showRoom('reset', 'pause'),
    };
  } else if (name === 'reset') {
    s =
      title('Start over?') +
      '<p>' +
      (g.replay
        ? 'Rebuild this replay from its starting layout. Your campaign stays saved.'
        : 'Restart this run at wave one. You keep your stars, unlocked paths and other maps.') +
      '</p><div class="row">' +
      btn('back', 'Keep playing', 'wood') +
      btn('restart', 'Restart', 'red') +
      '</div>';
    handlers = { ...handlers, back: closeRoom, restart: again };
  } else if (name === 'guide') {
    s =
      title('How to play') +
      '<p>Keep water away from the dam on the right for 12 waves. Every unit that slips through costs one dam point.</p>' +
      '<div class="guideList">' +
      guideItem(
        'pump',
        'Build on a + pad',
        'Tap a tower for two upgrade paths. Pick a branch at level 2, then master its special ability at level 3.',
      ) +
      guideItem(
        'fork',
        'Plan a diversion',
        'Use Plan to schedule two gate turns and compare routes. Check Last wave to spot idle towers. Springs bypass the gate.',
      ) +
      guideItem(
        'slap',
        'Tail slap',
        'Tap water to push it upstream. Try a slap over a Rime tower with Shatter to break up a crest.',
      ) +
      guideItem(
        'vortex',
        'Whirlpool',
        'Drop the spiral on a crest, then drag it along the river to keep draining. Tactics freezes time while you aim.',
      ) +
      guideItem(
        'frost',
        'Hold and boil',
        'Frost and willow roots slow a crest for a boiler. Orange triangles warn of weather penalties.',
      ) +
      guideItem(
        'mill',
        'Power the riverbank',
        'A working mill boosts towers in reach. Look for gold bolts. A pump can also empty a nearby cistern.',
      ) +
      guideItem(
        'grove',
        'Mix your towers',
        'Groves earn coins. After two groves or two pumps, each extra one adds half its usual output, shared across that type.',
      ) +
      guideItem(
        'coin',
        'Unlock paths',
        'Earn stars for first clears and bonus goals. Replay missed goals in Maps. Spend stars in Paths for permanent upgrades.',
      ) +
      '</div><div class="whisper">1 to 6 build · W gate · Q slap · E whirlpool · F speed · Space start or freeze<br>G plan · U paths · R maps · M sound · P pause · H guide</div><div class="row">' +
      btn('back', 'Got it') +
      '</div>';
    handlers.back = resume;
  } else if (name === 'warning') {
    s =
      title('No drains yet') +
      '<p>Try a pump and a grove near the forks. A lone mill or frost tower lets the water through.</p><div class="row">' +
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
      ' coins earned' +
      rewardLine() +
      '<br>Choose a bonus for the rest of the run.</p><div class="draft">';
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
  } else if (name === 'replayed' || (name === 'lost' && g.replay)) {
    const failed = name === 'lost';
    s =
      (failed ? ico('wave', 'mascot') : sprite('star', 'mascot')) +
      title(
        failed
          ? 'Dam breached'
          : earned
            ? 'Bonus star earned!'
            : g.last.goal
              ? 'Goal complete!'
              : 'Wave held',
      ) +
      '<p class="lead">' +
      g.challenge.name +
      ' · Replay ' +
      g.wave +
      '</p><p>' +
      g.challenge.desc +
      '<br>' +
      (failed
        ? 'Try a different route.'
        : g.last.goal
          ? earned
            ? 'You earned a new star.'
            : 'You already have this star.'
          : 'You missed this goal.') +
      '<br>Your campaign is saved.</p><div class="row">' +
      btn('return', 'Back to campaign') +
      btn('rebuild', 'Try again', 'wood') +
      '</div>';
    handlers.return = returnToRun;
    handlers.rebuild = again;
  } else if (name === 'won' || name === 'lost') {
    const won = name === 'won',
      reached = g.wave;
    s =
      (won ? sprite('beaver', 'mascot') : ico('wave', 'mascot')) +
      title(won ? 'The dam stands!' : 'Dam breached') +
      '<p class="lead">' +
      (won
        ? 'All 12 waves survived' + rewardLine()
        : (reached > CAMPAIGN_LENGTH ? 'Overtime · ' : '') + 'Wave ' + reached + ' · ' + g.f.name) +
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
    if (g.practice) {
      s += '<div class="row">' + btn('return', 'Back to campaign', 'blue') + '</div>';
      handlers.return = returnToRun;
    }
    handlers.restart = again;
    handlers.overtime = () => {
      g.next();
      save();
      closeRoom();
      message('Endless mode · Survive as long as you can');
    };
    handlers.retry = retry;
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
  if (e.target?.matches('input,select') && e.key !== 'Escape') return;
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
  else if (key === 'u') showRoom('paths');
  else if (key === 'r') showRoom('maps');
  else if (key === 'g') showRoom('forecast');
  else if (['1', '2', '3', '4', '5', '6'].includes(key)) chooseTool(kinds[Number(key) - 1]);
}
function events() {
  for (const e of g.events.splice(0)) {
    scene.fx(e);
    audio.play(e.type);
    if (e.type === 'place' || e.type === 'sell' || e.type === 'level') lastWave = -1;
    if (e.type === 'gate') scene.gate = 0.65;
    if (e.type === 'end') {
      tactical = false;
      const prev = wins(profile);
      earned = award(profile, g);
      const region = Object.keys(mapCost).find((k) => prev < mapCost[k] && wins(profile) >= mapCost[k]);
      regionUnlocked = region ? maps[region].name : '';
      persist();
      cancel();
      if (g.mode === 'perk' || g.mode === 'won' || g.mode === 'replayed') {
        save();
        showRoom(g.mode);
        if (g.mode === 'won') audio.play('won');
      } else {
        save();
        message(
          (e.leaked < 0.5 ? 'Perfect wave!' : 'Wave ' + e.wave + ' cleared') +
            ' &nbsp; <strong>+' +
            e.reward +
            ' coins</strong>' +
            rewardLine(),
          3000,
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
    if (g.mode === 'running' && !tactical && ui.focus < 0) {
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
      audio.stream(
        g.mode === 'running' && !room && !tactical && ui.focus < 0
          ? 0.04 + Math.min(0.18, g.water * 0.0009)
          : 0,
      );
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
  return URL.createObjectURL(new Blob([bytes], { type: 'image/webp' }));
}
async function boot(art) {
  restore();
  const wait = [];
  for (const [key, data] of Object.entries(art)) {
    const img = (images[key] = new Image());
    img.src = packedImage(data);
    app.style.setProperty('--' + key, 'url("' + img.src + '")');
    wait.push(img.decode());
  }
  app.style.setProperty('--art', 'var(--' + g.mapId + ')');
  await Promise.all([...wait, document.fonts.load('24px Lilita'), document.fonts.load('20px Nuni')]);
  scene = new Scene($('river'), images[g.mapId], images.crew, images.works);
  setup();
  layout();
  update();
  $('loading').remove();
  lastFrame = performance.now();
  requestAnimationFrame(frame);
  if (g.mode === 'perk' || g.mode === 'won') showRoom(g.mode);
  else if (autoSave)
    message(
      migrated ? 'Save imported · Upgraded towers use the first branch' : g.map.name + ' · Wave ' + g.wave,
      migrated ? 5200 : 2100,
    );
}
boot({
  valley: 'VALLEY_SRC',
  crew: 'CREW_SRC',
  works: 'WORKS_SRC',
  canyon: 'CANYON_SRC',
  alpine: 'ALPINE_SRC',
}).catch((e) => {
  console.error(e);
  $('loading').textContent = 'Reload to start Dam Patrol.';
});
