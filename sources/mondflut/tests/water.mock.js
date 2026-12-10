// Attrappe für den Wasser-Renderer: liefert dieselben Felder wie FluidSim (count, x, y, vx, vy, state).
import { CX, CY, MAX_PARTICLES, GRAVITY } from '../src/config.js';
import { Terrain, MAT, polar } from '../src/sim/terrain.js';

const TAU = Math.PI * 2;
export const SEA_R = 50.5;

const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const bump = (a, at, width) => Math.exp(-((angleDiff(a, at) / width) ** 2));

export function createMockTerrain() {
  const terrain = new Terrain();
  const radius = (a) =>
    45.5 + 2.6 * Math.sin(3 * a + 0.6) + 1.3 * Math.sin(7 * a + 2) + 13 * bump(a, -2.45, 0.17) + 11 * bump(a, 0.75, 0.14) +
    8.5 * bump(a, 2.55, 0.09) - 4 * bump(a, -1.45, 0.45);
  terrain.setPlanet(radius, (a, depth) => (radius(a) > 53 && depth < 4 ? MAT.ROCK : depth < 1.5 ? MAT.SAND : MAT.SOIL));
  return terrain;
}

export function createMockSim(terrain, options = {}) {
  const parts = {
    sea: true,
    ball: true,
    spray: true,
    drops: true,
    film: true,
    ice: true,
    ...options,
  };
  let seed = 12345;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
  const sim = {
    count: 0,
    x: new Float32Array(MAX_PARTICLES),
    y: new Float32Array(MAX_PARTICLES),
    vx: new Float32Array(MAX_PARTICLES),
    vy: new Float32Array(MAX_PARTICLES),
    state: new Uint8Array(MAX_PARTICLES),
  };
  const add = (x, y, state = 0) => {
    if (sim.count >= MAX_PARTICLES) return -1;
    const i = sim.count++;
    sim.x[i] = x;
    sim.y[i] = y;
    sim.state[i] = state;
    return i;
  };

  const surface = new Float32Array(1440);
  for (let i = 0; i < surface.length; i++) surface[i] = terrain.surfaceR((i / surface.length) * TAU - Math.PI);
  const floorAt = (a) => surface[((Math.round(((a + Math.PI) / TAU) * surface.length) % surface.length) + surface.length) % surface.length];

  // Eis: ein Damm im Meer und eine Scholle
  const iceShape = (x, y) => {
    const a = Math.atan2(y - CY, x - CX);
    const r = Math.hypot(x - CX, y - CY);
    const dam = Math.abs(angleDiff(a, -0.35)) * r < 2.6 + 0.7 * Math.sin(r * 1.3) && r < 56 + 1.2 * Math.sin(a * 90);
    const floe = ((angleDiff(a, 1.75) * r) / 7.5) ** 2 + ((r - 50.8) / 2.4) ** 2 < 1;
    return dam || floe;
  };

  // Meer
  const sea = [];
  for (let gy = CY - 66; gy <= CY + 66; gy += 0.5) {
    for (let gx = CX - 66; gx <= CX + 66; gx += 0.5) {
      const x = gx + (rand() - 0.5) * 0.22;
      const y = gy + (rand() - 0.5) * 0.22;
      const r = Math.hypot(x - CX, y - CY);
      const a = Math.atan2(y - CY, x - CX);
      if (terrain.dist(x, y) < 0.25) continue;
      if (parts.ice && iceShape(x, y)) {
        add(x, y, 1);
        continue;
      }
      if (!parts.sea || r > SEA_R) continue;
      const floor = Math.min(floorAt(a), r - 0.2);
      const i = add(x, y);
      if (i >= 0) sea.push({ i, a, r, floor });
    }
  }

  // Dünner Film, der einen Berghang hinabläuft (ein Partikel dick)
  const film = [];
  if (parts.film) {
    for (let a = -2.45; a < -2.05; ) {
      const r = terrain.surfaceR(a) + 0.5;
      const p = polar(a, r);
      const i = add(p.x, p.y);
      if (i >= 0) film.push({ i, a });
      const next = terrain.surfaceR(a + 0.002) + 0.5;
      const slope = Math.hypot(r * 0.002, next - r) / 0.002;
      a += 0.5 / slope;
    }
  }

  // Wasserkugel, die dem Mond folgt
  const ball = [];
  const ballState = { x: CX + 6, y: CY - 70, vx: 0, vy: 0 };
  if (parts.ball) {
    const R = 8.5;
    for (let gy = -R; gy <= R; gy += 0.5) {
      for (let gx = -R; gx <= R; gx += 0.5) {
        const d = Math.hypot(gx, gy);
        if (d > R) continue;
        const i = add(ballState.x + gx, ballState.y + gy);
        if (i >= 0) ball.push({ i, rho: d / R, theta: Math.atan2(gy, gx), jx: (rand() - 0.5) * 0.2, jy: (rand() - 0.5) * 0.2 });
      }
    }
    // Schweif aus der Kugel hinab zum Meer
    for (let k = 0; k < 420; k++) {
      const i = add(ballState.x, ballState.y);
      if (i >= 0) ball.push({ i, tail: k / 420, side: rand() - 0.5, jx: (rand() - 0.5) * 0.3, jy: (rand() - 0.5) * 0.3 });
    }
  }

  // Gischt: ballistische Partikel
  const spray = [];
  const launch = (s) => {
    const burst = s.group;
    const base = [-1.05, 0.28, 3.6][burst] + (rand() - 0.5) * 0.07;
    const r = Math.max(SEA_R, floorAt(base)) + rand();
    const up = 8 + rand() * rand() * 24;
    const side = (rand() - 0.5) * 20;
    const c = Math.cos(base);
    const n = Math.sin(base);
    s.x = CX + c * r;
    s.y = CY + n * r;
    s.vx = c * up - n * side;
    s.vy = n * up + c * side;
    s.age = 0;
  };
  const stepSpray = (s, dt) => {
    const dx = CX - s.x;
    const dy = CY - s.y;
    const r = Math.hypot(dx, dy) || 1;
    s.vx += (dx / r) * GRAVITY * dt;
    s.vy += (dy / r) * GRAVITY * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.age += dt;
    const falling = s.vx * dx + s.vy * dy > 0;
    if ((falling && r < SEA_R - 0.5) || terrain.dist(s.x, s.y) < 0.2 || s.age > 3) launch(s);
  };
  if (parts.spray) {
    for (let k = 0; k < 540; k++) {
      const i = add(CX, CY - 52);
      if (i < 0) break;
      const s = { i, group: k % 3 };
      launch(s);
      const warm = rand() * 1.6;
      for (let t = 0; t < warm; t += 1 / 60) stepSpray(s, 1 / 60);
      spray.push(s);
    }
  }

  // Einzelne Tropfen und kleine Grüppchen
  const drops = [];
  if (parts.drops) {
    for (let k = 0; k < 46; k++) {
      const a = -2.0 + (k / 46) * 1.1 + (rand() - 0.5) * 0.02;
      const r = 62 + (k % 5) * 2.2 + rand();
      const size = k % 7 === 0 ? 3 : k % 11 === 0 ? 9 : 1;
      for (let j = 0; j < size; j++) {
        const i = add(CX, CY);
        if (i >= 0) drops.push({ i, a, r, ox: j ? (rand() - 0.5) * 0.9 : 0, oy: j ? (rand() - 0.5) * 0.9 : 0, phase: rand() * TAU });
      }
    }
  }

  const prevX = new Float32Array(MAX_PARTICLES);
  const prevY = new Float32Array(MAX_PARTICLES);
  let time = 0;
  let initialised = false;

  const set = (i, x, y) => {
    sim.x[i] = x;
    sim.y[i] = y;
  };

  // moon: { x, y, action, power }
  sim.update = (dt, moon) => {
    time += dt;
    const t = time;
    const moonA = moon ? Math.atan2(moon.y - CY, moon.x - CX) : -1.6;
    const pull = moon ? moon.action * (moon.power ?? 1) : 0;
    for (const p of sea) {
      const wave = 0.75 * Math.sin(9 * p.a - 1.6 * t) + 0.4 * Math.sin(17 * p.a + 2.3 * t) + 0.18 * Math.sin(41 * p.a - 3.7 * t);
      const tide = pull * 8 * bump(p.a, moonA, 0.2);
      const depth = Math.max(0.5, SEA_R - p.floor);
      const f = Math.min(1, Math.max(0, (p.r - p.floor) / depth));
      const calm = Math.min(1, Math.max(0, (SEA_R - p.floor) / 3));
      const r = p.floor + f * Math.max(0.2, depth + (wave + tide) * calm);
      const a = p.a + 0.009 * Math.cos(9 * p.a - 1.6 * t) * f * calm;
      set(p.i, CX + Math.cos(a) * r, CY + Math.sin(a) * r);
    }
    for (const p of film) {
      const r = floorAt(p.a) + 0.5 + 0.12 * Math.sin(p.a * 120 - t * 6);
      set(p.i, CX + Math.cos(p.a) * r, CY + Math.sin(p.a) * r);
    }
    if (ball.length) {
      const tx = moon ? moon.x + 7 : CX + 6;
      const ty = moon ? moon.y + 3 : CY - 70;
      ballState.x += (tx - ballState.x) * Math.min(1, dt * 5);
      ballState.y += (ty - ballState.y) * Math.min(1, dt * 5);
      const { x: bx, y: by } = ballState;
      const out = Math.atan2(by - CY, bx - CX);
      const reach = Math.hypot(bx - CX, by - CY) - SEA_R;
      for (const p of ball) {
        if (p.tail !== undefined) {
          const s = p.tail;
          const width = (1 - s) * (1 - s) * 4.2 + 0.7 - s * 0.35;
          const along = 5 + s * reach;
          const bend = Math.sin(s * 5 - t * 2) * s * 3 + p.side * width * (s > 0.7 ? 1.9 : 1);
          const r = Math.hypot(bx - CX, by - CY) - along;
          const a = out + bend / Math.max(r, 10);
          set(p.i, CX + Math.cos(a) * r + p.jx, CY + Math.sin(a) * r + p.jy);
          continue;
        }
        const theta = p.theta + t * (1.1 - p.rho * 0.4);
        const R = 8.5 * (1 + 0.07 * Math.sin(3 * theta - 4 * t) + 0.045 * Math.sin(5 * theta + 3 * t));
        set(p.i, bx + Math.cos(theta) * p.rho * R + p.jx, by + Math.sin(theta) * p.rho * R + p.jy);
      }
    }
    for (const p of drops) {
      const r = p.r + Math.sin(t * 1.3 + p.phase) * 1.2;
      const a = p.a + Math.sin(t * 0.5 + p.phase) * 0.012;
      set(p.i, CX + Math.cos(a) * r + p.ox, CY + Math.sin(a) * r + p.oy);
    }
    for (const s of spray) {
      if (dt > 0) stepSpray(s, dt);
      set(s.i, s.x, s.y);
    }
    if (dt > 0) {
      for (let i = 0; i < sim.count; i++) {
        sim.vx[i] = initialised ? (sim.x[i] - prevX[i]) / dt : 0;
        sim.vy[i] = initialised ? (sim.y[i] - prevY[i]) / dt : 0;
        prevX[i] = sim.x[i];
        prevY[i] = sim.y[i];
      }
      // Gischt trägt ihre echte Geschwindigkeit (auch beim Neustart eines Tropfens).
      for (const s of spray) {
        sim.vx[s.i] = s.vx;
        sim.vy[s.i] = s.vy;
      }
      initialised = true;
    }
  };
  sim.update(0, null);
  return sim;
}
