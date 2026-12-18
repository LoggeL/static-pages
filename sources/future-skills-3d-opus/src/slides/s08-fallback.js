// S08 · 2D-Fallback ohne WebGL: gleicher Gedanke als SVG-Bühne.
import { fallbackTorch } from '../core/kit.js';
import { QUESTIONS, optionLabel, isRecommended } from './s08-data.js';

const SC = 190; // px pro Welteinheit
const SLAB_W = [2.0, 1.76, 1.52, 1.28].map((w) => w * SC);
const SH = 0.26 * SC; // 49
const STEP = SH + 6; // inkl. sichtbarer Oberseite
const BASE = 600; // Bodenlinie
const CAP_W = 1.1 * SC;
const CAP_H = 18;
const CX = 400;

const NS = 'http://www.w3.org/2000/svg';
// Schriftgröße an die Steinbreite anpassen (Instrument Serif kursiv ≈ 0.42 em pro Zeichen)
const fit = (text, w) => {
  const est = text.length * 22 * 0.42;
  const max = w * 0.86;
  return est > max ? ` style="font-size:${Math.max(13, (22 * max) / est).toFixed(1)}px"` : '';
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const PROTO = {
  lampe: `
    <g class="s08f-proto__lampe">
      <ellipse cx="-14" cy="-6" rx="34" ry="8" class="s08f-stone2"/>
      <g transform="translate(-14 -8) rotate(18)">
        <rect x="-11" y="-72" width="22" height="70" rx="5" class="s08f-enamel"/>
        <path d="M-13 -72 L13 -72 L19 -96 L-19 -96 Z" class="s08f-brass"/>
        <ellipse cx="0" cy="-96" rx="19" ry="4" class="s08f-lens"/>
      </g>
      <path d="M30 -2 L52 -36 L74 -2 Z" class="s08f-card"/>
      <path d="M40 -10 q8 -14 14 -6 t12 -14" class="s08f-route"/>
    </g>`,
  raetsel: `
    <g class="s08f-proto__raetsel">
      <rect x="-46" y="-44" width="92" height="44" rx="5" class="s08f-wood"/>
      <rect x="-32" y="-44" width="6" height="44" class="s08f-brass"/>
      <rect x="26" y="-44" width="6" height="44" class="s08f-brass"/>
      <path d="M-46 -44 Q-40 -86 4 -92 L8 -86 Q-34 -80 -40 -44 Z" class="s08f-wood"/>
      <text x="4" y="-58" class="s08f-q">?</text>
    </g>`,
  kurator: `
    <g class="s08f-proto__kurator">
      <rect x="-40" y="-10" width="80" height="10" rx="3" class="s08f-stone2"/>
      <g transform="translate(0 -10) skewX(-14)">
        <rect x="-36" y="-58" width="72" height="54" rx="3" class="s08f-card"/>
        <path d="M-28 -48 h30 M-28 -36 h52 M-28 -27 h46 M-28 -18 h30" class="s08f-ink"/>
      </g>
      <path d="M22 -4 L66 -14" class="s08f-pencil"/>
    </g>`,
};

const BUSTS = {
  tandem: [
    [178, 1],
    [110, 0.94],
  ],
  direktorin: [[160, 1]],
  alle: [
    [184, 0.82],
    [130, 0.82],
    [78, 0.82],
    [628, 0.82],
  ],
};
const bustSvg = (x, s) => `
  <g class="s08f-bust" transform="translate(${x} ${BASE}) scale(${s})">
    <rect x="-24" y="-34" width="48" height="34" class="s08f-dark"/>
    <path d="M-34 -34 Q-34 -62 -12 -66 L-8 -74 Q-22 -86 -20 -102 Q-18 -124 0 -126 Q18 -124 20 -102 Q22 -86 8 -74 L12 -66 Q34 -62 34 -34 Z" class="s08f-plaster"/>
  </g>`;

export function buildFallback(ctx, stage, handlers) {
  const wrap = document.createElement('div');
  wrap.className = 's08f';
  wrap.innerHTML = `
    <svg class="s08f-svg" viewBox="0 0 800 640" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sockel mit Prototyp, vier Pilot-Bausteine">
      <defs>
        <linearGradient id="s08f-cone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ffe15a" stop-opacity="0"/>
          <stop offset="0.35" stop-color="#ffe15a" stop-opacity="0.16"/>
          <stop offset="1" stop-color="#ffe7a3" stop-opacity="0.42"/>
        </linearGradient>
        <radialGradient id="s08f-floor" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stop-color="#1c2744" stop-opacity="0.9"/>
          <stop offset="1" stop-color="#0b1120" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="s08f-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stop-color="#ffe7a3" stop-opacity="0.8"/>
          <stop offset="1" stop-color="#ffe15a" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cx="${CX}" cy="${BASE + 4}" rx="330" ry="34" fill="url(#s08f-floor)"/>
      <polygon class="s08f-cone" points="${CX - 10},70 ${CX + 10},70 ${CX + 120},${BASE - 4 * STEP - 40} ${CX - 120},${BASE - 4 * STEP - 40}" fill="url(#s08f-cone)"/>
      <g class="s08f-busts"></g>
      <g class="s08f-ghosts">
        ${SLAB_W.map((w, k) => `<rect class="s08f-ghost" data-k="${k}" x="${CX - w / 2}" y="${BASE - k * STEP - SH}" width="${w}" height="${SH}" rx="4"/>`).join('')}
      </g>
      <g class="s08f-slabs"></g>
      <g class="s08f-top">
        <ellipse class="s08f-glow" cx="${CX}" cy="${-CAP_H - 50}" rx="120" ry="90" fill="url(#s08f-glow)"/>
        <rect x="${CX - CAP_W / 2}" y="${-CAP_H}" width="${CAP_W}" height="${CAP_H}" rx="3" class="s08f-cap"/>
        <rect x="${CX - CAP_W / 2}" y="${-CAP_H}" width="${CAP_W}" height="3" class="s08f-brass"/>
        <circle cx="${CX + CAP_W * 0.36}" cy="${-CAP_H / 2}" r="5" class="s08f-brass"/>
        <g class="s08f-proto" transform="translate(${CX} ${-CAP_H})"></g>
      </g>
    </svg>`;
  stage.appendChild(wrap);
  const svg = wrap.querySelector('svg');
  const slabsG = svg.querySelector('.s08f-slabs');
  const topG = svg.querySelector('.s08f-top');
  const protoG = svg.querySelector('.s08f-proto');
  const bustsG = svg.querySelector('.s08f-busts');
  let disposeTorch = null;

  const setTop = (n) => {
    topG.style.transform = `translateY(${BASE - n * STEP}px)`;
  };

  function slabSvg(qKey, optKey, k, animate) {
    const w = SLAB_W[k];
    const x = CX - w / 2;
    const y = BASE - k * STEP - SH;
    const wob = !isRecommended(qKey, optKey);
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', `s08f-slab${wob ? ' is-wobbly' : ''}${animate ? ' is-new' : ''}`);
    g.dataset.q = qKey;
    g.style.setProperty('--k', k);
    g.innerHTML = `
      <path class="s08f-slab__top" d="M${x} ${y} L${x + w} ${y} L${x + w - 10} ${y - 6} L${x + 10} ${y - 6} Z"/>
      <rect class="s08f-slab__face" x="${x}" y="${y}" width="${w}" height="${SH}" rx="4"/>
      <text class="s08f-slab__txt" x="${CX}" y="${y + SH / 2 + 7}" text-anchor="middle"${fit(optionLabel(qKey, optKey), w)}>${esc(optionLabel(qKey, optKey))}</text>`;
    g.addEventListener('click', () => handlers.onPick(qKey));
    return g;
  }

  function render(state, newKey) {
    slabsG.innerHTML = '';
    state.order.forEach((qKey, k) => slabsG.appendChild(slabSvg(qKey, state.answers[qKey], k, qKey === newKey && !ctx.reducedMotion)));
    svg.querySelectorAll('.s08f-ghost').forEach((r, k) => r.classList.toggle('is-gone', k < state.order.length));
    const n = state.order.length;
    setTop(n);
    const complete = n === QUESTIONS.length;
    wrap.classList.toggle('is-on', complete);
    wrap.style.setProperty('--lit', String(n / 4));
    bustsG.innerHTML = (BUSTS[state.answers.wer] || []).map(([x, s]) => bustSvg(x, s)).join('');
    // Taschenlampe der Jury nur, solange der Pilot nicht steht
    if (complete && disposeTorch) {
      disposeTorch();
      disposeTorch = null;
    } else if (!complete && !disposeTorch) {
      disposeTorch = fallbackTorch(wrap, { radius: 320 });
    }
  }

  svg.querySelector('.s08f-ghosts').addEventListener('click', () => handlers.onPick(null));
  protoG.addEventListener('click', () => handlers.onPick(null));

  return {
    setPrototype(info) {
      protoG.innerHTML = PROTO[info.key] || PROTO.lampe;
    },
    restore(state) {
      render(state, null);
    },
    place(qKey, state) {
      render(state, qKey);
    },
    reset() {
      render({ answers: {}, order: [] }, null);
    },
    focus(qKey) {
      const el = slabsG.querySelector(`[data-q="${qKey}"]`);
      if (!el) return;
      el.classList.remove('is-ping');
      void el.getBoundingClientRect();
      el.classList.add('is-ping');
    },
    enter() {},
    leave() {},
  };
}
