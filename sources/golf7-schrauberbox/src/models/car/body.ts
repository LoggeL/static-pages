/** The painted shell: side and end panels, openings, shut lines, hood, greenhouse and glass. */
import * as THREE from 'three';
import { CAR } from '../../core/layout';
import { clamp, curve, lerp, range } from './math';
import type { CarMaterials } from './materials';
import {
  ARCH,
  FRONT_JOINT,
  U_MAX,
  U_MIN,
  beltEdgeY,
  cowlPolygon,
  cowlZ,
  ghColumns,
  ghPoint,
  ghRows,
  onSkin,
  patchColumns,
  rearWindowPoint,
  roofEndPoint,
  roofPoint,
  skinBottom,
  skinColumns,
  skinNormal,
  skinPoint,
  skinRows,
  skinTop,
  topY,
  uAtX,
  uAtZ,
  windscreenPoint,
} from './shape';
import { inset, outline, rounded, strip, tessellate, walls, type P2, type Poly, type SurfaceFn } from './surface';
import { topPanel } from './top';
import { addOptics } from './optics';
import { addPair, add, Batch, merge, tubeGeo, vec } from './util';

// ---------------------------------------------------------------------------
// Skin helpers
// ---------------------------------------------------------------------------

const columns = skinColumns();

export interface SkinCut {
  only?: Poly[];
  holes?: Poly[];
  offset?: number;
}

export function skinPanel(cut: SkinCut): THREE.BufferGeometry {
  let cols = columns;
  if (cut.only) {
    const lo = Math.min(...cut.only.flatMap((p) => p.map((q) => q[0])));
    const hi = Math.max(...cut.only.flatMap((p) => p.map((q) => q[0])));
    let a = 0;
    while (a < cols.length - 1 && cols[a + 1] <= lo) a++;
    let b = cols.length - 1;
    while (b > 0 && cols[b - 1] >= hi) b--;
    cols = cols.slice(a, Math.max(a + 2, b + 1));
  }
  return tessellate({ columns: cols, rows: skinRows, point: skinPoint, sign: -1, ...cut });
}

const skinWalls = (poly: Poly, from: number, to: number): THREE.BufferGeometry =>
  walls(skinPoint, poly, from, to, -1);

/** (z, y) side view points to (u, y). */
const side = (points: P2[]): P2[] => points.map(([z, y]) => [uAtZ(z, y), y]);
/** (x, y) front view points to (u, y). */
const front = (points: P2[]): P2[] => points.map(([x, y]) => [uAtX(x, y), y]);

const CENTRE_FRONT = U_MAX + 0.06;
const CENTRE_REAR = U_MIN - 0.06;

// ---------------------------------------------------------------------------
// Openings of the nose (right half described with positive x)
// ---------------------------------------------------------------------------

// Outlines traced from photos of the car (front view coordinates, right half mirrored).
const LAMP_UPPER: P2[] = [
  [0.455, 0.744],
  [0.49, 0.763],
  [0.575, 0.804],
  [0.68, 0.84],
  [0.728, 0.842],
];

export const HEADLIGHT: Poly = rounded(
  front([
    ...LAMP_UPPER,
    [0.75, 0.81],
    [0.753, 0.757],
    [0.743, 0.718],
    [0.702, 0.69],
    [0.64, 0.668],
    [0.565, 0.655],
    [0.495, 0.655],
    [0.425, 0.661],
  ]),
  0.008,
);

const GRILLE_TOP = 0.741;
const GRILLE_BOTTOM = 0.662;
export const GRILLE: Poly = [
  [uAtX(0.418, GRILLE_BOTTOM), GRILLE_BOTTOM + 0.002],
  [uAtX(0.2, GRILLE_BOTTOM), GRILLE_BOTTOM],
  [CENTRE_FRONT, GRILLE_BOTTOM],
  [CENTRE_FRONT, GRILLE_TOP],
  [uAtX(0.2, GRILLE_TOP), GRILLE_TOP],
  [uAtX(0.445, GRILLE_TOP), GRILLE_TOP - 0.001],
];

const LOWER_GRILLE: Poly = rounded(
  [
    [uAtX(0.548, 0.45), 0.45],
    [uAtX(0.3, 0.444), 0.444],
    [CENTRE_FRONT, 0.444],
    [CENTRE_FRONT, 0.279],
    [uAtX(0.3, 0.28), 0.28],
    [uAtX(0.474, 0.287), 0.287],
  ],
  0.016,
);

const FOG: Poly = rounded(
  front([
    [0.594, 0.446],
    [0.686, 0.469],
    [0.79, 0.491],
    [0.78, 0.307],
    [0.699, 0.297],
    [0.549, 0.29],
  ]),
  0.012,
);

/** Tail lamp in skin coordinates (u, y): it runs from the side around the corner onto the tailgate. */
const TAILLIGHT: Poly = rounded(
  [
    [-1.783, 0.826],
    [-1.843, 0.888],
    [-1.88, 0.95],
    [-1.919, 0.986],
    [-2.087, 0.978],
    [-2.184, 0.973],
    [-2.294, 0.961],
    [-2.32, 0.954],
    [-2.399, 0.89],
    [-2.392, 0.867],
    [-2.323, 0.855],
    [-2.247, 0.834],
    [-2.168, 0.819],
    [-2.035, 0.816],
    [-1.932, 0.822],
    [-1.863, 0.826],
  ],
  0.008,
);

/** Recess in the quarter panel for the outer lamp's carrier and plug. */
const LAMP_POCKET = rounded([
  [-1.872, 0.849], [-1.922, 0.949], [-2.058, 0.949], [-2.091, 0.846],
], 0.019);

// ---------------------------------------------------------------------------
// Shut lines and panel partition
// ---------------------------------------------------------------------------

const hoodEdgeX = curve([
  [0.7, 0.754],
  [1.0, 0.757],
  [1.4, 0.749],
  [1.65, 0.735],
  [1.77, 0.726],
  [1.92, 0.712],
  [2.0, 0.65],
  [2.1, 0.52],
]);

/** u from which on the hood reaches over the front face. */
const HOOD_CORNER = (() => {
  const p = new THREE.Vector3();
  for (let u = FRONT_JOINT; u < U_MAX; u += 0.004) {
    skinPoint(u, skinTop(u), p);
    if (p.x < hoodEdgeX(p.z)) return u;
  }
  return U_MAX - 0.4;
})();

/** Front edge of the hood: along the upper outline of the headlamps and the top of the grille. */
const hoodFrontY = curve([
  [HOOD_CORNER, skinTop(HOOD_CORNER) - 0.006],
  ...[...LAMP_UPPER]
    .reverse()
    .map(([x, y]): P2 => [uAtX(x, y), y + 0.005])
    .filter(([u]) => u > HOOD_CORNER + 0.02),
  [uAtX(0.42, 0.746), 0.746],
  [U_MAX, 0.746],
]);

/** Everything above the hood's front edge, lowered by `extra`, from u = from to the centre line. */
function frontStrip(extra: number, from: number): Poly {
  const pts: P2[] = range(from, U_MAX, 0.025).map((u) => [u, Math.min(hoodFrontY(u), skinTop(u) - 0.004) - extra]);
  pts.push([CENTRE_FRONT, hoodFrontY(U_MAX) - extra], [CENTRE_FRONT, 1.3], [from, 1.3]);
  return pts;
}

const doorFront: P2[] = side([
  [0.79, 1.03],
  [0.797, 0.94],
  [0.826, 0.867],
  [0.836, 0.8],
  [0.858, 0.734],
  [0.882, 0.56],
  [0.88, 0.44],
  [0.866, 0.355],
  [0.826, 0.3],
]);
const pillarB: P2[] = side([
  [-0.368, 1.03],
  [-0.33, 0.905],
  [-0.312, 0.826],
  [-0.29, 0.655],
  [-0.27, 0.484],
  [-0.251, 0.31],
]);
const doorRear: P2[] = side([
  [-1.416, 1.06],
  [-1.396, 1.027],
  [-1.345, 0.962],
  [-1.294, 0.906],
  [-1.216, 0.812],
  [-1.111, 0.692],
  [-0.993, 0.555],
  [-0.89, 0.43],
  [-0.832, 0.362],
  [-0.8, 0.325],
]);
const sillLine: P2[] = side([
  [0.826, 0.3],
  [-0.251, 0.31],
  [-0.8, 0.325],
]);
/** joint between front wing and bumper: from the lamp's outer corner back to the arch */
const frontSeam: P2[] = [
  [uAtX(0.75, 0.752), 0.752],
  [uAtZ(1.9, 0.708), 0.708],
  [1.78, 0.668],
  [1.66, 0.645],
  [1.56, 0.632],
  [1.5, 0.62],
];
const rearSeam: P2[] = [
  [-1.79, 0.826],
  ...side([
    [-1.74, 0.77],
    [-1.69, 0.705],
    [-1.635, 0.64],
    [-1.59, 0.58],
  ]),
];

/** Shut line of the tailgate: down the pillar, around the outer lamp, along the load sill. */
const TAILGATE_UPPER: P2[] = [
  [-1.949, 1.2],
  [-1.949, 1.068],
  [-1.947, 1.031],
  [-1.934, 1.002],
  [-1.919, 0.988],
  [-2.087, 0.978],
];
const TAILGATE_SPLIT: P2[] = [
  [-2.099, 0.945],
  [-2.128, 0.895],
  [-2.15, 0.816],
];
const TAILGATE_LOWER: P2[] = [
  [-2.149, 0.79],
  [-2.155, 0.718],
  [-2.181, 0.681],
  [-2.216, 0.656],
  [-2.252, 0.648],
  [-2.343, 0.647],
  [-2.481, 0.648],
  [CENTRE_REAR, 0.653],
];
const tailgateLine: P2[] = [...TAILGATE_UPPER, ...TAILGATE_SPLIT, ...TAILGATE_LOWER];

const GAP = 0.0036;
const skinGaps: Poly[] = [
  ...strip(doorFront, GAP),
  ...strip(pillarB, GAP),
  ...strip(doorRear, GAP),
  ...strip(sillLine, GAP),
  ...strip(frontSeam, 0.005),
  ...strip(rearSeam, 0.0036),
  ...strip(tailgateLine, GAP),
];

/** slanted flap on the right rear quarter (z, y) */
const FUEL_FLAP: P2[] = [
  [-1.654, 0.973],
  [-1.636, 0.987],
  [-1.601, 0.99],
  [-1.548, 0.988],
  [-1.495, 0.983],
  [-1.463, 0.976],
  [-1.436, 0.956],
  [-1.402, 0.921],
  [-1.389, 0.896],
  [-1.386, 0.878],
  [-1.396, 0.862],
  [-1.418, 0.856],
  [-1.487, 0.858],
  [-1.549, 0.862],
  [-1.579, 0.871],
  [-1.601, 0.89],
  [-1.624, 0.918],
  [-1.649, 0.952],
];

// panels as polygons in (u, y); neighbours share their border
export const doorFrontPanel: Poly = [...doorFront, ...[...sillLine.slice(0, 2)], ...[...pillarB].reverse()];
export const doorRearPanel: Poly = [...pillarB, ...[...sillLine.slice(1)], ...[...doorRear].reverse()];
const frontFenderPanel: Poly = [
  [frontSeam[0][0], 1.3],
  [uAtZ(0.79, 1.03), 1.3],
  ...doorFront,
  [uAtZ(0.826, 0.3), 0],
  [uAtZ(1.5, 0.62), 0],
  ...[...frontSeam].reverse(),
];
const frontBumperPanel: Poly = [
  [frontSeam[0][0], 1.3],
  ...frontSeam,
  [uAtZ(1.5, 0.62), 0],
  [CENTRE_FRONT, 0],
  [CENTRE_FRONT, 1.3],
];
const sillPanel: Poly = [...sillLine, [uAtZ(-0.8, 0.325), 0], [uAtZ(0.826, 0.3), 0]];
/** lower edge of the outer tail lamp, from the split back to its tip */
const UNDER_LAMP: P2[] = [
  [-2.035, 0.816],
  [-1.932, 0.822],
  [-1.863, 0.826],
];
const rearArchEnd = rearSeam[rearSeam.length - 1];
const quarterPanel: Poly = [
  [uAtZ(-1.416, 1.06), 1.3],
  ...doorRear,
  [uAtZ(-0.8, 0.325), 0],
  [rearArchEnd[0], 0],
  ...[...rearSeam].reverse(),
  ...[...UNDER_LAMP].reverse(),
  ...[...TAILGATE_SPLIT].reverse(),
  ...[...TAILGATE_UPPER].reverse(),
];
const rearBumperPanel: Poly = [
  ...rearSeam,
  [rearArchEnd[0], 0],
  [CENTRE_REAR, 0],
  ...[...TAILGATE_LOWER].reverse(),
  TAILGATE_SPLIT[TAILGATE_SPLIT.length - 1],
  ...UNDER_LAMP,
];
const tailgatePanel: Poly = [...tailgateLine, [CENTRE_REAR, 1.3]];

// ---------------------------------------------------------------------------
// Shell
// ---------------------------------------------------------------------------

export function buildShell(m: CarMaterials): THREE.Group {
  const shell = new THREE.Group();
  shell.name = 'car.shell';

  const openings: Poly[] = [HEADLIGHT, GRILLE, LOWER_GRILLE, FOG, frontStrip(0.0065, HOOD_CORNER - 0.004)];
  const holes = [...skinGaps, ...openings];
  const flap = outline(side(FUEL_FLAP), 0.0045);

  const panels: [string, Poly][] = [
    ['frontBumper', frontBumperPanel],
    ['frontFender', frontFenderPanel],
    ['doorFront', doorFrontPanel],
    ['doorRear', doorRearPanel],
    ['sill', sillPanel],
    ['quarter', quarterPanel],
    ['rearBumper', rearBumperPanel],
    ['tailgate', tailgatePanel],
  ];
  for (const [name, poly] of panels) {
    if (name === 'quarter') {
      // the fuel flap sits on the right side only
      const quarterHoles = [...holes, LAMP_POCKET];
      addPair(shell, skinPanel({ only: [poly], holes: quarterHoles }), m.paint, name, 'left');
      addPair(shell, skinPanel({ only: [poly], holes: [...quarterHoles, side(FUEL_FLAP), ...flap] }), m.paint, name, 'right');
      addPair(shell, skinPanel({ only: [side(FUEL_FLAP)], holes: flap }), m.paint, 'fuelDoor', 'right');
      addPair(shell, skinPanel({ only: [side(FUEL_FLAP)], holes: flap, offset: -0.004 }), m.innerPaint, 'fuelDoorBack', 'right');
      addPair(shell, skinWalls(side(FUEL_FLAP), -0.005, -0.075), m.blackTrim, 'fuelWell', 'right');
      addPair(shell, skinPanel({ only: [side(FUEL_FLAP)], offset: -0.075 }), m.blackTrim, 'fuelWellBack', 'right');
      continue;
    }
    addPair(shell, skinPanel({ only: [poly], holes }), m.paint, name);
  }

  // dark ground visible through the gaps
  const backing = [
    ...strip(doorFront, 0.022),
    ...strip(pillarB, 0.022),
    ...strip(doorRear, 0.022),
    ...strip(sillLine, 0.022),
    ...strip(rearSeam, 0.012),
    ...strip(tailgateLine, 0.022),
  ];
  addPair(shell, skinPanel({ only: strip(frontSeam, 0.018), offset: -0.009, holes: openings }), m.seam, 'frontSeam');
  addPair(shell, skinPanel({ only: backing, offset: -0.009, holes: openings }), m.seam, 'gaps');
  addPair(shell, skinPanel({ only: outline(side(FUEL_FLAP), 0.016), offset: -0.007 }), m.seam, 'flapGap', 'right');
  // lower line between hood and bumper
  const hoodLine = strip(
    range(HOOD_CORNER, U_MAX, 0.025).map((u) => [u, Math.min(hoodFrontY(u), skinTop(u) - 0.004) - 0.003] as P2),
    0.012,
  );
  addPair(shell, skinPanel({ only: hoodLine, offset: -0.012, holes: [HEADLIGHT] }), m.gap, 'hoodLine');

  buildTopFixed(shell, m);
  buildNose(shell, m);
  buildTail(shell, m);
  buildArches(shell, m);
  buildGreenhouse(shell, m);
  return shell;
}

// ---------------------------------------------------------------------------
// Fender tops, cowl and the hood
// ---------------------------------------------------------------------------

function hoodPolygon(grow: number, back: number): Poly {
  const pts: P2[] = [];
  const xEnd = hoodEdgeX(0.7) + grow;
  for (const x of range(-0.02, xEnd, 0.06)) pts.push([cowlZ(x) + back, x]);
  for (const z of [0.9, 1.05, 1.2, 1.35, 1.5, 1.62, 1.72, 1.8, 1.87, 1.94, 2.0, 2.05, 2.1]) {
    if (z > pts[pts.length - 1][0] + 0.03) pts.push([z, hoodEdgeX(z) + grow]);
  }
  pts.push([2.4, 0.4], [2.4, -0.02]);
  return pts;
}

/** distance from the windscreen base to the rear edge of the hood */
const SCUTTLE = 0.062;
const HOOD_TOP = hoodPolygon(0, SCUTTLE);
const HOOD_CUT = hoodPolygon(0.0058, SCUTTLE - 0.007);

/** recesses in the scuttle panel above the coolant expansion tank (right) and the battery (left) */
const tankRecess: Poly = rounded(
  [
    [0.8, 0.34],
    [1.2, 0.34],
    [1.2, 0.57],
    [0.8, 0.57],
  ],
  0.05,
);
const batteryRecess: Poly = rounded(
  [
    [0.86, 0.29],
    [1.2, 0.29],
    [1.2, 0.6],
    [0.86, 0.6],
  ],
  0.04,
);

/** Closes the scuttle recesses while the hood is shut, so nobody looks into the engine bay. */
export function buildScuttleInfill(m: CarMaterials): THREE.Group {
  const group = new THREE.Group();
  group.name = 'car.scuttleInfill';
  const scuttle = cowlPolygon(SCUTTLE - 0.007, -0.02, 0.8);
  const outside = [cowlPolygon(-0.004), HOOD_CUT];
  for (const [recess, side] of [
    [tankRecess, 'right'],
    [batteryRecess, 'left'],
  ] as const) {
    // where recess and scuttle panel overlap
    addPair(group, topPanel({ only: [recess], holes: [...outside, ...outsideOf(scuttle)] }), m.blackTrim, 'infill', side);
    // and the dark backing of the shut line along the hood's rear edge
    const backing = topPanel({ only: [recess], holes: [cowlPolygon(-0.03), ...outsideOf(cowlPolygon(SCUTTLE, -0.02, 0.8))], offset: -0.012 });
    addPair(group, backing, m.gap, 'infillGap', side);
  }
  return group;
}

/** Everything in (z, x) that is not inside the scuttle strip, as polygons. */
function outsideOf(scuttle: Poly): Poly[] {
  const back = scuttle.slice(0, -2);
  const xTo = back[back.length - 1][1];
  return [[...back, [3, xTo], [3, back[0][1]]]];
}

function buildTopFixed(shell: THREE.Group, m: CarMaterials): void {
  const behind = cowlPolygon(-0.004);
  // plastic scuttle panel below the windscreen; the painted fender runs past its ends
  const scuttle = cowlPolygon(SCUTTLE - 0.007, -0.02, 0.8);
  addPair(shell, topPanel({ holes: [HOOD_CUT, behind, scuttle] }), m.paint, 'fenderTop');
  addPair(shell, topPanel({ only: [scuttle], holes: [behind, HOOD_CUT, tankRecess] }), m.blackTrim, 'cowl', 'right');
  addPair(shell, topPanel({ only: [scuttle], holes: [behind, HOOD_CUT, batteryRecess] }), m.blackTrim, 'cowl', 'left');
  addPair(shell, topPanel({ only: [cowlPolygon(SCUTTLE, -0.02, 0.8)], holes: [cowlPolygon(-0.03), tankRecess], offset: -0.012 }), m.gap, 'cowlGap', 'right');
  addPair(shell, topPanel({ only: [cowlPolygon(SCUTTLE, -0.02, 0.8)], holes: [cowlPolygon(-0.03), batteryRecess], offset: -0.012 }), m.gap, 'cowlGap', 'left');
  const edgeGap = strip(
    [0.9, 1.1, 1.3, 1.5, 1.65, 1.78, 1.88, 1.96, 2.05].map((z) => [z, hoodEdgeX(z) + 0.003] as P2),
    0.014,
  );
  addPair(shell, topPanel({ only: edgeGap, offset: -0.012 }), m.gap, 'hoodSideGap');
}

/** Outer skin, front lip and inner panel of the hood, in car space. */
export function buildHood(m: CarMaterials): THREE.Group {
  const hood = new THREE.Group();
  hood.name = 'car.hood.panel';
  addPair(hood, topPanel({ only: [HOOD_TOP] }), m.paint, 'hoodTop');
  const lip = frontStrip(0, HOOD_CORNER);
  addPair(hood, skinPanel({ only: [lip] }), m.paint, 'hoodLip');
  // underside: inner panel with stiffening pattern and pressed edge
  const innerArea = hoodPolygon(-0.015, SCUTTLE + 0.016);
  const pockets: Poly[] = [
    rounded(
      [
        [1.06, 0.09],
        [1.42, 0.09],
        [1.42, 0.56],
        [1.06, 0.6],
      ],
      0.08,
    ),
    rounded(
      [
        [1.5, 0.09],
        [1.88, 0.09],
        [1.86, 0.42],
        [1.5, 0.54],
      ],
      0.08,
    ),
    rounded(
      [
        [1.06, -0.04],
        [1.88, -0.04],
        [1.88, 0.04],
        [1.06, 0.04],
      ],
      0.02,
    ),
  ];
  const trim: Poly = [
    [2.06, -0.05],
    [2.4, -0.05],
    [2.4, 0.95],
    [1.9, 0.95],
  ];
  addPair(hood, topPanel({ only: [innerArea], holes: [...pockets, trim], offset: -0.016, coarse: true }), m.innerPaint, 'hoodInner');
  addPair(hood, topPanel({ only: pockets, holes: [trim], offset: -0.007, coarse: true }), m.innerPaint, 'hoodPockets');
  const rim: THREE.BufferGeometry[] = [];
  const point: SurfaceFn = (z, x, out) => out.set(x, topY(x, z), z);
  for (const pocket of pockets) rim.push(walls(point, pocket, -0.007, -0.016, 1, 0.06));
  addPair(hood, merge(rim), m.innerPaint, 'hoodPocketWalls');
  addHoodLiner(hood, m);
  // flange along the side edges so the open hood has thickness
  const flange: THREE.Vector3[] = [];
  for (const z of range(cowlZ(0.72) + SCUTTLE + 0.016, 2.0, 0.07)) flange.push(vec(hoodEdgeX(z) - 0.006, topY(hoodEdgeX(z) - 0.006, z) - 0.009, z));
  addPair(hood, tubeGeo(flange, 0.0085, 40, 6), m.innerPaint, 'hoodFlange');
  const back: THREE.Vector3[] = range(-0.72, 0.72, 0.1).map((x) => vec(x, topY(x, cowlZ(x) + SCUTTLE + 0.01) - 0.009, cowlZ(x) + SCUTTLE + 0.01));
  add(hood, tubeGeo(back, 0.0085, 30, 6), m.innerPaint, 'hoodRearFlange');
  // striker and washer nozzles
  const latchY = topY(0, 1.98) - 0.019;
  const latch = [
    new THREE.BoxGeometry(0.084, 0.007, 0.073).rotateX(0.32).translate(0, latchY, 1.98),
    tubeGeo([
      vec(0, latchY + 0.004, 1.963), vec(0, latchY - 0.058, 1.963), vec(0, latchY - 0.061, 1.989),
      vec(0, latchY - 0.01, 1.995),
    ], 0.004, 14, 8),
  ];
  for (const x of [-0.029, 0.029]) latch.push(new THREE.CylinderGeometry(0.007, 0.007, 0.007, 6)
    .rotateX(0.32).translate(x, latchY - 0.006, 1.978));
  add(hood, merge(latch), m.steel, 'hoodLatch');
  for (const x of [-0.34, 0.34]) {
    const z = cowlZ(x) + SCUTTLE + 0.07;
    add(hood, new THREE.CapsuleGeometry(0.008, 0.022, 4, 8).rotateZ(Math.PI / 2).translate(x, topY(x, z) + 0.003, z), m.blackTrim);
  }
  return hood;
}

/** Moulded insulation, thin pressed perimeter and retaining buttons on the movable bonnet. */
function addHoodLiner(hood: THREE.Group, m: CarMaterials): void {
  // A full-width patch avoids a centre join under the open hood. Parameter order
  // (z, x) matches the pressings on the reinforcement panel, viewed from below.
  const half: P2[] = [
    [1.095, 0.615], [1.34, 0.615], [1.57, 0.572], [1.68, 0.532], [1.82, 0.49],
    [1.896, 0.375], [1.90, 0.129], [1.86, 0.082],
  ];
  const contour = rounded([...half, ...half.slice().reverse().map(([z, x]): P2 => [z, -x])], 0.045);
  const height = (z: number, x: number): number =>
    topY(x, z) - 0.0205 - 0.002 * Math.sin((z - 1.09) * 7.7) ** 2 * Math.cos(x * 5) ** 2;
  const surface: SurfaceFn = (z, x, out) => out.set(x, height(z, x), z);
  const pad = tessellate({
    columns: range(1.09, 1.91, 0.045), rows: () => range(-0.63, 0.63, 0.04),
    point: surface, sign: -1, only: [contour],
  });
  const felt = new THREE.MeshStandardMaterial({ color: 0x383a3d, roughness: 0.97, side: THREE.DoubleSide });
  add(hood, merge([pad, walls(surface, contour, 0, 0.01, -1)]), felt, 'hoodFelt');
  const trim: THREE.BufferGeometry[] = [];
  const edge = inset(contour, 0.014);
  const path = [...edge, edge[0]].map(([z, x]) => vec(x, height(z, x), z));
  trim.push(tubeGeo(path, 0.0024, 120, 5));
  for (const s of [-1, 1]) {
    const crease = [[1.14, 0.36], [1.36, 0.38], [1.55, 0.345], [1.806, 0.22]];
    trim.push(tubeGeo(crease.map(([z, x]) => vec(s * x, height(z, x), z)), 0.002, 22, 6));
    for (const [z, x] of [[1.135, 0.14], [1.145, 0.54], [1.505, 0.547], [1.81, 0.428], [1.839, 0.104]]) {
      const y = height(z, x);
      trim.push(new THREE.CylinderGeometry(0.014, 0.012, 0.004, 12).rotateX(0.19).translate(s * x, y - 0.001, z));
      trim.push(new THREE.CylinderGeometry(0.006, 0.005, 0.002, 10).rotateX(0.19).translate(s * x, y - 0.003, z));
    }
  }
  add(hood, merge(trim), m.blackTrim, 'hoodRetainers');
}

// ---------------------------------------------------------------------------
// Nose: grilles, headlights, fog lamps
// ---------------------------------------------------------------------------

function band(poly: Poly, y0: number, y1: number): Poly[] {
  const lo = Math.min(...poly.map((p) => p[0]));
  const hi = Math.max(...poly.map((p) => p[0]));
  return [
    [
      [lo - 0.05, y0],
      [hi + 0.05, y0],
      [hi + 0.05, y1],
      [lo - 0.05, y1],
    ],
  ];
}

/** Position and outward normal on the nose given front view coordinates (x >= 0). */
export function noseFrame(x: number, y: number, depth: number): { p: THREE.Vector3; n: THREE.Vector3 } {
  const u = Math.min(U_MAX, uAtX(x, y));
  const n = skinNormal(u, y);
  const p = skinPoint(u, y, new THREE.Vector3()).addScaledVector(n, depth);
  return { p, n };
}

function buildNose(shell: THREE.Group, m: CarMaterials): void {
  const nose = new THREE.Group();
  nose.name = 'car.nose';
  shell.add(nose);

  // ---- upper grille: gloss black with two chrome strips
  addPair(nose, skinPanel({ only: [GRILLE], offset: -0.016 }), m.windowTrim, 'grille');
  addPair(nose, skinWalls(GRILLE, 0.0005, -0.016), m.windowTrim, 'grilleWalls');
  // clip the strips to the grille outline
  const strips = (y0: number, y1: number, offset: number): THREE.BufferGeometry => {
    const uEnd = uAtX(0.41, (y0 + y1) / 2);
    return skinPanel({
      only: [
        [
          [uEnd, y0],
          [CENTRE_FRONT, y0],
          [CENTRE_FRONT, y1],
          [uEnd, y1],
        ],
      ],
      offset,
    });
  };
  const mid = (GRILLE_TOP + GRILLE_BOTTOM) / 2;
  addPair(nose, strips(mid - 0.007, mid + 0.007, -0.006), m.windowTrim, 'grilleSlat');
  addPair(nose, strips(GRILLE_BOTTOM + 0.006, GRILLE_BOTTOM + 0.0145, 0.0014), m.chrome, 'chromeLow');
  addPair(nose, strips(mid + 0.006, mid + 0.0095, 0.0004), m.lampSilver, 'chromeHigh');

  // ---- headlights: recessed reflector housing behind a clear lens
  addPair(nose, skinPanel({ only: [HEADLIGHT], offset: -0.053 }), m.blackTrim, 'lampBack');
  addPair(nose, skinWalls(HEADLIGHT, -0.001, -0.054), m.lampShade, 'lampWalls');
  const ringOuter = inset(HEADLIGHT, -0.001);
  const bezel = tessellate({
    columns,
    rows: skinRows,
    point: skinPoint,
    sign: -1,
    only: [ringOuter],
    holes: [inset(HEADLIGHT, 0.0045)],
    offset: -0.007,
  });
  addPair(nose, bezel, m.lampShade, 'lampBezel');
  const inner = inset(HEADLIGHT, 0.012);
  const lowerBlack = skinPanel({ only: [inner], holes: band(HEADLIGHT, 0.672, 1.2), offset: -0.03 });
  addPair(nose, lowerBlack, m.lampShade, 'lampLower');
  // chrome line continuing the grille strip into the lamp
  const chromeRun = strip(
    front([
      [0.432, 0.672],
      [0.5, 0.667],
      [0.57, 0.668],
      [0.65, 0.682],
      [0.705, 0.703],
      [0.738, 0.735],
    ]),
    0.007,
  );
  addPair(nose, skinPanel({ only: chromeRun, offset: -0.009 }), m.chrome, 'lampChrome');
  addPair(nose, skinPanel({ only: [HEADLIGHT], offset: 0.0016 }), m.lens, 'lampLens');
  const seal = outline(HEADLIGHT, 0.0038);
  addPair(nose, skinPanel({ only: seal, offset: 0.0008 }), m.blackTrim, 'lampSeal');

  addOptics(nose, m, noseFrame);
  // The stepped daytime-running light guide and chrome brow follow the actual outer cover.
  const guide = [
    ...strip(front([[0.577, 0.758], [0.592, 0.701], [0.605, 0.69], [0.656, 0.696], [0.691, 0.71], [0.71, 0.734], [0.72, 0.793]]), 0.009),
    ...strip(front([[0.459, 0.727], [0.468, 0.69], [0.481, 0.681], [0.53, 0.682], [0.546, 0.69], [0.562, 0.748]]), 0.006),
  ];
  addPair(nose, skinPanel({ only: guide, offset: -0.008 }), m.lightGuide, 'lampGuide');
  const brow = front([[0.48, 0.745], [0.573, 0.785], [0.675, 0.819], [0.71, 0.819]]);
  addPair(nose, skinPanel({ only: strip(brow, 0.012), offset: -0.013 }), m.reflector, 'lampBrow');
  const indicator: Poly[] = [];
  for (let i = 0; i < 8; ++i) {
    const x = 0.58 + 0.016 * i;
    const y = 0.785 + 0.32 * (x - 0.58);
    indicator.push(...strip(front([[x, y], [x + 0.011, y + 0.0035]]), 0.0045));
  }
  addPair(nose, skinPanel({ only: indicator, offset: -0.01 }), m.amber, 'lampIndicator');

  const washerCover = rounded(front([
    [0.536, 0.618], [0.643, 0.628], [0.64, 0.595], [0.536, 0.589],
  ]), 0.008);
  addPair(nose, skinPanel({ only: outline(washerCover, 0.0019), offset: 0.0012 }), m.seam, 'washerCover');

  // ---- lower grille: deep opening with slats
  addPair(nose, skinPanel({ only: [LOWER_GRILLE], offset: -0.05 }), m.gap, 'lowerGrilleBack');
  addPair(nose, skinWalls(LOWER_GRILLE, 0.0005, -0.052), m.grille, 'lowerGrilleWalls');
  const slat = (y: number, depth: number, h: number, material: THREE.Material): void => {
    const uEnd = uAtX(0.47 + (y - 0.28) * 0.44, y);
    addPair(
      nose,
      skinPanel({
        only: [
          [
            [uEnd, y - h / 2],
            [CENTRE_FRONT, y - h / 2],
            [CENTRE_FRONT, y + h / 2],
            [uEnd, y + h / 2],
          ],
        ],
        offset: depth,
      }),
      material,
      'lowerSlat',
    );
  };
  const crossbars: Poly[] = [];
  for (let x = 0.031; x <= 0.46; x += 0.062) {
    crossbars.push(...strip(front([[x, 0.284], [x, 0.442]]), 0.006));
  }
  addPair(nose, skinPanel({ only: crossbars, offset: -0.031 }), m.grille, 'grilleRibs');
  for (const y of [0.301, 0.332, 0.364, 0.396, 0.427]) slat(y, -0.016, 0.013, m.grille);
  slat(0.332, -0.012, 0.0055, m.chrome);
  const lip: Poly = [[CENTRE_FRONT, 0.23], [uAtX(0.59, 0.23), 0.23], [uAtX(0.78, 0.231), 0.231],
    [uAtZ(1.81, 0.218), 0.218], [uAtZ(1.75, 0.179), 0.179], [uAtZ(1.75, 0.12), 0.12], [CENTRE_FRONT, 0.12]];
  addPair(nose, skinPanel({ only: [lip], offset: 0.0018 }), m.blackTrim, 'bumperChin');

  // ---- fog lamps in black surrounds
  addPair(nose, skinPanel({ only: [FOG], offset: -0.02 }), m.blackTrim, 'fogBack');
  addPair(nose, skinWalls(FOG, 0.0005, -0.022), m.blackTrim, 'fogWalls');
  const lampArea = rounded(
    front([
      [0.627, 0.426],
      [0.699, 0.451],
      [0.762, 0.456],
      [0.762, 0.414],
      [0.694, 0.399],
      [0.619, 0.397],
    ]),
    0.008,
  );
  addPair(nose, skinPanel({ only: [lampArea], offset: -0.012 }), m.reflector, 'fogReflector');
  addPair(nose, skinPanel({ only: [lampArea], offset: -0.001 }), m.lens, 'fogLens');
  const fogBulb = noseFrame(0.711, 0.428, -0.012);
  const fogSlats = [
    ...strip(front([[0.561, 0.321], [0.692, 0.327], [0.776, 0.337]]), 0.009),
    ...strip(front([[0.574, 0.353], [0.691, 0.36], [0.775, 0.372]]), 0.009),
  ];
  addPair(nose, skinPanel({ only: fogSlats, offset: -0.006 }), m.blackGloss, 'fogSlats');
  addPair(nose, skinPanel({
    only: strip(front([[0.581, 0.378], [0.696, 0.385], [0.781, 0.399]]), 0.006), offset: -0.004,
  }), m.chrome, 'fogBlade');
  addPair(nose, new THREE.SphereGeometry(0.011, 10, 8).translate(fogBulb.p.x, fogBulb.p.y, fogBulb.p.z), m.bulb, 'fogBulb');

  // The factory grille, fog lights, headlamps and bumper each travel as
  // a complete assembly. Only batch within one removable unit.
  const units = new Map<string, { root: THREE.Group; batch: Batch }>();
  for (const mesh of [...nose.children]) {
    if (!(mesh instanceof THREE.Mesh)) continue;
    const [tag, side] = mesh.name.split('.');
    const id = tag.startsWith('lamp') ? 'car.headlight' + side
      : tag.startsWith('fog') ? 'car.fogLamp' + side
        : ['grille', 'grilleWalls', 'grilleSlat', 'chromeLow', 'chromeHigh'].includes(tag) ? 'car.grille'
          : 'bumperTrim';
    let unit = units.get(id);
    if (!unit) {
      unit = { root: new THREE.Group(), batch: new Batch() };
      unit.root.name = id;
      nose.add(unit.root);
      units.set(id, unit);
    }
    if (mesh.material.transparent) unit.root.add(mesh);
    else {
      unit.batch.add(mesh.material, mesh.geometry);
      nose.remove(mesh);
    }
  }
  for (const { root, batch } of units.values()) batch.into(root, 'noseTrim');
}

// ---------------------------------------------------------------------------
// Tail lamps
// ---------------------------------------------------------------------------

function buildTail(shell: THREE.Group, m: CarMaterials): void {
  const tail = new THREE.Group();
  tail.name = 'car.tail';
  shell.add(tail);
  // The lens is in two physical halves. Clip the prisms and the reverse-light
  // band along the very same shut line as the steel skin below them.
  const seam: Poly = [[-2.085, 0.998], ...TAILGATE_SPLIT.slice(0, 2), [-2.152, 0.8]];
  const split = strip(seam, 0.005);
  // clear band along the bottom of both lamp halves, darker graphic in the red lens
  const clear = [
    ...strip([[-1.912, 0.843], [-2.02, 0.839], [-2.128, 0.838]], 0.025),
    ...strip([[-2.165, 0.835], [-2.215, 0.842]], 0.018),
  ];
  const graphic = [
    ...strip([[-1.852, 0.866], [-1.9, 0.93], [-1.96, 0.952], [-2.083, 0.95]], 0.011),
    ...strip([[-1.915, 0.884], [-1.99, 0.884], [-2.11, 0.884]], 0.009),
    ...strip([[-2.15, 0.944], [-2.24, 0.936], [-2.31, 0.918]], 0.011),
  ];
  // Prismatic outer light guides, each cut at the hatch seam.
  const flutes: Poly[] = [];
  for (let i = 0; i < 17; ++i) {
    const u = -1.913 - i * 0.022;
    const y = 0.919 - Math.max(0, -u - 2.084) * 0.17;
    flutes.push(...strip([[u, y - 0.017], [u - 0.008, y + 0.011]], 0.011));
  }
  for (const [prefix, edge] of [['fixedLamp', -2.55], ['hatchLamp', -1.65]] as const) {
    const mask: Poly = [...seam, [edge, 0.8], [edge, 0.998]];
    const lens = (only: Poly[], offset: number, material: THREE.Material): void => {
      addPair(tail, skinPanel({ only, holes: [mask, ...split], offset }), material, prefix);
    };
    lens([TAILLIGHT], 0.0042, m.tailRed);
    lens([TAILLIGHT], 0.0004, m.tailRed);
    lens(outline(TAILLIGHT, 0.003), 0.0048, m.tailDark);
    lens(clear, 0.0052, m.tailClear);
    lens(graphic, 0.0054, m.tailDark);
    lens(flutes, 0.0065, m.tailPrism);
  }
  // The lens lifts out with its backing. The electrical socket and
  // locating holes remain in the sheet metal underneath.
  const carrier = inset(LAMP_POCKET, 0.012);
  addPair(tail, [
    skinPanel({ only: [carrier], offset: -0.015 }), skinWalls(carrier, 0, -0.015),
  ], m.blackTrim, 'fixedLamp');
  addPair(tail, [
    skinPanel({ only: [LAMP_POCKET], offset: -0.04 }), skinWalls(LAMP_POCKET, 0, -0.04),
  ], m.innerPaint, 'lampPocket');
  const seat = (u: number, y: number, d: number, geo: THREE.BufferGeometry) => {
    const point = onSkin(u, y, d);
    return geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(vec(0, 0, 1), skinNormal(u, y)))
      .translate(point.x, point.y, point.z);
  };
  const holes: P2[] = [[-1.924, 0.887], [-2.042, 0.907]];
  addPair(tail, [
    seat(-1.986, 0.905, -0.033, new THREE.BoxGeometry(0.038, 0.026, 0.016)),
    ...holes.map(([u, y]) => seat(u, y, -0.037, new THREE.CircleGeometry(0.008, 16))),
  ], m.blackTrim, 'lampSocket');
  addPair(tail, [
    ...[-0.009, -0.003, 0.003, 0.009].map(x =>
      seat(-1.986, 0.905, -0.024, new THREE.BoxGeometry(0.002, 0.009, 0.003).translate(x, 0, 0))),
    ...holes.map(([u, y]) => seat(u, y, -0.037, new THREE.TorusGeometry(0.008, 0.0016, 6, 18))),
  ], m.zinc, 'lampContacts');
  addPair(tail, skinPanel({ only: split, offset: 0.001 }), m.gap, 'hatchLampSplit');
  addPair(tail, skinPanel({ only: [tailgatePanel], holes: skinGaps, offset: -0.024 }), m.blackTrim, 'hatchLining');
  const rim: Poly = [[-1.949, 1.031], ...tailgateLine.slice(3, -1), [U_MIN, 0.653], [U_MIN, 1.031]];
  addPair(tail, skinWalls(rim, -0.002, -0.024), m.innerPaint, 'hatchRim');
  const reflectorStrip = strip(
    [
      [-1.887, 0.386],
      [-1.966, 0.38],
      [-2.06, 0.379],
      [-2.138, 0.387],
    ],
    0.019,
  );
  addPair(tail, skinPanel({ only: reflectorStrip, offset: 0.002 }), m.tailRed, 'reflex');
  // lower diffuser in dark plastic
  const diffuser: Poly = [
    [-1.875, 0.356],
    [-2.02, 0.36],
    [-2.19, 0.37],
    [-2.4, 0.388],
    [CENTRE_REAR, 0.39],
    [CENTRE_REAR, 0.1],
    [-1.875, 0.1],
  ];
  addPair(tail, skinPanel({ only: [diffuser], offset: 0.0015 }), m.blackTrim, 'diffuser');
}

// ---------------------------------------------------------------------------
// Wheel arch lips and lower edges
// ---------------------------------------------------------------------------

function ribbon(
  us: number[],
  profile: (u: number, edge: THREE.Vector3) => THREE.Vector3[],
): THREE.BufferGeometry {
  const rows = us.map((u) => profile(u, skinPoint(u, skinBottom(u), new THREE.Vector3())));
  const n = rows[0].length;
  const positions: number[] = [];
  const indices: number[] = [];
  for (const row of rows) for (const p of row) positions.push(p.x, p.y, p.z);
  for (let i = 0; i + 1 < rows.length; i++) {
    for (let k = 0; k + 1 < n; k++) {
      const a = i * n + k;
      const b = a + n;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((positions.length / 3) * 2).fill(0), 2));
  return g;
}

function buildArches(shell: THREE.Group, m: CarMaterials): void {
  for (const [axle, radius, name] of [
    [CAR.frontAxleZ, ARCH.front, 'archFront'],
    [CAR.rearAxleZ, ARCH.rear, 'archRear'],
  ] as const) {
    const us = columns.filter((u) => u > uAtZ(axle - radius - 0.004, 0.3) && u < uAtZ(axle + radius + 0.004, 0.3));
    const inward = (u: number, e: THREE.Vector3): THREE.Vector3 => {
      const n = skinNormal(u, Math.max(0.2, e.y));
      n.y = 0;
      return n.normalize().negate();
    };
    const lip = ribbon(us, (u, e) => {
      const i = inward(u, e);
      const up = vec(0, e.y - ARCH.y, e.z - axle).normalize().negate();
      return [
        e.clone(),
        e.clone().addScaledVector(i, 0.006).addScaledVector(up, 0.006),
        e.clone().addScaledVector(i, 0.02).addScaledVector(up, 0.004),
        e.clone().addScaledVector(i, 0.026).addScaledVector(up, -0.01),
      ];
    });
    addPair(shell, lip, m.paint, name);
  }
  // sill underside with pinch weld (lift points)
  const sillUs = columns.filter((u) => u > -0.95 && u < 0.945);
  addPair(
    shell,
    ribbon(sillUs, (_u, e) => [
      e.clone(),
      vec(e.x - 0.028, e.y - 0.005, e.z),
      vec(0.782, 0.171, e.z),
      vec(0.768, 0.1705, e.z),
      vec(0.764, 0.185, e.z),
      vec(0.66, 0.2, e.z),
    ]),
    m.underfloor,
    'sillUnder',
  );
  // Doubled pinch weld at the four lift points, aligned with the workshop pads.
  const jacks = [-0.85, 0.85].map(z => new THREE.BoxGeometry(0.029, 0.011, 0.133).translate(0.78, 0.1755, z));
  addPair(shell, jacks, m.darkSteel, 'sillReinforcement');
  // lower lips of the bumpers
  for (const [list, name] of [
    [columns.filter((u) => u >= uAtZ(CAR.frontAxleZ + ARCH.front + 0.004, 0.3)), 'lipFront'],
    [columns.filter((u) => u <= uAtZ(CAR.rearAxleZ - ARCH.rear - 0.004, 0.3)), 'lipRear'],
  ] as const) {
    addPair(
      shell,
      ribbon(list, (u, e) => {
        const i = skinNormal(u, e.y + 0.01).setY(0).normalize().negate();
        const back = e.clone().addScaledVector(i, 0.06);
        back.x = Math.max(0, back.x);
        return [e.clone(), e.clone().addScaledVector(i, 0.012).add(vec(0, -0.006, 0)), back.add(vec(0, 0.004, 0))];
      }),
      m.blackTrim,
      name,
    );
  }
}

// ---------------------------------------------------------------------------
// Greenhouse
// ---------------------------------------------------------------------------

const beltAt = (z: number, d: number): P2 => [z, beltEdgeY(z) + d];

const SILL = 0.014;

// Window outlines (z, y), traced from a side photo of the car.
/** upper line of the side windows, from the front corner to the B pillar */
const FRONT_TOP: P2[] = [
  [0.74, 1.04],
  [0.62, 1.103],
  [0.515, 1.158],
  [0.42, 1.21],
  [0.28, 1.281],
  [0.12, 1.325],
  [-0.12, 1.363],
];
/** and from the B pillar to the divider of the rear door window */
const REAR_TOP: P2[] = [
  [-0.65, 1.386],
  [-0.84, 1.382],
  [-1.02, 1.371],
];
/** both edges of the black B pillar, bottom to top */
const B_FRONT: P2[] = [
  [-0.322, 1.213],
  [-0.344, 1.376],
];
const B_REAR: P2[] = [
  [-0.493, 1.214],
  [-0.49, 1.382],
];

const frontGlass: Poly = [
  beltAt(0.875, SILL),
  beltAt(0.45, SILL),
  beltAt(0.1, SILL),
  beltAt(-0.271, SILL),
  ...B_FRONT,
  ...[...FRONT_TOP].reverse(),
  beltAt(0.875, SILL + 0.012),
];
const rearGlass: Poly = [
  beltAt(-0.471, SILL),
  beltAt(-0.8, SILL),
  beltAt(-1.086, SILL),
  [-1.099, 1.2],
  [-1.146, 1.357],
  ...[...REAR_TOP].reverse(),
  ...[...B_REAR].reverse(),
];
/** The fixed pane at the back of the rear door; behind it the C pillar is all paint. */
const quarterGlass: Poly = rounded(
  [
    beltAt(-1.122, SILL),
    [-1.136, 1.2],
    [-1.182, 1.352],
    [-1.25, 1.342],
    [-1.31, 1.317],
    [-1.35, 1.258],
    [-1.385, 1.182],
    [-1.405, 1.106],
    [-1.398, 1.06],
    beltAt(-1.37, SILL),
  ],
  0.012,
);
const quarterPost: Poly = [
  beltAt(-1.086, SILL),
  [-1.099, 1.2],
  [-1.146, 1.357],
  [-1.182, 1.352],
  [-1.136, 1.2],
  beltAt(-1.122, SILL),
];
/** black triangle in the front corner where the mirror sits */
const sail: Poly = [
  beltAt(0.875, SILL),
  beltAt(0.65, SILL),
  [0.605, 1.1],
  [0.74, 1.04],
  beltAt(0.875, SILL + 0.012),
];
const pillarGloss: Poly = [
  beltAt(-0.271, SILL),
  ...B_FRONT,
  ...[...B_REAR].reverse(),
  beltAt(-0.471, SILL),
];

export function ghPanel(cut: SkinCut): THREE.BufferGeometry {
  return tessellate({ columns: ghColumns(), rows: ghRows, point: ghPoint, sign: -1, ...cut });
}

function patch(
  point: SurfaceFn,
  cut: SkinCut,
  rows = 22,
): THREE.BufferGeometry {
  return tessellate({
    columns: patchColumns(),
    rows: () => range(0, 1, 1 / rows),
    point,
    sign: 1,
    h: 2e-4,
    ...cut,
  });
}

const WS_GLASS: Poly = rounded(
  [
    [-0.06, 0.018],
    [0.912, 0.018],
    [0.918, 0.5],
    [0.9, 0.94],
    [-0.06, 0.95],
  ],
  0.05,
);
const WS_CLEAR: Poly = rounded(
  [
    [-0.06, 0.09],
    [0.845, 0.1],
    [0.855, 0.5],
    [0.832, 0.875],
    [-0.06, 0.89],
  ],
  0.07,
);
const REAR_GLASS: Poly = rounded(
  [
    [-0.06, 0.13],
    [0.875, 0.115],
    [0.925, 0.45],
    [0.93, 0.968],
    [-0.06, 0.976],
  ],
  0.055,
);

function buildGreenhouse(shell: THREE.Group, m: CarMaterials): void {
  const gh = new THREE.Group();
  gh.name = 'car.greenhouse';
  shell.add(gh);

  const windows = [frontGlass, rearGlass, quarterGlass, quarterPost, pillarGloss];
  const opening = windows.map((w) => inset(w, -0.004));
  // Cut along the window-frame shut lines. The two window frames, glass, black
  // appliqués and belt trim swing with the doors. The roof rail stays on the body.
  const frontRim: Poly = [
    beltAt(0.9, 0), [0.87, 1.004],
    ...FRONT_TOP.map(([z, y]): P2 => [z + 0.008, y + 0.018]),
    [-0.344, 1.396], [-0.42, 1.399],
  ];
  const rearRim: Poly = [
    [-0.42, 1.399],
    ...REAR_TOP.map(([z, y]): P2 => [z, y + 0.018]),
    [-1.16, 1.377], [-1.26, 1.361], [-1.33, 1.329], [-1.375, 1.264],
    [-1.41, 1.185], [-1.43, 1.105], beltAt(-1.416, 0),
  ];
  const parting: Poly = [[-0.42, 1.399], [-0.397, 1.216], beltAt(-0.368, 0)];
  const doorFrameGap = [frontRim, rearRim, parting].flatMap((line) => strip(line, 0.0042));
  const aperture: Poly = [...frontRim, ...rearRim.slice(1), [-1.416, 0.9], [0.9, 0.9]];
  addPair(gh, ghPanel({ holes: [aperture, ...opening, ...doorFrameGap] }), m.paint, 'pillars');
  addPair(gh, ghPanel({ only: doorFrameGap, holes: opening, offset: -0.008 }), m.seam, 'frameGap');

  const moulding = strip(
    [beltAt(0.885, 0.006), beltAt(0.4, 0.006), beltAt(-0.5, 0.006), beltAt(-1.1, 0.006), beltAt(-1.37, 0.01)],
    0.011,
  );
  for (const end of ['Front', 'Rear'] as const) {
    const front = end === 'Front';
    const z = front ? -1.6 : 1;
    const mask: Poly = [...parting, [-0.368, 0.9], [z, 0.9], [z, 1.5], [-0.42, 1.5]];
    const trim: Poly[] = [mask, ...strip(parting, 0.0042)];
    const frame = front ? outline(frontGlass, 0.022) : [...outline(rearGlass, 0.022), ...outline(quarterGlass, 0.022)];
    addPair(gh, ghPanel({ only: [aperture], holes: [mask, ...opening, ...doorFrameGap] }), m.paint, 'upperDoor' + end);
    const black = [
      ghPanel({ only: frame, offset: 0.0016 }),
      ghPanel({ only: [pillarGloss], holes: trim, offset: -0.001 }),
      ghPanel({ only: moulding, holes: trim, offset: 0.0028 }),
      ghPanel({ only: [front ? sail : quarterPost], offset: front ? 0.001 : -0.001 }),
    ];
    addPair(gh, black, m.windowTrim, 'windowFrame' + end);
  }
  addPair(gh, ghPanel({ only: [frontGlass], holes: [sail], offset: -0.006 }), m.glass, 'glassFrontDoor');
  addPair(gh, ghPanel({ only: [rearGlass], offset: -0.006 }), m.glassTinted, 'glassRearDoor');
  addPair(gh, ghPanel({ only: [quarterGlass], offset: -0.006 }), m.glassTinted, 'glassQuarter');

  // windscreen
  addPair(gh, patch(windscreenPoint, { holes: [inset(WS_GLASS, -0.006)] }), m.paint, 'aPillar');
  addPair(gh, patch(windscreenPoint, { only: [WS_GLASS], holes: [WS_CLEAR], offset: -0.003 }), m.blackGloss, 'screenBorder');
  addPair(gh, patch(windscreenPoint, { only: [WS_GLASS], offset: 0.0005 }), m.glass, 'windscreen');
  addPair(gh, patch(windscreenPoint, { only: outline(WS_GLASS, 0.016), offset: 0.001 }), m.blackTrim, 'screenSeal');

  // roof
  addPair(gh, patch(roofPoint, {}, 20), m.paint, 'roof');

  // rear window
  addPair(gh, patch(rearWindowPoint, { holes: [inset(REAR_GLASS, -0.004)] }), m.paint, 'tailPillar');
  addPair(gh, patch(rearWindowPoint, { only: [REAR_GLASS], holes: [inset(REAR_GLASS, 0.055)], offset: -0.003 }), m.windowTrim, 'rearBorder');
  addPair(gh, patch(rearWindowPoint, { only: [REAR_GLASS], offset: -0.001 }), m.glassTinted, 'rearWindow');
  addPair(gh, patch(rearWindowPoint, { only: outline(REAR_GLASS, 0.02), offset: 0.0016 }), m.blackTrim, 'rearSeal');

  buildSpoiler(gh, m);
}

function buildSpoiler(parent: THREE.Group, m: CarMaterials): void {
  // roof spoiler above the rear window
  const cols = patchColumns();
  const top: SurfaceFn = (a, v, out) => {
    const p = roofEndPoint(clamp(a, 0, 1));
    const k = clamp(a, 0, 1);
    const reach = lerp(0.19, 0.045, k * k * k);
    return out.set(p.x * lerp(1, 0.955, v), p.y - 0.016 * v * v + 0.006 * Math.sin(Math.PI * v) * 0.5, p.z - reach * v);
  };
  const upper = tessellate({ columns: cols, rows: () => range(0, 1, 0.2), point: top, sign: 1 });
  addPair(parent, upper, m.paint, 'spoiler');
  const under: SurfaceFn = (a, v, out) => {
    top(a, v, out);
    out.y -= lerp(0.034, 0.012, v) * (1 - 0.7 * clamp(a, 0, 1) ** 6);
    return out;
  };
  addPair(parent, tessellate({ columns: cols, rows: () => range(0, 1, 0.2), point: under, sign: -1 }), m.blackGloss, 'spoilerUnder');
  const lip: SurfaceFn = (a, v, out) => {
    top(a, 1, out);
    out.y -= 0.012 * v;
    return out;
  };
  addPair(parent, tessellate({ columns: cols, rows: () => [0, 1], point: lip, sign: -1 }), m.blackGloss, 'spoilerLip');
  // third brake light
  const light: SurfaceFn = (a, v, out) => {
    top(a * 0.28, 1, out);
    out.y -= 0.0015 + 0.009 * v;
    out.z -= 0.0025;
    return out;
  };
  addPair(parent, tessellate({ columns: range(0, 1, 0.25), rows: () => [0, 1], point: light, sign: -1 }), m.tailRed, 'brakeLight3');
}

