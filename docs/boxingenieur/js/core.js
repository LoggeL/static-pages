/* Boxingenieur – Kern: Helfer für alle Blöcke, Navigation, Reveal, Tabs, Ton, Lazy-Mounting. */
const root = document.documentElement;
root.classList.add('js');

export const env = {
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  coarse: matchMedia('(pointer: coarse)').matches,
};
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const map = (v, a, b, c, d) => c + (d - c) * clamp((v - a) / (b - a));
export const ease = {
  out: (t) => 1 - Math.pow(1 - t, 3),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  back: (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
};
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

/* rAF-Schleife, die nur läuft, solange el sichtbar ist. fn(dtSekunden, zeitSekunden) */
export function loop(el, fn) {
  let id = 0, last = 0, t = 0, visible = false, stopped = false;
  const frame = (now) => {
    id = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now; t += dt;
    fn(dt, t);
    sync();
  };
  const sync = () => {
    const run = visible && !stopped && !document.hidden;
    if (run && !id) id = requestAnimationFrame(frame);
    if (!run) { if (id) cancelAnimationFrame(id); id = 0; last = 0; }
  };
  new IntersectionObserver((es) => { visible = es.at(-1).isIntersecting; sync(); }, { rootMargin: '80px' }).observe(el);
  document.addEventListener('visibilitychange', sync);
  return { stop() { stopped = true; sync(); }, start() { stopped = false; sync(); } };
}

/* 2D-Canvas mit DPR-Anpassung. Canvas braucht CSS-Breite/Höhe. s = {ctx,w,h,dpr} */
export function fit(canvas, onResize) {
  const s = { canvas, ctx: canvas.getContext('2d'), w: 0, h: 0, dpr: 1 };
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    s.dpr = Math.min(devicePixelRatio || 1, 2); s.w = w; s.h = h;
    canvas.width = Math.round(w * s.dpr); canvas.height = Math.round(h * s.dpr);
    s.ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    onResize?.(s);
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  return s;
}

/* Zeigerstatus relativ zu el. x,y in px; nx,ny in -1..1 (ny oben = +1) */
export function pointer(el) {
  const p = { x: 0, y: 0, nx: 0, ny: 0, vx: 0, vy: 0, inside: false, down: false };
  const upd = (e) => {
    const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    p.vx = x - p.x; p.vy = y - p.y; p.x = x; p.y = y;
    p.nx = (x / r.width) * 2 - 1; p.ny = 1 - (y / r.height) * 2;
    p.inside = true;
  };
  el.addEventListener('pointermove', upd);
  el.addEventListener('pointerdown', (e) => { upd(e); p.vx = p.vy = 0; p.down = true; });
  addEventListener('pointerup', (e) => { p.down = false; if (e.pointerType !== 'mouse') p.inside = false; });
  addEventListener('pointercancel', () => { p.down = false; p.inside = false; });
  el.addEventListener('pointerleave', () => { p.inside = false; });
  return p;
}

/* Ziehen mit Pointer-Capture. start(s) darf false liefern, um abzulehnen. s = {x,y,dx,dy,tx,ty,event} */
export function drag(el, { start, move, end } = {}) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const pos = (ev) => { const r = el.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
    const [x, y] = pos(e);
    const s = { x, y, dx: 0, dy: 0, tx: 0, ty: 0, event: e };
    if (start?.(s) === false) return;
    el.setPointerCapture(e.pointerId);
    const mv = (ev) => {
      const [nx, ny] = pos(ev);
      s.dx = nx - s.x; s.dy = ny - s.y; s.tx += s.dx; s.ty += s.dy; s.x = nx; s.y = ny; s.event = ev;
      move?.(s);
    };
    const up = (ev) => {
      s.event = ev;
      el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      end?.(s);
    };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });
}

/* ---------- Ton (WebAudio, standardmäßig aus) ---------- */
let soundOn = false, ac = null;
try { soundOn = localStorage.getItem('bx-sound') === '1'; } catch { /* privat */ }
function tone(type, f0, f1, dur, gain, delay = 0) {
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
}
function noise(dur, f0, f1, gain, type = 'lowpass') {
  const t = ac.currentTime, n = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = b; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.value = gain;
  s.connect(f).connect(g).connect(ac.destination); s.start(t);
}
/* 'punch' | 'bell' | 'tick' | 'pop' | 'success' | 'whoosh' | 'buzz' ; k = Stärke 0..1.5 */
export function sfx(name, k = 1) {
  if (!soundOn) return;
  try {
    ac ??= new AudioContext();
    if (ac.state === 'suspended') ac.resume();
    if (name === 'punch') { noise(0.12, 1400, 200, 0.6 * k); tone('sine', 140, 40, 0.18, 0.7 * k); }
    else if (name === 'bell') [1, 2.01, 2.76, 4.07, 5.4].forEach((m, i) => tone('sine', 540 * m, 540 * m, 1.6 - i * 0.25, (0.22 / (i + 1)) * k));
    else if (name === 'tick') tone('square', 1900, 1700, 0.025, 0.05 * k);
    else if (name === 'pop') tone('sine', 380, 900, 0.09, 0.25 * k);
    else if (name === 'success') { tone('triangle', 660, 660, 0.14, 0.22 * k); tone('triangle', 990, 990, 0.3, 0.22 * k, 0.1); }
    else if (name === 'whoosh') noise(0.35, 300, 2600, 0.25 * k, 'bandpass');
    else if (name === 'buzz') tone('sawtooth', 120, 80, 0.22, 0.18 * k);
  } catch { /* Audio nicht verfügbar */ }
}

/* ---------- Effekte ---------- */
let fx = null;
/* Treffer-Funken an Viewport-Koordinaten (clientX/clientY) */
export function burst(x, y, { color = '#c2f970', count = 22, power = 1 } = {}) {
  if (env.reducedMotion) return;
  if (!fx) {
    const c = document.createElement('canvas');
    c.className = 'fx-layer'; c.setAttribute('aria-hidden', 'true');
    document.body.append(c);
    fx = { c, ctx: c.getContext('2d'), parts: [], id: 0 };
  }
  const { c, ctx } = fx, dpr = Math.min(devicePixelRatio || 1, 2);
  if (c.width !== Math.round(innerWidth * dpr) || c.height !== Math.round(innerHeight * dpr)) { c.width = Math.round(innerWidth * dpr); c.height = Math.round(innerHeight * dpr); }
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = rand(160, 620) * power;
    fx.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.25, 0.55), t: 0, color, w: rand(1.5, 3.5) });
  }
  fx.parts.push({ x, y, ring: true, life: 0.35, t: 0, color, power });
  if (fx.id) return;
  let last = performance.now();
  const step = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, innerWidth, innerHeight);
    fx.parts = fx.parts.filter((p) => (p.t += dt) < p.life);
    for (const p of fx.parts) {
      const k = 1 - p.t / p.life;
      ctx.globalAlpha = k; ctx.strokeStyle = p.color;
      ctx.beginPath();
      if (p.ring) { ctx.lineWidth = 3 * k; ctx.arc(p.x, p.y, (1 - k) * 90 * p.power + 6, 0, Math.PI * 2); }
      else {
        p.vx *= 0.9; p.vy *= 0.9; p.x += p.vx * dt; p.y += p.vy * dt;
        ctx.lineWidth = p.w * k; ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    fx.id = fx.parts.length ? requestAnimationFrame(step) : 0;
  };
  fx.id = requestAnimationFrame(step);
}
export function shake(el, strength = 8) {
  if (env.reducedMotion) return;
  const f = Array.from({ length: 6 }, (_, i) => ({ translate: i === 5 ? '0 0' : `${rand(-1, 1) * strength * (1 - i / 6)}px ${rand(-1, 1) * strength * (1 - i / 6)}px` }));
  el.animate(f, { duration: 260, easing: 'ease-out' });
}
let toastEl, toastTimer;
export function toast(msg) {
  if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; toastEl.setAttribute('role', 'status'); document.body.append(toastEl); }
  toastEl.textContent = msg; toastEl.classList.add('is-on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 2600);
}

export const bx = { env, clamp, lerp, damp, rand, map, ease, $, $$, loop, fit, pointer, drag, sfx, burst, shake, toast };

/* ---------- Navigation ---------- */
const header = $('.site-header'), menuButton = $('.menu-toggle'), menu = $('#site-nav');
if (menuButton && menu) {
  const setMenu = (open) => {
    menu.classList.toggle('is-open', open);
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.textContent = open ? 'Schließen −' : 'Menü +';
  };
  menuButton.addEventListener('click', () => setMenu(menuButton.getAttribute('aria-expanded') !== 'true'));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.classList.contains('is-open')) { setMenu(false); menuButton.focus(); } });
  matchMedia('(min-width: 901px)').addEventListener('change', () => setMenu(false));
}
const soundButton = $('.sound-toggle');
if (soundButton) {
  const paint = () => { soundButton.setAttribute('aria-pressed', String(soundOn)); soundButton.querySelector('span').textContent = soundOn ? 'Ton an' : 'Ton aus'; };
  soundButton.addEventListener('click', () => {
    soundOn = !soundOn;
    try { localStorage.setItem('bx-sound', soundOn ? '1' : '0'); } catch { /* privat */ }
    paint(); sfx('bell', 0.7);
  });
  paint();
}
const onScroll = () => {
  const max = root.scrollHeight - innerHeight;
  header?.classList.toggle('is-scrolled', scrollY > 10);
  header?.style.setProperty('--progress', max > 0 ? (scrollY / max).toFixed(4) : 0);
};
addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* Knöpfe: Treffergefühl */
document.addEventListener('click', (e) => {
  const b = e.target.closest('.btn');
  if (b && e.clientX) burst(e.clientX, e.clientY, { count: 14, power: 0.6, color: b.classList.contains('btn--red') ? '#ff5141' : '#c2f970' });
});

/* ---------- Reveal, Tilt, Magnet ---------- */
const revealIO = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); revealIO.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
$$('[data-reveal]').forEach((el) => revealIO.observe(el));
if (!env.coarse && !env.reducedMotion) {
  for (const el of $$('[data-tilt]')) {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      const k = Number(el.dataset.tilt) || 7;
      el.style.transform = `perspective(900px) rotateX(${-y * k}deg) rotateY(${x * k}deg)`;
      el.style.setProperty('--mx', `${(x + 0.5) * 100}%`); el.style.setProperty('--my', `${(y + 0.5) * 100}%`);
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  }
  for (const el of $$('[data-magnetic]')) {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.translate = `${(e.clientX - r.left - r.width / 2) * 0.18}px ${(e.clientY - r.top - r.height / 2) * 0.3}px`;
    });
    el.addEventListener('pointerleave', () => { el.style.translate = ''; });
  }
}
$$('[data-print]').forEach((b) => b.addEventListener('click', () => window.print()));

/* ---------- Tabs (Arena) ---------- */
for (const box of $$('[data-tabs]')) {
  const tabs = $$('[data-tab]', box), panels = tabs.map((t) => document.getElementById(t.getAttribute('aria-controls')));
  const select = (i, focus) => {
    tabs.forEach((t, k) => { t.setAttribute('aria-selected', String(k === i)); t.tabIndex = k === i ? 0 : -1; panels[k].hidden = k !== i; });
    if (focus) tabs[i].focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => { select(i); sfx('tick'); });
    t.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (d) { e.preventDefault(); select((i + d + tabs.length) % tabs.length, true); }
    });
  });
  const fromHash = () => {
    const target = location.hash && document.getElementById(location.hash.slice(1));
    const i = panels.findIndex((p) => target && p.contains(target));
    if (i >= 0) { select(i); requestAnimationFrame(() => box.scrollIntoView()); }
  };
  select(0);
  fromHash();
  addEventListener('hashchange', fromHash);
}

/* ---------- Sprungleiste ---------- */
const railItems = $$('[data-rail]').filter((s) => !s.closest('[role="tabpanel"]'));
if (railItems.length > 2) {
  const nav = document.createElement('nav');
  nav.className = 'rail'; nav.setAttribute('aria-label', 'Abschnitte');
  const links = railItems.map((s) => {
    const a = document.createElement('a');
    a.href = `#${s.id}`; a.innerHTML = `<span>${s.dataset.rail}</span>`;
    nav.append(a);
    return a;
  });
  document.body.append(nav);
  const railIO = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) links.forEach((l, i) => l.classList.toggle('is-on', railItems[i] === e.target));
  }), { rootMargin: '-45% 0px -50% 0px' });
  railItems.forEach((s) => railIO.observe(s));
}

/* ---------- Blöcke ---------- */
const mountIO = new IntersectionObserver((es) => es.forEach(async (e) => {
  if (!e.isIntersecting) return;
  const el = e.target, name = el.dataset.block;
  mountIO.unobserve(el);
  try {
    const mod = await import(`./blocks/${name}.js`);
    await mod.default(el, bx);
    el.classList.add('is-mounted');
  } catch (err) {
    console.error(`[block ${name}] ${err?.stack || err}`);
    el.classList.add('is-failed');
  }
}), { rootMargin: '500px 0px' });
$$('[data-block]').forEach((el) => mountIO.observe(el));

/* Statistik wie bisher: nur auf der Produktivdomain */
if (window.location.hostname === 'boxingenieur.org') {
  const s = document.createElement('script');
  s.src = 'https://stats.boxingenieur.org/e.js';
  s.defer = true;
  s.dataset.websiteId = 'a99a1793-15b6-4122-b55b-b211c25ff6dc';
  s.dataset.domains = 'boxingenieur.org';
  document.head.append(s);
}
