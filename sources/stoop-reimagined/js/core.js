/* Core runtime. Owned by the lead; chapters must not edit.
   Usage in a chapter module:  import { S, THREE } from './core.js'; */
import * as THREE from 'three';

const doc = document.documentElement;
const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
/** smoothstep: 0 below a, 1 above b */
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** frame-rate independent approach of cur towards target */
const damp = (cur, target, lambda, dt) => lerp(cur, target, 1 - Math.exp(-lambda * dt));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const S = {
  reduce: mqReduce.matches,
  fine: matchMedia('(pointer: fine)').matches,
  vw: innerWidth, vh: innerHeight, mobile: innerWidth < 760,
  pointer: { x: innerWidth / 2, y: innerHeight / 2, nx: 0, ny: 0 },   // nx, ny: -0.5 .. 0.5, smoothed
  clamp, lerp, smooth, damp,
};
window.S = S;
addEventListener('resize', () => { S.vw = innerWidth; S.vh = innerHeight; S.mobile = innerWidth < 760; }, { passive: true });
const rawPointer = { x: S.vw / 2, y: S.vh / 2 };
addEventListener('pointermove', e => { rawPointer.x = e.clientX; rawPointer.y = e.clientY; }, { passive: true });

/* ---------- scroll ---------- */
/** pin progress 0..1 of a tall element that holds a sticky child */
S.progress = el => { const r = el.getBoundingClientRect(); const span = r.height - S.vh; return span <= 0 ? 0 : clamp(-r.top / span); };
/** 0 when the element's top enters the viewport bottom, 1 when its bottom leaves the top */
S.through = el => { const r = el.getBoundingClientRect(); return clamp((S.vh - r.top) / (S.vh + r.height)); };
S.near = (el, margin = .1) => { const r = el.getBoundingClientRect(); return r.bottom > -S.vh * margin && r.top < S.vh * (1 + margin) && r.width > 0; };

/* ---------- frame loop ---------- */
const frameFns = [];
/** fn(timeSeconds, dtSeconds). With el, it only runs while el is near the viewport. */
S.onFrame = (fn, el) => { frameFns.push({ fn, el }); };
let last = performance.now(), scrollEls = [], throughEls = [];
function loop(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  const p = S.pointer;
  p.x = damp(p.x, rawPointer.x, 8, dt); p.y = damp(p.y, rawPointer.y, 8, dt);
  p.nx = p.x / S.vw - .5; p.ny = p.y / S.vh - .5;
  for (const el of scrollEls) if (S.near(el)) el.style.setProperty('--p', S.progress(el).toFixed(4));
  for (const el of throughEls) if (S.near(el)) el.style.setProperty('--t', S.through(el).toFixed(4));
  for (const f of frameFns) {
    if (f.el && !S.near(f.el)) continue;
    try { f.fn(now / 1000, dt); } catch (err) { console.error(err); f.fn = () => {}; }
  }
  requestAnimationFrame(loop);
}

/* ---------- reveal ---------- */
const revealIO = new IntersectionObserver(entries => {
  for (const e of entries) if (e.isIntersecting) {
    e.target.classList.add('in');
    e.target.dispatchEvent(new CustomEvent('stoop:in', { bubbles: true }));
    revealIO.unobserve(e.target);
  }
}, { threshold: .15, rootMargin: '0px 0px -6% 0px' });
function splitWords(el) {
  if (el.dataset.split) return; el.dataset.split = '1';
  let i = 0;
  const walk = node => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) {
        const frag = document.createDocumentFragment();
        for (const part of child.textContent.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { frag.append(' '); continue; }
          const w = document.createElement('span'); w.className = 'w';
          const inner = document.createElement('i'); inner.textContent = part; inner.style.setProperty('--i', i++);
          w.append(inner); frag.append(w);
        }
        child.replaceWith(frag);
      } else if (child.nodeType === 1 && child.tagName !== 'BR') {
        // keep styled spans (e.g. .grad) intact as one "word"
        const w = document.createElement('span'); w.className = 'w';
        const inner = document.createElement('i'); inner.style.setProperty('--i', i++);
        child.replaceWith(w); inner.append(child); w.append(inner);
      }
    }
  };
  walk(el);
}
/** observe .rv, [data-words] and [data-in] inside root (call again for injected markup) */
S.initReveal = (root = document) => {
  root.querySelectorAll('[data-words]').forEach(splitWords);
  root.querySelectorAll('.rv, [data-words], [data-in]').forEach(el => revealIO.observe(el));
};
/** run cb once when el first becomes visible */
S.whenVisible = (el, cb, threshold = .25) => {
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); cb(); } }, { threshold });
  io.observe(el);
};

/* ---------- 3D ---------- */
let webglOk;
S.hasWebGL = () => {
  if (webglOk === undefined) {
    try { const c = document.createElement('canvas'); const gl = c.getContext('webgl2'); webglOk = !!gl; gl?.getExtension('WEBGL_lose_context')?.loseContext(); }
    catch { webglOk = false; }
  }
  return webglOk;
};
/**
 * Lazily created Three.js stage bound to a <canvas class="stage"> (size it with CSS).
 * S.stage(canvas, { fov, z, alpha, maxDpr, init(api), frame(api, t, dt), resize(api) })
 * api = { THREE, canvas, renderer, scene, camera, width, height, render }.
 * Set api.render = () => composer.render() in init to replace the default render.
 * Renders only while the canvas is near the viewport. Without WebGL the parent gets .no-webgl.
 */
S.stage = (canvas, opts = {}) => {
  if (!S.hasWebGL()) { canvas.parentElement.classList.add('no-webgl'); return; }
  const { fov = 35, z = 10, alpha = true, maxDpr = S.mobile ? 1.5 : 2, init, frame, resize } = opts;
  let api = null, failed = false;
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || !api) return;
    api.width = w; api.height = h;
    api.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, maxDpr));
    api.renderer.setSize(w, h, false);
    api.camera.aspect = w / h; api.camera.updateProjectionMatrix();
    resize?.(api);
  };
  const create = () => {
    try {
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: 'high-performance' });
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(fov, 1, .1, 200);
      camera.position.z = z;
      api = { THREE, canvas, renderer, scene, camera, width: 0, height: 0, render: null };
      init?.(api);
      new ResizeObserver(fit).observe(canvas);
      fit();
    } catch (err) { console.error(err); failed = true; api = null; canvas.parentElement.classList.add('no-webgl'); }
  };
  S.onFrame((t, dt) => {
    if (failed) return;
    if (!api) { if (S.near(canvas, .8)) create(); return; }
    if (!S.near(canvas, .05)) return;
    if (!api.width) fit();
    frame?.(api, t, dt);
    if (api.render) api.render(t, dt); else api.renderer.render(api.scene, api.camera);
  });
};
S.fontsReady = Promise.all([document.fonts.load('800 40px Figtree'), document.fonts.load('500 20px Inter'), document.fonts.load('700 20px Inter')]).catch(() => {});

/* ---------- Stoop board data (made-up example servers from stoop.gg) ---------- */
S.servers = {
  pixel: { name: 'Pixel Raiders', initials: 'PR', kind: 'Gaming server', accent: '#5865f2', theme: 'dark', tagline: 'A friendly server for co-op games. New here? Pick your games below.', stats: [['12,480', 'members'], ['1,284', 'online'], ['38', 'in voice']],
    blocks: ['banner', 'event', 'minecraft', 'leaderboard', 'poll', 'roles', 'announce', 'boost'] },
  driftwood: { name: 'Driftwood', initials: 'D', kind: 'Open source project', accent: '#3ba7c9', theme: 'light', tagline: 'A static site generator in Go. Ask questions in #help-forum and share your builds in #showcase.', stats: [],
    blocks: ['banner', 'release', 'uptime', 'links', 'help', 'roadmap', 'contributors'] },
  mira: { name: 'Mira Live', initials: 'ML', kind: 'Streamer community', accent: '#9b84ec', theme: 'light', tagline: '', stats: [],
    blocks: ['live', 'schedule', 'subgoal', 'video', 'suggest'] },
};

const li = (left, right = '') => `<li><span>${left}</span>${right ? `<span class="sb-muted">${right}</span>` : ''}</li>`;
const av = (n, c) => `<span class="sb-av" style="--c:${c}">${esc(n[0].toUpperCase())}</span>`;
const AVC = ['#9b84ec', '#e67e22', '#5865f2', '#3ba7c9', '#2e9e7a', '#d25b8a'];
const EVENT_AT = Date.now() + (2 * 86400 + 4 * 3600) * 1000;
const countdown = () => { const s = Math.max(0, Math.round((EVENT_AT - Date.now()) / 1000)); return `Starts in ${Math.floor(s / 86400)}d ${Math.floor(s % 86400 / 3600)}h ${Math.floor(s % 3600 / 60)}m ${s % 60}s`; };
const BLOCKS = {
  banner: sv => `<div class="sb-name">${esc(sv.name)}</div>${sv.tagline ? `<p>${esc(sv.tagline)}</p>` : ''}${sv.stats.length ? `<div class="sb-stats">${sv.stats.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>` : ''}`,
  event: () => `<h4>Next event</h4><p class="sb-title">Friday game night</p><p class="sb-muted">Lethal Company in Squad 1</p><span class="sb-count" data-countdown>${countdown()}</span><div class="sb-row"><button type="button" class="sb-btn primary" data-interested="86" aria-pressed="false">Interested · 86</button><span class="sb-btn">Open #lfg</span></div>`,
  poll: () => `<h4>Poll</h4><p class="sb-title" style="margin-bottom:10px">Next co-op game?</p><div data-poll="212">${[['Deep Rock Galactic', 54], ['Peak', 31], ['R.E.P.O.', 15]].map(([n, v]) => `<button type="button" class="sb-opt" data-votes="${Math.round(v * 2.12)}" aria-pressed="false"><span class="l"><span>${n}</span><span data-pct>${v}%</span></span><span class="bar"><i style="--v:${v}%"></i></span></button>`).join('')}</div><p class="sb-muted"><span data-total>212</span> votes · closes Sunday</p>`,
  roles: () => `<h4>Your games</h4><p class="sb-muted">Pick your games to see their channels.</p><div class="sb-chips">${['Deep Rock Galactic', 'Lethal Company', 'Peak', 'R.E.P.O.'].map(n => `<button type="button" class="sb-chip" data-role aria-pressed="false">${n}</button>`).join('')}</div>`,
  announce: () => `<h4>Latest in #announcements</h4><ul class="sb-list">${[['Season 3 tournament signups are open', '2h'], ['New #clips channel, post your best plays', '1d'], ['Minecraft server moved to 1.21', '3d']].map(([a, b]) => li(a, b)).join('')}</ul>`,
  boost: () => `<h4>Boost goal</h4><p class="sb-big">11 / 14 <span class="sb-muted">boosts</span></p><span class="sb-meter"><i style="--v:78.5%"></i></span><p class="sb-muted" style="margin-top:8px">3 more boosts unlock level 3.</p>`,
  join: sv => `<h4>Join server</h4><p class="sb-muted">${esc(sv.name)}</p><div class="sb-row"><span class="sb-btn primary">Join server</span></div>`,
  status: () => `<h4>Discord status</h4><ul class="sb-list">${li(`${av('Kaia', AVC[0])}<b>Kaia</b>`)}</ul><p class="sb-muted" style="margin-top:8px"><span class="sb-dot"></span> Playing Deep Rock Galactic</p>`,
  leaderboard: () => `<h4>Top this week</h4><ul class="sb-list">${[['Kaia', '18.2k'], ['bramble', '15.9k'], ['Otto', '12.4k'], ['nyx', '11.0k'], ['Pell', '9.8k']].map(([n, x], i) => li(av(n, AVC[i]) + n, x + ' XP')).join('')}</ul>`,
  minecraft: () => `<h4>Minecraft server</h4><p class="sb-big"><span class="sb-dot"></span> 42 / 100</p><p class="sb-muted">players online</p><div class="sb-row"><span class="sb-code">play.pixelraiders.gg</span></div><p class="sb-muted" style="margin-top:8px">Version 1.21 · Survival</p><div class="sb-row"><button type="button" class="sb-btn" data-copy="play.pixelraiders.gg">Copy address</button></div>`,
  release: () => `<h4>Latest release</h4><p class="sb-big">v2.4.0</p><p class="sb-muted">3 days ago</p><ul class="sb-list" style="margin-top:8px">${li('Incremental builds, about 4× faster rebuilds')}${li('RSS feeds for tagged posts')}</ul>`,
  uptime: () => `<h4>Status</h4><p class="sb-big">99.98% <span class="sb-muted">up, last 30 days</span></p><ul class="sb-list" style="margin-top:8px">${li('Docs site', '<span class="sb-dot"></span> Up')}${li('Plugin registry', '<span class="sb-dot"></span> Up')}${li('Playground', '<span class="sb-dot warn"></span> Slow')}</ul>`,
  links: () => `<h4>Start here</h4><ul class="sb-list">${li('Docs', 'Guides and API reference')}${li('Install', 'brew, go install, Docker')}${li('Themes', '48 community themes')}</ul>`,
  help: () => `<h4>Help desk</h4><p class="sb-big">12 <span class="sb-muted">open questions</span></p><p class="sb-muted">Median first reply in 18 minutes</p><div class="sb-row"><span class="sb-btn primary">Ask a question</span></div>`,
  roadmap: () => `<h4>Roadmap</h4>${[['Plugin API v2', 70], ['Translations', 45], ['Image pipeline', 20]].map(([n, v]) => `<p style="margin-top:8px">${n}<span class="sb-meter"><i style="--v:${v}%"></i></span></p>`).join('')}`,
  contributors: () => `<h4>Contributors this month</h4><div class="sb-avs">${'ABCDEFGHIJKLMNOPQR'.split('').map((c, i) => av(c, AVC[i % 6])).join('')}<span class="sb-muted">+4</span></div><p class="sb-muted" style="margin-top:10px">22 people merged 61 pull requests in November.</p>`,
  live: () => `<h4>Live now</h4><div class="sb-thumb"></div><span class="sb-onair">LIVE</span><p class="sb-title" style="margin-top:6px">Cozy farming sim, day 14</p><p class="sb-muted">1,912 watching · started 1h 20m ago</p><div class="sb-row"><span class="sb-btn primary">Watch on Twitch</span></div>`,
  schedule: () => `<h4>This week</h4><ul class="sb-list">${li('Monday', '7 pm')}${li('Wednesday', '7 pm')}${li('Friday', '8 pm')}</ul>`,
  subgoal: () => `<h4>Sub goal</h4><p class="sb-big">842 / 1,000 <span class="sb-muted">subs</span></p><span class="sb-meter"><i style="--v:84.2%"></i></span><p class="sb-muted" style="margin-top:8px">At 1,000 subs: a 24 hour stream.</p>`,
  video: () => `<h4>Latest video</h4><div class="sb-thumb"></div><p class="sb-title">I built a farm with only chickens</p><p class="sb-muted">2 days ago</p>`,
  suggest: () => `<h4>Suggest the next game</h4><ul class="sb-list">${li('Stardew co-op with viewers', '▲ 148')}${li('Outer Wilds blind run', '▲ 97')}${li('Viewer-designed challenge week', '▲ 61')}</ul>`,
};

S.ui = {
  types: Object.keys(BLOCKS),
  /** one block as HTML. serverKey: pixel | driftwood | mira */
  block(type, serverKey = 'pixel', extraClass = '') {
    const sv = S.servers[serverKey];
    return `<article class="sb sb-${type} ${extraClass}" data-type="${type}" style="--s-accent:${sv.accent}">${BLOCKS[type](sv)}</article>`;
  },
  /** a whole themed board. opts: { types, theme, className } */
  board(serverKey = 'pixel', { types, theme, className = '' } = {}) {
    const sv = S.servers[serverKey];
    return `<div class="sboard ${className}" data-theme="${theme || sv.theme}" style="--s-accent:${sv.accent}">${(types || sv.blocks).map(t => S.ui.block(t, serverKey)).join('')}</div>`;
  },
  /** make polls, roles, "Interested" and "Copy address" inside root clickable; safe to call once per root */
  wire(root) {
    if (root.dataset.wired) return; root.dataset.wired = '1';
    root.addEventListener('click', e => {
      const opt = e.target.closest('.sb-opt'), chip = e.target.closest('[data-role]'), int = e.target.closest('[data-interested]'), copy = e.target.closest('[data-copy]');
      if (opt) {
        const poll = opt.closest('[data-poll]'), opts = [...poll.querySelectorAll('.sb-opt')];
        const was = opt.getAttribute('aria-pressed') === 'true';
        opts.forEach(o => { if (o.getAttribute('aria-pressed') === 'true') { o.dataset.votes--; o.setAttribute('aria-pressed', 'false'); } });
        if (!was) { opt.dataset.votes++; opt.setAttribute('aria-pressed', 'true'); }
        const total = opts.reduce((a, o) => a + +o.dataset.votes, 0);
        opts.forEach(o => { const v = total ? Math.round(o.dataset.votes / total * 100) : 0; o.querySelector('[data-pct]').textContent = v + '%'; o.querySelector('.bar i').style.setProperty('--v', v + '%'); });
        poll.parentElement.querySelector('[data-total]').textContent = total;
      }
      if (chip) chip.setAttribute('aria-pressed', chip.getAttribute('aria-pressed') !== 'true');
      if (int) { const on = int.getAttribute('aria-pressed') !== 'true'; int.setAttribute('aria-pressed', on); int.textContent = `${on ? '✓ ' : ''}Interested · ${+int.dataset.interested + (on ? 1 : 0)}`; }
      if (copy) { navigator.clipboard?.writeText(copy.dataset.copy).catch(() => {}); copy.textContent = 'Copied'; setTimeout(() => copy.textContent = 'Copy address', 1600); }
    });
  },
};

setInterval(() => {
  const txt = countdown();
  document.querySelectorAll('[data-countdown]').forEach(el => el.textContent = txt);
}, 1000);

/* ---------- canvas textures of board blocks, for 3D scenes ---------- */
const CARD = {
  banner: ['', ''], event: ['NEXT EVENT', 'Friday game night'], poll: ['POLL', 'Next co-op game?'], roles: ['YOUR GAMES', 'Pick your games'],
  announce: ['#ANNOUNCEMENTS', 'Signups are open'], boost: ['BOOST GOAL', '11 / 14'], join: ['JOIN SERVER', 'Pixel Raiders'], status: ['DISCORD STATUS', 'Kaia is playing'],
  leaderboard: ['TOP THIS WEEK', 'Kaia 18.2k XP'], minecraft: ['MINECRAFT SERVER', '42 / 100'], release: ['LATEST RELEASE', 'v2.4.0'], uptime: ['STATUS', '99.98% up'],
  live: ['LIVE NOW', 'Cozy farming sim'], links: ['START HERE', 'Docs · Install'], help: ['HELP DESK', '12 open'], roadmap: ['ROADMAP', 'Plugin API v2'], contributors: ['CONTRIBUTORS', '22 people'], subgoal: ['SUB GOAL', '842 / 1,000'], video: ['LATEST VIDEO', 'Only chickens'], schedule: ['THIS WEEK', 'Mon · Wed · Fri'], suggest: ['SUGGESTIONS', 'Next game?'],
};
const THEMES = {
  dark: { bg: '#1c1c21', raised: '#2b2b31', border: '#34343b', text: '#fbfbfb', muted: '#9a9ba3' },
  ash: { bg: '#323339', raised: '#43444c', border: '#4a4b53', text: '#ffffff', muted: '#abacb2' },
  onyx: { bg: '#050506', raised: '#161619', border: '#242428', text: '#dcdcdf', muted: '#81828a' },
  light: { bg: '#ffffff', raised: '#ededf0', border: '#dcdce1', text: '#1f1f23', muted: '#5c5e66' },
};
/** THREE.CanvasTexture of a simplified block card with transparent rounded corners. Await S.fontsReady first for correct fonts. */
S.tex = (type, { server = 'pixel', w = 512, h = 320, theme } = {}) => {
  const sv = S.servers[server], c = THEMES[theme || 'dark'];
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  const rr = (x, y, rw, rh, r, fill) => { g.beginPath(); g.roundRect(x, y, rw, rh, r); g.fillStyle = fill; g.fill(); };
  const text = (str, x, y, size, weight, color, fam = 'Inter') => { g.font = `${weight} ${size}px ${fam}, system-ui, sans-serif`; g.fillStyle = color; g.fillText(str, x, y, w - x - 24); };
  if (type === 'banner') {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#1d2158'); gr.addColorStop(.6, sv.accent); gr.addColorStop(1, '#a9b0fb');
    rr(0, 0, w, h, 28, gr);
    text(sv.name, 32, h * .42, Math.min(62, h * .24), 800, '#fff', 'Figtree');
    sv.stats.forEach(([v, l], i) => { text(v, 32 + i * w * .3, h * .72, Math.min(38, h * .15), 800, '#fff', 'Figtree'); text(l, 32 + i * w * .3, h * .86, 20, 500, 'rgba(255,255,255,.82)'); });
  } else {
    rr(0, 0, w, h, 28, c.border); rr(2, 2, w - 4, h - 4, 26, c.bg);
    const [label, value] = CARD[type] || ['BLOCK', type];
    text(label, 30, 52, 20, 700, c.muted);
    text(value, 30, 108, 40, 800, c.text, 'Figtree');
    const top = 140, room = h - top - 30;
    if (type === 'poll' || type === 'leaderboard' || type === 'suggest' || type === 'roadmap') {
      [.82, .52, .28].forEach((v, i) => { const y = top + i * room / 3; rr(30, y + 6, w - 60, 16, 8, c.raised); rr(30, y + 6, (w - 60) * v, 16, 8, sv.accent); });
    } else if (type === 'boost' || type === 'subgoal' || type === 'minecraft') {
      rr(30, top + 14, w - 60, 22, 11, c.raised); rr(30, top + 14, (w - 60) * (type === 'minecraft' ? .42 : .8), 22, 11, sv.accent);
      rr(30, top + 64, 180, 46, 10, c.raised);
    } else if (type === 'live' || type === 'video') {
      const gr = g.createLinearGradient(30, top, w - 30, h); gr.addColorStop(0, sv.accent); gr.addColorStop(1, '#ffbba6'); rr(30, top, w - 60, room, 16, gr);
      if (type === 'live') { rr(46, top + 16, 84, 36, 8, '#da373c'); text('LIVE', 60, top + 42, 22, 800, '#fff'); }
    } else if (type === 'roles') {
      [[30, 150], [192, 120], [324, 130]].forEach(([x, bw], i) => rr(x, top + 8, bw, 46, 23, i === 0 ? sv.accent : c.raised));
      [[30, 170], [212, 140]].forEach(([x, bw]) => rr(x, top + 68, bw, 46, 23, c.raised));
    } else if (type === 'contributors') {
      for (let i = 0; i < 14; i++) rr(30 + (i % 7) * 62, top + 10 + Math.floor(i / 7) * 62, 46, 46, 23, i % 3 ? c.raised : sv.accent);
    } else if (type === 'announce' || type === 'schedule' || type === 'uptime' || type === 'status' || type === 'links') {
      [.9, .7, .8].forEach((v, i) => { const y = top + i * room / 3; rr(30, y + 8, 14, 14, 7, i === 2 && type === 'uptime' ? '#f0b232' : '#23a55a'); rr(58, y + 8, (w - 90) * v, 14, 7, c.raised); });
    } else {
      rr(30, top + 6, w * .6, 16, 8, c.raised); rr(30, top + 36, w * .45, 16, 8, c.raised);
      rr(30, h - 86, 190, 52, 12, sv.accent); rr(236, h - 86, 140, 52, 12, c.raised);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
};

/** tint the page's ambient light */
let ambient;
S.glow = color => (ambient ??= document.querySelector('.ambient'))?.style.setProperty('--glow', color);

/* ---------- boot (runs after all chapter modules have executed) ---------- */
function boot() {
  doc.classList.add('js');
  S.initReveal();
  scrollEls = [...document.querySelectorAll('[data-scroll]')];
  throughEls = [...document.querySelectorAll('[data-through]')];
  const rail = document.querySelector('.rail');
  const chapters = [...document.querySelectorAll('main > section[id][data-title]')];
  if (rail) rail.innerHTML = chapters.map(c => `<a href="#${c.id}"><span>${esc(c.dataset.title)}</span><i></i></a>`).join('');
  const links = [...document.querySelectorAll('.rail a, .top-nav a')];
  const active = new IntersectionObserver(es => {
    for (const e of es) if (e.isIntersecting) {
      const id = e.target.id;
      links.forEach(a => { const on = a.getAttribute('href') === '#' + id; a.classList.toggle('on', on); if (a.closest('.top-nav')) a.setAttribute('aria-current', on); });
      S.glow(e.target.dataset.glow || '#ff5b2e');
    }
  }, { rootMargin: '-48% 0px -48% 0px' });
  chapters.forEach(c => active.observe(c));
  const near = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('off', !e.isIntersecting)), { rootMargin: '200px 0px' });
  chapters.forEach(c => near.observe(c));
  // icons without a name of their own are decoration
  document.querySelectorAll('svg:not([role]):not([aria-label]):not([aria-labelledby])').forEach(s => { if (!s.querySelector('title')) s.setAttribute('aria-hidden', 'true'); });
  requestAnimationFrame(loop);
}
if (document.readyState === 'complete') boot(); else addEventListener('DOMContentLoaded', boot, { once: true });

export { S, THREE };
