/* 80 themes: ONE board, rendered four times on the same spot.
   wide:   scroll cuts it diagonally into four (like a prism), then the copies fan out as cards to pick.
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
  let split = 0, fan = 0;
  let cards = [];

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

  function build() {
    const types = wide ? ['banner', 'event', 'poll', 'announce', 'roles'] : ['banner', 'poll', 'announce'];
    deck.textContent = '';
    cards = KEYS.map((key, i) => {
      const el = document.createElement('div');
      el.className = 'th-card'; el.dataset.k = key;
      el.innerHTML = `<span class="th-halo"></span><div class="th-face">${S.ui.board('pixel', { types, theme: key })}<span class="th-shade"></span></div>`
        + `<span class="th-tag" data-k="${key}" aria-hidden="true"><i></i>${NAMES[i]}</span>`
        + `<button type="button" class="th-pick" tabindex="-1" aria-hidden="true" hidden></button>`;
      deck.append(el);
      const card = {
        el, face: el.querySelector('.th-face'), board: el.querySelector('.sboard'), shade: el.querySelector('.th-shade'),
        tag: el.querySelector('.th-tag'), pick: el.querySelector('.th-pick'), halo: el.querySelector('.th-halo'),
        L: null, R: null, x: null, y: 0, z: 0, ry: 0, dim: 0, tx: null, ty: 0, hover: 0, over: 0, css: {},
      };
      dress(card.board);
      card.pick.addEventListener('click', e => { e.stopPropagation(); choose(i); });
      card.pick.addEventListener('pointerenter', () => { card.over = 1; });
      card.pick.addEventListener('pointerleave', () => { card.over = 0; });
      return card;
    });
    deck.append(...seams);
  }

  /* ---------- sizes (only on resize or a dial change, never per frame) ---------- */
  function measure() {
    pinned = wide && !S.reduce && innerHeight >= 600;
    root.classList.toggle('th-pinned', pinned);
    const sw = stage.clientWidth;
    if (!sw) return;
    stageW = sw;
    W = wide ? Math.round(clamp(sw * .58, Math.min(430, sw - 16), 500)) : Math.min(460, sw);
    deck.style.width = W + 'px';
    const board = cards[0].board;
    const natural = () => { board.classList.add('th-auto'); const h = board.offsetHeight; board.classList.remove('th-auto'); return h; };
    if (wide) {
      stage.style.height = '';
      H = natural();
      fit = Math.min(1, (stage.clientHeight - 8) / (H + 170));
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
    stage.style.setProperty('--deck-w', W * fit + 'px');
    stage.style.setProperty('--deck-h', H * fit + (wide ? 56 : 0) + 'px');
  }

  /* ---------- where each card sits in the fan ---------- */
  function slot(i) {
    if (i === picked) return { x: 0, y: 0, z: 0, ry: 0, dim: 0, at: 'front' };
    const at = ['left', 'back', 'right'][[0, 1, 2, 3].filter(j => j !== picked).indexOf(i)];
    if (at === 'back') return { x: 0, y: -(H * .11 + 86), z: -360, ry: 0, dim: .28, at };
    const half = stageW / 2 / fit;
    const xo = clamp((half + 8) / .952 - W * .415, W * .36, W * .68);
    return { x: at === 'left' ? -xo : xo, y: 10, z: -220, ry: at === 'left' ? 34 : -34, dim: .06, at };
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
      cut[j] = lerp(fromLeft ? -off : W + off, W * j / 4 + nx * 44, s);
    }
    cut[4] = OR;
    // fan: the slices drift apart (f1), travel to their places (go), then grow back into whole boards (f2)
    const f1 = smooth(fan, 0, .3), go = smooth(fan, .14, .84), f2 = smooth(fan, .42, 1);

    if (wipe && wipe.goal !== null) {
      wipe.w = d(wipe.w, wipe.goal, 9);
      if (Math.abs(wipe.w - wipe.goal) < .006) commit();
    }

    cards.forEach((c, i) => {
      /* band edges */
      let tL, tR, direct = false;
      if (!wide && single) {
        if (i === picked) { tL = OL; tR = OR; }
        else if (wipe && i === wipe.over) {
          tL = wipe.dir > 0 ? lerp(W + off, OL, wipe.w) : OL;
          tR = wipe.dir > 0 ? OR : lerp(-off, OR, wipe.w);
        } else tL = tR = i < picked ? OL : OR;
        direct = !!wipe;
      } else {
        tL = lerp(cut[i], OL, f2);
        tR = lerp(cut[i + 1], OR, f2);
      }
      c.L = direct ? tL : d(c.L, tL, 14);
      c.R = direct ? tR : d(c.R, tR, 14);

      const full = c.L <= -off + .5 && c.R >= W + off - .5;
      const gone = c.R - c.L < 1 || c.R + Math.abs(kx) <= 0 || c.L - Math.abs(kx) >= W;
      put(c, c.face, 'visibility', gone ? 'hidden' : 'visible');
      put(c, c.face, 'clipPath', full ? 'none'
        : `polygon(${(c.L + kx).toFixed(1)}px -2px, ${(c.R + kx).toFixed(1)}px -2px, ${(c.R - kx).toFixed(1)}px ${H + 2}px, ${(c.L - kx).toFixed(1)}px ${H + 2}px)`);

      /* position: stacked, then shards, then the fan */
      const t = wide ? slot(i) : { x: 0, y: 0, z: 0, ry: 0, dim: 0, at: 'front' };
      c.x = d(c.x, t.x, 9); c.y = d(c.y, t.y, 9); c.z = d(c.z || 0, t.z, 11); c.ry = d(c.ry || 0, t.ry, 9); c.dim = d(c.dim || 0, t.dim, 9);
      c.hover = d(c.hover, c.over && t.at !== 'front' ? 1 : 0, 10);
      const x = lerp((i - 1.5) * 30 * f1, c.x, go), y = lerp(0, c.y, go) - c.hover * 8, z = lerp(0, c.z, go) + c.hover * 46;
      put(c, c.el, 'transform', `perspective(1600px) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${(c.ry * go).toFixed(2)}deg)`);
      put(c, c.el, 'zIndex', String(wipe && i === wipe.over ? 1200 : !wide && i === picked ? 1100 : Math.round(1000 + z) + (i === picked ? 1 : 0)));
      put(c, c.shade, 'opacity', (c.dim * go * (1 - c.hover)).toFixed(3));
      put(c, c.halo, 'opacity', (i === picked ? 1 - f1 * (1 - f2) : f2).toFixed(3));

      /* theme label: rides the top of its band, then settles on its card */
      const topL = clamp(c.L + kx, 0, W), topR = clamp(c.R + kx, 0, W);
      let tx = (topL + topR) / 2, ty = -22, op = clamp((topR - topL - 16) / 28);
      if (wipe && !wide) { tx = W / 2; op = clamp(i === wipe.over ? wipe.w * 2 - 1 : i === picked ? 1 - wipe.w * 2 : 0); }
      else if (go >= .5) {
        if (t.at === 'front') { tx = W / 2; ty = H + 24; }
        else { tx = t.at === 'left' ? 54 : t.at === 'right' ? W - 54 : W / 2; ty = -22; }
        op = 2 * go - 1;
      } else op *= 1 - 2 * go;
      const jump = go > .4 && go < .6;
      c.tx = jump ? tx : d(c.tx, tx, 16); c.ty = jump ? ty : d(c.ty, ty, 16);
      put(c, c.tag, 'transform', `translate(${c.tx.toFixed(1)}px, ${c.ty.toFixed(1)}px) translate(-50%, -50%)`);
      put(c, c.tag, 'opacity', op.toFixed(3));

      const inert = i !== picked;
      if (c.board.inert !== inert) c.board.inert = inert;
      const pickable = wide && f2 > .9 && i !== picked;
      if (c.pick.hidden === pickable) { c.pick.hidden = !pickable; c.over = 0; }
    });

    /* light along the cuts */
    seams.forEach((s, n) => {
      const j = n + 1;
      let x = cards[j].L + (j - 2) * 30 * f1, op = clamp(Math.min(x, W - x) / 34) * (1 - smooth(fan, .14, .5));
      if (wipe && !wide) {
        x = wipe.dir > 0 ? cards[wipe.over].L : cards[wipe.over].R;
        op = n ? 0 : clamp(wipe.w * 7) * clamp((1 - wipe.w) * 7);
      }
      s.style.opacity = op.toFixed(3);
      if (op > 0) s.style.transform = `translateX(${(x - 1).toFixed(1)}px) rotate(${Math.atan(k).toFixed(4)}rad)`;
    });

    const deckCss = wide
      ? `perspective(1800px) translateY(${(fan * 30 * fit).toFixed(1)}px) rotateX(${(-ny * 5).toFixed(2)}deg) rotateY(${(nx * 8).toFixed(2)}deg) scale(${fit.toFixed(3)})`
      : 'none';
    if (deckCss !== lastDeck) { lastDeck = deck.style.transform = deckCss; }
    beams.style.opacity = wide ? (smooth(split, .3, 1) * (1 - smooth(fan, 0, .3))).toFixed(3) : '0';

    /* ambience and picker follow what is on screen */
    const cutOpen = split > .25 && (wide ? fan < .55 : !single);
    const amb = cutOpen ? 'prism' : KEYS[picked];
    if (amb !== lastAmb) root.dataset.amb = lastAmb = amb;
    const glow = !cutOpen && (touched || (wide && fan >= .55)) ? GLOW[picked] : REST_GLOW;
    if (glow !== lastGlow) {
      lastGlow = root.dataset.glow = glow;
      const r = root.getBoundingClientRect();
      if (r.top < S.vh / 2 && r.bottom > S.vh / 2) document.body.style.setProperty('--glow', glow);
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
    // snap every copy to its resting edges so nothing slides back across the board
    cards.forEach(c => { c.L = c.R = c.tx = null; });
  }
  const announce = i => { live.textContent = `Showing the ${NAMES[i]} theme`; };

  function choose(i) {
    touched = true;
    commit();
    if (!wide) {
      if (!single) { single = true; picked = i; }
      else if (i !== picked) wipe = { over: i, dir: i > picked ? 1 : -1, w: 0, goal: 1 };
    } else {
      picked = i;
      if (pinned && S.progress(root) < .76) {
        const top = root.getBoundingClientRect().top + scrollY;
        scrollTo({ top: top + (root.offsetHeight - innerHeight) * .86, behavior: 'smooth' });
      }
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
  range.addEventListener('input', () => {
    fs = range.value / 100;
    root.style.setProperty('--fs', fs);
    range.style.setProperty('--v', (range.value - range.min) / (range.max - range.min) * 100 + '%');
    range.setAttribute('aria-valuetext', range.value + '%');
    measure(); render(0, S.reduce);
  });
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
  const rebuild = () => {
    wide = wideQuery.matches; wipe = null; single = false; lastChecked = -2; lastDeck = '';
    build(); layout();
  };
  build();
  S.ui.wire(deck);
  // one board: a vote or a role picked on one copy shows on all four
  deck.addEventListener('click', e => {
    const hit = e.target.closest('.sb-opt, [data-role], [data-interested]');
    if (!hit) return;
    const block = hit.closest('.sb');
    cards.forEach(c => { if (!c.board.contains(block)) c.board.querySelector(`.sb-${block.dataset.type}`).innerHTML = block.innerHTML; });
  });
  layout();
  wideQuery.addEventListener('change', rebuild);
  let seen = '';
  new ResizeObserver(() => {
    const key = stage.clientWidth + 'x' + (wide ? stage.clientHeight : innerWidth);
    if (key !== seen) { seen = key; layout(); }
  }).observe(stage);
  S.fontsReady.then(layout);
  S.onFrame((t, dt) => render(dt), root);
}
