/** The workshop chart and the kit box share the actual drive geometry. */
import { BELT_PATH, WHEELS } from '../timing/dims';

export function drawDrive(c: CanvasRenderingContext2D, x: number, y: number, scale: number, dark = false): void {
  c.save();
  c.translate(x, y);
  c.scale(scale, -scale);
  c.lineWidth = 0.008;
  c.lineJoin = 'round';
  c.strokeStyle = dark ? '#ffb536' : '#203249';
  c.beginPath();
  for (let i = 0; i < 360; i++) {
    const p = BELT_PATH.at((i / 360) * BELT_PATH.length);
    c.lineTo(p.x, p.y);
  }
  c.closePath();
  c.stroke();

  const disk = (x: number, y: number, r: number, color: string): void => {
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
    c.fillStyle = color;
    c.fill();
  };
  const rim = dark ? '#d4e5f4' : '#456079';
  const face = dark ? '#19314c' : '#d4dee5';
  for (const w of WHEELS) {
    disk(w.x, w.y, w.r - 0.004, rim);
    disk(w.x, w.y, w.r - 0.008, face);
    disk(w.x, w.y, w.r * 0.29, rim);
    if (!w.teeth) continue;
    for (let k = 0; k < 6; k++) {
      const t = (k / 6) * Math.PI * 2;
      disk(w.x + Math.cos(t) * w.r * 0.54, w.y + Math.sin(t) * w.r * 0.54, w.r * 0.12, rim);
    }
  }
  c.restore();
}
