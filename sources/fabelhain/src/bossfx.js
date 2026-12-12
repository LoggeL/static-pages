import { options } from './storage.js';
import { WIDTH } from './data.js';

// The two layers use the simulation clock, including when paused or fast-forwarded.
// Each design is drawn in local coordinates where one hex is 100 units wide.
const { PI, cos, sin, abs } = Math;
const TAU = PI * 2;
const detailed = () => !options.reduce && options.particles !== false;
const particleCount = (n) => (options.quality === 0 ? n * 0.45 : n);
const sat = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => {
  x = sat(x);
  return x * x * (3 - 2 * x);
};
const out = (x) => 1 - (1 - sat(x)) ** 3;
const pulse = (t, peak, width) => Math.max(0, 1 - abs(t - peak) / width) ** 2;
const noise = (k) => {
  const n = sin(k * 451.9 + 15.2) * 23871.725;
  return n - Math.floor(n);
};

const magic = {
  24: {
    dark: '#131f21',
    low: '#055a39',
    mid: '#2eb859',
    bright: '#c8ff4b',
    hot: '#fffdc3',
    sign: 'M-10 6Q-13-5-3-7L10-12Q14 10-7 9L5-5Z M-12 12L-1 0L-8 12Z',
  },
  25: {
    dark: '#48182a',
    low: '#b21a22',
    mid: '#ff651c',
    bright: '#ffcc32',
    hot: '#fffddb',
    sign: 'M-3-12Q8-7 5 0L9-5Q14 7 3 11Q7 7 1 0Q-5 5-2 11Q-13 9-9-5L-6 0Q-2-5-3-12Z',
  },
  26: {
    dark: '#201351',
    low: '#6d2fb2',
    mid: '#b951ff',
    bright: '#ff99ef',
    hot: '#fffad4',
    sign: 'M0-12L4-4L12 0L4 4L0 12L-4 4L-12 0L-4-4Z M0-6L-2 0L0 5L2 0Z',
  },
  30: {
    dark: '#0d295c',
    low: '#075da8',
    mid: '#0da4ed',
    bright: '#42ffe7',
    hot: '#f6fffa',
    sign: 'M0-13Q5-5 9 0A10 10 0 1 1-9 0Z M-6 1Q-9 8 0 9Q-5 6-4 0Z',
  },
  31: {
    dark: '#2a194f',
    low: '#6344cf',
    mid: '#948cff',
    bright: '#ffdc40',
    hot: '#fffed4',
    sign: 'M1-12L-10 3L-2 3L-6 13L10-4L2-4L9-12Z',
  },
  32: {
    dark: '#351a24',
    low: '#814232',
    mid: '#da6732',
    bright: '#ffc858',
    hot: '#fff3ae',
    sign: 'M-12 6L-7-2L-5 2L1-10L12 6Z M-1-2L-4 4L6 4L2-3L1 1Z M0 12L-9 8L9 8Z',
  },
};

const paths = new Map();
function shape(d) {
  if (!paths.has(d)) paths.set(d, new Path2D(d));
  return paths.get(d);
}
function path(g, d, color, edge, width = 1) {
  const p = shape(d);
  if (edge) {
    g.strokeStyle = edge;
    g.lineWidth = width;
    g.stroke(p);
  }
  if (color) {
    g.fillStyle = color;
    g.fill(p, 'evenodd');
  }
}
function paint(g, color, width) {
  if (width) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  } else {
    g.fillStyle = color;
    g.fill();
  }
}
function oval(g, x, y, w, h, color, width = 0, a = 0) {
  g.beginPath();
  g.ellipse(x, y, w, h, a, 0, TAU);
  paint(g, color, width);
}
function poly(g, coords, color, width = 0) {
  g.beginPath();
  g.moveTo(coords[0], coords[1]);
  for (let i = 2; i < coords.length; i += 2) g.lineTo(coords[i], coords[i + 1]);
  paint(g, color, width);
}
function grad(g, x1, y1, x2, y2, ...colors) {
  const fill = g.createLinearGradient(x1, y1, x2, y2);
  colors.forEach((v, i) => fill.addColorStop(i / (colors.length - 1), v));
  return fill;
}

// Re-use the same soft brush for every particle of one color.
const brushes = new Map();
function glow(g, x, y, w, h, color, strength = 1) {
  if (strength <= 0 || w <= 0 || h <= 0) return;
  if (!brushes.has(color)) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const pen = c.getContext('2d');
    const fill = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
    fill.addColorStop(0, color);
    fill.addColorStop(0.28, color + 'aa');
    fill.addColorStop(0.63, color + '3e');
    fill.addColorStop(1, color + '00');
    pen.fillStyle = fill;
    pen.fillRect(0, 0, 128, 128);
    brushes.set(color, c);
  }
  const old = g.globalAlpha;
  g.globalAlpha = old * strength;
  g.drawImage(brushes.get(color), x - w, y - h, w * 2, h * 2);
  g.globalAlpha = old;
}
function glint(g, x, y, size, color) {
  g.save();
  g.translate(x, y);
  g.scale(size, size);
  path(g, 'M0-1Q.1-.12.8 0Q.1.12 0 1Q-.1.12-.8 0Q-.1-.12 0-1Z', color);
  g.restore();
}
function tileSpace(g, cell, d) {
  g.translate(cell.x, cell.y);
  g.scale(d / 100, d / 100);
}
function icon(g, style, x, y, scale = 1) {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  path(g, style.sign, style.hot, style.dark, 3);
  g.restore();
}

// Ground circle, individual rotating facets, and a brighter outer arc in phase 3.
function halo(g, pose, style, t, charge) {
  const { phase = 1 } = pose.u;
  const power = phase - 1;
  g.save();
  g.translate(pose.x, pose.y + pose.s * 0.06);
  g.scale(pose.s / 100, pose.s / 100);
  const breath = sin(t / 310);
  glow(g, 0, -28, 65 + power * 7, 60 + power * 8, style.mid, 0.31 + 0.11 * power + 0.1 * charge);
  g.scale(1, 0.42);
  const r = 56 + power * 3 + charge * 6 + breath * 1.1;
  glow(g, 0, 0, r * 1.6, r * 1.65, style.low, 0.87);
  oval(g, 0, 0, r, r, style.dark + '95', 6);
  oval(g, 0, 0, r, r, style.mid, 3.8);
  oval(g, 0, 0, r, r, style.hot, 1.3);
  if (phase > 1) oval(g, 0, 0, r - 7, r - 7, style.bright, 1.3);
  g.rotate(t * 0.00048);
  for (let i = 0; i < 6; i++) {
    g.rotate(TAU / 6);
    g.beginPath();
    g.arc(0, 0, r + 5, 0.11, 0.93);
    paint(g, style.bright, 1.9);
    const x = r + 4;
    poly(g, [x - 4, 0, x, -4, x + 7, 0, x, 4], style.hot);
    if (phase === 3) poly(g, [x + 7, -4, x + 14, 0, x + 7, 4, x + 9, 0], style.bright);
  }
  g.restore();
  if (!detailed() || (phase < 2 && !charge)) return;
  // Embers lift from the boss's shoulders, more in each phase.
  g.save();
  g.translate(pose.cx, pose.cy);
  g.scale(pose.s / 100, pose.s / 100);
  for (let i = 0; i < particleCount(phase * 4 + charge * 4); i++) {
    const u = (noise(i * 8) + t / (1200 + noise(i) * 700)) % 1;
    const x = (i % 2 ? 1 : -1) * (29 + noise(i + 9) * 29 + 6 * cos(6 * u + i));
    const y = 43 - u * (78 + power * 14);
    const scale = sin(u * PI);
    glow(g, x, y, 10, 10, style.mid, scale * 0.86);
    glint(g, x, y, scale * (3 + noise(i) * 4), i % 3 ? style.hot : style.bright);
  }
  g.restore();
}

// A crest opens behind the monster, then a planar wave travels along the board.
function transition(g, pose, c, p, death, front) {
  const r = death ? 1.1 : 1;
  g.save();
  g.translate(pose.cx, pose.cy);
  g.scale((pose.s * r) / 100, (pose.s * r) / 100);
  const envelope = Math.min(1, p * 12, (1 - p) * 2.1);
  g.globalAlpha *= envelope;
  const bright = death ? '#ffcd53' : c.bright;
  const color = death ? '#ff9912' : c.mid;
  if (!front) {
    const spread = out(p * 1.5);
    glow(g, 0, 0, 110, 110, color, 0.88);
    glow(g, 0, 0, 64, 64, bright);
    g.save();
    g.translate(0, 26);
    g.scale(1, 0.37);
    for (let i = 0; i < 2; i++) {
      const radius = 38 + (i ? 129 : 206) * out(p * 0.97);
      oval(g, 0, 0, radius, radius, bright + '90', 11 * (1 - p) + 0.1);
      oval(g, 0, 0, radius, radius, c.hot, 2.4 * (1 - p) + 0.1);
    }
    g.restore();
    g.save();
    g.translate(0, 29);
    for (let i = -5; i <= 5; i++) {
      const k = abs(i),
        len = (k % 2 ? 122 : 200) * spread;
      g.save();
      g.rotate(i * 0.211);
      poly(
        g,
        [-2, 0, -11, -len, 11, -len, 2, 0],
        grad(g, 0, 0, 0, -len, c.hot + '9d', bright + '5e', color + '00')
      );
      g.restore();
    }
    g.restore();
    if (!death) {
      const f = out(p * 2.7);
      for (const dir of [-1, 1]) {
        g.save();
        g.scale(dir, 1);
        g.rotate(0.36 * (1 - f));
        g.translate(41, 0);
        const fan = grad(g, 0, 0, 94, 0, c.low + '88', bright + '96', c.hot + '65');
        for (let i = 0; i < 3; i++) {
          const length = (106 - i * 18) * f;
          g.save();
          g.rotate(i * 0.28 - 0.08);
          g.beginPath();
          g.moveTo(-2, 6);
          g.quadraticCurveTo(length * 0.57, -2, length, -43);
          g.quadraticCurveTo(length * 0.49, 9, -2, 6);
          paint(g, fan);
          g.beginPath();
          g.moveTo(-2, 6);
          g.quadraticCurveTo(length * 0.57, -2, length, -43);
          paint(g, c.hot + 'c9', 1.2);
          glint(g, length, -43, 5, c.hot);
          g.restore();
        }
        g.restore();
      }
    }
    g.rotate(-0.43 + p * 0.73);
    const rim = 41 + spread * 31;
    for (let i = 0; i < 12; i++) {
      g.rotate(TAU / 12);
      const n = i % 3 === 0 ? 18 : 9;
      poly(g, [rim - 5, -2, rim + n, 0, rim - 5, 2], c.hot);
      g.beginPath();
      g.arc(0, 0, rim - 6, 0.06, 0.465);
      paint(g, bright, 2);
    }
  } else {
    // Edge fragments move ballistically after the release.
    for (let i = 0; i < particleCount(28); i++) {
      const theta = i * 2.39996;
      const radius = 45 + out(p) * 85 * (0.35 + noise(i * 8) * 0.72);
      const x = cos(theta) * radius,
        y = sin(theta) * radius * 0.68 - 75 * p + 60 * p * p;
      const scale = (1.1 - p) * (0.45 + noise(i + 51) * 0.65);
      if (i % 4 === 0) glint(g, x, y, 13 * scale, c.hot);
      else {
        const color = i % 3 ? bright : c.hot;
        oval(g, x, y, 8 * scale, 2.3 * scale, color, 0, theta + 0.18 * p);
      }
    }
    if (death) {
      const y = -out(p) * 77;
      glow(g, 0, y, 64, 64, bright, 0.88);
      glint(g, 0, y, 36 * (1 - p) + 5, c.hot);
    }
  }
  g.restore();
}

// The gold timer reaches a full circle when the hit lands.
function target(arena, cell, c, q, impact) {
  const { g, d, step } = arena;
  const hit = impact && !options.reduce ? pulse(q, 0, 0.4) + 0.67 * pulse(q, 0.75, 0.22) : 0;
  g.save();
  g.translate(cell.x, cell.y);
  g.lineJoin = 'round';
  g.strokeStyle = c.dark + (impact ? '80' : 'cc');
  g.lineWidth = Math.max(2, d * 0.054);
  g.stroke(cell.shape);
  g.fillStyle = impact ? c.low + '77' : c.dark + 'a0';
  g.fill(cell.shape);
  g.strokeStyle = impact ? c.bright + 'bc' : '#ffb660';
  g.lineWidth = Math.max(1.3, d * 0.022);
  g.stroke(cell.shape);
  if (impact) {
    glow(g, 0, 0, d * 0.69, step * 0.91, c.mid, 0.75);
    glow(g, 0, 0, d * 0.37, step * 0.35, c.bright, 0.72);
    if (hit) glow(g, 0, 0, d * 0.61, step * 0.85, c.hot, hit);
    // Keep an unambiguous element symbol even with particle motion disabled.
    if (!detailed()) icon(g, c, 0, 0, d * 0.013);
  } else {
    g.scale(d / 100, d / 100);
    glow(g, 0, 0, 48, (step / d) * 52, c.mid, 0.47 + 0.43 * q);
    g.save();
    g.scale(1, (step / d) * 0.92);
    const r = options.reduce ? 34 : 30 + 9 * (1 - q);
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    paint(g, c.bright + 'ab', 2);
    g.beginPath();
    g.arc(0, 0, r, -PI * 0.5, TAU * q - PI * 0.5);
    paint(g, c.hot, 3);
    for (const dir of [-1, 1]) {
      const x = dir * (r + 3);
      poly(g, [x - dir * 7, 0, x, -5, x, 5], '#ffc85c');
    }
    g.restore();
    icon(g, c, 0, 0, 0.98);
  }
  g.restore();
}

// The rear and front tendrils enclose the target without hiding it.
function leaf(g, x, y, angle, size) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(size, size);
  path(g, 'M0 0Q-7-11 13-22Q17-3 0 0Z', '#78c239', '#123e2d', 2.2);
  path(g, 'M0 0L13-22Q-7-11 0 0Z', '#d4f756');
  g.restore();
}
function tendril(g, x, y, dx, h, flip, c) {
  g.save();
  g.translate(x, y);
  g.scale(dx * (flip ? -1 : 1), h);
  path(
    g,
    'M-17 1Q3-7-5-27L-14-35L-6-35Q-5-58 20-67Q-1-49 10-34L18-39L13-30Q21-4 0 4Z',
    grad(g, -9, -24, 14, -26, '#51221c', '#ac6536', '#5b2917'),
    '#302327',
    2.4
  );
  path(g, 'M-17 1Q3-7-5-27L-14-35L-6-35Q-5-58 20-67Q-3-47 4-28Q11-4-17 1Z', '#bb772c');
  path(g, 'M-17 1Q3-7-5-27L-14-35L-6-35Q-5-58 20-67Q-9-52-1-30Q8-5-17 1Z', c.bright);
  path(g, 'M-13 3Q9-6 7-20Q17-1-13 3Z', '#f1b331');
  leaf(g, 3, -28, 0.76, 0.9);
  leaf(g, -4, -39, -1.7, 0.67);
  g.restore();
}
function roots(g, c, cell, q, impact, front) {
  const k = cell.pos;
  const sway = sin(q * 14 + k);
  if (!impact) {
    if (front) return;
    for (const dir of [-1, 1]) {
      const seed = k + 19 * dir;
      const x = dir * (31 + 3 * sin(seed + 5 * q));
      const y = sin(seed * 911 + 2.9) * 14;
      const u = (noise(seed) + q * 1.35) % 1;
      glow(g, x, y, 10, 10, c.bright, sin(PI * u));
      leaf(g, x, y - 33 * u, seed + u * 4.5, 0.57 * sin(PI * u));
    }
    return;
  }
  const rise = (0.84 + 0.16 * pulse(q, 0.75, 0.19)) * out(q * 6) * smooth((1 - q) * 6);
  if (!rise) return;
  if (!front) {
    const bias = noise(k + 0.23) > 0.5 ? 1 : -1;
    g.save();
    g.scale(bias, 1);
    g.transform(1, 0, sway * 0.074, 1, 0, 0);
    glow(g, -17, -24 * rise, 36, 47 * rise, c.bright, 0.52);
    tendril(g, -22, 1, 0.92, rise * (0.63 + 0.59 * noise(k)), false, c);
    tendril(g, 19, -2, 0.67, rise * (0.5 + 0.32 * noise(k + 8)), true, c);
    glint(g, -6, -64 * rise * (0.63 + 0.59 * noise(k)), 7, c.hot);
    g.restore();
  } else {
    g.save();
    g.globalAlpha *= 0.92;
    tendril(g, 29, 11, 0.65, rise * (0.43 + 0.28 * noise(k * 5)), true, c);
    glow(g, 18, 8, 21, 6, c.bright, 0.59);
    g.restore();
    for (let i = 0; i < particleCount(6); i++) {
      const dx = noise(k + i * 4.12) * 2 - 1;
      const x = dx * (19 + 45 * q) + sin(q * 10 + i) * 4;
      const y = 9 + q * q * 177 - q * (98 + noise(k * 19 - i) * 146);
      g.save();
      g.globalAlpha *= smooth((1 - q) * 2);
      leaf(g, x, y, dx + q * PI * (0.9 + noise(i)), 0.31 + 0.25 * noise(i * 8 + k));
      g.restore();
    }
  }
}

function flame(g, x, y, w, h, angle, c) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(w, h);
  path(
    g,
    'M-4 5Q-29-1-23-23Q-18-35-24-45Q-12-43-13-31C-22-62 13-58-4-92C14-80 22-65 12-47Q5-33 13-28Q23-34 20-49C40-20 23 6-4 5Z',
    grad(g, 0, 1, 0, -88, c.mid, c.low + 'f0', '#ec243877')
  );
  path(
    g,
    'M-8 3Q-24-6-18-26Q-11-18-9-28C-13-44 10-53 4-69C23-49-2-36 13-25Q21-24 21-33Q30-19 18-3Z',
    grad(g, 0, 3, 0, -66, '#fffa8b', '#ffc335', '#ff5706')
  );
  path(g, 'M-8 4Q-13-3-14-16L-6-9Q-10-25 4-36Q2-21 10-16L14-21Q22-6 7 4Z', c.hot);
  g.restore();
}
function ember(g, c, cell, q, impact, front) {
  const k = cell.pos * 2.7;
  const burn = impact
    ? (0.83 + 0.17 * cos((8 * PI * q) / 3)) * out(q * 9 + 0.34) * smooth((1 - q) * 6)
    : 0.14 * q;
  if (front && impact) {
    const dx = 16 * cos(k);
    flame(g, dx, 9, 0.67, burn * (0.33 + 0.13 * sin(q * 18 + k)), sin(k + q * 16) * 0.16, c);
    glow(g, dx, 3, 34, 10, c.bright, 0.72);
    return;
  }
  if (front) return;
  glow(g, 0, -14, 58, 50, c.mid, burn * 0.83);
  if (impact) {
    g.save();
    g.scale(noise(k) > 0.5 ? 1 : -1, 1);
    const depth = burn * (0.84 + 0.4 * noise(k));
    flame(g, -6, 3, -1.28, depth * (0.87 + 0.09 * sin(k + q * 27)), 0.29 * cos(k + q * 8), c);
    flame(g, 19, 3, 0.87, depth * (0.61 + 0.19 * sin(k + q * 22)), 0.35 * cos(k + q * 11), c);
    glow(g, 4, -21, 48, 51, c.bright, 0.67 * burn);
    oval(g, -2, 0, 32, 8, c.hot + '55');
    g.restore();
  }
  for (let i = 0; i < particleCount(10); i++) {
    const life = (q * 1.35 + noise(k + i)) % 1;
    const x = impact
      ? 34 * sin(i * 2.59 + k) + sin(4.1 * life + i) * 13
      : (i % 2 ? 34 : -34) + 7 * sin(i * 2.38 + q * 13);
    const y = 2 - life * (impact ? 94 : 49);
    const r = sin(life * PI);
    glow(g, x, y, 9, 10, c.mid, r);
    oval(g, x, y, 1.65 * r, 5 * r, c.hot, 0, cos(k + i + life) * 0.63);
  }
}

function meteor(g, c, cell, q, impact, front) {
  if (!impact) {
    if (q < 0.5 || !front) return;
    const t = (q - 0.5) * 2;
    const pos = (1 - t * t) * (160 + noise(cell.pos) * 137);
    g.save();
    g.globalAlpha *= smooth(t * 2.4);
    g.rotate(0.36 + noise(cell.pos) * 0.37);
    g.translate(0, -pos);
    const l = 95 + 156 * t;
    poly(g, [-11, 0, -15, -l, 15, -l, 11, 0], grad(g, 0, 0, 0, -l, c.bright, c.mid + '68', c.low + '00'));
    poly(g, [-6, 0, -2, -l, 0, 0], grad(g, 0, 0, 0, -l, c.hot, c.hot + '00'));
    for (let i = 0; i < particleCount(7); i++) {
      const y = -(0.13 + ((noise(i + cell.pos) + t * 1.7) % 0.9)) * l;
      glint(g, sin(i * 93) * 28, y, 3 + 6 * noise(i), i % 2 ? c.bright : c.hot);
    }
    glow(g, 0, 0, 49, 49, c.mid);
    glow(g, 0, 0, 27, 27, c.bright);
    g.rotate(t * 2);
    glint(g, 0, 0, 23, c.hot);
    g.restore();
    return;
  }
  const flare = pulse(q, 0, 0.49) + pulse(q, 0.75, 0.2) * 0.74;
  if (!front) {
    const height = 91 + 170 * flare;
    const h = 13 + 29 * flare;
    poly(
      g,
      [-h, 0, -4, -height, 4, -height, h, 0],
      grad(g, 0, 0, 0, -height, c.hot, c.mid + 'ba', c.low + '00')
    );
    glow(g, 0, -17, 84, 66, c.mid, 0.82);
    oval(g, 0, 0, 24 + 26 * out(q * 4), 10 + 8 * out(q * 4), c.hot + '95', 1 + 2 * flare);
  } else {
    const progress = out(q * 1.62);
    g.save();
    g.globalAlpha *= smooth((1 - q) * 2.8);
    for (let i = 0; i < 9; i++) {
      const j = (TAU * i) / 9 + noise(cell.pos) + q * 1.45;
      const rr = 10 + progress * (28 + noise(i * 2) * 22);
      const x = cos(j) * rr,
        y = sin(j) * rr * 0.47 - 56 * q;
      const size = (5 + noise(i + 4) * 8) * (1 - q * 0.36);
      glint(g, x, y, size, i % 3 ? c.hot : c.bright);
    }
    if (flare) {
      glow(g, 0, -12, 74, 63, c.bright, flare);
      glint(g, 0, -12, 43 * flare, c.hot);
    }
    g.restore();
  }
}

// The tidal attack is a continuous sheet of water across one or two entire ranks.
function surf(g, c, targets, d, q, impact, front) {
  const scale = d / 100;
  for (let i = 0; i < targets.length; i += WIDTH) {
    const row = targets.slice(i, i + WIDTH);
    const length = (row.at(-1).x - row[0].x) / scale + 94;
    const k = row[0].row;
    const sweep = q * 0.34;
    const level = impact ? 17 * q - 6 : -23 + q * 7;
    const height = impact ? 0.86 * out(q * 6 + 0.34) * smooth(5 * (1 - q)) : 0.18 * q;
    const wave = (x) =>
      level -
      height * (42 + 14 * sin(x * 0.032 + q * 11 + k) + 5 * cos(x * 0.08 - q * 13) + 12 * sin(x * 0.017 + k));
    g.save();
    g.translate(row[0].x - scale * 47, row[0].y);
    g.scale(scale, scale);
    if (!front) {
      // A broken foamy crest travels faster than the blue face of the wave.
      g.beginPath();
      g.moveTo(0, level);
      for (let x = 0; x < length; x += 8) g.lineTo(x, wave(x));
      g.lineTo(length, level + 6);
      for (let x = length; x >= 0; x -= 12) g.lineTo(x, level + 6 + cos(x * 0.047 - q * 8) * 3);
      g.closePath();
      paint(
        g,
        grad(g, 0, level - 59, 0, level + 12, c.hot + 'e7', c.bright + 'ab', c.mid + 'd6', c.low + '98')
      );
      for (let j = 0; j < 3; j++) {
        g.beginPath();
        for (let x = 0; x <= length; x += 6) {
          const y = wave(x) + height * (j * 6 + 4 * sin(x * 0.12 + j + q * 8));
          g.lineTo(x, y);
        }
        paint(g, j ? c.bright + '9a' : c.hot, 1.3 + height * (j ? 1.5 : 3.5));
      }
      if (impact) {
        for (let j = 0; j < 4; j++) {
          const x = length * (0.083 + j * 0.27 + 0.058 * sin(k + j + q * 4));
          const dir = (j + k) % 2 ? 1 : -1;
          const h = height * (0.73 + 0.28 * sin(k + j * 3 + q * 6));
          g.save();
          g.translate(x, level + 4);
          g.scale(dir * (1.17 + 0.27 * sin(j + k)), h);
          path(
            g,
            'M-63-4C-12-24-21-85 20-84Q44-83 48-57C14-80 17-28 55-7Q-12 9-63-4Z',
            grad(g, 0, -80, 0, 0, c.bright + 'ef', c.mid + 'db', c.low + '51')
          );
          path(g, 'M-59-4C-16-29-21-76 17-78Q3-61 18-34Q-1-42-3-54Q-12-22-37-4Z', c.bright + 'aa');
          path(
            g,
            'M-29-31C-22-78 3-88 20-86Q48-87 50-54C35-68 25-53 28-46Q11-51 26-72Q2-74-7-53L-5-66Q-18-60-29-31Z',
            grad(g, 0, -87, 0, -38, c.hot, c.hot + 'dc', c.bright + '66')
          );
          g.restore();
        }
      }
    } else if (impact) {
      g.save();
      g.globalAlpha *= 0.76;
      g.beginPath();
      for (let x = 0; x < length; x += 10) {
        const y = level + 12 + sin(x * 0.07 + q * 12 + k) * 3;
        g.lineTo(x, y);
      }
      paint(g, c.hot, 2);
      for (let j = 0; j < particleCount(24); j++) {
        const x = (length * (noise(j + 99 * k) + sweep)) % length;
        const y = level + noise(j) * 9;
        oval(g, x, y, 4 + noise(j + k) * 13, 1.2, c.bright + '9f');
      }
      g.restore();
    }
    for (let j = 0; j < particleCount(70); j++) {
      const n = k * 97 + j;
      const x = noise(n) * length;
      const life = (q * 1.39 + noise(n + 528)) % 1;
      const amp = 4 * life * (1 - life);
      const y = front
        ? level + 11 - amp * height * (8 + noise(n + 63) * 30)
        : wave(x) - amp * height * (5 + noise(n + 87) * 31);
      const size = (0.78 + noise(n + 54) * 2.8) * amp * height;
      if (j % 7 === 0) glint(g, x, y, size * 2.7, c.hot);
      else oval(g, x, y, size, size * (front ? 1.4 : 1.75), j % 3 ? c.hot + 'd9' : c.bright, 0, sin(j + k));
    }
    g.restore();
  }
}

// Storm deliberately follows the ordered chain chosen by the simulation.
function lightning(g, c, dx, dy, jitter, seed, width) {
  const twist = sin(seed * 2.7) * jitter;
  const len = Math.max(1, Math.hypot(dx, dy));
  const n = Math.max(5, Math.min(27, Math.floor(len / 17)));
  const points = [0, 0];
  for (let i = 1; i < n; i++) {
    const u = i / n;
    const a = twist * sin(u * PI) + (noise(seed + i * 11) - 0.5) * jitter * 2;
    const x = dx * u + (dy / len) * a,
      y = dy * u - (dx / len) * a;
    points.push(x, y);
    if (i % 3 === 0) {
      const f = 1.5 + noise(seed + i) * 2;
      poly(
        g,
        [
          x,
          y,
          x + (dy / len) * a * 0.9,
          y - (dx / len) * a * 0.9,
          x + (dy / len) * a * f + dx * 0.13,
          y - (dx / len) * a * f + dy * 0.13,
        ],
        c.hot + 'ab',
        width * 0.54
      );
    }
  }
  points.push(dx, dy);
  poly(g, points, c.low + '71', width * 5);
  poly(g, points, c.mid + 'bd', width * 2.5);
  poly(g, points, c.hot, width * 0.87);
  for (let i = 2; i < points.length - 2; i += 6) glow(g, points[i], points[i + 1], 18, 19, c.mid, 0.4);
}
function storm(g, c, cell, q, impact, front, primary) {
  const seed = Math.floor(q * 9) + cell.pos * 19;
  const power = impact ? pulse(q, 0, 0.57) + pulse(q, 0.75, 0.22) * 0.88 : 0;
  if (!front) {
    if (impact) {
      glow(g, 0, -12, 56, 70, c.mid, 0.71);
      if (power > 0.01 && primary) {
        g.save();
        g.globalAlpha *= Math.sqrt(power);
        lightning(g, c, 39 * sin(cell.pos), -650, 19, seed, 1.7 + power * 2.6);
        g.restore();
      }
    }
  } else if (impact) {
    for (let i = 0; i < 5; i++) {
      const angle = (i * TAU) / 5 + noise(cell.pos) * PI + q;
      const r = 26 + 11 * noise(i + seed);
      const dx = cos(angle),
        dy = sin(angle) * 0.65;
      const col = i % 3 ? c.bright : c.hot;
      poly(
        g,
        [
          dx * r,
          dy * r - 4,
          dx * (r + 15) - dy * 6,
          dy * (r + 15) - 7,
          dx * (r + 10),
          dy * (r + 9) - 6,
          dx * (r + 19),
          dy * (r + 17) - 6,
        ],
        col,
        1.9
      );
    }
    glow(g, 0, 0, 45, 33, c.bright, power);
    glint(g, 0, 0, 20 * power, c.hot);
  } else {
    const y = -13 - 29 * q;
    glow(g, 0, y, 17, 17, c.mid, 0.77);
    oval(g, 0, y, 3.8, 3.8, c.hot);
    if (q > 0.65) lightning(g, c, 0, y, 4.5, seed, 1);
  }
}
function connectChain(g, c, targets, d, q, impact) {
  for (let i = 1; i < targets.length; i++) {
    const a = targets[i - 1],
      b = targets[i];
    const x = (100 * (b.x - a.x)) / d,
      y = (100 * (b.y - a.y)) / d;
    g.save();
    tileSpace(g, a, d);
    g.translate(0, impact ? -10 : -13 - 29 * q);
    g.globalAlpha *= impact ? 0.93 : 0.54 + q * 0.17;
    lightning(g, c, x, y, impact ? 12 : 5, Math.floor(q * 9) + 17 * i, impact ? 2.7 : 1.55);
    g.restore();
  }
}

function spire(g, c, x, y, w, h, angle) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(w, h);
  path(
    g,
    'M-12 0L-17-26L-4-79L10-63L16-20L9 2Z',
    grad(g, -9, -59, 8, 2, '#de7231', c.low, '#461d35'),
    c.dark,
    2.4
  );
  path(g, 'M-12 0L-17-26L-4-79L-1-45Z', grad(g, -7, -75, -12, 1, c.bright, c.mid, '#862a17'));
  path(g, 'M-17-26L-4-79L-7-48Z', c.bright);
  path(g, 'M-4-79L10-63L-1-45Z', '#ffb33f');
  path(g, 'M-4-79L10-63L-6-72Z', c.hot);
  path(g, 'M-1-45L10-63L16-20L6-29L9-39L2-31L-8-24Z', '#451d2f');
  path(g, 'M-12 0L-5-23L2-28L-1-23L8-27L0-17Z', c.dark);
  path(g, 'M-16-26L-3-32L-5-36L4-41L-1-34L2-32Z', c.bright);
  path(g, 'M3-28L14-16L7-20L2-11L5-21Z', '#f5822c');
  g.restore();
}
function fracture(g, c, cell, q, impact, front) {
  const k = cell.pos;
  const bias = noise(k + 0.23) > 0.5 ? 1 : -1;
  if (!front) {
    if (impact) {
      for (let i = 0; i < 3; i++) {
        const angle = (i * TAU) / 3 + noise(k) * TAU + 0.36;
        const x = cos(angle),
          y = sin(angle) * 0.57;
        const pts = [0, 0, 17 * x, 17 * y, 20 * x + 10 * y, 20 * y - 8 * x, 44 * x, 44 * y];
        poly(g, pts, c.dark, 4.2);
        poly(g, pts, c.bright, 1.3);
      }
      const rise = out(q * 6 + 0.15) * smooth((1 - q) * 4);
      const h = rise * (0.42 + 0.58 * noise(k));
      g.scale(bias, 1);
      spire(g, c, -13, 0, 1.05, h, -0.14 - 0.35 * noise(k + 8));
      spire(g, c, 10, 0, 0.76, h * (0.42 + 0.49 * noise(k + 6)), 0.19 + 0.44 * noise(k + 12));
      glow(g, -6, -12, 42, 33, c.mid, 0.78 * pulse(q, 0.75, 0.22));
      glow(g, -9, 0, 34, 8, c.bright, 0.68);
    }
  } else if (impact) {
    const lift = smooth((1 - q) * 5);
    spire(g, c, bias * 21, 8, 0.56, (0.2 + 0.13 * noise(k * 5)) * lift, bias * 0.46);
    for (let i = 0; i < particleCount(5); i++) {
      const v = noise(k + i * 7);
      const x = (2 * v - 1) * (15 + 57 * q),
        y = 11 + q * q * 168 - q * (105 + 124 * noise(k * 19 - i));
      const size = (0.32 + 0.36 * noise(i + k)) * lift;
      g.save();
      g.translate(x, y);
      g.rotate(PI * q * (v * 6 - 3));
      g.scale(size, size);
      path(g, 'M-8 3L-2-9L9-4L7 6L-1 8Z', c.low, c.dark, 2);
      path(g, 'M-8 3L-2-9L9-4L-1-2Z', c.bright);
      g.restore();
    }
  }
}

const impacts = { roots, fire: ember, stars: meteor, tide: surf, storm, quake: fracture };
function groundPulse(arena, ev, c, q) {
  const origin = arena.cells[ev.origin];
  if (!origin) return;
  const { g, d, step } = arena;
  const r = ev.kind === 'roots' || ev.phase === 1 ? 150 : 244;
  g.save();
  tileSpace(g, origin, d);
  g.scale(1, step / d);
  g.globalAlpha *= sat(1 - q * 1.27);
  const reach = 36 + (r - 36) * out(q * 1.9);
  oval(g, 0, 0, reach, reach, c.bright + '74', 13);
  oval(g, 0, 0, reach, reach, c.hot, 2);
  g.restore();
}

// The tile itself can be hidden under a large unit. Repeat the warning just
// in front of exposed allies, without covering the health bar or the sprite.
function exposed(arena, targets, poses, q) {
  const { g, d, step } = arena;
  const r = Math.max(6.7, d * 0.112);
  for (const pose of poses.values()) {
    const u = pose.u;
    if (u.enemy || !u.hp || !targets.some((c) => c.pos === u.pos)) continue;
    g.save();
    const cell = arena.cells[u.pos];
    g.translate(cell.x, cell.y + step * 0.29);
    const scale = (r / 12) * (options.reduce ? 1 : 1 + 0.16 * Math.sin(q * PI) ** 2);
    g.scale(scale, scale);
    glow(g, 0, 0, 21, 21, '#ff912a', 0.78);
    path(
      g,
      'M-2-11Q0-13 2-11L11-2Q13 0 11 2L2 11Q0 13-2 11L-11 2Q-13 0-11-2Z',
      grad(g, 0, -12, 0, 12, '#fff797', '#ffc334', '#ff7524'),
      '#40142a',
      3.3
    );
    path(g, 'M-1.6-6H1.6L1 2H-1Z', '#381324');
    oval(g, 0, 5, 1.65, 1.65, '#381324');
    g.restore();
  }
}
function zone(arena, ev, ago, front, poses) {
  const { g, d, cells } = arena;
  const style = magic[ev.id];
  const impact = ev.type === 'impact';
  const q = ago / ev.duration;
  if (!style || q < 0 || q >= 1) return;
  const targets = ev.cells.map((pos) => cells[pos]).filter(Boolean);
  if (!targets.length) return;
  g.save();
  // Every area hits at q=0 and once more at q=.75. Keep it marked between pulses.
  if (detailed()) g.globalAlpha *= impact ? smooth((1 - q) * 6) : smooth(q * 11);
  if (!front) for (const cell of targets) target(arena, cell, style, q, impact);
  const draw = impacts[ev.kind];
  if (detailed() && draw) {
    if (!front && impact && (ev.kind === 'roots' || ev.kind === 'quake')) groundPulse(arena, ev, style, q);
    if (ev.kind === 'tide') draw(g, style, targets, d, q, impact, front);
    if (ev.kind === 'storm' && front) connectChain(g, style, targets, d, q, impact);
    // Dense formations use the same timing and footprints with slightly lighter foregrounds.
    if (front && impact) g.globalAlpha *= Math.max(0.69, 1 - 0.023 * targets.length);
    if (ev.kind !== 'tide')
      for (const cell of targets) {
        g.save();
        tileSpace(g, cell, d);
        draw(g, style, cell, q, impact, front, cell === targets[0] || cell === targets.at(-1));
        g.restore();
      }
  }
  if (front && !impact) exposed(arena, targets, poses, q);
  g.restore();
}
// The pulse is below fighters and HUD. Overlapping phase changes never stack darkness.
function vignette(arena, events, t) {
  let intensity = 0;
  for (const e of events) {
    if (e.type !== 'phase') continue;
    const q = (t - e.t) / e.duration;
    if (q > 0 && q < 1) intensity = Math.max(intensity, smooth(q * 5) * smooth((1 - q) * 1.7));
  }
  if (!intensity) return;
  const { g, w, h } = arena;
  g.save();
  g.scale(w, h);
  const dark = g.createRadialGradient(0.5, 0.4, 0.055, 0.5, 0.4, 0.61);
  dark.addColorStop(0, '#06162d00');
  dark.addColorStop(0.48, '#04102a2d');
  dark.addColorStop(0.83, '#030d256b');
  dark.addColorStop(1, '#040b2580');
  g.globalAlpha *= intensity;
  g.fillStyle = dark;
  g.fillRect(0, 0, 1, 1);
  g.restore();
}
function draw(arena, battle, poses, front) {
  if (!battle?.units?.some((u) => magic[u.id])) return;
  const { g } = arena;
  const time = battle.t,
    events = battle.events;
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  if (!front) {
    if (detailed()) vignette(arena, events, time);
    for (const pose of poses.values()) {
      const style = magic[pose.u.id];
      if (!style || !pose.u.hp) continue;
      const charging = events.find(
        (e) => e.a === pose.u.uid && e.type === 'hazard' && time >= e.t && time < e.t + e.duration
      );
      const charge = !charging ? 0 : options.reduce ? 1 : (time - charging.t) / charging.duration;
      halo(g, pose, style, detailed() ? time : 0, charge);
    }
  }
  for (const ev of events) {
    const ago = time - ev.t;
    if (ago < 0) continue;
    if (ev.type === 'hazard' || ev.type === 'impact') {
      // A victory can interrupt a pending cast before the impact.
      if (ev.type === 'hazard' && time >= battle.report?.time) continue;
      zone(arena, ev, ago, front, poses);
    }
    if (detailed() && (ev.type === 'phase' || ev.type === 'death')) {
      const pose = poses.get(ev.a),
        c = pose && magic[pose.u.id];
      if (!c) continue;
      const death = ev.type === 'death',
        p = ago / (death ? 750 : ev.duration);
      if (p < 1) transition(g, pose, c, p, death, front);
    }
  }
  g.restore();
}
export function drawBossFloor(arena, battle, poses) {
  draw(arena, battle, poses, false);
}
export function drawBossEffects(arena, battle, poses) {
  draw(arena, battle, poses, true);
}
