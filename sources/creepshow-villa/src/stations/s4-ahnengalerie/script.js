/* Station IV · Das Gästezimmer (Szenen 9 und 13): zwei Ahnen, die nichts verpassen. */
const NS = 'http://www.w3.org/2000/svg';

/* Standorte der Figuren */
const ORT = {
  claraBett: { x: 668, y: 875, s: 0.88, rot: 0 },
  claraSchlaf: { x: 916, y: 788, s: 0.88, rot: -70 },
  claraVorn: { x: 652, y: 946, s: 1.0, rot: 0 },
  miaBett: { x: 924, y: 852, s: 1.05, rot: 0 },
  miaSchlaf: { x: 716, y: 774, s: 1.05, rot: 70 },
  miaVorn: { x: 940, y: 950, s: 1.12, rot: 0 },
  drusillaUnten: { x: 795, y: 900, s: 0.92, rot: 0 },
  drusillaOben: { x: 795, y: 712, s: 0.92, rot: 0 }
};

const zw = (a, b) => a + Math.random() * (b - a);

function neu(art, attr, eltern) {
  const n = document.createElementNS(NS, art);
  for (const k in attr) n.setAttribute(k, attr[k]);
  if (eltern) eltern.appendChild(n);
  return n;
}

/* ================= Kulissen-Kleinkram ================= */
function schmuecken(ctx) {
  const fuelle = (sel, html) => ctx.$$(sel).forEach(g => (g.innerHTML = html));
  let h = '';
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2;
    h += `<circle cx="${(Math.cos(a) * 114).toFixed(1)}" cy="${(Math.sin(a) * 153).toFixed(1)}" r="3.6" fill="url(#s4-gold)" stroke="#5e3e10" stroke-width="1"/>`;
  }
  fuelle('.s4-perlen', h);

  h = '';
  [[-103, -144], [103, -144], [-103, 144], [103, 144]].forEach(([x, y]) => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      h += `<circle cx="${(x + Math.cos(a) * 10).toFixed(1)}" cy="${(y + Math.sin(a) * 10).toFixed(1)}" r="7" fill="url(#s4-gold)" stroke="#6e4a16" stroke-width="1.5"/>`;
    }
    h += `<circle cx="${x}" cy="${y}" r="6" fill="#fff0b8" stroke="#6e4a16" stroke-width="2"/>`;
    const sx = Math.sign(x), sy = Math.sign(y);
    h += `<path d="M${x - sx * 18} ${y + sy * 10}q${-sx * 22} ${sy * 4} ${-sx * 30} ${-sy * 6}M${x + sx * 8} ${y - sy * 18}q${sx * 6} ${-sy * 24} ${-sx * 4} ${-sy * 34}" fill="none" stroke="#fff0b8" stroke-width="3.5" stroke-linecap="round" opacity=".75"/>`;
  });
  fuelle('.s4-ecken', h);

  h = '';
  for (let x = -40; x < 1640; x += 150) {
    h += `<rect x="${x + 14}" y="674" width="122" height="116" rx="8" fill="none" stroke="#8a5238" stroke-width="5"/>` +
      `<rect x="${x + 28}" y="688" width="94" height="88" rx="5" fill="none" stroke="#2a1014" stroke-width="3"/>` +
      `<path d="M${x + 75} 718l12 14l-12 14l-12-14Z" fill="#c9974a" opacity=".45"/>`;
  }
  fuelle('.s4-vertaefelung', h);

  h = '';
  for (let x = -600; x <= 2200; x += 140) h += `<path d="M${795 + (x - 795) * 0.6} 828L${x} 1000"/>`;
  [[200, 868], [1360, 884], [520, 926], [990, 990], [1480, 940], [90, 950]].forEach(([x, y]) => (h += `<path d="M${x - 56} ${y}h112"/>`));
  fuelle('.s4-dielen', h);

  h = '';
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2, b = a + 0.13;
    h += `<path d="M795 400L${(795 + Math.cos(a) * 520).toFixed(0)} ${(400 + Math.sin(a) * 520).toFixed(0)}L${(795 + Math.cos(b) * 520).toFixed(0)} ${(400 + Math.sin(b) * 520).toFixed(0)}Z"/>`;
  }
  ctx.$('.s4-strahlen').innerHTML = `<g fill="url(#s4-glorie)">${h}</g>`;

  /* Baldachin-Volant mit Fransen und Troddeln */
  let d = 'M406 92H1184V116', fransen = '', troddeln = '';
  for (let i = 9; i >= 0; i--) {
    const a = 406 + i * 77.8;
    d += `Q${(a + 38.9).toFixed(1)} 152 ${a.toFixed(1)} 116`;
    for (let k = 1; k < 8; k++) {
      const t = k / 8, x = a + 77.8 * t, y = 116 + 2 * t * (1 - t) * 36;
      fransen += `M${x.toFixed(1)} ${y.toFixed(1)}v11`;
    }
  }
  for (let i = 0; i <= 10; i++) {
    const x = 406 + i * 77.8;
    troddeln += `<circle cx="${x}" cy="119" r="7" fill="url(#s4-gold)"/><path d="M${x - 5} 124l-4 18h18l-4-18Z" fill="#d9a94e"/>`;
  }
  fuelle('.s4-volantschicht',
    `<path d="${d}Z" fill="url(#s4-volant)"/><path d="${fransen}" stroke="#f1cd7a" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="M406 103H1184" stroke="#d9a94e" stroke-width="3" stroke-dasharray="14 7"/>` + troddeln);

  h = '';
  for (let x = 450; x < 1150; x += 24) {
    const y = 755 + Math.sin(x / 46) * 6;
    h += `<circle cx="${x}" cy="${y.toFixed(1)}" r="3.4" fill="none" stroke="#a48ec0" stroke-width="1.6"/>`;
  }
  fuelle('.s4-spitze', h);

  h = '';
  for (let x = 478; x < 1130; x += 70) h += `<path d="M${x} 864l11 10l-11 10l-11-10Z" fill="url(#s4-gold)" opacity=".9"/>`;
  fuelle('.s4-rauten', h);

  h = '';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    h += `<line x1="${(1232 + Math.sin(a) * 23).toFixed(1)}" y1="${(320 - Math.cos(a) * 23).toFixed(1)}" x2="${(1232 + Math.sin(a) * 28).toFixed(1)}" y2="${(320 - Math.cos(a) * 28).toFixed(1)}"/>`;
  }
  fuelle('.s4-ziffern', h);

  h = '';
  for (let i = -4; i <= 4; i++) {
    h += `<path d="M${468 + Math.abs(i) * 2} ${962 + i * 6}h-22M${1122 - Math.abs(i) * 2} ${962 + i * 6}h22" stroke="#f1e4c6" stroke-width="2.5"/>`;
  }
  fuelle('.s4-fransen', h);

  h = '';
  for (let i = 0; i < 26; i++) {
    h += `<circle cx="${Math.round(zw(220, 800))}" cy="${Math.round(zw(300, 900))}" r="${zw(1.5, 3.5).toFixed(1)}" style="animation-delay:${zw(-6, 0).toFixed(1)}s"/>`;
  }
  fuelle('.s4-staub', h);
}

/* ================= Die Augen der Ahnen ================= */
function augenBauen(ctx) {
  const z = ctx.z;
  z.pupillen = [];
  [['hannelore', '#8a5418', '#e6c8b4', 'h'], ['brunhilde', '#1c6a74', '#e9c4ac', 'b']].forEach(([id, iris, haut, wer]) => {
    const f = ctx.el(id), p = ctx.pos(f);
    [['offen', 12.8, 13.2, 7], ['gross', 14, 16, 7], ['schmal', 12.8, 9.4, 6]].forEach(([art, rx, ry, r]) => {
      const g = f.querySelector('.a-' + art);
      let h = '';
      [-21, 21].forEach(x => {
        h += `<ellipse cx="${x}" cy="-343" rx="${rx}" ry="${ry}" fill="#fffaf0" stroke="#5a3040" stroke-width="1.8"/>` +
          `<g class="s4-pupille" data-seite="${x}"><circle cx="${x}" cy="-342.5" r="${r}" fill="${iris}"/><circle cx="${x}" cy="-342.5" r="${r * 0.56}" fill="#12060e"/>` +
          `<circle cx="${x + 2.6}" cy="-345.6" r="2.3" fill="#fff"/></g>`;
      });
      if (art === 'schmal') h += `<path d="M-35 -354L-8 -346M35 -354L8 -346" stroke="${haut}" stroke-width="6" stroke-linecap="round" fill="none"/>`;
      else if (art === 'offen') h += '<path d="M-33 -354l-8 -5M33 -354l8 -5" stroke="#2a1626" stroke-width="3" stroke-linecap="round" fill="none"/>';
      g.innerHTML = h;
      g.querySelectorAll('.s4-pupille').forEach(el =>
        z.pupillen.push({ el, wer, ex: p.x + Number(el.dataset.seite) * p.s, ey: p.y - 343 * p.s, max: art === 'schmal' ? 4.6 : 5.4, cx: 0, cy: 0 }));
    });
  });
  const turm = ctx.el('brunhilde').querySelector('.fig-kopf');
  const frisur = neu('g', {}, turm);
  frisur.innerHTML = '<path d="M-40-428q14-26 36-14q10 8-2 16q-10 4-10-5M40-436q-6-30-30-26q-16 6-8 16q9 8 14-2M-6-476q16-20 32-6M-46-408q22-20 46-8t46 0" fill="none" stroke="#5e5866" stroke-width="3.5" stroke-linecap="round"/>' +
    [[-48, -402], [-33, -409], [-17, -411], [0, -409], [17, -411], [33, -409], [48, -402]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.6" fill="#fbf4e6" stroke="#a8967a" stroke-width="1.2"/>`).join('') +
    '<circle cx="0" cy="-421" r="9" fill="#1f6a7a" stroke="#d9c28a" stroke-width="3.5"/>';
  ctx.$$('.s4-mini-pupille').forEach(el =>
    z.pupillen.push({ el, wer: 'mini', ex: Number(el.dataset.ex), ey: Number(el.dataset.ey), max: 2.6, cx: 0, cy: 0 }));
}

function augenSchritt(ctx, dt) {
  const z = ctx.z;
  const jetzt = performance.now();
  const zeiger = z.zeiger && jetzt - z.zeigerZeit < 2600 ? z.zeiger : null;
  const fest = z.flug ? z.flug.ort : z.fest && jetzt < z.festBis ? z.fest : null;
  const k = Math.min(1, dt * 11);
  z.pupillen.forEach(p => {
    let ziel = zeiger || fest;
    if (!ziel) {
      if (z.blick === 'einander' && p.wer === 'h') ziel = { x: 990, y: 350 };
      else if (z.blick === 'einander' && p.wer === 'b') ziel = { x: 600, y: 330 };
      else if (z.blick !== 'einander') ziel = z.blick;
    }
    let ox = 0, oy = 0;
    if (ziel) {
      const vx = ziel.x - p.ex, vy = ziel.y - p.ey;
      const weit = Math.hypot(vx, vy) || 1, f = Math.min(1, weit / 130);
      ox = (vx / weit) * p.max * f;
      oy = (vy / weit) * p.max * 0.85 * f;
    }
    p.cx += (ox - p.cx) * k;
    p.cy += (oy - p.cy) * k;
    p.el.setAttribute('transform', `translate(${p.cx.toFixed(2)} ${p.cy.toFixed(2)})`);
  });
}

function schauAuf(ctx, punkt, ms = 1800) {
  ctx.z.fest = punkt;
  ctx.z.festBis = performance.now() + ms;
}

function kopfPunkt(ctx, name) {
  const p = ctx.pos(ctx.el(name));
  const L = 340 * p.s * (name === 'mia' ? 0.72 : 1), a = (p.rot * Math.PI) / 180;
  return { x: p.x + Math.sin(a) * L, y: p.y - Math.cos(a) * L };
}

/* ================= Federn, Glitzer, Wurfgeschosse ================= */
function federn(ctx, x, y, n = 26, kraft = 1) {
  const z = ctx.z, ebene = ctx.$('.s4-federn');
  if (ctx.ruhig) n = Math.ceil(n / 3);
  for (let i = 0; i < n; i++) {
    const el = neu('g', {}, ebene);
    neu('path', { d: 'M0-17C8-10 9 4 0 15C-9 4-8-10 0-17Z', fill: ctx.zufall(['#ffffff', '#f4ecff', '#e9dcfa']), stroke: '#a994c8', 'stroke-width': 1.4 }, el);
    neu('path', { d: 'M0-14Q2 2-1 21M0-4l-5-4M1 3l5-4', fill: 'none', stroke: '#a994c8', 'stroke-width': 1.4 }, el);
    const w = zw(0, Math.PI * 2), v = zw(80, 460) * kraft;
    const f = { el, x: x + zw(-30, 30), y: y + zw(-20, 20), vx: Math.cos(w) * v, vy: Math.sin(w) * v - 190, ph: zw(0, 6), s: zw(0.6, 1.35), dreh: zw(-60, 60), rot: 0, ruht: 0 };
    f.boden = zw(0, 1) < 0.62 ? zw(748, 855) : zw(930, 985);
    z.federn.push(f);
  }
  while (z.federn.length > 120) z.federn.shift().el.remove();
}

function funkel(ctx, x, y, { vx = 0, vy = 0, leben = 1, s = 1, farbe } = {}) {
  const z = ctx.z;
  if (z.glitzer.length > 240) return;
  const el = neu('path', { d: 'M0-11Q1.6-1.6 11 0Q1.6 1.6 0 11Q-1.6 1.6-11 0Q-1.6-1.6 0-11Z', fill: farbe || ctx.zufall(['#fff6c8', '#ffd86a', '#e6c8ff', '#9df0c8', '#ffffff']) }, ctx.$('.s4-glitzer'));
  z.glitzer.push({ el, x, y, vx, vy, t: 0, leben, s, rot: zw(0, 90) });
}

function teilchenSchritt(ctx, dt) {
  const z = ctx.z;
  for (let i = z.federn.length - 1; i >= 0; i--) {
    const f = z.federn[i];
    if (!f.ruht) {
      f.vx *= 1 - 2.8 * dt;
      f.vy = Math.min(f.vy * (1 - 2 * dt) + 220 * dt, 100);
      f.ph += dt * 3.2;
      f.x += (f.vx + Math.cos(f.ph) * 50) * dt;
      f.y += f.vy * dt;
      f.rot = Math.sin(f.ph) * 52 + f.dreh;
      if (f.vy > 0 && f.y >= f.boden) { f.ruht = 0.001; f.rot = (f.dreh > 0 ? 78 : -78) + f.dreh * 0.2; }
    } else {
      f.ruht += dt;
      if (f.ruht > 12) { f.el.remove(); z.federn.splice(i, 1); continue; }
      if (f.ruht > 10) f.el.setAttribute('opacity', (12 - f.ruht) / 2);
      else if (f.ruht > 0.1) continue;
    }
    f.el.setAttribute('transform', `translate(${f.x.toFixed(1)} ${f.y.toFixed(1)}) rotate(${f.rot.toFixed(0)}) scale(${f.s.toFixed(2)})`);
  }

  z.wirbel = z.wirbel.filter(w => {
    w.t += dt;
    const u = w.t / w.dauer;
    const p = ctx.pos(ctx.el(w.wer));
    const hoehe = (w.wer === 'mia' ? 320 : 430) * p.s;
    for (let i = 0; i < (ctx.ruhig ? 1 : 2); i++) {
      const a = w.t * 11 + i * Math.PI;
      const r = 92 + Math.sin(u * Math.PI) * 24;
      funkel(ctx, p.x + Math.cos(a) * r, p.y - 20 - hoehe * ((u * 1.15) % 1) + Math.sin(a) * 18, { vy: -30, leben: 0.75, s: 0.8 + (Math.sin(a) + 1) * 0.55 });
    }
    return u < 1;
  });

  if (z.glanz && !ctx.ruhig && Math.random() < dt * 14) {
    const wer = Math.random() < 0.5 ? 'clara' : 'mia', p = ctx.pos(ctx.el(wer));
    funkel(ctx, p.x + zw(-110, 110), p.y - zw(30, wer === 'mia' ? 330 : 440), { vy: zw(-30, 20), leben: zw(0.6, 1.3), s: zw(0.5, 1.3) });
    if (Math.random() < 0.5) funkel(ctx, zw(330, 1260), zw(130, 520), { vy: zw(20, 70), leben: zw(0.8, 1.8), s: zw(0.4, 1) });
  }

  for (let i = z.glitzer.length - 1; i >= 0; i--) {
    const g = z.glitzer[i];
    g.t += dt;
    if (g.t >= g.leben) { g.el.remove(); z.glitzer.splice(i, 1); continue; }
    g.x += g.vx * dt; g.y += g.vy * dt; g.rot += dt * 120;
    const u = g.t / g.leben, gr = g.s * Math.sin(Math.PI * Math.min(0.95, u + 0.08));
    g.el.setAttribute('transform', `translate(${g.x.toFixed(1)} ${g.y.toFixed(1)}) rotate(${g.rot.toFixed(0)}) scale(${gr.toFixed(2)})`);
  }

  const fl = z.flug;
  if (fl) {
    fl.t += dt;
    const u = Math.min(1, fl.t / fl.dauer);
    fl.ort = { x: fl.a.x + (fl.b.x - fl.a.x) * u, y: fl.a.y + (fl.b.y - fl.a.y) * u - Math.sin(Math.PI * u) * fl.hoch };
    fl.el.setAttribute('transform', `translate(${fl.ort.x.toFixed(1)} ${fl.ort.y.toFixed(1)}) rotate(${(fl.dreh * u).toFixed(0)}) scale(${fl.s})`);
    if (fl.spur && Math.random() < 0.6) funkel(ctx, fl.ort.x, fl.ort.y, { leben: 0.6, s: 0.8 });
    if (u >= 1) {
      z.flug = null;
      fl.el.style.display = 'none';
      fl.fertig();
    }
  }
}

/** Wirft ein Ding im Bogen; löst auf, wenn es angekommen ist. */
function flug(ctx, sel, a, b, { dauer = 0.6, hoch = 160, dreh = 360, s = 1, spur = false } = {}) {
  if (ctx.z.flug) return Promise.resolve();
  return new Promise(res => {
    const el = ctx.$(sel);
    el.style.display = '';
    el.setAttribute('transform', `translate(${a.x} ${a.y}) scale(${s})`);
    ctx.z.flug = { el, a, b, t: 0, dauer: ctx.ruhig ? 0.05 : dauer, hoch, dreh, s, spur, ort: a, fertig: res };
  });
}

async function kissen(ctx, von, nach, mitWort = true) {
  const z = ctx.z;
  if (z.flug) return;
  const nachRechts = ctx.pos(ctx.el(nach)).x > ctx.pos(ctx.el(von)).x;
  const arm = nachRechts ? 'r' : 'l', ruheArm = ctx.el(von).dataset[arm === 'l' ? 'armL' : 'armR'] || 22;
  ctx.arm(von, arm, 155);
  ctx.mood(von, 'schlau');
  ctx.ton('whoosh');
  const a = kopfPunkt(ctx, von), b = kopfPunkt(ctx, nach);
  a.x += nachRechts ? 70 : -70;
  await flug(ctx, '.s4-wurfkissen', a, b, { dauer: 0.52, hoch: 150, dreh: nachRechts ? 380 : -380, s: 0.8 });
  federn(ctx, b.x, b.y, 28);
  ctx.ton('plopp');
  if (mitWort) ctx.fx.wort(b.x, b.y - 70, ctx.zufall(['PUFF!', 'FLOPP!', 'WUMM!']), { farbe: '#f4ecff', schrift: '#4d2569', groesse: 46, ms: 850 });
  ctx.arm(von, arm, Number(ruheArm) > 60 ? 22 : ruheArm);
  ctx.mood(von, 'froh');
  ctx.mood(nach, 'schreck');
  const p = ctx.pos(ctx.el(nach));
  ctx.bewege(nach, { rot: p.rot + (nachRechts ? 9 : -9) }, 140);
  ctx.later(190, () => ctx.bewege(nach, { rot: p.rot }, 260));
  ctx.later(650, () => ctx.mood(nach, 'froh'));
}

/* ================= Sprechen ================= */
function sag(ctx, wer, text, opt = {}) {
  const ms = opt.ms || Math.max(1600, 900 + text.length * 40);
  if (wer === 'clara' || wer === 'mia' || wer === 'drusilla') {
    const k = wer === 'drusilla' ? { x: 795, y: 400 } : kopfPunkt(ctx, wer);
    schauAuf(ctx, k, ms);
  }
  return ctx.say(wer, text, Object.assign({}, opt, { ms }));
}

/** Eines der Porträts spricht: 'h' = Hannelore, 'b' = Brunhilde. */
async function ahne(ctx, wer, text, opt = {}) {
  const z = ctx.z;
  const bild = ctx.$('.s4-bild--' + wer), schein = ctx.$('.s4-geist--' + wer);
  const fig = ctx.el(wer === 'h' ? 'hannelore' : 'brunhilde');
  const lauf = (z.redeNr[wer] = (z.redeNr[wer] || 0) + 1);
  bild.classList.add('s4-spricht');
  schein.classList.add('spricht');
  if (opt.mood) ctx.mood(fig, opt.mood);
  z.blick = 'einander';
  await ctx.say(fig, text, { art: opt.art || 'sprechen', ms: opt.ms || Math.max(1600, 900 + text.length * 40) });
  if (z.redeNr[wer] !== lauf) return;
  bild.classList.remove('s4-spricht');
  schein.classList.remove('spricht');
  if (opt.mood) ctx.mood(fig, 'neutral');
}

function erwachen(ctx, leise) {
  const z = ctx.z;
  if (z.wach) return;
  z.wach = true;
  ['h', 'b'].forEach(w => {
    ctx.$('.s4-bild--' + w).classList.remove('s4-gefroren');
    ctx.$('.s4-geist--' + w).classList.add('an');
  });
  if (leise) return;
  ctx.fx.blitz('#b8ffd8');
  ctx.fx.beben(10, 500);
  ctx.ton('gong');
  [600, 990].forEach(x => {
    for (let i = 0; i < (ctx.ruhig ? 8 : 26); i++) {
      const a = (i / 26) * Math.PI * 2;
      funkel(ctx, x + Math.cos(a) * 112, 332 + Math.sin(a) * 150, { vx: Math.cos(a) * zw(40, 120), vy: Math.sin(a) * zw(40, 120), leben: zw(0.8, 1.7), s: zw(0.9, 1.8), farbe: ctx.zufall(['#9df0c8', '#d9fff0', '#ffffff']) });
    }
  });
}

/* ================= Regie ================= */
function knoepfe(ctx) {
  const z = ctx.z, st = STUFEN[z.stufe];
  const haupt = ctx.$('button[data-aktion="weiter"]');
  haupt.textContent = st.knopf;
  haupt.disabled = z.laeuft;
  ctx.$('button[data-aktion="morgen"]').hidden = z.morgen;
  ctx.$('button[data-aktion="werfen"]').hidden = z.stufe === 'ende';
  ctx.$('button[data-aktion="laestern"]').disabled = z.laeuft;
  ctx.$('.s4-zuckerdose').classList.toggle('cs-hinweis', z.stufe === 'zucker' && !z.laeuft);
  ctx.$$('.s4-kissen').forEach(k => k.classList.toggle('cs-hinweis', z.stufe === 'ankunft' && !z.laeuft));
  ctx.$('.s4-puppen').classList.toggle('cs-hinweis', z.stufe === 'musik' && !z.laeuft);
}

function stufe(ctx, name) {
  ctx.z.stufe = name;
  ctx.status(STUFEN[name].status);
}

async function weiter(ctx) {
  const z = ctx.z;
  if (z.laeuft) return;
  if (z.stufe === 'ende') { ctx.vonVorn(); return; }
  z.laeuft = true;
  ctx.hush();
  knoepfe(ctx);
  await STUFEN[z.stufe].tun(ctx);
  z.laeuft = false;
  knoepfe(ctx);
}

function setze(ctx, wer, ort, ms = 0, kurve) {
  return ctx.bewege(wer, ORT[ort], ms, kurve);
}

function ebene(ctx, wer, sel) {
  const f = ctx.el(wer), ziel = ctx.$(sel);
  if (f.parentNode === ziel) return;
  ziel.appendChild(f);
  f.getBoundingClientRect(); // neu berechnen, damit der nächste Übergang wieder läuft
}

function einschlafen(ctx, ms) {
  ctx.z.schlaeft = true;
  ['clara', 'mia'].forEach(w => { ctx.mood(w, 'schlaf'); ctx.arm(w, 'l', 12); ctx.arm(w, 'r', 12); });
  setze(ctx, 'clara', 'claraSchlaf', ms);
  setze(ctx, 'mia', 'miaSchlaf', ms);
  ctx.svg.classList.add('s4-schlaf');
}

function uhrSchlagen(ctx, stunden) {
  const uhr = ctx.$('.s4-uhr');
  ctx.ton('gong');
  uhr.classList.add('s4-schlaegt');
  ctx.later(380, () => uhr.classList.remove('s4-schlaegt'));
  ctx.fx.steigen(1232, 262, { n: 2, farbe: '#ffe9a8', r: 11, breite: 34, dauer: 1200, zeichen: '♪' });
  if (stunden !== undefined) uhrStellen(ctx, stunden);
}

function uhrStellen(ctx, grad) {
  ctx.z.uhr = grad;
  const h = ctx.$('.s4-zeiger-h'), m = ctx.$('.s4-zeiger-m');
  h.removeAttribute('transform'); m.removeAttribute('transform');
  h.style.transformOrigin = m.style.transformOrigin = '1232px 320px';
  h.style.transform = `rotate(${grad}deg)`;
  m.style.transform = `rotate(${grad * 12}deg)`;
}

/* ---------- Schmuck für zwei feine Damen ---------- */
function schmuck(ctx, name) {
  const f = ctx.el(name);
  if (f.querySelector('.s4-schmuck')) return;
  const kopf = f.querySelector('.fig-kopf'), leib = f.querySelector('.fig-leben');
  const perle = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fffaf2" stroke="#bfa888" stroke-width="1.2"/>`;
  const kette = [[-26, -274], [-19, -266], [-10, -261], [0, -259], [10, -261], [19, -266], [26, -274]].map(([x, y]) => perle(x, y, 4.6)).join('');
  const sterne = [[-52, -92], [40, -120], [8, -62], [-22, -140], [66, -44], [-70, -36]]
    .map(([x, y], i) => `<path class="cs-glimmen" style="animation-delay:${-i * 0.45}s" d="M${x} ${y - 9}q1.4 7.6 9 9q-7.6 1.4-9 9q-1.4-7.6-9-9q7.6-1.4 9-9Z" fill="#fff3c0"/>`).join('');
  const am = neu('g', { class: 's4-schmuck' });
  const ak = neu('g', { class: 's4-schmuck' });
  if (name === 'clara') {
    am.innerHTML = kette + '<path d="M0-256l9 10l-9 13l-9-13Z" fill="#9df0c8" stroke="#e0b45a" stroke-width="3"/>' + sterne;
    ak.innerHTML = '<path d="M-34-397L-39-426L-20-413L-11-441L0-418L11-441L20-413L39-426L34-397Q0-411-34-397Z" fill="#f7d36a" stroke="#8a6420" stroke-width="2.5"/>' +
      '<circle cx="0" cy="-409" r="5.5" fill="#b48ae0" stroke="#fff3c0" stroke-width="1.5"/>' + perle(-11, -442, 4) + perle(11, -442, 4) + perle(-39, -427, 3.5) + perle(39, -427, 3.5) +
      perle(-61, -316, 5) + perle(-61, -303, 6.5) + perle(61, -316, 5) + perle(61, -303, 6.5);
  } else {
    am.innerHTML = kette + '<circle cx="0" cy="-232" r="12" fill="#f7d36a" stroke="#8a6420" stroke-width="2.5"/><path d="M-8-235q5 1 8 7q3-6 8-7q-2 9-8 11q-6-2-8-11Z" fill="#6b1238"/>' + sterne;
    ak.innerHTML = '<g transform="translate(30 -405) rotate(16)"><path d="M0 0L-40-24Q-48 0-38 22ZM0 0L40-24Q48 0 38 22Z" fill="#ffd25a" stroke="#a8741f" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M-4 6l-14 36l12-6l6 10ZM4 6l14 36l-12-6l-6 10Z" fill="#f2b83c"/><circle r="11" fill="#ffe08a" stroke="#a8741f" stroke-width="3"/></g>' + perle(-61, -312, 5) + perle(61, -312, 5);
  }
  leib.insertBefore(am, kopf);
  kopf.appendChild(ak);
}

function feineDame(ctx, wer) {
  const f = ctx.el(wer);
  ctx.kostuem(f, '');
  schmuck(ctx, wer);
}

/** Tablett mit Kanne und Zuckerdose in der Hand des Dieners (bleibt trotz Armwinkel waagerecht). */
function teetablett(ctx, diener) {
  ctx.halt(diener, 'l', 'tablett');
  diener.querySelector('.fig-arm--l .fig-halt').innerHTML =
    '<g transform="rotate(-70)"><ellipse cx="-8" cy="-6" rx="70" ry="14" fill="url(#s4-gold)" stroke="#5e3e10" stroke-width="3"/><ellipse cx="-8" cy="-8" rx="58" ry="8" fill="#f4ecf8"/>' +
    '<path d="M-52-12Q-62-48-42-58H-26Q-6-48-16-12Z" fill="#f4f6ff" stroke="#5a64a0" stroke-width="2.5"/><path d="M-52-34q-14-2-16-18M-14-46q16 0 12 14q-4 8-14 8" fill="none" stroke="#c3cbe6" stroke-width="5" stroke-linecap="round"/><circle cx="-34" cy="-63" r="4.5" fill="#e0b45a"/>' +
    '<path d="M0-32Q-2-10 12-10H28Q42-10 40-32Z" fill="#f4f6ff" stroke="#5a64a0" stroke-width="2.5"/><path d="M-2-32Q2-46 20-47Q38-46 42-32Z" fill="#f4f6ff" stroke="#5a64a0" stroke-width="2.5"/><circle cx="20" cy="-50" r="4.5" fill="#e0b45a"/><circle cx="20" cy="-22" r="4" fill="#5a7ac0"/></g>';
}

/* ---------- Das grüne Monster zieht aus ---------- */
async function monster(ctx, text) {
  const z = ctx.z;
  if (z.monster) return;
  z.monster = true;
  const m = ctx.$('.s4-monster');
  m.style.display = '';
  ctx.bewege(m, { x: 578, y: 928, s: 0.2 }, 0);
  m.getBoundingClientRect();
  ctx.ton('quietsch');
  await ctx.bewege(m, { x: 540, y: 970, s: 0.95 }, 420, 'cubic-bezier(.3,1.7,.5,1)');
  schauAuf(ctx, { x: 540, y: 900 }, 2600);
  ctx.say(m, text || 'Bin gerade am Ausziehen!', { wer: 'Grünes Monster', ms: 1900 });
  await ctx.wait(1900);
  m.classList.add('s4-hopst');
  schauAuf(ctx, { x: 100, y: 940 }, 2000);
  await ctx.bewege(m, { x: 170, y: 968 }, 2200, 'linear');
  m.classList.remove('s4-hopst');
  m.style.display = 'none';
  z.monster = false;
}

/* ================= Die Stufen der Handlung ================= */
const STUFEN = {
  ankunft: {
    knopf: 'Kissenschlacht!',
    status: 'Abend in der Villa. Alles viel zu ordentlich. Und schauen die Bilder dir etwa nach?',
    async tun(ctx) {
      ctx.status('Kissenschlacht! Daran müssen wir schleunigst etwas ändern.');
      sag(ctx, 'clara', 'Viel zu ordentlich für uns!', { ms: 1200 });
      await ctx.wait(500);
      await kissen(ctx, 'clara', 'mia');
      sag(ctx, 'mia', 'He, das ist unfair: Musketier Mia ist unbewaffnet!', { art: 'rufen', ms: 2000 });
      await ctx.wait(1500);
      await kissen(ctx, 'mia', 'clara');
      sag(ctx, 'clara', 'Wer hat denn gesagt, dass das hier fair ist?', { ms: 2000 });
      await ctx.wait(1400);
      await kissen(ctx, 'clara', 'mia', false);
      await ctx.wait(240);
      await kissen(ctx, 'mia', 'clara', false);
      await ctx.wait(180);
      federn(ctx, 795, 560, 46, 1.5);
      ctx.fx.wort(795, 440, 'FEDERREGEN!', { farbe: '#ffe9a8', schrift: '#4d2569', groesse: 58, ms: 1500 });
      ctx.ton('kichern');
      ['clara', 'mia'].forEach(w => { ctx.mood(w, 'lieb'); ctx.arm(w, 'l', 140); ctx.arm(w, 'r', 140); });
      await ctx.wait(1500);
      ['clara', 'mia'].forEach(w => { ctx.mood(w, 'froh'); ctx.arm(w, 'l', 22); ctx.arm(w, 'r', 22); });
      stufe(ctx, 'kekse');
    }
  },

  kekse: {
    knopf: 'Notfall-Kekse teilen',
    status: 'Außer Puste. Zeit für die allerletzte Reserve.',
    async tun(ctx) {
      const dose = ctx.$('.s4-keksdose');
      dose.classList.add('s4-keks-offen');
      ctx.ton('plopp');
      ctx.arm('mia', 'l', 70);
      schauAuf(ctx, { x: 806, y: 800 }, 2000);
      await sag(ctx, 'mia', 'Ich habe noch meine Kekse. Die vom Waisenhaus.', { ms: 2300 });
      await sag(ctx, 'clara', 'Die letzten?', { ms: 1300 });
      await sag(ctx, 'mia', 'Als Reserve. Für den Notfall.', { ms: 1900 });
      const k = kopfPunkt(ctx, 'clara');
      ctx.arm('clara', 'r', 80);
      await flug(ctx, '.s4-flugkeks', { x: 806, y: 785 }, { x: k.x + 6, y: k.y + 30 }, { dauer: 0.7, hoch: 130, dreh: 540 });
      ctx.ton('schnapp');
      ctx.mood('clara', 'lieb');
      ctx.fx.funken(k.x, k.y + 34, { n: 14, farbe: '#d79a52', kraft: 220 });
      ctx.fx.wort(k.x - 80, k.y - 20, 'KNUSPER!', { farbe: '#ffd89a', schrift: '#5a2c10', groesse: 40, ms: 1100 });
      await ctx.wait(1100);
      ctx.arm('clara', 'r', 22);
      ctx.arm('mia', 'l', 30);
      dose.classList.remove('s4-keks-offen');
      ctx.mood('clara', 'sorge');
      ctx.mood('mia', 'sorge');
      await sag(ctx, 'clara', 'Aber irgendwie habe ich ein ungutes Gefühl bei all dem.', { ms: 2500 });
      stufe(ctx, 'lauschen');
    }
  },

  lauschen: {
    knopf: '„Hört das Haus zu?“',
    status: 'Dieses Haus ist unheimlich. Hört es etwa zu?',
    async tun(ctx) {
      ctx.mood('mia', 'sorge');
      await sag(ctx, 'mia', 'Dieses Haus ist trotzdem irgendwie … unheimlich.', { art: 'fluestern', ms: 2400 });
      ctx.mood('clara', 'froh');
      await sag(ctx, 'clara', 'Du musst nicht flüstern. Glaubst du, das Haus hört uns zu?', { ms: 2700 });
      ctx.z.fest = null;
      await ctx.wait(350);
      erwachen(ctx);
      ctx.mood('hannelore', 'boese');
      ctx.mood('clara', 'schreck');
      ctx.mood('mia', 'schreck');
      ctx.el('mia').classList.add('zittert');
      ['clara', 'mia'].forEach(w => { ctx.arm(w, 'l', 100); ctx.arm(w, 'r', 100); });
      await ahne(ctx, 'h', 'Na hören Sie mal, junge Frau. Wir haben unsere Ohren überall!', { art: 'rufen', ms: 3000 });
      ctx.mood('hannelore', 'neutral');
      ['clara', 'mia'].forEach(w => { ctx.arm(w, 'l', 30); ctx.arm(w, 'r', 30); });
      await ahne(ctx, 'b', 'Genau, und wir sehen auch alles.', { mood: 'schlau' });
      await ahne(ctx, 'h', 'Auch Dinge, die wir manchmal nicht sehen wollen.', { mood: 'schlau' });
      ctx.el('mia').classList.remove('zittert');
      ctx.mood('clara', 'staunen');
      await sag(ctx, 'clara', 'Haben diese Bilder gerade mit uns gesprochen?', { ms: 2300 });
      stufe(ctx, 'gruss');
    }
  },

  gruss: {
    knopf: '„Äh … hallo?“',
    status: 'Die Bilder sprechen! Vielleicht erst einmal grüßen?',
    async tun(ctx) {
      erwachen(ctx, true);
      await ahne(ctx, 'b', 'Die Jugend von heute. Keine Manieren mehr.', { mood: 'boese' });
      ctx.mood('clara', 'sorge');
      ctx.arm('clara', 'l', 130);
      await sag(ctx, 'clara', 'Äh, hallo?', { ms: 1500 });
      ctx.arm('clara', 'l', 22);
      ctx.mood('hannelore', 'froh');
      await ahne(ctx, 'b', 'Na, da siehst du, Hannelore. Geht doch.', { mood: 'froh' });
      ctx.mood('hannelore', 'neutral');
      await sag(ctx, 'clara', 'Wer … wer seid ihr?', { ms: 1600 });
      await ahne(ctx, 'b', 'Wir sind Familie.', { ms: 1600 });
      await ahne(ctx, 'h', 'Sehr alte Familie.', { mood: 'schlau', ms: 1700 });
      ctx.mood('mia', 'sorge');
      await sag(ctx, 'mia', 'Clara, irgendwie macht mir deine Familie Angst.', { ms: 2300 });
      ctx.mood('clara', 'froh');
      await sag(ctx, 'clara', 'Naja, eigentlich sind sie ja ganz nett.', { ms: 1900 });
      await ahne(ctx, 'h', 'Das will ich meinen.', { mood: 'froh', ms: 1600 });
      stufe(ctx, 'nacht');
    }
  },

  nacht: {
    knopf: 'Gute Nacht!',
    status: 'Die Anreise war lang. Zeit zum Schlafen.',
    async tun(ctx) {
      erwachen(ctx, true);
      ctx.mood('mia', 'schlaf');
      ctx.arm('mia', 'l', 150); ctx.arm('mia', 'r', 150);
      await sag(ctx, 'mia', 'Von der Anreise bin ich ziemlich müde. (gähnt)', { ms: 2200 });
      ctx.arm('mia', 'l', 22); ctx.arm('mia', 'r', 22);
      await ahne(ctx, 'b', 'Also bitte! Wir verhalten uns ganz ruhig. Keine Sorge.', { mood: 'froh', ms: 2600 });
      ctx.ton('spieluhr');
      ctx.status('„In the House of the Inventor“ …');
      einschlafen(ctx, 1500);
      await ctx.wait(1900);
      ctx.z.blick = null;
      stufe(ctx, 'wecken');
    }
  },

  wecken: {
    knopf: 'Uhrenschlag: Morgen!',
    status: 'Psst, sie schlafen. Die Ahnen nicht: Beweg mal den Zeiger.',
    async tun(ctx) {
      const svg = ctx.svg, z = ctx.z;
      z.morgen = true;
      knoepfe(ctx);
      ctx.status('Die Standuhr schlägt: Es wird Morgen.');
      for (let i = 1; i <= 3; i++) {
        uhrSchlagen(ctx, 120 + i * 30);
        ctx.fx.wort(1180, 200, 'BONG!', { farbe: '#ffe9a8', schrift: '#3a0d22', groesse: 36, ms: 520 });
        await ctx.wait(600);
      }
      uhrStellen(ctx, 210);
      svg.classList.remove('s4-schlaf');
      svg.classList.add('s4-morgen', 's4-kleiderda');
      await ctx.wait(700);
      z.schlaeft = false;
      ctx.mood('mia', 'sorge');
      setze(ctx, 'mia', 'miaBett', 700);
      ctx.el('mia').classList.add('zittert');
      await sag(ctx, 'clara', 'Noch fünf Minuten …', { art: 'fluestern', ms: 1700 });
      await sag(ctx, 'mia', 'Es war wieder dieses große, grüne Monster. Es wollte mich fressen.', { ms: 2900 });
      ctx.el('mia').classList.remove('zittert');
      ctx.mood('clara', 'froh');
      setze(ctx, 'clara', 'claraBett', 800);
      await ctx.wait(500);

      const diener = ctx.el('diener');
      ctx.bewege(diener, { x: 1470, y: 950 }, 0);
      svg.classList.add('s4-dienerda');
      teetablett(ctx, diener);
      diener.getBoundingClientRect();
      schauAuf(ctx, { x: 1260, y: 600 }, 1600);
      await ctx.geh(diener, 1254, 1100);
      await sag(ctx, diener, 'Verzeiht die Damen, hier ist Ihr Morgentee.', { ms: 2100 });
      await ctx.bewege(diener, { rot: -9 }, 300);
      ctx.halt(diener, 'l', '');
      ctx.arm(diener, 'l', 10);
      svg.classList.add('s4-tee');
      ctx.ton('kling');
      await ctx.bewege(diener, { rot: 0 }, 300);
      ctx.flip(diener, true);
      await ctx.geh(diener, 1560, 1000);
      svg.classList.remove('s4-dienerda');
      ctx.flip(diener, false);
      ctx.arm(diener, 'l', 70);

      ctx.mood('mia', 'froh');
      await sag(ctx, 'mia', 'Ach, mit ein bisschen Zucker geht das schon.', { ms: 2100 });
      stufe(ctx, 'zucker');
    }
  },

  zucker: {
    knopf: 'Zuckerdose öffnen',
    status: 'Tee ans Bett. Aber was klappert da in der Zuckerdose?',
    async tun(ctx) {
      const svg = ctx.svg;
      ctx.arm('clara', 'r', 85);
      schauAuf(ctx, { x: 1180, y: 740 }, 1200);
      svg.classList.add('s4-dose-offen');
      ctx.ton('plopp');
      ctx.fx.funken(1180, 720, { n: 18, farbe: '#ffffff', kraft: 280 });
      await ctx.wait(850);
      svg.classList.add('s4-zetteloffen', 's4-gelesen');
      ctx.ton('whoosh');
      ctx.licht('spot', 795, 480, 390);
      ctx.mood('clara', 'staunen');
      ctx.mood('mia', 'schreck');
      ctx.mood('hannelore', 'staunen');
      ctx.mood('brunhilde', 'staunen');
      schauAuf(ctx, { x: 795, y: 480 }, 4000);
      ctx.status('Nanu, ein Zettel! „Ihr seid in großer Gefahr! Jemand trachtet euch nach dem Leben.“ Gezeichnet: „W“.');
      await ctx.wait(1700);
      ctx.ton('herz');
      await ctx.wait(500);
      ctx.z.stufe = 'gelesen';
    }
  },

  gelesen: {
    knopf: 'Zettel zusammenfalten',
    status: 'Eine Warnung, unterschrieben mit „W“.',
    async tun(ctx) {
      const svg = ctx.svg;
      svg.classList.remove('s4-zetteloffen', 's4-dose-offen');
      ctx.licht('normal');
      ctx.arm('clara', 'r', 22);
      ctx.mood('hannelore', 'neutral');
      ctx.mood('brunhilde', 'neutral');
      await ctx.wait(500);
      ctx.status('Jemand möchte, dass sie verschwinden …');
      await sag(ctx, 'mia', 'Siehst du. Ich wusste es! Hier lebt bestimmt ein grünes Monster.', { art: 'rufen', ms: 2700 });
      await ahne(ctx, 'h', 'Aber nein, doch, das grüne Monster ist letzte Woche ausgezogen.', { ms: 2900 });
      ctx.mood('clara', 'neutral');
      ctx.mood('mia', 'staunen');
      schauAuf(ctx, { x: 795, y: 900 }, 900);
      await ctx.wait(700);
      await ahne(ctx, 'h', 'Das war ein Scherz.', { mood: 'schlau', ms: 1700 });
      monster(ctx, 'Von wegen Scherz!');
      ctx.mood('mia', 'boese');
      await sag(ctx, 'mia', 'Sehr witzig.', { ms: 1300 });
      ctx.mood('brunhilde', 'froh');
      await ahne(ctx, 'b', 'Ich liebe diese Familie. Es gibt immer neues Drama.', { mood: 'froh', ms: 2600 });
      schauAuf(ctx, { x: 420, y: 800 }, 2800);
      ctx.mood('mia', 'staunen');
      ctx.mood('clara', 'staunen');
      await ahne(ctx, 'b', 'Übrigens: Diese Kleider da sind für euch.', { ms: 2400 });
      await ahne(ctx, 'h', 'Oder wollt ihr weiter in diesen Lumpen herumlaufen? Erbärmlich.', { mood: 'boese', ms: 2700 });
      stufe(ctx, 'musik');
    }
  },

  musik: {
    knopf: 'Musik! Echter Falkenstein',
    status: 'Zwei neue Kleider warten. Und jemand hinter dem Bett.',
    async tun(ctx) {
      const svg = ctx.svg, z = ctx.z;
      const drusilla = ctx.el('drusilla');
      setze(ctx, drusilla, 'drusillaUnten', 0);
      drusilla.getBoundingClientRect();
      svg.classList.add('s4-auftritt');
      ctx.ton('whoosh');
      setze(ctx, drusilla, 'drusillaOben', 1200, 'cubic-bezier(.2,1.2,.4,1)');
      ctx.fx.rauch(795, 540, { n: 16, farbe: '#9df0c8', r: 80, dauer: 1600 });
      await ctx.wait(900);
      ctx.mood('clara', 'staunen');
      ctx.mood('mia', 'staunen');
      await sag(ctx, 'drusilla', 'Dieser Aufzug geziemt sich nicht für echte von Falkensteins.', { art: 'geist', ms: 2600 });
      ctx.arm(drusilla, 'l', 130); ctx.arm(drusilla, 'r', 130);
      ctx.ton('schnapp');
      await sag(ctx, 'drusilla', 'Keine Sorge, ich helfe euch. (klatscht) Musik!', { art: 'geist', ms: 2100 });

      /* Verwandlung */
      ctx.status('„Echter Falkenstein“: Es glitzert gewaltig.');
      z.blick = null;
      ctx.ton('fanfare');
      svg.classList.add('s4-finale', 's4-bannerda');
      drusilla.classList.add('tanzt');
      ['clara', 'mia'].forEach(w => {
        ebene(ctx, w, '.s4-ebene-vorn');
        setze(ctx, w, w + 'Vorn', 900);
        ctx.arm(w, 'l', 70); ctx.arm(w, 'r', 70);
      });
      await ctx.wait(700);
      z.wirbel.push({ wer: 'clara', t: 0, dauer: 2.4 }, { wer: 'mia', t: 0, dauer: 2.4 });
      ctx.ton('spieluhr');
      noten(ctx);

      /* Die Kleider fliegen von den Puppen zu den Mädchen */
      svg.classList.add('s4-ohnekleid');
      [['clara', 'claraVorn', 376, 884, 0.82, 1.0], ['mia', 'miaVorn', 492, 922, 0.6, 0.81]].forEach(([wer, ort, x, y, s, zs]) => {
        const g = neu('g', {}, ctx.$('.s4-flugsachen'));
        neu('use', { href: '#s4-kleid-' + wer }, g);
        ctx.bewege(g, { x, y, s }, 0);
        g.getBoundingClientRect();
        ctx.bewege(g, { x: ORT[ort].x, y: ORT[ort].y - 150, s: zs * 1.18, rot: 0 }, 600);
        ctx.later(640, () => ctx.bewege(g, { x: ORT[ort].x, y: ORT[ort].y, s: zs }, 650));
        ctx.later(1350, () => g.remove());
      });
      await ctx.wait(1320);
      ctx.fx.blitz('#fff3c8');
      ctx.ton('kling');
      ['clara', 'mia'].forEach(w => {
        feineDame(ctx, w);
        ctx.mood(w, 'froh');
        ctx.arm(w, 'l', 120); ctx.arm(w, 'r', 120);
        const p = ORT[w + 'Vorn'];
        ctx.fx.funken(p.x, p.y - 180, { n: 34, farbe: '#ffe58a', kraft: 560 });
        ctx.el(w).classList.add('tanzt');
      });
      z.glanz = true;
      ctx.fx.konfetti(795, 170, { n: 90, farben: ['#f7dc96', '#b48ae0', '#9df0c8', '#ffffff'] });
      ahne(ctx, 'h', 'Oh, wie entzückend!', { mood: 'lieb', ms: 1800 });
      await ctx.wait(1900);
      ahne(ctx, 'b', 'Bravo! Wie früher.', { mood: 'lieb', ms: 1800 });
      await ctx.wait(2000);
      ctx.ton('applaus');
      svg.classList.remove('s4-finale', 's4-bannerda');
      drusilla.classList.remove('tanzt');
      ['clara', 'mia'].forEach(w => { ctx.el(w).classList.remove('tanzt'); ctx.arm(w, 'l', 28); ctx.arm(w, 'r', 28); });
      ctx.arm(drusilla, 'l', 30); ctx.arm(drusilla, 'r', 60);
      await sag(ctx, 'drusilla', 'So könnt ihr euch sehen lassen. Zwei waschechte Falkensteins!', { art: 'geist', ms: 2900 });
      stufe(ctx, 'urkunde');
    }
  },

  urkunde: {
    knopf: 'Urkunde hervorholen',
    status: 'Zwei waschechte Falkensteins! Wo ist eigentlich der Beweis?',
    async tun(ctx) {
      const svg = ctx.svg;
      ctx.halt('clara', 'r', 'urkunde');
      ctx.arm('clara', 'r', 105);
      ctx.mood('clara', 'staunen');
      ctx.ton('kling');
      svg.classList.add('s4-urkundeda');
      ctx.licht('spot', 795, 340, 330);
      schauAuf(ctx, { x: 795, y: 330 }, 3200);
      ctx.status('Die Abstammungsurkunde: schwarz auf weiß eine Falkenstein.');
      await ctx.wait(2600);
      svg.classList.remove('s4-urkundeda');
      ctx.licht('normal');
      await sag(ctx, 'clara', '„Eine echte Falkenstein“ … Stünde es hier nicht schwarz auf weiß, ich könnte es nicht glauben.', { ms: 3600 });
      ctx.mood('clara', 'neutral');
      await sag(ctx, 'drusilla', 'Da habt ihr doch euren Beweis. Ihr solltet dieses Schriftstück gut verwahren.', { art: 'geist', ms: 3200 });
      stufe(ctx, 'verwahren');
    }
  },

  verwahren: {
    knopf: '„Gib es mir.“',
    status: 'Jemand will sie loswerden. Wer passt auf den Beweis auf?',
    async tun(ctx) {
      ctx.mood('mia', 'neutral');
      await sag(ctx, 'mia', 'Gib es mir.', { ms: 1300 });
      ctx.mood('clara', 'staunen');
      await sag(ctx, 'clara', 'Warum dir?', { ms: 1300 });
      ctx.mood('mia', 'schlau');
      await sag(ctx, 'mia', 'Du gehörst zur Familie, ich nicht. Bei mir wird keiner danach suchen.', { ms: 3100 });
      await sag(ctx, 'drusilla', 'Gar keine blöde Idee von der Kleinen.', { art: 'geist', ms: 2000 });
      ctx.mood('clara', 'froh');
      ctx.arm('clara', 'r', 80);
      ctx.arm('mia', 'l', 80);
      await ctx.wait(450);
      ctx.halt('clara', 'r', '');
      const hand = wer => {
        const p = ORT[wer + 'Vorn'], k = p.s * (wer === 'mia' ? 0.72 : 1), links = wer === 'mia';
        return { x: p.x + (links ? -128 : 128) * k, y: p.y - 245 * k };
      };
      await flug(ctx, '.s4-flugurkunde', hand('clara'), hand('mia'), { dauer: 0.9, hoch: 110, dreh: -360, spur: true });
      ctx.halt('mia', 'l', 'urkunde');
      ctx.arm('clara', 'r', 28);
      ctx.ton('plopp');
      await ctx.wait(500);
      ctx.mood('mia', 'froh');
      sag(ctx, 'mia', 'Ich werde gut darauf aufpassen. Keine Sorge.', { ms: 2600 });
      await ctx.wait(1500);
      ctx.arm('mia', 'l', 8);
      await ctx.wait(500);
      ctx.halt('mia', 'l', '');
      const p = ORT.miaVorn;
      ctx.fx.funken(p.x - 20, p.y - 130, { n: 16, farbe: '#ffe58a', kraft: 240 });
      ctx.ton('kling');
      ctx.fx.wort(p.x + 110, p.y - 150, 'Eingesteckt!', { farbe: '#f1e4c6', schrift: '#4d2569', groesse: 36, ms: 1200 });
      schauAuf(ctx, { x: p.x - 20, y: p.y - 130 }, 2600);
      ctx.mood('hannelore', 'schlau');
      ctx.mood('brunhilde', 'schlau');
      await ctx.wait(1500);
      stufe(ctx, 'fruehstueck');
    }
  },

  fruehstueck: {
    knopf: 'Ab zum Frühstück!',
    status: 'Die Urkunde ist in Mias Tasche. Die Ahnen haben es gesehen.',
    async tun(ctx) {
      const drusilla = ctx.el('drusilla');
      ctx.arm(drusilla, 'r', 100);
      await sag(ctx, 'drusilla', 'Und jetzt rasch zum Frühstück, bevor schon alles aufgegessen ist!', { art: 'geist', ms: 2800 });
      ctx.z.glanz = false;
      ['clara', 'mia'].forEach(w => ctx.mood(w, 'froh'));
      schauAuf(ctx, { x: 1500, y: 760 }, 2600);
      ctx.geh('mia', 1700, 2200);
      await ctx.wait(350);
      await ctx.geh('clara', 1700, 2400);
      ctx.licht('normal');
      setze(ctx, drusilla, 'drusillaUnten', 1100);
      ctx.svg.classList.remove('s4-auftritt');
      ctx.z.fest = null;
      ctx.mood('hannelore', 'neutral');
      ctx.mood('brunhilde', 'neutral');
      await ahne(ctx, 'h', 'Weg sind sie. Ohne zu grüßen.', { mood: 'boese', ms: 2000 });
      await ahne(ctx, 'b', 'Ich liebe diese Familie.', { mood: 'lieb', ms: 1900 });
      stufe(ctx, 'ende');
    }
  },

  ende: { knopf: 'Noch einmal von vorn', status: 'Die zwei sind beim Frühstück. Die Ahnen bleiben. Natürlich.', async tun() {} }
};

function noten(ctx) {
  [[430, 560], [1140, 560], [700, 260], [900, 260]].forEach(([x, y], i) =>
    ctx.later(i * 260, () => ctx.fx.steigen(x, y, { n: 6, farbe: i % 2 ? '#ffe9a8' : '#9df0c8', r: 15, breite: 50, dauer: 2600, zeichen: i % 2 ? '♪' : '♫' })));
}

/* ================= Kleine Entdeckungen ================= */
const LAESTERN = [
  [['h', 'Achja, Brunhilde, weißt du noch? Früher haben die Kinder noch gegrüßt.'], ['b', 'Die Jugend von heute. Keine Manieren mehr.']],
  [['b', 'Ärmliche Lumpen, nicht wahr?'], ['h', 'Erbärmlich trifft es eher.'], ['b', 'Mitleiderregend, würde ich sagen.']],
  [['h', 'Wir sind die Diskretion in Person.'], ['b', 'Seit 1873.']],
  [['h', 'Wir sehen auch Dinge, die wir manchmal nicht sehen wollen.'], ['b', 'Und erzählen sie trotzdem weiter.']],
  [['b', 'Federn! Auf meinem Rahmen!'], ['h', 'Zu meiner Zeit hat man Kissen noch geschont.']]
];
const GEMALT = {
  h: ['(Nur ein Gemälde. Bitte weitergehen.)', '(Wer stupst denn da?)', '(Ich schaue gar nicht. Nein, nein.)'],
  b: ['(Öl auf Leinwand. Sonst nichts.)', '(Finger weg vom Firnis!)', '(Hatschi! … Das war die Standuhr.)']
};
const EINZELN = {
  h: [['Auch Dinge, die wir manchmal nicht sehen wollen.', 'schlau'], ['Sehr alte Familie.', 'neutral'], ['Na hören Sie mal! Nicht anfassen!', 'wut'], ['Erbärmlich trifft es eher.', 'boese'], ['Natürlich geht so etwas. Da kennst du unsere Familie aber schlecht.', 'froh']],
  b: [['Die Jugend von heute. Keine Manieren mehr.', 'boese'], ['Genau, und wir sehen auch alles.', 'schlau'], ['Ein Teil unserer Seele hängt an diesem Bild. Wortwörtlich.', 'neutral'], ['Wie das geht? Wahnsinnig kompliziert. Frag uns nicht.', 'sorge'], ['Ich liebe diese Familie. Es gibt immer neues Drama.', 'froh']]
};

async function stups(ctx, wer) {
  const z = ctx.z, bild = ctx.$('.s4-bild--' + wer), fig = wer === 'h' ? 'hannelore' : 'brunhilde';
  bild.classList.remove('s4-stups');
  bild.getBoundingClientRect();
  bild.classList.add('s4-stups');
  ctx.later(700, () => bild.classList.remove('s4-stups'));
  schauAuf(ctx, { x: 795, y: 900 }, 600);
  if (z.laeuft) {
    ctx.mood(fig, 'schlau');
    ctx.later(900, () => ctx.mood(fig, 'neutral'));
    ctx.ton('klick');
    return;
  }
  const nr = (z.nr[wer] = (z.nr[wer] || 0) + 1) - 1;
  if (!z.wach) {
    ctx.ton('mhm');
    bild.classList.remove('s4-gefroren');
    ctx.mood(fig, 'schlau');
    await ctx.say(ctx.el(fig), GEMALT[wer][nr % GEMALT[wer].length], { art: 'fluestern', ms: 2200 });
    ctx.mood(fig, 'neutral');
    if (!z.wach) bild.classList.add('s4-gefroren');
    return;
  }
  ctx.ton('mhm');
  const [text, mood] = EINZELN[wer][nr % EINZELN[wer].length];
  const andere = wer === 'h' ? 'brunhilde' : 'hannelore';
  ctx.mood(andere, 'schlau');
  await ahne(ctx, wer, text, { mood });
  ctx.mood(andere, 'neutral');
}

async function laestern(ctx) {
  const z = ctx.z;
  if (z.laeuft || z.laestert) return;
  z.laestert = true;
  ctx.hush();
  if (!z.wach) {
    ['h', 'b'].forEach(w => ctx.$('.s4-bild--' + w).classList.remove('s4-gefroren'));
    await ctx.say(ctx.el('hannelore'), 'Psst, Brunhilde. Hast du die Nachthemden gesehen?', { art: 'fluestern', ms: 2400 });
    await ctx.say(ctx.el('brunhilde'), 'Pssst! Wir sind nur Gemälde.', { art: 'fluestern', ms: 2000 });
    if (!z.wach) ['h', 'b'].forEach(w => ctx.$('.s4-bild--' + w).classList.add('s4-gefroren'));
    if (!z.laeuft && !z.schlaeft) {
      ctx.mood('mia', 'sorge');
      await sag(ctx, 'mia', 'Hat da gerade jemand etwas gesagt?', { ms: 1800 });
      ctx.mood('mia', 'neutral');
    }
  } else {
    const runde = LAESTERN[z.runde++ % LAESTERN.length];
    for (const [w, text] of runde) {
      if (z.laeuft) break;
      ctx.ton('mhm');
      await ahne(ctx, w, text, { mood: ctx.zufall(['schlau', 'boese', 'froh']) });
    }
  }
  z.laestert = false;
}

async function werfen(ctx) {
  const z = ctx.z;
  if (z.flug) return;
  if (z.schlaeft) {
    federn(ctx, ctx.zufall([560, 1035]), 660, 14, 0.6);
    ctx.ton('plopp');
    ctx.status('Pssst! Nur ein paar Federn, niemand wacht auf.');
    return;
  }
  if (z.laeuft || z.stufe === 'ende') {
    federn(ctx, ctx.zufall([560, 1035]), 660, 12, 0.8);
    ctx.ton('plopp');
    return;
  }
  const nachMia = (z.wuerfe++ % 2) === 0;
  await kissen(ctx, nachMia ? 'clara' : 'mia', nachMia ? 'mia' : 'clara');
  if (z.wuerfe % 4 === 0 && z.wach && !z.laeuft) ahne(ctx, 'b', 'Federn! Auf meinem Rahmen!', { mood: 'wut' });
}

function antippen(ctx, wer) {
  const z = ctx.z;
  if (z.laeuft || z.stufe === 'ende') return;
  let text;
  if (z.glanz) text = wer === 'clara' ? 'Eine echte Falkenstein. Ich!' : 'Ich sehe aus wie eine Gräfin!';
  else if (z.schlaeft) text = wer === 'clara' ? 'Noch fünf Minuten …' : 'Kein … Monster …';
  else if (z.morgen) text = wer === 'clara' ? 'Es gibt keine großen grünen Monster.' : 'Sagst du. Ich dachte bis gestern auch, es gibt keine sprechenden Bilder.';
  else text = wer === 'clara' ? 'Ich bleib hier einfach liegen und stehe nie wieder auf.' : 'Ich wusste gar nicht, dass Betten so weich sein können.';
  ctx.ton('klick');
  sag(ctx, wer, text, { art: z.schlaeft ? 'fluestern' : 'sprechen' });
}

function entdeckungen(ctx) {
  const z = ctx.z;
  ctx.klick('uhr', () => {
    uhrSchlagen(ctx, (z.uhr + 30) % 720);
    schauAuf(ctx, { x: 1232, y: 320 }, 1400);
    if (!z.laeuft) ctx.status('BONG. Die Standuhr geht seit 1873 nach.');
  });
  ctx.klick('spinne', (ev, el) => {
    el.classList.toggle('s4-hoch');
    ctx.ton('quietsch');
    schauAuf(ctx, { x: 1142, y: el.classList.contains('s4-hoch') ? 110 : 216 }, 1400);
  });
  ctx.klick('maus', (ev, el) => {
    const lauf = el.querySelector('.s4-mauslauf');
    if (lauf.getAnimations().length) return;
    ctx.ton('quietsch');
    ctx.say(el, 'Piep! Das ist MEIN Notfall-Keks.', { wer: 'Maus', ms: 1600 });
    schauAuf(ctx, { x: 900, y: 960 }, 2000);
    lauf.animate(
      [{ transform: 'translateX(0)', opacity: 1 }, { transform: 'translateX(0)', offset: 0.35 }, { transform: 'translateX(-340px)', opacity: 1, offset: 0.62 },
        { transform: 'translateX(-380px)', opacity: 0, offset: 0.68 }, { transform: 'translateX(60px)', opacity: 0, offset: 0.82 }, { transform: 'translateX(0)', opacity: 1 }],
      { duration: 3400, easing: 'ease-in-out' });
  });
  ctx.klick('monster', () => monster(ctx));
  ctx.klick('wappen', (ev, el) => {
    el.classList.add('s4-glueht');
    ctx.later(1600, () => el.classList.remove('s4-glueht'));
    ctx.ton('fanfare');
    ctx.fx.funken(795, 590, { n: 22, farbe: '#f7dc96', kraft: 300 });
    if (!z.laeuft) ctx.status('Das Falkenstein-Wappen. Der Falke zwinkert.');
  });
  ctx.klick('kerze', () => {
    const aus = ctx.svg.classList.toggle('s4-aus');
    ctx.ton(aus ? 'dampf' : 'plopp');
    if (aus) ctx.fx.rauch(1132, 712, { n: 8, r: 12, dauer: 1200 });
    schauAuf(ctx, { x: 1132, y: 720 }, 1400);
  });
  ctx.klick('fenster', () => {
    ctx.ton('katze');
    ctx.say(ctx.$('.klickfenster'), z.morgen ? 'Miau. (Guten Morgen, vermutlich.)' : 'Miau. (Ich sehe auch alles.)', { wer: 'Hauskatze', ms: 1800 });
    schauAuf(ctx, { x: 224, y: 516 }, 1600);
  });
  ctx.klick('kekse', (ev, el) => {
    if (z.laeuft) return;
    ctx.ton('plopp');
    el.classList.add('s4-keks-offen');
    ctx.later(1500, () => el.classList.remove('s4-keks-offen'));
    ctx.fx.funken(806, 786, { n: 12, farbe: '#d79a52', kraft: 230 });
    schauAuf(ctx, { x: 806, y: 800 }, 1600);
    sag(ctx, 'mia', z.glanz ? 'Die brauche ich jetzt hoffentlich nicht mehr.' : 'Finger weg! Die sind für den Notfall.', { ms: 2000 });
  });
  ctx.klick('zucker', () => {
    if (z.stufe === 'zucker') { weiter(ctx); return; }
    ctx.ton('kling');
    if (!z.laeuft) ctx.status('Nur noch Zucker. Der Zettel ist heraus.');
  });
  ctx.klick('zettel', () => {
    if (z.stufe === 'gelesen' && !z.laeuft) weiter(ctx);
  });
  ctx.klick('kleider', () => {
    if (z.laeuft) return;
    if (z.stufe === 'musik') { weiter(ctx); return; }
    if (ctx.svg.classList.contains('s4-ohnekleid')) ahne(ctx, 'h', 'Die Puppen frieren jetzt. Tragisch.', { mood: 'schlau' });
    else ahne(ctx, 'b', 'Diese Kleider da sind für euch.', { mood: 'froh' });
  });
}

/* ================= Zustand ================= */
function leben(ctx) {
  ctx.loop(dt => { teilchenSchritt(ctx, dt); augenSchritt(ctx, dt); });
  /* Die Blicke wandern, wenn niemand zeigt */
  ctx.every(2300, () => {
    const z = ctx.z;
    z.blick = ctx.zufall([null, 'einander', kopfPunkt(ctx, 'clara'), kopfPunkt(ctx, 'mia'), kopfPunkt(ctx, 'clara'), kopfPunkt(ctx, 'mia'), { x: 340, y: 800 }, { x: 1300, y: 650 }]);
  });
  ctx.every(1500, () => {
    if (!ctx.z.schlaeft) return;
    const a = kopfPunkt(ctx, 'clara'), b = kopfPunkt(ctx, 'mia');
    ctx.fx.steigen(a.x - 20, a.y - 50, { n: 1, farbe: '#d8c8ff', r: 14, breite: 14, dauer: 2200, zeichen: 'z' });
    ctx.later(650, () => ctx.z.schlaeft && ctx.fx.steigen(b.x + 20, b.y - 50, { n: 1, farbe: '#bdf5ff', r: 11, breite: 14, dauer: 2200, zeichen: 'z' }));
  });
}

/** Räumt alles Fliegende weg (nach ctx.neu(), z. B. beim Vorspulen). */
function aufraeumen(ctx) {
  const z = ctx.z, svg = ctx.svg;
  ctx.licht('normal');
  z.laeuft = false; z.laestert = false; z.monster = false; z.glanz = false;
  z.federn = []; z.glitzer = []; z.wirbel = []; z.flug = null; z.fest = null; z.blick = null;
  ['.s4-federn', '.s4-glitzer'].forEach(s => (ctx.$(s).textContent = ''));
  ctx.$$('.s4-flugsachen > g').forEach(g => (g.getAttribute('class') ? (g.style.display = 'none') : g.remove()));
  ctx.$('.s4-monster').style.display = 'none';
  svg.classList.remove('s4-zetteloffen', 's4-dose-offen', 's4-urkundeda', 's4-dienerda', 's4-finale', 's4-bannerda', 's4-auftritt', 's4-ohnekleid');
  ctx.$('.s4-keksdose').classList.remove('s4-keks-offen');
  ['h', 'b'].forEach(w => {
    ctx.$('.s4-bild--' + w).classList.remove('s4-spricht', 's4-stups');
    ctx.$('.s4-geist--' + w).classList.remove('spricht');
    if (!z.wach) ctx.$('.s4-bild--' + w).classList.add('s4-gefroren');
  });
  ['clara', 'mia'].forEach(w => {
    ctx.el(w).classList.remove('tanzt', 'zittert', 'geht');
    ctx.halt(w, 'l', ''); ctx.halt(w, 'r', '');
  });
  ctx.el('drusilla').classList.remove('tanzt');
  ['hannelore', 'brunhilde'].forEach(w => ctx.mood(w, 'neutral'));
}

function insBett(ctx) {
  ['clara', 'mia'].forEach(w => {
    ebene(ctx, w, '.s4-ebene-bett');
    ctx.kostuem(w, 'nacht');
  });
  const bett = ctx.$('.s4-ebene-bett');
  bett.appendChild(ctx.el('clara'));
  bett.appendChild(ctx.el('mia'));
}

/* ================= Station ================= */
CS.station('s4', {
  init(ctx) {
    const z = (ctx.z = {
      stufe: 'ankunft', laeuft: false, wach: false, morgen: false, schlaeft: false, glanz: false,
      federn: [], glitzer: [], wirbel: [], flug: null, pupillen: [],
      zeiger: null, zeigerZeit: 0, fest: null, festBis: 0, blick: null,
      nr: {}, redeNr: {}, runde: 0, wuerfe: 0, uhr: 330, eingeladen: false, laestert: false, monster: false
    });
    schmuecken(ctx);
    augenBauen(ctx);
    uhrStellen(ctx, 330);

    /* Zeiger und Finger: die Ahnen schauen mit */
    const svg = ctx.svg;
    const merke = ev => {
      const p = ev.touches ? ev.touches[0] : ev;
      if (!p) return;
      z.zeiger = ctx.zeiger(p);
      z.zeigerZeit = performance.now();
    };
    ['pointermove', 'pointerdown', 'touchstart', 'touchmove'].forEach(art => svg.addEventListener(art, merke, { passive: true }));

    ctx.klick('weiter', () => weiter(ctx));
    ctx.klick('laestern', () => laestern(ctx));
    ctx.klick('werfen', () => werfen(ctx));
    ctx.klick('kissen', () => werfen(ctx));
    ctx.klick('hannelore', () => stups(ctx, 'h'));
    ctx.klick('brunhilde', () => stups(ctx, 'b'));
    ctx.klick('clara', () => antippen(ctx, 'clara'));
    ctx.klick('mia', () => antippen(ctx, 'mia'));
    ctx.klick('morgen', () => {
      if (z.morgen) return;
      ctx.neu();
      aufraeumen(ctx);
      insBett(ctx);
      leben(ctx);
      erwachen(ctx, true);
      einschlafen(ctx, 500);
      z.stufe = 'wecken';
      weiter(ctx);
    });
    entdeckungen(ctx);
    knoepfe(ctx);
    ctx.status(STUFEN.ankunft.status);
    leben(ctx);
  },

  enter(ctx) {
    const z = ctx.z;
    if (z.eingeladen || z.stufe !== 'ankunft') return;
    z.eingeladen = true;
    ctx.later(1100, () => {
      if (z.stufe !== 'ankunft' || z.laeuft) return;
      sag(ctx, 'mia', 'Alleine das Bett ist größer als unser Zimmer im Waisenhaus!', { ms: 3200 });
    });
  },

  leave(ctx) {
    ctx.z.zeiger = null;
  },

  demo(ctx) {
    const z = ctx.z, svg = ctx.svg;
    aufraeumen(ctx);
    erwachen(ctx, true);
    z.morgen = true; z.schlaeft = false; z.glanz = true; z.stufe = 'urkunde';
    svg.classList.remove('s4-schlaf');
    svg.classList.add('s4-morgen', 's4-tee', 's4-kleiderda', 's4-ohnekleid', 's4-auftritt', 's4-bannerda', 's4-finale', 's4-gelesen');
    uhrStellen(ctx, 210);
    ['clara', 'mia'].forEach(w => {
      ebene(ctx, w, '.s4-ebene-vorn');
      setze(ctx, w, w + 'Vorn', 0);
      feineDame(ctx, w);
      ctx.mood(w, 'froh');
      ctx.arm(w, 'l', 115);
      ctx.arm(w, 'r', 115);
    });
    ctx.arm('mia', 'l', 55);
    ctx.arm('clara', 'r', 55);
    setze(ctx, 'drusilla', 'drusillaOben', 0);
    ctx.mood('drusilla', 'froh');
    ctx.arm('drusilla', 'l', 135);
    ctx.arm('drusilla', 'r', 135);
    ctx.mood('hannelore', 'froh');
    ctx.mood('brunhilde', 'lieb');
    leben(ctx);
    z.wirbel.push({ wer: 'clara', t: 0, dauer: 3 }, { wer: 'mia', t: 0, dauer: 3 });
    ctx.fx.konfetti(795, 190, { n: 80, farben: ['#f7dc96', '#b48ae0', '#9df0c8', '#ffffff'], dauer: 4200 });
    noten(ctx);
    ctx.ton('fanfare');
    ctx.later(500, () => sag(ctx, 'drusilla', 'Zwei waschechte Falkensteins!', { art: 'geist', ms: 3600 }));
    knoepfe(ctx);
    ctx.status(STUFEN.urkunde.status);
  }
});
