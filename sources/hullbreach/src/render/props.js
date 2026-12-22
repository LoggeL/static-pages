import * as THREE from 'three';
import { CRAFT_TYPES as CRAFT, MISSILE_TYPES, buildCraft, buildDoor, buildMissile } from '../ship/craft.js';
import { TURRET_TYPES as TURRETS, buildTurret } from '../ship/turrets.js';
import { createPropMaterial, geometryOf } from './material.js';

const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4(), T = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), AX = new THREE.Vector3(), E = new THREE.Euler();
const G = new THREE.Matrix4(), BASE = new THREE.Matrix4(), VP = new THREE.Matrix4(), R = Math.random;
const CAP = { pdc: 420, cannon: 170, rail: 90, heavy: 90, craft: 110, missile: 260, torpedo: 60, part: 60, door: 800 };
const CUTS = [0, .8, 2.4];          // metres: the coarser versions of a model leave out every part smaller than this

/** The index of a model without the plates, struts and boxes that are smaller than `size`. */
function coarse(data, size) {
  const { index: I, position: P, piece: W } = data, box = new Map(), of = new Array(I.length / 3);
  for (let i = 0; i < of.length; i++) {
    const v = I[i * 3] * 4, key = `${W[v]},${W[v + 1]},${W[v + 2]},${W[v + 3]}`; let b = box.get(key); if (!b) box.set(key, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); of[i] = b;
    for (let j = 0; j < 3; j++) for (let a = 0; a < 3; a++) { const x = P[I[i * 3 + j] * 3 + a]; if (x < b[a]) b[a] = x; if (x > b[a + 3]) b[a + 3] = x; }
  }
  const out = []; for (let i = 0; i < of.length; i++) { const b = of[i]; if (Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) >= size) out.push(I[i * 3], I[i * 3 + 1], I[i * 3 + 2]); }
  return out;
}

/**
 * Everything that exists many times: turrets, strike craft, their wreckage, missiles, doors.
 * begin(view) tells who is looking; then what is out of the picture or smaller than a pixel is left out, and distant things are drawn without their small parts.
 * In every instance buffer the things that cast a shadow into the shadow map come first, so the shadow pass draws only those.
 */
export class Props {
  constructor(scene) {
    this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; scene.add(this.group); this.mat = createPropMaterial(); this.sets = {}; this.all = []; this.loose = [];
    this.turret = {}; this.craft = {}; this.glass = new THREE.MeshStandardMaterial({ color: 0x0b1418, roughness: .06, metalness: .2, transparent: true, opacity: .42, envMapIntensity: 2.5, depthWrite: false });
    for (const t of TURRETS) { const d = buildTurret(t); this.turret[t] = d; d.setYaw = this.add(`${t}.yaw`, d.yaw, CAP[t] || 60); d.setGun = this.add(`${t}.gun`, d.gun, CAP[t] || 60); d.reach = Math.max(d.setYaw.size, Math.hypot(...d.pivot) + d.setGun.size); }
    for (const t of CRAFT) { const d = buildCraft(t); this.craft[t] = d; d.set = this.add(t, d.body, CAP.craft); d.setGlass = this.add(`${t}.glass`, d.glass, CAP.craft, this.glass); d.setParts = d.parts.map((p, i) => this.add(`${t}.${i}`, p, CAP.part)); }
    for (const t of MISSILE_TYPES) { const d = buildMissile(t); this[t] = d; this.add(t, d.body, CAP[t] || 80); }
    this.add('door', buildDoor().leaf, CAP.door);
    this.looking = false; this.eye = new THREE.Vector3(); this.planes = new Float32Array(20); this.focal = 900; this.least = 1; this.fine = 1.5; this.sun = null; this.leastCast = 0;
    this.px = 1e9; this.cast = false; this.matrix = null; this.frustum = new THREE.Frustum();
  }

  add(key, data, cap, mat = this.mat) {
    const set = { key, levels: [], size: 0, casts: key !== 'door' && mat === this.mat }; let last = Infinity;
    for (const cut of CUTS) {
      const g = geometryOf(data); if (!cut) { set.size = g.boundingSphere.radius + g.boundingSphere.center.length(); last = g.index.count; }
      else { if (mat !== this.mat) break; const idx = coarse(data, cut); if (!idx.length || idx.length > last * .75) continue; last = idx.length; g.setIndex(idx); }
      const state = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); state.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aState', state);
      const m = new THREE.InstancedMesh(g, mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.visible = false; m.matrixAutoUpdate = false;
      const l = { m, state, cut, cap, n: 0, k: 0 }; m.onBeforeShadow = () => { m.count = l.k; }; m.onAfterShadow = () => { m.count = l.n; };
      this.group.add(m); set.levels.push(l); this.all.push(l);
    }
    return this.sets[key] = set;
  }

  /** view: { camera, height: pixels of the picture from top to bottom, least: smallest thing worth drawing in pixels, sun: SunShadow, leastCast: smallest thing in metres that casts a shadow } */
  begin(view = null) {
    for (const l of this.all) l.n = l.k = 0; this.looking = !!view; this.px = 1e9; this.cast = true; if (!view) return;
    const { camera: C } = view, e = C.matrixWorld.elements; this.eye.set(e[12], e[13], e[14]); this.focal = view.height * C.projectionMatrix.elements[5] * .5; this.least = view.least; this.fine = view.least * 1.6; this.sun = view.sun; this.leastCast = view.leastCast;
    this.frustum.setFromProjectionMatrix(VP.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse)); const P = this.planes; let o = 0; for (let i = 0; i < 6; i++) { if (i === 4) continue; const p = this.frustum.planes[i]; P[o++] = p.normal.x; P[o++] = p.normal.y; P[o++] = p.normal.z; P[o++] = p.constant; }   // without the far plane
  }
  end() {
    for (const l of this.all) {
      const { m } = l; m.count = l.n; m.visible = l.n > 0; m.castShadow = l.k > 0; if (!l.n) continue;
      m.instanceMatrix.needsUpdate = true; l.state.needsUpdate = true;            // whole buffers, see Ring in fx/shared.js
    }
  }

  /** Is a thing of this radius at x y z worth drawing? Remembers how large a metre is there and whether the shadow map sees it. */
  see(x, y, z, r, casts = true) {
    if (!this.looking) { this.px = 1e9; this.cast = casts; return true; }
    const dx = x - this.eye.x, dy = y - this.eye.y, dz = z - this.eye.z; this.px = this.focal / Math.max(.5, Math.sqrt(dx * dx + dy * dy + dz * dz) - r);
    this.cast = casts && r * 2 >= this.leastCast && !!this.sun?.coversAt(x, y, z, r); if (this.cast) return true; if (this.px * r * 2 < this.least) return false;
    const P = this.planes; for (let i = 0; i < 20; i += 4) if (P[i] * x + P[i + 1] * y + P[i + 2] * z + P[i + 3] < -r) return false;
    return true;
  }

  /** Adds an instance with what see() found out. */
  write(set, e, power, throttle, side) {
    const L = set.levels; let i = L.length - 1; while (i > 0 && L[i].cut * this.px > this.fine) i--; const l = L[i]; if (l.n >= l.cap) return;
    const A = l.m.instanceMatrix.array, B = l.state.array; let at = l.n;
    if (this.cast && set.casts) { at = l.k++; if (at !== l.n) { A.copyWithin(l.n * 16, at * 16, at * 16 + 16); B.copyWithin(l.n * 4, at * 4, at * 4 + 4); } }
    let o = at * 16; for (let j = 0; j < 16; j++) A[o + j] = e[j]; o = at * 4; B[o] = power; B[o + 1] = throttle; B[o + 2] = side; B[o + 3] = 0; l.n++;
  }

  put(key, matrix, power, throttle, side) { const s = this.sets[key], e = matrix.elements; if (this.see(e[12], e[13], e[14], s.size, s.casts)) this.write(s, e, power, throttle, side); }

  /** One of everything in every version, so that all of it is on the GPU before the battle. */
  warm(matrix) { this.cast = true; for (const k in this.sets) { const s = this.sets[k]; for (const l of s.levels) { this.px = l.cut ? this.fine / l.cut * .999 : 1e9; this.write(s, matrix.elements, 1, 0, 0); } } }

  ship(ship) {
    const { hull } = ship; let on = null, seen = false; const b = BASE.elements;
    for (const t of ship.turrets) {
      const slot = hull.owner[t.cell]; if (slot < 0 && !(t.gone && t.gone === 'fixed')) { if (!t.gone) this.breakTurret(ship, t); continue; }
      const B = hull.bodies[slot]; if (B !== on) { on = B; M.compose(B.origin, B.quat, S); seen = this.see(B.pos.x, B.pos.y, B.pos.z, B.radius + 6); } if (!seen) continue;
      const m = M.elements, [x, y, z] = t.m.pos, d = this.turret[t.type], X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Z = m[2] * x + m[6] * y + m[10] * z + m[14];
      if (!this.see(X, Y, Z, d.reach)) continue; const f = t.m.up < 0 ? -1 : 1;         // mounts below the hull hang upside down
      b[0] = m[0] * f; b[1] = m[1] * f; b[2] = m[2] * f; b[4] = m[4] * f; b[5] = m[5] * f; b[6] = m[6] * f; b[8] = m[8]; b[9] = m[9]; b[10] = m[10]; b[12] = X; b[13] = Y; b[14] = Z;
      this.turretWrite(d, b, t.yaw, t.pitch, t.recoil, ship.power, hull.side, t.phase === 2 ? 1 : t.charge);
    }
  }

  turretAt(type, base, yaw, pitch, recoil, power, side, glow = 0) { const d = this.turret[type], b = base.elements; if (this.see(b[12], b[13], b[14], d.reach)) this.turretWrite(d, b, yaw, pitch, recoil, power, side, glow); }

  /** base x turn around y, then for the gun x move to the pivot x turn around x x recoil along z; written out because a battle has hundreds of turrets. */
  turretWrite(d, b, yaw, pitch, recoil, power, side, glow) {
    const e = G.elements, [px, py, pz] = d.pivot, c = Math.cos(yaw), s = Math.sin(yaw), u = Math.cos(pitch), v = Math.sin(pitch), r = recoil * (d.recoil || .4);
    const x0 = c * b[0] - s * b[8], x1 = c * b[1] - s * b[9], x2 = c * b[2] - s * b[10], z0 = s * b[0] + c * b[8], z1 = s * b[1] + c * b[9], z2 = s * b[2] + c * b[10], y0 = b[4], y1 = b[5], y2 = b[6];
    e[0] = x0; e[1] = x1; e[2] = x2; e[4] = y0; e[5] = y1; e[6] = y2; e[8] = z0; e[9] = z1; e[10] = z2; e[12] = b[12]; e[13] = b[13]; e[14] = b[14]; this.write(d.setYaw, e, power, 0, side);
    e[4] = u * y0 + v * z0; e[5] = u * y1 + v * z1; e[6] = u * y2 + v * z2; e[8] = u * z0 - v * y0; e[9] = u * z1 - v * y1; e[10] = u * z2 - v * y2;
    e[12] += x0 * px + y0 * py + z0 * pz + e[8] * r; e[13] += x1 * px + y1 * py + z1 * pz + e[9] * r; e[14] += x2 * px + y2 * py + z2 * pz + e[10] * r; this.write(d.setGun, e, power, glow, side);
  }

  /** A turret that lost its foundation tumbles away in one piece. */
  breakTurret(ship, t) {
    t.gone = true; const b = ship.hull.bodies[Math.max(0, ship.hull.drawOwner[t.cell])], q = b.quat.clone(), p = b.toWorld(T.set(...t.m.pos), new THREE.Vector3()); if (t.m.up < 0) q.multiply(Q.set(0, 0, 1, 0));
    const v = b.velAt(p, new THREE.Vector3()).add(T.set(0, t.m.up * (3 + R() * 7), 0).applyQuaternion(b.quat)).add(AX.set(R() - .5, R() - .5, R() - .5).multiplyScalar(6));
    this.loose.push({ turret: t.type, yaw: t.yaw, pitch: t.pitch, side: ship.hull.side, pos: p, quat: q, vel: v, spin: new THREE.Vector3(R() - .5, R() - .5, R() - .5).multiplyScalar(1.6), age: 0, life: 90 });
  }

  breakCraft(x) {
    for (const { key } of this.craft[x.type].setParts) this.loose.push({ key, side: x.side, pos: x.pos.clone(), quat: x.quat.clone(), vel: x.vel.clone().add(AX.set(R() - .5, R() - .5, R() - .5).multiplyScalar(26)), spin: new THREE.Vector3(R() - .5, R() - .5, R() - .5).multiplyScalar(5), age: 0, life: 40 });
  }

  /** A craft with its canopy, which nobody sees from afar. */
  craftPut(type, matrix, throttle, side) { const d = this.craft[type], e = matrix.elements; if (!this.see(e[12], e[13], e[14], d.set.size)) return; this.write(d.set, e, 1, throttle, side); if (this.px > this.fine * .6) this.write(d.setGlass, e, 1, 0, side); }
  craftAt(x) { this.craftPut(x.type, M3.compose(x.pos, x.quat, S), x.throttle, x.side); }
  /** Parked craft and other static copies in a ship's frame. */
  parked(body, type, pos, yaw, side) { M3.compose(body.origin, body.quat, S); M2.makeRotationY(yaw).setPosition(pos[0], pos[1], pos[2]); this.craftPut(type, M3.multiply(M2), 0, side); }
  missileAt(m) { M3.compose(m.pos, m.quat, S); this.put(m.kind, M3, 1, m.age > m.delay ? 1 : 0, m.side); }
  door(body, pos, yaw, slide, side) { M3.compose(body.origin, body.quat, S); M2.makeRotationY(yaw).setPosition(pos[0], pos[1], pos[2]); M3.multiply(M2); M2.makeTranslation(slide, 0, 0); this.put('door', M3.multiply(M2), 1, 0, side); }

  drift(dt) {
    const L = this.loose; while (L.length > 260) L.shift();
    for (let i = L.length - 1; i >= 0; i--) {
      const l = L[i]; l.age += dt; if (l.age > l.life) { L.splice(i, 1); continue; }
      l.pos.addScaledVector(l.vel, dt); l.quat.multiply(Q.setFromEuler(E.set(l.spin.x * dt, l.spin.y * dt, l.spin.z * dt)));
      const k = Math.min(1, (l.life - l.age) / 4); M3.compose(l.pos, l.quat, T.set(k, k, k)); if (l.turret) this.turretAt(l.turret, M3, l.yaw, l.pitch, 0, 0, l.side); else this.put(l.key, M3, 0, 0, l.side);
    }
  }
  clear() { this.loose.length = 0; this.begin(); this.end(); }
}
