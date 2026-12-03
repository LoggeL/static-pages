/* Station V: Viktors Labor.
 * Ablauf (z.phase): 0 Lieferung · 1 Sarg zu · 2 Mumie auf dem Tisch · 3 Iset wach ·
 * 4 Patient zwei · 5 Fehlschlag · 6 Er ist weg · 7 Ihre Hoheit · 8 Attraktiv.
 * Jeder Hauptknopf stellt zuerst den Ausgangszustand exakt her (stand) und spielt dann. */
const NS = 'http://www.w3.org/2000/svg';
const q = (ctx, id) => ctx.$('#s5-' + id);
const zeig = (el, v) => { el.style.display = v ? '' : 'none'; };
const neuZeichnen = el => el.getBoundingClientRect();

const ORT = {
  sargMitte: { x: 770, y: 905, s: 1 },
  sargPark: { x: 500, y: 808, s: 0.84 },
  tisch: { x: 962, y: 654, s: 0.9, rot: -90 },
  thron: { x: 974, y: 668, s: 0.9, rot: -76 },
  hinterTisch: { x: 780, y: 832, s: 1 },
  viktorVorn: { x: 958, y: 912, s: 1.02 },
  tonneUnten: { x: 402, y: 1160, s: 0.98 },
  tonneOben: { x: 402, y: 868, s: 0.98 },
  motteRechts: { x: 1030, y: 914, s: 0.9 },
  motteVersteck: { x: 876, y: 824, s: 0.94 },
  isetVorn: { x: 552, y: 914, s: 1.02 },
  deckelAuf: { x: 402, y: 652, s: 1, rot: -7 },
  deckelWeg: { x: 508, y: 884, s: 1, rot: 74 }
};

const TAFELSCHILD = ['Szene 7 · Die Lieferung', 'Szene 7 · Die Lieferung', 'Szene 10 · Das Experiment', 'Szene 10 · Das Experiment',
  'Szene 10 · Patient zwei', 'Szene 10 · Patient zwei', 'Szene 10 · Patient zwei', 'Szene 17 · Ihre Hoheit', 'Szene 19 · Attraktiv!'];

const STATUS = [
  'Eine Lieferung aus Alexandria ist da. Quittiere sie!',
  'Der Sarkophag wartet. Vorsicht: tausendjähriger Duft.',
  'Halte den Defi-Knopf gedrückt, bis die Nadel im roten Bereich ist – dann loslassen!',
  'Iset ist wach! Doch draußen schleift schon jemand den nächsten Patienten heran …',
  'Patient zwei: Dr. Düsterwald. Noch einmal laden – und im roten Bereich loslassen!',
  'Nichts regt sich. Wilson ist am Boden zerstört – tröstet ihn!',
  'Er ist weg. Das heißt, er lebt! Zeit, nach Ihrer Hoheit zu sehen.',
  'Bedient Ihre Hoheit – und behaltet Viktors Kragen im Auge.',
  'Liebe auf den ersten Wutanfall.'
];

const KNOEPFE = [['quittieren'], ['oeffnen'], ['laden'], ['adrian'], ['laden'], ['troesten'], ['zuiset'], ['faecheln', 'milch', 'kragen'], ['herzen']];

/* ---------- kleine Helfer ---------- */
function knoepfe(ctx, liste, haupt) {
  const alle = ctx.$$('.regie__knoepfe [data-aktion]');
  // Wer mit der Tastatur spielt, soll den Fokus nicht verlieren, wenn Knöpfe wechseln
  if (alle.includes(document.activeElement)) ctx.z.fokus = true;
  alle.forEach(b => {
    const a = b.dataset.aktion;
    b.hidden = !liste.includes(a);
    b.disabled = false;
    b.classList.toggle('cs-knopf--haupt', a === (haupt || liste[0]));
  });
  if (!ctx.z.fokus || !liste.length) return;
  const aktiv = document.activeElement;
  if (!aktiv || aktiv === document.body || (alle.includes(aktiv) && aktiv.hidden)) {
    const n = alle.find(b => !b.hidden && b.classList.contains('cs-knopf--haupt'));
    if (n) n.focus({ preventScroll: true });
  }
  ctx.z.fokus = false;
}

function weiter(ctx, phase) {
  const z = ctx.z;
  z.phase = phase;
  z.busy = false;
  knoepfe(ctx, KNOEPFE[phase]);
  if (phase === 7) {
    const k = ctx.$('[data-aktion="kragen"]');
    k.disabled = true;
  }
  ctx.status(STATUS[phase]);
  q(ctx, 'schildtext').textContent = TAFELSCHILD[phase];
}

function stelle(ctx, name, schicht, pos, o = {}) {
  const f = ctx.el(name);
  const ziel = q(ctx, schicht);
  if (f.parentNode !== ziel) ziel.appendChild(f);
  f.classList.remove('s5-liegt', 's5-starr', 's5-wirbel', 'zittert', 'tanzt', 'geht');
  (o.klassen || []).forEach(k => f.classList.add(k));
  ctx.bewege(f, Object.assign({ rot: 0 }, pos), 0);
  ctx.mood(f, o.mood || 'neutral');
  ctx.arm(f, 'l', o.l || 0);
  ctx.arm(f, 'r', o.r || 0);
  ctx.halt(f, 'l', o.hl || '');
  ctx.halt(f, 'r', o.hr || '');
  ctx.flip(f, !!o.flip);
  return f;
}

function fahre(ctx, el, pos, ms, kurve) {
  neuZeichnen(ctx.el(el));
  return ctx.bewege(el, pos, ms, kurve);
}

/** Figur in eine andere Ebene setzen, Position bleibt (oder wird vorgegeben). */
function ebene(ctx, name, schicht, pos) {
  const f = ctx.el(name);
  q(ctx, schicht).appendChild(f);
  if (pos) ctx.bewege(f, pos, 0);
  neuZeichnen(f);
  return f;
}

function figurWeg(ctx, name) {
  stelle(ctx, name, 'vorn', { x: name === 'emil' ? 1800 : -420, y: 915, s: 1 });
}

function deckel(ctx, offen) {
  const v = q(ctx, 'deckelvorn'), h = q(ctx, 'deckelhinten');
  v.style.transition = h.style.transition = 'none';
  v.style.transform = offen ? 'scaleX(0.02)' : 'none';
  h.style.transform = offen ? 'scaleX(-0.62) skewY(-3deg)' : 'scaleX(0.02)';
  zeig(v, !offen);
  zeig(h, offen);
}

async function deckelAuf(ctx) {
  const v = q(ctx, 'deckelvorn'), h = q(ctx, 'deckelhinten');
  const ms = ctx.ruhig ? 0 : 560;
  v.style.transition = `transform ${ms}ms cubic-bezier(.5,0,.9,.5)`;
  neuZeichnen(v);
  v.style.transform = 'scaleX(0.02) skewY(-9deg)';
  await ctx.wait(ms);
  zeig(v, false);
  zeig(h, true);
  h.style.transition = `transform ${ms}ms cubic-bezier(.1,.5,.4,1.3)`;
  neuZeichnen(h);
  h.style.transform = 'scaleX(-0.62) skewY(-3deg)';
  await ctx.wait(ms);
}

function monitor(ctx, lebt, text) {
  zeig(q(ctx, 'puls'), lebt);
  zeig(q(ctx, 'nulllinie'), !lebt);
  q(ctx, 'pulstext').textContent = text || (lebt ? 'PULS 72' : 'PULS 0');
}

function einspieler(ctx, titel, ms = 4600) {
  const b = q(ctx, 'banner');
  q(ctx, 'bannertext').textContent = titel;
  zeig(b, false);
  neuZeichnen(b);
  zeig(b, true);
  ctx.z.bannerNr = (ctx.z.bannerNr || 0) + 1;
  const nr = ctx.z.bannerNr;
  if (ms) ctx.later(ms, () => { if (ctx.z.bannerNr === nr) zeig(b, false); });
}

function fensterblitz(ctx) {
  q(ctx, 'fensterblitz').animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0.1 }, { opacity: 0.9 }, { opacity: 0 }], { duration: 620 });
}

function ruck(el, schritte, dauer = 600) {
  el.animate(schritte, { duration: dauer, easing: 'ease-in-out' });
}

/* ---------- Requisiten, die der Fundus nicht hat ---------- */
function palmwedel() {
  let s = `<path d="M0 -4 Q-6 60 -34 150" fill="none" stroke="#6a4a1e" stroke-width="9" stroke-linecap="round"/>`;
  const blatt = (winkel, len, farbe) =>
    `<path d="M0 0 Q${len * 0.2} ${len * 0.5} 0 ${len} Q${-len * 0.2} ${len * 0.5} 0 0Z" fill="${farbe}" stroke="#1c3a1a" stroke-width="2" transform="translate(-26 122) rotate(${winkel})"/>`;
  [-118, -92, -66, -40, -14, 12, 38, 64, 90, 116].forEach((w, i) => (s += blatt(w + 14, 104 - Math.abs(i - 4.5) * 5, i % 2 ? '#4fa84a' : '#6ac45a')));
  s += `<circle cx="-26" cy="122" r="11" fill="#e8bd4e" stroke="#6a4614" stroke-width="3"/>`;
  return s;
}

function krug(dreh) {
  return `<g transform="rotate(${dreh}) translate(0 -8)">
    <path d="M18 -34 q30 2 18 30 q-6 10 -18 8" fill="none" stroke="#cfd8e4" stroke-width="8"/>
    <path d="M-20 -56 L22 -56 L18 -40 Q34 -8 18 16 L-18 16 Q-34 -8 -18 -40 L-28 -60 Z" fill="#f8f6ee" stroke="#6a6a80" stroke-width="3" stroke-linejoin="round"/>
    <ellipse cx="0" cy="-55" rx="20" ry="4" fill="#fff"/>
    <rect x="-19" y="-24" width="38" height="24" rx="3" fill="#f1e4c6" stroke="#6a4a2a" stroke-width="2"/>
    <text x="0" y="-8" font-family="Caveat, cursive" font-weight="700" font-size="15" fill="#2a1626" text-anchor="middle">Esel?</text>
  </g>`;
}

function setzeHalt(ctx, name, seite, markup) {
  const h = ctx.el(name).querySelector(`.fig-arm--${seite} .fig-halt`);
  if (h) h.innerHTML = markup;
}

function roete(ctx, wert) {
  const kopf = ctx.el('viktor').querySelector('.fig-kopf');
  let r = kopf.querySelector('.s5-roete');
  if (!r) {
    r = document.createElementNS(NS, 'path');
    r.setAttribute('class', 's5-roete');
    r.setAttribute('d', 'M-60 -350 C-60 -402 60 -402 60 -350 C60 -302 34 -280 0 -280 C-34 -280 -60 -302 -60 -350 Z');
    r.setAttribute('fill', '#ff1e1e');
    kopf.appendChild(r);
  }
  r.setAttribute('opacity', wert);
}

function baueRoentgen(ctx) {
  const k = '#eafcff', d = '#0a1840';
  const strich = (p, w = 8) => `<path d="${p}" fill="none" stroke="${k}" stroke-width="${w}" stroke-linecap="round"/>`;
  let s = `<ellipse cx="812" cy="655" rx="196" ry="66" fill="#0a2060" opacity=".88"/><ellipse cx="812" cy="655" rx="196" ry="66" fill="none" stroke="#6ae8ff" stroke-width="4" opacity=".8"/>`;
  s += `<circle cx="678" cy="655" r="40" fill="${k}"/><circle cx="680" cy="639" r="10" fill="${d}"/><circle cx="680" cy="671" r="10" fill="${d}"/><path d="M692 655 l12 -6 l0 12z" fill="${d}"/>`;
  s += strich('M712 640 v30', 12) + `<path d="M707 646h11M707 655h11M707 664h11" stroke="${d}" stroke-width="2.5"/>`;
  s += strich('M720 655 H884', 9);
  [742, 764, 786, 808].forEach((x, i) => (s += strich(`M${x} 655 q16 -${40 - i * 3} -8 -${46 - i * 4}`, 6) + strich(`M${x} 655 q16 ${40 - i * 3} -8 ${46 - i * 4}`, 6)));
  s += `<ellipse cx="888" cy="655" rx="12" ry="28" fill="none" stroke="${k}" stroke-width="9"/>`;
  s += strich('M896 638 L936 632 L978 638') + strich('M896 672 L936 678 L978 672');
  s += strich('M736 607 L800 594 L852 606', 6) + strich('M736 703 L800 716 L852 704', 6);
  [[936, 632], [936, 678], [800, 594], [800, 716], [978, 638], [978, 672]].forEach(([x, y]) => (s += `<circle cx="${x}" cy="${y}" r="7" fill="${k}"/>`));
  q(ctx, 'roentgen').innerHTML = s;
}

function baender(ctx, x, y) {
  if (ctx.ruhig) return;
  const schicht = q(ctx, 'baender');
  for (let i = 0; i < 24; i++) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', 'M-34 0 q18 -16 34 0 t34 -4');
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', i % 3 ? '#e6dab4' : '#bfae84');
    p.setAttribute('stroke-width', 8 + (i % 4) * 2);
    p.setAttribute('stroke-linecap', 'round');
    schicht.appendChild(p);
    const y0 = y - 40 - Math.random() * 320;
    const richtung = i % 2 ? 1 : -1;
    const a = p.animate([
      { transform: `translate(${x}px, ${y0}px) rotate(0deg) scale(.5)`, opacity: 1 },
      { transform: `translate(${x + richtung * (80 + Math.random() * 130)}px, ${y0 - 60 + Math.random() * 60}px) rotate(${richtung * 200}deg) scale(1.2)`, opacity: 1, offset: 0.6 },
      { transform: `translate(${x + richtung * (130 + Math.random() * 190)}px, ${y0 + 110}px) rotate(${richtung * 400}deg) scale(1)`, opacity: 0 }
    ], { duration: 1100 + Math.random() * 500, delay: i * 34, fill: 'both', easing: 'ease-out' });
    a.onfinish = () => p.remove();
  }
}

/* ---------- exakte Ausgangszustände ---------- */
function stand(ctx, k) {
  const z = ctx.z;
  Object.assign(z, {
    phase: k, busy: false, laedt: false, lade: 0, stoss: 0, bogen: 0, dunkel: 0, zapArcs: false, funke: null,
    kragen: 0, milch: 0, spruch: 0, milchUnterwegs: false, emilUnterwegs: false, motteHoch: false, schnell: 0, nadel: -76, lauf: z.lauf + 1
  });
  ctx.licht('normal');
  q(ctx, 'baender').textContent = '';
  zeig(q(ctx, 'roentgen'), false);
  zeig(q(ctx, 'banner'), false);
  zeig(q(ctx, 'lade'), false);
  zeig(q(ctx, 'wind'), false);
  zeig(q(ctx, 'esel'), false);
  zeig(q(ctx, 'herzschein'), k === 8);
  zeig(q(ctx, 'polster'), k === 7 || k === 8);
  q(ctx, 'pyramiden').style.opacity = k === 3 || k >= 7 ? 1 : 0;
  q(ctx, 'anzeigetext').textContent = k === 8 ? 'HERZ' : k === 7 ? 'KRAGEN' : 'LADUNG';
  q(ctx, 'volt').textContent = k === 8 ? '100 %' : k === 7 ? '0 %' : '0000 V';
  if (k === 8) z.nadel = 76;
  monitor(ctx, k === 3 || k >= 7);
  ctx.$('[data-aktion="laden"]').textContent = 'Defi laden (halten)';

  // Sarkophag und Sackkarre
  const sarg = q(ctx, 'sarg');
  const sargVorn = k <= 1;
  const fach = q(ctx, sargVorn ? 'sargfach-vorn' : 'sargfach-hinten');
  if (sarg.parentNode !== fach) fach.appendChild(sarg);
  ctx.bewege(sarg, sargVorn ? ORT.sargMitte : ORT.sargPark, 0);
  deckel(ctx, !sargVorn);
  const karre = q(ctx, 'karre');
  zeig(karre, k === 0);
  ctx.bewege(karre, ORT.sargMitte, 0);

  // Tonne
  const motteDrin = k <= 1;
  z.motteDrin = motteDrin;
  zeig(q(ctx, 'spaeher'), motteDrin);
  ctx.bewege(q(ctx, 'tonnendeckel'), motteDrin ? ORT.deckelAuf : ORT.deckelWeg, 0);

  // Paddel
  paddel(ctx, 'ruhe', true);
  roete(ctx, 0);

  ['bote', 'wilson', 'adrian', 'emil'].forEach(n => figurWeg(ctx, n));
  ctx.kostuem('adrian', '');

  const mumie = ctx.el('iset');
  if ((mumie.dataset.kostuem === 'mumie') !== k <= 2) ctx.kostuem(mumie, k <= 2 ? 'mumie' : '');

  if (k <= 1) {
    stelle(ctx, 'iset', 'sargplatz', { x: 0, y: -14, s: 0.98 }, { mood: 'schlaf', l: -36, r: -36, klassen: ['s5-starr', 's5-liegt'] });
    stelle(ctx, 'motte', 'intonne', ORT.tonneUnten, { mood: 'froh' });
    stelle(ctx, 'viktor', 'vorn', ORT.viktorVorn, { mood: 'froh', l: k === 0 ? 62 : 40, r: 18 });
    if (k === 0) stelle(ctx, 'bote', 'vorn', { x: 566, y: 912, s: 1 }, { l: 8, r: 30, hr: 'klemmbrett' });
  } else if (k === 2) {
    stelle(ctx, 'iset', 'auf', ORT.tisch, { mood: 'schlaf', l: -30, r: -30, klassen: ['s5-starr', 's5-liegt'] });
    stelle(ctx, 'viktor', 'hinten', ORT.hinterTisch, { mood: 'froh', l: 16, r: 16 });
    stelle(ctx, 'motte', 'vorn', ORT.motteRechts, { mood: 'staunen', l: 20, r: 20 });
  } else if (k === 3) {
    stelle(ctx, 'iset', 'vorn', ORT.isetVorn, { mood: 'boese', l: 96, r: 36 });
    stelle(ctx, 'motte', 'hinten', ORT.motteVersteck, { mood: 'schreck', l: 30, r: 10, klassen: ['zittert'] });
    stelle(ctx, 'viktor', 'hinten', { x: 770, y: 832, s: 1 }, { mood: 'froh', l: 148, r: 124 });
  } else if (k === 4 || k === 5) {
    stelle(ctx, 'iset', 'vorn', { x: 1850, y: 912, s: 1 });
    stelle(ctx, 'adrian', 'auf', ORT.tisch, { mood: 'ko', klassen: ['s5-starr', 's5-liegt'] });
    stelle(ctx, 'viktor', 'hinten', ORT.hinterTisch, { mood: k === 4 ? 'froh' : 'staunen', l: k === 4 ? 16 : 70, r: k === 4 ? 16 : 70 });
    stelle(ctx, 'motte', 'vorn', ORT.motteRechts, { mood: 'sorge' });
    if (k === 4) stelle(ctx, 'wilson', 'vorn', { x: 520, y: 912, s: 1 }, { mood: 'sorge', r: 24 });
    else stelle(ctx, 'wilson', 'vorn', { x: 556, y: 948, s: 0.96 }, { mood: 'traurig' });
  } else if (k === 6) {
    stelle(ctx, 'iset', 'vorn', { x: 1850, y: 912, s: 1 });
    stelle(ctx, 'viktor', 'vorn', { x: 880, y: 914, s: 1.02 }, { mood: 'staunen', l: 80, r: 120 });
    stelle(ctx, 'motte', 'vorn', ORT.motteRechts, { mood: 'schreck', r: 140 });
    stelle(ctx, 'wilson', 'vorn', { x: 580, y: 914, s: 1 }, { mood: 'schreck', l: 60 });
  } else if (k === 7) {
    stelle(ctx, 'iset', 'auf', ORT.thron, { mood: 'schlau', l: 24, r: 142, klassen: ['s5-liegt'] });
    stelle(ctx, 'viktor', 'hinten', { x: 900, y: 826, s: 1 }, { mood: 'froh', l: 126, r: 20 });
    setzeHalt(ctx, 'viktor', 'l', palmwedel());
    stelle(ctx, 'motte', 'vorn', { x: 1850, y: 908, s: 0.95 });
  } else {
    zeig(q(ctx, 'polster'), false);
    stelle(ctx, 'iset', 'vorn', { x: 694, y: 914, s: 1.04 }, { mood: 'lieb', l: 14, r: 66 });
    stelle(ctx, 'viktor', 'vorn', { x: 898, y: 916, s: 1.08 }, { mood: 'froh', l: 66, r: 14 });
    stelle(ctx, 'motte', 'intonne', ORT.tonneOben, { mood: 'boese' });
    ctx.licht('gold');
  }
  weiter(ctx, k);
}

/* ---------- Dauerbetrieb: Blitze, Paddel, Nadel, Laden ---------- */
const PADDEL = {
  ruhe: [[1084, 668], [1268, 668]],
  hoch: [[709, 514], [851, 514]],
  drauf: [[741, 628], [819, 628]]
};

function paddel(ctx, wo, sofort) {
  const p = ctx.z.paddel;
  p.soll = PADDEL[wo];
  if (sofort || ctx.ruhig) { p.ist = PADDEL[wo].map(a => a.slice()); malePaddel(ctx); }
  ctx.$$('.s5-handschuh').forEach(h => zeig(h, wo !== 'ruhe'));
}

function malePaddel(ctx) {
  const p = ctx.z.paddel;
  p.ist.forEach(([x, y], i) => {
    q(ctx, 'paddel' + i).setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    const sx = i ? 1254 : 1100, sy = i ? 724 : 704;
    const weit = Math.abs(sx - x) > 80;
    const d = weit
      ? `M${sx} ${sy} C${sx - 60} ${sy + 150} ${x + (i ? 130 : 20)} ${Math.max(sy, y) + (i ? 190 : 150)} ${x + (i ? 18 : -18)} ${y - 30}`
      : `M${sx} ${sy} Q${(sx + x) / 2 + (i ? 22 : -22)} ${sy + 56} ${x.toFixed(1)} ${(y - 12).toFixed(1)}`;
    q(ctx, `kabel${i}a`).setAttribute('d', d);
    q(ctx, `kabel${i}b`).setAttribute('d', d);
  });
}

function zickzack(x1, y1, x2, y2, amp, n, heb = 0) {
  let d = `M${x1} ${y1}`;
  for (let i = 1; i < n; i++) {
    const t = i / n, w = Math.sin(Math.PI * t);
    const x = x1 + (x2 - x1) * t + (Math.random() - 0.5) * amp;
    const y = y1 + (y2 - y1) * t - heb * w + (Math.random() - 0.5) * amp * 1.5;
    d += `L${x.toFixed(0)} ${y.toFixed(0)}`;
  }
  return d + `L${x2} ${y2}`;
}

const KUGEL = [[625, 400], [975, 400]];
function maleBoegen(ctx, staerke) {
  const z = ctx.z, gruppe = q(ctx, 'boegen');
  let paare = gruppe.children;
  if (paare.length < 10) {
    for (let i = paare.length; i < 10; i++) {
      const g = document.createElementNS(NS, 'g');
      g.innerHTML = '<path fill="none" stroke="#4ab8ff" stroke-width="15" stroke-opacity=".32" stroke-linejoin="round"/><path fill="none" stroke="#f2fdff" stroke-width="3.5" stroke-linejoin="round"/>';
      gruppe.appendChild(g);
    }
    paare = gruppe.children;
  }
  const linien = [];
  const stummel = (n, laenge) => {
    const [x, y] = KUGEL[n];
    const w = -Math.PI * (0.08 + Math.random() * 0.84) + (Math.random() < 0.2 ? Math.PI : 0);
    const l = laenge * (0.5 + Math.random() * 0.7);
    linien.push(zickzack(x, y, Math.round(x + Math.cos(w) * l), Math.round(y + Math.sin(w) * l), 26, 6));
  };
  if (staerke > 0.2) linien.push(zickzack(625, 400, 975, 400, 20 + staerke * 30, 15, 40 + staerke * 55));
  if (staerke > 0.75) linien.push(zickzack(625, 400, 975, 400, 46, 13, 100));
  if (staerke > 0.04) {
    const n = Math.ceil(staerke * 3);
    for (let i = 0; i < n; i++) { stummel(0, 50 + staerke * 80); stummel(1, 50 + staerke * 80); }
  }
  if (z.zapArcs) {
    linien.unshift(zickzack(625, 400, 741, 580, 40, 9), zickzack(975, 400, 819, 580, 40, 9));
  }
  if (z.funke) stummel(z.funke.n, z.funke.weit || 62);
  for (let i = 0; i < paare.length; i++) {
    const d = linien[i] || '';
    paare[i].children[0].setAttribute('d', d);
    paare[i].children[1].setAttribute('d', d);
  }
}

function leben(ctx) {
  const z = ctx.z;
  let takt = 0, knister = 0;
  ctx.loop(dt => {
    // Aufladen
    if (z.laedt) {
      const vorher = z.lade;
      z.lade = Math.min(1, z.lade + dt * 0.46);
      z.bogen = 0.08 + z.lade * 0.85;
      z.dunkel = z.lade * 0.6;
      z.nadel = -76 + 152 * z.lade + (z.lade > 0.9 ? Math.random() * 8 - 4 : 0);
      q(ctx, 'ladebalken').style.transform = `scaleX(${z.lade.toFixed(3)})`;
      q(ctx, 'ladebalken').setAttribute('fill', z.lade < 0.66 ? '#4fd0c0' : z.lade < 1 ? '#ffb02a' : '#ff4a3a');
      q(ctx, 'ladetext').textContent = z.lade < 0.66 ? `LADEN … ${Math.round(z.lade * 100)} %` : z.lade < 1 ? 'LOSLASSEN!' : 'ÜBERLADUNG!';
      q(ctx, 'volt').textContent = String(Math.round(z.lade * 3000)).padStart(4, '0') + ' V';
      if (vorher < 0.66 && z.lade >= 0.66) {
        ctx.ton('kling');
        ctx.status('Jetzt loslassen!');
        ctx.el(z.phase === 2 ? 'iset' : 'adrian').classList.add('zittert');
        ctx.el('motte').classList.add('zittert');
      }
      knister += dt;
      if (knister > 0.34 - z.lade * 0.2) { knister = 0; ctx.ton(z.lade > 0.66 ? 'blitz' : 'klick'); }
      if (z.lade >= 1 && Math.random() < dt * 5) { ctx.fx.beben(7, 220); ctx.fx.funken(Math.random() < 0.5 ? 625 : 975, 400, { n: 8, farbe: '#bff4ff', kraft: 300 }); }
    }
    // Paddel nachführen
    const p = z.paddel, f = 1 - Math.exp(-dt * 11);
    let bewegt = false;
    p.ist.forEach((a, i) => {
      const dx = p.soll[i][0] - a[0], dy = p.soll[i][1] - a[1];
      if (Math.abs(dx) + Math.abs(dy) > 0.3) { a[0] += dx * f; a[1] += dy * f; bewegt = true; }
    });
    if (bewegt) malePaddel(ctx);
    // Nadel
    z.nadelIst += (z.nadel - z.nadelIst) * (1 - Math.exp(-dt * 9));
    q(ctx, 'nadel').style.transform = `rotate(${z.nadelIst.toFixed(1)}deg)`;
    // Blitze, Glühen, Verdunkelung
    if (z.stoss > 0) z.stoss -= dt;
    if (z.funke) { z.funke.t -= dt; if (z.funke.t <= 0) z.funke = null; }
    const staerke = Math.max(z.bogen, z.stoss > 0 ? 1 : 0);
    takt += dt;
    if (takt > 0.065) {
      takt = 0;
      maleBoegen(ctx, ctx.ruhig ? Math.min(staerke, 0.3) : staerke);
    }
    ['glut1', 'glut2'].forEach((g, i) => (q(ctx, g).style.opacity = (0.12 + staerke * 0.85 + (z.funke && z.funke.n === i ? 0.4 : 0)).toFixed(2)));
    z.dunkelIst += (z.dunkel - z.dunkelIst) * (1 - Math.exp(-dt * 8));
    q(ctx, 'dunkel').setAttribute('opacity', z.dunkelIst.toFixed(3));
    if (z.schnell > 0) { z.schnell -= dt; if (z.schnell <= 0) zeig(q(ctx, 'wind'), false); }
  });
  // ruhige Entladungen
  ctx.every(2300, () => { if (!z.laedt && !z.funke) z.funke = { n: Math.random() < 0.5 ? 0 : 1, t: 0.22 }; });
  // Palmwedel
  let hin = false;
  ctx.every(330, () => {
    if (z.phase !== 7 || z.busy) return;
    hin = !hin;
    if (z.schnell > 0) ctx.arm('viktor', 'l', hin ? 150 : 108);
    else if (hin) ctx.arm('viktor', 'l', ctx.zufall([120, 134]));
  });
  // Maus huscht
  ctx.every(7600, () => {
    const m = q(ctx, 'maus');
    z.mausLinks = !z.mausLinks;
    m.classList.toggle('s5-zurueck', z.mausLinks);
    ctx.bewege(m, { x: z.mausLinks ? 648 : 1086, y: 964, s: 1 }, ctx.ruhig ? 0 : 1500, 'ease-in-out');
  });
  // Wetterleuchten
  ctx.every(9400, () => { if (!z.laedt) fensterblitz(ctx); });
}

/** Laufendes abbrechen, Ausgangszustand herstellen, Dauerbetrieb neu starten. */
function starte(ctx, k) {
  ctx.neu();
  leben(ctx);
  stand(ctx, k);
}

/* ---------- Szene 7: Lieferung ---------- */
async function quittieren(ctx) {
  starte(ctx, 0);
  const z = ctx.z;
  z.busy = true;
  knoepfe(ctx, []);
  const bote = ctx.el('bote'), viktor = ctx.el('viktor');
  ctx.ton('klingel');
  ctx.fx.wort(520, 330, 'DING DONG!', { farbe: '#f7dc96', groesse: 54 });
  ctx.status('Viktor unterschreibt …');
  await ctx.wait(600);
  await ctx.say(bote, 'Bitte einmal die Annahme bestätigen.', { ms: 1900 });
  ctx.halt(bote, 'r', '');
  ctx.arm(bote, 'r', 10);
  ctx.halt(viktor, 'l', 'klemmbrett');
  ctx.arm(viktor, 'l', 48);
  ctx.say(viktor, 'Ich habe schon sehnsüchtig gewartet!', { ms: 2100 });
  for (let i = 0; i < 5; i++) {
    await ctx.wait(180);
    ctx.arm(viktor, 'r', i % 2 ? 6 : -22);
    ctx.ton('klick');
  }
  ctx.fx.funken(874, 720, { n: 12, farbe: '#f7dc96', kraft: 220 });
  ctx.arm(viktor, 'r', 18);
  weiter(ctx, 1);
  await ctx.wait(900);
  await ctx.say(bote, 'Wofür braucht man denn so einen … Sargo… Sark…?', { ms: 2600 });
  await ctx.say(viktor, 'Sarkophag. Es geht um den Inhalt.', { ms: 2200 });
  ctx.halt(viktor, 'l', '');
  ctx.halt(bote, 'r', 'klemmbrett');
  ctx.mood(bote, 'sorge');
  await ctx.say(bote, 'Ich hätte besser nicht gefragt …', { art: 'fluestern', ms: 2000 });
  ctx.flip(bote, true);
  fahre(ctx, q(ctx, 'karre'), { x: -240 }, 2000, 'ease-in');
  await ctx.geh(bote, -280, 2000);
}

/* ---------- Szene 10: Sarkophag auf, Motte raus ---------- */
async function oeffnen(ctx) {
  starte(ctx, 1);
  const z = ctx.z;
  z.busy = true;
  knoepfe(ctx, []);
  ctx.status('Knarr …');
  const viktor = ctx.el('viktor'), mumie = ctx.el('iset'), motte = ctx.el('motte'), sarg = q(ctx, 'sarg');
  ctx.arm(viktor, 'l', 92);
  ctx.mood(viktor, 'schlau');
  ctx.ton('knarren');
  await ctx.wait(250);
  await deckelAuf(ctx);
  ctx.fx.rauch(760, 640, { n: 18, farbe: '#d9c28a', r: 60, dauer: 1700 });
  ctx.fx.rauch(780, 860, { n: 10, farbe: '#b9a37c', r: 50 });
  ctx.arm(viktor, 'l', 30);
  ctx.mood(viktor, 'lieb');
  await ctx.say(viktor, 'Ahh … das ist der Duft der Geschichte!', { ms: 2100 });
  ctx.status('Die Mumie kommt auf den Versuchstisch.');
  // Mumie auf den Tisch, Sarkophag nach hinten
  ctx.ton('whoosh');
  ebene(ctx, 'iset', 'auf', { x: ORT.sargMitte.x, y: ORT.sargMitte.y - 14, s: 0.98, rot: 0 });
  fahre(ctx, mumie, ORT.tisch, 1300);
  q(ctx, 'sargfach-hinten').appendChild(sarg);
  fahre(ctx, sarg, ORT.sargPark, 1100);
  ctx.mood(viktor, 'froh');
  ctx.arm(viktor, 'l', 16);
  ebene(ctx, 'viktor', 'hinten');
  await fahre(ctx, viktor, ORT.hinterTisch, 1100);
  await ctx.wait(350);
  // Es rumpelt
  ctx.ton('boom');
  ctx.fx.beben(9, 600);
  ruck(q(ctx, 'wackel'), [0, -7, 7, -6, 6, -3, 0].map(r => ({ transform: `rotate(${r}deg)`, transformOrigin: '402px 892px' })), 800);
  await ctx.say(viktor, 'Nanu, was ist denn das?', { ms: 1300 });
  // Motte!
  z.motteDrin = false;
  zeig(q(ctx, 'spaeher'), false);
  fahre(ctx, q(ctx, 'tonnendeckel'), ORT.deckelWeg, 600, 'cubic-bezier(.2,-.6,.6,1)');
  ctx.ton('plopp');
  ctx.arm(motte, 'l', 150);
  ctx.arm(motte, 'r', 150);
  await fahre(ctx, motte, ORT.tonneOben, 300, 'cubic-bezier(.2,.9,.3,1.5)');
  ctx.fx.konfetti(402, 560, { n: 40, farben: ['#8fdf3a', '#d8ff9a', '#ffd34a'], dauer: 1500 });
  ctx.mood(viktor, 'schreck');
  await ctx.say(motte, 'Tadaa, da bin ich!', { art: 'rufen', ms: 1500 });
  ebene(ctx, 'motte', 'vorn');
  ctx.ton('whoosh');
  await fahre(ctx, motte, { x: 720, y: 640, s: 0.8, rot: 180 }, 420, 'ease-out');
  await fahre(ctx, motte, { x: ORT.motteRechts.x, y: ORT.motteRechts.y, s: ORT.motteRechts.s, rot: 360 }, 480, 'ease-in');
  ctx.bewege(motte, { rot: 0 }, 0);
  ctx.ton('ko');
  ctx.fx.rauch(1056, 900, { n: 7, r: 36, dauer: 900 });
  ctx.arm(motte, 'l', 22);
  ctx.arm(motte, 'r', 22);
  ctx.mood(motte, 'staunen');
  ctx.mood(viktor, 'froh');
  weiter(ctx, 2);
  await ctx.say(motte, 'Boah, ist die echt?', { ms: 1700 });
  await ctx.say(viktor, 'Natürlich! Mit einem Stromschlag bringen wir ihr Blut in Wallung.', { ms: 2900 });
  await ctx.say(motte, 'Hat man Mumien nicht das Blut entnommen?', { ms: 2500 });
  await ctx.say(viktor, 'Das war doch nur eine Metapher!', { ms: 2000 });
}

/* ---------- Defibrillator ---------- */
function ladeStart(ctx) {
  const z = ctx.z;
  if (z.busy || z.laedt || (z.phase !== 2 && z.phase !== 4)) return;
  const phase = z.phase;
  starte(ctx, phase);
  z.laedt = true;
  const viktor = ctx.el('viktor');
  ctx.arm(viktor, 'l', 150);
  ctx.arm(viktor, 'r', 150);
  ctx.mood(viktor, 'boese');
  ctx.mood('motte', 'staunen');
  paddel(ctx, 'hoch');
  zeig(q(ctx, 'lade'), true);
  q(ctx, 'ladebalken').style.transform = 'scaleX(0)';
  ctx.$('[data-aktion="laden"]').textContent = 'Halten … dann loslassen!';
  ctx.ton('trommel');
  ctx.status('Laden … weiter halten!');
}

function ladeEnde(ctx) {
  const z = ctx.z;
  if (!z.laedt) return;
  z.laedt = false;
  ctx.$('[data-aktion="laden"]').textContent = 'Defi laden (halten)';
  if (z.lade >= 0.66) return zap(ctx);
  // zu wenig
  const viktor = ctx.el('viktor');
  z.bogen = 0;
  z.dunkel = 0;
  z.lade = 0;
  z.nadel = -76;
  q(ctx, 'volt').textContent = '0000 V';
  zeig(q(ctx, 'lade'), false);
  paddel(ctx, 'ruhe');
  ctx.arm(viktor, 'l', 16);
  ctx.arm(viktor, 'r', 16);
  ctx.mood(viktor, 'sorge');
  ctx.el('motte').classList.remove('zittert');
  ctx.el(z.phase === 2 ? 'iset' : 'adrian').classList.remove('zittert');
  ctx.ton('plopp');
  ctx.fx.rauch(625, 390, { n: 6, r: 24, dauer: 900 });
  ctx.fx.rauch(975, 390, { n: 6, r: 24, dauer: 900 });
  ctx.fx.wort(800, 300, 'pffft …', { farbe: '#cfc6dd', groesse: 48, ms: 1000 });
  ctx.status('Zu wenig Saft! Länger halten, bis die Nadel im roten Bereich ist.');
  ctx.say(viktor, 'Mehr Saft! Viel mehr Saft!', { ms: 1700 });
}

async function zap(ctx) {
  const z = ctx.z, ziel = z.phase === 2 ? 'iset' : 'adrian';
  const patient = ctx.el(ziel), viktor = ctx.el('viktor'), motte = ctx.el('motte');
  z.busy = true;
  knoepfe(ctx, []);
  ctx.status('ZAPP!');
  paddel(ctx, 'drauf');
  ctx.arm(viktor, 'l', -6);
  ctx.arm(viktor, 'r', -6);
  await ctx.wait(240);
  zeig(q(ctx, 'lade'), false);
  z.zapArcs = true;
  z.stoss = 1.5;
  z.dunkel = 0.62;
  ctx.fx.blitz('#e6fbff');
  ctx.fx.beben(18, 1100);
  ctx.ton('zap');
  ctx.ton('donner');
  fensterblitz(ctx);
  patient.classList.add('zittert');
  ctx.mood(patient, 'schreck');
  ctx.mood(motte, 'schreck');
  motte.classList.add('zittert');
  ctx.fx.wort(800, 270, 'BZZZZT!', { farbe: '#bff4ff', groesse: 82, ms: 1400 });
  ctx.fx.funken(741, 620, { n: 26, farbe: '#fff6a8' });
  ctx.fx.funken(819, 620, { n: 26, farbe: '#bff4ff' });
  const roentgen = q(ctx, 'roentgen');
  for (let i = 0; i < 8; i++) {
    await ctx.wait(150);
    if (!ctx.ruhig) zeig(roentgen, i % 2 === 0);
    if (i === 3) { ctx.fx.blitz('#fffbe0'); ctx.ton('zap'); ctx.fx.funken(780, 610, { n: 34, farbe: '#ffffff', kraft: 640 }); fensterblitz(ctx); }
  }
  zeig(roentgen, false);
  z.zapArcs = false;
  z.stoss = 0;
  z.bogen = 0;
  z.dunkel = 0;
  z.lade = 0;
  z.nadel = -76;
  q(ctx, 'volt').textContent = '0000 V';
  patient.classList.remove('zittert');
  motte.classList.remove('zittert');
  paddel(ctx, 'ruhe');
  ctx.arm(viktor, 'l', 30);
  ctx.arm(viktor, 'r', 30);
  ctx.fx.rauch(780, 630, { n: 16, r: 80, dauer: 1800 });
  ctx.ton('dampf');
  if (ziel === 'iset') erwachen(ctx);
  else fehlschlag(ctx);
}

async function erwachen(ctx) {
  const z = ctx.z;
  const iset = ctx.el('iset'), viktor = ctx.el('viktor'), motte = ctx.el('motte');
  ctx.mood(iset, 'schlaf');
  ctx.mood(viktor, 'sorge');
  ctx.status('Stille … rührt sich etwas?');
  await ctx.wait(900);
  // regt sich
  monitor(ctx, true);
  ctx.ton('herz');
  iset.classList.remove('s5-starr');
  await fahre(ctx, iset, { rot: -84 }, 320);
  await fahre(ctx, iset, { rot: -90 }, 260);
  ctx.mood(iset, 'staunen');
  ctx.ton('herz');
  await ctx.wait(350);
  await fahre(ctx, iset, { rot: -78 }, 300);
  ctx.mood(viktor, 'froh');
  ctx.arm(viktor, 'l', 148);
  ctx.arm(viktor, 'r', 148);
  ctx.say(viktor, 'Es hat funktioniert!', { art: 'rufen', ms: 1900 });
  ctx.ton('fanfare');
  await ctx.wait(700);
  // erhebt sich
  einspieler(ctx, '„Lauf wie ein Ägypter“', 7000);
  q(ctx, 'pyramiden').style.opacity = 1;
  ebene(ctx, 'iset', 'vorn');
  iset.classList.remove('s5-liegt');
  ctx.ton('whoosh');
  await fahre(ctx, iset, Object.assign({ rot: 0 }, ORT.isetVorn), 1200, 'cubic-bezier(.4,0,.3,1.2)');
  // auswickeln
  ctx.status('Die Bandagen fallen …');
  iset.classList.add('s5-wirbel');
  baender(ctx, ORT.isetVorn.x, ORT.isetVorn.y);
  ctx.ton('whoosh');
  ctx.fx.rauch(552, 700, { n: 16, farbe: '#f7dc96', r: 80, dauer: 1500 });
  await ctx.wait(640);
  ctx.kostuem(iset, '');
  ctx.mood(iset, 'boese');
  await ctx.wait(620);
  iset.classList.remove('s5-wirbel');
  ctx.ton('gong');
  ctx.fx.funken(552, 540, { n: 36, farbe: '#ffe27a', kraft: 480 });
  ctx.fx.konfetti(552, 460, { n: 50, farben: ['#f7dc96', '#e8bd4e', '#2a8f9c', '#fff3cf'], dauer: 2200 });
  ctx.arm(iset, 'l', 96);
  ctx.arm(iset, 'r', 36);
  ctx.arm(viktor, 'l', 70);
  ctx.arm(viktor, 'r', 40);
  // Motte versteckt sich
  ebene(ctx, 'motte', 'hinten');
  ctx.mood(motte, 'schreck');
  fahre(ctx, motte, ORT.motteVersteck, 600);
  fahre(ctx, viktor, { x: 770 }, 400);
  weiter(ctx, 3);
  // Ägypterschritt
  let n = 0;
  const schritt = () => {
    if (z.phase !== 3 || n > 11) return;
    n++;
    ctx.arm(iset, 'l', n % 2 ? 40 : 100);
    ctx.arm(iset, 'r', n % 2 ? 108 : 36);
    ctx.bewege(iset, { x: ORT.isetVorn.x + (n % 2 ? 14 : -8) }, 260);
    ctx.later(430, schritt);
  };
  schritt();
  await ctx.say(iset, 'Wer wagt es, meinen tausendjährigen Schlaf zu stören?', { art: 'rufen', ms: 3600 });
  motte.classList.add('zittert');
  await ctx.say(motte, 'Sie kann sogar reden?!', { art: 'fluestern', ms: 1900 });
  motte.classList.remove('zittert');
  await ctx.say(iset, 'Wo bin ich hier überhaupt?', { ms: 2100 });
}

/* ---------- Szene 10, zweiter Teil: Patient Adrian ---------- */
async function bringeAdrian(ctx) {
  starte(ctx, 3);
  const z = ctx.z;
  z.busy = true;
  knoepfe(ctx, []);
  ctx.status('Iset verschwindet im Badezimmer – und Wilson schleift etwas herein …');
  const iset = ctx.el('iset'), viktor = ctx.el('viktor'), motte = ctx.el('motte');
  motte.classList.remove('zittert');
  ctx.mood(motte, 'sorge');
  ctx.arm(viktor, 'l', 20);
  ctx.arm(viktor, 'r', 70);
  await ctx.say(viktor, 'Bitte folgt mir, Prinzessin. Zum Badezimmer!', { ms: 2000 });
  q(ctx, 'pyramiden').style.opacity = 0;
  monitor(ctx, false);
  ctx.arm(iset, 'l', 20);
  ctx.arm(iset, 'r', 20);
  ctx.geh(iset, { x: 1800 }, 2200);
  ebene(ctx, 'viktor', 'vorn');
  ctx.geh(viktor, { x: 1760, y: 912 }, 1800);
  ebene(ctx, 'motte', 'vorn');
  await fahre(ctx, motte, ORT.motteRechts, 700);
  // Wilson schleift Adrian
  const wilson = stelle(ctx, 'wilson', 'vorn', { x: -60, y: 914, s: 1 }, { mood: 'sorge', l: 60 });
  const adrian = stelle(ctx, 'adrian', 'vorn', { x: -120, y: 892, s: 0.9, rot: -90 }, { mood: 'ko', klassen: ['s5-liegt', 's5-starr'] });
  wilson.parentNode.appendChild(wilson);
  ctx.ton('knarren');
  fahre(ctx, adrian, { x: 640 }, 2300, 'linear');
  await ctx.geh(wilson, 700, 2300);
  ctx.ton('ko');
  await ctx.say(motte, 'Herrje, was ist denn mit dem passiert?', { ms: 1800 });
  await ctx.say(wilson, 'Ein Unfall … beim Kronleuchterabstauben.', { ms: 2100 });
  ctx.status('Los, auf den Tisch!');
  ebene(ctx, 'adrian', 'auf');
  ctx.arm(wilson, 'l', 20);
  ctx.arm(wilson, 'r', 120);
  ctx.ton('whoosh');
  await fahre(ctx, adrian, { x: 880, y: 590, rot: -104 }, 420, 'ease-out');
  await fahre(ctx, adrian, ORT.tisch, 340, 'ease-in');
  ctx.ton('ko');
  ctx.fx.beben(6, 300);
  ctx.arm(wilson, 'r', 24);
  ctx.geh(wilson, 520, 800);
  stelle(ctx, 'viktor', 'hinten', { x: 1710, y: 832, s: 1 }, { mood: 'staunen' });
  neuZeichnen(viktor);
  await ctx.geh(viktor, ORT.hinterTisch.x, 1400);
  await ctx.say(viktor, 'Mensch, Wilson! Und was ist mit ihm passiert?', { ms: 2100 });
  weiter(ctx, 4);
  await ctx.say(wilson, 'Lange Geschichte. Könntest du ihn bitte wiederbeleben?', { ms: 2500 });
  ctx.mood(viktor, 'froh');
  ctx.arm(viktor, 'l', 60);
  ctx.arm(viktor, 'r', 60);
  await ctx.say(viktor, 'Na klar! Tretet zur Seite.', { ms: 2000 });
}

async function fehlschlag(ctx) {
  const adrian = ctx.el('adrian'), viktor = ctx.el('viktor'), motte = ctx.el('motte'), wilson = ctx.el('wilson');
  ctx.mood(adrian, 'ko');
  ctx.status('Er zappelt kurz … und bleibt leblos liegen.');
  ctx.mood(viktor, 'staunen');
  ctx.arm(viktor, 'l', 70);
  ctx.arm(viktor, 'r', 70);
  ctx.mood(motte, 'sorge');
  await ctx.wait(900);
  await ctx.say(viktor, 'Hä? Vor fünf Minuten hat es doch noch geklappt!', { ms: 2400 });
  ctx.mood(wilson, 'traurig');
  ctx.arm(wilson, 'r', 0);
  fahre(ctx, wilson, { x: 556, y: 948, s: 0.96 }, 800);
  weiter(ctx, 5);
  await ctx.say(wilson, 'Zehn Jahre Butlerakademie – und jetzt das …', { ms: 2600 });
}

async function troesten(ctx) {
  starte(ctx, 5);
  const z = ctx.z;
  z.busy = true;
  knoepfe(ctx, []);
  const adrian = ctx.el('adrian'), viktor = ctx.el('viktor'), motte = ctx.el('motte'), wilson = ctx.el('wilson');
  ctx.status('Alle trösten Wilson. Niemand schaut zum Tisch …');
  ctx.mood(viktor, 'sorge');
  ebene(ctx, 'viktor', 'vorn');
  ctx.arm(viktor, 'l', 64);
  ctx.arm(viktor, 'r', 8);
  ctx.geh(viktor, { x: 700, y: 922 }, 1000);
  ctx.mood(motte, 'sorge');
  ctx.arm(motte, 'r', 66);
  ctx.geh(motte, { x: 424, y: 934 }, 1300);
  await ctx.wait(900);
  await ctx.say(viktor, 'Aber nein. Ich nehme deine Sorgen sehr ernst.', { ms: 2100 });
  // hinter ihrem Rücken
  adrian.classList.remove('s5-starr');
  monitor(ctx, true, 'PULS 33 ?!');
  ctx.ton('herz');
  await fahre(ctx, adrian, { rot: -78 }, 500);
  ctx.mood(adrian, 'staunen');
  ctx.say(motte, 'Sowas kann doch jedem mal passieren.', { ms: 2200 });
  await ctx.wait(700);
  ebene(ctx, 'adrian', 'hinten');
  adrian.classList.remove('s5-liegt');
  await fahre(ctx, adrian, { x: 916, y: 826, s: 0.98, rot: 0 }, 900);
  ctx.kostuem(adrian, 'zombie');
  ctx.mood(adrian, 'schlaf');
  ctx.arm(adrian, 'l', -82);
  ctx.arm(adrian, 'r', 84);
  ctx.ton('knarren');
  ctx.status('Psst! Hinter ihrem Rücken …');
  ctx.say(adrian, 'Mmmmh …', { art: 'fluestern', ms: 1700 });
  await ctx.wait(1500);
  ctx.say(viktor, 'Das ist mir beim Abstauben auch fast passiert!', { ms: 2300 });
  await ctx.geh(adrian, { x: 1780 }, 3000);
  await ctx.say(wilson, 'Na gut, das beruhigt mich … Moment mal!', { ms: 2000 });
  monitor(ctx, false, 'PULS ???');
  ctx.ton('gong');
  ctx.mood(wilson, 'schreck');
  fahre(ctx, wilson, { x: 580, y: 914, s: 1 }, 400);
  ctx.arm(wilson, 'l', 60);
  ctx.mood(viktor, 'staunen');
  ctx.arm(viktor, 'l', 80);
  ctx.arm(viktor, 'r', 120);
  fahre(ctx, viktor, { x: 880, y: 914 }, 500);
  ctx.mood(motte, 'schreck');
  ctx.arm(motte, 'r', 140);
  fahre(ctx, motte, ORT.motteRechts, 600);
  await ctx.say(wilson, 'Wo ist er hin?!', { art: 'rufen', ms: 1700 });
  weiter(ctx, 6);
  ctx.fx.wort(800, 280, 'ER IST WEG!', { farbe: '#ffd84a', groesse: 60 });
  await ctx.say(viktor, 'Er ist weg. Das heißt: Er lebt!', { art: 'rufen', ms: 2100 });
  einspieler(ctx, '„Swing, Swing, Swing“');
  await ctx.say(viktor, 'Motte sucht oben, Wilson im linken Flügel, ich hier!', { ms: 2300 });
  await ctx.say(motte, 'Das klingt nach einem Plan.', { ms: 1800 });
}

/* ---------- Szenen 15 und 17: Ihre Hoheit ---------- */
const ISET_SPRUECHE = [
  ['Schweig, Diener, und mach schneller!', 'Jawohl, Prinzessin.'],
  ['Mein Nacken ist auch ganz verspannt.', 'Jawohl … Herrin.'],
  ['Ganz nett reicht für eine Prinzessin aber nicht!', 'Ich könnte noch ein bisschen aufräumen …'],
  ['Oder soll ich euch meinen Krokodilen vorwerfen?', 'Nein, nein! Ich wedle ja schon!'],
  ['Wo ist mein Thron, einfaches Fußvolk?', 'Grrr … kommt sofort.']
];

async function zuIset(ctx) {
  starte(ctx, 7);
  const z = ctx.z;
  const nr = z.lauf;
  ctx.ton('gong');
  einspieler(ctx, '„Walk like an Egyptian“', 3600);
  ctx.fx.rauch(800, 650, { n: 12, farbe: '#f7dc96', r: 90 });
  await ctx.say('iset', 'Ist dieses heruntergekommene Haus mein neuer Palast? Mir ist heiß!', { ms: 3000 });
  // Wer schon bedient, hört die Begrüßung nicht zu Ende
  if (z.lauf !== nr || z.spruch || z.milch || z.busy) return;
  await ctx.say('viktor', 'Wir kümmern uns sofort um euch, Hoheit!', { ms: 2100 });
}

function kragenPlus(ctx) {
  const z = ctx.z;
  z.kragen = Math.min(4, z.kragen + 1);
  const anteil = z.kragen / 4;
  z.nadel = -76 + 152 * anteil;
  q(ctx, 'volt').textContent = `${z.kragen * 25} %`;
  ctx.mood('viktor', ['froh', 'neutral', 'sorge', 'boese', 'wut'][z.kragen]);
  roete(ctx, [0, 0.06, 0.12, 0.22, 0.34][z.kragen]);
  if (z.kragen >= 4) {
    knoepfe(ctx, KNOEPFE[7], 'kragen');
    ctx.$('[data-aktion="milch"]').disabled = z.milchUnterwegs;
    ctx.el('viktor').classList.add('zittert');
    ctx.status('Viktor kocht! Jetzt darf ihm der Kragen platzen.');
    ctx.fx.rauch(900, 460, { n: 8, farbe: '#fff', r: 30 });
    ctx.ton('dampf');
  } else {
    ctx.status(`Viktors Kragen: ${z.kragen * 25} % – ${['', 'noch ganz Gentleman.', 'er lächelt etwas gequält.', 'eine Ader pocht.'][z.kragen]}`);
  }
}

function faecheln(ctx) {
  const z = ctx.z;
  if (z.phase !== 7 || z.busy) return;
  z.schnell = 1.9;
  zeig(q(ctx, 'wind'), true);
  ctx.ton('whoosh');
  ctx.fx.steigen(690, 590, { n: 5, farbe: '#e8fffa', r: 9, breite: 50, dauer: 1300 });
  const [befehl, antwort] = ISET_SPRUECHE[z.spruch % ISET_SPRUECHE.length];
  z.spruch++;
  if (!z.milchUnterwegs) {
    ctx.hush();
    const nr = z.spruch, lauf = z.lauf;
    ctx.say('iset', befehl, { ms: 2300 });
    ctx.later(1200, () => { if (z.spruch === nr && z.lauf === lauf && z.phase === 7 && !z.busy && !z.milchUnterwegs) ctx.say('viktor', antwort, { ms: 1900 }); });
  }
  if (befehl.includes('Krokodil')) schnappKroko(ctx);
  kragenPlus(ctx);
}

async function milch(ctx) {
  const z = ctx.z;
  if (z.phase !== 7 || z.busy || z.milchUnterwegs) return;
  z.milchUnterwegs = true;
  ctx.$('[data-aktion="milch"]').disabled = true;
  z.milch++;
  const n = z.milch, lauf = z.lauf;
  const motte = ctx.el('motte');
  ctx.hush();
  stelle(ctx, 'motte', 'vorn', { x: 1710, y: 914, s: 0.9 }, { mood: n === 1 ? 'sorge' : 'boese', l: n === 1 ? 70 : 68, r: n === 1 ? 70 : 0 });
  if (n > 1) setzeHalt(ctx, 'motte', 'l', krug(-68));
  neuZeichnen(motte);
  kragenPlus(ctx);
  await ctx.geh(motte, 1040, 1100);
  if (z.lauf !== lauf || z.busy) return;
  if (n === 1) {
    await ctx.say(motte, 'Die ganze Küche durchsucht – keine Eselsmilch!', { ms: 2100 });
    if (z.lauf !== lauf || z.busy) return;
    await ctx.say('viktor', 'Egal, dann such nochmal!', { ms: 1600 });
  } else if (n === 2) {
    await ctx.say(motte, 'Ich geb euch gleich eure Eselsmilch …', { art: 'fluestern', ms: 1900 });
    if (z.lauf !== lauf || z.busy) return;
    ctx.mood('iset', 'wut');
    ctx.ton('tropfen');
    await ctx.say('iset', 'Das riecht nach Kuh! Die Hoheit ist nicht zufrieden.', { ms: 2200 });
  } else {
    const esel = q(ctx, 'esel');
    ctx.bewege(esel, { x: 444, y: 1240, s: 0.96 }, 0);
    zeig(esel, true);
    fahre(ctx, esel, { y: 748 }, 700, 'cubic-bezier(.3,1.4,.5,1)');
    ctx.ton('quietsch');
    ctx.fx.wort(430, 470, 'I-AAH!', { farbe: '#f1e4c6', groesse: 56 });
    ctx.mood('iset', 'schreck');
    await ctx.wait(500);
    await ctx.say(motte, 'Ich hab den ganzen Esel mitgebracht. Melken müsst ihr selber!', { ms: 2600 });
    await fahre(ctx, esel, { y: 1240 }, 600, 'ease-in');
    zeig(esel, false);
  }
  if (z.lauf !== lauf || z.busy) return;
  ctx.mood('iset', 'schlau');
  ctx.flip(motte, true);
  await ctx.geh(motte, 1850, 1100);
  if (z.lauf !== lauf || z.busy) return;
  z.milchUnterwegs = false;
  ctx.$('[data-aktion="milch"]').disabled = false;
}

/* ---------- Szene 19: der Kragen platzt ---------- */
async function kragenPlatzt(ctx) {
  if (ctx.z.phase !== 7 || ctx.z.kragen < 4) return;
  starte(ctx, 7);
  const z = ctx.z;
  z.busy = true;
  knoepfe(ctx, []);
  z.kragen = 4;
  z.nadel = 76;
  q(ctx, 'volt').textContent = '100 %';
  const viktor = ctx.el('viktor'), iset = ctx.el('iset');
  roete(ctx, 0.36);
  ctx.halt(viktor, 'l', '');
  ctx.mood(viktor, 'wut');
  ctx.arm(viktor, 'l', 60);
  ctx.arm(viktor, 'r', 150);
  ctx.status('Es reicht!');
  q(ctx, 'schildtext').textContent = 'Szene 19 · Es reicht!';
  viktor.classList.add('zittert');
  q(ctx, 'pyramiden').style.opacity = 0;
  ebene(ctx, 'viktor', 'vorn');
  fahre(ctx, viktor, { x: 928, y: 918, s: 1.12 }, 600);
  ctx.ton('trommel');
  await ctx.wait(800);
  zeig(q(ctx, 'polster'), false);
  ebene(ctx, 'iset', 'vorn');
  iset.classList.remove('s5-liegt');
  ctx.mood(iset, 'schreck');
  ctx.arm(iset, 'l', 20);
  ctx.arm(iset, 'r', 20);
  fahre(ctx, iset, { x: 590, y: 914, s: 1.02, rot: 0 }, 500);
  // PENG
  const platzen = () => {
    ctx.ton('boom');
    ctx.ton('dampf');
    ctx.fx.beben(20, 900);
    ctx.licht('rot');
    ctx.fx.konfetti(928, 600, { n: 40, farben: ['#ffffff', '#eef0e8', '#6a4b8c', '#e8bd4e'], dauer: 1800 });
    [-70, 70].forEach(dx => ctx.fx.rauch(928 + dx, 520, { n: 12, farbe: '#ffffff', r: 30, dauer: 1500 }));
    ctx.fx.funken(975, 400, { n: 30, farbe: '#ff9a6a' });
    ctx.fx.funken(625, 400, { n: 30, farbe: '#ff9a6a' });
    z.stoss = 1;
    ruck(q(ctx, 'geraet'), [0, -8, 8, -6, 6, 0].map(x => ({ transform: `translate(${x}px, 0)` })), 700);
  };
  platzen();
  ctx.fx.wort(800, 270, 'NADA!', { farbe: '#ff7a4a', groesse: 92 });
  await ctx.say(viktor, 'Nada. Nichts. Deine Eselsmilch kannst du dir sonstwo hinstecken!', { art: 'rufen', ms: 3400 });
  [-70, 70].forEach(dx => ctx.fx.rauch(928 + dx, 520, { n: 10, farbe: '#ffffff', r: 26 }));
  ctx.ton('dampf');
  ctx.fx.beben(12, 500);
  ctx.arm(viktor, 'l', 120);
  ctx.arm(viktor, 'r', 90);
  await ctx.say(viktor, 'Ich habe keine Angst vor dir, du eingebildete Schnepfe!', { art: 'rufen', ms: 3100 });
  // STILLE
  viktor.classList.remove('zittert');
  ctx.arm(viktor, 'l', 10);
  ctx.arm(viktor, 'r', 10);
  ctx.licht('spot', 750, 640, 340);
  ctx.status('STILLE.');
  q(ctx, 'schildtext').textContent = 'S T I L L E';
  ctx.mood(iset, 'staunen');
  await ctx.wait(1800);
  ctx.mood(iset, 'lieb');
  ctx.arm(iset, 'r', 66);
  fahre(ctx, iset, { x: 650 }, 900);
  ctx.ton('herz');
  ctx.fx.steigen(660, 480, { n: 8, farbe: '#ff6a9a', r: 12, breite: 60, zeichen: '♥' });
  await ctx.say(iset, 'Ihr seid wahrlich mutig. Das macht euch irgendwie … attraktiv.', { ms: 3500 });
  ctx.mood(viktor, 'staunen');
  roete(ctx, 0.2);
  await ctx.say(viktor, 'Attraktiv?', { ms: 1300 });
  await ctx.say(iset, 'Wollt ihr mein Galan sein?', { ms: 2000 });
  ctx.mood(viktor, 'froh');
  await ctx.say(viktor, 'Also … ja … warum eigentlich nicht?', { ms: 2200 });
  finale(ctx);
}

function herzregen(ctx) {
  ctx.fx.steigen(796, 520, { n: 16, farbe: '#ff5a8a', r: 15, breite: 220, dauer: 2600, zeichen: '♥' });
  ctx.fx.konfetti(796, 200, { n: 90, farben: ['#ff6a9a', '#f7dc96', '#4fd0c0', '#fff'] });
  ctx.ton('applaus');
}

function finale(ctx) {
  stand(ctx, 8);
  ctx.ton('fanfare');
  einspieler(ctx, '„You can’t hurry love“', 0);
  herzregen(ctx);
  ctx.later(700, () => ctx.say('motte', 'Echt jetzt?!', { ms: 2200 }));
}

/* ---------- kleine Entdeckungen ---------- */
function schnappKroko(ctx) {
  const k = q(ctx, 'krokokiefer');
  ruck(k, [0, -22, 0, -18, 0].map(r => ({ transform: `rotate(${r}deg)`, transformOrigin: '996px 144px' })), 700);
  ctx.ton('schnapp');
}

function entdeckungen(ctx) {
  let tafel = 0;
  ctx.klick('tafel', () => {
    zeig(q(ctx, 'kreide' + tafel), false);
    tafel = (tafel + 1) % 3;
    zeig(q(ctx, 'kreide' + tafel), true);
    ctx.ton('klick');
    ctx.fx.rauch(448, 340, { n: 6, farbe: '#ffffff', r: 30, dauer: 800 });
  });
  ctx.klick('hirn', (ev, el) => {
    ctx.ton('tropfen');
    ctx.fx.steigen(1220, 214, { n: 6, farbe: '#d8fff6', r: 7, breite: 22, dauer: 1200 });
    ctx.say(el, ctx.zufall(['Blubb. Ich war mal Professor.', 'Nicht schütteln!', 'Ist schon wieder Premiere?']), { art: 'denken', wer: 'Hirn Nr. 7' });
  });
  ctx.klick('kolben', () => {
    ctx.ton('plopp');
    [[1076, '#4fd0c0'], [1132, '#ff8ac0'], [1182, '#b8f06a']].forEach(([x, f]) => {
      ctx.fx.rauch(x, 300, { n: 5, farbe: f, r: 18, dauer: 1100 });
      ctx.fx.steigen(x, 310, { n: 5, farbe: f, r: 8, breite: 14, dauer: 1300 });
    });
  });
  ctx.klick('kaese', (ev, el) => {
    const z = ctx.z;
    if (z.emilUnterwegs) return;
    z.emilUnterwegs = true;
    ctx.ton('plopp');
    const emil = stelle(ctx, 'emil', 'vorn', { x: 1710, y: 926, s: 0.96 }, { mood: 'schlau', l: 100 });
    neuZeichnen(emil);
    ctx.geh(emil, 1212, 1000).then(() => {
      ctx.halt(emil, 'l', 'kaese');
      return ctx.say(emil, 'Käseschulden sind Ehrenschulden!', { ms: 2300 });
    }).then(() => {
      ctx.flip(emil, true);
      ctx.halt(emil, 'l', 'kaese');
      return ctx.geh(emil, 1800, 1000);
    }).then(() => (z.emilUnterwegs = false));
  });
  ctx.klick('pflanze', (ev, el) => {
    ctx.ton('schnapp');
    el.classList.remove('s5-schnappt');
    neuZeichnen(el);
    el.classList.add('s5-schnappt');
    ctx.fx.wort(1086, 330, 'SCHNAPP!', { farbe: '#b8f06a', groesse: 36, ms: 900 });
  });
  ctx.klick('kroko', () => {
    schnappKroko(ctx);
    ctx.fx.wort(990, 210, 'KLAPP!', { farbe: '#d8ffb0', groesse: 34, ms: 900 });
  });
  ctx.klick('spule', (ev, el) => {
    const n = el.querySelector('#s5-glut1') ? 0 : 1;
    ctx.z.funke = { n, t: 0.7, weit: 130 };
    ctx.ton('zap');
    ctx.fx.funken(KUGEL[n][0], KUGEL[n][1], { n: 14, farbe: '#bff4ff', kraft: 320 });
  });
  ctx.klick('huhn', (ev, el) => {
    ctx.ton('quietsch');
    el.animate([{ scale: '1 1' }, { scale: '1.25 0.6' }, { scale: '0.9 1.2' }, { scale: '1 1' }], { duration: 420 });
    ctx.fx.wort(780, 740, 'QUIEK!', { farbe: '#ffd34a', groesse: 34, ms: 800 });
  });
  ctx.klick('spinne', (ev, el) => {
    ctx.ton('kichern');
    el.classList.remove('s5-faellt');
    neuZeichnen(el);
    el.classList.add('s5-faellt');
  });
  ctx.klick('tonne', () => {
    const z = ctx.z, motte = ctx.el('motte');
    ruck(q(ctx, 'wackel'), [0, -5, 5, -3, 0].map(r => ({ transform: `rotate(${r}deg)`, transformOrigin: '402px 892px' })), 500);
    if (z.motteDrin && !z.motteHoch && !z.busy) {
      z.motteHoch = true;
      const lauf = z.lauf;
      ctx.ton('plopp');
      zeig(q(ctx, 'spaeher'), false);
      fahre(ctx, q(ctx, 'tonnendeckel'), { x: 420, y: 480, rot: 24 }, 260);
      ctx.arm(motte, 'l', 140);
      ctx.arm(motte, 'r', 140);
      fahre(ctx, motte, ORT.tonneOben, 300, 'cubic-bezier(.2,.9,.3,1.5)');
      ctx.say(motte, 'Kuckuck! … Ach, noch nicht mein Auftritt?', { ms: 2100 }).then(() => {
        if (z.lauf !== lauf || z.busy || !z.motteDrin) return;
        fahre(ctx, motte, ORT.tonneUnten, 300);
        fahre(ctx, q(ctx, 'tonnendeckel'), ORT.deckelAuf, 360);
        ctx.later(340, () => { if (z.lauf === lauf && z.motteDrin) { zeig(q(ctx, 'spaeher'), true); z.motteHoch = false; } });
      });
    } else {
      ctx.ton('tropfen');
      ctx.fx.steigen(402, 696, { n: 10, farbe: '#b8f06a', r: 11, breite: 44, dauer: 1500 });
    }
  });
}

CS.station('s5', {
  init(ctx) {
    ctx.z = {
      phase: 0, lauf: 0, nadel: -76, nadelIst: -76, dunkel: 0, dunkelIst: 0,
      paddel: { ist: PADDEL.ruhe.map(a => a.slice()), soll: PADDEL.ruhe }
    };
    baueRoentgen(ctx);
    ctx.bewege(q(ctx, 'maus'), { x: 1086, y: 964, s: 1 }, 0);
    stand(ctx, 0);
    leben(ctx);

    ctx.klick('quittieren', () => { if (!ctx.z.busy) quittieren(ctx); });
    ctx.klick('oeffnen', () => { if (!ctx.z.busy) oeffnen(ctx); });
    ctx.halten('laden', { start: () => ladeStart(ctx), ende: () => ladeEnde(ctx) });
    ctx.klick('adrian', () => { if (!ctx.z.busy) bringeAdrian(ctx); });
    ctx.klick('troesten', () => { if (!ctx.z.busy) troesten(ctx); });
    ctx.klick('zuiset', () => { if (!ctx.z.busy) zuIset(ctx); });
    ctx.klick('faecheln', () => faecheln(ctx));
    ctx.klick('milch', () => milch(ctx));
    ctx.klick('kragen', () => { if (!ctx.z.busy) kragenPlatzt(ctx); });
    ctx.klick('herzen', () => { herzregen(ctx); ctx.say('iset', ctx.zufall(['Mein Galan!', 'Ihr dürft mir jetzt Luft zufächeln.', 'Bis später, ich putze mich heraus.']), { ms: 2200 }); });
    entdeckungen(ctx);
  },

  enter(ctx) {
    const z = ctx.z;
    if (z.begruesst || z.phase !== 0 || z.busy) return;
    z.begruesst = true;
    ctx.later(1100, () => {
      if (z.phase === 0 && !z.busy) ctx.say('bote', 'Lieferung für einen gewissen Viktor von Falkenstein?', { ms: 3400 });
    });
  },

  leave(ctx) {
    if (ctx.z.laedt) { ctx.z.lade = 0; ladeEnde(ctx); }
  },

  demo(ctx) {
    starte(ctx, 3);
    const z = ctx.z;
    z.stoss = 9;
    z.dunkel = z.dunkelIst = 0.16;
    z.nadel = 66;
    q(ctx, 'volt').textContent = '3000 V';
    einspieler(ctx, '„Lauf wie ein Ägypter“', 0);
    ctx.fx.blitz('#e6fbff');
    baender(ctx, ORT.isetVorn.x, ORT.isetVorn.y);
    ctx.say('iset', 'Wer wagt es, meinen tausendjährigen Schlaf zu stören?', { ms: 6000 });
    ctx.later(500, () => ctx.fx.konfetti(830, 330, { n: 90, farben: ['#f7dc96', '#e8bd4e', '#4fd0c0', '#fff3cf'], dauer: 3000 }));
    ctx.later(1450, () => {
      ctx.fx.funken(625, 400, { n: 30, farbe: '#bff4ff' });
      ctx.fx.funken(975, 400, { n: 30, farbe: '#ffe27a' });
      ctx.fx.steigen(552, 760, { n: 12, farbe: '#ffe9a0', r: 10, breite: 110, dauer: 2200 });
    });
  }
});
