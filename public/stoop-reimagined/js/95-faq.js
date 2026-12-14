/* 95 · Questions: porch chat + porch light finale */
import { S } from './core.js';

const root = document.getElementById('faq');
if (root) {
  try { initChat(); } catch (err) { console.error(err); root.classList.remove('fq-on'); }
  try { initFinale(); } catch (err) { console.error(err); root.querySelector('.fq-end')?.classList.remove('is-off'); }
}

/* ================= chat ================= */
function initChat() {
  const chat = root.querySelector('.fq-chat');
  const flow = root.querySelector('.fq-flow');
  const chips = root.querySelector('.fq-chips');
  const announce = root.querySelector('.fq-announce');
  const count = root.querySelector('.fq-count');
  const house = root.querySelector('.fq-house');
  const items = [...root.querySelectorAll('.fq-qa')].map(el => ({
    key: el.dataset.k,
    chip: el.dataset.chip,
    q: el.querySelector('dt').textContent,
    a: el.querySelector('dd > p').textContent,
    vis: el.querySelector('.fq-vis'),
  }));
  const asked = new Set();
  let job = null, touched = false;

  count.innerHTML = items.map(() => '<i></i>').join('');

  for (const it of items) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip fq-chip';
    b.innerHTML = `<svg aria-hidden="true"><use href="#faq-i-${it.key}"/></svg>${it.chip}<span class="sr"> ${it.q}</span>`;
    b.addEventListener('click', () => { touched = true; ask(it); });
    chips.append(b); it.btn = b;
    it.win = house.querySelector(`.fq-win[data-k="${it.key}"]`);
    it.win?.addEventListener('click', () => { touched = true; ask(it); });
    it.vis.setAttribute('inert', ''); // the answer text in the list is enough for screen readers
  }

  const message = (bot) => {
    const m = document.createElement('div');
    m.className = 'fq-msg new' + (bot ? ' bot' : '');
    m.innerHTML = bot
      ? '<span class="fq-av" aria-hidden="true"><img src="assets/stoop-mark.svg" alt=""></span><div class="fq-body-col"><span class="fq-name" aria-hidden="true">Stoop <span class="fq-tag">APP</span></span><p class="fq-text" aria-hidden="true"><span class="on"></span><span class="off"></span></p></div>'
      : '<span class="fq-av">Y</span><div class="fq-body-col"><span class="fq-name">You</span><p class="fq-text"></p></div>';
    if (!bot) m.setAttribute('aria-hidden', 'true');
    return m;
  };
  /* append and let the older messages glide up */
  const push = (...nodes) => {
    const before = flow.offsetHeight;
    flow.append(...nodes);
    while (flow.children.length > 4) flow.firstElementChild.remove();
    const d = flow.offsetHeight - before;
    if (!S.reduce && d > 0 && flow.animate) flow.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.8,.2,1)' });
  };

  const hello = message(true);
  hello.classList.remove('new');
  hello.querySelector('.on').textContent = 'Pull up a step. What do you want to know?';
  flow.append(hello);

  function ask(it, instant = S.reduce) {
    if (job) finish(true);
    const you = message(false);
    you.querySelector('.fq-text').textContent = it.q;
    const bot = message(true);
    if (!instant) bot.style.animationDelay = '.2s';
    const on = bot.querySelector('.on'), off = bot.querySelector('.off'), text = bot.querySelector('.fq-text');
    off.textContent = it.a;
    const embed = document.createElement('div');
    embed.className = 'fq-embed';
    const holder = document.createElement('div');
    const vis = it.vis.cloneNode(true);
    vis.removeAttribute('inert');
    announce.textContent = '';
    flow.querySelectorAll('.fq-embed button').forEach(b => b.tabIndex = -1); // older ones may be clipped away
    vis.querySelectorAll('button').forEach(b => b.disabled = false);
    holder.append(vis); embed.append(holder);
    embed.inert = true;
    bot.querySelector('.fq-body-col').append(embed);

    let dots = null;
    if (!instant) {
      dots = document.createElement('span'); dots.className = 'fq-dots';
      dots.innerHTML = '<i></i><i></i><i></i>';
      text.before(dots);
    }
    push(you, bot);
    items.forEach(o => { o.btn.removeAttribute('aria-current'); o.win?.classList.remove('now'); });
    it.btn.setAttribute('aria-current', 'true');
    job = { it, on, off, text, embed, vis, dots, t: 0, n: -1 };
    if (instant) finish(true);
  }

  function finish(instant = false) {
    const j = job; if (!j) return;
    job = null;
    j.dots?.remove();
    j.on.textContent = j.it.a; j.off.textContent = '';
    j.text.classList.remove('typing');
    const before = flow.offsetHeight;
    j.embed.inert = false;
    if (instant && S.reduce) j.embed.style.transition = 'none';
    j.embed.classList.add('open');
    wireVisual(j.vis, j.it.key);
    asked.add(j.it.key);
    j.it.btn.classList.add('asked');
    j.it.win?.classList.add('lit', 'now');
    [...count.children].forEach((c, i) => c.classList.toggle('lit', i < asked.size));
    house.classList.toggle('all', asked.size === items.length);
    if (touched) announce.textContent = `Stoop: ${j.it.a}`;
  }

  S.onFrame((t, dt) => {
    const j = job; if (!j) return;
    j.t += dt;
    const typingAt = .7;
    if (j.t < typingAt) return;
    if (j.dots) { j.dots.remove(); j.dots = null; j.text.classList.add('typing'); }
    const n = Math.floor((j.t - typingAt) * 75);
    if (n !== j.n) {
      j.n = n;
      j.on.textContent = j.it.a.slice(0, n); j.off.textContent = j.it.a.slice(n);
      if (n >= j.it.a.length) finish();
    }
  }, chat);

  root.classList.add('fq-on');

  if (S.reduce) ask(items[0], true);
  else S.whenVisible(chat, () => setTimeout(() => { if (!touched && !asked.size && !job) ask(items[0]); }, 700), .45);
}

/* ---------- the tiny visuals ---------- */
function wireVisual(vis, key) {
  const press = (el, on) => el.setAttribute('aria-pressed', String(on));
  const isOn = el => el.getAttribute('aria-pressed') === 'true';

  if (key === 'outside') {
    vis.addEventListener('click', e => {
      const row = e.target.closest('.fq-view'); if (!row) return;
      const on = !isOn(row); press(row, on);
      const s = row.querySelector('span'); s.textContent = on ? s.dataset.on : s.dataset.off;
    });
  }
  if (key === 'google') {
    const t = vis.querySelector('.fq-toggle');
    t.addEventListener('click', () => { const on = !isOn(t); press(t, on); vis.classList.toggle('listed', on); });
  }
  if (key === 'staff') {
    const seg = [...vis.querySelectorAll('[data-mode]')], roles = [...vis.querySelectorAll('.fq-role')], sees = vis.querySelector('.fq-sees');
    let some = true;
    const paint = () => {
      seg.forEach(b => press(b, (b.dataset.mode === 'some') === some));
      vis.classList.toggle('locked', some);
      roles.forEach(r => r.disabled = !some);
      const picked = roles.filter(isOn).map(r => r.textContent);
      sees.textContent = !some ? 'All members can see it' : picked.length ? `${picked.join(' + ')} can see it` : 'Only Manage Server sees it';
    };
    vis.addEventListener('click', e => {
      const m = e.target.closest('[data-mode]'), r = e.target.closest('.fq-role');
      if (m) some = m.dataset.mode === 'some';
      if (r) press(r, !isOn(r));
      if (m || r) paint();
    });
    if (S.reduce) paint(); else { paint(); vis.classList.remove('locked'); setTimeout(() => vis.classList.toggle('locked', some), 550); }
  }
  if (key === 'theme') {
    const board = vis.querySelector('.sboard'), sw = [...vis.querySelectorAll('[data-set]')];
    const set = name => { board.dataset.theme = name; sw.forEach(b => press(b, b.dataset.set === name)); };
    const timers = [];
    vis.addEventListener('click', e => { const b = e.target.closest('[data-set]'); if (!b) return; timers.forEach(clearTimeout); set(b.dataset.set); });
    if (!S.reduce) ['light', 'ash', 'onyx', 'dark'].forEach((n, i) => timers.push(setTimeout(() => set(n), 600 + i * 750)));
  }
  if (key === 'bot') {
    const plug = vis.querySelector('.fq-plugger'), label = vis.querySelector('.fq-pluglabel'), state = vis.querySelector('.fq-state');
    plug.addEventListener('click', () => {
      const on = !isOn(plug); press(plug, on);
      label.textContent = on ? 'Unplug it' : 'Plug it in';
      vis.querySelector('.fq-cable').setAttribute('d', on ? 'M58 46c24 0 22 24 49 24' : 'M58 46c14 0 12 24 30 24'); // attribute, not CSS d: Safari
      state.textContent = on ? state.dataset.on : state.dataset.off;
      state.classList.toggle('fresh', on);
    });
  }
}

/* ================= finale ================= */
function initFinale() {
  const end = root.querySelector('.fq-end');
  const lamp = end.querySelector('.fq-lamp');
  const hang = end.querySelector('.fq-hang');
  const beam = end.querySelector('.fq-beam');
  const stoop = end.querySelector('.fq-stoop');
  const word = end.querySelector('.fq-word');
  const letters = [...word.children];
  const mascot = end.querySelector('.fq-mascot');
  const body = mascot.querySelector(':scope > svg');
  const eyes = mascot.querySelector('.fq-eyes');
  const moths = [...end.querySelectorAll('.fq-moths i')];
  let lit = true, userLamp = false;

  /* ---------- light switch ---------- */
  const setLight = on => {
    lit = on;
    end.classList.toggle('is-off', !on);
    lamp.setAttribute('aria-pressed', String(on));
  };
  /* bulb warming up: two quick flickers */
  let flickers = [];
  const flicker = () => {
    flickers.forEach(clearTimeout);
    flickers = [[0, true], [90, false], [210, true], [280, false], [460, true]].map(([ms, on]) => setTimeout(() => setLight(on), ms));
  };
  lamp.addEventListener('click', () => {
    userLamp = true;
    lamp.classList.add('tug'); setTimeout(() => lamp.classList.remove('tug'), 160);
    flickers.forEach(clearTimeout);
    if (lit || S.reduce) setLight(!lit); else flicker();
  });
  if (!S.reduce) {
    setLight(false);
    S.whenVisible(end, () => setTimeout(() => { if (!userLamp) flicker(); }, 650), .55);
  }

  /* ---------- mascot sits on the letters ---------- */
  let spots = [], at = 3, hop = null, pos = null, mw = 0, mh = 0;
  const REST = 3;
  const measure = () => {
    const cs = getComputedStyle(word), size = parseFloat(cs.fontSize);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `900 ${size}px Figtree, Inter, system-ui, sans-serif`;
    const lh = parseFloat(cs.lineHeight) || size * 1.1;
    mw = mascot.offsetWidth; mh = mascot.offsetHeight;
    if (!mw) return;
    const s = letters.map(el => {
      const m = ctx.measureText(el.textContent);
      const base = (lh - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
      return { x: el.offsetLeft + el.offsetWidth / 2 - mw / 2, y: el.offsetTop + base - m.actualBoundingBoxAscent - mh + size * .022, el };
    });
    spots = [s[0], s[1], s[2], { x: (s[2].x + s[3].x) / 2, y: (s[2].y + s[3].y) / 2 + size * .012, el: s[2].el, el2: s[3].el }, s[3], s[4]];
    hop = null;
    pos = { x: spots[at].x, y: spots[at].y };
    mascot.classList.add('placed');
    place();
  };
  const place = (sx = 1, sy = 1) => {
    mascot.style.transform = `translate(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px)`;
    body.style.transform = `scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  };
  S.fontsReady.then(() => { measure(); new ResizeObserver(measure).observe(stoop); });

  const step = el => { if (!el) return; el.classList.remove('step'); void el.offsetWidth; el.classList.add('step'); };
  const jump = to => {
    if (!spots.length) return;
    hop = { from: { x: pos.x, y: pos.y }, to, t: 0 };
    at = to;
  };

  /* ---------- pointer / touch ---------- */
  const aim = { x: 0, y: 0, until: 0 };
  let now = 0, idleAt = 3, idleLook = { x: 0, y: 0 };
  const point = e => { aim.x = e.clientX; aim.y = e.clientY; aim.until = now + (e.pointerType === 'mouse' ? 3.5 : 2.2); };
  end.addEventListener('pointermove', point, { passive: true });
  end.addEventListener('pointerdown', point, { passive: true });
  end.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') aim.until = 0; });

  let winkTimer = 0;
  mascot.addEventListener('click', () => {
    if (S.reduce) return;
    mascot.classList.add('wink'); clearTimeout(winkTimer); winkTimer = setTimeout(() => mascot.classList.remove('wink'), 420);
    jump(at);
  });

  if (S.reduce) return;

  /* ---------- frame ---------- */
  let nextBlink = 0, wasLit = false, swing = 0, eyeX = 0, eyeY = 0, squash = 1;
  S.onFrame((t, dt) => {
    now = t;
    const r = stoop.getBoundingClientRect();
    const active = t < aim.until;

    if (lit && !wasLit) nextBlink = Math.max(nextBlink, t + 1.1); // wake up with open eyes
    wasLit = lit;
    if (lit && t > nextBlink) {
      mascot.classList.add('blink'); setTimeout(() => mascot.classList.remove('blink'), 130);
      nextBlink = t + 1.6 + Math.random() * 3.2;
    }

    /* idle life: look around, wander now and then */
    if (!active && t > idleAt) {
      idleAt = t + 1.8 + Math.random() * 2;
      idleLook = { x: (Math.random() - .5) * 2, y: Math.random() * 1.2 - .4 };
      if (lit && !hop && Math.random() < .45) jump(S.clamp(at + (Math.random() < .5 ? -1 : 1), 0, spots.length - 1));
      else if (lit && !hop && at !== REST && Math.random() < .5) jump(at + Math.sign(REST - at));
    }

    if (spots.length) {
      if (lit && active && !hop) {
        const mx = aim.x - r.left - mw / 2;
        let best = 0;
        spots.forEach((s, i) => { if (Math.abs(s.x - mx) < Math.abs(spots[best].x - mx)) best = i; });
        if (best !== at) jump(at + Math.sign(best - at));
      }
      if (hop) {
        hop.t = Math.min(1, hop.t + dt / .36);
        const to = spots[hop.to], k = hop.t;
        const h = mh * .18 + Math.abs(to.x - hop.from.x) * .08;
        pos.x = S.lerp(hop.from.x, to.x, k);
        pos.y = S.lerp(hop.from.y, to.y, k) - Math.sin(Math.PI * k) * h;
        const air = Math.sin(Math.PI * k);
        place(1 - air * .06, 1 + air * .1);
        if (k >= 1) { hop = null; squash = 0; step(to.el); step(to.el2); }
      } else if (squash < 1) {
        squash = Math.min(1, squash + dt / .28);
        const q = Math.sin(Math.PI * squash) * .16;
        place(1 + q, 1 - q);
      }
    }

    /* eyes */
    let lx = idleLook.x, ly = idleLook.y;
    if (active && pos) {
      const cx = r.left + pos.x + mw / 2, cy = r.top + pos.y + mh / 2;
      lx = S.clamp((aim.x - cx) / 220, -1, 1); ly = S.clamp((aim.y - cy) / 160, -1, 1);
    }
    eyeX = S.damp(eyeX, lit ? lx : 0, 12, dt); eyeY = S.damp(eyeY, lit ? ly : 0, 12, dt);
    eyes.setAttribute('transform', `translate(${(eyeX * 15).toFixed(2)} ${(eyeY * 11).toFixed(2)})`);

    /* the lamp sways, the light follows */
    const lean = active ? S.clamp((aim.x / S.vw - .5) * -7, -4, 4) : 0;
    swing = S.damp(swing, lean + Math.sin(t * 1.1) * 1.1, 2.4, dt);
    hang.style.transform = `rotate(${swing.toFixed(2)}deg)`;
    beam.style.transform = `rotate(${(swing * 1.25).toFixed(2)}deg)`;

    if (lit) moths.forEach((m, i) => {
      const a = t * (1.1 + i * .37) * (i % 2 ? -1 : 1) + i * 1.9;
      const x = Math.cos(a) * (46 + i * 15) + Math.sin(t * 3.1 + i) * 9;
      const y = Math.sin(a * 1.6) * (22 + i * 7) + Math.cos(t * 4.3 + i * 2) * 6;
      m.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(Math.sin(a) * 30).toFixed(0)}deg)`;
    });
  }, end);
}
