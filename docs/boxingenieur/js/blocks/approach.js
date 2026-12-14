/* Arbeitsweise: eine Partikelmaschine mit vier Stationen (Verstehen, Prüfen, Entwickeln, Anwenden). */

const TAU = Math.PI * 2;
const LIME = 0, CYAN = 1, RED = 2, AMBER = 3, VIOLET = 4, WHITE = 5;
const HEX = ['#c2f970', '#63e3ff', '#ff5141', '#ffc04d', '#a98bff', '#dfe9e0'];

/* ---------- Schematische Beispieldaten und echte Polynom-Ausgleichsrechnung ---------- */
const LO = 0.07, HI = 0.93, SPEC = [0.4, 0.69], MAXDEG = 11, SAMPLES = 160;
const truth = (x) => 0.5 + 0.25 * Math.sin(5.2 * x - 1.55);
const seeded = (a) => () => {
  a |= 0; a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
function makeData() {
  const r = seeded(2981);
  const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(TAU * r());
  const make = (n, a, b) => Array.from({ length: n }, (_, i) => {
    const x = a + ((b - a) * (i + 0.15 + 0.7 * r())) / n;
    return [x, truth(x) + 0.055 * gauss()];
  });
  const train = make(24, 0.07, 0.82);
  train.push([0.93, truth(0.93) + 0.02]);
  return { train, test: make(14, 0.09, 0.9) };
}
function fitPoly(pts, deg) {
  const basis = (x) => {
    const z = (2 * (x - LO)) / (HI - LO) - 1, P = [1, z];
    for (let n = 1; n < deg; n++) P.push(((2 * n + 1) * z * P[n] - n * P[n - 1]) / (n + 1));
    return P.slice(0, deg + 1);
  };
  const n = deg + 1, A = Array.from({ length: n }, () => new Array(n + 1).fill(0));
  for (const [x, y] of pts) {
    const b = basis(x);
    for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += b[i] * b[j]; A[i][n] += b[i] * y; }
  }
  for (let i = 1; i < n; i++) A[i][i] += 1e-6;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let k = c + 1; k < n; k++) if (Math.abs(A[k][c]) > Math.abs(A[p][c])) p = k;
    [A[c], A[p]] = [A[p], A[c]];
    for (let k = 0; k < n; k++) {
      if (k === c) continue;
      const m = A[k][c] / A[c][c];
      for (let j = c; j <= n; j++) A[k][j] -= m * A[c][j];
    }
  }
  const w = A.map((row, i) => row[n] / row[i]);
  return (x) => basis(x).reduce((s, v, i) => s + v * w[i], 0);
}

export default function approach(root, bx) {
  const { env, clamp, lerp, damp, ease, $, $$, loop, fit, drag, sfx, burst, shake } = bx;
  const calm = env.reducedMotion;
  const stage = $('.b-approach-stage', root), canvas = $('.b-approach-canvas', root), field = $('.b-approach-field', root);
  const stepBtns = $$('.b-approach-step', root), lensBtn = $('.b-approach-lens', root);
  const susBox = $('.b-approach-suspects', root), slot = $('.b-approach-app-chart', root);
  const nextBtn = $('.b-approach-next', root), autoBtn = $('.b-approach-auto', root), allBtn = $('.b-approach-all', root);
  const signalBar = $('.b-approach-signal b', root), hint0 = $('[data-panel="0"] .b-approach-hint', root), hint1 = $('[data-panel="1"] .b-approach-hint', root);
  const countOut = $('.b-approach-count .readout', root);
  const degInput = $('#approach-degree', root), degOut = $('.b-approach-label output', root), judge = $('.b-approach-judge', root);
  const trainBar = $('.b-approach-meter--train b', root), testMeter = $('.b-approach-meter--test', root), testBar = $('.b-approach-meter--test b', root);
  const appInput = $('#approach-input', root), appOut = $('.b-approach-app-label output', root), appValue = $('.b-approach-app-value strong', root);
  const appState = $('.b-approach-app-state', root), appBadge = $('.b-approach-app-bar em', root), appAsk = $('.b-approach-app-feedback span', root);

  const now = () => performance.now() / 1000;
  const small = stage.clientWidth < 700;

  /* ---------- Modelle ---------- */
  const data = makeData();
  const rmse = (m, pts) => Math.sqrt(pts.reduce((s, [x, y]) => s + Math.min(1, (m(x) - y) ** 2), 0) / pts.length);
  const models = [null];
  for (let d = 1; d <= MAXDEG; d++) {
    const m = fitPoly(data.train, d);
    const lut = Float32Array.from({ length: SAMPLES + 1 }, (_, i) => clamp(m(i / SAMPLES), -0.6, 1.6));
    models.push({ lut, train: rmse(m, data.train), test: rmse(m, data.test) });
  }
  const best = models.slice(1).reduce((b, m, i) => (m.test < models[b].test ? i + 1 : b), 1);
  const curve = Float32Array.from(models[1].lut);
  const at = (lut, x) => {
    const f = clamp(x) * SAMPLES, i = Math.min(SAMPLES - 1, f | 0);
    return lut[i] + (lut[i + 1] - lut[i]) * (f - i);
  };

  /* ---------- Zustand ---------- */
  let step = 0, clock = 0, stepAt = -9;
  let found = false, foundAt = 0, lock = 0, signal = 0;
  let deg = 1, degTouched = false, input = 0.3, feedbackCount = 0;
  let autoOn = !calm, idleUntil = now() + 0.6, demoT = 0, lastResolveAt = 0, inView = false, demoing = false;
  const target = { u: 0.66, v: 0.42 };
  const lens = { x: 0, y: 0, tx: 0, ty: 0, set: false };
  const sceneAlpha = [1, 0, 0, 0];
  let F = { x: 0, y: 0, w: 0, h: 0 }, P = null, C = null, R = 80;
  const sparks = [];

  /* ---------- Teilchen ---------- */
  const rnd = seeded(7);
  const particle = (extra) => ({
    x: 0, y: 0, fx: 0, fy: 0, t0: 0, dur: 0, ax: 0, ay: 0,
    a: rnd(), b: rnd(), c: rnd(), al: 0, sz: 2, col: WHITE, ...extra,
  });
  const chaosColor = (r) => (r < 0.46 ? WHITE : r < 0.67 ? CYAN : r < 0.81 ? AMBER : r < 0.9 ? RED : VIOLET);

  const points = [
    ...data.train.map(([x, y], i) => particle({ kind: i === data.train.length - 1 ? 'real' : 'train', dx: x, dy: y })),
    ...data.test.map(([x, y]) => particle({ kind: 'test', dx: x, dy: y })),
    ...[
      [0.17, 0.88, 'Sensor ausgefallen'], [0.31, 0.97, 'Einheit vertauscht'],
      [0.45, 0.1, 'Probe verwechselt'], [0.72, 0.17, 'Anfahrphase'],
    ].map(([x, y, why], i) => particle({ kind: 'bad', dx: x, dy: y, why, slot: i })),
  ];
  const real = points.find((p) => p.kind === 'real');
  real.why = 'Seltener Lastwechsel: echt';
  const suspects = points.filter((p) => p.why).sort((a, b) => a.dx - b.dx);
  suspects.forEach((s, i) => {
    s.done = false; s.doneAt = 0; s.silent = false;
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', `Auffälligen Datenpunkt ${i + 1} von ${suspects.length} prüfen`);
    b.addEventListener('click', () => {
      const keyboard = b.matches(':focus-visible');
      acted();
      resolve(s, true);
      if (keyboard) (suspects.find((o) => !o.done)?.btn || nextBtn).focus();
    });
    susBox.append(b);
    s.btn = b;
  });

  const dust = Array.from({ length: small ? 420 : 1000 }, (_, i) => particle({ g: i % 10, col: chaosColor(rnd()) }));

  const words = ['Mehr KI!', 'Dashboard?', 'Alles messen', 'Chatbot?', 'Excel-Liste', 'Bauchgefühl', 'Neues Modell', 'Noch ein Report', 'Alarm', 'Trend?', 'Schneller!', 'Datensilo', 'Sofort!', 'Alte Regel']
    .slice(0, small ? 9 : 14).map((text) => ({ text, u: 0, v: 0, ph: rnd() * TAU }));
  const wires = Array.from({ length: small ? 18 : 34 }, () => [(rnd() * points.length) | 0, (rnd() * points.length) | 0, rnd() - 0.5, rnd() - 0.5]);

  function shuffleChaos() {
    target.u = Math.random() < 0.5 ? 0.24 + Math.random() * 0.14 : 0.62 + Math.random() * 0.14;
    target.v = 0.3 + Math.random() * 0.4;
    const cols = small ? 3 : 4, rows = Math.ceil(words.length / cols);
    words.forEach((w, i) => {
      w.u = 0.1 + (0.8 * ((i % cols) + 0.2 + 0.6 * Math.random())) / cols;
      w.v = 0.14 + (0.76 * (Math.floor(i / cols) + 0.2 + 0.6 * Math.random())) / rows;
      if (Math.hypot(w.u - target.u, w.v - target.v) < 0.17) w.v = w.v > target.v ? Math.min(0.92, w.v + 0.17) : Math.max(0.12, w.v - 0.17);
    });
  }
  shuffleChaos();

  /* ---------- Farbiger Lichtpunkt als Sprite ---------- */
  const sprites = HEX.map((hex) => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.13, hex); gr.addColorStop(0.3, `${hex}55`); gr.addColorStop(1, `${hex}00`);
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return c;
  });

  /* ---------- Maße ---------- */
  const offsetIn = (el) => {
    let x = 0, y = 0;
    for (let n = el; n && n !== stage; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  };
  function measure() {
    const next = offsetIn(field);
    if (!next.w || !next.h) return false;
    const first = !F.w, changed = next.w !== F.w || next.h !== F.h;
    F = next;
    const narrow = F.w < 560;
    P = { x0: F.x + (narrow ? 34 : 62), x1: F.x + F.w - (narrow ? 16 : 36), y0: F.y + (narrow ? 58 : 70), y1: F.y + F.h - (narrow ? 108 : 128) };
    P.w = P.x1 - P.x0; P.h = P.y1 - P.y0;
    P.sieve = P.y1 + (narrow ? 38 : 40);
    P.tray = F.y + F.h - (narrow ? 26 : 32);
    const s = offsetIn(slot);
    C = { x: s.x + 8, y: s.y + 6, w: Math.max(1, s.w - 16), h: Math.max(1, s.h - 12) };
    R = clamp(Math.min(F.w, F.h) * 0.175, 64, 104);
    lensBtn.style.width = lensBtn.style.height = `${R * 2}px`;
    for (const sus of suspects) sus.btn.style.translate = `${mx(sus.dx) - F.x}px ${my(sus.dy) - F.y}px`;
    if (!lens.set) { lens.x = lens.tx = F.w * (target.u > 0.5 ? 0.3 : 0.7); lens.y = lens.ty = F.h * 0.62; lens.set = true; }
    lens.tx = clamp(lens.tx, 0, F.w); lens.ty = clamp(lens.ty, 0, F.h);
    if (first || changed) snap();
    return true;
  }
  const mx = (x) => P.x0 + x * P.w;
  const my = (y) => P.y1 - y * P.h;
  const cx = (x) => C.x + x * C.w;
  const cy = (y) => C.y + C.h - clamp(y, -0.04, 1.04) * C.h;

  /* ---------- Zielpositionen je Station ---------- */
  const out = { x: 0, y: 0, al: 1, sz: 3, col: 0 };
  const wob = (p, f, amp) => (calm ? 0 : Math.sin(clock * f + p.a * TAU) * amp + Math.sin(clock * f * 2.3 + p.b * 9) * amp * 0.4);

  function ringRadius() { return [Math.min(F.w * 0.43, 330), Math.min(F.h * 0.37, 215)]; }

  function targetPoint(p) {
    const gone = p.kind === 'bad' && p.done;
    if (step === 0) {
      if (!found) {
        const ang = p.a * TAU, rad = Math.sqrt(p.b);
        out.x = F.x + F.w * (0.5 + Math.cos(ang) * rad * 0.43) + wob(p, 0.5 + p.c, 16);
        out.y = F.y + F.h * (0.53 + Math.sin(ang) * rad * 0.39) + wob(p, 0.4 + p.b, 14);
        out.col = chaosColor(p.c); out.sz = 3.4 + p.c * 2.4; out.al = 0.9;
      } else {
        const [rx, ry] = ringRadius(), ang = p.a * TAU + (calm ? 0 : clock * 0.16), k = 0.98 + p.b * 0.3;
        out.x = F.x + F.w / 2 + Math.cos(ang) * rx * k; out.y = F.y + F.h / 2 + Math.sin(ang) * ry * k;
        out.col = p.c < 0.6 ? CYAN : LIME; out.sz = 3.6; out.al = 0.95;
      }
    } else if (step === 1 || step === 2) {
      out.x = mx(p.dx) + wob(p, 1.1, 0.8); out.y = my(p.dy) + wob(p, 0.9, 0.8);
      out.al = 1; out.sz = F.w < 560 ? 3.7 : 4.6; out.col = CYAN;
      if (step === 2 && p.kind === 'test') out.col = AMBER;
      if (p.kind === 'bad' && !p.done) out.col = RED;
      if (gone) {
        out.x = P.x0 + (P.w * (p.slot + 0.5)) / 4; out.y = P.tray - 12;
        out.col = RED; out.al = step === 1 ? 0.55 : 0;
      }
    } else {
      out.x = cx(p.dx); out.y = cy(p.dy); out.sz = 2.6; out.col = CYAN; out.al = gone || p.kind === 'bad' ? 0 : 0.75;
    }
  }

  function targetDust(p) {
    if (step === 0) {
      if (!found) {
        const ang = p.a * TAU, rad = Math.pow(p.b, 0.6);
        out.x = F.x + F.w * (0.5 + Math.cos(ang) * rad * 0.47 + (p.c - 0.5) * 0.12) + wob(p, 0.35 + p.c * 0.8, 26);
        out.y = F.y + F.h * (0.53 + Math.sin(ang) * rad * 0.44 + (p.c - 0.5) * 0.1) + wob(p, 0.3 + p.b * 0.7, 22);
        out.col = chaosColor((p.a * 7.13) % 1); out.al = 0.2 + p.c * 0.55; out.sz = 1.2 + p.c * 2.4;
      } else {
        const [rx, ry] = ringRadius(), ring = p.g % 3, k = [1.02, 1.2, 1.4][ring] + (p.c - 0.5) * 0.05;
        const ang = p.a * TAU + (calm ? 0 : clock * (ring === 1 ? -0.22 : 0.14));
        out.x = F.x + F.w / 2 + Math.cos(ang) * rx * k; out.y = F.y + F.h / 2 + Math.sin(ang) * ry * k;
        out.col = ring === 1 ? CYAN : LIME; out.al = ring === 2 ? 0.28 : 0.6; out.sz = 1.2 + p.c * 1.7;
      }
    } else if (step === 1) {
      if (p.g < 3) { /* Siebgewebe */
        const t = p.a * 2 - 0.5;
        const s = p.g === 0 ? 1 : -1, cell = Math.floor(p.b * 28) / 28;
        const u = cell + ((s * t) % 0.04);
        out.x = P.x0 + clamp(u) * P.w; out.y = P.sieve - 7 + p.c * 14;
        out.col = LIME; out.al = 0.36; out.sz = 1.5;
      } else { /* feines Rauschen rieselt durch das Sieb */
        const k = (p.b + (calm ? 0 : clock * (0.07 + p.c * 0.09))) % 1;
        out.x = P.x0 + p.a * P.w + Math.sin(k * 9 + p.c * 7) * 6;
        out.y = lerp(P.y0 + P.h * 0.15, P.tray, k * k);
        out.col = p.g === 3 ? RED : WHITE; out.sz = 1 + p.c * 1.3;
        out.al = p.g > 6 ? 0 : Math.sin(Math.PI * k) * 0.42;
        if (p.done === 1) out.al = 0;
      }
    } else if (step === 2) {
      const u = (p.a + (calm ? 0 : clock * (0.025 + p.c * 0.035))) % 1;
      const x = lerp(LO, HI, u), y = at(curve, x), thin = F.w < 560, n = (p.b - 0.5) * (thin ? 5 : 7);
      out.x = mx(x); out.y = my(y) + n + wob(p, 2, 1.5);
      const inside = y > -0.04 && y < 1.08;
      out.col = LIME; out.al = p.g < (thin ? 5 : 7) && inside ? (0.46 - Math.abs(p.b - 0.5) * 0.7) * (thin ? 0.6 : 1) : 0;
      out.sz = (1.3 + p.c * 1.8) * (thin ? 0.75 : 1);
    } else {
      const u = (p.a + (calm ? 0 : clock * (0.05 + p.c * 0.04))) % 1;
      const x = lerp(LO, HI, u), y = at(curve, x);
      out.x = cx(x); out.y = cy(y) + (p.b - 0.5) * 5;
      out.col = LIME; out.al = p.g < 3 && y > -0.04 && y < 1.04 ? 0.55 : 0; out.sz = 1.1 + p.c * 1.4;
    }
  }

  function snap() {
    for (const p of points) { targetPoint(p); p.x = out.x; p.y = out.y; p.al = out.al; p.sz = out.sz; p.col = out.col; p.dur = 0; p.t0 = 0; }
    for (const p of dust) { targetDust(p); p.x = out.x; p.y = out.y; p.al = out.al; p.sz = out.sz; p.col = out.col; p.dur = 0; p.t0 = 0; }
  }

  /* Alle Teilchen auf Reise schicken: Welle von links nach rechts, auf Bögen */
  function launch(swirl = 1) {
    if (calm || !F.w) return;
    const t = now();
    for (const list of [points, dust]) {
      for (const p of list) {
        p.fx = p.x; p.fy = p.y;
        p.t0 = t + clamp((p.x - F.x) / F.w) * 0.32 + p.c * 0.16;
        p.dur = 0.7 + p.b * 0.45;
        const dx = p.x - (F.x + F.w / 2), dy = p.y - (F.y + F.h / 2), len = Math.hypot(dx, dy) || 1;
        const k = (40 + p.a * 80) * swirl;
        p.ax = (-dy / len) * k; p.ay = (dx / len) * k;
      }
    }
  }

  function update(p, dt, t) {
    if (p.dur && t < p.t0 + p.dur) {
      if (t >= p.t0) {
        const k = (t - p.t0) / p.dur, e = ease.inOut(k), s = Math.sin(Math.PI * k);
        p.x = lerp(p.fx, out.x, e) + p.ax * s; p.y = lerp(p.fy, out.y, e) + p.ay * s;
        if (k > 0.5) p.col = out.col;
      }
    } else {
      p.dur = 0;
      /* umlaufende Teilchen, die neu beginnen, springen statt quer zu fliegen */
      if (Math.abs(out.x - p.x) > F.w * 0.45 || Math.abs(out.y - p.y) > F.h * 0.6) { p.x = out.x; p.y = out.y; p.al = 0; }
      p.x = damp(p.x, out.x, 14, dt); p.y = damp(p.y, out.y, 14, dt); p.col = out.col;
    }
    p.al = damp(p.al, out.al, 6, dt); p.sz = damp(p.sz, out.sz, 8, dt);
  }

  /* ---------- Bedienlogik ---------- */
  function acted(pause = 24) {
    if (demoing) { demoing = false; lens.tx = lens.x; lens.ty = lens.y; } // Lupe dort übernehmen, wo sie gerade ist
    idleUntil = Math.max(idleUntil, now() + pause); demoT = 0;
  }

  function paintSteps() {
    const done = [found, suspects.every((s) => s.done), degTouched, feedbackCount > 0];
    stepBtns.forEach((b, i) => {
      if (i === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      b.classList.toggle('is-done', done[i]);
    });
    nextBtn.classList.toggle('is-ready', step < 3 && done[step] && !calm);
    nextBtn.querySelector('span').textContent = step === 3 ? 'Neue Frage' : 'Weiter';
    nextBtn.querySelector('i').textContent = step === 3 ? '↻' : '→';
  }

  function go(i, user = false) {
    if (i === step) return;
    if (i >= 2) suspects.forEach((s) => { if (!s.done) settle(s, true); });
    if (i === 3 && !degTouched) setDegree(best);
    step = i; stepAt = now(); demoT = 0;
    lastResolveAt = 0; lock = 0;
    root.dataset.active = String(i);
    launch(i === 3 ? 0.6 : 1);
    paintSteps(); paintCount();
    if (user) sfx('whoosh', 0.5);
  }

  function newRound() {
    found = false; lock = 0; signal = 0;
    shuffleChaos();
    lens.x = lens.tx = F.w * (target.u > 0.5 ? 0.3 : 0.7); lens.y = lens.ty = F.h * 0.62;
    suspects.forEach((s) => { s.done = false; s.doneAt = 0; s.silent = false; s.from = null; s.btn.classList.remove('is-done'); });
    degTouched = false; setDegree(1);
    input = 0.3; paintApp();
    appAsk.textContent = 'Passt das?';
    root.classList.remove('is-found');
    hint0.textContent = 'Im Chaos steckt die eigentliche Frage.';
    hint1.textContent = 'Nicht jeder Ausreißer ist ein Messfehler.';
    paintSteps(); paintCount();
  }

  function find(user) {
    if (found) return;
    found = true; foundAt = now(); lock = 1;
    launch(1.6);
    root.classList.add('is-found');
    hint0.textContent = 'Gefunden. Jetzt zählen die Daten dazu.';
    signalBar.style.transform = 'scaleX(1)';
    if (user) {
      const r = field.getBoundingClientRect();
      burst(r.left + lens.x, r.top + lens.y, { count: 30, power: 1 });
      sfx('success'); shake(stage, 5);
      if (document.activeElement === lensBtn) nextBtn.focus();
    }
    paintSteps();
  }

  function settle(s, silent) {
    s.done = true; s.silent = silent; s.doneAt = silent ? -99 : now(); s.from = null; s.sparked = false;
    s.btn.classList.add('is-done');
  }
  function resolve(s, user) {
    if (s.done) return;
    settle(s, false);
    lastResolveAt = demoT;
    if (s.kind === 'bad') { if (!calm) s.from = { x: s.x, y: s.y }; if (user) sfx('pop'); } else if (user) sfx('success', 0.6);
    if (user) {
      const r = stage.getBoundingClientRect();
      burst(r.left + s.x, r.top + s.y, { count: 12, power: 0.5, color: s.kind === 'bad' ? '#ff5141' : '#c2f970' });
    }
    paintCount(); paintSteps();
  }
  function paintCount() {
    const n = suspects.filter((s) => s.done).length;
    countOut.textContent = String(n);
    allBtn.disabled = n === suspects.length;
    allBtn.style.opacity = n === suspects.length ? '.35' : '';
    if (n === suspects.length) hint1.textContent = 'Sauber. Die Grenzen sind markiert.';
  }

  function setDegree(d) {
    deg = d;
    const m = models[d], base = models[1], scale = (e) => clamp(e / 0.2, 0.03, 1);
    degInput.value = String(d);
    degInput.style.setProperty('--fill', `${((d - 1) / (MAXDEG - 1)) * 100}%`);
    degOut.textContent = d === 1 ? 'Baseline: Gerade' : `Stufe ${d} von ${MAXDEG}`;
    trainBar.style.transform = `scaleX(${scale(m.train)})`;
    testBar.style.transform = `scaleX(${scale(m.test)})`;
    $$('.b-approach-meter u', root).forEach((u, i) => { u.style.left = `${scale(i ? base.test : base.train) * 100}%`; });
    const fine = m.test <= models[best].test * 1.15, state = fine ? 'good' : d < best ? 'low' : 'over';
    judge.dataset.state = state;
    judge.textContent = state === 'good' ? 'Passt: auch auf neuen Daten' : state === 'low' ? 'Zu einfach' : 'Überangepasst';
    testMeter.classList.toggle('is-bad', state === 'over');
    appBadge.textContent = state === 'over' ? 'Überangepasst!' : 'Beispiel-App';
    appBadge.classList.toggle('is-warn', state === 'over');
    if (calm) curve.set(m.lut);
    paintApp();
  }

  function paintApp() {
    const y = at(models[deg].lut, input), known = input >= LO && input <= HI;
    const state = !known ? 'unknown' : y < SPEC[0] || y > SPEC[1] ? 'adjust' : 'ok';
    appInput.value = String(Math.round(input * 100));
    appInput.style.setProperty('--fill', `${input * 100}%`);
    appOut.textContent = String(Math.round(input * 100));
    appValue.textContent = known ? String(Math.round(clamp(y) * 100)) : '?';
    if (appState.dataset.state !== state) {
      appState.dataset.state = state;
      appState.textContent = state === 'ok' ? 'Weiterlaufen lassen' : state === 'adjust' ? 'Nachregeln' : 'Keine Daten: Mensch entscheidet';
    }
  }

  stepBtns.forEach((b, i) => {
    b.addEventListener('click', () => { acted(); go(i, true); });
    b.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const k = (i + d + 4) % 4;
      stepBtns[k].focus(); acted(); go(k, true);
    });
  });
  nextBtn.addEventListener('click', () => {
    acted();
    if (step === 3) { newRound(); go(0, true); } else go(step + 1, true);
  });
  autoBtn.hidden = calm;
  autoBtn.addEventListener('click', () => {
    autoOn = !autoOn;
    autoBtn.setAttribute('aria-pressed', String(autoOn));
    if (autoOn) { idleUntil = 0; demoT = 0; } else demoT = 0;
  });
  allBtn.addEventListener('click', () => {
    acted();
    suspects.filter((s) => !s.done).forEach((s, i) => setTimeout(() => { if (step === 1) resolve(s, i === 0); }, i * 180));
  });
  degInput.addEventListener('input', () => { acted(); degTouched = true; setDegree(Number(degInput.value)); sfx('tick'); paintSteps(); });
  appInput.addEventListener('input', () => { acted(); input = appInput.value / 100; paintApp(); });
  $$('[data-feedback]', root).forEach((b) => b.addEventListener('click', () => {
    acted();
    feedbackCount++;
    appAsk.textContent = b.dataset.feedback === '1' ? 'Notiert. Zurück zu 01.' : 'Notiert: neue Frage für 01.';
    const from = offsetIn(b);
    for (let i = 0; i < (calm ? 0 : 26); i++) sparks.push({ x0: from.x + from.w / 2, y0: from.y + from.h / 2, t: -i * 0.022, life: 0.9, col: b.dataset.feedback === '1' ? LIME : AMBER, bend: Math.random() });
    const first = stepBtns[0];
    setTimeout(() => { first.classList.remove('is-ping'); void first.offsetWidth; first.classList.add('is-ping'); sfx('pop'); }, calm ? 0 : 900);
    paintSteps();
  }));

  /* Lupe: Maus folgt direkt, Touch zieht am Glas oder tippt ein Ziel an */
  const toLens = (e) => {
    const r = field.getBoundingClientRect();
    lens.tx = clamp(e.clientX - r.left, 0, r.width); lens.ty = clamp(e.clientY - r.top, 0, r.height);
  };
  field.addEventListener('pointermove', (e) => {
    if (step !== 0 || found || e.pointerType !== 'mouse') return;
    toLens(e); acted(8);
  });
  field.addEventListener('click', (e) => {
    if (step !== 0 || found || e.target.closest('button, input, .b-approach-app')) return;
    toLens(e); acted();
  });
  let last = null;
  drag(lensBtn, {
    start: (s) => { last = [s.event.clientX, s.event.clientY]; acted(); },
    move: (s) => {
      const e = s.event;
      if (e.pointerType === 'mouse') return;
      lens.tx = clamp(lens.tx + e.clientX - last[0], 0, F.w); lens.ty = clamp(lens.ty + e.clientY - last[1], 0, F.h);
      lens.x = lens.tx; lens.y = lens.ty;
      last = [e.clientX, e.clientY];
      acted();
    },
  });
  lensBtn.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    const k = e.shiftKey ? 70 : 28;
    lens.tx = clamp(lens.tx + d[0] * k, 0, F.w); lens.ty = clamp(lens.ty + d[1] * k, 0, F.h);
    acted();
  });
  stage.addEventListener('click', () => acted()); // Wischen zum Scrollen zählt nicht als Bedienung
  new IntersectionObserver(([e]) => { inView = e.intersectionRatio > 0.35; }, { threshold: [0, 0.36, 0.6] }).observe(stage);

  /* ---------- Auto-Demo ---------- */
  const DEMO_LEN = [9.4, 8.4, 12.5, 9.5];
  const DEGREE_SHOW = [[0.6, 1], [2, 2], [3.2, best], [5.2, 7], [6.6, 9], [8, 11], [10, best]];
  function demo(dt) {
    demoT += dt;
    if (step === 0) {
      if (!found) {
        if (demoT < 4.6) { lens.tx = F.w * (0.5 + 0.3 * Math.sin(demoT * 1.5 + (target.u > 0.5 ? 3.6 : 0.4))); lens.ty = F.h * (0.52 + 0.25 * Math.sin(demoT * 2.3 + 1)); }
        else { lens.tx = F.w * target.u; lens.ty = F.h * target.v; }
      } else if (now() - foundAt > 3.2 && demoT > 3) go(1);
    } else if (step === 1) {
      const open = suspects.filter((s) => !s.done);
      if (open.length) { if (demoT - lastResolveAt > 1.15) resolve(open[0], false); }
      else if (demoT - lastResolveAt > 2.6) go(2);
    } else if (step === 2) {
      let d = 0;
      for (const [t, v] of DEGREE_SHOW) if (demoT >= t) d = v;
      if (d && d !== deg) { degTouched = true; setDegree(d); paintSteps(); }
      if (demoT > DEMO_LEN[2]) go(3);
    } else {
      input = clamp(0.5 - Math.cos(demoT * 0.72) * 0.52 * (demoT < 1 ? demoT * 0.4 + 0.6 : 1));
      paintApp();
      if (demoT > DEMO_LEN[3]) { newRound(); go(0); }
    }
  }

  /* ---------- Zeichnen ---------- */
  /* fit() ruft onResize schon während des Aufrufs auf, daher erst danach zeichnen */
  let sf = null;
  sf = fit(canvas, () => { if (measure() && sf) render(0); });
  const { ctx } = sf;
  const mono = (s = 10) => `600 ${s}px ui-monospace, Menlo, Consolas, monospace`;
  const sans = (s = 13, w = 700) => `${w} ${s}px Manrope, system-ui, sans-serif`;
  const rgba = (i, a) => {
    const n = parseInt(HEX[i].slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  };
  const glow = (col, x, y, r, a) => { ctx.globalAlpha = a; ctx.drawImage(sprites[col], x - r, y - r, r * 2, r * 2); };
  const line = (x1, y1, x2, y2) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };

  function pill(text, x, y, col, a, size = 12) {
    ctx.globalAlpha = a;
    ctx.font = sans(size);
    const w = ctx.measureText(text).width + 30, h = size + 14;
    const left = clamp(x - w / 2, F.x + 6, F.x + F.w - w - 6), top = y - h / 2;
    ctx.beginPath(); ctx.roundRect(left, top, w, h, h / 2);
    ctx.fillStyle = 'rgba(8,14,12,.92)'; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = rgba(col, 0.75); ctx.stroke();
    ctx.fillStyle = HEX[col]; ctx.beginPath(); ctx.arc(left + 13, y, 3.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#eef3ea'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, left + 22, y + 0.5);
  }

  function hatch(x, y, w, h, label, a) {
    if (w < 4) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.globalAlpha = a; ctx.strokeStyle = 'rgba(255,81,65,.2)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = -h; k < w; k += 9) { ctx.moveTo(x + k, y + h); ctx.lineTo(x + k + h, y); }
    ctx.stroke();
    if (label && w > 13) {
      ctx.translate(x + w / 2, y + h / 2); ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = 'rgba(255,150,140,.85)'; ctx.font = mono(9); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 0);
    }
    ctx.restore();
  }

  function axes(a) {
    ctx.globalAlpha = a;
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(220,240,225,.08)';
    for (let i = 1; i <= 4; i++) line(P.x0, P.y1 - (P.h * i) / 4, P.x1, P.y1 - (P.h * i) / 4);
    ctx.strokeStyle = 'rgba(220,240,225,.42)';
    ctx.beginPath(); ctx.moveTo(P.x0, P.y0 - 6); ctx.lineTo(P.x0, P.y1); ctx.lineTo(P.x1 + 6, P.y1); ctx.stroke();
    ctx.fillStyle = '#9dab9f'; ctx.font = mono(10); ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('PROZESSGRÖSSE →', P.x1, P.y1 + 18);
    ctx.save(); ctx.translate(P.x0 - 12, P.y0); ctx.rotate(-Math.PI / 2); ctx.fillText('QUALITÄT →', 0, 0); ctx.restore();
  }

  function drawChaos(a, t) {
    const mxr = F.x + F.w / 2, myr = F.y + F.h / 2;
    if (!found) {
      ctx.lineWidth = 1;
      for (let i = 0; i < wires.length; i++) {
        const [i1, i2, u, v] = wires[i], p = points[i1], q = points[i2];
        ctx.globalAlpha = a * 0.14; ctx.strokeStyle = HEX[p.col];
        ctx.beginPath(); ctx.moveTo(p.x, p.y);
        ctx.bezierCurveTo(p.x + u * 240, p.y + v * 200, q.x - v * 220, q.y + u * 240, q.x, q.y);
        ctx.stroke();
      }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = sans(small ? 12 : 15);
      ctx.fillStyle = '#dfe9e0';
      for (const w of words) {
        ctx.globalAlpha = a * 0.2;
        ctx.fillText(w.text, F.x + w.u * F.w + Math.sin(clock * 0.6 + w.ph) * 7, F.y + w.v * F.h + Math.cos(clock * 0.5 + w.ph) * 6);
      }
    } else {
      const k = clamp((t - foundAt) / 0.8), [rx, ry] = ringRadius();
      const g = ctx.createRadialGradient(mxr, myr, 0, mxr, myr, rx);
      g.addColorStop(0, 'rgba(194,249,112,.16)'); g.addColorStop(1, 'rgba(194,249,112,0)');
      ctx.globalAlpha = a * k; ctx.fillStyle = g; ctx.fillRect(F.x, F.y, F.w, F.h);
      ctx.strokeStyle = 'rgba(194,249,112,.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(mxr, myr, rx * 1.02 * k, ry * 1.02 * k, 0, 0, TAU); ctx.stroke();
      if (k < 1) { ctx.globalAlpha = a * (1 - k); ctx.lineWidth = 4; ctx.strokeStyle = '#c2f970'; ctx.beginPath(); ctx.arc(mxr, myr, 30 + k * F.w * 0.6, 0, TAU); ctx.stroke(); }
    }
  }

  function drawLens(a) {
    if (found) return;
    const x = F.x + lens.x, y = F.y + lens.y, tx = F.x + target.u * F.w, ty = F.y + target.v * F.h;
    const Z = 1.7;
    const tint = signal > 0.72 ? LIME : signal > 0.4 ? CYAN : WHITE;
    /* Griff */
    ctx.globalAlpha = a; ctx.lineCap = 'round';
    const h0 = R * 0.74, h1 = R * 1.5;
    ctx.strokeStyle = '#0a100e'; ctx.lineWidth = R * 0.24; line(x + h0, y + h0, x + h1 * 0.93, y + h1 * 0.93);
    ctx.strokeStyle = '#3d4d45'; ctx.lineWidth = R * 0.19; line(x + h0, y + h0, x + h1 * 0.93, y + h1 * 0.93);
    ctx.strokeStyle = '#c2f970'; ctx.lineWidth = R * 0.19; line(x + h1 * 0.84, y + h1 * 0.84, x + h1 * 0.93, y + h1 * 0.93);

    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.clip();
    ctx.fillStyle = 'rgba(9,19,16,.93)'; ctx.fillRect(x - R, y - R, R * 2, R * 2);
    const bg = ctx.createRadialGradient(x - R * 0.3, y - R * 0.4, 0, x, y, R);
    bg.addColorStop(0, 'rgba(99,227,255,.14)'); bg.addColorStop(1, 'rgba(99,227,255,.02)');
    ctx.fillStyle = bg; ctx.fillRect(x - R, y - R, R * 2, R * 2);
    /* vergrößerter Ausschnitt */
    ctx.globalCompositeOperation = 'lighter';
    const reach = (R / Z + 8) ** 2;
    for (const list of [dust, points]) {
      for (const p of list) {
        const dx = p.x - x, dy = p.y - y;
        if (dx * dx + dy * dy < reach) glow(p.col, x + dx * Z, y + dy * Z, p.sz * 3.2, Math.min(1, p.al * 1.2) * a);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = sans(small ? 17 : 21, 800);
    for (const w of words) {
      const wx = x + (F.x + w.u * F.w + Math.sin(clock * 0.6 + w.ph) * 7 - x) * Z;
      const wy = y + (F.y + w.v * F.h + Math.cos(clock * 0.5 + w.ph) * 6 - y) * Z;
      if (Math.abs(wx - x) > R + 70 || Math.abs(wy - y) > R + 20) continue;
      ctx.globalAlpha = a * 0.92; ctx.fillStyle = '#eef3ea'; ctx.fillText(w.text, wx, wy);
      const tw = ctx.measureText(w.text).width;
      ctx.globalAlpha = a * 0.75; ctx.strokeStyle = '#ff5141'; ctx.lineWidth = 2; line(wx - tw / 2 - 3, wy + 1, wx + tw / 2 + 3, wy - 1);
    }
    /* verborgene Entscheidung: eine Weggabelung */
    const gx = x + (tx - x) * Z, gy = y + (ty - y) * Z, vis = clamp((signal - 0.5) * 2.4);
    if (vis > 0) {
      ctx.globalCompositeOperation = 'lighter'; glow(LIME, gx, gy, 46, vis * a * 0.8); ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = vis * a; ctx.translate(gx, gy);
      ctx.strokeStyle = '#c2f970'; ctx.lineWidth = 3.5; ctx.lineJoin = 'round';
      ctx.fillStyle = '#0c1411';
      ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(22, 0); ctx.lineTo(0, 22); ctx.lineTo(-22, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#c2f970'; ctx.font = sans(20, 800); ctx.fillText('?', 0, 1.5);
      ctx.font = mono(10); ctx.fillText('ENTSCHEIDUNG', 0, 38);
    }
    ctx.restore();

    /* Fassung */
    ctx.globalAlpha = a;
    const rim = ctx.createLinearGradient(x - R, y - R, x + R, y + R);
    rim.addColorStop(0, '#f4faf0'); rim.addColorStop(0.45, '#63746b'); rim.addColorStop(1, '#c4d3c8');
    ctx.lineWidth = 8; ctx.strokeStyle = rim; ctx.beginPath(); ctx.arc(x, y, R + 2, 0, TAU); ctx.stroke();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(x, y, R - 10, Math.PI * 1.08, Math.PI * 1.45); ctx.stroke();
    ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(tint, 0.3 + signal * 0.5);
    const beat = calm ? 0.5 : (clock * (0.5 + signal * 2.2)) % 1;
    ctx.globalAlpha = a * (1 - beat); ctx.beginPath(); ctx.arc(x, y, R + 9 + beat * 26, 0, TAU); ctx.stroke();
    if (lock > 0.01) { ctx.globalAlpha = a; ctx.lineWidth = 6; ctx.strokeStyle = '#c2f970'; ctx.beginPath(); ctx.arc(x, y, R + 13, -Math.PI / 2, -Math.PI / 2 + TAU * lock); ctx.stroke(); }
    if (demoT < 0.2 && step === 0 && now() < idleUntil) return;
  }

  function drawCheck(a, t) {
    axes(a);
    const clean = suspects.every((s) => s.done);
    const lo = mx(LO), hi = mx(HI);
    hatch(P.x0 + 1, P.y0, lo - P.x0 - 1, P.h, '', a);
    hatch(hi, P.y0, P.x1 - hi, P.h, 'KEINE DATEN', a);
    /* Sieb: Rahmen */
    ctx.globalAlpha = a * 0.7; ctx.strokeStyle = 'rgba(194,249,112,.55)'; ctx.lineWidth = 1;
    ctx.beginPath();
    const n = Math.round(P.w / 22);
    for (let i = 0; i < n; i++) {
      const x = P.x0 + (P.w * i) / n, w = P.w / n;
      ctx.moveTo(x, P.sieve - 7); ctx.lineTo(x + w, P.sieve + 7); ctx.moveTo(x + w, P.sieve - 7); ctx.lineTo(x, P.sieve + 7);
    }
    ctx.stroke();
    ctx.lineWidth = 3; ctx.lineCap = 'round';
    line(P.x0, P.sieve - 9, P.x1, P.sieve - 9); line(P.x0, P.sieve + 9, P.x1, P.sieve + 9);
    ctx.fillStyle = '#9dab9f'; ctx.font = mono(10); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.globalAlpha = a; ctx.fillText('SIEB', P.x0, P.y1 + 18);
    /* Auffangschale */
    ctx.strokeStyle = 'rgba(255,81,65,.45)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(P.x0, P.tray - 14); ctx.lineTo(P.x0 + 8, P.tray + 2); ctx.lineTo(P.x1 - 8, P.tray + 2); ctx.lineTo(P.x1, P.tray - 14); ctx.stroke();
    ctx.fillStyle = '#ff8d82'; ctx.font = mono(9); ctx.textAlign = 'center';
    ctx.fillText('AUSSORTIERT', (P.x0 + P.x1) / 2, P.tray + 17);
    if (clean) {
      const y = P.y0 - 12;
      ctx.strokeStyle = '#c2f970'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(lo, y + 7); ctx.lineTo(lo, y); ctx.lineTo(hi, y); ctx.lineTo(hi, y + 7); ctx.stroke();
      pill('Belegter Bereich', (lo + hi) / 2, y, LIME, a, 11);
    }
  }

  function drawCheckFront(a, t) {
    let n = 0;
    for (const s of suspects) {
      n++;
      if (!s.done) {
        const beat = calm ? 0 : (clock * 0.8 + n * 0.2) % 1;
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(calm ? 0 : clock * 0.9);
        ctx.globalAlpha = a; ctx.strokeStyle = '#ffc04d'; ctx.lineWidth = 2; ctx.setLineDash([5, 5]);
        ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        ctx.restore();
        ctx.globalAlpha = a * (1 - beat) * 0.8; ctx.strokeStyle = '#ffc04d'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(s.x, s.y, 15 + beat * 16, 0, TAU); ctx.stroke();
        continue;
      }
      const age = t - s.doneAt;
      if (s.kind === 'real') {
        ctx.globalAlpha = a; ctx.strokeStyle = '#c2f970'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(s.x, s.y, 12, 0, TAU); ctx.stroke();
        const k = s.silent ? 0 : clamp(4 - age);
        if (k > 0) pill(s.why, s.x, s.y - 30, LIME, a * k);
      } else {
        const slotX = P.x0 + (P.w * (s.slot + 0.5)) / 4;
        /* breit: Grund bleibt an der Schale stehen, schmal: nur kurz */
        if (!small && (s.silent || age > 1.2)) pill(s.why, slotX, P.tray - 30, RED, a * 0.95, 11);
        else if (!s.silent && age < 1.9) pill(s.why, s.x, s.y - 26, RED, a * clamp((1.9 - age) * 3));
      }
    }
  }

  function curvePath(lut, from, to, X, Y) {
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const x = lerp(from, to, i / 120), y = clamp(at(lut, x), -0.3, 1.3);
      if (i) ctx.lineTo(X(x), Y(y)); else ctx.moveTo(X(x), Y(y));
    }
  }
  function strokeCurve(a, X, Y, color) {
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = color;
    for (const [w, k] of [[14, 0.1], [7, 0.2], [2.6, 1]]) { ctx.globalAlpha = a * k; ctx.lineWidth = w; curvePath(curve, LO, HI, X, Y); ctx.stroke(); }
    ctx.globalAlpha = a * 0.45; ctx.lineWidth = 1.5; ctx.setLineDash([3, 5]);
    curvePath(curve, 0, LO, X, Y); ctx.stroke(); curvePath(curve, HI, 1, X, Y); ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawModel(a) {
    axes(a);
    hatch(P.x0 + 1, P.y0, mx(LO) - P.x0 - 1, P.h, '', a);
    hatch(mx(HI), P.y0, P.x1 - mx(HI), P.h, 'KEINE DATEN', a);
    const over = judge.dataset.state === 'over';
    ctx.save();
    ctx.beginPath(); ctx.rect(P.x0, P.y0 - 12, P.w, P.h + 12); ctx.clip();
    ctx.globalAlpha = a * 0.6; ctx.strokeStyle = '#dfe9e0'; ctx.lineWidth = 1.5; ctx.setLineDash([8, 7]);
    curvePath(models[1].lut, LO, HI, mx, my); ctx.stroke(); ctx.setLineDash([]);
    /* Fehler auf neuen Daten */
    ctx.strokeStyle = over ? '#ff5141' : '#ffc04d'; ctx.lineWidth = 2; ctx.globalAlpha = a * 0.8;
    for (const [x, y] of data.test) line(mx(x), my(y), mx(x), my(clamp(at(curve, x), -0.3, 1.3)));
    strokeCurve(a, mx, my, over ? '#ff8d82' : '#c2f970');
    ctx.restore();
    /* Legende */
    const items = [['Training', 0], ['Später gemessen', 1], ['Baseline', 2], ['Modell', 3]];
    ctx.font = sans(small ? 11 : 12, 600); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const widths = items.map(([s]) => ctx.measureText(s).width + 22), gap = small ? 10 : 22;
    const total = widths.reduce((s, w) => s + w, 0) + gap * 3, perRow = total > F.w - 16 ? 2 : 4;
    const rowStart = (i) => F.x + F.w / 2 - (widths.slice(i, i + perRow).reduce((s, w) => s + w, 0) + gap * (perRow - 1)) / 2;
    const rowH = 18;
    let x = 0, y = P.y1 + (small ? 46 : 62) - rowH;
    items.forEach(([label, k], i) => {
      if (i % perRow === 0) { x = rowStart(i); y += rowH; }
      ctx.globalAlpha = a; ctx.lineWidth = 2;
      if (k === 0) { ctx.fillStyle = '#63e3ff'; ctx.beginPath(); ctx.arc(x + 7, y, 4.5, 0, TAU); ctx.fill(); }
      if (k === 1) { ctx.strokeStyle = '#ffc04d'; ctx.beginPath(); ctx.arc(x + 7, y, 4.5, 0, TAU); ctx.stroke(); }
      if (k === 2) { ctx.strokeStyle = '#dfe9e0'; ctx.setLineDash([4, 3]); line(x, y, x + 15, y); ctx.setLineDash([]); }
      if (k === 3) { ctx.strokeStyle = over ? '#ff8d82' : '#c2f970'; ctx.lineWidth = 3; line(x, y, x + 15, y); }
      ctx.fillStyle = '#c5d0c6'; ctx.fillText(label, x + 19, y + 0.5);
      x += widths[i] + gap;
    });
  }

  function drawApp(a) {
    ctx.save();
    ctx.beginPath(); ctx.rect(C.x - 8, C.y - 6, C.w + 16, C.h + 12); ctx.clip();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(194,249,112,.09)'; ctx.fillRect(C.x, cy(SPEC[1]), C.w, cy(SPEC[0]) - cy(SPEC[1]));
    ctx.strokeStyle = 'rgba(194,249,112,.45)'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
    line(C.x, cy(SPEC[1]), C.x + C.w, cy(SPEC[1])); line(C.x, cy(SPEC[0]), C.x + C.w, cy(SPEC[0])); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(194,249,112,.85)'; ctx.font = mono(9); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText('ZIELBEREICH', cx(LO) + 6, cy(SPEC[1]) + 5);
    ctx.strokeStyle = 'rgba(220,240,225,.3)'; line(C.x, C.y + C.h, C.x + C.w, C.y + C.h);
    hatch(C.x, C.y, cx(LO) - C.x, C.h, '', a);
    hatch(cx(HI), C.y, C.x + C.w - cx(HI), C.h, '', a);
    strokeCurve(a, cx, (y) => C.y + C.h - y * C.h, judge.dataset.state === 'over' ? '#ff8d82' : '#c2f970');
    const known = input >= LO && input <= HI, col = appState.dataset.state === 'ok' ? LIME : appState.dataset.state === 'adjust' ? AMBER : RED;
    const x = cx(input), y = cy(at(curve, input));
    ctx.globalAlpha = a; ctx.strokeStyle = HEX[col]; ctx.lineWidth = 1.5; line(x, C.y, x, C.y + C.h);
    if (known) {
      const beat = calm ? 0.3 : (clock * 1.1) % 1;
      ctx.globalCompositeOperation = 'lighter'; glow(col, x, y, 34, a); ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = a; ctx.fillStyle = HEX[col]; ctx.beginPath(); ctx.arc(x, y, 7, 0, TAU); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.globalAlpha = a * (1 - beat); ctx.strokeStyle = HEX[col]; ctx.beginPath(); ctx.arc(x, y, 9 + beat * 18, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }

  function drawParticles(t) {
    ctx.globalCompositeOperation = 'lighter';
    for (const p of dust) if (p.al > 0.02) glow(p.col, p.x, p.y, p.sz * 3, Math.min(1, p.al));
    for (const p of points) if (p.al > 0.02) glow(p.col, p.x, p.y, p.sz * (step === 0 ? 3.6 : 3), p.al * 0.75);
    ctx.globalCompositeOperation = 'source-over';
    for (const p of points) {
      if (p.al < 0.05) continue;
      ctx.globalAlpha = p.al;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.sz * (step === 0 ? 0.75 : 1), 0, TAU);
      if (step === 2 && p.kind === 'test') { ctx.fillStyle = '#0c1411'; ctx.fill(); ctx.lineWidth = 2.2; ctx.strokeStyle = HEX[AMBER]; ctx.stroke(); }
      else { ctx.fillStyle = HEX[p.col]; ctx.fill(); }
    }
  }

  function render(dt) {
    if (!F.w || !sf.w) return;
    const t = now();
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, sf.w, sf.h);
    ctx.save();
    ctx.beginPath(); ctx.rect(F.x, F.y, F.w, F.h); if (!sparks.length) ctx.clip();

    for (let i = 0; i < 4; i++) sceneAlpha[i] = calm || !dt ? (i === step ? 1 : 0) : damp(sceneAlpha[i], i === step ? 1 : 0, i === step ? 4 : 10, dt);
    if (sceneAlpha[0] > 0.01) drawChaos(sceneAlpha[0], t);
    if (sceneAlpha[1] > 0.01) drawCheck(sceneAlpha[1], t);
    if (sceneAlpha[2] > 0.01) drawModel(sceneAlpha[2]);
    if (sceneAlpha[3] > 0.01) drawApp(sceneAlpha[3]);

    for (const p of points) {
      targetPoint(p);
      if (p.kind === 'bad' && p.done && p.from && step === 1 && t - p.doneAt < 1.1) {
        /* Ausreißer fällt durch das Sieb */
        const k = clamp((t - p.doneAt - 0.2) / 0.85);
        p.x = lerp(p.from.x, out.x, ease.inOut(k)); p.y = lerp(p.from.y, out.y, k * k);
        p.al = lerp(1, out.al, k * k); p.col = RED; p.dur = 0;
        if (!p.sparked && p.y > P.sieve - 8) { p.sparked = true; for (let i = 0; i < 12; i++) sparks.push({ x0: p.x, y0: P.sieve, t: 0, life: 0.5, col: LIME, vx: (Math.random() - 0.5) * 150, vy: -Math.random() * 90 }); }
      } else update(p, dt, t);
    }
    for (const p of dust) { targetDust(p); update(p, dt, t); }
    drawParticles(t);

    if (sceneAlpha[1] > 0.01) drawCheckFront(sceneAlpha[1], t);
    if (step === 0 && sceneAlpha[0] > 0.01) drawLens(sceneAlpha[0]);

    /* Stationstor: Lichtschranke fährt beim Wechsel über die Fläche */
    const k = (t - stepAt) / 0.85;
    if (!calm && k > 0 && k < 1) {
      const x = F.x + F.w * ease.inOut(k), a = Math.sin(Math.PI * k);
      const g = ctx.createLinearGradient(x - 90, 0, x, 0);
      g.addColorStop(0, 'rgba(194,249,112,0)'); g.addColorStop(1, 'rgba(194,249,112,.2)');
      ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(x - 90, F.y, 90, F.h);
      ctx.strokeStyle = '#c2f970'; ctx.lineWidth = 2; line(x, F.y, x, F.y + F.h);
    }

    /* Funken und Rückmeldungen */
    ctx.globalCompositeOperation = 'lighter';
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.t += dt;
      if (s.t < 0) continue;
      const u = s.t / s.life;
      if (u >= 1) { sparks.splice(i, 1); continue; }
      if (s.bend !== undefined) {
        const e = ease.inOut(u), mid = 1 - e;
        const x = mid * mid * s.x0 + 2 * mid * e * (s.x0 * 0.6 + s.bend * 60) + e * e * 70;
        const y = mid * mid * s.y0 + 2 * mid * e * (s.y0 + 60 - s.bend * 260) + e * e * 6;
        glow(s.col, x, y, 9 + Math.sin(Math.PI * u) * 5, 1);
      } else glow(s.col, s.x0 + s.vx * s.t, s.y0 + s.vy * s.t + 220 * s.t * s.t, 7, 1 - u);
    }
    ctx.restore();
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  let shownSignal = -1, shownProgress = -1, lensPos = '';
  loop(stage, (dt) => {
    if (!F.w && !measure()) return;
    clock += dt;
    const t = now();
    demoing = autoOn && inView && t > idleUntil && !stage.querySelector(':focus-visible') && !stepBtns.some((b) => b.matches(':focus-visible'));
    if (demoing) demo(dt);

    if (step === 0 && !found) {
      const speed = calm ? 60 : demoing ? 2.6 : 20;
      lens.x = damp(lens.x, lens.tx, speed, dt); lens.y = damp(lens.y, lens.ty, speed, dt);
      const d = Math.hypot(lens.x - target.u * F.w, lens.y - target.v * F.h);
      signal = clamp(1 - (d - R * 0.25) / (Math.max(F.w, F.h) * 0.52));
      lock = clamp(lock + (d < R * 0.68 ? dt / 0.65 : -dt * 2));
      const s = Math.round(signal * signal * 100);
      if (s !== shownSignal) { shownSignal = s; signalBar.style.transform = `scaleX(${s / 100})`; }
      if (lock >= 1) find(!demoing);
      const pos = `${(lens.x - R).toFixed(1)}px ${(lens.y - R).toFixed(1)}px`;
      if (pos !== lensPos) { lensPos = pos; lensBtn.style.translate = pos; }
    }

    const goal = models[deg].lut;
    for (let i = 0; i <= SAMPLES; i++) curve[i] = calm ? goal[i] : damp(curve[i], goal[i], 9, dt);

    const progress = demoing ? clamp(demoT / DEMO_LEN[step]) : 0;
    if (Math.abs(progress - shownProgress) > 0.008) {
      shownProgress = progress;
      stepBtns.forEach((b, i) => b.style.setProperty('--p', i === step ? progress.toFixed(3) : '0'));
    }
    render(dt);
  });

  setDegree(1);
  paintCount(); paintSteps();
  if (measure()) { snap(); render(0); }
  document.fonts?.ready.then(() => { F = { ...F, w: 0 }; if (measure()) render(0); });
}
