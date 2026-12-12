import type { Painter } from './contract'

// Aureth, der letzte Heilige. All positions are relative to the sternum,
// except for the four wings (shoulder joints) and the rotating solar orrery.
type C = CanvasRenderingContext2D
type Ink = string | CanvasGradient
type Bounds = [x: number, y: number, width: number, height: number]
type Plume = [x: number, y: number, cx: number, cy: number, tipX: number, tipY: number, halfWidth: number]
const { sin, cos, PI, hypot } = Math
const turns = PI * 2
const black = '#0c0b10'
const gold = {
  crown: '#ffefae',
  glint: '#fffce1',
  sun: '#ffcc51',
  fire: '#f18b20',
  rust: '#97551e',
  gem: '#af5910',
  core: '#fffdae',
  ring: '#f5bc50',
  ash: '#412d21',
  coal: '#161822',
  robe: '#f6e5bb',
  cloth: '#c4b799',
  fold: '#776c62',
  shade: '#41404b',
  lining: '#212530',
  metal: ['#413032', '#8e643d', '#fbdf8d', '#fff4bd', '#aa7841', '#5b3e31', '#d2a35a', '#36262c'],
}
type Palette = typeof gold
const cinder: Palette = {
  crown: '#ffb552',
  glint: '#fff9bd',
  sun: '#ff6a21',
  fire: '#fa280e',
  rust: '#962210',
  gem: '#d51a0e',
  core: '#ffe786',
  ring: '#ff5928',
  ash: '#371514',
  coal: '#150912',
  robe: '#b2947e',
  cloth: '#80514b',
  fold: '#512425',
  shade: '#310f1a',
  lining: '#190d19',
  metal: ['#230d14', '#703327', '#f59349', '#ffc87c', '#9f3720', '#481420', '#ae562d', '#27121a'],
}
function gradient(c: C, x: number, y: number, xx: number, yy: number, colors: string[]) {
  const g = c.createLinearGradient(x, y, xx, yy)
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
  return g
}
function metal(c: C, a: Palette, x: number, y: number, xx: number, yy: number) {
  return gradient(c, x, y, xx, yy, a.metal)
}
function path(c: C, d: string, f: Ink | null, s?: Ink, w = 0.45) {
  const p = new Path2D(d)
  if (f) {
    c.fillStyle = f
    c.fill(p)
  }
  if (s) {
    c.strokeStyle = s
    c.lineWidth = w
    c.stroke(p)
  }
}
function dot(c: C, x: number, y: number, r: number, fill: Ink, s?: Ink, w = 0.45) {
  c.beginPath()
  c.arc(x, y, r, 0, turns)
  c.fillStyle = fill
  c.fill()
  if (s) {
    c.strokeStyle = s
    c.lineWidth = w
    c.stroke()
  }
}
function stroke(c: C, s: Ink, w: number) {
  c.strokeStyle = s
  c.lineWidth = w
  c.stroke()
}
function oval(c: C, x: number, y: number, rx: number, ry: number, tilt: number, s: Ink, w: number) {
  c.beginPath()
  c.ellipse(x, y, rx, ry, tilt, 0, turns)
  stroke(c, s, w)
}
function light(c: C, x: number, y: number, r: number, color: string, opacity: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(0.42, color + '88')
  g.addColorStop(1, color + '00')
  const alpha = c.globalAlpha
  c.globalAlpha *= opacity
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
  c.globalAlpha = alpha
}

// Cache the engraved plates, feathers and static folds once at each resolution.
// The rig still moves shoulder, wrist, wings, forearms, hands, skirts and rings
// independently. Nothing reaches for DOM or Path2D at module import time.
const cache = new Map<string, HTMLCanvasElement>()
function part(
  c: C,
  key: string,
  a: Palette,
  detail: boolean,
  box: Bounds,
  draw: (ctx: C, palette: Palette) => void,
) {
  if (typeof document === 'undefined') {
    draw(c, a)
    return
  }
  const id = key + (a === gold ? 'G' : 'R') + (detail ? 'L' : 'S')
  const [x, y, width, height] = box
  let image = cache.get(id)
  if (!image) {
    const scale = detail ? 6 : 3
    image = document.createElement('canvas')
    image.width = width * scale
    image.height = height * scale
    const layer = image.getContext('2d')
    if (!layer) {
      draw(c, a)
      return
    }
    layer.scale(scale, scale)
    layer.translate(-x, -y)
    layer.lineCap = layer.lineJoin = 'round'
    draw(layer, a)
    cache.set(id, image)
  }
  c.drawImage(image, x, y, width, height)
}

// Outer remiges fan from the carpal joint. Each entry is one curved quill:
// root, control, tip and vane half-width. A second pair folds under the first.
const upper: Plume[] = [
  [24, -18, 53, -19, 62, -37, 4.2],
  [27, -21, 59, -16, 69, -31, 4.5],
  [27, -19, 54, -10, 70, -23, 5.3],
  [26, -19, 57, -3, 73, -13, 5.1],
  [26, -17, 54, 2, 67, -4, 5.7],
  [25, -16, 49, 9, 66, 6, 5.6],
  [23, -15, 39, 5, 58, 11, 5.3],
  [22, -14, 36, 7, 51, 17, 5.0],
  [19, -12, 30, 7, 43, 16, 4.8],
  [16, -9, 23, 6, 34, 14, 4.3],
  [12, -8, 14, 5, 26, 13, 4.3],
]
const lower: Plume[] = [
  [14, 3, 39, 17, 60, 24, 4.3],
  [16, 3, 48, 18, 65, 35, 5.5],
  [15, 4, 48, 20, 58, 41, 5.4],
  [16, 5, 44, 24, 51, 47, 5.4],
  [16, 6, 36, 24, 42, 48, 5],
  [14, 5, 32, 26, 34, 50, 4.7],
  [12, 7, 25, 28, 27, 43, 4.6],
  [9, 7, 18, 26, 22, 37, 4.3],
]
const coverts: Plume[] = [
  [14, -10, 28, -31, 47, -29, 3.2],
  [17, -10, 30, -25, 50, -23, 3.8],
  [15, -9, 31, -24, 49, -17, 3.8],
  [15, -9, 31, -17, 46, -10, 4.3],
  [15, -9, 28, -12, 41, -4, 4.4],
  [12, -6, 24, -9, 34, 0, 4.1],
  [9, -5, 19, -5, 28, 3, 4],
  [6, -4, 16, 0, 22, 7, 4],
]
const down: Plume[] = [
  [8, 2, 27, 4, 43, 19, 3.7],
  [9, 4, 30, 9, 40, 25, 4.0],
  [8, 4, 24, 11, 33, 28, 4.1],
  [6, 4, 18, 9, 26, 27, 4.0],
  [5, 4, 14, 11, 20, 27, 3.7],
  [4, 3, 10, 13, 14, 25, 3.3],
]
function feather(c: C, a: Palette, spec: Plume, index: number, deep: boolean, short: boolean) {
  const [x, y, cx, cy, ex, ey, w] = spec
  const burnt = a === cinder
  const odd = index % 2 !== 0
  // Follow the normal along the curved rachis. The little cuts split the
  // down on the vane, preserving thin translucent fringes against the sky.
  function point(t: number, side: number) {
    const s = 1 - t
    const dx = (cx - x) * s + (ex - cx) * t
    const dy = (cy - y) * s + (ey - cy) * t
    const d = (side * w * (0.28 + 0.77 * sin(0.31 + 3.18 * t))) / (hypot(dx, dy) || 1)
    return [
      s * s * x + 2 * s * t * cx + t * t * ex - d * dy,
      s * s * y + 2 * s * t * cy + t * t * ey + d * dx,
    ] as const
  }
  const line = (t: number, side: number) => c.lineTo(...point(t, side))
  const value = burnt
    ? [black, '#281824', odd ? '#56202a' : '#361522', '#1d1017', odd ? '#932316' : '#670d12', '#ff4614']
    : deep
      ? [black, '#282333', '#45404a', odd ? '#716668' : '#574f60', '#997750', '#d2ac70']
      : ['#231c26', '#443d46', odd ? '#796a63' : '#716b68', odd ? '#d0af81' : '#bdbdb7', '#fff2c9', '#ffb754']
  if (short && !burnt) value.splice(3, 3, deep ? '#94704b' : '#9a7f61', deep ? '#684532' : '#f5d69c')
  const fill = gradient(c, x, y, ex, ey, value)
  c.beginPath()
  c.moveTo(x, y)
  for (let i = 1; i < 20; i++) {
    const t = i / 20
    if (i === 14 + (index % 4) || (burnt && i === 9)) line(t - 0.14, -0.25)
    line(t, -0.86)
  }
  c.lineTo(ex, ey)
  for (let i = 19; i > 0; i--) {
    const t = i / 20
    line(t, 1)
    if (i === 16 - (index % 4) || (i === 11 && !odd) || (burnt && i === 18)) line(t - 0.13, 0.27)
  }
  c.closePath()
  c.fillStyle = fill
  c.fill()
  stroke(c, burnt ? '#100811' : '#16131b', short ? 0.48 : 0.58)

  c.save()
  c.clip()
  c.beginPath()
  c.moveTo(x, y)
  c.quadraticCurveTo(cx, cy, ex, ey)
  line(0.7, 1.7)
  line(0.2, 2.8)
  c.closePath()
  c.fillStyle = burnt ? '#0c041089' : '#1c18314c'
  c.fill()
  c.beginPath()
  for (let i = 0; i < (short ? 9 : 16); i++) {
    const t = 0.16 + i * (short ? 0.076 : 0.046) + 0.008 * cos(i * 42 + index)
    c.moveTo(...point(t, 0))
    line(t + 0.126, 1.1)
    c.moveTo(...point(t + 0.012, 0))
    line(t + 0.114, -0.93)
  }
  stroke(c, burnt ? '#ff72312f' : '#fff1c737', 0.18)
  c.beginPath()
  c.moveTo(x, y)
  c.quadraticCurveTo(cx, cy, ex, ey)
  stroke(c, burnt ? '#f74e208a' : '#ffebbd88', short ? 0.22 : 0.32)
  c.beginPath()
  c.moveTo(...point(0.37, -0.8))
  for (let i = 8; i < 20; i++) line(i / 20, -0.81)
  c.lineTo(ex, ey)
  stroke(c, burnt ? '#ff5019' : '#ffedca', burnt ? 0.68 : 0.43)
  if (!short && !odd) {
    c.beginPath()
    c.moveTo(...point(0.62, -0.93))
    line(0.765, 0)
    line(0.59, 1)
    stroke(c, '#351e28a8', 1.7)
    stroke(c, a.ring, 0.87)
    stroke(c, a.glint, 0.22)
  }
  c.restore()
}
function wingShoulder(c: C, a: Palette) {
  path(c, 'M-2 2Q5 -8 12 -16Q21 -29 34 -30L43 -34Q33 -23 27 -14L23 2L5 10Z', a.coal, black, 1)
  for (let i = coverts.length - 1; i >= 0; i--) feather(c, a, coverts[i], i, false, true)
  const edge = metal(c, a, 17, -28, 26, -8)
  path(c, 'M0 -3C11 -10 14 -33 36 -30L44 -36Q42 -31 36 -27C20 -26 22 -13 8 -3L4 2Z', edge, black, 0.85)
  path(c, 'M4 -5Q11 -11 17 -21Q24 -31 36 -30L43 -35M21 -18Q25 -26 35 -27', null, a.crown, 0.62)
  path(
    c,
    'M9 -2Q19 -12 23 -21Q24 -14 18 -9Q23 -10 28 -19Q27 -10 20 -6Q24 -6 30 -12Q28 -3 13 0Z',
    edge,
    black,
    0.6,
  )
  path(c, 'M5 3Q13 -16 29 -26Q21 -11 21 -4Q14 -4 5 3Z', a.coal, a.ring, 0.48)
  path(c, 'M12 -3Q19 -9 24 -19Q18 -8 20 -5Z', edge)
  dot(c, 31.3, -28, 2.1, a.ash, a.crown, 0.55)
  dot(c, 31.3, -28, 1.4, a.gem)
  dot(c, 30.9, -28.35, 0.57, a.glint)
}
function smallShoulder(c: C, a: Palette) {
  path(c, 'M-1 -3Q21 -6 38 14L21 23L6 15Z', a.coal, black, 1)
  for (let i = down.length - 1; i >= 0; i--) feather(c, a, down[i], i, true, true)
  path(c, 'M1 0Q20 -5 39 15Q29 9 23 10Q18 4 2 6Z', metal(c, a, 3, 1, 36, 16), black, 0.65)
  path(c, 'M4 -.5Q22 -2 38 14M8 3Q17 2 24 7', null, a.crown, 0.45)
}
function emberGlow(c: C) {
  light(c, 0, 0, 8, '#ff310b', 0.5)
}
function wingFire(c: C, plumes: Plume[], t: number, cast: number) {
  // A burning edge follows each vane before breaking into free tongues.
  // Flame bases lie on the feather's own quadratic, even as the fan flexes.
  const phase = t * 5.3
  for (let i = 0; i < plumes.length; i++) {
    const [sx, sy, cx, cy, ex, ey] = plumes[i]
    const q = phase + 1.25 * i + 0.83 * i * i
    const u = 0.81 + 0.08 * sin(q * 0.87),
      v = 1 - u
    const x = sx * v * v + 2 * cx * u * v + ex * u * u
    const y = sy * v * v + 2 * cy * u * v + ey * u * u
    const h = (6 + sin(q * 1.74) * 2 + sin(q * 0.54) * 3) * (1 + cast * 0.29) * (i % 3 ? 1 : 0.68)
    const lean = 2.1 * cos(q) + 2 * sin(q * 0.53)
    const age = (t * 0.76 + i * 0.673) % 1
    const ox = 0.68 * x + 0.32 * cx,
      oy = 0.68 * y + 0.32 * cy
    const flame = gradient(c, x, y + 1, x, y - h, ['#ff8b21aa', '#ff3f0e98', '#d1130700'])
    c.beginPath()
    c.moveTo(ox, oy)
    c.quadraticCurveTo(x, y + 3, ex, ey)
    c.bezierCurveTo(x + 0.5, y + 0.5, x + lean + 4, y - 0.4 * h, x + lean, y - h)
    c.bezierCurveTo(x + lean + 1, y - 0.5 * h, x - 4, y - h * 0.41, x - 3, y)
    c.quadraticCurveTo(x - 3, y - h * 0.35, ox, oy)
    c.fillStyle = flame
    c.fill()
    c.beginPath()
    c.moveTo(ox, oy)
    c.quadraticCurveTo(x, y, ex, ey)
    c.quadraticCurveTo(x + 0.3, y + 1, x + lean, y - h * 0.65)
    c.quadraticCurveTo(x - 1, y - 0.6, x - 3, y - 0.3)
    c.closePath()
    c.fillStyle = '#ff861ebb'
    c.fill()
    c.beginPath()
    c.moveTo(ox, oy)
    c.quadraticCurveTo(x, y, ex, ey)
    stroke(c, '#ffb742', 0.43)
    c.save()
    c.translate(x, y)
    c.scale(1 + h * 0.056, 1 + h * 0.056)
    part(c, 'ember', cinder, false, [-9, -9, 18, 18], emberGlow)
    c.restore()
    dot(c, x + sin(i + t) * 3 - age * 5, y - age * 12, 0.18 + (1 - age) * 0.53, '#ffbe44')
  }
}
function wings(c: C, a: Palette, detail: boolean, t: number, cast: number, flap: number, back: boolean) {
  const side = back ? 1 : -1
  const sway = sin(t * 2.31 + side * 0.56)
  c.save()
  c.translate(side * 4, 4)
  c.scale(side * (back ? 0.88 : 0.98), back ? 0.88 : 0.94)
  c.rotate(0.104 + 0.05 * sway - flap * 0.117 + cast * 0.078)
  c.save()
  c.translate(15, 4)
  c.rotate(0.06 * sin(t * 2.31 - 1 + side * 0.55) - 0.1 * cast)
  c.translate(-15, -4)
  part(c, 'tail', a, detail, [3, 0, 67, 56], (l, pal) => {
    for (let i = lower.length - 1; i >= 0; i--) feather(l, pal, lower[i], i, true, false)
  })
  if (a === cinder) wingFire(c, lower, t + side, cast)
  c.restore()
  part(c, 'down', a, detail, [-3, -7, 49, 39], smallShoulder)
  c.restore()

  c.save()
  c.translate(side * 4, 0)
  c.scale(side * (back ? 0.92 : 1) * (0.979 + 0.015 * sway), back ? 0.91 : 0.95)
  c.rotate(0.032 + flap * 0.074 + side * 0.025 - 0.037 * cast)
  c.save()
  c.translate(28, -19)
  c.rotate(0.048 * sin(2.31 * t - 0.8 + side * 0.19) - 0.046 * cast)
  c.translate(-28, 19)
  part(c, 'fan', a, detail, [7, -47, 70, 69], (l, pal) => {
    for (let i = upper.length - 1; i >= 0; i--) feather(l, pal, upper[i], i, false, false)
  })
  if (a === cinder) wingFire(c, upper, t * 1.1 + side * 2, cast)
  c.restore()
  part(c, 'covert', a, detail, [-5, -39, 58, 53], wingShoulder)
  c.restore()
}

function orrery(c: C, a: Palette) {
  const brass = gradient(c, -24, -16, 20, 22, [a.rust, a.crown, a.ring, a.glint, a.rust, a.crown])
  oval(c, 0, 0, 24.35, 24.35, 0, black, 1.8)
  oval(c, 0, 0, 24.35, 24.35, 0, brass, 0.96)
  oval(c, 0, 0, 23.28, 23.28, 0, a.sun, 0.22)
  for (let i = 0; i < 12; i++) {
    c.save()
    c.rotate((i * turns) / 12)
    c.beginPath()
    c.arc(0, 0, 26.3, -0.188, 0.188)
    stroke(c, black, 1.25)
    stroke(c, brass, 0.58)
    for (let k = -2; k <= 2; k++) {
      c.beginPath()
      c.moveTo(24.4 - k * k * 0.066, k * 1.72)
      c.lineTo(25.7 - k * k * 0.066, k * 1.82)
      stroke(c, a.crown, 0.26)
    }
    c.rotate(PI / 12)
    path(c, 'M19 0Q24 .6 25 2.2L29.5 0L25 -2.2Q24 -.6 19 0Z', a.ash, black, 0.85)
    path(c, 'M19 0Q24 .6 25 2.2L29.5 0L25 -2.2Q24 -.6 19 0Z', null, brass, 0.52)
    dot(c, 25.4, 0, 0.81, a.core)
    c.restore()
  }
}
function corona(c: C, a: Palette) {
  const hot = a === cinder
  for (let i = 0; i < 80; i++) {
    const theta = (turns * i) / 80
    const outer = 13.5 + 2.5 * (1 + sin(i * 4.77 + cos(2 * i))) + (i % 5 === 0 ? 3.8 : 0)
    const inner = 10.1
    const w = i % 5 === 0 ? 0.045 : 0.022
    c.beginPath()
    c.moveTo(inner * cos(theta - w), inner * sin(theta - w))
    c.lineTo(outer * cos(theta), outer * sin(theta))
    c.lineTo(inner * cos(theta + w), inner * sin(theta + w))
    c.closePath()
    c.fillStyle = i % 5 === 0 ? a.glint : i % 2 ? a.fire : a.ring
    c.fill()
  }
  oval(c, 0, 0, 19.5, 19.5, 0, a.sun, 0.37)
  oval(c, 0, 0, 17.1, 17.1, 0, a.glint, 0.3)
  for (let j = 0; j < 8; j++) {
    c.save()
    c.rotate((j * PI) / 4)
    c.beginPath()
    c.arc(0, 0, 18.35, 0.082, PI / 4 - 0.082)
    stroke(c, hot ? '#62110e' : '#714215', 1.25)
    stroke(c, a.crown, 0.53)
    path(c, 'M13 0L18 -1.6L21 0L18 1.6Z', a.ash, a.crown, 0.34)
    dot(c, 18, 0, 0.65, a.glint)
    c.restore()
  }
}
function blackSun(c: C, a: Palette) {
  const hot = a === cinder
  const corona = c.createRadialGradient(0, 0, 8, 0, 0, 17)
  corona.addColorStop(0, a.glint)
  corona.addColorStop(0.26, a.core)
  corona.addColorStop(0.38, a.sun)
  corona.addColorStop(0.6, a.fire + '99')
  corona.addColorStop(1, a.fire + '00')
  dot(c, 0, 0, 17, corona)
  const voidG = c.createRadialGradient(1, 1, 5, 0, 0, 10.8)
  voidG.addColorStop(0, '#06060b')
  voidG.addColorStop(0.8, hot ? '#290710' : '#17111a')
  voidG.addColorStop(1, hot ? '#6d0f0b' : '#3a251f')
  dot(c, 0, 0, 10.43, voidG, a.core, 1.08)
  path(c, 'M-10.4 1A10.5 10.5 0 0 1 4.5 -9.5A10.2 10.2 0 0 0 -10.4 1', a.glint)
  path(c, 'M9 -5Q12.4 3 6 8.3Q13 3 9 -5', a.fire)
  if (hot) {
    path(
      c,
      'M-4.1 -9.4L-1.6 -6.8L-2.1 -4.4L-.4 -1.8L-1.4 -4.7L-.8 -7.3ZM-1.3 -5L-4.1 -6L-2 -4.7M7.9 6.7L5.2 3.3L2.2 3.7L5 4.1ZM.7 10.2L2 7.5L1.7 6.2L1.6 7.2Z',
      a.fire,
    )
    path(c, 'M-4.1 -9.4L-1.1 -7L-1.9 -4.7M8 6.7L5.2 3.7', null, a.sun, 0.24)
  }
}
function star(c: C, x: number, y: number, width: number, height: number, ink: Ink) {
  c.beginPath()
  c.moveTo(x, y - height)
  c.quadraticCurveTo(x + width * 0.07, y - height * 0.08, x + width, y)
  c.quadraticCurveTo(x + width * 0.07, y + height * 0.08, x, y + height)
  c.quadraticCurveTo(x - width * 0.07, y + height * 0.08, x - width, y)
  c.quadraticCurveTo(x - width * 0.07, y - height * 0.08, x, y - height)
  c.closePath()
  c.fillStyle = ink
  c.fill()
}
function halo(c: C, a: Palette, detail: boolean, t: number, cast: number, hurt: number) {
  const hot = a === cinder
  const radius = 30 + 2 * cos(2 * t) + cast * 4
  c.save()
  c.translate(3.5, -17.2 - cast * 0.75)
  light(c, 0, 0, radius + 9, a.fire, hot ? 0.72 : 0.5)
  c.save()
  c.scale(0.955, 0.955)
  c.rotate(0.14 * t + cast * 0.79)
  part(c, 'orrery', a, detail, [-31, -31, 62, 62], orrery)
  c.restore()
  const orbit = t * 0.58 + cast * 2.3
  oval(c, 0, 0, 21.48, 21.48, 0, '#1b080aaa', 0.97)
  oval(c, 0, 0, 21.48, 21.48, 0, a.sun, 0.4)
  for (let i = 0; i < 3; i++) {
    const theta = orbit + (i * turns) / 3
    const x = 21.48 * cos(theta)
    const y = 21.48 * sin(theta)
    dot(c, x, y, 1.72, black, a.crown, 0.44)
    dot(c, x, y, 0.71, a.core)
  }
  c.save()
  c.scale(0.973, 0.973)
  c.rotate(-0.27 * t - cast * 1.72)
  part(c, 'rays', a, detail, [-23, -23, 46, 46], corona)
  c.restore()
  c.rotate(0.018 * sin(t))
  part(c, 'eclipse', a, detail, [-18, -18, 36, 36], blackSun)
  const glint = t * 0.32 + 0.3 + cast * 2.1
  const x = -10.7 * cos(glint),
    y = -10.7 * sin(glint)
  light(c, x, y, 6 + cast * 3, a.core, 0.91)
  star(c, x, y, 6 + 2 * cast, 2.7 + 4 * cast, a.glint)
  // The split opens during judgement. The first phase otherwise remains a void.
  if (hot || cast > 0) {
    const focus = hot ? 0.48 + 0.26 * (1 + cos(t * 3.1)) : cast
    light(c, 1, 0, 6, a.fire, focus * 0.86)
    star(c, 1, 0, 1.1 + focus, 4.9 * focus + cast, a.core)
    star(c, 1, 0, 6.5 * focus, 0.63, a.crown)
  }
  if (hurt > 0) light(c, 0, 0, 15, '#fff3d3', hurt * 0.7)
  c.restore()
}

// Silk train, underdress, two hanging tabards and articulated greaves.
// The hems swing from the waist with different lags so the pleats separate.
function train(c: C, a: Palette) {
  const under = gradient(c, -24, 38, -7, 24, [a.lining, a.shade, a.fold, a.lining])
  path(
    c,
    'M-11 -4Q-24 7 -23 20Q-21 34 -42 41Q-32 41 -27 39Q-31 45 -44 46Q-31 48 -25 44L-33 50L-25 48L-26 52Q-16 51 -9 46Q-2 42 13 43L20 46Q15 35 13 18L9 -4Z',
    under,
    black,
    1.48,
  )
  path(
    c,
    'M-13 3Q-23 27 -21 31Q-24 37 -31 39Q-18 36 -17 25L-12 21L-9 10ZM-12 21Q-13 42 -26 46Q-10 42 -9 39Z',
    a.lining,
  )
  path(c, 'M-21 19C-22 35 -27 39 -39 40Q-27 38 -25 31L-21 14Z', a.fold)
  path(
    c,
    'M-34 40Q-24 38 -22 27M-39 46Q-26 46 -20 38M-31 49Q-16 45 -12 39M-26 51Q-22 51 -15 47',
    null,
    a.ring,
    0.52,
  )
  path(
    c,
    'M-23 25Q-24 35 -40 39Q-28 33 -23 25M-11 0Q-26 9 -26 25L-34 31Q-30 20 -30 16L-34 21Q-31 8 -11 0Z',
    a.shade,
    black,
    0.52,
  )
  path(c, 'M-13 1Q-32 10 -32 18M-13 3Q-27 9 -29 22L-33 29', null, a.ring, 0.42)
}
function leg(c: C, a: Palette) {
  const plate = metal(c, a, -3, 5, 5, 5)
  path(c, 'M-4 -1L4 -1L3 15L5 19L10 22L10 23Q3 25 -2 22L-2 18L-4 5Z', a.lining, black, 1.13)
  path(c, 'M-4 1Q-1 6 3.8 1L2 15L-2 16Z', plate, black, 0.61)
  path(c, 'M-3.5 0L-4 3L0 6L4.4 3L4 0L1 -3Z', plate, black, 0.67)
  path(c, 'M-3.5 0L.2 4L4 0M.2 5L0 15M-1.6 15L2 14', null, a.crown, 0.46)
  path(c, 'M-2 16L2 15L6 20L8 21L10 23L10 24Q7 25 -2 20Z', metal(c, a, 1, 16, -0.6, 22), black, 0.66)
  path(c, 'M-1 16L2 16M2 16Q2 20 1 21M5 19L4 22M7 21L6 23', null, a.crown, 0.39)
}
function skirt(c: C, a: Palette) {
  const shadow = gradient(c, -10, 25, 16, 43, [a.lining, a.shade, a.fold, a.lining, black])
  path(
    c,
    'M-9 12L9 16Q16 40 22 47Q19 50 14 48L12 52L10 50L8 53Q-2 51 -8 54L-10 51Q-16 53 -20 52L-18 48L-22 49Q-11 36 -9 12Z',
    shadow,
    black,
    1.23,
  )
  const silk = gradient(c, -12, 25, 8, 35, [a.shade, a.cloth, a.robe, a.fold, a.cloth, a.shade])
  path(
    c,
    'M-8 15L8 15Q10 22 10 26Q8 31 16 44L14 47Q12 48 10 42L7 35Q5 41 7 47L10 51L4 49Q-1 50 -5 47L-12 51L-10 46Q-13 49 -20 49Q-9 36 -8 15Z',
    silk,
    black,
    0.66,
  )
  path(
    c,
    'M5 18Q2 35 9 44L11 49Q5 43 4 41Q4 47 7 49L2 48C-1 42 3 26 5 18M-5 19Q-8 40 -17 48C-13 48 -7 45 -5 19',
    a.fold,
  )
  path(c, 'M-8 17Q-10 40 -21 48L-17 42Q-25 46 -28 44Q-14 40 -12 22Z', a.cloth, a.shade, 0.43)
  path(
    c,
    'M-1 20Q-6 28 -4 40Q-2 25 0 23M-7 32Q-9 45 -16 47C-9 42 -10 39 -7 32M7 21C7 37 10 42 15 46C9 35 9 27 7 21',
    a.robe,
  )
  path(c, 'M8 16Q11 36 20 47L16 47Q9 40 8 16', gradient(c, 9, 30, 18, 28, [a.lining, a.cloth, a.shade]))
  path(c, 'M-20 51L-11 50L-9 52L1 50L7 52M10 46L13 50L15 47L21 48M-24 44Q-15 41 -13 36', null, a.ring, 0.64)
  path(c, 'M-16 50Q-12 47 -11 41M9 34Q13 41 14 47', null, a.crown, 0.43)
  path(
    c,
    'M-8 16L-5 16Q-13 39 -30 39C-17 34 -16 32 -14 27Q-19 35 -28 35C-16 29 -15 25 -12 18Z',
    metal(c, a, -25, 36, -8, 17),
    black,
    0.57,
  )
}
function tabard(c: C, a: Palette) {
  const cloth = gradient(c, -6, 30, 6, 32, [a.shade, a.cloth, a.robe, a.fold, a.cloth])
  const foiling = metal(c, a, -11, 40, 4, 30)
  path(
    c,
    'M-5 18Q-5 32 -17 46L-20 51Q-13 48 -8 44Q-7 51 -11 55L-5 52Q-2 52 3 57C0 49 1 46 3 41C7 46 9 46 11 46Q5 35 6 18Z',
    cloth,
    black,
    0.81,
  )
  path(
    c,
    'M-4 22Q-7 37 -15 48L-11 45L-8 40C-4 32 -2 26 -4 22M-2 27Q0 41 -1 46L-3 50C-1 49 1 51 1 51L0 44Z',
    a.fold,
  )
  path(c, 'M-9 43L-17 49Q-8 39 -4 25M4 23Q3 39 10 45M-10 54L-5 50L2 55', null, a.glint, 0.5)
  path(c, 'M-3 19C-3 34 -6 42 -6 48L-2 52L.5 49Q-2 42 2 32L4 19Z', a.lining, foiling, 0.86)
  path(c, 'M-3 43L-2 35L-4 29L0 24L3 28L0 33ZM-4 45L-3.5 47L-2 48L-.7 46L-2.7 41Z', foiling, a.ring, 0.37)
  path(c, 'M-1 30L.3 26L1.7 29L-.1 31Z', a.gem)
  path(c, 'M-5 21Q-6 36 -13 42M6 22Q5 33 8 41', null, a.ring, 0.62)
  path(c, 'M-4 40L-4 43M-2 32L-1 29L0 31M-3 47L-3 45', null, a.glint, 0.39)
}
function drapery(c: C, a: Palette, detail: boolean, t: number, sway: number, cast: number) {
  c.save()
  c.translate(-3, 4)
  c.rotate(0.05 * sin(1.38 * t) + 0.09 * sway + 0.094 * cast)
  c.translate(3, -4)
  part(c, 'train', a, detail, [-47, -7, 71, 63], train)
  c.restore()
  c.save()
  c.translate(-5, 31)
  c.rotate(0.43 + sin(t * 1.6 - 0.3) * 0.125 + 0.13 * sway)
  part(c, 'leg', a, detail, [-6, -5, 20, 31], leg)
  c.restore()
  c.save()
  c.translate(8, 31)
  c.rotate(0.105 + sin(t * 1.7) * 0.104 + 0.081 * sway)
  part(c, 'leg', a, detail, [-6, -5, 20, 31], leg)
  c.restore()
  c.save()
  c.translate(0, 15)
  c.scale(1, 0.943)
  c.rotate(0.077 * sin(t * 1.61 - 0.8) + 0.08 * sway + 0.045 * cast)
  c.translate(0, -15)
  part(c, 'skirt', a, detail, [-33, 8, 59, 50], skirt)
  c.translate(0, 18)
  c.rotate(0.07 * sin(t * 1.62 - 1.9) + 0.088 * sway)
  c.translate(0, -18)
  part(c, 'tabard', a, detail, [-23, 13, 38, 47], tabard)
  c.restore()
}

function cuirass(c: C, a: Palette) {
  const plate = metal(c, a, -12, 0, 12, 5)
  const trim = metal(c, a, -10, -5, -4, 17)
  const beads = gradient(c, -11, 0, 9, 0, [a.rust, a.glint, a.crown, a.ring, a.rust])
  // High gorget and the two skirt plates.
  path(
    c,
    'M-16 -14Q-9 -6 3 -6Q9 -5 16 -12L12 0Q15 6 9 10L8 16L13 25L5 22L2 25L-2 23L-11 26L-8 17L-8 10L-12 4Z',
    plate,
    black,
    1.33,
  )
  path(c, 'M-14 -11L-9 0L4 3L12 -2L15 -10L9 -4L3 -5L-9 -6Z', a.lining, a.ring, 0.52)
  path(c, 'M-11 -7L2 -3L13 -7Q9 0 3 2Q-8 -3 -11 -7Z', trim, black, 0.69)
  path(c, 'M-9 -5L2 -2Q8 -3 12 -6M-6 -3L3 0L10 -4', null, a.crown, 0.44)
  path(c, 'M-8 15Q-2 21 9 15L13 25L4 21L2 24L-1 22L-11 25Z', plate, black, 0.88)
  path(c, 'M-8 18L-9 23L-2 20M6 20L11 23L9 18', null, beads, 0.5)
  for (let i = 0; i < 3; i++) {
    c.save()
    c.translate(0, i * 2.75)
    c.scale(1 - 0.04 * i, 1)
    path(c, 'M-9 7L3 9L10 6L9 11L3 14L-8 11Z', plate, black, 0.86)
    path(c, 'M-8 10.1L3 13.2L9 10', null, beads, 0.57)
    c.restore()
  }
  path(c, 'M-12 -4Q-4 -1 3 1L11 -5Q15 1 11 8Q6 10 3 13L-8 9Q-14 3 -12 -4Z', plate, black, 0.91)
  path(c, 'M-10 -2Q-6 2 3 4Q9 1 11 -3Q8 3 4 5L3 11Q-6 3 -10 -2Z', a.ash)
  path(c, 'M-10 2Q-6 7 3 12Q-6 10 -10 6M6 9Q10 3 11 0Q12 6 6 9', trim, black, 0.46)
  path(c, 'M-9 1Q-7 6 -1 7Q-7 2 -9 1M-5 0Q-3 3 1 4M6 4L11 -1M7 7L11 3M-7 9L3 12L9 9', null, beads, 0.51)
  // Incised acanthus and shallow pitting in the gilding.
  path(
    c,
    'M-6 4Q-4 5 -4 3C-4 2 -6 2 -6 3Q-6 4 -5 3.5M-6 4Q-7 0 -3 1M-6 4Q-8 3 -8 0M-5 4Q-2 4 -1 7M-6 7Q-5 9 -3 9M-2 10L.3 11M-8 19Q-3 19 -3 21L-9 24M7 19L10 22M-6 21L-7 22',
    null,
    a.ash,
    0.32,
  )
  path(
    c,
    'M-6.2 4.3Q-3.5 5.3 -3.7 2.9M-8.3 1Q-7 4 -5 5M-7 19.5L-4 20.5L-8 23.2M7 19.5L10 22.5',
    null,
    a.glint,
    0.24,
  )
  for (let i = 0; i < 34; i++) {
    const x = 9.1 * sin(i * 9.72 + cos(i)),
      y = 5.25 + 4.7 * sin(i * 32.14)
    dot(c, x, y, 0.08 + 0.08 * (i % 3), i % 2 ? '#27111e61' : '#fff5c95c')
  }
  // Repeated eclipse on the breastplate.
  c.save()
  c.translate(3.35, 5.25)
  c.scale(0.86, 1)
  for (let i = 0; i < 12; i++) {
    c.rotate(PI / 6)
    path(c, i % 3 ? 'M2 -.7L4.85 0L2 .7Z' : 'M2 -.85L6.45 0L2 .85Z', a.crown, a.ash, 0.25)
  }
  dot(c, 0, 0, 3.55, a.ash, a.glint, 0.47)
  dot(c, 0, 0, 2.52, black, a.sun, 0.37)
  dot(c, 0.2, 0.05, 1.15, a.gem)
  star(c, 0.2, 0.05, 0.79, 1.84, a.core)
  c.restore()
  path(c, 'M-8 14Q1 19 9 14L9 17Q1 21 -9 17Z', a.lining, beads, 0.61)
  path(c, 'M-1 17L2 14L5 17L2 21Z', trim, black, 0.53)
  path(c, 'M.6 17L2 15L3.4 17L2 19Z', a.gem, a.crown, 0.33)
  dot(c, 1.73, 16.9, 0.45, a.glint)
  for (let i = 0; i < 5; i++) dot(c, -7 + i * 1.35, 16.25 + 0.26 * i, 0.41, a.crown)
  path(c, 'M-8 18Q-1 26 6 20M-7 19Q-1 26 5 21', null, beads, 0.42)
  dot(c, -1, 22.58, 0.71, a.gem, a.ring, 0.34)
}
function pauldron(c: C, a: Palette) {
  const gilt = metal(c, a, -8, -1, 7, 2)
  const lip = metal(c, a, -5, -9, -8, 6)
  path(
    c,
    'M8 -4Q2 -9 -7 -12L-5 -7Q-10 -8 -13 -10L-9 -4L-12 -4L-9 0L-10 4Q-4 3 0 7Q6 3 8 -4Z',
    gilt,
    black,
    1.05,
  )
  path(c, 'M6 -3Q1 -7 -6 -11L-3 -5L-11 -9L-6 -2L-10 -3L-7 0L-8 3Q-4 3 -1 5Q2 3 6 -3Z', lip, black, 0.61)
  path(c, 'M4 -2Q2 -6 -5 -10M-2 -2L-11 -8L-5 -2M-8 -1L-2 1L-8 2M0 5L5 1', null, a.crown, 0.51)
  path(c, 'M4 -4C3 -2 0 -7 -5 -5L-7 -4L-4 -3L-7 -2L-4 0Q-1 6 4 4L3 2L5 0Z', gilt, black, 0.64)
  for (let i = 0; i < 10; i++) {
    const u = (i * turns) / 10 + 0.23
    dot(c, -0.85 + cos(u) * 4.37, -0.7 + sin(u) * 4.37, 0.37, i % 2 ? a.crown : a.rust, a.ash, 0.19)
  }
  dot(c, -0.85, -0.7, 3.53, a.coal, a.ring, 0.69)
  const stone = c.createRadialGradient(-1.36, -1.34, 0.3, -1, -1, 2.3)
  stone.addColorStop(0, a.sun)
  stone.addColorStop(0.58, a.gem)
  stone.addColorStop(1, a.ash)
  dot(c, -0.85, -0.7, 2.17, stone, a.rust, 0.53)
  dot(c, -1.37, -1.33, 0.63, a.crown)
  path(c, 'M-2.2 .1Q-.7 1.7 .6 .2', null, a.sun, 0.37)
  path(c, 'M-3 -4Q-5 -2 -5 0M-4 1L-2 3M2 -4L3 -2', null, a.glint, 0.51)
}
function upperArm(c: C, a: Palette) {
  const steel = gradient(c, -3, 0, 4, 0.9, [a.lining, a.fold, a.shade, black])
  path(c, 'M-4 -2Q-5 6 -3 13L-4 16L2 17L4 12Q5 6 3 -2Z', steel, black, 1.05)
  for (let j = 0; j < 4; j++) {
    c.save()
    c.translate(0, j * 2.53)
    path(c, 'M-4 1Q-1 4 4 2L3.5 5Q-1 7 -4 4Z', metal(c, a, -4, 0, 4, 0), black, 0.67)
    path(c, 'M-3 3Q-1 5 3 4', null, a.crown, 0.42)
    c.restore()
  }
  dot(c, -0.5, 14, 3.54, metal(c, a, -4, 14, 3, 14), black, 0.85)
  dot(c, -0.5, 14, 1.84, a.ash, a.ring, 0.52)
}
function bracer(c: C, a: Palette) {
  path(c, 'M-3 -1L-5 -4Q-2 -2 0 -2L4 -3L3 3L2 11Q1 14 -2 13L-3 10Z', metal(c, a, -4, 1, 3, 2), black, 0.96)
  path(c, 'M-4 -3L-2 1L-.8 9L3 0L3 -2L0 1Z', a.lining, a.ring, 0.45)
  path(c, 'M-2 -2L-.5 1L0 5L1.5 0L3 -2M-2.7 2L-2 9', null, a.glint, 0.49)
  path(c, 'M-3 9L0 11L2 9L3 12L0 14L-3 12Z', a.ash, a.crown, 0.62)
}
function hand(c: C, a: Palette) {
  const gilt = metal(c, a, -3, 0, 2, 2)
  path(c, 'M-2 -.8L2 -.5Q4 2 2 5L0 6L-2 5Z', gilt, black, 0.72)
  path(c, 'M-.3 1.8L-3.1 1L-4.9 3.2L-5 4.7L-3.1 2.8L-1 4.1Z', gilt, black, 0.52)
  for (let j = 0; j < 4; j++) {
    c.save()
    c.translate(-1.73 + j * 1.21, 4)
    c.scale(0.93, 1 - 0.12 * Math.abs(j - 1))
    path(c, 'M-.6 0L-.6 2.1L-1.6 3L-3 3.8L-3.6 5L-1 4L.73 2.8L.73 -.3Z', gilt, black, 0.42)
    path(c, 'M-.2 .3L-.1 2.2L-1.7 3.4', null, a.crown, 0.39)
    c.restore()
  }
}
function arms(c: C, a: Palette, detail: boolean, t: number, cast: number, near: boolean) {
  // The farther arm raises an open hand to pronounce judgement. Both wrists
  // have independent absolute angles so fingers and pendulum stay oriented.
  const side = near ? -1 : 1
  const shoulder = near
    ? -0.35 - 0.28 * cast + 0.078 * sin(t * 1.9)
    : -0.83 - 0.38 * cast + 0.056 * cos(t * 1.76)
  const elbow = near
    ? 0.15 - 0.28 * cast + 0.11 * cos(1.9 * t)
    : -1.87 - 0.7 * cast + 0.12 * cos(1.75 * t + 0.4)
  c.save()
  c.translate(side * (near ? 12 : 10), near ? -0.25 : -1.23)
  if (near) c.scale(-1, 1)
  c.rotate(shoulder)
  part(c, 'arm', a, detail, [-7, -5, 14, 25], upperArm)
  c.translate(0, 14)
  c.rotate(elbow - shoulder)
  part(c, 'bracer', a, detail, [-7, -6, 14, 23], bracer)
  c.translate(0, 13)
  c.rotate(-elbow)
  if (!near) c.rotate(-1.52 - cast * 0.17)
  c.save()
  if (!near) c.scale(-1, 1)
  part(c, 'hand', a, detail, [-7, -3, 13, 14], hand)
  c.restore()
  if (near) {
    c.translate(-0.4, 6)
    c.rotate(-0.27 + 0.23 * cos(t * 1.75 + 0.82) - 0.15 * cast)
    c.beginPath()
    c.moveTo(-1, -0.8)
    c.quadraticCurveTo(-2, 6, 0, 12)
    c.quadraticCurveTo(1.8, 5, 1.2, -0.4)
    stroke(c, black, 1.03)
    stroke(c, a.crown, 0.43)
    for (let j = 0; j < 5; j++) dot(c, 0.4 + 0.9 * cos(j * 0.4), 1.24 + j * 2.04, 0.56, a.ring)
    dot(c, 0, 12, 2.7, black, a.ring, 0.69)
    dot(c, 0, 12, 1.15, a.gem)
    star(c, 0, 12, 1.6, 4.7, a.crown)
  }
  c.restore()
  c.save()
  c.translate(side * (near ? 12 : 10.3), near ? -0.1 : -0.85)
  c.scale(near ? 1 : -0.87, near ? 1 : 0.9)
  c.rotate(-0.05 * sin(t * 1.8) - 0.15 * cast)
  part(c, 'shoulder', a, detail, [-15, -14, 26, 23], pauldron)
  c.restore()
  return {
    x: 10 - 14 * sin(shoulder) - 13 * sin(elbow) + 4,
    y: -1.23 + 14 * cos(shoulder) + 13 * cos(elbow) - 7,
  }
}

function judgement(c: C, a: Palette, t: number, x: number, y: number, cast: number) {
  const pulse = 0.5 + 0.5 * sin(t * 5.2)
  if (cast > 0) {
    // Comets and golden filaments are drawn into the same point in his palm.
    c.save()
    c.globalAlpha *= cast
    const radius = 22 - cast * 16
    for (let i = 0; i < 5; i++) {
      const q = t * 1.8 + (i * turns) / 5 + cast * 2.8
      const outer = 28 + sin(1.7 * i) * 5
      const sx = x + outer * cos(q),
        sy = y + outer * sin(q)
      const cx = x + 24 * cos(q + 1.6),
        cy = y + 24 * sin(q + 1.6)
      const g = gradient(c, sx, sy, x, y, [a.sun + '00', a.sun + '98', a.glint])
      c.beginPath()
      c.moveTo(sx, sy)
      c.quadraticCurveTo(cx, cy, x, y)
      stroke(c, g, 0.56)
      const u = (t * 0.83 + cast + i * 0.443) % 1
      const v = 1 - u
      star(
        c,
        v * v * sx + 2 * u * v * cx + u * u * x,
        v * v * sy + 2 * u * v * cy + u * u * y,
        0.83,
        1.76,
        a.core,
      )
    }
    oval(c, x, y, radius, radius, 0, a.sun, 0.63)
    oval(c, x, y, radius + 1.8, radius + 1.8, 0, a.crown, 0.28)
    oval(c, x, y, radius + 6, 3, -0.67, a.glint, 0.47)
    c.restore()
  }
  light(c, x, y, 9 + 3 * pulse + cast * 15, a.fire, 0.6 + 0.35 * cast)
  dot(c, x, y, 2.1 + pulse * 0.41 + cast * 2.9, a.coal, a.sun, 0.55)
  light(c, x, y, 4.7 + cast * 7, a.sun, 0.56 + cast * 0.37)
  if (cast > 0) {
    c.save()
    c.translate(x, y)
    c.globalAlpha *= cast
    c.rotate(t * 0.57)
    for (let i = 0; i < 7; i++) {
      c.rotate(turns / 7)
      const reach = 6 + cast * (8 + 5 * sin(i * 7 + t))
      c.beginPath()
      c.moveTo(0, -0.8)
      c.lineTo(reach, 0)
      c.lineTo(0, 0.8)
      c.closePath()
      c.fillStyle = gradient(c, 0, 0, reach, 0, [a.glint, a.glint + '00'])
      c.fill()
    }
    c.restore()
    light(c, x, y, 9 * cast, a.core, 0.92 * cast)
    star(c, x, y, 21 * cast, 1.7 * cast, a.glint)
    star(c, x, y, 2.7 * cast, 15 * cast, a.glint)
  }
  star(c, x, y, 4 + cast * 2, 4 + cast * 3, a.core)
  dot(c, x, y, 1.05 + cast * 1.53, a.glint)
}

function motes(c: C, a: Palette, t: number, walk: number, density: number) {
  c.save()
  const original = c.globalAlpha
  for (let i = 0; i < density; i++) {
    const age = (t * (0.26 + 0.12 * cos(i * 27)) + i * 0.713) % 1
    const x = 33 * sin(i * 7.81) - (32 * walk + 4) * age + 5 * sin(i * 14 + age * 7)
    const y = 62 - 27 * age - (i % 3) * 9
    c.globalAlpha = original * sin(age * PI) * 0.85
    if (i % 5 === 1) star(c, x, y, 0.72, 1.94, a.core)
    else dot(c, x, y, 0.22 + 0.48 * (1 - age), i % 2 ? a.crown : a.sun)
  }
  c.restore()
}

export const saint: Painter = (c, p) => {
  const a = p.phase > 1 ? cinder : gold
  const t = p.t + 3.8 * p.seed
  const cast = p.cast * p.cast * (3 - 2 * p.cast)
  const sway = p.walk * (0.74 + 0.26 * sin(p.stride))
  const flap = 0.72 * sin(t * 2.31) + 0.28 * p.walk * sin(p.stride)
  const hover = -62 + 1.6 * sin(t * 2.31 + 1.1) - 1.25 * cast - 0.5 * sway
  c.save()
  c.lineCap = c.lineJoin = 'round'
  c.translate(-p.hurt * 0.95, hover)
  motes(c, a, t, p.walk, p.detail ? 38 : 17)
  c.rotate(0.018 * sin(t * 1.51) + 0.023 * sway - 0.038 * p.hurt)
  wings(c, a, p.detail, t, cast, flap, true)
  wings(c, a, p.detail, t, cast, flap, false)
  // Backlight from the eclipse leaves the underside of the wings in shade.
  light(c, 4, 8, 36, '#0c0812', 0.74)
  light(c, 29, -5 * cast, 21, '#0c0812', 0.57)
  halo(c, a, p.detail, t, cast, p.hurt)
  drapery(c, a, p.detail, t, sway, cast)
  const palm = arms(c, a, p.detail, t, cast, false)
  part(c, 'cuirass', a, p.detail, [-19, -17, 38, 47], cuirass)
  arms(c, a, p.detail, t, cast, true)
  light(c, 3.35, 5.25, 4.1 + 1.4 * cast, a.sun, 0.23 + 0.32 * cast)
  judgement(c, a, t, palm.x, palm.y, cast)
  if (p.hurt > 0) light(c, 0, 9, 21, '#ffd7bc', 0.53 * p.hurt)
  c.restore()
}
