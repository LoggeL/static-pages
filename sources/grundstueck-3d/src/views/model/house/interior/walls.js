// Innenwände mit Türöffnungen, Sockelleisten und aufgeschlagenen Türen.
// Jede Wand entsteht zweimal: in voller Höhe und auf CUT_HEIGHT geschnitten (mit dunkler Schnittfläche).
import { CUT_HEIGHT } from '../constants.js';

const JAMB = 0.045;   // Zargenbreite in der Öffnung
const PROUD = 0.012;  // Überstand der Zarge vor der Wandfläche
const LEAF = 0.04;    // Türblattstärke
const SKIRT_H = 0.065;
const SKIRT_T = 0.011;

// Rechnet im Wandsystem: a läuft an der Wand entlang, c quer dazu.
function wallFrame(part, w) {
  const along = w.axis === 'u';
  const rect = (a0, a1, c0, c1) => (along ? [a0, c0, a1, c1] : [c0, a0, c1, a1]);
  return {
    start: along ? w.u0 : w.v0,
    end: along ? w.u1 : w.v1,
    c0: along ? w.v0 : w.u0,
    c1: along ? w.v1 : w.u1,
    box(mat, a0, a1, c0, c1, y0, y1, r = 0) {
      const [u0, v0, u1, v1] = rect(a0, a1, c0, c1);
      part.box(mat, u0, v0, u1, v1, y0, y1, r);
    },
    cyl(mat, a, c, y, a2, c2, y2, r) {
      part.cyl(mat, along ? [a, c, y] : [c, a, y], along ? [a2, c2, y2] : [c2, a2, y2], r, r, 8);
    },
  };
}

// Wandstück mit Sockelleisten; bei Schnitt liegt eine dünne Schnittfläche obenauf.
function segment(f, a0, a1, y0, y1, cut) {
  if (a1 - a0 < 0.004) return;
  f.box('plasterInner', a0, a1, f.c0, f.c1, y0, cut ? y1 - 0.008 : y1);
  if (cut) f.box('wallCut', a0, a1, f.c0, f.c1, y1 - 0.008, y1);
}

function skirting(f, a0, a1, y) {
  if (a1 - a0 < 0.02) return;
  f.box('windowFrame', a0, a1, f.c0 - SKIRT_T, f.c0, y, y + SKIRT_H);
  f.box('windowFrame', a0, a1, f.c1, f.c1 + SKIRT_T, y, y + SKIRT_H);
}

function door(f, o, floor, cut) {
  const top = floor + o.height;
  const limit = cut ? floor + CUT_HEIGHT : top;
  const c0 = f.c0 - PROUD;
  const c1 = f.c1 + PROUD;
  // Zargenpfosten
  for (const [a0, a1] of [[o.s0, o.s0 + JAMB], [o.s1 - JAMB, o.s1]]) {
    f.box('windowFrame', a0, a1, c0, c1, floor, cut ? limit - 0.008 : limit, 0.003);
    if (cut) f.box('wallCut', a0, a1, c0, c1, limit - 0.008, limit + 0.001);
  }
  if (!cut) f.box('windowFrame', o.s0 + JAMB, o.s1 - JAMB, c0, c1, top - JAMB, top, 0.003);

  // Türblatt steht offen (90°), Anschlag und Richtung wie in der 2D-Zeichnung
  const atEnd = o.swing.endsWith('right');
  const toNeg = o.swing.startsWith('in-neg');
  const hinge = atEnd ? o.s1 - JAMB : o.s0 + JAMB;
  const dir = atEnd ? -1 : 1;
  const face = toNeg ? f.c0 : f.c1;
  const sign = toNeg ? -1 : 1;
  const leafLen = o.s1 - o.s0 - 2 * JAMB - 0.006;
  const a0 = Math.min(hinge, hinge + dir * LEAF);
  const a1 = Math.max(hinge, hinge + dir * LEAF);
  const cFrom = Math.min(face, face + sign * leafLen);
  const cTo = Math.max(face, face + sign * leafLen);
  const leafTop = cut ? limit : top - JAMB - 0.006;
  f.box('doorWood', a0, a1, cFrom, cTo, floor + 0.01, cut ? leafTop - 0.008 : leafTop, 0.004);
  if (cut) f.box('wallCut', a0, a1, cFrom, cTo, leafTop - 0.008, leafTop);

  // Drückergarnitur auf beiden Seiten nahe der freien Kante
  const cHandle = face + sign * (leafLen - 0.075);
  const y = floor + 1.05;
  for (const [surface, out] of [[a0, -1], [a1, 1]]) {
    const aGrip = surface + out * 0.045;
    f.cyl('zinc', surface, cHandle, y, aGrip, cHandle, y, 0.009);
    f.cyl('zinc', aGrip, cHandle + sign * 0.008, y, aGrip, cHandle - sign * 0.11, y, 0.009);
    f.box('zinc', surface - 0.004, surface + 0.004, cHandle - 0.024, cHandle + 0.024, y - 0.024, y + 0.024, 0.008);
  }
  // Bänder
  for (const h of [0.25, 1.0, 1.82]) {
    if (cut && h > CUT_HEIGHT - 0.1) continue;
    const c = face - sign * 0.006;
    f.cyl('zinc', hinge, c, floor + h, hinge, c, floor + h + 0.09, 0.008);
  }
}

export function buildWalls(builder, spec) {
  for (const key of ['eg', 'og']) {
    const level = spec.levels[key];
    const floor = level.yFloor;
    for (const w of level.walls.filter((x) => !x.ext)) {
      const openings = level.openings.filter((o) => o.wallId === w.id).sort((a, b) => a.s0 - b.s0);
      for (const cut of [false, true]) {
        const f = wallFrame(builder.at(key, cut ? 'wallsCut' : 'walls'), w);
        const top = cut ? floor + CUT_HEIGHT : level.yCeiling;
        let cursor = f.start;
        for (const o of [...openings, null]) {
          const end = o ? o.s0 : f.end;
          segment(f, cursor, end, floor, top, cut);
          skirting(f, cursor, end, floor);
          if (!o) break;
          if (!cut) segment(f, o.s0, o.s1, floor + o.height, top, false);
          door(f, o, floor, cut);
          cursor = o.s1;
        }
      }
    }
  }
}
