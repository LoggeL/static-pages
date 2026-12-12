import type { Painter, Pose } from '../actors/contract'
import { pilgrim, hound, guard } from '../actors/pilgrims'
import { wraith, acolyte, brood } from '../actors/mist'
import { warden, leech, charger } from '../actors/order'
import { colossus, oracle, reaper, archon } from '../actors/abyss'
import { bell } from '../actors/bell'
import { widow } from '../actors/widow'
import { stag } from '../actors/stag'
import { furnace } from '../actors/furnace'
import { serpent } from '../actors/serpent'
import { saint } from '../actors/saint'
import { isBoss, type Kind } from '../data/bestiary'
import { clamp } from '../data/maps'
import { type Unit, TELEGRAPH } from '../sim/model'

const painters: Record<Kind, Painter> = {
  pilgrim,
  hound,
  guard,
  wraith,
  acolyte,
  brood,
  warden,
  leech,
  charger,
  colossus,
  oracle,
  reaper,
  archon,
  bell,
  widow,
  stag,
  furnace,
  serpent,
  saint,
}
const strides: Partial<Record<Kind, number>> = {
  pilgrim: 62,
  hound: 85,
  guard: 54,
  brood: 41,
  charger: 99,
  warden: 65,
  colossus: 75,
  bell: 92,
  widow: 39,
  stag: 125,
  furnace: 90,
}
type C = CanvasRenderingContext2D
const TAU = Math.PI * 2
const steps = 20
// Keep a rolling cache of small, phase-specific walk frames. Abilities,
// frost, shields and bosses use the articulated drawing directly.
const frames = new Map<string, HTMLCanvasElement>()
function cached(c: C, id: Kind, p: Pose, local: number) {
  const frame = Math.floor(steps * ((p.stride / TAU) % 1))
  const key = id + ':' + p.phase + ':' + frame
  let pic = frames.get(key)
  if (!pic) {
    if (frames.size >= 210) frames.delete(frames.keys().next().value!)
    pic = document.createElement('canvas')
    pic.width = 232
    pic.height = 198
    const a = pic.getContext('2d')!
    a.translate(116, 181)
    a.scale(1.45, 1.45)
    painters[id](a, {
      ...p,
      t: (frame / steps) * TAU,
      stride: (frame / steps) * TAU,
      seed: 0.39,
      health: 1,
      hurt: 0,
    })
    frames.set(key, pic)
  }
  c.drawImage(pic, -80, -181 / 1.45, 160, 198 / 1.45)
  if (local > 0) {
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha = clamp((local / 0.15) * 0.6, 0, 0.65)
    c.drawImage(pic, -80, -181 / 1.45, 160, 198 / 1.45)
  }
}
export function creature(c: C, u: Unit, time: number) {
  const x = u.x,
    y = u.y
  const p: Pose = {
    t: time + u.seed * 5,
    seed: u.seed,
    stride: (u.walk / (strides[u.kind] || 83)) * TAU + u.seed * TAU,
    walk: u.frozen || u.stagger ? 0 : 1,
    cast: u.boss
      ? u.cast
        ? clamp(1 - u.cast / TELEGRAPH, 0, 1)
        : 0
      : u.kind === 'warden'
        ? clamp(u.shield / (u.max * 0.35), 0, 1)
        : u.kind === 'charger'
          ? +!!u.haste
          : clamp(u.cast / 0.65, 0, 1),
    hurt: u.flash / 0.13,
    phase: u.phase,
    health: u.hp / u.max,
    detail: false,
  }
  c.save()
  c.translate(x, y)
  c.scale((u.size / 100) * (Math.cos(u.angle) < -0.09 ? -1 : 1), u.size / 100)
  if (u.hide) c.globalAlpha = 0.4
  if (
    !u.boss &&
    !u.hide &&
    !p.cast &&
    !u.frozen &&
    !u.stagger &&
    u.kind !== 'warden' &&
    u.kind !== 'leech' &&
    u.kind !== 'wraith' &&
    u.kind !== 'oracle'
  )
    cached(c, u.kind, p, u.flash)
  else painters[u.kind](c, p)
  c.restore()
}

export const portrait = (id: Kind, cls = '', phase = 1) =>
  '<canvas width="170" height="130" aria-hidden="true" data-foe="' +
  id +
  '" data-phase="' +
  phase +
  '" class="illustration ' +
  cls +
  '"></canvas>'
function drawPortrait(el: HTMLCanvasElement, time: number, live: boolean) {
  const id = el.dataset.foe as Kind
  if (!painters[id]) return
  const w = live ? 620 : 190,
    h = live ? 450 : 144
  if (el.width !== w) {
    el.width = w
    el.height = h
  }
  const c = el.getContext('2d')!
  c.clearRect(0, 0, w, h)
  c.save()
  const k = h / (isBoss(id) ? 138 : 129)
  c.translate(w * 0.5, h * (id === 'hound' ? 0.805 : 0.9))
  c.scale(k, k)
  c.save()
  c.scale(1, 0.21)
  const gradient = c.createRadialGradient(0, 0, 2, 0, 0, 55)
  gradient.addColorStop(0, '#000e')
  gradient.addColorStop(1, '#0000')
  c.fillStyle = gradient
  c.fillRect(-57, -57, 114, 114)
  c.restore()
  painters[id](c, {
    t: time,
    stride: time * 2.35,
    walk: 0,
    seed: 0.24,
    cast: id === 'warden' ? 1 : live ? Math.pow(0.5 - 0.5 * Math.cos(time * 1.28), 5) : 0.14,
    phase: Number(el.dataset.phase) || 1,
    hurt: 0,
    health: el.dataset.phase === '2' ? 0.25 : 1,
    detail: live,
  })
  c.restore()
}
export function portraits(root: ParentNode = document) {
  root
    .querySelectorAll<HTMLCanvasElement>('canvas[data-foe]')
    .forEach(el => drawPortrait(el, 1, el.classList.contains('live')))
}
export function portraitTick(el: HTMLCanvasElement, t: number) {
  drawPortrait(el, t, true)
}
