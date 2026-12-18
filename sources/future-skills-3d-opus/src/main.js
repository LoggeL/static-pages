// Deck-Engine: Navigation, Notizen, gemeinsamer Store, ein gemeinsamer WebGL-Renderer.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import slides from 'virtual:slides';
import { createStore } from './core/store.js';
import { SOURCES } from './core/sources.js';
import './styles/base.css';

const params = new URLSearchParams(location.search);
const reducedMotion = params.has('reduced') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = createStore();
const KIND = {
  fall: 'Erfundener Fall',
  fakt: 'Fakt · belegt',
  modell: 'Didaktisches Modell',
  pilot: 'Pilotvorschlag',
};

// ---------- WebGL (ein Kontext für alle Folien) ----------
let gl = null;
function initGL() {
  if (params.has('nogl')) return null;
  try {
    const probe = document.createElement('canvas');
    if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return null;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = 'gl-canvas';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      document.documentElement.classList.add('gl-lost');
    });
    return { THREE, renderer, envMap, views: new Map() };
  } catch (e) {
    console.warn('WebGL nicht verfügbar, 2D-Fallback', e);
    return null;
  }
}
gl = initGL();
document.documentElement.classList.toggle('no-gl', !gl);
document.documentElement.classList.toggle('reduced', reducedMotion);

// ---------- DOM ----------
const app = document.getElementById('app');
app.innerHTML = `
  <main class="deck" id="deck" aria-roledescription="Präsentation"></main>
  <div class="kind" id="kind" aria-hidden="true"></div>
  <nav class="bar" aria-label="Folien-Navigation">
    <div class="progress" id="progress" role="tablist"></div>
    <div class="controls">
      <button class="ctl" id="prev" aria-label="Vorherige Folie" title="Zurück (←)"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
      <span class="count" id="count" aria-live="off"></span>
      <button class="ctl" id="next" aria-label="Nächste Folie" title="Weiter (→ / Leertaste)"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>
      <button class="ctl ctl--text" id="notesBtn" aria-expanded="false" aria-controls="notes" title="Notizen und Quellen (N)">N</button>
      <button class="ctl" id="fsBtn" aria-label="Vollbild" title="Vollbild (F)"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
      <button class="ctl" id="resetBtn" aria-label="Neu starten" title="Neu starten: Wahl der Jury löschen"><svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4"/></svg></button>
    </div>
  </nav>
  <aside class="notes" id="notes" aria-label="Moderationsnotizen und Quellen" hidden>
    <div class="notes__head"><span class="label">Notizen · Quellen</span><button class="ctl" id="notesClose" aria-label="Notizen schließen"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="notes__body" id="notesBody"></div>
  </aside>
  <div class="sr-only" aria-live="polite" id="live"></div>
`;
const deck = document.getElementById('deck');
const progress = document.getElementById('progress');
const live = document.getElementById('live');
const notesEl = document.getElementById('notes');
const notesBody = document.getElementById('notesBody');
const notesBtn = document.getElementById('notesBtn');
const kindEl = document.getElementById('kind');
const countEl = document.getElementById('count');

const entries = slides.map((mod, i) => {
  const section = document.createElement('section');
  section.className = 'slide';
  section.dataset.slide = mod.id;
  section.setAttribute('aria-roledescription', 'Folie');
  section.setAttribute('aria-label', `${i + 1} von ${slides.length}: ${mod.title}`);
  section.hidden = true;
  const inner = document.createElement('div');
  inner.className = 'slide__inner';
  section.appendChild(inner);
  deck.appendChild(section);
  const seg = document.createElement('button');
  seg.className = 'progress__seg';
  seg.setAttribute('role', 'tab');
  seg.setAttribute('aria-label', `Folie ${i + 1}: ${mod.title}`);
  seg.innerHTML = '<i></i>';
  seg.addEventListener('click', () => go(i));
  progress.appendChild(seg);
  return { mod, section, inner, seg, api: null, view: null, built: false };
});

const announce = (t) => {
  live.textContent = '';
  requestAnimationFrame(() => (live.textContent = t));
};

function makeCtx(entry) {
  const ctx = {
    el: entry.inner,
    store,
    reducedMotion,
    goto: (id) => {
      const i = entries.findIndex((e) => e.mod.id === id);
      if (i >= 0) go(i);
    },
    announce,
    gl: null,
  };
  if (gl) {
    ctx.gl = {
      THREE,
      renderer: gl.renderer,
      envMap: gl.envMap,
      view(opts) {
        const v = { ...opts, dirty: true, w: 0, h: 0 };
        entry.view = v;
        // Shader vorwärmen, damit der erste Frame nach dem Folienwechsel nicht stockt
        queueMicrotask(() => {
          try {
            if (!v.scene || !v.camera) return;
            if (gl.renderer.extensions.has('KHR_parallel_shader_compile')) gl.renderer.compileAsync(v.scene, v.camera).catch(() => {});
            else gl.renderer.compile(v.scene, v.camera);
          } catch {
            /* egal */
          }
        });
        // erst nach build() anhängen: Folien dürfen view() vor ihren eigenen Deklarationen aufrufen
        queueMicrotask(() => {
          if (entries[current] === entry && entry.view === v) attachCanvas(entry);
        });
        return {
          invalidate() {
            v.dirty = true;
          },
        };
      },
    };
  }
  return ctx;
}

function build(entry) {
  if (entry.built) return;
  entry.built = true;
  try {
    entry.api = entry.mod.build(makeCtx(entry)) || {};
  } catch (e) {
    console.error(`Folie ${entry.mod.id} konnte nicht aufgebaut werden`, e);
    entry.view = null;
    entry.inner.innerHTML = `<div class="slide-error"><p class="q">${entry.mod.title}</p></div>`;
    entry.api = {};
  }
}

// ---------- Canvas umhängen + Größe ----------
let ro = null;
function sizeView(entry) {
  const v = entry.view;
  if (!v || !v.host || !gl) return;
  const r = v.host.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width));
  const h = Math.max(1, Math.round(r.height));
  if (w === v.w && h === v.h) return;
  v.w = w;
  v.h = h;
  gl.renderer.setSize(w, h, false);
  if (v.camera && v.camera.isPerspectiveCamera) {
    v.camera.aspect = w / h;
    v.camera.updateProjectionMatrix();
  }
  try {
    v.resize?.(w, h);
  } catch (err) {
    console.error(err);
  }
}
function attachCanvas(entry) {
  if (!gl || !entry.view || !entry.view.host) return;
  const c = gl.renderer.domElement;
  if (c.parentElement !== entry.view.host) entry.view.host.appendChild(c);
  entry.view.w = entry.view.h = 0;
  ro?.disconnect();
  ro = new ResizeObserver(() => sizeView(entry));
  ro.observe(entry.view.host);
  sizeView(entry);
}
function snapshot(entry) {
  // Standbild der ausgehenden 3D-Ansicht, damit die Überblendung nicht „leer“ wird
  if (!gl || !entry.view || !entry.view.host) return;
  try {
    const v = entry.view;
    gl.renderer.render(v.scene, v.camera);
    const src = gl.renderer.domElement;
    let img = v.host.querySelector(':scope > canvas.gl-still');
    if (!img) {
      img = document.createElement('canvas');
      img.className = 'gl-still';
      img.setAttribute('aria-hidden', 'true');
      v.host.appendChild(img);
    }
    img.width = src.width;
    img.height = src.height;
    img.getContext('2d').drawImage(src, 0, 0);
  } catch {
    /* egal */
  }
}

// ---------- Navigation ----------
let current = -1;
function indexFromHash() {
  const h = decodeURIComponent(location.hash.replace('#', ''));
  if (!h) return 0;
  const byId = entries.findIndex((e) => e.mod.id === h);
  if (byId >= 0) return byId;
  const n = parseInt(h, 10);
  return Number.isFinite(n) ? Math.min(entries.length - 1, Math.max(0, n - 1)) : 0;
}

function go(i, { fromHash = false } = {}) {
  i = Math.max(0, Math.min(entries.length - 1, i));
  if (i === current) return;
  const prev = entries[current];
  const next = entries[i];
  const dir = i > current ? 1 : -1;
  if (prev) {
    snapshot(prev);
    try {
      prev.api?.leave?.();
    } catch (e) {
      console.error(e);
    }
    prev.section.classList.remove('is-active');
    prev.section.classList.add('is-leaving');
    prev.section.setAttribute('aria-hidden', 'true');
    const s = prev.section;
    setTimeout(() => {
      if (!s.classList.contains('is-active')) {
        s.hidden = true;
        s.classList.remove('is-leaving');
      }
    }, reducedMotion ? 0 : 650);
  }
  current = i;
  build(next);
  next.section.hidden = false;
  next.section.removeAttribute('aria-hidden');
  next.section.style.setProperty('--dir', dir);
  next.section.querySelector(':scope .gl-still')?.remove();
  // Reflow für Übergang
  void next.section.offsetWidth;
  next.section.classList.remove('is-leaving');
  next.section.classList.add('is-active');
  attachCanvas(next);
  try {
    next.api?.enter?.();
  } catch (e) {
    console.error(e);
  }
  entries.forEach((e, k) => {
    e.seg.classList.toggle('is-done', k < i);
    e.seg.classList.toggle('is-current', k === i);
    e.seg.setAttribute('aria-selected', k === i ? 'true' : 'false');
  });
  countEl.textContent = `${String(i + 1).padStart(2, '0')} / ${String(entries.length).padStart(2, '0')}`;
  const kinds = next.mod.kind || [];
  kindEl.innerHTML = kinds.map((k) => `<span class="kind__tag kind__tag--${k}">${KIND[k] || k}</span>`).join('');
  document.getElementById('prev').disabled = i === 0;
  document.getElementById('next').disabled = i === entries.length - 1;
  if (!fromHash) history.replaceState(null, '', `#${next.mod.id}`);
  document.title = `${next.mod.title} · Lichtkegel`;
  renderNotes();
  announce(`Folie ${i + 1} von ${entries.length}: ${next.mod.title}`);
  lastT = performance.now();
}
const nextSlide = () => go(current + 1);
const prevSlide = () => go(current - 1);

// ---------- Notizen ----------
function esc(s) {
  return String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
}
function renderNotes() {
  const e = entries[current];
  if (!e) return;
  const n = e.mod.notes || {};
  const list = (arr) => (arr && arr.length ? `<ul>${arr.map((x) => `<li>${x}</li>`).join('')}</ul>` : '');
  const src = (n.sources || [])
    .map((k) => SOURCES[k])
    .filter(Boolean)
    .map((s) => `<li>${s.url ? `<a href="${s.url}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ↗</a>` : esc(s.label)}${s.note ? `<small>${esc(s.note)}</small>` : ''}</li>`)
    .join('');
  notesBody.innerHTML = `
    <p class="notes__slide"><b>${String(current + 1).padStart(2, '0')}</b> ${esc(e.mod.title)}</p>
    ${n.time ? `<p class="notes__time">${n.time}</p>` : ''}
    ${n.goal ? `<section><h3>Ziel</h3><p>${n.goal}</p></section>` : ''}
    ${n.steps?.length ? `<section><h3>Handgriffe</h3>${list(n.steps)}</section>` : ''}
    ${n.say?.length ? `<section class="notes__say"><h3>Sprechimpulse</h3>${list(n.say)}</section>` : ''}
    ${n.resolve ? `<section><h3>Auflösung</h3><p>${n.resolve}</p></section>` : ''}
    ${n.handover ? `<section><h3>Übergabe</h3><p>${n.handover}</p></section>` : ''}
    ${src ? `<section class="notes__src"><h3>Quellen</h3><ul>${src}</ul></section>` : ''}
  `;
}
function toggleNotes(force) {
  const open = force ?? notesEl.hidden;
  notesEl.hidden = !open;
  notesBtn.setAttribute('aria-expanded', String(open));
  document.documentElement.classList.toggle('notes-open', open);
  if (open) renderNotes();
}

// ---------- Eingaben ----------
document.getElementById('prev').addEventListener('click', prevSlide);
document.getElementById('next').addEventListener('click', nextSlide);
notesBtn.addEventListener('click', () => toggleNotes());
document.getElementById('notesClose').addEventListener('click', () => toggleNotes(false));
const fsBtn = document.getElementById('fsBtn');
function toggleFs() {
  try {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  } catch {
    /* nicht unterstützt */
  }
}
fsBtn.addEventListener('click', toggleFs);
document.getElementById('resetBtn').addEventListener('click', restart);

function restart() {
  store.clear();
  entries.forEach((e) => {
    if (e.built) {
      try {
        e.api?.reset?.();
      } catch (err) {
        console.error(err);
      }
    }
  });
  toggleNotes(false);
  const was = current;
  current = -1;
  if (entries[was]) {
    entries[was].section.classList.remove('is-active');
    entries[was].section.hidden = true;
  }
  go(0);
  announce('Präsentation neu gestartet');
}

const isTyping = (t) => t && (t.closest?.('input, textarea, select, [contenteditable="true"]'));
window.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (isTyping(e.target)) {
    if (e.key === 'Escape') e.target.blur();
    return;
  }
  // Leertaste auf fokussiertem Bedienelement einer Folie: Element auslösen statt blättern (Pfeile blättern immer)
  if (e.key === ' ' && e.target?.closest?.('.slide button, .slide [role="button"], .slide a[href], .slide summary')) return;
  switch (e.key) {
    case 'ArrowRight':
    case 'PageDown':
    case ' ':
      e.preventDefault();
      nextSlide();
      break;
    case 'ArrowLeft':
    case 'PageUp':
      e.preventDefault();
      prevSlide();
      break;
    case 'Home':
      e.preventDefault();
      go(0);
      break;
    case 'End':
      e.preventDefault();
      go(entries.length - 1);
      break;
    case 'n':
    case 'N':
      toggleNotes();
      break;
    case 'f':
    case 'F':
      toggleFs();
      break;
    case 'Escape':
      toggleNotes(false);
      break;
    default:
  }
});
window.addEventListener('hashchange', () => go(indexFromHash(), { fromHash: true }));

// Wischen (nicht auf 3D-Hosts / Bedienelementen)
let sw = null;
deck.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') return;
  if (e.target.closest('.gl-host, .interactive, button, a, input, [data-nonav]')) return;
  sw = { x: e.clientX, y: e.clientY, t: performance.now() };
});
deck.addEventListener('pointerup', (e) => {
  if (!sw) return;
  const dx = e.clientX - sw.x;
  const dy = e.clientY - sw.y;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && performance.now() - sw.t < 700) {
    if (dx < 0) nextSlide();
    else prevSlide();
  }
  sw = null;
});

// Bedienleiste nach Inaktivität ausblenden
let idle;
const wake = () => {
  document.documentElement.classList.remove('idle');
  clearTimeout(idle);
  idle = setTimeout(() => document.documentElement.classList.add('idle'), 3200);
};
['pointermove', 'keydown', 'pointerdown'].forEach((t) => window.addEventListener(t, wake, { passive: true }));
wake();

// ---------- Renderschleife ----------
let lastT = performance.now();
const clock0 = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  if (!gl || document.hidden) return;
  const e = entries[current];
  const v = e?.view;
  if (!v || !v.scene || !v.camera) return;
  const dt = Math.max(0, Math.min(0.1, (now - lastT) / 1000));
  lastT = now;
  try {
    v.frame?.(dt, (now - clock0) / 1000);
    gl.renderer.render(v.scene, v.camera);
  } catch (err) {
    console.error(err);
    e.view = null;
  }
}
requestAnimationFrame(loop);

// Für Tests
window.__deck = {
  ids: entries.map((e) => e.mod.id),
  go: (id) => {
    const i = typeof id === 'number' ? id : entries.findIndex((e) => e.mod.id === id);
    go(i);
  },
  get current() {
    return entries[current]?.mod.id;
  },
  store,
  restart,
  toggleNotes,
  gl: !!gl,
};

go(indexFromHash(), { fromHash: true });
document.documentElement.classList.add('ready');
