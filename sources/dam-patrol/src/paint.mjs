import { W, H, types, dist, clamp, stats } from './river.mjs';
import { drawWaterIntel, drawTowerMods, drawCap } from './effects.mjs';
import { atlas, second } from './icons.mjs';
const PI = Math.PI,
  TAU = PI * 2,
  sin = Math.sin,
  cos = Math.cos,
  rand = Math.random;
function line(c, points, col, sw, fill = false) {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  if (fill) {
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  if (sw) {
    c.strokeStyle = col;
    c.lineWidth = sw;
    c.stroke();
  }
}
function dot(c, x, y, r, col, sy = 1, angle = 0) {
  c.fillStyle = col;
  c.beginPath();
  c.ellipse(x, y, r, r * sy, angle, 0, TAU);
  c.fill();
}
function outline(c, col, w) {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.stroke();
}
function letter(c, msg, x, y, size, fill = '#fff5c3', stroke = '#3e2118', weight = 6) {
  c.font = size + 'px "Lilita", "Arial Rounded MT Bold", "Arial Black", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = fill;
  if (weight) {
    c.lineWidth = weight;
    c.strokeStyle = stroke;
    c.strokeText(msg, x, y + 1);
  }
  c.fillText(msg, x, y);
}
function getSpot(p, i, d = 0) {
  const t = clamp(i, 0, p.n - 0.001),
    k = t | 0,
    v = t - k,
    a = p.nodes[k],
    b = p.nodes[k + 1];
  return [a.x + (b.x - a.x) * v - a.ty * d, a.y + (b.y - a.y) * v + a.tx * d];
}
function ring(c, x, y, r, col, sw = 3, ry = 0.72, s = 0, e = TAU) {
  c.beginPath();
  c.ellipse(x, y, r, r * ry, 0, s, e);
  outline(c, col, sw);
}
function star(c, x, y, r, col, spikes = 4) {
  const a = [];
  for (let i = 0; i < spikes * 2; i++) {
    const t = (i / spikes - 0.5) * PI,
      l = i % 2 ? r * 0.41 : r;
    a.push(x + cos(t) * l, y + sin(t) * l);
  }
  line(c, a, '#6b3618', spikes === 5 ? 2.5 : 0, col);
}
function round(c, x, y, w, h, r, col) {
  c.fillStyle = col;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
export class Scene {
  constructor(canvas, map, sheet, works) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d', { alpha: false });
    this.map = map;
    this.sheet = sheet;
    this.works = works;
    this.sky = 0;
    this.tm = 0;
    this.effects = [];
    this.drops = [];
    this.flash = 0;
    this.gate = 0;
    this.lastLeak = 0;
    this.flies = Array.from({ length: 42 }, (_, i) => ({
      x: rand() * W,
      y: rand() * H,
      r: 1 + rand() * 2.5,
      d: rand() * 6,
    }));
  }
  resize(pixelWidth) {
    const w = Math.min(2508, Math.max(1000, Math.round(pixelWidth)));
    if (this.canvas.width === w) return;
    this.canvas.width = w;
    this.canvas.height = Math.round((w * H) / W);
  }
  image(key, x, y, w, h = w) {
    const a = atlas[key],
      s = Math.min(w / a[2], h / a[3]),
      dw = a[2] * s,
      dh = a[3] * s;
    this.c.drawImage(second[key] ? this.works : this.sheet, ...a, x - dw * 0.5, y - dh * 0.5, dw, dh);
  }
  spray(x, y, count = 9, rgb = '#b7ffff', v = 1) {
    for (let i = 0; i < count; i++) {
      this.drops.push({
        x,
        y,
        vx: (rand() - 0.5) * 185 * v,
        vy: -(80 + rand() * 135) * v,
        r: (2 + rand() * 4) * Math.sqrt(v),
        col: i % 3 === 0 ? '#fff' : rgb,
        age: 0,
        ttl: 0.34 + rand() * 0.31,
      });
    }
  }
  fx(e) {
    const { type, at } = e;
    if (type === 'start') {
      this.lastLeak = 0;
      this.spray(at.x + 21, at.y, 28);
      return;
    }
    if (type === 'slap' || type === 'vortex') this.spray(at.x, at.y, 33, '#adffff', 1.45);
    if (type === 'place' || type === 'level' || type === 'sell') this.spray(at.x, at.y, 18, '#ffec6e', 1.1);
    if (
      [
        'cap',
        'frost',
        'boil',
        'place',
        'level',
        'sell',
        'slap',
        'gold',
        'vortex',
        'gate',
        'leak',
        'reward',
      ].includes(type)
    )
      this.effects.push({
        ...e,
        age: 0,
        ttl: type === 'boil' ? 1.1 : type === 'frost' ? 0.65 : type === 'reward' ? 2 : 1,
      });
  }
  ambience(dt, g) {
    const c = this.c,
      t = this.sky;
    c.drawImage(this.map, 0, 0, W, H);
    // A thin veil of foam, glints and drifting flecks on the reservoir.
    c.save();
    c.save();
    c.translate(g.map.falls[0] - 96, g.map.falls[1] - 321);
    for (let i = 0; i < 22; i++) {
      const k = (i * 0.618 + t * 1.1) % 1;
      const x = 56 + 34 * sin(i * 123) + 54 * k + 8 * sin(k * 5 + i),
        y = 164 + 147 * k;
      c.globalAlpha = sin(k * PI) * 0.5;
      line(c, [x - 4, y - 15, x, y, x + 1, y + 11], '#efffff', 2 + ((i * 11) % 4));
    }
    for (let i = 0; i < 44; i++) {
      const p = (i * 0.36 + t * (0.4 + (i % 5) * 0.08)) % 1,
        x = 92 + sin(i * 54) * 69 + p * 56 * cos(i * 83),
        y = 319 + cos(i * 42) * 21 - sin(p * PI) * 39 + p * 10;
      c.globalAlpha = (1 - p) * 0.83;
      dot(c, x, y, 3 + (i % 6), '#edffff', 0.8);
    }
    for (let i = 0; i < 5; i++) {
      const f = (t * 0.4 + 0.2 * i) % 1;
      c.globalAlpha = (1 - f) * 0.7;
      ring(c, 96, 321, 42 + 92 * f, '#d7ffff', 2.3, 0.36, 0.15 + f, PI * 0.79 - 0.18 * cos(t + i));
    }
    c.restore();
    for (let i = 0; i < 32; i++) {
      const x = 15 + ((i * 97) % 201) + 6 * sin(1.7 * t + i),
        y = g.mapId === 'canyon' ? 313 + ((i * 47) % 100) : 366 + ((i * 47) % 218) + 4 * cos(i + t);
      c.globalAlpha = 0.35 + 0.26 * sin(t * 2 + i);
      ring(c, x, y, 8 + (i % 17), '#e2ffff', 1.8, 0.22, -0.4, 2.4);
      if (i % 4 === 0) star(c, x, y, 5 + 3 * sin(t * 3 + i), '#fff');
    }
    for (const a of this.flies) {
      const f = 0.5 + 0.5 * cos(t * 0.94 + a.d * 19);
      c.globalAlpha = 0.74 * f;
      dot(c, (a.x + cos(t * 0.33 + a.d) * 40 + W) % W, a.y + sin(t * 0.6 + a.d) * 18, a.r, '#ffffb3');
    }
    // Monarchs over the grass.
    if (g.mapId !== 'alpine')
      for (let i = 0; i < 3; i++) {
        const x = [436, 893, 1340][i] + sin(t * 0.63 + i) * 35 + cos(t * 1.31 + i) * 14,
          y = [217, 328, 665][i] + sin(t * 1.25 + i) * 15 + cos(t * 2) * 4;
        c.globalAlpha = 0.24;
        dot(c, x + 3, y + 12, 6, '#223723', 0.5);
        c.globalAlpha = 1;
        const r = 1 + Math.abs(sin(t * 11 + i)) * 6;
        for (const a of [-1, 1]) {
          dot(c, x + a * r * 0.62, y, r, '#462726', 0.58, a * 0.9);
          dot(c, x + a * r * 0.6, y - 0.5, r * 0.76, i === 1 ? '#87faff' : '#ffaf2b', 0.5, a * 0.9);
        }
      }
    // Camp chimney smoke.
    if (g.map.chimney)
      for (let i = 0; i < 6; i++) {
        const a = (i / 6 + t * 0.33) % 1;
        c.globalAlpha = 0.6 * (1 - a);
        dot(
          c,
          g.map.chimney[0] + sin(a * 5 + t) * 7 + a * 16,
          g.map.chimney[1] - a * 75,
          6 + a * 10,
          '#fbfff5',
          0.89,
        );
      }
    c.restore();
  }
  hints(g) {
    const c = this.c;
    c.save();
    for (const p of g.paths) {
      if (p.id === 0) continue;
      const on = !(g.route && p.id !== g.route && p.id !== 3);
      for (let j = 0; j < (p.id === 3 ? 1 : 3); j++) {
        const u = p.id === 3 ? 0.46 : [0.157, 0.525, 0.848][j],
          a = p.cells[Math.floor(p.n * u)];
        if (a.h > 0.015) continue;
        c.save();
        c.translate(a.x, a.y);
        c.rotate(Math.atan2(a.ty, a.tx));
        c.globalAlpha = (on ? 0.65 : 0.18) * (g.mode === 'running' ? 0.55 : 1);
        for (let n = 0; n < 2; n++) {
          const x = n * 16 - 14 + 3 * sin(this.sky * 3 - j * 0.9);
          line(c, [x, -11, x + 10, 0, x, 11], '#ba702b', 8);
          line(c, [x, -12, x + 10, -1, x, 10], '#fffae5', 5);
        }
        c.restore();
      }
    }
    c.restore();
  }
  // Construct a connected set of ribbons with rounded wave fronts. Width,
  // current, foam spacing, depth tint and ice all come from the river cells.
  water(g, dt) {
    const c = this.c,
      tm = this.tm;
    if (g.mode !== 'running' && g.mode !== 'lost') return;
    const ribbons = [],
      mask = new Path2D();
    for (const p of g.paths) {
      let i = 0;
      const cs = p.cells;
      for (const a of cs) {
        a.wet = a.h > 0.004;
        a.size = a.w * (0.14 + 0.875 * Math.sqrt(1 - Math.exp(-a.h * 1.6)));
        a.vel = (a.v - a.kick) / a.dx;
        a.phase = (a.phase || 0) + dt * a.vel;
      }
      while (i < cs.length) {
        if (!cs[i].wet) {
          i++;
          continue;
        }
        const start = i;
        while (i < p.n && cs[i].wet) i++;
        const end = i - 1,
          pts = [];
        for (let j = start; j <= end + 1; j++) {
          const a = cs[Math.min(j, end)],
            b = cs[Math.max(start, j - 1)],
            r = (a.size + b.size) / 2;
          const u = r * (0.99 + 0.038 * sin(j * 0.95 - tm * 5 + p.id) + 0.017 * cos(j * 2.15 + tm * 2.8));
          const off = 0.06 * r * sin(j * 0.68 - tm * 4);
          pts.push({ j, r: u, d: off, ice: a.cold });
        }
        const idx = pts.length - 1;
        const edge = (j, side) => getSpot(p, pts[j].j, pts[j].d + side * pts[j].r);
        const cap = (j, side) => {
          const pt = pts[j],
            nd = p.nodes[pt.j],
            r = pt.r;
          for (let k = 1; k <= 8; k++) {
            const a = (PI * k) / 8,
              bank = -Math.cos(a) * r * side + pt.d;
            const ex =
              (side > 0 && p.id === 3 && end >= p.n - 1) || (side < 0 && p.id === 0 && start === 0)
                ? 0
                : Math.min(r * 0.62, 23);
            mask.lineTo(
              nd.x - nd.ty * bank + nd.tx * ex * sin(a) * side,
              nd.y + nd.tx * bank + nd.ty * ex * sin(a) * side,
            );
          }
        };
        mask.moveTo(...edge(0, -1));
        for (let j = 1; j <= idx; j++) mask.lineTo(...edge(j, -1));
        cap(idx, 1);
        for (let j = idx - 1; j >= 0; j--) mask.lineTo(...edge(j, 1));
        cap(0, -1);
        mask.closePath();
        ribbons.push({ p, pts, start, end });
      }
    }
    if (ribbons.length) {
      c.save();
      for (const [color, w] of [
        ['#77462679', 11],
        ['#20656f', 6],
        ['#abffff', 3],
      ]) {
        c.strokeStyle = color;
        c.lineWidth = w;
        c.stroke(mask);
      }
      c.fillStyle = '#39eadc';
      c.fill(mask);
      c.clip(mask);
      for (const { p, pts, start, end } of ribbons) {
        const cs = p.cells;
        for (let n = 0; n < 3; n++) {
          c.beginPath();
          let first = true;
          for (const side of [-1, 1]) {
            for (let j = 0; j < pts.length; j++) {
              const a = pts[side < 0 ? j : pts.length - 1 - j],
                k = a.j;
              const d = a.d + a.r * (side * (0.91 - 0.17 * n) + 0.09 * sin(k * 0.48 + n - tm * 2) - 0.08);
              const pos = getSpot(p, k, d);
              if (first) c.moveTo(...pos);
              else c.lineTo(...pos);
              first = false;
            }
          }
          c.fillStyle = ['#02cdce', '#04afcf', '#068dbb'][n];
          c.closePath();
          c.fill();
        }
        for (let j = start; j <= end; j++) {
          const a = cs[j],
            r = a.size;
          if (a.h > 1.3) dot(c, a.x, a.y, r * 0.7, '#0542af37');
          // Flow threads curve with the local tangent.
          const phase = (j * 31.39 + a.phase * 1.65) % 6;
          for (let k = 0; k < 4; k++) {
            const m = k * 37 + j * 819 + p.id * 273;
            const side = sin(m * 9645.156);
            const f = j + phase * 0.6 - 1.6 + cos(k * 0.41 + j * 7.7);
            if (f < start || f > end + 1) continue;
            const d = (side * 0.91 + 0.065 * cos(tm * 3 + m)) * r;
            const [x, y] = getSpot(p, f, d),
              [x2, y2] = getSpot(p, f - 1.1 - k * 0.19, d + 2 * sin(tm * 3 + m));
            const alpha = 0.5 + 0.45 * sin(tm * 4 + m);
            c.globalAlpha = alpha;
            if (k === 3) {
              dot(c, x, y, 1.9, '#feffff', 0.78);
              continue;
            }
            line(
              c,
              [x, y, x2, y2],
              k === 0 ? '#f1ffff' : k === 1 ? '#3cfbf3' : '#9afef5',
              k === 0 ? 1.8 : 2.6,
            );
            if (k === 2 && j % 3 === 0) line(c, [x, y, x2 - a.ty * 5, y2 + a.tx * 5], '#6cffff', 1.4);
          }
          c.globalAlpha = 1;
          for (const side of [-1, 1]) {
            const d = a.size * (0.86 + 0.06 * sin(j + tm * 4)) * side;
            const [x, y] = getSpot(p, j + 0.7, d);
            dot(c, x, y, 2.8 + 1.5 * sin(j * 0.3 + tm * 4), '#d0fffcbe', 0.67);
          }
          if (a.cold > 0) {
            const size = r * 0.55;
            dot(c, a.x, a.y, r, '#bcf4ff4d');
            if (j % 2 === 0) {
              const [x, y] = getSpot(p, j + 0.3 + 0.25 * sin(tm + j), r * 0.37 * sin(j * 91));
              const v = size * (0.55 + 0.21 * sin(j * 552));
              line(
                c,
                [
                  x - v,
                  y - 2,
                  x - v * 0.36,
                  y - v * 0.75,
                  x + v * 0.85,
                  y - v * 0.42,
                  x + v,
                  y + v * 0.4,
                  x + 2,
                  y + v * 0.65,
                ],
                '#e2ffff',
                1.9,
                '#8de7ffdf',
              );
              if (j % 6 === 0) star(c, x, y, 7 + 2 * sin(tm * 4 + j), '#fff');
            }
          }
        }
      }
      c.restore();
      for (const { p, end, start } of ribbons) {
        const a = p.cells[end],
          edge = p.nodes[end + 1],
          r = a.size;
        if (end === p.n - 1 || end - start < 1 || r < 10) continue;
        for (let j = -4; j <= 4; j++) {
          const k = j / 4,
            d = k * r * 0.86,
            ex = cos(k * PI * 0.52) * Math.min(23, r * 0.59);
          const x = edge.x + d * -edge.ty + ex * edge.tx,
            y = edge.y + d * edge.tx + ex * edge.ty;
          dot(c, x, y, r * (0.095 + sin(tm * 8 + j * 4) * 0.04) + 1, '#daffff', 0.86);
          if (j === 0 && rand() < dt * 11) this.spray(x, y, 3, '#9bfffa', 0.67);
        }
      }
    }
    if (g.leaked > this.lastLeak + 0.07) {
      if (rand() < dt * 21)
        this.spray(g.map.dam[0] - 16, g.map.dam[1] + rand() * 56 - 28, 4, '#c7ffff', 1.2);
      if (g.leaked > this.lastLeak + 2) {
        this.flash = 0.7;
        const loss = Math.floor(g.leaked - this.lastLeak);
        this.lastLeak += loss;
        this.fx({ type: 'leak', at: { x: g.map.dam[0] + 29, y: g.map.dam[1] - 65 }, count: loss });
      }
    }
    if (g.paths[0].cells[0].h > 0.025) {
      c.save();
      c.translate(g.map.inlet[0] - 250, g.map.inlet[1] - 461);
      const r = g.paths[0].cells[0].size;
      const surf = c.createLinearGradient(208, 0, 320, 0);
      surf.addColorStop(0, '#1ce6df00');
      surf.addColorStop(0.28, '#05cbbd');
      surf.addColorStop(0.5, '#0892bb');
      surf.addColorStop(1, '#08c7ed00');
      dot(c, 262, 461, 55, surf, r / 54);
      for (let i = 0; i < 39; i++) {
        const k = (tm * 1.8 + i * 0.271) % 1,
          y = 461 + sin(i * 7.61) * r * 0.82;
        c.globalAlpha = sin(k * PI) * 0.92;
        line(
          c,
          [217 + 79 * k, y, 232 + 91 * k, y + sin(i + tm * 7) * 3],
          i % 3 ? '#b7ffff' : '#eaffff',
          2 + sin(tm + i),
        );
        dot(
          c,
          251 + cos(i * 13.387) * 13 + 12 * k,
          y + cos(i * 89 + tm * 5) * 5,
          3 + (i % 6),
          '#edffff',
          0.74,
        );
      }
      c.restore();
    }
  }
  wheel(g, hover) {
    const c = this.c,
      t = this.sky;
    c.save();
    c.translate(g.fork.x, g.fork.y);
    dot(c, 1, 7, 48, '#55321a60', 0.91);
    if (hover || this.gate > 0) {
      ring(c, 0, 0, 51 + sin(t * 5) * 2, '#fff6ab', 5, 1);
    }
    dot(c, 0, 1, 45, '#803f18');
    outline(c, '#412018', 5);
    dot(c, 0, -3, 44, '#e88d27');
    outline(c, '#5a2a19', 3);
    dot(c, 0, -4, 40, '#ffcc54');
    outline(c, '#ffe792', 3);
    dot(c, 0, -3, 34, '#0a515b');
    outline(c, '#623417', 4);
    dot(c, 0, 0, 30, '#13797b');
    ring(c, 0, -4, 32, '#ce841d', 2, 1, 0.13, 2.91);
    for (let j = 0; j < 4; j++) {
      const a = j * PI * 0.5 + PI * 0.25;
      dot(c, cos(a) * 39, sin(a) * 39 - 3, 3, '#9b501e');
      dot(c, cos(a) * 39 - 1, sin(a) * 39 - 4, 2, '#fff09a');
    }
    c.translate(0, -2);
    for (const k of [-1, 1]) {
      const active = !g.route || g.route === (k === -1 ? 1 : 2);
      const v = [-21, 0, -6, 0, 12, 16 * k];
      const arrow = [-1, 17 * k, 14, 18 * k, 14, 3 * k];
      for (const a of [v, arrow]) line(c, a, active ? '#063e48' : '#176163', 11);
      for (const a of [v, arrow]) line(c, a, active ? '#fff7c0' : '#6aa79a', 6.6);
    }
    c.restore();
  }
  range(x, y, r, col) {
    const c = this.c;
    c.save();
    dot(c, x, y, r, col + '25');
    ring(c, x, y, r, '#102b31a6', 5, 1);
    c.setLineDash([12, 9]);
    c.lineDashOffset = -this.sky * 22;
    ring(c, x, y, r, '#fffdd6', 3, 1);
    c.restore();
  }
  platform(p, hover, armed) {
    const c = this.c;
    c.save();
    c.translate(p.x, p.y + (hover ? -4 : 0));
    const size = hover ? 1.11 : 1;
    c.scale(size, size);
    dot(c, 1, 11, 57, '#48501770', 0.47);
    if (armed || hover) {
      const beat = sin(this.sky * 4 + p.x) * 2.5;
      ring(c, 0, 4, 58 + beat, '#573717a8', 8, 0.59);
      ring(c, 0, 4, 58 + beat, '#fff59d', 5, 0.59);
    }
    this.image('pad', 0, 1, 110, 70);
    const pts = [-17, -6, 17, -6, 0, -6, 0, -20, 0, 8];
    for (const [off, col, w] of [
      [2, '#5f341b', 15],
      [0, '#5c351b', 14],
      [0, hover ? '#fff' : '#fff9d6', 8],
    ]) {
      c.translate(0, off);
      line(c, pts, col, w);
      c.translate(0, -off);
    }
    c.restore();
  }
  tower(t, ui, preview = false) {
    const c = this.c,
      k = t.kind,
      sel = t.id === ui.focus || t.id === ui.hover;
    const time = this.tm;
    c.save();
    c.translate(t.x, t.y);
    if (preview) c.globalAlpha = 0.79;
    dot(c, 0, 8, 66, '#29401582', 0.41);
    if (sel || preview) ring(c, 0, 0, 68, '#fff892', 5, 0.51);
    const l = t.level || 1,
      size = (143 + l * 6) * (sel ? 1.055 : 1);
    const pulse = t.energy || 0;
    const lift = 2.3 * sin(time * 10) * pulse;
    if (pulse > 0) {
      c.save();
      c.globalAlpha = 0.21 * pulse;
      dot(c, 0, -39, 77, types[k].color);
      c.restore();
    }
    this.image(k, 0, -43 - l * 1.3 + lift, size, size);
    if (!preview) {
      const w = l * 23 + 10;
      round(c, -w / 2, 10, w, 25, 11, '#47271a');
      round(c, 2 - w / 2, 12, w - 4, 18, 8, '#805027');
      for (let i = 0; i < l; i++) star(c, 23 * (i - (l - 1) / 2), 21, 11, '#ffda32', 5);
      if ((k === 'grove' && t.tank > 0.3) || (k === 'boiler' && t.delay > 0.01)) {
        const f = k === 'grove' ? Math.min(1, t.tank / t.store) : 1 - t.delay / t.interval;
        round(c, -34, 36, 68, 9, 4, '#2c221b');
        round(c, -32, 38, 64 * f, 5, 3, k === 'grove' ? '#38fbe6' : '#ffc843');
      }
    }
    c.restore();
  }
  siphon(t) {
    if (!t.target || t.energy <= 0.05 || !['pump', 'grove'].includes(t.kind)) return;
    const c = this.c,
      a = t.target,
      k = t.kind === 'pump',
      tx = t.x - (k ? 47 : 3),
      ty = t.y - (k ? 22 : 14);
    const cx = (a.x + tx) * 0.5,
      cy = (a.y + ty) * 0.5 - 64;
    c.save();
    c.globalAlpha = 0.85 * t.energy;
    if (k) {
      ring(c, a.x, a.y, 12 + 4 * sin(this.tm * 13), '#dcffff', 3);
    }
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.quadraticCurveTo(cx, cy, tx, ty);
    outline(c, k ? '#046282' : '#37511f', 10);
    outline(c, k ? '#27dafa' : '#90e847', 6);
    c.setLineDash([11, 17]);
    c.lineDashOffset = -this.tm * 220;
    outline(c, k ? '#e4fffc' : '#ffff9a', 3);
    c.restore();
  }
  whirlpool(v) {
    const c = this.c;
    c.save();
    c.translate(v.x, v.y);
    c.scale(1, 0.74);
    const a = Math.min(1, v.life * 3, (v.duration - v.life) * 6);
    c.scale(a, a);
    ring(c, 0, 0, 141, '#cffaff88', 3, 1);
    c.rotate(-this.tm * 4.5);
    dot(c, 0, 0, 71, '#063b99bc');
    for (let j = 0; j < 4; j++) {
      c.rotate(PI * 0.5);
      c.beginPath();
      for (let i = 0; i < 40; i++) {
        const r = 8 + i * 2.2,
          b = i * 0.095;
        c.lineTo(cos(b) * r, sin(b) * r);
      }
      outline(c, '#1895e9', 19);
      outline(c, '#46f3ff', 11);
      outline(c, '#ebffff', 4);
    }
    dot(c, 0, 0, 17, '#29267d');
    c.restore();
  }
  weather(g) {
    const c = this.c;
    if (g.mode !== 'running' || !g.f.rain || g.time >= g.f.duration) return;
    c.save();
    c.fillStyle = '#2e447b3b';
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < 245; i++) {
      const y = ((i * 451 + this.tm * 806) % 1120) - 30,
        x = (i * 173.6 - y * 0.31 + W) % W;
      line(c, [x, y, x - 5, y + 18], '#d2f3ff91', 2);
    }
    for (let i = 0; i < 28; i++) {
      const a = g.rainCells[(i * 173) % g.rainCells.length],
        f = (this.tm * 2.7 + 0.3 * i) % 1;
      c.globalAlpha = (1 - f) * 0.71;
      ring(c, a.x + 9 * cos(i), a.y + 9 * sin(i), 3 + f * 10, '#d9ffff', 2, 0.4);
    }
    c.restore();
  }
  particles(dt) {
    const c = this.c;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const a = this.drops[i];
      a.age += dt;
      if (a.age >= a.ttl) {
        this.drops.splice(i, 1);
        continue;
      }
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.vy += 681 * dt;
      dot(c, a.x, a.y, a.r * (1 - a.age / a.ttl), a.col, 1.27);
    }
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const a = this.effects[i];
      a.age += dt;
      if (a.age >= a.ttl) {
        this.effects.splice(i, 1);
        continue;
      }
      const { x, y } = a.at,
        f = a.age / a.ttl;
      c.save();
      c.globalAlpha = Math.min(1, (1 - f) * 2.4);
      if (a.type === 'cap') drawCap(c, a, f);
      else if (a.type === 'boil') {
        if (f < 0.25) line(c, [a.tower.x, a.tower.y - 53, x, y], '#ffdb50', 8);
        ring(c, x, y, 13 + f * 76, '#ffc038', 7 * (1 - f));
        for (let j = 0; j < 12; j++) {
          const b = sin(j * 647),
            xx = x + b * (20 + f * 30),
            yy = y - f * (94 + 27 * sin(j * 0.618));
          dot(c, xx, yy, (9 + sin(j * 98) * 4) * (1 + f), j % 3 ? '#fdfcee9a' : '#ffeeb97f');
        }
        if (a.amount >= 2)
          letter(c, '−' + Math.round(a.amount), x, y - 36 - 54 * f, 28, '#fff1a7', '#813414', 5);
      } else if (a.type === 'frost') {
        ring(c, x, y, 4 + f * 56, '#bcfcff', 4);
        for (let j = 0; j < 11; j++)
          star(c, x + cos(j * 64) * (16 + f * 55), y + sin(j * 64) * (14 + f * 55), 9 * (1 - f), '#fff');
      } else if (a.type === 'slap') {
        ring(c, x, y, 35 + f * 122, '#d3ffff', 8 * (1 - f));
        if (f < 0.62) letter(c, 'SLAP!', x, y - 54 - f * 80, 34, '#fff6cc', '#174155');
      } else if (a.type === 'gate') {
        letter(c, a.label, x, y - 62 - f * 30, 29, '#fff5b4', '#412914');
      } else if (a.type === 'leak') {
        letter(c, '−' + a.count, x, y - f * 93, 36, '#ff9887', '#4c1010');
      } else if (['gold', 'level', 'sell', 'reward'].includes(a.type)) {
        letter(
          c,
          a.type === 'level' ? 'Level up!' : '+' + (a.cash || a.count),
          x,
          y - 82 - f * 70,
          34,
          '#ffeb5e',
          '#4d2b1c',
        );
      } else if (a.type === 'place') ring(c, x, y, 49 + f * 45, '#ffffaf', 4 * (1 - f));
      c.restore();
    }
  }
  draw(g, ui, delta, dt) {
    const c = this.c;
    this.sky += delta;
    this.tm += dt;
    this.gate = Math.max(0, this.gate - delta);
    this.flash = Math.max(0, this.flash - delta * 2);
    c.setTransform(this.canvas.width / W, 0, 0, this.canvas.height / H, 0, 0);
    c.lineCap = c.lineJoin = 'round';
    const pads = g.pads;
    this.ambience(delta, g);
    this.hints(g);
    this.water(g, dt);
    drawWaterIntel(c, g, ui, this.sky);
    const show =
      ui.hover >= 0 && ui.tool && types[ui.tool] && !g.towers[ui.hover]
        ? { ...pads[ui.hover], kind: ui.tool, ...stats(ui.tool, 1, g.bonuses) }
        : g.towers[ui.focus] || g.towers[ui.hover];
    if (show) this.range(show.x, show.y, show.range, types[show.kind].color);
    if (ui.snap && (ui.tool === 'vortex' || ui.tool === 'slap')) {
      this.range(ui.snap.x, ui.snap.y, ui.tool === 'vortex' ? 156 : 126, '#66e8f7');
    }
    this.wheel(g, ui.hover === -2);
    for (const p of pads) {
      const tower = g.towers[p.id];
      if (tower) {
        this.tower(tower, ui);
        drawTowerMods(c, g, tower, this.sky, ui.focus === p.id || ui.hover === p.id);
      } else if (show?.id === p.id) this.tower(show, ui, true);
      else this.platform(p, p.id === ui.hover || p.id === ui.site, !!types[ui.tool]);
    }
    if (g.mode === 'running') {
      for (const t of g.towers) if (t) this.siphon(t);
      for (const v of [g.eddy, g.mirror])
        if (v) {
          const scale = v === g.eddy ? 0.55 : 0.75;
          c.save();
          c.translate(v.x, v.y);
          c.scale(scale, scale);
          this.whirlpool({ ...(v === g.eddy ? v : g.vortex), x: 0, y: 0 });
          c.restore();
        }
      if (g.vortex) this.whirlpool(g.vortex);
    }
    this.weather(g);
    this.particles(dt || delta);
    if (this.flash) {
      const gr = c.createLinearGradient(W - 320, 0, W, 0);
      gr.addColorStop(0, '#ff311800');
      gr.addColorStop(1, '#ff3118ab');
      c.save();
      c.globalAlpha = this.flash;
      c.fillStyle = gr;
      c.fillRect(W - 323, 0, 323, H);
      c.restore();
    }
  }
}
