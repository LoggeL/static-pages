/* 20 · blocks: the built-in blocks as objects you can pick up.
   3D: a pinned, exploded board; scrolling lifts one block at a time.
   Deck: swipeable cards (narrow or short screens). Flat: reduced motion. */
import { S } from './core.js';

const root = document.querySelector('#blocks');
if (root) init(root);

function init(root) {
  const $ = (s, el = root) => el.querySelector(s);
  const $$ = (s, el = root) => [...el.querySelectorAll(s)];
  const { clamp, lerp, damp, smooth } = S;

  const scroll = $('.bk-scroll'), stage = $('.bk-stage'), label = $('.bk-label'), light = $('.bk-spot');
  const slots = $$('.bk-slot'), cards = slots.map(s => $('.bk-card', s));
  const tabs = $$('.bk-index button');
  const controls = cards.map(c => $$('button', c));
  /* a block lying on the board: still readable, but not pressable or in the tab order */
  const rest = (i, on) => {
    cards[i].classList.toggle('is-idle', on);
    controls[i].forEach(b => { if (on) b.tabIndex = -1; else b.removeAttribute('tabindex'); });
  };
  const floor = $('.bk-floor'), frame = $('.bk-frame'), plate = $('.bk-plate'), ghosts = [...$$('.bk-plate i'), $('.bk-mine i')];
  const mine = $('.bk-mine'), coming = $('.bk-next');
  const say = $('.bk-say'), sayName = $('.bk-say-name'), sayText = $('.bk-say-text'), saySub = $('.bk-say-sub');
  const N = slots.length;
  const P0 = .08, SEG = (.89 - P0) / N;          // intro, one segment per block, finale

  /* place of each block on the server's board (board units, centre origin) and how high it floats when exploded */
  const POS = { banner: [0, -256, 92], event: [-276, 32, 42], poll: [0, 32, 62], roles: [276, 32, 84], announce: [-276, 288, 50], boost: [0, 288, 108], join: [276, 288, 66], status: [0, 0, 8] };
  const at = slots.map(s => POS[s.dataset.k]);
  let base = [];                                  // scale of each card while it lies on the board
  ghosts.forEach((g, i) => {
    const k = slots[i].dataset.k;
    if (k === 'status') return;                   // it lies on the own-board plate
    const w = k === 'banner' ? 812 : 260, h = k === 'banner' ? 304 : 240;
    g.style.cssText = `width:${w}px;height:${h}px;left:${424 + at[i][0] - w / 2}px;top:${426 + at[i][1] - h / 2}px`;
  });

  let mode = null;

  const setSay = (name, text, sub = '') => {
    if (sayText.textContent === text && sayName.textContent === name) return;
    sayName.textContent = name; sayText.textContent = text; saySub.textContent = sub;
    say.classList.remove('swap'); void say.offsetWidth; say.classList.add('swap');
  };
  const sayBlock = i => setSay(slots[i].dataset.name, slots[i].dataset.label, slots[i].dataset.sub);
  const markTab = i => tabs.forEach((b, n) => b.setAttribute('aria-current', n === i));

  /* ---------------- 3D board ---------------- */
  let sw = 1000, sh = 800, fIso = .8, fFlat = .8, fit = [];
  const st = { rx: 52, rz: -34, bx: 0, by: 0, bz: -80, ex: 1, F: .8, side: 0 };
  const k = new Array(N).fill(0);
  const veil = new Array(N).fill(-1);
  let active = null, jump = null, jumpUntil = 0, snap = true;

  const measure = () => {
    sw = stage.clientWidth; sh = stage.clientHeight;
    fIso = Math.min(sw / 1270, sh / 1120);
    fFlat = Math.min(sw / 1290, (sh - 116) / 954);    // server board, own board and the slots in the works
    fit = slots.map(s => Math.min(1, sw * .93 / s.offsetWidth, (sh - 168) / s.offsetHeight));
    base = slots.map(s => (s.dataset.k === 'banner' ? 812 : 260) / s.offsetWidth);
    active = null;
  };

  const f1 = v => Math.round(v * 100) / 100;

  function update(t, dt) {
    const r = scroll.getBoundingClientRect();
    const p = clamp(-r.top / Math.max(1, r.height - S.vh));
    const enter = smooth(1 - r.top / S.vh, .2, 1);        // the board comes apart as you arrive
    const c = (p - P0) / SEG;
    let idx = c < 0 ? -1 : c >= N ? N : Math.floor(c);
    if (jump !== null) { if (idx === jump || performance.now() > jumpUntil) jump = null; else idx = jump; }

    const held = idx >= 0 && idx < N;
    const goal = idx < 0 ? { rx: 52, rz: -34 + p * 40, bx: -24, by: -74, bz: -60, ex: enter, F: fIso, side: 0 }
      : held ? { rx: 57, rz: -40 + c * 2.6, bx: 0, by: -10, bz: -620, ex: .6, F: fIso * 1.1, side: 0 }
      : { rx: 8, rz: 0, bx: 16 - 168 * fFlat, by: -50 + 49 * fFlat, bz: 0, ex: .12, F: fFlat, side: 1 };
    for (const key in goal) st[key] = snap ? goal[key] : damp(st[key], goal[key], 5.5, dt);
    for (let i = 0; i < N; i++) {
      const to = idx === i ? 1 : 0;
      k[i] = snap ? to : damp(k[i], to, to ? 7 : 10, dt);
      if (Math.abs(k[i] - to) < .001) k[i] = to;
    }
    snap = false;

    const px = S.fine ? S.pointer.nx : 0, py = S.fine ? S.pointer.ny : 0;
    const { bx, by, bz, ex, F, side } = st, calm = 1 - side * .65;
    const rx = st.rx + py * 6 * calm, rz = st.rz + px * 8 * calm;
    const board = `translate3d(${f1(bx)}px,${f1(by)}px,${f1(bz)}px) rotateX(${f1(rx)}deg) rotateZ(${f1(rz)}deg) scale3d(${F.toFixed(4)},${F.toFixed(4)},${F.toFixed(4)})`;
    floor.style.transform = `${board} translate3d(0px,0px,${f1(-190 * ex - 18)}px)`;
    frame.style.transform = `${board} translate3d(0px,${f1(-35 - 150 * ex)}px,${f1(-78 * ex - 8)}px)`;
    plate.style.transform = `${board} translate3d(0px,0px,-1px)`;
    /* the own board lies below the server's board, then hops over to its side at the end */
    const mx = lerp(10, 632, side), my = lerp(664, -330, side), mz = Math.sin(clamp(side) * Math.PI) * 170;
    mine.style.transform = `${board} translate3d(${f1(mx)}px,${f1(my)}px,${f1(mz)}px)`;
    coming.style.transform = `${board} translate3d(632px,-116px,4px)`;

    const fa = Math.max(...k);
    light.style.opacity = fa.toFixed(3);
    mine.style.opacity = (1 - fa * .7).toFixed(3);
    for (let i = 0; i < N; i++) {
      const s = slots[i], e = k[i] * k[i] * (3 - 2 * k[i]);
      const own = s.dataset.k === 'status';
      const [x, y, lift] = own ? [mx, my + 26, at[i][2] + mz] : at[i];
      const bob = Math.sin(t * 1.1 + i * 1.7) * 7 * ex;
      const X = f1(lerp(bx, 0, e)), Y = lerp(by, -52, e), Z = lerp(bz, 0, e) + Math.sin(e * Math.PI) * 130;
      const tx = lerp(rx, -py * 6, e), tz = lerp(rz, 0, e), f = lerp(F, 1, e);
      const sc = lerp(base[i], fit[i], e);
      s.style.transform = `translate3d(${X}px,${f1(Y)}px,${f1(Z)}px) rotateX(${f1(tx)}deg) rotateZ(${f1(tz)}deg) scale3d(${f.toFixed(4)},${f.toFixed(4)},${f.toFixed(4)}) `
        + `translate3d(${f1(lerp(x, 0, e))}px,${f1(lerp(y, 0, e))}px,${f1(lerp(lift * ex + 6 + bob, 0, e))}px) scale(${sc.toFixed(4)}) rotateY(${f1(px * 7 * e)}deg)`;
      if (own) s.style.opacity = (1 - fa * .7 * (1 - e)).toFixed(3);
      const dim = Math.round(fa * .62 * (1 - e) * 100) / 100;
      if (dim !== veil[i]) { veil[i] = dim; s.style.setProperty('--dim', dim); }
      const live = idx === i && k[i] > .55;
      if (s.dataset.live !== (live ? '1' : '0')) {
        s.dataset.live = live ? '1' : '0';
        rest(i, !live); s.classList.toggle('is-live', live);
      }
      s.classList.toggle('is-on', idx === i);
    }

    if (idx !== active) {
      active = idx;
      markTab(idx);
      ghosts.forEach((g, i) => g.classList.toggle('on', i === idx));
      coming.classList.toggle('on', idx === N);
      if (idx < 0) setSay('Blocks', 'One server, one board.');
      else if (idx === N) setSay('Pixel Raiders', 'Built from blocks.');
      else sayBlock(idx);
      if (slots[idx]?.dataset.k === 'poll') recount();
      const low = 64 + sh - 94;
      const ly = idx >= 0 && idx < N ? 64 + sh / 2 - 52 + slots[idx].offsetHeight * fit[idx] / 2 + 24 : low;
      label.style.setProperty('--ly', `${Math.round(Math.min(ly, low))}px`);
    }
    if (idx >= 0 && idx < N) tabs[idx].style.setProperty('--f', clamp(c - idx).toFixed(3));
  }
  S.onFrame((t, dt) => { if (mode === '3d') update(t, dt); }, scroll);

  const scrollToBlock = i => {
    const top = scroll.getBoundingClientRect().top + scrollY;
    jump = i; jumpUntil = performance.now() + 1500;
    window.scrollTo({ top: top + (scroll.offsetHeight - S.vh) * (P0 + (i + .5) * SEG), behavior: 'smooth' });
  };
  addEventListener('wheel', () => { jump = null; }, { passive: true });
  addEventListener('touchstart', () => { jump = null; }, { passive: true });

  /* ---------------- swipe deck ---------------- */
  let cur = 0, drag = null, swallow = false;
  function layoutDeck(dx = 0) {
    slots.forEach((s, i) => {
      const d = (i - cur + N) % N;
      let tf, o = 1, dim = 0, z = 10 - d, show = true;
      if (d === 0) tf = `translate(${dx < 0 ? dx : dx * .25}px, 0px) rotate(${(dx < 0 ? dx : dx * .25) / 24}deg)`;
      else if (d === N - 1) {                               // previous card waits off to the left
        const pull = Math.max(0, dx);
        tf = `translate(calc(-112% + ${pull * 1.8}px), 0px) rotate(-9deg)`; o = clamp(pull / 90); z = 11; show = pull > 0;
      } else if (d === 1) { tf = 'translate(3px, 14px) scale(.955) rotate(2.2deg)'; dim = .42; }
      else if (d === 2) { tf = 'translate(-3px, 27px) scale(.91) rotate(-2.6deg)'; dim = .66; }
      else { tf = 'translate(0px, 27px) scale(.88)'; o = 0; show = false; }
      s.style.transform = tf; s.style.opacity = o; s.style.zIndex = z;
      s.style.visibility = show ? 'visible' : 'hidden';
      s.style.setProperty('--dim', dim);
      s.inert = d !== 0;
    });
  }
  const setDeck = i => {
    cur = (i + N) % N;
    layoutDeck(); sayBlock(cur); markTab(cur);
    if (slots[cur].dataset.k === 'poll') recount();
  };

  stage.addEventListener('pointerdown', e => {
    if (mode !== 'deck' || e.button) return;
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, t: e.timeStamp, dx: 0 };
    swallow = false;
  });
  stage.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; }   // vertical: the page scrolls
      drag.on = true;
      stage.setPointerCapture(e.pointerId);
      slots[cur].classList.add('drag'); slots[(cur + N - 1) % N].classList.add('drag');
    }
    drag.dx = dx; layoutDeck(dx);
  });
  const release = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (!d.on) return;
    swallow = true; setTimeout(() => { swallow = false; }, 60);
    slots.forEach(s => s.classList.remove('drag'));
    const dx = e.type === 'pointercancel' ? 0 : d.dx;
    const flick = Math.abs(dx) > 30 && Math.abs(dx) / (e.timeStamp - d.t) > .5;
    if (Math.abs(dx) > 70 || flick) setDeck(cur + (dx < 0 ? 1 : -1)); else layoutDeck();
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('click', e => { if (swallow) { e.stopPropagation(); e.preventDefault(); swallow = false; } }, true);
  stage.addEventListener('keydown', e => {
    if (mode !== 'deck' || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault(); setDeck(cur + (e.key === 'ArrowRight' ? 1 : -1));
    slots[cur].querySelector('button')?.focus({ preventScroll: true });
  });
  $$('.bk-arrow').forEach(b => b.addEventListener('click', () => setDeck(cur + +b.dataset.step)));
  S.whenVisible(stage, () => {
    if (mode !== 'deck') return;
    slots[cur].animate([{ translate: '0px', rotate: '0deg' }, { translate: '-34px', rotate: '-2.5deg', offset: .4 }, { translate: '8px', rotate: '.6deg', offset: .75 }, { translate: '0px', rotate: '0deg' }], { duration: 1100, delay: 600, easing: 'ease-in-out' });
  }, .5);

  tabs.forEach(b => b.addEventListener('click', () => {
    const i = +b.dataset.go;
    if (mode === 'deck') setDeck(i); else scrollToBlock(i);
  }));
  /* a block that is still lying on the board: pick it up */
  stage.addEventListener('click', e => {
    const s = e.target.closest('.bk-slot');
    if (mode === '3d' && s && s.dataset.live !== '1') scrollToBlock(slots.indexOf(s));
  });

  /* light and parallax that follow the pointer on the raised block */
  stage.addEventListener('pointermove', e => {
    const s = e.target.closest('.bk-slot');
    if (!s) return;
    const card = cards[slots.indexOf(s)], r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    card.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
    card.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
    card.style.setProperty('--mx', (x - .5).toFixed(3));
    card.style.setProperty('--my', (y - .5).toFixed(3));
  }, { passive: true });

  /* ---------------- confetti ---------------- */
  const COLORS = ['#ff5b2e', '#ffbba6', '#5865f2', '#8d97ff', '#f6f1ea', '#2ecc71', '#ff73c6'];
  let cv, g, bits = [], dpr = 1;
  function burst(x, y, n = 70, power = 1, colors = COLORS) {
    if (S.reduce) return;
    if (!cv) { cv = document.createElement('canvas'); cv.className = 'bk-fx'; cv.setAttribute('aria-hidden', 'true'); root.append(cv); g = cv.getContext('2d'); }
    if (!bits.length) { dpr = Math.min(devicePixelRatio || 1, 2); cv.width = cv.clientWidth * dpr || innerWidth * dpr; cv.style.display = 'block'; cv.width = cv.clientWidth * dpr; cv.height = cv.clientHeight * dpr; }
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (90 + Math.random() * 430) * power;
      bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 250 * power, w: 5 + Math.random() * 6, h: 8 + Math.random() * 8, a: Math.random() * 6, va: (Math.random() - .5) * 16, life: .8 + Math.random() * .9, c: colors[i % colors.length] });
    }
  }
  S.onFrame((t, dt) => {
    if (!bits.length) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    for (const b of bits) {
      b.vx *= 1 - 1.7 * dt; b.vy = b.vy * (1 - 1.5 * dt) + 900 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; b.life -= dt;
      g.save(); g.globalAlpha = clamp(b.life * 2); g.translate(b.x, b.y); g.rotate(b.a); g.fillStyle = b.c;
      g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h * Math.abs(Math.cos(b.a * 1.6)) + 1.5); g.restore();
    }
    bits = bits.filter(b => b.life > 0);
    if (!bits.length) cv.style.display = 'none';
  }, root);
  const spot = (e, el) => {
    if (e.clientX || e.clientY) return [e.clientX, e.clientY];
    const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2];
  };
  const replay = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  /* ---------------- the blocks themselves ---------------- */
  // poll: every vote is a recount, bars and numbers sweep up from zero
  const pcts = $$('[data-pct]'), fills = $$('.bk-poll .bar i');
  let counting = null;
  function recount() {
    if (S.reduce) return;
    const to = fills.map(f => parseInt(f.style.getPropertyValue('--v'), 10));
    fills.forEach(f => { f.style.transition = 'none'; f.style.width = '0%'; });
    void fills[0].offsetWidth;
    fills.forEach(f => { f.style.transition = ''; f.style.width = ''; });
    pcts.forEach(n => { n.textContent = '0%'; });
    counting = { t: 0, to };
  }
  S.onFrame((t, dt) => {
    if (!counting) return;
    counting.t = Math.min(1, counting.t + dt / .7);
    const q = 1 - (1 - counting.t) ** 3;
    pcts.forEach((n, i) => { n.textContent = Math.round(counting.to[i] * q) + '%'; });
    if (counting.t === 1) counting = null;
  }, scroll);

  S.ui.wire(stage);

  // boost goal
  const boostCard = $('.bk-boost'), gems = $$('.bk-gems i'), boostBtn = $('[data-boost]');
  let boosts = 11;
  const paintBoost = added => {
    gems.forEach((el, i) => { el.classList.toggle('on', i < boosts); el.classList.toggle('next', i === boosts); el.classList.remove('pop'); });
    if (added) replay(gems[boosts - 1], 'pop');
    const left = 14 - boosts;
    $('[data-boosts]').textContent = boosts;
    $('[data-boost-msg]').textContent = left ? `${left} more boost${left > 1 ? 's' : ''} unlock${left > 1 ? '' : 's'} level 3.` : 'Level 3 unlocked.';
    $('[data-level]').textContent = left ? 'Level 2' : 'Level 3';
    boostBtn.textContent = left ? 'Demo: add a boost' : 'Demo: start over';
    boostCard.classList.toggle('is-max', !left);
  };
  paintBoost(false);

  // join: the door
  const joinCard = $('.bk-join'), doorBtn = $('[data-door]');

  // announcements: the editor picks which channel it shows
  const FEEDS = [
    ['#announcements', [['Kaia', '#9b84ec', 'Season 3 tournament signups are open', '2h'], ['bramble', '#e67e22', 'New #clips channel, post your best plays', '1d'], ['Otto', '#3ba7c9', 'Minecraft server moved to 1.21', '3d']]],
    ['#clips', [['nyx', '#2e9e7a', 'That Peak summit, barely', '1h'], ['Pell', '#d25b8a', 'R.E.P.O. extraction gone wrong', '5h'], ['bramble', '#e67e22', 'The cave leech got all four of us', '2d']]],
    ['#lfg', [['Otto', '#3ba7c9', 'Two spots for Deep Rock tonight', '12m'], ['Kaia', '#9b84ec', 'Lethal Company after dinner?', '40m'], ['Pell', '#d25b8a', 'Anyone up for Peak?', '3h']]],
  ];
  let feed = 0;
  const showFeed = () => {
    const [name, posts] = FEEDS[feed];
    $('[data-chname]').textContent = name;
    $('.bk-posts').innerHTML = posts.map(([who, col, text, age]) => `<li><span class="bk-av" style="--c:${col}">${who[0].toUpperCase()}</span><div><b>${who}</b><p>${text}</p></div><time>${age}</time></li>`).join('');
    if (!S.reduce) $$('.bk-posts li').forEach((li, i) => li.animate([{ transform: 'rotateX(-85deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, delay: i * 90, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
  };

  // status: playing or listening
  const activity = $('.bk-activity');
  let since = 42 * 60 + 7;
  const clock = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`; };

  stage.addEventListener('click', e => {
    const t = e.target;
    const opt = t.closest('.sb-opt'), chip = t.closest('[data-role]'), int = t.closest('[data-interested]'), act = t.closest('[data-act]');
    if (opt) {
      recount();
      if (opt.getAttribute('aria-pressed') === 'true') {
        burst(...spot(e, opt), 90);
        if (!S.reduce) {
          const plus = document.createElement('span');
          plus.className = 'bk-plus'; plus.textContent = '+1'; plus.setAttribute('aria-hidden', 'true'); opt.append(plus);
          plus.animate([{ transform: 'translateY(14px) scale(.4)', opacity: 0 }, { transform: 'translateY(-6px) scale(1.15)', opacity: 1, offset: .25 }, { transform: 'translateY(-14px)', opacity: 1, offset: .7 }, { transform: 'translateY(-34px)', opacity: 0 }], { duration: 1200, easing: 'ease-out' }).finished.then(() => plus.remove()).catch(() => {});
        }
      }
    }
    if (chip) {
      const on = chip.getAttribute('aria-pressed') === 'true';
      $(`[data-ch="${chip.dataset.role}"]`).classList.toggle('on', on);
      if (on) burst(...spot(e, chip), 26, .6);
    }
    if (int) {
      const on = int.getAttribute('aria-pressed') === 'true';
      int.closest('.bk-event').classList.toggle('is-going', on);
      if (on) burst(...spot(e, int), 60, .85);
    }
    if (t.closest('[data-boost]')) {
      const reset = boosts >= 14;
      boosts = reset ? 11 : boosts + 1;
      paintBoost(!reset);
      if (boosts === 14) {
        const r = $('.bk-gems').getBoundingClientRect();
        burst(r.left + r.width / 2, r.top + r.height / 2, 200, 1.35, ['#ff73c6', '#8e5cf0', '#ffd0ee', '#5865f2', '#ff5b2e']);
      } else if (!reset) burst(...spot(e, boostBtn), 34, .7, ['#ff73c6', '#8e5cf0', '#ffd0ee']);
    }
    if (t.closest('[data-door]')) {
      const open = !joinCard.classList.contains('is-open');
      joinCard.classList.toggle('is-open', open);
      doorBtn.setAttribute('aria-pressed', open);
      doorBtn.textContent = open ? 'Close the door' : 'Join server';
      $('[data-door-msg]').textContent = open ? 'The door opens. Welcome in.' : 'The door is closed.';
      if (open) setTimeout(() => { const r = $('.bk-doorway').getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, 55, .75, ['#ffbba6', '#ff5b2e', '#fff1d6', '#f0b232']); }, 420);
    }
    if (t.closest('[data-cycle]')) { feed = (feed + 1) % FEEDS.length; showFeed(); }
    if (act) {
      const listen = act.dataset.act === 'listen';
      $$('[data-act]').forEach(b => b.setAttribute('aria-pressed', b === act));
      activity.dataset.mode = act.dataset.act;
      $('[data-verb]').textContent = listen ? 'Listening to' : 'Playing';
      $('[data-what]').textContent = listen ? 'Porch Light Lo-fi' : 'Deep Rock Galactic';
      since = listen ? 74 : 42 * 60 + 7;
      $('[data-since]').textContent = clock(since);
    }
  });

  /* countdown, activity clock and members online: the board updates while you look */
  const eventAt = Date.now() + (2 * 86400 + 4 * 3600) * 1000;
  const units = $$('[data-u]'), online = $('[data-online]');
  let lastSec = -1, members = 1284, beat = 0;
  const tick = () => {
    const s = Math.max(0, Math.round((eventAt - Date.now()) / 1000));
    if (s === lastSec) return;
    const first = lastSec < 0; lastSec = s;
    const v = { d: Math.floor(s / 86400), h: Math.floor(s % 86400 / 3600), m: Math.floor(s % 3600 / 60), s: s % 60 };
    for (const el of units) {
      const txt = String(v[el.dataset.u]).padStart(2, '0');
      if (el.textContent === txt) continue;
      el.textContent = txt;
      if (!first && !S.reduce) el.animate([{ transform: 'rotateX(-78deg)', filter: 'brightness(1.7)' }, { transform: 'none', filter: 'brightness(1)' }], { duration: 450, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    if (first) return;
    $('[data-since]').textContent = clock(++since);
    if (++beat % 3 === 0 && !S.reduce) {
      members = clamp(members + Math.floor(Math.random() * 7) - 2, 1268, 1312);
      online.textContent = members.toLocaleString('en-US');
    }
  };
  tick();
  S.onFrame(tick, scroll);

  /* ---------------- which layout ---------------- */
  const pick = () => S.reduce ? 'flat' : (innerWidth < 900 || innerHeight < 560) ? 'deck' : '3d';
  function setMode(next) {
    if (next === mode) { if (mode === '3d') measure(); return; }
    mode = next;
    root.classList.toggle('is-3d', mode === '3d');
    root.classList.toggle('is-deck', mode === 'deck');
    slots.forEach((s, i) => { s.removeAttribute('style'); s.classList.remove('is-on', 'is-live', 'drag'); delete s.dataset.live; s.inert = false; rest(i, false); veil[i] = -1; });
    [floor, frame, plate, mine, coming, label, light].forEach(el => el.removeAttribute('style'));
    coming.classList.remove('on');
    if (mode === '3d') { measure(); snap = true; k.fill(0); update(0, 0); }
    if (mode === 'deck') setDeck(cur);
  }
  setMode(pick());
  addEventListener('resize', () => setMode(pick()), { passive: true });
}
