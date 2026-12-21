import * as THREE from 'three';
import { frame } from './shared.js';

/**
 * Fixed pool of point lights. They never leave the scene and never turn invisible, only their intensity changes,
 * so no material is ever compiled again. New flashes take the slot that matters least to the camera.
 */
export class LightPool {
  constructor(scene, count) {
    this.slots = Array.from({ length: count }, () => {
      const light = new THREE.PointLight(0xffffff, 0, 100, 2);
      light.position.set(0, -1e5, 0);
      scene.add(light);
      return { light, birth: 0, life: 0, peak: 0, shape: 2, now: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, seed: 0, hold: false };
    });
    this.eye = new THREE.Vector3();
  }

  weight(peak, x, y, z) { const e = this.eye; return peak / (2500 + (x - e.x) ** 2 + (y - e.y) ** 2 + (z - e.z) ** 2); }

  /** peak in candela; shape is the exponent of the fall-off over the life time. */
  flash(pos, vel, time, life, peak, r, g, b, shape = 2) {
    const want = this.weight(peak, pos.x, pos.y, pos.z);
    let best = null, least = want;
    for (const s of this.slots) {
      const w = time - s.birth >= s.life ? 0 : this.weight(s.now, s.x, s.y, s.z);
      if (w < least) { least = w; best = s; }
    }
    if (best) this.set(best, pos, vel, time, life, peak, r, g, b, shape, false);
  }

  /** A light that has to be renewed every frame, for fires. */
  sustain(pos, vel, time, reach, peak, r, g, b) {
    let best = null, least = this.weight(peak, pos.x, pos.y, pos.z);
    for (const s of this.slots) {
      const alive = time - s.birth < s.life;
      if (alive && s.hold && (s.x - pos.x) ** 2 + (s.y - pos.y) ** 2 + (s.z - pos.z) ** 2 < reach * reach) { best = s; peak = Math.max(peak, s.peak * .98); break; }
      const w = alive ? this.weight(s.now, s.x, s.y, s.z) * 1.3 : 0;
      if (w < least) { least = w; best = s; }
    }
    if (best) this.set(best, pos, vel, time, .25, peak, r, g, b, .5, true);
  }

  set(s, pos, vel, time, life, peak, r, g, b, shape, hold) {
    if (!(hold && s.hold)) s.seed = Math.random() * 100;
    s.birth = time; s.life = life; s.peak = s.now = peak; s.shape = shape; s.hold = hold;
    s.x = pos.x; s.y = pos.y; s.z = pos.z; s.vx = vel.x; s.vy = vel.y; s.vz = vel.z;
    s.light.color.setRGB(r, g, b);
    s.light.distance = Math.min(4000, Math.sqrt(peak / 0.012));
  }

  update(time, camera) {
    if (camera) this.eye.setFromMatrixPosition(camera.matrixWorld);
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i], t = time - s.birth, k = s.life > 0 ? t / s.life : 1;
      if (k >= 1 || k < 0) s.now = 0;
      else {
        s.now = s.peak * (1 - k) ** s.shape;
        if (s.hold) s.now *= .72 + .28 * Math.sin(time * 23 + s.seed) * Math.sin(time * 37.7 + s.seed * 2);
        s.light.position.set(s.x + s.vx * t, s.y + s.vy * t, s.z + s.vz * t);
      }
      s.light.intensity = s.now;
      const c = s.light.color;
      frame.lightPos.value[i].copy(s.light.position);
      frame.lightCol.value[i].set(c.r * s.now, c.g * s.now, c.b * s.now);
    }
  }

  clear() { for (const s of this.slots) { s.life = 0; s.now = 0; s.light.intensity = 0; } for (const c of frame.lightCol.value) c.set(0, 0, 0); }
  dispose() { for (const s of this.slots) { s.light.removeFromParent(); s.light.dispose(); } }
}
