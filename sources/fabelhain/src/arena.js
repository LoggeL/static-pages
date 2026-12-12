import { CREATURES as C, TYPES as T, FIELD, HALF, WIDTH, waveAt, BIOMES, sprite } from './data.js';
import { options } from './storage.js';
import { pic, picture, $, url, clamp } from './media.js';
import { drawBossFloor, drawBossEffects } from './bossfx.js';
const PI = Math.PI,
  TAU = PI * 2,
  sin = Math.sin,
  cos = Math.cos;
const ease = (p) => p * p * (3 - 2 * p),
  lin = (a, b, p) => a + (b - a) * p;
const teamColors = [
  { ring: '#31b7ff', hp: ['#87e4ff', '#178fff'] },
  { ring: '#ff9c31', hp: ['#ffda79', '#ff7516'] },
];
function teamMark(g, x, y, r, enemy) {
  g.fillStyle = teamColors[enemy ? 1 : 0].ring;
  g.strokeStyle = '#09182a';
  g.lineJoin = 'round';
  g.lineWidth = Math.max(1.4, r * 0.39);
  g.beginPath();
  if (enemy) {
    g.moveTo(x, y + r * 1.24);
    g.lineTo(x - r * 1.1, y - r * 0.85);
    g.lineTo(x + r * 1.1, y - r * 0.85);
    g.closePath();
  } else g.arc(x, y, r, 0, TAU);
  g.fill();
  g.stroke();
}
function ellipse(g, x, y, w, h, color, angle = 0) {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, Math.max(0, w), Math.max(0, h), angle, 0, TAU);
  g.fill();
}
function radial(g, x, y, r, color, strength = 1) {
  const s = g.createRadialGradient(x, y, 0, x, y, r);
  s.addColorStop(0, color);
  s.addColorStop(1, color + '00');
  g.save();
  g.globalAlpha *= strength;
  g.fillStyle = s;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
  g.restore();
}
function round(g, x, y, w, h, r, c) {
  if (w <= 0) return;
  g.fillStyle = c;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}
function line(g, points, color, w) {
  g.beginPath();
  g.strokeStyle = color;
  g.lineWidth = w;
  g.lineJoin = g.lineCap = 'round';
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}
function star(g, x, y, r, points = 5, fill = '#ffdc61') {
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const theta = (PI * i) / points - PI / 2,
      s = i % 2 ? r * (points === 4 ? 0.27 : 0.53) : r;
    g.lineTo(x + cos(theta) * s, y + sin(theta) * s);
  }
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}
function label(g, text, x, y, size, color, stroke = '#081423') {
  g.font = `1000 ${size}px Nunito, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.strokeStyle = stroke;
  g.lineWidth = Math.max(2, size * 0.19);
  g.strokeText(text, x, y);
  g.fillStyle = color;
  g.fillText(text, x, y);
}
function ring(g, x, y, w, h, color, width = 1, angle = 0) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.ellipse(x, y, Math.max(0, w), Math.max(0, h), angle, 0, TAU);
  g.stroke();
}
function bolt(g, x, y, x2, y2, t, c, d) {
  const pts = [[x, y]],
    dx = x2 - x,
    dy = y2 - y,
    mag = Math.max(1, Math.hypot(dx, dy));
  for (let k = 1; k < 7; k++) {
    const n = sin(k * k * 227 + Math.floor(t / 48) * 3.1) * d * 0.095;
    pts.push([x + (dx * k) / 7 + (n * dy) / mag, y + (dy * k) / 7 - (n * dx) / mag]);
  }
  pts.push([x2, y2]);
  line(g, pts, c, d * 0.064);
  line(g, pts, '#fffacc', d * 0.021);
}
function tile(g, cell, fill, stroke, width = 1, scale = 1) {
  g.save();
  g.translate(cell.x, cell.y);
  g.scale(scale, scale);
  if (fill) {
    g.fillStyle = fill;
    g.fill(cell.shape);
  }
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.lineJoin = 'round';
    g.stroke(cell.shape);
  }
  g.restore();
}
function hex(r, h) {
  const shape = new Path2D(),
    corners = [];
  for (let i = 0; i < 6; i++) corners.push([(sin((i * PI) / 3) * r) / 0.8660254, -cos((i * PI) / 3) * h]);
  shape.moveTo(r / 2, -h * 0.75);
  for (let i = 1; i <= 6; i++) {
    const [x, y] = corners[i % 6],
      [a, b] = corners[(i + 1) % 6];
    shape.arcTo(x, y, a, b, Math.max(2, r * 0.125));
  }
  shape.closePath();
  return shape;
}
function shade(g, col1, col2, y, h) {
  const a = g.createLinearGradient(0, y, 0, y + h);
  a.addColorStop(0, col1);
  a.addColorStop(1, col2);
  return a;
}
export class Arena {
  constructor() {
    this.canvas = $('arena');
    this.g = this.canvas.getContext('2d');
    this.ground = $('ground').getContext('2d');
    this.cells = [];
    this.units = [];
    this.board = new Map();
    this.selected = null;
    this.drag = null;
    this.hover = -1;
    this.highlight = null;
    this.pulses = [];
    this.bg = '';
    this.battle = false;
    this.last = -999;
    new ResizeObserver(() => this.resize()).observe($('stage'));
    this.resize();
  }
  resize() {
    const { width: w, height: h } = $('stage').getBoundingClientRect();
    this.ready = w > 0 && h > 0;
    if (!this.ready) return;
    this.w = w;
    this.h = h;
    const phone = matchMedia('(max-aspect-ratio: 1/1) and (max-width: 1000px)').matches;
    this.phone = phone;
    const wide = w / h;
    const pitch = (this.d = Math.min(
      (w * (phone ? 0.956 : wide < 1.78 ? 0.682 : 0.621)) / 7.5,
      h * (phone ? 0.16 : 0.201)
    ));
    const top = phone
      ? clamp(w * 0.145, 52, 89)
      : Math.max(h * 0.171, parseFloat(getComputedStyle(document.documentElement).fontSize) * 5.25);
    const gap = (this.gap = pitch * 0.13);
    // Larger parties need room for health bars in the adjacent ranks.
    const dense = clamp(((this.partySize || 6) - 7) / 8, 0, 1);
    this.shrink = 1 - dense * (phone ? 0.138 : 0.268);
    this.unit = Math.min(pitch * (phone ? 0.855 : 0.9), (h - top) * 0.22) * this.shrink;
    const a = top + this.unit * (this.celestial ? 1.47 : 1.04) + (phone && this.celestial ? 7 : 0);
    const step = (this.step = Math.min(pitch * (phone ? 0.81 : 0.747), (h - a - gap - 4) / 5.7));
    const y0 = a + Math.max(0, h - a - gap - step * 5.7 - 4) * 0.5;
    this.size = Math.max(0.6, pitch / 106);
    this.cells = Array.from({ length: FIELD }, (_, p) => {
      const row = Math.floor(p / 7),
        zy = row / 5;
      const scale = 1 + (zy - 0.5) * (phone ? 0.025 : 0.083);
      const x = w / 2 + ((p % 7) + 0.5 * (row % 2) - 3.25) * pitch * scale;
      const y = y0 + row * step + (row > 2 ? gap : 0);
      return { x, y, row, scale, shape: hex(pitch * scale * 0.48, step * 0.642), pos: p };
    });
    this.forestHeight = $('forest').clientHeight;
    this.quality = options.quality ?? 2;
    this.ratio = Math.min([1, 1.5, 2.5][this.quality], Math.max(1, devicePixelRatio));
    const width = Math.round(w * this.ratio),
      height = Math.round(h * this.ratio);
    for (const g of [this.g, this.ground]) {
      const c = g.canvas;
      if (c.width !== width) c.width = width;
      if (c.height !== height) c.height = height;
      g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = this.quality === 2 ? 'high' : 'medium';
    }
    this.positionKeys();
    this.drawFloor();
    this.nextFrame = 0;
    this.last = -999;
  }
  positionKeys() {
    for (const btn of $('hexes').children) {
      const cell = this.cells[+btn.dataset.pos];
      Object.assign(btn.style, {
        left: cell.x + 'px',
        top: cell.y + 'px',
        width: this.d * 0.95 + 'px',
        height: this.step * 0.96 + 'px',
      });
    }
  }
  update(s, units, battle = false) {
    this.units = units;
    this.board = new Map(units.map((u) => [u.pos, u]));
    this.battle = battle;
    this.biome = waveAt(s.wave).biome;
    this.gear = new Map(s.roster.map((u) => [u.uid, u.gear || []]));
    this.visible = [];
    for (const u of units) {
      const base = sprite(u.id, u.star);
      picture(base);
      if (!options.reduce) {
        for (const pose of ['_wind', '_hit', '_cast']) picture(base + pose);
        if (u.id >= 30) picture(base + '_rage');
      }
      for (const id of this.gear.get(u.uid) || []) picture('g' + id);
    }
    const tallBoss = units.some((u) => C[u.id].boss && u.pos < WIDTH);
    const relayout = !this.ready || this.celestial !== tallBoss || this.partySize !== units.length;
    this.celestial = tallBoss;
    this.partySize = units.length;
    const bg = BIOMES[this.biome].key;
    if (bg !== this.bg) {
      this.bg = bg;
      $('forest').src = url(bg);
      $('game').dataset.biome = this.biome;
    }
    this.last = -999;
    this.nextFrame = 0;
    // The title screen can hide the stage before its first measurement.
    // Prepare the buttons now and position them once the stage is visible.
    $('hexes').innerHTML = battle
      ? ''
      : Array.from({ length: FIELD }, (_, pos) => {
          const u = this.board.get(pos);
          if (pos < HALF && !u) return '';
          const name = u
            ? (u.enemy ? 'Gegner ' : '') +
              C[u.id].name +
              ', ' +
              u.star +
              (u.star === 1 ? ' Stern' : ' Sterne')
            : 'Freies Feld ' + ((pos % WIDTH) + 1) + ', Reihe ' + (Math.floor(pos / WIDTH) - 2);
          return `<button type="button" class="hex-key" data-pos="${pos}" aria-label="${name}"></button>`;
        }).join('');
    if (relayout) this.resize();
    else {
      this.drawFloor();
      this.positionKeys();
    }
  }
  drawFloor() {
    const g = this.ground,
      d = this.d,
      grid = options.grid ?? 70;
    g.clearRect(0, 0, this.w, this.h);
    // The static grid can fade entirely. Selection and danger are on the live canvas.
    if (!grid) return;
    g.globalAlpha = Math.min(1, (this.battle ? 0.31 : 1) * (grid / 70));
    const weight = 1 + Math.max(0, grid - 70) / 40;
    const edge = ['#35572b77', '#6b342978', '#23285d80', '#1c545c96', '#3b3d5598', '#64324f94'][
      this.biome || 0
    ];
    const tint = ['#15351521', '#5a2a1921', '#21234d24', '#0b536a1d', '#23374219', '#4c1c351a'][
      this.biome || 0
    ];
    for (const cell of this.cells) {
      const mine = cell.pos >= HALF;
      g.save();
      g.translate(0, Math.max(d * 0.018, 1));
      tile(g, cell, mine ? tint : '#2418080b', edge, weight * Math.max(1, d * 0.0145));
      g.restore();
      tile(
        g,
        cell,
        mine ? '#ceffa50b' : '#f9d5790a',
        mine ? '#fffbd184' : '#ffe6b94a',
        weight * Math.max(1.2, d * 0.014)
      );
    }
    const cy = (this.cells[14].y + this.cells[21].y) / 2;
    if (!this.phone)
      for (const k of [1, -1]) {
        const x = this.w / 2 + k * d * 3.94,
          y = cy;
        g.save();
        g.translate(x, y);
        g.scale(k, 1);
        line(
          g,
          [
            [d * 0.035, 0],
            [d * 0.3, 0],
          ],
          '#ffebb5ad',
          d * 0.018
        );
        star(g, 0, 0, d * 0.084, 4, '#fff4c2ed');
        g.restore();
      }
    g.globalAlpha = 1;
  }
  hit(clientX, clientY, drop = false) {
    const rect = this.canvas.getBoundingClientRect(),
      x = clientX - rect.left,
      y = clientY - rect.top;
    if (x < 0 || y < 0 || x > this.w || y > this.h) return -1;
    if (!drop) {
      for (const c of this.cells.slice().reverse()) {
        const u = this.board.get(c.pos);
        if (!u) continue;
        const r = (C[u.id].boss ? 1.32 : 1) * this.unit;
        if (Math.hypot((x - c.x) / (0.46 * r), (y - c.y + r * 0.22) / (0.5 * r)) < 1) return c.pos;
      }
    }
    let best = -1,
      min = 1;
    for (const c of this.cells) {
      const dist = Math.hypot((x - c.x) / (0.57 * this.d * c.scale), (y - c.y) / (0.66 * this.step));
      if (dist < min) {
        min = dist;
        best = c.pos;
      }
    }
    return best;
  }
  pulse(pos, kind = 'place') {
    if (pos < 0 || pos >= FIELD) return;
    this.pulses.push({ pos, time: performance.now(), kind });
  }
  ambient(now) {
    if (options.reduce || options.particles === false) return;
    const { w, h, g, d } = this;
    const style = ['#fff377', '#ffbd5c', '#b6edff', '#b7f9ff', '#fff3ad', '#ffa699'][this.biome ?? 0];
    const count = this.quality === 0 ? 12 : 38;
    g.save();
    for (let i = 1; i <= count; i++) {
      const f = (((i * 1.632241 - now / (16040 + (i % 6) * 3900)) % 1) + 1) % 1;
      const x = (((i * i * 1.82412234) % 1) * 1.1 - 0.05) * w + sin(i + now * 0.0006) * 0.18 * d;
      const y = f * h,
        o = sin(f * PI) * (0.45 + 0.42 * sin(i + now * 0.00186));
      const r = (0.008 + (i % 4) * 0.005) * d;
      g.globalAlpha = o * (Math.abs(x / w - 0.5) > 0.28 ? 1 : 0.6);
      radial(g, x, y, r * 4, style, 0.7);
      ellipse(g, x, y, r * 0.58, r * 0.58, '#fffbc1');
    }
    // Lens glints follow the positions of the crystals on the forest's banks.
    if (!this.biome && !this.phone) {
      for (let i = 0; i < 4; i++) {
        const zx = i % 2 ? 0.083 : 0.137,
          zy = i % 2 ? 0.619 : 0.265;
        const x = (i >= 2 ? 1 - zx : zx) * w,
          y = zy * this.forestHeight;
        g.globalAlpha = Math.max(0, sin(now * 0.0018 + i * 12.23)) ** 8;
        radial(g, x, y, d * 0.26, '#6bf2ff', 0.85);
        star(g, x, y, d * 0.096, 4, '#efffff');
      }
    }
    g.restore();
  }
  liveHit(clientX, clientY) {
    const bounds = this.canvas.getBoundingClientRect();
    const x = clientX - bounds.left,
      y = clientY - bounds.top;
    for (let i = this.visible.length - 1; i >= 0; i--) {
      const p = this.visible[i];
      if (p.u.hp && Math.hypot((x - p.cx) / p.s, (y - p.cy) / p.s) < 0.57) return p.u.uid;
    }
  }
  draw(now, battle = null) {
    if (!this.ready) return;
    const idle = !battle && options.reduce && !this.pulses.length;
    if (
      idle &&
      this.staticReady &&
      this.last >= 0 &&
      this.lastHover === this.hover &&
      this.lastHighlight === this.highlight
    )
      return;
    // Carry fractional milliseconds across frames so a 60 Hz display doesn't
    // drop to 30 FPS on a slightly early callback. Simulation time is independent.
    const interval = this.quality === 0 ? 1000 / 30 : !battle || this.quality === 1 ? 1000 / 60 : 0;
    if (interval && now + 1 < this.nextFrame) return;
    const late = now - this.nextFrame;
    this.nextFrame = (late >= interval || !this.nextFrame ? now : this.nextFrame) + interval;
    this.last = now;
    this.lastHover = this.hover;
    this.lastHighlight = this.highlight;
    this.staticReady = idle;
    const { g, d, cells, w, h } = this,
      t = battle ? battle.t : 0,
      units = battle ? battle.units : this.units;
    g.clearRect(0, 0, w, h);
    this.ambient(now);
    if (!units.length) return;
    const events = battle?.events || [];
    const byId = new Map(units.map((u) => [u.uid, u]));
    const hover = this.hover,
      sel = units.find((u) => u.uid === this.selected);
    const drag = this.drag;
    if (!battle) {
      for (const c of cells) {
        const u = this.board.get(c.pos),
          mine = c.pos >= HALF;
        const selected = u && u.uid === this.selected;
        const highlighted = u && this.highlight?.includes(u.uid);
        const good = this.itemDrag ? mine && u : mine && (drag != null || this.selected > 0) && !selected;
        const focus = c.pos === hover && (this.itemDrag ? mine && u : drag == null || mine);
        if (selected || highlighted || focus || good) {
          const a = highlighted || selected;
          tile(
            g,
            c,
            a ? '#ffe47775' : focus ? '#98fff465' : '#82ffcb20',
            a ? '#fff2a3' : focus ? '#fffbd8' : '#d0ffec9c',
            a || focus ? 2.45 : 1.55
          );
          if (good && !u) {
            const size = d * (focus ? 0.085 : 0.05);
            line(
              g,
              [
                [c.x - size, c.y],
                [c.x + size, c.y],
              ],
              '#ecffdbaf',
              1.8
            );
            line(
              g,
              [
                [c.x, c.y - size],
                [c.x, c.y + size],
              ],
              '#ecffdbaf',
              1.8
            );
          }
        }
      }
    }
    const poses = new Map();
    for (const u of units) {
      const cell = cells[u.pos],
        boss = C[u.id].boss,
        ally = !u.enemy;
      const p = {
        ...cell,
        u,
        dx: 0,
        dy: 0,
        hop: 0,
        tilt: 0,
        alpha: 1,
        flash: 0,
        attack: null,
        frame: '',
        face: u.face ?? (ally ? 1 : -1),
      };
      let s = this.unit * cell.scale * (boss ? 1.33 : 1 + (u.star - 1) * (this.phone ? 0.04 : 0.056));
      const active = !battle && (hover === cell.pos || sel === u || this.highlight?.includes(u.uid));
      if (active) s *= 1.08;
      p.s = s;
      const fliers = [3, 4, 16, 18, 21, 26, 29, 30, 31].includes(u.id);
      if (!options.reduce) {
        const phase = now * 0.0026 + u.uid * 4.69731;
        if (fliers) p.hop += s * (0.047 + 0.038 * sin(phase * 1.4));
        else p.hop += s * (0.008 + 0.01 * sin(phase));
        if (active) p.hop += s * 0.045;
      }
      if (drag === u.uid) p.alpha = 0.34;
      if (!u.hp) p.alpha = 0;
      if (battle) {
        for (const ev of events) {
          const elapsed = t - ev.t;
          if (elapsed < 0) continue;
          if (ev.a === u.uid) {
            if (ev.type === 'move' && elapsed < ev.duration) {
              const f = elapsed / ev.duration;
              const start = cells[ev.from];
              p.x = lin(start.x, cell.x, ease(f));
              p.y = lin(start.y, cell.y, ease(f));
              if (!options.reduce) {
                p.hop += 4 * f * (1 - f) * s * (ev.jump ? 0.76 : 0.145);
                p.frame = f < 0.23 || f > 0.79 ? '_wind' : '_hit';
              }
              if (start.x !== cell.x) p.face = start.x < cell.x ? 1 : -1;
            }
            if (ev.type === 'attack' && elapsed < ev.duration + 175) p.attack = ev;
            if (!options.reduce && ev.type === 'phase' && elapsed < 650)
              p.special = u.id >= 30 && ev.phase === 3 ? '_rage' : '_cast';
            if (!options.reduce && ev.type === 'hazard' && elapsed < ev.duration + 100) {
              const f = elapsed / ev.duration;
              if (f < 0.24) p.special = '_wind';
              else if (f > 0.65) p.special = u.id >= 30 && ev.phase === 3 ? '_rage' : '_cast';
            }
            if (ev.type === 'death' && !u.hp) {
              const q = Math.min(1, elapsed / 450);
              p.alpha = 1 - q;
              p.hop += q * s * 0.28;
              p.tilt = q * 0.26 * p.face;
            }
          }
          if (ev.b === u.uid && ev.type === 'damage' && elapsed < 150) {
            p.flash = 1 - elapsed / 150;
            if (!options.reduce) {
              p.dx += p.face * -sin((elapsed / 150) * PI) * s * 0.05;
              p.tilt = -p.face * 0.082 * p.flash;
            }
          }
        }
      }
      if (p.attack) {
        const ev = p.attack,
          target = byId.get(ev.b);
        if (target) {
          const to = cells[target.pos],
            dir = Math.atan2(to.y - p.y, to.x - p.x);
          if (Math.abs(to.x - p.x) > 10) p.face = to.x > p.x ? 1 : -1;
          const f = (t - ev.t) / ev.duration;
          const bump = f < 1 ? sin((f * PI) / 2) : Math.max(0, 1 - (t - ev.t - ev.duration) / 175);
          const amount = bump * s * (ev.ranged ? 0.055 : 0.21);
          if (!options.reduce) {
            // Four independently drawn full-body poses. Keep the point of contact
            // on the hex fixed while the monster braces, strikes and recovers.
            const recovery = t - ev.t - ev.duration;
            p.frame = f < 0.27 || recovery > 85 ? '_wind' : ev.spell && f < 1.02 ? '_cast' : '_hit';
            p.dx += cos(dir) * amount;
            p.dy += sin(dir) * amount;
            p.hop += s * 0.08 * sin(bump * PI);
            p.tilt += p.face * bump * (ev.ranged ? 0.065 : 0.125);
          }
        }
      }
      if (p.special) p.frame = p.special;
      if (!battle && active && hover === cell.pos) p.focus = true;
      p.cx = p.x + p.dx;
      p.cy = p.y + p.dy - p.hop - s * 0.281;
      poses.set(u.uid, p);
    }
    if (battle?.boss) drawBossFloor(this, battle, poses);
    for (const p of poses.values()) if (p.alpha > 0) this.shadow(p, battle);
    const sorted = [...poses.values()].filter((p) => p.alpha > 0).sort((a, b) => a.y + a.dy - b.y - b.dy);
    this.visible = sorted;
    for (const p of sorted) this.monster(p, t);
    if (battle?.boss) drawBossEffects(this, battle, poses);
    if (!battle) for (const p of sorted) this.equipment(p);
    this.pulses = this.pulses.filter((ev) => now - ev.time < 1080);
    for (const ev of this.pulses) this.flash(ev, now);
    for (const p of sorted) this.bars(p);
    if (battle) {
      const popups = [];
      for (const ev of events) this.fx(ev, t, poses, popups);
      for (const n of popups) {
        g.save();
        g.globalAlpha = n.opacity;
        label(g, n.text, n.x, n.y, n.size, n.col);
        g.restore();
      }
    }
  }
  shadow(p, battle) {
    const { g } = this,
      { x, y, s, u, alpha } = p;
    g.save();
    g.globalAlpha = alpha;
    const col = options.colorblind ? teamColors[u.enemy ? 1 : 0].ring : u.enemy ? '#ff6460' : '#32edb3';
    const w = s * 0.534;
    g.translate(x, y + s * 0.056);
    g.scale(1, 0.39);
    radial(g, 0, 0, w, '#192725', 0.94);
    ellipse(g, 0, 0, w * 0.71, w * 0.64, '#141e3060');
    if (!battle || p.focus || options.colorblind) {
      g.globalAlpha *= 0.9;
      const pale = u.enemy ? '#ffcf94' : '#c8fff3';
      if (options.colorblind && u.enemy) g.setLineDash([s * 0.17, s * 0.09]);
      ring(g, 0, 0, w * 0.91, w * 0.88, '#20271997', s * (options.colorblind ? 0.092 : 0.055));
      ring(g, 0, 0, w * 0.91, w * 0.88, col, s * (options.colorblind ? 0.065 : 0.037));
      ring(g, 0, 0, w * 0.887, w * 0.861, pale, s * 0.011);
    }
    g.restore();
  }
  monster(p, t) {
    const { g } = this,
      { cx, cy, s, u, alpha } = p;
    const alternate = p.frame && picture(sprite(u.id, u.star) + p.frame);
    const im = alternate?.naturalWidth ? alternate : pic(u.id, u.star);
    if (!im.naturalWidth) {
      this.staticReady = false;
      return;
    }
    const ratio = im.naturalWidth / im.naturalHeight;
    const sw = s * Math.min(1.16, ratio),
      sh = sw / ratio;
    const y = s * 0.43 - sh;
    g.save();
    g.globalAlpha = alpha;
    g.translate(cx, cy);
    g.rotate(p.tilt);
    if (u.shield > 0) {
      const grad = g.createLinearGradient(0, -s * 0.48, 0, s * 0.46);
      grad.addColorStop(0, '#52dfff22');
      grad.addColorStop(0.7, '#c6fbff3d');
      grad.addColorStop(1, '#43e4ffbd');
      ellipse(g, 0, 0, s * 0.58, s * 0.54, grad);
      ring(g, 0, 0, s * 0.58, s * 0.54, '#bbfaffbf', s * 0.023);
    }
    if (p.attack?.spell && options.particles !== false)
      radial(g, 0, 0, s * 0.78, T[C[u.id].element].color, 0.83);
    g.scale(p.face, 1);
    const flash = p.flash > 0.25 && options.particles !== false && this.quality > 0;
    if (flash) g.filter = 'brightness(' + (1 + p.flash * 0.9) + ')';
    g.drawImage(im, -sw / 2, y, sw, sh);
    if (flash) g.filter = 'none';
    if (u.burn > t) {
      for (let i = -1; i < 2; i++) {
        const x = i * s * 0.19,
          f =
            options.reduce || options.particles === false ? (i ? 0.14 : 0.26) : (t / 550 + i * 0.35 + 1) % 1;
        g.globalAlpha = 1 - f;
        radial(g, x, (0.32 - f * 0.45) * s, s * 0.2, '#ff6308');
        ellipse(g, x, (0.32 - f * 0.45) * s, s * 0.032, s * 0.067, '#ffca4c', f);
      }
    }
    g.restore();
    if (u.stun > t) {
      for (let i = 0; i < 3; i++) {
        const a = (TAU * i) / 3 + (options.reduce ? 0 : t * 0.006);
        star(g, cx + s * 0.32 * cos(a), cy - s * 0.35 + s * 0.06 * sin(a), s * 0.085);
      }
    }
    p.top = cy + Math.min(y, -s * 0.54);
  }
  equipment(p) {
    const loadout = this.gear.get(p.u.uid);
    if (!loadout?.length) return;
    const g = this.g,
      d = clamp(p.s * 0.235, 10, this.phone ? 16 : 24);
    const gap = d * 1.04;
    const x0 = p.x + p.s * 0.43 - gap * (loadout.length - 1) - d * 0.54;
    const y = p.y + p.s * 0.025;
    g.save();
    g.globalAlpha = p.alpha;
    loadout.forEach((id, i) => {
      const x = x0 + i * gap,
        im = picture('g' + id);
      round(g, x - 1, y - 1, d + 2, d + 2, d * 0.25, '#142234');
      round(g, x, y, d, d, d * 0.2, id >= 6 ? '#f7c958' : '#99b6ca');
      round(g, x + 1, y + 1, d - 2, d - 2, d * 0.19, '#12304d');
      if (im.naturalWidth) g.drawImage(im, x + 1, y + 1, d - 2, d - 2);
      else this.staticReady = false;
    });
    g.restore();
  }
  bars(p) {
    const { g } = this,
      { u, s } = p;
    if (!u.hp || !p.alpha || p.top === undefined) return;
    const boss = C[u.id].boss,
      col = options.colorblind
        ? teamColors[u.enemy ? 1 : 0].hp
        : u.enemy
          ? ['#ff8979', '#ec3435']
          : ['#a4f671', '#2fda70'];
    const w = (boss ? 1.13 : options.values ? 0.84 : 0.79) * s,
      n = clamp(s * (options.values ? 0.075 : 0.065), options.values ? 4.7 : 3.8, 9),
      x = p.cx - w / 2;
    const y = Math.max(9, Math.min(p.top - 1.6 * n, p.cy - s * 0.465 - 1.3 * n));
    g.save();
    g.globalAlpha = p.alpha;
    g.translate(x, y);
    round(g, -2, -2, w + 4, n * 1.61 + 4, n * 0.63, '#0e1925');
    round(g, 0, 0, w, n, n * 0.25, '#4d363d');
    round(g, 0, 0, w * clamp(u.hp / u.max, 0, 1), n, n * 0.28, shade(g, col[0], col[1], 0, n));
    for (let i = 1; i < Math.min(10, Math.ceil(u.max / 75)); i++) {
      const off = (i * w) / Math.min(10, Math.ceil(u.max / 75));
      g.fillStyle = '#06152150';
      g.fillRect(off, 0, Math.max(1, n / 6), n);
    }
    if (u.shield > 0) round(g, 0, 0, w * clamp(u.shield / u.max, 0, 1), n * 0.66, n * 0.2, '#d7fcff');
    round(g, 0, n + 1, w, n * 0.47, 1, '#25374b');
    round(g, 0, n + 1, Math.max(0, (w * u.mana) / 100), n * 0.47, 1, u.mana >= 100 ? '#fff7ab' : '#30cbe8');
    if (options.values) {
      const size = clamp(n * 1.8, 9.3, 15),
        digits = String(u.hp).length;
      const bonus = u.shield ? '+' + u.shield : '';
      const fit = Math.min(size, w / ((digits + bonus.length + 0.6) * 0.65));
      if (bonus && fit >= 8.6) {
        const off = (digits - bonus.length) * fit * 0.33;
        label(g, u.hp, w / 2 + off - digits * fit * 0.33 - 1, n * 0.74, fit, '#fff');
        label(g, bonus, w / 2 + off + bonus.length * fit * 0.33 + 1, n * 0.74, fit, '#93f6ff');
      } else label(g, u.hp, w / 2, n * 0.74, Math.min(size, w / (digits * 0.61)), '#fff');
    }
    if (options.colorblind) {
      const r = clamp(s * 0.07, 3.8, 8);
      teamMark(g, w + r * 0.72, n * 0.74, r, u.enemy);
    }
    const starSize = clamp(s * 0.083, 4.2, 11);
    const count = u.star;
    if (boss) {
      g.translate(w / 2, -n * 0.95);
      g.fillStyle = '#ffda65';
      g.strokeStyle = '#693413';
      g.lineWidth = 1.6;
      const r = n * 1.2;
      g.beginPath();
      g.moveTo(-r * 0.76, r * 0.45);
      g.lineTo(-r, -r * 0.52);
      g.lineTo(-r * 0.38, -r * 0.06);
      g.lineTo(0, -r * 0.94);
      g.lineTo(r * 0.38, -r * 0.06);
      g.lineTo(r, -r * 0.52);
      g.lineTo(r * 0.76, r * 0.45);
      g.closePath();
      g.stroke();
      g.fill();
    } else if (!u.enemy || u.star > 1) {
      for (let i = 0; i < count; i++) {
        const xx = options.values
            ? starSize * (0.18 + (i - count + 1) * 1.48)
            : -starSize * 0.25 + i * starSize * 1.62,
          yy = n * 0.55;
        star(g, xx, yy, starSize * 1.21, 5, '#4b320e');
        star(g, xx, yy, starSize, 5, '#ffca38');
        star(g, xx - starSize * 0.1, yy - starSize * 0.12, starSize * 0.65, 5, '#fff598');
      }
    }
    g.restore();
  }
  flash(ev, now) {
    const { g, d } = this,
      c = this.cells[ev.pos];
    const q = (now - ev.time) / 1080,
      merge = ev.kind === 'merge';
    if (!c || q > 1) return;
    g.save();
    g.globalAlpha = 1 - q;
    const col = merge ? '#ffe575' : '#adffd9';
    ring(g, c.x, c.y, (0.34 + q * 0.5) * d, (0.14 + q * 0.21) * d, col, d * 0.038 * (1 - q));
    radial(g, c.x, c.y - d * 0.27, d * 0.77, col, 0.9 * (1 - q));
    if (!options.reduce && options.particles !== false)
      for (let i = 0; i < (merge ? 18 : 8); i++) {
        const f = (i + 0.3) * 2.3999,
          k = 0.39 + q * ((i % 5) * 0.09 + 0.18);
        star(
          g,
          c.x + d * k * cos(f),
          c.y - d * (0.21 + q * 0.86) + sin(f) * k * d * 0.58,
          Math.abs(sin(i + q * PI)) * d * 0.073,
          4,
          col
        );
      }
    g.restore();
  }
  fx(ev, t, poses, popups) {
    const g = this.g,
      d = this.d,
      age = t - ev.t;
    if (age < 0) return;
    const a = poses.get(ev.a),
      b = poses.get(ev.b);
    if (!a) return;
    const el = C[a.u.id].element,
      tint = T[el].color;
    const { type, spell } = ev;
    const particles = options.particles !== false;
    if (type === 'attack' && b) {
      if (age >= ev.duration && !(spell && options.castLabels !== false && age < 720)) return;
      const f = clamp(age / ev.duration, 0, 1);
      const aid = a.u.enemy === b.u.enemy,
        col = aid ? '#78ffd2' : tint;
      g.save();
      if (particles && spell && f < 1) {
        const glow = Math.sin(PI * f);
        radial(g, a.cx, a.cy, d * 0.86, col, 0.64 * glow);
        g.globalAlpha = glow;
        for (let i = 0; i < 2; i++)
          ring(g, a.x, a.y, d * (0.67 - 0.11 * i) * f, d * (0.3 - 0.065 * i) * f, '#fff6dc', d * 0.022);
        g.globalAlpha = 1;
      }
      if (spell && options.castLabels !== false && age < 720) {
        const q = age / 720;
        g.globalAlpha = Math.min(1, 3 * (1 - q));
        label(
          g,
          C[a.u.id].spell,
          a.cx,
          Math.max(14, a.cy - d * (0.67 + 0.27 * q)),
          clamp(d * 0.145, 10, 20),
          '#fff7c0'
        );
      }
      if (!options.reduce && f < 1) {
        if (ev.ranged || aid) {
          const x = lin(a.cx, b.cx, f),
            y = lin(a.cy, b.cy, f) - (spell ? d * 0.48 : d * 0.235) * 4 * f * (1 - f);
          if (particles && spell && el === 3) bolt(g, a.cx, a.cy, b.cx, b.cy, t, col, d);
          const s = d * (spell ? 0.129 : 0.076);
          // Keep the projectile itself so the attacker and target are clear.
          const trail = !particles ? 1 : this.quality === 0 ? 5 : 9;
          for (let i = 0; i < trail; i++) {
            const m = Math.max(0, f - i * 0.027);
            const tx = lin(a.cx, b.cx, m),
              ty = lin(a.cy, b.cy, m) - (spell ? d * 0.48 : d * 0.235) * 4 * m * (1 - m);
            g.globalAlpha = 1 - i / trail;
            const r = s * (1 - i / (trail + 1));
            ellipse(g, tx, ty, r, r, col);
          }
          g.globalAlpha = 1;
          if (particles) radial(g, x, y, s * 2.7, col);
          if (el === 1 || el === 4) ring(g, x, y, s * 0.95, s * 0.95, '#fff9', d * 0.016);
          if (el === 5) star(g, x, y, s, 6, '#ffeaa7');
          else if (el === 2) ellipse(g, x, y, s * 0.53, s, '#dbff9f', Math.PI * f);
          else ellipse(g, x, y, s * 0.58, s * 0.58, '#fffddb');
        } else if (f > 0.24) {
          const angle = Math.atan2(b.cy - a.cy, b.cx - a.cx);
          const spread = particles ? 1 : 0;
          for (let i = -spread; i <= spread; i++) {
            const r = d * (0.156 + i * 0.046);
            g.lineWidth = d * 0.032;
            g.strokeStyle = i === 0 ? '#fffccd' : col;
            g.lineCap = 'round';
            g.beginPath();
            g.arc(b.cx, b.cy, r, angle + PI * 0.45, angle + PI * (0.45 + f * 0.79));
            g.stroke();
          }
        }
      }
      g.restore();
    } else if (b && ['damage', 'heal', 'shield'].includes(type)) {
      const q = age / 810;
      if (q >= 1) return;
      const hit = type === 'damage',
        healing = type === 'heal',
        c = hit ? tint : healing ? '#65ffac' : '#8beeff';
      const burst = particles && age < 315 && !options.reduce && !ev.group;
      const numbers = options.numbers !== false && (hit || ev.value > 5);
      if (!burst && !numbers) return;
      const x = b.cx,
        y = b.cy;
      g.save();
      if (burst) {
        const v = age / 315;
        g.globalAlpha = 1 - v;
        if (spell && el === 3 && hit) bolt(g, x - 0.18 * d, y - d * 1.72, x, y, t, tint, d);
        radial(g, x, y, d * (spell ? 0.63 : 0.36), c, 0.86);
        ring(g, x, y, d * v * 0.46, d * v * 0.46, c, d * 0.03);
        const sparks = (spell ? 11 : 5) * (this.quality === 0 ? 0.5 : 1);
        for (let i = 0; i < sparks; i++) {
          const rad = i * 2.399 + ev.a,
            r = d * (0.13 + 0.59 * v);
          let tx = x + cos(rad) * r,
            ty = y + sin(rad) * r + d * (v * v - 0.8 * v) * 0.4;
          if (!hit) {
            ty -= d * v * 0.48;
            if (healing) {
              line(
                g,
                [
                  [tx - 0.05 * d, ty],
                  [tx + 0.05 * d, ty],
                ],
                c,
                d * 0.03
              );
              line(
                g,
                [
                  [tx, ty - 0.05 * d],
                  [tx, ty + 0.05 * d],
                ],
                c,
                d * 0.03
              );
            } else star(g, tx, ty, d * 0.055, 4, c);
          } else if (el === 5) star(g, tx, ty, d * 0.065, 5, c);
          else ellipse(g, tx, ty, d * 0.066, d * 0.023, i % 2 ? c : '#fff8bc', rad);
        }
      }
      if (numbers) {
        const last = popups.findLast((n) => n.target === ev.b && n.kind === type && ev.t - n.t <= 190);
        if (last) {
          last.total += ev.value;
          last.crit ||= ev.crit;
          last.text = (hit ? '' : '+') + last.total + (last.crit ? '!' : '');
          if (last.crit) last.col = '#ffe261';
          g.restore();
          return;
        }
        const critical = ev.crit || ev.strong;
        const px = x + d * (hit ? 0.19 : -0.25) + d * 0.088 * sin(ev.a * 443 + ev.t),
          py = y - d * (0.08 + 0.68 * (1 - (1 - q) ** 2));
        g.globalAlpha = clamp(3.1 * (1 - q), 0, 1);
        const font =
          clamp(d * (critical ? 0.207 : spell ? 0.177 : 0.16), 10, 25) *
          (1 + 0.25 * sin(Math.min(q * 3, 1) * PI));
        const text = (hit ? '' : '+') + ev.value + (ev.crit ? '!' : '');
        // A row of near-simultaneous impacts should still have readable numbers.
        const size = font * (this.shrink + 0.085),
          col = hit ? (critical ? '#ffe261' : b.u.enemy ? '#fffdf4' : '#ffc0a3') : c;
        if (g.globalAlpha > 0.15) {
          const x = clamp(px, size * 1.35, this.w - size * 1.35);
          let y = py;
          for (let i = 0; i < 5; i++) {
            const overlap = popups.find(
              (n) => Math.abs(n.y - y) < size * 0.98 && Math.abs(n.x - x) < size * 1.84
            );
            if (!overlap) break;
            y = overlap.y - size * 1.04;
          }
          popups.push({
            text,
            x,
            y: Math.max(size, y),
            size,
            col,
            opacity: g.globalAlpha,
            target: ev.b,
            kind: type,
            total: ev.value,
            crit: ev.crit,
            t: ev.t,
          });
        }
      }
      g.restore();
    } else if ((type === 'death' || type === 'revive') && age < 650) {
      const f = age / 650,
        life = type === 'revive',
        col = life ? '#ffe393' : a.u.enemy ? '#ff9b81' : '#a9eeff';
      g.save();
      g.globalAlpha = 1 - f;
      if (particles || life) radial(g, a.cx, a.cy, d * 0.59, col);
      if (!options.reduce && particles)
        for (let i = 0; i < 12; i++) {
          const r = (0.13 + f * 0.61) * d,
            k = i * 2.42;
          star(g, a.cx + cos(k) * r, a.cy + sin(k) * r - f * d * 0.45, d * 0.083 * (1 - f), 4, col);
        }
      if (life && options.castLabels !== false)
        label(g, 'Sonnenherz', a.cx, a.cy - 0.54 * d, d * 0.18, '#ffec70');
      g.restore();
    }
  }
}
