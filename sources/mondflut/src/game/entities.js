// Wesen & Ziele von MONDFLUT. Jede Mechanik läuft über das Wasser.
// Einheiten: Weltkoordinaten = Zellen. "need" und "hp" zählen Wasserpartikel (≈ 4 je Zelle²).
// Läuft ohne DOM; nur draw() braucht einen 2D-Kontext.
import { CX, CY, PLANET_R, SKY_R, GRAVITY } from '../config.js';
import { MAT, polar, angleOf, radiusOf } from '../sim/terrain.js';

const TAU = Math.PI * 2;
const HALF_PI = Math.PI / 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (t) => t * t * (3 - 2 * t);
const INK = '#1b1238';

// Alle Schwellenwerte an einer Stelle.
export const TUNING = {
  garden: { need: 150, rate: 80, radius: 3.4 },
  fire: { needHouse: 160, needTree: 120, rate: 100, radius: 3.9, recover: 0.035, grace: 2 },
  house: { floodCount: 50, floodSeconds: 3, dryRecover: 4, need: 50, burnSeconds: 25 },
  cistern: { need: 600, radius: 8, hold: 3 },
  boat: { r: 2.6, density: 0.45, pullWet: 0.45, pullDry: 0.04 },
  whale: { r: 4.6, density: 0.72, pullWet: 0.35, pullDry: 0 },
  duck: { r: 1.15, density: 0.3, pull: 0.5 },
  harbor: { hold: 1.5, radiusBoat: 7, radiusWhale: 9 },
  shard: { radius: 1.8, touch: 2 },
  wheel: { radius: 4.5, seconds: 2.5, minSpeed: 2.5, noise: 90, full: 460, decay: 0.04 },
  vent: { need: 320, rate: 110, radius: 3.9, recover: 0.03, grace: 2, cap: 2.6 },
  // soak: so viele „Partikelsekunden“ schnelles Wasser hält er aus. Ein Wurf oder eine fallende Kugel bringt das
  // auf einen Schlag, Regen muss knapp eine Sekunde lang treffen.
  drinker: { r: 1.7, speed: 3, capacity: 190, sip: 5, gulp: 140, engulf: 55, impactSpeed: 13, soak: 8 },
  meteors: { every: 7, need: 14, gravity: 11, warn: 1.5 },
  ember: { need: 6, gravity: 20 },
  wyrm: {
    hp: 2400, segments: 14, spacing: 2.35, headR: 3.7,
    speed: [8.5, 11, 12.5],
    volleys: 8, // so viele wuchtige Treffer hält er aus; nach jedem flieht er dampfend
    flee: 3, turn: 1.5, drink: [95, 130, 165],
  },
};

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ───────────────────────────── Zeichenhilfen ─────────────────────────────

function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  if (fill) ctx.fillStyle = fill;
  ctx.fill();
}

function oval(ctx, x, y, rx, ry, fill, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  if (fill) ctx.fillStyle = fill;
  ctx.fill();
}

function poly(ctx, pts, fill, stroke, width = 0.2) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function line(ctx, x1, y1, x2, y2, color, width) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function box(ctx, x, y, w, h, radius, fill, stroke, width = 0.2) {
  const r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

// Weicher additiver Lichtschein.
function glow(ctx, x, y, r, rgb, alpha) {
  if (alpha <= 0.01 || r <= 0.05) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(0.45, `rgba(${rgb},${alpha * 0.4})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  const op = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  circle(ctx, x, y, r, g);
  ctx.globalCompositeOperation = op;
}

// Dreilagige, züngelnde Flamme; (x, y) = Fußpunkt, "oben" ist -y.
function flame(ctx, x, y, w, h, time, seed) {
  const layers = [
    ['rgba(255,82,28,0.88)', 1],
    ['rgba(255,158,40,0.95)', 0.68],
    ['rgba(255,232,130,0.98)', 0.38],
  ];
  for (let i = 0; i < layers.length; i++) {
    const s = layers[i][1];
    const flick = Math.sin(time * (9 + i * 2.3) + seed * 7 + i) * 0.5 + Math.sin(time * 13.7 + seed * 3) * 0.3;
    const hw = (w / 2) * s;
    const hh = h * s * (1 + flick * 0.16);
    const sway = flick * w * 0.22;
    ctx.beginPath();
    ctx.moveTo(x - hw, y);
    ctx.bezierCurveTo(x - hw * 1.25, y - hh * 0.45, x + sway * 0.2, y - hh * 0.5, x + sway, y - hh);
    ctx.bezierCurveTo(x + hw * 0.35, y - hh * 0.55, x + hw * 1.3, y - hh * 0.45, x + hw, y);
    ctx.quadraticCurveTo(x, y + hw * 0.55, x - hw, y);
    ctx.fillStyle = layers[i][0];
    ctx.fill();
  }
}

// Kleine Symbole in Einheitsgröße (Radius 1), aufrecht zum Bildschirm.
function icon(ctx, name, x, y, s, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (name === 'drop') {
    ctx.moveTo(0, -0.85);
    ctx.bezierCurveTo(0.25, -0.4, 0.62, -0.05, 0.62, 0.28);
    ctx.arc(0, 0.28, 0.62, 0, Math.PI);
    ctx.bezierCurveTo(-0.62, -0.05, -0.25, -0.4, 0, -0.85);
    ctx.fill();
    oval(ctx, -0.24, 0.28, 0.12, 0.22, 'rgba(255,255,255,0.75)', 0.4);
  } else if (name === 'check') {
    ctx.lineWidth = 0.32;
    ctx.moveTo(-0.6, 0.02);
    ctx.lineTo(-0.15, 0.48);
    ctx.lineTo(0.65, -0.45);
    ctx.stroke();
  } else if (name === 'bolt') {
    poly(ctx, [0.15, -0.9, -0.5, 0.12, -0.05, 0.12, -0.2, 0.9, 0.52, -0.18, 0.06, -0.18], color);
  } else if (name === 'boat') {
    poly(ctx, [-0.85, 0.15, 0.85, 0.15, 0.52, 0.65, -0.52, 0.65], color);
    poly(ctx, [0.05, -0.85, 0.62, -0.05, 0.05, -0.05], color);
    line(ctx, -0.05, -0.85, -0.05, 0.15, color, 0.16);
  } else if (name === 'whale') {
    ctx.moveTo(0.85, 0.12);
    ctx.bezierCurveTo(0.8, -0.55, -0.15, -0.55, -0.45, 0.05);
    ctx.quadraticCurveTo(-0.6, 0.05, -0.65, -0.3);
    ctx.lineTo(-0.9, -0.55);
    ctx.lineTo(-0.68, -0.34);
    ctx.lineTo(-0.4, -0.5);
    ctx.quadraticCurveTo(-0.5, 0.65, 0.25, 0.6);
    ctx.quadraticCurveTo(0.8, 0.55, 0.85, 0.12);
    ctx.fill();
    line(ctx, 0.2, -0.45, 0.05, -0.85, color, 0.13);
    line(ctx, 0.22, -0.45, 0.45, -0.82, color, 0.13);
  } else if (name === 'wheel') {
    ctx.lineWidth = 0.18;
    ctx.arc(0, 0, 0.6, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4;
      line(ctx, -Math.cos(a) * 0.82, -Math.sin(a) * 0.82, Math.cos(a) * 0.82, Math.sin(a) * 0.82, color, 0.15);
    }
  }
  ctx.restore();
}

// Fortschrittsring mit Symbol. px = Zellen je CSS-Pixel (für eine Mindestgröße auf dem Handy).
function progressRing(ctx, x, y, px, value, color, name, alpha = 1, base = 2.1) {
  const R = Math.max(base, 11 * px);
  ctx.save();
  ctx.globalAlpha *= alpha;
  circle(ctx, x, y, R * 1.12, 'rgba(10,12,38,0.78)');
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, R * 0.86, 0, TAU);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = R * 0.24;
  ctx.stroke();
  if (value > 0.004) {
    ctx.beginPath();
    ctx.arc(x, y, R * 0.86, -HALF_PI, -HALF_PI + TAU * clamp(value, 0, 1));
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  icon(ctx, name, x, y, R * 0.55, color);
  ctx.restore();
}

// Lokales Koordinatensystem: Ursprung am Punkt, -y zeigt vom Planeten weg.
function local(ctx, x, y, angle, tilt = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + HALF_PI + tilt);
}

// Häuschen (Fußpunkt im Ursprung). state: lit 0..1, charred 0..1.
function drawCottage(ctx, time, seed, lit, charred) {
  const walls = ['#f2d6b3', '#e9b9c4', '#bcd3ea', '#d9e6b8'][Math.floor(seed * 4) % 4];
  const roofs = ['#c8505a', '#3f7f93', '#8a5aa8', '#c97a3a'][Math.floor(seed * 13) % 4];
  // Sockel aus Steinen, reicht in den Boden (Hänge)
  box(ctx, -2.6, -0.45, 5.2, 1.5, 0.5, '#4d4668');
  for (let i = 0; i < 4; i++) oval(ctx, -1.95 + i * 1.3, 0.05, 0.6, 0.34, '#6a628a');
  // Schornstein
  box(ctx, 0.85, -5.9, 0.9, 1.9, 0.15, charred > 0.5 ? '#2c2430' : '#8a5560', INK, 0.16);
  box(ctx, -2.2, -3.8, 4.4, 3.5, 0.35, walls, INK, 0.22);
  if (charred > 0) box(ctx, -2.2, -3.8, 4.4, 3.5, 0.35, `rgba(28,18,26,${charred * 0.62})`);
  poly(ctx, [-2.95, -3.45, 0, -6.1, 2.95, -3.45], charred > 0.6 ? '#3a2b35' : roofs, INK, 0.24);
  for (let i = 1; i < 3; i++) {
    const w = 2.95 * (1 - i * 0.3);
    line(ctx, -w, -3.45 - i * 0.8, w, -3.45 - i * 0.8, 'rgba(27,18,56,0.28)', 0.13);
  }
  // Tür
  ctx.beginPath();
  ctx.moveTo(-0.65, -0.35);
  ctx.lineTo(-0.65, -1.75);
  ctx.arc(0, -1.75, 0.65, Math.PI, 0);
  ctx.lineTo(0.65, -0.35);
  ctx.fillStyle = '#5c3a48';
  ctx.fill();
  circle(ctx, 0.33, -1.15, 0.12, '#ffd37a');
  // Warme Fenster
  const flicker = 0.9 + 0.1 * Math.sin(time * 5 + seed * 40) * Math.sin(time * 3.1 + seed * 9);
  for (const wx of [-1.5, 1.5]) {
    if (lit > 0.02) glow(ctx, wx, -2.1, 2.4, '255,190,90', 0.5 * lit * flicker);
    box(ctx, wx - 0.55, -2.65, 1.1, 1.1, 0.2, '#2a2650', INK, 0.18);
    if (lit > 0.02) {
      ctx.save();
      ctx.globalAlpha *= lit * flicker;
      box(ctx, wx - 0.45, -2.55, 0.9, 0.9, 0.14, '#ffd877');
      ctx.restore();
    }
    line(ctx, wx, -2.55, wx, -1.65, '#6b4a50', 0.12);
    line(ctx, wx - 0.45, -2.1, wx + 0.45, -2.1, '#6b4a50', 0.12);
  }
  circle(ctx, 0, -4.4, 0.45, lit > 0.3 ? '#ffe6a0' : '#2a2650');
}

function chimneySmoke(ctx, time, seed) {
  for (let i = 0; i < 3; i++) {
    const f = (time * 0.28 + i / 3 + seed) % 1;
    circle(ctx, 1.3 + Math.sin(f * 5 + seed * 6) * 0.5 + f * 1.1, -6.2 - f * 3.2, 0.28 + f * 0.65,
      `rgba(205,200,235,${0.3 * (1 - f)})`);
  }
}

// ───────────────────────────── Basisklasse ─────────────────────────────

class Entity {
  constructor(world, spec) {
    this.world = world;
    this.spec = spec;
    this.type = spec.type;
    this.angle = spec.angle ?? 0;
    this.anchored = spec.r === undefined;
    this.r = spec.r ?? world.surface(this.angle);
    this.seed = world.rng();
    this.t = 0;
    this.done = false;
    this.doneAt = -1;
    this.goalKey = null;
    this._acc = 0;
    this.place();
  }

  place() {
    const p = polar(this.angle, this.r);
    this.x = p.x;
    this.y = p.y;
  }

  // Gelände hat sich geändert (Basalt, Aushub): neu auf den Boden stellen.
  reanchor() {
    if (!this.anchored) return;
    this.r = this.world.surface(this.angle);
    this.place();
  }

  // Punkt in Höhe h über dem Fußpunkt (radial).
  up(h) {
    return polar(this.angle, this.r + h);
  }

  complete() {
    this.done = true;
    this.doneAt = this.world.time;
  }

  // Fortschritt 0..1 für die Zielanzeige.
  get progress() {
    return this.done ? 1 : 0;
  }

  // Noch zu verbrauchende Wassermenge (für die Niederlagen-Prüfung).
  get waterNeed() {
    return 0;
  }

  detail() {
    return `${Math.round(this.progress * 100)} %`;
  }

  update() {}
  draw() {}
  drawOver() {}

  // Ring über dem Objekt; nach Erfüllung kurz ein Haken, der ausblendet.
  ringAt(ctx, px, h, color, name) {
    const p = this.up(h);
    if (!this.done) {
      progressRing(ctx, p.x, p.y, px, this.progress, color, name);
      return;
    }
    const age = this.world.time - this.doneAt;
    if (age < 3) progressRing(ctx, p.x, p.y, px, 1, '#9dffb0', 'check', clamp(3 - age, 0, 1));
  }
}

// ───────────────────────────── Garten ─────────────────────────────

class Garden extends Entity {
  constructor(world, spec) {
    super(world, spec);
    this.goalKey = 'garden';
    this.need = spec.need ?? TUNING.garden.need;
    this.water = 0;
    this.wetGlow = 0;
  }

  get progress() {
    return this.done ? 1 : clamp(this.water / this.need, 0, 1);
  }

  get waterNeed() {
    return this.done ? 0 : this.need - this.water;
  }

  scorch() {
    if (this.done) return;
    this.water *= 0.4;
    this.world.sparks(this.up(1.5), 12);
  }

  update(dt) {
    this.wetGlow = Math.max(0, this.wetGlow - dt * 2);
    if (this.done) return;
    const w = this.world;
    const p = this.up(1.3);
    w.thaw(this, p.x, p.y, TUNING.garden.radius, dt);
    const n = w.drain(this, p.x, p.y, TUNING.garden.radius, TUNING.garden.rate, dt);
    if (n > 0) {
      this.water += n;
      this.wetGlow = 1;
      if (w.rng() < n * 0.12) w.spawn('drop', this.up(0.5 + w.rng()), { tangent: (w.rng() - 0.5) * 6, rise: 2 + w.rng() * 3, life: 0.5, size: 0.28 });
    }
    if (this.water >= this.need) {
      this.water = this.need;
      this.complete();
      w.emit('bloom', { x: p.x, y: p.y });
      for (let i = 0; i < 26; i++) {
        w.spawn('petal', this.up(2.5), { tangent: (w.rng() - 0.5) * 12, rise: 3 + w.rng() * 8, life: 1.2 + w.rng(), size: 0.4, color: ['#ff9ec4', '#ffe27a', '#c9a6ff', '#ffffff'][i % 4] });
      }
    }
  }

  draw(ctx, time) {
    const g = this.done ? 1 : this.progress;
    const bloom = this.done ? ease(clamp((this.world.time - this.doneAt) / 0.9, 0, 1)) : 0;
    local(ctx, this.x, this.y, this.angle);
    if (this.done) glow(ctx, 0, -2.4, 6.5, '150,255,190', 0.16 + 0.04 * Math.sin(time * 2));
    // Holzbeet
    box(ctx, -3.7, -1.05, 7.4, 1.7, 0.35, '#8c5a45', INK, 0.2);
    for (let i = -2; i <= 2; i += 2) box(ctx, i * 1.55 - 0.25, -1.3, 0.5, 1.9, 0.2, '#b57c55', INK, 0.14);
    box(ctx, -3.35, -1.3, 6.7, 0.5, 0.25, g > 0.15 ? '#3a2436' : '#8a6650');
    const petals = ['#ff8fb8', '#ffd76a', '#b79bff', '#ff9d6b', '#8fe3ff'];
    for (let i = 0; i < 5; i++) {
      const bx = -2.7 + i * 1.35;
      const wob = Math.sin(time * 1.8 + i * 1.7 + this.seed * 9);
      const grow = clamp(g * 1.35 - ((i * 0.37 + this.seed) % 1) * 0.3, 0, 1);
      const h = 1.1 + grow * (2 + ((i * 7) % 3) * 0.55);
      const droop = (1 - grow) * (i % 2 ? 1.1 : -1.1);
      const tx = bx + droop + wob * 0.18 * grow;
      const ty = -1.2 - h + Math.abs(droop) * 0.55;
      const green = grow < 0.2 ? '#d9b46a' : grow < 0.5 ? '#a8c45e' : '#4fc27a';
      ctx.beginPath();
      ctx.moveTo(bx, -1.1);
      ctx.quadraticCurveTo(bx - droop * 0.1, -1.2 - h * 0.85, tx, ty);
      ctx.strokeStyle = green;
      ctx.lineWidth = 0.28;
      ctx.stroke();
      oval(ctx, bx - 0.4, -1.2 - h * 0.35, 0.5, 0.2, green, -0.5 + wob * 0.15);
      oval(ctx, bx + 0.4, -1.2 - h * 0.55, 0.5, 0.2, green, 0.5 + wob * 0.15);
      if (bloom > 0) {
        const pr = 0.5 * bloom;
        for (let k = 0; k < 6; k++) {
          const a = (k * TAU) / 6 + time * 0.25 * (i % 2 ? 1 : -1);
          oval(ctx, tx + Math.cos(a) * pr, ty + Math.sin(a) * pr, pr * 0.85, pr * 0.55, petals[i], a);
        }
        circle(ctx, tx, ty, 0.32 * bloom, '#fff2a8');
      } else if (grow > 0.45) {
        oval(ctx, tx, ty - 0.15, 0.34 * grow, 0.48 * grow, petals[i]);
        oval(ctx, tx, ty + 0.15, 0.3 * grow, 0.2 * grow, green);
      } else {
        // welke, hängende Knospe
        oval(ctx, tx, ty + 0.2, 0.3, 0.45, '#b98a5a', droop * 0.4);
      }
    }
    if (this.wetGlow > 0) glow(ctx, 0, -1.5, 5, '90,230,230', 0.3 * this.wetGlow);
    if (bloom >= 1) {
      // Schmetterling
      const a = time * 0.9 + this.seed * 6;
      const bx = Math.cos(a) * 3.6;
      const by = -5.4 + Math.sin(a * 2.3) * 1.1;
      const flap = Math.abs(Math.sin(time * 14));
      oval(ctx, bx - 0.4 * flap, by, 0.5 * flap + 0.08, 0.42, '#ffc2e0', -0.4);
      oval(ctx, bx + 0.4 * flap, by, 0.5 * flap + 0.08, 0.42, '#ffc2e0', 0.4);
      line(ctx, bx, by - 0.35, bx, by + 0.35, INK, 0.16);
    }
    ctx.restore();
  }

  drawOver(ctx, time, px) {
    this.ringAt(ctx, px, 7.4, '#6ee9e0', 'drop');
  }
}

// ───────────────────────────── Brand ─────────────────────────────

class Fire extends Entity {
  constructor(world, spec) {
    super(world, spec);
    this.goalKey = 'fire';
    this.kind = spec.kind === 'tree' ? 'tree' : 'house';
    this.need = spec.need ?? (this.kind === 'tree' ? TUNING.fire.needTree : TUNING.fire.needHouse);
    this.heat = 1;
    this.dry = 99;
  }

  get progress() {
    return this.done ? 1 : clamp(1 - this.heat, 0, 1);
  }

  get waterNeed() {
    return this.done ? 0 : this.heat * this.need;
  }

  update(dt) {
    const w = this.world;
    this.dry += dt;
    if (this.done) return;
    const T = TUNING.fire;
    const p = this.up(2.8);
    w.thaw(this, p.x, p.y, T.radius, dt); // Hitze schmilzt Eis, das Schmelzwasser löscht
    const n = w.drain(this, p.x, p.y, T.radius, T.rate, dt);
    if (n > 0) {
      this.heat -= n / this.need;
      this.dry = 0;
      w.steam(this.up(1.5 + w.rng() * 3), Math.min(3, n), 1.8);
      w.emitThrottled(this, 'douse', { x: p.x, y: p.y }, 0.3);
      w.emitThrottled(w, 'steam', { x: p.x, y: p.y }, 0.4);
    } else if (this.dry > T.grace) {
      this.heat = Math.min(1, this.heat + T.recover * dt);
    }
    if (this.heat <= 0) {
      this.heat = 0;
      this.complete();
      w.emit('extinguished', { x: p.x, y: p.y });
      w.steam(p, 18, 3);
    } else if (w.rng() < dt * 5 * this.heat) {
      w.spawn('spark', this.up(3 + w.rng() * 3), { tangent: (w.rng() - 0.5) * 4, rise: 5 + w.rng() * 6, life: 0.7 + w.rng() * 0.6, size: 0.2 });
    }
  }

  drawTree(ctx, time, revive) {
    poly(ctx, [-0.9, 0.7, -0.45, -2, -0.55, -4.4, 0.55, -4.4, 0.45, -2, 1, 0.7], '#7a4a3a', INK, 0.2);
    line(ctx, 0, -2.6, -1.7, -4.4, '#7a4a3a', 0.5);
    line(ctx, 0, -3.2, 1.8, -5, '#7a4a3a', 0.45);
    const burn = this.done ? 1 - revive : 1;
    const blobs = [[-2, -5, 1.9], [2, -5.3, 1.8], [0, -4.7, 2.1], [-1, -6.7, 1.9], [1.2, -6.9, 1.8], [0, -7.9, 1.5]];
    const sway = Math.sin(time * 1.3 + this.seed * 8) * 0.12;
    for (const [bx, by, br] of blobs) circle(ctx, bx + sway, by, br + 0.2, INK);
    for (let i = 0; i < blobs.length; i++) {
      const [bx, by, br] = blobs[i];
      circle(ctx, bx + sway, by, br, burn > 0.5 ? (i % 2 ? '#6e3b2e' : '#52302e') : i % 2 ? '#4aa86a' : '#5fc07a');
    }
    if (burn < 1) {
      ctx.save();
      ctx.globalAlpha *= 1 - burn;
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + this.seed * 5;
        circle(ctx, Math.cos(a) * (1 + (i % 3)) * 0.9 + sway, -6 + Math.sin(a) * 1.9, 0.34, i % 2 ? '#ffb7cf' : '#ff6b6b');
      }
      ctx.restore();
    }
  }

  draw(ctx, time) {
    const revive = this.done ? ease(clamp((this.world.time - this.doneAt - 0.6) / 2.2, 0, 1)) : 0;
    local(ctx, this.x, this.y, this.angle);
    if (!this.done) glow(ctx, 0, -4, 10, '255,110,30', 0.2 + this.heat * 0.28 + 0.04 * Math.sin(time * 11 + this.seed * 5));
    if (this.kind === 'tree') this.drawTree(ctx, time, revive);
    else {
      drawCottage(ctx, time, this.seed, this.done ? revive : 0, this.done ? 1 - revive * 0.85 : 0.55);
      if (revive >= 1) chimneySmoke(ctx, time, this.seed);
    }
    if (!this.done) {
      const spots = this.kind === 'tree'
        ? [[-1.9, -5.6, 2.2], [1.9, -5.9, 2.3], [0, -7.2, 3], [0.3, -4.2, 2]]
        : [[-1.7, -3.9, 2], [1.5, -4.2, 2.1], [0, -5.4, 2.7], [-0.4, -1.4, 1.2]];
      const s = 0.35 + 0.65 * this.heat;
      for (let i = 0; i < spots.length; i++) {
        // Bei schwachem Feuer verschwinden die Nebenflammen zuerst
        if (i !== 2 && this.heat < 0.18 * (i + 1)) continue;
        flame(ctx, spots[i][0], spots[i][1], spots[i][2] * s, spots[i][2] * 1.75 * s, time, this.seed + i);
      }
    }
    ctx.restore();
  }

  drawOver(ctx, time, px) {
    this.ringAt(ctx, px, this.kind === 'tree' ? 14 : 12.5, '#6ee9e0', 'drop');
  }
}

// ───────────────────────────── Dorfhaus (Bonus) ─────────────────────────────

class House extends Entity {
  constructor(world, spec) {
    super(world, spec);
    this.state = 'ok'; // ok | drowned | burning | burnt
    this.flood = 0;
    this.dryFor = 0;
    this.heat = 0;
    this.burnTime = 0;
  }

  ignite() {
    if (this.state !== 'ok') return;
    this.state = 'burning';
    this.heat = 1;
    this.burnTime = 0;
    const p = this.up(3);
    this.world.emit('ignite', { x: p.x, y: p.y });
  }

  update(dt) {
    const w = this.world;
    const T = TUNING.house;
    const p = this.up(2.2);
    if (this.state === 'burning') {
      this.burnTime += dt;
      w.thaw(this, p.x, p.y, 3.5, dt);
      const n = w.drain(this, p.x, p.y, 3.6, 80, dt);
      if (n > 0) {
        this.heat -= n / T.need;
        w.steam(this.up(2 + w.rng() * 3), Math.min(3, n), 1.6);
        w.emitThrottled(this, 'douse', { x: p.x, y: p.y }, 0.3);
      }
      if (this.heat <= 0) {
        this.state = 'ok';
        w.emit('extinguished', { x: p.x, y: p.y });
      } else if (this.burnTime > T.burnSeconds) {
        this.state = 'burnt';
        w.steam(p, 8, 2);
      }
      return;
    }
    if (this.state === 'burnt') return;
    const wet = w.sim.countInCircle(p.x, p.y, 2.4) >= T.floodCount;
    this.flood = clamp(this.flood + (wet ? dt : -dt * 1.5), 0, T.floodSeconds);
    this.dryFor = wet ? 0 : this.dryFor + dt;
    if (this.state === 'ok' && this.flood >= T.floodSeconds) {
      this.state = 'drowned';
      w.emit('drown', { x: p.x, y: p.y });
    } else if (this.state === 'drowned' && this.dryFor > T.dryRecover) {
      this.state = 'ok';
      this.flood = 0;
    }
  }

  draw(ctx, time) {
    local(ctx, this.x, this.y, this.angle);
    const lit = this.state === 'ok' ? 1 - 0.5 * (this.flood / TUNING.house.floodSeconds) : 0;
    drawCottage(ctx, time, this.seed, lit, this.state === 'burnt' ? 1 : this.state === 'burning' ? 0.45 : 0);
    if (this.state === 'ok') chimneySmoke(ctx, time, this.seed);
    if (this.state === 'burning') {
      glow(ctx, 0, -4, 8, '255,110,30', 0.4);
      flame(ctx, -1.5, -3.8, 1.8 * (0.4 + this.heat * 0.6), 3.4 * (0.4 + this.heat * 0.6), time, this.seed);
      flame(ctx, 1.3, -4.4, 2 * (0.4 + this.heat * 0.6), 3.8 * (0.4 + this.heat * 0.6), time, this.seed + 1);
    }
    if (this.state === 'drowned') {
      for (let i = 0; i < 5; i++) {
        const f = (time * 0.5 + i * 0.21 + this.seed) % 1;
        ctx.beginPath();
        ctx.arc(-1.8 + i * 0.9 + Math.sin(f * 9) * 0.25, -2 - f * 5, 0.2 + (i % 3) * 0.09, 0, TAU);
        ctx.strokeStyle = `rgba(215,250,255,${0.85 * (1 - f)})`;
        ctx.lineWidth = 0.14;
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

// ───────────────────────────── Zisterne ─────────────────────────────

class Cistern extends Entity {
  constructor(world, spec) {
    super(world, spec);
    this.goalKey = 'cistern';
    this.radius = spec.radius ?? TUNING.cistern.radius;
    if (spec.r === undefined) {
      // Ohne Mittelpunktradius: Kreis sitzt auf dem Boden
      this.anchored = true;
      this.reanchor();
    }
    this.baseNeed = spec.need ?? TUNING.cistern.need;
    this.need = this.baseNeed;
    this.count = 0;
    this.hold = 0;
  }

  reanchor() {
    if (!this.anchored) return;
    this.r = this.world.surface(this.angle) + this.radius * 0.6;
    this.place();
  }

  // Nie mehr verlangen, als in den Kreis passt.
  init() {
    let free = 0;
    for (let y = -this.radius; y <= this.radius; y += 0.5) {
      for (let x = -this.radius; x <= this.radius; x += 0.5) {
        if (x * x + y * y <= this.radius * this.radius && this.world.terrain.dist(this.x + x, this.y + y) > 0) free++;
      }
    }
    this.need = Math.max(1, Math.min(this.baseNeed, Math.floor(free * 0.9)));
  }

  get progress() {
    if (this.done) return 1;
    return clamp(this.count / this.need, 0, 1) * 0.8 + (this.hold / TUNING.cistern.hold) * 0.2;
  }

  get waterNeed() {
    return this.done ? 0 : this.need;
  }

  detail() {
    return `${Math.min(this.count, this.need)} / ${this.need}`;
  }

  update(dt) {
    // Gefrorenes Wasser ist auch Wasser: Was der Frost hier festhält, zählt mit.
    const { sim } = this.world;
    this.count = sim.countInCircle(this.x, this.y, this.radius) + (sim.iceInCircle?.(this.x, this.y, this.radius) ?? 0);
    if (this.done) return;
    const full = this.count >= this.need;
    this.hold = clamp(this.hold + (full ? dt : -dt * 1.5), 0, TUNING.cistern.hold);
    if (this.hold >= TUNING.cistern.hold) {
      this.complete();
      this.world.emit('bloom', { x: this.x, y: this.y });
      this.world.burstStars(this, 30, '#ffe39a');
    }
  }

  draw(ctx, time) {
    const R = this.radius;
    const fill = this.done ? 1 : clamp(this.count / this.need, 0, 1);
    const col = this.done ? '#ffe08a' : fill >= 1 ? '#a8ffcf' : '#6ee9e0';
    ctx.save();
    ctx.translate(this.x, this.y);
    glow(ctx, 0, 0, R * 1.35, this.done ? '255,215,120' : '90,220,235', this.done ? 0.14 : 0.07 + 0.05 * fill);
    ctx.setLineDash([1.2, 1.4]);
    ctx.lineDashOffset = -time * 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.strokeStyle = 'rgba(255,214,130,0.65)';
    ctx.lineWidth = 0.3;
    ctx.stroke();
    ctx.setLineDash([]);
    // Füllanzeige rund um den Kreis, von unten nach oben auf beiden Seiten
    const down = this.angle + Math.PI;
    if (fill > 0.005) {
      ctx.beginPath();
      ctx.arc(0, 0, R + 0.8, down - Math.PI * fill, down + Math.PI * fill);
      ctx.strokeStyle = col;
      ctx.lineWidth = 0.8;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    if (!this.done && this.hold > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, R + 2, this.angle - Math.PI * (this.hold / TUNING.cistern.hold), this.angle + Math.PI * (this.hold / TUNING.cistern.hold));
      ctx.strokeStyle = '#fff3c4';
      ctx.lineWidth = 0.45;
      ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const a = this.angle + Math.PI / 4 + (i * Math.PI) / 2;
      circle(ctx, Math.cos(a) * R, Math.sin(a) * R, 0.75, '#c99a4a');
      circle(ctx, Math.cos(a) * R - 0.2, Math.sin(a) * R - 0.2, 0.28, '#ffe9b0');
    }
    ctx.restore();
  }

  drawOver(ctx, time, px) {
    this.ringAt(ctx, px, this.radius + 4.2, '#6ee9e0', 'drop');
  }
}

// ───────────────────────────── Schwimmer ─────────────────────────────

class Floater extends Entity {
  constructor(world, spec) {
    super(world, spec);
    const T = TUNING[spec.type];
    this.radius = T.r;
    const start = spec.r ?? this.r + T.r * 0.85;
    const p = polar(this.angle, start);
    this.body = { x: p.x, y: p.y, vx: 0, vy: 0, r: T.r, density: T.density, moonPull: T.pull ?? T.pullDry };
    this.x = p.x;
    this.y = p.y;
    this.facing = world.rng() < 0.5 ? -1 : 1;
    this.tilt = 0;
    this.wet = 0;
    this.dryFor = 0;
    this.docked = null;
    this.spoutT = 2 + world.rng() * 3;
    this._tiltTimer = 0;
    this._slope = 0;
  }

  reanchor() {}

  // Auf dem Trockenen: ohne Wasser geht für Boot und Wal nichts voran.
  get stranded() {
    return !this.docked && this.wet < 0.12 && this.dryFor > 0.8;
  }

  // Pulsierender Wassertropfen als Bitte
  drawThirst(ctx, time, px, h) {
    const p = polar(this.angle, this.r + h + Math.sin(time * 3) * 0.4);
    progressRing(ctx, p.x, p.y, px, 0, '#6ee9e0', 'drop', 0.75 + 0.25 * Math.sin(time * 5));
  }

  // Beim Start ggf. auf die Wasseroberfläche setzen. Das Wasser an dieser Stelle wird entfernt, als läge der
  // Körper schon immer dort: schlagartiges Verdrängen würde meterhohe Fontänen und überlaufende Seen erzeugen.
  init() {
    const b = this.body;
    if (this.spec.r === undefined) {
      const base = this.world.surface(this.angle);
      const top = this.world.waterTop(this.angle, base);
      if (top - base > this.radius) {
        const p = polar(this.angle, top - this.radius * (b.density - 0.35));
        b.x = p.x;
        b.y = p.y;
      }
    }
    this.world.sim.removeInCircle(b.x, b.y, b.r + 0.2);
  }

  preStep(dt) {
    const T = TUNING[this.type];
    const b = this.body;
    // Ohne Wasser kann der Mond Boot und Wal nicht mitschleifen
    if (T.pull === undefined) b.moonPull = this.docked ? 0.05 : (b.wet ?? 0) > 0.12 ? T.pullWet : T.pullDry;
    if ((b.grounded ?? false) && (b.wet ?? 0) < 0.15) {
      const k = Math.exp(-dt * 7);
      b.vx *= k;
      b.vy *= k;
    }
    if (this.docked) {
      // Vertäut: sanfte Feder entlang der Küste, radial frei
      const a = angleOf(b.x, b.y);
      const off = wrapAngle(this.docked.angle - a) * radiusOf(b.x, b.y);
      const tx = -Math.sin(a);
      const ty = Math.cos(a);
      const vt = b.vx * tx + b.vy * ty;
      const acc = clamp(off * 5 - vt * 3, -45, 45) * dt;
      b.vx += tx * acc;
      b.vy += ty * acc;
    }
  }

  update(dt) {
    const b = this.body;
    const w = this.world;
    this.x = b.x;
    this.y = b.y;
    this.angle = angleOf(b.x, b.y);
    this.r = radiusOf(b.x, b.y);
    this.wet = b.wet ?? 0;
    this.dryFor = this.wet < 0.12 ? this.dryFor + dt : 0;
    const tx = -Math.sin(this.angle);
    const ty = Math.cos(this.angle);
    const vt = b.vx * tx + b.vy * ty;
    if (Math.abs(vt) > 2.2) this.facing = Math.sign(vt);
    // Neigung aus dem Wasserstand links und rechts
    this._tiltTimer -= dt;
    if (this._tiltTimer <= 0) {
      this._tiltTimer = 0.09;
      const d = this.radius * 1.15;
      const left = w.sim.countInCircle(b.x - tx * d, b.y - ty * d, 1.6);
      const right = w.sim.countInCircle(b.x + tx * d, b.y + ty * d, 1.6);
      this._slope = this.wet > 0.08 ? clamp((left - right) / 45, -0.4, 0.4) : 0;
    }
    this.tilt += (this._slope - this.tilt) * Math.min(1, dt * 5);
    if (this.wet > 0.15 && Math.abs(vt) > 5 && w.rng() < dt * 14) {
      w.spawn('drop', polar(this.angle - (this.facing * this.radius) / this.r, this.r), { tangent: -this.facing * (1 + w.rng() * 3), rise: 3 + w.rng() * 4, life: 0.45, size: 0.25 });
    }
  }
}

class Boat extends Floater {
  drawOver(ctx, time, px) {
    if (this.stranded) this.drawThirst(ctx, time, px, 10);
  }

  draw(ctx, time) {
    const bob = Math.sin(time * 2.1 + this.seed * 7) * (this.wet > 0.1 ? 0.28 : 0);
    const rock = Math.sin(time * 1.5 + this.seed * 3) * (this.wet > 0.1 ? 0.07 : 0);
    local(ctx, this.x, this.y, this.angle, this.tilt + rock);
    ctx.translate(0, bob);
    ctx.scale(this.facing, 1);
    glow(ctx, 0, -2, 7, '255,200,110', 0.14);
    // Mast und Wimpel
    line(ctx, -1.9, -0.4, -1.9, -7.2, '#7a5340', 0.38);
    const wave = Math.sin(time * 6 + this.seed) * 0.35;
    poly(ctx, [-1.9, -7.2, -4.9, -6.5 + wave, -1.9, -5.5], '#ff7d6b', INK, 0.18);
    // Giraffe
    line(ctx, 2.3, -0.8, 3.1, -4.9 + wave * 0.2, '#f5c25a', 1.05);
    oval(ctx, 3.45, -5.2 + wave * 0.2, 1, 0.68, '#f5c25a');
    line(ctx, 3.0, -5.7 + wave * 0.2, 2.9, -6.4 + wave * 0.2, '#a8703a', 0.22);
    line(ctx, 3.6, -5.8 + wave * 0.2, 3.7, -6.4 + wave * 0.2, '#a8703a', 0.22);
    circle(ctx, 3.65, -5.35 + wave * 0.2, 0.18, INK);
    circle(ctx, 2.65, -3, 0.25, '#a8703a');
    circle(ctx, 2.95, -4, 0.2, '#a8703a');
    // Kajüte
    box(ctx, -1.35, -3.1, 3.1, 2.6, 0.35, '#e9c9a0', INK, 0.22);
    poly(ctx, [-1.9, -2.85, 0.2, -4.6, 2.3, -2.85], '#c8505a', INK, 0.22);
    glow(ctx, 0.2, -1.7, 2.2, '255,190,90', 0.55);
    circle(ctx, 0.2, -1.75, 0.65, '#ffd877');
    line(ctx, 0.2, -2.4, 0.2, -1.1, '#8a5a40', 0.13);
    line(ctx, -0.45, -1.75, 0.85, -1.75, '#8a5a40', 0.13);
    // Häschen
    oval(ctx, -2.9, -1.9, 0.2, 0.75, '#fff3ea', -0.25);
    oval(ctx, -2.35, -1.9, 0.2, 0.75, '#fff3ea', 0.2);
    circle(ctx, -2.6, -0.95, 0.72, '#fff3ea');
    circle(ctx, -2.35, -1.05, 0.13, INK);
    // Rumpf
    ctx.beginPath();
    ctx.moveTo(-4.4, -0.8);
    ctx.quadraticCurveTo(0, -0.1, 4.5, -1.1);
    ctx.quadraticCurveTo(3.9, 1.9, 1.6, 2.25);
    ctx.lineTo(-2, 2.25);
    ctx.quadraticCurveTo(-3.9, 1.7, -4.4, -0.8);
    ctx.fillStyle = '#a8674a';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.28;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-3.9, 0.35);
    ctx.quadraticCurveTo(0, 0.95, 4, 0.1);
    ctx.moveTo(-3.1, 1.4);
    ctx.quadraticCurveTo(0, 1.8, 3.1, 1.25);
    ctx.strokeStyle = 'rgba(60,28,30,0.55)';
    ctx.lineWidth = 0.17;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4.4, -0.8);
    ctx.quadraticCurveTo(0, -0.1, 4.5, -1.1);
    ctx.strokeStyle = '#ffd37a';
    ctx.lineWidth = 0.4;
    ctx.stroke();
    // Laterne am Bug
    glow(ctx, 4.5, -1.8, 2, '255,200,100', 0.6 + 0.1 * Math.sin(time * 4));
    circle(ctx, 4.5, -1.7, 0.35, '#ffe9a8');
    ctx.restore();
  }
}

class Whale extends Floater {
  update(dt) {
    super.update(dt);
    const w = this.world;
    this.spoutT -= dt;
    if (this.spoutT < -1.1) this.spoutT = 4 + w.rng() * 3;
    if (this.spoutT < 0 && this.wet > 0.2) {
      // Fontäne (nur Bild, kein echtes Wasser)
      const p = polar(this.angle + (this.facing * 1.8) / this.r, this.r + 3.6);
      for (let i = 0; i < 2; i++) {
        w.spawn('drop', p, { tangent: (w.rng() - 0.5) * 8, rise: 13 + w.rng() * 8, life: 0.8 + w.rng() * 0.3, size: 0.42 });
      }
    }
  }

  draw(ctx, time) {
    const happy = this.wet > 0.15;
    const bob = Math.sin(time * 1.3 + this.seed * 7) * (happy ? 0.35 : 0);
    const flap = Math.sin(time * (happy ? 2.6 : 0.9) + this.seed) * (happy ? 1 : 0.3);
    local(ctx, this.x, this.y, this.angle, this.tilt * 0.8);
    ctx.translate(0, bob);
    ctx.scale(this.facing, 1);
    // Fluke
    ctx.beginPath();
    ctx.moveTo(-5.4, 0);
    ctx.quadraticCurveTo(-7.4, -0.4, -7.8, -2.4 + flap * 0.5);
    ctx.quadraticCurveTo(-9.4, -4.4 + flap, -11, -3.6 + flap);
    ctx.quadraticCurveTo(-9.6, -2.9 + flap, -8.9, -1.7 + flap * 0.6);
    ctx.quadraticCurveTo(-8.8, -0.6 + flap * 0.4, -10, 0.4 + flap * 0.8);
    ctx.quadraticCurveTo(-8, 0.9, -7.2, 0.6);
    ctx.quadraticCurveTo(-6.4, 1.8, -4, 2.4);
    ctx.closePath();
    ctx.fillStyle = '#4a6db0';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.3;
    ctx.stroke();
    // Körper
    const body = () => {
      ctx.beginPath();
      ctx.moveTo(-6, 0.2);
      ctx.bezierCurveTo(-4.4, -3.2, -1.4, -4.7, 1.8, -4.4);
      ctx.bezierCurveTo(5.4, -4.1, 7.1, -1.6, 6.8, 0.8);
      ctx.bezierCurveTo(6.4, 3.4, 3.4, 4.5, 0.4, 4.4);
      ctx.bezierCurveTo(-2.4, 4.3, -4.8, 2.6, -6, 0.2);
    };
    body();
    ctx.fillStyle = '#5b83c9';
    ctx.fill();
    ctx.save();
    body();
    ctx.clip();
    oval(ctx, 2.4, 4.3, 7, 3.1, '#d9e8f7');
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-1.5 + i * 0.4, 2 + i * 0.65);
      ctx.quadraticCurveTo(3, 2.9 + i * 0.65, 7.2, 1.2 + i * 0.7);
      ctx.strokeStyle = 'rgba(91,131,201,0.6)';
      ctx.lineWidth = 0.18;
      ctx.stroke();
    }
    oval(ctx, 0.5, -4.6, 5.5, 1.9, 'rgba(150,190,240,0.45)');
    ctx.restore();
    body();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.32;
    ctx.stroke();
    for (const [sx, sy, sr] of [[3.4, -3, 0.28], [2.4, -3.5, 0.2], [-2.6, -2.2, 0.3]]) circle(ctx, sx, sy, sr, 'rgba(214,232,255,0.6)');
    // Flosse
    ctx.beginPath();
    ctx.moveTo(0.8, 1.4);
    ctx.quadraticCurveTo(0.2, 4.6 + flap * 0.5, -2.4, 4.9 + flap * 0.7);
    ctx.quadraticCurveTo(-1.5, 2.8, -1, 1.7);
    ctx.closePath();
    ctx.fillStyle = '#4a6db0';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.24;
    ctx.stroke();
    // Gesicht
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.36;
    const blink = (time + this.seed * 5) % 4 < 0.14;
    if (this.docked || (happy && blink)) {
      ctx.beginPath();
      ctx.arc(4.2, -0.5, 0.6, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else {
      circle(ctx, 4.2, -0.8, 0.62, INK);
      circle(ctx, 4.4, -1.02, 0.22, '#fff');
      if (!happy) {
        line(ctx, 3.3, -1.7, 4.8, -2.3, INK, 0.28);
        const f = (time * 0.7) % 1;
        oval(ctx, 3.7, 0 + f * 2, 0.24, 0.36, `rgba(160,225,255,${1 - f})`);
      }
    }
    oval(ctx, 3.9, 0.55, 0.9, 0.5, 'rgba(255,150,170,0.55)');
    ctx.beginPath();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.28;
    if (happy) ctx.arc(5.5, 0.1, 1.2, 0.35, 2.1);
    else ctx.arc(5.5, 2.4, 1, Math.PI * 1.2, Math.PI * 1.75);
    ctx.stroke();
    ctx.restore();
  }

  drawOver(ctx, time, px) {
    if (this.stranded) this.drawThirst(ctx, time, px, 8.5);
  }
}

class Duck extends Floater {
  draw(ctx, time) {
    const bob = Math.sin(time * 2.8 + this.seed * 9) * (this.wet > 0.1 ? 0.18 : 0);
    local(ctx, this.x, this.y, this.angle, this.tilt + Math.sin(time * 3.4 + this.seed) * 0.07);
    ctx.translate(0, bob);
    ctx.scale(this.facing * 1.15, 1.15);
    ctx.beginPath();
    ctx.moveTo(-1.5, -0.6);
    ctx.quadraticCurveTo(-0.6, -0.15, 0.4, -0.45);
    ctx.quadraticCurveTo(1.6, -0.2, 1.3, 0.6);
    ctx.quadraticCurveTo(0.8, 1.2, -0.3, 1.15);
    ctx.quadraticCurveTo(-1.4, 1, -1.5, -0.6);
    ctx.fillStyle = '#ffd94f';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.18;
    ctx.stroke();
    oval(ctx, -0.35, 0.3, 0.65, 0.36, '#f5b93a', -0.2);
    circle(ctx, 0.75, -1.05, 0.82, '#ffd94f');
    ctx.beginPath();
    ctx.arc(0.75, -1.05, 0.82, Math.PI * 0.8, Math.PI * 2.25);
    ctx.stroke();
    poly(ctx, [1.45, -1.05, 2.3, -0.8, 1.45, -0.55], '#ff9138', INK, 0.12);
    circle(ctx, 1.05, -1.25, 0.17, INK);
    line(ctx, 0.5, -1.85, 0.2, -2.25, '#ffd94f', 0.2);
    ctx.restore();
  }
}

// ───────────────────────────── Hafen ─────────────────────────────

class Harbor extends Entity {
  constructor(world, spec) {
    super(world, spec);
    this.accepts = spec.accepts === 'whale' ? 'whale' : 'boat';
    this.goalKey = `harbor-${this.accepts}`;
    this.radius = spec.radius ?? (this.accepts === 'whale' ? TUNING.harbor.radiusWhale : TUNING.harbor.radiusBoat);
    this.hold = 0;
    this.level = this.r + 2; // sichtbare Deckhöhe, folgt dem Wasserstand
    this.ground = world.surface(this.angle);
    this._target = this.level;
    this._scan = 0;
    this.guest = null;
  }

  init() {
    this._scanWater();
    this.level = this._target;
  }

  reanchor() {
    super.reanchor();
    this._scan = 0;
  }

  _scanWater() {
    this.ground = this.world.surface(this.angle);
    const from = Math.min(this.ground, this.r);
    const top = this.world.waterTop(this.angle, from);
    // Mit festem r bleibt der Steg in der Nähe der Zielzone, sonst schwimmt er auf dem Wasser
    this._target = this.anchored
      ? Math.max(this.r + 1.6, top + 0.4)
      : clamp(top > from + 1 ? top + 0.4 : this.r, this.r - 3, this.r + 4);
  }

  contains(c) {
    if (!this.anchored) return Math.hypot(c.x - this.x, c.y - this.y) <= this.radius;
    const arc = Math.abs(wrapAngle(c.angle - this.angle)) * c.r;
    const height = c.r - this.r;
    return arc <= this.radius && height > -4 && height < Math.max(this._target - this.r + this.radius, this.radius * 2);
  }

  get progress() {
    return this.done ? 1 : clamp(this.hold / TUNING.harbor.hold, 0, 1);
  }

  detail() {
    if (this.done) return 'angekommen';
    if (this.hold > 0) return 'legt an …';
    return this.world.entities.some((e) => e.type === this.accepts && e.stranded) ? 'braucht Wasser' : 'unterwegs';
  }

  update(dt) {
    this._scan -= dt;
    if (this._scan <= 0) {
      this._scan = 0.25;
      this._scanWater();
    }
    this.level += (this._target - this.level) * Math.min(1, dt * 3);
    if (this.done) return;
    const w = this.world;
    const guest = w.entities.find((e) => e.type === this.accepts && !e.docked && this.contains(e));
    this.guest = guest ?? null;
    this.hold = clamp(this.hold + (guest ? dt : -dt), 0, TUNING.harbor.hold);
    if (guest && this.hold >= TUNING.harbor.hold) {
      this.complete();
      guest.docked = this;
      w.emit('arrive', { x: guest.x, y: guest.y });
      w.burstStars(guest, 34, '#ffe39a');
    }
  }

  draw(ctx, time) {
    const h = this.level - this.r;
    const depth = Math.max(0, this.level - this.ground); // Pfahllänge
    const pulse = 0.5 + 0.5 * Math.sin(time * 3);
    local(ctx, this.x, this.y, this.angle);
    const col = this.done ? '157,255,176' : '255,214,130';
    // Zielzone: genau dort, wo auch geprüft wird
    const zy = this.anchored ? -h - 1.5 : 0;
    const rx = this.radius;
    const ry = this.anchored ? Math.max(4.5, this.radius * 0.7) : this.radius;
    if (!this.done) {
      ctx.setLineDash([1.1, 1.1]);
      ctx.lineDashOffset = -time * 2.4;
      ctx.beginPath();
      ctx.ellipse(0, zy, rx, ry, 0, 0, TAU);
      ctx.strokeStyle = `rgba(${col},${0.55 + 0.3 * pulse})`;
      ctx.lineWidth = 0.34;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    glow(ctx, 0, zy, this.radius * 1.2, col, this.guest ? 0.22 : 0.07 + 0.05 * pulse);
    // Pfahl bis zum Grund
    box(ctx, -0.55, -h - 0.4, 1.1, depth + 1.4, 0.3, '#6d4638', INK, 0.18);
    for (let y = -h + depth - 1.4; y > -h; y -= 2.4) line(ctx, -0.55, y, 0.55, y - 0.4, '#3d2530', 0.2);
    // Schwimmsteg
    box(ctx, -3.6, -h - 0.75, 7.2, 0.95, 0.4, '#b57c55', INK, 0.2);
    for (let i = -2; i <= 2; i++) line(ctx, i * 1.35, -h - 0.7, i * 1.35, -h + 0.15, '#7a4e3c', 0.14);
    for (const bx of [-3.4, 3.4]) {
      circle(ctx, bx, -h, 0.8, bx < 0 ? '#ff7d6b' : '#fff3ea');
      line(ctx, bx - 0.7, -h, bx + 0.7, -h, bx < 0 ? '#fff3ea' : '#ff7d6b', 0.35);
    }
    // Fahne mit Symbol des erwarteten Gasts
    line(ctx, -2.6, -h - 0.6, -2.6, -h - 7.8, '#e9c9a0', 0.35);
    const wave = Math.sin(time * 4 + this.seed * 5) * 0.3;
    ctx.beginPath();
    ctx.moveTo(-2.6, -h - 7.8);
    ctx.quadraticCurveTo(-0.5, -h - 8.4 + wave, 2.2, -h - 7.5 + wave);
    ctx.lineTo(2.2, -h - 3.9 + wave);
    ctx.quadraticCurveTo(-0.5, -h - 4.8 + wave, -2.6, -h - 4.2);
    ctx.closePath();
    ctx.fillStyle = this.done ? '#3fa877' : '#40508f';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.2;
    ctx.stroke();
    icon(ctx, this.accepts, -0.2, -h - 6.1 + wave * 0.6, 1.7, '#fff3c4');
    // Laterne
    glow(ctx, 2.7, -h - 2.6, this.done ? 6 : 3.6, '255,195,95', 0.65);
    line(ctx, 2.7, -h - 0.7, 2.7, -h - 2.2, '#4d3a50', 0.28);
    box(ctx, 2.25, -h - 3.15, 0.9, 1, 0.2, '#ffe29a', INK, 0.16);
    ctx.restore();
  }

  drawOver(ctx, time, px) {
    const h = this.level - this.r + 11.5;
    if (this.done || this.hold > 0) this.ringAt(ctx, px, h, '#ffd37a', this.accepts);
  }
}

// ───────────────────────────── Sternsplitter ─────────────────────────────

class Shard extends Entity {
  constructor(world, spec) {
    super(world, spec);
    if (spec.r === undefined) {
      this.hover = 4;
      this.r += this.hover;
      this.place();
    }
  }

  reanchor() {
    if (!this.anchored) return;
    this.r = this.world.surface(this.angle) + this.hover;
    this.place();
  }

  update() {
    if (this.done) return;
    const w = this.world;
    if (w.sim.countInCircle(this.x, this.y, TUNING.shard.radius) >= TUNING.shard.touch) {
      this.complete();
      w.emit('shard', { x: this.x, y: this.y });
      w.burstStars(this, 22, '#fff0a6');
    }
  }

  draw(ctx, time) {
    const age = this.done ? this.world.time - this.doneAt : 0;
    if (age > 1) return;
    const f = ease(clamp(age, 0, 1));
    const bob = Math.sin(time * 2 + this.seed * 9) * 0.45;
    local(ctx, this.x, this.y, this.angle);
    ctx.translate(0, bob - f * 9);
    const s = (1 + f * 0.8) * (1 - f * f);
    ctx.scale(s, s);
    glow(ctx, 0, 0, 5.5, '255,230,140', 0.55 + 0.15 * Math.sin(time * 4 + this.seed));
    ctx.save();
    ctx.rotate(time * 0.5 + this.seed * 6);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(HALF_PI);
      poly(ctx, [-0.18, 0, 0, -3.5, 0.18, 0], 'rgba(255,244,190,0.35)');
    }
    ctx.restore();
    ctx.rotate(Math.sin(time * 1.4 + this.seed * 4) * 0.25);
    poly(ctx, [0, -2.1, 0.52, -0.52, 1.7, 0, 0.52, 0.52, 0, 2.1, -0.52, 0.52, -1.7, 0, -0.52, -0.52], '#ffe58a', '#b9792e', 0.22);
    poly(ctx, [0, -2.1, 0.52, -0.52, 0, 0], '#fffbe0');
    poly(ctx, [0, 0, -0.52, 0.52, -1.7, 0], '#fffbe0');
    ctx.restore();
  }
}

// ───────────────────────────── Wasserrad & Leuchtturm ─────────────────────────────

class Wheel extends Entity {
  constructor(world, spec) {
    super(world, spec);
    this.id = spec.id;
    this.radius = spec.radius ?? TUNING.wheel.radius;
    this.hubH = this.radius * 0.92;
    if (spec.r === undefined) {
      this.r += this.hubH;
      this.place();
    }
    this.spin = 0;
    this.omega = 0;
    this.charge = 0;
    this.powered = false;
    this.drive = 0;
  }

  reanchor() {
    if (!this.anchored) return;
    this.r = this.world.surface(this.angle) + this.hubH;
    this.place();
  }

  update(dt) {
    const T = TUNING.wheel;
    const w = this.world;
    // Nur bewegtes Wasser treibt an
    const { drive, torque } = w.flowAround(this.x, this.y, this.radius + 0.8, T.minSpeed);
    const strength = clamp((drive - T.noise) / T.full, 0, 1);
    this.drive += (strength - this.drive) * Math.min(1, dt * 6);
    const dir = Math.abs(torque) > 20 ? Math.sign(torque) : Math.sign(this.omega) || 1;
    const targetOmega = dir * (strength * 7 + (this.powered ? 1.4 : 0));
    this.omega += (targetOmega - this.omega) * Math.min(1, dt * (strength > 0.05 ? 4 : 1.2));
    this.spin += this.omega * dt;
    if (!this.powered) {
      const seconds = this.spec.need ?? T.seconds;
      if (strength > 0.04) this.charge += (strength * dt) / seconds;
      else this.charge -= T.decay * dt;
      this.charge = clamp(this.charge, 0, 1);
      if (this.charge >= 1) {
        this.powered = true;
        this.complete();
        w.emit('power', { x: this.x, y: this.y });
        w.burstStars(this, 16, '#9ff6ff');
      }
    }
    if (Math.abs(this.omega) > 2 && w.rng() < dt * Math.abs(this.omega) * 2) {
      const a = w.rng() * TAU;
      w.spawn('drop', { x: this.x + Math.cos(a) * this.radius, y: this.y + Math.sin(a) * this.radius }, { tangent: (w.rng() - 0.5) * 5, rise: 1 + w.rng() * 3, life: 0.4, size: 0.24 });
    }
  }

  draw(ctx, time) {
    const R = this.radius;
    local(ctx, this.x, this.y, this.angle);
    const H = this.hubH + 0.5;
    poly(ctx, [-3, H, -0.55, -0.3, 0.55, -0.3, 3, H, 2.1, H, 0, 1.2, -2.1, H], '#6d4638', INK, 0.2);
    ctx.save();
    ctx.rotate(this.spin);
    for (let i = 0; i < 8; i++) {
      ctx.rotate(TAU / 8);
      line(ctx, 0, 0, 0, -R * 0.86, '#a8704c', 0.42);
      box(ctx, -0.85, -R - 0.25, 1.7, 1.15, 0.25, '#c98f5e', INK, 0.18);
    }
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.78, 0, TAU);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.75;
    ctx.stroke();
    ctx.strokeStyle = '#b57c55';
    ctx.lineWidth = 0.45;
    ctx.stroke();
    ctx.restore();
    circle(ctx, 0, 0, 0.95, INK);
    circle(ctx, 0, 0, 0.72, '#e0b45c');
    // Ladekristall über der Achse
    const c = this.charge;
    line(ctx, 0, -0.8, 0, -R - 1.6, '#4d3a50', 0.35);
    if (c > 0.02) glow(ctx, 0, -R - 2.6, 2 + c * 4, '130,240,255', 0.2 + c * 0.5);
    poly(ctx, [0, -R - 4, 0.85, -R - 2.6, 0, -R - 1.2, -0.85, -R - 2.6], c > 0.99 ? '#d6fdff' : `rgb(${60 + c * 110},${80 + c * 160},${130 + c * 120})`, INK, 0.2);
    ctx.restore();
  }

  drawOver(ctx, time, px) {
    const p = this.up(this.radius + 7);
    if (!this.powered) progressRing(ctx, p.x, p.y, px, this.charge, '#8ff3ff', 'bolt');
    else if (this.world.time - this.doneAt < 2.5) progressRing(ctx, p.x, p.y, px, 1, '#9dffb0', 'check', clamp(2.5 - (this.world.time - this.doneAt), 0, 1));
  }
}

class Lighthouse extends Entity {
  constructor(world, spec) {
    super(world, spec);
    this.goalKey = 'lighthouse';
    this.wheelId = spec.wheel;
    this.lit = false;
    this.delay = 0;
  }

  get wheel() {
    if (!this._wheel) this._wheel = this.world.entities.find((e) => e.type === 'wheel' && e.id === this.wheelId);
    return this._wheel;
  }

  get progress() {
    if (this.done) return 1;
    return this.wheel ? this.wheel.charge * 0.95 : 0;
  }

  update(dt) {
    if (this.lit || !this.wheel?.powered) return;
    this.delay += dt;
    if (this.delay > 0.9) {
      this.lit = true;
      this.complete();
      const p = this.up(11);
      this.world.emit('light', { x: p.x, y: p.y });
      this.world.burstStars({ x: p.x, y: p.y, angle: this.angle }, 30, '#ffe9a0');
    }
  }

  // Leitung vom Rad zum Turm: zeigt ohne Worte, was den Turm versorgt.
  drawCable(ctx, time) {
    const wh = this.wheel;
    if (!wh) return;
    const a0 = wh.angle;
    const diff = wrapAngle(this.angle - a0);
    const rA = wh.r;
    const rB = this.r + 2;
    const lift = 3 + Math.abs(diff) * 5;
    const n = Math.max(8, Math.ceil((Math.abs(diff) * (rA + rB)) / 2 / 2));
    const at = (f) => polar(a0 + diff * f, lerp(rA, rB, f) + Math.sin(Math.PI * f) * lift);
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const p = at(i / n);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.setLineDash([0.5, 1.3]);
    ctx.strokeStyle = this.lit ? 'rgba(255,224,140,0.55)' : 'rgba(150,200,235,0.45)';
    ctx.lineWidth = 0.35;
    ctx.stroke();
    ctx.setLineDash([]);
    const charge = wh.charge;
    if (charge > 0.01) {
      const reach = this.lit ? 1 : wh.powered ? 1 : charge;
      for (let i = 0; i < 5; i++) {
        const f = (time * 0.45 + i / 5) % 1;
        if (f > reach) continue;
        const p = at(f);
        glow(ctx, p.x, p.y, 1.6, this.lit ? '255,220,120' : '130,240,255', 0.8);
        circle(ctx, p.x, p.y, 0.35, '#f4feff');
      }
    }
  }

  draw(ctx, time) {
    this.drawCable(ctx, time);
    local(ctx, this.x, this.y, this.angle);
    const lampY = -11.2;
    if (this.lit) {
      // Zwei kreisende Lichtkegel
      const sweep = Math.cos(time * 1.2 + this.seed * 6);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const s of [1, -1]) {
        const len = 30 * sweep * s;
        const wid = 2 + (1 - Math.abs(sweep)) * 3.5;
        const g = ctx.createLinearGradient(0, lampY, len || 0.1, lampY);
        g.addColorStop(0, 'rgba(255,232,150,0.5)');
        g.addColorStop(1, 'rgba(255,232,150,0)');
        poly(ctx, [0, lampY - 0.5, len, lampY - wid, len, lampY + wid, 0, lampY + 0.5], g);
      }
      ctx.restore();
    }
    for (const [sx, sr] of [[-2.8, 1.3], [-1, 1.7], [1.3, 1.6], [2.9, 1.1]]) oval(ctx, sx, 0.25, sr, sr * 0.7, sx > 0 ? '#5d567e' : '#6f678f');
    poly(ctx, [-2.5, -0.3, -1.55, -9.4, 1.55, -9.4, 2.5, -0.3], '#f3e9dc', INK, 0.25);
    for (let i = 0; i < 2; i++) {
      const y0 = -2.4 - i * 3.9;
      const y1 = y0 - 1.9;
      const w = (y) => lerp(2.5, 1.55, (-y - 0.3) / 9.1);
      poly(ctx, [-w(y0), y0, -w(y1), y1, w(y1), y1, w(y0), y0], '#d9545c');
    }
    poly(ctx, [0.6, -9.4, 1.55, -9.4, 2.5, -0.3, 1.2, -0.3], 'rgba(40,20,70,0.16)');
    ctx.beginPath();
    ctx.moveTo(-0.7, -0.3);
    ctx.lineTo(-0.7, -1.4);
    ctx.arc(0, -1.4, 0.7, Math.PI, 0);
    ctx.lineTo(0.7, -0.3);
    ctx.fillStyle = '#5c3a48';
    ctx.fill();
    for (const wy of [-4.6, -7.4]) {
      glow(ctx, 0, wy, 1.8, '255,190,90', 0.5);
      box(ctx, -0.4, wy - 0.6, 0.8, 1.1, 0.4, '#ffd877', INK, 0.14);
    }
    box(ctx, -2.2, -10.05, 4.4, 0.75, 0.2, '#4a4170', INK, 0.18);
    for (let i = -2; i <= 2; i++) line(ctx, i, -10, i, -10.8, '#4a4170', 0.16);
    box(ctx, -1.25, -12.4, 2.5, 2.4, 0.25, this.lit ? '#fff2ae' : '#34406e', INK, 0.22);
    line(ctx, 0, -12.3, 0, -10.1, this.lit ? '#d9a94a' : '#1f2547', 0.18);
    poly(ctx, [-1.75, -12.35, 0, -14.4, 1.75, -12.35], '#d9545c', INK, 0.22);
    circle(ctx, 0, -14.55, 0.32, '#ffd37a');
    if (this.lit) glow(ctx, 0, lampY, 11, '255,225,130', 0.75);
    ctx.restore();
  }

  drawOver(ctx, time, px) {
    this.ringAt(ctx, px, 17.8, '#8ff3ff', 'wheel');
  }
}

// ───────────────────────────── Lavaschlot ─────────────────────────────

class Vent extends Entity {
  constructor(world, spec) {
    super(world, spec);
    this.goalKey = 'vent';
    this.need = spec.need ?? TUNING.vent.need;
    this.cooled = 0;
    this.dry = 99;
    this.spitT = 2 + world.rng() * 3;
  }

  get progress() {
    return this.done ? 1 : clamp(this.cooled / this.need, 0, 1);
  }

  get waterNeed() {
    return this.done ? 0 : this.need - this.cooled;
  }

  update(dt) {
    const w = this.world;
    this.dry += dt;
    if (this.done) return;
    const T = TUNING.vent;
    const p = this.up(1.8);
    w.thaw(this, p.x, p.y, T.radius, dt);
    const n = w.drain(this, p.x, p.y, T.radius, T.rate, dt);
    if (n > 0) {
      this.cooled += n;
      this.dry = 0;
      w.steam(this.up(2 + w.rng() * 2), Math.min(4, n), 2.2);
      w.emitThrottled(w, 'steam', { x: p.x, y: p.y }, 0.35);
    } else if (this.dry > T.grace) {
      this.cooled = Math.max(0, this.cooled - this.need * T.recover * dt);
    }
    const heat = 1 - this.progress;
    this.spitT -= dt;
    if (this.spitT <= 0 && this.dry > 0.6) {
      this.spitT = 3.5 + w.rng() * 3;
      const q = this.up(4);
      const tx = -Math.sin(this.angle);
      const ty = Math.cos(this.angle);
      const side = (w.rng() - 0.5) * 16;
      const rise = 14 + w.rng() * 7;
      w.addProjectile('ember', q.x, q.y, tx * side + Math.cos(this.angle) * rise, ty * side + Math.sin(this.angle) * rise);
    }
    if (w.rng() < dt * 7 * heat) {
      w.spawn('spark', this.up(3.2), { tangent: (w.rng() - 0.5) * 5, rise: 4 + w.rng() * 7, life: 0.5 + w.rng() * 0.6, size: 0.22 });
    }
    if (this.cooled >= this.need) this.seal();
  }

  // Basalt verschließt den Schlot: neue Geländekuppe, Wasser und Eis darin verdampfen.
  seal() {
    const w = this.world;
    this.cooled = this.need;
    const cap = TUNING.vent.cap;
    const p = this.up(0.2);
    w.sim.melt(p.x, p.y, cap + 0.6);
    w.sim.removeInCircle(p.x, p.y, cap + 0.4);
    this.complete();
    w.steam(this.up(cap + 1), 26, 3.5);
    w.terrain.addCircle(p.x, p.y, cap, MAT.BASALT);
    w.emit('rock', { x: p.x, y: p.y });
    w.emit('steam', { x: p.x, y: p.y });
  }

  draw(ctx, time) {
    local(ctx, this.x, this.y, this.angle);
    if (this.done) {
      // Erkaltete Basaltsäulen auf der neuen Kuppe
      for (const [bx, h, bw] of [[-2.6, 1.9, 1.5], [-1.1, 3.7, 1.65], [0.65, 2.8, 1.6], [2.2, 1.5, 1.45]]) {
        box(ctx, bx - bw / 2, -h, bw, h + 0.9, 0.2, '#524d6e', INK, 0.24);
        box(ctx, bx - bw / 2 + 0.15, -h + 0.2, bw * 0.28, h, 0.15, '#6a648a');
        oval(ctx, bx, -h, bw / 2, 0.34, '#938db5');
      }
      // Moos erobert den kalten Stein
      const moss = ease(clamp((this.world.time - this.doneAt - 2) / 4, 0, 1));
      for (const [mx, my] of [[-2.6, -1.9], [0.65, -2.8], [-0.4, -0.1], [2.4, -0.2]]) {
        if (moss > 0) oval(ctx, mx, my, 0.7 * moss, 0.34 * moss, '#7fd08a');
      }
      const age = this.world.time - this.doneAt;
      if (age < 8) {
        for (let i = 0; i < 3; i++) {
          const f = (time * 0.35 + i / 3) % 1;
          circle(ctx, -1 + i + Math.sin(f * 6) * 0.4, -2.5 - f * 4, 0.4 + f * 0.8, `rgba(225,235,255,${0.35 * (1 - f) * (1 - age / 8)})`);
        }
      }
      ctx.restore();
      return;
    }
    const heat = 1 - this.progress;
    const pulse = 0.85 + 0.15 * Math.sin(time * 5 + this.seed * 7);
    glow(ctx, 0, -3.2, 5 + heat * 7, '255,100,30', (0.2 + 0.45 * heat) * pulse);
    for (let i = 0; i < 3; i++) {
      const f = (time * 0.3 + i / 3 + this.seed) % 1;
      circle(ctx, Math.sin(f * 4 + i * 2) * 0.8 + f * 1.4, -4 - f * 7, 0.5 + f * 1.3, `rgba(90,66,100,${0.45 * (1 - f) * (0.3 + heat * 0.7)})`);
    }
    poly(ctx, [-4.6, 0.8, -2.7, -1.3, -1.8, -3.4, -0.9, -3, 0.9, -3.05, 1.9, -3.5, 2.8, -1.2, 4.5, 0.8], '#3b3150', INK, 0.28);
    poly(ctx, [-4.6, 0.8, -2.7, -1.3, -1.8, -3.4, -1.3, -1.2, -2.2, 0.8], '#54466c');
    // Glut im Krater und in den Rissen
    const lava = `rgb(${Math.round(80 + 175 * heat)},${Math.round(50 + 90 * heat * pulse)},${Math.round(70 - 30 * heat)})`;
    oval(ctx, 0.05, -3.15, 1.65, 0.62, lava);
    if (heat > 0.1) oval(ctx, 0.05, -3.2, 1, 0.34, `rgba(255,226,120,${heat * pulse})`);
    ctx.save();
    ctx.globalAlpha *= 0.25 + 0.75 * heat;
    ctx.beginPath();
    ctx.moveTo(-0.7, -2.8);
    ctx.lineTo(-1, -1.9);
    ctx.lineTo(-0.5, -1.2);
    ctx.lineTo(-1.3, -0.1);
    ctx.moveTo(0.9, -2.8);
    ctx.lineTo(1.4, -1.6);
    ctx.lineTo(1.1, -0.9);
    ctx.lineTo(2, 0);
    ctx.moveTo(0.1, -2.6);
    ctx.lineTo(0.3, -1.7);
    ctx.strokeStyle = '#ff9a3a';
    ctx.lineWidth = 0.3;
    ctx.stroke();
    ctx.restore();
    // Kruste wächst mit dem Fortschritt
    const crust = this.progress;
    for (let i = 0; i < 4; i++) {
      const s = clamp(crust * 4 - i, 0, 1);
      if (s > 0) oval(ctx, [-0.9, 0.85, -0.05, 0.4][i], [-3.1, -3.2, -3.35, -2.95][i], 0.75 * s, 0.34 * s, '#5a5476');
    }
    for (let i = 0; i < 3; i++) {
      const f = (time * 1.1 + i * 0.33 + this.seed) % 1;
      if (heat > 0.25) circle(ctx, -0.8 + i * 0.8, -3.3 - Math.sin(f * Math.PI) * 0.7, 0.28 * heat * (1 - f * 0.6), '#ffcf5a');
    }
    ctx.restore();
  }

  drawOver(ctx, time, px) {
    this.ringAt(ctx, px, 9, '#6ee9e0', 'drop');
  }
}

// ───────────────────────────── Durstling ─────────────────────────────

class Drinker extends Entity {
  constructor(world, spec) {
    super(world, spec);
    const T = TUNING.drinker;
    this.goalKey = 'drinker';
    this.speed = spec.speed ?? T.speed;
    this.radius = T.r;
    const p = polar(this.angle, spec.r ?? this.r + T.r + 0.2);
    this.body = { x: p.x, y: p.y, vx: 0, vy: 0, r: T.r, density: 1.6, moonPull: 0 };
    this.x = p.x;
    this.y = p.y;
    this.dir = world.rng() < 0.5 ? -1 : 1;
    this.belly = 0;
    this.soak = 0; // 0..1: wie sehr ihm schnelles Wasser zusetzt
    this.sipping = 0;
    this.rest = 0;
    this.engulfed = false;
    this.stirred = 0; // Sekunden, in denen der Mond in der Nähe wirkt
    this.blocked = 0; // steht am Ufer, weil vor ihm tiefes Wasser ist
    this.look = 0;
    this.mouthA = this.angle;
    this.mouthR = this.r;
    this.think = 0;
    this.stuckT = 0;
    this.walk = 0;
    this._lastAngle = this.angle;
  }

  reanchor() {}

  get progress() {
    if (this.done) return 1;
    return Math.max(clamp((this.belly / TUNING.drinker.capacity - 0.45) / 0.55, 0, 0.95), this.soak * 0.95);
  }

  // Richtung zum nächsten Wasser entlang der Oberfläche, 0 = keines in Sicht.
  _findWater() {
    const w = this.world;
    for (let d = 5; d <= 45; d += 5) {
      for (const s of [this.dir, -this.dir]) {
        const a = this.angle + (s * d) / this.r;
        const base = w.surface(a);
        const p = polar(a, base + 1);
        if (w.sim.countInCircle(p.x, p.y, 1.5) >= 6) return s;
      }
    }
    return 0;
  }

  _uphill() {
    const d = 5 / this.r;
    return this.world.surface(this.angle + d) >= this.world.surface(this.angle - d) ? 1 : -1;
  }

  // Schaut ein Stück voraus: merkt sich, wo der Rüssel hinreicht (dem Hang folgend), und meldet tiefes Wasser.
  _lookAhead() {
    const a = this.angle + (this.dir * 3) / this.r;
    const ground = this.world.surface(a);
    this.mouthA = a;
    this.mouthR = Math.max(ground + 0.8, this.r - 5);
    const p = polar(a, ground + this.radius);
    return this.world.sim.countInCircle(p.x, p.y, 1.2) >= 5;
  }

  preStep(dt) {
    if (this.done) return;
    const b = this.body;
    const a = angleOf(b.x, b.y);
    const near = b.grounded || this.world.terrain.dist(b.x, b.y) < b.r + 0.7;
    if (!near) return; // vom Wasser fortgerissen
    const tx = -Math.sin(a);
    const ty = Math.cos(a);
    const vt = b.vx * tx + b.vy * ty;
    const want = this.rest > 0 || this.engulfed || this.blocked > 0 ? 0 : this.dir * this.speed;
    const wet = b.wet ?? 0;
    // Unter Wasser strampeln sie nur noch und werden mitgerissen
    const dv = (want - vt) * (wet > 0.55 ? Math.min(1, dt * 5) : 1);
    b.vx += tx * dv;
    b.vy += ty * dv;
    if (want === 0 && b.grounded && wet < 0.55) {
      // Mit den Krallen am Hang festhalten, sonst rutschen sie beim Nippen ins Meer
      const ux = Math.cos(a);
      const uy = Math.sin(a);
      const hold = GRAVITY * Math.max(0, 1 - wet / b.density) * dt - (b.vx * ux + b.vy * uy);
      b.vx += ux * hold;
      b.vy += uy * hold;
    }
  }

  update(dt) {
    if (this.done) return;
    const T = TUNING.drinker;
    const w = this.world;
    const b = this.body;
    this.x = b.x;
    this.y = b.y;
    this.angle = angleOf(b.x, b.y);
    this.r = radiusOf(b.x, b.y);
    this.rest = Math.max(0, this.rest - dt);
    this.sipping = Math.max(0, this.sipping - dt);

    // 1) Von schnellem Wasser getroffen: ein Wurf sprengt ihn sofort, Regen muss eine Weile treffen
    if (this.t > 1.5) {
      const fast = w.countFast(b.x, b.y, b.r + 1.5, T.impactSpeed);
      if (fast >= 3) {
        this.soak += (dt * Math.min(45, fast)) / T.soak;
        w.emitThrottled(this, 'douse', { x: b.x, y: b.y }, 0.3);
        if (w.rng() < dt * 20) w.spawn('goo', { x: b.x, y: b.y }, { rise: 5 + w.rng() * 6, tangent: (w.rng() - 0.5) * 12, life: 0.45, size: 0.3, color: '#b57cf0' });
      } else this.soak = Math.max(0, this.soak - dt * 0.25);
      if (this.soak >= 1) {
        this.burst();
        return;
      }
    }

    // 2) Ganz von Wasser umschlossen: gierig schlucken bis zum Platzen.
    // Nur wenn der Mond das Wasser gebracht hat; im ruhigen Meer platzt keiner von allein.
    const moon = w.moon;
    if (moon && moon.action !== 0 && Math.hypot(moon.x - b.x, moon.y - b.y) < 30) this.stirred = 3;
    else this.stirred = Math.max(0, this.stirred - dt);
    const around = w.sim.countInCircle(b.x, b.y, 3.6);
    this.engulfed = this.stirred > 0 && around >= T.engulf && (b.wet ?? 1) > 0.55 && this.t > 1.5;
    if (this.engulfed) {
      const n = w.drain(this, b.x, b.y, 3.6, T.gulp, dt);
      this.belly += n;
      if (n > 0) w.emitThrottled(this, 'absorb', { x: b.x, y: b.y }, 0.4);
      if (this.belly >= T.capacity) {
        this.burst();
        return;
      }
    } else {
      // 3) Am Ufer nippen (das Meer wird langsam weniger)
      const mouth = polar(this.mouthA, this.mouthR);
      const n = w.drain(this, mouth.x, mouth.y, 2.3, T.sip, dt);
      if (n > 0) {
        this.sipping = 0.5;
        if (this.belly < T.capacity * 0.5) this.belly += n;
        if (this.rest <= 0 && this.blocked <= 0 && w.rng() < 0.3) this.rest = 1.5 + w.rng() * 2;
      }
      if (this.belly > T.capacity * 0.5) this.belly = Math.max(T.capacity * 0.5, this.belly - dt * 14);
    }

    // Verhalten: nie ins tiefe Wasser laufen, nasse Füße mit Rückzug beantworten, sonst Wasser suchen
    const wet = b.wet ?? 0;
    this.look -= dt;
    if (this.look <= 0) {
      this.look = 0.15;
      const ahead = this._lookAhead() && wet < 0.3;
      if (ahead && this.blocked <= 0) this.blocked = 3 + w.rng() * 3;
      else if (!ahead) this.blocked = 0;
    }
    if (this.blocked > 0) {
      this.blocked -= dt;
      if (this.blocked <= 0) {
        // satt vom Ufer: ein Stück spazieren gehen
        this.blocked = 0;
        this.dir = -this.dir;
        this.think = 3 + w.rng() * 3;
        this.look = 0.15;
      }
    }
    this.think -= dt;
    if (this.think <= 0) {
      this.think = 0.7 + w.rng() * 0.4;
      if (wet >= 0.3) {
        this.dir = this._uphill();
        this.rest = 0;
        this.blocked = 0;
      } else if (this.sipping <= 0 && this.blocked <= 0) {
        const s = this._findWater();
        if (s) this.dir = s;
        else if (w.rng() < 0.15) this.dir = -this.dir;
      }
    }
    // Festgefahren: kleiner Hüpfer, notfalls umdrehen
    if (this.rest <= 0 && !this.engulfed && this.blocked <= 0) {
      this.stuckT += dt;
      if (this.stuckT > 1.2) {
        if (Math.abs(wrapAngle(this.angle - this._lastAngle)) * this.r < this.speed * 0.25 && b.grounded) {
          b.vx += Math.cos(this.angle) * 9;
          b.vy += Math.sin(this.angle) * 9;
          if (w.rng() < 0.4) this.dir = -this.dir;
        }
        this._lastAngle = this.angle;
        this.stuckT = 0;
      }
      this.walk += dt * this.speed * 2.2;
    } else {
      this.stuckT = 0;
      this._lastAngle = this.angle;
    }
  }

  burst() {
    const w = this.world;
    this.complete();
    this.body = null;
    const a = this.angle;
    // Das getrunkene Wasser spritzt wieder heraus
    const back = Math.round(this.belly);
    if (back > 0) w.sim.addWater(this.x, this.y, Math.cos(a) * 9, Math.sin(a) * 9, back, 1.8);
    this.belly = 0;
    w.emit('burst', { x: this.x, y: this.y });
    for (let i = 0; i < 26; i++) {
      const d = w.rng() * TAU;
      const s = 6 + w.rng() * 14;
      w.spawn('goo', { x: this.x, y: this.y }, { vx: Math.cos(d) * s, vy: Math.sin(d) * s, life: 0.5 + w.rng() * 0.6, size: 0.35 + w.rng() * 0.45, color: i % 3 ? '#b57cf0' : '#8ff3e6' });
    }
    w.rings.push({ x: this.x, y: this.y, t: 0, life: 0.55, from: 1.5, to: 8, rgb: '220,190,255' });
  }

  draw(ctx, time) {
    if (this.done) return;
    const full = clamp(this.belly / TUNING.drinker.capacity, 0, 1);
    const swell = 1 + full * 0.45 + (this.engulfed ? Math.sin(time * 22) * 0.05 : 0);
    const squish = Math.sin(this.walk * 2) * 0.06;
    local(ctx, this.x, this.y, this.angle, Math.sin(time * 31) * 0.22 * this.soak); // zittert, wenn er getroffen wird
    ctx.scale(this.dir, 1);
    const R = this.radius * 1.25;
    const cy = this.radius - 0.95 - R * swell * 0.86;
    // Beinchen
    for (let i = 0; i < 4; i++) {
      const lx = -1.55 + i * 1.03;
      const ph = this.walk * 3 + i * Math.PI * 0.9;
      const stepping = this.rest > 0 ? 0 : Math.sin(ph);
      const fx = lx * 1.15 + stepping * 0.55;
      const fy = this.radius - 0.1 - Math.max(0, Math.cos(ph)) * (this.rest > 0 ? 0 : 0.45);
      line(ctx, lx, cy + R * 0.5, fx, fy, '#8a62c8', 0.62);
      oval(ctx, fx + 0.22, fy, 0.55, 0.3, '#c9a6ff');
    }
    const rx = R * swell * (1 + squish);
    const ry = R * swell * (0.92 - squish);
    const color = ['#9b6bd6', '#b25fb8', '#7a74dc'][Math.floor(this.seed * 3)];
    oval(ctx, 0, cy, rx + 0.28, ry + 0.28, INK);
    oval(ctx, 0, cy, rx, ry, color);
    // Durchscheinender Bauch mit Pegel: zeigt, wie voll er ist
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(-0.15, cy + ry * 0.34, rx * 0.7, ry * 0.55, 0, 0, TAU);
    ctx.fillStyle = 'rgba(245,225,255,0.5)';
    ctx.fill();
    ctx.clip();
    const top = cy + ry * 0.89 - full * ry * 1.1;
    ctx.beginPath();
    ctx.moveTo(-rx, top);
    for (let x = -rx; x <= rx; x += rx / 4) ctx.lineTo(x, top + Math.sin(x * 3 + time * 6) * 0.14);
    ctx.lineTo(rx, cy + ry * 2);
    ctx.lineTo(-rx, cy + ry * 2);
    ctx.fillStyle = '#3fd8d6';
    ctx.fill();
    ctx.restore();
    // Haarbüschel
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 0.45, cy - ry * 0.95);
      ctx.quadraticCurveTo(i * 0.8, cy - ry - 0.9, i * 1.05 + Math.sin(time * 3 + i) * 0.25, cy - ry - 1);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.22;
      ctx.stroke();
    }
    // Rüssel
    const sip = this.sipping > 0;
    ctx.beginPath();
    ctx.moveTo(rx * 0.8, cy + ry * 0.15);
    if (sip) ctx.quadraticCurveTo(rx + 1.4, cy, rx + 1.2, this.radius - 0.1);
    else ctx.quadraticCurveTo(rx + 1.5, cy + 0.2, rx + 1.1, cy - 0.5 + Math.sin(time * 4) * 0.25);
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.95;
    ctx.stroke();
    ctx.strokeStyle = '#ff9ec4';
    ctx.lineWidth = 0.55;
    ctx.stroke();
    // Gesicht
    const eyeY = cy - ry * 0.28;
    const big = this.engulfed ? 1.3 : 1;
    const blink = (time * 0.9 + this.seed * 7) % 3.5 < 0.12;
    for (const [ex, s] of [[-0.05, 0.9], [1.25, 1]]) {
      if (sip || blink) {
        ctx.beginPath();
        ctx.arc(ex, eyeY + 0.15, 0.45 * s, Math.PI * 1.1, Math.PI * 1.9);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 0.28;
        ctx.stroke();
      } else {
        circle(ctx, ex, eyeY, 0.66 * s * big, '#fff');
        circle(ctx, ex + 0.2, eyeY + 0.05, (this.engulfed ? 0.2 : 0.34) * s, INK);
        circle(ctx, ex + 0.3, eyeY - 0.1, 0.11, '#fff');
      }
    }
    if (this.engulfed || full > 0.7) {
      oval(ctx, 0.75, eyeY + 1.15, 0.34, 0.45, INK);
      oval(ctx, -0.4, eyeY + 0.85, 0.5, 0.28, 'rgba(255,130,160,0.8)');
    } else {
      ctx.beginPath();
      ctx.arc(0.65, eyeY + 0.8, 0.45, 0.2, Math.PI - 0.2);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.24;
      ctx.stroke();
    }
    ctx.restore();
  }

  drawOver(ctx, time, px) {
    if (this.done) {
      this.ringAt(ctx, px, 3, '#9dffb0', 'check');
      return;
    }
    const p = polar(this.angle, this.r + 6.2);
    // Ruhig: kleiner Tropfen als Hinweis; beim Überfüttern füllt sich der Ring
    if (this.progress > 0.01) progressRing(ctx, p.x, p.y, px, this.progress, '#6ee9e0', 'drop');
    else progressRing(ctx, p.x, p.y, px, 0, '#c7a6ff', 'drop', 0.55, 1.4);
  }
}

// ───────────────────────────── Meteorschauer ─────────────────────────────

class Meteors extends Entity {
  constructor(world, spec) {
    super(world, spec);
    this.every = spec.every ?? TUNING.meteors.every;
    this.timer = Math.max(TUNING.meteors.warn + 1, this.every * 0.7);
    this.target = null;
  }

  reanchor() {}

  update(dt) {
    const w = this.world;
    if (w.isWon()) return;
    this.timer -= dt;
    if (!this.target && this.timer <= TUNING.meteors.warn) {
      // Bevorzugt auf Häuser und Gärten zielen, sonst irgendwohin
      const marks = w.entities.filter((e) => (e.type === 'house' && e.state === 'ok') || (e.type === 'garden' && !e.done));
      const angle = marks.length && w.rng() < 0.5 ? marks[Math.floor(w.rng() * marks.length)].angle : w.rng() * TAU - Math.PI;
      this.target = { angle, r: w.surface(angle) };
    }
    if (this.timer <= 0 && this.target) {
      this.timer = this.every * (0.8 + w.rng() * 0.4);
      const g = TUNING.meteors.gravity;
      const fall = 2.5;
      const start = polar(this.target.angle + (w.rng() - 0.5) * 0.7, SKY_R - 3);
      const goal = polar(this.target.angle, this.target.r);
      const gx = -Math.cos(this.target.angle) * g;
      const gy = -Math.sin(this.target.angle) * g;
      w.addProjectile('meteor', start.x, start.y, (goal.x - start.x) / fall - 0.5 * gx * fall, (goal.y - start.y) / fall - 0.5 * gy * fall);
      this.target = null;
    }
  }

  // Warnkreis am Einschlagort
  draw(ctx, time) {
    if (!this.target) return;
    const p = polar(this.target.angle, this.target.r + 1);
    const f = clamp(this.timer / TUNING.meteors.warn, 0, 1);
    local(ctx, p.x, p.y, this.target.angle);
    glow(ctx, 0, 0, 5, '255,110,50', 0.35 + 0.2 * Math.sin(time * 14));
    ctx.setLineDash([0.9, 0.8]);
    ctx.beginPath();
    ctx.ellipse(0, -0.5, 2.5 + f * 3, 1.1 + f * 1.4, 0, 0, TAU);
    ctx.strokeStyle = '#ffb066';
    ctx.lineWidth = 0.35;
    ctx.stroke();
    ctx.setLineDash([]);
    line(ctx, 0, -4.4, 0, -2.8, '#ffdc9a', 0.55);
    circle(ctx, 0, -1.8, 0.35, '#ffdc9a');
    ctx.restore();
  }
}

// ───────────────────────────── Sonnenwurm ─────────────────────────────

class Wyrm extends Entity {
  constructor(world, spec) {
    super(world, spec);
    const T = TUNING.wyrm;
    this.goalKey = 'wyrm';
    this.anchored = false;
    // hp zählt Wasserpartikel; kleine Werte (< 200) werden als Prozent der Standardstärke gelesen
    const hp = spec.hp ?? T.hp;
    this.hpMax = hp < 200 ? (T.hp * hp) / 100 : hp;
    this.hp = this.hpMax;
    this.orbit = spec.orbit;
    this.dir = spec.dir ?? 1;
    this.phase = 1;
    this.state = 'orbit'; // orbit | warn | dive | flee | roar | dead
    this.stateT = 0;
    this.spitT = 4;
    this.diveT = 10;
    this.shieldT = 0;
    this.shield = false;
    this.volley = 0; // Schaden des laufenden Angriffs
    this.calm = 0;
    this.turnT = 99;
    this.flash = 0;
    this.mouth = 0;
    this.trail = [];
    this.segments = [];
    this.headAngle = this.angle;
    this.diveR = 0;
    this._built = false;
    this._hitAcc = 0;
  }

  reanchor() {}

  _build() {
    this._built = true;
    const T = TUNING.wyrm;
    if (this.orbit === undefined) {
      let top = 0;
      for (let i = 0; i < 24; i++) top = Math.max(top, this.world.surface((i / 24) * TAU));
      this.orbit = clamp(top + 17, 60, 76);
    }
    this.r = this.orbit;
    const length = T.segments * T.spacing + 6;
    for (let s = length; s >= 0; s -= 0.5) {
      const p = polar(this.headAngle - (this.dir * s) / this.orbit, this.orbit);
      this.trail.push({ x: p.x, y: p.y });
    }
    const p = polar(this.headAngle, this.orbit);
    this.x = p.x;
    this.y = p.y;
    this._layout();
  }

  init() {
    if (!this._built) this._build();
  }

  get progress() {
    return this.done ? 1 : clamp(1 - this.hp / this.hpMax, 0, 1);
  }

  detail() {
    return this.done ? 'besiegt' : `Phase ${this.phase} · ${Math.max(1, Math.ceil((100 * this.hp) / this.hpMax))} %`;
  }

  // Segmente in gleichen Bogenabständen entlang der Spur des Kopfes
  _layout() {
    const T = TUNING.wyrm;
    const segs = this.segments;
    let i = this.trail.length - 1;
    let px = this.trail[i].x;
    let py = this.trail[i].y;
    let walked = 0;
    for (let k = 0; k <= T.segments; k++) {
      const goal = k * T.spacing + (k > 0 ? 1.4 : 0);
      while (i > 0 && walked < goal) {
        const q = this.trail[i - 1];
        const d = Math.hypot(q.x - px, q.y - py);
        if (walked + d >= goal) {
          const f = d > 0 ? (goal - walked) / d : 0;
          px += (q.x - px) * f;
          py += (q.y - py) * f;
          walked = goal;
          break;
        }
        walked += d;
        px = q.x;
        py = q.y;
        i--;
      }
      const seg = segs[k] || (segs[k] = { x: 0, y: 0, r: 0, dx: 1, dy: 0, flash: 0 });
      seg.x = px;
      seg.y = py;
      seg.r = k === 0 ? T.headR : lerp(2.9, 1.15, (k - 1) / (T.segments - 1));
      const prev = k > 0 ? segs[k - 1] : null;
      if (prev) {
        const dx = prev.x - px;
        const dy = prev.y - py;
        const len = Math.hypot(dx, dy) || 1;
        seg.dx = dx / len;
        seg.dy = dy / len;
      }
    }
    if (i > 40) this.trail.splice(0, i - 20);
  }

  // Weiche Wende: erst weiter in die alte Richtung, dann in einem Bogen zurück.
  _turn(dir) {
    if (dir === this.dir) return;
    this.dir = dir;
    this.turnT = 0;
  }

  get cloaked() {
    return this.state === 'flee' || this.state === 'roar';
  }

  // Genug abbekommen: in Dampf gehüllt vom Mond weg und aus der Wut heraus Glut spucken.
  _recoil() {
    const w = this.world;
    this.volley = 0;
    this.state = 'flee';
    this.stateT = 0;
    this.diveT = Math.max(this.diveT, 5);
    this.spitT = Math.min(this.spitT, 1.1);
    if (w.moon) this._turn(wrapAngle(this.headAngle - angleOf(w.moon.x, w.moon.y)) >= 0 ? 1 : -1);
    for (const s of this.segments) w.steam(s, 2, 2.5);
    w.rings.push({ x: this.x, y: this.y, t: 0, life: 0.6, from: 3, to: 15, rgb: '230,245,255' });
    w.emit('steam', { x: this.x, y: this.y });
  }

  _setPhase(n) {
    this.phase = n;
    this.volley = 0;
    this.state = 'roar';
    this.stateT = 0;
    this.shield = false;
    this.shieldT = 0;
    this.diveT = 6;
    const w = this.world;
    w.rings.push({ x: this.x, y: this.y, t: 0, life: 0.9, from: 4, to: 28, rgb: '255,150,60' });
    w.emit('hit', { x: this.x, y: this.y, phase: n });
    for (let i = 0; i < 30; i++) {
      w.spawn('spark', { x: this.x, y: this.y }, { vx: (w.rng() - 0.5) * 36, vy: (w.rng() - 0.5) * 36, life: 0.8 + w.rng() * 0.6, size: 0.35 });
    }
  }

  // Nur "vom Spieler bewegtes" Wasser schadet: hoch in der Luft, am ziehenden Mond oder schnell (Wurf, Regen).
  // Tief unten wühlt der Wurm beim Tauchen selbst das Meer auf, dort gilt eine höhere Schwelle.
  _countDamaging(segs) {
    const w = this.world;
    const { x, y, vx, vy, state, count } = w.sim;
    const counts = new Array(segs.length).fill(0);
    let minX = 1e9;
    let maxX = -1e9;
    let minY = 1e9;
    let maxY = -1e9;
    for (const s of segs) {
      minX = Math.min(minX, s.x - s.r - 1);
      maxX = Math.max(maxX, s.x + s.r + 1);
      minY = Math.min(minY, s.y - s.r - 1);
      maxY = Math.max(maxY, s.y + s.r + 1);
    }
    const moon = w.moon;
    const held = moon && moon.action > 0 && moon.tool !== 'frost';
    const mr2 = held ? (moon.radius ?? 20) ** 2 : 0;
    const air = this.orbit - 12;
    const air2 = air * air;
    for (let i = 0; i < count; i++) {
      const px = x[i];
      if (px < minX || px > maxX) continue;
      const py = y[i];
      if (py < minY || py > maxY || state[i] !== 0) continue;
      const high = (px - CX) ** 2 + (py - CY) ** 2 > air2;
      const speed2 = vx[i] * vx[i] + vy[i] * vy[i];
      const moving = (high || speed2 > 300)
        || (held && (px - moon.x) ** 2 + (py - moon.y) ** 2 < mr2);
      if (!moving) continue;
      for (let k = 0; k < segs.length; k++) {
        const s = segs[k];
        const rr = s.r + 0.9;
        const dx = px - s.x;
        const dy = py - s.y;
        if (dx * dx + dy * dy < rr * rr) {
          counts[k]++;
          break;
        }
      }
    }
    return counts;
  }

  _damage(dt) {
    const T = TUNING.wyrm;
    const w = this.world;
    const volleyMax = this.hpMax / T.volleys;
    this.calm += dt;
    if (this.calm > 1.2) this.volley = Math.max(0, this.volley - volleyMax * 0.25 * dt);
    if (this.cloaked) return;
    const counts = this._countDamaging(this.segments);
    for (let k = 0; k < this.segments.length; k++) {
      if (!counts[k]) continue;
      const s = this.segments[k];
      const head = k === 0;
      const armored = this.shield || (this.phase === 3 && !head);
      if (armored) {
        // Panzer: Wasser verdampft wirkungslos in kleinen Mengen
        const n = w.sim.removeInCircle(s.x, s.y, s.r + 0.9, 1);
        if (n) w.steam(s, 1, 1);
        continue;
      }
      const mult = head ? (this.phase === 3 ? 2 : 1.5) : 1;
      const take = Math.min(counts[k], head ? 7 : 3, Math.ceil((volleyMax - this.volley) / mult));
      if (take < 1) break;
      const n = w.sim.removeInCircle(s.x, s.y, s.r + 0.9, take);
      if (!n) continue;
      const dmg = n * mult;
      this.hp -= dmg;
      this.volley += dmg;
      this.calm = 0;
      this._hitAcc += dmg;
      s.flash = 1;
      this.flash = 1;
      if (w.rng() < 0.6) w.steam({ x: s.x + (w.rng() - 0.5) * s.r, y: s.y + (w.rng() - 0.5) * s.r }, 1, 2);
    }
    if (this._hitAcc >= 12 && w.emitThrottled(this, 'hit', { x: this.x, y: this.y }, 0.2)) this._hitAcc = 0;
    if (this.volley >= volleyMax - 0.5 && this.hp > 0) this._recoil();
  }

  update(dt) {
    if (!this._built) this._build();
    const w = this.world;
    const T = TUNING.wyrm;
    this.stateT += dt;
    this.flash = Math.max(0, this.flash - dt * 4);
    for (const s of this.segments) s.flash = Math.max(0, (s.flash || 0) - dt * 5);
    if (this.done) return;

    // Zustände
    this.turnT += dt;
    if (this.state === 'roar' && this.stateT > 1.8) {
      this.state = 'orbit';
      this.stateT = 0;
      this._turn(-this.dir);
    } else if (this.state === 'flee') {
      if (this.stateT > T.flee) {
        this.state = 'orbit';
        this.stateT = 0;
      }
      if (w.rng() < dt * 26) w.steam(this.segments[Math.floor(w.rng() * this.segments.length)], 1, 2);
    }
    if (this.state === 'orbit') {
      this.diveT -= dt;
      if (this.diveT <= 0) {
        // Tauchziel: ein Stück voraus, nur wenn dort Meer ist
        const angle = this.headAngle + (this.dir * 26) / this.orbit;
        const base = w.surface(angle);
        const top = w.waterTop(angle, base);
        if (top - base > 2) {
          this.state = 'warn';
          this.stateT = 0;
          this.diveAngle = angle;
          this.diveR = Math.max(base + 3, top - 1);
        } else {
          this.diveT = 1.5;
        }
      }
    } else if (this.state === 'warn' && this.stateT > 1.4) {
      this.state = 'dive';
      this.stateT = 0;
    } else if (this.state === 'dive' && this.stateT > 4.4) {
      this.state = 'orbit';
      this.stateT = 0;
      this.diveT = [11, 9, 7][this.phase - 1];
    }

    // Flugbahn
    const boost = this.state === 'roar' ? 0.25 : this.state === 'dive' ? 0.8 : this.state === 'flee' ? 2.3 - this.stateT * 0.4 : 1;
    const turning = this.turnT < T.turn;
    const way = turning ? -Math.cos((Math.PI * this.turnT) / T.turn) : 1;
    this.headAngle = wrapAngle(this.headAngle + (this.dir * way * T.speed[this.phase - 1] * boost * dt) / this.orbit);
    let r = this.orbit + Math.sin(this.t * 1.9) * 2.6 + Math.sin(this.t * 0.7) * 1.5;
    if (turning) r += Math.sin((Math.PI * this.turnT) / T.turn) * 6;
    if (this.state === 'dive') {
      // runter (1,4 s), schlürfen (1,6 s), hoch (1,4 s)
      const f = this.stateT < 1.4 ? ease(this.stateT / 1.4) : this.stateT < 3 ? 1 : 1 - ease(clamp((this.stateT - 3) / 1.4, 0, 1));
      r = Math.max(lerp(r, this.diveR, f), w.surface(this.headAngle) + 3);
    }
    this.r += clamp(r - this.r, -34 * dt, 34 * dt);
    const p = polar(this.headAngle, this.r);
    this.x = p.x;
    this.y = p.y;
    this.angle = this.headAngle;
    this.trail.push({ x: p.x, y: p.y });
    this._layout();

    // Glutschild ab Phase 2: 5 s offen, 2,5 s geschützt
    if (this.phase === 2 && !this.cloaked) {
      this.shieldT = (this.shieldT + dt) % 7.5;
      this.shield = this.shieldT > 5;
    } else if (this.state === 'flee') this.shield = false;

    this._damage(dt);
    if (this.hp <= 0) {
      this._die();
      return;
    }
    const frac = this.hp / this.hpMax;
    if (this.phase === 1 && frac <= 0.66) this._setPhase(2);
    else if (this.phase === 2 && frac <= 0.33) this._setPhase(3);

    // Schlürfen beim Tauchen: das Meer verdampft
    if (this.state === 'dive' && this.stateT > 0.9 && this.stateT < 3.4) {
      const n = w.drain(this, this.x, this.y, T.headR + 1.8, T.drink[this.phase - 1], dt);
      if (n > 0) {
        w.steam(this, Math.min(3, n), 3);
        w.emitThrottled(w, 'steam', { x: this.x, y: this.y }, 0.35);
      }
    }

    // Glut speien
    this.mouth = Math.max(0, this.mouth - dt * 1.6);
    if (this.state !== 'roar') {
      this.spitT -= dt;
      if (this.spitT < 0.6) this.mouth = Math.max(this.mouth, 1 - this.spitT / 0.6);
      if (this.spitT <= 0) {
        this.spitT = [5.5, 4.5, 3.4][this.phase - 1] * (0.85 + w.rng() * 0.3);
        const shots = [1, 3, 4][this.phase - 1];
        const down = this.headAngle + Math.PI;
        for (let i = 0; i < shots; i++) {
          const a = down + (i - (shots - 1) / 2) * 0.42 + (w.rng() - 0.5) * 0.25;
          const v = 11 + w.rng() * 6;
          w.addProjectile('ember', this.x + Math.cos(a) * 3, this.y + Math.sin(a) * 3, Math.cos(a) * v, Math.sin(a) * v, 0.95);
        }
      }
    }
  }

  _die() {
    const w = this.world;
    this.hp = 0;
    this.state = 'dead';
    this.stateT = 0;
    this.shield = false;
    this.complete();
    w.emit('defeated', { x: this.x, y: this.y });
    w.rings.push({ x: this.x, y: this.y, t: 0, life: 1.4, from: 4, to: 40, rgb: '255,230,150' });
    for (const s of this.segments) {
      w.steam(s, 3, 3);
      for (let i = 0; i < 4; i++) {
        const d = w.rng() * TAU;
        const v = 4 + w.rng() * 13;
        w.spawn('rock', s, { vx: Math.cos(d) * v, vy: Math.sin(d) * v, life: 1.5 + w.rng() * 1.5, size: s.r * (0.2 + w.rng() * 0.25) });
      }
    }
    w.burstStars(this, 60, '#ffe9a0');
    w.projectiles = w.projectiles.filter((q) => q.kind !== 'ember');
  }

  draw(ctx, time) {
    if (!this._built) return;
    if (this.done) {
      const age = this.world.time - this.doneAt;
      if (age < 1.6) glow(ctx, this.x, this.y, 8 + age * 26, '255,225,150', 0.85 * (1 - age / 1.6));
      return;
    }
    // Vorwarnung des Tauchgangs
    if (this.state === 'warn' || (this.state === 'dive' && this.stateT < 1.4)) {
      const p = polar(this.diveAngle, this.diveR);
      const pulse = 0.5 + 0.5 * Math.sin(time * 12);
      glow(ctx, p.x, p.y, 8, '255,120,40', 0.25 + 0.2 * pulse);
      ctx.setLineDash([1, 0.9]);
      ctx.lineDashOffset = time * 6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5 - pulse, 0, TAU);
      ctx.strokeStyle = '#ffb066';
      ctx.lineWidth = 0.4;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const segs = this.segments;
    const n = TUNING.wyrm.segments;
    const frac = this.hp / this.hpMax;
    const head = segs[0];
    glow(ctx, head.x, head.y, 17, '255,120,30', 0.34 + 0.06 * Math.sin(time * 5));
    for (let k = 3; k <= n; k += 3) glow(ctx, segs[k].x, segs[k].y, 7, '255,90,30', 0.22 * (k / n > frac ? 0.2 : 1));

    for (let k = n; k >= 1; k--) {
      const s = segs[k];
      const cooled = k > Math.ceil(frac * n); // erloschene Glieder zeigen den Schaden
      const armored = this.phase === 3 && !cooled;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(Math.atan2(s.dy, s.dx));
      // Rückenflamme zeigt vom Planeten weg
      const outX = s.x - CX;
      const outY = s.y - CY;
      const side = s.dx * outY - s.dy * outX >= 0 ? 1 : -1;
      const w = Math.sin(time * 9 - k * 0.9) * 0.35;
      const fin = (len, color) => poly(ctx, [s.r * 0.6, side * s.r * 0.6, -s.r * 0.5 + w, side * (s.r * len), -s.r * 1.2, side * s.r * 0.5], color);
      if (!cooled) {
        fin(2.15, 'rgba(255,110,30,0.85)');
        fin(1.6, 'rgba(255,200,70,0.9)');
      } else fin(1.5, '#3f3050');
      circle(ctx, 0, 0, s.r + 0.28, INK);
      let fill = '#4a3b52';
      if (!cooled) {
        fill = ctx.createRadialGradient(0, -side * s.r * 0.25, 0, 0, 0, s.r);
        fill.addColorStop(0, '#fff0a0');
        fill.addColorStop(0.45, '#ff9a2e');
        fill.addColorStop(1, '#b8321f');
      }
      circle(ctx, 0, 0, s.r, fill);
      if (armored) {
        // Obsidianpanzer
        ctx.beginPath();
        ctx.arc(0, 0, s.r * 0.98, 0, TAU);
        ctx.fillStyle = 'rgba(36,20,58,0.82)';
        ctx.fill();
        poly(ctx, [-s.r * 0.6, -s.r * 0.35, 0, -s.r * 0.75, s.r * 0.6, -s.r * 0.3, 0.1, 0], 'rgba(160,130,235,0.7)');
        line(ctx, -s.r * 0.5, s.r * 0.45, s.r * 0.35, s.r * 0.1, '#ff7a2a', 0.2);
      } else {
        for (const o of [-0.35, 0.3]) {
          ctx.beginPath();
          ctx.arc(s.r * o, 0, s.r * 0.78, -1.1, 1.1);
          ctx.strokeStyle = cooled ? '#ff7a3a55' : 'rgba(130,30,20,0.6)';
          ctx.lineWidth = 0.26;
          ctx.stroke();
        }
      }
      if (s.flash > 0) circle(ctx, 0, 0, s.r, `rgba(225,250,255,${s.flash * 0.8})`);
      ctx.restore();
    }

    this._drawHead(ctx, time);

    if (this.state === 'flee') {
      // Dampfmantel: jetzt prallt alles ab
      const fade = clamp((TUNING.wyrm.flee - this.stateT) / 0.6, 0, 1);
      for (let k = 0; k <= n; k++) {
        const s = segs[k];
        const a = time * 3 + k * 1.9;
        circle(ctx, s.x + Math.cos(a) * s.r * 0.5, s.y + Math.sin(a) * s.r * 0.5, s.r * (0.9 + 0.2 * Math.sin(a * 2)), `rgba(228,242,255,${0.42 * fade})`);
      }
    }
    if (this.shield) {
      for (let k = 0; k <= n; k += 2) {
        const s = segs[k];
        const rr = s.r + 1.5 + Math.sin(time * 14 + k) * 0.2;
        glow(ctx, s.x, s.y, rr * 1.5, '255,170,60', 0.4);
        circle(ctx, s.x, s.y, rr, 'rgba(255,196,90,0.26)');
        ctx.beginPath();
        ctx.arc(s.x, s.y, rr, time * 4 + k, time * 4 + k + 4.2);
        ctx.strokeStyle = 'rgba(255,225,140,0.9)';
        ctx.lineWidth = 0.4;
        ctx.stroke();
      }
    }
  }

  _drawHead(ctx, time) {
    const head = this.segments[0];
    const neck = this.segments[1];
    const dir = Math.atan2(head.y - neck.y, head.x - neck.x);
    const out = Math.sin(dir) * (head.x - CX) - Math.cos(dir) * (head.y - CY) >= 0 ? 1 : -1;
    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(dir);
    ctx.scale(1, out); // -y bleibt "oben" (weg vom Planeten)
    const R = head.r;
    const angry = this.phase;
    // Flammenmähne
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * 0.45 + (i / 8) * Math.PI * 1.1;
      const len = R * (1.75 + 0.35 * Math.sin(time * 11 + i * 1.9) + (angry - 1) * 0.22);
      const bx = Math.cos(a) * R * 0.75;
      const by = Math.sin(a) * R * 0.75;
      const tx = Math.cos(a) * len - R * 0.8;
      const ty = Math.sin(a) * len * 0.9;
      poly(ctx, [bx - by * 0.3, by + bx * 0.3, tx, ty, bx + by * 0.3, by - bx * 0.3], i % 2 ? 'rgba(255,190,60,0.92)' : 'rgba(255,100,35,0.92)');
    }
    // Hörner
    for (const [o, c] of [[-0.55, '#8c3a2a'], [0.25, '#ffe2a8']]) {
      ctx.beginPath();
      ctx.moveTo(R * o, -R * 0.7);
      ctx.quadraticCurveTo(R * (o - 0.3), -R * 2, R * (o - 1.35), -R * 1.85);
      ctx.quadraticCurveTo(R * (o - 0.45), -R * 1.35, R * (o - 0.5), -R * 0.6);
      ctx.closePath();
      ctx.fillStyle = c;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.26;
      ctx.stroke();
    }
    // Barteln
    for (const s of [0.1, 0.55]) {
      ctx.beginPath();
      ctx.moveTo(R * 1.1, R * s);
      ctx.bezierCurveTo(R * 0.6, R * (1.3 + s) + Math.sin(time * 5 + s * 9) * 0.8, -R * 0.4, R * (0.9 + s) - Math.sin(time * 4) * 0.8, -R * 1.5, R * (1.5 + s) + Math.sin(time * 3 + s) * 0.9);
      ctx.strokeStyle = '#ffcf6a';
      ctx.lineWidth = 0.34;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    const open = Math.max(this.mouth, this.state === 'roar' ? 1 : 0, this.state === 'dive' && this.stateT > 0.9 && this.stateT < 3.4 ? 0.8 : 0);
    // Rachenglut
    if (open > 0.05) {
      poly(ctx, [R * 0.1, R * 0.2, R * 1.65, -R * 0.1, R * 1.45, R * (0.35 + open * 0.75)], '#5a0f1c');
      glow(ctx, R * 1.1, R * (0.2 + open * 0.2), R * 1.4 * open, '255,220,90', 0.9);
    }
    const fill = ctx.createRadialGradient(R * 0.2, -R * 0.35, 0, 0, 0, R * 1.5);
    fill.addColorStop(0, '#fff3b0');
    fill.addColorStop(0.4, '#ffa032');
    fill.addColorStop(1, '#b02c1e');
    // Unterkiefer
    ctx.save();
    ctx.rotate(open * 0.45);
    ctx.beginPath();
    ctx.moveTo(-R * 0.35, R * 0.35);
    ctx.quadraticCurveTo(R * 0.6, R * 0.4, R * 1.5, R * 0.3);
    ctx.quadraticCurveTo(R * 1.05, R * 1.1, -R * 0.1, R * 0.95);
    ctx.closePath();
    ctx.fillStyle = '#c9452a';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.28;
    ctx.stroke();
    for (let i = 0; i < 3; i++) poly(ctx, [R * (0.55 + i * 0.3), R * 0.38, R * (0.67 + i * 0.3), R * 0.08, R * (0.8 + i * 0.3), R * 0.36], '#fff3dc');
    ctx.restore();
    // Schädel und Schnauze
    ctx.beginPath();
    ctx.moveTo(-R * 0.75, -R * 0.75);
    ctx.quadraticCurveTo(R * 0.1, -R * 1.3, R * 0.75, -R * 0.75);
    ctx.quadraticCurveTo(R * 1.8, -R * 0.6, R * 1.75, -R * 0.02);
    ctx.quadraticCurveTo(R * 1.1, R * 0.35, R * 0.1, R * 0.3);
    ctx.quadraticCurveTo(-R * 0.4, R * 1, -R * 0.9, R * 0.5);
    ctx.quadraticCurveTo(-R * 1.25, -R * 0.1, -R * 0.75, -R * 0.75);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.32;
    ctx.stroke();
    for (let i = 0; i < 3; i++) poly(ctx, [R * (0.65 + i * 0.32), R * 0.2, R * (0.78 + i * 0.32), R * 0.55, R * (0.92 + i * 0.32), R * 0.12], '#fff3dc');
    circle(ctx, R * 1.45, -R * 0.32, R * 0.1, '#5a0f1c');
    // Auge mit grimmiger Braue
    if (this.state === 'flee') {
      line(ctx, R * 0.05, -R * 0.6, R * 0.55, -R * 0.42, INK, R * 0.13);
      line(ctx, R * 0.05, -R * 0.22, R * 0.55, -R * 0.42, INK, R * 0.13);
    } else {
      oval(ctx, R * 0.34, -R * 0.42, R * 0.5, R * 0.4, '#5a0f1c', 0.12);
      oval(ctx, R * 0.36, -R * 0.4, R * 0.37, R * 0.28, '#fffbe0', 0.12);
      circle(ctx, R * 0.46, -R * 0.39, R * 0.19, '#e0412a');
      oval(ctx, R * 0.48, -R * 0.39, R * 0.07, R * 0.17, INK, 0.1);
      circle(ctx, R * 0.38, -R * 0.48, R * 0.07, '#ffffff');
    }
    line(ctx, -R * 0.25, -R * (1.0 + angry * 0.02), R * 0.85, -R * (0.74 - angry * 0.05), INK, R * 0.13);
    if (this.flash > 0) oval(ctx, R * 0.15, -R * 0.1, R * 1.2, R * 0.85, `rgba(225,250,255,${this.flash * 0.45})`);
    // Glutherz auf der Stirn (wunde Stelle in Phase 3)
    if (this.phase === 3) {
      const b = 1 + 0.2 * Math.sin(time * 8);
      glow(ctx, -R * 0.45, -R * 0.1, R * 1.5 * b, '90,240,255', 0.9);
      poly(ctx, [-R * 0.45, -R * 0.65 * b, -R * 0.05, -R * 0.1, -R * 0.45, R * 0.45 * b, -R * 0.85, -R * 0.1], '#5ff0ff', '#0d5a78', 0.35);
      circle(ctx, -R * 0.52, -R * 0.24, R * 0.1, '#ffffff');
    }
    ctx.restore();
  }

  drawOver(ctx, time, px) {
    if (this.done || !this._built) return;
    const head = this.segments[0];
    const R = Math.max(7.2, 24 * px);
    const frac = clamp(this.hp / this.hpMax, 0, 1);
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.arc(head.x, head.y, R, 0, TAU);
    ctx.strokeStyle = 'rgba(10,12,38,0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(head.x, head.y, R, -HALF_PI, -HALF_PI + TAU * frac);
    ctx.strokeStyle = this.state === 'flee' ? '#dff4ff' : this.shield || this.state === 'roar' ? '#ffd27a' : '#ff6f7d';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    for (const f of [0, 0.33, 0.66]) {
      const a = -HALF_PI + TAU * f;
      line(ctx, head.x + Math.cos(a) * (R - 1), head.y + Math.sin(a) * (R - 1), head.x + Math.cos(a) * (R + 1), head.y + Math.sin(a) * (R + 1), '#fff3c4', 0.45);
    }
    ctx.restore();
  }
}

const TYPES = {
  garden: Garden, fire: Fire, house: House, cistern: Cistern, boat: Boat, whale: Whale, harbor: Harbor, duck: Duck,
  shard: Shard, wheel: Wheel, lighthouse: Lighthouse, vent: Vent, drinker: Drinker, meteors: Meteors, wyrm: Wyrm,
};

// Zeichenreihenfolge: Hintergrund zuerst
const LAYER = { cistern: 0, harbor: 1, meteors: 1, house: 2, fire: 2, garden: 2, vent: 2, lighthouse: 2, wheel: 3, whale: 4, boat: 5, duck: 5, drinker: 6, shard: 7, wyrm: 8 };

const LABELS = {
  garden: ['Garten zum Blühen bringen', 'Gärten zum Blühen bringen'],
  fire: ['Brand löschen', 'Brände löschen'],
  cistern: ['Zisterne füllen', 'Zisternen füllen'],
  'harbor-boat': ['Die Arche in den Hafen bringen', 'Boote in den Hafen bringen'],
  'harbor-whale': ['Den Wal heimbringen', 'Die Wale heimbringen'],
  lighthouse: ['Leuchtturm entzünden', 'Leuchttürme entzünden'],
  vent: ['Lavaschlot versiegeln', 'Lavaschlote versiegeln'],
  drinker: ['Durstling vertreiben', 'Durstlinge vertreiben'],
  wyrm: ['Den Sonnenwurm besiegen', 'Die Sonnenwürmer besiegen'],
};

// ───────────────────────────── Welt ─────────────────────────────

const SMALL_TYPES = new Set(['garden', 'house', 'fire', 'shard', 'duck', 'drinker']);

export class World {
  constructor({ sim, terrain, emit }) {
    this.sim = sim;
    this.terrain = terrain;
    this.emit = emit || (() => {});
    this.entities = [];
    this.projectiles = []; // Glut und Meteore
    this.patches = []; // glühende Einschlagstellen
    this.effects = []; // reine Bildpartikel
    this.rings = []; // Druckwellen
    this.moon = null;
    this.time = 0;
    this.rng = mulberry32(0x5eed);
    this._version = terrain.version;
    this._cooldowns = new WeakMap();
    this._initialWater = null;
    this._fail = null;
    this._failT = 0;
    this._goalsDone = new Set();
    this._pending = [];
    this._sorted = null;
  }

  add(spec) {
    const Type = TYPES[spec.type];
    if (!Type) throw new Error(`Unbekannter Objekttyp: ${spec.type}`);
    const e = new Type(this, spec);
    this.entities.push(e);
    this._pending.push(e); // init() läuft beim nächsten update, wenn Gelände und Wasser stehen
    this._sorted = null;
    return e;
  }

  // ── Hilfen für die Wesen ──

  surface(angle) {
    return this.terrain.surfaceR(angle) || PLANET_R;
  }

  // Entzieht höchstens rate Partikel je Sekunde; gibt die entfernte Anzahl zurück.
  drain(owner, x, y, radius, rate, dt) {
    owner._acc = Math.min((owner._acc || 0) + rate * dt, rate * 0.05 + 1);
    const max = Math.floor(owner._acc);
    if (max < 1 || this.sim.countInCircle(x, y, radius) === 0) return 0;
    const n = this.sim.removeInCircle(x, y, radius, max);
    owner._acc -= n;
    return n;
  }

  // Heiße oder durstige Objekte tauen Eis in ihrer Nähe.
  thaw(owner, x, y, radius, dt) {
    owner._thawT = (owner._thawT || 0) - dt;
    if (owner._thawT > 0) return 0;
    owner._thawT = 0.3;
    return this.sim.melt(x, y, radius);
  }

  countFast(x, y, radius, minSpeed) {
    const { x: X, y: Y, vx, vy, state, count } = this.sim;
    const r2 = radius * radius;
    const v2 = minSpeed * minSpeed;
    let n = 0;
    for (let i = 0; i < count; i++) {
      const dx = X[i] - x;
      if (dx > radius || dx < -radius) continue;
      const dy = Y[i] - y;
      if (dy > radius || dy < -radius || state[i] !== 0) continue;
      if (dx * dx + dy * dy <= r2 && vx[i] * vx[i] + vy[i] * vy[i] > v2) n++;
    }
    return n;
  }

  // Antrieb durch bewegtes Wasser: Summe der Geschwindigkeiten über minSpeed und Drehmoment um (x, y).
  flowAround(x, y, radius, minSpeed) {
    const { x: X, y: Y, vx, vy, state, count } = this.sim;
    const r2 = radius * radius;
    let drive = 0;
    let torque = 0;
    for (let i = 0; i < count; i++) {
      const dx = X[i] - x;
      if (dx > radius || dx < -radius) continue;
      const dy = Y[i] - y;
      if (dy > radius || dy < -radius || state[i] !== 0) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2) continue;
      const speed = Math.hypot(vx[i], vy[i]);
      if (speed <= minSpeed) continue;
      drive += Math.min(speed - minSpeed, 25);
      torque += (dx * vy[i] - dy * vx[i]) / (Math.sqrt(d2) + 0.5);
    }
    return { drive, torque };
  }

  // Höchster Radius mit zusammenhängendem Wasser über dem Radius from.
  waterTop(angle, from, maxHeight = 34) {
    let top = from;
    let gap = 0;
    for (let h = 0.6; h <= maxHeight; h += 1) {
      const p = polar(angle, from + h);
      if (this.sim.countInCircle(p.x, p.y, 0.8) >= 3) {
        top = from + h + 0.4;
        gap = 0;
      } else if (++gap >= 2) break;
    }
    return top;
  }

  emitThrottled(owner, name, data, interval) {
    let map = this._cooldowns.get(owner);
    if (!map) this._cooldowns.set(owner, (map = {}));
    if (map[name] !== undefined && this.time - map[name] < interval) return false;
    map[name] = this.time;
    this.emit(name, data);
    return true;
  }

  // ── Bildpartikel ──

  spawn(kind, at, o = {}) {
    if (this.effects.length > 600) this.effects.shift();
    const a = angleOf(at.x, at.y);
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const rise = o.rise ?? 0;
    const tangent = o.tangent ?? 0;
    this.effects.push({
      kind,
      x: at.x,
      y: at.y,
      vx: o.vx ?? ux * rise - uy * tangent,
      vy: o.vy ?? uy * rise + ux * tangent,
      t: 0,
      life: o.life ?? 1,
      size: o.size ?? 0.4,
      color: o.color,
      spin: this.rng() * TAU,
    });
  }

  steam(at, count, spread) {
    for (let i = 0; i < count; i++) {
      this.spawn('steam', { x: at.x + (this.rng() - 0.5) * spread, y: at.y + (this.rng() - 0.5) * spread }, {
        rise: 2.5 + this.rng() * 4, tangent: (this.rng() - 0.5) * 3, life: 0.8 + this.rng() * 0.8, size: 0.5 + this.rng() * 0.6,
      });
    }
  }

  sparks(at, count) {
    for (let i = 0; i < count; i++) {
      this.spawn('spark', at, { rise: 3 + this.rng() * 11, tangent: (this.rng() - 0.5) * 14, life: 0.4 + this.rng() * 0.7, size: 0.24 });
    }
  }

  burstStars(at, count, color) {
    for (let i = 0; i < count; i++) {
      const d = (i / count) * TAU + this.rng() * 0.3;
      const s = 5 + this.rng() * 14;
      this.spawn('star', at, { vx: Math.cos(d) * s, vy: Math.sin(d) * s, life: 0.7 + this.rng() * 0.8, size: 0.35 + this.rng() * 0.45, color });
    }
    this.rings.push({ x: at.x, y: at.y, t: 0, life: 0.6, from: 1, to: 10, rgb: '255,235,170' });
  }

  // ── Glutbrocken ──

  addProjectile(kind, x, y, vx, vy, size) {
    if (this.projectiles.length >= 30) return null;
    const q = {
      kind, x, y, vx, vy,
      r: size ?? (kind === 'meteor' ? 1.5 : 0.75),
      heat: 1,
      t: 0,
      seed: this.rng(),
      dead: false,
    };
    this.projectiles.push(q);
    return q;
  }

  _updateProjectiles(dt) {
    for (const q of this.projectiles) {
      const T = TUNING[q.kind === 'meteor' ? 'meteors' : 'ember'];
      q.t += dt;
      const d = Math.hypot(q.x - CX, q.y - CY) || 1;
      q.vx -= ((q.x - CX) / d) * T.gravity * dt;
      q.vy -= ((q.y - CY) / d) * T.gravity * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      // Wasser in der Luft kühlt ab
      if (q.heat > 0) {
        const reach = q.r + 1.3;
        let n = 0;
        if (this.sim.countInCircle(q.x, q.y, reach) > 0) n = this.sim.removeInCircle(q.x, q.y, reach, 4);
        if (this.sim.melt(q.x, q.y, reach) > 0) n += T.need; // Eis: sofort gelöscht
        if (n > 0) {
          q.heat -= n / T.need;
          this.steam(q, Math.min(3, Math.ceil(n / 2)), 1.5);
          this.emitThrottled(this, 'steam', { x: q.x, y: q.y }, 0.3);
          if (q.heat <= 0) {
            q.heat = 0;
            q.vx *= 0.3;
            q.vy *= 0.3;
            this.steam(q, 8, 2.5);
          }
        }
      }
      if (q.heat > 0 && this.rng() < dt * (q.kind === 'meteor' ? 30 : 14)) {
        this.spawn('spark', q, { vx: -q.vx * 0.15 + (this.rng() - 0.5) * 4, vy: -q.vy * 0.15 + (this.rng() - 0.5) * 4, life: 0.35 + this.rng() * 0.35, size: 0.2 + q.r * 0.14 });
      }
      if (this.terrain.dist(q.x, q.y) < q.r * 0.5) this._impact(q);
      else if (q.t > 9 || d > SKY_R + 6) q.dead = true;
    }
    this.projectiles = this.projectiles.filter((q) => !q.dead);
  }

  _impact(q) {
    q.dead = true;
    const angle = angleOf(q.x, q.y);
    const r = this.surface(angle);
    const p = polar(angle, r);
    if (q.heat <= 0) {
      for (let i = 0; i < 6; i++) this.spawn('rock', p, { rise: 3 + this.rng() * 7, tangent: (this.rng() - 0.5) * 12, life: 0.6, size: q.r * 0.3 });
      return;
    }
    const big = q.kind === 'meteor';
    if (big) {
      this.emit('meteor', { x: p.x, y: p.y });
      this.rings.push({ x: p.x, y: p.y, t: 0, life: 0.5, from: 1, to: 8, rgb: '255,150,70' });
    }
    this.sparks(p, big ? 22 : 7);
    const reach = big ? 5.5 : 3.2;
    for (const e of this.entities) {
      if ((e.type === 'house' || e.type === 'garden') && Math.hypot(e.x - p.x, e.y - p.y) < reach) {
        if (e.type === 'house') e.ignite();
        else e.scorch();
      }
    }
    if (this.patches.length < 12) {
      this.patches.push({ angle, r, life: big ? 6 : 2.5, heat: big ? 1 : 0.6, seed: this.rng(), _acc: 0 });
    }
  }

  _updatePatches(dt) {
    for (const f of this.patches) {
      f.life -= dt;
      const p = polar(f.angle, f.r + 0.8);
      const n = this.drain(f, p.x, p.y, 2.2, 50, dt);
      if (n > 0) {
        f.heat -= n / 12;
        this.steam(p, Math.min(2, n), 1.5);
      }
    }
    this.patches = this.patches.filter((f) => f.life > 0 && f.heat > 0);
  }

  _updateEffects(dt) {
    for (const f of this.effects) {
      f.t += dt;
      const d = Math.hypot(f.x - CX, f.y - CY) || 1;
      const ux = (f.x - CX) / d;
      const uy = (f.y - CY) / d;
      const g = f.kind === 'steam' ? -3 : f.kind === 'star' ? 0 : f.kind === 'petal' ? 7 : GRAVITY * 0.75;
      f.vx -= ux * g * dt;
      f.vy -= uy * g * dt;
      const drag = f.kind === 'steam' ? 1.6 : f.kind === 'star' ? 3 : f.kind === 'petal' ? 1.8 : 0.4;
      const k = Math.exp(-drag * dt);
      f.vx *= k;
      f.vy *= k;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if ((f.kind === 'rock' || f.kind === 'goo') && this.terrain.dist(f.x, f.y) < 0) {
        f.vx = 0;
        f.vy = 0;
        f.x -= f.vx * dt;
      }
    }
    this.effects = this.effects.filter((f) => f.t < f.life);
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter((r) => r.t < r.life);
  }

  // ── Ablauf ──

  update(dt, moon) {
    this.time += dt;
    this.moon = moon || null;
    if (this.terrain.version !== this._version) {
      this._version = this.terrain.version;
      for (const e of this.entities) e.reanchor();
      for (const f of this.patches) f.r = this.surface(f.angle);
    }
    if (this._pending.length) {
      for (const e of this._pending) e.init?.();
      this._pending.length = 0;
    }
    const bodies = [];
    for (const e of this.entities) {
      e.preStep?.(dt);
      if (e.body) bodies.push(e.body);
    }
    if (bodies.length) this.sim.coupleBodies(bodies, dt);
    for (const e of this.entities) {
      e.t += dt;
      e.update(dt);
    }
    this._updateProjectiles(dt);
    this._updatePatches(dt);
    this._updateEffects(dt);
    this._checkGoals();
    this._checkFail(dt);
  }

  _goalGroups() {
    const groups = new Map();
    for (const e of this.entities) {
      if (!e.goalKey) continue;
      if (!groups.has(e.goalKey)) groups.set(e.goalKey, []);
      groups.get(e.goalKey).push(e);
    }
    return groups;
  }

  _checkGoals() {
    for (const [key, list] of this._goalGroups()) {
      if (this._goalsDone.has(key) || !list.every((e) => e.done)) continue;
      this._goalsDone.add(key);
      const last = list.reduce((a, b) => (b.doneAt > a.doneAt ? b : a));
      this.emit('goal', { x: last.x, y: last.y, label: LABELS[key][list.length > 1 ? 1 : 0] });
    }
  }

  _checkFail(dt) {
    if (this._fail || this.isWon()) return;
    const water = this.sim.totalWater() + (this.moon?.cloud ?? 0);
    if (this._initialWater === null || this.time < 2) {
      this._initialWater = Math.max(this._initialWater ?? 0, water);
      return;
    }
    if (this._initialWater === 0) return;
    let need = 0;
    let cistern = 0;
    let wyrm = null;
    for (const e of this.entities) {
      if (e.done) continue;
      if (e.type === 'cistern') cistern = Math.max(cistern, e.waterNeed);
      else need += e.waterNeed;
      if (e.type === 'wyrm') wyrm = e;
    }
    let reason = null;
    if (wyrm && water < Math.max(500, Math.min(wyrm.hp / 1.6, this._initialWater * 0.3))) {
      reason = 'Der Sonnenwurm hat das Meer verdampft.';
    } else if (water < (need + cistern) * 0.9) {
      reason = this.entities.some((e) => e.type === 'drinker' && !e.done)
        ? 'Die Durstlinge haben das Meer leergetrunken.'
        : 'Das Wasser reicht nicht mehr, um alle Ziele zu erfüllen.';
    }
    this._failT = reason ? this._failT + dt : 0;
    if (this._failT > 2.5) this._fail = reason;
  }

  goals() {
    const out = [];
    for (const [key, list] of this._goalGroups()) {
      const doneCount = list.filter((e) => e.done).length;
      const done = doneCount === list.length;
      const progress = done ? 1 : list.reduce((s, e) => s + e.progress, 0) / list.length;
      const detail = list.length > 1 ? `${doneCount} / ${list.length}` : list[0].detail();
      out.push({ key, label: LABELS[key][list.length > 1 ? 1 : 0], done, progress, detail });
    }
    return out;
  }

  isWon() {
    let any = false;
    for (const e of this.entities) {
      if (!e.goalKey) continue;
      if (!e.done) return false;
      any = true;
    }
    return any;
  }

  failReason() {
    return this._fail;
  }

  shards() {
    let found = 0;
    let total = 0;
    for (const e of this.entities) {
      if (e.type !== 'shard') continue;
      total++;
      if (e.done) found++;
    }
    return { found, total };
  }

  // ── Zeichnen ──

  draw(ctx, camera, time) {
    const px = 1 / camera.scale; // Zellen je CSS-Pixel
    if (!this._sorted) this._sorted = [...this.entities].sort((a, b) => LAYER[a.type] - LAYER[b.type]);
    ctx.save();
    ctx.translate(camera.ox, camera.oy);
    ctx.scale(camera.scale, camera.scale);
    ctx.lineJoin = 'round';
    // Auf kleinen Schirmen wachsen die winzigen Wesen um ihren Fußpunkt, damit man sie erkennt.
    // Schwimmkörper, Zonen und verbundene Teile bleiben maßstäblich, weil sie zur Physik passen müssen.
    const boost = clamp(4.5 / camera.scale, 1, 1.35);
    const enlarge = (e) => {
      if (boost === 1 || !SMALL_TYPES.has(e.type)) return;
      ctx.translate(e.x, e.y);
      ctx.scale(boost, boost);
      ctx.translate(-e.x, -e.y);
    };
    for (const e of this._sorted) {
      ctx.save();
      enlarge(e);
      e.draw(ctx, time);
      ctx.restore();
    }
    this._drawPatches(ctx, time);
    this._drawProjectiles(ctx, time);
    this._drawEffects(ctx);
    for (const e of this._sorted) {
      ctx.save();
      enlarge(e);
      e.drawOver(ctx, time, px);
      ctx.restore();
    }
    ctx.restore();
  }

  _drawPatches(ctx, time) {
    for (const f of this.patches) {
      const p = polar(f.angle, f.r);
      const s = clamp(f.heat * Math.min(1, f.life / 1.5), 0, 1);
      local(ctx, p.x, p.y, f.angle);
      glow(ctx, 0, -1, 4, '255,110,30', 0.5 * s);
      flame(ctx, -0.9, 0.2, 1.4 * s, 2.4 * s, time, f.seed);
      flame(ctx, 0.8, 0.2, 1.7 * s, 3 * s, time, f.seed + 2);
      ctx.restore();
    }
  }

  _drawProjectiles(ctx, time) {
    for (const q of this.projectiles) {
      const hot = q.heat > 0;
      const speed = Math.hypot(q.vx, q.vy) || 1;
      if (hot) {
        const len = q.r * (q.kind === 'meteor' ? 6.5 : 5);
        const tx = q.x - (q.vx / speed) * len;
        const ty = q.y - (q.vy / speed) * len;
        const nx = -q.vy / speed;
        const ny = q.vx / speed;
        const g = ctx.createLinearGradient(q.x, q.y, tx, ty);
        g.addColorStop(0, 'rgba(255,200,80,0.9)');
        g.addColorStop(1, 'rgba(255,60,30,0)');
        poly(ctx, [q.x + nx * q.r, q.y + ny * q.r, tx, ty, q.x - nx * q.r, q.y - ny * q.r], g);
        glow(ctx, q.x, q.y, q.r * 4, '255,140,40', 0.6 * q.heat + 0.15);
      }
      ctx.save();
      ctx.translate(q.x, q.y);
      ctx.rotate(q.t * 3 + q.seed * 6);
      const pts = [];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        const r = q.r * (0.85 + 0.35 * ((q.seed * 37 + i * 0.61) % 1));
        pts.push(Math.cos(a) * r, Math.sin(a) * r);
      }
      poly(ctx, pts, hot ? '#ffb23e' : '#6b6488', hot ? '#8a2418' : INK, 0.3);
      if (hot) {
        circle(ctx, q.r * 0.15, -q.r * 0.1, q.r * 0.45 * q.heat, '#fff0a8');
        if (q.kind === 'meteor') line(ctx, -q.r * 0.6, q.r * 0.1, -q.r * 0.1, q.r * 0.55, '#8a2418', 0.25);
      }
      ctx.restore();
    }
  }

  _drawEffects(ctx) {
    for (const f of this.effects) {
      const k = 1 - f.t / f.life;
      if (f.kind === 'steam') {
        circle(ctx, f.x, f.y, f.size * (1 + (1 - k) * 1.6), `rgba(228,242,255,${0.42 * k})`);
      } else if (f.kind === 'spark') {
        circle(ctx, f.x, f.y, f.size * (0.4 + k), `rgba(255,${Math.round(110 + 130 * k)},60,${Math.min(1, k * 1.5)})`);
      } else if (f.kind === 'drop') {
        circle(ctx, f.x, f.y, f.size, `rgba(160,242,240,${Math.min(1, k * 1.6)})`);
      } else if (f.kind === 'star') {
        const s = f.size * (0.5 + k);
        ctx.save();
        ctx.globalAlpha *= Math.min(1, k * 1.7);
        poly(ctx, [f.x, f.y - s * 1.8, f.x + s * 0.35, f.y - s * 0.35, f.x + s * 1.8, f.y, f.x + s * 0.35, f.y + s * 0.35, f.x, f.y + s * 1.8, f.x - s * 0.35, f.y + s * 0.35, f.x - s * 1.8, f.y, f.x - s * 0.35, f.y - s * 0.35], f.color || '#fff0a6');
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalAlpha *= Math.min(1, k * 2);
        if (f.kind === 'petal') oval(ctx, f.x, f.y, f.size, f.size * 0.55, f.color, f.spin + f.t * 4);
        else if (f.kind === 'goo') circle(ctx, f.x, f.y, f.size * (0.5 + k * 0.5), f.color);
        else circle(ctx, f.x, f.y, f.size, '#4a3f66');
        ctx.restore();
      }
    }
    for (const r of this.rings) {
      const f = r.t / r.life;
      ctx.beginPath();
      ctx.arc(r.x, r.y, lerp(r.from, r.to, ease(f)), 0, TAU);
      ctx.strokeStyle = `rgba(${r.rgb},${0.8 * (1 - f)})`;
      ctx.lineWidth = 0.9 * (1 - f) + 0.15;
      ctx.stroke();
    }
  }
}
