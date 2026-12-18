// S06 · 2D-Fallback ohne WebGL: gleiche Aussage als SVG-Bühne (Sockel, drei Objekte, Umbau per CSS).
import { fallbackTorch } from '../core/kit.js';

const SLOT = { lampe: 420, raetsel: 800, kurator: 1180 };
const EX = [
  { key: 'armillary', x: 250, digit: 4 },
  { key: 'amphora', x: 615, digit: 2 },
  { key: 'ammonite', x: 985, digit: 7 },
  { key: 'painting', x: 1345, digit: 1 },
];

const pedestal = `
  <path d="M-80 0h160v205h-160z" fill="url(#s06pedF)"/>
  <path d="M-80 0h160l-12 -10h-136z" fill="#f1ebde"/>
  <ellipse cx="0" cy="210" rx="120" ry="16" fill="#000" opacity=".45"/>`;

const objLampe = `
  <g class="fb-obj">
    <path d="M-4 0v-38M-26 -44a26 14 0 0 0 52 0" stroke="#d9c084" stroke-width="5" fill="none"/>
    <rect x="-14" y="-6" width="28" height="6" rx="2" fill="#a58d58"/>
    <g transform="translate(-8 -56) rotate(-16)">
      <rect x="-78" y="-15" width="112" height="30" rx="8" fill="#ece4d4"/>
      <g stroke="#1b2343" stroke-width="3">${Array.from({ length: 8 }, (_, i) => `<path d="M${-62 + i * 9} -15v30"/>`).join('')}</g>
      <path d="M34 -15l34 -10v50l-34 -10z" fill="#ece4d4"/>
      <rect x="64" y="-27" width="9" height="54" rx="3" fill="#d9c084"/>
      <ellipse class="fb-lens" cx="74" cy="0" rx="5" ry="22" fill="#fff3c4"/>
      <rect x="0" y="-20" width="14" height="6" rx="2" fill="#d9c084"/>
    </g>
    <g transform="translate(56 -2)">
      <path d="M-30 0l20 -46l20 46z" fill="#f3ede1"/><path d="M-10 -46l20 46h24l-24 -46z" fill="#d8d0c0"/>
      <text x="-10" y="-10" text-anchor="middle" font-family="Instrument Serif, Georgia, serif" font-style="italic" font-size="34" fill="#18224a">?</text>
    </g>
  </g>`;

const objRaetsel = `
  <g class="fb-obj">
    <ellipse class="fb-glow" cx="0" cy="-70" rx="90" ry="40" fill="url(#s06glow)"/>
    <rect x="-78" y="-66" width="156" height="66" rx="6" fill="#17234a"/>
    <rect x="-52" y="-66" width="10" height="66" fill="#d9c084"/><rect x="42" y="-66" width="10" height="66" fill="#d9c084"/>
    <rect x="-24" y="-46" width="48" height="28" rx="4" fill="#d9c084"/>
    ${[0, 1, 2, 3].map((i) => `<rect x="${-19 + i * 10}" y="-41" width="7" height="18" rx="2" fill="#ece4d4"/>`).join('')}
    <g class="fb-lid">
      <path d="M-80 -66a80 30 0 0 1 160 0z" fill="#1d2a55"/>
      <path d="M-52 -82v16h10v-21zM42 -87v21h10v-16z" fill="#d9c084"/>
      <rect x="-6" y="-72" width="12" height="18" rx="2" fill="#d9c084"/>
    </g>
  </g>`;

const objKurator = `
  <g class="fb-obj">
    ${[0, 1, 2, 3, 4].map((i) => `<path d="M${-86 + i} ${-6 - i * 4}l70 -6l14 18l-70 6z" fill="${i % 2 ? '#efe8da' : '#f3ede1'}" stroke="rgba(16,23,43,.12)"/>`).join('')}
    <g transform="translate(30 -6)">
      <path d="M0 0l12 -62M54 0l-8 -62" stroke="#d9c084" stroke-width="3"/>
      <path d="M-6 -50l66 -10l-6 -56l-66 10z" fill="#d9c084"/>
      <path d="M-1 -54l56 -8l-5 -48l-56 8z" fill="#f3ede1"/>
      <path d="M8 -70l36 -5M10 -82l30 -4M12 -94l20 -3" stroke="rgba(27,39,84,.2)" stroke-dasharray="3 4"/>
    </g>
    <g transform="translate(-40 -30) rotate(-14)">
      <rect x="-50" y="-5" width="88" height="10" rx="2" fill="#f2d24a"/>
      <path d="M38 -5l16 5l-16 5z" fill="#e6d3ad"/><path d="M50 -1.4l4 1.4l-4 1.4z" fill="#10172b"/>
      <rect x="-58" y="-5.5" width="9" height="11" fill="#d9c084"/>
    </g>
  </g>`;

const OBJ = { lampe: objLampe, raetsel: objRaetsel, kurator: objKurator };

const exhibitArt = {
  armillary: `
    <rect x="-46" y="-190" width="92" height="190" fill="#141c33"/>
    <g transform="translate(0 -262)" fill="none" stroke="#d9c084" stroke-width="4">
      <circle r="56"/><ellipse rx="56" ry="18"/><ellipse rx="18" ry="56"/><ellipse rx="56" ry="22" transform="rotate(-24)"/>
      <circle r="12" fill="#ece4d4" stroke="none"/>
    </g>
    <path d="M-4 -206h8v-6h-8zM-22 -192h44l-6 -12h-32z" fill="#a58d58"/>`,
  amphora: `
    <rect x="-46" y="-200" width="92" height="200" fill="#141c33"/>
    <path d="M-16 -200c-10 -10 -4 -22 -14 -34c-26 -30 -34 -66 -16 -96c8 -12 20 -18 24 -30v-26h-6v-6h40v6h-6v26c4 12 16 18 24 30c18 30 10 66 -16 96c-10 12 -4 24 -14 34z" fill="#1d2a52" stroke="#8d93ab" stroke-opacity=".5" stroke-width="2"/>
    <path d="M-44 -300h88" stroke="#d8ccb2" stroke-width="4"/><path d="M-42 -284h84" stroke="#d8ccb2" stroke-width="4" stroke-dasharray="8 6"/>
    <path d="M-22 -352c-26 0 -30 22 -20 34M22 -352c26 0 30 22 20 34" stroke="#121a31" stroke-width="6" fill="none"/>`,
  ammonite: `
    <rect x="-46" y="-214" width="92" height="214" fill="#141c33"/>
    <g transform="translate(0 -286)">
      <circle r="58" fill="#e9dcc2"/>
      <path d="M0 0m4 0a4 4 0 1 1 -8 0a10 10 0 0 1 18 0a18 18 0 0 1 -32 0a28 28 0 0 1 52 0a40 40 0 0 1 -72 0" fill="none" stroke="#b9a57e" stroke-width="5"/>
    </g>
    <path d="M-30 -214h60v-14h-60z" fill="#0d1326"/>`,
  painting: `
    <g transform="translate(0 -310)">
      <rect x="-118" y="-84" width="236" height="168" fill="#141c33"/>
      <rect x="-104" y="-70" width="208" height="140" fill="url(#s06sky)"/>
      <circle cx="44" cy="-30" r="16" fill="#f1e6c8"/>
      <path d="M-104 40q50 -40 100 -6t104 -10v46h-204z" fill="#131c38"/>
    </g>`,
};

export function buildFallback(ctx, host, { onPick, btns = [] }) {
  host.classList.add('s06__stage--2d');
  const stands = Object.keys(SLOT)
    .map(
      (k) => `
      <g class="fb-stand" data-key="${k}" style="--x:${SLOT[k]}px">
        <g class="fb-standin">
          <path class="fb-cone" d="M-22 -640h44l100 640h-244z" fill="url(#s06cone)"/>
          ${pedestal}
          ${OBJ[k]}
        </g>
      </g>`,
    )
    .join('');
  const exhibits = EX.map(
    (e, i) => `
    <g class="fb-ex" transform="translate(${e.x} 640)">
      ${exhibitArt[e.key]}
      <rect class="fb-placard" x="-26" y="${e.key === 'painting' ? -210 : -60}" width="52" height="30" rx="3" fill="#1a2340" stroke="rgba(216,206,186,.4)"/>
      <text class="fb-digit" x="${e.key === 'painting' ? -60 : 0}" y="${e.key === 'painting' ? -330 : e.key === 'armillary' ? -250 : -300}" text-anchor="middle" style="--d:${i * 0.12}s">${e.digit}</text>
      <g class="fb-card" style="--d:${0.15 + i * 0.18}s" transform="translate(${e.key === 'painting' ? 150 : 0} ${e.key === 'painting' ? -190 : -110}) rotate(${i % 2 ? 4 : -4})">
        <rect x="-44" y="-30" width="88" height="60" rx="3" fill="#f3ede1"/>
        <circle cx="0" cy="-22" r="4" fill="#ffe15a"/>
        <path class="fb-scribble" pathLength="1" d="M-34 -8c6 -8 10 6 16 -2s10 6 16 -2s10 6 16 -2M-34 6c5 -6 8 4 13 -2s8 4 13 -2s8 4 13 -2s8 4 13 -2M-34 18c6 -6 9 4 14 -2s9 4 14 -2" fill="none" stroke="#1b2754" stroke-width="2.6" stroke-linecap="round"/>
      </g>
    </g>`,
  ).join('');
  const threads = EX.map((e, i) => {
    const y0 = e.key === 'painting' ? 310 : e.key === 'armillary' ? 390 : 340;
    const x0 = e.x + (e.key === 'painting' ? -60 : 0);
    const x1 = 740 + i * 40;
    return `<path class="fb-thread" pathLength="1" d="M${x0} ${y0}Q${(x0 + x1) / 2} ${y0 - 220} ${x1} 470" style="--d:${0.4 + i * 0.1}s"/>`;
  }).join('');

  host.innerHTML = `
    <svg class="fb-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Drei Sockel im dunklen Museumssaal: Taschenlampe, verschlossene Kiste, Stapel leerer Schilder">
      <defs>
        <linearGradient id="s06wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1122"/><stop offset="1" stop-color="#151e36"/></linearGradient>
        <linearGradient id="s06floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1426"/><stop offset="1" stop-color="#05080f"/></linearGradient>
        <linearGradient id="s06pedF" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#cfc6b4"/><stop offset=".45" stop-color="#e8e0d0"/><stop offset="1" stop-color="#a59d8d"/></linearGradient>
        <linearGradient id="s06cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe7a3" stop-opacity=".02"/><stop offset=".7" stop-color="#ffe7a3" stop-opacity=".14"/><stop offset="1" stop-color="#ffe7a3" stop-opacity=".22"/></linearGradient>
        <linearGradient id="s06beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffe7a3" stop-opacity=".75"/><stop offset="1" stop-color="#ffe7a3" stop-opacity=".06"/></linearGradient>
        <linearGradient id="s06sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1430"/><stop offset="1" stop-color="#3a4670"/></linearGradient>
        <radialGradient id="s06glow"><stop offset="0" stop-color="#ffe15a" stop-opacity=".9"/><stop offset="1" stop-color="#ffe15a" stop-opacity="0"/></radialGradient>
        <radialGradient id="s06wash"><stop offset="0" stop-color="#3a4670" stop-opacity=".55"/><stop offset="1" stop-color="#3a4670" stop-opacity="0"/></radialGradient>
        <radialGradient id="s06pool"><stop offset="0" stop-color="#ffe7a3" stop-opacity=".55"/><stop offset="1" stop-color="#ffe7a3" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="1600" height="640" fill="url(#s06wall)"/>
      <rect y="640" width="1600" height="260" fill="url(#s06floor)"/>
      <rect y="628" width="1600" height="12" fill="#1b2540"/>
      ${EX.map((e) => `<ellipse cx="${e.x}" cy="${e.key === 'painting' ? 330 : 380}" rx="190" ry="230" fill="url(#s06wash)"/>`).join('')}
      <g class="fb-exhibits">${exhibits}</g>
      <g class="fb-threads">${threads}</g>
      <g class="fb-code" transform="translate(800 455)">${[4, 2, 7, 1].map((d, i) => `<text x="${-60 + i * 40}" y="0" text-anchor="middle">${d}</text>`).join('')}</g>
      <rect class="fb-dark" width="1600" height="900" fill="#03050b"/>
      <g class="fb-beams">
        <path class="fb-beam" style="--o:0 900px;--d:0s" d="M0 900L560 380L700 470z" fill="url(#s06beam)"/>
        <path class="fb-beam" style="--o:1600px 900px;--d:-2s" d="M1600 900L1300 250L1420 300z" fill="url(#s06beam)" transform="scale(1 1)"/>
        <path class="fb-beam" style="--o:0 520px;--d:-4s" d="M0 520L220 370L270 420z" fill="url(#s06beam)"/>
        <circle class="fb-pool" cx="630" cy="420" r="80" fill="url(#s06pool)"/>
        <circle class="fb-pool" cx="1360" cy="280" r="80" fill="url(#s06pool)"/>
      </g>
      <g class="fb-stands">${stands}</g>
    </svg>`;
  const svg = host.querySelector('svg');
  const groups = [...host.querySelectorAll('.fb-stand')];
  let chosen = null;
  let torchOff = null;

  const pos = {};
  const placeLabels = () => {
    const portrait = window.matchMedia('(max-aspect-ratio: 1/1)').matches;
    const m = svg.getScreenCTM();
    const hr = host.getBoundingClientRect();
    btns.forEach((b) => {
      const p = pos[b.dataset.key];
      if (portrait || !m || !p) {
        b.style.left = '';
        b.style.top = '';
        return;
      }
      const pt = svg.createSVGPoint();
      pt.x = p.x;
      pt.y = p.y + 228 * p.s;
      const q = pt.matrixTransform(m);
      const half = b.offsetWidth / 2 + 14;
      b.style.left = `${Math.round(Math.min(hr.width - half, Math.max(half, q.x - hr.left)))}px`;
      b.style.top = `${Math.round(Math.min(hr.height - 92 - b.offsetHeight, q.y - hr.top))}px`;
    });
  };
  const layout = () => {
    groups.forEach((g) => {
      const k = g.dataset.key;
      let x = SLOT[k];
      let y = 600;
      let s = 1;
      if (chosen) {
        if (k === chosen) {
          x = 800;
          y = 640;
          s = 1.28;
        } else {
          const others = Object.keys(SLOT).filter((o) => o !== chosen);
          x = others.indexOf(k) === 0 ? 150 : 1450;
          y = 585;
          s = 0.78;
        }
      }
      g.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
      pos[k] = { x, y, s };
      g.classList.toggle('is-on', k === chosen);
      g.classList.toggle('is-off', !!chosen && k !== chosen);
    });
    placeLabels();
    if (chosen === 'lampe' && !torchOff) torchOff = fallbackTorch(host, { radius: 220 });
    if (chosen !== 'lampe' && torchOff) {
      torchOff();
      torchOff = null;
    }
  };
  const fit = () => {
    const r = host.getBoundingClientRect();
    const portrait = r.width / Math.max(1, r.height) < 1.2;
    svg.setAttribute('viewBox', portrait ? '40 150 1520 760' : '0 0 1600 900');
    svg.setAttribute('preserveAspectRatio', portrait ? 'xMidYMid meet' : 'xMidYMid slice');
    placeLabels();
  };
  const ro = new ResizeObserver(fit);
  ro.observe(host);
  fit();

  groups.forEach((g) => {
    g.addEventListener('click', () => onPick(g.dataset.key));
  });

  layout();
  return {
    setChoice(key, { snap = false } = {}) {
      chosen = key;
      if (snap) host.classList.add('fb-snap');
      layout();
      if (snap) requestAnimationFrame(() => requestAnimationFrame(() => host.classList.remove('fb-snap')));
    },
    enter() {},
    leave() {},
  };
}
