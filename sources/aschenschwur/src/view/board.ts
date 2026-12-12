import { type SpellId, type TowerId, spells, towers, elements } from '../data/arsenal'
import { clamp, W, H, inside, type Point } from '../data/maps'
import { type GameEvent, type Tower, type Unit, unitMid } from '../sim/model'
import type { Game } from '../sim/game'
import type { Options } from '../save'
import { art, variant, texture } from './assets'
import { creature } from './creatures'
import { Vfx } from './vfx'
import { Atmosphere } from './atmosphere'

export interface Cursor {
  site: number
  hover: number
  inspect: number
  build: TowerId | null
  spell: SpellId | null
  aim: Point | null
  pointer: boolean
}
export const emptyCursor = (): Cursor => ({
  site: -1,
  hover: -1,
  inspect: 0,
  build: null,
  spell: null,
  aim: null,
  pointer: false,
})
interface Text extends Point {
  age: number
  txt: string
  color: string
  big: boolean
  isNumber: boolean
}
const TAU = Math.PI * 2
type Pen = CanvasRenderingContext2D
const circle = (c: Pen, x: number, y: number, r: number, a = 1) => {
  c.beginPath()
  c.ellipse(x, y, r, r * a, 0, 0, TAU)
}
const gems = new Map<string, HTMLCanvasElement>()
function shine(c: Pen, x: number, y: number, rad: number, col: string, a = 1, ratio = 1) {
  let pic = gems.get(col)
  if (!pic) {
    pic = document.createElement('canvas')
    pic.width = pic.height = 128
    const g = pic.getContext('2d')!,
      grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    grad.addColorStop(0, col)
    grad.addColorStop(0.33, col + 'a0')
    grad.addColorStop(0.72, col + '31')
    grad.addColorStop(1, col + '00')
    g.fillStyle = grad
    g.fillRect(0, 0, 128, 128)
    gems.set(col, pic)
  }
  c.save()
  c.globalAlpha *= a
  c.drawImage(pic, x - rad, y - rad * ratio, rad * 2, rad * 2 * ratio)
  c.restore()
}
const shade = (c: Pen, x: number, y: number, w: number) =>
  shine(c, x + w * 0.12, y + 4, w * 0.87, '#030304', 0.95, 0.36)
const diamond = (c: Pen, x: number, y: number, w: number, h: number) => {
  c.beginPath()
  c.moveTo(x, y - h)
  c.lineTo(x + w, y)
  c.lineTo(x, y + h)
  c.lineTo(x - w, y)
  c.closePath()
}
export class Board {
  ctx: Pen
  canvas: HTMLCanvasElement
  cursor = emptyCursor()
  atmosphere = new Atmosphere()
  fx = new Vfx()
  floats: Text[] = []
  time = 0
  zoom = 1
  sx = 1
  sy = 1
  dx = 0
  dy = 0
  width = 0
  height = 0
  dpr = 1
  origin = { x: 0, y: 0 }
  center = { x: W / 2, y: H / 2 }
  scale = 1
  game: Game
  config: Options
  constructor(canvas: HTMLCanvasElement, game: Game, config: Options) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: true })!
    this.game = game
    this.config = config
    this.resize()
  }
  resize() {
    const b = this.canvas.getBoundingClientRect()
    this.width = Math.max(2, b.width)
    this.height = Math.max(2, b.height)
    this.origin = { x: b.x, y: b.y }
    this.dpr = Math.min(devicePixelRatio || 1, 2.35, Math.sqrt(4.5e6 / this.width / this.height))
    this.canvas.width = Math.round(this.width * this.dpr)
    this.canvas.height = Math.round(this.height * this.dpr)
    this.layout()
  }
  layout() {
    const w = this.width,
      h = this.height
    const bw = Math.min(w, h * 2.19),
      bh = Math.min(h, w / 1.485)
    this.sx = (bw / W) * this.zoom
    this.sy = (bh / H) * this.zoom
    this.scale = clamp(0.65 + 480 / bw, 0.96, 1.58)
    this.center.x = clamp(this.center.x, (bw * 0.5) / this.sx, W - (bw * 0.5) / this.sx)
    this.center.y = clamp(this.center.y, (bh * 0.5) / this.sy, H - (bh * 0.5) / this.sy)
    this.dx = w * 0.5 - this.center.x * this.sx
    this.dy = h * 0.5 - this.center.y * this.sy
  }
  magnify(value: number, origin: Point = { x: W / 2, y: H / 2 }) {
    const ratio = this.zoom / clamp(value, 1, 2.55)
    this.zoom = clamp(value, 1, 2.55)
    this.center.x = origin.x + (this.center.x - origin.x) * ratio
    this.center.y = origin.y + (this.center.y - origin.y) * ratio
    this.layout()
  }
  pan(x: number, y: number) {
    this.center.x -= x / this.sx
    this.center.y -= y / this.sy
    this.layout()
  }
  screen(q: Point) {
    return { x: this.origin.x + this.dx + q.x * this.sx, y: this.origin.y + this.dy + q.y * this.sy }
  }
  world(x: number, y: number) {
    return { x: (x - this.origin.x - this.dx) / this.sx, y: (y - this.origin.y - this.dy) / this.sy }
  }
  scaleAt(p: Point) {
    return this.scale * clamp(0.92 + p.y / 5500, 0.93, 1.072)
  }
  hit(p: Point) {
    let idx = -1,
      score = 1
    this.game.area.sites.forEach((s, i) => {
      const tower = this.game.towerAt(i)
      const unit = this.scaleAt(s)
      const w = tower ? 47 : 44,
        h = tower ? 82 : 36
      const extra = this.width < 650 ? 1.12 : 1
      const d =
        ((p.x - s.x) / (w * unit * extra)) ** 2 +
        ((p.y - s.y + (tower ? 50 : 5) * unit) / (h * unit * extra)) ** 2
      if (d < score) {
        score = d
        idx = i
      }
    })
    return idx
  }
  foe(p: Point) {
    const units = this.game.s.units
    for (let i = units.length - 1; i >= 0; i--) {
      const u = units[i]
      if (u.hp > 0 && inside(p, unitMid(u), u.size * 0.67 * Math.sqrt(this.scale))) return u
    }
  }
  towerGeom(t: Pick<Tower, 'kind' | 'x' | 'y' | 'rank' | 'face' | 'branch'>) {
    const chosen = variant(t.kind, t.branch)
    const a = texture(chosen.sheet).naturalWidth ? chosen : art[t.kind],
      w = 82 * this.scaleAt(t) * (1 + 0.045 * (t.rank - 1))
    const z = Math.min(w / a.base, (164 * this.scaleAt(t)) / a.rect[3]),
      face = t.kind === 'bow' || t.kind === 'mortar' ? -t.face : 1
    return {
      a,
      w,
      z,
      face,
      x: t.x + face * (a.nozzle[0] - a.anchor[0]) * z,
      y: t.y + (a.nozzle[1] - a.anchor[1]) * z,
    }
  }
  clear() {
    this.fx.clear()
    this.floats = []
    this.cursor = emptyCursor()
  }
  receive(e: GameEvent) {
    if (e.type === 'effect') this.fx[e.what](e.key, e.x, e.y, e.r)
    if (e.type === 'shot') {
      const tower = e.tower && this.game.towerBy(e.tower)
      const at = tower ? this.towerGeom(tower) : e
      this.fx.shot(e.key, at.x, at.y, e.tx, e.ty, e.duration, e.rank, e.follow)
    }
    if (e.type === 'text' && (!e.isNumber || this.config.numbers)) {
      if (e.isNumber && this.floats.length > 50) return
      const overlap = this.floats.find(
        o => o.isNumber && o.age < 0.09 && Math.abs(o.x - e.x) < 18 && Math.abs(o.y - e.y) < 18,
      )
      this.floats.push({ ...e, x: e.x + (overlap ? 22 : 0), y: e.y - (overlap ? 13 : 0), age: 0 })
    }
  }
  private ring(p: Point, r: number, color: string, opacity = 0.12) {
    const c = this.ctx
    c.save()
    c.translate(p.x, p.y)
    c.scale(1, 1 / 1.12)
    const fill = c.createRadialGradient(0, 0, 0, 0, 0, r)
    fill.addColorStop(0, color + '04')
    fill.addColorStop(0.88, color + '14')
    fill.addColorStop(1, color + '3e')
    c.fillStyle = fill
    c.strokeStyle = color
    c.lineWidth = 2
    circle(c, 0, 0, r)
    c.globalAlpha = opacity * 5
    c.fill()
    c.globalAlpha = 0.85
    c.stroke()
    c.setLineDash([2, 10])
    c.lineWidth = 2.5
    circle(c, 0, 0, r - 6)
    c.stroke()
    c.setLineDash([])
    c.fillStyle = color
    for (let i = 0; i < 8; i++) {
      c.rotate(TAU / 8)
      diamond(c, 0, r, 3, 7)
      c.fill()
    }
    c.restore()
  }
  private path() {
    const c = this.ctx,
      path = this.game.area.path
    c.save()
    c.lineJoin = 'round'
    c.lineCap = 'round'
    c.lineWidth = 3.1
    for (let i = 0; i < path.length - 50; i += 344) {
      const offset = this.config.reduced ? 80 : 30 + ((this.time * 44) % 227)
      const progress = i + offset
      if (progress > path.length - 56) continue
      const a = this.config.reduced ? 0.32 : Math.sin((Math.PI * (offset - 30)) / 227) * 0.66
      for (let j = 0; j < 3; j++) {
        const p = path.at(progress + j * 14)
        c.save()
        c.translate(p.x, p.y)
        c.rotate(p.angle)
        c.globalAlpha = (a * (j + 1)) / 3
        c.beginPath()
        c.moveTo(-5, -7)
        c.lineTo(3, 0)
        c.lineTo(-5, 7)
        c.lineWidth = 4.8
        c.strokeStyle = '#4e2a0a'
        c.stroke()
        c.lineWidth = 2.8
        c.strokeStyle = '#fff0b6'
        c.stroke()
        c.restore()
      }
    }
    c.restore()
  }
  private pad(p: Point, index: number) {
    const c = this.ctx,
      cur = this.cursor
    const active = cur.site === index || cur.hover === index
    const idle = this.game.s.mode === 'combat' && !cur.build && !active
    const f = this.config.reduced ? 0.5 : 0.5 + Math.cos(this.time * 2 + index * 0.47) * 0.5
    const size = this.scaleAt(p) * (active ? 1.12 : 1)
    c.save()
    c.translate(p.x, p.y)
    c.scale(size, size)
    if (idle) c.globalAlpha = 0.73
    shade(c, 0, 2, 85)
    if (active || cur.build) shine(c, 0, -1, 69, '#ffb840', active ? 0.88 : 0.51, 0.57)
    c.drawImage(texture('emblems'), 638, 796, 577, 282, -41, -16, 82, 40)
    c.save()
    c.globalCompositeOperation = 'lighter'
    shine(c, 0, -4, 34, '#c98e35', (active ? 0.53 : cur.build ? 0.4 : 0.11) + f * 0.1, 0.73)
    if (active || cur.build) {
      c.strokeStyle = active ? '#ffe6a4' : '#d69c47'
      c.lineWidth = 1.6
      circle(c, 0, -3, 34, 0.39)
      c.stroke()
    }
    c.restore()
    const Y = active ? -13 : -7
    if (active) {
      c.globalAlpha = 0.8
      const gradient = c.createLinearGradient(0, -54, 0, 3)
      gradient.addColorStop(0, '#ffce6800')
      gradient.addColorStop(1, '#ffbf4544')
      c.fillStyle = gradient
      c.fillRect(-21, -54, 42, 55)
      c.globalAlpha = 1
    }
    if (!cur.spell) {
      c.translate(0, Y)
      c.beginPath()
      for (let i = 0; i < 4; i++) {
        c.rotate(Math.PI / 2)
        c.lineTo(-2.55, -2.55)
        c.lineTo(-2.15, -11.6)
        c.lineTo(0, -13.7)
        c.lineTo(2.15, -11.6)
        c.lineTo(2.55, -2.55)
      }
      c.closePath()
      c.strokeStyle = '#1b1108'
      c.lineWidth = 2.3
      c.stroke()
      const sheen = c.createLinearGradient(0, -14, 0, 14)
      sheen.addColorStop(0, '#fffada')
      sheen.addColorStop(0.46, active ? '#ffffff' : '#ffe6a1')
      sheen.addColorStop(1, '#c18a37')
      c.fillStyle = sheen
      c.fill()
      if (!idle) shine(c, 0, 0, 11, '#ffd44e', 0.16 + 0.2 * f)
    }
    c.restore()
  }
  private tower(t: Tower, ghost = false) {
    const c = this.ctx,
      g = this.towerGeom(t),
      { a, z, w } = g
    const selected = t.site === this.cursor.site || t.site === this.cursor.hover || ghost
    c.save()
    c.translate(t.x, t.y)
    if (ghost) c.globalAlpha = 0.62
    shade(c, -2, 1, w * 1.25)
    if (selected) {
      shine(c, 0, 5, w, '#ffd279', 0.43, 0.41)
      c.lineWidth = 2
      c.strokeStyle = '#ffdd8f'
      circle(c, 0, 0, w * 0.63, 0.41)
      c.stroke()
    }
    c.save()
    c.scale(z * g.face, z)
    const [x, y, sw, sh] = a.rect
    c.drawImage(texture(a.sheet), x, y, sw, sh, x - a.anchor[0], y - a.anchor[1], sw, sh)
    c.restore()
    if (t.rank > 1) {
      c.save()
      c.globalCompositeOperation = 'lighter'
      shine(c, 0, -10, w * 0.84, a.accent, 0.052 * t.rank, 0.62)
      if (t.rank > 2) {
        c.strokeStyle = a.accent
        c.lineWidth = 1.7
        c.globalAlpha = 0.58
        c.setLineDash([22, 5, 4, 5])
        c.lineDashOffset = this.config.reduced ? 0 : this.time * 13
        circle(c, 0, -1, w * 0.541, 0.393)
        c.stroke()
      }
      c.restore()
    }
    if ((t.kind !== 'bow' && t.kind !== 'mortar') || t.muzzle > 0) {
      const l = this.config.reduced ? 0 : Math.sin((t.kind === 'fire' ? 11 : 3) * this.time + t.x)
      c.save()
      c.globalCompositeOperation = 'lighter'
      shine(
        c,
        g.x - t.x,
        g.y - t.y,
        (49 + l * 4) * this.scaleAt(t),
        a.accent,
        0.24 + l * 0.055 + t.muzzle * 1.8,
      )
      if (t.muzzle > 0) shine(c, g.x - t.x, g.y - t.y, 27, '#fff6b8', t.muzzle * 4)
      c.restore()
    }
    if (!ghost) {
      c.translate(0, w * 0.21)
      c.scale(this.scale, this.scale)
      const scale = 7.8
      for (let i = 0; i < t.rank; i++) {
        diamond(c, (i - (t.rank - 1) * 0.5) * scale, 0, 4.4, 6.1)
        c.strokeStyle = '#180e03'
        c.lineWidth = 2
        c.stroke()
        c.fillStyle = t.branch === 'b' ? '#adf5f5' : '#ffd57f'
        c.fill()
      }
      if (t.stun > 0) {
        c.strokeStyle = '#ffc69e'
        c.lineWidth = 3
        circle(c, 0, (-w * 0.9) / this.scale, 17)
        c.fillStyle = '#530d09dd'
        c.fill()
        c.stroke()
        c.fillStyle = '#fff'
        c.font = 'bold 17px sans-serif'
        c.textAlign = 'center'
        c.fillText(String(Math.ceil(t.stun)), 0, (-w * 0.9) / this.scale + 6)
      }
    }
    c.restore()
  }

  private foeMarker(u: Unit) {
    const c = this.ctx,
      scale = this.scale
    const focus = this.game.s.focus === u.id
    const hovered = this.cursor.inspect === u.id
    const x = u.x,
      y = u.y - u.size * (u.kind === 'hound' ? 0.83 : 1.04) - 9
    if (u.hp >= u.max && !focus && !hovered && !u.elite && !u.shield && !u.boss && !u.frozen) return
    c.save()
    c.translate(x, y)
    c.scale(Math.sqrt(scale), Math.sqrt(scale))
    const len = u.boss ? 89 : u.elite ? 56 : 42
    const color = u.boss ? '#f26659' : u.elite ? '#ffc869' : '#f55240'
    c.fillStyle = '#0a0706'
    c.fillRect(-len * 0.5 - 2, -3, len + 4, 8)
    c.fillStyle = '#5e251e'
    c.fillRect(-len * 0.5, -1, len, 4)
    c.fillStyle = color
    c.fillRect(-len * 0.5, -1, (len * u.hp) / u.max, 4)
    c.fillStyle = '#ffffff4f'
    c.fillRect(-len * 0.5, -1, (len * u.hp) / u.max, 1)
    if (u.shield > 0) {
      c.fillStyle = '#a5eaff'
      c.fillRect(-len * 0.5, -5, len * clamp(u.shield / (0.35 * u.max), 0, 1), 3)
    }
    if (focus || hovered) {
      diamond(c, 0, -18, 6, 9)
      c.lineWidth = 2
      c.strokeStyle = '#17120a'
      c.stroke()
      c.fillStyle = focus ? '#ffcd56' : '#fffde5'
      c.fill()
    }
    if (u.elite || u.boss) {
      c.strokeStyle = '#20120a'
      c.lineWidth = 2
      for (const n of [-1, 1]) {
        diamond(c, n * (len * 0.5 + 3), 1, 4, 6)
        c.stroke()
        c.fillStyle = '#ffcb73'
        c.fill()
      }
    }
    const marks = []
    if (u.slow || u.frozen) marks.push('#8adeff')
    if (u.burn) marks.push('#ff8c43')
    if (u.venom) marks.push('#a0dc43')
    if (u.doom) marks.push('#ff3d8d')
    if (u.tear) marks.push('#cf4057')
    marks.forEach((v, i) => {
      diamond(c, 9 * (i - (marks.length - 1) * 0.5), 9, 3.8, 4.5)
      c.fillStyle = v
      c.strokeStyle = '#211907'
      c.lineWidth = 2
      c.stroke()
      c.fill()
    })
    c.restore()
  }
  private drawFoe(u: Unit) {
    const c = this.ctx,
      p = unitMid(u)
    c.save()
    shade(c, u.x, u.y, u.size * 0.67)
    if (u.boss || u.elite || u.id === this.game.s.focus) {
      c.lineWidth = 1.7
      c.strokeStyle = u.id === this.game.s.focus ? '#ffde87' : u.boss ? '#dd5033' : '#dc8b37'
      circle(c, u.x, u.y - 1, u.size * 0.5, 0.36)
      c.stroke()
    }
    if (u.kind === 'archon' || (u.cast > 0 && u.boss)) {
      const size = u.kind === 'archon' ? 205 : clamp((2.65 - u.cast) * 84, 20, 225)
      c.strokeStyle = '#ff5944af'
      c.fillStyle = '#b722161c'
      c.lineWidth = 1.9
      circle(c, u.x, u.y, size, 0.7)
      c.fill()
      c.stroke()
    }
    if (u.elite) shine(c, p.x, p.y, u.size * 0.8, '#ffc347', 0.22)
    if (u.boss) shine(c, p.x, p.y, u.size, '#d32718', 0.19 + u.cast * 0.047)
    const mult = Math.sqrt(this.scale)
    c.translate(u.x, u.y)
    c.scale(mult, mult)
    c.translate(-u.x, -u.y)
    creature(c, u, this.time)
    c.restore()
    if (u.burn || u.frozen || u.venom || u.doom || u.shield) {
      const col = u.frozen
        ? '#86eaff'
        : u.doom
          ? '#ff125b'
          : u.burn
            ? '#fb6720'
            : u.venom
              ? '#8bdf3f'
              : '#9ddbff'
      c.save()
      c.globalCompositeOperation = 'lighter'
      shine(c, p.x, p.y, u.size * 0.63, col, u.frozen ? 0.7 : 0.3, 1.15)
      if (u.frozen || u.shield > 0) {
        c.globalAlpha = 0.72
        c.strokeStyle = col
        c.lineWidth = 1.75
        circle(c, p.x, p.y, u.size * 0.55, 1.13)
        c.stroke()
      }
      if (u.burn && !this.config.reduced) {
        for (let i = 0; i < 5; i++) {
          const offset = (i * 0.39 + this.time * 1.6) % 1
          shine(
            c,
            u.x + Math.sin(i * 12 + this.time) * u.size * 0.32,
            u.y - offset * u.size * 0.75,
            8,
            col,
            1 - offset,
            1.4,
          )
        }
      }
      c.restore()
    }
  }
  private drawText(dt: number) {
    const c = this.ctx
    if (!this.floats.length) return
    c.save()
    c.textAlign = 'center'
    c.lineJoin = 'round'
    for (const o of this.floats) {
      o.age += dt
      const dur = o.big ? 0.98 : 0.64,
        ratio = o.age / dur
      if (ratio > 1) continue
      const size = (o.big ? 22 : 17) * Math.pow(this.scale, 1.3) * (1 + Math.max(0, 0.15 - o.age) * 1.5)
      const y = o.y - (this.config.reduced ? 13 : 10 + 42 * Math.sqrt(ratio))
      c.globalAlpha = clamp(2.4 * (1 - ratio), 0, 1)
      c.lineWidth = size * 0.156
      c.strokeStyle = '#090806e8'
      c.fillStyle = o.color
      c.font = '700 ' + size + 'px "Source Sans 3 Variable",sans-serif'
      c.strokeText(o.txt, o.x, y)
      c.fillText(o.txt, o.x, y)
    }
    c.restore()
    this.floats = this.floats.filter(o => o.age < (o.big ? 0.98 : 0.64))
  }
  render(dt: number, worldDt: number) {
    const g = this.game,
      s = g.s,
      c = this.ctx,
      cur = this.cursor,
      d = this.dpr
    this.time += dt
    const bg = texture(g.area.file)
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, this.canvas.width, this.canvas.height)
    if (!bg.complete || !bg.naturalWidth) return
    c.setTransform(this.sx * d, 0, 0, this.sy * d, this.dx * d, this.dy * d)
    c.imageSmoothingEnabled = true
    c.drawImage(bg, 0, 0, W, H)
    this.atmosphere.draw(c, s.region, this.time, this.config.reduced)
    if (s.plan.omen && s.mode === 'combat') {
      c.fillStyle = {
        rain: '#4075a925',
        ash: '#d26a3319',
        iron: '#6445781c',
        gale: '#6bb4bb18',
        blood: '#ff240b18',
        echo: '#21164335',
      }[s.plan.omen]
      c.fillRect(0, 0, W, H)
    }
    if (s.blizzard > 0) {
      c.fillStyle = '#7adaff25'
      c.fillRect(0, 0, W, H)
    }
    if (s.mode === 'ready') this.path()
    if (s.ward > 0) this.ring(g.area.path.at(g.area.path.length), 120, '#ffe87e')
    const site = cur.site >= 0 ? cur.site : cur.hover
    const tower = g.towerAt(site)
    if (!cur.spell && tower) this.ring(tower, g.range(tower.kind, tower.rank, tower.branch), '#f8de93')
    else if (!cur.spell && site >= 0 && cur.build)
      this.ring(g.area.sites[site], g.range(cur.build), elements[towers[cur.build].element].color)
    const draw: (Tower | Unit)[] = [...s.towers, ...s.units.filter(u => u.hp > 0)]
    g.area.sites.forEach((p, i) => {
      if (g.towerAt(i)) return
      if (cur.build && site === i) {
        this.tower({ ...p, kind: cur.build, rank: 1, site: i, face: -1, muzzle: 0, stun: 0 } as Tower, true)
      } else this.pad(p, i)
    })
    draw.sort((a, b) => a.y - b.y)
    for (const obj of draw) {
      if ('rank' in obj) this.tower(obj)
      else this.drawFoe(obj)
    }
    this.fx.draw(c, worldDt, this.config.reduced)
    for (const u of s.units) if (u.hp > 0) this.foeMarker(u)
    if (cur.spell && cur.aim) {
      const spell = spells[cur.spell]
      this.ring(cur.aim, spell.radius, spell.hue, 0.17)
      c.save()
      c.fillStyle = spell.hue
      diamond(c, cur.aim.x, cur.aim.y, 5, 10)
      c.fill()
      c.restore()
    }
    this.drawText(worldDt)
  }
}
