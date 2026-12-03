/* Station II – Das Tor und der Kerker (Szenen 3 und 4)
 * Phasen: 0 Ankunft · 1 Zwillinge · 2 gefesselt · 3 Kerker · 4 Brillen · 5 Hebel scharf · 6 gebrutzelt · 7 Käse */
const NS = 'http://www.w3.org/2000/svg';
const KNOPFTEXT = ['Am Tor klingeln', 'Seil halten lassen', 'Sack über den Kopf!', 'Schutzbrillen auf!', 'Zum Hebel greifen', '', 'Losbinden!', ''];
const STATUS = [
  'Emil steht im tiefen Wald. Klingle am Tor!',
  'Zwei Schwestern, ein Seil … Lass Emil es kurz halten.',
  'Gut verschnürt. Fehlt eigentlich nur noch der Sack.',
  'Im Kerker. Erst die Schutzbrillen – Sicherheit geht vor!',
  'Alle bereit? Dann greif zum Hebel …',
  'Jetzt du: Zieh den roten Hebel nach unten!',
  'Scheinbar kein Effekt … Binde Emil los.',
  'Käse?! Vielleicht hat es ja doch ein bisschen gewirkt …'
];
const WURZELKLASSEN = ['s2-zapp', 's2-funkt', 's2-gebrutzelt', 's2-getauscht', 's2-hatkarte'];

const zeig = (n, ja) => { if (n) n.style.display = ja ? '' : 'none'; };
const klemm = (v, a, b) => Math.max(a, Math.min(b, v));
const weich = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

function svgNeu(eltern, art, attr) {
  const n = document.createElementNS(NS, art);
  for (const k in attr) n.setAttribute(k, attr[k]);
  eltern.appendChild(n);
  return n;
}
function gruppe(eltern, markup, vor) {
  const g = document.createElementNS(NS, 'g');
  g.innerHTML = markup;
  const kind = g.firstElementChild;
  eltern.insertBefore(kind, vor || null);
  return kind;
}
function folge(saat) { return () => (saat = (saat * 16807) % 2147483647) / 2147483647; }

function tween(ctx, ms, fn) {
  return new Promise(res => {
    if (ctx.ruhig || !ms) { fn(1); return res(); }
    let t = 0;
    const stopp = ctx.loop(dt => {
      t = Math.min(1, t + (dt * 1000) / ms);
      fn(t);
      if (t >= 1) { stopp(); res(); }
    });
  });
}
/** Klasse kurz setzen (und eine laufende Animation dabei neu anstoßen). */
function kurz(ctx, n, klasse, ms) {
  if (!n) return;
  n.classList.remove(klasse);
  void n.getBoundingClientRect();
  n.classList.add(klasse);
  ctx.later(ms, () => n.classList.remove(klasse));
}

/* ================= Kulissen, die sich leichter rechnen als zeichnen ================= */
function tanne(x, y, h, b) {
  const p = [[-0.5, 0], [-0.2, 0.34], [-0.38, 0.34], [-0.13, 0.66], [-0.27, 0.66], [0, 1], [0.27, 0.66], [0.13, 0.66], [0.38, 0.34], [0.2, 0.34], [0.5, 0]];
  return 'M' + p.map(([dx, dy]) => `${(x + dx * b).toFixed(0)} ${(y - dy * h).toFixed(0)}`).join(' L') + ' Z';
}
function zahnrad(R, n) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, s = (Math.PI * 2) / n;
    [[a, R], [a + s * 0.18, R + 9], [a + s * 0.46, R + 9], [a + s * 0.64, R]].forEach(([w, r]) => { d += `${d ? 'L' : 'M'}${(Math.cos(w) * r).toFixed(1)} ${(Math.sin(w) * r).toFixed(1)} `; });
  }
  const k = (R * 0.62).toFixed(1);
  return `<path d="${d}Z" fill="url(#s2-messing)" stroke="#3a2408" stroke-width="2.5" stroke-linejoin="round"/><circle r="${k}" fill="#6a4614"/><path d="M-${k} 0 H${k} M0 -${k} V${k}" stroke="#e8bd5e" stroke-width="5"/><circle r="7" fill="#fbe6a8" stroke="#3a2408" stroke-width="2"/>`;
}

function bauKulissen(ctx) {
  const r = folge(4711);
  const sterne = ctx.$('.s2-sterne');
  for (let i = 0; i < 110; i++) {
    const s = svgNeu(sterne, 'circle', { cx: (r() * 1600).toFixed(0), cy: (60 + r() * 420).toFixed(0), r: (0.8 + r() * r() * 2.6).toFixed(1), fill: r() > 0.8 ? '#ffe9b0' : '#eef2ff' });
    if (r() > 0.6) { s.setAttribute('class', 's2-funkel'); s.style.animationDelay = (-r() * 3).toFixed(2) + 's'; }
  }
  let fern = '';
  for (let x = -30; x < 1650; x += 52 + r() * 24) fern += tanne(x, 805, 170 + r() * 150, 100 + r() * 50);
  svgNeu(ctx.$('.s2-wald-fern'), 'path', { d: fern, fill: '#272c66' });
  let mitte = '';
  [[-20, 140], [90, 560], [1090, 1470], [1520, 1620]].forEach(([a, b]) => { for (let x = a; x < b; x += 78 + r() * 34) mitte += tanne(x, 825, 250 + r() * 200 - (x > 330 && x < 540 ? 90 : 0), 130 + r() * 60); });
  svgNeu(ctx.$('.s2-wald-mitte'), 'path', { d: mitte, fill: '#171945', stroke: '#3c4288', 'stroke-width': 2 });

  const pflaster = ctx.$('.s2-pflaster');
  for (let reihe = 0; reihe < 6; reihe++) {
    const y = 902 + reihe * 19, halb = 190 + reihe * 34;
    for (let x = 800 - halb; x < 800 + halb; x += 46 + reihe * 5) svgNeu(pflaster, 'ellipse', { cx: x + (reihe % 2) * 22 + r() * 8, cy: y + r() * 5, rx: 17 + reihe * 2, ry: 6 + reihe * 0.8, opacity: (0.45 + r() * 0.5).toFixed(2) });
  }
  const gras = ctx.$('.s2-gras');
  [330, 372, 420, 560, 606, 988, 1040, 1140, 1176, 1228, 190, 90, 1420, 1500].forEach(x => {
    const y = 935 + r() * 50;
    svgNeu(gras, 'path', { d: `M${x} ${y} q-6 -22 -18 -32 M${x} ${y} q0 -26 4 -40 M${x} ${y} q8 -18 20 -26` });
  });
  const wuermchen = ctx.$('.s2-gluehwuermchen');
  [[348, 760], [446, 690], [512, 800], [1100, 700], [1130, 560], [1250, 780], [380, 560], [1060, 830]].forEach(([x, y], i) => {
    const c = svgNeu(wuermchen, 'circle', { cx: x, cy: y, r: 4, fill: '#e8ff9a' });
    c.style.animationDelay = (-i * 0.7) + 's';
  });

  // Schmiedeeiserne Torflügel
  const oben = x => 522 - 36 * (1 - Math.pow((x - 800) / 170, 2));
  [['.s2-fluegel--l', 632, 798], ['.s2-fluegel--r', 802, 968]].forEach(([sel, a, b]) => {
    let stab = '', spitze = '';
    for (let i = 0; i <= 6; i++) {
      const x = a + 5 + i * ((b - a - 10) / 6), y = oben(x);
      stab += `M${x.toFixed(1)} ${y.toFixed(1)} V802 `;
      spitze += `M${x} ${y - 20} L${x + 8} ${y - 4} L${x} ${y + 3} L${x - 8} ${y - 4} Z `;
    }
    const m = (a + b) / 2;
    ctx.$(sel).innerHTML =
      `<path d="${stab}" stroke="#15152a" stroke-width="9" fill="none"/><path d="${stab}" stroke="#8284b4" stroke-width="2.5" fill="none"/>` +
      `<path d="M${a} ${oben(a) + 22} Q${m} ${oben(m) + 18} ${b} ${oben(b) + 22} M${a} 666 H${b} M${a} 778 H${b} M${a + 2} ${oben(a)} V802 M${b - 2} ${oben(b)} V802" stroke="#1d1d36" stroke-width="10" fill="none"/>` +
      `<g stroke="#a8a4d8" stroke-width="4" fill="none"><circle cx="${m}" cy="722" r="26"/><path d="M${m - 26} 722 q-30 -34 -44 -4 q2 20 20 10 M${m + 26} 722 q30 -34 44 -4 q-2 20 -20 10 M${m} 696 q-16 -28 2 -30 q16 4 -2 14"/></g>` +
      `<path d="${spitze}" fill="url(#s2-messing)"/><circle cx="${m}" cy="722" r="8" fill="url(#s2-messing)"/>`;
  });

  // Kerkermauer
  const steine = ctx.$('.s2-steine');
  const toene = ['#41456f', '#4a4c7c', '#393d66', '#4e4a7a', '#363a60', '#44507a'];
  for (let reihe = 0, y = 66; y < 800; reihe++, y += 52) {
    let x = -(reihe % 2) * 64 - 20;
    while (x < 1600) {
      const b = 94 + r() * 62;
      svgNeu(steine, 'rect', { x: x + 3, y: y + 3, width: b - 6, height: 46, rx: 9, fill: toene[Math.floor(r() * toene.length)], opacity: 0.82 });
      if (r() > 0.9) svgNeu(steine, 'path', { d: `M${x + 20 + r() * 40} ${y + 5} l8 14 l-6 8 l10 16`, stroke: '#1c1c38', 'stroke-width': 2.5, fill: 'none' });
      if (r() > 0.94) svgNeu(steine, 'path', { d: `M${x + 12} ${y + 48} q14 -14 28 -2 q12 -12 24 2 Z`, fill: '#3f7a64', opacity: 0.75 });
      x += b;
    }
  }
  const nieten = ctx.$('.s2-nieten');
  for (let x = 674; x <= 872; x += 24.7) [331, 428, 598].forEach(y => svgNeu(nieten, 'circle', { cx: x, cy: y, r: 3 }));
  ctx.$('.s2-rad--1').innerHTML = zahnrad(34, 11);
  ctx.$('.s2-rad--2').innerHTML = zahnrad(25, 9);
  ctx.$('.s2-rad--3').innerHTML = zahnrad(18, 8);

  // Gedankenwellen in den Schläuchen
  ['a', 'b'].forEach(seite => {
    const halter = ctx.$('.s2-impulse--' + seite);
    for (let i = 0; i < 6; i++) {
      gruppe(halter, '<g><circle r="22" fill="url(#s2-blau)"/><path d="M-11 4 q-4 -11 6 -12 q4 -7 11 -2 q10 -1 9 9 q5 8 -5 11 q-4 6 -11 3 q-10 3 -10 -9 Z" fill="#eaf6ff" stroke="#2a5aa8" stroke-width="1.6"/><path d="M1 -9 q-5 8 2 11 q-5 4 -2 9 M-7 1 q6 -2 7 4 M7 -4 q-2 6 6 6" fill="none" stroke="#2a5aa8" stroke-width="1.6"/></g>');
    }
  });
}

/* ================= Zubehör für die Figuren (Koordinaten wie im Figurenfundus) ================= */
const BRILLE = `<g class="s2-brille-auf"><path d="M-62 -349 H62" stroke="#4a2c18" stroke-width="9" fill="none"/>
  <g fill="#8fe6d4" fill-opacity=".42" stroke="#e0b45a" stroke-width="7"><circle cx="-22" cy="-343" r="20"/><circle cx="22" cy="-343" r="20"/></g>
  <path d="M-4 -347 q4 -5 8 0" stroke="#e0b45a" stroke-width="5" fill="none"/><path d="M-33 -349 l10 -8 M11 -349 l10 -8" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/></g>`;
const SEIL = `<g class="s2-seile">${[-240, -204, -168].map((y, i) => `<g class="s2-seilschlinge" fill="none" stroke-linecap="round">
  <path d="M-76 ${y - 6 + i * 2} Q0 ${y + 24} 76 ${y - 2 - i * 3}" stroke="#6b4a24" stroke-width="16"/><path d="M-76 ${y - 6 + i * 2} Q0 ${y + 24} 76 ${y - 2 - i * 3}" stroke="#e0bc7c" stroke-width="11"/>
  <path d="M-76 ${y - 6 + i * 2} Q0 ${y + 24} 76 ${y - 2 - i * 3}" stroke="#8a6430" stroke-width="10" stroke-dasharray="3 12"/></g>`).join('')}</g>`;
const SACK = `<g class="s2-sack-kopf">
  <path d="M-76 -272 C-98 -330 -96 -444 -50 -470 L-66 -506 L-28 -484 L-4 -514 L18 -484 L60 -502 L48 -468 C98 -440 98 -330 76 -272 C40 -256 -40 -256 -76 -272 Z" fill="#bd9a62" stroke="#f6e2b4" stroke-width="3.5" stroke-linejoin="round"/>
  <path d="M-62 -430 q12 56 -4 120 M54 -440 q-10 44 6 96 M-20 -474 q10 24 2 48 M-44 -300 q8 14 4 26 M36 -310 q-8 16 -2 34" stroke="#8a6a3a" stroke-width="4" fill="none" stroke-linecap="round"/>
  <path d="M-77 -284 Q0 -262 77 -284" stroke="#6b4a2a" stroke-width="12" fill="none"/><path d="M6 -272 q-6 26 -20 40 M10 -272 q14 22 12 44" stroke="#6b4a2a" stroke-width="7" fill="none" stroke-linecap="round"/>
  <path d="M-22 -396 q0 -30 24 -30 q28 2 22 26 q-4 14 -22 20 v16 M2 -340 v2" fill="none" stroke="#4a2e18" stroke-width="9" stroke-linecap="round" stroke-dasharray="14 6"/></g>`;
const HELM = `<g class="s2-helm">
  <path d="M-63 -374 C-68 -312 -46 -290 -22 -282 M63 -374 C68 -312 46 -290 22 -282" stroke="#5a3a22" stroke-width="7" fill="none"/>
  <path d="M-66 -378 C-72 -466 72 -466 66 -378 Q0 -400 -66 -378 Z" fill="url(#s2-kupfer)" stroke="#ffe6c8" stroke-width="3"/>
  <path d="M-71 -376 Q0 -404 71 -376 L69 -394 Q0 -422 -69 -394 Z" fill="url(#s2-messing)" stroke="#6a4614" stroke-width="2"/>
  <g fill="#fbe6a8"><circle cx="-50" cy="-390" r="4"/><circle cx="-25" cy="-397" r="4"/><circle cx="0" cy="-400" r="4"/><circle cx="25" cy="-397" r="4"/><circle cx="50" cy="-390" r="4"/></g>
  <path d="M0 -440 l-13 -7 l26 -9 l-26 -9 l26 -9 l-13 -7 v-14" stroke="#e8e8f8" stroke-width="5" fill="none" stroke-linejoin="round"/>
  <circle cx="0" cy="-502" r="22" fill="url(#s2-rosa)" opacity=".7"/><circle class="s2-helmbirne" cx="0" cy="-502" r="12" fill="#ff5a6a" stroke="#fff" stroke-width="2.5"/>
  <path d="M-38 -432 L-66 -466" stroke="#e8e8f8" stroke-width="6"/><circle class="s2-helmbirne" cx="-69" cy="-470" r="10" fill="#7affa0" stroke="#fff" stroke-width="2.5"/>
  <rect x="24" y="-456" width="26" height="26" rx="6" transform="rotate(32 36 -443)" fill="url(#s2-messing)" stroke="#6a4614" stroke-width="2.5"/></g>`;
const RUSS = `<g class="s2-russ"><g fill="#241430" opacity=".5"><ellipse cx="-38" cy="-318" rx="17" ry="11"/><ellipse cx="42" cy="-326" rx="13" ry="14"/><ellipse cx="6" cy="-376" rx="20" ry="8"/><circle cx="28" cy="-296" r="6"/></g></g>`;
const SCHNURR = `<path class="s2-schnurr" d="M-14 -322 L-66 -334 M-14 -318 L-68 -316 M-14 -314 L-62 -298 M14 -322 L66 -334 M14 -318 L68 -316 M14 -314 L62 -298" stroke="#fff4ff" stroke-width="2.6" stroke-linecap="round" fill="none" opacity=".9"/>`;
const NASE = `<g class="s2-rattenkopfputz"><ellipse cx="0" cy="-325" rx="11" ry="8" fill="#f0708a" stroke="#fff0f4" stroke-width="2"/><path d="M-8 -306 h7 v13 h-7 Z M1 -306 h7 v13 h-7 Z" fill="#fffbe8" stroke="#6a4a3a" stroke-width="1.5"/></g>`;
const OHREN = `<g class="s2-nagerohren">${[-1, 1].map(s => `<circle cx="${s * 66}" cy="-420" r="36" fill="#a8877a" stroke="#f6d9c4" stroke-width="3"/><circle cx="${s * 66}" cy="-420" r="22" fill="#f0a8b8"/>`).join('')}</g>`;
const SCHWANZ = `<path class="s2-nagerschwanz" d="M20 -110 C120 -60 190 -96 166 -152 C150 -184 116 -162 134 -140" fill="none" stroke="#f0a0b0" stroke-width="15" stroke-linecap="round"/>`;

function bauZubehoer(ctx) {
  ['emil1', 'emil2'].forEach(id => {
    const f = ctx.el(id), leben = f.querySelector('.fig-leben'), kopf = f.querySelector('.fig-kopf');
    gruppe(leben, SEIL, kopf);
  });
  gruppe(ctx.el('emil1').querySelector('.fig-kopf'), SACK);
  const e2 = ctx.el('emil2'), kopf = e2.querySelector('.fig-kopf'), ruecken = e2.querySelector('.fig-ruecken');
  gruppe(ruecken, SCHWANZ);
  gruppe(kopf, OHREN, kopf.firstChild);
  gruppe(kopf, RUSS);
  gruppe(kopf, SCHNURR);
  gruppe(kopf, NASE);
  gruppe(kopf, HELM);
  // Im Kerker sitzt Emil ohne Rucksack
  e2.querySelectorAll('.fig-ruecken > rect, path[stroke="#35552f"], .fig-muetze').forEach(n => zeig(n, false));
  ctx.el('emil1').querySelectorAll('.fig-muetze').forEach(n => zeig(n, false));
  ['fiona2', 'felia2', 'viktor'].forEach(id => gruppe(ctx.el(id).querySelector('.fig-kopf'), BRILLE));
}

/** Beine ausblenden, damit die gezeichneten angewinkelten Beine übernehmen. */
function sitzen(ctx, id, ja) {
  const f = ctx.el(id), rumpf = f.querySelector('.fig-leben').children[1];
  Array.from(rumpf.children).slice(0, 6).forEach(n => zeig(n, !ja));
  f.classList.toggle('s2-sitzt', ja);
}
function brille(ctx, id, an, faellt) {
  const f = ctx.el(id), g = f.querySelector('.s2-brille-auf');
  zeig(g, an);
  g.classList.toggle('s2-faellt', !!faellt);
  f.querySelectorAll('.fig-kopfbrille').forEach(n => zeig(n, !an));
  if (id === 'viktor') f.querySelectorAll('.fig-kopf > circle[cy="-396"], .fig-kopf > circle[cy="-402"], .fig-kopf > rect[y="-400"]').forEach(n => zeig(n, !an));
}
function seile(ctx, id, anzahl) {
  ctx.el(id).querySelectorAll('.s2-seilschlinge').forEach((s, i) => { s.classList.remove('s2-faellt', 's2-weg'); zeig(s, i < anzahl); });
}
function pausenbrot(ctx) {
  const h = ctx.el('emil1').querySelector('.fig-arm--r .fig-halt');
  h.innerHTML = '<g transform="rotate(62)"><path d="M-30 6 L30 6 L0 -34 Z" fill="#e8b866" stroke="#fff0c8" stroke-width="3" stroke-linejoin="round"/><path d="M-24 2 L24 2" stroke="#8fd46a" stroke-width="7"/><path d="M-20 -5 L20 -5 L12 -11 L-12 -11 Z" fill="#f6c845"/></g>';
}

function setzeHebel(ctx, t) {
  ctx.z.hebel = t;
  const y = 664 + 192 * t, s = 1 + 0.3 * Math.sin(Math.PI * t);
  ctx.$('.s2-hebelstange').setAttribute('d', `M772 822 L772 ${y.toFixed(1)}`);
  ctx.$('.s2-hebelglanz').setAttribute('d', `M772 822 L772 ${y.toFixed(1)}`);
  ctx.$('.s2-hebelknauf').setAttribute('transform', `translate(772 ${y.toFixed(1)}) scale(${s.toFixed(3)})`);
}

/* ================= Standbilder ================= */
const setze = (ctx, id, x, y, s) => ctx.bewege(id, { x, y, s, rot: 0 }, 0);
const stimmung = (ctx, liste) => { for (const id in liste) ctx.mood(id, liste[id]); };
const arme = (ctx, id, l, r) => { ctx.arm(id, 'l', l); ctx.arm(id, 'r', r); };
function ruhe(n) { n.style.transition = 'none'; n.style.transform = ''; n.style.opacity = ''; n._pos = null; }

function stelleTor(ctx, p) {
  const felia = ctx.$('.s2-felia-halter');
  ctx.$('.s2-zwillinge').appendChild(felia);
  ctx.$('.s2-torbau').classList.toggle('s2-offen', p >= 1);
  const z = ctx.$('.s2-zwillinge');
  z.style.transition = 'none';
  z.style.opacity = p >= 1 ? 1 : 0;
  zeig(z, p >= 1);
  const sitz = p === 1;
  sitzen(ctx, 'emil1', sitz);
  zeig(ctx.$('.s2-schoss'), sitz);
  zeig(ctx.$('.s2-brotdose'), p >= 1);
  zeig(ctx.el('emil1').querySelector('.s2-sack-kopf'), false);
  seile(ctx, 'emil1', p === 2 ? 3 : 0);
  ctx.el('emil1').classList.remove('zittert');
  if (p === 0) {
    setze(ctx, 'emil1', 470, 928, 0.95);
    ctx.halt('emil1', 'r', 'karte'); arme(ctx, 'emil1', 16, 62);
    stimmung(ctx, { emil1: 'sorge' });
  } else if (p === 1) {
    setze(ctx, 'emil1', 790, 958, 0.95);
    pausenbrot(ctx); arme(ctx, 'emil1', 14, -62);
    stimmung(ctx, { emil1: 'lieb', fiona1: 'froh', felia1: 'schlau' });
  } else {
    setze(ctx, 'emil1', 790, 930, 0.95);
    ctx.halt('emil1', 'r', null); arme(ctx, 'emil1', 3, 3);
    stimmung(ctx, { emil1: 'froh', fiona1: 'froh', felia1: 'schlau' });
  }
  if (p <= 1) {
    setze(ctx, 'fiona1', 668, 832, 0.8); setze(ctx, 'felia1', 922, 832, 0.8);
    ctx.halt('felia1', 'r', 'seil'); arme(ctx, 'felia1', 6, 40);
    ctx.halt('fiona1', 'r', null); arme(ctx, 'fiona1', 46, 8);
  } else {
    setze(ctx, 'fiona1', 640, 934, 0.9); setze(ctx, 'felia1', 944, 934, 0.9);
    ctx.halt('felia1', 'r', null); arme(ctx, 'felia1', 34, 8);
    ctx.halt('fiona1', 'r', 'sack'); arme(ctx, 'fiona1', 46, 44);
  }
}

function stelleKerker(ctx, p) {
  const frei = p === 7;
  sitzen(ctx, 'emil2', !frei);
  zeig(ctx.$('.s2-knie'), !frei);
  const e2 = ctx.el('emil2');
  zeig(e2.querySelector('.s2-helm'), !frei);
  seile(ctx, 'emil2', frei ? 0 : 3);
  zeig(ctx.$('.s2-fussfessel'), !frei);
  e2.classList.remove('zittert');
  if (frei) { setze(ctx, 'emil2', 590, 930, 1.08); arme(ctx, 'emil2', 18, -48); }
  else { setze(ctx, 'emil2', 432, 920, 1); arme(ctx, 'emil2', 3, 3); }

  const amHebel = p >= 5;
  ['fiona2', 'felia2'].forEach(id => { const f = ctx.el(id); zeig(f.parentNode, !frei); f.parentNode.style.opacity = ''; brille(ctx, id, p >= 4 && !frei); });
  setze(ctx, 'fiona2', amHebel ? 652 : 612, 922, 0.9);
  setze(ctx, 'felia2', amHebel ? 886 : 890, 922, 0.9);
  arme(ctx, 'fiona2', 10, amHebel ? 62 : 30);
  arme(ctx, 'felia2', p === 4 ? 30 : amHebel ? 62 : 28, 8);

  ctx.$('.s2-besetzung').insertBefore(ctx.$('.s2-felia-halter2'), ctx.$('.s2-pult'));
  const vh = ctx.$('.s2-viktor-halter');
  zeig(vh, p >= 5 && !frei); vh.style.opacity = '';
  setze(ctx, 'viktor', 1196, 912, 0.94);
  brille(ctx, 'viktor', true);
  arme(ctx, 'viktor', 22, 22);
  ctx.$('.s2-tuer').classList.toggle('s2-tuer-auf', p >= 5 && !frei);

  setzeHebel(ctx, p >= 6 ? 1 : 0);
  ctx.$('.s2-hebel').classList.toggle('s2-scharf', p === 5);
  ctx.$('.s2-hebel').classList.remove('s2-nein');
  ctx.svg.classList.toggle('s2-gebrutzelt', p >= 6);
  ctx.svg.classList.toggle('s2-hatkarte', p >= 6);
  ctx.svg.classList.toggle('s2-getauscht', frei && ctx.z.getauscht);
  zeig(ctx.$('.s2-sack-boden'), true);
  zeig(ctx.$('.s2-seil-boden'), frei);
  zeig(ctx.$('.s2-traum'), frei && !ctx.z.getauscht);
  ctx.$('.s2-kaeseregen').textContent = '';

  stimmung(ctx, [
    null, null, null,
    { emil2: 'sorge', fiona2: 'froh', felia2: 'schlau' },
    { emil2: 'schreck', fiona2: 'froh', felia2: 'schlau' },
    { emil2: 'sorge', fiona2: 'froh', felia2: 'froh', viktor: 'schlau' },
    { emil2: 'staunen', fiona2: 'sorge', felia2: 'traurig', viktor: 'sorge' },
    { emil2: ctx.z.getauscht ? 'schreck' : 'lieb' }
  ][p]);
}

function stelle(ctx, p) {
  ctx.svg.classList.remove(...WURZELKLASSEN);
  ctx.z.zap = false;
  const tor = p < 3;
  const kerker = ctx.$('.s2-kerker'), besetzung = ctx.$('.s2-besetzung');
  ['.s2-tor', '.s2-torfiguren', '.s2-torvorn'].forEach(s => { const n = ctx.$(s); zeig(n, tor); ruhe(n); });
  zeig(kerker, !tor); ruhe(kerker); ruhe(besetzung);
  ctx.licht('normal');
  if (tor) stelleTor(ctx, p); else stelleKerker(ctx, p);
}

/* ================= Regiepult ================= */
function knoepfe(ctx) {
  const { phase: p, laeuft, getauscht } = ctx.z;
  const q = a => ctx.$(`button[data-aktion="${a}"]`);
  const w = q('weiter');
  w.hidden = !KNOPFTEXT[p]; w.textContent = KNOPFTEXT[p]; w.disabled = laeuft;
  const h = q('hebel'); h.hidden = p !== 5; h.disabled = laeuft;
  const t = q('tausch');
  t.hidden = p !== 7; t.disabled = laeuft;
  t.setAttribute('aria-pressed', String(getauscht));
  t.textContent = getauscht ? 'Zurücktauschen!' : 'Was, wenn es geklappt hätte?';
  const n = q('nochmal'); n.hidden = p < 6; n.disabled = laeuft;
  const l = q('labor'); l.hidden = p > 2; l.disabled = laeuft;
}
/** Neuer Schritt: Altes abbrechen, sauberes Standbild stellen, Knöpfe sperren. */
function beginne(ctx) {
  ctx.neu();
  stelle(ctx, ctx.z.phase);
  leben(ctx);
  ctx.z.laeuft = true;
  knoepfe(ctx);
}
function fertig(ctx, phase) {
  ctx.z.phase = phase;
  ctx.z.laeuft = false;
  knoepfe(ctx);
  ctx.status(STATUS[phase]);
}

/* ================= Ablauf am Tor ================= */
function laeuten(ctx) {
  ctx.ton('klingel');
  kurz(ctx, ctx.$('.s2-glocke'), 's2-laeutet', 1600);
  const k = ctx.$('.s2-klingelknopf');
  k.setAttribute('r', 7); ctx.later(180, () => k.setAttribute('r', 10));
}

async function klingeln(ctx) {
  beginne(ctx);
  const e = ctx.el('emil1');
  ctx.status('Emil klingelt …');
  ctx.halt(e, 'r', null); arme(ctx, e, 10, 10);
  ctx.mood(e, 'neutral');
  await ctx.geh(e, { x: 902, y: 928 }, 900);
  ctx.arm(e, 'r', 112);
  await ctx.wait(320);
  laeuten(ctx);
  ctx.fx.wort(930, 360, 'DING DONG!', { groesse: 42, ms: 1300 });
  await ctx.wait(700);
  ctx.arm(e, 'r', 8);
  await ctx.say(e, 'Hallo, ist da wer?', { ms: 1500 });
  ctx.say(e, 'Dann beginne ich mein Schnupperpraktikum eben mit einer Pause.', { ms: 2300 });
  await ctx.geh(e, { x: 790, y: 932 }, 800);
  await ctx.bewege(e, { y: 958 }, 300);
  sitzen(ctx, 'emil1', true);
  zeig(ctx.$('.s2-schoss'), true); zeig(ctx.$('.s2-brotdose'), true);
  pausenbrot(ctx); arme(ctx, e, 14, -62);
  ctx.mood(e, 'lieb');
  ctx.ton('plopp');
  await ctx.wait(1500);
  // Hinter ihm geht das Tor auf
  ctx.ton('knarren');
  ctx.$('.s2-torbau').classList.add('s2-offen');
  const z = ctx.$('.s2-zwillinge');
  zeig(z, true);
  void z.getBoundingClientRect();
  z.style.transition = 'opacity 1s'; z.style.opacity = 1;
  await ctx.wait(1100);
  fertig(ctx, 1);
  await ctx.say('fiona1', 'Felia, schau mal, da ist jemand! Nehmen wir ihn für unser Experiment?', { art: 'fluestern', ms: 2900 });
  await ctx.say('felia1', 'Er sieht brauchbar aus. Für die Wissenschaft!', { ms: 2300 });
  ctx.arm('fiona1', 'r', 150);
  await ctx.say('fiona1', 'Für die Wissenschaft!', { art: 'rufen', ms: 1800 });
  ctx.arm('fiona1', 'r', 8);
}

async function fesseln(ctx) {
  beginne(ctx);
  const e = ctx.el('emil1'), felia = ctx.el('felia1'), fiona = ctx.el('fiona1');
  const halter = ctx.$('.s2-felia-halter'), emilHalter = ctx.$('.s2-emil-halter'), buehne = ctx.$('.s2-torfiguren');
  ctx.status('Felia hat da nur eine kleine Bitte …');
  zeig(ctx.$('.s2-schoss'), false); sitzen(ctx, 'emil1', false);
  ctx.halt(e, 'r', null); arme(ctx, e, 8, 8); ctx.mood(e, 'staunen'); ctx.ton('quietsch');
  await ctx.bewege(e, { y: 930 }, 300);
  ctx.geh(fiona, { x: 640, y: 934, s: 0.9 }, 800);
  await ctx.geh(felia, { x: 920, y: 934, s: 0.9 }, 800);
  ctx.say(felia, 'Würdest du das kurz halten?', { ms: 1700 });
  await ctx.wait(900);
  ctx.halt(felia, 'r', null); ctx.halt(e, 'r', 'seil'); ctx.arm(e, 'r', 40); ctx.mood(e, 'froh');
  await ctx.say(e, 'Aber klar doch, die Damen!', { ms: 1600 });
  ctx.halt(e, 'r', null); arme(ctx, e, 3, 3);

  // Felia läuft dreimal um Emil herum
  const schlingen = e.querySelectorAll('.s2-seilschlinge');
  let vorne = null, runde = -1;
  felia.classList.add('geht');
  await tween(ctx, 2600, t => {
    const w = t * Math.PI * 6;
    const front = Math.sin(w) >= -0.001;
    if (front !== vorne) { vorne = front; buehne.insertBefore(halter, front ? emilHalter.nextSibling : emilHalter); }
    ctx.bewege(felia, { x: 790 + 136 * Math.cos(w), y: 926 + 30 * Math.sin(w), s: 0.87 + 0.05 * Math.sin(w) }, 0);
    ctx.flip(felia, Math.sin(w) > 0);
    const r = Math.min(2, Math.floor(t * 3));
    if (r !== runde && t > 0.12 + runde * 0.33) {
      runde = r;
      zeig(schlingen[r], true); schlingen[r].classList.add('s2-faellt');
      ctx.ton('whoosh');
      ctx.mood(e, r === 1 ? 'staunen' : 'neutral');
    }
  });
  schlingen.forEach(s => zeig(s, true));
  felia.classList.remove('geht'); ctx.flip(felia, false);
  ctx.mood(e, 'froh');
  await ctx.bewege(felia, { x: 944, y: 934, s: 0.9 }, 250);
  ctx.halt(fiona, 'r', 'sack'); ctx.arm(fiona, 'r', 44);
  fertig(ctx, 2);
  await ctx.say(e, 'Ich hoffe, das wird positiv in meinem Arbeitszeugnis vermerkt …', { ms: 2800 });
  await ctx.say(fiona, 'Sieh nur, wie viel er redet. Das wird lustig!', { ms: 2400 });
}

async function sackDrueber(ctx) {
  beginne(ctx);
  const e = ctx.el('emil1'), felia = ctx.el('felia1'), fiona = ctx.el('fiona1');
  const sack = e.querySelector('.s2-sack-kopf');
  ctx.status('Spielen wir etwa …?');
  ctx.halt(fiona, 'r', null); ctx.arm(fiona, 'r', 130);
  ctx.ton('whoosh');
  zeig(sack, true); sack.classList.add('s2-faellt');
  await ctx.wait(500);
  ctx.ton('plopp');
  ctx.arm(fiona, 'r', 8);
  ctx.say(felia, 'So, erledigt.', { ms: 1200 });
  await ctx.wait(1300);
  await ctx.say(e, 'Ah, jetzt verstehe ich: Wir spielen eine Runde blinde Kuh!', { ms: 2600 });
  ctx.say(felia, 'Genau, „Blinde Kuh“. Komm mit, wir zeigen dir den Weg!', { ms: 2400 });
  await ctx.wait(1500);
  ctx.arm(fiona, 'r', 80); ctx.arm(felia, 'l', 80);
  e.classList.add('zittert');
  ctx.geh(fiona, { x: 40 }, 1500);
  ctx.geh(felia, { x: 380 }, 1500);
  await ctx.geh(e, { x: 200 }, 1500);
  ctx.hush();
  await verwandlung(ctx);
}

/** Die Kerkerkulisse senkt sich vom Schnürboden herab. */
async function verwandlung(ctx) {
  ctx.status('Umbau! Der Kerker senkt sich herab …');
  const kerker = ctx.$('.s2-kerker'), besetzung = ctx.$('.s2-besetzung');
  stelleKerker(ctx, 3);
  ctx.svg.classList.remove('s2-gebrutzelt', 's2-hatkarte');
  ctx.bewege(kerker, { y: -1050 }, 0);
  ctx.bewege(besetzung, { y: 420 }, 0);
  besetzung.style.opacity = 0;
  zeig(kerker, true);
  void kerker.getBoundingClientRect();
  await ctx.wait(60);
  ctx.ton('knarren');
  ctx.bewege('.s2-torfiguren', { y: 90 }, 1500);
  ctx.bewege('.s2-torvorn', { y: 220 }, 1500);
  await ctx.bewege(kerker, { y: 0 }, 1700, 'cubic-bezier(.45,.05,.35,1.06)');
  ctx.ton('boom'); ctx.fx.beben(9, 380);
  ctx.fx.rauch(480, 970, { n: 9, farbe: '#8d88b4', r: 70 });
  ctx.fx.rauch(1120, 970, { n: 9, farbe: '#8d88b4', r: 70 });
  ['.s2-tor', '.s2-torfiguren', '.s2-torvorn'].forEach(s => zeig(ctx.$(s), false));
  besetzung.style.opacity = 1;
  await ctx.bewege(besetzung, { y: 0 }, 750, 'cubic-bezier(.2,.8,.3,1.15)');
  fertig(ctx, 3);
  await ctx.say('emil2', 'Ich bin mir nicht mehr sicher, ob ich das Spiel gut finde.', { ms: 2600 });
  await ctx.say('fiona2', 'Keine Sorge, es wird bestimmt richtig witzig.', { ms: 2200 });
  ctx.mood('felia2', 'boese');
  await ctx.say('felia2', 'Die Frage ist nur, für wen.', { ms: 2000 });
  ctx.mood('felia2', 'schlau');
}

async function insLabor(ctx) {
  beginne(ctx);
  await verwandlung(ctx);
}

/* ================= Ablauf im Kerker ================= */
async function brillenAuf(ctx) {
  beginne(ctx);
  ctx.status('Arbeitsschutz wird hier großgeschrieben.');
  ctx.arm('felia2', 'l', 110);
  ctx.say('felia2', 'Das sieht gut aus. Bist du bereit, Fiona?', { ms: 2200 });
  await ctx.wait(500);
  brille(ctx, 'felia2', true, true); ctx.ton('plopp');
  await ctx.wait(350);
  ctx.arm('felia2', 'l', 28);
  await ctx.wait(1300);
  ctx.arm('fiona2', 'r', 130);
  brille(ctx, 'fiona2', true, true); ctx.ton('plopp');
  ctx.say('fiona2', 'Aber sowas von, Felia.', { ms: 1700 });
  await ctx.wait(500);
  ctx.arm('fiona2', 'r', 30);
  fertig(ctx, 4);
  await ctx.wait(1300);
  ctx.mood('emil2', 'schreck');
  await ctx.say('emil2', 'Moment, ihr wollt mein Gehirn mit dem dieser Ratte tauschen?', { art: 'rufen', ms: 2600 });
  quiek(ctx, false);
  await ctx.say('fiona2', 'Nur zum Test. Wenn es klappt, tauschen wir auch wieder zurück.', { ms: 2700 });
  await ctx.say('emil2', 'Und wenn nicht?', { ms: 1400 });
  await ctx.say('felia2', 'Dann bleibst du für immer gefangen im Körper eines Nagetiers.', { ms: 2800 });
}

async function hebelGreifen(ctx) {
  beginne(ctx);
  const v = ctx.el('viktor'), vh = ctx.$('.s2-viktor-halter');
  ctx.status('Felia greift nach dem Hebel …');
  ctx.geh('felia2', { x: 866 }, 500);
  ctx.arm('felia2', 'l', 66);
  ctx.ton('trommel');
  await ctx.wait(900);
  // Viktor platzt herein
  ctx.$('.s2-tuer').classList.add('s2-tuer-auf');
  ctx.ton('boom'); ctx.fx.beben(14, 480);
  ctx.fx.wort(1170, 330, 'RUMMS!', { groesse: 54, ms: 1200 });
  ctx.fx.rauch(1204, 880, { n: 12, farbe: '#b8a890', r: 56 });
  zeig(vh, true); brille(ctx, 'viktor', false);
  ctx.bewege(v, { x: 1228, y: 850, s: 0.74 }, 0);
  stimmung(ctx, { viktor: 'wut', fiona2: 'schreck', felia2: 'schreck', emil2: 'staunen' });
  ctx.arm('felia2', 'l', 18); ctx.arm(v, 'l', 140); ctx.arm(v, 'r', 140);
  await ctx.wait(40);
  await ctx.geh(v, { x: 1196, y: 912, s: 0.94 }, 600);
  ctx.say(v, 'Ja, Sapperlot! Was macht ihr da mit meinem Hirntauschinator?', { art: 'rufen', ms: 2500 });
  await ctx.wait(2500);
  ctx.arm(v, 'l', 22); ctx.arm(v, 'r', 22);
  ctx.mood('fiona2', 'sorge');
  await ctx.say('fiona2', 'Äh, … nichts.', { ms: 1300 });
  ctx.mood('felia2', 'lieb');
  await ctx.say('felia2', 'Wir testen ihn nur etwas. Für die Wissenschaft!', { ms: 2200 });
  ctx.mood(v, 'neutral');
  await ctx.say(v, 'Na schön … dann wollen wir mal.', { ms: 1800 });
  brille(ctx, 'viktor', true, true); ctx.ton('plopp'); ctx.mood(v, 'schlau');
  await ctx.wait(450);
  // Alle drei
  stimmung(ctx, { fiona2: 'froh', felia2: 'froh', viktor: 'froh', emil2: 'sorge' });
  ctx.arm('fiona2', 'r', 150); ctx.arm('felia2', 'l', 150); ctx.arm(v, 'l', 155);
  ctx.ton('fanfare');
  ctx.say(v, 'Für die Wissenschaft!', { art: 'rufen', wer: 'Felia, Fiona & Viktor', ms: 2200 });
  ctx.geh('fiona2', { x: 652 }, 400); ctx.geh('felia2', { x: 886 }, 400);
  fertig(ctx, 5);
  ctx.$('.s2-hebel').classList.add('s2-scharf');
  await ctx.wait(2200);
  arme(ctx, 'fiona2', 10, 62); arme(ctx, 'felia2', 62, 8); ctx.arm(v, 'l', 22);
  await ctx.say('emil2', 'Könnt ihr mich bitte losbinden? Meine Nase juckt!', { ms: 2600 });
}

/** Funken, Blitze, Beben – läuft, bis die zurückgegebene Funktion aufgerufen wird. */
function zappen(ctx) {
  ctx.svg.classList.add('s2-zapp');
  ctx.z.zap = true;
  ctx.el('emil2').classList.add('zittert');
  stimmung(ctx, { emil2: 'schreck', fiona2: 'froh', felia2: 'boese', viktor: 'froh' });
  const orte = [[640, 258], [904, 258], [432, 506], [1026, 616], [772, 200]];
  const farben = ['#e8f6ff', '#7ac8ff', '#ffe27a', '#ff8ad0', '#9df0c8'];
  const funke = () => {
    const [x, y] = ctx.zufall(orte);
    ctx.fx.funken(x, y, { n: 13, farbe: ctx.zufall(farben), kraft: 400 });
  };
  const knall = () => { ctx.ton('zap'); ctx.fx.beben(9, 520); };
  ctx.ton('zap'); ctx.fx.blitz('#cfe4ff'); ctx.fx.beben(16, 800);
  orte.forEach(([x, y]) => ctx.fx.funken(x, y, { n: 12, farbe: ctx.zufall(farben), kraft: 460 }));
  ctx.fx.wort(545, 132, 'BRRRZZZT!', { farbe: '#c8ecff', schrift: '#1a1450', groesse: 50, ms: 2600 });
  const a = ctx.every(150, funke), b = ctx.every(750, knall);
  return () => {
    clearInterval(a); clearInterval(b);
    ctx.z.zap = false;
    ctx.svg.classList.remove('s2-zapp');
    ctx.el('emil2').classList.remove('zittert');
  };
}
function qualm(ctx) {
  ctx.ton('dampf');
  ctx.fx.rauch(432, 500, { n: 12, farbe: '#6a6480', r: 40, dauer: 1800 });
  ctx.fx.rauch(1030, 610, { n: 7, farbe: '#6a6480', r: 26, dauer: 1600 });
  ctx.fx.rauch(772, 200, { n: 10, farbe: '#8a9ab0', r: 54, dauer: 2000 });
}

async function brutzeln(ctx) {
  if (ctx.z.laeuft || ctx.z.phase !== 5) return;
  const start = ctx.z.hebel;
  beginne(ctx);
  setzeHebel(ctx, start);
  ctx.$('.s2-hebel').classList.remove('s2-scharf');
  ctx.status('Es brutzelt und blitzt!');
  ctx.arm('fiona2', 'r', 84); ctx.arm('felia2', 'l', 84);
  ctx.mood('emil2', 'schreck');
  ctx.ton('knarren');
  await tween(ctx, 420 * (1 - start), t => setzeHebel(ctx, start + (1 - start) * weich(t)));
  ctx.ton('klick'); ctx.arm('fiona2', 'r', 40); ctx.arm('felia2', 'l', 40);
  const aus = zappen(ctx);
  await ctx.wait(1300);
  ctx.say('emil2', 'Uiuiuiuiui!', { art: 'rufen', ms: 1300 });
  await ctx.wait(1900);
  aus();
  ctx.ton('boom');
  stelle(ctx, 6);
  qualm(ctx);
  ctx.mood('emil2', 'ko');
  await ctx.wait(900);
  ctx.mood('emil2', 'staunen');
  fertig(ctx, 6);
  await ctx.say('felia2', 'Und, hat es funktioniert?', { ms: 1700 });
  await ctx.say('emil2', 'Ich weiß nicht, was sollte sich denn geändert haben?', { ms: 2500 });
  await ctx.say('fiona2', 'Och nein, er kann noch ganz normal sprechen.', { ms: 2300 });
  await ctx.say('felia2', 'Das heißt, der Hirntauschinator hat nicht funktioniert.', { ms: 2500 });
  ctx.arm('viktor', 'r', 130);
  await ctx.say('viktor', 'Seltsam. Vielleicht ist irgendwo eine Lötstelle nicht richtig gesetzt.', { ms: 2900 });
  ctx.arm('viktor', 'r', 22);
}

function kaesestueck(halter) {
  const g = svgNeu(halter, 'g', {});
  g.innerHTML = '<path d="M-28 13 L28 13 L28 -15 L-28 4 Z" fill="#f6c845" stroke="#fff0b0" stroke-width="3" stroke-linejoin="round"/><circle cx="12" cy="2" r="5" fill="#d9a521"/><circle cx="-8" cy="7" r="3" fill="#d9a521"/><circle cx="21" cy="-8" r="2.5" fill="#d9a521"/>';
  return g;
}
function kaeseregen(ctx, n = 26) {
  const halter = ctx.$('.s2-kaeseregen');
  halter.textContent = '';
  const teile = Array.from({ length: n }, (_, i) => ({
    el: kaesestueck(halter), x: 330 + ((i * 367) % 940), y: -50 - Math.random() * 620, v: 160 + Math.random() * 120,
    r: Math.random() * 360, vr: (Math.random() - 0.5) * 260, s: 0.6 + Math.random() * 0.65, ziel: 925 + Math.random() * 50, liegt: false
  }));
  const male = p => p.el.setAttribute('transform', `translate(${p.x} ${p.y.toFixed(1)}) rotate(${p.r.toFixed(1)}) scale(${p.s.toFixed(2)})`);
  teile.forEach(male);
  const stopp = ctx.loop(dt => {
    teile.forEach(p => {
      if (p.liegt) return;
      p.v += 420 * dt; p.y += p.v * dt; p.r += p.vr * dt;
      if (p.y >= p.ziel) { p.y = p.ziel; p.r = (Math.random() - 0.5) * 30; p.liegt = true; }
      male(p);
    });
    if (teile.every(p => p.liegt)) stopp();
  });
}

async function losbinden(ctx) {
  beginne(ctx);
  const e = ctx.el('emil2'), v = ctx.el('viktor');
  ctx.status('Feierabend im Labor …');
  await ctx.say(v, 'Ihr hattet euren Spaß, Kinder. Bindet ihn los, es ist bald Abendessenszeit.', { ms: 2900 });
  ctx.say('felia2', 'Na gut …', { wer: 'Felia & Fiona', ms: 1500 });
  stimmung(ctx, { fiona2: 'traurig', felia2: 'traurig' });
  await ctx.wait(700);
  ctx.$('.s2-hebel').classList.remove('s2-scharf');
  const schlingen = e.querySelectorAll('.s2-seilschlinge');
  for (let i = 0; i < schlingen.length; i++) {
    schlingen[i].classList.add('s2-weg'); ctx.ton('whoosh');
    await ctx.wait(260);
  }
  zeig(ctx.$('.s2-seil-boden'), true); zeig(ctx.$('.s2-fussfessel'), false);
  zeig(e.querySelector('.s2-helm'), false); ctx.ton('plopp');
  brille(ctx, 'fiona2', false); brille(ctx, 'felia2', false);
  await ctx.wait(400);
  // Alle drei verschwinden durch die Tür (hinter dem Käfig vorbei)
  ctx.$('.s2-besetzung').insertBefore(ctx.$('.s2-felia-halter2'), ctx.$('.s2-tisch'));
  ['fiona2', 'felia2', 'viktor'].forEach(id => {
    const h = ctx.el(id).parentNode;
    h.style.transition = 'opacity .5s ease-in 1.1s'; h.style.opacity = 0;
    ctx.geh(id, { x: 1220, y: 850, s: 0.62 }, 1600);
  });
  await ctx.wait(1750);
  ['fiona2', 'felia2', 'viktor'].forEach(id => zeig(ctx.el(id).parentNode, false));
  ctx.$('.s2-tuer').classList.remove('s2-tuer-auf'); ctx.ton('knarren');
  // Emil steht auf
  zeig(ctx.$('.s2-knie'), false); sitzen(ctx, 'emil2', false);
  ctx.mood(e, 'neutral');
  await ctx.geh(e, { x: 590, y: 930, s: 1.08 }, 800);
  await ctx.say(e, 'Das war ja mal ein toller Einstand. Am besten suche ich die Küche.', { ms: 2800 });
  ctx.arm(e, 'r', -48); ctx.mood(e, 'lieb'); ctx.ton('mhm');
  await ctx.say(e, 'Außerdem habe ich auf einmal ein furchtbares Verlangen nach …', { ms: 2900 });
  kaeseMoment(ctx);
  fertig(ctx, 7);
  await ctx.say(e, 'KÄSE!', { art: 'rufen', ms: 2200 });
  quiek(ctx, true);
}
function kaeseMoment(ctx) {
  zeig(ctx.$('.s2-traum'), true);
  ctx.mood('emil2', 'froh'); ctx.arm('emil2', 'l', 140);
  ctx.ton('fanfare'); ctx.fx.blitz('#ffe27a');
  ctx.fx.wort(960, 190, 'KÄSE!', { groesse: 92, ms: 1900 });
  kaeseregen(ctx);
  ctx.every(700, () => ctx.arm('emil2', 'r', ctx.el('emil2').dataset.armR === '-48' ? -68 : -48));
}

async function tauschen(ctx) {
  if (ctx.z.laeuft || ctx.z.phase !== 7) return;
  const wird = !ctx.z.getauscht;
  beginne(ctx);
  zeig(ctx.$('.s2-traum'), false);
  ctx.status(wird ? 'Ein Wackelkontakt! Und dann …' : 'Schnell zurück damit!');
  ctx.ton('zap'); ctx.fx.blitz('#e0c8ff'); ctx.fx.beben(10, 700);
  ctx.svg.classList.add('s2-funkt');
  ctx.el('emil2').classList.add('zittert');
  for (let i = 0; i < 6; i++) {
    ctx.fx.funken(590, 560, { n: 12, farbe: i % 2 ? '#ff8ad0' : '#7ac8ff', kraft: 360 });
    ctx.fx.funken(1030, 640, { n: 12, farbe: i % 2 ? '#7ac8ff' : '#ff8ad0', kraft: 300 });
    await ctx.wait(150);
  }
  ctx.z.getauscht = wird;
  stelle(ctx, 7);
  zeig(ctx.$('.s2-traum'), false);
  ctx.fx.rauch(590, 520, { n: 10, farbe: '#c8b8e0', r: 56 });
  ctx.fx.rauch(1040, 650, { n: 8, farbe: '#c8b8e0', r: 40 });
  ctx.ton('plopp');
  fertig(ctx, 7);
  const ratte = ctx.$('.s2-ratte');
  if (wird) {
    ctx.status('Die Ratte spricht – und Emil quiekt. Es hat funktioniert!');
    arme(ctx, 'emil2', -42, -42);
    hoppeln(ctx);
    await ctx.say(ratte, 'Ich wollte doch nur ein Schnupperpraktikum im Bereich Hauswirtschaft und Verwaltung machen!', { wer: 'Ratte', ms: 3600 });
    ctx.ton('quietsch'); ctx.mood('emil2', 'froh');
    await ctx.say('emil2', 'Quiiiek! Quiek, quiek!', { art: 'rufen', wer: 'Emil (?)', ms: 2200 });
    ctx.mood('emil2', 'schlau');
    await ctx.say(ratte, 'He! Nimm sofort meine Pfote aus meiner Nase!', { wer: 'Ratte', ms: 2600 });
  } else {
    ctx.status('Alles wieder an seinem Platz. Fast.');
    await ctx.say('emil2', 'Puh. Ich glaube, mir geht es gut. Hat jemand Käse?', { ms: 2600 });
    quiek(ctx, true);
  }
}
function hoppeln(ctx) {
  const e = ctx.el('emil2');
  let n = 0;
  ctx.every(900, () => {
    if (!ctx.z.getauscht) return;
    n++;
    ctx.bewege(e, { y: n % 2 ? 894 : 930 }, 220);
    ctx.later(240, () => ctx.bewege(e, { y: 930 }, 220));
  });
}
async function nochmal(ctx) {
  if (ctx.z.laeuft || ctx.z.phase < 6) return;
  ctx.z.getauscht = false;
  ctx.z.phase = 5;
  brutzeln(ctx);
}

function quiek(ctx, sprechen = true) {
  const r = ctx.$('.s2-ratte');
  ctx.ton('quietsch');
  kurz(ctx, r, 's2-huepft', 500);
  if (sprechen) ctx.say(r, 'Quiek!', { wer: 'Ratte', ms: 1200 });
}

/* ================= Ständiges Leben ================= */
function zickzack(punkte, wackeln) {
  let d = `M${punkte[0][0]} ${punkte[0][1]}`;
  for (let i = 1; i < punkte.length; i++) {
    const [x0, y0] = punkte[i - 1], [x1, y1] = punkte[i];
    for (let k = 1; k <= 5; k++) {
      const t = k / 5, w = k === 5 ? 0 : wackeln;
      d += ` L${(x0 + (x1 - x0) * t + (Math.random() - 0.5) * w).toFixed(0)} ${(y0 + (y1 - y0) * t + (Math.random() - 0.5) * w).toFixed(0)}`;
    }
  }
  return d;
}

function leben(ctx) {
  const rohre = ['a', 'b'].map(s => ({
    pfad: ctx.$(`.s2-schlauch--${s} .s2-rohr-glas`),
    kugeln: Array.from(ctx.$('.s2-impulse--' + s).children),
    lage: 0, laenge: 0
  }));
  const welle = ctx.$('.s2-welle'), boegen = ctx.$$('.s2-bogen');
  let takt = 0;
  const bild = (dt, t) => {
    if (ctx.z.phase < 3 && ctx.$('.s2-kerker').style.display === 'none') return;
    const zap = ctx.z.zap, nach = ctx.svg.classList.contains('s2-gebrutzelt') && !ctx.z.getauscht;
    rohre.forEach((rohr, i) => {
      if (!rohr.laenge) rohr.laenge = rohr.pfad.getTotalLength();
      rohr.lage = (rohr.lage + dt * (zap ? 1.5 : 0.22)) % 1;
      const anzahl = zap ? 6 : ctx.z.phase === 7 && !ctx.z.getauscht ? 0 : 2;
      rohr.kugeln.forEach((k, n) => {
        if (n >= anzahl) return k.setAttribute('opacity', 0);
        let u = (rohr.lage + n / anzahl) % 1;
        // Rohr a beginnt bei Emil, Rohr b an der Maschine: beide fließen zur Maschine – beim Brutzeln wild durcheinander
        const zurMaschine = zap ? n % 2 === 0 : !(nach || ctx.z.getauscht);
        if ((i === 0) !== zurMaschine) u = 1 - u;
        const pt = rohr.pfad.getPointAtLength(u * rohr.laenge);
        const rosa = zap ? n % 2 === 1 : (i === 1) !== (nach || ctx.z.getauscht);
        k.setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)}) scale(${(0.9 + 0.14 * Math.sin(t * 9 + n * 2)).toFixed(2)})`);
        k.setAttribute('opacity', Math.min(1, Math.min(u, 1 - u) * 9).toFixed(2));
        if (k.dataset.rosa !== String(rosa)) {
          k.dataset.rosa = String(rosa);
          k.firstElementChild.setAttribute('fill', `url(#s2-${rosa ? 'rosa' : 'blau'})`);
          k.children[1].setAttribute('fill', rosa ? '#ffe6f4' : '#eaf6ff');
          k.children[1].setAttribute('stroke', rosa ? '#a82a6a' : '#2a5aa8');
          k.children[2].setAttribute('stroke', rosa ? '#a82a6a' : '#2a5aa8');
        }
      });
    });
    let d = 'M704 478';
    for (let x = 708; x <= 840; x += 4) {
      const huelle = Math.sin(((x - 704) / 136) * Math.PI);
      const y = zap ? (Math.random() - 0.5) * 62 * huelle : (Math.sin(x * 0.13 - t * 6) * 7 + (Math.abs(((x + t * 60) % 90) - 45) < 5 ? -17 : 0)) * huelle;
      d += ` L${x} ${(478 + y).toFixed(1)}`;
    }
    welle.setAttribute('d', d);
    takt += dt;
    if (takt > 0.09) {
      takt = 0;
      const w = zap ? 34 : 18;
      boegen[0].setAttribute('d', zickzack([[640, 258], [712, 232]], w));
      boegen[1].setAttribute('d', zickzack([[904, 258], [832, 232]], w));
      boegen[2].setAttribute('d', zickzack([[640, 258], [700, 120], [772, 134], [846, 116], [904, 258]], zap ? w : 0));
      zeig(boegen[2], zap);
    }
  };
  bild(0.016, 0);
  ctx.loop(bild);

  ctx.every(4300, () => {
    if (ctx.z.phase < 3) {
      const wahl = Math.random();
      if (wahl < 0.35) kurz(ctx, ctx.$('.s2-eule'), 's2-wackelt', 1200);
      else if (wahl < 0.55) spuk(ctx, false);
      if (ctx.z.phase === 0 && !ctx.z.laeuft) {
        // Emil dreht ratlos seine Karte
        ctx.arm('emil1', 'r', 128);
        ctx.later(750, () => { if (ctx.z.phase === 0 && !ctx.z.laeuft) ctx.arm('emil1', 'r', 62); });
      }
    } else {
      if (Math.random() < 0.5) kurz(ctx, ctx.$('.s2-ratte'), 's2-huepft', 500);
      if (ctx.z.phase >= 4 && ctx.z.phase < 7 && !ctx.z.zap) kurz(ctx, ctx.svg, 's2-funkt', 260);
    }
  });
}

function spuk(ctx, spricht) {
  const s = ctx.$('.s2-spuk');
  s.classList.add('s2-da');
  if (spricht) {
    ctx.ton('kichern');
    ctx.say('spuk', 'Herzlich willkommen in der Villa Falkenstein! Mal sehen, was uns heute erwartet.', { art: 'geist', ms: 3200 });
  }
  ctx.later(spricht ? 3400 : 1900, () => s.classList.remove('s2-da'));
}

/* ================= Klicks ================= */
function verdrahten(ctx) {
  const frei = () => !ctx.z.laeuft;
  ctx.klick('weiter', () => {
    if (!frei()) return;
    const schritt = [klingeln, fesseln, sackDrueber, brillenAuf, hebelGreifen, null, losbinden, null][ctx.z.phase];
    if (schritt) schritt(ctx);
  });
  ctx.klick('hebel', () => brutzeln(ctx));
  ctx.klick('tausch', () => tauschen(ctx));
  ctx.klick('nochmal', () => nochmal(ctx));
  ctx.klick('labor', () => { if (frei() && ctx.z.phase < 3) insLabor(ctx); });

  // Entdeckungen am Tor
  ctx.klick('klingel', () => {
    if (ctx.z.phase === 0 && frei()) klingeln(ctx);
    else { laeuten(ctx); ctx.fx.wort(950, 360, 'DING!', { groesse: 36, ms: 900 }); }
  });
  ctx.klick('mond', (ev, n) => { ctx.ton('kling'); n.classList.toggle('s2-wach'); ctx.fx.steigen(1150, 270, { n: 7, farbe: '#fff2b0', zeichen: '✦', breite: 90, r: 11 }); });
  ctx.klick('eule', (ev, n) => { ctx.ton('plopp'); kurz(ctx, n, 's2-wackelt', 1200); ctx.say(n, 'Schu-huu! Schon wieder ein Praktikant …', { wer: 'Eule', ms: 2200 }); });
  ctx.klick('rabe', (ev, n) => { ctx.ton('knarren'); ctx.say(n, 'Kraah! Kehr um!', { wer: 'Rabe', ms: 1800 }); });
  ctx.klick('drusilla', () => spuk(ctx, true));
  ctx.klick('busch', (ev, n) => { ctx.ton('kichern'); ctx.fx.steigen(1188, 884, { n: 8, farbe: '#7fb08a', zeichen: '❧', breite: 60, r: 10 }); ctx.say(n, 'Raschel … kicher.', { wer: 'Busch', art: 'fluestern', ms: 1800 }); });
  ctx.klick('kuerbis', () => { ctx.ton('plopp'); ctx.fx.funken(1070, 900, { n: 18, farbe: '#ffb347', kraft: 340 }); });
  ctx.klick('netz', () => { ctx.ton('klick'); ctx.say('emil1', 'Weit und breit kein Handyempfang!', { ms: 2000 }); });
  ctx.klick('brotdose', (ev, n) => { ctx.ton('plopp'); ctx.say(n, 'Pausenbrot. Mit … Käse.', { wer: 'Brotdose', art: 'fluestern', ms: 1800 }); });

  // Entdeckungen im Kerker
  ctx.klick('ratte', () => {
    if (!ctx.z.getauscht) return quiek(ctx, true);
    kurz(ctx, ctx.$('.s2-ratte'), 's2-huepft', 500);
    ctx.say(ctx.$('.s2-ratte'), ctx.zufall(['Ich bin Emil! Hört mich jemand?', 'Wo ist mein Arbeitszeugnis?', 'Meine Nase juckt. Jetzt erst recht!']), { wer: 'Ratte', ms: 2200 });
  });
  ctx.klick('emil', () => {
    if (ctx.z.getauscht) { ctx.ton('quietsch'); ctx.say('emil2', 'Quiek?', { wer: 'Emil (?)', ms: 1200 }); return; }
    ctx.say('emil2', ctx.z.phase === 7 ? 'Gibt es hier wirklich nirgends Käse?' : ctx.zufall(['Meine Nase juckt!', 'Ich wollte doch nur ein Schnupperpraktikum …', 'Zählt das als Überstunden?']), { ms: 2200 });
  });
  ctx.klick('hirnglas', (ev, n) => { ctx.ton('tropfen'); kurz(ctx, n, 's2-wackelt', 800); ctx.say(n, 'Blubb. Ich war auch mal Praktikant.', { wer: 'Gehirn im Glas', art: 'denken', ms: 2400 }); });
  ctx.klick('augenglas', (ev, n) => { ctx.ton('tropfen'); ctx.say(n, 'Wir haben alles gesehen.', { wer: 'Einweckglas', art: 'fluestern', ms: 1900 }); });
  ctx.klick('kaese', () => { ctx.ton('plopp'); ctx.fx.steigen(535, 330, { n: 6, farbe: '#ffd84a', zeichen: '♥', breite: 30, r: 10 }); quiek(ctx, true); });
  ctx.klick('kuppel', (ev, n) => { ctx.ton('zap'); kurz(ctx, n, 's2-wackelt', 1100); ctx.fx.funken(772, 190, { n: 14, farbe: '#9df0c8', kraft: 300 }); });
  ctx.klick('zeiger', () => { ctx.ton('klick'); ctx.$$('.s2-nadel').forEach(n => kurz(ctx, n, 's2-ausschlag', 900)); });
  ctx.klick('spinne', (ev, n) => { ctx.ton('whoosh'); n.classList.toggle('s2-unten'); });
  ctx.klick('maus', (ev, n) => { ctx.ton('quietsch'); ctx.say(n, 'Fiep! Ich stehe für Versuche nicht zur Verfügung.', { wer: 'Maus', ms: 2400 }); });

  // Der Hebel: ziehen oder antippen
  const hebel = ctx.$('.s2-hebel');
  let zug = null, gezogen = false;
  hebel.addEventListener('pointerdown', ev => {
    gezogen = false;
    if (ctx.z.phase !== 5 || ctx.z.laeuft) return;
    zug = { y: ctx.zeiger(ev).y };
    try { hebel.setPointerCapture(ev.pointerId); } catch (f) { /* egal */ }
    ev.preventDefault();
  });
  hebel.addEventListener('touchmove', ev => { if (zug) ev.preventDefault(); }, { passive: false });
  hebel.addEventListener('pointermove', ev => {
    if (!zug) return;
    const weg = ctx.zeiger(ev).y - zug.y;
    if (Math.abs(weg) > 10) gezogen = true;
    setzeHebel(ctx, klemm(weg / 210, 0, 1));
    if (ctx.z.hebel > 0.9) { zug = null; brutzeln(ctx); }
  });
  const los = () => {
    if (!zug) return;
    zug = null;
    if (ctx.z.hebel > 0.5) brutzeln(ctx);
    else if (gezogen) { const t0 = ctx.z.hebel; ctx.ton('knarren'); tween(ctx, 220, t => setzeHebel(ctx, t0 * (1 - t))); ctx.status('Fester! Ganz nach unten damit.'); }
  };
  // Das „click“ direkt nach einem Zug soll nicht noch einmal zählen, spätere Tastendrücke schon
  const ende = () => { los(); ctx.later(60, () => (gezogen = false)); };
  hebel.addEventListener('pointerup', ende);
  hebel.addEventListener('pointercancel', ende);
  ctx.klick('hebelgriff', () => {
    if (gezogen) { gezogen = false; return; }
    if (ctx.z.laeuft || ctx.z.phase === 7) return;
    if (ctx.z.phase === 5) return brutzeln(ctx);
    ctx.ton('klick');
    kurz(ctx, hebel, 's2-nein', 520);
    ctx.status(ctx.z.phase === 6 ? 'Der Hebel ist schon unten.' : 'Noch nicht! Erst Brillen auf – und alle bereit.');
  });
}

CS.station('s2', {
  init(ctx) {
    ctx.z = { phase: 0, laeuft: false, hebel: 0, getauscht: false, zap: false, begruesst: false };
    bauKulissen(ctx);
    bauZubehoer(ctx);
    verdrahten(ctx);
    stelle(ctx, 0);
    knoepfe(ctx);
    ctx.status(STATUS[0]);
    leben(ctx);
  },
  async enter(ctx) {
    if (ctx.z.begruesst || ctx.z.phase !== 0 || ctx.z.laeuft) return;
    ctx.z.begruesst = true;
    const e = ctx.el('emil1');
    ctx.bewege(e, { x: 360 }, 0);
    await ctx.wait(350);
    await ctx.geh(e, 470, 1100);
    await ctx.say(e, 'Google Maps ist einfacher, aber hier gibt es weit und breit keinen Handyempfang!', { ms: 3600 });
    await ctx.say(e, '„Im gruseligen, tiefen Wald, Hausnummer eins.“ Das muss es sein!', { ms: 3200 });
  },
  leave(ctx) { ctx.hush(); },
  demo(ctx) {
    const z = ctx.z;
    z.begruesst = true; z.getauscht = false; z.zap = false; z.phase = 5; z.laeuft = true;
    stelle(ctx, 5);
    leben(ctx);
    knoepfe(ctx);
    ctx.status('Es brutzelt und blitzt!');
    ctx.$('.s2-hebel').classList.remove('s2-scharf');
    setzeHebel(ctx, 1);
    arme(ctx, 'fiona2', 148, 62); arme(ctx, 'felia2', 62, 148); arme(ctx, 'viktor', 150, 150);
    const aus = zappen(ctx);
    ctx.say('viktor', 'Für die Wissenschaft!', { art: 'rufen', wer: 'Felia, Fiona & Viktor', bleibt: true });
    ctx.later(6500, () => {
      aus();
      ctx.hush();
      stelle(ctx, 6);
      qualm(ctx);
      fertig(ctx, 6);
      ctx.say('felia2', 'Und, hat es funktioniert?', { ms: 2400 });
    });
  }
});
