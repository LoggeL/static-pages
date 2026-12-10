// Kisten- und Raumwelt für Tests; erfüllt die world-Schnittstelle aus dem Vertrag (Abschnitt 8).
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function box(min, max, surface = 'plaster', tag = null) {
  return { min: V(...min), max: V(...max), surface, tag };
}

export function createEvents() {
  const map = new Map();
  return {
    log: [],
    record: false,
    on(name, fn) {
      if (!map.has(name)) map.set(name, new Set());
      map.get(name).add(fn);
      return () => map.get(name).delete(fn);
    },
    emit(name, payload) {
      if (this.record) this.log.push([name, payload]);
      for (const fn of map.get(name) || []) fn(payload);
    },
  };
}

class Door {
  // Scharnier am Boden, Blatt entlang lokal +X, base = Gierwinkel im geschlossenen Zustand.
  constructor(id, hinge, width, base, events) {
    this.id = id;
    this.hinge = V(...hinge);
    this.width = width;
    this.base = base;
    this.angle = 0;
    this.target = 0;
    this.speed = 2.4;
    this.height = 2.1;
    this.thickness = 0.05;
    this.events = events;
    this.center = V(this.hinge.x + Math.cos(base) * width / 2, this.hinge.y + 1.05, this.hinge.z - Math.sin(base) * width / 2);
  }
  get yaw() { return this.base + this.angle; }
  isOpen() { return Math.abs(this.angle) > 1.2; }
  open(from, speed = 1) {
    if (Math.abs(this.target) > 0.1) return;
    // Vom Öffnenden weg schwingen
    const nx = Math.sin(this.base), nz = Math.cos(this.base);
    const side = (from.x - this.center.x) * nx + (from.z - this.center.z) * nz;
    this.target = (side > 0 ? 1 : -1) * 1.65;
    this.speed = 2.6 * speed;
    this.events?.emit('door:moved', { pos: this.center.clone(), loudness: speed > 1.5 ? 1 : 0.5 });
  }
  close() { this.target = 0; this.angle = 0; }
  update(dt) {
    const d = this.target - this.angle;
    this.angle += Math.sign(d) * Math.min(Math.abs(d), this.speed * dt);
  }
  toLocal(p, out) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const x = p.x - this.hinge.x, z = p.z - this.hinge.z;
    return out.set(x * c - z * s, p.y - this.hinge.y, x * s + z * c);
  }
  dirToWorld(v, out) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return out.set(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
  }
}

function raySlab(o, d, min, max, maxDist) {
  let t0 = 0, t1 = maxDist, axis = -1, sign = 0;
  for (let a = 0; a < 3; a++) {
    const k = a === 0 ? 'x' : a === 1 ? 'y' : 'z';
    if (Math.abs(d[k]) < 1e-9) {
      if (o[k] < min[k] || o[k] > max[k]) return null;
      continue;
    }
    let n = (min[k] - o[k]) / d[k], f = (max[k] - o[k]) / d[k];
    let s = -1;
    if (n > f) { const tmp = n; n = f; f = tmp; s = 1; }
    if (n > t0) { t0 = n; axis = a; sign = s; }
    if (f < t1) t1 = f;
    if (t0 > t1) return null;
  }
  if (axis < 0) return null; // Start im Inneren: wie Rückseiten ignorieren
  return { t: t0, axis, sign };
}

export function createTestWorld(events) {
  const boxes = [];
  const add = (...args) => boxes.push(box(...args));
  const H = 2.8, T = 0.1;
  // Boden
  add([-20, -0.3, -18], [20, 0, 18], 'dirt', 'ground');
  add([-8, -0.2, -6], [8, 0.002, 6], 'wood', 'floor');
  // Wand entlang x (konstantes z) mit Öffnungen: [von, bis, unten, oben]
  const wallX = (z, x0, x1, holes = []) => {
    let x = x0;
    for (const [a, b, lo = 0, hi = 2.15] of holes.sort((p, q) => p[0] - q[0])) {
      add([x, 0, z - T], [a, H, z + T], 'plaster', 'wall');
      if (lo > 0) add([a, 0, z - T], [b, lo, z + T], 'plaster', 'wall');
      add([a, hi, z - T], [b, H, z + T], 'plaster', 'wall');
      x = b;
    }
    add([x, 0, z - T], [x1, H, z + T], 'plaster', 'wall');
  };
  const wallZ = (x, z0, z1, holes = []) => {
    let z = z0;
    for (const [a, b, lo = 0, hi = 2.15] of holes.sort((p, q) => p[0] - q[0])) {
      add([x - T, 0, z], [x + T, H, a], 'plaster', 'wall');
      if (lo > 0) add([x - T, 0, a], [x + T, lo, b], 'plaster', 'wall');
      add([x - T, hi, a], [x + T, H, b], 'plaster', 'wall');
      z = b;
    }
    add([x - T, 0, z], [x + T, H, z1], 'plaster', 'wall');
  };
  wallX(6, -8, 8, [[-1.0, 0.1], [2.5, 4.1, 0.95, 2.05], [-6.2, -4.6, 0.95, 2.05]]);
  wallX(-6, -8, 8, [[3.9, 5.0], [-5.4, -3.8, 0.95, 2.05]]);
  wallZ(-8, -6, 6, [[-3, -1.4, 0.95, 2.05], [1.6, 3.2, 0.95, 2.05]]);
  wallZ(8, -6, 6, [[-3.4, -1.8, 0.95, 2.05], [2.2, 3.8, 0.95, 2.05]]);
  wallZ(-2, -6, 6, [[1.0, 2.1], [-4.2, -3.0]]);
  wallX(0, -2, 8, [[0.6, 1.9], [5.2, 6.3]]);
  // Möbel
  const crate = (x, z, w = 0.85, h = 0.9, d = 0.85) => add([x - w / 2, 0, z - d / 2], [x + w / 2, h, z + d / 2], 'wood', 'crate');
  crate(2.4, 3.2, 1.1, 0.95, 0.7);
  crate(6.4, 1.6, 0.8, 1.0, 0.8);
  crate(3.6, -2.6, 1.3, 0.9, 0.7);
  crate(0.3, -4.2, 0.8, 0.95, 0.8);
  crate(-5.2, 2.2, 1.6, 0.85, 0.8);
  crate(-4.6, -3.0, 0.8, 1.05, 0.8);
  add([7.2, 0, -4.8], [7.85, 2.0, -3.4], 'wood', 'wardrobe');
  add([-7.85, 0, -0.9], [-7.2, 1.95, 0.6], 'wood', 'wardrobe');
  add([4.1, 0, 4.3], [5.9, 0.75, 5.1], 'fabric', 'sofa');
  add([2.0, 0.7, -1.7], [3.2, 0.78, -0.9], 'wood', 'table');
  for (const [x, z] of [[2.05, -1.65], [3.15, -1.65], [2.05, -0.95], [3.15, -0.95]]) add([x - 0.04, 0, z - 0.04], [x + 0.04, 0.7, z + 0.04], 'wood', 'leg');
  // draußen
  crate(-3.5, 9.2, 1.2, 1.0, 1.0);
  crate(3.6, 10.4, 1.0, 1.1, 1.0);
  add([-1.2, 0, 12.4], [2.2, 0.95, 12.75], 'concrete', 'wall');
  crate(11, 1, 1.2, 1.2, 1.2);
  crate(-11, -2, 1.2, 0.9, 1.2);
  crate(1, -10, 1.6, 1.0, 1.0);
  // Zaun
  add([-20, 0, -18], [-19.7, 2.4, 18], 'wood', 'wall');
  add([19.7, 0, -18], [20, 2.4, 18], 'wood', 'wall');
  add([-20, 0, -18], [20, 2.4, -17.7], 'wood', 'wall');
  add([-20, 0, 17.7], [20, 2.4, 18], 'wood', 'wall');
  // Stufe (0,2 m) im hinteren linken Raum
  add([-8, 0, -6], [-5.8, 0.2, -4.4], 'wood', 'step');

  const doors = [
    new Door(0, [-1.0, 0, 6], 1.1, 0, events),
    new Door(1, [3.9, 0, -6], 1.1, 0, events),
    new Door(2, [-2, 0, 2.1], 1.1, Math.PI / 2, events),
    new Door(3, [5.2, 0, 0], 1.1, 0, events),
  ];

  const cover = [
    [2.4, 2.45, 0, -1], [2.4, 3.95, 0, 1], [1.5, 3.2, -1, 0], [3.3, 3.2, 1, 0], [6.4, 0.85, 0, -1], [6.4, 2.35, 0, 1], [5.65, 1.6, -1, 0],
    [3.6, -3.3, 0, -1], [3.6, -1.9, 0, 1], [2.6, -2.6, -1, 0], [0.3, -3.45, 0, 1], [1.05, -4.2, 1, 0], [-5.2, 1.45, 0, -1], [-5.2, 2.95, 0, 1],
    [-4.6, -2.25, 0, 1], [-3.85, -3.0, 1, 0], [-3.5, 8.35, 0, -1], [-3.5, 10.05, 0, 1], [3.6, 9.55, 0, -1], [3.6, 11.25, 0, 1], [0.5, 13.1, 0, 1],
    [0.5, 12.05, 0, -1], [11, 0.05, 0, -1], [11, 1.95, 0, 1], [-11, -1.05, 0, 1], [1, -10.85, 0, -1],
    // Ecken an Türöffnungen (stehend)
    [-1.45, 6.55, 0, 1, false], [0.55, 5.45, 0, -1, false], [-2.45, 0.55, -1, 0, false], [2.35, 0.45, 0, 1, false], [4.75, -0.45, 0, -1, false],
  ].map(([x, z, nx, nz, low = true]) => ({ pos: [x, 0, z], normal: [nx, 0, nz], low }));

  const level = {
    spawnPlayer: { pos: [-0.5, 0, 14.5], yaw: 0 },
    spawnEnemies: [
      [3, 1.5, 0, 'living'], [6.8, 4.2, 1.2, 'living'], [0.2, -2.4, 0.2, 'kitchen'], [5.5, -4.5, -1, 'kitchen'],
      [-5, 4.2, 0.4, 'west'], [-6, -2, -1.4, 'west'], [-3.6, -4.8, 2.6, 'west'], [1.0, 4.6, 3.0, 'living'],
      [9.5, 6, 1.5, 'yard'], [-9, 4, -1.2, 'yard'], [6, -9, 0, 'yard'], [-7, 10, 3.1, 'yard'], [8, 11, 2.8, 'yard'], [-12, -9, 0.5, 'yard'],
    ].map(([x, z, yaw, room]) => ({ pos: [x, 0, z], yaw, room })),
    cover,
    patrols: [
      [[-6, 0, 8], [-6, 0, 12], [6.5, 0, 12.5], [6.5, 0, 7.5]],
      [[6.5, 0, -4], [1.2, 0, -4.8], [1.2, 0, 2.5], [4.5, 0, 2.5]],
      [[-5, 0, 4], [-5, 0, -4], [-3, 0, -0.5]],
      [[10, 0, -8], [10, 0, 8]],
    ],
    rooms: [
      { name: 'living', min: [-2, 0, 0], max: [8, 2.8, 6], indoor: true, reverb: 'room' },
      { name: 'kitchen', min: [-2, 0, -6], max: [8, 2.8, 0], indoor: true, reverb: 'room' },
      { name: 'west', min: [-8, 0, -6], max: [-2, 2.8, 6], indoor: true, reverb: 'hall' },
    ],
    bounds: { min: [-20, 0, -18], max: [20, 3, 18] },
  };

  const _o = V(), _d = V(), _min = V(), _max = V(), _l = V(), _n = V(), _p = V();
  const world = {
    boxes, doors, level,
    stats: { raycast: 0, capsule: 0, sphere: 0, ground: 0, los: 0 },
    raycast(origin, dir, maxDist) {
      world.stats.raycast++;
      let best = null, bt = maxDist, bbox = null, bdoor = null;
      for (const b of boxes) {
        const h = raySlab(origin, dir, b.min, b.max, bt);
        if (h) { bt = h.t; best = h; bbox = b; bdoor = null; }
      }
      for (const door of doors) {
        door.toLocal(origin, _o);
        const c = Math.cos(door.yaw), s = Math.sin(door.yaw);
        _d.set(dir.x * c - dir.z * s, dir.y, dir.x * s + dir.z * c);
        _min.set(0, 0, -door.thickness / 2); _max.set(door.width, door.height, door.thickness / 2);
        const h = raySlab(_o, _d, _min, _max, bt);
        if (h) { bt = h.t; best = h; bdoor = door; bbox = null; }
      }
      if (!best) return null;
      const normal = V();
      normal.setComponent(best.axis, best.sign);
      if (bdoor) bdoor.dirToWorld(normal.clone(), normal);
      const res = {
        point: V().copy(dir).multiplyScalar(bt).add(origin), normal, distance: bt,
        surface: bdoor ? 'wood' : bbox.surface,
      };
      if (bdoor) res.doorId = bdoor.id;
      return res;
    },
    lineOfSight(a, b) {
      world.stats.los++;
      const d = V().copy(b).sub(a);
      const len = d.length();
      if (len < 1e-4) return true;
      return !world.raycast(a, d.divideScalar(len), len - 0.02);
    },
    groundHeight(x, z, fromY = 2.0) {
      world.stats.ground++;
      let best = null;
      for (const b of boxes) {
        if (x < b.min.x || x > b.max.x || z < b.min.z || z > b.max.z || b.max.y > fromY) continue;
        if (best === null || b.max.y > best) best = b.max.y;
      }
      return best;
    },
    collideCapsule(feet, radius, height) {
      world.stats.capsule++;
      let onGround = false;
      const test = (p, min, max) => {
        const y0 = p.y + radius, y1 = p.y + Math.max(radius, height - radius);
        if (p.x < min.x - radius || p.x > max.x + radius || p.z < min.z - radius || p.z > max.z + radius || y0 > max.y + radius || y1 < min.y - radius) return;
        const cx = clamp(p.x, min.x, max.x), cz = clamp(p.z, min.z, max.z);
        const dx = p.x - cx, dz = p.z - cz;
        const dy = y0 > max.y ? y0 - max.y : y1 < min.y ? min.y - y1 : 0;
        const horiz = Math.hypot(dx, dz);
        if (horiz * horiz + dy * dy >= radius * radius) return;
        if (y0 > max.y - 0.02 && horiz < radius * 0.7) { // Boden
          const lift = Math.sqrt(radius * radius - horiz * horiz) - dy;
          if (lift > 0) p.y += lift;
          onGround = true;
          return;
        }
        if (horiz > 1e-6) {
          const need = Math.sqrt(radius * radius - dy * dy) - horiz;
          p.x += (dx / horiz) * need;
          p.z += (dz / horiz) * need;
        } else {
          const l = p.x - min.x + radius, r = max.x - p.x + radius, f = p.z - min.z + radius, k = max.z - p.z + radius;
          const m = Math.min(l, r, f, k);
          if (m === l) p.x -= l; else if (m === r) p.x += r; else if (m === f) p.z -= f; else p.z += k;
        }
      };
      for (const b of boxes) test(feet, b.min, b.max);
      for (const door of doors) {
        door.toLocal(feet, _l);
        _min.set(0, 0, -door.thickness / 2); _max.set(door.width, door.height, door.thickness / 2);
        const bx = _l.x, bz = _l.z;
        test(_l, _min, _max);
        if (_l.x !== bx || _l.z !== bz) {
          door.dirToWorld(_p.set(_l.x - bx, 0, _l.z - bz), _n);
          feet.x += _n.x;
          feet.z += _n.z;
        }
      }
      return { onGround };
    },
    collideSphere(c, r) {
      world.stats.sphere++;
      let normal = null;
      const test = (p, min, max) => {
        if (p.x < min.x - r || p.x > max.x + r || p.y < min.y - r || p.y > max.y + r || p.z < min.z - r || p.z > max.z + r) return null;
        const cx = clamp(p.x, min.x, max.x), cy = clamp(p.y, min.y, max.y), cz = clamp(p.z, min.z, max.z);
        const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz;
        const d = Math.hypot(dx, dy, dz);
        if (d >= r) return null;
        if (d > 1e-6) {
          const n = V(dx / d, dy / d, dz / d);
          p.addScaledVector(n, r - d);
          return n;
        }
        const opts = [
          [p.x - min.x, -1, 0, 0], [max.x - p.x, 1, 0, 0], [p.y - min.y, 0, -1, 0],
          [max.y - p.y, 0, 1, 0], [p.z - min.z, 0, 0, -1], [max.z - p.z, 0, 0, 1],
        ].sort((a, b) => a[0] - b[0]);
        const [depth, nx, ny, nz] = opts[0];
        const n = V(nx, ny, nz);
        p.addScaledVector(n, depth + r);
        return n;
      };
      for (const b of boxes) { const n = test(c, b.min, b.max); if (n) normal = n; }
      for (const door of doors) {
        door.toLocal(c, _l);
        _min.set(0, 0, -door.thickness / 2); _max.set(door.width, door.height, door.thickness / 2);
        const before = _l.clone();
        const n = test(_l, _min, _max);
        if (n) {
          door.dirToWorld(_l.sub(before), _p);
          c.add(_p);
          normal = door.dirToWorld(n.clone(), V());
        }
      }
      return normal;
    },
    update(dt) { for (const d of doors) d.update(dt); },
    reset() { for (const d of doors) d.close(); },
  };
  return world;
}
