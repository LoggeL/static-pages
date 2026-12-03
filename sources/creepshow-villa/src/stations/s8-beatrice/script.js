/* Station VIII – Das Pflanzenlabor: Alptraum, Versteck, Fütterungszeit. */
const NS = 'http://www.w3.org/2000/svg';
const SEIL = { x: 900, rolle: 142, laenge: 140 };   // Aufhängung über Mia
const FUSS = { x: 870, y: 800 };                    // Stielansatz im Topf
/* Im Schlussbild schmollt sie, bis ein Trost-Leckerli kommt */
const grundLaune = z => (z.phase === 'ende' && z.getroestet ? 'froh' : LAUNE[z.phase]);
const klemme = (v, a, b) => Math.max(a, Math.min(b, v));
const grad = r => (r * 180) / Math.PI;
const rad = g => (g * Math.PI) / 180;

/* Ruhehaltungen des Kopfes je Szene (a = Blickrichtung in Grad, s = Größe) */
const HALTUNG = {
  traum: { x: 770, y: 585, a: -204, s: 1.22, open: 0.5 },
  wach: { x: 800, y: 640, a: -196, s: 1.02, open: 0.12 },
  flur: { x: 800, y: 655, a: -54, s: 1, open: 0.15 },
  labor: { x: 794, y: 674, a: -50, s: 1, open: 0.2 },
  finale: { x: 798, y: 668, a: -47, s: 1.05, open: 0.82 },
  planaenderung: { x: 806, y: 668, a: -36, s: 1, open: 0.14 },
  lucy: { x: 806, y: 668, a: -36, s: 1, open: 0.1 },
  verhandeln: { x: 806, y: 662, a: -52, s: 1, open: 0.2 },
  ende: { x: 806, y: 668, a: -30, s: 0.98, open: 0.14 }
};
const LAUNE = { traum: 'hungrig', wach: 'neutral', flur: 'neutral', labor: 'neutral', finale: 'hungrig', planaenderung: 'neutral', lucy: 'neutral', verhandeln: 'neutral', ende: 'traurig' };
const KNOEPFE = {
  traum: ['wecken', 'abkuerzen'], wach: ['weiter', 'abkuerzen'], flur: ['verstecken', 'abkuerzen'],
  labor: ['schnitt', 'fuettern'], finale: [], planaenderung: [], lucy: ['verhandeln', 'fuettern'], verhandeln: [], ende: ['nochmal', 'fuettern']
};
const STATUS = {
  traum: 'Mia träumt. Etwas Großes, Grünes beugt sich über ihr Bett …',
  wach: 'Mia ist wach. Jetzt muss die Urkunde in Sicherheit.',
  flur: 'Tipp auf das Bild und hilf Mia, die Urkunde zu verstecken.',
  labor: 'Mia baumelt über Beatrice. Schneide das Seil an – oder lenk die Pflanze mit Leckerlis ab.',
  lucy: 'Planänderung! Lucy will erst etwas wissen.',
  ende: 'Mia hat festen Boden unter den Füßen. Beatrice schmollt – ein Trost-Leckerli?'
};

/* ---------- Grundlagen ---------- */
function phase(ctx, name) {
  const z = ctx.z;
  z.phase = name;
  ctx.svg.dataset.phase = name;
  ctx.$$('.regie__knoepfe [data-aktion]').forEach(b => (b.hidden = !KNOEPFE[name].includes(b.dataset.aktion)));
  if (STATUS[name]) ctx.status(STATUS[name]);
  setzeLaune(ctx, LAUNE[name]);
  if (name !== 'labor' && name !== 'finale') ctx.$('#s8-puls').style.opacity = 0;
}

function setzeLaune(ctx, laune, ms) {
  const z = ctx.z, k = ctx.$('#s8-kopf');
  const nr = ++z.launeNr;
  k.dataset.laune = laune;
  if (ms) ctx.later(ms, () => { if (z.launeNr === nr) k.dataset.laune = grundLaune(z); });
}

function tween(ctx, o, k, ziel, ms) {
  const z = ctx.z;
  z.tweens = z.tweens.filter(w => !(w.o === o && w.k === k));
  z.tweens.push({ o, k, a: o[k], b: ziel, t: 0, ms: ctx.ruhig ? 1 : ms });
}

const denkt = (ctx, text, ms) => ctx.say(ctx.$('#s8-kopf'), text, { art: 'denken', wer: 'Beatrice', ms });
const neuStarten = (el, klasse) => { el.classList.remove(klasse); void el.getBoundingClientRect(); el.classList.add(klasse); };

/** Spitze des Mauls in Bühnenkoordinaten */
function maul(ctx, weit = 170) {
  const k = ctx.z.kopf;
  return { x: k.x + Math.cos(rad(k.a)) * weit * k.s, y: k.y + Math.sin(rad(k.a)) * weit * k.s };
}

/* ---------- Dauerleben: Pflanze, Pendel, Sabber, Herzschlag ---------- */
function richtung(von, nach) {
  let a = grad(Math.atan2(nach.y - von.y, nach.x - von.x));
  if (a > 90) a -= 360;
  return klemme(a, -222, 24);
}

function tick(ctx, dt) {
  const z = ctx.z, k = z.kopf, t = (z.zeit += dt);
  const ruhe = ctx.ruhig ? 0.25 : 1;

  // eigene Übergänge
  for (let i = z.tweens.length - 1; i >= 0; i--) {
    const w = z.tweens[i];
    w.t += dt * 1000;
    const p = Math.min(1, w.t / w.ms);
    w.o[w.k] = w.a + (w.b - w.a) * (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
    if (p >= 1) z.tweens.splice(i, 1);
  }

  // Mia am Seil (Pendel)
  const m = z.mia;
  const w = rad(Math.sin(t * 2.1) * m.amp * ruhe);
  const l = SEIL.laenge + m.dy;
  const ax = SEIL.x + m.dx + Math.sin(w) * l, ay = SEIL.rolle + Math.cos(w) * l;
  z.el.miahang.setAttribute('transform', `translate(${(ax - SEIL.x).toFixed(1)} ${(ay - SEIL.rolle - SEIL.laenge).toFixed(1)}) rotate(${(-grad(w)).toFixed(2)} ${SEIL.x} ${SEIL.rolle + SEIL.laenge})`);
  let seil;
  if (z.frei) {
    const s = Math.sin(t * 1.4) * 26 * ruhe;
    seil = `M${SEIL.x} ${SEIL.rolle} q ${(s * 0.3).toFixed(1)} 90 ${s.toFixed(1)} 170 q 6 30 22 34`;
  } else seil = `M${SEIL.x} ${SEIL.rolle} L${ax.toFixed(1)} ${ay.toFixed(1)}`;
  z.el.seilMia.forEach(p => p.setAttribute('d', seil));

  // Wohin will der Kopf?
  const basis = HALTUNG[z.phase];
  const ziel = { x: basis.x, y: basis.y, a: basis.a, s: basis.s, open: basis.open };
  ziel.x += Math.sin(t * 0.8) * 16 * ruhe;
  ziel.y += Math.sin(t * 1.55) * 10 * ruhe;
  ziel.a += Math.sin(t * 0.63) * 6 * ruhe;
  ziel.open += Math.sin(t * 2.3) * (z.phase === 'traum' ? 0.3 : 0.07) * ruhe;
  let blick = { x: ax, y: ay + 160 };
  if (z.phase === 'traum' || z.phase === 'wach') blick = { x: 420, y: 790 };
  if (z.phase === 'ende') blick = { x: 1032, y: 720 };
  if (z.phase === 'labor') {
    const n = 6 - z.fasern;
    ziel.open += n * 0.1;
    ziel.y -= n * 5;
    ziel.s += n * 0.014;
  }

  let rate = 4.5, mundRate = 9;
  if (z.zeigerRest > 0 && z.phase !== 'finale') {
    z.zeigerRest -= dt;
    const p = z.zeiger;
    let dx = (p.x - basis.x) * 0.34, dy = (p.y - basis.y) * 0.34;
    const d = Math.hypot(dx, dy), max = 120;
    if (d > max) { dx *= max / d; dy *= max / d; }
    ziel.x = basis.x + dx; ziel.y = Math.min(700, basis.y + dy);
    ziel.a = richtung(ziel, p);
    const nah = Math.hypot(p.x - k.x, p.y - k.y) < 330;
    ziel.open = Math.max(ziel.open, nah ? 0.55 : 0.2);
    blick = p; rate = 6;
  }
  if (z.pose) {
    z.pose.rest -= dt;
    Object.assign(ziel, z.pose.werte);
    if (z.pose.werte.blick) blick = z.pose.werte.blick;
    rate = 7;
    if (z.pose.rest <= 0) z.pose = null;
  }
  if (z.kau > 0) {
    z.kau -= dt;
    ziel.open = 0.03 + Math.abs(Math.sin(t * 12)) * 0.3;
    ziel.y += Math.sin(t * 24) * 6 * ruhe;
    ziel.a += Math.sin(t * 12) * 5 * ruhe;
  }
  const a = z.aktion;
  if (a) {
    a.t += dt * 1000;
    const p = a.t / a.ms;
    if (p < 0.62) {
      ziel.a = richtung(basis, a.ziel);
      let hx = a.ziel.x - Math.cos(rad(ziel.a)) * 180 * basis.s - basis.x;
      let hy = a.ziel.y - Math.sin(rad(ziel.a)) * 180 * basis.s - basis.y;
      const d = Math.hypot(hx, hy), max = 240;
      if (d > max) { hx *= max / d; hy *= max / d; }
      ziel.x = basis.x + hx; ziel.y = Math.min(710, basis.y + hy);
      ziel.open = p < 0.47 ? 1.05 : 0;
      blick = a.ziel; rate = 13; mundRate = p < 0.47 ? 14 : 45;
    }
    if (p >= 0.55 && !a.geschnappt) { a.geschnappt = true; a.beimSchnapp && a.beimSchnapp(); }
    if (p >= 1 && z.aktion === a) z.aktion = null;
  }

  const f = 1 - Math.exp(-dt * rate);
  k.x += (ziel.x - k.x) * f; k.y += (ziel.y - k.y) * f; k.a += (ziel.a - k.a) * f; k.s += (ziel.s - k.s) * f;
  k.open += (klemme(ziel.open, 0, 1.1) - k.open) * (1 - Math.exp(-dt * mundRate));
  const c = Math.cos(rad(k.a));
  if (c > 0.14) k.seite = 1; else if (c < -0.14) k.seite = -1;
  k.flip += (k.seite - k.flip) * (1 - Math.exp(-dt * 15));
  zeichneKopf(ctx, blick);
  sabber(ctx, dt);

  // Herzklopfen, je dünner das Seil, desto schneller
  if (z.phase === 'labor' && z.fasern < 6) {
    z.herz += dt;
    if (z.herz > [0, 0.55, 0.7, 0.9, 1.15, 1.5][z.fasern]) {
      z.herz = 0;
      ctx.ton('herz');
      neuStarten(ctx.$('.s8-puls-flaeche'), 's8-pocht');
    }
  }

  // fliegende Leckerlis
  for (let i = z.fluege.length - 1; i >= 0; i--) {
    const g = z.fluege[i];
    g.t += dt * 1000;
    const p = Math.min(1, g.t / g.ms);
    const x = g.von.x + (g.nach.x - g.von.x) * p, y = g.von.y + (g.nach.y - g.von.y) * p - Math.sin(p * Math.PI) * g.bogen;
    g.el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(p * g.dreh).toFixed(0)}) scale(${g.s})`);
    if (p >= 1) { g.el.remove(); z.fluege.splice(i, 1); g.fertig && g.fertig(); }
  }
}

function zeichneKopf(ctx, blick) {
  const z = ctx.z, k = z.kopf, e = z.el;
  const fl = Math.abs(k.flip) < 0.08 ? 0.08 * k.seite : k.flip;
  e.dreh.style.transform = `translate(${k.x.toFixed(1)}px, ${k.y.toFixed(1)}px) rotate(${k.a.toFixed(2)}deg) scale(${k.s.toFixed(3)}, ${(k.s * fl).toFixed(3)})`;
  const ao = -k.open * 34, au = k.open * 28;
  e.oben.forEach(g => g.setAttribute('transform', `rotate(${ao.toFixed(2)})`));
  e.unten.forEach(g => g.setAttribute('transform', `rotate(${au.toFixed(2)})`));

  // Rachen zwischen den Kiefern
  const dreh = (x, y, g) => {
    const c = Math.cos(rad(g)), s = Math.sin(rad(g));
    return `${(x * c - y * s).toFixed(1)} ${(x * s + y * c).toFixed(1)}`;
  };
  const mitte = (214 - k.open * 46).toFixed(1);
  e.rachen.setAttribute('d', `M-8 2 Q${dreh(50, -34, ao)} ${dreh(128, -22, ao)} Q${dreh(196, -34, ao)} ${dreh(240, -22, ao)} Q ${mitte} 0 ${dreh(230, 8, au)} Q${dreh(180, 28, au)} ${dreh(110, 20, au)} Q${dreh(44, 30, au)} -8 2 Z`);

  // Pupillen folgen dem Ziel
  const dx = blick.x - k.x, dy = blick.y - k.y, c = Math.cos(rad(-k.a)), s = Math.sin(rad(-k.a));
  const lx = (dx * c - dy * s) / k.s, ly = (dx * s + dy * c) / (k.s * k.seite);
  const vx = lx - 110, vy = ly + 130, v = Math.hypot(vx, vy) || 1;
  e.pupillen.forEach(p => {
    const r = +p.dataset.r;
    p.setAttribute('transform', `translate(${((vx / v) * r * 0.3).toFixed(1)} ${((vy / v) * r * 0.3).toFixed(1)})`);
  });

  // Stiel: Bézierkurve vom Topf bis zum Genick
  const nx = k.x - Math.cos(rad(k.a)) * 6, ny = k.y - Math.sin(rad(k.a)) * 6;
  const seite = klemme((FUSS.x - nx) / 60, -1, 1);
  const p0 = [FUSS.x, FUSS.y], p1 = [FUSS.x + 130 * seite, FUSS.y - 96];
  const p2 = [nx - Math.cos(rad(k.a)) * 150 * k.s, Math.min(790, ny - Math.sin(rad(k.a)) * 150 * k.s)], p3 = [nx, ny];
  const d = `M${p0} C${p1.map(Math.round)} ${p2.map(Math.round)} ${p3.map(Math.round)}`;
  e.stiel.forEach(p => p.setAttribute('d', d));
  e.stielblaetter.forEach(g => {
    const t = +g.dataset.t, u = 1 - t;
    const at = i => u * u * u * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * p3[i];
    const ab = i => 3 * u * u * (p1[i] - p0[i]) + 6 * u * t * (p2[i] - p1[i]) + 3 * t * t * (p3[i] - p2[i]);
    const w = grad(Math.atan2(ab(1), ab(0))) + +g.dataset.seite * (76 + Math.sin(z.zeit * 1.7 + t * 9) * 8);
    g.setAttribute('transform', `translate(${at(0).toFixed(1)} ${at(1).toFixed(1)}) rotate(${w.toFixed(1)})`);
  });
}

function sabber(ctx, dt) {
  const z = ctx.z, k = z.kopf, e = z.el;
  const hungrig = (z.phase === 'traum' || z.phase === 'finale' || (z.phase === 'labor' && z.fasern < 6)) && k.open > 0.15 && !z.aktion;
  e.sabber.style.opacity = hungrig ? 1 : 0;
  if (!hungrig) { z.tropf = 0; return; }
  z.tropf = (z.tropf + dt) % 2.6;
  const au = rad(k.open * 28), x = 176, y = 14;
  const lx = (x * Math.cos(au) - y * Math.sin(au)) * k.s, ly = (x * Math.sin(au) + y * Math.cos(au)) * k.s * k.flip;
  const wx = k.x + lx * Math.cos(rad(k.a)) - ly * Math.sin(rad(k.a)), wy = k.y + lx * Math.sin(rad(k.a)) + ly * Math.cos(rad(k.a));
  const lang = Math.min(1, z.tropf / 1.9) * 54 + 6;
  const faellt = Math.max(0, z.tropf - 1.9);
  e.faden.setAttribute('d', `M${wx.toFixed(1)} ${wy.toFixed(1)} v${(faellt ? lang * (1 - faellt / 0.7) : lang).toFixed(1)}`);
  e.tropfen.setAttribute('cx', wx.toFixed(1));
  e.tropfen.setAttribute('cy', (wy + lang + faellt * faellt * 520).toFixed(1));
  e.tropfen.setAttribute('r', (3 + Math.min(1, z.tropf / 1.9) * 6).toFixed(1));
}

function leben(ctx) {
  ctx.loop(dt => tick(ctx, dt));
  // kleine Launen im Leerlauf
  ctx.every(3700, () => {
    const z = ctx.z;
    if (z.aktion || z.kau > 0 || z.frisst || z.phase === 'finale' || z.phase === 'flur') return;
    const was = Math.random();
    if (was < 0.35) { setzeLaune(ctx, 'schlaf', 170); }
    else if (was < 0.55) { const k = ctx.$('#s8-kopf'); k.classList.add('s8-schleckt'); ctx.later(900, () => k.classList.remove('s8-schleckt')); }
    else if (was < 0.72 && z.zeigerRest <= 0) {
      const m = maul(ctx, 250);
      z.aktion = { t: 0, ms: 620, ziel: { x: m.x + (Math.random() - 0.5) * 120, y: m.y - Math.random() * 60 }, beimSchnapp: () => ctx.ton('klick') };
    }
  });
}

/* ---------- Zustand herstellen ---------- */
function seilStand(ctx) {
  const z = ctx.z, n = 6 - z.fasern;
  ctx.$$('.s8-faser').forEach(f => f.classList.toggle('s8-ab', +f.dataset.stufe < n));
  ctx.$('#s8-kern').style.strokeWidth = [11, 9.5, 8, 6.5, 5, 2.6][n];
  const fransen = ctx.$('#s8-fransen');
  fransen.textContent = '';
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? 1 : -1, y = 708 + ((i * 7) % 17) - 8;
    [[-1, -14], [1, 15]].forEach(([r, dy]) => {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', `M${630 + s * 2} ${y + r * 3} q${s * 10} ${dy * 0.2} ${s * (11 + i * 1.6)} ${dy + r * i}`);
      p.setAttribute('fill', 'none'); p.setAttribute('stroke', i % 3 ? '#e9c98a' : '#c99a52');
      p.setAttribute('stroke-width', '2.6'); p.setAttribute('stroke-linecap', 'round');
      fransen.appendChild(p);
    });
  }
  ctx.$('#s8-zaehltext').textContent = z.fasern === 1 ? '1 Faden!' : `${z.fasern} Fasern`;
  ctx.$('#s8-lupe').classList.toggle('s8-letzte', z.fasern === 1);
  ctx.$('#s8-seilwerk').classList.toggle('s8-duenn', z.fasern === 1);
  ctx.$('#s8-puls').style.opacity = n / 6;
}

/** Alles Fliegende, Gesperrte und Halbfertige zurücksetzen */
function aufraeumen(ctx) {
  const z = ctx.z;
  Object.assign(z, { aktion: null, pose: null, kau: 0, frisst: false, fluege: [], tweens: [], flurBereit: false, schnittSperre: false });
  ctx.$('#s8-flug').textContent = '';
  ctx.$$('.s8-leer').forEach(n => n.classList.remove('s8-leer'));
  ctx.$('#s8-kopf').classList.remove('s8-schleckt');
  ctx.$('#s8-klecks').classList.remove('s8-da');
  ctx.licht('normal');
}

function laborAufbauen(ctx, fasern = 6) {
  const z = ctx.z;
  z.fasern = fasern; z.frei = false; z.herz = 0; z.rede++; z.getroestet = false;
  Object.assign(z.mia, { dx: 0, dy: (6 - fasern) * 9, amp: 3 + (6 - fasern) * 0.7 });
  delete ctx.svg.dataset.frei;
  delete ctx.svg.dataset.lucy;
  ctx.$$('[data-id="lucy"]').forEach(g => g.classList.remove('geht'));
  ctx.bewege('lucy', { x: 150 }, 0);
  ctx.arm('lucy', 'l', 30); ctx.arm('lucy', 'r', 30);
  ctx.$('#s8-messer').style.transform = '';
  ctx.arm('fiona', 'r', 74); ctx.mood('fiona', 'boese');
  ctx.mood('felia', 'schlau'); ctx.arm('felia', 'r', 48);
  ctx.mood('mia-seil', 'schreck'); ctx.arm('mia-seil', 'l', 128); ctx.arm('mia-seil', 'r', 142);
  ctx.$('[data-id="mia-seil"]').classList.toggle('zittert', fasern === 1);
  phase(ctx, 'labor');
  seilStand(ctx);
}

async function einleitung(ctx) {
  const z = ctx.z, nr = z.rede;
  const text = [
    ['mia-seil', 'Meine Alpträume, alles war wahr. Das grüne Monster!', 'rufen'],
    ['fiona', 'Monster? Das ist eine Kannibalia Fressaria. Wir haben sie liebevoll „Beatrice“ getauft.'],
    ['felia', 'Sonst füttern wir sie mit kleinen Nagetieren. Aber ich fürchte, sie ist langsam zu groß dafür.'],
    ['mia-seil', 'Ihr seid doch irre! Lasst mich sofort hier runter!', 'rufen'],
    ['felia', 'Runter? Aber gerne doch. Würdest du, Schwesterlein?']
  ];
  await ctx.wait(900);
  for (const [wer, satz, art] of text) {
    if (z.rede !== nr) return;
    await ctx.say(wer, satz, { art, ms: 1300 + satz.length * 38 });
  }
}

/* ---------- Szene 13: Erwachen ---------- */
async function wecken(ctx) {
  const z = ctx.z;
  if (z.phase !== 'traum') return;
  ctx.hush();
  phase(ctx, 'wach');
  ctx.fx.beben(10, 400); ctx.ton('boom');
  ctx.fx.wort(520, 520, 'AAAH!', { farbe: '#d9fff0' });
  setzeLaune(ctx, 'staunen', 1500);
  ctx.mood('mia-bett', 'schreck');
  ctx.arm('mia-bett', 'l', 135); ctx.arm('mia-bett', 'r', 135);
  await ctx.bewege('mia-bett', { x: 478, y: 918, rot: 0 }, 550, 'cubic-bezier(.3,1.6,.5,1)');
  const weiterWach = () => z.phase === 'wach';
  await ctx.wait(400);
  if (!weiterWach()) return;
  ctx.arm('mia-bett', 'l', 40); ctx.arm('mia-bett', 'r', 40);
  await ctx.say('mia-bett', 'Es war wieder dieses große, grüne Monster. Es wollte mich fressen!', { ms: 3300 });
  if (!weiterWach()) return;
  ctx.mood('mia-bett', 'sorge');
  await ctx.say(ctx.$('[data-aktion="mond"]'), 'Es gibt keine großen grünen Monster.', { wer: 'Clara (verschlafen)', ms: 2600 });
  if (!weiterWach()) return;
  setzeLaune(ctx, 'froh', 2200);
  ctx.ton('kichern');
  await denkt(ctx, 'Ach nein?', 2200);
  if (!weiterWach()) return;
  ctx.mood('mia-bett', 'froh');
  await ctx.say('mia-bett', 'Ich passe gut auf die Urkunde auf. Keine Sorge.', { ms: 2600 });
}

/* ---------- Szene 21: Das Versteck ---------- */
async function zurHalle(ctx) {
  const z = ctx.z;
  if (z.phase !== 'wach') return;
  ctx.hush();
  phase(ctx, 'flur');
  ctx.licht('normal');
  ctx.$$('.regie__knoepfe [data-aktion="verstecken"]').forEach(b => (b.disabled = true));
  ctx.ton('knarren');
  await ctx.wait(1100);
  ctx.fx.beben(7, 260); ctx.ton('gong');
  ctx.say(ctx.$('#s8-vonunten'), 'Lasst ihr nerviges, kleines Anhängsel verschwinden. Und diesmal versagt ihr nicht!', { wer: 'Lucy (aus dem Kerker)', art: 'fluestern', ms: 3600 });
  ctx.mood('mia-flur', 'schlau');
  await ctx.geh('mia-flur', 826, 900);
  z.flurBereit = true;
  ctx.$$('.regie__knoepfe [data-aktion="verstecken"]').forEach(b => (b.disabled = false));
  ctx.$('#s8-bild').classList.add('s8-lockt');
}

async function verstecken(ctx) {
  const z = ctx.z;
  if (z.phase !== 'flur' || !z.flurBereit) return;
  z.flurBereit = false;
  ctx.hush();
  ctx.$$('.regie__knoepfe [data-aktion="verstecken"]').forEach(b => (b.disabled = true));
  ctx.status('Pssst …');
  const bild = ctx.$('#s8-bild'), urkunde = ctx.$('#s8-urkunde');
  bild.classList.remove('s8-lockt');
  ctx.arm('mia-flur', 'l', 138);
  ctx.halt('mia-flur', 'l', '');
  urkunde.classList.add('s8-da');
  await ctx.wait(350);
  urkunde.classList.add('s8-weg'); ctx.ton('whoosh');
  bild.classList.add('s8-schief');
  await ctx.wait(900);
  urkunde.classList.remove('s8-weg'); urkunde.classList.add('s8-lugt');
  bild.classList.remove('s8-schief'); ctx.ton('klick');
  ctx.arm('mia-flur', 'l', 24); ctx.mood('mia-flur', 'froh');
  await ctx.say('mia-flur', 'Hier sollte sie gut versteckt sein.', { art: 'fluestern', ms: 2100 });

  ctx.ton('knarren');
  ctx.status('Schritte auf der Treppe …');
  await ctx.geh('fiona-flur', { x: 176, y: 566 }, 650);
  await ctx.geh('fiona-flur', { x: 500, y: 930 }, 800);
  ctx.mood('mia-flur', 'schreck');
  await ctx.say('fiona-flur', 'Sieh an, wen haben wir denn da?', { ms: 2000 });
  await ctx.say('mia-flur', 'Äh … ich habe nur das Badezimmer gesucht.', { ms: 2200 });
  ctx.geh('fiona-flur', 660, 800);
  ctx.geh('felia-flur', 1062, 800);
  await ctx.geh('mia-flur', 962, 800);
  ctx.ton('plopp'); ctx.fx.wort(1010, 420, 'UFF!'); ctx.fx.beben(10, 300);
  ctx.mood('felia-flur', 'boese'); ctx.arm('felia-flur', 'l', 108);
  ctx.arm('mia-flur', 'l', 120); ctx.arm('mia-flur', 'r', 120);
  ctx.$('[data-id="mia-flur"]').classList.add('zittert');
  await ctx.say('felia-flur', 'Du solltest jetzt besser nichts mehr sagen.', { art: 'fluestern', ms: 2400 });
  await ctx.say('fiona-flur', 'Der Graf hält Mittagsschläfchen, und er hasst es, gestört zu werden.', { art: 'fluestern', ms: 2600 });
  await ctx.say('felia-flur', 'Deshalb bringen wir dich an einen Ort, wo dich niemand mehr hören kann.', { ms: 2800 });
  ctx.hush();
  ctx.status('Mia wird abgeführt …');
  ctx.geh('fiona-flur', 1500, 1300);
  ctx.geh('mia-flur', 1660, 1300);
  ctx.geh('felia-flur', 1770, 1300);
  await ctx.wait(800);
  ctx.licht('dunkel'); ctx.ton('donner');
  await ctx.wait(900);
  ctx.licht('normal'); ctx.fx.blitz('#cfffd8');
  laborAufbauen(ctx);
  einleitung(ctx);
}

/* ---------- Szene 25: Fütterungszeit ---------- */
function schneiden(ctx) {
  const z = ctx.z;
  if (z.phase !== 'labor' || z.schnittSperre) return;
  z.schnittSperre = true;
  ctx.later(420, () => (z.schnittSperre = false));
  z.rede++;
  ctx.hush();
  neuStarten(ctx.$('.s8-saege'), 's8-saegt');
  neuStarten(ctx.$('.s8-lupe-messer'), 's8-saegt');
  ctx.ton('knarren');
  if (z.fasern <= 1) return finale(ctx);

  z.fasern--;
  const n = 6 - z.fasern;
  ctx.later(260, () => {
    seilStand(ctx);
    ctx.ton('schnapp');
    ctx.fx.funken(630, 706, { n: 9 + n * 2, farbe: '#f0d49a', kraft: 270 });
    ctx.fx.funken(455, 322, { n: 10, farbe: '#fbe6a8', kraft: 330 });
    ctx.fx.beben(3 + n * 2, 300);
    tween(ctx, z.mia, 'dy', n * 9, 260);
    z.mia.amp = 3 + n * 1.3;
    tween(ctx, z.mia, 'amp', 3 + n * 0.7, 2200);
  });
  setzeLaune(ctx, n >= 2 ? 'hungrig' : 'staunen', n >= 3 ? 0 : 1400);
  const rufe = {
    1: ['mia-seil', 'Halt! Doch nicht so runterlassen!', 'rufen'],
    2: ['felia', 'Bis dich jemand hört, bist du im Magen der Pflanze verschwunden.'],
    3: ['mia-seil', 'Hilfe!', 'rufen'],
    4: ['fiona', 'Mit dem allergrößten Vergnügen.'],
    5: ['mia-seil', 'Meine Alpträume! Alles war wahr!', 'rufen']
  };
  const [wer, satz, art] = rufe[n];
  ctx.later(300, () => ctx.say(wer, satz, { art, ms: 2200 }));
  ctx.mood('fiona', n % 2 ? 'froh' : 'boese');
  ctx.arm('mia-seil', 'l', n % 2 ? 158 : 112); ctx.arm('mia-seil', 'r', n % 2 ? 108 : 158);
  if (n >= 4) ctx.$('[data-id="mia-seil"]').classList.add('zittert');
  ctx.status(z.fasern === 1 ? 'Nur noch ein einziger Faden … Traust du dich?' : `Ratsch! Noch ${z.fasern} Fasern halten Mia.`);
}

function fuetterungszeit(ctx) {
  phase(ctx, 'finale');
  ctx.status('Fütterungszeit …');
  ctx.licht('spot', 740, 560, 520);
  ctx.ton('trommel');
  ctx.mood('fiona', 'froh'); ctx.arm('fiona', 'r', 98);
  ctx.mood('mia-seil', 'schreck'); ctx.arm('mia-seil', 'l', 155); ctx.arm('mia-seil', 'r', 155);
  ctx.$('[data-id="mia-seil"]').classList.add('zittert');
  const messer = ctx.$('#s8-messer');
  messer.style.transformOrigin = '605px 708px';
  messer.style.transition = 'transform .5s cubic-bezier(.3,1.7,.5,1)';
  messer.style.transform = 'translate(0px, -30px) rotate(-30deg)';
}

function lucyStuermt(ctx, ms = 950) {
  ctx.svg.dataset.lucy = '1';
  ctx.mood('lucy', 'schreck');
  ctx.arm('lucy', 'l', 128); ctx.arm('lucy', 'r', 70);
  ctx.ton('whoosh');
  return ctx.geh('lucy', 1118, ms);
}

function erschrecken(ctx) {
  ctx.licht('normal');
  ctx.$('#s8-puls').style.opacity = 0;
  ctx.fx.blitz(); ctx.ton('donner'); ctx.fx.beben(16, 500);
  ctx.mood('fiona', 'staunen'); ctx.mood('felia', 'staunen'); ctx.mood('mia-seil', 'staunen');
  ctx.$('[data-id="mia-seil"]').classList.remove('zittert');
  ctx.$('#s8-messer').style.transform = '';
  ctx.arm('fiona', 'r', 74);
  ctx.z.pose = { rest: 1.8, werte: { x: 826, y: 668, a: -20, open: 0.85, blick: { x: 1118, y: 640 } } };
  setzeLaune(ctx, 'staunen', 1800);
}

async function finale(ctx) {
  fuetterungszeit(ctx);
  await ctx.say('fiona', 'Es ist Fütterungszeit!', { art: 'rufen', ms: 1700 });
  const lauf = lucyStuermt(ctx);
  ctx.later(380, () => {
    erschrecken(ctx);
    ctx.fx.wort(480, 270, 'STOPP!', { ms: 1500, groesse: 80 });
  });
  await lauf;
  await ctx.say('lucy', 'Wartet! Nicht!', { art: 'rufen', ms: 2000 });
  ctx.mood('lucy', 'boese');
  phase(ctx, 'planaenderung');
  await ctx.say('fiona', 'Wie, noch nicht? Beatrice hat sich schon so gefreut.', { ms: 2800 });
  setzeLaune(ctx, 'traurig', 5600);
  ctx.ton('tropfen');
  await ctx.say('lucy', 'Planänderung: Sie hat etwas sehr Wertvolles. Ihr könnt sie leider nicht verfüttern.', { ms: 3600 });
  ctx.mood('felia', 'traurig');
  await ctx.say('felia', 'Bedauerlich …', { ms: 1600 });
  phase(ctx, 'lucy');
  setzeLaune(ctx, 'traurig', 3000);
}

async function verhandeln(ctx) {
  const z = ctx.z;
  if (z.phase !== 'lucy') return;
  ctx.hush();
  phase(ctx, 'verhandeln');
  ctx.status('Lucy verhandelt.');
  ctx.mood('lucy', 'lieb'); ctx.arm('lucy', 'l', 70);
  await ctx.say('lucy', 'Sag mal, Kleine: Wo ist die Abstammungsurkunde?', { ms: 2700 });
  ctx.mood('mia-seil', 'staunen');
  await ctx.say('mia-seil', 'Woher wisst ihr …', { ms: 1600 });
  ctx.mood('lucy', 'schlau'); ctx.arm('lucy', 'l', 108);
  z.pose = { rest: 2.2, werte: { y: 640, a: -66, open: 0.9 } };
  setzeLaune(ctx, 'hungrig', 2200);
  await ctx.say('lucy', 'Ich glaube, du hast gerade größere Probleme. Also?', { ms: 2700 });
  ctx.mood('mia-seil', 'sorge');
  await ctx.say('mia-seil', 'Ich zeig’s euch! Aber nur, wenn ihr mich nicht an das Monster verfüttert.', { ms: 3200 });
  ctx.mood('lucy', 'froh'); ctx.arm('lucy', 'l', 36); ctx.arm('lucy', 'r', 36);
  await ctx.say('lucy', 'Nun gut, ich verspreche dir, ich werde dir nichts tun. Bindet sie los.', { ms: 3300 });

  ctx.status('Mia wird abgeseilt.');
  ctx.ton('quietsch');
  ctx.mood('fiona', 'traurig');
  ctx.arm('lucy', 'l', 36); ctx.geh('lucy', 1166, 700);
  tween(ctx, z.mia, 'amp', 0, 600);
  tween(ctx, z.mia, 'dx', 132, 1500);
  await ctx.wait(500);
  tween(ctx, z.mia, 'dy', 506, 1800);
  ctx.later(700, () => ctx.ton('quietsch'));
  await ctx.wait(1900);
  z.frei = true;
  ctx.svg.dataset.frei = '1';
  ctx.ton('plopp'); ctx.fx.rauch(1032, 940, { n: 8, r: 34, farbe: '#bda88a', dauer: 900 });
  z.aktion = { t: 0, ms: 900, ziel: { x: 990, y: 640 }, beimSchnapp: () => { ctx.ton('schnapp'); ctx.fx.wort(930, 520, 'KLAPP.', { ms: 900, groesse: 52 }); } };
  await ctx.wait(1000);
  await ctx.say('felia', 'Aber wenn sie uns gezeigt hat, wo die Urkunde ist, dann …', { art: 'fluestern', ms: 2900 });
  ctx.mood('lucy', 'schlau');
  await ctx.say('lucy', 'Geduld, meine Liebe … Geduld.', { art: 'fluestern', ms: 2400 });
  phase(ctx, 'ende');
  setzeLaune(ctx, 'traurig', 3500);
}

/* ---------- Leckerlis ---------- */
const FUTTER = ['kaese', 'maus', 'gurke'];
const darfFressen = z => ['traum', 'wach', 'labor', 'lucy', 'ende'].includes(z.phase) && !z.frisst && !z.aktion;

function wirf(ctx, inhalt, von, nach, opt = {}) {
  const el = document.createElementNS(NS, 'g');
  el.innerHTML = inhalt;
  el.setAttribute('pointer-events', 'none');
  el.setAttribute('transform', `translate(${von.x} ${von.y})`);
  ctx.$('#s8-flug').appendChild(el);
  ctx.z.fluege.push(Object.assign({ el, von, nach, t: 0, ms: 500, bogen: 130, dreh: 360, s: 1.25 }, opt));
}

async function fuettern(ctx, art) {
  const z = ctx.z;
  if (!darfFressen(z)) return;
  z.frisst = true;
  const teil = ctx.$(`#s8-lecker-${art}`);
  teil.classList.add('s8-leer');
  const inhalt = teil.querySelector('.s8-lecker-bild').innerHTML;
  const von = { x: { kaese: 1142, maus: 1206, gurke: 1268 }[art], y: 455 };
  const h = HALTUNG[z.phase];
  const fang = z.phase === 'traum' || z.phase === 'wach' ? { x: 760, y: 450 } : { x: h.x + 190, y: h.y - 150 };
  ctx.ton('whoosh');
  wirf(ctx, inhalt, von, fang, { ms: 520 });
  z.aktion = { t: 0, ms: 950, ziel: fang };
  await ctx.wait(525);
  ctx.ton('schnapp');
  ctx.fx.wort(fang.x, fang.y - 70, 'SCHNAPP!', { ms: 900, groesse: 56 });
  z.mahl++;
  if (z.phase === 'labor' && z.mahl === 1) ctx.say('mia-seil', 'Ja! Gib ihr alles – nur nicht mich!', { ms: 2400 });
  await ctx.wait(380);

  if (art === 'kaese') {
    z.kau = 1.3; ctx.ton('klick'); ctx.later(300, () => ctx.ton('klick')); ctx.later(600, () => ctx.ton('klick'));
    await ctx.wait(1300);
    setzeLaune(ctx, 'froh', 2600); ctx.ton('mhm');
    const m = maul(ctx, 120);
    ctx.fx.steigen(m.x, m.y - 60, { n: 9, zeichen: '♥', farbe: '#ff7aa8', r: 12, breite: 70 });
    const k = ctx.$('#s8-kopf');
    k.classList.add('s8-schleckt'); ctx.later(1500, () => k.classList.remove('s8-schleckt'));
    denkt(ctx, 'Gouda. Mittelalt. Vorzüglich!', 2400);
  } else if (art === 'maus') {
    z.kau = 1.2; ctx.ton('quietsch'); ctx.later(560, () => ctx.ton('quietsch'));
    await ctx.wait(1200);
    setzeLaune(ctx, 'staunen', 1500);
    ctx.fx.steigen(maul(ctx, 190).x, maul(ctx, 190).y, { n: 12, farbe: '#f4f0ff', r: 9, breite: 50, dauer: 1700 });
    await denkt(ctx, 'Moment … das ist ja Plüsch!', 1900);
    setzeLaune(ctx, 'froh', 1600); ctx.ton('mhm');
    denkt(ctx, 'Egal. Schmeckt nach Kinderzimmer.', 2000);
  } else {
    z.kau = 0.7; ctx.ton('klick');
    await ctx.wait(750);
    setzeLaune(ctx, 'ekel', 2600);
    z.pose = { rest: 0.9, werte: { a: -50, y: 650, open: 0.95, blick: { x: 1040, y: 260 } } };
    await ctx.wait(240);
    ctx.ton('plopp'); ctx.fx.wort(maul(ctx, 130).x, maul(ctx, 130).y - 40, 'PFUI!', { farbe: '#c8f09a', ms: 1000, groesse: 62 });
    wirf(ctx, inhalt, maul(ctx), { x: 1038, y: 250 }, { ms: 360, bogen: 40, s: 1.4, dreh: 700, fertig: () => { neuStarten(ctx.$('#s8-klecks'), 's8-da'); ctx.ton('ko'); } });
    await ctx.wait(500);
    denkt(ctx, 'Salat?! Ich bin Fleischfresserin!', 2400);
  }

  ctx.later(900, () => { teil.classList.remove('s8-leer'); ctx.ton('plopp'); });
  if (z.phase === 'ende' && art !== 'gurke') {
    z.getroestet = true;
    ctx.status('Beatrice ist getröstet. Die Zwillinge noch nicht.');
  }
  if (z.mahl % 3 === 0) await ruelpsen(ctx);
  z.frisst = false;
}

async function ruelpsen(ctx) {
  const z = ctx.z;
  await ctx.wait(1500);
  setzeLaune(ctx, 'staunen', 700);
  z.pose = { rest: 0.55, werte: { y: 690, open: 0.1 } };
  await ctx.wait(600);
  z.pose = { rest: 0.9, werte: { y: 640, open: 1 } };
  await ctx.wait(150);
  const m = maul(ctx, 210);
  ctx.ton('ko'); ctx.ton('boom'); ctx.fx.beben(14, 500);
  ctx.fx.rauch(m.x, m.y, { n: 18, farbe: '#9ade5a', r: 56, dauer: 1700 });
  ctx.fx.wort(m.x, m.y - 90, 'RÜÜLPS!', { farbe: '#c8f09a', groesse: 70, ms: 1500 });
  setzeLaune(ctx, 'froh', 900);
  await ctx.wait(1000);
  setzeLaune(ctx, 'schlaf', 2200);
  if (z.phase === 'labor' || z.phase === 'lucy' || z.phase === 'ende') ctx.say('fiona', 'Gesundheit, Beatrice!', { ms: 1800 });
  else denkt(ctx, 'Verzeihung.', 1800);
}

/* ---------- Kleine Entdeckungen ---------- */
function anstupsen(ctx, ev) {
  const z = ctx.z;
  if (z.aktion || z.phase === 'finale') return;
  const p = ev && ev.clientX ? ctx.zeiger(ev) : maul(ctx, 270);
  ctx.ton('whoosh');
  setzeLaune(ctx, 'hungrig', 1300);
  z.aktion = {
    t: 0, ms: 800, ziel: p, beimSchnapp: () => {
      ctx.ton('schnapp'); ctx.fx.beben(6, 220);
      ctx.fx.wort(p.x, p.y - 80, ctx.zufall(['SCHNAPP!', 'HAPS!', 'KLAPP!']), { ms: 850, groesse: 56 });
      if (z.phase === 'labor') { ctx.mood('mia-seil', 'schreck'); ctx.say('mia-seil', ctx.zufall(['Weg von meinen Füßen!', 'Nicht kitzeln, du Monster!', 'Hilfe, sie beißt!']), { ms: 1700 }); }
    }
  };
}

async function abstauben(ctx) {
  const z = ctx.z;
  if (!darfFressen(z)) return;
  z.frisst = true;
  const wedel = ctx.$('#s8-wedel');
  const inhalt = `<g transform="translate(-80 0)">${wedel.querySelector('g').innerHTML}</g>`;
  wedel.classList.add('s8-leer');
  const m = maul(ctx, 230);
  ctx.say(wedel, 'Beim Abstauben hätte sie Motte fast die Hand abgebissen.', { wer: 'Viktor', ms: 2800 });
  wirf(ctx, inhalt, { x: 1150, y: 780 }, m, { ms: 700, dreh: 520, s: 1 });
  await ctx.wait(700);
  setzeLaune(ctx, 'staunen', 700);
  z.pose = { rest: 0.7, werte: { y: 690, a: -80, open: 0.35, blick: m } };
  ctx.fx.steigen(m.x, m.y, { n: 8, farbe: '#f4b8d6', r: 10, breite: 60, dauer: 1200 });
  await ctx.wait(700);
  ctx.ton('boom'); ctx.fx.wort(m.x, m.y - 80, 'HATSCHI!', { farbe: '#f4d8ff', ms: 1100, groesse: 60 });
  z.pose = null;
  z.aktion = {
    t: 0, ms: 850, ziel: m, beimSchnapp: () => {
      ctx.ton('schnapp');
      ctx.fx.konfetti(m.x, m.y, { n: 46, farben: ['#f4b8d6', '#c98ad0', '#ffffff'], dauer: 2200 });
    }
  };
  await ctx.wait(700);
  z.kau = 0.9;
  await ctx.wait(1000);
  setzeLaune(ctx, 'froh', 1500);
  await denkt(ctx, 'Mmh. Federn.', 1800);
  wedel.classList.remove('s8-leer');
  z.frisst = false;
}

function entdeckungen(ctx) {
  const z = ctx.z;
  ctx.klick('beatrice', ev => anstupsen(ctx, ev));
  ctx.klick('beatrice-stiel', () => {
    ctx.ton('kichern'); setzeLaune(ctx, 'froh', 1300);
    z.pose = { rest: 0.35, werte: { x: 760, a: -80 } };
    ctx.later(300, () => (z.pose = { rest: 0.35, werte: { x: 850, a: -30 } }));
    ctx.later(600, () => (z.pose = { rest: 0.35, werte: { x: 770, a: -75 } }));
  });
  ctx.klick('topf', () => {
    ctx.ton('kling');
    if (['labor', 'lucy', 'ende'].includes(z.phase)) ctx.say('fiona', 'Wir haben sie liebevoll „Beatrice“ getauft.', { ms: 2400 });
    else denkt(ctx, 'B wie Beatrice. B wie Bissfest.', 2200);
  });
  FUTTER.forEach(a => ctx.klick(a, () => fuettern(ctx, a)));
  ctx.klick('wedel', () => abstauben(ctx));
  ctx.klick('junior', (ev, n) => {
    neuStarten(n, 's8-zwickt'); ctx.ton('schnapp');
    ctx.fx.wort(1270, 600, 'zwick!', { ms: 800, groesse: 38, farbe: '#c8f09a' });
  });
  ctx.klick('hirn', (ev, n) => {
    neuStarten(n, 's8-zappelt'); ctx.ton('plopp'); ctx.later(1600, () => n.classList.remove('s8-zappelt'));
    ctx.fx.steigen(370, 440, { n: 9, farbe: '#c8ffd8', r: 9, breite: 26, dauer: 1400 });
    ctx.say(n, 'Wir hätten beinahe dem Praktikanten das Gehirn einer Ratte eingepflanzt!', { wer: 'Fiona', ms: 3000 });
  });
  ctx.klick('tafel', (ev, n) => { ctx.ton('kling'); ctx.say(n, 'Meine Kannibalia Fressaria ist echt gewachsen!', { wer: 'Viktor', ms: 2400 }); });
  ctx.klick('mond', () => {
    ctx.fx.blitz(); ctx.ton('donner'); setzeLaune(ctx, 'staunen', 1100);
    z.pose = { rest: 0.8, werte: { a: -105, open: 0.5, blick: { x: 755, y: 244 } } };
  });
  ctx.klick('maeuschen', (ev, n) => {
    if (n.classList.contains('s8-weg')) return;
    ctx.ton('quietsch'); ctx.say(n, 'Piep! Ich bin kein Futter!', { wer: 'Maus', ms: 1700 });
    ctx.later(900, () => n.classList.add('s8-weg'));
    ctx.later(5200, () => n.classList.remove('s8-weg'));
  });
  ctx.klick('spinne', (ev, n) => { ctx.ton('quietsch'); n.classList.add('s8-hoch'); ctx.later(2600, () => n.classList.remove('s8-hoch')); });
  ctx.klick('kuschelhase', (ev, n) => { ctx.ton('plopp'); ctx.say(n, 'Unterm Bett ist es sicherer.', { wer: 'Stoffhase', art: 'fluestern', ms: 2000 }); });
  ctx.klick('uhr', () => { ctx.ton('gong'); ctx.fx.wort(1150, 270, 'DONG!', { ms: 900, groesse: 54 }); });
  ctx.klick('bild', (ev, n) => {
    if (z.flurBereit) return verstecken(ctx);
    ctx.ton('klick'); n.classList.add('s8-schief'); ctx.later(600, () => n.classList.remove('s8-schief'));
  });
}

CS.station('s8', {
  init(ctx) {
    const start = HALTUNG.traum;
    ctx.z = {
      phase: 'traum', fasern: 6, zeit: 0, herz: 0, tropf: 0, mahl: 0, futterNr: 0, rede: 0, launeNr: 0,
      kopf: { x: start.x, y: start.y, a: start.a, s: start.s, open: start.open, flip: -1, seite: -1 },
      mia: { dx: 0, dy: 0, amp: 3 }, frei: false,
      zeiger: { x: 800, y: 500 }, zeigerRest: 0, aktion: null, pose: null, kau: 0, frisst: false,
      tweens: [], fluege: [], flurBereit: false, schnittSperre: false, eingeladen: false, getroestet: false,
      el: {
        dreh: ctx.$('#s8-kopfdreh'), rachen: ctx.$('#s8-rachen'),
        oben: ctx.$$('#s8-kopf .s8-oben'), unten: ctx.$$('#s8-kopf .s8-unten'),
        pupillen: ctx.$$('#s8-kopf .s8-pupille'),
        stiel: ctx.$$('.s8-stiel-d'), stielblaetter: ctx.$$('.s8-stielblatt'),
        sabber: ctx.$('#s8-sabber'), faden: ctx.$('#s8-faden'), tropfen: ctx.$('#s8-tropfen'),
        miahang: ctx.$('#s8-miahang'), seilMia: [ctx.$('#s8-seil-mia'), ctx.$('#s8-seil-mia2')]
      }
    };
    const z = ctx.z;
    phase(ctx, 'traum');
    seilStand(ctx);
    tick(ctx, 0.016);

    const merke = ev => { z.zeiger = ctx.zeiger(ev); z.zeigerRest = 2.4; };
    ctx.svg.addEventListener('pointermove', merke);
    ctx.svg.addEventListener('pointerdown', merke);
    ctx.svg.addEventListener('pointerleave', () => (z.zeigerRest = 0));

    ctx.klick('wecken', () => wecken(ctx));
    ctx.klick('wecken-bett', () => wecken(ctx));
    ctx.klick('weiter', () => zurHalle(ctx));
    ctx.klick('verstecken', () => verstecken(ctx));
    ctx.klick('schnitt', () => schneiden(ctx));
    ctx.klick('schnitt-messer', () => schneiden(ctx));
    ctx.klick('schnitt-lupe', () => schneiden(ctx));
    ctx.klick('verhandeln', () => verhandeln(ctx));
    ctx.klick('fuettern', () => {
      if (!darfFressen(z)) return;
      // Zum Trösten gibt es keinen Salat
      fuettern(ctx, z.phase === 'ende' && !z.getroestet ? 'kaese' : FUTTER[z.futterNr++ % FUTTER.length]);
    });
    const insLabor = () => {
      ctx.neu(); aufraeumen(ctx); leben(ctx);
      ctx.fx.blitz('#cfffd8'); ctx.ton('donner');
      laborAufbauen(ctx);
      einleitung(ctx);
    };
    ctx.klick('abkuerzen', () => { if (['traum', 'wach', 'flur'].includes(z.phase)) insLabor(); });
    ctx.klick('nochmal', () => { if (z.phase === 'ende') insLabor(); });
    entdeckungen(ctx);
    leben(ctx);
  },

  enter(ctx) {
    const z = ctx.z;
    if (z.eingeladen) return;
    z.eingeladen = true;
    ctx.later(1500, () => { if (z.phase === 'traum') ctx.say('mia-bett', 'Nein … nicht fressen … so viele Zähne …', { art: 'denken', ms: 3600 }); });
  },

  leave(ctx) { ctx.z.zeigerRest = 0; },

  demo(ctx) {
    const z = ctx.z;
    aufraeumen(ctx);
    leben(ctx);
    laborAufbauen(ctx, 1);
    z.zeigerRest = 0;
    fuetterungszeit(ctx);
    ctx.licht('normal');
    ctx.status('„Wartet! Nicht!“ – Lucy stürmt herein.');
    ctx.say('fiona', 'Es ist Fütterungszeit!', { art: 'rufen', bleibt: true });
    lucyStuermt(ctx, 750);
    ctx.later(880, () => {
      ctx.mood('lucy', 'schreck');
      ctx.fx.blitz(); ctx.ton('donner'); ctx.fx.beben(14, 500);
      ctx.fx.wort(500, 260, 'STOPP!', { ms: 3000, groesse: 74 });
      ctx.mood('fiona', 'staunen'); ctx.mood('felia', 'staunen');
      ctx.say('lucy', 'Wartet! Nicht!', { art: 'rufen', bleibt: true });
    });
    ctx.later(4200, () => {
      ctx.hush();
      ctx.$('#s8-puls').style.opacity = 0;
      ctx.$('#s8-messer').style.transform = '';
      ctx.arm('fiona', 'r', 74);
      ctx.$('[data-id="mia-seil"]').classList.remove('zittert');
      phase(ctx, 'lucy');
    });
  }
});
