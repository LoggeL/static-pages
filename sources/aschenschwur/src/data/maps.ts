export interface Point {
  x: number
  y: number
}
export const W = 1600,
  H = 900
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
export const distance2 = (a: Point, b: Point) => (a.x - b.x) ** 2 + ((a.y - b.y) * 1.12) ** 2
export const inside = (a: Point, b: Point, r: number) => distance2(a, b) <= r * r
export const xy = (x: number, y: number): Point => ({ x, y })

// Interpolate the measured road centre, then use an arc-length table so that
// walking speed is independent of the spacing between landmarks.
export function route(points: number[][]) {
  const segments: (Point & { d: number })[] = []
  let length = 0
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [
      points[Math.max(0, i - 1)],
      points[i],
      points[i + 1],
      points[Math.min(i + 2, points.length - 1)],
    ]
    for (let n = i ? 1 : 0; n <= 20; n++) {
      const t = n / 20
      const axis = (j: number) =>
        b[j] +
        0.5 *
          t *
          (c[j] - a[j] + t * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + t * (3 * (b[j] - c[j]) + d[j] - a[j])))
      const x = axis(0),
        y = axis(1),
        last = segments.at(-1)
      if (last) length += Math.hypot(x - last.x, y - last.y)
      segments.push({ x, y, d: length })
    }
  }
  function at(travel: number) {
    const dist = clamp(travel, 0, length)
    let L = 0,
      R = segments.length - 1
    while (R - L > 1) {
      const m = (L + R) >> 1
      if (segments[m].d < dist) L = m
      else R = m
    }
    const a = segments[L],
      b = segments[R],
      ratio = (dist - a.d) / (b.d - a.d || 1)
    return {
      x: a.x + (b.x - a.x) * ratio,
      y: a.y + (b.y - a.y) * ratio,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    }
  }
  return { at, length }
}
const coords = (list: number[][]) => list.map(([x, y]) => xy(x, y))
export const maps = [
  {
    name: 'Totengracht',
    file: 'totengracht-1',
    ordinal: 'I',
    key: 'moor',
    require: 0,
    factor: 1,
    armor: 1,
    reward: 1,
    text: 'Zwei weite Kehren vor dem letzten Licht. Türme auf der Innenseite treffen länger.',
    path: route([
      [119, 296],
      [163, 323],
      [193, 356],
      [212, 405],
      [228, 475],
      [252, 523],
      [288, 569],
      [340, 599],
      [393, 608],
      [440, 600],
      [481, 575],
      [525, 526],
      [559, 463],
      [601, 380],
      [636, 319],
      [677, 280],
      [719, 259],
      [764, 258],
      [811, 274],
      [849, 307],
      [884, 363],
      [913, 437],
      [943, 504],
      [975, 555],
      [1021, 592],
      [1077, 615],
      [1131, 617],
      [1189, 597],
      [1236, 556],
      [1273, 507],
      [1308, 460],
      [1345, 432],
      [1398, 413],
      [1436, 386],
      [1489, 306],
      [1502, 279],
    ]),
    sites: coords([
      [355, 371],
      [428, 513],
      [137, 510],
      [595, 269],
      [751, 383],
      [832, 547],
      [559, 673],
      [987, 286],
      [1051, 464],
      [1195, 381],
      [1116, 711],
      [1356, 596],
    ]),
  },
  {
    name: 'Reifsee',
    file: 'reifsee',
    ordinal: 'II',
    key: 'lake',
    require: 5,
    factor: 1.1,
    armor: 1.2,
    reward: 1.35,
    text: 'Auf dem Eis ziehen die Toten schneller. Zwischen den Kehren schießt ein Turm auf zwei Abschnitte.',
    path: route([
      [97, 559],
      [139, 565],
      [176, 546],
      [200, 508],
      [245, 384],
      [301, 270],
      [345, 234],
      [415, 229],
      [528, 240],
      [644, 248],
      [677, 250],
      [701, 267],
      [702, 299],
      [681, 337],
      [607, 436],
      [532, 538],
      [520, 567],
      [530, 592],
      [566, 602],
      [629, 601],
      [905, 591],
      [954, 589],
      [992, 577],
      [1017, 544],
      [1042, 446],
      [1073, 323],
      [1096, 270],
      [1128, 239],
      [1166, 232],
      [1199, 250],
      [1221, 293],
      [1266, 369],
      [1316, 451],
      [1358, 491],
      [1395, 510],
      [1437, 509],
      [1490, 452],
    ]),
    sites: coords([
      [361, 374],
      [142, 389],
      [377, 536],
      [554, 332],
      [637, 525],
      [818, 304],
      [872, 479],
      [770, 686],
      [934, 373],
      [1151, 372],
      [1160, 533],
      [1344, 343],
    ]),
  },
  {
    name: 'Glutdom',
    file: 'glutdom',
    ordinal: 'III',
    key: 'cinder',
    require: 10,
    factor: 1.32,
    armor: 1.52,
    reward: 1.75,
    text: 'Die Glut härtet jede Rüstung. Halte die langen Geraden mit Flächenschaden und Kettenblitzen.',
    path: route([
      [138, 279],
      [201, 284],
      [560, 285],
      [610, 287],
      [641, 304],
      [660, 334],
      [658, 386],
      [643, 415],
      [601, 429],
      [423, 429],
      [384, 441],
      [352, 469],
      [343, 502],
      [343, 550],
      [357, 583],
      [396, 601],
      [442, 606],
      [1015, 606],
      [1095, 606],
      [1136, 594],
      [1154, 570],
      [1155, 511],
      [1143, 478],
      [1108, 462],
      [972, 459],
      [937, 449],
      [918, 424],
      [917, 365],
      [926, 320],
      [950, 294],
      [998, 285],
      [1354, 285],
      [1401, 282],
      [1443, 247],
      [1464, 212],
    ]),
    sites: coords([
      [425, 363],
      [218, 456],
      [536, 526],
      [621, 188],
      [752, 349],
      [844, 514],
      [1044, 370],
      [1258, 412],
      [1270, 575],
      [970, 706],
      [647, 691],
      [367, 696],
    ]),
  },
]
export type Region = (typeof maps)[number]
