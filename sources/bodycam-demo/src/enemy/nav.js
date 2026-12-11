// Navigationsraster (0,25 m) aus den world-Abfragen: Flutfüllung ab den Spawnpunkten (damit nur Erreichbares
// entsteht, auch über Stufen), A* mit Wandabstand-Kosten und Seilzug-Glättung.
import * as THREE from 'three';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const OPP = [1, 0, 3, 2, 7, 6, 5, 4];
const WALL_COST = [1.1, 0.4, 0.1, 0, 0];
const STEP_MAX = 0.3;
const V = () => new THREE.Vector3();

export class NavGrid {
  constructor(world, { cell = 0.25, radius = 0.3 } = {}) {
    this.world = world;
    this.cell = cell;
    this.radius = radius;
    this.count = 0;
    this.cells = new Map(); // Zellschlüssel -> Knotenindex oder Liste (mehrere Stockwerke)
    this._p = V(); this._q = V(); this._o = V(); this._d = V();
  }

  key(ix, iz) { return (ix + 2048) * 4096 + (iz + 2048); }
  doorNear(x, z, r = 1.15) {
    const doors = this.world.doors || [];
    for (let i = 0; i < doors.length; i++) {
      const c = doors[i].center;
      if (Math.abs(c.x - x) < r && Math.abs(c.z - z) < r) return i;
    }
    return -1;
  }

  capsuleClear(x, y, z) {
    const p = this._p.set(x, y + 0.28, z), q = this._q.copy(p);
    this.world.collideCapsule(q, this.radius, 1.45);
    return Math.hypot(q.x - p.x, q.z - p.z) < 0.015;
  }

  // Strahlenprobe, die Türen ignoriert (für Zellen in Türöffnungen).
  rayClear(x, y, z) {
    const o = this._o, d = this._d;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      for (const h of [0.45, 1.05, 1.55]) {
        d.set(Math.sin(a), 0, Math.cos(a));
        o.set(x, y + h, z);
        let rest = this.radius;
        for (let n = 0; n < 4 && rest > 0; n++) {
          const hit = this.world.raycast(o, d, rest);
          if (!hit) break;
          // Türblätter zählen nicht: die Welt meldet sie als doorId (Vertrag) oder door (Engine).
          if (hit.doorId == null && hit.door == null) return false;
          o.copy(hit.point).addScaledVector(d, 0.06);
          rest -= hit.distance + 0.06;
        }
      }
    }
    return true;
  }

  testCell(x, z, fromY) {
    const y = this.world.groundHeight(x, z, fromY + 0.55);
    if (y == null || Math.abs(y - fromY) > STEP_MAX) return null;
    const door = this.doorNear(x, z);
    const ok = door >= 0 ? this.rayClear(x, y, z) : this.capsuleClear(x, y, z);
    return ok ? y : null;
  }

  lookup(ix, iz, y, tol = 0.6) {
    const e = this.cells.get(this.key(ix, iz));
    if (e === undefined) return -1;
    if (typeof e === 'number') return Math.abs(this.y[e] - y) <= tol ? e : -1;
    for (const i of e) if (Math.abs(this.y[i] - y) <= tol) return i;
    return -1;
  }

  build(seeds, bounds) {
    const c = this.cell;
    const ix = [], iz = [], y = [], nb = [];
    this.ix = ix; this.iz = iz; this.y = y;
    const rejected = new Set();
    const add = (cx, cz, h) => {
      const i = y.length;
      ix.push(cx); iz.push(cz); y.push(h);
      for (let d = 0; d < 8; d++) nb.push(-1);
      const k = this.key(cx, cz), e = this.cells.get(k);
      if (e === undefined) this.cells.set(k, i);
      else if (typeof e === 'number') this.cells.set(k, [e, i]);
      else e.push(i);
      return i;
    };
    const queue = [];
    for (const s of seeds) {
      const sx = Math.round(s.x / c), sz = Math.round(s.z / c);
      // Startpunkt kann knapp an einer Wand liegen: kleine Umgebung probieren.
      let done = false;
      for (let r = 0; r <= 3 && !done; r++) {
        for (let dx = -r; dx <= r && !done; dx++) for (let dz = -r; dz <= r && !done; dz++) {
          if (this.lookup(sx + dx, sz + dz, s.y) >= 0) { done = true; break; }
          const h = this.testCell((sx + dx) * c, (sz + dz) * c, s.y);
          if (h != null) { queue.push(add(sx + dx, sz + dz, h)); done = true; }
        }
      }
    }
    const min = bounds?.min, max = bounds?.max;
    for (let head = 0; head < queue.length && y.length < 120000; head++) {
      const i = queue[head];
      for (let d = 0; d < 8; d++) {
        const nx = ix[i] + DIRS[d][0], nz = iz[i] + DIRS[d][1];
        let j = this.lookup(nx, nz, y[i], STEP_MAX);
        if (j < 0) {
          if (min && (nx * c < min[0] || nx * c > max[0] || nz * c < min[2] || nz * c > max[2])) continue;
          const rk = `${nx},${nz},${Math.round(y[i] * 4)}`;
          if (rejected.has(rk)) continue;
          const h = this.testCell(nx * c, nz * c, y[i]);
          if (h == null) { rejected.add(rk); continue; }
          j = this.lookup(nx, nz, h, 0.35);
          if (j < 0) { j = add(nx, nz, h); queue.push(j); }
        }
        if (Math.abs(y[j] - y[i]) <= STEP_MAX) { nb[i * 8 + d] = j; nb[j * 8 + OPP[d]] = i; }
      }
    }
    const n = y.length;
    this.count = n;
    this.nb = Int32Array.from(nb);
    // Diagonalen nur, wenn beide Orthogonalen frei sind (keine Eckenschnitte).
    for (let i = 0; i < n; i++) {
      for (let d = 4; d < 8; d++) {
        if (this.nb[i * 8 + d] < 0) continue;
        const [dx, dz] = DIRS[d];
        if (this.nb[i * 8 + (dx > 0 ? 0 : 1)] < 0 || this.nb[i * 8 + (dz > 0 ? 2 : 3)] < 0) this.nb[i * 8 + d] = -1;
      }
    }
    this.dropIslands(30);
    // Wandabstand in Zellen
    this.clear = new Uint8Array(n).fill(4);
    let front = [];
    for (let i = 0; i < n; i++) {
      for (let d = 0; d < 8; d++) if (this.nb[i * 8 + d] < 0) { this.clear[i] = 0; front.push(i); break; }
    }
    for (let dist = 1; dist < 4; dist++) {
      const next = [];
      for (const i of front) for (let d = 0; d < 8; d++) {
        const j = this.nb[i * 8 + d];
        if (j >= 0 && this.clear[j] > dist) { this.clear[j] = dist; next.push(j); }
      }
      front = next;
    }
    this.door = new Int16Array(n).fill(-1);
    for (let i = 0; i < n; i++) this.door[i] = this.doorNear(ix[i] * c, iz[i] * c, 0.7);
    this.penalty = new Float32Array(n);
    this.penalized = new Set();
    this.doorPen = new Float32Array(n); // Zellen, die ein offenes Türblatt verstellt
    this.g = new Float32Array(n);
    this.f = new Float32Array(n);
    this.came = new Int32Array(n);
    this.stamp = new Uint32Array(n);
    this.closed = new Uint32Array(n);
    this.gen = 0;
    this.heap = new Int32Array(n * 8 + 16);
    this.heapKey = new Float32Array(n * 8 + 16);
    return this;
  }

  // Winzige abgeschnittene Inseln (z. B. in Türzargen) aus der Suche nehmen: als Wegziel wären sie
  // unerreichbar und A* durchsuchte jedes Mal das ganze Raster.
  dropIslands(minSize) {
    const seen = new Uint8Array(this.count), nb = this.nb;
    for (let i = 0; i < this.count; i++) {
      if (seen[i]) continue;
      const part = [i];
      seen[i] = 1;
      for (let h = 0; h < part.length; h++) {
        for (let d = 0; d < 8; d++) {
          const j = nb[part[h] * 8 + d];
          if (j >= 0 && !seen[j]) { seen[j] = 1; part.push(j); }
        }
      }
      if (part.length >= minSize) continue;
      for (const k of part) {
        const key = this.key(this.ix[k], this.iz[k]), e = this.cells.get(key);
        if (e === k) this.cells.delete(key);
        else if (Array.isArray(e)) {
          const rest = e.filter(v => v !== k);
          this.cells.set(key, rest.length === 1 ? rest[0] : rest);
        }
      }
    }
  }

  pos(i, out = V()) { return out.set(this.ix[i] * this.cell, this.y[i], this.iz[i] * this.cell); }

  // Drinnen oder draußen je Knoten, damit Gegner im Haus bleiben können.
  markZones(isIndoor) {
    this.indoor = new Uint8Array(this.count);
    const p = V();
    for (let i = 0; i < this.count; i++) this.indoor[i] = isIndoor(this.pos(i, p)) ? 1 : 0;
  }

  // Nächster Knoten zu einer Weltposition.
  nearest(p, maxR = 8) {
    const cx = Math.round(p.x / this.cell), cz = Math.round(p.z / this.cell);
    const direct = this.lookup(cx, cz, p.y, 0.7);
    if (direct >= 0) return direct;
    let best = -1, bd = Infinity;
    for (let r = 1; r <= maxR; r++) {
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const i = this.lookup(cx + dx, cz + dz, p.y, 0.9);
        if (i < 0) continue;
        const d = (this.ix[i] * this.cell - p.x) ** 2 + (this.iz[i] * this.cell - p.z) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  addPenalty(pos, r, amount) {
    const c = this.cell, cx = Math.round(pos.x / c), cz = Math.round(pos.z / c), k = Math.ceil(r / c);
    for (let dx = -k; dx <= k; dx++) for (let dz = -k; dz <= k; dz++) {
      if (dx * dx + dz * dz > k * k) continue;
      const i = this.lookup(cx + dx, cz + dz, pos.y, 0.9);
      if (i >= 0) { this.penalty[i] = Math.min(12, this.penalty[i] + amount); this.penalized.add(i); }
    }
  }

  decay(dt) {
    for (const i of this.penalized) {
      this.penalty[i] -= dt * 0.4;
      if (this.penalty[i] <= 0) { this.penalty[i] = 0; this.penalized.delete(i); }
    }
  }

  // Nach Türbewegungen: Zellen, die ein (halb) offenes Türblatt verstellt, teuer machen.
  refreshDoors(pos) {
    const c = this.cell, cx = Math.round(pos.x / c), cz = Math.round(pos.z / c), k = Math.ceil(1.4 / c);
    for (let dx = -k; dx <= k; dx++) for (let dz = -k; dz <= k; dz++) {
      const i = this.lookup(cx + dx, cz + dz, 0, 3);
      if (i < 0) continue;
      const d = this.doorNear((cx + dx) * c, (cz + dz) * c, 1.4);
      const door = this.world.doors[d];
      // Geschlossene Türen zählen nicht: die öffnet man.
      const ajar = door && (door.angle != null ? Math.abs(door.angle) > 0.25 : door.isOpen());
      this.doorPen[i] = ajar && !this.capsuleClear((cx + dx) * c, this.y[i], (cz + dz) * c) ? 9 : 0;
    }
  }

  // Freie gerade Laufstrecke zwischen zwei Knoten?
  lineWalk(a, b, need = Math.min(this.clear[a], this.clear[b], 1), indoorOnly = false) {
    const c = this.cell;
    const ax = this.ix[a], az = this.iz[a], dx = this.ix[b] - ax, dz = this.iz[b] - az;
    const len = Math.hypot(dx, dz);
    const steps = Math.ceil(len / 0.4);
    let prev = a;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const cx = Math.round(ax + dx * t), cz = Math.round(az + dz * t);
      if (cx === this.ix[prev] && cz === this.iz[prev]) continue;
      const ddx = cx - this.ix[prev], ddz = cz - this.iz[prev];
      let found = -1;
      for (let d = 0; d < 8; d++) {
        if (DIRS[d][0] === ddx && DIRS[d][1] === ddz) { found = this.nb[prev * 8 + d]; break; }
      }
      if (found < 0) return false;
      prev = found;
      if (indoorOnly && !this.indoor[prev]) return false;
      const edge = Math.min(t * len, (1 - t) * len) * c;
      if (edge > 0.3 && (this.clear[prev] < need || this.penalty[prev] + this.doorPen[prev] > 3)) return false;
    }
    return this.ix[prev] === this.ix[b] && this.iz[prev] === this.iz[b];
  }

  // A*. extra(x, z, y) liefert Zusatzkosten je Meter (z. B. fürs Flankieren). Mit indoorOnly führt kein Weg aus dem
  // Haus; liegt das Ziel draußen, endet er an der Schwelle bzw. am nächsten Punkt drinnen.
  findPath(start, goal, { extra = null, maxExpand = 20000, indoorOnly = false } = {}) {
    const s = this.nearest(start), t = this.nearest(goal);
    if (s < 0 || t < 0) return null;
    const { nb, g, f, came, stamp, closed, heap, ix, iz, y, clear, penalty, doorPen, cell } = this;
    const gen = ++this.gen;
    const hx = ix[t], hz = iz[t];
    const h = i => {
      const dx = Math.abs(ix[i] - hx), dz = Math.abs(iz[i] - hz);
      return (Math.max(dx, dz) + 0.4142 * Math.min(dx, dz)) * cell;
    };
    const keys = this.heapKey;
    let size = 0;
    const push = i => {
      const key = f[i];
      let k = size++;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (keys[p] <= key) break;
        heap[k] = heap[p]; keys[k] = keys[p];
        k = p;
      }
      heap[k] = i; keys[k] = key;
    };
    const pop = () => {
      const top = heap[0], last = heap[--size], key = keys[size];
      let k = 0;
      while (2 * k + 1 < size) {
        let c = 2 * k + 1;
        if (c + 1 < size && keys[c + 1] < keys[c]) c++;
        if (key <= keys[c]) break;
        heap[k] = heap[c]; keys[k] = keys[c];
        k = c;
      }
      heap[k] = last; keys[k] = key;
      return top;
    };
    g[s] = 0; f[s] = h(s); came[s] = -1; stamp[s] = gen;
    push(s);
    let expanded = 0, bestI = s, bestH = h(s);
    while (size > 0 && expanded < maxExpand) {
      const i = pop();
      if (closed[i] === gen) continue;
      closed[i] = gen;
      expanded++;
      if (i === t) { bestI = t; break; }
      const hi = f[i] - g[i];
      if (hi < bestH) { bestH = hi; bestI = i; }
      for (let d = 0; d < 8; d++) {
        const j = nb[i * 8 + d];
        if (j < 0 || closed[j] === gen) continue;
        if (indoorOnly && this.indoor[i] && !this.indoor[j]) continue;
        const len = d < 4 ? cell : cell * 1.4142;
        let cost = len * (1 + WALL_COST[clear[j]] + penalty[j] + doorPen[j]);
        if (extra) cost += len * extra(ix[j] * cell, iz[j] * cell, y[j]);
        const ng = g[i] + cost;
        if (stamp[j] !== gen || ng < g[j]) {
          stamp[j] = gen;
          g[j] = ng;
          f[j] = ng + h(j);
          came[j] = i;
          if (size < heap.length) push(j);
        }
      }
    }
    if (bestI !== t && bestH > 1.2 && !(indoorOnly && !this.indoor[t])) return null;
    const nodes = [];
    for (let i = bestI; i >= 0; i = came[i]) nodes.push(i);
    nodes.reverse();
    return this.smooth(nodes, indoorOnly);
  }

  smooth(nodes, indoorOnly = false) {
    const points = [this.pos(nodes[0])];
    let i = 0;
    while (i < nodes.length - 1) {
      let best = i + 1;
      for (let j = i + 2; j < nodes.length && j - i < 48; j++) {
        if (this.lineWalk(nodes[i], nodes[j], undefined, indoorOnly)) best = j;
        else if (j - best > 6) break;
      }
      points.push(this.pos(nodes[best]));
      i = best;
    }
    return points;
  }

  // Zufälliger erreichbarer Knoten im Ring um p.
  randomNear(p, rMin, rMax, rng, out = V(), indoorOnly = false) {
    for (let k = 0; k < 24; k++) {
      const a = rng() * Math.PI * 2, r = rMin + (rMax - rMin) * Math.sqrt(rng());
      const i = this.lookup(Math.round((p.x + Math.sin(a) * r) / this.cell), Math.round((p.z + Math.cos(a) * r) / this.cell), p.y, 0.9);
      if (i >= 0 && this.clear[i] >= 1 && (!indoorOnly || this.indoor[i])) return this.pos(i, out);
    }
    return null;
  }
}
