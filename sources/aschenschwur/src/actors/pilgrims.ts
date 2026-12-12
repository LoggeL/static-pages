import type { Painter, Pose } from './contract'

type Ctx = CanvasRenderingContext2D
type Ink = string | CanvasGradient
const { sin, cos, atan2, hypot, max, PI } = Math
const dark = '#090c12'
const gold = ['#59402c', '#f5d992', '#bd8741', '#714422', '#301c17']
const bone = ['#f3d9a1', '#bda780', '#806448', '#3f2f28']
const steel = ['#465568', '#c4dced', '#668196', '#293a52', '#0b1524']
const red = ['#280e16', '#9d2c2d', '#711521', '#3b101d', '#1b0c15']
const paths = new Map<string, Path2D>()

// Static path data only. Keep the module safe to import in headless simulation tests.
function path(d: string) {
  let q = paths.get(d)
  if (!q) paths.set(d, (q = new Path2D(d)))
  return q
}
function fill(c: Ctx, d: string, ink: Ink, outline?: Ink, width = 1.5) {
  const shape = path(d)
  c.fillStyle = ink
  c.fill(shape)
  if (outline) {
    c.lineWidth = width
    c.strokeStyle = outline
    c.stroke(shape)
  }
}
function line(c: Ctx, d: string, ink: Ink, width = 1) {
  c.lineWidth = width
  c.strokeStyle = ink
  c.stroke(path(d))
}
function oval(c: Ctx, x: number, y: number, rx: number, ry: number, ink: Ink) {
  c.fillStyle = ink
  c.beginPath()
  c.ellipse(x, y, rx, ry, 0, 0, PI * 2)
  c.fill()
}
function grad(c: Ctx, x: number, y: number, u: number, v: number, colors: readonly string[]) {
  const g = c.createLinearGradient(x, y, u, v)
  for (let i = 0; i < colors.length; ++i) g.addColorStop(i / (colors.length - 1), colors[i])
  return g
}
function glow(c: Ctx, x: number, y: number, r: number, rgb: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, rgb + 'df')
  g.addColorStop(0.38, rgb + '60')
  g.addColorStop(1, rgb + '00')
  oval(c, x, y, r, r, g)
}
function local(c: Ctx, x: number, y: number, a = 0) {
  c.save()
  c.translate(x, y)
  c.rotate(a)
}
// Paint a segment along local +Y between anatomical landmarks.
function joint(c: Ctx, x: number, y: number, u: number, v: number, designLength: number) {
  const dx = u - x,
    dy = v - y
  local(c, x, y, atan2(-dx, dy))
  c.scale(1, hypot(dx, dy) / designLength)
}

function coals(c: Ctx, clock: number, x: number, y: number, count: number, spread: number) {
  for (let i = 0; i < count; i++) {
    const age = (clock * (0.63 + i * 0.027) + 0.618 * i) % 1
    const px = x + sin(i * 8) * spread + sin(i + age * 6) * 2 - 9 * age
    const py = y - age * (12 + i * 2.7)
    const r = sin(age * PI) * 0.83
    oval(c, px, py, r, r * 1.7, i % 2 ? '#ffae45' : '#ffe499')
  }
}

// The pilgrim shuffles and plants his staff on his right footfall.
function pilgrimLeg(c: Ctx, stride: number, walk: number, dy: number, near: boolean, detail: boolean) {
  const advance = sin(stride) * walk
  const lift = max(0, cos(stride)) * walk
  const ankle = (near ? -7 : 6) + advance * 12
  const sole = (near ? 0 : -2.7) - 7 * lift
  const hip = near ? -7 : 1
  const knee = 5 + hip + advance * 6 + lift * 6
  const ky = -20 + dy * 0.48 - lift * 3
  const shin = near ? '#998264' : '#4d4036'
  joint(c, hip, -42 + dy, knee, ky, 22)
  fill(c, 'M-6 -3L7 -2L5 12L4 22L0 25L-5 23Z', near ? '#31252a' : '#161721', dark, 2)
  line(c, 'M-5 14L3 15M-5 20L4 18', '#745037', 1.8)
  c.restore()
  joint(c, knee, ky, ankle, sole - 4, 17)
  fill(c, 'M-4 -1L4 -1L2 12L3 16L1 18L-3 16L-2 10Z', shin, dark, 1.8)
  line(c, 'M-1 0L1 4L0 12L1 16', '#322523')
  line(c, 'M-4 3L3 2M-3 5L3 6M-3 14L3 13M-3 16L3 15', '#513426', 2)
  if (near) line(c, 'M-2 7L-1.6 12', '#e1bf85', 1.1)
  c.restore()
  local(c, ankle, sole, lift * 0.35)
  fill(c, 'M-3 -5L2 -6L5 -4L10 -3L11 -1L8 0L-4 0Z', shin, dark, 1.6)
  line(c, 'M-2 -5L4 -4L7 -1M-2 -2L3 -4', '#382526', 1.6)
  if (detail) line(c, 'M6 -3L7 -1M9 -2.5L9 -1', dark, 0.8)
  c.restore()
}

function lantern(c: Ctx, p: Pose, clock: number) {
  const elite = p.phase > 1
  const k = 0.8 + sin(9 * clock) * 0.07 + sin(clock * 17) * 0.055 + p.cast * 0.22
  line(c, 'M0 -1V6M-4 9L0 4L4 9', dark, 2.4)
  line(c, 'M0 0L-.3 5L-4 9M.4 4L4 9', '#c18b47', 1)
  fill(
    c,
    'M-7 11L-3 7L-1 6L0 4L2 7L4 7L7 11L5 23L6 24L3 26L0 30L-2 26L-6 24L-5 23Z',
    grad(c, -7, 7, 5, 12, gold),
    dark,
    1.6,
  )
  fill(
    c,
    'M-5.8 11L5.5 11L4 23H-4.3Z',
    grad(c, 0, 11, 0, 24, ['#ce3c11', '#ff9724', '#ffed68', '#cf450a']),
    '#401821',
    1.1,
  )
  glow(c, 0, 17, (elite ? 26 : 20) * k, elite ? '#f2390d' : '#ff7803')
  local(c, 0, 21, 0.11 * sin(clock * 13))
  c.scale(0.82, k)
  fill(c, 'M0 1C-5 0 -3 -5 -1 -7L.5 -12C1 -8 3 -8 2 -4L3.5 -6Q4 -.5 0 1Z', '#fff574')
  oval(c, 0, -2.5, 1.6, 3.8, '#ffffe9')
  c.restore()
  line(c, 'M-6 10L-1 10L6 10M-5 24L0 25L5 24M-2.7 11L-1.6 23M4 11L2.8 23', '#703111', 1.1)
  line(c, 'M-6 10L-3 8L0 8M-5 23L0 23M-5 12L-4 20', '#ffdf7b', 1.2)
  if (p.detail) {
    line(c, 'M-3 12L.6 15L4 12M-2 21L.5 19L3 21', '#a35a19', 0.66)
    coals(c, clock, 0, 11, 5, 5)
  }
}

function staff(c: Ctx, p: Pose, clock: number, gripX: number, gripY: number) {
  const sway = 0.04 + 0.077 * sin(p.stride + 0.4) * p.walk + 0.02 * sin(clock * 2) + 0.092 * p.cast
  const tilt = sin(p.stride - 0.7) * p.walk * 0.22 + 0.11 * cos(clock * 2.4) - sway
  local(c, gripX, gripY, sway)
  const brass = grad(c, -3, -9, 3, -8, gold)
  // Narrow brass shod pilgrim's crook, with a votive light hanging from it.
  fill(
    c,
    'M-2 47L-2 21L-4 9L-2 -5L-3 -29L-5 -32L-2 -35Q-5 -43 4 -46Q11 -51 17 -44Q22 -35 14 -33Q9 -31 10 -37L13 -39L13 -36Q18 -41 12 -43Q3 -46 2 -37L4 -33L1 -29L2 -5L0 8L1 18L1 46L0 49Z',
    brass,
    dark,
    1.65,
  )
  line(c, 'M-2.8 -32L1.8 -32M-1.5 -23L-.4 -8M-2.4 9L-.5 22L-.8 42M-2 44L1 44', '#6d4020', 1.2)
  line(c, 'M-1 -35Q-4 -45 8 -46Q17 -47 18 -39M-3 -34L2 -34M-1 -31L1 -31M0 45V48', '#fad694', 1.2)
  if (p.detail)
    line(c, 'M-2 -22L1.2 -24M-1.7 -19L1.3 -21M-1.6 -16L1.4 -18M-2 23L1 21M-2 26L1 24', '#452318', 1.5)
  local(c, 14, -34, tilt)
  lantern(c, p, clock)
  c.restore()
  c.restore()
}

function pilgrimSkull(c: Ctx, p: Pose, clock: number) {
  const elite = p.phase > 1
  // A crooked hood lined with soot, with a low brow and loose jowls.
  fill(
    c,
    'M-18 17C-10 10 -15 5 -11 -4Q-9 -12 1 -16L10 -14Q18 -9 18 2L15 10L16 16L10 22L-7 19Z',
    grad(c, -11, -5, 15, 4, red),
    dark,
    2.1,
  )
  fill(c, 'M-15 13Q-8 9 -9 -3Q-6 -16 8 -14L13 -10C0 -13 3 -3 -9 1Q-7 9 -15 13Z', '#cd4133')
  line(c, 'M-12 3L-10 -5Q-4 -16 5 -15L8 -14', '#e4815c', 1.15)
  fill(c, 'M-4 8Q-4 -8 10 -10Q17 -7 17 2L13 14L8 18L2 13Z', '#100b10')
  fill(
    c,
    'M1 3Q1 -6 11 -7L14 -4L16 0L15 3L16 7L14 8L13 12L8 13L4 9L1 8Z',
    grad(c, 11, -5, 9, 12, ['#3d2926', '#c4af85', '#ffcb86', '#70503a']),
    dark,
    1.3,
  )
  fill(c, 'M3 -1L9 1L8 5L4 5L2 3ZM12 1L16 -1L16 3L13 4ZM10 3L12 7L9 7ZM5 7L8 8L7 9L10 12L6 10Z', '#29100e')
  line(c, 'M8 9L14 9.5M9 10L9 11M11 9L11 11M13 9L13 11', '#3e1a13', 0.8)
  line(c, 'M2 -1L8 .6L10 0M3 5L6 6M8 8L14 8', '#f8c885', 1)
  glow(c, 8, 2, elite ? 14 : 9, '#ff4512')
  const eye = p.hurt > 0.3 ? '#ffffff' : '#fff599'
  fill(c, 'M2 0L8 1.4L8 3.2L5 3.6ZM12 1L16 0L15 3L13 3Z', eye)
  if (elite) {
    line(c, 'M2 2C-3 3 -5 -2 -12 0C-8 -3 -2 0 4 1', '#ff6626', 0.9)
    // Tarnished funerary circlet fastened on top of the hood.
    fill(
      c,
      'M-10 -4L-16 -17L-8 -10L-7 -19L-2 -12L4 -23L7 -13L13 -19L13 -10L17 -12L16 -6L10 -9L2 -8Z',
      grad(c, -8, -20, -3, -5, gold),
      dark,
      1.2,
    )
    line(c, 'M-10 -6L1 -10L12 -11L15 -9', '#fbd378', 1.1)
    fill(c, 'M4 -16L7 -12L5 -9L2 -11Z', '#ff3416', '#f2ac42', 1)
    glow(c, 4, -12, 6 + sin(clock * 6), '#ff4400')
  }
  if (p.detail) {
    line(c, 'M-12 10Q-6 3 -7 0L-4 -2M-10 .5L-7 -3L-4 -8L4 -13M-1 -6L6 -11', '#732022', 0.95)
    line(c, 'M-1 3L0 0L-1 -1L3 -5M-4 6L-2 8L-5 12', '#bb6043', 0.76)
    line(c, 'M7 12L11 13L14 12M5 5L6.5 5.3M12 5H14', '#ffdca5', 0.7)
    line(c, 'M8 -5L10 -4L9 -3L11 -1M5 -4L6 -3', '#5c3c2b', 0.5)
    line(
      c,
      'M-12 8L-11 5L-12 4L-10 2M-8 -5L-5 -8M-5 -11L-3 -12M-8 -1L-6 -4L-6 -1M-4 -6L-1 -9L2 -9M1 -10L5 -12',
      '#ec8957',
      0.47,
    )
    line(c, 'M-10 4L-8 3M-10 6L-8 5M-11 8L-9 7M-9 .7L-7 -.2M0 -12L2 -13M5 -13L8 -13', '#422027', 0.64)
    line(c, 'M-4 4Q-4 -4 5 -8L13 -9M-14 11Q-9 9 -7 4', '#c59661', 0.57)
    line(c, 'M3 7L4 9L6 10M5 8L7 9M12 -3L14 -2', '#ffe29b', 0.48)
  }
}

export const pilgrim: Painter = (c, p) => {
  const clock = p.t + p.seed * 7
  const gait = p.stride,
    walk = p.walk,
    elite = p.phase > 1
  const bounce = -cos(2 * gait) * walk * 1.65 + sin(clock * 2.3) * 0.65
  const lean = sin(gait) * walk
  const wind = sin(clock * 3 + 0.3) * 0.054 + cos(gait) * walk * 0.084
  c.save()
  c.lineJoin = 'round'
  c.lineCap = 'round'
  pilgrimLeg(c, gait + PI, walk, bounce, false, p.detail)
  pilgrimLeg(c, gait, walk, bounce, true, p.detail)
  local(c, lean * 1.65 + p.hurt * -3, bounce)
  // Underskirt and the shadowed far arm.
  local(c, 9, -62, 0.15 * lean)
  fill(
    c,
    'M-3 -3Q5 -6 8 3L10 15L7 21L5 27L6 31L3 32L-1 26L2 17Z',
    grad(c, 0, 10, 9, 12, ['#171319', '#72523d', '#a5754f']),
    dark,
    1.6,
  )
  fill(c, 'M-6 2Q-4 -11 4 -5L9 -1L10 6L8 4L10 10L7 9L4 13L-3 7Z', '#49151e', dark, 1.4)
  line(c, 'M3 1L7 -1L9 4M3 6L7 5', '#9a3725', 1.4)
  line(c, 'M2 12L9 14M2 15L9 18M1 25L6 28', '#432626', 2)
  c.restore()
  fill(
    c,
    'M-23 -61Q-5 -74 9 -65L15 -42L12 -32L16 -19L10 -21L6 -12L-1 -18L-9 -12L-13 -21L-19 -15L-15 -28L-22 -23L-18 -38Z',
    grad(c, -16, -41, 18, -33, ['#180e17', '#3b1520', '#1b1219', '#6e2423']),
    dark,
    2,
  )
  line(c, 'M5 -46L9 -33L11 -24M-1 -40L-1 -28L-8 -17M0 -37L3 -24L6 -20', '#763629', 1.5)
  if (p.detail) {
    line(
      c,
      'M-7 -26L-8 -21L-5 -24M-1 -23L3 -21L7 -17L8 -22L11 -23M1 -33L2 -29M4 -35L5 -30M8 -35L8 -31L10 -25',
      '#a05a38',
      0.68,
    )
    line(c, 'M3 -22L4 -18L6 -16M10 -28L12 -24M8 -29L7 -22', '#4e241f', 0.73)
  }
  // The mantle trails slightly behind each step. Two independently moving hems.
  local(c, -12, -59, wind - 0.08)
  fill(
    c,
    'M-6 1L8 11Q-4 25 -4 39L-10 37L-14 48L-15 41L-24 47L-20 36L-29 40Q-17 25 -15 15Z',
    grad(c, -22, 27, 1, 33, ['#5a1423', '#36111f', '#8f2827', '#370f1a']),
    dark,
    1.6,
  )
  line(c, 'M-25 37Q-15 29 -15 19L-9 12M-17 38L-12 30L-9 29L-9 24', '#9a3828', 1.4)
  c.restore()
  local(c, -3, -66, wind * 0.65 + lean * 0.044)
  fill(
    c,
    'M-22 8Q-18 0 -1 -4L9 2L3 20Q-2 34 -2 48L-7 43L-11 55L-14 48L-17 52L-16 44L-21 49L-28 55L-25 44L-30 47L-25 35L-30 38Q-23 27 -24 19L-29 23Z',
    grad(c, -28, 20, -1, 24, red),
    dark,
    1.9,
  )
  fill(
    c,
    'M-24 8Q-20 1 -8 0L-19 10L-24 19L-23 12ZM-20 14L-13 9Q-19 18 -20 27L-24 34L-22 24ZM-14 20L-8 17L-14 33L-15 41L-19 44L-17 36Z',
    '#c03b2e',
  )
  fill(
    c,
    'M-23 39Q-16 31 -15 17L-13 24L-14 31L-21 46ZM-9 28L-4 20L-5 35L-10 46L-8 34L-12 39ZM-18 11L-10 6L-14 11L-19 16Z',
    '#34121b',
  )
  line(c, 'M-25 12L-20 6L-13 3M-25 38L-21 31M-19 26L-17 17M-10 28L-8 24', '#ed7550', 1.3)
  if (p.detail || elite) {
    const trim = elite ? '#edb450' : '#ad693a'
    line(
      c,
      'M-27 46L-22 42L-21 44L-15 40L-14 44L-10 47L-8 41L-5 42L-6 35L1 12M-24 18L-25 23L-22 23M-24 32L-27 35',
      '#521f1d',
      2,
    )
    line(c, 'M-27 44L-25 42L-22 41L-21 43L-14 39L-13 44L-11 46L-9 41L-6 41L-7 36L0 12', trim, 0.95)
    line(
      c,
      'M-17 40L-20 38L-22 39M-11 44L-11 40M-9 40L-8 37M-8 32L-6 30M-9 22L-11 24M-11 27L-13 31M-22 16L-23 26M-18 25L-20 31L-20 34M-16 36L-16 33M-25 43L-23 40L-23 38M-19 41L-23 48M-15 17L-15 15L-13 12',
      '#d96646',
      0.67,
    )
    line(
      c,
      'M-6 41L-9 44L-11 49M-12 45L-13 47M-14 42V45M-20 42L-21 45M-22 38L-24 39L-25 41M-15 25L-16 28M-19 18L-21 22M-26 26L-24 23M-24 34L-26 38M-19 10L-21 11',
      '#ffbc78',
      0.54,
    )
    line(
      c,
      'M-21 32L-20 29M-23 25L-22 21L-20 20L-18 14M-23 18L-23 22M-21 39L-22 41M-11 29L-12 33M-16 31L-17 34M-15 41L-16 44M-19 45L-24 52M-11 39L-9 35',
      '#591820',
      0.88,
    )
    fill(c, 'M-17 29L-18 35L-20 36ZM-14 36L-13 34L-12 36L-14 38ZM-26 19L-24 17L-25 20Z', '#1b0d12')
  }
  c.restore()
  local(c, 3, -83 + sin(clock * 2) * 0.5, 0.04 + sin(gait + 0.8) * walk * 0.055 - p.cast * 0.25)
  pilgrimSkull(c, p, clock)
  c.restore()
  // Winding stole, shoulder knot and votive beads.
  fill(
    c,
    'M-24 -58Q-17 -69 -8 -71Q5 -63 15 -68L12 -60L7 -56L-5 -54L-14 -59Z',
    grad(c, -7, -70, -8, -54, ['#811f25', '#c73a29', '#6a121b', '#290d15']),
    dark,
    1.45,
  )
  line(c, 'M-21 -61Q-15 -69 -8 -68Q-2 -65 7 -65M-7 -61Q-1 -58 8 -62', '#eb7444', 1.2)
  if (p.detail) {
    line(
      c,
      'M-19 -62Q-12 -69 -7 -66L-3 -66M1 -64L8 -64L12 -65M-8 -59L-4 -58L1 -57M3 -59L7 -60L11 -62',
      '#e18c59',
      0.6,
    )
    line(c, 'M-12 -66L-6 -65L-2 -63M-5 -62L-1 -61L2 -61M8 -59L12 -62M12 -64L10 -63', '#54171a', 0.67)
  }
  line(c, 'M-17 -64Q-13 -48 3 -49L10 -61M1 -50L3 -43', '#301b17', 2.6)
  line(c, 'M-17 -64Q-13 -48 3 -49L10 -61M1 -50L3 -43', '#c48b43', 1.1)
  if (p.detail || elite) {
    for (let i = 0; i < 9; i++) {
      const u = i / 9
      const x = -17 + u * 27,
        y = -63 + sin(u * PI) * 13 + 3 * u
      oval(c, x, y, 1.5, 1.6, '#412315')
      oval(c, x - 0.4, y - 0.6, 0.95, 1, '#ecc777')
    }
    fill(c, 'M3 -48L7 -44L3 -37L0 -43Z', '#d58e34', dark, 1)
    fill(c, 'M3 -46L5 -44L3 -40L2 -43Z', '#ffdf94')
  }
  const gripX = 25 - lean * 4 + p.cast * 1.4
  const gripY = -49 - bounce * 0.67 - max(0, -cos(gait)) * walk * 6 - p.cast * 9
  staff(c, p, clock, gripX, gripY)
  // Near arm, moving with the lantern staff.
  const elbowX = -2 + cos(gait) * walk * 1.6
  const elbowY = -38 - p.cast * 6
  joint(c, -13, -60, elbowX, elbowY, 24)
  fill(
    c,
    'M-8 0Q-4 -9 4 -5L8 2L5 9L7 14L4 21L5 25L1 23L-4 27L-5 20L-8 22L-6 13L-10 14L-7 8Z',
    grad(c, -9, 13, 7, 16, ['#772026', '#ba392d', '#63161e', '#240d15']),
    dark,
    1.65,
  )
  line(c, 'M-8 1Q-5 -5 1 -4M-6 3L0 1L7 3M-6 11L-1 8L4 9M-4 17L1 15', '#d16a44', 1.3)
  line(c, 'M-7 6L2 4L6 6M-6 13L1 11L5 12M-4 18L2 17', '#3e1019', 1.4)
  fill(c, 'M-6 -3L0 -7L4 -4L1 1L-4 2Z', grad(c, -6, -6, 3, 2, gold), dark, 1)
  oval(c, -1, -3, 1.4, 1.6, elite ? '#ffdf67' : '#ff7934')
  c.restore()
  joint(c, elbowX, elbowY, gripX, gripY, 28)
  fill(c, 'M-2 -3L3 -2L4 3L2 6L3 20L5 25L3 29L-2 28L-4 25L-2 19L-4 4Z', grad(c, -3, 6, 4, 5, bone), dark, 1.65)
  line(c, 'M1 5L0 19M-2 1L2 2', '#483527', 1.1)
  line(c, 'M-4 8L3 6M-3 10L3 11M-3 14L3 13M-3 19L3 20', '#46261d', 2.3)
  line(c, 'M-4 8L-1 7M-3 13L0 13M-3 19L1 20', '#c78545', 1.45)
  c.restore()
  local(c, gripX, gripY, 0.1 * lean)
  fill(c, 'M-5 -2Q-4 -6 -1 -5L3 -4Q6 -4 5 1L2 4L-4 4L-7 2Z', grad(c, 0, -5, 1, 5, bone), dark, 1.5)
  line(c, 'M0 -2L4 -1M0 0L4 1M-1 2L2 3M-5 -3L-2 -1L-1 -3', '#4d2a1c', 0.95)
  c.restore()
  if (elite) coals(c, clock, -20, -54, 8, 11)
  c.restore()
  c.restore()
}

// Ash hound. The offset between paws within each pair makes a four-beat gallop.
const ash = ['#7c8790', '#353b49', '#181d28', '#090b13']
const ember = ['#651316', '#f0370c', '#ffad25', '#f3480e', '#701216']

function houndLeg(c: Ctx, p: Pose, front: boolean, near: boolean, back: number) {
  const phase = p.stride + (near ? 0 : 0.86) + (front ? 0 : PI - 0.26)
  const stride = sin(phase) * p.walk,
    lift = max(0, cos(phase)) * p.walk
  const shoulder = (front ? 15 : -23) + (near ? -1 : 2) + stride * 3
  const sy = (front ? -4 : 0) + lift
  const x = shoulder + (front ? 4 : -1) + (near ? -4 : 5) + stride * (front ? 18 : 20)
  const y = -back - (near ? 4 : 6) - lift * (front ? 14 : 11)
  const kneeX = 0.68 * shoulder + 0.32 * x + (front ? -6 : 8) + (front ? -2 : 3) * lift
  const kneeY = y * 0.46 + (front ? -2 : -1) - 2 * lift
  const wristX = 0.75 * x + 0.25 * shoulder + (front ? 1 : -8) - lift * (front ? 6 : 1)
  const wristY = y - (front ? 7 : 10) - lift * 1.7
  const hide = near ? grad(c, -5, 0, 9, 23, ash) : '#171724'
  joint(c, shoulder, sy, kneeX, kneeY, 20)
  if (front) {
    fill(c, 'M-9 -6Q-5 -14 5 -10L9 -6L8 4L5 9L4 18L1 22L-4 23L-6 17L-8 20L-8 11L-11 13L-8 6Z', hide, dark, 1.8)
    if (near) {
      fill(c, 'M-8 -4L-4 -1L0 -4L-4 3L-2 2L-5 12L-7 9L-6 4Z', '#2e3341')
      line(c, 'M-7 0L-4 1L-2 6L2 8L1 13L4 16', '#e34218', 1.45)
      line(c, 'M5 10L6 4L8 2M0 8L1 10M-4 2L-2 5', '#ffa83c', 0.97)
    }
  } else {
    fill(
      c,
      'M-11 -7Q-9 -15 3 -12Q11 -10 10 -2L8 4L9 12L5 14L3 22L-3 23L-8 17L-9 12L-13 12L-11 7L-14 3Z',
      hide,
      dark,
      1.8,
    )
    if (near) {
      fill(c, 'M-11 -5L-7 -3L-4 -6L-7 1L-2 3L-8 3L-8 7L-12 3ZM7 -3L6 5L3 9L2 14L0 8L4 2Z', '#212533')
      line(c, 'M-11 -3L-6 2L-6 6L-2 7L1 12L4 14M-5 5L0 2L1 -2', '#de330e', 1.45)
      line(c, 'M-10 -2L-8 0M-5 6L-1 8M0 3L1 1', '#ffb832', 1)
      if (p.detail) {
        line(
          c,
          'M-10 -8L-11 -4M-5 -1L-2 -3M-10 7L-8 10M-5 10L-2 12M-1 13L-2 17L2 18M6 4L5 7L6 10M-7 -10L-9 -6M-6 -4L-1 -8M-5 -2L-2 -5M-2 1L0 -3M2 5L4 2',
          '#586171',
          0.74,
        )
        line(c, 'M-7 -11L-3 -11L-7 -7L0 -10L-3 -5M3 -9L1 -6M-8 -3L-9 -1', '#99a5b1', 0.67)
      }
    }
  }
  c.restore()
  joint(c, kneeX, kneeY, wristX, wristY, 14)
  fill(c, 'M-4 -3L3 -3L4 1L3 5L2 10L3 15L-3 16L-3 11L-5 6L-6 8L-5 0Z', near ? '#262533' : '#10111a', dark, 1.7)
  if (near) {
    fill(c, 'M-3 -1L1 1L.5 4L2 10L0 13L-1 7L-3 5Z', grad(c, -2, 0, 1, 10, bone))
    line(c, 'M-3 4L-1 9L-2 12', '#f15516', 1.25)
  }
  c.restore()
  joint(c, wristX, wristY, x, y, 9)
  fill(c, 'M-3 -1L3 -1L2 5L4 8L1 10L-3 9L-2 6Z', near ? '#554438' : '#21191d', dark, 1.8)
  if (near) line(c, 'M0 1L0 5L1 7', '#d99c55', 1)
  c.restore()
  local(c, x, y, lift * 0.85 - 0.13 * stride)
  fill(c, 'M-3 -2L2 -2L4 -1Q10 -1 10 4L-4 4L-4 1Z', near ? '#39252a' : '#17121a', dark, 1.55)
  if (near) {
    line(c, 'M1 0L3 3M5 0L7 3', '#100b10', 1.3)
    fill(c, 'M4 1L6 2L7 4L4 3ZM8 1L10 2L11 4L8 3Z', '#f4be6c')
  }
  c.restore()
}

function houndHead(c: Ctx, p: Pose, clock: number) {
  const elite = p.phase > 1
  const snarl = 0.12 + 0.04 * sin(clock * 4.4) + 0.065 * sin(p.stride) * p.walk + p.cast * 0.49
  // Far ear, inner maw and articulated lower jaw.
  fill(c, 'M3 -12L7 -28L15 -13L12 -8Z', grad(c, 6, -24, 11, -11, ash), dark, 1.6)
  line(c, 'M9 -21L13 -12L10 -13', '#b83813', 1.3)
  local(c, 8, 2, snarl)
  fill(
    c,
    'M-3 -2L19 0L26 6L24 10L14 12L11 14L4 11L-1 12Z',
    grad(c, 5, 0, 3, 14, ['#08080b', '#841912', '#291316', '#13111a']),
    dark,
    1.7,
  )
  fill(
    c,
    'M2 7L7 9L9 6L11 9L14 7L16 9L18 5L20 8L23 4L23 9L14 11L8 10Z',
    grad(c, 20, 3, 21, 10, bone),
    dark,
    0.85,
  )
  line(c, 'M1 4L8 7L15 7M-2 7L2 10', '#ff4511', 1.3)
  if (elite) glow(c, 9, 5, 10, '#fa4b0d')
  c.restore()
  fill(
    c,
    'M-10 -9L-6 -15L4 -17L12 -14L18 -8L20 -5L29 -3L34 0L33 4L30 7L26 5L21 6L16 3L14 5L7 3L9 8L5 7L0 11L-2 8L-8 13L-7 8L-15 9L-10 2L-14 3L-11 -4L-15 -4Z',
    grad(c, 0, -18, 0, 10, ash),
    dark,
    2,
  )
  // Upright, torn near ear and clumps of charred fur.
  fill(c, 'M-9 -8L-12 -20L-9 -18L-10 -30L0 -23L6 -11L2 -5Z', grad(c, -11, -26, 1, -9, ash), dark, 1.45)
  fill(c, 'M-7 -24L-1 -19L2 -10L-6 -13L-3 -14L-5 -18L-7 -15Z', '#651912')
  line(c, 'M-6 -23L-3 -19L0 -12M-4 -17L-2 -16', '#ff5115', 1.35)
  line(c, 'M-10 -29L-5 -25L-1 -21M4 -16L11 -14L16 -9M21 -4L28 -3', '#a0a8aa', 1.25)
  fill(
    c,
    'M-9 -9L1 -6L-3 -5L3 -2L-2 0L-10 -2L-5 -3ZM-12 5L-5 2L1 2L-4 5L-2 5L-6 9L-6 5ZM8 -14L11 -9L15 -7L12 -7L7 -8L4 -13Z',
    '#383744',
  )
  // Bared bone above the muzzle and mismatched teeth.
  fill(
    c,
    'M7 -2L15 -2L17 -6L22 -3L28 -1L29 3L26 5L22 4L21 6L16 2L12 3L14 0L10 1Z',
    grad(c, 22, -4, 20, 6, bone),
    dark,
    1.1,
  )
  fill(c, 'M13 1L17 2L19 2L21 4L23 3L25 5L28 4L28 8L26 6L23 12L21 6L19 8L17 5L15 7Z', '#f3d9a1', '#26131a', 0.9)
  fill(c, 'M27 -4L34 -3L35 0L32 4L28 4L25 0Z', '#10121a', dark, 1.1)
  line(c, 'M28 -3L32 -2M29 2L31 1', '#8d8380', 1)
  fill(c, 'M1 -9L13 -6L17 -6L13 0L7 -1Z', '#110c14')
  line(c, 'M-10 -4L-4 -6L2 -4L8 -4M0 0L-4 3L-7 2L-12 7M-3 -6L-7 -8M-5 3L-4 6', '#ee3d10', 1.3)
  if (p.detail || elite) {
    line(
      c,
      'M-6 -10L-8 -14M-1 -19L1 -13L4 -10M0 -7L5 -8M7 -11L10 -10L11 -8M13 -10L16 -7M-4 -2L0 -1M-8 1L-6 0M-9 4L-7 3M3 1L4 3L1 7M16 -5L21 -3L25 -2',
      '#a49784',
      0.6,
    )
    line(c, 'M15 -1L18 0L20 -1L22 1L25 1M13 2L16 2L17 4M23 3L24 1', '#6b3420', 0.74)
    line(c, 'M7 -5L-2 -8L-8 -7M-1 -5L-6 0L-9 0M18 -3L23 0', '#ff9921', 0.76)
    line(
      c,
      'M-10 -9L-8 -8M-7 -21L-7 -19M-1 -15L1 -12M-4 -9L0 -7L3 -7M-3 -3L-5 -1M-2 1L1 0M-5 4L-7 6M-3 5L-1 4M3 3L1 6M5 4L4 6M12 -11L15 -9M13 -8L16 -7M14 -2L17 -4M29 0L30 1',
      '#6b7079',
      0.64,
    )
    line(c, 'M20 -2L21 -2M22 0L23 0M25 1L26 1M9 -11L12 -9M10 -15L9 -13M-10 -26L-8 -23', '#f3e5b7', 0.56)
  }
  glow(c, 10, -4, (elite ? 13 : 9) + p.cast * 4, '#ff4404')
  fill(c, 'M5 -6L14 -5L12 -2L9 -2Z', p.hurt > 0.3 ? '#ffffff' : '#fff492')
  if (elite) {
    fill(
      c,
      'M4 -10L4 -15L-1 -18L-7 -31L-1 -25L6 -22L11 -15L10 -11Z',
      grad(c, 8, -11, 6, -30, ember),
      dark,
      1.15,
    )
    line(c, 'M8 -13L6 -20L-1 -24L-4 -27', '#ffe891', 1.4)
    line(c, 'M14 -10L15 -7L11 -9L2 -10L-4 -12L-8 -11', '#ffcc44', 1.1)
    coals(c, clock, 0, -19, 5, 9)
  }
}

export const hound: Painter = (c, p) => {
  const clock = p.t + p.seed * 5,
    elite = p.phase > 1
  const s = p.stride,
    w = p.walk
  const rise = sin(2 * s + 0.45) * w * 2.7 + sin(clock * 3.4) * 0.7
  const back = -41 + rise - w * 1.4
  const wind = cos(s) * 0.18 * w + cos(clock * 3) * 0.07
  c.save()
  c.lineCap = c.lineJoin = 'round'
  c.translate(0, back)
  local(c, -29, -7, -0.08 + wind + p.cast * 0.45)
  fill(
    c,
    'M2 -5C-11 -7 -19 0 -21 10Q-24 17 -31 17L-27 20L-34 25Q-26 26 -20 22L-22 26Q-11 21 -10 13L-8 15L-6 8L2 4Z',
    grad(c, -26, 1, -17, 18, ash),
    dark,
    2,
  )
  fill(
    c,
    'M-31 24L-24 21L-19 16L-22 18L-19 11L-15 13L-16 7L-9 4L-12 11L-14 10L-15 18L-18 17L-21 22Z',
    '#8a2112',
  )
  line(c, 'M-29 24L-23 22L-18 15L-16 16L-13 8L-10 6', '#fa4e12', 1.7)
  line(c, 'M-26 19L-22 16L-19 10M-15 3L-10 0L-6 -2', '#8a9098', 1.15)
  if (elite) {
    line(c, 'M-31 25L-23 21L-21 17L-19 18L-16 12M-17 17L-15 16L-10 8', '#ffcb47', 1.43)
    coals(c, clock, -20, 17, 5, 6)
  }
  c.restore()
  houndLeg(c, p, false, false, back)
  houndLeg(c, p, true, false, back)
  local(c, 0, 0, sin(s + 0.8) * w * 0.056)
  fill(
    c,
    'M-34 -11Q-29 -17 -16 -16L-18 -19L-8 -17L-11 -21L-2 -20L6 -18L4 -23L15 -18L20 -17L22 -13L24 -5L22 7L18 14L19 20L12 17L10 21L6 17L5 19L-2 13L-11 10L-12 14L-17 8L-28 9L-35 3Z',
    grad(c, -2, -18, -2, 12, ash),
    dark,
    2.1,
  )
  fill(
    c,
    'M-23 -7C-15 -14 -3 -12 7 -13L14 -3L8 10L5 13L-5 8L-11 6L-14 8L-22 2Z',
    grad(c, -15, -7, 4, 13, ['#190d13', '#54130f', '#ee3608', '#91210d', '#260e15']),
    dark,
    1.5,
  )
  line(c, 'M-18 2L-9 -3L0 5L7 4L11 1M-10 7L-8 2L-4 -1M3 -6L2 -1L4 6L7 12', '#ff9016', 1.8)
  // Curving ribs pass behind the near foreleg.
  const ribs = grad(c, -3, -12, -1, 12, ['#574638', '#e1bf85', '#f3dca7', '#7f604d'])
  fill(
    c,
    'M-16 -9L-13 -10Q-17 -2 -13 4Q-20 1 -16 -9ZM-10 -10L-7 -10Q-12 -2 -7 6Q-16 1 -10 -10ZM-3 -11L0 -12Q-5 -2 0 9Q-10 1 -3 -11ZM4 -13L7 -13Q2 0 7 11Q-3 3 4 -13ZM10 -14L13 -13Q8 0 12 9Q3 -1 10 -14Z',
    ribs,
    dark,
    0.99,
  )
  fill(
    c,
    'M-31 -8L-25 -14L-21 -12L-16 -14L-12 -13L-8 -16L-3 -15L2 -18L7 -17L12 -19L15 -14L12 -10L6 -11L2 -9L-4 -10L-10 -8L-13 -9L-19 -7L-23 -9Z',
    '#2c2527',
    dark,
    1,
  )
  line(c, 'M-24 -13L-21 -10L-17 -13L-13 -12L-9 -14L-5 -13L-3 -16L1 -14L4 -16L9 -14L13 -16', '#e34810', 1.65)
  line(c, 'M-30 -12Q-23 -17 -15 -15M-13 -17L-6 -16M-8 -20L-2 -19M1 -19L6 -17', '#a2a3a2', 1.15)
  if (p.detail || elite) {
    line(
      c,
      'M-22 -13L-20 -12M-17 -11L-15 -11M-12 -13L-10 -12M-7 -13L-6 -11M-2 -14L-1 -12M2 -15L4 -13M7 -15L8 -13',
      '#ffce65',
      1.16,
    )
    line(
      c,
      'M-17 -7L-18 -3M-11 -7L-12 -3L-11 1M-4 -8L-5 -3M-5 -2L-3 3M4 -9L3 -3L4 3M10 -10L8 -7',
      '#f7edd1',
      0.68,
    )
    line(c, 'M-10 9L-3 11L4 15M-3 8L5 12M0 14L3 17M6 13L9 18M9 10L10 14', '#845542', 0.6)
  }
  if (elite) {
    fill(
      c,
      'M-29 -13L-34 -23L-23 -16L-19 -15L-24 -28L-11 -18L-10 -15L-5 -16L-11 -32L0 -24L6 -17L7 -13L0 -16L-5 -14L-12 -14L-17 -11L-24 -14Z',
      grad(c, 0, -28, 0, -11, ember),
      dark,
      1.3,
    )
    line(c, 'M-31 -20L-25 -15M-21 -24L-15 -18L-15 -15M-8 -27L-1 -20L2 -16', '#ffec80', 1.34)
    glow(c, -6, -15, 14, '#e53e0e')
    coals(c, clock, -11, -18, 7, 18)
  }
  c.restore()
  houndLeg(c, p, false, true, back)
  houndLeg(c, p, true, true, back)
  // Broken mane hides the shoulder joint and follows the lift of the head.
  local(c, 16, -11, cos(s - 0.1) * w * 0.08 - p.cast * 0.32)
  fill(
    c,
    'M-9 -8L-18 -17L-5 -14L-11 -22L1 -18L2 -21L12 -12L15 -7L12 4L17 8L9 8L10 15L4 11L3 19L-2 15L-4 11L-6 17L-11 11L-12 6L-17 8L-13 1L-19 1L-13 -5L-18 -6Z',
    grad(c, -8, -19, -2, 13, ash),
    dark,
    1.7,
  )
  fill(
    c,
    'M-15 -15L-4 -11L-7 -16L3 -12L0 -12L7 -7L-1 -9L1 -5L-6 -9L-5 -6L-13 -5L-6 -8ZM-12 1L-5 0L-9 4L-3 2L-6 7L-8 5L-11 9Z',
    '#3d4049',
  )
  line(c, 'M-15 -15L-8 -13M-10 -21L-3 -18L0 -17M-17 -6L-11 -6M-16 0L-12 -4', '#9da8b2', 1.3)
  line(c, 'M-15 -6L-10 -3L-4 -4L-2 0L4 -1M-10 -3L-12 0M-7 6L-3 4L0 5L4 1M1 6L2 12L5 14', '#dc3713', 1.5)
  if (p.detail)
    line(
      c,
      'M-9 -3L-6 -3M-3 4L0 5M1 6L2 9M-14 -14L-9 -11M-6 -18L-2 -15M-12 -6L-7 -7M-8 7L-8 10L-6 11',
      '#d7ad77',
      0.8,
    )
  // Some still wear the collars described in the bestiary.
  if (p.seed < 0.43 || elite) {
    fill(c, 'M-6 -15L-3 -16Q-2 1 11 8L10 13Q-5 7 -6 -15Z', grad(c, -4, -12, 7, 10, gold), dark, 1.05)
    line(c, 'M-5 -12L-3 -5M-1 1L2 6L8 10', '#efcd83', 0.87)
    local(c, 8, 11, 0.17 + 0.39 * cos(s - 0.7) * w + 0.092 * sin(clock * 2.7))
    line(c, 'M-1 -1C-5 4 3 6 1 -1ZM0 3L0 8M0 7C-4 7 -3 13 0 11L2 9', dark, 2.4)
    line(c, 'M-1 -1C-5 4 3 6 1 -1ZM0 3L0 8M0 7C-4 7 -3 13 0 11L2 9', '#c8b07e', 1.16)
    c.restore()
  }
  local(
    c,
    8,
    -1 + sin(clock * 3.4 + 0.3) * 0.65,
    0.21 + cos(s + 0.8) * 0.094 * w - p.cast * 0.24 - p.hurt * 0.27,
  )
  houndHead(c, p, clock)
  c.restore()
  c.restore()
  c.restore()
}

// Last member of the Lion Watch. Left shoulder and greatshield counterbalance
// each step, the banner and its loose lower end have different oscillation periods.
const enamel = ['#0f1b30', '#364e69', '#162a45', '#0d192e', '#090e1b']

function guardLeg(c: Ctx, p: Pose, near: boolean, dy: number) {
  const phase = p.stride + (near ? 0 : PI)
  const stride = sin(phase) * p.walk,
    lift = max(0, cos(phase)) * p.walk
  const hip = near ? -10 : 9
  const ankle = hip + (near ? -1 : 4) + stride * 13
  const knee = hip + stride * 5 + 2.5 + lift * 6
  const ky = -23 + dy * 0.57 - lift * 3.1
  const sole = (near ? 0 : -2.7) - 6.4 * lift
  const iron = near ? grad(c, -7, 0, 9, 5, steel) : '#344259'
  joint(c, hip, -43 + dy, knee, ky, 20)
  fill(c, 'M-8 -1L8 -2L8 16L5 22L-7 22L-10 13Z', near ? '#28364a' : '#0e1520', dark, 2)
  line(c, 'M-9 10L0 12L8 10M-8 15L1 17L8 14', '#8d7550', 1.8)
  c.restore()
  joint(c, knee, ky, ankle, sole - 6, 17)
  fill(c, 'M-8 -4L4 -7L9 -2L7 5L5 12L7 17L3 20L-6 19L-7 10L-9 5Z', iron, dark, 2.1)
  fill(c, 'M-8 -4L2 -7L10 -3L10 3L6 8L0 5L-9 5Z', near ? grad(c, 3, -7, 5, 9, steel) : '#38475c', dark, 1.5)
  line(c, 'M-7 3L1 3L6 6L9 2M-6 16L2 17L6 14', near ? '#cba15b' : '#70513b', 1.45)
  if (near) {
    line(c, 'M-7 8L-5 14M-5 -3L0 -5L5 -3L6 2', '#cee8f0', 1.1)
    line(c, 'M-1 6L2 15L5 10M7 -2L8 2', '#203043', 1.35)
    if (p.detail) line(c, 'M-6 0L-3 -1M-5 2L-2 0M-4 8L-2 12M-2 9L0 13M4 10L5 8', '#99afbe', 0.67)
  }
  c.restore()
  local(c, ankle, sole, 0.2 * lift)
  fill(
    c,
    'M-7 -8L5 -10L8 -6L14 -5L16 -1L14 0L-8 0Z',
    near ? grad(c, 5, -10, 2, 1, steel) : '#1e2b40',
    dark,
    1.8,
  )
  line(c, 'M-7 -2L5 -1L15 -2', near ? '#c4975a' : '#715039', 1.3)
  line(c, 'M2 -8L6 -6L7 -3M7 -7L10 -5L11 -3', dark, 1.1)
  if (near) line(c, 'M-6 -7L0 -8L3 -6M7 -6L11 -5', '#d6e5e3', 1)
  c.restore()
}

function guardBanner(c: Ctx, p: Pose, clock: number) {
  const elite = p.phase > 1
  const flutter = sin(clock * 2.7) * 0.078 + sin(p.stride) * p.walk * 0.085
  local(c, -13, -55, -0.092 + 0.023 * cos(p.stride) * p.walk)
  line(c, 'M0 -46L0 17', dark, 4.8)
  line(c, 'M-.4 -44L-.7 16', '#987245', 2.2)
  fill(c, 'M0 -52L4 -46L2 -43L4 -41L-4 -41L-2 -43L-4 -46Z', grad(c, -4, -48, 3, -45, gold), dark, 1.3)
  local(c, -1, -40, flutter * 0.68)
  const cloth = elite
    ? ['#113044', '#529798', '#28647b', '#163448', '#132131']
    : ['#2b0d1a', '#9b3336', '#62212d', '#3c1120', '#2c0f1c']
  // Loose strips catch the wind before the rest of the cloth.
  local(c, -17, 10, flutter * 0.56 + cos(clock * 3 - 0.4) * 0.09 + 0.085 * p.walk)
  fill(
    c,
    'M-7 -3L5 2C-6 12 3 28 -12 47L-9 34L-13 39L-14 54L-20 62L-18 50L-21 54L-18 40L-22 45C-15 33 -21 19 -12 12Z',
    grad(c, -24, 24, -3, 27, cloth),
    dark,
    1.7,
  )
  line(c, 'M-17 47Q-13 40 -16 29Q-17 18 -10 14M-10 26L-8 22L-5 14', elite ? '#74e3e1' : '#c36a49', 1.12)
  if (p.detail)
    line(
      c,
      'M-19 39L-17 35M-19 47L-16 43M-12 33L-10 29M-18 52L-18 54M-13 22L-14 17M-9 16L-6 12',
      '#daa360',
      0.7,
    )
  c.restore()
  fill(
    c,
    'M0 0Q-5 -3 -12 1C-18 5 -19 -3 -29 0L-35 5L-29 5L-32 10L-34 20L-39 24L-35 25L-40 32L-34 30L-30 26L-26 24L-30 31L-27 30L-30 41Q-24 34 -21 27Q-19 25 -17 29L-15 26L-11 34L-5 30L0 31Z',
    grad(c, -33, 12, -2, 18, cloth),
    dark,
    1.65,
  )
  const edge = elite ? '#73dbd5' : '#e69b59'
  line(c, 'M-32 3C-24 -2 -17 7 -10 3L-2 1L-2 27M-8 26L-12 28L-17 23L-23 23L-27 26', edge, 1)
  line(c, 'M-24 5L-28 14L-28 21L-32 27M-11 4Q-16 11 -14 18L-12 23', elite ? '#273a56' : '#491522', 1.63)
  fill(c, 'M-24 7L-20 13L-18 8L-16 14L-10 8L-12 16L-17 20L-23 17Z', grad(c, -23, 8, -17, 20, gold), dark, 0.88)
  line(c, 'M-23 18L-17 21L-12 18', '#f5ce77', 1.07)
  if (p.detail) {
    line(
      c,
      'M-31 6L-29 3L-28 5M-31 12L-33 20L-37 23M-31 22L-32 26M-27 34L-24 28M-10 6L-8 8L-7 14L-8 21M-4 3L-4 10',
      edge,
      0.63,
    )
    line(c, 'M-22 10L-20 15L-16 17L-13 14M-18 11L-18 14', '#fbdd94', 0.72)
  }
  c.restore()
  line(c, 'M-3 -39L1 -39M-3 -35L1 -35M-3 -22L1 -22', '#e5bc7b', 1.2)
  c.restore()
  if (elite) {
    for (let i = 0; i < 6; i++) {
      const t = (clock * 0.63 + i * 0.278) % 1
      const x = -44 + sin(t * 3 + i * 8) * 7 - t * 6
      const y = -24 - i * 9 - t * 27
      oval(c, x, y, 0.75 * sin(t * PI), 1.2 * sin(t * PI), '#c5fcff')
    }
  }
}

function guardHelm(c: Ctx, p: Pose, clock: number) {
  const elite = p.phase > 1
  // Arched sallet with a fluted brow, polished ridge and ventilated bevor.
  fill(
    c,
    'M-18 10L-15 3L-14 -7Q-12 -17 0 -18Q13 -16 15 -7L16 0L13 12L5 18L-6 13L-11 9Z',
    grad(c, -11, -15, 6, 9, steel),
    dark,
    2.3,
  )
  fill(c, 'M-13 -6L-12 -10Q-9 -15 0 -17L-6 -13L-9 -8L-11 -7L-9 0L-13 4Z', '#b4cfe0')
  fill(c, 'M-9 -4L-4 -11L3 -14L1 -9L-4 -8ZM8 -14L13 -11L14 -4L10 -7Z', '#45596c')
  fill(c, 'M-10 -2L0 -5L7 -3L16 -6L18 -2L14 7L9 8L0 7L-8 2Z', '#060c16', dark, 1.5)
  fill(
    c,
    'M-8 1L5 5L10 4L16 0L15 10L9 16L4 18L-6 11Z',
    grad(c, -10, 6, 16, 8, ['#293749', '#748896', '#304553', '#9bb9c8', '#19293b']),
    dark,
    1.35,
  )
  fill(c, 'M-13 -5L-7 -8L5 -9L16 -9L18 -5L9 -1L4 -1L-5 -4L-11 -2Z', grad(c, -1, -10, 0, -1, steel), dark, 1.5)
  line(c, 'M-13 -4L-6 -6L4 -3L10 -3L17 -6M-12 7L-10 2L-9 -3M-5 11L4 16L10 13L14 9', '#d1ab66', 1.32)
  line(c, 'M-13 -9L-10 -13L-3 -16M-4 -7L4 -6M8 6L8 12M-6 3L1 6', '#e1eef4', 1.3)
  line(c, 'M-3 6L-3 9M0 7L0 11M3 8L3 12M12 5L11 10', '#0e1925', 1.4)
  glow(c, 5, 0, elite ? 16 : 10, '#4fc8f6')
  fill(c, 'M-6 -2L5 0L5 2.6L-2 1.8ZM8 0L16 -3L13 1L8 2.5Z', p.hurt > 0.3 ? '#ffffff' : '#cdffff')
  fill(c, 'M-1 -18L3 -19L8 -13L9 -4L8 5L5 7L4 -3L4 -11Z', grad(c, 3, -8, 9, -9, gold), dark, 0.8)
  line(c, 'M2 -17L6 -11L6 -5L7 2', '#f8da94', 0.95)
  if (p.detail) {
    line(
      c,
      'M-9 -9L-5 -14M-7 -10L-4 -13M-10 -3L-12 5M-10 6L-8 8M9 -13L11 -11M10 -12L12 -9M13 -7L16 -6M0 13L4 15M6 9L6 13M13 5L13 8',
      '#b2cad9',
      0.61,
    )
    line(c, 'M-5 -10L-2 -13L1 -14M-9 -6L-6 -7M-9 2L-10 4M3 5L4 8M7 12L5 15', '#293448', 0.68)
    oval(c, -10, -3, 1.9, 1.9, '#694423')
    oval(c, -10.3, -3.6, 1.25, 1.25, '#efd390')
  }
  if (elite) {
    local(c, 0, -17 + 0.65 * sin(clock * 3))
    fill(
      c,
      'M-16 -7L-9 -2L-7 -9L-2 -3L2 -13L7 -4L12 -10L12 -3L17 -6L13 3L6 1L-2 2L-10 6Z',
      grad(c, -3, -9, 0, 6, gold),
      dark,
      1.3,
    )
    line(c, 'M-13 -4L-7 2L-1 -1L7 -1L12 .5L15 -4M2 -10L2 -6', '#fff0ad', 1)
    fill(c, 'M2 -8L6 -4L3 0L0 -4Z', '#a0f8ff', '#14577e', 0.86)
    glow(c, 3, -4, 8, '#5de9ff')
    c.restore()
  }
}

function guardArm(c: Ctx, p: Pose) {
  // Gauntlet, vambrace and overlapping shoulder lames.
  fill(
    c,
    'M-10 6L9 5L6 16L9 21L5 29L7 40L0 46L-9 40L-9 32L-12 20L-8 16Z',
    grad(c, -9, 23, 9, 22, steel),
    dark,
    2,
  )
  fill(c, 'M-10 24L-5 27L4 25L6 35L8 38L5 43L-2 47L-11 43L-8 39Z', grad(c, -9, 32, 8, 35, steel), dark, 1.65)
  line(c, 'M-9 22L-1 25L6 22M-9 36L-1 38L5 36M-9 40L-2 42L7 38', '#c1a06b', 1.43)
  line(c, 'M-7 31L-3 34L1 33M-6 27L-4 31M2 28L3 32', '#c1daea', 1.16)
  fill(c, 'M-11 42L-5 41L-1 44L5 42L9 46L7 50L4 54L-6 53L-10 50Z', grad(c, -7, 40, -9, 53, steel), dark, 1.95)
  line(c, 'M-6 44L-5 50M-2 45L-1 52M2 44L3 50M5 46L6 48', '#182338', 1.4)
  fill(c, 'M-13 3L7 2L11 16L4 21L-9 18L-16 14Z', grad(c, -4, 8, -9, 19, steel), dark, 1.8)
  fill(c, 'M-11 2L-1 -2L11 3L11 12L6 16L-8 13L-16 9Z', grad(c, 2, 0, -4, 13, steel), dark, 1.6)
  line(c, 'M-15 14L-8 17L4 20L9 16M-13 9L-4 12L6 14L10 11', '#d4b776', 1.3)
  fill(
    c,
    'M-18 4L-15 -6L-8 -13L2 -15L11 -13L16 -5L14 7L9 12L0 10L-10 9Z',
    grad(c, -10, -12, 4, 10, steel),
    dark,
    2.2,
  )
  fill(c, 'M-15 3L-13 -5L-6 -11L3 -13L-4 -9L-10 -3L-6 -4L-11 4Z', '#afc6d6')
  fill(c, 'M-8 -2L-2 -8L6 -9L8 -7L1 -5L-1 1L3 4L-5 5Z', '#344962')
  line(c, 'M-16 4L-10 7L1 8L9 10L13 5M-12 -6L-7 -10L1 -12L10 -11', '#e3c688', 1.52)
  line(c, 'M-15 0L-12 -6L-7 -11L0 -13M-2 -4L2 -8L7 -8', '#e5f6fa', 1.38)
  fill(c, 'M-6 2L0 -5L7 -7L10 -2L5 5L0 6Z', grad(c, -6, -2, 9, 4, gold), dark, 1.1)
  fill(c, 'M-3 2L1 -3L6 -4L7 -1L4 3L1 4Z', p.phase > 1 ? '#8fdef0' : '#2e4257', dark, 0.95)
  if (p.detail) {
    line(
      c,
      'M-13 3L-8 -2M-10 4L-7 2M-7 6L-4 5M-9 11L-7 10M-12 14L-8 15M-4 15L-1 16M3 15L4 18M-9 20L-7 22L-3 23M-7 30L-6 34M-6 41L-8 43M-9 47L-7 48',
      '#eefaff',
      0.71,
    )
    line(
      c,
      'M-13 -2L-9 -4L-7 -7M-8 4L-5 0M6 -11L8 -10M-6 12L-3 12M-3 29L0 28M1 36L4 33M-3 9L-6 10',
      '#344c62',
      0.62,
    )
    for (const [x, y] of [
      [-12, 3],
      [-7, 5],
      [8, 6],
      [-8, 14],
      [1, 17],
      [-7, 38],
    ]) {
      oval(c, x, y, 1.14, 1.14, '#47331a')
      oval(c, x - 0.22, y - 0.4, 0.78, 0.78, '#f8db95')
    }
  }
}

// A snarling lion mask in gilt relief. Keep the brows, muzzle and mane
// legible at battlefield scale; picked-out individual locks in the bestiary.
function lion(c: Ctx, p: Pose) {
  const elite = p.phase > 1
  const bronze = grad(c, -7, -13, 9, 12, ['#996536', '#ffdf8a', '#c48838', '#805022', '#4f2d1f'])
  fill(
    c,
    'M-12 -14L-6 -13L-2 -17L3 -14L8 -16L13 -11L11 -7L15 -3L12 -1L14 4L11 3L10 10L7 9L8 14L4 13L1 19L-3 14L-7 16L-7 11L-12 12L-10 6L-14 6L-12 0L-15 -3L-10 -6Z',
    bronze,
    dark,
    1.5,
  )
  fill(
    c,
    'M-11 -13L-7 -10L-9 -7ZM8 -13L11 -11L9 -6ZM-8 -5L-6 2L-8 9L-9 4L-7 .5ZM9 -5L11 2L9 2L8 6L7 2ZM-4 6L1 4L5 7L2 12L-2 12Z',
    '#492618',
  )
  fill(
    c,
    'M-8 -10L-3 -12L1 -10L5 -12L10 -9L8 -4L7 1L5 4L6 8L4 12L0 13L-4 10L-5 6L-8 2L-6 -4Z',
    grad(c, -4, -12, 5, 10, ['#965129', '#f4bd54', '#ffe29b', '#8f511f']),
    '#542f18',
    1.07,
  )
  fill(c, 'M-7 -8L0 -5L-1 -1L-5 -3ZM2 -5L9 -8L7 -3L3 -1ZM-2 0L4 -1L1 3ZM-3 5L1 4L5 5L3 9L0 10Z', '#28151a')
  fill(c, 'M-6 -6L-1 -4L-4 -4ZM3 -4L7 -6L5 -3Z', elite ? '#aafcff' : '#ffeba2')
  fill(c, 'M-6 0L-2 -1L0 2L-1 4L-3 4L-3 7L-5 4ZM4 -1L7 -1L6 4L4 7L4 4L2 3Z', '#f4c265', '#74411e', 0.8)
  line(c, 'M-8 -10L-2 -8L1 -6L6 -9M-2 10L1 11L4 10M-12 -1L-10 -4M-11 9L-8 7M-6 13L-5 9M0 15L1 13', '#ffe5a0', 1)
  if (p.detail) {
    line(
      c,
      'M-10 -6L-11 -10L-8 -9M-6 -12L-3 -14L-2 -12M2 -12L4 -13L7 -12M11 -4L12 -3L10 -1M11 5L9 8M8 3L7 7L8 10M-4 13L-2 15M-8 0L-10 2L-12 4M-9 3L-7 5',
      '#70421c',
      0.68,
    )
    line(
      c,
      'M-12 -13L-9 -12M-6 -11L-3 -12M2 -9L1 -6M7 -12L10 -10M-11 0L-13 4M9 2L8 5M-4 0L-3 1M4 0L3 1M-4 2L-3 3M5 1L5 3M-1 8L0 7L1 8M6 10L6 12',
      '#ffdd8a',
      0.63,
    )
  }
  if (elite) {
    glow(c, 1, -4, 10, '#54cdff')
    line(c, 'M-5 -5L-2 -4M4 -4L7 -5', '#deffff', 1.8)
  }
}

function guardShield(c: Ctx, p: Pose, clock: number) {
  const elite = p.phase > 1
  fill(
    c,
    'M-24 -21L-12 -23L-1 -31L9 -27L20 -26L24 -23L23 -4L19 13L13 23L5 32L-1 35L-14 25Q-24 11 -24 -8Z',
    grad(c, -24, -27, -14, 20, steel),
    dark,
    2.2,
  )
  fill(
    c,
    'M-20 -20L-10 -22L1 -30L10 -26L22 -26L22 -2Q20 21 3 33Q-18 19 -19 0Z',
    grad(c, -18, -24, 17, 28, ['#ffe7a4', '#ac7933', '#d5a55a', '#754b27', '#c59759']),
    dark,
    1.6,
  )
  fill(
    c,
    'M-17 -17L-8 -19L1 -26L8 -23L19 -23L19 -1Q17 18 3 29Q-15 16 -16 1Z',
    grad(c, -17, -14, 21, 3, enamel),
    '#51311d',
    1.5,
  )
  line(c, 'M-22 -17L-21 -1L-17 13M-19 -19L-10 -21L1 -28L8 -25L17 -25M-12 16L-7 23L1 30', '#fbe4a9', 1.3)
  line(
    c,
    'M-13 -15L-6 -17L2 -22L8 -20L16 -20L16 -12M-14 1L-10 12L-3 21L3 25L8 20L13 12M4 16L3 24M4 -20L3 -15',
    elite ? '#6bd7e8' : '#8c704a',
    1,
  )
  if (p.detail) {
    line(
      c,
      'M-23 -20L-22 -15M-22 -12L-21 -4M-17 -18L-10 -20L-7 -22M3 -28L10 -24L21 -25M-16 1Q-14 13 -4 21M0 26L3 28L8 23M18 5L16 12M17 -21L18 -11',
      '#ffe4a0',
      0.79,
    )
    line(
      c,
      'M-17 -9L-15 -12M-16 -7L-15 -9M-11 -16L-8 -18M-12 7L-9 4M-11 9L-8 6M-8 10L-3 6M-7 11L-5 9M-4 18L-3 16M6 23L9 18M12 13L14 8M14 -10L16 -14M14 -5L17 -10',
      '#62758a',
      0.72,
    )
    for (const [x, y] of [
      [-18, -18],
      [-18, -9],
      [-17, 2],
      [-13, 13],
      [-5, 24],
      [3, 30],
      [11, 22],
      [17, 11],
      [20, 1],
      [20, -10],
      [20, -23],
      [10, -24],
      [1, -27],
      [-9, -20],
    ]) {
      oval(c, x, y, 1.07, 1.07, '#4c3118')
      oval(c, x - 0.22, y - 0.38, 0.66, 0.66, '#ffe5ab')
    }
  }
  local(c, 1, -1, -0.04)
  c.scale(0.94, 1.1)
  lion(c, p)
  c.restore()
  if (elite || p.cast > 0.1) {
    const k = 0.6 + 0.3 * sin(clock * 3.2) + p.cast * 0.65
    line(c, 'M-20 -21L-10 -23L0 -31L11 -27L22 -27M23 -19L23 1Q21 20 3 34M-8 25L-14 17L-18 8', '#75e0ef', 1.42)
    glow(c, 1, -28, 6 + k * 2, '#50cdef')
    fill(c, 'M1 -34L5 -28L1 -22L-3 -28Z', '#dcffff', '#95cedb', 1)
    if (p.detail)
      line(
        c,
        'M-16 -13L-12 -9L-15 -6M11 -17L15 -19L13 -14M14 6L17 2L16 -2M0 20L3 23L6 19M-10 12L-8 16L-5 16',
        '#98e9fc',
        1.2,
      )
  }
}

export const guard: Painter = (c, p) => {
  const clock = p.t + p.seed * 6
  const step = sin(p.stride) * p.walk,
    roll = cos(p.stride) * p.walk
  const dy = -cos(2 * p.stride) * p.walk * 1.52 + sin(clock * 2.1) * 0.52
  c.save()
  c.lineCap = c.lineJoin = 'round'
  guardLeg(c, p, false, dy)
  guardLeg(c, p, true, dy)
  local(c, step * 1.3 - p.hurt * 2, dy)
  guardBanner(c, p, clock)
  fill(c, 'M-7 -72L17 -73L29 -65L31 -55L23 -44L12 -45L-9 -52Z', grad(c, 14, -72, 9, -52, steel), dark, 2.1)
  line(c, 'M12 -71L20 -69L26 -63M17 -54L27 -56', '#d5b276', 1.4)
  fill(
    c,
    'M-17 -73L12 -72L22 -64L20 -48L16 -43L19 -30L11 -23L2 -22L-7 -19L-22 -30L-20 -40L-24 -53Z',
    grad(c, -15, -67, 16, -43, steel),
    dark,
    2.1,
  )
  fill(c, 'M-13 -65L-6 -57L8 -53L20 -62L16 -52L8 -48L-1 -51L-10 -56Z', '#1d2b40', dark, 1.3)
  fill(c, 'M-18 -44L2 -48L18 -46L18 -40L-3 -37L-21 -39Z', '#57372c', dark, 1.6)
  line(c, 'M-19 -40L-5 -40L9 -43M-12 -60L-4 -55L6 -52L17 -59', '#dbb26e', 1.4)
  fill(c, 'M-5 -47L5 -48L6 -40L-4 -39Z', grad(c, -5, -47, 3, -42, gold), dark, 0.95)
  fill(c, 'M-2 -45L3 -46L3 -42L-2 -42Z', '#412e24')
  local(c, -6, -39, 0.061 * step)
  fill(c, 'M-13 1L9 1L11 12L5 17L-3 16L-6 20L-10 16L-16 14Z', grad(c, -17, 5, 4, 10, enamel), dark, 1.8)
  fill(c, 'M-15 0L-2 1L7 0L6 14L-2 15L-13 11L-17 9Z', grad(c, -14, 1, 5, 7, steel), dark, 1.6)
  line(c, 'M-14 3L-4 7L6 7M-16 7L-5 11L6 11', dark, 1.25)
  line(c, 'M-14 9L-2 14L6 13M-12 2L-3 5L6 5', '#c6a066', 1.13)
  c.restore()
  fill(c, 'M-18 -65L-14 -75L6 -79L16 -75L17 -67L9 -61L0 -60Z', grad(c, -7, -78, 0, -60, steel), dark, 1.9)
  line(c, 'M-16 -68L-5 -64L5 -63L13 -68', '#e2c47e', 1.5)
  local(c, 3 + roll * 0.65, -81 + 0.47 * sin(clock * 2.1 + 0.4), 0.065 + 0.038 * roll - 0.14 * p.cast)
  guardHelm(c, p, clock)
  c.restore()
  local(c, -19, -62, -0.09 - 0.23 * step + 0.03 * sin(clock * 2.1))
  c.scale(1, 0.83)
  guardArm(c, p)
  c.restore()
  local(c, 21 + step * 2.4 + p.cast * 3, -43 - p.cast * 9 + roll * 1.26, 0.04 - 0.055 * step + 0.055 * p.cast)
  c.scale(0.97 + 0.026 * step + 0.055 * p.cast, 0.96)
  guardShield(c, p, clock)
  c.restore()
  c.restore()
  c.restore()
}
