/* The concept editor: state, rendering and every action.
   Drag and resize live in dnd.js, data in model.js, block cards in blocks.js. */
import { S } from '../js/core.js';
import { DEFS, SOURCES, ROLES, icon, esc, renderCard, blockName, sourceOf, defaultTitle } from './blocks.js';
import * as M from './model.js';
import { initDnd } from './dnd.js';
import { initScene } from './scene.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const h = (tag, cls = '', html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const EASE = 'cubic-bezier(.2,.8,.2,1)';
const SPRING = 'cubic-bezier(.2,.9,.25,1.15)';
const mac = /Mac|iP(hone|ad)/.test(navigator.platform);
const MOD = mac ? '⌘' : 'Ctrl ';
const mqMobile = matchMedia('(max-width: 999px)');
const mqNarrow = matchMedia('(max-width: 699px)');

let saved = M.load() || M.defaults();
let state = M.clone(saved);
const ui = { view: state.views[0].id, tab: 0, sel: null, mode: 'edit', device: 'desktop', theme: 'dark', peek: 'draft', unlocked: new Set(), attempted: false, renaming: null, sheet: null };
const past = [], future = [], cache = new Map();
let lastMerge = null, lastMergeAt = 0, dnd, scene, resizeBase = null, resizePending = null, menuFrom = null, sheetFrom = null, toastTimer = 0, resetArmed = 0;

const win = $('#ed-win'), bar = $('#ed-bar'), palette = $('#ed-palette'), canvas = $('#ed-canvas'), insp = $('#ed-insp');
const savebar = $('#ed-savebar'), seldock = $('#ed-seldock'), nav = $('#ed-nav'), menu = $('#ed-menu'), sheet = $('#ed-sheet'), scrim = $('#ed-scrim');
const dialog = $('#ed-dialog'), live = $('#ed-live'), toastEl = $('#ed-toast');

/* ---------- where we are ---------- */
const shown = () => (ui.mode === 'preview' && ui.peek === 'members' ? saved : state);
const viewOf = (st = state) => st.views.find(v => v.id === ui.view) || st.views[0];
const tabOf = (st = state) => { const v = viewOf(st); return v.tabs[Math.min(ui.tab, v.tabs.length - 1)]; };
const rowsNow = () => tabOf().rows;
const find = id => (id ? M.locate(rowsNow(), id) : null);
const isMobile = () => mqMobile.matches;
const isStack = () => ui.device === 'phone' || mqNarrow.matches;
const editing = () => ui.mode === 'edit';
const locked = type => { const s = sourceOf(type); return !!s.locked && !ui.unlocked.has(s.id); };
const dirty = () => JSON.stringify(state) !== JSON.stringify(saved);
const roleName = id => ROLES.find(r => r[0] === id)?.[1] || '';
const viewIcon = v => (v.who === 'roles' ? 'lock' : v.web ? 'globe' : 'roles');
const viewSub = v => (v.who === 'roles' ? v.roles.map(roleName).join(', ') || 'Only Manage Server' : v.web ? (v.hide ? 'Web only' : 'All members and the web') : 'All members');

function announce(msg) { live.textContent = ''; requestAnimationFrame(() => { live.textContent = msg; }); }
function toast(msg, undoable = false) {
  clearTimeout(toastTimer);
  toastEl.innerHTML = `<span>${esc(msg)}</span>${undoable ? '<button type="button" data-act="undo">Undo</button>' : ''}`;
  toastEl.classList.add('on');
  toastTimer = setTimeout(() => toastEl.classList.remove('on'), 4200);
  announce(msg);
}

/* ---------- history ---------- */
const snap = () => ({ s: JSON.stringify(state), view: ui.view, tab: ui.tab });
function mutate(fn, merge = null) {
  const before = snap();
  fn();
  if (JSON.stringify(state) === before.s) return false;
  const now = Date.now();
  if (!(merge && merge === lastMerge && now - lastMergeAt < 1500)) { past.push(before); if (past.length > 100) past.shift(); }
  lastMerge = merge; lastMergeAt = now; future.length = 0;
  toastEl.classList.remove('on');
  return true;
}
function travel(from, to, word) {
  const s = from.pop();
  if (!s) return;
  to.push(snap());
  toastEl.classList.remove('on');     // its Undo belongs to the step that was just taken
  state = JSON.parse(s.s); ui.view = s.view; ui.tab = s.tab; ui.renaming = null; lastMerge = null;
  applyColor(); render();
  announce(word);
}
const undo = () => travel(past, future, 'Undone');
const redo = () => travel(future, past, 'Redone');

function fix() {
  const st = shown();
  if (!st.views.some(v => v.id === ui.view)) ui.view = st.views[0].id;
  ui.tab = Math.max(0, Math.min(ui.tab, viewOf(st).tabs.length - 1));
  if (ui.sel && !find(ui.sel)) ui.sel = null;
}

/* ---------- FLIP ---------- */
const board = $('#ed-board'), tabsEl = $('.ed-tabs', board), rowsEl = $('.ed-rows', board), bezel = $('.ed-bezel', board);
function flip(change, animate = true) {
  if (!animate || S.reduce) return change();
  const first = new Map($$('[data-flip]', rowsEl).map(e => [e.dataset.flip, e.getBoundingClientRect()]));
  change();
  const els = $$('[data-flip]', rowsEl);
  els.forEach(e => e.getAnimations().forEach(a => a.id === 'flip' && a.cancel()));
  const last = els.map(e => e.getBoundingClientRect());
  els.forEach((e, i) => {
    const a = first.get(e.dataset.flip), b = last[i];
    let frames;
    if (!a) frames = [{ opacity: 0, transform: 'scale(.82) translateY(14px)' }, { opacity: 1, transform: 'none' }];
    else {
      const dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(a.width - b.width) < 1) return;
      frames = [{ transform: `translate(${dx}px,${dy}px)`, width: a.width + 'px' }, { transform: 'none', width: b.width + 'px' }];
    }
    e.animate(frames, { duration: 440, easing: a ? EASE : SPRING }).id = 'flip';
  });
}

/* ---------- static chrome ---------- */
function buildBar() {
  bar.innerHTML = `
    <div class="ed-bar-l">
      <a class="ed-logo" href="../" title="Back to the story"><img src="../assets/stoop-mark.svg" width="30" height="30" alt="Stoop, back to the story"></a>
      <span class="ed-server">Pixel Raiders</span><span class="ed-slash" aria-hidden="true">/</span>
      <button type="button" class="ed-viewbtn" data-act="views" data-fk="views" aria-haspopup="menu" aria-expanded="false"></button>
    </div>
    <div class="ed-bar-c">
      <div class="ed-seg" role="group" aria-label="Mode">
        <button type="button" data-act="mode" data-v="edit" data-fk="m-edit">${icon('pencil', 15)}<span>Edit</span></button>
        <button type="button" data-act="mode" data-v="preview" data-fk="m-preview">${icon('eye', 15)}<span>Preview</span></button>
      </div>
    </div>
    <div class="ed-bar-r">
      <div class="ed-seg ed-devseg" role="group" aria-label="Screen">
        <button type="button" data-act="device" data-v="desktop" data-fk="d-desktop" aria-label="Desktop" title="Desktop">${icon('monitor', 17)}</button>
        <button type="button" data-act="device" data-v="phone" data-fk="d-phone" aria-label="Phone" title="Phone">${icon('phone', 17)}</button>
      </div>
      <button type="button" class="ed-ib" data-act="undo" data-fk="undo" aria-label="Undo" title="Undo (${MOD}Z)">${icon('undo')}</button>
      <button type="button" class="ed-ib" data-act="redo" data-fk="redo" aria-label="Redo" title="Redo (⇧${MOD}Z)">${icon('redo')}</button>
      <button type="button" class="ed-ib ed-wide" data-act="keys" data-fk="keys" aria-label="Keyboard shortcuts" title="Keyboard shortcuts">${icon('keys')}</button>
      <button type="button" class="ed-btn ed-wide ed-resetbtn" data-act="reset" data-fk="reset">${icon('reset', 16)}<span>Reset demo</span></button>
      <a class="ed-btn ed-wide ed-closebtn" href="../">${icon('x', 16)}<span>Close</span></a>
      <button type="button" class="ed-ib ed-narrow" data-act="more" data-fk="more" aria-label="More options" aria-haspopup="menu" aria-expanded="false">${icon('more')}</button>
    </div>`;
}
function buildPalette() {
  palette.innerHTML = `
    <div class="ed-search">${icon('search', 16)}<input type="search" id="ed-q" data-fk="q" placeholder="Find a block" aria-label="Find a block" autocomplete="off" spellcheck="false"><kbd aria-hidden="true">/</kbd></div>
    <div class="ed-cat">${SOURCES.map(src => `
      <section class="ed-group" data-src="${src.id}">
        <div class="ed-group-head"><h3>${esc(src.label)}</h3>${src.locked ? `<button type="button" class="ed-unlock" data-act="unlock" data-v="${src.id}" data-fk="un-${src.id}"></button>` : ''}</div>
        <ul>${Object.entries(DEFS).filter(([, d]) => d.src === src.id).map(([type, d], i) => `
          <li><button type="button" class="ed-item" data-type="${type}" data-fk="pal-${type}" style="--i:${i}">
            <span class="ed-item-ic">${icon(type, 19)}</span>
            <span class="ed-item-txt"><b>${esc(d.name)}</b><small></small></span>
            <span class="ed-item-add">${icon('plus', 16)}</span>
          </button></li>`).join('')}</ul>
      </section>`).join('')}
      <p class="ed-none" hidden></p>
    </div>`;
  $('#ed-q', palette).addEventListener('input', filterPalette);
  $('#ed-q', palette).addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const first = $$('.ed-item', palette).find(i => !i.parentElement.hidden && !i.closest('.ed-group').hidden && !locked(i.dataset.type));
    if (first && e.target.value.trim()) { e.preventDefault(); addBlock(first.dataset.type); }
  });
}
function renderPalette() {
  for (const src of SOURCES) {
    const open = !src.locked || ui.unlocked.has(src.id);
    const group = $(`[data-src="${src.id}"]`, palette);
    group.classList.toggle('locked', !open);
    const un = $('.ed-unlock', group);
    if (un) { un.textContent = open ? 'Added (demo)' : `Pretend to add ${src.label}`; un.setAttribute('aria-pressed', open); }
    for (const item of $$('.ed-item', group)) {
      item.setAttribute('aria-disabled', !open);
      $('small', item).textContent = open ? DEFS[item.dataset.type].desc : `Add ${src.label} to your server to use this.`;
      $('.ed-item-add', item).innerHTML = icon(open ? 'plus' : 'lock', 16);
    }
  }
}
function filterPalette() {
  const q = $('#ed-q', palette).value.trim().toLowerCase();
  let any = false;
  for (const group of $$('.ed-group', palette)) {
    const label = SOURCES.find(s => s.id === group.dataset.src).label.toLowerCase();
    let n = 0;
    for (const item of $$('.ed-item', group)) {
      const d = DEFS[item.dataset.type];
      const hit = !q || (d.name + ' ' + d.desc + ' ' + label).toLowerCase().includes(q);
      item.parentElement.hidden = !hit; if (hit) n++;
    }
    group.hidden = !n; any ||= n > 0;
  }
  const none = $('.ed-none', palette);
  none.hidden = any; none.textContent = any ? '' : `No blocks match “${$('#ed-q', palette).value.trim()}”.`;
}

/* ---------- bar, toolrow ---------- */
function renderBar() {
  const v = viewOf(shown());
  $('.ed-viewbtn', bar).innerHTML = `${icon(viewIcon(v), 16)}<span>${esc(v.name || 'Untitled')}</span>${icon('chevron', 14)}`;
  $('.ed-viewbtn', bar).setAttribute('aria-label', `View: ${v.name || 'Untitled'}. Switch view`);
  $$('[data-act="mode"]', bar).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === ui.mode));
  $$('[data-act="device"]', bar).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === ui.device));
  $('[data-act="undo"]', bar).disabled = !past.length;
  $('[data-act="redo"]', bar).disabled = !future.length;
}
function renderToolrow() {
  const v = viewOf(shown());
  const left = $('#ed-toolrow-l');
  left.innerHTML = editing()
    ? (v.tabbed ? `<span class="ed-crumb">${icon(viewIcon(v), 14)}${esc(viewSub(v))}</span>` : `<button type="button" class="ed-btn ed-ghostbtn" data-act="split" data-fk="split">${icon('plus', 15)}<span>Split into tabs</span></button>`)
    : `<div class="ed-seg ed-peek" role="group" aria-label="Which board to preview">
        <button type="button" data-act="peek" data-v="draft" data-fk="pk-d" aria-pressed="${ui.peek === 'draft'}">Your draft</button>
        <button type="button" data-act="peek" data-v="members" data-fk="pk-m" aria-pressed="${ui.peek === 'members'}">Members see</button></div>`;
  $$('[data-act="theme"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === ui.theme));
}

/* ---------- board ---------- */
function slotFor(b) {
  let c = cache.get(b.id);
  if (!c) {
    const el = h('div', 'ed-slot');
    el.dataset.id = el.dataset.flip = b.id; el.dataset.fk = 'slot-' + b.id;
    el.append(h('div', 'ed-card'), h('div', 'ed-badges'));
    c = { el, sig: '' }; cache.set(b.id, c);
  }
  const sig = JSON.stringify([b.type, b.title, b.card, b.height, b.o]);
  if (sig !== c.sig) {
    c.sig = sig; c.expanded = false;
    const card = renderCard(b);
    const cd = $('[data-countdown]', card);
    if (cd) cd.textContent = $('[data-countdown]')?.textContent || 'Starts in 2d 4h';
    $('.ed-card', c.el).replaceChildren(card);
  }
  c.block = b;
  return c.el;
}
function decorate(el, b, row, ph) {
  const bad = M.problems(b), edit = editing();
  el.style.setProperty('--span', b.span);
  el.classList.toggle('ph', ph === b.id);
  el.classList.toggle('sel', edit && !ph && ui.sel === b.id);
  el.classList.toggle('bad', edit && ui.attempted && bad.length > 0);
  $('.ed-card', el).inert = edit;
  if (edit) {
    el.tabIndex = 0; el.setAttribute('role', 'group');
    el.setAttribute('aria-label', `${blockName(b)} block, width ${M.SPAN_LABEL[b.span] || b.span + ' of 12'}${bad.length ? ', needs setup' : ''}${ui.sel === b.id ? ', selected' : ''}`);
    el.setAttribute('aria-describedby', 'ed-slot-help');
  } else { el.removeAttribute('tabindex'); el.removeAttribute('role'); el.removeAttribute('aria-label'); el.removeAttribute('aria-describedby'); }
  $('.ed-badges', el).innerHTML = !edit ? '' : (b.hl ? `<span class="ed-badge hl" title="Highlighted in link previews">${icon('star', 12)}</span>` : '')
    + (bad.length ? `<span class="ed-badge need">${ui.attempted ? 'Needs a fix' : 'Set up'}</span>` : '');
  /* tools and handles only for the selected block */
  const want = edit && !ph && ui.sel === b.id;
  const old = $(':scope > .ed-tools', el);
  /* a finger may be on the grip or a handle: detaching it mid-gesture would lose the touch */
  const held = !!dnd?.active;
  if (held && !want) { $$(':scope > .ed-tools, :scope > .ed-h', el).forEach(n => { n.hidden = true; }); el.dataset.tools = ''; return; }
  const stack = isStack(), all = stack ? [] : M.allowedSpans(row, b), spans = all.length > 1 ? all : [], name = esc(blockName(b));
  const can = dir => { const copy = M.clone(rowsNow()); return stack ? M.moveLinear(copy, b.id, dir) : M.move(copy, b.id, dir); };
  /* rebuild only when something in it changed, so it does not pop on every keystroke */
  const sig = want ? JSON.stringify([name, spans, b.span, stack, row.indexOf(b) === row.length - 1, ['left', 'up', 'down', 'right'].map(can)]) : '';
  if (want && old && el.dataset.tools === sig) return;
  el.dataset.tools = sig;
  $$(held ? ':scope > .ed-tools' : ':scope > .ed-tools, :scope > .ed-h', el).forEach(n => n.remove());
  if (!want) return;
  const mv = dir => `<button type="button" data-act="mv" data-v="${dir}" data-fk="mv-${dir}" aria-label="Move ${dir}" title="Move ${dir} (arrow ${dir})" ${can(dir) ? '' : 'disabled'}>${icon(dir, 15)}</button>`;
  const tools = h('div', old ? 'ed-tools still' : 'ed-tools', `
    <button type="button" class="ed-grip" tabindex="-1" aria-hidden="true" title="Drag to move">${icon('grip', 15)}<span>${name}</span></button>
    ${spans.length ? `<div class="ed-widths" role="group" aria-label="Width">${spans.map(s => `<button type="button" data-act="width" data-v="${s}" data-fk="tw-${s}" aria-pressed="${s === b.span}">${M.SPAN_LABEL[s]}</button>`).join('')}</div>` : ''}
    <div class="ed-moves">${stack ? '' : mv('left')}${mv('up')}${mv('down')}${stack ? '' : mv('right')}</div>
    <button type="button" data-act="dup" data-fk="t-dup" aria-label="Duplicate" title="Duplicate (${MOD}D)">${icon('copy', 15)}</button>
    <button type="button" data-act="del" data-fk="t-del" aria-label="Remove" title="Remove (Delete)">${icon('trash', 15)}</button>`);
  tools.setAttribute('role', 'toolbar'); tools.setAttribute('aria-label', blockName(b) + ' tools');
  el.append(tools);
  if (spans.length && !$(':scope > .ed-h-w', el)) {
    const side = row.indexOf(b) === row.length - 1 ? 'left' : 'right';
    const w = h('span', 'ed-h ed-h-w ' + side, `<b></b>`); w.dataset.side = side; w.setAttribute('aria-hidden', 'true'); el.append(w);
  }
  if ($(':scope > .ed-h-h', el)) return;
  const hh = h('span', 'ed-h ed-h-h', '<b></b>'); hh.setAttribute('aria-hidden', 'true'); el.append(hh);
}
/* a saved view limited to roles, with no role picked: members get nothing of it */
const unseen = () => { const v = viewOf(shown()); return !editing() && ui.peek === 'members' && v.who === 'roles' && !v.roles.length; };
function renderTabs() {
  const v = viewOf(shown()), edit = editing();
  tabsEl.hidden = !v.tabbed || unseen();
  if (!v.tabbed) { tabsEl.innerHTML = ''; return; }
  /* keep what is being typed if something else re-renders the tabs */
  const input = $('.ed-rename', tabsEl), typed = input?.dataset.tab === ui.renaming ? input.value : null;
  tabsEl.innerHTML = `<div class="ed-tablist" role="tablist" aria-label="Board tabs">${v.tabs.map((t, i) => {
    const on = i === ui.tab, name = t.name || 'Untitled';
    if (edit && ui.renaming === t.id) return `<span class="ed-tab on" data-tabdrop="${i}"><input class="ed-rename" data-fk="rename" data-tab="${t.id}" value="${esc(typed ?? t.name)}" maxlength="40" aria-label="Tab name" size="10"></span>`;
    return `<span class="ed-tab${on ? ' on' : ''}" data-tabdrop="${i}"><button type="button" role="tab" data-act="tab" data-v="${i}" data-fk="tab-${t.id}" aria-selected="${on}"${edit && on ? ' title="Click again to rename"' : ''}>${esc(name)}</button>${edit && on ? `<button type="button" class="ed-tab-x" data-act="tab-x" data-v="${i}" data-fk="tabx" aria-label="Remove tab ${esc(name)}">${icon('x', 11)}</button>` : ''}</span>`;
  }).join('')}</div>${edit ? `<button type="button" class="ed-tab-add" data-act="tab-add" data-fk="tab-add" ${v.tabs.length >= M.MAX_TABS ? `disabled title="${M.MAX_TABS} tabs is the most"` : ''}>${icon('plus', 13)}Tab</button>` : ''}`;
}
function renderBoard({ rows, ph, animate = true } = {}) {
  const st = shown(), secret = unseen();
  rows ||= secret ? [] : tabOf(st).rows;
  board.dataset.theme = ui.theme;
  renderTabs();
  flip(() => {
    /* move only what moved, so a focused block keeps focus and the canvas keeps its scroll position */
    rowsEl.style.minHeight = rowsEl.offsetHeight + 'px';
    rows.forEach((row, ri) => {
      let el = rowsEl.children[ri];
      if (!el) { el = h('div', 'ed-row'); rowsEl.append(el); }
      el.dataset.ri = ri;
      row.forEach((b, ci) => {
        const s = slotFor(b);
        s.hidden = false;
        if (el.children[ci] !== s) el.insertBefore(s, el.children[ci] || null);
        decorate(s, b, row, ph);
      });
    });
    const keep = new Set(rows.flat().map(b => b.id));
    for (const s of $$('.ed-slot', rowsEl)) {
      const current = cache.get(s.dataset.id)?.el === s;
      if (current && keep.has(s.dataset.id)) continue;
      /* a touch drag keeps sending its events to the slot it started on, so that
         node stays in the document, hidden, until the finger lifts */
      if (current && dnd?.active) { s.hidden = true; board.append(s); }
      else s.remove();
    }
    if (!dnd?.active) $$(':scope > .ed-slot', board).forEach(s => s.remove());
    while (rowsEl.children.length > rows.length) rowsEl.removeChild(rowsEl.lastElementChild);
    $('.ed-empty', board).hidden = rows.length > 0;
    $('.ed-empty span', board).hidden = !editing();
    $('.ed-empty p', board).textContent = secret ? 'Only Manage Server sees this view.' : !editing() ? 'Nothing on this board yet.' : isMobile() ? 'Tap “Add block” to start.' : 'Drag a block here, or click one on the left to add it.';
    rowsEl.style.minHeight = '';
    measure();
  }, animate);
  placeTools();
}
/* "Show more" for blocks that do not fit their height */
function measure() {
  for (const slot of $$('.ed-slot', rowsEl)) {
    const c = cache.get(slot.dataset.id), sb = $('.sb', slot);
    if (!c || !sb) continue;
    let more = $('.ed-showmore', slot);
    const limited = c.block.height !== 'none' && !c.expanded;
    sb.classList.toggle('ed-open', !limited);
    const over = limited && sb.scrollHeight > sb.clientHeight + 6;
    sb.classList.toggle('ed-over', over);
    if ((over || c.expanded) && !more) { more = h('button', 'ed-showmore sb-btn'); more.type = 'button'; more.dataset.act = 'more-block'; $('.ed-card', slot).append(more); }
    if (more) { if (!over && !c.expanded) more.remove(); else more.textContent = c.expanded ? 'Show less' : 'Show more'; }
  }
}
function placeTools() {
  const tools = $('.ed-tools', rowsEl);
  if (!tools || isMobile()) return;
  const slot = tools.parentElement, max = rowsEl.clientWidth;
  tools.style.left = Math.min(0, max - (slot.offsetLeft + tools.offsetWidth)) + 'px';
}

/* ---------- inspector ---------- */
const sw = (label, on, attrs, note = '', off = false) => `<div class="ed-switchrow"><span>${esc(label)}</span><button type="button" role="switch" class="ed-switch" aria-checked="${!!on}" aria-label="${esc(label)}" ${attrs} ${off ? 'disabled' : ''}><i></i></button></div>${note ? `<p class="ed-hintline">${esc(note)}</p>` : ''}`;
const seg = (label, items, cur, act, cls = '') => `<div class="ed-field"><span>${esc(label)}</span><div class="ed-seg ed-seg-fill ${cls}" role="group" aria-label="${esc(label)}">${items.map(([v, t]) => `<button type="button" data-act="${act}" data-v="${v}" data-fk="${act}-${v}" aria-pressed="${String(v) === String(cur)}">${esc(t)}</button>`).join('')}</div></div>`;
const hint = t => (t ? `<small>${esc(t)}</small>` : '');

function fieldHTML(b, f) {
  const v = b.o[f.k], bad = ui.attempted && M.problems(b).some(p => p.k === f.k);
  const err = `<em>${f.type === 'options' ? 'Add at least two options.' : f.type === 'roles' ? 'Pick at least one role.' : 'Fill this in.'}</em>`;
  const wrap = inner => `<label class="ed-field${bad ? ' bad' : ''}" data-field="${f.k}"><span>${esc(f.label)}</span>${inner}${hint(f.hint)}${err}</label>`;
  const attrs = `data-o="${f.k}" data-fk="o-${f.k}"`;
  switch (f.type) {
    case 'toggle': return sw(f.label, v, `data-act="o-toggle" data-k="${f.k}" data-fk="o-${f.k}"`);
    case 'textarea': return wrap(`<textarea ${attrs} rows="2" maxlength="300">${esc(v)}</textarea>`);
    case 'select': return wrap(`<select ${attrs}>${f.options.map(([o, t]) => `<option value="${esc(o)}"${o === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`);
    case 'seg': return seg(f.label, f.options, v, 'o-seg', 'k-' + f.k).replace(/data-act="o-seg"/g, `data-act="o-seg" data-k="${f.k}"`);
    case 'number': return wrap(`<input ${attrs} type="number" inputmode="numeric" min="${f.min}" max="${f.max}" value="${esc(v)}">`);
    case 'options': return `<fieldset class="ed-field${bad ? ' bad' : ''}" data-field="${f.k}"><legend>${esc(f.label)} <i>${v.length}/10</i></legend>${v.map((o, i) => `
      <div class="ed-optrow"><input data-opt="${i}" data-fk="opt-${i}" value="${esc(o.label)}" maxlength="80" placeholder="Option ${i + 1}" aria-label="Option ${i + 1}">
      <button type="button" class="ed-ib" data-act="opt-x" data-v="${i}" data-fk="optx-${i}" aria-label="Remove option ${i + 1}" ${v.length <= 2 ? 'disabled' : ''}>${icon('x', 14)}</button></div>`).join('')}
      <button type="button" class="ed-add" data-act="opt-add" data-fk="opt-add" ${v.length >= 10 ? 'disabled' : ''}>${icon('plus', 14)}Add option</button>${err}</fieldset>`;
    case 'roles': return `<fieldset class="ed-field${bad ? ' bad' : ''}" data-field="${f.k}"><legend>${esc(f.label)} <i>${v.length}/25</i></legend>${v.map((r, i) => `
      <div class="ed-rolecard"><div class="ed-optrow"><i class="ed-dot" style="--c:${ROLES.find(x => x[0] === r.role)?.[2] || '#777'}"></i>
        <select data-rf="role" data-i="${i}" data-fk="rr-${i}" aria-label="Role ${i + 1}"><option value="">Pick a role</option>${ROLES.map(([id, n]) => `<option value="${id}"${id === r.role ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
        <button type="button" class="ed-ib" data-act="role-x" data-v="${i}" data-fk="rolex-${i}" aria-label="Remove role ${i + 1}">${icon('x', 14)}</button></div>
        <div class="ed-two"><input data-rf="label" data-i="${i}" data-fk="rl-${i}" value="${esc(r.label)}" maxlength="80" placeholder="Label" aria-label="Label of role ${i + 1}">
        <input data-rf="desc" data-i="${i}" data-fk="rd-${i}" value="${esc(r.desc)}" maxlength="100" placeholder="Description" aria-label="Description of role ${i + 1}"></div></div>`).join('')}
      <button type="button" class="ed-add" data-act="role-add" data-fk="role-add" ${v.length >= 25 ? 'disabled' : ''}>${icon('plus', 14)}Add role</button>${err}</fieldset>`;
    default: return wrap(`<input ${attrs} type="${f.type}" value="${esc(v)}" placeholder="${esc(f.placeholder || '')}" maxlength="200">`);
  }
}
const highlights = st => st.views.flatMap(v => v.tabs.flatMap(t => t.rows.flat())).filter(b => b.hl);

function blockPanel(at) {
  const { b, row } = at, d = DEFS[b.type], v = viewOf(), stack = isStack();
  const spans = M.allowedSpans(row, b), n = highlights(state).length;
  const can = dir => M.move(M.clone(rowsNow()), b.id, dir);
  const canL = dir => M.moveLinear(M.clone(rowsNow()), b.id, dir);
  const mv = (dir, text) => `<button type="button" class="ed-mv" data-act="mv" data-v="${dir}" data-fk="pmv-${dir}" aria-label="${text}" title="${text}" ${(stack ? canL(dir) : can(dir)) ? '' : 'disabled'}>${icon(dir, 17)}</button>`;
  return `
    <header class="ed-phead"><span class="ed-item-ic">${icon(b.type, 19)}</span><div><h2>${esc(d.name)}</h2><p>From ${esc(sourceOf(b.type).from)}</p></div>
      <button type="button" class="ed-ib" data-act="del" data-fk="p-del" aria-label="Remove block" title="Remove block">${icon('trash', 16)}</button>
      <button type="button" class="ed-ib" data-act="deselect" data-fk="p-done" aria-label="Done, back to view settings" title="Done (Esc)">${icon('check', 17)}</button></header>
    <div class="ed-pbody">
      <label class="ed-field"><span>Title</span><input data-title data-fk="title" value="${esc(b.title)}" placeholder="${esc(defaultTitle(b) || 'No title')}" maxlength="80"></label>
      ${sw('Show as a card', b.card, 'data-act="card" data-fk="card"')}
      ${sw('Highlight', b.hl, 'data-act="hl" data-fk="hl"', `Shows in the link preview in Discord. Up to 3 (${n}/3).`, !b.hl && n >= 3)}
      ${d.fields ? `<h3>Settings</h3>${d.fields.map(f => fieldHTML(b, f)).join('')}` : ''}
      <p class="ed-upd">${icon('reset', 13)}${d.every ? `${esc(sourceOf(b.type).from)} updates this block ${esc(d.every)}.` : `${esc(sourceOf(b.type).from)} keeps this block up to date.`}</p>
      <h3>Size</h3>
      ${spans.length > 1 ? seg('Width', spans.map(s => [s, M.SPAN_LABEL[s]]), b.span, 'width') : `<div class="ed-field"><span>Width</span><p class="ed-hintline">${row.length < 2 ? 'Full width. Put a block beside it to choose.' : `${M.SPAN_LABEL[b.span]} of the row. Move a neighbour out to choose.`}</p></div>`}
      ${seg('Height', M.HEIGHTS, b.height, 'height', 'ed-wrap5')}
      ${seg('Show more', [['expand', 'Expands the block'], ['popup', 'Opens a popup']], b.more, 'moremode')}
      <h3>Position</h3>
      <div class="ed-movegrid">${stack ? '' : mv('left', 'Move left')}${mv('up', 'Move up')}${mv('down', 'Move down')}${stack ? '' : mv('right', 'Move right')}</div>
      <div class="ed-two">
        <button type="button" class="ed-btn" data-act="dup" data-fk="p-dup">${icon('copy', 15)}<span>Duplicate</span></button>
        ${v.tabbed && v.tabs.length > 1 ? `<label class="ed-field ed-field-inline"><span class="sr">Move to tab</span><select data-totab data-fk="totab"><option value="">Move to tab…</option>${v.tabs.map((t, i) => (i === ui.tab ? '' : `<option value="${i}">${esc(t.name || 'Untitled')}</option>`)).join('')}</select></label>` : ''}
      </div>
    </div>`;
}
function viewPanel() {
  const v = viewOf(), custom = !M.COLORS.some(c => c[0] === state.color.toLowerCase()), hl = highlights(state);
  return `
    <header class="ed-phead"><span class="ed-item-ic">${icon(viewIcon(v), 19)}</span><div><h2 data-pname>${esc(v.name || 'Untitled')}</h2><p>View settings</p></div></header>
    <div class="ed-pbody">
      <label class="ed-field${ui.attempted && !v.name.trim() ? ' bad' : ''}"><span>Name</span><input data-vname data-fk="vname" value="${esc(v.name)}" maxlength="40"><em>Fill this in.</em></label>
      ${seg('Who can see it', [['all', 'All members'], ['roles', 'Some roles']], v.who, 'who')}
      ${v.who === 'roles' ? `<div class="ed-rolelist" role="group" aria-label="Roles that see this view">${ROLES.map(([id, n, c]) => `<label class="ed-check"><input type="checkbox" data-vrole="${id}" data-fk="vr-${id}"${v.roles.includes(id) ? ' checked' : ''}><i class="ed-dot" style="--c:${c}"></i>${esc(n)}</label>`).join('')}</div>` : ''}
      <p class="ed-hintline">${v.who === 'roles' && !v.roles.length ? 'No role picked: only people with Manage Server see it.' : 'People with Manage Server always see every view.'}</p>
      ${v.who === 'all' ? sw('Show on the web', v.web, 'data-act="web" data-fk="web"', v.web ? 'Anyone with the link sees it, no sign-in.' : 'Members only. On the web they sign in with Discord.') : ''}
      ${v.who === 'all' && v.web ? sw('Hide in Discord', v.hide, 'data-act="hide" data-fk="hide"', v.hide ? 'Web only, for example a page that invites people in.' : 'Shows in Discord and on the web.') : ''}
      <h3>Server color</h3>
      <div class="ed-swatches" role="group" aria-label="Server color">${M.COLORS.map(([c, n]) => `<button type="button" class="ed-swatch" style="--c:${c}" data-act="color" data-v="${c}" data-fk="c-${c.slice(1)}" aria-label="${n}" title="${n}" aria-pressed="${c === state.color.toLowerCase()}">${icon('check', 14)}</button>`).join('')}
        <label class="ed-swatch ed-custom${custom ? ' on' : ''}" title="Custom color"><input type="color" data-color data-fk="c-custom" value="${esc(state.color)}" aria-label="Custom color">${icon('plus', 14)}</label></div>
      <p class="ed-hintline">For buttons, progress bars and highlights.</p>
      ${hl.length ? `<h3>Link preview</h3><div class="ed-linkpv"><b>Pixel Raiders</b>${hl.map(b => `<span>${icon(b.type, 13)}${esc(blockName(b))}</span>`).join('')}</div>` : ''}
      <button type="button" class="ed-danger" data-act="view-del" data-fk="view-del" ${state.views.length < 2 ? 'disabled' : ''}>${icon('trash', 15)}Delete this view</button>
    </div>`;
}
function renderInspector() {
  const at = find(ui.sel), key = at ? 'b:' + ui.sel : 'v:' + ui.view;
  const changed = insp.dataset.key !== key;
  const y = insp.scrollTop;
  insp.dataset.key = key;
  insp.innerHTML = at ? blockPanel(at) : viewPanel();
  insp.scrollTop = changed ? 0 : y;
  if (changed && !S.reduce && insp.offsetParent) $('.ed-pbody', insp).animate([{ opacity: 0, transform: 'translateX(14px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EASE });
}

/* ---------- save bar, mobile docks ---------- */
function renderSavebar() {
  const d = dirty(), bad = ui.attempted ? M.validate(state).length : 0;
  if (!bad) ui.attempted = false;
  savebar.classList.toggle('on', d && editing());
  savebar.classList.toggle('bad', bad > 0);
  savebar.inert = !(d && editing());
  $('.ed-save-msg', savebar).innerHTML = bad ? `<button type="button" data-act="firstbad" data-fk="firstbad">${bad} block${bad > 1 ? 's need' : ' needs'} a fix before you can save.</button>` : '<i></i>Unsaved changes';
}
function renderDock() {
  const at = editing() && isMobile() ? find(ui.sel) : null;
  nav.hidden = !(isMobile() && editing() && !at);       // the block toolbar takes its place
  seldock.hidden = !at;
  if (at) {
    const stackedCan = dir => (isStack() ? M.moveLinear(M.clone(rowsNow()), at.b.id, dir) : M.move(M.clone(rowsNow()), at.b.id, dir));
    const btn = (act, ic, label, v = '', off = false) => `<button type="button" data-act="${act}" data-v="${v}" data-fk="dk-${act}${v}" aria-label="${label}" ${off ? 'disabled' : ''}>${icon(ic, 18)}</button>`;
    seldock.innerHTML = `<span class="ed-seldock-name">${esc(blockName(at.b))}</span>
      ${isStack() ? '' : btn('mv', 'left', 'Move left', 'left', !stackedCan('left'))}
      ${btn('mv', 'up', 'Move up', 'up', !stackedCan('up'))}${btn('mv', 'down', 'Move down', 'down', !stackedCan('down'))}
      ${isStack() ? '' : btn('mv', 'right', 'Move right', 'right', !stackedCan('right'))}
      ${btn('dup', 'copy', 'Duplicate')}${btn('del', 'trash', 'Remove')}${btn('sheet', 'gear', 'Block settings', 'settings')}${btn('deselect', 'check', 'Done')}`;
  }
  document.body.classList.toggle('has-sel', !!at);
}

function render({ skipInsp = false, animate = true } = {}) {
  const a = document.activeElement, fk = a?.dataset?.fk;
  let range = null; try { if (a.selectionStart != null) range = [a.selectionStart, a.selectionEnd]; } catch { /* not a text field */ }
  fix();
  document.body.classList.toggle('is-preview', !editing());
  document.body.classList.toggle('is-phone', ui.device === 'phone');
  board.classList.toggle('is-stack', isStack());
  renderBar(); renderToolrow(); renderBoard({ animate }); renderPalette();
  if (!skipInsp) renderInspector();
  renderSavebar(); renderDock();
  if (fk && (document.activeElement === document.body || !a.isConnected)) {
    const n = $(`[data-fk="${CSS.escape(fk)}"]`);
    if (n && !n.disabled) { n.focus({ preventScroll: true }); if (range) try { n.setSelectionRange(...range); } catch { /* number input */ } }
  }
}

/* ---------- actions ---------- */
function scrollToSlot(id) {
  const el = cache.get(id)?.el;
  if (!el?.isConnected) return;
  const sc = isMobile() ? document.scrollingElement : canvas;
  const area = isMobile() ? { top: 120, bottom: innerHeight - 190 } : canvas.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const dy = r.top < area.top + 56 ? r.top - area.top - 56 : r.bottom > area.bottom - 80 ? Math.min(r.bottom - area.bottom + 80, r.top - area.top - 56) : 0;
  if (dy) sc.scrollBy({ top: dy, behavior: S.reduce ? 'auto' : 'smooth' });
}
function select(id, { focus = false } = {}) {
  ui.sel = id;
  render();
  const at = find(id);
  if (at) announce(`${blockName(at.b)} selected. Arrow keys move it.`);
  if (focus && id) cache.get(id)?.el.focus({ preventScroll: true });
}
function where(id) {
  const at = find(id);
  return at ? `${blockName(at.b)}: row ${at.ri + 1} of ${rowsNow().length}, position ${at.ci + 1} of ${at.row.length}.` : '';
}
function addBlock(type) {
  if (locked(type)) return toast(`Add ${sourceOf(type).label} to your server to use this.`);
  if (!editing()) setMode('edit');
  const b = M.makeBlock(type);
  const after = find(ui.sel);
  closeSheet();
  mutate(() => M.insert(rowsNow(), { row: after ? after.ri + 1 : rowsNow().length }, b));
  ui.sel = b.id;
  render();
  /* focus follows the new block, so arrows and Delete work straight away */
  cache.get(b.id).el.focus({ preventScroll: true });
  scrollToSlot(b.id);
  if (isMobile()) toast(`${DEFS[type].name} added`, true); else announce(`${DEFS[type].name} added and selected.`);
}
function removeBlock(id) {
  const at = find(id);
  if (!at) return;
  const name = blockName(at.b), flat = rowsNow().flat(), i = flat.findIndex(b => b.id === id);
  const next = flat[i + 1] || flat[i - 1];
  const hadFocus = document.activeElement?.closest?.('.ed-slot, .ed-tools, #ed-insp');
  mutate(() => M.remove(rowsNow(), id));
  ui.sel = null;
  render();
  if (hadFocus && next) cache.get(next.id)?.el.focus({ preventScroll: true });
  toast(`${name} removed`, true);
}
function duplicate(id) {
  const at = find(id);
  if (!at) return;
  const copy = { ...M.clone(at.b), id: M.uid(), hl: false };
  mutate(() => {
    const a = M.locate(rowsNow(), id);
    M.insert(rowsNow(), M.canJoin(a.row, copy) ? { join: a.ri, col: a.ci + 1 } : { row: a.ri + 1 }, copy);
  });
  ui.sel = copy.id;
  render();
  scrollToSlot(copy.id);
  announce(`${blockName(copy)} duplicated.`);
}
function moveBlock(id, dir) {
  if (isStack() && (dir === 'left' || dir === 'right')) dir = dir === 'left' ? 'up' : 'down';
  const ok = mutate(() => { if (isStack()) M.moveLinear(rowsNow(), id, dir); else M.move(rowsNow(), id, dir); });
  if (!ok) return announce('It cannot move further that way.');
  render();
  scrollToSlot(id);
  announce(where(id));
}
function setWidth(id, span) {
  if (mutate(() => { const a = find(id); M.setSpan(a.row, a.b, span); })) { render(); announce(`Width ${M.SPAN_LABEL[span]}.`); }
}
function stepWidth(id, d) {
  const a = find(id), spans = a ? M.allowedSpans(a.row, a.b) : [];
  if (spans.length < 2) return announce(a && a.row.length > 1 ? 'This row has no room to change widths.' : 'This block is full width. Put one beside it first.');
  const next = d > 0 ? spans.find(s => s > a.b.span) : [...spans].reverse().find(s => s < a.b.span);
  if (next) setWidth(id, next);
}
function setHeight(id, v) {
  if (mutate(() => { find(id).b.height = v; })) { render(); announce(`Height ${M.HEIGHTS.find(x => x[0] === v)[1]}.`); }
}
function stepHeight(id, d) {
  const a = find(id), keys = M.HEIGHTS.map(x => x[0]), i = keys.indexOf(a.b.height) + d;
  if (keys[i]) setHeight(id, keys[i]);
}
function setMode(mode) {
  if (ui.mode === mode) return;
  ui.mode = mode; ui.renaming = null; ui.peek = 'draft';
  if (mode === 'preview') ui.sel = null;
  closeSheet();
  render();
  announce(mode === 'preview' ? 'Preview. The board works like it does for members.' : 'Edit mode.');
}
function setDevice(device) {
  if (ui.device === device) return;
  const before = board.getBoundingClientRect(), r0 = getComputedStyle(bezel).borderRadius;
  ui.device = device;
  render();
  announce(device === 'phone' ? 'Phone layout.' : 'Desktop layout.');
  if (S.reduce) return;
  const after = board.getBoundingClientRect();
  bezel.animate([
    { left: before.left - after.left + 'px', width: before.width + 'px', height: before.height + 'px', borderRadius: r0 },
    { left: '0px', width: after.width + 'px', height: after.height + 'px', borderRadius: getComputedStyle(bezel).borderRadius },
  ], { duration: 640, easing: SPRING });
  board.parentElement.animate([{ transform: 'perspective(1500px) rotateY(0)' }, { transform: `perspective(1500px) rotateY(${device === 'phone' ? -11 : 9}deg)`, offset: .35 }, { transform: 'perspective(1500px) rotateY(0)' }], { duration: 720, easing: 'ease-in-out' });
}
function goView(id) {
  ui.view = id; ui.tab = 0; ui.sel = null; ui.renaming = null;
  render({ animate: false });
  stagger();
  announce(`${viewOf(shown()).name} view.`);
}
function newView() {
  if (state.views.length >= M.MAX_VIEWS) return toast(`${M.MAX_VIEWS} views is the most.`);
  const view = M.makeView('New view');
  mutate(() => state.views.push(view));
  if (!editing()) ui.mode = 'edit';
  goView(view.id);
}
function deleteView() {
  if (state.views.length < 2) return;
  const name = viewOf().name;
  mutate(() => { state.views = state.views.filter(v => v.id !== ui.view); });
  closeSheet();
  goView(state.views[0].id);
  toast(`View “${name || 'Untitled'}” deleted`, true);
}
function splitTabs() {
  const id = M.uid('t');
  mutate(() => {
    const v = viewOf();
    v.tabbed = true; v.tabs[0].name = v.name;
    v.tabs.push({ id, name: 'New tab', rows: [] });
  });
  ui.tab = viewOf().tabs.length - 1; ui.sel = null;
  startRename(id);
}
function addTab() {
  const id = M.uid('t');
  if (!mutate(() => { const v = viewOf(); if (v.tabs.length < M.MAX_TABS) v.tabs.push({ id, name: 'New tab', rows: [] }); })) return;
  ui.tab = viewOf().tabs.length - 1; ui.sel = null;
  startRename(id);
}
function startRename(id) {
  ui.renaming = id;
  render();
  const input = $('.ed-rename', tabsEl);
  input?.focus({ preventScroll: true }); input?.select();
}
function endRename(input, commit) {
  if (!ui.renaming) return;
  const id = ui.renaming; ui.renaming = null;
  if (commit) mutate(() => { const t = viewOf().tabs.find(x => x.id === id); if (t) t.name = input.value.trim().slice(0, 40) || t.name; });
  /* leave the panel alone if the user has already moved into it */
  render({ skipInsp: insp.contains(document.activeElement) });
}
const commitRename = () => { const input = $('.ed-rename', tabsEl); if (input && ui.renaming) endRename(input, true); };
function removeTab(i) {
  const n = viewOf().tabs[i].rows.flat().length;
  mutate(() => {
    const v = viewOf();
    v.tabs.splice(i, 1);
    if (v.tabs.length === 1) v.tabbed = false;
  });
  ui.tab = Math.max(0, i - 1); ui.sel = null;
  render();
  toast(n ? `Tab removed with ${n} block${n > 1 ? 's' : ''}` : 'Tab removed', true);
}
function moveToTab(id, i) {
  const at = find(id);
  if (!at) return;
  const b = M.clone(at.b);
  mutate(() => { const v = viewOf(); M.remove(v.tabs[ui.tab].rows, id); M.insert(v.tabs[i].rows, { row: v.tabs[i].rows.length }, b); });
  ui.tab = i; ui.sel = id;
  render();
  scrollToSlot(id);
  announce(`${blockName(b)} moved to tab ${viewOf().tabs[i].name}.`);
}

/* ---------- colour ---------- */
function applyColor() {
  const c = state.color, n = parseInt(c.slice(1), 16);
  const lin = x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; };
  const lum = .2126 * lin(n >> 16) + .7152 * lin(n >> 8 & 255) + .0722 * lin(n & 255);
  const s = document.body.style;
  s.setProperty('--ed-accent', c); s.setProperty('--glow', c);
  s.setProperty('--ed-on', lum > .3 ? '#14141c' : '#ffffff');
  document.body.classList.toggle('ed-light-accent', lum > .24);
  scene?.color(c);
}
function ring(x, y, big = false) {
  if (S.reduce) return;
  const r = h('i', 'ed-ring'); r.style.left = x + 'px'; r.style.top = y + 'px';
  document.body.append(r);
  const size = Math.hypot(innerWidth, innerHeight) / (big ? 45 : 80);
  r.animate([{ transform: 'scale(0)', opacity: .9 }, { transform: `scale(${size})`, opacity: 0 }], { duration: big ? 1100 : 800, easing: 'cubic-bezier(.15,.7,.3,1)' }).onfinish = () => r.remove();
}
function setColor(c, from) {
  /* each swatch click is its own Undo step; only the picker's stream of values merges */
  if (!mutate(() => { state.color = c; }, from ? null : 'color')) return;
  applyColor();
  if (from) {
    const r = from.getBoundingClientRect(); ring(r.left + r.width / 2, r.top + r.height / 2); wave(r, true); scene.pulse();
    return render();
  }
  /* custom picker: rebuilding the panel would detach the open picker, so only mark the swatches */
  const now = c.toLowerCase();
  $$('.ed-swatch[data-v]', insp).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === now));
  $('.ed-custom', insp)?.classList.toggle('on', !M.COLORS.some(x => x[0] === now));
  render({ skipInsp: true });
}

/* ---------- save ---------- */
function wave(origin, soft = false) {
  if (S.reduce) return;
  const ox = origin.left + origin.width / 2, oy = origin.top + origin.height / 2;
  for (const slot of $$('.ed-slot', rowsEl)) {
    const r = slot.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) continue;
    const delay = Math.hypot(r.left + r.width / 2 - ox, r.top + r.height / 2 - oy) * (soft ? .45 : .8);
    if (!soft) $('.ed-card', slot).animate([{ transform: 'none', filter: 'brightness(1)' }, { transform: 'translateY(-14px) scale(1.025)', filter: 'brightness(1.3)', offset: .4 }, { transform: 'none', filter: 'brightness(1)' }], { duration: 720, delay, easing: EASE });
    const sheen = h('i', 'ed-sheen', '<b></b>');
    slot.append(sheen);
    $('b', sheen).animate([{ transform: 'translateX(-130%) skewX(-18deg)' }, { transform: 'translateX(330%) skewX(-18deg)' }], { duration: 760, delay, easing: 'ease-out', fill: 'backwards' }).onfinish = () => sheen.remove();
  }
}
function sparks(x, y) {
  if (S.reduce) return;
  for (let i = 0; i < 26; i++) {
    const s = h('i', 'ed-spark'); s.style.left = x + 'px'; s.style.top = y + 'px';
    if (i % 3 === 0) s.classList.add('warm');
    document.body.append(s);
    const a = -Math.PI * (.08 + .84 * (i / 25)), v = 70 + (i * 47 % 130);
    s.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * v}px,${Math.sin(a) * v}px) scale(.9)`, opacity: 1, offset: .55 }, { transform: `translate(${Math.cos(a) * v * 1.25}px,${Math.sin(a) * v + 60}px) scale(0)`, opacity: 0 }],
      { duration: 900 + (i % 5) * 90, easing: 'cubic-bezier(.15,.7,.4,1)' }).onfinish = () => s.remove();
  }
}
function showProblem(p) {
  ui.view = p.view; ui.tab = p.tab; ui.sel = p.id; ui.mode = 'edit';
  render();
  scrollToSlot(p.id);
  if (isMobile()) openSheet('settings');
  const field = $(`[data-field="${p.field}"]`, insp);
  field?.scrollIntoView({ block: 'center' });
  $('input,select,textarea', field || insp)?.focus({ preventScroll: true });
}
function save() {
  if (ui.renaming) endRename($('.ed-rename', tabsEl), true);
  if (!dirty()) return toast('Nothing to save. Members see this board.');
  const bad = M.validate(state);
  const noName = state.views.find(v => !v.name.trim());
  if (bad.length) {
    ui.attempted = true;
    showProblem(bad[0]);
    if (!S.reduce) savebar.animate([{ translate: '0 0' }, { translate: '-9px 0' }, { translate: '8px 0' }, { translate: '-4px 0' }, { translate: '0 0' }], { duration: 420 });
    return announce(`${bad.length} block${bad.length > 1 ? 's need' : ' needs'} a fix before you can save.`);
  }
  if (noName) { ui.attempted = false; ui.view = noName.id; ui.sel = null; render(); return toast('Give every view a name first.'); }
  const origin = savebar.classList.contains('on') ? $('[data-act="save"]', savebar).getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight - 60, width: 0, height: 0 };
  saved = M.clone(state);
  const stored = M.persist(saved);
  ui.attempted = false; lastMerge = null;
  render();
  ring(origin.left + origin.width / 2, origin.top + origin.height / 2, true);
  sparks(origin.left + origin.width / 2, origin.top);
  wave(origin);
  scene.pulse();
  if (!S.reduce) win.animate([{ '--ed-flash': 0 }, { '--ed-flash': 1, offset: .25 }, { '--ed-flash': 0 }], { duration: 1500, easing: 'ease-out' });
  toast(stored ? 'Saved. Members see the new board.' : 'Saved for this visit only: your browser blocks storage.');
}
function revert() {
  mutate(() => { state = M.clone(saved); });
  ui.attempted = false; ui.sel = null;
  applyColor(); render();
  toast('Changes discarded', true);
}
function resetDemo(btn) {
  if (Date.now() > resetArmed) {
    resetArmed = Date.now() + 3200;
    const label = $('span', btn);
    btn.classList.add('armed'); label.textContent = 'Click to confirm';
    announce('Press again to reset the demo.');
    setTimeout(() => { if (btn.isConnected) { btn.classList.remove('armed'); label.textContent = 'Reset demo'; } }, 3200);
    return;
  }
  resetArmed = 0;
  btn.classList.remove('armed'); $('span', btn).textContent = 'Reset demo';
  M.forget();
  saved = M.defaults(); state = M.clone(saved);
  past.length = 0; future.length = 0; cache.clear();
  Object.assign(ui, { view: state.views[0].id, tab: 0, sel: null, mode: 'edit', device: 'desktop', theme: 'dark', peek: 'draft', attempted: false, renaming: null });
  ui.unlocked.clear();
  closeMenu(); closeSheet();
  applyColor(); render({ animate: false }); intro();
  toast('Demo reset');
}

/* ---------- menus, dialog, sheet ---------- */
function openMenu(btn, html, label) {
  if (menuFrom === btn) return closeMenu(true);
  closeMenu();
  menuFrom = btn;
  menu.innerHTML = html; menu.setAttribute('aria-label', label); menu.hidden = false;
  const r = btn.getBoundingClientRect();
  menu.style.top = r.bottom + 8 + 'px';
  menu.style.maxHeight = Math.max(160, innerHeight - r.bottom - 16) + 'px';
  menu.style.left = Math.max(8, Math.min(r.left, innerWidth - menu.offsetWidth - 8)) + 'px';
  btn.setAttribute('aria-expanded', 'true');
  const first = $('[aria-checked="true"]', menu) || $('[role^="menuitem"]', menu);
  first?.focus({ preventScroll: true });
  if (first) menu.scrollTop = first.offsetTop + first.offsetHeight + 6 - menu.clientHeight;
}
function closeMenu(refocus = false) {
  if (!menuFrom) return;
  menu.hidden = true; menuFrom.setAttribute('aria-expanded', 'false');
  if (refocus) menuFrom.focus({ preventScroll: true });
  menuFrom = null;
}
function viewsMenu(btn) {
  const st = shown(), cur = viewOf(st).id;
  openMenu(btn, st.views.map(v => `<button type="button" role="menuitemradio" aria-checked="${v.id === cur}" data-act="view" data-v="${v.id}">${icon(viewIcon(v), 16)}<span><b>${esc(v.name || 'Untitled')}</b><small>${esc(viewSub(v))}</small></span>${v.id === cur ? icon('check', 15) : ''}</button>`).join('')
    + `<hr><button type="button" role="menuitem" data-act="view-new" ${state.views.length >= M.MAX_VIEWS ? 'disabled' : ''}>${icon('plus', 16)}<span><b>New view</b>${state.views.length >= M.MAX_VIEWS ? `<small>${M.MAX_VIEWS} views is the most</small>` : ''}</span></button>`, 'Views');
}
function moreMenu(btn) {
  openMenu(btn, `<button type="button" role="menuitem" data-act="keys">${icon('keys', 16)}<span><b>Keyboard shortcuts</b></span></button>
    <button type="button" role="menuitem" data-act="reset">${icon('reset', 16)}<span>Reset demo</span></button>
    <a role="menuitem" href="https://stoop.gg/editor/" target="_blank" rel="noopener">${icon('eye', 16)}<span><b>Real editor</b></span></a>
    <a role="menuitem" href="../">${icon('x', 16)}<span><b>Close editor</b></span></a>`, 'More options');
}
function openDialog(title, node) {
  $('.ed-dialog-title', dialog).textContent = title;
  $('.ed-dialog-body', dialog).replaceChildren(node);
  dialog.showModal();
}
function shortcuts() {
  const rows = [['Undo / redo', [`${MOD}Z`, `⇧${MOD}Z`]], ['Move the selected block', ['←', '↑', '↓', '→']], ['Narrower / wider', ['[', ']']], ['Shorter / taller', ['{', '}']], ['Duplicate', [`${MOD}D`]], ['Remove', ['Delete']], ['Save changes', [`${MOD}S`]], ['Preview on / off', ['P']], ['Find a block', ['/']], ['Deselect or cancel a drag', ['Esc']]];
  openDialog('Keyboard shortcuts', h('dl', 'ed-keys', rows.map(([a, k]) => `<div><dt>${a}</dt><dd>${k.map(x => `<kbd>${x}</kbd>`).join('')}</dd></div>`).join('')));
}
function openSheet(tab) {
  if (!isMobile()) return;
  if (!ui.sheet) sheetFrom = document.activeElement;
  ui.sheet = tab;
  sheet.hidden = false; scrim.hidden = false;
  requestAnimationFrame(() => { sheet.classList.add('on'); scrim.classList.add('on'); });
  $$('[data-act="sheet-tab"]', sheet).forEach(b => b.setAttribute('aria-selected', b.dataset.v === tab));
  palette.hidden = tab !== 'blocks'; insp.hidden = tab !== 'settings';
  if (tab === 'settings') renderInspector();
  for (const el of [$('#ed-note'), win, $('#ed-dock')]) el.inert = true;
  document.body.classList.add('has-sheet');
  $(`[data-act="sheet-tab"][data-v="${tab}"]`, sheet).focus({ preventScroll: true });
}
function closeSheet() {
  if (!ui.sheet) return;
  ui.sheet = null;
  sheet.classList.remove('on'); scrim.classList.remove('on');
  for (const el of [$('#ed-note'), win, $('#ed-dock')]) el.inert = false;
  document.body.classList.remove('has-sheet');
  setTimeout(() => { if (!ui.sheet) { sheet.hidden = true; scrim.hidden = true; } }, 340);
  if (sheetFrom?.isConnected) sheetFrom.focus({ preventScroll: true });
}

/* ---------- clicks ---------- */
const ACT = {
  views: viewsMenu, more: moreMenu,
  view: b => { closeMenu(true); goView(b.dataset.v); },
  'view-new': () => { closeMenu(true); newView(); },
  'view-del': deleteView,
  mode: b => setMode(b.dataset.v),
  device: b => setDevice(b.dataset.v),
  peek: b => { ui.peek = b.dataset.v; render(); announce(ui.peek === 'members' ? 'Showing the saved board members see.' : 'Showing your draft.'); },
  theme: b => { ui.theme = b.dataset.v; renderToolrow(); board.dataset.theme = ui.theme; announce(`${ui.theme} member theme.`); },
  undo, redo, save, revert,
  keys: () => { closeMenu(); shortcuts(); },
  reset: resetDemo,
  firstbad: () => { const p = M.validate(state)[0]; if (p) showProblem(p); },
  unlock: b => { const id = b.dataset.v; if (ui.unlocked.has(id)) ui.unlocked.delete(id); else ui.unlocked.add(id); renderPalette(); toast(ui.unlocked.has(id) ? `${SOURCES.find(s => s.id === id).label} blocks unlocked (demo)` : 'Blocks locked again'); },
  split: splitTabs, 'tab-add': addTab,
  'tab-x': b => removeTab(+b.dataset.v),
  tab: b => {
    const i = +b.dataset.v;
    if (i === ui.tab && editing()) return startRename(viewOf().tabs[i].id);
    ui.tab = i; ui.sel = null; ui.renaming = null; render({ animate: false }); stagger();
  },
  mv: b => moveBlock(ui.sel, b.dataset.v),
  dup: () => duplicate(ui.sel),
  del: () => { closeSheet(); removeBlock(ui.sel); },
  deselect: () => { const id = ui.sel; select(null); closeSheet(); cache.get(id)?.el.focus({ preventScroll: true }); },
  width: b => setWidth(ui.sel, +b.dataset.v),
  height: b => setHeight(ui.sel, b.dataset.v),
  moremode: b => { mutate(() => { find(ui.sel).b.more = b.dataset.v; }); render(); },
  card: () => { mutate(() => { const x = find(ui.sel).b; x.card = !x.card; }); render(); },
  hl: () => { mutate(() => { const x = find(ui.sel).b; x.hl = !x.hl && highlights(state).length < 3; }); render(); },
  'o-toggle': b => { mutate(() => { const o = find(ui.sel).b.o; o[b.dataset.k] = !o[b.dataset.k]; }); render(); },
  'o-seg': b => { mutate(() => { find(ui.sel).b.o[b.dataset.k] = b.dataset.v; }); render(); },
  'opt-add': () => { let i; mutate(() => { const o = find(ui.sel).b.o; i = o.options.push({ label: '', votes: 0 }) - 1; }); render(); $(`[data-opt="${i}"]`, insp)?.focus(); },
  'opt-x': b => { mutate(() => find(ui.sel).b.o.options.splice(+b.dataset.v, 1)); render(); $('[data-act="opt-add"]', insp)?.focus(); },
  'role-add': () => { let i; mutate(() => { i = find(ui.sel).b.o.roles.push({ role: '', label: '', desc: '' }) - 1; }); render(); $(`[data-rf="role"][data-i="${i}"]`, insp)?.focus(); },
  'role-x': b => { mutate(() => find(ui.sel).b.o.roles.splice(+b.dataset.v, 1)); render(); $('[data-act="role-add"]', insp)?.focus(); },
  who: b => { mutate(() => { viewOf().who = b.dataset.v; }); render(); },
  web: () => { mutate(() => { const v = viewOf(); v.web = !v.web; if (!v.web) v.hide = false; }); render(); },
  hide: () => { mutate(() => { const v = viewOf(); v.hide = !v.hide; }); render(); },
  color: b => setColor(b.dataset.v, b),
  sheet: b => openSheet(b.dataset.v || (ui.sel ? 'settings' : 'blocks')),
  'sheet-tab': b => openSheet(b.dataset.v),
  'sheet-close': closeSheet,
  'dialog-close': () => dialog.close(),
  'more-block': b => {
    const slot = b.closest('.ed-slot'), c = cache.get(slot.dataset.id);
    if (c.block.more === 'popup' && !c.expanded) {
      const wrap = h('div', 'sboard ed-pop'); wrap.dataset.theme = ui.theme;
      const card = renderCard({ ...c.block, height: 'none' });
      wrap.append(card); S.ui.wire(wrap);
      return openDialog(`${blockName(c.block)} · from ${sourceOf(c.block.type).from}`, wrap);
    }
    c.expanded = !c.expanded; flip(measure);
  },
};

document.addEventListener('click', e => {
  const item = e.target.closest('.ed-item');
  const act = e.target.closest('[data-act]');
  /* commit a pending tab name before the click does its own re-render */
  if (item || act) commitRename();
  if (item) return addBlock(item.dataset.type);
  if (menuFrom && !menu.contains(e.target) && !menuFrom.contains(e.target)) closeMenu();
  if (act) { if (!act.disabled) ACT[act.dataset.act]?.(act, e); return; }
  if (!editing()) return;
  const slot = e.target.closest('.ed-slot');
  if (slot && rowsEl.contains(slot)) {
    if (e.target.closest('.ed-tools, .ed-h')) return;
    if (ui.sel !== slot.dataset.id) select(slot.dataset.id, { focus: true });
  } else if (ui.sel && (e.target === canvas || e.target.matches('.ed-stage, .ed-toolrow, .ed-device, .ed-rows, .ed-row, .ed-hint'))) select(null);
});
dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

/* ---------- typing ---------- */
function onInput(e) {
  const t = e.target;
  const at = find(ui.sel);
  if (t.matches('[data-title]') && at) mutate(() => { at.b.title = t.value; }, 'title' + ui.sel);
  else if (t.matches('[data-o]') && at && t.tagName !== 'SELECT') {
    if (t.type === 'number') { const n = Math.round(+t.value); if (!t.value || n < +t.min || n > +t.max) return; mutate(() => { at.b.o[t.dataset.o] = n; }, 'n' + ui.sel + t.dataset.o); }
    else mutate(() => { at.b.o[t.dataset.o] = t.value; }, 'o' + ui.sel + t.dataset.o);
  } else if (t.matches('[data-opt]') && at) mutate(() => { at.b.o.options[+t.dataset.opt].label = t.value; }, 'opt' + ui.sel + t.dataset.opt);
  else if (t.matches('input[data-rf]') && at) mutate(() => { at.b.o.roles[+t.dataset.i][t.dataset.rf] = t.value; }, 'rf' + ui.sel + t.dataset.i + t.dataset.rf);
  else if (t.matches('[data-vname]')) mutate(() => { const v = viewOf(); v.name = t.value; if (!v.tabbed) v.tabs[0].name = t.value; }, 'vname' + ui.view);
  else if (t.matches('[data-color]')) { setColor(t.value); return; }
  else return;
  render({ skipInsp: true });
  /* keep the open panel in step without rebuilding it under the cursor */
  const now = find(ui.sel);
  if (!now) $('[data-pname]', insp).textContent = viewOf().name || 'Untitled';
  const field = t.closest('.ed-field');
  if (field?.classList.contains('bad') && (t.value.trim())) {
    const still = now && M.problems(now.b).some(p => p.k === field.dataset.field);
    if (!still) field.classList.remove('bad');
  }
}
function onChange(e) {
  const t = e.target;
  const at = find(ui.sel);
  if (t.matches('select[data-o]') && at) mutate(() => { at.b.o[t.dataset.o] = t.value; });
  else if (t.matches('select[data-rf]') && at) mutate(() => { at.b.o.roles[+t.dataset.i].role = t.value; });
  else if (t.matches('[data-vrole]')) mutate(() => { const v = viewOf(); v.roles = ROLES.map(r => r[0]).filter(id => (id === t.dataset.vrole ? t.checked : v.roles.includes(id))); });
  else if (t.matches('[data-totab]') && at) { if (t.value !== '') { closeSheet(); moveToTab(ui.sel, +t.value); } return; }
  else if (t.matches('input[type="number"][data-o]') && at) mutate(() => { at.b.o[t.dataset.o] = S.clamp(Math.round(+t.value) || +t.max, +t.min, +t.max); });
  else return;
  render();
}
insp.addEventListener('input', onInput);
insp.addEventListener('change', onChange);
tabsEl.addEventListener('keydown', e => {
  if (e.target.matches('.ed-rename')) {
    if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const id = ui.renaming; endRename(e.target, e.key === 'Enter'); $(`[data-fk="tab-${id}"]`)?.focus(); }
  } else if (e.target.matches('[role="tab"]')) {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault(); e.stopPropagation();
      const n = viewOf(shown()).tabs.length;
      ui.tab = (ui.tab + (e.key === 'ArrowRight' ? 1 : n - 1)) % n; ui.sel = null; render({ animate: false });
      $('[role="tab"][aria-selected="true"]', tabsEl)?.focus();
    } else if (e.key === 'F2' && editing()) startRename(viewOf().tabs[ui.tab].id);
  }
});
/* re-rendering between pointerdown and click would swallow that click,
   so a rename left by pointer is committed only after the pointer lifts */
let pointerHeld = false;
addEventListener('pointerdown', () => { pointerHeld = true; }, true);
addEventListener('pointerup', () => { pointerHeld = false; }, true);
addEventListener('pointercancel', () => { pointerHeld = false; }, true);
tabsEl.addEventListener('focusout', e => {
  if (!e.target.matches('.ed-rename') || !e.target.isConnected) return;
  const later = () => setTimeout(() => { if (document.activeElement !== $('.ed-rename', tabsEl)) commitRename(); }, 0);
  if (!pointerHeld) return later();
  const lifted = () => { removeEventListener('pointerup', lifted); removeEventListener('pointercancel', lifted); later(); };
  addEventListener('pointerup', lifted); addEventListener('pointercancel', lifted);
});

/* ---------- keyboard ---------- */
menu.addEventListener('keydown', e => {
  const items = $$('[role^="menuitem"]:not(:disabled)', menu), i = items.indexOf(document.activeElement);
  const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
  if (to !== undefined) { e.preventDefault(); items[(to + items.length) % items.length].focus(); }
  /* back to the menu button first, so Tab carries on from there */
  if (e.key === 'Tab') closeMenu(true);
});
addEventListener('keydown', e => {
  const t = e.target instanceof Element ? e.target : document.body;
  const typing = t.matches('textarea, select, input:not([type="checkbox"]):not([type="color"])');
  const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
  if (dialog.open) return;
  if (e.key === 'Escape') {
    if (dnd.active) dnd.cancel();
    else if (menuFrom) closeMenu(true);
    else if (ui.sheet) closeSheet();
    else if (typing) t.blur();
    else if (ui.sel) ACT.deselect();
    return;
  }
  if (mod && k === 's') { e.preventDefault(); save(); return; }
  if (typing || dnd.active) return;
  if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
  if (mod && k === 'y') { e.preventDefault(); redo(); return; }
  if (menuFrom || ui.sheet) return;
  if (mod && k === 'd' && ui.sel && editing()) { e.preventDefault(); duplicate(ui.sel); return; }
  if (mod || e.altKey) return;
  if (k === 'p') { setMode(editing() ? 'preview' : 'edit'); return; }
  if (k === '/') { e.preventDefault(); if (!editing()) setMode('edit'); if (isMobile()) openSheet('blocks'); $('#ed-q').focus(); return; }
  if (!editing()) return;
  const slot = t.closest('.ed-slot');
  if (!(t === document.body || t === canvas || slot || t.closest('.ed-seldock'))) return;
  const id = slot?.dataset.id || ui.sel;
  if (!id) return;
  const ensure = () => { if (ui.sel !== id) { ui.sel = id; render(); } };
  const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
  if (dir) { e.preventDefault(); ensure(); moveBlock(id, dir); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); ui.sel = id; removeBlock(id); }
  else if (e.key === '[' || e.key === ']') { e.preventDefault(); ensure(); stepWidth(id, e.key === ']' ? 1 : -1); }
  else if (e.key === '{' || e.key === '}') { e.preventDefault(); ensure(); stepHeight(id, e.key === '}' ? 1 : -1); }
  else if ((e.key === 'Enter' || e.key === ' ') && t === slot) { e.preventDefault(); if (ui.sel === id && isMobile()) openSheet('settings'); else select(id, { focus: true }); }
});

/* ---------- pointer: drag and resize ---------- */
board.addEventListener('pointerdown', e => {
  if (!editing()) return;
  const slot = e.target.closest('.ed-slot');
  if (!slot) return;
  const id = slot.dataset.id;
  const w = e.target.closest('.ed-h-w');
  if (w) return dnd.resizeDown(e, id, 'w', w.dataset.side);
  if (e.target.closest('.ed-h-h')) return dnd.resizeDown(e, id, 'h');
  if (e.target.closest('.ed-grip')) { e.preventDefault(); return dnd.down(e, { kind: 'move', id }); }
  if (e.target.closest('.ed-tools')) return;
  dnd.down(e, { kind: 'move', id }, { hold: true });
});
palette.addEventListener('pointerdown', e => {
  const item = e.target.closest('.ed-item');
  if (!item || isMobile() || e.pointerType === 'touch' || locked(item.dataset.type)) return;
  e.preventDefault(); item.focus({ preventScroll: true });
  dnd.down(e, { kind: 'new', type: item.dataset.type });
});

const app = {
  rowsEl,
  theme: () => ui.theme,
  isStack,
  slot: id => cache.get(id)?.el,
  scroller: () => (isMobile() ? document.scrollingElement : canvas),
  dropArea: () => (isMobile() ? { left: 0, right: innerWidth, top: 60, bottom: innerHeight - 70 } : canvas.getBoundingClientRect()),
  dragStart(spec) {
    if (!editing()) return null;
    closeMenu();
    const rows = M.clone(rowsNow()), original = M.clone(rows);
    let block, node, rect, width;
    if (spec.kind === 'move') {
      const at = M.locate(rows, spec.id), slot = cache.get(spec.id)?.el;
      if (!at || !slot) return null;
      block = M.clone(at.b);
      rect = slot.getBoundingClientRect(); width = rect.width;
      node = $('.ed-card', slot).cloneNode(true);
      M.remove(rows, spec.id);
      ui.sel = null;
    } else {
      block = M.makeBlock(spec.type);
      node = h('div', 'ed-card'); node.append(renderCard(block));
      width = 270;
      const r = $(`.ed-item[data-type="${spec.type}"]`, palette).getBoundingClientRect();
      rect = { left: r.left, top: r.top, width: r.width, height: r.height };
      ui.sel = null;
    }
    document.body.classList.add('drag-' + spec.kind);
    return { kind: spec.kind, block, base: rows, original, node, rect, width };
  },
  dragPreview(d) {
    const t = d.target;
    let rows;
    if (!t || t.none) rows = d.original;
    else if (t.trash || t.tab !== undefined) rows = d.base;
    else rows = M.insert(M.clone(d.base), t, M.clone(d.block));
    renderBoard({ rows: M.clone(rows), ph: d.block.id });
    $$('.ed-tab', tabsEl).forEach(el => el.classList.toggle('over', t?.tab === +el.dataset.tabdrop));
    $('#ed-trash').classList.toggle('over', !!t?.trash);
  },
  dragEnd(d, t) {
    document.body.classList.remove('drag-move', 'drag-new');
    $('#ed-trash').classList.remove('over');
    const id = d.block.id;
    if (t.none) {
      if (d.kind === 'move') ui.sel = id;
      render();
      return d.kind === 'move' ? cache.get(id).el : null;
    }
    if (t.trash) {
      if (d.kind === 'move') { ui.sel = id; removeBlock(id); } else render();
      return null;
    }
    if (t.tab !== undefined) {
      mutate(() => { const v = viewOf(); if (d.kind === 'move') M.remove(v.tabs[ui.tab].rows, id); M.insert(v.tabs[t.tab].rows, { row: v.tabs[t.tab].rows.length }, M.clone(d.block)); });
      ui.tab = t.tab; ui.sel = id;
      render();
      return cache.get(id).el;
    }
    const rows = M.insert(M.clone(d.base), t, M.clone(d.block));
    mutate(() => { tabOf().rows = rows; });
    ui.sel = id;
    render();
    announce(where(id));
    return cache.get(id).el;
  },
  landed(el) {
    if (S.reduce) return;
    $('.ed-card', el).animate([{ transform: 'scale(1.035)' }, { transform: 'scale(.985)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
    const r = el.getBoundingClientRect(); ring(r.left + r.width / 2, r.top + r.height / 2);
  },
  resizeStart(id) {
    const at = find(id);
    if (!at) return null;
    resizeBase = M.clone(rowsNow()); resizePending = null;
    return { spans: M.allowedSpans(at.row, at.b), row: cache.get(id).el.parentElement.getBoundingClientRect() };
  },
  resizePreview(id, axis, v) {
    const rows = M.clone(resizeBase), at = M.locate(rows, id);
    if (axis === 'w') M.setSpan(at.row, at.b, v); else at.b.height = v;
    resizePending = rows;
    renderBoard({ rows, animate: axis === 'w' });
    const slot = cache.get(id).el;
    let badge = $('.ed-sizebadge', slot);
    if (!badge) { badge = h('span', 'ed-sizebadge'); slot.append(badge); }
    badge.textContent = axis === 'w' ? M.SPAN_LABEL[v] : M.HEIGHTS.find(x => x[0] === v)[1];
  },
  resizeEnd(commit) {
    $('.ed-sizebadge', rowsEl)?.remove();
    if (commit && resizePending) mutate(() => { tabOf().rows = resizePending; });
    resizeBase = resizePending = null;
    render();
  },
};

/* ---------- intro: the editor assembles itself ---------- */
function stagger(delay = 0) {
  if (S.reduce) return;
  $$('.ed-slot', rowsEl).forEach((el, i) => el.animate([
    { opacity: 0, transform: 'perspective(900px) translate3d(0,-46px,150px) rotateX(-38deg)' },
    { opacity: 1, transform: 'perspective(900px) translate3d(0,0,0) rotateX(0)' },
  ], { duration: 720, delay: delay + i * 75, easing: SPRING, fill: 'backwards' }));
}
function intro() {
  if (S.reduce) return;
  const from = (el, transform, delay, duration = 850) => el && el.animate([{ opacity: 0, transform }, { opacity: 1, transform: 'none' }], { duration, delay, easing: EASE, fill: 'backwards' });
  from(win, 'perspective(1700px) translate3d(0,90px,-260px) rotateX(24deg)', 0, 1000);
  from(bar, 'perspective(1200px) translateY(-46px) rotateX(70deg)', 280);
  if (!isMobile()) {
    from(palette, 'perspective(1200px) translateX(-90px) rotateY(48deg)', 340);
    from(insp, 'perspective(1200px) translateX(90px) rotateY(-48deg)', 340);
    $$('.ed-item', palette).slice(0, 12).forEach((el, i) => from(el, 'translateX(-22px)', 520 + i * 45, 500));
  }
  stagger(480);
}

/* ---------- layout changes ---------- */
function relayout() {
  closeMenu(); closeSheet();
  if (isMobile()) $('#ed-sheet-body').append(palette, insp);
  else { win.insertBefore(palette, canvas); win.append(insp); palette.hidden = false; insp.hidden = false; }
  render({ animate: false });
}

/* ---------- boot ---------- */
buildBar(); buildPalette();
dnd = initDnd(app);
scene = initScene($('#ed-sky'));
S.ui.wire(rowsEl);
/* runs after the shared wiring: single-choice pickers, and no "NaN%" at zero votes */
rowsEl.addEventListener('click', e => {
  const chip = e.target.closest('[data-role]');
  if (chip && chip.parentElement.dataset.multi === '0') $$('[data-role]', chip.parentElement).forEach(c => c !== chip && c.setAttribute('aria-pressed', 'false'));
  if (e.target.closest('.sb-opt')) $$('[data-pct]', e.target.closest('[data-poll]')).forEach(p => { if (p.textContent === 'NaN%') { p.textContent = '0%'; p.closest('.sb-opt').querySelector('.bar i').style.setProperty('--v', '0%'); } });
});
applyColor();
relayout();
mqMobile.addEventListener('change', relayout);
mqNarrow.addEventListener('change', relayout);
let rz = 0;
addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { closeMenu(); measure(); placeTools(); }); }, { passive: true });
/* mobile: the fixed bottom stack must never cover the last block */
new ResizeObserver(([e]) => document.body.style.setProperty('--ed-dock', e.target.offsetHeight + 'px')).observe($('#ed-dock'));
S.fontsReady.then(() => { measure(); placeTools(); });
document.body.classList.add('ed-ready');
intro();
