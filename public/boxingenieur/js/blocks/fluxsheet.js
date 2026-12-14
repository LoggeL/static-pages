// Fluxsheet-Mini: echte Massenbilanz eines Kreislaufs, verschiebbare Apparate, Partikel ~ Stoffstrom,
// plus der Screenshot des echten Editors als 3D-Objekt.

const FEED = { A: 96, I: 4 };                 // kmol/h
const TOL = 1e-4;
const COLORS = { A: '#63e3ff', I: '#a98bff', P: '#ffc04d' };

// Ausdehnung der Symbole ab Mitte (Anteil der Knotengröße) – dort docken die Rohre an.
const EXT = {
  feed: { l: .36, r: .36, t: .18, b: .18 }, mixer: { l: .26, r: .3, t: .28, b: .28 },
  reactor: { l: .22, r: .22, t: .36, b: .36 }, cooler: { l: .3, r: .3, t: .3, b: .3 },
  separator: { l: .16, r: .16, t: .4, b: .4 }, splitter: { l: .3, r: .3, t: .3, b: .3 },
  compressor: { l: .28, r: .28, t: .28, b: .28 }, product: { l: .36, r: .36, t: .18, b: .18 },
  purge: { l: .36, r: .36, t: .18, b: .18 },
};
// Drehung der Symbole, Seite des Namens und Anschlüsse je Ausrichtung.
const LAYOUT = {
  wide: {
    rot: {},
    label: { splitter: 'top', compressor: 'top', separator: 'right' },
    streams: {
      s1: ['feed.r', 'mixer.l'], s2: ['mixer.r', 'reactor.l'], s3: ['reactor.r', 'cooler.l'], s4: ['cooler.r', 'separator.l'],
      s5: ['separator.t', 'splitter.b'], s6: ['splitter.r', 'purge.l'], s7: ['splitter.l', 'compressor.r'],
      s8: ['compressor.l', 'mixer.t'], s9: ['separator.b', 'product.l'],
    },
  },
  tall: {
    rot: { feed: 90, mixer: 90, splitter: -90, compressor: 90, product: 90, purge: 90 },
    label: { feed: 'right', mixer: 'right', reactor: 'right', cooler: 'right', separator: 'right', compressor: 'right', splitter: 'top', product: 'right', purge: 'right' },
    streams: {
      s1: ['feed.b', 'mixer.t'], s2: ['mixer.b', 'reactor.t'], s3: ['reactor.b', 'cooler.t'], s4: ['cooler.b', 'separator.t'],
      s5: ['separator.l', 'splitter.r'], s6: ['splitter.b', 'purge.t'], s7: ['splitter.t', 'compressor.b'],
      s8: ['compressor.t', 'mixer.l'], s9: ['separator.b', 'product.t'],
    },
  },
};
const SCALE = { reactor: 1.3, separator: 1.2 };     // passend zu --k im CSS
const DIRS = { l: [-1, 0], r: [1, 0], t: [0, -1], b: [0, 1] };

/* ---------- Bilanz ---------- */
const steady = (X, p) => {
  const FA = FEED.A / (1 - (1 - p) * (1 - X));
  const FI = p > 0 ? FEED.I / p : Infinity;
  return { FA, FI, conv: (X * FA) / FEED.A, R: { A: (1 - p) * (1 - X) * FA, I: p > 0 ? (1 - p) * FI : Infinity } };
};
// Alle Ströme aus dem Recycle R (Tear-Strom)
const streamsFrom = (R, X, p) => {
  const s2 = { A: FEED.A + R.A, I: FEED.I + R.I, P: 0 };
  const s3 = { A: (1 - X) * s2.A, I: s2.I, P: X * s2.A };
  const s5 = { A: s3.A, I: s3.I, P: 0 };
  return {
    s1: { A: FEED.A, I: FEED.I, P: 0 }, s2, s3, s4: s3, s5,
    s6: { A: p * s5.A, I: p * s5.I, P: 0 },
    s7: { A: (1 - p) * s5.A, I: (1 - p) * s5.I, P: 0 },
    s8: { A: R.A, I: R.I, P: 0 },
    s9: { A: 0, I: 0, P: s3.P },
  };
};
// Sukzessive Substitution, Start bei leerem Kreislauf
const iterate = (X, p) => {
  const hist = [];
  let R = { A: 0, I: 0 };
  const max = p > 0 ? 3000 : 200;
  for (let k = 1; k <= max; k++) {
    const next = { A: (1 - p) * (1 - X) * (FEED.A + R.A), I: (1 - p) * (FEED.I + R.I) };
    const tot = next.A + next.I;
    const res = tot > 0 ? Math.abs(tot - R.A - R.I) / tot : 0;
    hist.push({ R: next, res });
    R = next;
    if (p > 0 && res < TOL) return { hist, converged: true };
  }
  return { hist, converged: false };
};

const total = (s) => s.A + s.I + s.P;
const nf0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fmt = (v) => (v < 9.95 && v > 0.05 ? nf1.format(v) : nf0.format(v));
const pct = (v, digits = 0) => `${(digits ? nf1 : nf0).format(v * 100)} %`;
const fract = (v) => v - Math.floor(v);

export default function fluxsheet(root, bx) {
  const { env, clamp, damp, $, $$, loop, fit, pointer, sfx, burst, shake } = bx;
  const app = $('.fs-app', root), plant = $('.fs-plant', root);
  const out = Object.fromEntries($$('[data-out]', root).map((el) => [el.dataset.out, el]));
  const inX = $('#fluxsheet-x', root), inP = $('#fluxsheet-p', root);
  const runButton = $('.fs-run', root), hint = $('.fs-hint', root), alarm = $('.fs-alarm', root);
  const bubble = $('.fs-bubble', root), balance = $('.fs-balance', root), sigma = $('#fluxsheet-sigma', root);

  const state = { X: inX.value / 100, p: inP.value / 100 };
  let view = 'mini';
  let R = { ...steady(state.X, state.p).R };   // angezeigter Recycle
  let shown = streamsFrom(R, state.X, state.p);
  let run = null;                              // laufende Iteration
  let history = iterate(state.X, state.p);
  let touched = false, textClock = 1, alarmed = false, bubbleFor = null;

  /* ---------- Knoten ---------- */
  const nodes = {};
  for (const el of $$('[data-node]', plant)) {
    const id = el.dataset.node, cs = el.style;
    const read = (k) => parseFloat(cs.getPropertyValue(k));
    nodes[id] = {
      id, el, svg: el.querySelector('svg'), name: el.querySelector('.fs-name').textContent, info: el.querySelector('.fs-info').textContent,
      home: { wide: [read('--x'), read('--y')], tall: [read('--xm'), read('--ym')] }, x: read('--x'), y: read('--y'),
    };
  }
  const chips = $$('.fs-chip', plant).map((el) => ({ el, id: el.dataset.stream, value: el.querySelector('b'), label: el.querySelector('small').textContent, w: 82, h: 48 }));

  /* ---------- Geometrie ---------- */
  let W = 0, H = 0, S = 80, mode = '', dirty = true;
  const paths = {};
  const flow = Object.fromEntries(['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9'].map((k, i) => [k, { u: i * 3.7 }]));
  let view2d = null;

  function applyMode() {
    const L = LAYOUT[mode];
    for (const n of Object.values(nodes)) {
      [n.x, n.y] = n.home[mode];
      n.svg.style.rotate = L.rot[n.id] ? `${L.rot[n.id]}deg` : '';
      n.el.dataset.label = L.label[n.id] || 'bottom';
      place(n);
    }
  }
  function place(n) {
    n.el.style.setProperty('--x', n.x.toFixed(4)); n.el.style.setProperty('--y', n.y.toFixed(4));
    n.el.style.setProperty('--xm', n.x.toFixed(4)); n.el.style.setProperty('--ym', n.y.toFixed(4));
  }
  const port = (ref) => {
    const [id, side] = ref.split('.'), n = nodes[id];
    // Ausdehnung an die Drehung anpassen
    const rot = LAYOUT[mode].rot[id] || 0;
    let e = EXT[id][side];
    if (rot) { const turn = rot === 90 ? { t: 'l', r: 't', b: 'r', l: 'b' } : { t: 'r', r: 'b', b: 'l', l: 't' }; e = EXT[id][turn[side]]; }
    const [dx, dy] = DIRS[side];
    const s = S * (SCALE[id] || 1);
    return { x: n.x * W + dx * e * s, y: n.y * H + dy * e * s, dx, dy };
  };

  // Orthogonales Routing: einige Kandidaten bewerten (Länge, Knicke, Kollisionen)
  function route(a, b, boxes, used) {
    const st = Math.max(10, S * .2), m = Math.max(9, S * .2);
    const p = { x: a.x + a.dx * st, y: a.y + a.dy * st }, q = { x: b.x + b.dx * st, y: b.y + b.dy * st };
    const cands = [[{ x: q.x, y: p.y }], [{ x: p.x, y: q.y }]];
    const xs = [(p.x + q.x) / 2], ys = [(p.y + q.y) / 2];
    for (const o of boxes) { xs.push(o.x0 - m, o.x1 + m); ys.push(o.y0 - m, o.y1 + m); }
    for (const x of xs) cands.push([{ x, y: p.y }, { x, y: q.y }]);
    for (const y of ys) cands.push([{ x: p.x, y }, { x: q.x, y }]);
    let best = null, bestCost = Infinity;
    for (const c of cands) {
      const mid = [p, ...c, q];
      let cost = 0;
      const first = c[0], last = c[c.length - 1];
      if ((first.x - p.x) * a.dx + (first.y - p.y) * a.dy < -.5) cost += 3000;
      if ((last.x - q.x) * b.dx + (last.y - q.y) * b.dy < -.5) cost += 3000;
      for (let i = 1; i < mid.length; i++) {
        const u = mid[i - 1], v = mid[i];
        const x0 = Math.min(u.x, v.x), x1 = Math.max(u.x, v.x), y0 = Math.min(u.y, v.y), y1 = Math.max(u.y, v.y);
        cost += (x1 - x0) + (y1 - y0);
        for (const o of boxes) if (x1 > o.x0 && x0 < o.x1 && y1 > o.y0 && y0 < o.y1) cost += 1600;
        if (x0 < 6 || x1 > W - 6 || y0 < 6 || y1 > H - 6) cost += 2500;
        for (const s of used) {
          // parallel aufeinanderliegende Rohre vermeiden
          if (y1 - y0 < 1 && s.y1 - s.y0 < 1 && Math.abs(y0 - s.y0) < 9) cost += Math.max(0, Math.min(x1, s.x1) - Math.max(x0, s.x0)) * 6;
          if (x1 - x0 < 1 && s.x1 - s.x0 < 1 && Math.abs(x0 - s.x0) < 9) cost += Math.max(0, Math.min(y1, s.y1) - Math.max(y0, s.y0)) * 6;
        }
      }
      const pts = simplify([a, ...mid, b]);
      cost += (pts.length - 2) * 28;
      if (cost < bestCost) { bestCost = cost; best = pts; }
    }
    return best;
  }
  function simplify(pts) {
    const res = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const v = pts[i], u = res[res.length - 1];
      if (Math.abs(u.x - v.x) < .5 && Math.abs(u.y - v.y) < .5) continue;
      const t = res[res.length - 2];
      if (t && ((Math.abs(t.x - u.x) < .5 && Math.abs(u.x - v.x) < .5) || (Math.abs(t.y - u.y) < .5 && Math.abs(u.y - v.y) < .5))) res.pop();
      res.push({ x: v.x, y: v.y });
    }
    return res;
  }
  // Ecken abrunden und Bogenlängen speichern
  function rounded(pts, r) {
    const o = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const A = pts[i - 1], B = pts[i], C = pts[i + 1];
      const l1 = Math.hypot(A.x - B.x, A.y - B.y) || 1, l2 = Math.hypot(C.x - B.x, C.y - B.y) || 1;
      const rr = Math.min(r, l1 / 2, l2 / 2);
      const p1 = { x: B.x + ((A.x - B.x) * rr) / l1, y: B.y + ((A.y - B.y) * rr) / l1 };
      const p2 = { x: B.x + ((C.x - B.x) * rr) / l2, y: B.y + ((C.y - B.y) * rr) / l2 };
      o.push(p1);
      for (const t of [.25, .5, .75]) o.push({ x: (1 - t) ** 2 * p1.x + 2 * (1 - t) * t * B.x + t * t * p2.x, y: (1 - t) ** 2 * p1.y + 2 * (1 - t) * t * B.y + t * t * p2.y });
      o.push(p2);
    }
    o.push(pts[pts.length - 1]);
    const cum = [0];
    for (let i = 1; i < o.length; i++) cum.push(cum[i - 1] + Math.hypot(o[i].x - o[i - 1].x, o[i].y - o[i - 1].y));
    return { pts: o, cum, len: cum[cum.length - 1], raw: pts };
  }

  function nodeBoxes() {
    return Object.values(nodes).map((n) => {
      const rot = LAYOUT[mode].rot[n.id];
      const e = EXT[n.id], s = S * (SCALE[n.id] || 1);
      const hx = (rot ? Math.max(e.t, e.b) : Math.max(e.l, e.r)) * s, hy = (rot ? Math.max(e.l, e.r) : Math.max(e.t, e.b)) * s;
      return { id: n.id, x0: n.x * W - hx - 3, x1: n.x * W + hx + 3, y0: n.y * H - hy - 3, y1: n.y * H + hy + 3 };
    });
  }
  function layout() {
    dirty = false;
    const boxes = nodeBoxes(), used = [];
    for (const [id, [from, to]] of Object.entries(LAYOUT[mode].streams)) {
      const pts = route(port(from), port(to), boxes, used);
      for (let i = 1; i < pts.length; i++) used.push({ x0: Math.min(pts[i - 1].x, pts[i].x), x1: Math.max(pts[i - 1].x, pts[i].x), y0: Math.min(pts[i - 1].y, pts[i].y), y1: Math.max(pts[i - 1].y, pts[i].y) });
      paths[id] = rounded(pts, mode === 'tall' ? 9 : 14);
    }
    placeChips(boxes, used);
  }
  const area = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  function placeChips(boxes, segs) {
    const obstacles = [...boxes];
    // Namensschilder der Apparate
    for (const n of Object.values(nodes)) {
      const side = n.el.dataset.label, cx = n.x * W, cy = n.y * H, w = n.name.length * (mode === 'tall' ? 6.2 : 7.6) + 12;
      const half = (S * (SCALE[n.id] || 1)) / 2, flat = EXT[n.id].t < .2 && side === 'bottom';
      if (side === 'bottom') { const y = flat ? cy + S * .25 : cy + half - 6; obstacles.push({ x0: cx - w / 2, x1: cx + w / 2, y0: y, y1: y + 20 }); }
      else if (side === 'top') obstacles.push({ x0: cx - w / 2, x1: cx + w / 2, y0: cy - half - 12, y1: cy - half + 6 });
      else obstacles.push({ x0: cx + S * .32, x1: cx + S * .32 + w, y0: cy - 9, y1: cy + 9 });
    }
    obstacles.push(mode === 'tall' ? { x0: 0, x1: 84, y0: 0, y1: 62 } : { x0: 0, x1: 330, y0: 0, y1: 34 });
    obstacles.push(mode === 'wide' ? { x0: 0, x1: 250, y0: H - 30, y1: H } : { x0: W * .44 - 52, x1: W * .44 + 52, y0: H * .54, y1: H * .54 + 40 });
    for (const c of chips) {
      const raw = paths[c.id].raw;
      let best = null, bestScore = Infinity;
      const gap = mode === 'tall' ? 7 : 11;
      for (let i = 1; i < raw.length; i++) {
        const u = raw[i - 1], v = raw[i], len = Math.hypot(v.x - u.x, v.y - u.y);
        if (len < 8) continue;
        const horizontal = Math.abs(v.y - u.y) < Math.abs(v.x - u.x);
        for (const t of [.5, .3, .7, .1, .9]) {
          const x = u.x + (v.x - u.x) * t, y = u.y + (v.y - u.y) * t;
          for (const side of [-1, 1]) {
            const cx = horizontal ? x : x + side * (c.w / 2 + gap), cy = horizontal ? y + side * (c.h / 2 + gap) : y;
            const r = { x0: cx - c.w / 2, x1: cx + c.w / 2, y0: cy - c.h / 2, y1: cy + c.h / 2 };
            let score = Math.abs(t - .5) * 40 - Math.min(len, 160) * .5 + (side > 0 ? 3 : 0);
            for (const o of obstacles) score += area(r, o) * 1.5;
            for (const s of segs) score += area(r, { x0: s.x0 - 5, x1: s.x1 + 5, y0: s.y0 - 5, y1: s.y1 + 5 }) * .25;
            score += Math.max(0, 4 - r.x0) * 400 + Math.max(0, r.x1 - W + 4) * 400 + Math.max(0, 4 - r.y0) * 400 + Math.max(0, r.y1 - H + 4) * 400;
            if (score < bestScore) { bestScore = score; best = r; }
          }
        }
      }
      if (!best) continue;
      obstacles.push({ x0: best.x0 - 3, x1: best.x1 + 3, y0: best.y0 - 3, y1: best.y1 + 3 });
      c.el.style.translate = `${Math.round(best.x0)}px ${Math.round(best.y0)}px`;
      c.el.classList.add('is-placed');
    }
  }

  /* ---------- Zeichnen ---------- */
  const sprites = Object.fromEntries(Object.entries(COLORS).map(([k, color]) => {
    const c = document.createElement('canvas'); c.width = c.height = 40;
    const g = c.getContext('2d');
    const halo = g.createRadialGradient(20, 20, 2, 20, 20, 20);
    halo.addColorStop(0, `${color}cc`); halo.addColorStop(.35, `${color}44`); halo.addColorStop(1, `${color}00`);
    g.fillStyle = halo; g.fillRect(0, 0, 40, 40);
    g.fillStyle = color; g.beginPath(); g.arc(20, 20, 7.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(18, 18, 2.6, 0, Math.PI * 2); g.fill();
    return [k, c];
  }));
  const trace = (ctx, pts) => { ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); };

  function draw(dt) {
    if (!W || !view2d) return;
    if (dirty) layout();
    const ctx = view2d.ctx;
    ctx.clearRect(0, 0, W, H);
    const k = mode === 'tall' ? .72 : 1;
    const widths = {};
    ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
    for (const id of Object.keys(paths)) {
      const s = shown[id], F = total(s), path = paths[id];
      const w = (widths[id] = clamp(8 + 4.6 * Math.sqrt(F / 100), 8, 22) * k);
      const tint = s.P > s.A + s.I ? '255,192,77' : s.I > s.A ? '169,139,255' : '99,227,255';
      trace(ctx, path.pts);
      ctx.strokeStyle = `rgba(${tint},.07)`; ctx.lineWidth = w + 12; ctx.stroke();
      ctx.strokeStyle = id === 's6' ? 'rgba(255,81,65,.55)' : 'rgba(185,214,198,.34)'; ctx.lineWidth = w + 3; ctx.stroke();
      ctx.strokeStyle = '#0d1714'; ctx.lineWidth = w; ctx.stroke();
      ctx.strokeStyle = `rgba(${tint},${clamp(.05 + F / 4000, .05, .2)})`; ctx.lineWidth = w; ctx.stroke();
    }

    // Partikel: Dichte und Tempo je ~√F, der sichtbare Durchsatz damit ~F
    const baseGap = 15 * k, baseSpeed = 46 * k, budget = env.coarse || mode === 'tall' ? 700 : 1500;
    let want = 0;
    const gaps = {};
    for (const id of Object.keys(paths)) {
      const F = total(shown[id]);
      gaps[id] = F > .4 ? clamp(baseGap / Math.sqrt(F / 100), 3.6 * k, 140) : 0;
      if (gaps[id]) want += paths[id].len / gaps[id];
    }
    const thin = Math.max(1, want / budget);
    ctx.globalCompositeOperation = 'lighter';
    for (const id of Object.keys(paths)) {
      if (!gaps[id]) continue;
      const s = shown[id], F = total(s), path = paths[id], { pts, cum } = path;
      const gap = gaps[id] * thin, speed = Math.min(230, baseSpeed * Math.sqrt(F / 100));
      const f = flow[id];
      if (!env.reducedMotion) f.u += (speed * dt) / gap;
      const head = Math.floor(f.u), frac = f.u - head, spread = Math.max(0, widths[id] - 7);
      const a = s.A / F, ai = (s.A + s.I) / F, size = (mode === 'tall' ? 11 : 15);
      let seg = 1;
      for (let i = 0; ; i++) {
        const d = (frac + i) * gap;
        if (d > path.len) break;
        const j = head - i, h = fract(j * .6180339887 + .13), h2 = fract(j * .7548776662);
        while (seg < pts.length - 1 && cum[seg] < d) seg++;
        const u = pts[seg - 1], v = pts[seg], l = cum[seg] - cum[seg - 1] || 1, t = (d - cum[seg - 1]) / l;
        const off = (h2 - .5) * spread;
        const x = u.x + (v.x - u.x) * t - ((v.y - u.y) / l) * off, y = u.y + (v.y - u.y) * t + ((v.x - u.x) / l) * off;
        ctx.drawImage(sprites[h < a ? 'A' : h < ai ? 'I' : 'P'], x - size / 2, y - size / 2, size, size);
      }
    }
    ctx.globalCompositeOperation = 'source-over';

    // Pfeilspitzen an den Einläufen
    ctx.fillStyle = '#dcefe3';
    for (const [id, path] of Object.entries(paths)) {
      const r = path.raw, v = r[r.length - 1], u = r[r.length - 2];
      if (!u) continue;
      const ang = Math.atan2(v.y - u.y, v.x - u.x), sz = 8 * k;
      ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(ang); ctx.globalAlpha = total(shown[id]) > .4 ? .9 : .3;
      ctx.beginPath(); ctx.moveTo(1, 0); ctx.lineTo(-sz, -sz * .7); ctx.lineTo(-sz, sz * .7); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  /* ---------- Zahlen ---------- */
  function paintNumbers() {
    for (const c of chips) {
      const s = shown[c.id], F = total(s);
      c.value.textContent = fmt(F);
      c.el.classList.toggle('is-empty', F < .05);
      c.el.style.setProperty('--sa', `${F ? (s.A / F) * 100 : 0}%`);
      c.el.style.setProperty('--si', `${F ? ((s.A + s.I) / F) * 100 : 0}%`);
      c.el.setAttribute('aria-label', `${c.label}: ${fmt(F)} Kilomol pro Stunde, Details anzeigen`);
    }
    const open = state.p === 0;
    const inlet = total(shown.s2);
    out.conv.textContent = open ? '–' : pct(clamp(shown.s9.P / FEED.A));
    out.ratio.textContent = open ? '∞' : `${nf1.format(total(shown.s8) / (FEED.A + FEED.I))}×`;
    out.inert.textContent = pct(inlet ? shown.s2.I / inlet : 0);
    const inertShare = inlet ? shown.s2.I / inlet : 0;
    out.conv.classList.toggle('is-bad', open);
    out.ratio.classList.toggle('is-bad', open);
    out.inert.classList.toggle('is-bad', open || inertShare > .5);
    nodes.reactor.el.style.setProperty('--heat', state.X.toFixed(2));
  }
  function paintBalance() {
    const st = steady(state.X, state.p);
    out.x.textContent = pct(state.X);
    out.p.textContent = pct(state.p, state.p * 100 % 1 ? 1 : 0);
    out.fa.textContent = `= ${fmt(st.FA)} kmol/h`;
    out.fi.textContent = state.p > 0 ? `= ${fmt(st.FI)} kmol/h` : '→ ∞';
    out.u.textContent = state.p > 0 ? `= ${pct(st.conv, 1)}` : '–';
  }

  /* ---------- Konvergenzdiagramm ---------- */
  let chart = null, touchedRun = false;
  function drawChart(upto = run ? run.k : history.hist.length, solved = !run && touchedRun) {
    if (!chart?.w) return;
    const { ctx, w, h } = chart;
    ctx.clearRect(0, 0, w, h);
    const n = history.hist.length, pad = 4;
    const X = (i) => pad + (i / Math.max(1, n - 1)) * (w - 2 * pad);
    const Y = (res) => pad + (clamp(-Math.log10(Math.max(res, 1e-6)) / 4.6) * (h - 2 * pad));
    ctx.font = '500 8px ui-monospace, Menlo, monospace';
    ctx.setLineDash([3, 4]); ctx.strokeStyle = 'rgba(194,249,112,.45)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, Y(TOL)); ctx.lineTo(w, Y(TOL)); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(194,249,112,.8)'; ctx.fillText('Toleranz 10⁻⁴', pad, Y(TOL) - 3);
    if (w > 200) { ctx.fillStyle = 'rgba(157,171,159,.8)'; ctx.textAlign = 'right'; ctx.fillText('Residuum (log) je Iteration', w - pad, 9); ctx.textAlign = 'left'; }
    const line = (count, color, width) => {
      if (count < 1) return;
      ctx.beginPath();
      for (let i = 0; i < count; i++) { const y = Y(history.hist[i].res); if (i) ctx.lineTo(X(i), y); else ctx.moveTo(X(i), y); }
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
    };
    line(n, 'rgba(220,240,225,.16)', 1.5);
    const color = history.converged ? '#63e3ff' : '#ff5141';
    if (run || solved) {
      const c = Math.min(n, upto);
      line(c, color, 2.2);
      if (c) {
        ctx.fillStyle = history.converged && c === n ? '#c2f970' : color;
        ctx.beginPath(); ctx.arc(X(c - 1), Y(history.hist[c - 1].res), 3.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  const sci = (v) => {
    const e = Math.floor(Math.log10(v)), sup = String(e).replace(/./g, (c) => ({ '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' })[c]);
    return `${nf1.format(v / 10 ** e)}·10${sup}`;
  };

  function startRun(byUser) {
    history = iterate(state.X, state.p);
    touchedRun = true;
    const n = history.hist.length;
    if (env.reducedMotion) { finishRun(byUser); return; }
    run = { t: 0, k: 0, dur: clamp(1.4 + n * .012, 1.6, 3.6), byUser };
    R = { A: 0, I: 0 };
    out.status.setAttribute('aria-live', 'off');
    runButton.classList.add('is-running');
  }
  function finishRun(byUser) {
    run = null;
    runButton.classList.remove('is-running');
    out.status.setAttribute('aria-live', 'polite');
    const n = history.hist.length;
    if (history.converged) {
      R = { ...steady(state.X, state.p).R };
      out.status.textContent = `Konvergiert nach ${nf0.format(n)} Iterationen`;
      if (byUser) {
        sfx('success');
        const r = runButton.getBoundingClientRect();
        burst(r.left + r.width / 2, r.top + r.height / 2, { count: 24, power: .8 });
      }
    } else {
      out.status.textContent = `Keine Konvergenz nach ${n} Iterationen: Inert wächst weiter`;
      if (byUser) { sfx('buzz'); shake(app, 7); }
    }
    shown = streamsFrom(R, state.X, state.p);
    paintNumbers(); drawChart();
  }

  function change() {
    state.X = inX.value / 100; state.p = inP.value / 100;
    inX.style.setProperty('--fill', `${((inX.value - 5) / 90) * 100}%`);
    inP.style.setProperty('--fill', `${(inP.value / 40) * 100}%`);
    run = null; touchedRun = false; runButton.classList.remove('is-running');
    history = iterate(state.X, state.p);
    out.status.textContent = state.p > 0 ? `Run: ${nf0.format(history.hist.length)} Iterationen bis zur Konvergenz` : 'Ohne Purge: keine Konvergenz';
    const open = state.p === 0;
    alarm.hidden = !open;
    nodes.splitter.el.classList.toggle('is-alarm', open);
    nodes.compressor.el.classList.toggle('is-alarm', open);
    if (open && !alarmed) { alarmed = true; sfx('buzz'); shake(app, 6); }
    if (!open) alarmed = false;
    paintBalance(); hideBubble(); drawChart();
    if (env.reducedMotion) { const t = steady(state.X, state.p).R; R = { A: t.A, I: open ? 600 : t.I }; shown = streamsFrom(R, state.X, state.p); paintNumbers(); draw(0); }
  }
  let lastTick = 0;
  for (const input of [inX, inP]) {
    input.addEventListener('input', () => {
      touched = true; change();
      const now = performance.now();
      if (now - lastTick > 70) { lastTick = now; sfx('tick'); }
    });
  }
  runButton.addEventListener('click', () => { touched = true; startRun(true); sfx('whoosh'); });

  /* ---------- Schleife ---------- */
  const fan = $('.fs-fan', nodes.compressor.svg);
  let spin = 0, introDone = false;
  loop(plant, (dt) => {
    if (view !== 'mini' || !W) return;
    if (run) {
      run.t += dt;
      const q = clamp(run.t / run.dur);
      const k = Math.max(1, Math.round(history.hist.length * q ** 1.7));
      if (k !== run.k) {
        run.k = k;
        R = { ...history.hist[k - 1].R };
        out.status.textContent = `Iteration ${nf0.format(k)} · Residuum ${sci(Math.max(history.hist[k - 1].res, 1e-9))}`;
        drawChart();
        if (run.byUser && k < 14) sfx('tick', .7);
      }
      shown = streamsFrom(R, state.X, state.p);
      if (q >= 1) finishRun(run.byUser);
    } else if (!env.reducedMotion) {
      const t = steady(state.X, state.p).R;
      R.A = damp(R.A, t.A, 7, dt);
      // Ohne Purge gibt es kein Ziel: Inert läuft voll
      R.I = state.p > 0 ? damp(R.I, t.I, 7, dt) : Math.min(900, R.I + dt * (30 + R.I * .12));
      shown = streamsFrom(R, state.X, state.p);
    }
    textClock += dt;
    if (textClock > .07) { textClock = 0; paintNumbers(); }
    spin = (spin + dt * clamp(60 + total(shown.s8) * 1.3, 60, 900)) % 360;
    if (!env.reducedMotion) fan.setAttribute('transform', `rotate(${spin.toFixed(1)} 54 50)`);
    draw(dt);
  });

  // Auto-Demo: beim ersten Ansehen füllt sich der Kreislauf einmal
  const intro = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting || introDone) return;
    introDone = true; intro.disconnect();
    if (!touched && !env.reducedMotion) setTimeout(() => { if (!touched && view === 'mini') startRun(false); }, 500);
  }, { threshold: .45 });
  intro.observe(plant);

  /* ---------- Sprechblase ---------- */
  function hideBubble() { bubble.hidden = true; bubbleFor = null; }
  function showBubble(anchor, title, text, rows = []) {
    bubble.replaceChildren();
    const h = document.createElement('strong'); h.textContent = title; bubble.append(h);
    if (text) { const p = document.createElement('p'); p.textContent = text; bubble.append(p); }
    if (rows.length) {
      const ul = document.createElement('ul');
      for (const [k, v, color] of rows) {
        const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('b');
        a.textContent = k; b.textContent = v; if (color) a.style.color = color;
        li.append(a, b); ul.append(li);
      }
      bubble.append(ul);
    }
    bubble.hidden = false; bubbleFor = anchor;
    const pr = plant.getBoundingClientRect(), r = anchor.getBoundingClientRect();
    const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
    const x = clamp(r.left - pr.left + r.width / 2 - bw / 2, 8, Math.max(8, pr.width - bw - 8));
    let y = r.top - pr.top - bh - 10;
    if (y < 8) y = r.bottom - pr.top + 18;
    bubble.style.left = `${x}px`; bubble.style.top = `${clamp(y, 8, Math.max(8, pr.height - bh - 8))}px`;
  }
  const nodeRows = (id) => {
    const st = state, s = shown;
    if (id === 'feed') return [['Edukt A', `${fmt(FEED.A)} kmol/h`, COLORS.A], ['Inert', `${fmt(FEED.I)} kmol/h`, COLORS.I]];
    if (id === 'mixer') return [['davon Recycle', `${fmt(total(s.s8))} kmol/h`]];
    if (id === 'reactor') return [['Umsatz je Durchlauf', pct(st.X)], ['Produkt gebildet', `${fmt(s.s3.P)} kmol/h`, COLORS.P]];
    if (id === 'cooler') return [['Durchsatz', `${fmt(total(s.s3))} kmol/h`]];
    if (id === 'separator') return [['Gas oben', `${fmt(total(s.s5))} kmol/h`], ['Produkt unten', `${fmt(s.s9.P)} kmol/h`, COLORS.P]];
    if (id === 'splitter') return [['Purge-Anteil', pct(st.p, st.p * 100 % 1 ? 1 : 0)], ['Recycle', `${fmt(total(s.s7))} kmol/h`]];
    if (id === 'compressor') return [['Fördert', `${fmt(total(s.s8))} kmol/h`]];
    if (id === 'product') return [['Produkt', `${fmt(s.s9.P)} kmol/h`, COLORS.P]];
    return [['Verlust Edukt A', `${fmt(s.s6.A)} kmol/h`, COLORS.A], ['Inert raus', `${fmt(s.s6.I)} kmol/h`, COLORS.I]];
  };
  for (const c of chips) {
    c.el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (bubbleFor === c.el) { hideBubble(); return; }
      const s = shown[c.id], F = total(s) || 1;
      showBubble(c.el, `${c.label} · ${fmt(total(s))} kmol/h`, '', [['Edukt A', `${fmt(s.A)} · ${pct(s.A / F)}`, COLORS.A], ['Inert', `${fmt(s.I)} · ${pct(s.I / F)}`, COLORS.I], ['Produkt', `${fmt(s.P)} · ${pct(s.P / F)}`, COLORS.P]]);
      sfx('tick');
    });
  }
  document.addEventListener('click', (e) => { if (!bubble.hidden && !bubble.contains(e.target) && !e.target.closest('.b-fluxsheet .fs-node, .b-fluxsheet .fs-chip')) hideBubble(); });
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    hideBubble();
    if (!balance.hidden) { toggleBalance(false); sigma.focus(); }
  });

  /* ---------- Apparate ziehen ---------- */
  const markUsed = () => { touched = true; hint?.classList.add('is-done'); };
  const bounds = (n) => {
    const s = S * (SCALE[n.id] || 1);
    n.x = clamp(n.x, (s * .46) / W, 1 - (s * .46) / W);
    n.y = clamp(n.y, (s * .48) / H, 1 - (s * .5) / H);
  };
  for (const n of Object.values(nodes)) {
    let grab = null, moved = false;
    n.el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      grab = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: n.x, y: n.y }; moved = false;
      n.el.setPointerCapture(e.pointerId);
    });
    n.el.addEventListener('pointermove', (e) => {
      if (!grab || e.pointerId !== grab.id || !W) return;
      const dx = e.clientX - grab.sx, dy = e.clientY - grab.sy;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      if (!moved) { moved = true; markUsed(); hideBubble(); n.el.classList.add('is-drag'); sfx('pop'); }
      n.x = grab.x + dx / W; n.y = grab.y + dy / H;
      bounds(n); place(n); dirty = true;
    });
    const release = () => {
      if (!grab) return;
      grab = null;
      if (moved) { n.el.classList.remove('is-drag'); sfx('tick', 1.2); }
    };
    n.el.addEventListener('pointerup', release);
    n.el.addEventListener('pointercancel', release);
    n.el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (moved && e.detail) { moved = false; return; }
      markUsed();
      if (bubbleFor === n.el) { hideBubble(); return; }
      showBubble(n.el, n.name, n.info, nodeRows(n.id));
      sfx('tick');
    });
    n.el.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d || !W) return;
      e.preventDefault(); markUsed(); hideBubble();
      const step = e.shiftKey ? 40 : 10;
      n.x += (d[0] * step) / W; n.y += (d[1] * step) / H;
      bounds(n); place(n); dirty = true; draw(0);
    });
  }

  // „Anordnen“: weich zurück in die Ausgangslage
  let arranging = 0;
  $('#fluxsheet-arrange', root).addEventListener('click', () => {
    if (!W) return;
    hideBubble(); sfx('whoosh');
    const from = Object.values(nodes).map((n) => [n, n.x, n.y]), t0 = performance.now(), id = ++arranging;
    const step = (now) => {
      if (id !== arranging) return;
      const q = env.reducedMotion ? 1 : clamp((now - t0) / 550), e = 1 - (1 - q) ** 3;
      for (const [n, x, y] of from) { n.x = x + (n.home[mode][0] - x) * e; n.y = y + (n.home[mode][1] - y) * e; place(n); }
      dirty = true; draw(0);
      if (q < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  function toggleBalance(open = balance.hidden) {
    balance.hidden = !open;
    sigma.setAttribute('aria-expanded', String(open));
    hideBubble();
  }
  sigma.addEventListener('click', () => { toggleBalance(); sfx('tick'); });

  /* ---------- Echtes Fluxsheet: 3D, Zoom, Bereiche ---------- */
  const scene = $('.fs-scene', root), shot = $('.fs-shot', root);
  const layers = $$('.fs-layer', shot), spots = $$('[data-spot]', root);
  const cam = { z: 1, x: 0, y: 0, rx: 10, ry: -15, ex: 1 };   // x,y = Verschiebung in Anteilen der Bildgröße
  const goal = { z: 1, x: 0, y: 0 };
  const orbit = { rx: 10, ry: -15, held: false, until: 0 };
  let focus = '', clock = 0;
  const hover = pointer(scene);
  shot.classList.add('is-layered');

  const limitPan = () => {
    const m = Math.max(0, .5 - .42 / goal.z);
    goal.x = clamp(goal.x, -m, m); goal.y = clamp(goal.y, -m, m);
  };
  const setFocus = (name) => {
    focus = name;
    shot.classList.toggle('is-focus', !!name);
    layers.forEach((l) => l.classList.toggle('is-on', l.dataset.layer === name));
    pressSpots();
  };
  const pressSpots = () => spots.forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.spot === focus && (!!focus || goal.z === 1))));
  const zoomTo = (z) => {
    goal.z = clamp(z, 1, 2.8);
    if (goal.z < 1.04) { goal.z = 1; goal.x = goal.y = 0; setFocus(''); }
    limitPan();
    scene.classList.toggle('is-zoomed', goal.z > 1.04);
    pressSpots();
  };
  const focusRegion = (name) => {
    if (!name) { setFocus(''); zoomTo(1); return; }
    const el = layers.find((l) => l.dataset.layer === name);
    const num = (k) => parseFloat(el.style.getPropertyValue(k));
    const l = num('--l'), t = num('--t'), w = num('--w'), h = num('--h');
    const sw = shot.offsetWidth || 1, sh = shot.offsetHeight || 1;
    goal.z = clamp(Math.min((scene.clientWidth * .92) / (w * sw), (scene.clientHeight * .82) / (h * sh)), 1.08, 2.8);
    goal.x = .5 - (l + w / 2); goal.y = .5 - (t + h / 2);
    scene.classList.add('is-zoomed');
    setFocus(name);
  };
  spots.forEach((s) => s.addEventListener('click', () => { focusRegion(s.dataset.spot); sfx('whoosh', .6); }));
  $$('[data-zoom]', root).forEach((b) => b.addEventListener('click', () => { zoomTo(goal.z * (b.dataset.zoom === '1' ? 1.35 : 1 / 1.35)); sfx('tick'); }));

  const zoomAt = (clientX, clientY, z) => {
    const r = scene.getBoundingClientRect(), sw = shot.offsetWidth || 1, sh = shot.offsetHeight || 1;
    const px = (clientX - r.left - r.width / 2) / sw, py = (clientY - r.top - r.height / 2) / sh;
    const nz = clamp(z, 1, 2.8);
    // Punkt unter dem Zeiger bleibt stehen
    goal.x += px / nz - px / goal.z; goal.y += py / nz - py / goal.z;
    zoomTo(nz);
  };
  const fingers = new Map();
  let pinch = 0, travel = 0, tapped = null, multi = false;
  scene.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    scene.setPointerCapture(e.pointerId);
    orbit.held = true;
    if (fingers.size === 1) { travel = 0; multi = false; tapped = e.target.closest('.fs-layer'); } else multi = true;
    if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  scene.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    f.x = e.clientX; f.y = e.clientY; travel += Math.abs(dx) + Math.abs(dy);
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, goal.z * (d / pinch));
      pinch = d;
    } else if (goal.z > 1.04) {
      goal.x += dx / ((shot.offsetWidth || 1) * goal.z); goal.y += dy / ((shot.offsetHeight || 1) * goal.z); limitPan();
    } else {
      orbit.ry = clamp(orbit.ry + dx * .22, -38, 38); orbit.rx = clamp(orbit.rx - dy * .18, -22, 30);
    }
  });
  const lift = (e) => {
    if (!fingers.delete(e.pointerId)) return;
    pinch = 0;
    if (fingers.size) return;
    orbit.held = false; orbit.until = clock + 4;
    // Antippen: in den Bereich hinein, erneut antippen: zurück
    if (e.type === 'pointerup' && travel < 8 && !multi) {
      if (goal.z > 1.04) focusRegion(''); else if (tapped) focusRegion(tapped.dataset.layer);
      sfx('pop');
    }
  };
  scene.addEventListener('pointerup', lift);
  scene.addEventListener('pointercancel', lift);
  // Nur Pinch-Geste (ctrlKey) zoomt – normales Scrollen bleibt der Seite
  scene.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); zoomAt(e.clientX, e.clientY, goal.z * Math.exp(-e.deltaY * .01)); }, { passive: false });
  scene.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (e.key === '+' || e.key === '=') zoomTo(goal.z * 1.35);
    else if (e.key === '-') zoomTo(goal.z / 1.35);
    else if (e.key === '0' || e.key === 'Escape') { setFocus(''); zoomTo(1); }
    else if (d) {
      if (goal.z > 1.04) { goal.x += d[0] * .08 / goal.z; goal.y += d[1] * .08 / goal.z; limitPan(); }
      else { orbit.ry = clamp(orbit.ry - d[0] * 8, -38, 38); orbit.rx = clamp(orbit.rx + d[1] * 6, -22, 30); orbit.until = clock + 4; }
    } else return;
    e.preventDefault();
  });

  const paintShot = () => {
    const sw = shot.offsetWidth, sh = shot.offsetHeight;
    shot.style.transform = `translate3d(${(cam.x * sw * cam.z).toFixed(1)}px, ${(cam.y * sh * cam.z).toFixed(1)}px, 0) scale(${cam.z.toFixed(3)}) rotateX(${cam.rx.toFixed(2)}deg) rotateY(${cam.ry.toFixed(2)}deg)`;
    shot.style.setProperty('--explode', cam.ex.toFixed(3));
  };
  loop(scene, (dt, t) => {
    if (view !== 'real') return;
    clock = t;
    let rx = orbit.rx, ry = orbit.ry, ex = 1;
    if (goal.z > 1.04) { rx = 3; ry = -4; ex = .25; }
    else if (!orbit.held && !env.reducedMotion) {
      if (hover.inside && !env.coarse) { rx = 6 + hover.ny * 11; ry = hover.nx * 19; orbit.rx = rx; orbit.ry = ry; }
      else if (t > orbit.until) { rx = 10 + Math.cos(t * .5) * 3; ry = -13 + Math.sin(t * .42) * 9; orbit.rx = rx; orbit.ry = ry; }
    }
    const l = env.reducedMotion ? 60 : 7;
    cam.z = damp(cam.z, goal.z, l, dt); cam.x = damp(cam.x, goal.x, l, dt); cam.y = damp(cam.y, goal.y, l, dt);
    cam.rx = damp(cam.rx, rx, l, dt); cam.ry = damp(cam.ry, ry, l, dt); cam.ex = damp(cam.ex, ex, l, dt);
    paintShot();
  });

  /* ---------- Ansicht wechseln ---------- */
  const switches = $$('[data-show]', root);
  switches.forEach((b) => b.addEventListener('click', () => {
    if (view === b.dataset.show) return;
    view = b.dataset.show;
    app.dataset.view = view;
    switches.forEach((s) => s.setAttribute('aria-pressed', String(s === b)));
    hideBubble(); toggleBalance(false);
    if (view === 'real') {
      setFocus(''); zoomTo(1); orbit.until = 0;
      Object.assign(cam, { z: .7, x: 0, y: 0, rx: 34, ry: -42, ex: 3 });   // fliegt herein
      paintShot();
    }
    sfx('whoosh');
  }));

  /* ---------- Start ---------- */
  view2d = fit($('.fs-flow', plant), (s) => {
    view2d = s;
    W = s.w; H = s.h;
    const next = W < 640 ? 'tall' : 'wide';
    if (next !== mode) { mode = next; plant.dataset.mode = mode; applyMode(); }
    S = nodes.mixer.el.offsetWidth || S;
    chips.forEach((c) => { c.w = c.el.offsetWidth || c.w; c.h = c.el.offsetHeight || c.h; });
    dirty = true;
    hideBubble();
    draw(0);
  });
  chart = fit($('.fs-chart', root), (s) => { chart = s; drawChart(); });
  paintBalance(); paintNumbers();
  out.status.textContent = `Run: ${nf0.format(history.hist.length)} Iterationen bis zur Konvergenz`;
}
