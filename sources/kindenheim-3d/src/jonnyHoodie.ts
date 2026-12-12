import type * as THREE from 'three';
import type { Tailor } from './boxers';

const cotton = 0x645f5d;
const rib = 0x514d4b;
const welt = 0x787272;
const fold = 0x484441;
type Point = [number, number, number];

/** All cloth goes into the same skinned mesh as the rest of the boxer. */
export function makeHoodie(t: Tailor, body: THREE.Bone, skin: number): void {
  // Loose body with a slight roll where the hem gathers above the hips.
  t.shape(body, cotton, [
    [-.018, .162, .129], [.008, .193, .149], [.032, .201, .153],
    [.058, .205, .155], [.082, .202, .151], [.171, .193, .141, .004],
    [.26, .19, .134, .004], [.31, .195, .132, .004], [.46, .195, .132, .004],
    [.497, .201, .125, .003], [.536, .198, .113], [.562, .175, .104],
    [.586, .113, .088], [.597, .068, .068, .009], [.6, .001, .001],
  ], 32);
  t.shape(body, rib, [
    [-.036, .165, .122], [-.031, .189, .144], [-.018, .195, .15],
    [.018, .202, .157], [.022, .204, .155], [.027, .193, .151],
  ], 24);
  t.shape(body, welt, [[.015, .202, .1575], [.018, .203, .158]], 24);

  // The pouch follows the torso, with sloped hand openings and raised binding.
  const pouch: [number, number, number, number][] = [
    [.036, .196, .148, .002], [.044, .207, .155, .011],
    [.063, .209, .159, .011], [.084, .208, .158, .011],
    [.155, .203, .15, .011], [.189, .201, .145, .01],
    [.201, .198, .143, .008], [.207, .192, .134, .001],
  ];
  const opening = [.8, .83, .84, .83, .615, .57, .558, .547];
  t.shape(body, 0x5d5857, pouch, 14, [0, 0, 0], 0, 0, (y, u) =>
    (2 * u - 1) * opening[pouch.findIndex(row => row[0] === y)]);
  for (const sign of [-1, 1]) {
    const edge = pouch.map(([y, w, d, z], i): Point =>
      [sign * w * Math.sin(opening[i]), y, d * Math.cos(opening[i]) + z]);
    // A shadowed gusset closes the space between pocket and sweatshirt in profile.
    t.tube(body, fold, edge.map(([x, y, z]) => [x - sign * .009, y, z - .009]),
      [.003, .012, .015, .016, .015, .011, .009, .004], 8);
    t.tube(body, fold, edge, [.003, .005, .006, .009, .008, .005, .005, .003]);
    t.tube(body, welt, edge.map(([x, y, z]) => [x - sign * .004, y, z + .004]),
      [.0015, .002, .0025, .003, .0035, .003, .0025, .0015]);
    t.tube(body, 0x595452, [[.167 * sign, .072, .092], [.18 * sign, .115, .072],
      [.184 * sign, .186, .047], [.181 * sign, .263, .042]], [.001, .009, .007, .001]);
    t.tube(body, welt, [[.197 * sign, .527, .03], [.175 * sign, .558, .035],
      [.15 * sign, .571, .031], [.109 * sign, .585, .012]], [.002, .003, .003, .001]);
  }
  const top: Point[] = [];
  for (let i = -5; i <= 5; i++) top.push([.198 * Math.sin(i * .112), .2, .143 * Math.cos(i * .112) + .008]);
  t.tube(body, welt, top, top.map(() => .003));

  embroiderJonny(t, body);

  // Neck and the grey undershirt visible through the hood opening.
  t.oval(body, skin, [0, .635, .024], .064, .12, .063, 0, 16);
  t.shape(body, 0xbcb7b0, [
    [.49, .03, .042, .086], [.523, .088, .058, .067],
    [.548, .102, .067, .055], [.556, .09, .065, .054], [.559, .07, .047, .034],
  ], 20);
  // Dropped hood and a second nested fold at the nape.
  t.shape(body, 0x56514f, [
    [.322, .013, .02, -.11], [.344, .048, .038, -.124], [.407, .1, .063, -.135],
    [.489, .149, .071, -.129], [.541, .159, .079, -.101], [.585, .145, .067, -.095],
    [.617, .13, .045, -.095], [.624, .078, .041, -.09], [.591, .033, .02, -.09],
  ], 20);
  t.oval(body, 0x393636, [0, .609, -.066], .122, .026, .086, 0, 18);
  for (const s of [-1, 1]) {
    const roll: Point[] = [
      [0, .619, -.131], [.088*s, .61, -.11], [.128*s, .599, -.05],
      [.135*s, .59, .015], [.102*s, .566, .079], [.062*s, .526, .113],
      [.023*s, .496, .132], [-.011*s, .486, .133], [-.042*s, .483, .12],
    ];
    // One lip of the folded hood slips under the other at the V.
    if (s < 0) for (let i = 5; i < roll.length; i++) roll[i][2] -= .009;
    t.tube(body, fold, roll, [.019, .025, .026, .021, .018, .017, .015, .013, .001], 12);
    t.tube(body, cotton, roll.map(([x, y, z]) => [x, y + .008, z + .007]),
      [.026, .032, .036, .029, .023, .017, .014, .01, .001], 12);
    t.tube(body, welt, roll.map(([x, y, z], i) => [x - .002*s, y + .013, z + (i < 4 ? -.019 : .022)]),
      [.0028, .0035, .0035, .003, .003, .003, .002, .002, .001]);
    const eye = s > 0 ? .137 : .128;
    t.oval(body, 0x998e81, [.063*s, .531, eye], .008, .008, .0035, 0, 10);
    t.oval(body, 0x231f1e, [.063*s, .531, eye + .002], .0051, .0051, .003, 0, 10);
  }
}

/** Tonal embroidery following the front of the hoodie. */
function embroiderJonny(t: Tailor, body: THREE.Bone): void {
  const thread = (x0: number, stitches: [number, number][]) => {
    const path = stitches.map(([dx, dy]): Point => {
      const x = .041 + (x0 + dx) * .00185;
      const z = .004 + .132 * Math.sqrt(1 - (x / .195) ** 2);
      return [x, .38 + .00185 * dy, z + .0007];
    });
    t.tube(body, 0x9b9d8a, path, path.map(() => .00125), 5);
  };
  thread(0, [[1,4],[1.5,1.5],[3.5,0],[6,.2],[7.8,2],[8,11],[4,11]]);
  thread(10, [[4,8],[6.5,7],[7.5,4],[6.5,1],[4,0],[1.5,1],[.5,4],[1.5,7],[4,8]]);
  for (const x of [20, 30]) {
    thread(x, [[0,0],[0,8]]);
    thread(x, [[0,5],[2,7.5],[4.5,8],[6.5,7],[7,4.5],[7,0]]);
  }
  thread(39, [[0,8],[4,0]]);
  thread(39, [[8,8],[3,-2],[1,-3.3],[-.5,-3]]);
}

export function makeSleeve(t: Tailor, arm: THREE.Bone, forearm: THREE.Bone, s: number): void {
  // The elbow overlaps both sleeves even with the arm fully flexed in guard.
  t.shape(arm, cotton, [
    [-.072, .003, .003], [-.061, .043, .047], [-.035, .069, .069], [.016, .081, .085],
    [.052, .083, .084], [.12, .079, .081], [.205, .073, .073], [.248, .069, .068],
    [.263, .074, .069], [.281, .071, .068], [.32, .063, .065], [.342, .052, .052],
  ]);
  t.shape(arm, rib, [[.034, .082, .085], [.036, .084, .086], [.039, .084, .086], [.042, .083, .084]]);
  t.tube(arm, 0x706966, [[s*.075, .051, -.033], [s*.07, .134, -.035],
    [s*.068, .211, -.025], [s*.063, .253, -.022]], [.002, .0022, .002, .001]);
  t.oval(forearm, 0x5b5754, [0, .002, 0], .068, .066, .067, 0, 14);
  t.shape(forearm, cotton, [
    [-.012, .065, .062], [.027, .072, .072], [.054, .069, .07],
    [.068, .073, .072], [.081, .071, .071], [.114, .064, .065], [.146, .063, .062],
    [.163, .067, .066], [.18, .066, .065], [.198, .057, .058], [.221, .049, .05],
  ], 14);
  t.shape(forearm, rib, [
    [.175, .054, .054], [.188, .061, .061], [.202, .061, .06], [.232, .058, .058],
    [.247, .052, .052], [.254, .039, .039],
  ], 14);
}
