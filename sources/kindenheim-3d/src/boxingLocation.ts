/** Paved forecourt in front of Triftstraße 3 in the local, metre-based village mesh. */
export const YARD = { x: -305.35, z: 175.25, heading: -Math.PI / 2 - 0.216 };

export function markBoxingYard(
  ctx: CanvasRenderingContext2D,
  toPx: (x: number, z: number) => [number, number],
  tractorX: number,
  tractorZ: number
): void {
  const [x, z] = toPx(YARD.x, YARD.z);
  const [tx, tz] = toPx(tractorX, tractorZ);
  const px = Math.max(12, Math.min(ctx.canvas.width - 12, x));
  let py = Math.max(12, Math.min(ctx.canvas.height - 12, z));
  if (Math.hypot(tx - px, tz - py) < 21) py = tz > 33 ? tz - 22 : tz + 22;
  // Keep the marker clear of the north indicator.
  if (px > ctx.canvas.width - 32) py = Math.max(py, 37);
  ctx.save();
  ctx.beginPath();
  ctx.arc(px, py, 8.6, 0, Math.PI * 2);
  ctx.fillStyle = '#9b3928';
  ctx.fill();
  ctx.strokeStyle = '#ffdf9a';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = '#fff6db';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 11px system-ui, sans-serif';
  ctx.fillText('J', px, py + 0.4);
  ctx.restore();
}
