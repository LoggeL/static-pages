// S01 · 2D-Saal ohne WebGL (SVG). Gleiche Komposition wie die 3D-Szene:
// Rundbogen mit Mondlicht, vier Gips-Büsten, Vitrine mit Amphore, Säule, Gemälde, Absperrung.

const P = 'url(#s01-plaster)';

function bustSVG(key, x, y, s, ped, dim = 1) {
  // Ursprung: Oberkante Sockel (Fuß der Büste). Büste ~170 Einheiten hoch.
  const torso = '<path d="M-80 0 C-82 -36 -56 -56 -22 -62 L22 -62 C56 -56 82 -36 80 0 Z" fill="' + P + '"/>';
  const neck = '<path d="M-14 -96 L14 -96 L17 -58 L-17 -58 Z" fill="url(#s01-plaster-dark)"/>';
  const headShape = '<ellipse cx="0" cy="-128" rx="31" ry="39" fill="' + P + '"/>';
  const face =
    '<path d="M-4 -132 L0 -114 L5 -116" fill="none" stroke="#6d675e" stroke-width="2" opacity=".6"/>' +
    '<path d="M-20 -136 q8 -4 14 0 M6 -136 q8 -4 14 0" fill="none" stroke="#6d675e" stroke-width="2" opacity=".5"/>';
  let back = '';
  let front = '';
  if (key === 'schuelerin') {
    back = '<path d="M-44 -96 C-52 -150 -26 -176 0 -176 C26 -176 52 -150 44 -96 C40 -76 24 -66 0 -64 C-24 -66 -40 -76 -44 -96 Z" fill="url(#s01-plaster-dark)"/>';
    front =
      '<path d="M-40 -70 C-30 -52 30 -52 40 -70" fill="none" stroke="url(#s01-plaster-dark)" stroke-width="14" stroke-linecap="round"/>' +
      '<path d="M-26 -66 C-22 -40 22 -40 26 -66" fill="none" stroke="#2a3350" stroke-width="5"/>' +
      '<rect x="-34" y="-74" width="12" height="18" rx="5" fill="#2a3350"/><rect x="22" y="-74" width="12" height="18" rx="5" fill="#2a3350"/>';
  } else if (key === 'lehrer') {
    front =
      '<path d="M-31 -140 C-30 -168 30 -168 31 -140 C24 -156 -24 -156 -31 -140 Z" fill="url(#s01-plaster-dark)"/>' +
      '<circle cx="-12" cy="-131" r="9.5" fill="none" stroke="#c7b06d" stroke-width="2.4"/><circle cx="12" cy="-131" r="9.5" fill="none" stroke="#c7b06d" stroke-width="2.4"/>' +
      '<path d="M-3 -132 L3 -132" stroke="#c7b06d" stroke-width="2"/>' +
      '<rect x="10" y="-44" width="40" height="30" rx="3" fill="url(#s01-plaster-dark)" transform="rotate(-8 30 -29)"/>';
  } else if (key === 'aufsicht') {
    back = '<circle cx="0" cy="-168" r="17" fill="url(#s01-plaster-dark)"/>';
    front =
      '<path d="M-31 -136 C-32 -170 32 -170 31 -136 C22 -158 -22 -158 -31 -136 Z" fill="url(#s01-plaster-dark)"/>' +
      '<circle cx="34" cy="-38" r="6" fill="none" stroke="#d2b46a" stroke-width="2"/><path d="M34 -32 l-3 12 M36 -32 l4 10" stroke="#d2b46a" stroke-width="2.5"/>';
  } else {
    front =
      '<path d="M-34 -112 C-40 -170 40 -170 34 -112 C30 -128 26 -150 0 -152 C-26 -150 -30 -128 -34 -112 Z" fill="url(#s01-plaster-dark)"/>' +
      '<path d="M-22 -60 L-6 -20 L-30 -4 M22 -60 L6 -20 L30 -4" fill="none" stroke="#8d867a" stroke-width="3"/>';
  }
  const pedestal =
    `<rect x="-50" y="0" width="100" height="${ped}" fill="url(#s01-ped)"/>` +
    `<rect x="-54" y="0" width="108" height="8" fill="#a39b8c"/>`;
  return `<g transform="translate(${x} ${y}) scale(${s})" opacity="${dim}">${pedestal}${back}${torso}${neck}${headShape}${face}${front}</g>`;
}

export function fallbackSVG() {
  const windows = [180, 380]
    .map(
      (x, i) =>
        `<g transform="translate(${x} ${120 + i * 30}) skewY(${8 - i * 3})"><path d="M0 220 V60 a50 50 0 0 1 100 0 V220 Z" fill="#5c74b0" opacity=".55"/><path d="M50 20 V220 M0 110 H100 M0 170 H100" stroke="#0b1020" stroke-width="7"/></g>`,
    )
    .join('');
  const patches = [
    'M120 760 L330 700 L420 760 L200 830 Z',
    'M380 690 L560 650 L640 700 L450 745 Z',
  ]
    .map((d) => `<path d="${d}" fill="#3e5590" opacity=".28"/>`)
    .join('');
  return `
  <svg class="s01__svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Dunkler Museumssaal mit vier Gips-Büsten, einer Vitrine und einem Gemälde">
    <defs>
      <linearGradient id="s01-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1020"/><stop offset="1" stop-color="#1a2136"/></linearGradient>
      <linearGradient id="s01-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#121a2e"/><stop offset="1" stop-color="#05080f"/></linearGradient>
      <radialGradient id="s01-arch" cx=".5" cy=".7" r=".7"><stop offset="0" stop-color="#4a5f98"/><stop offset="1" stop-color="#121a30"/></radialGradient>
      <linearGradient id="s01-plaster" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#efe7d7"/><stop offset=".55" stop-color="#bdb4a4"/><stop offset="1" stop-color="#5f5a52"/></linearGradient>
      <linearGradient id="s01-plaster-dark" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d8cfbe"/><stop offset="1" stop-color="#6c665c"/></linearGradient>
      <linearGradient id="s01-ped" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#cfc7b7"/><stop offset="1" stop-color="#6b665d"/></linearGradient>
      <linearGradient id="s01-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cfe3ff" stop-opacity=".22"/><stop offset="1" stop-color="#cfe3ff" stop-opacity=".04"/></linearGradient>
      <linearGradient id="s01-refl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <mask id="s01-reflmask"><rect x="0" y="600" width="1600" height="300" fill="url(#s01-refl)"/></mask>
    </defs>
    <rect width="1600" height="900" fill="url(#s01-wall)"/>
    <!-- Pilaster + Gesims -->
    <g fill="#1d2540">${[150, 560, 1180, 1420].map((x) => `<rect x="${x}" y="70" width="44" height="540"/>`).join('')}</g>
    <rect x="0" y="62" width="1600" height="14" fill="#232c4a"/>
    <!-- Rundbogen zum Nachbarsaal -->
    <path d="M780 610 V330 a120 120 0 0 1 240 0 V610 Z" fill="url(#s01-arch)"/>
    ${windows}
    <!-- Boden -->
    <rect x="0" y="600" width="1600" height="300" fill="url(#s01-floor)"/>
    <rect x="0" y="598" width="1600" height="10" fill="#232c4a"/>
    <g stroke="#1b2338" stroke-width="2" opacity=".7">${[-600, -200, 200, 600, 1000, 1400, 1800, 2200].map((x) => `<path d="M${800 + (x - 800) * 0.25} 608 L${x} 900"/>`).join('')}<path d="M0 680 H1600 M0 790 H1600"/></g>
    ${patches}
    <!-- Gemälde rechts -->
    <path d="M1452 250 L1572 222 L1572 470 L1452 456 Z" fill="#8d846f"/>
    <path d="M1464 264 L1560 242 L1560 456 L1464 444 Z" fill="#1f2a46"/>
    <circle cx="1528" cy="292" r="7" fill="#efe9d8"/>
    <path d="M1464 380 L1560 372 L1560 456 L1464 444 Z" fill="#0d1424"/>
    <!-- Büsten -->
    ${bustSVG('aufsicht', 900, 492, 0.5, 120, 0.5)}
    ${bustSVG('schuelerin', 760, 470, 0.78, 170)}
    ${bustSVG('lehrer', 1030, 455, 0.8, 190)}
    ${bustSVG('direktorin', 1235, 470, 0.92, 175)}
    <!-- Vitrine mit Amphore -->
    <g transform="translate(1300 520)">
      <rect x="-80" y="80" width="160" height="150" fill="#1a2238"/>
      <path d="M-18 78 C-30 40 -44 20 -40 -10 C-36 -36 -20 -48 -14 -66 L-14 -84 L14 -84 L14 -66 C20 -48 36 -36 40 -10 C44 20 30 40 18 78 Z" fill="#12161f"/>
      <path d="M-40 -6 H40 M-38 4 H38" stroke="#d8cdb6" stroke-width="3"/>
      <rect x="-74" y="-120" width="148" height="200" fill="url(#s01-glass)" stroke="#c9ced8" stroke-opacity=".5" stroke-width="2"/>
    </g>
    <!-- Säule rechts vorne -->
    <g transform="translate(1520 900)">
      <rect x="-90" y="-60" width="180" height="60" fill="url(#s01-ped)"/>
      <path d="M-62 -60 V-400 l20 -14 l18 22 l26 -30 l22 18 l18 -10 V-60 Z" fill="${P}"/>
      <g stroke="#7c766b" stroke-width="3" opacity=".6">${[-46, -26, -6, 14, 34].map((x) => `<path d="M${x} -64 V-390"/>`).join('')}</g>
    </g>
    <!-- Absperrung -->
    <g stroke="#b4ac94" stroke-width="7" stroke-linecap="round">
      <path d="M900 800 V700 M1130 770 V672 M1360 742 V646"/>
    </g>
    <path d="M900 704 Q1015 745 1130 676 Q1245 716 1360 650" fill="none" stroke="#1b2a5c" stroke-width="10"/>
    <!-- Spiegelung im Boden -->
    <g mask="url(#s01-reflmask)" opacity=".5">
      <g transform="translate(0 1210) scale(1 -1)">
        ${bustSVG('schuelerin', 760, 470, 0.78, 170)}
        ${bustSVG('lehrer', 1030, 455, 0.8, 190)}
        ${bustSVG('direktorin', 1235, 470, 0.92, 175)}
      </g>
    </g>
  </svg>`;
}
