/* Werkzeugkasten: kleine 2D-Starrkörperphysik (Kreise und abgerundete Rechtecke),
   Impulslöser mit Warmstart, getrennte Lagekorrektur und Insel-Schlaf – damit nichts zittert.
   Die Blöcke sind echte Buttons aus der Liste im HTML; das Canvas dahinter malt Schatten, Kanten und Magnetfeld. */

const DT = 1 / 180;      // fester Physikschritt
const ITER = 9;          // Iterationen Geschwindigkeitslöser
const SLOP = 0.5;        // erlaubte Überlappung in px
const GRAVITY = 2400;    // px/s²
const MAX_V = 3000;
const FLOOR = 38;        // Höhe der Bodenplatte (CSS)
const WALL = 5;
const COLORS = {
  data: { face: '#63e3ff', side: '#1f94b8', deep: '#167493' },
  ai: { face: '#c2f970', side: '#7cb52f', deep: '#5b8b1b' },
  ind: { face: '#ffc04d', side: '#c9840f', deep: '#9c6405' },
};
const NAMES = { data: 'Daten & Modelle', ai: 'KI & Anwendungen', ind: 'Industrie & Prozesse' };
const MARKS = { '': 'Werkzeug', data: 'Daten', ai: 'KI & Apps', ind: 'Industrie' };

export default function (root, bx) {
  const { env, clamp, rand, $, $$ } = bx;
  const stage = $('.skills-stage', root);
  const canvas = $('.skills-canvas', root);
  const card = $('.skills-card', root);
  const magnet = $('.skills-magnet', root);
  const mark = $('.skills-mark', root);
  const live = $('.skills-live', root);
  const chips = $$('.skills-filter', root);
  const gravityButton = $('.skills-gravity', root);
  const gLabel = $('.skills-g', root);
  const reduced = env.reducedMotion;

  /* ---------- Körper aus der HTML-Liste ---------- */
  const bodies = $$('.skills-tool', root).map((el, i) => {
    const name = el.textContent.trim();
    const label = document.createElement('span');
    label.textContent = name;
    el.replaceChildren(label);
    el.setAttribute('aria-controls', 'skills-card');
    const ball = el.dataset.shape === 'ball';
    return {
      i, el, label, name, ball,
      group: el.closest('[data-group]').dataset.group,
      ctx: el.parentElement.querySelector('.skills-ctx'),
      x: 0, y: -200, a: 0, vx: 0, vy: 0, w: 0, px: 0, py: 0, pw: 0,
      im: 1, ii: 1, r: 10, W: 40, H: 40,
      nv: ball ? 1 : 4,
      lx: new Float64Array(4), ly: new Float64Array(4), lnx: new Float64Array(4), lny: new Float64Array(4),
      wx: new Float64Array(4), wy: new Float64Array(4), nx: new Float64Array(4), ny: new Float64Array(4),
      x0: 0, x1: 0, y0: 0, y1: 0,
      sleep: false, still: 0, inside: false, held: false, mag: false, mt: 0, tx: 0, ty: 0,
      flip: false, dirty: true, parent: i, path: null, shadow: null,
    };
  });
  const byEl = new Map(bodies.map((b) => [b.el, b]));
  const N = bodies.length;

  root.classList.add('is-live');

  let W = 0, H = 0, F = 16, view = null;
  let gravityOn = true, filter = '', started = false, redraw = true;
  let joint = null, picked = null, cardBox = null, shelfBottom = 0;
  let clock = 0, acc = 0, nextHop = 0, lastTouch = -1e9, lastSound = 0;
  const particles = [];

  /* ---------- Geometrie ---------- */
  function place(b) {
    const c = Math.cos(b.a), s = Math.sin(b.a);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let k = 0; k < b.nv; k++) {
      const x = b.x + c * b.lx[k] - s * b.ly[k], y = b.y + s * b.lx[k] + c * b.ly[k];
      b.wx[k] = x; b.wy[k] = y;
      b.nx[k] = c * b.lnx[k] - s * b.lny[k]; b.ny[k] = s * b.lnx[k] + c * b.lny[k];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    b.x0 = x0 - b.r; b.x1 = x1 + b.r; b.y0 = y0 - b.r; b.y1 = y1 + b.r;
  }

  const unit = (() => {
    const ctx = document.createElement('canvas').getContext('2d');
    return () => {
      ctx.font = '800 100px Manrope, system-ui, sans-serif';
      return bodies.map((b) => ctx.measureText(b.name).width / 100 * 0.985);
    };
  })();

  function dims(b, tw, f) {
    if (b.ball) { const d = Math.max(tw * f + f * 1.7, f * 3.7); return [d, d]; }
    const h = f * 2.9;
    return [Math.max(tw * f + f * 2.9, h * 1.6), h];
  }

  function shapeAll() {
    const widths = unit();
    const area = (f) => bodies.reduce((sum, b) => {
      const [w, h] = dims(b, widths[b.i], f);
      return sum + (b.ball ? Math.PI * w * w / 4 : w * h);
    }, 0);
    const target = W * (H - FLOOR) * (W < 640 ? 0.37 : 0.27);
    F = clamp(18 * Math.sqrt(target / area(18)), 12.4, 22);
    for (const b of bodies) {
      const [w, h] = dims(b, widths[b.i], F);
      b.W = w; b.H = h;
      let mass;
      if (b.ball) {
        b.r = w / 2; b.lx[0] = b.ly[0] = 0;
        mass = Math.PI * b.r * b.r;
        b.im = 4000 / mass; b.ii = b.im / (b.r * b.r / 2);
      } else {
        b.r = h * 0.27;
        const hx = w / 2 - b.r, hy = h / 2 - b.r;
        [[-hx, -hy, 0, -1], [hx, -hy, 1, 0], [hx, hy, 0, 1], [-hx, hy, -1, 0]].forEach(([x, y, nx, ny], k) => {
          b.lx[k] = x; b.ly[k] = y; b.lnx[k] = nx; b.lny[k] = ny;
        });
        mass = w * h;
        b.im = 4000 / mass; b.ii = b.im / ((w * w + h * h) / 12);
      }
      b.el.style.setProperty('--w', `${w.toFixed(1)}px`);
      b.el.style.setProperty('--h', `${h.toFixed(1)}px`);
      b.el.style.setProperty('--br', `${b.r.toFixed(1)}px`);
      b.el.style.setProperty('--fs', `${F.toFixed(2)}px`);
      b.path = new Path2D();
      if (b.ball) b.path.arc(0, 0, b.r - 0.5, 0, Math.PI * 2);
      else if (b.path.roundRect) b.path.roundRect(-w / 2, -h / 2, w, h, b.r);
      else b.path.rect(-w / 2, -h / 2, w, h);
      b.shadow = shadowSprite(b);
      b.dirty = true;
    }
  }

  const PAD = 34;
  function shadowSprite(b) {
    const dpr = view?.dpr || 1, c = document.createElement('canvas');
    c.width = Math.ceil((b.W + PAD * 2) * dpr); c.height = Math.ceil((b.H + PAD * 2) * dpr);
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    g.shadowColor = 'rgba(16,32,27,.34)'; g.shadowBlur = 20 * dpr; g.shadowOffsetX = 5000 * dpr;
    g.translate(PAD + b.W / 2 - 5000, PAD + b.H / 2);
    g.fill(b.path);
    return c;
  }

  /* ---------- Kollision ---------- */
  let cache = new Map(), nextCache = new Map();
  const pool = [];
  let nC = 0;

  function contact(a, b, px, py, nx, ny, sep, key) {
    const c = pool[nC] || (pool[nC] = {});
    nC++;
    c.a = a; c.b = b; c.px = px; c.py = py; c.nx = nx; c.ny = ny; c.sep = sep; c.key = key;
  }

  /* größte Trennung der Ecken von q entlang der Flächennormalen von p */
  let sepFace = 0;
  function faceSep(p, q) {
    let best = -1e9;
    for (let k = 0; k < 4; k++) {
      const nx = p.nx[k], ny = p.ny[k];
      let min = 1e9;
      for (let j = 0; j < 4; j++) {
        const d = nx * (q.wx[j] - p.wx[k]) + ny * (q.wy[j] - p.wy[k]);
        if (d < min) min = d;
      }
      if (min > best) { best = min; sepFace = k; }
    }
    return best;
  }

  /* Kreis c gegen Rechteck p; swapped = Kreis ist Körper B */
  function circlePoly(c, p, key, swapped) {
    const cx = c.wx[0], cy = c.wy[0], rr = c.r + p.r;
    let maxS = -1e9, mk = 0;
    for (let k = 0; k < 4; k++) {
      const s = p.nx[k] * (cx - p.wx[k]) + p.ny[k] * (cy - p.wy[k]);
      if (s > maxS) { maxS = s; mk = k; }
    }
    if (maxS > rr) return;
    let nx, ny, dist;
    if (maxS < 1e-4) { nx = p.nx[mk]; ny = p.ny[mk]; dist = maxS; }
    else {
      let best = 1e18, qx = 0, qy = 0;
      for (let k = 0; k < 4; k++) {
        const j = (k + 1) & 3, ex = p.wx[j] - p.wx[k], ey = p.wy[j] - p.wy[k];
        const u = clamp(((cx - p.wx[k]) * ex + (cy - p.wy[k]) * ey) / (ex * ex + ey * ey || 1));
        const x = p.wx[k] + ex * u, y = p.wy[k] + ey * u, d = (cx - x) ** 2 + (cy - y) ** 2;
        if (d < best) { best = d; qx = x; qy = y; }
      }
      dist = Math.sqrt(best);
      if (dist >= rr || dist < 1e-6) return;
      nx = (cx - qx) / dist; ny = (cy - qy) / dist;
    }
    const sep = dist - rr;
    if (sep >= 0) return;
    const px = cx - nx * (c.r + sep / 2), py = cy - ny * (c.r + sep / 2);
    if (swapped) contact(p, c, px, py, nx, ny, sep, key);
    else contact(c, p, px, py, -nx, -ny, sep, key);
  }

  function polyPoly(a, b, key) {
    const rr = a.r + b.r;
    const sa = faceSep(a, b); const fa = sepFace;
    if (sa >= rr) return;
    const sb = faceSep(b, a); const fb = sepFace;
    if (sb >= rr) return;
    const flip = sb > sa + 0.15;
    const ref = flip ? b : a, inc = flip ? a : b, ir = flip ? fb : fa;
    const nx = ref.nx[ir], ny = ref.ny[ir];
    let ii = 0, low = 1e9;
    for (let k = 0; k < 4; k++) { const d = inc.nx[k] * nx + inc.ny[k] * ny; if (d < low) { low = d; ii = k; } }
    const v1x = ref.wx[ir], v1y = ref.wy[ir], v2x = ref.wx[(ir + 1) & 3], v2y = ref.wy[(ir + 1) & 3];
    let p1x = inc.wx[ii], p1y = inc.wy[ii], p2x = inc.wx[(ii + 1) & 3], p2y = inc.wy[(ii + 1) & 3];
    const len = Math.hypot(v2x - v1x, v2y - v1y) || 1, tx = (v2x - v1x) / len, ty = (v2y - v1y) / len;
    const u1 = (p1x - v1x) * tx + (p1y - v1y) * ty, u2 = (p2x - v1x) * tx + (p2y - v1y) * ty;

    if (Math.max(sa, sb) > 0.01 && (Math.max(u1, u2) < 0 || Math.min(u1, u2) > len)) {
      /* Ecke an Ecke */
      const vx = u1 < 0 && u2 < 0 ? v1x : v2x, vy = u1 < 0 && u2 < 0 ? v1y : v2y;
      const near1 = (p1x - vx) ** 2 + (p1y - vy) ** 2 < (p2x - vx) ** 2 + (p2y - vy) ** 2;
      const qx = near1 ? p1x : p2x, qy = near1 ? p1y : p2y;
      const d = Math.hypot(qx - vx, qy - vy);
      if (d >= rr || d < 1e-6) return;
      const ux = (qx - vx) / d, uy = (qy - vy) / d, mid = ref.r + (d - rr) / 2;
      contact(a, b, vx + ux * mid, vy + uy * mid, flip ? -ux : ux, flip ? -uy : uy, d - rr, key * 64 + 60);
      return;
    }
    /* einfallende Kante an den Seiten der Referenzfläche abschneiden */
    const du = u2 - u1;
    let t0 = 0, t1 = 1;
    if (Math.abs(du) > 1e-9) {
      const ta = -u1 / du, tb = (len - u1) / du;
      t0 = Math.max(0, Math.min(ta, tb)); t1 = Math.min(1, Math.max(ta, tb));
      if (t0 > t1) return;
    }
    for (let e = 0; e < 2; e++) {
      const t = e ? t1 : t0;
      if (e && t1 - t0 < 1e-3) break;
      const x = p1x + (p2x - p1x) * t, y = p1y + (p2y - p1y) * t;
      const d = (x - v1x) * nx + (y - v1y) * ny, sep = d - rr;
      if (sep >= 0) continue;
      const back = inc.r + sep / 2;
      contact(a, b, x - nx * back, y - ny * back, flip ? -nx : nx, flip ? -ny : ny, sep,
        key * 64 + (flip ? 32 : 0) + ir * 8 + ii * 2 + e);
    }
  }

  function collide(a, b) {
    const key = a.i * 32 + b.i;
    if (a.ball && b.ball) {
      const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) return;
      const d = Math.sqrt(d2) || 0.001, nx = d2 ? dx / d : 0, ny = d2 ? dy / d : 1, m = a.r + (d - rr) / 2;
      contact(a, b, a.x + nx * m, a.y + ny * m, nx, ny, d - rr, key * 64);
    } else if (a.ball) circlePoly(a, b, key * 64, false);
    else if (b.ball) circlePoly(b, a, key * 64, true);
    else polyPoly(a, b, key);
  }

  function walls(b) {
    const floor = H - FLOOR, r = b.r, base = (1 << 20) + b.i * 64;
    if (b.y1 > floor) for (let k = 0; k < b.nv; k++) {
      const s = floor - b.wy[k] - r;
      if (s < 0) contact(b, null, b.wx[k], b.wy[k] + r + s / 2, 0, 1, s, base + k);
    }
    if (b.x0 < WALL) for (let k = 0; k < b.nv; k++) {
      const s = b.wx[k] - r - WALL;
      if (s < 0) contact(b, null, b.wx[k] - r - s / 2, b.wy[k], -1, 0, s, base + 8 + k);
    }
    if (b.x1 > W - WALL) for (let k = 0; k < b.nv; k++) {
      const s = W - WALL - b.wx[k] - r;
      if (s < 0) contact(b, null, b.wx[k] + r + s / 2, b.wy[k], 1, 0, s, base + 16 + k);
    }
    if (b.inside && b.y0 < WALL) for (let k = 0; k < b.nv; k++) {
      const s = b.wy[k] - r - WALL;
      if (s < 0) contact(b, null, b.wx[k], b.wy[k] - r - s / 2, 0, -1, s, base + 24 + k);
    }
  }

  /* ---------- Löser ---------- */
  function prepare(c, dt, bounce) {
    const { a, b, nx, ny } = c;
    c.ima = a.sleep ? 0 : a.im; c.iia = a.sleep ? 0 : a.ii;
    c.imb = !b || b.sleep ? 0 : b.im; c.iib = !b || b.sleep ? 0 : b.ii;
    c.rax = c.px - a.x; c.ray = c.py - a.y;
    c.rbx = b ? c.px - b.x : 0; c.rby = b ? c.py - b.y : 0;
    const rna = c.rax * ny - c.ray * nx, rnb = c.rbx * ny - c.rby * nx;
    c.mn = 1 / (c.ima + c.imb + c.iia * rna * rna + c.iib * rnb * rnb || 1);
    const rta = c.rax * nx + c.ray * ny, rtb = c.rbx * nx + c.rby * ny;
    c.mt = 1 / (c.ima + c.imb + c.iia * rta * rta + c.iib * rtb * rtb || 1);
    const vn = relative(c, nx, ny);
    c.bounce = vn < -170 ? -bounce * vn : 0;
    c.bias = Math.min(240, 0.22 / dt * Math.max(0, -c.sep - SLOP));
    c.pp = 0;
    const old = cache.get(c.key);
    c.pn = old ? old.pn : 0; c.pt = old ? old.pt : 0;
    c.fresh = !old; c.vn0 = vn;
  }
  function relative(c, dx, dy) {
    const a = c.a, b = c.b;
    let vx = -(a.vx - a.w * c.ray), vy = -(a.vy + a.w * c.rax);
    if (b) { vx += b.vx - b.w * c.rby; vy += b.vy + b.w * c.rbx; }
    return vx * dx + vy * dy;
  }
  function impulse(c, x, y) {
    const a = c.a, b = c.b;
    a.vx -= c.ima * x; a.vy -= c.ima * y; a.w -= c.iia * (c.rax * y - c.ray * x);
    if (b) { b.vx += c.imb * x; b.vy += c.imb * y; b.w += c.iib * (c.rbx * y - c.rby * x); }
  }
  function solve(c, mu) {
    const { nx, ny } = c;
    const tx = -ny, ty = nx;
    const vt = relative(c, tx, ty);
    const max = mu * c.pn;
    const pt = clamp(c.pt - vt * c.mt, -max, max);
    impulse(c, tx * (pt - c.pt), ty * (pt - c.pt));
    c.pt = pt;
    const vn = relative(c, nx, ny);
    const pn = Math.max(0, c.pn + (c.bounce - vn) * c.mn);
    impulse(c, nx * (pn - c.pn), ny * (pn - c.pn));
    c.pn = pn;
  }
  function solvePosition(c) {
    if (!c.bias) return;
    const { a, b, nx, ny } = c;
    let vx = -(a.px - a.pw * c.ray), vy = -(a.py + a.pw * c.rax);
    if (b) { vx += b.px - b.pw * c.rby; vy += b.py + b.pw * c.rbx; }
    const pp = Math.max(0, c.pp + (c.bias - (vx * nx + vy * ny)) * c.mn);
    const x = nx * (pp - c.pp), y = ny * (pp - c.pp);
    c.pp = pp;
    a.px -= c.ima * x; a.py -= c.ima * y; a.pw -= c.iia * (c.rax * y - c.ray * x);
    if (b) { b.px += c.imb * x; b.py += c.imb * y; b.pw += c.iib * (c.rbx * y - c.rby * x); }
  }

  /* Ziehpunkt: elastische Kopplung zwischen Zeiger und gegriffener Stelle */
  function solveJoint(dt) {
    const b = joint.b, c = Math.cos(b.a), s = Math.sin(b.a);
    const rx = c * joint.lx - s * joint.ly, ry = s * joint.lx + c * joint.ly;
    let gx = (joint.tx - b.x - rx) * 24, gy = (joint.ty - b.y - ry) * 24;
    const speed = Math.hypot(gx, gy);
    if (speed > MAX_V) { gx *= MAX_V / speed; gy *= MAX_V / speed; }
    const dvx = gx - (b.vx - b.w * ry), dvy = gy - (b.vy + b.w * rx);
    const k11 = b.im + b.ii * ry * ry, k12 = -b.ii * rx * ry, k22 = b.im + b.ii * rx * rx;
    const det = k11 * k22 - k12 * k12 || 1;
    let px = (k22 * dvx - k12 * dvy) / det, py = (k11 * dvy - k12 * dvx) / det;
    const cap = 26000 * dt / b.im, p = Math.hypot(px, py);
    if (p > cap) { px *= cap / p; py *= cap / p; }
    b.vx += b.im * px; b.vy += b.im * py; b.w += b.ii * (rx * py - ry * px);
  }

  function find(i) { while (bodies[i].parent !== i) { bodies[i].parent = bodies[bodies[i].parent].parent; i = bodies[i].parent; } return i; }

  function impact(c, speed) {
    const now = performance.now();
    if (speed > 420 && now - lastSound > 70) {
      lastSound = now;
      bx.sfx(speed > 1100 ? 'punch' : 'tick', clamp(speed / 2600, 0.12, 0.45));
    }
    if (speed > 650 && !reduced && particles.length < 60) {
      const col = COLORS[c.a.group].side;
      for (let k = 0; k < 5; k++) {
        particles.push({ x: c.px, y: c.py, vx: rand(-190, 190), vy: rand(-240, -30), t: 0, life: rand(0.25, 0.5), r: rand(1.5, 3.5), col });
      }
    }
  }

  function step(dt) {
    const g = gravityOn ? GRAVITY : 0;
    const linear = 1 / (1 + dt * (gravityOn ? 0.08 : 0.5));
    const angular = 1 / (1 + dt * (gravityOn ? 0.7 : 0.25));

    for (const b of bodies) {
      b.parent = b.i;
      if (b.sleep) continue;
      if (b.mag && !b.held) {
        b.mt += dt;
        if (b.mt < 0) b.vy += g * dt;
        else {
          const k = 34 + 130 * Math.min(1, b.mt / 0.55), d = 2 * Math.sqrt(k) * 0.7;
          const bob = reduced ? 0 : Math.sin(clock * 1.9 + b.i * 1.3) * 2.4;
          b.vx += (k * (b.tx - b.x) - d * b.vx) * dt;
          b.vy += (k * (b.ty + bob - b.y) - d * b.vy) * dt;
          const turn = Math.atan2(Math.sin(-b.a), Math.cos(-b.a));
          b.w += (k * 1.3 * turn - d * 1.25 * b.w) * dt;
        }
      } else {
        b.vy += g * dt;
        b.vx *= linear; b.vy *= linear; b.w *= angular;
        if (!gravityOn && !b.held && b.vx * b.vx + b.vy * b.vy < 900 && Math.random() < dt * 0.7) {
          b.vx += rand(-70, 70); b.vy += rand(-70, 70); b.w += rand(-0.5, 0.5);
        }
      }
      const speed = Math.hypot(b.vx, b.vy);
      if (speed > MAX_V) { b.vx *= MAX_V / speed; b.vy *= MAX_V / speed; }
      b.w = clamp(b.w, -18, 18);
      place(b);
    }

    nC = 0;
    for (let i = 0; i < N; i++) {
      const a = bodies[i];
      for (let j = i + 1; j < N; j++) {
        const b = bodies[j];
        if ((a.sleep && b.sleep) || a.mag || b.mag) continue;
        if (a.x1 < b.x0 || b.x1 < a.x0 || a.y1 < b.y0 || b.y1 < a.y0) continue;
        const before = nC;
        collide(a, b);
        if (nC > before && (a.sleep || b.sleep)) {
          const awake = a.sleep ? b : a, asleep = a.sleep ? a : b;
          if (awake.held || awake.vx * awake.vx + awake.vy * awake.vy > 2500) { asleep.sleep = false; asleep.still = 0; place(asleep); }
        }
      }
      if (!a.sleep) walls(a);
    }

    const bounce = gravityOn ? 0.2 : 0.72;
    for (let n = 0; n < nC; n++) prepare(pool[n], dt, bounce);
    for (let n = 0; n < nC; n++) {
      const c = pool[n];
      if (c.pn || c.pt) impulse(c, c.nx * c.pn - c.ny * c.pt, c.ny * c.pn + c.nx * c.pt);
    }
    for (let it = 0; it < ITER; it++) {
      if (joint && it < 5) solveJoint(dt);
      for (let n = 0; n < nC; n++) solve(pool[n], pool[n].b ? 0.42 : 0.55);
    }
    for (let it = 0; it < 4; it++) for (let n = 0; n < nC; n++) solvePosition(pool[n]);

    nextCache.clear();
    for (let n = 0; n < nC; n++) {
      const c = pool[n];
      nextCache.set(c.key, { pn: c.pn, pt: c.pt });
      if (c.fresh && c.vn0 < -420) impact(c, -c.vn0);
      if (c.b && !c.a.sleep && !c.b.sleep) {
        const ra = find(c.a.i), rb = find(c.b.i);
        if (ra !== rb) bodies[ra].parent = rb;
      }
    }
    [cache, nextCache] = [nextCache, cache];

    for (const b of bodies) {
      if (b.sleep) continue;
      b.x += (b.vx + b.px) * dt; b.y += (b.vy + b.py) * dt; b.a += (b.w + b.pw) * dt;
      b.px = b.py = b.pw = 0;
      /* Sicherheitsnetz: nichts verlässt die Bühne */
      const min = Math.min(b.W, b.H) / 2;
      b.x = clamp(b.x, min, Math.max(min, W - min));
      if (b.y > H - FLOOR - min * 0.6) { b.y = H - FLOOR - min * 0.6; b.vy = Math.min(0, b.vy); }
      if (b.inside && b.y < min * 0.6) { b.y = min * 0.6; b.vy = Math.max(0, b.vy); }
      place(b);
      if (!b.inside && b.y0 > WALL) b.inside = true;
      const quiet = gravityOn && !b.mag && !b.held && b.inside && b.vx * b.vx + b.vy * b.vy < 140 && Math.abs(b.w) < 0.14;
      b.still = quiet ? b.still + dt : 0;
      b.dirty = true;
    }

    /* Inseln schlafen nur gemeinsam ein */
    const restless = new Set();
    for (const b of bodies) if (!b.sleep && b.still < 0.55) restless.add(find(b.i));
    for (const b of bodies) {
      if (b.sleep || restless.has(find(b.i))) continue;
      b.sleep = true; b.vx = b.vy = b.w = 0;
    }
  }

  function wake() { for (const b of bodies) { b.sleep = false; b.still = 0; b.dirty = true; } redraw = true; }

  /* Ruhige Variante: Ergebnis vorab rechnen und erst dann zeigen */
  function settle(seconds = 4) {
    for (let n = 0; n < seconds / DT && bodies.some((b) => !b.sleep && !b.mag); n++) step(DT);
    for (const b of bodies) if (b.mag) { b.x = b.tx; b.y = b.ty; b.a = 0; b.vx = b.vy = b.w = 0; place(b); b.dirty = true; }
    particles.length = 0;
  }

  /* ---------- Darstellung ---------- */
  function paintDom(b) {
    const angle = b.a;
    const cos = Math.cos(angle);
    if (cos < (b.flip ? 0.12 : -0.12)) { if (!b.flip) b.flip = true; } else b.flip = false;
    const lift = b.held ? ' scale(1.07)' : '';
    const pos = `translate3d(${(b.x - b.W / 2).toFixed(2)}px,${(b.y - b.H / 2).toFixed(2)}px,0)`;
    if (b.ball) {
      b.el.style.transform = pos + lift;
      b.label.style.transform = `rotate(${(angle + (b.flip ? Math.PI : 0)).toFixed(4)}rad)`;
    } else {
      b.el.style.transform = `${pos} rotate(${angle.toFixed(4)}rad)${lift}`;
      b.label.style.transform = b.flip ? 'rotate(180deg)' : '';
    }
  }

  function draw() {
    const ctx = view.ctx;
    ctx.clearRect(0, 0, view.w, view.h);

    for (const b of bodies) {
      const lift = b.held ? 26 : b.mag ? 18 : 10;
      ctx.save();
      ctx.globalAlpha = b.mag || !filter || b.held ? 1 : 0.3;
      ctx.translate(b.x, b.y + lift);
      if (!b.ball) ctx.rotate(b.a);
      ctx.drawImage(b.shadow, -b.W / 2 - PAD, -b.H / 2 - PAD, b.W + PAD * 2, b.H + PAD * 2);
      ctx.restore();
    }

    if (filter) drawField(ctx);

    for (const b of bodies) {
      const depth = b.held ? 11 : 7;
      const col = COLORS[b.group];
      ctx.globalAlpha = b.mag || !filter || b.held || b === picked ? 1 : 0.22;
      for (let d = depth; d > 0; d -= 2) {
        ctx.save();
        ctx.translate(b.x, b.y + d);
        if (!b.ball) ctx.rotate(b.a);
        if (b.held) ctx.scale(1.07, 1.07);
        ctx.fillStyle = d > depth - 2 ? col.deep : col.side;
        ctx.fill(b.path);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;

    for (const p of particles) {
      ctx.globalAlpha = 1 - p.t / p.life;
      ctx.fillStyle = p.col;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (picked && cardBox && !card.hidden) {
      const sx = clamp(picked.x, cardBox.x + 20, cardBox.x + cardBox.w - 20);
      const sy = picked.y > cardBox.y + cardBox.h ? cardBox.y + cardBox.h : picked.y < cardBox.y ? cardBox.y : cardBox.y + cardBox.h / 2;
      const ex = sx === picked.x && sy === cardBox.y + cardBox.h / 2 ? (picked.x < cardBox.x ? cardBox.x : cardBox.x + cardBox.w) : sx;
      ctx.strokeStyle = 'rgba(21,32,29,.7)'; ctx.lineWidth = 1.5; ctx.setLineDash([2, 5]); ctx.lineDashOffset = -clock * 26;
      ctx.beginPath(); ctx.moveTo(ex, sy); ctx.quadraticCurveTo(ex, (sy + picked.y) / 2, picked.x, picked.y); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawField(ctx) {
    const col = COLORS[filter];
    const half = Math.min(620, W * 0.86) / 2;
    ctx.lineCap = 'round';
    for (const b of bodies) {
      if (!b.mag || b.held || b.mt < 0) continue;
      const dist = Math.hypot(b.tx - b.x, b.ty - b.y);
      const pull = clamp(dist / 160);
      const sx = clamp(W / 2 + (b.x - W / 2) * 0.62, W / 2 - half + 34, W / 2 + half - 34);
      ctx.strokeStyle = col.side;
      ctx.lineWidth = 1.2 + pull * 1.6;
      ctx.globalAlpha = 0.3 + pull * 0.55;
      ctx.setLineDash([3, 8]);
      ctx.lineDashOffset = clock * (26 + pull * 90);
      const top = b.y - b.H / 2 + 4;
      for (const off of [-0.3, 0.3]) {
        const ex = b.x + b.W * off, mx = (sx + ex) / 2 + b.W * off * 0.9;
        ctx.beginPath(); ctx.moveTo(sx + off * 26, 34); ctx.quadraticCurveTo(mx, (34 + top) / 2, ex, top); ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  function render(force) {
    let moved = false;
    for (const b of bodies) if (b.dirty) { paintDom(b); b.dirty = false; moved = true; }
    if (force || moved || redraw || particles.length || filter || picked) { draw(); redraw = false; }
  }

  /* ---------- Sortierplätze am Magneten ---------- */
  function slots() {
    shelfBottom = 0;
    if (!filter) return;
    const list = bodies.filter((b) => b.group === filter);
    const gapX = Math.max(8, F * 0.85), gapY = Math.max(13, F * 0.95);
    const pack = (limit) => {
      const rows = [];
      for (const b of list) {
        const row = rows[rows.length - 1];
        if (row && row.width + gapX + b.W <= limit) { row.items.push(b); row.width += gapX + b.W; }
        else rows.push({ items: [b], width: b.W });
      }
      return rows;
    };
    const max = Math.min(W - 20, 900);
    let rows = pack(max);
    for (let limit = max - 10; limit > 100; limit -= 10) {
      const tryRows = pack(limit);
      if (tryRows.length > rows.length) break;
      rows = tryRows;
    }
    let y = 34 + gapY + 6;
    for (const row of rows) {
      const h = Math.max(...row.items.map((b) => b.H));
      let x = W / 2 - row.width / 2;
      for (const b of row.items) { b.tx = x + b.W / 2; b.ty = y + h / 2; x += b.W + gapX; }
      y += h + gapY;
    }
    shelfBottom = y;
  }

  /* ---------- Kontextkarte ---------- */
  function placeCard() {
    if (card.hidden || !picked) return;
    const small = W < 640;
    card.classList.toggle('is-left', !small && (filter ? false : picked.x > W * 0.55));
    let top = filter ? shelfBottom + 6 : 16;
    top = Math.max(12, Math.min(top, H - FLOOR - card.offsetHeight - 14));
    card.style.setProperty('--card-top', `${top}px`);
    cardBox = { x: card.offsetLeft, y: card.offsetTop, w: card.offsetWidth, h: card.offsetHeight };
    redraw = true;
  }

  function closeCard(focusBack) {
    if (!picked) return;
    const el = picked.el;
    el.classList.remove('is-picked');
    el.removeAttribute('aria-expanded');
    card.hidden = true;
    picked = null; cardBox = null; redraw = true;
    if (focusBack) el.focus({ preventScroll: true });
  }

  function pick(b, keyboard) {
    closeCard();
    picked = b;
    b.el.classList.add('is-picked');
    b.el.setAttribute('aria-expanded', 'true');
    card.dataset.group = b.group;
    $('.skills-card-group', card).textContent = NAMES[b.group];
    $('.skills-card-name', card).textContent = b.name;
    const ctx = b.ctx ? b.ctx.cloneNode(true) : null;
    $('.skills-card-ctx', card).replaceChildren(...(ctx ? [ctx] : []));
    $('.skills-card-pull', card).textContent = filter === b.group ? 'Alle wieder fallen lassen ↓' : 'Ganze Gruppe anziehen ↑';
    card.hidden = false;
    card.style.animation = 'none'; void card.offsetWidth; card.style.animation = '';
    const uses = ctx ? [...ctx.querySelectorAll('a')].map((a) => a.textContent).join('; ') : '';
    live.textContent = `${b.name}, Gruppe ${NAMES[b.group]}.${uses ? ` Kontext: ${uses}.` : ''}`;
    placeCard();
    if (gravityOn && !b.mag && !reduced) { wake(); b.vy -= 430; b.w += rand(-1.6, 1.6); }
    bx.sfx('pop');
    if (keyboard) card.focus({ preventScroll: true });
    redraw = true;
  }

  $('.skills-card-close', card).addEventListener('click', () => closeCard(true));
  $('.skills-card-pull', card).addEventListener('click', () => {
    const group = picked.group;
    setFilter(filter === group ? '' : group);
    chips.find((c) => c.dataset.filter === filter)?.focus({ preventScroll: true });
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && picked) closeCard(root.contains(document.activeElement)); });

  /* ---------- Aktionen ---------- */
  function setFilter(key) {
    start();
    closeCard();
    lastTouch = performance.now();
    filter = key;
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.filter === key)));
    mark.textContent = MARKS[key];
    magnet.classList.toggle('is-on', !!key);
    if (key) {
      magnet.style.setProperty('--c', COLORS[key].face);
      $('.skills-magnet-label', magnet).textContent = `Magnet · ${NAMES[key]}`;
    }
    let order = 0;
    for (const b of bodies) {
      const on = b.group === key;
      if (b.mag && !on) { b.vx += rand(-140, 140); b.vy += rand(-90, 30); b.w += rand(-3, 3); }
      if (on && !b.mag) b.mt = reduced ? 1 : -0.045 * order;
      if (on) order++;
      b.mag = on;
      b.el.classList.toggle('is-mag', on);
      b.el.classList.toggle('is-dim', !!key && !on);
    }
    slots();
    wake();
    if (reduced && started) { settle(); render(true); }
    live.textContent = key ? `${NAMES[key]}: ${order} Werkzeuge nach oben sortiert.` : 'Alle Werkzeuge liegen wieder lose.';
    bx.sfx('whoosh', 0.8);
  }
  chips.forEach((c) => c.addEventListener('click', () => setFilter(c.dataset.filter === filter ? '' : c.dataset.filter)));

  $('.skills-shake', root).addEventListener('click', () => {
    lastTouch = performance.now();
    closeCard();
    start();
    wake();
    const k = clamp(H / 620, 0.8, 1.1);
    for (const b of bodies) {
      b.vy = gravityOn ? -rand(600, 1300) * k : rand(-800, 800);
      b.vx += rand(-560, 560) * k;
      b.w += rand(-8, 8);
    }
    if (reduced) settle(); else { bx.shake(stage, 12); bx.sfx('whoosh', 1); }
  });

  gravityButton.addEventListener('click', () => {
    lastTouch = performance.now();
    closeCard();
    start();
    gravityOn = !gravityOn;
    root.classList.toggle('is-zero-g', !gravityOn);
    gravityButton.textContent = gravityOn ? 'Schwerkraft aus' : 'Schwerkraft an';
    gLabel.textContent = gravityOn ? 'g = 9,81 m/s²' : 'g = 0 · schwerelos';
    wake();
    if (!gravityOn) {
      drift();
      if (reduced) scatter();
    } else if (reduced) settle();
    live.textContent = gravityOn ? 'Schwerkraft an.' : 'Schwerkraft aus. Die Werkzeuge schweben.';
    bx.sfx(gravityOn ? 'punch' : 'pop', 0.6);
  });

  /* Schwerelos: jedem losen Block einen eigenen Platz im Raum geben */
  function spots() {
    const free = bodies.filter((b) => !b.mag).sort((a, b) => a.x - b.x);
    const cols = W < 640 ? 3 : 7, rows = Math.ceil(free.length / cols);
    const top = shelfBottom + 10, cell = (H - FLOOR - top - 10) / rows;
    const columns = [];
    for (let c = 0; c < cols; c++) columns.push(free.slice(c * rows, (c + 1) * rows).sort((a, b) => a.y - b.y));
    return columns.flatMap((list, c) => list.map((b, r) => ({
      b,
      x: clamp((c + 0.5 + (r % 2 ? 0.14 : -0.14)) * (W / cols), b.W / 2 + 8, Math.max(b.W / 2 + 8, W - b.W / 2 - 8)),
      y: top + (r + 0.5) * cell,
    })));
  }
  function drift() {
    for (const { b, x, y } of spots()) {
      b.vx = (x - b.x) * 0.62 + rand(-35, 35);
      b.vy = (y - b.y) * 0.62 + rand(-35, 35);
      b.w = rand(-1.2, 1.2);
    }
  }
  function scatter() {
    for (const { b, x, y } of spots()) {
      b.x = x; b.y = y; b.a = rand(-0.18, 0.18); b.vx = b.vy = b.w = 0; b.sleep = true; place(b); b.dirty = true;
    }
  }

  /* ---------- Greifen, Werfen, Antippen ---------- */
  const local = (s) => [s.x - stage.clientLeft, s.y - stage.clientTop];
  bx.drag(stage, {
    start: (s) => {
      const el = s.event.target.closest?.('.skills-tool');
      if (!el) {
        if (!s.event.target.closest?.('.skills-card')) closeCard();
        return false;
      }
      if (joint) return false;
      const b = byEl.get(el);
      const [x, y] = local(s);
      const c = Math.cos(b.a), sn = Math.sin(b.a), dx = x - b.x, dy = y - b.y;
      joint = { b, lx: c * dx + sn * dy, ly: -sn * dx + c * dy, tx: x, ty: y, sx: x, sy: y, moved: 0, t0: performance.now() };
      b.held = true; b.inside = b.y0 > WALL;
      el.classList.add('is-held');
      lastTouch = performance.now();
      wake();
      bx.sfx('tick');
      s.event.preventDefault();
      return true;
    },
    move: (s) => {
      if (!joint) return;
      const [x, y] = local(s);
      joint.tx = clamp(x, 10, W - 10); joint.ty = clamp(y, 10, H - FLOOR - 4);
      joint.moved = Math.max(joint.moved, Math.hypot(x - joint.sx, y - joint.sy));
      if (joint.moved > 8) closeCard();
      lastTouch = performance.now();
    },
    end: (s) => {
      if (!joint) return;
      const j = joint, b = j.b;
      joint = null;
      b.held = false; b.still = 0; b.dirty = true;
      b.el.classList.remove('is-held');
      lastTouch = performance.now();
      const tap = j.moved < 8 && performance.now() - j.t0 < 600 && s.event.type !== 'pointercancel';
      if (tap) pick(b);
      else {
        if (b.mag) b.mt = 0.1;
        if (Math.hypot(b.vx, b.vy) > 700) bx.sfx('whoosh', 0.5);
      }
    },
  });
  /* Tastatur: Enter/Leertaste lösen ein click ohne Zeiger aus (detail 0) */
  for (const b of bodies) {
    b.el.addEventListener('click', (e) => { if (e.detail === 0) pick(b, true); });
  }

  /* ---------- Start, Größe, Schleife ---------- */
  function start() {
    if (started || !W) return;
    started = true;
    const order = bodies.map((b) => b).sort(() => Math.random() - 0.5);
    let y = -40;
    const lanes = Math.max(3, Math.floor(W / (F * 10.5)));
    order.forEach((b, n) => {
      const lane = (n * 2 + Math.floor(n / lanes)) % lanes;
      b.x = clamp((lane + 0.5) * (W / lanes) + rand(-18, 18), b.W / 2 + 8, Math.max(b.W / 2 + 8, W - b.W / 2 - 8));
      y -= b.H * (W < 640 ? 0.85 : 0.55);
      b.y = y - b.H / 2;
      b.a = rand(-0.55, 0.55); b.w = rand(-2.2, 2.2); b.vx = rand(-60, 60); b.vy = rand(60, 260);
      b.inside = false; b.sleep = false; b.still = 0;
      place(b);
      b.dirty = true;
    });
    if (reduced) settle(8);
    nextHop = clock + 6;
    render(true);
    root.classList.add('is-started');
  }

  const visible = new IntersectionObserver(([e]) => {
    if (e.isIntersecting && e.intersectionRect.height > Math.min(260, e.boundingClientRect.height * 0.4)) {
      start();
      if (started) visible.disconnect();
    }
  }, { threshold: [0, 0.2, 0.3, 0.45, 0.6, 0.8] });

  function resize(s) {
    view = s;
    const oldW = W, oldH = H;
    W = s.w; H = s.h;
    shapeAll();
    slots();
    if (started) {
      for (const b of bodies) {
        b.x = clamp(oldW ? b.x * (W / oldW) : b.x, b.W / 2 + 6, Math.max(b.W / 2 + 6, W - b.W / 2 - 6));
        if (b.inside) b.y = clamp(b.y + (oldH ? H - oldH : 0), b.H / 2 + 6, H - FLOOR - b.H / 2);
        place(b);
      }
      cache.clear();
      wake();
      placeCard();
      if (reduced) { if (gravityOn) settle(); else scatter(); }
      render(true);
    } else {
      visible.disconnect();
      visible.observe(stage);
    }
  }
  view = bx.fit(canvas, resize);
  document.fonts?.load('800 18px Manrope').then(() => { if (W) resize(view); });

  bx.loop(stage, (dt) => {
    if (!started || !W) return;
    clock += dt;

    /* kleine Lebenszeichen, solange niemand anfasst */
    if (!reduced && gravityOn && !joint && !picked && clock > nextHop && performance.now() - lastTouch > 5000) {
      nextHop = clock + rand(2.4, 4.2);
      const free = bodies.filter((b) => !b.mag);
      if (free.length && !filter) {
        const b = free[Math.floor(Math.random() * free.length)];
        wake();
        b.vy = -rand(430, 640) * clamp(H / 640, 0.8, 1);
        b.vx += rand(-90, 90);
        b.w += rand(-3, 3);
      }
    }

    if (joint || bodies.some((b) => !b.sleep)) {
      acc = Math.min(acc + dt, DT * 9);
      while (acc >= DT) { step(DT); acc -= DT; }
    } else acc = 0;

    for (let n = particles.length - 1; n >= 0; n--) {
      const p = particles[n];
      p.t += dt;
      if (p.t >= p.life) { particles.splice(n, 1); redraw = true; continue; }
      p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    }
    render(false);
  });
}
