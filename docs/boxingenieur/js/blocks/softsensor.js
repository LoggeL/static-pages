/* Softsensor: Extruder im Schnitt, Live-Prognose, Verlauf gegen Laborproben, Split-Vergleich.
   Alle Zahlen sind schematische Beispielwerte aus einem erfundenen, einfachen Modell. */
export default function (root, bx) {
  const { $, $$, clamp, lerp, damp, rand, env } = bx;
  const sceneEl = $('.softsensor-scene', root);

  const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  const SANS = 'Manrope, system-ui, sans-serif';
  const INK = '#eef3ea', MUTED = '#9dab9f', CYAN = '#63e3ff', LIME = '#c2f970', RED = '#ff5141', AMBER = '#ffc04d';
  const TAU = Math.PI * 2;

  const num = (v, d = 1) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
  const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const tint = (c, k) => c.map((v) => (k > 0 ? v + (255 - v) * k : v * (1 + k)));
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const ramp = (stops) => (v) => {
    if (v <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      if (v <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], (v - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
    }
    return stops[stops.length - 1][1];
  };
  const meltRGB = ramp([[165, [88, 34, 36]], [198, [150, 40, 28]], [216, [212, 66, 30]], [231, [255, 116, 36]], [247, [255, 170, 46]], [264, [255, 228, 136]]]);
  const pelletRGB = ramp([[0.8, [236, 244, 244]], [2.6, [240, 237, 214]], [4, [240, 214, 112]], [5.6, [232, 172, 56]], [8.5, [178, 104, 32]]]);
  const NATURAL = [232, 237, 230];

  /* ---------- Prozessmodell (erfunden, aber plausibel) ---------- */
  const BASE = { T: 230, n: 120, s: 0.15 };
  const SPEC = { mfi: { lo: 10, hi: 14, min: 6, max: 20 }, b: { lo: 0, hi: 4, min: 0, max: 9 } };
  const set = { ...BASE }; // Regler
  const act = { ...BASE }; // Prozess folgt mit Trägheit
  const follow = (a, tgt, dt) => {
    a.T = damp(a.T, tgt.T, 0.9, dt);
    a.n = damp(a.n, tgt.n, 2.4, dt);
    a.s = damp(a.s, tgt.s, 0.9, dt);
  };
  const massT = (a) => a.T + 0.09 * (a.n - 120); // Schererwärmung
  function quality(a) {
    const Tm = massT(a);
    const prot = a.s / (a.s + 0.06);
    const D = (Math.exp((Tm - 230) / 16) * Math.pow(120 / a.n, 0.6) * (1 - 0.8 * prot)) / (1 - (0.8 * 0.15) / 0.21);
    return {
      mfi: 12 + 0.085 * (Tm - 230) + 2.2 * (D - 1),
      b: 1 + 1.6 * D + 0.05 * Math.max(0, Tm - 230) + 8 * Math.max(0, a.s - 0.2),
    };
  }
  /* Softsensor = Modellschätzung, also nicht perfekt */
  const estimate = (a, t) => {
    const q = quality(a);
    return {
      mfi: q.mfi + Math.sin(t * 1.7) * 0.13 + Math.sin(t * 4.3 + 1) * 0.06,
      b: Math.max(0.3, q.b + Math.sin(t * 1.3 + 2) * 0.07 + Math.sin(t * 3.7) * 0.03),
    };
  };

  /* ---------- Verlauf & Labor (1 s = 10 min Prozesszeit) ---------- */
  const WINDOW = 48, DELAY = 7, EVERY = 12;
  let simT = 0, lastHist = 0, nextSample = 0;
  const hist = [], labs = [];
  const labOf = (a) => {
    const q = quality(a);
    return { mfi: q.mfi + rand(-0.3, 0.3), b: Math.max(0.3, q.b + rand(-0.18, 0.18)) };
  };
  (function prehistory() {
    const a = { ...BASE }, tgt = { ...BASE };
    let next = -41.6;
    for (let i = 0; i <= 260; i++) {
      const t = -52 + i * 0.2;
      tgt.T = t >= -30 && t < -16 ? 244 : 230; // eine Störung, die das Labor zu spät sieht
      follow(a, tgt, 0.2);
      hist.push({ t, ...estimate(a, t) });
      if (t >= next - 0.001) { labs.push({ t, ...labOf(a), ready: t + DELAY, seen: true }); next += EVERY; }
    }
    nextSample = next;
  })();
  const histAt = (t) => {
    let lo = 0, hi = hist.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (hist[m].t <= t) lo = m; else hi = m - 1; }
    return hist[lo];
  };
  const lastResult = (at = simT) => {
    let r = null;
    for (const l of labs) if (l.ready <= at) r = l;
    return r;
  };

  /* ---------- Szene: Geometrie ---------- */
  let G = null, phase = 0, flowT = 0, travel = 0, beltRun = 0, dirty = 1;
  function layout(w, h) {
    const small = w < 560;
    const axis = h * (small ? 0.385 : 0.39);
    const R = clamp(Math.min(h * 0.118, w * 0.088), 22, 54);
    const wall = R * 0.3;
    const x0 = w * 0.12, x1 = w * (small ? 0.76 : 0.735), L = x1 - x0;
    const dieX = w * (small ? 0.875 : 0.84);
    const top = axis - R - wall, bottom = axis + R + wall;
    const exitY = bottom + 14;
    const beltY = h - (small ? 54 : 60);
    const cutY = Math.min(beltY - 36, exitY + Math.max(52, h * 0.16));
    const hop = { x: x0 + L * 0.13, top: Math.max(10, top - (small ? 74 : 94)), w: small ? 60 : 104, tw: small ? 26 : 40 };
    const nozzle = small ? 7 : 10;
    const chip = { w: small ? 102 : 156, h: small ? 34 : 50 };
    chip.x = w - chip.w - (small ? 8 : 14); chip.y = small ? 10 : 14;
    const lab = { x: small ? 8 : 14, y: bottom + (small ? 30 : 44), w: small ? 116 : 162, h: small ? 46 : 54 };
    lab.y = Math.min(lab.y, beltY - lab.h - 22);
    const pr = small ? 3.2 : 4.3;
    return { w, h, small, axis, R, wall, x0, x1, L, P: R * 1.3, dieX, top, bottom, exitY, beltY, cutY, hop, nozzle, chip, lab, pr, belt0: small ? 14 : 26, belt1: dieX + (small ? 26 : 50) };
  }
  const coreR = (x) => {
    const m = (x - G.x0) / G.L;
    return G.R * (m < 0.3 ? 0.37 : m < 0.68 ? lerp(0.37, 0.66, (m - 0.3) / 0.38) : 0.66);
  };

  /* ---------- Partikel ---------- */
  const feed = Array.from({ length: 84 }, () => ({ u: Math.random(), lane: Math.random() < 0.5 ? -1 : 1, off: Math.random(), k: rand(0.8, 1.15), a: rand(0, 3.14) }));
  const hopperBits = Array.from({ length: 110 }, () => ({ u: Math.random(), v: Math.random(), a: rand(0, 3.14), k: rand(0.85, 1.15) }));
  const streaks = Array.from({ length: 34 }, () => ({ u: Math.random(), lane: Math.random() < 0.5 ? -1 : 1, off: rand(0.15, 0.85), k: rand(0.6, 1.3) }));
  let blobs = [], falling = [], pile = [], samples = [];
  let emitAcc = 0, cutAcc = 0, emitTime = 0;

  const stackY = (x, r) => {
    let level = 0;
    for (const p of pile) if (Math.abs(p.x - x) < r * 1.7) level++;
    return { level, y: G.beltY - r * 0.9 - Math.min(level, 3) * r * 1.3 };
  };

  function particles(dt, mfi, b, Tm) {
    const f = clamp((mfi - 9.5) / 8); // Fließfähigkeit 0..1
    const n = act.n;
    /* Strang / Tropfen */
    const v0 = 16 + n * 0.22;
    const gr = lerp(4, 560, f * f);
    emitTime += dt;
    emitAcc += dt * v0;
    while (emitAcc >= 3.5) {
      emitAcc -= 3.5;
      blobs.push({ y: G.exitY + emitAcc, v: v0, g: gr, f, ph: emitTime - emitAcc / v0, T: Tm, b });
    }
    for (const q of blobs) { q.v += q.g * dt; q.y += q.v * dt; }
    blobs = blobs.filter((q) => q.y < G.cutY);
    /* Granulator */
    cutAcc += dt * (n / 120) * (G.small ? 6.5 : 7.5);
    while (cutAcc >= 1) {
      cutAcc -= 1;
      falling.push({ x: G.dieX + rand(-4, 4), y: G.cutY + 7, vx: rand(-70, 16), vy: rand(20, 80), r: G.pr * rand(0.86, 1.12), c: rgb(pelletRGB(b)), a: rand(0, 3.14), spin: rand(-8, 8) });
    }
    /* Band */
    const vb = 15 + n * 0.11;
    beltRun += vb * dt;
    for (const p of pile) p.x -= vb * dt;
    for (let i = pile.length - 1; i >= 0; i--) {
      if (pile[i].x < G.belt0 + 4) {
        const p = pile[i];
        pile.splice(i, 1);
        falling.push({ ...p, vx: -vb, vy: 0, spin: rand(-4, 4), out: true });
      }
    }
    for (let i = falling.length - 1; i >= 0; i--) {
      const p = falling[i];
      p.vy += 540 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.spin * dt;
      if (p.out) { if (p.y > G.h + 10) falling.splice(i, 1); continue; }
      if (p.y < G.beltY - p.r * 5) continue;
      const s = stackY(p.x, p.r);
      if (p.y >= s.y) {
        let x = p.x, spot = s;
        for (let k = 0; k < 3 && spot.level > 2; k++) { x -= p.r * 2.4; spot = stackY(x, p.r); }
        falling.splice(i, 1);
        pile.push({ x, y: spot.y + rand(-0.8, 0.8), r: p.r, c: p.c, a: rand(-0.6, 0.6) });
      }
    }
  }

  function motion(dt) {
    const rps = (act.n / 120) * 0.75;
    const d = rps * TAU * dt;
    phase += d;
    travel += (d / TAU) * G.P;
    flowT += dt;
  }

  /* Band und Strang vorfüllen – passend zum Verlauf der letzten Sekunden */
  function prewarm() {
    blobs = []; falling = []; pile = []; samples = [];
    const keep = { ...act };
    for (let t = -34; t < 0; t += 1 / 24) {
      const e = histAt(simT + t);
      particles(1 / 24, e.mfi, e.b, massT(keep));
    }
  }

  /* ---------- Szene zeichnen ---------- */
  let sc = null, ctx = null;
  const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  const pill = (x, y, r, a, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, r * 1.22, r * 0.92, a, 0, TAU); ctx.fill(); };
  const text = (str, x, y, { size = 10, font = MONO, weight = 600, color = MUTED, align = 'left', base = 'middle' } = {}) => {
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base;
    ctx.fillText(str, x, y);
  };
  const metal = (y0, y1, a = '#2a3733', b = '#cfdcd5', c = '#6e8279', d = '#202b28') => {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, a); g.addColorStop(0.28, b); g.addColorStop(0.62, c); g.addColorStop(1, d);
    return g;
  };
  function hatched(path, fill = '#22302b', stroke = 'rgba(190,215,200,.2)') {
    ctx.save();
    ctx.fillStyle = fill; ctx.fill(path);
    ctx.clip(path);
    ctx.strokeStyle = stroke; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -G.h; x < G.w + G.h; x += 7) { ctx.moveTo(x, G.h); ctx.lineTo(x + G.h, 0); }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(215,235,222,.42)'; ctx.lineWidth = 1; ctx.stroke(path);
  }

  function drawSignals(Tm) {
    const { small, x0, x1, L, top, chip, hop, axis, R } = G;
    const busY = Math.max(chip.y + chip.h / 2, top - (small ? 30 : 44));
    const motorX = x0 * 0.52;
    const stubs = [
      { x: motorX, y: axis - R - 6, tag: 'SI', val: `${Math.round(act.n)} 1/min`, short: `${Math.round(act.n)}` },
      { x: x0 + L * 0.54, y: top - 10, tag: 'TI', val: `${Math.round(Tm)} °C`, short: `${Math.round(Tm)}°` },
      { x: x1 - L * 0.04, y: top - 10, tag: 'PI', val: `${Math.round(48 + act.n * 0.34 - 1.1 * (Tm - 230))} bar`, short: `${Math.round(48 + act.n * 0.34 - 1.1 * (Tm - 230))}` },
    ];
    const busEnd = chip.x + chip.w * 0.5;
    ctx.save();
    ctx.strokeStyle = 'rgba(99,227,255,.45)'; ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 5]); ctx.lineDashOffset = -flowT * 26;
    ctx.beginPath();
    ctx.moveTo(motorX, busY); ctx.lineTo(busEnd, busY);
    if (busY > chip.y + chip.h) ctx.lineTo(busEnd, chip.y + chip.h);
    for (const s of stubs) { ctx.moveTo(s.x, s.y); ctx.lineTo(s.x, busY); }
    ctx.moveTo(hop.x + hop.tw, hop.top + 12); ctx.lineTo(hop.x + hop.w * 0.95, hop.top + 12); ctx.lineTo(hop.x + hop.w * 0.95, busY);
    ctx.stroke();
    ctx.setLineDash([]);
    /* Datenpakete */
    ctx.fillStyle = CYAN; ctx.shadowColor = CYAN; ctx.shadowBlur = 8;
    stubs.forEach((s, i) => {
      for (let k = 0; k < 2; k++) {
        const u = (flowT * 0.55 + i * 0.27 + k * 0.5) % 1;
        const up = Math.abs(s.y - busY), along = busEnd - s.x, d = u * (up + along);
        const px = d < up ? s.x : s.x + (d - up), py = d < up ? s.y - d : busY;
        ctx.beginPath(); ctx.arc(px, py, 2.2, 0, TAU); ctx.fill();
      }
    });
    ctx.shadowBlur = 0;
    /* Messstellen nach R&I-Art */
    const br = small ? 8 : 11;
    for (const s of stubs) {
      const cy = busY + (s.y - busY) * 0.5;
      ctx.fillStyle = '#0c1411'; ctx.strokeStyle = CYAN; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(s.x, cy, br, 0, TAU); ctx.fill(); ctx.stroke();
      text(s.tag, s.x, cy + 0.5, { size: small ? 8 : 10, color: CYAN, align: 'center', weight: 700 });
      const left = s.tag === 'SI';
      if (!small) text(s.val, left ? s.x : s.x + br + 5, left ? busY - 9 : cy, { size: 10, color: INK, align: left ? 'center' : 'left' });
      else if (!left) text(s.short, s.x + br + 3, cy, { size: 9, color: INK });
    }
    ctx.restore();
    /* Modell-Kachel */
    ctx.save();
    ctx.shadowColor = 'rgba(99,227,255,.55)'; ctx.shadowBlur = 18 + Math.sin(flowT * 4) * 5;
    ctx.fillStyle = '#0e2127'; rr(chip.x, chip.y, chip.w, chip.h, 10); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = CYAN; ctx.lineWidth = 1.3; rr(chip.x, chip.y, chip.w, chip.h, 10); ctx.stroke();
    text('SOFTSENSOR', chip.x + chip.w / 2, chip.y + (small ? 12 : 18), { size: small ? 10 : 13, font: SANS, weight: 800, color: CYAN, align: 'center' });
    text(small ? 'ML-Modell' : 'ML-Modell: MFI & b*', chip.x + chip.w / 2, chip.y + (small ? 25 : 36), { size: small ? 8.5 : 10, color: MUTED, align: 'center' });
  }

  function drawHopper() {
    const { hop, top, pr, small } = G;
    const yb = top, yt = hop.top, yn = yb - (yb - yt) * 0.22;
    const path = new Path2D();
    path.moveTo(hop.x - hop.w / 2, yt); path.lineTo(hop.x + hop.w / 2, yt);
    path.lineTo(hop.x + hop.tw / 2, yn); path.lineTo(hop.x + hop.tw / 2, yb + 2);
    path.lineTo(hop.x - hop.tw / 2, yb + 2); path.lineTo(hop.x - hop.tw / 2, yn);
    path.closePath();
    ctx.save();
    ctx.fillStyle = '#0c1411'; ctx.fill(path);
    ctx.fillStyle = 'rgba(160,200,180,.08)'; ctx.fill(path);
    ctx.clip(path);
    const h = yb - yt, fillTop = yt + h * 0.2;
    const span = yb - fillTop;
    for (const p of hopperBits) {
      const y = fillTop + ((p.v * span + travel * 0.22) % span);
      const k = clamp((y - yn) / (yb - yn));
      const half = lerp(hop.w / 2, hop.tw / 2, clamp((y - yt) / (yn - yt))) - pr;
      const x = hop.x + (p.u * 2 - 1) * half;
      pill(x, y, pr * p.k, p.a + k, p.v > 0.5 ? rgb(NATURAL) : '#cdd5cc');
    }
    /* Nachschub */
    for (let i = 0; i < 4; i++) {
      const u = (flowT * 1.4 + i / 4) % 1;
      pill(hop.x + Math.sin(i * 7) * hop.w * 0.2, yt - 6 + u * u * (fillTop - yt + 12), pr * 0.9, i, rgb(NATURAL));
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(215,235,222,.55)'; ctx.lineWidth = 1.5; ctx.stroke(path);
    /* Stabilisator-Körner */
    const count = Math.round(act.s * 70);
    ctx.fillStyle = LIME;
    for (let i = 0; i < count; i++) {
      const u = (flowT * 0.9 + i * 0.618) % 1;
      const x = hop.x + hop.w * 0.95 - 4 - u * (hop.w * 0.72);
      const y = yt - 8 + u * u * (h * 0.55);
      ctx.fillRect(x + Math.sin(i * 5) * 2, y, 2.4, 2.4);
    }
    if (!small) {
      text('Granulat', hop.x - hop.w / 2 - 7, yt + 14, { align: 'right', color: INK });
      text('+ Stabilisator', hop.x + hop.w * 0.95 + 7, hop.top + 12, { color: LIME });
    }
  }

  function drawBarrel() {
    const { x0, x1, axis, R, wall, top, bottom, hop, small } = G;
    /* Heizbänder */
    const za = hop.x + hop.tw / 2 + 8, zb = x1 - 4, gap = small ? 4 : 7;
    const zw = (zb - za - gap * 3) / 4;
    const offsets = [-42, -22, -8, 0];
    const bh = small ? 7 : 10;
    for (let i = 0; i < 4; i++) {
      const x = za + i * (zw + gap);
      const zt = act.T + offsets[i];
      const c = meltRGB(zt);
      const pulse = 0.34 + 0.1 * Math.sin(flowT * 3 + i) + clamp((act.T - 230) / 90, -0.12, 0.3);
      for (const [y, dir] of [[top, -1], [bottom, 1]]) {
        const g = ctx.createLinearGradient(0, y + dir * bh, 0, y + dir * (bh + 24));
        g.addColorStop(0, rgb(c, pulse)); g.addColorStop(1, rgb(c, 0));
        ctx.fillStyle = g; ctx.fillRect(x - 4, Math.min(y + dir * bh, y + dir * (bh + 24)), zw + 8, 24);
        ctx.fillStyle = rgb(c); rr(x, dir < 0 ? y - bh : y, zw, bh, 3); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,.32)';
        for (let k = x + 6; k < x + zw - 4; k += 8) ctx.fillRect(k, (dir < 0 ? y - bh : y) + 2, 3, bh - 4);
      }
      if (!small) text(`${Math.round(zt)}°`, x + 3, bottom + bh + 10, { color: rgb(tint(c, 0.35)), size: 10 });
    }
    /* Zylinderwand (geschnitten, schraffiert) */
    const upper = new Path2D();
    upper.rect(x0 - 4, top, hop.x - hop.tw / 2 - (x0 - 4), wall);
    upper.rect(hop.x + hop.tw / 2, top, x1 - (hop.x + hop.tw / 2), wall);
    hatched(upper);
    const lower = new Path2D();
    lower.rect(x0 - 4, axis + R, x1 - x0 + 4, wall);
    hatched(lower);
    /* Bohrung */
    ctx.fillStyle = '#070b0a'; ctx.fillRect(x0, axis - R, x1 - x0, R * 2);
    ctx.fillRect(hop.x - hop.tw / 2, top, hop.tw, wall + 1);
  }

  function flights(front) {
    const { x0, x1, axis, R, P, small } = G;
    const th = Math.max(5, R * 0.2), rc = R * 0.965, off = travel % P, N = 14;
    ctx.fillStyle = front
      ? metal(axis - rc, axis + rc, '#53685f', '#eef7f1', '#8ea399', '#35453f')
      : metal(axis - rc, axis + rc, '#18221f', '#46574f', '#2c3934', '#141c19');
    ctx.strokeStyle = front ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.4)';
    ctx.lineWidth = small ? 0.8 : 1.2;
    const a0 = front ? 0 : Math.PI;
    for (let xs = x0 - P * 2 + off; xs < x1; xs += P) {
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const a = a0 + (Math.PI * i) / N;
        ctx.lineTo(xs + (P * a) / TAU, axis - rc * Math.cos(a));
      }
      for (let i = N; i >= 0; i--) {
        const a = a0 + (Math.PI * i) / N;
        ctx.lineTo(xs + (P * a) / TAU + th, axis - rc * Math.cos(a));
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }

  function drawScrew(Tm) {
    const { x0, x1, axis, R, L, P, pr } = G;
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, axis - R, x1 - x0, R * 2); ctx.clip();
    /* Schmelze */
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0.24, rgb(meltRGB(Tm - 45), 0));
    g.addColorStop(0.42, rgb(meltRGB(Tm - 30), 0.5));
    g.addColorStop(0.62, rgb(meltRGB(Tm - 12), 0.95));
    g.addColorStop(1, rgb(meltRGB(Tm), 1));
    ctx.fillStyle = g; ctx.fillRect(x0, axis - R, x1 - x0, R * 2);
    const sh = ctx.createLinearGradient(0, axis - R, 0, axis + R);
    sh.addColorStop(0, 'rgba(0,0,0,.45)'); sh.addColorStop(0.22, 'rgba(0,0,0,0)'); sh.addColorStop(0.78, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.45)');
    ctx.fillStyle = sh; ctx.fillRect(x0, axis - R, x1 - x0, R * 2);
    ctx.fillStyle = rgb(tint(meltRGB(Tm), 0.55), 0.55);
    const m0 = x0 + L * 0.44, ml = x1 - m0;
    for (const s of streaks) {
      const x = m0 + ((s.u * ml + travel * 1.15 * s.k) % ml);
      const cr = coreR(x);
      ctx.beginPath();
      ctx.ellipse(x, axis + s.lane * (cr + s.off * (R - cr)), 6 * s.k, 1.7, 0.18 * s.lane, 0, TAU);
      ctx.fill();
    }
    flights(false);
    /* Kern: Einzug – Kompression – Ausstoß */
    ctx.beginPath();
    for (const m of [0, 0.3, 0.68, 1]) ctx.lineTo(x0 + m * L, axis - coreR(x0 + m * L));
    for (const m of [1, 0.68, 0.3, 0]) ctx.lineTo(x0 + m * L, axis + coreR(x0 + m * L));
    ctx.closePath();
    ctx.fillStyle = metal(axis - R * 0.66, axis + R * 0.66);
    ctx.fill();
    /* Granulat wird mitgenommen und schmilzt */
    const fl = L * 0.62;
    for (const p of feed) {
      const x = x0 + ((p.u * fl + travel) % fl);
      const m = (x - x0) / fl;
      const melt = clamp((m - 0.45) / 0.55);
      const r = pr * p.k * (1 - melt * 0.8);
      if (melt > 0.96) continue;
      const cr = coreR(x), room = Math.max(0, R - cr - r * 2);
      pill(x, axis + p.lane * (cr + r + p.off * room), r, p.a + phase * 0.3 * p.lane, rgb(mix(NATURAL, meltRGB(Tm - 15), Math.pow(melt, 0.7))));
    }
    flights(true);
    ctx.restore();
    ctx.strokeStyle = 'rgba(215,235,222,.3)'; ctx.lineWidth = 1; ctx.strokeRect(x0, axis - R, x1 - x0, R * 2);
  }

  function drawDie(Tm) {
    const { x1, axis, R, top, bottom, exitY, dieX, nozzle, small } = G;
    const o = nozzle + (small ? 8 : 14);
    const body = new Path2D();
    body.moveTo(x1, top); body.lineTo(dieX + o - 12, top); body.quadraticCurveTo(dieX + o, top, dieX + o, top + 12);
    body.lineTo(dieX + o, bottom - 2); body.lineTo(dieX + nozzle + 4, exitY); body.lineTo(dieX - nozzle - 4, exitY);
    body.lineTo(dieX - o, bottom); body.lineTo(x1, bottom); body.closePath();
    hatched(body, '#2a3934');
    const k = (dieX - x1) * 0.45, q = nozzle * 0.8;
    const ch = new Path2D();
    ch.moveTo(x1 - 1, axis - R);
    ch.bezierCurveTo(x1 + k * 0.7, axis - R, x1 + k * 0.5, axis - q, x1 + k, axis - q);
    ch.lineTo(dieX - 2, axis - q);
    ch.quadraticCurveTo(dieX + q, axis - q, dieX + q, axis + q);
    ch.lineTo(dieX + nozzle * 0.62, exitY); ch.lineTo(dieX - nozzle * 0.62, exitY);
    ch.lineTo(dieX - q, axis + q + 6);
    ch.quadraticCurveTo(dieX - q, axis + q, dieX - q - 6, axis + q);
    ch.lineTo(x1 + k, axis + q);
    ch.bezierCurveTo(x1 + k * 0.5, axis + q, x1 + k * 0.7, axis + R, x1 - 1, axis + R);
    ch.closePath();
    ctx.save();
    ctx.shadowColor = rgb(meltRGB(Tm), 0.85); ctx.shadowBlur = 18;
    ctx.fillStyle = rgb(meltRGB(Tm)); ctx.fill(ch);
    ctx.restore();
    ctx.save();
    ctx.clip(ch);
    ctx.strokeStyle = rgb(tint(meltRGB(Tm), 0.6), 0.6); ctx.lineWidth = 2; ctx.setLineDash([7, 11]); ctx.lineDashOffset = -travel * 1.2;
    ctx.beginPath(); ctx.moveTo(x1, axis); ctx.lineTo(dieX - 6, axis); ctx.quadraticCurveTo(dieX, axis, dieX, axis + 8); ctx.lineTo(dieX, exitY); ctx.stroke();
    ctx.restore();
    if (!small) text('Düse', dieX + o + 8, axis, { color: INK });
  }

  function drawMotor() {
    const { x0, axis, R, small } = G;
    const x = small ? 5 : 12, w = x0 - x - 8, y = axis - R - 6, h = R * 2 + 12;
    ctx.fillStyle = metal(y, y + h, '#182420', '#4d635a', '#2b3a35', '#121a18');
    rr(x, y, w, h, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(215,235,222,.35)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,.4)';
    for (let k = y + 8; k < y + h - 6; k += 7) ctx.fillRect(x + 4, k, w - 8, 2);
    const cx = x + w / 2, r = Math.min(w / 2 - 4, R * 0.55);
    ctx.fillStyle = '#0c1411'; ctx.beginPath(); ctx.arc(cx, axis, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = LIME; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, axis, r - 2, 0, TAU);
    for (let i = 0; i < 3; i++) { const a = phase + (i * TAU) / 3; ctx.moveTo(cx, axis); ctx.lineTo(cx + Math.cos(a) * (r - 2), axis + Math.sin(a) * (r - 2)); }
    ctx.stroke();
    ctx.fillStyle = metal(axis - R * 0.3, axis + R * 0.3);
    ctx.fillRect(x + w, axis - R * 0.3, x0 - x - w, R * 0.6);
  }

  function drawStrand(Tm, mfi, b) {
    const { dieX, exitY, cutY, nozzle, small } = G;
    const s = small ? 0.72 : 1;
    const radius = (q) => lerp(nozzle * 0.86, nozzle * 0.4, q.f) * (1 + q.f * q.f * 0.7 * Math.sin(q.ph * 24)) * (s * 0.3 + 0.7);
    const col = (q) => {
      const u = clamp((q.y - exitY) / (cutY - exitY));
      return rgb(mix(mix(meltRGB(q.T), pelletRGB(q.b), 0.12), mix(meltRGB(q.T - 8), pelletRGB(q.b), 0.55), u));
    };
    const xAt = (q) => dieX + Math.sin(q.y * 0.09 + flowT * 8) * q.f * 1.6;
    ctx.save();
    ctx.lineCap = 'round';
    let prev = { y: exitY - 2, f: clamp((mfi - 9.5) / 8), ph: emitTime, T: Tm, b };
    for (let i = blobs.length - 1; i >= 0; i--) {
      const q = blobs[i];
      const d = q.y - prev.y;
      const width = Math.min(radius(prev), radius(q)) * 2 * clamp(1 - (d - 4) / lerp(46, 5, q.f));
      if (width > 0.7) {
        ctx.strokeStyle = col(q); ctx.lineWidth = width;
        ctx.beginPath(); ctx.moveTo(xAt(prev), prev.y); ctx.lineTo(xAt(q), q.y); ctx.stroke();
      }
      prev = q;
    }
    for (const q of blobs) {
      const r = radius(q), stretch = 1 + clamp((q.v - 60) / 260) * 0.7;
      ctx.fillStyle = col(q);
      ctx.beginPath(); ctx.ellipse(xAt(q), q.y, r / Math.sqrt(stretch), r * stretch, 0, 0, TAU); ctx.fill();
      if (r > 3) { ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(xAt(q) - r * 0.45, q.y - 2, 1.8, 3.4); }
    }
    ctx.restore();
    /* Messer */
    const hubX = dieX + (small ? 17 : 27), rk = small ? 17 : 27;
    ctx.save();
    ctx.translate(hubX, cutY);
    ctx.rotate(-phase * 3.2);
    ctx.fillStyle = '#dbe8e0';
    for (let i = 0; i < 4; i++) {
      ctx.rotate(TAU / 4);
      ctx.beginPath(); ctx.moveTo(0, -3); ctx.quadraticCurveTo(rk * 0.6, -6, rk, 1); ctx.lineTo(0, 3); ctx.fill();
    }
    ctx.fillStyle = '#22302b'; ctx.strokeStyle = LIME; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, small ? 4.5 : 7, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.restore();
    if (!small) text('Granulator', hubX + rk + 7, cutY, { color: INK });
  }

  function drawBelt() {
    const { beltY, belt0, belt1, pr, small } = G;
    const rl = small ? 8 : 11;
    ctx.fillStyle = '#1b2723'; rr(belt0 - rl, beltY, belt1 - belt0 + rl * 2, rl * 2, rl); ctx.fill();
    ctx.strokeStyle = 'rgba(215,235,222,.35)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.strokeStyle = 'rgba(215,235,222,.3)'; ctx.lineWidth = 2; ctx.setLineDash([2, 14]); ctx.lineDashOffset = beltRun;
    ctx.beginPath(); ctx.moveTo(belt0, beltY + 3); ctx.lineTo(belt1, beltY + 3); ctx.stroke();
    ctx.setLineDash([]);
    for (const x of [belt0, (belt0 + belt1) / 2, belt1]) {
      ctx.strokeStyle = 'rgba(215,235,222,.5)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(x, beltY + rl, rl - 3, 0, TAU);
      const a = -beltRun / (rl - 3);
      ctx.moveTo(x - Math.cos(a) * (rl - 3), beltY + rl - Math.sin(a) * (rl - 3)); ctx.lineTo(x + Math.cos(a) * (rl - 3), beltY + rl + Math.sin(a) * (rl - 3));
      ctx.stroke();
    }
    for (const p of pile) pill(p.x, p.y, p.r, p.a, p.c);
    for (const p of falling) {
      if (p.out) ctx.globalAlpha = clamp(1 - (p.y - beltY) / 22);
      pill(p.x, p.y, p.r, p.a, p.c);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    for (const p of pile) ctx.fillRect(p.x - pr * 0.6, p.y - pr * 0.5, 1.5, 1.5);
    if (!small) text('← Pellets: ihre Farbe zeigt den Verlauf', G.lab.x + G.lab.w + 22, beltY - 40, { size: 10 });
  }

  function drawLab(dt) {
    const { lab, small } = G;
    const pending = labs.find((l) => l.ready > simT);
    const last = lastResult();
    ctx.fillStyle = 'rgba(19,30,26,.94)'; rr(lab.x, lab.y, lab.w, lab.h, 10); ctx.fill();
    ctx.strokeStyle = pending ? 'rgba(238,243,234,.7)' : 'rgba(215,235,222,.25)'; ctx.lineWidth = 1.1;
    ctx.setLineDash(pending ? [4, 4] : []); ctx.lineDashOffset = -flowT * 14; ctx.stroke(); ctx.setLineDash([]);
    const fs = small ? 9 : 10.5, pad = small ? 8 : 11;
    text('LABOR', lab.x + pad, lab.y + pad + 3, { size: fs, weight: 800, color: INK, font: SANS });
    if (pending) {
      const k = clamp((simT - pending.t) / DELAY);
      const mins = Math.max(5, Math.round(((pending.ready - simT) * 10) / 5) * 5);
      text(`${mins} min`, lab.x + lab.w - pad, lab.y + pad + 3, { size: fs, color: AMBER, align: 'right' });
      text('Probe wird analysiert', lab.x + pad, lab.y + lab.h / 2 + 3, { size: fs - (small ? 1 : 0.5) });
      ctx.fillStyle = 'rgba(255,255,255,.12)'; rr(lab.x + pad, lab.y + lab.h - 11, lab.w - pad * 2, 4, 2); ctx.fill();
      ctx.fillStyle = AMBER; rr(lab.x + pad, lab.y + lab.h - 11, (lab.w - pad * 2) * k, 4, 2); ctx.fill();
    } else if (last) {
      const age = Math.round(((simT - last.t) * 10) / 5) * 5;
      text(`MFI ${num(last.mfi)} · b* ${num(last.b)}`, lab.x + pad, lab.y + lab.h / 2 + 3, { size: fs, color: INK });
      text(`Probe ist ${Math.floor(age / 60)} h ${String(age % 60).padStart(2, '0')} alt`, lab.x + pad, lab.y + lab.h - 9, { size: fs - 0.5 });
    }
    for (let i = samples.length - 1; i >= 0; i--) {
      const s = samples[i];
      s.t += dt / 1.1;
      if (s.t >= 1) { samples.splice(i, 1); continue; }
      const u = s.t * s.t * (3 - 2 * s.t);
      const x = lerp(s.x, lab.x + lab.w - 10, u), y = lerp(s.y, lab.y + lab.h / 2, u) - Math.sin(u * Math.PI) * 46;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, G.pr + 4, 0, TAU); ctx.stroke();
      pill(x, y, G.pr * 1.15, u * 6, s.c);
    }
  }

  function drawZones() {
    const { x0, L, bottom, small } = G;
    const y = bottom + (small ? 18 : 34);
    const zones = [['Einzug', 0.16], ['Kompression', 0.49], ['Ausstoß', 0.84]];
    for (const [name, m] of zones) text(name, x0 + L * m, y, { size: small ? 8.5 : 10, align: 'center' });
  }

  function drawScene(dt) {
    if (!G || !sc.w) return;
    const e = estimate(act, simT), Tm = massT(act);
    ctx.clearRect(0, 0, G.w, G.h);
    drawSignals(Tm);
    drawBarrel();
    drawScrew(Tm);
    drawHopper();
    drawDie(Tm);
    drawMotor();
    drawStrand(Tm, e.mfi, e.b);
    drawBelt();
    drawZones();
    drawLab(dt);
  }

  sc = bx.fit(sceneEl, (s) => {
    ctx = s.ctx; sc = s;
    G = layout(s.w, s.h);
    prewarm();
    dirty = 1;
  });
  ctx = sc.ctx;

  /* ---------- Zeitverlauf ---------- */
  const trendEl = $('.softsensor-trend-canvas', root);
  const tr = bx.fit(trendEl, () => { dirty = 1; });
  let qKey = 'mfi';
  const yRange = { lo: 7, hi: 19 };

  function drawTrend(dt) {
    const { ctx: c, w, h } = tr;
    if (!w) return;
    const spec = SPEC[qKey];
    const padL = 28, padR = 46, padT = 8, padB = 17;
    const t0 = simT - WINDOW;
    const X = (t) => padL + ((t - t0) / WINDOW) * (w - padL - padR);
    let lo = qKey === 'mfi' ? 8 : 0, hi = qKey === 'mfi' ? 17 : 6;
    for (const p of hist) if (p.t >= t0) { lo = Math.min(lo, p[qKey] - 0.6); hi = Math.max(hi, p[qKey] + 0.6); }
    yRange.lo = dt ? damp(yRange.lo, lo, 6, dt) : lo;
    yRange.hi = dt ? damp(yRange.hi, hi, 6, dt) : hi;
    const Y = (v) => padT + (1 - (v - yRange.lo) / (yRange.hi - yRange.lo)) * (h - padT - padB);
    const label = (s, x, y, color = MUTED, align = 'left', weight = 500, size = 10) => {
      c.font = `${weight} ${size}px ${MONO}`; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(s, x, y);
    };
    c.clearRect(0, 0, w, h);
    /* Gut-Bereich */
    const yTop = Y(spec.hi), yBot = spec.lo > 0 ? Y(spec.lo) : h - padB;
    c.fillStyle = 'rgba(194,249,112,.09)'; c.fillRect(padL, yTop, w - padL - 4, yBot - yTop);
    c.strokeStyle = 'rgba(194,249,112,.45)'; c.lineWidth = 1; c.setLineDash([2, 4]);
    c.beginPath(); c.moveTo(padL, yTop); c.lineTo(w - 4, yTop); if (spec.lo > 0) { c.moveTo(padL, yBot); c.lineTo(w - 4, yBot); } c.stroke();
    c.setLineDash([]);
    label(String(spec.hi), padL - 6, yTop, LIME, 'right');
    label(String(spec.lo), padL - 6, spec.lo > 0 ? yBot : h - padB - 3, LIME, 'right');
    label('gut', padL + 5, yTop + 8, 'rgba(194,249,112,.75)');
    /* Zeitachse */
    c.strokeStyle = 'rgba(220,240,225,.1)';
    for (let k = 0; k <= 4; k++) {
      const x = X(t0 + (WINDOW * k) / 4);
      c.beginPath(); c.moveTo(x, padT); c.lineTo(x, h - padB); c.stroke();
      label(k === 4 ? 'jetzt' : `−${8 - k * 2} h`, x, h - 7, k === 4 ? INK : MUTED, k === 0 ? 'left' : 'center');
    }
    c.save();
    c.beginPath(); c.rect(padL, 0, w - padL, h - padB + 2); c.clip();
    const pts = hist.filter((p) => p.t >= t0 - 0.5);
    pts.push({ t: simT, ...estimate(act, simT) });
    /* Blindflug: Abstand zwischen letztem Laborwert und Softsensor */
    const known = [];
    let li = -1;
    for (const p of pts) {
      while (li + 1 < labs.length && labs[li + 1].ready <= p.t) li++;
      known.push(li >= 0 ? labs[li][qKey] : null);
    }
    c.fillStyle = 'rgba(255,81,65,.22)';
    for (let i = 1; i < pts.length; i++) {
      if (known[i - 1] === null) continue;
      c.beginPath();
      c.moveTo(X(pts[i - 1].t), Y(pts[i - 1][qKey])); c.lineTo(X(pts[i].t), Y(pts[i][qKey]));
      c.lineTo(X(pts[i].t), Y(known[i - 1])); c.lineTo(X(pts[i - 1].t), Y(known[i - 1]));
      c.fill();
    }
    c.strokeStyle = 'rgba(238,243,234,.72)'; c.lineWidth = 1.4; c.setLineDash([5, 4]);
    c.beginPath();
    for (let i = 1; i < pts.length; i++) {
      if (known[i] === null) continue;
      if (known[i - 1] === null) c.moveTo(X(pts[i].t), Y(known[i]));
      else { c.lineTo(X(pts[i].t), Y(known[i - 1])); c.lineTo(X(pts[i].t), Y(known[i])); }
    }
    c.stroke(); c.setLineDash([]);
    /* Softsensor */
    c.strokeStyle = CYAN; c.lineWidth = 2.6; c.lineJoin = 'round'; c.shadowColor = CYAN; c.shadowBlur = 9;
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(X(p.t), Y(p[qKey])) : c.moveTo(X(p.t), Y(p[qKey]))));
    c.stroke(); c.shadowBlur = 0;
    /* Laborproben */
    for (const l of labs) {
      if (l.ready > simT) {
        const x = X(l.t), y = Y(histAt(l.t)[qKey]);
        c.strokeStyle = 'rgba(238,243,234,.35)'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 8, 0, TAU); c.stroke();
        c.strokeStyle = AMBER; c.beginPath(); c.arc(x, y, 8, -Math.PI / 2, -Math.PI / 2 + TAU * clamp((simT - l.t) / DELAY)); c.stroke();
        label('?', x, y + 0.5, INK, 'center', 800, 10);
        continue;
      }
      const x = X(l.t), xr = X(l.ready), y = Y(l[qKey]);
      const fresh = clamp(1 - (simT - l.ready) / 0.8);
      c.strokeStyle = `rgba(238,243,234,${0.28 + fresh * 0.6})`; c.lineWidth = 1;
      c.beginPath(); c.moveTo(x, y); c.lineTo(xr, y); c.moveTo(xr - 5, y - 3.5); c.lineTo(xr, y); c.lineTo(xr - 5, y + 3.5); c.stroke();
      c.fillStyle = '#fff'; c.strokeStyle = '#0c1411'; c.lineWidth = 2;
      c.beginPath(); c.arc(x, y, 5 + fresh * 4, 0, TAU); c.fill(); c.stroke();
    }
    c.restore();
    /* Jetzt-Wert */
    const now = pts[pts.length - 1][qKey];
    const bad = now > spec.hi || now < spec.lo;
    const x = X(simT), y = Y(now), col = bad ? RED : CYAN;
    c.fillStyle = col; c.globalAlpha = 0.25; c.beginPath(); c.arc(x, y, 8 + Math.sin(flowT * 5) * 2, 0, TAU); c.fill(); c.globalAlpha = 1;
    c.beginPath(); c.arc(x, y, 4, 0, TAU); c.fill();
    label(num(now), x + 11, clamp(y, 9, h - padB - 7), col, 'left', 800, 12);
  }

  /* ---------- Split: Datenleckage sichtbar machen ---------- */
  const splitEl = $('.softsensor-split-canvas', root);
  const splitBox = $('.softsensor-split', root);
  const N = 44;
  const series = Array.from({ length: N }, (_, i) => {
    const noise = Math.sin(i * 12.9898) * 43758.5453;
    return 12 + 0.9 * Math.sin(i / 4.6) + 0.45 * Math.sin(i / 2.1 + 1) + (noise - Math.floor(noise) - 0.5) * 0.35 + Math.max(0, i - 31) * 0.24;
  });
  const SETS = {
    random: new Set([3, 6, 10, 13, 18, 22, 25, 29, 34, 37, 40]),
    time: new Set(Array.from({ length: 11 }, (_, k) => N - 11 + k)),
  };
  /* Einfaches Modell über die Zeit: nächste Trainingsnachbarn mitteln. Kennt nur Trainingspunkte. */
  function fitSplit(test) {
    const pred = series.map((_, i) => {
      let a = i - 1, b = i + 1;
      while (a >= 0 && test.has(a)) a--;
      while (b < N && test.has(b)) b++;
      if (b >= N) return (series[a] + series[a - 1] + series[a - 2]) / 3; // Zukunft: nichts dahinter
      if (a < 0) return series[b];
      return lerp(series[a], series[b], (i - a) / (b - a));
    });
    let sum = 0;
    for (const i of test) sum += Math.abs(pred[i] - series[i]);
    return { pred, err: sum / test.size };
  }
  const FITS = { random: fitSplit(SETS.random), time: fitSplit(SETS.time) };
  let split = 'random', errShown = FITS.random.err, timeMix = 0;
  const dots = series.map((_, i) => ({ k: SETS.random.has(i) ? 1 : 0, pred: FITS.random.pred[i], wait: 0 }));
  const sp = bx.fit(splitEl, () => { dirty = 1; });
  const errEl = $('[data-err]', root), verdictEl = $('[data-verdict]', root), whyEl = $('[data-why]', root);
  let errText = '';

  function drawSplit(dt) {
    const test = SETS[split], fitted = FITS[split];
    errShown = dt ? damp(errShown, fitted.err, 7, dt) : fitted.err;
    timeMix = dt ? damp(timeMix, split === 'time' ? 1 : 0, 8, dt) : split === 'time' ? 1 : 0;
    const t = num(errShown);
    if (t !== errText) { errText = t; errEl.textContent = t; }
    const { ctx: c, w, h } = sp;
    if (!w) return;
    const lo = 10, hi = 16;
    const X = (i) => 5 + (i / (N - 1)) * (w - 10);
    const Y = (v) => h - 4 - ((v - lo) / (hi - lo)) * (h - 16);
    c.clearRect(0, 0, w, h);
    if (timeMix > 0.01) {
      const x = X(N - 11.5);
      c.fillStyle = `rgba(255,192,77,${0.12 * timeMix})`; c.fillRect(x, 0, w - x, h);
      c.strokeStyle = `rgba(255,192,77,${0.8 * timeMix})`; c.lineWidth = 1.2; c.setLineDash([3, 3]);
      c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); c.setLineDash([]);
      c.globalAlpha = timeMix;
      c.font = `700 9.5px ${MONO}`; c.textBaseline = 'top'; c.textAlign = 'right'; c.fillStyle = CYAN; c.fillText('Vergangenheit: Training', x - 6, 1);
      c.textAlign = 'left'; c.fillStyle = AMBER; c.fillText('Zukunft: Test', x + 6, 1);
      c.globalAlpha = 1;
    }
    if (timeMix < 0.99) {
      c.globalAlpha = 1 - timeMix;
      c.font = `700 9.5px ${MONO}`; c.textBaseline = 'top'; c.textAlign = 'left'; c.fillStyle = CYAN; c.fillText('● Training', 4, 1);
      c.fillStyle = AMBER; c.fillText('○ Test   ◆ Prognose', 74, 1);
      c.globalAlpha = 1;
    }
    for (let i = 0; i < N; i++) {
      const d = dots[i];
      if (d.wait > 0) d.wait -= dt || 1;
      else {
        d.k = dt ? damp(d.k, test.has(i) ? 1 : 0, 11, dt) : test.has(i) ? 1 : 0;
        d.pred = dt ? damp(d.pred, fitted.pred[i], 9, dt) : fitted.pred[i];
      }
      const x = X(i), y = Y(series[i]);
      if (d.k > 0.03) {
        const py = Y(lerp(series[i], d.pred, d.k));
        c.strokeStyle = `rgba(255,81,65,${d.k})`; c.lineWidth = 2.4;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x, py); c.stroke();
        c.fillStyle = `rgba(255,192,77,${d.k})`;
        c.beginPath(); c.moveTo(x, py - 3.4); c.lineTo(x + 3.4, py); c.lineTo(x, py + 3.4); c.lineTo(x - 3.4, py); c.fill();
        c.strokeStyle = `rgba(255,192,77,${d.k})`; c.lineWidth = 1.6;
        c.beginPath(); c.arc(x, y, 3.4, 0, TAU); c.stroke();
      }
      if (d.k < 0.97) {
        c.fillStyle = `rgba(99,227,255,${1 - d.k})`;
        c.beginPath(); c.arc(x, y, 2.7, 0, TAU); c.fill();
      }
    }
  }

  function setSplit(mode) {
    if (mode === split) return;
    split = mode;
    dots.forEach((d, i) => { d.wait = env.reducedMotion ? 0 : i * 0.006; });
    $$('[data-split]', root).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.split === mode)));
    splitBox.classList.toggle('is-time', mode === 'time');
    verdictEl.textContent = mode === 'time' ? 'ehrlich – so wird es im Betrieb' : 'zu schön, um wahr zu sein';
    whyEl.textContent = mode === 'time'
      ? 'Getestet wird auf der Zukunft, wie im echten Einsatz. Die Drift fällt jetzt auf.'
      : 'Zeitliche Nachbarn liegen im Training – das Modell spickt. Das ist Datenleckage.';
    if (paused) { errShown = FITS[mode].err; dots.forEach((d) => { d.wait = 0; }); }
    dirty = 1;
    bx.sfx('tick');
  }
  $$('[data-split]', root).forEach((b) => b.addEventListener('click', () => setSplit(b.dataset.split)));

  /* ---------- Anzeigen ---------- */
  const stage = $('.softsensor-stage', root);
  const alertEl = $('[data-alert]', root), modeEl = $('[data-mode]', root), hintEl = $('.softsensor-hint', root);
  const rateEl = $('[data-rate]', root), swatch = $('.softsensor-swatch', root);
  const outs = ['mfi', 'b'].map((key) => {
    const el = $(`[data-out="${key}"]`, root);
    return { key, el, val: $('[data-val]', el), status: $('[data-status]', el), mark: $('.softsensor-gauge i', el), state: 'ok', text: '' };
  });
  let touched = false, uiAcc = 1, alertText = '';

  function readouts() {
    const e = estimate(act, simT);
    for (const o of outs) {
      const spec = SPEC[o.key], v = e[o.key];
      const t = num(v);
      if (t !== o.text) {
        o.text = t; o.val.textContent = t;
        o.mark.style.setProperty('--pos', `${(clamp((v - spec.min) / (spec.max - spec.min)) * 100).toFixed(1)}%`);
      }
      /* kleine Hysterese, damit der Status an der Grenze nicht flattert */
      const m = o.state === 'ok' ? 0.06 : -0.06;
      const state = v > spec.hi + m ? 'hi' : v < spec.lo - m ? 'lo' : 'ok';
      if (state !== o.state) {
        const was = o.state;
        o.state = state;
        o.el.classList.toggle('is-warn', state !== 'ok');
        o.status.textContent = state === 'ok' ? 'Im Gut-Bereich' : o.key === 'b' ? 'Zu gelb' : state === 'hi' ? 'Zu flüssig' : 'Zu zäh';
        if (touched) {
          if (state !== 'ok') { bx.sfx('buzz', 0.6); bx.shake(o.el, 5); }
          else if (was !== 'ok') {
            bx.sfx('success', 0.7);
            const r = o.el.getBoundingClientRect();
            bx.burst(r.left + r.width / 2, r.top + r.height / 2, { count: 18, power: 0.6, color: LIME });
          }
        }
      }
    }
    const warn = outs.some((o) => o.state !== 'ok');
    stage.classList.toggle('is-warn', warn);
    swatch.style.setProperty('--swatch', rgb(pelletRGB(e.b)));
    const last = lastResult();
    const lastBad = last && ['mfi', 'b'].some((k) => last[k] > SPEC[k].hi + 0.1 || last[k] < SPEC[k].lo - 0.1);
    let msg, cls = '';
    if (warn && !lastBad) { msg = 'Softsensor meldet Abweichung – im Labor sieht noch alles gut aus.'; cls = 'is-warn'; }
    else if (warn) { msg = 'Außerhalb der Spezifikation: jetzt nachregeln.'; cls = 'is-warn'; }
    else if (lastBad) { msg = 'Prozess wieder gut – das Labor meldet noch den alten Fehler.'; cls = 'is-late'; }
    else msg = 'Softsensor: Wert sofort. Labor (im Beispiel): nach rund 70 Minuten.';
    if (msg !== alertText) { alertText = msg; alertEl.textContent = msg; alertEl.className = `softsensor-alert ${cls}`; }
  }

  /* ---------- Regler ---------- */
  const ctls = Object.fromEntries(['T', 'n', 's'].map((key) => {
    const el = $(`[data-ctl="${key}"]`, root);
    return [key, { input: $('input', el), out: $('output', el) }];
  }));
  const fmt = { T: (v) => `${Math.round(v)} °C`, n: (v) => `${Math.round(v)} 1/min`, s: (v) => `${num(v, 2)} %` };
  function paintControl(key, v, moveThumb = true) {
    const { input, out } = ctls[key];
    if (moveThumb) input.value = v;
    input.style.setProperty('--fill', `${((v - input.min) / (input.max - input.min)) * 100}%`);
    input.setAttribute('aria-valuetext', fmt[key](v));
    out.textContent = fmt[key](v);
    if (key === 'n') rateEl.textContent = `≈ ${Math.round(v * 0.42)} kg/h`;
  }

  /* ---------- Auto-Demo ---------- */
  const SCRIPT = [
    [6, { T: 246 }, 'zu heiß'], [17, { T: 230 }, 'korrigiert'],
    [28, { s: 0.02 }, 'Stabilisator fehlt'], [40, { s: 0.15 }, 'korrigiert'],
    [50, { T: 210 }, 'zu kalt'], [61, { T: 230 }, 'korrigiert'],
    [72, { n: 205 }, 'mehr Durchsatz'], [83, { n: 120 }, 'Sollwerte'],
  ];
  const CYCLE = 92;
  let autoT = 0, autoI = 0;
  const tween = { ...BASE }; // Reglerstellung der Demo gleitet
  function auto(dt) {
    if (touched) return;
    autoT += dt;
    if (autoI < SCRIPT.length && autoT >= SCRIPT[autoI][0]) {
      const [, change, label] = SCRIPT[autoI++];
      Object.assign(tween, change);
      modeEl.textContent = `Auto-Demo · ${label}`;
    }
    if (autoT >= CYCLE) { autoT = 0; autoI = 0; }
    for (const k of ['T', 'n', 's']) {
      if (Math.abs(set[k] - tween[k]) < 1e-4) continue;
      set[k] = damp(set[k], tween[k], 5, dt);
      if (Math.abs(set[k] - tween[k]) < (k === 's' ? 0.002 : 0.3)) set[k] = tween[k];
      paintControl(k, set[k]);
    }
  }
  function userTouched() {
    if (!touched) {
      touched = true;
      modeEl.textContent = 'Sie steuern';
      modeEl.classList.add('is-user');
      outs.forEach((o) => o.status.setAttribute('aria-live', 'polite'));
    }
  }

  /* ---------- Zeit ---------- */
  function takeSample() {
    labs.push({ t: simT, ...labOf(act), ready: simT + DELAY, seen: false });
    if (G && pile.length) {
      const goal = G.lab.x + G.lab.w;
      const p = pile.reduce((a, b) => (Math.abs(b.x - goal) < Math.abs(a.x - goal) ? b : a));
      samples.push({ t: 0, x: p.x, y: p.y, c: p.c });
    }
  }
  function advance(dt) {
    simT += dt;
    follow(act, set, dt);
    if (simT - lastHist >= 0.2) {
      lastHist = simT;
      hist.push({ t: simT, ...estimate(act, simT) });
      while (hist.length && hist[0].t < simT - WINDOW - 6) hist.shift();
    }
    if (simT >= nextSample) { takeSample(); nextSample += EVERY; }
    for (const l of labs) {
      if (!l.seen && l.ready <= simT) { l.seen = true; if (touched) bx.sfx('pop', 0.6); }
    }
    while (labs.length > 1 && labs[1].ready < simT - WINDOW) labs.shift();
  }
  function tick(dt) {
    auto(dt);
    advance(dt);
    motion(dt);
    const e = estimate(act, simT);
    if (G) particles(dt, e.mfi, e.b, massT(act));
  }

  /* Angehalten: jede Eingabe springt ein Stück weiter, ohne Daueranimation */
  let paused = env.reducedMotion;
  const pauseBtn = $('.softsensor-pause', root);
  const paintPause = () => {
    pauseBtn.textContent = paused ? 'Abspielen' : 'Pause';
    pauseBtn.setAttribute('aria-label', paused ? 'Animation abspielen' : 'Animation anhalten');
    if (paused && !touched) modeEl.textContent = 'Angehalten';
    else if (!touched) modeEl.textContent = 'Auto-Demo';
  };
  pauseBtn.addEventListener('click', () => { paused = !paused; paintPause(); dirty = 1; });
  paintPause();
  function settle() {
    if (!paused) return;
    for (let i = 0; i < 24; i++) { advance(0.1); motion(0.1); const e = estimate(act, simT); if (G) particles(0.1, e.mfi, e.b, massT(act)); }
    samples = [];
    dirty = 1;
  }

  for (const [key, { input }] of Object.entries(ctls)) {
    input.addEventListener('input', () => {
      userTouched();
      set[key] = Number(input.value);
      paintControl(key, set[key], false);
      settle();
    });
    input.addEventListener('change', () => bx.sfx('tick'));
  }
  $$('[data-preset]', root).forEach((b) => b.addEventListener('click', () => {
    userTouched();
    const [T, n, s] = b.dataset.preset.split(',').map(Number);
    Object.assign(set, { T, n, s });
    for (const k of ['T', 'n', 's']) paintControl(k, set[k]);
    bx.sfx('pop');
    settle();
  }));
  $$('[data-q]', root).forEach((b) => b.addEventListener('click', () => {
    qKey = b.dataset.q;
    $$('[data-q]', root).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const lo = qKey === 'mfi' ? 8 : 0;
    yRange.lo = lo; yRange.hi = qKey === 'mfi' ? 17 : 6;
    bx.sfx('tick');
    dirty = 1;
  }));

  /* ---------- Direkt anfassen: Schnecke = Drehzahl, Heizung = Temperatur ---------- */
  const zoneAt = (x, y) => {
    if (!G || x < G.x0 - 10 || x > G.x1 + 10) return null;
    const d = Math.abs(y - G.axis);
    if (d < G.R * 0.92) return 'n';
    if (d < G.R + G.wall + 30) return 'T';
    return null;
  };
  let grab = null;
  sceneEl.addEventListener('pointermove', (e) => {
    if (grab) return;
    const r = sceneEl.getBoundingClientRect();
    sceneEl.style.cursor = zoneAt(e.clientX - r.left, e.clientY - r.top) ? 'ew-resize' : '';
  });
  bx.drag(sceneEl, {
    start(s) {
      const key = zoneAt(s.x, s.y);
      if (!key) return false;
      grab = { key, from: set[key], moved: false };
      return true;
    },
    move(s) {
      if (!grab || (!grab.moved && Math.abs(s.tx) < 5)) return;
      grab.moved = true;
      userTouched();
      hintEl?.classList.add('is-done');
      const { key } = grab;
      const input = ctls[key].input;
      const span = input.max - input.min;
      set[key] = Math.round(clamp(grab.from + (s.tx / (G.L * 0.8)) * span, +input.min, +input.max));
      paintControl(key, set[key]);
      if (key === 'n') { phase += (s.dx / G.P) * TAU * 0.6; travel += s.dx * 0.6; }
      settle();
      dirty = 1;
    },
    end() { if (grab?.moved) bx.sfx('tick'); grab = null; },
  });

  /* ---------- Schleife ---------- */
  Object.entries(set).forEach(([k, v]) => paintControl(k, v));
  readouts();
  bx.loop(root, (dt) => {
    if (!paused) tick(dt);
    else if (!dirty) return;
    drawScene(paused ? 0 : dt);
    drawTrend(paused ? 0 : dt);
    drawSplit(paused ? 0 : dt);
    uiAcc += dt;
    if (paused || uiAcc > 0.09) { uiAcc = 0; readouts(); }
    dirty = 0;
  });
}
