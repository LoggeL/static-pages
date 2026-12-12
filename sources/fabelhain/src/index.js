import * as Gear from './gear.js';
import { gearImg } from './forge.js';
import { Arena } from './arena.js';
import { bossScene, updateBoss, updateIntro } from './encounters.js';
import { trialState } from './trial.js';
import { fighters, simulate } from './combat.js';
import * as G from './game.js';
import * as UI from './ui.js';
import { results, dialog } from './panels.js';
import { showTitle, syncTitleTools } from './title.js';
import { preferences, audioLevels, validPreference } from './preferences.js';
import { assignKey, actionFor, KEY_BINDINGS } from './keys.js';
import { BIOMES, waveAt, training, CREATURES as C, RELICS, FIELD, HALF, traits, sprite } from './data.js';
import { sound } from './sound.js';
import { icon as I } from './icons.js';
import { img, relicImg, $, clamp, preload } from './media.js';
import { options, journal, loadSaved, saveRun, record, saveOptions, seed, mergeJournal } from './storage.js';
import { exportRun, readRun, maxBytes } from './transfer.js';

const existing = loadSaved();
let s = existing ?? G.fresh(seed(), options.mode, options.starter),
  hasRun = !!existing,
  saved = hasRun,
  home = true,
  parked = null,
  raf = 0,
  units = [],
  sel = null,
  battle = null,
  trial = null,
  gesture = null,
  lastFocus = null;
let history = [],
  panels = [],
  tipKey = null,
  tipWait = 0,
  toastWait = 0;
const arena = new Arena(),
  modal = $('modal'),
  game = $('game'),
  tip = $('tip');
const view = () => panels.at(-1),
  active = () => !home && s.phase === 'prep' && !battle,
  canImport = () => home || active(),
  paused = () => battle && (battle.paused || !modal.hidden);
const $all = (key, node = document) => [...node.querySelectorAll(key)];
const clone = (x) => JSON.parse(JSON.stringify(x));
function audio() {
  sound.configure(audioLevels(options, home));
  document.body.classList.toggle('no-motes', !options.particles || !options.quality);
  document.body.classList.toggle('reduce', options.reduce);
}
function scene() {
  if (home) return sound.scene(BIOMES.length, false, false);
  const w = waveAt(s.wave);
  sound.scene(w.biome, !!battle, w.boss);
}
function save() {
  if (trial || home) return;
  hasRun = true;
  saved = saveRun(s);
  record(s);
}
function toast(text, style = '', time = 2250) {
  clearTimeout(toastWait);
  const el = $('toast');
  el.innerHTML = text;
  el.className = 'show ' + style;
  toastWait = setTimeout(() => {
    el.className = '';
  }, time);
}
function clearToast() {
  clearTimeout(toastWait);
  $('toast').className = '';
}
function nope(reason) {
  sound.play('error');
  toast(reason, 'error');
}
function hideTip() {
  clearTimeout(tipWait);
  tip.hidden = true;
  tipKey = null;
  arena.highlight = null;
}
function showTip(key, html, anchor, placement = 'side', wait = 260) {
  if (home || !options.hints || tipKey === key || !modal.hidden || gesture) return;
  hideTip();
  tipKey = key;
  tipWait = setTimeout(
    () => {
      if (tipKey !== key || !modal.hidden || gesture) return;
      tip.innerHTML = html;
      tip.hidden = false;
      const box = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : anchor;
      const tw = tip.offsetWidth,
        th = tip.offsetHeight;
      const pad = 10;
      let y = box.top + (box.height - th) / 2,
        x = box.left + box.width + 14;
      if (placement === 'side' && x + tw > innerWidth - pad) x = box.left - tw - 14;
      else if (placement === 'up' || placement === 'down') {
        x = box.left + (box.width - tw) / 2;
        y = placement === 'up' ? box.top - th - 11 : box.top + box.height + 11;
      }
      tip.style.left = clamp(x, pad, Math.max(pad, innerWidth - tw - pad)) + 'px';
      tip.style.top = clamp(y, pad, Math.max(pad, innerHeight - th - pad)) + 'px';
    },
    options.hints === 1 ? 0 : options.hints === 3 ? wait * 2 : wait
  );
}
function hint(text, el) {
  showTip(
    'hint' + text,
    `<div class="hint">${text}</div>`,
    el,
    el.getBoundingClientRect().top > innerHeight / 2 ? 'up' : 'down',
    460
  );
}
function pointerHints(e) {
  if (home || !modal.hidden || e.pointerType === 'touch' || gesture) return;
  const target = e.target;
  if (target !== $('arena')) {
    arena.hover = -1;
    arena.last = -999;
  }
  const quick = target.closest('[data-gear-index]');
  if (quick && !battle) {
    const id = s.bag[+quick.dataset.gearIndex],
      item = Gear.ITEMS[id];
    if (item)
      showTip(
        'item' + id,
        `<div class="hint"><h3>${item.name}</h3><p>${item.desc}</p><small>Zum Ausrüsten auf ein Monster ziehen.<br>Zum Kombinieren anklicken.</small></div>`,
        quick
      );
    return;
  }
  const hintEl = target.closest('[data-hint]'),
    traitEl = target.closest('[data-trait]'),
    shopEl = target.closest('[data-preview]'),
    relicEl = target.closest('[data-relic]'),
    bench = target.closest('[data-slot]');
  if (hintEl) {
    hint(hintEl.dataset.hint, hintEl);
    return;
  }
  if (battle) {
    hideTip();
    return;
  }
  if (traitEl) {
    const t = traits(s.roster)[+traitEl.dataset.trait];
    showTip('t' + t.id, UI.traitInfo(t), traitEl);
    arena.highlight = units.filter((u) => !u.enemy && t.contributors.includes(u.id)).map((u) => u.uid);
    return;
  }
  if (shopEl) {
    const i = +shopEl.dataset.preview,
      id = s.shop[i];
    showTip('card' + i, UI.infoCard({ id }, s, true), shopEl, 'up', 320);
    const c = C[id];
    arena.highlight = units
      .filter((u) => !u.enemy && (C[u.id].element === c.element || C[u.id].role === c.role))
      .map((u) => u.uid);
    return;
  }
  if (relicEl) {
    const { id, name, desc } = RELICS[+relicEl.dataset.relic];
    showTip('r' + id, `<div class="hint"><h3>${name}</h3><p>${desc}</p></div>`, relicEl);
    return;
  }
  if (bench?.dataset.uid && !sel) {
    const u = G.byUid(s, +bench.dataset.uid);
    showTip('b' + u.uid, UI.infoCard(u, s), bench, 'up');
    return;
  }
  if (target === $('arena')) {
    const pos = arena.hit(e.clientX, e.clientY, false);
    arena.hover = pos;
    const u = arena.board.get(pos);
    arena.canvas.style.cursor = u ? (u.enemy ? 'help' : 'grab') : sel && pos >= HALF ? 'pointer' : 'default';
    if (u && !sel) {
      const cell = arena.cells[pos],
        d = arena.d,
        rect = arena.canvas.getBoundingClientRect();
      showTip(
        'm' + u.uid,
        UI.infoCard(u, s),
        { left: cell.x - d * 0.55 + rect.left, top: cell.y - d * 0.9 + rect.top, width: d * 1.1, height: d },
        'side',
        340
      );
      return;
    }
  }
  hideTip();
}
function render() {
  hideTip();
  if (home) return showTitle(s, hasRun, !!parked);
  units = fighters(s);
  arena.selected = sel;
  arena.hover = -1;
  arena.update(s, units, !!battle);
  game.dataset.phase = battle ? 'combat' : s.phase;
  game.classList.toggle('has-selection', !!sel);
  UI.top(s);
  bossScene(battle, s.wave, !!trial);
  UI.right(s, sel, !!battle);
  UI.bench(s, sel, history.length > 0, !!battle);
  if (!battle) UI.shop(s);
  else {
    UI.battleDock(battle.units);
    UI.updateBattle(battle);
    if (battle.paused) $('pause').innerHTML = I('play') + 'Weiter';
  }
  scene();
}
function select(uid) {
  sel = uid;
  arena.selected = sel;
  arena.last = -999;
  arena.hover = -1;
  hideTip();
  UI.right(s, sel);
  game.classList.toggle('has-selection', !!sel);
  for (const slot of $all('[data-slot]')) slot.classList.toggle('picked', !!sel && +slot.dataset.uid === sel);
  if (uid) sound.play('select');
}
const scrollHint = (pane) =>
  pane.parentNode?.classList.toggle('more-below', pane.scrollTop + pane.clientHeight < pane.scrollHeight - 4);
const settingsSize = new ResizeObserver((entries) => {
  for (const entry of entries) scrollHint(entry.target);
});
const scrollPane = () => modal.querySelector('.prefs-page') || modal.querySelector('.sheet-inner');
function modalRender() {
  hideTip();
  clearToast();
  const v = view();
  const html = v
    ? dialog(
        v,
        v.key === 'options' && trial ? trial.s : s,
        battle?.units.map((x) => ({ ...x, now: battle.t })) || units,
        !!battle,
        saved,
        panels.length > 1 || (!home && s.phase !== 'prep')
      )
    : !home && s.phase !== 'prep'
      ? results(s)
      : '';
  if (modal.hidden && html) lastFocus = document.activeElement;
  settingsSize.disconnect();
  modal.hidden = !html;
  modal.innerHTML = html;
  for (const node of [$('stage'), $('bench'), $('dock')]) node.inert = home || !!html;
  $('title-screen').inert = !home || !!html;
  if (html) {
    const sheet = modal.querySelector('.sheet');
    (v?.key === 'rebind' ? $('key-input') : sheet).focus({ preventScroll: true });
    if (v?.scroll) scrollPane().scrollTop = v.scroll;
    if (v?.key === 'options') {
      const pane = scrollPane();
      pane.addEventListener('scroll', () => scrollHint(pane), { passive: true });
      settingsSize.observe(pane);
      if (v.focus?.act === 'settings-tab') sheet.style.animation = 'none';
    }
    if (v?.focus) {
      const target = $all('button', modal).find(
        (b) => b.dataset.act === v.focus.act && b.dataset.v === v.focus.v && b.offsetWidth
      );
      target?.focus({ preventScroll: true });
      delete v.focus;
    }
  } else if (lastFocus?.isConnected) {
    lastFocus.focus({ preventScroll: true });
    lastFocus = null;
  }
  if (battle) battle.at = performance.now();
}
function open(key, v = 0, extra = {}) {
  if (panels.length >= 12) panels.splice(2, 1);
  if (view()) {
    view().scroll = scrollPane()?.scrollTop || 0;
    const source = document.activeElement;
    if (modal.contains(source) && source.dataset.act)
      view().focus = { act: source.dataset.act, v: source.dataset.v };
  }
  panels.push({ key, v, home, hasRun, parked: !!parked, practice: !!trial, ...extra });
  modalRender();
  sound.play('click');
}
function back() {
  if (!panels.length) return;
  panels.pop();
  modalRender();
  sound.play('click');
}
function close() {
  panels = [];
  modalRender();
}
function replace(data) {
  if (!view()) return;
  Object.assign(view(), data, { scroll: 0 });
  modalRender();
  sound.play('select');
}
function downloadSave() {
  if (!hasRun || s.phase !== 'prep' || !canImport()) return;
  const file = new Blob([exportRun(s, journal)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = 'Fabelhain-Welle-' + (s.wave + 1) + '.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  sound.play('click');
}
async function previewSave(input) {
  const current = view(),
    file = input.files[0];
  if (!file || current?.key !== 'files' || !canImport()) return;
  input.value = '';
  let incoming;
  try {
    if (file.size <= maxBytes) incoming = readRun(await file.text());
  } catch {}
  if (current !== view() || !input.isConnected || !canImport()) return;
  if (!incoming) {
    replace({ invalid: true });
    sound.play('error');
    return;
  }
  current.invalid = false;
  open('restore', 0, { incoming });
}
function enterBoard() {
  home = false;
  game.dataset.screen = 'game';
  $('title-screen').replaceChildren();
  arena.resize();
  audio();
  if (!raf) raf = requestAnimationFrame(loop);
}
function goHome() {
  resetDrag();
  hideTip();
  if (trial) {
    ({ s, history, sel } = trial);
    trial = null;
  } else if (battle) parked = battle;
  battle = null;
  home = true;
  cancelAnimationFrame(raf);
  raf = 0;
  Object.assign(game.dataset, { screen: 'menu', phase: 'menu', king: 'no' });
  game.classList.remove('has-selection');
  for (const id of ['hud', 'status', 'bench', 'dock', 'right', 'traits', 'hexes', 'boss-scene'])
    $(id).replaceChildren();
  units = [];
  showTitle(s, hasRun, !!parked);
  close();
  $('title-screen').focus({ preventScroll: true });
  audio();
  scene();
}
function resume() {
  if (!home) return;
  if (!hasRun) return startRun(G.fresh(seed(), options.mode, options.starter));
  battle = parked;
  parked = null;
  enterBoard();
  if (!battle) save();
  close();
  render();
  if (battle) battle.at = performance.now();
  sound.play('click');
  if (!saved) warnStorage();
}
function warnStorage() {
  toast('Speicher blockiert. Dein Fortschritt bleibt nur in diesem Tab.', 'error', 4300);
}
function startRun(run) {
  battle = null;
  parked = null;
  enterBoard();
  history = [];
  sel = null;
  s = run;
  arena.pulses = [];
  save();
  close();
  render();
  sound.play('level');
  if (!saved) warnStorage();
}
function act(fn, refresh = true, undo = true) {
  if (!active()) return false;
  const past = clone(s),
    res = fn();
  if (!res) return false;
  if (undo) {
    history.push(past);
    if (history.length > 24) history.shift();
  } else history = [];
  save();
  if (refresh) {
    sel = null;
    render();
  }
  return res;
}
function undo() {
  if (!active() || !history.length) return;
  s = history.pop();
  save();
  sel = null;
  render();
  sound.play('move');
  toast('Rückgängig gemacht');
}
function gain(result) {
  if (!result) return;
  const { unit, merges } = result;
  arena.pulse(unit.pos, merges ? 'merge' : 'place');
  if (merges) {
    sound.play('merge', C[unit.id].element);
    toast(`${img(unit.id, unit.star)} ${C[unit.id].name} entwickelt! ${UI.stars(unit.star)}`, 'merge', 2150);
  } else {
    sound.play('buy');
    const bench = unit.pos >= FIELD;
    if (bench) {
      const slot = $('bench').querySelector('[data-uid="' + unit.uid + '"]');
      slot?.classList.add('new');
      toast(C[unit.id].name + ' ist auf der Bank.', '', 1450);
    } else if (G.active(s).length === G.cap(s)) $('bench').querySelector('.team')?.classList.add('complete');
  }
}
function buy(slot) {
  if (!active()) return;
  const id = s.shop[slot];
  if (id == null) return;
  if (s.gold < C[id].cost) return nope('Nicht genug Gold.');
  if (!G.fits(s, id)) return nope('Die Bank ist voll. Verkaufe ein Monster oder schaffe Platz.');
  const x = act(() => G.buy(s, slot));
  if (x) {
    close();
    gain(x);
  }
}
function sell(uid, confirmed = false) {
  if (!active() || !uid) return;
  if (s.roster.length <= 1) return nope('Das letzte Monster bleibt im Kader.');
  if (options.confirmSell && !confirmed) return open('confirm-sell', uid);
  const price = act(() => G.sell(s, uid));
  if (price) {
    close();
    sound.play('sell');
    toast('Verkauft · ' + UI.money('+' + price));
  }
}
function reposition(uid, pos) {
  if (!active()) return;
  const u = G.byUid(s, uid);
  if (!u || u.pos === pos) return;
  if (pos < HALF) return nope('Deine Monster gehören in die unteren drei Reihen.');
  if (act(() => G.move(s, uid, pos))) {
    arena.pulse(pos);
    sound.play('move');
  } else nope('Team voll. Wähle zum Tauschen ein besetztes Feld.');
}
function focusCell(pos) {
  if (!active()) return;
  const u = pos < FIELD ? arena.board.get(pos) : G.find(s, pos);
  if (u?.enemy) {
    open('unit', u.uid);
    return;
  }
  if (pos < HALF) {
    select(null);
    return;
  }
  if (sel && u?.uid !== sel) {
    reposition(sel, pos);
    return;
  }
  select(sel ? null : u?.uid || null);
}
function advance(choice) {
  if (s.phase !== 'result') return;
  const last = s.reward?.type,
    reply = G.advance(s, choice);
  if (!reply) return nope('Kein Platz. Nimm stattdessen das Gold.');
  save();
  history = [];
  sel = null;
  close();
  render();
  if (last === 'relic') {
    toast(
      '<span class="relic-thumb">' + relicImg(choice) + '</span>' + RELICS[choice].name + ' aktiv',
      'merge'
    );
    sound.play('relic');
  } else if (reply.got) gain(reply.got);
  else sound.play('click');
}
function tryBoss(index) {
  if ((!home && !active()) || trial || index < 4 || index > 29 || index % 5 !== 4) return;
  const practice = trialState(index);
  trial = { s, history, sel, index, home };
  if (home) enterBoard();
  s = practice;
  close();
  fight();
}
function fight() {
  if (!active()) return;
  if (!G.active(s).length) return nope('Stelle mindestens ein Monster von der Bank auf das Feld.');
  const report = simulate(s);
  const boss = report.frames[0].units.find((u) => u.phase > 0);
  const intro = boss && options.bossIntro ? (options.reduce ? 200 : 1560) : 0;
  battle = {
    boss,
    biome: waveAt(s.wave).biome,
    intro,
    duration: intro,
    report,
    units: report.frames[0].units,
    events: [],
    next: 0,
    paused: false,
    t: 0,
    at: performance.now(),
    tick: -1,
  };
  history = [];
  sel = null;
  arena.drag = null;
  arena.pulses = [];
  clearToast();
  render();
  if (!boss || options.bossIntro) sound.play(boss ? 'bossIntro' : 'start', battle.biome);
  battle.at = performance.now();
}
function finish() {
  if (!battle) return;
  const report = battle.report;
  battle = null;
  G.finish(s, report);
  if (trial) {
    const summary = s.last;
    const { index, home: fromTitle } = trial;
    ({ s, history, sel } = trial);
    trial = null;
    if (fromTitle) goHome();
    else render();
    open('trial-summary', index, { last: summary });
    if (options.autoReport) open('stats', 0, { last: summary });
    sound.play(report.win ? 'victory' : 'defeat');
    return;
  }
  save();
  history = [];
  sel = null;
  render();
  if (options.autoReport) open('stats');
  else modalRender();
  sound.play(s.phase === 'victory' ? 'complete' : report.win ? 'victory' : 'defeat');
}
function togglePause() {
  if (!battle) return;
  battle.paused = !battle.paused;
  battle.at = performance.now();
  $('pause').innerHTML = battle.paused ? I('play') + 'Weiter' : I('pause') + 'Pause';
  sound.play('click');
}
function tick(t) {
  const b = battle;
  if (!b) {
    arena.draw(t);
    return;
  }
  if (paused()) {
    b.at = t;
    if (arena.last < 0) arena.draw(t, b);
    return;
  }
  const elapsed = Math.max(0, Math.min(90, t - b.at));
  b.at = t;
  if (b.intro > 0) {
    b.intro = options.reduce || !options.bossIntro ? 0 : Math.max(0, b.intro - elapsed);
    updateIntro(b);
    arena.draw(t, b);
    return;
  }
  b.t += elapsed * options.speed;
  const r = b.report;
  if (b.t > r.time + (b.boss && r.win && !options.reduce ? 1380 : 760)) {
    finish();
    return;
  }
  const idx = Math.min(r.frames.length - 1, Math.floor(b.t / 50));
  b.units = r.frames[idx].units;
  while (b.next < r.events.length && r.events[b.next].t <= b.t) {
    const e = r.events[b.next++];
    b.events.push(e);
    if (e.type === 'attack')
      sound.play(e.spell ? 'spell' : 'attack', C[b.units.find((u) => u.uid === e.a).id].element);
    if (e.type === 'hazard' || e.type === 'impact' || e.type === 'phase') sound.play(e.type, b.biome);
    if (e.type === 'death' && b.boss?.uid === e.a) {
      sound.play('bossDown', b.biome);
      continue;
    }
    if (e.type === 'damage' && !e.dot && !e.group) sound.play('hit');
    if (e.type === 'heal' && e.spell) sound.play('heal');
    if (e.type === 'death' || e.type === 'revive') sound.play(e.type === 'death' ? 'death' : 'heal');
  }
  if (idx !== b.tick) {
    b.tick = idx;
    if (b.t >= 22000 && !b.frenzy) {
      b.frenzy = true;
      toast('Der Schaden steigt!', '', 1800);
    }
    b.events = b.events.filter((e) => b.t - e.t <= Math.max(e.duration || 0, 850) + 150);
    UI.updateBattle(b);
  }
  updateBoss(b);
  arena.draw(t, b);
}
function loop(t) {
  raf = 0;
  if (home) return;
  tick(t);
  if (!home) raf = requestAnimationFrame(loop);
}
function full() {
  try {
    const d = document,
      el = d.documentElement;
    const p =
      d.fullscreenElement || d.webkitFullscreenElement
        ? (d.exitFullscreen || d.webkitExitFullscreen).call(d)
        : (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
    p?.catch(() => nope('Vollbild ist hier nicht verfügbar.'));
  } catch {
    nope('Vollbild ist hier nicht verfügbar.');
  }
}
function storeOptions() {
  const persisted = saveOptions();
  const note = modal.querySelector('[data-storage]');
  if (note) note.innerHTML = persisted ? I('check') + ' Automatisch gespeichert' : 'Nur in diesem Tab';
}
function soundHint() {
  const hint = $('sound-hint');
  if (hint)
    hint.textContent =
      options.mute || !options.master
        ? 'Der Ton ist ausgeschaltet.'
        : 'Mit den beiden Hörproben kannst du die Lautstärke vergleichen.';
}
function syncSound() {
  audio();
  soundHint();
  if (home) syncTitleTools();
  else UI.top(s);
}
function refreshPreferences() {
  storeOptions();
  audio();
  if (!home) arena.resize();
  render();
}
function choosePreference(value) {
  const [key, number] = value.split('-'),
    n = +number;
  if (!validPreference(key, n)) return;
  options[key] = n;
  storeOptions();
  for (const el of $all('[data-pref="' + key + '"] [data-act="setting"]', modal))
    el.setAttribute('aria-pressed', String(el.dataset.v === value));
  if (key === 'speed') {
    for (const el of $all('[data-act="speed"]')) el.setAttribute('aria-pressed', String(+el.dataset.v === n));
  }
  if (key === 'quality') {
    audio();
    if (!home) arena.resize();
  }
  if (home && (key === 'starter' || key === 'mode')) showTitle(s, hasRun, !!parked);
  sound.play('select');
}
function toggle(key) {
  if (key === 'full') return full();
  if (typeof options[key] !== 'boolean') return;
  options[key] = !options[key];
  storeOptions();
  if (key === 'mute') syncSound();
  else audio();
  if (view()?.key === 'options') {
    const b = modal.querySelector('[data-act="toggle"][data-v="' + key + '"]');
    b?.setAttribute('aria-pressed', String(options[key]));
  }
  if (!home) {
    arena.last = -999;
    if (key === 'reduce') arena.update(s, units, !!battle);
    if (key === 'colorblind' || key === 'particles') arena.drawFloor();
    if (
      ((key === 'bossIntro' && !options.bossIntro) || (key === 'reduce' && options.reduce)) &&
      battle?.intro
    ) {
      battle.intro = 0;
      updateIntro(battle);
    }
  }
  sound.play('click');
}
function openForge(uid, pick, slot = -1) {
  if (!active()) return;
  if (!G.byUid(s, uid)) uid = sel ?? G.active(s)[0]?.uid ?? s.roster[0].uid;
  open('forge', 0, { uid, pick: pick ?? (s.bag.length ? 0 : -1), slot });
}
function gearCommand(key, value) {
  const v = view();
  if (!active() || v?.key !== 'forge') return;
  if (key === 'gear-target') return replace({ uid: value, slot: -1 });
  if (key === 'gear-slot') return replace({ slot: value });
  if (key === 'gear-pick') return replace({ pick: value, slot: -1 });
  const changes = {
    'gear-buy': () => G.buyGear(s),
    'gear-equip': () => Gear.equip(s, v.uid, v.pick, value),
    'gear-unequip': () => Gear.unequip(s, v.uid, value),
    'gear-combine': () => Gear.combine(s, v.pick, value),
    'gear-dismantle': () => Gear.dismantle(s, value),
  };
  if (!changes[key]) return;
  const result = act(changes[key]);
  if (!result)
    return nope(
      key === 'gear-buy'
        ? 'Kauf derzeit nicht möglich.'
        : 'Wähle ein freies Fach oder einen anderen Gegenstand.'
    );
  replace({ pick: result.index ?? -1, slot: result.slot ?? -1 });
  const msg = {
    combine: 'geschmiedet',
    equip: 'ausgerüstet',
    swap: 'ausgerüstet',
    unequip: 'abgelegt',
    loot: 'erhalten',
    dismantle: 'zurückgewonnen',
  };
  sound.play(result.kind === 'combine' ? 'forge' : result.kind === 'loot' ? 'loot' : 'equip');
  const item = Gear.ITEMS[result.id];
  if (result.kind === 'dismantle')
    toast(result.parts.map((id) => gearImg(id)).join('') + ' Zerlegt', 'smith', 1100);
  else
    toast(
      gearImg(item.id) + item.name + ' ' + msg[result.kind],
      'smith' + (result.kind === 'combine' ? ' merge' : ''),
      1200
    );
  if (['equip', 'swap', 'combine'].includes(result.kind)) arena.pulse(G.byUid(s, v.uid)?.pos, 'place');
}
function command(key, v) {
  hideTip();
  if (key.startsWith('gear-')) return gearCommand(key, v);
  switch (key) {
    case 'resume':
      return resume();
    case 'home':
      return goHome();
    case 'duels':
      return open('duels');
    case 'more-settings': {
      const pane = scrollPane();
      pane?.scrollBy({ top: pane.clientHeight * 0.8, behavior: options.reduce ? 'instant' : 'smooth' });
      break;
    }
    case 'settings-tab':
      if (view()?.key === 'options') replace({ tab: v, focus: { act: 'settings-tab', v } });
      break;
    case 'setting':
      return choosePreference(v);
    case 'rebind':
      if (KEY_BINDINGS.some((k) => k.action === v)) open(key, v);
      break;
    case 'test-audio': {
      const hint = $('sound-hint'),
        level = v === 'uiTest' ? options.ui : options.sfx;
      if (options.mute || !options.master || !level) {
        hint.textContent = options.mute
          ? 'Schalte „Stumm“ aus, um die Hörprobe zu hören.'
          : !options.master
            ? 'Erhöhe die Gesamtlautstärke für die Hörprobe.'
            : v === 'uiTest'
              ? 'Erhöhe die Lautstärke der Menütöne.'
              : 'Erhöhe die Lautstärke der Kampfeffekte.';
        return;
      }
      sound.play(v);
      break;
    }
    case 'reset-options':
    case 'reset-keys':
      return open(key);
    case 'accept-reset':
      if (v === 'keys') options.keys = preferences().keys;
      else Object.assign(options, preferences());
      refreshPreferences();
      return back();
    case 'accept-sell':
      return sell(v, true);
    case 'boss-trial':
      return tryBoss(v);
    case 'trial-map':
      return replace(view().home ? { key: 'duels', v: 0 } : { key: 'map', v });
    case 'trial-stats':
      return open('stats', 0, { last: view().last });
    case 'stat-tab':
      return replace({ metric: v });
    case 'forge':
      return openForge(v);
    case 'bag-item':
      return openForge(null, v);
    case 'continue-endless': {
      if (!G.endless(s)) return;
      history = [];
      sel = null;
      save();
      close();
      render();
      sound.play('endless', waveAt(s.wave).biome);
      toast(I('crown') + ' Endlosmodus · Welle 16', 'merge');
      break;
    }
    case 'buy':
    case 'buy-modal':
      return buy(v);
    case 'xp': {
      const x = act(() => G.raise(s));
      if (!x) return nope('Du brauchst 4 Gold.');
      if (x.training) {
        sound.play('level');
        toast(I('xp') + ' Training · +' + training(s) + ' % LP und Angriff', 'merge');
        break;
      }
      sound.play(x.levels ? 'level' : 'xp');
      toast(x.levels ? 'Stufe ' + s.level + ' · Ein neuer Teamplatz!' : I('xp') + ' +4 EP');
      break;
    }
    case 'roll': {
      if (act(() => G.reroll(s), true, false)) {
        sound.play('roll');
        $('dock').classList.add('rolled');
      } else nope('Für neue Angebote brauchst du 2 Gold.');
      break;
    }
    case 'lock':
      act(() => {
        s.locked = !s.locked;
        return true;
      });
      sound.play('lock');
      toast(s.locked ? 'Angebot für die nächste Welle gesichert.' : 'Shop entsperrt.');
      break;
    case 'clear':
      select(null);
      break;
    case 'undo':
      undo();
      break;
    case 'speed':
      return choosePreference('speed-' + v);
    case 'mute':
      toggle('mute');
      break;
    case 'fight':
      fight();
      break;
    case 'skip':
      finish();
      break;
    case 'pause':
      togglePause();
      break;
    case 'advance':
      advance(v);
      break;
    case 'toggle':
      toggle(v);
      break;
    case 'back':
      back();
      break;
    case 'inspect':
    case 'unit':
    case 'preview':
    case 'trait':
      open(key, v);
      break;
    case 'team':
    case 'relics':
    case 'income':
    case 'odds':
    case 'options':
    case 'stats':
    case 'help':
      open(key);
      break;
    case 'book':
      open('book', -1);
      break;
    case 'map':
      open('map', s.wave);
      break;
    case 'new':
      open('new', 0, { starter: options.starter, mode: options.mode });
      break;
    case 'mode':
    case 'starter':
      replace({ [key]: v });
      break;
    case 'restart':
      options.mode = view().mode;
      options.starter = view().starter;
      storeOptions();
      startRun(G.fresh(seed(), options.mode, options.starter));
      break;
    case 'files':
      if (canImport()) open(key);
      break;
    case 'download':
      downloadSave();
      break;
    case 'upload':
      $('save-file')?.click();
      break;
    case 'restore': {
      const incoming = view()?.incoming;
      if (!canImport() || !incoming) return;
      // Keep local defaults even when the imported journey uses another team or mode.
      storeOptions();
      const kept = mergeJournal(incoming.journal);
      startRun(incoming.run);
      if (saved && kept) toast('Spielstand geladen · Welle ' + (s.wave + 1));
      else toast('Spielstand geladen. Der Browser blockiert das Speichern.', 'error', 4300);
      break;
    }
    case 'dex':
      open('dex', v, { star: journal.found[v] || 1 });
      break;
    case 'alltraits':
      open('trait', traits(s.roster).sort((a, b) => b.count - a.count)[0].id);
      break;
    case 'stage':
      replace({ star: v });
      break;
    case 'pick-trait':
    case 'route':
    case 'view-wave':
    case 'stat-side':
    case 'topic':
    case 'filter':
      replace({ v });
      break;
    case 'choose-unit':
      close();
      select(v);
      break;
    case 'sell-unit':
      sell(v);
      break;
    case 'sell':
      sell(sel);
      break;
    case 'switch': {
      const u = G.byUid(s, sel);
      if (!u) return;
      const bench = u.pos >= FIELD;
      const target = bench ? G.firstField(s, u.id) : G.firstBench(s);
      if (target === -1)
        return nope(
          bench
            ? 'Team voll. Tippe auf ein Monster zum Tauschen.'
            : 'Bank voll. Tippe auf ein Monster zum Tauschen.'
        );
      reposition(sel, target);
      break;
    }
  }
}

function hit(e, drop = false) {
  const el = document.elementFromPoint(e.clientX, e.clientY);
  if (!el) return -1;
  const slot = el.closest('[data-slot]');
  if (slot) return +slot.dataset.slot;
  if (el === $('arena')) return arena.hit(e.clientX, e.clientY, drop);
  return -1;
}
function resetDrag() {
  gesture = null;
  arena.drag = null;
  arena.itemDrag = false;
  $('drag').classList.remove('carrying-gear');
  arena.hover = -1;
  arena.last = -999;
  const el = $('drag');
  el.hidden = true;
  el.innerHTML = '';
  for (const slot of $all('.slot')) slot.classList.remove('dragged', 'aim');
  game.classList.remove('dragging');
}
function begin(e) {
  if (!e.isPrimary || e.button !== 0 || !active() || !modal.hidden) return;
  const quick = e.target.closest('[data-gear-index]');
  if (quick) {
    hideTip();
    gesture = {
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      bag: +quick.dataset.gearIndex,
      dragging: false,
    };
    quick.setPointerCapture?.(e.pointerId);
    return;
  }
  if (e.target !== $('arena') && !e.target.closest('[data-slot]')) return;
  const pos = hit(e, false);
  hideTip();
  const u = pos < FIELD ? arena.board.get(pos) : G.find(s, pos);
  gesture = { pointer: e.pointerId, x: e.clientX, y: e.clientY, pos, uid: u?.uid, dragging: false };
  if (e.target.setPointerCapture)
    try {
      e.target.setPointerCapture(e.pointerId);
    } catch {}
}
function moving(e) {
  if (!gesture) {
    pointerHints(e);
    return;
  }
  const a = gesture;
  if (a.pointer !== e.pointerId || (a.bag == null && !(a.uid > 0))) return;
  if (!a.dragging && Math.hypot(e.clientX - a.x, e.clientY - a.y) < (e.pointerType === 'touch' ? 9 : 5))
    return;
  if (!a.dragging) {
    const el = $('drag');
    if (a.bag != null) {
      el.style.width = clamp(arena.d * 0.56, 36, 82) + 'px';
      el.innerHTML = gearImg(s.bag[a.bag]);
      el.classList.add('carrying-gear');
      arena.itemDrag = true;
    } else {
      const u = G.byUid(s, a.uid);
      if (!u) return resetDrag();
      arena.drag = a.uid;
      el.style.width = arena.d + 'px';
      el.innerHTML = img(u.id, u.star);
      $('bench')
        .querySelector('[data-uid="' + a.uid + '"]')
        ?.classList.add('dragged');
    }
    a.dragging = true;
    game.classList.add('dragging');
    el.hidden = false;
  }
  e.preventDefault();
  const dest = hit(e, a.bag == null);
  arena.hover = dest;
  arena.last = -999;
  for (const slot of $all('.slot')) slot.classList.toggle('aim', +slot.dataset.slot === dest);
  $('drag').style.transform = 'translate3d(' + e.clientX + 'px,' + e.clientY + 'px,0) translate(-50%,-68%)';
}
function drop(e) {
  if (!gesture || e.pointerId !== gesture.pointer) return;
  const a = gesture;
  const dest = hit(e, a.dragging && a.bag == null);
  resetDrag();
  if (!active() || !modal.hidden) return;
  if (a.bag != null) {
    if (!a.dragging) return;
    const source = e.target.closest?.('[data-gear-index]');
    const stopDragClick = (ev) => {
      if (ev.detail) ev.stopImmediatePropagation();
    };
    source?.addEventListener('click', stopDragClick, { once: true, capture: true });
    setTimeout(() => source?.removeEventListener('click', stopDragClick, true), 0);
    const hero = G.find(s, dest),
      over = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-gear-index]');
    if (over && +over.dataset.gearIndex !== a.bag) {
      const result = act(() => Gear.combine(s, a.bag, +over.dataset.gearIndex));
      if (!result) return nope('Zwei Grundteile ergeben einen Gegenstand.');
      toast(gearImg(result.id) + Gear.ITEMS[result.id].name + ' geschmiedet', 'merge');
      sound.play('forge');
      return;
    }
    if (!hero) return nope('Ziehe das Item auf ein eigenes Monster.');
    if (hero.gear.length === 3) return openForge(hero.uid, a.bag);
    const result = act(() => Gear.equip(s, hero.uid, a.bag));
    if (result) {
      arena.pulse(hero.pos);
      sound.play('equip');
      toast(gearImg(result.id) + C[hero.id].name + ' trägt ' + Gear.ITEMS[result.id].name, '', 1500);
    }
    return;
  }
  if (a.dragging) {
    if (dest >= 0) reposition(a.uid, dest);
  } else if (dest === a.pos || Math.hypot(e.clientX - a.x, e.clientY - a.y) < 7) {
    focusCell(a.pos);
  }
}
document.addEventListener('pointerdown', (e) => {
  sound.unlock();
  begin(e);
});
document.addEventListener('pointermove', moving, { passive: false });
document.addEventListener('pointerup', drop);
document.addEventListener('pointercancel', resetDrag);
window.addEventListener('blur', () => {
  resetDrag();
  hideTip();
});
window.addEventListener('resize', () => {
  hideTip();
  resetDrag();
});
document.addEventListener('visibilitychange', () => {
  if (options.pauseHidden && document.hidden && battle && !battle.paused) togglePause();
});
document.addEventListener('pointerout', (e) => {
  if (!e.relatedTarget) {
    hideTip();
    arena.hover = -1;
  }
});
document.addEventListener('contextmenu', (e) => {
  if (!modal.hidden || !active()) return;
  const shop = e.target.closest('[data-preview]');
  if (shop) {
    e.preventDefault();
    resetDrag();
    open('inspect', +shop.dataset.preview);
    return;
  }
  const pos = hit(e),
    u = pos < FIELD ? arena.board.get(pos) : G.find(s, pos);
  if (u) {
    e.preventDefault();
    resetDrag();
    open('unit', u.uid);
  }
});
document.addEventListener('click', (e) => {
  if (e.target === arena.canvas && modal.hidden && battle && !battle.intro) {
    const uid = arena.liveHit(e.clientX, e.clientY);
    if (uid != null) open('unit', uid);
    return;
  }
  if (e.target === modal) {
    back();
    return;
  }
  const b = e.target.closest('button');
  if (!b || b.disabled || (!modal.hidden && !modal.contains(b))) return;
  if (e.detail === 0 && (b.dataset.slot || b.dataset.pos)) {
    focusCell(+(b.dataset.slot || b.dataset.pos));
    return;
  }
  if (!b.dataset.act) return;
  const raw = b.dataset.v,
    v = raw !== undefined && Number.isFinite(+raw) ? +raw : raw;
  command(b.dataset.act, v);
});
function rebind(event) {
  if (view()?.key !== 'rebind') return;
  const result = assignKey(options.keys, view().v, event);
  if (result.error) {
    $('bad-key').textContent = result.error;
    $('key-input').value = '';
    return;
  }
  options.keys = result.keys;
  refreshPreferences();
  back();
}
modal.addEventListener('input', (e) => {
  const el = e.target;
  // Mobile keyboards often send text through input, without a usable keydown.
  if (el.id === 'key-input' && !e.isComposing && el.value) return rebind({ key: el.value });
  if (el.type !== 'range' || !validPreference(el.name, +el.value)) return;
  options[el.name] = +el.value;
  el.style.setProperty('--value', el.value + '%');
  el.nextElementSibling.textContent = el.value + ' %';
  if (el.name === 'grid') {
    if (!home) {
      arena.drawFloor();
      arena.last = -999;
    }
  } else if (options.mute && +el.value > 0) {
    options.mute = false;
    modal.querySelector('[data-v="mute"]')?.setAttribute('aria-pressed', 'false');
    syncSound();
  } else {
    audio();
    soundHint();
  }
  storeOptions();
});
modal.addEventListener('change', (e) => {
  if (e.target.name === 'sfx' || e.target.name === 'ui') sound.play(e.target.name + 'Test');
  if (e.target.id === 'save-file') previewSave(e.target);
});
function syncFullscreen() {
  if (home) syncTitleTools();
  modal
    .querySelector('[data-v="full"]')
    ?.setAttribute(
      'aria-pressed',
      String(!!(document.fullscreenElement || document.webkitFullscreenElement))
    );
}
document.addEventListener('fullscreenchange', syncFullscreen);
document.addEventListener('webkitfullscreenchange', syncFullscreen);
document.addEventListener('keydown', (e) => {
  if (view()?.key === 'rebind' && e.key !== 'Escape' && e.key !== 'Tab') {
    if (
      e.isComposing ||
      ['Shift', 'Unidentified', 'Process'].includes(e.key) ||
      (e.key === 'Enter' && e.target.closest?.('button'))
    )
      return;
    if (!e.altKey && !e.ctrlKey && !e.metaKey) e.preventDefault();
    rebind(e);
    return;
  }
  if (e.metaKey || e.altKey || e.ctrlKey) {
    if (e.key.toLowerCase() === 'z' && modal.hidden && active() && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      undo();
    }
    return;
  }
  sound.unlock();
  if (e.key === 'Escape') {
    if (gesture) {
      resetDrag();
      return;
    }
    if (!modal.hidden) back();
    else if (battle) togglePause();
    else if (!home) select(null);
    return;
  }
  if (!modal.hidden) {
    if (e.key === 'Tab') {
      const els = $all('button:not(:disabled),input,summary', modal).filter((el) => el.offsetWidth);
      const from = document.activeElement;
      if (e.shiftKey && (from === els[0] || !els.includes(from))) {
        e.preventDefault();
        els.at(-1)?.focus();
      } else if (!e.shiftKey && from === els.at(-1)) {
        e.preventDefault();
        els[0]?.focus();
      }
    }
    return;
  }
  if (e.repeat || gesture) return;
  const k = e.key.toLowerCase();
  const action = actionFor(options.keys, e);
  if (home) {
    if (k === 'enter' && !e.target.closest?.('button')) {
      e.preventDefault();
      resume();
      return;
    }
    if (k === ' ' && e.target.closest?.('button')) return;
    if (['book', 'options', 'mute', 'help'].includes(action)) {
      e.preventDefault();
      command(action);
    }
    return;
  }
  if (!battle && /^[1-5]$/.test(k)) {
    buy(+k - 1);
    return;
  }
  if (!action) return;
  if (battle && !['fight', 'options', 'mute', 'book', 'help', 'map'].includes(action)) return;
  e.preventDefault();
  if (action === 'fight' && battle) togglePause();
  else command(action);
});
async function start() {
  audio();
  showTitle(s, hasRun);
  scene();
  modalRender();
  const art = $('title-screen').querySelector('.title-art img');
  await Promise.race([
    Promise.all([document.fonts.ready, art.decode().catch(() => {})]),
    new Promise((resolve) => setTimeout(resolve, 2500)),
  ]);
  $('entry').hidden = true;
  if (!home || navigator.connection?.saveData) return;
  const needed = [...s.roster, ...s.shop.filter((i) => i != null).map((id) => ({ id, star: 1 }))].map((u) =>
    sprite(u.id, u.star)
  );
  preload([BIOMES[waveAt(s.wave).biome].key, ...needed]);
}

start();
