import { Color, MathUtils, type Bone } from 'three';
import type { Tailor } from './boxers';
import { makeJonnyHair } from './jonnyHair.ts';

type Point = [number, number, number];
type Profile = [y: number, width: number, depth: number, z: number, bridge?: number, radius?: number];
const { abs, sin, cos, sqrt, exp, PI } = Math;
const { lerp, smoothstep } = MathUtils;
const mm = (x: number, y: number, z: number): Point => [x * .001, y * .001, z * .001];
const soft = (x: number) => exp(-x * x);

// Cross sections in millimetres. The bridge, cheekbones, brow and chin are
// part of one surface so they form a continuous silhouette in side view.
const profile: Profile[] = [
  [-136, 4, 8, 62], [-134, 20, 28, 57], [-129, 35, 44, 49],
  [-122, 47, 56, 42], [-114, 56, 65, 36], [-106, 65, 72, 29],
  [-98, 72, 78, 22], [-90, 77, 83, 18], [-84, 81, 85, 17],
  [-78, 84, 86, 16], [-72, 85, 88, 14], [-65, 86, 89, 11],
  [-59, 87, 90, 9], [-54, 88, 92, 7, 2, 8], [-50, 89, 94, 6, 8, 10],
  [-47, 90, 95, 5, 21, 12], [-43, 91, 96, 4, 30, 13],
  [-38, 92, 97, 3, 32, 13], [-33, 93, 98, 2, 30, 12],
  [-27, 94, 100, 0, 27, 11], [-19, 95, 102, -1, 23, 10],
  [-11, 96, 103, -2, 18, 10], [-5, 96, 105, -3, 14, 11],
  [0, 96, 106, -4, 11, 12], [7, 96, 107, -5, 8, 14],
  [13, 97, 108, -5, 6, 16], [19, 97, 109, -6, 4, 18],
  [25, 98, 110, -6, 2, 20], [34, 98, 111, -7],
  [45, 98, 111, -7], [58, 97, 111, -8], [80, 94, 108, -11],
  [112, 79, 90, -13], [140, 47, 50, -15], [147, .2, .2, -17],
];

function relief(x: number, y: number, bridge = 0, radius = 1): number {
  const d = abs(x);
  return bridge * soft(d / radius)
    + 12 * soft((d - 13) / 7) * soft((y + 43) / 6)
    + 7 * soft((d - 49) / 25) * soft((y + 24) / 17)
    - 8 * soft((d - 35) / 22) * soft(y / 12)
    + 5 * soft((d - 36) / 26) * soft((y - 19) / 11)
    + 4 * soft(d / 32) * soft((y + 76) / 12)
    + 3 * soft(d / 29) * soft((y + 112) / 11);
}

function front(x: number, y: number): number {
  const k = profile.findIndex(p => p[0] >= y);
  const a = profile[k - 1], b = profile[k];
  const depth = ([h, rx, rz, z, bridge, radius]: Profile) =>
    z + rz * sqrt(Math.max(0, 1 - (x / rx) ** 2)) + relief(x, h, bridge, radius);
  return lerp(depth(a), depth(b), (y - a[0]) / (b[0] - a[0]));
}

function eyes(t: Tailor, head: Bone, lids: Bone, s: number): void {
  // Shape the upper and lower lid around the eye, tapering at the corners.
  const contour = (u: number, top: boolean): Point => {
    const x = 36 * s + 18.5 * u;
    const y = 1.7 * s * u + (top ? 6.8 : -5.6) * (1 - u * u);
    return mm(x, y, front(x, y) + 1.4);
  };
  t.surface(lids, 7, 16, false, (j, u, p, color) => {
    const a = u * 2 - 1;
    const x = 36 * s + 18.5 * a;
    const y = 1.7 * s * a + lerp(-5.6, 6.8, j / 6) * (1 - a * a);
    const depth = 1.3 + 4.7 * (1 - a * a) * sin(PI * j / 6);
    p.set(x * .001, y * .001, (front(x, y) + depth) * .001);
    color.setHex(0xf3e7d8).multiplyScalar(1 - .27 * Math.pow(a, 4) - .18 * (j / 6) ** 3);
  });
  const irisX = 35 * s - 1;
  const z = front(irisX, 0) + 6.1;
  t.oval(lids, 0x3e3029, mm(irisX, .8, z), .007, .0068, .0028, 0, 16);
  t.oval(lids, 0x201c1a, mm(irisX, 1, z + 2.2), .0045, .0045, .0017);
  t.oval(lids, 0xffffed, mm(irisX + 2.1, 3.2, z + 3.8), .0015, .00145, .001, 0, 8);
  const line = [-1, -.75, -.5, -.25, 0, .25, .5, .75, 1];
  t.tube(lids, 0x704638, line.map(a => contour(a, true)), line.map(a => .0007 + .0007 * (1 - a * a)), 5);
  t.tube(lids, 0xb67962, line.map(a => contour(a, false)), line.map(() => .0007), 5);
  const brow = [[13, 20], [19, 22], [28, 23], [39, 24.5], [50, 24], [58, 21], [65, 17]];
  const arch = brow.map(([x, h]) => {
    const y = h + (s === 1 ? .9 : -.5);
    return mm(x * s, y, front(x, y) + 1.2);
  });
  t.ribbon(head, 0x533932, arch, [.0015, .0046, .0049, .0046, .0037, .0024, .0003],
    [.001, .0028, .0035, .003, .0027, .0021, .0003], [s * .28, 0, 1], 7);
}

function mouth(t: Tailor, head: Bone): void {
  const line = (x: number) => -77 + 3.1 * (x / 32) ** 2 + x * .037 - soft(x / 6);
  t.surface(head, 7, 20, false, (j, u, p, color) => {
    const x = 33 * (u * 2 - 1);
    const taper = sin(PI * u);
    const h = [-9, -6, -2, 0, 1.5, 4.5, 7][j];
    const y = line(x) + taper * h + (j > 4 ? 1.6 * soft((abs(x) - 8) / 5) : 0);
    const dz = [.25, 3.7, 4.1, 2.8, 4.3, 3.1, .2][j];
    p.set(x * .001, y * .001, (front(x, y) + dz * taper + .4) * .001);
    color.setHex([0xbc7e69, 0xd78d7f, 0xcb7d72, 0x743f37, 0x955445, 0xa76252, 0xc07e6b][j]);
  });
  const path = Array.from({length: 17}, (_, i) => {
    const x = (i - 8) * 4.25, y = line(x);
    return mm(x, y, front(x, y) + 1.2 + 3.1 * sin(PI * i / 16));
  });
  t.tube(head, 0x5a322d, path, path.map((_, i) => .00065 + .0008 * sin(PI * i / 16)), 6);
}

export function makeJonnyHead(t: Tailor, head: Bone, skin: number): Bone {
  const base = new Color(skin);
  const cheeks = new Color(0xe19a81), socket = new Color(0x986551), beard = new Color(0x423738);
  t.surface(head, profile.length, 76, true, (j, u, point, tint) => {
    const [y, rx, rz, offset, bridge, radius] = profile[j];
    const theta = 2 * PI * (u - .5);
    const a = theta - .69 * sin(theta);
    const x = rx * sin(a), d = abs(x);
    const z = offset + rz * cos(a);
    const face = smoothstep(cos(a), 0, .55);
    point.set(x * .001, y * .001, (z + face * relief(x, y, bridge, radius)) * .001);
    const flush = soft((d - 51) / 24) * soft((y + 28) / 21) + soft(x / 20) * soft((y + 43) / 8);
    const shadow = soft((d - 35) / 24) * soft(y / 13);
    const chin = smoothstep(-y, 88, 123) * (.62 + .4 * soft(x / 35));
    const jaw = smoothstep(-y, 64 - d * .35, 122 - d * .47) * .56;
    const upperLip = .39 * soft((d - 15) / 18) * soft((y + 64) / 6);
    const grain = .96 + .068 * sin(x * 13.41 + y * 4.713);
    const stubble = Math.min(.94, Math.max(chin, jaw, upperLip) * grain) * smoothstep(z, -54, 20);
    tint.copy(base).lerp(cheeks, flush * face).lerp(socket, shadow * .68 * face)
      .lerp(beard, stubble).multiplyScalar(.82 + .18 * smoothstep(y, -132, -94));
  });
  const lids = t.joint('Eyes');
  for (const s of [-1, 1]) {
    eyes(t, head, lids, s);
    t.oval(head, 0x8b5647, mm(12 * s, -47, front(12, -47)), .0047, .0021, .0026, -.2 * s, 10);
    t.oval(head, skin, mm(96 * s, -13, -12), .0168, .034, .023, -.22 * s, 18);
    t.oval(head, 0xc18068, mm(108 * s, -12, -8), .007, .023, .014, -.18 * s, 18);
    t.tube(head, 0xe7a283, [[98,-35,1], [110,-16,3], [116,1,1], [116,13,-8], [114,12,-21], [110,-1,-27], [104,-22,-26]]
      .map(([x, y, z]) => mm(x * s, y, z)), [.001, .0027, .0036, .004, .004, .0035, .001], 7);
  }
  mouth(t, head);
  makeJonnyHair(t, head);
  return lids;
}
