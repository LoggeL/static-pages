// Spiel-Attrappe für UI und Eingabe: gemalter Planet im Kameramaßstab und Handler wie in main.js.
import { PLANET_R, MOON_MAX_R } from '../src/config.js';

const bust = new URL(import.meta.url).search;
const { createUI } = await import(`../src/ui/ui.js${bust}`);
const { createInput } = await import(`../src/ui/input.js${bust}`);
const params = new URLSearchParams(location.search);

const mock = (id, name, tagline, tools, par, theme) => ({
  id, name, tagline, tools, par, theme,
  intro: ['Ein kleiner Planet dreht sich schläfrig im All. Sein Meer wartet auf dich.', 'Zieh das Wasser zu den Gärten, bis alles blüht.'],
  hint: 'Halte den Mond dicht über das Meer und zieh langsam – dann reißt die Wasserkugel nicht.',
});

let LEVELS;
let SANDBOX;
try {
  ({ LEVELS, SANDBOX } = await import(`../src/game/levels.js${bust}`));
} catch {
  LEVELS = [
    mock('flut', 'Erste Flut', 'Das Meer hört auf dich', ['tide'], 90, {}),
    mock('rad', 'Das Leuchtfeuer', 'Strömung wird Licht', ['tide'], 120, { soil: '#4f6b63', soilDeep: '#17302f', rim: '#a8e08a' }),
    mock('brand', 'Funkenflug', 'Trag den Regen heim', ['tide', 'cloud'], 150, { soil: '#7a4a45', soilDeep: '#2c1620', rim: '#e0a060' }),
    mock('arche', 'Die kleine Arche', 'Über den Pass', ['tide', 'cloud'], 150, { soil: '#8a6f4a', soilDeep: '#33261c', rim: '#d8d070' }),
    mock('frost', 'Frostdamm', 'Was gefriert, das hält', ['tide', 'cloud', 'frost'], 180, { soil: '#58708f', soilDeep: '#1c2844', rim: '#e8f6ff', waterShallow: '#8ce8ff' }),
    mock('wal', 'Der Wal will heim', 'Groß, schwer und voller Heimweh', ['tide', 'cloud', 'frost'], 210, { soil: '#4a5578', soilDeep: '#171c36', rim: '#7fd0c0' }),
    mock('lava', 'Glutgrund', 'Löschen, bevor es trinkt', ['tide', 'cloud', 'frost'], 240, { soil: '#4b3340', soilDeep: '#1a0e18', rim: '#c06a50' }),
    mock('wurm', 'Der Sonnenwurm', 'Er hat Durst auf dein Meer', ['tide', 'cloud', 'frost'], 300, { soil: '#6a3d6e', soilDeep: '#251330', rim: '#ffb060' }),
  ];
}
SANDBOX ??= { id: 'sandbox', name: 'Schöpfung', tagline: 'Freies Spiel', tools: ['tide', 'cloud', 'frost'], intro: [], theme: {} };

const gl = document.getElementById('gl');
const fx = document.getElementById('fx');
const progress = { [LEVELS[0].id]: { stars: 3, best: 62 }, [LEVELS[1].id]: { stars: 2, best: 131 } };
const game = { level: LEVELS[0], tool: 'tide', paused: false, playing: false, muted: false, time: 74, shards: 1 };
const log = [];

const ui = createUI(document.getElementById('ui'), {
  onPlay: () => { log.push('play'); ui.showLevels(LEVELS, progress); },
  onLevel: (i) => { log.push(`level:${i}`); intro(LEVELS[i]); },
  onSandbox: () => { log.push('sandbox'); ui.hide(); start(SANDBOX); },
  onTool: (tool) => { log.push(`tool:${tool}`); game.tool = tool; },
  onInvert: (on) => { log.push(`invert:${on}`); input.invert = on; },
  onPause: () => { log.push('pause'); game.paused = true; ui.showPause(); },
  onResume: () => { log.push('resume'); game.paused = false; },
  onRestart: () => { log.push('restart'); start(game.level); },
  onMenu: () => { log.push('menu'); game.playing = false; ui.showTitle(); },
  onLevels: () => { log.push('levels'); game.playing = false; ui.showLevels(LEVELS, progress); },
  onNext: () => { log.push('next'); intro(LEVELS[(LEVELS.indexOf(game.level) + 1) % LEVELS.length]); },
  onMute: () => { log.push('mute'); game.muted = !game.muted; ui.setMuted(game.muted); },
});

const input = createInput(fx);
input.onCommand((cmd) => {
  log.push(`cmd:${cmd}`);
  if (cmd === 'mute') { game.muted = !game.muted; ui.setMuted(game.muted); return; }
  if (!game.playing) return;
  const tools = game.level.tools;
  if (cmd === 'pause') {
    game.paused = !game.paused;
    if (game.paused) ui.showPause(); else ui.hide();
  } else if (cmd === 'restart') start(game.level);
  else if (cmd === 'next-tool') game.tool = tools[(tools.indexOf(game.tool) + 1) % tools.length];
  else if (tools.includes(cmd.slice(5))) game.tool = cmd.slice(5);
});

function intro(level) {
  game.level = level;
  game.playing = false;
  ui.showIntro(level, () => start(level));
}

function start(level) {
  Object.assign(game, { level, tool: level.tools[0], paused: false, playing: true });
  ui.showHUD(level);
  tick();
}

function tick() {
  if (!game.playing) return;
  if (!game.paused) game.time += 0.1;
  const free = !game.level.par;
  ui.updateHUD({
    goals: free ? [] : [
      { key: 'g1', label: 'Garten wässern', done: true, progress: 1, detail: 'blüht' },
      { key: 'g2', label: 'Brennendes Haus löschen', done: false, progress: 0.62, detail: '62 %' },
      { key: 'g3', label: 'Zisterne füllen', done: false, progress: 0.3, detail: '210 / 700' },
    ],
    tool: game.tool,
    tools: game.level.tools,
    moon: {
      tool: game.tool, action: input.primary ? 1 : input.secondary ? -1 : 0,
      cloud: 868, cloudMax: 1400, frost: 0.74,
    },
    time: game.time,
    par: game.level.par,
    shards: { found: game.shards, total: free ? 0 : 3 },
  });
}
setInterval(tick, 100);

// ---------- gemalte Szene ----------

function draw() {
  const w = innerWidth;
  const height = innerHeight;
  for (const c of [gl, fx]) {
    if (c.width !== w || c.height !== height) { c.width = w; c.height = height; }
  }
  const scale = Math.min(w / 128, height / 146); // wie resize() in main.js
  const cx = w / 2;
  const cy = height / 2;
  const g = gl.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#070b1f');
  sky.addColorStop(1, '#1a1448');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, height);
  g.fillStyle = '#cfe0ff';
  for (let i = 0; i < 110; i++) {
    g.globalAlpha = 0.25 + (i % 5) * 0.14;
    g.fillRect((i * 193.7) % w, (i * 119.3 + i * i * 7.1) % height, 1.6, 1.6);
  }
  g.globalAlpha = 1;
  const disc = (r, fill) => { g.beginPath(); g.arc(cx, cy, r * scale, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); };
  disc(PLANET_R + 14, 'rgba(88,230,217,0.07)');
  disc(PLANET_R + 5, '#1d6fb0');
  g.beginPath();
  for (let i = 0; i <= 200; i++) {
    const a = (i / 200) * Math.PI * 2;
    const r = (PLANET_R + Math.sin(a * 3) * 7 + Math.sin(a * 7 + 1) * 3) * scale;
    g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.fillStyle = '#6b4a5c';
  g.fill();
  g.lineWidth = 2.2 * scale;
  g.strokeStyle = '#7fd08a';
  g.stroke();
  disc(24, '#241a33');
  if (params.get('guides') !== '0') {
    g.setLineDash([4, 8]);
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(255,255,255,0.28)';
    g.beginPath();
    g.arc(cx, cy, MOON_MAX_R * scale, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
  }
  const f = fx.getContext('2d');
  f.clearRect(0, 0, w, height);
  if (input.seen && game.playing) {
    f.beginPath();
    f.arc(input.px, input.py, 4 * scale, 0, Math.PI * 2);
    f.fillStyle = input.primary ? '#ffd37a' : input.secondary ? '#ff9c86' : '#f6ecc9';
    f.fill();
  }
  requestAnimationFrame(draw);
}
draw();

// ---------- Zustände ----------

const level = LEVELS[Number(params.get('level') ?? 2)] ?? LEVELS[0];
const states = {
  title: () => { game.playing = false; ui.showTitle(); },
  levels: () => { game.playing = false; ui.showLevels(LEVELS, progress); },
  intro: () => { ui.showLevels(LEVELS, progress); intro(level); },
  hud: () => { ui.hide(); start(level); },
  sandbox: () => { ui.hide(); start(SANDBOX); },
  pause: () => { states.hud(); game.paused = true; ui.showPause(); },
  win: () => { states.hud(); ui.showWin({ level, time: 83, par: level.par, stars: 2, shards: { found: 2, total: 3 }, hasNext: params.get('last') !== '1' }); },
  lose: () => { states.hud(); ui.showLose('Alle Häuser sind niedergebrannt, bevor der Regen kam.'); },
  toast: () => { states.hud(); setInterval(() => ui.toast('Der Garten blüht!'), 2000); ui.toast('Der Garten blüht!'); },
};

window.mf = { ui, input, game, log, go: (name) => states[name](), LEVELS };
if (params.get('touch') === '1') document.getElementById('ui').classList.add('mf-touch');
// Standbild für Screenshots: entspricht dem Zustand bei reduzierter Bewegung.
if (params.get('still') === '1') {
  const style = document.createElement('style');
  style.textContent = '#ui *, #ui *::before, #ui *::after { animation: none !important; transition: none !important; }';
  document.head.append(style);
}

if (params.get('state') === 'test') {
  const { run } = await import(`./ui.selftest.js${bust}`);
  await run({ ui, input, log, states, LEVELS, progress, game });
} else {
  states[params.get('state') ?? 'title']?.();
}
