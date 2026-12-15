// Alles, was auf dem Gelände steht: Sandsteinsockel, Haustürschwelle, Außentreppe mit Podest und
// Geländer am Hof, Gartenstufe. Die Unterkanten folgen dem Gelände (setGround).
import * as THREE from 'three';
import { createBuilder } from './builder.js';
import { FRONT_DOOR } from './openings.js';

const SAMPLE = 0.25;       // Abstand der Geländeproben entlang der Fassade
const EMBED = 0.2;         // Sockel bindet so tief ins Gelände ein
const BAND_H = 0.08;       // Sockelgesims
const RAIL_SPACING = 0.112;

// Stützstellen des Sockels entlang einer Fassade
export function plinthMarks(s0, s1) {
  return [s0, ...Array.from({ length: Math.ceil((s1 - s0) / SAMPLE) - 1 }, (_, i) => s0 + (i + 1) * SAMPLE), s1];
}

export function buildPlinth({ layout, materials, ground }) {
  const group = new THREE.Group();
  group.name = 'sockel';
  const b = createBuilder();
  const { L, W, T, halfL, frames, spec } = layout;
  const cut = spec.entrance.main.plinthCutout;
  const step = spec.entrance.main.thresholdStep;
  const bottomAt = (frame, s) => {
    const [x, , z] = frame.map(s, 0, -0.06);
    return Math.min(ground(x, z) - EMBED, -0.3);
  };

  for (const [side, s0, s1] of [['east', 0, L], ['west', 0, L], ['south', T, W - T], ['north', T, W - T]]) {
    const frame = frames[side];
    const at = frame.map;
    const notch = side === 'south' ? [cut.v0, cut.v1] : null;
    const long = side === 'east' || side === 'west';
    const marks = [...plinthMarks(s0, s1), ...(notch || []), ...(long ? [T, L - T] : [])];
    const cuts = [...new Set(marks.map((s) => +s.toFixed(4)))].sort((a, c) => a - c);
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i];
      const c = cuts[i + 1];
      const inNotch = notch && a >= notch[0] - 1e-4 && c <= notch[1] + 1e-4;
      const top = inNotch ? step.yBottom : 0;
      const ba = Math.min(bottomAt(frame, a), top);
      const bc = Math.min(bottomAt(frame, c), top);
      if (ba >= top && bc >= top) continue;
      b.face('stonePlinth', [at(a, ba, 0), at(c, bc, 0), at(c, top, 0), at(a, top, 0)], frame.out);
      // Innenfläche nur außerhalb des Eckverbands, sonst flimmert ihre Kante in der Giebelfassade
      if (!long || (a >= T - 1e-4 && c <= L - T + 1e-4)) {
        b.face('plasterInner', [at(a, ba, T), at(c, bc, T), at(c, top, T), at(a, top, T)], frame.tDir);
      }
      if (!inNotch) b.face('wallCut', [at(a, 0, 0), at(c, 0, 0), at(c, 0, T), at(a, 0, T)], [0, 1, 0]);
    }
    if (notch) {
      for (const [s, dir] of [[notch[0], 1], [notch[1], -1]]) {
        const low = Math.min(bottomAt(frame, s), step.yBottom);
        b.face('stonePlinth', [at(s, low, 0), at(s, low, FRONT_DOOR.depth), at(s, 0, FRONT_DOOR.depth), at(s, 0, 0)], [0, 0, dir]);
        b.face('plasterInner', [at(s, low, FRONT_DOOR.depth), at(s, low, T), at(s, 0, T), at(s, 0, FRONT_DOOR.depth)], [0, 0, dir]);
      }
    }
    // Stirnflächen der langen Wände gehören zur Giebelansicht
    if (side === 'east' || side === 'west') {
      for (const [s, dir] of [[0, -1], [L, 1]]) {
        const gable = dir < 0 ? frames.south : frames.north;
        const zOuter = at(s, 0, 0)[2];
        const zInner = at(s, 0, T)[2];
        const low = (z) => bottomAt(gable, z + layout.halfW);
        const x = dir * halfL;
        b.face('stonePlinth', [[x, low(zOuter), zOuter], [x, low(zInner), zInner], [x, 0, zInner], [x, 0, zOuter]], [dir, 0, 0]);
      }
    }
  }

  // Abgesetztes Gesims als Schattenkante zum Putz. An der Grenze nichts, dort endet alles bündig.
  const band = (side, proud, from, to) => {
    const map = frames[side].map;
    b.prism('sandstone', [[-proud, -BAND_H], [-proud, -0.016], [0, 0], [0, -BAND_H]], (t, y, s) => map(s, y, t), from, to);
  };
  band('east', 0.034, -0.018, L + 0.018);
  band('north', 0.018, 0, W);
  band('south', 0.018, 0, cut.v0 - FRONT_DOOR.jamb);
  band('south', 0.018, cut.v1 + FRONT_DOOR.jamb, W);

  b.build(materials, group);
  return group;
}

// Stufe oder Podest: Sandsteinplatte mit Überstand auf massivem Unterbau bis ins Gelände
function block(b, ground, { x0, x1, z0, z1, top, nose = {}, slab = 0.065 }) {
  const probes = [];
  for (const x of [x0, (x0 + x1) / 2, x1]) for (const z of [z0 + 0.02, z1]) probes.push(ground(x, z));
  const bottom = Math.min(Math.min(...probes) - 0.12, top - slab - 0.12);
  b.box('stonePlinth', [x0, bottom, z0], [x1, top - slab, z1]);
  b.box('sandstone', [x0 - (nose.x0 || 0), top - slab, z0 - (nose.z0 || 0)], [x1 + (nose.x1 || 0), top, z1 + (nose.z1 || 0)]);
}

function railing(b, { from, to, base, surface, height, detail }) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const at = (t, y) => [from[0] + (to[0] - from[0]) * t, y, from[1] + (to[1] - from[1]) * t];
  b.rod('steel', at(0, base(0) + height), at(1, base(1) + height), 0.025, 10);
  b.rod('steel', at(0, base(0) + 0.1), at(1, base(1) + 0.1), 0.012, 6);
  const count = Math.ceil(length / (detail ? RAIL_SPACING : RAIL_SPACING * 2));
  for (let i = 1; i < count; i++) {
    const t = i / count;
    b.rod('steel', at(t, base(t) + 0.1), at(t, base(t) + height - 0.02), 0.0085, detail ? 6 : 4);
  }
  const fields = Math.max(1, Math.ceil(length / 0.9));
  const inset = 0.022 / length;
  for (let i = 0; i <= fields; i++) {
    const t = Math.min(1 - inset, Math.max(inset, i / fields));
    const [x, , z] = at(t, 0);
    const foot = surface(t);
    b.box('steel', [x - 0.02, foot, z - 0.02], [x + 0.02, base(t) + height, z + 0.02]);
    b.box('steel', [x - 0.045, foot, z - 0.045], [x + 0.045, foot + 0.012, z + 0.045]);
  }
}

export function buildAccess({ layout, materials, ground, quality }) {
  const group = new THREE.Group();
  group.name = 'zugaenge';
  const { halfL, halfW, spec } = layout;
  const { main, side, garden } = spec.entrance;
  const X = (u) => u - halfL;
  const Z = (v) => v - halfW;
  const sub = (name) => {
    const g = new THREE.Group();
    g.name = name;
    group.add(g);
    return g;
  };

  // Schwelle der Split-Level-Haustür, bündig in der Laibung
  let b = createBuilder();
  const t = main.thresholdStep;
  b.box('sandstone', [X(t.u0), t.yBottom, Z(t.v0)], [X(t.u1), t.yTop, Z(t.v1)]);
  b.build(materials, sub('eingangsschwelle'));

  // Außentreppe parallel zur Hofwand
  b = createBuilder();
  const nose = 0.025;
  for (const s of side.stair.steps) {
    block(b, ground, { x0: X(s.u0), x1: X(s.u1), z0: Z(s.v0), z1: Z(s.v1), top: s.yTop, nose: { x0: nose, z1: 0.018 } });
  }
  const land = side.landing;
  block(b, ground, { x0: X(land.u0), x1: X(land.u1), z0: Z(land.v0), z1: Z(land.v1), top: land.yTop, nose: { x0: nose, x1: 0.018, z1: 0.018 } });
  const pad = side.stair.bottomPad;
  block(b, ground, { x0: X(pad.u0), x1: X(pad.u1), z0: Z(pad.v0), z1: Z(pad.v1), top: pad.yTop, nose: { x0: 0.012, z1: 0.012 } });
  b.build(materials, sub('aussentreppe-hof'));

  // Stahlgeländer: waagerecht am Podest, am Lauf parallel zu den Stufenvorderkanten
  b = createBuilder();
  const detail = quality !== 'low';
  const { riseM, treadM, bottomY, steps } = side.stair;
  const flightU0 = side.stair.box.u0;
  const nosing = (u) => Math.min(land.yTop, bottomY + riseM + (u - flightU0) * (riseM / treadM));
  const tread = (u) => steps.find((s) => u >= s.u0 && u <= s.u1)?.yTop ?? land.yTop;
  for (const seg of side.railingSegments) {
    const sloped = seg.kind === 'sloped-guardrail';
    const uAt = (k) => seg.u0 + (seg.u1 - seg.u0) * k;
    railing(b, {
      from: [X(seg.u0), Z(seg.v0 + (seg.v0 === land.v0 ? 0.04 : 0))],
      to: [X(seg.u1), Z(seg.v1)],
      base: sloped ? (k) => nosing(uAt(k)) : () => seg.y0,
      surface: sloped ? (k) => tread(uAt(k)) : () => seg.y0,
      height: seg.heightM,
      detail,
    });
  }
  b.build(materials, sub('gelaender-hof'));

  // Gartenstufe
  b = createBuilder();
  const g = garden.steps[0];
  block(b, ground, { x0: X(g.u0), x1: X(g.u1) - 0.015, z0: Z(g.v0) + 0.015, z1: Z(g.v1) - 0.015, top: g.yTop, nose: { x1: 0.015, z0: 0.015, z1: 0.015 } });
  b.build(materials, sub('gartenstufe'));
  return group;
}
