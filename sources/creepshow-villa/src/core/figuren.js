/* Figurenfundus: alle Rollen als Papiertheater-Figuren aus reinem SVG.
 * Ursprung (0,0) liegt zwischen den Füßen, Erwachsene sind etwa 420 Einheiten hoch. */
(function () {
  'use strict';
  const CS = (window.CS = window.CS || {});

  const KANTE = 'stroke="rgba(255,240,212,.38)" stroke-width="2.5" stroke-linejoin="round"';
  const p = (d, fill, extra = KANTE) => `<path d="${d}" fill="${fill}" ${extra}/>`;
  const c = (cx, cy, r, fill, extra = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${extra}/>`;
  const e = (cx, cy, rx, ry, fill, extra = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
  const r = (x, y, w, h, fill, rx = 0, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" ${extra}/>`;
  const l = (d, stroke, w = 4, extra = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;

  /* ---------- Gesicht ---------- */
  const TINTE = '#2a1626';
  function augen(o) {
    const iris = o.iris || TINTE;
    const kajal = o.kajal ? l('M-37 -349 q14 -13 30 -2', TINTE, 3.5) + l('M7 -351 q16 -11 30 2', TINTE, 3.5) + l('M-37 -348 l-10 -3', TINTE, 3) + l('M37 -348 l10 -3', TINTE, 3) : '';
    const wimpern = o.wimpern ? l('M-33 -353 l-7 -6 M33 -353 l7 -6', TINTE, 3) : '';
    const offen = (rx, ry) =>
      [-21, 21].map(x => e(x, -343, rx, ry, '#fff8ee') + c(x, -342, Math.min(rx, ry) * 0.68, iris) + c(x + 3, -346, 2.6, '#fff')).join('');
    return `<g class="fig-augen">
      <g class="a-offen">${offen(10, 12)}${wimpern}</g>
      <g class="a-gross">${offen(13, 16)}</g>
      <g class="a-schmal">${offen(10, 8)}${l('M-33 -353 L-9 -346 M33 -353 L9 -346', o.haut, 6)}${wimpern}</g>
      <g class="a-zu">${l('M-31 -343 q10 9 20 0 M11 -343 q10 9 20 0', TINTE, 4)}</g>
      <g class="a-x">${l('M-29 -352 l17 17 M-12 -352 l-17 17 M12 -352 l17 17 M29 -352 l-17 17', TINTE, 4.5)}</g>
      ${kajal}
    </g>`;
  }
  function brauen(farbe) {
    return `<g class="fig-brauen">
      <g class="b-neutral">${l('M-33 -363 q12 -6 23 -1 M10 -364 q11 -5 23 1', farbe, 4.5)}</g>
      <g class="b-boese">${l('M-35 -369 L-10 -356 M35 -369 L10 -356', farbe, 5.5)}</g>
      <g class="b-hoch">${l('M-33 -368 q12 -12 23 -4 M10 -372 q11 -8 23 4', farbe, 4.5)}</g>
      <g class="b-sorge">${l('M-34 -359 L-11 -369 M34 -359 L11 -369', farbe, 4.5)}</g>
    </g>`;
  }
  function mund(lippe) {
    return `<g class="fig-mund">
      <g class="m-neutral">${l('M-11 -312 q11 5 22 0', lippe, 4.5)}</g>
      <g class="m-froh">${p('M-20 -318 q20 30 40 0 q-20 6 -40 0 Z', '#5a1930', `stroke="${lippe}" stroke-width="3"`)}${p('M-14 -316 q14 5 28 0 l-2 4 q-12 4 -24 0 Z', '#fff', 'stroke="none"')}</g>
      <g class="m-boese">${l('M-18 -312 q16 12 38 -8', lippe, 5)}</g>
      <g class="m-schreck">${e(0, -309, 11, 15, '#4a1226', `stroke="${lippe}" stroke-width="3"`)}</g>
      <g class="m-traurig">${l('M-14 -306 q14 -13 28 0', lippe, 4.5)}</g>
      <g class="m-ko">${l('M-17 -308 q8 -9 17 0 t17 0', lippe, 4)}${p('M2 -308 q4 18 15 12 q4 -8 -3 -13 Z', '#e4687c', 'stroke="none"')}</g>
      <g class="m-rede">${e(0, -311, 12, 9, '#4a1226', `stroke="${lippe}" stroke-width="3"`)}</g>
    </g>`;
  }

  /* ---------- Haare ---------- */
  const HAAR = {
    keine: () => ['', ''],
    lang: f => [
      p('M-70 -350 C-80 -440 80 -440 70 -350 C76 -290 92 -250 70 -215 C50 -232 40 -250 38 -280 L-38 -280 C-40 -250 -50 -232 -70 -215 C-92 -250 -76 -290 -70 -350 Z', f),
      p('M-62 -345 C-70 -430 70 -432 62 -345 C50 -372 30 -388 8 -392 C-6 -368 -34 -356 -62 -345 Z', f)
    ],
    wellig: f => [
      p('M-72 -352 C-86 -444 86 -444 72 -352 q22 18 4 40 q22 22 0 42 q16 24 -14 38 q-18 -8 -16 -30 L-46 -262 q2 22 -16 30 q-30 -14 -14 -38 q-22 -20 0 -42 q-18 -22 -2 -40 Z', f),
      p('M-62 -346 C-68 -430 70 -432 62 -346 C48 -386 12 -396 -10 -382 C-22 -366 -40 -358 -62 -346 Z', f)
    ],
    zoepfe: f => [
      [-1, 1].map(s => e(s * 72, -318, 20, 24, f, KANTE) + e(s * 80, -283, 16, 21, f, KANTE) + e(s * 83, -254, 11, 15, f, KANTE) + c(s * 82, -268, 7, '#e0b45a')).join(''),
      p('M-62 -344 C-70 -428 70 -428 62 -344 C48 -372 30 -380 14 -378 L4 -366 L-4 -380 C-26 -378 -48 -368 -62 -344 Z', f)
    ],
    dutt: f => [
      c(0, -428, 30, f, KANTE) + p('M-66 -345 C-74 -430 74 -430 66 -345 L50 -310 L-50 -310 Z', f),
      p('M-61 -345 C-64 -424 64 -424 61 -345 C40 -384 -40 -384 -61 -345 Z', f)
    ],
    turm: f => [
      p('M-66 -340 C-90 -400 -60 -420 -52 -430 C-80 -470 -40 -510 -12 -492 C0 -530 52 -520 46 -482 C84 -480 84 -430 52 -424 C70 -410 86 -390 66 -340 Z', f),
      p('M-61 -345 C-62 -420 62 -420 61 -345 C44 -378 10 -396 -6 -386 C-22 -372 -44 -366 -61 -345 Z', f)
    ],
    kurz: f => ['', p('M-63 -338 C-76 -428 70 -440 64 -340 C56 -360 54 -372 44 -378 C20 -366 -22 -372 -40 -386 C-52 -374 -60 -358 -63 -338 Z', f)],
    scheitel: f => ['', p('M-62 -338 C-72 -420 -30 -420 -18 -412 C20 -438 76 -408 63 -338 C54 -366 40 -384 -16 -388 C-34 -376 -54 -366 -62 -338 Z', f)],
    wild: f => [
      p('M-60 -330 L-96 -350 L-68 -366 L-98 -400 L-62 -398 L-74 -446 L-34 -422 L-24 -466 L2 -428 L34 -460 L38 -420 L82 -438 L64 -396 L98 -388 L68 -366 L94 -340 L60 -330 Z', f),
      p('M-58 -352 L-52 -392 L-28 -380 L-12 -402 L6 -382 L30 -400 L34 -376 L56 -386 L60 -352 C34 -388 -30 -388 -58 -352 Z', f)
    ],
    kranz: f => [
      p('M-66 -352 q-18 10 -8 34 q4 20 22 16 L-52 -356 Z M66 -352 q18 10 8 34 q-4 20 -22 16 L52 -356 Z', f),
      l('M-30 -396 q18 -12 40 -6 M-12 -402 q20 -8 34 2', f, 4)
    ],
    glatt: f => ['', p('M-62 -344 C-68 -424 68 -424 62 -344 C52 -384 20 -392 -6 -390 C-30 -388 -52 -374 -62 -344 Z', f) + l('M-30 -396 q26 -14 60 6 M-44 -380 q30 -20 76 -6', 'rgba(255,255,255,.25)', 2.5)],
    bob: f => [
      p('M-70 -348 C-82 -440 82 -440 70 -348 L76 -282 L40 -282 L-40 -282 L-76 -282 Z', f),
      p('M-62 -360 C-62 -430 62 -430 62 -360 L40 -368 L-40 -368 L-62 -360 Z', f)
    ]
  };

  /* ---------- Beine & Rümpfe ---------- */
  function beine(farbe, schuh, kurzeHose, haut) {
    const bein = x => kurzeHose
      ? r(x - 14, -140, 28, 52, farbe, 8) + r(x - 11, -95, 22, 90, haut, 9)
      : r(x - 15, -140, 30, 132, farbe, 10);
    return [-24, 24].map(x => bein(x) + p(`M${x - 18} 0 q-2 -22 18 -22 q22 0 22 22 Z`, schuh)).join('');
  }
  const RUMPF = {
    kleid: (o) => p('M-48 -268 Q-56 -230 -36 -186 L-104 -22 Q0 8 104 -22 L36 -186 Q56 -230 48 -268 Q24 -290 0 -288 Q-24 -290 -48 -268 Z', o.farbe) +
      p('M-36 -188 Q0 -174 36 -188 L40 -170 Q0 -156 -40 -170 Z', o.akzent) +
      p('M-22 -286 L0 -240 L22 -286 Q0 -276 -22 -286 Z', o.akzent) +
      l('M-60 -60 Q0 -42 60 -60 M-78 -38 Q0 -16 78 -38', o.akzent, 4) +
      l('M-18 -168 L-42 -30 M18 -168 L42 -30', 'rgba(0,0,0,.22)', 5),
    nachthemd: (o) => p('M-44 -272 Q-54 -220 -72 -46 Q0 -22 72 -46 Q54 -220 44 -272 Q0 -292 -44 -272 Z', o.farbe) +
      l('M-20 -250 L-30 -52 M14 -240 L24 -50 M-44 -60 Q0 -42 44 -60', 'rgba(60,30,60,.18)', 4) +
      p('M-22 -284 Q0 -258 22 -284 Q0 -274 -22 -284 Z', o.akzent) + c(0, -250, 4, o.akzent) + c(0, -232, 4, o.akzent),
    anzug: (o) => p('M-52 -270 Q-60 -200 -48 -128 L48 -128 Q60 -200 52 -270 Q0 -292 -52 -270 Z', o.farbe) +
      p('M-22 -280 L0 -200 L22 -280 Q0 -290 -22 -280 Z', o.hemd || '#f4efe4') +
      l('M-26 -279 L0 -196 L26 -279', 'rgba(0,0,0,.35)', 4) +
      p('M-7 -272 L7 -272 L11 -214 L0 -200 L-11 -214 Z', o.akzent) + c(0, -172, 4.5, '#e0b45a') + c(0, -150, 4.5, '#e0b45a'),
    frack: (o) => p('M-48 -130 L-62 -34 L-30 -46 L-14 -130 Z M48 -130 L62 -34 L30 -46 L14 -130 Z', o.farbe) +
      p('M-52 -270 Q-60 -200 -48 -128 L48 -128 Q60 -200 52 -270 Q0 -292 -52 -270 Z', o.farbe) +
      p('M-24 -281 L0 -150 L24 -281 Q0 -290 -24 -281 Z', '#f7f3ea') + p('M-18 -214 L0 -150 L18 -214 Z', o.akzent) +
      p('M-2 -270 L-20 -280 L-20 -260 Z M2 -270 L20 -280 L20 -260 Z', '#17101c') + c(0, -270, 5, '#17101c') +
      c(0, -236, 3.5, '#2a1626') + c(0, -222, 3.5, '#2a1626'),
    kittel: (o) => p('M-52 -272 Q-62 -180 -66 -62 L-6 -56 L0 -140 L6 -56 L66 -62 Q62 -180 52 -272 Q0 -292 -52 -272 Z', o.farbe) +
      p('M-20 -282 L0 -226 L20 -282 Q0 -290 -20 -282 Z', o.hemd || '#6a4b8c') + l('M0 -226 L0 -140', 'rgba(0,0,0,.2)', 3) +
      r(-46, -150, 26, 26, 'none', 3, 'stroke="rgba(0,0,0,.22)" stroke-width="3"') + r(20, -150, 26, 26, 'none', 3, 'stroke="rgba(0,0,0,.22)" stroke-width="3"') +
      r(-40, -164, 5, 24, '#d8474f', 2) + c(8, -204, 4.5, '#4a3a52') + c(8, -178, 4.5, '#4a3a52'),
    kochjacke: (o) => p('M-64 -270 Q-82 -190 -62 -118 L62 -118 Q82 -190 64 -270 Q0 -296 -64 -270 Z', o.farbe) +
      l('M16 -270 Q4 -200 10 -122', 'rgba(0,0,0,.18)', 4) + [-244, -214, -184, -154].map(y => c(-14, y, 5, '#3a2a40') + c(34, y, 5, '#3a2a40')).join('') +
      p('M-24 -284 Q0 -260 24 -284 L10 -252 L-10 -252 Z', o.akzent) + p('M-60 -140 L60 -140 L66 -56 L-66 -56 Z', '#e9e2d2'),
    latz: (o) => p('M-48 -270 Q-56 -200 -46 -126 L46 -126 Q56 -200 48 -270 Q0 -290 -48 -270 Z', o.hemd) +
      p('M-34 -214 L34 -214 L46 -124 L-46 -124 Z', o.farbe) + l('M-30 -212 L-38 -274 M30 -212 L38 -274', o.farbe, 11) +
      c(-28, -204, 5, '#e0b45a') + c(28, -204, 5, '#e0b45a') + r(-16, -188, 32, 26, o.akzent, 4),
    hemd: (o) => p('M-46 -270 Q-54 -200 -44 -126 L44 -126 Q54 -200 46 -270 Q0 -290 -46 -270 Z', o.farbe) +
      p('M-20 -282 L0 -262 L20 -282 Q0 -290 -20 -282 Z', o.akzent) + r(-46, -142, 92, 16, '#3b2630', 4) + c(0, -134, 6, '#e0b45a') +
      (o.flicken ? r(-34, -206, 24, 22, o.akzent, 3, 'stroke="#f1e4c6" stroke-width="2" stroke-dasharray="5 4"') : ''),
    weste: (o) => p('M-48 -270 Q-56 -200 -46 -124 L46 -124 Q56 -200 48 -270 Q0 -290 -48 -270 Z', '#f1ece0') +
      p('M-48 -270 L-14 -282 L0 -214 L14 -282 L48 -270 Q56 -200 46 -128 L0 -112 L-46 -128 Q-56 -200 -48 -270 Z', o.farbe) +
      c(0, -190, 4.5, '#e0b45a') + c(0, -166, 4.5, '#e0b45a') + c(0, -142, 4.5, '#e0b45a') + p('M-2 -270 L-18 -279 L-18 -261 Z M2 -270 L18 -279 L18 -261 Z', o.akzent),
    bademantel: (o) => p('M-54 -272 Q-66 -180 -86 -38 Q0 -16 86 -38 Q66 -180 54 -272 Q0 -294 -54 -272 Z', o.farbe) +
      p('M-30 -282 L14 -180 L30 -190 L-6 -286 Z M30 -282 L2 -222 L14 -200 L44 -274 Z', o.akzent) +
      p('M-58 -186 Q0 -168 58 -186 L60 -166 Q0 -148 -60 -166 Z', o.akzent) + l('M-16 -164 L-30 -100 M-2 -162 L0 -106', o.akzent, 11),
    prinzessin: (o) => p('M-42 -270 Q-48 -220 -34 -186 L-62 -20 Q0 0 62 -20 L34 -186 Q48 -220 42 -270 Q0 -288 -42 -270 Z', o.farbe) +
      p('M-52 -272 Q0 -214 52 -272 Q54 -292 30 -286 Q0 -262 -30 -286 Q-54 -292 -52 -272 Z', '#e8bd4e') +
      l('M-40 -266 Q0 -226 40 -266', '#2a8f9c', 6) + p('M-36 -190 L36 -190 L34 -170 L-34 -170 Z', '#e8bd4e') +
      p('M-12 -170 L12 -170 L22 -26 L-22 -26 Z', '#e8bd4e') + l('M-8 -150 h16 M-10 -120 h20 M-12 -90 h24 M-14 -60 h28', '#2a8f9c', 6),
    mumie: (o) => p('M-48 -272 Q-58 -170 -40 -20 L40 -20 Q58 -170 48 -272 Q0 -292 -48 -272 Z', o.farbe) +
      l('M-50 -252 L50 -232 M-52 -214 L52 -226 M-52 -196 L48 -170 M-48 -150 L50 -158 M-48 -128 L44 -100 M-42 -80 L46 -88 M-42 -60 L40 -40', '#a99a76', 5) +
      l('M46 -170 q26 22 20 60', o.farbe, 9),
    geist: (o) => p('M-48 -270 Q-58 -220 -38 -188 C-70 -140 -92 -90 -84 -46 q22 -18 30 4 q16 -22 30 6 q6 26 -14 40 q54 -4 58 -50 q16 20 34 2 q10 -16 28 2 C96 -110 62 -150 38 -188 Q58 -220 48 -270 Q0 -294 -48 -270 Z', o.farbe) +
      p('M-36 -188 Q0 -172 36 -188 L40 -170 Q0 -154 -40 -170 Z', o.akzent) + l('M-20 -166 q-14 50 -40 96 M18 -164 q8 52 36 90 M0 -160 q-6 46 -14 80', o.akzent, 4) +
      p('M-48 -270 L-78 -330 L-30 -292 Z M48 -270 L78 -330 L30 -292 Z', o.akzent) + c(0, -254, 10, '#e9fff4') + c(0, -254, 4, o.akzent)
  };

  /* ---------- Requisiten in der Hand (Griffpunkt bei 0,0) ---------- */
  const HALT = {
    degen: () => l('M0 0 L0 -170', '#dfe6f2', 6) + l('M-22 -6 Q0 6 22 -6', '#e0b45a', 7) + l('M0 2 L0 18', '#6b3a2a', 8) + c(0, -172, 3, '#fff'),
    stock: () => l('M0 20 L4 -150 M3 -90 l22 -24', '#8a5a34', 10),
    gehstock: () => l('M0 -6 L8 158', '#5b3520', 11) + c(0, -8, 12, '#e0b45a'),
    pfanne: () => l('M0 8 L0 -48', '#2d2530', 11) + e(0, -84, 42, 38, '#3a3240', KANTE) + e(0, -84, 30, 27, '#221c28'),
    messer: () => l('M0 14 L0 -12', '#4a2a1c', 11) + p('M-6 -12 L-6 -86 Q18 -66 9 -12 Z', '#dfe6f2'),
    feder: () => p('M0 6 C-30 -40 -14 -100 8 -128 C32 -92 26 -40 0 6 Z', '#f4b8d6') + l('M0 16 L8 -124', '#a85a86', 3),
    faecher: () => p('M0 6 L-62 -62 Q0 -122 62 -62 Z', '#c9366f') + l('M0 6 L-40 -80 M0 6 L0 -92 M0 6 L40 -80', '#e0b45a', 3),
    koffer: () => r(-38, 6, 76, 56, '#7a4b2a', 8, KANTE) + l('M-14 6 q0 -16 14 -16 q14 0 14 16', '#4a2a18', 6) + r(-38, 28, 76, 6, '#4a2a18'),
    kerze: () => r(-7, -50, 14, 56, '#f4ead0', 4) + p('M0 -82 q15 20 0 30 q-15 -10 0 -30 Z', '#ffb347', 'class="cs-flamme"'),
    kanuele: () => r(-7, -52, 14, 44, '#bfe9ff', 3) + r(-4, -40, 8, 30, '#6fe08a') + l('M0 -52 L0 -74 M0 -8 L0 8 M-10 8 h20', '#cfd8e4', 3),
    kaese: () => p('M-30 4 L30 4 L30 -22 L-30 -4 Z', '#f6c845') + c(8, -6, 4, '#d9a521') + c(20, -12, 3, '#d9a521') + c(-10, -2, 2.5, '#d9a521'),
    urkunde: () => r(-24, -62, 48, 66, '#f1e4c6', 3, KANTE) + l('M-14 -48 h28 M-14 -36 h28 M-14 -24 h18', '#6b4a3a', 3) + c(8, -10, 9, '#a3213a'),
    zigarre: () => l('M0 0 L34 -16', '#7a4a2a', 10) + c(36, -17, 5, '#ff7a3c'),
    klemmbrett: () => r(-26, -54, 52, 68, '#8a5a34', 4) + r(-20, -44, 40, 52, '#f1e4c6') + r(-10, -58, 20, 10, '#9aa4b4', 3),
    loeffel: () => l('M0 14 L0 -46', '#b9a27a', 7) + e(0, -60, 14, 20, '#b9a27a'),
    recorder: () => r(-30, -40, 60, 44, '#35303f', 7, KANTE) + c(-13, -24, 9, '#cfd8e4') + c(13, -24, 9, '#cfd8e4') + c(20, -4, 3, '#ff4a4a'),
    fackel: () => l('M0 20 L0 -40', '#6b3a1e', 11) + p('M0 -96 q30 34 0 58 q-30 -24 0 -58 Z', '#ff8a2a', 'class="cs-flamme"'),
    sack: () => p('M-8 -4 Q-40 20 -30 66 L30 66 Q40 20 8 -4 Z', '#a8895a') + l('M-10 0 h20', '#6b4a2a', 5),
    seil: () => l('M0 0 q30 30 0 55 t8 60', '#c9a46a', 7) + c(0, 0, 14, 'none', 'stroke="#c9a46a" stroke-width="7"'),
    hammer: () => l('M0 18 L0 -52', '#8a5a34', 10) + r(-28, -74, 56, 28, '#8b93a5', 5, KANTE),
    karte: () => p('M-46 -44 L-15 -52 L15 -42 L46 -52 L46 6 L15 16 L-15 6 L-46 14 Z', '#e9dcb4') + l('M-30 -24 q20 20 30 -6 t30 6', '#a3213a', 3, 'stroke-dasharray="6 5"'),
    tablett: () => e(0, -4, 52, 9, '#cfd8e4', KANTE) + c(-22, -13, 11, '#8fd46a') + c(4, -13, 11, '#8fd46a') + c(28, -13, 11, '#8fd46a')
  };

  /* ---------- Rollen ---------- */
  const H = { hell: '#f6d3b4', mittel: '#e9b891', warm: '#f0c3a0', geist: '#d6fff0', zombie: '#b4cc98', alt: '#ecc9b0' };
  const ROLLEN = {
    drusilla: { name: 'Drusilla', haut: H.geist, haar: ['turm', '#a8e8d0'], rumpf: 'geist', farbe: '#6cc7a6', akzent: '#2f8f7c', lippe: '#2f7a6a', iris: '#14544a', wimpern: true, geist: true },
    clara: { name: 'Clara', haut: H.hell, haar: ['wellig', '#6b3a22'], rumpf: 'kleid', farbe: '#5b2a74', akzent: '#e0b45a', lippe: '#a8404e', iris: '#3a2414', wimpern: true,
      kostueme: { nacht: { rumpf: 'nachthemd', farbe: '#e8e0ee', akzent: '#9a7ab8' }, aegypten: { rumpf: 'prinzessin', farbe: '#f5efdc', haar: ['bob', '#1c1420'], extra: 'diadem', kajal: true } } },
    mia: { name: 'Mia', kind: true, haut: H.warm, haar: ['zoepfe', '#c4602a'], rumpf: 'kleid', farbe: '#2f6f7c', akzent: '#f0c869', lippe: '#a8404e', iris: '#2c4a34', sommersprossen: true,
      kostueme: { nacht: { rumpf: 'nachthemd', farbe: '#f3dfc9', akzent: '#c4602a' } } },
    schniebli: { name: 'Herr Schniebli', haut: H.mittel, haar: ['kranz', '#6b5a4a'], rumpf: 'weste', farbe: '#6d4a2c', akzent: '#7a2430', hose: '#3a2e28', lippe: '#8a4a40', breit: 1.18, extra: 'schnurrbart', extraFarbe: '#4a3426' },
    adrian: { name: 'Dr. Düsterwald', haut: H.hell, haar: ['scheitel', '#2e2430'], rumpf: 'anzug', farbe: '#34466a', akzent: '#8a2438', hose: '#28324c', lippe: '#8a4a48', extra: 'brille',
      kostueme: { zombie: { haut: H.zombie, haar: ['wild', '#2e2430'], extra: 'zombie' } } },
    bruno: { name: 'Bruno', kind: true, haut: H.mittel, haar: ['kurz', '#4a2e1c'], rumpf: 'hemd', farbe: '#6d6a48', akzent: '#8a5a34', hose: '#4a3a2a', lippe: '#8a4a40', extra: 'kappe', extraFarbe: '#5a4632', flicken: true, breit: 1.12, kurzeHose: true },
    karl: { name: 'Karl', kind: true, haut: H.hell, haar: ['kurz', '#b98a4a'], rumpf: 'hemd', farbe: '#4a5a72', akzent: '#a8895a', hose: '#38323c', lippe: '#8a4a40', extra: 'kappe', extraFarbe: '#6b3a3a', flicken: true, kurzeHose: true },
    suzie: { name: 'Suzie', kind: true, haut: H.mittel, haar: ['dutt', '#2c1c18'], rumpf: 'kleid', farbe: '#7a4a58', akzent: '#c9a46a', lippe: '#8a3a48', wimpern: true },
    emil: { name: 'Emil', haut: H.hell, haar: ['wild', '#f0cc62'], rumpf: 'hemd', farbe: '#d9702f', akzent: '#f4dfae', hose: '#3f6b4a', lippe: '#9a4a48', iris: '#2a5a8a', klein: 0.9, extra: 'rucksack', kurzeHose: true },
    felia: { name: 'Felia', haut: H.hell, haar: ['bob', '#241628'], rumpf: 'kleid', farbe: '#43204e', akzent: '#d4508a', lippe: '#8a2a4a', iris: '#5a2a5a', wimpern: true, klein: 0.88, extra: 'schleife', extraFarbe: '#d4508a' },
    fiona: { name: 'Fiona', haut: H.hell, haar: ['zoepfe', '#241628'], rumpf: 'kleid', farbe: '#1f3f4e', akzent: '#4fd0c0', lippe: '#8a2a4a', iris: '#1a5a5a', wimpern: true, klein: 0.85, extra: 'schleife', extraFarbe: '#4fd0c0' },
    viktor: { name: 'Viktor', haut: H.warm, haar: ['wild', '#a9a2b4'], rumpf: 'kittel', farbe: '#eef0e8', akzent: '#6a4b8c', hose: '#3a3448', lippe: '#8a4a40', iris: '#4a5a2a', extra: 'schutzbrille' },
    wilson: { name: 'Wilson', haut: H.alt, haar: ['glatt', '#b8b4bc'], rumpf: 'frack', farbe: '#1c1626', akzent: '#7a6a8a', hose: '#1c1626', lippe: '#8a5048', handschuh: true },
    jacques: { name: 'Jacques', haut: H.mittel, haar: ['kurz', '#2a1c18'], rumpf: 'kochjacke', farbe: '#f6f2e8', akzent: '#b02c3c', hose: '#3a3440', lippe: '#7a3a34', breit: 1.22, extra: 'koch' },
    graf: { name: 'Graf Thaddäus', haut: H.alt, haar: ['kranz', '#f0ecf4'], rumpf: 'frack', farbe: '#5a1c4a', akzent: '#e0b45a', hose: '#2c1830', lippe: '#8a5048', iris: '#3a4a6a', extra: 'greis',
      kostueme: { nacht: { rumpf: 'nachthemd', farbe: '#cdd8ee', akzent: '#6a7ab8', extra: 'greisnacht' } } },
    lucy: { name: 'Lucy', haut: H.hell, haar: ['wellig', '#e9c66a'], rumpf: 'kleid', farbe: '#a3174a', akzent: '#1d1022', lippe: '#c01840', iris: '#3a6a8a', wimpern: true,
      kostueme: { bad: { rumpf: 'bademantel', farbe: '#f29ac0', akzent: '#fbd4e4', extra: 'turban', haar: ['keine', '#e9c66a'] } } },
    heideltraut: { name: 'Heideltraut', haut: H.warm, haar: ['turm', '#9a4a2a'], rumpf: 'kleid', farbe: '#14604a', akzent: '#e8d8a0', lippe: '#a02a3a', iris: '#2a4a2a', wimpern: true, extra: 'perlen' },
    motte: { name: 'Motte', haut: H.warm, haar: ['kurz', '#7a5aa8'], rumpf: 'latz', farbe: '#7a6a52', hemd: '#c8b48a', akzent: '#e8a13c', hose: '#7a6a52', lippe: '#9a4a48', iris: '#4a2a6a', wimpern: true, klein: 0.9, extra: 'fuehler' },
    iset: { name: 'Prinzessin Iset', haut: '#d69a6c', haar: ['bob', '#17101c'], rumpf: 'prinzessin', farbe: '#f5efdc', akzent: '#e8bd4e', lippe: '#8a1c34', iris: '#14545a', kajal: true, wimpern: true, extra: 'diadem',
      kostueme: { mumie: { rumpf: 'mumie', farbe: '#ddd0aa', haut: '#ddd0aa', haar: ['keine', '#000'], extra: 'binden', kajal: false } } },
    diener: { name: 'Diener', haut: H.mittel, haar: ['scheitel', '#4a2c1c'], rumpf: 'weste', farbe: '#2f2640', akzent: '#7a2430', hose: '#231c30', lippe: '#8a4a40' },
    dienerin: { name: 'Dienerin', haut: H.hell, haar: ['dutt', '#5a3422'], rumpf: 'kleid', farbe: '#2f2640', akzent: '#efe9dc', lippe: '#9a3a48', wimpern: true, extra: 'haube' },
    bote: { name: 'Bote', haut: H.warm, haar: ['kurz', '#5a3a22'], rumpf: 'latz', farbe: '#34556a', hemd: '#c9c2b0', akzent: '#e0b45a', hose: '#34556a', lippe: '#8a4a40', extra: 'kappe', extraFarbe: '#c4502c' },
    portrait1: { name: 'Hannelore', haut: '#e6c8b4', haar: ['dutt', '#cfc8d4'], rumpf: 'kleid', farbe: '#4a2448', akzent: '#d9c28a', lippe: '#8a3a48', wimpern: true, extra: 'brille' },
    portrait2: { name: 'Brunhilde', haut: '#e9c4ac', haar: ['turm', '#8a8490'], rumpf: 'kleid', farbe: '#1f3a52', akzent: '#d9c28a', lippe: '#7a2a40', wimpern: true, extra: 'perlen' }
  };

  /* ---------- Zubehör: [hinter dem Körper, am Körper, am Kopf] ---------- */
  function zubehoer(art, o) {
    const f = o.extraFarbe || '#e0b45a';
    switch (art) {
      case 'brille': return ['', '', c(-21, -343, 17, 'none', 'stroke="#3a2a40" stroke-width="4"') + c(21, -343, 17, 'none', 'stroke="#3a2a40" stroke-width="4"') + l('M-5 -346 q5 -5 10 0', '#3a2a40', 4)];
      case 'schnurrbart': return ['', '', p('M0 -322 C-12 -332 -38 -328 -42 -308 C-26 -318 -12 -312 0 -318 C12 -312 26 -318 42 -308 C38 -328 12 -332 0 -322 Z', o.extraFarbe || '#3a2418')];
      case 'schleife': return ['', '', p('M34 -402 L12 -422 L8 -394 Z M34 -402 L62 -416 L60 -386 Z', f) + c(35, -402, 8, f, KANTE)];
      case 'kappe': return ['', '', p('M-64 -372 C-62 -434 62 -434 64 -372 Q0 -392 -64 -372 Z', f) + p('M-12 -380 Q40 -398 86 -366 Q40 -372 -12 -370 Z', f)];
      case 'rucksack': return [r(-92, -300, 184, 170, '#4f7a46', 38, KANTE) + r(-76, -338, 152, 44, '#b9855a', 22, KANTE), l('M-34 -280 L-38 -170 M34 -280 L38 -170', '#35552f', 11), ''];
      case 'schutzbrille': return ['', '', r(-52, -400, 104, 8, '#4a3a2a', 4) + [-24, 24].map(x => c(x, -396, 19, '#8fe6d4', 'stroke="#8a6a3a" stroke-width="7"') + c(x + 6, -402, 5, '#fff', 'opacity=".8"')).join('')];
      case 'koch': return ['', '', p('M-46 -388 L-50 -430 C-92 -436 -78 -496 -34 -478 C-30 -512 30 -512 34 -478 C78 -496 92 -436 50 -430 L46 -388 Q0 -402 -46 -388 Z', '#fbf8f0') + l('M-24 -430 v34 M0 -436 v34 M24 -430 v34', 'rgba(0,0,0,.12)', 4) + p('M0 -320 C-12 -332 -40 -330 -48 -304 C-28 -316 -12 -310 0 -316 C12 -310 28 -316 48 -304 C40 -330 12 -332 0 -320 Z', '#241612')];
      case 'greis': return ['', '', p('M-46 -322 C-44 -250 -20 -232 0 -214 C20 -232 44 -250 46 -322 C26 -300 -26 -300 -46 -322 Z', '#f4f0f8') + p('M0 -322 C-12 -334 -36 -330 -44 -310 C-26 -318 -10 -312 0 -317 C10 -312 26 -318 44 -310 C36 -330 12 -334 0 -322 Z', '#fff') + l('M-48 -326 l-8 4 M48 -326 l8 4 M-24 -384 q24 -8 48 0', 'rgba(90,50,40,.35)', 3)];
      case 'greisnacht': { const g = zubehoer('greis', o); return ['', '', g[2] + p('M-64 -374 C-50 -450 30 -468 66 -440 C100 -420 108 -380 100 -350 C86 -390 66 -404 54 -396 L64 -374 Q0 -398 -64 -374 Z', '#6a7ab8') + c(101, -346, 13, '#f4f0f8', KANTE)]; }
      case 'turban': return ['', '', p('M-66 -366 C-72 -428 -30 -440 -14 -432 C-30 -478 40 -500 44 -452 C80 -440 70 -392 66 -366 Q0 -394 -66 -366 Z', '#fbd4e4') + l('M-40 -418 q40 14 78 -22', '#f29ac0', 5)];
      case 'perlen': return ['', [-34, -22, -10, 2, 14, 26].map((x, i) => c(x + 4, -262 + [0, 10, 15, 15, 10, 0][i], 6, '#fbf4e6')).join(''), p('M44 -436 C70 -500 104 -500 106 -486 C84 -478 70 -454 60 -422 Z', '#e8d8a0')];
      case 'haube': return ['', r(-36, -186, 72, 120, '#efe9dc', 6), p('M-46 -396 Q0 -436 46 -396 Q22 -404 0 -396 Q-22 -404 -46 -396 Z', '#fbf8f0')];
      case 'fuehler': return [p('M-50 -240 C-150 -290 -160 -180 -86 -178 C-140 -150 -110 -80 -52 -150 Z M50 -240 C150 -290 160 -180 86 -178 C140 -150 110 -80 52 -150 Z', '#b9a37c', 'opacity=".92"'), '', l('M-22 -396 q-12 -46 -42 -54 M22 -396 q12 -46 42 -54', '#4a3a2a', 5) + e(-66, -452, 11, 7, '#e8a13c') + e(66, -452, 11, 7, '#e8a13c')];
      case 'diadem': return ['', '', p('M-62 -374 Q0 -402 62 -374 L60 -390 Q0 -420 -60 -390 Z', '#e8bd4e') + p('M-8 -404 C-18 -430 -10 -452 4 -458 C16 -446 10 -434 2 -428 C14 -420 12 -408 8 -402 Z', '#e8bd4e') + c(0, -390, 7, '#2a8f9c') + [-1, 1].map(s => p(`M${s * 62} -380 L${s * 84} -284 L${s * 58} -288 Z`, '#e8bd4e') + l(`M${s * 64} -356 l${s * 10} -2 M${s * 68} -332 l${s * 10} -2 M${s * 72} -310 l${s * 8} -2`, '#2a4f9c', 4)).join('')];
      case 'binden': return ['', '', l('M-58 -372 L56 -392 M-60 -358 L58 -362 M-58 -322 L60 -300 M-52 -296 L44 -290 M-30 -402 L34 -398', '#a99a76', 7) + l('M50 -300 q34 18 26 62', '#ddd0aa', 8)];
      case 'zombie': return ['', l('M-46 -200 l20 14 l-12 12 M24 -150 l22 -10 M-20 -128 l-8 20 l16 -6', '#12101a', 5), r(-52, -392, 74, 20, '#e9e2cc', 6, 'transform="rotate(-14 -16 -382)"') + c(-10, -386, 8, '#b02c3c', 'opacity=".8"') + e(-21, -326, 14, 6, '#6a5a8a', 'opacity=".45"') + e(21, -326, 14, 6, '#6a5a8a', 'opacity=".45"')];
      default: return ['', '', ''];
    }
  }

  function arm(seite, o, winkel, halt) {
    const s = seite === 'l' ? -1 : 1;
    const sx = s * 44, sy = -260;
    const hx = s * 68, hy = -164;
    const aermel = o.armFarbe || (o.rumpf === 'prinzessin' ? o.haut : o.rumpf === 'latz' ? o.hemd : o.rumpf === 'weste' ? '#f1ece0' : o.farbe);
    const hand = o.handschuh ? '#fbf8f0' : o.haut;
    const ding = halt && HALT[halt] ? `<g class="fig-halt" transform="translate(${hx} ${hy})">${HALT[halt]()}</g>` : `<g class="fig-halt" transform="translate(${hx} ${hy})"></g>`;
    return `<g class="fig-arm fig-arm--${seite}" style="transform-origin:${sx}px ${sy}px;transform:rotate(${-s * winkel}deg)">
      ${l(`M${sx} ${sy} Q${s * 70} -222 ${hx} ${hy - 6}`, 'rgba(255,240,212,.38)', 30)}
      ${l(`M${sx} ${sy} Q${s * 70} -222 ${hx} ${hy - 6}`, aermel, 26)}
      ${o.rumpf === 'mumie' ? l(`M${s * 52} -236 l${s * 22} 8 M${s * 56} -206 l${s * 22} 4`, '#a99a76', 5) : ''}
      ${ding}${c(hx, hy, 14, hand, KANTE)}
    </g>`;
  }

  /* ---------- Captain Kuschel (Plüschhase im Butler-Outfit) ---------- */
  function kuschel() {
    const fell = '#d9c6b4', rosa = '#f0a8b8';
    return `<g class="fig-leben">
      ${e(-26, -196, 17, 54, fell, 'transform="rotate(-12 -26 -196)" ' + KANTE)}${e(30, -186, 17, 52, fell, 'transform="rotate(28 30 -186)" ' + KANTE)}
      ${e(-26, -196, 8, 40, rosa, 'transform="rotate(-12 -26 -196)"')}${e(30, -186, 8, 38, rosa, 'transform="rotate(28 30 -186)"')}
      ${e(-26, -8, 24, 14, fell, KANTE)}${e(26, -8, 24, 14, fell, KANTE)}${e(0, -50, 44, 50, fell, KANTE)}
      ${p('M-34 -84 L0 -22 L34 -84 L40 -30 L-40 -30 Z', '#1c1626')}${p('M-16 -88 L0 -44 L16 -88 Z', '#f7f3ea')}
      <g class="fig-arm fig-arm--l">${e(-46, -56, 13, 26, fell, 'transform="rotate(28 -46 -56)" ' + KANTE)}</g>
      <g class="fig-arm fig-arm--r">${e(46, -56, 13, 26, fell, 'transform="rotate(-28 46 -56)" ' + KANTE)}</g>
      <g class="fig-kopf">${c(0, -122, 46, fell, KANTE)}
        ${c(-16, -128, 6, TINTE)}${c(16, -128, 6, TINTE)}${c(-14, -130, 2, '#fff')}${c(18, -130, 2, '#fff')}
        ${e(0, -110, 7, 5, rosa)}${l('M0 -105 v8 M-10 -92 q10 6 10 -5 q0 11 10 5', TINTE, 3)}
        ${l('M-18 -108 l-26 -4 M-18 -102 l-26 6 M18 -108 l26 -4 M18 -102 l26 6', '#8a7a6a', 2)}</g>
      ${p('M0 -84 L-20 -95 L-20 -73 Z M0 -84 L20 -95 L20 -73 Z', '#a3213a')}${c(0, -84, 6, '#a3213a')}
    </g>`;
  }

  /* ---------- Zusammenbau ---------- */
  function markup(name, opt = {}) {
    if (name === 'kuschel') return `<ellipse class="fig-boden" cx="0" cy="2" rx="62" ry="10"/><g class="fig-flip">${kuschel()}</g>`;
    const basis = ROLLEN[name];
    if (!basis) throw new Error('Unbekannte Figur: ' + name);
    const o = Object.assign({}, basis, (basis.kostueme && basis.kostueme[opt.kostuem]) || {});
    const [stil, haarfarbe] = o.haar;
    const [haarHinten, haarVorn] = HAAR[stil](haarfarbe);
    const [exHinten, exKoerper, exKopf] = zubehoer(o.extra, o);
    const rock = ['kleid', 'nachthemd', 'bademantel', 'prinzessin', 'mumie', 'geist'].includes(o.rumpf);
    let unten = '';
    if (o.rumpf === 'geist') unten = '';
    else if (o.rumpf === 'mumie') unten = beine(o.farbe, '#c4b48c', false, o.haut);
    else if (rock) unten = [-22, 22].map(x => r(x - 9, -60, 18, 54, o.haut, 7) + p(`M${x - 16} 0 q-2 -20 16 -20 q20 0 20 20 Z`, '#2a1830')).join('');
    else unten = beine(o.hose || o.farbe, '#2a1c20', o.kurzeHose, o.haut);
    const breit = o.breit || 1;
    const braue = stil === 'keine' || o.geist ? '#4a6a60' : (name === 'graf' ? '#e8e4ee' : haarfarbe === '#f0cc62' || haarfarbe === '#e9c66a' ? '#a8823a' : haarfarbe);
    const winkelL = Number(opt.armL || 0), winkelR = Number(opt.armR || 0);
    const groesse = (o.kind ? 0.72 : 1) * (o.klein || 1);
    const kopf = `<g class="fig-kopf">
      ${r(-13, -296, 26, 28, o.haut, 6)}
      ${c(-60, -338, 13, o.haut, KANTE)}${c(60, -338, 13, o.haut, KANTE)}
      ${p('M-60 -350 C-60 -430 60 -430 60 -350 C60 -302 34 -280 0 -280 C-34 -280 -60 -302 -60 -350 Z', o.haut)}
      ${e(-36, -322, 11, 7, '#e8708a', 'opacity=".32"')}${e(36, -322, 11, 7, '#e8708a', 'opacity=".32"')}
      ${o.sommersprossen ? [[-40, -326], [-30, -320], [-33, -330], [40, -326], [30, -320], [33, -330]].map(([x, y]) => c(x, y, 2, '#a8603a')).join('') : ''}
      ${augen(o)}${l('M-2 -332 q7 8 -1 11', 'rgba(110,50,40,.45)', 3)}${mund(o.lippe)}
      ${haarVorn}${brauen(braue)}${exKopf}
    </g>`;
    return `<ellipse class="fig-boden" cx="0" cy="2" rx="${74 * groesse * breit}" ry="${12 * groesse}"/>
      <g class="fig-flip"><g class="fig-groesse" transform="scale(${groesse})"><g class="fig-leben">
        <g class="fig-ruecken">${exHinten}${haarHinten}</g>
        <g transform="scale(${breit} 1)">${unten}${RUMPF[o.rumpf](o)}${exKoerper}</g>
        <g transform="translate(${-44 * (breit - 1)} 0)">${arm('l', o, winkelL, opt.haltL)}</g>
        <g transform="translate(${44 * (breit - 1)} 0)">${arm('r', o, winkelR, opt.haltR)}</g>
        ${kopf}
      </g></g></g>`;
  }

  const liste = Object.keys(ROLLEN).concat('kuschel');
  CS.figuren = {
    liste,
    halt: Object.keys(HALT),
    haltMarkup: n => (HALT[n] ? HALT[n]() : ''),
    name: n => (ROLLEN[n] ? ROLLEN[n].name : n === 'kuschel' ? 'Captain Kuschel' : n),
    istGeist: n => !!(ROLLEN[n] && ROLLEN[n].geist),
    markup
  };
})();
