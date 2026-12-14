/* FakturaVoice-Demo: Beispiel-Bericht "diktieren" (ohne Mikrofon) -> Positionen fliegen auf die Rechnung
   -> prüfen -> stempeln. Die Daten stehen im HTML (mark-Elemente der Berichte). */

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const num = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const UNIT_WORDS = { 'm²': 'Quadratmeter', 'Std.': 'Stunden', 'Stk.': 'Stück', 'psch.': 'pauschal', m: 'Meter', Eimer: 'Eimer' };

const HINTS = {
  idle: 'Gedrückt halten · kurz antippen läuft von selbst',
  hold: 'Loslassen: das Diktat läuft weiter',
  auto: 'Läuft von selbst · antippen hält an',
  pause: 'Angehalten · halten oder antippen',
  review: 'Prüfen: Häkchen setzen · Menge ziehen · stempeln',
  stamped: 'Demo: Es wurde nichts übertragen.',
};
const MICWORD = { idle: 'Halten', hold: 'Ich höre', auto: 'Läuft', pause: 'Weiter', review: 'Nochmal', stamped: 'Nochmal' };
const MICLABEL = {
  idle: 'Diktat starten: gedrückt halten', hold: 'Diktat läuft, loslassen lässt es weiterlaufen', auto: 'Diktat anhalten',
  pause: 'Diktat fortsetzen', review: 'Beispiel noch einmal diktieren', stamped: 'Beispiel noch einmal diktieren',
};

export default function (root, bx) {
  const { env, clamp, damp, $, $$ } = bx;
  const calm = env.reducedMotion;
  const stage = $('.faktura-stage', root), mic = $('.faktura-mic', root), micword = $('.faktura-micword', root);
  const micarea = $('.faktura-micarea', root), ringfill = $('.faktura-ringfill', root), hint = $('.faktura-hint', root);
  const status = $('.faktura-status', root), idleText = $('.faktura-idle', root);
  const desk = $('.faktura-desk', root), sheet = $('.faktura-sheet', root), paper = $('.faktura-paper', root);
  const imprint = $('.faktura-imprint', root), stamp = $('.faktura-stamp', root), stampBtn = $('.faktura-stampbtn', root);
  const steps = $$('.faktura-steps li', root), jobButtons = $$('[data-job]', root);
  const jobTitle = $('.faktura-jobtitle', root), badge = $('.faktura-badge', root);
  const out = { net: $('.faktura-net', root), tax: $('.faktura-tax', root), total: $('.faktura-total', root) };

  /* ---------- Berichte aus dem HTML lesen und in Wörter zerlegen ---------- */
  const jobs = {};
  for (const p of $$('.faktura-report', root)) {
    const words = [], items = [];
    const wrap = (textNode, item) => {
      const frag = document.createDocumentFragment();
      for (const part of textNode.textContent.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { frag.append(part); continue; }
        const el = document.createElement('span');
        el.className = 'faktura-w';
        el.textContent = part;
        frag.append(el);
        const letters = part.replace(/[^\p{L}\p{N}]/gu, '').length;
        let dur = letters ? 0.085 + letters * 0.027 + (/\d/.test(part) ? 0.18 : 0) : 0.03;
        if (/,$/.test(part)) dur += 0.14;
        if (/\.“?$/.test(part)) dur += 0.24;
        words.push({ el, dur, letters, item: -1, mark: item?.mark });
      }
      textNode.replaceWith(frag);
    };
    for (const node of [...p.childNodes]) {
      if (node.nodeType === 3) { wrap(node); continue; }
      const d = node.dataset;
      const item = { mark: node, short: d.short, name: d.name, qty: Number(d.qty), unit: d.unit, price: Number(d.price) };
      for (const t of [...node.childNodes]) wrap(t, item);
      items.push(item);
      words[words.length - 1].item = items.length - 1;
    }
    jobs[p.dataset.report] = { key: p.dataset.report, el: p, words, items, title: p.dataset.title };
  }

  /* ---------- Zustand ---------- */
  let job = jobs.maler, state = 'idle', idx = 0, wait = 0, epoch = 0, landed = 0, touched = false, dragged = false;
  let energy = 0, stampBusy = false;
  const flights = new Set();
  const timers = new Set();
  const later = (ms, fn) => {
    const mine = epoch;
    const id = setTimeout(() => { timers.delete(id); if (mine === epoch) fn(); }, ms);
    timers.add(id);
  };
  const say = (text) => { status.textContent = text; };

  /* ---------- Rechnungszeilen ---------- */
  const rows = $$('.faktura-row', root).map((tr, i) => {
    const row = {
      tr, i, filled: false, checked: true, qty: 0,
      check: $('input', tr), name: $('.faktura-name', tr), price: $('.faktura-unitprice', tr),
      pill: $('.faktura-qty', tr), val: $('.faktura-qtyval', tr), unit: $('.faktura-unit', tr), amount: $('.faktura-amount', tr),
    };
    row.check.addEventListener('change', () => {
      row.checked = row.check.checked;
      tr.classList.toggle('is-off', !row.checked);
      bx.sfx('tick');
      totals();
      sync();
    });
    let acc = 0, moved = 0;
    bx.drag(row.pill, {
      start() {
        if (!editable(row)) return false;
        acc = 0; moved = 0;
        row.pill.classList.add('is-drag');
      },
      move(s) {
        acc += s.dx; moved += Math.abs(s.dx);
        const n = Math.trunc(acc / 9);
        if (n) { acc -= n * 9; change(row, n); }
      },
      end(s) {
        row.pill.classList.remove('is-drag');
        if (moved < 5 && s.event.type === 'pointerup') change(row, s.x < row.pill.offsetWidth / 2 ? -1 : 1);
      },
    });
    row.pill.addEventListener('keydown', (e) => {
      const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 }[e.key];
      if (!d || !editable(row)) return;
      e.preventDefault();
      change(row, d);
    });
    return row;
  });

  const item = (row) => job.items[row.i];
  const editable = (row) => row.filled && row.checked && state !== 'stamped' && !stampBusy;
  const stepOf = (it) => (it.unit === 'Std.' ? 0.5 : 1);
  const maxOf = (it) => Math.max(10, Math.ceil(it.qty * 4));

  function paintQty(row) {
    const it = item(row);
    row.val.textContent = num.format(row.qty);
    row.amount.textContent = euro.format(row.qty * it.price);
    if (row.pill.getAttribute('role')) {
      row.pill.setAttribute('aria-valuenow', row.qty);
      row.pill.setAttribute('aria-valuetext', `${num.format(row.qty)} ${UNIT_WORDS[it.unit] || it.unit}`);
    }
  }

  function change(row, n) {
    const it = item(row), step = stepOf(it);
    const next = clamp(Math.round((row.qty + n * step) / step) * step, step, maxOf(it));
    if (next === row.qty) return;
    row.qty = next;
    if (!dragged) { dragged = true; $('.faktura-drag', root)?.remove(); }
    paintQty(row);
    totals();
    bx.sfx('tick', 0.8);
  }

  /* ---------- Summen ---------- */
  const shown = { net: 0, tax: 0, total: 0 }, target = { net: 0, tax: 0, total: 0 };
  function totals() {
    const net = rows.reduce((sum, r) => sum + (r.filled && r.checked ? r.qty * item(r).price : 0), 0);
    target.net = Math.round(net * 100) / 100;
    target.tax = Math.round(net * 19) / 100;
    target.total = Math.round((target.net + target.tax) * 100) / 100;
    if (calm) { Object.assign(shown, target); paintTotals(); }
  }
  function paintTotals() {
    for (const k in out) {
      const text = euro.format(shown[k]);
      if (out[k].textContent !== text) out[k].textContent = text;
    }
  }

  /* ---------- Darstellung des Zustands ---------- */
  /* Gestapelt liegt die Rechnung tiefer: dann meldet die Hinweiszeile den Stand mit */
  const stacked = matchMedia('(max-width: 860px)');
  function paintHint() {
    const live = state === 'hold' || state === 'auto';
    hint.textContent = stacked.matches && live && landed
      ? `↓ ${landed} von ${job.items.length} auf der Rechnung · ${euro.format(target.total)}`
      : HINTS[state];
  }
  stacked.addEventListener('change', () => paintHint());

  function sync() {
    root.dataset.state = state;
    micword.textContent = MICWORD[state];
    mic.setAttribute('aria-label', MICLABEL[state]);
    paintHint();
    const phase = state === 'review' ? 1 : state === 'stamped' ? 2 : 0;
    steps.forEach((li, i) => {
      li.classList.toggle('is-on', i === phase && state !== 'stamped');
      li.classList.toggle('is-done', i < phase || state === 'stamped');
      if (i === phase) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
    idleText.style.visibility = state === 'idle' && idx === 0 ? 'visible' : 'hidden';
    badge.textContent = state === 'stamped' ? 'Angelegt (Demo)' : 'Entwurf';
    for (const r of rows) {
      const can = editable(r);
      r.check.disabled = !r.filled || state === 'stamped' || stampBusy;
      if (can) {
        r.pill.setAttribute('role', 'spinbutton');
        r.pill.tabIndex = 0;
        r.pill.setAttribute('aria-label', `Menge ${item(r).name}, ziehen oder Pfeiltasten`);
        r.pill.setAttribute('aria-valuemin', stepOf(item(r)));
        r.pill.setAttribute('aria-valuemax', maxOf(item(r)));
        paintQty(r);
      } else {
        for (const a of ['role', 'tabindex', 'aria-label', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext']) r.pill.removeAttribute(a);
      }
    }
    const ready = state === 'review' && landed >= job.items.length && rows.some((r) => r.filled && r.checked);
    if (state === 'stamped') {
      stampBtn.textContent = 'Nächsten Bericht diktieren →';
      stampBtn.disabled = false;
    } else {
      stampBtn.textContent = 'In Lexware Office übernehmen';
      stampBtn.disabled = !ready || stampBusy;
    }
    if (ready && !dragged && !$('.faktura-drag', root)) {
      const tip = document.createElement('span');
      tip.className = 'faktura-drag';
      tip.setAttribute('aria-hidden', 'true');
      tip.textContent = '↔ Ziehen';
      rows.find((r) => editable(r))?.pill.append(tip);
    } else if (!ready) $('.faktura-drag', root)?.remove();
  }

  function setState(next) { state = next; sync(); }

  function reset(next = job) {
    epoch++;
    timers.forEach(clearTimeout); timers.clear();
    flights.forEach((f) => { f.anim.cancel(); f.chip.remove(); }); flights.clear();
    job = next;
    idx = 0; wait = 0.12; landed = 0; stampBusy = false;
    for (const j of Object.values(jobs)) {
      j.el.classList.toggle('is-active', j === job);
      for (const w of j.words) { w.el.classList.remove('is-said', 'is-now'); w.mark?.classList.remove('is-lit'); }
    }
    jobTitle.textContent = job.title;
    jobButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.job === job.key)));
    rows.forEach((r, i) => {
      const it = job.items[i];
      r.filled = false; r.checked = true; r.qty = it.qty;
      r.check.checked = true;
      r.check.setAttribute('aria-label', `Position übernehmen: ${it.name}`);
      r.tr.classList.remove('is-off', 'is-new');
      r.tr.classList.add('is-empty');
      $('.faktura-drag', r.tr)?.remove();
      r.name.textContent = it.name;
      r.price.textContent = it.unit === 'psch.' ? `${euro.format(it.price)} pauschal` : `${euro.format(it.price)} je ${it.unit}`;
      r.unit.textContent = it.unit;
      paintQty(r);
    });
    imprint.classList.remove('is-on');
    stamp.getAnimations().forEach((a) => a.cancel());
    ringfill.style.strokeDashoffset = 100;
    totals();
    setState('idle');
  }

  /* ---------- Diktat ---------- */
  function speak() {
    const w = job.words[idx];
    job.words[idx - 1]?.el.classList.remove('is-now');
    w.el.classList.add('is-said', 'is-now');
    if (w.letters) energy = Math.min(1, 0.55 + Math.random() * 0.45);
    ringfill.style.strokeDashoffset = 100 - ((idx + 1) / job.words.length) * 100;
    idx++;
    wait += w.dur;
    if (w.item >= 0) recognize(w.item);
  }

  function finish() {
    job.words.at(-1).el.classList.remove('is-now');
    setState('review');
    say(`${job.items.length} Positionen erkannt. Bitte prüfen.`);
    bx.sfx('success', 0.6);
  }

  function recognize(i) {
    const it = job.items[i];
    it.mark.classList.add('is-lit');
    if (calm) { land(i); return; }
    later(160, () => launch(i));
    later(1400, () => land(i)); /* Sicherheitsnetz, falls die Animation nicht zu Ende läuft */
  }

  function land(i) {
    const r = rows[i];
    if (r.filled) return;
    r.filled = true;
    r.tr.classList.remove('is-empty');
    if (!calm) r.tr.classList.add('is-new');
    landed++;
    totals();
    sync();
  }

  function launch(i) {
    const it = job.items[i], r = rows[i];
    const box = stage.getBoundingClientRect();
    const from = it.mark.getClientRects()[0], to = r.name.parentElement.getBoundingClientRect();
    if (!box.width || !from) { land(i); return; }
    const chip = document.createElement('span');
    chip.className = 'faktura-chip';
    chip.setAttribute('aria-hidden', 'true');
    chip.innerHTML = `<b>${num.format(it.qty)} ${it.unit}</b>${it.short}`;
    stage.append(chip);
    const half = chip.offsetWidth / 2 + 4;
    const sx = clamp(from.left + from.width / 2 - box.left, half, box.width - half), sy = from.top + from.height / 2 - box.top;
    const ex = clamp(to.left + to.width / 2 - box.left, half, box.width - half), ey = to.top + to.height / 2 - box.top;
    const stacked = ey - sy > 180;
    const cx = stacked ? sx + (sx < box.width / 2 ? -50 : 50) : (sx + ex) / 2;
    const cy = stacked ? sy - 40 : Math.max(20, Math.min(sy, ey) - 120);
    const frames = [];
    for (let k = 0; k <= 18; k++) {
      const u = k / 18, t = bx.ease.inOut(u), v = 1 - t;
      const x = v * v * sx + 2 * v * t * cx + t * t * ex, y = v * v * sy + 2 * v * t * cy + t * t * ey;
      const s = 0.7 + Math.sin(Math.PI * u) * 0.55 + u * 0.1;
      frames.push({ offset: u, opacity: u > 0.93 ? 0.3 : 1, transform: `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${Math.sin(u * Math.PI * 2) * 7}deg) scale(${s})` });
    }
    const anim = chip.animate(frames, { duration: 780, fill: 'forwards' });
    const flight = { anim, chip };
    flights.add(flight);
    bx.sfx('whoosh', 0.35);
    anim.onfinish = () => {
      flights.delete(flight);
      chip.remove();
      land(i);
      const hit = r.name.parentElement.getBoundingClientRect();
      if (hit.width) bx.burst(hit.left + hit.width * 0.35, hit.top + hit.height / 2, { color: '#ffb02e', count: 14, power: 0.55 });
      sheet.animate([{ scale: 1 }, { scale: 1.012 }, { scale: 1 }], { duration: 220, easing: 'ease-out' });
      bx.sfx('pop', 0.7);
    };
  }

  /* ---------- Halten / Antippen ---------- */
  let pressed = false, pressedAt = 0, pressedFrom = 'idle';
  function press() {
    if (pressed || stampBusy) return;
    pressed = true; touched = true;
    pressedAt = performance.now();
    pressedFrom = state;
    if (state === 'review' || state === 'stamped') reset();
    const fresh = idx === 0;
    setState('hold');
    energy = 1;
    if (fresh) say('Diktat läuft.');
    ring(1);
    bx.sfx('pop');
  }
  function release() {
    if (!pressed) return;
    pressed = false;
    if (state !== 'hold') return;
    const short = performance.now() - pressedAt < 320;
    setState(short && pressedFrom === 'auto' ? 'pause' : 'auto');
  }

  /* Finger auf dem fertigen Entwurf: erst nach kurzem Moment neu beginnen, damit Wischen nichts löscht */
  let arm = 0;
  mic.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    try { mic.setPointerCapture(e.pointerId); } catch { /* synthetische Ereignisse */ }
    if (e.pointerType === 'touch' && (state === 'review' || state === 'stamped')) {
      arm = setTimeout(() => { arm = 0; press(); }, 220);
    } else press();
  });
  mic.addEventListener('pointerup', () => {
    if (arm) { clearTimeout(arm); arm = 0; press(); }
    release();
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    mic.addEventListener(type, () => { clearTimeout(arm); arm = 0; release(); });
  }
  mic.addEventListener('contextmenu', (e) => e.preventDefault());
  mic.addEventListener('keydown', (e) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (!e.repeat) press();
  });
  mic.addEventListener('keyup', (e) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    release();
  });
  mic.addEventListener('blur', release);
  addEventListener('blur', release);
  /* Aktivierung ohne Zeiger und Tasten (z. B. Screenreader) */
  mic.addEventListener('click', (e) => {
    if (e.detail !== 0 || performance.now() - pressedAt < 600) return;
    press();
    pressedAt = 0;
    release();
  });

  jobButtons.forEach((b) => b.addEventListener('click', () => {
    touched = true;
    reset(jobs[b.dataset.job]);
    bx.sfx('tick');
    ring(0.6);
    say(`Beispiel ${b.textContent} gewählt.`);
  }));
  root.addEventListener('click', () => { touched = true; }); /* click statt pointerdown: Wischen zählt nicht */
  root.addEventListener('focusin', () => { touched = true; });

  /* ---------- Stempel ---------- */
  stampBtn.addEventListener('click', () => {
    touched = true;
    if (state === 'stamped') {
      const keys = Object.keys(jobs);
      reset(jobs[keys[(keys.indexOf(job.key) + 1) % keys.length]]);
      mic.focus({ preventScroll: true });
      mic.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
      return;
    }
    if (state !== 'review' || stampBusy) return;
    stampBusy = true;
    sync();
    if (calm) { impact(); return; }
    bx.sfx('whoosh', 0.8);
    /* Beschleunigung je Abschnitt, damit der Aufschlag zeitlich exakt bei 45 % liegt */
    const HIT = 0.45, DURATION = 1100;
    stamp.animate([
      { offset: 0, opacity: 0, transform: 'translateY(-130px) scale(1.7) rotate(-22deg)', easing: 'ease-out' },
      { offset: 0.24, opacity: 1, transform: 'translateY(-150px) scale(1.6) rotate(-19deg)', easing: 'cubic-bezier(.6, 0, 1, .6)' },
      { offset: HIT, opacity: 1, transform: 'translateY(2px) scale(1) rotate(-9deg)', easing: 'ease-out' },
      { offset: 0.54, opacity: 1, transform: 'translateY(6px) scale(1.06, .92) rotate(-9deg)' },
      { offset: 0.66, opacity: 1, transform: 'translateY(4px) scale(1.02, .96) rotate(-9deg)', easing: 'ease-in' },
      { offset: 0.84, opacity: 1, transform: 'translateY(-80px) scale(1.2) rotate(-3deg)' },
      { offset: 1, opacity: 0, transform: 'translateY(-160px) scale(1.4) rotate(6deg)' },
    ], { duration: DURATION });
    later(HIT * DURATION, impact);
  });

  function impact() {
    stampBusy = false;
    imprint.classList.add('is-on');
    setState('stamped');
    say('Angelegt (Demo). Es wurde nichts an Lexware Office übertragen.');
    bx.toast('Angelegt (Demo) · nichts wurde übertragen');
    bx.sfx('punch', 1.2);
    later(160, () => bx.sfx('bell', 0.5));
    bx.shake(sheet, 14);
    bx.shake(stage, 5);
    const r = imprint.getBoundingClientRect();
    if (r.width) {
      bx.burst(r.left + r.width / 2, r.top + r.height / 2, { color: '#ff6a3d', count: 34, power: 1.1 });
      bx.burst(r.left + r.width * 0.12, r.bottom, { color: '#ffc04d', count: 12, power: 0.6 });
      bx.burst(r.right - r.width * 0.12, r.top, { color: '#ffc04d', count: 12, power: 0.6 });
    }
  }

  /* ---------- Wellenform ---------- */
  let micR = 68, boost = 0, phase = 0, ringClock = 0;
  const rings = [];
  const ring = (strength) => { if (!calm) rings.push({ t: 0, k: strength }); };
  const LAYERS = [
    { color: '255,192,77', alpha: 0.95, width: 2.6, f: 2.1, f2: 5.3, speed: 5.2, off: 0, h: 1 },
    { color: '255,128,48', alpha: 0.7, width: 2, f: 3.2, f2: 7.1, speed: -4.1, off: 1.7, h: 0.82 },
    { color: '255,81,65', alpha: 0.5, width: 1.6, f: 1.4, f2: 4.2, speed: 3.3, off: 3.1, h: 0.7 },
    { color: '255,236,190', alpha: 0.6, width: 1, f: 4.4, f2: 9.4, speed: -6.4, off: 4.4, h: 0.55 },
    { color: '255,192,77', alpha: 0.25, width: 1, f: 2.7, f2: 3.3, speed: 2.2, off: 5.2, h: 1.18 },
  ];

  function draw(surface, dt, t) {
    const { ctx, w, h } = surface;
    if (!w) return;
    const live = state === 'hold' || state === 'auto';
    const base = state === 'hold' ? 0.3 : state === 'auto' ? 0.2 : state === 'pause' ? 0.08 : 0.1 + Math.sin(t * 1.4) * 0.03;
    boost = damp(boost, base + (live ? energy * (state === 'hold' ? 0.8 : 0.55) : 0), 16, dt || 1);
    phase += dt * (0.35 + boost * 1.1);
    const cx = w / 2, cy = h / 2;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    const amp = boost * h * 0.4;
    for (const l of LAYERS) {
      ctx.beginPath();
      for (let x = 0; x <= w + 3; x += 4) {
        const u = x / w;
        const taper = Math.pow(Math.max(0, Math.sin(Math.PI * u)), 1.6);
        const y = cy + taper * amp * l.h * (
          Math.sin(u * l.f * 6.283 + phase * l.speed + l.off) * 0.72 +
          Math.sin(u * l.f2 * 6.283 - phase * l.speed * 1.4 + l.off * 2) * 0.28);
        if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.strokeStyle = l.paint;
      ctx.globalAlpha = 0.16;
      ctx.lineWidth = l.width * 6;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = l.width;
      ctx.stroke();
    }

    /* Strahlenkranz um den Knopf */
    const R = micR + 17, n = 84;
    ctx.lineWidth = 2.6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const s = Math.abs(Math.sin(i * 0.67 + phase * 6) * Math.sin(i * 0.23 - phase * 3.4));
      const len = 2 + boost * 30 * (0.2 + 0.8 * s);
      ctx.strokeStyle = `rgba(255,${Math.round(150 + 80 * s)},70,${0.28 + boost * 0.6})`;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      ctx.lineTo(cx + Math.cos(a) * (R + len), cy + Math.sin(a) * (R + len));
      ctx.stroke();
    }

    for (let i = rings.length - 1; i >= 0; i--) {
      const g = rings[i];
      g.t += dt;
      const k = g.t / 0.9;
      if (k >= 1) { rings.splice(i, 1); continue; }
      ctx.strokeStyle = `rgba(255,192,77,${(1 - k) * 0.6 * g.k})`;
      ctx.lineWidth = 3 * (1 - k) + 0.5;
      ctx.beginPath();
      ctx.arc(cx, cy, micR + bx.ease.out(k) * Math.max(0, h / 2 - micR - 3), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  /* fit() ruft den Rückruf sofort auf: deshalb erst nach den Ebenen, mit der übergebenen Fläche */
  const wave = bx.fit($('.faktura-wave', root), (surface) => {
    micR = mic.offsetWidth / 2;
    for (const l of LAYERS) {
      /* zu den Rändern hin ausblenden */
      const g = surface.ctx.createLinearGradient(0, 0, surface.w, 0);
      g.addColorStop(0, `rgba(${l.color},0)`);
      g.addColorStop(0.22, `rgba(${l.color},${l.alpha})`);
      g.addColorStop(0.78, `rgba(${l.color},${l.alpha})`);
      g.addColorStop(1, `rgba(${l.color},0)`);
      l.paint = g;
    }
    draw(surface, 0, 0);
  });

  /* ---------- Papier: neigt sich, richtet sich beim Zugreifen auf ---------- */
  const hand = bx.pointer(desk);
  let rx = 0, ry = 0, roll = 0;
  function tilt(dt, t) {
    if (calm || env.coarse) return;
    const reach = hand.inside || paper.contains(document.activeElement) || stampBusy;
    const soft = state === 'review' || state === 'stamped' ? 0.45 : 1;
    const gx = reach ? 0 : (5 + Math.sin(t * 0.7) * 1.4) * soft;
    const gy = reach ? 0 : (-9 + Math.sin(t * 0.47) * 2.4) * soft;
    rx = damp(rx, gx, 6, dt); ry = damp(ry, gy, 6, dt); roll = damp(roll, reach ? 0 : 0.6 * soft, 6, dt);
    /* ganz flach = keine Transformation, damit die Schrift gestochen scharf bleibt */
    sheet.style.transform = Math.abs(rx) + Math.abs(ry) < 0.05 ? '' : `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${roll.toFixed(2)}deg)`;
  }

  /* ---------- Selbstlauf, wenn niemand zugreift ---------- */
  let seen = false, idleFor = 0;
  new IntersectionObserver(([e]) => { seen = e.intersectionRatio >= 0.4; }, { threshold: [0, 0.4, 0.6] }).observe(stage);

  reset(jobs.maler);
  Object.assign(shown, target);
  paintTotals();

  bx.loop(stage, (dt, t) => {
    if (!touched && state === 'idle' && seen && !calm) {
      idleFor += dt;
      if (idleFor > 3.2) { touched = true; setState('auto'); ring(1); }
    }
    if (state === 'hold' || state === 'auto') {
      wait -= dt * (state === 'hold' ? 1.1 : 1);
      while (wait <= 0 && idx < job.words.length) speak();
      if (idx >= job.words.length && wait <= 0) finish();
    }
    if (state === 'hold') {
      ringClock += dt;
      if (ringClock > 0.5) { ringClock = 0; ring(0.8); }
    }
    energy = damp(energy, 0, 6, dt);
    let moving = false;
    for (const k in shown) {
      if (shown[k] === target[k]) continue;
      moving = true;
      shown[k] = damp(shown[k], target[k], 14, dt);
      if (Math.abs(shown[k] - target[k]) < 0.05) shown[k] = target[k];
    }
    if (moving) paintTotals();
    draw(wave, calm ? 0 : dt, calm ? 0 : t);
    tilt(dt, t);
  });
}
