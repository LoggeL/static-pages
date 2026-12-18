// S04 · 2D-Fassung ohne WebGL: dieselbe Bühne als SVG, Lichtkegel per CSS,
// „Perspektivwechsel“ als Kamerafahrt über die viewBox.
import { fallbackTorch } from '../core/kit.js';

const NS = 'http://www.w3.org/2000/svg';
const VB = [0, 0, 1600, 900];

// Position (Fuß der Büste), Maßstab, Sockelhöhe
const PLACES = {
  schuelerin: { x: 640, y: 492, s: 0.9, ped: 170 },
  lehrer: { x: 860, y: 440, s: 0.8, ped: 170 },
  direktorin: { x: 1080, y: 440, s: 0.8, ped: 170 },
  aufsicht: { x: 1390, y: 540, s: 0.94, ped: 200 },
};
// Perspektive: viewBox-Ausschnitt [x, y, w, h]
const VIEWS = {
  schuelerin: [360, 160, 900, 506],
  lehrer: [560, 110, 820, 461],
  direktorin: [640, 110, 820, 461],
  aufsicht: [880, 190, 820, 461],
};

function bustMarkup(key) {
  // Frontalbüste, Fuß bei (0,0), Höhe ≈ 280. Ruhige, würdevolle Formen.
  const head = `<ellipse cx="0" cy="-196" rx="44" ry="56" fill="url(#s04-pl)"/>
    <path d="M-14 -205 q14 -6 28 0" stroke="#b9ae98" stroke-width="3" fill="none" opacity=".55"/>
    <path d="M0 -196 l-6 22 h10" stroke="#a89d86" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>
    <path d="M-10 -160 q10 4 20 0" stroke="#a89d86" stroke-width="3" fill="none" stroke-linecap="round" opacity=".5"/>
    <path d="M-28 -190 q8 -5 16 0 M12 -190 q8 -5 16 0" stroke="#9e937c" stroke-width="3" fill="none" stroke-linecap="round" opacity=".55"/>`;
  const torso = `<path d="M-132 0 C-136 -58 -112 -98 -46 -112 L-26 -134 L26 -134 L46 -112 C112 -98 136 -58 132 0 Z" fill="url(#s04-pl)"/>
    <rect x="-24" y="-150" width="48" height="44" rx="12" fill="url(#s04-pl-d)"/>`;
  let extra = '';
  let hair = '';
  if (key === 'schuelerin') {
    hair = `<path d="M-60 -150 C-76 -236 -40 -270 0 -270 C40 -270 76 -236 60 -150 C56 -120 40 -112 30 -116 C44 -150 46 -226 0 -232 C-46 -226 -44 -150 -30 -116 C-40 -112 -56 -120 -60 -150 Z" fill="url(#s04-pl-d)"/>`;
    extra = `<path d="M-64 -118 C-40 -92 40 -92 64 -118 C70 -100 60 -84 0 -80 C-60 -84 -70 -100 -64 -118 Z" fill="url(#s04-pl-d)"/>
      <path d="M-44 -108 Q0 -70 44 -108" stroke="#2a3350" stroke-width="7" fill="none" stroke-linecap="round"/>
      <rect x="-60" y="-118" width="22" height="30" rx="9" fill="#2a3350"/><rect x="38" y="-118" width="22" height="30" rx="9" fill="#2a3350"/>`;
  } else if (key === 'lehrer') {
    hair = `<path d="M-46 -206 C-48 -252 48 -258 46 -206 C40 -230 -38 -232 -46 -206 Z" fill="url(#s04-pl-d)"/>`;
    extra = `<g stroke="#c7b06d" stroke-width="3.2" fill="none"><circle cx="-18" cy="-192" r="13"/><circle cx="18" cy="-192" r="13"/><path d="M-5 -193 h10 M-31 -194 l-13 -3 M31 -194 l13 -3"/></g>
      <g transform="translate(58 -58) rotate(-10)"><rect x="-34" y="-40" width="68" height="84" rx="6" fill="url(#s04-pl-d)"/><rect x="-14" y="-46" width="28" height="12" rx="3" fill="#c7b06d"/></g>`;
  } else if (key === 'aufsicht') {
    hair = `<path d="M-47 -196 C-52 -256 52 -256 47 -196 C44 -232 -44 -232 -47 -196 Z" fill="url(#s04-pl-d)"/><circle cx="0" cy="-262" r="22" fill="url(#s04-pl-d)"/>`;
    extra = `<g transform="translate(52 -60)" fill="none" stroke="#d2b46a" stroke-width="3.5"><circle r="12"/><path d="M4 10 l6 26 M-6 10 l-8 22" stroke-linecap="round"/></g>`;
  } else {
    hair = `<path d="M-50 -170 C-60 -246 60 -246 50 -170 C52 -200 46 -226 0 -230 C-46 -226 -52 -200 -50 -170 Z" fill="url(#s04-pl-d)"/>`;
    extra = `<path d="M-46 -112 L-8 -40 L-26 0 M46 -112 L8 -40 L26 0" stroke="#bcb19b" stroke-width="5" fill="none" stroke-linejoin="round"/>`;
  }
  return `${torso}${head}${hair}${extra}`;
}

export function createFlat(ctx, host, { onPick }) {
  const reduced = ctx.reducedMotion;
  host.innerHTML = `
  <svg class="s04-flat" viewBox="${VB.join(' ')}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <radialGradient id="s04-pl" cx="35%" cy="25%" r="85%"><stop offset="0" stop-color="#f7f1e6"/><stop offset=".55" stop-color="#ddd3c1"/><stop offset="1" stop-color="#8f8778"/></radialGradient>
      <radialGradient id="s04-pl-d" cx="35%" cy="25%" r="85%"><stop offset="0" stop-color="#e9dfcc"/><stop offset=".6" stop-color="#c7bca7"/><stop offset="1" stop-color="#7b7465"/></radialGradient>
      <linearGradient id="s04-ped" x1="0" x2="1"><stop offset="0" stop-color="#d7cfbf"/><stop offset=".6" stop-color="#b6ad9c"/><stop offset="1" stop-color="#7d7668"/></linearGradient>
      <radialGradient id="s04-floor" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#1a2440"/><stop offset="1" stop-color="#070b14"/></radialGradient>
      <linearGradient id="s04-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1222"/><stop offset="1" stop-color="#131c33"/></linearGradient>
      <radialGradient id="s04-beam" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffe7a3" stop-opacity=".55"/><stop offset="1" stop-color="#ffe7a3" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="1600" height="640" fill="url(#s04-wall)"/>
    <path d="M1150 560 V250 a90 90 0 0 1 180 0 V560 Z" fill="#1b2849" opacity=".75"/>
    <rect y="620" width="1600" height="280" fill="url(#s04-floor)"/>
    <ellipse cx="900" cy="700" rx="600" ry="120" fill="#141c31" stroke="rgba(207,200,187,.35)" stroke-width="2"/>
    <ellipse cx="900" cy="700" rx="560" ry="104" fill="none" stroke="rgba(232,224,208,.12)" stroke-width="2"/>
    <g class="s04-flat__vit" transform="translate(900 700)">
      <rect x="-60" y="-200" width="120" height="200" fill="#1a2238"/>
      <rect x="-56" y="-318" width="112" height="118" fill="rgba(207,227,255,.08)" stroke="rgba(201,206,216,.55)"/>
      <path d="M-14 -204 C-36 -230 -34 -262 -12 -282 L-10 -300 L10 -300 L12 -282 C34 -262 36 -230 14 -204 Z" fill="#26355c"/>
    </g>
    <g class="s04-flat__people"></g>
  </svg>`;
  const svg = host.querySelector('svg');
  const peopleG = svg.querySelector('.s04-flat__people');
  const nodes = {};
  // Hinten zuerst zeichnen
  ['lehrer', 'direktorin', 'schuelerin', 'aufsicht'].forEach((key) => {
    const p = PLACES[key];
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', `s04-flat__p s04-flat__p--${key}`);
    g.dataset.key = key;
    const floorY = p.y + p.ped;
    g.innerHTML = `
      <ellipse class="s04-flat__ring" cx="${p.x}" cy="${floorY}" rx="${78 * p.s + 14}" ry="${16 * p.s + 4}" fill="none" stroke="#ffe15a" stroke-width="3"/>
      <ellipse cx="${p.x}" cy="${floorY}" rx="${80 * p.s}" ry="${14 * p.s}" fill="rgba(0,0,0,.5)"/>
      <rect x="${p.x - 62 * p.s}" y="${p.y}" width="${124 * p.s}" height="${p.ped}" rx="4" fill="url(#s04-ped)"/>
      <rect x="${p.x - 80 * p.s}" y="${p.y - 4}" width="${160 * p.s}" height="${14 * p.s}" rx="3" fill="#6f6859"/>
      <path d="M${p.x - 64 * p.s} ${p.y - 4} l${10 * p.s} ${-12 * p.s} h${108 * p.s} l${10 * p.s} ${12 * p.s} Z" fill="#a39a88"/>
      <g transform="translate(${p.x} ${p.y - 16 * p.s}) scale(${p.s})">${bustMarkup(key)}</g>`;
    g.addEventListener('click', () => onPick(key));
    peopleG.appendChild(g);
    nodes[key] = g;
  });

  const mq = window.matchMedia('(max-aspect-ratio: 1/1)');
  const VB_P = [430, -300, 1140, 1100];
  const base = () => (mq.matches ? VB_P : VB);
  const viewFor = (key) => {
    if (!mq.matches) return VIEWS[key];
    const p = PLACES[key];
    return [p.x - 360, p.y - 600, 720, 840];
  };
  let vb = base().slice();
  let want = vb.slice();
  let raf = 0;
  let disposeTorch = fallbackTorch(host, { radius: 240 });
  svg.setAttribute('viewBox', vb.join(' '));
  let mode = 'overview';
  let focusKey = null;

  mq.addEventListener?.('change', () => (mode === 'focus' && focusKey ? go(viewFor(focusKey)) : go(base())));
  const apply = () => svg.setAttribute('viewBox', vb.map((n) => n.toFixed(1)).join(' '));
  const tick = () => {
    raf = 0;
    let moving = false;
    vb = vb.map((v, i) => {
      const n = v + (want[i] - v) * (reduced ? 1 : 0.08);
      if (Math.abs(want[i] - n) > 0.3) moving = true;
      return Math.abs(want[i] - n) > 0.3 ? n : want[i];
    });
    apply();
    if (moving) raf = requestAnimationFrame(tick);
  };
  const go = (v) => {
    want = v.slice();
    if (!raf) raf = requestAnimationFrame(tick);
  };

  function spotOn(key) {
    // CSS-Licht fest auf die Person legen
    disposeTorch?.();
    disposeTorch = null;
    host.classList.add('fb-torch');
    const r = svg.getBoundingClientRect();
    const hr = host.getBoundingClientRect();
    const p = PLACES[key];
    const pt = toScreen(p.x, p.y - 150 * p.s, want);
    host.style.setProperty('--fx', `${pt.x * r.width + r.left - hr.left}px`);
    host.style.setProperty('--fy', `${pt.y * r.height + r.top - hr.top}px`);
  }

  // SVG-Koordinate → relative Position (0..1) im Element (preserveAspectRatio slice)
  function toScreen(x, y, box = vb) {
    const r = svg.getBoundingClientRect();
    const s = Math.max(r.width / box[2], r.height / box[3]);
    const ox = (r.width - box[2] * s) / 2;
    const oy = (r.height - box[3] * s) / 2;
    return { x: (ox + (x - box[0]) * s) / r.width, y: (oy + (y - box[1]) * s) / r.height };
  }

  return {
    focus(key) {
      mode = 'focus';
      focusKey = key;
      svg.classList.add('is-focus');
      Object.entries(nodes).forEach(([k, n]) => n.classList.toggle('is-on', k === key));
      go(viewFor(key));
      requestAnimationFrame(() => spotOn(key));
      setTimeout(() => focusKey === key && spotOn(key), reduced ? 30 : 900);
    },
    overview(instant) {
      mode = 'overview';
      focusKey = null;
      svg.classList.remove('is-focus');
      Object.values(nodes).forEach((n) => n.classList.remove('is-on'));
      if (instant) {
        want = base().slice();
        vb = base().slice();
        apply();
      } else go(base());
      if (!disposeTorch) disposeTorch = fallbackTorch(host, { radius: 240 });
    },
    setVisited(key, on) {
      nodes[key].classList.toggle('is-heard', on);
    },
    project(key) {
      const p = PLACES[key];
      const pt = toScreen(p.x, p.y + p.ped * 0.45);
      return { x: pt.x, y: pt.y, vis: true };
    },
    lit() {
      return 0;
    },
    get mode() {
      return mode;
    },
    reset() {
      Object.values(nodes).forEach((n) => n.classList.remove('is-heard'));
      this.overview(true);
    },
    dispose() {
      cancelAnimationFrame(raf);
      disposeTorch?.();
    },
  };
}
