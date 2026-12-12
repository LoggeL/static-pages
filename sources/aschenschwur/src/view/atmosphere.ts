/** Atmospheric layer between the painted board and units. Time is supplied by the
 * view, so pausing or re-entering a region doesn't require a particle reset. */
type Ctx = CanvasRenderingContext2D
type Point = [number, number]
type MapLights = {
  gate: Point
  door: Point
  beacon: Point
  torches: Point[]
  // Horizontal banks of mist in gaps in the skyline and below the cliff edge.
  banks: [number, number, number, number][]
}

// Coordinates are in the same 1600 × 900 space as the road.
const maps: MapLights[] = [
  {
    gate: [119, 295],
    door: [1499, 266],
    beacon: [1510, 120],
    torches: [
      [93, 302],
      [192, 279],
      [294, 601],
      [542, 386],
      [920, 323],
      [1152, 551],
      [1355, 369],
      [1452, 391],
    ],
    banks: [
      [390, 128, 300, 58],
      [817, 123, 350, 50],
      [1255, 155, 310, 63],
      [14, 462, 210, 105],
      [300, 737, 380, 65],
      [1045, 792, 420, 77],
      [1490, 664, 280, 106],
    ],
  },
  {
    gate: [98, 551],
    door: [1495, 440],
    beacon: [1504, 288],
    torches: [
      [206, 384],
      [270, 253],
      [451, 189],
      [600, 480],
      [734, 293],
      [831, 544],
      [991, 483],
      [1069, 237],
      [1281, 314],
      [1393, 458],
      [1510, 505],
    ],
    banks: [
      [70, 135, 250, 69],
      [525, 116, 340, 66],
      [987, 141, 380, 74],
      [1375, 140, 400, 67],
      [406, 703, 420, 68],
      [1010, 788, 330, 116],
      [1568, 632, 280, 98],
    ],
  },
  {
    gate: [143, 266],
    door: [1475, 202],
    beacon: [1489, 79],
    torches: [
      [571, 219],
      [277, 525],
      [846, 531],
      [1342, 560],
    ],
    banks: [
      [277, 125, 225, 58],
      [564, 157, 360, 58],
      [1020, 165, 365, 71],
      [1375, 107, 385, 53],
      [28, 560, 230, 72],
      [1220, 699, 270, 66],
      [1580, 641, 318, 100],
    ],
  },
]

const { sin, cos, PI } = Math
const ice: Point[] = [
  [530, 157],
  [368, 427],
  [846, 176],
  [970, 291],
  [1422, 177],
  [1083, 544],
]
const furnaces: Point[] = [
  [396, 112],
  [479, 109],
  [576, 140],
  [930, 133],
  [995, 120],
]
const frac = (v: number) => v - Math.floor(v)
// Stable scatter. Never call Math.random() in draw, even when animations pause.
const noise = (i: number) => frac(sin(i * 193.0743 + 0.0762) * 7236.37)
const dust = Array.from({ length: 124 }, (_, i) => ({
  u: noise(i),
  v: noise(i + 151),
  depth: noise(i + 302),
  phase: noise(i + 453) * 2 * PI,
}))

// All gradients and soft edges are rasterized once at a small size.
function texture(w: number, h: number, paint: (c: Ctx) => void) {
  const tile = document.createElement('canvas')
  tile.width = w
  tile.height = h
  paint(tile.getContext('2d')!)
  return tile
}

function plume(red: number, green: number, blue: number, core = false) {
  return texture(80, 80, c => {
    const g = c.createRadialGradient(40, 40, 0, 40, 40, 40)
    const rgb = red + ',' + green + ',' + blue
    g.addColorStop(0, core ? '#fffcec' : 'rgb(' + rgb + ')')
    g.addColorStop(0.13, 'rgba(' + rgb + ',.81)')
    g.addColorStop(0.4, 'rgba(' + rgb + ',.34)')
    g.addColorStop(0.72, 'rgba(' + rgb + ',.069)')
    g.addColorStop(1, 'rgba(' + rgb + ',0)')
    c.fillStyle = g
    c.fillRect(0, 0, 80, 80)
  })
}

function fog() {
  const haze = plume(208, 221, 229)
  return texture(324, 76, c => {
    for (let i = 0; i < 104; i++) {
      const row = i / 104
      const scale = sin(row * PI)
      const w = (54 + noise(i) * 132) * scale
      const h = (12 + noise(54 + i) * 41) * scale
      const y = 39 + 7 * sin(row * 11) + 10 * (noise(157 + i) - 0.5)
      c.globalAlpha = 0.05 + noise(301 + i) * 0.095
      c.drawImage(haze, row * 324 - w / 2, y - h / 2, w, h)
    }
  })
}

function shaft(color: string, lean: number, rising = false) {
  return texture(96, 128, c => {
    if (rising) {
      c.translate(0, 128)
      c.scale(1, -1)
    }
    const beam = c.createLinearGradient(0, 0, 0, 128)
    beam.addColorStop(0, color + '00')
    beam.addColorStop(0.13, color)
    beam.addColorStop(0.53, color + '66')
    beam.addColorStop(1, color + '00')
    c.fillStyle = beam
    for (let i = 0; i < 32; i++) {
      // Overlapping wisps give the edge a natural penumbra.
      const offset = (noise(i) - 0.5) * 25
      const x = 48 - lean + offset
      const end = 48 + lean + offset * 1.65
      c.globalAlpha = 0.04 + 0.08 * noise(i + 104)
      c.beginPath()
      c.moveTo(x, 0)
      c.lineTo(x + 2, 0)
      c.lineTo(end + 4, 128)
      c.lineTo(end - 4, 128)
      c.fill()
    }
  })
}

function glow(c: Ctx, source: HTMLCanvasElement, x: number, y: number, w: number, h: number, alpha: number) {
  c.globalAlpha = alpha
  c.drawImage(source, x - w / 2, y - h / 2, w, h)
}

// A loose group crosses the valley in the distance. Each bird glides between
// strokes, the wing tips lag behind the wrists and the body rocks vertically.
function ravens(c: Ctx, t: number, level: number) {
  const p = frac(t / 36 + 0.42)
  if (p > 0.84) return
  const x = 205 + 1420 * p
  const y = 113 + 22 * sin(p * 18) + 9 * cos(p * 29)
  c.fillStyle = level === 1 ? '#142331' : '#1a1b1e'
  c.globalAlpha = 0.78 * Math.min(1, p * 9, (0.84 - p) * 9)
  c.beginPath()
  for (let i = 0; i < 6; i++) {
    const b = dust[i]
    const wing = t * (13 + b.u * 3) + b.phase
    const flap = Math.max(0, Math.min(1, 0.6 + sin(t * 1.8 + i)))
    const flex = flap * sin(wing)
    const tip = flap * sin(wing - 0.48)
    const size = 0.57 + 0.54 * b.depth
    const cx = x - 14 * i + 6 * sin(t * 0.81 + i)
    const cy = y + b.v * 35 - 17 + 7 * cos(t * 1.25 + 2 * i) - 1.3 * flex
    const wrist = cy - size * (2 + 3 * flex)
    const end = cy - size * (1 + 6 * tip)
    c.moveTo(cx - 3 * size, cy + 2.3 * size)
    c.lineTo(cx - size, cy)
    c.quadraticCurveTo(cx - 3 * size, wrist, cx - 8 * size, end + 0.5 * size)
    c.quadraticCurveTo(cx - 4 * size, wrist - 2.5 * size, cx, cy - 1.4 * size)
    c.quadraticCurveTo(cx + 2 * size, cy - 3 * size, cx + 3.5 * size, cy - 1.8 * size)
    c.lineTo(cx + 2 * size, cy - 1.1 * size)
    c.quadraticCurveTo(cx + 5 * size, wrist - 1.8 * size, cx + 7 * size, end)
    c.quadraticCurveTo(cx + 4 * size, wrist, cx + size, cy + 0.75 * size)
    c.lineTo(cx - size, cy + 2.6 * size)
    c.closePath()
  }
  c.fill()
}

export class Atmosphere {
  private readonly mist = fog()
  private readonly firelight = plume(254, 99, 15)
  private readonly flame = plume(255, 164, 47, true)
  private readonly gold = plume(255, 205, 91, true)
  private readonly crimson = plume(255, 16, 8)
  private readonly sparks = plume(255, 115, 21, true)
  private readonly snow = plume(227, 247, 255, true)
  private readonly sun = shaft('#ffe3a2', 21)
  private readonly sunWest = shaft('#ffbe73', -19)
  private readonly aurora = shaft('#46ffc6', 3, true)
  private readonly auroraEdge = shaft('#966eff', 5, true)

  draw(c: Ctx, level: number, t: number, reduced: boolean): void {
    const map = maps[level] ?? maps[0]
    c.save()
    if (!reduced) {
      for (let i = 0; i < map.banks.length; i++) {
        const [x, y, w, h] = map.banks[i]
        const drift = t * (0.11 + dust[i].depth * 0.11) + i * 5
        glow(
          c,
          this.mist,
          x + 47 * sin(drift),
          y + 5 * cos(drift * 0.92),
          w * (1 + 0.21 * cos(drift)),
          h * (1 + 0.11 * sin(drift * 2)),
          0.29 + 0.09 * cos(drift * 2),
        )
      }
      ravens(c, t, level)
      this.weather(c, t, level)
    }

    c.globalCompositeOperation = 'lighter'
    if (!reduced) this.sky(c, t, level)
    else t = 0
    if (level === 2) this.lava(c, t, reduced)
    for (let i = 0; i < map.torches.length; i++) {
      const [x, y] = map.torches[i]
      const wind = t + i * 17
      const f = sin(17 * wind) * 0.48 + cos(12 * wind) * 0.22 + sin(7 * wind) * 0.3
      const size = level === 2 || (level === 1 && i > 8) ? 1.42 : 1
      glow(c, this.firelight, x, y, 65 * size, 56 * size, 0.37 + 0.15 * f)
      glow(
        c,
        this.flame,
        x + 0.85 * cos(15 * wind),
        y - (5 + f) * size,
        9 * size,
        (24 + f * 13) * size,
        0.65 + 0.22 * f,
      )
      if (!reduced) this.embers(c, x, y - 3, t, 3, 26, 4, i * 3)
    }
    this.shrines(c, map, t, reduced)
    c.restore()
  }

  private sky(c: Ctx, t: number, level: number) {
    if (level === 1) {
      for (let i = 0; i < ice.length; i++) {
        const [x, y] = ice[i]
        const light = (0.5 + 0.5 * cos(t * 1.24 + i * 2.74)) ** 7
        glow(c, this.snow, x, y, 14, 35, 0.29 * light)
      }
      // Aurora curtains. Streaks move upward from the brightest painted edge.
      for (let i = 0; i < 27; i++) {
        const p = (i % 9) / 8
        const ribbon = Math.floor(i / 9)
        const x = (ribbon === 0 ? 321 : ribbon === 1 ? 602 : 818) + p * (ribbon === 2 ? 145 : 172)
        const y = ribbon === 0 ? 17 + p * 35 : ribbon === 1 ? -4 + 68 * p : 16 + 54 * sin(p * 3.47)
        const wave = t * 0.87 - p * 5 + i * 0.12
        const h = 74 + 18 * sin(wave)
        const violet = ribbon === 2 && p < 0.65
        glow(
          c,
          violet ? this.auroraEdge : this.aurora,
          x + 7 * sin(wave),
          y - h * 0.33 + 6 * cos(wave),
          55,
          h,
          (0.23 + 0.15 * cos(2 * wave)) * sin(p * PI),
        )
      }
      return
    }
    const west = level === 2
    const pulse = 0.5 + 0.5 * sin(t * 0.93)
    const x = west ? 937 : 798
    const y = west ? 18 : 32
    glow(c, this.gold, x, y + 8, 173, 68, 0.07 + 0.1 * pulse)
    for (let i = 0; i < 4; i++) {
      const fall = west ? -1 : 1
      const dx = fall * (i * 19 + 26 + 2 * sin(t * 0.35 + i))
      glow(
        c,
        west ? this.sunWest : this.sun,
        x + dx,
        y + 67,
        117 + i * 11,
        150,
        0.11 + 0.085 * sin(t * 0.74 + i * 0.79),
      )
    }
    if (west) {
      glow(c, this.firelight, 719, 43, 210, 200, 0.12 + 0.1 * pulse)
      glow(c, this.firelight, 697, 68, 87, 30, 0.32 - 0.2 * pulse)
      glow(c, this.firelight, 750, 42, 48, 37, 0.1 + 0.36 * pulse)
    } else {
      glow(c, this.gold, 1135, 23, 55, 37, 0.1 + 0.2 * pulse)
      glow(c, this.gold, 1146, 55, 37, 17, 0.18 - 0.14 * pulse)
    }
  }

  private shrines(c: Ctx, map: MapLights, t: number, reduced: boolean) {
    const [x, y] = map.gate
    const [dx, dy] = map.door
    const [bx, by] = map.beacon
    const pulse = 0.5 + 0.5 * sin(t * 2.9)
    glow(c, this.crimson, x + 13, y, 157, 62, 0.31 + 0.21 * pulse)
    glow(c, this.crimson, x, y - 32, 63, 130, 0.24 + 0.14 * pulse)
    glow(c, this.crimson, x, y - 8, 70, 52, 0.33 + 0.14 * cos(t * 5.23))
    glow(c, this.gold, dx, dy, 165, 124, 0.11 + 0.05 * sin(t * 2.05))
    glow(c, this.gold, dx, dy - 14, 37, 116, 0.23 + 0.1 * cos(t * 2.05))
    glow(c, this.flame, bx, by, 142, 169, 0.14 + 0.07 * cos(t * 2.3))
    glow(c, this.gold, bx + 2 * cos(t * 7), by - 15, 44, 106 + sin(t * 8) * 14, 0.31 + 0.16 * cos(t * 3.1))
    if (reduced) return
    // Red tongues coil into the entrance while streaks of gold lift straight up.
    for (let i = 0; i < 9; i++) {
      const v = frac(t * 0.36 + i / 9)
      const xx = x + sin(i * 5.4 + t * 1.25) * (12 - 6 * v)
      glow(c, this.crimson, xx, y - 79 * v, 4 + 12 * (1 - v), 50, 0.41 * sin(PI * v))
      const q = frac(0.41 * t + dust[i].u)
      glow(
        c,
        this.gold,
        dx + 36 * (dust[i].v - 0.5),
        dy - 49 * q,
        4,
        25 + dust[i].depth * 39,
        0.31 * sin(q * PI),
      )
    }
    this.embers(c, x, y, t, 19, 92, 23, 32)
    this.embers(c, dx, dy + 8, t, 12, 72, 32, 14, this.gold)
    this.embers(c, bx, by - 4, t, 14, 86, 28, 52, this.gold)
  }

  private embers(
    c: Ctx,
    x: number,
    y: number,
    t: number,
    count: number,
    travel: number,
    spread: number,
    from: number,
    tile = this.sparks,
  ) {
    for (let i = from; i < from + count; i++) {
      const b = dust[i]
      const p = frac(b.u + (t * (28 + b.depth * 42)) / travel)
      const px = x + spread * ((b.v * 2 - 1) * (0.55 + p) + 0.43 * sin(b.phase + p * 7))
      const s = 3.2 + 5.2 * b.depth
      glow(c, tile, px, y - p * travel, s, s * 1.56, 0.93 * (1 - p) * (0.8 + 0.2 * cos(t * 7 + b.phase)))
    }
  }

  private lava(c: Ctx, t: number, reduced: boolean) {
    glow(c, this.firelight, 1541, 537, 168, 223, 0.14 + 0.11 * sin(2 * t))
    glow(c, this.firelight, 80, 472, 169, 148, 0.14 + 0.095 * cos(2.4 * t))
    glow(c, this.firelight, 1513, 707, 333, 144, 0.17 + 0.097 * cos(1.7 * t))
    if (reduced) return
    for (let i = 0; i < furnaces.length; i++) {
      const [x, y] = furnaces[i]
      glow(c, this.firelight, x, y, 48, 36, 0.14 + 0.07 * cos(t * 2.65 + i) + 0.05 * sin(t * 6.42 + i * 4))
    }
    for (let i = 0; i < 18; i++) {
      const b = dust[i]
      const left = i < 6
      const p = frac(b.u + t * (0.54 + b.depth * 0.32))
      const x = (left ? 73 - 5 * p : 1524) + (left ? 15 : 44) * b.v
      const y = (left ? 447 : 504) + (left ? 133 : 185) * p * (0.36 + 0.64 * p)
      glow(c, this.flame, x, y, 4 + 5 * p, 26 + 54 * p, 0.43 * sin(PI * p))
    }
    this.embers(c, 1537, 720, t, 16, 225, 100, 34)
    this.embers(c, 80, 610, t, 11, 218, 66, 83)
  }

  private weather(c: Ctx, t: number, level: number) {
    if (level === 1) {
      for (const b of dust) {
        const z = b.depth * b.depth
        const x = frac(b.u + t * (0.007 + 0.01 * z)) * 1680 - 40 + sin(t * 1.48 + b.phase) * 16
        const y = frac(b.v + t * (0.029 + 0.056 * z)) * 930 - 15 + 8 * cos(t * 1.1 + b.phase)
        const size = 5 + z * 8
        glow(c, this.snow, x, y, size, size, 0.53 + 0.22 * sin(b.phase + t * 1.33))
      }
      return
    }
    const hot = level === 2
    const count = hot ? 83 : 39
    for (let i = 0; i < count; i++) {
      const b = dust[i]
      const height = frac(b.v + t * (0.029 + 0.068 * b.depth))
      const x = b.u * 1620 - 10 + 26 * sin(t * 0.8 + b.phase) + height * 75
      const y = 911 - 885 * height
      const size = 4 + 7.5 * b.depth
      glow(c, this.sparks, x, y, size, size * 1.36, sin(height * PI) * (0.62 + 0.29 * cos(t * 5 + b.phase)))
    }
    if (hot) return
    // Tumble a few copper leaves over the lower scarp.
    c.fillStyle = '#d47529'
    for (let i = 0; i < 13; i++) {
      const b = dust[i + 70]
      const p = frac(b.v + t * (0.07 + b.depth * 0.07))
      const x = b.u * 1600 - 90 + p * 208 + 19 * cos(b.phase + t * 2.1)
      const y = 565 + p * 330 + 27 * cos(b.phase + t * 2.45)
      const fold = 0.5 + 0.5 * sin(b.phase + t * 5)
      c.globalAlpha = sin(p * PI) * (0.36 + 0.38 * fold)
      c.beginPath()
      c.ellipse(x, y, 2 + b.depth * 3, 0.46 + fold * 1.37, b.phase + t * 2.45, 0, 2 * PI)
      c.fill()
    }
  }
}
