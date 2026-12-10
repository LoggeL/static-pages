// Effekte je Ereignis und die Spielfigur: der Mond mit Gesicht, Zubehör, Aura und Wirkradius.
import { CX, CY, GRAVITY } from '../config.js';
import { measureBall } from './ball.js';

const TAU = Math.PI * 2;
const MAX_PARTICLES = 750;

// Wirkradien als Anteil von moon.radius (entspricht game/moon.js)
const REACH = { tide: 1, absorb: 0.6, freeze: 0.42, melt: 0.55 };
const RAIN_HALF_WIDTH = 5.5; // Zellen

const COLORS = {
  water: '#58e6d9',
  foam: '#eafffb',
  steam: '#dfe9ff',
  smoke: '#3a3350',
  ember: '#ff9a3c',
  gold: '#ffd37a',
  cream: '#fff3cf',
  pull: '#8ff7ec',
  push: '#ffb38a',
  frost: '#bfe9ff',
  warm: '#ffc27d',
  cloud: '#cdc4ff',
  leaf: '#9ff0a6',
  pink: '#ff9fc0',
  violet: '#b79bff',
};

// So oft darf ein Ereignis höchstens sichtbar werden (Sekunden Abstand)
const COOLDOWN = {
  splash: 0.04,
  douse: 0.09,
  steam: 0.09,
  freeze: 0.18,
  melt: 0.2,
  rain: 0.15,
  absorb: 0.22,
  drown: 0.8,
  rock: 0.08,
  power: 0.6,
};

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a = 1, b = 0) => b + Math.random() * (a - b);
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

/* ------------------------------------------------------------------ Sprites ------------------------------------------------------------------ */

const spriteCache = new Map();

function makeCanvas(size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function hexA(hex, alpha) {
  const v = parseInt(hex.slice(1), 16);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${alpha})`;
}

// weicher Lichtfleck
function glowSprite(color) {
  const key = `g${color}`;
  let sprite = spriteCache.get(key);
  if (!sprite) {
    sprite = makeCanvas(64);
    const g = sprite.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, hexA(color, 1));
    grad.addColorStop(0.25, hexA(color, 0.55));
    grad.addColorStop(0.6, hexA(color, 0.14));
    grad.addColorStop(1, hexA(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    spriteCache.set(key, sprite);
  }
  return sprite;
}

// bauschiger Klecks für Dampf und Rauch
function puffSprite(color) {
  const key = `p${color}`;
  let sprite = spriteCache.get(key);
  if (!sprite) {
    sprite = makeCanvas(96);
    const g = sprite.getContext('2d');
    const blobs = [
      [48, 52, 30],
      [32, 50, 20],
      [64, 50, 21],
      [43, 35, 21],
      [60, 38, 17],
      [52, 63, 18],
    ];
    for (const [x, y, r] of blobs) {
      const grad = g.createRadialGradient(x - r * 0.2, y - r * 0.3, r * 0.2, x, y, r);
      grad.addColorStop(0, hexA(color, 0.75));
      grad.addColorStop(0.65, hexA(color, 0.45));
      grad.addColorStop(1, hexA(color, 0));
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
    spriteCache.set(key, sprite);
  }
  return sprite;
}

function drawGlow(ctx, color, x, y, r, alpha) {
  if (alpha <= 0.004 || r <= 0) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}

function starPath(ctx, x, y, r, points, inner, rot) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = rot + (i * Math.PI) / points;
    const d = i % 2 ? r * inner : r;
    if (i) ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    else ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
}

// vierzackiger Funkelstern mit eingezogenen Flanken
function sparkle(ctx, x, y, r, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = rot + (i * Math.PI) / 2;
    const b = a + Math.PI / 4;
    const c = a + Math.PI / 2;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    ctx.quadraticCurveTo(x + Math.cos(b) * r * 0.16, y + Math.sin(b) * r * 0.16, x + Math.cos(c) * r, y + Math.sin(c) * r);
  }
  ctx.fill();
}

function flake(ctx, x, y, r, rot) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = rot + (i * Math.PI) / 3;
    const c = Math.cos(a);
    const s = Math.sin(a);
    ctx.moveTo(x, y);
    ctx.lineTo(x + c * r, y + s * r);
    const bx = x + c * r * 0.58;
    const by = y + s * r * 0.58;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a + 0.8) * r * 0.34, by + Math.sin(a + 0.8) * r * 0.34);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a - 0.8) * r * 0.34, by + Math.sin(a - 0.8) * r * 0.34);
  }
  ctx.stroke();
}

function heart(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.85);
  ctx.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.75, y - r * 1.15, x, y - r * 0.35);
  ctx.bezierCurveTo(x + r * 0.75, y - r * 1.15, x + r * 1.5, y - r * 0.1, x, y + r * 0.85);
  ctx.fill();
}

function pill(ctx, x, y, w, h) {
  const r = h / 2;
  ctx.beginPath();
  ctx.moveTo(x - w / 2 + r, y - r);
  ctx.lineTo(x + w / 2 - r, y - r);
  ctx.arc(x + w / 2 - r, y, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(x - w / 2 + r, y + r);
  ctx.arc(x - w / 2 + r, y, r, Math.PI / 2, Math.PI * 1.5);
  ctx.closePath();
}

/* ------------------------------------------------------------------ Mondkörper ------------------------------------------------------------------ */

// Der Körper ändert sich selten und wird als Bild vorbereitet (warm und frostig).
function paintBody(R, dpr, frosty) {
  const pad = 4;
  const size = Math.ceil((R + pad) * 2 * dpr);
  const canvas = makeCanvas(size);
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, size / 2, size / 2);

  const grad = g.createRadialGradient(-R * 0.35, -R * 0.42, R * 0.08, 0, 0, R * 1.08);
  if (frosty) {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.45, '#e2f4ff');
    grad.addColorStop(0.82, '#b4d6f6');
    grad.addColorStop(1, '#8cb2e6');
  } else {
    grad.addColorStop(0, '#fffdf2');
    grad.addColorStop(0.45, '#fff0c8');
    grad.addColorStop(0.82, '#f6d79c');
    grad.addColorStop(1, '#dfae86');
  }
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, R, 0, TAU);
  g.fill();
  g.save();
  g.clip();
  // Krater: Mulde mit heller Unterkante
  const craters = [
    [0.52, -0.55, 0.19],
    [-0.66, -0.3, 0.12],
    [0.7, 0.32, 0.12],
    [-0.38, 0.68, 0.16],
    [0.2, 0.78, 0.08],
    [-0.12, -0.76, 0.09],
  ];
  for (const [cx, cy, cr] of craters) {
    g.fillStyle = frosty ? 'rgba(92,134,196,0.2)' : 'rgba(196,140,88,0.2)';
    g.beginPath();
    g.arc(cx * R, cy * R, cr * R, 0, TAU);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = Math.max(1, R * 0.035);
    g.beginPath();
    g.arc(cx * R, cy * R, cr * R * 0.92, 0.15, Math.PI - 0.45);
    g.stroke();
  }
  // kühles Gegenlicht unten rechts
  const back = g.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.8, -R * 0.2, -R * 0.25, R * 1.35);
  back.addColorStop(0, 'rgba(110,90,170,0)');
  back.addColorStop(1, 'rgba(110,90,170,0.42)');
  g.fillStyle = back;
  g.fillRect(-R, -R, R * 2, R * 2);
  g.restore();

  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = Math.max(1, R * 0.06);
  g.beginPath();
  g.arc(0, 0, R * 0.94, Math.PI * 0.98, Math.PI * 1.62);
  g.stroke();
  g.strokeStyle = frosty ? 'rgba(52,86,150,0.55)' : 'rgba(126,82,78,0.5)';
  g.lineWidth = Math.max(1, R * 0.05);
  g.beginPath();
  g.arc(0, 0, R, 0, TAU);
  g.stroke();
  return { canvas, size: size / dpr };
}

/* ------------------------------------------------------------------ Effekte ------------------------------------------------------------------ */

export function createFx() {
  let particles = [];
  let labels = [];
  const lastEvent = new Map();
  let clock = 0;

  // letzter bekannter Mondzustand für Ereignisse ohne eigenes Ziel
  const moonState = { x: CX, y: CY - 68, vx: 0, vy: 0, tool: 'tide', action: 0, power: 0, radius: 20, cloud: 0, cloudMax: 1, frost: 1 };
  const anim = {
    idle: 0,
    blink: 0,
    nextBlink: 2.5,
    mood: 'awake',
    pop: 0,
    joy: 0,
    sad: 0,
    wet: 0,
    reach: 20,
    frosty: 0,
    cloudiness: 0,
    fill: 0,
    toolPop: 0,
    lastTool: null,
    ringPhase: 0,
    activity: 0,
    lookX: 0,
    lookY: 0,
    zzz: 0,
    emit: 0,
    trail: [],
    tilt: 0,
    tiltV: 0,
    // Wasserkugel am Mond: wie voll (0..1), Radius und Versatz ihres Mittelpunkts in Zellen
    carry: 0,
    ballR: 8,
    ballDx: 0,
    ballDy: 0,
  };
  let lastCrown = -1;
  let winTime = 0;
  let nextBurst = 0;
  let loseTime = -1;
  let body = null;
  let bodyKey = '';

  function reset() {
    particles = [];
    labels = [];
    lastEvent.clear();
    winTime = 0;
    loseTime = -1;
    anim.joy = 0;
    anim.sad = 0;
    anim.idle = 0;
    anim.trail = [];
    anim.mood = 'awake';
    anim.lastTool = null;
    anim.carry = 0;
    lastCrown = -1;
  }

  function add(p) {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    p.age = p.delay ? -p.delay : 0;
    p.vx ||= 0;
    p.vy ||= 0;
    p.rot ??= rand(TAU);
    p.spin ||= 0;
    p.drag ||= 0;
    p.grav ||= 0;
    particles.push(p);
    return p;
  }

  // Richtung „oben“ (vom Planeten weg) am Ort
  function upAt(x, y) {
    const dx = x - CX;
    const dy = y - CY;
    const len = Math.hypot(dx, dy);
    return len > 0.5 ? { x: dx / len, y: dy / len } : { x: 0, y: -1 };
  }

  const ring = (x, y, color, from, to, life, width = 2, extra = {}) =>
    add({ type: 'ring', x, y, color, from, to, life, width, ...extra });

  const flash = (x, y, color, r, life = 0.45, alpha = 0.8) => add({ type: 'flash', x, y, color, size: r, life, alpha });

  function burst(type, x, y, count, color, speed, life, size, extra = {}) {
    for (let i = 0; i < count; i++) {
      const a = rand(TAU);
      const v = speed * rand(1, 0.3);
      add({
        type,
        x,
        y,
        color: Array.isArray(color) ? color[Math.floor(rand(color.length))] : color,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: life * rand(1.25, 0.65),
        size: size * rand(1.3, 0.7),
        spin: rand(4, -4),
        ...extra,
      });
    }
  }

  // Fontäne: überwiegend nach oben
  function fountain(type, x, y, count, color, speed, life, size, extra = {}) {
    const up = upAt(x, y);
    for (let i = 0; i < count; i++) {
      const side = rand(0.9, -0.9);
      const v = speed * rand(1, 0.35);
      add({
        type,
        x: x + rand(1, -1),
        y: y + rand(1, -1),
        color: Array.isArray(color) ? color[Math.floor(rand(color.length))] : color,
        vx: (up.x - up.y * side) * v,
        vy: (up.y + up.x * side) * v,
        life: life * rand(1.25, 0.65),
        size: size * rand(1.3, 0.65),
        spin: rand(5, -5),
        ...extra,
      });
    }
  }

  function puffs(x, y, count, color, spread, size, life, rise, alpha = 0.7) {
    const up = upAt(x, y);
    for (let i = 0; i < count; i++) {
      add({
        type: 'puff',
        x: x + rand(spread, -spread),
        y: y + rand(spread, -spread),
        color,
        vx: up.x * rise * rand(1.3, 0.5) + rand(1.6, -1.6),
        vy: up.y * rise * rand(1.3, 0.5) + rand(1.6, -1.6),
        life: life * rand(1.3, 0.7),
        size: size * rand(1.3, 0.7),
        drag: 0.9,
        alpha,
        delay: rand(0.12),
      });
    }
  }

  function event(name, data = {}) {
    const x = Number.isFinite(data.x) ? data.x : moonState.x;
    const y = Number.isFinite(data.y) ? data.y : moonState.y;
    const wait = COOLDOWN[name];
    if (wait) {
      const last = lastEvent.get(name);
      if (last !== undefined && clock - last < wait && clock >= last) return;
      lastEvent.set(name, clock);
    }
    const up = upAt(x, y);

    switch (name) {
      case 'splash': {
        // In der Wasserkugel prallt ständig etwas aneinander – dort bleibt die Sicht frei.
        if (anim.carry > 0.3 && Math.hypot(x - moonState.x, y - moonState.y) < anim.ballR + 3) break;
        const speed = data.speed || 20;
        const n = Math.round(clamp(speed / 5, 2, 11));
        fountain('drop', x, y, n, [COLORS.water, COLORS.foam, COLORS.foam], clamp(speed * 0.55, 8, 28), 0.75, 0.42, { grav: 1 });
        ring(x, y, COLORS.foam, 0.4, clamp(speed / 9, 2, 5.5), 0.45, 1.6, { flat: 0.34, rot: Math.atan2(up.y, up.x) + Math.PI / 2, alpha: 0.75 });
        if (speed > 27 && (clock - lastCrown > 0.14 || clock < lastCrown)) {
          // harter Einschlag: Wasserkrone mit Lichtblitz
          lastCrown = clock;
          const power = clamp((speed - 27) / 25, 0, 1);
          flash(x, y, COLORS.water, 8 + power * 5, 0.45, 0.55);
          fountain('drop', x, y, 6 + Math.round(power * 7), [COLORS.pull, COLORS.foam], 24 + power * 12, 0.9, 0.5, { grav: 0.9 });
          burst('star', x, y, 2 + Math.round(power * 2), COLORS.foam, 12, 0.6, 0.7, { drag: 2.5 });
        }
        break;
      }
      case 'douse':
        puffs(x, y, 4, COLORS.steam, 1.4, 2.4, 1.1, 8, 0.65);
        fountain('drop', x, y, 4, COLORS.foam, 14, 0.5, 0.3, { grav: 1 });
        break;
      case 'steam':
        puffs(x, y, 3, COLORS.steam, 1.2, 2.6, 1.3, 9, 0.55);
        break;
      case 'ignite':
        flash(x, y, COLORS.ember, 8, 0.6, 0.85);
        fountain('spark', x, y, 18, [COLORS.ember, COLORS.gold, '#ff6a3a'], 20, 0.9, 0.32, { grav: 0.35 });
        puffs(x, y, 3, COLORS.smoke, 1, 2.8, 1.5, 6, 0.55);
        break;
      case 'extinguished':
        puffs(x, y, 12, COLORS.steam, 2.6, 3.4, 1.7, 10, 0.75);
        burst('star', x, y, 10, [COLORS.pull, COLORS.foam], 15, 1.1, 1.1, { drag: 2.2 });
        ring(x, y, COLORS.pull, 1, 10, 0.8, 2.4);
        break;
      case 'bloom':
        flash(x, y, COLORS.leaf, 11, 0.9, 0.7);
        fountain('petal', x, y, 26, [COLORS.pink, COLORS.cream, COLORS.violet, COLORS.gold], 19, 2.4, 0.9, { grav: 0.12, drag: 1.5 });
        for (let i = 0; i < 6; i++) {
          add({
            type: 'blossom',
            x: x + rand(6, -6),
            y: y + rand(4, -4),
            color: [COLORS.pink, COLORS.cream, COLORS.violet][i % 3],
            size: rand(1.5, 0.9),
            life: 2,
            delay: i * 0.09,
            spin: rand(1, -1),
          });
        }
        ring(x, y, COLORS.leaf, 1, 12, 0.9, 2.4);
        break;
      case 'shard':
        flash(x, y, COLORS.gold, 10, 0.7, 0.9);
        burst('star', x, y, 14, [COLORS.gold, COLORS.cream], 20, 1, 1.25, { drag: 2.4 });
        ring(x, y, COLORS.gold, 0.5, 9, 0.6, 2.5);
        ring(x, y, COLORS.cream, 0.5, 6, 0.5, 1.5, { delay: 0.12 });
        break;
      case 'power':
        flash(x, y, COLORS.gold, 9, 0.6, 0.75);
        ring(x, y, COLORS.gold, 2, 8, 0.6, 2.5);
        ring(x, y, COLORS.pull, 2, 10, 0.75, 1.6, { delay: 0.15 });
        burst('spark', x, y, 14, [COLORS.gold, COLORS.cream], 18, 0.6, 0.26, { drag: 3 });
        break;
      case 'light':
        add({ type: 'beams', x, y, color: COLORS.gold, size: 24, life: 3.2, spin: 0.7 });
        flash(x, y, COLORS.cream, 14, 1.4, 0.9);
        burst('star', x, y, 10, COLORS.cream, 11, 1.5, 1, { drag: 1.6 });
        break;
      case 'arrive':
        ring(x, y, COLORS.pull, 2, 13, 1, 2.6);
        ring(x, y, COLORS.gold, 2, 9, 0.8, 2, { delay: 0.2 });
        fountain('heart', x, y, 7, [COLORS.pink, '#ff7f9d'], 11, 1.8, 0.95, { drag: 1.4, spin: 0 });
        fountain('star', x, y, 12, [COLORS.gold, COLORS.cream, COLORS.pull], 18, 1.4, 0.9, { grav: 0.18, drag: 1 });
        break;
      case 'rock':
        fountain('chip', x, y, 9, ['#8d89a8', '#5d5874', '#b3adc9'], 17, 0.9, 0.55, { grav: 1 });
        puffs(x, y, 4, '#8a7f9c', 1.4, 2.2, 0.9, 4, 0.55);
        break;
      case 'burst':
        flash(x, y, COLORS.violet, 8, 0.45, 0.75);
        burst('drop', x, y, 26, [COLORS.water, COLORS.foam, COLORS.violet], 24, 1, 0.55, { grav: 0.8 });
        ring(x, y, COLORS.violet, 0.8, 8, 0.55, 2.6);
        puffs(x, y, 4, '#a99be8', 1.5, 2.4, 0.9, 5, 0.6);
        break;
      case 'meteor':
        flash(x, y, COLORS.ember, 11, 0.55, 0.9);
        fountain('spark', x, y, 22, [COLORS.ember, COLORS.gold, '#ff5a36'], 26, 0.85, 0.36, { grav: 0.7 });
        fountain('chip', x, y, 6, ['#3b2a3a', '#6a3a32'], 16, 1, 0.55, { grav: 1 });
        puffs(x, y, 5, COLORS.smoke, 1.6, 3.2, 1.6, 6, 0.65);
        ring(x, y, COLORS.ember, 1, 7, 0.45, 2.5);
        break;
      case 'hit':
        flash(x, y, '#fff0d0', 10, 0.3, 0.9);
        burst('spark', x, y, 18, [COLORS.gold, COLORS.ember, COLORS.foam], 30, 0.55, 0.36, { drag: 3 });
        ring(x, y, COLORS.cream, 1, 11, 0.4, 3);
        puffs(x, y, 3, COLORS.steam, 2, 3, 0.9, 6, 0.6);
        break;
      case 'defeated':
        flash(x, y, COLORS.cream, 30, 1.2, 0.85);
        for (let i = 0; i < 3; i++) ring(x, y, [COLORS.gold, COLORS.pull, COLORS.pink][i], 2, 18 + i * 9, 1.1 + i * 0.25, 3.2 - i * 0.6, { delay: i * 0.18 });
        burst('star', x, y, 40, [COLORS.gold, COLORS.cream, COLORS.pull, COLORS.pink], 34, 1.9, 1.35, { drag: 1.8 });
        burst('spark', x, y, 50, [COLORS.ember, COLORS.gold], 42, 1.1, 0.36, { drag: 2 });
        puffs(x, y, 12, COLORS.steam, 4, 4.5, 2, 6, 0.7);
        anim.joy = 3;
        break;
      case 'drown':
        for (let i = 0; i < 11; i++) {
          add({
            type: 'bubble',
            x: x + rand(2.5, -2.5),
            y: y + rand(1.5, -1.5),
            color: COLORS.foam,
            vx: up.x * rand(7, 3),
            vy: up.y * rand(7, 3),
            size: rand(0.65, 0.22),
            life: rand(1.6, 0.8),
            delay: rand(0.5),
          });
        }
        ring(x, y, COLORS.water, 1, 6, 0.8, 1.6, { alpha: 0.7 });
        anim.sad = 2.2;
        break;
      case 'freeze': {
        const reach = moonState.radius * REACH.freeze;
        for (let i = 0; i < 6; i++) {
          const a = rand(TAU);
          const d = Math.sqrt(Math.random()) * reach;
          add({
            type: i < 4 ? 'flake' : 'star',
            x: x + Math.cos(a) * d,
            y: y + Math.sin(a) * d,
            color: i < 4 ? COLORS.frost : COLORS.foam,
            size: rand(1.25, 0.55),
            life: rand(0.9, 0.5),
            spin: rand(1.5, -1.5),
          });
        }
        break;
      }
      case 'melt': {
        const reach = moonState.radius * REACH.melt;
        for (let i = 0; i < 4; i++) {
          const a = rand(TAU);
          const d = Math.sqrt(Math.random()) * reach;
          add({
            type: 'drop',
            x: x + Math.cos(a) * d,
            y: y + Math.sin(a) * d,
            color: i < 2 ? COLORS.warm : COLORS.foam,
            size: rand(0.42, 0.25),
            life: rand(0.7, 0.4),
            grav: 0.5,
          });
        }
        break;
      }
      case 'rain':
        break; // Der Schauer wird fortlaufend in update() gezeichnet.
      case 'absorb':
        break; // ebenso die angesaugten Tröpfchen
      case 'goal': {
        flash(x, y, COLORS.gold, 12, 0.8, 0.75);
        ring(x, y, COLORS.gold, 1, 13, 0.9, 2.6);
        fountain('star', x, y, 14, [COLORS.gold, COLORS.cream], 20, 1.4, 1.05, { grav: 0.2, drag: 1 });
        const stacked = labels.filter((l) => l.age < 1).length;
        labels.push({ x, y, text: String(data.label || 'Geschafft'), age: 0, life: 2.8, stacked });
        if (labels.length > 5) labels.shift();
        anim.joy = Math.max(anim.joy, 1.6);
        break;
      }
      case 'win':
        winTime = 6;
        nextBurst = 0;
        anim.joy = 60;
        anim.sad = 0;
        break;
      case 'lose':
        loseTime = 0;
        anim.sad = 60;
        anim.joy = 0;
        break;
      default:
        break;
    }
  }

  function moodFor(m) {
    if (anim.joy > 0) return 'joy';
    if (anim.sad > 0) return 'sad';
    if (m.tool === 'tide') {
      if (m.action > 0) return anim.carry > 0.75 ? 'hold' : 'strain';
      if (m.action < 0) return 'blow';
    } else if (m.tool === 'frost') {
      if (m.action > 0) return m.frost > 0.03 ? 'freeze' : 'tired';
      if (m.action < 0) return 'melt';
    } else if (m.tool === 'cloud') {
      if (m.action > 0) return m.cloud >= m.cloudMax - 1 ? 'full' : 'slurp';
      if (m.action < 0) return m.cloud > 0 ? 'rain' : 'tired';
      if (m.cloud > m.cloudMax * 0.72) return 'full';
    }
    return anim.idle > 3.5 && m.tool !== 'frost' ? 'sleep' : 'awake';
  }

  // Dauereffekte rund um den Mond
  function ambient(m, dt) {
    anim.emit += dt;
    const step = 1 / 30;
    while (anim.emit >= step) {
      anim.emit -= step;
      const up = upAt(m.x, m.y);
      const a = rand(TAU);
      const c = Math.cos(a);
      const s = Math.sin(a);
      if (m.tool === 'tide' && m.action) {
        if (Math.random() > 0.55 * m.power) continue;
        const reach = m.radius * rand(1, 0.45);
        if (m.action > 0) {
          add({ type: 'mote', x: m.x + c * reach, y: m.y + s * reach, color: COLORS.pull, size: rand(0.42, 0.18), life: 0.7, ox: c * reach, oy: s * reach, home: 1 });
        } else {
          const v = rand(26, 14);
          add({ type: 'mote', x: m.x + c * 5, y: m.y + s * 5, color: COLORS.push, size: rand(0.42, 0.18), life: 0.65, vx: c * v, vy: s * v, drag: 1.5 });
        }
      } else if (m.tool === 'frost') {
        if (m.action > 0 && m.frost > 0.03) {
          const reach = Math.sqrt(Math.random()) * m.radius * REACH.freeze;
          add({ type: 'flake', x: m.x + c * reach, y: m.y + s * reach, color: COLORS.frost, size: rand(0.8, 0.35), life: rand(0.9, 0.5), vx: -s * 4 - up.x * 2, vy: c * 4 - up.y * 2, spin: rand(3, -3) });
        } else if (m.action < 0 && Math.random() < 0.5) {
          const reach = Math.sqrt(Math.random()) * m.radius * REACH.melt;
          add({ type: 'mote', x: m.x + c * reach, y: m.y + s * reach, color: COLORS.warm, size: rand(0.45, 0.2), life: rand(1, 0.6), vx: up.x * 4, vy: up.y * 4 });
        } else if (!m.action && Math.random() < 0.05) {
          add({ type: 'flake', x: m.x + c * 5, y: m.y + s * 5, color: COLORS.frost, size: rand(0.5, 0.25), life: 1.4, vx: -up.x * 3, vy: -up.y * 3, spin: 1 });
        }
      } else if (m.tool === 'cloud') {
        if (m.action > 0 && m.cloud < m.cloudMax - 1 && Math.random() < 0.7) {
          const reach = m.radius * REACH.absorb * rand(1.05, 0.55);
          add({ type: 'mote', x: m.x + c * reach, y: m.y + s * reach, color: Math.random() < 0.5 ? COLORS.water : COLORS.foam, size: rand(0.45, 0.22), life: 0.6, ox: c * reach, oy: s * reach, home: 1, swirl: 2.4 });
        } else if (m.action < 0 && m.cloud > 0) {
          const side = rand(RAIN_HALF_WIDTH, -RAIN_HALF_WIDTH);
          const depth = rand(4.5, 1.5);
          const v = rand(32, 20);
          add({ type: 'streak', x: m.x - up.x * depth - up.y * side, y: m.y - up.y * depth + up.x * side, color: COLORS.foam, vx: -up.x * v, vy: -up.y * v, size: rand(1.7, 1), life: rand(0.35, 0.18) });
        }
      }
    }
  }

  function celebrate(dt) {
    winTime -= dt;
    nextBurst -= dt;
    if (nextBurst > 0) return;
    nextBurst = rand(0.42, 0.2);
    const a = rand(TAU);
    const d = rand(72, 50);
    const x = CX + Math.cos(a) * d;
    const y = CY + Math.sin(a) * d * 0.85;
    const color = [COLORS.gold, COLORS.pull, COLORS.pink, COLORS.violet, COLORS.leaf][Math.floor(rand(5))];
    flash(x, y, color, 15, 0.55, 0.8);
    ring(x, y, color, 1, 13, 0.8, 2.6);
    burst('star', x, y, 18, [color, COLORS.cream], 26, 1.5, 1.7, { drag: 2, grav: 0.12 });
    burst('spark', x, y, 12, color, 28, 0.8, 0.3, { drag: 2.4 });
    // Sternenregen
    for (let i = 0; i < 3; i++) {
      add({ type: 'star', x: CX + rand(80, -80), y: CY - rand(85, 55), color: COLORS.cream, vx: rand(4, -4), vy: rand(20, 10), size: rand(1.2, 0.6), life: 2.4, spin: rand(3, -3) });
    }
  }

  function update(dt, { sim, moon } = {}) {
    clock += dt;
    if (moon) {
      for (const key of Object.keys(moonState)) if (moon[key] !== undefined) moonState[key] = moon[key];
    }
    const m = moonState;

    // Stimmung
    const speed = Math.hypot(m.vx, m.vy);
    if (m.action || speed > 9) anim.idle = 0;
    else anim.idle += dt;
    anim.joy = Math.max(0, anim.joy - dt);
    anim.sad = Math.max(0, anim.sad - dt);
    // Hängt eine Wasserkugel am Mond?
    const ball = measureBall(sim, m);
    anim.carry += (ball.strength - anim.carry) * ease(7, dt);
    if (ball.strength > 0) {
      anim.ballR += (ball.r - anim.ballR) * ease(8, dt);
      anim.ballDx += (ball.x - m.x - anim.ballDx) * ease(8, dt);
      anim.ballDy += (ball.y - m.y - anim.ballDy) * ease(8, dt);
    }
    const mood = moodFor(m);
    if (mood !== anim.mood) {
      anim.mood = mood;
      anim.pop = 1;
    }
    anim.pop = Math.max(0, anim.pop - dt * 4);
    anim.nextBlink -= dt;
    if (anim.nextBlink <= 0) {
      anim.blink = 0.16;
      anim.nextBlink = rand(4.5, 1.8);
    }
    anim.blink = Math.max(0, anim.blink - dt);
    if (anim.lastTool === null) anim.lastTool = m.tool; // erster Takt: kein Wechseleffekt
    if (anim.lastTool !== m.tool) {
      anim.lastTool = m.tool;
      anim.toolPop = 1;
      puffs(m.x, m.y, 5, m.tool === 'frost' ? COLORS.frost : '#e9e2ff', 3, 2.4, 0.5, 1, 0.55);
      burst('star', m.x, m.y, 5, COLORS.cream, 14, 0.5, 0.8, { drag: 3 });
    }
    anim.toolPop = Math.max(0, anim.toolPop - dt * 3);

    const reachFactor =
      m.tool === 'frost' ? (m.action < 0 ? REACH.melt : REACH.freeze) : m.tool === 'cloud' ? REACH.absorb : REACH.tide;
    anim.reach += (m.radius * reachFactor - anim.reach) * ease(12, dt);
    anim.activity += ((m.action ? m.power || 1 : 0) - anim.activity) * ease(10, dt);
    anim.ringPhase += dt * (m.action ? 0.9 : 0.16) * (m.tool === 'tide' && m.action < 0 ? -1 : 1);
    anim.frosty += ((m.tool === 'frost' ? 1 : 0) - anim.frosty) * ease(6, dt);
    anim.cloudiness += ((m.tool === 'cloud' ? 1 : 0) - anim.cloudiness) * ease(8, dt);
    anim.fill += (clamp(m.cloud / (m.cloudMax || 1), 0, 1) - anim.fill) * ease(5, dt);

    // Blick: zum Planeten, beim Fliegen in Flugrichtung
    const up = upAt(m.x, m.y);
    let lx = -up.x * 0.6 + clamp(m.vx / 40, -1, 1);
    let ly = -up.y * 0.6 + clamp(m.vy / 40, -1, 1);
    const len = Math.hypot(lx, ly);
    if (len > 1) {
      lx /= len;
      ly /= len;
    }
    anim.lookX += (lx - anim.lookX) * ease(7, dt);
    anim.lookY += (ly - anim.lookY) * ease(7, dt);
    // federnde Neigung beim Fliegen
    anim.tiltV += ((clamp(m.vx / 110, -0.42, 0.42) - anim.tilt) * 70 - anim.tiltV * 9) * dt;
    anim.tilt += anim.tiltV * dt;

    anim.trail.push({ x: m.x, y: m.y });
    if (anim.trail.length > 14) anim.trail.shift();

    // Zett-Zettchen beim Dösen
    if (anim.mood === 'sleep') {
      anim.zzz -= dt;
      if (anim.zzz <= 0) {
        anim.zzz = 1.25;
        add({ type: 'zed', x: m.x + 3.4, y: m.y - 3.4, color: COLORS.cream, vx: 2.2, vy: -3.4, size: rand(1.1, 0.8), life: 2.6, rot: 0 });
      }
    } else {
      anim.zzz = 0.6;
    }

    // Schweiß beim Ziehen
    if (anim.mood === 'strain' && Math.random() < dt * 3) {
      const side = Math.random() < 0.5 ? -1 : 1;
      add({ type: 'drop', x: m.x + side * 3.8, y: m.y - 2.6, color: '#bfeaff', vx: side * rand(9, 5), vy: -rand(7, 3), size: 0.42, life: 0.5, grav: 0, drag: 1 });
    }
    // Pusten
    if (anim.mood === 'blow' && Math.random() < dt * 14) {
      add({
        type: 'wind',
        x: m.x - up.x * 2 + rand(1, -1),
        y: m.y - up.y * 2 + rand(1, -1),
        color: COLORS.foam,
        vx: -up.x * rand(30, 18) + rand(9, -9),
        vy: -up.y * rand(30, 18) + rand(9, -9),
        size: rand(2.6, 1.4),
        life: 0.45,
        drag: 1.6,
      });
    }
    // praller Regenbauch tropft
    if (anim.cloudiness > 0.8 && anim.fill > 0.72 && Math.random() < dt * 5) {
      add({ type: 'drop', x: m.x + rand(4, -4), y: m.y + 4.2, color: COLORS.water, vx: -up.x * 3, vy: -up.y * 3, size: rand(0.45, 0.28), life: 0.75, grav: 1 });
    }

    ambient(m, dt);
    if (winTime > 0) celebrate(dt);
    if (loseTime >= 0) loseTime += dt;

    // Teilchen bewegen
    let write = 0;
    for (const p of particles) {
      p.age += dt;
      if (p.age >= p.life) continue;
      particles[write++] = p;
      if (p.age < 0) continue;
      if (p.grav) {
        const g = upAt(p.x, p.y);
        p.vx -= g.x * GRAVITY * p.grav * dt;
        p.vy -= g.y * GRAVITY * p.grav * dt;
      }
      if (p.drag) {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k;
        p.vy *= k;
      }
      if (p.home) {
        // spiralig auf den Mond zu
        const t = clamp(p.age / p.life, 0, 1);
        const rest = 1 - t * t;
        const turn = (p.swirl || 0.5) * t;
        const c = Math.cos(turn);
        const s = Math.sin(turn);
        const nx = m.x + (p.ox * c - p.oy * s) * rest;
        const ny = m.y + (p.ox * s + p.oy * c) * rest;
        p.vx = (nx - p.x) / dt;
        p.vy = (ny - p.y) / dt;
        p.x = nx;
        p.y = ny;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      p.rot += p.spin * dt;
      // Tropfen und Splitter verschwinden im Boden
      if (sim?.terrain && (p.type === 'drop' || p.type === 'chip') && sim.terrain.isSolid(p.x, p.y)) p.age = p.life;
    }
    particles.length = write;
    for (const l of labels) l.age += dt;
    labels = labels.filter((l) => l.age < l.life);
  }

  const LIGHT_TYPES = new Set(['flash', 'ring', 'beams', 'spark', 'mote', 'star', 'flake', 'wind', 'streak']);

  function drawParticle(ctx, p, sx, sy, s) {
    const t = p.age / p.life;
    const fade = t < 0.7 ? 1 : (1 - t) / 0.3;
    const size = p.size * s;
    switch (p.type) {
      case 'flash': {
        const r = size * (0.45 + 0.55 * Math.sqrt(t));
        drawGlow(ctx, p.color, sx, sy, r, (p.alpha ?? 0.8) * (1 - t) * (1 - t));
        break;
      }
      case 'ring': {
        const r = lerp(p.from, p.to, 1 - (1 - t) ** 3) * s;
        ctx.globalAlpha = (p.alpha ?? 0.95) * (1 - t);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(0.6, p.width * (1 - t * 0.6));
        ctx.beginPath();
        ctx.ellipse(sx, sy, r, r * (p.flat || 1), p.flat ? p.rot : 0, 0, TAU);
        ctx.stroke();
        break;
      }
      case 'beams': {
        const alpha = Math.min(1, t * 6) * (1 - t);
        for (let i = 0; i < 6; i++) {
          const a = p.rot + (i * TAU) / 6;
          const len = size * (i % 2 ? 0.65 : 1);
          const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, len);
          grad.addColorStop(0, hexA(p.color, 0.55 * alpha));
          grad.addColorStop(1, hexA(p.color, 0));
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.arc(sx, sy, len, a - 0.11, a + 0.11);
          ctx.fill();
        }
        break;
      }
      case 'drop': {
        const v = Math.hypot(p.vx, p.vy);
        const stretch = 1 + Math.min(1.8, v / 16);
        ctx.globalAlpha = fade * 0.95;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(sx, sy, size * 0.75 * stretch, (size * 0.75) / Math.sqrt(stretch), Math.atan2(p.vy, p.vx), 0, TAU);
        ctx.fill();
        break;
      }
      case 'spark': {
        const k = 0.035 * s;
        ctx.globalAlpha = fade;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, size * 0.8);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - p.vx * k, sy - p.vy * k);
        ctx.stroke();
        drawGlow(ctx, p.color, sx, sy, size * 4, 0.55 * fade);
        break;
      }
      case 'mote': {
        const alpha = Math.sin(Math.PI * Math.min(1, t * 1.05));
        drawGlow(ctx, p.color, sx, sy, size * 4.2, alpha * 0.85);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, size * 0.55, 0, TAU);
        ctx.fill();
        break;
      }
      case 'star': {
        const grow = Math.min(1, t * 8) * (0.75 + 0.25 * Math.sin(p.age * 14 + p.rot * 3));
        drawGlow(ctx, p.color, sx, sy, size * 2.4 * grow, 0.5 * fade);
        ctx.globalAlpha = fade;
        ctx.fillStyle = p.color;
        sparkle(ctx, sx, sy, size * 1.3 * grow, p.rot);
        break;
      }
      case 'flake': {
        ctx.globalAlpha = fade * Math.min(1, t * 7);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(0.8, size * 0.17);
        flake(ctx, sx, sy, size, p.rot);
        break;
      }
      case 'puff': {
        const r = size * (0.55 + 0.9 * Math.sqrt(t));
        ctx.globalAlpha = (p.alpha ?? 0.7) * Math.min(1, t * 8) * (1 - t);
        ctx.drawImage(puffSprite(p.color), sx - r, sy - r, r * 2, r * 2);
        break;
      }
      case 'petal': {
        ctx.globalAlpha = fade;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        const flutter = 0.35 + 0.65 * Math.abs(Math.sin(p.age * 5 + p.rot));
        ctx.ellipse(sx, sy, size * 0.85, size * 0.45 * flutter, p.rot, 0, TAU);
        ctx.fill();
        break;
      }
      case 'blossom': {
        const k = Math.min(1, t * 5);
        const pop = size * k * (1 + 0.35 * Math.sin(Math.PI * k));
        ctx.globalAlpha = fade;
        ctx.fillStyle = p.color;
        for (let i = 0; i < 5; i++) {
          const a = p.rot + (i * TAU) / 5;
          ctx.beginPath();
          ctx.ellipse(sx + Math.cos(a) * pop * 0.65, sy + Math.sin(a) * pop * 0.65, pop * 0.62, pop * 0.42, a, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = COLORS.gold;
        ctx.beginPath();
        ctx.arc(sx, sy, pop * 0.42, 0, TAU);
        ctx.fill();
        break;
      }
      case 'heart': {
        ctx.globalAlpha = fade;
        ctx.fillStyle = p.color;
        heart(ctx, sx, sy, size * (0.8 + 0.2 * Math.sin(p.age * 8)));
        break;
      }
      case 'chip': {
        ctx.globalAlpha = fade;
        ctx.fillStyle = p.color;
        starPath(ctx, sx, sy, size, 3, 0.75, p.rot);
        ctx.fill();
        break;
      }
      case 'bubble': {
        ctx.globalAlpha = fade * 0.85;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(sx + Math.sin(p.age * 7 + p.rot) * s * 0.4, sy, size, 0, TAU);
        ctx.stroke();
        break;
      }
      case 'streak': {
        const len = Math.hypot(p.vx, p.vy) || 1;
        ctx.globalAlpha = 0.55 * fade;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, 0.18 * s);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - (p.vx / len) * size, sy - (p.vy / len) * size);
        ctx.stroke();
        break;
      }
      case 'wind': {
        const a = Math.atan2(p.vy, p.vx);
        ctx.globalAlpha = 0.7 * (1 - t);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, 0.22 * s);
        ctx.beginPath();
        ctx.moveTo(sx - Math.cos(a) * size, sy - Math.sin(a) * size);
        ctx.quadraticCurveTo(sx - Math.sin(a) * size * 0.35, sy + Math.cos(a) * size * 0.35, sx, sy);
        ctx.stroke();
        break;
      }
      case 'zed': {
        const r = size * (0.7 + t * 0.6);
        ctx.globalAlpha = Math.min(1, t * 5) * (1 - t);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.2, r * 0.24);
        const x = sx + Math.sin(p.age * 3) * s * 0.7;
        ctx.beginPath();
        ctx.moveTo(x - r * 0.55, sy - r * 0.6);
        ctx.lineTo(x + r * 0.55, sy - r * 0.6);
        ctx.lineTo(x - r * 0.55, sy + r * 0.6);
        ctx.lineTo(x + r * 0.55, sy + r * 0.6);
        ctx.stroke();
        break;
      }
      default:
        break;
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, camera, time) {
    const s = camera.scale;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (loseTime >= 0) {
      const k = Math.min(1, loseTime / 1.5);
      const cx = camera.width / 2;
      const cy = camera.height / 2;
      const r = Math.hypot(cx, cy);
      const grad = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
      grad.addColorStop(0, `rgba(40,16,52,${0.12 * k})`);
      grad.addColorStop(1, `rgba(40,12,48,${0.72 * k})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, camera.width, camera.height);
    }

    // erst deckende Teilchen, dann Leuchtendes additiv
    for (const light of [false, true]) {
      ctx.globalCompositeOperation = light ? 'lighter' : 'source-over';
      for (const p of particles) {
        if (p.age < 0 || LIGHT_TYPES.has(p.type) !== light) continue;
        drawParticle(ctx, p, p.x * s + camera.ox, p.y * s + camera.oy, s);
      }
    }
    ctx.globalCompositeOperation = 'source-over';

    // Zielschildchen
    const size = clamp(s * 2.6, 13, 18);
    ctx.font = `700 ${size}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const l of labels) {
      const t = l.age / l.life;
      const k = Math.min(1, l.age / 0.28);
      const scale = k < 1 ? k * (1 + 0.4 * Math.sin(Math.PI * k)) : 1;
      const w = ctx.measureText(l.text).width + size * 3;
      const h = size * 2.1;
      const x = clamp(l.x * s + camera.ox, w / 2 + 6, camera.width - w / 2 - 6);
      const y = clamp(l.y * s + camera.oy - s * 9 - l.stacked * (h + 6) - Math.min(1, l.age) * 14, h, camera.height - h);
      ctx.save();
      ctx.globalAlpha = t < 0.8 ? 1 : (1 - t) / 0.2;
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      pill(ctx, 0, 3, w, h);
      ctx.fillStyle = 'rgba(8,10,34,0.35)';
      ctx.fill();
      pill(ctx, 0, 0, w, h);
      ctx.fillStyle = 'rgba(30,28,76,0.92)';
      ctx.fill();
      ctx.strokeStyle = COLORS.gold;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = COLORS.gold;
      starPath(ctx, -w / 2 + size * 1.15, 0, size * 0.62, 5, 0.48, -Math.PI / 2 + Math.sin(l.age * 5) * 0.2);
      ctx.fill();
      ctx.fillStyle = COLORS.cream;
      ctx.fillText(l.text, size * 0.65, 1);
      ctx.restore();
    }
    ctx.restore();
  }

  /* -------------------------------------------------------------- Mond zeichnen -------------------------------------------------------------- */

  // Wirkradius und Gravitationsringe je Werkzeug und Aktion
  function drawReach(ctx, m, sx, sy, s, time) {
    const reach = anim.reach * s;
    const act = anim.activity;
    const clear = 1 - 0.85 * anim.carry; // die Wasserkugel braucht freie Sicht
    const color =
      m.tool === 'frost' ? (m.action < 0 ? COLORS.warm : COLORS.frost) : m.tool === 'cloud' ? COLORS.cloud : m.action < 0 ? COLORS.push : COLORS.pull;

    ctx.save();
    ctx.lineCap = 'round';

    // zarte Fläche, am Rand dichter
    const fill = ctx.createRadialGradient(sx, sy, reach * 0.35, sx, sy, reach);
    fill.addColorStop(0, hexA(color, 0));
    fill.addColorStop(0.75, hexA(color, (0.025 + act * 0.05) * clear));
    fill.addColorStop(1, hexA(color, (0.08 + act * 0.1) * clear));
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(sx, sy, reach, 0, TAU);
    ctx.fill();

    // Grenzlinie
    ctx.strokeStyle = color;
    if (m.tool === 'frost') {
      ctx.globalAlpha = 0.45 + act * 0.4;
      ctx.lineWidth = 1.3 + act * 0.8;
      ctx.beginPath();
      const wavy = m.action < 0;
      const steps = wavy ? 96 : 12;
      const spin = time * (wavy ? 0.5 : 0.12 + act * 0.5);
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * TAU + spin;
        // Frost: Kristallkante; Tauen: wellige Wärme
        const r = wavy ? reach * (1 + Math.sin(a * 11 - time * 7) * 0.035 * (0.4 + act)) : reach * (i % 2 ? 0.955 : 1);
        if (i) ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
        else ctx.moveTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
      }
      ctx.stroke();
      if (!wavy) {
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + spin;
          flake(ctx, sx + Math.cos(a) * reach, sy + Math.sin(a) * reach, 4 + act * 3, -spin);
        }
      }
    } else {
      ctx.globalAlpha = (0.42 + act * 0.45) * (1 - 0.55 * anim.carry);
      ctx.lineWidth = 1.4 + act * 0.8;
      const dashes = 44;
      const length = (TAU * reach) / dashes;
      ctx.setLineDash([length * (0.4 + act * 0.2), length * (0.6 - act * 0.2)]);
      ctx.lineDashOffset = -time * (m.tool === 'cloud' ? 14 : 5);
      ctx.beginPath();
      ctx.arc(sx, sy, reach, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Gravitationsringe: wandern beim Ziehen nach innen, beim Stoßen nach außen
    if (m.tool === 'tide') {
      const pulling = m.action >= 0;
      const count = 4;
      for (let i = 0; i < count; i++) {
        let u = (((anim.ringPhase + i / count) % 1) + 1) % 1;
        if (pulling) u = 1 - u;
        const r = lerp(Math.min(reach * 0.3, clamp(5 * s, 17, 50)), reach, u);
        // über der Kugel bleiben die Ringe aus
        const alpha = Math.sin(Math.PI * u) * (0.12 + act * 0.62) * (r < anim.ballR * s * 1.2 ? 1 - anim.carry : 1 - 0.6 * anim.carry);
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 0.8 + act * 2;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, TAU);
        ctx.stroke();
        if (act > 0.15) {
          // Pfeilspitzen zeigen die Richtung
          ctx.lineWidth = 1.6;
          const dir = pulling ? -1 : 1;
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * TAU + i * 0.5;
            const c = Math.cos(a);
            const sn = Math.sin(a);
            const tip = r + dir * 7;
            const back = r + dir * 2;
            ctx.beginPath();
            ctx.moveTo(sx + c * back - sn * 4, sy + sn * back + c * 4);
            ctx.lineTo(sx + c * tip, sy + sn * tip);
            ctx.lineTo(sx + c * back + sn * 4, sy + sn * back - c * 4);
            ctx.stroke();
          }
        }
      }
    } else if (m.tool === 'cloud') {
      if (m.action > 0 && m.cloud < m.cloudMax - 1) {
        ctx.lineWidth = 1.6;
        for (let k = 0; k < 5; k++) {
          ctx.globalAlpha = 0.55 * act;
          ctx.beginPath();
          for (let i = 0; i <= 14; i++) {
            const u = i / 14;
            const a = (k / 5) * TAU + u * 2.4 - time * 3.2;
            const r = reach * (1 - u * 0.78);
            if (i) ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
            else ctx.moveTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
          }
          ctx.stroke();
        }
      }
      // Regenspur zum Planeten: zeigt, wo es nass wird
      const up = upAt(m.x, m.y);
      const raining = m.action < 0 && m.cloud > 0;
      const alpha = raining ? 0.5 : m.cloud > 0 ? 0.22 : 0;
      if (alpha) {
        const half = RAIN_HALF_WIDTH * s;
        const length = 17 * s;
        const dx = -up.x;
        const dy = -up.y;
        const grad = ctx.createLinearGradient(sx, sy, sx + dx * length, sy + dy * length);
        grad.addColorStop(0, hexA(COLORS.cloud, alpha));
        grad.addColorStop(1, hexA(COLORS.cloud, 0));
        ctx.globalAlpha = 1;
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 7]);
        ctx.lineDashOffset = -time * (raining ? 60 : 14);
        for (const side of [-1, 0, 1]) {
          ctx.beginPath();
          ctx.moveTo(sx - dy * half * side, sy + dx * half * side);
          ctx.lineTo(sx - dy * half * side + dx * length, sy + dx * half * side + dy * length);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
  }

  const CLOUD_BACK = [
    [-0.98, 0.18, 0.42],
    [0.98, 0.2, 0.4],
    [-0.66, 0.52, 0.52],
    [0.7, 0.5, 0.5],
  ];
  const CLOUD_FRONT = [
    [-1.08, 0.62, 0.42],
    [-0.56, 0.9, 0.52],
    [0.1, 0.98, 0.58],
    [0.72, 0.86, 0.5],
    [1.16, 0.6, 0.38],
  ];

  function drawCloud(ctx, R, puffsList, time, back) {
    const fill = anim.fill;
    const grow = anim.cloudiness * (0.72 + 0.55 * fill);
    if (grow < 0.02) return;
    const mixc = (a, b) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], fill))).join(',')})`;
    const top = back ? mixc([214, 208, 250], [92, 96, 146]) : mixc([255, 253, 255], [128, 134, 184]);
    const bottom = back ? mixc([150, 142, 214], [52, 52, 100]) : mixc([178, 170, 236], [64, 68, 122]);
    const path = (offset) => {
      ctx.beginPath();
      puffsList.forEach(([px, py, pr], i) => {
        const wob = Math.sin(time * 1.6 + i * 2.1) * 0.035;
        const x = px * R * (0.85 + 0.25 * grow);
        const y = (0.35 + (py - 0.35) * (0.7 + 0.35 * grow) + wob) * R + offset;
        const r = pr * R * (0.45 + 0.6 * grow);
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, TAU);
      });
    };
    ctx.save();
    ctx.globalAlpha = Math.min(1, anim.cloudiness * 1.4);
    if (!back) {
      path(R * 0.09);
      ctx.fillStyle = 'rgba(28,24,70,0.28)';
      ctx.fill();
    }
    const grad = ctx.createLinearGradient(0, R * 0.1, 0, R * 1.45);
    grad.addColorStop(0, top);
    grad.addColorStop(1, bottom);
    path(0);
    ctx.fillStyle = grad;
    ctx.fill();
    if (!back) {
      // Glanzlichter auf den Bäuschen
      ctx.strokeStyle = `rgba(255,255,255,${0.75 - fill * 0.45})`;
      ctx.lineWidth = Math.max(1, R * 0.07);
      ctx.lineCap = 'round';
      puffsList.forEach(([px, py, pr], i) => {
        const x = px * R * (0.85 + 0.25 * grow);
        const y = (0.35 + (py - 0.35) * (0.7 + 0.35 * grow) + Math.sin(time * 1.6 + i * 2.1) * 0.035) * R;
        const r = pr * R * (0.45 + 0.6 * grow) * 0.72;
        ctx.beginPath();
        ctx.arc(x, y, r, Math.PI * 1.15, Math.PI * 1.5);
        ctx.stroke();
      });
    }
    ctx.restore();
  }

  // Schlafmütze: Erkennungszeichen des Gezeiten-Werkzeugs; sie weht der Bewegung nach
  function drawCap(ctx, R, time, m) {
    const sway = clamp(-m.vx / 80, -0.5, 0.5) + Math.sin(time * 1.7) * 0.05;
    const droop = anim.mood === 'sleep' ? 0.2 : 0;
    const lift = clamp(-m.vy / 90, -0.2, 0.3);
    const tipX = R * (1.28 + sway * 0.7);
    const tipY = R * (-0.55 + droop - lift + sway * 0.2);
    const cone = () => {
      ctx.beginPath();
      ctx.moveTo(-R * 0.54, -R * 0.78);
      ctx.bezierCurveTo(-R * 0.18, -R * 1.62, R * (0.8 + sway * 0.3), -R * (1.58 - droop), tipX, tipY);
      ctx.bezierCurveTo(R * 0.86, -R * (0.98 - droop), R * 0.82, -R * 0.82, R * 0.72, -R * 0.55);
      ctx.quadraticCurveTo(R * 0.06, -R * 0.98, -R * 0.54, -R * 0.78);
      ctx.closePath();
    };
    cone();
    const grad = ctx.createLinearGradient(0, -R * 1.5, R, -R * 0.5);
    grad.addColorStop(0, '#8f86f0');
    grad.addColorStop(1, '#4a45a8');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(190,240,255,0.5)';
    ctx.lineWidth = R * 0.14;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(R * 0.1, -R * 0.55, R * (0.55 + i * 0.37), -Math.PI * 1.05, 0.25);
      ctx.stroke();
    }
    ctx.restore();
    // Krempe
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#fff4dc';
    ctx.lineWidth = R * 0.23;
    ctx.beginPath();
    ctx.moveTo(-R * 0.56, -R * 0.76);
    ctx.quadraticCurveTo(R * 0.08, -R * 1.02, R * 0.72, -R * 0.54);
    ctx.stroke();
    // Bommel
    ctx.fillStyle = '#fff7e6';
    ctx.beginPath();
    ctx.arc(tipX, tipY, R * 0.18, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(210,170,150,0.45)';
    ctx.beginPath();
    ctx.arc(tipX + R * 0.05, tipY + R * 0.05, R * 0.09, 0, TAU);
    ctx.fill();
  }

  // Frostschmuck: Eiszapfen-Krönchen und Schal
  function drawFrostGear(ctx, R, time, m) {
    const shard = (x, y, len, w, lean) => {
      ctx.beginPath();
      ctx.moveTo(x - w, y);
      ctx.lineTo(x + lean, y - len);
      ctx.lineTo(x + w, y + R * 0.02);
      ctx.closePath();
      ctx.fillStyle = '#c9eeff';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - w, y);
      ctx.lineTo(x + lean, y - len);
      ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    };
    shard(-R * 0.34, -R * 0.88, R * 0.46, R * 0.12, -R * 0.14);
    shard(R * 0.38, -R * 0.87, R * 0.42, R * 0.12, R * 0.16);
    shard(R * 0.02, -R * 0.95, R * 0.66, R * 0.16, 0);

    const flap = Math.sin(time * 3) * 0.08 + clamp(-m.vx / 70, -0.45, 0.45);
    const scarf = (color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-R * 0.84, R * 0.57);
      ctx.quadraticCurveTo(0, R * 1.14, R * 0.84, R * 0.57);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(R * 0.52, R * 0.8);
      ctx.quadraticCurveTo(R * (0.7 + flap * 0.6), R * 1.15, R * (0.62 + flap), R * 1.48);
      ctx.stroke();
    };
    scarf('#3f7fd0', R * 0.3);
    scarf('#6fb6f2', R * 0.2);
    ctx.setLineDash([R * 0.1, R * 0.2]);
    scarf('#eaf8ff', R * 0.07);
    ctx.setLineDash([]);
  }

  function drawFace(ctx, R, time) {
    const mood = anim.mood;
    const frosty = anim.frosty > 0.5;
    const ink = frosty ? '#28386e' : '#4a2c4e';
    const lx = anim.lookX * R * 0.075;
    const ly = anim.lookY * R * 0.06;
    const shiver = mood === 'freeze' ? Math.sin(time * 48) * R * 0.022 : mood === 'strain' ? Math.sin(time * 36) * R * 0.018 : 0;
    ctx.save();
    ctx.translate(lx + shiver, ly + R * 0.04);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const line = Math.max(1.4, R * 0.085);

    // Wangen
    const cheekSize = mood === 'blow' ? 0.3 : mood === 'full' ? 0.25 : mood === 'strain' ? 0.2 : 0.17;
    const cheekAlpha = mood === 'strain' || mood === 'blow' ? 0.8 : mood === 'melt' || mood === 'joy' ? 0.7 : 0.45;
    const cheekColor = frosty && mood !== 'melt' ? '#6fb4ff' : '#ff7f8e';
    ctx.globalCompositeOperation = 'source-over';
    for (const side of [-1, 1]) {
      const cx = side * R * (mood === 'blow' ? 0.6 : 0.55);
      const cy = R * 0.22;
      if (mood === 'blow') {
        // aufgeblasene Backen wölben sich über den Rand
        const puff = R * (0.34 + Math.sin(time * 9) * 0.018);
        const grad = ctx.createRadialGradient(cx - R * 0.08, cy - R * 0.1, R * 0.03, cx, cy, puff);
        grad.addColorStop(0, frosty ? '#f2fbff' : '#ffe9d2');
        grad.addColorStop(1, frosty ? '#a9cdf2' : '#f3b79a');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx + side * R * 0.14, cy + R * 0.04, puff, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(150,90,90,0.4)';
        ctx.lineWidth = line * 0.5;
        ctx.beginPath();
        const mid = side > 0 ? 0 : Math.PI;
        ctx.arc(cx + side * R * 0.14, cy + R * 0.04, puff, mid - 1.2, mid + 1.35);
        ctx.stroke();
      }
      drawGlow(ctx, cheekColor, cx + side * R * 0.04, cy, R * cheekSize * 1.9, cheekAlpha);
    }

    const eyeX = R * 0.34;
    const eyeY = -R * 0.07;
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = line;

    const arc = (x, y, r, from, to) => {
      ctx.beginPath();
      ctx.arc(x, y, r, from, to);
      ctx.stroke();
    };
    const openEye = (x, y, rx, ry) => {
      if (anim.blink > 0) {
        arc(x, y - R * 0.05, R * 0.13, 0.25, Math.PI - 0.25);
        return;
      }
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x - rx * 0.3 + lx * 0.5, y - ry * 0.35 + ly * 0.5, rx * 0.38, 0, TAU);
      ctx.arc(x + rx * 0.3, y + ry * 0.35, rx * 0.18, 0, TAU);
      ctx.fill();
      ctx.fillStyle = ink;
    };

    for (const side of [-1, 1]) {
      const x = side * eyeX;
      if (mood === 'sleep') {
        arc(x, eyeY - R * 0.06, R * 0.16, 0.2, Math.PI - 0.2);
        // Wimpern
        ctx.lineWidth = line * 0.6;
        ctx.beginPath();
        ctx.moveTo(x + side * R * 0.14, eyeY + R * 0.02);
        ctx.lineTo(x + side * R * 0.23, eyeY + R * 0.05);
        ctx.stroke();
        ctx.lineWidth = line;
      } else if (mood === 'strain') {
        // zugekniffen: > <
        ctx.beginPath();
        ctx.moveTo(x + side * R * 0.13, eyeY - R * 0.11);
        ctx.lineTo(x - side * R * 0.1, eyeY);
        ctx.lineTo(x + side * R * 0.13, eyeY + R * 0.1);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + side * R * 0.18, eyeY - R * 0.32);
        ctx.lineTo(x - side * R * 0.14, eyeY - R * 0.2);
        ctx.stroke();
      } else if (mood === 'blow') {
        arc(x, eyeY + R * 0.04, R * 0.14, Math.PI + 0.35, TAU - 0.35);
        ctx.lineWidth = line * 0.7;
        arc(x, eyeY - R * 0.02, R * 0.24, Math.PI * 1.28, Math.PI * 1.72);
        ctx.lineWidth = line;
      } else if (mood === 'rain' || mood === 'melt' || mood === 'hold') {
        arc(x, eyeY + R * 0.07, R * 0.15, Math.PI + 0.3, TAU - 0.3);
      } else if (mood === 'joy') {
        ctx.save();
        ctx.fillStyle = '#ffb238';
        ctx.lineWidth = line * 0.55;
        starPath(ctx, x, eyeY, R * 0.21, 5, 0.5, -Math.PI / 2 + side * Math.sin(time * 4) * 0.3);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (mood === 'freeze') {
        openEye(x, eyeY, R * 0.095, R * 0.1);
        ctx.beginPath();
        ctx.moveTo(x + side * R * 0.16, eyeY - R * 0.27);
        ctx.lineTo(x - side * R * 0.12, eyeY - R * 0.17);
        ctx.stroke();
      } else if (mood === 'slurp') {
        openEye(x, eyeY - R * 0.03, R * 0.12, R * 0.16);
      } else if (mood === 'full') {
        // schwere Lider
        ctx.beginPath();
        ctx.moveTo(x - R * 0.14, eyeY);
        ctx.lineTo(x + R * 0.14, eyeY);
        ctx.stroke();
        arc(x, eyeY, R * 0.09, 0, Math.PI);
        ctx.fill();
      } else if (mood === 'tired') {
        ctx.beginPath();
        ctx.moveTo(x - R * 0.12, eyeY + side * R * 0.01);
        ctx.lineTo(x + R * 0.12, eyeY - side * R * 0.01);
        ctx.stroke();
      } else if (mood === 'sad') {
        openEye(x, eyeY + R * 0.03, R * 0.09, R * 0.11);
        ctx.beginPath();
        ctx.moveTo(x + side * R * 0.15, eyeY - R * 0.14);
        ctx.lineTo(x - side * R * 0.12, eyeY - R * 0.25);
        ctx.stroke();
      } else {
        openEye(x, eyeY, R * 0.1, R * 0.135);
        // schläfriges Oberlid
        ctx.lineWidth = line * 0.75;
        arc(x, eyeY + R * 0.04, R * 0.2, Math.PI * 1.22, Math.PI * 1.78);
        ctx.lineWidth = line;
      }
    }

    const my = R * 0.32;
    const mouthDark = '#7a2f4c';
    const oMouth = (rx, ry, y = my) => {
      ctx.beginPath();
      ctx.ellipse(0, y, rx, ry, 0, 0, TAU);
      ctx.fillStyle = mouthDark;
      ctx.fill();
      ctx.lineWidth = line * 0.7;
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.lineWidth = line;
    };
    const openSmile = (w, h) => {
      ctx.beginPath();
      ctx.moveTo(-w, my - R * 0.06);
      ctx.quadraticCurveTo(0, my - R * 0.02, w, my - R * 0.06);
      ctx.quadraticCurveTo(w * 0.6, my + h, 0, my + h);
      ctx.quadraticCurveTo(-w * 0.6, my + h, -w, my - R * 0.06);
      ctx.closePath();
      ctx.fillStyle = mouthDark;
      ctx.fill();
      ctx.lineWidth = line * 0.7;
      ctx.stroke();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#ff8f9e';
      ctx.beginPath();
      ctx.arc(0, my + h, w * 0.55, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = ink;
      ctx.lineWidth = line;
    };

    switch (mood) {
      case 'sleep': {
        const breathe = 0.5 + 0.5 * Math.sin(time * 2.2);
        oMouth(R * (0.055 + breathe * 0.03), R * (0.05 + breathe * 0.04));
        break;
      }
      case 'strain':
        ctx.beginPath();
        ctx.moveTo(-R * 0.2, my + R * 0.02);
        ctx.lineTo(-R * 0.1, my - R * 0.04);
        ctx.lineTo(0, my + R * 0.03);
        ctx.lineTo(R * 0.1, my - R * 0.04);
        ctx.lineTo(R * 0.2, my + R * 0.02);
        ctx.stroke();
        break;
      case 'blow':
        oMouth(R * (0.11 + Math.sin(time * 14) * 0.012), R * 0.13, my + R * 0.02);
        break;
      case 'slurp':
        oMouth(R * (0.17 + Math.sin(time * 11) * 0.02), R * (0.2 + Math.sin(time * 11 + 2) * 0.02), my + R * 0.03);
        break;
      case 'rain':
      case 'melt':
      case 'hold':
        openSmile(R * 0.19, R * 0.17);
        break;
      case 'joy':
        openSmile(R * 0.27, R * 0.28);
        break;
      case 'freeze':
        ctx.beginPath();
        for (let i = 0; i <= 12; i++) {
          const x = -R * 0.2 + (i / 12) * R * 0.4;
          const y = my + Math.sin(i * 1.55 + time * 26) * R * 0.032;
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.stroke();
        break;
      case 'full':
        arc(0, my + R * 0.1, R * 0.12, Math.PI * 1.22, Math.PI * 1.78);
        break;
      case 'tired':
        oMouth(R * 0.07, R * 0.08, my + R * 0.02);
        break;
      case 'sad':
        arc(0, my + R * 0.17, R * 0.17, Math.PI * 1.25, Math.PI * 1.75);
        break;
      default:
        arc(0, my - R * 0.11, R * 0.17, Math.PI * 0.25, Math.PI * 0.75);
    }
    ctx.restore();
  }

  // Tropfen mit Schweif umkreisen die Wasserkugel
  function drawOrbit(ctx, m, s, ox, oy, time) {
    const carry = anim.carry;
    if (carry < 0.06) return;
    const bx = (m.x + anim.ballDx) * s + ox;
    const by = (m.y + anim.ballDy) * s + oy;
    const base = anim.ballR * s;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < 11; i++) {
      const a = time * (1.1 + 0.22 * (i % 3)) + i * 2.399;
      const r = base * (1.2 + 0.1 * (i % 4) + 0.05 * Math.sin(time * 2.3 + i * 1.7));
      const size = Math.max(1.5, s * (0.28 + 0.13 * ((i * 7) % 4)));
      const tail = 0.3 + 0.08 * (i % 3);
      ctx.strokeStyle = COLORS.pull;
      for (let k = 0; k < 3; k++) {
        ctx.globalAlpha = carry * (0.5 - k * 0.14);
        ctx.lineWidth = size * (1.2 - k * 0.3);
        ctx.beginPath();
        ctx.arc(bx, by, r, a - tail * ((k + 1) / 3), a - tail * (k / 3));
        ctx.stroke();
      }
      const x = bx + Math.cos(a) * r;
      const y = by + Math.sin(a) * r;
      drawGlow(ctx, COLORS.water, x, y, size * 3.2, 0.7 * carry);
      ctx.globalAlpha = carry;
      ctx.fillStyle = COLORS.foam;
      ctx.beginPath();
      ctx.arc(x, y, size * 0.6, 0, TAU);
      ctx.fill();
    }
    // ein paar Bläschen steigen im Inneren
    ctx.strokeStyle = COLORS.foam;
    ctx.lineWidth = Math.max(0.8, s * 0.14);
    for (let i = 0; i < 6; i++) {
      const rise = (time * (0.22 + 0.03 * i) + i * 0.37) % 1;
      const px = bx + Math.sin(i * 2.7 + time * 0.7) * base * 0.55;
      const py = by + base * (0.7 - rise * 1.35);
      ctx.globalAlpha = carry * 0.65 * Math.sin(Math.PI * rise);
      ctx.beginPath();
      ctx.arc(px, py, s * (0.28 + 0.12 * (i % 3)), 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Füllstand als Bogen unter dem Mond
  function drawGauge(ctx, sx, sy, R, m, time) {
    let value;
    let color;
    if (m.tool === 'frost') {
      value = clamp(m.frost, 0, 1);
      color = value < 0.2 ? '#ff9fb0' : COLORS.frost;
    } else if (m.tool === 'cloud') {
      value = anim.fill;
      color = value > 0.985 ? COLORS.gold : COLORS.water;
    } else return;
    const radius = R * 1.72 + 3;
    const from = Math.PI * 0.2;
    const to = Math.PI * 0.8;
    const width = clamp(R * 0.2, 4.5, 7);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(9,11,38,0.7)';
    ctx.lineWidth = width + 3.5;
    ctx.beginPath();
    ctx.arc(sx, sy, radius, from, to);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(sx, sy, radius, from, to);
    ctx.stroke();
    if (value > 0.005) {
      // füllt von links nach rechts
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(sx, sy, radius, to - (to - from) * value, to);
      ctx.stroke();
      const a = to - (to - from) * value;
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, color, sx + Math.cos(a) * radius, sy + Math.sin(a) * radius, width * 2.2, 0.7 + 0.2 * Math.sin(time * 5));
      ctx.globalCompositeOperation = 'source-over';
    }
    // kleines Zeichen am linken Ende
    const ix = sx + Math.cos(to + 0.2) * radius;
    const iy = sy + Math.sin(to + 0.2) * radius;
    if (m.tool === 'frost') {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      flake(ctx, ix, iy, width * 1.05, 0);
    } else {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(ix, iy - width * 1.2);
      ctx.bezierCurveTo(ix + width * 0.3, iy - width * 0.6, ix + width * 0.8, iy - width * 0.1, ix + width * 0.8, iy + width * 0.25);
      ctx.arc(ix, iy + width * 0.25, width * 0.8, 0, Math.PI);
      ctx.bezierCurveTo(ix - width * 0.8, iy - width * 0.1, ix - width * 0.3, iy - width * 0.6, ix, iy - width * 1.2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawMoon(ctx, camera, moon, time) {
    if (!moon) return;
    const s = camera.scale;
    const dpr = camera.dpr || 1;
    const m = { ...moonState, ...pick(moon) };
    const R = clamp(4.5 * s, 16, 40);
    const sx = m.x * s + camera.ox;
    const sy = m.y * s + camera.oy;

    const key = `${R.toFixed(1)}|${dpr}`;
    if (key !== bodyKey) {
      bodyKey = key;
      body = { warm: paintBody(R, dpr, false), frost: paintBody(R, dpr, true) };
    }

    drawReach(ctx, m, sx, sy, s, time);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Schweif beim schnellen Flug
    const speed = Math.hypot(m.vx, m.vy);
    if (speed > 10) {
      const strength = Math.min(1, (speed - 10) / 50);
      anim.trail.forEach((point, i) => {
        const k = (i + 1) / anim.trail.length;
        drawGlow(ctx, anim.frosty > 0.5 ? COLORS.frost : COLORS.cream, point.x * s + camera.ox, point.y * s + camera.oy, R * (0.4 + k * 0.75), k * k * 0.16 * strength * (1 - anim.carry));
      });
    }
    // Aura
    const aura = anim.frosty > 0.5 ? COLORS.frost : m.tool === 'cloud' ? COLORS.cloud : m.tool === 'tide' && m.action < 0 ? COLORS.push : '#ffe7b0';
    const pulse = 1 + Math.sin(time * 1.8) * 0.04 + anim.activity * 0.1;
    const calm = 1 - 0.9 * anim.carry; // warmes Licht würde die Wasserkugel ausbleichen
    drawGlow(ctx, aura, sx, sy, R * 2.9 * pulse, (0.34 + anim.activity * 0.18) * calm);
    drawGlow(ctx, aura, sx, sy, R * 1.6 * pulse, 0.28 * calm);
    ctx.restore();
    // Mit voller Kugel wird der Mond klein wie eine Perle darin.
    const pearl = lerp(1, clamp(10.5 / R, 0.56, 0.8), anim.carry);

    // Gestalt: Dehnung in Flugrichtung, Wippen, Dicksein
    const stretch = 1 + Math.min(0.17, speed / 420);
    const dir = Math.atan2(m.vy, m.vx);
    const bounce = Math.sin(anim.pop * Math.PI) * 0.09 + Math.sin(anim.toolPop * Math.PI) * 0.12;
    const chubby = anim.cloudiness * anim.fill;
    const strain = anim.mood === 'strain' ? Math.sin(time * 22) * 0.025 * (m.power || 1) : 0;
    const breathe = anim.mood === 'sleep' ? Math.sin(time * 2.2) * 0.025 : 0;
    const bob = Math.sin(time * 2.1) * Math.min(1.6, R * 0.05);

    ctx.save();
    ctx.translate(sx, sy + bob);
    if (speed > 2) {
      ctx.rotate(dir);
      ctx.scale(stretch, 1 / stretch);
      ctx.rotate(-dir);
    }
    ctx.rotate(anim.tilt);
    ctx.scale(pearl * (1 + chubby * 0.17 + bounce + strain + breathe), pearl * (1 + chubby * 0.04 - bounce * 0.5 - strain + breathe));

    drawCloud(ctx, R, CLOUD_BACK, time, true);

    const warm = body.warm;
    ctx.drawImage(warm.canvas, -warm.size / 2, -warm.size / 2, warm.size, warm.size);
    if (anim.frosty > 0.02) {
      ctx.globalAlpha = anim.frosty;
      ctx.drawImage(body.frost.canvas, -warm.size / 2, -warm.size / 2, warm.size, warm.size);
      ctx.globalAlpha = 1;
    }

    drawFace(ctx, R, time);
    if (anim.carry > 0.02) {
      // Wasser spiegelt sich im Rand: der Mond steckt mitten in der Kugel
      const wet = ctx.createRadialGradient(0, 0, R * 0.45, 0, 0, R);
      wet.addColorStop(0, hexA(COLORS.water, 0));
      wet.addColorStop(1, hexA(COLORS.water, 0.6 * anim.carry));
      ctx.fillStyle = wet;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.fill();
    }

    if (m.tool === 'tide') drawCap(ctx, R, time, m);
    else if (m.tool === 'frost') drawFrostGear(ctx, R, time, m);
    drawCloud(ctx, R, CLOUD_FRONT, time, false);
    ctx.restore();

    drawOrbit(ctx, m, s, camera.ox, camera.oy, time);
    drawGauge(ctx, sx, sy + bob, R, m, time);
  }

  // nur die bekannten Felder übernehmen (Getter des Mondobjekts eingeschlossen)
  function pick(moon) {
    const out = {};
    for (const key of Object.keys(moonState)) if (moon[key] !== undefined) out[key] = moon[key];
    return out;
  }

  return { reset, event, update, draw, drawMoon };
}
