/* 40 · Views: who sees which board. CSS 3D boards, 2D canvas for the light. */
import { S } from './core.js';

const root = document.getElementById('views');
if (root) init();

function init() {
  const $ = s => root.querySelector(s);
  const wrap = $('.wrap'), scene = $('.vw-scene'), stage = $('.vw-stage'), rig = $('.vw-rig'),
    canvas = $('.vw-beam'), answer = $('.vw-answer'), sw = $('.vw-switch');
  const ctx = canvas.getContext('2d');

  const PEOPLE = {
    visitor: { c: '#c9c6e6', d: '#4a4866', rgb: [201, 198, 230], badge: '<circle cx="0" cy="0" r="5.500"/><path d="M-5.500 0h11M0-5.500c-3.500 3-3.500 8 0 11M0-5.500c3.500 3 3.500 8 0 11"/>' },
    member: { c: '#8790ff', d: '#2b308c', rgb: [124, 134, 255], badge: '<path d="M-4.500 .500l3 3 6-7"/>' },
    staff: { c: '#5cc6e6', d: '#14546a', rgb: [59, 180, 215], badge: '<path d="M0-6l1.800 3.800 4.200.500-3.100 2.900.800 4.100L0 3.300l-3.700 2 .8-4.100L-6-1.700l4.200-.5z"/>' },
    mod: { c: '#52e08f', d: '#11663a', rgb: [46, 204, 113], badge: '<path d="M0-6l5 2v3.500c0 3.500-2.200 5.500-5 6.500-2.800-1-5-3-5-6.500V-4z"/>' },
    admin: { c: '#ff8a55', d: '#9c310a', rgb: [255, 122, 69], badge: '<circle cx="0" cy="0" r="2.200"/><path d="M0-6.500v2.500M0 4v2.500M-6.500 0H-4M4 0h2.500M-4.600-4.600l1.800 1.800M2.800 2.800l1.800 1.800M-4.600 4.600l1.800-1.800M2.800-2.800l1.800-1.800"/>' },
  };
  const ORDER = Object.keys(PEOPLE);
  const VIEWS = { home: { name: 'Home', c: '#7c86ff' }, staff: { name: 'Staff', c: '#3ba7c9' }, mod: { name: 'Moderator', c: '#2ecc71' } };

  /** the rules, as on stoop.gg */
  const canSee = (who, view, noRole) => {
    if (who === 'admin') return true;              // Manage Server always sees every view
    if (view === 'home') return true;              // all members, and shown on the web
    if (who === 'visitor') return false;           // no sign-in: web views only
    if (view === 'staff') return who === 'staff' && !noRole;
    return who === 'mod';
  };
  const whyNot = (who, view, noRole) => who === 'visitor' ? 'Not on the web'
    : view === 'staff' && noRole ? 'Manage Server only' : `Needs ${VIEWS[view].name} role`;

  /* little pawn, lit from the top left */
  const pawn = (id, { c, d, badge }) => {
    const ghost = id === 'visitor';
    return `<svg viewBox="0 0 64 80">
      <defs>
        <radialGradient id="vw-h-${id}" cx="36%" cy="30%" r="78%"><stop offset="0" stop-color="#fff"/><stop offset=".28" stop-color="${c}"/><stop offset="1" stop-color="${d}"/></radialGradient>
        <linearGradient id="vw-b-${id}" x1="0" y1="0" x2="1" y2=".25"><stop offset="0" stop-color="${c}"/><stop offset=".45" stop-color="${c}"/><stop offset="1" stop-color="${d}"/></linearGradient>
      </defs>
      <ellipse cx="34" cy="74" rx="27" ry="6" fill="#000" opacity=".4"/>
      <path d="M8 65v4c0 3.900 10.700 7 24 7s24-3.100 24-7v-4z" fill="${d}"/>
      <ellipse cx="32" cy="65" rx="24" ry="7" fill="url(#vw-b-${id})"/>
      <ellipse cx="32" cy="64" rx="16" ry="4" fill="${d}" opacity=".6"/>
      <path d="M17 63c0-16 5.500-28 15-28s15 12 15 28c-3.500 2.600-9 3.600-15 3.600S20.500 65.600 17 63z" fill="url(#vw-b-${id})" ${ghost ? `fill-opacity=".4" stroke="${c}" stroke-width="1.400" stroke-dasharray="3.500 3"` : ''}/>
      <circle cx="32" cy="23" r="14" fill="url(#vw-h-${id})" ${ghost ? `fill-opacity=".6" stroke="${c}" stroke-width="1.400" stroke-dasharray="3.500 3"` : ''}/>
      <g transform="translate(46 50)"><circle r="10.500" fill="#14131f" stroke="${c}" stroke-width="1.600"/><g fill="none" stroke="#fff" stroke-width="1.400" stroke-linecap="round" stroke-linejoin="round">${badge}</g></g>
    </svg>`;
  };

  const btns = [...root.querySelectorAll('.vw-p')].map(el => {
    const id = el.dataset.p;
    el.style.setProperty('--c', PEOPLE[id].c);
    el.querySelector('.vw-token').innerHTML = pawn(id, PEOPLE[id]);
    return { el, id, x: 0, y: 0 };
  });
  const panes = [...root.querySelectorAll('.vw-pane')].map((el, i) => ({
    el, i, bob: 0, view: el.dataset.view, why: el.querySelector('[data-why]'), state: el.querySelector('[data-state]'), body: el.querySelector('.vw-body'),
    // start as one closed stack; fans out when first seen
    s: S.reduce ? null : { x: (i - 1) * 28, y: (i - 1) * -16, z: -i * 70, rx: 0, ry: 24, lit: 0 },
  }));

  let who = null, noRole = false, auto = !S.reduce, clock = 0, seen = S.reduce, dirty = true;
  let W = 0, H = 0, dpr = 1, mobile = S.mobile, pw = 320, ph = 400, cx = 0, cy = 0, persp = 1600;
  const src = { x: 0, y: 0, rgb: [59, 180, 215], set: false };
  const rot = { x: 0, y: 0 };

  function select(id) {
    who = id; dirty = true; clock = 0;
    wrap.style.setProperty('--vc', PEOPLE[id].c);
    btns.forEach(b => {
      const on = b.id === id;
      b.el.setAttribute('aria-checked', on); b.el.tabIndex = on ? 0 : -1;
      b.el.style.removeProperty('--k');
    });
    const open = [];
    panes.forEach(p => {
      const ok = canSee(id, p.view, noRole);
      p.el.classList.toggle('is-lit', ok);
      p.el.classList.toggle('is-locked', !ok);
      p.el.classList.toggle('can-edit', id === 'admin');
      p.why.textContent = ok ? '' : whyNot(id, p.view, noRole);
      p.body.setAttribute('aria-hidden', !ok);
      p.state.textContent = ok ? (id === 'admin' ? 'Visible, editable' : 'Visible') : 'Locked';
      if (ok) open.push(p.view);
    });
    root.querySelector('[data-tag="members"]').classList.toggle('hot', id !== 'visitor' && id !== 'admin');
    root.querySelector('[data-tag="web"]').classList.toggle('hot', id === 'visitor');
    root.querySelectorAll('.vw-role').forEach(t => {
      const view = t.closest('.vw-pane').dataset.view, none = view === 'staff' && noRole;
      t.classList.toggle('none', none);
      t.classList.toggle('hot', !none && id === view);
      t.textContent = none ? 'No role picked' : `Role: ${VIEWS[view].name}`;
    });
    answer.innerHTML = `<em>${id === 'admin' ? 'Sees and edits' : 'Sees'}</em>`
      + open.map((v, i) => `<span style="--a:${VIEWS[v].c};animation-delay:${i * 70}ms">${VIEWS[v].name}</span>`).join('');
  }

  /* ---------- user input ---------- */
  const userPick = id => { auto = false; answer.setAttribute('aria-live', 'polite'); select(id); };
  btns.forEach((b, i) => {
    b.el.addEventListener('click', () => userPick(b.id));
    b.el.addEventListener('keydown', e => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const n = btns[(i + step + btns.length) % btns.length];
      userPick(n.id); n.el.focus();
    });
    b.el.addEventListener('focus', () => { if (b.el.matches(':focus-visible')) { auto = false; b.el.style.removeProperty('--k'); } });
  });
  sw.addEventListener('click', () => {
    noRole = !noRole; sw.setAttribute('aria-checked', noRole);
    // show it on someone it affects
    userPick(who === 'admin' ? 'admin' : 'staff');
  });

  /* ---------- layout ---------- */
  function measure() {
    mobile = S.mobile;
    W = scene.clientWidth; H = scene.clientHeight;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    pw = panes[0].el.offsetWidth; ph = panes[0].el.offsetHeight;
    cx = stage.offsetLeft + stage.offsetWidth / 2; cy = stage.offsetTop + stage.offsetHeight / 2;
    persp = parseFloat(getComputedStyle(stage).perspective) || 1600;
    const sr = scene.getBoundingClientRect();
    for (const b of btns) {
      const r = b.el.getBoundingClientRect();
      b.x = r.left - sr.left + r.width / 2;
      b.y = r.top - sr.top + (mobile ? r.height * .62 : 12);   // light leaves from the pawn
    }
    dirty = true;
  }

  /* where each pane wants to be: open ones slide out and face you, closed ones stay back in the stack */
  function target(p) {
    const lit = p.el.classList.contains('is-lit') ? 1 : 0, i = p.i - 1;
    if (!seen) return { x: i * 34, y: i * -30, z: -p.i * 80, rx: 0, ry: 26, lit: 0 };
    if (mobile) return { x: 0, y: i * (ph + 13), z: lit ? 0 : -70, rx: lit ? 0 : -11, ry: 0, lit };
    const open = panes.map(q => q.el.classList.contains('is-lit'));
    const gap = Math.min(pw * 1.07, (stage.offsetWidth - pw) / 2);
    // with only Home open, the two others huddle into a small stack
    const huddle = !open[1] && !open[2], shift = gap * (huddle ? .17 : .065);   // optical centring
    // a little staircase: each board further back sits a bit higher
    if (lit) return { x: i * gap + shift, y: -20 - i * 9, z: i * -72, rx: 0, ry: 12, lit };
    const behind = p.i === 2 && !open[1];
    return { x: i * gap * (behind ? .67 : 1) + shift, y: behind ? -70 : -10, z: behind ? -340 : -240, rx: 0, ry: 24, lit };
  }

  /* same maths as the CSS transforms, so the light meets the glass exactly */
  function project(p, u, v) {
    const s = p.s, D = Math.PI / 180;
    const a = s.rx * D, b = s.ry * D, ra = rot.x * D, rb = rot.y * D;
    let y = v * Math.cos(a), z = v * Math.sin(a);
    let x = u * Math.cos(b) + z * Math.sin(b); z = -u * Math.sin(b) + z * Math.cos(b);
    x += s.x; y += s.y + p.bob; z += s.z;
    const x2 = x * Math.cos(rb) + z * Math.sin(rb); z = -x * Math.sin(rb) + z * Math.cos(rb);
    const y2 = y * Math.cos(ra) - z * Math.sin(ra); z = y * Math.sin(ra) + z * Math.cos(ra);
    const f = persp / (persp - z);
    return { x: cx + x2 * f, y: cy + y2 * f };
  }

  /* ---------- light ---------- */
  const motes = Array.from({ length: 54 }, (_, i) => ({ pane: i % 3, u: Math.random(), v: .12 + Math.random() * .22, lane: Math.random(), r: .7 + Math.random() * 1.5 }));
  const mix = (a, b, t) => a + (b - a) * t;

  function draw(dt) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const [r, g, b] = src.rgb.map(Math.round), col = a => `rgba(${r},${g},${b},${a})`;
    const { x: sx, y: sy } = src;
    const edges = panes.map(p => {
      const v = mobile ? -ph / 2 : ph / 2, half = pw * (mobile ? .4 : .44);
      return { p, L: p.s.lit, a: project(p, -half, v), b: project(p, half, v) };
    });

    ctx.globalCompositeOperation = 'lighter';
    for (const { L, a, b: e } of edges) {
      if (L < .02) continue;
      const mx = (a.x + e.x) / 2, my = (a.y + e.y) / 2;
      const grad = ctx.createLinearGradient(sx, sy, mx, my);
      grad.addColorStop(0, col(.5 * L)); grad.addColorStop(.55, col(.13 * L)); grad.addColorStop(1, col(.3 * L));
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.moveTo(sx - 7, sy); ctx.lineTo(a.x, a.y); ctx.lineTo(e.x, e.y); ctx.lineTo(sx + 7, sy); ctx.closePath(); ctx.fill();
      // hot core of the beam
      const core = ctx.createLinearGradient(sx, sy, mx, my);
      core.addColorStop(0, col(.95 * L)); core.addColorStop(1, col(.45 * L));
      ctx.strokeStyle = core; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(mx, my); ctx.stroke();
      // light catching the rim of the glass
      ctx.save(); ctx.shadowColor = col(1); ctx.shadowBlur = 22;
      ctx.strokeStyle = col(.95 * L); ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(e.x, e.y); ctx.stroke(); ctx.restore();
    }
    // source flare
    const flare = ctx.createRadialGradient(sx, sy, 0, sx, sy, 46);
    flare.addColorStop(0, col(.8)); flare.addColorStop(1, col(0));
    ctx.fillStyle = flare; ctx.fillRect(sx - 46, sy - 46, 92, 92);

    if (!S.reduce) for (const m of motes) {
      m.u = (m.u + m.v * dt * 1.6) % 1;
      const { L, a, b: e } = edges[m.pane];
      if (L < .05) continue;
      const x = mix(sx + (m.lane - .5) * 12, mix(a.x, e.x, m.lane), m.u), y = mix(sy, mix(a.y, e.y, m.lane), m.u);
      ctx.fillStyle = `rgba(255,246,232,${(Math.sin(Math.PI * m.u) * .75 * L).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, y, m.r, 0, 7); ctx.fill();
    }

    // closed boards: a thin ray that stops short
    ctx.globalCompositeOperation = 'source-over';
    for (const { L, a, b: e } of edges) {
      const k = 1 - L;
      if (k < .05) continue;
      const ex = mix(sx, (a.x + e.x) / 2, .8), ey = mix(sy, (a.y + e.y) / 2, .8);
      if (mobile) continue;                        // hidden behind the stack anyway
      ctx.strokeStyle = `rgba(214,222,255,${.34 * k})`; ctx.lineWidth = 1.5; ctx.setLineDash([3, 7]);
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = `rgba(214,222,255,${.75 * k})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(ex - 5, ey - 5); ctx.lineTo(ex + 5, ey + 5); ctx.moveTo(ex + 5, ey - 5); ctx.lineTo(ex - 5, ey + 5); ctx.stroke();
    }
  }

  /* ---------- frame ---------- */
  function frame(t, dt) {
    if (!W) return;
    if (auto && seen) {
      clock += dt;
      if (clock > 3.4) select(ORDER[(ORDER.indexOf(who) + 1) % ORDER.length]);
      btns.find(x => x.id === who).el.style.setProperty('--k', (clock / 3.4).toFixed(3));
    }
    if (S.reduce && !dirty) return;
    dirty = false;

    const k = S.reduce ? 1 : 1 - Math.exp(-7 * dt);
    const tx = mobile || S.reduce ? 0 : 3 - S.pointer.ny * 5;
    const ty = mobile || S.reduce ? 0 : S.pointer.nx * 9 + Math.sin(t * .35) * 1.2;
    rot.x = mix(rot.x, tx, k); rot.y = mix(rot.y, ty, k);
    rig.style.transform = `rotateX(${rot.x.toFixed(2)}deg) rotateY(${rot.y.toFixed(2)}deg)`;

    for (const p of panes) {
      const goal = target(p);
      if (!p.s) p.s = goal;
      for (const key in goal) p.s[key] = mix(p.s[key], goal[key], k);
      const s = p.s;
      p.bob = S.reduce || mobile ? 0 : Math.sin(t * .9 + p.i * 1.9) * 4 * s.lit;
      p.el.style.transform = `translate3d(${s.x.toFixed(1)}px,${(s.y + p.bob).toFixed(1)}px,${s.z.toFixed(1)}px) rotateY(${s.ry.toFixed(2)}deg) rotateX(${s.rx.toFixed(2)}deg)`;
    }

    const b = btns.find(x => x.id === who), rgb = PEOPLE[who].rgb;
    if (!src.set) { src.x = b.x; src.y = b.y; src.rgb = [...rgb]; src.set = true; }
    src.x = mix(src.x, b.x, k); src.y = mix(src.y, b.y, k);
    src.rgb = src.rgb.map((c, i) => mix(c, rgb[i], k));
    draw(dt);
  }

  root.classList.add('vw-live');
  select(S.reduce ? 'staff' : 'visitor');
  new ResizeObserver(measure).observe(scene);
  S.fontsReady.then(measure);
  measure();
  S.whenVisible(stage, () => { seen = true; dirty = true; clock = 0; });
  S.onFrame(frame, scene);
}
