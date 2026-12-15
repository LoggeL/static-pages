// Steht ein Körper zwischen Kamera und Haus? Geprüft wird im Grundriss, ob er in die zur Kamera hin
// verlängerte Hausfläche ragt. Die Ansicht meldet nur die Himmelsrichtung, nicht die Neigung,
// deshalb gilt das für jede Blickhöhe.
import { distPolyPoly } from '../../../core/site.js';

function hull(points) {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const out = [];
    for (const p of list) {
      while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(pts), ...half(pts.reverse())];
}

// houseOutline: Grundriss-Punkte inklusive Dachüberstand und Außentreppe.
export function createOcclusion(houseOutline) {
  // reach: wie weit vor dem Haus ein Körper dieser Höhe noch Fassade verdecken kann
  return (ring, dirX, dirZ, reach) => {
    const len = Math.hypot(dirX, dirZ);
    if (len < 0.05) return false; // Blick senkrecht von oben
    const dx = (dirX / len) * reach, dz = (dirZ / len) * reach;
    const swept = hull([...houseOutline, ...houseOutline.map(([x, z]) => [x + dx, z + dz])]);
    return distPolyPoly(ring, swept) < 0.01;
  };
}
