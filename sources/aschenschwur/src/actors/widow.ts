import type { Painter, Pose } from './contract'

// Ilva, die Dornwitwe. Her bridal veil doubles as the silk of the brood.
type C = CanvasRenderingContext2D
type Pigment = string | CanvasGradient
const { sin, cos, atan2, hypot, PI } = Math
const ink = '#090711'
const rim = '#bdcddd'
const gold = '#c99c5f'
const paths = new Map<string, Path2D>()

// Only static, local shapes pass through here. The limbs, fabric and silk
// animate around them so the parsed path cache never depends on time.
function shape(c: C, d: string, fill: Pigment | null, edge?: Pigment, w = 0.65) {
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
    c.lineWidth = w
    c.strokeStyle = edge
    c.stroke(path)
  }
}
function line(c: C, d: string, edge: Pigment, w = 0.6) {
  shape(c, d, null, edge, w)
}
function grad(c: C, x: number, y: number, a: number, b: number, ...colors: string[]) {
  const g = c.createLinearGradient(x, y, a, b)
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
  return g
}
function dot(c: C, x: number, y: number, r: number, color: Pigment) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, PI * 2)
  c.fill()
}
function light(c: C, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, '#ac042b00')
  dot(c, x, y, r, g)
}
function silk(c: C, x: number, y: number, u: number, v: number, sag: number, color: string, w = 0.36) {
  c.beginPath()
  c.moveTo(x, y)
  c.quadraticCurveTo((x + u) / 2, (y + v) / 2 + sag, u, v)
  c.lineWidth = w
  c.strokeStyle = color
  c.stroke()
}

// Coxa, high joint, planted tip, phase. Offset tetrapods alternate support;
// the second pair of legs has a lower, more lateral arc at the knee.
const legs = [
  [-13, -31, -53, -46, -68, -9, 0.45],
  [-5, -31, -33, -39, -33, -9, 3.36],
  [9, -32, 29, -45, 28, -10, 0],
  [16, -32, 51, -50, 67, -10, 2.98],
  [-12, -30, -43, -36, -56, -2, 3.58],
  [-5, -27, -20, -32, -25, 0, 0.24],
  [4, -26, 13, -31, 8, 0.2, 3.14],
  [13, -28, 42, -38, 51, -1, -0.16],
]
function leg(c: C, i: number, p: Pose, dx: number, dy: number, bloom: boolean) {
  const [ax, ay, bx, by, fx, fy, offset] = legs[i]
  const far = i < 4
  const side = i % 4 < 2 ? -1 : 1
  const phase = (((p.stride / (PI * 2) + offset / (PI * 2)) % 1) + 1) % 1
  const u = Math.max(0, (phase - 0.6) / 0.4)
  // The supporting foot moves back linearly. On the way forward it lifts
  // with zero vertical velocity at either end of the swing.
  const stride = (u === 0 ? 1 - (2 * phase) / 0.6 : 2 * u * u * (3 - 2 * u) - 1) * p.walk
  const lift = sin(u * PI) ** 2 * p.walk
  const footX = fx + 8.6 * stride + side * p.cast * 1.8
  const footY = fy - 8.3 * lift
  const kneeX = bx + 5.2 * stride + dx * 0.35 + side * (p.cast * 2.5 + lift * 1.6)
  const kneeY = by - lift * 5 + dy * 0.45 - p.cast * 2.3 + 0.44 * sin(p.t * 2 + i)
  const hipX = ax + dx,
    hipY = ay + dy
  const thigh = hypot(kneeX - hipX, kneeY - hipY)
  const shin = hypot(footX - kneeX, footY - kneeY)
  const width = far ? 0.82 : 1
  c.save()
  c.translate(hipX, hipY)
  c.rotate(atan2(kneeY - hipY, kneeX - hipX))
  c.scale(thigh / 30, width * side)
  shape(
    c,
    'M-2 -3 Q3 -6 8 -3 L14 -3 Q19 -2 23 -4 L21 -8 Q28 -5 30 -1 L30 2 Q18 6 8 4 Q4 7 -2 3Z',
    far ? '#191524' : grad(c, 0, -4, 0, 4, '#a2adbe', '#393247', '#120e1c', '#553349'),
    ink,
    1.4,
  )
  line(c, 'M0 -3 Q3 -5 8 -3 L14 -3 Q22 -2 25 -5', far ? '#55586e' : rim, 0.68)
  line(c, 'M8 -3 Q11 0 8 4 M10 -3 Q13 1 10 4', far ? '#715849' : gold, 0.7)
  if (!far) {
    line(c, 'M12 2 Q19 2 24 -1 M3 3 Q7 1 6 -1', bloom ? '#ff4051' : '#a34258', 0.86)
    if (p.detail) {
      line(c, 'M0 -3 L1 -4 M3 -4 L6 -2 M14 -2 L16 -1 M18 -2 L21 -1 M23 -3 L24 -2', '#d2e7fa', 0.44)
      line(c, 'M9 -.5 Q11 0 9 2 M11 -1 Q13 1 11 2', '#fff0bd', 0.5)
    }
  }
  c.restore()

  c.save()
  c.translate(kneeX, kneeY)
  c.rotate(atan2(kneeX - footX, footY - kneeY))
  c.scale(side * width, shin / 40)
  shape(
    c,
    'M-4 -1 L-2 -5 L1 -7 L2 -4 L5 -6 L4 1 Q6 7 11 8 L5 9 Q5 17 9 21 L4 19 Q4 27 6 30 L2.7 29 Q2 35 0 40 Q.3 23 -3 13 L-5 15 Q-2 7 -4 -1Z',
    far ? '#171323' : grad(c, -3, 0, 5, 0, '#11101d', '#655477', '#201931', '#100c15'),
    ink,
    1.3,
  )
  line(c, 'M-3.5 -1 L-2 -5 L1 -7 M-3 2 Q-1 6 -3 11 M-2 11 Q1 21 .4 35', far ? '#565367' : '#a8bdd1', 0.65)
  line(c, 'M4 4 L5 9 Q5 16 4 19 Q2 32 0 38', bloom ? '#c03245' : '#a07164', 0.6)
  shape(c, 'M0 -5 L3 -.3 L1 8 L-2 1Z', far ? '#3d2031' : '#832038', far ? '#946146' : gold, 0.7)
  line(c, 'M0 -3 L.5 2', bloom || p.cast > 0.4 ? '#ffbd8b' : '#ff5967', 1.35)
  if (!far) {
    line(c, 'M-2 6 L1 9 L4 6 M-1 12 L1 15 L4 11', gold, 0.56)
    shape(c, 'M2 14 L3 11 L1 26Z', bloom ? '#ff4450' : '#815367')
    if (p.detail) {
      line(c, 'M-1 -3 L-1 0 M-1 9 L1 11 L3 9 M1 18 L1.5 20 M-1 6 L1 9 M2 7 L3 7', '#ffe1a3', 0.45)
      shape(c, 'M4 5 L8 7 L5 7 M4 17 L6 19 L4 18 M-2 14 L-.5 16 L0 22Z', '#928899')
      line(c, 'M-2 2 L-1 1 M-2 3 L-.5 2 M-.5 14 L1 16 M.5 27 L.8 30', rim, 0.33)
    }
  }
  if (bloom && !far) {
    const flare = 0.7 + p.cast * 0.34 + 0.08 * sin(p.t * 3 + i)
    c.scale(flare, flare)
    shape(c, 'M1 1 Q7 -3 8 -12 Q9 -4 5 2 L7 1 L4 6Z', '#3c122c', '#e33250', 0.85)
    line(c, 'M6 -3 L8 -10', '#ff9778')
  }
  c.restore()
}

// Petals overlap about an off-centre whorl, rather than a radial star.
function rose(c: C, x: number, y: number, size: number, angle: number, open: boolean) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.scale(size, size)
  if (open && size > 0.65) light(c, 0, 0, 13, '#ff284fb3')
  const petals =
    size > 0.68
      ? grad(c, -2, -6, 1, 7, open ? '#f2264b' : '#ba2458', open ? '#ba072c' : '#670d28', '#390825')
      : open
        ? '#bd002a'
        : '#6e102e'
  shape(
    c,
    'M-6 2 Q-10 -1 -6 -3 Q-7 -8 -2 -6 Q2 -10 4 -6 Q10 -6 7 -1 Q10 3 6 4 Q4 9 0 6 Q-5 9 -6 2Z',
    petals,
    '#240814',
    1,
  )
  shape(
    c,
    'M-6 -3 Q-6 -7 -1 -5 Q-5 -3 -3 2 Q-6 .8 -6 -3 M-1 -5 Q2 -8 3 -5 Q7 -1 4 2 Q5 -3 -1 -5 M6 2 Q4 7 -1 5 Q-4 5 -5 1 Q0 5 6 2',
    open ? '#f83848' : '#bd2047',
  )
  shape(
    c,
    'M-4 -1 Q1 -6 3 -2 Q4 1 1 2 Q3 -1 0 -2 Q-2 -2 -1 1 L1 0 Q0 3 -2 2Z',
    open ? '#ff7b5b' : '#ea3b55',
    '#590a2a',
    0.54,
  )
  line(
    c,
    'M-5 -3 Q-4 -5 -2 -5 M0 -5 Q4 -7 5 -3 M-3 3 Q0 6 4 3 M-2 -.8 Q-1 -2 1 -1',
    open ? '#ffd598' : '#f97d81',
    0.65,
  )
  if (size > 0.86) {
    shape(c, 'M-7 -3 Q-8 2 -4 3 L-5 0 Q-6 1 -7 -3 M5 -5 Q9 -4 6 0 L6 -3 M-4 5 Q-2 8 1 6 L-2 6Z', '#f6595b')
    line(c, 'M-6 -.5 L-5 1 M5 -5 Q8 -5 7 -3 M4 -1 L3 1 M-4 4 L-3 5 M-1 -6 L2 -7', '#ffc193', 0.39)
  }
  dot(c, 0.4, -0.4, 0.72, open ? '#fff1be' : '#f7a395')
  c.restore()
}

function shoots(c: C, t: number, bloom: boolean, cast: number) {
  c.save()
  c.translate(-25, -51)
  c.rotate(0.036 * sin(t * 1.8) - 0.065 * cast)
  const reach = (bloom ? 1 : 0.55) + 0.055 * cast
  c.scale(reach, reach)
  shape(
    c,
    'M-7 12 Q-20 1 -26 -12 L-36 -16 L-29 -17 Q-32 -21 -33 -30 L-38 -37 L-32 -33 Q-32 -39 -29 -47 Q-29 -34 -25 -30 L-22 -35 L-23 -26 Q-18 -14 -12 -15 Q-17 -23 -16 -30 L-22 -37 L-15 -34 Q-12 -41 -4 -43 Q-14 -36 -10 -26 L-6 -30 L-8 -21 Q-4 -13 1 -10 Q-1 -24 7 -28 Q3 -21 7 -12 L10 -17 L10 -8 L17 2Z',
    grad(c, -31, -15, 5, -12, '#25152c', '#060711', '#481735', '#11091a'),
    ink,
    1.15,
  )
  line(
    c,
    'M-29 -46 Q-33 -34 -29 -22 M-32 -16 L-26 -13 Q-20 -.5 -9 5 M-5 -42 Q-18 -36 -12 -24 M-12 -19 Q-4 -5 8 -2 M7 -28 Q-1 -19 5 -10',
    bloom ? '#f45060' : '#936677',
    0.8,
  )
  shape(
    c,
    'M-20 8 Q-28 -8 -41 -5 L-38 -9 L-49 -14 Q-37 -13 -33 -11 L-35 -16 Q-28 -8 -19 -7 L-21 -12 L-10 -6 L-8 9Z',
    ink,
    '#625170',
  )
  if (bloom) {
    line(c, 'M-28 -29 Q-26 -19 -19 -15 M-10 -21 Q-5 -14 1 -10 M-43 -11 Q-32 -11 -25 -4', '#d12546', 1.4)
    rose(c, -27, -29, 0.64 + 0.09 * sin(t * 2.3), -0.9, true)
    rose(c, -37, -9, 0.52, 0.9, true)
    rose(c, -13, -24, 0.95 + 0.05 * sin(t * 2), 1.15, true)
    rose(c, 3, -15, 0.66, -0.5, true)
  }
  c.restore()
}

function abdomen(c: C, t: number, p: Pose, bloom: boolean) {
  c.save()
  c.translate(-21, -41)
  c.rotate(sin(t * 1.9) * 0.026 + p.walk * 0.021 * sin(p.stride))
  const swell = 1 + 0.014 * sin(t * 2.4) + p.cast * 0.055
  c.scale(swell, swell)
  shape(
    c,
    'M-22 8 Q-26 7 -31 2 L-27 2 Q-26 -7 -30 -13 L-21 -11 Q-26 -15 -25 -22 L-17 -17 Q-17 -23 -13 -27 L-8 -20 L-4 -26 L4 -21 L12 -24 L13 -18 Q27 -16 29 5 Q25 15 13 19 Q-13 25 -22 8Z',
    '#211322',
    ink,
    1.7,
  )
  const shell = grad(c, -9, -23, 3, 18, '#71809c', '#292336', '#110e1f', '#070712', '#2f1228')
  shape(c, 'M-25 -5 Q-26 -19 -11 -22 Q10 -26 22 -11 Q35 5 15 15 Q-3 25 -19 10 Q-24 6 -25 -5Z', shell, ink, 1.2)
  shape(
    c,
    'M-24 -6 Q-23 -18 -10 -21 Q-19 -16 -17 0 Q-21 -6 -24 -6 M-10 -20 Q6 -24 13 -15 Q-2 -21 -7 -9Z',
    '#b2c7dc63',
  )
  line(
    c,
    'M-25 -6 Q-22 -20 -10 -21 Q-1 -23 6 -21 M-29 -11 L-24 -7 M-24 -20 L-18 -15 M-13 -25 L-9 -20',
    rim,
    0.88,
  )
  line(
    c,
    'M-25 -6 Q-13 17 6 17 M-11 -21 Q7 -15 12 1 M-19 -17 Q-9 -18 -4 -9 M-1 -22 Q18 -14 19 5 M-21 -13 Q-24 -6 -19 -1',
    '#090715',
    1.9,
  )
  line(
    c,
    'M-17 5 Q-7 15 5 15 M-11 -21 Q6 -16 13 -.5 M-3 -21 Q14 -16 19 -3 M-19 -17 Q-11 -17 -7 -12',
    '#8f6e5c',
    0.7,
  )
  shape(
    c,
    'M-10 -24 Q-11 -12 -20 -16 Q-14 -12 -15 -6 L-23 -5 L-15 -1 Q-18 4 -14 7 Q-13 3 -9 4 L-3 15 L0 7 Q9 8 12 13 L9 6 L17 2 Q12 1 8 -4 L13 -10 Q7 -8 5 -12 L5 -18 L0 -13Z',
    '#1d0d24',
    gold,
    0.7,
  )
  // Thorn-wrapped hourglass gives way to a great, open flower.
  if (!bloom) {
    shape(
      c,
      'M-13 -14 Q-3 -8 6 -11 Q6 -6 -2 -2 L6 7 Q-2 2 -10 6 L-5 -2Z',
      grad(c, -7, -13, 0, 6, '#fe6f66', '#e6214d', '#910427', '#eb2546'),
      '#5b1021',
    )
    line(c, 'M-11 -12 L-3 -3 L3 -9 M-6 3 L-3 -1 L2 4', '#ff997c', 1)
    light(c, -3, -3, 12, '#f814405c')
    rose(c, -14, -13, 0.68, -0.3, false)
    rose(c, 8, 7, 0.52, 0.6, false)
  } else {
    rose(c, -4, -3, 1.57 + 0.08 * sin(t * 2.76), -0.28 + sin(t) * 0.1, true)
    rose(c, -16, -12, 0.75, 0.7, true)
    rose(c, 6, -13, 0.86, -0.5, true)
    rose(c, -14, 5, 0.61, 0.1, true)
  }
  if (p.detail) {
    line(
      c,
      'M-21 -11 L-19 -8 M-19 -12 L-18 -10 M-14 -18 L-13 -19 M2 -19 L8 -16 M-20 2 Q-17 10 -7 11 M9 -5 L12 -3',
      '#f7c997',
      0.47,
    )
    for (let i = 0; i < 10; i++)
      dot(c, -18 + i * 2.25, 16 - (10 - i) ** 2 * 0.082, 0.41, i % 2 ? '#f4c989' : '#9a7049')
  }
  c.restore()
}

// Long lengths of silk share a moving root; the fold at the torn edge
// follows the motion nearer the head with a delay.
function veil(c: C, t: number, p: Pose, bloom: boolean) {
  c.save()
  c.translate(10, -88)
  const a = 1.8 * sin(t * 2.6) + sin(p.stride) * p.walk
  const b = 3.8 * sin(t * 2.6 - 1.6) - 6 * p.walk - 5 * p.cast
  const d = 5 * sin(t * 2.6 - 2.9) - 7 * p.walk - 8 * p.cast
  // Two thinner pieces of silk break away from the back of the headdress.
  c.beginPath()
  c.moveTo(6, -2)
  c.bezierCurveTo(-16, -15 + a, -32, 15 + b, -52, -1 + b)
  c.quadraticCurveTo(-62, -10 + d + 6 * p.cast, -68, -5 + d + 6 * p.cast)
  c.bezierCurveTo(-51, -5 + d + 6 * p.cast, -61, 10 + b, -40, 7 + b)
  c.bezierCurveTo(-27, 11 + b, -12, -6 + a, 5, 1)
  c.fillStyle = '#21142dd4'
  c.fill()
  c.strokeStyle = '#867794'
  c.lineWidth = 0.58
  c.stroke()
  c.beginPath()
  c.moveTo(-2, 5)
  c.bezierCurveTo(-23, 8 + a, -32, 19 + b, -51, 15 + b)
  c.quadraticCurveTo(-73, 4 + d, -84, 19 + d)
  c.bezierCurveTo(-67, 8 + d, -59, 32 + b, -43, 21 + b)
  c.lineTo(-2, 15)
  c.fillStyle = '#141021af'
  c.fill()
  c.strokeStyle = '#9b8594'
  c.lineWidth = 0.49
  c.stroke()
  c.beginPath()
  c.moveTo(6, -1)
  c.bezierCurveTo(-13, -12 + a, -37, 14 + b, -52, 4 + b)
  c.bezierCurveTo(-57, b, -66, 5 + d, -76, 1 + d)
  c.quadraticCurveTo(-73, 5 + d, -68, 6 + d)
  c.lineTo(-74, 6 + d)
  c.lineTo(-65, 9 + d)
  c.quadraticCurveTo(-63, 12 + d, -56, 13 + b)
  c.lineTo(-65, 11 + d)
  c.quadraticCurveTo(-55, 24 + d, -77, 29 + d)
  c.bezierCurveTo(-58, 30 + d, -50, 19 + b, -39, 21 + b)
  c.quadraticCurveTo(-45, 28 + b, -52, 31 + b)
  c.quadraticCurveTo(-32, 29 + a, -22, 23 + a)
  c.lineTo(-24, 28 + a)
  c.lineTo(-5, 23)
  c.lineTo(3, 10)
  c.closePath()
  c.fillStyle = grad(c, -14, -5, -12, 31, '#53607ddc', '#0b0819e8', bloom ? '#4d102cc7' : '#1a1025c4')
  c.fill()
  c.lineWidth = 1.1
  c.strokeStyle = ink
  c.stroke()
  c.beginPath()
  c.moveTo(-4, 3)
  c.bezierCurveTo(-17, 7 + a, -32, 14 + b, -56, 9 + b)
  c.quadraticCurveTo(-29, 21 + b, -4, 3)
  c.fillStyle = '#64587666'
  c.fill()
  for (let i = 0; i < 5; i++) {
    c.beginPath()
    c.moveTo(3, -1 + i * 2.6)
    c.bezierCurveTo(-11, -9 + a + i * 6, -35, 13 + b + i * 3, -53, 5 + b + i * 4.1)
    if (i < 2) c.quadraticCurveTo(-62, 2 + d + i * 5, -73 + i * 7, 3 + d + i * 5)
    if (i === 4) c.quadraticCurveTo(-64, 31 + d, -73, 29 + d)
    c.lineWidth = i === 1 ? 1.15 : 0.55
    c.strokeStyle = [rim, '#7e89a15e', '#66547a80', '#a795aa55', bloom ? '#b43251' : '#928195'][i]
    c.stroke()
  }
  if (p.detail) {
    let laceX = 0,
      laceY = 0
    for (let i = 0; i < 19; i++) {
      const q = i / 19,
        v = 1 - q
      const x = 3 * v * v * v - 33 * q * v * v - 105 * q * q * v - 53 * q * q * q
      const y = -v * v * v + 3 * (-9 + a) * q * v * v + 3 * (13 + b) * q * q * v + (5 + b) * q * q * q
      dot(c, x, y + 1.65, i % 2 ? 0.4 : 0.57, '#c2abc4')
      if (!(i % 3)) dot(c, x, y + 2.8, 0.38, '#ffc58f')
      if (!(i % 2)) {
        silk(c, laceX, laceY + 1.7, x, y + 1.7, 5.3, '#d6ced784', 0.4)
        laceX = x
        laceY = y
      }
    }
  }
  c.restore()
}

function head(c: C, t: number, p: Pose, bloom: boolean) {
  c.save()
  c.translate(13, -77)
  c.rotate(0.06 + 0.047 * sin(t * 2.2) + 0.032 * p.walk * cos(p.stride) - 0.205 * p.cast)
  // High chignon, dark wimple and moon-pale profile with a blindfold.
  shape(
    c,
    'M-1 -16 Q-9 -19 -11 -12 Q-14 -7 -12 1 L-17 8 L-13 6 Q-16 12 -23 15 Q-10 15 -7 8 L-8 12 Q-2 7 -2 1 L6 -9Z',
    grad(c, -11, -14, -3, 5, '#817898', '#1d192b', '#080715'),
    ink,
    1.2,
  )
  shape(
    c,
    'M-4 -9 Q-3 -17 5 -14 Q11 -12 9 -7 L8.3 -5.7 L10 -3.4 L8.4 -3 L8 -1 L7.8 .8 Q7.6 3.4 4.7 2 L.4 .3 L-2 -3 L-4 -4Z',
    grad(c, -0.5, -4, 8, -9, '#78647a', '#d2bec0', '#fff8dd', '#ffffed'),
    ink,
    0.92,
  )
  shape(c, 'M-3 -10 Q-7 -4 -3 1 Q-7 -1 -6 -6 L-9 -1 L-8 -10 Q-4 -19 6 -14 L9 -11 L4 -11 L-1 -5Z', '#171223')
  line(c, 'M-10 -10 Q-12 -6 -11 -1 M-9 -8 Q-9 5 -17 9 M-7 -4 Q-4 5 -12 11 M-9 8 L-15 12', '#695b76', 0.62)
  shape(c, 'M-.5 -9 L8.9 -9 L9.5 -6 L6 -4.7 L3 -5 L.5 -4 L-3 -7Z', '#201628', '#160d1e', 0.58)
  line(c, 'M0 -8 L7 -8 L9 -8.7 M.5 -7 L3 -6.1', '#a47a67', 0.47)
  shape(c, 'M3 -6 L7.8 -7 L6 -5.7 L5 -.8 L4.7 -5Z', bloom ? '#ff253a' : '#920624')
  line(c, 'M4.6 -6 L7 -6.6', '#ffd6aa', 0.84)
  line(c, 'M5.2 -.8 L8 -1.2 M6.6 -.2 L7.6 -.5', '#720e2e', 0.55)
  // The bridal crown is made from the same sharp briar as the carapace.
  shape(
    c,
    'M-9 -9 Q-12 -17 -16 -18 L-11 -18 L-12 -22 L-5 -16 L-7 -25 L-3 -21 L-3 -18 L0 -15 Q1 -19 0 -24 L4 -20 L5 -15 L11 -22 L10 -17 L15 -18 Q10 -15 9 -10 L6 -11 L3 -9 L-1 -11Z',
    grad(c, -3, -23, 0, -10, '#90786a', '#120c1a', '#442134'),
    ink,
    1,
  )
  line(
    c,
    'M-15 -18 L-9 -16 L-6 -13 L-2 -14 L3 -11 L8 -14 L12 -17 M-6 -24 L-4 -18 L0 -15 L1 -18 M1 -23 L4 -17 M6 -15 L11 -22',
    gold,
    0.8,
  )
  shape(c, 'M4 -16 L7 -13 L4.5 -9 L2 -12Z', '#d01942', '#ffd696', 0.67)
  rose(c, -6.6, -12.1, bloom ? 0.82 : 0.62, -0.3, bloom)
  if (bloom) {
    rose(c, -0.6, -16.3, 0.46, 0.22, true)
    light(c, 5.2, -6, 6.5, '#ff445e80')
  }
  const drop = -0.72 * sin(t * 2.9) - p.walk * 0.6
  silk(c, -3, -7, -4 + drop, 2, 0.4, '#ffd28b', 0.53)
  dot(c, -4 + drop, 2, 1.12, '#5d0b32')
  dot(c, -4.2 + drop, 1.8, 0.61, '#ff796d')
  if (p.detail) {
    line(
      c,
      'M-10 -9 Q-8 0 -13 2 M-9 -6 Q-9 5 -16 7 M-3 -5 Q-2 -3 -1 -4 M1 -10 L4 -10 M4 0 L6 1',
      '#a593a4',
      0.4,
    )
    dot(c, 4.2, -13.1, 0.61, '#ffe4ba')
  }
  c.restore()
}

function bodice(c: C, t: number, p: Pose, bloom: boolean) {
  // Thorn collar, porcelain neck and bare shoulders framed by black brocade.
  shape(
    c,
    'M2 -64 L-8 -74 L-2 -72 L-4 -81 L6 -75 L13 -73 L23 -74 L21 -72 L26 -72 L20 -64Z',
    '#170d20',
    '#775573',
    0.97,
  )
  shape(
    c,
    'M5 -64 Q3 -59 .5 -55 L-8 -53 L-3 -51 L-13 -45 L-6 -44 L-11 -39 Q3 -33 17 -38 L28 -42 L22 -47 L26 -47 L19 -55 L19 -64Z',
    grad(c, 1, -60, 8, -39, '#160f23', '#463044', '#0b0a15'),
    ink,
    1,
  )
  shape(
    c,
    'M9 -79 L15 -78 Q13 -72 18 -71 Q25 -72 21 -62 L16 -57 L3 -59 L-3 -63 Q-7 -70 2 -71 Q9 -70 9 -79Z',
    grad(c, 8, -75, 12, -60, '#837589', '#fdf9e7', '#d7c6c5', '#8d788b'),
    ink,
    0.88,
  )
  shape(c, 'M8 -76 L15 -75 L16 -72 L11 -71 L7 -73Z', '#210f21', gold, 0.6)
  line(c, 'M0 -69 Q6 -69 12 -66 L18 -69 M9 -72 L13 -68 L16 -71', '#8d6a71', 0.68)
  line(c, 'M2 -68 Q8 -63 13 -63 L20 -68 M1 -65 Q9 -58 18 -62', gold, 0.65)
  shape(
    c,
    'M-4 -66 Q3 -68 12 -60 L20 -65 L24 -63 L22 -58 L17 -54 L18 -51 L22 -49 L16 -49 L14 -42 L7 -48 L-1 -46 L2 -55Z',
    grad(c, 0, -64, 18, -50, '#726278', '#100f1f', '#57334b', '#140d20'),
    ink,
    1,
  )
  line(
    c,
    'M0 -65 Q8 -62 12 -58 L20 -64 M4 -61 L10 -55 L20 -59 M5 -57 L10 -53 L17 -56 M4 -53 L11 -50 L17 -53 M2 -50 L13 -46 L18 -51',
    gold,
    0.76,
  )
  line(c, 'M12 -59 L13 -46 M2 -63 L6 -55 L3 -48 M17 -61 L15 -53 L18 -48', '#c8b3b3', 0.54)
  dot(c, 13, -64, 1.4, '#7b0f2d')
  dot(c, 12.7, -64.4, 0.57, '#ff756b')
  rose(c, -1, -67, 0.69, 0.2, bloom)
  head(c, t, p, bloom)
}

function arm(c: C, near: boolean, t: number, p: Pose) {
  const pulse = sin(t * 2.2 + (near ? 0.9 : 0.2))
  const sx = near ? -1 : 19,
    sy = near ? -66 : -67
  const ex = near ? 2 + p.cast * 6 : 29 + p.cast * 4
  const ey = near ? -51 - p.cast * 2.8 : -55 - p.cast * 6
  const wx = near ? 16 + p.cast * 5 : 41 + p.cast * 2
  const wy = (near ? -54 - p.cast * 6 : -62 - p.cast * 10) + pulse
  // Torn black ribbons trailing from her upper cuffs.
  c.save()
  c.translate(ex, ey)
  c.rotate(0.05 * sin(t * 3) + 0.13 * p.walk)
  shape(c, 'M-2 -3 L3 0 Q1 8 -4 13 L-2 7 Q-5 10 -11 11 Q-6 7 -6 2Z', '#2f1730dc', '#76607c', 0.59)
  line(c, 'M-3 0 Q-3 7 -10 11 M1 0 Q-.5 4 -2 6', '#ba805b', 0.43)
  c.restore()
  c.save()
  c.translate(sx, sy)
  c.rotate(atan2(ey - sy, ex - sx))
  c.scale(hypot(ex - sx, ey - sy) / 15, 1)
  shape(
    c,
    'M0 -3 Q5 -3 8 -2 L15 -1.7 L17 .5 L15 2.4 L7 2 L-.5 3Z',
    grad(c, 0, -2.7, 0, 2.5, '#fffde9', '#dccac7', '#755d78'),
    ink,
    0.91,
  )
  shape(
    c,
    'M0 -3 L5 -3 L8 -4 L6 -2 L7 3 L2 2 L-1 5Z',
    grad(c, 0, -3, 0, 3, '#79435a', '#21121e', '#301838'),
    gold,
    0.57,
  )
  line(c, 'M.8 -2.8 Q.2 0 1.5 2.4 M4 -2.8 Q5 0 4 2.3', '#e4bd8b', 0.56)
  dot(c, 2.7, -0.2, 1.06, '#cd1742')
  dot(c, 2.4, -0.6, 0.39, '#ffcda2')
  line(c, 'M9 -2 Q10 -1 9 2 M12 -1.8 L12 1.7', '#523048', 0.82)
  c.restore()

  c.save()
  c.translate(ex, ey)
  c.rotate(atan2(wy - ey, wx - ex))
  c.scale(hypot(wx - ex, wy - ey) / 15, 1)
  shape(
    c,
    'M-1 -1.7 Q2 -3 6 -2 L15 -1.3 L16 1.5 L4 2.5 L0 2Z',
    grad(c, 0, -2, 0, 2, '#fffbe9', '#ccb3b9', '#78627b'),
    ink,
    0.8,
  )
  shape(
    c,
    'M0 -3 L3 -4 L9 -2 L6 0 L9 1.6 L3 3 L1 5Z',
    grad(c, 1, -3, 3, 3, '#7b6e80', '#26142a', '#170f1c'),
    gold,
    0.57,
  )
  line(c, 'M2 -3 L3 0 L2.1 3 M4 -3 L5 0 L4 2', '#d2ab78', 0.43)
  line(c, 'M11 -1.5 L10 1.4 M13 -1.5 L12 1.2', '#693447', 1)
  line(c, 'M12 -1.3 L11 1', '#edcc89', 0.56)
  c.restore()
  c.save()
  c.translate(wx, wy)
  c.rotate(-0.16 - p.cast * 0.22 + pulse * 0.058)
  shape(
    c,
    'M-1 -1 L2 -2 L3 -5 L5 -6 L4 -3 L4 -1 L7 -2 L9 -5 L10 -5 L9 -1 L7 0 L10 -.5 L12 -2 L11 0 L8 1.5 L5 2 L2 1.5 L0 1Z',
    '#e2cdc2',
    ink,
    0.65,
  )
  line(c, 'M5 .5 L8 -.5 M2 0 L3 -2 M7 1 L10 .3', '#78576c', 0.45)
  if (p.detail) line(c, 'M1 -.9 L2 -1 M5.5 -1.1 L7.8 -1.8 L9 -4 M5 1.5 L8 1', '#fff8ec', 0.41)
  c.restore()
}

function ritual(c: C, t: number, p: Pose, bloom: boolean) {
  const q = p.cast
  const x = 46 + q * 5,
    y = -72 + 1.3 * sin(2.2 * t + 0.2) - q * 9
  const a = 16 + q * 5,
    b = -54 - q * 6 + sin(t * 2.2 + 0.9)
  // Pull the silk taut to weave a thorn-rose from the bloody threads.
  silk(c, a + 8, b - 2, x, y, 10 - q * 9, '#e8cadf99', 0.48)
  silk(c, a + 4, b - 3, x - q * 9, y, 18 - q * 14, '#e38a9fa8', 0.37)
  if (q > 0) {
    silk(c, a + 6, b - 2, x + q * 8, y, 5 - q * 8, '#ffd4be', q * 0.68)
    silk(c, 46, -63 - q * 10, x, y, 7 - q * 6, '#ff5469', q)
    c.save()
    c.translate(x, y)
    c.rotate(t * 1.5)
    c.globalAlpha *= q
    light(c, 0, 0, 10 + q * 12, '#fc164ac2')
    const r = 6 + 8 * q
    for (let i = 0; i < 8; i++) {
      c.rotate(PI / 4)
      silk(c, 0, 0, 0, -r, 0, '#ff9885', 0.52)
      silk(c, 0, -r, r * 0.707, -r * 0.707, 4, '#ffd0b5', 0.73)
      silk(c, 0, -r * 0.71, r * 0.5, -r * 0.5, 2, '#fe6278', 0.63)
      shape(c, 'M0 -10 L-2 -13 L0 -17 L1 -12Z', '#e51c40', '#ff9374', 0.47)
    }
    // Three ivory eggs in the first brood, five in the second.
    const eggs = bloom ? 5 : 3
    c.rotate(-t * 2.6)
    for (let i = 0; i < eggs; i++) {
      c.rotate((2 * PI) / eggs)
      dot(c, 0, -r, 1.4 + q * 0.81, '#770f31')
      dot(c, 0, -r, 1.03 + q * 0.63, '#ffe4be')
      dot(c, -0.39, -r - 0.45, 0.68, '#fffefa')
    }
    c.restore()
  }
  light(c, x, y, 8 + q * 8 + 1.2 * cos(4 * t), bloom ? '#ff334db9' : '#f938657e')
  if (bloom || q > 0.04) rose(c, x, y, 0.49 + q * 0.7, -0.3 * t, true)
  else shapeBud(c, x, y, t)
  dot(c, x, y, 0.92 + q * 0.65, '#fff1bb')
}

function shapeBud(c: C, x: number, y: number, t: number) {
  c.save()
  c.translate(x, y)
  c.rotate(0.35 * sin(t))
  shape(c, 'M-1 -5 L1 -3 L2 -4 Q5 0 0 4 Q-4 .5 -3 -3 L-1 -2Z', '#cd1648', '#ff977f', 0.6)
  shape(c, 'M-3 -1 Q-2 -3 1 -3 Q4 -2 0 0 L1 -1 L-1 -1 Q-.5 2 2 0 L0 3Z', '#ff695c')
  line(c, 'M-.5 -2 Q.5 -2 1.5 -1 M-2 0 L0 2', '#ffe4a3', 0.54)
  c.restore()
}

function mask(c: C, t: number, p: Pose, bloom: boolean) {
  // Eight eyes under a split, enamelled skull. The outer fangs lift in
  // answer to the summoning gesture of the hands above.
  c.save()
  c.translate(11, -35)
  c.rotate(0.019 * sin(t * 2.6) - 0.095 * p.cast)
  shape(
    c,
    'M-18 6 Q-21 -10 -4 -13 Q10 -17 22 -6 L26 -2 L24 6 Q17 15 1 14 L-9 12Z',
    grad(c, 0, -15, 4, 13, '#77657d', '#2b273f', '#120e1b', '#391a2c'),
    ink,
    1.5,
  )
  shape(
    c,
    'M-16 -5 L-23 -14 L-10 -10 L-12 -17 L-2 -12 L-5 -18 L5 -13 L10 -18 L11 -13 L22 -15 L20 -10 L28 -11 L23 -6 L21 -2 Q16 -4 12 -3 Q6 0 -2 -1 Q-9 -4 -16 -5Z',
    grad(c, 4, -15, 2, -2, '#949db7', '#30243e', '#150e1c'),
    ink,
    1,
  )
  line(
    c,
    'M-22 -13 L-10 -9 L-11 -15 L1 -10 L11 -12 L20 -14 M-14 -7 Q-2 -7 8 -4 M11 -10 L16 -5 L24 -9',
    '#dec091',
    0.78,
  )
  for (let i = 0; i < 2; i++) {
    c.save()
    c.translate(i ? 21 : 11, 6)
    c.rotate((i ? -0.23 : 0.12) + 0.13 * sin(t * 3 + i) - p.cast * 0.58)
    c.scale(i ? 0.82 : 1, i ? 0.9 : 1)
    shape(c, 'M-3 0 L1 -2 Q8 2 3 14 Q3 9 -3 7 L-1 6 L-4 5Z', '#aa9499', ink, 1.3)
    shape(c, 'M1 0 Q6 3 3 12 L3 6 L0 3Z', '#fff0cb')
    line(c, 'M-2 3 L.5 4 L3 2', '#72132a', 1.2)
    c.restore()
  }
  shape(c, 'M-3 1 Q4 -3 10 -.5 L16 -4 Q21 -4 26 -6 L24 3 Q19 10 5 7Z', '#130817', '#886760', 0.65)
  const eyes = [
    [15, 2, 2.85],
    [22, -0.2, 2.12],
    [8, 2, 1.84],
    [3, 1, 1.3],
    [10, 5.2, 1.01],
    [20, 4, 1.05],
    [24, -4, 0.94],
    [6, 5, 0.82],
  ]
  light(c, 15, 2, 13.5, bloom ? '#ff053aba' : '#dd083873')
  for (const [x, y, r] of eyes) {
    dot(c, x, y, r + 0.33, '#300515')
    dot(c, x, y, r, bloom ? '#ff4b3b' : '#e61239')
    dot(c, x - r * 0.21, y - 0.2, r * 0.53, '#ffe4ae')
    if (r > 1.5) dot(c, x - 0.42 * r, y - 0.35 * r, 0.57, '#fffde2')
  }
  rose(c, 0.5, -9, bloom ? 0.82 : 0.64, 0.3, bloom)
  c.restore()
}

function spine(c: C, t: number, p: Pose) {
  c.translate(9, -45)
  c.rotate(0.029 * sin(t * 1.65) - 0.032 * p.walk * cos(p.stride) - 0.073 * p.cast)
  c.translate(-9, 45 - 0.6 * sin(t * 2.2))
}

// Spent petals drift back, then reverse direction toward the spell.
function petals(c: C, t: number, p: Pose, bloom: boolean) {
  const count = (bloom ? 13 : 3) + Math.floor(8 * p.cast)
  for (let i = 0; i < count; i++) {
    const u = (t * (0.26 + 0.04 * (i % 5)) + i * 0.38197) % 1
    const a = i * 2.4 + t * 1.5
    const floats = i % 2 === 0
    const x = (floats ? -23 - 43 * u : 16 + 17 * sin(i * 2.74) + 32 * u) + 6 * sin(a)
    const y = -82 + (floats ? 58 : 66) * u + 11 * sin(i * 3.18)
    const q = p.cast * p.cast
    c.save()
    c.globalAlpha *= sin(u * PI)
    c.translate(x + q * (48 + cos(a) * 21 - x), y + q * (-84 + sin(a) * 20 - y))
    c.rotate(a)
    c.scale(0.56 + 0.4 * cos(t * 4 + i), 1)
    shape(c, 'M-2 0 Q-1 -3 1 -2 L2 -2 Q3 0 -2 2Z', i % 3 ? '#db2251' : '#f8525d', '#ff9778', 0.37)
    c.restore()
  }
}

export const widow: Painter = (c, p) => {
  const t = p.t + p.seed * 5.2
  const bloom = p.phase === 2
  const dx = 0.75 * p.walk * sin(p.stride) + 0.43 * cos(1.7 * t) - p.hurt * 1.65
  const dy = 0.95 * p.walk * cos(2 * p.stride) + 0.63 * sin(1.9 * t) - p.cast * 2.66
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  if (bloom) light(c, -14, -53, 56, '#f700354d')
  for (let i = 0; i < 4; i++) leg(c, i, p, dx, dy, bloom)
  c.save()
  c.translate(dx, dy)
  c.save()
  spine(c, t, p)
  veil(c, t, p, bloom)
  arm(c, false, t, p)
  c.restore()
  shoots(c, t, bloom, p.cast)
  abdomen(c, t, p, bloom)
  c.save()
  spine(c, t, p)
  bodice(c, t, p, bloom)
  c.restore()
  c.restore()
  // The face overlaps the first joint of the forward leg.
  leg(c, 7, p, dx, dy, bloom)
  c.save()
  c.translate(dx, dy)
  mask(c, t, p, bloom)
  c.save()
  spine(c, t, p)
  arm(c, true, t, p)
  ritual(c, t, p, bloom)
  c.restore()
  if (p.hurt > 0) {
    c.save()
    c.globalAlpha *= p.hurt
    light(c, 1, -42, 33, '#fff3d4d7')
    light(c, -18, -46, 22, '#ffb9b499')
    c.restore()
  }
  c.restore()
  for (let i = 4; i < 7; i++) leg(c, i, p, dx, dy, bloom)
  petals(c, t, p, bloom)
  c.restore()
}
