import type { Painter } from './contract'

// Malkor, der Glockenhüter. His bell is a prison: the fracture in the
// casting becomes the outline of two independently swinging halves.
const contours = new Map<string, Path2D>()
const plates = new Map<string, HTMLCanvasElement>()
function shape(d: string) {
  let line = contours.get(d)
  if (!line) {
    line = new Path2D(d)
    contours.set(d, line)
  }
  return line
}
type Ink = string | CanvasGradient
const iron = '#110f15'
const light = '#ffdf93'
const seam = 'M7 -21L4 -11L7 -9L3 -5L8 -2L5 2L8 4L5 9L10 12L9 16L13 24'
const mouth =
  'M-27 13C-16 10 -16 2 -15 -5Q-14 -14 -8 -15Q0 -18 8 -15Q14 -14 15 -5C16 2 16 10 27 13L27 16C17 23 -19 22 -27 16Z'
const fissure =
  'M4 -15L4 -11L7 -9L3 -5L8 -2L5 2L8 4L5 9L10 12L9 16L11 20M4 -5L1 -6L-3 -5M6 9L1 9L-1 12L-6 12M9 15L13 13L14 11L17 10'

export const bell: Painter = (target, p) => {
  let c = target
  const { sin, cos, PI, max, abs } = Math
  const { stride: s, walk, cast, detail } = p
  const t = p.t + 4 * p.seed
  const torn = p.phase > 1
  const pulse = 0.5 + 0.5 * sin(t * 3)
  const breath = sin(t * 1.87)
  const swing = walk * cos(s)
  const step = walk * sin(s)
  const heave = walk * (0.5 - 0.5 * cos(2 * s))
  const ring = cast * cast
  const fire = torn ? '#ffb52e' : '#f78321'
  const flash = Math.min(1, 0.27 + pulse * 0.12 + cast * 0.57 + p.hurt * 0.7 + (torn ? 0.26 : 0))
  const x = swing * 0.82 + cast * 1.4
  const y = 0.68 * breath - heave * 2.2 + p.hurt * 1.6 - 2 * ring

  c.save()
  c.lineCap = c.lineJoin = 'round'
  c.imageSmoothingEnabled = true
  c.imageSmoothingQuality = 'high'
  function paint(d: string, fill: Ink, outline?: Ink, w = 0.85) {
    const path = shape(d)
    c.fillStyle = fill
    c.fill(path)
    if (outline) {
      c.lineWidth = w
      c.strokeStyle = outline
      c.stroke(path)
    }
  }
  function line(d: string, col: Ink, w = 0.6) {
    c.lineWidth = w
    c.strokeStyle = col
    c.stroke(shape(d))
  }
  function oval(cx: number, cy: number, rx: number, ry: number, fill: Ink, outline?: Ink, w = 0.56) {
    c.beginPath()
    c.ellipse(cx, cy, rx, ry, 0, 0, 2 * PI)
    c.fillStyle = fill
    c.fill()
    if (outline) {
      c.lineWidth = w
      c.strokeStyle = outline
      c.stroke()
    }
  }
  function enter(x: number, y: number, a = 0, scale = 1) {
    c.save()
    c.translate(x, y)
    if (a) c.rotate(a)
    if (scale !== 1) c.scale(scale, scale)
  }
  function gradient(x: number, y: number, dx: number, dy: number, ...colors: string[]) {
    const g = c.createLinearGradient(x, y, dx, dy)
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
    return g
  }
  function gold(x: number, w: number) {
    return gradient(x, 0, x + w, 0, '#482624', '#b97d37', '#ffe69a', '#b36d28', '#472720', '#80502e', '#e7ac52')
  }
  function steel(x: number, w: number) {
    return gradient(x, 0, x + w, 0, '#30323a', '#6e7c84', '#363844', '#15151d', '#2b2023', '#74513b')
  }
  function glow(x: number, y: number, r: number, alpha: number) {
    c.save()
    c.globalAlpha *= alpha
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, '#fff68e')
    g.addColorStop(0.29, '#ffb128ac')
    g.addColorStop(0.65, '#ff620535')
    g.addColorStop(1, '#ff240000')
    oval(x, y, r, r, g)
    c.restore()
  }

  // Keep the expensive clipping mask local to each piece of the bell.
  // Only static metal is stamped. The joints, chains and light are live.
  function plate(id: string, x: number, y: number, w: number, h: number, draw: () => void) {
    const key = id + (torn ? '-split' : '') + (detail ? '-large' : '')
    let panel = plates.get(key)
    if (!panel && typeof document !== 'undefined') {
      const density = detail ? 6 : 4
      const canvas = document.createElement('canvas')
      canvas.width = w * density
      canvas.height = h * density
      const layer = canvas.getContext('2d')
      if (layer) {
        layer.scale(density, density)
        layer.translate(-x, -y)
        layer.lineCap = layer.lineJoin = 'round'
        c = layer
        draw()
        c = target
        panel = canvas
        plates.set(key, panel)
      }
    }
    if (panel) c.drawImage(panel, x, y, w, h)
    else draw()
  }

  // Each chain has alternating face-on and edge-on iron links. The sag of
  // the suspension chains reacts independently of the tongue of the bell.
  function chain(ax: number, ay: number, bx: number, by: number, sag: number, n: number, gilt = false) {
    c.beginPath()
    c.moveTo(ax, ay)
    c.quadraticCurveTo((bx + ax) / 2, (by + ay) / 2 + sag * 2, bx, by)
    c.lineWidth = 2
    c.strokeStyle = iron
    c.stroke()
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n
      const dx = (bx - ax) / n
      const dy = (by - ay + sag * 4 * (1 - 2 * u)) / n
      const span = Math.hypot(dx, dy) * 0.5
      enter(ax + (bx - ax) * u, ay + (by - ay) * u + 4 * u * (1 - u) * sag, Math.atan2(dy, dx))
      if (i % 2 === 0) {
        oval(0, 0, span + 0.52, 1.13, iron, gilt ? '#c08b43' : '#848181', 0.67)
        if (detail) oval(-0.34 * span, -0.86, 0.65 * span, 0.26, gilt ? light : '#e8e4cf')
      } else {
        oval(0, 0, span + 1, 0.53, gilt ? '#85643d' : '#615e5d')
        if (detail) oval(0, -0.26, span, 0.14, '#f1daa2')
      }
      c.restore()
    }
  }

  // Foot travel is flat on the planting stroke. The knee leads the toe
  // during recovery while the sabaton hinges at the ankle.
  function leg(side: number) {
    const lift = max(0, side * step)
    const stride = -side * swing
    const ankle = -side * (10 - 5 * walk) + stride * 13.4
    const floor = (side === 1 ? -0.3 : -2.35) - lift * 6
    const knee = 5.4 + (ankle - side * 8) * 0.5 + lift * 4
    const joint = -19 - lift * 4 + y * 0.52
    enter(knee, joint)
    c.rotate(Math.atan2(ankle - knee, 10 - joint) * 0.64)
    paint('M-7 0L-10 -16L5 -19L8 0L2 6Z', iron)
    line('M-7 -4L4 -9M-7 -8L4 -13', '#76523c', 1.36)
    c.restore()

    enter(ankle, floor, -lift * 0.26)
    paint('M-7 -8L3 -11L6 -7Q9 -5 16 -4L17 -2L15 .3L-8 .3L-8 -3Z', iron, iron, 1.5)
    paint('M-7 -8L2 -10L6 -6L15 -4L16 -2L5 -1L-7 -2Z', gradient(0, -9, 0, -1, '#a09581', '#434049', '#201b21'))
    line('M-7 -2Q0 -.8 15 -1.6M-1 -8L1 -3M3 -7L6 -3M7 -5L10 -3', '#0e0e16', 1.35)
    line('M14 -4L8 -5.3L6 -5.2M3 -6L.5 -7.8M-5 -2L13 -1.8', '#b68845', 0.62)
    c.restore()

    enter(knee, joint, Math.atan2(knee - ankle, floor - joint - 6))
    c.scale(1, Math.hypot(ankle - knee, floor - joint - 6) / 13)
    paint('M-6 -3Q0 -8 6 -2L5 5L7 12L1 15L-7 13L-6 7L-8 1Z', steel(-7, 14), iron, 1.5)
    line('M-6 12L1 14L6 12M-6 9L1 11L5 10', '#ae793a', 0.82)
    paint('M1 1L4 2L1 13L0 7Z', '#a59272')
    line('M-6 5L-6 9', '#98adb2', 0.67)
    c.restore()

    enter(knee, joint)
    paint('M-9 -4L-4 -9L4 -8L9 -4L7 1L2 7L-5 5L-9 0Z', steel(-8, 17), iron, 1.3)
    paint('M-8 -4L0 -8L6 -6L3 -5L1 4L-1 -4Z', gold(-7, 11))
    line('M-8 0L-4 4L2 6L7 0', '#be894f', 0.78)
    oval(1, -3, 1.2, 1.2, iron, light, 0.5)
    c.restore()
  }

  // Heavy velvet train, torn at the edges. Blackened brocade lies over
  // the greaves, so the feet remain legible against the red.
  function mantle() {
    enter(-12 + x, -60 + y, 0.055 * swing + 0.037 * sin(2 * t) + 0.11 * cast)
    paint(
      'M5 -7Q-12 -6 -16 5Q-24 28 -34 26L-30 30Q-34 40 -46 41Q-32 48 -22 40L-27 47L-17 43L-22 52L-11 45L-10 48Q-9 43 -2 41L9 44L17 26Z',
      gradient(-27, 21, 2, 35, '#321220', '#701627', '#451323', '#1d111a'),
      iron,
      1.4,
    )
    paint(
      'M-11 1Q-20 32 -40 42Q-20 41 -14 24L-21 41Q-13 36 -8 25L-9 34L-4 8Z',
      gradient(-28, 8, -14, 43, '#d35542', '#842132', '#561123'),
    )
    paint('M-10 11Q-16 42 -27 46Q-18 46 -11 34L-20 49Q-10 42 -6 22L2 7Z', '#210f19')
    line('M-11 -1Q-24 39 -44 41M-15 19Q-20 34 -30 39M-22 39L-26 45M-18 45L-14 40', '#bf683a', 0.74)
    line('M-22 30Q-25 35 -35 40M-8 15Q-13 36 -21 41', '#cc3d35', 1.14)
    if (detail) {
      line('M-30 39L-28 40L-25 37L-21 36L-22 33L-20 32L-17 29M-37 41L-35 42L-31 40', '#ffbb53', 0.36)
      oval(-23, 38, 0.64, 0.62, iron)
      oval(-16, 36, 0.86, 1.3, iron)
    }
    c.restore()
  }
  function trunk() {
    enter(0, -32, 0.06 * step)
    paint(
      'M-21 -10L16 -8L18 1L26 11L17 10L8 16L-2 12L-11 15L-22 14L-20 8L-26 11Z',
      gradient(-16, -3, 5, 13, '#491829', '#a0282d', '#56121c', '#190f18'),
      iron,
      1.5,
    )
    paint('M-16 -7Q-21 4 -24 9L-19 6L-19 12L-7 12L1 0L-9 -6Z', steel(-22, 16), iron)
    line('M-17 -4L-10 -1L-1 -3M-21 3L-13 6L-4 4M-20 8L-12 11L-6 8', '#16151d', 1.5)
    line('M-18 -3L-9 0L-2 -2M-21 4L-13 7L-4 5M-19 9L-12 12L-6 9', '#bc8549', 0.66)
    paint(
      'M-4 -2Q0 6 -4 17L0 15L1 22L4 18L6 22Q14 15 13 7L15 10L12 -3Z',
      gradient(-3, 2, 12, 4, '#a33631', '#641624', '#2d1120'),
      iron,
    )
    line('M-3 1Q0 9 -3 15L1 13L2 19L4 16L6 19L10 13L11 7', '#c58447', 0.76)
    paint('M2 4L5 1L8 5L6 6L5 13L4 6Z', '#ce964c')
    c.restore()

    paint('M-8 -77L21 -69L23 -58L19 -46L16 -32L3 -29L-16 -33L-26 -51L-28 -65Z', steel(-21, 41), iron, 2)
    paint(
      'M-23 -60L-7 -51L4 -56L21 -51L14 -38L4 -33L-17 -37Z',
      gradient(0, -56, 0, -34, '#601426', '#a2342d', '#390f1e'),
    )
    paint('M-17 -53L-10 -58L-3 -51L0 -47L7 -54L9 -50L19 -52L16 -47L4 -41Z', '#3b1121')
    paint(
      'M-22 -63L19 -61L18 -48L4 -42L-16 -48Z',
      gradient(0, -61, -2, -45, '#110c15', '#361216d1', '#37142412'),
    )
    paint('M-19 -58L-8 -52L5 -42L17 -49L16 -43L4 -36L-16 -44Z', steel(-12, 33), iron)
    line('M-15 -46L5 -38L16 -45M-16 -52L5 -43L18 -52', '#b47c3e', 1.36)
    line('M-15 -51L-10 -49L-12 -47L-9 -46L-8 -47L-4 -46L-5 -43M13 -45L16 -47', '#1d1822', 0.71)
    line('M-16 -49L-11 -46L-9 -45L-9 -47L-6 -45M-15 -52L-10 -50M-5 -42L1 -40', '#e3b976', 0.59)
    line('M-15 -36L5 -32L17 -36', iron, 6)
    line('M-15 -36L5 -32L17 -36', '#744633', 3.1)
    line('M-15 -37L5 -33L16 -37', '#e9b65c', 0.66)
    oval(5, -33, 4.1, 3.8, iron, '#b88440', 1.28)
    oval(5, -33, 2.4, 2, '#4d2530', light, 0.6)
    chain(-16, -37, 3, -32, 4, 8, true)
    if (detail) chain(8, -32, 18, -38, 4, 6)
  }

  function reliquary() {
    // Suspended from the near fist, staying almost vertical during a toll.
    chain(-2, 1, -3, 10, 0.45, 4)
    chain(1, 2, 3, 10, 0.35, 3)
    paint('M0 6L5 10L4 15L1 17L0 20L-1 17L-4 15L-5 10Z', gold(-5, 10), iron, 1)
    paint('M0 8L2 10L2 14L0 16L-2 14L-2 10Z', '#ffb52e', '#572918', 0.7)
    line('M-4 10L-3 15M4 10L3 15M-3 16L3 16', '#65271d', 0.7)
    line('M0 10L0 14', '#fffaca', 1.1)
    glow(0, 12, 10, 0.48 + flash * 0.5)
  }
  function arm(far: boolean) {
    const wind = (-0.29 * swing + 0.05 * step + 0.077 * breath) * (far ? 1 : 0.87)
    const lean = (far ? 0.32 : -0.05) + wind + cast * (far ? 0.79 : 0.56)
    const bend = 0.1 * step + cast * (far ? 0.57 : 0.48)
    enter(far ? 17 : -19, far ? -62 : -60, 0, far ? 0.96 : 1)
    if (far) c.scale(-1, 1)
    enter(0, 0, lean)
    paint('M5 -4L3 10L-5 22L-13 22L-17 13L-12 0Z', steel(-13, 16), iron, 1.6)
    paint('M-12 6L3 6L-1 18L-12 16Z', '#481521', iron)
    line('M-10 11L-2 15M-13 14L-5 17', '#ae3835', 1.64)
    enter(-12, 17, bend)
    paint('M-8 -4L-1 -8L6 -3L8 4L5 9L-6 7L-10 2L-15 -4L-9 -2Z', steel(-11, 14), iron, 1.55)
    line('M-13 -2L-7 0L-2 -5L3 -4', '#b0b3ac', 0.84)
    oval(-3, 0, 3.7, 3.6, '#2b2023', '#b57c40', 0.8)
    oval(-3, -1, 1.7, 1.7, '#c4853a')
    paint('M-7 2L-2 5L6 2L9 13L8 18L-3 18L-5 11Z', steel(-7, 16), iron, 1.26)
    line('M-6 3L-2 6L6 3M-4 12L4 14L8 11M-4 15L3 17L9 14', gold(-6, 14), 1.55)
    line('M-3 7L1 12M0 7L4 12M2 6L6 11', '#15141c', 1.13)
    enter(2, 17, -0.22)
    paint('M-5 -3L3 -4L7 -1L8 2L6 4L5 7L-2 8L-6 5L-7 0Z', steel(-6, 14), iron, 1.16)
    if (!far) {
      enter(-3, 1, -lean - bend + 0.22 + 0.24 * step + 0.18 * sin(2 * t))
      reliquary()
      c.restore()
    }
    for (let i = 0; i < 4; i++) {
      enter(-4.5 + i * 2.45, 1 + 0.6 * sin(i), 0.02 * i - 0.23, 0.95 - i * 0.05)
      paint(
        far ? 'M-1 -1L1 -1L2 3L1 7L-2 9L-1 5L-2 2Z' : 'M-1 -1L1 -1L2 4L0 6L-2 5L-2 2Z',
        '#494449',
        iron,
        0.79,
      )
      line('M-1 .5L1 .5M-1 3L1 3', '#c5ab79', 0.74)
      c.restore()
    }
    paint('M3 -3L7 -2L9 3L7 6L5 3L2 2Z', '#4b4141', iron)
    line('M4 -2L6 -1L7 2', '#b3a78a', 0.64)
    c.restore()
    c.restore()
    c.restore()

    // A gatehouse worn as armour, with bent finials above a rose window.
    enter(0, 0, lean * 0.36)
    plate('pauldron', -25, -31, 37, 47, pauldron)
    glow(-4, 1, 8, flash * 0.8)
    c.restore()
    c.restore()
  }

  function pauldron() {
    paint(
      'M-14 -4L-22 -15L-14 -12L-16 -23L-12 -20L-11 -29L-5 -17L-3 -21L-4 -28L2 -24L3 -11L9 -6Z',
      steel(-19, 20),
      iron,
      1.25,
    )
    paint('M-16 -21L-11 -15L-11 -26L-8 -13L-9 -8Z', '#837567')
    line('M-20 -14L-13 -10M-16 -21L-12 -18L-11 -26M-4 -27L0 -22L0 -18', '#e4bb6f', 0.78)
    paint(
      'M9 -1Q10 -15 -3 -17Q-14 -17 -19 -4L-23 4L-19 4Q-16 13 -7 14L2 10Z',
      gradient(-13, -12, -6, 14, '#928f86', '#2f3943', '#151a21', '#43252b'),
      iron,
      1.83,
    )
    paint('M-21 1Q-13 5 -9 1Q-5 -8 3 -8L9 -3L5 7L-2 13Q-14 12 -21 1Z', steel(-20, 29), iron, 1.3)
    line('M-18 -5Q-11 -18 -3 -16Q4 -15 5 -10M-20 1Q-13 4 -9 1Q-4 -8 3 -7', '#cf9853', 1.25)
    line('M-18 -5Q-13 -14 -5 -15M-18 2Q-13 4 -10 2', '#f7d99c', 0.58)
    line('M-17 4Q-11 13 -2 12M-15 3Q-12 8 -7 9M-14 -2L-10 -10L-9 -5', '#15131b', 1.7)
    line('M-17 5Q-13 12 -3 13M-10 6L-6 9', '#b47c38', 0.83)
    paint('M-16 -6Q-8 -15 -2 -13L2 -10L-7 -10L-8 -6L-9 -10L-12 -6L-14 -4Z', '#a8bbbf65')
    paint('M-18 0L-15 -4L-13 0ZM-7 -12Q-2 -15 3 -11L4 -9L1 -11L-3 -8L-5 -9L-6 -4L-8 -3Z', '#1925338e')
    line('M-14 -7L-10 -11L-8 -9L-3 -12L2 -10M-19 1L-14 -4L-13 -2L-10 -7', '#b08b61', 0.55)
    if (detail) {
      line('M-9 -10L-10 -4M-5 -15L-3 -12L1 -13M-7 -9L-5 -6M-5 -9L-4 -9M-14 -7L-13 -8', '#21212a', 0.64)
      line('M-15 -6L-12 -10M-9 -9L-10 -5M-6 -12L-4 -13M-4 -9L-3 -8M-16 -3L-16 -1', '#fff1c8', 0.43)
      oval(-14, -1, 1, 0.9, iron, '#956c44')
      oval(-14.2, -1.2, 0.5, 0.5, '#d6d3bc')
    }
    enter(-4, 1, -0.14)
    oval(0, 0, 5.9, 7.4, gold(-6, 12), iron, 1.1)
    oval(0, 0, 4.6, 5.9, '#211c24', '#8b552f', 0.69)
    for (let i = 0; i < 6; i++) {
      enter(0, 0, (PI / 3) * i)
      paint('M0 -1L-1.3 -3L0 -5L1.3 -3Z', torn ? fire : '#9d6d3e')
      c.restore()
    }
    oval(0, 0, 1.85, 2, fire, '#632d20')
    oval(-0.34, -0.4, 0.78, 1, '#fff0b0')
    c.restore()
  }

  function tongue() {
    // The tongue acts like a pendulum; inertia counteracts the swinging bell.
    const toll = 0.245 * step + 0.185 * sin(2.5 * t) + cast * 0.7 * sin(t * 9)
    enter(0, 14, toll)
    paint('M-3 1L3 1Q1 9 2 15L5 19L-5 19L-2 15Q-1 9 -3 1Z', gold(-3, 6), iron, 1.24)
    line('M-3 10L3 10M-3 13L3 13', '#542b27', 2.11)
    line('M-3 9L3 9M-3 12L3 12', '#eaa344', 0.83)
    enter(0, 4, 0.012 * step, 0.85)
    paint('M-2 13L4 14Q10 19 7 24L3 28L0 31L-3 28L-7 24Q-10 19 -2 13Z', steel(-8, 16), iron, 1.35)
    paint('M-7 17Q0 22 7 17L8 22Q1 26 -8 22Z', gold(-8, 16), iron, 0.85)
    line('M-6 17L-3 15L2 15M-6 23L-3 26M-5 20L-1 21', light, 0.79)
    paint('M0 16L4 21L0 27L-3 22Z', iron, '#eab467', 0.71)
    paint('M0 18L2 21L0 24L-1.5 21Z', '#ffd754')
    glow(0, 21, 10, flash)
    c.restore()
    c.restore()
  }

  function bronze() {
    // Verdigris pools on the unlit side. The two bands roll up at the
    // corners, following the curvature of the flared casting.
    const alloy = gradient(
      -19,
      -6,
      19,
      -8,
      '#251e22',
      '#96603a',
      '#f4cd7b',
      '#a76531',
      '#624231',
      '#34393a',
      '#14252a',
      '#594139',
      '#f59a43',
    )
    const trim = gold(-22, 46)
    oval(0, -19, 5.3, 5.3, gold(-5, 10), iron, 1.53)
    oval(0, -19, 2.45, 2.45, iron, '#825736', 0.88)
    line('M-3 -22Q0 -24 3 -22', '#ffe196', 0.74)
    paint('M-9 -14L-7 -17L-3 -18L5 -18L8 -17L10 -13Z', trim, iron, 1.25)
    paint(mouth, alloy, iron, 1.65)
    paint('M-17 1Q-16 -9 -11 -13Q-7 -15 3 -15Q-7 -13 -8 -9L-13 3L-18 7Z', '#fff4bd38')
    paint('M1 -10L6 -10L8 4L12 12L4 10L0 6Z', '#19171f40')
    paint('M10 -12L14 -9L15 2L19 9L14 10L12 3L11 7L10 0L8 -5Z', '#33676566')
    line('M-15 -7Q-12 -17 -3 -15M12 -12L14 -8L16 2L19 7', '#ffe195', 0.84)
    line('M-14 -10Q-4 -5 14 -9', iron, 2.5)
    line('M-14 -10Q-4 -5 14 -9', trim, 1.53)
    line('M-11 -10Q-6 -8 2 -8.2', '#ffe79b', 0.61)
    line('M-16 -5Q-4 -1 15 -4', '#452521', 0.68)
    line('M-16 -6Q-4 -2 15 -5', trim, 0.82)

    // Small recessed Gothic lancets in the waist of the bell.
    for (let i = -2; i < 3; i++) {
      enter(i * 6.85, 2.6 - i * i * 0.38, -i * 0.13)
      c.scale(1 - abs(i) * 0.155, 1)
      paint('M-2.7 5L-2.4 0Q-2.5 -3 0 -5.2Q2.7 -3 2.5 0L2.7 5Z', '#291e20', '#db9a4f', 0.78)
      paint('M-1.6 4Q-2 -2 0 -3.1Q2 -2 1.6 4Z', gradient(0, -3, 0, 4, '#321318', fire, '#ffe581'))
      line('M0 .2L0 4', '#472822', 0.84)
      if (detail) {
        line('M-1.7 -3.1L0 -5.1L2.1 -3.2M-2 4.9L2.3 4.9M-2.9 1.9L-2.9 4.2', '#f8d57d', 0.49)
        oval(0, -1.05, 0.69, 0.74, '#ffe587')
      }
      c.restore()
    }
    paint('M-18 5Q-4 9 18 5L21 10Q-4 15 -21 10Z', trim, iron, 0.9)
    line('M-17 7Q-4 10 18 7M-19 9Q-3 13 19 9', '#67341e', 0.79)
    line('M-14 6.8Q-4 9 4 8.3M-16 9Q-10 10 -2 10.2', '#ffed9f', 0.58)
    if (detail) {
      // Tiny chisel notches along the sound bow and pitted casting.
      for (let i = -8; i <= 8; i++) {
        const h = 9.35 - 0.028 * i * i
        oval(i * 2.19, h, 0.55, 0.66, i % 2 ? '#f0b354' : '#503223')
      }
      line(
        'M-11 -6L-7 -6.1M-9 -12L-7 -13M-7 -12L-5 -13M-3 -12L1 -14M1 -11L3 -12M-15 2L-15 3M-9 4L-9 5M-4 3L-4.1 .5M11 4L11 2',
        '#31191d66',
        0.62,
      )
      line(
        'M-14 -4L-12 -4M-7 -13L-5 -14M-11 -7L-10 -7M-10 -.5L-10 2M4 -13L6 -12M10 -12L11 -11M13 -7L14 -7',
        '#fffbd377',
        0.5,
      )
    }
    paint('M-27 13Q-7 18 27 13L27 16C17 23 -19 22 -27 16Z', trim, iron, 1.1)
    line('M-26 13Q-8 18 26 13', '#ffe290', 1.23)
    line('M-25 16Q-7 21 25 16', '#422220', 0.98)
    line('M-25 17Q-6 23 25 17', '#ffb72f', 1.67)
    line('M-16 19Q-7 21 13 20', '#fffcc3', 0.78)
    // The full-depth fissure starts just below the crown.
    line(fissure, '#210f17', torn ? 2.65 : 1.9)
    line(fissure, '#ff9e22', torn ? 1.9 : 1)
    line('M5 9L10 12L9 16L11 20M3 -5L8 -2L5 2', '#fffad3', torn ? 1.18 : 0.5)
  }

  function prisoner() {
    // A hollow face calls out from the incandescent gas.
    enter(5.4, -0.4 - pulse * 1.3, -0.073 * sin(1.7 * t))
    glow(0, 2, 34, 1)
    enter(0, 0, 0.08 * sin(t * 4))
    paint(
      'M-12 15Q-4 13 -10 1Q-13 -6 -5 -14Q-9 -10 -4 -21Q-4 -16 1 -16Q5 -19 5 -24Q11 -20 7 -14Q18 -8 9 4Q13 13 9 17Z',
      gradient(0, -24, 2, 19, '#ffb028', '#fff286', '#ff861e', '#e64207'),
    )
    paint('M-7 -10Q-1 -15 -1 -22Q3 -18 2 -13Q7 -16 8 -18Q8 -10 1 -7Z', '#ffffbd')
    c.restore()
    paint(
      'M-8 -3Q-8 -11 0 -11Q9 -12 8 -4L7 -1L8 1L6 4L5 4L4 10L0 12L-4 10L-5 4L-7 3L-8 1L-7 -1Z',
      gradient(-7, 0, 6, 3, '#ffdf54', '#fffce1', '#ffc73a'),
    )
    paint('M-7 -4L-.5 -1L-2 2L-5 2L-6 0ZM7 -4L2 -1L2 2L5 1ZM-3 10Q-3 3 0 4Q4 3 3 10Z', '#40141b')
    paint('M-5 4L-3 3L-3 8ZM4 5L6 3L3 8ZM1 1L2 3L0 2L-1 3Z', '#ce5915')
    line(
      'M-6 -7Q0 -12 5 -8M-5 3L-4 7M2 -1L5 -3M-6 -4L-2 -2M-2 4L-2 6M0 4L0 5M1.5 4L1.5 6M1 9L1 11M-1 9L-1 10',
      '#fffeeb',
      0.81,
    )
    line('M0 -10L2 -8L0 -6L2 -5M3 -8L5 -7M-2 -5L-4 -6', '#eab32d', 0.56)
    oval(-3.3, 0, 1.1, 0.55, '#ff920e')
    oval(4.5, -0.8, 0.8, 0.55, '#ff920e')
    c.restore()
  }

  function head() {
    const tilt = 0.125 + 0.115 * swing + 0.037 * sin(2 * t) + cast * (0.27 * cos(t * 7) - 0.11)
    const gap = torn ? 8.1 + 1.55 * pulse + cast * 1.9 : 0
    enter(6.7 + 0.91 * breath, torn ? -76.7 : -78, tilt)
    glow(1, 16, 31, flash * 0.74)
    oval(0, 17.3, 25 + gap, 5.7, '#40171b', iron, 1.3)
    oval(
      0,
      18.7,
      23 + gap,
      4.1,
      gradient(-22, 18, 19, 18, '#b8350d', '#ffad1b', '#ffef83', '#fe7c11', '#973417'),
    )
    tongue()
    if (!torn) {
      plate('bell', -29, -27, 58, 51, bronze)
      glow(8, 11, 14, flash)
    } else {
      prisoner()
      for (const dir of [-1, 1]) {
        enter(dir * gap, 0.3, -dir * (0.15 + cast * 0.095))
        plate(dir < 0 ? 'left' : 'right', dir < 0 ? -29 : 2, -27, dir < 0 ? 44 : 27, 51, () => {
          c.clip(shape(seam + (dir < 0 ? 'L-32 31L-32 -30L5 -30Z' : 'L32 31L32 -30L5 -30Z')))
          bronze()
        })
        c.restore()
      }
      glow(6, 14, 14, 0.74)
    }
    chain(-26 - gap, 11, -2 - gap, -20.6, 10 + 3 * step, 11)
    if (torn) {
      chain(11 + gap, -15.5, 25 + gap, 11, 4 + 3 * swing, 9, true)
      chain(-4 - gap, -18.5, 2 - gap, -11 + 2 * swing, 2, 4, true)
    } else {
      chain(-5, -19, 20, 8, 2 + 5 * swing, 11, true)
    }
    c.restore()
  }

  function resonances(front: boolean) {
    if (!cast) return
    const a = cast * (torn ? 1 : 0.86)
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.91 + i / 3) % 1
      const rx = 22 + k * 48
      const ry = 5 + k * 11
      enter(x + 3, -62 + y + k * 19, 0.035 + 0.08 * sin(t * 3.2))
      c.globalAlpha *= a * sin(k * PI)
      for (let j = 0; j < 3; j++) {
        const d = j === 0 ? 0 : j === 1 ? 0.2 : 0.59
        c.beginPath()
        c.ellipse(0, d, rx - j, ry, 0, (front ? 0 : PI) + d, (front ? PI : 2 * PI) - d)
        c.strokeStyle = j === 0 ? '#ff890637' : j === 1 ? '#ffa10d' : '#fff3ae'
        c.lineWidth = j === 0 ? 4.7 : j === 1 ? 1.24 : 0.74
        c.stroke()
      }
      c.restore()
    }
  }

  resonances(false)
  mantle()
  leg(-1)
  enter(x, y)
  arm(true)
  c.restore()
  leg(1)
  enter(x, y)
  trunk()
  head()
  arm(false)
  if (torn || cast > 0) {
    const n = detail ? 33 : 16
    for (let i = 0; i < n; i++) {
      const age = (t * (0.36 + 0.05 * (i % 5)) + i * 0.618) % 1
      const sign = i % 2 ? 1 : -1
      const w = 17 + (20 * (i % 7)) / 7
      const u = 5 + sign * (w + 7 * sin(i + t) + age * age * 10)
      const v = -31 - 72 * age + 5 * sin(i * 1.54)
      const r = sin(age * PI) * (torn ? 0.81 : cast * 0.79)
      oval(u, v, r * 0.8, r * (i % 4 === 0 ? 2 : 1), i % 3 === 0 ? fire : '#fff4af')
    }
  }
  if (p.hurt > 0) glow(5, -63, 47, p.hurt * 0.75)
  c.restore()
  resonances(true)
  c.restore()
}
