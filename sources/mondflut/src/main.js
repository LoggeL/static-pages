// Verdrahtet Simulation, Renderer, Eingabe, Audio und Oberfläche.
import { CX, CY, DT, MAX_DPR, DEFAULT_THEME } from './config.js';
import { createSession } from './game/session.js';
import { LEVELS, SANDBOX } from './game/levels.js';
import { createSceneRenderer } from './render/scene.js';
import { createWaterRenderer } from './render/water.js';
import { createFx } from './render/fx.js';
import { createAudio } from './audio.js';
import { createUI } from './ui/ui.js';
import { createInput } from './ui/input.js';

const SAVE_KEY = 'mondflut.progress.v1';
// Auflösungsstufen (Faktor auf die Pixeldichte) für langsame Geräte
const QUALITY = [1, 0.82, 0.68, 0.56];
const SLOW_FPS = 45;
const $ = (id) => document.getElementById(id);

const glCanvas = $('gl');
const fxCanvas = $('fx');
function fatal(message) {
  $('ui').innerHTML = `<p class="fatal">${message}</p>`;
  throw new Error(message);
}

const gl = glCanvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
if (!gl) fatal('MONDFLUT braucht WebGL 2. Bitte einen aktuellen Browser verwenden.');
const ctx = fxCanvas.getContext('2d');

// Alle GL-Objekte entstehen hier – nach einem Context-Verlust noch einmal von vorn.
let scene;
let water;
let background;
let maxTexture = 4096;
function createGraphics() {
  scene = createSceneRenderer(gl);
  water = createWaterRenderer(gl);
  background = { texture: gl.createTexture(), framebuffer: gl.createFramebuffer() };
  maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
}
try {
  createGraphics();
} catch (error) {
  console.error(error);
  fatal('Die Grafik ließ sich nicht starten. Bitte lade die Seite neu oder nimm einen anderen Browser.');
}

const fx = createFx();
// Auf dem Entwicklungsrechner bleibt das Spiel stumm, damit Tests nie zu hören sind (?ton schaltet ein).
const SILENT =
  ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && !new URLSearchParams(location.search).has('ton');
const silentAudio = { muted: true, unlock() {}, setMuted() {}, update() {}, event() {}, music() {} };
const audio = SILENT ? silentAudio : createAudio();
const input = createInput(fxCanvas);

const camera = { scale: 1, ox: 0, oy: 0, width: 1, height: 1, dpr: 1 };
let quality = 0;
let resizePending = false;

function resize() {
  const width = Math.max(1, window.innerWidth);
  const height = Math.max(1, window.innerHeight);
  // Nie breiter als die größte Textur (der Himmel hat rundum noch etwas Rand).
  const dpr = Math.min(
    Math.min(window.devicePixelRatio || 1, MAX_DPR) * QUALITY[quality],
    maxTexture / (1.1 * Math.max(width, height)),
  );
  const pxW = Math.round(width * dpr);
  const pxH = Math.round(height * dpr);
  // Welten mit weiten Umlaufbahnen (viewWidth) zoomen auf schmalen Schirmen weiter heraus.
  const scale = Math.min(width / (session?.level.viewWidth ?? 128), height / 146);
  Object.assign(camera, { width, height, dpr, scale, ox: width / 2 - CX * scale, oy: height / 2 - CY * scale });
  for (const canvas of [glCanvas, fxCanvas]) {
    canvas.width = pxW;
    canvas.height = pxH;
  }
  gl.bindTexture(gl.TEXTURE_2D, background.texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, pxW, pxH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, background.framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, background.texture, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  scene.resize(pxW, pxH);
  water.resize(pxW, pxH);
}

// Nur saubere Einträge übernehmen: Ein kaputter Speicherstand darf das Spiel nie anhalten.
function loadProgress() {
  const clean = {};
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY));
    for (const { id } of LEVELS) {
      const stars = Math.floor(Number(data?.[id]?.stars));
      if (!(stars >= 1)) continue;
      const best = Number(data[id].best);
      clean[id] = { stars: Math.min(3, stars) };
      if (best > 0 && Number.isFinite(best)) clean[id].best = best;
    }
  } catch {
    // Speicher gesperrt oder unlesbar: ohne Fortschritt weiterspielen
  }
  return clean;
}

const progress = loadProgress();

function saveProgress(levelId, stars, best) {
  const old = progress[levelId];
  progress[levelId] = { stars: Math.max(stars, old?.stars || 0), best: Math.min(best, old?.best ?? Infinity) };
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(progress));
  } catch {
    // Privatmodus: Fortschritt gilt dann nur für diese Sitzung.
  }
}

let session = null;
let mode = 'loading'; // loading | title | levels | intro | playing | paused | won | lost
let levelIndex = 0;
let clock = 0;
let endTimer = 0;
let hudTimer = 0;
let splashBudget = 0;

function emit(name, data = {}) {
  fx.event(name, data);
  if (mode === 'playing' || mode === 'won' || mode === 'lost') audio.event(name, data);
}

function showWorld() {
  const theme = { ...DEFAULT_THEME, ...session.level.theme };
  scene.setLevel(session.terrain, theme);
  water.setTheme(theme);
  water.setTerrain(session.terrain);
}

function load(level) {
  fx.reset();
  session = createSession(level, { emit });
  resizePending = true; // Bildausschnitt an die neue Welt anpassen
  showWorld();
  input.reset();
  input.seen = false; // Mond erst bewegen, wenn sich der Zeiger in dieser Welt rührt
  endTimer = 0;
  splashBudget = 0;
  stuck.best = stuck.seconds = 0;
  Object.assign(perf, { time: 0, frames: 0, before: 0, wait: Math.max(2, perf.wait) });
}

// Der Levelaufbau blockiert rund eine Sekunde: erst den Hinweis malen lassen, dann bauen.
let ticket = 0;
function build(label, task, immediate = false) {
  const mine = ++ticket;
  if (immediate) {
    task();
    return;
  }
  mode = 'loading';
  ui.showLoading(label);
  let done = false;
  const run = () => {
    if (done || mine !== ticket) return;
    done = true;
    task();
  };
  requestAnimationFrame(() => setTimeout(run, 0));
  setTimeout(run, 250); // verdeckte Tabs bekommen keine Bilder
}

// Der Titel liegt über einem Planeten, an dem der Mond von allein spielt.
// Die Levelauswahl deckt fast alles zu und baut ihn deshalb nicht eigens neu.
function showMenu(which) {
  const open = () => {
    mode = which;
    fx.reset();
    input.reset();
    audio.music('menu');
    if (which === 'title') ui.showTitle();
    else ui.showLevels(LEVELS, progress);
  };
  if (!session || (which === 'title' && session.level !== LEVELS[0])) {
    build('Der Mond geht auf …', () => {
      load(LEVELS[0]);
      open();
    });
  } else {
    ticket++;
    open();
  }
}

function attractControl() {
  const a = -Math.PI / 2 + clock * 0.28;
  const surface = session.terrain.surfaceR((a + Math.PI * 3) % (Math.PI * 2) - Math.PI);
  const r = Math.max(52, surface + 11) + Math.sin(clock * 0.9) * 5;
  const phase = clock % 7;
  return { tx: CX + Math.cos(a) * r, ty: CY + Math.sin(a) * r, primary: phase > 1 && phase < 5, secondary: false };
}

function startLevel(index, immediate = false) {
  const level = index < 0 ? SANDBOX : LEVELS[index];
  if (!level) return;
  const begin = () => {
    levelIndex = index;
    mode = 'intro';
    load(level);
    ui.showHUD(level);
    ui.showIntro(level, () => {
      mode = 'playing';
      input.reset();
      audio.music(level.id === LEVELS[LEVELS.length - 1].id ? 'boss' : 'level');
    });
    updateHud();
  };
  build('Eine Welt entsteht …', begin, immediate);
}

function restart() {
  startLevel(levelIndex);
}

function pause() {
  if (mode !== 'playing') return;
  mode = 'paused';
  ui.showPause();
}

function resume() {
  if (mode !== 'paused') return;
  mode = 'playing';
  input.reset();
  ui.hide();
}

function selectTool(tool) {
  if (session?.moon.selectTool(tool)) updateHud();
}

let muted = false;
function toggleMute() {
  muted = !muted;
  audio.setMuted(muted);
  ui.setMuted(muted);
}

const ui = createUI($('ui'), {
  onPlay: () => showMenu('levels'),
  onLevel: (index) => startLevel(index),
  onSandbox: () => startLevel(-1),
  onTool: selectTool,
  onInvert: (value) => {
    input.invert = value;
  },
  onPause: pause,
  onResume: resume,
  onRestart: restart,
  onMenu: () => showMenu('title'),
  onLevels: () => showMenu('levels'),
  onNext: () => (levelIndex + 1 < LEVELS.length ? startLevel(levelIndex + 1) : showMenu('levels')),
  onMute: toggleMute,
});

input.onCommand((command) => {
  if (command === 'mute') return toggleMute();
  if (command === 'pause') return mode === 'paused' ? resume() : pause();
  if (command === 'restart') return ['playing', 'paused', 'won', 'lost'].includes(mode) ? restart() : undefined;
  if (mode !== 'playing') return undefined;
  if (command === 'next-tool') {
    session.moon.nextTool();
    return updateHud();
  }
  if (command.startsWith('tool:')) selectTool(command.slice(5));
  return undefined;
});

function updateHud() {
  const { world, moon, level, time } = session;
  ui.updateHUD({
    goals: world.goals(),
    tool: moon.tool,
    tools: moon.tools,
    moon,
    time,
    par: level.par,
    shards: world.shards(),
  });
}

// Geht eine Weile nichts voran, wird der Tipp der Welt eingeblendet.
const HINT_AFTER = 45; // Sekunden ohne Fortschritt
const stuck = { best: 0, seconds: 0 };
function nudge(seconds) {
  const total = session.world.goals().reduce((sum, goal) => sum + goal.progress, 0) + session.world.shards().found;
  if (total > stuck.best + 0.02) {
    stuck.best = total;
    stuck.seconds = 0;
    return;
  }
  stuck.seconds += seconds;
  if (stuck.seconds < HINT_AFTER || !session.level.hint || session.level === SANDBOX) return;
  stuck.seconds = -HINT_AFTER; // beim nächsten Mal länger warten
  ui.toast(`Tipp: ${session.level.hint}`, 9000);
}

function checkEnd(dt) {
  if (mode !== 'playing' || session.level === SANDBOX) return;
  const { world, level, time } = session;
  const reason = world.failReason();
  if (reason) {
    mode = 'lost';
    emit('lose', { x: CX, y: CY });
    updateHud();
    ui.showLose(reason);
    return;
  }
  endTimer = world.isWon() ? endTimer + dt : 0;
  if (endTimer < 1.2) return;
  const shards = world.shards();
  const stars = 1 + (time - 1.2 <= level.par ? 1 : 0) + (shards.found >= shards.total ? 1 : 0);
  mode = 'won';
  saveProgress(level.id, stars, time - 1.2);
  emit('win', { x: CX, y: CY });
  updateHud();
  ui.showWin({ level, time: time - 1.2, par: level.par, stars, shards, hasNext: levelIndex + 1 < LEVELS.length });
}

function forwardSplashes() {
  for (const s of session.sim.stats.splashes) {
    if (splashBudget < 1) return;
    splashBudget -= 1;
    emit('splash', s);
  }
}

function tick() {
  clock += DT;
  const attract = mode === 'title' || (mode === 'levels' && session.level === LEVELS[0]);
  let control;
  if (attract) {
    control = attractControl();
  } else if (mode === 'playing' || mode === 'won' || mode === 'lost') {
    const active = mode === 'playing';
    control = {
      // Solange noch kein Zeiger gesehen wurde, bleibt der Mond, wo er ist.
      tx: input.seen ? (input.px - camera.ox) / camera.scale : session.moon.x,
      ty: input.seen ? (input.py - camera.oy) / camera.scale : session.moon.y,
      primary: active && input.primary,
      secondary: active && input.secondary,
    };
  } else {
    return; // laden, intro und pause: eingefroren
  }
  session.step(control);
  splashBudget = Math.min(4, splashBudget + 20 * DT);
  forwardSplashes();
  fx.update(DT, { sim: session.sim, moon: session.moon });
  checkEnd(DT);
}

function render() {
  const { sim, moon, world } = session;
  scene.render({ camera, time: clock, framebuffer: background.framebuffer, moon });
  water.render({ sim, camera, time: clock, background: background.texture, moon });
  ctx.setTransform(camera.dpr, 0, 0, camera.dpr, 0, 0);
  ctx.clearRect(0, 0, camera.width, camera.height);
  world.draw(ctx, camera, clock);
  fx.draw(ctx, camera, clock);
  fx.drawMoon(ctx, camera, moon, clock);
}

let last = 0;
let accumulator = 0;
let fps = 60;

// Ruckelt es über längere Zeit, wird gröber gerechnet. Bringt das nichts (der Prozessor bremst oder
// der Browser drosselt die Bildrate), wird der Schritt zurückgenommen und erst viel später neu geprüft.
const perf = { time: 0, frames: 0, before: 0, wait: 2, backoff: 30 };
function adaptQuality(seconds) {
  if (document.hidden || (mode !== 'playing' && mode !== 'title') || !(seconds < 0.5)) return;
  if (perf.wait > 0) {
    perf.wait -= seconds;
    return;
  }
  perf.time += seconds;
  perf.frames += 1;
  if (perf.time < 2.5) return;
  const rate = perf.frames / perf.time;
  perf.time = perf.frames = 0;
  if (perf.before && rate < perf.before * 1.08) {
    quality -= 1;
    resizePending = true;
    perf.before = 0;
    perf.wait = perf.backoff;
    perf.backoff *= 2;
    return;
  }
  perf.before = 0;
  if (rate < SLOW_FPS && quality < QUALITY.length - 1) {
    quality += 1;
    resizePending = true;
    perf.before = rate;
    perf.wait = 0.5;
  }
}

function frame(now) {
  requestAnimationFrame(frame); // zuerst: ein einzelner Fehler darf das Spiel nicht einfrieren
  const raw = (now - last) / 1000;
  const elapsed = Math.min(0.1, raw || DT);
  last = now;
  fps += (1 / Math.max(elapsed, 1e-3) - fps) * 0.05;
  if (resizePending) {
    resizePending = false;
    resize();
  }
  if (!session) return;
  accumulator = Math.min(accumulator + elapsed, DT * 2);
  while (accumulator >= DT * 0.95) {
    tick();
    accumulator -= DT;
  }
  if (!contextLost) render();
  hudTimer += elapsed;
  if (hudTimer > 0.1 && mode === 'playing') {
    nudge(hudTimer);
    hudTimer = 0;
    updateHud();
  }
  const { sim, moon } = session;
  audio.update(
    {
      energy: sim.stats.energy,
      fast: sim.stats.fast,
      tool: moon.tool,
      action: mode === 'playing' ? moon.action : 0,
      power: moon.power,
      playing: mode === 'playing',
    },
    elapsed,
  );
  adaptQuality(raw);
}

// Verliert der Browser den Grafikkontext (Treiber, Speicher, Handy im Hintergrund), wird alles neu aufgebaut.
let contextLost = false;
let veil = null;
glCanvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  contextLost = true;
  pause();
  if (veil) return;
  veil = document.createElement('p');
  veil.className = 'fatal fatal--veil';
  veil.setAttribute('role', 'alert');
  veil.textContent = 'Die Grafik wurde unterbrochen. Geht es nicht gleich weiter, lade bitte die Seite neu.';
  document.body.append(veil);
});
glCanvas.addEventListener('webglcontextrestored', () => {
  try {
    createGraphics();
    resize();
    if (session) showWorld();
    contextLost = false;
    veil?.remove();
    veil = null;
  } catch (error) {
    console.error(error); // der Hinweis zum Neuladen bleibt stehen
  }
});

window.addEventListener('resize', () => {
  resizePending = true; // höchstens einmal je Bild neu anlegen
});
window.addEventListener('pointerdown', () => audio.unlock(), { capture: true });
window.addEventListener('keydown', () => audio.unlock(), { capture: true });
// iOS ignoriert „user-scalable=no“: kein versehentlicher Seitenzoom mit zwei Fingern
document.addEventListener('gesturestart', (event) => event.preventDefault());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

resize();
showMenu('title');
requestAnimationFrame(frame);

// Für Tests und Fehlersuche (startLevel baut hier sofort, ohne Ladehinweis)
window.__mondflut = {
  get session() {
    return session;
  },
  get mode() {
    return mode;
  },
  get fps() {
    return fps;
  },
  get quality() {
    return QUALITY[quality];
  },
  startLevel: (index) => startLevel(index, true),
  camera,
};
