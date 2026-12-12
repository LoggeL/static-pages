import type { Painter, Pose } from './contract'

// Syrith, die Mondhäuterin. The ribs hold a sliver of the old moon.
// The lines inside the torn pinions become visible when the skin peels off.
type C = CanvasRenderingContext2D
type Ink = string | CanvasGradient
type Knot = [x: number, y: number, radius: number]
const { sin, cos, PI, atan2, hypot } = Math
const iron = '#090919'
const gold = '#bf9356'
const shine = '#f6d79c'
const shapes = new Map<string, Path2D>()

// Static engravings are reused across every vertebra and every frame.
// No Path2D construction at module load (the simulation can run in Node).
function plate(c: C, d: string, fill: Ink | null, edge?: Ink, width = 0.7) {
  let path = shapes.get(d)
  if (!path) {
    path = new Path2D(d)
    shapes.set(d, path)
  }
  if (fill) {
    c.fillStyle = fill
    c.fill(path)
  }
  if (edge) {
    c.strokeStyle = edge
    c.lineWidth = width
    c.stroke(path)
  }
}

function cut(c: C, d: string, ink: Ink, w = 0.6) {
  plate(c, d, null, ink, w)
}

function shade(c: C, y0: number, y1: number, ...inks: string[]) {
  const gradient = c.createLinearGradient(0, y0, 0, y1)
  inks.forEach((v, i) => gradient.addColorStop(i / (inks.length - 1), v))
  return gradient
}

function halo(c: C, x: number, y: number, r: number, ink: string, fade: number) {
  const light = c.createRadialGradient(x, y, 0, x, y, r)
  light.addColorStop(0, ink)
  light.addColorStop(1, ink + '00')
  const alpha = c.globalAlpha
  c.globalAlpha *= fade
  c.fillStyle = light
  c.fillRect(x - r, y - r, 2 * r, 2 * r)
  c.globalAlpha = alpha
}

function spark(c: C, x: number, y: number, radius: number, tone: Ink) {
  c.save()
  c.translate(x, y)
  c.scale(radius, radius)
  plate(c, 'M0 -1.35 Q.06 -.13 .94 0 Q.06 .09 0 1.35 Q-.08 .11 -.94 0 Q-.09 -.14 0 -1.35Z', tone)
  c.restore()
}

function palette(c: C, stars: boolean, hurt: number) {
  const lit = hurt > 0.36
  const ivory = stars ? '#daf6ff' : '#eee1c6'
  const rune = stars ? '#7eefff' : '#e6abff'
  const jewel = stars ? '#416aff' : '#ad4dff'
  return {
    stars,
    rune,
    jewel,
    ivory,
    metal: shade(
      c,
      -10,
      10,
      lit ? '#f3e7e5' : stars ? '#a0dfff' : '#aaa0c8',
      stars ? '#423777' : '#453461',
      stars ? '#171634' : '#211935',
      '#080a19',
      '#453455',
    ),
    bone: shade(
      c,
      -12,
      12,
      '#fffdec',
      lit ? '#fff7de' : stars ? '#9cc0dc' : '#b6a58e',
      stars ? '#575881' : '#796362',
      '#241e35',
    ),
    horn: shade(c, -24, -2, ivory, stars ? '#5d8dc7' : '#8b766b', '#302741', '#11132a'),
    fire: shade(c, -9, 8, '#fff9ff', rune, jewel, stars ? '#3d62db' : '#6530ad'),
    brass: shade(c, -10, 9, shine, '#a6724b', '#553730', '#93663e'),
  }
}
type Colors = ReturnType<typeof palette>

// The far pinion is foreshortened. The loose membrane bows under the rays.
function wing(c: C, m: Colors, p: Pose, t: number, far: boolean) {
  const beat = sin(1.65 * t + (far ? 0.8 : 0)) + 0.66 * p.walk * sin(p.stride - 0.7)
  const astral = m.stars || p.cast > 0.2
  c.save()
  if (far) {
    c.translate(1, -11)
    c.rotate(0.29 + beat * 0.035 + p.cast * 0.06)
    c.scale(0.86, 0.92)
  } else {
    c.translate(-12, -9)
    c.rotate(-0.033 + beat * 0.058 + p.cast * 0.125)
    c.transform(1, 0.025 * sin(t * 1.3), -0.048 * beat, 1, 0, 0)
  }
  const leather = shade(
    c,
    -34,
    17,
    m.stars ? '#479fdd' : '#9178b1',
    m.stars ? '#3d3279' : '#40275a',
    '#19152f',
    '#08091a',
  )
  plate(
    c,
    'M1 4 Q-10 -25 -29 -32 C-42 -31 -52 -12 -53 -2 Q-43 -11 -47 1 L-43 -2 Q-41 4 -43 11 Q-32 1 -31 10 L-29 8 Q-24 13 -25 19 C-15 9 -14 20 -12 22 L-11 17 L-5 21Z M-34 -7 Q-36 -3 -34 0 L-32 -5Z M-45 -15 L-48 -8 L-44 -11Z M-23 4 L-21 7 L-20 1Z',
    leather,
    iron,
    1.6,
  )
  plate(
    c,
    'M-49 -7 Q-43 -25 -31 -29 Q-38 -19 -41 -11 L-40 -17Z M-38 -1 Q-35 -19 -30 -25 C-31 -16 -28 -15 -28 -6 L-33 -14Z M-19 -3 L-26 -21 Q-16 -12 -16 -5Z',
    m.stars ? '#6698de59' : '#b576d746',
  )
  cut(c, 'M-52 -2 Q-46 -10 -44 -4 M-42 10 Q-35 3 -32 7 M-29 9 L-24 17 Q-19 13 -17 15', '#9c87c2', 0.6)
  if (p.detail && !far) {
    cut(
      c,
      'M-44 -9 Q-39 -18 -33 -23 L-39 -12 M-39 -3 Q-38 -10 -33 -14 L-34 -11 M-32 -19 L-34 -9 L-31 -6 L-31 -2 M-24 -13 Q-20 -7 -19 0 M-16 -9 L-15 -4 L-12 -3',
      '#ead8f041',
      0.47,
    )
    cut(
      c,
      'M-43 -14 L-46 -11 M-38 -1 L-38 -3 L-35 -6 M-31 -17 L-30 -15 L-31 -9 L-30 -5 M-18 -.5 L-19 -3 M-15 .5 L-13 5 L-12 5',
      '#100f208c',
      0.66,
    )
    plate(
      c,
      'M-50 -7 L-46 -14 L-48 -8Z M-40 7 L-37 -2 L-36 4Z M-26 13 L-29 0 L-25 8Z M-18 7 L-21 1 L-17 5Z',
      '#baa3d225',
    )
  }
  if (astral && !far) {
    c.save()
    c.globalAlpha *= m.stars ? 0.95 : p.cast
    halo(c, -30, -15, 17, '#5842e7', 0.48)
    cut(
      c,
      'M-48 -9 L-41 -17 L-36 -15 L-30 -21 L-21 -12 L-25 -5 L-17 1 L-11 -7 M-41 -17 L-35 -26 M-25 -5 L-37 -2 L-36 -15 M-21 -12 L-11 -7',
      '#9bdfff',
      0.54,
    )
    for (let i = 0; i < 21; i++) {
      const u = i * 7.6
      spark(
        c,
        -31 + sin(u) * 9 + cos(u * 0.4) * 6,
        -12 + cos(u * 1.8) * 11,
        0.38 + 0.18 * sin(t * 2.8 + u),
        '#eafcff',
      )
    }
    for (const [x, y] of [
      [-48, -9],
      [-41, -17],
      [-36, -15],
      [-30, -21],
      [-21, -12],
      [-25, -5],
      [-37, -2],
      [-17, 1],
    ]) {
      spark(c, x, y, 1.36 + 0.42 * sin(t * 3 + x), '#fbffff')
    }
    c.restore()
  }
  // Three hooked fingers and the ossified leading edge.
  const spur = m.stars ? '#97dbea' : '#c0a796'
  plate(
    c,
    'M-28 -29 C-43 -29 -51 -8 -54 1 C-54 -12 -44 -29 -32 -33 Q-28 -33 -30 -24 C-38 -11 -39 7 -44 14 Q-41 1 -41 0 Q-38 -22 -28 -29Z M-29 -28 C-28 -15 -21 -5 -25 21 L-24 12 Q-24 2 -29 -12Z M-28 -25 Q-19 -10 -11 17 Q-15 -12 -28 -25Z',
    shade(c, -28, 17, spur, '#554b65', iron),
    iron,
    1,
  )
  cut(
    c,
    'M-54 1 C-52 -11 -44 -28 -33 -31 M-31 -27 Q-39 -13 -40 0 M-28 -21 Q-24 -10 -24 -2',
    m.stars ? '#d0efff' : '#dbbf9c',
    0.66,
  )
  plate(
    c,
    'M3 3 Q-5 -2 -8 -14 L-9 -21 L-11 -20 Q-14 -24 -27 -27 L-32 -23 L-32 -28 L-42 -26 L-37 -30 L-45 -34 Q-30 -32 -39 -44 Q-30 -40 -29 -34 Q-27 -38 -27 -39 L-24 -32 Q-14 -31 -5 -24 L-5 -29 L-2 -23 L-1 -24 L-3 -18 Q-2 -10 4 -5Z',
    shade(c, -37, 2, spur, '#514460', '#222039', iron),
    iron,
    1.35,
  )
  cut(
    c,
    'M-43 -33 L-32 -31 L-37 -42 Q-31 -39 -30 -31 Q-18 -32 -6 -23 M-2 -21 Q-6 -15 3 -6 M-23 -29 L-11 -24',
    m.ivory,
    0.88,
  )
  plate(c, 'M-34 -29 L-30 -34 L-26 -30 L-29 -26Z M-12 -26 L-9 -28 L-8 -23 L-11 -21Z', m.brass, '#382536', 0.65)
  plate(c, 'M-32 -30 L-30 -33 L-28 -30 L-29 -28Z', m.rune)
  if (!far) {
    cut(c, 'M-35 -28 Q-38 -13 -23 -25 Q-17 -12 -8 -21 M-35 -28 Q-35 -18 -23 -25', gold, 0.42)
    for (let i = 0; i < 3; i++) {
      c.save()
      c.translate(i === 0 ? -31 : i === 1 ? -24 : -15, i === 0 ? -21 : i === 1 ? -25 : -18)
      c.rotate(0.15 * cos(t * 2 - i) + 0.13 * p.walk * cos(p.stride - i))
      plate(c, 'M0 0 L.45 3 L1.2 4.8 L0 7.9 L-1.2 4.8 L-.45 3Z', gold, iron, 0.35)
      cut(c, 'M0 4 L0 6', m.rune, 0.9)
      c.restore()
    }
  }
  c.restore()
}

// Baseline points run along the outside coil, then return across the front.
// The last six vertebrae can lift freely; the weight-bearing ones stay level.
const coil: Knot[] = [
  [-9, -38, 13],
  [-2, -36, 12.6],
  [6, -35, 12.2],
  [14, -35, 11.9],
  [21, -36, 11.7],
  [29, -36, 11.4],
  [36, -36, 11],
  [42, -35, 10.7],
  [47, -32, 10.2],
  [50, -28, 10],
  [50, -23.6, 9.9],
  [47, -19.8, 9.7],
  [42, -16.8, 9.4],
  [36, -14.6, 9],
  [30, -13.1, 8.7],
  [23.5, -12, 8.5],
  [17.5, -11.2, 8.2],
  [11.5, -10.6, 8],
  [5.5, -10.3, 7.7],
  [0, -10.2, 7.5],
  [-5.4, -10.3, 7.2],
  [-10.8, -10.6, 7],
  [-16, -10.9, 6.7],
  [-21, -11.3, 6.4],
  [-26, -11.6, 6.1],
  [-30.7, -12.1, 5.7],
  [-35.3, -12.7, 5.2],
  [-39.5, -13.4, 4.9],
  [-43.5, -14.5, 4.5],
  [-47.6, -16.1, 4.2],
  [-51.4, -18.1, 3.9],
  [-54.8, -20.5, 3.5],
  [-57.8, -23.4, 3],
  [-60.2, -26.4, 2.4],
]

const sigils = [
  'M0 -3.4 L2.1 0 L0 3.4 L-2.1 0Z M-1.6 0 L3 0',
  'M0 -3.6 L0 3.5 M-2.4 -1.8 L0 .3 L2.4 -1.8 M-1.8 2.3 L0 1.1 L1.8 2.3',
  'M1 -3 L-1.2 -1.7 L1.4 1.7 L-.7 3 M-1.9 1.2 L2.1 -1.2',
]

function scales(c: C, m: Colors, p: Pose, points: Knot[], throat: boolean) {
  // A broad undercoat bridges the overlapping lamellae at the sharp bend.
  c.beginPath()
  c.moveTo(points[0][0], points[0][1])
  for (let i = 1; i < (throat ? points.length : 26); i++) c.lineTo(points[i][0], points[i][1])
  c.lineWidth = throat ? 15.5 : 11.6
  c.strokeStyle = iron
  c.stroke()

  // The return coil passes in front of the upper one.
  for (let j = points.length - 1; j >= 0; j--) {
    const i = throat ? j : (j + 11) % points.length
    const [x, y, r] = points[i]
    const prev = points[Math.max(0, i - 1)]
    const next = points[Math.min(i + 1, points.length - 1)]
    const a = atan2(next[1] - prev[1], next[0] - prev[0])
    const front = !throat && i > 10
    const band = throat ? i === 3 : i === 5 || i === 15 || i === 24 || i === 30
    const k = Math.max(0.68 * r, 0.61 * hypot(next[0] - prev[0], next[1] - prev[1]))
    c.save()
    c.translate(x, y)
    c.rotate(a)
    c.scale(k / 10, ((front ? -1 : 1) * r) / 10)
    if (throat || i < 10 || i > 23) {
      c.save()
      c.scale(1, (throat ? 1.42 : 1.15) - (i % 2) * 0.27)
      plate(c, 'M-6 -5 Q-8 -12 -13 -14 C-7 -14 1 -11 4 -5Z', m.horn, iron, 1)
      cut(c, 'M-13 -14 Q-6 -14 -1 -9', band ? shine : m.ivory, 0.8)
      c.restore()
    }
    plate(
      c,
      'M-7 0 L-6 -8 Q-1 -11.6 6 -9.4 L5 -8 Q6 -4 11 -3 L13.5 -.4 L9 1 Q8 8 2 10 L-5 9Z',
      band ? m.brass : m.metal,
      iron,
      1,
    )
    plate(c, 'M-6 -1 L-3 -8 C.6 -9.5 5 -5 12 -1 Q7 1 4 5 L-3 4Z', m.metal, band ? gold : '#13112b', 0.68)
    cut(
      c,
      'M-4 -8 Q-1 -11 5 -9.5 M-3 -7 L2 -5 L8 -2.8 M-1 5 L4 6 L7 4',
      band ? shine : m.stars ? '#90c4f8' : '#9d92ad',
      0.64,
    )
    if (p.detail || throat) {
      cut(c, 'M3 -8 L5 -7 M.5 -5 L4 -3 L8 -2 M1 7.5 L5 7 M2 9 L4 8', '#b69f8b', 0.45)
      cut(c, 'M3 -9 L4 -7.5 L3 -6 M6 -2 L10 -1 M1 4 L5 3 L7 1', '#0c0b21', 0.5)
    }
    if (band || (m.stars && i % 3 === 1 && i < 29)) {
      c.translate(8.7, -0.83)
      c.scale(0.75, 0.77)
      const rune = sigils[Math.floor(i / 3) % 3]
      halo(c, -0.5, 0, 7.5, m.jewel, 0.6 + 0.17 * sin(p.t * 3 - i * 0.29))
      cut(c, rune, m.rune, 0.96)
      if (m.stars) spark(c, 0.5, -0.4, 1.52, '#fff')
    }
    c.restore()
  }
}

function tail(c: C, m: Colors, p: Pose, t: number, x: number, y: number) {
  const links: Knot[] = coil.map(([u, v, r], i) => {
    const hinge = Math.max(0, 1 - i / 8)
    const free = Math.max(0, (i - 23) / 10)
    const swim = sin(p.stride - i * 0.29) * p.walk
    const breathe = sin(1.7 * t - i * 0.24)
    return [
      u + (x + 9) * hinge + (1 - hinge) * (swim * 3.95 + breathe * 1.5) + free * p.cast * 1.8,
      v +
        (y + 46) * hinge +
        (1 - hinge) * (breathe + 2.8 * swim) * Math.max(0.29, Math.min(1, (12 - i) * 0.2)) +
        free * (3 * breathe + 3.6 * swim - 3 * p.cast + 1.5),
      r,
    ]
  })
  scales(c, m, p, links, false)
  // An old votive clasp at the turn of the coil.
  c.save()
  c.translate(links[10][0], links[10][1])
  c.rotate(0.17 * sin(t * 1.67 - 1) + 0.21 * p.walk * cos(p.stride))
  plate(c, 'M-9 -4 Q-2 -8 2 -12 L4 -6 L9 -9 Q7 -3 9 0 L6 1 Q6 5 1 10 L-1 4 L-6 7 L-4 0Z', m.metal, iron, 1)
  cut(c, 'M-7 -4 Q-2 -6 1 -10 L2 -5 L7 -7 M6 -3 L6 -1 L4 .5 L3 5 L1 8 L0 4', gold, 0.8)
  plate(c, 'M-3 -3 L2 -5 L4 -1 L1 4Z', m.fire, gold, 0.62)
  spark(c, 0.7, -2, 1.35, '#fff')
  c.restore()
  const [u, v] = links[links.length - 1]
  c.save()
  c.translate(u, v)
  c.rotate(0.23 * sin(1.7 * t - 8.8) + 0.16 * p.walk * sin(p.stride - 10.25) + 0.24 * p.cast)
  plate(
    c,
    'M2 3 L-5 2 L-9 4 L-7 -.2 C-14 -7 -8 -15 -3 -20 Q-8 -10 -1 -6 L2 -8 L-.5 -4 L4 .3Z',
    m.bone,
    iron,
    1.25,
  )
  cut(c, 'M-9 3 L-6 0 Q-13 -7 -3 -20 M-8 -5 L-3 -2 L-5 -7', m.ivory, 0.78)
  plate(c, 'M-4 0 L-5 -3 L-2 -5 L.6 -2 L-1 1Z', m.jewel, gold, 0.7)
  cut(c, 'M-4 -1 L-3.8 -3 L-2 -4', m.ivory, 0.63)
  if (p.detail) {
    cut(c, 'M-7 -6 L-9 -8 L-7 -8 L-6 -11 M-4 -5 L-3 -7 L-2 -6 M-1 1 L2 -2', '#4e3b57', 0.44)
  }
  c.restore()
}

// A hinged fan of ivory ribs clasps the lunar cavity from both sides.
function ribs(c: C, m: Colors, lower: boolean, opening: number) {
  c.save()
  if (lower) c.rotate(PI)
  c.translate(0, -opening * 3)
  for (let i = 0; i < 4; i++) {
    c.save()
    c.rotate((i - 1.5) * 0.53 + 0.11)
    c.translate(-3, -19)
    c.rotate(0.25 * opening)
    c.scale(i === 1 ? 1 : 0.88, i === 3 ? 1.16 : 0.89)
    plate(c, 'M-4 -2 Q-2 -4 2 -3 L3 -1 Q10 1 7 11 Q6 4 -.6 3 Q-4 3 -4 -2Z', m.bone, iron, 1.24)
    cut(c, 'M-4 -2 L-1 -3 L1 -2 M3 .2 Q8 2 7 10', m.ivory, 0.85)
    cut(c, 'M-2 2 L1 .5 L2 -1 M3 2 L5 4', '#463349', 0.56)
    plate(c, 'M-.5 3 L2 -2 L3.7 -.6 L2 3.5Z', gold, '#241931', 0.45)
    c.restore()
  }
  c.restore()
}

function moon(c: C, m: Colors, p: Pose, t: number) {
  const opening = 0.24 * (0.5 + 0.5 * sin(t * 1.8)) + p.cast * 0.76
  plate(
    c,
    'M-26 -1 C-27 -17 -16 -22 -8 -24 Q1 -25 7 -22 L12 -24 L11 -20 Q24 -14 24 -7 L27 -4 L23 -2 Q26 16 11 19 L9 23 L5 22 Q-6 26 -18 15 L-25 16 L-22 12 Q-24 8 -26 -1Z',
    m.metal,
    iron,
    1.5,
  )
  cut(c, 'M-25 -5 Q-23 -20 -10 -20 M13 -17 Q24 -13 21 -3 M-15 17 Q0 26 15 15', gold, 1.2)
  c.fillStyle = '#090921'
  c.beginPath()
  c.arc(0, 0, 19.5, 0, PI * 2)
  c.fill()
  c.strokeStyle = m.jewel
  c.lineWidth = 0.75
  c.stroke()
  halo(c, 0, 0, 28 + opening * 6, m.jewel, 0.7 + 0.28 * opening)
  halo(c, -3, 1, 21, m.stars ? '#69f8ff' : '#ffbd6c', 0.59 + 0.3 * opening)
  c.save()
  c.rotate(-0.43 + 0.06 * sin(t * 0.81) + 0.74 * p.cast)
  c.scale(0.95 + opening * 0.12, 0.95 + opening * 0.12)
  const crescent = shade(
    c,
    -15,
    16,
    '#ffffec',
    m.stars ? '#c1ffff' : '#fff1aa',
    m.stars ? '#58e4ff' : '#f8aa58',
    '#fffdf1',
  )
  plate(
    c,
    'M10 -12.4 C1 -19 -15 -14 -16 -1 C-17 14 -1 22 11.8 10.5 C-5 15 -7 -14 10 -12.4Z',
    crescent,
    '#fffde3',
    1.36,
  )
  cut(c, 'M0 -14.5 Q-13 -12 -13 0 Q-12 11 0 13.2 M-13 3 L-8 8 L-3 8', '#fffde5', 0.7)
  if (p.detail) {
    cut(
      c,
      'M-10 -6 L-8 -4 L-8 -1 L-7 .4 M-15 0 L-11 0 L-10 3 L-13 5 M-3 12 L.5 14 L3 12.5 M-2 -10 L.5 -13.8',
      '#855e6059',
      0.5,
    )
  }
  if (m.stars) {
    cut(c, 'M8 -13 A15.4 15.4 0 0 1 10 12 M-13 -8 L1 12 L13 -5 L-13 -8Z', '#d2ffff', 0.7)
    spark(c, -13, -8, 2.5, '#fff')
    spark(c, 13, -5, 2.3, '#fff')
  }
  halo(c, 6, -0.4, 9 + opening * 4, m.jewel, 0.98)
  spark(c, 6, -0.4, 4.3 + 0.47 * sin(t * 3) + opening * 2, '#fffde7')
  c.restore()
  ribs(c, m, false, opening)
  ribs(c, m, true, opening)
  halo(c, -7, 0.4, 20, m.stars ? '#b7fbff' : '#ffb253', 0.23 + opening * 0.26)
}

function horn(c: C, m: Colors, far: boolean, detail: boolean) {
  c.save()
  if (far) {
    c.translate(9, -5)
    c.rotate(0.05)
    c.scale(0.72, 0.89)
  }
  plate(
    c,
    'M3 -5 Q-11 -3 -20 -10 C-28 -16 -26 -21 -34 -25 Q-25 -24 -20 -18 L-14 -16 Q-17 -20 -16 -24 Q-11 -15 -3 -16 L4 -11Z',
    m.horn,
    iron,
    1.4,
  )
  cut(c, 'M-34 -25 Q-23 -22 -21 -17 Q-13 -12 -6 -11 M-16 -23 Q-11 -16 -3 -15 L2 -12', m.ivory, 0.83)
  cut(c, 'M-23 -18 Q-16 -10 -10 -9 M-20 -17 Q-19 -13 -14 -12 M-13 -14 L-9 -12', '#b69b90', 0.57)
  plate(
    c,
    'M-14 -15 L-11 -15 Q-8 -13 -12 -6 L-16 -8 Q-12 -12 -14 -15Z M-7 -16 L-5 -16 Q-2 -10 -5 -5 L-8 -6 Q-5 -11 -7 -16Z',
    gold,
    '#281631',
    0.86,
  )
  cut(c, 'M-13 -14 Q-11 -12 -15 -8 M-6 -15 Q-3 -10 -7 -6', shine, 0.66)
  if (detail) {
    cut(
      c,
      'M-11 -14 L-13 -12 L-12 -11 L-15 -9 M-5 -13 L-6 -11 L-4 -9 L-7 -7 M-22 -15 L-20 -17 L-19 -15 L-18 -14 M-28 -21 L-27 -20 L-25 -21',
      '#562f40',
      0.46,
    )
    cut(c, 'M-23 -17 L-22 -18 L-20 -15 M-18 -15 L-17 -12 M-11 -11 L-7 -9 M-11 -8 L-9 -6', '#d2bd996d', 0.49)
  }
  c.restore()
}

function maw(c: C, m: Colors, p: Pose, t: number) {
  const gape = 0.22 + p.cast * 0.43 + 0.046 * sin(t * 2.3) + 0.036 * p.walk * cos(p.stride)
  c.save()
  c.translate(3, 3)
  c.rotate(gape * 0.5)
  c.scale(1, 0.53 + gape * 1.2)
  plate(c, 'M-3 -6 Q8 -7 27 -6 L17 -3 Q8 -1 24 6 L-2 8Z', '#190b2b', iron, 1)
  plate(c, 'M1 1 L7.5 -4 L18 -3 L14 -1 L18 3 L8 3Z', m.fire)
  c.restore()
  c.save()
  c.translate(3, 3)
  c.rotate(gape)
  plate(
    c,
    'M-4 -3 L8 0 L12 -2 L14 1 L17 -1 L19 2 L22 -2 L23 1 L28 -3 L27 1 L32 -2 Q34 4 28 7 L14 8.5 L10 12 L9 8 L0 9 L-8 12Z',
    m.bone,
    iron,
    1.28,
  )
  cut(c, 'M5 .8 L9 2 L26 3 L32 .6 M17 6 L28 4 L30 2 M2 6 L7 4', m.ivory, 0.94)
  cut(c, 'M9 8 L14 4 L19 5 M26 7 L26 5 L29 6', '#49394a', 0.72)
  plate(c, 'M2 4 Q10 1 17.5 2 L11 4 L7 8Z', '#292039')
  cut(c, 'M4 5 L11 3 L8 6', m.rune, 0.96)
  c.restore()

  c.save()
  c.translate(17, 3.2)
  c.rotate(0.2 * gape + 0.035 * sin(t * 3.4))
  c.scale(0.75 + 0.21 * sin(t * 1.9) + 0.08 * p.cast, 0.46 + 0.74 * gape)
  plate(
    c,
    'M-2 0 C8 -2 9 4.1 16 3.8 Q21 3.6 24 1 Q21 5 18 5 Q23 6 24 10 Q21 6 14 6 C7 6 5 2 -2 2Z',
    m.rune,
    '#35173d',
    0.56,
  )
  c.restore()
  halo(c, 21, 4.8 + p.cast * 1.7, 7 + 7 * p.cast, m.jewel, 0.44 + 0.55 * p.cast)
  if (p.cast > 0.1) spark(c, 23, 8, 5.4 * p.cast, '#fff')
}

// Tattered veil, horns inlaid with worn brass, two planes of the skull.
function skull(c: C, m: Colors, p: Pose, t: number) {
  horn(c, m, true, p.detail)
  c.save()
  c.translate(-6, 6)
  c.rotate(0.17 * sin(t * 1.7) + 0.12 * p.walk * sin(p.stride) + p.cast * 0.31)
  plate(
    c,
    'M1 -4 Q1 8 -11 15 Q-15 17 -16 21 L-16 15 Q-13 9 -10 8 Q-16 11 -21 16 L-16 9 L-18 8 Q-10 5 -10 -1Z',
    shade(c, 0, 20, '#27193d', '#633880', '#392455'),
    iron,
    0.9,
  )
  cut(c, 'M-16 15 Q-4 4 -5 0 M-19 14 L-10 7', m.rune, 0.62)
  c.restore()
  maw(c, m, p, t)
  horn(c, m, false, p.detail)

  // Raised bone ridges over deep orbital and nasal cavities.
  plate(
    c,
    'M-13 -6 L-5 -10 L-3 -15 L1 -12 L7 -16 L10 -11 L16 -10 L19 -7 L24 -5 L28 -6 L31 -4 L36 -4 L38 -1 L36 4 L34 9 L31 5 L29 6 L27 4 L26 8 L23 4 L21 6 L18 3 L12 4 L8 8 L-6 10 L-2 5 L-13 4 L-9 0 L-17 -2Z',
    m.bone,
    iron,
    1.45,
  )
  plate(
    c,
    'M-10 -4 L-3 -8 L-1 -13 L4 -10 L10 -10 L14 -6 L24 -4 L29 -2 L31 -3 L35 -2 L33 1 L28 1 L22 -.5 L18 1.4 L10 -.5 L3 2 L-8 3 L-4 0Z',
    shade(c, -12, 4, '#af9bac', '#625576', '#463044', '#281932'),
  )
  plate(
    c,
    'M-11 -5 L0 -10 L9 -10 L16 -8 L20 -6 L15 -5 L4 -6 L9 -4 L2 -4Z M18 -6 L22 -5 L28 -6 L25 -3 L21 -3Z M26 -2 L31 -5 L36 -4 L34 -1 L31 -2 L28 -.5Z',
    m.ivory,
  )
  plate(c, 'M15 1 L18 -5 L24 1 L20 -1 L21 3Z M34 -2 L36 -2 L34 2 L30 2 L31 .4Z M2 3 L11 1 L9 5 L3 6Z', iron)
  plate(c, 'M4 5 L14 2 L12 4 L14 6 L10 6 L7 8 L6 11 L.5 8 L-6 9Z', m.bone, iron, 0.84)
  plate(
    c,
    'M10 3 Q11 9 9 12 Q14 10 15 3 M16 3 L17 7 L19 3 M27 3 Q28 9 26 12 Q31 9 31 3 M32 3 L33 7 L35 3',
    m.ivory,
    iron,
    0.76,
  )
  cut(
    c,
    'M-7 -6 L-1 -10 L-.5 -13 L2 -10 L6 -12 L10 -10 L15 -9 M17 -7 L24 -5 L28 -6 L32 -4 L35 -4.4 M9 5 L14 2 L21 3 L24 1 L29 3 M29 3 L30 3',
    '#fff8dd',
    0.92,
  )
  cut(
    c,
    'M22 -5 L22 -3 L24 -2 L23 .6 M32 -4 L30 -3 L30 -1 L27 0 M8 -12 L9 -9 L7 -7 M-3 -8 L-3 -4 L-.4 -1 M14 1 L13 3',
    '#4b3650',
    0.72,
  )
  if (p.detail) {
    cut(
      c,
      'M17 -5 L17 -3 L16 -1 M24 -4 L26 -5 M8 4 L4 6 L1 5 M-11 0 L-7 -2 L-4 -2 M14 5 L10 6 L11 8 M25 3 L25 4 L27 5',
      '#462e41',
      0.42,
    )
    cut(
      c,
      'M18 -6 L16 -4 L13 -5 M6 -9.7 L8 -8 L12 -8 L14 -7 M23 -3 L25 -.6 M29 -2 L31 -2 M35 0 L34 3 M4 3 L3 4',
      '#faf3cfaa',
      0.43,
    )
    plate(
      c,
      'M17 -6 L19 -4 L15 -5.2Z M11 -10 L13 -8 L9 -9Z M12 2 L8 3 L10 4Z M27 .4 L29 -.3 L30 1Z M33 4 L31 7 L31 3Z',
      '#44294480',
    )
  }
  // Opposing plates form a long sweeping cheek blade.
  plate(c, 'M7 2 Q-.5 4 -10 2 L-21 -5 L-13 4 L-18 5 L-11 7 L-13 10 Q-1 11 7 2Z', m.metal, iron, 1)
  cut(c, 'M-19 -3 L-10 3 L3 3 M-15 5 L-11 6 L-3 5 M-11 9 Q-5 9 -1 6', m.ivory, 0.76)
  c.save()
  c.translate(-6, 7.7)
  c.rotate(0.25 * sin(t * 1.8) + 0.21 * p.walk * cos(p.stride) + p.cast * 0.22)
  cut(c, 'M0 -1 Q-2 2 0 4 Q2 5 2 7 Q2 9 .5 11', gold, 0.69)
  plate(c, 'M-2 -.8 L-.3 -3 L2 -.8 L0 1.8Z M.5 9 L3 12 L1 17 L-2 12Z', m.jewel, shine, 0.72)
  plate(c, 'M-1.45 12 L.5 10 L.9 15.6Z M-1.3 -.7 L0 -2 L.4 .3Z', m.rune)
  cut(c, 'M-.85 3.5 L.6 2.4 M1 5 L1.9 4.2 M1.2 7.5 L2.8 7.8', shine, 0.6)
  c.restore()

  plate(c, 'M-5 -5 Q3 -8 12 -3 L15 -.5 L9 2 Q3 2 -5 -5Z', iron, '#a499af', 0.5)
  halo(c, 8, -1.5, 11, m.jewel, 0.78)
  plate(c, 'M-.2 -4 L7 -3 L12 -.4 L6 -.5Z', m.rune, m.jewel, 0.58)
  spark(c, 7.6, -1.5, 1.65 + p.cast * 0.8, '#fff')
  plate(c, 'M-4 -8 L-.5 -15 L6 -11 L3 -9 L1 -5Z', m.brass, iron, 1)
  plate(c, 'M-2 -9 L.1 -13 L3.7 -11 L1 -7Z', m.fire, shine, 0.54)
  if (m.stars) {
    cut(c, 'M-15 -10 L-7 -8 L.7 -10 L9 -7 L20 -4', m.rune, 0.54)
    spark(c, 0.5, -10.6, 3.7, '#fff')
    spark(c, 21, -4.2, 1.4, '#fff')
  }
}

// The old astrolabe turns behind the skull during the moult. Its long
// rays emerge as the new skin peels, with the ephemeris on the inner rim.
function armillary(c: C, m: Colors, p: Pose, t: number) {
  c.save()
  c.globalAlpha *= m.stars ? 0.94 : 0.88 * p.cast
  const r = 20 + 1.66 * p.cast + 0.54 * sin(t * 1.6)
  halo(c, 0, 0, 29, m.jewel, 0.84)
  halo(c, -3, -8, 24, m.rune, 0.67)
  c.rotate(0.126 * t + 0.36 * p.cast)
  c.strokeStyle = '#696685'
  c.lineWidth = 1.9
  c.beginPath()
  c.arc(0, 0, r - 2, 0, PI * 2)
  c.stroke()
  c.strokeStyle = gold
  c.lineWidth = 0.6
  c.stroke()
  for (let i = 0; i < 12; i++) {
    c.rotate(PI / 6)
    c.save()
    c.strokeStyle = i % 2 ? m.rune : shine
    c.lineWidth = 0.7
    c.beginPath()
    c.arc(0, 0, r, -0.224, 0.224)
    c.stroke()
    c.translate(0, -r)
    if (m.stars || p.cast > 0.4) {
      c.scale(1, i % 2 ? 0.54 : 0.97)
      plate(c, 'M0 -7.5 L1.35 .5 L0 4 L-1.35 .5Z', m.jewel, m.rune, 0.55)
      cut(c, 'M-4 3 L-3 4 M3 4 L4 3 M0 7 L0 4', shine, 0.44)
    }
    spark(c, 0, -0.5, i % 3 ? 1.44 : 2.45, '#fff')
    c.restore()
  }
  c.restore()
}

function shed(c: C, m: Colors, p: Pose, t: number) {
  const ambient = m.stars ? 11 : 5
  const count = p.cast > 0 ? ambient + 15 : ambient
  c.save()
  const alpha = c.globalAlpha
  for (let i = 0; i < count; i++) {
    const u = (t * (0.29 + 0.06 * sin(i * 1.8)) + i * 0.618) % 1
    const a = i * 19.56 + u * 0.97
    const d = 23 + u * (12 + p.cast * 7)
    const x = cos(a) * d * 1.41 - 2
    const y = sin(a) * d * 0.88 - u * 13 + 4
    c.globalAlpha = alpha * sin(PI * u) * (i < ambient ? 0.9 : p.cast)
    if (i >= ambient) {
      c.save()
      c.translate(x, y)
      c.rotate(a - p.cast * 1.3 + u * 3)
      c.scale(0.34 + p.cast * 0.64, 0.77 + p.cast * 0.62)
      plate(c, 'M0 -5.7 Q-4 -1 -3 0 Q-1 3 2 3 L1 .4 L2 -2Z', m.metal, m.rune, 0.63)
      cut(c, 'M-2 .4 L0 1 L0 -2', '#fff', 0.59)
      c.restore()
    } else {
      spark(c, x, y, 0.76 + 0.61 * sin(i * 2.4) + p.cast, m.rune)
    }
  }
  c.restore()
}

export const serpent: Painter = (c, p) => {
  c.save()
  // Keep the high points of the moving wing and the zodiac inside the
  // portrait frame while the plating along the belly touches the road.
  c.translate(0, 0.6)
  c.scale(0.985, 0.968)
  c.lineCap = c.lineJoin = 'round'
  const m = palette(c, p.phase > 1, p.hurt)
  const t = p.t + 5.37 * p.seed
  const swim = (delay: number) => sin(p.stride - delay) * p.walk
  const x = -9 + sin(t * 1.44) * 1.18 + swim(0.6) * 1.82
  const y = -46 + sin(t * 1.74) * 1.37 + swim(0.2) * 1.13 - p.cast * 2.48 + p.hurt * 1.26
  const hx = 33 + sin(t * 1.75 + 0.6) * 1.58 + swim(-0.55) * 3.2 - p.cast * 2.4 - p.hurt * 2.7
  const hy = -78 + (y + 46) * 0.8 + sin(t * 1.9 - 1.4) * 1.45 + swim(-1.9) * 1.54 - p.cast
  const bow = (y + 46 + hy + 78) * 0.5
  const neck: Knot[] = [
    [x - 3, y - 10, 12],
    [x - 3, y - 16, 11.4],
    [x - 1, -68 + bow, 10.8],
    [x + 3, -74 + bow, 10.2],
    [0 + swim(0.8), -79 + bow, 9.5],
    [6.8 + swim(0.6), -82.6 + bow, 9.1],
    [13.9 + swim(0.35), -83.8 + bow, 8.9],
    [hx * 0.61, hy - 5, 8.6],
    [hx * 0.8, hy - 3, 8.8],
    [hx, hy, 9],
  ]
  c.save()
  if (m.stars || p.cast) {
    c.translate(hx + 12, hy + 1)
    armillary(c, m, p, t)
    c.translate(-hx - 12, -hy - 1)
  }
  c.translate(x, y)
  wing(c, m, p, t, true)
  c.restore()
  tail(c, m, p, t, x, y)
  scales(c, m, p, neck, true)
  c.save()
  c.translate(x, y)
  wing(c, m, p, t, false)
  moon(c, m, p, t)
  c.restore()
  c.save()
  c.translate(hx, hy)
  c.rotate(0.034 + 0.054 * sin(t * 1.86) + 0.038 * swim(-0.6) - p.cast * 0.167 + p.hurt * 0.09)
  skull(c, m, p, t)
  c.restore()
  c.translate(x, y)
  shed(c, m, p, t)
  c.restore()
}
