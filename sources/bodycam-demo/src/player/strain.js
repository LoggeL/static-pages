// Kleine Unterbrechung der Animation. Die Phasenuhr läuft getrennt von den
// Schlüsselbildern. Beim Abbruch bleibt kein Timer außerhalb der Aktion übrig.
import { clamp01, smooth } from "../core/math.js";

export function beginGesture(action, player, random) {
  const stress = player.stress ?? 0;
  const fatigue = 1 - (player.stamina ?? 1);
  const hurt = clamp01((70 - (player.health ?? 100)) / 60);
  const strain = clamp01(stress + 0.3 * fatigue + 0.22 * hurt);
  action.strain = strain;
  action.fumble = 0;
  action.variant = random() < 0.5 ? 0 : 1;
  // Bei ruhiger Hand bleibt das Timing exakt gleich. Derselbe Startwert
  // liefert bei Wiederholungen dieselbe Folge von Gesten.
  const roll = random();
  if (roll >= smooth((strain - 0.29) / 0.53)) return;
  const frames = action.def.hand;
  const i = frames.findIndex(([, name]) => name === "pouch");
  if (i < 0 || frames[i + 1]?.[1] !== "pouch") return;
  action.stumble = {
    start: frames[i][0] + (frames[i + 1][0] - frames[i][0]) * 0.34,
    duration: 0.45 + 0.27 * strain + 0.08 * action.variant,
    elapsed: 0,
  };
}

export function advanceGesture(action, dt, events) {
  const beat = action.stumble;
  if (!beat || beat.elapsed >= beat.duration || action.t + dt <= beat.start) return dt;
  const pause = Math.min(beat.duration - beat.elapsed, dt - Math.max(0, beat.start - action.t));
  const before = action.fumble;
  beat.elapsed += pause;
  action.fumble = clamp01(beat.elapsed / beat.duration);
  if (!before) events.emit("player:startle", { strain: action.strain, variant: action.variant });
  if (before < 0.48 && action.fumble >= 0.48) events.emit("player:recover", {});
  return dt - pause;
}
