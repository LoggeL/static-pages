// Schießen: Reaktionszeit, Anlegen, Feuerstöße, Streuung (sinkt mit Sichtdauer), garantierte Fehlschüsse am
// Anfang eines Kontakts, Nachladen. Die Ballistik (Treffer/Einschläge) rechnet die Engine aus enemy:shot.
import * as THREE from 'three';
import { ENEMY } from './config.js';
import { clamp, closestOnSegment } from './math.js';

const V = () => new THREE.Vector3();
const DEG = Math.PI / 180;
const _t = V(), _d = V(), _p = V(), _q = V(), _r = V(), _u = V(), _m = V();

export class Gunner {
  constructor(agent, env) {
    this.a = agent;
    this.env = env;
    this.mag = ENEMY.magazine;
    this.reloading = false;
    this.reloadClock = 0;
    this.hold = 0;
    this.burstLeft = 0;
    this.burstIndex = 0;
    this.bursts = 0;
    this.pause = 0;
    this.cool = 0;
    this.contactShots = 0;
    this.unseen = 99;
    this.hurt = 0;
    this.shots = 0;
    this.aimNoise = V();
    this.noiseT = 0;
  }

  get firing() { return this.burstLeft > 0; }
  get reloadT() { return this.reloading ? this.reloadClock / ENEMY.reloadTime : -1; }

  // 0 bei guter Sicht, nahe 1, wenn nachts auf einen Schemen im Dunkeln gezielt wird
  get murk() { return this.env.night ? 1 - this.a.senses.lit : 0; }

  reactionTime() {
    const d = this.env.diff;
    return (d.reaction + (this.env.rng() - 0.5) * 2 * d.reactionVar) * this.a.perk.reflex * (1 + 0.9 * this.murk);
  }

  engage(wasCalm) {
    this.hold = Math.max(this.hold, this.reactionTime() + (wasCalm ? 0.14 : 0));
    if (this.unseen > 3) this.contactShots = 0;
  }

  startReload() {
    if (this.reloading || this.mag >= ENEMY.magazine) return;
    this.reloading = true;
    this.reloadClock = 0;
    this.burstLeft = 0;
    this.env.emit('enemy:reload', { pos: this.a.pos.clone() });
  }

  flinch() {
    this.hurt = 1;
    this.hold = Math.max(this.hold, 0.22 + this.env.rng() * 0.2);
    this.burstLeft = 0;
  }

  update(dt, player) {
    const a = this.a, env = this.env, s = a.senses;
    this.cool -= dt;
    this.pause -= dt;
    this.hurt = Math.max(0, this.hurt - dt * 0.8);
    if (this.reloading) {
      this.reloadClock += dt;
      if (this.reloadClock >= ENEMY.reloadTime) { this.reloading = false; this.mag = ENEMY.magazine; this.hold = 0.15; }
    }
    if (s.visible) {
      if (this.unseen > 1.2) this.hold = Math.max(this.hold, this.reactionTime() * 0.6);
      if (this.unseen > 4) this.contactShots = 0;
      this.unseen = 0;
    } else this.unseen += dt;

    const intent = a.brain.intent;
    const mode = intent.fire;
    if (!mode || !a.alive || (player && !player.alive)) {
      if (this.burstLeft > 0) { this.burstLeft = 0; this.pause = 0.25; }
      return;
    }
    // Reaktionszeit läuft nur, wenn es etwas zu beschießen gibt.
    this.hold -= dt;
    if (this.reloading || this.mag <= 0 || this.hold > 0) return;
    if (a.anim.w.aim < 0.6) return;
    if (this.burstLeft <= 0 && this.pause > 0) return;
    if (this.cool > 0) return;

    const muzzle = a.anim.muzzle;
    const target = _t.copy(intent.aim);
    if (mode === 'suppress') {
      this.noiseT -= dt + 0.1;
      if (this.noiseT <= 0) {
        this.noiseT = 0.45;
        this.aimNoise.set((env.rng() - 0.5) * 1.3, (env.rng() - 0.45) * 0.7, (env.rng() - 0.5) * 1.3);
      }
      target.add(this.aimNoise);
    }
    const dir = _d.copy(target).sub(muzzle);
    const dist = dir.length();
    dir.divideScalar(dist || 1);
    const off = Math.acos(clamp(dir.dot(a.anim.muzzleDir), -1, 1));
    if (off > (mode === 'hip' || dist < 4 ? 0.34 : 0.17)) return;
    // Mündung darf nicht in der Wand stecken, und der Weg muss (weitgehend) frei sein.
    _m.copy(muzzle).sub(a.anim.eye);
    const ml = _m.length();
    if (env.world.raycast(a.anim.eye, _m.divideScalar(ml || 1), ml, { ignoreGlass: true })) return;
    const hit = env.world.raycast(muzzle, dir, dist, { ignoreGlass: true });
    if (hit && hit.distance < dist - 0.5) {
      const nearTarget = hit.point.distanceTo(target) < 2.4;
      if (!(mode === 'suppress' && nearTarget && hit.distance > 1.5)) return;
    }
    // Eigene Leute in der Schusslinie?
    for (const o of env.agents) {
      if (o === a || !o.alive) continue;
      _p.set(o.pos.x, o.pos.y + 1.1, o.pos.z);
      closestOnSegment(_p, muzzle, target, _q);
      const dx = _p.x - _q.x, dz = _p.z - _q.z;
      if (dx * dx + dz * dz < 0.2 && Math.abs(_p.y - _q.y) < 0.9 && _q.distanceToSquared(muzzle) > 0.09) return;
    }

    if (this.burstLeft <= 0) {
      const [lo, hi] = env.diff.burst;
      this.burstLeft = lo + env.rng.int(hi - lo + 1) + (mode === 'suppress' ? 1 + env.rng.int(3) : 0) + (dist < 5 ? 3 : 0);
      if (dist > 18 && mode !== 'suppress') this.burstLeft = Math.min(this.burstLeft, 1 + env.rng.int(2));
      this.burstIndex = 0;
    }
    this.fire(player, mode, muzzle, target, dist);
  }

  errorAngle(player, mode, dist) {
    const d = this.env.diff, a = this.a, s = a.senses;
    let e = d.errMin + (d.errStart - d.errMin) * Math.exp(-s.seenFor / d.errTau);
    const pv = player?.velocity ? Math.hypot(player.velocity.x, player.velocity.z) : 0;
    e += pv * 0.55 * DEG;
    e += a.anim.speed * 1.4 * DEG;
    e += this.burstIndex * 0.42 * DEG;
    e += s.suppression * 2.2 * DEG + this.hurt * 3.5 * DEG;
    if (mode === 'hip') e += 3 * DEG;
    if (a.brain.intent.crouch > 0.5) e *= 0.9;
    if (dist < 3) e *= 0.8;
    if (!this.env.squad.hasToken(a)) e += 2.4 * DEG;
    return e * a.perk.aim * (1 + 1.5 * this.murk);
  }

  fire(player, mode, muzzle, target, dist) {
    const a = this.a, env = this.env, rng = env.rng;
    const aim = _p.copy(target);
    let err = this.errorAngle(player, mode, dist);
    // Erste Schüsse eines Kontakts gehen knapp vorbei: Man hört sie, bevor sie treffen.
    if (mode !== 'suppress' && this.contactShots < env.diff.freeMisses + (this.murk > 0.7 ? 2 : 0)) {
      const side = rng() < 0.5 ? 1 : -1;
      _r.set(-(aim.z - muzzle.z), 0, aim.x - muzzle.x).normalize();
      aim.addScaledVector(_r, side * rng.range(0.7, 1.15));
      aim.y += rng.range(-0.1, 0.4);
      err = 0.35 * DEG;
    }
    this.contactShots++;
    const dir = V().copy(aim).sub(muzzle).normalize();
    _r.set(-dir.z, 0, dir.x).normalize();
    _u.crossVectors(_r, dir);
    const g1 = clamp(rng.gauss(), -2.2, 2.2), g2 = clamp(rng.gauss(), -2.2, 2.2);
    dir.addScaledVector(_r, Math.tan(err * g1)).addScaledVector(_u, Math.tan(err * g2)).normalize();

    this.mag--;
    this.shots++;
    this.burstIndex++;
    this.burstLeft--;
    this.cool = ENEMY.shotInterval * rng.range(0.94, 1.08);
    if (this.burstLeft <= 0 || this.mag <= 0) {
      this.burstLeft = 0;
      this.bursts++;
      const [lo, hi] = env.diff.pause;
      this.pause = rng.range(lo, hi) * (mode === 'suppress' ? 0.75 : 1);
    }
    a.anim.recoil(1);
    env.emit('enemy:shot', { origin: muzzle.clone(), dir, enemy: a });
  }
}
