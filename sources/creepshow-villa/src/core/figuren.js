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
  const glanz = 'rgba(255,232,200,.22)';
  const locke = (x, y, r0, f) => c(x, y, r0, f, KANTE) + l(`M${x - r0 * 0.5} ${y + 2} q${r0 * 0.1} -${r0 * 0.7} ${r0 * 0.6} -${r0 * 0.5} t${r0 * 0.2} ${r0 * 0.6}`, glanz, 2.5);
  const locken = (punkte, r0, f) => punkte.map(([x, y]) => locke(x, y, r0, f)).join('');
  const spiegeln = punkte => punkte.concat(punkte.map(([x, y]) => [-x, y]));
  const scheitelKappe = f => p('M-62 -344 C-70 -434 70 -434 62 -344 C56 -384 30 -400 2 -412 C-26 -400 -56 -384 -62 -344 Z', f) + l('M2 -420 L2 -409', 'rgba(0,0,0,.28)', 2.5);
  const HAAR = {
    keine: () => ['', ''],
    glattlang: f => [
      p('M-68 -352 C-82 -446 82 -446 68 -352 L78 -206 Q60 -196 40 -208 L38 -300 L-38 -300 L-40 -208 Q-60 -196 -78 -206 Z', f),
      scheitelKappe(f) + [-1, 1].map(s => p(`M${s * 60} -372 C${s * 70} -330 ${s * 66} -270 ${s * 70} -232 L${s * 52} -236 C${s * 56} -290 ${s * 54} -340 ${s * 46} -378 Z`, f) +
        l(`M${s * 62} -350 q${s * 3} 50 ${s} 100 M${s * 24} -408 q${s * 24} 10 ${s * 32} 36`, glanz, 3)).join('')
    ],
    lockig: f => [
      e(0, -340, 76, 92, f) + locken(spiegeln([[56, -408], [74, -382], [80, -348], [74, -314], [82, -282], [70, -250], [80, -222], [54, -230], [34, -430]]), 21, f) + c(0, -432, 24, f, KANTE),
      scheitelKappe(f) + locken(spiegeln([[22, -410], [42, -400], [56, -382], [64, -356], [66, -328], [60, -300], [66, -272]]), 13, f)
    ],
    wellig: f => [
      p('M-72 -352 C-86 -444 86 -444 72 -352 q22 18 4 40 q22 22 0 42 q16 24 -14 38 q-18 -8 -16 -30 L-46 -262 q2 22 -16 30 q-30 -14 -14 -38 q-22 -20 0 -42 q-18 -22 -2 -40 Z', f),
      scheitelKappe(f) + [-1, 1].map(s => p(`M${s * 60} -374 C${s * 76} -340 ${s * 50} -320 ${s * 70} -294 C${s * 74} -276 ${s * 60} -262 ${s * 52} -268 C${s * 64} -290 ${s * 40} -314 ${s * 54} -340 C${s * 56} -356 ${s * 52} -370 ${s * 44} -380 Z`, f) +
        l(`M${s * 20} -412 q${s * 28} 8 ${s * 38} 40`, glanz, 3)).join('')
    ],
    pony: f => [
      c(18, -414, 29, f, KANTE) + l('M30 -438 q30 -6 36 20 M44 -416 q26 8 22 34', f, 9) + p('M-66 -350 C-76 -432 76 -432 66 -350 L60 -296 L-60 -296 Z', f),
      p('M-63 -344 C-72 -436 72 -436 63 -344 L54 -356 L47 -384 L36 -364 L24 -386 L12 -365 L0 -386 L-12 -364 L-24 -386 L-36 -362 L-47 -382 L-54 -354 Z', f) +
        l('M-58 -362 q-16 36 -2 74 M60 -360 q12 30 4 62', f, 6) + l('M-30 -414 q30 -12 56 4', glanz, 3)
    ],
    buns: f => [
      e(0, -336, 74, 84, f) + locken(spiegeln([[66, -380], [76, -346], [70, -312], [78, -280], [64, -252], [74, -226]]), 19, f),
      scheitelKappe(f) + locken([[-46, -412], [-30, -426], [-58, -428], [-43, -440], [46, -412], [30, -426], [58, -428], [43, -440]], 18, f) +
        locken(spiegeln([[56, -378], [66, -348], [62, -318]]), 11, f) + l('M-60 -450 q-14 -8 -10 -20 M62 -448 q16 -2 16 -18', f, 5)
    ],
    pferde: f => [
      p('M30 -420 C108 -430 112 -356 92 -330 C120 -300 80 -280 100 -246 C110 -218 80 -196 66 -208 C80 -240 56 -262 74 -294 C56 -322 66 -360 40 -384 Z', f) +
        p('M-64 -346 C-74 -432 74 -432 64 -346 L50 -310 L-50 -310 Z', f),
      scheitelKappe(f) + l('M-30 -408 q-24 12 -28 40 M24 -410 q30 10 34 38', glanz, 3)
    ],
    dutt: f => [
      c(0, -428, 30, f, KANTE) + p('M-66 -345 C-74 -430 74 -430 66 -345 L50 -310 L-50 -310 Z', f),
      p('M-61 -345 C-64 -424 64 -424 61 -345 C40 -384 -40 -384 -61 -345 Z', f)
    ],
    kurz: f => ['', p('M-63 -338 C-76 -428 70 -440 64 -340 C56 -360 54 -372 44 -378 C20 -366 -22 -372 -40 -386 C-52 -374 -60 -358 -63 -338 Z', f)],
    wuschel: f => ['', p('M-63 -338 C-76 -412 -48 -434 -30 -426 L-24 -442 L-8 -428 L6 -446 L18 -428 L38 -438 L40 -422 C66 -418 72 -380 64 -340 C58 -362 52 -376 40 -382 L28 -372 L14 -386 L2 -374 L-14 -388 L-26 -374 L-42 -384 C-52 -372 -60 -358 -63 -338 Z', f) + l('M-30 -412 q20 -12 44 -4', glanz, 3)],
    quiff: f => ['', p('M-62 -338 C-72 -404 -54 -430 -36 -434 C-30 -466 24 -478 54 -456 C70 -444 72 -424 66 -412 C76 -392 70 -358 62 -338 C58 -368 48 -386 30 -390 C6 -396 -30 -380 -46 -386 C-54 -372 -60 -356 -62 -338 Z', f) + l('M-30 -410 C-12 -456 30 -464 56 -446 M-14 -404 C4 -434 32 -440 56 -428', glanz, 3.5)],
    zurueck: f => ['', p('M-61 -342 C-72 -436 72 -436 61 -342 C56 -380 38 -398 2 -402 C-36 -398 -54 -380 -61 -342 Z', f) + l('M-44 -396 C-30 -420 -6 -426 14 -422 M-20 -406 C0 -428 24 -428 42 -410 M-52 -378 C-50 -396 -42 -408 -30 -414', glanz, 3)],
    seitlich: f => ['', p('M-62 -340 C-76 -420 -42 -450 6 -446 C52 -456 82 -416 64 -340 C60 -368 52 -386 34 -390 C6 -376 -30 -384 -46 -374 C-54 -364 -58 -354 -62 -340 Z', f) + l('M-40 -400 C-14 -436 30 -442 56 -414 M-50 -388 C-32 -412 -12 -420 8 -420', '#cfcbd6', 4)],
    silberlocken: f => [
      locken(spiegeln([[66, -384], [74, -356], [64, -330], [50, -420]]), 18, f),
      locken([[-58, -372], [-62, -392], [-48, -412], [-30, -426], [-10, -434], [12, -434], [32, -426], [50, -412], [62, -390], [60, -370], [-42, -386], [-20, -406], [4, -412], [26, -406], [46, -386], [-66, -348], [66, -348], [-18, -452], [16, -452]], 15, f)
    ],
    kranz: f => [
      p('M-66 -352 q-18 10 -8 34 q4 20 22 16 L-52 -356 Z M66 -352 q18 10 8 34 q-4 20 -22 16 L52 -356 Z', f),
      l('M-30 -396 q18 -12 40 -6 M-12 -402 q20 -8 34 2', f, 4)
    ],
    bob: f => [
      p('M-70 -348 C-82 -440 82 -440 70 -348 L76 -282 L40 -282 L-40 -282 L-76 -282 Z', f),
      p('M-62 -360 C-62 -430 62 -430 62 -360 L40 -368 L-40 -368 L-62 -360 Z', f)
    ]
  };

  /* ---------- Bärte (liegen unter Augen und Mund) ---------- */
  const kinnlinie = 'M-59 -340 C-58 -300 -36 -272 0 -272 C36 -272 58 -300 59 -340 C50 -326 44 -318 32 -322 C20 -328 10 -328 0 -326 C-10 -328 -20 -328 -32 -322 C-44 -318 -50 -326 -59 -340 Z';
  const schnauz = f => p('M0 -323 C-12 -332 -30 -328 -32 -312 C-20 -320 -10 -318 0 -319 C10 -318 20 -320 32 -312 C30 -328 12 -332 0 -323 Z', f, '');
  const BART = {
    stoppeln: f => p(kinnlinie, f, 'opacity=".3"') + l('M-14 -321 q14 -5 28 0', f, 4, 'opacity=".4"'),
    voll: f => p(kinnlinie, f, 'opacity=".93"') + schnauz(f),
    schnauzkinn: f => schnauz(f) + p('M-13 -298 Q0 -304 13 -298 Q12 -278 0 -276 Q-12 -278 -13 -298 Z', f, ''),
    ziege: f => l('M-15 -320 q15 -6 30 0', f, 3) + p('M-8 -297 L8 -297 L3 -270 L-3 -270 Z', f, '')
  };

  /* ---------- Beine & Rümpfe ---------- */
  function beine(farbe, schuh, kurzeHose, haut) {
    const bein = x => kurzeHose
      ? r(x - 14, -140, 28, 52, farbe, 8) + r(x - 11, -95, 22, 90, haut, 9)
      : r(x - 15, -140, 30, 132, farbe, 10);
    return [-24, 24].map(x => bein(x) + p(`M${x - 18} 0 q-2 -22 18 -22 q22 0 22 22 Z`, schuh)).join('');
  }
  const OBERTEIL = 'M-48 -270 Q-56 -200 -46 -126 L46 -126 Q56 -200 48 -270 Q0 -290 -48 -270 Z';
  const MIEDER = 'M-48 -270 Q-56 -224 -40 -182 L40 -182 Q56 -224 48 -270 Q0 -290 -48 -270 Z';
  const ROCK = 'M-40 -188 L-104 -22 Q0 8 104 -22 L40 -188 Z';
  const KLEIDFORM = 'M-48 -268 Q-56 -230 -36 -186 L-104 -22 Q0 8 104 -22 L36 -186 Q56 -230 48 -268 Q24 -290 0 -288 Q-24 -290 -48 -268 Z';
  const guertel = (farbe, schnalle = '#e0b45a') => p('M-38 -192 Q0 -180 38 -192 L41 -172 Q0 -160 -41 -172 Z', farbe) + r(-9, -187, 18, 15, 'none', 2, `stroke="${schnalle}" stroke-width="3.5"`);
  const falten = l('M-20 -166 L-46 -26 M20 -166 L46 -26 M0 -160 L0 -14', 'rgba(0,0,0,.2)', 4);
  const ruesche = f => [-1, 1].map(s => [0, 1, 2, 3].map(i => c(s * (24 + i * 9), -276 + i * 9, 9, f, KANTE)).join('')).join('');
  const flicken = (x, y, w, f) => r(x, y, w, w * 0.85, f, 3, 'stroke="#6b4a2a" stroke-width="2" stroke-dasharray="5 4"');
  const halskragen = () => p('M-50 -272 Q0 -208 50 -272 Q52 -292 30 -286 Q0 -262 -30 -286 Q-52 -292 -50 -272 Z', '#1c1420') + l('M-44 -268 Q0 -218 44 -268', '#e8bd4e', 6) + l('M-34 -272 Q0 -238 34 -272', '#e8bd4e', 3) + c(0, -232, 9, '#e8bd4e', KANTE);
  const bahn = () => p('M-14 -170 L14 -170 L24 -26 L-24 -26 Z', '#1c1420') + [-148, -118, -88, -58].map(y => l(`M-15 ${y} L0 ${y + 16} L15 ${y}`, '#e8bd4e', 6)).join('');
  const RUMPF = {
    kleid: o => p(KLEIDFORM, o.farbe) + p('M-36 -188 Q0 -174 36 -188 L40 -170 Q0 -156 -40 -170 Z', o.akzent) + p('M-22 -286 L0 -240 L22 -286 Q0 -276 -22 -286 Z', o.akzent) + falten + l('M-60 -60 Q0 -42 60 -60 M-78 -38 Q0 -16 78 -38', o.akzent, 4) +
      (o.spitze ? l('M-30 -282 Q0 -268 30 -282', o.spitze, 7) + [-250, -232, -214].map(y => c(0, y, 3.5, o.spitze)).join('') : ''),
    gothic: o => p('M-48 -270 Q-58 -220 -38 -188 C-72 -140 -96 -92 -92 -52 C-62 -70 -52 -40 -30 -58 C-14 -34 14 -34 30 -58 C52 -40 62 -70 92 -52 C96 -92 72 -140 38 -188 Q58 -220 48 -270 Q0 -294 -48 -270 Z', o.farbe) +
      p('M-88 -56 C-80 -10 -48 -36 -54 4 C-28 -18 -26 6 -4 18 C2 -12 28 -2 30 12 C44 -18 66 4 70 -22 C88 -14 92 -36 88 -56 C62 -70 52 -40 30 -58 C14 -34 -14 -34 -30 -58 C-52 -40 -62 -70 -88 -56 Z', '#8fe0c0', 'opacity=".55"') +
      p('M-34 -250 Q0 -232 34 -250 L40 -172 L0 -150 L-40 -172 Z', o.akzent) + l('M-12 -232 L12 -212 M12 -232 L-12 -212 M-12 -208 L12 -188 M12 -208 L-12 -188', '#1c1020', 3) +
      l('M-30 -150 q-14 50 -30 88 M30 -150 q14 50 30 88 M0 -140 L0 -62', 'rgba(255,255,255,.14)', 4) + [-278, -262].map(y => c(0, y, 4, '#a8802a')).join('') + p('M-24 -284 L0 -270 L24 -284 L14 -290 L0 -282 L-14 -290 Z', '#1c1020'),
    bluserock: o => p(ROCK, o.farbe) + falten + p(MIEDER, o.bluse || '#f6ecd6') +
      (o.rueschen ? ruesche(o.bluse || '#f6ecd6') + l('M-30 -240 H30 M-32 -228 H32', 'rgba(150,110,60,.35)', 4) : l('M-30 -262 Q4 -230 36 -190', 'rgba(150,110,60,.28)', 4)) +
      (o.kragenHoch ? r(-15, -298, 30, 22, o.bluse || '#f6ecd6', 6, KANTE) : '') + guertel(o.akzent),
    satin: o => p(KLEIDFORM, o.farbe) + falten + l('M-30 -240 Q-8 -214 6 -184 M32 -238 Q14 -214 8 -190 M-60 -60 Q-20 -80 4 -178', 'rgba(255,170,170,.28)', 5) + r(-14, -294, 28, 18, o.farbe, 6, KANTE) + l('M-28 -262 Q0 -238 28 -262 M-34 -266 Q0 -220 34 -266 M0 -240 v26', '#e6e2ee', 2.5) + c(0, -212, 4, '#e6e2ee'),
    ball: o => p(ROCK, o.farbe) + falten + p(MIEDER, '#1c1420') + p('M-40 -196 Q0 -180 40 -196 L44 -164 Q0 -148 -44 -164 Z', '#e8bd4e') + l('M-40 -186 Q0 -166 40 -178', '#a87c24', 3) + bahn() + halskragen(),
    wickel: o => p('M-42 -270 Q-50 -220 -36 -186 L-66 -20 Q0 0 66 -20 L36 -186 Q50 -220 42 -270 Q0 -288 -42 -270 Z', o.farbe) + l('M-44 -250 L42 -228 M-40 -222 L44 -240 M-38 -204 L38 -188 M-48 -130 L50 -108 M-54 -92 L56 -104 M-60 -66 L58 -46 M-40 -150 L40 -160', '#d4c49c', 4) + p('M-38 -196 Q0 -180 38 -196 L42 -168 Q0 -152 -42 -168 Z', '#e8bd4e') + bahn() + halskragen(),
    kinderkleid: o => p(KLEIDFORM, o.farbe) + falten + p('M-30 -238 L30 -238 L36 -186 L74 -40 Q0 -20 -74 -40 L-36 -186 Z', '#fbf6ea') + l('M-28 -238 L-36 -278 M28 -238 L36 -278', '#fbf6ea', 9) + l('M-12 -222 q12 14 24 0 M0 -222 v20 M-8 -208 q8 8 16 0', '#e8b43a', 3) + p('M-36 -190 Q0 -178 36 -190 L38 -178 Q0 -166 -38 -178 Z', '#fbf6ea') + c(-18, -282, 10, o.farbe, KANTE) + c(18, -282, 10, o.farbe, KANTE),
    flickenkleid: o => p(KLEIDFORM, o.farbe) + falten + p('M-26 -284 Q0 -262 26 -284 L22 -240 L-22 -240 Z', o.akzent) + l('M-36 -186 Q0 -172 36 -186', o.akzent, 8) + flicken(-58, -92, 30, o.flickenFarbe || '#8a6a42') + flicken(24, -128, 24, o.flickenFarbe || '#8a6a42') + ruesche(o.farbe),
    nachthemd: o => p('M-44 -272 Q-54 -220 -72 -46 Q0 -22 72 -46 Q54 -220 44 -272 Q0 -292 -44 -272 Z', o.farbe) + l('M-20 -250 L-30 -52 M14 -240 L24 -50 M-44 -60 Q0 -42 44 -60', 'rgba(60,30,60,.18)', 4) + p('M-22 -284 Q0 -258 22 -284 Q0 -274 -22 -284 Z', o.akzent) + c(0, -250, 4, o.akzent) + c(0, -232, 4, o.akzent),
    anzug: o => p('M-52 -270 Q-60 -200 -48 -128 L48 -128 Q60 -200 52 -270 Q0 -292 -52 -270 Z', o.farbe) +
      (o.streifen ? l('M-40 -262 L-36 -132 M-24 -266 L-22 -132 M24 -266 L22 -132 M40 -262 L36 -132', o.streifen, 2) : '') +
      (o.karo ? l('M-50 -240 H-26 M-52 -212 H-24 M-52 -184 H-22 M-50 -156 H-20 M26 -240 H50 M24 -212 H52 M22 -184 H52 M20 -156 H50 M-40 -264 V-132 M40 -264 V-132', o.karo, 2.5) : '') +
      p('M-24 -282 L0 -160 L24 -282 Q0 -290 -24 -282 Z', '#f4efe4') +
      (o.weste ? p('M-18 -250 L0 -232 L18 -250 L24 -150 L0 -132 L-24 -150 Z', o.weste) + [-212, -190, -168].map(y => c(0, y, 3.5, '#e0b45a')).join('') : '') +
      l('M-27 -279 L-8 -196 L-18 -150 M27 -279 L8 -196 L18 -150', 'rgba(0,0,0,.38)', 4) +
      (o.fliege ? p('M0 -270 L-20 -281 L-20 -259 Z M0 -270 L20 -281 L20 -259 Z', o.fliege) + c(0, -270, 5, o.fliege) : p('M-15 -280 L-2 -266 L-14 -258 Z M15 -280 L2 -266 L14 -258 Z', '#fff')) +
      (o.kette ? l('M8 -178 q18 18 34 -2', '#e0b45a', 3) : ''),
    frack: o => p('M-48 -130 L-62 -34 L-30 -46 L-14 -130 Z M48 -130 L62 -34 L30 -46 L14 -130 Z', o.farbe) + p('M-52 -270 Q-60 -200 -48 -128 L48 -128 Q60 -200 52 -270 Q0 -292 -52 -270 Z', o.farbe) +
      p('M-20 -282 L0 -226 L20 -282 Q0 -290 -20 -282 Z', '#f7f3ea') + l('M-22 -280 L0 -222 L22 -280', 'rgba(255,255,255,.2)', 4) + p('M0 -270 L-20 -281 L-20 -259 Z M0 -270 L20 -281 L20 -259 Z', '#17101c') + c(0, -270, 5, '#17101c') +
      [-206, -184, -162, -140].map(y => c(-16, y, 4, '#e8d8a8') + c(16, y, 4, '#e8d8a8')).join(''),
    schmied: o => p(OBERTEIL, o.hemd) + p('M-16 -284 L0 -260 L16 -284 Q0 -290 -16 -284 Z', '#c8902a') + l('M0 -258 V-236', '#7a5214', 3) +
      p('M-34 -236 L34 -236 L48 -140 L58 -48 L-58 -48 L-48 -140 Z', o.farbe) + l('M-32 -234 L-36 -278 M32 -234 L36 -278', '#5a3418', 8) + r(-50, -166, 100, 15, '#4a2a14', 4) + r(-9, -168, 18, 19, 'none', 3, 'stroke="#d9a94e" stroke-width="4"') + r(-36, -140, 30, 34, '#6a3c1c', 5, KANTE),
    kochjacke: o => p('M-64 -270 Q-82 -190 -62 -118 L62 -118 Q82 -190 64 -270 Q0 -296 -64 -270 Z', o.farbe) + l('M18 -270 Q4 -200 10 -122', 'rgba(255,255,255,.2)', 4) + [-244, -214, -184, -154].map(y => c(-14, y, 4.5, '#b8bcc8') + c(34, y, 4.5, '#b8bcc8')).join('') + p('M-26 -286 L0 -266 L26 -286 L14 -262 L-14 -262 Z', '#fbf8f0') + p('M-62 -142 L62 -142 L70 -52 L-70 -52 Z', '#f4efe2') + l('M-62 -142 H62', '#d4ccb8', 7),
    latz: o => p(OBERTEIL, o.hemd) + l('M-36 -262 V-210 M-22 -270 V-214 M-8 -276 V-216 M8 -276 V-216 M22 -270 V-214 M36 -262 V-210', 'rgba(255,255,255,.4)', 2) + p('M-16 -282 L0 -266 L16 -282 Q0 -290 -16 -282 Z', '#e9ddf0') +
      p('M-34 -222 L34 -222 L46 -124 L-46 -124 Z', o.farbe) + l('M-30 -220 L-38 -274 M30 -220 L38 -274', o.farbe, 11) + c(-28, -212, 5, '#b8bcc8') + c(28, -212, 5, '#b8bcc8') + r(-18, -196, 36, 28, 'none', 4, 'stroke="rgba(255,255,255,.22)" stroke-width="3"'),
    hemd: o => p(OBERTEIL, o.farbe) + p('M-20 -282 L0 -262 L20 -282 Q0 -290 -20 -282 Z', o.akzent) + l('M0 -262 V-206', 'rgba(0,0,0,.3)', 3) + [-248, -230, -214].map(y => c(0, y, 3.5, '#d9b878')).join('') + r(-46, -142, 92, 16, '#3b2630', 4) + c(0, -134, 6, '#a8895a'),
    hoodie: o => p('M-54 -270 Q-64 -196 -50 -124 L50 -124 Q64 -196 54 -270 Q0 -292 -54 -270 Z', o.farbe) + p('M-34 -286 Q0 -250 34 -286 Q40 -262 0 -250 Q-40 -262 -34 -286 Z', o.akzent) + l('M-9 -256 v34 M9 -256 v34', '#f4efe4', 3.5) + p('M-30 -186 L30 -186 L40 -142 L-40 -142 Z', o.akzent) + l('M-46 -126 H46', 'rgba(0,0,0,.25)', 7),
    kellner: o => p(OBERTEIL, '#f6f3ec') + p('M-48 -270 L-16 -280 L0 -214 L16 -280 L48 -270 Q56 -200 46 -128 L0 -112 L-46 -128 Q-56 -200 -48 -270 Z', o.farbe) + [-190, -168, -146].map(y => c(0, y, 4, '#d9d4e0')).join('') + p('M0 -270 L-18 -280 L-18 -260 Z M0 -270 L18 -280 L18 -260 Z', '#17101c'),
    magd: o => p(KLEIDFORM, o.farbe) + p('M-24 -232 L24 -232 L36 -186 L68 -48 Q0 -30 -68 -48 L-36 -186 Z', '#fbf8f0') + l('M-22 -232 L-34 -278 M22 -232 L34 -278', '#fbf8f0', 9) + p('M-36 -192 Q0 -180 36 -192 L38 -178 Q0 -166 -38 -178 Z', '#fbf8f0') + l('M-16 -220 V-60 M16 -220 V-60', 'rgba(90,90,110,.3)', 3) + c(0, -272, 4, '#d9a94e'),
    polo: o => p(OBERTEIL, o.farbe) + p('M-51 -224 Q0 -212 51 -224 L52 -194 Q0 -182 -52 -194 Z', o.akzent) + p('M-22 -284 L0 -262 L22 -284 L30 -272 L4 -250 L0 -256 L-4 -250 L-30 -272 Z', o.akzent) + l('M0 -258 V-228', 'rgba(0,0,0,.25)', 3) + r(-46, -138, 92, 14, '#2a2430', 4),
    bademantel: o => p('M-54 -272 Q-66 -180 -86 -38 Q0 -16 86 -38 Q66 -180 54 -272 Q0 -294 -54 -272 Z', o.farbe) + p('M-30 -282 L14 -180 L30 -190 L-6 -286 Z M30 -282 L2 -222 L14 -200 L44 -274 Z', o.akzent, 'stroke="#c9c4d4" stroke-width="2.5"') + p('M-58 -186 Q0 -168 58 -186 L60 -166 Q0 -148 -60 -166 Z', o.akzent, 'stroke="#c9c4d4" stroke-width="2.5"') + l('M-16 -164 L-30 -100 M-2 -162 L0 -106', o.akzent, 11) + r(-60, -118, 30, 26, 'none', 5, 'stroke="#d4d0de" stroke-width="3"') + r(30, -118, 30, 26, 'none', 5, 'stroke="#d4d0de" stroke-width="3"'),
    zerrissen: o => p(OBERTEIL, '#d9d4c8') + p('M-44 -268 L-14 -278 L0 -208 L14 -278 L44 -268 Q52 -200 44 -140 L26 -152 L14 -128 L0 -148 L-16 -124 L-28 -150 L-46 -136 Q-54 -200 -44 -268 Z', o.farbe) + [-190, -168].map(y => c(0, y, 4, '#8a8478')).join('') + l('M-38 -230 l16 12 l-10 12 M24 -176 l20 -10', '#1c1820', 4) + e(-22, -254, 16, 12, '#1c1820', 'opacity=".5"') + e(24, -214, 14, 20, '#1c1820', 'opacity=".45"'),
    mumie: o => p('M-48 -272 Q-58 -170 -40 -20 L40 -20 Q58 -170 48 -272 Q0 -292 -48 -272 Z', o.farbe) + l('M-50 -252 L50 -232 M-52 -214 L52 -226 M-52 -196 L48 -170 M-48 -150 L50 -158 M-48 -128 L44 -100 M-42 -80 L46 -88 M-42 -60 L40 -40', '#bfb7a2', 5) + l('M46 -170 q26 22 20 60', o.farbe, 9) + l('M-18 -276 L0 -250 L18 -276', '#e0b45a', 3) + p('M0 -252 l9 9 l-9 11 l-9 -11 Z', '#e0b45a')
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
  const H = { hell: '#f6d3b4', mittel: '#e9b891', warm: '#f0c3a0', geist: '#efdcd6', zombie: '#cfc9a6', blass: '#f4d8c4' };
  const ROLLEN = {
    drusilla: { name: 'Drusilla', haut: H.geist, haar: ['glattlang', '#3d261c'], rumpf: 'gothic', farbe: '#241a2a', akzent: '#512158', lippe: '#a81c44', iris: '#4a3020', wimpern: true, lidschatten: '#b4529a', geist: true, armFarbe: '#241a2a', puff: '#241a2a', manschette: '#15101a' },
    clara: { name: 'Clara', haut: H.hell, haar: ['lockig', '#5a3220'], rumpf: 'bluserock', farbe: '#46669a', akzent: '#2c3f66', bluse: '#f8eed8', rueschen: true, armFarbe: '#f8eed8', puff: '#f8eed8', lippe: '#c0485a', iris: '#4a2c18', wimpern: true, extra: 'brilleEckig',
      kostueme: {
        nacht: { rumpf: 'nachthemd', farbe: '#f6efe0', akzent: '#c9a87a', armFarbe: '#f6efe0' },
        aegypten: { rumpf: 'ball', farbe: '#b98c8a', armFarbe: '#f1e8d6', puff: null, extra: ['brilleEckig', 'ballmaske', 'ohrhaenger'] }
      } },
    mia: { name: 'Mia', kind: true, haut: H.warm, haar: ['glattlang', '#432617'], rumpf: 'kinderkleid', farbe: '#e6a41e', akzent: '#fbf6ea', armFarbe: '#e6a41e', lippe: '#b8505a', iris: '#4a2a16', wimpern: true, extra: 'schleifeHinten',
      kostueme: { nacht: { rumpf: 'flickenkleid', farbe: '#efe2c6', akzent: '#f8f0dc', armFarbe: '#efe2c6', flickenFarbe: '#d9a640' } } },
    schniebli: { name: 'Herr Schniebli', haut: H.mittel, haar: ['zurueck', '#5a3a22'], bart: ['voll', '#6a4224'], rumpf: 'anzug', farbe: '#4a4a2c', karo: '#6e6638', weste: '#a86a22', hose: '#b99a64', lippe: '#9a4a42', iris: '#4a2c18', breit: 1.2, extra: 'brilleEckig' },
    adrian: { name: 'Dr. Düsterwald', haut: H.hell, haar: ['wuschel', '#3a251a'], bart: ['stoppeln', '#3a251a'], rumpf: 'anzug', farbe: '#6a80a6', weste: '#b9c4dc', kette: true, hose: '#34343e', lippe: '#9a4a48', iris: '#4a2c18', handschuh: '#fbf8f0', extra: 'brilleRund',
      kostueme: { zombie: { haut: H.zombie, rumpf: 'zerrissen', farbe: '#5a6684', armFarbe: '#d9d4c8', handschuh: null, extra: ['brilleRund', 'zombie'] } } },
    bruno: { name: 'Bruno', kind: true, haut: H.mittel, haar: ['kurz', '#d9ac5c'], rumpf: 'hemd', farbe: '#6e4524', akzent: '#8a5a30', hose: '#5a3a20', lippe: '#a0524a', iris: '#3a5a7a', extra: 'schiebermuetze', extraFarbe: '#7a7064', breit: 1.1 },
    karl: { name: 'Karl', kind: true, haut: H.hell, haar: ['kurz', '#6a4024'], rumpf: 'hemd', farbe: '#63391f', akzent: '#7e4e28', hose: '#4e301c', lippe: '#a0524a', iris: '#4a2c18', extra: 'schiebermuetze', extraFarbe: '#5c4a3c' },
    suzie: { name: 'Suzie', kind: true, haut: H.mittel, haar: ['glattlang', '#4a2a1a'], rumpf: 'flickenkleid', farbe: '#c4a87a', akzent: '#dcc69c', armFarbe: '#c4a87a', flickenFarbe: '#4a3428', lippe: '#a84a52', iris: '#4a6a7a', wimpern: true },
    emil: { name: 'Emil', haut: H.hell, haar: ['wuschel', '#a85c28'], rumpf: 'hoodie', farbe: '#d6261e', akzent: '#a91a16', armFarbe: '#d6261e', hose: '#8a8450', lippe: '#a85048', iris: '#3a6a9a', klein: 0.9, kurzeHose: true, sommersprossen: true, extra: ['rucksack', 'propeller'],
      kostueme: { butler: { rumpf: 'frack', farbe: '#241c2a', armFarbe: '#241c2a', kurzeHose: false, extra: [] } } },
    felia: { name: 'Felia', haut: H.hell, haar: ['glattlang', '#c28a42'], rumpf: 'kleid', farbe: '#221a26', akzent: '#4a3a52', armFarbe: '#221a26', puff: '#221a26', spitze: '#6a5470', lippe: '#b8485a', iris: '#4a6a8a', wimpern: true, klein: 0.88, extra: ['kopfbrille', 'creolen'] },
    fiona: { name: 'Fiona', haut: H.hell, haar: ['glattlang', '#74442a'], rumpf: 'kleid', farbe: '#221a26', akzent: '#4a3a52', armFarbe: '#221a26', puff: '#221a26', spitze: '#f4efe6', lippe: '#b8485a', iris: '#3a78a8', wimpern: true, sommersprossen: true, klein: 0.85, extra: 'kopfbrille' },
    viktor: { name: 'Viktor', haut: H.warm, haar: ['silberlocken', '#b9b3be'], braue: '#6a4c34', rumpf: 'schmied', farbe: '#8a5028', hemd: '#e4ac36', armFarbe: '#e4ac36', hose: '#4a3a2c', handschuh: '#2a2028', lippe: '#9a4a40', iris: '#4a3a20', extra: 'schutzbrille' },
    wilson: { name: 'Wilson', haut: H.warm, haar: ['quiff', '#4a2c1a'], bart: ['schnauzkinn', '#3e2416'], rumpf: 'frack', farbe: '#1e1822', akzent: '#7a6a8a', hose: '#1e1822', handschuh: '#fbf8f0', lippe: '#9a5048', iris: '#4a2c18' },
    jacques: { name: 'Jacques', haut: '#f2bc9a', haar: ['kurz', '#c9813c'], bart: ['voll', '#c4763a'], rumpf: 'kochjacke', farbe: '#221c28', armFarbe: '#221c28', hose: '#2e2a34', lippe: '#9a423c', iris: '#4a6a7a', breit: 1.26, extra: 'kochmuetze' },
    graf: { name: 'Graf Thaddäus', haut: H.warm, haar: ['seitlich', '#6e655e'], bart: ['voll', '#837a74'], rumpf: 'anzug', farbe: '#25202a', streifen: '#4c4454', weste: '#86807c', fliege: '#17101c', kette: true, hose: '#2e2832', handschuh: '#201a24', lippe: '#9a5048', iris: '#4a5a6a',
      kostueme: { nacht: { rumpf: 'nachthemd', farbe: '#cdd8ee', akzent: '#6a7ab8', handschuh: null, extra: 'nachtmuetze' } } },
    lucy: { name: 'Lucy', haut: '#eec09a', haar: ['lockig', '#3e2014'], rumpf: 'satin', farbe: '#8c1022', akzent: '#5a0a16', armFarbe: '#eec09a', lippe: '#b81c34', iris: '#5a6a30', wimpern: true, extra: 'federRot',
      kostueme: { bad: { rumpf: 'bademantel', farbe: '#f6f4f8', akzent: '#ffffff', armFarbe: '#f6f4f8' } } },
    heideltraut: { name: 'Heideltraut', haut: H.blass, haar: ['pony', '#9a4020'], rumpf: 'bluserock', farbe: '#6a4228', akzent: '#7a4a1e', bluse: '#f3e9d2', kragenHoch: true, armFarbe: '#f3e9d2', puff: '#f3e9d2', lippe: '#bc4a52', iris: '#4a6a40', wimpern: true, breit: 1.08, extra: 'creolen' },
    motte: { name: 'Motte', haut: H.warm, haar: ['buns', '#3a2016'], rumpf: 'latz', farbe: '#221c26', hemd: '#a98cc0', armFarbe: '#a98cc0', hose: '#221c26', lippe: '#b05058', iris: '#3a6a74', wimpern: true, klein: 0.92, sommersprossen: true },
    iset: { name: 'Prinzessin Iset', haut: '#ecb48c', haar: ['wellig', '#44241a'], rumpf: 'wickel', farbe: '#f4ead2', akzent: '#e8bd4e', armFarbe: '#f4ead2', lippe: '#a8384a', iris: '#4a4a30', kajal: true, wimpern: true, extra: 'ohrhaenger',
      kostueme: {
        mumie: { rumpf: 'mumie', farbe: '#ece6d4', armFarbe: '#ece6d4', hand: '#ece6d4', haar: ['keine', '#000'], extra: 'binden' },
        ball: { rumpf: 'ball', farbe: '#b98c8a', armFarbe: '#f1e8d6', extra: ['ballmaske', 'ohrhaenger'] }
      } },
    diener: { name: 'Diener', haut: H.mittel, haar: ['quiff', '#6a4628'], bart: ['ziege', '#4a2e1c'], rumpf: 'kellner', farbe: '#231d2a', hose: '#201a26', armFarbe: '#f6f3ec', handschuh: '#fbf8f0', lippe: '#9a4a48', iris: '#4a3a20' },
    dienerin: { name: 'Dienerin', haut: '#eec09c', haar: ['pferde', '#33201a'], rumpf: 'magd', farbe: '#201a26', armFarbe: '#eec09c', puff: '#201a26', handschuh: '#fbf8f0', lippe: '#b04450', iris: '#4a3a20', wimpern: true },
    bote: { name: 'Bote', haut: H.warm, haar: ['kurz', '#dcb060'], rumpf: 'polo', farbe: '#f2c018', akzent: '#c8231c', armFarbe: H.warm, puff: '#f2c018', hose: '#3a3a46', lippe: '#9a4a48', iris: '#3a6a8a', extra: 'botenkappe' },
    portrait1: { name: 'Hannelore', haut: '#e6c8b4', haar: ['wellig', '#a8722e'], rumpf: 'bluserock', farbe: '#8a7a9a', akzent: '#e9dcc0', bluse: '#9c8cac', armFarbe: '#9c8cac', puff: '#9c8cac', lippe: '#b02434', iris: '#4a3a20', wimpern: true, extra: ['brilleEckig', 'filzhut'] },
    portrait2: { name: 'Brunhilde', haut: '#e9c4ac', haar: ['lockig', '#52261a'], rumpf: 'bluserock', farbe: '#7c8e4c', akzent: '#4e5c2c', bluse: '#f6eeda', rueschen: true, armFarbe: '#f6eeda', puff: '#f6eeda', lippe: '#a8424a', iris: '#4a3a20', wimpern: true, extra: ['brilleRund', 'schute'] }
  };

  /* ---------- Zubehör: [hinter dem Körper, am Körper, am Kopf] ---------- */
  const feder = (x, y, dreh, f, laenge = 1) => `<g transform="translate(${x} ${y}) rotate(${dreh}) scale(${laenge})">${p('M0 0 C-22 -22 -20 -64 4 -84 C22 -58 18 -24 0 0 Z', f)}${l('M0 4 L4 -76', 'rgba(255,255,255,.3)', 2)}</g>`;
  function zubehoer(art, o) {
    const f = o.extraFarbe || '#e0b45a';
    switch (art) {
      case 'brilleEckig': return ['', '', [-39, 5].map(x => r(x, -358, 34, 28, 'rgba(210,235,255,.12)', 10, 'stroke="#241418" stroke-width="4.5"')).join('') + l('M-5 -348 q5 -5 10 0 M-39 -348 L-58 -350 M39 -348 L58 -350', '#241418', 4)];
      case 'brilleRund': return ['', '', [-21, 21].map(x => c(x, -343, 17, 'rgba(210,235,255,.12)', 'stroke="#4a3424" stroke-width="3.5"')).join('') + l('M-5 -346 q5 -5 10 0 M-38 -346 L-58 -350 M38 -346 L58 -350', '#4a3424', 3.5)];
      case 'schleifeHinten': return [p('M62 -330 L96 -352 L92 -312 Z M62 -330 L92 -300 L70 -290 Z', '#1c1420') + c(66, -326, 9, '#1c1420', KANTE), '', ''];
      case 'creolen': return ['', '', [-62, 62].map(x => c(x, -312, 11, 'none', 'stroke="#f0c04a" stroke-width="4.5"')).join('')];
      case 'ohrhaenger': return ['', '', [-62, 62].map(x => l(`M${x} -326 v10`, '#f0c04a', 3) + p(`M${x} -318 l7 10 l-7 11 l-7 -11 Z`, '#f0c04a')).join('')];
      case 'federRot': return ['', '', feder(36, -418, 18, '#c01830', 1.05) + feder(52, -408, 52, '#a01028', 0.85) + c(44, -414, 8, '#e0b45a', KANTE)];
      case 'propeller': return ['', '', '<g class="fig-muetze">' + p('M-62 -384 C-62 -448 -22 -448 0 -448 L0 -392 Q-34 -392 -62 -384 Z', '#d8302a') + p('M0 -448 C22 -448 62 -448 62 -384 Q34 -392 0 -392 Z', '#f2c21c') + p('M-30 -391 C-30 -430 -16 -446 0 -448 L0 -392 Z', '#2a62c0') + p('M0 -448 C16 -446 30 -430 30 -391 L0 -392 Z', '#2e9a4a') + p('M-4 -394 Q40 -402 80 -378 Q38 -382 -4 -386 Z', '#2e9a4a') + l('M0 -446 v-18', '#7a1c18', 5) + e(-22, -466, 22, 6, '#2a62c0', KANTE) + e(22, -466, 22, 6, '#2a62c0', KANTE) + c(0, -466, 6, '#d8302a') + '</g>'];
      case 'schiebermuetze': return ['', '', '<g class="fig-muetze">' + p('M-66 -376 C-70 -432 34 -450 70 -400 C84 -388 84 -372 66 -372 C26 -388 -30 -390 -66 -376 Z', f) + p('M10 -384 Q56 -394 86 -368 Q46 -370 10 -376 Z', f) + c(-2, -428, 7, f, KANTE) + l('M-44 -396 q40 -34 92 -4 M-20 -418 l-8 28 M24 -422 l10 32', 'rgba(255,255,255,.18)', 2.5) + '</g>'];
      case 'botenkappe': return ['', '', '<g class="fig-muetze">' + p('M-63 -376 C-62 -444 62 -444 63 -376 Q0 -392 -63 -376 Z', '#f2c018') + p('M-8 -428 Q0 -432 8 -428 L12 -386 L-12 -386 Z', '#c8231c') + p('M-14 -382 Q40 -402 88 -366 Q40 -374 -14 -374 Z', '#c8231c') + '</g>'];
      case 'filzhut': return ['', '', e(0, -394, 88, 14, '#b9a074', KANTE) + p('M-52 -396 C-56 -462 -30 -468 0 -460 C30 -468 56 -462 52 -396 Q0 -386 -52 -396 Z', '#c8b084') + p('M-53 -412 Q0 -398 53 -412 L52 -398 Q0 -386 -52 -398 Z', '#6a4a2a')];
      case 'schute': return [e(0, -384, 86, 84, '#8aa050', KANTE), '', p('M-72 -372 C-84 -452 84 -468 76 -374 C54 -420 -50 -426 -72 -372 Z', '#9ab25c') + feder(-44, -430, -34, '#fbf6ea', 0.9) + feder(-28, -438, -6, '#e0b45a', 0.75) + l('M-62 -356 Q-46 -270 -6 -272 M62 -356 Q46 -270 6 -272', '#6a8038', 4) + p('M0 -272 L-16 -282 L-16 -262 Z M0 -272 L16 -282 L16 -262 Z', '#6a8038')];
      case 'kopfbrille': return ['', '', '<g class="fig-kopfbrille">' + l('M-60 -392 Q0 -432 60 -392', '#241c20', 9) + [-23, 23].map(x => c(x, -416, 18, '#2a2630', 'stroke="#b08a44" stroke-width="6.5"') + c(x + 5, -421, 4.5, '#cfe8f0', 'opacity=".8"')).join('') + l('M-6 -416 h12', '#b08a44', 6) + '</g>'];
      case 'schutzbrille': return ['', '', r(-52, -400, 104, 8, '#4a3420', 4) + [-24, 24].map(x => c(x, -396, 19, '#6a5a3a', 'stroke="#c89a46" stroke-width="7"') + c(x + 6, -402, 5, '#fff', 'opacity=".8"')).join('')];
      case 'kochmuetze': return ['', '', p('M-46 -388 L-50 -430 C-92 -436 -78 -496 -34 -478 C-30 -512 30 -512 34 -478 C78 -496 92 -436 50 -430 L46 -388 Q0 -402 -46 -388 Z', '#fbf8f0') + l('M-24 -430 v34 M0 -436 v34 M24 -430 v34', 'rgba(0,0,0,.12)', 4)];
      case 'nachtmuetze': return ['', '', p('M-64 -374 C-50 -450 30 -468 66 -440 C100 -420 108 -380 100 -350 C86 -390 66 -404 54 -396 L64 -374 Q0 -398 -64 -374 Z', '#6a7ab8') + c(101, -346, 13, '#f4f0f8', KANTE)];
      case 'ballmaske': return ['', '', feder(-8, -428, -34, '#17121c') + feder(4, -434, -2, '#17121c', 1.1) + feder(16, -428, 30, '#17121c') + p('M-44 -414 C-40 -438 -12 -434 0 -422 C12 -434 40 -438 44 -414 C34 -396 14 -398 0 -410 C-14 -398 -34 -396 -44 -414 Z', '#e8bd4e') + e(-21, -416, 10, 6, '#3a2418') + e(21, -416, 10, 6, '#3a2418') + [[40, -404], [48, -392], [53, -378], [56, -362]].map(([x, y]) => c(x, y, 5, '#f4d88a')).join('')];
      case 'rucksack': return [r(-92, -300, 184, 170, '#7a5a34', 38, KANTE) + r(-76, -338, 152, 44, '#b9855a', 22, KANTE), l('M-34 -280 L-38 -170 M34 -280 L38 -170', '#35552f', 11), ''];
      case 'binden': return ['', '', p('M-60 -330 C-50 -334 -30 -327 0 -327 C30 -327 50 -334 60 -330 C58 -298 34 -280 0 -280 C-34 -280 -58 -298 -60 -330 Z', '#ece6d4') + p('M-62 -356 C-66 -434 66 -434 62 -356 C30 -370 -30 -370 -62 -356 Z', '#ece6d4') + l('M-56 -392 L56 -372 M-58 -366 L58 -396 M-40 -416 L44 -406 M-58 -318 L56 -306 M-50 -298 L50 -312 M-30 -284 L34 -292', '#bfb7a2', 4) + l('M52 -300 q36 14 30 64 M60 -330 q40 -6 50 24', '#ece6d4', 9)];
      case 'zombie': return ['', '', r(-52, -394, 70, 19, '#e9e2cc', 6, 'transform="rotate(-14 -16 -384)"') + c(-12, -387, 8, '#b02c3c', 'opacity=".8"') + e(-34, -318, 13, 9, '#1c1820', 'opacity=".5"') + e(30, -372, 15, 8, '#1c1820', 'opacity=".45"') + l('M6 -420 q14 -10 30 0', '#f4f0f8', 8)];
      default: return ['', '', ''];
    }
  }

  function arm(seite, o, winkel, halt) {
    const s = seite === 'l' ? -1 : 1;
    const sx = s * 44, sy = -260;
    const hx = s * 68, hy = -164;
    const aermel = o.armFarbe || o.farbe;
    const hand = o.handschuh || o.hand || o.haut;
    const ding = halt && HALT[halt] ? `<g class="fig-halt" transform="translate(${hx} ${hy})">${HALT[halt]()}</g>` : `<g class="fig-halt" transform="translate(${hx} ${hy})"></g>`;
    return `<g class="fig-arm fig-arm--${seite}" style="transform-origin:${sx}px ${sy}px;transform:rotate(${-s * winkel}deg)">
      ${l(`M${sx} ${sy} Q${s * 70} -222 ${hx} ${hy - 6}`, 'rgba(255,240,212,.38)', 30)}
      ${l(`M${sx} ${sy} Q${s * 70} -222 ${hx} ${hy - 6}`, aermel, 26)}
      ${o.rumpf === 'mumie' ? l(`M${s * 52} -236 l${s * 22} 8 M${s * 56} -206 l${s * 22} 4`, '#bfb7a2', 5) : ''}
      ${o.puff ? e(s * 50, -250, 21, 24, o.puff, KANTE) : ''}
      ${o.spitze ? e(hx - s, hy - 14, 18, 10, o.spitze, KANTE) : ''}
      ${o.manschette ? [-14, 0, 14].map(d => e(hx + d, hy - 14 + Math.abs(d) / 3, 7, 15, o.manschette, `transform="rotate(${d * 2.4} ${hx + d} ${hy - 14})"`)).join('') : ''}
      ${ding}${c(hx, hy, 14, hand, KANTE)}
    </g>`;
  }

  /* ---------- Captain Kuschel (Plüschhase im Butler-Outfit) ---------- */
  function kuschel() {
    const fell = '#fbf7f2', rosa = '#f6a8b4', auge = '#6a2c62';
    const rand = 'stroke="#c9bcb4" stroke-width="2.5"';
    const ohr = s => p(`M${s * 28} -158 C${s * 78} -172 ${s * 96} -100 ${s * 82} -50 C${s * 74} -24 ${s * 50} -30 ${s * 48} -56 C${s * 52} -96 ${s * 44} -126 ${s * 24} -134 Z`, fell, rand) +
      p(`M${s * 44} -146 C${s * 74} -144 ${s * 82} -96 ${s * 72} -56 C${s * 66} -44 ${s * 58} -48 ${s * 58} -62 C${s * 62} -96 ${s * 58} -124 ${s * 40} -140 Z`, rosa, '');
    return `<g class="fig-leben">
      ${e(-26, -8, 24, 14, fell, rand)}${e(26, -8, 24, 14, fell, rand)}${e(0, -50, 44, 50, fell, rand)}
      ${p('M-34 -86 L0 -58 L34 -86 L40 -24 L0 -14 L-40 -24 Z', '#1c1620')}${[-52, -40, -28].map(y => c(0, y, 4.5, '#f4ead8')).join('')}
      <g class="fig-arm fig-arm--l">${e(-42, -58, 14, 24, fell, 'transform="rotate(30 -42 -58)" ' + rand)}</g>
      <g class="fig-arm fig-arm--r">${e(42, -58, 14, 24, fell, 'transform="rotate(-30 42 -58)" ' + rand)}</g>
      <g class="fig-kopf">${c(0, -126, 48, fell, rand)}${l('M-8 -174 q4 -16 14 -14 M4 -174 q10 -10 18 -4', fell, 7)}
        ${c(-18, -130, 11, auge)}${c(18, -130, 11, auge)}${c(-14, -134, 4, '#fff')}${c(22, -134, 4, '#fff')}${l('M-30 -142 l-6 -6 M30 -142 l6 -6', auge, 2.5)}
        ${p('M-8 -112 Q0 -116 8 -112 Q4 -104 0 -103 Q-4 -104 -8 -112 Z', rosa)}${l('M0 -103 v6 M-11 -93 q11 8 11 -4 q0 12 11 4', '#7a5a58', 2.5)}
        ${ohr(-1)}${ohr(1)}</g>
      ${p('M0 -84 L-22 -96 L-22 -72 Z M0 -84 L22 -96 L22 -72 Z', '#17121c')}${c(0, -84, 6, '#17121c')}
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
    const extras = [].concat(o.extra || []).map(a => zubehoer(a, o));
    const [exHinten, exKoerper, exKopf] = [0, 1, 2].map(i => extras.map(x => x[i]).join(''));
    const rock = ['kleid', 'nachthemd', 'bademantel', 'mumie', 'bluserock', 'satin', 'ball', 'wickel', 'kinderkleid', 'flickenkleid', 'magd'].includes(o.rumpf);
    let unten = '';
    if (o.rumpf === 'gothic') unten = '';
    else if (o.rumpf === 'mumie') unten = beine(o.farbe, '#c4b48c', false, o.haut);
    else if (rock) unten = [-22, 22].map(x => r(x - 9, -60, 18, 54, o.haut, 7) + p(`M${x - 16} 0 q-2 -20 16 -20 q20 0 20 20 Z`, '#2a1830')).join('');
    else unten = beine(o.hose || o.farbe, '#2a1c20', o.kurzeHose, o.haut);
    const breit = o.breit || 1;
    const braue = o.braue || (stil === 'keine' ? '#5a4030' : ['#d9ac5c', '#dcb060', '#c28a42'].includes(haarfarbe) ? '#8a5c28' : haarfarbe);
    const bart = o.bart ? BART[o.bart[0]](o.bart[1]) : '';
    const lid = o.lidschatten ? e(-21, -351, 15, 9, o.lidschatten, 'opacity=".42"') + e(21, -351, 15, 9, o.lidschatten, 'opacity=".42"') : '';
    const winkelL = Number(opt.armL || 0), winkelR = Number(opt.armR || 0);
    const groesse = (o.kind ? 0.72 : 1) * (o.klein || 1);
    const kopf = `<g class="fig-kopf">
      ${r(-13, -296, 26, 28, o.haut, 6)}
      ${c(-60, -338, 13, o.haut, KANTE)}${c(60, -338, 13, o.haut, KANTE)}
      ${p('M-60 -350 C-60 -430 60 -430 60 -350 C60 -302 34 -280 0 -280 C-34 -280 -60 -302 -60 -350 Z', o.haut)}
      ${e(-36, -322, 11, 7, '#e8708a', 'opacity=".32"')}${e(36, -322, 11, 7, '#e8708a', 'opacity=".32"')}
      ${o.sommersprossen ? [[-40, -326], [-30, -320], [-33, -330], [40, -326], [30, -320], [33, -330]].map(([x, y]) => c(x, y, 2, '#a8603a')).join('') : ''}
      ${bart}${lid}${augen(o)}${l('M-2 -332 q7 8 -1 11', 'rgba(110,50,40,.45)', 3)}${mund(o.lippe)}
      ${haarVorn}${brauen(braue)}${exKopf}
    </g>`;
    return `<ellipse class="fig-boden" cx="0" cy="2" rx="${74 * groesse * breit}" ry="${12 * groesse}"/>
      <g class="fig-flip"><g class="fig-groesse" transform="scale(${groesse})"><g class="fig-leben">
        <g class="fig-ruecken">${o.geist ? e(0, -240, 150, 250, '#9df0c8', 'opacity=".08"') + e(0, -250, 118, 215, '#9df0c8', 'opacity=".11"') + e(0, -300, 98, 150, '#c8ffe4', 'opacity=".14"') : ''}${exHinten}${haarHinten}</g>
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
