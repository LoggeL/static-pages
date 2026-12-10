// Testseite des Wasser-Renderers: Attrappe oder echte Simulation, mit Zeitmessung.
import { CX, CY, VIEW_SIZE, MAX_DPR, DT, DEFAULT_THEME } from '../src/config.js';
import { createWaterRenderer } from '../src/render/water.js';
import { createMockTerrain, createMockSim, SEA_R } from './water.mock.js';

const params = new URLSearchParams(location.search);
const num = (name, fallback) => (params.has(name) ? Number(params.get(name)) : fallback);

const canvas = document.getElementById('gl');
const info = document.getElementById('info');
if (num('info', 1) === 0) info.style.display = 'none';
const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
if (num('float', 1) === 0) {
  const original = gl.getExtension.bind(gl);
  gl.getExtension = (name) => (/color_buffer_(half_)?float/.test(name) ? null : original(name));
}
const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');

const water = createWaterRenderer(gl);
water.setTheme(DEFAULT_THEME);

// ------------------------------------------------------------ Welt

let terrain = createMockTerrain();
let sim;
let realSim = null;
const moon = { x: CX + 4, y: CY - 70, vx: 0, vy: 0, tool: 'tide', action: num('pull', 0), power: Math.abs(num('pull', 0)), radius: 20 };

if (params.get('sim') === 'real') {
  const { FluidSim } = await import('../src/sim/fluid.js');
  realSim = new FluidSim(terrain);
  realSim.fill((x, y) => Math.hypot(x - CX, y - CY) < SEA_R);
  sim = realSim;
} else {
  const list = params.get('parts');
  const options = list ? Object.fromEntries(['sea', 'ball', 'spray', 'drops', 'film', 'ice'].map((k) => [k, list.split(',').includes(k)])) : {};
  sim = createMockSim(terrain, options);
}
water.setTerrain(terrain);

// ------------------------------------------------------------ Hintergrund

const camera = { scale: 1, ox: 0, oy: 0, width: 1, height: 1, dpr: 1 };
const background = { texture: gl.createTexture(), framebuffer: gl.createFramebuffer() };
let scene = null;
if (params.get('bg') === 'scene') {
  const { createSceneRenderer } = await import('../src/render/scene.js');
  scene = createSceneRenderer(gl);
  scene.setLevel(terrain, DEFAULT_THEME);
}

function paintBackground(pxW, pxH) {
  const c = new OffscreenCanvas(pxW, pxH);
  const ctx = c.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, pxH);
  sky.addColorStop(0, DEFAULT_THEME.sky[0]);
  sky.addColorStop(1, DEFAULT_THEME.sky[1]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, pxW, pxH);
  let seed = 3;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 520; i++) {
    ctx.fillStyle = `rgba(235,240,255,${0.15 + rand() * 0.75})`;
    const s = rand() * rand() * 3 + 0.6;
    ctx.fillRect(rand() * pxW, rand() * pxH, s, s);
  }
  const k = pxW / camera.width;
  ctx.setTransform(k * camera.scale, 0, 0, k * camera.scale, k * camera.ox, k * camera.oy);
  const path = new Path2D();
  for (let i = 0; i <= 1440; i++) {
    const a = (i / 1440) * Math.PI * 2 - Math.PI;
    const r = terrain.surfaceR(a);
    const x = CX + Math.cos(a) * r;
    const y = CY + Math.sin(a) * r;
    if (i === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  }
  const soil = ctx.createRadialGradient(CX, CY, 10, CX, CY, 56);
  soil.addColorStop(0, DEFAULT_THEME.soilDeep);
  soil.addColorStop(1, DEFAULT_THEME.soil);
  ctx.fillStyle = soil;
  ctx.fill(path);
  ctx.save();
  ctx.clip(path);
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = `rgba(255,225,200,${0.04 + rand() * 0.1})`;
    ctx.beginPath();
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * 54;
    ctx.arc(CX + Math.cos(a) * r, CY + Math.sin(a) * r, 0.4 + rand() * 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = DEFAULT_THEME.rim;
  ctx.stroke(path);
  ctx.restore();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, background.texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  setParameters();
}

function setParameters() {
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

const view = { zoom: num('zoom', 1), cx: num('cx', CX), cy: num('cy', CY) };

function resize() {
  const width = Math.max(1, window.innerWidth);
  const height = Math.max(1, window.innerHeight);
  const dpr = num('dpr', Math.min(window.devicePixelRatio || 1, MAX_DPR));
  const pxW = Math.round(width * dpr);
  const pxH = Math.round(height * dpr);
  const scale = (Math.min(width, height) / VIEW_SIZE) * view.zoom;
  Object.assign(camera, { width, height, dpr, scale, ox: width / 2 - view.cx * scale, oy: height / 2 - view.cy * scale });
  canvas.width = pxW;
  canvas.height = pxH;
  water.resize(pxW, pxH);
  if (scene) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, background.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, pxW, pxH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    setParameters();
    gl.bindFramebuffer(gl.FRAMEBUFFER, background.framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, background.texture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    scene.resize(pxW, pxH);
  } else {
    paintBackground(pxW, pxH);
  }
}

// ------------------------------------------------------------ Eingabe

const pointer = { x: moon.x, y: moon.y, action: moon.action };
const toWorld = (e) => {
  pointer.x = (e.clientX - camera.ox) / camera.scale;
  pointer.y = (e.clientY - camera.oy) / camera.scale;
};
canvas.addEventListener('pointermove', toWorld);
canvas.addEventListener('pointerdown', (e) => {
  toWorld(e);
  pointer.action = e.button === 2 ? -1 : 1;
});
window.addEventListener('pointerup', () => (pointer.action = num('pull', 0)));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ------------------------------------------------------------ Schleife

let time = num('t', 0);
let paused = num('pause', 0) === 1;
const stats = { gpu: [], cpu: [], frames: 0 };
const pending = [];
const median = (list) => (list.length ? [...list].sort((a, b) => a - b)[list.length >> 1] : NaN);
const percentile = (list, p) => (list.length ? [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * p)] : NaN);

function tick() {
  const nx = moon.x + (pointer.x - moon.x) * 0.2;
  const ny = moon.y + (pointer.y - moon.y) * 0.2;
  moon.vx = (nx - moon.x) / DT;
  moon.vy = (ny - moon.y) / DT;
  moon.x = nx;
  moon.y = ny;
  moon.action = pointer.action;
  moon.power = Math.abs(pointer.action);
  if (realSim) {
    realSim.setMoon({ x: moon.x, y: moon.y, vx: moon.vx, vy: moon.vy, force: moon.action, radius: moon.radius });
    realSim.step(DT);
  } else {
    sim.update(DT, moon);
  }
  time += DT;
}

function drawMoonMarker() {
  // Schlichter Mond als Orientierung, per Scissor gezeichnet (nur auf der Testseite).
  const k = canvas.width / camera.width;
  const sx = (moon.x * camera.scale + camera.ox) * k;
  const sy = canvas.height - (moon.y * camera.scale + camera.oy) * k;
  const r = 2.4 * camera.scale * k;
  gl.enable(gl.SCISSOR_TEST);
  gl.clearColor(1.0, 0.94, 0.78, 1);
  for (let y = -r; y <= r; y++) {
    const half = Math.sqrt(Math.max(0, r * r - y * y));
    gl.scissor(Math.round(sx - half), Math.round(sy + y), Math.round(half * 2), 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  gl.disable(gl.SCISSOR_TEST);
}

function draw() {
  if (scene) scene.render({ camera, time, framebuffer: background.framebuffer, moon });
  let query = null;
  if (timer && pending.length < 4) {
    query = gl.createQuery();
    gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
  }
  const start = performance.now();
  water.render({ sim, camera, time, background: background.texture, moon });
  stats.cpu.push(performance.now() - start);
  if (query) {
    gl.endQuery(timer.TIME_ELAPSED_EXT);
    pending.push(query);
  }
  drawMoonMarker();
  while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
    const q = pending.shift();
    if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) stats.gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
    gl.deleteQuery(q);
  }
  while (stats.cpu.length > 120) stats.cpu.shift();
  while (stats.gpu.length > 120) stats.gpu.shift();
}

let last = performance.now();
let accumulator = 0;
let fps = 60;

function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  fps += (1 / Math.max(elapsed, 1e-3) - fps) * 0.05;
  if (!paused) {
    accumulator = Math.min(accumulator + elapsed, DT * 2);
    while (accumulator >= DT * 0.95) {
      tick();
      accumulator -= DT;
    }
  }
  draw();
  if (stats.frames++ % 20 === 0) {
    const err = gl.getError();
    info.textContent =
      `Partikel ${sim.count}   ${canvas.width}×${canvas.height}   ${realSim ? 'echte Simulation' : 'Attrappe'}\n` +
      `FPS ${fps.toFixed(0)}   Wasser GPU ${timer ? median(stats.gpu).toFixed(2) : '–'} ms   CPU ${median(stats.cpu).toFixed(2)} ms` +
      (err ? `\nGL-Fehler ${err}` : '');
  }
  requestAnimationFrame(frame);
}

window.addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);

// Für automatisierte Prüfungen
window.__water = {
  gl,
  moon,
  pointer,
  view,
  stats,
  get sim() {
    return sim;
  },
  get paused() {
    return paused;
  },
  set paused(value) {
    paused = value;
  },
  // Kamera setzen: Mittelpunkt in Weltkoordinaten und Vergrößerung
  look(cx, cy, zoom) {
    Object.assign(view, { cx, cy, zoom });
    resize();
  },
  steps(n) {
    for (let i = 0; i < n; i++) {
      tick();
      draw();
    }
  },
  // Misst render() allein: CPU-Anteil, GPU (Timer-Query) und Gesamtzeit mit erzwungener Synchronisation.
  async bench(n = 60) {
    const pixel = new Uint8Array(4);
    const sync = () => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    };
    const queries = [];
    let cpu = 0;
    sync();
    const start = performance.now();
    for (let i = 0; i < n; i++) {
      const query = timer ? gl.createQuery() : null;
      if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      const t0 = performance.now();
      water.render({ sim, camera, time: time + (i + 1) * DT, background: background.texture, moon });
      cpu += performance.now() - t0;
      if (query) {
        gl.endQuery(timer.TIME_ELAPSED_EXT);
        queries.push(query);
      }
    }
    sync();
    const total = (performance.now() - start) / n;
    time += n * DT;
    const gpu = [];
    for (let tries = 0; tries < 100 && queries.length; tries++) {
      await new Promise((resolve) => setTimeout(resolve, 20));
      while (queries.length && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) {
        gpu.push(gl.getQueryParameter(queries[0], gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(queries.shift());
      }
    }
    return {
      count: sim.count,
      size: [canvas.width, canvas.height],
      cpuMs: cpu / n,
      gpuMs: [median(gpu), percentile(gpu, 0.9)],
      wallMs: total,
      error: gl.getError(),
    };
  },
  report() {
    return {
      count: sim.count,
      size: [canvas.width, canvas.height],
      fps,
      gpu: [median(stats.gpu), percentile(stats.gpu, 0.9)],
      cpu: [median(stats.cpu), percentile(stats.cpu, 0.9)],
      error: gl.getError(),
    };
  },
};
