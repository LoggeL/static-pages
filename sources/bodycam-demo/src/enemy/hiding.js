// Kurze Versteckpausen an den vom Level markierten Möbeln. Die Figur läuft
// auf dem normalen Gehweg hin und zurück und wird nie ausgeblendet.
import { ENEMY } from './config.js';

function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function assignHiding(env, newcomers, rng, hard) {
  const { world, nav, agents } = env;
  if (!world.roomAt || !env.cover.length) return;
  const indoors = newcomers.filter(a => a.bound);
  const count = Math.min(Math.floor(indoors.length / 2), (hard ? 2 : 1) + rng.int(2));
  if (!count) return;
  const taken = new Set(agents.map(a => a.brain.hide?.room).filter(Boolean));
  // Ein Versteck pro Zimmer. Flure und Türschwellen bleiben frei.
  for (const a of shuffle(indoors, rng)) {
    if (taken.size >= count) break;
    const room = world.roomAt(a.pos);
    if (!room?.indoor || taken.has(room.name) || ['foyer', 'hall', 'stairs'].includes(room.name)) continue;
    const spots = env.cover.filter(mark => world.roomAt(mark.pos) === room);
    for (const mark of shuffle(spots, rng)) {
      const i = nav.nearest(mark.pos, 2);
      if (i < 0 || !nav.indoor[i]) continue;
      const goal = nav.pos(i);
      if (world.roomAt(goal) !== room || !nav.capsuleClear(goal.x, goal.y, goal.z)) continue;
      if (world.doors?.some(d => Math.hypot(d.center.x - goal.x, d.center.z - goal.z) < d.width + 0.8)) continue;
      if (agents.some(o => o !== a && o.alive && goal.distanceToSquared(o.pos) < 0.85 ** 2)) continue;
      const path = nav.findPath(a.pos, goal, { indoorOnly: true });
      if (!path?.length || path.at(-1).distanceTo(goal) > 0.15 || path.some(p => world.roomAt(p) !== room)) continue;
      const length = path.reduce((s, p, k) => k ? s + p.distanceTo(path[k - 1]) : 0, 0);
      if (length > 5) continue;
      a.brain.hide = {
        room: room.name, stage: 'walk', goal, timer: 7,
        hold: hard ? rng.range(16, 26) : rng.range(10, 17),
        cue: rng.range(3.5, 6), crouch: mark.low ? 1 : 0.74,
        yaw: Math.atan2((room.min[0] + room.max[0]) / 2 - goal.x, (room.min[2] + room.max[2]) / 2 - goal.z),
      };
      taken.add(room.name);
      break;
    }
  }
}

// Nur Teil der ruhigen Routine. Zustandswechsel haben immer Vorrang.
export function updateHiding(brain, dt) {
  const { a, env, hide: h, intent: I } = brain;
  h.timer -= dt;
  if (h.stage === 'hold') {
    // Bei der letzten Figur die Suche abkürzen.
    if (!env.agents.some(o => o !== a && o.alive)) h.timer = Math.min(h.timer, 2.5);
    if (h.timer <= 0 || a.pos.distanceTo(h.goal) > 0.75) {
      h.stage = 'return';
      h.goal = brain.home;
      h.timer = 7;
    }
  }
  if (h.stage !== 'hold') {
    const arrived = a.pos.distanceTo(h.goal) < 0.32;
    if (a.stuckGiveUp || h.timer <= 0 || (arrived && h.stage === 'return')) {
      a.stuckGiveUp = false;
      brain.hide = null;
      I.goal = null;
      brain.wait = 0;
      a.repath();
      return false;
    }
    if (!arrived) {
      I.goal = h.goal;
      I.speed = ENEMY.walk * a.perk.pace;
      a.pathAhead(2, I.look).y = a.pos.y + 1.4;
      I.aim.copy(I.look);
      return true;
    }
    h.stage = 'hold';
    h.timer = h.hold;
  }
  I.goal = null;
  I.speed = 0;
  h.cue -= dt;
  if (h.cue <= 0) {
    // Ein leises Scharren beim Verlagern des Gewichts, mit dem Boden des Zimmers.
    a.footstep(a.pos, false);
    h.cue = brain.idleRng.range(6, 9);
  }
  I.crouch = h.crouch - Math.max(0, 1 - h.cue * 1.8) * 0.12;
  brain.headingPoint(h.yaw, 3, 1.12, I.look);
  I.aim.copy(I.look);
  brain.patrolLook(dt);
  return true;
}
