// S03 · 2D-Fallback ohne WebGL: derselbe Saal als SVG-Zeichnung in Zentralperspektive,
// Dunkelheit über fallbackTorch (Kit), Spuren mit Hotspots in SVG-Koordinaten.

export const HOT = {
  schild: { x: 822, y: 410, pin: [822, 350], r: 60 },
  vitrine: { x: 1012, y: 440, pin: [1012, 372], r: 75 },
  bank: { x: 700, y: 640, pin: [700, 580], r: 110 },
  blatt: { x: 1060, y: 770, pin: [1060, 712], r: 75 },
  aufsicht: { x: 185, y: 455, pin: [185, 360] },
};

const prints = (() => {
  let s = '';
  let seed = 3;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 16; i++) {
    const x = 975 + r() * 70;
    const y = 412 + r() * 48;
    s += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(3 + r() * 2).toFixed(1)}" ry="${(4 + r() * 2).toFixed(1)}"/>`;
  }
  return s;
})();

const steps = (() => {
  let s = '';
  let seed = 9;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2;
    const rad = 0.55 + r() * 0.5;
    const x = 700 + Math.cos(a) * 250 * rad;
    const y = 655 + Math.sin(a) * 70 * rad;
    s += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="7" ry="3.4" transform="rotate(${((a * 180) / Math.PI).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
  }
  return s;
})();

const textLines = (() => {
  let s = '';
  for (let i = 0; i < 16; i++) {
    const w = i === 15 ? 22 : 40 + ((i * 7) % 9);
    s += `<rect x="800" y="${392 + i * 4}" width="${w}" height="1.6"/>`;
  }
  return s;
})();

export function flatSVG() {
  return `
<svg class="s03-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="s03-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1424"/><stop offset="1" stop-color="#1a2440"/></linearGradient>
    <linearGradient id="s03-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#141d33"/><stop offset="1" stop-color="#070b14"/></linearGradient>
    <linearGradient id="s03-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2540"/><stop offset=".6" stop-color="#5a6680"/><stop offset="1" stop-color="#d9cfb8"/></linearGradient>
    <linearGradient id="s03-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cfe3ff" stop-opacity=".22"/><stop offset="1" stop-color="#cfe3ff" stop-opacity=".05"/></linearGradient>
  </defs>
  <rect width="1600" height="900" fill="#070b14"/>
  <polygon points="0,0 1600,0 1170,170 430,170" fill="#0a0f1c"/>
  <polygon points="0,0 430,170 430,560 0,900" fill="#0f1628"/>
  <polygon points="1600,0 1170,170 1170,560 1600,900" fill="#0f1628"/>
  <rect x="430" y="170" width="740" height="390" fill="url(#s03-wall)"/>
  <polygon points="0,900 1600,900 1170,560 430,560" fill="url(#s03-floor)"/>
  <rect x="430" y="548" width="740" height="12" fill="#1b2540"/>
  <!-- Fenster rechts -->
  <polygon points="1300,150 1380,118 1380,300 1300,318" fill="#3a4f86" opacity=".55"/>
  <!-- Gemälde + Schild -->
  <rect x="512" y="252" width="216" height="156" fill="#2a2a2e"/>
  <rect x="522" y="262" width="196" height="136" fill="url(#s03-sky)"/>
  <path d="M522 352 l20 -18 l14 10 l18 -26 l10 14 l22 -8 l12 -30 l12 30 l26 4 l18 -16 l22 20 l22 -6 l12 12 v64 h-196z" fill="#141b2e"/>
  <rect x="522" y="372" width="196" height="26" fill="#2c3550"/>
  <g class="s03-svg__clue" data-id="schild">
    <rect x="794" y="378" width="56" height="72" fill="#ece4d3"/>
    <rect x="800" y="383" width="30" height="4" fill="#1a1d26"/>
    <g fill="#1a1d26" opacity=".7">${textLines}</g>
  </g>
  <g stroke="#c9c3b2" stroke-width="4" fill="none">
    <line x1="500" y1="520" x2="500" y2="600"/><line x1="745" y1="520" x2="745" y2="600"/>
    <path d="M500 524 Q622 560 745 524" stroke="#2b3556" stroke-width="5"/>
  </g>
  <!-- Vergleich: Sockel + saubere Vitrine -->
  <rect x="380" y="380" width="44" height="190" fill="#d9d1c1" opacity=".55"/>
  <path d="M392 380 q-8 -40 10 -60 q18 20 10 60z" fill="#e8e0d0" opacity=".6"/>
  <rect x="1098" y="460" width="56" height="100" fill="#1a2238"/>
  <rect x="1100" y="400" width="52" height="60" fill="url(#s03-glass)" stroke="#c9ced8" stroke-opacity=".5"/>
  <path d="M1118 458 q-6 -24 8 -40 q14 16 8 40z" fill="#e8e0d0" opacity=".7"/>
  <!-- 02 Vitrine mit Grammophon -->
  <g class="s03-svg__clue" data-id="vitrine">
    <rect x="955" y="470" width="114" height="140" fill="#1a2238"/>
    <rect x="958" y="468" width="108" height="6" fill="#273257"/>
    <rect x="985" y="440" width="44" height="22" fill="#3a2c26"/>
    <path d="M1004 440 L1016 414 Q1030 392 1058 388 L1052 410 Q1030 412 1020 440z" fill="#e8e0d0"/>
    <path d="M1029 452 h12 v10" stroke="#d9cfb6" stroke-width="3" fill="none"/>
    <rect x="950" y="388" width="124" height="82" fill="url(#s03-glass)" stroke="#c9ced8" stroke-opacity=".55" stroke-width="2"/>
    <g fill="none" stroke="#f4efe6" stroke-opacity=".55" stroke-width="1">${prints}</g>
  </g>
  <!-- 03 Bank + Schuhspuren -->
  <g class="s03-svg__clue" data-id="bank">
    <g fill="#b9c3dd" opacity=".28">${steps}</g>
    <polygon points="560,618 840,618 870,648 530,648" fill="#1f2a46"/>
    <rect x="530" y="648" width="340" height="16" rx="6" fill="#18213a"/>
    <rect x="556" y="664" width="10" height="44" fill="#9aa1ae"/><rect x="834" y="664" width="10" height="44" fill="#9aa1ae"/>
    <ellipse cx="640" cy="632" rx="34" ry="7" fill="#33416a"/><ellipse cx="760" cy="632" rx="34" ry="7" fill="#33416a"/>
  </g>
  <!-- 04 Arbeitsblatt -->
  <g class="s03-svg__clue" data-id="blatt">
    <polygon points="1010,742 1100,728 1124,792 1028,808" fill="#f1ebde"/>
    <g stroke="#20232c" stroke-width="2" opacity=".55">
      <line x1="1022" y1="752" x2="1070" y2="745"/><line x1="1025" y1="763" x2="1088" y2="754"/>
      <line x1="1028" y1="774" x2="1092" y2="765"/><line x1="1031" y1="785" x2="1096" y2="776"/>
    </g>
    <path d="M1098 788 l8 -10 q6 -8 12 -6" stroke="#2a3c8a" stroke-width="2" fill="none"/>
  </g>
  <!-- Aufsicht (erst im Hellen sichtbar) -->
  <g class="s03-svg__auf">
    <rect x="70" y="600" width="70" height="10" fill="#2b2f3c"/><rect x="74" y="610" width="6" height="70" fill="#2b2f3c"/><rect x="130" y="610" width="6" height="70" fill="#2b2f3c"/><rect x="70" y="520" width="8" height="90" fill="#2b2f3c"/>
    <path d="M150 830 L156 560 Q160 520 185 515 Q210 520 214 560 L220 830z" fill="#e3d6bf"/>
    <circle cx="185" cy="478" r="30" fill="#e8dcc5"/>
    <circle cx="185" cy="440" r="14" fill="#d8caa9"/>
    <circle cx="203" cy="620" r="7" fill="none" stroke="#d2b46a" stroke-width="3"/>
  </g>
  <g class="s03-svg__lines" stroke="#ffe15a" stroke-width="3" stroke-dasharray="6 8" fill="none">
    <line data-id="schild" x1="200" y1="478" x2="822" y2="410"/>
    <line data-id="vitrine" x1="200" y1="478" x2="1012" y2="440"/>
    <line data-id="bank" x1="200" y1="478" x2="700" y2="640"/>
    <line data-id="blatt" x1="200" y1="478" x2="1060" y2="770"/>
  </g>
</svg>`;
}
