// S02 · 2D-Fallback ohne WebGL: derselbe Saal als SVG. Lichtspuren der Klasse
// (CSS-Animation, bei reduzierter Bewegung als Standbild), Direktorin als Büste,
// drei Objekte auf Sockeln, Auswahl im Lichtkegel.
import { fallbackTorch } from '../core/kit.js';

const X = { schilder: 530, verbot: 800, fragen: 1070 };
const PT = 668; // Sockel-Oberkante
const PB = 800; // Sockel-Fuß

// Bahnen der Klasse: von der Tür hinten rechts zur Tür vorne links
const lanes = [
  { d: 'M968 548 C 840 572, 640 600, 470 632 S 230 684, 120 706', w: 1, o: 0.9 },
  { d: 'M978 556 C 860 588, 690 622, 520 660 S 260 716, 130 742', w: 1.15, o: 0.75 },
  { d: 'M958 544 C 820 560, 600 584, 430 610 S 210 652, 110 670', w: 0.9, o: 0.6 },
  { d: 'M988 562 C 880 604, 720 646, 560 690 S 300 750, 150 780', w: 1.3, o: 0.55 },
];

function ghostStreaks() {
  // je Bahn: übereinander liegende Linien = vertikal verwischte Figur
  return lanes
    .map((ln, i) => {
      const lines = [];
      for (let k = 0; k < 7; k++) {
        const dy = -k * 14 * ln.w;
        const a = (k === 0 ? 0.35 : k < 5 ? 0.85 : 0.6) * ln.o;
        lines.push(`<path d="${ln.d}" transform="translate(0 ${dy.toFixed(1)})" stroke-width="${((k === 5 ? 9 : 4) * ln.w).toFixed(1)}" style="opacity:${a.toFixed(2)}"/>`);
      }
      return `<g class="s02f-lane" style="--i:${i}">${lines.join('')}</g>`;
    })
    .join('');
}

function walker(x, y, s, o) {
  // Profil-Silhouette, läuft nach links
  return `<g transform="translate(${x} ${y}) scale(${-s} ${s})" style="opacity:${o}">
    <ellipse cx="0" cy="-150" rx="10" ry="11" stroke="none"/>
    <path d="M2 -136 L 6 -88" stroke-width="18" fill="none"/>
    <rect x="16" y="-136" width="15" height="34" rx="6" stroke="none"/>
    <path d="M0 -128 L -9 -106 L -14 -92" stroke-width="6" fill="none"/>
    <path d="M8 -128 L 16 -108 L 20 -94" stroke-width="6" fill="none"/>
    <path d="M4 -90 L -8 -52 L -16 -10" stroke-width="9" fill="none"/>
    <path d="M8 -90 L 18 -52 L 26 -12" stroke-width="9" fill="none"/>
  </g>`;
}

function optSigns(x) {
  return `<g class="s02f-obj" transform="translate(${x} ${PT})">
      <rect x="-70" y="-10" width="140" height="10" rx="2" class="s02f-paper" transform="rotate(-3)"/>
      <rect x="-64" y="-20" width="132" height="10" rx="2" class="s02f-paper2" transform="rotate(4)"/>
      <rect x="-72" y="-30" width="136" height="10" rx="2" class="s02f-paper" transform="rotate(-2)"/>
      <path d="M-58 -30 L -6 -108 L 0 -108 L -46 -30 Z" class="s02f-paper2"/>
      <path d="M46 -30 L 0 -108 L -6 -108 L 34 -30 Z" class="s02f-paper"/>
      <circle cx="-26" cy="-74" r="8" class="s02f-ink-fill"/>
      <path d="M-40 -56 L -20 -86 M -46 -46 L -30 -70" class="s02f-ink" stroke-width="3"/>
      <line x1="60" y1="-30" x2="60" y2="-120" class="s02f-metal" stroke-width="3"/>
      <rect x="32" y="-150" width="58" height="38" rx="3" class="s02f-paper" transform="rotate(-12 60 -131)"/>
      <path d="M40 -138 h 30 M40 -130 h 40 M40 -122 h 34" class="s02f-ink" stroke-width="3" transform="rotate(-12 60 -131)"/>
    </g>`;
}
function optBasket(x) {
  return `<g class="s02f-obj" transform="translate(${x} ${PT})">
      <rect x="-30" y="-86" width="26" height="50" rx="5" class="s02f-phone" transform="rotate(-14 -17 -61)"/>
      <rect x="-2" y="-96" width="26" height="50" rx="5" class="s02f-phone" transform="rotate(8 11 -71)"/>
      <rect x="2" y="-92" width="18" height="38" rx="2" class="s02f-screen" transform="rotate(8 11 -71)"/>
      <rect x="22" y="-80" width="26" height="50" rx="5" class="s02f-phone" transform="rotate(22 35 -55)"/>
      <path d="M-74 -52 Q 0 -66 74 -52 L 64 -6 Q 0 4 -64 -6 Z" class="s02f-basket"/>
      <path d="M-70 -40 Q 0 -52 70 -40 M-68 -28 Q 0 -40 68 -28 M-66 -16 Q 0 -26 66 -16" class="s02f-weave"/>
      <path d="M-74 -52 Q 0 -66 74 -52" class="s02f-rim"/>
    </g>`;
}
function optTorch(x) {
  return `<g class="s02f-obj" transform="translate(${x} ${PT}) rotate(-8)">
      <path class="s02f-beam" d="M-46 -30 L -250 -110 L -240 40 Z"/>
      <rect x="-20" y="-40" width="74" height="22" rx="8" class="s02f-metal-fill"/>
      <path d="M-20 -46 L -44 -52 L -44 -6 L -20 -12 Z" class="s02f-metal-fill"/>
      <rect x="-50" y="-52" width="8" height="46" rx="3" class="s02f-lens"/>
      <path d="M8 -40 v 22 M18 -40 v 22 M28 -40 v 22" class="s02f-grip"/>
      <rect x="-14" y="-16" width="10" height="16" rx="3" class="s02f-paper"/>
      <rect x="36" y="-16" width="10" height="16" rx="3" class="s02f-paper"/>
    </g>`;
}

function plinth(x) {
  return `<path d="M${x - 74} ${PT} L ${x + 74} ${PT} L ${x + 70} ${PB} L ${x - 70} ${PB} Z" class="s02f-plinth"/>
    <path d="M${x - 74} ${PT} L ${x + 74} ${PT} L ${x + 64} ${PT - 14} L ${x - 64} ${PT - 14} Z" class="s02f-plinth-top"/>`;
}

function optGroup(key, inner) {
  const x = X[key];
  return `<g class="s02f-opt" data-k="${key}">
    <polygon class="s02f-cone" points="${x - 26},0 ${x + 26},0 ${x + 120},${PT - 6} ${x - 120},${PT - 6}"/>
    <ellipse class="s02f-pool" cx="${x}" cy="${PB + 4}" rx="150" ry="22"/>
    <ellipse class="s02f-ring" cx="${x}" cy="${PB + 4}" rx="118" ry="15"/>
    ${plinth(x)}
    ${inner}
    <rect class="s02f-hit" x="${x - 95}" y="${PT - 170}" width="190" height="${PB - PT + 180}"/>
    <circle class="s02f-anchor" data-a="${key}" cx="${x}" cy="${PT + 48}" r="0.5"/>
  </g>`;
}

const SVG = `
<svg class="s02f" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="s02f-back" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1426"/><stop offset="1" stop-color="#18213a"/></linearGradient>
    <linearGradient id="s02f-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#121a30"/><stop offset="1" stop-color="#070b14"/></linearGradient>
    <linearGradient id="s02f-door" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#d6e2ff"/><stop offset="1" stop-color="#5a6fae" stop-opacity=".5"/></linearGradient>
    <radialGradient id="s02f-doorpool" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#aabeff" stop-opacity=".45"/><stop offset="1" stop-color="#aabeff" stop-opacity="0"/></radialGradient>
    <linearGradient id="s02f-streak" gradientUnits="userSpaceOnUse" x1="980" y1="0" x2="110" y2="0">
      <stop offset="0" stop-color="#6b82c8" stop-opacity="0"/><stop offset=".35" stop-color="#8ea4e6" stop-opacity=".5"/><stop offset=".8" stop-color="#eef2ff" stop-opacity=".95"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="s02f-cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe7a3" stop-opacity="0"/><stop offset="1" stop-color="#ffe7a3" stop-opacity=".3"/></linearGradient>
    <radialGradient id="s02f-pool" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe15a" stop-opacity=".55"/><stop offset="1" stop-color="#ffe15a" stop-opacity="0"/></radialGradient>
    <linearGradient id="s02f-beam" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#ffe7a3" stop-opacity=".7"/><stop offset="1" stop-color="#ffe7a3" stop-opacity="0"/></linearGradient>
    <radialGradient id="s02f-spot" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff1d6" stop-opacity=".2"/><stop offset="1" stop-color="#fff1d6" stop-opacity="0"/></radialGradient>
    <linearGradient id="s02f-plaster" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#efe8da"/><stop offset="1" stop-color="#b9b09f"/></linearGradient>
    <filter id="s02f-blur" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="3.2"/></filter>
  </defs>
  <rect width="1600" height="900" fill="#070b14"/>
  <path d="M0 0 L420 120 L420 560 L0 900 Z" fill="#0f1628"/>
  <path d="M1600 0 L1180 120 L1180 560 L1600 900 Z" fill="#0f1628"/>
  <rect x="420" y="120" width="760" height="440" fill="url(#s02f-back)"/>
  <path d="M0 900 L420 560 L1180 560 L1600 900 Z" fill="url(#s02f-floor)"/>
  <path d="M420 560 L1180 560" stroke="#1d2742" stroke-width="6"/>
  <g stroke="#ffffff" stroke-opacity=".035" stroke-width="2">
    <path d="M560 560 L 300 900 M700 560 L 640 900 M900 560 L 960 900 M1040 560 L 1300 900"/>
    <path d="M330 640 H 1270 M240 720 H 1360 M130 810 H 1470"/>
  </g>
  <rect x="930" y="410" width="80" height="150" fill="url(#s02f-door)"/>
  <ellipse cx="970" cy="566" rx="120" ry="18" fill="url(#s02f-doorpool)"/>
  <path d="M120 560 L 200 520 L 200 700 L 120 760 Z" fill="url(#s02f-door)"/>
  <ellipse cx="560" cy="400" rx="90" ry="220" fill="url(#s02f-spot)"/>
  <g fill="url(#s02f-plaster)" opacity=".75">
    ${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M560 ${560 - i * 42} L 578 ${539 - i * 42} L 560 ${518 - i * 42} L 542 ${539 - i * 42} Z"/>`).join('')}
  </g>
  <rect x="640" y="250" width="170" height="118" fill="#2a3556" stroke="#cfc6b3" stroke-opacity=".6" stroke-width="7"/>
  <ellipse cx="700" cy="300" rx="38" ry="26" fill="#5d6a92" opacity=".7"/><rect x="730" y="285" width="60" height="60" fill="#8b93a7" opacity=".4"/>
  <path d="M700 640 L 900 640 L 896 652 L 704 652 Z M712 652 v 34 M888 652 v 34" fill="#1d2742" stroke="#1d2742" stroke-width="8"/>
  <g class="s02f-streaks" fill="none" stroke="url(#s02f-streak)" stroke-linecap="round" filter="url(#s02f-blur)">
    ${ghostStreaks()}
  </g>
  <g class="s02f-walkers" fill="#eef2ff" stroke="#eef2ff" stroke-linecap="round" filter="url(#s02f-blur)">
    ${walker(300, 690, 0.95, 0.42)}${walker(360, 676, 0.9, 0.22)}
    ${walker(470, 664, 0.9, 0.36)}${walker(540, 646, 0.8, 0.2)}
    ${walker(220, 736, 1.08, 0.3)}${walker(640, 618, 0.75, 0.28)}
  </g>
  <g class="s02f-dir" transform="translate(110 -20)">
    <path d="M1062 590 L 1158 590 L 1154 720 L 1066 720 Z" fill="url(#s02f-plaster)" opacity=".85"/>
    <path d="M1058 590 h 104 v -8 h -104 Z" fill="#efe8da" opacity=".85"/>
    <g class="s02f-dir-bust" fill="url(#s02f-plaster)">
      <path d="M1048 582 C 1046 540, 1070 520, 1094 514 L 1126 514 C 1150 520, 1174 540, 1172 582 Z"/>
      <path d="M1080 524 L 1104 568 L 1096 524 Z M1140 524 L 1116 568 L 1124 524 Z" fill="#b9b09f"/>
      <rect x="1100" y="490" width="20" height="30" rx="6"/>
      <ellipse cx="1108" cy="466" rx="26" ry="32"/>
      <path d="M1082 470 C 1078 430, 1134 424, 1136 452 C 1130 444, 1102 440, 1094 458 C 1090 466, 1086 474, 1082 470 Z" fill="#d8cdb6"/>
    </g>
  </g>
  ${optGroup('schilder', optSigns(X.schilder))}
  ${optGroup('verbot', optBasket(X.verbot))}
  ${optGroup('fragen', optTorch(X.fragen))}
  <circle class="s02f-anchor" data-a="who" cx="1218" cy="418" r="0.5"/>
</svg>`;

export function createFlat(ctx, host, hooks) {
  host.classList.add('s02f-host');
  host.innerHTML = SVG;
  const svg = host.querySelector('svg');
  const groups = [...svg.querySelectorAll('.s02f-opt')];
  const disposeTorch = fallbackTorch(host, { radius: 620 });
  const pins = host.parentElement.querySelector('.s02__pins');

  const place = () => {
    const pr = (pins || host).getBoundingClientRect();
    const out = {};
    svg.querySelectorAll('.s02f-anchor').forEach((a) => {
      const r = a.getBoundingClientRect();
      out[a.dataset.a] = { x: r.left + r.width / 2 - pr.left, y: r.top + r.height / 2 - pr.top };
    });
    hooks.onAnchors?.(out);
  };
  // Hochformat: Ausschnitt auf Optionen + Direktorin, oben darf Nacht bleiben
  const frame = () => {
    const r = host.getBoundingClientRect();
    if (!r.width || !r.height) return; // Folie noch nicht ausgelegt (z. B. versteckt) → später erneut
    const a = r.width / r.height;
    if (a < 1.25) {
      const w = 900;
      const h = w / a;
      svg.setAttribute('viewBox', `${825 - w / 2} ${900 - h} ${w} ${h}`);
      svg.setAttribute('preserveAspectRatio', 'xMidYMax meet');
    } else {
      svg.setAttribute('viewBox', '0 0 1600 900');
      svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    }
    place();
  };
  const ro = new ResizeObserver(frame);
  ro.observe(host);

  groups.forEach((g) => {
    const k = g.dataset.k;
    g.addEventListener('click', () => hooks.onPick?.(k));
    g.addEventListener('pointerenter', () => hooks.onHover?.(k));
    g.addEventListener('pointerleave', () => hooks.onHover?.(null));
  });

  return {
    setChoice(key) {
      svg.dataset.choice = key || '';
    },
    setHover(key) {
      groups.forEach((g) => g.classList.toggle('is-hover', g.dataset.k === key));
    },
    enter() {
      requestAnimationFrame(frame);
    },
    leave() {},
    reset() {
      svg.dataset.choice = '';
    },
  };
}
