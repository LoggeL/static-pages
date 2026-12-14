/* Batchanalyse: 3D-Rührkessel + Live-Dashboard. Alles schematisch, frei erfundene Beispieldaten. */
import { createRenderer, Scene, Camera, Mesh, Group, Lines, Points, material, texture, box, cylinder, lathe, torus, tube, merge, transform, plane } from '../lib/gl.js';

const END = 240, N = END + 1;
const PHASES = [
  { name: 'Befüllen', a: 0, b: 36 },
  { name: 'Aufheizen', a: 36, b: 84 },
  { name: 'Reaktion', a: 84, b: 180 },
  { name: 'Abkühlen', a: 180, b: 240 },
];
const phaseAt = (t) => (t < 36 ? 0 : t < 84 ? 1 : t < 180 ? 2 : 3);
const WEIGHT = [0.25, 0.5, 1, 0.55];
const TOL = [5, 6.5, 4, 6];
const FAULTS = {
  cool: { name: 'Kühlung fällt aus', flag: 'Kühlung aus', dur: 26, amp: [5, 9, 19, 22] },
  dose: { name: 'Dosierung zu schnell', flag: 'Dosierung 2×', dur: 18, amp: [5, 8, 17, 9] },
  stir: { name: 'Rührer steht', flag: 'Rührer steht', dur: 22, amp: [2, -9, 10, 9] },
};

const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => { x = sat(x); return x * x * (3 - 2 * x); };
const pulse = (t, a, b, e = 3) => smooth((t - a) / e + 0.5) * smooth((b - t) / e + 0.5);
const gauss = (d, s) => Math.exp(-((d / s) ** 2));

/* ---------- Golden Batch (Sollprofile) ---------- */
const goldenT = (t) => (t < 36 ? 22 + (3 * t) / 36 : t < 84 ? 25 + 60 * smooth((t - 36) / 48) : t < 180 ? 85 + 3 * gauss(t - 104, 13) * smooth((t - 84) / 10) : 85 - 53 * smooth((t - 180) / 54));
const tolerance = (t) => { let v = TOL[0]; for (let k = 1; k < 4; k++) v += (TOL[k] - TOL[k - 1]) * smooth((t - PHASES[k].a + 6) / 12); return v; };
const noise = (t) => 0.7 * Math.sin(t * 0.31) + 0.45 * Math.sin(t * 0.83 + 1.7) + 0.3 * Math.sin(t * 1.9 + 0.4);
const goldenDose = (t) => Math.max(pulse(t, 4, 32), pulse(t, 92, 150));
const goldenCool = (t) => Math.max(0.6 * pulse(t, 88, 178, 10) + 0.18 * gauss(t - 106, 14), 0.95 * pulse(t, 183, 226, 9), 0.3 * smooth((t - 222) / 8));
const goldenLevel = (t) => 0.68 * smooth((t - 2) / 32) + 0.12 * sat((t - 92) / 58);

const table = (fn) => Float32Array.from({ length: N }, (_, i) => fn(i));
const sample = (arr, t) => { const i = Math.min(END - 1, Math.max(0, Math.floor(t))), f = Math.min(1, Math.max(0, t - i)); return arr[i] + (arr[i + 1] - arr[i]) * f; };
const de = (v, d = 1) => v.toFixed(d).replace('.', ',').replace('-', '−');

const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export default function (root, bx) {
  const { clamp, lerp, damp, env, $, $$ } = bx;
  const stage = $('#dashboards-stage', root);
  const plot = $('#dashboards-plot', root), chartCanvas = $('#dashboards-chart', root);
  const knob = $('#dashboards-knob', root), tip = $('#dashboards-tooltip', root);
  const range = $('#dashboards-time', root), playBtn = $('#dashboards-play', root), clock = $('#dashboards-clock', root);
  const alertEl = $('#dashboards-alert', root), alertText = $('span', alertEl);
  const gaugeBox = $('#dashboards-gauge', root), qEl = $('#dashboards-q', root), uEl = $('#dashboards-u', root), statusEl = $('#dashboards-status', root);
  const phaseBtns = $$('[data-phase]', root), faultBtns = $$('.dx-fault', root);
  const impact = Object.fromEntries($$('.dx-impact li', root).map((li) => [li.dataset.k, li]));
  const devCells = $$('[data-dev]', root);
  const main = $('.dx-main', root);

  const gold = { T: table(goldenT), tol: table(tolerance), dose: table(goldenDose), cool: table(goldenCool), level: table(goldenLevel) };
  const sim = { T: new Float32Array(N), dose: new Float32Array(N), cool: new Float32Array(N), stir: new Float32Array(N), level: new Float32Array(N), coolOff: new Float32Array(N), q: 97.6, cT: 0, cD: 0, cM: 0, worst: null };
  const bend = new Float32Array(N);

  const S = {
    t: env.reducedMotion ? 130 : 66, playing: !env.reducedMotion, auto: !env.reducedMotion, lap: 0, hold: 0, resumeIn: 0,
    faults: {}, drag: null, hover: null, dirty: true, textStale: false,
  };

  /* ---------- Simulation ---------- */
  function simulate() {
    let pT = 0, pD = 0, pM = 0, worst = null;
    const F = S.faults, per = [null, null, null, null];
    for (let i = 0; i < N; i++) {
      const p = phaseAt(i);
      let dT = 0, dose = gold.dose[i], cool = gold.cool[i], stir = 1, level = gold.level[i], coolOff = 0;
      if (F.cool && i >= F.cool.t0) {
        const { t0, k } = F.cool, d = i - t0, D = FAULTS.cool.dur, A = FAULTS.cool.amp[phaseAt(t0)];
        dT += k * A * (d < D ? 1 - Math.exp(-d / 8) : (1 - Math.exp(-D / 8)) * Math.exp(-(d - D) / 11));
        coolOff = k * smooth(d / 1.5 + 0.5) * smooth((D - d) / 1.5);
      }
      if (F.dose && i >= F.dose.t0) {
        const { t0, k } = F.dose, d = i - t0, D = FAULTS.dose.dur, A = FAULTS.dose.amp[phaseAt(t0)], x = d / 10;
        dT += k * A * x * Math.exp(1 - x);
        dose = lerp(dose, 2.2, k * smooth(d / 1.5 + 0.5) * smooth((D - d) / 1.5));
        level += 0.08 * k * smooth(d / D);
      }
      if (F.stir && i >= F.stir.t0) {
        const { t0, k } = F.stir, d = i - t0, D = FAULTS.stir.dur, A = FAULTS.stir.amp[phaseAt(t0)];
        dT += k * A * (d < D ? (1 - Math.exp(-d / 6)) * (1 + 0.28 * Math.sin(d * 0.9)) : (A > 0 ? 1.25 : 1) * (1 - Math.exp(-D / 6)) * Math.exp(-(d - D) / 7));
        stir = 1 - k * smooth(d / 1.5 + 0.5) * smooth((D - d) / 1.5);
      }
      const T = clamp(gold.T[i] + noise(i) + bend[i] + dT, 12, 121);
      const dev = T - gold.T[i];
      /* Regler: kühlt stärker, wenn es zu warm wird – solange die Kühlung da ist */
      if (p >= 2) cool = clamp(cool + (dev > 0 ? dev * 0.035 : dev * 0.02), 0, 1);
      cool *= 1 - coolOff;
      sim.T[i] = T; sim.dose[i] = dose; sim.cool[i] = cool; sim.stir[i] = stir; sim.level[i] = level; sim.coolOff[i] = coolOff;

      const excess = Math.max(0, Math.abs(dev) - gold.tol[i]);
      pT += WEIGHT[p] * (excess + 0.05 * Math.abs(bend[i] + dT));
      pD += WEIGHT[p] * Math.max(0, dose - gold.dose[i] - 0.02);
      pM += WEIGHT[p] * (1 - stir);
      if (excess > 0.3) {
        const item = { i, p, dev, excess };
        if (!worst || excess * WEIGHT[p] > worst.excess * WEIGHT[worst.p]) worst = item;
        if (!per[p] || excess > per[p].excess) per[p] = item;
      }
    }
    sim.cT = 30 * (1 - Math.exp(-pT / 300));
    sim.cD = Math.min(9, pD * 0.3);
    sim.cM = Math.min(14, pM * 0.5);
    sim.q = clamp(97.6 - sim.cT - sim.cD - sim.cM, 55.5, 99);
    sim.worst = worst; sim.per = per;
    S.dirty = false;
  }

  /* ---------- Texte: Hinweis, Einfluss, Tabelle ---------- */
  let alertKey = '';
  function advice(w) {
    const near = (k) => S.faults[k] && w.i >= S.faults[k].t0 - 2 && w.i <= S.faults[k].t0 + FAULTS[k].dur + 16;
    if (near('cool')) return w.p === 3 ? 'Kühlkreis prüfen – die Abkühlung stockt.' : 'Kühlkreis prüfen, Dosierung stoppen.';
    if (near('dose')) return 'Dosierrate drosseln – Exothermie beachten.';
    if (near('stir')) return 'Rührer prüfen, Dosierung anhalten.';
    const up = w.dev > 0;
    return [
      up ? 'Zulauftemperatur prüfen.' : 'Vorlage anwärmen.',
      up ? 'Aufheizrampe flacher fahren.' : 'Heizleistung prüfen.',
      up ? 'Kühlung erhöhen.' : 'Umsatz könnte unvollständig bleiben – Haltezeit prüfen.',
      up ? 'Kühlrampe prüfen.' : 'Kühlrampe flacher fahren.',
    ][w.p];
  }
  function updateTexts() {
    const w = sim.worst, q = sim.q;
    const state = q >= 92 ? '' : q >= 85 ? 'is-warn' : 'is-bad';
    statusEl.className = `dx-status ${state}`;
    statusEl.textContent = q >= 92 ? 'In Spezifikation' : q >= 85 ? 'Grenzwertig' : 'Außer Spezifikation';
    for (const [k, v] of [['temp', sim.cT], ['dose', sim.cD], ['mix', sim.cM]]) {
      impact[k].style.setProperty('--v', sat(v / 22).toFixed(3));
      impact[k].lastElementChild.textContent = v < 0.15 ? '0' : de(-v);
    }
    let html, cls;
    if (w) {
      cls = q < 85 ? 'is-bad' : 'is-warn';
      html = `<b>${PHASES[w.p].name}, min ${w.i}: ${Math.round(Math.abs(w.dev))}&nbsp;K ${w.dev > 0 ? 'über' : 'unter'} dem Golden Batch.</b> ${advice(w)}`;
    } else if (Object.keys(S.faults).length || bend.some((v) => Math.abs(v) > 1)) {
      cls = 'is-ok';
      html = '<b>Kleine Abweichung, noch im Korridor.</b> Weiter beobachten.';
    } else {
      cls = 'is-ok';
      html = '<b>Batch im Korridor.</b> Kurve anfassen, Zeit scrubben oder eine Störung werfen.';
    }
    if (html !== alertKey) { alertKey = html; alertText.innerHTML = html; }
    alertEl.className = `dx-alert ${cls}`;
    devCells.forEach((td, p) => {
      const d = sim.per[p];
      td.textContent = d ? `${d.dev > 0 ? '+' : '−'}${Math.round(Math.abs(d.dev))} K bei min ${d.i}` : 'im Korridor';
      td.classList.toggle('is-bad', !!d);
      phaseBtns[p].classList.toggle('is-bad', !!d);
    });
    for (const b of faultBtns) b.setAttribute('aria-pressed', String(!!S.faults[b.dataset.fault]));
  }

  /* ---------- Diagramm ---------- */
  let L = 36, Rr = 10, lay = null, chart = null;
  const Y0 = 10, Y1 = 122;
  const X = (t) => L + (t / END) * lay.pw;
  const Y = (T) => lay.top + lay.ph - ((T - Y0) / (Y1 - Y0)) * lay.ph;
  const tOfX = (x) => (lay ? clamp(((x - L) / lay.pw) * END, 0, END) : 0);

  function path(ctx, from, to, fy, cond) {
    /* zeichnet alle Teilstücke zwischen from und to, für die cond(i) wahr ist */
    let open = false;
    const step = (a, b) => {
      if (!cond || cond((a + b) / 2)) {
        if (!open) { ctx.moveTo(X(a), Y(fy(a))); open = true; }
        ctx.lineTo(X(b), Y(fy(b)));
      } else open = false;
    };
    let a = from;
    while (a < to - 1e-6) { const b = Math.min(to, Math.floor(a) + 1); step(a, b); a = b; }
  }
  const tAt = (t) => sample(sim.T, t);
  const outside = (t) => Math.abs(tAt(t) - sample(gold.T, t)) > sample(gold.tol, t);

  function draw(now) {
    const { ctx } = chart;
    if (!lay || !chart.w) return;
    const { w, h, top, ph, lane, pw } = lay, t = S.t, bottom = lay.lane2 + lane;
    ctx.clearRect(0, 0, w, h);
    ctx.lineJoin = ctx.lineCap = 'round';

    /* Phasenflächen */
    const active = phaseAt(t);
    PHASES.forEach((p, k) => {
      ctx.fillStyle = k === active ? 'rgba(99,227,255,.055)' : k % 2 ? 'rgba(238,243,234,.022)' : 'rgba(238,243,234,.006)';
      ctx.fillRect(X(p.a), top, X(p.b) - X(p.a), bottom - top);
      if (k) { ctx.fillStyle = 'rgba(238,243,234,.13)'; ctx.fillRect(Math.round(X(p.a)), top, 1, bottom - top); }
    });
    /* Raster */
    ctx.font = '500 10px ui-monospace, Menlo, monospace';
    ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
    for (let T = 20; T <= 100; T += 20) {
      const y = Math.round(Y(T)) + 0.5;
      ctx.strokeStyle = 'rgba(238,243,234,.085)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(L + pw, y); ctx.stroke();
      ctx.fillStyle = '#819086'; ctx.fillText(String(T), L - 6, y);
    }
    ctx.fillStyle = '#819086'; ctx.fillText('°C', L - 6, Y(116));

    /* Golden-Batch-Korridor */
    const up = (i) => sample(gold.T, i) + sample(gold.tol, i), lo = (i) => sample(gold.T, i) - sample(gold.tol, i);
    ctx.beginPath();
    for (let i = 0; i <= END; i += 2) ctx[i ? 'lineTo' : 'moveTo'](X(i), Y(up(i)));
    for (let i = END; i >= 0; i -= 2) ctx.lineTo(X(i), Y(lo(i)));
    ctx.closePath();
    const g = ctx.createLinearGradient(0, Y(95), 0, Y(20));
    g.addColorStop(0, 'rgba(194,249,112,.22)'); g.addColorStop(1, 'rgba(194,249,112,.13)');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(194,249,112,.45)'; ctx.lineWidth = 1;
    for (const f of [up, lo]) { ctx.beginPath(); path(ctx, 0, END, f); ctx.stroke(); }
    ctx.setLineDash([2, 5]); ctx.strokeStyle = 'rgba(194,249,112,.6)';
    ctx.beginPath(); path(ctx, 0, END, (i) => sample(gold.T, i)); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#c2f970'; ctx.textAlign = 'right'; ctx.font = '700 10px Manrope, system-ui, sans-serif';
    ctx.fillText('GOLDEN BATCH', X(62) - 7, Y(goldenT(62)) - 14);

    /* Abweichungsflächen */
    ctx.fillStyle = 'rgba(255,81,65,.34)';
    for (let i = 0; i < END; i++) {
      const a = sim.T[i], b = sim.T[i + 1];
      for (const [edge, sign] of [[up, 1], [lo, -1]]) {
        const ea = edge(i), eb = edge(i + 1);
        if ((a - ea) * sign <= 0 && (b - eb) * sign <= 0) continue;
        ctx.beginPath();
        ctx.moveTo(X(i), Y(ea)); ctx.lineTo(X(i), Y((a - ea) * sign > 0 ? a : ea));
        ctx.lineTo(X(i + 1), Y((b - eb) * sign > 0 ? b : eb)); ctx.lineTo(X(i + 1), Y(eb));
        ctx.fill();
      }
    }

    /* Ist (durchgezogen) und Prognose (gestrichelt) */
    const stroke = (from, to, cond, col, width, dash) => {
      ctx.beginPath(); path(ctx, from, to, tAt, cond);
      ctx.strokeStyle = col; ctx.lineWidth = width; ctx.setLineDash(dash || []); ctx.stroke(); ctx.setLineDash([]);
    };
    const inside = (i) => !outside(i);
    stroke(0, t, inside, 'rgba(99,227,255,.18)', 9);
    stroke(0, t, outside, 'rgba(255,81,65,.25)', 10);
    stroke(0, t, inside, '#63e3ff', 2.4);
    stroke(0, t, outside, '#ff5141', 2.8);
    stroke(t, END, inside, 'rgba(99,227,255,.6)', 1.8, [5, 5]);
    stroke(t, END, outside, 'rgba(255,81,65,.9)', 2, [5, 5]);

    /* Störungsmarken */
    ctx.font = '700 10px Manrope, system-ui, sans-serif';
    Object.entries(S.faults).forEach(([type, f], n) => {
      const x = X(f.t0), y = top + 8 + n * 19, label = FAULTS[type].flag, tw = ctx.measureText(label).width + 12;
      ctx.strokeStyle = 'rgba(255,81,65,.75)'; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke(); ctx.setLineDash([]);
      const left = x - tw > L;
      ctx.fillStyle = '#ff5141';
      ctx.beginPath(); ctx.roundRect(left ? x - tw : x, y - 8, tw, 16, 4); ctx.fill();
      ctx.fillStyle = '#160302'; ctx.textAlign = 'center';
      ctx.fillText(label, (left ? x - tw : x) + tw / 2, y + 0.5);
    });

    /* größte Abweichung beschriften */
    const wd = sim.worst;
    if (wd) {
      const y = Y(sim.T[wd.i]), label = `${wd.dev > 0 ? '+' : '−'}${Math.round(Math.abs(wd.dev))} K`;
      /* dem Anfasser ausweichen */
      let x = X(wd.i);
      if (Math.abs(x - X(t)) < 46) x = X(t) + (X(t) + 72 < L + pw ? 48 : -48);
      x = clamp(x, L + 22, L + pw - 22);
      const ly = clamp(y + (wd.dev > 0 ? -19 : 19), 9, top + ph - 9);
      ctx.fillStyle = '#ff5141'; ctx.beginPath(); ctx.arc(X(wd.i), y, 4, 0, 7); ctx.fill();
      ctx.fillStyle = '#0c1411'; ctx.strokeStyle = '#ff5141'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(x - 21, ly - 9, 42, 18, 9); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(label, x, ly + 0.5);
    }

    /* Nebenspuren: Dosierung, Kühlung */
    const laneDraw = (y0, title, val, ref, max, bad) => {
      const base = y0 + lane, ly = (v) => base - (v / max) * lane;
      ctx.fillStyle = 'rgba(238,243,234,.14)'; ctx.fillRect(L, base, pw, 1);
      const area = (from, to, fill, line, dash) => {
        if (to <= from) return;
        ctx.beginPath(); ctx.moveTo(X(from), base);
        for (let a = from; ; a = Math.min(to, Math.floor(a) + 1)) { ctx.lineTo(X(a), ly(sample(val, a))); if (a >= to) break; }
        ctx.lineTo(X(to), base); ctx.fillStyle = fill; ctx.fill();
        ctx.beginPath();
        for (let a = from; ; a = Math.min(to, Math.floor(a) + 1)) { ctx[a === from ? 'moveTo' : 'lineTo'](X(a), ly(sample(val, a))); if (a >= to) break; }
        ctx.strokeStyle = line; ctx.lineWidth = 1.5; ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]);
      };
      area(0, t, 'rgba(99,227,255,.2)', '#63e3ff', []);
      area(t, END, 'rgba(99,227,255,.06)', 'rgba(99,227,255,.55)', [4, 4]);
      /* Abweichung rot */
      let any = false;
      for (let i = 0; i < END; i++) {
        if (!bad(i)) continue;
        any = true;
        const lo2 = Math.min(val[i], ref[i]), hi = Math.max(val[i], ref[i]), lo3 = Math.min(val[i + 1], ref[i + 1]), hi3 = Math.max(val[i + 1], ref[i + 1]);
        ctx.fillStyle = 'rgba(255,81,65,.55)';
        ctx.beginPath(); ctx.moveTo(X(i), ly(lo2)); ctx.lineTo(X(i), ly(hi)); ctx.lineTo(X(i + 1), ly(hi3)); ctx.lineTo(X(i + 1), ly(lo3)); ctx.fill();
      }
      ctx.setLineDash([2, 3]); ctx.strokeStyle = 'rgba(194,249,112,.75)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= END; i++) ctx[i ? 'lineTo' : 'moveTo'](X(i), ly(ref[i]));
      ctx.stroke(); ctx.setLineDash([]);
      ctx.font = '600 10px ui-monospace, Menlo, monospace'; ctx.textAlign = 'left';
      ctx.fillStyle = any ? '#ff8a7e' : '#9dab9f';
      ctx.fillText(title, L + 4, y0 - 6);
    };
    laneDraw(lay.lane1, 'DOSIERUNG', sim.dose, gold.dose, 2.3, (i) => sim.dose[i] - gold.dose[i] > 0.15);
    laneDraw(lay.lane2, 'KÜHLUNG', sim.cool, gold.cool, 1.08, (i) => sim.coolOff[i] > 0.3);

    /* Zeitachse */
    ctx.font = '500 10px ui-monospace, Menlo, monospace'; ctx.fillStyle = '#819086';
    for (let m = 0; m <= END; m += 60) {
      ctx.textAlign = m === 0 ? 'left' : m === END ? 'right' : 'center';
      ctx.fillText(m === END ? `${m} min` : String(m), X(m), bottom + 10);
    }

    /* Zeiger */
    const cx = X(t), cy = Y(tAt(t));
    const beam = ctx.createLinearGradient(cx - 26, 0, cx, 0);
    beam.addColorStop(0, 'rgba(99,227,255,0)'); beam.addColorStop(1, 'rgba(99,227,255,.13)');
    ctx.fillStyle = beam; ctx.fillRect(Math.max(L, cx - 26), top, cx - Math.max(L, cx - 26), bottom - top);
    ctx.fillStyle = 'rgba(238,243,234,.8)'; ctx.fillRect(cx - 0.5, top, 1, bottom - top);
    if (!env.reducedMotion && !S.drag) {
      const k = (now % 1.4) / 1.4;
      ctx.strokeStyle = `rgba(99,227,255,${0.7 * (1 - k)})`; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, 10 + k * 16, 0, 7); ctx.stroke();
    }
    /* Einflussbereich beim Verbiegen */
    if (S.drag?.mode === 'bend') {
      const a = X(Math.max(0, S.drag.t - 16)), b = X(Math.min(END, S.drag.t + 16));
      const gr = ctx.createLinearGradient(a, 0, b, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,.1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gr; ctx.fillRect(a, top, b - a, ph);
    }
    /* Maus-Fadenkreuz */
    if (S.hover !== null && !S.drag) {
      ctx.fillStyle = 'rgba(238,243,234,.35)'; ctx.fillRect(X(S.hover) - 0.5, top, 1, bottom - top);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(X(S.hover), Y(tAt(S.hover)), 3.5, 0, 7); ctx.fill();
    }
  }

  /* ---------- Tacho ---------- */
  let gauge = null;
  const needle = { q: 97.6, v: 0, shown: 97.6 };
  function drawGauge() {
    if (!gauge?.w) return;
    const { ctx, w, h } = gauge;
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, r = Math.max(20, Math.min(w / 2 - 20, h - 34)), cy = r + 17;
    const A = (v) => Math.PI * (0.92 + 1.16 * sat((v - 55) / 45));
    const arc = (a, b, rad, col, width) => { ctx.beginPath(); ctx.arc(cx, cy, rad, A(a), A(b)); ctx.strokeStyle = col; ctx.lineWidth = width; ctx.stroke(); };
    ctx.lineCap = 'butt';
    arc(55, 100, r, 'rgba(238,243,234,.08)', 12);
    arc(55, 84.6, r + 11, 'rgba(255,81,65,.75)', 3);
    arc(85.2, 91.7, r + 11, 'rgba(255,192,77,.85)', 3);
    arc(92.3, 100, r + 11, 'rgba(194,249,112,.95)', 3);
    for (let v = 55; v <= 100; v += 5) {
      const a = A(v);
      ctx.strokeStyle = 'rgba(238,243,234,.22)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9)); ctx.lineTo(cx + Math.cos(a) * (r - 13), cy + Math.sin(a) * (r - 13)); ctx.stroke();
    }
    const q = clamp(needle.q, 55, 100), col = sim.q >= 92 ? '#c2f970' : sim.q >= 85 ? '#ffc04d' : '#ff5141';
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.25; arc(55, q, r, col, 17);
    ctx.globalAlpha = 1; arc(55, q, r, col, 10);
    /* Unsicherheit */
    const u = uncertainty();
    ctx.lineCap = 'butt';
    arc(Math.max(55, q - u), Math.min(100, q + u), r, 'rgba(255,255,255,.38)', 10);
    const a = A(q), c = Math.cos(a), s = Math.sin(a);
    ctx.lineCap = 'round'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(cx + c * (r - 15), cy + s * (r - 15)); ctx.lineTo(cx + c * (r + 8), cy + s * (r + 8)); ctx.stroke();
  }
  const uncertainty = () => 0.6 + 4.4 * (1 - S.t / END);

  /* ---------- 3D-Rührkessel ---------- */
  const reactor = buildReactor($('#dashboards-reactor', root), $('#dashboards-gl', root), bx);

  /* ---------- Bedienung ---------- */
  /* Die Auto-Demo soll Screenreader nicht beschallen: Ansagen erst nach der ersten Bedienung */
  alertEl.setAttribute('aria-live', 'off');
  const touched = () => {
    if (!S.auto && alertEl.getAttribute('aria-live') === 'polite') return;
    S.auto = false; alertEl.setAttribute('aria-live', 'polite');
  };
  const setPlaying = (on) => {
    S.playing = on; S.resumeIn = 0;
    playBtn.setAttribute('aria-label', on ? 'Pause' : 'Abspielen');
  };
  setPlaying(S.playing);
  const setTime = (t) => { S.t = clamp(t, 0, END); S.hold = 0; };

  playBtn.addEventListener('click', () => {
    touched();
    if (!S.playing && S.t >= END) setTime(0);
    setPlaying(!S.playing); bx.sfx('tick');
  });
  range.addEventListener('input', () => { touched(); setPlaying(false); setTime(+range.value); });
  phaseBtns.forEach((b, k) => b.addEventListener('click', () => {
    touched(); setTime(PHASES[k].a + (k === 2 ? 14 : 9)); setPlaying(!env.reducedMotion); bx.sfx('tick');
  }));

  /* Verbiegen */
  function startBend(t, clientY) {
    touched(); setPlaying(false);
    S.drag = { mode: 'bend', t, y: clientY, base: bend.slice() };
    setTime(t);
    knob.classList.add('is-on', 'is-used'); chartCanvas.classList.add('is-bending');
    tip.hidden = true; bx.sfx('tick');
  }
  function applyBend(base, t, dK) {
    /* an der Greifstelle bleibt die Temperatur im Bildbereich */
    const here = sample(gold.T, t) + noise(t) + sample(base, t);
    dK = clamp(dK, 14 - here, 118 - here);
    for (let i = 0; i < N; i++) bend[i] = base[i] + dK * gauss(i - t, 11);
    S.dirty = true;
  }
  const moveBend = (clientY) => applyBend(S.drag.base, S.drag.t, ((S.drag.y - clientY) / lay.ph) * (Y1 - Y0));
  function endDrag(e) {
    const d = S.drag;
    if (!d) return;
    S.drag = null;
    knob.classList.remove('is-on'); chartCanvas.classList.remove('is-bending');
    if (d.mode === 'bend') {
      if (e && Math.abs(e.clientY - d.y) > 8) {
        bx.sfx('pop');
        bx.burst(e.clientX, e.clientY, { color: sim.worst ? '#ff5141' : '#63e3ff', count: 16, power: 0.7 });
      }
      S.resumeIn = env.reducedMotion ? 0 : 1.4;
    }
  }

  const local = (e) => { const r = chartCanvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const nearCurve = (x, y) => {
    if (!lay || y > lay.top + lay.ph + 8) return false;
    const reach = env.coarse ? 26 : 18;
    for (let dx = -10; dx <= 10; dx += 5) {
      const t = tOfX(x + dx);
      if (Math.hypot(dx, Y(tAt(t)) - y) < reach) return true;
    }
    return false;
  };
  chartCanvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !lay) return;
    const [x, y] = local(e);
    chartCanvas.setPointerCapture(e.pointerId);
    if (nearCurve(x, y)) startBend(tOfX(x), e.clientY);
    else {
      touched(); setPlaying(false); S.drag = { mode: 'scrub' }; setTime(tOfX(x));
    }
  });
  chartCanvas.addEventListener('pointermove', (e) => {
    if (!lay) return;
    const [x, y] = local(e);
    if (S.drag?.mode === 'bend') moveBend(e.clientY);
    else if (S.drag?.mode === 'scrub') setTime(tOfX(x));
    else if (e.pointerType === 'mouse') {
      chartCanvas.classList.toggle('is-grab', nearCurve(x, y));
      S.hover = x >= L && x <= L + lay.pw ? tOfX(x) : null;
      tip.hidden = S.hover === null;
      if (S.hover !== null) {
        const i = Math.round(S.hover), dev = sim.T[i] - gold.T[i];
        tip.innerHTML = `<em>min ${i} · ${PHASES[phaseAt(i)].name}</em><b>${Math.round(sim.T[i])} °C <em>Soll ${Math.round(gold.T[i])} ± ${Math.round(gold.tol[i])}</em></b><em>Dosierung ${Math.round(sim.dose[i] * 100)} % · Kühlung ${Math.round(sim.cool[i] * 100)} %</em>`;
        tip.style.borderColor = Math.abs(dev) > gold.tol[i] ? '#ff5141' : '';
        const tw = tip.offsetWidth, th = tip.offsetHeight;
        const px = X(S.hover) + 14 + tw > chart.w ? X(S.hover) - tw - 14 : X(S.hover) + 14;
        tip.style.translate = `${Math.max(0, px)}px ${clamp(y - th - 16, 0, chart.h - th - 8)}px`;
      }
    }
  });
  chartCanvas.addEventListener('pointerup', endDrag);
  chartCanvas.addEventListener('pointercancel', () => endDrag());
  chartCanvas.addEventListener('pointerleave', () => { S.hover = null; tip.hidden = true; });
  /* Touch: nur wenn die Kurve gegriffen wird, scrollt die Seite nicht mit */
  let holdScroll = false;
  chartCanvas.addEventListener('touchstart', (e) => {
    const p = e.touches[0], [x, y] = local(p);
    holdScroll = nearCurve(x, y);
  }, { passive: true });
  chartCanvas.addEventListener('touchmove', (e) => { if (holdScroll && e.cancelable) e.preventDefault(); }, { passive: false });

  knob.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !lay) return;
    e.preventDefault();
    knob.focus({ preventScroll: true });
    knob.setPointerCapture(e.pointerId);
    startBend(S.t, e.clientY);
  });
  knob.addEventListener('pointermove', (e) => { if (S.drag?.mode === 'bend') moveBend(e.clientY); });
  knob.addEventListener('pointerup', endDrag);
  knob.addEventListener('pointercancel', () => endDrag());
  knob.addEventListener('keydown', (e) => {
    const k = { ArrowUp: [2, 0], ArrowDown: [-2, 0], ArrowRight: [0, 3], ArrowLeft: [0, -3] }[e.key];
    if (!k) return;
    e.preventDefault(); touched(); setPlaying(false); knob.classList.add('is-used');
    if (k[0]) { applyBend(bend.slice(), S.t, k[0]); bx.sfx('tick'); } else setTime(S.t + k[1]);
  });

  /* ---------- Störungen ---------- */
  const flying = new Set();
  function inject(type, t0, hit) {
    S.faults[type] = { t0: Math.round(t0), k: env.reducedMotion ? 1 : 0 };
    S.dirty = true;
    if (hit) {
      const r = chartCanvas.getBoundingClientRect();
      bx.burst(r.left + X(t0), r.top + Y(sample(sim.T, t0)), { color: '#ff5141', count: 26, power: 1 });
      bx.shake(stage, 7); bx.sfx('buzz');
    }
  }
  function chip(type) {
    const el = document.createElement('p');
    el.className = 'dx-shot'; el.dataset.fault = type; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<i></i>${FAULTS[type].name}`;
    stage.append(el);
    return el;
  }
  function launch(type, t0, from, hit = true) {
    if (!lay) return;
    if (env.reducedMotion || !chart.w) { inject(type, t0, false); return; }
    const sr = stage.getBoundingClientRect(), cr = chartCanvas.getBoundingClientRect(), el = chip(type);
    const w = el.offsetWidth / 2, h = el.offsetHeight / 2;
    const x0 = from.x - sr.left - w, y0 = from.y - sr.top - h;
    const x1 = cr.left - sr.left + X(t0) - w, y1 = cr.top - sr.top + Y(sample(sim.T, t0)) - h;
    const frames = Array.from({ length: 9 }, (_, i) => {
      const k = i / 8;
      return { translate: `${lerp(x0, x1, k)}px ${lerp(y0, y1, k) - Math.sin(k * Math.PI) * 70}px`, rotate: `${(1 - k) * -14}deg`, scale: String(1 + Math.sin(k * Math.PI) * 0.25 - k * 0.35) };
    });
    bx.sfx('whoosh');
    const anim = el.animate(frames, { duration: 380, easing: 'cubic-bezier(.45,.05,.8,.6)', fill: 'forwards' });
    const job = { anim, el };
    flying.add(job);
    anim.onfinish = () => { flying.delete(job); el.remove(); inject(type, t0, hit); };
  }
  /* Antippen: am aktuellen Zeitpunkt – außerhalb des sinnvollen Fensters springt die Zeit zur Reaktion */
  const WINDOW = { cool: [84, 205], dose: [86, 160], stir: [84, 195] };
  function throwNow(type, from) {
    touched();
    /* zweites Antippen nimmt die Störung wieder weg */
    if (S.faults[type]) { delete S.faults[type]; S.dirty = true; bx.sfx('pop'); return; }
    let t0 = S.t;
    const [a, b] = WINDOW[type];
    if (t0 < a || t0 > b) { t0 = 100; setTime(t0 - 4); }
    launch(type, t0, from);
    setPlaying(false); S.resumeIn = env.reducedMotion ? 0 : 0.75;
    if (env.reducedMotion) setTime(t0 + 18);
  }
  faultBtns.forEach((btn) => {
    const type = btn.dataset.fault;
    let ghost = null, start = null, dragged = false;
    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      start = [e.clientX, e.clientY]; dragged = false;
      btn.setPointerCapture(e.pointerId);
    });
    btn.addEventListener('pointermove', (e) => {
      if (!start) return;
      if (!ghost && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 10) { ghost = chip(type); dragged = true; touched(); }
      if (!ghost) return;
      const sr = stage.getBoundingClientRect();
      ghost.style.translate = `${e.clientX - sr.left - ghost.offsetWidth / 2}px ${e.clientY - sr.top - ghost.offsetHeight - 8}px`;
      const cr = chartCanvas.getBoundingClientRect();
      const over = e.clientX > cr.left && e.clientX < cr.right && e.clientY > cr.top && e.clientY < cr.bottom;
      S.hover = over ? tOfX(e.clientX - cr.left) : null;
    });
    const finish = (e, cancelled) => {
      start = null;
      if (!ghost) return;
      ghost.remove(); ghost = null;
      const cr = chartCanvas.getBoundingClientRect();
      const over = e.clientX > cr.left && e.clientX < cr.right && e.clientY > cr.top - 20 && e.clientY < cr.bottom + 20;
      S.hover = null;
      if (cancelled || !over) return;
      const t0 = clamp(tOfX(e.clientX - cr.left), 2, 225);
      launch(type, t0, { x: e.clientX, y: e.clientY - 20 });
      setTime(t0); setPlaying(false); S.resumeIn = 0.6;
    };
    btn.addEventListener('pointerup', (e) => finish(e, false));
    btn.addEventListener('pointercancel', (e) => finish(e, true));
    btn.addEventListener('click', (e) => {
      if (dragged && e.detail) { dragged = false; return; }
      const r = btn.getBoundingClientRect();
      throwNow(type, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    });
  });
  $('#dashboards-reset', root).addEventListener('click', () => {
    touched();
    flying.forEach((j) => { j.anim.onfinish = null; j.el.remove(); }); flying.clear();
    S.faults = {}; bend.fill(0); S.dirty = true;
    setPlaying(!env.reducedMotion); bx.sfx('success');
  });

  /* ---------- Ablauf ---------- */
  const AUTO = ['cool', null, 'dose', null, 'stir', null];
  const cache = new Map();
  const set = (el, v) => { if (cache.get(el) !== v) { cache.set(el, v); el.textContent = v; } };
  const hud = { phase: $('#dashboards-phase', root), jacket: $('#dashboards-jacket', root), temp: $('#dashboards-temp', root), level: $('#dashboards-level', root) };
  let lastBad = false, textTimer = 0;

  function frame(dt, now) {
    for (const f of Object.values(S.faults)) if (f.k < 1) { f.k = Math.min(1, f.k + dt * 2.4); S.dirty = true; }
    if (S.resumeIn > 0 && !S.drag && (S.resumeIn -= dt) <= 0) setPlaying(true);
    if (S.playing && !S.drag) {
      if (S.t >= END) {
        if ((S.hold += dt) > 2.4) {
          S.hold = 0; S.t = 0; S.lap++;
          if (S.auto) { S.faults = {}; S.dirty = true; }
        }
      } else {
        const before = S.t;
        S.t = Math.min(END, S.t + dt * 8);
        const type = AUTO[S.lap % AUTO.length];
        if (S.auto && type && before < 97 && S.t >= 97 && !S.faults[type]) {
          const btn = faultBtns.find((b) => b.dataset.fault === type), r = btn.getBoundingClientRect();
          const onScreen = r.top > 0 && r.bottom < innerHeight;
          if (onScreen) launch(type, 100, { x: r.left + r.width / 2, y: r.top + r.height / 2 }, false);
          else inject(type, 100, false);
        }
      }
    }
    if (S.dirty) {
      simulate();
      textTimer -= dt;
      if (textTimer <= 0) { updateTexts(); textTimer = 0.07; } else S.textStale = true;
    } else if (S.textStale) { S.textStale = false; updateTexts(); }

    /* Tacho */
    needle.v += (sim.q - needle.q) * 130 * dt;
    needle.v *= Math.exp(-13 * dt);
    needle.q += needle.v * dt;
    needle.shown = damp(needle.shown, sim.q, 16, dt);
    set(qEl, de(needle.shown));
    set(uEl, `± ${de(uncertainty())}`);
    const bad = sim.q < 85;
    if (bad && !lastBad) {
      const r = qEl.getBoundingClientRect();
      if (r.top > 0 && r.bottom < innerHeight) bx.burst(r.left + r.width / 2, r.top + r.height / 2, { color: '#ff5141', count: 18, power: 0.8 });
    }
    lastBad = bad;

    /* Zeit, Phase, Anfasser */
    const t = S.t, p = phaseAt(t), T = sample(sim.T, t), dev = T - sample(gold.T, t), out = Math.abs(dev) > sample(gold.tol, t);
    const minute = Math.round(t);
    if (cache.get(range) !== minute) {
      cache.set(range, minute);
      range.value = minute;
      range.style.setProperty('--fill', `${(minute / END) * 100}%`);
      range.setAttribute('aria-valuetext', `Minute ${minute}, ${PHASES[p].name}`);
      set(clock, `min ${String(minute).padStart(3, '0')}`);
    }
    phaseBtns.forEach((b, k) => {
      const v = `${Math.round(sat((t - PHASES[k].a) / (PHASES[k].b - PHASES[k].a)) * 100)}%`;
      if (cache.get(b) !== v) { cache.set(b, v); b.style.setProperty('--p', v); }
      if (k !== p) b.removeAttribute('aria-current');
      else if (!b.hasAttribute('aria-current')) b.setAttribute('aria-current', 'step');
    });
    if (lay) {
      knob.style.transform = `translate(${X(t)}px, ${Y(T)}px)`;
      knob.classList.toggle('is-hot', out);
      knob.classList.toggle('is-left', X(t) < 190);
    }

    /* Reaktorzustand */
    const stir = sample(sim.stir, t), level = sample(sim.level, t), coolOff = sample(sim.coolOff, t);
    const failed = coolOff > 0.5;
    set(hud.phase, PHASES[p].name);
    set(hud.jacket, failed ? 'Kühlung ausgefallen' : stir < 0.5 ? 'Rührer steht' : ['Mantel in Ruhe', 'Mantel heizt', 'Mantel kühlt', 'Mantel kühlt'][p]);
    set(hud.temp, `${Math.round(T)} °C`);
    set(hud.level, `${Math.round(level * 100)} %`);
    hud.temp.parentElement.classList.toggle('is-hot', out);
    hud.phase.parentElement.classList.toggle('is-hot', failed || stir < 0.5);

    draw(now);
    drawGauge();
    reactor.update(dt, now, {
      t, p, T, dev, tol: sample(gold.tol, t), level, stir, failed, dose: sample(sim.dose, t), cool: sample(sim.cool, t),
    });
  }

  simulate();
  updateTexts();
  bx.fit(chartCanvas, (s) => {
    chart = s;
    const cs = getComputedStyle(main);
    L = parseFloat(cs.getPropertyValue('--pl')) || 36; Rr = parseFloat(cs.getPropertyValue('--pr')) || 10;
    const small = s.h < 340, lane = small ? 30 : 38, gap = small ? 15 : 17, axis = 17, top = 10;
    const ph = Math.max(40, s.h - top - 2 * (lane + gap) - axis);
    lay = { w: s.w, h: s.h, top, ph, lane, gap, pw: Math.max(1, s.w - L - Rr), lane1: top + ph + gap, lane2: top + ph + 2 * gap + lane };
    draw(0);
  });
  bx.fit($('canvas', gaugeBox), (s) => { gauge = s; drawGauge(); });
  bx.loop(stage, frame);
}

/* =================================================================== 3D */
function buildReactor(host, canvas, bx) {
  const { env, damp, clamp, rand } = bx;
  const liquidRect = host.querySelector('#dashboards-liquid');
  const R = createRenderer(canvas);
  if (!R) {
    host.classList.add('is-nogl');
    return {
      update(dt, now, s) {
        const h = 200 * s.level;
        liquidRect.setAttribute('y', String(258 - h)); liquidRect.setAttribute('height', String(h));
        liquidRect.setAttribute('fill', s.dev > s.tol ? '#ff5141' : ['#2f8fe0', '#2bbfb0', '#e3a63a', '#b9de57'][s.p]);
      },
    };
  }

  const scene = new Scene({
    sky: '#aecbbf', ground: '#18231f', sun: { dir: [0.45, 0.75, 0.6], color: '#e9f4ec' },
    lights: [
      { position: [-2.6, 0.6, 1.4], color: '#63e3ff', range: 6, intensity: 0.75 },
      { position: [2.6, 1.4, 0.6], color: '#c2f970', range: 6, intensity: 0.5 },
      { position: [0, -0.35, 0], color: '#2bbfb0', range: 2.3, intensity: 1 },
    ],
  });
  const cam = new Camera({ fov: 30, near: 0.1, far: 60 });

  const steel = material({ color: '#9fb4ac', metal: 0.75, shine: 60, spec: 0.8, rim: 0.25, rimColor: '#cfffe8' });
  const dark = material({ color: '#34453f', metal: 0.55, shine: 30, spec: 0.5, rim: 0.3 });
  const accent = material({ color: '#c2f970', emissive: '#3f5a14', shine: 50, spec: 0.6 });
  const add = (geometry, mat, parent = scene) => { const m = new Mesh(geometry, mat); parent.add(m); return m; };
  const ringAt = (y, r, th) => transform(torus(r, th, 64, 10), { position: [0, y, 0], rotation: [Math.PI / 2, 0, 0] });

  /* Boden: Kreise + Lichtschein */
  const glowC = document.createElement('canvas');
  glowC.width = glowC.height = 128;
  const gx = glowC.getContext('2d'), rg = gx.createRadialGradient(64, 64, 4, 64, 64, 64);
  rg.addColorStop(0, 'rgba(255,255,255,.75)'); rg.addColorStop(0.45, 'rgba(255,255,255,.22)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  gx.fillStyle = rg; gx.fillRect(0, 0, 128, 128);
  const glow = add(plane(3.6, 3.6), material({ map: texture(glowC), color: '#2bbfb0', unlit: true, additive: true, depthWrite: false, opacity: 0.6 }));
  glow.position = [0, -1.66, 0]; glow.rotation = [-Math.PI / 2, 0, 0];
  const floor = [];
  for (const r of [0.55, 1.15, 1.45]) {
    for (let i = 0; i < 80; i++) {
      if (r > 1.3 && i % 2) continue;
      const a = (i / 80) * Math.PI * 2, b = ((i + 1) / 80) * Math.PI * 2;
      floor.push(Math.cos(a) * r, -1.64, Math.sin(a) * r, Math.cos(b) * r, -1.64, Math.sin(b) * r);
    }
  }
  scene.add(new Lines({ positions: floor, color: '#c2f970', opacity: 0.2 }));

  /* Gestell, Flansche, Antrieb, Leitungen */
  const legs = [];
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2, x = Math.cos(a) * 0.93, z = Math.sin(a) * 0.93;
    legs.push(transform(cylinder(0.042, 0.042, 1.02, 12), { position: [x, -1.11, z] }), transform(cylinder(0.11, 0.11, 0.05, 20), { position: [x, -1.62, z] }), transform(box(0.11, 0.14, 0.11), { position: [x * 0.98, -0.62, z * 0.98] }));
  }
  add(merge(legs), dark);
  add(merge([ringAt(0.82, 0.915, 0.035), ringAt(-0.72, 0.915, 0.024)]), steel);
  const motor = [
    transform(cylinder(0.21, 0.27, 0.14, 32), { position: [0, 1.22, 0] }),
    transform(box(0.36, 0.22, 0.36), { position: [0, 1.4, 0] }),
    transform(cylinder(0.2, 0.2, 0.42, 32), { position: [0, 1.74, 0] }),
    transform(cylinder(0.11, 0.19, 0.1, 32), { position: [0, 2.0, 0] }),
  ];
  for (let k = 0; k < 4; k++) motor.push(ringAt(1.64 + k * 0.08, 0.205, 0.014));
  add(merge(motor), steel);
  add(ringAt(1.55, 0.215, 0.022), accent);
  const pipe = [
    tube([[-1.14, 1.56, 0], [-0.9, 1.56, 0], [-0.68, 1.56, 0], [-0.56, 1.53, 0], [-0.51, 1.45, 0], [-0.5, 1.32, 0], [-0.5, 1.1, 0]], 0.042, 12),
    transform(cylinder(0.085, 0.085, 0.07, 24), { position: [-0.5, 1.13, 0] }),
    transform(cylinder(0.075, 0.075, 0.05, 24), { position: [-1.14, 1.56, 0], rotation: [0, 0, Math.PI / 2] }),
    tube([[0, -1.1, 0], [0, -1.28, 0], [0.04, -1.37, 0], [0.13, -1.41, 0], [0.5, -1.41, 0], [1.05, -1.41, 0]], 0.05, 12),
    transform(cylinder(0.022, 0.022, 0.14, 10), { position: [-0.82, 1.64, 0] }),
    transform(cylinder(0.022, 0.022, 0.14, 10), { position: [0.5, -1.33, 0] }),
  ];
  add(merge(pipe), steel);
  const valve = add(transform(torus(0.085, 0.018, 32, 8), { rotation: [Math.PI / 2, 0, 0] }), material({ color: '#c2f970', emissive: '#33480f', spec: 0.6 }));
  valve.position = [-0.82, 1.72, 0];
  const valve2 = add(transform(torus(0.085, 0.018, 32, 8), { rotation: [Math.PI / 2, 0, 0] }), dark);
  valve2.position = [0.5, -1.25, 0];

  /* Rührer */
  const stirrer = new Group();
  scene.add(stirrer);
  const blades = [transform(cylinder(0.034, 0.034, 1.98, 16), { position: [0, 0.29, 0] })];
  for (const [y, len, off] of [[-0.68, 0.42, 0], [-0.14, 0.34, Math.PI / 4]]) {
    blades.push(transform(cylinder(0.08, 0.08, 0.12, 20), { position: [0, y, 0] }));
    for (let k = 0; k < 4; k++) {
      const b = transform(box(len, 0.15, 0.026), { position: [0.06 + len / 2, 0, 0], rotation: [0.75, 0, 0] });
      blades.push(transform(b, { position: [0, y, 0], rotation: [0, off + (k * Math.PI) / 2, 0] }));
    }
  }
  add(merge(blades), material({ color: '#e4f2ea', metal: 0.6, shine: 70, spec: 0.9, emissive: '#1a2420' }), stirrer);

  /* Temperaturfühler */
  add(transform(cylinder(0.016, 0.016, 1.5, 8), { position: [0.56, 0.38, 0.3] }), steel);
  const probe = add(cylinder(0.04, 0.04, 0.13, 14), material({ color: '#ffffff', emissive: '#2bbfb0', unlit: true }));
  probe.position = [0.56, -0.42, 0.3];

  /* Flüssigkeit (Mantel + bewegte Oberfläche) */
  const SEG = 56, K = 16, M = 10, RL = 0.865, YB = -1.085;
  const dyn = (cols, rows) => {
    const n = (cols + 1) * (rows + 1), idx = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
    return { positions: new Float32Array(n * 3), normals: new Float32Array(n * 3), uvs: new Float32Array(n * 2), indices: new Uint32Array(idx), version: 1 };
  };
  const bodyG = dyn(SEG, K), topG = dyn(SEG, M);
  const radiusAt = (y) => (y >= -0.72 ? RL : RL * Math.sqrt(Math.max(0, 1 - ((-0.72 - y) / (-0.72 - YB)) ** 2)));
  const bodyMat = material({ color: [0.2, 0.7, 0.7], emissive: [0, 0, 0], opacity: 0.4, doubleSide: true, depthWrite: false, shine: 60, spec: 0.5, rim: 0.9, rimColor: [0.5, 1, 1] });
  const topMat = material({ color: [0.4, 0.9, 0.9], emissive: [0, 0, 0], opacity: 0.66, doubleSide: true, depthWrite: false, shine: 90, spec: 1.6, rim: 0.6, rimColor: [1, 1, 1] });
  const body = add(bodyG, bodyMat), top = add(topG, topMat);

  /* Stromstörer, Kühlschlange, Glasmantel – Reihenfolge = Zeichenreihenfolge */
  const baffles = [];
  for (let k = 0; k < 4; k++) baffles.push(transform(transform(box(0.085, 1.5, 0.018), { position: [0.83, 0.05, 0] }), { rotation: [0, (k * Math.PI) / 2 + 0.3, 0] }));
  add(merge(baffles), material({ color: '#cfe9dc', opacity: 0.28, doubleSide: true, depthWrite: false, spec: 0.8 }));

  const TURNS = 4, helix = (u, r = 0.975) => [Math.cos(u * TURNS * Math.PI * 2) * r, -0.66 + u * 0.6, Math.sin(u * TURNS * Math.PI * 2) * r];
  const coilMat = material({ color: [0.6, 0.6, 0.6], emissive: [0, 0, 0], opacity: 0.45, depthWrite: false, shine: 50, spec: 0.7, rim: 0.3, rimColor: [1, 1, 1] });
  add(tube(Array.from({ length: 221 }, (_, i) => helix(i / 220)), 0.03, 8), coilMat);

  const shell = [];
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * (Math.PI / 2); shell.push([0.9 * Math.sin(a), -0.72 - 0.4 * Math.cos(a)]); }
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * (Math.PI / 2); shell.push([0.9 * Math.cos(a), 0.82 + 0.36 * Math.sin(a)]); }
  add(lathe(shell, 64), material({ color: '#cdf5e4', opacity: 0.075, doubleSide: true, depthWrite: false, shine: 110, spec: 4, rim: 4.2, rimColor: '#c9ffe9' }));
  /* Glanzlinien */
  const sheen = [];
  for (const a of [0.55, 0.66, 2.35]) for (let i = 0; i < shell.length - 1; i++) {
    if (i < 8 || i > 17) continue;
    sheen.push(Math.sin(a) * shell[i][0] * 1.004, shell[i][1], Math.cos(a) * shell[i][0] * 1.004, Math.sin(a) * shell[i + 1][0] * 1.004, shell[i + 1][1], Math.cos(a) * shell[i + 1][0] * 1.004);
  }
  const sheenLines = new Lines({ positions: sheen, color: '#dffff0', opacity: 0.3, additive: true });
  scene.add(sheenLines);

  /* Partikel: Blasen, Tropfen, Wärmeträger im Mantel */
  const points = (n, size, col) => {
    const p = new Points({ positions: new Float32Array(n * 3), color: col, size, opacity: 0.9 });
    p.jitter = 0; p.burst = 0; p.force = 0;
    scene.add(p);
    return p;
  };
  const BUB = env.coarse ? 130 : 210, bubbles = points(BUB, 0.04, '#ffffff');
  const bub = Array.from({ length: BUB }, () => ({ r: Math.sqrt(Math.random()) * 0.78, a: rand(0, 6.283), h: Math.random(), v: rand(0.25, 0.8), on: Math.random() }));
  const DROPS = 46, drops = points(DROPS, 0.075, '#bff4ff');
  const FLOW = 60, flow = points(FLOW, 0.055, '#ffffff');

  /* Kamera: sanftes Pendeln, per Ziehen drehen */
  let theta = 0.35, vel = 0, sway = 0, grabbed = false, lastX = 0;
  canvas.addEventListener('pointerdown', (e) => { grabbed = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!grabbed) return; vel = -(e.clientX - lastX) * 0.01; theta += vel; lastX = e.clientX; });
  const release = () => { grabbed = false; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  const col = hex('#2bbfb0'), coil = hex('#5b6f68');
  let level = null, spin = env.reducedMotion ? 0 : 5, flowPos = 0, phase = 0, drawnLevel = -1, glowKey = '';

  return {
    update(dt, now, s) {
      level = level === null ? s.level : damp(level, s.level, 14, dt);
      const moving = !env.reducedMotion;
      spin = damp(spin, moving ? 6.5 * s.stir : 0, 5, dt);
      stirrer.rotation[1] += spin * dt;
      phase += spin * dt * 0.55;
      const agit = spin / 6.5;

      /* Farbe je Phase */
      const conv = smooth((s.t - 92) / 78);
      let target = s.p === 0 ? hex('#2f8fe0') : s.p === 1 ? mix(hex('#2f8fe0'), hex('#2bbfb0'), smooth((s.t - 36) / 30)) : s.p === 2 ? mix(hex('#2bbfb0'), hex('#e6a634'), conv) : mix(hex('#e6a634'), hex('#b5e052'), smooth((s.t - 180) / 30));
      const hot = sat((s.dev - s.tol) / 9), cold = sat((-s.dev - s.tol) / 9);
      target = mix(target, hex('#ff4330'), hot);
      target = mix(target, hex('#4a58d8'), cold);
      target = mix(target, hex('#7457c4'), (1 - s.stir) * (1 - hot) * 0.75);
      for (let i = 0; i < 3; i++) col[i] = damp(col[i], target[i], 9, dt);
      const flick = hot > 0.2 && moving ? 0.07 * Math.sin(now * 13) : 0;
      for (let i = 0; i < 3; i++) {
        bodyMat.color[i] = col[i] * 0.85; bodyMat.emissive[i] = col[i] * (0.1 + hot * 0.25 + flick);
        topMat.color[i] = col[i] * 0.75 + 0.2; topMat.emissive[i] = col[i] * 0.12;
        bodyMat.rimColor[i] = col[i] * 0.5 + 0.5;
      }
      scene.lights[2].color = col.slice();
      glow.material.color = col.slice();
      const key = col.map((c) => Math.round((c * 255) / 8) * 8).join(' ');
      if (key !== glowKey) { glowKey = key; host.style.setProperty('--glow', key); }

      /* Flüssigkeitskörper */
      const h = YB + 0.02 + sat(level) * 1.78;
      body.visible = top.visible = level > 0.012;
      const rTop = radiusAt(h);
      if (Math.abs(h - drawnLevel) > 0.001) {
        drawnLevel = h;
        const P = bodyG.positions, Nn = bodyG.normals;
        for (let j = 0; j <= K; j++) {
          const y = YB + (h - YB) * (j / K) ** 1.35, r = radiusAt(y);
          for (let i = 0; i <= SEG; i++) {
            const a = (i / SEG) * Math.PI * 2, o = (j * (SEG + 1) + i) * 3, c = Math.cos(a), sn = Math.sin(a);
            P[o] = c * r; P[o + 1] = y; P[o + 2] = -sn * r;
            const ny = y < -0.72 ? -(-0.72 - y) * 2.2 : 0, l = Math.hypot(1, ny);
            Nn[o] = c / l; Nn[o + 1] = ny / l; Nn[o + 2] = -sn / l;
          }
        }
        bodyG.version++;
      }
      /* Oberfläche: Rührtrombe und Wellen */
      const dip = 0.19 * agit * sat(level * 2.2), wave = 0.018 * agit + 0.028 * hot + (s.dose > 0.05 ? 0.008 : 0);
      const P = topG.positions, Nn = topG.normals;
      for (let j = 0; j <= M; j++) {
        const q = j / M, r = rTop * q;
        for (let i = 0; i <= SEG; i++) {
          const a = (i / SEG) * Math.PI * 2, o = (j * (SEG + 1) + i) * 3, c = Math.cos(a), sn = Math.sin(a);
          const w = moving ? wave * q * (Math.sin(a * 3 + q * 6 - phase * 2) + 0.6 * Math.sin(a * 5 - q * 11 + now * 5)) : 0;
          P[o] = c * r; P[o + 1] = h - dip * (1 - q * q) ** 2 + w * (1 - q * q * 0.8); P[o + 2] = -sn * r;
          const slope = -dip * 4 * q * (1 - q * q) / Math.max(rTop, 0.2), tilt = slope + w * 5, l = Math.hypot(tilt, 1);
          Nn[o] = (-c * tilt) / l; Nn[o + 1] = 1 / l; Nn[o + 2] = (sn * tilt) / l;
        }
      }
      topG.version++;

      /* Blasen: viele in der Reaktion, Kochen bei Übertemperatur */
      const boil = clamp((s.p === 2 ? 0.45 : s.p === 1 ? 0.18 : s.p === 3 ? 0.08 : 0.05) + sat((s.dev - s.tol) / 8) + Math.max(0, s.dose - 1.1) * 0.4, 0, 1);
      for (let i = 0; i < BUB; i++) {
        const b = bub[i];
        if (moving) { b.h += dt * b.v * (0.45 + boil * 0.9); b.a += dt * spin * 0.22 * (1 - b.r * 0.4); if (b.h > 1) { b.h -= 1; b.a = rand(0, 6.283); b.r = Math.sqrt(Math.random()) * 0.78; b.on = Math.random(); } }
        const y = -0.9 + (h - 0.06 + 0.9) * b.h, r = Math.min(b.r, radiusAt(y) - 0.05);
        const show = b.on < boil && level > 0.08 && y < h;
        bubbles.b[i * 3] = show ? Math.cos(b.a) * r : 0; bubbles.b[i * 3 + 1] = show ? y : -40; bubbles.b[i * 3 + 2] = show ? Math.sin(b.a) * r : 0;
      }
      bubbles.opacity = 0.3 + boil * 0.45;
      bubbles.version++;

      /* Dosierstrahl */
      const rate = s.dose, fast = rate > 1.25;
      const n = Math.round(clamp(rate / 2.2, 0, 1) * DROPS);
      const from = 1.08, to = Math.min(h, from - 0.1);
      for (let i = 0; i < DROPS; i++) {
        const k = moving ? (now * (fast ? 2.1 : 1.15) + i / DROPS * 7.31) % 1 : i / DROPS;
        const on = i < n && rate > 0.04;
        const spread = fast ? 0.085 : 0.018;
        drops.b[i * 3] = -0.5 + Math.sin(i * 12.9) * spread * k;
        drops.b[i * 3 + 1] = on ? from + (to - from) * k * k : -40;
        drops.b[i * 3 + 2] = Math.cos(i * 7.7) * spread * k;
      }
      drops.cb.set(drops.ca);
      if (fast) for (let i = 0; i < DROPS; i++) drops.cb.set([1, 0.55, 0.45], i * 3);
      drops.version++;
      valve.rotation[1] += dt * (fast ? 7 : rate > 0.05 ? 1.2 : 0);
      valve.material.color = fast ? '#ff5141' : '#c2f970';
      valve.material.emissive = fast ? '#7a1a12' : '#33480f';

      /* Mantel: heizen (Amber), kühlen (Cyan), Ausfall (Rot, steht) */
      const jacket = s.failed ? hex('#ff4330') : [hex('#62776f'), hex('#ffae35'), hex('#4fd8ff'), hex('#4fd8ff')][s.p];
      for (let i = 0; i < 3; i++) coil[i] = damp(coil[i], jacket[i], 10, dt);
      const blink = s.failed ? (moving ? 0.25 + 0.55 * (Math.sin(now * 9) > 0) : 0.6) : s.p === 0 ? 0.04 : 0.06 + (s.p >= 2 ? s.cool * 0.14 : 0.1);
      for (let i = 0; i < 3; i++) { coilMat.color[i] = coil[i]; coilMat.emissive[i] = coil[i] * blink; }
      const speed = s.failed || s.p === 0 ? 0 : s.p === 1 ? 0.07 : 0.025 + s.cool * 0.09;
      if (moving) flowPos = (flowPos + dt * speed) % 1;
      flow.opacity = s.failed || s.p === 0 ? 0 : 0.9;
      for (let i = 0; i < FLOW; i++) {
        /* kurze Impulse entlang der Schlange */
        const u = (((i % 10) * 0.006 + Math.floor(i / 10) / 7 + flowPos) % 1);
        const pos = helix(s.p === 1 ? u : 1 - u, 1.0);
        flow.b.set(pos, i * 3);
        flow.cb.set([coil[0] * 0.8 + 0.2, coil[1] * 0.8 + 0.2, coil[2] * 0.8 + 0.2], i * 3);
      }
      flow.version++;

      probe.material.emissive = col.slice();

      /* Kamera */
      if (!grabbed) {
        theta += vel; vel *= Math.exp(-7 * dt);
        const next = moving ? Math.sin(now * 0.22) * 0.42 : 0;
        theta += next - sway; sway = next;
      }
      const w = canvas.clientWidth || 1, hh = canvas.clientHeight || 1, aspect = w / hh;
      const tan = Math.tan((cam.fov * Math.PI) / 360);
      const dist = Math.max((hh < 260 ? 3.95 : 4.3) / (2 * tan), 2.45 / (2 * tan * aspect));
      const phi = 0.24, ty = 0.16;
      cam.target = [0, ty, 0];
      cam.position = [Math.sin(theta) * Math.cos(phi) * dist, ty + Math.sin(phi) * dist, Math.cos(theta) * Math.cos(phi) * dist];
      /* Glanzlinien bleiben zur Kamera gewandt */
      sheenLines.rotation[1] = theta;
      R.render(scene, cam);
    },
  };
}
