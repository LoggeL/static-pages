// Station 6 · Die Küche – „Mhm.“
// Hauptspiel: Du bist Jacques. Gegenüber ausreden lassen, dann „Mhm.“ – das Seelentrost-Glas füllt sich.
// Zweite Aktion: Das Geschenk der Zwillinge wechselt gegen Käse den Besitzer (Szene 14).

const REIHE = ['graf', 'heideltraut', 'emil'];
const GAST_X = 1112; // Platz am Tisch

// Zeile: [was gesagt wird, Jacques' Antwort, Stimmung]
const GAESTE = {
  graf: {
    name: 'Der Graf', knopf: 'Der Graf', start: 'sorge',
    zeilen: [
      ['Ach Jacques, ihr seid noch wach? Eure Arbeitsmoral ist wirklich beachtlich.', 'Hmmm.', 'froh'],
      ['Ach wisst ihr, ich kann irgendwie nicht schlafen.', 'Mhm.', 'sorge'],
      ['Ich habe so lange in Trauer gelebt, und jetzt tritt dieses Mädchen in mein Leben.', 'Hmm, …', 'traurig'],
      ['Mein Geburtstag soll der beste sein, den jemals ein Falkenstein gefeiert hat!', 'Mhm!', 'froh'],
      ['Ich hoffe, ich habe euch nicht zu viel von der Arbeit abgehalten.', 'Hmmm, …', 'sorge']
    ],
    spaet: 'Jacques? Seid ihr etwa im Stehen eingeschlafen?',
    dank: 'Ihr findet einfach immer die richtigen Worte. Ich denke, ich kann jetzt einfacher schlafen. Gute Nacht.',
    akt: { 1: ctx => einbruch(ctx) }
  },
  heideltraut: {
    name: 'Heideltraut', knopf: 'Heideltraut', start: 'traurig',
    zeilen: [
      ['Jacques, ihr glaubt nicht, was geschehen ist. Viktor … er hat mich einfach abserviert.', 'Mhm, …', 'traurig'],
      ['Ja, ich weiß, dass wir nie offiziell zusammen waren und ich ihn schon Jahre hingehalten habe, aber …', 'Mhm.', 'wut'],
      ['… es fühlt sich trotzdem schrecklich an.', 'Mhmmm.', 'traurig'],
      ['Wenigstens seid ihr für mich da. Nicht so wie dieser Möchtegern-Erfinder-Herzensbrecher!', 'Mhm!', 'wut']
    ],
    spaet: 'Hört ihr mir überhaupt zu?',
    dank: 'Ihr habt Recht. Ich sollte mich beruhigen. Danke für eure einfühlsamen Worte.',
    auftritt: (ctx, f) => taschentuch(ctx, f),
    akt: { 1: ctx => naschen(ctx) }
  },
  emil: {
    name: 'Emil', knopf: 'Emil', start: 'froh',
    zeilen: [
      ['Jacques, diese Speisekammer ist ein Käseparadies!', 'Mhm.', 'lieb'],
      ['Schaut einmal, ich habe einen neuen Freund gefunden. Ich nenne ihn Schlurfi.', 'Mhm, …', 'froh'],
      ['Wartet mal … ist das etwa Käsekuchen?', 'Mhm!', 'staunen'],
      ['Oh Junge, freue ich mich auf die Feier. Ich habe so gute Laune!', 'Hmm.', 'froh'],
      ['Verdammt! Was machen wir jetzt mit ihm? Verstecken? Aber wo?', 'Mhm.', 'sorge']
    ],
    spaet: 'Chef? Hallo? Käse an Jacques!',
    dank: 'Geniale Idee!',
    auftritt: (ctx) => torteHerein(ctx),
    akt: { 1: ctx => schlurfi(ctx), 3: ctx => guteLaune(ctx) },
    nachDank: ctx => verstecken(ctx)
  }
};

/* ---------- kleine Helfer ---------- */
const ANFANG = { x: 436, y: 690, s: 0.64, rot: 0 }; // oben auf der Treppe

function neuKlasse(el, klasse) {
  el.classList.remove(klasse);
  void el.getBoundingClientRect();
  el.classList.add(klasse);
}
function kurz(ctx, el, klasse, ms) {
  neuKlasse(el, klasse);
  ctx.later(ms, () => el.classList.remove(klasse));
}
function zeig(ctx, wer, pos, ein) {
  const f = ctx.el(wer);
  f.style.display = '';
  ctx.bewege(f, pos, 0);
  void f.getBoundingClientRect();
  if (ein && !ctx.ruhig) f.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ein });
  return f;
}
function weg(ctx, wer) { ctx.el(wer).style.display = 'none'; }
function halteEigenes(figur, seite, markup) {
  const h = figur.querySelector(`.fig-arm--${seite} .fig-halt`);
  if (h) h.innerHTML = markup;
}
const dauerText = (ctx, text) => (ctx.ruhig ? 900 : text.length * 28 + 300);

/* ---------- Jacques ---------- */
const MESSER = '<g transform="rotate(-104) scale(-1 1)"><path d="M0 18 L0 -10" stroke="#4a2414" stroke-width="13" stroke-linecap="round" fill="none"/>' +
  '<path d="M-5 -10 L-5 -96 Q10 -84 15 -54 L15 -10 Z" fill="#e6eef8" stroke="#8a98ae" stroke-width="2.5" stroke-linejoin="round"/><path d="M0 -16 V-80" stroke="#fff" stroke-width="2.5"/>' +
  '<circle cx="0" cy="-2" r="2.5" fill="#e0b45a"/><circle cx="0" cy="10" r="2.5" fill="#e0b45a"/></g>';

function schneiden(ctx, an) {
  ctx.el('jacques').classList.toggle('s6-schneidet', an);
  ctx.$('.s6-hopser').classList.toggle('s6-aktiv', an);
}
function mhmSagen(ctx, text, stimmung = 'schlau') {
  const j = ctx.el('jacques');
  ctx.ton('mhm');
  ctx.mood(j, stimmung);
  neuKlasse(j, 's6-nickt');
  ctx.say(j, text, { ms: 1250 });
  ctx.later(1300, () => { j.classList.remove('s6-nickt'); ctx.mood(j, 'neutral'); });
}
function zucken(ctx) {
  const j = ctx.el('jacques');
  schneiden(ctx, false);
  ctx.arm(j, 'l', 54); ctx.arm(j, 'r', 54);
  ctx.later(1300, () => { ctx.arm(j, 'l', -10); ctx.arm(j, 'r', -10); schneiden(ctx, true); });
}
function orden(ctx) {
  ctx.el('jacques').querySelector('.fig-leben').insertAdjacentHTML('beforeend',
    '<g><path d="M22 -262 l10 44 l14 -3 l-2 -44Z" fill="#a3213a"/><circle cx="40" cy="-208" r="21" fill="#f7dc96" stroke="#8a6420" stroke-width="4"/>' +
    '<path d="M40 -222 l4 9 l10 1 l-7 7 l2 10 l-9 -5 l-9 5 l2 -10 l-7 -7 l10 -1Z" fill="#a3213a"/></g>');
}

/* ---------- Glas, Zeichen, Knöpfe ---------- */
function glas(ctx, wert, ms = 700) {
  const z = ctx.z;
  z.trost = Math.max(0, Math.min(100, wert));
  ctx.bewege(ctx.$('.s6-fluessig'), { y: (1 - z.trost / 100) * 194 }, ms, 'cubic-bezier(.3,1.5,.5,1)');
  ctx.$('.s6-prozent').textContent = Math.round(z.trost) + ' %';
  ctx.$('.s6-glas').classList.toggle('s6-voll', z.trost > 99);
}
function cue(ctx, an, spaet) {
  const c = ctx.$('.s6-cue'), knopf = ctx.$('button[data-aktion="mhm"]');
  c.classList.remove('s6-an', 's6-laeuft', 's6-spaet');
  if (knopf) knopf.classList.toggle('s6-jetzt', !!an);
  c.setAttribute('tabindex', an ? '0' : '-1');
  if (!an) return;
  void c.getBoundingClientRect();
  c.classList.add('s6-an', spaet ? 's6-spaet' : 's6-laeuft');
}
function naechster(ctx) {
  const z = ctx.z;
  const start = z.zuletzt ? REIHE.indexOf(z.zuletzt) + 1 : 0;
  const folge = REIHE.map((_, i) => REIHE[(start + i) % REIHE.length]);
  return folge.find(k => !z.getroestet[k]) || folge[0];
}
function knoepfe(ctx) {
  const z = ctx.z, b = n => ctx.$(`button[data-aktion="${n}"]`);
  b('zuhoeren').hidden = z.phase !== 'frei';
  b('zuhoeren').textContent = 'Ohr leihen: ' + GAESTE[naechster(ctx)].knopf;
  b('mhm').hidden = z.phase !== 'gespraech';
  b('tauschen').hidden = !(z.phase === 'geschenk' && z.tauschbereit);
  b('geschenk').disabled = z.phase === 'geschenk';
  ctx.$$('.s6-eintrag').forEach(e => {
    e.classList.toggle('s6-getroestet', !!z.getroestet[e.dataset.gast]);
    e.classList.toggle('s6-dran', z.phase === 'gespraech' && z.gast === e.dataset.gast);
  });
}

/* ---------- Grundstellung ---------- */
function aufraeumen(ctx) {
  const z = ctx.z;
  Object.assign(z, { phase: 'frei', offen: null, redet: false, frueh: false, tauschbereit: false, gast: null });
  ctx.licht('normal');

  const j = ctx.el('jacques');
  j.classList.remove('s6-nickt');
  Object.assign(j.dataset, { armL: -10, armR: -10, mood: 'neutral' });
  ctx.kostuem(j, '');
  halteEigenes(j, 'r', MESSER);
  if (REIHE.every(k => z.getroestet[k])) orden(ctx);
  schneiden(ctx, true);

  // Mitspieler in ihre Ausgangslage
  const hinten = ctx.$('.s6-hinten'), motte = ctx.el('motte'), adrian = ctx.el('adrian');
  hinten.appendChild(motte);
  hinten.appendChild(ctx.$('[data-aktion="adrian"]'));
  const stell = (wer, daten, kostuem, pos) => {
    const f = ctx.el(wer);
    f.classList.remove('s6-kaut', 's6-schlurft', 'zittert', 'tanzt', 'geht', 'redet');
    Object.assign(f.dataset, { haltL: '', haltR: '', armL: 0, armR: 0 }, daten);
    ctx.kostuem(f, kostuem);
    ctx.bewege(f, pos, 0);
    f.style.display = 'none';
  };
  const draussen = { x: 1760, y: 934, rot: 0 };
  stell('graf', { haltL: 'kerze', armL: 26, mood: 'sorge' }, 'nacht', Object.assign({ s: 1.04 }, draussen));
  stell('heideltraut', { mood: 'traurig' }, '', Object.assign({ s: 1 }, draussen));
  stell('emil', { haltR: 'kaese', armR: 34, mood: 'froh' }, '', Object.assign({ s: 1.1 }, draussen));
  stell('adrian', { mood: 'neutral' }, 'zombie', ANFANG);
  stell('motte', { mood: 'wut' }, '', ANFANG);
  stell('felia', { armL: 130, armR: 40, mood: 'schreck' }, '', { x: -320, y: 956, s: 1, rot: 0 });
  stell('fiona', { armL: 40, armR: 130, mood: 'schreck' }, '', { x: -320, y: 966, s: 1, rot: 0 });

  ctx.$('.s6-augenpaar').classList.remove('s6-weg');
  ctx.$('.s6-sterne').style.display = 'none';
  ctx.$('.s6-torte').style.display = 'none';
  ctx.$('.s6-torte').classList.remove('s6-wackelt');
  ctx.$('.s6-tortenhand').classList.remove('s6-winkt');
  const p = ctx.$('.s6-geschenk');
  p.style.display = 'none';
  p.classList.remove('s6-tickt');
  ctx.$('.s6-laib').style.display = '';
  ctx.$$('.s6-topf').forEach(t => { t.classList.remove('s6-gefallen'); ctx.bewege(t, { x: 0, y: 0, rot: 0 }, 0); });
  cue(ctx, false);
  glas(ctx, 0, 0);
  knoepfe(ctx);
}
function neuStart(ctx) { ctx.neu(); aufraeumen(ctx); }

function nachVorn(ctx, figur) {
  ctx.$('.s6-vorne').appendChild(figur);
  void figur.getBoundingClientRect();
}
function sterne(ctx, x, y) {
  const s = ctx.$('.s6-sterne');
  s.style.display = '';
  ctx.bewege(s, { x, y }, 0);
}

/* ---------- Hintergrund-Slapstick: der Graf redet, Adrian räubert ---------- */
function pfanne(figur) {
  halteEigenes(figur, 'l', '<g transform="rotate(180)">' + CS.figuren.haltMarkup('pfanne') + '</g>');
}
function grossKaese(figur) {
  halteEigenes(figur, 'r', '<g transform="translate(8 -6) scale(.86)"><use href="#s6-rad"/></g>');
}
async function treppeRunter(ctx, ziel, ms) {
  ctx.$('.s6-augenpaar').classList.add('s6-weg');
  const a = zeig(ctx, 'adrian', ANFANG, 600);
  a.classList.add('s6-schlurft');
  ctx.arm(a, 'l', 34); ctx.arm(a, 'r', 46);
  ctx.ton('knarren');
  await ctx.bewege(a, ziel, ms, 'linear');
  a.classList.remove('s6-schlurft');
}
async function treppeHoch(ctx, ms) {
  const a = ctx.el('adrian');
  a.classList.add('s6-schlurft');
  await ctx.bewege(a, ANFANG, ms, 'linear');
  a.classList.remove('s6-schlurft');
  a.style.display = 'none';
  ctx.$('.s6-augenpaar').classList.remove('s6-weg');
}

async function einbruch(ctx) {
  const a = ctx.el('adrian'), m = ctx.el('motte'), j = ctx.el('jacques');
  await treppeRunter(ctx, { x: 470, y: 876, s: 0.92 }, 2100);
  ctx.mood(j, 'boese');
  ctx.arm(a, 'l', 10); ctx.arm(a, 'r', 60);
  await ctx.wait(700);
  ctx.halt(a, 'r', 'kaese'); ctx.arm(a, 'r', -34); ctx.ton('plopp');
  a.classList.add('s6-kaut');
  ctx.fx.wort(420, 440, 'mampf', { groesse: 40, farbe: '#d6f0b0', ms: 1300 });
  await ctx.wait(1700);
  a.classList.remove('s6-kaut');

  zeig(ctx, m, ANFANG, 500);
  ctx.bewege(a, { x: 566 }, 900);
  await ctx.geh(m, { x: 392, y: 884, s: 0.92 }, 1400);
  ctx.arm(m, 'r', 96); ctx.mood(a, 'wut');
  a.classList.add('zittert'); m.classList.add('zittert');
  ctx.fx.wort(440, 480, 'ZERR!', { groesse: 46, farbe: '#ffcf8a', ms: 1100 });
  await ctx.wait(1300);
  a.classList.remove('zittert'); m.classList.remove('zittert');

  ctx.halt(a, 'r', ''); ctx.arm(a, 'r', 20);
  pfanne(a); ctx.arm(a, 'l', 168); ctx.mood(m, 'schreck');
  await ctx.wait(750);
  ctx.arm(a, 'l', 90);
  await ctx.wait(200);
  ctx.ton('ko'); ctx.fx.beben(9, 360);
  ctx.fx.funken(390, 610, { n: 20, kraft: 360 });
  ctx.fx.wort(420, 440, 'BONG!', { groesse: 64, ms: 1500 });
  ctx.mood(m, 'ko'); ctx.arm(m, 'r', 30);
  nachVorn(ctx, m);
  await ctx.bewege(m, { x: 696, y: 930, rot: -88 }, 480, 'cubic-bezier(.5,0,1,.7)');
  sterne(ctx, 416, 846);
  ctx.mood(a, 'neutral');
  ctx.mood(j, 'neutral');
  zucken(ctx);
  await ctx.wait(1700);

  ctx.halt(a, 'l', '');
  ctx.arm(a, 'l', 20); ctx.arm(a, 'r', 62);
  ctx.$('.s6-laib').style.display = 'none';
  grossKaese(a); ctx.ton('plopp');
  await ctx.wait(900);
  await treppeHoch(ctx, 2300);
}
// Motte rappelt sich auf, wenn der Besuch geht
async function motteAuf(ctx) {
  const m = ctx.el('motte');
  if (m.style.display === 'none' || m.dataset.mood !== 'ko') return;
  ctx.$('.s6-sterne').style.display = 'none';
  ctx.mood(m, 'sorge');
  await ctx.bewege(m, { x: 410, y: 884, rot: 0 }, 700);
  ctx.$('.s6-hinten').prepend(m);
  ctx.arm(m, 'r', 150);
  await ctx.wait(600);
  ctx.arm(m, 'r', 0);
  await ctx.geh(m, ANFANG, 1500);
  m.style.display = 'none';
}

/* ---------- Heideltraut ---------- */
function taschentuch(ctx, f) {
  halteEigenes(f, 'l', '<path d="M-6 -4 q-30 6 -26 40 q16 -6 22 6 q8 -14 24 -6 q4 -30 -14 -40Z" fill="#fff8ee" stroke="#c9a9c0" stroke-width="2.5"/>');
  ctx.arm(f, 'l', 22);
  f.querySelector('.fig-kopf').insertAdjacentHTML('beforeend',
    '<g fill="#aee4ff" stroke="#f0fcff" stroke-width="1.5">' +
    '<path class="s6-traene" d="M-26 -334 q10 14 0 19 q-10 -5 0 -19Z"/><path class="s6-traene" style="animation-delay:-.75s" d="M27 -334 q10 14 0 19 q-10 -5 0 -19Z"/></g>');
}
async function naschen(ctx) {
  const a = ctx.el('adrian');
  await treppeRunter(ctx, { x: 466, y: 840, s: 0.84 }, 1900);
  ctx.arm(a, 'r', 66);
  await ctx.wait(800);
  ctx.halt(a, 'r', 'kaese'); ctx.arm(a, 'r', -34); ctx.ton('plopp');
  a.classList.add('s6-kaut');
  ctx.fx.wort(420, 460, 'mampf', { groesse: 40, farbe: '#d6f0b0', ms: 1400 });
  await ctx.wait(2600);
  a.classList.remove('s6-kaut');
  await treppeHoch(ctx, 2100);
}

/* ---------- Emil und Schlurfi ---------- */
function torteHerein(ctx) {
  const t = ctx.$('.s6-torte');
  t.style.display = '';
  ctx.bewege(t, { x: 120, y: 918 }, 0);
  void t.getBoundingClientRect();
  ctx.bewege(t, { x: 452, y: 918 }, 1500, 'cubic-bezier(.2,.7,.3,1)');
}
async function schlurfi(ctx) {
  ctx.$('.s6-augenpaar').classList.add('s6-weg');
  const a = zeig(ctx, 'adrian', { x: 1480, y: 916, s: 0.92, rot: 0 });
  a.classList.add('s6-schlurft');
  ctx.arm(a, 'l', 52); ctx.arm(a, 'r', 38);
  await ctx.bewege(a, { x: 1252 }, 1600, 'linear');
  a.classList.remove('s6-schlurft');
}
async function guteLaune(ctx) {
  const e = ctx.el('emil'), a = ctx.el('adrian');
  zeig(ctx, a, { x: 1252, y: 916, s: 0.92, rot: 0 });
  await ctx.wait(1100);
  e.classList.add('tanzt');
  ctx.halt(e, 'r', '');
  ctx.arm(e, 'l', 122); ctx.arm(e, 'r', 122);
  await ctx.wait(420);
  ctx.ton('ko'); ctx.fx.beben(7, 300);
  ctx.fx.wort(1210, 560, 'BONK!', { groesse: 56, ms: 1300 });
  ctx.fx.funken(1226, 620, { n: 16, kraft: 340 });
  ctx.mood(a, 'ko'); ctx.arm(a, 'l', 0); ctx.arm(a, 'r', 0);
  nachVorn(ctx, ctx.$('[data-aktion="adrian"]'));
  await ctx.bewege(a, { x: 826, y: 932, rot: 86 }, 520, 'cubic-bezier(.5,0,1,.7)');
  sterne(ctx, 1128, 868);
  await ctx.wait(700);
  e.classList.remove('tanzt');
  ctx.arm(e, 'l', 20); ctx.arm(e, 'r', 20);
  ctx.mood(e, 'schreck');
}
async function verstecken(ctx) {
  const a = ctx.el('adrian'), t = ctx.$('.s6-torte');
  ctx.$('.s6-sterne').style.display = 'none';
  ctx.$('.s6-hinten').appendChild(ctx.$('[data-aktion="adrian"]'));
  void a.getBoundingClientRect();
  ctx.ton('whoosh');
  await ctx.bewege(a, { x: 452, y: 906, s: 0.4, rot: 0 }, 1300);
  a.style.display = 'none';
  ctx.ton('plopp');
  neuKlasse(t, 's6-wackelt');
  ctx.fx.rauch(452, 760, { n: 12, farbe: '#fff2e0', r: 40 });
  ctx.fx.wort(452, 560, 'FLOMP!', { groesse: 48, farbe: '#ffe9b8', ms: 1200 });
  await ctx.wait(900);
  ctx.$('.s6-tortenhand').classList.add('s6-winkt');
}

/* ---------- Die Sprechstunde ---------- */
async function sprechstunde(ctx, key) {
  neuStart(ctx);
  const z = ctx.z, g = GAESTE[key], f = ctx.el(key);
  Object.assign(z, { phase: 'gespraech', gast: key, zuletzt: key });
  knoepfe(ctx);
  ctx.status(g.name + ' kommt in die Küche. Erst ausreden lassen, dann „Mhm.“');
  zeig(ctx, f, { x: 1420 });
  ctx.mood(f, g.start);
  if (g.auftritt) g.auftritt(ctx, f);
  await ctx.geh(f, GAST_X, 1250);

  const anteil = 100 / g.zeilen.length;
  for (let i = 0; i < g.zeilen.length; i++) {
    const [text, antwort, stimmung] = g.zeilen[i];
    ctx.hush();
    ctx.mood(f, stimmung);
    z.redet = true; z.frueh = false;
    ctx.say(f, text, { bleibt: true });
    if (g.akt && g.akt[i]) g.akt[i](ctx);
    ctx.status(`Zuhören … (${i + 1} von ${g.zeilen.length}) – noch nicht dazwischenreden.`);
    await ctx.wait(dauerText(ctx, text));
    z.redet = false;

    const guete = await lauschen(ctx, f, g);
    ctx.hush();
    mhmSagen(ctx, antwort);
    glas(ctx, z.trost + (guete === 'gut' ? anteil : anteil * 0.6));
    kurz(ctx, ctx.$('.s6-glas'), 's6-hops', 650);
    ctx.ton('tropfen');
    ctx.mood(f, 'lieb');
    ctx.fx.steigen(GAST_X, 520, { zeichen: '♥', n: guete === 'gut' ? 7 : 3, farbe: '#ff7a9a', r: 13, breite: 60, dauer: 1700 });
    ctx.status(guete === 'gut' ? 'Perfekt getimt. Der Seelentrost steigt.' : 'Etwas spät – es wirkt trotzdem.');
    await ctx.wait(1350);
  }
  await dank(ctx, key);
}

function lauschen(ctx, f, g) {
  const z = ctx.z;
  return new Promise(res => {
    const offen = (z.offen = { res, spaet: false });
    cue(ctx, true);
    ctx.status('Jetzt! Sag „Mhm.“');
    ctx.later(3600, () => {
      if (z.offen !== offen) return;
      offen.spaet = true;
      cue(ctx, true, true);
      ctx.hush();
      ctx.mood(f, 'sorge');
      ctx.say(f, g.spaet, { bleibt: true });
      ctx.status('Dein Gegenüber wartet … sag „Mhm.“');
    });
  });
}

function mhm(ctx) {
  const z = ctx.z;
  if (z.phase === 'gespraech') {
    if (z.offen) {
      const o = z.offen;
      z.offen = null;
      cue(ctx, false);
      o.res(o.spaet ? 'spaet' : 'gut');
    } else if (z.redet) {
      ctx.ton('mhm');
      neuKlasse(ctx.el('jacques'), 's6-nickt');
      kurz(ctx, ctx.$('.s6-glas'), 's6-nein', 500);
      ctx.fx.wort(762, 300, 'zu früh!', { groesse: 36, farbe: '#e8dcff', ms: 900 });
      if (!z.frueh) { z.frueh = true; glas(ctx, z.trost - 5, 300); }
      ctx.status('Zu früh! Erst ausreden lassen …');
    }
    return;
  }
  mhmSagen(ctx, ctx.zufall(['Mhm.', 'Mhm, …', 'Hmmm.', 'Mhm!', 'Mhmmm.']));
}

async function dank(ctx, key) {
  const z = ctx.z, g = GAESTE[key], f = ctx.el(key);
  const perfekt = z.trost > 99;
  const warSchon = REIHE.every(k => z.getroestet[k]);
  ctx.hush();
  ctx.mood(f, key === 'emil' ? 'froh' : 'lieb');
  ctx.mood('jacques', 'lieb');
  ctx.licht('gold');
  ctx.say(f, g.dank, { bleibt: true });
  if (g.nachDank) g.nachDank(ctx);
  ctx.ton(perfekt ? 'fanfare' : 'kling');
  ctx.fx.steigen(GAST_X, 580, { zeichen: '♥', n: 18, farbe: '#ff7a9a', r: 16, breite: 90, dauer: 3200 });
  if (perfekt) ctx.fx.konfetti(930, 480, { n: 90 });
  z.getroestet[key] = true;
  const alle = REIHE.every(k => z.getroestet[k]);
  const pct = Math.round(z.trost);
  ctx.status(`${perfekt ? 'Perfekter Seelentrost' : 'Seelentrost'}: ${pct} %. ${g.name} ist getröstet.`);
  knoepfe(ctx);
  await ctx.wait(Math.max(2600, dauerText(ctx, g.dank) + 1800));

  z.phase = 'frei';
  knoepfe(ctx);
  ctx.hush();
  ctx.licht('normal');
  ctx.mood('jacques', 'neutral');
  motteAuf(ctx);
  f.classList.remove('tanzt');
  f.querySelectorAll('.s6-traene').forEach(t => t.remove());
  await ctx.geh(f, 1760, 1600);
  f.style.display = 'none';

  if (alle && !warSchon) {
    orden(ctx);
    ctx.ton('applaus');
    ctx.fx.konfetti(762, 260, { n: 130 });
    ctx.fx.wort(762, 250, 'Chef-Seelsorger!', { groesse: 52, ms: 2600 });
    mhmSagen(ctx, 'Mhm.', 'lieb');
    ctx.status('Alle drei getröstet. Jacques trägt jetzt den Orden für Seelsorge. Mhm.');
  } else {
    ctx.status(`Das Glas zeigt ${pct} %. Wer kommt als Nächstes?`);
  }
}

/* ---------- Das Geschenk ---------- */
async function geschenk(ctx) {
  neuStart(ctx);
  const z = ctx.z;
  z.phase = 'geschenk';
  knoepfe(ctx);
  const e = ctx.el('emil'), a = ctx.el('adrian'), p = ctx.$('.s6-geschenk');
  Object.assign(e.dataset, { haltR: '', armR: 0 });
  ctx.kostuem(e, '');
  zeig(ctx, e, { x: 1500, y: 926, s: 1.04 });
  ctx.arm(e, 'l', 26); ctx.mood(e, 'froh');
  p.style.display = '';
  ctx.bewege(p, { x: 1380, y: 794, s: 1 }, 0);
  void p.getBoundingClientRect();
  ctx.status('Felia und Fiona haben Emil ein „Geschenk“ für die Gäste mitgegeben …');
  ctx.bewege(p, { x: 548, y: 794 }, 1900, 'linear');
  ctx.geh(e, 648, 1900);
  await ctx.wait(500);
  await treppeRunter(ctx, { x: 430, y: 892, s: 0.96 }, 1700);
  ctx.mood(a, 'neutral');
  ctx.arm(a, 'l', 40); ctx.arm(a, 'r', 94);
  ctx.mood(e, 'sorge');
  ctx.say(e, 'Ähm, entschuldigen Sie, aber ich müsste hier einmal durch.', { bleibt: true });
  z.tauschbereit = true;
  knoepfe(ctx);
  ctx.status('Dr. Düsterwald hält stumm die Hände auf. Was hat er wohl in der Hosentasche?');
}

async function tauschen(ctx) {
  const z = ctx.z;
  if (!z.tauschbereit) return;
  z.tauschbereit = false;
  knoepfe(ctx);
  const e = ctx.el('emil'), a = ctx.el('adrian'), p = ctx.$('.s6-geschenk'), j = ctx.el('jacques');
  ctx.hush();
  ctx.status('Er kramt … und kramt …');
  ctx.arm(a, 'r', -22); a.classList.add('zittert');
  await ctx.wait(900);
  a.classList.remove('zittert');
  ctx.halt(a, 'r', 'kaese'); ctx.arm(a, 'r', 98); ctx.ton('kling');
  ctx.mood(e, 'staunen');
  ctx.fx.funken(570, 596, { n: 14, kraft: 240 });
  await ctx.say(e, 'Ähm, wenn das so ist, haben wir denke ich einen Deal.', { ms: 2300 });

  ctx.halt(a, 'r', ''); ctx.halt(e, 'r', 'kaese'); ctx.arm(e, 'r', 64); ctx.ton('plopp');
  ctx.arm(e, 'l', 10); ctx.mood(e, 'lieb');
  ctx.arm(a, 'r', 62);
  await ctx.bewege(p, { x: 550, y: 700 }, 600);
  ctx.say(e, 'Ist aber eine Überraschung!', { ms: 1500 });
  ctx.geh(e, 1760, 2300);

  ctx.mood(a, 'staunen');
  p.classList.add('s6-tickt');
  ctx.later(500, () => ctx.fx.wort(430, 430, 'tick … tick', { groesse: 38, farbe: '#fff0c0', ms: 1300 }));
  ctx.status('Das Päckchen tickt.');
  for (let i = 0; i < 4; i++) { ctx.ton('klick'); await ctx.wait(380); }

  const felia = zeig(ctx, 'felia', { x: 240, y: 958, s: 1 }, 200), fiona = zeig(ctx, 'fiona', { x: 80, y: 968, s: 1 }, 200);
  ctx.say(felia, 'Nichts wie weg!', { art: 'rufen', ms: 1500 });
  ctx.geh(felia, 1920, 2300);
  ctx.geh(fiona, 1760, 2300);
  ctx.ton('whoosh');
  await ctx.wait(500);
  a.classList.add('s6-schlurft');
  ctx.bewege(p, { x: 492, y: 632, s: 0.7 }, 1500, 'linear');
  await ctx.bewege(a, { x: 424, y: 744, s: 0.7 }, 1500, 'linear');
  a.classList.remove('s6-schlurft');
  ctx.ton('trommel');
  await ctx.wait(900);
  kaboom(ctx);
  await ctx.wait(1700);

  // Zerzaust zurück
  russ(a);
  ctx.mood(a, 'ko');
  zeig(ctx, a, { x: 430, y: 760, s: 0.72 }, 500);
  a.classList.add('s6-schlurft');
  await ctx.bewege(a, { x: 500, y: 894, s: 0.96 }, 1400, 'linear');
  a.classList.remove('s6-schlurft');
  ctx.arm(a, 'l', 110); ctx.arm(a, 'r', 110);
  await ctx.say(a, 'Kaboom!', { art: 'rufen', ms: 1600 });
  ctx.arm(a, 'l', 20); ctx.arm(a, 'r', 20);
  ctx.ton('ko');
  nachVorn(ctx, ctx.$('[data-aktion="adrian"]'));
  await ctx.bewege(a, { x: 744, y: 932, rot: -88 }, 520, 'cubic-bezier(.5,0,1,.7)');
  ctx.fx.beben(8, 300);
  sterne(ctx, 424, 848);
  await ctx.wait(500);
  zucken(ctx);
  mhmSagen(ctx, 'Mhm.', 'neutral');
  ctx.mood(j, 'neutral');
  z.phase = 'frei';
  knoepfe(ctx);
  ctx.status('Jacques nimmt es zur Kenntnis. Mhm.');
}

function russ(a) {
  a.querySelector('.fig-kopf').insertAdjacentHTML('beforeend',
    '<g fill="#17121c"><ellipse cx="-34" cy="-318" rx="20" ry="13" opacity=".75"/><ellipse cx="30" cy="-368" rx="23" ry="12" opacity=".7"/><ellipse cx="36" cy="-306" rx="13" ry="10" opacity=".65"/><ellipse cx="-6" cy="-294" rx="16" ry="7" opacity=".6"/>' +
    '<path d="M-44 -396 L-70 -446 L-32 -420 L-20 -476 L0 -424 L24 -468 L28 -416 L68 -440 L46 -394Z" opacity=".95"/></g>' +
    '<g fill="none" stroke="#9a8aa8" stroke-width="5" stroke-linecap="round" opacity=".8"><path d="M-30 -478 q-14 -16 0 -30 q14 -14 0 -28"/><path d="M28 -472 q14 -16 0 -30 q-12 -14 2 -26"/></g>');
  a.querySelector('.fig-leben').insertAdjacentHTML('beforeend',
    '<g><path d="M-50 -210 l24 12 l-20 10 l22 14 l-30 4Z M50 -176 l-26 6 l18 16 l-24 12 l32 4Z M-14 -130 l8 -30 l8 22 l10 -16 l4 30Z" fill="#b4cc98" stroke="#fff0d4" stroke-width="2"/>' +
    '<ellipse cx="-20" cy="-250" rx="22" ry="14" fill="#17121c" opacity=".6"/><ellipse cx="22" cy="-110" rx="16" ry="22" fill="#17121c" opacity=".55"/></g>');
}

const STURZ = [{ x: -42, y: 696, rot: 76 }, { x: 40, y: 506, rot: -84 }, { x: 34, y: 636, rot: 14 }, { x: 62, y: 514, rot: 98 }, { x: 170, y: 676, rot: -68 }];

function kaboom(ctx) {
  ctx.$('.s6-geschenk').style.display = 'none';
  weg(ctx, 'adrian');
  ctx.ton('boom');
  ctx.fx.blitz('#ffd08a');
  ctx.fx.beben(28, 900);
  ctx.licht('rot');
  ctx.later(900, () => ctx.licht('normal'));
  ctx.fx.rauch(436, 560, { n: 24, farbe: '#6a5a74', r: 96, dauer: 2400 });
  ctx.fx.rauch(860, 700, { n: 14, farbe: '#fff2dc', r: 60, dauer: 1800 });
  ctx.fx.funken(436, 540, { n: 54, kraft: 820 });
  ctx.fx.konfetti(436, 520, { n: 70, farben: ['#7a2c8a', '#4fd0c0', '#d4508a', '#ffd84a'] });
  ctx.fx.wort(640, 450, 'KABOOM!', { groesse: 108, ms: 1800 });
  ctx.$$('.s6-topf').forEach((t, i) => {
    t.classList.add('s6-gefallen');
    ctx.bewege(t, STURZ[i % STURZ.length], 620 + i * 90, 'cubic-bezier(.45,-.25,.9,.7)');
  });
  [700, 860, 1040].forEach((ms, i) => ctx.later(ms, () => { ctx.ton(['degen', 'kling', 'gong'][i]); ctx.fx.beben(5, 180); }));
  kurz(ctx, ctx.$('.s6-kater').parentNode.parentNode, 's6-wach', 3500);
  kurz(ctx, ctx.$('.s6-kater'), 's6-sprung', 900);
  kurz(ctx, ctx.$('.s6-maus'), 's6-flitzt', 2500);
  kurz(ctx, ctx.$('.s6-fledermaus'), 's6-los', 1900);
  schneiden(ctx, false);
  ctx.mood('jacques', 'schreck');
  ctx.later(1400, () => { ctx.mood('jacques', 'neutral'); schneiden(ctx, true); });
  ctx.status('Pyrotechnik: Zündung!');
}

CS.station('s6', {
  init(ctx) {
    ctx.z = { trost: 0, getroestet: {}, zuletzt: null, begruesst: false };
    const still = text => { if (ctx.z.phase === 'frei') ctx.status(text); };

    ctx.klick('zuhoeren', () => { if (ctx.z.phase === 'frei') sprechstunde(ctx, naechster(ctx)); });
    ctx.klick('wahl', (ev, el) => {
      const key = el.dataset.gast;
      if (ctx.z.phase === 'gespraech' && ctx.z.gast === key) return;
      sprechstunde(ctx, key);
    });
    ctx.klick('mhm', () => mhm(ctx));
    ctx.klick('cue', () => mhm(ctx));
    ctx.klick('koch', () => mhm(ctx));
    ctx.klick('geschenk', () => { if (ctx.z.phase !== 'geschenk') geschenk(ctx); });
    ctx.klick('tauschen', () => tauschen(ctx));

    // Entdeckungen
    ctx.klick('topf', (ev, t) => {
      ctx.ton(t.dataset.ton);
      kurz(ctx, t, 's6-angestossen', 1400);
      const x = t.parentNode.transform.baseVal.getItem(0).matrix.e;
      ctx.fx.steigen(x, 320, { zeichen: '♪', n: 3, farbe: '#ffe9a8', r: 13, breite: 24, dauer: 1200 });
    });
    ctx.klick('kaese', () => {
      ctx.ton('plopp');
      kurz(ctx, ctx.$('.s6-laib'), 's6-wackelt', 1300);
      ctx.fx.steigen(552, 664, { zeichen: '♥', n: 7, farbe: '#ffd84a', r: 12, breite: 46, dauer: 1500 });
      still('Es duftet nach Käseparadies.');
    });
    ctx.klick('katze', (ev, el) => {
      ctx.ton('katze');
      kurz(ctx, el, 's6-wach', 2200);
      ctx.fx.wort(1206, 836, 'Miau?', { groesse: 36, farbe: '#e8dcff', ms: 1100 });
    });
    ctx.klick('maus', () => {
      ctx.ton('quietsch');
      kurz(ctx, ctx.$('.s6-maus'), 's6-flitzt', 2450);
      still('Die Maus hat Beute gemacht. Emil darf das nie erfahren.');
    });
    ctx.klick('kessel', () => {
      ctx.ton('dampf');
      ctx.fx.rauch(652, 540, { n: 9, farbe: '#fff0d8', r: 28, dauer: 1300 });
      still('Die Suppe braucht noch. Mhm.');
    });
    ctx.klick('uhr', () => {
      ctx.ton('plopp');
      kurz(ctx, ctx.$('.s6-kuckuck'), 's6-ruft', 1500);
      ctx.fx.wort(570, 180, 'Kuckuck!', { groesse: 32, farbe: '#fff0c0', ms: 1200 });
    });
    ctx.klick('fenster', () => {
      ctx.ton('whoosh');
      kurz(ctx, ctx.$('.s6-fledermaus'), 's6-los', 1850);
      still('Eine Fledermaus. In diesem Haus fast beruhigend.');
    });
    ctx.klick('kraut', () => {
      ctx.ton('knarren');
      ctx.fx.rauch(436, 216, { n: 9, farbe: '#b9c870', r: 20, dauer: 1100 });
      still('Rosmarin, Lavendel und eine Prise Geheimnis.');
    });
    ctx.klick('stickbild', () => {
      ctx.ton('kling');
      ctx.fx.funken(756, 154, { n: 14, kraft: 220 });
      still('Der Leitspruch der Küche, sorgfältig gestickt: „Mhm.“');
    });
    ctx.klick('adrian', () => {
      const a = ctx.el('adrian');
      if (a.style.display === 'none') return;
      const p = ctx.pos(a);
      ctx.ton('knarren');
      ctx.fx.wort(p.x, p.y - 440 * p.s, 'Kääääse …', { groesse: 34, farbe: '#d6f0b0', ms: 1100 });
    });

    // Der Zombie ist nur zeitweise da – keine unsichtbare Tab-Station
    ctx.$('[data-aktion="adrian"]').setAttribute('tabindex', '-1');

    aufraeumen(ctx);
  },
  enter(ctx) {
    if (ctx.z.begruesst) return;
    ctx.later(1700, () => {
      if (ctx.z.phase !== 'frei' || ctx.z.begruesst) return;
      ctx.z.begruesst = true;
      mhmSagen(ctx, 'Mhm.');
      ctx.status('Nachts in der Küche: Wer braucht Trost? Tippe auf „Ohr leihen“ oder die Tafel.');
    });
  },
  demo(ctx) {
    aufraeumen(ctx);
    const z = ctx.z;
    z.begruesst = true;
    z.getroestet.graf = true;
    z.zuletzt = 'graf';
    knoepfe(ctx);
    const g = zeig(ctx, 'graf', { x: GAST_X });
    ctx.mood(g, 'lieb');
    ctx.$('.s6-augenpaar').classList.add('s6-weg');
    const a = zeig(ctx, 'adrian', { x: 566, y: 876, s: 0.92 });
    ctx.arm(a, 'l', 90); ctx.arm(a, 'r', 58);
    ctx.mood(a, 'staunen');
    pfanne(a); grossKaese(a);
    ctx.$('.s6-laib').style.display = 'none';
    const m = zeig(ctx, 'motte', { x: 696, y: 930, s: 0.92, rot: -88 });
    ctx.mood(m, 'ko');
    nachVorn(ctx, m);
    sterne(ctx, 416, 846);
    glas(ctx, 100, 900);
    ctx.licht('gold');
    ctx.mood('jacques', 'lieb');
    ctx.say('jacques', 'Mhm.', { bleibt: true });
    ctx.say(g, 'Ihr findet einfach immer die richtigen Worte.', { bleibt: true });
    ctx.fx.wort(430, 440, 'BONG!', { groesse: 62, ms: 4000 });
    ctx.later(500, () => {
      ctx.fx.konfetti(930, 470, { n: 90 });
      ctx.fx.steigen(GAST_X, 600, { zeichen: '♥', n: 16, farbe: '#ff7a9a', r: 16, breite: 100, dauer: 3200 });
    });
    ctx.status('Perfekter Seelentrost: 100 %. Der Graf ist getröstet.');
  }
});
