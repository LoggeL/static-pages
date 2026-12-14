/* 30 · Editor. A small but real board editor: state -> draft board, "Save changes" -> member device. */
import { S } from './core.js';

const root = document.getElementById('editor');
if (root) init(root);

function init(root) {
  const $ = s => root.querySelector(s);
  const stage = $('.ed-stage'), win = $('.ed-window'), viewport = $('.ed-viewport'), device = $('.ed-device'), bezel = $('.ed-bezel');
  const fitEl = $('.ed-fit'), board = $('.ed-board'), sweep = $('.ed-sweep b'), palette = $('.ed-palette'), palList = $('.ed-pal'), swatches = $('.ed-swatches');
  const tablist = $('.ed-tablist'), addTabBtn = $('.ed-addtab'), insp = $('.ed-inspector'), saveBtn = $('.ed-save');
  const statusB = $('.ed-status b'), statusS = $('.ed-status small'), chip = $('.ed-chip'), msg = $('.ed-msg');
  const liveCol = $('.ed-live'), member = $('.ed-member'), mtabs = $('.ed-mtabs'), mscroll = $('.ed-mscroll'), mboard = $('.ed-mboard');
  const basePath = $('.ed-beam-base'), glowPath = $('.ed-beam-glow'), comet = $('.ed-comet'), halo = $('.ed-comet-halo'), gate = $('.ed-gate');
  const layer = $('.ed-layer'), cursor = $('.ed-cursor');

  const EASE = 'cubic-bezier(.2,.8,.2,1)';
  const stackedMq = matchMedia('(max-width: 899px)');
  const icon = d => `<svg viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`;

  /* ---------- the built-in blocks ---------- */
  const TYPES = {
    banner: ['Banner', 2, '<rect x="1.5" y="3" width="13" height="10" rx="2"/><path d="M4.5 8h7M4.5 10.5h4"/>'],
    event: ['Next event', 1, '<rect x="2.5" y="3.5" width="11" height="10" rx="2"/><path d="M2.5 7h11M5.5 2v3M10.5 2v3"/>'],
    poll: ['Poll', 1, '<path d="M3 13V9M8 13V3M13 13V6.5"/>'],
    roles: ['Role picker', 1, '<path d="M2.5 8.6V3.5a1 1 0 0 1 1-1h5.1l5 5-6.1 6.1z"/><path d="M5.5 5.5h.01"/>'],
    announce: ['Announcements', 1, '<path d="M2.5 6.500v3H5l6.500 3v-9L5 6.500zM14 6.500v3"/>'],
    boost: ['Boost goal', 1, '<path d="M8 1.500 13.500 7 8 14.500 2.500 7zM2.5 7h11"/>'],
    join: ['Join server', 1, '<path d="M9.5 2.500h3.500v11H9.500M2 8h7M6.500 5.500 9 8l-2.500 2.500"/>'],
    status: ['Discord status', 1, '<circle cx="8" cy="8" r="5.500"/><circle cx="8" cy="8" r="1.500"/>'],
  };
  const COLORS = [['#5865f2', 'Blurple'], ['#d4511c', 'Porch orange'], ['#1f809f', 'Teal'], ['#8262dc', 'Violet'], ['#1e8255', 'Green'], ['#bd4177', 'Pink']];
  const name = t => TYPES[t][0];
  const item = (t, w = TYPES[t][1]) => ({ t, w, h: 1 });
  const copy = o => JSON.parse(JSON.stringify(o));

  /* state = draft in the editor, saved = last save, live = what the member device shows (follows after the pulse) */
  let state = { color: COLORS[0][0], tabs: [{ name: 'Home', items: [item('banner'), item('event'), item('poll'), item('announce')] }, { name: 'Games', items: [item('roles', 2)] }] };
  let saved = copy(state), live = copy(state);
  let tab = 0, liveTab = 0, mode = 'desktop', selected = null, k = 1;
  const past = [], future = [];

  const find = (t, st = state) => {
    for (let ti = 0; ti < st.tabs.length; ti++) { const i = st.tabs[ti].items.findIndex(x => x.t === t); if (i >= 0) return { ti, i, item: st.tabs[ti].items[i] }; }
    return null;
  };
  const isDirty = () => JSON.stringify(state) !== JSON.stringify(saved);
  const say = text => { msg.textContent = text; };
  // preview blocks are pictures of blocks: no real buttons inside, so a tap anywhere hits the block
  const blockHTML = t => S.ui.block(t, 'pixel').replace(/ style="--s-accent:[^"]*"| aria-pressed="false"/g, '').replace(/<button type="button"/g, '<span').replace(/<\/button>/g, '</span>');

  /* ---------- static controls ---------- */
  palList.innerHTML = Object.entries(TYPES).map(([t, [n, , d]]) => `<li><button type="button" class="ed-pal-item" data-type="${t}">${icon(d)}<span>${n}</span><i aria-hidden="true"></i></button></li>`).join('');
  swatches.innerHTML = COLORS.map(([c, n]) => `<button type="button" class="ed-sw" data-color="${c}" style="--c:${c}" aria-label="${n}" title="${n}" aria-pressed="false"></button>`).join('');

  /* ---------- rendering ---------- */
  function makeCell(t) {
    const c = document.createElement('div');
    c.className = 'ed-cell'; c.dataset.type = t; c.tabIndex = 0; c.setAttribute('role', 'group');
    c.innerHTML = `${blockHTML(t)}<span class="ed-mark" aria-hidden="true"></span><div class="ed-tools">
      <button type="button" data-act="w"></button>
      <button type="button" data-act="h" aria-label="Tall block" title="Height">${icon('<path d="M8 2.500v11M5 5.500l3-3 3 3M5 10.500l3 3 3-3"/>')}</button>
      <button type="button" data-act="x" aria-label="Remove block" title="Remove">${icon('<path d="m4 4 8 8M12 4l-8 8"/>')}</button></div>`;
    c.querySelector('.sb').inert = true;
    return c;
  }

  /** which blocks in the draft differ from what members see: New, Resized or Moved */
  function draftMarks() {
    const marks = new Map();
    state.tabs.forEach((tb, ti) => {
      const common = [];
      for (const it of tb.items) {
        const was = find(it.t, saved);
        if (!was) marks.set(it.t, 'New');
        else if (was.ti !== ti) marks.set(it.t, 'Moved');
        else { common.push({ t: it.t, pos: was.i }); if (was.item.w !== it.w || was.item.h !== it.h) marks.set(it.t, 'Resized'); }
      }
      // longest run that kept its order; everything outside it has moved
      const runs = [];
      common.forEach((c, i) => { let best = [c]; for (let j = 0; j < i; j++) if (common[j].pos < c.pos && runs[j].length >= best.length) best = [...runs[j], c]; runs.push(best); });
      const keep = new Set(runs.reduce((a, b) => b.length > a.length ? b : a, []).map(c => c.t));
      common.forEach(c => { if (!keep.has(c.t)) marks.set(c.t, 'Moved'); });
    });
    return marks;
  }

  function renderBoard() {
    const had = document.activeElement, items = state.tabs[tab].items, marks = draftMarks();
    const have = new Map([...board.querySelectorAll(':scope > .ed-cell')].map(c => [c.dataset.type, c]));
    board.querySelector(':scope > .ed-empty')?.remove();
    let prev = null;
    for (const it of items) {
      const c = have.get(it.t) || makeCell(it.t);
      have.delete(it.t);
      c.dataset.w = it.w; c.dataset.h = it.h;
      c.classList.toggle('sel', selected === it.t);
      c.classList.toggle('is-lifted', drag?.type === it.t);
      c.classList.toggle('is-draft', marks.has(it.t));
      c.querySelector('.ed-mark').textContent = marks.get(it.t) || '';
      c.setAttribute('aria-label', `${name(it.t)} block, ${it.w === 2 ? 'full' : 'half'} width${it.h === 2 ? ', tall' : ''}${marks.has(it.t) ? ', not saved yet' : ''}. Arrow keys move, W width, H height, Delete removes.`);
      const wb = c.querySelector('[data-act="w"]'), label = it.w === 2 ? 'Make half width' : 'Make full width';
      wb.setAttribute('aria-label', label); wb.title = label;
      wb.innerHTML = icon(it.w === 2 ? '<rect x="2" y="4" width="5" height="8" rx="1"/><rect x="9" y="4" width="5" height="8" rx="1" stroke-dasharray="2 2"/>' : '<rect x="2" y="4" width="12" height="8" rx="1"/><path d="M5 8h6"/>');
      c.querySelector('[data-act="h"]').setAttribute('aria-pressed', it.h === 2);
      const want = prev ? prev.nextSibling : board.firstChild;
      if (want !== c) board.insertBefore(c, want);
      prev = c;
    }
    have.forEach(c => c.remove());
    if (!items.length && !drag) board.insertAdjacentHTML('beforeend', '<p class="ed-empty">Empty tab. Add a block.</p>');
    if (had && had !== document.activeElement && board.contains(had)) had.focus({ preventScroll: true });
  }

  function renderTabs() {
    if (tablist.children.length !== state.tabs.length) tablist.innerHTML = state.tabs.map((tb, i) => `<button type="button" data-tab="${i}">${tb.name}</button>`).join('');
    [...tablist.children].forEach((b, i) => b.setAttribute('aria-pressed', i === tab));
    addTabBtn.hidden = state.tabs.length >= 3;
  }

  function renderControls() {
    root.style.setProperty('--ed-accent', state.color);
    palList.querySelectorAll('.ed-pal-item').forEach(b => {
      const used = !!find(b.dataset.type);
      b.classList.toggle('is-used', used);
      b.setAttribute('aria-label', used ? `${name(b.dataset.type)}, already on the board. Show it` : `Add ${name(b.dataset.type)}`);
    });
    swatches.querySelectorAll('.ed-sw').forEach(b => b.setAttribute('aria-pressed', b.dataset.color === state.color));
    $('[data-act="undo"]').setAttribute('aria-disabled', !past.length);
    $('[data-act="redo"]').setAttribute('aria-disabled', !future.length);
    const dirty = isDirty();
    root.classList.toggle('is-dirty', dirty);
    saveBtn.setAttribute('aria-disabled', !dirty);
    statusB.textContent = dirty ? 'Unsaved changes' : 'Saved';
    statusS.textContent = dirty ? 'Members still see the old board' : 'Members see this board';
    chip.textContent = dirty ? 'Still the old board' : 'Up to date';
    const found = selected && find(selected);
    insp.classList.toggle('has-sel', !!found);
    insp.querySelector('.ed-insp-name').textContent = found ? `${name(selected)} selected` : 'Tap to edit · hold to drag';
    insp.querySelectorAll('button').forEach(b => { b.disabled = !found; });
    insp.querySelector('[data-act="w"]').textContent = found && found.item.w === 2 ? 'Half width' : 'Full width';
    insp.querySelector('[data-act="h"]').textContent = found && found.item.h === 2 ? 'Shorter' : 'Taller';
  }

  /** desktop preview zooms out a little when the board gets taller than the canvas; the phone preview scrolls */
  function fit() {
    k = 1;
    Object.assign(board.style, { transform: '', width: '', transformOrigin: '' }); fitEl.style.height = '';
    if (stackedMq.matches) return;
    const avail = viewport.clientHeight - 26;
    if (mode === 'phone') { // smaller type, same phone width
      k = .82;
      Object.assign(board.style, { width: `${100 / k}%`, transformOrigin: '0 0', transform: `scale(${k})` });
      fitEl.style.height = `${board.offsetHeight * k}px`;
    } else {
      const h = board.offsetHeight;
      if (h > avail && avail > 0) {
        k = Math.max(.55, avail / h);
        board.style.transform = `scale(${k})`; fitEl.style.height = `${h * k}px`;
      }
    }
    fade($('.ed-screen'));
  }
  /** soft bottom edge while there is more to scroll to */
  function fade(el) { el.classList.toggle('is-scroll', !stackedMq.matches && el.scrollHeight - el.scrollTop - el.clientHeight > 6); }

  function render() {
    tab = Math.min(tab, state.tabs.length - 1);
    if (selected && find(selected)?.ti !== tab) selected = null;
    renderTabs(); renderBoard(); renderControls(); fit();
  }

  /* ---------- FLIP ---------- */
  const rects = () => {
    const m = new Map();
    board.querySelectorAll(':scope > .ed-cell, :scope > .ed-slot').forEach(c => { const r = c.getBoundingClientRect(); if (r.width) m.set(c.dataset.type, r); });
    return m;
  };
  function flip(before, duration = 520) {
    if (S.reduce) return;
    board.querySelectorAll(':scope > .ed-cell, :scope > .ed-slot').forEach(c => {
      c.getAnimations().forEach(a => a.cancel());
      const a = before.get(c.dataset.type), b = c.getBoundingClientRect();
      if (!b.width) return;
      if (!a) { c.animate([{ opacity: 0, transform: `translate(${c.offsetWidth * .1}px, ${c.offsetHeight * .1}px) scale(.8)` }, { opacity: 1, transform: 'none' }], { duration, easing: EASE }); return; }
      const dx = (a.left - b.left) / k, dy = (a.top - b.top) / k, sx = a.width / b.width, sy = a.height / b.height;
      if (Math.abs(dx) < .5 && Math.abs(dy) < .5 && Math.abs(sx - 1) < .01 && Math.abs(sy - 1) < .01) return;
      c.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` }, { transform: 'none' }], { duration, easing: EASE });
    });
  }

  /** every change to the draft goes through here: history, render, animate */
  function commit(change, { from } = {}) {
    const before = rects();
    if (from) before.set(from.type, from.rect);
    past.push(JSON.stringify(state)); future.length = 0;
    change();
    render(); flip(before);
  }
  function travel(a, b) {
    if (!a.length) return;
    const before = rects();
    b.push(JSON.stringify(state)); state = JSON.parse(a.pop());
    render(); flip(before);
  }

  function reveal(t) {
    const c = board.querySelector(`:scope > .ed-cell[data-type="${t}"]`);
    if (!c) return;
    c.classList.remove('is-flash'); void c.offsetWidth; c.classList.add('is-flash');
    const scr = $('.ed-screen');
    if (scr.scrollHeight > scr.clientHeight + 2) { // layout offsets, so running animations do not count
      const top = board.offsetTop + (c.offsetTop - board.offsetTop) * k, bottom = top + c.offsetHeight * k;
      if (bottom > scr.scrollTop + scr.clientHeight + 4 || top < scr.scrollTop - 4) scr.scrollTo({ top: top - 10, behavior: S.reduce ? 'auto' : 'smooth' });
    }
  }

  function add(t) {
    const f = find(t);
    if (f) { if (tab !== f.ti) { tab = f.ti; selected = t; render(); } else { selected = t; render(); } reveal(t); return; }
    commit(() => state.tabs[tab].items.push(item(t)));
    reveal(t); say(`${name(t)} added to ${state.tabs[tab].name}. Not saved yet.`);
  }

  function poof(cell) {
    if (S.reduce) return;
    const r = cell.getBoundingClientRect(), g = document.createElement('div');
    g.className = 'ed-ghost'; g.innerHTML = cell.querySelector('.sb').outerHTML;
    Object.assign(g.style, { width: `${cell.offsetWidth}px`, height: `${cell.offsetHeight}px`, left: `${r.left}px`, top: `${r.top}px`, transformOrigin: '0 0', transform: `scale(${k})` });
    layer.append(g);
    g.animate([{ opacity: 1, translate: '0 0', rotate: '0deg' }, { opacity: 0, translate: '-14px 30px', rotate: '-7deg', filter: 'blur(5px)' }], { duration: 420, easing: 'ease-out', fill: 'forwards' }).finished.then(() => g.remove()).catch(() => g.remove());
  }

  function act(what, t) {
    const f = find(t);
    if (!f) return;
    if (what === 'w') commit(() => { const it = find(t).item; it.w = it.w === 2 ? 1 : 2; });
    else if (what === 'h') commit(() => { const it = find(t).item; it.h = it.h === 2 ? 1 : 2; });
    else if (what === 'up' || what === 'down') {
      const j = f.i + (what === 'up' ? -1 : 1);
      if (j < 0 || j >= state.tabs[f.ti].items.length) return;
      commit(() => { const list = state.tabs[f.ti].items; const [it] = list.splice(f.i, 1); list.splice(j, 0, it); });
    } else if (what === 'x') {
      const cell = board.querySelector(`:scope > .ed-cell[data-type="${t}"]`);
      if (cell) poof(cell);
      if (selected === t) selected = null;
      commit(() => { const at = find(t); state.tabs[at.ti].items.splice(at.i, 1); });
      say(`${name(t)} removed. Not saved yet.`);
    }
  }

  function setColor(c) {
    if (c === state.color) return;
    commit(() => { state.color = c; });
    if (!S.reduce) sweep.animate([{ opacity: .0, transform: 'translateX(-110%) skewX(-12deg)' }, { opacity: .8, offset: .35 }, { opacity: 0, transform: 'translateX(230%) skewX(-12deg)' }], { duration: 750, easing: 'ease-in-out' });
  }

  function setMode(m) {
    if (m === mode) return;
    const before = rects(), r0 = device.getBoundingClientRect();
    mode = m; device.dataset.device = m;
    root.querySelectorAll('.ed-seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.device === m));
    $('.ed-screen').scrollTop = 0;
    fit(); flip(before, 650);
    const r1 = device.getBoundingClientRect();
    if (!S.reduce) bezel.animate([{ top: `${r0.top - r1.top}px`, left: `${r0.left - r1.left}px`, right: `${r1.right - r0.right}px`, bottom: `${r1.bottom - r0.bottom}px` }, { top: '0px', left: '0px', right: '0px', bottom: '0px' }], { duration: 650, easing: EASE });
    say(`${m === 'phone' ? 'Phone' : 'Desktop'} preview`);
    layoutBeam();
  }

  /* ---------- drag and drop ---------- */
  let drag = null, pending = null, noClick = false;

  function startDrag(type, from, x, y) {
    const f = find(type), it = f ? f.item : item(type);
    const cell = from === 'board' ? board.querySelector(`:scope > .ed-cell[data-type="${type}"]`) : null;
    const g = document.createElement('div');
    g.className = 'ed-ghost'; g.innerHTML = blockHTML(type);
    const column = mode === 'phone' || it.w === 2 ? board.clientWidth - 18 : (board.clientWidth - 27) / 2;
    const w = cell ? cell.offsetWidth : column;
    g.style.width = `${w}px`;
    layer.append(g);
    let gx = w / 2, gy = 26;
    if (cell) { const r = cell.getBoundingClientRect(); gx = (x - r.left) / k; gy = (y - r.top) / k; g.style.height = `${cell.offsetHeight}px`; }
    g.style.transformOrigin = `${gx}px ${gy}px`;

    const slot = document.createElement('div');
    slot.className = 'ed-slot'; slot.dataset.type = type; slot.dataset.w = it.w; slot.dataset.h = it.h;
    slot.style.height = `${cell ? cell.offsetHeight : g.offsetHeight}px`;

    drag = { type, from, item: copy(it), g, gx, gy, slot, index: null, lastX: x, tilt: 0, moved: 0, overBin: false, tabTimer: 0, tabOver: null };
    root.classList.add('is-dragging');
    if (from === 'board') root.classList.add('is-moving');
    selected = null;
    board.querySelectorAll('.ed-cell.sel').forEach(c => c.classList.remove('sel'));
    board.querySelector(':scope > .ed-empty')?.remove();
    if (cell) { drag.index = f.i; board.insertBefore(slot, cell); cell.classList.add('is-lifted'); }
    moveDrag(x, y);
  }

  const inside = (r, x, y, pad = 0) => x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
  const others = () => [...board.querySelectorAll(':scope > .ed-cell:not(.is-lifted)')];

  function placeSlot(i) {
    if (i === drag.index && (i === null) === !drag.slot.isConnected) return;
    const before = rects();
    drag.index = i;
    if (i === null) drag.slot.remove();
    else board.insertBefore(drag.slot, others()[i] || null);
    fit(); flip(before, 380);
    drag.moved = performance.now();
  }

  function moveDrag(x, y) {
    const d = drag;
    d.x = x; d.y = y;
    d.tilt = S.clamp(d.tilt * .7 + (x - d.lastX) * .25, -5, 5); d.lastX = x;
    d.g.style.transform = `translate(${x - d.gx}px, ${y - d.gy}px) scale(${k * 1.03}) rotate(${S.reduce ? 0 : d.tilt}deg)`;

    const tabBtn = [...tablist.children].find(b => inside(b.getBoundingClientRect(), x, y, 6));
    if (tabBtn !== d.tabOver) {
      d.tabOver?.classList.remove('is-target');
      clearTimeout(d.tabTimer);
      d.tabOver = tabBtn;
      if (tabBtn && +tabBtn.dataset.tab !== tab) {
        tabBtn.classList.add('is-target');
        d.tabTimer = setTimeout(() => { if (drag !== d) return; d.slot.remove(); d.index = null; tab = +tabBtn.dataset.tab; render(); tabBtn.classList.remove('is-target'); }, 320);
      }
    }

    d.overBin = d.from === 'board' && !stackedMq.matches && inside(palette.getBoundingClientRect(), x, y);
    root.classList.toggle('is-over-bin', d.overBin);
    if (!inside(viewport.getBoundingClientRect(), x, y, 8)) { placeSlot(null); return; }
    if (performance.now() - d.moved < 170) return;
    const br = board.getBoundingClientRect(), lx = (x - br.left) / k, ly = (y - br.top) / k;
    const s = d.slot;
    if (s.isConnected && lx >= s.offsetLeft && lx <= s.offsetLeft + s.offsetWidth && ly >= s.offsetTop && ly <= s.offsetTop + s.offsetHeight) return;
    const single = mode === 'phone';
    const index = others().filter(c => {
      const full = single || c.dataset.w === '2' || d.item.w === 2;
      if (full) return c.offsetTop + c.offsetHeight / 2 < ly;
      return c.offsetTop + c.offsetHeight <= ly || (c.offsetTop <= ly && c.offsetLeft + c.offsetWidth / 2 < lx);
    }).length;
    placeSlot(index);
  }

  function endDrag(cancel = false) {
    const d = drag;
    if (!d) return;
    clearTimeout(d.tabTimer); d.tabOver?.classList.remove('is-target');
    const rect = d.g.getBoundingClientRect();
    let index = d.index;
    if (!cancel && index === null && d.tabOver) { // dropped on a tab: append it there
      tab = +d.tabOver.dataset.tab;
      index = state.tabs[tab].items.filter(x => x.t !== d.type).length;
    }
    drag = null;
    root.classList.remove('is-dragging', 'is-moving', 'is-over-bin');
    const from = { type: d.type, rect };
    const lift = () => { const at = find(d.type); if (at) state.tabs[at.ti].items.splice(at.i, 1); };
    if (!cancel && index !== null) {
      const at = find(d.type);
      d.slot.remove(); d.g.remove();
      if (at && at.ti === tab && at.i === index) { const before = rects(); before.set(d.type, rect); render(); flip(before, 380); return; }
      commit(() => { lift(); state.tabs[tab].items.splice(index, 0, d.item); }, { from });
      reveal(d.type);
      say(`${name(d.type)} placed on ${state.tabs[tab].name}. Not saved yet.`);
    } else if (!cancel && d.overBin) {
      d.slot.remove();
      if (!S.reduce) d.g.animate([{ opacity: 1 }, { opacity: 0, scale: '.5', filter: 'blur(4px)' }], { duration: 320, fill: 'forwards' }).finished.then(() => d.g.remove()).catch(() => d.g.remove());
      else d.g.remove();
      commit(lift);
      say(`${name(d.type)} removed. Not saved yet.`);
    } else {
      d.slot.remove(); d.g.remove();
      const f = find(d.type); if (f) tab = f.ti;
      const before = rects(); if (f) before.set(d.type, rect);
      render(); flip(before, 420);
    }
  }

  function onMove(e) {
    if (pending && !drag) {
      if (Math.hypot(e.clientX - pending.x, e.clientY - pending.y) < 6) return;
      startDrag(pending.type, pending.from, pending.x, pending.y);
    }
    if (drag) { e.preventDefault(); moveDrag(e.clientX, e.clientY); }
  }
  function onUp(e) {
    removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp);
    pending = null;
    if (drag) { noClick = true; setTimeout(() => { noClick = false; }, 0); endDrag(e.type === 'pointercancel'); }
    updateFlat();
  }
  win.addEventListener('pointerdown', e => {
    // fingers (and pens that also send touch events) use press-and-hold below
    if (e.button !== 0 || e.pointerType === 'touch' || (e.pointerType === 'pen' && 'ontouchstart' in window) || drag) return;
    if (e.target.closest('.ed-tools')) return;
    const pal = e.target.closest('.ed-pal-item'), cell = e.target.closest('.ed-board > .ed-cell');
    const src = pal || cell;
    if (!src || (pal && find(pal.dataset.type))) return;
    e.preventDefault(); // no text selection or native drag
    if (cell) cell.focus({ preventScroll: true });
    pending = { type: src.dataset.type, from: pal ? 'palette' : 'board', x: e.clientX, y: e.clientY };
    addEventListener('pointermove', onMove, { passive: false }); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
  });

  /* ---------- touch: a swipe scrolls the page as usual, press and hold picks a block up ---------- */
  const tapped = src => {
    const t = src.dataset.type;
    if (src.classList.contains('ed-pal-item')) add(t);
    else { selected = selected === t ? null : t; renderBoard(); renderControls(); }
  };
  let hold = null;
  win.addEventListener('touchmove', () => {}, { passive: false }); // must exist before a touch starts, or a held drag cannot stop scrolling
  win.addEventListener('touchstart', e => {
    if (hold || drag || e.touches.length !== 1 || e.target.closest('.ed-tools')) return;
    const pal = e.target.closest('.ed-pal-item'), src = pal || e.target.closest('.ed-board > .ed-cell');
    if (!src || (pal && find(pal.dataset.type))) return;
    const first = e.touches[0], node = e.target; // events keep reaching this node even if a re-render detaches it
    const h = hold = { x0: first.clientX, y0: first.clientY, x: first.clientX, y: first.clientY, live: false, moved: false };
    const mine = ev => [...ev.changedTouches].find(t => t.identifier === first.identifier);
    const done = () => { clearTimeout(h.timer); hold = null; node.removeEventListener('touchmove', move); node.removeEventListener('touchend', end); node.removeEventListener('touchcancel', end); };
    const move = ev => {
      const t = mine(ev);
      if (!t) return;
      h.x = t.clientX; h.y = t.clientY;
      const far = Math.hypot(h.x - h.x0, h.y - h.y0) > 8;
      if (!h.live) { if (far) done(); return; } // a swipe: leave it to the page
      if (ev.cancelable) ev.preventDefault();
      if (far) h.moved = true;
      if (drag && h.moved) moveDrag(h.x, h.y);
    };
    const end = ev => {
      if (!mine(ev)) return;
      done();
      if (!h.live) return; // an ordinary tap: the click follows
      if (ev.cancelable) ev.preventDefault(); // no click after a hold
      noClick = true; setTimeout(() => { noClick = false; }, 50);
      endDrag(ev.type === 'touchcancel' || !h.moved);
      if (!h.moved && ev.type === 'touchend') tapped(src);
      updateFlat();
    };
    node.addEventListener('touchmove', move, { passive: false });
    node.addEventListener('touchend', end);
    node.addEventListener('touchcancel', end);
    h.timer = setTimeout(() => {
      h.live = true;
      killDemo();
      startDrag(src.dataset.type, pal ? 'palette' : 'board', h.x, h.y);
      if (!S.reduce) drag.g.animate([{ scale: '1' }, { scale: '1.09' }, { scale: '1' }], { duration: 280 });
      updateFlat();
    }, 380);
  }, { passive: true });
  win.addEventListener('contextmenu', e => { if (hold) e.preventDefault(); });
  // near the top or bottom of the screen, a held block scrolls the page along
  S.onFrame((t, dt) => {
    if (!hold?.moved || !drag) return;
    const top = 120, bottom = innerHeight - 90, over = hold.y < top ? hold.y - top : hold.y > bottom ? hold.y - bottom : 0;
    if (!over) return;
    scrollBy({ top: over * dt * 9, behavior: 'instant' });
    moveDrag(hold.x, hold.y);
  }, stage);

  /* ---------- clicks and keys ---------- */
  win.addEventListener('click', e => {
    if (noClick) return;
    const t = e.target;
    const pal = t.closest('.ed-pal-item'), tool = t.closest('.ed-tools button'), cell = t.closest('.ed-board > .ed-cell');
    const sw = t.closest('.ed-sw'), tb = t.closest('.ed-tablist button'), dev = t.closest('.ed-seg button'), hist = t.closest('.ed-hist button'), ins = t.closest('.ed-insp-acts button');
    if (pal) add(pal.dataset.type);
    else if (tool) act(tool.dataset.act, cell.dataset.type);
    else if (cell) { selected = selected === cell.dataset.type ? null : cell.dataset.type; renderBoard(); renderControls(); }
    else if (ins) act(ins.dataset.act, selected);
    else if (sw) setColor(sw.dataset.color);
    else if (tb) { const before = new Map(); tab = +tb.dataset.tab; selected = null; board.replaceChildren(); render(); flip(before, 420); }
    else if (t.closest('.ed-addtab')) { commit(() => { state.tabs.push({ name: 'Events', items: [] }); tab = state.tabs.length - 1; }); say('Tab added'); }
    else if (dev) setMode(dev.dataset.device);
    else if (hist) hist.dataset.act === 'undo' ? travel(past, future) : travel(future, past);
    else if (t.closest('.ed-save')) save();
    else if (selected && t.closest('.ed-canvas') && !t.closest('.ed-inspector')) { selected = null; renderBoard(); renderControls(); }
  });
  win.addEventListener('keydown', e => {
    const cell = e.target.closest('.ed-board > .ed-cell');
    if (!cell || e.target !== cell || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = cell.dataset.type, key = e.key.toLowerCase();
    const what = key === 'arrowleft' || key === 'arrowup' ? 'up' : key === 'arrowright' || key === 'arrowdown' ? 'down' : key === 'w' ? 'w' : key === 'h' ? 'h' : key === 'delete' || key === 'backspace' ? 'x' : null;
    if (what) { e.preventDefault(); act(what, t); if (what === 'x') (board.querySelector('.ed-cell') || palList.querySelector('button')).focus({ preventScroll: true }); }
    else if (key === 'enter' || key === ' ') { e.preventDefault(); selected = selected === t ? null : t; renderBoard(); renderControls(); }
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && drag) { pending = null; endDrag(true); } });

  /* ---------- member device ---------- */
  function renderMember(pop) {
    liveTab = Math.min(liveTab, live.tabs.length - 1);
    root.style.setProperty('--ed-live', live.color);
    mtabs.innerHTML = live.tabs.map((tb, i) => `<button type="button" data-tab="${i}" aria-pressed="${i === liveTab}">${tb.name}</button>`).join('');
    mboard.innerHTML = live.tabs[liveTab].items.map(it => `<div class="ed-mcell" data-w="${it.w}" data-h="${it.h}">${blockHTML(it.t)}</div>`).join('') || '<p class="ed-empty">Nothing here yet.</p>';
    mboard.querySelectorAll('.sb').forEach(a => { a.inert = true; });
    fitMember();
    if (pop && !S.reduce) [...mboard.children].forEach((c, i) => c.animate([{ opacity: 0, transform: 'translateY(26px) scale(.86)', filter: 'brightness(2.2)' }, { opacity: 1, transform: 'none', filter: 'brightness(1)' }], { duration: 560, delay: i * 75, easing: EASE, fill: 'backwards' }));
  }
  function fitMember() {
    mboard.style.zoom = 1;
    const design = stackedMq.matches ? 300 : 340;
    mboard.style.width = `${design}px`;
    const w = mscroll.clientWidth, h = mscroll.clientHeight, full = mboard.offsetHeight;
    if (w && full) mboard.style.zoom = stackedMq.matches ? w / design : Math.min(w / design, Math.max(w / design * .86, h / full));
    mboard.style.marginInline = 'auto';
    fade(mscroll);
  }
  for (const el of [$('.ed-screen'), mscroll]) el.addEventListener('scroll', () => fade(el), { passive: true });
  mtabs.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; liveTab = +b.dataset.tab; renderMember(false); mtabs.children[liveTab].focus({ preventScroll: true }); });

  /* ---------- beam and save pulse ---------- */
  let beamLen = 0, pulse = null;
  function layoutBeam() {
    const s = stage.getBoundingClientRect(), a = saveBtn.getBoundingClientRect(), m = member.getBoundingClientRect();
    if (!s.width) return;
    let d;
    if (stackedMq.matches) {
      const l = liveCol.getBoundingClientRect(), wr = win.getBoundingClientRect();
      const ax = a.left + a.width / 2 - s.left, ay = a.bottom - s.top, bx = l.left + l.width / 2 - s.left, by = l.top - s.top - 6, low = wr.bottom - s.top;
      d = `M${ax} ${ay} C${ax} ${low + 30} ${bx} ${low - 6} ${bx} ${by}`;
    } else {
      const ax = a.right - s.left - 2, ay = a.top + a.height / 2 - s.top, bx = m.left - s.left + 3, by = m.top - s.top + m.height * .6, dx = bx - ax;
      d = `M${ax} ${ay} C${ax + dx * .75} ${ay} ${bx - dx * .7} ${by} ${bx} ${by}`;
    }
    basePath.setAttribute('d', d); glowPath.setAttribute('d', d);
    beamLen = basePath.getTotalLength();
    // the gate sits where the line has left the editor window
    const wr = win.getBoundingClientRect();
    let at = beamLen / 2;
    if (!stackedMq.matches) {
      const edge = (wr.right + m.left) / 2 - s.left;
      for (let i = 0; i <= 20; i++) { const p = basePath.getPointAtLength(beamLen * i / 20); if (p.x >= edge) { at = beamLen * i / 20; break; } }
    } else {
      const edge = (wr.bottom + liveCol.getBoundingClientRect().top) / 2 - s.top;
      for (let i = 0; i <= 20; i++) { const p = basePath.getPointAtLength(beamLen * i / 20); if (p.y >= edge) { at = beamLen * i / 20; break; } }
    }
    const g = basePath.getPointAtLength(at);
    gate.style.left = `${g.x}px`; gate.style.top = `${g.y}px`; gate.style.visibility = 'visible';
  }

  let savedTab = 0;
  function land() {
    live = copy(saved); liveTab = Math.min(savedTab, live.tabs.length - 1);
    renderMember(true);
    member.classList.remove('is-hit'); void member.offsetWidth; member.classList.add('is-hit');
    renderControls();
    if (!isDirty()) chip.textContent = 'Updated just now';
    say('Saved. Members now see the new board.');
  }

  function save() {
    if (!isDirty()) return;
    const changed = [...draftMarks().keys()];
    saved = copy(state); savedTab = tab;
    renderBoard(); renderControls(); fit();
    changed.forEach(t => { const c = board.querySelector(`:scope > .ed-cell[data-type="${t}"]`); if (c) { c.classList.remove('is-flash'); void c.offsetWidth; c.classList.add('is-flash'); } });
    if (S.reduce) { land(); return; }
    chip.textContent = 'Sending…';
    root.classList.add('is-sending');
    layoutBeam();
    pulse = { t: 0 };
  }

  S.onFrame((t, dt) => {
    if (!pulse) return;
    pulse.t += dt / .85;
    const p = Math.min(1, pulse.t), e = p < .5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
    const at = basePath.getPointAtLength(e * beamLen), tail = beamLen * .5;
    for (const c of [comet, halo]) { c.setAttribute('cx', at.x); c.setAttribute('cy', at.y); c.style.opacity = 1; }
    glowPath.style.opacity = 1;
    glowPath.style.strokeDasharray = `${tail} ${beamLen + tail}`;
    glowPath.style.strokeDashoffset = tail - e * beamLen;
    if (p >= 1) {
      pulse = null;
      comet.style.opacity = halo.style.opacity = 0;
      glowPath.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500 }); glowPath.style.opacity = 0;
      root.classList.remove('is-sending');
      layoutBeam(); land();
    }
  }, stage);

  /* ---------- the window floats tilted and flattens when you work on it ---------- */
  let hover = false, focused = false, amount = S.reduce || stackedMq.matches ? 0 : 1, lastTransform = null;
  let flat = false;
  function updateFlat() { flat = hover || focused || !!drag || demo.running; }
  win.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { hover = true; updateFlat(); } });
  win.addEventListener('pointerleave', () => { hover = false; updateFlat(); });
  win.addEventListener('focusin', e => { focused = e.target.matches(':focus-visible'); updateFlat(); });
  win.addEventListener('focusout', e => { if (!win.contains(e.relatedTarget)) { focused = false; updateFlat(); } });
  S.onFrame((t, dt) => {
    const target = flat || stackedMq.matches || S.reduce ? 0 : 1;
    const prev = amount;
    amount = S.damp(amount, target, 8, dt);
    if (Math.abs(amount - target) < .003) amount = target;
    const bob = (Math.sin(t * .9) * 4 * amount).toFixed(2);
    const tr = amount ? `translateY(${bob}px) perspective(1800px) rotateY(${((7 + S.pointer.nx * 4) * amount).toFixed(2)}deg) rotateX(${((4 - S.pointer.ny * 3) * amount).toFixed(2)}deg)` : '';
    if (tr !== lastTransform) { win.style.transform = tr; lastTransform = tr; }
    if (prev !== amount && !pulse) layoutBeam();
  }, stage);

  /* ---------- ghost cursor demo: one drag, one colour, one save ---------- */
  const demo = { dead: S.reduce, running: false, drag: null };
  const tweens = new Set();
  S.onFrame((t, dt) => {
    for (const w of tweens) {
      if (demo.dead) { tweens.delete(w); w.reject(new Error('demo cancelled')); continue; }
      w.t += dt * 1000;
      const p = Math.min(1, w.t / w.ms);
      w.fn?.(p);
      if (p >= 1) { tweens.delete(w); w.resolve(); }
    }
  }, stage);
  const tween = (ms, fn) => new Promise((resolve, reject) => { if (demo.dead) reject(new Error('demo cancelled')); else tweens.add({ t: 0, ms, fn, resolve, reject }); });

  function killDemo() {
    if (demo.dead) return;
    demo.dead = true; demo.running = false;
    if (demo.drag && drag === demo.drag) endDrag(true);
    demo.drag = null;
    cursor.classList.remove('is-on', 'is-down');
    updateFlat();
  }
  // mouse and pen cancel on press; touch only on a real tap, so scrolling past does not count
  root.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') killDemo(); }, true);
  root.addEventListener('click', e => { if (e.isTrusted) killDemo(); }, true);
  root.addEventListener('keydown', killDemo, true);
  root.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) killDemo(); });
  // the ghost lives in a fixed layer: never leave it hanging over another chapter
  new IntersectionObserver(([e]) => { if (e.intersectionRatio < .12 && demo.running) killDemo(); }, { threshold: [0, .12] }).observe(stage);
  let roamed = 0;
  stage.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && demo.running) { roamed += Math.abs(e.movementX) + Math.abs(e.movementY); if (roamed > 60) killDemo(); } });

  const spot = (el, fx = .5, fy = .5) => () => { const r = el.getBoundingClientRect(); return [r.left + r.width * fx, r.top + r.height * fy]; };
  let pos = [0, 0];
  const setCursor = (x, y) => { pos = [x, y]; cursor.style.transform = `translate(${x}px, ${y}px)`; };
  async function glide(to, ms, along) {
    const [sx, sy] = pos;
    await tween(ms, p => {
      const e = p < .5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2, [tx, ty] = to();
      const x = sx + (tx - sx) * e, y = sy + (ty - sy) * e - Math.sin(p * Math.PI) * 24;
      setCursor(x, y); along?.(x, y);
    });
  }
  async function press(run) {
    cursor.classList.add('is-down'); await tween(170); run(); await tween(150); cursor.classList.remove('is-down');
  }

  async function runDemo() {
    try {
      await tween(700);
      if (demo.dead || find('boost')) return;
      demo.running = true; updateFlat();
      const boost = palList.querySelector('[data-type="boost"]');
      const narrow = stackedMq.matches; // aim so the "demo" tag lands beside labels, not on them
      setCursor(...spot(board, .96, .85)());
      cursor.classList.add('is-on');
      await glide(narrow ? spot(boost, .8, .86) : spot(boost, .84, .5), 800);
      if (stackedMq.matches || !S.fine) await press(() => add('boost'));
      else {
        cursor.classList.add('is-down'); await tween(220);
        startDrag('boost', 'palette', ...pos); demo.drag = drag;
        const target = () => {
          const a = board.querySelector(':scope > .ed-cell[data-type="announce"]').getBoundingClientRect();
          return [a.right + a.width * .55, a.top + a.height * .45];
        };
        await glide(target, 1100, (x, y) => drag === demo.drag && moveDrag(x, y));
        await tween(320, () => drag === demo.drag && moveDrag(...pos));
        endDrag(); demo.drag = null; cursor.classList.remove('is-down');
      }
      await tween(550);
      const orange = swatches.querySelector(`[data-color="${COLORS[1][0]}"]`);
      await glide(spot(orange), 800);
      await press(() => setColor(COLORS[1][0]));
      await tween(700);
      await glide(spot(saveBtn, .86, .66), 850);
      await tween(200);
      await press(() => save());
      await glide(spot(saveBtn, .2, 2.2), 700);
      await tween(500);
    } catch (err) {
      if (err.message !== 'demo cancelled') console.error(err);
    }
    cursor.classList.remove('is-on', 'is-down');
    demo.dead = true; demo.running = false;
    updateFlat();
  }

  /* ---------- start ---------- */
  if (S.reduce) { // no autoplay: show a draft next to the live board, ready to save
    state.tabs[0].items.push(item('boost')); state.color = COLORS[1][0];
    past.push(JSON.stringify(saved));
  }
  render(); renderMember(false);
  const relayout = () => { fit(); fitMember(); layoutBeam(); };
  new ResizeObserver(relayout).observe(stage);
  S.fontsReady.then(relayout);
  if (!demo.dead) S.whenVisible(viewport, runDemo, .6);
}
