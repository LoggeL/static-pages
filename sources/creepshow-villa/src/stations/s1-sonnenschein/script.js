/* Station I: Waisenhaus „Haus Sonnenschein“ – sechs Bilder von der Gewitternacht bis zum Abschied. */
const NS = 'http://www.w3.org/2000/svg';

const KNOPF = ['Spieluhr aufziehen', 'Im Büro lauschen', 'Weiterlesen …', '„Clara?“', 'Sonne aufgehen lassen', 'Es kommt Besuch …', 'Noch eine Nacht'];
const BILD = [
  'Nacht im Haus Sonnenschein. Zieh die Spieluhr auf!',
  'Bild 2 von 6: Schniebli bekommt spät noch Besuch.',
  'Bild 3 von 6: Clara liest vor, Mia will kämpfen.',
  'Bild 4 von 6: Kurze Ruhe. Mia hat eine Frage.',
  'Bild 5 von 6: Gleich wird es hell.',
  'Bild 6 von 6: Schritte auf dem Flur …',
  'Das Waisenhaus ist leer. Nächster Halt: Villa Falkenstein!'
];
const FRAGEN = ['doch', 'schlag', 'stoss', 'schwur', 'wanzen', 'miamit'];

const SITZ = { clara: { x: 478, y: 906, s: 1 }, mia: { x: 874, y: 868, s: 1.05 } };
const SCHLAF = { clara: { x: 478, y: 1052, s: 1 }, mia: { x: 874, y: 978, s: 1.05 } };
const DRUSILLA = { x: 776, y: 650, s: 0.74 };
const FORT = 1790;

const KEKS_ORTE = { 1: [398, 468], 2: [940, 91], 3: [884, 535], 4: [390, 736], 5: [945, 916] };
const KEKS_BILD = '<circle r="17" fill="#c98a45" stroke="#7a4a22" stroke-width="2.5"/><circle cx="-3" cy="-2" r="13" fill="#dca05a"/><circle cx="-7" cy="-5" r="2.4" fill="#4a2612"/><circle cx="5" cy="-8" r="2.4" fill="#4a2612"/><circle cx="8" cy="4" r="2.4" fill="#4a2612"/><circle cx="-3" cy="7" r="2.4" fill="#4a2612"/>';

/* ================= Werkzeug ================= */
const svgNeu = (eltern, art, attr = {}) => {
  const n = document.createElementNS(NS, art);
  for (const k in attr) n.setAttribute(k, attr[k]);
  eltern.appendChild(n);
  return n;
};
const klasse = (ctx, wahl, name, an = true) => { const n = ctx.$(wahl); if (n) n.classList.toggle(name, an); };

function kurz(ctx, wahl, name, ms) {
  const n = ctx.$(wahl);
  if (!n) return;
  n.classList.remove(name);
  n.getBoundingClientRect();
  n.classList.add(name);
  ctx.later(ms, () => n.classList.remove(name));
}

function sag(ctx, wer, text, opt = {}) {
  const ms = opt.ms || Math.max(1500, 800 + text.length * 41);
  return ctx.say(wer, text, Object.assign({}, opt, { ms }));
}
const ruf = (ctx, wer, text, opt = {}) => sag(ctx, wer, text, Object.assign({ art: 'rufen' }, opt));
const geist = (ctx, text, opt = {}) => sag(ctx, 'drusilla', text, Object.assign({ art: 'geist' }, opt));

/** Figur sofort in eine Ebene stellen. */
function stell(ctx, name, ebene, pos, opt = {}) {
  const g = ctx.el(name);
  ctx.$(ebene).appendChild(g);
  g.classList.remove('geht', 'tanzt', 'zittert', 'redet');
  g.style.display = '';
  ctx.bewege(g, Object.assign({ rot: 0 }, pos), 0);
  g.getBoundingClientRect();
  if (opt.kostuem !== undefined && (g.dataset.kostuem || '') !== opt.kostuem) ctx.kostuem(g, opt.kostuem);
  ctx.mood(g, opt.mood || 'neutral');
  ['l', 'r'].forEach(s => {
    ctx.halt(g, s, '');
    const h = g.querySelector(`.fig-arm--${s} .fig-halt`);
    if (h) h.setAttribute('transform', `translate(${s === 'l' ? -68 : 68} -164)`);
  });
  ctx.arm(g, 'l', opt.l || 0);
  ctx.arm(g, 'r', opt.r || 0);
  if (opt.flip !== undefined) ctx.flip(g, opt.flip);
  return g;
}

/** Wie stell(), aber mit weichem Einblenden (Wechsel Bett <-> Fußboden). */
function wechsel(ctx, name, ebene, pos, opt) {
  const g = stell(ctx, name, ebene, pos, opt);
  if (!ctx.ruhig && g.animate) g.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380 });
  return g;
}

/** Stock in die Hand, schräg gehalten. */
function stock(ctx, name, seite, dreh) {
  const g = ctx.el(name);
  ctx.halt(g, seite, 'stock');
  const h = g.querySelector(`.fig-arm--${seite} .fig-halt`);
  const ast = 'M0 22 Q-3 -60 4 -158 M2 -92 l24 -28';
  h.innerHTML = `<path d="${ast}" fill="none" stroke="#2a1408" stroke-width="19" stroke-linecap="round"/><path d="${ast}" fill="none" stroke="#c8945a" stroke-width="12" stroke-linecap="round"/><path d="M-1 14L-1 -18" stroke="#a3213a" stroke-width="15" stroke-linecap="round"/>`;
  h.setAttribute('transform', `translate(${seite === 'l' ? -68 : 68} -164) rotate(${dreh})`);
}

function handInhalt(ctx, name, seite, markup) {
  const h = ctx.el(name).querySelector(`.fig-arm--${seite} .fig-halt`);
  if (h) h.innerHTML = markup;
}

function ding(ctx, markup, x, y, ebene = '#s1-effekte') {
  const aussen = svgNeu(ctx.$(ebene), 'g', {});
  aussen.innerHTML = markup;
  aussen.style.transform = `translate(${x}px, ${y}px)`;
  return aussen;
}

/** Wirft ein kleines Ding im Bogen von a nach b. */
function wurf(ctx, markup, a, b, ms = 700, hoehe = 150, bleibt = false) {
  const n = ding(ctx, markup, b[0], b[1]);
  if (!ctx.ruhig && n.animate) {
    n.animate([
      { transform: `translate(${a[0]}px, ${a[1]}px) rotate(0deg)` },
      { transform: `translate(${(a[0] + b[0]) / 2}px, ${Math.min(a[1], b[1]) - hoehe}px) rotate(200deg)`, offset: 0.5 },
      { transform: `translate(${b[0]}px, ${b[1]}px) rotate(360deg)` }
    ], { duration: ms, easing: 'ease-in-out' });
  }
  if (!bleibt) ctx.later(ms, () => n.remove());
  return n;
}

/* ---------- Münzen ---------- */
const MUENZE = '<circle r="14" fill="#f2c14a" stroke="#7a4e12" stroke-width="2.5"/><circle r="9" fill="none" stroke="#a8741e" stroke-width="2"/><path d="M0 -5l1.5 3.5 3.8.4 -2.9 2.5 .9 3.8 -3.3 -2 -3.3 2 .9 -3.8 -2.9 -2.5 3.8 -.4Z" fill="#fff0b0"/>';

function muenzRegen(ctx, anzahl, x0 = 1010, x1 = 1270) {
  if (ctx.ruhig) return muenzReste(ctx);
  const lage = ctx.$('#s1-effekte');
  const teile = Array.from({ length: anzahl }, () => {
    const g = svgNeu(lage, 'g', { class: 's1-muenze' });
    g.innerHTML = MUENZE;
    const p = { g, x: x0 + Math.random() * (x1 - x0), y: -40 - Math.random() * 520, v: 100 + Math.random() * 200, ph: Math.random() * 6, boden: 918 + Math.random() * 62, spruenge: 0, ruht: false };
    g.setAttribute('transform', `translate(${p.x} ${p.y})`);
    return p;
  });
  let zaehl = 0;
  const stopp = ctx.loop(dt => {
    let offen = 0;
    teile.forEach(p => {
      if (p.ruht) return;
      offen++;
      p.v += 1500 * dt; p.y += p.v * dt; p.ph += dt * 9;
      if (p.y >= p.boden) {
        p.y = p.boden;
        if (p.spruenge++ < 1) { p.v = -p.v * 0.28; if (zaehl++ % 6 === 0) ctx.ton('kling'); } else p.ruht = true;
      }
      p.g.setAttribute('transform', p.ruht
        ? `translate(${p.x} ${p.y}) rotate(${(p.ph * 20) % 24 - 12}) scale(1 .42)`
        : `translate(${p.x} ${p.y}) scale(${Math.cos(p.ph).toFixed(2)} 1)`);
    });
    if (!offen) stopp();
  });
}

function muenzReste(ctx) {
  [[1060, 962], [1088, 975], [1102, 955], [1150, 968], [1166, 950], [1190, 978], [1212, 962], [1132, 982], [1034, 980]].forEach(([x, y]) => {
    const g = svgNeu(ctx.$('#s1-effekte'), 'g', { class: 's1-muenze', transform: `translate(${x} ${y}) rotate(${(x % 20) - 10}) scale(1 .42)` });
    g.innerHTML = MUENZE;
  });
}

function rauchring(ctx, x, y) {
  if (ctx.ruhig) return;
  const g = svgNeu(ctx.$('#s1-effekte'), 'g', { transform: `translate(${x} ${y})` });
  const k = svgNeu(g, 'ellipse', { rx: 11, ry: 7, fill: 'none', stroke: '#e4dcf0', 'stroke-width': 4 });
  k.animate([
    { transform: 'translate(0px, 0px) scale(.5)', opacity: 0.9 },
    { transform: `translate(${(Math.random() - 0.3) * 60}px, -190px) scale(2.8)`, opacity: 0 }
  ], { duration: 2400, easing: 'ease-out' }).onfinish = () => g.remove();
}

/* ---------- Bettwanzen ---------- */
const WANZE = '<path d="M-9 -6l-6 -6M-1 -7l-1 -8M7 -6l5 -7M-9 6l-6 6M-1 7l-1 8M7 6l5 7" stroke="#120818" stroke-width="2.5" fill="none" stroke-linecap="round"/><ellipse rx="12" ry="8.5" fill="#1a0c22" stroke="#b89ad8" stroke-width="1.5"/><circle cx="-13" r="5" fill="#1a0c22" stroke="#b89ad8" stroke-width="1.2"/><circle cx="-15" cy="-2" r="1.4" fill="#ff6a6a"/><path d="M-4 0H12" stroke="#6a4a8a" stroke-width="1.5"/>';

function wanzen(ctx) {
  const lage = ctx.$('#s1-krabbeln');
  lage.textContent = '';
  const karl = ctx.pos('karl'), bruno = ctx.pos('bruno');
  const ziele = [
    [karl.x, karl.y], [karl.x - 40, karl.y - 120], [karl.x + 34, karl.y - 238], [karl.x - 36, karl.y - 240], [karl.x + 20, karl.y - 60],
    [bruno.x, bruno.y], [bruno.x + 36, bruno.y - 130], [bruno.x - 42, bruno.y - 240], [bruno.x + 12, bruno.y - 72]
  ];
  const tiere = Array.from({ length: 24 }, (_, i) => {
    const g = svgNeu(lage, 'g', {});
    g.innerHTML = WANZE;
    const z = ziele[i % ziele.length];
    return { g, x: ctx.ruhig ? z[0] + (i % 5) * 14 - 28 : 380 + Math.random() * 270, y: ctx.ruhig ? z[1] + (i % 3) * 14 - 14 : 880 + Math.random() * 100, zx: z[0] + (Math.random() - 0.5) * 70, zy: z[1] + (Math.random() - 0.5) * 36 + (i % ziele.length === 2 || i % ziele.length === 3 || i % ziele.length === 7 ? -26 : 0), v: 150 + Math.random() * 190, ph: Math.random() * 9, start: Math.random() * 0.8 };
  });
  let t = 0;
  ctx.loop(dt => {
    t += dt;
    tiere.forEach(p => {
      if (t < p.start) { p.g.setAttribute('transform', `translate(-100 -100)`); return; }
      const dx = p.zx - p.x, dy = p.zy - p.y, d = Math.hypot(dx, dy);
      p.ph += dt * 14;
      if (d > 12) { p.x += (dx / d) * p.v * dt + Math.sin(p.ph) * 1.6; p.y += (dy / d) * p.v * dt + Math.cos(p.ph * 0.8) * 1.6; } else { p.x += Math.sin(p.ph) * 1.1; p.y += Math.cos(p.ph * 1.3) * 1.1; }
      const w = d > 12 ? Math.atan2(dy, dx) * 180 / Math.PI + 180 : Math.sin(p.ph * 0.4) * 60;
      p.g.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${w.toFixed(0)}) scale(1.05)`);
    });
  });
}

/* ================= Bühnenzustände ================= */
function morgenradius(ctx, r) {
  ctx.$('.s1-morgenkreis').setAttribute('r', r);
}
function sonnenaufgang(ctx) {
  const ring = ctx.$('.s1-morgenring');
  let t = 0;
  return new Promise(res => {
    const stopp = ctx.loop(dt => {
      t += dt;
      const a = Math.min(1, t / (ctx.ruhig ? 0.05 : 3.4));
      const e = a < 0.5 ? 4 * a * a * a : 1 - Math.pow(-2 * a + 2, 3) / 2;
      const r = 1550 * e;
      morgenradius(ctx, r);
      ring.setAttribute('r', r);
      ring.setAttribute('opacity', ctx.ruhig ? 0 : (Math.sin(Math.PI * a) * 0.7).toFixed(2));
      if (a >= 1) { stopp(); res(); }
    });
  });
}

function tuer(ctx, offen) {
  klasse(ctx, '.s1-tuer', 's1-offen', offen);
}
function lauern(ctx, an) {
  klasse(ctx, '.s1-tuer-ganz', 's1-lauert', an);
}
function kerze(ctx, an) {
  klasse(ctx, '.s1-kerze', 's1-aus', !an);
  klasse(ctx, '.s1-schein', 's1-aus', !an);
}
function drusillaDa(ctx, da) {
  const d = ctx.el('drusilla');
  d.style.display = da ? '' : 'none';
  klasse(ctx, '.s1-drusilla-halo', 's1-halo-weg', !da);
}
function schattenspiel(ctx, art) {
  const s = ctx.$('.s1-schattenspiel');
  s.classList.remove('s1-an', 's1-marsch');
  s.querySelector('.s1-einer').textContent = art === 'marsch' ? '… zum Tor hinaus!' : 'Einer für alle!';
  if (!art) return;
  s.getBoundingClientRect();
  s.classList.add('s1-an');
  if (art === 'marsch') s.classList.add('s1-marsch');
}

function kekseZeigen(ctx) {
  const z = ctx.z;
  ctx.$$('.s1-keks').forEach(k => k.classList.toggle('s1-weg', z.kekse.has(k.dataset.keks)));
  ctx.$('.s1-dosentext').textContent = `${z.kekse.size} / 5`;
}

/** Stellt den Anfang von Bild n her (zugleich das Ende von Bild n-1). */
function setze(ctx, n) {
  const svg = ctx.svg, z = ctx.z;
  z.frage = null; z.haelt = false;
  svg.classList.add('s1-sofort');
  svg.classList.toggle('s1-tag', n >= 5);
  morgenradius(ctx, n >= 5 ? 1550 : 0);
  ctx.$('.s1-morgenring').setAttribute('opacity', 0);
  ctx.licht(n === 4 ? 'nacht' : 'normal');
  ['#s1-effekte', '#s1-krabbeln', '#s1-muenzen-boden'].forEach(s => (ctx.$(s).textContent = ''));
  tuer(ctx, false); lauern(ctx, false); schattenspiel(ctx, null); kerze(ctx, n < 4);
  klasse(ctx, '.s1-verfolger', 's1-an', false);
  ['.s1-medaillon', '.s1-urkunde'].forEach(s => ctx.$(s).classList.remove('s1-an', 's1-voll'));
  ctx.$('.s1-monster').classList.remove('s1-auf', 's1-platzt');
  ctx.$('.s1-uhr').classList.remove('s1-rast');
  ctx.$('.s1-spieluhr').classList.remove('s1-spielt');
  ctx.$$('.s1-bettteil').forEach(b => b.classList.remove('s1-holpert'));
  ['#s1-bett-c', '#s1-bett-m'].forEach(s => { ctx.$(s).classList.remove('s1-rollt'); ctx.bewege(ctx.$(s), { x: n >= 6 ? -1150 : 0, y: 0 }, 0); });
  klasse(ctx, '.s1-attrappe', 's1-weg', n !== 0);
  klasse(ctx, '.s1-attrappe-kopf', 's1-weg', n !== 0);
  klasse(ctx, '.s1-bettkekse', 's1-weg', n === 0 || n >= 5);
  klasse(ctx, '.s1-buch', 's1-weg', n >= 3);

  // alle Nebenfiguren in die Kulisse
  ['karl', 'bruno', 'suzie', 'adrian', 'schniebli'].forEach((f, i) => stell(ctx, f, '#s1-vorne', { x: FORT, y: 926 + i * 2, s: 1 }, { mood: f === 'schniebli' ? 'boese' : 'neutral' }));
  stell(ctx, 'drusilla', '#s1-ebene-treppe', DRUSILLA, { mood: 'schlau', r: n === 6 ? 140 : 0 });
  drusillaDa(ctx, n <= 3 || n === 6);

  if (n === 0) {
    stell(ctx, 'clara', '#s1-in-c', SITZ.clara, { kostuem: 'nacht', mood: 'froh', l: -8, r: -8 });
    stell(ctx, 'mia', '#s1-vorne', { x: FORT, y: 930, s: 1.05 }, { kostuem: 'nacht' });
  } else if (n === 1 || n === 2) {
    stell(ctx, 'clara', '#s1-in-c', SITZ.clara, { kostuem: 'nacht', mood: 'froh', l: -8, r: -8 });
    stell(ctx, 'mia', '#s1-in-m', SITZ.mia, { kostuem: 'nacht', mood: 'froh' });
    if (n === 2) muenzReste(ctx);
  } else if (n === 3) {
    stell(ctx, 'clara', '#s1-in-c', { x: 462, y: 906, s: 1 }, { kostuem: 'nacht', mood: 'lieb' });
    stell(ctx, 'mia', '#s1-in-c', { x: 574, y: 872, s: 1.02 }, { kostuem: 'nacht', mood: 'sorge' });
  } else if (n === 4) {
    stell(ctx, 'clara', '#s1-in-c', SCHLAF.clara, { kostuem: 'nacht', mood: 'schlaf' });
    stell(ctx, 'mia', '#s1-in-m', SCHLAF.mia, { kostuem: 'nacht', mood: 'schlaf' });
  } else if (n === 5) {
    stell(ctx, 'clara', '#s1-vorne', { x: 580, y: 928, s: 0.98 }, { kostuem: 'nacht', mood: 'schlau' });
    stell(ctx, 'mia', '#s1-in-m', SITZ.mia, { kostuem: 'nacht', mood: 'sorge' });
    stell(ctx, 'bruno', '#s1-vorne', { x: 736, y: 930, s: 1.03 }, { mood: 'wut' });
    stell(ctx, 'karl', '#s1-vorne', { x: 1010, y: 930, s: 1 }, { mood: 'staunen' });
    stell(ctx, 'suzie', '#s1-vorne', { x: 1140, y: 934, s: 1.02 }, { mood: 'froh' });
  } else {
    stell(ctx, 'clara', '#s1-vorne', { x: FORT, y: 928, s: 0.98 }, { kostuem: '' });
    stell(ctx, 'mia', '#s1-vorne', { x: FORT, y: 930, s: 1.05 }, { kostuem: '' });
  }
  kekseZeigen(ctx);
  svg.getBoundingClientRect();
  svg.classList.remove('s1-sofort');
}

/* ---------- Knöpfe ---------- */
function knoepfe(ctx) {
  const z = ctx.z;
  const b = ctx.$('[data-aktion="weiter"]');
  b.textContent = z.laeuft ? 'Überspringen ⏭' : KNOPF[z.bild];
  b.classList.toggle('cs-knopf--haupt', !z.laeuft);
  b.classList.toggle('s1-ueberspringen', z.laeuft);
  FRAGEN.forEach(a => (ctx.$(`[data-aktion="${a}"]`).hidden = z.frage !== a));
  ctx.$('[data-aktion="wetter"]').textContent = ctx.svg.classList.contains('s1-tag') ? 'Vogelkonzert' : 'Gewitter!';
}

/** Wartet, bis der Regieknopf gedrückt wird. */
function warte(ctx, aktion, status) {
  ctx.z.frage = aktion;
  knoepfe(ctx);
  ctx.status(status);
  return new Promise(res => {
    ctx.z.antwort = () => { ctx.z.antwort = null; ctx.z.frage = null; knoepfe(ctx); ctx.status(''); res(); };
  });
}

/* ================= Die sechs Bilder ================= */

async function bildMundraub(ctx) {
  ctx.status('Die Spieluhr spielt …');
  klasse(ctx, '.s1-spieluhr', 's1-spielt');
  ctx.ton('spieluhr');
  ctx.fx.steigen(716, 726, { zeichen: '♪', farbe: '#f7dc96', n: 9, r: 11, breite: 56, dauer: 2600 });
  await ctx.wait(2300);
  gewitter(ctx);
  ctx.mood('clara', 'schreck');
  await ctx.wait(900);
  await geist(ctx, 'Bevor wir zum Familienanwesen fahren, besuchen wir das Waisenhaus „Haus Sonnenschein“. Auch dort soll Familie von uns sein …', { ms: 4600 });
  klasse(ctx, '.s1-spieluhr', 's1-spielt', false);
  ctx.mood('clara', 'staunen');
  ctx.status('Schritte! Jemand kommt.');
  lauern(ctx, true); ctx.ton('knarren');
  await ctx.wait(700);
  tuer(ctx, true); lauern(ctx, false);

  const mia = stell(ctx, 'mia', '#s1-vorne', { x: 1660, y: 930, s: 1.05 }, { mood: 'schreck', r: 50 });
  const sch = stell(ctx, 'schniebli', '#s1-vorne', { x: 1780, y: 928, s: 1 }, { mood: 'wut', l: 38 });
  mia.classList.add('zittert');
  await Promise.all([ctx.geh(mia, 1035, 1700), ctx.geh(sch, 1180, 1700)]);
  await ruf(ctx, sch, 'Du dreckiges Gör! Einfach in die Küche einzubrechen?');
  mia.classList.remove('zittert');
  ctx.mood(mia, 'traurig');
  await sag(ctx, mia, 'Aber ich hatte Hunger.');
  haare(ctx);
  await ruf(ctx, sch, 'Hunger? Ihr fresst mir noch die Haare vom Kopf!');

  const clara = wechsel(ctx, 'clara', '#s1-vorne', { x: 560, y: 928, s: 0.98 }, { kostuem: 'nacht', mood: 'wut' });
  klasse(ctx, '.s1-buch', 's1-weg', true);
  await ctx.geh(clara, 735, 700);
  ctx.arm(clara, 'r', 36);
  await ruf(ctx, clara, 'Lassen Sie sie los!');
  ctx.arm(sch, 'l', 0);
  await sag(ctx, clara, 'Ihnen geht es doch nur darum, mit dem Waisenhaus reich zu werden!');
  ctx.arm(sch, 'r', 130);
  await ruf(ctx, sch, 'Undankbares Balg! In einem Monat bist du volljährig, dann verschwindest du hier!');
  ctx.ton('boom'); ctx.fx.beben(9);
  ctx.arm(sch, 'r', 70);
  ctx.bewege(mia, { x: 905, rot: -9 }, 260, 'ease-out').then(() => ctx.bewege(mia, { rot: 0 }, 300));
  await ruf(ctx, sch, 'Und jetzt schlaft!');
  ctx.arm(sch, 'r', 0);
  await ctx.geh(sch, 1760, 1100);
  tuer(ctx, false); ctx.ton('knarren');
  ctx.arm(clara, 'r', 34); ctx.mood(clara, 'sorge'); ctx.mood(mia, 'neutral');
  await sag(ctx, clara, 'Mia, geht es dir gut?');
  ctx.mood(mia, 'froh');
  await sag(ctx, mia, 'Klar. Es wäre fast gut gegangen, aber Schniebli hat mich beim Rausgehen ertappt.');

  wechsel(ctx, 'clara', '#s1-in-c', SITZ.clara, { mood: 'staunen', l: -8, r: -8 });
  klasse(ctx, '.s1-buch', 's1-weg', false);
  ctx.fx.rauch(872, 740, { n: 9, farbe: '#d8d0e8', r: 40, dauer: 900 });
  ctx.ton('plopp');
  klasse(ctx, '.s1-attrappe', 's1-weg', true);
  klasse(ctx, '.s1-attrappe-kopf', 's1-weg', true);
  wechsel(ctx, 'mia', '#s1-in-m', SITZ.mia, { mood: 'neutral' });
  await sag(ctx, 'clara', 'Der ist doch so spät sonst nie mehr wach.');
  lauern(ctx, true);
  await sag(ctx, 'mia', 'In seinem Büro brannte noch Licht. Und er war nicht allein.');
  ctx.mood('clara', 'sorge');
  await sag(ctx, 'clara', 'Seltsam.');
  lauern(ctx, false);
  ctx.mood('mia', 'schlau');
  await sag(ctx, 'mia', 'Aber weil er mich erst beim Rausgehen ertappt hat …');
  ctx.arm('mia', 'l', 120); ctx.arm('mia', 'r', 120); ctx.mood('mia', 'froh'); ctx.mood('clara', 'staunen');
  ctx.ton('fanfare');
  for (let i = 0; i < 9; i++) ctx.later(i * 90, () => wurf(ctx, KEKS_BILD, [874, 700], [790 + Math.random() * 170, 790 + Math.random() * 40], 800, 190 + Math.random() * 130));
  ctx.later(1500, () => klasse(ctx, '.s1-bettkekse', 's1-weg', false));
  await sag(ctx, 'mia', '… habe ich die hier mitnehmen können!');
  ctx.arm('mia', 'l', 0); ctx.arm('mia', 'r', 0);
  ctx.mood('clara', 'froh');
  await sag(ctx, 'clara', 'Du bist wirklich gerissen.');
}

async function bildHandel(ctx) {
  ctx.status('Clara und Mia knabbern. Nebenan wird verhandelt …');
  lauern(ctx, true); ctx.ton('knarren');
  await ctx.wait(900);
  tuer(ctx, true); lauern(ctx, false);
  const adr = stell(ctx, 'adrian', '#s1-vorne', { x: 1700, y: 926, s: 1 }, { mood: 'froh', flip: true });
  const sch = stell(ctx, 'schniebli', '#s1-vorne', { x: 1880, y: 932, s: 1 }, { mood: 'froh' });
  ctx.halt(sch, 'r', 'zigarre'); ctx.arm(sch, 'r', 8);
  klasse(ctx, '.s1-verfolger', 's1-an', true);
  await Promise.all([ctx.geh(adr, 998, 1600), ctx.geh(sch, 1148, 1600)]);
  ctx.every(850, () => { const p = ctx.pos(sch); if (p.x < 1500) rauchring(ctx, p.x + 114, p.y - 200); });

  await sag(ctx, sch, 'Entschuldigen Sie, ich musste noch ein Kind zu Bett bringen.');
  await sag(ctx, adr, 'Die Fürsorge für die Kinder hat natürlich oberste Priorität.');
  kurz(ctx, '.s1-schild', 's1-wackelt', 2400);
  await sag(ctx, sch, 'Fürsorge … wird im „Haus Sonnenschein“ GANZ großgeschrieben!');
  await sag(ctx, adr, 'Im Namen des Grafen Thaddäus von Falkenstein suche ich verschollene Verwandte. Und siehe da: Ich wurde fündig!');
  ctx.mood(sch, 'schreck');
  await ruf(ctx, sch, 'Nein!', { ms: 900 });
  ctx.say(sch, 'Nein!', { art: 'rufen', bleibt: true });
  await warte(ctx, 'doch', 'Antworte als Dr. Düsterwald!');
  doch(ctx, 8);
  await ruf(ctx, adr, 'Doch!', { ms: 1100 });
  ctx.hush();
  ctx.mood(sch, 'staunen');
  await sag(ctx, sch, 'Ohhh, das ist ja interessant!');
  await sag(ctx, adr, 'Jetzt halten Sie sich fest:');
  ctx.arm(sch, 'l', 62);
  await ctx.bewege(sch, { x: 1114, rot: -5 }, 350);
  await sag(ctx, adr, 'In Ihrem Waisenhaus lebt eine Enkelin des Grafen!');
  ctx.mood(sch, 'schreck');
  await ruf(ctx, sch, 'Nein!', { ms: 900 });
  ctx.say(sch, 'Nein!', { art: 'rufen', bleibt: true });
  await warte(ctx, 'doch', 'Noch einmal, mit Nachdruck!');
  doch(ctx, 18);
  await ruf(ctx, adr, 'Doch!', { ms: 1100 });
  ctx.hush();
  ctx.bewege(sch, { x: 1148, rot: 0 }, 350);
  ctx.mood(sch, 'traurig');
  ctx.arm(sch, 'l', 138);
  handInhalt(ctx, 'schniebli', 'l', '<path d="M-20 -10Q-4 -34 22 -12L14 26L4 10L-4 30L-14 12Z" fill="#fff" stroke="#8a80a8" stroke-width="2.5"/>');
  ctx.fx.steigen(1180, 600, { farbe: '#9ad0ff', r: 7, n: 8, breite: 50, dauer: 1500 });
  await sag(ctx, sch, '(schnief) Welch anrührende Familientragödie!');
  ctx.halt(sch, 'l', ''); ctx.arm(sch, 'l', 0);
  await sag(ctx, adr, 'Der Graf wird dem Haus natürlich eine großzügige Spende zukommen lassen.');
  ctx.mood(sch, 'schlau');
  muenzRegen(ctx, 8);
  await sag(ctx, sch, 'Ich war ja in den Jahren bisher sehr …');
  await sag(ctx, adr, 'Fürsorglich?');
  ctx.mood(sch, 'froh');
  await ruf(ctx, sch, 'Fürsorglich! Das habe ich gesucht!');
  await sag(ctx, adr, 'Dann hole ich das Kind morgen früh ab.');
  ctx.arm(sch, 'l', 24); ctx.arm(adr, 'l', 24);
  await warte(ctx, 'schlag', 'Besiegle das Geschäft!');
  // Händedruck (Adrian steht gespiegelt: sein linker Arm zeigt zu Schniebli)
  ctx.ton('klick');
  ctx.bewege(adr, { x: 996 }, 250);
  ctx.bewege(sch, { x: 1148 }, 250);
  let hoch = false;
  const schuettel = () => { hoch = !hoch; ctx.arm(sch, 'l', hoch ? 22 : 0); ctx.arm(adr, 'l', hoch ? 22 : 0); };
  for (let i = 0; i < 12; i++) ctx.later(i * 230, schuettel);
  muenzRegen(ctx, 90);
  ctx.fx.wort(960, 330, 'KA-CHING!', { groesse: 62, ms: 1700 });
  sch.classList.add('tanzt');
  await sag(ctx, sch, 'Es war mir eine Freude, mit Ihnen Geschäfte zu machen. Für das Wohl der Kinder natürlich!', { ms: 4200 });
  sch.classList.remove('tanzt');
  await ruf(ctx, adr, 'Für das Wohl der Kinder!');
  ctx.arm(sch, 'l', 0); ctx.arm(adr, 'l', 0);
  await Promise.all([ctx.geh(sch, 1780, 1300), ctx.geh(adr, 1700, 1500)]);
  tuer(ctx, false); ctx.ton('knarren');
  klasse(ctx, '.s1-verfolger', 's1-an', false);
  ctx.$('#s1-effekte').textContent = '';
  muenzReste(ctx);
}

function doch(ctx, muenzen) {
  ctx.hush();
  ctx.ton('boom');
  ctx.fx.wort(790, 500, 'DOCH!', { farbe: '#9df0c8', groesse: 84, ms: 1200 });
  ctx.fx.beben(8, 300);
  ctx.arm('adrian', 'r', 120);
  ctx.later(700, () => ctx.arm('adrian', 'r', 0));
  muenzRegen(ctx, muenzen);
}

async function bildDuell(ctx) {
  ctx.status('Clara liest die letzte Seite für heute.');
  ctx.mood('clara', 'froh'); ctx.mood('mia', 'staunen');
  kurz(ctx, '.s1-buch', 's1-blaettert', 1500);
  schattenspiel(ctx, 'marsch');
  await sag(ctx, 'clara', '„Und dann zogen Athos, Porthos und Aramis gemeinsam mit d’Artagnan zum Tor hinaus.“', { ms: 4400 });
  schattenspiel(ctx, null);
  await sag(ctx, 'clara', 'Und an dieser Stelle lesen wir morgen weiter.');
  await sag(ctx, 'mia', 'Ich würde auch gerne wie ein Musketier kämpfen können!');
  ctx.mood('clara', 'schlau');
  await sag(ctx, 'clara', 'Dann brauchst du zuerst einen Degen.');
  const mia = wechsel(ctx, 'mia', '#s1-vorne', { x: 930, y: 930, s: 1.12 }, { mood: 'froh', l: 140 });
  stock(ctx, 'mia', 'l', -140);
  ctx.ton('whoosh');
  ctx.fx.funken(850, 560, { n: 14 });
  await ruf(ctx, mia, 'Den hab ich!');
  await sag(ctx, 'clara', 'Der sieht aber etwas armselig aus, findest du nicht?');
  ctx.mood(mia, 'wut');
  await ruf(ctx, mia, 'Das ist eine Beleidigung! Ich fordere dich zum Duell!');
  await sag(ctx, 'clara', 'Na schön, wie du meinst.');
  klasse(ctx, '.s1-buch', 's1-weg', true);
  const clara = wechsel(ctx, 'clara', '#s1-vorne', { x: 560, y: 928, s: 0.98 }, { mood: 'schlau', r: 48, l: 28 });
  stock(ctx, 'clara', 'r', 108);
  ctx.arm(mia, 'l', 96); stock(ctx, 'mia', 'l', -146); ctx.arm(mia, 'r', 40);
  ctx.mood(mia, 'boese');
  schattenspiel(ctx, 'steh');
  ctx.ton('fanfare');
  await ruf(ctx, mia, 'En garde!', { ms: 1300 });

  const rufe = ['KLACK!', 'TOCK!', 'ZACK!', 'TOUCHÉ!'];
  const antworten = ['Nicht schlecht!', 'Hoppla!', 'Wo hast du das gelernt?', ''];
  let clX = 560;
  for (let i = 0; i < 4; i++) {
    await warte(ctx, 'stoss', `Mia greift an! Treffer: ${i} von 4`);
    ctx.hush();
    ctx.ton('whoosh');
    ctx.arm(mia, 'l', 112); ctx.arm(clara, 'r', i % 2 ? 78 : 22);
    ctx.mood(clara, i === 3 ? 'schreck' : 'staunen');
    await ctx.bewege(mia, { x: clX + 290 - i * 6, y: 930 - (i % 2) * 40, rot: -9 }, 220, 'ease-in');
    const tx = clX + 172, ty = 656 + (i % 3) * 18;
    ctx.ton('degen');
    ctx.fx.funken(tx, ty, { n: 30, farbe: '#fff3b0', kraft: 430 });
    ctx.fx.wort(tx + (i % 2 ? 70 : -40), 410 + (i % 2) * 40, rufe[i], { groesse: 54 + i * 7, ms: 900 });
    ctx.fx.beben(5 + i * 2, 280);
    clX -= 18;
    ctx.bewege(clara, { x: clX, rot: -4 - i }, 220);
    await ctx.wait(320);
    ctx.arm(mia, 'l', 96); ctx.arm(clara, 'r', 48);
    await ctx.bewege(mia, { x: clX + 370, y: 930, rot: 0 }, 300);
    ctx.mood(clara, 'schlau');
    if (antworten[i]) ctx.say(clara, antworten[i], { ms: 1100 });
  }
  // Clara geht zu Boden
  ctx.hush();
  ctx.ton('ko');
  ctx.mood(clara, 'ko'); ctx.halt(clara, 'r', ''); ctx.arm(clara, 'r', 150); ctx.arm(clara, 'l', 130);
  await ctx.bewege(clara, { x: 716, y: 914, rot: -80 }, 520, 'cubic-bezier(.6,0,.9,.6)');
  ctx.fx.rauch(480, 920, { n: 14, farbe: '#c8b8b0', r: 60 });
  ctx.fx.beben(14);
  ctx.$('#s1-vorne').appendChild(mia);
  mia.getBoundingClientRect();
  await ctx.bewege(mia, { x: 700, y: 690 }, 300, 'ease-out');
  ctx.arm(mia, 'l', 155); stock(ctx, 'mia', 'l', -155); ctx.arm(mia, 'r', 70); ctx.mood(mia, 'froh');
  await ctx.bewege(mia, { x: 590, y: 872 }, 260, 'ease-in');
  ctx.ton('fanfare'); ctx.ton('applaus');
  ctx.fx.konfetti(780, 200, { n: 90 });
  ctx.fx.wort(900, 330, 'SIEG!', { groesse: 90, ms: 1600 });
  ctx.status('Mia triumphiert!');
  await ctx.wait(1200);
  ctx.mood(clara, 'schreck');
  await sag(ctx, clara, 'Oh nein, habt Gnade mit mir. Verschont mich!');
  ctx.arm(mia, 'l', 30); stock(ctx, 'mia', 'l', -40); ctx.arm(mia, 'r', 0); ctx.mood(mia, 'lieb');
  await sag(ctx, mia, 'Musketier Mia ist überaus gütig. So will ich euch nichts tun.');
  ctx.mood(clara, 'froh');
  await sag(ctx, clara, 'Na, da habe ich ja nochmal Glück gehabt.');
  schattenspiel(ctx, null);
  wechsel(ctx, 'clara', '#s1-in-c', { x: 462, y: 906, s: 1 }, { mood: 'lieb' });
  wechsel(ctx, 'mia', '#s1-in-c', { x: 574, y: 872, s: 1.02 }, { mood: 'sorge' });
  await ctx.wait(700);
}

function schwoeren(ctx) {
  const l = ctx.$('.s1-hand--l'), r = ctx.$('.s1-hand--r'), bogen = ctx.$('.s1-fortschritt');
  const z = ctx.z;
  z.haelt = false;
  let p = 0, takt = 0;
  const male = () => {
    l.style.transform = `translate(${-48 * (1 - p)}px, 0px)`;
    r.style.transform = `translate(${48 * (1 - p)}px, 0px)`;
    bogen.setAttribute('stroke-dasharray', `${(p * 100).toFixed(1)} 100`);
    bogen.style.opacity = p > 0.005 ? 1 : 0;
  };
  male();
  return new Promise(res => {
    const stopp = ctx.loop(dt => {
      p = Math.max(0, Math.min(1, p + (z.haelt ? dt / 1.6 : -dt / 3.5)));
      if (z.haelt) {
        takt -= dt;
        if (takt <= 0) { takt = 0.6; ctx.ton('herz'); ctx.fx.steigen(775, 560, { zeichen: '♥', farbe: '#ff8ab0', n: 3, r: 10 + p * 8, breite: 130, dauer: 1400 }); }
      }
      male();
      if (p >= 1) { stopp(); z.haelt = false; res(); }
    });
  });
}

async function bildVersprechen(ctx) {
  ctx.status('Stille. Nur die Kerze knistert.');
  await ctx.wait(900);
  await sag(ctx, 'mia', 'Clara?', { ms: 1300 });
  ctx.mood('clara', 'froh');
  await sag(ctx, 'clara', 'Ja, Mia?', { ms: 1300 });
  await sag(ctx, 'mia', 'Wenn du in einem Monat weg bist, was wird dann aus mir?');
  ctx.mood('clara', 'sorge'); ctx.mood('mia', 'traurig');
  await sag(ctx, 'mia', 'Wer verscheucht dann Bruno und Karl, wenn sie mir wieder meine Ration abknöpfen?');
  await sag(ctx, 'clara', 'Ich … ich lass dich hier nicht zurück.');
  ctx.mood('mia', 'staunen');
  await sag(ctx, 'mia', 'Wie?', { ms: 1200 });
  ctx.mood('clara', 'lieb');
  await sag(ctx, 'clara', 'Ich werde ganz viel Geld verdienen und dich dann hier rausholen.');
  ctx.$('.s1-medaillon').classList.add('s1-an');
  ctx.ton('spieluhr');
  const warten = schwoeren(ctx);
  ctx.z.frage = 'schwur'; knoepfe(ctx);
  ctx.status('Halte den Knopf gedrückt, bis die kleinen Finger sich verhaken.');
  await warten;
  // erst „loslassen“ melden, dann ausblenden – sonst bliebe der Knopf innerlich gedrückt
  ctx.$('[data-aktion="schwur"]').dispatchEvent(new Event('blur'));
  ctx.z.frage = null; knoepfe(ctx); ctx.status('Versprochen ist versprochen.');
  ctx.$('.s1-medaillon').classList.add('s1-voll');
  ctx.ton('kling'); ctx.ton('fanfare');
  ctx.fx.funken(775, 420, { n: 46, farbe: '#ffd0e0', kraft: 640 });
  ctx.fx.konfetti(775, 360, { n: 70, farben: ['#ff8ab0', '#f7dc96', '#ffb0c8', '#fff'] });
  ctx.fx.wort(775, 650, 'Versprochen!', { farbe: '#ffc8da', groesse: 50, ms: 1700 });
  await ctx.wait(1800);
  ctx.$('.s1-medaillon').classList.remove('s1-an', 's1-voll');
  ctx.mood('mia', 'staunen');
  await sag(ctx, 'mia', 'Wirklich?', { ms: 1300 });
  ctx.mood('clara', 'froh');
  await sag(ctx, 'clara', 'Klar, ohne dich wäre es ganz schön langweilig.');
  ctx.mood('mia', 'lieb'); ctx.mood('clara', 'lieb');
  ctx.arm('mia', 'l', 108); ctx.arm('clara', 'r', 84);
  ctx.bewege('mia', { x: 540, rot: -9 }, 500);
  ctx.fx.steigen(505, 560, { zeichen: '♥', farbe: '#ff7aa4', n: 14, r: 12, breite: 90, dauer: 2600 });
  await sag(ctx, 'mia', 'Danke.');
  await ctx.wait(500);
  ctx.arm('mia', 'l', 0); ctx.arm('clara', 'r', 0); ctx.bewege('mia', { x: 574, rot: 0 }, 400);
  ctx.mood('clara', 'froh');
  await sag(ctx, 'clara', 'Aber jetzt müssen wir uns erstmal ausruhen.');
  wechsel(ctx, 'mia', '#s1-in-m', SITZ.mia, { mood: 'froh' });
  await ctx.wait(500);
  await ctx.bewege('mia', SCHLAF.mia, 900);
  await sag(ctx, 'mia', 'Gute Nacht.', { ms: 1300 });
  await ctx.bewege('clara', { x: SCHLAF.clara.x, y: SCHLAF.clara.y }, 900);
  await sag(ctx, 'clara', 'Gute Nacht.', { ms: 1300 });
  kerze(ctx, false); ctx.ton('whoosh');
  ctx.fx.rauch(664, 702, { n: 7, farbe: '#d8d0e8', r: 14, dauer: 1500 });
  ctx.mood('clara', 'schlaf'); ctx.mood('mia', 'schlaf');
  ctx.licht('nacht');
  ctx.status('Alles schläft. Fast alles.');
  await ctx.wait(1100);

  const d = ctx.el('drusilla');
  ctx.$('#s1-vorne').appendChild(d);
  d.getBoundingClientRect();
  klasse(ctx, '.s1-drusilla-halo', 's1-halo-weg', true);
  ctx.licht('normal');
  ctx.mood(d, 'lieb');
  await ctx.bewege(d, { x: 710, y: 952, s: 1.08 }, 1600);
  await geist(ctx, 'Ach, wie herzig! Da kann sich mein Ururenkel ja freuen: doch noch ein direkter Nachkomme.');
  ctx.mood(d, 'froh');
  await geist(ctx, 'Ich gehe schon einmal zum Anwesen vor. So wie ich meine Familie kenne …');
  ctx.mood(d, 'schlau'); ctx.arm(d, 'l', 140); ctx.arm(d, 'r', 140);
  gewitter(ctx);
  ctx.fx.wort(800, 300, 'CREEPSHOW!', { farbe: '#9df0c8', groesse: 88, ms: 2100 });
  await geist(ctx, '… wird das eine wahre Creepshow!');
  ctx.arm(d, 'l', 0); ctx.arm(d, 'r', 60);
  ctx.ton('whoosh');
  ctx.fx.steigen(710, 800, { farbe: '#9df0c8', n: 18, r: 12, breite: 140, dauer: 2000 });
  await ctx.bewege(d, { x: -240, y: 880, rot: -12 }, 2100);
  drusillaDa(ctx, false);
  ctx.licht('nacht');
}

async function bildMorgen(ctx) {
  ctx.status('Die Sonne geht auf.');
  await ctx.wait(500);
  ctx.licht('normal');
  ctx.svg.classList.add('s1-tag');
  knoepfe(ctx);
  ctx.$('.s1-uhr').classList.add('s1-rast');
  gezwitscher(ctx, 16);
  await ctx.wait(700);
  const hell = sonnenaufgang(ctx);
  ctx.later(1700, () => kraehen(ctx));
  await hell;
  ctx.fx.steigen(445, 450, { zeichen: '♪', farbe: '#fff0b0', n: 8, r: 11, breite: 90 });
  ctx.fx.rauch(664, 702, { n: 4, farbe: '#fff', r: 10 });
  ctx.mood('clara', 'neutral');
  await ctx.bewege('clara', SITZ.clara, 900);
  ctx.arm('clara', 'l', 155); ctx.arm('clara', 'r', 155); ctx.mood('clara', 'lieb');
  await ctx.wait(900);
  ctx.arm('clara', 'l', 0); ctx.arm('clara', 'r', 0); ctx.mood('clara', 'froh');
  await sag(ctx, 'clara', 'Guten Morgen. Hast du gut geschlafen?');
  ctx.mood('mia', 'schreck');
  await ctx.bewege('mia', SITZ.mia, 260);
  const monster = ctx.$('.s1-monster');
  monster.classList.add('s1-auf'); ctx.ton('boom'); ctx.fx.beben(7);
  ctx.el('mia').classList.add('zittert');
  await sag(ctx, 'mia', 'Ich hatte einen ganz schlimmen Alptraum! Ein riesiges, grünes Monster hat mich gefressen!');
  ctx.mood('clara', 'sorge');
  await sag(ctx, 'clara', 'Das klingt wirklich gruselig.');
  monsterPlatzt(ctx);
  ctx.el('mia').classList.remove('zittert'); ctx.mood('mia', 'neutral');
  await ctx.wait(500);

  ctx.status('Und da kommen die drei Plagen.');
  tuer(ctx, true); ctx.ton('trommel');
  const bruno = stell(ctx, 'bruno', '#s1-vorne', { x: 1720, y: 930, s: 1.03 }, { mood: 'boese' });
  const karl = stell(ctx, 'karl', '#s1-vorne', { x: 1850, y: 930, s: 1 }, { mood: 'boese' });
  const suzie = stell(ctx, 'suzie', '#s1-vorne', { x: 1980, y: 934, s: 1.02 }, { mood: 'schlau' });
  await Promise.all([ctx.geh(bruno, 736, 1100), ctx.geh(karl, 1010, 1000), ctx.geh(suzie, 1140, 1100)]);
  ctx.fx.beben(6);
  await sag(ctx, bruno, 'Na, sieh an, wer jetzt erst wach geworden ist.');
  await sag(ctx, suzie, 'Sie sieht richtig verheult aus. Na, schlecht geträumt?');
  ctx.arm(karl, 'l', 100);
  ctx.ton('schnapp');
  for (let i = 0; i < 3; i++) ctx.later(i * 120, () => wurf(ctx, KEKS_BILD, [826 + i * 14, 792], [ctx.pos(karl).x - 80, 745], 600, 120));
  klasse(ctx, '.s1-bettkekse', 's1-weg', true);
  ctx.later(850, () => { ctx.arm(karl, 'l', 135); handInhalt(ctx, 'karl', 'l', KEKS_BILD); });
  ctx.mood(karl, 'froh');
  await sag(ctx, karl, 'Und was haben wir denn da?');
  ctx.mood('mia', 'wut');
  await ruf(ctx, 'mia', 'He, das ist mein Vorrat!');
  ctx.mood(bruno, 'wut');
  await ruf(ctx, bruno, 'Falsch, das ist jetzt unser Vorrat!');
  ctx.ton('kichern');
  ctx.mood('mia', 'traurig');
  await sag(ctx, suzie, 'Keine Sorge, wir denken an dich, wenn wir sie uns schmecken lassen.');
  const clara = wechsel(ctx, 'clara', '#s1-vorne', { x: 500, y: 928, s: 0.98 }, { mood: 'wut' });
  await ctx.geh(clara, 580, 600);
  await ruf(ctx, clara, 'Lasst sie in Ruhe!');
  await sag(ctx, karl, 'Was mischst du dich jetzt wieder ein?');
  await sag(ctx, bruno, 'Fliegst du nicht eh bald raus? Dann kriege ich dein großes Bett.');
  ctx.mood(clara, 'schlau'); ctx.arm(clara, 'r', 55);
  await sag(ctx, clara, 'Dann viel Spaß. Aber passt auf die Bettwanzen auf.');
  ctx.mood(karl, 'sorge');
  ctx.say(karl, 'Was für Wanzen?', { bleibt: true });
  await warte(ctx, 'wanzen', 'Zeig es ihm!');
  ctx.hush();
  ctx.ton('zap');
  wanzen(ctx);
  ctx.arm(clara, 'r', 120); ctx.arm(clara, 'l', 70);
  ctx.later(800, () => { ctx.mood(karl, 'schreck'); karl.classList.add('zittert'); ctx.mood(bruno, 'schreck'); bruno.classList.add('zittert'); ctx.halt(karl, 'l', ''); ctx.arm(karl, 'l', 150); ctx.arm(karl, 'r', 150); });
  await sag(ctx, clara, 'Große, schwarze Wanzen, die Jungs in die Ohren kriechen, um ihr Gehirn zu fressen!', { ms: 4200 });
  ctx.arm(clara, 'r', 0); ctx.arm(clara, 'l', 0);
  await sag(ctx, clara, 'Wobei … bei euch würden sie wahrscheinlich nicht satt werden.');
  await sag(ctx, karl, 'Das verstehe ich nicht.');
  bruno.classList.remove('zittert'); ctx.mood(bruno, 'wut');
  await ruf(ctx, bruno, 'Sie hat uns beleidigt, du Idiot!');
  ctx.mood(suzie, 'froh'); ctx.ton('kichern');
  await sag(ctx, suzie, 'Naja, ein bisschen Recht hat sie schon.');
  karl.classList.remove('zittert'); ctx.arm(karl, 'l', 0); ctx.arm(karl, 'r', 0);
  ctx.$('#s1-krabbeln').textContent = '';
  tuer(ctx, false);
}

function monsterPlatzt(ctx) {
  const monster = ctx.$('.s1-monster');
  if (!monster.classList.contains('s1-auf')) return;
  monster.classList.remove('s1-auf');
  monster.classList.add('s1-platzt');
  ctx.later(400, () => monster.classList.remove('s1-platzt'));
  ctx.ton('plopp');
  ctx.fx.rauch(872, 540, { n: 22, farbe: '#9ae890', r: 100, dauer: 1200 });
  ctx.fx.wort(920, 420, 'PUFF!', { farbe: '#b8ff9a', groesse: 60, ms: 900 });
}

function urkundeZeigen(ctx, an) {
  ctx.$('.s1-urkunde').classList.toggle('s1-an', an);
}

async function bildAbschied(ctx) {
  ctx.status('Es klopft. Alle stramm!');
  ctx.ton('klick'); ctx.later(180, () => ctx.ton('klick'));
  tuer(ctx, true);
  const clara = ctx.el('clara'), bruno = ctx.el('bruno'), karl = ctx.el('karl'), suzie = ctx.el('suzie');
  const mia = wechsel(ctx, 'mia', '#s1-vorne', { x: 874, y: 940, s: 1.05 }, { mood: 'staunen' });
  const adr = stell(ctx, 'adrian', '#s1-vorne', { x: 1720, y: 924, s: 1 }, { mood: 'froh', flip: true });
  const sch = stell(ctx, 'schniebli', '#s1-vorne', { x: 1880, y: 928, s: 1 }, { mood: 'froh' });
  ctx.halt(sch, 'r', 'koffer'); ctx.arm(sch, 'r', 14);
  ctx.halt(adr, 'r', 'koffer'); ctx.arm(adr, 'r', 8);
  ctx.$('#s1-vorne').appendChild(mia);
  [bruno, karl, suzie].forEach(g => { ctx.mood(g, 'neutral'); ctx.arm(g, 'l', 0); ctx.arm(g, 'r', 0); ctx.halt(g, 'l', ''); });
  await Promise.all([
    ctx.geh(karl, 396, 1100), ctx.geh(bruno, 488, 800), ctx.geh(suzie, 580, 1100),
    ctx.geh(clara, 786, 900), ctx.geh(mia, { x: 678, y: 934 }, 900),
    ctx.geh(adr, 1048, 1500), ctx.geh(sch, 1182, 1500)
  ]);
  ctx.mood(clara, 'neutral');
  await sag(ctx, sch, 'Guten Morgen, Kinder! Habt ihr auch gut geschlafen?');
  ctx.mood(mia, 'staunen');
  await sag(ctx, mia, 'Was ist denn mit dem los?', { art: 'fluestern' });
  await sag(ctx, sch, 'Das ist Dr. Adrian Düsterwald. Er ist Anwalt. Und wegen dir hier, Clara.');
  ctx.mood(clara, 'staunen');
  await sag(ctx, clara, 'Wegen mir?');
  await sag(ctx, adr, 'Ich bin hier, um dich zu deiner Familie zu bringen.');
  await sag(ctx, clara, 'Ich habe Familie? Wie kann das sein?');
  ctx.halt(adr, 'r', 'urkunde'); ctx.arm(adr, 'r', 110);
  await sag(ctx, adr, 'Diese Abstammungsurkunde beweist es.');
  urkundeZeigen(ctx, true);
  ctx.ton('fanfare');
  ctx.fx.funken(790, 420, { n: 34, kraft: 700 });
  ctx.status('Die Urkunde: Clara ist eine Falkenstein.');
  await ctx.wait(3600);
  urkundeZeigen(ctx, false);
  ctx.arm(sch, 'r', 70);
  await sag(ctx, sch, 'Wie schön sie sich freut. Deine Habseligkeiten habe ich schon gepackt!');
  ctx.halt(sch, 'r', ''); ctx.arm(sch, 'r', 0);
  ctx.ton('whoosh');
  ctx.fx.rauch(786, 720, { n: 20, farbe: '#f7dc96', r: 80, dauer: 900 });
  ctx.kostuem(clara, '');
  ctx.halt(clara, 'r', 'koffer'); ctx.arm(clara, 'r', 12);
  await sag(ctx, clara, 'Wir gehen jetzt direkt?');
  await sag(ctx, adr, 'Die Fahrt dauert, und dein Großvater will dich noch vor dem Fest kennenlernen.');
  ctx.halt(adr, 'r', 'koffer'); ctx.arm(adr, 'r', 8);

  ctx.status('Clara geht drei Schritte …');
  for (let i = 1; i <= 3; i++) { await ctx.geh(clara, 786 + i * 38, 380); ctx.ton('klick'); await ctx.wait(260); }
  ctx.flip(clara, true);
  ctx.mood(clara, 'sorge');
  ctx.mood(mia, 'traurig');
  [karl, bruno, suzie].forEach(g => ctx.mood(g, 'boese'));
  await Promise.all([ctx.geh(bruno, 576, 700), ctx.geh(suzie, 764, 700), ctx.geh(karl, 474, 700)]);
  ctx.arm(bruno, 'r', 70); ctx.arm(suzie, 'l', 70); mia.classList.add('zittert');
  ctx.ton('kichern');
  await warte(ctx, 'miamit', '… und dreht sich um. Mia steht allein zwischen den dreien.');
  mia.classList.remove('zittert');
  await ruf(ctx, clara, 'Moment … Mia muss mitkommen!');
  ctx.flip(clara, false);
  [bruno, karl, suzie].forEach(g => { ctx.mood(g, 'staunen'); ctx.arm(g, 'l', 0); ctx.arm(g, 'r', 0); });
  ctx.geh(karl, 400, 700); ctx.geh(bruno, 498, 700); ctx.geh(suzie, 604, 700);
  ctx.mood(sch, 'wut');
  await ruf(ctx, sch, 'Sei verdammt nochmal dankbar, du dummes …');
  ctx.mood(adr, 'staunen'); ctx.mood(sch, 'froh');
  await sag(ctx, sch, '… ich meine: Dr. Düsterwald hat sicher keinen Platz mehr im Auto.');
  ctx.mood(clara, 'wut');
  await sag(ctx, clara, 'Dann bleibe ich hier.');
  ctx.mood(adr, 'neutral');
  await sag(ctx, adr, 'Der Graf will dich unter allen Umständen dabeihaben. Nehmen wir sie halt mit.');
  ctx.mood(sch, 'schlau'); ctx.arm(sch, 'l', 100);
  await sag(ctx, sch, 'Dann müssten Sie natürlich auch für ihre „Fürsorge“ aufkommen …');
  muenzRegen(ctx, 22, 1110, 1270);
  await sag(ctx, adr, 'Der Graf wird sich erkenntlich zeigen.');
  ctx.arm(sch, 'l', 60); ctx.mood(sch, 'froh');
  await sag(ctx, sch, 'He, Pestbeule … ich meine: Komm, liebes Kind! Du begleitest Clara.');
  ctx.arm(sch, 'l', 0); ctx.mood(adr, 'froh');

  // Mia springt zu Clara
  ctx.status('Mia darf mit!');
  ctx.mood(mia, 'froh'); ctx.mood(clara, 'lieb');
  ctx.kostuem(mia, ''); ctx.arm(mia, 'l', 140); ctx.arm(mia, 'r', 140);
  ctx.$('#s1-vorne').appendChild(mia);
  ctx.ton('whoosh');
  await ctx.bewege(mia, { x: 760, y: 750, rot: 14 }, 380, 'ease-out');
  await ctx.bewege(mia, { x: 822, y: 890, rot: -7 }, 320, 'ease-in');
  ctx.halt(clara, 'r', ''); ctx.arm(clara, 'l', 78); ctx.arm(clara, 'r', 60);
  ctx.arm(mia, 'l', 70); ctx.arm(mia, 'r', 120);
  umarmung(ctx, 870);
  ctx.say(mia, 'Wirklich?', { ms: 1500 });
  await ctx.wait(1600);
  await sag(ctx, clara, 'Ich habe doch gesagt, dass ich dich hier nicht zurücklasse.', { ms: 3800 });
  await sag(ctx, adr, 'Fein. Dann müssen wir jetzt aber wirklich los.');

  ctx.status('Einspieler: „It’s a Hard Knock Life“');
  ctx.ton('fanfare');
  ctx.fx.steigen(880, 640, { zeichen: '♫', farbe: '#fff0b0', n: 12, r: 12, breite: 220, dauer: 2800 });
  ctx.arm(mia, 'l', 30); ctx.arm(mia, 'r', 30); ctx.arm(clara, 'l', 0); ctx.arm(clara, 'r', 12);
  ctx.halt(clara, 'r', 'koffer');
  ctx.bewege(mia, { rot: 0, y: 936 }, 200);
  await ctx.wait(300);
  await Promise.all([
    ctx.geh(sch, 1790, 1500), ctx.geh(clara, 1760, 2300), ctx.geh(mia, 1720, 2300), ctx.geh(adr, 1800, 2000)
  ]);
  tuer(ctx, false); ctx.ton('knarren');
  schulterzucken(ctx);
  await ctx.wait(2300);

  ctx.status('Und Bruno, Karl und Suzie räumen die Betten weg.');
  await Promise.all([ctx.geh(karl, 660, 800), ctx.geh(bruno, 1030, 900), ctx.geh(suzie, 1140, 900)]);
  [karl, bruno, suzie].forEach(g => { ctx.arm(g, 'l', 82); ctx.mood(g, 'wut'); });
  ctx.ton('knarren');
  ['#s1-bett-c', '#s1-bett-m'].forEach(s => { ctx.$(s).classList.add('s1-rollt'); ctx.bewege(ctx.$(s), { x: -1150 }, 3400, 'linear'); });
  ctx.$$('.s1-bettteil').forEach(b => b.classList.add('s1-holpert'));
  [karl, bruno, suzie].forEach(g => g.classList.add('geht'));
  await Promise.all([karl, bruno, suzie].map(g => ctx.bewege(g, { x: ctx.pos(g).x - 1150 }, 3400, 'linear')));
  [karl, bruno, suzie].forEach(g => g.classList.remove('geht'));
  drusillaDa(ctx, true);
  ctx.mood('drusilla', 'froh'); ctx.arm('drusilla', 'r', 140);
  gezwitscher(ctx, 6);
  await geist(ctx, 'Auf zur Villa Falkenstein! Ich bin ja so gespannt auf die Feierlichkeiten.');
}

/** Bruno, Karl und Suzie zucken exakt gleichzeitig mit den Schultern. */
function schulterzucken(ctx) {
  const drei = ['karl', 'bruno', 'suzie'];
  const hoch = an => drei.forEach(n => {
    ctx.arm(n, 'l', an ? 52 : 0); ctx.arm(n, 'r', an ? 52 : 0);
    ctx.mood(n, an ? 'staunen' : 'neutral');
    ctx.bewege(n, { s: ctx.pos(n).s, y: an ? 912 : 930 }, 180);
  });
  [0, 900].forEach(t => {
    ctx.later(t + 100, () => { hoch(true); ctx.ton('plopp'); drei.forEach(n => { const p = ctx.pos(n); ctx.fx.wort(p.x, 540, 'Tja!', { farbe: '#f1e4c6', groesse: 30, ms: 750 }); }); });
    ctx.later(t + 640, () => hoch(false));
  });
}

const BILDER = [bildMundraub, bildHandel, bildDuell, bildVersprechen, bildMorgen, bildAbschied];

/* ---------- Ablauf ---------- */
function ruhezustand(ctx, n) {
  const z = ctx.z;
  z.bild = n; z.laeuft = false; z.frage = null; z.antwort = null;
  knoepfe(ctx);
  ctx.status(BILD[n]);
  Object.keys(SPRUECHE).forEach(name => {
    const g = ctx.el(name), x = ctx.pos(g).x;
    g.setAttribute('tabindex', g.style.display === 'none' || x > 1500 || x < 0 ? -1 : 0);
  });
}

async function starte(ctx) {
  const z = ctx.z, n = z.bild;
  ctx.neu();
  setze(ctx, n);
  leben(ctx);
  z.laeuft = true; z.seit = performance.now(); z.antwort = null; z.eingeladen = true;
  knoepfe(ctx);
  await BILDER[n](ctx);
  ruhezustand(ctx, n + 1);
}

function weiter(ctx) {
  const z = ctx.z;
  if (z.laeuft) {
    if (performance.now() - z.seit < 800) return;
    ctx.neu();
    setze(ctx, z.bild + 1);
    leben(ctx);
    ruhezustand(ctx, z.bild + 1);
    return;
  }
  if (z.bild >= BILDER.length) {
    ctx.neu();
    setze(ctx, 0);
    leben(ctx);
    ruhezustand(ctx, 0);
    ctx.ton('spieluhr');
    return;
  }
  starte(ctx);
}

/* ================= Atmosphäre und Entdeckungen ================= */
function gewitter(ctx) {
  ctx.fx.blitz();
  ctx.ton('blitz'); ctx.later(160, () => ctx.ton('donner'));
  kurz(ctx, '.s1-fensterblitz', 's1-zuckt', 750);
  ctx.fx.beben(9, 600);
  kurz(ctx, '.s1-schild', 's1-wackelt', 2400);
}
function gezwitscher(ctx, n) {
  for (let i = 0; i < n; i++) ctx.later(i * 190 + Math.random() * 90, () => ctx.ton('tropfen'));
}
function kraehen(ctx) {
  kurz(ctx, '.s1-hahn', 's1-kraeht', 1700);
  ctx.fx.wort(520, 360, 'Kikeriki!', { farbe: '#ffe08a', groesse: 46, ms: 1500 });
  ctx.ton('quietsch');
}
function haare(ctx) {
  const p = ctx.pos('schniebli');
  for (let i = 0; i < 5; i++) {
    ctx.later(i * 150, () => wurf(ctx, '<path d="M-9 4q8 -12 18 -2" fill="none" stroke="#6b5a4a" stroke-width="4" stroke-linecap="round"/>', [p.x - 30 + i * 15, p.y - 415], [p.x - 100 + i * 50, p.y - 170], 1300, 50));
  }
}

function leben(ctx) {
  ctx.every(7600, () => {
    const tag = ctx.svg.classList.contains('s1-tag');
    const was = ctx.zufall(tag ? ['maus', 'spinne', 'vogel'] : ['maus', 'flug', 'blitz', 'eule', 'flug']);
    if (was === 'maus') kurz(ctx, '.s1-maus', 's1-rennt', 3600);
    if (was === 'flug') kurz(ctx, '.s1-fledermaus', 's1-fliegt', 4400);
    if (was === 'blitz') kurz(ctx, '.s1-fensterblitz', 's1-zuckt', 750);
    if (was === 'eule') kurz(ctx, '.s1-eule', 's1-huhu', 1600);
    if (was === 'spinne') { klasse(ctx, '.s1-spinne', 's1-runter', true); ctx.later(2200, () => klasse(ctx, '.s1-spinne', 's1-runter', false)); }
    if (was === 'vogel') ctx.fx.steigen(445, 440, { zeichen: '♪', farbe: '#fff0b0', n: 3, r: 9, breite: 60 });
  });
  ctx.every(2300, () => {
    ['clara', 'mia'].forEach(n => {
      const g = ctx.el(n);
      if (g.dataset.mood !== 'schlaf') return;
      const p = ctx.pos(g);
      ctx.fx.steigen(p.x + 62, p.y - (n === 'clara' ? 392 : 305), { zeichen: 'z', farbe: '#e0d8ff', n: 2, r: 10, breite: 14, dauer: 2200 });
    });
  });
}

const SPRUECHE = {
  drusilla: ['Alter Landadel. So abgeschieden, dass Sie wohl noch nie von uns gehört haben.', 'Wie ich mich so gut gehalten habe? Ich bin seit 157 Jahren tot.', 'Bei uns in der Familie geht man nie so ganz.', 'Eigentlich fragt man eine Dame ja nicht nach ihrem Alter.'],
  clara: ['„Athos, Porthos und Aramis …“', 'Psst. Schniebli hat dünne Wände und dicke Ohren.', 'Ich lass dich hier nicht zurück.'],
  mia: ['En garde!', 'Kekse sind für Notfälle. Und es ist immer Notfall.', 'Ich hatte nur Hunger!'],
  schniebli: ['Fürsorge wird hier GANZ großgeschrieben!', 'Das kostet extra.'],
  adrian: ['Selbstverfreilich.', 'Ich kann doch auf Diskretion hoffen, oder?'],
  bruno: ['Was glotzt du so?', 'Das ist jetzt unser Vorrat.'],
  karl: ['Das verstehe ich nicht.', 'Wanzen? Wo?'],
  suzie: ['Pff. Heulsusen.', 'Naja, ein bisschen Recht hat sie schon.']
};

/** Kommentar nur, wenn gerade kein Bild läuft. */
function spruch(ctx, ziel, text, opt) {
  if (!ctx.z.laeuft) ctx.say(ziel, text, Object.assign({ ms: 2800 }, opt));
}

function findeKeks(ctx, el) {
  const z = ctx.z, nr = el.dataset.keks;
  if (z.kekse.has(nr)) return;
  z.kekse.add(nr);
  const [x, y] = KEKS_ORTE[nr];
  ctx.ton('schnapp');
  ctx.fx.funken(x, y, { n: 12, farbe: '#ffe7a8', kraft: 260 });
  el.classList.add('s1-weg');
  wurf(ctx, KEKS_BILD, [x, y], [392, 912], 850, 130);
  const anzahl = z.kekse.size;
  ctx.later(820, () => {
    ctx.ton('plopp');
    ctx.$('.s1-dosentext').textContent = `${anzahl} / 5`;
    kurz(ctx, '.s1-doseform', 's1-hopst', 500);
    if (anzahl < 5) { if (!z.laeuft) ctx.status(`Keks gefunden! ${anzahl} von 5 liegen in Mias Keksdose.`); return; }
    ctx.ton('fanfare');
    ctx.fx.konfetti(420, 700, { n: 90, farben: ['#c98a45', '#dca05a', '#f7dc96', '#ff8ab0'] });
    ctx.fx.wort(520, 760, 'Alle 5 Kekse!', { groesse: 50, ms: 2200 });
    if (!z.laeuft) ctx.status('Alle fünf Kekse gerettet. Du bist wirklich gerissen!');
  });
}

function entdeckungen(ctx) {
  const z = ctx.z;
  const nurSelbst = (aktion, fn) => ctx.klick(aktion, (ev, el) => {
    const naechste = ev.target && ev.target.closest && ev.target.closest('[data-aktion]');
    if (naechste && naechste !== el) return;
    fn(ev, el);
  });
  const tag = () => ctx.svg.classList.contains('s1-tag');

  ctx.klick('keks', (ev, el) => findeKeks(ctx, el));
  ctx.klick('dose', () => {
    kurz(ctx, '.s1-doseform', 's1-hopst', 500); ctx.ton('klick');
    spruch(ctx, ctx.$('.s1-dose'), z.kekse.size >= 5 ? 'Randvoll! Das reicht bis zur Villa.' : `${z.kekse.size} von 5. Such die funkelnden Kekse!`, { wer: 'Keksdose' });
  });
  nurSelbst('fenster', () => {
    if (tag()) { gezwitscher(ctx, 5); ctx.fx.steigen(445, 430, { zeichen: '♪', farbe: '#fff0b0', n: 6, r: 10, breite: 80 }); }
    else { kurz(ctx, '.s1-fensterblitz', 's1-zuckt', 750); kurz(ctx, '.s1-fledermaus', 's1-fliegt', 4400); ctx.ton('blitz'); }
  });
  ctx.klick('mond', () => { kurz(ctx, '.s1-fenster', 's1-wink', 1800); ctx.ton('kling'); });
  ctx.klick('eule', () => { kurz(ctx, '.s1-eule', 's1-huhu', 1600); ctx.ton('mhm'); ctx.fx.wort(400, 300, 'Schuhu!', { farbe: '#d8c8ff', groesse: 38, ms: 1100 }); });
  ctx.klick('hahn', () => kraehen(ctx));
  ctx.klick('blume', () => {
    ctx.ton('plopp');
    if (tag()) ctx.fx.steigen(372, 400, { zeichen: '♥', farbe: '#ff8ab0', n: 6, r: 9, breite: 30 });
    else spruch(ctx, ctx.$('[data-aktion="blume"]'), 'Ohne Sonne wird das nichts.', { wer: 'Topfpflanze', art: 'denken' });
  });
  nurSelbst('schild', () => {
    kurz(ctx, '.s1-schild', 's1-wackelt', 2400); ctx.ton('knarren');
    ctx.fx.rauch(780, 190, { n: 6, farbe: '#b8a890', r: 40, dauer: 900 });
  });
  ctx.klick('ordnung', () => { ctx.ton('klick'); spruch(ctx, ctx.$('.s1-ordnung'), '§ 4: Wer nachts in die Küche geht, geht morgens in die Besenkammer.', { wer: 'Hausordnung', ms: 3800 }); });
  ctx.klick('tuer', () => {
    ctx.ton('knarren');
    if (z.laeuft) return;
    lauern(ctx, true);
    ctx.later(2400, () => lauern(ctx, false));
    spruch(ctx, ctx.$('.s1-tuer'), 'RUHE da draußen! Ich zähle Geld … äh, Kinder!', { wer: 'Herr Schniebli', art: 'rufen' });
  });
  ctx.klick('uhr', () => {
    if (z.laeuft) return;
    kurz(ctx, '.s1-uhr', 's1-rast', 1500); ctx.ton('gong');
    ctx.status(tag() ? 'Sieben Uhr. Viel zu früh für Alpträume.' : 'Kurz vor Mitternacht. Beste Zeit für Mundraub.');
  });
  ctx.klick('kerze', () => {
    const aus = !ctx.$('.s1-kerze').classList.contains('s1-aus');
    if (z.laeuft || tag()) { ctx.fx.funken(664, 710, { n: 10, kraft: 200 }); ctx.ton('klick'); return; }
    kerze(ctx, !aus); ctx.licht(aus ? 'nacht' : 'normal');
    ctx.ton(aus ? 'whoosh' : 'klick');
    if (aus) ctx.fx.rauch(664, 702, { n: 7, farbe: '#d8d0e8', r: 14, dauer: 1500 });
    else ctx.fx.funken(664, 712, { n: 14, kraft: 240 });
  });
  ctx.klick('spieluhr', () => {
    kurz(ctx, '.s1-spieluhr', 's1-spielt', 3200); ctx.ton('spieluhr');
    ctx.fx.steigen(716, 726, { zeichen: '♪', farbe: '#f7dc96', n: 7, r: 10, breite: 50, dauer: 2600 });
  });
  ctx.klick('buch', () => {
    kurz(ctx, '.s1-buch', 's1-blaettert', 1500); ctx.ton('klick');
    if (z.laeuft) return;
    schattenspiel(ctx, 'marsch');
    ctx.ton('trommel');
    ctx.later(4200, () => { if (!z.laeuft) schattenspiel(ctx, null); });
  });
  ctx.klick('attrappe', () => {
    ctx.ton('plopp'); ctx.fx.rauch(870, 740, { n: 5, farbe: '#fff', r: 30, dauer: 800 });
    spruch(ctx, 'clara', 'Ein Kissen mit Wollperücke. Mia ist also wieder auf Raubzug.');
  });
  ctx.klick('maus', () => { kurz(ctx, '.s1-maus', 's1-rennt', 3600); ctx.ton('tropfen'); ctx.fx.wort(590, 900, 'Fiep!', { farbe: '#f1e4c6', groesse: 28, ms: 800 }); });
  ctx.klick('pantoffel', () => { kurz(ctx, '.s1-pantoffel', 's1-hopst', 1100); ctx.ton('plopp'); });
  ctx.klick('kloetze', () => { kurz(ctx, '.s1-kloetze', 's1-hopst', 1100); ctx.ton('klick'); ctx.fx.steigen(1000, 900, { zeichen: '★', farbe: '#f7dc96', n: 5, r: 9, breite: 40, dauer: 1400 }); });
  ctx.klick('eimer', () => { ctx.ton('tropfen'); ctx.fx.funken(1252, 912, { n: 16, farbe: '#a8d0ff', kraft: 300 }); });
  ctx.klick('spinne', () => { ctx.$('.s1-spinne').classList.toggle('s1-runter'); ctx.ton('whoosh'); });
  ctx.klick('schrank', () => { ctx.ton('knarren'); ctx.fx.wort(1450, 430, 'Buh!', { farbe: '#d8c8ff', groesse: 46, ms: 900 }); });
  ctx.klick('urkunde', () => urkundeZeigen(ctx, false));

  Object.keys(SPRUECHE).forEach(name => {
    const g = ctx.el(name);
    let i = 0;
    ctx.klick(g, () => {
      if (z.laeuft) return;
      ctx.ton(name === 'drusilla' ? 'kichern' : 'plopp');
      if (g.dataset.mood === 'schlaf') { spruch(ctx, g, 'Mmmh … Musketiere … Kekse …', { art: 'denken' }); return; }
      spruch(ctx, g, SPRUECHE[name][i++ % SPRUECHE[name].length], name === 'drusilla' ? { art: 'geist', ms: 3600 } : {});
    });
  });

  ctx.klick('wetter', () => {
    if (tag()) { gezwitscher(ctx, 12); kraehen(ctx); ctx.fx.steigen(445, 440, { zeichen: '♪', farbe: '#fff0b0', n: 10, r: 11, breite: 100 }); return; }
    gewitter(ctx);
    if (z.laeuft) return;
    ['clara', 'mia'].forEach(n => {
      const g = ctx.el(n), vorher = g.dataset.mood;
      if (vorher === 'schlaf' || vorher === 'schreck') return;
      ctx.mood(g, 'schreck');
      ctx.later(1200, () => { if (g.dataset.mood === 'schreck') ctx.mood(g, vorher); });
    });
  });
}

/** Umarmung samt Herzen. */
function umarmung(ctx, x) {
  ctx.ton('kling'); ctx.ton('applaus');
  ctx.fx.steigen(x, 600, { zeichen: '♥', farbe: '#ff5a8c', n: 18, r: 14, breite: 120, dauer: 3000 });
  ctx.fx.konfetti(x, 240, { n: 90 });
}

CS.station('s1', {
  init(ctx) {
    ctx.z = { bild: 0, laeuft: false, frage: null, antwort: null, haelt: false, seit: 0, kekse: new Set(), eingeladen: false };
    const z = ctx.z;
    ctx.klick('weiter', () => weiter(ctx));
    ['doch', 'schlag', 'stoss', 'wanzen', 'miamit'].forEach(a => ctx.klick(a, () => { if (z.frage === a && z.antwort) z.antwort(); }));
    ctx.halten('schwur', { start: () => (z.haelt = true), ende: () => (z.haelt = false) });
    entdeckungen(ctx);
    setze(ctx, 0);
    ruhezustand(ctx, 0);
    leben(ctx);
  },

  enter(ctx) {
    const z = ctx.z;
    if (z.eingeladen || z.laeuft || z.bild !== 0) return;
    z.eingeladen = true;
    ctx.later(900, () => spruch(ctx, 'drusilla', 'Herzlich willkommen, verehrte Herr- und Frauschaften! Ziehen Sie ruhig die Spieluhr auf.', { art: 'geist', ms: 5200 }));
  },

  demo(ctx) {
    const z = ctx.z;
    setze(ctx, 5);
    z.eingeladen = true;
    ruhezustand(ctx, 6);
    leben(ctx);
    ctx.status('Mia darf mit: das Versprechen ist gehalten.');
    stell(ctx, 'karl', '#s1-vorne', { x: 390, y: 928, s: 1 }, { mood: 'staunen', l: 50, r: 50 });
    stell(ctx, 'bruno', '#s1-vorne', { x: 506, y: 928, s: 1.03 }, { mood: 'staunen', l: 50, r: 50 });
    stell(ctx, 'suzie', '#s1-vorne', { x: 618, y: 932, s: 1.02 }, { mood: 'staunen', l: 50, r: 50 });
    stell(ctx, 'adrian', '#s1-vorne', { x: 1034, y: 924, s: 1 }, { mood: 'froh', r: 112, flip: true });
    ctx.halt('adrian', 'r', 'urkunde');
    stell(ctx, 'schniebli', '#s1-vorne', { x: 1174, y: 930, s: 1 }, { mood: 'schlau', r: 16 });
    ctx.halt('schniebli', 'r', 'koffer');
    stell(ctx, 'clara', '#s1-vorne', { x: 830, y: 930, s: 0.98 }, { kostuem: '', mood: 'lieb', l: 74, r: 40, flip: false });
    stell(ctx, 'mia', '#s1-vorne', { x: 768, y: 884, s: 1.05, rot: -7 }, { kostuem: '', mood: 'froh', l: 130, r: 76 });
    muenzReste(ctx);
    umarmung(ctx, 800);
    ctx.every(1500, () => ctx.fx.steigen(800, 580, { zeichen: '♥', farbe: '#ff5a8c', n: 5, r: 12, breite: 90 }));
    ctx.later(250, () => ctx.say('clara', 'Ich habe doch gesagt, dass ich dich hier nicht zurücklasse.', { bleibt: true }));
  }
});
