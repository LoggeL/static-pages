import type { Painter } from './contract'

// Orun, König des Reifs. His antlers hold the winter star. At half life the
// star collapses, the old pelt peels away and the sky shows through his ribs.
type Ink = string | CanvasGradient
const { sin, cos, atan2, PI, hypot, sqrt, max, min, floor } = Math
const tau = PI * 2
const paths = new Map<string, Path2D>()
function shape(d: string) {
  let obj = paths.get(d)
  if (!obj) {
    obj = new Path2D(d)
    paths.set(d, obj)
  }
  return obj
}

export const stag: Painter = (c, p) => {
  c.save()
  // Keep the high tines below the portrait edge even at full head lift.
  c.scale(1, 0.97)
  c.lineCap = c.lineJoin = 'round'
  const { cast, walk, hurt, detail } = p
  const t = p.t + 4 * p.seed
  const gait = p.stride
  const night = p.phase > 1
  const chill = 0.5 + 0.5 * sin(3.2 * t)
  const bob = walk * 0.86 * sin(gait * 2 - 0.45) + 0.36 * sin(t * 2) - cast * 0.62
  const sway = 0.54 * cos(gait) * walk - cast * 0.85 - hurt * 0.64
  const ink = '#060e1c',
    black = '#030812',
    blue = '#133753'
  const ice = night ? '#66dcff' : '#9feaff'
  const spark = hurt > 0.5 ? '#fff1cb' : '#f1ffff'
  const honey = night ? '#b798e4' : '#b58445'
  const sun = night ? '#efddff' : '#ffebae'
  const aura = night ? '#4199ff' : '#55d5fe'
  const ghost = night ? '#8781ff' : '#73c3e3'
  function fill(d: string, f: Ink, s?: Ink, w = 0.6) {
    const path = shape(d)
    c.fillStyle = f
    c.fill(path)
    if (s) {
      c.strokeStyle = s
      c.lineWidth = w
      c.stroke(path)
    }
  }
  function line(d: string, color: Ink, w = 0.5) {
    c.strokeStyle = color
    c.lineWidth = w
    c.stroke(shape(d))
  }
  function grad(x: number, y: number, dx: number, dy: number, a: string, b: string, d: string, k = 0.5) {
    const g = c.createLinearGradient(x, y, dx, dy)
    g.addColorStop(0, a)
    g.addColorStop(k, b)
    g.addColorStop(1, d)
    return g
  }
  function disk(x: number, y: number, r: number, color: Ink) {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, tau)
    c.fill()
  }
  function light(x: number, y: number, r: number, color: string, a: number) {
    const g = c.createRadialGradient(x, y, 0.1, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(0.4, color + '88')
    g.addColorStop(1, color + '00')
    const alpha = c.globalAlpha
    c.globalAlpha *= a
    c.fillStyle = g
    c.fillRect(x - r, y - r, r * 2, r * 2)
    c.globalAlpha = alpha
  }
  function star(x: number, y: number, r: number, color: Ink) {
    c.save()
    c.translate(x, y)
    c.scale(r, r)
    fill('M0-1Q.075-.08.7 0Q.06.06 0 1Q-.06.06-.7 0Q-.08-.08 0-1Z', color)
    c.restore()
  }

  // A ragged silk pennon, tethered at (x,y). Two waves travel to its frayed tip.
  function pennon(x: number, y: number, len: number, w: number, phase: number, dark: boolean) {
    const k = t * (2.7 + 0.25 * walk) + phase
    const a = w * sin(k) * 0.63
    const b = w * cos(k * 1.13) * 0.93
    const end = w * 1.2 * sin(k - 2) - cast * 4
    c.save()
    c.translate(x, y)
    c.scale(len / 45, 1)
    c.beginPath()
    c.moveTo(0, 0)
    c.bezierCurveTo(-9, -w + a, -12, w + b, -23, a - 2)
    c.quadraticCurveTo(-34, -w * 2.4 + b, -46, end - 3)
    c.quadraticCurveTo(-36, -w * 1.65 + b, -31, -w * 0.9 + b)
    c.lineTo(-38, -0.2 * w + b)
    c.bezierCurveTo(-22, -w + b, -24, w * 2 + a, -13, w * 0.85 + b)
    c.lineTo(-16, w * 1.42 + b)
    c.quadraticCurveTo(-6, w + a, 0, w)
    c.closePath()
    c.fillStyle = grad(0, 0, -45, 0, dark ? '#151631' : blue, dark ? '#263f6f' : ghost + 'b8', ice + '22')
    c.fill()
    c.beginPath()
    c.moveTo(0, -0.2)
    c.bezierCurveTo(-9, -w + a, -12, w + b, -23, a - 2)
    c.quadraticCurveTo(-34, -w * 2.4 + b, -46, end - 3)
    c.strokeStyle = dark ? honey : ice + 'ba'
    c.lineWidth = dark ? 0.63 : 0.4
    c.stroke()
    c.restore()
  }

  // Distal bones have a common 14-unit longitudinal axis. The near legs catch
  // a rim of ice, with the opposite pair set back into reflected blue light.
  const marrow = night
    ? grad(-2, 0, 2.2, 0, '#d4ffff', '#4bbcec', '#182d76', 0.32)
    : grad(-2, 0, 2.2, 0, '#f4ffff', '#93bed0', '#284865', 0.4)
  function limb(x: number, y: number, endX: number, endY: number, near: boolean, lower: boolean) {
    const vx = endX - x,
      vy = endY - y
    c.save()
    c.translate(x, y)
    c.rotate(atan2(-vx, vy))
    c.scale(1, hypot(vx, vy) / 14)
    fill(
      lower
        ? 'M-1.6-.7Q-.4-2 1.6-.9L1.23 3L.97 11.6Q2.13 13.95.35 15L-1.8 14L-1.1 11L-1.4 3L-2 1Z'
        : 'M-2.85-.1L-2-2L2.2-1.3Q3.1 1 1.8 5L1.35 12L2.28 14.4L.4 15.8L-1.65 15L-1.63 11.9L-3.1 6L-2.7 6.14L-3.6 3.64Z',
      near ? marrow : '#445d78',
      ink,
      0.91,
    )
    if (!near && !detail) {
      line('M-1.3.8L-1.3 7.1L-.4 12.6', '#7895ae', 0.62)
      c.restore()
      return
    }
    if (lower) {
      fill('M-.75 2L-.12 4.2L-.35 10.1L-1 12.35L-.6 7Z', near ? spark : '#597794')
      line('M-1.36 4L1.1 3.2M-1.22 5L1.2 4.4', near ? honey : blue, 0.72)
      fill('M-1.25 12L.25 10L1.25 12L-.15 14L-1.26 13Z', blue, near ? honey : ink, 0.38)
    } else {
      fill('M-2.5.45L-.66.23L-.6 5.3L-1.3 7.24L-1.88 4L-2.62 5.16Z', near ? '#d2f3ff' : '#587392')
      fill('M.95.1L2 1.1L1.27 6.6L.33 11L.64 5.7L-.25 3.25Z', blue)
      line('M-1.68 9.91L1.58 9.2', ink, 1.75)
      line('M-1.68 9.91L1.58 9.2', near ? honey : '#546685', 0.66)
    }
    c.restore()
  }

  function leg(front: boolean, near: boolean) {
    // Four-beat walk. During stance the hoof moves backwards linearly relative
    // to the body; swing runs a cycloid. Solve carpus and hock as an IK pair.
    const z = gait / tau + (front ? 0.76 : 0) + (near ? 0 : 0.5)
    const u = z - floor(z)
    const stance = 0.61
    const f = max(0, (u - stance) / (1 - stance))
    // Both velocity components agree at toe-off and at the next heel strike.
    const arc = sin(PI * f) ** 2
    const run = u <= stance ? 1 - (2 * u) / stance : 2 * f - 1 - sin(tau * f) / (PI * stance)
    const rear = near ? 0 : 4
    const x = (front ? (near ? 10 : 20) : near ? -28 : -17) + run * (9.5 * walk) - sway
    const y = -rear - (front ? 9 : 7.5) * arc * walk - bob
    const ankleX = x - 1.5 + walk * 2.2 * arc
    const ankleY = y - 4.3
    const stride = walk * run
    const pivotX = front
      ? 8 + rear * 1.4 + stride * 3.3 + arc * walk * 3
      : -18 + rear * 0.84 + stride * 3.7 + arc * walk * 4.1
    const pivotY = (front ? -33 : -31) - rear * 0.65 + walk * arc * 1.6
    const dx = ankleX - pivotX
    const dy = ankleY - pivotY
    const m = hypot(dx, dy)
    const r = front ? 0.496 : 0.52
    const bend = sqrt(max(0.3, (front ? 14.9 : 16.7) ** 2 - (m * r) ** 2)) * (front ? 0.75 : -1)
    const jointX = pivotX + dx * r + (bend * dy) / m
    const jointY = pivotY + dy * r - (bend * dx) / m
    c.save()
    c.translate(ankleX, ankleY)
    c.rotate(walk * arc * (1.42 - f * 1.9))
    fill('M-1.72-.86L1.24-.8L1.9 1.7L4.9 3.8L4.5 4.32L-.42 4.18L-1.36 2.51Z', ink, black)
    fill('M-.72 1.7L1.73 1.25L3.53 3.22L1.7 2.76L.29 3.86Z', near ? ice : '#59718d')
    if (near || detail) line('M-.13 4L4.33 4', near ? spark : '#7188a5', 0.51)
    c.restore()
    limb(jointX, jointY, ankleX, ankleY, near, true)
    limb(pivotX, pivotY, jointX, jointY, near, false)
    c.save()
    c.translate(jointX, jointY)
    if (!front) c.scale(-1, 1)
    fill(
      'M-2-.9L.1-3.42L2.75-.32L1.27 1.85L.71 3.02L-1.75 1.8Z',
      near ? blue : '#1c2840',
      near ? honey : ink,
      0.55,
    )
    fill('M-1-.45L.26-2L1.3-.2L.15 1.7Z', near ? spark : '#6b96b4')
    if (near && detail) {
      line('M-.56-2.95L-2.61-1L-2.25.88M1.52-1.89L2.79-.38L1.91 1.23', sun, 0.4)
    }
    c.restore()
    const hx = (front ? 12 : -24) + rear * 0.86
    const hy = (front ? -45 : -44) - rear * 0.62
    c.save()
    c.translate(hx, hy)
    c.rotate(atan2(hx - pivotX, pivotY - hy))
    c.scale(front ? 0.79 : 1, hypot(hx - pivotX, hy - pivotY) / 14)
    const hide = night ? '#17336a' : '#577996'
    fill(
      'M-7-.4Q-4.9-7 3.6-4Q8-2 6.3 5.1L3.1 10.32L3.7 12.9L1.27 12L.4 15.14L-2.26 13.65L-4.27 7.43L-4.47 9.16L-6.82 5.36L-5.8 5.43L-7.91 2.14Z',
      near ? grad(-6, 2, 4.8, 7, hide, '#182e50', ink, 0.63) : '#16263e',
      ink,
      0.84,
    )
    if (near) {
      fill(
        'M-6 2Q-4-1.63.15.8L-1.7 1.36L-2.13 5.48L-.69 9L-2.44 7.29L-2 11Q-6.08 5-6 2Z',
        night ? '#345490' : '#adcdd9',
      )
      fill('M-5.8 1.8L-2.78 1L-3.8 2.26L-4.1 5.54Z', spark)
      fill('M1.85 1.4Q4.38.42 4.17 4.37L.78 9.8L1.45 5.86L.07 6.68Z', blue)
      if (detail) {
        line(
          'M-6.57.6Q-5.3 3.1-4.1 3.3L-2.12 5.85M-3.36.55Q-.4 1.12-.43 5.39M4.6-.41L5.5 2.66L3.23 5.91M-3 8L-.5 11L2.57 9.3',
          ice,
          0.38,
        )
      }
      line('M-3.43 9.55L.07 12.37L2.76 10.6M-1.96 12.34L.8 14L1.93 12.7', honey, 0.65)
    }
    c.restore()
  }

  if (cast > 0.01 || night) {
    c.save()
    c.globalAlpha *= min(1, cast * 1.3 + (night ? 0.45 : 0))
    c.translate(0, -4)
    c.scale(1, 0.15)
    const r = 28 + cast * 26
    c.rotate(t * 1.7)
    for (let i = 0; i < 6; i++) {
      c.rotate(PI / 3)
      c.beginPath()
      c.arc(0, 0, r, 0.06, 0.95)
      c.strokeStyle = aura
      c.lineWidth = 1.25
      c.stroke()
      star(r, 0, 4, spark)
    }
    c.restore()
  }

  c.translate(sway, bob)
  light(-4, -42, 42, aura, 0.17 + 0.14 * cast)
  pennon(-23, -49, 40, 4.8, 1, false)
  pennon(-14, -41, 46, 3.6, 2, true)
  if (night) pennon(-3, -37, 51, 4, -2, false)
  leg(false, false)
  leg(true, false)

  const fur = grad(
    -12,
    -55,
    -10,
    -32,
    night ? '#81bdff' : '#f2fbff',
    night ? '#2b4577' : '#87abc4',
    '#102442',
    night ? 0.17 : 0.41,
  )
  const rime = grad(0, -55, 0, -38, spark, ice, '#437497')
  const gilt = grad(5, -53, 18, -38, '#744422', sun, '#6d4029', 0.33)
  // Tail tuft, spine and curled sea of spindrift at the withers.
  c.save()
  c.translate(-30, -48)
  c.rotate(0.12 * sin(t * 3) + 0.18 * walk * cos(gait))
  fill('M2-3C-6-4-7 3.2-15 3L-10 5L-14 7Q-5 7-2 2L-3.5 6L2 2Z', night ? ghost : '#bcdcef', ink, 0.78)
  fill('M1-2Q-6.2-3.1-9 3Q-4-.7 1-.7Z', spark)
  c.restore()
  fill(
    'M-34-43Q-33-52-26-52.8Q-21-54-16-52L-5-52.4L-8-54L.2-53.7L6-57L16-55Q25-52 23-45L21-40L23-36L20-36.5L19-31L17.6-33L14.9-29.1L11-32L9-30.5L6-33.8L2-32.4L1-34L-4.8-33.2L-11.2-35.3Q-18.5-40-26-36Q-33-37-34-43Z',
    fur,
    ink,
    1.12,
  )
  fill('M-33-44Q-32-53-24-52.2L-16-50L-19-49L-12-47.6Q-22-49.5-23-47L-27-48L-26-46L-30-45L-29.4-47.7Z', rime)
  fill('M-30-41L-24-46L-12-47L-16-46Q-22-45.5-25-40L-27-41Z', '#253e60')
  fill(
    'M-20-52Q-4-52.23 3-54.3L6-49L-2-45.5L.64-49.74L-4-48.3L-3-50.12L-11-48.2L-9-49.9L-17-48.8L-14-50.2Z',
    rime,
  )
  line('M-30-50.3Q-25-54-17-51.2Q-11-50.42-4-52.32L4-54.48', spark, 0.72)
  fill(
    'M-19.7-42L-12.14-45L-5-44.8L5.2-50L10-47L7-38L2.5-34L-4-34.6L-11-37.1L-14-40Z',
    night ? black : '#182e4a',
  )
  // An exposed lantern behind the ribs.
  if (night) {
    light(-4, -42, 10.1, '#305dff', 0.93)
    light(-3, -41, 5.2 + chill * 1.7, '#20eaff', 0.92)
    star(-4, -41, 5.2 + chill, spark)
    for (let i = 0; i < 10; i++) {
      disk(-10 + 5.55 * sin(i * 3.65), -42 + 2.92 * cos(i * 4.27), 0.16 + 0.22 * sin(i + t) ** 2, ice)
    }
  }
  for (let i = 0; i < 6; i++) {
    c.save()
    c.translate(-14 + 3.14 * i, -47 - i * 0.38)
    c.scale(0.83 + i * 0.04, 0.63 + i * 0.1)
    c.rotate(0.43 - i * 0.069)
    fill(
      'M.5-.64C-4 3.4-1.6 9.6 1.4 11L2.63 12.52C-.26 6.75-.95 3.5 1.7.43L1.33-1.36Z',
      night ? ice : '#7b9db6',
      blue,
      0.5,
    )
    if (detail || night) line('M.2.13Q-3.66 4.5.68 9.8', night ? spark : '#d1ebfa', 0.58)
    c.restore()
  }
  leg(false, true)
  leg(true, true)

  // A curling strip of the old king's banner lies over the near flank.
  pennon(4, -50, 37, 3.6, 4.1, true)
  if (detail) {
    line('M-27.4-46.1L-27-43L-25.3-44M-25.55-42.59L-24.65-40L-23-41.78M-21-42L-19.3-40', spark, 0.39)
    line('M-31-47Q-26-52-19-49M-20-47Q-11-46-7-49M-13-48L-11-48.5M-31-44L-33-40', ice, 0.38)
  }
  // Shoulder gorget and the gold chain oath; both survive the transformation.
  fill(
    'M-1.1-52.8Q3-59 13-57L18-48L14-42L10.4-38.2L6.6-40.43L7.8-38L2.6-40.7L5-41.83L-.8-42L1.1-45L-5-44L-2.7-47.2L-7-48.2Z',
    grad(0, -56, 10, -40, '#80a9bc', '#29375b', ink, 0.67),
    gilt,
    0.91,
  )
  fill('M-4-48.2L2.25-53.72L8.25-54.88L4.1-50.6L5.83-50.28L.72-47.1L1.95-49.6Z', '#799ab2')
  line('M-3.52-48.42L3.58-51.4L2.18-48L5.78-48.3L1.88-44L6.24-45.64L5.28-42L9.1-43.4', sun, 0.52)
  fill('M-3-45Q-12-41-22-46Q-11.7-37.2-3-43.9Z', honey, ink, 0.3)
  line('M-21.7-45.34Q-11-34.27 1.23-42M-18-43.2Q-8-30.52 3-41', honey, 0.46)
  if (detail) {
    line(
      'M-19.4-44.8L-17-44M-12.5-42.95L-8-42.88M-17.5-42.28L-15.69-41.25M-11-39.7L-9.08-39.45M-5-39.72L-3.44-40.16M-6.15-37.15L-4.86-37.35',
      sun,
      0.39,
    )
    line(
      'M-17.9-43.98L-18.27-42.86M-14.86-43.4L-15-42.32M-11.88-43.1L-11.87-42.04M-8.98-43.05L-8.72-42.06M-6.1-43.36L-5.88-42.46',
      ink,
      0.4,
    )
  }
  c.save()
  c.translate(-7.3, -36.98)
  c.rotate(0.26 * sin(t * 2.8) + 0.33 * walk * sin(gait * 2))
  fill('M0-1L2 2L0 6L-1.85 2Z', blue, honey, 0.6)
  fill('M0 .53L.82 2L0 4.4L-.91 2Z', ice)
  c.restore()
  // An icy mane travels up the neck. The outer strands lag behind its motion.
  pennon(16, -64, 34, 3.21, 5.4, false)
  pennon(18, -67, 45, 2.85, 3, false)
  const plume = grad(
    5,
    -67,
    22,
    -50,
    night ? '#67cdff' : '#f3ffff',
    night ? '#172e6c' : '#a6cddf',
    '#213959',
    0.65,
  )
  fill(
    'M23-75L16-71L10-68L11-67L2-64L7-63L-3-58L2-58L-6-54L3-54.7L-1-51L9-54L5-49L12-51L11-46L15-47L13-41L17-42L16-36L20-39L19-32L24-37L25-34L28-40L30-38L29-46L32-45L30-52L33-50L31-58Q31-65 35-68L32-74Z',
    plume,
    ink,
    1.03,
  )
  fill(
    'M21-72L11-67L15-67L7-64L13-65L2-59L8-61L-.6-55.6L9-59.7L6-56.5Q13.4-58.3 18-65L15-61.9L23-66Z',
    night ? ice : '#fffefd',
  )
  fill(
    'M22-68Q16-57 8-54L13-55.1L9-51L14-53L13-48L17-52L16-45L21-48L20-42L24-43L24-39L27-43.8L27-51L30.7-48.65L29-57L31-62.4Z',
    night ? '#0c173c' : '#365578',
  )
  fill(
    'M24-65L21-58L24-60L21-50L24-53L24-46L26-50L27-47L26-55L28.72-52L28-59L31-56L29-65Z',
    night ? '#5675db' : '#a0bfce',
  )
  fill('M23-65L23.7-58L26-60L25-54L28.2-58.5L28-65Z', ink)
  line(
    'M8-62L15-65M4-58L11-61M11-56L18-62M14-53L18-57M28-45L29-41M18-47L17-39M25.88-49L25.4-43.4',
    night ? ghost : ice,
    0.57,
  )
  if (detail) {
    fill(
      'M20.5-69.2Q15-63 7-59.7L12-60.46L10.19-57.5Q16-60.26 16.8-62.8ZM8-57.8Q4-55.6 1-55.5Q5.5-55.5 8-55.93L7-54.61L10.66-57.75Z',
      night ? '#94fbff' : '#def9ff',
    )
    line(
      'M17.87-61.85Q15.24-58.82 12-58L14-57.72M12.66-55.77L11.16-54.68M12.81-50.41L14.2-52.14M14.2-48L15.4-50.77M19.47-44.35L19.42-39.99M25.67-45.2Q24.36-42.5 24.7-38.17M28.1-42.49L26.17-38.64M21.52-55.22L20-51.5M26.44-62.12L28.45-60L28.77-62.34',
      ice,
      0.44,
    )
    line(
      'M3.55-55.31L9-57.37M1.6-57L7-59.12M7.3-52.08L12.38-54.62M13.95-49.71L16.66-54.33M19-50.93L20.26-54.41M23.48-44.4L22.5-41M26.3-53L28.34-48.25M28.6-47.92L29.84-43.74M19-54.46L19.41-57.7',
      blue,
      0.51,
    )
  }
  if (night || cast > 0.12) {
    light(21, -54, 17, ghost, 0.2 + 0.26 * cast)
    fill('M20-64L17-49L20-52L18-42L22.5-52L20.42-51.12L22-63Z', ice)
    fill('M26-59L30-46L27-49L28-39L25-49L27-47.4Z', spark)
  }
  fill('M13-67Q18-61 31.7-57.4L30.5-53C23-53.5 13-59 11.6-64.4Z', blue, honey, 0.8)
  line(
    'M12.5-64.2Q20-56.9 30.49-55M13.27-65.4L14.22-62.87L17.44-62.95L17.68-60.64L20.64-61.2L22-58.7L24.98-59.11L26-57.4L28.45-57.8',
    sun,
    0.51,
  )
  // Compass-shaped seal catches light at the shoulder.
  c.save()
  c.translate(9, -47)
  c.rotate(0.23)
  fill(
    'M0-10L2.1-5L5-5L4-2L7 0L4 2L5 5L1.9 5L0 10L-2.1 5L-5 5L-4 1.7L-7 0L-4-1.7L-5-5L-2-4.9Z',
    ink,
    gilt,
    0.86,
  )
  fill('M0-6.82L3.1.13L0 6.8L-3.36.12Z', blue, sun, 0.71)
  fill('M0-4.4L1.9.06L0 3.67L-1.55 0Z', ice)
  star(0, 0, 2.4, spark)
  if (detail) {
    line(
      'M-3.31-2L-3-3.1L-2.12-2.69M2.2-2.7L3.23-3.15L3.56-2M-3.65 2L-3.12 3.3L-2.1 2.8M2.27 2.68L3.15 3L3.54 1.96',
      honey,
      0.42,
    )
    line('M-6 0L-4-.51L-3.1 0L-4 .59ZM6 0L4 .48L3 0L4-.47Z', sun, 0.38)
    light(0, 0, 7.7, aura, 0.24 + chill * 0.4)
  }
  c.restore()

  c.save()
  const pitch =
    -0.025 +
    0.025 * sin(t * 1.7) +
    0.038 * sin(gait * 2 + 0.75) * walk -
    0.106 * cast +
    0.047 * sin(cast * PI) -
    hurt * 0.038
  c.translate(26, -70 + 0.29 * cos(t * 2.4) - 1.3 * cast)
  c.rotate(pitch)
  c.translate(-26, 70)
  light(20, -86, 23 + 3 * cast, aura, 0.25 + cast * 0.28)
  // The wheel and cruciform star hanging free between the antlers.
  c.save()
  c.translate(21, -92 + 0.62 * sin(t * 1.64))
  const radius = (night ? 10.1 : 7.7) + cast * 1.9
  c.scale(radius / 10, radius / 10)
  light(0, 0, 15, night ? ghost : aura, 0.29 + 0.23 * chill + cast * 0.2)
  if (!night) disk(0, 0, 9.2, '#0f345a90')
  if (night) {
    disk(0, 0, 8.44, '#151632')
    disk(0, 0, 8.18, '#b9cbff')
    disk(0.22, -0.2, 7.65, black)
    fill('M-7 0Q0-6.4 7 0Q0 6.4-7 0Z', '#0b2255', ice)
    fill('M-5 0Q0-4.7 5 0Q0 4.7-5 0Z', ice)
    c.save()
    c.translate(1.4 * cos(2 * t) * (1 - cast), 0.42 * sin(t) * (1 - cast))
    fill('M0-3.54Q3 .29 0 3.54Q-3 .29 0-3.54Z', black)
    star(0, 0, 1.12, spark)
    c.restore()
    if (detail)
      line(
        'M-6.58-2.66L-3.57-4.27L-2.9-5.51L-1.15-4.09M.51-5.8L2.01-4.33L4.48-5.21M-3.69 5.6L-2.58 4.3L-1.13 5L1.24 4.34L2.16 5.88L4.08 3.86',
        ghost,
        0.43,
      )
  }
  c.save()
  c.rotate(t * 0.22 + cast * 1.3)
  for (let i = 0; i < 8; i++) {
    c.rotate(PI / 4)
    line('M1.24-9.78Q3.8-9.56 6.18-7.82', i % 2 ? ice : honey, 0.63)
    if (!night) line('M0-1.6L0-9M-2.1-7.1L0-5.3L2.1-7.1', ice, 0.84)
    fill('M0-12.45L.76-10L0-8.1L-.76-10Z', i % 2 ? honey : sun)
  }
  c.restore()
  if (!night) {
    fill('M0-7L3 0L0 7L-3 0Z', '#2e608d', honey)
    star(0, 0, 6, spark)
  }
  c.restore()

  const crystal = grad(
    0,
    -101,
    0,
    -75,
    spark,
    night ? '#46caff' : '#9feaff',
    night ? '#283a9a' : '#41709d',
    0.56,
  )
  function icicle(x: number, y: number, len: number, w: number) {
    c.save()
    c.translate(x, y)
    c.scale(w, len)
    fill('M-1 0L-.83 .33L0 1L.97 .2L.8-.06Z', night ? '#426bdb' : '#6daad6')
    fill('M-.87 .16L0 1L-.21-.06Z', ice)
    if (detail) fill('M0 .14L.62 0L.14 .76Z', spark)
    c.restore()
  }
  // Far antler. Its more vertical fan leaves clear air behind the muzzle.
  fill(
    'M28-75Q35-82.6 33-90L30-96L33.76-93Q35-97 34-103L35.8-95L39.8-99Q35-91 36.56-86Q38-83 43-87L44-95L46-100L46-92L51-96L47-88Q51-87 55-92L55.8-99L57-94L62-101L59-92L65-94Q57-86.5 49-84Q52-81 59-82L49-80Q40-84 32-74Z',
    crystal,
    ink,
    0.91,
  )
  fill('M32-78Q36-84 34-94L36-89L35.72-83L43-85L45-94L45-86L52-87L59-92L55-87L40-82Z', ice)
  line('M34-79L37-82L48-85L57-89M45-87L46-94M57-90L60-96', spark, 0.78)
  if (detail) {
    line(
      'M34-79L37-80L42-82.5L46-82L49-81.6L53-81.48M40-83.17L43-84.07L41.97-84.57M34.36-87.69L35.6-90.63L34.13-93.25M51-85.74L56.49-89.41L54-88.82',
      blue,
      0.36,
    )
    light(53, -89, 11, aura, 0.24 + chill * 0.16)
  }
  icicle(43, -82, 6, 1)
  icicle(48, -81.3, 10.4, 1.39)
  icicle(51, -81.2, 5.3, 0.92)
  icicle(55.7, -87.6, 4.2, 0.72)
  // Ears from under the antler roots. The near ear listens, then folds.
  fill('M31-74Q35-81 42-78L38-75L31-72Z', blue, ink, 0.85)
  line('M33.19-76L39-77.73L35.56-75.3', ice, 0.64)
  c.save()
  c.translate(25, -72)
  c.rotate(sin(t * 4.67) ** 9 * 0.17 - cast * 0.22)
  fill('M2-3C-4-7-8-4-14-6Q-8 3.57 1.15.6Z', '#98c5db', ink, 0.94)
  fill('M0-.3Q-6.5-4-11-4L-6-.8L-5-2Z', ink)
  line('M-12-5Q-4-4.1-1-3', spark, 0.67)
  c.restore()
  // Lower jaw rotates open during the call. A second row of teeth grows out
  // of the void after the star dies.
  c.save()
  c.translate(30, -67)
  c.rotate((night ? 0.33 : 0.04) + cast * 0.28 + 0.013 * sin(t * 3.9))
  fill(
    'M-3.5-2L3.43-.3L10.8 3.4L14.64 1.8L14.16 5.4L10.5 6.62L4.62 4.98L.63 5.29L-2.76 3L-2 2L-4.3 1Z',
    blue,
    ink,
    0.97,
  )
  fill(
    'M-2.63 1L3.2 2L4.1.4L5.03 2.9L6.37 1.71L6.89 3.25L7.8 2.62L8.43 3.95L9.1 3.43L10.14 4.62L12.1 3.85L13.78 2.36L12.42 5.33L10 5.7L6 4.3L1.48 4.32Z',
    night ? ice : '#c4e6ed',
  )
  if (night) {
    fill('M1 1L1-2L3 1.3L4.6-.62L5.2 3.2L9.64-.42L7.6 3.62L12.3 2L9.74 4.61Z', spark)
    line('M-.88 3.51L4.46 4.73L10.15 5.88L13.25 4.91', spark, 0.71)
  }
  c.restore()
  // Long faceted elk skull with an open nasal cavity and a sunken orbit.
  const ivory = grad(31, -77, 27, -64, '#fffee9', night ? '#88bddd' : '#c7e4ea', '#284a6c', 0.59)
  fill(
    'M23.72-75.12L27-78L33-77.14L36.5-74.72L37.25-72.51L43-68.35L46.84-67L47.21-64.78L45.58-62L42-62.21L40.68-61.17L39.86-62.72L38.55-61.78L37.76-63.01L37-62.52L34.6-65L32.8-65.4L30.61-64.32L26.8-65.35L25.4-68.8L22.31-71Z',
    ivory,
    ink,
    1.14,
  )
  fill('M25-75L31.5-77L35-74.5L30.8-75.05L28-73.49L26.7-70L25.9-72Z', spark)
  fill(
    'M32-75.24L36.26-73.4L40.8-68.9L46-66.9L41-67.62L37-69.4L38.52-67.8L35.53-69.23L34-71.53L31-72Z',
    '#547da3',
  )
  fill('M43.79-67L46.7-66.23L46-64.6L44-63L41.76-63.21L43.48-64.63L41.32-65Z', ink)
  fill('M36.21-68.89L39.5-67.9L42.3-65.85L40-65.42L39.32-64.24L38.26-64.94L38.45-66.81Z', blue)
  line('M35.8-73.4L42.12-68.5L45.67-67.29M28.7-68.04L30.2-66.49L34.93-67.9L36.75-66', spark, 0.69)
  fill('M28.6-71.81L31.52-73.43L35.34-71.08L34.17-68.3L30.19-67.62L28.14-69.16Z', black, blue, 0.6)
  light(32, -70.17, 5 + cast * 2, aura, 0.6)
  fill('M29.35-70.94L32.43-71.12L34.13-70.1L31.42-69.23Z', spark)
  star(32, -70.06, 1.73 + 0.33 * chill + cast, spark)
  if (detail) {
    line(
      'M27-73L28.25-71.61L27-70.74L28.71-67.89M33-72.9L35-71.4L37.67-70.3M33.08-66L35.13-67.14L36.06-66.23M40.33-66.2L41.13-65.91M44.7-66.35L45.99-65.97M39.4-64.61L39.1-63.31M41-63.82L41.34-62.69',
      blue,
      0.33,
    )
    line('M37.37-67.65L40-66.11M27.17-68.12L28.53-65.82L30.88-65.7M44-64L45.06-64.08L46.12-65.56', spark, 0.36)
  }
  if (night) {
    fill('M35-73.8L32.2-74.7L32.6-73.32L35-72.66ZM32-66.83L35-68L33.34-66L31.1-65.7Z', ink)
    line('M33-74L34.48-73.45M32.41-66.31L33.87-66.95', spark, 0.6)
    fill('M35-64L36.7-59.54L37-63.8L39.6-58L39.47-63.1L42.67-55L42.19-62Z', ice)
    line('M41-62L42.63-55M36-63.7L36.63-59.54', spark, 0.66)
    light(40, -60, 6, ghost, 0.57)
  }
  // The great, swept-back antler. The roots are thick and dark, terminating
  // in long white, individually split tines and hanging splinters of rime.
  fill(
    'M28.42-75.49Q18.5-83.17 13-84Q6-93 11-104L6-100L1-105Q4-101 4-97L7-88L1-93L9-82Q-8-82-9-95L-6-103L-11-98L-15-106L-14-97L-20-101L-13-93L-11-86Q-24-89-25-96L-25-102L-27-99L-32-105L-30-96L-36-98L-27-92L-25-88Q-37-90-42-99L-41-95L-50-99L-44-92L-50-90L-40-90L-33-87L-39-85Q-30-86-19-83L-12-82L-17-79L-8-81L.4-79L-6.9-76.6L5-77Q14-81.7 24-71Z',
    crystal,
    ink,
    1.1,
  )
  fill(
    'M25.21-74.37L17-79.4L7-81.24L-.1-80.44L-15-83L-30-86.92L-43-91.22L-46-96L-36-91L-27-88L-24.76-88L-29.1-96L-26-94L-21.51-88.12L-11-85L-12-94L-8.7-86L-4-83.31L8.27-81.63L10-83.21L6.28-97.38L10-86.2L13-83L17-82.29L22.28-79.21Z',
    night ? '#66dfff' : '#d7fcff',
  )
  line(
    'M26-77Q17-82 10-81L-5-82L-28-87L-39-91L-45-96M-23-88L-28.67-96L-30-102M-9-84L-12.14-95L-14-102M11-82L6-98L9-101M-12-95L-8-100',
    spark,
    0.74,
  )
  if (detail) {
    line(
      'M18.5-78.7L11-80.2L3.68-79.83L6-80.53M22-76.08L18.6-79.94L19.6-79.31M1.77-78L6.84-79.39L-.62-78.45M-5-81.3L-7.31-83.27L-11.47-84.2M-10.14-90.51L-11.73-92.68L-11.34-89.21M-13.13-83.66L-18-85L-20.16-84.64L-18-84.2M-23.56-86.5L-28.78-88.07L-30.57-87.31M-25.86-91L-29.1-94.63L-26.32-92.59M-32-88L-37.6-90.26L-38.53-91.24M-43-92.6L-45.44-95.43M4.47-97.66L6.86-92.27L6.67-95.9M9.6-87.69L11.1-84.19',
      blue,
      0.37,
    )
    light(-28, -89, 13, aura, 0.17 + chill * 0.25)
    light(6, -85, 10, aura, 0.21 + chill * 0.2)
  }
  icicle(-38, -89, 7, 0.92)
  icicle(-29, -85.8, 5.76, 0.86)
  icicle(-23, -84, 11.6, 1.24)
  icicle(-20.37, -83.4, 6.78, 0.93)
  icicle(-11.92, -81.02, 5.14, 1.01)
  icicle(-5.4, -80.68, 11, 1.6)
  icicle(-2.87, -77.2, 4.64, 0.79)
  icicle(4.5, -77.64, 5.58, 0.92)
  fill('M20.2-75L24.1-81L29.4-76.7L32.5-81.9L32-76L30.1-74.49L28-70L25.62-74.21L22-72Z', blue, honey, 0.75)
  fill('M25-76L27.71-78L29-75.5L27.7-73Z', ice, sun, 0.43)
  star(27.5, -76, 2.42, spark)
  if (detail || cast > 0.15 || night) {
    star(-11.84, -93.67, 1.8 + chill, spark)
    star(-27.6, -87.65, 1.52 + cast, spark)
    star(45.33, -85.71, 1.4 + cast, spark)
    if (night) {
      // A ring of slowly orbiting splinters flees the black star.
      for (let i = 0; i < (detail ? 9 : 6); i++) {
        const a = i * 2.3999 + t * 0.57
        c.save()
        c.translate(21 + 40 * cos(a), -91 + 14.19 * sin(a))
        c.rotate(a)
        fill('M0-3.62L1 .17L-.5 3.6L-1.1-.73Z', '#6173dd', ice, 0.36)
        c.restore()
      }
    }
  }
  // Breath starts at the moving muzzle, then breaks into crystals.
  const breath = max(0, sin(t * 2.87 - 0.3)) * 0.7 + cast * 0.67
  if (breath > 0.02) {
    c.save()
    c.translate(45.11, -63.8)
    c.globalAlpha *= min(1, breath)
    c.scale(0.68 + breath * 0.45, 0.78 + cast * 0.35)
    light(6.7, 5.29, 10, aura, 0.39)
    fill(
      'M0 0C5 0 3.9 5.1 10 5Q15 4 17 10C10 5 7 15 0 0Z',
      grad(1, 0, 16, 8, '#d2faffc4', '#98ecff68', '#89c6ff00'),
    )
    for (let i = 0; i < 5; i++) {
      const k = (t * 0.95 + i * 0.29) % 1
      star(2 + 17 * k, 1 + 8.9 * k + sin(t * 3 + i) * 2.3, sin(k * PI) * (1.1 + cast), ice)
    }
    c.restore()
  }
  c.restore()

  if (cast > 0.01 || night) {
    // Whorls tighten as the blizzard gathers. Gaps in the curves leave the
    // knees and chest seal visible even at the crest of the spell.
    const wind = t * 1.53 + cast * 1.53
    c.save()
    c.globalAlpha *= min(1, cast * 1.11 + (night ? 0.28 : 0))
    c.translate(0, -22 - cast * 6)
    c.rotate(-0.16 + 0.22 * sin(wind))
    for (let i = 0; i < 3; i++) {
      const k = wind * 0.53 + i / 3
      const u = k - floor(k)
      c.save()
      c.globalAlpha *= sin(PI * u)
      c.translate(0, 13 - 46 * u)
      c.scale(1 + 0.21 * sin(PI * u), 1)
      if (i % 2) c.scale(-1, 1)
      fill('M-51-6Q-60 9 10 5C8 8-66 9-51-6Z', ice)
      line('M-43-5Q-55 1-30 3M31 4Q68-2 42-9', spark, 0.8)
      line('M-24 8Q55 7 53-6', aura, 1.22)
      star(-44, 2, 2.4, spark)
      star(35, 3.26, 1.7, spark)
      c.restore()
    }
    c.restore()
  }

  const count = (detail ? 15 : 5) + (night ? 7 : 0) + floor(cast * 21)
  for (let i = 0; i < count; i++) {
    const k = i * 1.618 + t * (0.11 + (i % 3) * 0.029)
    const u = k - floor(k)
    const x = 56 - 116 * u
    const y = -50 + 39 * sin(i * 6.977 + t * 0.6) + 4 * sin(t * 3 + i)
    const size = sin(u * PI) * (1.38 + 0.79 * sin(t * 4 + i) + 0.42 * cast)
    if (i % 3) disk(x, y, 0.23 * size, ice)
    else star(x, y, size, spark)
  }
  if (hurt > 0.02) {
    light(8, -48, 28, '#fff0bd', 0.6 * hurt)
    light(32, -69, 13, '#ffefdd', 0.62 * hurt)
  }
  c.restore()
}
