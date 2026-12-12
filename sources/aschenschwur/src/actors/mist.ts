import type { Painter } from './contract'

type Ctx = CanvasRenderingContext2D
type Ink = string | CanvasGradient
const { sin, cos, PI, hypot, atan2 } = Math
const tau = PI * 2
const black = '#090c12'
const gold = '#c99b54'
const ivory = '#fff3bf'

// Paths here are constant even when their local coordinates are articulated.
// Create lazily so loading the bestiary definitions needs no browser globals.
const paths = new Map<string, Path2D>()
function path(s: string) {
  let item = paths.get(s)
  if (!item) {
    item = new Path2D(s)
    paths.set(s, item)
  }
  return item
}
function paint(c: Ctx, fill: Ink | null, s: string, line?: Ink, width = 1) {
  const shape = path(s)
  if (fill) {
    c.fillStyle = fill
    c.fill(shape)
  }
  if (line) {
    c.lineWidth = width
    c.strokeStyle = line
    c.stroke(shape)
  }
}
function line(c: Ctx, color: Ink, width: number, s: string) {
  paint(c, null, s, color, width)
}
function tint(
  c: Ctx,
  a: number,
  b: number,
  x: number,
  y: number,
  top: string,
  mid: string,
  end: string,
  stop = 0.48,
) {
  const g = c.createLinearGradient(a, b, x, y)
  g.addColorStop(0, top)
  g.addColorStop(stop, mid)
  g.addColorStop(1, end)
  return g
}
function oval(c: Ctx, fill: Ink, x: number, y: number, rx: number, ry = rx, tilt = 0) {
  c.fillStyle = fill
  c.beginPath()
  c.ellipse(x, y, rx, ry, tilt, 0, tau)
  c.fill()
}
function aura(c: Ctx, x: number, y: number, size: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, size)
  g.addColorStop(0, color)
  g.addColorStop(1, color.slice(0, 7) + '00')
  oval(c, g, x, y, size)
}
function local(c: Ctx, x: number, y: number, tilt = 0) {
  c.save()
  c.translate(x, y)
  if (tilt) c.rotate(tilt)
}
function star(c: Ctx, x: number, y: number, size: number, fill: string, tilt = 0) {
  local(c, x, y, tilt)
  c.scale(size, size)
  paint(c, fill, 'M0 -1Q.04 -.12 .72 0Q.06 .09 0 1Q-.06 .09 -.72 0Q-.04 -.12 0 -1Z')
  c.restore()
}

const mint = '#a4fff2'
const foam = '#f1ffed'
const abyss = '#08171e'
const jade = '#51cabd'

/** Thin fragments of the funeral train. Each curl drifts out of phase. */
function train(c: Ctx, t: number, rush: number, detail: boolean) {
  for (let i = 0; i < 3; i++) {
    local(c, -9 + i * 8, -43 + i * 1.2, 0.11 * sin(t * 3.3 - i * 1.7) + 0.13 * rush - 0.21 * i)
    c.scale(1 - i * 0.12, 0.86 + sin(3 * t + i) * 0.052)
    paint(
      c,
      i === 1 ? '#4ce9d595' : '#329f9b9f',
      'M-1 -5C-21 7 0 28 -23 28Q-33 27 -27 20C-44 27 -25 44 -10 32C8 21 -10 20 8 8L5 -5Z',
    )
    paint(
      c,
      i === 1 ? '#afffe5aa' : '#53d9beae',
      'M-4 -1C-14 8 -6 22 -17 29Q-35 36 -29 23C-42 38 -10 37 -9 22Z',
    )
    if (detail) line(c, mint, 0.46, 'M-21 37Q-8 39 -5 26M-27 30C-13 35 -7 20 -7 13')
    c.restore()
  }
}

function pallor(c: Ctx, t: number, elite: boolean, detail: boolean, hurt: number) {
  // Drowned silver crown, funeral veil and light leaking out of the eye sockets.
  if (elite) {
    local(c, -1, -3, 0.07 * sin(t * 1.8))
    paint(c, '#033238e3', 'M-15 -2Q-8 -8 -9 -19L-5 -14L-1 -26L3 -15L11 -19L10 -7L14 -4L10 6Z', gold, 1.2)
    line(c, ivory, 0.7, 'M-9 -18L-6 -10M-1 -23L-1 -12M10 -17L7 -9')
    star(c, -1, -17, 3.8, mint)
    c.restore()
  }
  paint(
    c,
    tint(c, -10, -13, 9, 6, '#d7fff1', '#79dbc9', '#144057'),
    'M-8 11Q-17 2 -12 -9C-9 -19 6 -19 10 -11Q15 -4 9 10L0 14Z',
    abyss,
    1.9,
  )
  paint(c, '#14454a', 'M-2 -10C-11 -7 -12 4 -8 12L4 13Q14 5 10 -8Z')
  paint(
    c,
    hurt > 0.55 ? '#fffcec' : tint(c, -5, -8, 8, 8, '#daffea', '#75c5b6', '#285760'),
    'M-5 -8Q-4 -13 8 -9L10 -6L10 -1L8 4L5 9Q3 10 0 7L-5 3L-7 -4Z',
    abyss,
    0.75,
  )
  paint(c, '#2e6569', 'M-5 -2L-2 3L1 4L1 6L5 9Q0 9 -5 3ZM6 -2L4 3L7 2Z')
  paint(c, abyss, 'M-5 -4Q-2 -1 3 -2Q3 3 -1 2L-4 .5ZM7 -2L11 -5L10 0L8 2Z')
  paint(c, '#e0fff3', 'M5 -1L7 2L5.5 2.4Z')
  paint(c, '#042e37', 'M1 5Q4 3 6 4Q6 8 3 7ZM-2 1L0 6L0 1Z')
  paint(c, foam, 'M-2 -1L2 0L0 1ZM8 0L10 -2L9 .5Z')
  if (detail) {
    line(c, '#1cffed', 0.6, 'M0 1L-.3 5.2M9 -.4L7.8 3')
    line(c, foam, 0.55, 'M-4 -5L2 -3M7 -3L10 -5M3 8L4.5 8.5')
  }
  aura(c, 1, -0.4, 5, '#34ffedb3')
  if (detail) {
    line(c, '#97f7d8', 0.43, 'M-2 2L-.5 3.5M2 -1L4 -1M4 3L6 3M5 8L7 6M-3 -5L-1 -5')
    line(c, '#194451', 0.55, 'M-5 -3L-2 -2L0 -2M6 -3L8 -4M3 4L5 4M-2 1L-2 2.5L-.5 3.5L-.9 6')
  }
  paint(c, '#22434a', 'M-13 0L-15 -15L-11 -9L-8 -18L-4 -13L2 -19L6 -11L10 -14L11 -8Q3 -10 -1 -4Z', abyss, 1)
  paint(
    c,
    elite ? ivory : '#afffe3',
    'M-15 -15L-11 -8L-9 -6L-5 -8L-8 -18L-4 -12L-2 -9L2 -19L3 -10L6 -10L10 -14L10 -9L6 -8L1 -5L-4 -7L-10 -4Z',
  )
  if (detail || elite) line(c, gold, 1, 'M-11 -2L-4 -8L2 -6L4 -9L8 -8L10 -9')
  paint(c, '#48f5d2', 'M2 -13L4 -9L2 -5L0 -9Z', abyss, 0.82)
  star(c, 1.5, -10, 2.4, foam)
  local(c, -9, -5, 0.12 * cos(2 * t))
  paint(c, mint, 'M0 -2C-12 5 2 17 -16 26C-3 26 -6 11 -3 8Q-4 18 2 20Q-2 10 3 -1Z')
  paint(c, jade, 'M-2 0Q-7 14 -1 17L-4 10Q-6 23 -16 26Q-1 26 -2 0Z')
  if (detail) line(c, foam, 0.57, 'M2 -1Q-1 5 -1 9M-2 -2C-11 5 -1 15 -13 23')
  c.restore()
  local(c, -7, 0.8, sin(t * 2.8) * 0.13)
  line(c, gold, 1, 'M0 0L0 7')
  paint(c, foam, 'M0 6L2 9L0 12L-2 9Z', gold, 0.55)
  c.restore()
}

/** Spectral lady, borne by currents running against the direction of travel. */
export const wraith: Painter = (c, p) => {
  const { cast, detail, hurt } = p
  const elite = p.phase > 1
  const t = p.t + 5.33 * p.seed
  const sw = sin(t * 2.25)
  const drift = cos(t * 2.01)
  const rush = p.walk + cast * 0.6
  const vanish = Math.max(0, (sin(t * 2.55) + cos(t * 5.3) - 0.92) * 0.92)
  local(c, 1.65 * sw + 1.4 * p.walk - hurt * 2.5, 2.32 * drift - cast * 2.15 - 3.75)
  c.scale(1, 0.97)
  c.lineCap = c.lineJoin = 'round'
  aura(c, -3, -45, 50, elite ? '#33ffd474' : '#0acabd51')
  train(c, t, rush, detail)
  // Negative spaces between the locks preserve a silhouette even through the veil.
  local(c, 0, -82, 0.13 * sw + 0.13 * rush)
  const hair = tint(c, -26, 0, -20, 33, '#64e0c8ce', '#1d747bbf', '#0b3440ca')
  paint(
    c,
    hair,
    'M5 0C-18 -9 -32 18 -44 0C-46 16 -30 16 -23 14Q-39 24 -41 17Q-36 32 -21 19C-35 30 -28 40 -46 41Q-23 45 -16 27L-1 25L6 10Z',
    abyss,
    1.5,
  )
  paint(
    c,
    '#65ebd6c4',
    'M-30 21C-21 2 -7 12 -3 -4C-16 -5 -37 17 -44 0C-44 12 -31 14 -24 9Q-19 6 -17 7Q-29 12 -30 21Z',
  )
  paint(c, jade, 'M-29 37Q-21 27 -23 22Q-27 28 -39 31Q-24 23 -23 18L-13 12Q-21 22 -20 26Z')
  if (detail) {
    line(
      c,
      mint,
      0.8,
      'M-39 5Q-33 10 -24 5M-31 13L-24 12M-12 10C-24 23 -11 29 -41 39M-12 -2C-22 4 -34 3 -39 -2',
    )
    line(
      c,
      '#aaffeadb',
      0.46,
      'M-9 4Q-16 5 -19 11M-16 11C-22 17 -31 26 -38 22M-23 31C-22 27 -21 19 -15 17M-32 31Q-20 23 -16 16M-28 8L-35 9M-34 40L-29 39',
    )
    line(c, '#135862', 0.64, 'M-21 7Q-29 12 -36 10M-19 20L-23 25M-12 22L-16 34')
  }
  c.restore()
  // Only an actual wind-up causes the strong loss of opacity on the road.
  c.globalAlpha *= 1 - Math.max((detail ? 0.32 : 0.1) * vanish, 0.43 * cast)
  // The farther arm ends in a cold votive flame.
  local(c, 11, -60, -0.13 * sw - 0.34 * cast)
  paint(
    c,
    tint(c, 1, -3, 10, 13, '#86ffda', '#39878c', '#10202b'),
    'M-6 5Q2 -9 9 2L15 10Q18 7 21 -3L25 -2Q24 6 20 15L15 19L10 17L1 11Z',
    abyss,
    1.5,
  )
  paint(c, mint, 'M4 0Q10 1 14 12L9 6ZM15 12L19 9L23 -2L21 6Z')
  paint(c, '#31a199af', 'M6 13Q18 14 19 10Q14 19 22 28L15 23Q18 36 11 42Q14 33 8 27Z')
  line(c, gold, 2, 'M19 2L25 4')
  paint(
    c,
    '#98f6df',
    'M20 -2Q18 -8 14 -9L16 -11L20 -9L23 -15L25 -14L24 -10L30 -14L32 -13L29 -10L35 -11L35 -9L30 -7L33 -7L32 -5L27 -4L24 -1Z',
    abyss,
    1,
  )
  if (detail) line(c, foam, 0.67, 'M22 -4L19 -8L16 -10M23 -8L26 -11M25 -7L31 -9')
  const flare = 0.85 + 0.15 * cos(t * 7) + 0.68 * cast
  local(c, 24, -16 + sin(t * 3.9))
  c.scale(flare, flare)
  aura(c, 0, 0, 13, '#28ffc7e0')
  paint(c, '#78ffd7', 'M-3 -1Q-6 -6 -3 -9Q-4 -5 -1 -5Q-4 -9 1 -14Q1 -10 3 -8Q7 -1 0 0Z')
  paint(c, foam, 'M-2 -1Q-4 -2 -1 -6L0 -4L2 -7Q3 -1 -2 -1Z')
  if (elite) star(c, 0, -5, 6, ivory, t * 1.9)
  c.restore()
  c.restore()
  // Body dissolves into individually drifting folds beneath the girdle.
  const cloth = tint(c, -20, -55, 9, -18, '#7ce4cc', '#226168', '#061d2db0')
  paint(
    c,
    cloth,
    'M-9 -69L0 -71L12 -65Q21 -60 15 -49L10 -44Q9 -37 15 -28L20 -18Q24 -10 28 -11Q23 -2 14 -11L17 -6Q8 -6 5 -17Q1 -10 -4 -6Q-5 -16 -12 -16L-25 -14Q-14 -18 -19 -32Q-22 -41 -13 -50Z',
    abyss,
    1.75,
  )
  paint(c, '#102636db', 'M-7 -65Q-2 -48 14 -52L10 -43Q3 -42 1 -36L12 -18L2 -22L-7 -13L-3 -31Q-14 -47 -7 -65Z')
  paint(
    c,
    '#61d8ca',
    'M7 -41Q18 -53 12 -64Q23 -55 11 -44L17 -27L11 -34ZM-15 -42Q-19 -34 -13 -27Q-7 -20 -10 -15Q-5 -21 -12 -30Z',
  )
  paint(c, '#99f8d8', 'M-10 -62Q-4 -74 6 -71L13 -61L7 -55Q1 -62 -7 -60Z')
  paint(c, '#24555d', 'M-8 -64Q3 -64 5 -61L10 -68L3 -70Z')
  local(c, -4, -41, sin(t * 3) * 0.12)
  c.scale(1, 0.92)
  paint(c, '#3fc8bbca', 'M-2 3Q-10 10 -1 20C7 29 -3 39 -17 37Q-4 32 -9 24Q-20 11 -10 2Z')
  paint(c, '#b4ffe8c7', 'M-2 3Q-8 9 -3 17Q6 32 -14 36Q-1 33 -5 23Q-12 11 -2 3Z')
  c.restore()
  local(c, 6, -29, sin(t * 3.25 + 0.8) * 0.14 + rush * 0.18)
  paint(c, '#49cfbdaf', 'M5 0C7 9 10 14 16 15Q22 15 23 10Q25 23 15 21Q8 21 5 16L7 21C0 18 2 6 0 2Z')
  paint(c, '#acffecb3', 'M3 6Q10 19 18 17Q22 17 23 13Q23 19 17 19Q7 19 3 6Z')
  if (detail) line(c, '#99f7de', 0.56, 'M4 12Q8 22 17 24M7 10L11 14')
  c.restore()
  if (detail) {
    line(
      c,
      '#83eddcd2',
      0.73,
      'M-11 -47Q-18 -39 -11 -34M-10 -44Q-15 -38 -3 -25M6 -37Q14 -13 19 -12M1 -36Q14 -14 12 -11M4 -28L5 -24M8 -60Q4 -55 -4 -58',
    )
    line(c, '#2b4149', 0.59, 'M-3 -59L-4 -56M2 -57L2 -53M6 -58L6 -55M9 -59L11 -57M12 -61L14 -60')
  }
  line(c, gold, 1.12, 'M-11 -49Q3 -42 12 -47M-12 -46Q0 -39 11 -44M-5 -63Q8 -48 13 -63')
  if (detail) line(c, '#ecf7d8', 0.75, 'M-7 -48Q4 -44 11 -47M-8 -46L3 -43M-4 -62Q5 -53 8 -57')
  paint(c, '#2fffdf', 'M4 -50L7 -45L3 -40L0 -45Z', black, 1.2)
  star(c, 3.7, -46, 2.5, ivory)
  if (elite) {
    line(c, '#facc76', 1.2, 'M-15 -53L-10 -44L-2 -38L4 -34L11 -42L16 -54M-10 -44L-12 -28M-4 -40L-4 -35')
    star(c, 4, -33, 5.8, ivory)
    star(c, -12, -28, 4.3, ivory)
  }
  local(c, 3, -78, 0.09 * cos(t * 1.5) + 0.07 - 0.12 * cast)
  pallor(c, t, elite, detail, hurt)
  c.restore()
  // Near arm, detached sleeve and translucent winding sheet.
  local(c, -10, -58, sw * 0.17 + p.walk * 0.07 + cast * 0.36)
  paint(
    c,
    tint(c, -11, 0, 1, 13, '#aaffdc', '#479692', '#1d4953'),
    'M4 0Q-3 -9 -8 0L-14 15L-12 20L-2 28L2 25Q-1 21 -7 16Q0 12 4 0Z',
    abyss,
    1.6,
  )
  paint(c, mint, 'M-10 7Q-5 -5 -1 -2L-6 2L-13 15L-8 21L-12 19L-13 16Z')
  paint(c, '#11414c', 'M-9 -1Q-7 -8 -1 -6L6 -4L4 1L-2 6L-10 2Z', gold, 0.98)
  paint(c, '#73dac3', 'M-8 -1Q-5 -6 2 -4L-4 -2Z')
  if (detail) {
    line(c, '#dabab3', 0.54, 'M-8 1L-2 4L3 -.5L0 -2L-3 1L-5 0M-6 4Q-3 9 3 3')
    star(c, -3, 0.4, 2.35, mint)
  }
  line(c, gold, 2, 'M-5 26L0 22M-9 22L-5 19')
  if (detail) line(c, ivory, 0.8, 'M-9 21L-6 19M-4 25L-1 22M-9 1L-2 4L3 0')
  paint(
    c,
    '#7ddbc6',
    'M-3 27L0 24L3 26L9 23L13 24L7 26L11 29L15 29L11 31L6 30L11 35L6 34L3 31L3 35L0 31Q-2 31 -3 27Z',
    abyss,
    1,
  )
  paint(c, foam, 'M-1 27L5 25L3 27L8 29L2 28L0 29Z')
  local(c, -11, 18, 0.24 * sin(t * 2.4) + rush * 0.26)
  paint(c, '#258a8cbc', 'M4 -3Q-8 -1 0 17Q2 26 -11 28Q6 26 5 19L8 24Q11 18 6 11Z')
  line(c, '#a4fff2b0', 0.85, 'M-10 28C12 21 -12 5 3 -3')
  c.restore()
  c.restore()
  if (detail || cast > 0.04 || elite) {
    const n = detail ? 13 : 5
    for (let i = 0; i < n; i++) {
      const u = (t * 0.28 + i * 0.37) % 1
      const x = -7 - 24 * cos(i * 5.2 + u * 4.5) - 13 * u
      const y = -9 - 75 * u
      star(c, x, y, (1.3 + (i % 3) + cast) * sin(PI * u), i % 3 ? mint : foam)
    }
  }
  c.restore()
}

const violet = '#a998cc'
const ochre = '#684324'

function brass(c: Ctx, x: number, y: number, x2: number, y2: number) {
  const g = tint(c, x, y, x2, y2, '#996332', '#ffe4a0', '#473022', 0.29)
  g.addColorStop(0.13, '#d89939')
  g.addColorStop(0.44, '#bf8740')
  g.addColorStop(0.68, '#9d5924')
  g.addColorStop(0.79, '#f2b958')
  return g
}

function step(c: Ctx, x: number, y: number, rot: number, near: boolean, detail: boolean) {
  local(c, x, y, rot)
  paint(c, near ? '#463648' : '#1f1c29', 'M-6 -22L4 -21L3 -7L10 -4Q14 -4 13 -.5L-5 0L-6 -3L-5 -7Z', black, 1.5)
  if (detail || near) paint(c, near ? '#8a6c58' : '#5a4741', 'M2 -7L8 -4L13 -3L7 -3L0 -5ZM-4 -4L0 -4L-4 -3Z')
  if (detail) line(c, '#18161a', 1, 'M-5 -2L5 -2L12 -1.5')
  c.restore()
}

function incense(c: Ctx, t: number, swing: number, cast: number, detail: boolean) {
  local(c, -19, -42, swing - 0.18)
  if (detail) line(c, black, 1.8, 'M0 0L-4 18M0 0L4 18')
  line(c, gold, 0.8, 'M0 0L-4 18M0 0L4 18')
  paint(
    c,
    brass(c, -5, 0, 5, 0),
    'M-1 13L0 10L1 13L1 14L5 17L4 18L6 19L5 21Q4 24 1 25L0 28L-1 25Q-4 24 -5 21L-6 19L-4 18L-5 17L-1 14Z',
    black,
    1,
  )
  if (detail)
    paint(c, '#512620', 'M-4 18L-2 17L-3 19ZM0 16L1 19L-1 19ZM2 17L4 18L2 19ZM-5 20Q0 22 5 20L3 22Q0 23 -4 22Z')
  line(c, '#ffc467', 0.86, 'M-4 20Q0 21 5 20')
  aura(c, 0, 19, 7 + 4 * cast, '#ff943f8c')
  if (detail) {
    line(c, ivory, 0.54, 'M-1 13L-4 16M-4 19L2 19M-4 21Q-3 23 -1 24')
    local(c, -4, 17, 0.15 * cos(t * 3.9))
    paint(c, '#ddc7ba58', 'M0 0C-9 -9 3 -8 -6 -16C6 -9 -6 -7 0 0')
    paint(c, '#e1cbb452', 'M0 0C-3 -8 -10 -3 -12 -13C-12 -1 -4 -6 0 0')
    c.restore()
  }
  c.restore()
}

/** Brass reliquary, anchored at the hand rather than the top of the staff. */
function reliquary(c: Ctx, t: number, cast: number, elite: boolean, detail: boolean, length: number) {
  c.save()
  c.scale(1, length / 47)
  paint(c, brass(c, -2, 0, 1.7, 0), 'M-2 -18L2 -18L1.3 43L0 47L-1.6 43Z', black, 1.26)
  if (detail) {
    paint(c, ochre, 'M-1.8 -15L1.9 -15L1.5 9L-1.5 8Z')
    line(c, '#f5cb6b', 0.83, 'M-2 -14L1 -12L-1.7 -10L1.9 -8M-1 9L1 10L-1 12M-1 15L-1 37')
  }
  line(c, gold, 1.6, 'M-2 10L2 10M-2 38L2 38M-2 41L2 41')
  c.restore()
  local(c, 0, -31)
  const pulse = 0.9 + 0.09 * cos(5.2 * t)
  const metal = brass(c, -9, -5, 9, 3)
  const light = elite ? '#fb8bff' : '#fff18b'
  const radiance = elite ? '#e575f3' : '#ffb924'
  if (cast > 0.03 || elite) {
    c.save()
    c.globalAlpha *= elite ? 0.62 + 0.25 * cast : 0.82 * cast
    c.scale(0.8 + 0.32 * cast, 0.8 + 0.32 * cast)
    c.rotate(t * 0.93)
    c.lineWidth = 0.63
    c.strokeStyle = light
    c.beginPath()
    c.arc(0, 0, 14.8, 0, tau)
    c.stroke()
    paint(
      c,
      light,
      'M-1.4 -14L0 -22L1.4 -14L0 -11ZM14 -1.4L22 0L14 1.4L11 0ZM1.4 14L0 22L-1.4 14L0 11ZM-14 1.4L-22 0L-14 -1.4L-11 0ZM-10.6 -9.2L-13.4 -13.4L-9.2 -10.6ZM10.6 -9.2L13.4 -13.4L9.2 -10.6ZM10.6 9.2L13.4 13.4L9.2 10.6ZM-10.6 9.2L-13.4 13.4L-9.2 10.6Z',
    )
    c.restore()
  }
  aura(c, 0, 0, 19 + cast * 9, radiance + '76')
  paint(
    c,
    metal,
    'M-2 18L-3 14L-5 13L-4 11Q-14 3 -8 -6L-8 -10L-5 -5L-5 6L0 9L5 5L6 -6L8 -10L8 -5Q15 4 4 11L5 13L3 14L2 18Z',
    black,
    1.2,
  )
  if (detail) paint(c, '#6d361d', 'M-5 5Q-1 10 5 5L2 12L-2 12Z')
  paint(c, metal, 'M-6 -5L-7 -9L-5 -9L-2 -13L-2 -15L0 -19L2 -15L2 -13L5 -9L7 -9L6 -5L0 -6Z', black, 1.2)
  if (detail) paint(c, '#51331c', 'M-5 -8L0 -12L5 -8L3 -7L0 -9L-3 -7Z')
  line(c, ivory, 1, 'M-9 -3Q-11 4 -5 8M6 8L9 4M-5 -9L-1 -13M-4 13L1 13')
  paint(c, light, 'M0 -10Q-8 -2 0 9Q8 -1 0 -10Z')
  aura(c, 0, 0, (10 + 7 * cast) * pulse, radiance + 'e5')
  paint(c, '#fffefa', 'M0 -8Q-4 -1 0 6Q4 -1 0 -8Z')
  if (detail) {
    line(c, ivory, 0.49, 'M-5 9L0 11L5 9M-6 -6L-4 8M6 -6L4 8M-2 -14L.5 -15')
    line(c, ochre, 0.64, 'M-5 4L-5 -5M5 4L5 -5M2 14L1 17')
    line(c, gold, 0.65, 'M-7 -4L-5 7L0 2L5 7L7 -4')
  }
  star(c, 0, -1, 5 * pulse + 7 * cast, '#fffef0')
  if (cast > 0.01 || detail) {
    const n = detail ? 10 : 4
    for (let i = 0; i < n; i++) {
      const u = (0.74 * t + 0.31 * i) % 1
      const x = sin(i * 4.93 + 4.1 * u) * (8 + 4 * cast) * u
      const y = -u * (16 + cast * 5)
      star(c, x, y, sin(PI * u) * (1.2 + 2.4 * cast), i % 3 ? light : ivory, 0.3 * cos(t + i))
    }
    if (cast > 0.12) {
      c.globalAlpha *= cast
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + t * 1.68
        const x = cos(a) * 15,
          y = sin(a) * 7
        local(c, x, y, a + PI / 2)
        paint(c, ivory, 'M-6 -1Q-1 -3 2 0Q-1 -1 -6 -1Z')
        star(c, 1, 0, 2.2, '#fffdec')
        c.restore()
      }
    }
  }
  c.restore()
}

function cowl(c: Ctx, t: number, elite: boolean, detail: boolean, hurt: number) {
  if (elite) {
    local(c, 1, -3, 0.04 * sin(t * 2))
    const rim = brass(c, -20, 1, 20, -7)
    paint(
      c,
      rim,
      'M-19 6L-19 -3L-28 -11L-15 -9L-19 -22L-7 -17L0 -27L7 -17L19 -22L15 -9L23 -10L17 -2L17 7Z',
      black,
      1.6,
    )
    paint(c, '#481a45', 'M-17 0L-23 -9L-14 -7L-17 -19L-6 -14L0 -24L7 -15L16 -19L13 -7L19 -8L15 0Z')
    line(c, gold, 0.91, 'M-23 -9L-9 -3M-16 -19L-9 -6M0 -24L0 -13M16 -19L8 -8')
    star(c, 0, -21, 3.7, '#ffd2f7')
    c.restore()
  }
  const hood = tint(c, -9, -12, 0, 15, '#ab90c4', '#58376b', '#1d1624', 0.36)
  const mask = brass(c, -4, -1, 12, 13)
  paint(
    c,
    hood,
    'M-27 4L-19 -9L-22 -17L-26 -21L-17 -20Q-13 -21 -7 -19Q2 -21 10 -16Q17 -12 16 -1L15 7L11 12L0 15L-16 12Z',
    black,
    1.8,
  )
  paint(
    c,
    '#382842',
    'M-25 -20Q-12 -17 -10 -14Q1 -20 11 -14Q0 -17 -7 -10L-19 -6L-17 -10ZM-19 -4Q-4 -8 3 -11L-11 5L-23 8Z',
  )
  paint(c, '#dec1ef', 'M-25 -20L-18 -20L-12 -17ZM-8 -18Q2 -21 8 -16L3 -17L-2 -16L-9 -13Z')
  paint(c, '#160e20', 'M-11 3L-4 -9L10 -14Q17 -10 15 -2L12 9L6 14L-3 13Z')
  paint(c, '#080910', 'M-7 -1Q0 -12 10 -11Q15 -7 12 4L5 15L-4 6Z')
  paint(c, mask, 'M-5 -2L3 1L8 -1L13 0L12 8L7 16L1 12L-4 7Z', black, 1.1)
  paint(c, '#542d26', 'M-3 1L2 3L4 11L1 9ZM4 3L8 1L7 13ZM9 2L11 1L10 6L8 10Z')
  line(c, ivory, 0.72, 'M-4 0L3 2L8 0L12 1M-3 3L2 6L5 3L8 5L11 3M5 10L7 14L9 9')
  if (detail) {
    line(c, '#dfbf76', 0.6, 'M-3 2L1 8L4 5L6 9L8 7L10 8M-1 5L1 9L4 7L6 11L8 9M0 7L2 10')
    line(c, '#a66c36', 0.75, 'M-9 0L-6 -7L9 -13M-13 1L-14 -4M-8 -10L0 -14M-23 -17L-15 -14L-17 -8')
    line(
      c,
      '#bda2ca',
      0.61,
      'M-24 -20Q-18 -19 -15 -15L-11 -16M-19 -10L-16 -11L-12 -12M-19 0L-11 -5M-5 -17L0 -19M4 -18L8 -17',
    )
  }
  paint(
    c,
    brass(c, -6, -8, 12, 1),
    'M-11 7L-9 -1Q-6 -14 10 -15Q16 -12 16 -5L13 -8L10 -9L8 -4L5 -9Q-4 -10 -5 4L-6 9Z',
    black,
    1,
  )
  line(c, ivory, 0.77, 'M-10 4Q-7 -12 9 -14L14 -10M5 -10L8 -5')
  paint(c, elite ? '#ff7dff' : '#a83845', 'M8 -13L10 -10L8 -7L6 -10Z', black, 0.59)
  star(c, 8, -11, 1.16, ivory)
  const eyes = hurt > 0.25 ? '#fffaff' : elite ? '#ffabfd' : '#ffba3c'
  paint(c, eyes, 'M-.5 -4L4 -3L2 -1ZM10 -3L13 -5L11 -1Z')
  aura(c, 2, -3, 5.2, eyes + 'b5')
  paint(c, '#fffde2', 'M1 -3L3 -3L2 -2ZM11 -3L12 -4L11 -2Z')
  // Hanging coins move independently of the face.
  local(c, -5, -0.8, 0.14 * sin(3 * t))
  line(c, '#ebbb71', 0.92, 'M0 -1L-1 6L0 10M-3 -2L-3 6')
  paint(c, gold, 'M0 8L2 11L0 15L-2 11ZM-3 4L-2 7L-3 11L-4.5 7Z', ochre, 0.6)
  if (detail) line(c, ivory, 0.65, 'M-1 11L0 9M-4 7L-3 5.5')
  c.restore()
}

/** The sleeve stretches from the shoulder to the staff, the fingers wrap over it. */
function sleeve(c: Ctx, x: number, y: number, detail: boolean) {
  local(c, -11, -42, atan2(y + 42, x + 11))
  c.scale(hypot(x + 11, y + 42) / 42, 1)
  const metal = brass(c, 26, -8, 31, 6)
  paint(
    c,
    tint(c, 7, -9, 11, 12, '#a488bb', '#513963', '#231628'),
    'M-7 0Q-4 -8 2 -9L12 -6L26 -8L28 5L18 9L14 17L13 10L6 16L9 10L0 15L-6 8Z',
    black,
    1.54,
  )
  paint(c, '#261932', 'M-5 4Q3 6 12 0L9 5Q18 -2 25 -2L24 4L14 10L14 7L7 12L12 6L-.5 11Z')
  paint(c, violet, 'M-4 -4L2 -8L9 -6L1 -6ZM4 -2Q13 -6 20 -4L13 -4ZM-2 2L5 0L1 2Z')
  paint(c, metal, 'M20 -8L24 -10L28 -9L29 6L24 8L20 8L22 4Z', black, 1)
  paint(c, '#562839', 'M23 -8L26 -8L27 5L24 6L25 2L24 -2Z')
  line(c, ivory, 0.83, 'M20 -7L24 -9L28 -8M22 -3L23 3M25 -3L26 -1L25 1')
  if (detail) {
    line(c, '#856199', 0.91, 'M0 1L7 -2M11 3L18 -2M0 9L7 6M16 5L20 3')
    line(c, '#9d6d3e', 0.8, 'M17 -6L19 -1L18 6L13 12M10 7L5 10M-4 9L-2 11')
    line(c, '#ebc374', 0.69, 'M18 -6L20 -3L18 4L15 8M-3 9L-2 10')
  }
  // Wrist and rear fingers.
  paint(c, metal, 'M28 -4L35 -3L40 -6L44 -5L45 -1L42 2L36 3L28 3Z', black, 1)
  if (detail) line(c, '#58311c', 0.86, 'M29 0L36 1L40 -2M29 -2L34 -1')
  line(c, '#ffda8e', 0.87, 'M28 -3L34 -2L39 -4M30 2L35 2')
  c.restore()
}

function grasp(c: Ctx) {
  paint(c, brass(c, -5, -4, 3, 3), 'M-7 -2L-3 -6L2 -7L4 -5L2 -3L4 -2L3 0L4 1L2 4L-2 4L-7 2Z', black, 0.96)
  line(c, '#592f18', 0.83, 'M3 -4L0 -4L-4 -2M4 -2L0 -2L-4 0M3 .5L0 .5L-3 2M0 1L0 3')
  line(c, ivory, 0.82, 'M-5 -3L-2 -5L1 -6M0 -3L2 -3M0 -1L2 -1M-1 1L1 1')
}

// The Wundbeter unravels his own hem with every prayer. One filament winds
// around his staff, with a bright point travelling along the actual curve.
function filament(c: Ctx, t: number, x: number, y: number, tilt: number, detail: boolean, light: string) {
  const endX = x + sin(tilt) * 31,
    endY = y - cos(tilt) * 31
  const sx = 12,
    sy = -11,
    dx = 40 + sin(t * 3.86) * 8,
    dy = -25
  const kx = 5 + cos(t * 3.6) * 9,
    ky = -59
  c.beginPath()
  c.moveTo(sx, sy)
  c.bezierCurveTo(dx, dy, kx, ky, endX, endY)
  c.strokeStyle = light + '6f'
  c.lineWidth = 2.45
  c.stroke()
  c.strokeStyle = '#fff6cb'
  c.lineWidth = 0.68
  c.stroke()
  const point = (a: number, b: number, e: number, f: number, u: number, v: number) =>
    a * v * v * v + 3 * b * u * v * v + 3 * e * u * u * v + f * u * u * u
  const count = detail ? 5 : 2
  for (let i = 0; i < count; i++) {
    const u = (t * 0.82 + i / count) % 1,
      v = 1 - u
    star(
      c,
      point(sx, dx, kx, endX, u, v),
      point(sy, dy, ky, endY, u, v),
      sin(u * PI) * (i ? 2 : 4),
      ivory,
      0.25,
    )
  }
}

export const acolyte: Painter = (c, p) => {
  const { cast, detail, walk, stride, hurt } = p
  const elite = p.phase > 1
  const t = p.t + 4.93 * p.seed
  const breath = sin(t * 2.04)
  const gait = sin(stride) * walk
  const swing = cos(stride) * walk
  const stepUp = Math.max(0, swing) * 4
  const bob = 0.6 * breath - 1.7 * Math.abs(gait) - cast * 1.2
  local(c, 0, 0)
  c.lineCap = c.lineJoin = 'round'
  step(c, 3 - 10 * gait, -2 + Math.min(0, swing) * 5, -0.22 * Math.min(0, swing), false, detail)
  step(c, -4 + 10 * gait, -0.65 - stepUp, 0.19 * Math.max(0, swing), true, detail)
  local(c, -0.79 * swing - hurt * 1.7, bob)
  // Inner vestment and dragging rear folds.
  local(c, -13, -52, 0.12 * gait + 0.04 * breath + 0.26 * walk)
  paint(
    c,
    tint(c, -14, 14, 12, 40, '#806996', '#452950', '#281d36'),
    'M5 -4Q-13 -4 -10 20L-14 28L-12 25Q-13 38 -20 40L-13 39L-20 45L-11 43L-14 47L-5 44L-2 46L7 36L12 2Z',
    black,
    1.35,
  )
  paint(c, '#291b33', 'M-11 42L-5 11Q-3 28 1 27L-2 42L-2 32ZM-8 22L-6 8L-11 14Z')
  paint(c, '#a790b9', 'M-11 32L-8 18L-8 25ZM-10 19Q-8 -3 -5 5L-9 9Z')
  line(c, gold, 0.91, 'M-18 44Q-8 38 -9 29M-6 42L-7 43M-11 45L-9 42')
  c.restore()
  paint(
    c,
    tint(c, -20, -30, 21, -22, '#756085', '#3a2549', '#1d1927'),
    'M-18 -57L8 -53L14 -35L23 -9L18 -11L14 -7L11 -12L6 -5L5 -9L-2 -7L-7 -4L-10 -8L-19 -6L-18 -10L-25 -8L-21 -23Z',
    black,
    1.75,
  )
  local(c, -7, -41, -0.17 * gait)
  paint(c, '#503061', 'M-6 0Q-5 24 -13 31L-8 32L-3 36L3 28L5 1Z')
  paint(c, '#90709d', 'M-4 7L-9 28L-6 26L-4 32L-2 10Z')
  paint(c, '#25172e', 'M0 1Q3 15 -3 32L2 25L4 15Z')
  line(c, '#e4b761', 0.8, 'M-9 30L-4 33L-3 29L-1 28')
  c.restore()
  paint(c, '#1e142a', 'M-3 -12L-3 -34L0 -24L5 -35L10 -12L5 -9L2 -18L2 -10ZM15 -12L12 -26L20 -12Z')
  paint(c, '#9574ab', 'M-4 -33L-2 -29L-3 -21ZM4 -32L7 -24L6 -19ZM8 -37L16 -15L11 -22Z')
  // A torn silk stole and a tarnished pendant.
  local(c, 7, -53, 0.07 * breath - 0.15 - 0.09 * gait)
  paint(c, brass(c, -4, 0, 4, 0), 'M-6 0L3 -2L5 25L8 37L4 35L1 44L-3 40L-6 42L-4 25Z', black, 1.1)
  paint(c, '#521e33', 'M-4 0L2 0L2 23L5 35L2 39L-2 36L-1 29Z')
  line(c, gold, 1, 'M0 24L3 30L1 35L-2 30ZM0 33L2 37L0 39')
  if (detail) {
    line(c, ivory, 0.63, 'M4 23L5 30M-3 21L-4 33M0 26L2 30L1 32M-1 35L0 36')
    line(c, ochre, 0.74, 'M-2 39L-3 45M0 40L1 46M4 37L5 41')
  }
  c.restore()
  paint(
    c,
    tint(c, -12, -70, 7, -34, '#815c91', '#422945', '#1c1926'),
    'M-23 -45Q-25 -61 -18 -68L-11 -72L9 -65Q19 -58 13 -46L15 -33L-2 -32L-17 -40Z',
    black,
    1.8,
  )
  line(c, '#221420', 4.6, 'M-21 -44Q-1 -35 14 -40')
  line(c, gold, 2.1, 'M-21 -44Q-1 -35 14 -40')
  incense(c, t, -0.24 * gait + 0.085 * sin(2 * t), cast, detail)
  const headMove = 0.6 * sin(t * 2.06) + 0.66 * swing
  local(c, 3 + headMove - hurt, -78 + 0.4 * breath - cast, 0.065 * swing - 0.095 * cast)
  cowl(c, t, elite, detail, hurt)
  c.restore()
  // The gold-bordered mantle arches over the robe at the shoulder.
  paint(
    c,
    tint(c, -16, -69, -11, -40, '#be9fc6', '#613778', '#26182f'),
    'M-26 -49Q-27 -68 -14 -72L-8 -71Q6 -61 14 -63L17 -58L13 -49L5 -52L-1 -45L-8 -50L-20 -41L-20 -46L-25 -40Z',
    black,
    1.6,
  )
  paint(
    c,
    '#301c3e',
    'M-20 -48Q-16 -68 -9 -65L1 -59Q-6 -61 -14 -59ZM-4 -49L-8 -59L5 -53L10 -59L14 -60L7 -53L5 -50L0 -54Z',
  )
  paint(
    c,
    violet,
    'M-25 -56Q-22 -70 -13 -71L-10 -69L-17 -67L-22 -62ZM-17 -59L-13 -65L-6 -64L-11 -64ZM-7 -62L5 -57L1 -57Z',
  )
  line(c, gold, 1.55, 'M-24 -45Q-23 -67 -14 -69L-3 -62Q9 -55 14 -61M-19 -44L-8 -53L-2 -48L5 -55L13 -51')
  if (detail) {
    line(c, ivory, 0.7, 'M-23 -55L-21 -60Q-17 -70 -12 -68M-18 -47L-9 -54M-9 -65Q3 -57 8 -58')
    line(
      c,
      '#b98a53',
      0.82,
      'M-19 -53Q-16 -61 -12 -61L-3 -55L-7 -55L-12 -58L-17 -54M-21 -46L-22 -39M-26 -45L-24 -39',
    )
    line(c, '#d1ac63', 0.67, 'M-7 -63Q-3 -51 7 -56M-6 -62Q-4 -56 4 -59')
  }
  paint(c, gold, 'M-14 -67L-9 -62L-14 -56L-19 -62Z', black, 1)
  paint(c, '#962542', 'M-14 -65L-11 -62L-14 -59L-17 -62Z')
  star(c, -15, -63, 2.35, ivory)
  // Plant for a half stride, lift to move the staff forward for the other half.
  const staffX = 29 - 5.4 * gait + 0.8 * breath
  const staffY = -45 - bob + Math.min(0, swing) * 4.6 - 10 * cast
  const staffTilt = 0.025 * breath + 0.079 * gait + 0.13 * cast
  sleeve(c, staffX, staffY, detail)
  local(c, staffX, staffY, staffTilt)
  reliquary(c, t, cast, elite, detail, 43 + 0.7 * bob)
  grasp(c)
  c.restore()
  if (cast > 0.02) {
    c.globalAlpha *= cast
    const light = elite ? '#ec80ff' : '#ffd34d'
    aura(c, 12, -58, 25, light + '51')
    filament(c, t, staffX, staffY, staffTilt, detail, light)
    for (let i = 0; i < (detail ? 15 : 7); i++) {
      const u = (t * 0.47 + 0.117 * i) % 1
      const x = 26 * sin(6.6 * u + i * 3.47) - 6 + 25 * u
      star(c, x, -12 - 68 * u, 3 * sin(PI * u), i % 2 ? ivory : light)
    }
  }
  c.restore()
  c.restore()
}

const blood = '#f4314f'
const scarlet = '#ff6171'
const garnet = '#690f2b'
const flint = '#a5b0c5'
const legs = [
  { tips: [-47, -26, 6, 40], knees: [-42, -30, 4, 39], shins: [46, 41, 37, 43] },
  { tips: [-37, -11, 19, 50], knees: [-33, -16, 28, 43], shins: [44, 39, 45, 43] },
]

/** One jointed thorn leg. The foot lands on the road and stays down on its
 * return stroke. Front and back pairs advance in opposite tetrapods. */
function thornLeg(
  c: Ctx,
  far: boolean,
  i: number,
  x: number,
  y: number,
  stride: number,
  walk: number,
  elite: boolean,
  detail: boolean,
) {
  const phase = stride + ((i + +far) % 2) * PI + i * 0.24
  const motion = sin(phase) * walk
  const lift = Math.max(0, cos(phase)) * walk
  const { tips, knees, shins } = legs[+far]
  const tipX = tips[i] + 8.6 * motion
  const tipY = (far ? -12 : -1) - 8.5 * lift - (i === 0 || i === 3 ? 2 : 0)
  const baseX = x + i * 7 - 14
  const baseY = y + (far ? -2 : 5) + cos(i * 2.4) * 1.8
  const sign = i > 1 ? 1 : -1
  const kneeX = knees[i] + 4.5 * motion + x * 0.4 + sign * 0.9 * lift
  // The foreshortened shin extends as the leg reaches out sideways.
  const length = shins[i]
  const stretch = (tipX - kneeX) / length
  const kneeY = tipY - length * Math.sqrt(1 - stretch * stretch) + (y + 40) * 0.22
  const vein = far ? '#a92b47' : elite ? '#ffa559' : scarlet
  const ridge = far ? '#615573' : flint
  const femur = far ? '#34293c' : '#413647'
  const shin = far ? '#22192e' : '#292334'
  local(c, baseX, baseY, atan2(kneeY - baseY, kneeX - baseX))
  c.scale(hypot(kneeX - baseX, kneeY - baseY) / 30, sign)
  // On the road the entire spider is about 48 px high. A single cut-out for
  // each leg keeps the alternating gait clear in dense broods.
  if (!detail) {
    paint(c, black, 'M-2 -5L10 -6L14 -10L16 -6L30 -8L32 4Q13 10 -2 5Z')
    if (!far) {
      paint(c, femur, 'M1 -3L10 -4L13 -7L14 -4L28 -6L28 1L12 3L1 3Z')
      line(c, vein, 1.65, 'M7 3L18 2L22 0')
      line(c, ridge, 1.4, 'M5 -4L8 -4M16 -4L24 -5')
    }
    c.restore()
    local(c, kneeX, kneeY, atan2(kneeX - tipX, tipY - kneeY))
    c.scale(sign, hypot(tipX - kneeX, tipY - kneeY) / 44)
    paint(c, black, 'M-6 7L-5 -2L0 -6L2 -5L6 -13L6 2L12 12L7 12L7 18L11 26L6 25Q4 38 0 45Q-1 22 -6 7Z')
    if (!far) {
      paint(c, femur, 'M-4 5L-3 -1L0 -3L4 2L3 25L1 32L0 21Z')
      paint(c, gold, 'M-3 4L0 8L5 4L0 11Z')
    }
    line(c, ridge, far ? 1 : 1.58, 'M-4 4L-3 0L0 -3M-4 8Q0 19 1 32')
    line(c, vein, 1.37, 'M0 3L4 -5M3 11L4 17L2 31')
    c.restore()
    return
  }
  paint(c, femur, 'M-2 -3Q2 -6 10 -5L14 -9L15 -5Q25 -5 28 -7L31 -4L31 2Q25 6 16 6Q10 7 -2 4Z', black, 2.3)
  paint(c, '#18131e', 'M0 1Q14 2 28 -3L30 1L18 5L4 5Z')
  line(c, ridge, 1.63, 'M2 -4L8 -4M16 -4L25 -5')
  line(c, vein, 1.32, 'M8 3Q15 4 22 1')
  if (!far) {
    line(c, gold, 1.23, 'M5 -4L5 4M8 -4L9 4')
    line(c, ivory, 0.64, 'M5 -4L5 -2M8 -3L8 -1M18 -4L21 -4')
  }
  c.restore()
  local(c, kneeX, kneeY, atan2(kneeX - tipX, tipY - kneeY))
  c.scale(sign, hypot(tipX - kneeX, tipY - kneeY) / 44)
  paint(c, shin, 'M-5 5L-4 -1L0 -5L4 -1L6 7L11 12L6 11L5 19L10 26L5 24Q4 35 0 44Q0 22 -5 9Z', black, 2.1)
  paint(c, femur, 'M-4 5L-2 0L1 -2L3 5L1 8L3 19L1 26Z')
  line(c, ridge, 1.41, 'M-4 4L-3 0L0 -3M-4 8Q0 19 1 32')
  paint(c, far ? '#a36e56' : gold, 'M-3 4L0 8L5 4L0 11Z')
  paint(c, far ? '#631b37' : garnet, 'M-2 3Q4 -2 6 -13L5 2L8 4L1 7Z', black, 0.94)
  line(c, vein, 1.03, 'M0 3L4 -5M3 11L4 17L2 31')
  if (!far) {
    line(c, '#e1d1c9', 0.76, 'M-4 4L-2 0M-3 10L0 14L4 11M-1 16L1 18L4 16')
    line(c, '#652031', 0.8, 'M4 23L6 24M4 9L7 10M1 34L0 40')
  }
  c.restore()
}

/** Glossy layered petals surrounding the hot centre of the egg sac. */
function rose(c: Ctx, t: number, heat: number, detail: boolean) {
  const swell = 0.93 + 0.04 * sin(t * 3.75) + heat * 0.12
  c.save()
  c.scale(swell, swell)
  const petal = tint(c, -10, -21, 6, 18, '#ff8177', '#d21738', '#4d1029')
  paint(
    c,
    petal,
    'M-20 1Q-27 -6 -20 -10Q-21 -18 -11 -19Q-7 -26 2 -23Q11 -25 15 -18Q24 -17 23 -6Q29 2 20 9Q22 18 11 19Q2 26 -6 21Q-19 22 -20 11Q-27 4 -20 1Z',
    '#2a0a18',
    2,
  )
  paint(
    c,
    '#8a0f2d',
    'M-21 -4Q-16 -20 -3 -20L-12 -17L-8 -14L-17 -8L-11 -7L-17 4L-19 0ZM3 -20Q10 -17 14 -11L13 -15L21 -10Q17 -7 17 2L11 -7L3 -9ZM-16 7L-9 10L-12 15Q-2 12 3 19L11 9Q15 3 20 2Q12 21 -3 19Q-17 19 -16 7Z',
  )
  paint(
    c,
    '#ffada0',
    'M-23 -7Q-21 -10 -17 -10Q-20 -17 -12 -18L-8 -17Q-17 -15 -15 -9L-19 -9ZM-10 -18Q-2 -27 4 -20L-1 -21L-5 -19ZM8 -21Q11 -21 14 -16L11 -17Z',
  )
  paint(
    c,
    '#df143b',
    'M-19 1Q-18 -9 -7 -12Q-1 -21 8 -14Q18 -11 16 -3Q22 6 10 10Q5 19 -8 13Q-18 15 -19 1Z',
    '#641027',
    1.1,
  )
  paint(
    c,
    '#ff6267',
    'M-17 2Q-14 -12 -4 -10L0 -9Q-14 -5 -12 7ZM-9 -11Q3 -18 7 -12Q18 -11 13 3Q12 -11 4 -9L3 -12Z',
  )
  paint(c, '#fb3a48', 'M-17 4Q-10 11 0 10Q12 9 14 2Q12 14 0 15Q-11 13 -17 4Z')
  paint(c, '#ff9e7a', 'M-14 -3Q-12 -9 -5 -10L-6 -8ZM-12 9Q-3 12 6 8Q0 16 -12 9ZM1 -13Q8 -14 11 -9L7 -11Z')
  paint(c, '#8a0b24', 'M-9 3Q-11 -6 -1 -8Q9 -9 11 0L8 7Q-2 11 -9 3Z', '#611226', 0.8)
  paint(c, '#ff594f', 'M-8 0Q-5 -8 3 -6Q10 -6 9 3Q3 -8 -2 -1Q-5 4 4 5Q-4 11 -8 0Z')
  if (detail) {
    line(
      c,
      '#ffb883',
      0.97,
      'M-20 -7L-22 -4M-16 -13Q-16 -17 -13 -17M-9 -19L-5 -21M6 -21L11 -18M17 -14Q23 -11 20 -7M-10 13Q-5 15 1 14M-5 -12Q1 -16 6 -13',
    )
    line(c, '#f14d61', 0.92, 'M-20 9Q-20 18 -5 20M11 16Q17 12 19 6M16 -10L18 -8M-10 -4Q-13 0 -11 3')
    line(c, '#ffbc87', 0.64, 'M-7 -1Q-4 -6 1 -6M3 -6Q7 -6 8 -3M-7 1L-5 4')
  }
  aura(c, 0, 0, 12 + heat * 10, '#ff6039c8')
  paint(c, '#ffe291', 'M-3 1Q-3 -3 1 -3Q6 -4 5 1L3 -1L2 3Z')
  star(c, 0, -1, 3.4 + heat * 3, '#fff3ba', 0.4)
  c.restore()
}

function bud(c: Ctx, t: number, heat: number, detail: boolean) {
  if (detail) {
    rose(c, t, heat, false)
    return
  }
  paint(c, blood, 'M-20 1Q-27 -18 -11 -19Q2 -28 15 -18Q26 -12 23 0Q20 21 5 20Q-19 25 -20 1Z', '#2a0a18', 3)
  paint(c, garnet, 'M-12 -4Q-4 -14 6 -10Q16 -6 10 5Q2 14 -6 9Q-14 3 -12 -4Z')
  star(c, 0, 0, 10, ivory)
}

function carapace(c: Ctx, t: number, heat: number, elite: boolean, detail: boolean) {
  const shell = tint(c, -11, -23, 8, 24, '#8b90ac', '#3b263c', '#141521')
  paint(c, shell, 'M-26 -1Q-26 -22 -7 -25Q18 -29 25 -14Q35 6 18 20Q-11 33 -23 15Z', black, 2.4)
  paint(c, '#230f23', 'M-25 2Q-17 14 -1 18L21 5L18 19L6 24L-16 20Z')
  paint(
    c,
    '#4d2236',
    'M-26 8Q-28 -6 -34 -13L-23 -9Q-24 -20 -31 -29Q-19 -26 -12 -15L-7 -23Q-10 -32 -12 -35Q-5 -35 2 -25L8 -24Q15 -34 21 -35Q17 -27 19 -17L26 -20L23 -14Q23 -10 32 -9L27 0L16 11L-11 21Z',
    black,
    1.8,
  )
  paint(
    c,
    '#e63350',
    'M-29 -26Q-22 -20 -22 -14L-19 -16ZM-10 -33L-7 -26L-4 -25ZM17 -31Q14 -27 14 -22L16 -26ZM-31 -11L-27 -8L-25 -5Z',
  )
  if (elite) {
    line(c, gold, 1.12, 'M-19 -15L-24 -20M-7 -27L-3 -23M12 -22L17 -28M-27 -5L-21 0')
    paint(c, garnet, 'M-4 -15Q-2 -28 6 -43L7 -29L13 -32L8 -17Z', black, 1.3)
    line(c, '#ff9067', 1.64, 'M1 -22L5 -34L6 -28')
  }
  aura(c, 0, -4, 33 + heat * 8, '#fa134bba')
  local(c, -1, -3, 0.11 * sin(t * 2))
  rose(c, t, heat, detail)
  c.restore()
  // Thorny sepals hug the sac. Their edges carry the glow onto the shell.
  paint(
    c,
    shell,
    'M-30 -8Q-20 2 -10 3L-13 8Q-7 11 1 11L-3 7L3 10Q12 6 17 1L16 5L28 -9L25 1L31 -3L22 11L10 20L-3 22L-18 18L-23 13L-32 10L-26 8Z',
    black,
    1.63,
  )
  paint(c, '#21172b', 'M-25 -1Q-17 8 -8 12L4 19L-6 18L-20 12ZM9 15L23 5L16 15L12 19L3 21Z')
  line(c, '#ff5772', 1.7, 'M-24 0Q-19 5 -14 5M-11 10L1 13L6 11M17 7L25 -4')
  line(c, flint, 1.12, 'M-30 -7L-24 -3M-29 10L-18 13L-13 16M-3 8L2 11')
  if (detail) {
    line(c, '#f9a99f', 0.78, 'M-13 7L-7 9M-21 1L-15 3M5 10L15 3M23 7L18 12M-2 14L5 15')
    // The tiny eggs beneath the flower resemble a strand of bridal pearls.
    for (let i = 0; i < 7; i++) {
      const x = 4 * i - 16,
        y = 16.4 - x * x * 0.015 + sin(i) * 0.55
      oval(c, '#2e1728', x, y, 2.12)
      oval(c, '#c6a9a9', x, y - 0.74, 1.65)
      oval(c, '#fff1db', x - 0.5, y - 1.19, 0.9)
    }
  }
  if (elite) {
    local(c, -21, 2, t * 0.16)
    c.scale(0.41, 0.41)
    bud(c, t * 0.79, heat, detail)
    c.restore()
    local(c, 21, -6, 0.7 - t * 0.24)
    c.scale(0.45, 0.45)
    bud(c, t + 1.37, heat, detail)
    c.restore()
  }
}

/** Cracked porcelain skull with secondary ruby ocelli and folding chelicerae. */
function deathMask(c: Ctx, t: number, heat: number, elite: boolean, detail: boolean, hurt: number) {
  const bone = tint(c, -9, -15, 7, 17, '#ffffed', '#e4d7b4', '#7b5444')
  const rim = elite ? '#ffc25e' : '#da3f56'
  const bite = 0.15 * sin(7 * t) + heat * 0.24
  local(c, 12, 9, -bite)
  paint(c, '#eed2ac', 'M-5 -3Q5 -5 8 3Q13 11 3 18Q6 10 -2 7Z', black, 1.7)
  paint(c, '#894642', 'M0 1L6 6L5 14Q6 6 -2 5Z')
  c.restore()
  paint(
    c,
    '#261929',
    'M-19 4Q-20 -17 -4 -19Q15 -24 20 -6L21 5L12 12L13 19L7 17L1 21L-2 17L-7 18L-11 14L-18 11Z',
    black,
    2.1,
  )
  paint(
    c,
    hurt > 0.58 ? '#fff8ec' : bone,
    'M-17 -4Q-16 -15 -8 -16L-6 -14L-4 -18L7 -17L14 -14L18 -9L17 -6L20 -6L18 4L14 6L15 9L11 11L10 14L7 13L5 16L1 13L-3 14L-4 10L-13 9L-15 5L-12 0Z',
    black,
    1.7,
  )
  paint(
    c,
    '#a98b78',
    'M-16 -5L-10 -11L-11 -5L-6 2L-6 7L2 6L2 9L-9 7L-13 8L-13 5L-10 1ZM13 -13L17 -9L17 -6L13 -4L15 -10ZM4 8L8 3L7 10L2 10Z',
  )
  paint(
    c,
    '#fff6db',
    'M-13 -6L-8 -13L-5 -12L-3 -15L5 -15L1 -11L-7 -10L-5 -7ZM5 -9L9 -13L13 -10L10 -9L9 -5ZM-6 8L-1 6L0 8Z',
  )
  paint(c, '#210f1a', 'M-10 -4L-5 -5L3 -1L4 4Q-5 9 -9 2ZM10 -2L16 -6L18 -5L16 2L12 5L9 3ZM6 3L9 8L5 8Z')
  paint(c, black, 'M-6 -3L2 0L2 4L-5 4L-8 0ZM10 -1L16 -5L14 1L12 3L10 2Z')
  const eye = elite ? '#ffae43' : blood
  aura(c, -3, 1, 7.5, eye + 'dd')
  aura(c, 13, 0, 6, eye + 'd0')
  paint(c, eye, 'M-8 -2L2 1L-1 4L-5 3ZM11 0L16 -4L14 1L12 2Z')
  paint(c, ivory, 'M-5 0L0 1L-2 2ZM12 0L14 -2L13 1Z')
  paint(
    c,
    '#30232b',
    'M-10 -11L-8 -10L-8 -8L-11 -7L-12 -9ZM-4 -11L0 -10L1 -7L-2 -6L-5 -8ZM12 -10L15 -10L14 -7L12 -7Z',
  )
  oval(c, eye, -10, -9, 0.92)
  oval(c, eye, -2, -8.5, 1.3)
  oval(c, eye, 13.3, -8.6, 0.91)
  line(
    c,
    '#48302c',
    1,
    'M-1 11L0 14M3 12L4 14M7 11L7 14M11 10L10 12M-6 -16L-6 -11L-3 -12L0 -9M6 -17L3 -13L6 -12L4 -8',
  )
  if (detail) {
    line(c, '#ebe6d3', 0.81, 'M-7 -6L4 -1L5 3M9 -2L15 -6M-11 8L-4 8L-3 10L2 10M7 9L11 8')
    line(c, '#8c6558', 0.63, 'M-15 1L-12 1L-9 6M-13 -3L-13 -6M2 -7L5 -5L4 -3M14 4L10 7')
  }
  local(c, -7, 9, bite)
  paint(c, bone, 'M-5 -1L1 -3L6 4Q10 10 7 19Q4 12 -5 9L-8 4Z', black, 1.79)
  paint(c, '#a36b54', 'M-6 0L-3 3L1 3L3 7L5 14L-2 8L-5 8Z')
  line(c, '#fff7df', 1, 'M-2 0L1 -1L5 5L6 9')
  c.restore()
  paint(c, '#423041', 'M-11 3L-17 12L-10 16L-21 15L-23 8L-18 1Z', black, 1.4)
  line(c, rim, 1.34, 'M-20 10L-16 13L-13 14')
  if (elite) {
    paint(
      c,
      '#723341',
      'M-18 -10L-19 -21L-9 -15L-7 -24L1 -17L7 -26L11 -18L18 -21L15 -12L9 -15L5 -12L0 -15L-6 -13Z',
      gold,
      1,
    )
    star(c, 5, -17, 4.1, ivory)
  }
}

export const brood: Painter = (c, p) => {
  const { stride, walk, detail, cast, hurt } = p
  const t = p.t + 3.7 * p.seed
  const elite = p.phase > 1
  const heat = Math.max(cast, 0.35 * hurt)
  const sway = sin(stride) * walk
  const bounce = cos(stride * 2) * walk
  const x = 0.9 * sway - hurt * 1.7
  const y = -40 - 1.9 * bounce + 0.8 * cos(t * 4.2) + 2.8 * cast
  local(c, 0, 0)
  c.scale(0.945, 1)
  c.lineCap = c.lineJoin = 'round'
  for (let i = 0; i < 4; i++) thornLeg(c, true, i, x, y, stride, walk, elite, detail)
  local(c, x, y)
  paint(
    c,
    tint(c, -10, -8, 9, 14, '#71526a', '#2b1d37', '#110f19'),
    'M-28 1Q-22 -16 1 -22Q22 -18 23 0L11 11Q-15 23 -28 1Z',
    black,
    1.8,
  )
  line(c, garnet, 2, 'M-14 3Q-2 11 12 5M-10 8L-6 10')
  local(
    c,
    -11 - 1.5 * sin(stride + 0.64) * walk,
    -21 + 0.9 * sin(t * 3.48) - cast * 3.4,
    0.041 * sway - cast * 0.11,
  )
  carapace(c, t, heat, elite, detail)
  c.restore()
  c.restore()
  for (let i = 0; i < 4; i++) thornLeg(c, false, i, x, y, stride, walk, elite, detail)
  local(
    c,
    x + 17 + 1.2 * cos(stride) * walk + 3 * cast,
    y + 1.6 + 1.4 * sway,
    -0.096 + 0.055 * sway - 0.17 * heat,
  )
  deathMask(c, t, heat, elite, detail, hurt)
  c.restore()
  if (detail || elite || cast > 0.1) {
    const n = detail ? 7 : 3
    for (let i = 0; i < n; i++) {
      const u = (0.33 * t + 0.417 * i) % 1
      const size = sin(PI * u) * (1 + heat * 0.8)
      local(c, x - 16 - u * 22 + 15 * cos(4 * u + i * 4.82), y - 40 + u * 64, i + t * 1.6)
      c.scale(size, size)
      paint(c, i % 2 ? scarlet : blood, 'M-1 2Q-4 -4 0 -2Q2 -3 2 0Z', '#ffd5ab', 0.43)
      c.restore()
    }
  }
  c.restore()
}
