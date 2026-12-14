/* 80 themes: ONE board, rendered four times on the same spot.
   wide:   scroll cuts it diagonally into four (like a prism); your theme wipes back over the whole board and
           the other copies are dealt out from behind it, side by side, as cards to pick.
           Picking recolours in place; it never moves the page.
   narrow: the four-way cut follows the scroll until you swipe or tap; then themes wipe over each other. */
import { S } from './core.js';

const root = document.getElementById('themes');
if (root) themes();

function themes() {
  const KEYS = ['light', 'ash', 'dark', 'onyx'];
  const NAMES = ['Light', 'Ash', 'Dark', 'Onyx'];
  const GLOW = ['#ffe9cf', '#8d93b0', '#5865f2', '#23233c'];
  const REST_GLOW = '#ffbba6';
  const { clamp, lerp, smooth } = S;
  const $ = sel => root.querySelector(sel);

  const stage = $('.th-stage'), deck = $('.th-deck'), beams = $('.th-beams');
  const radios = [...root.querySelectorAll('[role="radio"]')];
  const range = $('.th-size input'), live = $('.th-live');
  const wideQuery = matchMedia('(min-width: 900px)');

  let wide = wideQuery.matches, pinned = false;
  let picked = 2;            // the theme in front (and the whole board before the cut)
  let touched = false;       // the visitor has chosen a theme
  let single = false;        // narrow: one theme fills the board
  let wipe = null;           // narrow: { over, dir, w, goal }
  let W = 480, H = 500, stageW = 800, fit = 1, fs = 1;
  let split = 0, fan = 0, grow = 0;   // grow: the chosen band taking over the board
  let held = null;                    // wide: scroll position at which a theme was picked
  let cards = [];
  const cutNow = [null, null, null, null];

  const seams = [1, 2, 3].map(() => Object.assign(document.createElement('span'), { className: 'th-seam' }));
  seams.forEach(s => s.setAttribute('aria-hidden', 'true'));

  /* ---------- the four boards ---------- */
  function dress(board) {
    const banner = board.querySelector('.sb-banner');
    const tagline = banner.querySelector('p');
    tagline.innerHTML = 'A friendly server for co-op games. New here? <span class="th-link">Pick your games</span> below.';
    const stats = banner.querySelectorAll('.sb-stats b');
    stats[1]?.insertAdjacentHTML('afterbegin', '<span class="th-pulse" aria-hidden="true"></span>');
    stats[2]?.insertAdjacentHTML('beforeend', '<span class="th-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>');
    banner.insertAdjacentHTML('beforeend', '<span class="th-sheen" aria-hidden="true"></span>');
    board.querySelector('.sb-announce')?.insertAdjacentHTML('beforeend', '<p class="th-linkrow"><span class="th-link">Read the tournament rules</span></p>');
    const count = board.querySelector('[data-countdown]');
    if (count) count.textContent = 'Starts in 2d 4h 0m 0s';
  }

  function addCard(key, i) {
    const types = wide ? ['banner', 'event', 'poll', 'announce', 'roles'] : ['banner', 'poll', 'announce'];
    const el = document.createElement('div');
    el.className = 'th-card'; el.dataset.k = key;
    el.innerHTML = `<span class="th-halo"></span><div class="th-face">${S.ui.board('pixel', { types, theme: key })}<span class="th-shade"></span></div>`
      + `<span class="th-tag" data-k="${key}" aria-hidden="true"><i></i>${NAMES[i]}</span>`
      + `<button type="button" class="th-pick" tabindex="-1" aria-hidden="true" hidden></button>`;
    deck.append(el);
    const card = {
      el, face: el.querySelector('.th-face'), board: el.querySelector('.sboard'), shade: el.querySelector('.th-shade'),
      tag: el.querySelector('.th-tag'), pick: el.querySelector('.th-pick'), halo: el.querySelector('.th-halo'),
      L: 0, R: 0, x: null, z: 0, ry: 0, dim: 0, tx: null, tagW: 80, mode: '', hover: 0, over: 0, css: {},
    };
    dress(card.board);
    card.pick.addEventListener('click', e => { e.stopPropagation(); choose(i); });
    card.pick.addEventListener('pointerenter', () => { card.over = 1; });
    card.pick.addEventListener('pointerleave', () => { card.over = 0; });
    cards[i] = card;
  }
  function build() {
    deck.textContent = '';
    cards = [];
    KEYS.forEach(addCard);
    deck.append(...seams);
  }

  /* ---------- sizes (only on resize or a dial change, never per frame) ---------- */
  // sets the section's height, so it runs at once: nothing below moves when the boards arrive
  const pin = () => { pinned = wide && !S.reduce && innerHeight >= 600; root.classList.toggle('th-pinned', pinned); };
  function measure() {
    pin();
    const sw = stage.clientWidth;
    if (!sw) return;
    stageW = sw;
    W = wide ? Math.round(clamp(sw * .58, Math.min(400, sw - 16), 500)) : Math.min(460, sw);
    deck.style.width = W + 'px';
    const board = cards[0].board;
    const natural = () => { board.classList.add('th-auto'); const h = board.offsetHeight; board.classList.remove('th-auto'); return h; };
    if (wide) {
      stage.style.height = '';
      H = natural();
      fit = Math.min(1, (stage.clientHeight - 8) / (H + 100));
      cards.forEach(c => c.board.classList.remove('th-over'));
    } else {
      // a fixed window, like a phone screen: bigger text means less of the board fits
      root.style.setProperty('--fs', 1);
      H = natural();
      root.style.setProperty('--fs', fs);
      const more = natural() > H + 4;
      cards.forEach(c => c.board.classList.toggle('th-over', more));
      fit = 1;
      stage.style.height = H + 52 + 'px';
    }
    deck.style.height = H + 'px';
    cards.forEach(c => { c.tagW = c.tag.offsetWidth; });
    stage.style.setProperty('--deck-w', W * fit + 'px');
    stage.style.setProperty('--deck-h', H * fit + 'px');
  }

  /* ---------- the fan: side by side, left to right like the cuts; the picked one steps forward ---------- */
  const TURN = 24, DEPTH = 120;
  function fanShape() {
    const half = W / 2, cos = Math.cos(TURN * Math.PI / 180), sin = Math.sin(TURN * Math.PI / 180);
    const step = clamp((stageW / fit - W + 90) / 3, 44, W * .34);
    let min = -half, max = half;
    for (let j = 0; j < 4; j++) {
      const n = j - picked;
      if (!n) continue;
      const edge = (n * step + Math.sign(n) * half * cos) * 1600 / (1600 + DEPTH * Math.abs(n) - half * sin);
      min = Math.min(min, edge); max = Math.max(max, edge);
    }
    return { step, shift: -(min + max) / 2 };   // keeps the whole hand centred
  }

  const put = (card, el, prop, value) => {
    const key = prop + el.className;
    if (card.css[key] !== value) { card.css[key] = value; el.style[prop] = value; }
  };

  let lastAmb = '', lastGlow = '', lastChecked = -2, lastDeck = '';
  function render(dt, now = false) {
    const snap = now || S.reduce;
    const d = (cur, to, rate) => (snap || cur === null ? to : S.damp(cur, to, rate, dt));
    const still = root.hasAttribute('data-still');
    const tilt = wide && S.fine && !still && !S.reduce;
    const nx = tilt ? S.pointer.nx : 0, ny = tilt ? S.pointer.ny : 0;

    let splitTo, fanTo = 0;
    if (wide) {
      const p = pinned ? S.progress(root) : 1;
      splitTo = clamp((p - .04) / .37);
      fanTo = clamp((p - .49) / .31);
    } else splitTo = S.reduce ? 1 : clamp((S.through(stage) - .2) / .26);
    split = d(split, splitTo, 10);
    fan = d(fan, fanTo, 10);

    // the diagonal: x = cut + k * (H/2 - y)
    const k = (wide ? .22 : .13) + nx * .36;
    const kx = k * H / 2, off = Math.abs(kx) + 10;
    const OL = -off - W * .1, OR = W + off + W * .1;
    const cut = [OL];
    for (let j = 1; j <= 3; j++) {
      const fromLeft = j <= picked;
      const dist = fromLeft ? picked - j : j - picked - 1;
      const s = smooth(split, dist * .13, .74 + dist * .13);
      cut[j] = cutNow[j] = d(cutNow[j], lerp(fromLeft ? -off : W + off, W * j / 4 + nx * 44, s), 14);
    }
    cut[4] = OR;

    if (wipe && wipe.goal !== null) {
      wipe.w = d(wipe.w, wipe.goal, 9);
      if (Math.abs(wipe.w - wipe.goal) < .006) commit();
    }

    // first your theme wipes over the others (open), then they are dealt out from behind it (go)
    if (held !== null && (!pinned || Math.abs(S.progress(root) - held) > .03)) held = null;
    grow = d(grow, (wide ? held !== null : single) ? 1 : 0, 10);
    const open = wide ? Math.max(smooth(fan, 0, .24), grow) : grow;
    const go = smooth(fan, .16, .8);
    const frontL = lerp(cut[picked], OL, open), frontR = lerp(cut[picked + 1], OR, open);
    const covered = frontL <= -off + .5 && frontR >= W + off - .5;
    const hand = fanShape();

    cards.forEach((c, i) => {
      const front = i === picked, n = i - picked;

      /* band edges */
      if (front) { c.L = frontL; c.R = frontR; }
      else if (wipe && !wide && i === wipe.over) {
        c.L = wipe.dir > 0 ? lerp(W + off, OL, wipe.w) : OL;
        c.R = wipe.dir > 0 ? OR : lerp(-off, OR, wipe.w);
      } else if (!covered) { c.L = cut[i]; c.R = cut[i + 1]; }
      else if (wide) { c.L = OL; c.R = OR; }
      else c.L = c.R = OL;

      const full = c.L <= -off + .5 && c.R >= W + off - .5;
      const gone = c.R - c.L < 1 || c.R + Math.abs(kx) <= 0 || c.L - Math.abs(kx) >= W;
      put(c, c.face, 'visibility', gone ? 'hidden' : 'visible');
      put(c, c.face, 'clipPath', full ? 'none'
        : `polygon(${(c.L + kx).toFixed(1)}px -2px, ${(c.R + kx).toFixed(1)}px -2px, ${(c.R - kx).toFixed(1)}px ${H + 2}px, ${(c.L - kx).toFixed(1)}px ${H + 2}px)`);

      /* position: one stack, then the hand */
      const far = Math.abs(n);
      c.x = d(c.x, wide ? hand.shift + n * hand.step : 0, 9);
      c.z = d(c.z, wide ? -DEPTH * far : 0, 11);
      c.ry = d(c.ry, wide ? -Math.sign(n) * TURN : 0, 9);
      c.dim = d(c.dim, wide ? .05 * far : 0, 9);
      c.hover = d(c.hover, c.over && !front ? 1 : 0, 10);
      const x = c.x * go, z = c.z * go + c.hover * 46;
      put(c, c.el, 'transform', `perspective(1600px) translate3d(${x.toFixed(1)}px, ${(-c.hover * 8).toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${(c.ry * go).toFixed(2)}deg)`);
      put(c, c.el, 'zIndex', String(wipe && i === wipe.over ? 9500 : !wide && front ? 9400 : Math.round((1000 + z) * 8) - far));
      put(c, c.shade, 'opacity', (c.dim * go * (1 - c.hover)).toFixed(3));
      put(c, c.halo, 'opacity', (front ? 1 : clamp(go * 3)).toFixed(3));

      /* theme label: rides the top of its band, then sits on the part of its card that stays visible */
      const bandL = front ? c.L : cut[i], bandR = front ? c.R : cut[i + 1];
      const topL = clamp(bandL + kx, 0, W), topR = clamp(bandR + kx, 0, W);
      let tx = wide ? (topL + topR) / 2 : (clamp(bandL, 0, W) + clamp(bandR, 0, W)) / 2 + kx * .5 * (front ? 1 - open : 1);
      let op = clamp((topR - topL - 16) / 28) * (front ? 1 : clamp(1 - open * 2.5));
      const mode = !front && go > .3 ? 'fan' : 'band';
      if (wipe && !wide) { tx = W / 2; op = clamp(i === wipe.over ? wipe.w * 2 - 1 : front ? 1 - wipe.w * 2 : 0); }
      else if (mode === 'fan') { tx = n < 0 ? 0 : W; op = clamp((go - .3) / .5); }
      tx = clamp(tx, c.tagW / 2 + 4, W - c.tagW / 2 - 4);
      if (mode !== c.mode) { c.mode = mode; c.tx = null; }
      c.tx = d(c.tx, tx, 16);
      put(c, c.tag, 'transform', `translate(${c.tx.toFixed(1)}px, -22px) translate(-50%, -50%)`);
      put(c, c.tag, 'opacity', op.toFixed(3));

      const inert = !front;
      if (c.board.inert !== inert) c.board.inert = inert;
      const pickable = wide && go > .9 && !front;
      if (c.pick.hidden === pickable) { c.pick.hidden = !pickable; c.over = 0; }
    });

    /* light along the cuts */
    seams.forEach((s, n) => {
      const j = n + 1, beside = j === picked || j === picked + 1;
      let x = j === picked ? frontL : j === picked + 1 ? frontR : cut[j];
      let op = covered || (!beside && x >= frontL && x <= frontR) ? 0 : clamp(Math.min(x, W - x) / 34) * (1 - smooth(fan, .1, .26));
      if (wipe && !wide) {
        x = wipe.dir > 0 ? cards[wipe.over].L : cards[wipe.over].R;
        op = n ? 0 : clamp(wipe.w * 7) * clamp((1 - wipe.w) * 7);
      }
      s.style.opacity = op.toFixed(3);
      if (op > 0) s.style.transform = `translateX(${(x - 1).toFixed(1)}px) rotate(${Math.atan(k).toFixed(4)}rad)`;
    });

    const deckCss = wide
      ? `perspective(1800px) rotateX(${(-ny * 5).toFixed(2)}deg) rotateY(${(nx * 8).toFixed(2)}deg) scale(${fit.toFixed(3)})`
      : 'none';
    if (deckCss !== lastDeck) { lastDeck = deck.style.transform = deckCss; }
    beams.style.opacity = wide ? (smooth(split, .3, 1) * (1 - smooth(fan, 0, .2)) * (1 - grow)).toFixed(3) : '0';

    /* ambience and picker follow what is on screen */
    const cutOpen = split > .25 && (wide ? fan < .2 && held === null : !single);
    const amb = cutOpen ? 'prism' : KEYS[picked];
    if (amb !== lastAmb) root.dataset.amb = lastAmb = amb;
    const glow = !cutOpen && (touched || (wide && fan >= .2)) ? GLOW[picked] : REST_GLOW;
    if (glow !== lastGlow) {
      lastGlow = root.dataset.glow = glow;
      const r = root.getBoundingClientRect();
      if (r.top < S.vh / 2 && r.bottom > S.vh / 2) S.glow(glow);
    }
    const checked = !wide && !single && cutOpen ? -1 : wipe && wipe.goal === 1 ? wipe.over : picked;
    if (checked !== lastChecked) {
      lastChecked = checked;
      radios.forEach((b, i) => { b.setAttribute('aria-checked', String(i === checked)); b.tabIndex = i === (checked < 0 ? picked : checked) ? 0 : -1; });
    }
  }

  /* ---------- choosing ---------- */
  function commit() {
    if (!wipe) return;
    if (wipe.goal === 1 || (wipe.goal === null && wipe.w > .5)) picked = wipe.over;
    wipe = null;
    grow = 1;   // the board is one theme now; nothing should slide back across it
    cards.forEach(c => { c.tx = null; });
  }
  const announce = i => { live.textContent = `Showing the ${NAMES[i]} theme`; };

  function choose(i) {
    finish();
    touched = true;
    commit();
    if (!wide) {
      if (!single) { single = true; picked = i; }
      else if (i !== picked) wipe = { over: i, dir: i > picked ? 1 : -1, w: 0, goal: 1 };
    } else {
      picked = i;
      held = pinned ? S.progress(root) : null;
    }
    announce(i);
    if (S.reduce) render(0, true);
  }

  radios.forEach((b, i) => {
    b.addEventListener('click', () => choose(i));
    b.addEventListener('keydown', e => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const next = (i + step + 4) % 4;
      choose(next); radios[next].tabIndex = 0; radios[next].focus({ preventScroll: true });
    });
  });

  /* clicks on the board itself: blocks work, bare board picks a theme */
  deck.addEventListener('click', e => {
    const face = e.target.closest('.th-face');
    if (!face || e.target.closest('button')) return;
    const i = cards.findIndex(c => c.face === face);
    if (wide) { if (i !== picked || (split > .3 && fan < .5)) choose(i); }
    else if (!single) choose(i);
    else choose((picked + 1) % 4);
  });

  /* narrow: the diagonal wipe follows the finger */
  let drag = null, swiped = false;
  stage.addEventListener('pointerdown', e => {
    swiped = false;
    if (!wide && e.isPrimary) drag = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false };
  });
  stage.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      drag.on = swiped = touched = single = true;
      commit();
      try { stage.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    }
    const dir = dx < 0 ? 1 : -1;
    wipe = { over: (picked + dir + 4) % 4, dir, w: clamp((Math.abs(dx) - 10) / (W * .72)), goal: null };
    if (S.reduce) render(0, true);
  });
  const release = cancelled => e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.on && wipe) {
      wipe.goal = !cancelled && wipe.w > .2 ? 1 : 0;
      if (wipe.goal) announce(wipe.over);
      if (S.reduce) { commit(); render(0, true); }
    }
    drag = null;
  };
  stage.addEventListener('pointerup', release(false));
  stage.addEventListener('pointercancel', release(true));
  stage.addEventListener('click', e => { if (swiped) { swiped = false; e.stopPropagation(); e.preventDefault(); } }, true);

  /* ---------- the dials ---------- */
  const flash = selector => cards.forEach(c => c.board.querySelectorAll(selector).forEach(el => {
    el.classList.remove('th-flash'); void el.offsetWidth; el.classList.add('th-flash');
  }));
  const setStill = on => {
    root.toggleAttribute('data-still', on);
    root.toggleAttribute('data-moving', !on && S.reduce);
  };
  const resize = () => {
    finish();
    fs = range.value / 100;
    root.style.setProperty('--fs', fs);
    range.style.setProperty('--v', (range.value - range.min) / (range.max - range.min) * 100 + '%');
    range.setAttribute('aria-valuetext', range.value + '%');
    measure(); render(0, S.reduce);
  };
  range.addEventListener('input', resize);
  // a scroll that happens to start on the slider must not change it
  let sizeBefore = range.value;
  range.addEventListener('pointerdown', () => { sizeBefore = range.value; });
  range.addEventListener('pointercancel', () => { range.value = sizeBefore; resize(); });
  root.querySelectorAll('.th-switch').forEach(button => button.addEventListener('click', () => {
    const on = button.getAttribute('aria-checked') !== 'true';
    button.setAttribute('aria-checked', String(on));
    if (button.dataset.set === 'still') { setStill(on); flash('.sb-stats'); }
    else { root.toggleAttribute('data-underline', on); flash('.th-link'); }
  }));
  root.addEventListener('animationend', e => { if (e.animationName === 'themes-flash') e.target.classList.remove('th-flash'); });
  if (S.reduce) { setStill(true); $('[data-set="still"]').setAttribute('aria-checked', 'true'); }

  /* ---------- go ---------- */
  const layout = () => { measure(); render(0, true); };
  const kept = {};   // block type -> markup after the visitor's last click in it
  const restore = (types = Object.keys(kept)) => types.forEach(type => cards.forEach(c => {
    const block = c.board.querySelector(`.sb-${type}`);
    if (block && block.innerHTML !== kept[type]) block.innerHTML = kept[type];
  }));
  const rebuild = () => {
    finish();
    wide = wideQuery.matches; wipe = null; single = false; grow = 0; held = null; cutNow.fill(null); lastChecked = -2; lastDeck = '';
    build(); restore(); layout();
  };
  S.ui.wire(deck);
  // one board: a vote or a role picked on one copy shows on all four
  deck.addEventListener('click', e => {
    const hit = e.target.closest('.sb-opt, [data-role], [data-interested]');
    if (!hit) return;
    const block = hit.closest('.sb');
    kept[block.dataset.type] = block.innerHTML;
    restore([block.dataset.type]);
  });
  wideQuery.addEventListener('change', rebuild);
  let seen = '';
  const sized = new ResizeObserver(() => {
    const key = stage.clientWidth + 'x' + (wide ? stage.clientHeight : innerWidth);
    if (key !== seen) { seen = key; layout(); }
  });

  /* The four boards are built one per idle slice after load, long before anyone scrolls here.
     Arriving first (deep link, fast scroll, a tap on a control) finishes the job at once. */
  let ready = false;
  const jobs = [
    ...KEYS.map((key, i) => () => addCard(key, i)),
    () => { deck.append(...seams); ready = true; root.classList.add('th-ready'); layout(); sized.observe(stage); S.fontsReady.then(layout); },
  ];
  const idle = window.requestIdleCallback ? fn => requestIdleCallback(fn, { timeout: 600 }) : fn => setTimeout(fn, 60);
  const work = () => { jobs.shift()?.(); if (jobs.length) idle(work); };
  function finish() { while (jobs.length) jobs.shift()(); }
  deck.textContent = '';
  pin();
  idle(work);
  const early = new IntersectionObserver(([e]) => { if (e.isIntersecting) { early.disconnect(); finish(); } }, { rootMargin: '100% 0px' });
  early.observe(root);
  S.onFrame((t, dt) => { if (ready) render(dt); }, root);
}
