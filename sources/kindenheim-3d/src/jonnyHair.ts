import type { Bone } from 'three';
import type { Tailor } from './boxers';

type P = [number, number, number];
const mm = ([x, y, z]: P): P => [x * .001, y * .001, z * .001];

/** Short tapered sides, with the longer top broken up into overlapping locks.
 * These are part of the skinned head so even the flyaways move in one draw. */
export function makeJonnyHair(t: Tailor, head: Bone): void {
  // The neckline wraps the back, clearing the ear and both temples.
  // y, lateral and sagittal radii, z offset, half opening, colour.
  const scalp = [
    [-62, 70, 76, -24, 2.15, 0x9e7561], [-44, 87, 94, -15, 1.94, 0x846355],
    [-17, 95, 107, -8, 1.63, 0x76584d], [4, 99, 110, -5, 1.29, 0x75564a],
    [24, 101, 114, -6, 1.16, 0x593e34], [39, 103, 116, -6, 1.09, 0x422c26],
    [51, 104, 119, -7, .93, 0x35231f], [65, 104, 121, -8, .59, 0x35231f],
    [75, 102, 122, -9, 0, 0x3c2823], [99, 94, 118, -10, 0, 0x392622],
    [124, 80, 104, -11, 0, 0x402c26], [145, 58, 78, -16, 0, 0x402c26],
    [157, 34, 43, -18, 0, 0x402c26], [160, 1, 1, -18, 0, 0x402c26],
  ];
  t.surface(head, scalp.length, 32, false, (j, u, p, color) => {
    const [y, rx, rz, dz, gap, tint] = scalp[j];
    const a = gap + (Math.PI - gap) * 2 * u;
    p.set(Math.sin(a) * rx, y, dz + Math.cos(a) * rz).multiplyScalar(.001);
    color.setHex(tint);
  });

  // Control points in mm. Each blade has its own tapered section and tip.
  const dark = 0x3b2925, mid = 0x49332c, light = 0x573d34, glint = 0x6a4e42;
  // One Catmull-Rom midpoint per interior span keeps the arcs smooth
  // without extra subdivisions at the short tapered ends.
  function smooth(path: P[], taper: number[], w: number): [P[], number[]] {
    const points: P[] = [], sizes: number[] = [];
    for (let i = 0; i < path.length; i++) {
      points.push(mm(path[i]));
      sizes.push(w * taper[i] * .001);
      if (i === 0 || i + 2 >= path.length) continue;
      const mid = (a: number, b: number, c: number, d: number) => (9 * (b + c) - a - d) / 16;
      const coord = (j: number) => mid(path[i-1][j], path[i][j], path[i+1][j], path[i+2][j]);
      points.push(mm([coord(0), coord(1), coord(2)]));
      sizes.push(w * mid(taper[i-1], taper[i], taper[i+1], taper[i+2]) * .001);
    }
    return [points, sizes];
  }
  function lock(color: number, normal: P, w: number, path: P[]): void {
    const [curve, widths] = smooth(path, [.31, .87, 1, .75, .41, .035], w);
    t.ribbon(head, color, curve, widths, widths.map(v => v * .53), normal, 7);
  }
  const front: P = [0, .7, 1];
  // Fringe fan. The part is off centre and the uneven tips stop above the brows.
  lock(mid, front, 18, [[-19,148,-14],[-51,138,39],[-72,117,75],[-81,90,81],[-80,65,75],[-76,49,71]]);
  lock(light, front, 16, [[-22,149,-7],[-52,136,51],[-69,110,86],[-70,83,91],[-66,56,89],[-58,38,86]]);
  lock(dark, front, 17, [[-12,156,-8],[-36,146,56],[-48,121,94],[-52,91,105],[-50,60,101],[-41,35,98]]);
  lock(mid, front, 15, [[-17,155,9],[-29,148,63],[-37,126,98],[-37,94,115],[-31,58,108],[-30,32,104]]);
  lock(light, front, 13, [[0,154,10],[-18,148,66],[-18,126,103],[-18,94,117],[-16,62,113],[-8,40,107]]);
  lock(dark, front, 17, [[8,151,-4],[-6,149,58],[-4,126,106],[0,92,116],[11,66,110],[16,47,105]]);
  lock(mid, front, 17, [[-32,148,12],[-12,151,62],[5,129,106],[16,100,115],[29,76,108],[40,55,98]]);
  lock(light, front, 13, [[-25,153,24],[-9,150,73],[10,126,110],[27,99,111],[41,80,100],[58,69,87]]);
  lock(mid, front, 18, [[-22,154,-9],[9,154,53],[34,131,90],[52,104,97],[64,78,89],[67,52,80]]);
  lock(light, front, 15, [[-21,156,-13],[17,155,37],[50,132,76],[67,108,84],[77,77,79],[86,64,61]]);
  lock(dark, front, 17, [[5,149,-24],[41,147,32],[68,129,61],[85,106,65],[97,77,54],[105,56,35]]);

  // The side and nape sweep down and back. Stagger the tips to break the silhouette.
  for (const s of [-1, 1]) {
    const side: P = [s, .75, 0];
    const sideLock = (color: number, w: number, path: P[]) =>
      lock(color, side, w, path.map(([x, y, z]) => [s * x, y, z]));
    sideLock(mid, 16, [[35,141,42],[70,121,64],[91,99,57],[97,79,51],[97,58,45],[93,41,49]]);
    sideLock(light, 17, [[12,151,21],[59,142,40],[88,117,39],[102,88,30],[104,66,23],[102,47,15]]);
    sideLock(mid, 20, [[14,144,-8],[56,148,17],[91,122,10],[106,95,5],[108,68,-7],[103,44,-14]]);
    sideLock(dark, 22, [[7,150,-23],[53,146,-15],[87,125,-20],[107,91,-27],[106,61,-38],[94,37,-49]]);
    sideLock(light, 16, [[16,151,-27],[60,141,-31],[91,113,-45],[99,86,-57],[92,57,-67],[85,42,-72]]);
    sideLock(mid, 19, [[6,153,-27],[51,143,-54],[81,116,-73],[89,89,-79],[81,63,-89],[73,39,-92]]);
    sideLock(dark, 16, [[3,151,-35],[38,146,-68],[63,116,-97],[71,82,-100],[64,53,-104],[50,35,-109]]);
    sideLock(mid, 19, [[0,149,-42],[26,142,-86],[40,112,-116],[45,84,-119],[39,55,-120],[34,35,-111]]);
  }
  lock(mid, [0,.6,-1], 27, [[-21,153,-38],[-12,142,-91],[-5,116,-119],[2,87,-130],[3,57,-126],[7,33,-114]]);

  // A handful of wisps stand away from the crown and curl back over the part.
  const strand = (color: number, w: number, path: P[]) =>
    t.tube(head, color, ...smooth(path, [.4, 1, .8, .45, .05], w), 5);
  lock(light, front, 12, [[-58,135,13],[-43,153,49],[-26,158,64],[-15,143,92],[-8,104,113],[-4,68,113]]);
  lock(mid, [0,1,.4], 13, [[-66,130,-11],[-42,153,-8],[-14,161,4],[12,158,26],[28,143,61],[39,129,72]]);
  lock(mid, [0,1,.4], 14, [[-40,142,-33],[-14,158,-26],[14,158,-22],[46,151,-4],[58,139,27],[64,129,31]]);
  lock(light, [0,1,-.4], 10, [[-53,132,-48],[-35,152,-49],[-8,161,-46],[6,157,-49],[29,147,-57],[37,127,-64]]);
  for (const s of [-1, 1]) {
    strand(mid, 6, [[55*s,136,35],[87*s,110,56],[98*s,85,47],[101*s,63,37],[98*s,31,34]]);
    strand(light, 4, [[73*s,127,13],[99*s,103,30],[108*s,86,24],[108*s,67,15],[105*s,55,11]]);
    strand(dark, 5, [[80*s,109,-35],[96*s,95,-38],[104*s,76,-47],[102*s,53,-53],[94*s,24,-58]]);
    strand(mid, 6, [[82*s,94,-62],[90*s,89,-83],[82*s,67,-91],[69*s,42,-97],[61*s,25,-102]]);
    strand(glint, 3, [[49*s,141,-14],[69*s,133,2],[92*s,114,11],[109*s,88,9],[107*s,63,4]]);
  }
  strand(mid, 6, [[-4,148,2],[-39,161,19],[-63,156,37],[-79,140,53],[-87,129,55]]);
  strand(dark, 4, [[-22,141,22],[-13,168,18],[-18,178,4],[-28,185,-4],[-27,195,-5]]);
  strand(mid, 3, [[-26,147,10],[-8,167,30],[9,172,26],[28,171,15],[40,167,2]]);
  strand(mid, 7, [[-48,123,53],[-73,134,76],[-89,130,79],[-105,132,77],[-117,143,72]]);
  strand(dark, 6, [[-63,109,66],[-82,115,76],[-98,110,71],[-118,106,64],[-131,112,54]]);
  strand(light, 4, [[-62,108,75],[-84,111,83],[-100,104,77],[-115,101,63],[-126,104,48]]);
  strand(glint, 3, [[-34,137,38],[-51,136,69],[-61,114,94],[-60,82,99],[-57,51,95]]);
  strand(glint, 3, [[-16,157,31],[-23,149,80],[-28,120,112],[-25,89,118],[-14,59,114]]);
  strand(light, 4, [[-27,155,18],[0,150,77],[19,120,114],[39,93,106],[55,79,99]]);
  strand(glint, 3, [[6,159,9],[39,146,62],[61,128,82],[78,101,81],[83,71,75]]);
}
