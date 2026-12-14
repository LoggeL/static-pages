/* Ringteaser: Fight-Poster (Tilt + Lichtkegel) und schwerer Sandsack als Doppelpendel in 3D. */
import {
  createRenderer, Scene, Camera, Mesh, Group, material, texture, textTexture,
  lathe, tube, plane, torus, cylinder, transform, merge, raycast, M,
} from '../lib/gl.js';

export default function (root, bx) {
  poster(root, bx);
  bag(root, bx);
}

/* ---------- Poster ---------- */
function poster(root, { env, clamp, damp, loop }) {
  const area = root.querySelector('.b-ringteaser__poster');
  const aim = { x: 0.52, y: 0.3, rx: 0, ry: 0 };
  const cur = { ...aim };
  let lastInput = -1e9;

  const point = (e) => {
    const r = area.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    const over = x >= 0 && x <= 1 && y >= 0 && y <= 1;
    aim.x = clamp(x, 0.04, 0.96); aim.y = clamp(y, 0.06, 0.94);
    const k = env.reducedMotion ? 0 : over ? 1 : 0.35;
    aim.ry = clamp(x - 0.5, -0.7, 0.7) * 13 * k;
    aim.rx = -clamp(y - 0.5, -0.7, 0.7) * 9 * k;
    lastInput = performance.now();
  };
  root.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' && !area.contains(e.target)) return;
    point(e);
  });
  area.addEventListener('pointerdown', point);

  loop(area, (dt, t) => {
    if (performance.now() - lastInput > 2600) {
      if (env.reducedMotion) Object.assign(aim, { x: 0.52, y: 0.3, rx: 0, ry: 0 });
      else {
        aim.x = 0.5 + 0.27 * Math.sin(t * 0.55);
        aim.y = 0.38 + 0.2 * Math.sin(t * 0.81 + 1);
        aim.ry = 4.2 * Math.sin(t * 0.55);
        aim.rx = -1.8 * Math.sin(t * 0.81 + 1);
      }
    }
    for (const key of ['x', 'y', 'rx', 'ry']) cur[key] = damp(cur[key], aim[key], 7, dt);
    const s = area.style;
    s.setProperty('--mx', `${(cur.x * 100).toFixed(2)}%`);
    s.setProperty('--my', `${(cur.y * 100).toFixed(2)}%`);
    s.setProperty('--rx', `${cur.rx.toFixed(2)}deg`);
    s.setProperty('--ry', `${cur.ry.toFixed(2)}deg`);
    // Lampe sitzt mittig über dem Poster; 180° = senkrecht nach unten
    const beam = 180 - Math.atan2((cur.x - 0.5) * 0.707, cur.y + 0.12) * (180 / Math.PI);
    s.setProperty('--beam', `${beam.toFixed(2)}deg`);
  });
}

/* ---------- Sandsack ---------- */
const ANCHOR = 2.68, L1 = 0.75, L2 = 1.1, DROP = 2.0, G = 15;
const radiusAt = (y) => 0.415 + Math.sin(Math.min(1, Math.max(0, (y - 0.16) / 1.38)) * Math.PI) * 0.018;

function profile() {
  const p = [[0, 0], [0.2, 0.006], [0.31, 0.028], [0.385, 0.08]];
  for (let i = 0; i <= 24; i++) { const y = 0.16 + (i / 24) * 1.38; p.push([radiusAt(y), y]); }
  p.push([0.385, 1.62], [0.31, 1.672], [0.2, 1.694], [0, 1.7]);
  return p;
}
const band = (y0, y1, off, rows = 4) => Array.from({ length: rows + 1 }, (_, i) => {
  const y = y0 + ((y1 - y0) * i) / rows;
  return [radiusAt(y) + off, y];
});
function disc(inner, outer) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner); g.addColorStop(0.45, inner.replace(/[\d.]+\)$/, '0.45)')); g.addColorStop(1, outer);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return texture(c);
}

function buildScene() {
  const scene = new Scene({
    sky: '#8a6f6c', ground: '#180b0a', sun: { dir: [0.3, 0.55, 0.78], color: '#e9d2c8' },
    lights: [
      { position: [-1.9, 1.5, -0.5], color: '#ff3a28', range: 5.5, intensity: 1.9 },
      { position: [2.0, 0.8, -0.7], color: '#4a78ff', range: 5, intensity: 1.3 },
      { position: [0.3, 3.2, 1.3], color: '#ffd4bc', range: 4.6, intensity: 0.9 },
      { position: [0, 1, 1.4], color: '#ffb27a', range: 3, intensity: 0 },
    ],
    fog: { color: '#160a0a', near: 6.2, far: 11 },
  });

  const chrome = material({ color: '#d4d8df', metal: 0.9, shine: 90, spec: 1, rim: 0.2, rimColor: '#ff8a70' });
  const leather = material({ color: '#b51f17', spec: 0.5, shine: 24, rim: 0.6, rimColor: '#ff7a58' });
  const black = material({ color: '#1b1516', spec: 0.6, shine: 36, rim: 0.45, rimColor: '#ff6a55' });
  const gold = material({ color: '#f2c45c', metal: 0.7, shine: 60, spec: 0.9, rim: 0.2, rimColor: '#ffd9a0' });

  /* Decke: Traverse wie über dem Ring + Aufhängeplatte */
  const chords = [ANCHOR + 0.1, ANCHOR + 0.34].map((y) => tube([[-4, y, 0], [0, y, 0], [4, y, 0]], 0.028, 8));
  const braces = Array.from({ length: 32 }, (_, i) => {
    const x = -4 + i * 0.25, up = i % 2;
    return tube([[x, ANCHOR + (up ? 0.34 : 0.1), 0], [x + 0.25, ANCHOR + (up ? 0.1 : 0.34), 0]], 0.014, 6);
  });
  const truss = new Mesh(merge([...chords, ...braces]), material({ color: '#8b8f96', metal: 0.75, shine: 50, spec: 0.7, rim: 0.3, rimColor: '#ff5141' }));
  const plate = new Mesh(cylinder(0.11, 0.11, 0.08, 24), chrome);
  plate.position = [0, ANCHOR + 0.045, 0];
  scene.add(truss, plate);

  /* Pendel: Aufhängung -> Kette -> Wirbel -> Sack */
  const swing1 = new Group(), swing2 = new Group(), twist = new Group(), body = new Group();
  swing1.position = [0, ANCHOR, 0];
  swing2.position = [0, -L1, 0];
  body.position = [0, -DROP, 0];
  swing1.add(swing2); swing2.add(twist); twist.add(body); scene.add(swing1);

  const oval = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2, s = Math.sin(a);
    return [Math.cos(a) * 0.036, s * 0.036 + Math.sign(Math.round(s * 1000)) * 0.028, 0];
  });
  const link = tube(oval, 0.0135, 8, { closed: true });
  const links = Math.round(L1 / 0.095);
  for (let i = 0; i < links; i++) {
    const m = new Mesh(link, chrome);
    m.position = [0, -(i + 0.5) * (L1 / links), 0];
    m.rotation = [0, i % 2 ? Math.PI / 2 : 0, 0];
    swing1.add(m);
  }
  const swivel = new Mesh(torus(0.058, 0.02, 24, 10), chrome);
  swing2.add(swivel);

  const straps = [];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
    straps.push(tube([[c * 0.34, 1.655, s * 0.34], [c * 0.2, 1.8, s * 0.2], [c * 0.02, 1.98, s * 0.02]], 0.022, 8));
  }
  body.add(new Mesh(merge(straps), black));
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const ring = new Mesh(torus(0.035, 0.012, 16, 8), chrome);
    ring.position = [Math.cos(a) * 0.335, 1.665, Math.sin(a) * 0.335];
    ring.rotation = [0, -a, 0];
    body.add(ring);
  }

  /* Alles, was eindellen kann */
  const soft = [];
  const skin = (g, mat) => {
    soft.push({ g, p: g.positions.slice(), n: g.normals.slice() });
    body.add(new Mesh(g, mat));
  };
  const prof = profile();
  skin(lathe(prof, 56), leather);
  skin(lathe(band(0.17, 0.37, 0.007), 56), black);
  skin(lathe(band(1.33, 1.53, 0.007), 56), black);
  skin(lathe(band(0.385, 0.415, 0.008, 1), 56), gold);
  skin(lathe(band(1.285, 1.315, 0.008, 1), 56), gold);

  const label = (text, y, h, arc, col, width) => {
    const tt = textTexture(text, { color: col, width, size: 96, pad: 18 });
    const g = transform(lathe(band(y, y + h, 0.009, 4), 30, arc), { rotation: [0, Math.PI * 1.5 - arc / 2, 0] });
    skin(g, material({ map: tt.tex, spec: 0.25, rim: 0, emissive: '#2a2220' }));
  };
  label('BOXINGENIEUR', 0.9, 0.165, 1.95, '#ffffff', 800);
  label('K1', 0.53, 0.32, 0.93, '#ffd788', 192);

  /* Boden: Lichtfleck + Schatten */
  const floor = (tex, size, y, extra) => {
    const m = new Mesh(plane(size, size), material({ map: tex, unlit: true, depthWrite: false, ...extra }));
    m.rotation = [-Math.PI / 2, 0, 0];
    m.position = [0, y, 0];
    scene.add(m);
    return m;
  };
  floor(disc('rgba(255,70,45,0.55)', 'rgba(255,40,20,0)'), 3.4, -0.4, { additive: true });
  const shadow = floor(disc('rgba(0,0,0,0.92)', 'rgba(0,0,0,0)'), 1.5, -0.39);

  /* Ringseile im Hintergrund */
  [['#b3251c', 0.05], ['#cfc8bd', 0.55], ['#b3251c', 1.05]].forEach(([col, y]) => {
    const pts = Array.from({ length: 17 }, (_, i) => {
      const x = -4 + i * 0.5;
      return [x, y - 0.05 * (1 - (x / 4) ** 2), -1.55];
    });
    scene.add(new Mesh(tube(pts, 0.034, 10), material({ color: col, spec: 0.4, shine: 30, rim: 0.3, rimColor: '#ff5141' })));
  });

  // unsichtbare, etwas dickere Trefferzone: verzeiht Finger und Schwung
  const proxy = new Mesh(lathe(prof.map(([r, y]) => [r * 1.28, y]), 18));
  return { scene, swing1, swing2, twist, body, soft, shadow, proxy };
}

function bag(root, bx) {
  const { env, clamp, rand, damp, loop, sfx, burst, shake } = bx;
  const q = (s) => root.querySelector(s);
  const stage = q('.b-ringteaser__stage'), canvas = q('.b-ringteaser__canvas'), fallback = q('.b-ringteaser__fallback');
  const reticle = q('.b-ringteaser__reticle'), button = q('.b-ringteaser__hit'), shout = q('.b-ringteaser__shout');
  const comboBox = q('.b-ringteaser__combo'), comboEl = q('[data-combo]'), bestEl = q('[data-best]'), timerEl = q('.b-ringteaser__timer i');
  const powerEl = q('[data-power]'), meter = q('.b-ringteaser__meter'), peakEl = q('.b-ringteaser__meter em'), status = q('[data-status]');

  const R = createRenderer(canvas);
  root.classList.add(R ? 'is-gl' : 'is-nogl');
  const world = R ? buildScene() : null;
  const cam = R ? new Camera({ fov: 32, position: [0, 1.05, 5.8], target: [0, 1.18, 0] }) : null;

  /* Pendel je Achse: Doppelpendel (Kette + Sack), halb-implizit integriert */
  const px = { a1: 0, w1: 0, a2: 0, w2: 0 }, pz = { a1: 0, w1: 0, a2: 0, w2: 0 }, yaw = { a: 0, w: 0 };
  const m1 = 0.3, m2 = 1;
  const step = (p, h) => {
    const d = p.a1 - p.a2, den = 2 * m1 + m2 - m2 * Math.cos(2 * d);
    const acc1 = (-G * (2 * m1 + m2) * Math.sin(p.a1) - m2 * G * Math.sin(p.a1 - 2 * p.a2) - 2 * Math.sin(d) * m2 * (p.w2 * p.w2 * L2 + p.w1 * p.w1 * L1 * Math.cos(d))) / (L1 * den);
    const acc2 = (2 * Math.sin(d) * (p.w1 * p.w1 * L1 * (m1 + m2) + G * (m1 + m2) * Math.cos(p.a1) + p.w2 * p.w2 * L2 * m2 * Math.cos(d))) / (L2 * den);
    const rel = p.w2 - p.w1;
    const limit = (a) => (Math.abs(a) > 0.34 ? (a - Math.sign(a) * 0.34) * 45 : 0);
    p.w1 += (acc1 - p.w1 * 0.55 + rel * 1.3 - limit(p.a1)) * h;
    p.w2 += (acc2 - p.w2 * 0.38 - rel * 1.7 - limit(p.a2)) * h;
    p.a1 += p.w1 * h; p.a2 += p.w2 * h;
  };

  /* ----- Dellen ----- */
  const dents = [];
  let dirty = false;
  const S2 = 0.23 * 0.23;
  const deform = (dt) => {
    for (const d of dents) {
      d.t += dt;
      const s = Math.max(0, d.t - 0.07); // Treffer kurz „einfrieren“, dann ausschwingen
      d.amp = d.a * Math.exp(-s * 4.8) * Math.cos(s * 16);
    }
    while (dents.length && dents[0].t > 0.9) dents.shift();
    if (!dents.length && !dirty) return;
    dirty = dents.length > 0;
    for (const part of world.soft) {
      const P = part.g.positions, N = part.g.normals, B = part.p, BN = part.n;
      for (let i = 0; i < P.length; i += 3) {
        let x = B[i], y = B[i + 1], z = B[i + 2], nx = BN[i], ny = BN[i + 1], nz = BN[i + 2];
        for (const d of dents) {
          const dx = B[i] - d.p[0], dy = B[i + 1] - d.p[1], dz = B[i + 2] - d.p[2];
          const r = (dx * dx + dy * dy + dz * dz) / S2;
          if (r > 7) continue;
          const facing = BN[i] * d.n[0] + BN[i + 1] * d.n[1] + BN[i + 2] * d.n[2];
          if (facing <= 0) continue;
          const f = Math.exp(-r) * facing * d.amp, h = f * (1 - 0.7 * r);
          x -= d.n[0] * h; y -= d.n[1] * h; z -= d.n[2] * h;
          const slope = (2 * f * (1.7 - 0.7 * r)) / S2, along = dx * BN[i] + dy * BN[i + 1] + dz * BN[i + 2];
          nx -= slope * (dx - along * BN[i]); ny -= slope * (dy - along * BN[i + 1]); nz -= slope * (dz - along * BN[i + 2]);
        }
        const l = Math.hypot(nx, ny, nz) || 1;
        P[i] = x; P[i + 1] = y; P[i + 2] = z; N[i] = nx / l; N[i + 1] = ny / l; N[i + 2] = nz / l;
      }
      part.g.version++;
    }
  };

  /* ----- Trefferprüfung ----- */
  const cast = (e) => {
    if (!R) {
      const r = fallback.querySelector('b').getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return null;
      return { local: [((e.clientX - r.left) / r.width - 0.5) * 0.8, 0.9, 0.3], x: e.clientX, y: e.clientY };
    }
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    world.proxy.world.set(world.body.world);
    const hit = raycast(cam, ((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2, world.proxy);
    if (!hit) return null;
    const [hx, hy, hz] = M.point(M.invert(world.body.world), hit.point);
    const y = clamp(hy, 0.12, 1.58), f = radiusAt(y) / (Math.hypot(hx, hz) || 1); // zurück auf das Leder
    return { local: [hx * f, y, hz * f], x: e.clientX, y: e.clientY };
  };
  /* Bildschirmposition eines Punkts auf dem Sack, relativ zur Bühne */
  const screenOf = (local) => {
    if (!R) {
      const s = stage.getBoundingClientRect(), r = fallback.querySelector('b').getBoundingClientRect();
      return { x: r.left - s.left + r.width * (0.5 + local[0]), y: r.top - s.top + r.height * 0.45 };
    }
    return cam.project(M.point(world.body.world, local));
  };
  const front = (side = rand(-1, 1)) => {
    const a = side * 0.75, y = rand(0.72, 1.18), r = radiusAt(y);
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };

  /* ----- Anzeige ----- */
  let combo = 0, best = 0, peak = 0, lastHit = -1e9, lastUser = -1e9, comboTimer = 0, flash = 0, kick = 0, nextAuto = 0.9;
  const addEffect = (cls, x, y, text, frames, duration) => {
    const el = document.createElement(text ? 'p' : 'span');
    el.className = cls; el.setAttribute('aria-hidden', 'true'); el.textContent = text || '';
    el.style.left = `${x}px`; el.style.top = `${y}px`;
    stage.append(el);
    el.animate(frames, { duration, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' }).onfinish = () => el.remove();
  };
  const ripple = (x, y, alpha) => {
    if (!env.reducedMotion) addEffect('b-ringteaser__ripple', x, y, '', [{ scale: 0.2, opacity: alpha }, { scale: 1.7, opacity: 0 }], 460);
  };

  const hud = (k, x, y, announce) => {
    const now = performance.now();
    combo = now - lastUser < 1900 ? combo + 1 : 1;
    lastUser = now;
    best = Math.max(best, combo);
    const score = Math.round(clamp(k / 1.5) * 100);
    peak = Math.max(peak, score);
    comboEl.textContent = `×${combo}`;
    bestEl.textContent = `Beste ×${best}`;
    powerEl.textContent = score;
    meter.style.setProperty('--w', `${score}%`);
    meter.style.setProperty('--peak', `${peak}%`);
    peakEl.classList.add('is-on');
    comboBox.classList.add('is-live');
    clearTimeout(comboTimer);
    comboTimer = setTimeout(() => { combo = 0; comboEl.textContent = '×0'; comboBox.classList.remove('is-live'); }, 1900);
    timerEl.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: 1900, fill: 'forwards' });
    if (!env.reducedMotion) {
      comboEl.animate([{ scale: 1.55 }, { scale: 1 }], { duration: 260, easing: 'ease-out' });
      powerEl.animate([{ scale: 1.35 }, { scale: 1 }], { duration: 260, easing: 'ease-out' });
    }
    const name = k < 0.72 ? 'Jab' : k < 1.08 ? 'Cross' : 'Haken!';
    const tilt = rand(-12, 12);
    addEffect('b-ringteaser__pop', x + rand(-30, 30), y - 24, name, [
      { opacity: 0, transform: `translateY(12px) rotate(${tilt}deg) scale(.6)` },
      { opacity: 1, transform: `translateY(-14px) rotate(${tilt}deg) scale(1.15)`, offset: 0.25 },
      { opacity: 0, transform: `translateY(-66px) rotate(${tilt}deg) scale(1)` },
    ], 800);
    if (combo % 5 === 0) {
      shout.textContent = combo === 5 ? 'Dranbleiben!' : combo === 10 ? 'Kämpferherz!' : `${combo}er-Kombo!`;
      shout.animate([{ opacity: 0, scale: 1.6 }, { opacity: 1, scale: 1, offset: 0.12 }, { opacity: 1, scale: 1.05, offset: 0.78 }, { opacity: 0, scale: 0.96 }], { duration: 1500 });
      sfx('bell', 0.8);
    }
    if (announce) status.textContent = `${name} Treffer. Kombo ${combo}, Wucht ${score} von 100 (Spielwert).`;
  };

  /* ----- Schlag ----- */
  const punch = ({ local, k, dirX = 0, user = true, at = null, announce = false }) => {
    const len = Math.hypot(local[0], local[2]) || 1, n = [local[0] / len, 0, local[2] / len];
    let side = clamp(local[0] / 0.43, -1, 1);
    if (R) side = clamp((M.point(world.body.world, local)[0] - M.point(world.body.world, [0, local[1], 0])[0]) / 0.43, -1, 1);
    const lat = clamp(-side * 0.8 + dirX * 1.1, -1.3, 1.3), dep = 1 - Math.min(1, Math.abs(dirX)) * 0.4;
    const soften = env.reducedMotion ? 0.35 : 1, q = k * soften;
    px.w2 += lat * 1.25 * q; px.w1 += lat * 0.6 * q;
    pz.w2 += dep * 1.2 * q; pz.w1 += dep * 0.7 * q;
    yaw.w += (lat * 0.6 + side * 1.3) * q * 1.5;
    dents.push({ p: local, n, a: (0.09 + 0.11 * k) * soften, t: 0, amp: 0 });
    if (dents.length > 3) dents.shift();
    flash = Math.max(flash, k * 1.7);
    if (R) {
      const w = M.point(world.body.world, local);
      world.scene.lights[3].position = [w[0] + (side < 0 ? -0.8 : 0.8), w[1] + 0.55, w[2] + 0.35]; // Streiflicht zeigt die Delle
    }
    const s = screenOf(local), box_ = stage.getBoundingClientRect();
    const x = at ? at.x - box_.left : s.x, y = at ? at.y - box_.top : s.y;
    if (!user) { ripple(x, y, 0.6); return; }

    lastHit = performance.now();
    if (!env.reducedMotion) kick = Math.max(kick, 0.045 * k);
    reticle.classList.remove('is-on');
    sfx('punch', clamp(0.45 + k * 0.7, 0, 1.5));
    burst(x + box_.left, y + box_.top, { color: '#ff5141', count: Math.round(10 + k * 18), power: 0.45 + k * 0.55 });
    burst(x + box_.left, y + box_.top, { color: '#ffc04d', count: Math.round(5 + k * 8), power: 0.3 + k * 0.35 });
    if (k > 0.55) shake(stage, 3 + k * 5);
    hud(k, x, y, announce);
  };

  /* ----- Eingaben ----- */
  const trail = [];
  let down = null, inside = false, lastSwipe = -1e9;
  const sample = (e) => {
    const now = performance.now();
    trail.push({ t: now, x: e.clientX, y: e.clientY });
    while (trail.length && now - trail[0].t > 100) trail.shift();
  };
  const velocity = () => {
    if (trail.length < 2) return { speed: 0, dirX: 0 };
    const a = trail[0], b = trail[trail.length - 1], dt = Math.max(16, b.t - a.t);
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    return { speed: d / dt, dirX: d > 4 ? (dx / d) * Math.min(1, d / dt) : 0 };
  };
  let parallax = 0, aimX = 0;

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    sample(e);
    down = { x: e.clientX, y: e.clientY, t: performance.now(), done: false };
    if (e.pointerType !== 'mouse') return;
    const hit = cast(e);
    if (!hit) return;
    down.done = inside = true;
    if (performance.now() - lastSwipe < 200) return; // Anwischen + Klick zählt als ein Schlag
    const v = velocity();
    punch({ local: hit.local, k: clamp(0.66 + v.speed * 0.42, 0.66, 1.5), dirX: v.dirX, at: hit });
  });
  canvas.addEventListener('pointermove', (e) => {
    sample(e);
    if (e.pointerType === 'mouse' && canvas.clientWidth) aimX = (e.offsetX / canvas.clientWidth) * 2 - 1;
    const hit = cast(e);
    canvas.style.cursor = hit ? 'pointer' : '';
    const v = velocity(), now = performance.now();
    if (hit && now - lastHit > 240) {
      const swipe = e.pointerType === 'mouse'
        ? !inside && v.speed > 0.9
        : down && !down.done && Math.abs(e.clientX - down.x) > 22 && Math.abs(e.clientX - down.x) > Math.abs(e.clientY - down.y);
      if (swipe) {
        punch({ local: hit.local, k: clamp(0.35 + v.speed * 0.45, 0.45, 1.5), dirX: v.dirX, at: hit });
        lastSwipe = now;
        if (down) down.done = true;
      }
    }
    inside = !!hit;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'mouse' && down && !down.done && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 14 && performance.now() - down.t < 600) {
      const hit = cast(e);
      // Tippen: lange gehalten = mehr Ausholen
      if (hit) punch({ local: hit.local, k: clamp(0.7 + (performance.now() - down.t) / 700, 0.7, 1.4), at: hit });
    }
    down = null; trail.length = 0;
  });
  const reset = () => { down = null; inside = false; trail.length = 0; aimX = 0; };
  canvas.addEventListener('pointercancel', reset);
  canvas.addEventListener('pointerleave', reset);

  let hand = 1;
  button.addEventListener('click', () => {
    hand = -hand;
    punch({ local: front(hand * rand(0.35, 0.85)), k: rand(0.65, 1.25), announce: true });
    button.classList.add('is-down');
    setTimeout(() => button.classList.remove('is-down'), 90);
  });

  /* ----- Schleife ----- */
  reticle.classList.add('is-on');
  if (!env.coarse) q('.b-ringteaser__help .hud').textContent = 'Klicken oder mit Schwung anstoßen';
  loop(stage, (dt, t) => {
    const now = performance.now();
    if (!env.reducedMotion && now - lastHit > 3600 && t > nextAuto) {
      punch({ local: front(), k: rand(0.34, 0.5), user: false });
      nextAuto = t + rand(2.4, 3.8);
    }
    const n = 8, h = dt / n;
    const extra = env.reducedMotion ? Math.exp(-3 * h) : 1;
    for (let i = 0; i < n; i++) {
      step(px, h); step(pz, h);
      for (const p of [px, pz]) { p.w1 *= extra; p.w2 *= extra; }
      yaw.w += (-3.4 * yaw.a - 0.95 * yaw.w) * h; yaw.a += yaw.w * h;
    }
    if (!env.reducedMotion) { px.w2 += Math.sin(t * 1.9) * 0.11 * dt; yaw.w += Math.sin(t * 0.7) * 0.2 * dt; }

    if (!R) {
      fallback.style.transform = `rotate(${(-px.a2).toFixed(4)}rad) scale(${(1 - Math.max(0, pz.a2) * 0.2).toFixed(4)})`;
      return;
    }
    world.swing1.rotation = [pz.a1, 0, px.a1];
    world.swing2.rotation = [pz.a2 - pz.a1, 0, px.a2 - px.a1];
    world.twist.rotation = [0, yaw.a, 0];
    deform(dt);
    world.shadow.position = [Math.sin(px.a2) * 2.2, -0.39, -Math.sin(pz.a2) * 2.2];

    flash *= Math.exp(-9 * dt);
    world.scene.lights[3].intensity = flash;
    kick *= Math.exp(-10 * dt);
    parallax = damp(parallax, env.reducedMotion ? 0 : aimX * 0.32 + Math.sin(t * 0.23) * 0.1, 3, dt);
    const aspect = canvas.clientWidth && canvas.clientHeight ? canvas.clientWidth / canvas.clientHeight : 1;
    const dist = 6.3 * Math.max(1, 0.7 / aspect);
    const jx = rand(-1, 1) * kick, jy = rand(-1, 1) * kick;
    cam.position = [parallax + jx, 1.0 + jy, dist - kick * 2];
    cam.target = [jx * 0.5, 1.16 + jy * 0.5, 0];
    R.render(world.scene, cam);

    if (reticle.classList.contains('is-on')) {
      const s = screenOf([0, 1.22, 0.45]);
      reticle.style.translate = `${s.x.toFixed(1)}px ${s.y.toFixed(1)}px`;
    }
  });

  canvas.addEventListener('webglcontextlost', () => root.classList.replace('is-gl', 'is-nogl'));
}
