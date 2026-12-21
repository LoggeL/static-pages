import * as THREE from 'three';
import { buildCraft, buildDoor, buildMissile } from '../ship/craft.js';
import { buildTurret } from '../ship/turrets.js';
import { createPropMaterial, geometryOf } from './material.js';

const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4(), T = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), AX = new THREE.Vector3(), E = new THREE.Euler();
const FLIP = new THREE.Matrix4().makeRotationZ(Math.PI);
const TURRETS = ['pdc', 'cannon', 'rail', 'heavy'], CRAFT = ['interceptor', 'bomber'];
const CAP = { pdc: 420, cannon: 170, rail: 90, heavy: 90, craft: 110, missile: 260, torpedo: 60, part: 60, door: 800 };

/** Everything that exists many times: turrets, strike craft, their wreckage, missiles, doors. */
export class Props {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group); this.mat = createPropMaterial(); this.sets = {}; this.loose = [];
    this.turret = {}; this.craft = {}; this.glass = new THREE.MeshStandardMaterial({ color: 0x0b1418, roughness: .06, metalness: .2, transparent: true, opacity: .42, envMapIntensity: 2.5, depthWrite: false });
    for (const t of TURRETS) { const d = buildTurret(t); this.turret[t] = d; this.add(`${t}.yaw`, d.yaw, CAP[t]); this.add(`${t}.gun`, d.gun, CAP[t]); }
    for (const t of CRAFT) { const d = buildCraft(t); this.craft[t] = d; this.add(t, d.body, CAP.craft); this.add(`${t}.glass`, d.glass, CAP.craft, this.glass); d.parts.forEach((p, i) => this.add(`${t}.${i}`, p, CAP.part)); }
    for (const t of ['missile', 'torpedo']) { const d = buildMissile(t); this[t] = d; this.add(t, d.body, CAP[t]); }
    this.add('door', buildDoor().leaf, CAP.door);
  }

  add(key, data, cap, mat = this.mat) {
    const g = geometryOf(data), state = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); state.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aState', state);
    const m = new THREE.InstancedMesh(g, mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = key !== 'door' && mat === this.mat; m.receiveShadow = true; m.count = 0; m.visible = false;
    this.group.add(m); this.sets[key] = { m, state, n: 0, cap };
  }

  put(key, matrix, power, throttle, side) {
    const s = this.sets[key]; if (s.n >= s.cap) return; matrix.toArray(s.m.instanceMatrix.array, s.n * 16); const a = s.state.array, o = s.n * 4; a[o] = power; a[o + 1] = throttle; a[o + 2] = side; a[o + 3] = 0; s.n++;
  }

  begin() { for (const k in this.sets) this.sets[k].n = 0; }
  end() { for (const k in this.sets) { const s = this.sets[k]; s.m.count = s.n; s.m.visible = s.n > 0; if (s.n) { s.m.instanceMatrix.clearUpdateRanges(); s.m.instanceMatrix.addUpdateRange(0, s.n * 16); s.m.instanceMatrix.needsUpdate = true; s.state.clearUpdateRanges(); s.state.addUpdateRange(0, s.n * 4); s.state.needsUpdate = true; } } }

  frame(body, pos, up) { M.compose(body.origin, body.quat, S); M2.makeTranslation(pos[0], pos[1], pos[2]); M.multiply(M2); if (up < 0) M.multiply(FLIP); return M; }

  ship(ship) {
    const { hull } = ship;
    for (const t of ship.turrets) {
      const slot = hull.owner[t.cell]; if (slot < 0 && !(t.gone && t.gone === 'fixed')) { if (!t.gone) this.breakTurret(ship, t); continue; }
      this.turretAt(t.type, this.frame(hull.bodies[slot], t.m.pos, t.m.up), t.yaw, t.pitch, t.recoil, ship.power, ship.side);
    }
  }

  turretAt(type, base, yaw, pitch, recoil, power, side) {
    const d = this.turret[type]; M2.makeRotationY(yaw); M3.multiplyMatrices(base, M2); this.put(`${type}.yaw`, M3, power, 0, side);
    M2.makeRotationX(pitch).setPosition(d.pivot[0], d.pivot[1], d.pivot[2]); M3.multiply(M2); M2.makeTranslation(0, 0, recoil * (d.recoil || .4)); M3.multiply(M2); this.put(`${type}.gun`, M3, power, 0, side);
  }

  /** A turret that lost its foundation tumbles away in one piece. */
  breakTurret(ship, t) {
    t.gone = true; const b = ship.hull.bodies[Math.max(0, ship.hull.drawOwner[t.cell])], q = new THREE.Quaternion(), p = new THREE.Vector3(); this.frame(b, t.m.pos, t.m.up).decompose(p, q, T);
    const v = b.velAt(p, new THREE.Vector3()).add(T.set(0, t.m.up * (3 + Math.random() * 7), 0).applyQuaternion(b.quat)).add(AX.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(6));
    this.loose.push({ turret: t.type, yaw: t.yaw, pitch: t.pitch, side: ship.side, pos: p, quat: q, vel: v, spin: new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(1.6), age: 0, life: 90 }); S.set(1, 1, 1);
  }

  breakCraft(x) {
    const n = this.craft[x.type].parts.length;
    for (let i = 0; i < n; i++) this.loose.push({ key: `${x.type}.${i}`, side: x.side, pos: x.pos.clone(), quat: x.quat.clone(), vel: x.vel.clone().add(AX.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(26)), spin: new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(5), age: 0, life: 40 });
  }

  craftAt(x) { M.compose(x.pos, x.quat, S); this.put(x.type, M, 1, x.throttle, x.side); this.put(`${x.type}.glass`, M, 1, 0, x.side); }
  /** Parked craft and other static copies in a ship's frame. */
  parked(body, type, pos, yaw, side) { M.compose(body.origin, body.quat, S); M2.makeRotationY(yaw).setPosition(pos[0], pos[1], pos[2]); M.multiply(M2); this.put(type, M, 1, 0, side); this.put(`${type}.glass`, M, 1, 0, side); }
  missileAt(m) { M.compose(m.pos, m.quat, S); this.put(m.kind, M, 1, m.age > m.delay ? 1 : 0, m.side); }
  door(body, pos, yaw, slide, side) { M.compose(body.origin, body.quat, S); M2.makeRotationY(yaw).setPosition(pos[0], pos[1], pos[2]); M.multiply(M2); M2.makeTranslation(slide, 0, 0); M.multiply(M2); this.put('door', M, 1, 0, side); }

  drift(dt) {
    for (let i = this.loose.length - 1; i >= 0; i--) {
      const l = this.loose[i]; l.age += dt; if (l.age > l.life || this.loose.length > 260 && i === 0) { this.loose.splice(i, 1); continue; }
      l.pos.addScaledVector(l.vel, dt); E.set(l.spin.x * dt, l.spin.y * dt, l.spin.z * dt); l.quat.multiply(Q.setFromEuler(E));
      const k = Math.min(1, (l.life - l.age) / 4); T.set(k, k, k); M.compose(l.pos, l.quat, T); if (l.turret) this.turretAt(l.turret, M.clone(), l.yaw, l.pitch, 0, 0, l.side); else this.put(l.key, M, 0, 0, l.side);
    }
  }
  clear() { this.loose.length = 0; this.begin(); this.end(); }
}
