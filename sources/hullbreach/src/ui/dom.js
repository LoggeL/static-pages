/** Small DOM helpers. Every setter remembers its last value, so unchanged values never touch the DOM. */
export function h(tag, props, ...children) {
  const node = document.createElement(tag);
  if (props) {
    for (const key in props) {
      const v = props[key];
      if (v == null || v === false) continue;
      if (key === 'class') node.className = v;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), v);
      else node.setAttribute(key, v === true ? '' : v);
    }
  }
  for (const c of children.flat()) if (c != null && c !== false) node.append(c);
  return node;
}

export function text(node, value) {
  if (node._text === value) return;
  node._text = value;
  node.textContent = value;
}

export function style(node, name, value) {
  const cache = node._style || (node._style = {});
  if (cache[name] === value) return;
  cache[name] = value;
  node.style.setProperty(name, value);
}

export function flag(node, name, on) {
  const cache = node._flag || (node._flag = {});
  if (cache[name] === !!on) return;
  cache[name] = !!on;
  node.classList.toggle(name, !!on);
}

export function show(node, on) {
  if (node._shown === !!on) return;
  node._shown = !!on;
  node.hidden = !on;
}

const NF = new Intl.NumberFormat('de-DE');
const NF1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const NF2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const NB = '\u00a0';

export const num = (n) => (Number.isFinite(n) ? NF.format(Math.round(n)) : '–');
export const num1 = (n) => (Number.isFinite(n) ? NF1.format(n) : '–');
export const pct = (v) => (Number.isFinite(v) ? `${Math.round(Math.min(1, Math.max(0, v)) * 100)}${NB}%` : '–');
export const metres = (d) => {
  if (!Number.isFinite(d)) return '–';
  if (d < 1000) return `${Math.round(d)}${NB}m`;
  return `${(d < 100000 && d >= 10000 ? NF1 : NF2).format(d / 1000)}${NB}km`;
};
export const speed = (v) => `${num(v)}${NB}m/s`;
export const clock = (s) => {
  const t = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
/** Accepts 0..1 numbers, { alive, count } or ready-made strings. */
export const state = (v) => {
  if (typeof v === 'number') return pct(v);
  if (typeof v === 'boolean') return v ? 'läuft' : 'aus';
  if (v && typeof v === 'object' && 'alive' in v) return `${v.alive} von ${v.count ?? v.max}`;
  return v == null ? '–' : String(v);
};

export const FONT = '"DIN Alternate","Bahnschrift SemiCondensed","Bahnschrift","Roboto Condensed","Avenir Next Condensed","Arial Narrow",sans-serif';
export const INK = '#ece7dc';
export const AMBER = '#f0a63c';
export const RED = '#ff6a55';

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Backing store size for a canvas, limited so that a 4K display does not pay for more than about 8 million pixels. */
export function fitCanvas(canvas, w, hgt, maxPixels = 8.3e6) {
  const dpr = Math.min(window.devicePixelRatio || 1, Math.sqrt(maxPixels / Math.max(1, w * hgt)));
  const cw = Math.max(1, Math.round(w * dpr)), ch = Math.max(1, Math.round(hgt * dpr));
  if (canvas.width !== cw) canvas.width = cw;
  if (canvas.height !== ch) canvas.height = ch;
  style(canvas, 'width', `${w}px`);
  style(canvas, 'height', `${hgt}px`);
  return dpr;
}

/** A row of buttons of which exactly one is active. On small screens it shrinks to a stepper (see .hb-choice in the stylesheet). */
export function choice(label, items, value, onPick) {
  const buttons = new Map();
  const box = h('div', { class: 'hb-choice', role: 'group', 'aria-label': label });
  const row = h('div', { class: 'hb-choice-row' });
  const api = {
    node: box, value,
    set(v) {
      api.value = v;
      for (const [k, b] of buttons) { b.setAttribute('aria-pressed', String(k === v)); }
    },
  };
  const pick = (v) => { if (v !== api.value) { api.set(v); onPick(v); } };
  const step = (d) => { const i = items.findIndex((it) => it[0] === api.value); pick(items[(i + d + items.length) % items.length][0]); };
  row.append(h('button', { class: 'hb-step', type: 'button', 'aria-label': `${label}: zurück`, onclick: () => step(-1) }, '‹'));
  for (const [v, name] of items) {
    const b = h('button', { class: 'hb-opt', type: 'button', onclick: () => pick(v) }, name);
    buttons.set(v, b); row.append(b);
  }
  row.append(h('button', { class: 'hb-step', type: 'button', 'aria-label': `${label}: weiter`, onclick: () => step(1) }, '›'));
  box.append(h('span', { class: 'hb-choice-label' }, label), row);
  api.set(value);
  return api;
}

export function slider(label, value, { min = 0, max = 1, step = 0.01, format = pct, ends = null, onInput }) {
  const out = h('output', { class: 'hb-slider-out' });
  const input = h('input', { type: 'range', min, max, step, 'aria-label': label });
  const paint = () => { const v = Number(input.value); input.style.setProperty('--v', `${((v - min) / (max - min)) * 100}%`); text(out, format(v)); };
  input.value = value;
  input.addEventListener('input', () => { paint(); onInput(Number(input.value)); });
  paint();
  const node = h('label', { class: 'hb-slider' }, h('span', { class: 'hb-slider-label' }, label), h('span', { class: 'hb-slider-track' }, input, ends && h('span', { class: 'hb-slider-ends' }, h('span', null, ends[0]), h('span', null, ends[1]))), out);
  return { node, input, set(v) { input.value = v; paint(); } };
}
