/* Werdegang: eine Fahrt entlang eines leuchtenden Rohrs durch fünf Stationen.
   u = stufenlose Stationsposition 0..4 (0 = 2016, 4 = 2026). */
import * as G from '../lib/gl.js';

const TAU = Math.PI * 2;
const POS = [[0, 0, 0], [10, 0.5, -2.4], [20, -0.1, 0.5], [30, 0.6, -2.0], [40, 1.0, 0]];
const PIPE = [[-9, -1.3, 5.5], ...POS.map((p) => [p[0], p[1] - 0.12, p[2] + 2.6]), [49, 3.4, -1]];
const DWELL = 5;

function catmull(pts, s) {
  const n = pts.length - 1, i = Math.max(0, Math.min(n - 1, Math.floor(s))), t = s - i;
  const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n, i + 2)];
  return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
}
const pipeAt = (u) => catmull(PIPE, Math.max(0, Math.min(6, u + 1)));
const mixC = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export default function (root, bx) {
  const { $, $$, loop, drag, pointer, sfx, burst, clamp, lerp, damp, env } = bx;
  const stage = $('.tl-stage', root), canvas = $('.tl-canvas', root), range = $('.tl-range', root);
  const card = $('.tl-card', root), yearEl = $('.tl-year', root), countEl = $('.tl-count', root);
  const buttons = $$('.tl-yr', root), nodes = $$('.tl-rail s', root), fill = $('.tl-fill', root);
  const playBtn = $('.tl-play', root), toggle = $('.tl-toggle', root), list = $('.tl-list', root);

  const data = $$('.tl-list > li', root).reverse().map((li, i) => ({
    year: Number(li.dataset.year), accent: li.dataset.accent, tags: li.dataset.tags.split('|'),
    short: $('span', buttons[i]).textContent,
    period: $('time', li).textContent, role: $('h3', li).innerHTML, roleText: $('h3', li).textContent.replace(/­/g, ''),
    place: $('.tl-where', li).textContent, line: $('.tl-key', li).textContent,
  }));
  const N = data.length - 1;
  const steps = $$('.tl-step', root);

  let u = env.reducedMotion ? 0 : -0.1, target = 0, active = 0, tween = null, source = null;
  let now = 0, holdUntil = 0, dwell = 1.2, playing = !env.reducedMotion, reading = false;
  const shown = {};
  const world = buildWorld();

  /* ---------- Zustand & Oberfläche ---------- */
  function paintSteps(i) {
    steps.forEach((el, k) => {
      const j = i + (k ? 1 : -1), d = data[j];
      if (!d && document.activeElement === el) steps[1 - k].focus({ preventScroll: true });
      el.classList.toggle('is-off', !d);
      el.tabIndex = d ? 0 : -1;
      if (!d) return;
      el.style.setProperty('--c', d.accent);
      el.setAttribute('aria-label', `${k ? 'Nächste' : 'Vorherige'} Station: ${d.year}, ${d.roleText}`);
      $('b', el).textContent = d.year;
      $('span', el).textContent = d.short;
    });
  }
  function setActive(i) {
    if (i === active) return;
    active = i;
    paintSteps(i);
    const d = data[i];
    root.style.setProperty('--tl-accent', d.accent);
    $('.tl-card-period', card).textContent = d.period;
    $('.tl-card-role', card).innerHTML = d.role;
    $('.tl-card-place', card).textContent = d.place;
    $('.tl-card-line', card).textContent = d.line;
    $('.tl-card-tags', card).replaceChildren(...d.tags.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
    buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    countEl.textContent = `Station ${i + 1} / ${N + 1}`;
    range.setAttribute('aria-valuetext', `${d.period}, ${d.roleText}, ${d.place}`);
    if (!env.reducedMotion) [...card.children].forEach((el, k) => el.animate(
      [{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }],
      { duration: 440, delay: k * 45, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' },
    ));
  }
  function fly(i, auto = false) {
    i = clamp(Math.round(i), 0, N);
    const dist = Math.abs(i - u);
    target = i;
    if (env.reducedMotion) { u = i; tween = null; }
    else tween = { from: u, to: i, t: 0, auto, d: auto ? (dist > 1.5 ? 3.4 : 2.3) : Math.min(2.2, 0.7 + dist * 0.38) };
    setActive(i);
    dwell = 0;
  }
  function touch() {
    holdUntil = now + 14; dwell = 0;
    root.classList.add('is-touched');
    card.setAttribute('aria-live', 'polite');
  }

  paintSteps(0);
  steps.forEach((el, k) => el.addEventListener('click', () => { touch(); sfx('whoosh', 0.6); fly(active + (k ? 1 : -1)); }));

  buttons.forEach((b, i) => b.addEventListener('click', (e) => {
    touch(); sfx('whoosh', 0.6);
    if (e.clientX) burst(e.clientX, e.clientY, { color: data[i].accent, count: 14, power: 0.55 });
    fly(i);
  }));

  const release = () => {
    if (source !== 'range') return;
    source = null; fly(target); sfx('tick');
  };
  range.addEventListener('pointerdown', () => { source = 'range'; tween = null; target = u; touch(); });
  range.addEventListener('input', () => {
    source = 'range'; tween = null; touch();
    target = Number(range.value);
    const i = Math.round(target);
    if (i !== active) sfx('tick');
    setActive(i);
  });
  for (const type of ['change', 'pointerup', 'pointercancel', 'blur']) range.addEventListener(type, release);
  range.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, PageDown: -1, ArrowRight: 1, ArrowUp: 1, PageUp: 1 }[e.key];
    const i = step ? active + step : e.key === 'Home' ? 0 : e.key === 'End' ? N : null;
    if (i === null) return;
    e.preventDefault(); touch(); sfx('tick'); fly(i);
  });

  playBtn.setAttribute('aria-pressed', String(playing));
  playBtn.addEventListener('click', () => {
    playing = !playing; holdUntil = 0; dwell = 0; reading = false;
    playBtn.setAttribute('aria-pressed', String(playing));
    root.classList.add('is-touched'); sfx('tick');
  });
  card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') reading = true; });
  card.addEventListener('pointerleave', () => { reading = false; });
  $('.tl-journey', root).addEventListener('focusin', (e) => { if (e.target !== playBtn) touch(); });

  toggle.addEventListener('click', () => {
    const open = !list.classList.contains('is-open');
    list.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    $('span', toggle).textContent = open ? 'Stationen einklappen' : 'Alle Stationen ausführlich';
    sfx('pop');
  });

  /* Bühne: waagerecht ziehen = reisen, tippen = hinfliegen bzw. Wahrzeichen anstoßen */
  let moved = 0, vel = 0;
  drag(canvas, {
    start: () => { source = 'stage'; tween = null; target = u; moved = 0; vel = 0; touch(); canvas.classList.add('is-grabbing'); },
    move: (s) => {
      moved += Math.abs(s.dx) + Math.abs(s.dy);
      if (moved < 6) return;
      vel = -s.dx / ((canvas.clientWidth || 1) * 0.36);
      target = clamp(target + vel, -0.12, N + 0.12);
      const i = Math.round(clamp(target, 0, N));
      if (i !== active) sfx('tick');
      setActive(i);
    },
    end: (s) => {
      source = null; canvas.classList.remove('is-grabbing');
      const cancelled = s.event.type === 'pointercancel';
      if (moved >= 8 || cancelled) { fly(clamp(target + (cancelled ? 0 : vel * 5), 0, N)); return; }
      const i = world?.hit(s.x, s.y);
      if (i == null) return;
      if (i === active && Math.abs(u - i) < 0.3) {
        world.kick(i); sfx('pop');
        burst(s.event.clientX, s.event.clientY, { color: data[i].accent, count: 22, power: 0.8 });
      } else { sfx('whoosh', 0.6); fly(i); }
    },
  });
  if (!env.coarse) canvas.addEventListener('pointermove', (e) => {
    if (source) return;
    canvas.classList.toggle('is-over', world?.hit(e.offsetX, e.offsetY) != null);
  });

  function syncUI() {
    const v = clamp(u, 0, N);
    const f = (v / N).toFixed(4);
    if (shown.f !== f) {
      shown.f = f; fill.style.setProperty('--f', f);
      nodes.forEach((n, k) => n.classList.toggle('is-passed', k <= v + 0.02));
    }
    if (source !== 'range') range.value = v.toFixed(3);
    const i = Math.min(N - 1, Math.floor(v));
    const year = String(Math.round(lerp(data[i].year, data[i + 1].year, v - i)));
    if (shown.year !== year) { shown.year = year; yearEl.textContent = year; }
    const dw = (playing && now > holdUntil ? clamp(dwell / DWELL) : 0).toFixed(2);
    if (shown.dw !== dw) { shown.dw = dw; playBtn.style.setProperty('--dwell', dw); }
  }

  loop(stage, (dt) => {
    now += dt;
    if (tween) {
      tween.t += dt;
      const k = clamp(tween.t / tween.d);
      const e = tween.auto ? 0.5 - Math.cos(Math.PI * k) / 2 : 1 - Math.pow(1 - k, 3);
      u = lerp(tween.from, tween.to, e);
      if (k >= 1) tween = null;
    } else if (source) u = env.reducedMotion ? target : damp(u, target, 16, dt);
    else {
      u = damp(u, target, 3, dt);
      if (playing && now > holdUntil && !reading) {
        dwell += dt;
        if (dwell >= DWELL) { card.setAttribute('aria-live', 'off'); fly(active >= N ? 0 : active + 1, true); }
      }
    }
    syncUI();
    world?.frame(dt);
  });

  /* ================================================================== 3D ========= */
  function buildWorld() {
    const R = G.createRenderer(canvas, { maxDpr: env.coarse ? 1.75 : 2 });
    if (!R) { root.classList.add('tl-nogl'); return null; }

    const scene = new G.Scene({
      sky: '#7d988d', ground: '#101a17', sun: { dir: G.V.norm([0.35, 0.75, 0.65]), color: '#b9cdc4' },
      fog: { color: '#0c1512', near: 13, far: 31 },
    });
    const cam = new G.Camera({ fov: 36, near: 0.5, far: 90 });
    const colors = data.map((d) => G.color(d.accent));
    const accent = colors[0].slice();
    const keyL = { position: [0, 3, 3], color: accent, range: 9, intensity: 1.05 };
    const warmL = { position: [-3, 3, 4], color: '#fff0d8', range: 13, intensity: 0.5 };
    const backL = { position: [3, 4, -3], color: '#63e3ff', range: 11, intensity: 0.8 };
    scene.lights = [keyL, warmL, backL];

    /* Werkzeug */
    const mat = (color, o = {}) => G.material({ color, spec: 0.6, shine: 55, rim: 0.28, rimColor: color, ...o });
    const lit = (color, o = {}) => G.material({ color, unlit: true, ...o });
    const steel = (o = {}) => mat('#8fa39c', { metal: 0.55, rim: 0.35, rimColor: '#cfe9df', ...o });
    const add = (parent, geometry, material, position, rotation, scale) => {
      const m = new G.Mesh(geometry, material);
      if (position) m.position = position;
      if (rotation) m.rotation = rotation;
      if (scale) m.scale = scale;
      parent.add(m);
      return m;
    };
    const group = (parent, position) => { const g = new G.Group(); if (position) g.position = position; parent.add(g); return g; };
    const at = (geometry, position, rotation, scale) => G.transform(geometry, { position, rotation: rotation || [0, 0, 0], scale: scale || 1 });
    const ball = G.sphere(1, 20, 14), dot = G.sphere(1, 10, 7), quad = G.plane(1, 1);
    const cyl = (rt, rb, h, seg = 24) => G.cylinder(rt, rb, h, seg);
    const line = (a, b, r, seg = 6) => G.tube([a, b], r, seg);

    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = haloCanvas.height = 128;
    const hx = haloCanvas.getContext('2d'), grad = hx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.22, 'rgba(255,255,255,.42)');
    grad.addColorStop(0.55, 'rgba(255,255,255,.1)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    hx.fillStyle = grad; hx.fillRect(0, 0, 128, 128);
    const haloTex = G.texture(haloCanvas);
    const halo = (parent, color, size, position, opacity = 0.5) => add(parent, quad,
      G.material({ map: haloTex, color, unlit: true, additive: true, opacity, depthWrite: false }), position, null, [size, size, 1]);

    /* ---------- Stationen: Sockel + Wahrzeichen ---------- */
    const stations = POS.map((p, i) => {
      const g = group(scene, p.slice()), body = group(g), c = data[i].accent;
      add(g, cyl(2.08, 2.32, 0.28, 56), mat('#15231e', { metal: 0.25, rim: 0.2, rimColor: c }), [0, -0.14, 0]);
      add(g, G.torus(2.08, 0.028, 88, 6), lit(c), [0, 0.005, 0], [Math.PI / 2, 0, 0]);
      add(g, G.torus(1.72, 0.008, 72, 4), lit(c, { opacity: 0.4 }), [0, 0.014, 0], [Math.PI / 2, 0, 0]);
      const ticks = [];
      for (let k = 0; k < 40; k++) {
        const a = (k / 40) * TAU;
        ticks.push(at(G.box(0.03, 0.012, k % 5 ? 0.09 : 0.18), [Math.sin(a) * 1.9, 0.008, Math.cos(a) * 1.9], [0, a, 0]));
      }
      add(g, G.merge(ticks), lit(c, { opacity: 0.55 }));
      halo(g, c, 7.4, [0, 1.6, -1.9], 0.3);
      return { g, body, kickT: 1, anim: null };
    });

    /* 1 · B.Sc.: Reaktionskolben mit Elektroden, dazu ein Adipinsäure-Molekül */
    {
      const { body } = stations[0], c = data[0].accent;
      add(body, cyl(0.86, 1.02, 0.26), steel(), [0, 0.13, 0]);
      add(body, G.torus(0.62, 0.11, 40, 10), mat('#4a3418', { metal: 0.3 }), [0, 0.33, 0], [Math.PI / 2, 0, 0]);
      const coil = add(body, G.torus(0.76, 0.03, 48, 6), lit('#ffd27a'), [0, 0.34, 0], [Math.PI / 2, 0, 0]);
      const stir = add(body, G.box(0.64, 0.07, 0.11), lit('#fff4dc'), [0, 0.6, 0]);
      const bubbles = Array.from({ length: env.coarse ? 12 : 22 }, () => ({
        m: add(body, dot, lit('#fff6df'), [0, 0, 0]), y: Math.random(), a: Math.random() * TAU,
        r: Math.sqrt(Math.random()) * 0.72, v: 0.2 + Math.random() * 0.45, s: 0.022 + Math.random() * 0.045,
      }));
      add(body, G.lathe([[0, 0.45], [0.47, 0.49], [0.83, 0.69], [1.0, 1.03], [0.995, 1.34], [0.995, 1.34], [0, 1.34]], 40),
        mat('#ff9f1f', { emissive: '#4c2000', opacity: 0.68, spec: 0.7, rim: 0.7, rimColor: '#ffe0a0' }));
      add(body, G.torus(0.99, 0.014, 56, 4), lit('#ffe6b0'), [0, 1.34, 0], [Math.PI / 2, 0, 0]);
      add(body, G.lathe([[0, 0.42], [0.5, 0.46], [0.87, 0.66], [1.05, 1.02], [1.045, 1.32], [0.87, 1.68], [0.58, 1.92], [0.34, 2.06], [0.27, 2.22], [0.27, 2.98], [0.27, 2.98], [0.37, 3.04], [0.37, 3.1]], 44),
        G.material({ color: '#bfe9ff', opacity: 0.13, doubleSide: true, depthWrite: false, spec: 1.5, shine: 90, rim: 1.25, rimColor: '#ffffff' }));
      add(body, G.torus(0.37, 0.028, 32, 6), steel(), [0, 3.1, 0], [Math.PI / 2, 0, 0]);
      for (const [side, col] of [[-1, '#63e3ff'], [1, c]]) {
        add(body, cyl(0.035, 0.035, 2.6, 8), steel(), [side * 0.11, 2.05, 0]);
        add(body, G.box(0.12, 0.34, 0.03), steel(), [side * 0.11, 0.98, 0]);
        add(body, G.box(0.1, 0.16, 0.1), mat(col, { emissive: '#222222' }), [side * 0.11, 3.42, 0]);
        const wire = [[0.11, 3.48], [0.24, 3.74], [0.62, 3.7], [1.02, 3.2], [1.24, 2.1], [1.36, 1.0], [1.55, 0.3], [1.62, 0.02]];
        add(body, G.tube(Array.from({ length: 40 }, (_, k) => [...catmull(wire.map((w) => [w[0] * side, w[1], 0]), (k / 39) * (wire.length - 1))]), 0.022, 6), lit(col));
      }
      const mol = group(body, [1.6, 2.35, 0.5]);
      const carbon = [], oxygen = [], hydrogen = [], bonds = [];
      const C = Array.from({ length: 6 }, (_, k) => [(k - 2.5) * 0.23, k % 2 ? 0.08 : -0.08, 0]);
      C.forEach((p, k) => { carbon.push(at(G.sphere(0.085, 12, 8), p)); if (k) bonds.push(line(C[k - 1], p, 0.028)); });
      for (const [k, dir] of [[0, -1], [5, 1]]) {
        const [x, y] = C[k], up = k % 2 ? 1 : -1;
        const dbl = [x + dir * 0.03, y + up * 0.25, 0], oh = [x + dir * 0.22, y - up * 0.11, 0], h = [oh[0] + dir * 0.13, oh[1] + up * 0.04, 0];
        oxygen.push(at(G.sphere(0.078, 12, 8), dbl), at(G.sphere(0.078, 12, 8), oh));
        hydrogen.push(at(G.sphere(0.045, 8, 6), h));
        bonds.push(line([x - 0.028, y, 0], [dbl[0] - 0.028, dbl[1], 0], 0.018), line([x + 0.028, y, 0], [dbl[0] + 0.028, dbl[1], 0], 0.018), line(C[k], oh, 0.026), line(oh, h, 0.018));
      }
      add(mol, G.merge(carbon), mat('#aab8b2', { emissive: '#1d2624' }));
      add(mol, G.merge(oxygen), mat('#ff7a5c', { emissive: '#3a0d05' }));
      add(mol, G.merge(hydrogen), mat('#ffffff', { emissive: '#333333' }));
      add(mol, G.merge(bonds), steel());
      stations[0].anim = (dt, t) => {
        for (const b of bubbles) {
          b.y = (b.y + b.v * dt) % 1;
          const a = b.a + t * 0.7, s = b.s * Math.min(1, (1 - b.y) * 5);
          b.m.position = [Math.cos(a) * b.r * (0.75 + b.y * 0.25), 0.62 + b.y * 0.7, Math.sin(a) * b.r];
          b.m.scale = [s, s, s];
        }
        stir.rotation[1] = t * 6;
        coil.material.opacity = 0.7 + Math.sin(t * 3.2) * 0.3;
        mol.rotation = [Math.sin(t * 0.5) * 0.35, t * 0.55, 0.22];
        mol.position[1] = 2.35 + Math.sin(t * 0.9) * 0.12;
      };
    }

    /* 2 · M.Sc.: rechnendes Simulationsgitter */
    {
      const { body } = stations[1];
      const NX = env.coarse ? 14 : 20, W = 3.5, D = 2.7;
      const seg = 2 * NX * (NX + 1), pos = new Float32Array(seg * 6), col = new Float32Array(seg * 6), h = new Float32Array((NX + 1) * (NX + 1));
      const lo = [0.07, 0.27, 0.36], hi = [0.39, 0.89, 1], top = [0.92, 1, 0.82];
      const mesh = new G.Lines({ positions: pos, colors: col, additive: false });
      body.add(mesh);
      const field = (x, z, t) => 0.16 + 1.05 * Math.exp(-((x - 0.5 * Math.cos(t * 0.45)) ** 2 * 1.5 + (z - 0.45 * Math.sin(t * 0.6)) ** 2 * 1.9)) + 0.1 * Math.sin(x * 3.2 + t * 1.8) * Math.cos(z * 2.8 - t * 1.2);
      const probes = [];
      for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) probes.push({ x: (i / 4 - 0.5) * W, z: (j / 4 - 0.5) * D, m: add(body, dot, lit('#e8fdff'), [0, 0, 0], null, [0.04, 0.04, 0.04]) });
      const surface = (t) => {
        const px = (i) => (i / NX - 0.5) * W, pz = (j) => (j / NX - 0.5) * D;
        for (let j = 0; j <= NX; j++) for (let i = 0; i <= NX; i++) h[j * (NX + 1) + i] = field(px(i), pz(j), t);
        let o = 0;
        const vert = (i, j) => {
          const y = h[j * (NX + 1) + i], k = clamp(y / 1.15);
          const c = k < 0.6 ? mixC(lo, hi, k / 0.6) : mixC(hi, top, (k - 0.6) / 0.4);
          pos[o] = px(i); pos[o + 1] = y; pos[o + 2] = pz(j);
          col[o] = c[0]; col[o + 1] = c[1]; col[o + 2] = c[2];
          o += 3;
        };
        for (let j = 0; j <= NX; j++) for (let i = 0; i < NX; i++) { vert(i, j); vert(i + 1, j); vert(j, i); vert(j, i + 1); }
        mesh.set(pos, col);
        for (const p of probes) p.m.position = [p.x, field(p.x, p.z, t), p.z];
      };
      /* schwebendes Rechengitter */
      const cube = group(body, [0, 2.45, -0.15]), S = 1.25, K = 3;
      const edges = [], balls = [[], [], []];
      const c3 = (k) => (k / K - 0.5) * S;
      for (let a = 0; a <= K; a++) for (let b = 0; b <= K; b++) edges.push(c3(0), c3(a), c3(b), c3(K), c3(a), c3(b), c3(a), c3(0), c3(b), c3(a), c3(K), c3(b), c3(a), c3(b), c3(0), c3(a), c3(b), c3(K));
      for (let x = 0; x <= K; x++) for (let y = 0; y <= K; y++) for (let z = 0; z <= K; z++) {
        const v = x + (K - y) + z;
        balls[v < 3 ? 0 : v < 6 ? 1 : 2].push(at(G.sphere(0.052, 10, 7), [c3(x), c3(y), c3(z)]));
      }
      cube.add(new G.Lines({ positions: edges, color: '#4fb9d6', opacity: 0.85 }));
      ['#63e3ff', '#c2f970', '#ffc04d'].forEach((c, k) => add(cube, G.merge(balls[k]), lit(c)));
      const sweep = add(cube, G.plane(S * 1.25, S * 1.25), lit('#63e3ff', { opacity: 0.2, additive: true, doubleSide: true }), [0, 0, 0], [Math.PI / 2, 0, 0]);
      surface(0);
      stations[1].anim = (dt, t) => {
        surface(t);
        cube.rotation = [0.42, t * 0.45, 0];
        cube.position[1] = 2.45 + Math.sin(t * 0.8) * 0.08;
        sweep.position[1] = Math.sin(t * 1.3) * S * 0.55;
      };
    }

    /* 3 · Masterarbeit: Anlage unter Analyse, davor ein Schutzschild */
    {
      const { body } = stations[2], c = data[2].accent;
      const plant = [];
      plant.push(at(cyl(0.32, 0.32, 2.55), [0.8, 1.42, -0.6]), at(ball, [0.8, 2.69, -0.6], null, [0.32, 0.18, 0.32]), at(cyl(0.38, 0.4, 0.2), [0.8, 0.1, -0.6]));
      for (const y of [0.75, 1.5, 2.25]) plant.push(at(G.torus(0.44, 0.028, 32, 6), [0.8, y, -0.6], [Math.PI / 2, 0, 0]));
      plant.push(at(ball, [-1.05, 1.25, -0.55], null, 0.6), at(G.torus(0.62, 0.03, 40, 6), [-1.05, 1.25, -0.55], [Math.PI / 2, 0, 0]));
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) plant.push(line([-1.05 + x * 0.5, 0, -0.55 + z * 0.35], [-1.05 + x * 0.38, 1.1, -0.55 + z * 0.26], 0.045, 8));
      plant.push(at(cyl(0.17, 0.17, 1.75), [1.5, 0.88, -0.05]), at(ball, [1.5, 1.75, -0.05], null, [0.17, 0.1, 0.17]));
      plant.push(at(cyl(0.26, 0.26, 1.0), [-0.15, 0.5, -1.25], [0, 0, Math.PI / 2]), at(ball, [-0.65, 0.5, -1.25], null, [0.14, 0.26, 0.26]), at(ball, [0.35, 0.5, -1.25], null, [0.14, 0.26, 0.26]));
      plant.push(G.tube([[-1.05, 1.85, -0.55], [-1.0, 2.2, -0.55], [-0.6, 2.35, -0.6], [0.3, 2.35, -0.6], [0.52, 2.3, -0.6]], 0.055, 8));
      plant.push(G.tube([[0.8, 2.86, -0.6], [0.95, 3.02, -0.5], [1.4, 2.9, -0.2], [1.5, 2.4, -0.05], [1.5, 1.8, -0.05]], 0.045, 8));
      add(body, G.merge(plant), steel({ rimColor: c }));
      for (const [x, y, z] of [[0.8, 2.88, -0.6], [-1.05, 1.9, -0.55], [1.5, 1.88, -0.05], [0.8, 1.5, -0.14]]) add(body, dot, lit('#d8c8ff'), [x, y, z], null, [0.055, 0.055, 0.055]);
      const scan = group(body, [0.8, 1, -0.6]);
      add(scan, G.torus(0.58, 0.022, 44, 6), lit('#d8c8ff'), null, [Math.PI / 2, 0, 0]);
      add(scan, cyl(0.58, 0.58, 0.02, 40), lit(c, { opacity: 0.25, additive: true }));

      const shield = group(body, [-0.22, 1.35, 0.95]);
      const corners = [[-0.82, 0.78], [-0.4, 0.84], [0, 1.04], [0.4, 0.84], [0.82, 0.78], [0.8, 0.18], [0.66, -0.34], [0.38, -0.72], [0, -0.98], [-0.38, -0.72], [-0.66, -0.34], [-0.8, 0.18]];
      const dense = (k) => corners.flatMap((a, i) => {
        const b = corners[(i + 1) % corners.length];
        return Array.from({ length: 6 }, (_, j) => [lerp(a[0], b[0], j / 6) * k, lerp(a[1], b[1], j / 6) * k, 0]);
      });
      add(shield, G.extrude(corners, 0.1), mat('#8f6cff', { emissive: '#1c0d52', opacity: 0.34, doubleSide: true, rim: 0.7, rimColor: '#e4d9ff', depthWrite: false }));
      add(shield, G.tube(dense(1), 0.042, 8, { closed: true }), lit('#cdb9ff'));
      add(shield, G.tube(dense(0.8), 0.012, 5, { closed: true }), lit('#a98bff'), [0, 0, 0.07]);
      const check = [[-0.36, 0.05, 0.12], [-0.1, -0.22, 0.12], [0.4, 0.34, 0.12]];
      add(shield, G.merge([line(check[0], check[1], 0.075, 10), line(check[1], check[2], 0.075, 10), ...check.map((p) => at(G.sphere(0.075, 10, 8), p))]), lit('#efffdc'));
      halo(shield, c, 2.6, [0, 0, -0.12], 0.34);
      stations[2].anim = (dt, t) => {
        scan.position[1] = 0.45 + (0.5 - 0.5 * Math.cos(t * 1.15)) * 2.2;
        shield.position[1] = 1.35 + Math.sin(t * 1.1) * 0.08;
        shield.rotation[1] = Math.sin(t * 0.7) * 0.22;
      };
    }

    /* 4 · Junior Expert: das Werk */
    {
      const { body } = stations[3], c = data[3].accent;
      const hall = [[-1.1, 0], [0.75, 0], [0.75, 1.0], [0.133, 0.66], [0.133, 1.0], [-0.483, 0.66], [-0.483, 1.0], [-1.1, 0.66]];
      add(body, G.extrude(hall, 1.15), mat('#31473f', { metal: 0.15, rimColor: c }), [-0.3, 0, 0.4]);
      const warm = [], cool = [];
      for (let k = 0; k < 6; k++) (k % 3 === 1 ? cool : warm).push(at(G.box(0.17, 0.2, 0.02), [-1.2 + k * 0.29, 0.36, 0.99]));
      add(body, G.merge(warm), lit('#ffd27a'));
      add(body, G.merge(cool), lit('#c2f970'));
      for (const x of [-0.157, -0.773, 0.459]) add(body, G.box(0.02, 0.24, 0.98), lit('#9beeff'), [x, 0.82, 0.4]);
      const metal = [], rings = [];
      const chimneys = [[-1.45, 2.75, -0.65], [-0.9, 2.25, -0.95]];
      for (const [x, ht, z] of chimneys) {
        metal.push(at(cyl(0.12, 0.18, ht), [x, ht / 2, z]));
        for (const d of [0.08, 0.34]) rings.push(at(G.torus(0.135, 0.028, 24, 6), [x, ht - d, z], [Math.PI / 2, 0, 0]));
      }
      for (const [x, ht, z, r] of [[0.85, 2.7, -0.35, 0.23], [1.4, 1.85, 0.2, 0.19]]) {
        metal.push(at(cyl(r, r, ht), [x, ht / 2, z]), at(ball, [x, ht, z], null, [r, r * 0.6, r]));
        for (let y = 0.6; y < ht; y += 0.62) metal.push(at(G.torus(r + 0.09, 0.02, 28, 5), [x, y, z], [Math.PI / 2, 0, 0]));
        rings.push(at(G.sphere(0.055, 8, 6), [x, ht + r * 0.6 + 0.04, z]));
      }
      for (const [x, z] of [[0.95, 0.95], [1.55, 0.85]]) {
        metal.push(at(cyl(0.26, 0.26, 0.55), [x, 0.275, z]), at(ball, [x, 0.55, z], null, [0.26, 0.13, 0.26]));
        rings.push(at(G.torus(0.265, 0.016, 28, 5), [x, 0.34, z], [Math.PI / 2, 0, 0]));
      }
      metal.push(G.tube([[0.4, 0.9, -0.1], [0.55, 1.3, -0.3], [0.85, 1.35, -0.35]], 0.05, 8), line([0.85, 2.0, -0.35], [1.4, 1.55, 0.2], 0.045, 8));
      metal.push(line([-1.45, 1.35, -0.65], [0.85, 1.6, -0.35], 0.045, 8), line([1.4, 0.55, 0.3], [1.55, 0.6, 0.85], 0.04, 8));
      add(body, G.merge(metal), steel({ rimColor: c }));
      add(body, G.merge(rings), lit(c));
      const steam = Array.from({ length: env.coarse ? 12 : 20 }, (_, k) => ({ k, m: halo(body, '#b8d4ca', 0.4, [0, 0, 0], 0.2), o: k % 2, p: k / (env.coarse ? 12 : 20) }));
      stations[3].anim = (dt, t) => {
        for (const s of steam) {
          const [x, ht, z] = chimneys[s.o], p = (s.p + t * 0.19) % 1, size = 0.3 + p * 1.15;
          s.m.position = [x + p * p * 0.8 + Math.sin(t + s.k) * 0.06, ht + p * 1.35, z];
          s.m.scale = [size, size, 1];
          s.m.material.opacity = 0.34 * Math.min(1, p * 6) * (1 - p);
        }
      };
    }

    /* 5 · Expert: KI-Netz mit Agenten */
    {
      const { body } = stations[4], c = data[4].accent;
      const center = group(body, [0, 1.75, 0]), net = group(center);
      const core = add(center, G.sphere(0.4, 24, 16), mat(c, { emissive: '#4d7a10', spec: 1 }));
      halo(center, c, 2.9, [0, 0, 0], 0.55);
      const phi = (1 + Math.sqrt(5)) / 2;
      const ico = [[-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0], [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi], [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]]
        .map((v) => G.V.scale(G.V.norm(v), 0.66));
      const shellPos = [];
      ico.forEach((a, i) => ico.forEach((b, j) => { if (j > i && G.V.len(G.V.sub(a, b)) < 0.75) shellPos.push(...a, ...b); }));
      const shell = new G.Lines({ positions: shellPos, color: '#e4ffc0', opacity: 0.8 });
      center.add(shell);

      const count = 34;
      const pts = Array.from({ length: count }, (_, i) => {
        const y = 1 - ((i + 0.5) / count) * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996, k = 1.42 + (i % 3) * 0.13;
        return [Math.cos(a) * r * k, y * k * 0.86, Math.sin(a) * r * k];
      });
      const links = [], seen = new Set();
      pts.forEach((p, i) => pts.map((q, j) => [G.V.len(G.V.sub(p, q)), j]).sort((a, b) => a[0] - b[0]).slice(1, 4).forEach(([, j]) => {
        const key = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (!seen.has(key)) { seen.add(key); links.push([i, j]); }
      }));
      const colorOf = (i) => (i % 3 ? G.color('#63e3ff') : G.color(c));
      const lp = [], lc = [];
      for (const [i, j] of links) { lp.push(...pts[i], ...pts[j]); lc.push(...mixC(colorOf(i), [0, 0.15, 0.1], 0.2), ...mixC(colorOf(j), [0, 0.15, 0.1], 0.2)); }
      for (let i = 0; i < count; i += 4) { lp.push(0, 0, 0, ...pts[i]); lc.push(...G.color(c), ...mixC(G.color(c), [0, 0.1, 0.05], 0.7)); }
      net.add(new G.Lines({ positions: lp, colors: lc, opacity: 0.75 }));
      add(net, G.merge(pts.filter((_, i) => i % 3 === 0).map((p) => at(G.sphere(0.095, 12, 8), p))), lit(c));
      add(net, G.merge(pts.filter((_, i) => i % 3 !== 0).map((p) => at(G.sphere(0.065, 10, 7), p))), lit('#63e3ff'));
      const pulses = Array.from({ length: env.coarse ? 9 : 18 }, () => {
        const [a, b] = links[Math.floor(Math.random() * links.length)];
        return { a, b, p: Math.random(), v: 0.8 + Math.random() * 1.2, m: add(net, dot, lit('#ffffff'), [0, 0, 0], null, [0.042, 0.042, 0.042]) };
      });
      const orbits = [[2.02, [1.35, 0, 0.3], '#c2f970'], [1.9, [1.75, 0, -0.55], '#63e3ff']].map(([r, rot, col], k) => {
        const ring = group(center);
        ring.rotation = rot;
        add(ring, G.torus(r, 0.01, 96, 5), lit(col, { opacity: 0.6 }));
        const agents = [0, 1].map((n) => add(ring, G.lathe([[0, -0.15], [0.11, 0], [0.11, 0], [0, 0.15]], 4), mat(col, { emissive: '#334422', spec: 1 }), [0, 0, 0]));
        return { ring, agents, r, dir: k ? -1 : 1 };
      });
      add(body, G.cylinder(0.04, 0.42, 1.4, 24, { open: true }), lit(c, { opacity: 0.13, additive: true, doubleSide: true }), [0, 0.7, 0]);
      stations[4].anim = (dt, t) => {
        net.rotation = [Math.sin(t * 0.3) * 0.18, t * 0.2, 0];
        shell.rotation = [t * 0.3, -t * 0.45, 0];
        const beat = 1 + Math.pow(Math.max(0, Math.sin(t * 2.4)), 8) * 0.12;
        core.scale = [beat, beat, beat];
        for (const s of pulses) {
          s.p += s.v * dt;
          if (s.p >= 1) {
            const next = links.filter((l) => l.includes(s.b) && !l.includes(s.a));
            const l = next[Math.floor(Math.random() * next.length)] || [s.b, s.a];
            s.a = s.b; s.b = l[0] === s.a ? l[1] : l[0]; s.p = 0;
          }
          s.m.position = G.V.lerp(pts[s.a], pts[s.b], s.p);
        }
        for (const o of orbits) o.agents.forEach((m, n) => {
          const a = t * 0.7 * o.dir + n * Math.PI;
          m.position = [Math.cos(a) * o.r, Math.sin(a) * o.r, 0];
          m.rotation = [t * 2, t * 1.4, 0];
        });
      };
    }

    /* ---------- Das Rohr ---------- */
    const hue = (s) => { const v = clamp(s, 0, N), i = Math.min(N - 1, Math.floor(v)); return mixC(colors[i], colors[i + 1], v - i); };
    const SEG = 14, dark = G.color('#1c2a26');
    const segments = Array.from({ length: 6 * SEG }, (_, k) => {
      const a = k / SEG - 1, b = (k + 1) / SEG - 1, c = hue((a + b) / 2);
      const on = lit(mixC(c, [1, 1, 1], 0.12)), off = lit(mixC(c, dark, 0.74));
      const m = add(scene, G.tube([pipeAt(a), pipeAt((a + b) / 2), pipeAt(b)], 0.072, 8), off);
      return { m, on, off, a, b };
    });
    add(scene, G.tube(Array.from({ length: 6 * 12 + 1 }, (_, k) => pipeAt(k / 12 - 1)), 0.18, 12),
      G.material({ color: '#cfe8e0', opacity: 0.075, depthWrite: false, rim: 1.1, rimColor: '#e8fff6', spec: 1.2, shine: 80 }));
    const flange = G.torus(0.2, 0.045, 20, 8), post = cyl(0.035, 0.05, 1, 8);
    for (let s = -0.5; s <= 4.5; s += 0.5) {
      const p = pipeAt(s), q = pipeAt(s + 0.02);
      add(scene, flange, steel({ rimColor: '#ffffff' }), p.slice(), [0, Math.atan2(q[0] - p[0], q[2] - p[2]), 0]);
      const h = p[1] + 1.5 - 0.2;
      add(scene, post, mat('#22332d', { metal: 0.4 }), [p[0], -1.5 + h / 2, p[2]], null, [1, h, 1]);
    }

    /* Standort-Marke auf dem Rohr */
    const bead = group(scene);
    add(bead, ball, lit('#ffffff'), null, null, [0.15, 0.15, 0.15]);
    const beadRing = add(bead, G.torus(0.29, 0.02, 40, 6), lit('#ffffff'));
    const beadGlow = halo(bead, accent, 2.1, [0, 0, 0.05], 0.8);
    const drops = Array.from({ length: env.coarse ? 16 : 30 }, () => add(scene, dot, lit('#f4fff0'), [0, 0, 0]));

    /* Bodenraster und Schwebeteilchen */
    const gp = [], gc = [];
    const fade = (z) => mixC([0.3, 0.55, 0.46], [0.02, 0.05, 0.04], clamp((3 - z) / 14));
    for (let x = -12; x <= 52; x += 1.6) gp.push(x, -1.5, 8, x, -1.5, -12), gc.push(...fade(8), ...fade(-12));
    for (let z = -12; z <= 8; z += 1.6) gp.push(-12, -1.5, z, 52, -1.5, z), gc.push(...fade(z), ...fade(z));
    scene.add(new G.Lines({ positions: gp, colors: gc, opacity: 0.2, additive: true }));

    const nDust = env.coarse ? 700 : 1800, dp = new Float32Array(nDust * 3), dc = new Float32Array(nDust * 3);
    for (let i = 0; i < nDust; i++) {
      const x = -10 + Math.random() * 61;
      dp.set([x, -1.3 + Math.random() ** 1.4 * 8, -9 + Math.random() * 14], i * 3);
      dc.set(mixC(hue((x / 40) * 4), [0.6, 0.75, 0.7], Math.random() * 0.6), i * 3);
    }
    const dust = new G.Points({ positions: dp, colors: dc, size: 0.052, opacity: 0.6 });
    dust.jitter = 0.16; dust.force = 0.09; dust.radius = 0.4; dust.burst = 0;
    scene.add(dust);

    /* Anteil der Bühne, den die Karte links verdeckt */
    let cardFrac = 0, narrow = false;
    const measure = () => {
      const w = stage.clientWidth;
      if (!w) return;
      narrow = getComputedStyle(card).gridRowStart !== 'stage';
      cardFrac = narrow ? 0 : (card.offsetWidth + 18) / w;
    };
    new ResizeObserver(measure).observe(stage);
    measure();

    const ptr = pointer(stage);
    let t = 0, px = 0, py = 0, intro = env.reducedMotion ? 0 : 1, u0 = u, speed = 0, arc = 0;
    const tanHalf = Math.tan((cam.fov * Math.PI) / 360);

    function frame(dt) {
      const still = env.reducedMotion;
      if (!still) t += dt;
      intro = damp(intro, 0, 1.7, dt);
      speed = damp(speed, Math.abs(u - u0) / (dt || 0.016), 8, dt); u0 = u;
      px = damp(px, ptr.inside && !source && !still ? ptr.nx : 0, 3, dt);
      py = damp(py, ptr.inside && !source && !still ? ptr.ny : 0, 3, dt);

      const v = clamp(u, 0, N), f = catmull(POS, v);
      f[0] += (u - v) * 7;
      const aspect = (R.width || 1) / (R.height || 1);
      const dist = Math.max(10.3, (narrow ? 2.55 : 3) / (tanHalf * aspect));
      const shift = cardFrac * dist * tanHalf * aspect * 0.92;
      /* Im Flug holt die Kamera einmal aus – nicht an jeder Station neu */
      const reach = tween ? Math.sin(Math.PI * clamp(tween.t / tween.d)) * Math.min(1.5, Math.abs(tween.to - tween.from) * 0.7 + 0.25)
        : Math.sin(Math.PI * (v - Math.floor(v))) ** 2;
      arc = still ? 0 : damp(arc, reach, 7, dt);
      const sway = still ? 0 : Math.sin(t * 0.21) * 0.55;
      const lift = narrow ? 1.36 : 1.4;
      cam.position = [f[0] - shift + sway + px * 0.8, f[1] + lift + dist * 0.25 + arc * 1.1 + py * 0.45 + intro * 2.5, f[2] + dist + arc * 2.6 + intro * 5];
      cam.target = [f[0] - shift, f[1] + lift, f[2]];

      for (let k = 0; k < 3; k++) accent[k] = damp(accent[k], colors[active][k], 5, dt);
      keyL.position = [f[0] + 1.2 + px * 2, f[1] + 2.8, f[2] + 2.2];
      warmL.position = [f[0] - 3.5, f[1] + 3.5, f[2] + 3.5];
      backL.position = [f[0] + 2.5, f[1] + 3.8, f[2] - 3];

      stations.forEach((s, i) => {
        s.g.visible = Math.abs(i - u) < 1.9;
        if (!s.g.visible) return;
        if (s.kickT < 1) s.kickT = Math.min(1, s.kickT + dt / 1.1);
        const k = s.kickT, spin = (1 - Math.pow(1 - k, 3)) * TAU, bounce = 1 + Math.sin(k * Math.PI * 4) * (1 - k) * 0.11;
        s.body.rotation[1] = Math.sin(t * 0.33 + i) * 0.2 + (i === active ? px * 0.5 : 0) + (k < 1 ? spin : 0);
        s.body.scale = [bounce, 2 - bounce, bounce];
        s.anim?.(still ? 0 : dt, t);
      });

      for (const s of segments) s.m.material = (s.a + s.b) / 2 <= u ? s.on : s.off;
      const bp = pipeAt(u), bq = pipeAt(u + 0.02);
      bead.position = bp;
      beadRing.rotation = [0, Math.atan2(bq[0] - bp[0], bq[2] - bp[2]), 0];
      const pulse = 1 + Math.sin(t * 4) * 0.08 + Math.min(0.6, speed * 0.3);
      beadRing.scale = [pulse, pulse, pulse];
      beadGlow.scale = [2.1 * pulse, 2.1 * pulse, 1];
      drops.forEach((m, k) => {
        const d = (k / drops.length + t * 0.085) % 1, q = pipeAt(-1 + d * (u + 1)), s = 0.028 + d * d * 0.045;
        m.position = q; m.scale = [s, s, s];
      });

      dust.time = t;
      dust.pointer = ptr.inside ? [ptr.nx, ptr.ny] : [9, 9];
      R.render(scene, cam);
    }

    return {
      frame,
      kick(i) { if (!env.reducedMotion) stations[i].kickT = 0; },
      hit(x, y) {
        let best = null, bd = Infinity;
        stations.forEach((s, i) => {
          if (!s.g.visible) return;
          const p = cam.project([POS[i][0], POS[i][1] + 1.5, POS[i][2]]);
          if (!p.visible) return;
          const edge = cam.project([POS[i][0] + 1.9, POS[i][1] + 1.5, POS[i][2]]);
          const d = Math.hypot(x - p.x, y - p.y);
          if (d < Math.max(56, Math.abs(edge.x - p.x)) && d < bd) { bd = d; best = i; }
        });
        return best;
      },
    };
  }
}
