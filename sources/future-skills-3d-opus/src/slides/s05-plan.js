// S05 · 2D-Grundriss ohne WebGL: gleiche Aussage als Draufsicht (SVG).
import { PHASES, ANGLES, RING_R, LAST, PROTO_DEFAULT } from './s05-data.js';

const W = 2.9;
const D = 2.5;
const NS = 'http://www.w3.org/2000/svg';
const deg = (a) => (a * 180) / Math.PI;
const pos = (i, r = RING_R) => [Math.sin(ANGLES[i]) * r, Math.cos(ANGLES[i]) * r];
const f = (n) => Math.round(n * 1000) / 1000;

function arcPath(from, to, bend = 0) {
  const [ax, ay] = pos(from, RING_R - 0.2);
  const [bx, by] = pos(to, RING_R - 0.2);
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const len = Math.hypot(bx - ax, by - ay) || 1;
  // senkrecht zur Sehne ausbeulen, immer zur selben Seite → sichtbarer Bogen, auch über den Hof
  const px = -(by - ay) / len;
  const py = (bx - ax) / len;
  const amt = len * (0.28 + bend * 0.12);
  const cx = mx * 0.55 + px * amt;
  const cy = my * 0.55 + py * amt;
  return `M${f(ax)} ${f(ay)} Q${f(cx)} ${f(cy)} ${f(bx)} ${f(by)}`;
}

function pictogram(i, proto) {
  // lokale Koordinaten: Raummitte 0/0, +y = offene Seite (außen)
  switch (i) {
    case 0:
      return `<text class="pg-q" x="0" y="0.42" text-anchor="middle">?</text>`;
    case 1: {
      let s = '';
      for (let k = 0; k < 9; k++) {
        const u = k / 8;
        const x = 1.05 - u * 1.5 + (k % 2 ? 0.07 : -0.07);
        const y = 0.85 - u * 1.3;
        s += `<ellipse class="pg-print" cx="${f(x)}" cy="${f(y)}" rx="0.05" ry="0.085" transform="rotate(-48 ${f(x)} ${f(y)})"/>`;
      }
      return `${s}<circle class="pg-solid" cx="-0.95" cy="-0.75" r="0.2"/>`;
    }
    case 2: {
      let s = '';
      for (let k = 0; k < 4; k++) {
        const a = -1.15 + (2.3 * k) / 3 + Math.PI;
        s += `<circle class="pg-solid" cx="${f(Math.sin(a) * 0.95)}" cy="${f(Math.cos(a) * 0.72 + 0.25)}" r="0.17"/>`;
      }
      return `${s}<circle class="pg-ring" cx="0" cy="0.3" r="0.28"/>`;
    }
    case 3: {
      let s = '';
      const hot = new Set([4, 9, 15]);
      for (let k = 0; k < 20; k++) {
        const c = k % 7;
        const r = Math.floor(k / 7);
        s += `<rect class="${hot.has(k) ? 'pg-hot' : 'pg-solid'}" x="${f(-0.95 + c * 0.29)}" y="${f(-0.95 + r * 0.29)}" width="0.2" height="0.2" transform="rotate(${(k * 37) % 13 - 6} ${f(-0.85 + c * 0.29)} ${f(-0.85 + r * 0.29)})"/>`;
      }
      return s;
    }
    case 4:
      return `<rect class="pg-table" x="-0.72" y="-0.37" width="1.44" height="0.74" rx="0.04"/>${protoGlyph(proto)}`;
    default: {
      let s = '<rect class="pg-vit" x="-0.32" y="-0.48" width="0.64" height="0.46"/>';
      for (let k = 0; k < 7; k++) {
        const a = -1.25 + (2.5 * k) / 6;
        const r = 0.85 + (k % 2) * 0.22;
        s += `<circle class="pg-solid" cx="${f(Math.sin(a) * r)}" cy="${f(-0.25 + Math.cos(a) * r)}" r="0.11"/>`;
      }
      return s;
    }
  }
}

function protoGlyph(key) {
  if (key === 'raetsel') return '<rect class="pg-card" x="-0.2" y="-0.14" width="0.4" height="0.28" rx="0.05"/><circle class="pg-hot" cx="0" cy="0.02" r="0.04"/>';
  if (key === 'kurator') return [0, 1, 2].map((k) => `<rect class="${k === 1 ? 'pg-hot' : 'pg-card'}" x="${f(-0.36 + k * 0.26)}" y="-0.08" width="0.2" height="0.14"/>`).join('');
  return '<g transform="rotate(-25)"><rect class="pg-card" x="-0.2" y="-0.05" width="0.32" height="0.1" rx="0.04"/><path class="pg-card" d="M0.12 -0.08 L0.22 -0.1 L0.22 0.1 L0.12 0.08Z"/><path class="pg-beam" d="M0.22 -0.1 L0.9 -0.36 L0.9 0.36 L0.22 0.1Z"/></g>';
}

export function createPlan(ctx, host, { onPick }) {
  const RM = ctx.reducedMotion;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-7.9 -7.6 15.8 15.4');
  svg.setAttribute('class', 's05__svg');
  svg.setAttribute('aria-hidden', 'true');
  let rooms = '';
  PHASES.forEach((p, i) => {
    const [x, y] = pos(i);
    const gap = 0.9;
    const seg = (D - gap) / 2;
    const walls = [
      `M${-W / 2} ${-D / 2} H${W / 2}`,
      `M${-W / 2} ${-D / 2} v${seg}`,
      `M${W / 2} ${-D / 2} v${seg}`,
      `M${-W / 2} ${D / 2} v${-seg}`,
      `M${W / 2} ${D / 2} v${-seg}`,
      `M${-W / 2} ${D / 2} h0.42`,
      `M${W / 2} ${D / 2} h-0.42`,
    ].join(' ');
    rooms += `
      <g class="s05p-room" data-i="${i}" transform="translate(${f(x)} ${f(y)}) rotate(${f(-deg(ANGLES[i]))})">
        <rect class="s05p-hit" x="${-W / 2 - 0.2}" y="${-D / 2 - 0.2}" width="${W + 0.4}" height="${D + 0.4}"/>
        <rect class="s05p-rim" x="${-W / 2 - 0.16}" y="${-D / 2 - 0.16}" width="${W + 0.32}" height="${D + 0.32}" rx="0.04"/>
        <rect class="s05p-plate" x="${-W / 2}" y="${-D / 2}" width="${W}" height="${D}"/>
        <g class="s05p-pg">${pictogram(i, PROTO_DEFAULT)}</g>
        <path class="s05p-wall" d="${walls}"/>
      </g>`;
  });
  let dots = '';
  for (let i = 0; i < LAST; i++) {
    const a0 = ANGLES[i];
    const da = Math.atan2(Math.sin(ANGLES[i + 1] - a0), Math.cos(ANGLES[i + 1] - a0));
    dots += `<g class="s05p-path" data-i="${i}">`;
    for (let k = 0; k < 9; k++) {
      const a = a0 + da * (0.28 + (0.44 * k) / 8);
      dots += `<circle cx="${f(Math.sin(a) * RING_R)}" cy="${f(Math.cos(a) * RING_R)}" r="0.05"/>`;
    }
    dots += '</g>';
  }
  svg.innerHTML = `
    <defs>
      <radialGradient id="s05-pool"><stop offset="0" stop-color="#ffe7a3" stop-opacity=".55"/><stop offset=".5" stop-color="#ffe7a3" stop-opacity=".16"/><stop offset="1" stop-color="#ffe7a3" stop-opacity="0"/></radialGradient>
      <filter id="s05-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="0.12"/></filter>
      <marker id="s05-head" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10z" fill="#ffe15a"/></marker>
    </defs>
    <circle class="s05p-court" r="2.06"/>
    ${dots}
    <g class="s05p-pool"><circle r="2.6" fill="url(#s05-pool)"/></g>
    ${rooms}
    <g class="s05p-arcs"></g>
    <path class="s05p-ghost" d=""/>
  `;
  host.appendChild(svg);
  // Raumnummern als HTML-Ebene (Ziffern per CSS, damit sie nicht als Fließtext zählen)
  const numLayer = document.createElement('div');
  numLayer.className = 's05p-nums';
  numLayer.setAttribute('aria-hidden', 'true');
  numLayer.innerHTML = PHASES.map((_, i) => `<span class="s05p-n" data-n="${String(i + 1).padStart(2, '0')}"></span>`).join('');
  host.appendChild(numLayer);
  const numEls = [...numLayer.children];
  const placeNums = () => {
    const m = svg.getScreenCTM();
    if (!m) return;
    const hr = host.getBoundingClientRect();
    const p = svg.createSVGPoint();
    numEls.forEach((el, i) => {
      // Nummer vorne links im Raum (lokal), in Weltkoordinaten des SVG
      const a = ANGLES[i];
      const lx = -W / 2 + 0.45;
      const ly = D / 2 - 0.36;
      const c = Math.cos(-a);
      const s = Math.sin(-a);
      const [x, y] = pos(i);
      p.x = x + lx * c - ly * s;
      p.y = y + lx * s + ly * c;
      const q = p.matrixTransform(m);
      el.style.left = `${q.x - hr.left}px`;
      el.style.top = `${q.y - hr.top}px`;
    });
  };
  new ResizeObserver(placeNums).observe(host);
  requestAnimationFrame(placeNums);
  const roomEls = [...svg.querySelectorAll('.s05p-room')];
  const pathEls = [...svg.querySelectorAll('.s05p-path')];
  const pool = svg.querySelector('.s05p-pool');
  const arcsEl = svg.querySelector('.s05p-arcs');
  const ghost = svg.querySelector('.s05p-ghost');
  const st = { cur: 0, visited: new Set([0]), targets: false, arcs: [] };

  const placePool = () => {
    const [x, y] = pos(st.cur);
    pool.style.transform = `translate(${f(x)}px, ${f(y)}px)`;
  };

  roomEls.forEach((el) => {
    const i = +el.dataset.i;
    el.addEventListener('click', () => onPick(i));
    el.addEventListener('pointerenter', () => {
      el.classList.add('is-hover');
      if (st.targets && i < st.cur) {
        ghost.setAttribute('d', arcPath(st.cur, i));
        ghost.classList.add('is-on');
      }
    });
    el.addEventListener('pointerleave', () => {
      el.classList.remove('is-hover');
      ghost.classList.remove('is-on');
    });
  });

  function paint() {
    roomEls.forEach((el, i) => {
      el.classList.toggle('is-active', i === st.cur);
      el.classList.toggle('is-visited', st.visited.has(i));
      el.classList.toggle('is-target', st.targets && i < st.cur);
    });
    pathEls.forEach((el, i) => el.classList.toggle('is-on', st.visited.has(i) && st.visited.has(i + 1)));
    numEls.forEach((el, i) => {
      el.classList.toggle('is-active', i === st.cur);
      el.classList.toggle('is-visited', st.visited.has(i));
    });
    placePool();
  }

  function addArc(from, to) {
    const bend = st.arcs.filter((a) => a.from === from && a.to === to).length;
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 's05p-arc');
    const d = arcPath(from, to, bend);
    g.innerHTML = `<path class="s05p-arc__glow" d="${d}"/><path class="s05p-arc__core" d="${d}" marker-end="url(#s05-head)"/>`;
    arcsEl.appendChild(g);
    st.arcs.forEach((a) => a.el.classList.add('is-old'));
    st.arcs.push({ from, to, el: g });
    if (!RM) {
      g.querySelectorAll('path').forEach((p) => {
        const len = p.getTotalLength();
        p.style.strokeDasharray = `${len}`;
        p.style.strokeDashoffset = `${len}`;
        void p.getBoundingClientRect();
        p.style.transition = 'stroke-dashoffset 1.3s cubic-bezier(.2,.7,.1,1)';
        p.style.strokeDashoffset = '0';
      });
    }
  }

  paint();

  return {
    go(i, { from = st.cur, back = false } = {}) {
      if (back && from !== i) addArc(from, i);
      st.cur = i;
      ghost.classList.remove('is-on');
      paint();
    },
    setVisited(set) {
      st.visited = new Set(set);
      paint();
    },
    setTargets(on) {
      st.targets = on;
      paint();
    },
    setProto(key) {
      const pg = roomEls[4].querySelector('.s05p-pg');
      pg.innerHTML = pictogram(4, key);
    },
    reset() {
      arcsEl.innerHTML = '';
      st.arcs = [];
      st.visited = new Set([0]);
      st.targets = false;
      st.cur = 0;
      paint();
    },
    anchor() {
      const r = roomEls[st.cur].querySelector('.s05p-plate').getBoundingClientRect();
      const base = ctx.el.getBoundingClientRect();
      return { x: r.left + r.width / 2 - base.left, y: r.top - base.top, z: 0 };
    },
    enter() {
      requestAnimationFrame(placeNums);
    },
    leave() {},
  };
}
