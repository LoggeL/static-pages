import type { Painter, Pose } from './contract'

// Garos. The old nave travels on six pistons. Its reliquary doors are hinged
// on the outside and swing clear of the molten sun when the seal breaks.
type C = CanvasRenderingContext2D
type Color = string | CanvasGradient
const { sin, cos, sqrt, PI, atan2, hypot, max } = Math
const turn = PI * 2
const iron = '#110f15'
const brass = ['#493327', '#bc8450', '#f4cd83', '#76412a', '#28161a']
const steel = ['#12141c', '#4b5360', '#798898', '#393841', '#211e25', '#14121b']
const paths = new Map<string, Path2D>()

// Only static SVG path literals go through this cache.
function path(d: string) {
  let v = paths.get(d)
  if (!v) {
    v = new Path2D(d)
    paths.set(d, v)
  }
  return v
}
function draw(c: C, d: string, f: Color | null, s?: Color, w = 1) {
  const v = path(d)
  if (f) {
    c.fillStyle = f
    c.fill(v)
  }
  if (s) {
    c.lineWidth = w
    c.strokeStyle = s
    c.stroke(v)
  }
}
function line(c: C, d: string, col: Color, w = 1) {
  draw(c, d, null, col, w)
}
function ellipse(c: C, x: number, y: number, rx: number, ry: number, f: Color, s?: Color, w = 1) {
  c.beginPath()
  c.ellipse(x, y, rx, ry, 0, 0, turn)
  c.fillStyle = f
  c.fill()
  if (s) {
    c.lineWidth = w
    c.strokeStyle = s
    c.stroke()
  }
}
function fade(g: CanvasGradient, stops: string[]) {
  stops.forEach((v, i) => g.addColorStop(i / (stops.length - 1), v))
  return g
}
function linear(c: C, x: number, y: number, u: number, v: number, stops: string[]) {
  return fade(c.createLinearGradient(x, y, u, v), stops)
}
function radial(c: C, x: number, y: number, r: number, stops: string[]) {
  return fade(c.createRadialGradient(x, y, 0, x, y, r), stops)
}
function glow(c: C, x: number, y: number, r: number, body: string, edge = '#ff4f0900') {
  ellipse(c, x, y, r, r, radial(c, x, y, r, [body, edge]))
}
function mirror(c: C, paint: (side: number) => void) {
  for (let side = -1; side <= 1; side += 2) {
    c.save()
    c.scale(side, 1)
    paint(side)
    c.restore()
  }
}
function rivet(c: C, x: number, y: number, r = 0.69) {
  ellipse(c, x, y + 0.19, r, r, '#1b1319')
  ellipse(c, x - 0.13, y - 0.12, r * 0.73, r * 0.66, '#ac7040')
  ellipse(c, x - 0.24, y - 0.28, r * 0.47, r * 0.36, '#ffdc91')
}

// Cache engraved ironwork as local sprites, never cache a pose or a clock.
// The stamp always keeps the caller's transform and alpha.
function stamp(x: number, y: number, w: number, h: number, paint: (c: C) => void) {
  // The field and the bestiary are rendered at different scales. Small
  // stamps avoid shimmering when a decorative seam falls between pixels.
  const plates: HTMLCanvasElement[] = []
  return (c: C, far = false) => {
    if (typeof document === 'undefined') {
      c.save()
      paint(c)
      c.restore()
      return
    }
    const tx = c.getTransform()
    const px = Math.abs(tx.a * tx.d - tx.b * tx.c) < 5.3 ? 2 : 5
    const index = px + (far ? 1 : 0)
    if (!plates[index]) {
      const surface = document.createElement('canvas')
      surface.width = w * px
      surface.height = h * px
      const g = surface.getContext('2d')
      if (!g) return
      if (far && plates[px]) {
        g.drawImage(plates[px], 0, 0)
      } else {
        g.save()
        g.scale(px, px)
        g.translate(-x, -y)
        g.lineJoin = 'round'
        g.lineCap = 'round'
        paint(g)
        g.restore()
      }
      if (far) {
        g.globalCompositeOperation = 'source-atop'
        g.fillStyle = '#0c111d8e'
        g.fillRect(0, 0, surface.width, surface.height)
      }
      plates[index] = surface
    }
    c.drawImage(plates[index], x, y, w, h)
  }
}

// The cap and greave have independent orientations: during the planted part
// of the gait the foot slides in local space and the knee solves both links.
const greave = stamp(-10, -5, 20, 32, c => {
  draw(c, 'M-4 0L4 -1 4 21 3 24 -3 24 -5 18Z', linear(c, -4, 0, 4, 0, steel), iron, 1.4)
  draw(c, 'M-5 2L5 2 4 18 2 20 -4 19Z', '#190f18', '#643828', 0.9)
  draw(c, 'M-3.1 3L3 3 3 17 -2.7 16Z', linear(c, -3, 0, 3, 0, ['#af2114', '#ff7625', '#ffca46', '#ee3d09']))
  line(c, 'M0 5L0 19M-3 12L4 13', '#392027', 1.2)
  draw(
    c,
    'M-6 3L-2 4 -3 16 -1.2 19 -3 21 -6 15Z',
    linear(c, -6, 9, -2, 9, ['#8292a2', '#495163', '#221d25']),
    iron,
    0.7,
  )
  line(c, 'M-5.8 5L-5.3 14 -3.2 19', '#d3dbd9', 0.48)
  draw(c, 'M2.8 3L6 2 5.3 16 3 21 1 19 2 17Z', '#33282a', iron, 0.8)
  line(c, 'M3.3 5L3.2 15', '#fd9d53', 0.64)
  for (const y of [6, 14, 18.3]) {
    c.save()
    c.translate(0, y)
    draw(c, 'M-6 -1L0 0 5.5 -.6 5.3 1 -1 2 -6 .9Z', linear(c, -6, 0, 6, 0, brass), iron, 0.6)
    rivet(c, -2, 1, 0.56)
    rivet(c, 2, 0.8, 0.42)
    c.restore()
  }
  draw(c, 'M-3 20L3 20 4 24 -4 24Z', linear(c, -4, 21, 4, 21, steel), iron, 1)
  line(c, 'M-2 21L2 21', '#e66b25', 0.75)
})
const piston = stamp(-8, -6, 16, 29, c => {
  draw(c, 'M-5 -2L5 -2 5 17 2 21 -4 20Z', linear(c, -5, 0, 5, 0, steel), iron, 1.3)
  draw(c, 'M-4 2L5.5 0 4 9 2 13 -4 10Z', linear(c, -4, 4, 4, 8, ['#343745', '#59545a', '#282026']), iron, 1)
  line(c, 'M-3 4L-3.3 10 -1 11', '#8da6b6', 0.7)
  draw(c, 'M-3 4L3.3 3 2 7 -2 8Z', '#180f16', '#865130', 0.55)
  line(c, 'M-1.6 6.4L1.7 5.5', '#ff752e', 1)
  draw(c, 'M-6 1L-4 .2 -4 16 -5.7 19Z', linear(c, -6, 0, -4, 0, ['#aa703b', '#ffffcc', '#5b3b33']), iron, 0.5)
  line(c, 'M3.5 9L3.5 15', '#ad6947', 0.65)
  for (const k of [10.5, 13, 16.3]) {
    c.save()
    c.translate(0, k)
    draw(c, 'M-5 -1L5 -1 5 1 -5 1Z', linear(c, -5, 0, 5, 0, brass), iron, 0.64)
    c.restore()
  }
})
const joint = stamp(-10, -10, 20, 20, c => {
  draw(
    c,
    'M-7 5L-8 -3 -5 -7 0 -8 6 -5 7 2 3 7 -2 8Z',
    linear(c, -4, -7, 4, 7, ['#bbc0c6', '#535869', '#292032', '#130c10']),
    iron,
    1.3,
  )
  line(c, 'M-7 0L-7 -3 -4.7 -6.5 0 -7.3 4 -5.5', '#f1e2b9', 0.63)
  ellipse(c, 0, 0, 5.6, 5.6, '#1c1319', linear(c, -3, -5, 4, 5, brass), 0.96)
  ellipse(c, 0, 0, 4.1, 4.1, radial(c, -1, -1, 5.5, ['#fff393', '#ff831c', '#bb2612', '#170b11']))
  for (let i = 0; i < 5; i++) {
    c.rotate(turn / 5)
    line(c, 'M0 -3.9L0 -1.9', '#2b1d21', 1.23)
    rivet(c, 0, -6.3, 0.57)
  }
  draw(c, 'M0 -3L2.8 -.8 1.6 2.3 -1.7 2.3 -2.8 -.8Z', linear(c, -1, -3, 1, 3, steel), iron, 0.5)
  line(c, 'M-2 -.8L0 -2.2 2 -.8', '#fea45c', 0.48)
})
const legAssembly = stamp(-11, -9, 22, 36, c => {
  greave(c)
  joint(c)
})
const pauldron = stamp(-11, -9, 22, 22, c => {
  draw(
    c,
    'M-9 -4L-3 -7 5 -6 9 -3 8 3 3 5 0 10 -3 6 -8 3Z',
    linear(c, -8, -6, 9, 7, ['#a6b0bd', '#414755', '#2b262e', '#121218', '#644337']),
    iron,
    1.22,
  )
  line(c, 'M-8 1L-8 -3 -3 -6 4 -5 7 -3', '#d8ccad', 0.61)
  draw(c, 'M-6 -3L-2 -5 5 -4 6 1 3 3 0 7 -2 4 -5 2Z', linear(c, -4, -5, 2, 6, steel), iron, 0.9)
  draw(c, 'M0 -4L1 -.5 4 0 1 1 0 6 -1 1 -4 -1 -1.5 -1Z', linear(c, -1, -4, 2, 4, brass), iron, 0.54)
  line(c, 'M-4 -1L0 0 1 -1', '#fed187', 0.6)
  line(c, 'M-6 2L-2 4 0 8 3 3 6 1', '#ac4d26', 0.8)
  rivet(c, -6.8, -1.7, 0.83)
  rivet(c, 6.8, -1.2, 0.83)
})
const hoof = stamp(-11, -13, 25, 17, c => {
  // Separated cast-iron toes with curved brass talons.
  draw(
    c,
    'M-8 -.8L-6.2 -7 -2 -10 3 -8 8 -5 11 -.7Q7.5 1 -1 .6L-7 0Z',
    linear(c, -6, -8, 2, 1, ['#677387', '#322d38', '#150f12']),
    iron,
    1.2,
  )
  draw(
    c,
    'M-5 -6L-1 -8 4 -6 2 0 -3 -.5Z',
    linear(c, -4, -6, 1, 0, ['#93a9b5', '#4f4e5e', '#241c23']),
    iron,
    0.7,
  )
  line(c, 'M-7 -2L-3 -1.3 2 -1.2 6 -1', '#d48749', 0.8)
  draw(c, 'M4 -5Q10 -5 12 0Q8 -.2 5 0Z', linear(c, 5, -4, 11, -0.5, brass), iron, 0.74)
  draw(c, 'M-.4 -4Q4.5 -4 6 1L-.8 .4Z', linear(c, 0, -5, 2, 1, steel), iron, 0.65)
  rivet(c, -2.3, -4.2)
  rivet(c, 2, -5.7, 0.5)
  line(c, 'M-4 -6L-2 -7 1 -6.2M1.5 -3Q3.5 -2.1 4 .3', '#ffce7e', 0.56)
})

interface Leg {
  x: number
  y: number // socket relative to chassis
  fx: number
  fy: number // foot center at rest
  bend: number
  delay: number
}
const legs: Leg[] = [
  { x: -22, y: -40, fx: -29, fy: -11, bend: -1, delay: 0.47 },
  { x: 5, y: -38, fx: 5, fy: -9, bend: -1, delay: 0.03 },
  { x: 35, y: -39, fx: 56, fy: -8, bend: 1, delay: 0.55 },
  { x: -38, y: -36, fx: -54, fy: -4, bend: -1, delay: 0.0 },
  { x: -14, y: -33, fx: -21, fy: -2, bend: -1, delay: 0.53 },
  { x: 10, y: -31, fx: 24, fy: -1, bend: 1, delay: 0.08 },
]
function limb(c: C, p: Pose, leg: Leg, bx: number, by: number, tilt: number, far: boolean) {
  const { x, y, bend, delay } = leg
  const dx = x * cos(tilt) - (y + 40) * sin(tilt) + bx
  const dy = (y + 40) * cos(tilt) + x * sin(tilt) + by - 40
  const beat = (p.stride / turn + delay + 1) % 1
  const swing = max(0, (beat - 0.62) / 0.38)
  const stride = swing > 0 ? 2 * swing * swing * (3 - 2 * swing) - 1 : 1 - (2 * beat) / 0.62
  const lift = sin(swing * PI) * p.walk
  const footX = leg.fx + stride * 8.6 * p.walk
  const footY = leg.fy - lift * 6.4
  const toe = -0.26 * sin(swing * turn) * p.walk
  // Law of cosines. The shin piston can telescope at full extension.
  const ax = footX - 0.6 + 6 * sin(toe),
    ay = footY - 6 * cos(toe)
  const vx = ax - dx,
    vy = ay - dy
  const dist = max(0.001, hypot(vx, vy))
  const upper = 17.4,
    lower = 21.2
  const f = (dist * dist + upper * upper - lower * lower) / (2 * dist)
  const j = bend * sqrt(max(0, upper * upper - f * f))
  const kx = dx + (vx * f + vy * j) / dist
  const ky = dy + (vy * f - vx * j) / dist
  const z = far ? 0.86 : 1
  c.save()
  c.translate(footX, footY)
  c.rotate(toe)
  c.scale(z, z)
  hoof(c, far)
  c.restore()
  c.save()
  c.translate(dx, dy)
  c.rotate(atan2(dx - kx, ky - dy))
  c.scale(z, hypot(kx - dx, ky - dy) / 19)
  piston(c, far)
  c.restore()
  c.save()
  c.translate(kx, ky)
  c.rotate(atan2(kx - ax, ay - ky))
  c.scale(z, hypot(ax - kx, ay - ky) / 23)
  if (p.detail) {
    greave(c, far)
    c.restore()
    c.save()
    c.translate(kx, ky)
    c.scale(z, z)
    c.rotate((vx * bend * 0.04 + 0.15) * bend)
    joint(c, far)
  } else legAssembly(c, far)
  c.restore()
  if (!far) {
    c.save()
    c.translate(dx, dy)
    c.scale(1.05, 1.05)
    c.rotate(atan2(dx - kx, ky - dy) * 0.38)
    pauldron(c)
    c.restore()
  }
}

// Crenellated stacks. The opening is offset towards the back, showing the hot lip.
const chimney = stamp(-11, -9, 22, 51, c => {
  draw(
    c,
    'M-6 2L5 2 7.4 33 8 39 -8.6 39 -8 29Z',
    linear(c, -8, 0, 8, 0, ['#141823', '#536176', '#393744', '#271a22', '#121017']),
    iron,
    1.3,
  )
  draw(c, 'M-5 5L-2 5 -3 32 -7 33Z', '#8396a437')
  for (let i = -1; i <= 1; i++) {
    c.save()
    c.translate(i * 3.47, 0)
    draw(c, 'M-1.6 25L-1.1 12 0 9 1.2 12 1.54 25Z', '#141018', '#694630', 0.42)
    draw(
      c,
      'M-.77 24L-.56 12.5 0 11 .68 12.6 1 24Z',
      linear(c, 0, 11, 0, 23, ['#ffdc6b', '#fb551d', '#9e1d10', '#281722']),
    )
    line(c, 'M-.12 12L-.33 16.8', '#ffe77e', 0.38)
    c.restore()
  }
  for (const k of [6, 21, 24, 27.5, 35]) {
    c.save()
    c.translate(0, k)
    c.scale(1 + k * 0.007, 1)
    draw(
      c,
      'M-6.5 -1.7L-3 -.5 2 -.3 6 -1.6 6.5 .4 1 2 -2.7 1.8 -7 .8Z',
      linear(c, -6, -2, 7, 0, brass),
      iron,
      0.7,
    )
    line(c, 'M-6 -.8L-2 .4 1 .6', '#ffd884', 0.44)
    rivet(c, -2, 1.1, 0.38)
    rivet(c, 2, 1, 0.38)
    c.restore()
  }
  mirror(c, side => {
    draw(c, 'M4.6 4L6.5 5 7.8 25 6.1 24Z', side < 0 ? '#687a8e' : '#271d24', '#21171e', 0.6)
    line(c, 'M5 5L6 20', side < 0 ? '#cfddd7' : '#9b7153', 0.48)
    draw(c, 'M4.5 1L8.7 -7 8.3 2 6.2 4Z', linear(c, 5, -4, 8, -3, brass), iron, 0.78)
  })
  draw(c, 'M-8 -1.3Q-6 -5.7 7.7 -1.8L7.1 3.1Q1 6 -8 2.5Z', linear(c, -8, -1, 7, 1, steel), iron, 1.2)
  ellipse(c, 0, -1.7, 7.9, 2.4, '#291019', linear(c, -5, -3, 4, 0, brass), 1.2)
  ellipse(c, 0, -1, 6.7, 1.6, radial(c, 0.1, -0.8, 6.8, ['#ffe473', '#ff8a2c', '#ee340f', '#7a130f']))
  draw(c, 'M-7 -.2L-5 0 -3 2 1 2.4 4 1.5 7 .3 7 3 2 5 -3 4.1 -7 2Z', linear(c, -7, 0, 7, 0, brass), iron, 0.7)
  for (const x of [-5, -1, 3.8]) {
    c.save()
    c.translate(x, 2 - 0.05 * x * x)
    draw(c, 'M-1.5 2L-1.1 -1 0 -4.4 1.1 -1 1.3 2 0 3Z', linear(c, -2, 0, 2, 0, steel), iron, 0.5)
    line(c, 'M-1.1 -.7L0 -3.2 .3 -.6', '#ffb956', 0.5)
    c.restore()
  }
})
// A gothic lancet with two lights, trefoil and glowing tracery.
const lancet = stamp(-9, -16, 18, 33, c => {
  draw(
    c,
    'M-6.8 14L-6.8 -2C-6.7 -8 -2 -12 0 -14.1Q6.6 -8 6.6 -2L6.7 14Z',
    '#100e15',
    linear(c, -6, -7, 6, 9, brass),
    1.33,
  )
  draw(
    c,
    'M-5 12L-5.2 -1Q-5.4 -6.8 0 -11.8C5 -6 5.2 -4.2 5.1 -.7L5 12Z',
    linear(c, 0, -12, 0, 12, ['#7f190d', '#ee3d0c', '#eb4e0e', '#ffad38', '#f97617', '#c1270a']),
    '#3a1916',
    0.59,
  )
  line(c, 'M-4.1 8L-4.1 1 -2.6 -3 -1.3 1 -1.3 10 M1 9L1 1 2.3 -2 3.9 .1 4 9', '#ffd15a', 0.6)
  line(
    c,
    'M-5.6 1Q-5 -3 -2.2 -5Q0 -2 0 1Q.1 -3 2.1 -5Q5.5 -2 5.3 1 M0 1L0 13M-5.2 7L5.1 7 M-5.1 10.4L5 10.4',
    '#321a1b',
    1.18,
  )
  ellipse(c, 0, -6.8, 1.63, 2, '#ffb239', '#482123', 0.9)
  line(c, 'M-4.9 1Q-2 2 0 4Q2 2 5 1M-3.1 2L-3.2 6.8M2.9 2L3.2 7', '#3a171b99', 0.51)
  line(c, 'M-6 9L-6 -2C-5 -9 -1 -11 0 -13.1', '#ffa543', 0.62)
  draw(c, 'M-7 12L7 12 7.4 14 -7.7 14Z', linear(c, -7, 12, 8, 13, brass), iron, 0.73)
  rivet(c, -4.7, 13.2)
  rivet(c, 3.8, 13.2, 0.53)
})
const pillar = stamp(-6, -28, 12, 52, c => {
  draw(
    c,
    'M-4 18L-2 6 -2.3 -10 -3.3 -12 -1.4 -15 0 -25 1.5 -15 3 -12 2 -8 2.5 6 4.2 18Z',
    linear(c, -3, 0, 3.5, 0, ['#130e14', '#8d9096', '#4c4a56', '#302331', '#1e1a20']),
    iron,
    0.85,
  )
  line(c, 'M-1.5 17L-.9 6 -1 -11 0 -20', '#e3c696', 0.72)
  line(c, 'M.9 -8L1 7 2.1 15', '#a34822', 0.67)
  for (const y of [-12, -9, 7, 15]) {
    c.save()
    c.translate(0, y)
    c.scale(y > 10 ? 1.32 : 1, 1)
    draw(c, 'M-3.1 -1L0 0 3 -1 2.7 1 0 2 -3 .8Z', linear(c, -3, 0, 3, 1, brass), iron, 0.6)
    c.restore()
  }
  draw(c, 'M-3.7 21L0 9 4.1 20 1.4 18 0 22 -1.8 18Z', linear(c, -5, 13, 4, 21, brass), iron, 0.72)
})
const hull = stamp(-62, -85, 123, 71, c => {
  // A low ribbed carapace is seen under the nave.
  draw(
    c,
    'M-49 -50Q-43 -72 -17 -72L18 -68 43 -60 49 -46 41 -29 17 -24 -34 -29 -46 -37Z',
    linear(c, -8, -64, -11, -27, ['#636678', '#392a34', '#211723', '#0a0c15']),
    iron,
    2,
  )
  draw(
    c,
    'M-48 -48L12 -42 48 -46 45 -33 15 -26 -35 -32 -46 -37Z',
    linear(c, -14, -44, -14, -27, ['#221d26', '#1a1117', '#461717', '#130f15']),
    iron,
    1.35,
  )
  draw(
    c,
    'M-46 -41L7 -35 42 -39 37 -31 14 -29 -34 -35 -44 -36Z',
    linear(c, 0, -39, 0, -32, ['#661b13', '#f94007', '#fd902e', '#ff4514', '#5b1715']),
    iron,
    1.1,
  )
  for (let i = 0; i < 8; i++) {
    c.save()
    c.translate(-41 + i * 7.3, -39 + i * 0.8)
    c.rotate(0.1)
    draw(c, 'M-2 -2L1.3 -2 3.7 6 -1 5Z', linear(c, -2, -1, 3, 1, steel), iron, 0.6)
    c.restore()
  }
  draw(c, 'M-45 -36L15 -30 46 -36 42 -31 14 -25 -36 -31Z', linear(c, -39, -44, -4, -27, brass), iron, 1.12)
  line(c, 'M-44 -35L11 -29 38 -34', '#ed8d3e', 0.62)
  // Sloped roof and two bracing ribs.
  draw(
    c,
    'M-48 -69L-34 -80 -12 -77 -4 -82 16 -78 32 -71 41 -58 -20 -56Z',
    linear(c, 3, -80, -4, -59, ['#292734', '#586982', '#2a2934', '#16171e']),
    iron,
    1.4,
  )
  line(c, 'M-46 -68L-34 -78 -18 -76M-23 -66L-6 -80 2 -78M-3 -64L11 -76 24 -71', '#8c9ca6', 0.82)
  for (let i = 0; i < 8; i++) {
    c.save()
    c.translate(-42 + i * 6.4, -67 + i * 0.5)
    line(c, 'M0 0L12 -9', '#221b20', 1)
    line(c, 'M0 1L9 -6', '#a0704a', 0.67)
    c.restore()
  }
  // Hammered seams, patchwork and rust across the roof.
  draw(c, 'M-32 -73L-27 -77 -22 -76 -27 -72Z', '#4a4546', '#24212a', 0.6)
  draw(c, 'M-7 -74L-1 -79 3 -77 3 -73 -3 -70Z', '#364055', '#211f28', 0.65)
  line(c, 'M-23 -72L-19 -73 4 -71M-4 -76L-2 -78M-37 -72L-34 -75', '#1d1b22', 0.78)
  for (let i = 0; i < 8; i++) rivet(c, -33 + i * 4.8, -73 + 1.6 * sin(i * 0.36), 0.42)
  // Crooked exhaust pipe and crescent-shaped rear flying buttress.
  draw(
    c,
    'M-41 -45Q-58 -47 -53 -64Q-51 -69 -46 -71Q-39 -68 -44 -58Q-45 -53 -39 -53Z',
    linear(c, -54, -66, -44, -51, brass),
    iron,
    1.25,
  )
  line(c, 'M-48 -68Q-56 -61 -49 -53L-42 -50', '#f8c880', 0.61)
  draw(
    c,
    'M-37 -45Q-53 -48 -57 -74Q-45 -58 -27 -59L-30 -55Q-46 -56 -51 -64Q-48 -51 -33 -52Z',
    linear(c, -52, -68, -35, -48, steel),
    iron,
    1.1,
  )
  line(c, 'M-56 -70Q-52 -62 -40 -60M-52 -61Q-48 -49 -37 -50', '#efc281', 0.67)
  // Church wall in receding perspective.
  c.save()
  c.translate(-17, -56)
  c.transform(1, 0.109, 0, 1, 0, 0)
  draw(
    c,
    'M-28 15L-27 -13 -18 -14 -11 -17 -4 -15 0 -20 13 -15 20 -17 32 -13 31 16Z',
    linear(c, 0, -18, 0, 16, ['#444f63', '#373542', '#18171e', '#391f20']),
    iron,
    1.3,
  )
  draw(
    c,
    'M-29 -12L-29 -14 -17 -15 -10 -18 1 -17 12 -16 26 -18 28 -13 6 -10Z',
    linear(c, -13, -18, -14, -12, ['#31303a', '#765342', '#bd955e', '#63402c', '#2b1d24']),
    iron,
    0.7,
  )
  line(c, 'M-28 -13L-12 -14 0 -15 26 -16', '#caa875', 0.77)
  for (let i = 0; i < 12; i++) {
    c.save()
    c.translate(-25 + i * 4.45, -13.7 + 0.67 * sin(i * 1.6))
    draw(c, 'M-2 -2L0 -3 1 -2 1.6 0 -1.1 0Z', '#433639', iron, 0.48)
    rivet(c, 0.1, -1.6, 0.4)
    c.restore()
  }
  for (const x of [-16, 0, 16]) {
    c.save()
    c.translate(x, 0.8)
    glow(c, 0, 3, 14, '#dc330dbc')
    lancet(c)
    c.restore()
  }
  for (const i of [-24, -8, 8, 24]) {
    c.save()
    c.translate(i, 0)
    c.scale(i === -8 ? 1.05 : 1, i === -8 ? 1.05 : 0.9)
    pillar(c)
    c.restore()
  }
  draw(
    c,
    'M-29 13L27 13 29 18 -26 18 -31 15Z',
    linear(c, 0, 13, 0, 18, ['#c89156', '#734233', '#40252a', '#1a1015']),
    iron,
    1.1,
  )
  line(c, 'M-29 14L28 14', '#ffc67b', 0.62)
  for (let i = 0; i < 8; i++) rivet(c, -24 + i * 6.6, 15.75, 0.85)
  c.restore()
  // Gouges and alternating bands of old soot across the hammer-finished metal.
  c.save()
  c.globalCompositeOperation = 'source-atop'
  for (let i = 0; i < 245; i++) {
    const x = -54 + sin(i * 41.7) * 11 + ((i * 57) % 67)
    const y = -78 + ((i * 31.7) % 54)
    const len = 0.21 + 1.5 * cos(i * 27.3) ** 2
    ellipse(c, x, y, len, 0.12 + 0.23 * sin(i * 5) ** 2, i % 5 === 0 ? '#e4b78247' : '#100f1668')
  }
  c.fillStyle = linear(c, -31, -71, -19, -39, ['#11102018', '#3377910e', '#33070604', '#1e0f1982'])
  c.fillRect(-57, -80, 64, 57)
  c.restore()
  // Lower cooling manifold.
  line(c, 'M-47 -51Q-49 -40 -38 -39L4 -34Q10 -34 11 -29', '#100f14', 4)
  line(c, 'M-47 -51Q-49 -40 -38 -39L4 -34Q10 -34 11 -29', '#835235', 2.45)
  line(c, 'M-47.4 -50Q-48 -41 -37 -40L4 -35', '#deb679', 0.61)
  for (let i = 0; i < 7; i++) {
    c.save()
    c.translate(-42 + i * 7.6, -40 + i * 0.97)
    line(c, 'M1 -2L0 2', '#21171a', 2.3)
    line(c, 'M1 -1.9L0 1.5', '#989da0', 0.83)
    c.restore()
  }
})

const opening =
  'M-15.5 10L-15.5 -.2C-15.5 -11 -7 -19 0 -24C8 -18 15.5 -11 15.5 -.2L15.5 10Q13 17 0 18Q-13 17 -15.5 10Z'
const portal = stamp(-34, -43, 68, 72, c => {
  // The supporting arch is set back above the pair of furnace doors.
  draw(
    c,
    'M-23 13L-23 0Q-22 -13 -14 -18L-11 -26 -7 -24 0 -36 7 -25 12 -27 13 -20Q24 -10 23 0L23 14 12 20 1 24 -13 21Z',
    linear(c, -22, -9, 24, 7, ['#100d17', '#536072', '#6f7984', '#302932', '#12131b']),
    iron,
    1.8,
  )
  draw(
    c,
    'M-21 13L-20 -1Q-20 -16 0 -30Q19 -17 20 -1L21 12Q13 21 0 21Q-13 21 -21 13Z',
    linear(c, -18, -21, 10, 19, ['#e8c285', '#90603b', '#483029', '#96603c', '#4e2f26']),
    iron,
    1.13,
  )
  line(c, 'M-20 1Q-20 -15 .5 -29C9 -20 17 -17 19 -6', '#f3d09d', 0.73)
  draw(
    c,
    'M-17.5 10L-17.5 0Q-18 -14 0 -26.5Q17.8 -15 17.8 -.5L17.6 10Q15 19 .2 19Q-13 19 -17.5 10Z',
    linear(c, -12, -12, 6, 18, ['#36323a', '#18141d', '#35212a', '#1a1117']),
    iron,
    0.86,
  )
  draw(c, opening, '#5b0d0e', '#ff932a', 0.91)
  mirror(c, side => {
    // A fluted wing, raised like the end of a medieval visor.
    draw(
      c,
      'M12 -18Q24 -17 28 -31Q28 -13 17 -8L14 -10Q23 -17 25 -22Q22 -16 12 -14Z',
      linear(c, 12, -10, 28, -27, ['#341f22', '#845535', '#c8aaa0', '#716061', '#eee5c8']),
      iron,
      1.3,
    )
    line(c, 'M13 -17Q23 -16 27 -27', '#ecc28e', 0.81)
    draw(
      c,
      'M17 -13L19 -15Q19 -25 16 -31Q23 -25 23 -16L26 -13 23 -11 24 -5 19 -3Z',
      linear(c, 18, -22, 24, -15, steel),
      iron,
      1.06,
    )
    line(c, 'M18 -27Q21 -23 20 -17L22 -14M22 -11L21 -7', '#ffcf81', 0.81)
    draw(
      c,
      'M19 11L17 2 18 -13 23 -9 26 -6 21 0 21 8 25 12 21 18Z',
      linear(c, 17, -3, 24, -3, brass),
      iron,
      0.88,
    )
    draw(c, 'M18 -10L19 -6 23 -8 19 -3 19 8 16 11 17 -2Z', side < 0 ? '#697585' : '#312831', iron, 0.87)
    line(c, 'M18 -4L18 6 16 11', '#ffae4d', 0.63)
    for (const [x, y] of [
      [22, -7],
      [20, 3],
      [21, 11],
      [10, -20],
      [14, -15],
    ])
      rivet(c, x, y, 0.86)
    // Gracefully recurved spurs, hooked inward.
    draw(c, 'M18 10Q26 6 29 -6Q31 12 17 16L13 16Z', linear(c, 18, 8, 29, 6, steel), iron, 1)
    line(c, 'M20 10Q27 6 28 -1', '#f9d192', 0.7)
    line(c, 'M24 12Q27 10 29 4', '#ab5f35', 0.64)
  })
  // Lantern finial and diamond-shaped empty keyhole.
  draw(c, 'M-5 -23L-8 -31 -3 -28 0 -39 3 -28 8 -31 5 -23 0 -18Z', linear(c, -7, -31, 5, -25, brass), iron, 1.1)
  draw(c, 'M-3.5 -25L0 -33 3.5 -25 0 -20Z', '#2a1218', iron, 0.55)
  draw(c, 'M-1.6 -25L0 -29.5 1.65 -25 0 -22Z', '#ff9626')
  line(c, 'M0 -27L0 -23.5', '#fff5a0', 0.69)
})
const door = stamp(-2, -27, 23, 50, c => {
  // One half of the multifaceted cast-iron grille.
  draw(
    c,
    'M.7 -23Q16 -12 16 -.5L16 11Q12 18 2 17L.8 12.5 3.6 7 6 2 2.8 -6 .3 -11Z',
    linear(c, 0, -13, 15, 12, ['#11121b', '#8595a3', '#42414d', '#422026', '#100f17']),
    '#130c15',
    1.25,
  )
  draw(c, 'M1 -20L2 -13 6 -6 11 -3 10 -11Z', linear(c, 2, -14, 8, -4, steel), iron, 0.72)
  draw(
    c,
    'M1 -15L5 -12 13 -6 14 -1 8 2 3 -1Z',
    linear(c, 3, -7, 14, -3, ['#281319', '#582219', '#170f16']),
    iron,
    1,
  )
  draw(c, 'M2 -12L12 -7 13 -2 6 0Z', linear(c, 3, -6, 13, -5, ['#ffce37', '#ff8c17', '#ec430d', '#971706']))
  line(c, 'M6 -10L8 -.4M9 -8L11 -1.6', '#29171b', 1.05)
  draw(
    c,
    'M.7 -15L14 -8 13 -5 8 -7 2 -9Z',
    linear(c, 2, -12, 10, -4, ['#ffbd67', '#936040', '#2a2029', '#4f4646']),
    iron,
    0.72,
  )
  line(c, 'M2 -9L8 -7 12 -5', '#fdb259', 0.58)
  draw(
    c,
    'M4 1L12 -2 15 -5 14 1 9 5 5 5 2 8Z',
    linear(c, 5, -1, 8, 6, ['#f8d499', '#98542d', '#31232d', '#2a1b22']),
    iron,
    0.98,
  )
  line(c, 'M5 1L12 -1.1 14.5 -4', '#dad0b6', 0.72)
  for (const x of [3, 7, 11]) {
    c.save()
    c.translate(x, 5 - 0.3 * x)
    draw(c, 'M0 10L.2 4 2 3 2 9Z', '#fc6a14', '#21141b', 0.86)
    c.restore()
  }
  draw(
    c,
    'M1.3 -22L4 -17 4 -14 8 -10 4 -10 6 -5 4 -5 7 2 4.5 5 2.5 10 2.4 15 0 14 .6 8 3.5 2 .3 -6Z',
    linear(c, -0.2, 0, 7, 0, brass),
    iron,
    0.85,
  )
  line(c, 'M1.2 -20L1.3 -8 4 2 1.8 7', '#ffb443', 0.75)
  draw(c, 'M14 -9L18 -8 19 4 16 12 13 9Z', linear(c, 13, 1, 19, 1, steel), iron, 0.91)
  for (const i of [-5, 6]) {
    c.save()
    c.translate(16, i)
    draw(c, 'M-2.8 -2L3 -1 3 2 -2.6 2Z', linear(c, -3, 0, 3, 0, brass), iron, 0.7)
    rivet(c, -1, 0, 0.7)
    c.restore()
  }
  rivet(c, 8, 1, 0.76)
  rivet(c, 9, -11, 0.7)
  rivet(c, 4, -13, 0.45)
})
const mandible = stamp(-23, -10, 46, 24, c => {
  draw(
    c,
    'M-20 -5L-11 -1 0 0 10 -.6 20 -6 16 3 5 7 0 11 -6 7 -16 2Z',
    linear(c, -18, 0, 18, 4, steel),
    iron,
    1.43,
  )
  mirror(c, () => {
    draw(
      c,
      'M.5 4L6 -6 6 0 10 -8 11 -1 16 -7 17 -2 11 3 2 7Z',
      linear(c, 3, -3, 7, 5, ['#ffd581', '#bc7340', '#633626', '#261721']),
      iron,
      0.82,
    )
    line(c, 'M2 2L5 -3 6 .8 10 -5 11 0 16 -5', '#ffbd5b', 0.59)
    draw(c, 'M11 4Q13 -1 22 -6L16 3 9 6Z', linear(c, 15, -6, 17, 4, steel), iron, 0.85)
    rivet(c, 14.4, 1, 0.74)
  })
  draw(c, 'M-5 3L0 -4 5 3 0 10Z', linear(c, -3, -5, 2, 9, brass), iron, 1)
  draw(c, 'M-2.4 3L0 -.2 2.5 3 0 7Z', '#41121a', iron, 0.61)
  line(c, 'M0 1L0 5', '#ffa429', 1.05)
})
// The sun wheel behind the portcullis. Its spokes are casting moulds.
const wheel = stamp(-18, -18, 36, 36, c => {
  ellipse(c, 0, 0, 14.85, 14.85, '#520e12', '#ffce46', 0.78)
  ellipse(c, 0, 0, 12.9, 12.9, '#fe6a13', '#c12c0f', 1.2)
  for (let i = 0; i < 12; i++) {
    c.rotate(turn / 12)
    draw(
      c,
      'M-.8 -7Q-2 -10 .7 -13L-.2 -16 2.6 -15Q.7 -12 3.1 -10L2.6 -6Z',
      linear(c, -2, -10, 2, -10, ['#502018', '#ff9434', '#aa2915', '#471015']),
      iron,
      0.45,
    )
    line(c, 'M-.1 -8L1 -11.9', '#fff652', 0.49)
    ellipse(c, 0, -13, 0.76, 0.76, '#ffb438')
  }
  ellipse(c, 0, 0, 9.3, 9.3, '#ffac29', '#861008', 0.84)
  ellipse(c, 0, 0, 8.1, 8.1, '#ffee6b', '#ffcf26', 0.8)
})

const ashCloud = stamp(-11, -9, 22, 18, c => {
  for (const [x, y, r] of [
    [-5, 1, 6],
    [-3, -2, 6],
    [1, -1, 7],
    [4, 2, 6],
    [6, -3, 4],
    [-1, 4, 5],
  ]) {
    ellipse(c, x, y, r, r, radial(c, x, y, r, ['#211b20cd', '#1f1b1dbd', '#33272d97', '#45363700']))
  }
})
const plume = stamp(-13, -26, 26, 34, c => {
  glow(c, 0, -6, 12, '#fc440cbc')
  draw(
    c,
    'M-6 1Q-9 -4 -5 -11Q-6 -6 -3 -5C-3 -10 3 -12 -3 -21C5 -16 2 -12 6 -9Q8 -6 5 1Z',
    linear(c, 0, -17, 0, 1, ['#da150005', '#ef360876', '#ff5e0ab4', '#ffcb4d']),
  )
  draw(c, 'M-4 0Q-1 -3 -2 -7L.5 -4Q4 -6 3.2 -10Q7 -5 3 1Z', '#fff681cd')
})
const stacks = [
  { x: -40, y: -83, s: 0.67, lean: -0.22 },
  { x: -27, y: -94, s: 0.99, lean: -0.17 },
  { x: -9, y: -85, s: 0.73, lean: -0.12 },
  { x: 8, y: -89, s: 0.74, lean: -0.11 },
]
// The old kings' effigies are still visible inside the glowing glass.
const effigy = stamp(-6, -9, 12, 19, c => {
  draw(
    c,
    'M-4.9 8L-3.1 3 -1.5 2 -3.2 -1 -4.1 -6 -1.6 -4 0 -7 1.5 -4 4.1 -6.5 3 -2 1.9 2 3.2 3 4.6 8 0 6Z',
    linear(c, 0, -6, 0, 8, ['#49120e', '#5f1516', '#ac2b0d', '#e5460500']),
  )
  draw(c, 'M-3.4 -2L0 -3 3.3 -2 1.9 -1 0 -.5 -2 -1Z', '#f4851b')
  line(c, 'M-2.7 -.2L-.9 .6M1.1 .6L2.6 -.2M-.6 3L0 2 1 3', '#ffda67', 0.62)
})
const nave = stamp(-62, -105, 124, 84, c => {
  for (let i = stacks.length - 1; i >= 0; i--) {
    const { x, y, s, lean } = stacks[i]
    c.save()
    c.translate(x, y)
    c.rotate(lean)
    c.scale(s, s)
    chimney(c)
    c.restore()
  }
  hull(c)
  c.save()
  c.translate(28, -49)
  c.transform(0.95, -0.14, 0, 1, 0, 0)
  portal(c)
  c.restore()
})
function smoke(c: C, t: number, heat: number, i: number, detail: boolean) {
  c.save()
  const anchor = stacks[i]
  c.translate(anchor.x, anchor.y)
  c.scale(anchor.s, anchor.s)
  const time = t * (0.84 + i * 0.035) + i * 0.79
  // Wind shears the exhaust downwind towards the rear.
  const count = detail ? 5 : 2
  for (let k = count - 1; k >= 0; k--) {
    const u = (time + k / count) % 1
    const radius = (detail ? 0.62 : 0.82) + 1.22 * u
    c.save()
    c.globalAlpha *= (1 - u * u) * 0.86
    c.translate(-u * (14 + 17 * u) + sin(t * 3 + i + u * 7) * 2, -1 - u * (9 + 2 * heat))
    c.rotate(-u * 2)
    c.scale(radius, radius * 0.7)
    ashCloud(c)
    c.restore()
  }
  c.restore()
}
function stack(c: C, t: number, heat: number, i: number, detail: boolean) {
  const { x, y, s, lean } = stacks[i]
  c.save()
  c.translate(x, y)
  c.rotate(lean)
  c.scale(s, s)
  const fire = 0.22 + 0.43 * heat + 0.09 * sin(t * 7 + i * 2) + 0.09 * sin(17 * t + i)
  c.save()
  c.translate(0, -1.7)
  c.transform(1, 0, 0.4 + 0.14 * sin(t * 6 + i), fire, 0, 0)
  plume(c)
  c.restore()
  for (let j = 0; j < (detail ? 4 : 2); j++) {
    const u = (t * (0.82 + j * 0.16) + j * 0.34 + i * 0.29) % 1
    const x = sin(j * 3 + t + u * 3) * 4 - 13 * u * u
    const y = -2.6 - u * (11 + 7 * heat)
    ellipse(c, x, y, 0.3 + 0.36 * (1 - u), 0.67 + 0.55 * (1 - u), u > 0.43 ? '#ff741b' : '#ffe267')
  }
  c.restore()
}
function molten(c: C, t: number, dx: number, y: number, len: number, width: number) {
  c.save()
  c.translate(dx, y)
  const sway = sin(t * 3 + dx) * 1.3 + 0.41 * sin(t * 7)
  const life = (t * 1.27 + 7 + dx * 0.17) % 1
  const size = len * (0.81 + 0.16 * sin(t * 5 + dx) + 0.09 * sin(t * 12 - dx))
  c.scale(width, 1)
  c.beginPath()
  c.moveTo(-2, 0)
  c.bezierCurveTo(-0.8, size * 0.25, -1 + sway, size * 0.72, sway - 0.4, size)
  c.quadraticCurveTo(sway, size + 1, sway + 0.5, size - 0.7)
  c.bezierCurveTo(0.8 + sway, size * 0.69, 0.8, size * 0.1, 2, -0.4)
  c.closePath()
  c.fillStyle = linear(c, 0, 0, 0, size, ['#ff4811', '#ffbc32', '#ffda4c', '#ff4518'])
  c.fill()
  c.strokeStyle = '#e7300a'
  c.lineWidth = 0.47
  c.stroke()
  c.beginPath()
  c.moveTo(0, 0.1)
  c.quadraticCurveTo(0, size * 0.44, sway, size * 0.85)
  c.strokeStyle = '#fffab0'
  c.lineWidth = 0.55
  c.stroke()
  c.globalAlpha *= 1 - life * life
  ellipse(c, sway - 0.8 * life, size + 1 + life * life * 7.7, 0.73, 1.32, '#ffb928', '#f3350c', 0.4)
  c.restore()
}
function forge(c: C, t: number, p: Pose, intensity: number, strain: number) {
  const cast = p.cast,
    open = p.phase > 1
  const pulse = sin(t * 7.4) * 0.06 + sin(t * 11.7) * 0.035 + sin(t * 4.3) * 0.06
  c.save()
  c.translate(28, -49)
  c.transform(0.95, -0.14, 0, 1, 0, 0)
  c.save()
  c.clip(path(opening))
  draw(c, opening, radial(c, 0, 0, 21, ['#fffbb0', '#ffc631', '#ff7215', '#ef2808', '#5f0d12']))
  c.save()
  c.translate(0, -0.8)
  c.rotate(t * 0.57 + cast * 0.43)
  wheel(c)
  c.restore()
  if (open && p.detail) {
    for (let i = 0; i < 8; i++) {
      const u = (t * 0.9 + i / 8) % 1
      const x = sin(i * 4.8 + u * 3) * 14
      ellipse(c, x, 14 - u * 32, 0.36 + 0.5 * (1 - u), 1.2, '#fff78b')
    }
    c.save()
    c.rotate(-t * 1.24)
    for (let i = 0; i < 5; i++) {
      c.rotate(turn / 5)
      const k = 1 + pulse * 0.5 + sin(t * 5 + i) * 0.12
      c.save()
      c.scale(k, k)
      draw(c, 'M-6 -3Q-7 -8 -2 -9Q-4 -8 2 -5Q-1 -3 -6 -3Z', '#ff8f10')
      draw(c, 'M-6 -3Q-6 -7 -3 -8Q-4 -6 1 -5Q-4 -3 -6 -3Z', '#fff57d')
      c.restore()
    }
    c.restore()
  }
  const radius = (open ? 7.6 : 5.6) + cast * 2.7 + pulse * 5
  ellipse(c, 0, -1, radius, radius, radial(c, 0, -1, radius, ['#ffffff', '#fffde8', '#fff690', '#ff9e1d']))
  c.restore()
  // Nonlinear motion of twin gates about their pins. A slit of white fire
  // remains visible even with the gates sealed.
  const gate = open
    ? 0.94 - 0.2 * strain + 0.02 * sin(t * 3.1) + cast * 0.22
    : 0.05 + 0.38 * strain + pulse * 0.08 + cast * 0.28
  mirror(c, () => {
    c.translate(15.7, 0)
    c.transform(cos(gate * 1.31), sin(gate * 1.24) * 0.16, 0, 1, 0, 0)
    c.translate(-15.7, 0)
    door(c)
  })
  if (open) {
    // Reflected flame on the cheeks, then the stream running behind the jaw.
    if (p.detail) {
      molten(c, t, -5, 9, 13, 1.63)
      molten(c, t, 7, 10, 9, 0.9)
    }
    molten(c, t, 1.6, 8, 19, 1.26)
    glow(c, 0, 5, 21, '#ff910758')
  }
  c.save()
  c.translate(0, (open ? 18.4 - strain : 13 + strain) + cast * 2.2 + pulse * 2)
  mandible(c)
  c.restore()
  if (open) {
    molten(c, t, -7, 19, 10, 0.64)
    molten(c, t, 5, 22, 15, 1)
    if (p.detail) molten(c, t, 11, 18, 8, 0.52)
  }
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha *= 0.47 + pulse + 0.23 * cast
  if (open) {
    glow(c, 0, 0, 25, '#fe6a1e9e')
    glow(c, 0, -1, 12 + cast * 7, '#ffdd8775')
    c.save()
    c.scale(1, 0.065 + 0.031 * cast)
    glow(c, 0, -10, 30 + 17 * cast, '#fff6aaaa')
    c.restore()
  } else glow(c, 0, -2, 14 + cast * 10, '#fd381297')
  if (cast > 0.02) {
    c.globalAlpha *= cast
    // The white flare narrows into a jet before the blast.
    draw(c, 'M-1 -5Q11 -1 46 -.8Q18 1 0 4Z', linear(c, 0, 0, 46, 0, ['#fffbbdda', '#ffc15586', '#ff330000']))
    const q = 12 + cast * 22
    const light = linear(c, 0, 0, 0, -19, ['#fffbcaa9', '#ffab387a', '#ff450000'])
    c.rotate(-t * 0.28)
    for (let i = 0; i < 8; i++) {
      c.rotate(PI / 4)
      c.save()
      c.scale(0.81 + sin(i * 3 + t) * 0.36, q * 0.053)
      draw(c, 'M-1 0L0 -19 1 0Z', light)
      c.restore()
    }
  }
  c.restore()
  const sparks = p.detail ? (open ? 16 : 6) : open ? 8 : 3
  for (let j = 0; j < sparks; j++) {
    const a = turn * (j * 0.38) + 0.25 * sin(t * 4 + j)
    const u = (t * (0.73 + 0.26 * cos(j * 9)) + j * 0.327) % 1
    const r = (open ? 9 : 4) + u * (12 + 8 * cast)
    const x = cos(a) * r + u * 6,
      y = sin(a) * r - u * u * 12
    c.save()
    c.globalAlpha *= 1 - u * u
    c.translate(x, y)
    c.rotate(a)
    ellipse(c, 0, 0, 0.45 + 0.86 * u + 0.48 * intensity, 0.38, j % 3 === 0 ? '#ffd652' : '#ff751b')
    c.restore()
  }
  c.restore()
}
// A length of torn processional silk and its two tarnished gold stripes.
function sash(c: C, t: number, walk: number) {
  c.save()
  c.translate(-46, -55)
  const a = sin(t * 3.1) * 1.86 + sin(t * 7.2) * 0.41
  const b = cos(t * 3.1 - 0.27) * 2.1
  const x = -26 - walk * 4
  c.beginPath()
  c.moveTo(1, -2)
  c.bezierCurveTo(-7, 1, -9, a - 5, -16, a - 1)
  c.quadraticCurveTo(-19, b + 2, x, b)
  c.lineTo(x + 6, b + 3)
  c.lineTo(x + 4, b + 5)
  c.lineTo(x + 11, b + 4)
  c.quadraticCurveTo(-18, 13 + b, x + 1, 14 + b)
  c.bezierCurveTo(-12, 10 + a, -9, 6, 1, 4)
  c.closePath()
  c.fillStyle = linear(c, -4, -1, -21, 6, ['#32101a', '#b33828', '#60151e', '#9e2920', '#54131b'])
  c.strokeStyle = iron
  c.lineWidth = 0.81
  c.fill()
  c.stroke()
  c.beginPath()
  c.moveTo(0.4, 0)
  c.bezierCurveTo(-8, 2, -11, a - 4, -20, b + 2)
  c.moveTo(0.2, 3.3)
  c.quadraticCurveTo(-9, 2 + a, -17, b + 7)
  c.strokeStyle = '#d09359'
  c.lineWidth = 0.51
  c.stroke()
  c.restore()
}
function ground(c: C, p: Pose, t: number) {
  const power = p.cast
  const heat = (p.phase > 1 ? 0.53 : 0.21) + 0.36 * power
  c.save()
  c.translate(5, -3)
  c.scale(1, 0.25)
  c.save()
  c.globalAlpha *= heat
  glow(c, 11, -1, 57, '#ff5b1caa')
  c.restore()
  if (power > 0.02) {
    c.save()
    c.globalAlpha *= power
    c.rotate(t * 0.66)
    for (let k = 0; k < 2; k++) {
      const r = 69 - power * 17 + k * 5
      for (let j = 0; j < 8; j++) {
        c.rotate(PI / 4)
        c.beginPath()
        c.arc(0, 0, r, 0.12, PI / 4 - 0.04)
        c.lineWidth = k === 0 ? 2.3 : 1.04
        c.strokeStyle = k === 0 ? '#fc5e1f' : '#ffbd50'
        c.stroke()
        c.beginPath()
        c.moveTo(r - 3, -0.6)
        c.lineTo(r + 5, 1)
        c.lineTo(r + 1, 3)
        c.strokeStyle = '#ffcb6b'
        c.lineWidth = 1.35
        c.stroke()
      }
    }
    c.restore()
  }
  c.restore()
  if (power > 0.04) {
    c.save()
    c.globalAlpha *= power
    const tongues = p.detail ? 12 : 8
    for (let i = 0; i < tongues; i++) {
      const a = (i / tongues) * turn + t * 0.35
      const u = (t * 1.56 + i * 0.36) % 1
      const r = 66 - 12 * power
      const x = cos(a) * r,
        y = sin(a) * r * 0.23 - 2
      c.save()
      c.translate(x, y)
      c.scale(0.35 + 0.15 * sin(i + t), (0.26 + 0.75 * power) * (0.3 + 0.81 * u))
      plume(c)
      c.restore()
    }
    c.restore()
  }
}
export const furnace: Painter = (c, p) => {
  const t = p.t + p.seed * 6
  const gait = p.stride * 2 - 0.21
  // Pressure rises just before half health. The latches start to yield,
  // then the seal breaks. No per-enemy mutable animation state is needed.
  const strain = max(0, 1 - Math.abs(p.health - 0.5) * 16)
  const press = p.cast * p.cast + 0.25 * strain
  const hot = (p.phase > 1 ? 0.83 : 0.13 + 0.32 * strain) + p.cast * 0.65
  // A pair of weighted tripod steps and a short recoil into the boiler.
  const settle = (sin(gait + 0.4) * 0.83 + 0.39 * sin(gait * 2 + 0.4)) * p.walk
  const bx = -0.67 * cos(gait) * p.walk + 0.32 * sin(t * 0.99) - press * 1.34 + press * 0.26 * sin(56 * t)
  const by = settle + 0.46 * sin(t * 1.86) + press * 1.55 + press * 0.31 * sin(t * 39)
  const tilt = sin(p.stride - 0.7) * 0.016 * p.walk + sin(t * 1.1) * 0.006 - 0.034 * press
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.imageSmoothingEnabled = true
  c.imageSmoothingQuality = 'low'
  ground(c, p, t)
  for (let i = 0; i < 3; i++) limb(c, p, legs[i], bx, by, tilt, true)
  c.save()
  c.translate(bx, by - 40)
  c.rotate(tilt)
  c.translate(0, 40)
  for (let i = 0; i < stacks.length; i++) smoke(c, t, hot, i, p.detail)
  sash(c, t, p.walk)
  nave(c)
  for (let i = stacks.length - 1; i >= 0; i--) stack(c, t, hot, i, p.detail)
  if (p.detail) {
    for (let i = 0; i < 3; i++) {
      const wake = 0.5 + 0.5 * sin(t * 1.6 + i * 2.39)
      c.save()
      c.translate(-33 + i * 16, -54 + (i - 1) * 1.76 + 1.93 * wake)
      c.rotate(0.18 * sin(t * 1.73 + i))
      c.scale(0.84, 0.9)
      c.globalAlpha *= 0.36 + 0.42 * wake
      effigy(c)
      c.restore()
    }
  }
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 3; i++) {
    const x = -33 + i * 16,
      y = -56 + (i - 1) * 1.76
    c.save()
    c.translate(x, y)
    c.globalAlpha *= 0.16 + 0.09 * sin(t * 7 + i * 1.7) + hot * 0.46
    c.scale(0.77, 1.29)
    glow(c, 0, 2, 15, '#ff6319ba')
    c.restore()
  }
  c.restore()
  if (p.phase > 1) {
    molten(c, t, -30, -39, 14, 0.71)
    if (p.detail) molten(c, t, -5, -36, 10, 0.63)
  }
  forge(c, t, p, hot, strain)
  c.restore()
  for (let i = 3; i < 6; i++) limb(c, p, legs[i], bx, by, tilt, false)
  if (p.hurt > 0.01 || hot > 0.3) {
    c.save()
    c.globalCompositeOperation = 'lighter'
    const baseAlpha = c.globalAlpha
    c.globalAlpha *= 0.2 * hot
    glow(c, 24 + bx, -34 + by, 32, '#fa501899')
    if (p.hurt > 0.01) {
      c.globalAlpha = baseAlpha * p.hurt * 0.63
      glow(c, -4, -56, 49, '#ffce98e0')
      glow(c, 27, -54, 32, '#fff8d79c')
    }
    c.restore()
  }
  c.restore()
}
