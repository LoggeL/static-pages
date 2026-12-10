// Attrappe der Fluid-API aus CONTRACT.md (ohne Druck): für gezielte Tests der Wesen.
// Wasser ruht, bis es eine Geschwindigkeit bekommt; Körper schwimmen vereinfacht.
import { CX, CY, SKY_R, GRAVITY, MAX_PARTICLES, PARTICLE_SPACING } from '../src/config.js';

export class FakeSim {
  constructor(terrain) {
    this.terrain = terrain;
    this.count = 0;
    this.x = new Float32Array(MAX_PARTICLES);
    this.y = new Float32Array(MAX_PARTICLES);
    this.vx = new Float32Array(MAX_PARTICLES);
    this.vy = new Float32Array(MAX_PARTICLES);
    this.state = new Uint8Array(MAX_PARTICLES);
    this.stats = { energy: 0, fast: 0, splashes: [] };
    this.coupleCalls = 0;
  }

  _push(x, y, vx, vy) {
    if (this.count >= MAX_PARTICLES) return false;
    const i = this.count++;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.state[i] = 0;
    return true;
  }

  _delete(i) {
    const l = --this.count;
    this.x[i] = this.x[l];
    this.y[i] = this.y[l];
    this.vx[i] = this.vx[l];
    this.vy[i] = this.vy[l];
    this.state[i] = this.state[l];
  }

  _inCircle(x, y, r, state) {
    const out = [];
    for (let i = 0; i < this.count; i++) {
      if (this.state[i] === state && (this.x[i] - x) ** 2 + (this.y[i] - y) ** 2 <= r * r) out.push(i);
    }
    return out;
  }

  fill(predicate, spacing = PARTICLE_SPACING) {
    let n = 0;
    for (let y = CY - SKY_R + spacing / 2; y < CY + SKY_R; y += spacing) {
      for (let x = CX - SKY_R + spacing / 2; x < CX + SKY_R; x += spacing) {
        if (this.terrain.dist(x, y) > 0.2 && predicate(x, y) && this._push(x, y, 0, 0)) n++;
      }
    }
    return n;
  }

  addWater(x, y, vx, vy, n, spread = 1.5) {
    let added = 0;
    for (let i = 0; i < n; i++) {
      const a = i * 2.399963;
      const r = spread * Math.sqrt((i + 0.5) / n);
      if (this._push(x + Math.cos(a) * r, y + Math.sin(a) * r, vx, vy)) added++;
    }
    return added;
  }

  removeInCircle(x, y, r, max = Infinity) {
    const hits = this._inCircle(x, y, r, 0).slice(0, max);
    for (let k = hits.length - 1; k >= 0; k--) this._delete(hits[k]);
    return hits.length;
  }

  countInCircle(x, y, r) {
    return this._inCircle(x, y, r, 0).length;
  }

  sample(x, y) {
    const hits = this._inCircle(x, y, 1.5, 0);
    let vx = 0;
    let vy = 0;
    for (const i of hits) {
      vx += this.vx[i];
      vy += this.vy[i];
    }
    return { density: hits.length / (4 * Math.PI * 2.25), vx: vx / (hits.length || 1), vy: vy / (hits.length || 1) };
  }

  totalWater() {
    return this.count;
  }

  setMoon(moon) {
    this.moon = moon;
  }

  freeze(x, y, r) {
    const hits = this._inCircle(x, y, r, 0);
    for (const i of hits) this.state[i] = 1;
    return hits.length;
  }

  melt(x, y, r) {
    const hits = this._inCircle(x, y, r, 1);
    for (const i of hits) this.state[i] = 0;
    return hits.length;
  }

  coupleBodies(bodies, dt) {
    this.coupleCalls++;
    for (const b of bodies) {
      const near = this._inCircle(b.x, b.y, b.r + 1.5, 0);
      let hit = 0;
      let fx = 0;
      let fy = 0;
      for (const i of near) {
        hit = Math.max(hit, Math.hypot(this.vx[i] - b.vx, this.vy[i] - b.vy));
        fx += this.vx[i];
        fy += this.vy[i];
      }
      b.hit = hit > 7 ? hit : 0;
      b.flowX = fx / (near.length || 1);
      b.flowY = fy / (near.length || 1);
      b.wet = Math.min(1, this.countInCircle(b.x, b.y, b.r) / (Math.PI * b.r * b.r * 3.2));
      if (b.fixed) continue;
      const d = Math.hypot(b.x - CX, b.y - CY) || 1;
      const ux = (b.x - CX) / d;
      const uy = (b.y - CY) / d;
      const g = GRAVITY * (b.wet / b.density - 1) * dt;
      b.vx += ux * g;
      b.vy += uy * g;
      if (b.wet > 0) {
        const k = Math.exp(-4 * dt * b.wet);
        b.vx = b.flowX + (b.vx - b.flowX) * k;
        b.vy = b.flowY + (b.vy - b.flowY) * k;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.grounded = false;
      const sd = this.terrain.dist(b.x, b.y);
      if (sd < b.r) {
        const n = this.terrain.normal(b.x, b.y);
        b.x += n.x * (b.r - sd);
        b.y += n.y * (b.r - sd);
        const vn = b.vx * n.x + b.vy * n.y;
        if (vn < 0) {
          b.vx -= vn * n.x;
          b.vy -= vn * n.y;
        }
        b.grounded = true;
      }
    }
  }

  step(dt) {
    for (let i = 0; i < this.count; i++) {
      if (this.state[i] || (this.vx[i] === 0 && this.vy[i] === 0)) continue;
      const d = Math.hypot(this.x[i] - CX, this.y[i] - CY) || 1;
      this.vx[i] -= ((this.x[i] - CX) / d) * GRAVITY * dt;
      this.vy[i] -= ((this.y[i] - CY) / d) * GRAVITY * dt;
      const nx = this.x[i] + this.vx[i] * dt;
      const ny = this.y[i] + this.vy[i] * dt;
      if (this.terrain.dist(nx, ny) < 0.2) {
        this.vx[i] = 0;
        this.vy[i] = 0;
      } else {
        this.x[i] = nx;
        this.y[i] = ny;
      }
    }
  }
}

// Zeichenkontext, der nichts malt, aber bei NaN oder negativen Radien Alarm schlägt.
export function mockCtx() {
  const gradient = { addColorStop() {} };
  const state = { globalAlpha: 1, globalCompositeOperation: 'source-over', calls: 0, depth: 0 };
  return new Proxy(state, {
    get(target, key) {
      if (key in target) return target[key];
      return (...args) => {
        target.calls++;
        for (const a of args) {
          if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`Ungültige Zahl in ctx.${String(key)}`);
        }
        if ((key === 'arc' && args[2] < 0) || (key === 'ellipse' && (args[2] < 0 || args[3] < 0))) throw new Error(`Negativer Radius in ctx.${String(key)}`);
        if (key === 'createRadialGradient' && (args[2] < 0 || args[5] < 0)) throw new Error('Negativer Verlaufsradius');
        if (key === 'save') target.depth++;
        if (key === 'restore') target.depth--;
        return String(key).startsWith('create') ? gradient : undefined;
      };
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
}
