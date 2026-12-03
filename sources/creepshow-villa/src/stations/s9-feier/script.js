/* Der Festsaal: Anklage, Duell, Torte, Abschrift, Beautyraum, Tanz und 110 Kerzen. */
const SCHWUNG = 'cubic-bezier(.3,1.5,.5,1)';
const GAESTE = ['heideltraut', 'viktor', 'motte', 'felia', 'fiona', 'dienerin'];
const FARBEN_KERZEN = ['#ff6a8a', '#f7dc96', '#9df0c8', '#fff8ea', '#b99cff'];

const DEGEN =
  '<path d="M0 -10 L0 -188" stroke="#160a22" stroke-width="15" stroke-linecap="round" fill="none"/>' +
  '<path d="M0 -10 L0 -188" stroke="#dbe6fa" stroke-width="8" stroke-linecap="round" fill="none"/>' +
  '<path class="s9-klinge-glanz" d="M-1 -24 L-1 -174" stroke="#fff" stroke-width="3" fill="none"/>' +
  '<path d="M-24 -20 Q-26 -6 0 -6 Q26 -6 24 -20" fill="none" stroke="#e4b556" stroke-width="6" stroke-linecap="round"/>' +
  '<ellipse cx="0" cy="-9" rx="17" ry="8" fill="#e4b556" stroke="#6a4614" stroke-width="2"/>' +
  '<path d="M0 -4 L0 22" stroke="#6b2a3a" stroke-width="10"/>' +
  '<path d="M0 22 q24 -6 17 -28" fill="none" stroke="#e4b556" stroke-width="3.5"/>' +
  '<circle cx="0" cy="26" r="7" fill="#e4b556" stroke="#6a4614" stroke-width="2"/>';

/* ---------- kleine Helfer ---------- */
const teil = (ctx, id) => ctx.$('#s9-' + id);
const male = (el, html) => el.insertAdjacentHTML('beforeend', html);
const zufall = (a, b) => a + Math.random() * (b - a);
function zeigen(el, v) { el.classList.toggle('s9-weg', !v); if (v) el.getBoundingClientRect(); }
const stimmung = (ctx, wer, m) => wer.forEach(w => ctx.mood(w, m));
const arme = (ctx, wer, l, r) => { ctx.arm(wer, 'l', l); ctx.arm(wer, 'r', r); };

/** Element in eine andere Ebene hängen (und den Browser einmal rechnen lassen, damit Übergänge greifen). */
function umziehen(ctx, wer, ebene) {
  const g = ctx.el(wer);
  teil(ctx, ebene).appendChild(g);
  g.getBoundingClientRect();
  return g;
}

function knoepfe(ctx, liste, haupt) {
  ctx.$$('.regie__knoepfe [data-aktion]').forEach(b => {
    const a = b.dataset.aktion;
    b.hidden = !liste.includes(a);
    b.classList.toggle('cs-knopf--haupt', a === (haupt || liste[0]));
  });
}

/* Texte und Lesepausen: ein Tipp auf die Bühne blättert weiter. */
function ueberspringbar(ctx, versprechen) {
  const z = ctx.z;
  return Promise.race([versprechen, new Promise(weiter => { z.weiter = weiter; })]).then(() => { z.weiter = null; });
}
const sprich = (ctx, wer, text, opt) => ueberspringbar(ctx, ctx.say(wer, text, opt));
const pause = (ctx, ms) => ueberspringbar(ctx, ctx.wait(ms));

/* ================= Kulisse ================= */
function baueBoden(ctx) {
  const g = teil(ctx, 'boden');
  let s = '<rect x="0" y="796" width="1600" height="204" fill="#3a1c3c"/>';
  const zeilen = [796, 810, 828, 852, 883, 924, 976, 1046];
  const x = (y, unten) => 800 + (unten - 800) * (y - 380) / 620;
  for (let i = 0; i < zeilen.length - 1; i++) {
    for (let j = -14; j < 14; j++) {
      if ((i + j) & 1) continue;
      const a = zeilen[i], b = zeilen[i + 1], l = 800 + j * 130, r = l + 130;
      s += `<polygon points="${x(a, l)},${a} ${x(a, r)},${a} ${x(b, r)},${b} ${x(b, l)},${b}" fill="#6a4668"/>`;
    }
  }
  s += '<polygon points="628,796 972,796 1070,1000 530,1000" fill="#7a1740"/>' +
    '<path d="M642 796 L552 1000 M958 796 L1048 1000" stroke="#e4b556" stroke-width="5" fill="none"/>' +
    '<path d="M656 796 L576 1000 M944 796 L1024 1000" stroke="#e4b556" stroke-width="2" stroke-dasharray="10 9" fill="none"/>' +
    '<rect x="0" y="796" width="1600" height="204" fill="url(#s9-g-boden)"/>' +
    '<rect x="0" y="790" width="1600" height="9" fill="#2a1024"/><path d="M0 790 H1600" stroke="#c89a46" stroke-width="3"/>';
  male(g, s);
}

function bauePaneele(ctx) {
  const g = teil(ctx, 'paneele');
  let s = '';
  [[0, 596], [1004, 1600]].forEach(([a, b]) => {
    s += `<rect x="${a}" y="526" width="${b - a}" height="266" fill="#2f1236"/>`;
    s += `<rect x="${a}" y="700" width="${b - a}" height="92" fill="#47202e"/><path d="M${a} 700 H${b}" stroke="#c89a46" stroke-width="5"/>`;
    for (let x = a + 12; x < b - 40; x += 98) {
      const w = Math.min(82, b - x - 10);
      s += `<rect x="${x}" y="556" width="${w}" height="124" rx="${w / 2.6}" fill="#3d1845" stroke="#8a6326" stroke-width="2.5"/>` +
        `<path d="M${x + w / 2} 584 l10 26 l-10 26 l-10 -26 Z" fill="#d9a94e" opacity=".3"/>` +
        `<rect x="${x}" y="716" width="${w}" height="62" rx="5" fill="#5a2a38" stroke="#7a4a30" stroke-width="2"/>`;
    }
  });
  [554, 1048].forEach(x => {
    s += `<circle cx="${x}" cy="600" r="82" fill="url(#s9-g-warm)" opacity=".7"/>` +
      `<path d="M${x} 668 q-4 -26 -22 -30 M${x} 668 q4 -26 22 -30" stroke="url(#s9-g-gold)" stroke-width="5" fill="none"/>` +
      `<circle cx="${x}" cy="668" r="9" fill="#e4b556"/>`;
    [-22, 22].forEach(d => {
      s += `<rect x="${x + d - 4}" y="612" width="8" height="28" rx="2" fill="#f4ead0"/>` +
        `<path class="cs-flamme" d="M${x + d} 592 q9 12 0 19 q-9 -7 0 -19 Z" fill="#ffb347"/>`;
    });
  });
  male(g, s);
}

function baueBalustrade(ctx) {
  const g = teil(ctx, 'balustrade');
  let s = '';
  [[0, 598], [1002, 1600]].forEach(([a, b]) => {
    s += `<rect x="${a}" y="498" width="${b - a}" height="28" fill="#4a2050"/>` +
      `<path d="M${a} 498 H${b} M${a} 526 H${b}" stroke="#d9a94e" stroke-width="3.5"/>`;
    for (let x = a + 26; x < b; x += 52) s += `<circle cx="${x}" cy="512" r="6" fill="#d9a94e" opacity=".75"/>`;
    for (let x = a + 18; x < b - 8; x += 31) {
      s += `<path d="M${x - 5} 498 C${x - 14} 480 ${x - 2} 466 ${x - 3} 452 C${x - 9} 446 ${x - 6} 438 ${x - 5} 430 H${x + 5} C${x + 6} 438 ${x + 9} 446 ${x + 3} 452 C${x + 2} 466 ${x + 14} 480 ${x + 5} 498 Z" fill="#b98ab0" stroke="#4a2448" stroke-width="2"/>`;
    }
    s += `<rect x="${a}" y="418" width="${b - a}" height="14" rx="4" fill="url(#s9-g-gold)"/>`;
    for (let x = a === 0 ? 60 : 1100; x < b - 40; x += 232) {
      s += `<path d="M${x - 14} 526 H${x + 14} Q${x + 12} 552 ${x} 556 Q${x - 4} 540 ${x - 14} 526 Z" fill="url(#s9-g-gold)"/>`;
    }
  });
  // Blumengehänge an den Brüstungen
  [[318, 470], [470, 606], [994, 1130], [1130, 1282]].forEach(([a, b]) => {
    const m = (a + b) / 2;
    s += `<path d="M${a} 428 Q${m} 500 ${b} 428" stroke="#2f6a4a" stroke-width="13" fill="none" stroke-linecap="round"/>`;
    for (let i = 1; i < 8; i++) {
      const t = i / 8, x = a + (b - a) * t, y = 428 + 144 * t * (1 - t);
      s += i % 2
        ? `<circle cx="${x}" cy="${y}" r="9" fill="${i === 4 ? '#f7dc96' : '#e0467a'}"/><circle cx="${x}" cy="${y}" r="3.5" fill="#fff3d0"/>`
        : `<ellipse cx="${x}" cy="${y + 4}" rx="10" ry="5" fill="#4a9a68" transform="rotate(${t < .5 ? 40 : -40} ${x} ${y + 4})"/>`;
    }
    s += `<path d="M${a} 428 l-9 30 l9 -8 l7 12 Z M${b} 428 l-7 30 l8 -8 l9 8 Z" fill="#e4b556"/>`;
  });
  male(g, s);
}

function baueGirlanden(ctx) {
  const g = teil(ctx, 'girlanden');
  const farben = ['#f7dc96', '#ffd1e0', '#bff3dc', '#e8d6ff'];
  let s = '';
  [[[370, 122], [516, 238], [676, 108], 'ALLES GUTE'], [[924, 108], [1082, 238], [1230, 122], 'THADDÄUS']].forEach(([a, b, c, text]) => {
    const pkt = t => [(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * b[0] + t * t * c[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * b[1] + t * t * c[1]];
    // dahinter eine Tannengirlande
    s += `<path d="M${a[0]} ${a[1] - 20} Q${b[0]} ${b[1] - 74} ${c[0]} ${c[1] - 20}" stroke="#245840" stroke-width="15" stroke-linecap="round" stroke-dasharray="3 6" fill="none"/>`;
    s += `<path d="M${a[0]} ${a[1]} Q${b[0]} ${b[1]} ${c[0]} ${c[1]}" stroke="#e4b556" stroke-width="3" fill="none"/>`;
    const n = text.length;
    [...text].forEach((z, i) => {
      if (z === ' ') return;
      const t = (i + .5) / n, [x, y] = pkt(t), [x2, y2] = pkt(t + .02);
      const w = Math.atan2(y2 - y, x2 - x) * 180 / Math.PI;
      s += `<g transform="translate(${x} ${y}) rotate(${w * .8})"><path d="M-14.5 0 H14.5 L13.5 30 L0 48 L-13.5 30 Z" fill="${farben[i % 4]}" stroke="#8a6326" stroke-width="2"/><circle cx="0" cy="1" r="3" fill="#8a6326"/><text class="s9-wimpel" y="28" text-anchor="middle">${z}</text></g>`;
    });
  });
  [[370, 122], [676, 108], [924, 108], [1230, 122]].forEach(([x, y]) => {
    s += `<path d="M${x} ${y} l-18 -14 v26 Z M${x} ${y} l18 -14 v26 Z M${x} ${y} l-12 34 l12 -9 l12 9 Z" fill="#c9366f" stroke="#ffb4cc" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="7" fill="#e4b556"/>`;
  });
  male(g, s);
}

function baueBallons(ctx) {
  const g = teil(ctx, 'ballons');
  const liste = [
    [606, 296, '#e0467a', 0], [638, 262, '#f2c14e', -1.4], [628, 334, '#8a6adf', -2.6],
    [994, 296, '#46c8a0', -.8], [962, 262, '#e0467a', -3], [974, 334, '#f2c14e', -2]
  ];
  male(g, liste.map(([x, y, f, d], i) => {
    const anker = i < 3 ? 614 : 986;
    return `<g class="s9-ballon" style="animation-delay:${d}s" data-aktion="ballon" data-label="Ballon zerplatzen lassen">
      <path d="M${x} ${y + 33} Q${x + (anker - x) * .2 - 10} ${y + 80} ${anker} 416" stroke="#e9e0f4" stroke-width="1.3" fill="none" opacity=".65"/>
      <ellipse cx="${x}" cy="${y}" rx="23" ry="29" fill="${f}" stroke="rgba(255,240,212,.5)" stroke-width="2"/>
      <path d="M${x - 6} ${y + 34} L${x} ${y + 27} L${x + 6} ${y + 34} Z" fill="${f}"/>
      <ellipse cx="${x - 8}" cy="${y - 11}" rx="5" ry="9" fill="#fff" opacity=".55" transform="rotate(28 ${x - 8} ${y - 11})"/></g>`;
  }).join(''));
}

function baueSterne(ctx) {
  let s = '';
  for (let i = 0; i < 42; i++) {
    const x = zufall(662, 938), y = zufall(214, 560);
    s += `<circle class="s9-stern" cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${zufall(1, 2.8).toFixed(1)}" fill="#fff6d0" style="animation-delay:-${zufall(0, 2.6).toFixed(2)}s"/>`;
  }
  male(teil(ctx, 'sterne'), s);
}

function baueLuester(ctx) {
  const g = teil(ctx, 'luester-pendel');
  let s = '<circle cx="800" cy="168" r="235" fill="url(#s9-g-warm)" opacity=".65"/>';
  for (let y = 4; y < 80; y += 17) s += `<ellipse cx="800" cy="${y}" rx="${y % 34 === 4 ? 7 : 3}" ry="12" fill="none" stroke="#d9a94e" stroke-width="4"/>`;
  const arme_ = [[-118, 172], [118, 172], [-62, 128], [62, 128], [-60, 200], [60, 200]];
  arme_.forEach(([d, y]) => {
    s += `<path d="M800 ${y < 150 ? 150 : 186} C${800 + d * .3} ${y + 58} ${800 + d * 1.08} ${y + 48} ${800 + d} ${y}" stroke="url(#s9-g-gold)" stroke-width="7" fill="none" stroke-linecap="round"/>`;
  });
  s += '<path d="M788 82 H812 L816 104 Q838 124 818 142 Q808 160 812 180 Q836 192 812 204 L800 222 L788 204 Q764 192 788 180 Q792 160 782 142 Q762 124 784 104 Z" fill="url(#s9-g-gold)" stroke="#6a4614" stroke-width="2"/>';
  arme_.forEach(([d, y], i) => {
    const x = 800 + d;
    s += `<path d="M${x - 15} ${y} Q${x} ${y + 15} ${x + 15} ${y} Z" fill="url(#s9-g-gold)"/>` +
      `<rect x="${x - 4.5}" y="${y - 30}" width="9" height="30" rx="2" fill="#f8efd8"/>` +
      `<path class="cs-flamme" style="animation-delay:-${(i * .13).toFixed(2)}s" d="M${x} ${y - 55} q11 14 0 23 q-11 -9 0 -23 Z" fill="#ffc04a"/>` +
      `<path d="M${x} ${y + 9} v8 l6 10 l-6 14 l-6 -14 l6 -10" stroke="#dff1ff" stroke-width="1.5" fill="#bfe4ff" fill-opacity=".75"/>`;
  });
  [[682, 172, 740, 200], [740, 200, 800, 230], [800, 230, 860, 200], [860, 200, 918, 172]].forEach(([a, b, c, d]) => {
    const mx = (a + c) / 2, my = Math.max(b, d) + 22;
    for (let i = 1; i < 6; i++) {
      const t = i / 6;
      s += `<circle cx="${(1 - t) ** 2 * a + 2 * (1 - t) * t * mx + t * t * c}" cy="${(1 - t) ** 2 * b + 2 * (1 - t) * t * my + t * t * d}" r="3.2" fill="#dff1ff"/>`;
    }
  });
  s += '<path d="M800 224 v10 l8 12 l-8 18 l-8 -18 l8 -12" stroke="#dff1ff" stroke-width="1.5" fill="#bfe4ff" fill-opacity=".8"/>';
  [[726, 160], [884, 214], [800, 252]].forEach(([x, y], i) => {
    s += `<path class="s9-glitzer" style="animation-delay:-${i * .7}s" d="M${x} ${y - 11} L${x + 2.5} ${y - 2.5} L${x + 11} ${y} L${x + 2.5} ${y + 2.5} L${x} ${y + 11} L${x - 2.5} ${y + 2.5} L${x - 11} ${y} L${x - 2.5} ${y - 2.5} Z" fill="#fff"/>`;
  });
  male(g, s);
}

/* ================= Torte mit 110 Kerzen ================= */
function stockwerk(cx, top, rx, ry, h, farbe, decke, guss) {
  let s = `<path d="M${cx - rx} ${top} V${top + h} A${rx} ${ry} 0 0 0 ${cx + rx} ${top + h} V${top} Z" fill="${farbe}" stroke="rgba(60,20,40,.35)" stroke-width="2.5"/>`;
  // Schattierung
  s += `<path d="M${cx + rx * .55} ${top + ry * .8} V${top + h + ry * .8} Q${cx + rx * .92} ${top + h + ry * .45} ${cx + rx} ${top + h} V${top} Z" fill="#3a0a30" opacity=".16"/>`;
  s += `<path d="M${cx - rx * .82} ${top + ry} V${top + h + ry * .4}" stroke="#fff" stroke-width="7" opacity=".22" stroke-linecap="round" fill="none"/>`;
  s += `<ellipse cx="${cx}" cy="${top}" rx="${rx}" ry="${ry}" fill="${decke}"/>`;
  const n = Math.round(rx / 11);
  let d = `M${cx - rx} ${top}`;
  for (let i = 0; i < n; i++) {
    const w1 = Math.PI * i / n, w2 = Math.PI * (i + 1) / n;
    const x1 = cx - rx * Math.cos(w1), x2 = cx - rx * Math.cos(w2), y1 = top + ry * Math.sin(w1), y2 = top + ry * Math.sin(w2);
    const tief = [15, 34, 20, 42, 12][i % 5] * Math.min(1, h / 80);
    d += ` C${x1 + (x2 - x1) * .12} ${y1 + tief} ${x2 - (x2 - x1) * .12} ${y2 + tief} ${x2} ${y2}`;
  }
  s += `<path d="${d} A${rx} ${ry} 0 0 0 ${cx - rx} ${top} Z" fill="${guss}"/>`;
  for (let i = 0; i <= n + 3; i++) {
    const w = Math.PI * i / (n + 3);
    s += `<circle cx="${cx - rx * Math.cos(w)}" cy="${top + h + ry * Math.sin(w)}" r="6.5" fill="${guss}" stroke="rgba(60,20,40,.2)" stroke-width="1.5"/>`;
  }
  return s;
}

function kerzenreihe(cx, top, rx, ry, n, versatz) {
  let s = '';
  const liste = [];
  for (let i = 0; i < n; i++) {
    const w = -.1 * Math.PI + 1.2 * Math.PI * (i + .5) / n;
    const x = cx + Math.cos(w) * (rx - 7);
    const y = top + Math.sin(w) * (ry - 4) + (i % 2 ? -3 : 3);
    liste.push({ x, y, h: i % 2 ? 27 : 17, f: FARBEN_KERZEN[i % 5] });
  }
  liste.sort((a, b) => a.y - b.y).forEach(k => {
    const x = +k.x.toFixed(1), y = +k.y.toFixed(1);
    s += `<g class="s9-kerze" data-x="${x}" data-y="${(y - k.h - 10 + versatz).toFixed(0)}"><path d="M${x} ${y} v-${k.h}" stroke="${k.f}" stroke-width="5" stroke-linecap="round"/>` +
      `<path class="s9-docht" d="M${x} ${y - k.h - 1} v-4"/>` +
      `<path class="s9-flamme" style="animation-delay:-${Math.random().toFixed(2)}s" d="M${x} ${y - k.h - 19} q7.5 9.5 0 15 q-7.5 -5.5 0 -15 Z" fill="#ffb92e" stroke="#ff7a2a" stroke-width="1"/></g>`;
  });
  return s;
}

function schaedel(x, y) {
  return `<g transform="translate(${x} ${y})"><path d="M-12 2 C-16 -18 16 -18 12 2 L7 4 V11 H-7 V4 Z" fill="#fbf4e6" stroke="#8a5a6a" stroke-width="1.5"/><circle cx="-5" cy="-3" r="3.6" fill="#3a1030"/><circle cx="5" cy="-3" r="3.6" fill="#3a1030"/><path d="M0 1 l-2 4 h4 Z M-3 7 v4 M2 7 v4" stroke="#3a1030" stroke-width="1.2" fill="#3a1030"/></g>`;
}

function baueTorte(ctx) {
  // untere zwei Stockwerke
  let s = stockwerk(800, 708, 150, 22, 92, '#c33d6c', '#e5779b', '#fff1d8');
  s += [680, 728, 872, 920].map((x, i) => `<circle cx="${x}" cy="${i === 0 || i === 3 ? 768 : 776}" r="8" fill="#8a0f30"/><path d="M${x} ${(i === 0 || i === 3 ? 768 : 776) - 7} q4 -9 12 -11" stroke="#4a8a4a" stroke-width="2.5" fill="none"/>`).join('');
  s += schaedel(764, 778) + schaedel(836, 778);
  s += '<path d="M776 760 q10 -12 18 -2 q2 -8 6 -8 q4 0 6 8 q8 -10 18 2 q-10 -2 -13 6 q-6 -5 -11 3 q-5 -8 -11 -3 q-3 -8 -13 -6 Z" fill="#2a0d22"/>';
  s += stockwerk(800, 624, 115, 17, 84, '#f4e0bc', '#fff3da', '#7a1f56');
  s += '<g stroke="#7a1f56" stroke-width="1.5" fill="none" opacity=".75"><path d="M692 702 L752 668 M692 702 L742 704 M692 702 L716 658 M714 689 q8 6 8 14 M728 681 q14 10 14 23"/></g>';
  s += [740, 770, 800, 830, 860].map(x => `<path d="M${x} 678 l7 11 l-7 11 l-7 -11 Z" fill="#e4b556" stroke="#8a6326" stroke-width="1.5"/>`).join('');
  s += '<g id="s9-krater" class="s9-weg"><ellipse cx="800" cy="624" rx="106" ry="14" fill="#4a1424"/><ellipse cx="800" cy="626" rx="88" ry="9" fill="#2a0814"/></g>';
  s += kerzenreihe(800, 708, 150, 22, 40, 0);
  male(teil(ctx, 'torte-unten'), s);

  // Deckel: obere zwei Stockwerke, relativ zu (800, 624)
  let d = stockwerk(0, -78, 84, 13, 78, '#693a8e', '#8d5cb2', '#fff1d8');
  d += [-52, -26, 0, 26, 52].map((x, i) => `<path d="M${x} ${-32 + (i % 2) * 8} l3 7 l8 1 l-6 5 l2 8 l-7 -4 l-7 4 l2 -8 l-6 -5 l8 -1 Z" fill="#f7dc96"/>`).join('');
  d += stockwerk(0, -142, 55, 10, 64, '#7fd0b2', '#b4ecd4', '#ffd36a');
  d += [-30, -10, 10, 30].map(x => `<circle cx="${x}" cy="-94" r="4.5" fill="#fff" stroke="#3a8a6a" stroke-width="1.5"/>`).join('');
  d += '<path d="M-22 -140 V-176 M22 -140 V-176" stroke="#c89a46" stroke-width="4"/>';
  d += '<text class="s9-topper" x="0" y="-170" text-anchor="middle">110</text>';
  d += [[-66, -206], [64, -224], [58, -170]].map(([x, y], i) => `<path class="s9-glitzer" style="animation-delay:-${i * .8}s" d="M${x} ${y - 13} L${x + 3} ${y - 3} L${x + 13} ${y} L${x + 3} ${y + 3} L${x} ${y + 13} L${x - 3} ${y + 3} L${x - 13} ${y} L${x - 3} ${y - 3} Z" fill="#fff6c8"/>`).join('');
  // data-x/-y der Kerzen in Bühnenkoordinaten, Zeichnung relativ
  const hoch = (top, rx, ry, n) => kerzenreihe(0, top, rx, ry, n, 624).replace(/data-x="([-\d.]+)"/g, (_, x) => `data-x="${(+x + 800).toFixed(1)}"`);
  d += hoch(-142, 55, 10, 14);
  d += hoch(-78, 84, 13, 24);
  male(teil(ctx, 'deckel'), d);

  male(teil(ctx, 'torte-rand'), kerzenreihe(800, 624, 115, 17, 32, 0));
  const scherbe = (d, f) => `<path d="${d}" fill="${f}" stroke="#7a3a4a" stroke-width="2.5" stroke-linejoin="round"/>`;
  male(teil(ctx, 'scherben'),
    scherbe('M683 636 L658 548 L678 566 L690 534 L704 576 L718 566 L714 632 Z', '#f4e0bc') + scherbe('M664 562 L678 566 L690 546 L700 576 L714 572 L713 590 L672 594 Z', '#c33d6c') +
    scherbe('M917 636 L944 552 L924 568 L912 530 L898 578 L884 562 L888 632 Z', '#f4e0bc') + scherbe('M938 568 L924 570 L912 544 L900 580 L888 574 L889 594 L930 592 Z', '#693a8e') +
    '<path d="M658 548 q14 -16 24 12 q8 -34 22 14 M944 552 q-14 -18 -24 12 q-8 -34 -22 16" fill="none" stroke="#fff3da" stroke-width="11" stroke-linecap="round"/>');

  // gezackter Tortenrand nach dem Ausbruch
  let b = 'M685 624';
  for (let i = 1; i <= 15; i++) {
    const w = Math.PI * i / 16, x = 800 - 115 * Math.cos(w), y = 624 + 17 * Math.sin(w);
    b += ` L${x.toFixed(0)} ${(y - (i % 2 ? 22 + (i * 7) % 15 : 2)).toFixed(0)}`;
  }
  b += ' L915 624 C915 650 864 654 800 654 C736 654 685 650 685 624 Z';
  male(teil(ctx, 'bruch'), `<path d="${b}" fill="#fff3da" stroke="#d9b07a" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="700" cy="606" r="7" fill="#c33d6c"/><circle cx="906" cy="602" r="9" fill="#693a8e"/><circle cx="752" cy="648" r="6" fill="#7fd0b2"/><circle cx="872" cy="646" r="7" fill="#c33d6c"/>`);

  ctx.z.kerzen = ctx.$$('.s9-kerze').sort((a, c) => (+a.dataset.x + Math.sin(+a.dataset.y * 7) * 26) - (+c.dataset.x + Math.sin(+c.dataset.y * 7) * 26));
}

function zaehle(ctx) {
  const rest = ctx.z.kerzen.length - ctx.z.aus;
  teil(ctx, 'zaehler').textContent = ctx.z.aus ? (rest ? `noch ${rest}` : 'alle aus!') : `${rest} Kerzen`;
  teil(ctx, 'kerzenschein').style.opacity = (.8 * rest / ctx.z.kerzen.length).toFixed(2);
}

function anzuenden(ctx) {
  ctx.z.kerzen.forEach(k => k.classList.remove('aus'));
  ctx.z.aus = 0;
  zaehle(ctx);
}

/* ================= Sahne ================= */
function klecks(x, y, r, farbe = '#fff4e0') {
  const n = 12, p = [];
  for (let i = 0; i < n; i++) {
    const w = i / n * Math.PI * 2, f = (i % 2 ? .58 : 1) * zufall(.82, 1.2);
    p.push([x + Math.cos(w) * r * f, y + Math.sin(w) * r * f * .86]);
  }
  const m = (a, b) => `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`;
  let d = 'M' + m(p[n - 1], p[0]);
  for (let i = 0; i < n; i++) d += ` Q${p[i][0].toFixed(1)} ${p[i][1].toFixed(1)} ${m(p[i], p[(i + 1) % n])}`;
  return `<g class="s9-klecks"><path d="${d} Z" fill="${farbe}" stroke="#e2c394" stroke-width="2"/><circle cx="${x + r * 1.35}" cy="${y - r * .6}" r="${r * .17}" fill="${farbe}"/><circle cx="${x - r * 1.2}" cy="${y + r * .75}" r="${r * .22}" fill="${farbe}"/><ellipse cx="${x - r * .2}" cy="${y - r * .3}" rx="${r * .22}" ry="${r * .13}" fill="#fff"/></g>`;
}

function sahneRegen(ctx) {
  const g = teil(ctx, 'kleckse');
  male(g, klecks(676, 286, 22) + klecks(930, 236, 14, '#ffd0dc') + klecks(520, 482, 21) + klecks(1096, 506, 18, '#ffd0dc') +
    klecks(326, 598, 17) + klecks(702, 952, 25) + klecks(916, 972, 17, '#ffd0dc') + klecks(988, 640, 13));
  [['lucy', 22, -398, 25], ['graf', -34, -390, 20], ['emil', 34, -384, 19], ['clara', -40, -396, 15], ['adrian', 34, -396, 19], ['adrian', 19, -304, 7]].forEach(([wer, x, y, r]) => {
    const k = ctx.el(wer).querySelector('.fig-kopf');
    if (k) male(k, klecks(x, y, r));
  });
}

/* ================= Zustände & Grundbewegungen ================= */
function claraEnttarnen(ctx) {
  ctx.kostuem('clara', '');
  ctx.el('clara').setAttribute('aria-label', 'Clara');
}

function fechtarm(ctx, wer, arm, richtung) {
  const seite = wer === 'clara' ? 'r' : 'l';
  const h = ctx.el(wer).querySelector(`.fig-arm--${seite} .fig-halt`);
  if (!h) return;
  ctx.arm(wer, seite, arm);
  h.classList.add('s9-degen');
  h.style.transform = `translate(${seite === 'l' ? -68 : 68}px, -164px) rotate(${richtung - (seite === 'l' ? arm : -arm)}deg)`;
}

function degen(ctx, wer, an) {
  const seite = wer === 'clara' ? 'r' : 'l';
  const h = ctx.el(wer).querySelector(`.fig-arm--${seite} .fig-halt`);
  if (!h) return;
  h.innerHTML = an ? DEGEN : '';
  if (!an) { h.style.transform = ''; h.classList.remove('s9-degen'); }
}

/** Fliegender Degen (eigenes Requisit) von A nach B */
function flugDegen(ctx, nr, von, nach, ms) {
  const g = teil(ctx, nr);
  if (!g.firstChild) male(g, DEGEN);
  zeigen(g, true);
  ctx.bewege(g, von, 0);
  g.getBoundingClientRect();
  return ctx.bewege(g, nach, ms, 'cubic-bezier(.3,.2,.6,1)');
}

function tanzen(ctx, wer, an) {
  wer.forEach((w, i) => {
    const f = ctx.el(w);
    f.classList.toggle('tanzt', an);
    f.classList.toggle('s9-versetzt', an && i % 2 === 1);
  });
}

const TAENZER = ['mia', 'clara', 'graf', 'adrian', 'wilson', 'iset', 'jacques', 'emil', ...GAESTE];

/* ================= 1 · Die Anklage ================= */
async function anklage(ctx) {
  const z = ctx.z;
  if (z.laeuft || z.stufe !== 'fest') return;
  z.laeuft = true;
  knoepfe(ctx, []);
  ctx.hush();
  ctx.status('Lucy stellt sich auf den Tisch …');
  ctx.ton('klingel');
  await ctx.bewege('lucy', { x: 1056, y: 838 }, 520, SCHWUNG);
  ctx.licht('spot', 1056, 640, 450);
  arme(ctx, 'lucy', 105, 135);
  ctx.mood('lucy', 'traurig');
  await sprich(ctx, 'lucy', 'Hört mir zu, ich habe etwas Furchtbares herausgefunden!', { ms: 2300 });
  ctx.mood('lucy', 'schlau');
  await sprich(ctx, 'lucy', 'Es gibt keinerlei Beweise, dass diese „Enkelin“ zur Familie gehört!', { ms: 2800 });
  ctx.licht('normal');
  stimmung(ctx, ['graf'], 'sorge');
  await sprich(ctx, 'graf', 'Mein armes, altes, gutmütiges Herz …', { ms: 1900 });

  // Mia springt hervor
  ctx.status('Mia springt aus ihrem Versteck!');
  const mia = umziehen(ctx, 'mia', 'vordergrund');
  ctx.ton('plopp');
  ctx.mood('mia', 'wut');
  arme(ctx, 'mia', 30, 105);
  ctx.bewege(mia, { x: 440, y: 872 }, 260, 'ease-out').then(() => ctx.bewege(mia, { x: 438, y: 944 }, 240, 'ease-in'));
  await sprich(ctx, 'mia', 'Sie lügt!', { art: 'rufen', ms: 1500 });

  ctx.mood('lucy', 'boese');
  ctx.arm('lucy', 'l', 92);
  ctx.say('lucy', 'Sieh an, da ist sie: die Enkeltrickbetrügerin!', { art: 'rufen', ms: 2500 });
  await ctx.wait(700);
  // Verkleidung fällt
  ctx.fx.rauch(536, 700, { n: 22, farbe: '#f0e4ff', r: 72 });
  ctx.fx.funken(536, 660, { n: 24 });
  ctx.ton('whoosh');
  claraEnttarnen(ctx);
  ctx.mood('clara', 'schreck');
  stimmung(ctx, GAESTE, 'staunen');
  stimmung(ctx, ['emil', 'jacques'], 'schreck');
  ctx.fx.wort(800, 330, 'RAUN!', { groesse: 62, farbe: '#e8d6ff' });
  ctx.status('Claras Verkleidung ist dahin. Ein Raunen geht durch die Menge.');
  await ctx.wait(1900);
  ctx.mood('clara', 'wut');
  await sprich(ctx, 'clara', 'Das ist gelogen!', { ms: 1500 });
  await sprich(ctx, 'lucy', 'Beweise es.', { ms: 1300 });
  ctx.arm('clara', 'r', 80);
  ctx.say('clara', 'Wir haben Zeugen. Wilson!', { art: 'rufen', ms: 1700 });
  await ctx.geh('wilson', { x: 786, y: 940 }, 1300);
  ctx.mood('wilson', 'sorge');
  await sprich(ctx, 'wilson', 'Naja, also ich …', { ms: 1400 });

  // Lucy zeigt den Hasen
  zeigen(teil(ctx, 'hase'), true);
  ctx.bewege('kuschel', { x: 916, y: 640, s: .54, rot: -8 }, 0);
  ctx.ton('plopp');
  arme(ctx, 'lucy', 82, 135);
  ctx.halt('lucy', 'r', '');
  ctx.mood('lucy', 'schlau');
  await sprich(ctx, 'lucy', 'Denk an den Hasen …', { art: 'fluestern', ms: 1800 });
  ctx.mood('wilson', 'schreck');
  ctx.el('wilson').classList.add('zittert');
  await sprich(ctx, 'wilson', 'Also so genau weiß ich jetzt auch nicht …', { ms: 2100 });
  ctx.el('wilson').classList.remove('zittert');
  ctx.ton('gong');
  ctx.mood('graf', 'wut');
  ctx.arm('graf', 'l', 110);
  await sprich(ctx, 'graf', 'Genug! Das löst man bei uns im Hause Falkenstein, wie es Brauch ist: mit einem Duell!', { art: 'rufen', ms: 3600 });
  ctx.arm('graf', 'l', 20);

  z.stufe = 'bereit-duell';
  z.laeuft = false;
  knoepfe(ctx, ['duell']);
  ctx.status('Ein Duell! Reiche den beiden die Degen.');
}

/* ================= 2 · Das Duell ================= */
const GARDE = { clara: [74, 60], lucy: [74, -60] };
function garde(ctx) {
  const v = ctx.z.vorteil;
  fechtarm(ctx, 'clara', ...GARDE.clara);
  fechtarm(ctx, 'lucy', ...GARDE.lucy);
  ctx.bewege('clara', { x: 562 + v, y: 940, s: .96, rot: 0 }, 240, 'ease-out');
  ctx.bewege('lucy', { x: 1040 + v, y: 940, s: .96, rot: 0 }, 240, 'ease-out');
}

async function aufstellung(ctx) {
  const z = ctx.z;
  if (z.laeuft || z.stufe !== 'bereit-duell') return;
  z.laeuft = true;
  z.stufe = 'duell';
  z.vorteil = 0;
  z.punkte = 0;
  knoepfe(ctx, []);
  ctx.hush();
  ctx.status('Alle machen Platz.');
  zeigen(teil(ctx, 'hase'), false);
  ctx.bewege(teil(ctx, 'tisch'), { x: 620 }, 700, 'ease-in').then(() => zeigen(teil(ctx, 'tisch'), false));
  ctx.geh('lucy', { x: 1040, y: 940, s: .96 }, 700);
  ctx.geh('clara', { x: 562, y: 940, s: .96 }, 700);
  ctx.geh('graf', { x: 1194, y: 884, s: .82 }, 900);
  ctx.geh('wilson', { x: 1760, y: 900 }, 1500);
  ctx.geh('mia', { x: 410, y: 948 }, 600);
  ctx.mood('graf', 'neutral');
  zeigen(teil(ctx, 'duelschatten'), true);
  await ctx.wait(950);
  ctx.halt('lucy', 'r', '');
  arme(ctx, 'lucy', 30, 138);
  arme(ctx, 'clara', 138, 30);
  ctx.ton('whoosh');
  flugDegen(ctx, 'flug', { x: 320, y: 300, s: 1, rot: -300 }, { x: 702, y: 690, rot: 60 }, 620);
  await flugDegen(ctx, 'flug2', { x: 1290, y: 300, s: 1, rot: 300 }, { x: 900, y: 690, rot: -60 }, 620);
  zeigen(teil(ctx, 'flug'), false);
  zeigen(teil(ctx, 'flug2'), false);
  degen(ctx, 'clara', true);
  degen(ctx, 'lucy', true);
  garde(ctx);
  ctx.ton('degen');
  ctx.fx.funken(800, 650, { n: 20, farbe: '#fff' });
  ctx.mood('clara', 'neutral');
  ctx.mood('lucy', 'boese');
  ctx.mood('mia', 'sorge');
  await sprich(ctx, 'mia', 'Denk an das Buch! Denk an D’Artagnan!', { ms: 2300 });
  await sprich(ctx, 'lucy', 'Dann kann ich dich ja doch noch ins Jenseits befördern.', { art: 'fluestern', ms: 2500 });
  ctx.mood('clara', 'wut');
  await sprich(ctx, 'clara', 'Versuch’s doch!', { ms: 1300 });
  ctx.ton('fanfare');
  ctx.fx.wort(800, 400, 'EN GARDE!', { ms: 1200 });
  ctx.status('Drücke im richtigen Moment: wenn der weiße Ring im goldenen Feld ist und grün wird.');
  await ctx.wait(1400);
  await gefecht(ctx);
}

function runde(ctx, art, nr) {
  const z = ctx.z;
  return new Promise(fertig => {
    const takt = teil(ctx, 'takt'), ring = teil(ctx, 'ring'), zone = teil(ctx, 'zone');
    const dauer = [2.3, 2, 1.85, 1.7, 1.6][nr];
    let t = 0, r = 150, aus = null;
    teil(ctx, 'ruf').textContent = art === 'parade' ? 'PARIEREN!' : 'AUSFALL!';
    zeigen(takt, true);
    knoepfe(ctx, ['parade', 'ausfall'], art);
    ctx.status(art === 'parade' ? `Gang ${nr + 1} von 5: Lucy holt aus – „Parieren!“` : `Gang ${nr + 1} von 5: Lucy ist ungedeckt – „Ausfallschritt!“`);
    const v = z.vorteil;
    if (art === 'parade') {
      fechtarm(ctx, 'lucy', 120, -28);
      ctx.bewege('lucy', { x: 1070 + v, rot: 4 }, 500);
    } else {
      fechtarm(ctx, 'lucy', 34, -150);
      ctx.bewege('lucy', { x: 1048 + v, rot: -3 }, 500);
    }
    const ende = (treffer, grund) => {
      if (!aus) return;
      aus(); aus = null; z.druecke = null;
      fertig({ treffer, grund });
    };
    aus = ctx.loop(dt => {
      t += dt;
      r = Math.max(14, 150 - 136 * t / dauer);
      const gut = r <= 78 && r >= 34;
      ring.setAttribute('r', r.toFixed(1));
      ring.setAttribute('stroke', gut ? '#6dffb0' : '#fff');
      ring.setAttribute('stroke-width', gut ? 14 : 8);
      zone.setAttribute('opacity', gut ? .72 : .38);
      if (t >= dauer) ende(false, 'Zu spät!');
    });
    z.druecke = wahl => {
      if (t < .22) return;
      const gewaehlt = wahl === 'takt' ? art : wahl;
      if (gewaehlt !== art) return ende(false, 'Falsche Finte!');
      if (r > 78) return ende(false, 'Zu früh!');
      if (r < 34) return ende(false, 'Zu spät!');
      ende(true, '');
    };
  });
}

async function gefecht(ctx) {
  const z = ctx.z;
  const gaenge = ['parade', 'ausfall', 'parade', 'parade', 'ausfall'];
  const punkte = teil(ctx, 'punkte');
  punkte.innerHTML = gaenge.map((_, i) => `<path d="M${(i - 2) * 38} -14 l13 14 l-13 14 l-13 -14 Z" fill="#2a1430" stroke="#f7dc96" stroke-width="3"/>`).join('');
  for (let i = 0; i < gaenge.length; i++) {
    const art = gaenge[i];
    const { treffer, grund } = await runde(ctx, art, i);
    punkte.children[i].setAttribute('fill', treffer ? '#6dffb0' : '#e0467a');
    knoepfe(ctx, ['parade', 'ausfall'], 'keiner');
    const v = z.vorteil;
    if (art === 'parade') {
      fechtarm(ctx, 'lucy', 86, -76);
      ctx.bewege('lucy', { x: 962 + v, rot: -7 }, 140, 'ease-in');
      if (treffer) {
        fechtarm(ctx, 'clara', 92, 34);
        await ctx.wait(140);
        ctx.ton('degen'); ctx.later(130, () => ctx.ton('degen'));
        ctx.fx.funken(792 + v, 640, { n: 34 });
        ctx.fx.beben(7, 260);
        ctx.fx.wort(610 + v, 500, 'KLIRR!', { groesse: 52, ms: 800 });
      } else {
        await ctx.wait(140);
        ctx.ton('whoosh');
        ctx.bewege('clara', { x: 504 + v, rot: -10 }, 200, SCHWUNG);
        ctx.mood('clara', 'schreck');
        ctx.fx.wort(560 + v, 500, 'HUCH!', { groesse: 52, farbe: '#ffb4cc', ms: 800 });
      }
    } else {
      fechtarm(ctx, 'clara', 92, 86);
      ctx.bewege('clara', { x: 648 + v, y: 946, rot: 8 }, 150, 'ease-in');
      await ctx.wait(140);
      if (treffer) {
        fechtarm(ctx, 'lucy', 120, -10);
        ctx.bewege('lucy', { x: 1104 + v, rot: 10 }, 220, SCHWUNG);
        ctx.mood('lucy', 'schreck');
        ctx.ton('degen'); ctx.later(120, () => ctx.ton('schnapp'));
        ctx.fx.funken(886 + v, 646, { n: 34 });
        ctx.fx.beben(7, 260);
        ctx.fx.wort(960 + v, 490, 'TOUCHÉ!', { groesse: 52, farbe: '#9df0c8', ms: 800 });
      } else {
        fechtarm(ctx, 'lucy', 88, -26);
        ctx.ton('degen');
        ctx.fx.funken(870 + v, 640, { n: 12, farbe: '#ffb4cc' });
        ctx.fx.wort(960 + v, 490, 'PAH!', { groesse: 52, farbe: '#ffb4cc', ms: 800 });
      }
    }
    if (treffer) { z.punkte++; z.vorteil += 14; ctx.mood('mia', 'froh'); arme(ctx, 'mia', 150, 150); }
    else { z.vorteil -= 14; ctx.mood('mia', 'schreck'); arme(ctx, 'mia', 40, 40); }
    ctx.status(treffer ? 'Getroffen! Clara fechtet wie ein Musketier.' : `${grund} Lucy drängt Clara zurück.`);
    await ctx.wait(650);
    ctx.mood('clara', 'wut');
    ctx.mood('lucy', 'boese');
    garde(ctx);
    await ctx.wait(450);
  }
  await niederlage(ctx);
}

async function niederlage(ctx) {
  const z = ctx.z;
  zeigen(teil(ctx, 'takt'), false);
  knoepfe(ctx, []);
  ctx.status('Lucy greift zu unfeinen Mitteln …');
  ctx.mood('lucy', 'schlau');
  await sprich(ctx, 'lucy', z.punkte >= 3 ? 'Schau mal, da drüben: Captain Kuschel!' : 'Müde, meine Liebe?', { ms: 1700 });
  ctx.mood('clara', 'staunen');
  await ctx.wait(250);
  const v = z.vorteil;
  fechtarm(ctx, 'lucy', 120, -50);
  ctx.bewege('mia', { x: 384 }, 600);
  ctx.bewege('lucy', { x: 950 + v, rot: -6 }, 160, 'ease-in');
  await ctx.wait(160);
  ctx.ton('degen'); ctx.ton('ko');
  ctx.fx.funken(780 + v, 640, { n: 44 });
  ctx.fx.blitz('#ffd0d0');
  ctx.fx.beben(14, 400);
  degen(ctx, 'clara', false);
  flugDegen(ctx, 'flug', { x: 700 + v, y: 690, s: .96, rot: 60 }, { x: 690, y: 968, rot: 990 }, 900);
  ctx.mood('clara', 'schreck');
  arme(ctx, 'clara', 62, 112);
  ctx.bewege('clara', { x: 590, y: 952, rot: -15 }, 500, SCHWUNG);
  await ctx.wait(600);
  ctx.ton('klick');
  ctx.bewege('lucy', { x: 906, y: 940, rot: -3 }, 600);
  fechtarm(ctx, 'lucy', 70, -96);
  ctx.licht('rot');
  ctx.mood('mia', 'traurig'); arme(ctx, 'mia', 20, 20);
  [0, 700, 1400].forEach(ms => ctx.later(ms, () => ctx.ton('herz')));
  await sprich(ctx, 'lucy', 'Du warst gar nicht schlecht, das muss ich dir lassen.', { ms: 2700 });
  ctx.mood('graf', 'traurig');
  await sprich(ctx, 'graf', 'Ich hatte gehofft, dass sie meine Enkelin ist. Scheinbar habe ich mich geirrt.', { ms: 3400 });

  // Die Torte meldet sich
  ctx.licht('spot', 790, 560, 540);
  teil(ctx, 'deckel').classList.add('s9-rumpeln');
  ctx.ton('knarren');
  ctx.say(teil(ctx, 'deckel'), '… mmpf! … mampf …', { wer: 'Die Torte', art: 'denken', ms: 2600 });
  z.stufe = 'wackelt';
  z.laeuft = false;
  knoepfe(ctx, ['platzen']);
  ctx.status('Moment mal. Hat sich da gerade die Torte bewegt?');
}

/* ================= 3 · Haltet ein! ================= */
function tortenBruch(ctx) {
  zeigen(teil(ctx, 'krater'), true);
  zeigen(teil(ctx, 'bruch'), true);
  zeigen(teil(ctx, 'scherben'), true);
  zeigen(teil(ctx, 'duelschatten'), false);
  teil(ctx, 'deckel').classList.remove('s9-rumpeln', 's9-beben');
}

function gaffen(ctx) {
  stimmung(ctx, [...GAESTE, 'graf', 'emil'], 'staunen');
  ctx.mood('lucy', 'schreck');
  ctx.mood('clara', 'staunen');
  ctx.mood('mia', 'froh');
  ctx.mood('jacques', 'schreck');
  arme(ctx, 'jacques', 140, 140);
}

async function platzen(ctx) {
  const z = ctx.z;
  if (z.laeuft || z.stufe !== 'wackelt') return;
  z.laeuft = true;
  knoepfe(ctx, []);
  ctx.hush();
  ctx.status('Trommelwirbel …');
  const deckel = teil(ctx, 'deckel');
  deckel.classList.remove('s9-rumpeln');
  deckel.classList.add('s9-beben');
  ctx.ton('trommel');
  ctx.fx.beben(5, 1100);
  await ctx.wait(1200);
  tortenBruch(ctx);
  ctx.licht('normal');
  ctx.fx.blitz('#fff4da');
  ctx.ton('boom');
  ctx.fx.beben(26, 800);
  ctx.bewege(deckel, { x: 280, y: -240, rot: 48 }, 420, 'ease-out')
    .then(() => ctx.bewege(deckel, { x: 900, y: -520, rot: 210 }, 700, 'ease-in'))
    .then(() => zeigen(deckel, false));
  ctx.fx.konfetti(800, 520, { n: 190, dauer: 4200 });
  ctx.fx.konfetti(800, 560, { n: 70, farben: ['#fff4e0', '#ffd0dc', '#c33d6c'] });
  ctx.fx.rauch(800, 580, { n: 26, farbe: '#fff1da', r: 90 });
  ctx.fx.funken(800, 520, { n: 50, kraft: 760 });
  ctx.fx.wort(800, 270, 'SPLATSCH!', { ms: 1400 });
  ctx.bewege('adrian', { y: 700 }, 620, SCHWUNG);
  degen(ctx, 'lucy', false);
  arme(ctx, 'lucy', 70, 70);
  ctx.bewege('lucy', { x: 1036, rot: 5 }, 300, SCHWUNG);
  ctx.bewege('clara', { x: 548, y: 942, rot: 0 }, 700);
  arme(ctx, 'clara', 20, 40);
  gaffen(ctx);
  sahneRegen(ctx);
  ctx.later(500, () => ctx.ton('applaus'));
  await ctx.wait(700);
  await sprich(ctx, 'adrian', 'Haltet ein!', { art: 'rufen', ms: 1900 });
  await sprich(ctx, 'jacques', 'Meine Torte!', { art: 'rufen', ms: 1800 });
  arme(ctx, 'jacques', 40, 40);
  ctx.status('(Alle starren. Unangenehme Stille.)');
  stimmung(ctx, [...GAESTE, 'graf', 'emil', 'clara'], 'neutral');
  ctx.later(700, () => ctx.ton('tropfen'));
  await ctx.wait(1700);
  ctx.mood('jacques', 'wut');
  await sprich(ctx, 'jacques', 'Was? Wisst ihr, wie viel Arbeit das war?', { ms: 2300 });
  ctx.mood('motte', 'schlau');
  await sprich(ctx, 'motte', 'Da ist er also …', { ms: 1500 });
  ctx.mood('viktor', 'froh'); arme(ctx, 'viktor', 150, 150); ctx.ton('zap');
  await sprich(ctx, 'viktor', 'Für die Wissenschaft! Meine Wiederbelebungsmaschine funktioniert!', { art: 'rufen', ms: 2700 });
  arme(ctx, 'adrian', 40, 60);
  await sprich(ctx, 'adrian', 'Mein Blutzucker war etwas im Keller. Diese Torte hat wahre Wunder gewirkt.', { ms: 3200 });
  z.stufe = 'heraus';
  z.laeuft = false;
  knoepfe(ctx, ['urkunde']);
  ctx.status('Dr. Düsterwald hat etwas in der Anzugtasche …');
}

/* ================= 4 · Die beglaubigte Abschrift ================= */
function entrolle(ctx, auf, ms) {
  const schnitt = teil(ctx, 'papierschnitt'), unten = teil(ctx, 'rolle-unten');
  return new Promise(fertig => {
    let t = 0;
    const stopp = ctx.loop(dt => {
      t = Math.min(1, t + dt * 1000 / (ctx.ruhig ? 1 : ms));
      const a = auf ? 1 - (1 - t) ** 3 : 1 - t * t;
      const h = 498 * Math.max(0, a);
      schnitt.setAttribute('height', h);
      unten.setAttribute('transform', `translate(0 ${h})`);
      if (t >= 1) { stopp(); fertig(); }
    });
  });
}

async function abschrift(ctx) {
  const z = ctx.z;
  if (z.laeuft || z.stufe !== 'heraus') return;
  z.laeuft = true;
  knoepfe(ctx, []);
  ctx.hush();
  ctx.status('Dr. Düsterwald steigt aus der Torte.');
  ctx.fx.leeren();
  degen(ctx, 'lucy', false);
  const deckel = teil(ctx, 'deckel');
  if (!deckel.classList.contains('s9-weg')) ctx.bewege(deckel, { x: 900, y: -520, rot: 210 }, 600, 'ease-in').then(() => zeigen(deckel, false));
  const adrian = umziehen(ctx, 'adrian', 'vorn');
  ctx.ton('whoosh');
  await ctx.bewege(adrian, { x: 852, y: 640, s: .86 }, 360, 'ease-out');
  await ctx.bewege(adrian, { x: 882, y: 940, s: .93 }, 380, 'ease-in');
  ctx.ton('plopp'); ctx.fx.beben(8, 200);
  ctx.bewege('lucy', { x: 1066, y: 936, rot: 0 }, 400);
  ctx.bewege('clara', { x: 540, y: 940, s: .95 }, 400);
  arme(ctx, 'adrian', 16, 24);
  arme(ctx, 'jacques', 40, 10);
  arme(ctx, 'lucy', 14, 55);
  await sprich(ctx, 'adrian', 'Mein Graf, eure Nichte lügt. Clara ist in der Tat eure Enkelin – so wahr ich hier stehe!', { ms: 3500 });
  ctx.mood('lucy', 'boese');
  const pendel = teil(ctx, 'luester-pendel');
  ctx.later(900, () => pendel.classList.add('s9-wild'));
  await sprich(ctx, 'lucy', 'Ich glaube, der Kronleuchter hat euren Verstand benebelt.', { ms: 2700 });
  pendel.classList.remove('s9-wild');
  ctx.halt('adrian', 'r', 'urkunde');
  ctx.arm('adrian', 'r', 125);
  await sprich(ctx, 'adrian', 'Aber keineswegs. Hier: eine beglaubigte Abschrift!', { ms: 2100 });

  ctx.hush();
  const rolle = teil(ctx, 'rolle');
  zeigen(rolle, true);
  ctx.licht('spot', 800, 440, 430);
  ctx.ton('fanfare');
  ctx.status('Beglaubigte Abschrift: „Clara von Falkenstein ist die leibliche Enkelin des Grafen.“');
  await entrolle(ctx, true, 1300);
  await ctx.wait(500);
  zeigen(teil(ctx, 'siegel'), true);
  ctx.ton('ko');
  ctx.fx.beben(10, 300);
  ctx.fx.funken(910, 600, { n: 30, farbe: '#ff8a8a' });
  await pause(ctx, 3200);
  await entrolle(ctx, false, 600);
  zeigen(rolle, false);
  ctx.licht('normal');

  ctx.halt('adrian', 'r', '');
  ctx.arm('adrian', 'r', 20);
  ctx.halt('graf', 'r', '');
  ctx.halt('graf', 'l', 'urkunde');
  ctx.mood('graf', 'staunen');
  ctx.mood('jacques', 'traurig');
  ctx.bewege('jacques', { x: 786 }, 900);
  await ctx.geh('graf', { x: 692, y: 940, s: .95 }, 1500);
  ctx.mood('clara', 'froh');
  await sprich(ctx, 'graf', 'Tatsächlich! Kind, du glaubst nicht, wie froh ich bin, dass du in mein Leben getreten bist.', { ms: 3500 });

  // Umarmung
  ctx.halt('graf', 'l', '');
  const grafG = ctx.el('graf');
  grafG.parentNode.insertBefore(ctx.el('clara'), grafG.nextSibling);
  ctx.el('clara').getBoundingClientRect();
  ctx.bewege('graf', { x: 686, rot: -3 }, 500);
  ctx.bewege('clara', { x: 538, rot: 3 }, 500);
  ctx.bewege('mia', { x: 398 }, 500);
  arme(ctx, 'graf', 76, 20);
  arme(ctx, 'clara', 24, 72);
  stimmung(ctx, ['graf', 'clara'], 'lieb');
  ctx.mood('mia', 'froh'); arme(ctx, 'mia', 150, 150);
  stimmung(ctx, [...GAESTE, 'adrian', 'emil'], 'froh');
  ctx.licht('gold');
  ctx.ton('spieluhr');
  ctx.fx.steigen(614, 506, { n: 16, farbe: '#ff7aa8', r: 12, breite: 90, zeichen: '♥', dauer: 2800 });
  ctx.status('Großvater und Enkelin.');
  await pause(ctx, 2600);
  ctx.licht('normal');

  ctx.bewege('graf', { x: 696, rot: 0 }, 400);
  ctx.bewege('clara', { x: 538, rot: 0 }, 400);
  arme(ctx, 'clara', 12, 12);
  ctx.mood('clara', 'froh');
  arme(ctx, 'mia', 20, 20);
  ctx.mood('graf', 'wut');
  arme(ctx, 'graf', 12, 102);
  ctx.mood('lucy', 'sorge');
  await sprich(ctx, 'graf', 'Und zu dir, Lucy: Ich bin wirklich enttäuscht von dir!', { ms: 2600 });
  await sprich(ctx, 'lucy', 'Aber Onkelchen …', { ms: 1500 });
  await sprich(ctx, 'graf', 'Schweig! Das wird Konsequenzen haben!', { art: 'rufen', ms: 2100 });
  arme(ctx, 'graf', 12, 25);
  ctx.mood('graf', 'neutral');
  ctx.mood('wilson', 'neutral');
  ctx.geh('wilson', { x: 1184, y: 934, s: .93 }, 1200);
  ctx.mood('clara', 'schlau');
  await sprich(ctx, 'clara', 'Großvater, im Keller habe ich einen ganz fantastischen „Beautyraum“ für sie entdeckt. Oder, Wilson?', { ms: 3900 });
  z.stufe = 'urteil';
  z.laeuft = false;
  knoepfe(ctx, ['keller']);
  ctx.status('Das Urteil steht fest.');
}

/* ================= 5 · Der Beautyraum ================= */
function tuer(ctx, auf, ms) {
  const t = teil(ctx, 'tuer');
  t.style.transformOrigin = '345px 680px';
  t.style.transition = ctx.ruhig ? 'none' : `transform ${ms}ms cubic-bezier(.5,0,.3,1)`;
  t.style.transform = auf ? 'scaleX(.13)' : 'none';
  return ctx.wait(ms);
}

function schranktueren(ctx, auf) {
  [['l', 1118], ['r', 1262]].forEach(([s, x]) => {
    const t = teil(ctx, 'schranktuer-' + s);
    t.style.transformOrigin = `${x}px 677px`;
    t.style.transition = ctx.ruhig ? 'none' : 'transform .45s cubic-bezier(.3,1.5,.5,1)';
    t.style.transform = auf ? 'scaleX(.16)' : 'none';
  });
}

async function keller(ctx) {
  const z = ctx.z;
  if (z.laeuft || z.stufe !== 'urteil') return;
  z.laeuft = true;
  knoepfe(ctx, []);
  ctx.hush();
  ctx.status('Der Kerker fährt auf. Alle machen die Tür frei.');
  ctx.geh('mia', { x: 548, y: 952 }, 900);
  ctx.geh('clara', { x: 646 }, 900);
  ctx.geh('graf', { x: 782 }, 900);
  ctx.geh('adrian', { x: 912 }, 900);
  ctx.bewege('jacques', { x: 600 }, 900);
  ctx.mood('wilson', 'staunen');
  await sprich(ctx, 'wilson', 'Nein, … ach so. DIESER „Beautyraum“.', { ms: 2200 });
  ctx.mood('wilson', 'schlau');
  ctx.ton('knarren'); ctx.later(500, () => ctx.ton('quietsch'));
  zeigen(teil(ctx, 'beautyschild'), true);
  zeigen(teil(ctx, 'kellerspinne'), true);
  tuer(ctx, true, 1200);
  ctx.licht('gruen');
  await ctx.wait(1300);
  ctx.licht('normal');
  ctx.mood('lucy', 'schreck');
  arme(ctx, 'lucy', 120, 120);
  await sprich(ctx, 'lucy', 'Bitte nicht! Das ist gar kein richtiger Beautyraum!', { ms: 2400 });
  await sprich(ctx, 'wilson', 'Ihr müsst halt eure hohen Standards herunterschrauben.', { ms: 2500 });
  ctx.arm('graf', 'r', 105);
  await sprich(ctx, 'graf', 'Genug! Winston, sperrt Lucy in den Raum.', { art: 'rufen', ms: 2200 });
  ctx.arm('graf', 'r', 25);
  ctx.mood('wilson', 'traurig');
  await sprich(ctx, 'wilson', 'Ich heiße Wilson …', { ms: 1700 });

  umziehen(ctx, 'lucy', 'vorn');
  umziehen(ctx, 'wilson', 'vorn');
  await ctx.geh('wilson', { x: 1150, y: 962 }, 400);
  ctx.el('lucy').classList.add('zittert');
  ctx.geh('wilson', { x: 610, y: 968 }, 1600);
  await ctx.geh('lucy', { x: 490, y: 962 }, 1500);
  ctx.geh('wilson', { x: 524, y: 872, s: .84 }, 600);
  await ctx.geh('lucy', { x: 420, y: 846, s: .8 }, 600);
  ctx.el('lucy').classList.remove('zittert');
  const lucy = umziehen(ctx, 'lucy', 'keller-innen');
  ctx.say(teil(ctx, 'tuerschild'), 'Onkelcheeeen …!', { wer: 'Lucy', art: 'rufen', ms: 1300 });
  await ctx.bewege(lucy, { x: 400, y: 804, s: .56 }, 800);
  await tuer(ctx, false, 450);
  zeigen(lucy, false);
  zeigen(teil(ctx, 'gesicht'), true);
  ctx.ton('boom');
  ctx.fx.beben(12, 350);
  ctx.fx.rauch(410, 792, { n: 12, farbe: '#b9aecc', r: 60 });
  await ctx.wait(600);
  await sprich(ctx, 'lucygitter', 'Hier sind SPINNEN!', { art: 'rufen', ms: 1900 });
  ctx.geh('wilson', { x: 1072, y: 936, s: .93 }, 1500);
  ctx.mood('wilson', 'froh');
  ctx.mood('graf', 'froh');
  await sprich(ctx, 'graf', 'Hach schön – dann gibt es ja heute nicht nur meinen Geburtstag zu feiern!', { ms: 3000 });

  // Iset stolpert aus dem Schrank
  const schrank = teil(ctx, 'schrank');
  schrank.classList.add('cs-zittern');
  ctx.ton('knarren');
  ctx.say(schrank, 'Hmpf … mhmhm …!', { wer: 'Aus dem Schrank', art: 'denken', ms: 1300 });
  await ctx.wait(1400);
  schrank.classList.remove('cs-zittern');
  schranktueren(ctx, true);
  ctx.ton('plopp');
  await ctx.wait(350);
  const iset = umziehen(ctx, 'iset', 'vorn');
  ctx.mood('iset', 'schreck');
  arme(ctx, 'iset', 110, 140);
  await ctx.bewege(iset, { x: 1170, y: 926, s: .93, rot: -22 }, 360, 'ease-in');
  ctx.ton('ko'); ctx.fx.rauch(1170, 920, { n: 10, r: 50 });
  await ctx.bewege(iset, { y: 936, rot: 0 }, 420, SCHWUNG);
  stimmung(ctx, [...GAESTE, 'clara', 'graf', 'adrian', 'wilson'], 'staunen');
  ctx.mood('iset', 'boese');
  arme(ctx, 'iset', 55, 55);
  await sprich(ctx, 'iset', 'Was glotzt mich dieses Fußvolk so an? Ich habe 3000 Jahre auf die nächste Feier gewartet. Auf geht’s!', { art: 'rufen', ms: 4200 });
  z.stufe = 'bereit-tanz';
  z.laeuft = false;
  knoepfe(ctx, ['tanz']);
  ctx.status('Lucy ist verstaut, Iset ist da. Jetzt wird gefeiert!');
}

/* ================= 6 · Die Party ================= */
function aufstellenZurParty(ctx, ms) {
  // Das Geburtstagskind gehört wieder vor Clara
  const claraG = ctx.el('clara');
  claraG.parentNode.insertBefore(ctx.el('graf'), claraG.nextSibling);
  // Die Torte in der Mitte bleibt frei – sie ist jetzt die Hauptperson
  const platz = { mia: [396, 980, .88], clara: [492, 938, .93], graf: [622, 954, .93], adrian: [962, 950, .9], wilson: [1076, 924, .9], iset: [1188, 952, .86], jacques: [586, 826, .76], emil: [1020, 830, .8] };
  for (const w in platz) {
    const [x, y, s] = platz[w];
    ctx.bewege(w, { x, y, s, rot: 0 }, ms);
  }
}

function feiern(ctx) {
  const svg = ctx.svg;
  svg.classList.add('s9-party');
  ctx.z.pendel = false;
  tanzen(ctx, TAENZER, true);
  stimmung(ctx, TAENZER, 'froh');
  ctx.mood('iset', 'lieb');
  ctx.mood('lucygitter', 'wut');
  const schwingen = () => {
    ctx.z.pendel = !ctx.z.pendel;
    ['mia', 'clara', 'graf', 'adrian', 'wilson', 'iset', 'heideltraut', 'viktor', 'motte', 'felia', 'fiona', 'emil', 'jacques'].forEach((w, i) => {
      if (w === 'graf' && ctx.z.pustet) return;
      const hoch = (i % 2 === 0) === ctx.z.pendel;
      arme(ctx, w, hoch ? 148 : 34, hoch ? 34 : 148);
    });
  };
  schwingen();
  ctx.z.takte = [
    ctx.every(700, schwingen),
    ctx.every(480, () => ctx.fx.steigen(zufall(360, 1240), zufall(480, 640), { n: 1, farbe: ctx.zufall(['#f7dc96', '#9df0c8', '#ffb4cc']), r: 15, breite: 10, zeichen: ctx.zufall(['♪', '♫']), dauer: 2000 })),
    ctx.every(2900, () => { ctx.ton('spieluhr'); ctx.fx.konfetti(zufall(420, 1180), 90, { n: 46 }); })
  ];
}

function einfrieren(ctx) {
  (ctx.z.takte || []).forEach(clearInterval);
  ctx.z.takte = [];
  ctx.svg.classList.remove('s9-party');
  tanzen(ctx, TAENZER, false);
}

async function tanz(ctx) {
  const z = ctx.z;
  if (z.laeuft || z.stufe !== 'bereit-tanz') return;
  z.laeuft = true;
  knoepfe(ctx, []);
  ctx.hush();
  ctx.status('Einspieler „Geburtstagsfeier“!');
  ctx.ton('fanfare');
  aufstellenZurParty(ctx, 900);
  zeigen(teil(ctx, 'flug'), false);
  ctx.halt('emil', 'r', '');
  ctx.halt('jacques', 'l', '');
  ctx.halt('graf', 'l', '');
  ctx.halt('graf', 'r', '');
  feiern(ctx);
  ctx.fx.konfetti(560, 300, { n: 90 });
  ctx.fx.konfetti(1040, 300, { n: 90 });
  ctx.later(300, () => ctx.ton('applaus'));
  await ctx.wait(900);
  // Jacques rettet seine Torte
  tortenRettung(ctx, 800);
  await sprich(ctx, 'jacques', 'Mit genug Sahne ist jede Torte zu retten!', { ms: 2200 });
  z.stufe = 'party';
  z.laeuft = false;
  knoepfe(ctx, ['pusten', 'konfetti']);
  ctx.status('Alle tanzen! Halte „auspusten“ gedrückt und lösche alle 110 Kerzen.');
  ctx.say('graf', 'Und jetzt: die Kerzen!', { ms: 2000 });
}

function tortenRettung(ctx, ms) {
  const deckel = teil(ctx, 'deckel');
  deckel.classList.remove('s9-rumpeln', 's9-beben');
  ctx.bewege(deckel, { x: 0, y: -560, rot: -30 }, 0);
  zeigen(deckel, true);
  ctx.bewege(deckel, { x: 0, y: 0, rot: 0 }, ms, SCHWUNG).then(() => {
    zeigen(teil(ctx, 'krater'), false);
    zeigen(teil(ctx, 'bruch'), false);
    zeigen(teil(ctx, 'scherben'), false);
    anzuenden(ctx);
    ctx.ton('plopp');
    ctx.fx.funken(800, 470, { n: 30 });
    ctx.fx.rauch(800, 626, { n: 14, farbe: '#fff1da', r: 80 });
  });
}

/* ================= 7 · 110 Kerzen auspusten ================= */
function loesche(ctx) {
  const z = ctx.z;
  const k = z.kerzen[z.aus];
  if (!k) return;
  k.classList.add('aus');
  z.aus++;
  if (z.aus % 3 === 0) {
    const x = +k.dataset.x, y = +k.dataset.y;
    male(teil(ctx, 'kleckse'), `<circle class="s9-qualm" cx="${x}" cy="${y}" r="9" fill="#d8d0e8" style="transform-origin:${x}px ${y}px"/>`);
    const q = teil(ctx, 'kleckse').lastElementChild;
    ctx.later(1900, () => q.remove());
  }
  zaehle(ctx);
}

function pustenStart(ctx) {
  const z = ctx.z;
  if (z.laeuft || z.stufe !== 'party' || z.pustet) return;
  z.pustet = true;
  ctx.hush();
  const graf = ctx.el('graf');
  graf.classList.remove('tanzt');
  ctx.mood('graf', 'staunen');
  arme(ctx, 'graf', 28, 28);
  ctx.bewege('graf', { rot: 9 }, 180);
  zeigen(teil(ctx, 'wind'), true);
  teil(ctx, 'wagen').classList.add('s9-pustet');
  ctx.fx.wort(600, 512, 'PFFFF!', { groesse: 40, farbe: '#dff4ff', ms: 900 });
  ctx.ton('whoosh');
  for (let i = 0; i < 7; i++) loesche(ctx);
  let rest = 0, luft = 0;
  ctx.status('Pffffff … nicht loslassen, die Zahl auf dem Schild zählt mit!');
  z.stoppPusten = ctx.loop(dt => {
    rest += dt;
    luft += dt;
    if (luft > .4) { luft = 0; ctx.ton('whoosh'); }
    while (rest > .034 && z.aus < z.kerzen.length) { rest -= .034; loesche(ctx); }
    if (z.aus >= z.kerzen.length) finale(ctx);
  });
  if (z.aus >= z.kerzen.length) finale(ctx);
}

function pustenEnde(ctx) {
  const z = ctx.z;
  if (!z.pustet) return;
  z.pustet = false;
  if (z.stoppPusten) z.stoppPusten();
  zeigen(teil(ctx, 'wind'), false);
  teil(ctx, 'wagen').classList.remove('s9-pustet');
  ctx.bewege('graf', { rot: 0 }, 250);
  ctx.mood('graf', 'froh');
  if (z.stufe !== 'party') return;
  ctx.el('graf').classList.add('tanzt');
  const rest = z.kerzen.length - z.aus;
  ctx.status(`Noch ${rest} Kerzen. Luft holen und weiter pusten!`);
  if (rest > 40) ctx.say('graf', ctx.zufall(['Puh … mit 105 ging das leichter.', 'Einen Moment, ich bin keine 90 mehr.']), { ms: 1900 });
}

async function finale(ctx) {
  const z = ctx.z;
  if (z.stufe !== 'party') return;
  z.stufe = 'finale';
  z.laeuft = true;
  pustenEnde(ctx);
  // Der gedrückte Knopf verschwindet gleich: vorher loslassen, sonst bliebe er „unten“.
  ctx.$('.regie [data-aktion="pusten"]').dispatchEvent(new Event('pointercancel'));
  einfrieren(ctx);
  ctx.neu();
  leben(ctx);
  zaehle(ctx);
  knoepfe(ctx, []);
  ctx.ton('dampf');
  ctx.licht('dunkel');
  ctx.status('Alle 110 Kerzen sind aus. Alle halten den Atem an …');
  ctx.fx.rauch(800, 500, { n: 12, farbe: '#7d7299', r: 60, dauer: 1800 });
  ctx.fx.steigen(800, 540, { n: 30, farbe: '#fff1a8', r: 7, breite: 130, dauer: 2600 });
  await ctx.wait(1900);

  // Drusilla tritt ins Verfolgerlicht
  zeigen(teil(ctx, 'drusilla-buehne'), true);
  ctx.licht('spot', 800, 730, 310);
  ctx.ton('spieluhr');
  await ctx.bewege('drusilla', { x: 800, y: 962 }, 1300);
  ctx.status('Drusilla tritt im Verfolgerlicht nach vorne.');
  const sagt = async (text, ms, mood, l, r) => {
    ctx.mood('drusilla', mood);
    arme(ctx, 'drusilla', l, r);
    await sprich(ctx, 'drusilla', text, { art: 'geist', ms });
  };
  await sagt('Ach ja, das übliche Familiendrama. Wer kennt es nicht?', 3200, 'schlau', 60, 60);
  await sagt('Alle sind noch – mehr oder weniger – am Leben.', 2900, 'froh', 20, 90);
  await sagt('Und Lucy sitzt ihre Zeit in ihrem eigenen „Beauty“-Kerker ab.', 3200, 'boese', 100, 20);
  await sagt('In Clara fließt eben das Blut einer echten „von Falkenstein“.', 3200, 'lieb', 40, 40);
  await sagt('Und jetzt entschuldigt mich. Es gibt noch einen Geburtstag zu feiern!', 3300, 'froh', 145, 145);
  await ctx.bewege('drusilla', { y: 1330 }, 700, 'ease-in');
  zeigen(teil(ctx, 'drusilla-buehne'), false);
  schlussbild(ctx);
}

function schlussbild(ctx) {
  const z = ctx.z;
  z.stufe = 'ende';
  z.laeuft = false;
  ctx.licht('gold');
  anzuenden(ctx);
  feiern(ctx);
  ctx.ton('fanfare');
  ctx.later(500, () => ctx.ton('applaus'));
  ctx.fx.konfetti(520, 200, { n: 120, dauer: 4000 });
  ctx.fx.konfetti(1080, 200, { n: 120, dauer: 4000 });
  ctx.fx.wort(800, 300, 'ENDE', { groesse: 96, ms: 3200 });
  knoepfe(ctx, ['zugabe', 'konfetti']);
  ctx.status('Ende gut, fast alle lebendig. Zugabe?');
}

function zugabe(ctx) {
  const z = ctx.z;
  if (z.laeuft || z.stufe !== 'ende') return;
  z.stufe = 'party';
  ctx.licht('normal');
  anzuenden(ctx);
  knoepfe(ctx, ['pusten', 'konfetti']);
  ctx.status('Zugabe! Die Kerzen brennen wieder.');
  ctx.say('graf', 'Noch einmal! Man wird nur einmal pro Jahr 110.', { ms: 2600 });
}

/* ================= Entdeckungen ================= */
function entdeckungen(ctx) {
  const z = ctx.z;
  const frei = () => !z.laeuft && z.stufe !== 'duell';
  const bei = (name, fn) => ctx.klick(name, (ev, el) => { if (frei()) fn(el, ev); });
  const sag = (wer, text, opt) => ctx.say(wer, text, Object.assign({ ms: 2200 }, opt));
  const drin = () => ['fest', 'bereit-duell', 'wackelt'].includes(z.stufe);
  const hupf = wer => { const p = ctx.pos(wer); ctx.bewege(wer, { y: p.y - 22 }, 150, 'ease-out').then(() => ctx.bewege(wer, { y: p.y }, 160, 'ease-in')); };

  bei('graf', async () => {
    ctx.mood('graf', 'wut');
    await sag('graf', 'Winston! … Winston! … WINSTON!', { art: 'rufen', ms: 2000 });
    if (!frei()) return;
    ctx.mood('graf', 'froh');
    if (ctx.pos('wilson').x < 1400) sag('wilson', 'Ich heiße Wilson …');
    else sag('emil', 'Ihr meint Wilson. Ich bin nur Emil, euer Butlerpraktikant.', { ms: 2800 });
  });
  bei('emil', () => { ctx.arm('emil', 'r', 100); sag('emil', '„Als Nächstes: Gratulationen der Gäste.“', { ms: 2600 }); });
  bei('heideltraut', async () => {
    hupf('heideltraut'); ctx.mood('heideltraut', 'froh');
    await sag('heideltraut', 'Herzlichen Glückwunsch, Thaddäus!', { ms: 1900 });
    if (!frei()) return;
    await sag('graf', 'Heideltraut, Mensch, schön, dass du es einrichten konntest.', { ms: 2400 });
    if (!frei()) return;
    ctx.mood('heideltraut', 'wut');
    sag('heideltraut', 'Ich wohne hier …');
  });
  bei('viktor', () => { hupf('viktor'); ctx.ton('zap'); ctx.fx.funken(472, 330, { farbe: '#9df0c8' }); sag('viktor', 'Für die Wissenschaft!', { art: 'rufen' }); });
  bei('motte', () => { hupf('motte'); ctx.mood('motte', 'lieb'); sag('motte', 'So viele Kerzen … so viel Licht …', { art: 'denken' }); });
  bei('felia', () => { hupf('felia'); ctx.ton('kichern'); sag('felia', 'Das klingt schrecklich.', { art: 'fluestern' }); });
  bei('fiona', () => { hupf('fiona'); ctx.ton('kichern'); sag('fiona', 'Wie ungeheuerlich!', { art: 'fluestern' }); });
  bei('dienerin', () => { hupf('dienerin'); ctx.ton('kling'); sag('dienerin', 'Ein Häppchen? Alles grün, alles frisch.'); });
  bei('jacques', () => {
    ctx.ton('mhm'); hupf('jacques');
    const kaputt = !teil(ctx, 'bruch').classList.contains('s9-weg');
    sag('jacques', kaputt ? 'Wisst ihr, wie viel Arbeit das war?' : 'Mhm.');
  });
  bei('mia', () => {
    if (z.stufe === 'fest') sag('mia', 'Psst! Ich bin gar nicht da.', { art: 'fluestern' });
    else { hupf('mia'); sag('mia', 'Einer für alle, alle für Clara!'); }
  });
  bei('clara', () => {
    if (z.stufe === 'fest') sag('clara', 'Pst … Lucy darf nichts ahnen.', { art: 'fluestern' });
    else { hupf('clara'); sag('clara', z.stufe === 'bereit-duell' || z.stufe === 'wackelt' ? 'Ich gebe nicht auf.' : 'Von Falkenstein. Daran muss ich mich gewöhnen.'); }
  });
  bei('lucy', () => { ctx.ton('kichern'); sag('lucy', z.stufe === 'fest' ? 'Dann lassen wir die Spiele beginnen.' : 'Muhaha…', { art: 'fluestern' }); });
  bei('wilson', () => sag('wilson', 'Ich heiße Wilson …'));
  bei('adrian', () => { if (drin()) return; hupf('adrian'); sag('adrian', 'Tot? Ich? Nur vorübergehend.'); });
  bei('drusilla', () => sag('drusilla', 'Bei uns in der Familie geht man nie so ganz.', { art: 'geist' }));
  bei('naschen', () => {
    ctx.ton('plopp'); ctx.fx.funken(800, 760, { n: 14, farbe: '#ffd0dc', kraft: 300 });
    sag('jacques', 'Finger weg von der Torte!', { art: 'rufen', ms: 1800 });
  });
  bei('deckel', () => {
    if (z.stufe === 'wackelt') return platzen(ctx);
    ctx.ton('mhm');
    if (z.stufe === 'fest' || z.stufe === 'bereit-duell') sag(teil(ctx, 'deckel'), '… schmatz …', { wer: 'Die Torte', art: 'denken', ms: 1600 });
    else ctx.fx.funken(800, 450, { n: 20 });
  });
  ctx.klick('luester', () => {
    const p = teil(ctx, 'luester-pendel');
    p.classList.remove('s9-wild'); p.getBoundingClientRect(); p.classList.add('s9-wild');
    ctx.ton('kling'); ctx.later(180, () => ctx.ton('kling'));
    ctx.later(2700, () => p.classList.remove('s9-wild'));
    if (!frei()) return;
    if (drin()) sag(teil(ctx, 'deckel'), 'Mmpf?!', { wer: 'Die Torte', art: 'denken', ms: 1500 });
    else { ctx.mood('adrian', 'schreck'); sag('adrian', 'Nicht schon wieder der Kronleuchter!', { art: 'rufen' }); }
  });
  bei('kerker', () => {
    if (!teil(ctx, 'gesicht').classList.contains('s9-weg')) { ctx.ton('knarren'); sag('lucygitter', ctx.zufall(['Onkelchen … hier gibt es nicht mal einen Spiegel!', 'Hier sind SPINNEN!', 'Bringt mir wenigstens Gurkenscheiben!']), { ms: 2600 }); return; }
    ctx.ton('quietsch');
    sag(teil(ctx, 'tuerschild'), 'Zutritt nur für Spinnen, Mäuse und Verurteilte.', { wer: 'Schild an der Tür', ms: 2400 });
  });
  bei('schrank', el => {
    if (ctx.el('iset').closest('#s9-schrank-innen')) {
      el.classList.add('cs-zittern'); ctx.later(700, () => el.classList.remove('cs-zittern'));
      ctx.ton('knarren');
      sag(el, 'Hmpf … mhmhm …', { wer: 'Aus dem Schrank', art: 'denken' });
    } else sag(el, 'Leer. Bis auf ein paar Mullbinden.', { wer: 'Der Schrank' });
  });
  bei('portrait', () => sag('portrait1', 'Zu meiner Zeit reichte eine einzige Kerze.', { art: 'geist', ms: 2600 }));
  bei('portrait2', () => sag('portrait2', 'Hundertzehn! Ein junger Hüpfer.', { art: 'geist', ms: 2600 }));
  bei('ritter', el => { ctx.ton('schnapp'); el.classList.add('cs-zittern'); ctx.later(500, () => el.classList.remove('cs-zittern')); sag(el, 'Klonk. Der Hut bleibt auf.', { wer: 'Ritter Rost' }); });
  bei('uhr', el => { ctx.ton('gong'); sag(el, 'Schuhu! Höchste Zeit für Torte.', { wer: 'Eule' }); });
  ctx.klick('mond', () => { ctx.ton('spieluhr'); ctx.fx.funken(888, 338, { n: 20, farbe: '#fff7d0', kraft: 340 }); });
  ctx.klick('spinne', () => { ctx.ton('tropfen'); if (frei()) sag(ctx.$('.s9-spinne'), 'Mich hat keiner eingeladen.', { wer: 'Spinne', art: 'fluestern' }); });
  ctx.klick('maus', (ev, el) => {
    ctx.ton('quietsch');
    ctx.bewege(el, { x: 110 }, 380, 'ease-in').then(() => ctx.later(900, () => ctx.bewege(el, { x: 0 }, 900)));
  });
  ctx.klick('geschenk', () => {
    const d = teil(ctx, 'geschenkdeckel');
    ctx.ton('plopp');
    ctx.bewege(d, { y: -56, x: -8 }, 220, 'ease-out').then(() => ctx.later(600, () => ctx.bewege(d, { y: 0, x: 0 }, 300, SCHWUNG)));
    ctx.fx.konfetti(382, 812, { n: 36, dauer: 1800 });
    ctx.fx.steigen(382, 800, { n: 3, farbe: '#9df0c8', r: 18, breite: 30, zeichen: '✦', dauer: 1600 });
  });
  ctx.klick('glas', () => { ctx.ton('kling'); ctx.fx.funken(1060, 808, { n: 16, farbe: '#dff4ff', kraft: 320 }); if (frei()) sag('graf', 'Auf die Familie – auch die Verblichenen!'); });
  ctx.klick('kandelaber', () => { ctx.ton('klick'); ctx.fx.funken(1280, 790, { n: 22, farbe: '#ffb347', kraft: 340 }); });
  ctx.klick('ballon', (ev, el) => {
    if (el.classList.contains('s9-geplatzt')) return;
    const b = el.querySelector('ellipse');
    el.classList.add('s9-geplatzt');
    ctx.ton('schnapp');
    ctx.fx.konfetti(+b.getAttribute('cx'), +b.getAttribute('cy'), { n: 28, dauer: 1700 });
    ctx.later(7000, () => el.classList.remove('s9-geplatzt'));
  });
}

/* ================= Eigenleben ================= */
function leben(ctx) {
  ctx.every(11000, () => {
    const m = teil(ctx, 'maus');
    ctx.bewege(m, { x: 46 }, 500).then(() => ctx.later(1400, () => ctx.bewege(m, { x: 0 }, 700)));
  });
  ctx.every(12000, () => {
    if (ctx.z.laeuft || ctx.z.stufe === 'duell' || !ctx.el('iset').closest('#s9-schrank-innen')) return;
    const schrank = teil(ctx, 'schrank');
    schrank.classList.add('cs-zittern');
    ctx.later(600, () => schrank.classList.remove('cs-zittern'));
  });
  ctx.every(4200, () => {
    const g = ctx.zufall(['viktor', 'felia', 'fiona', 'motte']);
    if (ctx.z.stufe !== 'fest' || ctx.z.laeuft) return;
    const p = ctx.pos(g);
    ctx.bewege(g, { y: p.y - 9 }, 220).then(() => ctx.bewege(g, { y: p.y }, 220));
  });
}

CS.station('s9', {
  init(ctx) {
    ctx.z = { stufe: 'fest', laeuft: false, aus: 0, vorteil: 0, punkte: 0, takte: [] };
    baueBoden(ctx);
    bauePaneele(ctx);
    baueSterne(ctx);
    baueBalustrade(ctx);
    baueGirlanden(ctx);
    baueBallons(ctx);
    baueLuester(ctx);
    baueTorte(ctx);
    zaehle(ctx);

    ctx.klick('anklage', () => anklage(ctx));
    ctx.klick('duell', () => aufstellung(ctx));
    ['parade', 'ausfall', 'takt'].forEach(a => ctx.klick(a, () => ctx.z.druecke && ctx.z.druecke(a)));
    ctx.klick('platzen', () => platzen(ctx));
    ctx.klick('urkunde', () => abschrift(ctx));
    ctx.klick('keller', () => keller(ctx));
    ctx.klick('tanz', () => tanz(ctx));
    ctx.halten('pusten', { start: () => pustenStart(ctx), ende: () => pustenEnde(ctx) });
    ctx.klick('konfetti', () => {
      ctx.ton('applaus');
      ctx.fx.konfetti(zufall(430, 700), 180, { n: 80 });
      ctx.fx.konfetti(zufall(900, 1170), 180, { n: 80 });
    });
    ctx.klick('zugabe', () => zugabe(ctx));
    entdeckungen(ctx);
    ctx.svg.addEventListener('click', () => {
      const weiter = ctx.z.weiter;
      if (!weiter || !ctx.z.laeuft) return;
      ctx.z.weiter = null;
      ctx.hush();
      weiter();
    });

    leben(ctx);
    ctx.status('Das Fest läuft. Lucy hat etwas zu verkünden …');
  },

  enter(ctx) {
    if (ctx.z.stufe !== 'fest' || ctx.z.begruesst) return;
    ctx.z.begruesst = true;
    ctx.later(1100, () => {
      if (ctx.z.stufe === 'fest' && !ctx.z.laeuft) ctx.say('graf', 'Wer noch zweifelt, der möge sich alleine mal die Torte ansehen!', { ms: 3800 });
    });
  },

  leave(ctx) {
    if (ctx.z.pustet) pustenEnde(ctx);
  },

  /* Sofort zum Höhepunkt: Dr. Düsterwald bricht aus der Torte. */
  demo(ctx) {
    ctx.vonVorn();
    ctx.neu();
    leben(ctx);
    const z = ctx.z;
    z.stufe = 'heraus';
    zeigen(teil(ctx, 'tisch'), false);
    claraEnttarnen(ctx);
    ctx.bewege('clara', { x: 566, y: 944, s: .96, rot: -7 }, 0);
    arme(ctx, 'clara', 64, 108);
    umziehen(ctx, 'mia', 'vordergrund');
    ctx.bewege('mia', { x: 402, y: 950 }, 0);
    arme(ctx, 'mia', 150, 150);
    ctx.bewege('lucy', { x: 1038, y: 940, s: .96, rot: 5 }, 0);
    ctx.halt('lucy', 'r', '');
    arme(ctx, 'lucy', 40, 125);
    degen(ctx, 'lucy', true);
    fechtarm(ctx, 'lucy', 40, -142);
    ctx.bewege('graf', { x: 1194, y: 886, s: .82 }, 0);
    arme(ctx, 'graf', 96, 25);
    flugDegen(ctx, 'flug', { x: 640, y: 964, s: .96, rot: 990 }, { rot: 990 }, 0);
    tortenBruch(ctx);
    const deckel = teil(ctx, 'deckel');
    ctx.bewege(deckel, { x: 270, y: -150, rot: 40, s: .8 }, 0);
    gaffen(ctx);
    sahneRegen(ctx);
    ctx.bewege('adrian', { y: 700 }, 0);
    ctx.fx.konfetti(800, 470, { n: 200, dauer: 4600 });
    ctx.fx.konfetti(800, 520, { n: 70, farben: ['#fff4e0', '#ffd0dc', '#c33d6c'], dauer: 3600 });
    ctx.later(1100, () => ctx.fx.funken(800, 520, { n: 46, kraft: 620 }));
    ctx.fx.wort(1100, 236, 'SPLATSCH!', { ms: 6000, groesse: 62 });
    ctx.say('jacques', 'Meine Torte!', { art: 'rufen', bleibt: true });
    ctx.say('adrian', 'Haltet ein!', { art: 'rufen', bleibt: true });
    knoepfe(ctx, ['urkunde']);
    ctx.status('„Haltet ein!“ – Dr. Düsterwald bricht aus der Torte.');
  }
});
