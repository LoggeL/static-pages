// Maßketten in Bildschirmkoordinaten (Schrift und Schrägstriche bleiben bei jedem Zoom gleich groß).

const f = (v) => v.toFixed(1);
// kaufmännisch runden (0,365 → 0,37), toFixed allein schwankt mit der Gleitkommadarstellung
export const fmt = (v) => (Math.round(v * 100 + 1e-6) / 100).toFixed(2).replace('.', ',');

// Eine Maßlinie von a nach b, um off px seitlich (positiv: rechts der Richtung a → b) abgesetzt.
export function dimension(a, b, off, text, out) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  if (len < 2) return;
  const vx = dx / len, vy = dy / len, nx = -vy, ny = vx, s = Math.sign(off) || 1;
  const p = [a[0] + nx * off, a[1] + ny * off], q = [b[0] + nx * off, b[1] + ny * off];
  let d = `M${f(p[0])} ${f(p[1])}L${f(q[0])} ${f(q[1])}`, ext = '', tick = '';
  for (const [from, at] of [[a, p], [b, q]]) {
    ext += `M${f(from[0] + nx * s * 5)} ${f(from[1] + ny * s * 5)}L${f(at[0] + nx * s * 5)} ${f(at[1] + ny * s * 5)}`;
    tick += `M${f(at[0] - (vx + nx) * 3.5)} ${f(at[1] - (vy + ny) * 3.5)}l${f((vx + nx) * 7)} ${f((vy + ny) * 7)}`;
  }
  out.svg += `<path class="dim-ext" d="${ext}"/><path class="dim" d="${d}"/><path class="dim-tick" d="${tick}"/>`;
  out.boxes.push([Math.min(p[0], q[0]) - 2, Math.min(p[1], q[1]) - 2, Math.abs(p[0] - q[0]) + 4, Math.abs(p[1] - q[1]) + 4]);
  const tw = text.length * 6.4;
  if (len < tw - 3) return;
  let deg = Math.atan2(vy, vx) * 180 / Math.PI;
  // senkrechte Maße immer von unten nach oben lesbar
  if (deg >= 89.5) deg -= 180; else if (deg < -90.5) deg += 180;
  const r = deg * Math.PI / 180;
  const x = (p[0] + q[0]) / 2 + Math.sin(r) * 7, y = (p[1] + q[1]) / 2 - Math.cos(r) * 7;
  out.svg += `<text class="dim-t" x="${f(x)}" y="${f(y)}" transform="rotate(${f(deg)} ${f(x)} ${f(y)})">${text}</text>`;
  const c = Math.abs(Math.cos(r)), sn = Math.abs(Math.sin(r));
  out.boxes.push([x - (tw * c + 12 * sn) / 2, y - (tw * sn + 12 * c) / 2, tw * c + 12 * sn, tw * sn + 12 * c]);
}
