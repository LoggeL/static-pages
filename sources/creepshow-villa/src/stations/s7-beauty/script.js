/* Station VII: Lucys „Beautyraum“.
 * Ablauf: ankunft → sitzt → ertappt → verhoer → kuschel → allein → klammer → ende */
const NS = 'http://www.w3.org/2000/svg';

const KNOEPFE = {
  ankunft: ['platz', 'sammlung', 'pudern'],
  sitzt: ['kitzeln', 'sammlung', 'pudern'],
  ertappt: ['tuer'],
  verhoer: ['laken'],
  kuschel: ['ausloeser'],
  allein: ['klammer'],
  klammer: ['knacken'],
  ende: []
};
const STATUS = {
  ankunft: 'Lass dir die Instrumente zeigen – oder bitte Clara, Platz zu nehmen.',
  sitzt: 'Halte die Feder gedrückt, bis das Geständnis auf Band ist!',
  ertappt: 'Geständnis im Kasten! Aber … hat da nicht die Tür geknarrt?',
  verhoer: 'Eine Stunde später: Lucy hat noch ein Druckmittel unter dem Laken.',
  kuschel: 'Captain Kuschel ist in Gefahr! Lucy greift nach dem Auslöser.',
  allein: 'Lucy ist weg. Aber Clara hat da eine Idee …',
  klammer: 'Drücke „Jetzt knacken!“, wenn die Haarklammer im goldenen Feld ist.',
  ende: 'Entkommen! Captain Kuschel allerdings … nicht. „Von vorn“ spielt die Szene noch einmal.'
};

/* Zeitpunkte (Prozent) und Sätze des Geständnisses */
const GESTAENDNIS = [
  [3, 'lucy', 'Jahrelang war das hier mein Leben, mein Erbe!'],
  [12, 'clara', 'Lass das, bitte! Hihihi!'],
  [27, 'lucy', 'All die Unfälle und Zwischenfälle zu planen …'],
  [51, 'lucy', 'Meine Versuche, auch dich zu beseitigen, sind gescheitert!'],
  [75, 'lucy', 'Jetzt müssen nur noch alle Papiere vernichtet werden!']
];

/* Haarklammer: Lage und Breite des goldenen Felds, Tempo */
const STIFTE = [
  { mitte: 745, breite: 100, tempo: 1.9 },
  { mitte: 872, breite: 86, tempo: 2.3 },
  { mitte: 790, breite: 72, tempo: 2.7 }
];

const zeig = (ctx, id, an) => { const n = ctx.$('#' + id); if (n) n.style.display = an ? '' : 'none'; };
const svgNeu = (art, attr = {}) => {
  const n = document.createElementNS(NS, art);
  for (const k in attr) n.setAttribute(k, attr[k]);
  return n;
};

function knoepfe(ctx) {
  const z = ctx.z, liste = KNOEPFE[z.stufe];
  ctx.$$('.regie__knoepfe [data-aktion]').forEach(b => {
    b.hidden = !liste.includes(b.dataset.aktion);
    // Der Halteknopf bleibt immer bedienbar, die anderen pausieren während eines Ablaufs
    b.disabled = z.busy && b.dataset.aktion !== 'kitzeln';
  });
}
function stufe(ctx, name) {
  ctx.z.stufe = name;
  ctx.z.busy = false;
  knoepfe(ctx);
  ctx.status(STATUS[name]);
}
function sperre(ctx, text) {
  ctx.z.busy = true;
  ctx.z.token++;
  ctx.z.haelt = false;
  knoepfe(ctx);
  if (text !== undefined) ctx.status(text);
}
const lucyDa = z => !['allein', 'klammer', 'ende'].includes(z.stufe);

/* ---------- Zubehör an Figuren (wandert mit der Figur) ---------- */
function puderflecken(ctx) {
  const kopf = ctx.el('clara').querySelector('.fig-kopf');
  if (kopf.querySelector('.s7-puderfleck')) return;
  const g = svgNeu('g', { class: 's7-puderfleck' });
  [[-36, -322, 15, 10], [36, -322, 15, 10], [1, -331, 8, 6], [6, -384, 18, 8]].forEach(([cx, cy, rx, ry]) =>
    g.appendChild(svgNeu('ellipse', { cx, cy, rx, ry, fill: '#fff2f6', opacity: '.8' })));
  kopf.appendChild(g);
}
function haarklammer(ctx, an) {
  const kopf = ctx.el('clara').querySelector('.fig-kopf');
  const alt = kopf.querySelector('.s7-klammer');
  if (alt) alt.remove();
  if (!an) return;
  const g = svgNeu('g', { class: 's7-klammer' });
  const d = 'M-6 -310 L40 -322 Q50 -322 48 -314 Q46 -308 38 -310 L2 -303';
  g.appendChild(svgNeu('path', { d, fill: 'none', stroke: '#2a1626', 'stroke-width': 7, 'stroke-linecap': 'round' }));
  g.appendChild(svgNeu('path', { d, fill: 'none', stroke: '#f7dc96', 'stroke-width': 3.5, 'stroke-linecap': 'round' }));
  g.appendChild(svgNeu('circle', { cx: 47, cy: -316, r: 6, fill: '#e0467a', stroke: '#ffd0e0', 'stroke-width': 2 }));
  kopf.appendChild(g);
}
function sterne(ctx, an) {
  const kopf = ctx.el('wilson').querySelector('.fig-kopf');
  const alt = kopf.querySelector('.s7-sterne-w');
  if (alt) alt.remove();
  if (!an) return;
  const aussen = svgNeu('g', { class: 's7-sterne-w', transform: 'translate(0 -448) scale(1 .38)' });
  const dreh = svgNeu('g', { class: 's7-sterne' });
  [0, 120, 240].forEach(w => {
    const p = Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 11 : 27;
      const m = (w * Math.PI) / 180;
      return `${(Math.cos(m) * 86 + Math.cos(a) * r).toFixed(1)},${(Math.sin(m) * 86 + Math.sin(a) * r).toFixed(1)}`;
    }).join(' ');
    dreh.appendChild(svgNeu('polygon', { points: p, fill: '#ffe45a', stroke: '#8a5a10', 'stroke-width': 3, 'stroke-linejoin': 'round' }));
  });
  aussen.appendChild(dreh);
  kopf.appendChild(aussen);
}
function seile(ctx, an) {
  const w = ctx.el('wilson');
  w.querySelectorAll('.s7-seil').forEach(n => n.remove());
  w.querySelectorAll('.fig-arm').forEach(a => (a.style.display = an ? 'none' : ''));
  if (!an) return;
  const g = svgNeu('g', { class: 's7-seil' });
  ['M-56 -250 Q0 -226 58 -246', 'M-60 -214 Q0 -192 62 -218', 'M-58 -182 Q0 -162 58 -184', 'M-50 -232 Q0 -214 52 -178'].forEach(d => {
    g.appendChild(svgNeu('path', { d, fill: 'none', stroke: '#6b4a22', 'stroke-width': 13, 'stroke-linecap': 'round' }));
    g.appendChild(svgNeu('path', { d, fill: 'none', stroke: '#d9b676', 'stroke-width': 9, 'stroke-linecap': 'round' }));
    g.appendChild(svgNeu('path', { d, fill: 'none', stroke: '#8a6a34', 'stroke-width': 9, 'stroke-dasharray': '2 9' }));
  });
  const kopf = w.querySelector('.fig-kopf');
  kopf.parentNode.insertBefore(g, kopf);
}

/* ---------- Bühnenumbauten ---------- */
function federAn(ctx, an) {
  const lucy = ctx.el('lucy');
  const feder = ctx.$('#s7-feder');
  zeig(ctx, 's7-feder', an);
  if (an) {
    const p = ctx.pos(lucy);
    ctx.halt(lucy, 'l', '');
    ctx.arm(lucy, 'l', 85);
    ctx.bewege(feder, { x: p.x - 144, y: p.y - 266, s: 0.82, rot: -18 });
  }
}
function claraSetzen(ctx) {
  const clara = ctx.el('clara');
  ctx.bewege(clara, { x: 630, y: 938 });
  ctx.$('#s7-clara-w').setAttribute('clip-path', 'url(#s7-clip-sitz)');
  zeig(ctx, 's7-schoss', true);
  ctx.arm(clara, 'l', 0);
  ctx.arm(clara, 'r', 0);
}
function gurteZu(ctx) {
  zeig(ctx, 's7-gurte', true);
  ctx.$$('.s7-gurt').forEach(g => g.classList.remove('s7-ab', 's7-auf'));
}
function tuerZurueck(ctx) {
  const blatt = ctx.$('#s7-tuerblatt');
  blatt.classList.remove('s7-t-halb', 's7-t-schlag', 's7-t-offen', 's7-t-zu', 'cs-hinweis');
  ctx.$('#s7-tuer-hinten').appendChild(blatt);
  zeig(ctx, 's7-adrian-w', false);
}
function wilsonNachVorn(ctx) {
  ctx.$('#s7-vorne').appendChild(ctx.$('#s7-wilson-w'));
}
function balken(ctx) {
  const p = Math.min(100, ctx.z.rec);
  ctx.$('#s7-balken').setAttribute('width', (264 * p) / 100);
  ctx.$('#s7-prozent').textContent = p <= 0 ? 'Band bereit' : p >= 100 ? 'Geständnis im Kasten!' : `Aufnahme läuft: ${Math.floor(p)} %`;
}
function kitzelEffekt(ctx, an) {
  const clara = ctx.el('clara');
  ctx.svg.classList.toggle('s7-kitzelt', an);
  ctx.$('#s7-band').classList.toggle('s7-nimmt', an);
  clara.classList.toggle('s7-lacht', an);
}

/* Bricht laufende Plaudereien ab und stellt Lucys Pose wieder her */
function abbrechen(ctx) {
  const z = ctx.z;
  z.token++;
  ctx.$$('.s7-inst').forEach(n => n.classList.remove('s7-vor'));
  if (!z.vorfuehrung) return;
  z.vorfuehrung = false;
  if (z.stufe === 'sitzt') federAn(ctx, true);
  else if (z.stufe === 'ankunft') ctx.arm('lucy', 'l', 40);
}

/* ---------- Ankunft: Platz nehmen ---------- */
async function platz(ctx) {
  const z = ctx.z;
  if (z.stufe !== 'ankunft' || z.busy) return;
  abbrechen(ctx);
  sperre(ctx, 'Wer schleicht denn da herein?');
  ctx.hush();
  const clara = ctx.el('clara'), lucy = ctx.el('lucy'), wilson = ctx.el('wilson');
  ctx.arm(lucy, 'l', 80);
  ctx.mood(lucy, 'froh');
  ctx.say(lucy, 'Nimm doch erstmal Platz.', { ms: 1900 });
  await ctx.geh(wilson, { x: 1172 }, 1400);
  ctx.mood(wilson, 'schlau');
  ctx.mood(clara, 'staunen');
  await ctx.say(clara, 'Wilson ist da, mit dem Recorder. Also gut …', { art: 'denken', ms: 2100 });
  ctx.mood(clara, 'neutral');
  ctx.arm(lucy, 'l', 25);
  await ctx.geh(clara, { x: 630, y: 938 }, 900);
  claraSetzen(ctx);
  ctx.ton('plopp');
  await ctx.wait(250);
  ctx.say(lucy, 'Na geht doch.', { ms: 1200 });
  zeig(ctx, 's7-gurte', true);
  const gurte = ['s7-gurt-m', 's7-gurt-l', 's7-gurt-r'].map(id => ctx.$('#' + id));
  gurte.forEach(g => g.classList.add('s7-ab'));
  ctx.$('.s7-stuhl-vorn').classList.add('s7-gedreht');
  for (const g of gurte) {
    await ctx.wait(420);
    g.classList.remove('s7-ab');
    ctx.ton('schnapp');
  }
  ctx.mood(clara, 'sorge');
  await ctx.say(clara, 'Und das ist jetzt nötig, weil …?', { ms: 1800 });
  await ctx.say(lucy, 'Zur Sicherheit. Im Auto schnallt man sich ja auch an!', { ms: 2600 });
  await ctx.geh(lucy, { x: 866 }, 400);
  ctx.mood(lucy, 'schlau');
  federAn(ctx, true);
  ctx.ton('whoosh');
  z.rec = 0;
  zeig(ctx, 's7-band', true);
  balken(ctx);
  stufe(ctx, 'sitzt');
  ctx.say(lucy, 'Und jetzt kitzeln wir die Informationen aus dir heraus.', { ms: 3000 });
}

/* ---------- Kitzeln ---------- */
function kitzelStart(ctx) {
  const z = ctx.z;
  if (z.stufe !== 'sitzt' || z.busy) return;
  abbrechen(ctx);
  z.haelt = true;
  ctx.hush();
  // Auch kurzes Antippen bringt das Band voran
  z.rec = Math.min(100, z.rec + 4);
  kitzelEffekt(ctx, true);
  ctx.mood('clara', 'lieb');
  ctx.mood('lucy', 'boese');
  ctx.ton('kichern');
  z.partikel = 0;
  z.lacher = 0;
  balken(ctx);
  if (z.rec >= 100) ertappt(ctx);
}
function kitzelEnde(ctx) {
  const z = ctx.z;
  if (!z.haelt) return;
  z.haelt = false;
  kitzelEffekt(ctx, false);
  if (z.stufe !== 'sitzt') return;
  ctx.mood('clara', 'sorge');
  ctx.mood('lucy', 'schlau');
  ctx.status(`Band bei ${Math.floor(z.rec)} % – weiterkitzeln, Lucy redet gerade so schön!`);
}
function kitzelTakt(ctx, dt) {
  const z = ctx.z;
  if (!z.haelt || z.stufe !== 'sitzt' || z.busy) return;
  const vorher = z.rec;
  z.rec = Math.min(100, z.rec + dt * 10.5);
  balken(ctx);
  while (z.satz < GESTAENDNIS.length && z.rec >= GESTAENDNIS[z.satz][0]) {
    const [, wer, text] = GESTAENDNIS[z.satz++];
    ctx.say(wer, text, { ms: wer === 'clara' ? 1500 : 2700 });
  }
  z.partikel -= dt;
  if (z.partikel <= 0) {
    z.partikel = 0.42;
    ctx.fx.steigen(ctx.zufall([548, 585, 700]), ctx.zufall([555, 600, 640]), { n: 1, farbe: ctx.zufall(['#fff3a0', '#ffb0d0', '#ffffff']), r: 14, breite: 18, dauer: 1200, zeichen: ctx.zufall(['hihi!', 'haha!', 'hehe!']) });
  }
  z.lacher -= dt;
  if (z.lacher <= 0) { z.lacher = 1.15; ctx.ton('kichern'); }
  if (Math.floor(vorher / 10) !== Math.floor(z.rec / 10)) ctx.status(`Geständnis auf Band: ${Math.floor(z.rec)} %`);
  if (z.rec >= 100) ertappt(ctx);
}

/* ---------- Wilson springt vor ---------- */
async function ertappt(ctx) {
  const z = ctx.z;
  z.stufe = 'ertappt';
  sperre(ctx, 'Das Geständnis ist auf Band!');
  kitzelEffekt(ctx, false);
  ctx.hush();
  const clara = ctx.el('clara'), lucy = ctx.el('lucy'), wilson = ctx.el('wilson');
  ctx.ton('kling');
  federAn(ctx, false);
  ctx.halt(lucy, 'l', 'feder');
  ctx.arm(lucy, 'l', 20);
  ctx.mood(lucy, 'schreck');
  ctx.mood(clara, 'froh');
  wilsonNachVorn(ctx);
  ctx.mood(wilson, 'wut');
  ctx.ton('whoosh');
  await ctx.bewege(wilson, { x: 1128, y: 852 }, 220, 'ease-out');
  ctx.arm(wilson, 'l', 138);
  await ctx.bewege(wilson, { x: 1096, y: 916 }, 200, 'ease-in');
  ctx.ton('trommel');
  ctx.fx.beben(8, 300);
  ctx.fx.konfetti(1040, 520, { n: 40, dauer: 1700 });
  await ctx.say(wilson, 'Hört sofort auf! Wir haben genug gehört.', { art: 'rufen', ms: 2300 });
  await ctx.say(lucy, 'Was hat das zu bedeuten?', { ms: 1700 });
  ctx.mood(wilson, 'froh');
  await ctx.say(wilson, 'Wir waren euch immer einen Schritt voraus.', { ms: 2300 });
  ctx.mood(clara, 'schlau');
  await ctx.say(clara, 'Wer hat wem jetzt eine Falle gestellt, hm?', { ms: 2300 });
  ctx.say(wilson, 'Genau, ihr seid sowas von geliefert!', { ms: 3200 });
  zeig(ctx, 's7-band', false);
  ctx.$('#s7-tuerblatt').classList.add('cs-hinweis');
  ctx.ton('knarren');
  stufe(ctx, 'ertappt');
}

/* ---------- Die Tür ---------- */
async function tuerSchlag(ctx) {
  const z = ctx.z;
  if (z.stufe !== 'ertappt' || z.busy) return;
  sperre(ctx, 'Oh nein …');
  ctx.hush();
  const clara = ctx.el('clara'), lucy = ctx.el('lucy'), wilson = ctx.el('wilson'), adrian = ctx.el('adrian');
  const blatt = ctx.$('#s7-tuerblatt');
  zeig(ctx, 's7-band', false);
  tuerZurueck(ctx);
  zeig(ctx, 's7-adrian-w', true);
  ctx.mood(adrian, 'staunen');
  ctx.arm(adrian, 'r', 0);
  ctx.ton('knarren');
  blatt.classList.add('s7-t-halb');
  await ctx.wait(160);
  wilsonNachVorn(ctx);
  ctx.$('#s7-vorne').appendChild(blatt);
  blatt.getBoundingClientRect();
  blatt.classList.replace('s7-t-halb', 's7-t-schlag');
  await ctx.wait(110);
  ctx.ton('ko');
  ctx.fx.wort(1070, 420, 'WUMMS!', { groesse: 66, ms: 1500 });
  ctx.fx.beben(20, 560);
  ctx.fx.funken(1080, 600, { n: 30 });
  ctx.mood(wilson, 'ko');
  ctx.arm(wilson, 'l', 70);
  ctx.arm(wilson, 'r', 70);
  ctx.halt(wilson, 'l', '');
  ctx.bewege(wilson, { x: 1118, y: 930, rot: 17 }, 260, 'cubic-bezier(.3,1.8,.5,1)');
  ctx.mood(lucy, 'staunen');
  ctx.mood(clara, 'schreck');
  await ctx.wait(420);
  blatt.classList.replace('s7-t-schlag', 's7-t-offen');
  sterne(ctx, true);
  zeig(ctx, 's7-kaputt', true);
  ctx.ton('plopp');
  await ctx.wait(500);
  ctx.arm(adrian, 'r', 152);
  await ctx.say(adrian, 'Hm …?', { art: 'denken', ms: 1700 });
  ctx.arm(adrian, 'r', 0);
  await ctx.wait(250);
  ctx.ton('knarren');
  blatt.classList.replace('s7-t-offen', 's7-t-halb');
  blatt.classList.add('s7-t-zu');
  await ctx.wait(420);
  tuerZurueck(ctx);
  ctx.ton('klick');
  ctx.mood(lucy, 'boese');
  await ctx.say(lucy, 'Ohhh, sieht so aus, als wäre euer Beweis hin …', { ms: 2500 });
  await ctx.geh(lucy, { x: 804 }, 500);
  await ctx.bewege(lucy, { y: 872 }, 180, 'ease-out');
  await ctx.bewege(lucy, { y: 920 }, 110, 'ease-in');
  ctx.ton('schnapp');
  ctx.fx.beben(8, 260);
  ctx.fx.funken(794, 950, { n: 18, farbe: '#cfd8e4', kraft: 320 });
  ctx.fx.wort(760, 905, 'KNIRSCH!', { groesse: 46, ms: 1100 });
  await ctx.wait(500);
  ctx.mood(clara, 'sorge');
  await ctx.say(lucy, 'Also, wie war das nochmal mit der Urkunde?', { ms: 2400 });
  zeig(ctx, 's7-karte', true);
  ctx.ton('gong');
  await ctx.wait(500);
  verhoerAufbau(ctx);
  await ctx.wait(2100);
  zeig(ctx, 's7-karte', false);
  verhoer(ctx);
}

function verhoerAufbau(ctx) {
  const clara = ctx.el('clara'), lucy = ctx.el('lucy'), wilson = ctx.el('wilson');
  tuerZurueck(ctx);
  ctx.$('#s7-schloss').style.display = 'none';
  zeig(ctx, 's7-band', false);
  zeig(ctx, 's7-paravent', false);
  sterne(ctx, false);
  claraSetzen(ctx);
  gurteZu(ctx);
  ctx.mood(clara, 'lieb');
  clara.classList.add('s7-lacht');
  ctx.bewege(lucy, { x: 866, y: 914 });
  ctx.mood(lucy, 'wut');
  federAn(ctx, true);
  ctx.svg.classList.add('s7-kitzelt');
  wilsonNachVorn(ctx);
  ctx.$('#s7-wilson-w').setAttribute('clip-path', 'url(#s7-clip-hocke)');
  zeig(ctx, 's7-wbeine', true);
  ctx.$('#s7-vorne').appendChild(ctx.$('#s7-wbeine'));
  ctx.halt(wilson, 'l', '');
  ctx.arm(wilson, 'l', 0);
  ctx.arm(wilson, 'r', 0);
  ctx.bewege(wilson, { x: 1175, y: 1040, rot: 0 });
  ctx.mood(wilson, 'schlaf');
  seile(ctx, true);
  zeig(ctx, 's7-tisch', true);
}

async function verhoer(ctx) {
  const clara = ctx.el('clara'), lucy = ctx.el('lucy'), wilson = ctx.el('wilson');
  ctx.status('Eine Stunde später …');
  await ctx.say(lucy, 'Du bist deutlich zäher als gedacht. Das geht jetzt schon eine Stunde so.', { ms: 3200 });
  clara.classList.remove('s7-lacht');
  ctx.svg.classList.remove('s7-kitzelt');
  ctx.mood(clara, 'schlau');
  await ctx.say(clara, 'Du kannst lange warten, bis ich dir etwas verrate.', { ms: 2400 });
  ctx.mood(wilson, 'sorge');
  await ctx.say(wilson, 'Aber die Zeit läuft euch davon!', { ms: 2100 });
  ctx.mood(lucy, 'schlau');
  federAn(ctx, false);
  ctx.halt(lucy, 'l', 'feder');
  ctx.arm(lucy, 'l', 20);
  ctx.say(lucy, 'Wartet, ich habe eine viel bessere Idee …', { ms: 2800 });
  ctx.$('#s7-laken').classList.add('cs-hinweis');
  stufe(ctx, 'verhoer');
}

/* ---------- Captain Kuschel ---------- */
async function lueften(ctx) {
  const z = ctx.z;
  if (z.stufe !== 'verhoer' || z.busy) return;
  sperre(ctx, 'Was ist unter dem Laken?');
  ctx.hush();
  const lucy = ctx.el('lucy'), wilson = ctx.el('wilson'), laken = ctx.$('#s7-laken');
  laken.classList.remove('cs-hinweis');
  ctx.halt(lucy, 'l', '');
  ctx.arm(lucy, 'r', 110);
  ctx.mood(lucy, 'boese');
  await ctx.say(lucy, 'Oh doch …', { ms: 1100 });
  ctx.ton('whoosh');
  laken.classList.add('s7-weg');
  ctx.bewege(laken, { x: 190, y: -330, rot: 22 }, 700);
  ctx.licht('spot', 990, 730, 285);
  await ctx.wait(450);
  ctx.ton('boom');
  ctx.arm(lucy, 'r', 40);
  ctx.mood(wilson, 'schreck');
  wilson.classList.add('zittert');
  ctx.fx.steigen(990, 720, { n: 8, farbe: '#ffd0e0', r: 9, breite: 80, dauer: 1800, zeichen: '♥' });
  await ctx.wait(1100);
  ctx.licht('normal');
  await ctx.say(wilson, 'Captain Kuschel! Das wagt ihr nicht!', { art: 'rufen', ms: 2300 });
  wilson.classList.remove('zittert');
  ctx.$('#s7-hebel').classList.add('cs-hinweis');
  stufe(ctx, 'kuschel');
}

async function ausloesen(ctx) {
  const z = ctx.z;
  if (z.stufe !== 'kuschel' || z.busy) return;
  sperre(ctx, 'Nicht die Ohren!');
  ctx.hush();
  const clara = ctx.el('clara'), lucy = ctx.el('lucy'), wilson = ctx.el('wilson'), hase = ctx.el('kuschel');
  const beil = ctx.$('#s7-beil'), hebel = ctx.$('#s7-hebel');
  hebel.classList.remove('cs-hinweis');
  hebel.classList.add('s7-ruck');
  beil.classList.add('s7-ruck');
  hase.classList.add('zittert');
  wilson.classList.add('zittert');
  ctx.mood(wilson, 'schreck');
  ctx.mood(clara, 'schreck');
  ctx.arm(lucy, 'r', 62);
  ctx.ton('trommel');
  await ctx.say(lucy, 'Ach ja …?', { ms: 1500 });
  await ctx.say(wilson, 'Okay, okay, okay!! Aber lasst Captain Kuschel frei!', { art: 'rufen', ms: 2600 });
  hebel.classList.remove('s7-ruck');
  beil.classList.remove('s7-ruck');
  hase.classList.remove('zittert');
  wilson.classList.remove('zittert');
  ctx.arm(lucy, 'r', 10);
  await ctx.say(lucy, 'Erst die Informationen. Wo ist die Urkunde?', { ms: 2300 });
  ctx.mood(wilson, 'traurig');
  await ctx.say(wilson, 'Clara hat die Urkunde nicht mehr. Mia hat sie versteckt.', { ms: 2800 });
  ctx.mood(lucy, 'schreck');
  await ctx.say(lucy, 'Diese Kleine?!', { ms: 1500 });
  ctx.mood(clara, 'wut');
  clara.classList.add('zittert');
  ctx.ton('knarren');
  await ctx.say(clara, 'Wehe, du tust ihr etwas, du Monster!', { art: 'rufen', ms: 2300 });
  clara.classList.remove('zittert');
  ctx.mood(lucy, 'sorge');
  await ctx.say(lucy, 'Hehe … ich muss dann auch ganz dringend los.', { ms: 2400 });
  // Lucy schnappt sich den Hasen und verschwindet nach rechts
  const vorne = ctx.$('#s7-vorne');
  vorne.appendChild(ctx.$('#s7-lucy-w'));
  vorne.appendChild(ctx.$('#s7-kuschel-w'));
  // Der Tisch ist verkleinert: Hase in Bühnenkoordinaten übernehmen
  ctx.bewege(hase, { x: 990, y: 836, s: 0.644 });
  hase.getBoundingClientRect();
  ctx.flip(lucy, true);
  ctx.arm(lucy, 'l', 95);
  ctx.ton('plopp');
  await ctx.bewege(hase, { x: 1010, y: 758, rot: -8 }, 350);
  ctx.ton('whoosh');
  ctx.geh(lucy, { x: 1740 }, 1900);
  await ctx.bewege(hase, { x: 1884, y: 750, rot: 10 }, 1900, 'linear');
  ctx.mood(wilson, 'traurig');
  ctx.mood(clara, 'wut');
  await ctx.say(wilson, 'Captain Kuschel!!', { art: 'rufen', ms: 1700 });
  await ctx.say(clara, 'Was hat das zu bedeuten? Hallo? Na toll!', { ms: 2400 });
  ctx.mood(clara, 'sorge');
  stufe(ctx, 'allein');
}

/* ---------- Haarklammer ---------- */
function schlossZeichnen(ctx) {
  const z = ctx.z, st = STIFTE[Math.min(z.stift, STIFTE.length - 1)];
  const breite = st.breite + (z.fehl >= 3 ? 34 : 0);
  z.zone = { mitte: st.mitte, breite };
  const zone = ctx.$('#s7-zone'), kern = ctx.$('#s7-zonekern');
  zone.setAttribute('x', st.mitte - breite / 2);
  zone.setAttribute('width', breite);
  kern.setAttribute('x', st.mitte - 14);
  [0, 1, 2].forEach(i => {
    ctx.$('#s7-stift-' + i).classList.toggle('s7-hoch', i < z.stift);
    ctx.$('#s7-lampe-' + i).classList.toggle('s7-an', i < z.stift);
  });
}
async function klammerStart(ctx) {
  const z = ctx.z;
  if (z.stufe !== 'allein' || z.busy) return;
  sperre(ctx, 'Clara angelt nach ihrer Haarklammer …');
  ctx.hush();
  const clara = ctx.el('clara');
  ctx.mood(clara, 'schlau');
  await ctx.say(clara, 'Sekunde, ich habe da eine Idee.', { ms: 1700 });
  haarklammer(ctx, true);
  ctx.ton('kling');
  ctx.fx.funken(660, 628, { n: 12, kraft: 220 });
  await ctx.wait(500);
  z.stift = 0;
  z.fehl = 0;
  z.phase = -1.2;
  ctx.$('#s7-schlosstext').textContent = 'Drücke, wenn die Klammer im Gold ist!';
  zeig(ctx, 's7-schloss', true);
  schlossZeichnen(ctx);
  stufe(ctx, 'klammer');
}
function schlossTakt(ctx, dt) {
  const z = ctx.z;
  if (z.stufe !== 'klammer' || z.busy) return;
  z.phase += dt * STIFTE[z.stift].tempo * (ctx.ruhig ? 0.6 : 1);
  z.zeiger = 800 + Math.sin(z.phase) * 180;
  ctx.$('#s7-zeiger').setAttribute('transform', `translate(${z.zeiger.toFixed(1)} 379)`);
}
async function knacken(ctx) {
  const z = ctx.z;
  if (z.stufe !== 'klammer' || z.busy) return;
  const feld = ctx.$('#s7-schloss'), text = ctx.$('#s7-schlosstext');
  const clara = ctx.el('clara'), wilson = ctx.el('wilson');
  if (Math.abs(z.zeiger - z.zone.mitte) > z.zone.breite / 2 + 6) {
    z.fehl++;
    ctx.ton('schnapp');
    feld.classList.remove('s7-daneben');
    feld.getBoundingClientRect();
    feld.classList.add('s7-daneben');
    text.textContent = z.fehl >= 3 ? 'Knapp! Das goldene Feld wird breiter.' : 'Daneben! Noch einmal.';
    ctx.mood(clara, 'wut');
    schlossZeichnen(ctx);
    return;
  }
  z.stift++;
  ctx.ton('klick');
  ctx.ton('kling');
  schlossZeichnen(ctx);
  ctx.fx.funken(z.zeiger + 150, 365, { n: 16, kraft: 300 });
  ctx.mood(clara, 'froh');
  if (z.stift === 1) {
    text.textContent = 'Klick! Noch zwei Stifte.';
    ctx.say(clara, '(nuschelt) Daff ift echt nicht einfach.', { ms: 2300 });
  } else if (z.stift === 2) {
    text.textContent = 'Klick! Nur noch einer.';
    ctx.mood(wilson, 'neutral');
    ctx.say(wilson, 'Warte eine Sekunde, ich helfe dir.', { ms: 2300 });
  } else {
    text.textContent = 'KLACK! Offen!';
    befreien(ctx);
  }
}

async function befreien(ctx) {
  sperre(ctx, 'Die Fesseln sind offen!');
  ctx.hush();
  const clara = ctx.el('clara'), wilson = ctx.el('wilson');
  ctx.ton('fanfare');
  await ctx.wait(800);
  zeig(ctx, 's7-schloss', false);
  // Wilsons Hände tauchen auf: Er war nie gefesselt.
  seile(ctx, false);
  ctx.ton('plopp');
  ctx.arm(wilson, 'l', 118);
  ctx.arm(wilson, 'r', 92);
  ctx.mood(wilson, 'staunen');
  ctx.mood(clara, 'staunen');
  await ctx.say(clara, 'Wie, du bist nicht gefesselt?!', { ms: 2100 });
  ctx.mood(wilson, 'froh');
  await ctx.say(wilson, 'Oh, tatsächlich, ich bin ja gar nicht gefesselt. Lustig, nicht?', { ms: 3300 });
  ctx.mood(clara, 'wut');
  await ctx.say(clara, 'Na los, befrei mich!', { ms: 1500 });
  ctx.arm(wilson, 'l', 20);
  ctx.arm(wilson, 'r', 20);
  zeig(ctx, 's7-wbeine', false);
  ctx.$('#s7-wilson-w').removeAttribute('clip-path');
  await ctx.bewege(wilson, { x: 1170, y: 920 }, 500);
  await ctx.geh(wilson, { x: 770 }, 900);
  ctx.ton('schnapp');
  ctx.$$('.s7-gurt').forEach(g => g.classList.add('s7-auf'));
  ctx.fx.funken(630, 760, { n: 30 });
  haarklammer(ctx, false);
  await ctx.wait(650);
  // Clara steht auf
  zeig(ctx, 's7-schoss', false);
  zeig(ctx, 's7-gurte', false);
  ctx.$('#s7-clara-w').removeAttribute('clip-path');
  ctx.$('#s7-vorne').appendChild(ctx.$('#s7-clara-w'));
  ctx.mood(clara, 'froh');
  await ctx.bewege(clara, { x: 590, y: 940 }, 350);
  ctx.arm(clara, 'l', 120);
  await ctx.say(clara, 'Und jetzt nichts wie auf zu Mia!', { art: 'rufen', ms: 2000 });
  ctx.arm(clara, 'l', 20);
  ctx.flip(clara, true);
  ctx.flip(wilson, true);
  ctx.ton('whoosh');
  ctx.geh(clara, { x: 388, y: 922 }, 900);
  await ctx.geh(wilson, { x: 520 }, 1000);
  ctx.mood(wilson, 'schlau');
  await ctx.say(wilson, 'Hier entlang. Ich habe eine Vermutung.', { ms: 2400 });
  ctx.geh(clara, { x: -190 }, 1500);
  await ctx.geh(wilson, { x: -140 }, 1700);
  zeig(ctx, 's7-banner', true);
  ctx.ton('applaus');
  ctx.fx.konfetti(800, 240, { n: 130 });
  stufe(ctx, 'ende');
}

/* ---------- Kleine Entdeckungen ---------- */
function hebeHervor(ctx, id) {
  ctx.$$('.s7-inst').forEach(n => n.classList.remove('s7-vor'));
  if (!id) return;
  const n = ctx.el(id);
  n.getBoundingClientRect();
  n.classList.add('s7-vor');
  if (id === 'inst-schaedel') ctx.later(60, () => n.classList.add('s7-quetscht'));
  ctx.later(2800, () => n.classList.remove('s7-quetscht'));
}

const VORFUEHRUNG = {
  'inst-zunge': [
    ['lucy', 'Also das hier ist ein Zungenrausreißer.', 2100],
    ['clara', 'Das tut doch bestimmt weh, oder?', 1800, 'sorge'],
    ['lucy', 'Ein wenig.', 1500]
  ],
  'inst-knochen': [
    ['lucy', 'Der Knochenbrecher.', 1500],
    ['clara', 'Ich meine das links daneben.', 1700, 'neutral'],
    ['lucy', 'Ach so. Der Zehnagelzieher.', 1900, null, 'inst-zeh'],
    ['clara', 'Uhhh …', 1400, 'schreck']
  ],
  'inst-zeh': [
    ['lucy', 'Der Zehnagelzieher.', 1700],
    ['clara', 'Uhhh …', 1500, 'schreck']
  ],
  'inst-schaedel': [
    ['lucy', 'Der Schädelquetscher.', 1500],
    ['clara', 'Was kann der so?', 1400, 'sorge'],
    ['lucy', 'Er quetscht deinen Schädel.', 1900],
    ['clara', 'Eher fest oder sanft?', 1700, 'sorge'],
    ['lucy', 'Schon eher fest.', 1700]
  ]
};

async function stelleVor(ctx, id) {
  const z = ctx.z;
  if (z.busy || z.haelt) return;
  ctx.ton(id === 'inst-schaedel' ? 'quietsch' : 'degen');
  hebeHervor(ctx, id);
  if (!lucyDa(z)) {
    if (z.stufe !== 'ende') ctx.say('clara', 'Bloß nichts anfassen!', { ms: 1500 });
    return;
  }
  if (z.stufe !== 'ankunft' && z.stufe !== 'sitzt') return;
  const token = ++z.token;
  const lucy = ctx.el('lucy'), clara = ctx.el('clara');
  const sitzt = z.stufe === 'sitzt';
  z.vorfuehrung = true;
  ctx.hush();
  if (sitzt) federAn(ctx, false);
  ctx.halt(lucy, 'l', '');
  ctx.arm(lucy, 'l', 118);
  ctx.mood(lucy, 'froh');
  for (const [wer, text, ms, mood, ding] of VORFUEHRUNG[id]) {
    if (ding) { hebeHervor(ctx, ding); ctx.ton('degen'); }
    if (mood) ctx.mood(clara, mood);
    await ctx.say(wer, text, { ms });
    if (z.token !== token) return;
  }
  abbrechen(ctx);
  ctx.mood(clara, 'sorge');
}

async function pudern(ctx) {
  const z = ctx.z;
  const clara = ctx.el('clara');
  if (z.busy || z.haelt) return;
  if (!lucyDa(z)) {
    ctx.ton('plopp');
    ctx.fx.rauch(390, 800, { n: 8, farbe: '#ffd8e6', r: 30 });
    return;
  }
  if (z.stufe !== 'ankunft' && z.stufe !== 'sitzt') return;
  abbrechen(ctx);
  const token = z.token;
  const lucy = ctx.el('lucy');
  const p = ctx.pos(clara);
  ctx.hush();
  ctx.mood(lucy, 'froh');
  ctx.say(lucy, 'Mensch, siehst du blass aus. Ich weiß, was da hilft!', { ms: 2200 });
  ctx.ton('dampf');
  ctx.fx.rauch(390, 800, { n: 8, farbe: '#ffd8e6', r: 30, dauer: 900 });
  await ctx.wait(650);
  ctx.ton('plopp');
  ctx.fx.rauch(p.x, p.y - 335, { n: 24, farbe: '#ffe4ee', r: 52, dauer: 1700 });
  puderflecken(ctx);
  ctx.mood(clara, 'ko');
  clara.classList.add('zittert');
  ctx.fx.wort(p.x - 70, p.y - 440, 'PUFF!', { farbe: '#ffc8dc', groesse: 48, ms: 1000 });
  await ctx.wait(900);
  clara.classList.remove('zittert');
  ctx.mood(clara, 'sorge');
  if (z.token !== token) return;
  ctx.say(clara, '*Hust, hust!*', { ms: 1500 });
  await ctx.wait(1100);
  if (z.token !== token) return;
  ctx.say(lucy, 'Perfekt.', { ms: 1300 });
}

function entdeckungen(ctx) {
  const z = ctx.z;
  ['inst-zunge', 'inst-schaedel', 'inst-zeh', 'inst-knochen'].forEach(id => ctx.klick(id, () => stelleVor(ctx, id)));
  const reihe = ['inst-zunge', 'inst-knochen', 'inst-schaedel'];
  ctx.klick('sammlung', () => {
    if (z.busy || z.haelt) return;
    stelleVor(ctx, reihe[z.sammlung++ % reihe.length]);
  });

  ctx.klick('tafel', () => {
    const t = ctx.el('tafel');
    if (t.classList.contains('s7-faellt')) return;
    t.classList.add('s7-faellt');
    ctx.ton('whoosh');
    ctx.later(1000, () => { ctx.ton('schnapp'); ctx.fx.wort(1150, 400, 'KLIRR!', { farbe: '#f7dc96', groesse: 38, ms: 900 }); });
    ctx.later(1900, () => t.classList.remove('s7-faellt'));
    if (z.busy || z.haelt) return;
    abbrechen(ctx);
    if (lucyDa(z)) ctx.say('lucy', 'Plan A hat nicht funktioniert. Der mit dem Kronleuchter.', { ms: 2600 });
    else if (z.stufe !== 'ende') ctx.say('clara', '„Plan A: Kronleuchter“? Das war sie also!', { ms: 2300 });
  });

  ctx.klick('motto', () => {
    ctx.ton('spieluhr');
    ctx.fx.steigen(895, 300, { n: 8, farbe: '#ff8ab8', r: 10, breite: 100, dauer: 1600, zeichen: '♥' });
    if (z.busy || z.haelt) return;
    abbrechen(ctx);
    if (lucyDa(z)) ctx.say('lucy', 'Es heißt ja nicht umsonst: „Wer schön sein will, muss leiden.“', { ms: 2800 });
  });

  ctx.klick('spinne', () => {
    const s = ctx.el('spinne');
    if (s.classList.contains('s7-tief')) return;
    s.classList.add('s7-tief');
    ctx.ton('whoosh');
    ctx.fx.wort(660, 330, 'Huch!', { farbe: '#cdbfe0', groesse: 34, ms: 900 });
    ctx.later(1600, () => s.classList.remove('s7-tief'));
  });

  const maus = ctx.$('#s7-maus');
  ctx.klick(maus, async () => {
    if (z.mausLaeuft) return;
    z.mausLaeuft = true;
    ctx.ton('quietsch');
    ctx.fx.wort(545, 900, 'Fiep!', { farbe: '#e8dcf0', groesse: 32, ms: 800 });
    await ctx.bewege(maus, { x: 560 }, 900, 'ease-in');
    maus.classList.add('s7-um');
    await ctx.wait(700);
    maus.classList.remove('s7-um');
    await ctx.bewege(maus, { x: 0 }, 1100, 'ease-out');
    z.mausLaeuft = false;
  });

  ctx.klick('tuerklopf', () => {
    if (z.stufe === 'ertappt') return tuerSchlag(ctx);
    if (z.busy || z.haelt) return;
    ctx.ton('knarren');
    ctx.say(ctx.$('#s7-tuerblatt'), 'Hallo? Wo geht’s denn hier raus?', { art: 'fluestern', wer: 'Hinter der Tür', ms: 2000 });
  });

  const wilson = ctx.el('wilson');
  wilson.dataset.label = 'Wilson';
  ctx.klick(wilson, () => {
    if (z.busy || z.haelt) return;
    if (z.stufe === 'sitzt') ctx.say(wilson, 'Psst! Das Band läuft.', { art: 'fluestern', ms: 1500 });
    else if (z.stufe === 'verhoer') ctx.say(wilson, 'Als Butler unterliege ich der Schweigepflicht.', { ms: 2300 });
  });
  const hase = ctx.el('kuschel');
  hase.dataset.label = 'Captain Kuschel';
  ctx.klick(hase, () => {
    if (z.stufe !== 'kuschel' || z.busy) return;
    ctx.ton('quietsch');
    ctx.fx.steigen(990, 720, { n: 5, farbe: '#ffd0e0', r: 9, breite: 40, dauer: 1400, zeichen: '♥' });
  });
}

/* ---------- Dauerleben ---------- */
function leben(ctx) {
  const z = ctx.z;
  ctx.loop(dt => { kitzelTakt(ctx, dt); schlossTakt(ctx, dt); });
  // Wilson lugt hinter dem Wandschirm hervor
  ctx.every(3600, () => {
    if (z.stufe !== 'sitzt' || z.busy) return;
    const w = ctx.el('wilson');
    ctx.bewege(w, { x: 1146 }, 450);
    ctx.later(1500, () => { if (z.stufe === 'sitzt' && !z.busy) ctx.bewege(w, { x: 1172 }, 450); });
  });
}

CS.station('s7', {
  init(ctx) {
    ctx.z = { stufe: 'ankunft', busy: false, haelt: false, token: 0, rec: 0, satz: 0, partikel: 0, lacher: 0, sammlung: 0, stift: 0, fehl: 0, phase: 0, zeiger: 800, zone: null, begruesst: false, mausLaeuft: false, vorfuehrung: false };
    ctx.klick('platz', () => platz(ctx));
    const kitzeln = { start: () => kitzelStart(ctx), ende: () => kitzelEnde(ctx) };
    ctx.halten('kitzeln', kitzeln);
    ctx.halten(ctx.$('#s7-feder'), kitzeln);
    ctx.klick('tuer', () => tuerSchlag(ctx));
    ctx.klick('laken', () => lueften(ctx));
    ctx.klick('ausloeser', () => ausloesen(ctx));
    ctx.klick('klammer', () => klammerStart(ctx));
    ctx.klick('knacken', () => knacken(ctx));
    ctx.klick('pudern', () => pudern(ctx));
    ctx.klick(ctx.$('#s7-hebel'), () => ausloesen(ctx));
    entdeckungen(ctx);
    knoepfe(ctx);
    ctx.status(STATUS.ankunft);
    leben(ctx);
  },

  async enter(ctx) {
    const z = ctx.z;
    if (z.stufe !== 'ankunft' || z.busy || z.begruesst) return;
    z.begruesst = true;
    const token = ++z.token;
    await ctx.wait(800);
    if (z.token !== token) return;
    ctx.ton('fanfare');
    await ctx.say('lucy', 'Tadaa, mein Beautyzimmer!', { ms: 2100 });
    if (z.token !== token) return;
    await ctx.say('clara', 'Das sieht irgendwie sehr „martialisch“ aus.', { ms: 2600 });
  },

  leave(ctx) {
    if (ctx.z && ctx.z.haelt) kitzelEnde(ctx);
  },

  /* Der große Moment: Tür auf, Wilson KO, Lucy triumphiert */
  demo(ctx) {
    ctx.vonVorn();
    ctx.neu();
    const z = ctx.z;
    z.begruesst = true;
    const clara = ctx.el('clara'), lucy = ctx.el('lucy'), wilson = ctx.el('wilson'), adrian = ctx.el('adrian');
    claraSetzen(ctx);
    gurteZu(ctx);
    ctx.mood(clara, 'schreck');
    ctx.bewege(lucy, { x: 842, y: 914 });
    ctx.mood(lucy, 'boese');
    ctx.halt(lucy, 'l', 'feder');
    ctx.arm(lucy, 'l', 28);
    ctx.arm(lucy, 'r', 118);
    wilsonNachVorn(ctx);
    ctx.halt(wilson, 'l', '');
    ctx.arm(wilson, 'l', 74);
    ctx.arm(wilson, 'r', 64);
    ctx.mood(wilson, 'ko');
    ctx.bewege(wilson, { x: 1116, y: 930, rot: 17 });
    sterne(ctx, true);
    zeig(ctx, 's7-adrian-w', true);
    ctx.arm(adrian, 'r', 152);
    const blatt = ctx.$('#s7-tuerblatt');
    ctx.$('#s7-vorne').appendChild(blatt);
    blatt.classList.add('s7-t-offen');
    zeig(ctx, 's7-kaputt', true);
    stufe(ctx, 'ertappt');
    ctx.status('WUMMS! Adrians Tür schickt Wilson ins Land der Träume.');
    leben(ctx);
    ctx.later(120, () => {
      ctx.fx.wort(1095, 335, 'WUMMS!', { groesse: 56, ms: 6000 });
      ctx.fx.funken(1080, 600, { n: 26 });
      ctx.ton('ko');
      ctx.say(lucy, 'Ohhh, sieht so aus, als wäre euer Beweis hin …', { bleibt: true });
    });
  }
});
