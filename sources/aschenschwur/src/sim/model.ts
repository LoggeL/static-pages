import type { Point } from '../data/maps'
import type { TowerId, Aim, SpellId } from '../data/arsenal'
import type { Kind } from '../data/bestiary'
import type { Profile } from '../data/progression'
import type { Wave } from './waves'
import type { Offering } from './court'

export interface Unit extends Point {
  id: number
  kind: Kind
  boss: boolean
  elite: boolean
  phase: number
  walk: number
  distance: number
  angle: number
  age: number
  hp: number
  max: number
  shield: number
  move: number
  gold: number
  loss: number
  size: number
  seed: number
  timer: number
  cast: number
  heat: number
  haste: number
  hide: number
  flipped: boolean
  frozen: number
  slow: number
  chill: number
  burn: number
  ember: number
  venom: number
  toxic: number
  corrosion: number
  tear: number
  bleed: number
  shred: number
  doom: number
  vulnerable: number
  stagger: number
  combo: number
  flash: number
  burntBy: number
  poisonedBy: number
  tornBy: number
  infection: boolean
  credit: boolean
}
export type Branch = 'a' | 'b' | ''
export interface Tower extends Point {
  id: number
  kind: TowerId
  site: number
  rank: number
  branch: Branch
  spent: number
  refundable: number
  kills: number
  dmg: number
  target: Aim
  shots: number
  timer: number
  stun: number
  muzzle: number
  face: number
}
export interface Missile extends Point {
  target: number
  time: number
  turret: number
  kind: TowerId
  branch: Branch
  shot: number
  hit: number
  crit: boolean
  splash: number
  jump: number
  previous: number[]
  rank: number
}
export type Mode = 'ready' | 'combat' | 'choice' | 'lost'
export interface Run {
  id: number
  seed: number
  rng: number
  region: number
  kit: Profile['kit']
  mode: Mode
  wave: number
  cleared: number
  cursor: number
  plan: Wave
  clock: number
  time: number
  relics: string[]
  offer: string[]
  rerolls: number
  gold: number
  health: number
  max: number
  souls: number
  focus: number
  towers: Tower[]
  units: Unit[]
  missiles: Missile[]
  cooldown: Partial<Record<SpellId, number>>
  ward: number
  haste: number
  blizzard: number
  blocks: number
  revives: number
  parryLock: number
  serial: number
  kills: number
  parries: number
  spells: number
  combos: number
  leaks: number
  bossKills: number
  waveLoss: number
  lastLeak: Kind | null
  damage: number
  byTower: Partial<Record<TowerId, number>>
  defeated: Kind[]
  gain: number
  feats: string[]
  retreat: boolean
  record: boolean
  streak: number
  bonus: number
  winterCast?: boolean
  offering?: Offering
  embers?: number
}
export type GameEvent =
  | { type: 'sound'; cue: string; x: number }
  | { type: 'effect'; what: 'impact' | 'cast'; key: string; x: number; y: number; r: number }
  | {
      type: 'shot'
      key: string
      x: number
      y: number
      tx: number
      ty: number
      duration: number
      rank: number
      tower?: number
      follow?: Unit
    }
  | { type: 'text'; x: number; y: number; txt: string; color: string; big: boolean; isNumber: boolean }
  | { type: 'notice'; title: string; detail?: string; kind?: 'gold' | 'red' | 'blue' }
  | { type: 'transition' }
  | { type: 'embers'; amount: number }
export type Sink = (e: GameEvent) => void
export const TICK = 1 / 30
export const TELEGRAPH = 2.65
export const rng = (s: Run) => {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0
  return s.rng / 4294967296
}
export const unitMid = (u: Unit) => ({ x: u.x, y: u.y - u.size * 0.44 })
