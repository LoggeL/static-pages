/**
 * Short-lived battle art, in world coordinates. No timers, RAF, audio or
 * gameplay dependencies. A frozen simulation produces a frozen frame.
 */
type Pen = CanvasRenderingContext2D
type Tint = { light: string; mid: string; dark: string }

const TAU = Math.PI * 2
const { sin, cos, min, max, sqrt, abs } = Math
const sat = (v: number) => max(0, min(1, v))
const out = (t: number) => 1 - (1 - t) * (1 - t)
const paint = (light: string, mid: string, dark: string): Tint => ({ light, mid, dark })
const gold = paint('#fff5c7', '#ffbc49', '#954d15')
const flame = paint('#ffed96', '#ff6618', '#bd230b')
const ice = paint('#eaffff', '#59dfff', '#1866b1')
const bolt = paint('#ffffff', '#aba0ff', '#6437da')
const sun = paint('#ffffed', '#ffde70', '#e58828')
const acid = paint('#e9ffad', '#a8ef43', '#486c13')
const amethyst = paint('#fff0ff', '#ee8aff', '#7931bd')
const cinder = paint('#ffdca0', '#f5934c', '#703516')
const life = paint('#e7ffdb', '#5bf3ae', '#118770')
const blood = paint('#ffe3bb', '#ff4a49', '#9c112e')
const ash = paint('#ffe39e', '#e2914e', '#352c2e')
const monarch = paint('#ffe2bb', '#ff734d', '#a01534')
const rime = paint('#e8f9ff', '#7ecdf9', '#1d4686')
const lunar = paint('#f4ecff', '#ba99ff', '#493483')
const pigments: Record<string, Tint> = {
  bow: gold,
  fire: flame,
  frost: ice,
  storm: bolt,
  sun,
  plague: acid,
  bell: amethyst,
  mortar: cinder,
  meteor: flame,
  freeze: ice,
  heal: life,
  curse: blood,
  haste: sun,
  void: amethyst,
  chain: bolt,
  ward: sun,
  'boss-bell': cinder,
  'boss-widow': blood,
  'boss-stag': rime,
  'boss-furnace': flame,
  'boss-serpent': lunar,
  'boss-saint': monarch,
  build: gold,
  upgrade: sun,
  sell: gold,
  parry: sun,
  boss: blood,
  leak: blood,
  death: ash,
  elite: gold,
  reaction: ice,
}
const duration: Record<string, number> = {
  meteor: 1.13,
  freeze: 1.03,
  heal: 1.18,
  curse: 0.92,
  haste: 0.86,
  void: 1.22,
  chain: 0.63,
  ward: 1.14,
  'boss-bell': 0.98,
  'boss-widow': 1.12,
  'boss-stag': 1.41,
  'boss-furnace': 1.08,
  'boss-serpent': 1.24,
  'boss-saint': 1.28,
  build: 0.72,
  upgrade: 0.9,
  sell: 0.63,
  parry: 0.58,
  boss: 0.78,
  leak: 0.57,
  death: 0.69,
  elite: 1.48,
  reaction: 0.45,
}

interface Burst {
  kind: string
  color: Tint
  x: number
  y: number
  radius: number
  age: number
  life: number
  seed: number
}
interface Shot extends Burst {
  dx: number
  dy: number
  arc: number
  flight: number
  size: number
  distance: number
  follow?: { point: Position; ox: number; oy: number }
}
type Position = { readonly x: number; readonly y: number }

// Stable samples, including on paused frames. The game RNG remains untouched.
const samples = new Float32Array(2048)
for (let i = 0, n = 231; i < samples.length; i++) {
  n = (Math.imul(n, 1664525) + 1013904223) >>> 0
  samples[i] = n / 4294967296
}
const rnd = (i: number) => samples[i & 2047]

// Cache the soft edges once. Avoid live canvas filters, shadowBlur and
// recomputing large radial gradients on every sprite in a crowded lane.
type Stamp = HTMLCanvasElement | OffscreenCanvas
const stamps = new Map<string, Stamp>()
function makeStamp(color: string): Stamp {
  const tile =
    typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(128, 128) : document.createElement('canvas')
  tile.width = tile.height = 128
  const p = tile.getContext('2d') as Pen | OffscreenCanvasRenderingContext2D
  if (color === 'smoke') {
    for (let i = 0; i < 21; i++) {
      const d = 35 * rnd(i * 19),
        a = i * 2.4
      const x = 64 + cos(a) * d,
        y = 64 + sin(a) * d
      const r = 62 - d * 1.1
      const g = p.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, i < 11 ? '#20191a85' : '#75645666')
      g.addColorStop(0.67, i < 11 ? '#291e202f' : '#5c504925')
      g.addColorStop(1, '#352f2d00')
      p.fillStyle = g
      p.fillRect(0, 0, 128, 128)
    }
  } else {
    const g = p.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, color)
    g.addColorStop(0.18, color + 'b0')
    g.addColorStop(0.45, color + '48')
    g.addColorStop(0.75, color + '0f')
    g.addColorStop(1, color + '00')
    p.fillStyle = g
    p.fillRect(0, 0, 128, 128)
  }
  stamps.set(color, tile)
  return tile
}

function glow(c: Pen, x: number, y: number, r: number, color: string, alpha: number, ry = r) {
  if (alpha < 0.008 || r <= 0 || ry <= 0) return
  c.globalAlpha = min(1, alpha)
  c.drawImage(stamps.get(color) ?? makeStamp(color), x - r, y - ry, r * 2, ry * 2)
}
// Uneven, cloudy caustic along a wavefront. Bake its 112 individual embers
// only on the first spell of that hue; subsequent frames cost one stamp.
function corona(c: Pen, r: number, q: Tint, alpha: number, sy = 1) {
  if (alpha < 0.01 || r < 8) return
  const key = 'ring' + q.mid
  let tile = stamps.get(key)
  if (!tile) {
    tile =
      typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(256, 256) : document.createElement('canvas')
    tile.width = tile.height = 256
    const p = tile.getContext('2d') as Pen | OffscreenCanvasRenderingContext2D
    const haze = stamps.get(q.mid) ?? makeStamp(q.mid)
    const fire = stamps.get(q.light) ?? makeStamp(q.light)
    p.translate(128, 128)
    for (let i = 0; i < 112; i++) {
      p.rotate(TAU / 112)
      const k = i * 7
      const a = 98 + (rnd(k + 2) - 0.5) * 7,
        w = rnd(k + 6) * 19 + 9,
        h = 5 + 9 * rnd(k + 4)
      p.globalAlpha = 0.27 + 0.44 * rnd(k)
      p.drawImage(haze, -w, -a - h, w * 2, h * 2)
      if (i % 4 === 0) {
        p.globalAlpha = 0.39 + 0.46 * rnd(k + 1)
        p.drawImage(fire, -7, -a - 5, 14, 10)
      }
    }
    stamps.set(key, tile)
  }
  const s = (r * 128) / 99
  c.globalAlpha = sat(alpha)
  c.drawImage(tile, -s, -s * sy, 2 * s, 2 * s * sy)
}
function fill(c: Pen, color: string, alpha: number) {
  c.fillStyle = color
  c.globalAlpha = sat(alpha)
  c.fill()
}
function stroke(c: Pen, color: string, alpha: number, width: number) {
  c.strokeStyle = color
  c.globalAlpha = sat(alpha)
  c.lineWidth = max(0.001, width)
  c.stroke()
}
function line(
  c: Pen,
  x: number,
  y: number,
  x2: number,
  y2: number,
  color: string,
  alpha: number,
  width: number,
) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x2, y2)
  stroke(c, color, alpha, width)
}
function orb(c: Pen, x: number, y: number, r: number, color: string, alpha: number) {
  if (r <= 0) return
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  fill(c, color, alpha)
}
function ring(c: Pen, r: number, color: string, alpha: number, width: number, sy = 1, start = 0, end = TAU) {
  if (r <= 0 || alpha < 0.008) return
  c.beginPath()
  c.ellipse(0, 0, r, r * sy, 0, start, end)
  stroke(c, color, alpha, width)
}
function star(c: Pen, x: number, y: number, w: number, h: number, color: string, alpha: number) {
  c.beginPath()
  c.moveTo(x - w, y)
  c.quadraticCurveTo(x, y, x, y - h)
  c.quadraticCurveTo(x, y, x + w, y)
  c.quadraticCurveTo(x, y, x, y + h)
  c.quadraticCurveTo(x, y, x - w, y)
  fill(c, color, alpha)
}

// Tapered and forked lightning. A new pattern every few ticks rather than
// every draw, so high refresh rates don't cause additional flicker.
function lightning(
  c: Pen,
  x: number,
  y: number,
  tx: number,
  ty: number,
  k: number,
  alpha: number,
  size: number,
) {
  const dx = tx - x,
    dy = ty - y,
    length = Math.hypot(dx, dy)
  if (length < 1 || alpha < 0.02) return
  const n = max(4, min(32, Math.ceil(length / 9)))
  const scale = min(1, 140 / length)
  c.beginPath()
  c.moveTo(x, y)
  for (let i = 1; i < n; i++) {
    const t = (i + rnd(k + i) - 0.5) / n
    const offset = (rnd(k + 37 + i) - 0.5 + sin(t * TAU + 0.16 * k) * 0.53) * 0.108 * scale
    const a = x + dx * t - dy * offset,
      b = y + dy * t + dx * offset
    c.lineTo(a, b)
    if (i % 6 !== 2 || i >= n - 1) continue
    const s = 0.13 * scale * (rnd(k + i + 12) > 0.5 ? 1 : -1)
    const f = rnd(k + i + 76)
    c.lineTo(a + dx * 0.022 - dy * s * 0.38, b + dy * 0.022 + dx * s * 0.38)
    c.lineTo(a + dx * 0.069 - dy * s * 0.32, b + dy * 0.069 + dx * s * 0.32)
    c.lineTo(a + dx * 0.106 - dy * s * 0.72, b + dy * 0.106 + dx * s * 0.72)
    c.lineTo(a + dx * 0.136 - dy * s * 0.8, b + dy * 0.136 + dx * s * 0.8)
    c.lineTo(a + dx * 0.17 - dy * s * (0.9 + f), b + dy * 0.17 + dx * s * (0.9 + f))
    c.moveTo(a, b)
  }
  c.lineTo(tx, ty)
  stroke(c, bolt.dark, alpha * 0.2, size * 14)
  stroke(c, bolt.mid, alpha * 0.32, size * 6.5)
  stroke(c, bolt.mid, alpha * 0.85, size * 2.7)
  stroke(c, bolt.light, alpha, size * 1.12)
  for (let i = 1; i <= 3; i++) {
    const t = i * 0.25
    glow(c, x + t * dx, y + t * dy, min(39, length * 0.38) * size, bolt.mid, alpha * 0.48)
  }
}

// A tapered ribbon sampled on the same parabolic trajectory as the head.
function trail(c: Pen, s: Shot, u: number, end: number, width: number, color: string, alpha: number, wave = 0) {
  if (end <= u || alpha < 0.01) return
  const { dx, dy, arc } = s
  c.beginPath()
  c.moveTo(dx * u, dy * u - 4 * arc * u * (1 - u))
  for (let j = 0; j < 2; j++) {
    for (let i = 1; i <= 8; i++) {
      const f = j ? 1 - (i - 1) / 8 : i / 8
      const t = u + (end - u) * f
      const vy = dy + 4 * arc * (2 * t - 1)
      const swirl = wave * sin(0.4 * s.seed + f * 10 + s.age * 34) * (1 - f)
      const d = (swirl + (j ? -width : width) * f) / max(1, sqrt(dx * dx + vy * vy))
      c.lineTo(dx * t - vy * d, dy * t - 4 * arc * t * (1 - t) + dx * d)
    }
  }
  fill(c, color, alpha)
}

function comet(c: Pen, scale: number, seed: number, age: number, alpha: number, length: number) {
  // Local coordinates point to the right.
  glow(c, -length * 0.24, 0, length * 0.93, flame.dark, 0.69 * alpha, scale * 26)
  glow(c, 0, 0, 27 * scale, flame.mid, 0.97 * alpha)
  for (let i = 0; i < 18; i++) {
    const f = (age * (3.6 + rnd(seed + i)) + rnd(seed + i * 13)) % 1
    const y = (rnd(i + seed + 27) - 0.5) * (19 + f * 30) * scale
    const x = -length * f
    line(
      c,
      x,
      y,
      x + scale * (2 + rnd(i + seed + 8) * 5),
      y * 0.85,
      i % 3 ? flame.mid : flame.light,
      (1 - f) * alpha,
      scale * (i % 4 === 1 ? 1.4 : 0.77),
    )
  }
  for (let i = 0; i < 7; i++) {
    const v = (i - 3) / 3,
      y = v * scale * 6.8
    const len = length * (0.75 + 0.25 * sin(seed + i * 17 + age * 38)) * (1 - abs(v) * 0.52)
    c.beginPath()
    c.moveTo(scale * 5, 0)
    c.quadraticCurveTo(-len * 0.34, y * 2.7, -len, y * (1.9 + cos(age * 26 + i)))
    c.quadraticCurveTo(-len * 0.32, y * 0.32, 0, -y * 0.5)
    fill(c, abs(v) > 0.4 ? flame.mid : flame.light, alpha * (1 - abs(v) * 0.36))
  }
  for (let i = 0; i < 9; i++) {
    const t = (rnd(seed + i * 11) + age * 3.3) % 1
    const w = scale * (10 - 7 * t)
    const h = (rnd(i * 7 + seed + 31) - 0.5) * scale * (13 + 5 * t)
    glow(c, -length * t * 0.77, h, w * 2.3, i % 2 ? flame.mid : flame.light, (1 - t) * alpha, w)
  }
  if (scale > 2) {
    // Chunks of the falling star split along molten fissures.
    c.save()
    c.rotate(age * 11)
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8,
        r = scale * (6.7 + rnd(i + seed) * 2)
      c.beginPath()
      c.moveTo(r * 0.08 * cos(a + 0.4), r * 0.08 * sin(a + 0.4))
      c.lineTo(r * cos(a + 0.04), r * sin(a + 0.04))
      c.lineTo(r * 0.94 * cos(a + 0.52), r * 0.94 * sin(a + 0.52))
      c.lineTo(r * 0.85 * cos(a + 0.74), r * 0.85 * sin(a + 0.74))
      fill(c, i % 3 ? '#5c2018' : '#321921', alpha)
      stroke(c, flame.mid, 0.85 * alpha, 2.4)
    }
    c.restore()
    glow(c, 2, 0, scale * 12, flame.mid, alpha * 0.75)
    glow(c, scale * 3, 0, scale * 4, flame.light, alpha * 0.8)
  } else {
    glow(c, 1, 0, scale * 14, flame.mid, alpha)
    glow(c, 0, 0, scale * 10, flame.light, alpha)
    glow(c, 0, 0, scale * 7, '#ffffe4', alpha)
    star(c, 0, 0, scale * 6, scale * 4, '#ffffed', alpha)
  }
}

function shard(
  c: Pen,
  x: number,
  y: number,
  dx: number,
  dy: number,
  width: number,
  alpha: number,
  color = ice,
) {
  const d = width / max(1, sqrt(dx * dx + dy * dy))
  const a = x + dx * 0.35,
    b = y + dy * 0.35
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(a - dy * d, b + dx * d)
  c.lineTo(x + dx, y + dy)
  fill(c, color.dark, alpha)
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(a + dy * d, b - dx * d)
  c.lineTo(x + dx, y + dy)
  fill(c, color.mid, alpha)
  c.beginPath()
  c.moveTo(a - dy * d, b + dx * d)
  c.lineTo(a + dy * d * 0.37, b - dx * d * 0.37)
  c.lineTo(x + dx, y + dy)
  fill(c, color.light, alpha * 0.72)
  line(c, a + dy * d, b - dx * d, x + dx, y + dy, color.light, alpha, 1.1)
}

function projectile(c: Pen, s: Shot, reduced: boolean) {
  const { age, flight, dx, dy, arc, color, seed, kind, size } = s
  const t = min(age / flight, 1)
  const x = dx * t,
    y = dy * t - 4 * arc * t * (1 - t)
  const fade = 1 - sat((age - flight) / (s.life - flight))
  const k = seed + Math.floor(age * 25) * 61
  const angle = Math.atan2(dy + 4 * arc * (2 * t - 1), dx)
  const u = max(0, t - min(0.86, 86 / max(1, s.distance)) * fade)
  if (reduced) {
    line(c, 0, 0, x, y, color.mid, fade * 0.56, 1.4 * size)
    orb(c, x, y, 3.8 * size, color.light, fade * 0.9)
    return
  }
  // Muzzle flash.
  glow(c, 0, 0, size * 23, color.mid, sat(1 - age * 12) * 0.76)
  if (kind === 'storm') {
    lightning(c, 0, 0, x, y, k, fade, size)
    glow(c, x, y, 19 * size, bolt.mid, fade * 0.92)
    star(c, x, y, 8 * size, 15 * size, bolt.light, fade)
    return
  }
  if (kind === 'sun') {
    line(c, 0, 0, x, y, sun.dark, 0.23 * fade, 13 * size)
    line(c, 0, 0, x, y, sun.mid, 0.65 * fade, 5 * size)
    line(c, 0, 0, x, y, sun.light, fade, 1.6 * size)
    for (let i = 0; i < 10; i++) {
      const v = (rnd(seed + i) + age * 2) % 1
      glow(c, x * v, y * v, 14 * size, sun.mid, fade * 0.56)
      const d = (rnd(i + seed + 8) - 0.5) * 18 * size
      star(c, x * v - sin(angle) * d, y * v + cos(angle) * d, 2, 4, sun.light, fade)
    }
    glow(c, x, y, 34 * size, sun.mid, fade)
    star(c, x, y, 16 * size, 22 * size, sun.light, fade)
    return
  }
  if (kind === 'bell') {
    c.rotate(angle)
    const head = t * s.distance
    for (let i = 0; i < 4; i++) {
      const hx = head - 18 * i * size
      if (hx <= 0) continue
      const r = size * (6 + t * 11 + i * 2),
        a = fade * (1 - i * 0.22)
      glow(c, hx, 0, r * 0.98, color.mid, a * 0.7, r * 1.35)
      c.beginPath()
      c.ellipse(hx, 0, r * 0.38, r, 0, 0, TAU)
      stroke(c, color.dark, a * 0.48, 5)
      stroke(c, color.mid, a, 2.4)
      stroke(c, color.light, a, 0.93)
    }
    return
  }
  if (kind === 'mortar') {
    for (let i = 0; i < 8; i++) {
      const f = (i + 1) / 8,
        v = t - f * 0.69
      if (v <= 0) break
      const ax = dx * v,
        ay = dy * v - 4 * arc * v * (1 - v)
      glow(
        c,
        ax + f * (rnd(seed + i) * 16 - 8),
        ay - f * 13,
        (12 + f * 21) * size,
        'smoke',
        fade * (1 - f) * 0.94,
      )
      glow(c, ax, ay, 10 * size, cinder.mid, fade * sat(1 - f * 2.4))
    }
    glow(c, x, y, 12 * size, cinder.mid, fade)
    orb(c, x, y, 7.2 * size, '#251e20', fade)
    glow(c, x - 2 * size, y - 2 * size, 6 * size, '#b3a091', fade * 0.88)
    c.translate(x, y)
    c.rotate(angle + Math.PI * 0.4)
    ring(c, 6.6 * size, cinder.mid, fade, 1.8, 1, 0.26, 2.54)
    return
  }
  if (kind === 'fire') {
    trail(c, s, u, t, 8 * size, color.mid, fade * 0.59, 5)
    c.translate(x, y)
    c.rotate(angle)
    comet(c, size, seed, age, fade, min(59 * size, sqrt(x * x + y * y) + 6))
    return
  }
  trail(c, s, u, t, size * (kind === 'bow' ? 3.5 : 6), color.mid, fade * 0.46, kind === 'plague' ? 4 : 0)
  trail(c, s, u, t, size * 1.2, color.light, fade * 0.87)
  c.translate(x, y)
  c.rotate(angle)
  c.scale(size, size)
  if (kind === 'frost') {
    glow(c, -6, 0, 23, ice.mid, fade * 0.93)
    for (let i = 0; i < 6; i++) {
      const v = (rnd(i + seed) + age * 3.4) % 1
      star(c, -7 - v * 43, (rnd(i + seed + 74) - 0.5) * 18, 2, 4, ice.light, (1 - v) * fade)
    }
    shard(c, -25, 0, 33, 0, 5.5, fade)
    if (size > 1.1) {
      shard(c, -28, -10, 17, 5, 2.3, fade)
      shard(c, -31, 10, 19, -6, 2.4, fade)
    }
  } else if (kind === 'plague') {
    glow(c, -4, 0, 24, acid.mid, fade)
    for (let i = 0; i < 8; i++) {
      const v = (rnd(seed + i) + age * 2.8) % 1
      const a = -v * 54,
        b = (rnd(seed + i + 13) - 0.5) * 27 * v,
        r = (1 - v) * 5
      orb(c, a, b, r, acid.mid, (1 - v) * fade)
      orb(c, a - r * 0.2, b - r * 0.3, r * 0.5, acid.light, (1 - v) * fade)
    }
    orb(c, 0, 0, 8.5, acid.light, fade)
    orb(c, 0, 0, 7, acid.dark, fade)
    glow(c, 2, 1, 7, acid.mid, fade)
    orb(c, -2, -3, 2.4, acid.light, fade)
  } else {
    // The bright fletching and middle shaft read against both snow and smoke.
    line(c, -36, 0, 1, 0, '#452d1c', fade * 0.8, 3.3)
    line(c, -36, 0, 1, 0, gold.light, fade, 1.4)
    c.beginPath()
    c.moveTo(-26, 0)
    c.lineTo(-35, -4)
    c.lineTo(-32, 0)
    c.lineTo(-35, 4)
    c.moveTo(6, 0)
    c.lineTo(-6, -4)
    c.lineTo(-3, 0)
    c.lineTo(-6, 4)
    fill(c, gold.mid, fade)
    glow(c, -9, 0, 23, gold.mid, 0.64 * fade, 6)
    glow(c, 0, 0, 13, gold.mid, fade)
    star(c, 0, 0, 9, 3, gold.light, fade)
  }
}

// A burst uses only its initial seed and age. No per-particle allocation,
// and no numerical drift or tunnelling when the player speeds up a wave.
function sparks(
  c: Pen,
  q: Tint,
  seed: number,
  t: number,
  r: number,
  count: number,
  gravity: number,
  width: number,
) {
  for (let i = 0; i < count; i++) {
    const k = seed + 9 * i
    const a = TAU * rnd(k),
      age = t * (1 + rnd(k + 1) * 0.84)
    if (age >= 1) continue
    const d = r * (0.48 + rnd(k + 2) * 0.75)
    const vx = d * cos(a),
      vy = d * (sin(a) - gravity * 0.52)
    const x = vx * out(age),
      y = vy * out(age) + r * gravity * age * age
    const len = (0.03 + 0.09 * rnd(k + 3)) * (1 - age)
    line(
      c,
      x,
      y,
      x - vx * len,
      y - (vy + r * gravity * age * 2) * len,
      rnd(k + 4) > 0.38 ? q.light : q.mid,
      1 - age * age,
      width * (0.6 + rnd(k + 5)),
    )
  }
}

function shock(c: Pen, q: Tint, t: number, r: number, sy: number, width: number) {
  const d = r * out(t),
    a = (1 - t) ** 1.4
  corona(c, d, q, a * 0.89, sy)
  ring(c, d, q.dark, a * 0.34, width * 4, sy)
  ring(c, d, q.mid, a * 0.86, width * 1.6, sy)
  ring(c, d, q.light, a, width * 0.48, sy)
  ring(c, d * 0.85, q.mid, a * 0.74, width * 0.42, sy, 0.36, 3.8)
}

function fracture(c: Pen, q: Tint, seed: number, a: number, r: number) {
  c.beginPath()
  for (let i = 0; i < 10; i++) {
    const b = (i * TAU) / 10 + rnd(seed + i) * 0.3
    c.moveTo(0, 0)
    for (let j = 1; j <= 7; j++) {
      const d = r * (j + 1) * 0.121,
        u = b + 0.2 * (rnd(seed + 19 * i + j) - 0.5)
      c.lineTo(d * cos(u), d * sin(u))
      if (j === 4) {
        c.lineTo(d * 1.1 * cos(u - 0.16), d * 1.1 * sin(u - 0.16))
        c.lineTo(d * 1.5 * cos(u - 0.27), d * 1.5 * sin(u - 0.27))
        c.moveTo(d * cos(u), d * sin(u))
      }
    }
  }
  stroke(c, '#301718', 0.66 * a, 5)
  stroke(c, q.dark, a, 2.4)
  stroke(c, q.mid, 0.9 * a, 1.31)
}

function blast(c: Pen, e: Burst, t: number, r: number, meteor: boolean) {
  const { color: q, seed, kind } = e
  const heavy = kind !== 'fire'
  const flash = sat(1 - t * 3.2)
  const n = meteor ? 19 : 8
  const power = meteor ? 2 : 1
  const sy = meteor ? 1 : FIELD_Y
  // Rolling bank of ash, lit from behind and cooling to grey.
  glow(c, 0, 0, r * 0.98, '#301d19', 0.5 * (1 - t), r * 0.62)
  for (let i = 0; i < n; i++) {
    const k = seed + i * 11,
      a = i * 2.4,
      u = t * (1 + rnd(k) * 0.8)
    if (u >= 1) continue
    const d = r * out(u) * (0.54 + rnd(k + 3) * 0.52)
    const x = cos(a) * d,
      y = sin(a) * d * sy - u * r * 0.46
    const s = r * (0.25 + 0.29 * rnd(k + 4))
    if (heavy) glow(c, x, y, s * (0.74 + u), 'smoke', (0.82 - u) * 0.86)
    glow(c, x * 0.88, y * 0.93, s, q.mid, sat(1 - u * 1.45))
    glow(c, x * 0.95, y, s * 0.49, q.light, sat(1 - u * 1.71))
    if (heavy) {
      const px = x * 1.24,
        py = y * 1.26 - u * (1 - u) * r * 1.1 + r * u * u * 0.43
      const w = (0.6 + rnd(k + 5)) * power
      shard(c, px, py, -w * 3 * cos(a * 8 + u * 5), w * 4 * sin(a * 8 + u * 5), w * 1.3, 1 - u, ash)
    }
  }
  if (meteor) fracture(c, q, seed, 1 - t, r * out(sat(t * 3)))
  shock(c, q, sat(t * 1.68), r, sy, 3.5 * power)
  glow(c, 0, 0, r * 1.12, q.mid, (1 - t) ** 3)
  glow(c, 0, 0, r * 0.68, q.light, flash)
  star(c, 0, 0, r * flash, r * flash * 0.28, '#fffada', flash * 0.82)
  sparks(c, q, seed, t, r * 1.06, meteor ? 44 : 15, 0.61, 1.53 * power)
}

function peal(c: Pen, e: Burst, t: number, r: number) {
  c.scale(1, FIELD_Y)
  const q = e.color
  for (let i = 0; i < 3; i++) {
    const u = t * 1.41 - i * 0.16
    if (u <= 0 || u >= 1) continue
    const a = 1 - u ** 3,
      d = out(u) * r
    corona(c, d, q, a * 0.8)
    ring(c, d, q.dark, a * 0.32, 9)
    ring(c, d, q.mid, a * 0.65, 2.2)
    ring(c, d, q.light, a * 0.75, 1)
    for (let j = 0; j < 14; j++) {
      const k = e.seed + i * 33 + j,
        b = (j * TAU) / 14,
        h = (0.18 + 0.82 * rnd(k)) * a
      const x = d * cos(b),
        y = d * sin(b)
      line(c, x, y, x, y - 22 * h, q.mid, a * 0.76, 1)
      star(c, x, y - 22 * h, 2.2 * h, 4 * h, q.light, a * 0.97)
    }
  }
}

function hit(c: Pen, e: Burst, reduced: boolean) {
  const { color: q, seed, kind, radius } = e
  const area = radius > 0,
    r = area ? min(260, max(15, radius)) : 28
  const t = e.age / e.life,
    a = 1 - t,
    d = out(t)
  if (reduced) {
    glow(c, 0, 0, min(45, r), q.mid, 0.55 * a)
    ring(c, r * (0.9 + 0.1 * t), q.light, 0.7 * a, 1.6, FIELD_Y)
    return
  }
  if (kind === 'mortar' || kind === 'fire') {
    blast(c, e, t, r, false)
    return
  }
  if (kind === 'bell' && area) {
    peal(c, e, t, r)
    return
  }
  if (area) shock(c, q, t, r, FIELD_Y, 2.4)
  glow(c, 0, 0, min(r, 40), q.mid, a * 0.94)
  if (kind === 'frost') {
    for (let i = 0; i < 7; i++) {
      const k = seed + 8 * i,
        b = (i * TAU) / 7 + rnd(k) * 0.5
      const v = d * (0.44 + rnd(k + 5) * 0.49) * r
      const h = (0.6 + rnd(k + 1)) * 12 * a
      shard(c, cos(b) * v, sin(b) * v, cos(b) * h, sin(b) * h, 2.7 * a, a)
    }
  } else if (kind === 'bell') {
    ring(c, 12 + 18 * d, q.mid, a, 2.7)
    ring(c, 9 + 16 * d, q.light, a, 0.93)
    ring(c, 3 + 15 * d, q.mid, a, 1.3)
  } else if (kind === 'plague') {
    glow(c, 0, 0, r * 0.93, q.mid, a * 0.43, r * 0.63)
    for (let i = 0; i < 8; i++) {
      const k = seed + 15 * i,
        size = (0.5 + rnd(k + 1)) * 3.6 * a
      const x = (rnd(k) - 0.5) * r * d * 1.7,
        y = r * (t * t - 1.6 * d * rnd(k + 4))
      orb(c, x, y, size, q.mid, a)
      orb(c, x - 1, y - 1, size * 0.39, q.light, a)
    }
  } else {
    if (kind === 'storm') {
      const k = seed + Math.floor(e.age * 22) * 17
      for (let i = 0; i < 3; i++)
        lightning(c, 0, 0, cos(i * 2.1 + k) * r * d, sin(i * 2.1 + k) * r * d, k + i, a, 0.58)
    }
    if (kind === 'sun') {
      ring(c, 13 + 17 * d, q.light, a, 1.5)
      glow(c, 0, -13, 7, q.light, a, 70)
    }
    c.rotate(kind === 'bow' ? (rnd(seed) - 0.5) * 1.25 : 0.16)
    star(c, 0, 0, 23 * a, kind === 'sun' ? 41 * a : 13 * a, q.light, a)
    sparks(c, q, seed, t, r * 1.14, 8, 0.28, 1.57)
  }
}

// Concentric engraved rings and diamond incisions. The open arcs rotate at
// different rates, retaining some of the ground through the spell.
function sigil(c: Pen, q: Tint, r: number, a: number, angle: number, sy = 1) {
  c.save()
  c.scale(1, sy)
  c.rotate(angle)
  corona(c, r, q, a * 0.78)
  ring(c, r, q.dark, a * 0.42, 6)
  ring(c, r, q.light, a, 1.3)
  ring(c, r * 0.962, q.mid, a, 1.2)
  c.beginPath()
  for (let i = 0; i < 48; i++) {
    const b = (i * TAU) / 48,
      x = cos(b),
      y = sin(b)
    if (i % 6 === 0) {
      c.moveTo(x * r * 1.055, y * r * 1.055)
      c.lineTo((x - y * 0.038) * r, (y + x * 0.038) * r)
      c.lineTo(x * r * 0.878, y * r * 0.878)
      c.lineTo((x + y * 0.038) * r, (y - x * 0.038) * r)
      c.closePath()
    } else {
      const d = r * (i % 3 === 0 ? 0.905 : 0.94)
      c.moveTo(r * 0.963 * x, r * 0.963 * y)
      c.lineTo(d * x, d * y)
    }
  }
  stroke(c, q.light, a * 0.86, 1.1)
  for (let i = 0; i < 4; i++) {
    const b = (i * TAU) / 4 - angle * 2
    ring(c, r * 0.87, q.mid, a * 0.92, 1.6, 1, b, b + 1.23)
    ring(c, r * 0.84, q.light, a * 0.56, 0.8, 1, b + 0.48, b + 1.24)
  }
  c.restore()
}

function winter(c: Pen, e: Burst, t: number, r: number) {
  const a = 1 - t * t,
    d = r * out(sat(t * 3))
  glow(c, 0, 0, d * 1.1, ice.mid, a * 0.4)
  shock(c, ice, sat(t * 1.92), r, 1, 3.9)
  sigil(c, ice, d, a * 0.79, -0.19 * t)
  c.save()
  c.rotate(-TAU / 12)
  // Six branches of hoarfrost creep along the surface.
  for (let i = 0; i < 6; i++) {
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(0, d * 0.95)
    for (let j = 1; j < 5; j++) {
      const y = d * j * 0.164
      c.moveTo(-d * 0.164, y + d * 0.14)
      c.lineTo(0, y)
      c.lineTo(d * 0.164, y + d * 0.14)
    }
    stroke(c, ice.mid, a * 0.48, 5)
    stroke(c, ice.light, a * 0.88, 1.26)
    c.rotate(TAU / 6)
  }
  c.restore()
  for (let i = 0; i < 34; i++) {
    const k = e.seed + i * 3,
      b = i * 2.4 + rnd(k + 21) * 0.23
    const x = cos(b) * d * 0.94,
      y = sin(b) * d * 0.94
    const h = min(r, 139) * (0.069 + 0.24 * rnd(k)) * sat((t - 0.22 * rnd(k + 1)) * 6) * a
    if (h > 1) {
      const tip = cos(b) * h * 0.48 + (rnd(k + 16) - 0.5) * h * 0.39
      glow(c, x, y, h * 1.42, ice.mid, a * 0.72)
      shard(c, x, y, tip, -h, h * 0.22, 0.79 * a)
      shard(c, x + 2, y, tip - h * 0.25, -h * 0.67, h * 0.15, 0.9 * a)
      glow(c, x + tip, y - h, h * 0.5, ice.light, a * 0.81)
    }
    const g = rnd(k + 2) * d * 0.89
    star(c, g * cos(b), g * sin(b) - t * 27, 3, 6, ice.light, a * abs(sin(t * 11 + i)))
  }
}

// Lifting shafts, curving streams of light and small suspended embers.
function blessing(c: Pen, e: Burst, t: number, r: number, y: number) {
  const { color: q, seed, kind } = e
  const a = 1 - t * t,
    rise = out(t),
    power = kind === 'elite' ? 1.65 : 1
  const h = (kind === 'upgrade' ? max(144, r * 2.7) : max(87, r * 1.14)) * power
  const w = min(70, r * 0.68)
  const sy = kind === 'heal' ? 1 : 0.43
  glow(c, 0, y - h * 0.33, w * 1.25, q.mid, 0.53 * a, h * 1.14)
  sigil(c, q, r * (0.5 + 0.5 * out(sat(t * 3))), a * 0.93, t * 0.94, sy)
  for (let i = 0; i < 9; i++) {
    const k = seed + i,
      x = (rnd(k) - 0.5) * w * 2,
      len = h * (0.55 + rnd(k + 18) * 0.62) * rise
    const thickness = 3 + 14 * rnd(k + 33)
    glow(c, x, y - len * 0.51, thickness * power, q.light, a * (0.4 + 0.22 * cos(t * 8 + i)), len * 0.89)
  }
  for (let i = 0; i < 32; i++) {
    const k = seed + i * 19,
      u = t * (1.17 + rnd(k) * 0.43) - rnd(k + 4) * 0.43
    if (u < 0 || u > 1) continue
    const b = 6 * u + i * 2.4,
      x = cos(b) * w * (0.44 + rnd(k + 1) * 0.89)
    const cy = y - h * u + sin(b) * w * 0.45,
      s = sin(u * Math.PI)
    if (i % 4 === 0) star(c, x, cy, 5 * s, 9 * s, q.light, s)
    else line(c, x, cy, x + sin(b) * 3, cy + 4 + 4 * rnd(k + 12), i % 2 ? q.light : q.mid, s, 1.8)
  }
  for (let i = 0; i < 2; i++) {
    c.beginPath()
    for (let j = 0; j < 23; j++) {
      const u = j / 22,
        b = rise * 4 + i * Math.PI + u * 3
      const x = cos(b) * w * (1 - u * 0.32),
        cy = y + sin(b) * w * 0.4 - h * rise * u
      if (j) c.lineTo(x, cy)
      else c.moveTo(x, cy)
    }
    stroke(c, q.mid, a * 0.56, 3.8)
    stroke(c, q.light, a * 0.78, 1.13)
  }
  const pos = y - h * rise * 0.84
  glow(c, 0, pos, 32 * power, q.mid, a)
  star(c, 0, pos, 23 * power * a, 34 * power * a, q.light, a)
  if (kind === 'upgrade') {
    // A small cut-work diadem rises above the parapet.
    c.save()
    c.translate(0, pos - 19)
    c.scale(a, a)
    c.beginPath()
    c.moveTo(-14, 6)
    c.lineTo(-21, -14)
    c.lineTo(-9, -5)
    c.lineTo(0, -22)
    c.lineTo(9, -5)
    c.lineTo(21, -14)
    c.lineTo(14, 6)
    c.quadraticCurveTo(0, 0, -14, 6)
    fill(c, gold.mid, 0.64)
    stroke(c, gold.dark, 0.7, 3.8)
    stroke(c, sun.light, 1, 1.51)
    star(c, 0, -8, 3.6, 7, sun.light, 1)
    c.restore()
  } else if (kind === 'elite') {
    for (let i = 0; i < 17; i++) {
      const b = (i * TAU) / 17 + rise * 0.46,
        d = rise * r * (0.35 + 0.73 * rnd(seed + i * 11))
      const x = d * cos(b),
        cy = d * sin(b) * 0.74 - t * h * 0.48,
        u = i + 12 * t
      const w = (0.8 + rnd(seed + i * 31)) * a
      glow(c, x, cy, 20 * w, q.mid, 0.7 * a)
      shard(c, x, cy, cos(u) * 17 * w, sin(u) * 17 * w, w * 5, a, gold)
    }
    glow(c, 0, pos, 67 * power, q.light, a * 0.74, 7 * power)
    glow(c, 0, pos, 10 * power, q.light, a * 0.98, 100 * power)
  }
}

function curse(c: Pen, e: Burst, t: number, r: number) {
  const a = 1 - t * t,
    f = out(t)
  glow(c, 0, 0, r, '#270c19', a * 0.8)
  ring(c, r, blood.mid, a, 1.31)
  sigil(c, blood, r * (1 - f * 0.37), a * 0.84, -f * 0.56)
  for (let i = 0; i < 16; i++) {
    const k = e.seed + i * 11,
      u = (i * TAU) / 16 + 0.1 * rnd(k + 9),
      h = 0.22 + 0.52 * rnd(k)
    const x = cos(u) * r,
      y = sin(u) * r
    // Thorn hooks close on their target.
    const tip = 1 - sat(t * 3) * h
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(x * 0.92 - y * 0.16, y * 0.92 + x * 0.16, x * tip, y * tip)
    c.quadraticCurveTo(x * 0.89 - y * 0.06, y * 0.89 + x * 0.06, x, y)
    fill(c, '#3f1022', a)
    stroke(c, blood.mid, a * 0.87, 1.11)
    glow(c, x * tip, y * tip, 19, blood.mid, a * 0.89)
    glow(c, x * 0.95, y * 0.95, 26, blood.dark, a * 0.8)
    star(c, x * tip, y * tip, 2, 5, blood.light, a)
  }
  glow(c, 0, 0, 64, blood.mid, a)
  c.beginPath()
  c.moveTo(0, -37)
  c.bezierCurveTo(2, -16, 18, -6, 18, 8)
  c.bezierCurveTo(18, 34, -18, 34, -18, 8)
  c.bezierCurveTo(-18, -6, -2, -16, 0, -37)
  fill(c, blood.dark, a * 0.89)
  stroke(c, blood.mid, 0.94 * a, 2.77)
  stroke(c, blood.light, a, 1)
  glow(c, 0, 14, 16, blood.mid, a)
  star(c, -9, 2, 5, 11, blood.light, a)
}

function vortex(c: Pen, e: Burst, t: number, r: number) {
  const { color: q, kind, seed } = e,
    voidSpell = kind === 'void'
  const a = 1 - t * t,
    f = out(sat(4 * t))
  sigil(c, q, r * (voidSpell ? 1 : 0.72 + f * 0.28), a * 0.78, -t * 0.56)
  if (voidSpell) glow(c, 0, 0, r * 1.07, '#160d20', a)
  for (let i = 0; i < 11; i++) {
    const k = seed + i * 17
    const u = (i * TAU) / 11 + t * (voidSpell ? -3 : 3.2)
    const h = (0.56 + 0.42 * rnd(k)) * r
    c.beginPath()
    for (let j = 0; j < 31; j++) {
      const f = j / 30,
        d = h * (1 - f * (voidSpell ? 0.87 : 0.32))
      const b = u + (voidSpell ? -f * (2.5 + f * 3.1 + rnd(k + 11)) : f * (1 + rnd(k + 11)))
      if (j) c.lineTo(cos(b) * d, sin(b) * d)
      else c.moveTo(cos(b) * d, sin(b) * d)
    }
    stroke(c, q.mid, 0.19 * a, 14)
    stroke(c, q.mid, 0.33 * a, 4)
    stroke(c, q.light, 0.6 * a, 1)
    glow(c, h * cos(u), h * sin(u), 26, q.mid, a * 0.87)
    star(c, h * cos(u), h * sin(u), 4, 7, q.light, a)
  }
  if (voidSpell) {
    const size = r * 0.22 * f * sat((1 - t) * 4)
    glow(c, 0, 0, size * 2.4, q.mid, a)
    orb(c, 0, 0, size, '#0e0716', a)
    ring(c, size, q.light, a, 1.66)
    ring(c, size * 1.15, q.mid, a, 1.2)
    corona(c, size * 1.06, q, 0.97 * a)
    glow(c, 0, 0, size * 2.3, q.light, a * 0.68, size * 0.14)
    for (let i = 0; i < 42; i++) {
      const k = seed + i * 17,
        u = (rnd(k) + t * 0.91) % 1
      const d = (1 - u * 0.77) * r,
        b = (i * TAU) / 42 - 2.7 * t - 4 * u * u
      const x = cos(b) * d,
        y = sin(b) * d
      line(c, x, y, x + sin(b) * 5, y - cos(b) * 5, q.light, a * sin(u * Math.PI), 1.2)
    }
  } else {
    // Sand runs through an hourglass held between two aureate wings.
    glow(c, 0, 0, r * 0.81, q.mid, a * 0.51)
    c.save()
    c.rotate(-Math.PI * (1 - out(sat(t * 2.3))))
    c.scale(r * 0.25, r * 0.25)
    for (let i = 0; i < 2; i++) {
      c.beginPath()
      c.moveTo(-0.62, -0.91)
      c.quadraticCurveTo(-0.61, -0.3, 0, 0)
      c.quadraticCurveTo(0.61, -0.3, 0.62, -0.91)
      c.closePath()
      fill(c, q.dark, 0.36 * a)
      stroke(c, q.mid, a * 0.62, 0.15)
      stroke(c, q.light, a, 0.05)
      const d = i ? abs(1 - t) : t
      c.beginPath()
      c.moveTo(-0.48, -0.835)
      c.lineTo(0, -0.8 * d)
      c.lineTo(0.48, -0.835)
      fill(c, q.light, a)
      line(c, -0.78, -1, 0.78, -1, q.light, a, 0.1)
      c.rotate(Math.PI)
    }
    for (let i = 0; i < 2; i++) {
      c.scale(-1, 1)
      for (let j = 0; j < 4; j++) {
        const x = 2.19 - j * 0.27,
          y = 0.16 * j - 0.21
        c.beginPath()
        c.moveTo(0.54, y)
        c.quadraticCurveTo(x * 0.78, y - 0.29, x, y - 0.8)
        c.quadraticCurveTo(x * 0.91, y - 0.29, 0.54, y + 0.12)
        fill(c, q.mid, a * 0.62)
        stroke(c, q.light, a, 0.026)
      }
    }
    c.restore()
  }
}

function aegis(c: Pen, t: number, r: number) {
  const a = 1 - t * t,
    d = r * (0.73 + 0.27 * out(sat(t * 3)))
  sigil(c, sun, d, a, t * 0.4)
  glow(c, 0, 0, d, sun.mid, a * 0.22)
  // Glowing ribs fade into a transparent amber dome.
  for (let i = 1; i <= 3; i++) {
    c.beginPath()
    c.ellipse(0, 0, d * 0.24 * i, d, 0, Math.PI, TAU)
    stroke(c, sun.mid, a * 0.6, 1.21)
  }
  const s = d * 0.29
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * d * 0.24
    glow(c, x, -d * 0.39, 6, sun.light, 0.43 * a, d * (0.79 - 0.09 * abs(i - 3)))
  }
  c.beginPath()
  c.moveTo(0, -s * 1.16)
  c.quadraticCurveTo(s * 0.46, -s * 0.67, s * 0.89, -s * 0.71)
  c.quadraticCurveTo(s * 0.91, s * 0.53, 0, s * 1.16)
  c.quadraticCurveTo(-s * 0.91, s * 0.53, -s * 0.89, -s * 0.71)
  c.quadraticCurveTo(-s * 0.46, -s * 0.67, 0, -s * 1.16)
  fill(c, sun.mid, a * 0.18)
  stroke(c, sun.dark, 0.53 * a, 6)
  stroke(c, sun.light, a, 2.1)
  glow(c, 0, 0, s * 0.97, sun.mid, a * 0.73)
  star(c, 0, 0, s * 0.48, s * 0.78, sun.light, a)
  star(c, 0, -d, 18, 28, sun.light, a)
}

function ashes(c: Pen, e: Burst, t: number, r: number) {
  const { kind, seed, color: q } = e
  const sell = kind === 'sell',
    a = 1 - t
  glow(c, 0, -r * t, r * 1.45, 'smoke', a * 0.73)
  glow(c, 0, -r * t * 1.24, r * 0.85, q.mid, a * 0.63)
  for (let i = 0; i < (sell ? 26 : 16); i++) {
    const k = seed + i * 23,
      d = out(t)
    const x = (rnd(k) - 0.5) * r * (0.51 + 1.9 * d) + sin(t * 5 + i) * 5
    const y = sell ? -r * (1.1 + rnd(k + 7)) * (1 - t * t) + d * r * 0.27 : -r * (1.78 * t + rnd(k + 7) - 0.45)
    const w = 1.1 + 2.6 * rnd(k + 1),
      h = w * (0.62 + 1.29 * rnd(k + 3))
    if (i % 3 === 0) {
      const s = 0.45 + 0.55 * abs(sin(i + 8 * t))
      star(c, x, y, w * s, h * s, q.light, a)
    } else {
      const b = i + t * 7
      line(c, x, y, x + w * cos(b), y + h * sin(b), i % 3 === 1 ? q.mid : q.dark, a, w * 0.74)
    }
  }
}

// Each unopposed judgment has its own silhouette while retaining a telltale
// red edge. Leave the centre relatively clear so the caster remains visible.
function judgment(c: Pen, e: Burst, t: number, r: number) {
  const { kind, color: q, seed } = e
  const d = r * out(sat(t * 2.35)),
    a = 1 - t * t
  corona(c, d, blood, a * 0.87)
  ring(c, d, blood.mid, a * 0.82, 1.48)
  switch (kind) {
    case 'boss-bell': {
      // Three progressively lower tolls in beaten copper.
      for (let i = 0; i < 3; i++) {
        const u = t * 1.72 - i * 0.37
        if (u <= 0 || u >= 1) continue
        const v = out(u) * r,
          h = 1 - u * u
        corona(c, v, q, h)
        ring(c, v, q.mid, h * 0.59, 5.6)
        ring(c, v - 2, q.light, h, 1.41)
        ring(c, v - 7, q.light, h * 0.73, 1)
        for (let j = 0; j < 32; j++) {
          const b = (j * TAU) / 32 + i * 0.095,
            x = v * cos(b),
            y = v * sin(b)
          const len = h * (j % 4 ? 6 : 16)
          line(c, x, y, x - len * cos(b), y - len * sin(b), q.light, h, 1.2)
          if (j % 4 === 0) {
            glow(c, x, y, 17, q.mid, h)
            star(c, x, y, 4, 11, q.light, h)
          }
        }
      }
      break
    }
    case 'boss-widow': {
      const step = TAU / 11
      for (let i = 0; i < 11; i++) {
        const b = i * step + seed
        const x = cos(b) * d,
          y = sin(b) * d
        c.beginPath()
        c.moveTo(x * 0.12, y * 0.12)
        c.lineTo(x, y)
        for (let j = 1; j <= 4; j++) {
          const v = j * 0.244 - 0.04 * rnd(seed + i * 13 + j)
          c.moveTo(x * v, y * v)
          c.quadraticCurveTo(
            d * cos(b + step * 0.5) * v * 0.72,
            d * sin(b + step * 0.5) * v * 0.72,
            d * cos(b + step) * v,
            d * sin(b + step) * v,
          )
        }
        stroke(c, q.dark, a * 0.66, 3.8)
        stroke(c, q.light, a * 0.74, 1)
        glow(c, x * 0.91, y * 0.91, 23, q.mid, a * 0.91)
        star(c, x * 0.91, y * 0.91, 3, 7, q.light, a)
      }
      for (let i = 0; i < 42; i++) {
        const k = seed + 11 * i,
          b = i * 2.4 + sin(i) * t * 1.2
        const v = (0.36 + rnd(k) * 0.74) * d,
          x = v * cos(b),
          y = v * sin(b) - t * 33
        const w = rnd(k + 9) * 7 + 3,
          z = w * cos(i + 8 * t)
        c.beginPath()
        c.moveTo(x, y)
        c.bezierCurveTo(x - z, y - w, x + z, y - w * 2, x + z * 0.44, y - w * 0.5)
        fill(c, i % 2 ? q.dark : q.mid, a)
        stroke(c, '#f19586', a * 0.72, 0.7)
      }
      break
    }
    case 'boss-stag': {
      glow(c, 0, 0, r * 1.15, q.mid, a * 0.48)
      for (let i = 0; i < 11; i++) {
        const b = (i * TAU) / 11 + t * 4,
          radius = d * (0.49 + 0.51 * rnd(seed + 9 * i))
        ring(c, radius, q.mid, a * 0.26, 10, 0.87, b, b + 0.92)
        ring(c, radius, q.light, a * 0.69, 1.3, 0.87, b, b + 0.77)
      }
      for (let i = 0; i < 86; i++) {
        const k = seed + i * 17,
          u = (t * 1.4 + rnd(k)) % 1
        const x = d * (u * 2 - 1),
          y = d * (0.45 - u * 0.71 + (rnd(k + 4) - 0.5) * 1.32)
        const strength = a * sin(u * Math.PI)
        const w = (0.4 + rnd(k + 2)) * strength
        line(c, x, y, x + 16 * w, y - 7 * w, q.light, strength, 1.36)
        if (i % 3 === 0) {
          glow(c, x, y, 13 * w, q.mid, strength)
          star(c, x, y, 3 * w, 5 * w, q.light, strength)
        }
      }
      break
    }
    case 'boss-furnace': {
      fracture(c, q, seed, a, d)
      shock(c, q, t, r, 1, 6)
      for (let i = 0; i < 17; i++) {
        const k = seed + i * 17,
          b = (i * TAU) / 17,
          u = sat(1.5 * t - rnd(k + 3) * 0.51)
        const h = sin(u * Math.PI)
        if (h <= 0.012) continue
        const v = d * (0.55 + rnd(k) * 0.45),
          x = v * cos(b),
          y = v * sin(b)
        const z = h * (29 + 76 * rnd(k + 9))
        glow(c, x, y - z * 0.86, 34, 'smoke', h * 0.88, z * 0.78)
        glow(c, x, y - z * 0.3, 23, q.mid, h, z)
        glow(c, x, y - z * 0.23, 11, q.light, h, z * 0.61)
        line(c, x, y, x + sin(b * 5) * 3, y - z * 0.71, q.mid, h * 0.82, 1.15)
        star(c, x, y, 13 * h, z * 0.24, q.light, h)
      }
      sparks(c, q, seed, t, r * 1.05, 35, 0.97, 2.1)
      break
    }
    case 'boss-serpent': {
      // Twin streams of discarded scales rotate in opposite directions.
      for (let j = 0; j < 2; j++) {
        const s = j ? -1 : 1,
          v = d * (j ? 0.91 : 0.67)
        ring(c, v, q.mid, a * 0.64, 2)
        for (let i = 0; i < 29; i++) {
          const k = seed + 13 * i,
            b = (i * TAU) / 29 + s * out(t) * 1.61
          const x = v * cos(b),
            y = v * sin(b)
          const w = (0.6 + rnd(k) * 0.8) * a
          const u = b + s * (0.73 + rnd(k + 2) * t)
          shard(c, x, y, cos(u) * 27 * w, sin(u) * 27 * w, 5 * w, a, q)
          glow(c, x, y, 14, q.mid, a * 0.86)
          if (i % 4 === 0) star(c, x, y, 4 * w, 9 * w, q.light, a)
        }
      }
      for (let i = 0; i < 5; i++) {
        const b = (i * TAU) / 5 - out(t) * 1.61,
          x = d * 0.918 * cos(b),
          y = d * 0.918 * sin(b)
        glow(c, x, y, 32, q.light, a * 0.9)
        c.beginPath()
        c.arc(x, y, 13, 0.83, 4.36)
        c.quadraticCurveTo(x - 3, y + 8, x + 9, y + 9)
        fill(c, q.light, a)
      }
      break
    }
    case 'boss-saint': {
      sigil(c, q, d, a, -0.38 * t)
      for (let i = 0; i < 15; i++) {
        const b = (i * TAU) / 15,
          h = sin(Math.PI * sat((t - 0.21 * rnd(seed + i)) * 1.36))
        if (h <= 0.01) continue
        const x = d * cos(b) * 0.83,
          y = d * sin(b) * 0.83
        const z = h * (120 + rnd(seed + 8 * i) * 188),
          width = i % 3 ? 1 : 2.2
        glow(c, x, y - z * 0.29, width * 8, q.mid, h, z * 0.8)
        line(c, x, y, x, y - z, q.mid, h * 0.71, 3 * width)
        line(c, x, y, x, y - z, q.light, h, width)
        star(c, x, y, 13 * h, 31 * h, q.light, h)
        if (i % 3 === 0) {
          const cy = y - h * 64
          glow(c, x, cy, 30, q.dark, h)
          orb(c, x, cy, 12 * h, '#130f18', h)
          c.beginPath()
          c.arc(x, cy, 12 * h, 0, TAU)
          stroke(c, sun.light, h, 1.71)
          star(c, x + 6, cy - 10, 13 * h, 8 * h, sun.light, h)
        }
      }
    }
  }
}

const FIELD_Y = 1 / 1.12
const FALL_TIME = 0.18

// Many allies can be buffed at once. A small cue at each creature's feet
// keeps the full-sized magic circles reserved for player invocations.
function minionBuff(kind: string, radius: number) {
  return radius < 60 && (kind === 'heal' || kind === 'ward' || kind === 'void')
}
function buff(c: Pen, e: Burst, t: number, r: number) {
  const { color: q, seed, kind } = e,
    a = 1 - t,
    d = r * (0.54 + 0.43 * out(t))
  const blink = kind === 'void',
    shield = kind === 'ward'
  ring(c, d, q.mid, a * 0.9, 2.4, 0.36)
  ring(c, d, q.light, a, 0.93, 0.36)
  glow(c, 0, -r * 0.51, d, q.mid, a * 0.44, r)
  if (shield) {
    c.beginPath()
    c.ellipse(0, -r * 0.75, d, r * 0.91, 0, Math.PI * 0.79, Math.PI * 2.21)
    stroke(c, q.mid, a * 0.49, 4)
    stroke(c, q.light, a, 0.91)
  } else {
    for (let i = 0; i < 8; i++) {
      const b = (i * TAU) / 8 + t * 4
      const x = d * cos(b) * (blink ? a : 1)
      const y = d * sin(b) * 0.36 - r * t * (1.1 + rnd(seed + i) * 0.74)
      star(c, x, y, 3, 7, q.light, a)
    }
    if (blink) glow(c, 0, -r * 0.56, r, '#1b112b', a * 0.7, r)
  }
}

function spell(c: Pen, e: Burst, reduced: boolean) {
  const { kind, color: q, seed, age } = e
  const t = age / e.life,
    r = max(12, min(280, e.radius)),
    a = 1 - t
  if (reduced) {
    glow(c, 0, 0, min(47, r), q.mid, 0.57 * a)
    if (kind !== 'death') ring(c, r, q.light, 0.83 * a, 1.9, FIELD_Y)
    return
  }
  // Body-anchored effects remain upright. Area markings match the same
  // projected metric used by the simulation and player targeting cursor.
  if (kind === 'death' || kind === 'sell') {
    ashes(c, e, t, r)
    return
  }
  if (minionBuff(kind, e.radius)) {
    buff(c, e, t, r)
    return
  }
  if (kind === 'build' || kind === 'upgrade' || kind === 'elite') {
    if (kind === 'elite') {
      shock(c, q, sat(t * 1.72), r, FIELD_Y, 6)
      sparks(c, q, seed, t, r * 1.15, 44, 0.4, 2.1)
    }
    blessing(c, e, t, r, 0)
    return
  }
  c.scale(1, FIELD_Y)
  if (kind.startsWith('boss-')) {
    judgment(c, e, t, r)
    return
  }
  switch (kind) {
    case 'meteor': {
      if (age < FALL_TIME) {
        const f = age / FALL_TIME,
          h = 1 - f * f,
          w = min(1.38, 0.73 + r / 302)
        ring(c, r, flame.mid, 0.63, 1.5)
        glow(c, 0, 0, r * 0.91, flame.mid, 0.57 * f)
        c.translate(-157 * h, -342 * h)
        c.rotate(1.14)
        c.scale(w, w)
        for (let i = 1; i <= 8; i++) glow(c, -i * 29, 0, 46 + 4 * i, 'smoke', 0.75 - i * 0.08)
        comet(c, 3.55, seed, age, 1, 187)
      } else {
        blast(c, e, (age - FALL_TIME) / (e.life - FALL_TIME), r, true)
      }
      break
    }
    case 'heal':
      blessing(c, e, t, r, 0)
      break
    case 'freeze':
      winter(c, e, t, r)
      break
    case 'curse':
      curse(c, e, t, r)
      break
    case 'haste':
    case 'void':
      vortex(c, e, t, r)
      break
    case 'ward':
      aegis(c, t, r)
      break
    case 'chain': {
      const k = seed + Math.floor(age * 22) * 23
      glow(c, 0, 0, r, bolt.mid, 0.63 * a)
      lightning(c, 54, -310, 0, 0, k, sat(1 - t * 1.6), 2.1)
      for (let i = 0; i < 7; i++) {
        const b = (i * TAU) / 7 + rnd(seed + i) * 0.4
        const d = r * (0.6 + 0.4 * rnd(k + i))
        lightning(c, 0, 0, cos(b) * d, sin(b) * d, k + i, a, 1.19)
      }
      shock(c, q, t, r, 1, 3)
      star(c, 0, 0, 24, 51, q.light, a)
      break
    }
    case 'parry':
    case 'boss':
    case 'leak': {
      const boss = kind === 'boss',
        parry = kind === 'parry'
      const d = r * out(sat(t * 1.55))
      shock(c, q, t, r, 1, parry ? 7 : 5)
      sparks(c, q, seed, t, r, parry ? 41 : 19, 0.16, 1.9)
      if (boss) {
        fracture(c, q, seed, a, d)
        corona(c, d, q, a)
        ring(c, d, q.mid, a * 0.86, 2)
        for (let i = 0; i < 21; i++) {
          const b = (i * TAU) / 21,
            h = min(r * 0.4, 48) * (0.5 + rnd(seed + i)) * a
          const x = d * cos(b),
            y = d * sin(b)
          glow(c, x, y, 32, q.dark, 0.76 * a)
          shard(c, x, y, h * cos(b), h * (sin(b) - 0.71), 0.14 * h, a, blood)
        }
      } else if (parry) {
        sigil(c, q, d, a, t * 0.73)
        c.rotate(-0.53)
        glow(c, 0, 0, r * 1.2, q.mid, a, r * 0.26)
        star(c, 0, 0, r * 1.24 * a, r * 0.37 * a, q.light, a)
        star(c, 0, 0, r * 0.26 * a, r * 0.84 * a, q.light, a)
        for (let i = 0; i < 4; i++) {
          const theta = (i * TAU) / 4 + t
          const x = d * cos(theta),
            y = d * sin(theta)
          glow(c, x, y, 24, q.mid, a)
          star(c, x, y, 18, 8, q.light, a)
        }
      } else {
        // The seal cracks and its upper edge drifts apart.
        glow(c, 0, 0, r, q.mid, a * 0.84)
        for (let i = 0; i < 12; i++) {
          const u = (i * TAU) / 12,
            g = 1 + rnd(seed + i) * 0.37 * t,
            b = u + t * 0.42
          ring(c, d * g, q.mid, a, 2, 1, b, b + 0.34)
          shard(c, d * g * cos(b), d * g * sin(b), 6 * cos(u), 8 * sin(u) + 16 * t, 4 * a, a, blood)
        }
        c.rotate(0.77)
        star(c, 0, 0, r * 1.24 * a, r * 0.31 * a, q.light, a)
      }
      break
    }
    default: {
      shock(c, q, t, r, 1, 4.2)
      sparks(c, gold, seed, t, r, 16, 0.21, 1.9)
      c.rotate(0.68)
      glow(c, 0, 0, r, flame.mid, a, r * 0.25)
      star(c, 0, 0, r * a, r * 0.46 * a, sun.light, a)
      glow(c, 0, 0, r, q.mid, a * 0.57, r * 0.18)
      c.rotate(1.38)
      star(c, 0, 0, r * a, r * 0.54 * a, ice.light, a)
    }
  }
}

function enqueue<T extends Burst>(events: T[], item: T, limit: number) {
  if (events.length >= limit) events.shift()
  events.push(item)
}

function render<T extends Burst>(
  c: Pen,
  events: T[],
  dt: number,
  reduced: boolean,
  draw: (ctx: Pen, event: T, reduced: boolean) => void,
) {
  let n = 0
  for (const e of events) {
    e.age += dt
    if (e.age >= e.life) continue
    events[n++] = e
    c.save()
    c.translate(e.x, e.y)
    draw(c, e, reduced)
    c.restore()
  }
  events.length = n
}

/** Damage and state changes belong to the simulation, never the VFX queue. */
export class Vfx {
  private serial = 0
  private readonly shots: Shot[] = []
  private readonly hits: Burst[] = []
  private readonly spells: Burst[] = []
  private readonly minor: Burst[] = []

  private burst(kind: string, x: number, y: number, radius: number, life: number): Burst {
    this.serial = (this.serial + 73) & 2047
    return { kind, color: pigments[kind] ?? gold, x, y, radius, age: 0, life, seed: this.serial }
  }

  shot(
    kind: string,
    x: number,
    y: number,
    tx: number,
    ty: number,
    seconds: number,
    rank: number,
    follow?: Position,
  ): void {
    const dx = tx - x,
      dy = ty - y,
      distance = Math.hypot(dx, dy),
      flight = max(0.001, seconds)
    const rest = kind === 'storm' || kind === 'sun' ? 0.106 : 0.052
    const arc =
      kind === 'mortar'
        ? min(187, 58 + distance * 0.32)
        : kind === 'plague'
          ? min(74, distance * 0.25)
          : kind === 'fire'
            ? min(48, distance * 0.13)
            : kind === 'bow'
              ? min(19, distance * 0.052)
              : 0
    const size = 0.94 + 0.117 * (max(1, min(5, rank)) - 1)
    const lock = follow ? { point: follow, ox: tx - follow.x, oy: ty - follow.y } : undefined
    enqueue(
      this.shots,
      { ...this.burst(kind, x, y, 0, flight + rest), dx, dy, arc, flight, size, distance, follow: lock },
      80,
    )
  }

  impact(kind: string, x: number, y: number, radius: number): void {
    const life =
      kind === 'bell' && radius > 0
        ? 0.61
        : kind === 'mortar'
          ? 0.56
          : kind === 'fire' || kind === 'plague'
            ? 0.41
            : kind === 'bow'
              ? 0.22
              : 0.3
    enqueue(this.hits, this.burst(kind, x, y, radius, life), 120)
  }

  cast(kind: string, x: number, y: number, radius: number): void {
    const small = minionBuff(kind, radius)
    const e = this.burst(kind, x, y, radius, small ? 0.56 : (duration[kind] ?? 0.5))
    // A chain reaction must never evict a boss shockwave or player spell.
    if (kind === 'death' || kind === 'reaction' || small) enqueue(this.minor, e, 48)
    else enqueue(this.spells, e, 20)
  }

  draw(ctx: CanvasRenderingContext2D, dt: number, reduced = false): void {
    if (!(this.shots.length || this.hits.length || this.spells.length || this.minor.length)) return
    const step = Number.isFinite(dt) ? max(0, dt) : 0
    // Keep the offset from a moving enemy's feet to the initial aim point.
    // The impact tail stays put, even if a survivor immediately blinks away.
    if (step)
      for (const shot of this.shots) {
        const lock = shot.follow
        if (!lock) continue
        shot.dx = lock.point.x + lock.ox - shot.x
        shot.dy = lock.point.y + lock.oy - shot.y
        shot.distance = Math.hypot(shot.dx, shot.dy)
        if (shot.age + step >= shot.flight) shot.follow = undefined
      }
    ctx.save()
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.setLineDash([])
    render(ctx, this.minor, step, reduced, spell)
    render(ctx, this.hits, step, reduced, hit)
    render(ctx, this.spells, step, reduced, spell)
    render(ctx, this.shots, step, reduced, projectile)
    ctx.restore()
  }

  clear(): void {
    this.shots.length = this.hits.length = this.spells.length = this.minor.length = 0
    this.serial = 0
  }
}
