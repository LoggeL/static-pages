// Kurze, rein gestische Reaktion. Die IK bekommt in jedem Bild eine frische
// Grundpose. Die Phase folgt dem Impuls, auch wenn die Hauptanimation innehält.
import { Euler, Quaternion } from "three";
import { smooth } from "../core/math.js";

const turn = new Euler(0, 0, 0, "YXZ"), rotation = new Quaternion();
const beat = (t, a, peak, b) => smooth((t - a) / (peak - a)) * smooth((b - t) / (b - peak));

export function armExpression(action, left, right, freeHand) {
  const t = action?.fumble;
  if (!(t > 0 && t < 1) || !left?.valid || !right?.valid) return;
  const strength = 0.10 + 0.90 * smooth(((action.strain ?? 0) - 0.05) / 0.75);
  const side = action.variant === 1 ? -1 : 1;
  const inhale = beat(t, 0, 0.23, 0.93) * strength;
  const startle = beat(t, 0.25, 0.41, 0.62) * strength;
  const catchUp = beat(t, 0.49, 0.69, 0.96) * strength;
  const shake = Math.sin(t * 31 + side) * beat(t, 0.18, 0.53, 0.91) * strength;

  // Die Schultern heben sich beim Einatmen. Der linke Ellbogen zuckt zuerst.
  left.shoulder.y += 0.028 * inhale + 0.025 * startle - 0.012 * catchUp;
  right.shoulder.y += 0.018 * inhale + 0.030 * beat(t, 0.32, 0.48, 0.74) * strength;
  left.pole.x -= 0.44 * startle - 0.18 * catchUp + 0.025 * shake;
  right.pole.x += 0.18 * inhale - 0.13 * catchUp;

  // Nur die freie Hand hebt sich ins Bild. Sie verfehlt den ersten Impuls,
  // dreht kurz nach außen und fängt sich etwas tiefer auf dem Rückweg.
  if (!freeHand) return;
  const rise = smooth(t / 0.40) * smooth((1 - t) / 0.37) * strength;
  const dip = beat(t, 0.39, 0.54, 0.73) * strength;
  const p = freeHand.position;
  p.x += 0.040 * rise - (0.092 + side * 0.020) * startle + 0.045 * catchUp + 0.005 * shake;
  p.y += 0.375 * rise + (0.034 - side * 0.018) * startle - 0.054 * dip + 0.006 * shake;
  p.z -= 0.258 * rise - 0.036 * dip + 0.020 * catchUp;
  turn.set(0.31 * startle - 0.22 * dip, side * (0.25 * rise - 0.15 * catchUp),
    side * (0.48 * startle - 0.22 * catchUp + 0.05 * shake));
  freeHand.quaternion.premultiply(rotation.setFromEuler(turn));
}
