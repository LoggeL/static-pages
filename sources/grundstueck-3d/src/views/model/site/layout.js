// Lageableitungen für das Geländemodell (ohne three.js). Grenzen, Straße und Eingänge kommen aus
// scene.json, der Platzierung und spec.js; hier stehen nur Gestaltungsmaße wie Ränder und Wegbreiten.
import { ptInPoly, distPtSeg } from '../../../core/site.js';

const xz = (p) => [p[0], p[2]];

export const bbox = (pts) => ({
  x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])),
  z0: Math.min(...pts.map((p) => p[1])), z1: Math.max(...pts.map((p) => p[1])),
});

export const rect = (x0, z0, x1, z1) => [[x0, z0], [x0, z1], [x1, z1], [x1, z0]];

export const ringSegments = (ring) => ring.map((p, i) => [p, ring[(i + 1) % ring.length]]);

export function distToPoly(p, poly) {
  if (ptInPoly(p, poly)) return 0;
  let m = Infinity;
  for (let i = 0; i < poly.length; i++) m = Math.min(m, distPtSeg(p, poly[i], poly[(i + 1) % poly.length]));
  return m;
}

// x(z) entlang eines Linienzugs, an den Enden linear fortgesetzt.
function xAlong(points) {
  const pts = [...points].sort((a, b) => a[1] - b[1]);
  return (z) => {
    let i = 0;
    while (i < pts.length - 2 && z > pts[i + 1][1]) i++;
    const a = pts[i], b = pts[i + 1];
    return a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
  };
}

export function deriveLayout({ cfg, placement, spec }) {
  const tf = placement.transform;
  const okff = placement.center[1];
  const L = spec.footprint.length, W = spec.footprint.width;
  const local = (lx, lz) => tf.toWorldXZ(lx, lz);
  const planUV = (u, v) => local(u - L / 2, v - W / 2);

  const boundary = (n) => cfg.boundaries.find((b) => b.name === `Flurstück ${n}`).corners.map(xz);
  const p213 = boundary(213), p214 = boundary(214), p215 = boundary(215);
  const neighbourLines = cfg.boundaries.flatMap((b) => b.lines || []).map((l) => l.map(xz));

  const own = bbox([...p213, ...p214, ...p215]);
  const patch = {
    x0: Math.floor(own.x0 - 12), x1: Math.ceil(own.x1 + 5.5),
    z0: Math.floor(own.z0 - 2), z1: Math.ceil(own.z1 + 11.5),
  };

  // Eckenfolge 214 in scene.json: 213/Garten, 213/Straße, Grenze/Straße, dann die Westgrenze zurück.
  const eastX = xAlong([p214[0], p214[1]]);
  const westX = xAlong(p214.slice(2));
  const streetZ = (x) => p214[2][1] + ((x - p214[2][0]) / (p214[1][0] - p214[2][0])) * (p214[1][1] - p214[2][1]);

  // Dautengasse: Nordkante = Straßenseiten von 214 und 213 plus Anschlusslinien, Südkante aus den Nachbarlinien.
  const east213 = p213.reduce((a, p) => (p[1] > 0 && p[0] > a[0] ? p : a), p214[1]);
  const linePoints = neighbourLines.flat();
  const unique = (pts) => pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.6);
  const north = unique([p214[2], p214[1], east213, ...linePoints
    .filter((p) => p[0] > east213[0] + 0.5 && p[0] < patch.x1 + 8 && p[1] > 9 && p[1] < 10.6)
    .sort((a, b) => a[0] - b[0])]);
  const south = unique(linePoints
    .filter((p) => p[0] > p214[2][0] - 0.5 && p[0] < patch.x1 + 8 && p[1] > 13.4 && p[1] < 15.6)
    .sort((a, b) => a[0] - b[0]));
  const street = [...north, ...south.slice().reverse()];

  // Haus: Loch im Gelände, knapp innerhalb der Außenwände, damit kein Spalt sichtbar wird.
  const inset = 0.07;
  const house = [[-L / 2 + inset, -W / 2 + inset], [L / 2 - inset, -W / 2 + inset],
    [L / 2 - inset, W / 2 - inset], [-L / 2 + inset, W / 2 - inset]].map(([a, b]) => local(a, b));

  const side = spec.entrance.side, garden = spec.entrance.garden, main = spec.entrance.main;
  const sideFoot = bbox(side.exteriorFootprintLocal.map(([a, b]) => local(a, b)));
  const gardenFoot = bbox(garden.exteriorFootprintLocal.map(([a, b]) => local(a, b)));
  const door = bbox([planUV(0, main.landing.v0), planUV(0, main.landing.v1)]);

  const levels = { okff, door: okff + main.sillY - 0.02 };

  const hofX = Math.max(placement.cornersXZ[2][0], placement.cornersXZ[3][0]);
  const gardenZ = Math.max(placement.cornersXZ[1][1], placement.cornersXZ[2][1]);
  const terraceRear = gardenFoot.z0 - 1.5;
  const streetMax = Math.max(streetZ(p214[2][0]), streetZ(p214[1][0])) + 0.3;

  const stairPad = rect(sideFoot.x0 - 0.25, sideFoot.z0 - 0.2, sideFoot.x1 + 0.22, streetMax);
  const doorPad = rect(door.x0 - 0.35, door.z0 - 0.7, door.x1 + 0.35, streetMax);
  const terrace = rect(patch.x0, terraceRear, hofX + 0.9, gardenZ + 0.6);
  const courtyard = rect(placement.center[0], terraceRear, eastX(0) + 0.8, streetMax);
  const forecourt = rect(patch.x0, placement.cornersXZ[0][1] - 0.6, placement.center[0], streetMax);

  // Sonst gilt das Messraster. Abgetragen wird nur knapp unter Stufen, Antrittsplatte und Schwelle.
  const planRect = (u0, v0, u1, v1) => [planUV(u0, v0), planUV(u0, v1), planUV(u1, v1), planUV(u1, v0)];
  const cut = (part, y, slope = 1) => ({ poly: planRect(part.u0, part.v0, part.u1, part.v1), y, slope });
  const pads = [
    cut(side.stair.bottomPad, okff + side.stair.bottomY - 0.02),
    ...side.stair.steps.map((s) => cut(s, okff + s.yTop - 0.05)),
    cut({ u0: -0.5, v0: main.landing.v0, u1: 0, v1: main.landing.v1 }, levels.door, 0.5),
    cut(garden.steps[0], okff + garden.steps[0].yTop - 0.04),
  ];

  const inside = (p, poly) => ptInPoly(p, poly);
  // Flächenart ohne Haus; surfaceAt lässt unter dem Haus ein Loch (null).
  const surfaceBelow = (x, z) => {
    const p = [x, z];
    if (inside(p, p214)) {
      if (inside(p, doorPad) || inside(p, stairPad) || inside(p, terrace)) return 'paving';
      if (inside(p, courtyard) || inside(p, forecourt)) return 'gravel';
      return 'lawn';
    }
    if (inside(p, street)) return 'asphalt';
    if (inside(p, p215)) return 'garden';
    if (inside(p, p213)) return 'land213';
    return 'land';
  };
  const surfaceAt = (x, z) => (inside([x, z], house) ? null : surfaceBelow(x, z));
  const surfaceSegments = [house, p213, p214, p215, street, doorPad, stairPad, terrace, courtyard, forecourt]
    .flatMap(ringSegments);

  return {
    patch, p213, p214, p215, neighbourLines, street, streetNorth: north, streetSouth: south,
    house, levels, pads, surfaceAt, surfaceBelow, surfaceSegments, eastX, westX, streetZ,
    door, sideFoot, gardenFoot, terraceRear, hofX, gardenZ,
    // Bereich, in dem das Raster fein bleibt (Haus und Eingänge)
    dense: { x0: -9, x1: 7, z0: -6, z1: 12 },
  };
}
