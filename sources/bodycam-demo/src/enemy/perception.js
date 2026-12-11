// Wahrnehmung: Sichtkegel mit Sichtlinie auf mehrere Körperpunkte, Erkennungsbalken (Licht, Distanz, Hocken,
// Bewegung) und Gehör. Der Gegner kennt nur die letzte gesehene/gehörte Position.
import * as THREE from 'three';
import { clamp, wrapAngle } from './math.js';

const V = () => new THREE.Vector3();
const _a = V(), _b = V(), _d = V();

export function createSenses() {
  return {
    awareness: 0, visible: false, visFrac: 0, lit: 1, lastSample: 0,
    lkp: V(), lkpVel: V(), lkpTime: -1e9, lkpError: 0,
    seenFor: 0, lostFor: 1e9, target: V(), heard: null, suppression: 0,
  };
}

// Wird mit ca. 10 Hz je Gegner aufgerufen.
export function look(agent, player, env, dt) {
  const s = agent.senses;
  if (!player || !player.alive) { s.visible = false; s.visFrac = 0; s.awareness = Math.max(0, s.awareness - dt * 0.5); s.lostFor += dt; return; }
  const eye = agent.anim.eye;
  const crouched = !!player.crouched;
  const dx = player.position.x - agent.pos.x, dz = player.position.z - agent.pos.z;
  const dist = Math.hypot(dx, dz);
  const lookYaw = agent.anim.headY.x;
  const ang = Math.abs(wrapAngle(Math.atan2(dx, dz) - lookYaw));
  const combat = agent.mode === 'combat';
  const alert = agent.mode !== 'patrol';

  let angleF = 0;
  if (ang < 0.55) angleF = 1;
  else if (ang < 1.1) angleF = 0.55;
  else if (ang < (combat ? 2.2 : 1.7)) angleF = 0.22;
  if (dist < 1.6) angleF = Math.max(angleF, 0.5); // direkt neben ihm merkt man alles

  // Nachts hängt alles am Licht: im Dunkeln endet die Sicht nach wenigen Metern, die eigene Lampe verrät weit.
  const lit = !env.night || player.lightOn ? 1 : env.illumination(player.position);
  const reach = !env.night || player.lightOn ? 55 : 4 + 24 * lit;
  s.lit = lit;

  let frac = 0, best = null, weight = 0;
  if (angleF > 0 && dist < reach) {
    // Brust, Augen, Hüfte, Beine
    const pts = [
      [player.position.x, player.position.y + (crouched ? 0.72 : 1.22), player.position.z, 0.4],
      [player.eye.x, player.eye.y, player.eye.z, 0.3],
      [player.position.x, player.position.y + (crouched ? 0.4 : 0.85), player.position.z, 0.2],
      [player.position.x, player.position.y + 0.32, player.position.z, 0.1],
    ];
    for (const [x, y, z, w] of pts) {
      if (env.world.lineOfSight(eye, _a.set(x, y, z))) {
        frac += w;
        if (w > weight) { weight = w; best = _b.set(x, y, z); }
      }
    }
  }
  s.visFrac = frac;
  const distF = dist < 4 ? 3.2 : clamp(11 / dist, 0.18, 2.75);
  let light = env.night ? 0.06 + 0.6 * lit : 1;
  if (player.lightOn) light = env.night ? 1.7 : Math.max(light, 1.1);
  const speed = player.velocity ? Math.hypot(player.velocity.x, player.velocity.z) : 0;
  const motion = speed > 2.2 ? 1.7 : speed > 0.5 ? 1.1 : 0.7;
  const stance = crouched ? 0.55 : 1;
  // Auch wer schon sucht, sieht im Dunkeln nicht schlagartig besser
  const state = combat ? (env.night ? 1.6 + 2.2 * lit : 4.5) : alert ? (env.night ? 1.2 + 0.7 * lit : 1.9) : 1;
  const rate = 1.7 * frac * angleF * distF * light * motion * stance * state * env.diff.notice * agent.perk.eyes;

  if (rate > 0.02) {
    s.awareness = Math.min(1.35, s.awareness + rate * dt);
  } else {
    s.awareness = Math.max(0, s.awareness - dt * (combat ? 0.45 : 0.16));
  }

  const wasVisible = s.visible;
  s.visible = frac > 0 && s.awareness >= 1 && angleF > 0;
  if (s.visible) {
    if (!wasVisible && s.lostFor > 0.7) s.seenFor = 0;
    s.seenFor += dt;
    s.lostFor = 0;
    s.lkp.copy(player.position);
    if (player.velocity) s.lkpVel.copy(player.velocity);
    s.lkpTime = env.time;
    s.lkpError = 0;
    s.target.copy(best);
  } else {
    s.lostFor += dt;
    s.seenFor = Math.max(0, s.seenFor - dt * 0.7);
    // Kurz weiterdenken, wohin er gelaufen ist.
    if (s.lostFor < 0.45 && env.time - s.lkpTime < 0.5) s.lkp.addScaledVector(s.lkpVel, dt * 0.6);
  }
  // Teilweise gesehen: wohin schauen
  if (!s.visible && frac > 0 && s.awareness > 0.3) s.heard = { pos: V().copy(player.position), time: env.time, strength: s.awareness * 0.7, kind: 'glimpse' };
}

// Geräusch an pos mit Reichweite radius (m). Gibt true, wenn wahrgenommen.
export function hear(agent, pos, radius, env, kind) {
  const d = agent.pos.distanceTo(pos);
  radius *= env.diff.hearing * agent.perk.ears;
  if (d > radius) return false;
  const from = agent.anim.eye;
  _d.set(pos.x, pos.y + 1, pos.z);
  if (!env.world.lineOfSight(from, _d)) radius *= kind === 'shot' ? 0.75 : 0.55;
  if (d > radius) return false;
  const strength = clamp(1 - d / radius, 0.05, 1);
  const err = (kind === 'shot' ? 0.06 : 0.09) * d;
  const p = V().set(pos.x + (env.rng() - 0.5) * 2 * err, pos.y, pos.z + (env.rng() - 0.5) * 2 * err);
  agent.senses.heard = { pos: p, time: env.time, strength, kind, error: err };
  return true;
}
