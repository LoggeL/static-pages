/* Block „agents“: Ereignis in den Kern werfen, Agentennetz arbeiten sehen, als Mensch freigeben. */
export default function (root, bx) {
  const { env, clamp, rand, $, $$, loop, fit, sfx, burst, shake } = bx;
  const calm = env.reducedMotion;
  const TAU = Math.PI * 2;
  const LIME = '#c2f970', RED = '#ff5141';

  const stage = $('.agents-stage', root);
  const graph = $('.agents-graph', root);
  const canvas = $('canvas', graph);
  const log = $('.agents-log', root);
  const side = $('.agents-side', root);
  const source = $('.agents-source', root);
  const result = $('.agents-result', root);
  const gateState = $('.agents-gatestate', root);
  const wait = $('.agents-wait', root);
  const stamp = $('.agents-stamp', root);
  const status = $('.agents-status', root);
  const pop = $('.agents-pop', graph);
  const drop = $('.agents-drop', graph);
  const stepEls = $$('.agents-steps li', root);
  const cards = $$('.agents-card', root);
  const docs = $$('.agents-doc', root);
  const outcomes = $$('.agents-outcome', root);
  const viewButtons = $$('.agents-views button', side);
  const btnOk = $('[data-act="approve"]', root), btnBack = $('[data-act="return"]', root), btnNext = $('[data-act="next"]', root);

  /* Sprung zur Freigabe (nur schmal sichtbar) */
  const jump = document.createElement('button');
  jump.type = 'button'; jump.className = 'agents-jump'; jump.textContent = 'Zur Freigabe ↓'; jump.hidden = true;
  graph.append(jump);

  const scripts = Object.fromEntries($$('[data-script]', root).map((ol) => [ol.dataset.script, $$('li', ol).map((li) => ({
    from: li.dataset.from, to: li.dataset.to, text: li.textContent.trim(), marks: (li.dataset.mark || '').split(' ').filter(Boolean),
  }))]));

  /* ---------- Knoten & Kanten ---------- */
  const SHORT = { orc: 'Orchestrator', doc: 'Dokument', data: 'Daten', qual: 'Qualität', human: 'Mensch', search: 'Suche', py: 'Python', db: 'Datenbank', rules: 'Regelwerk' };
  const nodes = {};
  for (const el of $$('.agents-node', graph)) {
    const id = el.dataset.node;
    nodes[id] = {
      id, el, name: $('span', el).textContent, color: el.style.getPropertyValue('--c').trim(),
      xy: el.dataset.xy.split(',').map(Number), mxy: el.dataset.mxy.split(',').map(Number),
      x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, hx: 0, hy: 0, r: 35, glow: 0, phase: rand(0, TAU), drag: false,
    };
  }
  const list = Object.values(nodes);
  const edges = [['orc', 'doc', 0.12], ['orc', 'data', -0.12], ['orc', 'qual', -0.1], ['orc', 'human', 0.1], ['doc', 'search', 0.16], ['data', 'py', -0.16], ['data', 'db', -0.2], ['qual', 'rules', -0.18]]
    .map(([a, b, bow]) => ({ a, b, bow, heat: 0, color: nodes[b].color, rest: 0, phase: Math.random() }));
  const edgeFor = (a, b) => edges.find((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));

  const place = () => { for (const n of list) n.el.style.translate = `${n.x.toFixed(1)}px ${n.y.toFixed(1)}px`; };

  let placed = false;
  const view = fit(canvas, (s) => {
    const narrow = s.w < 520;
    for (const n of list) {
      const [px, py] = narrow ? n.mxy : n.xy;
      const hx = (s.w * px) / 100, hy = (s.h * py) / 100;
      if (placed) { n.x += hx - n.hx; n.y += hy - n.hy; } else { n.x = hx; n.y = hy; }
      n.hx = hx; n.hy = hy; n.r = n.el.offsetWidth / 2 || n.r;
    }
    for (const e of edges) e.rest = Math.hypot(nodes[e.b].hx - nodes[e.a].hx, nodes[e.b].hy - nodes[e.a].hy);
    placed = true;
    graph.classList.add('is-live');
    graph.style.setProperty('--dx', `${nodes.orc.hx}px`);
    graph.style.setProperty('--dy', `${nodes.orc.hy + nodes.orc.r + (narrow ? 26 : 34)}px`);
    place();
  });

  function physics(dt, t) {
    for (const n of list) {
      let tx = n.hx, ty = n.hy;
      if (!calm && n.id !== 'orc') { tx += Math.sin(t * 0.8 + n.phase) * 4; ty += Math.cos(t * 0.65 + n.phase * 1.7) * 4; }
      n.ax = (tx - n.x) * 70 - n.vx * 9; n.ay = (ty - n.y) * 70 - n.vy * 9;
    }
    for (const e of edges) {
      const a = nodes[e.a], b = nodes[e.b], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
      const f = ((d - e.rest) * 16) / d;
      a.ax += dx * f; a.ay += dy * f; b.ax -= dx * f; b.ay -= dy * f;
    }
    for (const n of list) {
      if (n.drag) continue;
      n.vx += n.ax * dt; n.vy += n.ay * dt; n.x += n.vx * dt; n.y += n.vy * dt;
      n.x = clamp(n.x, n.r, Math.max(n.r, view.w - n.r));
      n.y = clamp(n.y, n.r, Math.max(n.r, view.h - n.r - 12));
    }
  }
  const kick = (n, dx, dy, force) => {
    if (calm) return;
    const d = Math.hypot(dx, dy) || 1;
    n.vx += (dx / d) * force; n.vy += (dy / d) * force;
  };

  /* ---------- Zeichnen ---------- */
  let packets = [], ripples = [], sparks = [], timers = [];
  let energy = 0, active = null, run = null, clock = 0;

  const sprites = new Map();
  function glow(ctx, x, y, r, color, alpha) {
    let s = sprites.get(color);
    if (!s) {
      s = document.createElement('canvas'); s.width = s.height = 128;
      const g = s.getContext('2d'), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, `${color}ff`); grad.addColorStop(0.35, `${color}66`); grad.addColorStop(1, `${color}00`);
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
      sprites.set(color, s);
    }
    ctx.globalAlpha = clamp(alpha);
    ctx.drawImage(s, x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  }
  const control = (e) => {
    const a = nodes[e.a], b = nodes[e.b];
    return [(a.x + b.x) / 2 - (b.y - a.y) * e.bow, (a.y + b.y) / 2 + (b.x - a.x) * e.bow];
  };
  const along = (e, u) => {
    const a = nodes[e.a], b = nodes[e.b], [cx, cy] = control(e), v = 1 - u;
    return [v * v * a.x + 2 * v * u * cx + u * u * b.x, v * v * a.y + 2 * v * u * cy + u * u * b.y];
  };

  function draw(t) {
    if (!view?.ctx) return;
    const { ctx, w, h } = view;
    if (!w || !h) return;
    const core = nodes.orc;
    ctx.clearRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, core.x, core.y, core.r * 3.1, LIME, 0.11 + energy * 0.35);
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      ctx.setLineDash([2 + i * 3, 7 + i * 4]);
      ctx.lineDashOffset = t * (16 - i * 4) * (i % 2 ? 1 : -1);
      ctx.strokeStyle = `rgba(194,249,112,${clamp(0.3 - i * 0.09 + energy * 0.25)})`;
      ctx.beginPath(); ctx.arc(core.x, core.y, core.r + 11 + i * (core.r * 0.36), 0, TAU); ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.lineCap = 'round';
    for (const e of edges) {
      const a = nodes[e.a], b = nodes[e.b], [cx, cy] = control(e);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(cx, cy, b.x, b.y);
      ctx.strokeStyle = 'rgba(220,240,225,.14)'; ctx.lineWidth = 1.2; ctx.stroke();
      if (e.heat > 0.01) {
        ctx.strokeStyle = e.color;
        ctx.globalAlpha = e.heat * 0.16; ctx.lineWidth = 9; ctx.stroke();
        ctx.globalAlpha = e.heat * 0.85; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (!calm) {
        const [px, py] = along(e, (t * 0.14 + e.phase) % 1);
        ctx.fillStyle = 'rgba(220,240,225,.38)'; ctx.beginPath(); ctx.arc(px, py, 1.6, 0, TAU); ctx.fill();
      }
    }

    ctx.globalCompositeOperation = 'lighter';
    for (const n of list) if (n.glow > 0.02) glow(ctx, n.x, n.y, n.r * 2.5, n.color, n.glow * 0.42);
    for (const p of packets) {
      for (let k = 14; k >= 0; k--) {
        const u = p.t - k * 0.024;
        if (u < 0 || u > 1) continue;
        const [x, y] = along(p.edge, p.rev ? 1 - u : u);
        if (!k) { glow(ctx, x, y, 22, p.color, 0.95); ctx.fillStyle = '#fff'; } else ctx.fillStyle = p.color;
        ctx.globalAlpha = 1 - k / 15;
        ctx.beginPath(); ctx.arc(x, y, k ? 4.4 * (1 - k / 17) : 3.6, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    for (const r of ripples) {
      const k = r.t / r.life;
      if (k < 0) continue;
      ctx.globalAlpha = 1 - k; ctx.strokeStyle = r.color; ctx.lineWidth = 2.5 * (1 - k) + 0.5;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.from + (r.to - r.from) * (1 - (1 - k) ** 3), 0, TAU); ctx.stroke();
    }
    for (const s of sparks) {
      ctx.globalAlpha = 1 - s.t / s.life; ctx.strokeStyle = s.color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.045, s.y - s.vy * 0.045); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    if (active && run && run.phase === 'run') {
      const rad = active.r * 1.14 + 9;
      ctx.strokeStyle = active.color; ctx.lineWidth = 2.5;
      for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.arc(active.x, active.y, rad, t * 4.5 + i * Math.PI, t * 4.5 + i * Math.PI + 1.15); ctx.stroke(); }
    }
  }

  function ripple(n, color, to = 120, delay = 0, life = 0.8) {
    if (!calm) ripples.push({ x: n.x, y: n.y, from: n.r, to, t: -delay, life, color });
  }
  function spray(n, color, count) {
    if (calm) return;
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU), v = rand(60, 230);
      sparks.push({ x: n.x + Math.cos(a) * n.r * 0.9, y: n.y + Math.sin(a) * n.r * 0.9, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: rand(0.25, 0.6), color });
    }
  }

  /* ---------- Anzeige-Helfer ---------- */
  const later = (sec, fn) => timers.push({ t: sec, fn });
  const setStep = (i) => stepEls.forEach((li, k) => { li.classList.toggle('is-now', k === i); li.classList.toggle('is-done', k < i); });
  const setView = (v) => { side.dataset.view = v; viewButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v))); };
  const cardOf = (id) => cards.find((c) => c.dataset.case === id);
  const setCardState = (id, text) => { $('.agents-card-state', cardOf(id)).textContent = text; };
  const current = (arr) => arr.find((el) => el.dataset.case === run?.id);
  const setGate = (state, label) => { result.dataset.state = state; gateState.textContent = label; };
  const setStamp = (text, cls = '') => {
    stamp.className = 'agents-stamp';
    stamp.textContent = text;
    if (text) { void stamp.offsetWidth; stamp.className = `agents-stamp is-on ${cls}`; }
  };
  const setButtons = (mode) => {
    const done = mode === 'done';
    btnOk.hidden = btnBack.hidden = done;
    btnNext.hidden = !done;
    btnOk.disabled = btnBack.disabled = mode !== 'gate';
  };

  function activate(n) {
    for (const m of list) m.el.classList.remove('is-active');
    active = n;
    if (!n) return;
    n.el.classList.add('is-active', 'is-used');
    n.glow = 1;
  }

  function addLog(a, b, text, color = a?.color) {
    const li = document.createElement('li'), who = document.createElement('b'), what = document.createElement('span');
    if (color) li.style.setProperty('--c', color);
    if (!a) who.textContent = 'System';
    else if (a === b) who.textContent = SHORT[a.id];
    else {
      const from = document.createElement('i');
      from.className = 'agents-from'; from.textContent = `${SHORT[a.id]} `;
      who.append(from, `→ ${SHORT[b.id]}`);
    }
    what.textContent = text;
    li.append(who, what);
    log.append(li);
    while (log.children.length > 4) log.firstElementChild.remove();
  }

  function flash(mark) {
    const doc = current(docs);
    if (!doc) return;
    for (const el of $$(`[data-mark="${mark}"]`, doc)) {
      el.classList.remove('is-flash'); void el.getBoundingClientRect(); el.classList.add('is-flash');
    }
  }
  function setMark(mark) {
    for (const el of $$(`[data-mark="${mark}"]`, current(docs))) el.classList.add('is-on');
    const outcome = current(outcomes);
    wait.hidden = true; outcome.hidden = false;
    $(`li[data-ref="${mark}"]`, outcome)?.classList.remove('is-pending');
    if (stepEls[1].classList.contains('is-now')) setStep(2);
    sfx('tick', 0.8);
  }

  /* ---------- Ablauf ---------- */
  function reset(id) {
    packets = []; ripples = []; sparks = []; timers = [];
    $$('.agents-ghost', stage).forEach((g) => g.remove());
    if (run && run.phase !== 'ok' && run.phase !== 'hand') setCardState(run.id, '');
    run = null;
    activate(null);
    for (const n of list) { n.glow = 0; n.el.classList.remove('is-used', 'is-wait', 'is-ok'); }
    for (const c of cards) c.classList.remove('is-sending', 'is-on');
    docs.forEach((d) => {
      d.hidden = d.dataset.case !== id;
      $$('[data-mark]', d).forEach((m) => m.classList.remove('is-on', 'is-flash'));
    });
    outcomes.forEach((o) => {
      o.hidden = true;
      $$('li', o).forEach((li) => li.classList.add('is-pending'));
    });
    wait.hidden = false;
    source.classList.remove('is-reading');
    setStamp('');
    setGate('idle', 'Mensch prüft');
    setButtons('idle');
    setStep(-1);
    setView('source');
    jump.hidden = true;
    pop.hidden = true;
    status.textContent = '';
  }

  function launch(id, card) {
    autoIn = 0;
    if (run && run.id === id && (run.phase === 'intake' || run.phase === 'run')) return;
    reset(id);
    run = { id, rev: 1, phase: 'intake', queue: [...scripts[id]], wait: 0.45, busy: false };
    graph.classList.remove('is-idle');
    wait.textContent = 'Agenten arbeiten …';
    card.classList.add('is-on');
    setCardState(id, 'läuft');
    setStep(0);
    log.textContent = '';
    sfx('whoosh');
    fly(card, run);
  }

  /* Die Karte fliegt in den Kern */
  function fly(card, r) {
    const sr = stage.getBoundingClientRect(), cr = card.getBoundingClientRect(), gr = graph.getBoundingClientRect();
    if (calm || !placed || !cr.width || !card.animate) return swallow(r, card);
    const ghost = card.cloneNode(true), w = card.offsetWidth, h = card.offsetHeight;
    ghost.classList.add('agents-ghost');
    ghost.classList.remove('is-drag', 'is-over', 'is-return', 'is-sending');
    ghost.removeAttribute('data-case');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.tabIndex = -1;
    const left = cr.left + cr.width / 2 - w / 2 - sr.left - stage.clientLeft;
    const top = cr.top + cr.height / 2 - h / 2 - sr.top - stage.clientTop;
    ghost.style.cssText = `left:${left}px;top:${top}px;width:${w}px;height:${h}px`;
    stage.append(ghost);
    card.classList.add('is-sending');
    const dx = gr.left - sr.left - stage.clientLeft + nodes.orc.x - (left + w / 2);
    const dy = gr.top - sr.top - stage.clientTop + nodes.orc.y - (top + h / 2);
    const flight = ghost.animate([
      { transform: 'translate(0px, 0px) scale(1) rotate(0deg)', opacity: 1 },
      { offset: 0.55, transform: `translate(${dx * 0.55}px, ${dy * 0.55 - 50}px) scale(.82) rotate(-8deg)`, opacity: 1 },
      { transform: `translate(${dx}px, ${dy}px) scale(.08) rotate(16deg)`, opacity: 0.35 },
    ], { duration: 720, easing: 'cubic-bezier(.45,0,.3,1)', fill: 'forwards' });
    flight.onfinish = () => { ghost.remove(); if (run === r) swallow(r, card); };
  }

  function swallow(r, card) {
    const core = nodes.orc, color = getComputedStyle(card).getPropertyValue('--c').trim() || LIME;
    r.phase = 'run';
    card.classList.add('is-sending');
    energy = 1;
    activate(core);
    kick(core, rand(-1, 1), 1, 420);
    for (const n of list) if (n !== core) kick(n, n.x - core.x, n.y - core.y, 190);
    ripple(core, color, 190);
    ripple(core, LIME, 280, 0.12, 1);
    spray(core, color, 34);
    sfx('punch', 0.6);
    const gr = graph.getBoundingClientRect();
    if (gr.width && !calm) { burst(gr.left + core.x, gr.top + core.y, { color, count: 20, power: 0.7 }); shake(graph, 5); }
    setStep(1);
  }

  function exec(step) {
    const r = run, a = nodes[step.from], b = nodes[step.to];
    const color = a.id === 'human' ? RED : a.color;
    addLog(a, b, step.text, a.id === 'human' ? '#ff8a7f' : a.color);
    activate(a);
    if (a === b) return arrive(step);
    const edge = edgeFor(a.id, b.id);
    r.busy = true;
    edge.color = color; edge.heat = 1;
    packets.push({
      edge, rev: edge.a !== a.id, t: 0, dur: calm ? 0.12 : 0.55, color,
      done: () => { if (run !== r) return; r.busy = false; arrive(step, color); },
    });
  }

  function arrive(step, color) {
    const a = nodes[step.from], b = nodes[step.to];
    activate(b);
    if (a !== b) { kick(b, b.x - a.x, b.y - a.y, 230); spray(b, color, 9); ripple(b, color, b.r * 2, 0, 0.5); }
    source.classList.toggle('is-reading', !calm && ['doc', 'data', 'qual', 'search', 'db', 'py', 'rules'].includes(b.id));
    step.marks.forEach(setMark);
    run.wait = calm ? 0.35 : step.marks.length ? 0.5 : a === b ? 0.4 : 0.2;
  }

  function openGate() {
    const r = run, human = nodes.human;
    r.phase = 'gate';
    activate(null);
    source.classList.remove('is-reading');
    setStep(3);
    setGate('gate', 'Ihre Entscheidung');
    wait.hidden = true; current(outcomes).hidden = false;
    setStamp('');
    setButtons('gate');
    human.el.classList.add('is-wait', 'is-used');
    human.glow = 1;
    ripple(human, '#ffc04d', human.r * 3);
    setCardState(r.id, 'Ihr Zug');
    cardOf(r.id).classList.remove('is-sending');
    setView('result');
    jump.hidden = false;
    status.textContent = `Entwurf bereit: ${$('h3', current(outcomes)).textContent}. Bitte freigeben oder zurückgeben.`;
    sfx('bell', 0.35);
  }

  function finish(phase, cardText) {
    run.phase = phase;
    setButtons('done');
    jump.hidden = true;
    setCardState(run.id, cardText);
    cardOf(run.id).classList.remove('is-sending');
    if (document.activeElement === document.body || document.activeElement === btnOk || document.activeElement === btnBack) btnNext.focus({ preventScroll: true });
  }

  function approve() {
    if (run?.phase !== 'gate') return;
    const { human, orc } = nodes, r = run;
    setGate('ok', 'Freigegeben');
    setStamp('Freigegeben');
    human.el.classList.remove('is-wait'); human.el.classList.add('is-ok');
    stepEls.forEach((li) => { li.classList.remove('is-now'); li.classList.add('is-done'); });
    addLog(human, orc, 'Freigabe erteilt', LIME);
    const edge = edgeFor('human', 'orc');
    edge.color = LIME; edge.heat = 1;
    packets.push({
      edge, rev: true, t: 0, dur: calm ? 0.12 : 0.5, color: LIME,
      done: () => {
        if (run !== r) return;
        energy = 1; orc.glow = 1;
        ripple(orc, LIME, 340, 0, 1.1); ripple(orc, LIME, 240, 0.15, 1);
        spray(orc, LIME, 40);
        for (const n of list) if (n !== orc) kick(n, n.x - orc.x, n.y - orc.y, 260);
        addLog(orc, orc, 'Nächster Schritt ausgelöst (Demo)', LIME);
      },
    });
    finish('ok', 'frei ✓');
    shake(result, 5);
    sfx('success');
    status.textContent = 'Freigegeben. Der nächste Schritt wird in der Demo ausgelöst.';
  }

  function sendBack() {
    if (run?.phase !== 'gate') return;
    const { human } = nodes;
    human.el.classList.remove('is-wait');
    jump.hidden = true;
    sfx('buzz');
    shake(result, 9);
    const r = btnBack.getBoundingClientRect();
    if (r.width) burst(r.left + r.width / 2, r.top + r.height / 2, { color: RED, count: 16, power: 0.6 });
    ripple(human, RED, human.r * 3);

    if (run.rev === 1) {
      run.rev = 2;
      run.phase = 'run';
      run.queue = [...scripts[`${run.id}-rework`]];
      run.wait = calm ? 0.2 : 0.7;
      run.busy = false;
      setGate('back', 'Nacharbeit');
      setStamp('Zurückgegeben', 'is-back');
      later(1.1, () => setStamp(''));
      setButtons('idle');
      setStep(1);
      setView('source');
      setCardState(run.id, 'Nacharbeit');
      status.textContent = 'Zurückgegeben. Die Agenten arbeiten nach.';
    } else {
      setGate('back', 'An Fachperson');
      setStamp('An Fachperson', 'is-hand');
      addLog(human, human, 'Offene Punkte klärt eine Fachperson. Agenten stoppen.', '#ffc04d');
      finish('hand', 'übergeben');
      status.textContent = 'An eine Fachperson übergeben. Die Agenten stoppen hier.';
    }
  }

  btnOk.addEventListener('click', approve);
  btnBack.addEventListener('click', sendBack);
  btnNext.addEventListener('click', () => {
    const at = cards.findIndex((c) => c.dataset.case === run?.id);
    const order = cards.map((_, i) => cards[(at + 1 + i) % cards.length]);
    const card = order.find((c) => !$('.agents-card-state', c).textContent) || order[0];
    launch(card.dataset.case, card);
    card.focus({ preventScroll: true });
  });
  jump.addEventListener('click', () => {
    setView('result');
    result.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
  });
  viewButtons.forEach((b) => b.addEventListener('click', () => { setView(b.dataset.view); sfx('tick'); }));

  /* Quellenverweise zeigen auf ihre Fundstelle */
  for (const ref of $$('.agents-ref', root)) {
    const show = () => flash(ref.dataset.ref);
    ref.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(); });
    ref.addEventListener('focus', () => { if (ref.matches(':focus-visible')) show(); });
    ref.addEventListener('click', () => { setView('source'); show(); sfx('pop'); });
  }

  /* ---------- Karten ziehen oder antippen ---------- */
  const dropText = drop.textContent;
  for (const card of cards) {
    let dragged = false;
    card.addEventListener('pointerdown', (e) => {
      dragged = false;
      if (e.button !== 0 || (e.pointerType !== 'mouse' && !e.target.closest('.agents-grip'))) return;
      const sx = e.clientX, sy = e.clientY;
      let moving = false, over = false;
      card.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (!moving) {
          if (Math.hypot(dx, dy) < 7) return;
          moving = dragged = true;
          autoIn = 0;
          card.classList.remove('is-return');
          card.classList.add('is-drag');
          graph.classList.add('is-idle');
          sfx('pop');
        }
        card.style.translate = `${dx}px ${dy}px`;
        const gr = graph.getBoundingClientRect(), core = nodes.orc;
        const x = ev.clientX - gr.left - core.x, y = ev.clientY - gr.top - core.y;
        over = Math.hypot(x, y) < Math.max(105, core.r * 2);
        graph.classList.toggle('is-target', over);
        card.classList.toggle('is-over', over);
        drop.textContent = over ? 'Loslassen' : dropText;
        energy = Math.max(energy, clamp(1 - Math.hypot(x, y) / 420) * 0.8);
      };
      const up = (ev) => {
        card.removeEventListener('pointermove', move);
        card.removeEventListener('pointerup', up);
        card.removeEventListener('pointercancel', up);
        if (!moving) return;
        card.classList.remove('is-drag', 'is-over');
        graph.classList.remove('is-target');
        drop.textContent = dropText;
        if (over && ev.type === 'pointerup') {
          if (run && run.id === card.dataset.case) run = null;
          launch(card.dataset.case, card);
          card.style.translate = '';
        } else {
          card.classList.add('is-return');
          card.style.translate = '';
          if (run) graph.classList.remove('is-idle');
        }
      };
      card.addEventListener('pointermove', move);
      card.addEventListener('pointerup', up);
      card.addEventListener('pointercancel', up);
    });
    card.addEventListener('click', (e) => {
      if (dragged && e.detail !== 0) { dragged = false; return; }
      launch(card.dataset.case, card);
    });
    card.addEventListener('dragstart', (e) => e.preventDefault());
  }

  /* ---------- Knoten antippen und verschieben ---------- */
  let popLeft = 0, popNode = null;
  function showPop(n) {
    const text = document.getElementById(n.el.getAttribute('aria-describedby'))?.textContent || '';
    $('strong', pop).textContent = n.name;
    $('p', pop).textContent = text;
    pop.style.setProperty('--c', n.color);
    pop.hidden = true; void pop.offsetWidth; pop.hidden = false;
    const width = 220, below = n.y < view.h * 0.55;
    pop.style.left = `${clamp(n.x - width / 2, 8, Math.max(8, view.w - width - 8))}px`;
    pop.style.top = below ? `${n.y + n.r + 30}px` : 'auto';
    pop.style.bottom = below ? 'auto' : `${view.h - n.y + n.r + 10}px`;
    popLeft = 5; popNode = n;
  }
  const hidePop = () => { pop.hidden = true; popNode = null; };

  for (const n of list) {
    n.el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      autoIn = 0;
      let lx = e.clientX, ly = e.clientY, moved = 0;
      n.el.setPointerCapture(e.pointerId);
      n.drag = true; n.vx = n.vy = 0;
      const move = (ev) => {
        const dx = ev.clientX - lx, dy = ev.clientY - ly;
        lx = ev.clientX; ly = ev.clientY; moved += Math.abs(dx) + Math.abs(dy);
        n.x = clamp(n.x + dx, n.r, view.w - n.r); n.y = clamp(n.y + dy, n.r, view.h - n.r);
        n.vx = dx * 30; n.vy = dy * 30;
        if (moved > 6) { hidePop(); n.glow = 0.8; }
        place();
      };
      const up = (ev) => {
        n.el.removeEventListener('pointermove', move);
        n.el.removeEventListener('pointerup', up);
        n.el.removeEventListener('pointercancel', up);
        n.drag = false;
        if (moved <= 6 && ev.type === 'pointerup') { tap(n); }
        else { sfx('pop', 0.6); ripple(n, n.color, n.r * 2.4, 0, 0.6); }
      };
      n.el.addEventListener('pointermove', move);
      n.el.addEventListener('pointerup', up);
      n.el.addEventListener('pointercancel', up);
    });
    n.el.addEventListener('click', (e) => { if (e.detail === 0) tap(n); });
  }
  function tap(n) {
    sfx('tick');
    ripple(n, n.color, n.r * 2.6, 0, 0.7);
    kick(n, rand(-1, 1), -1, 260);
    n.glow = 1;
    if (popNode === n) hidePop(); else showPop(n);
  }
  const about = $('.agents-about', root);
  document.addEventListener('pointerdown', (e) => {
    if (popNode && !e.target.closest?.('.agents-node')) hidePop();
    if (about.open && !about.contains(e.target)) about.open = false;
  });
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    hidePop();
    if (about.open) { about.open = false; $('summary', about).focus(); }
  });

  /* ---------- Start & Schleife ---------- */
  let autoIn = 0;
  reset('sdb');
  wait.innerHTML = 'Noch kein Entwurf.<br>Werfen Sie ein Ereignis in den Kern.';
  graph.classList.add('is-idle');

  if (!calm) {
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      if (!run) autoIn = 1.1;
    }, { threshold: 0.35 });
    io.observe(stage);
    stage.addEventListener('pointerdown', () => { autoIn = 0; }, { capture: true });
    stage.addEventListener('keydown', () => { autoIn = 0; }, { capture: true });
  }

  loop(stage, (dt) => {
    clock += dt;
    if (autoIn > 0 && (autoIn -= dt) <= 0 && !run) launch('sdb', cards[0]);
    if (popNode && (popLeft -= dt) <= 0) hidePop();
    if (!placed) return;
    physics(dt / 2, clock); physics(dt / 2, clock + dt / 2);
    place();

    for (const p of packets) p.t += dt / p.dur;
    const landed = packets.filter((p) => p.t >= 1);
    packets = packets.filter((p) => p.t < 1);
    landed.forEach((p) => p.done());

    const due = [];
    timers = timers.filter((timer) => ((timer.t -= dt) > 0 ? true : (due.push(timer), false)));
    due.forEach((timer) => timer.fn());

    if (run && run.phase === 'run' && !run.busy && (run.wait -= dt) <= 0) {
      const step = run.queue.shift();
      if (step) exec(step); else openGate();
    }

    energy *= Math.exp(-2.2 * dt);
    for (const e of edges) e.heat *= Math.exp(-1.3 * dt);
    for (const n of list) {
      const floor = n === active || (n.id === 'human' && run?.phase === 'gate') ? 0.85 : n.el.classList.contains('is-used') ? 0.18 : 0;
      n.glow = bx.damp(n.glow, floor, 3, dt);
    }
    ripples = ripples.filter((r) => (r.t += dt) < r.life);
    sparks = sparks.filter((s) => {
      s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.92; s.vy *= 0.92;
      return (s.t += dt) < s.life;
    });
    draw(clock);
  });
}
