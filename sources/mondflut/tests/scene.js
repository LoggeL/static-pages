// Prüfstand für Szene und Effekte – bewusst ohne Ton (kein audio.js, kein AudioContext).
// Adresse: /tests/scene.html?level=wiese|eis|glut|duene&tool=tide|frost|cloud&action=1|0|-1&pause=1&water=1&ui=0
// Echte Level samt Wasser und Wesen: ?lvl=0…7 (oder frei), ohne Ton.
import { CX, CY, DEFAULT_THEME, MAX_DPR, CLOUD_MAX, MOON_RADIUS } from '../src/config.js';
import { Terrain, MAT, polar } from '../src/sim/terrain.js';
import { createSceneRenderer } from '../src/render/scene.js';
import { createFx } from '../src/render/fx.js';

const query = new URLSearchParams(location.search);

const THEMES = {
  wiese: {},
  eis: {
    sky: ['#050d20', '#123055'], nebula: '#1f5a7a', soil: '#58708f', soilDeep: '#161e3a', rim: '#8fe0c8', rock: '#8e9ac0', accent: '#a8e8ff',
  },
  glut: {
    sky: ['#12061a', '#3a1238'], nebula: '#7a2450', soil: '#7d4448', soilDeep: '#25101f', rim: '#e0b45a', rock: '#8a6678', accent: '#ff9a52',
  },
  duene: {
    sky: ['#0a0b24', '#2c1d52'], nebula: '#5b3680', soil: '#a8714f', soilDeep: '#3a2036', rim: '#b8d472', rock: '#97809a', accent: '#ffd98a',
  },
};

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const bump = (a, at, width) => Math.exp(-((wrap(a - at) / width) ** 2));

function buildTerrain() {
  const terrain = new Terrain();
  terrain.setPlanet(
    (a) =>
      46 +
      15 * bump(a, -2.45, 0.2) +
      9 * bump(a, -2.15, 0.12) +
      10 * bump(a, 0.45, 0.22) -
      8 * bump(a, -1.45, 0.36) -
      7 * bump(a, 1.7, 0.45) +
      0.9 * Math.sin(a * 7) +
      0.5 * Math.sin(a * 17 + 1),
    (a, depth) => {
      if (bump(a, -2.35, 0.32) > 0.4) return depth < 6 ? MAT.SNOW : MAT.ROCK;
      if (bump(a, 0.45, 0.27) > 0.45) return MAT.ROCK;
      if (bump(a, -1.45, 0.38) > 0.45 || bump(a, 1.7, 0.4) > 0.5) return depth < 4.5 ? MAT.SAND : MAT.SOIL;
      if (bump(a, 2.8, 0.28) > 0.5) return depth < 11 ? MAT.BASALT : MAT.SOIL;
      return MAT.SOIL;
    },
  );
  // Messingbecken, Felsinsel und eine Höhle
  const at = (a, r) => polar(a, r);
  const l = at(-0.55, 56);
  const r = at(-0.3, 56);
  const lf = at(-0.55, 46);
  const rf = at(-0.3, 46);
  terrain.addCapsule(lf.x, lf.y, l.x, l.y, 1.3, MAT.BRASS);
  terrain.addCapsule(rf.x, rf.y, r.x, r.y, 1.3, MAT.BRASS);
  terrain.addCapsule(lf.x, lf.y, rf.x, rf.y, 1.5, MAT.BRASS);
  const isle = at(-0.95, 66);
  terrain.addCapsule(isle.x - 4, isle.y - 1, isle.x + 4, isle.y + 1, 2.4, MAT.ROCK);
  const cave = at(0.95, 33);
  terrain.carveCircle(cave.x, cave.y, 4.2);
  terrain.carveCapsule(cave.x, cave.y, cave.x + 5, cave.y + 3, 2.4);
  return terrain;
}

const glCanvas = document.getElementById('gl');
const fxCanvas = document.getElementById('fx');
const gl = glCanvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
const ctx = fxCanvas.getContext('2d');
const scene = createSceneRenderer(gl);
const fx = createFx();
const background = { texture: gl.createTexture(), framebuffer: gl.createFramebuffer() };
const camera = { scale: 1, ox: 0, oy: 0, width: 1, height: 1, dpr: 1 };
let session = null;
if (query.has('lvl')) {
  const [{ createSession }, { LEVELS, SANDBOX }] = await Promise.all([import('../src/game/session.js'), import('../src/game/levels.js')]);
  const level = query.get('lvl') === 'frei' ? SANDBOX : LEVELS[Number(query.get('lvl'))];
  session = createSession(level, { emit: (name, data) => fx.event(name, data) });
}
const terrain = session ? session.terrain : buildTerrain();
const sim = session ? session.sim : { terrain, stats: { splashes: [] }, countInCircle: () => 0, sample: () => ({ density: 0, vx: 0, vy: 0 }) };
let realSim = null;
let water = null;

const num = (key, fallback) => (query.has(key) ? Number(query.get(key)) : fallback);
const moon = {
  x: CX + Math.cos(num('a', -1.45)) * num('r', 58),
  y: CY + Math.sin(num('a', -1.45)) * num('r', 58),
  vx: 0,
  vy: 0,
  tool: query.get('tool') || 'tide',
  action: num('action', 0),
  power: query.has('action') && num('action', 0) ? 1 : 0,
  radius: MOON_RADIUS,
  cloud: num('cloud', 600),
  cloudMax: CLOUD_MAX,
  frost: num('frost', 0.7),
};
let goal = { x: moon.x, y: moon.y };

let levelName = query.get('level') || 'wiese';
let theme = { ...DEFAULT_THEME, ...(session ? session.level.theme : THEMES[levelName]) };
let clock = num('t', 3);
let paused = query.get('pause') === '1';

function resize() {
  const width = Math.max(1, window.innerWidth);
  const height = Math.max(1, window.innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  const pxW = Math.round(width * dpr);
  const pxH = Math.round(height * dpr);
  const scale = Math.min(width / 128, height / 146);
  Object.assign(camera, { width, height, dpr, scale, ox: width / 2 - CX * scale, oy: height / 2 - CY * scale });
  // Lupe zum Prüfen der Details: ?zoom=3&fx=130&fy=70
  const zoom = num('zoom', 1);
  if (zoom !== 1) Object.assign(camera, { scale: scale * zoom, ox: width / 2 - num('fx', CX) * scale * zoom, oy: height / 2 - num('fy', CY) * scale * zoom });
  for (const canvas of [glCanvas, fxCanvas]) {
    canvas.width = pxW;
    canvas.height = pxH;
  }
  gl.bindTexture(gl.TEXTURE_2D, background.texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, pxW, pxH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, background.framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, background.texture, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  scene.resize(pxW, pxH);
  water?.resize(pxW, pxH);
}

function render() {
  scene.render({ camera, time: clock, framebuffer: background.framebuffer, moon });
  if (water) {
    water.render({ sim: realSim, camera, time: clock, background: background.texture, moon: session ? session.moon : moon });
  } else {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, background.framebuffer);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    const w = glCanvas.width;
    const h = glCanvas.height;
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  ctx.setTransform(camera.dpr, 0, 0, camera.dpr, 0, 0);
  ctx.clearRect(0, 0, camera.width, camera.height);
  session?.world.draw(ctx, camera, clock);
  fx.draw(ctx, camera, clock);
  fx.drawMoon(ctx, camera, session ? session.moon : moon, clock);
}

function tick(dt) {
  clock += dt;
  if (session) {
    session.step({ tx: goal.x, ty: goal.y, primary: moon.action > 0, secondary: moon.action < 0 });
    Object.assign(moon, { x: session.moon.x, y: session.moon.y, tool: session.moon.tool, power: session.moon.power });
    fx.update(1 / 60, { sim: session.sim, moon: session.moon });
    return;
  }
  // Mond folgt dem Ziel wie im Spiel (kritisch gedämpfte Feder)
  moon.vx += ((goal.x - moon.x) * 121 - moon.vx * 22) * dt;
  moon.vy += ((goal.y - moon.y) * 121 - moon.vy * 22) * dt;
  moon.x += moon.vx * dt;
  moon.y += moon.vy * dt;
  moon.power = moon.action ? Math.min(1, moon.power + dt / 0.18) : 0;
  if (realSim) {
    realSim.setMoon({ ...moon, force: moon.tool === 'tide' ? moon.action * moon.power : 0 });
    realSim.step(dt);
  }
  fx.update(dt, { sim: realSim || sim, moon });
}

// Zeit gezielt vorspulen (für Screenshots auch bei verstecktem Fenster)
function advance(seconds) {
  const steps = Math.max(1, Math.round(seconds * 60));
  for (let i = 0; i < steps; i++) tick(1 / 60);
  render();
}

function setLevel(name) {
  levelName = name;
  theme = { ...DEFAULT_THEME, ...THEMES[name] };
  scene.setLevel(terrain, theme);
  water?.setTheme(theme);
  render();
}

function emit(name, at) {
  const p = at || polar(-1.45, terrain.surfaceR(-1.45) + 5);
  fx.event(name, { ...p, speed: 40, label: 'Garten blüht' });
}

// Messung: CPU-Aufrufzeit und Zeit bis die GPU fertig ist
function bench(frames = 60, rebake = false) {
  const pixel = new Uint8Array(4);
  // aus dem Szenenpuffer lesen, damit wirklich auf die GPU gewartet wird
  const finish = () => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, background.framebuffer);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };
  render();
  finish();
  const base = camera.ox;
  let scenePart = 0;
  let fxPart = 0;
  for (let i = 0; i < frames; i++) {
    clock += 1 / 60;
    if (rebake) camera.ox = base + (i % 2) * 0.001;
    const a = performance.now();
    scene.render({ camera, time: clock, framebuffer: background.framebuffer, moon });
    finish();
    const b = performance.now();
    ctx.clearRect(0, 0, camera.width, camera.height);
    fx.update(1 / 60, { sim, moon });
    fx.draw(ctx, camera, clock);
    fx.drawMoon(ctx, camera, moon, clock);
    fxPart += performance.now() - b;
    scenePart += b - a;
  }
  camera.ox = base;
  render();
  return { frames, sceneMs: +(scenePart / frames).toFixed(2), fxCpuMs: +(fxPart / frames).toFixed(2), size: `${glCanvas.width}x${glCanvas.height}`, glError: gl.getError() };
}

window.addEventListener('resize', () => {
  resize();
  render();
});
resize();
scene.setLevel(terrain, theme);

if (session) {
  const { createWaterRenderer } = await import('../src/render/water.js');
  session.moon.selectTool(moon.tool);
  realSim = session.sim;
  water = createWaterRenderer(gl);
  water.resize(glCanvas.width, glCanvas.height);
  water.setTheme(theme);
  water.setTerrain(terrain);
} else if (query.get('water') === '1') {
  try {
    const [{ FluidSim }, { createWaterRenderer }] = await Promise.all([import('../src/sim/fluid.js'), import('../src/render/water.js')]);
    realSim = new FluidSim(terrain);
    realSim.fill((x, y) => {
      const a = Math.atan2(y - CY, x - CX);
      return Math.hypot(x - CX, y - CY) < 45.5 && (bump(a, -1.45, 0.6) > 0.3 || bump(a, 1.7, 0.7) > 0.3);
    });
    for (let i = 0; i < 90; i++) realSim.step(1 / 60);
    water = createWaterRenderer(gl);
    water.resize(glCanvas.width, glCanvas.height);
    water.setTheme(theme);
    water.setTerrain(terrain);
  } catch (error) {
    console.warn('Wasser noch nicht verfügbar:', error);
  }
}

fxCanvas.addEventListener('pointermove', (e) => {
  goal = { x: (e.clientX - camera.ox) / camera.scale, y: (e.clientY - camera.oy) / camera.scale };
});
fxCanvas.addEventListener('pointerdown', (e) => {
  moon.action = e.button === 2 ? -1 : 1;
});
window.addEventListener('pointerup', () => {
  moon.action = num('action', 0);
});
fxCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => {
  const tool = { 1: 'tide', 2: 'cloud', 3: 'frost' }[e.key];
  if (tool) moon.tool = tool;
});

const bar = document.getElementById('bar');
const EVENTS = ['splash', 'douse', 'ignite', 'extinguished', 'bloom', 'shard', 'power', 'light', 'arrive', 'steam', 'rock', 'burst', 'meteor', 'hit', 'defeated', 'drown', 'freeze', 'melt', 'goal', 'win', 'lose'];
const button = (label, onClick) => {
  const b = document.createElement('button');
  b.textContent = label;
  b.addEventListener('click', onClick);
  bar.append(b);
};
for (const name of Object.keys(THEMES)) button(`Thema ${name}`, () => setLevel(name));
for (const name of EVENTS) button(name, () => emit(name));
button('reset', () => fx.reset());
if (query.get('ui') === '0') bar.hidden = true;

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!paused) {
    tick(dt);
    render();
  }
  requestAnimationFrame(loop);
}
tick(1 / 60);
render();
requestAnimationFrame(loop);

// Kontaktbogen: alle Mondstimmungen bzw. alle Ereignisse nebeneinander (?sheet=mond|effekte&at=0.35)
function sheet(kind, at = 0.35) {
  paused = true;
  bar.hidden = true;
  const { width: W, height: H, dpr } = camera;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#12163a';
  ctx.fillRect(0, 0, W, H);
  const moods = [
    ['döst', {}, 5], ['wach', {}, 0.5], ['zieht', { action: 1, power: 1 }, 0.9], ['stößt', { action: -1, power: 1 }, 0.9], ['Frost', { tool: 'frost' }, 1],
    ['friert', { tool: 'frost', action: 1, power: 1 }, 0.9], ['taut', { tool: 'frost', action: -1, power: 1 }, 0.9], ['Frost leer', { tool: 'frost', action: 1, power: 1, frost: 0 }, 1],
    ['Wolke', { tool: 'cloud', cloud: 350 }, 1], ['saugt', { tool: 'cloud', action: 1, power: 1, cloud: 600 }, 1], ['regnet', { tool: 'cloud', action: -1, power: 1, cloud: 900 }, 1],
    ['voll', { tool: 'cloud', cloud: 1350 }, 1], ['Jubel', {}, 0.8, 'goal'], ['traurig', {}, 0.8, 'drown'], ['Flug', { vx: 60, vy: -20 }, 0.6],
  ];
  const events = ['splash', 'douse', 'ignite', 'extinguished', 'bloom', 'shard', 'power', 'light', 'arrive', 'steam', 'rock', 'burst', 'meteor', 'hit', 'defeated', 'drown', 'freeze', 'melt', 'goal', 'win'];
  const list = kind === 'mond' ? moods : events;
  const rows = kind === 'mond' ? 3 : 4;
  list.forEach((entry, i) => {
    const cw = W / 5;
    const ch = H / rows;
    const left = cw * (i % 5);
    const top = ch * Math.floor(i / 5);
    const part = createFx();
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, cw - 1, ch - 1);
    ctx.clip();
    let name;
    if (kind === 'mond') {
      const [label, over, seconds, event] = entry;
      name = label;
      const m = { x: 100, y: 40, vx: 0, vy: 0, tool: 'tide', action: 0, power: 0, radius: 11, cloud: 0, cloudMax: 1400, frost: 0.7, ...over };
      const cam = { scale: 9, ox: left + cw / 2 - m.x * 9, oy: top + ch / 2 - m.y * 9, width: W, height: H, dpr };
      part.update(1 / 60, { moon: m });
      if (event) part.event(event, { x: 100, y: 60, label: 'Ziel' });
      for (let k = 0; k < seconds * 60; k++) part.update(1 / 60, { moon: m });
      part.draw(ctx, cam, seconds);
      part.drawMoon(ctx, cam, m, seconds + 0.3);
    } else {
      name = entry;
      const sc = W / 5 / 36;
      const cam = { scale: sc, ox: left + cw / 2 - 100 * sc, oy: top + ch * 0.62 - 40 * sc, width: W, height: H, dpr };
      const m = { x: 100, y: 40, vx: 0, vy: 0, tool: 'tide', action: 0, power: 0, radius: 20, cloud: 0, cloudMax: 1400, frost: 1 };
      part.update(1 / 60, { moon: m });
      if (entry !== 'win') part.event(entry, { x: 100, y: 40, speed: 40, label: 'Garten blüht' });
      else part.event('win', { x: 100, y: 100 });
      for (let k = 0; k < at * 60; k++) part.update(1 / 60, {});
      part.draw(ctx, entry === 'win' ? { ...cam, scale: sc / 5, ox: left + cw / 2 - (100 * sc) / 5, oy: top + ch / 2 - (100 * sc) / 5 } : cam, at);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '13px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(name, left + cw / 2, top + 16);
    ctx.restore();
  });
}
if (query.has('sheet')) sheet(query.get('sheet'), num('at', 0.35));

window.sceneTest = {
  sheet,
  session,
  moon,
  fx,
  scene,
  terrain,
  camera,
  gl,
  advance,
  setLevel,
  emit,
  bench,
  render,
  hasWater: () => !!water,
  moveTo(a, r, snap = true) {
    goal = polar(a, r);
    if (snap) Object.assign(moon, { ...goal, vx: 0, vy: 0 });
  },
  pause(value = true) {
    paused = value;
  },
};
