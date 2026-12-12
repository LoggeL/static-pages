import type { Painter, Pose } from './contract'

type Ctx = CanvasRenderingContext2D
type Ink = string | CanvasGradient
type Point = [number, number]
const { sin, cos, PI, hypot, atan2, max, min, sqrt } = Math
const tau = PI * 2
const black = '#090d16'
const gilt = '#ae8657'
const rim = '#f9d993'
const snow = '#dcfcff'

// Only literal local-space paths live here. Poses are transforms, never cache keys.
// Laziness also lets the game load its catalogue outside the browser.
const outlines = new Map<string, Path2D>()
function shape(c: Ctx, d: string, fill: Ink | null, stroke?: Ink, width = 1.3) {
  let path = outlines.get(d)
  if (!path) {
    path = new Path2D(d)
    outlines.set(d, path)
  }
  if (fill) {
    c.fillStyle = fill
    c.fill(path)
  }
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = width
    c.stroke(path)
  }
}
function line(c: Ctx, d: string, ink: Ink, width = 0.7) {
  shape(c, d, null, ink, width)
}
function ellipse(c: Ctx, x: number, y: number, a: number, b: number, fill: Ink, angle = 0) {
  c.fillStyle = fill
  c.beginPath()
  c.ellipse(x, y, a, b, angle, 0, tau)
  c.fill()
}
function place(c: Ctx, x: number, y: number, angle = 0) {
  c.save()
  c.translate(x, y)
  if (angle) c.rotate(angle)
}
function wash(c: Ctx, x: number, y: number, u: number, v: number, a: string, b: string, d: string) {
  const g = c.createLinearGradient(x, y, u, v)
  g.addColorStop(0, a)
  g.addColorStop(0.4, b)
  g.addColorStop(1, d)
  return g
}
function light(c: Ctx, x: number, y: number, size: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, size)
  g.addColorStop(0, color)
  g.addColorStop(1, color.slice(0, 7) + '00')
  ellipse(c, x, y, size, size, g)
}
function start(c: Ctx) {
  c.save()
  c.lineCap = c.lineJoin = 'round'
}

// Two-link joint with a fixed bending direction. The (rare) fully extended case
// is clamped so gait transitions remain defined at every sub-frame.
function hinge([x, y]: Point, [u, v]: Point, a: number, b: number, side: number): Point {
  const dx = u - x,
    dy = v - y
  const d = max(0.001, hypot(dx, dy))
  const t = min(a, max(-a, (a * a + d * d - b * b) / (2 * d)))
  const n = side * sqrt(max(0, a * a - t * t))
  return [x + (t * dx + n * dy) / d, y + (t * dy - n * dx) / d]
}
function limb(c: Ctx, [x, y]: Point, [u, v]: Point, length: number) {
  place(c, x, y, -atan2(u - x, v - y))
  c.scale(1, hypot(u - x, v - y) / length)
}

// EISWÄCHTER. The lights of the drowned village still burn beneath the ice.
function drownedVillage(c: Ctx, p: Pose) {
  if (!p.detail) {
    shape(c, 'M-28 -76 L-24 -88 -20 -81 -17 -84 -14 -77Z M-14 -76 L-11 -86 -8 -76Z', '#16325e88')
    shape(c, 'M-25 -82 l1.6 0 0 3 -1.6 0Z M-22 -82 l1.6 0 0 3 -1.6 0Z M-12 -81 l2 0 0 3 -2 0Z', '#ffd991')
    return
  }
  const fire = 0.84 + 0.08 * sin(p.t * 6 + p.seed * tau) + 0.08 * sin(p.t * 9.5)
  c.save()
  c.globalAlpha *= fire
  shape(
    c,
    'M-32 -75 L-34 -80 -31 -84 -28 -81 -26 -82 -25 -87 -23 -91 -21 -86 -21 -82 -18 -84 -15 -79 -12 -80 -13 -84 -10 -89 -9 -83 -7 -81 -7 -73 -20 -76Z',
    wash(c, -27, -88, -24, -73, '#26517e', '#142851', '#4b92b9'),
  )
  line(
    c,
    'M-34 -80 L-31 -84 -29 -82 M-26 -82 L-24 -88 -23 -91 M-21 -81 L-18 -84 -16 -81 M-12 -83 L-10 -88 -9 -84',
    '#b7ebfc',
    0.5,
  )
  line(
    c,
    'M-32 -78 l.1 1 M-30 -79 l.2 1 M-23 -86 l0 1.8 M-18 -80 l0 1 M-16 -78 l0 1 M-10 -84 l0 2',
    '#ffd88d',
    0.88,
  )
  light(c, -22, -81, 5, '#ff7623e0')
  light(c, -11, -80, 3.8, '#ffa452c7')
  shape(
    c,
    'M-28 -79 l1 0 0 2 -1 0Z M-24 -83 l1.2 .1 0 2.8 -1.2 -.1Z M-22 -83 l1.2 .1 0 2.9 -1.2 0Z M-11 -81 l1.2 0 0 2 -1.2 0Z',
    '#fffba9',
  )
  c.restore()
  shape(
    c,
    'M-27 -90 L-24 -86 -22 -74 -26 -79Z M-20 -77 L-16 -85 -14 -79Z M-12 -86 L-9 -81 -12 -72Z',
    '#8ee5ff57',
  )
}
function glacier(c: Ctx, p: Pose) {
  light(c, -21, -79, 29 + p.cast * 9, p.phase > 1 ? '#4bf4ff94' : '#237cf97a')
  shape(
    c,
    'M-25 -47 L-43 -72 -39 -70 -43 -85 -31 -79 -34 -92 -29 -89 -24 -103 -14 -95 -12 -80 -5 -93 2 -85 4 -65 0 -54Z',
    wash(c, -30, -101, -11, -58, '#cbf8ff', '#3674aa', '#12243f'),
    '#101827',
    2,
  )
  shape(
    c,
    'M-24 -103 L-18 -89 -23 -67 -29 -90Z M-42 -84 L-33 -75 -31 -61 -39 -70Z M-5 -92 L-3 -80 -7 -61 -11 -78Z',
    wash(c, -27, -98, -22, -66, '#ffffff', '#75dbff', '#2264ad'),
  )
  shape(
    c,
    'M-24 -103 L-14 -95 -18 -89Z M-33 -91 L-27 -77 -29 -88Z M-5 -92 L2 -85 -3 -80Z M-43 -85 L-31 -79 -33 -75Z M-41 -72 L-31 -66 -33 -60Z',
    '#d2fbff',
  )
  shape(c, 'M-18 -89 L-14 -95 -12 -80 -20 -69Z M-31 -80 L-35 -70 -27 -59Z M-8 -72 L-2 -80 1 -72Z', '#163966ab')
  shape(c, 'M-23 -66 L-16 -84 -12 -75 -10 -79 -15 -63Z M-31 -76 L-24 -64 -34 -69Z', '#50e6f4a8')
  drownedVillage(c, p)
  line(
    c,
    'M-43 -84 L-33 -75 -28 -60 M-24 -103 L-18 -89 -23 -66 M-6 -91 L-3 -80 -8 -57 M-25 -101 L-29 -90 -27 -83',
    snow,
    0.95,
  )
  if (p.detail || p.phase > 1) {
    line(
      c,
      'M-22 -90 L-24 -81 -21 -79 -23 -73 M-24 -81 L-27 -82 M-18 -89 L-24 -86 -28 -89 M-39 -79 L-37 -72 -39 -73 M-34 -72 L-35 -68 M-5 -82 L-9 -78 M-11 -76 L-6 -76 -2 -79',
      '#9cedff',
      0.6,
    )
    if (p.phase > 1) {
      shape(
        c,
        'M-12 -89 L-16 -103 -9 -98 -7 -91 -12 -81Z M-37 -87 L-42 -97 -35 -94 -33 -88Z',
        '#63b4ee',
        snow,
        0.8,
      )
      shape(c, 'M-16 -103 L-9 -98 -12 -94Z M-42 -97 L-35 -94 -38 -92Z', '#edfaff')
    }
  }
  line(c, 'M-39 -67 Q-18 -77 1 -64 M-39 -69 Q-18 -79 1 -66', '#182131', 3)
  line(c, 'M-39 -69 Q-18 -79 1 -66', gilt, 1.4)
  if (p.detail) {
    line(
      c,
      'M-37 -69 l1.8 -.8 M-33 -70.4 l1.8 -.6 M-29 -71.5 l2 -.4 M-25 -72.3 l2 -.1 M-21 -72.6 l2 .1 M-17 -72.4 l2 .3 M-13 -71.7 l2 .6 M-9 -70.5 l2 .8',
      rim,
      0.9,
    )
    line(
      c,
      'M-38 -67 l1.5 2 M-34 -69 l1.5 2 M-30 -70 l1.5 2 M-26 -71 l1.5 2 M-22 -71 l1.5 2 M-18 -71 l1.5 2',
      '#718194',
      1,
    )
  }
}
function boot(c: Ctx, s: number, walk: number, bob: number, near: boolean, detail: boolean) {
  const swing = max(0, sin(s)) * walk
  const hip: Point = [near ? -9 : 6, -29 + bob]
  const foot: Point = [
    (near ? -11 : 9) + (near ? 4 : -3) * walk - 15 * cos(s) * walk,
    (near ? -6 : -8) - swing * 7,
  ]
  const knee = hinge(hip, foot, 14, 14, 1)
  limb(c, hip, knee, 13)
  shape(c, 'M-8 -3 L7 -4 9 2 6 14 2 18 -6 15 -8 6Z', near ? '#313648' : '#141827', black, 2)
  line(c, 'M-6 10 Q0 7 6 9', '#836947', 1.6)
  c.restore()
  limb(c, knee, foot, 13)
  shape(
    c,
    'M-7 -4 L-3 -7 5 -6 8 -2 6 6 5 13 1 17 -6 14 -6 6Z',
    near ? wash(c, -7, 1, 7, 9, '#7da1bb', '#374761', '#0d1627') : '#28334a',
    black,
    1.8,
  )
  shape(c, 'M-6 -2 L-2 -6 5 -5 7 -2 2 4 -4 2Z', near ? '#354362' : '#151d2b', '#a48860', 0.9)
  shape(c, 'M-6 -2 L-3 -6 5 -5 1 -4 -2 1 -1 -3Z M-6 4 L-3 6 -4 12Z', near ? '#c1e7fa' : '#8492a1')
  if (detail) line(c, 'M4 6 L3 11 M-4 4 L0 7 5 4 M-5 10 L0 13 4 11', '#769ab3')
  c.restore()
  place(c, foot[0], foot[1], 0.23 * cos(s) * swing)
  shape(c, 'M-6 -1 L4 -3 Q6 -.5 12 1 L13 5 8 6 -7 5Z', near ? '#30384c' : '#151823', black, 1.7)
  line(c, 'M-5 4 L8 5 12 4', '#856f56', 1.1)
  shape(c, 'M3 0 L6 -2 12 1 7 1 5 4Z M-5 0 L-5 -2 2 -3 -1 0Z', near ? '#9db7c7' : '#56657d')
  c.restore()
}
function rimeArm(c: Ctx, p: Pose, angle: number) {
  place(c, -17, -55, angle)
  shape(c, 'M-10 -4 Q-17 1 -13 14 L-9 24 3 19 5 5 3 -5Z', '#242b3f', black, 2)
  line(c, 'M-13 12 Q-6 15 3 10 M-12 15 Q-4 18 2 13', '#765a42', 1.5)
  shape(c, 'M-14 17 Q-17 24 -13 31 L-11 38 -7 41 -4 39 0 40 4 37 6 28 1 17Z', '#1d2434', black, 2)
  shape(c, 'M-14 31 L-10 29 -6 31 -4 38 -9 38Z M-6 31 L-2 30 1 36 -2 39Z M-2 29 L3 28 5 34 3 37Z', '#586883')
  shape(
    c,
    'M-15 13 L-9 16 -4 15 2 11 5 22 4 28 -4 32 -14 29 -17 22Z',
    wash(c, -14, 14, -2, 29, '#96cbe0', '#375473', '#101c32'),
    black,
    1.9,
  )
  shape(c, 'M-16 13 L-12 16 -12 23 -6 30 -14 27 -17 22Z M-10 18 L-2 16 -5 22 -6 27Z', '#78b6d6')
  line(c, 'M-15 14 L-10 17 -3 16 2 12 M-14 26 L-5 30 4 26', gilt, 1.3)
  line(c, 'M-15 15 L-16 21 -12 25 M-9 22 L-5 26 -1 19', snow, 1)
  // Cold iron shoulder under a wind-scoured snow pelt.
  shape(
    c,
    'M-20 1 L-14 -10 -8 -15 2 -15 11 -9 14 -1 10 5 3 9 -3 12 -14 7 -19 7Z',
    wash(c, -12, -13, -2, 9, '#dae3d8', '#536c88', '#131b2f'),
    black,
    2,
  )
  shape(c, 'M-21 -1 L-14 -7 -12 -14 -2 -8 6 -14 4 -6 12 -1 3 -2 0 2 -8 -2 -10 3Z', '#61829b')
  shape(
    c,
    'M-20 -1 L-14 -9 -10 -14 -2 -13 3 -16 10 -11 4 -10 9 -7 2 -7 5 -2 -5 -6 -3 -2 -10 -6 -15 -1 -14 -4Z',
    wash(c, -7, -15, -3, -2, '#fffdec', '#a3c6d9', '#557990'),
  )
  line(c, 'M-18 4 L-12 4 -3 9 6 6 11 1', gilt, 1.8)
  line(c, 'M-18 3 L-11 3 -4 7 M-20 -1 L-14 -9 -10 -13 -3 -12', snow, 1)
  if (p.detail) {
    line(
      c,
      'M-12 -7 L-9 -11 -3 -10 M-9 -9 L-6 -9 -2 -6 M0 -12 L5 -10 M-13 -2 L-8 -6 M-3 4 L3 2 6 -2 M-9 31 L-7 36 M-4 32 L-2 37 M-13 26 L-6 30',
      '#bad8e9',
      0.6,
    )
    line(c, 'M-14 1 L-11 0 -8 2 M-5 4 L-3 6 0 4', rim)
  }
  c.restore()
}
function rimeHelm(c: Ctx, p: Pose) {
  // Deep visor above a frozen beard.
  shape(c, 'M-14 -5 L-12 -11 -5 -15 4 -14 12 -9 15 -1 12 7 7 12 -5 12 -13 8Z', black, black, 1.6)
  shape(
    c,
    'M-8 2 L-13 9 -11 15 -7 13 -9 18 -5 16 -2 24 1 18 5 23 9 15 11 18 14 10 13 2 7 5 4 2 -1 4Z',
    wash(c, -6, 2, 4, 22, '#a7d4e3', '#597895', '#273954'),
    '#0d1626',
    1.3,
  )
  shape(c, 'M-8 4 L-9 9 -6 6 -7 11 0 7 -3 17 2 10 4 18 7 8 9 13 12 6 10 6 5 4 2 5 -1 4Z', '#c4e7ef')
  shape(c, 'M-4 7 L3 4 7 5 12 4 15 8 12 7 9 8 6 6 1 7 -4 11 -3 8 -8 9Z', '#f7fff0')
  if (p.detail) {
    line(
      c,
      'M4 7 Q2 10 -4 13 M7 9 L6 18 M-8 9 L-10 14 M-4 10 L-3 15 M1 14 L-.5 20 M9 9 L11 12 M11 7 L12 10',
      '#c4e7ef',
      0.6,
    )
    line(c, 'M3 9 L1 12 -1 17 M-6 7 L-9 10 M6 13 L3 17 M10 7 L11 10 M-7 11 L-8 14', '#466280', 0.55)
  }
  shape(
    c,
    'M-16 -3 L-13 -12 -3 -16 6 -14 13 -9 15 -3 9 -4 6 -2 -4 -5 -7 0 -9 8 -15 3Z',
    wash(c, -10, -14, 5, 0, '#accee1', '#425772', '#202639'),
    black,
    1.6,
  )
  shape(c, 'M-13 -6 L-9 -12 0 -15 -5 -11 -8 -5Z M-4 -5 L0 -13 5 -12 7 -3 5 -10Z', '#b9dbe5')
  shape(c, 'M3 -13 L8 -9 10 -5 8 3 5 5 5 -3Z', '#273449', gilt, 1.1)
  line(c, 'M-14 -4 L-6 -7 5 -3 M9 -4 L13 -5', '#ba9060', 1.7)
  line(c, 'M-11 -5 L-6 -7 -1 -5 M5 1 L6 -3', rim, 0.8)
  const eye = p.hurt > 0.3 ? '#ff9382' : '#64f9ff'
  light(c, 4, 0, 7 + p.cast * 4, '#38d6ffa6')
  shape(c, 'M-3 -2 L4 -.5 3 1 -1 .7Z M9 -.6 L13 -2 11 .8 9 1Z', eye)
  line(c, 'M0 -.4 L3 .2 M10 .2 L11 -.1', snow, 0.9)
  if (p.detail) {
    line(
      c,
      'M-10 -3 L-10 2 M-12 -2 L-12 1 M-2 -12 L-3 -10 M1 -10 L0 -8 M-6 10 L-5 9 -6 13 M-1 13 L-1 18 M4 11 L5 16 M10 8 L10 12',
      '#95bbda',
    )
    line(c, 'M-13 -6 L-11 -11 -5 -14 M-3 -15 L2 -14 M-6 7 L1 4', snow, 0.8)
  }
}
function shieldArm(c: Ctx, p: Pose) {
  shape(c, 'M-20 -23 Q-6 -23 -3 -12 L5 -8 6 1 -2 6 -12 1 -16 -8Z', '#213044', black, 1.7)
  if (p.cast > 0) return
  shape(c, 'M-14 -12 L-5 -17 0 -12 -7 -7 -8 -2Z', '#567293', black, 1.3)
  line(c, 'M-13 -10 L-4 -15 M-11 -6 L-2 -10', gilt, 1.3)
  shape(
    c,
    'M-8 -7 L-6 -10 3 -8 8 -4 7 3 6 6 0 7 -7 4Z',
    wash(c, -2, -10, 4, 6, '#afcad6', '#485878', '#182439'),
    black,
    1.6,
  )
  line(c, 'M-6 -2 L-2 1 6 2 M-6 1 L-3 4 6 4 M-3 -6 L1 -4 4 -4', '#10223d', 1)
  line(c, 'M-5 -7 L0 -8 3 -6 M0 -.8 L5 0', '#e3f2ed', 0.9)
  shape(c, 'M-6 -1 L-6 -11 -1 -7 1 -15 4 -9 4 -2 0 -5 -2 -1Z M3 6 L3 10 0 14 -1 8Z', '#57a4c7', black, 1)
  shape(c, 'M-5 -9 L-2 -6 -3 -3Z M1 -14 L4 -7 1 -9 -1 -6Z M0 9 L2 8 1 12Z', '#bfedff')
}
function glacialShield(c: Ctx, p: Pose) {
  const cast = p.cast,
    elite = p.phase > 1
  const radius = 0.8 + 0.2 * cast
  c.scale(radius, radius)
  light(c, 0, 0, 23 + cast * 9, elite ? '#3ee5ffce' : '#2eabff88')
  shape(
    c,
    'M-14 -19 L-9 -15 -3 -21 3 -25 7 -18 13 -21 14 -14 18 -11 16 -3 18 0 13 12 10 13 8 19 1 26 -8 20 -13 12 -16 7 -18 -10 -13 -9Z',
    wash(c, -5, -24, 10, 23, '#cdffff', '#3897cd', '#152f62'),
    '#0a1f39',
    2,
  )
  shape(
    c,
    'M-15 -9 L-9 -14 -3 -20 2 -23 -2 -10 -9 1 -8 15 -14 7Z M6 -15 L13 -19 9 -8Z M8 17 L3 13 15 -1 10 10Z',
    '#90e1ff',
  )
  shape(c, 'M-16 -8 L-11 3 -13 10 -17 2Z M3 -24 L6 -17 15 -12 7 -9Z M1 25 L-9 18 -13 9 -2 14Z', '#1a6bb2')
  shape(
    c,
    'M-10 -9 L2 -18 12 -12 13 2 9 12 1 20 -9 11 -13 1Z',
    wash(c, -7, -15, 8, 18, '#65cce5', '#144780', '#091c43'),
    elite ? rim : '#6eeeff',
    1.3,
  )
  shape(c, 'M-10 -9 L2 -18 0 -1 -10 8 -8 -1Z M0 0 L13 -8 10 7 2 13Z', '#6ce7ff4a')
  line(
    c,
    'M-17 -10 L-14 2 -15 4 -11 10 M-13 -18 L-9 -13 -6 -17 M-5 -17 L2 -24 5 -18 M15 -10 L13 -17 12 -17 M-8 20 L0 25 5 21',
    snow,
    1,
  )
  const a = 0.85 + cast * 0.28
  place(c, 0.5, 0.2, sin(p.t * 1.8 + p.seed * tau) * 0.1)
  c.scale(a, a)
  light(c, 0, 0, 11, '#25f6ffdf')
  shape(
    c,
    'M0 -15 L2 -4 8 -8 4 -1 10 0 4 1 8 8 2 4 0 16 -2 4 -8 8 -4 1 -10 0 -4 -1 -8 -8 -2 -4Z',
    '#94feff',
    '#254370',
    0.8,
  )
  shape(c, 'M0 -8 L3 0 0 8 -3 0Z', snow)
  c.restore()
  if (cast < 0.75) {
    const split =
      'M-14 -16 L-7 -9 -8 -6 -4 -5 -6 -2 1 -1 -2 3 0 5 -4 8 -3 13 -7 16 -7 20 M-8 -6 L-13 -4 M-4 8 L-10 6 -13 7 M-3 13 L2 18 2 22'
    line(c, split, '#0f233e', 1.7)
    line(c, split, '#aed3f0', 0.55)
    if (cast < 0.36) {
      const branch =
        'M10 -16 L5 -11 8 -9 4 -8 5 -4 1 -1 7 2 5 5 9 10 12 9 M7 2 L13 -1 16 1 M-3 14 L-1 12 4 15 7 14'
      line(c, branch, black, 1.7)
      line(c, branch, '#d4f7ff', 0.6)
    }
  }
  if (p.detail) {
    line(
      c,
      'M-10 -3 L-7 -1 -10 1 M10 -3 L7 -1 10 1 M-7 10 L-3 12 -2 16 M8 9 L4 12 2 16 M-10 -10 L-4 -13 M6 -14 L10 -11 M-8 19 L-9 23 -11 15 M7 18 L6 24 5 21',
      '#a1e9fa',
    )
  }
}
export const warden: Painter = (c, p) => {
  start(c)
  const s = p.stride,
    w = p.walk,
    time = p.t + p.seed * 5
  const bob = cos(s * 2) * w * 1.25 + 0.5 * sin(time * 2.4) - 2
  const hand: [number, number, number] = [
    32 + cos(s) * w * 2,
    -36 - p.cast * 3 + sin(s) * w * 2,
    -0.09 + w * sin(s) * 0.09 + p.cast * 0.17,
  ]
  boot(c, s + PI, w, bob, false, p.detail)
  place(c, 0, bob)
  shape(
    c,
    'M-24 -52 L-25 -34 -32 -11 -23 -15 -24 -10 -8 -16 5 -11 13 -17 20 -15 16 -46Z',
    '#121a31',
    black,
    1.8,
  )
  shape(c, 'M-21 -41 L-26 -16 -22 -21 -21 -15 -16 -19Z M5 -29 L11 -17 14 -20 13 -14 18 -17Z', '#365277')
  c.restore()
  boot(c, s, w, bob, true, p.detail)
  place(c, sin(s) * w * 1.4, bob, 0.025 * cos(s) * w - p.cast * 0.025)
  glacier(c, p)
  place(c, ...hand)
  shieldArm(c, p)
  c.restore()
  shape(
    c,
    'M-20 -66 Q-2 -78 19 -65 L27 -55 22 -36 14 -22 5 -24 -3 -19 -19 -24 -16 -39 -24 -50Z',
    wash(c, -10, -63, 2, -23, '#516078', '#131b2c', '#24385e'),
    black,
    2,
  )
  shape(c, 'M-9 -65 L1 -67 18 -39 10 -34Z M-10 -37 L9 -56 15 -53 -6 -32Z', '#4b342e', gilt, 1)
  line(c, 'M-15 -34 Q-4 -29 14 -34', black, 6)
  line(c, 'M-15 -34 Q-4 -29 14 -34', '#82593c', 3)
  shape(c, 'M-4 -36 L4 -35 5 -29 -4 -29Z', '#1a2131', gilt, 1.5)
  if (p.detail) {
    line(
      c,
      'M-4 -34 L0 -34 0 -31 -2 -31 M-8 -36 L-6 -35 M-8 -33 L-6 -32 M7 -33 L9 -33 M13 -39 L10 -36 M5 -37 L8 -39',
      '#e7bf7e',
      0.8,
    )
    line(
      c,
      'M-2 -39 L4 -45 M1 -36 L6 -41 M6 -32 L8 -32 M-9 -35 L-7 -34 M-2 -26 L-3 -24 M3 -27 L4 -23',
      '#978072',
    )
  }
  shape(c, 'M-11 -30 L-10 -22 -17 -28 -17 -21 -1 -14 10 -19 12 -16 17 -24 7 -21 3 -24 -3 -22Z', '#6b8095')
  line(c, 'M-15 -25 L-8 -20 -8 -23 0 -17 7 -20', '#c1d9df', 1.3)
  shape(
    c,
    'M-26 -60 L-29 -70 -21 -68 -19 -72 -13 -69 -7 -75 3 -71 0 -76 16 -68 26 -62 20 -60 24 -52 10 -58 -4 -49 -6 -55 -13 -51Z',
    '#9cb2be',
    '#182534',
    1.4,
  )
  shape(
    c,
    'M-29 -70 L-20 -68 -20 -72 -13 -69 -7 -74 1 -71 -5 -68 -2 -65 -12 -67 -14 -63Z M14 -67 L24 -63 19 -62 22 -59 15 -62Z',
    '#e7f2eb',
  )
  place(c, 10 + p.hurt, -62 + sin(time * 2.2) * 0.6, -0.08 - p.cast * 0.12)
  c.scale(0.95, 0.96)
  rimeHelm(c, p)
  c.restore()
  rimeArm(c, p, -0.18 - 0.36 * cos(s) * w + 0.1 * sin(time * 1.6))
  // The simulation supplies current shield / starting shield as cast here.
  if (p.cast > 0) {
    place(c, ...hand)
    glacialShield(c, p)
    c.restore()
  }
  c.restore()
  const count = (p.detail ? 12 : 4) + (p.phase > 1 ? 5 : 0)
  c.fillStyle = '#b7ebff'
  c.beginPath()
  for (let i = 0; i < count; i++) {
    const k = (time * 0.45 + i * 0.618) % 1,
      a = k * 2 + i * 4
    const x = 1 + sin(a) * (37 + (i % 11)),
      y = -29 - k * 68 + 7 * cos(a)
    const r = sin(k * PI) * (p.phase > 1 ? 1.4 : 0.95)
    c.moveTo(x, y - 2 * r)
    c.lineTo(x + r, y)
    c.lineTo(x, y + r * 2)
    c.lineTo(x - r, y)
    c.closePath()
  }
  c.fill()
  c.restore()
}

// SEIDENMOTTE. The ocelli are open eyes. Lids ripple from root to tip when the
// insect drinks, while the little spots along the outer hem remain motionless.
const forewing =
  'M0 1 Q-5 -19 -20 -31 C-29 -40 -46 -45 -56 -43 Q-57 -37 -54 -30 L-57 -29 Q-56 -24 -52 -20 L-54 -17 Q-52 -11 -46 -10 L-49 -7 Q-46 -2 -39 -2 L-39 1 Q-35 5 -30 4 L-28 7 Q-21 7 -15 5 L-13 8 Q-6 7 0 1Z'
const hindwing =
  'M0 0 C-9 -7 -33 -7 -40 3 Q-40 7 -34 9 L-36 11 Q-33 16 -28 15 L-29 17 Q-28 21 -24 20 C-24 34 -43 34 -41 47 Q-38 42 -32 41 C-22 38 -18 34 -16 25 L-13 28 Q-8 26 -6 22 L-3 23 Q2 18 2 11Z'
function ocellus(c: Ctx, x: number, y: number, k: number, tilt: number, blink: number, p: Pose) {
  const elite = p.phase > 1
  if (!p.detail && k < 0.7) {
    ellipse(c, x, y, 4.7, 3.8, '#20132a', tilt)
    if (blink > 0.08) {
      ellipse(c, x, y, 3.2, 1.85 * blink, elite ? '#ffa770' : '#f3d09e', tilt)
      ellipse(c, x, y, 0.9, 1.85 * blink, '#231429', tilt)
    }
    return
  }
  place(c, x, y, tilt)
  c.scale(k, k)
  shape(
    c,
    'M-16 0 Q-6 -1 -13 -10 Q-6 -4 0 -12 Q3 -4 11 -7 Q7 -3 16 1 Q7 1 11 8 Q4 5 0 12 Q-4 5 -11 9 Q-7 4 -16 0Z',
    '#160f23',
  )
  ellipse(c, 0, 0, 11.6, 9.7, elite ? '#e38f66' : '#bc975f')
  if (p.detail) {
    ellipse(c, 0.4, 0.4, 10.5, 9, elite ? '#9a2358' : '#74489b')
    line(c, 'M-9 -4 Q-4 -11 4 -8 M-8 5 Q-2 10 5 7', '#ffe6ad', 0.85)
  }
  ellipse(c, 0, 0, 9.6, 7.6, '#140b23')
  c.scale(1, max(0.055, blink))
  shape(c, 'M-10 -.2 Q-.5 -11 10 0 Q0 10 -10 -.2', elite ? '#ff80b6' : '#d6a1ff')
  ellipse(
    c,
    0,
    -0.2,
    4.3,
    5.2,
    p.detail && k > 0.7 ? wash(c, 0, -6, 0, 6, '#a3543f', '#ffedca', '#e1a95e') : elite ? '#ffdc6b' : '#ffe6b1',
  )
  if (p.detail && k > 0.7) {
    line(
      c,
      'M-4 -.5 L-3.1 -.4 M-3.5 -2 L-2.6 -1.6 M-3.2 2 L-2 1 M-2 4 L-1 2 M2 4 L1.6 2 M3 3 L2 2 M3.7 -.5 L2.4 -.4 M3.4 -2 L2.2 -1.5 M2 -4 L1 -2',
      '#b2664d',
      0.49,
    )
    line(c, 'M-9 -1 Q-2 -8 6 -4 M-8 2 Q-4 5 0 5', '#f8d3ff', 0.62)
  }
  ellipse(c, 0, -0.2, 1.65, 5.4, '#270d34')
  ellipse(c, -2.2, -2.4, 1.4, 1.1, '#fff')
  c.restore()
}
function upperWing(c: Ctx, p: Pose, beat: number, side: number) {
  const elite = p.phase > 1
  // The tip travels in depth as the shoulder rolls up and down.
  const scale = side < 0 ? 1 : 0.9
  place(c, side < 0 ? -1 : 5, side < 0 ? 1 : -2)
  c.transform(
    -side * scale * (1 - 0.27 * beat),
    side < 0 ? -0.57 * beat : 0.04 - 0.25 * beat,
    -side * 0.055 * beat,
    1 - 0.11 * beat,
    0,
    0,
  )
  shape(
    c,
    forewing,
    wash(c, -30, -42, -26, 6, elite ? '#fa85b0' : '#b5a0e9', elite ? '#8b284e' : '#5d3878', '#24152f'),
    black,
    2,
  )
  shape(
    c,
    'M-56 -42 Q-37 -45 -20 -31 L-25 -33 -21 -28 -30 -32 -28 -27 -36 -32 -34 -27 -41 -30 -40 -23 -45 -27 -45 -19 -48 -21 -49 -17 -53 -21 -51 -22 -55 -27 -53 -30Z',
    '#211329',
  )
  shape(
    c,
    'M-55 -41 Q-47 -40 -40 -36 L-45 -36 -37 -32 -47 -34 -50 -29 -51 -34 -53 -32Z M-51 -19 L-47 -17 -47 -14 -50 -16Z M-45 -8 Q-43 -6 -40 -7 L-41 -4Z',
    elite ? '#ffbb89' : '#e1c49b',
  )
  shape(
    c,
    'M-54 -39 Q-38 -32 -27 -30 L-39 -30 Q-26 -21 -15 -19 L-20 -17 -30 -19 -20 -10 -40 -19 -43 -21 -31 -21 -43 -30 -48 -23 -46 -30Z M-40 -15 Q-33 -8 -21 -8 L-15 -4 -36 -7Z',
    elite ? '#d83c7c75' : '#916dda8c',
  )
  shape(
    c,
    'M0 0 Q-17 -3 -20 -18 L-13 -13 Q-20 -24 -28 -32 Q-13 -25 -3 -9Z M-49 -6 Q-37 1 -31 -5 L-26 -2 -21 -6 -17 -1 -5 -2 -9 5 -13 7 -15 5 -28 6 -29 3 -38 1 -39 -3Z',
    '#201329',
  )
  line(
    c,
    'M-3 -4 Q-20 -26 -45 -37 M-2 1 Q-21 -10 -50 -12 M-3 0 Q-21 1 -34 -7 M-29 -28 Q-37 -28 -52 -31 M-16 -16 Q-23 -29 -35 -36 M-9 0 Q-27 -9 -43 -21',
    '#2b1838',
    1.15,
  )
  line(
    c,
    'M-3 -6 Q-27 -43 -54 -42 M-55 -37 L-53 -30 -55 -28 M-52 -22 L-51 -21 M-53 -17 Q-51 -12 -47 -12 M-47 -7 Q-45 -4 -39 -3 M-36 0 Q-34 2 -29 2',
    '#f3d9b4',
    0.87,
  )
  if (p.detail) {
    line(
      c,
      'M-12 -12 Q-23 -25 -38 -33 M-9 -10 Q-20 -31 -36 -36 M-7 0 Q-20 -8 -40 -10 M-26 -17 Q-32 -19 -39 -22 M-39 -28 L-47 -30 M-48 -26 L-49 -23 M-42 -18 L-45 -20 M-34 -4 L-30 -4 M-44 -9 L-42 -9 M-20 1 L-17 1',
      '#d2a3e888',
    )
    line(
      c,
      'M-49 -37 l1 1 M-48 -38 l2 1 M-40 -39 l2 1 M-37 -35 l1 1 M-45 -24 l2 2 M-50 -26 l1 1 M-20 -19 l1 1 M-21 -21 l1 1 M-30 -8 l1 0 M-25 -12 l1 0 M-18 -9 l1 0 M-18 -3 l1 1 M-23 3 l1 -1 M-22 -15 l.5 .5 M-37 -17 l1 0',
      rim,
      0.8,
    )
  }
  const blink = (delay: number) => min(1, 21 * (1 - cos(2 * p.t + 5 * p.seed + delay + side * 0.2)))
  ocellus(c, -32, -19, 1, 0.53, blink(0), p)
  ocellus(c, -46.6, -29, 0.41, 0.46, blink(0.3), p)
  ocellus(c, -36.8, -6.4, 0.37, 0.42, blink(0.52), p)
  ocellus(c, -18.5, -12.9, 0.36, 0.76, blink(-0.25), p)
  if (side > 0) shape(c, forewing, '#0f0b2a46')
  c.globalAlpha *= 0.16 * beat
  shape(c, forewing, '#0d0b1c')
  c.restore()
}
function lowerWing(c: Ctx, p: Pose, beat: number, side: number) {
  const elite = p.phase > 1
  place(c, side < 0 ? -3 : 1, 1, side * (0.025 + 0.04 * sin(p.t * 6 + side)))
  c.transform(
    -side * (side < 0 ? 1 : 0.92) * (1 - 0.3 * beat),
    -0.21 * beat,
    -0.19 * beat,
    side < 0 ? 0.88 : 0.84,
    0,
    0,
  )
  shape(
    c,
    hindwing,
    wash(c, -42, 0, -6, 30, elite ? '#dd638b' : '#9781cc', elite ? '#8f1b58' : '#5a387d', '#261633'),
    black,
    2,
  )
  shape(
    c,
    'M-38 2 Q-34 9 -28 5 L-30 11 -25 9 -21 19 -16 17 -13 23 -6 18 -4 23 -12 27 -16 25 Q-19 37 -31 40 L-37 42 Q-23 34 -24 20 L-29 17 -27 15 -35 11 -33 9 -39 7Z',
    '#23172d',
  )
  shape(
    c,
    'M-39 2 Q-25 -6 -7 2 L-20 8 -14 10 -12 17 -7 13 -1 19 1 9 -4 1Z M-13 16 L-14 23 -23 20Z',
    '#d58cc33f',
  )
  line(
    c,
    'M-3 0 L-31 6 -33 9 M-4 1 Q-11 13 -19 20 -21 31 -31 36 M-3 1 Q-7 12 -5 19 M-2 2 L-25 16 -30 15',
    '#361d42',
    1.2,
  )
  line(
    c,
    'M-38 5 L-35 7 M-34 11 L-32 13 -28 14 M-27 17 L-24 18 M-22 22 Q-21 30 -33 37 M-11 24 L-8 21 M-4 20 L-3 22',
    '#efd9a8',
    1,
  )
  shape(c, 'M-37 42 Q-33 35 -27 36Z M-16 22 L-18 17 -14 17Z', '#ffe4bb')
  if (p.detail) {
    line(
      c,
      'M-39 4 Q-29 3 -19 3 M-31 10 L-28 9 M-26 16 L-22 14 M-20 25 Q-21 33 -27 35 M-25 36 L-29 38 M-16 23 L-14 25 M-11 18 L-9 16',
      '#cf8cdd',
    )
    line(c, 'M-30 6 l1 .3 M-26 9 l1 .2 M-24 16 l1 .3 M-18 20 l1 .2 M-13 23 l1 .3 M-9 20 l1 .2', rim, 1)
  }
  ocellus(c, -18, 11, 0.77, -0.41, min(1, 18 * (1 - cos(2 * p.t + 5 * p.seed + side * 0.3 + 0.8))), p)
  if (side > 0) shape(c, hindwing, '#130a2a57')
  c.restore()
}
function feather(c: Ctx, x: number, y: number, scale: number, angle: number, detail: boolean) {
  place(c, x, y, angle)
  c.scale(scale, scale)
  shape(
    c,
    'M0 0 Q-1 -8 -9 -13 L-11 -18 -14 -16 -18 -21 -19 -19 -25 -22 -24 -20 -31 -21 -29 -20 -38 -19 Q-32 -18 -28 -15 L-26 -16 -20 -13 -19 -15 -13 -11 -13 -13 Q-5 -10 -2 0Z',
    '#9c865e',
    '#150f1e',
    1.6,
  )
  line(c, 'M0 1 Q-6 -20 -34 -19', '#ffe9bb', 1.05)
  if (detail) {
    line(
      c,
      'M-25 -19 Q-26 -17 -31 -16 M-21 -18 Q-24 -15 -27 -15 M-16 -16 Q-18 -13 -23 -13 M-13 -14 Q-15 -12 -18 -12 M-10 -12 Q-12 -10 -15 -10 M-7 -9 Q-9 -7 -12 -8 M-27 -19 Q-29 -22 -32 -23 M-23 -18 Q-25 -21 -28 -23 M-19 -16 Q-21 -21 -24 -22 M-15 -15 Q-16 -19 -19 -21 M-11 -12 Q-12 -16 -15 -18',
      '#ead2a7',
      0.52,
    )
    line(
      c,
      'M-25 -19 L-27 -21 M-20 -17 L-22 -20 M-16 -16 L-18 -18 M-12 -13 L-13 -16 M-8 -10 L-9 -13',
      '#241424',
      0.54,
    )
  }
  c.restore()
}
function moth(c: Ctx, p: Pose, time: number) {
  const elite = p.phase > 1
  place(c, -2, 3, -0.12 + sin(time * 4.3) * 0.1)
  shape(
    c,
    'M-2 -7 Q-21 -8 -28 13 L-30 12 -30 16 -36 21 -29 20 -30 23 -24 20 Q-7 20 4 6Z',
    wash(c, -17, -4, -10, 18, '#ffeecb', '#a49296', '#2d233a'),
    black,
    1.8,
  )
  shape(
    c,
    'M-3 -6 L-8 -3 -7 0 -13 1 -11 6 -19 7 -17 12 -24 12 -26 16 -30 17 -25 10 -20 9 -21 5 -15 4 -16 1 -9 0 -10 -4Z',
    '#f3e5cd',
  )
  line(c, 'M-25 10 Q-20 12 -20 18 M-21 4 Q-14 7 -13 15 M-14 -1 Q-8 4 -7 13 M-7 -5 Q-3 2 -2 9', '#372438', 1.7)
  line(c, 'M-24 9 L-21 11 M-20 4 L-18 5 M-13 -1 L-11 1', '#fff4db', 1)
  c.restore()
  place(c, 5, 7, 0.07 * sin(time * 4.4))
  line(
    c,
    'M5 -4 Q15 -3 17 10 L28 16 31 14 M0 3 L6 18 18 23 19 21 M-5 5 L-6 18 2 24 6 24 M9 -5 L15 4 25 11 28 9',
    black,
    2.4,
  )
  line(c, 'M6 -3 Q14 -2 17 10 L26 15 M2 6 L6 18 15 21 M-5 6 L-6 17 1 23 M16 4 L24 10', '#c4a978', 0.85)
  c.restore()
  shape(
    c,
    'M6 -15 Q-2 -17 -11 -10 L-9 -7 -15 -4 -12 -2 -16 3 -12 4 -13 9 -8 8 -9 13 -5 11 0 16 2 13 8 15 9 10 14 11 12 4 15 0 12 -10Z',
    wash(c, -4, -11, 6, 12, '#fffad3', '#d7c6ae', '#635367'),
    black,
    1.9,
  )
  shape(
    c,
    'M5 -14 L-1 -15 -8 -11 -3 -10 -12 -5 -8 -5 -13 1 -7 -1 -11 6 -4 3 -6 9 -1 6 -1 11 5 7 10 8 6 -3Z',
    '#faefd6',
  )
  shape(c, 'M-5 -6 L-7 -1 -5 5 -1 4 -1 6 6 5 7 2 10 -1 7 -8 -1 -10Z', '#58414b')
  shape(c, 'M-4 -5 L0 -2 -4 1 -5 -1Z M3 -1 L6 -5 7 -1 4 1Z M1 0 L3 3 -1 3Z', '#ffedc4')
  feather(c, 16, -12, 0.98, 0.83 + 0.08 * cos(time * 3.2), p.detail)
  place(c, 13, -7, 0.08 * cos(time * 4) + p.cast * 0.14)
  shape(
    c,
    'M-9 -6 L-7 -12 -1 -10 3 -12 7 -8 Q16 -5 12 2 L9 6 7 10 3 8 1 11 -3 9 -7 10 -6 5 -11 2 -8 1Z',
    wash(c, -6, -10, 4, 9, '#fff5cb', '#c0abb2', '#3b263e'),
    '#18101d',
    1.6,
  )
  shape(
    c,
    'M-8 -7 L-10 -11 -5 -9 -6 -14 -1 -10 3 -12 7 -7 4 -6 3 -3 -1 -5 -3 -1Z M-9 3 L-6 5 -7 8 -3 7 -2 10 2 8 -1 5Z',
    '#fff2d6',
  )
  ellipse(c, 11, -0.8, 2.9, 4, '#27122e', 0.1)
  ellipse(c, 11, -1.5, 1.8, 2.8, '#d997f1')
  ellipse(c, 11.6, -1.2, 0.65, 2.5, '#251631')
  ellipse(c, 1, 0, 5.8, 5.5, '#251631', -0.4)
  ellipse(c, 1.3, -0.3, 4.2, 4.1, wash(c, 0, -4, 3, 3, '#ffe6fd', elite ? '#d52974' : '#93529e', '#301042'))
  shape(c, 'M-3 -2 Q-1 -5 5 -4 L3 -3 -1 -1Z', '#d2a7d3')
  ellipse(c, 2, -0.3, 1.4, 3.8, '#22112e', 0.14)
  ellipse(c, 1.2, -1.8, 0.97, 0.68, '#fff6cc', -0.2)
  shape(c, 'M5 5 L7 3 10 5 7 10Z', '#130b24')
  if (p.detail) {
    line(
      c,
      'M-6 -4 L-4 -5 M-3 -7 L0 -6 M-4 4 L-2 6 3 6 M0 -8 L3 -9 M-9 -3 L-8 -6 M-8 -8 L-8 -11 M-10 5 L-12 8 M-4 7 L-5 11 M-5 6 L-8 7',
      '#ead4b3',
    )
    ellipse(c, 0, 1.7, 0.7, 0.7, '#ecb3ae')
    ellipse(c, -1, -2, 0.5, 0.5, '#ffeefd')
  }
  c.restore()
  feather(c, 11, -14, 1.12, 0.13 + 0.09 * cos(time * 3.1), p.detail)
  place(c, 21, -1, -0.2 * p.cast + 0.1 * sin(time * 4))
  line(c, 'M0 0 C-1 16 24 8 21 24 Q20 31 14 27 Q11 23 16 22', '#1d1326', 2.8)
  line(c, 'M0 0 C-1 16 24 8 21 24 Q20 31 14 27 Q11 23 16 22', p.cast > 0.2 ? '#f699ff' : '#c2999d', 1)
  if (p.cast > 0.01 || elite) {
    light(c, 16, 22, 7 + p.cast * 12, elite ? '#ff4692bf' : '#a235ffcf')
    ellipse(c, 16, 22, 1 + 1.75 * p.cast, 1 + 1.75 * p.cast, '#ffecfa')
    const n = p.detail ? 24 : 9
    for (let i = 0; i < n; i++) {
      const t = (time * 0.94 + 0.618 * i) % 1,
        a = t * 9 + i * 7
      const r = (1 - t) * (12 + p.cast * 9)
      const k = 0.25 + sin(t * PI) * (i % 3 ? 0.68 : 1.23)
      ellipse(
        c,
        16 + cos(a) * r * 0.8,
        22 + r * (0.82 + 0.25 * sin(a)),
        k,
        k * 1.5,
        i % 3 ? '#d9a1ff' : '#fff8d7',
        a,
      )
    }
  }
  c.restore()
}
export const leech: Painter = (c, p) => {
  start(c)
  const time = p.t + p.seed * 5
  const flutter = time * 13 + 0.7 * sin(time * 2.2) + 0.43 * p.stride
  const beat = (0.5 + 0.5 * sin(flutter)) * (1 - p.cast * 0.79)
  const bob = 3.4 * sin(time * 3.1) + 1.2 * cos(flutter) - p.cast * 4
  place(c, 0, -53 + bob, 0.04 * sin(time * 2) - 0.08 * p.walk + 0.03 * p.hurt)
  c.scale(0.95, 0.94)
  light(c, -1, 0, 48, p.phase > 1 ? '#c9196aab' : '#6736ad87')
  lowerWing(c, p, 0.6 * beat + 0.21 * (1 + sin(flutter - 0.6)), 1)
  upperWing(c, p, beat, 1)
  lowerWing(c, p, 0.65 * beat + 0.175 * (1 + sin(flutter - 0.75)), -1)
  upperWing(c, p, beat, -1)
  moth(c, p, time)
  c.restore()
  c.restore()
}

// BLUTREITER. The mount usually trots on diagonal pairs. A charge brings the
// two hind legs together first, with the forelegs leading into suspension.
function steedLeg(c: Ctx, p: Pose, front: boolean, near: boolean, bob: number, tilt: number) {
  const w = p.walk,
    gallop = p.cast,
    ember = p.phase > 1
  const rest = front ? (near ? 18 : 24) : near ? -25 : -19
  const offset = (near === front ? 0 : 0.5) + gallop * (near ? 0 : front ? -0.34 : 0.34)
  const cycle = p.stride / tau + offset
  const t = cycle - Math.floor(cycle),
    air = 0.53 + 0.15 * gallop
  const u = min(1, t / air),
    up = sin(u * PI)
  // Toe rolls under, then flicks forward. Match its horizontal velocity at
  // take-off and landing to the speed during the planted part of a stride.
  const swing =
    t < air ? -cos(u * PI) - (air / ((1 - air) * PI)) * sin(tau * u) : 1 - (2 * (t - air)) / (1 - air)
  const travel = (12 + gallop * 5) * w * swing
  const lift = w * (front ? 12 : 10) * up * (1.1 + 0.26 * cos(u * PI))
  const angle = w * up * (front ? 0.64 + 0.86 * cos(u * PI) : 0.59 + 0.69 * cos(u * PI))
  const x = (front ? 19 : -21) + (near ? -2 : 2),
    y = -40 + bob + x * tilt
  const root: Point = [x, y]
  const hoof: Point = [rest + travel, (near ? -5.7 : -7.6) - lift]
  const elbow: Point = front
    ? [x - 3 + travel * 0.37 - lift * 0.14, y + 9 - lift * 0.16]
    : [x + 7 + travel * 0.59, y + 10 - lift * 0.32]
  const joint = hinge(elbow, hoof, front ? 15.7 : 17.5, 14.3, front ? 1 : -1)
  const bone = near ? '#787982' : '#383444'
  const metal = near ? '#8a6e4a' : '#4b3b34'
  limb(c, root, elbow, 10)
  shape(c, 'M-7 -4 Q1 -10 7 -5 Q9 4 5 10 L3 13 -4 12 Q-8 9 -7 -4Z', near ? '#373643' : '#161522', black, 1.4)
  c.restore()
  limb(c, elbow, joint, 15)
  c.scale(0.91, 1)
  shape(c, 'M-5 -2 Q-6 2 -3 8 L-2.6 15 0 18 2.8 15 3 8 Q6 3 5 -2Z', near ? '#33313c' : '#1a1826', black, 1.6)
  shape(c, 'M-4 -1 L-2 6 -1 12 0 6 3 -2 0 0Z', bone)
  line(c, 'M-3.5 5 L.2 7 3.2 5', metal, 1.3)
  c.restore()
  limb(c, joint, hoof, 13)
  c.scale(0.89, 1)
  shape(c, 'M-3 -1 Q0 -5 3 -1 L2 7 3 12 1 15 -3 14 -2 7Z', near ? '#45414a' : '#1e1b28', black, 1.5)
  shape(c, 'M-2 1 L0 -1 1 2 0 9 -1 11Z', near ? '#bcb29f' : '#535160')
  line(c, 'M-2.5 2 L0 3 2 2 M-2 9 L1 10 2 9', metal, 1.3)
  c.restore()
  place(c, ...hoof, angle)
  c.scale(0.91, 1)
  shape(c, 'M-3 -1 L2 -2 4 2 6 4 5 5 -3 5 -4 3Z', '#171823', black, 1.2)
  shape(c, 'M0 -1 L2 -1 4 2 5 3 1 3Z', bone)
  line(c, 'M-3 4 L1 4.5 5 4', metal, 1.1)
  if (ember || gallop > 0.03) {
    c.globalAlpha *= ember ? 1 : gallop
    line(c, 'M-3 4 L1 4.5 5 4', '#ef502d', 1.1)
    light(c, 0.5, 3.5, 5 + gallop, '#ff411677')
  }
  c.restore()
}
function ironSteed(c: Ctx, p: Pose, nod: number) {
  shape(
    c,
    'M-32 -41 Q-28 -53 -13 -50 Q2 -46 15 -51 Q21 -61 31 -65 L39 -59 34 -50 Q30 -34 22 -32 C10 -31 9 -25 -4 -28 Q-12 -31 -18 -31 Q-31 -26 -32 -41Z',
    wash(c, -21, -50, -17, -29, '#6d6a75', '#302b38', '#171621'),
    black,
    1.7,
  )
  shape(
    c,
    'M-18 -49 C-5 -45 9 -49 17 -54 L18 -32 Q6 -29 2 -25 Q-9 -29 -14 -31 L-23 -36Z',
    '#3e1a24',
    black,
    1.5,
  )
  shape(c, 'M-27 -44 L-22 -41 -23 -33 -30 -38Z M6 -44 L11 -47 16 -45 12 -41 11 -35 8 -33Z', '#76615b')
  line(c, 'M-18 -32 Q-3 -32 2 -26 L15 -33', gilt, 1.2)
  // The horse wears the torn, inverted sun of its rider's house.
  shape(
    c,
    'M-31 -46 Q-24 -53 -13 -50 L-7 -49 -9 -28 -15 -31 -16 -25 -19 -29 -23 -26 -25 -32 -31 -28 -29 -34 -35 -32Z',
    wash(c, -24, -48, -18, -28, '#b42c38', '#6f1325', '#2c1226'),
    black,
    1.6,
  )
  shape(
    c,
    'M-27 -46 Q-22 -49 -16 -48 L-24 -44 -28 -38Z M-21 -31 L-25 -31 -21 -34 -17 -42 -17 -36Z M-11 -46 L-14 -34 -12 -30Z',
    '#d03a38',
  )
  line(
    c,
    'M-33 -34 L-29 -44 M-30 -30 L-25 -34 -23 -28 -19 -31 -16 -28 M-30 -46 Q-23 -51 -16 -49',
    '#d3a469',
    0.95,
  )
  shape(
    c,
    'M-26 -34 L-24 -39 -27 -42 -23 -41 -21 -47 -20 -42 -17 -43 -19 -39 -17 -36 -21 -37 -24 -34 -23 -38Z',
    '#e3b777',
  )
  ellipse(c, -22.1, -39.4, 2.1, 2.6, '#571626', 0.38)
  if (p.detail) {
    line(
      c,
      'M-31 -37 L-29 -40 M-30 -42 L-29 -45 M-28 -44 L-26 -45 M-27 -34 L-28 -32 M-21 -31 L-19 -32 M-17 -35 L-16 -38 M-16 -43 L-18 -45',
      '#efb474',
      0.62,
    )
    line(
      c,
      'M-31 -38 L-32 -36 M-25 -45 L-22 -47 M-20 -33 L-19 -35 M-25 -34 L-26 -33 M-13 -36 L-14 -34',
      '#43182a',
      0.9,
    )
  }

  // Neck, mane, and the polished rings of an old ceremonial collar.
  shape(
    c,
    'M12 -49 Q19 -65 33 -67 L37 -62 34 -52 28 -43 Q27 -33 17 -33 L15 -39Z',
    wash(c, 21, -64, 30, -40, '#7b737a', '#27252e', '#151421'),
    black,
    1.7,
  )
  shape(c, 'M17 -55 Q19 -60 24 -61 L22 -53 19 -50 20 -41 16 -45Z M28 -58 L25 -52 29 -47 25 -45Z', '#655c69')
  shape(
    c,
    'M32 -65 Q25 -72 17 -67 L20 -66 Q10 -65 9 -60 L15 -61 6 -54 13 -55 8 -50 17 -52 14 -48 23 -54 21 -54 28 -62Z',
    '#1b1924',
    black,
    1.2,
  )
  shape(
    c,
    'M31 -65 Q20 -68 14 -63 L21 -63 15 -58 23 -60 17 -53 25 -57 24 -61Z',
    p.phase > 1 ? '#d83e30' : '#625362',
  )
  line(c, 'M14 -51 Q17 -46 23 -43 M17 -56 Q20 -50 28 -48 M21 -60 Q25 -55 31 -54', '#997857', 1)
  shape(c, 'M15 -48 C17 -42 24 -42 30 -43 L26 -36 24 -28 19 -31 19 -28 14 -33Z', '#3b2630', black, 1.3)
  shape(c, 'M16 -46 L23 -42 29 -42 26 -39 22 -37 18 -39Z M17 -37 L22 -35 21 -31 18 -33Z', '#8e2834')
  line(c, 'M15 -48 Q21 -42 30 -43 L27 -39 24 -32 M16 -43 L21 -40', '#bf904e', 1.3)
  ellipse(c, 22.3, -40.5, 2.7, 3, gilt)
  ellipse(c, 22.3, -40.5, 1.6, 2, '#c12534')

  place(c, 33, -63, nod)
  c.scale(0.95, 0.97)
  shape(c, 'M1 0 Q1 -7 5 -13 L8 -8 6 -1Z', '#343141', black, 1.5)
  shape(c, 'M-4 -3 Q-4 -10 -10 -13 L-9 -5 -5 0Z', '#514450', black, 1.4)
  shape(
    c,
    'M-6 -4 Q0 -8 8 -4 L12 2 13 6 21 14 Q25 15 23 19 L20 22 17 20 15 23 11 20 12 17 5 13 1 13 Q-6 10 -6 4Z',
    wash(c, 7, -4, 4, 15, '#cfb99f', '#897a70', '#3b3040'),
    black,
    1.9,
  )
  shape(c, 'M8 3 L21 14 19 18 15 16 11 13 9 10 5 10Z M3 11 L9 11 11 15 9 14 7 14Z', '#eee2bc')
  shape(c, 'M1 -2 Q8 -2 10 5 Q6 10 1 8 L-2 3Z M16 14 L18 12 21 16 18 17Z M7 11 L13 14 11 15Z', '#231525')
  line(c, 'M10 15 L17 20 20 19 M12 14 L14 16 M4 8 L2 10', '#211827', 1.1)
  shape(
    c,
    'M-7 -4 L-3 -7 4 -8 10 -4 13 3 17 9 13 10 8 4 5 1 -1 2 -1 7 5 10 0 12 -6 8 -8 3Z',
    wash(c, -5, -6, 7, 8, '#b1b8c2', '#484557', '#1c1c2a'),
    black,
    1.45,
  )
  shape(c, 'M-6 -4 L-2 -6 6 -6 -1 -4 -6 1Z M3 -4 L9 -3 14 7 8 0Z M-6 -2 L-5 5 -3 7 -3 0Z', '#9297a1')
  line(c, 'M-6 8 L-1 11 4 10 M-1 2 L5 0 9 3 14 9 M1 -7 L6 -6 11 -2 M12 13 L14 11 17 10', '#bd9054', 1.1)
  line(c, 'M-4 -5 L-2 -6 2 -7 M9 -3 L14 5', '#e6e5d7', 0.8)
  light(c, 5, 4, 7 + 4 * p.cast, '#ff221af5')
  shape(c, 'M1 2 L8 4 6 6 2 5Z', '#ff5943')
  line(c, 'M3 3.5 L6 4.3', '#fff9c9', 1.1)
  if (p.detail) {
    line(
      c,
      'M-4 0 L-4 4 M-6 -2 L-4 -4 M1 -3 L3 -3 M-1 8 L1 9 M11 7 L13 9 M18 14 L20 16 M13 16 L12 18 M15 18 L14 20 M17 19 L16 21',
      '#eed7a9',
      0.65,
    )
    line(c, 'M10 9 L11 8 M-8 -10 L-5 -6 M0 -5 L-3 -3', '#2e2634', 0.75)
  }
  c.restore()
}

function mountTail(c: Ctx, p: Pose, wind: number) {
  place(c, -25, -44, 0.03 + wind * 0.12 + 0.45 * p.cast)
  shape(
    c,
    'M1 -2 C-9 -9 -12 -4 -16 3 Q-18 10 -26 11 L-22 13 Q-26 16 -32 12 Q-28 19 -23 18 L-29 22 Q-22 25 -16 20 Q-18 25 -24 27 C-8 25 -12 7 -1 5Z',
    wash(c, -16, -2, -24, 21, '#676370', '#38303f', '#170f1c'),
    black,
    1.7,
  )
  shape(
    c,
    'M-2 -2 Q-11 -7 -16 5 L-13 3 Q-16 13 -24 15 C-11 13 -17 5 -2 -2Z M-6 3 Q-13 6 -13 14 L-19 19 Q-11 17 -11 11Z',
    p.phase > 1 ? '#ce4527' : '#71606a',
  )
  if (p.detail)
    line(
      c,
      'M-5 -2 Q-12 -3 -15 5 M-11 10 L-14 17 -19 20 M-16 9 L-19 12 M-24 19 L-28 21 M-17 19 L-19 24',
      '#a47569',
      0.7,
    )
  c.restore()
}
function banner(c: Ctx, p: Pose, wind: number) {
  place(c, -8, -71, -0.09 + 0.14 * wind + 0.24 * p.cast)
  shape(
    c,
    'M12 0 C-9 -10 -23 10 -44 4 L-37 10 -53 9 Q-48 18 -35 17 L-40 20 Q-28 25 -15 17 L-19 21 Q-10 21 5 10Z',
    wash(c, -27, 0, -22, 21, '#cd3b3d', '#701628', '#270f20'),
    black,
    1.7,
  )
  shape(
    c,
    'M7 0 Q-10 -5 -24 6 L-36 7 C-25 12 -12 3 7 0Z M-45 12 Q-35 16 -18 9 L-25 15 -31 14 -35 16Z M-39 19 Q-32 19 -28 17 L-24 18 -32 21Z',
    '#d03b39',
  )
  shape(c, 'M-2 2 L-9 10 -23 16 -18 14 -16 10 -26 11 -16 6Z M-49 10 Q-39 15 -29 12 L-36 10Z', '#481023')
  line(c, 'M-49 11 Q-43 16 -34 15 M-34 20 Q-23 21 -10 12 M-39 6 Q-25 9 -15 3', '#dd8a57', 1)
  // Two loose threads lag behind the heavy velvet.
  const wave = 2.6 * sin(7 * p.t + 5 * p.seed + 0.4 * p.stride)
  c.beginPath()
  c.moveTo(-26, 19)
  c.bezierCurveTo(-40, 19, -37, 26 + wave, -52, 23 + wave)
  c.moveTo(-29, 8)
  c.bezierCurveTo(-43, 3, -44, 8 - wave, -52, 4 - wave)
  c.strokeStyle = '#9b2630'
  c.lineWidth = 1.2
  c.stroke()
  if (p.detail) {
    line(
      c,
      'M-29 9 L-25 8 M-33 10 L-32 9 M-42 14 L-35 14 M-13 6 L-5 3 M-25 16 L-23 15 M-22 8 L-18 7',
      '#ffb37f',
    )
    line(c, 'M-14 3 Q-7 0 -3 2 M-40 10 L-36 13 M-26 6 L-29 8', '#35131e')
  }
  c.restore()
}
function riderHead(c: Ctx, p: Pose, wind: number) {
  const elite = p.phase > 1
  // A torn silk crest, rather than a rigid extension of the helm.
  place(c, -2, -8, wind * 0.12)
  shape(
    c,
    'M4 3 C-8 -14 -21 3 -36 -3 L-31 1 -42 1 Q-35 6 -29 5 L-34 7 Q-27 10 -18 5 Q-17 8 -24 9 C-15 12 -8 2 -3 4Z',
    wash(c, -21, -6, -18, 8, '#eb5746', '#9c1329', '#390e22'),
    black,
    1.5,
  )
  shape(
    c,
    'M1 1 C-9 -7 -12 1 -23 0 L-17 2 -23 4 Q-14 -1 -9 0 L-12 2 -6 0Z M-37 2 L-28 3 -23 1 -25 4Z',
    '#f34a43',
  )
  line(c, 'M-23 -1 Q-18 0 -13 -3 L-10 -2 M-29 7 L-24 6', '#ef9961', 0.85)
  c.restore()
  if (elite) {
    light(c, 0.5, -4, 17, '#ff631fc9')
    shape(c, 'M-7 0 L-16 -15 -6 -10 -2 -18 3 -11 10 -15 7 0Z', '#bf7d3b', '#4b1f26', 1.2)
    shape(c, 'M-6 -4 L-13 -12 -6 -8 -2 -16 3 -8 8 -12 3 -4Z', '#fff1aa')
  }
  shape(
    c,
    'M-7 6 L-10 -3 Q-10 -10 -3 -12 Q4 -14 9 -8 L11 -1 9 2 9 9 3 14 -6 9Z',
    wash(c, -7, -11, 6, 8, '#bcc8cf', '#444857', '#141521'),
    black,
    1.8,
  )
  shape(c, 'M-8 -4 Q-6 -11 1 -11 L-4 -8 -5 -5Z M1 -10 L6 -9 9 -5 5 -4Z M-8 1 L-3 3 -1 8 -6 6Z', '#7f8497')
  shape(c, 'M-5 -2 L13 -5 10 2 5 4 -3 2Z', '#0b0c16')
  shape(c, 'M-3 2 L4 3 10 0 11 8 4 14 -1 10Z', '#2a2a3a', '#11121d', 0.9)
  shape(c, 'M4 4 L10 1 10 8 4 13Z', '#555464')
  shape(c, 'M-1 -13 L3 -14 8 -4 5 -3Z M-11 -7 L-7 -4 -6 2 -9 0Z', '#b08b5e', '#15171d', 1)
  line(c, 'M-8 -3 L-3 -3 10 -6 13 -4 M-6 7 L-2 9 4 13 10 8 M5 4 L4 12', gilt, 1.2)
  line(c, 'M-7 -7 L-4 -10 0 -11 M-3 -4 L3 -5 M2 -12 L5 -6', '#f3e7d0', 0.9)
  line(c, 'M-1 4 L0 7 M1 5 L2 9 M7 4 L7 7 M9 3 L9 6', '#090d16', 1)
  light(c, 4, -0.6, 7 + p.cast * 4, '#fa221cf9')
  shape(c, 'M-2 -.8 L5 -2 9 -3 8 -.5 5 .4 1 .8Z', '#ff442f')
  line(c, 'M2 -.5 L7 -1.6', '#ffe4a3', 0.95)
  if (p.detail) {
    line(
      c,
      'M-6 -1 L-4 0 -5 2 -7 0Z M-7 3 L-6 5 M-3 4 L-2 8 M-6 -6 L-3 -9 M-2 -8 L1 -7 M-3 -5 L-1 -6',
      '#bec8cf',
      0.6,
    )
  }
}
function rider(c: Ctx, p: Pose, pitch: number, wind: number) {
  // Seat and lower leg stay connected to the stirrup, independently of torso.
  shape(c, 'M-17 -53 L-6 -48 8 -48 11 -52 10 -43 -2 -39 -16 -43Z', '#482529', black, 1.6)
  line(c, 'M-17 -52 L-14 -47 -3 -44 9 -49 M-8 -42 L-7 -26 1 -26 0 -42', gilt, 1.2)
  shape(
    c,
    'M-12 -52 L-3 -50 6 -44 7 -39 2 -36 -2 -29 4 -27 4 -25 -7 -25 -8 -28 -5 -40 -13 -44Z',
    wash(c, -10, -49, 3, -27, '#9096a3', '#393949', '#14141e'),
    black,
    1.8,
  )
  shape(c, 'M-5 -48 L3 -43 1 -40 -7 -43Z M-3 -38 L1 -37 -5 -30Z', '#656573')
  shape(c, 'M-1 -41 L4 -45 8 -42 7 -38 3 -36 -1 -39Z', '#32333f', '#b59062', 1)
  line(c, 'M-9 -44 L-4 -43 M-6 -36 L0 -34 M-7 -28 L-3 -27 M2 -41 L4 -43 7 -41', '#ccbaa2', 0.85)
  place(c, -4, -48, pitch)
  shape(
    c,
    'M-8 -3 Q-11 -13 -8 -20 L-11 -26 -2 -31 8 -29 13 -18 8 -9 8 -2 -2 2Z',
    wash(c, -6, -26, 7, -3, '#8391a1', '#383746', '#181722'),
    black,
    1.8,
  )
  shape(c, 'M0 -25 L6 -26 11 -17 5 -16Z M-7 -9 L-4 -11 3 -8 8 -11 7 -8 2 -6Z', '#757783')
  line(c, 'M-9 -6 L3 -3 8 -5 M-6 -10 L2 -8 9 -11', '#987147', 1.4)
  place(c, 4 + p.hurt, -32, -0.7 * pitch - 0.1)
  c.scale(0.91, 0.94)
  riderHead(c, p, wind)
  c.restore()
  shape(c, 'M-12 -25 L-9 -31 -3 -26 5 -20 11 -23 10 -18 3 -16 -4 -22Z', '#8d1925', '#221421', 1.3)
  line(c, 'M-10 -28 L-3 -24 4 -19 7 -21', '#e34b41', 0.8)
  // Bridle hand and fluted shoulder.
  shape(
    c,
    'M-8 -20 L1 -22 3 -14 10 -12 17 -16 22 -13 21 -8 10 -5 1 -6 -4 -9Z',
    wash(c, -5, -16, 11, -7, '#89919a', '#424259', '#212130'),
    black,
    1.7,
  )
  shape(c, 'M2 -14 L4 -16 8 -13 14 -15 16 -9 9 -6 5 -7Z', '#585668', '#171924', 1.3)
  shape(c, 'M2 -14 L6 -13 7 -10 4 -10Z M9 -12 L13 -14 14 -12Z', '#bac1c8')
  line(c, 'M3 -14 L6 -8 M14 -15 L16 -9 M18 -13 L20 -10 M16 -12 L18 -9', gilt, 1)
  shape(
    c,
    'M-13 -23 L-10 -29 -4 -30 1 -26 4 -20 -1 -14 -9 -14 -14 -17Z',
    wash(c, -9, -28, -5, -15, '#c2cbd2', '#4b4c5f', '#1d1c2a'),
    black,
    1.7,
  )
  shape(c, 'M-12 -24 L-9 -28 -5 -29 1 -24 -5 -26Z M-11 -23 L-5 -25 -7 -17Z', '#8c93a2')
  line(c, 'M-13 -18 L-7 -16 -2 -16 3 -21 M-13 -23 L-5 -26 2 -22', '#b89960', 1.1)
  line(c, 'M-12 -25 L-9 -28 -5 -29 M-11 -23 L-7 -25 M-13 -18 L-9 -17', '#e0dec7', 0.8)
  if (p.detail) {
    line(
      c,
      'M-4 -23 L-2 -20 -5 -18 -7 -21Z M-3 -9 L-1 -8 M-3 -12 L-1 -10 M7 -14 L11 -15 M8 -8 L12 -10',
      '#c8b188',
    )
    line(c, 'M-10 -20 L-9 -20 M-8 -25 L-7 -26 M4 -6 L7 -7 M20 -13 L21 -12', rim, 0.8)
  }
  c.restore()
}
function reins(c: Ctx, pitch: number, nod: number) {
  const hand: Point = [-4 + 19 * cos(pitch) + 10 * sin(pitch), -48 + 19 * sin(pitch) - 10 * cos(pitch)]
  const bit: Point = [33 + 11.4 * cos(nod) - 13.6 * sin(nod), -63 + 11.4 * sin(nod) + 13.6 * cos(nod)]
  c.beginPath()
  c.moveTo(...hand)
  c.quadraticCurveTo(32, -40, ...bit)
  c.moveTo(...hand)
  c.quadraticCurveTo(30, -34, ...bit)
  c.strokeStyle = black
  c.lineWidth = 2.2
  c.stroke()
  c.strokeStyle = '#b28a5a'
  c.lineWidth = 0.75
  c.stroke()
  ellipse(c, bit[0], bit[1], 2.3, 2.3, gilt)
  ellipse(c, bit[0], bit[1], 1.2, 1.2, '#241826')
}
function chargeWake(c: Ctx, p: Pose, time: number) {
  const k = p.cast,
    ember = p.phase > 1
  if (k < 0.04 && !ember) return
  c.save()
  c.globalAlpha *= ember ? 1 : k
  place(c, -5, -17)
  c.scale(1, 0.32)
  light(c, 0, 7, 42, ember ? '#ff481777' : '#f32e203d')
  c.restore()
  const n = (p.detail ? 24 : 9) + (ember ? 6 : 0)
  c.beginPath()
  for (let i = 0; i < n; i++) {
    const t = (time * 1.5 + 0.618 * i) % 1
    const x = 25 - (i % 3) * 19 - t * 43
    const y = -3 - t * (11 + ((i * 13) % 73))
    const length = (0.4 + k * 5 + (i % 5)) * sin(t * PI)
    c.moveTo(x, y)
    c.lineTo(x - length, y - 0.2)
    c.lineTo(x, y - 0.15 * length)
    c.closePath()
  }
  c.fillStyle = ember ? '#ffc06fcc' : '#ff7033cf'
  c.fill()
  c.restore()
}
export const charger: Painter = (c, p) => {
  start(c)
  c.scale(0.97, 1)
  const time = p.t + 4 * p.seed,
    s = p.stride,
    w = p.walk,
    gallop = p.cast
  const bob = -3 + 0.5 * sin(time * 2.9) + w * (1.3 * cos(2 * s - 0.5) - 2.2 * gallop * sin(s))
  const tilt = w * (0.024 * sin(s * 2) - 0.08 * gallop * cos(s))
  const wind = 0.7 * sin(time * 4.7) + 0.3 * cos(s * 2) * w
  const nod = 0.13 * w * cos(2 * s - 0.7) + 0.052 * sin(time * 2.2) - gallop * 0.18
  const pitch = 0.05 * sin(time * 2.3) + 0.066 * w * cos(s * 2 + 0.75) + gallop * 0.23
  chargeWake(c, p, time)
  steedLeg(c, p, false, false, bob, tilt)
  steedLeg(c, p, true, false, bob, tilt)
  place(c, 0, bob, tilt)
  mountTail(c, p, wind)
  c.restore()
  steedLeg(c, p, false, true, bob, tilt)
  steedLeg(c, p, true, true, bob, tilt)
  place(c, 0, bob, tilt)
  banner(c, p, wind)
  ironSteed(c, p, nod)
  reins(c, pitch, nod)
  rider(c, p, pitch, wind)
  c.restore()
  c.restore()
}
