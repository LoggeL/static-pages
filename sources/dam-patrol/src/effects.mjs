// Dam Patrol's river overlays. Everything here reads the simulation. In
// particular, particles and cables never consume or move simulated water.
import { specs, stats } from './engineering.mjs';

const TAU = Math.PI * 2;
const { sin, cos } = Math;
const fraction = (n) => Math.min(1, Math.max(0, n));
const ink = '#382021';

function edge(c, color, width) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

function solid(c, color, outline, weight) {
  if (color) {
    c.fillStyle = color;
    c.fill();
  }
  if (outline) edge(c, outline, weight);
}

function circle(c, x, y, radius, color, outline, weight = 2, squash = 1) {
  c.beginPath();
  c.ellipse(x, y, radius, radius * squash, 0, 0, TAU);
  solid(c, color, outline, weight);
}

function panel(c, x, y, w, h, color, outline) {
  c.beginPath();
  c.roundRect(x, y, w, h, Math.min(h / 2, w / 2));
  solid(c, color, outline, 3.5);
}

function poly(c, coords, fill, outline, weight = 2) {
  c.beginPath();
  c.moveTo(coords[0], coords[1]);
  for (let i = 2; i < coords.length; i += 2) c.lineTo(coords[i], coords[i + 1]);
  if (fill) c.closePath();
  solid(c, fill, outline, weight);
}

function caption(c, text, x, y, color, size, border = ink) {
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = size + 'px Lilita, "Arial Rounded MT Bold", "Arial Black", sans-serif';
  c.fillStyle = color;
  c.lineWidth = 5;
  c.strokeStyle = border;
  c.strokeText(text, x, y + 1);
  c.fillText(text, x, y);
}

function sparkle(c, x, y, r, color) {
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x + 1, y - 1, x + r * 0.8, y);
  c.quadraticCurveTo(x + 1, y + 1, x, y + r);
  c.quadraticCurveTo(x - 1, y + 1, x - r * 0.8, y);
  c.quadraticCurveTo(x - 1, y - 1, x, y - r);
  solid(c, color);
}

const waterHues = { silt: '#bf681097', warm: '#ff95643d', cold: '#c4f6ff54', rush: '#12ade728' };

function floodSurface(c, g, tm) {
  const h = g.f.hazard;
  if (!waterHues[h]) return;
  // Follow the current along its centre, keeping the bright foam border.
  // Drawing a whole reach in one fill prevents darkening at cell overlaps.
  c.beginPath();
  for (const { cells } of g.paths) {
    let i = 0;
    while (i < cells.length) {
      if (!cells[i].wet) {
        i++;
        continue;
      }
      const start = i;
      while (i < cells.length && cells[i].wet) i++;
      const end = i - 1;
      if (end === start) continue;
      for (let k = start; k <= end; k++) {
        const a = cells[k],
          d = a.size * 0.81;
        if (k === start) c.moveTo(a.x + a.ty * d, a.y - a.tx * d);
        else c.lineTo(a.x + a.ty * d, a.y - a.tx * d);
      }
      for (let k = end; k >= start; k--) {
        const a = cells[k],
          d = a.size * 0.79;
        c.lineTo(a.x - a.ty * d, a.y + a.tx * d);
      }
      c.closePath();
    }
  }
  solid(c, waterHues[h]);
  // Local phase is advanced by the river renderer according to flow
  // velocity. Slaps reverse these details along with the water itself.
  const every = h === 'silt' ? 2 : h === 'rush' ? 5 : 4;
  for (const { cells } of g.paths)
    for (let i = 1; i < cells.length - 1; i += every) {
      const a = cells[i];
      if (!a.wet || a.size < 10 || !cells[i + 1].wet) continue;
      const phase = a.phase || 0;
      const f = ((((phase + i * 31.7) / every) % 1) + 1) % 1;
      const along = (f - 0.5) * every * a.dx;
      const across = a.size * 0.53 * sin(i * 19.41);
      const x = a.x - a.ty * across + along * a.tx,
        y = a.y + a.tx * across + along * a.ty;
      if (h === 'silt') {
        circle(c, x, y, 3.8, '#894213b7', null, 0, 0.7);
        circle(c, x - 1, y - 1.6, 2.4, '#ffe095', null, 0, 0.6);
        if (i % 4 === 1) circle(c, x - 4, y + 4, 1.8, '#faca7b');
      } else if (h === 'warm') {
        const t = (tm * 1.1 + i * 0.72) % 1;
        circle(c, x, y - t * 13, 1 + 3 * t, '#fff2b682', '#ffedb9aa', 1.8);
        if (a.size > 19) circle(c, x - 6, y + 3, 2, '#ffb775');
      } else if (h === 'cold') {
        sparkle(c, x, y, 3 + 6 * f, '#fff');
        if (a.size > 15) poly(c, [x + 2, y + 5, x - 8, y + 7, x - 11, y + 2], '#f2ffffac');
      } else if (a.size > 16 && a.vel > 8) {
        // Twin white wakes on the quicker lanes.
        c.beginPath();
        for (const s of [-1, 1]) {
          c.moveTo(x + s * a.ty * 4, y - s * a.tx * 4);
          c.lineTo(x - 15 * a.tx + s * a.ty * 8, y - 15 * a.ty - s * a.tx * 8);
        }
        edge(c, '#d7ffffcb', 2.6);
      }
    }
}

function spout(c, x, y, t, rate) {
  const size = Math.min(1, rate / 25);
  circle(c, x, y, 15 + 4 * sin(8 * t), '#096ebd', '#bfffff', 3, 0.61);
  for (let i = 0; i < 2; i++) {
    const p = (t * 1.5 + i * 0.5) % 1;
    circle(c, x, y, 12 + 24 * p, null, '#d3ffffb0', 3 * (1 - p), 0.54);
  }
  for (let i = -2; i <= 2; i++) {
    const dx = i * (11 + 2 * sin(9 * t + i)),
      dy = (34 - Math.abs(i) * 6) * (1 + size * 0.6);
    c.beginPath();
    c.moveTo(x, y - 2);
    c.quadraticCurveTo(x + dx * 0.32, y - 1.85 * dy, x + dx, y - 8 - 0.3 * dy);
    edge(c, '#0e80bb', 7);
    edge(c, '#b3fffd', 3.3);
    const p = (t * 2.7 + (i + 2) * 0.34) % 1;
    circle(c, x + dx * (1 + 0.58 * p), y - 8 - 0.3 * dy + 13 * p * p, 3.6 * (1 - p), '#fff');
  }
}

function springs(c, g, tm) {
  const outlets = g.f.springs;
  if (!outlets?.length || (g.mode !== 'running' && g.mode !== 'build')) return;
  const time = g.mode === 'running' ? g.time : 0;
  // A spring can pulse more than once. At the same outlet show the
  // upcoming eruption nearest in time, not a stack of clocks.
  const shown = [];
  for (const [at, duration, rate, id, frac] of outlets) {
    if (at + duration <= time) continue;
    const cells = g.paths[id].cells,
      a = cells[Math.floor(frac * cells.length)];
    if (!a || shown.some((p) => Math.abs(p.x - a.x) < 84 && Math.abs(p.y - a.y) < 62)) continue;
    shown.push(a);
    const left = at - time;
    if (left <= 0 && g.mode === 'running') {
      spout(c, a.x, a.y, tm, rate * g.f.scale);
      continue;
    }
    const urgent = g.mode === 'running' && left <= 3;
    c.save();
    c.translate(a.x, a.y);
    const hot = urgent ? '#ff8b38' : '#ffc452';
    circle(c, 0, 3, 14, '#146c88', '#41251a', 3, 0.53);
    circle(c, 0, 3, 8, '#66f8ff', null, 0, 0.53);
    circle(c, 0, 3, 20 + 6 * sin(6 * tm), null, '#feffffa0', 2.5, 0.57);
    c.translate(0, -24 + (urgent ? 2 * sin(tm * 13) : 0));
    poly(c, [-8, 10, 0, 22, 8, 10], hot, ink, 3);
    const w = left >= 10 ? 89 : 75;
    panel(c, -w / 2, -19, w, 38, hot, ink);
    panel(c, 4 - w / 2, -15, w - 8, 30, urgent ? '#95351f' : '#163b50');
    const x = 18 - w / 2;
    c.beginPath();
    c.moveTo(x, -11);
    c.bezierCurveTo(x - 2, -6, x - 13, 1, x - 5, 8);
    c.bezierCurveTo(x + 5, 15, x + 13, 3, x, -11);
    solid(c, '#3ccfff', '#afffff', 1.6);
    circle(c, x - 2, 3, 2, '#fff');
    caption(
      c,
      left <= 0 ? 'GO' : Math.ceil(left) + 's',
      11,
      0,
      '#fff4ce',
      25,
      urgent ? '#73321d' : '#123248',
    );
    c.restore();
  }
}

function cable(c, src, dst, time, color, power, selected, relay = false) {
  if (!selected && power < 0.05) return;
  const x = src.x,
    y = src.y - 10,
    dx = dst.x - x,
    dy = dst.y - 10 - y;
  const curve = Math.min(47, Math.hypot(dx, dy) * 0.14);
  const midX = x + dx * 0.5 + (Math.abs(dy) > Math.abs(dx) ? curve : 0);
  const midY = y + dy * 0.5 - (Math.abs(dy) > Math.abs(dx) ? 0 : curve);
  c.save();
  c.globalAlpha = selected ? 0.95 : 0.25 + power * 0.22;
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(midX, midY, x + dx, y + dy);
  if (selected) edge(c, '#351c1fbf', 8);
  c.setLineDash(relay ? [3, 10] : [12, 9]);
  c.lineDashOffset = -time * (power > 0 ? 52 : 18);
  edge(c, color, selected ? 5 : 3);
  if (power > 0 || selected) {
    const t = (time * (0.54 + power * 0.7) + src.id * 0.42) % 1;
    const d = 2 * (1 - t) * t;
    const sx = x + dx * t * t + (midX - x) * d,
      sy = y + dy * t * t + (midY - y) * d;
    c.globalAlpha = selected ? 1 : 0.8;
    c.setLineDash([]);
    circle(c, sx, sy, selected ? 6 : 4, color, ink, 1.5);
    circle(c, sx - 1, sy - 1, 2.2, '#fff');
  }
  c.restore();
}

function links(c, g, ui, tm) {
  const on = (t) => t && (ui.focus === t.id || ui.hover === t.id);
  const running = g.mode === 'running';
  for (const t of g.towers) {
    if (!t?.links?.length) continue;
    const mill = t.kind === 'mill',
      tank = t.kind === 'cistern',
      graft = t.spec === 'willow' && t.level === 3;
    if (!mill && !tank && !graft) continue;
    const power = running ? (mill ? t.charge : tank ? (t.tank > 0.1 ? 1 : 0) : t.energy) || 0 : 0;
    const color = mill ? '#ffdf40' : tank ? '#66f6ff' : '#c3fc58';
    const relayHovered = mill && t.relay?.some((id) => on(g.towers[id]));
    for (const id of t.links) {
      const u = g.towers[id];
      if (!u || (mill && u.kind === 'mill') || (tank && u.kind !== 'pump') || (graft && id !== t.graft))
        continue;
      const selected = on(t) || on(u) || relayHovered;
      cable(c, t, u, tm, color, power, selected);
    }
    if (mill && t.relay?.length && (on(t) || relayHovered)) {
      for (const id of t.relay) {
        const u = g.towers[id];
        if (!u) continue;
        const via = t.links
          .map((i) => g.towers[i])
          .find((v) => v && Math.hypot(u.x - v.x, u.y - v.y) <= 225);
        if (via) cable(c, via, u, tm, color, power, true, true);
      }
    }
  }
  // Ghost connections let players check placements before spending coins.
  const p = g.pads?.[ui.hover],
    k = ui.tool;
  if (!p || g.towers[p.id] || !specs[k]) return;
  const ghost = { ...p, kind: k, range: stats(k, 1, g.bonuses).range };
  for (const t of g.towers) {
    if (!t) continue;
    const d = Math.hypot(t.x - p.x, t.y - p.y);
    if (k === 'mill' && t.kind !== 'mill' && d <= ghost.range) cable(c, ghost, t, tm, '#ffdf40', 0, true);
    if (t.kind === 'mill' && k !== 'mill' && d <= t.range) cable(c, t, ghost, tm, '#ffdf40', 0, true);
    if (d <= 300 && k === 'pump' && t.kind === 'cistern') cable(c, t, ghost, tm, '#66f6ff', 0, true);
    if (d <= 300 && k === 'cistern' && t.kind === 'pump') cable(c, ghost, t, tm, '#66f6ff', 0, true);
  }
}

function intake(c, t, tm) {
  const a = t.target;
  const x = t.x + 24,
    y = t.y - 104;
  c.save();
  const remote = Math.hypot(a.x - t.x, a.y - t.y) > t.range + 1;
  c.globalAlpha = t.energy * (remote ? 0.52 : 0.92);
  circle(c, a.x, a.y, 14 + 4 * sin(tm * 10), null, '#efffff', 3, 0.66);
  c.beginPath();
  c.moveTo(a.x, a.y);
  c.quadraticCurveTo((a.x + x) * 0.5, Math.min(a.y, y) - (remote ? 40 : 93), x, y);
  edge(c, '#1f4870', 9);
  edge(c, '#1ecde9', 6);
  c.setLineDash([12, 21]);
  c.lineDashOffset = -tm * 239;
  edge(c, '#e1ffff', 3);
  c.restore();
}

// Keep capstone fields readable between bursts. Ice rises across the
// channel's normal, while steam follows the affected stretch of water.
function field(c, t, tm) {
  if (t.freezeTime > 0 && t.frozenAt) {
    const a = t.frozenAt;
    const h = fraction(Math.min(t.freezeTime, 1.8 - t.freezeTime) * 5);
    c.save();
    c.translate(a.x, a.y);
    for (let i = -3; i <= 3; i++) {
      const d = i * a.w * 0.27,
        x = -a.ty * d,
        y = a.tx * d;
      const rise = (34 + sin(i * 4.82) * 10) * h;
      poly(
        c,
        [x - 9, y + 3, x - 7, y - rise * 0.71, x + 1, y - rise, x + 9, y - rise * 0.56, x + 7, y + 6],
        '#64cfff',
        '#1b749d',
        2.2,
      );
      poly(c, [x - 7, y - rise * 0.71, x + 1, y - rise, x + 1, y + 1], '#e0fffc');
      if (i % 2 === 0) sparkle(c, x, y - rise + 2, 4 + 2 * sin(9 * tm + i), '#fff');
    }
    c.restore();
  }
  if (t.steamTime > 0 && t.steamAt) {
    const a = t.steamAt;
    c.save();
    for (const cell of t.zone) {
      if (cell.i % 3 || Math.hypot(a.x - cell.x, a.y - cell.y) > 132) continue;
      const f = (tm * 1.14 + cell.i * 0.572) % 1;
      const x = cell.x + sin(7 * f + cell.i) * 7;
      c.globalAlpha = fraction(t.steamTime * 2);
      circle(c, cell.x, cell.y, 15, '#ffb239b0', null, 0, 0.62);
      c.globalAlpha *= 0.62 * (1 - f);
      circle(c, x, cell.y - 4 - f * 48, 9 + f * 10, '#fff6dc');
    }
    c.restore();
  }
}

export function drawWaterIntel(c, g, ui, tm) {
  c.save();
  c.lineCap = c.lineJoin = 'round';
  if (g.mode === 'running') {
    floodSurface(c, g, tm);
    for (const t of g.towers) {
      if (t?.kind === 'cistern' && t.target && t.energy > 0.04) intake(c, t, tm);
      if (t?.level === 3) field(c, t, tm);
    }
  }
  links(c, g, ui, tm);
  springs(c, g, tm);
  c.restore();
}

// Short glyphs recognizable across a small map. Teal diamonds identify the
// first branch, crimson roundels the second. The crown marks a capstone.
const marks = {
  pressure: 'M-12 -7 L-3 0 -12 7 M0 -7 L10 0 0 7',
  screen: 'M-8 -7H8V7H-8Z M-8 0H8 M0 -7V7',
  glacier: 'M0 -12L-7 -1 0 10 7 -1Z M-12 0L-9 10 M12 0L9 10',
  rime: 'M0 -11V11 M-9 -5L9 5 M-9 5L9 -5 M-3 -8L0 -5 3 -8 M-3 8L0 5 3 8',
  jets: 'M-11 6L0 -7 M-3 7L8 -6 M0 -7H-5 M0 -7V-2 M8 -6H4 M8 -6V-2',
  geyser: 'M-9 8H9 M0 3V-10 M-4 3Q-6 -5 -11 -3 M4 3Q6 -5 11 -3',
  orchard: 'M0 -5C-14 -10 -10 12 0 9C10 12 14 -10 0 -5 M0 -5Q0 -11 6 -11',
  willow: 'M-7 6Q-13 -6 9 -9Q8 11 -6 7 M-10 10L3 -3',
  flywheel: 'M-8 0A8 8 0 1 0 0 -8L-5 -7 M-5 -7L0 -12 M-5 -7L0 -3 M0 0L4 -1',
  grid: 'M0 -7V0L-8 6 M0 0L8 6 M-2 -10H2V-7H-2Z M-9 6H-6V9H-9Z M6 6H9V9H6Z',
  silo: 'M-7 9V-5L0 -10 7 -5V9Z M-7 -2H7 M-7 4H7',
  aquifer: 'M0 -11Q-14 3 -5 8Q0 11 5 8Q14 3 0 -11Z M-3 2L-2 4',
};
const glyphs = new Map();

function badge(c, t, tm, selected) {
  const alt = specs[t.kind]?.[1].id === t.spec;
  const cap = t.level === 3;
  const rim = cap ? '#ffc333' : '#e4b571';
  c.save();
  c.translate(t.x + 52, t.y - 82);
  if (selected) c.scale(1.09, 1.09);
  if (cap) {
    poly(c, [-16, -12, -23, -33, -9, -25, 0, -38, 9, -25, 23, -33, 16, -12], rim, ink, 3.8);
    poly(c, [-17, -24, -8, -20, 0, -30, 8, -20, 17, -24, 14, -14, -14, -14], '#fff18a');
  }
  if (alt) {
    circle(c, 0, 1, 22, rim, ink, 4);
    circle(c, 0, 1, 17, '#a13e39', '#67201e', 2);
  } else {
    c.rotate(Math.PI / 4);
    c.beginPath();
    c.roundRect(-18, -18, 36, 36, 7);
    solid(c, rim, ink, 4);
    c.beginPath();
    c.roundRect(-14, -14, 28, 28, 5);
    solid(c, '#087a74', '#0c4647', 2);
    c.rotate(-Math.PI / 4);
  }
  if (marks[t.spec]) {
    if (!glyphs.has(t.spec)) glyphs.set(t.spec, new Path2D(marks[t.spec]));
    c.strokeStyle = '#fffbda';
    c.lineWidth = 3.7;
    c.stroke(glyphs.get(t.spec));
  }
  if (cap) sparkle(c, -16, -25, 5.5 + 3 * sin(tm * 5 + t.x), '#fffbd9');
  c.restore();
}

function gauge(c, t) {
  const tank = t.kind === 'cistern';
  const power = t.kind === 'mill';
  const full = fraction((power ? t.charge : tank ? t.tank / t.store : t.bank / 28) || 0);
  const color = power ? '#ffcd32' : tank && full > 0.96 ? '#ff8841' : '#4cecfb';
  panel(c, t.x - 40, t.y + 37, 80, 11, '#251d27', '#50251a');
  if (full > 0.02) {
    panel(c, t.x - 38, t.y + 39, 76 * full, 7, color);
    if (full > 0.08) panel(c, t.x - 36, t.y + 39, Math.max(1, 76 * full - 4), 2, '#ffffce');
  }
  for (let i = -1; i <= 1; i++) {
    c.fillStyle = '#252738a1';
    c.fillRect(t.x + 19 * i - 1, t.y + 39, 2, 7);
  }
}

function boost(c, x, y, tm) {
  c.save();
  c.translate(x, y);
  poly(c, [-1, -13, 10, -13, 2, -3, 9, -3, -5, 15, -2, 3, -10, 3], '#ffda30', '#60290d', 3);
  if (sin(tm * 6) > 0.4) sparkle(c, 7, -9, 4, '#ffffc7');
  c.restore();
}

function rotor(c, t, tm, selected) {
  const energy = fraction(t.charge || 0);
  if (energy < 0.015) return;
  c.save();
  c.translate(t.x, t.y - 43 - t.level * 1.3 + 2.3 * sin(tm * 10) * energy);
  const scale = ((143 + t.level * 6) / 150) * (selected ? 1.055 : 1);
  c.scale(scale, scale);
  c.globalAlpha = 0.38 + energy * 0.58;
  // The wheel is painted in foreshortened perspective on the tower.
  c.translate(-1, 4);
  c.rotate(0.11);
  for (let i = 0; i < 8; i++) {
    const a = tm * 3 + (TAU * i) / 8;
    const x = cos(a) * 26,
      y = sin(a) * 40;
    circle(c, x, y, 2.7, '#fff093', '#9d5014', 1.8);
  }
  for (let i = 0; i < 2; i++) {
    const a = tm * 3 + i * Math.PI;
    c.beginPath();
    c.ellipse(0, 0, 23, 36, 0, a, a + 0.89);
    edge(c, '#fff981a8', 3);
  }
  sparkle(c, 36, -59, 6 + energy * 3 * cos(tm * 12), '#ffffc8');
  c.restore();
}

function reservoir(c, t, tm) {
  if (t.energy < 0.05) return;
  c.save();
  for (let i = 0; i < 2; i++) {
    const f = (tm * 1.4 + i * 0.5) % 1;
    c.globalAlpha = t.energy * (1 - f);
    circle(c, t.x - 8, t.y - 80, 8 + 28 * f, null, '#efffff', 3, 0.27);
  }
  c.restore();
}

function weatherWarning(c, t) {
  const x = t.x - 54,
    y = t.y - 67;
  c.save();
  c.translate(x, y);
  poly(c, [0, -17, 17, 12, -17, 12], '#ffbb39', ink, 3.5);
  poly(c, [0, -6, 0, 1], null, ink, 4);
  circle(c, 0, 7, 2.3, ink);
  c.restore();
}

export function drawTowerMods(c, g, t, tm, selected) {
  c.save();
  c.lineCap = c.lineJoin = 'round';
  if (g.mode === 'running') {
    if (t.kind === 'mill') rotor(c, t, tm, selected);
    if (t.kind === 'cistern') reservoir(c, t, tm);
    if (t.kind === 'mill' || t.kind === 'cistern' || (t.spec === 'screen' && t.level === 3)) gauge(c, t);
    if (t.boost > 0.035) boost(c, t.x - 52, t.y + 13, tm);
  }
  if ((g.mode === 'running' || g.mode === 'build') && t.penalty < 1) weatherWarning(c, t);
  if (t.spec && t.level >= 2) badge(c, t, tm, selected);
  c.restore();
}

const burstColors = {
  pump: '#7cfdec',
  frost: '#a1f2ff',
  boiler: '#ffb34e',
  grove: '#dfff79',
  mill: '#ffdc49',
  cistern: '#d6beff',
};
export function drawCap(c, e, f) {
  const { x, y } = e.at;
  const hue = burstColors[e.tower?.kind] || '#fff5bd';
  const life = fraction(f),
    expansion = 1 - (1 - life) ** 3;
  const radius = 18 + 63 * expansion;
  c.save();
  c.lineCap = c.lineJoin = 'round';
  c.globalAlpha *= Math.min(1, (1 - life) * 3);
  circle(c, x, y, radius, null, hue, 5 * (1 - life) + 0.1, 0.61);
  for (let i = 0; i < 8; i++) {
    const a = TAU * (i / 8 + 0.04);
    sparkle(
      c,
      x + cos(a) * radius * 1.12,
      y + sin(a) * radius * 0.75,
      10 * (1 - life),
      i % 2 ? hue : '#fffeea',
    );
  }
  const labelY = y - (e.at === e.tower ? 115 : 42) - life * 44;
  caption(c, e.label, Math.max(112, Math.min(1560, x)), Math.max(100, labelY), hue, 27);
  c.restore();
}
