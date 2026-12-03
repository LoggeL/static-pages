/* Bühnentechnik: Stationen, Figurenführung, Sprechblasen, Effekte, Licht und Ton. */
(function () {
  'use strict';
  const CS = (window.CS = window.CS || {});
  const NS = 'http://www.w3.org/2000/svg';
  const defs = {};
  const instanzen = {};
  const ruhig = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  CS.ruhig = ruhig;
  CS.station = (id, def) => { defs[id] = def || {}; };

  /* ================= Ton (alles synthetisch, keine Dateien) ================= */
  const ton = (function () {
    let ac = null, aus = null, an = false, rauschen = null;
    function bereit() {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ac = new AC();
        aus = ac.createGain();
        aus.gain.value = 0.5;
        aus.connect(ac.destination);
        rauschen = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
        const d = rauschen.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ac.state === 'suspended') ac.resume();
      return true;
    }
    function huelle(g, t, laut, an_, dauer) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(laut, t + an_);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
    }
    function s(von, bis, dauer, { art = 'sine', laut = 0.25, wann = 0, an: a = 0.01 } = {}) {
      const t = ac.currentTime + wann, o = ac.createOscillator(), g = ac.createGain();
      o.type = art;
      o.frequency.setValueAtTime(von, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(1, bis), t + dauer);
      huelle(g, t, laut, a, dauer);
      o.connect(g).connect(aus);
      o.start(t); o.stop(t + dauer + 0.05);
    }
    function r(dauer, { art = 'lowpass', von = 800, bis = von, laut = 0.4, wann = 0, an: a = 0.01, q = 1 } = {}) {
      const t = ac.currentTime + wann, q_ = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      q_.buffer = rauschen; q_.loop = true;
      f.type = art; f.Q.value = q;
      f.frequency.setValueAtTime(von, t);
      f.frequency.exponentialRampToValueAtTime(Math.max(20, bis), t + dauer);
      huelle(g, t, laut, a, dauer);
      q_.connect(f).connect(g).connect(aus);
      q_.start(t); q_.stop(t + dauer + 0.05);
    }
    const folge = (noten, abstand, dauer, opt) => noten.forEach((n, i) => n && s(n, n, dauer, Object.assign({ wann: i * abstand }, opt)));
    const klang = {
      donner() { r(2.4, { von: 420, bis: 60, laut: 0.9, an: 0.04 }); r(0.25, { art: 'highpass', von: 2500, laut: 0.35 }); r(1.4, { von: 200, bis: 50, laut: 0.6, wann: 0.5 }); },
      blitz() { r(0.18, { art: 'highpass', von: 3000, laut: 0.5 }); },
      klingel() { [0, 0.45].forEach(w => { s(880, 878, 0.9, { wann: w, laut: 0.2 }); s(1320, 1318, 0.6, { wann: w, laut: 0.08 }); }); },
      zap() { for (let i = 0; i < 14; i++) s(120 + Math.random() * 1800, 60 + Math.random() * 900, 0.07, { art: 'sawtooth', laut: 0.12, wann: i * 0.05 }); r(0.7, { art: 'bandpass', von: 3200, laut: 0.2 }); },
      ko() { s(420, 70, 0.45, { art: 'square', laut: 0.14 }); r(0.2, { von: 300, laut: 0.6, wann: 0.02 }); },
      boom() { s(130, 28, 1.3, { laut: 0.9 }); r(1.5, { von: 900, bis: 60, laut: 0.8 }); },
      plopp() { s(260, 720, 0.12, { laut: 0.3 }); },
      kling() { s(1568, 1568, 0.7, { laut: 0.16 }); s(2349, 2349, 0.5, { laut: 0.07, wann: 0.03 }); },
      quietsch() { s(520, 1250, 0.35, { art: 'sawtooth', laut: 0.07 }); s(1250, 700, 0.3, { art: 'sawtooth', laut: 0.06, wann: 0.33 }); },
      knarren() { for (let i = 0; i < 11; i++) s(90 + Math.random() * 40, 70, 0.09, { art: 'sawtooth', laut: 0.08, wann: i * 0.075 }); },
      fanfare() { folge([392, 523, 659, 784, 0, 659, 784], 0.14, 0.34, { art: 'triangle', laut: 0.22 }); },
      spieluhr() { folge([784, 932, 1175, 1047, 932, 784, 698, 784, 622, 587], 0.27, 0.7, { laut: 0.12 }); },
      mhm() { s(135, 128, 0.22, { art: 'triangle', laut: 0.3, an: 0.04 }); s(122, 158, 0.34, { art: 'triangle', laut: 0.32, wann: 0.26, an: 0.04 }); },
      schnapp() { r(0.07, { art: 'bandpass', von: 1500, laut: 0.7 }); s(180, 60, 0.14, { art: 'square', laut: 0.18 }); },
      katze() { s(520, 880, 0.22, { art: 'sawtooth', laut: 0.08, an: 0.05 }); s(880, 380, 0.4, { art: 'sawtooth', laut: 0.08, wann: 0.2 }); },
      applaus() { for (let i = 0; i < 90; i++) r(0.05, { art: 'bandpass', von: 900 + Math.random() * 2200, laut: 0.05 + Math.random() * 0.14, wann: Math.random() * 2.4 }); },
      trommel() { for (let i = 0; i < 28; i++) r(0.06, { von: 380, laut: 0.12 + i * 0.012, wann: i * 0.045 }); },
      whoosh() { r(0.45, { art: 'bandpass', von: 300, bis: 2600, laut: 0.35, an: 0.15, q: 3 }); },
      kichern() { [0, 0.13, 0.26, 0.4, 0.52].forEach((w, i) => s(620 + (i % 2) * 140, 480, 0.1, { art: 'triangle', laut: 0.14, wann: w })); },
      gong() { [110, 165, 223, 331].forEach((f, i) => s(f, f * 0.99, 2.6 - i * 0.4, { laut: 0.2 - i * 0.035 })); },
      tropfen() { s(950, 1900, 0.09, { laut: 0.16 }); },
      klick() { r(0.03, { art: 'highpass', von: 2000, laut: 0.3 }); },
      degen() { [2093, 2794, 3520].forEach((f, i) => s(f, f * 0.97, 0.3, { art: 'triangle', laut: 0.07, wann: i * 0.008 })); r(0.08, { art: 'highpass', von: 4000, laut: 0.2 }); },
      dampf() { r(1.1, { art: 'highpass', von: 1800, bis: 5000, laut: 0.14, an: 0.2 }); },
      herz() { [0, 0.18].forEach(w => s(70, 42, 0.16, { laut: 0.6, wann: w })); }
    };
    return {
      namen: Object.keys(klang),
      get an() { return an; },
      setze(v) { an = !!v && bereit(); return an; },
      play(name) { if (an && klang[name] && bereit()) klang[name](); }
    };
  })();
  CS.ton = ton;

  /* ================= Figuren ================= */
  function setzePos(g, pos, ms = 0, kurve = 'cubic-bezier(.45,.05,.3,1)') {
    const n = Object.assign({ x: 0, y: 0, s: 1, rot: 0 }, g._pos, pos);
    g._pos = n;
    g.style.transition = ms && !ruhig ? `transform ${ms}ms ${kurve}` : 'none';
    g.style.transform = `translate(${n.x}px, ${n.y}px) rotate(${n.rot}deg) scale(${n.s})`;
  }
  function zeichne(g) {
    const d = g.dataset;
    g.innerHTML = CS.figuren.markup(d.figur, { kostuem: d.kostuem, armL: d.armL, armR: d.armR, haltL: d.haltL, haltR: d.haltR });
  }
  function baueFigur(g) {
    const d = g.dataset;
    zeichne(g);
    g.classList.add('fig', 'fig--' + d.figur);
    if (!d.mood) d.mood = 'neutral';
    if (d.flip !== undefined && d.flip !== 'false') g.classList.add('flip');
    if (CS.figuren.istGeist(d.figur)) g.classList.add('fig--geist');
    g.style.setProperty('--takt', (-Math.random() * 5).toFixed(2) + 's');
    setzePos(g, { x: +d.x || 0, y: +d.y || 0, s: +d.s || 1, rot: +d.rot || 0 });
    d.fertig = '1';
  }
  const baueFiguren = wurzel => wurzel.querySelectorAll('g[data-figur]:not([data-fertig])').forEach(baueFigur);
  CS.baueFiguren = baueFiguren;

  /* ================= Station ================= */
  function baueStation(sek) {
    const id = sek.dataset.station;
    const def = defs[id];
    const q = s => sek.querySelector(s);
    const rahmen = q('.buehne__rahmen'), szene = q('.buehne__szene'), blasen = q('.buehne__blasen');
    const fxSvg = q('.buehne__fx'), lichtEl = q('.buehne__licht'), blitzEl = q('.buehne__blitz');
    const knoepfe = q('.regie__knoepfe'), statusEl = q('.regie__status');
    const vorlage = { szene: szene.innerHTML, regie: knoepfe ? knoepfe.innerHTML : '' };
    const zeiten = new Set(), takte = new Set(), schleifen = new Set();

    const el = x => (typeof x !== 'string' ? x : sek.querySelector(`[data-id="${x}"]`) || sek.querySelector(`[data-figur="${x}"]`) || sek.querySelector(x));
    const abbildung = () => {
      const W = rahmen.clientWidth, H = rahmen.clientHeight, f = Math.max(W / 1600, H / 1000);
      return { W, H, f, ox: (W - 1600 * f) / 2, oy: (H - 1000 * f) / 2 };
    };
    const svgEl = (art, attr = {}, eltern = fxSvg) => {
      const n = document.createElementNS(NS, art);
      for (const k in attr) n.setAttribute(k, attr[k]);
      eltern.appendChild(n);
      return n;
    };
    function teilchen(dauer, schritt) {
      let start = null, letzte = null;
      function bild(t) {
        if (start === null) start = letzte = t;
        const dt = Math.min(0.05, (t - letzte) / 1000); letzte = t;
        const anteil = (t - start) / dauer;
        if (anteil >= 1) return schritt(dt, 1, true);
        schritt(dt, anteil, false);
        requestAnimationFrame(bild);
      }
      requestAnimationFrame(bild);
    }
    const zufall = (a, b) => a + Math.random() * (b - a);

    const fx = {
      blitz(farbe = '#eef3ff') {
        blitzEl.style.background = farbe;
        blitzEl.animate([{ opacity: 0 }, { opacity: ruhig ? 0.2 : 0.9 }, { opacity: 0.05 }, { opacity: ruhig ? 0 : 0.6 }, { opacity: 0 }], { duration: 520 });
      },
      beben(staerke = 12, ms = 520) {
        if (ruhig) return;
        const b = [];
        for (let i = 0; i < 12; i++) b.push({ transform: `translate(${zufall(-1, 1) * staerke * (1 - i / 12)}px, ${zufall(-1, 1) * staerke * (1 - i / 12)}px)` });
        b.push({ transform: 'translate(0,0)' });
        szene.animate(b, { duration: ms });
      },
      funken(x, y, { n = 26, farbe = '#ffe27a', kraft = 520 } = {}) {
        const t = Array.from({ length: n }, () => {
          const w = zufall(0, Math.PI * 2), v = zufall(0.3, 1) * kraft;
          return { x, y, vx: Math.cos(w) * v, vy: Math.sin(w) * v - kraft * 0.25, el: svgEl('line', { stroke: farbe, 'stroke-width': zufall(3, 7), 'stroke-linecap': 'round' }) };
        });
        teilchen(850, (dt, a, ende) => t.forEach(p => {
          if (ende) return p.el.remove();
          p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          p.el.setAttribute('x1', p.x); p.el.setAttribute('y1', p.y);
          p.el.setAttribute('x2', p.x - p.vx * 0.035); p.el.setAttribute('y2', p.y - p.vy * 0.035);
          p.el.setAttribute('opacity', 1 - a);
        }));
      },
      konfetti(x = 800, y = 200, { n = 110, farben = ['#f7dc96', '#e0467a', '#9df0c8', '#8a6adf', '#ff9a4a'], dauer = 3200 } = {}) {
        const t = Array.from({ length: ruhig ? 30 : n }, (_, i) => ({
          x: x + zufall(-60, 60), y, vx: zufall(-620, 620), vy: zufall(-700, 80), r: zufall(0, 360), vr: zufall(-500, 500),
          el: svgEl('rect', { width: zufall(9, 18), height: zufall(5, 9), rx: 2, fill: farben[i % farben.length] })
        }));
        teilchen(dauer, (dt, a, ende) => t.forEach(p => {
          if (ende) return p.el.remove();
          p.vy += 520 * dt; p.vx *= 1 - 1.4 * dt; p.vy *= 1 - 0.9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
          p.el.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${p.r}) scale(1 ${Math.cos(p.r / 40)})`);
          p.el.setAttribute('opacity', a > 0.75 ? (1 - a) * 4 : 1);
        }));
      },
      rauch(x, y, { n = 12, farbe = '#cfc6dd', r = 46, dauer = 1400 } = {}) {
        const t = Array.from({ length: n }, () => ({ x: x + zufall(-r, r), y: y + zufall(-r * 0.5, r * 0.5), vx: zufall(-70, 70), vy: zufall(-110, -20), r: zufall(r * 0.35, r), el: svgEl('circle', { fill: farbe }) }));
        teilchen(dauer, (dt, a, ende) => t.forEach(p => {
          if (ende) return p.el.remove();
          p.x += p.vx * dt; p.y += p.vy * dt;
          p.el.setAttribute('cx', p.x); p.el.setAttribute('cy', p.y);
          p.el.setAttribute('r', p.r * (0.5 + a)); p.el.setAttribute('opacity', 0.7 * (1 - a));
        }));
      },
      steigen(x, y, { n = 14, farbe = '#bdf5ff', r = 14, breite = 120, dauer = 2200, zeichen = '' } = {}) {
        const t = Array.from({ length: n }, () => ({
          x: x + zufall(-breite, breite), y: y + zufall(-10, 30), v: zufall(60, 170), ph: zufall(0, 6),
          el: zeichen ? svgEl('text', { fill: farbe, 'font-size': r * 3, 'text-anchor': 'middle' }) : svgEl('circle', { r: zufall(r * 0.4, r), fill: 'none', stroke: farbe, 'stroke-width': 3 })
        }));
        if (zeichen) t.forEach(p => (p.el.textContent = zeichen));
        teilchen(dauer, (dt, a, ende) => t.forEach(p => {
          if (ende) return p.el.remove();
          p.y -= p.v * dt; p.ph += dt * 3;
          const px = p.x + Math.sin(p.ph) * 14;
          if (zeichen) { p.el.setAttribute('x', px); p.el.setAttribute('y', p.y); } else { p.el.setAttribute('cx', px); p.el.setAttribute('cy', p.y); }
          p.el.setAttribute('opacity', 1 - a);
        }));
      },
      wort(x, y, text, { farbe = '#ffd84a', schrift = '#3a0d22', groesse = 74, ms = 1300 } = {}) {
        const m = abbildung();
        // Auf schmalen Bühnen im sichtbaren Ausschnitt halten
        const halb = text.length * groesse * 0.33 + 40;
        const minX = -m.ox / m.f + halb, maxX = (m.W - m.ox) / m.f - halb;
        if (minX < maxX) x = Math.max(minX, Math.min(maxX, x));
        const g = svgEl('g', { transform: `translate(${x} ${y})` });
        const innen = svgEl('g', {}, g);
        const zacken = Array.from({ length: 24 }, (_, i) => {
          const w = (i / 24) * Math.PI * 2, f = i % 2 ? 0.74 : 1;
          return `${Math.cos(w) * halb * 1.08 * f},${Math.sin(w) * groesse * 1.35 * f}`;
        }).join(' ');
        svgEl('polygon', { points: zacken, fill: farbe, stroke: schrift, 'stroke-width': 5, 'stroke-linejoin': 'round' }, innen);
        const t = svgEl('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': groesse, class: 'cs-wort', fill: schrift }, innen);
        t.textContent = text;
        innen.animate([{ transform: 'scale(.2) rotate(-14deg)', opacity: 0 }, { transform: 'scale(1.12) rotate(3deg)', opacity: 1, offset: 0.18 }, { transform: 'scale(1) rotate(-3deg)', opacity: 1, offset: 0.8 }, { transform: 'scale(1.1) rotate(-3deg)', opacity: 0 }], { duration: ms, easing: 'ease-out' });
        setTimeout(() => g.remove(), ms - 20);
      },
      leeren() { fxSvg.textContent = ''; }
    };

    const blasenListe = new Map();
    function weg(ziel) {
      const b = blasenListe.get(ziel);
      if (!b) return;
      blasenListe.delete(ziel);
      b.el.remove();
      ziel.classList && ziel.classList.remove('redet');
    }
    function sage(wer, text, opt = {}) {
      const ziel = el(wer);
      if (!ziel) { console.warn(`[${id}] say: Ziel nicht gefunden`, wer); return Promise.resolve(); }
      weg(ziel);
      const schmal = rahmen.clientWidth < 560;
      if (schmal) [...blasenListe.keys()].forEach(weg);
      const darunter = schmal ? q('.untertitel') : null;
      const b = document.createElement('div');
      b.className = `blase blase--${opt.art || 'sprechen'}` + (darunter ? ' blase--darunter' : schmal ? ' blase--untertitel' : '');
      const name = opt.wer !== undefined ? opt.wer : ziel.dataset && ziel.dataset.figur ? CS.figuren.name(ziel.dataset.figur) : '';
      if (name) { const n = document.createElement('b'); n.textContent = name; b.appendChild(n); }
      const sichtbarT = document.createElement('span'), rest = document.createElement('span');
      rest.className = 'blase__rest'; rest.textContent = text;
      b.append(sichtbarT, rest);
      (darunter || blasen).appendChild(b);
      const eintrag = { el: b, fertig: null };
      blasenListe.set(ziel, eintrag);
      if (!schmal) {
        const koepfe = ziel.querySelectorAll ? Array.from(ziel.querySelectorAll('.fig-kopf')) : [];
        const kopf = koepfe.find(k => k.getBoundingClientRect().width > 0 && getComputedStyle(k).visibility !== 'hidden') || ziel;
        let alt = null;
        const platziere = () => {
          const k = kopf.getBoundingClientRect(), s = rahmen.getBoundingClientRect();
          const mitte = k.left + k.width / 2 - s.left, bw = b.offsetWidth, bh = b.offsetHeight;
          const links = Math.max(8, Math.min(s.width - bw - 8, mitte - bw / 2));
          let oben = k.top - s.top - bh - 14, unten = false;
          if (oben < 8) { oben = Math.min(s.height - bh - 8, k.bottom - s.top + 14); unten = true; }
          // Nur bei echter Bewegung nachrücken, nicht beim Atmen der Figur
          if (alt && Math.abs(alt.links - links) < 12 && Math.abs(alt.oben - oben) < 12) return;
          alt = { links, oben };
          b.style.left = links + 'px'; b.style.top = oben + 'px';
          b.style.setProperty('--spitze', Math.max(16, Math.min(bw - 16, mitte - links)) + 'px');
          b.classList.toggle('blase--unten', unten);
        };
        platziere();
        const folge = () => { if (blasenListe.get(ziel) !== eintrag) return; platziere(); requestAnimationFrame(folge); };
        requestAnimationFrame(folge);
      }
      if (ziel.classList && opt.art !== 'denken') ziel.classList.add('redet');
      const proZeichen = ruhig ? 0 : 24;
      let i = ruhig ? text.length : 0;
      const tippe = () => {
        if (blasenListe.get(ziel) !== eintrag) return;
        i = Math.min(text.length, i + 1);
        sichtbarT.textContent = text.slice(0, i);
        rest.textContent = text.slice(i);
        if (i < text.length) ctx.later(proZeichen, tippe);
        else ziel.classList && ziel.classList.remove('redet');
      };
      tippe();
      // Antippen: erst den Satz ganz zeigen, beim zweiten Mal weiter
      b.addEventListener('click', ev => {
        ev.stopPropagation();
        if (i < text.length) { i = text.length - 1; return; }
        weg(ziel);
        if (eintrag.fertig) eintrag.fertig();
      });
      const dauer = opt.ms || Math.max(1900, 1100 + text.length * 52);
      if (opt.bleibt) return Promise.resolve();
      return new Promise(res => { eintrag.fertig = res; ctx.later(dauer, () => { if (blasenListe.get(ziel) === eintrag) weg(ziel); res(); }); });
    }

    const ctx = {
      id, root: sek, stage: rahmen, ruhig, fx, sichtbar: false,
      get svg() { return szene.querySelector('svg'); },
      $: s => sek.querySelector(s),
      $$: s => Array.from(sek.querySelectorAll(s)),
      el,
      figur: el,
      neueFigur(eltern, name, attr = {}) {
        const g = document.createElementNS(NS, 'g');
        g.dataset.figur = name;
        for (const k in attr) g.dataset[k] = attr[k];
        el(eltern).appendChild(g);
        baueFigur(g);
        return g;
      },
      mood(w, m) { const g = el(w); if (g) g.dataset.mood = m; },
      arm(w, seite, winkel) {
        const a = el(w) && el(w).querySelector('.fig-arm--' + seite);
        if (!a) return;
        el(w).dataset[seite === 'l' ? 'armL' : 'armR'] = winkel;
        a.style.transform = `rotate(${(seite === 'l' ? 1 : -1) * winkel}deg)`;
      },
      halt(w, seite, ding) {
        const g = el(w), h = g && g.querySelector(`.fig-arm--${seite} .fig-halt`);
        if (!h) return;
        g.dataset[seite === 'l' ? 'haltL' : 'haltR'] = ding || '';
        h.innerHTML = ding ? CS.figuren.haltMarkup(ding) : '';
      },
      kostuem(w, k) { const g = el(w); if (!g) return; g.dataset.kostuem = k || ''; zeichne(g); },
      flip(w, v) { const g = el(w); if (g) g.classList.toggle('flip', v === undefined ? !g.classList.contains('flip') : v); },
      pos(w) { return Object.assign({}, el(w)._pos); },
      bewege(w, pos, ms = 0, kurve) {
        const g = el(w);
        if (!g._pos) { const m = (g.dataset.x !== undefined) ? { x: +g.dataset.x || 0, y: +g.dataset.y || 0, s: +g.dataset.s || 1 } : {}; g._pos = Object.assign({ x: 0, y: 0, s: 1, rot: 0 }, m); }
        setzePos(g, pos, ms, kurve);
        return ctx.wait(ruhig ? 0 : ms);
      },
      geh(w, pos, ms = 900) {
        const g = el(w);
        g.classList.add('geht');
        return ctx.bewege(g, typeof pos === 'number' ? { x: pos } : pos, ms, 'linear').then(() => g.classList.remove('geht'));
      },
      say: sage,
      hush() { [...blasenListe.keys()].forEach(weg); },
      status(t) { if (statusEl) statusEl.textContent = t || ''; },
      ton(name) { if (ctx.sichtbar) ton.play(name); },
      licht(art = 'normal', x, y, r) {
        lichtEl.dataset.licht = art;
        if (x !== undefined) {
          const m = abbildung();
          lichtEl.style.setProperty('--sx', m.ox + x * m.f + 'px');
          lichtEl.style.setProperty('--sy', m.oy + y * m.f + 'px');
          lichtEl.style.setProperty('--sr', (r || 220) * m.f + 'px');
        }
      },
      /** Zeigerposition in Bühnenkoordinaten (1600 x 1000) */
      zeiger(ev) {
        const s = rahmen.getBoundingClientRect(), m = abbildung();
        return { x: (ev.clientX - s.left - m.ox) / m.f, y: (ev.clientY - s.top - m.oy) / m.f };
      },
      klick(ziel, fn) {
        const liste = typeof ziel === 'string' ? ctx.$$(`[data-aktion="${ziel}"]`) : [ziel];
        if (!liste.length) console.warn(`[${id}] klick: nichts gefunden für`, ziel);
        liste.forEach(n => {
          n.addEventListener('click', ev => fn(ev, n));
          if (n.tagName.toLowerCase() !== 'button') {
            n.setAttribute('tabindex', '0'); n.setAttribute('role', 'button'); n.classList.add('klickbar');
            if (n.dataset.label) n.setAttribute('aria-label', n.dataset.label);
            n.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); fn(ev, n); } });
          }
        });
      },
      halten(ziel, { start, ende }) {
        const liste = typeof ziel === 'string' ? ctx.$$(`[data-aktion="${ziel}"]`) : [ziel];
        liste.forEach(n => {
          let unten = false;
          const stopp = ev => { if (!unten) return; unten = false; ende && ende(ev, n); };
          const los = ev => {
            if (unten) return;
            unten = true;
            (ev.type === 'keydown' ? ['keyup'] : ['pointerup', 'pointercancel']).forEach(t => window.addEventListener(t, stopp, { once: true }));
            start && start(ev, n);
          };
          n.classList.add('haltbar');
          n.addEventListener('pointerdown', ev => { try { n.setPointerCapture(ev.pointerId); } catch (e) { /* egal */ } los(ev); });
          ['pointerup', 'pointercancel', 'blur'].forEach(t => n.addEventListener(t, stopp));
          n.addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && !ev.repeat) { ev.preventDefault(); los(ev); } });
          n.addEventListener('keyup', ev => { if (ev.key === 'Enter' || ev.key === ' ') stopp(ev); });
          n.addEventListener('contextmenu', ev => ev.preventDefault());
        });
      },
      zufall: liste => liste[Math.floor(Math.random() * liste.length)],
      later(ms, fn) {
        const t = setTimeout(() => { zeiten.delete(t); fn(); }, ms);
        zeiten.add(t);
        return t;
      },
      every(ms, fn) { const t = setInterval(() => { if (ctx.sichtbar) fn(); }, ms); takte.add(t); return t; },
      wait(ms) { return new Promise(res => ctx.later(ms, res)); },
      loop(fn) {
        const s = { aktiv: true };
        let letzte = null;
        const bild = t => {
          if (!s.aktiv) return;
          const dt = letzte === null ? 0.016 : Math.min(0.05, (t - letzte) / 1000);
          letzte = t;
          if (ctx.sichtbar) fn(dt, t / 1000);
          requestAnimationFrame(bild);
        };
        requestAnimationFrame(bild);
        schleifen.add(s);
        return () => { s.aktiv = false; schleifen.delete(s); };
      },
      /** Alle laufenden Abläufe abbrechen (Timer, Schleifen, Blasen, Effekte). */
      neu() {
        zeiten.forEach(clearTimeout); zeiten.clear();
        takte.forEach(clearInterval); takte.clear();
        schleifen.forEach(s => (s.aktiv = false)); schleifen.clear();
        ctx.hush(); fx.leeren(); ctx.status('');
        ctx.$$('.fig.geht, .fig.redet').forEach(g => g.classList.remove('geht', 'redet'));
      },
      vonVorn() {
        ctx.neu();
        szene.innerHTML = vorlage.szene;
        if (knoepfe) knoepfe.innerHTML = vorlage.regie;
        ctx.licht('normal');
        start();
        if (ctx.sichtbar) ruf('enter');
      }
    };

    function ruf(name) {
      if (!def || !def[name]) return;
      try { def[name](ctx); } catch (f) { console.error(`[${id}] ${name}:`, f); }
    }
    function start() { baueFiguren(sek); ruf('init'); }
    start();
    const zurueck = q('[data-vonvorn]');
    if (zurueck) zurueck.addEventListener('click', () => ctx.vonVorn());

    instanzen[id] = {
      ctx, def,
      zeige(v) {
        if (v === ctx.sichtbar) return;
        ctx.sichtbar = v;
        sek.classList.toggle('sichtbar', v);
        if (v) { sek.classList.add('offen'); ruf('enter'); } else ruf('leave');
      },
      demo() { ctx.neu(); sek.classList.add('offen', 'sichtbar'); ctx.sichtbar = true; ruf('demo'); }
    };
    return instanzen[id];
  }

  /* ================= Start ================= */
  CS.boot = function () {
    const sektionen = Array.from(document.querySelectorAll('[data-station]'));
    sektionen.forEach(baueStation);
    const lampen = Array.from(document.querySelectorAll('[data-lampe]'));

    const beobachter = new IntersectionObserver(eintraege => {
      eintraege.forEach(e => {
        const inst = instanzen[e.target.closest('[data-station]').dataset.station];
        if (e.intersectionRatio >= 0.35) inst.zeige(true);
        else if (!e.isIntersecting) inst.zeige(false);
      });
    }, { threshold: [0, 0.35, 0.6] });
    sektionen.forEach(s => beobachter.observe(s.querySelector('.buehne__rahmen')));

    const mitte = new IntersectionObserver(eintraege => {
      eintraege.forEach(e => {
        if (!e.isIntersecting) return;
        lampen.forEach(l => l.classList.toggle('aktiv', l.dataset.lampe === e.target.id));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    document.querySelectorAll('main > section[id]').forEach(s => mitte.observe(s));

    const tonKnopf = document.getElementById('ton-knopf');
    if (tonKnopf) tonKnopf.addEventListener('click', () => {
      const an = ton.setze(!ton.an);
      tonKnopf.setAttribute('aria-pressed', String(an));
      tonKnopf.querySelector('span').textContent = an ? 'Ton an' : 'Ton aus';
      if (an) ton.play('kling');
    });
  };
  CS.demo = id => instanzen[id] && instanzen[id].demo();
  CS.instanzen = instanzen;
})();
