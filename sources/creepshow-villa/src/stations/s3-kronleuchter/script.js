/* Station III – Die Eingangshalle: „Ein Unfall unter Kristall“ */
const NS = 'http://www.w3.org/2000/svg';
const HEIM = { x: 800, y: 120, r: 0, s: 1, sy: 1 };   // Aufhängung des Leuchters
const LAGE = { x: 756, y: 658, r: -7, s: 1, sy: 0.86 }; // nach dem Sturz
const BEISEITE = { x: 392, y: 626, r: -17, s: 0.68, sy: 0.92 };
const TAKT = 60 / 104;
const WILSON = { x: 1134, y: 916, s: 0.9 };
const LUCY = { x: 972, y: 922, s: 0.9 };

const rnd = (a, b) => a + Math.random() * (b - a);
const misch = (a, b, t) => a + (b - a) * t;
const klemme = (v, a, b) => Math.max(a, Math.min(b, v));
const sanft = a => (a < 0.5 ? 2 * a * a : 1 - Math.pow(-2 * a + 2, 2) / 2);
const jetzt = () => performance.now() / 1000;
const f1 = v => Math.round(v * 10) / 10;

/* =================================================================
   Kulisse: Stuck, Vertäfelung, Geländer, Boden, Treppe
   ================================================================= */
function kulisse(ctx) {
  let h = '';
  for (let x = 4; x < 1600; x += 22) h += `<rect x="${x}" y="88" width="11" height="9"/>`;
  ctx.$('.s3-zahnfries').innerHTML = h;

  ctx.$('.s3-vertaefelung').innerHTML = [[12, 104], [128, 92], [468, 80], [1052, 80], [1378, 96], [1490, 98]].map(([x, w]) =>
    `<rect x="${x}" y="596" width="${w}" height="214" rx="4" fill="#23101a" stroke="#8a5a34" stroke-width="3"/>
     <rect x="${x + 11}" y="607" width="${w - 22}" height="192" rx="3" fill="#401e2c" stroke="#d9a94e" stroke-opacity=".45" stroke-width="2"/>
     <path d="M${x + w / 2} 668 l16 35 l-16 35 l-16 -35 Z" fill="none" stroke="#d9a94e" stroke-opacity=".5" stroke-width="2"/>
     <circle cx="${x + w / 2}" cy="703" r="5" fill="#d9a94e" opacity=".6"/>`).join('');

  const docke = x => `<path d="M${x - 5} 505 h10 c0 6 -4 8 -4 13 c0 7 9 9 9 17 c0 7 -5 9 -5 13 h-10 c0 -4 -5 -6 -5 -13 c0 -8 9 -10 9 -17 c0 -5 -4 -7 -4 -13 Z" fill="#cdb8d8" stroke="#4a3060" stroke-width="1.5"/>`;
  let g = '';
  [[0, 640], [960, 1600]].forEach(([a, b]) => {
    for (let x = a + 18; x < b - 6; x += 31) g += docke(x);
    g += `<rect x="${a}" y="494" width="${b - a}" height="12" rx="4" fill="url(#s3-goldq)"/>`;
  });
  [640, 960].forEach(x => {
    g += `<rect x="${x - 11}" y="486" width="22" height="64" rx="3" fill="#8a749c" stroke="#d9a94e" stroke-width="2"/><circle cx="${x}" cy="478" r="11" fill="url(#s3-gold)"/>`;
  });
  ctx.$('.s3-gelaender').innerHTML = g;

  /* Schachbrettboden in Fluchtpunkt-Perspektive */
  const reihen = [832, 848, 868, 893, 924, 963, 1012];
  const px = (c, y) => f1(800 + c * 64 * (y - 560) / 272);
  let b = '';
  for (let r = 0; r < reihen.length - 1; r++) {
    const a = reihen[r], u = reihen[r + 1];
    for (let c = -14; c < 14; c++) {
      if (px(c + 1, u) < 0 && px(c + 1, a) < 0) continue;
      if (px(c, u) > 1600 && px(c, a) > 1600) continue;
      b += `<path d="M${px(c, a)} ${a}L${px(c + 1, a)} ${a}L${px(c + 1, u)} ${u}L${px(c, u)} ${u}Z" fill="${(r + c) & 1 ? '#4a2748' : '#d6c4b6'}"/>`;
    }
  }
  ctx.$('.s3-boden').innerHTML = b;

  /* Große Treppe */
  const N = 9, oben = 556, hoehe = 280, sh = hoehe / N;
  const xl = t => 668 - 112 * t, halb = t => 62 + 50 * t;
  let t = `<path d="M692 834 L908 834 L978 1000 L622 1000 Z" fill="url(#s3-laeufer)"/>
    <path d="M704 834 L645 1000 M896 834 L955 1000" stroke="#f1cd74" stroke-width="5" fill="none"/>
    <path d="M714 834 L664 1000 M886 834 L936 1000" stroke="#f1cd74" stroke-width="2" fill="none" opacity=".7"/>`;
  for (let i = 0; i < N; i++) {
    const ti = (i + 1) / N, y = oben + i * sh, l = f1(xl(ti)), r = f1(1600 - xl(ti)), w = f1(halb(ti));
    t += `<path d="M${l} ${f1(y + 11)}H${r}V${f1(y + sh + 0.6)}H${l}Z" fill="#7b6288"/>
      <path d="M${l + 5} ${f1(y)}H${r - 5}L${r} ${f1(y + 11)}H${l}Z" fill="#dccde2"/>
      <path d="M${l} ${f1(y + 11.5)}H${r}" stroke="#fff" stroke-opacity=".6" stroke-width="2"/>
      <path d="M${800 - w + 3} ${f1(y)}H${800 + w - 3}L${800 + w} ${f1(y + 11)}H${800 - w}Z" fill="#cc2a46"/>
      <path d="M${800 - w} ${f1(y + 11)}H${800 + w}V${f1(y + sh + 0.6)}H${800 - w}Z" fill="#86132e"/>
      <path d="M${800 - w + 7} ${f1(y)}V${f1(y + sh)}M${800 + w - 7} ${f1(y)}V${f1(y + sh)}" stroke="#f1cd74" stroke-width="3"/>
      <path d="M${800 - w - 9} ${f1(y + sh - 2)}H${800 + w + 9}" stroke="url(#s3-gold)" stroke-width="3.5" stroke-linecap="round"/>`;
  }
  [1, -1].forEach(s => {
    const X = x => f1(800 - s * (800 - x));
    for (let k = 0; k < N; k++) {
      const q = (k + 0.5) / N, x = X(xl(q) - 6);
      t += `<path d="M${x} ${f1(484 + q * 276)}V${f1(oben + q * hoehe + 8)}" stroke="#4a3060" stroke-width="9"/><path d="M${x} ${f1(484 + q * 276)}V${f1(oben + q * hoehe + 8)}" stroke="#d9c6e2" stroke-width="5"/><circle cx="${x}" cy="${f1(520 + q * 278)}" r="6" fill="#d9c6e2"/>`;
    }
    t += `<path d="M${X(660)} 482 Q${X(596)} 606 ${X(548)} 758" fill="none" stroke="#5a3414" stroke-width="17" stroke-linecap="round"/>
      <path d="M${X(660)} 479 Q${X(596)} 603 ${X(548)} 755" fill="none" stroke="url(#s3-goldq)" stroke-width="9" stroke-linecap="round"/>
      <rect x="${X(548) - 13}" y="754" width="26" height="90" rx="4" fill="#8a749c" stroke="#d9a94e" stroke-width="2.5"/>
      <rect x="${X(548) - 18}" y="746" width="36" height="12" rx="3" fill="url(#s3-goldq)"/>
      <rect x="${X(548) - 18}" y="838" width="36" height="12" rx="3" fill="url(#s3-goldq)"/>
      <circle cx="${X(548)}" cy="732" r="17" fill="url(#s3-gold)" stroke="#6a4614" stroke-width="2"/><circle cx="${X(548) - 6}" cy="726" r="4" fill="#fff" opacity=".8"/>`;
  });
  ctx.$('.s3-treppe').innerHTML = t;
}

/* =================================================================
   Das Prachtstück: der Kronleuchter (Ursprung = Aufhängehaken)
   ================================================================= */
function lusterMarkup() {
  let n = 0;
  const prisma = (x, y, l, w, klasse = '') => {
    n++;
    return `<g transform="translate(${f1(x)} ${f1(y)})" class="${klasse}"><g class="s3-pendel" style="animation-delay:${-((n * 0.41) % 2.9).toFixed(2)}s">
      <path d="M0 0V7" stroke="#f7dc96" stroke-width="1.6"/><circle cy="6" r="${f1(w * 0.5)}" fill="url(#s3-kristall)" stroke="#fff" stroke-width=".6"/>
      <path d="M0 10L${w} ${f1(10 + l * 0.64)}L0 ${10 + l}L${-w} ${f1(10 + l * 0.64)}Z" fill="url(#s3-kristall)" stroke="#fff" stroke-width=".9" stroke-linejoin="round"/>
      <path d="M0 10L${-w} ${f1(10 + l * 0.64)}L0 ${10 + l}Z" fill="#fff" opacity=".6"/>
      <path d="M0 10L${f1(w * 0.4)} ${f1(10 + l * 0.64)}L0 ${10 + l}" fill="none" stroke="#7fa8d8" stroke-width=".7" opacity=".8"/>
    </g></g>`;
  };
  const kette = (x1, y1, x2, y2, durch, schritt = 9.5, r = 4) => {
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2 + durch * 2;
    const len = Math.hypot(x2 - x1, y2 - y1) + durch;
    const m = Math.max(4, Math.round(len / schritt));
    let s = `<path d="M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}" fill="none" stroke="#fff3cc" stroke-width="1.2" opacity=".75"/>`;
    for (let i = 1; i < m; i++) {
      const t = i / m, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t;
      s += `<circle cx="${f1(a * x1 + b * cx + c * x2)}" cy="${f1(a * y1 + b * cy + c * y2)}" r="${i % 2 ? r : r * 0.62}" fill="url(#s3-kristall)" stroke="#fff" stroke-width=".5"/>`;
    }
    return s;
  };
  const arm = (x, y, ya, dick) => {
    const s = Math.sign(x);
    const d = `M0 ${ya}C${f1(x * 0.26)} ${ya + 54} ${f1(x * 0.8)} ${y + 60} ${x} ${y + 12}`;
    const kx = f1(x * 0.5), ky = f1((ya + y) / 2 + 36);
    return `<path d="${d}" fill="none" stroke="#6a4614" stroke-width="${dick + 3}" stroke-linecap="round"/>
      <path d="${d}" fill="none" stroke="url(#s3-goldq)" stroke-width="${dick}" stroke-linecap="round"/>
      <path d="${d}" fill="none" stroke="#fff4c4" stroke-width="1.6" stroke-linecap="round" opacity=".85" transform="translate(0 -1.8)"/>
      <path d="M${kx} ${ky}q${s * 18} -4 ${s * 15} -19q${s * -4} -13 ${s * -15} -6q${s * -6} 7 ${s * 3} 11" fill="none" stroke="url(#s3-gold)" stroke-width="3.5" stroke-linecap="round"/>`;
  };
  const kerze = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})">
      <circle cy="-36" r="34" fill="url(#s3-schein)" class="s3-glut s3-licht"/>
      <rect x="-5.5" y="-30" width="11" height="31" rx="2.5" fill="#fff6df" stroke="#c8a86a" stroke-width="1"/>
      <path d="M-5.5 -28q3 2 3 11q2 4 3 -1q0 -8 5 -9" fill="#fff" opacity=".9"/>
      <path d="M0 -30v-4" stroke="#3a2418" stroke-width="1.6"/>
      <path class="cs-flamme s3-licht" d="M0 -53q10 13 0 21q-10 -8 0 -21Z" fill="#ffb53a"/>
      <path class="s3-licht" d="M0 -44q4.5 7 0 10.5q-4.5 -3.5 0 -10.5Z" fill="#fffbe4"/>
      <path d="M-12 1h24l-6 13h-12Z" fill="url(#s3-gold)" stroke="#6a4614" stroke-width="1.2"/>
      <ellipse cy="1" rx="22" ry="6.5" fill="url(#s3-kristall)" stroke="#fff" stroke-width="1.2"/>
      <path d="M-22 1q4 9 8 5q3 8 8 3q6 7 12 0q5 5 8 -3q4 4 8 -5" fill="none" stroke="#fff" stroke-width="1" opacity=".85"/>
    </g>`;
  const funkel = (x, y, r, i) => `<g transform="translate(${x} ${y})" class="s3-licht"><path class="s3-funkel" style="animation-delay:${-((i * 0.73) % 2.7).toFixed(2)}s" d="M0 ${-r}Q1.5 -1.5 ${r} 0Q1.5 1.5 0 ${r}Q-1.5 1.5 ${-r} 0Q-1.5 -1.5 0 ${-r}Z" fill="#fff"/></g>`;

  let s = '<rect x="-225" y="-4" width="450" height="332" fill="transparent"/>';

  /* hintere Arme – kleiner und gedämpft, für die Tiefe */
  s += '<g opacity=".7">';
  [-1, 1].forEach(v => {
    s += arm(v * 118, 150, 196, 4) + arm(v * 42, 160, 196, 4);
    s += kette(v * 118, 162, v * 42, 172, 20, 9, 3);
    s += kerze(v * 118, 150, 0.72) + kerze(v * 42, 160, 0.66);
    s += prisma(v * 118, 158, 18, 4) + prisma(v * 80, 184, 14, 3.5);
  });
  s += '</g>';

  /* lange Perlenschnüre von der Krone zu den äußeren Armen */
  [-1, 1].forEach(v => {
    s += kette(v * 50, 46, v * 203, 190, 30) + kette(v * 34, 46, v * 142, 214, 8, 10.5, 3.2) + kette(v * 54, 44, v * 112, 94, 15, 9, 3);
  });

  /* Mittelsäule */
  s += `<path d="M0 12V262" stroke="url(#s3-goldq)" stroke-width="7"/>
    <circle cy="7" r="7.5" fill="none" stroke="url(#s3-gold)" stroke-width="4.5"/>
    <path d="M-7 50C-26 60 -25 82 -9 94H9C25 82 26 60 7 50Z" fill="url(#s3-kristall)" stroke="#fff" stroke-width="1.2"/>
    <path d="M-4 52C-14 66 -14 80 -4 93M4 52C14 66 14 80 4 93M0 52V93" fill="none" stroke="#fff" stroke-width="1" opacity=".75"/>
    <ellipse cy="97" rx="17" ry="6" fill="url(#s3-gold)"/>
    <circle cy="122" r="23" fill="url(#s3-kugel)" stroke="#fff" stroke-width="1.2"/>
    <path d="M-22 118L-8 106L10 104L22 118M-22 118L-8 130L10 132L22 118M-8 106V130M10 104V132" fill="none" stroke="#fff" stroke-width="1" opacity=".75"/>
    <path d="M-30 142Q0 134 30 142Q22 154 0 155Q-22 154 -30 142Z" fill="url(#s3-gold)" stroke="#6a4614" stroke-width="1.5"/>
    <path d="M-7 154C-28 168 -8 182 -13 200H13C8 182 28 168 7 154Z" fill="url(#s3-kristall)" stroke="#fff" stroke-width="1.2"/>
    <path d="M-3 156C-13 170 -2 182 -5 199M3 156C13 170 2 182 5 199" fill="none" stroke="#fff" stroke-width="1" opacity=".8"/>`;

  /* obere Etage */
  [-1, 1].forEach(v => {
    s += arm(v * 112, 92, 138, 5) + arm(v * 58, 104, 138, 4.5);
    s += kette(v * 112, 98, v * 58, 110, 16, 8, 3.2) + kette(v * 58, 110, 0, 142, 12, 8, 3.2);
    s += kerze(v * 112, 92, 0.82) + kerze(v * 58, 104, 0.82);
    s += prisma(v * 112, 100, 20, 4.5, 'x') + prisma(v * 85, 126, 15, 4) + prisma(v * 58, 112, 17, 4);
  });

  /* Krone mit Juwelen */
  s += `<path d="M-54 43L-60 18L-38 33L-20 13L0 30L20 13L38 33L60 18L54 43Z" fill="url(#s3-gold)" stroke="#6a4614" stroke-width="2" stroke-linejoin="round"/>
    <rect x="-57" y="40" width="114" height="11" rx="5" fill="url(#s3-goldq)" stroke="#6a4614" stroke-width="1.5"/>
    <g fill="#fff3d0"><circle cx="-60" cy="17" r="4"/><circle cx="-20" cy="12" r="4"/><circle cx="20" cy="12" r="4"/><circle cx="60" cy="17" r="4"/></g>
    <circle cx="-32" cy="45.5" r="3.6" fill="#e0335a"/><circle cy="45.5" r="4.4" fill="#6fe8b8"/><circle cx="32" cy="45.5" r="3.6" fill="#e0335a"/><circle cx="-16" cy="45.5" r="2.4" fill="#7ab8ff"/><circle cx="16" cy="45.5" r="2.4" fill="#7ab8ff"/>`;
  [-48, -32, -16, 16, 32, 48].forEach((x, i) => (s += prisma(x, 50, i % 2 ? 15 : 10, 3.6)));

  /* Hauptetage: sechs große Arme um die Schale */
  [-1, 1].forEach(v => {
    s += arm(v * 205, 188, 212, 8) + arm(v * 142, 214, 214, 7) + arm(v * 70, 232, 218, 6);
  });
  s += `<path d="M-54 206Q0 195 54 206Q46 234 0 240Q-46 234 -54 206Z" fill="url(#s3-gold)" stroke="#6a4614" stroke-width="2"/>
    <ellipse cy="205" rx="54" ry="8" fill="url(#s3-kristall)" stroke="#fff" stroke-width="1.2"/>
    <path d="M-44 214q11 14 22 3q11 14 22 3q11 12 22 -3q11 11 22 -3" fill="none" stroke="#6a4614" stroke-width="2"/>
    <circle cy="226" r="6" fill="#e0335a" stroke="#fff3c4" stroke-width="2"/>`;

  /* Girlanden zwischen den Kerzentellern */
  const teller = [[-205, 190], [-142, 216], [-70, 234], [70, 234], [142, 216], [205, 190]];
  for (let i = 0; i < teller.length - 1; i++) {
    const [a, b] = teller[i], [c, d] = teller[i + 1];
    const durch = i === 2 ? 40 : 22;
    s += kette(a, b + 6, c, d + 6, durch, 9.5, 4.4) + prisma((a + c) / 2, (b + d) / 2 + 6 + durch, i === 2 ? 4 : 17, 5);
  }
  teller.forEach(([x, y]) => {
    s += prisma(x - 15, y + 8, 18, 4.5) + prisma(x, y + 13, 30, 6) + prisma(x + 15, y + 8, 18, 4.5);
  });
  teller.forEach(([x, y]) => (s += kerze(x, y, Math.abs(x) > 180 ? 0.96 : 1)));

  /* unterer Abschluss */
  [-40, -27, -14, 14, 27, 40].forEach((x, i) => (s += prisma(x, 230 - Math.abs(x) * 0.18, [22, 30, 36, 36, 30, 22][i], 5)));
  s += `<circle cy="251" r="11" fill="url(#s3-kugel)" stroke="#fff"/>
    <ellipse cy="263" rx="13" ry="5" fill="url(#s3-gold)"/>
    <g class="s3-heil-nur"><circle cy="290" r="27" fill="url(#s3-kugel)" stroke="#fff" stroke-width="1.4"/>
    <path d="M-26 284L-11 270L12 269L26 284M-27 290H27M-26 297L-11 311L12 312L26 297M-11 270L-14 290L-11 311M12 269L15 290L12 312M-11 270L0 290L12 269M-11 311L0 290L12 312" fill="none" stroke="#fff" stroke-width="1" opacity=".7"/>
    <circle cx="-9" cy="280" r="5" fill="#fff"/></g>
    <ellipse cy="318" rx="8" ry="4" fill="url(#s3-gold)"/>`;
  s += prisma(0, 319, 22, 8, 's3-heil-nur');

  [[-205, 150, 12], [-122, 128, 8], [-52, 70, 9], [14, 114, 11], [118, 74, 8], [203, 146, 11], [142, 226, 9], [-142, 240, 8], [-8, 284, 13], [70, 188, 10], [-86, 178, 8], [38, 36, 8], [166, 168, 9], [-176, 232, 9], [0, 346, 9]]
    .forEach((q, i) => (s += funkel(q[0], q[1], q[2], i)));
  return s;
}

/* ---------- Leuchter, Kette, Seil ---------- */
function setzeLuster(ctx, p) {
  const z = ctx.z, L = Object.assign(z.L, p);
  ctx.$('.s3-luster').setAttribute('transform', `translate(${f1(L.x)} ${f1(L.y)}) rotate(${f1(L.r)}) scale(${L.s} ${L.s * L.sy})`);
  ctx.$$('.s3-kette').forEach(k => k.setAttribute('d', `M800 108L${f1(L.x)} ${f1(L.y + 2)}`));
  ctx.$('.s3-halo').setAttribute('transform', `translate(${f1(L.x)} ${f1(L.y + 170 * L.s)})`);
  seil(ctx);
}
function seil(ctx) {
  const z = ctx.z;
  let d = 'M800 108H1205V702';
  if (z.griff) {
    const w = ctx.pos('wilson');
    const hx = f1(w.x + 70 * w.s), hy = f1(w.y - 355 * w.s);
    d = `M800 108H1205L${hx} ${hy}Q1228 ${hy + 80} 1205 702`;
  } else if (z.lose) {
    const sw = z.schwung || 0;
    d = `M800 108H1205Q${f1(1208 + sw)} 220 ${f1(1200 - sw)} 330`;
  }
  ctx.$$('.s3-seil').forEach(s => s.setAttribute('d', d));
  ctx.$('.s3-seil--hell').style.strokeDashoffset = f1(-(z.L.y - HEIM.y));
}

function tween(ctx, ms, fn, kurve = sanft) {
  if (ctx.ruhig) { fn(1); return Promise.resolve(); }
  return new Promise(res => {
    let t = 0;
    const stopp = ctx.loop(dt => {
      t += dt * 1000;
      const a = Math.min(1, t / ms);
      fn(kurve(a));
      if (a >= 1) { stopp(); res(); }
    });
  });
}
function fliege(ctx, ziel, ms, kurve) {
  const v = Object.assign({}, ctx.z.L);
  return tween(ctx, ms, a => setzeLuster(ctx, {
    x: misch(v.x, ziel.x, a), y: misch(v.y, ziel.y, a), r: misch(v.r, ziel.r, a), s: misch(v.s, ziel.s, a), sy: misch(v.sy, ziel.sy, a)
  }), kurve);
}

/* ---------- Kleinzeug ---------- */
function zeige(ctx, ...namen) {
  const alle = ctx.$$('button[data-aktion]');
  const aktiv = document.activeElement;
  const hatte = alle.includes(aktiv) || (ctx.z.fokus && (!aktiv || aktiv === document.body));
  alle.forEach(b => (b.hidden = !namen.includes(b.dataset.aktion)));
  if (!hatte) return;
  const n = alle.find(b => !b.hidden);
  ctx.z.fokus = !n; // merken, bis wieder ein Knopf da ist
  if (n) n.focus({ preventScroll: true });
}
const klasse = (ctx, sel, name, an) => { const n = ctx.el(sel); if (n) n.classList.toggle(name, an); };
const tafel = (ctx, sel, an) => klasse(ctx, sel, 's3-weg', !an);
const fort = (ctx, wer, weg) => ctx.el(wer).parentNode.classList.toggle('s3-fort', weg);
const portraits = (ctx, mood) => {
  ctx.mood('bild-ahnin', mood || 'neutral');
  ctx.mood('bild-viktor', mood || 'schlau');
  ctx.mood('bild-graf', mood || 'wut');
  ctx.mood('bild-lucy', mood || 'lieb');
};

function wort(ctx, x, y, text, art = 's3-kille') {
  const t = document.createElementNS(NS, 'text');
  t.setAttribute('x', x); t.setAttribute('y', y); t.setAttribute('class', art); t.setAttribute('text-anchor', 'middle');
  t.textContent = text;
  ctx.$('.s3-woerter').appendChild(t);
  if (t.animate && !ctx.ruhig) {
    t.animate([{ transform: 'translateY(14px)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1, offset: 0.2 }, { transform: 'translateY(-52px)', opacity: 0 }], { duration: 1100, fill: 'forwards' });
  }
  ctx.later(1100, () => t.remove());
}

function scherben(ctx, cx, cy) {
  const lage = ctx.$('.s3-scherben');
  lage.innerHTML = '';
  lage.style.transition = 'none'; lage.style.opacity = 1;
  const farben = ['#ffffff', '#cfeaff', '#ffe6ab', '#efd9ff', '#a8dcff'];
  const teile = [];
  const neu = (inhalt, o) => {
    const g = document.createElementNS(NS, 'g');
    g.innerHTML = inhalt;
    lage.appendChild(g);
    teile.push(Object.assign({ g, r: rnd(0, 360), vr: rnd(-700, 700), ruht: false, k: 1 }, o));
  };
  const streu = (breit = 210) => {
    const x = cx + rnd(-breit, breit), y = cy + rnd(-120, 30);
    return { x, y, vx: (x - cx) * rnd(0.6, 2.4) + rnd(-190, 190), vy: rnd(-820, -90), boden: rnd(872, 990) };
  };
  for (let i = 0; i < 96; i++) {
    const g = rnd(5, 17), f = farben[i % farben.length];
    const form = i % 9 === 0 ? `<circle r="${f1(g * 0.45)}" fill="url(#s3-kugel)" stroke="#fff" stroke-width="1.2"/>`
      : i % 13 === 0 ? `<path d="M0 ${-g * 1.2}L${g * 0.55} 3L0 ${g}L${-g * 0.55} 3Z" fill="url(#s3-kristall)" stroke="#fff" stroke-width="1.2"/>`
      : `<path d="M0 ${f1(-g)}L${f1(rnd(2, g * 0.8))} ${f1(rnd(1, g * 0.7))}L${f1(-rnd(2, g * 0.8))} ${f1(rnd(0, g * 0.5))}Z" fill="${f}" stroke="#fff" stroke-width="1" ${i % 4 === 0 ? 'class="cs-glimmen"' : 'opacity=".92"'}/>`;
    neu(form, streu());
  }
  for (let i = 0; i < 7; i++) neu('<rect x="-4.5" y="-15" width="9" height="30" rx="2" fill="#fff6df" stroke="#c8a86a"/>', streu(180));
  for (let i = 0; i < 6; i++) neu('<path d="M-14 4q14 -18 28 -2" fill="none" stroke="url(#s3-gold)" stroke-width="5" stroke-linecap="round"/>', streu(160));
  /* Der Aktenkoffer und seine Urkunden */
  neu(`<g transform="translate(0 -34)">${CS.figuren.haltMarkup('koffer')}</g>`, { x: 860, y: 740, vx: 190, vy: -520, vr: 240, r: 0, boden: 962 });
  for (let i = 0; i < 5; i++) {
    neu('<rect x="-17" y="-22" width="34" height="44" rx="2" fill="#f7eed6" stroke="#8a6a4a"/><path d="M-10 -12h20M-10 -4h20M-10 4h13" stroke="#6b4a3a" stroke-width="2"/>',
      { x: 820 + rnd(-30, 30), y: 720, vx: rnd(-420, 420), vy: rnd(-620, -300), vr: rnd(-200, 200), boden: rnd(930, 985), k: 0.9, papier: true });
  }
  const male = p => p.g.setAttribute('transform', `translate(${f1(p.x)} ${f1(p.y)}) rotate(${f1(p.r)}) scale(${p.k})`);
  if (ctx.ruhig) {
    teile.forEach(p => { p.x += p.vx * 0.4; p.y = p.boden; male(p); });
    return;
  }
  teile.forEach(male);
  const stopp = ctx.loop(dt => {
    let offen = 0;
    teile.forEach(p => {
      if (p.ruht) return;
      offen++;
      p.vy += (p.papier ? 760 : 1900) * dt;
      if (p.papier) { p.vx *= 1 - 1.6 * dt; p.vy *= 1 - 1.9 * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      if (p.x < 330 || p.x > 1270) { p.x = klemme(p.x, 330, 1270); p.vx *= -0.4; }
      if (p.y >= p.boden && p.vy > 0) {
        p.y = p.boden;
        if (p.vy < 190) { p.ruht = true; if (p.papier) p.r = rnd(60, 120); }
        else { p.vy *= -0.32; p.vx *= 0.55; p.vr *= 0.5; }
      }
      male(p);
    });
    if (!offen) stopp();
  });
}

/* =================================================================
   Dauerleben (nach ctx.neu() neu anlegen)
   ================================================================= */
function leben(ctx) {
  ctx.loop((dt, t) => {
    const z = ctx.z;
    if (z.stufe === 'empfang' || z.stufe === 'fertig') {
      setzeLuster(ctx, { r: ctx.ruhig ? 0 : Math.sin(t * 0.9) * 0.9 });
    } else if (z.stufe === 'seil') {
      ringen(ctx, dt, t);
    } else if (z.lose && z.stufe === 'sturz') {
      z.schwung = Math.sin(t * 13) * 42;
      seil(ctx);
    }
    if (z.stufe === 'massage') herzschlag(ctx);
    if (z.stufe === 'tanz') misstrauen(ctx, dt);
  });
  ctx.every(5200, () => {
    const z = ctx.z;
    if (z.stufe !== 'empfang') return;
    ctx.arm('adrian', 'l', z.liest ? 36 : 78);
    z.liest = !z.liest;
  });
}

/* =================================================================
   1. Akt: Lucy am Seil
   ================================================================= */
async function loesen(ctx) {
  const z = ctx.z;
  if (z.stufe !== 'empfang') return;
  z.stufe = 'anlauf';
  const akt = ++z.akt;
  zeige(ctx);
  ctx.hush();
  ctx.status('Die Gäste schauen sich um. Lucy schaut nach oben …');
  setzeLuster(ctx, { r: 0 });
  ctx.say('graf', 'Ich muss kurz zu eurem Onkel Viktor.', { ms: 1700 });
  ctx.later(300, () => { ctx.geh('graf', { x: 760, y: 640, s: 0.6 }, 1300); ctx.ton('knarren'); });
  ctx.later(1250, () => fort(ctx, 'graf', true));
  ctx.mood('mia', 'staunen');
  await ctx.wait(1500);
  ctx.say('mia', 'Boah, ist das groß hier!', { ms: 1500 });
  ctx.flip('mia', true);
  ctx.geh('mia', 130, 2300);
  ctx.later(250, () => { ctx.flip('clara', true); ctx.geh('clara', 190, 2300); });
  ctx.later(1700, () => { fort(ctx, 'mia', true); fort(ctx, 'clara', true); });
  await ctx.wait(1300);
  ctx.mood('lucy', 'schlau');
  await ctx.say('lucy', 'Ich werde dem Ganzen nun ein Ende bereiten.', { art: 'denken', ms: 2300 });
  ctx.mood('lucy', 'boese');
  ctx.arm('lucy', 'l', 10);
  await ctx.geh('lucy', 1238, 900);
  ctx.arm('lucy', 'l', 66);
  await ctx.wait(350);
  ctx.ton('knarren'); ctx.ton('schnapp');
  ctx.el('.s3-knoten').style.opacity = 0;
  z.lose = true;
  await tween(ctx, 280, a => setzeLuster(ctx, { y: HEIM.y + 78 * a }), a => a * a);
  ctx.fx.beben(7, 300);
  ctx.mood('wilson', 'schreck');
  ctx.arm('wilson', 'r', 150);
  ctx.arm('wilson', 'l', 55);
  z.griff = true; z.lose = false;
  seil(ctx);
  ctx.say('wilson', 'He, wartet! Nicht schon wieder ein Unfall!', { art: 'rufen', ms: 2400 });
  ctx.later(120, () => tween(ctx, 600, a => setzeLuster(ctx, { y: HEIM.y + 78 - 64 * a })));
  await ctx.wait(900);
  ctx.arm('lucy', 'l', -10);
  await ctx.geh('lucy', LUCY.x, 800);
  z.stufe = 'seil';
  z.lach = 0;
  zeige(ctx, 'halten');
  tafel(ctx, '.s3-meter', true);
  ctx.status('Halte den Knopf gedrückt: Wilson hält das Seil!');
  await ctx.wait(700);
  const noch = () => z.akt === akt && z.stufe === 'seil' && !z.haelt && !z.angefasst;
  if (!noch()) return;
  await ctx.say('lucy', 'Wilson, würdet ihr bitte den Kronleuchter loslassen?', { ms: 2800 });
  if (!noch()) return;
  ctx.say('wilson', 'Das könnt ihr vergessen!');
}

function packen(ctx) {
  const z = ctx.z;
  if (z.stufe !== 'seil' || z.haelt) return;
  z.haelt = true;
  z.angefasst = true;
  z.haltStart = jetzt();
  z.zuck = z.kille = z.lacher = 0;
  klasse(ctx, '.s3-halteknopf', 's3-gedrueckt', true);
  ctx.hush();
  ctx.mood('wilson', 'froh');
  ctx.mood('lucy', 'schlau');
  ctx.halt('lucy', 'r', 'feder');
  ctx.bewege('lucy', { x: 1002 }, 200);
  klasse(ctx, 'wilson', 'zittert', true);
  klasse(ctx, '.s3-luster', 's3-zappelt', true);
  klasse(ctx, '.s3-meter', 's3-heiss', true);
  ctx.say('lucy', 'Na gut. Kille, kille, kille!', { ms: 1600 });
  ctx.ton('kichern');
  ctx.status('Halten, halten … Lucy kitzelt!');
}

function beruhigen(ctx) {
  const z = ctx.z;
  z.haelt = false;
  klasse(ctx, '.s3-halteknopf', 's3-gedrueckt', false);
  klasse(ctx, 'wilson', 'zittert', false);
  klasse(ctx, '.s3-luster', 's3-zappelt', false);
  klasse(ctx, '.s3-meter', 's3-heiss', false);
  ctx.mood('wilson', 'sorge');
  ctx.arm('wilson', 'l', 55);
  ctx.arm('lucy', 'r', -18);
  ctx.halt('lucy', 'r', '');
  ctx.bewege('wilson', { x: WILSON.x, rot: 0 }, 150);
  ctx.bewege('lucy', { x: LUCY.x }, 200);
}

function lassen(ctx) {
  const z = ctx.z;
  klasse(ctx, '.s3-halteknopf', 's3-gedrueckt', false);
  if (!z.haelt || z.stufe !== 'seil') return;
  if (jetzt() - z.haltStart < 0.45) {
    beruhigen(ctx);
    ctx.status('Nicht nur antippen – den Knopf gedrückt halten!');
    return;
  }
  sturz(ctx);
}

/* Während Wilson ringt: Leuchter rutscht, Zeiger steigt, alles zappelt */
function ringen(ctx, dt, t) {
  const z = ctx.z;
  z.lach = klemme(z.lach + (z.haelt ? dt * 0.2 : -dt * 0.15), 0, 1);
  const k = z.lach;
  const w = ctx.el('.s3-zeiger');
  w.setAttribute('transform', `rotate(${f1(-100 + k * 200 + (z.haelt ? rnd(-4, 4) : 0))})`);
  const stufen = ['beherrscht', 'schmunzelt', 'gluckst …', 'prustet!', 'KANN NICHT MEHR!'];
  const s = stufen[Math.min(4, Math.floor(k * 5.2))];
  const feld = ctx.el('.s3-meter-wort');
  if (feld.textContent !== s) feld.textContent = s;
  if (z.haelt) {
    if (t - z.zuck > 0.13) {
      z.zuck = t;
      ctx.arm('wilson', 'l', Math.round(rnd(20, 40 + 100 * k)));
      ctx.arm('lucy', 'r', Math.round(rnd(78, 108)));
      ctx.bewege('wilson', { x: WILSON.x + rnd(-9, 9) * k, rot: rnd(-5, 5) * k }, 110);
    }
    if (t - z.kille > 0.52 - 0.25 * k) {
      z.kille = t;
      wort(ctx, rnd(985, 1170), rnd(650, 800), ctx.zufall(['Kille!', 'kille, kille', 'Kille, kille!']));
    }
    if (!z.lacher) z.lacher = t + 0.5;
    else if (t > z.lacher) {
      z.lacher = t + 1.15;
      const i = Math.min(3, Math.floor(k * 4));
      ctx.say('wilson', ['Hi … hihi …', 'Nicht da! Hihi!', 'Haha – aufhören!', 'Ich … halte … haHAHA!'][i], { art: k > 0.5 ? 'rufen' : 'sprechen', ms: 1050 });
      if (k > 0.3) ctx.ton('kichern');
      if (k > 0.6) ctx.fx.beben(3 + 5 * k, 250);
    }
  }
  setzeLuster(ctx, {
    y: HEIM.y + 14 + k * 92 + (z.haelt && !ctx.ruhig ? Math.sin(t * 34) * 5 * k : 0),
    r: ctx.ruhig ? 0 : Math.sin(t * (1.8 + k * 4)) * (0.8 + k * 4.5)
  });
  if (k >= 1) sturz(ctx);
}

/* =================================================================
   2. Akt: KLIRRR
   ================================================================= */
async function sturz(ctx, { weiter = true } = {}) {
  const z = ctx.z;
  if (z.stufe !== 'seil') return;
  z.stufe = 'sturz';
  const akt = ++z.akt;
  ctx.hush();
  tafel(ctx, '.s3-meter', false);
  const knopf = ctx.el('.s3-halteknopf');
  if (knopf) { knopf.classList.remove('s3-gedrueckt'); knopf.textContent = 'Zu spät …'; }
  beruhigen(ctx);
  ctx.mood('wilson', 'schreck');
  ctx.arm('wilson', 'l', 135);
  ctx.arm('wilson', 'r', 105);
  ctx.mood('lucy', 'staunen');
  ctx.mood('adrian', 'staunen');
  z.griff = false; z.lose = true;
  ctx.say('adrian', 'Hm?', { ms: 700 });
  ctx.ton('whoosh');
  ctx.status('Er fällt!');
  await fliege(ctx, Object.assign({}, LAGE, { y: LAGE.y - 8, r: -3, sy: 1 }), 620, a => a * a * a);
  aufprall(ctx);
  if (!weiter) return;
  await ctx.wait(700);
  zeige(ctx);
  await ctx.wait(900);
  if (z.akt !== akt) return;
  await bergen(ctx, akt);
}

function aufprall(ctx) {
  const z = ctx.z;
  ctx.hush();
  setzeLuster(ctx, LAGE);
  ctx.ton('boom');
  [60, 160, 300, 470].forEach((ms, i) => ctx.later(ms, () => ctx.ton(i % 2 ? 'degen' : 'kling')));
  ctx.fx.blitz('#fff1c4');
  ctx.fx.beben(24, 800);
  ctx.fx.funken(770, 870, { n: 60, farbe: '#fff4cf', kraft: 780 });
  ctx.fx.rauch(770, 930, { n: 16, farbe: '#cdbfe0', r: 70, dauer: 1500 });
  klasse(ctx, '.s3-luster', 's3-erloschen', true);
  ctx.el('.s3-halo').style.opacity = 0;
  ctx.el('.s3-dunkel').style.opacity = 1;
  const a = ctx.el('adrian');
  ctx.halt(a, 'l', ''); ctx.halt(a, 'r', '');
  a.classList.add('s3-liegt');
  ctx.mood(a, 'ko');
  ctx.arm(a, 'l', 62); ctx.arm(a, 'r', 128);
  ctx.bewege(a, { x: 872, y: 906, rot: -90 }, 140, 'ease-in');
  ctx.bewege('lucy', { x: 1000 }, 300);
  scherben(ctx, 770, 880);
  portraits(ctx, 'schreck');
  ctx.mood('lucy', 'staunen');
  ctx.arm('lucy', 'l', 20); ctx.arm('lucy', 'r', 20);
  ctx.arm('wilson', 'l', 150); ctx.arm('wilson', 'r', 150);
  ctx.fx.wort(770, 440, 'KLIRRR!', { ms: 1900, groesse: 88 });
  ctx.status('Getroffen hat es Dr. Düsterwald.');
}

/* Wilson zerrt den Leuchter beiseite und prüft den Anwalt */
async function bergen(ctx, akt) {
  const z = ctx.z;
  ctx.mood('lucy', 'neutral');
  z.lose = false;
  seil(ctx);
  ctx.arm('wilson', 'l', 10); ctx.arm('wilson', 'r', 10);
  const volk = ctx.el('.s3-buehnenvolk');
  ctx.say('wilson', 'Dr. Düsterwald!', { art: 'rufen', ms: 1400 });
  ctx.bewege('lucy', { x: LUCY.x }, 600);
  await ctx.geh('wilson', { x: 590, y: 868 }, 1000);
  if (z.akt !== akt) return;
  volk.insertBefore(ctx.el('.s3-luster'), volk.firstChild);
  ctx.arm('wilson', 'l', 80);
  ctx.ton('knarren');
  fliege(ctx, BEISEITE, 900);
  await ctx.geh('wilson', { x: 664, y: 872 }, 800);
  klasse(ctx, 'wilson', 's3-liegt', true);
  await ctx.bewege('wilson', { y: 964 }, 300);
  ctx.arm('wilson', 'l', -14); ctx.arm('wilson', 'r', -14);
  ctx.mood('wilson', 'sorge');
  await ctx.say('wilson', 'Verdammt, ich glaube, er atmet nicht mehr.', { ms: 2300 });
  if (z.akt !== akt) return;
  z.stufe = 'massage';
  z.n = 0; z.gut = 0; z.letzter = 0; z.t0 = jetzt();
  punkte(ctx);
  ctx.el('.s3-herz-urteil').textContent = 'drück, wenn es pocht';
  tafel(ctx, '.s3-herz', true);
  zeige(ctx, 'massage');
  ctx.status('Herzmassage: immer drücken, wenn das Herz pocht (8 Mal).');
}

/* =================================================================
   3. Akt: Wiederbeleben im Takt
   ================================================================= */
function punkte(ctx) {
  const z = ctx.z;
  ctx.el('.s3-herz-punkte').innerHTML = Array.from({ length: 8 }, (_, i) => {
    const w = z.treffer && z.treffer[i];
    return `<circle cx="${i * 28}" r="9" fill="${i < z.n ? (w ? '#9df0c8' : '#e8a13c') : '#3a2048'}" stroke="#f7dc96" stroke-width="2"/>`;
  }).join('');
}
function herzschlag(ctx) {
  const z = ctx.z;
  const phase = ((jetzt() - z.t0) % TAKT) / TAKT;
  const puls = Math.max(0, 1 - phase * 3.4);
  ctx.el('.s3-herz-form').setAttribute('transform', `scale(${(1 + (ctx.ruhig ? 0.12 : 0.34) * puls).toFixed(3)})`);
  const ring = ctx.el('.s3-herz-ring');
  ring.setAttribute('r', f1(36 + phase * 34));
  ring.setAttribute('opacity', Math.max(0, 0.9 - phase * 1.8).toFixed(2));
}

function druecken(ctx) {
  const z = ctx.z;
  if (z.stufe !== 'massage' || jetzt() - z.letzter < 0.22) return;
  z.letzter = jetzt();
  const phase = ((z.letzter - z.t0) % TAKT) / TAKT;
  const ab = Math.min(phase, 1 - phase) * TAKT;
  const gut = ab < 0.14;
  z.treffer = z.n === 0 ? [] : z.treffer;
  z.treffer[z.n] = gut;
  z.n++;
  if (gut) z.gut++;
  punkte(ctx);
  const akt = z.akt;
  ctx.bewege('wilson', { y: 996 }, 90);
  ctx.bewege('adrian', { y: 920 }, 90);
  ctx.later(110, () => { if (z.akt === akt) { ctx.bewege('wilson', { y: 964 }, 140); ctx.bewege('adrian', { y: 906 }, 140); } });
  ctx.ton('herz');
  ctx.fx.steigen(676, 640, { n: 3, farbe: '#9df0c8', r: 17, breite: 110, dauer: 1500, zeichen: '♪' });
  ctx.el('.s3-ekg').setAttribute('d', 'M-26 4H22L34 -30L48 32L60 -12L68 4H146');
  ctx.later(260, () => { if (z.letzter && jetzt() - z.letzter > 0.24) ctx.el('.s3-ekg').setAttribute('d', 'M-26 4H146'); });
  ctx.el('.s3-herz-urteil').textContent = gut ? 'Im Takt!' : phase < 0.5 ? 'etwas spät …' : 'etwas früh …';
  if (z.n === 1) ctx.say('wilson', '♪ Stayin’ Alive … ♪', { ms: 1900 });
  if (z.n === 5) ctx.say('lucy', 'Gebt euch keine Mühe. Das wird nichts mehr.', { ms: 2400 });
  if (z.n >= 8) nachspiel(ctx);
}

async function nachspiel(ctx) {
  const z = ctx.z;
  z.stufe = 'nachspiel';
  const akt = ++z.akt;
  const noch = () => z.akt === akt;
  zeige(ctx);
  ctx.el('.s3-herz-urteil').textContent = `${z.gut} von 8 im Takt`;
  ctx.status(z.gut >= 6 ? 'Vorbildlich massiert. Nur der Anwalt macht nicht mit.' : 'Am Takt lag es vermutlich auch nicht.');
  ctx.later(300, () => ctx.el('.s3-ekg').setAttribute('d', 'M-26 4H146'));
  await ctx.wait(1300);
  if (!noch()) return;
  tafel(ctx, '.s3-herz', false);
  klasse(ctx, 'wilson', 's3-liegt', false);
  ctx.bewege('wilson', { x: 696, y: 866 }, 500);
  ctx.arm('wilson', 'l', 12); ctx.arm('wilson', 'r', 12);
  ctx.mood('lucy', 'schlau');
  await ctx.say('lucy', 'Der ist hin.', { ms: 1600 });
  if (!noch()) return;

  /* Clara und Mia kommen zurück */
  ['mia', 'clara'].forEach((k, i) => {
    ctx.halt(k, 'l', '');
    ctx.flip(k, false);
    ctx.bewege(k, { x: 150 + i * 60, y: 904 + i * -6 }, 0);
    fort(ctx, k, false);
    ctx.mood(k, 'schreck');
  });
  ctx.geh('mia', 416, 1100);
  await ctx.geh('clara', 522, 1100);
  if (!noch()) return;
  z.darfGraf = true;
  zeige(ctx, 'graf');
  const zeilen = [
    ['clara', 'Dr. Düsterwald!', { art: 'rufen', ms: 1600 }],
    ['mia', 'Ist … ist er tot?', { ms: 1900 }],
    ['lucy', 'Nein, er ist nur bewusstlos. Oder, Wilson?', { ms: 2500 }],
    ['wilson', 'Er ruht sich nur kurz aus – vom Sturz des Kronleuchters. Auf seinen Kopf.', { ms: 3400 }],
    ['clara', 'Seid ihr euch da sicher …?', { ms: 2000 }],
    ['wilson', 'Todsicher. Hopp, hopp!', { ms: 1900 }]
  ];
  for (const [wer, text, opt] of zeilen) {
    if (wer === 'lucy') ctx.mood('lucy', 'froh');
    await ctx.say(wer, text, opt);
    if (!noch()) return;
  }
  kinderAb(ctx);
  await ctx.wait(1200);
  if (!noch()) return;
  ctx.mood('lucy', 'boese');
  ctx.say('lucy', 'Na, wir lassen die Leiche verschwinden.', { ms: 2600 });
}

function kinderAb(ctx) {
  ctx.geh('mia', { x: 730, y: 640, s: 0.6 }, 1100);
  ctx.geh('clara', { x: 800, y: 630, s: 0.56 }, 1100);
  ctx.later(850, () => { fort(ctx, 'mia', true); fort(ctx, 'clara', true); });
}

/* =================================================================
   4. Akt: Der Graf kommt – wir tanzen!
   ================================================================= */
async function grafKommt(ctx) {
  const z = ctx.z;
  if (!z.darfGraf) return;
  z.darfGraf = false;
  z.stufe = 'graf';
  const akt = ++z.akt;
  zeige(ctx);
  ctx.hush();
  tafel(ctx, '.s3-herz', false);
  if (!ctx.el('mia').parentNode.classList.contains('s3-fort')) kinderAb(ctx);
  ctx.status('Schnell, der Graf! Haltet den Anwalt aufrecht.');
  ctx.ton('knarren');
  const a = ctx.el('adrian');
  a.classList.remove('s3-liegt');
  /* beim Tanz steht der Anwalt vor Lucy, damit man ihn gut sieht */
  const volk = ctx.el('.s3-buehnenvolk');
  volk.appendChild(a.parentNode);
  ctx.bewege(a, { x: 778, y: 910, rot: 0 }, 600);
  ctx.arm(a, 'l', 24); ctx.arm(a, 'r', 40);
  ctx.bewege('wilson', { x: 686, y: 904, s: 0.87 }, 600);
  ctx.arm('wilson', 'r', 64); ctx.arm('wilson', 'l', 8);
  ctx.mood('wilson', 'schreck');
  ctx.bewege('lucy', { x: 906 }, 600);
  ctx.arm('lucy', 'l', 94); ctx.arm('lucy', 'r', 30);
  ctx.mood('lucy', 'froh');
  await ctx.wait(500);
  const g = ctx.el('graf');
  ctx.bewege(g, { x: 740, y: 620, s: 0.52 }, 0);
  ctx.arm(g, 'l', 4); ctx.arm(g, 'r', 30);
  ctx.mood(g, 'staunen');
  await ctx.wait(60);
  fort(ctx, g, false);
  await ctx.geh(g, { x: 462, y: 924, s: 0.9 }, 1500);
  portraits(ctx);
  await ctx.say(g, 'So, da bin ich wieder … ähm, was macht ihr denn da?', { ms: 2700 });
  if (z.akt !== akt) return;
  ctx.bewege(a, { rot: 13, x: 792 }, 300);
  ctx.mood('wilson', 'schlau');
  await ctx.say('wilson', 'Ja, Lucy, was macht ihr da mit Dr. Düsterwald?', { ms: 2500 });
  ctx.mood('lucy', 'wut');
  ctx.bewege(a, { rot: 0, x: 778 }, 300);
  await ctx.say('lucy', 'Ich, … ich meine, wir tanzen?', { ms: 2100 });
  ctx.mood('lucy', 'froh');
  ctx.say(g, 'Ihr tanzt?', { ms: 1500 });
  z.stufe = 'tanz';
  z.verdacht = 0.7; z.zuege = 0; z.zug = false; z.letzterZug = jetzt(); z.letzteArt = ''; z.gemahnt = false; z.dialogBis = 0;
  verdachtsbalken(ctx);
  tafel(ctx, '.s3-verdacht', true);
  zeige(ctx, 'tanz-hueft', 'tanz-arme', 'tanz-dreh');
  ctx.svg.style.touchAction = 'none';
  a.style.cursor = 'grab';
  ctx.status('Lass ihn tanzen! Knöpfe drücken – oder den Anwalt hin und her ziehen.');
}

function verdachtsbalken(ctx) {
  const v = ctx.z.verdacht;
  const b = ctx.el('.s3-verdacht-balken');
  b.setAttribute('width', f1(Math.max(0, 210 * v)));
  b.setAttribute('fill', v > 0.65 ? '#e0335a' : v > 0.3 ? '#e8a13c' : '#6fd89a');
}
function misstrauen(ctx, dt) {
  const z = ctx.z;
  if (z.verdacht <= 0.01) { pruefeEnde(ctx); return; }
  if (jetzt() - z.letzterZug < 3.2 || z.zieh) return;
  z.verdacht = Math.min(0.96, z.verdacht + dt * 0.05);
  verdachtsbalken(ctx);
  if (z.verdacht > 0.9 && !z.gemahnt) {
    z.gemahnt = true;
    ctx.mood('graf', 'schlau');
    ctx.say('graf', 'Warum bewegt er sich denn nicht?', { ms: 2200 });
  }
}

/* Ein Tanzschritt zählt: Verdacht sinkt, das Gespräch geht weiter */
function schritt(ctx, art) {
  const z = ctx.z;
  z.zuege++;
  z.letzterZug = jetzt();
  z.gemahnt = false;
  z.verdacht = Math.max(0, z.verdacht - (art === z.letzteArt ? 0.12 : 0.2));
  z.letzteArt = art;
  verdachtsbalken(ctx);
  ctx.mood('graf', z.verdacht < 0.35 ? 'froh' : 'staunen');
  if (z.zuege === 1) {
    z.dialogBis = jetzt() + 4.6;
    ctx.say('graf', 'Stimmt das, Dr. Düsterwald?', { ms: 1800 }).then(() => {
      if (z.stufe === 'tanz') ctx.say('adrian', 'Ja, wir, … wir trainieren schon sehr lange.', { wer: 'Wilson, verstellt', ms: 2600 });
    });
  } else if (z.zuege >= 3) {
    kronfrage(ctx);
  }
  pruefeEnde(ctx);
}

/* Die Frage nach dem Leuchter läuft auch dann zu Ende, wenn der Verdacht schon bei null ist */
function kronfrage(ctx) {
  const z = ctx.z;
  if (z.kronfrage || jetzt() < z.dialogBis) return;
  z.kronfrage = true;
  z.dialogBis = jetzt() + 6.4;
  ctx.say('graf', 'Und was ist mit dem Kronleuchter passiert?', { ms: 2200 })
    .then(() => ctx.say('lucy', 'Nun, den hat Wilson …', { ms: 1500 }))
    .then(() => ctx.say('wilson', '… abgestaubt! Ich habe ihn abgestaubt.', { art: 'rufen', ms: 2400 }));
}

function pruefeEnde(ctx) {
  const z = ctx.z;
  if (z.stufe !== 'tanz' || z.verdacht > 0.01) return;
  kronfrage(ctx);
  if (z.kronfrage) tanzEnde(ctx);
}

async function tanz(ctx, art) {
  const z = ctx.z;
  if (z.stufe !== 'tanz' || z.zug) return;
  z.zug = true;
  const a = ctx.el('adrian'), akt = z.akt;
  const noch = () => z.akt === akt && z.stufe === 'tanz';
  ctx.ton(art === 'arme' ? 'quietsch' : 'whoosh');
  ctx.fx.steigen(800, 520, { n: 4, farbe: '#ffd2ea', r: 15, breite: 130, dauer: 1500, zeichen: '♫' });
  schritt(ctx, art);
  if (art === 'hueft') {
    for (const r of [-15, 13, -11, 8, 0]) {
      ctx.bewege(a, { rot: r, x: 778 + r * 0.5 }, 170);
      ctx.bewege('lucy', { x: 906 + r * 1.2 }, 170);
      await ctx.wait(170);
      if (!noch()) break;
    }
  } else if (art === 'arme') {
    for (const [l, r, ll] of [[165, 20, 130], [20, 165, 60], [150, 150, 140], [24, 40, 94]]) {
      ctx.arm(a, 'l', l); ctx.arm(a, 'r', r); ctx.arm('lucy', 'l', ll);
      await ctx.wait(230);
      if (!noch()) break;
    }
  } else {
    ctx.arm('lucy', 'l', 150);
    for (let i = 0; i < 4 && noch(); i++) {
      ctx.flip(a);
      ctx.bewege(a, { y: i % 2 ? 910 : 866 }, 190);
      await ctx.wait(200);
    }
    ctx.flip(a, false);
    ctx.bewege(a, { y: 910 }, 150);
    ctx.arm('lucy', 'l', 94);
  }
  z.zug = false;
}

async function tanzEnde(ctx) {
  const z = ctx.z;
  if (z.stufe !== 'tanz') return;
  z.stufe = 'finale';
  const akt = ++z.akt;
  z.zieh = null;
  zeige(ctx);
  ctx.svg.style.touchAction = '';
  const a = ctx.el('adrian');
  a.style.cursor = '';
  ctx.status('Er glaubt es!');
  await ctx.wait(Math.max(900, (z.dialogBis - jetzt()) * 1000));
  tafel(ctx, '.s3-verdacht', false);
  ctx.bewege(a, { rot: 0, x: 778, y: 910 }, 300);
  ctx.flip(a, false);
  ctx.mood('graf', 'lieb');
  await ctx.say('graf', 'Das klingt plausibel. Probt weiter – ich habe natürlich nichts gesehen.', { ms: 3200 });
  ctx.ton('knarren');
  ctx.geh('graf', { x: 740, y: 630, s: 0.58 }, 1300);
  ctx.later(1000, () => fort(ctx, 'graf', true));
  await ctx.wait(1100);
  ctx.mood('wilson', 'froh');
  await ctx.say('wilson', 'Das war knapp.', { ms: 1500 });
  if (z.akt !== akt) return;
  ctx.mood('lucy', 'wut');
  ctx.arm('lucy', 'l', 112);
  ctx.bewege(a, { rot: -18, x: 744 }, 220);
  ctx.mood('wilson', 'schreck');
  ctx.ton('plopp');
  await ctx.say('lucy', 'Sorgt jetzt dafür, dass die Leiche verschwindet. Hört ihr?', { ms: 2700 });
  ctx.mood('wilson', 'traurig');
  ctx.say('wilson', 'Ja, sofort, eure Boshaftigkeit.', { ms: 1900 });
  await ctx.wait(1200);
  /* Wilson schleift den Anwalt nach rechts hinaus */
  ctx.arm('lucy', 'l', -18); ctx.arm('lucy', 'r', -18);
  a.classList.add('s3-liegt');
  ctx.bewege(a, { x: 790, y: 912, rot: 80 }, 500);
  await ctx.geh('wilson', { x: 1130, y: 904, s: 0.9 }, 800);
  ctx.flip('wilson', true);
  ctx.arm('wilson', 'l', 55); ctx.arm('wilson', 'r', 25);
  ctx.ton('knarren');
  ctx.geh('wilson', 1800, 2100);
  await ctx.bewege(a, { x: 1440, rot: 84 }, 2100, 'linear');
  fort(ctx, a, true);
  fort(ctx, 'wilson', true);
  if (z.akt !== akt) return;
  ctx.mood('lucy', 'boese');
  ctx.arm('lucy', 'l', -40); ctx.arm('lucy', 'r', -40);
  await ctx.say('lucy', 'Und jetzt kümmere ich mich um unser neues Familienmitglied.', { ms: 3000 });
  ctx.ton('kichern');
  ctx.geh('lucy', { x: 790, y: 626, s: 0.56 }, 1500);
  ctx.later(1200, () => fort(ctx, 'lucy', true));
  await ctx.wait(900);
  z.stufe = 'ende';
  zeige(ctx, 'hoch');
  ctx.status('Bleibt nur eins: den Kronleuchter wieder hochziehen.');
}

/* =================================================================
   Schlussbild: Kronleuchter hochziehen
   ================================================================= */
async function hochziehen(ctx) {
  const z = ctx.z;
  if (z.stufe !== 'ende') return;
  z.stufe = 'hoch';
  zeige(ctx);
  ctx.status('Ratsch … ratsch … ratsch …');
  ctx.el('.s3-knoten').style.opacity = 1;
  const volk = ctx.el('.s3-buehnenvolk');
  const lage = ctx.el('.s3-scherben');
  const v = Object.assign({}, z.L);
  for (let i = 1; i <= 4; i++) {
    const k = i / 4;
    ctx.ton('knarren');
    await fliege(ctx, {
      x: misch(v.x, HEIM.x, sanft(k)), y: misch(v.y, HEIM.y, k), r: misch(v.r, 0, k) + (i < 4 ? (i % 2 ? 7 : -7) : 0),
      s: misch(v.s, 1, Math.min(1, k * 1.4)), sy: misch(v.sy, 1, Math.min(1, k * 1.6))
    }, 460);
    await ctx.wait(150);
  }
  volk.appendChild(ctx.el('.s3-luster'));
  lage.style.transition = 'opacity 1.2s'; lage.style.opacity = 0;
  ctx.later(1300, () => (lage.innerHTML = ''));
  klasse(ctx, '.s3-luster', 's3-erloschen', false);
  ctx.el('.s3-halo').style.opacity = 1;
  ctx.el('.s3-dunkel').style.opacity = 0;
  portraits(ctx);
  ctx.ton('spieluhr');
  [[800, 250], [600, 300], [1000, 300], [800, 430]].forEach(([x, y], i) => ctx.later(i * 160, () => ctx.fx.funken(x, y, { n: 18, farbe: '#fff3c0', kraft: 300 })));
  z.stufe = 'fertig';
  const d = ctx.neueFigur('.s3-buehnenvolk', 'drusilla', { x: 520, y: 926, s: 0.94, mood: 'schlau', id: 'drusilla' });
  if (d.animate) d.firstElementChild.parentNode.querySelector('.fig-flip').animate([{ opacity: 0 }, { opacity: 0.86 }], { duration: 900 });
  ctx.status('Alles glänzt wieder. Fast alles. „Von vorn“ lässt den Unfall erneut passieren.');
  await ctx.wait(900);
  ctx.say(d, 'Wie neu. Vom Anwalt lässt sich das leider nicht behaupten.', { art: 'geist', ms: 4200 });
}

/* =================================================================
   Kleine Entdeckungen
   ================================================================= */
function entdeckungen(ctx) {
  const z = ctx.z;
  ctx.klick('bildlucy', (ev, el) => {
    if (z.bild) return;
    z.bild = true;
    ctx.mood('bild-lucy', 'boese');
    el.querySelector('.s3-hoerner').setAttribute('opacity', 1);
    ctx.ton('kichern');
    ctx.say(el, 'Diese unschuldigen Augen könnten doch niemandem etwas zuleide tun.', { wer: 'Graf Thaddäus', ms: 3000 });
    ctx.later(3000, () => { z.bild = false; ctx.mood('bild-lucy', 'lieb'); el.querySelector('.s3-hoerner').setAttribute('opacity', 0); });
  });
  ctx.klick('ahnin', (ev, el) => {
    if (z.ahnin) return;
    z.ahnin = true;
    ctx.mood('bild-ahnin', 'schreck');
    ctx.ton('mhm');
    ctx.say(el, 'Unter dem Leuchter steht man nicht. Das weiß hier jedes Porträt.', { wer: 'Ahnin', art: 'geist', ms: 3000 });
    ctx.later(1200, () => ctx.mood('bild-ahnin', 'schlau'));
    ctx.later(3200, () => { z.ahnin = false; ctx.mood('bild-ahnin', 'neutral'); });
  });
  ctx.klick('wappen', (ev, el) => {
    const falke = el.querySelector('.s3-falke');
    if (falke.classList.contains('s3-flattert')) return;
    falke.classList.add('s3-flattert');
    ctx.ton('quietsch');
    ctx.fx.funken(1081, 235, { n: 16, farbe: '#ffe9a0', kraft: 300 });
    wort(ctx, 1081, 415, 'Kriiih!', 's3-note');
    ctx.later(1400, () => falke.classList.remove('s3-flattert'));
  });
  ctx.klick('fenster', () => {
    const w = ctx.el('.s3-wetter');
    if (w.animate) w.animate([{ opacity: 0 }, { opacity: ctx.ruhig ? 0.3 : 0.95 }, { opacity: 0.1 }, { opacity: ctx.ruhig ? 0 : 0.8 }, { opacity: 0 }], { duration: 600 });
    ctx.ton('donner');
    if (z.stufe === 'empfang') ctx.say('lucy', 'Muhahahaha!', { art: 'rufen', ms: 1500 });
  });
  ctx.klick('maus', () => {
    const m = ctx.el('.s3-maus-lauf');
    if (z.maus || !m.animate) return;
    z.maus = true;
    ctx.ton('quietsch');
    wort(ctx, 1230, 790, 'Fiep!', 's3-note');
    m.animate([
      { transform: 'translate(0px, 0px)', opacity: 1 },
      { transform: 'translate(-60px, 140px)', opacity: 1, offset: 0.12 },
      { transform: 'translate(-480px, 128px)', opacity: 1, offset: 0.35 },
      { transform: 'translate(-640px, 146px)', opacity: 1, offset: 0.45 },
      { transform: 'translate(-1100px, 132px)', opacity: 1, offset: 0.68 },
      { transform: 'translate(-1100px, 132px)', opacity: 0, offset: 0.7 },
      { transform: 'translate(0px, 0px)', opacity: 0, offset: 0.92 },
      { transform: 'translate(0px, 0px)', opacity: 1 }
    ], { duration: ctx.ruhig ? 10 : 3600 });
    ctx.later(3700, () => (z.maus = false));
  });
  ctx.klick('kristall', () => {
    if (z.klang || (z.stufe !== 'empfang' && z.stufe !== 'fertig')) return;
    z.klang = true;
    klasse(ctx, '.s3-luster', 's3-zappelt', true);
    ctx.ton('spieluhr');
    [[640, 300], [800, 380], [960, 300]].forEach(([x, y], i) => ctx.later(i * 130, () => ctx.fx.funken(x, y, { n: 12, farbe: '#fff3c0', kraft: 240 })));
    wort(ctx, 800, 500, 'Klingeling …', 's3-note');
    ctx.later(1300, () => { z.klang = false; klasse(ctx, '.s3-luster', 's3-zappelt', false); });
  });
}

/* Anwalt als Marionette: mit Maus oder Finger hin und her ziehen */
function marionette(ctx) {
  const z = ctx.z, svg = ctx.svg, a = ctx.el('adrian');
  a.addEventListener('pointerdown', ev => {
    if (z.stufe !== 'tanz') return;
    ev.preventDefault();
    try { svg.setPointerCapture(ev.pointerId); } catch (e) { /* egal */ }
    z.zieh = { x0: ctx.zeiger(ev).x, seite: 0 };
  });
  svg.addEventListener('pointermove', ev => {
    if (!z.zieh || z.stufe !== 'tanz') return;
    const r = klemme((ctx.zeiger(ev).x - z.zieh.x0) * 0.2, -24, 24);
    ctx.bewege(a, { rot: r, x: 778 + r * 0.8 }, 0);
    ctx.bewege('lucy', { x: 906 + r * 1.3 }, 0);
    const seite = r > 11 ? 1 : r < -11 ? -1 : 0;
    if (seite && seite !== z.zieh.seite) {
      z.zieh.seite = seite;
      ctx.arm(a, seite > 0 ? 'r' : 'l', 140); ctx.arm(a, seite > 0 ? 'l' : 'r', 25);
      ctx.ton('klick');
      ctx.fx.steigen(800 + seite * 90, 520, { n: 2, farbe: '#ffd2ea', r: 15, breite: 30, dauer: 1200, zeichen: '♫' });
      z.zieh.zahl = (z.zieh.zahl || 0) + 1;
      if (z.zieh.zahl % 2 === 0) schritt(ctx, z.zuege % 2 ? 'zug' : 'schwung');
    }
  });
  const los = () => {
    if (!z.zieh) return;
    z.zieh = null;
    z.letzterZug = jetzt();
    if (z.stufe === 'tanz') { ctx.bewege(a, { rot: 0, x: 778 }, 300); ctx.bewege('lucy', { x: 906 }, 300); }
  };
  svg.addEventListener('pointerup', los);
  svg.addEventListener('pointercancel', los);
}

CS.station('s3', {
  init(ctx) {
    ctx.z = { stufe: 'empfang', akt: 0, L: Object.assign({}, HEIM), lach: 0, haelt: false, griff: false, lose: false };
    kulisse(ctx);
    ctx.el('.s3-luster').innerHTML = lusterMarkup();
    setzeLuster(ctx, HEIM);
    ctx.halt('graf', 'l', 'gehstock');
    ctx.klick('los', () => loesen(ctx));
    ctx.halten('halten', { start: () => packen(ctx), ende: () => lassen(ctx) });
    ctx.klick('massage', () => druecken(ctx));
    ctx.klick('graf', () => grafKommt(ctx));
    ctx.klick('tanz-hueft', () => tanz(ctx, 'hueft'));
    ctx.klick('tanz-arme', () => tanz(ctx, 'arme'));
    ctx.klick('tanz-dreh', () => tanz(ctx, 'dreh'));
    ctx.klick('hoch', () => hochziehen(ctx));
    entdeckungen(ctx);
    marionette(ctx);
    leben(ctx);
    zeige(ctx, 'los');
    ctx.status('Hoher Besuch in der Halle. Lucy hat da so einen Gedanken …');
  },

  enter(ctx) {
    const z = ctx.z;
    if (z.begruesst || z.stufe !== 'empfang') return;
    z.begruesst = true;
    const sag = (ms, wer, text, opt) => ctx.later(ms, () => { if (z.stufe === 'empfang') ctx.say(wer, text, opt); });
    sag(1600, 'graf', 'Herzlich willkommen! Wie schön, euch zu sehen!', { ms: 2600 });
    sag(4500, 'clara', 'Schön, euch kennenzulernen, Großvater!', { ms: 2500 });
    sag(7300, 'graf', 'Hier seid ihr sicher.', { ms: 2000 });
    sag(8900, 'lucy', 'Total sicher …', { art: 'fluestern', ms: 2600 });
  },

  leave(ctx) {
    if (ctx.z.haelt) beruhigen(ctx);
  },

  demo(ctx) {
    ctx.vonVorn();
    ctx.neu();
    const z = ctx.z;
    z.begruesst = true;
    leben(ctx);
    ['graf', 'mia', 'clara'].forEach(k => fort(ctx, k, true));
    zeige(ctx, 'halten');
    ctx.el('.s3-knoten').style.opacity = 0;
    ctx.mood('wilson', 'schreck');
    ctx.arm('wilson', 'r', 150);
    ctx.mood('lucy', 'schlau');
    z.griff = true;
    z.stufe = 'seil';
    z.lach = 0.9;
    z.zuck = z.kille = 0;
    setzeLuster(ctx, { y: HEIM.y + 96, r: -4 });
    ctx.later(120, () => sturz(ctx, { weiter: false }));
    ctx.later(1100, () => {
      ctx.mood('lucy', 'froh');
      ctx.arm('lucy', 'l', -30); ctx.arm('lucy', 'r', -30);
    });
    ctx.later(2300, () => ctx.say('lucy', 'Das war ein Unfall.', { ms: 2000 }));
    ctx.later(4300, () => { zeige(ctx); bergen(ctx, ++z.akt); });
  }
});
