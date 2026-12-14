/* Kontakt: Nachrichten-Baukasten (nur lokal, nichts wird gesendet oder gespeichert) und Partikel-Funkverbindung. */
import { createRenderer, Scene, Camera, Points, Lines } from '../lib/gl.js';

const X = 2.45; // Abstand der beiden Knoten von der Mitte
const CYAN = [0.34, 0.86, 1], LIME = [0.72, 0.97, 0.36], DIM = [0.2, 0.34, 0.3];
const SIGNAL = ['Noch kein Signal', 'Erstes Signal', 'Verbindung wächst', 'Bereit für LinkedIn'];

/* Zielformen der Partikel je Stufe 0..3 */
function shapes(count) {
  const seed = Array.from({ length: count }, () => [Math.random(), Math.random(), Math.random(), Math.random(), Math.random()]);
  const nodeN = Math.floor(count * 0.17);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  return (level) => {
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const [a, b, c, d, e] = seed[i];
      let p, k, dim = 1;
      if (i < nodeN * 2) {                                   // Knoten „Sie“ und „Alex“
        const side = i < nodeN ? -1 : 1;
        const theta = a * Math.PI * 2, z = b * 2 - 1, q = Math.sqrt(1 - z * z);
        k = side < 0 ? CYAN : LIME;
        dim = side < 0 || level > 0 ? 0.8 : 0.4;
        if (e < 0.22) p = [side * X + Math.cos(theta) * 0.66, Math.sin(theta) * 0.66 * 0.45, Math.sin(theta) * 0.66];
        else {
          const r = (0.4 + level * 0.022) * (c < 0.78 ? 1 : Math.cbrt(d) * 0.65);
          p = [side * X + Math.cos(theta) * q * r, z * r, Math.sin(theta) * q * r];
        }
      } else {
        const u = a, x = -X + 2 * X * u, envl = Math.sin(Math.PI * u);
        const dust = () => [(a * 2 - 1) * 4.2, (b + e - 1) * 1.55, (c - 0.5) * 2];
        k = mix(CYAN, LIME, u);
        if (level === 0 || (level === 1 && d < 0.3)) { p = dust(); k = DIM; dim = d < 0.04 ? 1.8 : 0.6; }
        else if (level === 1) {                              // eine Signalwelle
          p = [x, Math.sin(u * Math.PI * 7) * 0.5 * envl + (b - 0.5) * 0.06, (c - 0.5) * 0.06 + Math.cos(u * Math.PI * 7) * 0.14 * envl];
        } else if (level === 2) {                            // Doppelhelix
          const rung = d < 0.2, uu = rung ? Math.round(u * 24) / 24 : u, s = e < 0.5 ? 0 : 1;
          const at = (phase) => { const w = uu * Math.PI * 6 + phase, r = 0.14 + 0.46 * Math.sin(Math.PI * uu); return [-X + 2 * X * uu, Math.sin(w) * r, Math.cos(w) * r]; };
          if (rung) { p = mix(at(0), at(Math.PI), b); dim = 0.55; }
          else { p = at(s * Math.PI); p[1] += (b - 0.5) * 0.055; p[2] += (c - 0.5) * 0.055; k = s ? LIME : CYAN; }
        } else if (d < 0.66) {                               // zwei verschlungene Ringe
          const s = e < 0.5 ? 0 : 1, t = a * Math.PI * 2, v = b * Math.PI * 2, tube = 0.075 * Math.sqrt(c);
          const r = 0.86 + Math.cos(v) * tube, h = Math.sin(v) * tube;
          p = s ? [0.44 + Math.cos(t) * r, h, Math.sin(t) * r] : [-0.44 + Math.cos(t) * r, Math.sin(t) * r, h];
          k = s ? LIME : CYAN;
        } else if (d < 0.9) {                                // Strahl vom Knoten zum Ring
          const s = e < 0.5 ? -1 : 1, x0 = s * (1.32 + (X - 1.32) * u), w = u * Math.PI * 5 + (b < 0.5 ? 0 : Math.PI);
          p = [x0, Math.sin(w) * 0.13 + (c - 0.5) * 0.03, Math.cos(w) * 0.13];
          k = s < 0 ? CYAN : LIME;
        } else { p = dust(); dim = 0.35; }
      }
      pos.set(p, i * 3);
      col.set([k[0] * dim, k[1] * dim, k[2] * dim], i * 3);
    }
    return { pos, col };
  };
}

function ball(n, radius, tail) {
  const pos = [];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, z = Math.random() * 2 - 1, q = Math.sqrt(1 - z * z), r = Math.cbrt(Math.random()) * radius;
    const back = i < n * 0.45 ? 0 : -Math.random() * tail;
    pos.push(Math.cos(a) * q * r + back, z * r * (back ? 0.4 : 1), Math.sin(a) * q * r * (back ? 0.4 : 1));
  }
  return pos;
}

function circle(seg = 72) {
  const p = [];
  for (let i = 0; i < seg; i++) for (const j of [i, i + 1]) p.push(Math.cos((j / seg) * Math.PI * 2), Math.sin((j / seg) * Math.PI * 2), 0);
  return p;
}

export default function (root, bx) {
  const { env, clamp, damp, loop, pointer, sfx, burst, toast } = bx;
  const calm = env.reducedMotion;
  const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];

  const card = $('.b-contact__card'), bubble = $('.b-contact__bubble'), msg = $('.b-contact__msg'), linkEl = $('.b-contact__link');
  const mini = $('.b-contact__mini'), copyBtn = $('.b-contact__copy'), resetBtn = $('.b-contact__reset'), signal = $('.b-contact__signal');
  const pieces = $$('[data-piece]'), fields = $$('[data-field]'), steps = $$('.b-contact__step'), bars = $$('.b-contact__progress li');
  const placeInput = $('[data-field="place"]');
  const state = { role: '', team: '', problem: '', place: '', remote: '', start: '', salary: '' };

  /* ---------- Nachricht ---------- */
  function compose() {
    const s = state;
    const parts = ['Hallo Alexander,', s.role
      ? `ich habe Ihr Portfolio gesehen und möchte mit Ihnen über ${s.role} sprechen.`
      : 'ich habe Ihr Portfolio gesehen und würde gern mit Ihnen ins Gespräch kommen.'];
    const team = [s.team && `Unser Team: ${s.team}`, s.problem && `Die Herausforderung: ${s.problem}`].filter(Boolean).join('\n');
    const frame = [s.place && `– Standort: ${s.place}`, s.remote && `– Arbeitsmodell: ${s.remote}`, s.start && `– Start: ${s.start}`, s.salary && `– Gehaltsspanne: ${s.salary}`].filter(Boolean).join('\n');
    if (team) parts.push(team);
    if (frame) parts.push(`Zum Rahmen:\n${frame}`);
    parts.push('Haben Sie Zeit für einen ersten Austausch?', 'Viele Grüße');
    return parts.join('\n\n');
  }

  let target = compose(), typing = null, fadeTimer = 0;
  const pre = document.createTextNode(''), mark = document.createElement('mark'), caret = document.createElement('span'), post = document.createTextNode('');
  caret.className = 'b-contact__caret';
  caret.setAttribute('aria-hidden', 'true');
  msg.replaceChildren(pre, mark, caret, post);
  if (calm) pre.data = target;
  else typing = { text: target, n: 0, speed: target.length / 1.5 };

  function finishTyping() {
    if (typing) mark.textContent = typing.text;
    typing = null;
    msg.append(caret); // Schreibmarke ans Ende
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => mark.classList.remove('is-fresh'), 700);
    reveal();
  }
  function reveal() { // neue Stelle in der Blase sichtbar halten
    if (bubble.scrollHeight <= bubble.clientHeight + 2) return;
    const top = mark.offsetTop, bottom = top + mark.offsetHeight;
    if (top < bubble.scrollTop || bottom > bubble.scrollTop + bubble.clientHeight) bubble.scrollTop = Math.max(0, bottom - bubble.clientHeight + 24);
  }
  function setMessage(next, instant = false) {
    if (next === target) return;
    const from = pre.data + mark.textContent + post.data;
    target = next;
    const max = Math.min(from.length, next.length);
    let p = 0, s = 0;
    while (p < max && from[p] === next[p]) p++;
    while (s < max - p && from[from.length - 1 - s] === next[next.length - 1 - s]) s++;
    if (!instant) { // ganze Wörter neu tippen
      while (p > 0 && !/\s/.test(next[p - 1])) p--;
      while (s > 0 && !/\s/.test(next[next.length - s]) && !/\s/.test(next[next.length - s - 1] ?? ' ')) s--;
    }
    const middle = next.slice(p, next.length - s);
    pre.data = next.slice(0, p);
    post.data = next.slice(next.length - s);
    clearTimeout(fadeTimer);
    mark.className = 'is-fresh';
    typing = { text: middle, n: 0, speed: Math.max(60, middle.length / 0.6) };
    mark.textContent = '';
    mark.after(caret);
    if (instant || calm) finishTyping();
  }
  loop(card, (dt) => {
    if (!typing) return;
    typing.n += typing.speed * dt;
    mark.textContent = typing.text.slice(0, Math.floor(typing.n));
    if (typing.n >= typing.text.length) finishTyping();
  });

  /* ---------- Funkverbindung (3D) ---------- */
  let level = 0;
  const R = createRenderer($('.b-contact__gl'));
  let viz = null;
  if (R) {
    const small = env.coarse || innerWidth < 700;
    const shape = shapes(small ? 3200 : 7500);
    const first = shape(0);
    const scene = new Scene();
    const cam = new Camera({ fov: 32, position: [0, 0.9, 5], target: [0, 0, 0] });
    const cloud = new Points({ positions: first.pos, colors: first.col, size: 0.048, opacity: 0.85 });
    Object.assign(cloud, { jitter: 0.012, burst: 0.1, force: 0.14, radius: 0.34 });
    scene.add(cloud);
    const packets = [0, 1, 2].map(() => {
      const p = new Points({ positions: ball(46, 0.055, 0.5), color: '#eaffd0', size: 0.05, opacity: 0.9 });
      p.visible = false; scene.add(p); return p;
    });
    const ringGeo = circle();
    const pings = [0, 1, 2, 3].map((i) => {
      const l = new Lines({ positions: ringGeo, color: i < 2 ? '#63e3ff' : '#c2f970', opacity: 0, additive: true });
      l.position = [i < 2 ? -X : X, 0, 0]; scene.add(l); return l;
    });
    const labels = [$('.b-contact__node--you'), $('.b-contact__node--me')];
    const pt = pointer(linkEl);
    let morph = 1, spin = Math.PI / 4, labelPct = 0;

    viz = {
      morphTo(n) {
        const next = shape(n);
        cloud.morphTo(next.pos, next.col);
        morph = calm ? 1 : 0; cloud.mix = morph; cloud.burst = calm ? 0 : 0.55;
      },
    };
    loop(linkEl, (dt, t) => {
      const cw = linkEl.clientWidth, ch = linkEl.clientHeight;
      if (!cw || !ch) return;
      const halfH = Math.max(3.2 / (cw / ch), 1.12), dist = halfH / Math.tan((16 * Math.PI) / 180);
      cam.position = [0, dist * 0.2, dist];
      morph = clamp(morph + dt / 1.1);
      cloud.mix = morph;
      cloud.burst = damp(cloud.burst, 0.06, 2.5, dt);
      cloud.time = t;
      if (level === 3) { // Ringe so halten, dass beide als Ringe lesbar bleiben
        const rest = Math.round((spin - Math.PI / 4) / Math.PI) * Math.PI + Math.PI / 4;
        spin = damp(spin, rest + (calm ? 0 : Math.sin(t * 0.8) * 0.3), 2.4, dt);
      } else if (!calm) spin += dt * (0.22 + level * 0.2);
      cloud.rotation = [spin, 0, 0];
      cloud.pointer = pt.inside ? [pt.nx, pt.ny] : [9, 9];
      packets.forEach((p, i) => {
        p.visible = !calm && i < level;
        if (!p.visible) return;
        const u = (t * 0.42 + i / Math.max(1, level)) % 1;
        p.position = [-X + 2 * X * u, Math.sin(u * Math.PI) * [0.04, 0.2, -0.2][i], 0.1];
        p.opacity = Math.min(1, Math.sin(u * Math.PI) * 2.2);
      });
      pings.forEach((l, i) => {
        const me = i >= 2, on = !me || level > 0, u = (t * 0.55 + (i % 2) * 0.5 + (me ? 0.28 : 0)) % 1;
        const s = 0.45 + u * (level ? 0.62 : 0.9);
        l.scale = [s, s, s];
        l.opacity = on && !calm ? (1 - u) * 0.55 : 0;
      });
      R.render(scene, cam);
      const pct = cam.project([X, 0, 0]).x / cw * 100;
      if (Math.abs(pct - labelPct) > 0.3) {
        labelPct = pct;
        labels[0].style.left = `${(100 - pct).toFixed(1)}%`;
        labels[1].style.left = `${pct.toFixed(1)}%`;
      }
    });
  } else linkEl.classList.add('is-flat');

  /* ---------- Zustand anzeigen ---------- */
  function update() {
    for (const piece of pieces) piece.setAttribute('aria-pressed', String(state[piece.dataset.piece] === piece.dataset.value));
    for (const input of fields) input.closest('.b-contact__field')?.classList.toggle('is-filled', !!input.value.trim());
    const done = [!!state.role, !!(state.team || state.problem), !!(state.place || state.remote || state.start || state.salary)];
    const next = done.filter(Boolean).length;
    done.forEach((d, i) => { bars[i].classList.toggle('is-done', d); steps[i].classList.toggle('is-done', d); });
    $('.b-contact__count').textContent = $('.b-contact__minicount').textContent = `${next}/3`;
    card.classList.toggle('is-complete', next === 3);
    mini.dataset.level = linkEl.dataset.level = String(next);
    signal.textContent = SIGNAL[next];
    resetBtn.hidden = !Object.values(state).some(Boolean);
    if (next !== level) {
      const up = next > level;
      level = next;
      viz?.morphTo(level);
      if (up && level === 3) {
        sfx('success');
        const r = linkEl.getBoundingClientRect();
        if (r.bottom > 0 && r.top < innerHeight) burst(r.left + r.width / 2, r.top + r.height / 2, { count: 34, power: 1.1 });
      }
    }
  }

  /* Kleiner Funke fliegt vom Baustein in die Nachricht */
  function fly(source, text) {
    if (calm) return;
    const from = source.getBoundingClientRect(), bubbleRect = bubble.getBoundingClientRect();
    const onScreen = bubbleRect.top < innerHeight - 60 && bubbleRect.bottom > 80;
    const to = onScreen || !mini.offsetParent ? bubbleRect : mini.getBoundingClientRect();
    const el = document.createElement('span');
    el.className = 'b-contact__flyer';
    el.setAttribute('aria-hidden', 'true');
    el.textContent = text;
    el.style.background = source.style.getPropertyValue('--c') || 'var(--amber)';
    root.append(el);
    const sx = from.left + from.width / 2, sy = from.top + from.height / 2;
    const tx = to.left + to.width / 2, ty = to.top + Math.min(to.height / 2, 110);
    const at = (x, y, s) => `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s})`;
    const anim = el.animate([
      { transform: at(sx, sy, 1.1), opacity: 1 },
      { transform: at((sx + tx) / 2, Math.min(sy, ty) - 70, 1), opacity: 1, offset: 0.5 },
      { transform: at(tx, ty, 0.45), opacity: 0 },
    ], { duration: 620, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'forwards' });
    anim.onfinish = () => {
      el.remove();
      card.animate([{ transform: 'none' }, { transform: 'perspective(900px) rotateX(4deg) translateY(4px)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
    };
  }

  let touched = false;
  function apply(key, value, source) {
    touched = true;
    state[key] = value;
    if (key === 'place') placeInput.value = '';
    setMessage(compose());
    update();
    sfx(value ? 'pop' : 'tick');
    if (value && source) fly(source, source.querySelector('strong')?.textContent || source.textContent.trim());
  }

  /* ---------- Antippen und Ziehen ---------- */
  let held = null, swallow = false;
  root.addEventListener('click', (e) => {
    const piece = e.target.closest('[data-piece]');
    if (!piece || swallow) return;
    const { piece: key, value } = piece.dataset;
    const on = state[key] !== value;
    apply(key, on ? value : '', on ? piece : null);
  });
  root.addEventListener('pointerdown', (e) => {
    const piece = e.target.closest('[data-piece]');
    if (!piece || e.button !== 0) return;
    held = { piece, id: e.pointerId, x: e.clientX, y: e.clientY, ghost: null, over: false };
  });
  root.addEventListener('pointermove', (e) => {
    if (!held || e.pointerId !== held.id) return;
    if (!held.ghost) {
      if (Math.hypot(e.clientX - held.x, e.clientY - held.y) < 9) return;
      const r = held.piece.getBoundingClientRect(), ghost = held.piece.cloneNode(true);
      ghost.classList.add('b-contact__ghost');
      ghost.removeAttribute('data-piece');
      ghost.setAttribute('aria-hidden', 'true');
      ghost.tabIndex = -1;
      Object.assign(ghost.style, { width: `${r.width}px`, height: `${r.height}px` });
      Object.assign(held, { ghost, ox: held.x - r.left, oy: held.y - r.top, lx: e.clientX });
      root.append(ghost);
      held.piece.classList.add('is-source');
      root.classList.add('is-dragging');
      held.piece.setPointerCapture(e.pointerId);
    }
    held.ghost.style.translate = `${e.clientX - held.ox}px ${e.clientY - held.oy}px`;
    held.ghost.style.rotate = `${clamp((e.clientX - held.lx) * 0.6, -8, 8).toFixed(1)}deg`;
    held.lx = e.clientX;
    held.over = !!document.elementFromPoint(e.clientX, e.clientY)?.closest('.b-contact__card, .b-contact__link, .b-contact__mini');
    root.classList.toggle('is-over', held.over);
  });
  const letGo = (e) => {
    if (!held || e.pointerId !== held.id) return;
    const { piece, ghost, over } = held;
    held = null;
    if (!ghost) return;
    swallow = true;
    setTimeout(() => { swallow = false; }, 0);
    piece.classList.remove('is-source');
    root.classList.remove('is-dragging', 'is-over');
    if (over && e.type === 'pointerup') {
      ghost.remove();
      apply(piece.dataset.piece, piece.dataset.value, null);
      burst(e.clientX, e.clientY, { count: 20, power: 0.8 });
    } else { // zurückschnappen
      const r = piece.getBoundingClientRect();
      ghost.animate([{ translate: ghost.style.translate }, { translate: `${r.left}px ${r.top}px` }], { duration: calm ? 0 : 260, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' })
        .onfinish = () => ghost.remove();
    }
  };
  addEventListener('pointerup', letGo);
  addEventListener('pointercancel', letGo);
  for (const piece of pieces) piece.addEventListener('dragstart', (e) => e.preventDefault());

  /* ---------- Eingaben ---------- */
  for (const input of fields) {
    input.addEventListener('input', () => {
      touched = true;
      state[input.dataset.field] = input.value.replace(/\s+/g, ' ').trim();
      setMessage(compose(), true);
      update();
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
    if (input.value) state[input.dataset.field] = input.value.trim(); // vom Browser wiederhergestellt
  }

  resetBtn.addEventListener('click', () => {
    for (const key of Object.keys(state)) state[key] = '';
    for (const input of fields) input.value = '';
    setMessage(compose());
    update();
    sfx('whoosh');
  });

  /* ---------- Kopieren ---------- */
  function legacyCopy(text) {
    const area = document.createElement('textarea');
    area.value = text;
    area.readOnly = true;
    area.style.cssText = 'position:fixed;left:0;top:0;opacity:0;pointer-events:none';
    document.body.append(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* nicht erlaubt */ }
    area.remove();
    return ok;
  }
  let labelTimer = 0;
  copyBtn.addEventListener('click', async () => {
    if (typing) finishTyping();
    let ok = false;
    try { await navigator.clipboard.writeText(target); ok = true; } catch { ok = legacyCopy(target); }
    if (ok) {
      copyBtn.textContent = 'Kopiert';
      sfx('success', 0.6);
      toast('Kopiert. Jetzt bei LinkedIn einfügen.');
      clearTimeout(labelTimer);
      labelTimer = setTimeout(() => { copyBtn.textContent = 'Kopieren'; }, 2400);
      copyBtn.focus({ preventScroll: true });
    } else {
      const range = document.createRange();
      range.selectNodeContents(msg);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      toast('Text ist markiert – bitte manuell kopieren.');
    }
  });

  $('.b-contact__jump').addEventListener('click', () => card.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }));
  for (const d of $$('details')) d.addEventListener('toggle', () => sfx('tick'));

  /* Leise Einladung: die Rollen hüpfen, bis jemand etwas antippt */
  const roleTiles = $$('.b-contact__role');
  let wait = 0, next = 0;
  loop($('.b-contact__roles'), (dt) => {
    if (calm || touched || (wait += dt) < 2.6) return;
    wait = 1.6;
    roleTiles[next++ % roleTiles.length].animate([{ transform: 'none' }, { transform: 'translateY(-7px) rotate(-.8deg)' }, { transform: 'translateY(2px)' }, { transform: 'none' }], { duration: 520, easing: 'ease-out' });
  });

  update();
  setMessage(compose(), true);
}
