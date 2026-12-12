/** A transparent layer for Aschenhof's 1672 × 941 painting. Everything moves
 * against the caller's clock. Pausing never leaves an emitter running. */
type Ctx = CanvasRenderingContext2D
type Court = { stoked: boolean; guards: number; levels: number[] }
type Ink = string | CanvasGradient
type Tint = 'fire' | 'amber' | 'aqua' | 'snow' | 'soot' | 'mist' | 'shade'
const { sin, cos, PI, max, min } = Math
const tau = PI * 2
const frac = (x: number) => x - Math.floor(x)
const bound = (x: number) => min(1, max(0, x))
const smooth = (x: number) => bound(x) ** 2 * (3 - 2 * bound(x))
const seed = (x: number) => frac(1354.97 * sin(x * 13.987 + 51.74))
const grains = Array.from({ length: 92 }, (_, i) => ({
  u: seed(i),
  v: seed(i + 100),
  z: seed(i + 200),
  phase: seed(i + 300) * tau,
}))

// Reusable brush tips and geometry. No browser objects at module load.
const blobs: Partial<Record<Tint, HTMLCanvasElement>> = {}
const colors = {
  fire: '#ff6517',
  amber: '#ffbc49',
  aqua: '#39eff7',
  snow: '#eaffff',
  soot: '#666676',
  mist: '#b7c8e8',
  shade: '#0c101c',
}
const outlines = new Map<string, Path2D>()
const edge = '#131625'
function brush(id: Tint) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 80
  const b = tile.getContext('2d')!
  const g = b.createRadialGradient(40, 40, 0, 40, 40, 40)
  const color = colors[id]
  g.addColorStop(0, color)
  g.addColorStop(0.24, color + 'c4')
  g.addColorStop(0.54, color + '44')
  g.addColorStop(0.86, color + '05')
  g.addColorStop(1, color + '00')
  b.fillStyle = g
  b.fillRect(0, 0, 80, 80)
  return tile
}
function haze(c: Ctx, id: Tint, x: number, y: number, w: number, h: number, alpha: number) {
  if (alpha < 0.001) return
  const prev = c.globalAlpha
  c.globalAlpha = prev * alpha
  c.drawImage((blobs[id] ??= brush(id)), x - w / 2, y - h / 2, w, h)
  c.globalAlpha = prev
}
function shape(c: Ctx, d: string, ink: Ink, stroke?: string, width = 1.45) {
  let p = outlines.get(d)
  if (!p) outlines.set(d, (p = new Path2D(d)))
  c.fillStyle = ink
  c.fill(p)
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = width
    c.stroke(p)
  }
}
function oval(c: Ctx, x: number, y: number, w: number, h: number, ink: Ink, angle = 0) {
  c.fillStyle = ink
  c.beginPath()
  c.ellipse(x, y, w, h, angle, 0, tau)
  c.fill()
}
function thread(c: Ctx, x: number, y: number, xx: number, yy: number, ink: Ink, w: number) {
  c.strokeStyle = ink
  c.lineWidth = w
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(xx, yy)
  c.stroke()
}
function tone(c: Ctx, x: number, y: number, u: number, v: number, a: string, b: string, d: string) {
  const g = c.createLinearGradient(x, y, u, v)
  g.addColorStop(0, a)
  g.addColorStop(0.55, b)
  g.addColorStop(1, d)
  return g
}

// Broken reflections on damp stone. Fixed joints interrupt the strips of light.
function shimmer(
  c: Ctx,
  t: number,
  id: Tint,
  x: number,
  y: number,
  h: number,
  skew: number,
  strength: number,
) {
  for (let i = 0; i < 17; i++) {
    const b = grains[i]
    const p = i / 17
    const px = x + p * skew + (b.u - 0.5) * 29
    const flicker = 0.66 + 0.33 * sin(4 * t + b.phase)
    haze(c, id, px, y + p * h, (23 + b.z * 36) * flicker, 3 + b.v * 5, strength * (1 - p) * flicker)
  }
}

function sparks(c: Ctx, t: number, x: number, y: number, w: number, h: number, wind: number, n: number) {
  for (let i = 0; i < n; i++) {
    const b = grains[i]
    const p = frac((t * (36 + 62 * b.v)) / h + b.u)
    const xx = x + wind * p + w * ((b.z - 0.5) * (0.54 + p) + 0.17 * sin(b.phase + 8 * p))
    const yy = y - p * h * (0.71 + 0.42 * b.z)
    const r = 0.45 + b.v * 0.85
    c.globalAlpha = bound((1 - p) * 1.39) * (0.79 + 0.2 * sin(b.phase + t * 9))
    haze(c, 'fire', xx, yy, 11 * r, 12 * r, 0.55)
    oval(c, xx, yy, r * 0.88, r * (1.3 + b.u), i % 3 === 0 ? '#fff1a7' : '#ffae43', wind * 0.003)
  }
  c.globalAlpha = 1
}

// A ribbon of rising hot gas. The tip follows the base with a delay.
function flame(c: Ctx, t: number, x: number, y: number, w: number, h: number, cold = false) {
  const flex = 0.48 * sin(t) + 0.18 * sin(1.7 * t)
  const curl = 0.78 * sin(t - 1.6) + 0.32 * sin(1.3 * t)
  const turn = 0.65 * sin(t - 3.2) + 0.19 * sin(2 * t)
  const a = x + w * flex,
    b = x + w * curl,
    tip = x + w * turn
  const base = y - h * 0.31,
    mid = y - h * 0.6
  c.fillStyle = cold
    ? tone(c, x, y, x, y - h, '#cbfffa', '#19dcffae', '#498cff00')
    : tone(c, x, y, x, y - h, '#fffbb0', '#ff9415ea', '#ff4c000c')
  c.beginPath()
  c.moveTo(x - 0.45 * w, y)
  c.bezierCurveTo(x - w, base, a + 0.04 * w, base, a - 0.51 * w, mid)
  c.bezierCurveTo(b - w * 0.27, y - h * 0.8, tip + 0.18 * w, y - h * 0.86, tip, y - h)
  c.bezierCurveTo(tip + 0.41 * w, y - h * 0.8, b - w * 0.11, y - h * 0.82, a + 0.32 * w, mid)
  c.bezierCurveTo(a + w, y - h * 0.35, x + 0.21 * w, y - h * 0.22, x + 0.42 * w, y)
  c.closePath()
  c.fill()
}

// Advect a small tile of turbulence through the brazier. Its soft fringes
// reveal the painted coals underneath, especially when the fire burns low.
const wind = Float32Array.from({ length: 64 * 64 }, (_, i) => 2 * seed(i) - 1)
function gust(x: number, y: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y)
  const u = x - ix,
    v = y - iy
  const a = ix & 63,
    b = (ix + 1) & 63
  const row = (iy & 63) * 64,
    next = ((iy + 1) & 63) * 64
  const tx = u * u * (3 - 2 * u),
    ty = v * v * (3 - 2 * v)
  const lo = wind[row + a] + tx * (wind[row + b] - wind[row + a])
  const hi = wind[next + a] + tx * (wind[next + b] - wind[next + a])
  return lo + ty * (hi - lo)
}

let fireTile: ReturnType<typeof makeTile> | undefined
function makeTile() {
  const canvas = document.createElement('canvas')
  canvas.width = 72
  canvas.height = 126
  const ctx = canvas.getContext('2d')!
  const pixels = ctx.createImageData(canvas.width, canvas.height)
  return { canvas, ctx, pixels }
}

function risingFire(c: Ctx, t: number, stoked: boolean) {
  const { canvas, ctx, pixels } = (fireTile ??= makeTile())
  const { width, height, data } = pixels
  let k = 0
  for (let j = 0; j < height; j++) {
    const h = 1 - j / height
    const bend = 0.11 * sin(10 * h - 4.7 * t) + 0.086 * cos(4 * h - 3.2 * t)
    const u = h * 5 - t * 3.5
    for (let i = 0; i < width; i++) {
      const x = (2 * i) / width - 1
      const coarse = gust(x * 2.4 + 19, u)
      const y = x + (bend + 0.39 * coarse) * h
      const medium = gust(y * 6 + 14, u * 1.7)
      const fine = gust(y * 13 + 34, h * 17 - t * 11)
      const curl = 0.44 * medium + 0.24 * fine + 0.13 * gust(y * 22, h * 31 - t * 19)
      const heat = 1.14 - 1.36 * h - Math.abs(y + 0.09 * medium) * 1.86 + curl * (0.5 + 0.83 * h)
      const brightness = bound(heat)
      data[k++] = 255
      data[k++] = 71 + brightness * 260
      data[k++] = 8 + brightness ** 2 * 186
      data[k++] = 251 * smooth(heat * 3.18) * smooth(j / 16)
    }
  }
  ctx.putImageData(pixels, 0, 0)
  const w = stoked ? 90 : 68
  const h = stoked ? 167 : 89
  c.globalAlpha = stoked ? 0.96 : 0.71
  c.drawImage(canvas, 836 - w / 2, 462 - h, w, h)
  c.globalAlpha = 1
}
function brazier(c: Ctx, t: number, stoked: boolean) {
  const burn = 0.78 + 0.13 * cos(t * 11) + 0.09 * sin(t * 17)
  const scale = stoked ? 1.75 : 1
  const x = 836,
    y = 459
  haze(c, 'fire', x, y - 25, 170 * scale, 171 * scale, burn * (stoked ? 0.44 : 0.22))
  haze(c, 'amber', x, y + 38, 169 * scale, 82 * scale, burn * (stoked ? 0.27 : 0.12))
  shimmer(c, t, 'amber', x, 513, 105, -3, (stoked ? 0.95 : 0.53) * burn)
  risingFire(c, t, stoked)
  haze(c, 'snow', x, y - 8, 24, 31, 0.35 * burn)
  oval(c, x, y + 1, 15, 2.5, '#fff8c6ba')
  sparks(c, t, x, y - 12, 49 * scale, 105 * scale, stoked ? -32 : -13, stoked ? 38 : 17)
}

function well(c: Ctx, t: number, tier: number) {
  const pulse = 0.5 + 0.5 * sin(2.6 * t)
  haze(c, 'aqua', 506, 235, 243 + tier * 11, 150 + tier * 12, 0.14 + tier * 0.016 + 0.09 * pulse)
  shimmer(c, t * 0.6, 'aqua', 541, 301, 80, 16, 0.45)
  shimmer(c, t * 0.73, 'aqua', 573, 399, 80, -27, 0.61)
  for (let i = 0; i < 3; i++) {
    const p = frac(t * 0.49 + i / 3)
    c.strokeStyle = '#dbffff'
    c.lineWidth = 1.55
    c.globalAlpha = 0.61 * sin(p * PI)
    c.beginPath()
    c.ellipse(505, 249, 7 + 62 * p, 2 + 12 * p, 0, 0.4 + i, 5.65 + i)
    c.stroke()
  }
  c.globalAlpha = 0.42
  flame(c, t * 3.35, 505, 247, 17, 135 + 15 * pulse + tier * 4, true)
  flame(c, t * 3.8 + 1.8, 510, 248, 8, 87 + tier * 4, true)
  c.globalAlpha = 1
  for (let i = 0; i < 17 + tier * 3; i++) {
    const b = grains[i]
    const p = frac(b.v + t * (0.16 + 0.28 * b.z))
    const x = 507 + (65 + p * 49) * (0.9 * (b.u - 0.5) + 0.21 * sin(b.phase + p * 8))
    haze(c, 'snow', x, 245 - p * 126, 3 + 4 * b.z, 7 + 6 * b.z, 0.9 * sin(p * PI))
  }
  // Wisps climb around the pool, leaving a short, curved tail.
  for (let i = 0; i < 1 + Math.ceil(tier / 2); i++) {
    const a = t * (0.93 + i * 0.096) + 2.4 * i
    for (let j = 6; j >= 0; j--) {
      const q = a - 0.048 * j
      const x = 505 + (61 + 8 * cos(q * 2)) * cos(q)
      const y = 212 + sin(q) * 14 + sin(q * 3 + i) * 10 - 9 * i
      if (j === 0) {
        haze(c, 'aqua', x, y, 42, 40, 0.79)
        oval(c, x, y, 2.75, 4, '#eaffff')
      } else haze(c, 'aqua', x, y, 13 - j, 12 - j, 0.74 - 0.09 * j)
    }
  }
}

function kiln(c: Ctx, t: number, tier: number) {
  const light = 0.71 + sin(t * 8) * 0.17 + cos(t * 16.7) * 0.12
  for (let i = 0; i < 18; i++) {
    const b = grains[i]
    const p = frac(t * (0.186 + b.z * 0.065) + i / 18)
    const x = 233 - 194 * p + p * (b.v - 0.5) * 34
    const y = 432 - 133 * p ** 0.77 + 11 * sin(6 * p + t * 0.92 + b.u)
    const r = 22 + 80 * p
    haze(c, i % 4 === 1 ? 'mist' : 'soot', x, y, r * 1.38, r, (0.15 + 0.014 * tier) * sin(p * PI))
  }
  sparks(c, t * 1.23, 232, 431, 51, 101, -135, 14 + tier * 2)
  haze(c, 'fire', 421, 646, 152 + tier * 12, 144, light * (0.27 + tier * 0.023))
  haze(c, 'fire', 440, 713, 182, 91, light * 0.18)
  shimmer(c, t, 'amber', 455, 694, 97, -21, light * 0.89)
  c.globalAlpha = 0.47
  for (let i = 0; i < 5; i++)
    flame(c, t * 8 + i * 11, 397 + i * 11, 653 - 4 * sin(i), 8, 33 + sin(t * 9 + i) * 8)
  c.globalAlpha = 1
  sparks(c, t, 426, 662, 43, 58, 2, 9 + tier)
  haze(c, 'amber', 242, 640, 57, 57, light * 0.45)
}

const lamps = [
  [1171, 272],
  [1304, 287],
  [1258, 181],
  [1092, 248],
  [1428, 274],
  [1447, 268],
  [1230, 190],
]
const coins = [
  [1172, 664],
  [1376, 575],
  [1406, 642],
  [1357, 622],
  [1413, 591],
  [1325, 689],
  [1356, 660],
  [1427, 619],
  [1365, 648],
  [1301, 771],
]
function lights(c: Ctx, t: number, vault: number) {
  for (let i = 0; i < lamps.length; i++) {
    const [x, y] = lamps[i]
    const pulse = 0.37 + 0.08 * sin(t * 6 + i * 2) + 0.05 * cos(t * 13.4 + i * 1.13)
    haze(c, 'amber', x, y, i < 2 ? 85 : 31, i < 2 ? 79 : 54, pulse)
  }
  shimmer(c, t, 'amber', 1172, 364, 73, -7, 0.67)
  shimmer(c, t * 0.69, 'amber', 1306, 739, 88, -22, 0.61)
  haze(c, 'amber', 1368, 638, 231, 154, 0.15 + vault * 0.013 + 0.06 * sin(t * 2.73))
  for (let i = 0; i < coins.length; i++) {
    const [x, y] = coins[i]
    const glint = (0.5 + 0.5 * cos(t * (1.8 + grains[i].z * 1.57) + i * 4.82)) ** 16
    const r = (12 + vault * 2.5) * glint
    if (r < 0.65) continue
    haze(c, 'amber', x, y, 2 * r, 2 * r, 0.55)
    haze(c, 'snow', x, y, 3.5, 1.3 * r, glint)
    haze(c, 'snow', x, y, r, 2.6, glint)
  }
}

function pennant(c: Ctx, x: number, y: number, t: number) {
  c.save()
  c.translate(x, y)
  thread(c, 0, 0, 0, -56, '#1b1a24', 3.9)
  thread(c, 0.6, 0, 0.6, -56, '#d6a059', 1.07)
  shape(c, 'M-2 -55L0 -66L3 -55L0 -51Z', '#efbe69', edge, 1)
  const lift = sin(t * 3.5) * 4 + cos(t * 2.4) * 3
  const curl = 4 * sin(t * 3.6 - 1.04)
  c.beginPath()
  c.moveTo(-1, -52)
  c.bezierCurveTo(-26, -48 + lift, -41, -41 + curl, -71, -47 + lift)
  c.lineTo(-56, -36 + curl)
  c.lineTo(-74, -25 + lift)
  c.bezierCurveTo(-39, -21 + curl, -27, -18 + lift, -1, -24)
  c.closePath()
  c.fillStyle = tone(c, -69, -30, -3, -48, '#40192a', '#a53839', '#491723')
  c.fill()
  c.lineWidth = 1.3
  c.strokeStyle = '#aa8352'
  c.stroke()
  c.clip()
  for (let i = 0; i < 6; i++) {
    const px = -6 - i * 12 + sin(i + t * 3.5) * 2
    const depth = 1.84 + 1.32 * cos(t * 3.5 + i)
    thread(c, px, -55, px - 7, -21, '#27091a59', depth)
    thread(c, px + 2, -54, px - 4, -26, '#e78e6a3b', 0.81)
  }
  shape(c, 'M-17 -23L-21 -31L-30 -34L-20 -37L-17 -47L-15 -37L-7 -35L-15 -32Z', '#f7d181')
  shape(c, 'M-46 -44Q-40 -35 -42 -26L-47 -26Z', '#370b204d')
  c.restore()
}

function timber(c: Ctx, x: number, y: number, stack: number) {
  c.save()
  c.translate(x, y)
  haze(c, 'shade', 17, -3, 83, 25, 0.86)
  const wood = tone(c, 0, -4, 25, -19, '#683920', '#39251f', '#895531')
  for (let i = 0; i < stack; i++) {
    c.save()
    c.translate((i % 3) * 12 + Math.floor(i / 3) * 3, -7 - Math.floor(i / 3) * 11)
    shape(c, 'M-3 -5L22 -18Q31 -18 29 -8L4 5L-4 4Z', wood, '#231a1a', 1)
    thread(c, 1, -5, 23, -17, '#c28751', 1.3)
    thread(c, 5, 1, 25, -10, '#241a17', 1.4)
    oval(c, 0, 0, 5.4, 6, '#2a1917')
    oval(c, -0.3, -0.55, 4.7, 5.1, i % 2 ? '#915f3d' : '#bf8045')
    oval(c, -0.3, -0.55, 2.5, 3.2, '#694423')
    thread(c, -3, 2, 1, -2, '#d6a060', 1)
    c.restore()
  }
  c.restore()
}

function loot(c: Ctx, x: number, y: number, size: number, t: number) {
  c.save()
  c.translate(x, y)
  c.scale(size, size)
  haze(c, 'shade', 0, -1, 98, 36, 0.86)
  shape(
    c,
    'M-15 -35Q7 -42 16 -34L12 -28C22 -24 27 -9 20 -4Q7 6 -19 -2C-29 -6 -20 -21 -12 -27Z',
    tone(c, -19, -20, 18, -17, '#36271f', '#865430', '#d2a062'),
    '#281b16',
  )
  shape(c, 'M-13 -30L-9 -24L-16 -9L-4 -26L5 -12L2 -28L16 -19L9 -28Z', '#35211998')
  shape(
    c,
    'M-8 -24L-12 -6L-16 -12ZM11 -29L6 -6L14 -19ZM-18 -9L-9 -5L-4 -2L-15 -4ZM8 -2L18 -8L14 -3Z',
    '#251a1996',
  )
  thread(c, 15, -20, 17, -10, '#c79562', 1.12)
  thread(c, -7, -21, -10, -9, '#815532', 1.24)
  for (let i = 0; i < 7; i++) {
    const sx = -4 + sin(0.41 * i) * 2
    thread(c, sx, -7 - i * 2.7, sx + 2, -8 - i * 2.7, '#c69364', 0.76)
  }
  oval(c, 0, -34, 15, 5, '#251e1a')
  for (let i = 0; i < 17; i++) {
    const b = grains[i]
    const q = b.u - 0.5
    const px = q * 23
    const py = -37 + 8 * Math.abs(q) - b.v * 5 + i * 0.29
    oval(c, px, py + 1.5, 3.5, 1.75, '#9d4c11')
    oval(c, px, py, 3.4, 1.5, i % 2 ? '#ffca45' : '#f6980d')
    thread(c, px + 0.3, py - 1, px + 1.8, py - 0.5, '#fff3ae', 0.96)
    if (i % 3 === 0) oval(c, q * 69, 1 + b.z * 5, 3.4, 1.42, '#eea333')
  }
  thread(c, -12, -28, 12, -27, '#362114', 3.4)
  thread(c, -12, -28.5, 12, -27.6, '#e3b973', 1.15)
  haze(c, 'amber', 0, -32, 54, 41, 0.34 + 0.17 * cos(4 * t))
  c.restore()
}

// Articulated figures drawn at a nominal height of 86 units. Perspective,
// gait and props are shared while their silhouettes and idle gestures differ.
type Role = 'keeper' | 'collier' | 'watch'
function leg(c: Ctx, phase: number, pace: number, lift: number, near: boolean, metal: boolean) {
  const swing = sin(phase) * pace
  const step = max(0, cos(phase)) * pace
  const hip = near ? -5 : 4
  const x = hip + 12.6 * swing,
    y = (near ? -0.4 : -2.6) - 6.8 * step
  const kx = hip + 5.7 * swing + 6.8 * step + 3.2
  const ky = -20 - 3.4 * step + 0.43 * lift
  haze(c, 'shade', x + 1, near ? 0.5 : -1.5, 29, 9, 0.92 - step * 0.7)
  thread(c, hip, -36 + lift, kx, ky, near ? '#322937' : edge, 10.1)
  thread(c, kx, ky, x, y - 4, '#161520', 8.6)
  thread(
    c,
    kx,
    ky,
    x - 0.8,
    y - 4,
    metal ? (near ? '#606374' : '#353948') : near ? '#623d2a' : '#402b25',
    6.6,
  )
  if (near) {
    thread(c, kx + 2, ky, x + 1.8, y - 7, metal ? '#c1c5cb' : '#a66f4c', 1.33)
    thread(c, kx - 3.5, ky + 1, kx + 3.4, ky + 2, '#b48a51', 1.8)
  }
  c.save()
  c.translate(x, y)
  c.rotate(step * 0.25)
  shape(c, 'M-4 -5L3 -6Q5 -3 9 -3L10 0H-4Z', '#32221d', '#141420')
  thread(c, 3, -4, 8, -2, '#956748', 1.1)
  c.restore()
}

function lantern(c: Ctx, x: number, y: number, t: number, tilt: number) {
  c.save()
  c.translate(x, y)
  c.rotate(tilt)
  shape(
    c,
    'M-6 10L0 1L6 10L7 12L5 25L0 28L-5 25L-7 12Z',
    tone(c, -6, 10, 7, 13, '#613923', '#d0a158', '#542a1c'),
    edge,
  )
  shape(c, 'M-5 12L5 12L4 23L-4 23Z', '#ffb52e')
  oval(c, 0, 18, 2.5, 4.5, '#fffaaf')
  thread(c, -3, 12, -2, 24, '#8e4d22', 0.97)
  thread(c, 3, 12, 2, 24, '#8e4d22', 0.97)
  haze(c, 'fire', 0, 18, 57, 55, 0.34 + 0.11 * cos(9.3 * t))
  haze(c, 'amber', 0, 18, 23, 24, 0.45)
  oval(c, 0, 18, 1.7, 3.3, '#fffbd3')
  c.restore()
}

function armor(c: Ctx, t: number) {
  const steel = tone(c, -12, -58, 12, -54, '#2a3448', '#8196ae', '#333847')
  shape(c, 'M-15 -58L-4 -66L8 -65L15 -56L10 -39L-10 -38Z', steel, edge)
  shape(c, 'M-13 -59L4 -57L10 -44L1 -40L-9 -44Z', '#273e596e')
  thread(c, 5, -57, 8, -44, '#e6c891', 1.55)
  shape(c, 'M-10 -41Q0 -37 11 -41L19 -24L7 -21L-15 -27Z', '#492332', '#1b1925')
  shape(c, 'M-11 -41L11 -42L12 -36L-12 -35Z', '#39291d', edge, 1)
  shape(c, 'M-10 -37L4 -38L1 -23L-13 -27Z', steel, '#b18e5f', 1.15)
  shape(c, 'M-8 -38L-10 -60L-1 -65L9 -64L14 -56L4 -56L-4 -60Z', '#761f2a')
  oval(c, 4, -38, 2.6, 2.2, '#d1a253')
  c.save()
  c.translate(0, sin(t * 1.51) * 0.53)
  shape(c, 'M-8 -65Q-13 -78 -3 -83Q9 -87 13 -75L13 -69L9 -62L-2 -63Z', steel, edge)
  shape(c, 'M-11 -72L14 -76L16 -73L-9 -69Z', '#533826', '#b48e65', 1)
  shape(c, 'M1 -70L13 -72L12 -69L3 -67Z', '#12141b')
  shape(c, 'M-6 -81Q0 -90 8 -82L12 -77L8 -76Q5 -83 -6 -81Z', '#adbaca')
  thread(c, 8, -71, 8.8, -65, '#d2b37a', 1.15)
  c.restore()
}

function hood(c: Ctx, keeper: boolean, t: number, pace: number, phase: number) {
  const cloth = keeper
    ? tone(c, -14, -50, 13, -52, '#102232', '#30616c', '#539a99')
    : tone(c, -14, -50, 13, -52, '#261d25', '#56312a', '#aa6541')
  shape(c, 'M-12 -60Q-6 -66 6 -64Q16 -62 12 -52L10 -39L-9 -34L-15 -50Z', cloth, edge)
  shape(c, 'M-9 -58Q2 -58 8 -61L13 -45L11 -35L17 -24L-10 -22Z', keeper ? '#24535a' : '#493229', edge)
  shape(c, 'M-8 -41L11 -42L13 -37L-9 -35Z', '#392116', '#92623f', 0.97)
  oval(c, 6, -39, 2.7, 2.5, '#d3a564')
  thread(c, 0, -58, 8, -43, '#a98b56', 1.25)
  c.save()
  c.translate(0, sin(t * 2) * 0.59 + pace * cos(phase * 2) * 0.37)
  shape(
    c,
    'M-6 -67L-4 -76L6 -81L12 -76L13 -72L16 -70L13 -69L12 -64L5 -62L4 -58L-5 -59Z',
    tone(c, -3, -72, 14, -68, '#502f22', '#aa6844', '#e3a771'),
    edge,
    1.17,
  )
  oval(c, 10, -72.6, 1.55, 0.88, '#311f23')
  if (keeper) {
    shape(
      c,
      'M-14 -59Q-11 -71 -9 -78Q1 -89 11 -79L15 -74Q6 -77 3 -70L4 -65L12 -59Q-5 -52 -20 -58Z',
      cloth,
      edge,
    )
    shape(c, 'M-12 -61Q-5 -69 -6 -75Q0 -85 9 -79Q-3 -78 0 -66Z', '#4b8283')
    shape(c, 'M-2 -66Q0 -78 12 -77Q4 -76 3 -69L6 -62Z', '#cfb183')
    thread(c, -15, -58, 9, -60, '#c2a46d', 1.25)
  } else {
    shape(c, 'M-10 -68Q-12 -83 -2 -82Q11 -84 13 -75L8 -74L4 -69L0 -65L-7 -59Z', '#29232a', edge)
    shape(c, 'M-10 -75Q0 -81 14 -76L14 -73Q2 -75 -9 -72Z', '#a3502e', '#301a17', 1)
    shape(c, 'M1 -70L7 -66L13 -68L12 -61L7 -56L1 -61Z', '#49302a')
    thread(c, 6, -64, 8, -60, '#976a51', 1.35)
  }
  c.restore()
}

function cape(c: Ctx, keeper: boolean, t: number, swing: number) {
  const w = 3 * sin(3.52 * t) + 2 * cos(4.28 * t) + swing * 1.9
  const cloth = keeper
    ? tone(c, -24, -23, 7, -13, '#112033', '#1a383d', '#366565')
    : tone(c, -25, -25, 1, -23, '#331422', '#731e30', '#9c4142')
  c.fillStyle = cloth
  c.strokeStyle = '#191420'
  c.lineWidth = 1.44
  c.beginPath()
  c.moveTo(-9, -64)
  c.bezierCurveTo(-20, -54, -13, -35, -29 + w, -17)
  c.lineTo(-23 + w, -18)
  c.lineTo(-26 + w, -11)
  c.quadraticCurveTo(-13, -15, -3, -8)
  c.lineTo(keeper ? 15 : -3, keeper ? -10 : -25)
  c.lineTo(-4, -61)
  c.closePath()
  c.fill()
  c.stroke()
  thread(c, -19 + w, -15, -4, -12, keeper ? '#bea66a' : '#cd8b52', 1.5)
  thread(c, -11, -51, -19 + w * 0.6, -22, '#1717257a', 3.2)
  thread(c, -11, -43, -14 + w * 0.43, -19, keeper ? '#477279' : '#a24a4b', 1.42)
}

function arm(c: Ctx, armored: boolean, keeper: boolean, x: number, y: number, swing: number) {
  const ex = -6 + 4 * swing,
    ey = -39 + swing * 2
  thread(c, -7, -55, ex, ey, edge, 12)
  thread(c, ex, ey, x, y, edge, 9)
  thread(c, -7, -55, ex, ey, armored ? '#46536a' : keeper ? '#1f4b52' : '#684432', 9)
  thread(c, ex, ey, x, y, armored ? '#69798e' : keeper ? '#38646b' : '#45312a', 6.6)
  thread(c, ex + 1, ey - 2, x, y - 2, armored ? '#dac59f' : '#b59268', 1.37)
  if (armored) {
    shape(
      c,
      'M-17 -53Q-14 -65 -6 -62L1 -56L-4 -49L-16 -48Z',
      tone(c, -15, -58, 0, -57, '#435269', '#a5b1bf', '#33384b'),
      edge,
      1.4,
    )
    thread(c, -15, -49, -5, -50, '#d8a053', 1.54)
  }
  oval(c, x, y, 4.7, 4, '#251921')
  oval(c, x + 0.6, y - 0.5, 3.3, 2.89, armored ? '#969aa4' : '#b67c53')
}

type Route = {
  role: Role
  x: number
  y: number
  dx: number
  dy: number
  bend: number
  travel: number
  stop: number
  offset: number
  steps: number
  scale: number
}

const bridge: Route = {
  role: 'watch',
  x: 1546,
  y: 198,
  dx: 108,
  dy: -45,
  bend: 1,
  travel: 6.1,
  stop: 1.8,
  offset: 2.82,
  steps: 6,
  scale: 0.39,
}
const gate: Route = {
  role: 'watch',
  x: 1084,
  y: 356,
  dx: -123,
  dy: 80,
  bend: -4,
  travel: 4.77,
  stop: 3.1,
  offset: 1.16,
  steps: 4,
  scale: 0.73,
}
const fountain: Route = {
  role: 'keeper',
  x: 628,
  y: 313,
  dx: 138,
  dy: 130,
  bend: 12,
  travel: 5.3,
  stop: 2.87,
  offset: 3.15,
  steps: 6,
  scale: 0.69,
}
const hearth: Route = {
  role: 'collier',
  x: 507,
  y: 692,
  dx: 278,
  dy: -191,
  bend: -44,
  travel: 7.23,
  stop: 2.06,
  offset: 3.46,
  steps: 8,
  scale: 0.91,
}
const yard: Route = {
  role: 'watch',
  x: 1018,
  y: 752,
  dx: -359,
  dy: -36,
  bend: 10,
  travel: 8.53,
  stop: 2.72,
  offset: 5.49,
  steps: 8,
  scale: 0.92,
}

// Constant-speed middle section, short ease in and out at each destination.
function travelProgress(u: number) {
  const edge = 0.073
  if (u < edge) return (u * u) / (2 * edge * (1 - edge))
  if (u > 1 - edge) return 1 - (1 - u) ** 2 / (2 * edge * (1 - edge))
  return (u - edge / 2) / (1 - edge)
}

function resident(c: Ctx, t: number, route: Route, station = false) {
  const { role, travel, stop, dx, dy } = route
  const guard = role === 'watch',
    keeper = role === 'keeper'
  const half = travel + stop
  const moment = frac((t + route.offset) / (2 * half)) * 2
  const back = moment >= 1
  const legTime = frac(moment) * half
  const u = bound(legTime / travel)
  const d = travelProgress(u)
  const p = station ? 0 : back ? 1 - d : d
  const idle = bound((legTime - travel) / stop)
  const gesture = station ? 0.5 + 0.5 * sin(t * 1.9) : sin(idle * PI) ** 2
  const pace = station ? 0 : min(1, u / 0.073, (1 - u) / 0.073)
  const phase = route.steps * tau * d
  const bend = sin(p * PI) * route.bend
  const face = Math.sign(dx) * (back && !station ? -1 : 1)
  const x = route.x + dx * p + bend * 0.62
  const y = route.y + dy * p + bend
  const s = route.scale * (1 + (y - route.y) * 0.00073)
  const swing = pace * sin(phase + 0.16)
  const drop = role === 'collier' ? gesture * 4.9 : 0
  const bob = drop + pace * cos(phase * 2) * 1.61 + sin(t * 2.32) * 0.54
  const turn = station ? 1 : 0.68 + 0.32 * smooth(min(legTime, half - legTime) / 0.27)

  c.save()
  c.translate(x, y)
  c.scale(s * face, s)
  haze(c, 'shade', -3, 0, 78, 20, 0.84)
  haze(c, 'shade', -10, 4, 97, 19, 0.45)
  c.scale(turn, 1)
  leg(c, phase + PI, pace, bob, false, guard)
  leg(c, phase, pace, bob, true, guard)
  c.translate(0, bob)
  c.rotate((guard ? -0.014 : 0.07) + swing * 0.028 + gesture * (role === 'collier' ? 0.29 : 0.046))
  if (role !== 'collier') cape(c, keeper, t + route.offset, swing)
  else {
    shape(c, 'M-15 -52L-23 -40L-18 -26L-8 -29L-8 -49Z', '#584334', edge)
    thread(c, -21, -37, -12, -33, '#a97b52', 1.63)
  }
  if (guard) armor(c, t)
  else hood(c, keeper, t, pace, phase)

  if (keeper) {
    const lift = gesture * 13 + swing * 2.62
    const handX = 19 + 3 * swing - lift * 0.17
    const handY = -40 - lift
    const tilt = sin(phase - 1.54) * pace * 0.24 + cos(t * 2.43) * 0.046
    lantern(c, handX, handY, t, tilt)
    arm(c, false, true, handX, handY, swing)
    haze(c, 'amber', handX - tilt * 18, -1, 66, 26, 0.23)
  } else if (guard) {
    const grip = 16 + swing * 2.3
    c.save()
    c.translate(grip, -38 + swing * 2.1)
    c.rotate(0.05 * swing + 0.034 + gesture * 0.13)
    thread(c, 0, 31, 0, -62, '#221a20', 4.3)
    thread(c, 0.55, 30, 0.55, -62, '#ad8150', 1.58)
    c.translate(0, -6)
    c.scale(-1, 1)
    shape(c, 'M-2 -51Q-9 -55 -2 -58L0 -62L3 -58Q9 -54 2 -51Z', '#d2ab67', edge)
    c.rotate(0.053 * sin(t * 4.6))
    shape(c, 'M-1 -50L-20 -48L-25 -27L-14 -34L-6 -26L-2 -37Z', '#8e2633', '#d3a05c', 1.2)
    shape(c, 'M-11 -48L-9 -43L-6 -42L-10 -40L-13 -36L-14 -40L-17 -41L-13 -43Z', '#edd083')
    c.restore()
    arm(c, true, false, grip, -38 + swing * 2.1, swing)
  } else {
    // At the kiln the collier picks up a bundle. At the hearth he bends
    // and lets go, then walks back with an empty hand.
    const loaded = back ? smooth((idle - 0.36) * 6) : 1 - smooth((idle - 0.36) * 6)
    if (loaded > 0) {
      c.save()
      c.translate(6 + gesture * 3, -34 + 5 * gesture)
      c.scale(0.72 * loaded, 0.72 * loaded)
      timber(c, 0, 0, 5)
      c.restore()
    }
    arm(c, false, false, loaded * 14 + (1 - loaded) * (swing * 11 + gesture * 10), -26 - loaded * 9, swing)
  }
  c.restore()
}

function weather(c: Ctx, t: number) {
  for (let i = 0; i < 10; i++) {
    const a = i * 2.357 + t * 0.16
    haze(
      c,
      'mist',
      663 + i * 43 + sin(a) * 42,
      116 + 63 * grains[i].v + cos(a) * 5,
      160 + 88 * grains[i].z,
      54 + 10 * sin(a * 1.42),
      0.094 + 0.044 * sin(a),
    )
  }
  // Two gusts, one from the near boughs, one from the far rim of the courtyard.
  for (let i = 0; i < 27; i++) {
    const b = grains[i]
    const age = frac(b.u + t * (0.065 + 0.063 * b.z))
    const near = i < 16
    const phase = b.phase + t * (2.2 + b.z)
    const x = (near ? 42 + b.v * 226 + age * 505 : 1430 + b.v * 220 - age * 572) + 35 * sin(phase * 0.73)
    const y = (near ? 50 + age * 682 : 365 + age * 426) + 19 * cos(phase + b.u)
    const size = 2.16 + 3.2 * b.z
    const twist = 0.39 + 0.98 * Math.abs(cos(phase * 1.87))
    c.globalAlpha = sin(age * PI) * 0.89
    oval(c, x, y, size, twist, i % 2 ? '#ad4022' : '#dc7736', phase * 0.82)
    oval(c, x, y + twist * 0.39, size * 0.82, twist * 0.61, '#6d281f', phase * 0.82)
  }
  c.globalAlpha = 1
}

/** levels = kiln, well, vault, guardhouse. The caller owns clearing and scaling. */
export function paintCourt(c: Ctx, time: number, state: Court): void {
  const [coal = 0, pool = 0, vault = 0, watch = 0] = state.levels
  c.save()
  c.globalCompositeOperation = 'source-over'
  c.globalAlpha = 1
  c.lineCap = 'round'
  c.lineJoin = 'round'
  if (watch >= 1) pennant(c, 1050, 111, time)
  if (watch >= 2) pennant(c, 1491, 129, time + 1.82)
  if (state.guards >= 2) resident(c, time, bridge)
  well(c, time, pool)
  lights(c, time, vault)
  resident(c, time, gate, state.guards === 0)
  resident(c, time, fountain)
  brazier(c, time, state.stoked)
  kiln(c, time, coal)
  if (coal > 0) timber(c, 226, 741, min(coal * 2, 9))
  if (coal >= 5) timber(c, 272, 738, (coal - 4) * 2)
  if (vault >= 1) loot(c, 1031, 698, 0.73 + 0.049 * vault, time)
  if (vault >= 3) loot(c, 1000, 708, 0.76, time + 1.9)
  if (vault >= 5) loot(c, 1057, 708, 0.63, time + 2.7)
  resident(c, time, hearth)
  if (state.guards >= 3) resident(c, time, yard)
  weather(c, time)
  c.restore()
}
