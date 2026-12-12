import type { Painter, Pose } from './contract'

// Late procession. All geometry is in the local space of a 100-unit miniature.
// Cache only the fixed engravings. Cloth motion and joint angles stay independent of the path cache.
type C = CanvasRenderingContext2D
type Ink = string | CanvasGradient
const { sin, cos, PI, max, min, atan2, acos, hypot } = Math
const tau = PI * 2
const black = '#090913'
const bronze = '#7d5128'
const gilt = '#e2b569'
const ice = '#dfedff'
const paths = new Map<string, Path2D>()
function mark(c: C, d: string, fill: Ink | null, edge?: Ink, w = 1) {
  let path = paths.get(d)
  if (!path) {
    path = new Path2D(d)
    paths.set(d, path)
  }
  if (fill) {
    c.fillStyle = fill
    c.fill(path)
  }
  if (edge) {
    c.strokeStyle = edge
    c.lineWidth = w
    c.stroke(path)
  }
  return path
}
function line(c: C, d: string, color: Ink, w = 1) {
  mark(c, d, null, color, w)
}
function tint(c: C, x: number, y: number, u: number, v: number, a: string, b: string, d: string, e?: string) {
  const g = c.createLinearGradient(x, y, u, v)
  g.addColorStop(0, a)
  g.addColorStop(e ? 0.32 : 0.53, b)
  g.addColorStop(e ? 0.64 : 1, d)
  if (e) g.addColorStop(1, e)
  return g
}
function local(c: C, x: number, y: number, a = 0, sx = 1, sy = sx) {
  c.save()
  c.translate(x, y)
  if (a) c.rotate(a)
  if (sx !== 1 || sy !== 1) c.scale(sx, sy)
}
function oval(c: C, x: number, y: number, rx: number, ry: number, fill: Ink | null, edge?: Ink, w = 1) {
  c.beginPath()
  c.ellipse(x, y, rx, ry, 0, 0, tau)
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
  if (edge) {
    c.strokeStyle = edge
    c.lineWidth = w
    c.stroke()
  }
}
function aura(c: C, x: number, y: number, r: number, color: string, a = 1, ratio = 1) {
  c.save()
  c.globalAlpha *= min(1, a)
  c.translate(x, y)
  if (ratio !== 1) c.scale(1, ratio)
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r)
  g.addColorStop(0, color)
  g.addColorStop(1, color + '00')
  c.fillStyle = g
  c.fillRect(-r, -r, 2 * r, 2 * r)
  c.restore()
}
function glint(c: C, x: number, y: number, r: number, color: string) {
  local(c, x, y, 0, r)
  mark(
    c,
    'M-1 0C-.05 -.03 -.03 -.05 0 -1C.03 -.05 .05 -.03 1 0C.05 .03 .03 .05 0 1C-.03 .05 -.05 .03 -1 0',
    color,
  )
  c.restore()
}
function motes(c: C, time: number, count: number, width: number, y0: number, rise: number, fill: string) {
  c.save()
  c.fillStyle = fill
  const alpha = c.globalAlpha
  for (let i = 0; i < count; i++) {
    const d = (time * (0.31 + 0.073 * (i % 5)) + i * 0.618) % 1
    const x = width * sin(i * 42.6 + time * 0.32) * (0.8 + 0.2 * sin(i)) - d * 6
    const y = y0 - d * rise
    const size = 0.32 + 0.3 * (i % 3)
    c.globalAlpha = alpha * sin(d * PI)
    c.fillRect(x, y, size, size * 2.4)
  }
  c.restore()
}
function setup(c: C) {
  c.lineJoin = 'round'
  c.lineCap = 'round'
}

// A planted foot travels backwards at constant speed. Two equal links solve the
// knee from the ankle. Keep the sole flat during stance and lift the heel first.
function leg(
  c: C,
  p: Pose,
  far: boolean,
  hipX: number,
  hipY: number,
  splay: number,
  reach: number,
  lift: number,
  length: number,
  stone: boolean,
) {
  const angle = p.stride + (far ? PI : 0)
  const f = (((angle / tau) % 1) + 1) % 1
  const q = f < 0.5 ? 1 - 4 * f : cos(tau * (1 - f))
  const air = max(0, -sin(angle)) * p.walk
  const x = (far ? 1 : -1) * splay * (1 - 0.7 * p.walk) + reach * p.walk * q
  const y = (far ? -7 : -4.8) - air * lift
  const dx = x - hipX,
    dy = y - hipY
  const dist = hypot(dx, dy),
    a = atan2(-dx, dy)
  const k = acos(min(1, dist / (length * 2)))
  const scale = max(length, dist * 0.5) / 16
  const upper = a - k,
    lower = a + k
  local(c, hipX, hipY, upper, 1, scale)
  if (stone) {
    mark(c, 'M-7 -5L5 -6 9 2 6 14 2 20 -6 15 -10 3Z', far ? '#1e1724' : '#2b2838', black, 1.7)
    mark(c, 'M-7 -4L4 -1 0 4 -4 13 -9 3Z', far ? '#343042' : '#454759')
    mark(c, 'M-9 5L-5 7 -4 12 -1 16 -5 14 -6 8Z', '#ff562b')
  } else {
    mark(c, 'M-5 -3Q0 -7 5 -2L5 14 2 19 -4 18 -5 10Z', '#151321', black, 1.2)
    mark(c, 'M-3 -2L4 -3 4 11 1 14 -3 13Z', far ? '#554033' : '#67606a', black, 1.1)
    line(c, 'M-2 5L2 7 4 5M-2 10L1 11 4 9', '#b98949', 0.8)
  }
  c.restore()
  local(c, hipX - sin(upper) * scale * 16, hipY + cos(upper) * scale * 16, lower, 1, scale)
  if (stone) {
    mark(c, 'M-8 -4L2 -7 9 -3 7 7 4 15 -5 17 -8 12Z', far ? '#181522' : '#252234', black, 1.8)
    mark(c, 'M-8 -4L2 -7 9 -3 3 -1 -4 7Z', far ? '#413849' : '#626579')
    mark(c, 'M-4 7L3 -1 0 11 -4 13Z', '#393747')
    mark(c, 'M-8 9L-4 6 0 8 4 6 7 2 5 7 1 10 -4 8Z', '#f65021')
    if (p.detail) line(c, 'M-7 -4L2 -6 6 -4M-5 9L-3 14 0 13M-4 6L2 0', '#afaeb4', 0.75)
  } else {
    mark(
      c,
      'M-5 -3L3 -6 6 -2 5 5 2 15 -3 17 -5 10Z',
      tint(c, -5, 0, 5, 0, '#312835', '#716963', '#1d1921', '#523b2e'),
      black,
      1.3,
    )
    mark(c, 'M-6 -4L-1 -7 5 -6 6 -1 1 5 -5 2Z', far ? '#6d4d34' : bronze, black, 1.2)
    mark(c, 'M-5 -4L-1 -6 4 -5 -1 -3 1 4Z', far ? '#b4955d' : '#ead293')
    line(c, 'M-4 1L1 4 4 2M0 5L-1 12M-3 12L0 14 2 12', '#b89d65', 0.9)
  }
  c.restore()
  local(c, x, y, air * (0.17 - 0.54 * cos(angle)))
  if (stone) {
    mark(c, 'M-7 -5L1 -5 9 -2 14 3 12 5 -7 5 -9 2Z', '#221e2c', black, 1.6)
    mark(c, 'M-7 -4L0 -5 8 -2 1 -1 -1 3 -6 3Z', far ? '#3d3341' : '#4a4b60')
    line(c, 'M12 3L8 0 5 0 6 4M1 -1L0 4', black, 1.4)
  } else {
    mark(c, 'M-4 -4L3 -4 5 0Q8 2 12 2L10 5 -4 5 -5 2Z', '#29232b', black, 1.4)
    line(c, 'M-4 -2L0 0 4 -1M1 4L5 1M5 4L8 2 11 2', far ? '#a98148' : '#d4b674', 1)
  }
  c.restore()
}

// A walking fault line. The molten layer under the basalt shows through the
// opening seam, then separates into two jagged shelves as health burns away.
function basaltArm(c: C, p: Pose, far: boolean, heat: string) {
  const swing = p.walk * cos(p.stride) * (far ? -1 : 1)
  const rock = far ? '#2b2634' : '#39384b'
  const light = far ? '#4f4656' : '#6e7287'
  const edge = far ? '#837483' : '#bbc6d1'
  local(
    c,
    far ? 22 : -21,
    far ? -64 : -65,
    (far ? -0.1 : 0.18) + 0.29 * swing - p.cast * (far ? 0.42 : 0.39),
    far ? 0.82 : 1,
  )
  mark(c, 'M-12 -4L1 -12 11 -6 13 3 9 16 6 24 -7 25 -11 18 -15 5Z', '#1c1725', black, 2.3)
  mark(c, 'M-13 2L-5 -6 2 0 2 10 -6 16 -10 13Z', rock)
  mark(c, 'M-13 2L-7 -8 -2 -5 -5 0 -4 8 -9 0Z', light)
  mark(c, 'M-11 13L-5 15 0 11 6 13 9 9 7 15 4 16 0 14 -6 19Z', heat)
  local(c, -2, 20, -0.35 + 0.11 * swing - p.cast * 0.22)
  mark(
    c,
    'M-9 -5L-4 -8 1 -3 8 -6 13 1 11 12 14 20 9 28 -4 30 -12 24 -14 11 -17 -2 -13 1Z',
    tint(c, -13, -3, 5, 21, light, rock, '#19121e', '#331a20'),
    black,
    2,
  )
  mark(c, 'M-9 -5L-5 -7 -1 -3 -7 10 -14 4 -8 4ZM6 -4L12 1 5 4 0 11 1 0Z', rock, black, 0.8)
  mark(c, 'M-14 3L-9 4 -6 13 -4 18 -9 16 -12 11Z', light)
  mark(c, 'M-13 10L-7 12 -3 6 0 7 3 0 2 9 -2 9 -7 15 -10 13 -7 19Z', heat)
  mark(c, 'M-2 18L4 13 9 14 11 11 10 16 6 17 2 15Z', '#ff6826')
  mark(
    c,
    'M-10 18L-5 17 -1 23 -4 29 -10 26ZM-4 20L2 18 5 23 3 30 -3 29ZM3 20L9 16 13 21 9 28 4 29Z',
    rock,
    black,
    1.5,
  )
  mark(c, 'M-9 19L-5 18 -1 23 -8 21ZM-3 20L2 19 5 23 -2 23ZM4 20L8 17 12 21 5 22Z', light)
  if (p.detail) {
    mark(
      c,
      'M-4 22L2 25 0 28 -3 26ZM-10 23L-6 24 -5 27 -8 26ZM6 25L9 22 12 22 8 26ZM-12 6L-7 11 -9 11ZM5 4L6 0 11 1ZM6 17L11 14 10 17Z',
      '#03031285',
    )
    line(
      c,
      'M9 10L7 12 8 15 5 17 6 19M-10 -1L-7 1 -6 0 -4 5M3 9L5 9 5 12 8 11M-8 22L-7 24 -8 25M-12 15L-9 13 -6 16 -5 15',
      '#000616ac',
      0.58,
    )
    line(c, 'M-15 0L-10 3 -8 1M-9 -4L-5 -7 -2 -4M1 0L7 -4 10 -1M-10 19L-6 18M-3 20L2 19M5 20L8 17', edge, 0.8)
    line(c, 'M-13 10L-7 13 -4 9M-2 9L0 8 2 3M5 15L9 15', '#ffed91', 0.82)
    mark(c, 'M-3 11L-3 16 -7 18ZM3 6L7 3 5 9ZM9 8L11 5 9 12Z', '#94828a')
  }
  c.restore()
  // Broken basalt columns at the shoulders.
  mark(
    c,
    'M-19 6L-16 -2 -18 -14 -12 -10 -10 -25 -5 -21 -2 -13 5 -19 11 -16 16 -7 13 2 7 9 -4 12Z',
    '#211e2c',
    black,
    2,
  )
  mark(c, 'M-17 4L-14 -1 -16 -12 -11 -8 -9 -21 -6 -20 -6 -3 -2 1 -10 6Z', light)
  mark(c, 'M-8 -19L-5 -13 -3 -2 -7 -3ZM-3 -9L5 -17 12 -11 6 -9 5 -1 -1 4Z', rock)
  mark(c, 'M-13 -6L-5 -3 2 -7 8 -4 12 -9 11 -2 5 1 6 7 3 1 -3 -2 -10 0 -13 -3 -8 5Z', heat)
  mark(c, 'M-11 -7L-10 -25 -7 -21 -9 -11ZM-3 -10L5 -19 11 -16 4 -15Z', edge)
  if (p.detail) {
    mark(
      c,
      'M-6 8L1 3 3 1 -2 9 -10 6ZM-14 -7L-10 -5 -12 0ZM2 -10L6 -16 8 -14 5 -12ZM11 -3L13 -6 15 -7 12 2 7 6Z',
      '#08041c88',
    )
    mark(c, 'M1 -9L5 -12 10 -12 4 -11ZM-9 -19L-5 -11 -7 -12ZM9 6L13 3 9 8 1 10ZM-12 4L-6 2 -11 5Z', '#9291ae82')
    line(
      c,
      'M7 -14L5 -12 6 -10 5 -9 7 -6M-10 -9L-8 -7 -9 -6 -6 -4M1 7L0 5 2 3 0 1 1 -4M-16 -9L-12 -7 -13 -3',
      '#160d21',
      0.61,
    )
    line(c, 'M-16 4L-10 6 -5 4M-15 -11L-13 -6M-1 -6L2 -8 7 -6M10 -8L13 -5', '#cab9ac', 0.82)
    // Twin hound masks, already glowing inside the fault line.
    mark(c, 'M-8 -8L-11 -15 -3 -10 3 -9 9 -15 7 -7 4 -1 4 5 0 9 -5 5 -5 -1Z', '#121123b5', '#1b1924', 0.87)
    mark(c, 'M-8 -6L-2 -4 -2 -1 -6 -3ZM1 -4L7 -7 5 -3 1 -1ZM-4 3L-1 2 3 4 0 7Z', '#ff8337')
    line(c, 'M-6 -5L-3 -3M2 -3L5 -5M-4 4L-1 6 2 5M-9 -11L-6 -7M4 -9L7 -12', '#fff0a5', 0.9)
  }
  c.restore()
}
export const colossus: Painter = (c, p) => {
  setup(c)
  const elite = p.phase > 1,
    t = p.t + 8 * p.seed
  const heat = elite ? '#ffa72c' : '#ff5522'
  const glow = 0.5 + 0.13 * sin(t * 7) + 0.08 * sin(t * 12)
  const bounce = 0.85 * sin(1.7 * t) + p.walk * (1.45 * cos(2 * p.stride) + 0.8)
  const sway = -1.5 * cos(p.stride) * p.walk - p.hurt * 2.6
  const open = (1 - p.health) * 2.4 + p.cast * 1.5
  aura(c, 0, -57 + bounce, 50, '#ed460c', glow * 0.7 + p.cast * 0.32)
  if (elite) {
    for (let i = 0; i < 7; i++) {
      const k = (i - 3) * 0.44 + 0.04 * sin(t * 1.4)
      local(
        c,
        sin(k) * 37 + 3,
        -64 - 36 * cos(k) + 2.6 * sin(t * 2 + i),
        k + 0.17 * sin(t + i),
        0.7 + 0.25 * cos(i * 5),
      )
      mark(c, 'M-4 -4L-1 -9 3 -5 5 2 0 11 -3 3Z', '#231324', '#f67a22', 1.3)
      mark(c, 'M-4 -3L-1 -9 3 -5 0 -5 0 7Z', '#ffb929')
      line(c, 'M-2 -6L-1 -9 2 -6', '#fff5a2', 0.9)
      c.restore()
    }
  }
  motes(c, t, p.detail ? 28 : 11, 40, -41, 66, '#ffb133')
  leg(c, p, true, 6 + sway, -33 + bounce, 12, 12, 8, 15, true)
  leg(c, p, false, -7 + sway, -33 + bounce, 12, 12, 8, 16, true)
  local(c, sway, bounce, 0.024 * sin(p.stride) * p.walk)
  basaltArm(c, p, true, heat)
  mark(
    c,
    'M-13 -28L-20 -44 -29 -69 -18 -87 -6 -85 0 -94 19 -88 30 -76 24 -51 15 -37 11 -30 -5 -26Z',
    tint(c, -24, -77, 11, -25, '#666882', '#2c2230', '#1d1823', '#50262a'),
    black,
    2.8,
  )
  mark(
    c,
    'M-18 -62L-12 -65 -6 -63 0 -69 12 -78 19 -70 23 -60 17 -52 10 -50 11 -38 4 -31 -7 -39 -3 -48Z',
    tint(c, 4, -72, 4, -33, '#e34b0e', '#ffca37', '#ff4513', '#ba2813'),
  )
  mark(
    c,
    'M-13 -41L-2 -36 2 -42 -2 -48 4 -54 8 -50 6 -43 6 -35 -3 -27 -10 -29ZM10 -51L18 -59 17 -47 23 -52 14 -34 9 -35Z',
    '#291e29',
    black,
    1.4,
  )
  mark(c, 'M-10 -75L-2 -69 1 -74 10 -73 4 -65 0 -64 -7 -56 -15 -63Z', '#3e3341', black, 1.3)
  line(c, 'M-10 -58L-4 -53 3 -61 11 -62 12 -56 7 -54 7 -44M4 -32L0 -35', '#fda528', 1.5)
  local(c, open, 0)
  mark(c, 'M15 -76L23 -77 28 -71 28 -62 23 -57 17 -57 14 -60 17 -64Z', '#282233', black, 1.6)
  mark(c, 'M17 -70L25 -73 27 -69 19 -64Z', '#666675')
  c.restore()
  local(c, -open, 0)
  mark(
    c,
    'M-20 -64L-11 -62 -5 -64 2 -67 6 -64 -1 -58 2 -56 -2 -48 -9 -49 -2 -44 -6 -39 -16 -42 -20 -49Z',
    '#262232',
    black,
    1.4,
  )
  mark(c, 'M-14 -60L-6 -63 2 -66 -1 -61 -7 -58ZM-12 -49L-5 -48 -3 -45 -11 -43Z', '#645c67')
  mark(c, 'M-14 -57L-7 -55 -2 -59 -4 -53 -10 -53Z', heat)
  c.restore()
  aura(c, 8, -56, 23 + open, '#ff6820', glow + 0.14)
  mark(c, 'M-3 -53L4 -58 8 -64 13 -59 11 -55 6 -52 6 -40 3 -51Z', elite ? '#fffccc' : '#ffef80')
  if (p.detail) {
    line(
      c,
      'M-17 -32L-13 -33 -11 -31 -7 -32M13 -34L17 -38 16 -44M14 -63L16 -57 20 -56M-6 -77L-1 -81 -2 -84M0 -63L3 -61 0 -59M-10 -47L-9 -44 -7 -45 -6 -42',
      '#100f1c',
      0.86,
    )
    mark(
      c,
      'M16 -56L18 -52 14 -45 15 -50 12 -46ZM13 -53L11 -48 10 -45 10 -50ZM-6 -47L-1 -45 -4 -43 -6 -42 -3 -46ZM22 -58L25 -61 21 -49Z',
      '#900d1480',
    )
    line(c, 'M-14 -47L-5 -47M-11 -41L-7 -39M1 -36L-1 -40 2 -44M11 -48L16 -53M19 -58L24 -59', '#b8a892', 0.78)
    line(c, 'M-6 -63L1 -65 -1 -61 2 -59 -2 -54M17 -56L12 -52 9 -44M1 -33L6 -37', '#ffde6e', 0.8)
  }
  // The head is buried between the raised shelves, offset toward travel.
  local(c, 11 + 0.45 * open, -79 + 0.4 * sin(t * 2.2), 0.04 * sin(t * 1.7) - p.cast * 0.18)
  mark(c, 'M-13 -7L-8 -15 2 -19 11 -15 15 -5 12 5 7 13 -4 12 -12 4Z', '#1c1725', black, 2)
  mark(c, 'M-12 -7L-7 -15 2 -18 9 -15 4 -12 4 -7 -3 -9 -9 -4Z', '#67697c')
  mark(c, 'M-9 -5L-3 -9 3 -7 5 -3 11 -7 13 -3 8 3 -7 4Z', '#0d0a11')
  mark(c, 'M-12 -5L0 -2 5 1 11 -3 14 -4 12 2 6 5 3 9 -2 5 -7 4Z', heat)
  mark(c, 'M-9 -3L-3 -2 3 1 3 3 -5 1ZM6 1L13 -3 11 1 6 3Z', '#ffffa9')
  mark(c, 'M-8 3L-1 5 3 9 6 4 11 3 9 9 4 13 -3 11Z', '#352532')
  line(c, 'M-11 -9L-6 -15 2 -18 7 -16M-8 -6L-2 -8 2 -6M-8 4L-4 6', '#adb2bb', 0.88)
  line(c, 'M1 -17L-1 -12 3 -9 4 -4M-6 7L-3 7 0 11', heat, 1.5)
  aura(c, 3, 1, 21, '#ff4a10', glow * 0.78, 0.44)
  if (p.detail) {
    line(
      c,
      'M-7 -15L-5 -10 -7 -8 -4 -6M-3 -17L1 -13 -2 -11 0 -8M5 -17L7 -15 5 -14 7 -12 12 -11M6 -7L7 -6 6 -5 7 -3M-5 5L-2 8 -3 9 -1 12',
      '#271525',
      0.77,
    )
    mark(c, 'M-11 -7L-6 -13 -5 -9ZM-3 -11L-6 -14 -2 -16ZM9 -14L12 -8 7 -12ZM-5 6L3 10 1 11Z', '#97a1b29e')
    mark(c, 'M-12 -7L-10 -1 -7 6 -12 2ZM5 7L11 4 9 7 5 10Z', '#a42e1e')
    line(c, 'M-6 -11L-8 -10 -8 -6M7 -16L5 -15 6 -14M7 5L5 7 5 10M0 -10L0 -8 2 -7 4 -4', '#fa8b4e', 0.7)
  }
  if (elite || p.cast) glint(c, 8, 1, 6 + p.cast * 7, '#fff5a7')
  c.restore()
  basaltArm(c, p, false, heat)
  if (p.cast || p.hurt) aura(c, 7, -56, 31, '#fff195', min(1, 0.77 * p.cast + 0.5 * p.hurt))
  c.restore()
}

// Processional pendants hang from the travelling reliquaries and move with a
// slight delay. The gold edging and blue steel use the same light throughout.
function pendant(
  c: C,
  x: number,
  y: number,
  a: number,
  length: number,
  size: number,
  color: string,
  detail: boolean,
) {
  local(c, x, y, a)
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(0, length)
  c.strokeStyle = '#bf9052'
  c.lineWidth = 0.7
  c.stroke()
  c.translate(0, length)
  c.scale(size, size)
  if (detail) {
    mark(c, 'M0 -5L1.2 -3 0 -2 -1.2 -3Z', '#ffcc75', '#351c26', 0.5)
    line(c, 'M-2 .4L0 -2 2 .4', '#f4d396', 0.75)
  }
  mark(c, 'M0 -1.7L2.6 1.7 0 7 -2.6 1.7Z', color, '#3c2938', 1.1)
  mark(c, 'M0 -1.4L.35 2 0 5.4 -1.65 1.5Z', '#ffeda6')
  c.restore()
}

// Silvered shards tumble on an inclined orbit. The bright face and tarnished
// reverse have separate engravings. The orbit stays outside the central eye.
function mirrors(c: C, p: Pose, t: number, front: boolean) {
  const elite = p.phase > 1
  const n = elite ? 8 : 6
  const r = 36 + 2.4 * p.cast + 0.7 * sin(t * 2.51)
  for (let i = 0; i < n; i++) {
    const b = (i * tau) / n + t * (elite ? 0.89 : 0.66) + p.cast * 2.6
    const s = sin(b),
      co = cos(b)
    if (s > 0 !== front) continue
    const twist = sin(2.1 * b + i * 1.71 + t * 1.34)
    const z = 0.83 + 0.14 * s + p.cast * 0.12
    local(
      c,
      co * r,
      s * r * 0.8 - 3 * co,
      0.39 * s - co * 0.63 + twist * 0.39,
      z * (0.47 + 0.59 * Math.abs(twist)),
      z,
    )
    mark(
      c,
      'M0 -14Q1 -10 6 -7L7 5Q2 8 0 15Q-2 8 -7 5L-6 -7Q-2 -10 0 -14Z',
      front ? '#794222' : '#423341',
      black,
      1.7,
    )
    mark(
      c,
      'M0 -11Q2 -9 5 -7L6 4Q2 7 0 11Q-2 7 -6 4L-5 -7Z',
      tint(c, -5, -6, 6, 4, '#a0a9c5', ice, '#425471', elite ? '#99f7ff' : '#72c6e7'),
      front ? '#f3c776' : '#c89961',
      1.6,
    )
    if (twist > -0.5 || p.cast > 0.4) {
      mark(c, 'M-4 -5L0 -10 4 -7 -4 3ZM-3 5L4 -4 5 -2 -2 6Z', '#f1faffaf')
      if (p.detail) {
        line(c, 'M4 -7L0 -3 1 -1 -2 2 -1 4 -2 6M1 -1L4 2M0 -3L-2 -4', '#303347', 0.67)
        // The small reflections show a pilgrim taking a step.
        if (twist > 0.48) {
          oval(c, 0.4, -4.25, 1.24, 1.54, '#1f2332')
          mark(c, 'M-1 -3L1 -3 2 0 3 3 -2 3 -1 1 -3 1Z', '#20263b')
          line(c, sin(t * 7) > 0 ? 'M0 2L-2 6M1 2L2 6' : 'M.5 2L0 6M0 3L1 4', '#24233e', 1)
        }
      }
      if (twist > 0.65) glint(c, -4, -5, 6, '#ffffec')
    } else {
      mark(c, 'M0 -9L3 -5 5 3 0 8 -5 3 -3 -5Z', '#263454')
      mark(c, 'M0 -5L3 0 0 5 -3 0Z', '#927048', '#ecd37b', 0.85)
    }
    if (p.detail) line(c, 'M-6 3L-5 -6 -2 -10M0 10L3 6 6 4M0 -12L2 -9', '#ffdf86', 0.75)
    c.restore()
  }
}
function oracleVeil(c: C, p: Pose, t: number) {
  const wind = 0.13 + 0.24 * p.walk + 0.11 * sin(t * 2.44)
  local(c, -2, 10, wind * 0.55, 1, 0.87)
  mark(
    c,
    'M-13 -4C-32 9 -15 25 -31 36Q-19 35 -17 29L-22 40Q-11 38 -8 33L-13 44 0 37Q8 44 14 42L12 36 18 39Q14 32 19 24L21 30C26 14 17 10 14 -4Z',
    tint(c, -24, 10, 20, 2, '#4b5574', '#252039', '#0d0e1c', '#443d58'),
    black,
    1.6,
  )
  mark(
    c,
    'M-12 0C-25 7 -15 22 -28 34Q-19 31 -16 21L-15 25 -9 3ZM-18 37L-14 28 -13 32 -7 11 -7 28ZM15 1L20 12 20 24 16 17 13 32 9 23Z',
    '#34355b',
  )
  mark(
    c,
    'M-17 1Q-21 25 -13 29L-9 23 -6 38 1 43 7 35 9 26 13 29Q20 21 17 -2Z',
    tint(c, -15, 5, 15, 1, '#686d8d', '#474c70', '#121429', '#585579'),
    '#111123',
    1.45,
  )
  mark(c, 'M-12 0L-14 13Q-14 25 -10 23L-6 17 0 35 5 23 12 18 15 0Z', '#161735')
  mark(c, 'M-2 -3Q-6 20 0 31Q6 24 8 3Z', '#222950')
  line(c, 'M-14 2Q-17 18 -13 25L-9 20 -4 35 1 40 6 34 9 22 13 25Q17 18 16 1M-4 0Q-8 22 0 31 8 24 10 2', gilt, 1)
  mark(c, 'M1 7L5 16 0 26 -3 17Z', '#a97d4a', '#f0d483', 1)
  mark(c, 'M1 11L3 16 0 23 -1 16Z', '#adeaff')
  if (p.detail) {
    line(
      c,
      'M-24 32Q-16 20 -18 13M-10 21L-7 12M-14 17L-13 21 -10 16M11 18L13 22 14 15M-4 30L1 36 5 30M-3 9Q-9 16 -1 26',
      '#acb9ce',
      0.68,
    )
    line(c, 'M-13 0Q-9 13 -15 22M6 4L5 13M12 2Q15 12 10 22M-10 28L-11 33 -14 33', '#080c22', 0.75)
    mark(c, 'M-12 8L-11 12 -12 15 -13 11ZM12 8L13 12 11 15 11 11ZM0 32L1 34 2 32 1 30Z', gilt)
  }
  const move = 0.093 * cos(t * 2.8)
  pendant(c, -13, 26, wind * 0.8 + move, 10, 0.78, '#6d99be', p.detail)
  pendant(c, 1, 41, wind * 0.6 + move, 4, 0.87, '#81caef', p.detail)
  pendant(c, 13, 26, wind - move, 10, 0.73, '#7fbada', p.detail)
  c.restore()
}
export const oracle: Painter = (c, p) => {
  setup(c)
  const t = p.t + 4.81 * p.seed
  const elite = p.phase > 1
  const rise = 2.3 * sin(t * 2.5) + 0.75 * cos(p.stride) * p.walk
  local(c, 1 + sin(t * 1.65) - 2 * p.hurt, -57 + rise - p.cast * 3)
  aura(c, 0, 0, 45, elite ? '#42d9ff' : '#6380dd', 0.56 + p.cast * 0.25)
  motes(c, t, p.detail ? 20 : 8, 32, 54, 95, '#ceefff')
  if (p.cast || elite) {
    local(c, 0, 0, 0.18 * cos(t) - 0.2, 1 + p.cast * 0.21)
    c.globalAlpha *= elite ? 0.75 : p.cast
    oval(c, 0, 0, 38, 34, '#7bcaff20', '#b3f8ff', 0.74)
    oval(c, 0, 0, 36, 32, null, '#d6a461', 0.9)
    c.rotate(-t * 0.33)
    line(c, 'M-32 0L23 -22 5 31 -20 -25 32 3 -26 18 4 -32 18 25Z', '#ffdea7a7', 0.79)
    c.restore()
  }
  mirrors(c, p, t, false)
  oracleVeil(c, p, t)
  local(c, 0, 0, 0.05 * sin(t * 1.4) + 0.015)
  mark(
    c,
    'M-12 -17L-9 -29 -5 -25 0 -42 6 -25 10 -31 14 -15 28 -23 21 -9 26 -7 24 9 18 15 21 20 9 19 0 26 -9 19 -21 20 -17 14 -24 7 -27 -7 -22 -12 -30 -24Z',
    tint(c, -21, -25, 16, 11, '#bea386', '#373346', '#181a2b', '#574968'),
    black,
    2.1,
  )
  // Two hollow cusps and a stone finial form the lancet above the eye.
  mark(
    c,
    'M-28 -22Q-8 -10 0 -37Q8 -10 27 -22L15 -11 9 -13 2 -8 -9 -12 -16 -10Z',
    tint(c, -15, -23, 16, -15, '#60422c', '#d2a866', '#eed997', '#704221'),
    black,
    1.5,
  )
  mark(c, 'M-9 -13L0 -31 9 -13 0 -10Z', '#212644', '#fff2b0', 0.9)
  mark(c, 'M0 -28L3 -19 0 -15 -3 -19Z', elite ? '#feff92' : '#92ebff')
  line(
    c,
    'M-25 -8Q-15 -1 -18 11L-11 4Q-7 15 -16 18L-9 17 0 24 11 17 17 18Q10 10 15 5L20 11 23 -5',
    '#be925e',
    1.7,
  )
  mark(
    c,
    'M-24 -9C-8 -21 13 -20 26 -7Q18 15 2 20Q-11 15 -24 -9Z',
    tint(c, -17, -11, 5, 16, '#6f5434', '#edd89b', '#c18731', '#5c321e'),
    '#170e21',
    1.7,
  )
  mark(c, 'M-20 -7Q6 -25 24 -7Q19 11 3 16Q-10 11 -20 -7Z', '#14111b', '#fae5a1', 1.25)
  if (p.detail) {
    line(
      c,
      'M-26 -21L-19 -13 -12 -15M1 -36L7 -18 14 -14 23 -20M-21 -12L-17 -13 -13 -13M-12 8L-6 15 -3 15 2 18 7 15 10 15 17 9M-21 -3L-21 5M21 2L22 6M-1 22L2 20 4 22',
      '#ffecb4',
      0.75,
    )
    line(
      c,
      'M-9 -15L-3 -21M10 -15L4 -21M-16 -9L-11 -9 -9 -13 -6 -10M11 -13L14 -9 19 -9M-8 10L-5 10 3 14 11 9',
      '#51271e',
      0.8,
    )
  }
  local(c, 2.5, 0, 0.046)
  // Blink by lowering the lid. Magic forces the orb fully open.
  const blink = (1 - p.cast) * Math.pow(max(0, cos(t * 1.58)), 180)
  local(c, 0, 0, 0, 1, 1 - 0.93 * blink + 0.14 * p.cast)
  const aperture = mark(
    c,
    'M-20 -5C-3 -17 12 -14 20 -6Q16 10 0 12Q-10 11 -20 -5Z',
    tint(c, 0, -13, 1, 13, '#d67409', '#ffca28', '#fffaa6', '#e3700e'),
    '#55240c',
    1.05,
  )
  c.save()
  c.clip(aperture)
  const gaze = 3.9 + sin(t * 0.93) * 2 + Math.tanh(7 * sin(t * 2.6))
  local(c, gaze, 0.9 * cos(t * 2.7), -0.065)
  oval(c, 0, 0, 10.1, 12.5, '#ce6311', '#fff096', 1.35)
  oval(c, 0, 0, 8.6, 10, '#ffc727', '#94370d', 1)
  if (p.detail) {
    for (let i = 0; i < 21; i++) {
      c.rotate(tau / 21)
      line(c, i % 2 ? 'M0 6L.2 9' : 'M1 7L0 11', i % 3 ? '#ffeb89' : '#91290c', 0.66)
    }
  }
  mark(c, 'M0 -12Q10 -2 -.8 12Q-9 0 0 -12Z', '#12071a', '#673114', 1.1)
  oval(c, -3.4, -5, 2.3, 1.8, '#fffed4')
  oval(c, -0.6, -2.5, 0.8, 0.8, '#ffffec')
  c.restore()
  c.restore()
  mark(c, 'M-20 -5Q-6 -20 15 -12L20 -6Q5 -15 -20 -5Z', '#3d190ed9')
  c.restore()
  line(c, 'M-21 -6Q-5 -17 19 -7M-19 -3Q-5 9 -2 9Q9 11 17 0', '#ffdc69', 0.94)
  c.restore()
  aura(c, 5, -1, 25 + p.cast * 10, '#ffb10c', 0.23 + p.cast * 0.18 + 0.19 * p.hurt, 0.69)
  if (p.cast > 0.08) {
    local(c, 6, -3)
    c.globalAlpha *= p.cast
    glint(c, 0, 0, 13 + 13 * p.cast, '#ffffcb')
    c.restore()
  }
  c.restore()
  mirrors(c, p, t, true)
  c.restore()
}

// A corvid skull above an empty cloak. The feathers and hanging bones lag the
// body when the apparition leans into a blink.
const jade = '#62f7b1'
const mint = '#c9ffe1'
function haunt(c: C, t: number, x: number, y: number, size: number, wind: number, hot: boolean) {
  local(c, x, y, -wind, size, size * (0.84 + 0.19 * sin(4.7 * t)))
  c.transform(1, 0, 0.13 * sin(t * 3.1), 1, 0, 0)
  mark(
    c,
    'M1 1C-5 0 -7 -8 -2 -12Q-5 -6 -2 -6C3 -13 -8 -16 -2 -25C-4 -15 5 -19 3 -11Q8 -12 7 -16Q9 -5 1 1Z',
    hot ? '#2bdda0bb' : '#228b73bc',
  )
  mark(c, 'M0 0C-5 -3 1 -6 0 -10Q2 -9 2 -7L5 -12Q5 -3 0 0Z', hot ? mint : jade)
  c.restore()
}
function rag(c: C, t: number, x: number, y: number, a: number, scale: number, wind: number, detail: boolean) {
  local(c, x, y, a + 0.09 * cos(t * 2.74), scale, scale * (0.94 + 0.067 * cos(t * 2)))
  c.transform(1, 0, -0.09 * cos(t * 3.4) - wind, 1, 0, 0)
  mark(
    c,
    'M-6 -4L6 -6C11 10 -6 19 3 35Q-5 31 -6 27L-8 31Q-10 23 -6 15L-11 20Q-11 14 -6 9Z',
    '#0d1420',
    '#090d18',
    1.25,
  )
  mark(c, 'M-5 0L-1 -1C4 11 -7 17 -4 26L-5 22 -7 25Q-7 18 -4 13L-9 17Q-5 8 -5 0Z', '#284042')
  mark(c, 'M0 33Q-4 23 0 15C-1 24 6 25 3 32L8 27Q7 34 1 38L-7 32 -4 32 -6 26Z', '#33ae80')
  mark(c, 'M-3 32L1 34 2 32 7 28 1 37Z', jade)
  if (detail) {
    line(c, 'M-4 4Q-4 11 -9 16M-5 15Q-7 23 -4 27M2 5Q2 12 0 15M-3 18L-4 15 -2 12', '#62847a', 0.7)
    line(c, 'M-5 24L-7 27 -6 31M0 35L1 36 4 33', mint, 0.68)
  }
  c.restore()
}
function claw(c: C, t: number, open: number, detail: boolean) {
  // Knuckle, phalanx and recurved nail for each finger.
  mark(c, 'M-4 -3L1 -5 5 -1 5 5 3 8 -4 7 -6 4Z', '#a8aa98', black, 1.45)
  mark(c, 'M-4 -2L-2 0 -4 5 -5 4ZM0 -2L2 1 -1 6 -1 2Z', '#ebebcf')
  if (!detail) {
    // At map scale the tips share a curl while the palm still moves freely.
    local(c, 0, 5, -0.11 * sin(t * 2), 1 + 0.26 * open, 0.94)
    mark(
      c,
      'M-5 -1L-3 0 -4 7 -2 11 -5 10 -6 6ZM-3 0L0 0 -1 9 2 14 -2 12 -3 7ZM0 0L3 0 3 8 6 12 2 11 1 7ZM3 0L5 -1 8 6 10 9 6 8 4 5Z',
      '#cfceba',
      '#111523',
      1.05,
    )
    c.restore()
  } else {
    for (let i = 3; i >= 0; i--) {
      const length = i === 0 ? 0.79 : i === 3 ? 0.85 : 1
      const a = i * 0.88 + t * 1.95
      local(c, -3.8 + i * 2.58, 4.2 + sin(i) * 1.3, (0.21 - i * 0.16) * (0.8 + open) + 0.08 * sin(a), length)
      mark(c, 'M-1.6 -1L1.4 0 .4 5 1.4 6 0 8 -1.6 6 -1 4Z', '#d2d2b7', '#090e18', 1.07)
      local(c, 0, 6, -0.33 - 0.17 * cos(a) + open * 0.38)
      mark(c, 'M-1.4 0L1.2 -1 .6 5 4.8 9Q.2 8 -1.4 5Z', '#adb9a7', '#121421', 1)
      line(c, 'M-1 0L0 4 2 7M-1 -.5L1 -.6', '#edf5d8', 0.6)
      c.restore()
      c.restore()
    }
  }
  mark(c, 'M3 -1Q10 -1 9 2L8 5 10 8 7 6 6 3 3 2Z', '#bbbea7', black, 1)
  if (detail) line(c, 'M4 0L7 1 7 4M-2 1L0 4M3 2L2 5', '#fcf2ce', 0.65)
}
function reaperArm(c: C, p: Pose, far: boolean, t: number) {
  const pulse = 0.095 * sin(t * 1.8) + 0.17 * cos(p.stride) * p.walk
  local(
    c,
    far ? 7 : -11,
    far ? -57 : -61,
    far ? -0.62 - pulse - 0.43 * p.cast : 0.42 + pulse - 0.62 * p.cast,
    far ? 0.81 : 1,
  )
  mark(
    c,
    'M-7 -4L4 -1 8 13 3 22 7 26 1 25 -2 28 -4 24 -7 30 -9 19 -13 21Q-9 15 -7 -4Z',
    far ? '#101520' : '#182834',
    black,
    1.6,
  )
  mark(c, 'M-6 2L0 4 -4 20 -6 15 -10 19 -7 11Z', '#3e5b5c')
  mark(c, 'M1 6L5 16 1 23 -1 17Z', '#070e18')
  line(c, 'M-6 9L-1 11 5 9M-6 11L-1 13 5 11', bronze, 1)
  if (p.detail) line(c, 'M-6 9L-1 11 2 10M-8 17L-8 20 -7 23M-3 13L-4 18 -2 20', '#b6b989', 0.7)
  local(c, 0, 21, far ? -1.15 + 0.22 * sin(t * 2.2) + 0.22 * p.cast : -0.86 + pulse * 0.53 - 0.28 * p.cast)
  mark(c, 'M-4 -2L3 -3 3 2 1 13 3 15 1 17 -3 16 -2 12 -5 2Z', far ? '#8a9b91' : '#bcc8ac', black, 1.6)
  mark(c, 'M-1 1Q1 8 -1 14L-2 6Z', '#24333b')
  line(c, 'M-4 0L-2 8M2 2L0 12', '#dbe7be', 0.78)
  mark(c, 'M-5 11L3 10 4 14 -3 16Z', '#997345', '#171924', 1.1)
  line(c, 'M-4 12L3 11', '#ecd693', 0.75)
  local(c, 0, 17, far ? 0.56 - 0.24 * p.cast : 0.06 + 0.29 * cos(t * 1.57) - p.cast * 0.7)
  claw(c, t + (far ? 3 : 0), 0.16 + 0.58 * p.cast, p.detail)
  if (p.cast) aura(c, 1, 8, 15, jade, 0.58 * p.cast)
  c.restore()
  c.restore()
  c.restore()
}
function beak(c: C, p: Pose, t: number) {
  const elite = p.phase > 1
  // Hood wraps the rear and brow but leaves the beak completely unobstructed.
  mark(
    c,
    'M-18 13Q-24 0 -16 -13C-12 -22 8 -21 12 -14L13 -9 7 9 -3 13 -15 21Z',
    tint(c, -16, -14, 3, 10, '#576b70', '#263340', '#111c27', '#09101b'),
    black,
    1.8,
  )
  mark(c, 'M-21 -8L-11 -15 -3 -12 -15 -8 -19 2ZM-15 2L-5 -5 -11 9 -18 13Z', '#334752')
  if (elite) {
    mark(
      c,
      'M-16 -8Q-17 -14 -25 -22L-16 -17 -11 -10 -10 -17 -16 -22 -11 -20 -10 -27 -7 -19 -3 -15 5 -23 2 -16 9 -17 14 -23 13 -17 9 -13 8 -7Z',
      '#143632',
      jade,
      1.2,
    )
    mark(
      c,
      'M-22 -19L-14 -14 -10 -9 -16 -13ZM-10 -25L-6 -19 -3 -18 -6 -14ZM6 -17L11 -19 8 -13 3 -11Z',
      '#caffbe',
    )
    line(c, 'M-5 -14L-1 -20 -2 -24M9 -17L15 -18 17 -16M-14 -13L-20 -14 -24 -16', mint, 0.86)
    aura(c, -5, -16, 16, '#33dc81', 0.43)
  }
  local(c, -2, 4, 0.11 * (1 + sin(t * 2.74)) + 0.29 * p.cast)
  mark(c, 'M-4 -4Q14 1 24 6Q12 6 8 5L4 7 0 5 -4 6 -8 3Z', '#938e7d', black, 1.45)
  line(c, 'M-2 2L7 4 20 5', '#dae0c6', 1)
  c.restore()
  mark(
    c,
    'M-11 -3Q-12 -16 2 -15Q10 -15 13 -6Q29 -2 28 13C20 3 12 5 7 3L1 8 -5 6 -7 2 -13 4Z',
    tint(c, 0, -14, 1, 9, '#fffada', '#dad7b8', '#a2a797', '#615854'),
    black,
    1.85,
  )
  mark(c, 'M-10 -2Q-8 -10 0 -10Q8 -9 8 -4L5 2 -2 5 -7 3ZM12 -3Q19 -1 21 3L14 0 11 -1Z', '#0b131e')
  mark(c, 'M-8 -1L-3 -5 5 -6Q2 1 -4 2Z', '#129578')
  mark(c, 'M-6 0L-2 -4 4 -4Q-1 1 -6 0Z', mint)
  mark(c, 'M-10 -6L-7 -12Q0 -17 8 -12L-1 -13 -4 -10 1 -11 -5 -9ZM10 -5Q21 -4 26 6L23 3 18 -1Z', '#fbf7da')
  mark(c, 'M7 -1L10 1 8 4 4 5ZM-10 0L-11 6 -16 10 -11 2Z', '#625a54')
  line(c, 'M-7 -7Q-2 -11 7 -8M2 6L6 3M10 -4Q20 -3 25 5', '#f7ebbf', 1)
  if (p.detail) {
    line(
      c,
      'M6 -13L2 -12 4 -10 3 -8M8 -8L10 -5 9 -2M-8 -11L-6 -11 -7 -8M15 0L21 3 24 6M-5 3L0 4 -1 6 2 7M11 1L9 2 12 3',
      '#5a5a55',
      0.65,
    )
    line(c, 'M-12 -5L-9 -12 -4 -14M1 -10L6 -9M13 -4L19 -2 23 1M-6 2L-2 3 2 2M0 5L2 4', '#fffadf', 0.65)
    line(c, 'M-18 -9Q-14 -17 -3 -18M-17 1L-13 -6 -8 -10M-18 5L-14 3 -16 8', '#a9bec1', 0.79)
  }
  aura(c, -1, -2, 12, '#3bff9a', 0.56 + 0.13 * sin(t * 7) + 0.24 * p.cast)
  glint(c, 0, -3, 4 + p.cast * 6, '#edffdd')
  if (p.cast || elite) line(c, 'M-2 -2Q-11 -5 -17 5Q-16 -2 -25 -1', jade, 1.2)
}
export const reaper: Painter = (c, p) => {
  setup(c)
  const t = p.t + 5.13 * p.seed
  const elite = p.phase > 1
  const wind = p.walk * 0.14 + 0.18 * p.cast
  const sway = 0.075 * sin(p.stride) * p.walk + 0.049 * sin(t * 1.96)
  const bob = 2 * sin(t * 2) - p.cast * 2 + p.walk * 1.24 * sin(p.stride)
  aura(c, -7, -47, 42, '#18b385', 0.23 + p.cast * 0.37)
  if (p.cast > 0) {
    for (let i = 1; i <= 3; i++) {
      local(c, -8.7 * p.cast * i, bob + 1.66 * sin(i + t * 7), -0.022 * i, 0.95, 0.98)
      c.globalAlpha *= p.cast * (0.38 - 0.073 * i)
      mark(
        c,
        'M-4 -91Q12 -104 21 -83Q31 -79 33 -67L16 -73 2 -64Q11 -52 6 -44Q-6 -19 -12 -11L-13 -21Q-16 -11 -23 -7C-28 -20 -10 -32 -23 -43L-33 -36 -25 -51 -39 -48 -27 -59 -33 -59 -28 -64 -36 -74 -10 -77Q-11 -86 -4 -91Z',
        jade,
        mint,
        1.15,
      )
      mark(
        c,
        'M-4 -78Q2 -88 14 -82Q7 -72 -4 -78ZM-29 -70L-16 -69 -21 -65ZM-23 -57L-13 -61 -21 -53ZM-21 -12L-17 -21 -18 -14Z',
        mint,
      )
      if (p.detail)
        line(
          c,
          'M-17 -33Q-28 -21 -23 -16M-32 -52L-17 -59M-22 -62L-29 -61M-8 -82Q-6 -89 2 -91M-9 -87L-19 -82 -24 -81',
          mint,
          0.92,
        )
      c.restore()
    }
  }
  local(c, -0.6 + p.walk * sin(p.stride) - 2 * p.hurt, bob, 0.04 * p.cast)
  motes(c, t, p.detail ? 25 : 9, 29, -7, 86, jade)
  for (let i = 0; i < 4; i++) {
    haunt(c, t + i * 6.7, -14 + 6 * i, -59 + 1.5 * i, 0.95 + 0.13 * sin(i), 0.72 - 0.15 * i + wind, elite)
  }
  reaperArm(c, p, true, t)
  local(c, -4, -59, 0.08 + sway * 0.62)
  rag(c, t + 5, -7, 7, 0.29, 1.33, wind, p.detail)
  rag(c, t + 2.4, 6, 12, -0.21, 1.09, wind, p.detail)
  rag(c, t, 3, 14, 0.079, 1.17, wind, p.detail)
  mark(
    c,
    'M-14 -6Q-6 -16 7 -11L16 -6 12 8 6 15 15 31 16 40 6 33 4 39 -5 28 -17 35 -13 20 -26 26 -20 10Z',
    tint(c, -15, 5, 11, 12, '#54666b', '#243341', '#0a0f1b', '#1d333e'),
    black,
    1.7,
  )
  mark(c, 'M-13 3Q-2 10 13 -1L11 7 5 15 9 22 -3 27 -10 20 -21 23 -13 14Z', '#0d1420')
  mark(c, 'M-12 -3Q-8 3 10 1L2 6 -8 4ZM-10 6Q1 10 9 5L3 11 -6 10ZM-6 12L4 13 -1 16 -7 15Z', '#7b8a80')
  mark(c, 'M-14 14L-4 18 2 16 9 15 5 19 12 28 5 25 1 31 -2 26 -13 29 -6 23 -14 25Z', '#293445')
  line(c, 'M-11 15L-4 20 4 18 7 15M-14 20L-5 23 5 20', bronze, 1.35)
  if (p.detail) {
    line(c, 'M-12 -3Q-4 2 5 2M-9 6L-3 8 7 6M-5 12L1 13M-10 16L-4 20 2 18M-3 28L-1 31 2 25', '#b9cbb6', 0.8)
    line(c, 'M-24 23L-14 8M-5 25L-12 30M10 28L14 37 6 31M8 16L10 21', '#669a89', 0.75)
  }
  local(c, -1, 21, 0.29 + 0.21 * sin(t * 2.5))
  line(c, 'M0 0V7', gilt, 0.8)
  mark(c, 'M-2 8Q0 5 2 8L3 12 5 14 -5 14 -3 12Z', '#8d693b', '#151723', 1.25)
  line(c, 'M-2 11L-1 8 1 8M-4 13L4 13', '#ebd692', 0.83)
  oval(c, -0.7 * sin(t * 2.5), 15, 1.35, 1.18, jade)
  c.restore()
  pendant(c, 2, 20, 0.04 + 0.14 * cos(t * 2.5), 8, 0.65, '#3e9776', p.detail)
  c.restore()
  reaperArm(c, p, false, t)
  // Layered gorget of black pinions.
  local(c, -6, -63, sway)
  mark(
    c,
    'M-31 -14L-14 -14 -8 -22 8 -21 19 -13 24 -5 15 8 8 3 -3 12 -4 7 -13 16 -12 10 -27 13 -22 6 -35 10 -22 -2 -31 -2 -23 -5Z',
    '#0c1822',
    black,
    1.8,
  )
  mark(
    c,
    'M-29 -12L-13 -11 -9 -17 6 -18 -2 -12 -9 -7 -19 -5ZM-28 7L-18 -3 -8 -5 -19 4 -13 3 -22 9ZM-9 8L0 -4 6 -3 -4 5Z',
    '#34545a',
  )
  line(c, 'M-26 -11L-16 -8 -9 -8M-26 6L-18 0 -13 -1M-16 5L-8 2 -10 9M9 3L13 6 17 2', '#8baca0', 0.94)
  if (elite) {
    haunt(c, t, -5, -4, 1.1, 1.32, true)
    haunt(c, t + 4, -11, 2, 0.8, 1.23, true)
    mark(c, 'M-21 -1L-12 -5 -8 -3 -14 2ZM-14 6L-7 0 -3 1 -9 7Z', jade)
  }
  line(c, 'M-13 -11Q-4 6 10 0L15 -1', gilt, 1.1)
  pendant(c, 8, 0, 0.2 + 0.16 * sin(t * 2.8), 3, 0.97, jade, p.detail)
  c.restore()
  local(c, 9 + 1.6 * p.cast, -77 + 1.1 * sin(t * 2.42), sway * 0.8 - p.cast * 0.18)
  beak(c, p, t)
  if (p.hurt) aura(c, 0, 1, 18, mint, 0.5 * p.hurt)
  c.restore()
  c.restore()
}

// The last prince. His principal colours are oxidised, nearly black gold and
// cochineal. A brocaded mantle hangs freely from the pauldron, with delayed
// movement at the hem so it catches the wind before the next footfall.
function mantle(c: C, p: Pose, t: number) {
  const elastic = 0.064 * sin(t * 3.13) + p.walk * cos(p.stride - 1.53) * 0.075
  const billow = sin(t * 3.12) * 0.065 + 0.16 * p.walk + 0.11 * p.cast
  const elite = p.phase > 1
  local(c, -8, -69, 0.04 + 0.22 * elastic, 0.86, 1)
  c.transform(1, 0, -0.35 * billow, 0.93 + 0.48 * elastic, 0, 0)
  mark(
    c,
    'M-3 -1C-11 0 -18 13 -20 31C-22 40 -32 49 -35 58L-27 56 -32 62 -22 60 -24 65 -9 63 2 67 15 64 18 68 19 62 26 61 24 55Q19 37 19 25L16 -2Z',
    tint(c, -33, 38, 22, 43, '#aa2731', '#5b1021', '#2a0a18', '#480821'),
    black,
    2,
  )
  mark(c, 'M8 5L18 6 19 29Q20 47 25 59L20 59 16 49 18 61 11 62Q3 45 8 5Z', '#2c111b')
  line(c, 'M-26 57Q-8 56 1 62L13 59 18 61 22 58M-29 60L-22 58 -19 61M-33 56L-27 51', '#795033', 0.97)
  local(c, 1, 1, 0.69 * elastic)
  mark(
    c,
    'M-7 2C-18 17 -16 35 -28 46L-38 61Q-32 58 -25 59L-29 65 -15 61 -17 65Q-2 64 6 53L3 41 2 47 -1 36 4 25 1 3Z',
    tint(c, -27, 21, 3, 32, elite ? '#fb5934' : '#dd3836', '#841427', '#40101e', '#9d1c24'),
    '#240b15',
    1.5,
  )
  mark(
    c,
    'M-6 7Q-12 15 -17 31Q-19 42 -27 47L-34 57 -24 52 -26 58Q-13 51 -11 35ZM-10 44Q-9 58 -20 61L-12 60 -9 56Q-4 51 -6 33Z',
    elite ? '#df2925' : '#ab2028',
  )
  mark(c, 'M-1 6Q1 23 -6 37L-11 57 -7 54 -6 57 0 52 2 47 -1 39 -3 44 -1 26Z', '#360d1dc7')
  line(
    c,
    'M-35 58L-29 52Q-24 57 -18 54L-20 58Q-13 56 -9 53M-15 61Q-6 59 2 52M-23 49Q-16 45 -14 37',
    '#c18646',
    1.22,
  )
  if (p.detail) {
    line(
      c,
      'M-34 57L-25 46Q-18 40 -15 29M-22 54L-18 53 -19 57 -16 56M-9 59Q-1 56 1 53M-14 40L-13 34',
      '#ffc089',
      0.75,
    )
    line(
      c,
      'M-30 52L-26 51 -24 54 -22 50Q-17 50 -15 45M-14 51L-10 47 -12 54M-21 47Q-15 45 -15 40',
      '#cd6841',
      0.79,
    )
    mark(c, 'M-18 36L-16 26 -18 40ZM-30 55L-23 45 -24 48ZM-16 54Q-12 43 -13 38L-10 35 -12 49Z', '#ec4244')
  }
  c.restore()
  c.restore()
}
function blessing(c: C, p: Pose, t: number) {
  const swing = sin(t * 1.57) * 0.051 + cos(p.stride) * p.walk * 0.14
  local(c, 10, -63, -0.38 + swing * 0.66 - p.cast * 0.33, 0.91)
  mark(c, 'M-6 -3L7 -5 10 5 7 11 6 20 -2 23 -6 16 -8 3Z', '#443130', black, 1.8)
  mark(c, 'M-5 -3Q1 -10 8 -6L11 1 8 6 -2 8ZM-3 10L7 7 7 11 -1 15Z', '#8e6437', black, 1.24)
  line(c, 'M1 -6L7 -5 10 1M-2 6L7 4M-2 11L7 8', '#d2ad63', 0.98)
  local(c, 1, 18, -1.32 - swing * 0.6 - 0.43 * p.cast)
  mark(
    c,
    'M-5 -1L0 -5 5 -4 5 9 2 16 -3 16 -6 7Z',
    tint(c, -6, 2, 6, 2, '#c5ad70', '#9b713a', '#362522', '#624125'),
    black,
    1.5,
  )
  line(c, 'M-4 0L0 -2 4 -2M-3 2L-2 11 1 14 4 9M-2 9L1 11 4 7', '#dbb871', 1.1)
  local(c, -0.5, 15, -0.12 + 0.46 * p.cast, -1, 1)
  mark(c, 'M-5 -1Q-7 4 -11 5L-9 7 -5 6 -4 10 -8 14 -6 16 -2 14 0 11 3 6 3 1Z', '#826042', black, 1.29)
  mark(c, 'M-4 3L-2 9 2 7 -1 13 -5 16 -9 15 -5 17 0 15 3 11 4 5 2 2Z', '#b48b49', black, 1.18)
  line(c, 'M-4 2L-9 5M-4 7L-4 11 -7 14M2 7L0 13 -4 15M-3 0L3 2', '#f7d689', 1)
  c.restore()
  // The sigil always stands upright, even when the arm lifts.
  c.translate(17.5 - p.cast + 0.85 * sin(t * 3.2), 21 + 13.5 * p.cast)
  c.rotate(1.7 + 0.76 * p.cast - 0.06 * swing)
  const cast = p.cast
  const radius = 4 + 0.44 * sin(t * 5.2) + 3 * cast
  aura(c, 0, 0, 15 + 8 * cast, '#ff3421', 0.68 + 0.23 * cast)
  local(c, 0, 0, -t * 1.19, radius / 5)
  oval(c, 0, 0, 5, 5, '#d01f26', '#ffc467', 1)
  mark(c, 'M-8 0L-2 -2 0 -9 2 -2 8 0 2 2 0 9 -2 2Z', '#fff9be', '#fcc649', 0.8)
  if (p.cast > 0.05 || p.phase > 1) {
    oval(c, 0, 0, 8, 8, null, '#ffc86b', 0.82)
    line(c, 'M-9 -4L10 4M-5 9L4 -9', '#fbab4b', 0.8)
  }
  c.restore()
  c.restore()
  c.restore()
}
function princePlate(c: C, p: Pose, t: number) {
  const shine = tint(c, -16, -69, 14, -51, '#f4dd97', '#a68145', '#4b3428', '#957044')
  const mail = tint(c, -12, -56, 13, -48, '#453a3e', '#99958e', '#252129', '#3f3130')
  mark(
    c,
    'M-14 -64Q-8 -74 6 -73L15 -70 19 -62 12 -46 13 -40 16 -33 0 -28 -15 -33 -11 -47 -17 -56Z',
    mail,
    black,
    1.7,
  )
  // Scalloped breastplate over the blackened articulated lames.
  mark(
    c,
    'M-13 -65L-5 -71 3 -68 6 -62 14 -70 18 -67 20 -58 12 -52 6 -48 -5 -52 -12 -51 -15 -56Z',
    shine,
    black,
    1.5,
  )
  mark(c, 'M-9 -65L-1 -63 5 -57 6 -49 -2 -54 -10 -54ZM8 -56L12 -63 17 -65 18 -59 13 -57 8 -51Z', '#462e29')
  mark(c, 'M-12 -63L-3 -64 5 -59 1 -59 -2 -61 -8 -57ZM9 -59L16 -66 13 -61 11 -58Z', '#f3d991')
  mark(
    c,
    'M-10 -52L5 -47 14 -53 13 -48 4 -43 -10 -47ZM-10 -45L4 -42 12 -46 12 -41 4 -38 -11 -41Z',
    mail,
    '#18161e',
    1.4,
  )
  line(
    c,
    'M-9 -52L5 -47 13 -52M-9 -45L4 -42 11 -46M-9 -41L4 -38 11 -41M-4 -61L5 -55 10 -60M-6 -58L5 -52 11 -57',
    '#c7954c',
    0.92,
  )
  mark(c, 'M-12 -42L4 -38 13 -42 14 -37 3 -32 -12 -36Z', '#2c1822', black, 1.23)
  mark(c, 'M-1 -39L4 -41 8 -39 7 -34 3 -32 -2 -35Z', '#714322', gilt, 1.1)
  mark(c, 'M3 -39L6 -37 3 -34 1 -37Z', '#fc4836')
  if (p.detail) {
    line(
      c,
      'M-7 -67L1 -63M-5 -61L4 -56M11 -57L15 -59 17 -63M-5 -51L4 -48 9 -50M-5 -45L3 -43M0 -37L4 -40 7 -38M-11 -39L-5 -38',
      '#fff6c1',
      0.61,
    )
    line(
      c,
      'M-4 -55Q1 -59 1 -54M14 -63L17 -61 13 -58M-9 -49L3 -46M-7 -43L4 -40M-9 -59L-7 -64 -10 -65',
      '#201620',
      0.7,
    )
    line(
      c,
      'M0 -61L7 -56 12 -61M7 -54L11 -56M0 -57L4 -53M-1 -48L4 -46 9 -49M-1 -42L3 -40 8 -43',
      '#dbac61',
      0.6,
    )
  }
  // Three flaring tassets and a narrow, wind-blown tabard.
  local(c, 2, -36, 0.12 + p.walk * 0.24 * cos(p.stride + 0.8) + 0.09 * cos(t * 2.8))
  mark(c, 'M-7 0L8 0Q10 10 8 19L10 24 2 28 -4 23 -8 25 -6 17Z', '#86172a', '#230f1b', 1.42)
  mark(c, 'M0 5L7 3 7 17 2 24 -4 20Z', '#ae2631')
  line(c, 'M-5 2L-4 20 2 25 8 22 6 15M2 10L-1 15 2 21 5 15Z', '#d49f50', 0.85)
  c.restore()
  mark(c, 'M-11 -37L-2 -34 -3 -20 -10 -18 -19 -23ZM8 -35L13 -38 20 -27 17 -20 10 -22Z', shine, black, 1.58)
  mark(c, 'M-14 -32L-4 -30 -4 -22 -11 -21 -16 -25ZM10 -33L14 -34 18 -27 16 -22 12 -24Z', '#3f3431')
  line(
    c,
    'M-15 -29L-10 -27 -4 -28M-16 -25L-10 -23 -4 -25M10 -31L15 -30 16 -32M11 -27L17 -26 18 -28',
    '#d5a862',
    1,
  )
}
function princeArm(c: C, p: Pose, t: number) {
  const swing = 0.086 * cos(t * 1.56) + 0.35 * p.walk * cos(p.stride)
  local(c, -13, -64, 0.25 + swing - 0.18 * p.cast)
  mark(c, 'M-5 3L5 2 7 15 4 21 -4 22 -6 15Z', '#352931', black, 1.8)
  line(c, 'M-5 8L1 10 5 8M-5 13L0 15 6 12M-4 17L0 18 5 16', '#b2844f', 1.65)
  local(c, 0, 19, -0.58 - 0.25 * cos(t * 1.7) - 0.43 * p.cast)
  mark(
    c,
    'M-9 -2L-3 -5 5 -4 8 3 5 13 3 18 -3 19 -7 11 -6 5Z',
    tint(c, -7, 0, 6, 1, '#77604b', '#c8a05b', '#473730', '#2d2429'),
    black,
    1.6,
  )
  mark(c, 'M-8 -2L-2 -4 5 -4 2 1 -5 3ZM-3 6L5 1 4 8 -1 15Z', '#322a2d')
  line(c, 'M-7 -2L-3 -4 3 -4M-5 4L-1 14 4 11M-5 9L-1 13 4 7M-2 16L4 13', '#ebc275', 1.08)
  mark(c, 'M-4 15L3 14 7 18 6 24 2 28 -4 26 -6 22Z', '#392a29', black, 1.45)
  mark(
    c,
    'M-4 16L3 15 5 19 2 21 -3 20ZM-4 21L-2 21 -1 25 -3 24ZM0 22L2 22 1 26 -1 25ZM3 22L6 20 5 24 3 26Z',
    '#a57c43',
  )
  if (p.detail) {
    line(
      c,
      'M-2 0L2 -2M-4 4L-1 9 2 5M-5 12L-1 15M-3 17L1 16 4 17M-4 22L-2 22M0 23L2 23M4 23L5 22',
      '#ffe8a6',
      0.69,
    )
    line(c, 'M-3 3L-2 6 3 2M0 9L4 4M-3 15L2 12M-2 20L3 20', '#241724', 0.7)
  }
  c.restore()
  mark(
    c,
    'M-13 -8Q-4 -15 5 -9L10 1 7 12 -1 15 -9 12 -12 6 -16 4 -12 1Z',
    tint(c, -13, -8, 6, 8, '#d5c691', '#916a3d', '#432f27', '#806147'),
    black,
    1.89,
  )
  mark(c, 'M-14 -4L-8 -11 -3 -6 6 -8 8 -2 2 7 -6 9 -12 5Z', '#302428', '#dcac5c', 1.4)
  mark(c, 'M-10 -4L-7 -8 -3 -4 4 -6 6 -3 1 0 0 5 -5 7 -7 2Z', '#c59247')
  mark(c, 'M-10 -4L-5 -1 -4 3 -7 1ZM3 -3L-2 0 -1 2 1 0Z', '#1d1924')
  line(c, 'M-12 -5L-8 -10 -4 -6 5 -8M-11 6L-5 10 1 8M-7 11L0 13 6 10', '#e7ca83', 1)
  if (p.detail) {
    line(
      c,
      'M-8 -4L-6 -6 -3 -4 2 -5M-7 -1L-5 1M-3 -2L-2 1 -4 4M-5 6L-1 4M-10 4L-9 7M5 3L3 6M-12 -6L-9 -9',
      '#fff3b9',
      0.71,
    )
    mark(c, 'M-7 3L-2 2 -3 4 -5 5Z', '#2e1d23')
  }
  c.restore()
}
function princeHelm(c: C, p: Pose, t: number) {
  const elite = p.phase > 1
  const red = elite ? '#ff7647' : '#ec2033'
  // Suspended points of the crown rise independently off the broken circlet.
  for (let i = -2; i < 3; i++) {
    const b = i * 0.55
    const scale = 1 - 0.061 * Math.abs(i)
    local(
      c,
      sin(b) * 17 + 1,
      -3 - 14 * cos(b) + 1.1 * sin(2.42 * t + i) - p.cast * 1.6,
      b * 0.61 + 0.1 * sin(2 * t + i),
      scale * (0.94 + 0.28 * cos(t * 1.92 + i)),
      scale,
    )
    mark(c, 'M-3 -1L0 -10 3 -2 1 4 -2 3Z', '#77182b', '#20121a', 1.6)
    mark(c, 'M-2 -2L0 -9 3 -2 1 3 -1 3Z', red)
    mark(c, 'M0 -8L1 -1 0 2 -1 -3Z', '#ffec9a')
    if (p.detail) {
      line(c, 'M-2 -2L0 -9 2 -2M-1 3L1 3 2 0', '#ffbf55', 0.77)
      line(c, i % 2 ? 'M-1 -2L1 0 -1 1M-1 -2L1 -4' : 'M-1 -1L1 -3M-1 1L1 -.5M-.3 -4V2', '#8a1530', 0.71)
    }
    c.restore()
  }
  aura(c, 0, -14, 19, '#ff3319', 0.39 + p.cast * 0.2)
  mark(
    c,
    'M-12 -3Q-13 -13 -1 -14Q9 -14 12 -8L12 3 9 12 3 15 -7 11 -11 5Z',
    tint(c, -10, -5, 11, 0, '#9d7748', '#393334', '#18171f', '#61432f'),
    black,
    1.85,
  )
  mark(
    c,
    'M-13 -11L-6 -7 1 -12 4 -7 14 -11 12 -3 3 1 -9 -3Z',
    tint(c, -10, -10, 13, -9, '#e1c47f', '#896339', '#f0d384', '#b4823b'),
    '#2e2023',
    1.45,
  )
  mark(c, 'M-10 -4L3 -2 12 -6 13 0 7 11 3 13 -5 10Z', '#080a13')
  mark(c, 'M-8 -2L2 0 3 3 -4 2ZM5 0L12 -3 11 1 6 3Z', red)
  line(c, 'M-6 -1L1 1M6 1L11 -2', '#ffe18a', 1.13)
  mark(
    c,
    'M-10 -3L-5 0 -4 3 1 5 3 13 -6 10 -10 6ZM6 4L11 1 12 4 9 9 5 12ZM2 -6L5 -8 6 -4 5 5 3 7 2 3Z',
    '#b68848',
    '#452b25',
    0.84,
  )
  line(c, 'M-9 -2L-7 4 -3 7 0 11M3 -6L4 -3 3 4M8 4L6 10M-11 -9L-5 -6 0 -10 4 -6 11 -9', '#efce7c', 1.1)
  if (p.detail) {
    line(
      c,
      'M-10 -6L-4 -4 2 -7 4 -5 9 -6M-8 4L-5 6 -2 10M-3 5L0 9M7 8L9 4M-8 -9L-6 -12 -3 -12',
      '#271929',
      0.87,
    )
    line(c, 'M-11 -11L-7 -9M0 -11L3 -7M-8 1L-5 4M1 7L2 11M8 7L11 2', '#ffeab5', 0.62)
  }
  aura(c, 4, 0, 15, '#f71d16', 0.53 + 0.22 * sin(t * 5.4) + 0.15 * p.cast, 0.42)
  if (elite) glint(c, 8, 0, 8, '#ffd89e')
}
export const archon: Painter = (c, p) => {
  setup(c)
  const t = p.t + 4.23 * p.seed
  const elite = p.phase > 1
  const bob = 0.75 * sin(t * 2.76) + p.walk * (1.3 * cos(2 * p.stride) + 1)
  const sx = -0.73 * p.walk * sin(p.stride) - 2 * p.hurt
  local(c, sx, bob)
  if (elite || p.cast) {
    local(c, 4, -68, 0.25 * cos(t * 1.5))
    c.globalAlpha *= elite ? 0.85 : p.cast
    const gold = elite ? '#ffcc66' : '#ff5737'
    aura(c, 0, 0, 38, '#eb3b19', 0.65)
    for (let i = 0; i < 11; i++) {
      local(c, 0, 0, (i - 5) * 0.37, 1, 0.9 + 0.07 * sin(t * 4 + i))
      mark(c, 'M0 -36L1.5 -23 0 -18 -1.5 -23Z', '#a42724', gold, 0.7)
      c.restore()
    }
    oval(c, 0, 0, 24, 24, null, gold, 0.8)
    c.restore()
  }
  mantle(c, p, t)
  motes(c, t, p.detail ? 20 : 7, 26, -23, 82, '#ff7741')
  c.restore()
  leg(c, p, true, 5 + sx, -34 + bob, 9.5, 12.3, 6, 15.2, false)
  leg(c, p, false, -4 + sx, -34 + bob, 9.5, 12.3, 6, 16.3, false)
  local(c, sx, bob, p.walk * 0.011 * cos(p.stride))
  blessing(c, p, t)
  princePlate(c, p, t)
  mark(c, 'M-20 -71Q-13 -78 -3 -73L10 -72 15 -69 12 -62 3 -59 -8 -63 -20 -62Z', '#9e1d29', black, 1.71)
  mark(
    c,
    'M-18 -69L-22 -76 -11 -73 -12 -77 -3 -73 3 -67 10 -68 16 -73 15 -67 9 -64 4 -61 -3 -67 -8 -65 -12 -68Z',
    '#d7c099',
    '#342428',
    1.3,
  )
  line(c, 'M-18 -72L-12 -70 -6 -71 1 -65M6 -64L11 -66 15 -71', '#fff2cc', 1.36)
  princeArm(c, p, t)
  local(c, 4.7, -79.2 + 0.52 * sin(t * 2.5), -0.055 + 0.036 * sin(2 * t) - p.cast * 0.09)
  princeHelm(c, p, t)
  c.restore()
  if (p.hurt) aura(c, 0, -56, 22, '#fff3c1', 0.48 * p.hurt)
  c.restore()
}
