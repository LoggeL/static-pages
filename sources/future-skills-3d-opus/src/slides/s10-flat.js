// S10 · 2D-Fallback ohne WebGL: gleiche Aussage als SVG-Bühne.
import { fallbackTorch } from '../core/kit.js';

const EX = { kunde: 840, uebergabe: 1110, neu: 1380 };
const WINS = [560, 975, 1390];
const LX = 1110;

const art = {
  kunde: (x) => `
    <g class="s10f__art">
      <path d="M${x - 46} 318 Q${x} 282 ${x + 46} 318" class="s10f__thread"/>
      <ellipse cx="${x}" cy="356" rx="30" ry="6" class="s10f__pl"/>
      <rect x="${x - 3}" y="358" width="6" height="48" class="s10f__sh"/>
      <ellipse cx="${x}" cy="407" rx="16" ry="3" class="s10f__sh"/>
      <rect x="${x - 17}" y="341" width="10" height="13" rx="2" class="s10f__pl"/>
      <rect x="${x + 7}" y="341" width="10" height="13" rx="2" class="s10f__pl"/>
      <path d="M${x - 74} 302 h10 v50 h30 v7 h-30 v51 h-4 v-45 h-6 v45 h-4 z" class="s10f__pl"/>
      <path d="M${x + 74} 302 h-10 v50 h-30 v7 h30 v51 h4 v-45 h6 v45 h4 z" class="s10f__pl"/>
    </g>`,
  uebergabe: (x) => `
    <g class="s10f__art">
      <path d="M${x - 50} 350 Q${x} 288 ${x + 52} 322" class="s10f__thread"/>
      <rect x="${x - 58}" y="372" width="48" height="38" rx="4" class="s10f__pl"/>
      <rect x="${x + 10}" y="346" width="48" height="64" rx="4" class="s10f__sh2"/>
      <g transform="rotate(-17 ${x} 352)">
        <rect x="${x - 34}" y="334" width="68" height="34" rx="3" class="s10f__pl"/>
        <rect x="${x - 5}" y="334" width="10" height="34" class="s10f__sh"/>
      </g>
    </g>`,
  neu: (x) => `
    <g class="s10f__art">
      <rect x="${x - 26}" y="404" width="52" height="6" rx="2" class="s10f__sh"/>
      <rect x="${x - 3}" y="292" width="6" height="114" class="s10f__sh"/>
      <rect x="${x - 3}" y="290" width="26" height="5" rx="2" class="s10f__sh"/>
      <path d="M${x + 18} 294 L${x + 4} 338 L${x + 18} 346 L${x + 32} 338 Z" class="s10f__band"/>
      <rect x="${x - 4}" y="344" width="44" height="58" rx="5" class="s10f__pl"/>
      <rect x="${x + 2}" y="352" width="14" height="17" rx="2" class="s10f__band2"/>
      <rect x="${x + 20}" y="354" width="15" height="3" class="s10f__band2"/>
      <rect x="${x + 20}" y="361" width="11" height="3" class="s10f__band2"/>
      <rect x="${x - 4}" y="390" width="44" height="7" class="s10f__stripe"/>
    </g>`,
};

function svgMarkup(keys) {
  const win = (cx) => {
    const w = 130;
    const top = 110;
    const bot = 470;
    const r = w / 2;
    const d = `M${cx - r} ${bot} L${cx - r} ${top + r} A${r} ${r} 0 0 1 ${cx + r} ${top + r} L${cx + r} ${bot} Z`;
    return `<g class="s10f__win">
      <path d="${d}" class="s10f__frame" transform="translate(${cx} ${bot}) scale(1.16 1.05) translate(${-cx} ${-bot})"/>
      <path d="${d}" class="s10f__glass"/>
      <path d="M${cx} ${top} V${bot} M${cx - r} ${bot - 90} H${cx + r} M${cx - r} ${bot - 180} H${cx + r} M${cx - r} ${bot - 270} H${cx + r}" class="s10f__mull"/>
      <rect x="${cx - r - 18}" y="${bot}" width="${w + 36}" height="9" class="s10f__sill"/>
    </g>`;
  };
  const shaft = (cx) => `<polygon points="${cx - 65},190 ${cx + 65},190 ${cx + 250},900 ${cx + 40},900" class="s10f__shaft"/>
    <polygon points="${cx + 10},640 ${cx + 150},640 ${cx + 250},900 ${cx + 40},900" class="s10f__pool"/>`;
  const ped = (k) => {
    const x = EX[k];
    return `<g class="s10f__ex" data-key="${k}">
      <polygon points="${x - 24},-60 ${x + 24},-60 ${x + 96},604 ${x - 96},604" class="s10f__key"/>
      <ellipse cx="${x}" cy="606" rx="130" ry="20" class="s10f__glow"/>
      <ellipse cx="${x}" cy="604" rx="80" ry="9" class="s10f__cs"/>
      <rect x="${x - 62}" y="410" width="124" height="194" rx="5" class="s10f__ped"/>
      <rect x="${x - 62}" y="410" width="124" height="9" rx="3" class="s10f__pedtop"/>
      ${art[k](x)}
    </g>`;
  };
  const L = LX;
  return `
  <svg class="s10f__svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="s10f-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="s10f__s-wall0"/><stop offset="1" class="s10f__s-wall1"/></linearGradient>
      <linearGradient id="s10f-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="s10f__s-floor0"/><stop offset="1" class="s10f__s-floor1"/></linearGradient>
      <linearGradient id="s10f-shaft" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4d6" stop-opacity="0.6"/><stop offset="1" stop-color="#fff4d6" stop-opacity="0"/></linearGradient>
      <linearGradient id="s10f-key" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe15a" stop-opacity="0"/><stop offset="1" stop-color="#ffe15a" stop-opacity="0.3"/></linearGradient>
      <linearGradient id="s10f-ped" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#cfc6b4"/><stop offset="0.55" stop-color="#e8e0d0"/><stop offset="1" stop-color="#b3aa98"/></linearGradient>
      <radialGradient id="s10f-glow"><stop offset="0" stop-color="#ffe15a" stop-opacity="0.6"/><stop offset="1" stop-color="#ffe15a" stop-opacity="0"/></radialGradient>
      <radialGradient id="s10f-cs"><stop offset="0" stop-color="#000" stop-opacity="0.5"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
      <linearGradient id="s10f-beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffe7a3" stop-opacity="0.8"/><stop offset="1" stop-color="#ffe7a3" stop-opacity="0"/></linearGradient>
      <filter id="s10f-blur" x="-30%" y="-10%" width="160%" height="120%"><feGaussianBlur stdDeviation="16"/></filter>
    </defs>
    <rect x="-4000" y="-3000" width="9600" height="3560" fill="url(#s10f-wall)"/>
    <rect x="-4000" y="560" width="9600" height="3000" fill="url(#s10f-floor)"/>
    <rect x="-4000" y="548" width="9600" height="12" class="s10f__skirt"/>
    ${WINS.map(win).join('')}
    <g class="s10f__shafts" filter="url(#s10f-blur)">${WINS.map(shaft).join('')}</g>
    ${keys.map(ped).join('')}
    <g class="s10f__lift">
      <ellipse cx="${L}" cy="900" rx="150" ry="16" class="s10f__cs"/>
      <rect x="${L - 92}" y="716" width="184" height="220" rx="6" class="s10f__ped"/>
      <ellipse cx="${L}" cy="716" rx="104" ry="17" class="s10f__pedtop2"/>
      <ellipse cx="${L}" cy="710" rx="100" ry="15" class="s10f__ring"/>
      <g class="s10f__lamp" style="transform-origin: ${L}px 680px">
        <polygon points="${L + 118},680 ${L + 640},540 ${L + 640},820" fill="url(#s10f-beam)" class="s10f__beam"/>
        <rect x="${L - 122}" y="667" width="162" height="26" rx="12" class="s10f__body"/>
        ${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${L - 104 + i * 14}" y="666" width="6" height="28" rx="3" class="s10f__grip"/>`).join('')}
        <path d="M${L + 36} 667 L${L + 86} 655 L${L + 116} 655 L${L + 116} 705 L${L + 86} 705 L${L + 36} 693 Z" class="s10f__body"/>
        <rect x="${L + 112}" y="655" width="10" height="50" rx="3" class="s10f__lens"/>
        <rect x="${L - 8}" y="661" width="22" height="7" rx="3" class="s10f__grip"/>
      </g>
    </g>
  </svg>`;
}

export function createFlat(ctx, { mount, keys, onPick }) {
  mount.innerHTML = `<div class="s10f">${svgMarkup(keys)}</div>`;
  const wrap = mount.querySelector('.s10f');
  const svg = mount.querySelector('svg');
  let disposeTorch = fallbackTorch(wrap, { radius: 280 });

  const fit = () => {
    const r = wrap.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const a = r.width / r.height;
    let vb;
    if (a < 1) {
      const w = 840;
      const h = w / a;
      vb = [LX - w / 2 + 10, 925 - h, w, h];
    } else {
      const h = 900;
      const w = h * a;
      vb = [Math.min(0, 1600 - w), 0, w, h];
    }
    svg.setAttribute('viewBox', vb.map((n) => Math.round(n)).join(' '));
  };
  const ro = new ResizeObserver(fit);
  ro.observe(wrap);
  fit();

  wrap.querySelectorAll('.s10f__ex').forEach((g) => {
    g.addEventListener('click', () => {
      if (!wrap.classList.contains('is-end')) onPick(g.dataset.key);
    });
  });

  const api = {
    anchors() {
      const base = wrap.getBoundingClientRect();
      const m = svg.getScreenCTM();
      if (!m) return [];
      const p = svg.createSVGPoint();
      return keys.map((k) => {
        p.x = EX[k];
        p.y = 618;
        const s = p.matrixTransform(m);
        return { key: k, x: s.x - base.left, y: s.y - base.top };
      });
    },
    select(key) {
      if (!wrap.classList.contains('is-end')) {
        const tx = key ? EX[key] : LX;
        const ang = (Math.atan2(380 - 680, tx - LX) * 180) / Math.PI;
        wrap.style.setProperty('--s10f-rot', `${ang.toFixed(1)}deg`);
      }
      wrap.querySelectorAll('.s10f__ex').forEach((g) => g.classList.toggle('is-sel', g.dataset.key === key));
      wrap.classList.toggle('has-sel', !!key);
    },
    hover(key) {
      wrap.querySelectorAll('.s10f__ex').forEach((g) => g.classList.toggle('is-hov', g.dataset.key === key));
    },
    setMode(mode, instant = false) {
      const end = mode === 'end';
      wrap.classList.toggle('no-anim', !!instant);
      wrap.classList.toggle('is-end', end);
      if (end && disposeTorch) {
        disposeTorch();
        disposeTorch = null;
      } else if (!end && !disposeTorch) disposeTorch = fallbackTorch(wrap, { radius: 280 });
      if (instant) requestAnimationFrame(() => wrap.classList.remove('no-anim'));
    },
    get endTime() {
      return ctx.reducedMotion ? 1.2 : 5.5;
    },
    reset() {
      api.select(null);
      api.setMode('ask', true);
    },
    fit,
  };
  return api;
}
