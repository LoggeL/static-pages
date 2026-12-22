import * as THREE from 'three';

/** hp of missiles counts point defence rounds: one alone is shot down, a volley splits the fire and gets through.
 * pen and power use the hardness scale of the hulls (armour 46 to 176, bulkheads 13). */
export const WEAPONS = {
  pdc: { name: 'Nahbereich 30 mm', speed: 1250, reload: .055, spread: .0075, pen: 15, r: 1.15, power: 30, range: 1500, turn: 3.6, size: .3 },
  cannon: { name: 'Geschütze 120 mm', speed: 940, reload: 2.1, spread: .0034, pen: 72, r: 3.5, power: 92, fuse: 3, blast: 1, range: 3200, turn: 1.3, size: 1.2 },
  rail: { name: 'Railguns', speed: 3200, reload: 8, spread: .0012, pen: 760, r: 1.6, power: 300, range: 6500, turn: .55, size: 2 },
  heavy: { name: 'Hauptbatterie 400 mm', speed: 780, reload: 10.5, spread: .0042, pen: 230, r: 5.8, power: 215, fuse: 6, blast: 1, range: 4200, turn: .3, size: 4 },
  gun: { name: 'Bordkanone', speed: 1150, reload: .07, spread: .005, pen: 22, r: 1.1, power: 34, range: 1200, turn: 9, size: .3 },
  missile: { name: 'Lenkwaffen', accel: 135, top: 640, turn: 2.6, pen: 170, r: 5, power: 150, fuse: 3, life: 24, hp: 26, reload: .32, range: 7000 },
  /** charge and burn in seconds (weapon energy shortens charge and reload), drain: shield charge per second it takes at the target, feed: per second out of the own side
   * that faces the target, power: hardness it melts per second (hard plates take longer), sweep: rad/s of the emitter while burning. How far a mount turns is its own arc. */
  beam: { name: 'Strahlenlanze', beam: true, charge: 1.5, burn: 2.5, reload: 26, range: 3500, power: 2500, near: [600, 1700, .3], r: 2.5, drain: 700, feed: 270, turn: .5, sweep: .14, speed: 3e8, spread: 0, size: 3 },
  /** A mine that has sensed an enemy: a short sprint, then a warhead between missile and torpedo. */
  mine: { name: 'Mine', accel: 190, top: 260, turn: 5, pen: 240, r: 7.5, power: 300, fuse: 4, life: 6, hp: 60, drain: 430 },
  torpedo: { name: 'Torpedos', accel: 62, top: 360, turn: .85, pen: 420, r: 11.5, power: 520, fuse: 6, life: 46, hp: 130, reload: 3.4, range: 6000 },
};

const a = new THREE.Vector3();
/** Point to aim at so that a shot of given speed meets a moving target. */
export function lead(from, fromVel, target, targetVel, speed, out) {
  const rx = target.x - from.x, ry = target.y - from.y, rz = target.z - from.z;
  a.copy(targetVel).sub(fromVel);
  const A = a.lengthSq() - speed * speed, B = 2 * (rx * a.x + ry * a.y + rz * a.z), C = rx * rx + ry * ry + rz * rz;
  let t = Math.sqrt(C) / speed; const D = B * B - 4 * A * C;
  if (Math.abs(A) > 1e-4 && D > 0) { const s = Math.sqrt(D), t1 = (-B - s) / (2 * A), t2 = (-B + s) / (2 * A); const m = Math.min(t1, t2), M = Math.max(t1, t2); t = m > 0 ? m : M > 0 ? M : t; }
  out.set(rx + a.x * t, ry + a.y * t, rz + a.z * t).add(from); out.t = t;
  return out;
}
