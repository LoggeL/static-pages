/* Abschluss-Band: Ringglocke (WebGL) zum Anschlagen, Schallwellen und reagierende Laufschrift. */
import { createRenderer, Scene, Camera, Mesh, Group, material, lathe, cylinder, torus, sphere, transform } from '../lib/gl.js';

const DEG = Math.PI / 180;
const REST = 108 * DEG, HIT = 146 * DEG; // Armwinkel des Hammers
const PIVOT = 2.4;                       // Aufhängung über der Glockenmitte

function buildScene() {
  const scene = new Scene({
    sky: '#fdffe6', ground: '#73510f', sun: { dir: [0.3, 0.7, 0.65], color: '#fff3d4' },
    lights: [{ position: [-3, 0.6, 2.4], color: '#ffffff', range: 8 }, { position: [2.6, -2.2, 2], color: '#ffae3c', range: 7 }],
  });
  const face = (g, z = 0) => transform(g, { rotation: [Math.PI / 2, 0, 0], position: [0, 0, z] });
  const brass = material({ color: '#ffc043', metal: 0.9, spec: 1, shine: 80, rim: 0.3, rimColor: '#fff4c2' });
  const brassDark = material({ color: '#a86f12', metal: 0.8, spec: 0.6, shine: 50, rim: 0.1 });
  const brassLight = material({ color: '#ffe08c', metal: 0.85, spec: 1.1, shine: 100, rim: 0.3, rimColor: '#ffffff' });
  const iron = material({ color: '#27332e', metal: 0.55, spec: 0.7, shine: 40, rim: 0.35, rimColor: '#c2f970' });
  const steel = material({ color: '#5d6b64', metal: 0.85, spec: 0.9, shine: 70, rim: 0.2, rimColor: '#ffffff' });
  const red = material({ color: '#ff4735', metal: 0.15, spec: 0.55, shine: 45, rim: 0.3, rimColor: '#ffb0a6' });

  const pivot = new Group(), bell = new Group();
  pivot.position = [0, PIVOT, 0];
  bell.position = [0, -PIVOT, 0];
  pivot.add(bell);
  scene.add(pivot);

  bell.add(new Mesh(face(lathe([[0, -0.24], [1.2, -0.24], [1.2, -0.24], [1.27, -0.18], [1.27, -0.08], [1.2, -0.03], [1.2, -0.03], [0, -0.03]], 72)), iron));
  const rim = new Mesh(torus(1.15, 0.035, 96, 10), brassDark); rim.position = [0, 0, -0.02];
  bell.add(rim);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const bolt = new Mesh(sphere(0.042, 14, 10), brassLight);
    bolt.position = [Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0.015];
    bell.add(bolt);
  }

  const dome = new Group();
  dome.add(new Mesh(face(lathe([[0.99, -0.02], [1.035, 0], [1.035, 0.05], [0.985, 0.08], [0.93, 0.08], [0.93, 0.08], [0.9, 0.11], [0.84, 0.19], [0.72, 0.3], [0.55, 0.39], [0.37, 0.445], [0.23, 0.465], [0.23, 0.465], [0.205, 0.48], [0.205, 0.515], [0.175, 0.555], [0.095, 0.585], [0, 0.592]], 80)), brass));
  for (const [r, z] of [[0.78, 0.253], [0.73, 0.296], [0.44, 0.428]]) {
    const groove = new Mesh(torus(r, 0.011, 80, 6), brassDark); groove.position = [0, 0, z]; dome.add(groove);
  }
  const boss = new Mesh(sphere(0.135, 28, 18), brassLight); boss.position = [0, 0, 0.56];
  dome.add(boss);
  bell.add(dome);

  const loopRing = new Mesh(torus(0.13, 0.045, 28, 10), steel); loopRing.position = [0, 1.33, -0.13];
  bell.add(loopRing);
  const linkGeo = torus(0.085, 0.028, 22, 8);
  for (let i = 0; i < 15; i++) {
    const link = new Mesh(linkGeo, steel);
    link.position = [0, 1.49 + i * 0.155, -0.13];
    link.rotation = [0, i % 2 ? 1.25 : 0.1, 0];
    link.scale = [0.85, 1.25, 1];
    bell.add(link);
  }

  const hammer = new Group();
  hammer.position = [1.75, -1.2, 0.3];
  const handle = new Mesh(cylinder(0.035, 0.052, 0.95, 20), steel); handle.position = [0, 0.475, 0];
  const head = new Group(); head.position = [0, 0.95, 0]; head.rotation = [0, 0, Math.PI / 2];
  head.add(new Mesh(cylinder(0.155, 0.155, 0.34, 32), red));
  for (const y of [-0.185, 0.185]) { const cap = new Mesh(cylinder(0.168, 0.168, 0.05, 32), brassLight); cap.position = [0, y, 0]; head.add(cap); }
  const joint = new Mesh(sphere(0.1, 20, 14), iron);
  hammer.add(handle, head, joint);
  scene.add(hammer);

  return { scene, pivot, bell, dome, hammer };
}

export default function (root, bx) {
  const { env, clamp, damp, loop, fit, sfx, burst, shake } = bx;
  const calm = env.reducedMotion;
  const $ = (s) => root.querySelector(s);
  const strikeBtn = $('.b-cta__strike'), glCanvas = $('.b-cta__gl'), waveCanvas = $('.b-cta__waves'), fallback = $('.b-cta__fallback');
  const main = $('.b-cta__main'), cta = $('.b-cta__btn'), title = $('.b-cta__title'), marquee = $('.b-cta__marquee'), list = $('.b-cta__track'), hint = $('.b-cta__hint');

  /* ---------- Überschrift und Laufschrift in Einzelteile ---------- */
  const span = (cls, text) => { const s = document.createElement('span'); if (cls) s.className = cls; if (text) s.textContent = text; return s; };
  const text = title.textContent.trim().replace(/\s+/g, ' ');
  title.setAttribute('aria-label', text);
  const words = text.split(' ').map((w) => { const s = span('b-cta__word', w); s.setAttribute('aria-hidden', 'true'); return { el: s, x: 0, y: 0 }; });
  title.replaceChildren(...words.flatMap((w, i) => (i ? [' ', w.el] : [w.el])));

  const roles = [...list.children].map((li) => li.textContent.trim());
  const run = span('b-cta__run'), letters = [];
  run.setAttribute('aria-hidden', 'true');
  for (let copy = 0; copy < 2; copy++) for (const role of roles) {
    const item = span('b-cta__item');
    for (const ch of role) {
      const s = span('', ch === ' ' ? ' ' : ch);
      item.append(s); letters.push({ el: s, x: 0, lifted: false });
    }
    run.append(item);
  }
  marquee.append(run);
  list.classList.add('sr-only');

  /* ---------- Glocke ---------- */
  const R = createRenderer(glCanvas);
  const G = R ? buildScene() : null;
  const cam = new Camera({ fov: 30, position: [0, 0.45, 7.4], target: [0, 0.45, 0] });
  if (R) root.classList.add('has-gl');

  const wave = fit(waveCanvas);
  let loopW = 0, bandY = 0, box = { x: 0, y: 0, w: 0, h: 0 }, origin = { x: 0, y: 0 }, waves = [], dirtyText = false;

  function measure() {
    const r = root.getBoundingClientRect();
    if (!r.width) return;
    for (const w of words) {
      w.el.style.transform = '';
      const b = w.el.getBoundingClientRect();
      w.x = b.left - r.left + b.width / 2; w.y = b.top - r.top + b.height / 2;
    }
    loopW = run.children[roles.length].offsetLeft - run.children[0].offsetLeft;
    for (const l of letters) l.x = l.el.offsetLeft + l.el.offsetWidth / 2;
    bandY = marquee.offsetTop + marquee.offsetHeight / 2;
    const b = (R ? glCanvas : fallback).getBoundingClientRect();
    box = { x: b.left - r.left, y: b.top - r.top, w: b.width, h: b.height };
    origin = { x: box.x + box.w / 2, y: box.y + box.h * 0.6 };
    waveDrawn = false;
  }
  let waveDrawn = false;
  new ResizeObserver(measure).observe(root);
  document.fonts?.ready.then(measure);

  /* ---------- Zustand ---------- */
  let th = 0, om = 0, yaw = 0, yawV = 0, vib = 0;          // Pendel, Drehwackeln, Vibration
  let arm = REST, armV = 0, swingT = -1, swingFrom = REST, swingS = 1, swingSilent = false;
  let press = null, ringAtZero = 0, idle = 0, touched = false;
  let mx = 0, boost = 0, dir = 1, band = null;

  function ring(strength, silent = false) {
    const s = clamp(strength, 0.25, 1.5);
    vib = s; om -= 1.15 * s * (calm ? 0.2 : 1); yawV += 2.2 * s * (calm ? 0 : 1);
    if (!calm) {
      waves.push({ t: 0, s }, { t: -0.11, s: s * 0.7 }, { t: -0.24, s: s * 0.45 });
      if (waves.length > 12) waves.splice(0, waves.length - 12);
      boost += 1000 * s * (silent ? 0.5 : 1);
    }
    cta.animate([{ boxShadow: `0 0 0 0 rgb(10 16 14 / ${silent ? 0.25 : 0.6})` }, { boxShadow: '0 0 0 28px rgb(10 16 14 / 0)' }], { duration: 900, easing: 'ease-out' });
    if (!R && !calm) fallback.animate([{ rotate: '0deg' }, { rotate: `${-9 * s}deg` }, { rotate: `${7 * s}deg` }, { rotate: `${-4 * s}deg` }, { rotate: '0deg' }], { duration: 1100, easing: 'ease-out' });
    if (silent) return;
    sfx('bell', s);
    const rect = glCanvas.getBoundingClientRect();
    const p = R ? cam.project([0.83, -0.58, 0.4]) : { x: rect.width / 2, y: rect.height / 2 };
    burst(rect.left + p.x, rect.top + p.y, { color: '#0a100e', count: Math.round(8 + 14 * s), power: 0.45 + s * 0.35 });
    if (s > 1.1) shake(main, 7);
  }

  function strike(s, silent = false) {
    if (calm || !R) return ring(s, silent);
    swingT = 0; swingFrom = arm; swingS = s; swingSilent = silent;
  }
  const user = () => { touched = true; idle = 0; };

  /* ---------- Bedienung Glocke: tippen, halten, ziehen ---------- */
  strikeBtn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    user();
    press = { id: e.pointerId, x: e.clientX, t: performance.now(), drag: false, th0: th, last: performance.now() };
    strikeBtn.setPointerCapture(e.pointerId);
    if (!calm) { vib = Math.max(vib, 0.08); arm -= 6 * DEG; }
  });
  strikeBtn.addEventListener('pointermove', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const dx = e.clientX - press.x;
    if (!press.drag && Math.abs(dx) > 10) { press.drag = true; hint.textContent = 'Loslassen'; }
    if (!press.drag) return;
    const next = clamp(press.th0 + dx / 440, -0.36, 0.36), now = performance.now();
    om = clamp((next - th) / Math.max(0.008, (now - press.last) / 1000), -4, 4);
    th = next; press.last = now;
  });
  const release = (e, cancelled) => {
    if (!press || e.pointerId !== press.id) return;
    hint.textContent = 'Antippen · Halten · Ziehen';
    if (press.drag) ringAtZero = clamp(Math.abs(th) * 4.2, 0.35, 1.5);
    else if (!cancelled) strike(0.75 + clamp((performance.now() - press.t - 120) / 700) * 0.75);
    press = null; idle = 0;
  };
  strikeBtn.addEventListener('pointerup', (e) => release(e, false));
  strikeBtn.addEventListener('pointercancel', (e) => release(e, true));
  strikeBtn.addEventListener('click', (e) => { if (e.detail === 0) { user(); strike(1); } }); // Tastatur
  strikeBtn.addEventListener('contextmenu', (e) => e.preventDefault());

  /* ---------- Laufschrift ziehen ---------- */
  marquee.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    band = { id: e.pointerId, x: e.clientX, last: performance.now(), v: 0 };
    marquee.setPointerCapture(e.pointerId);
    boost = 0;
  });
  marquee.addEventListener('pointermove', (e) => {
    if (!band || e.pointerId !== band.id) return;
    const dx = e.clientX - band.x, now = performance.now();
    mx += dx; band.v = dx / Math.max(0.008, (now - band.last) / 1000);
    band.x = e.clientX; band.last = now;
  });
  const drop = (e) => {
    if (!band || e.pointerId !== band.id) return;
    if (Math.abs(band.v) > 40) { dir = band.v > 0 ? -1 : 1; boost = Math.min(Math.abs(band.v), 2600); }
    band = null;
  };
  marquee.addEventListener('pointerup', drop);
  marquee.addEventListener('pointercancel', drop);

  /* ---------- Schallwellen ---------- */
  function drawWaves(dt) {
    if (!waves.length && waveDrawn) return;
    const { ctx, w, h } = wave;
    if (!w) return;
    ctx.clearRect(0, 0, w, h);
    const base = Math.min(box.w, box.h) * 0.29;
    ctx.lineWidth = 1.5;
    for (let i = 1; i <= 3; i++) {
      ctx.strokeStyle = `rgba(10,16,14,${0.11 - i * 0.025})`;
      ctx.beginPath(); ctx.arc(origin.x, origin.y, base + i * base * 0.55, 0, Math.PI * 2); ctx.stroke();
    }
    const max = Math.hypot(Math.max(origin.x, w - origin.x), Math.max(origin.y, h - origin.y));
    for (const q of waves) {
      q.t += dt;
      q.r = 0;
      if (q.t < 0) continue;
      q.r = base + q.t * 820 + q.t * q.t * 90;
      const p = clamp(q.r / max);
      q.a = Math.pow(1 - p, 1.3) * q.s;
      const lw = (16 * (1 - p) + 2) * q.s, amp = 8 * q.s * (1 - p) * (1 - p);
      for (const [offset, style, width] of [[0, `rgba(10,16,14,${clamp(q.a * 0.55, 0, 0.6)})`, lw], [-lw, `rgba(255,255,255,${clamp(q.a * 0.9, 0, 0.8)})`, lw * 0.55]]) {
        ctx.strokeStyle = style; ctx.lineWidth = width;
        ctx.beginPath();
        for (let i = 0; i <= 220; i++) {
          const a = (i / 220) * Math.PI * 2, rr = Math.max(1, q.r + offset + Math.sin((i / 220) * Math.PI * 56 + q.t * 26) * amp);
          const x = origin.x + Math.cos(a) * rr, y = origin.y + Math.sin(a) * rr;
          if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
      if (q.r > max + 60) q.dead = true;
    }
    waves = waves.filter((q) => !q.dead);
    waveDrawn = true;
  }
  const bump = (x, y) => {
    let v = 0;
    for (const q of waves) {
      if (!q.r) continue;
      const d = Math.hypot(x - origin.x, y - origin.y) - q.r;
      if (d > -220 && d < 220) v += Math.exp(-(d * d) / 5200) * q.a;
    }
    return Math.min(v, 1.4);
  };

  /* ---------- Schleife ---------- */
  loop(root, (dt, t) => {
    if (!loopW) measure();
    idle += dt;
    if (!calm && !press && idle > (touched ? 14 : 2.2)) { strike(0.55, true); idle = touched ? 7 : -4.5; }

    if (!press?.drag) {
      const before = th;
      om += (-13 * Math.sin(th) - 1.05 * om + (calm ? 0 : Math.sin(t * 2.3) * 0.11)) * dt;
      th += om * dt;
      if (ringAtZero && (before === 0 || Math.sign(before) !== Math.sign(th))) { ring(ringAtZero); ringAtZero = 0; }
    }
    yawV += (-46 * yaw - 3.6 * yawV) * dt; yaw += yawV * dt;
    vib = damp(vib, 0, 2.6, dt);

    if (swingT >= 0) {
      swingT += dt;
      const k = clamp(swingT / 0.085);
      arm = swingFrom + (HIT - swingFrom) * k * k;
      if (k >= 1) { swingT = -1; armV = -7 * swingS; ring(swingS, swingSilent); }
    } else {
      const charge = press && !press.drag ? clamp((performance.now() - press.t - 120) / 700) : 0;
      armV += ((REST - charge * 34 * DEG - arm) * 150 - armV * 15) * dt;
      arm += armV * dt;
      if (charge > 0 && !calm) vib = Math.max(vib, charge * 0.12);
    }

    if (R && glCanvas.clientWidth) {
      const halfH = Math.max(1.98, 1.86 / (glCanvas.clientWidth / glCanvas.clientHeight));
      const y = 2.43 - halfH, z = halfH / Math.tan(15 * DEG);
      cam.position = [0, y, z]; cam.target = [0, y, 0];
      const shiver = vib * Math.sin(t * 64) * (calm ? 0 : 0.028);
      G.pivot.rotation = [0, 0, th];
      G.bell.rotation = [0, yaw * 0.3 + Math.sin(t * 0.7) * (calm ? 0 : 0.09), 0];
      G.dome.scale = [1 + shiver, 1 - shiver, 1];
      G.hammer.rotation = [0, 0, arm - Math.PI / 2];
      R.render(G.scene, cam);
      const c = cam.project([Math.sin(th) * PIVOT, PIVOT - Math.cos(th) * PIVOT, 0]);
      origin.x = box.x + c.x; origin.y = box.y + c.y;
    }

    const active = waves.length > 0;
    drawWaves(dt);

    if (loopW) {
      boost = damp(boost, 0, 2.1, dt);
      if (!band) mx -= dir * ((calm ? 0 : 58) + boost) * dt;
      mx %= loopW; if (mx > 0) mx -= loopW;
      const skew = calm ? 0 : clamp(boost * dir * 0.009, -12, 12);
      run.style.transform = `translate3d(${mx.toFixed(1)}px,0,0) skewX(${skew.toFixed(2)}deg)`;
    }

    if (active || dirtyText) {
      for (const w of words) {
        const v = bump(w.x, w.y);
        w.el.style.transform = v > 0.01 ? `translateY(${(-v * 11).toFixed(1)}px) rotate(${(v * (w.x < origin.x ? -1.4 : 1.4)).toFixed(2)}deg)` : '';
      }
      for (const l of letters) {
        const x = l.x + mx;
        const v = x > -100 && x < wave.w + 100 ? bump(x, bandY) : 0;
        if (v > 0.01) { l.el.style.transform = `translateY(${(-v * 30).toFixed(1)}px) scaleY(${(1 + v * 0.2).toFixed(3)})`; l.lifted = true; }
        else if (l.lifted) { l.el.style.transform = ''; l.lifted = false; }
      }
      dirtyText = active;
    }
  });
}
