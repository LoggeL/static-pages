import { spells, towers, type TowerId } from '../data/arsenal'
import { bossOfWave, foes, isBoss } from '../data/bestiary'
import { clamp, inside, type Point, type Region } from '../data/maps'
import { resistance, relentless, type Game } from './game'
import type { Branch, Tower, Unit } from './model'

// All three orders act through the same buttons as a player. In particular,
// no future spawn rolls, parries, sales, focus changes or shrine purchases.
export type Doctrine = 'balance' | 'siege' | 'frost'
const doctrine: Record<Doctrine, Record<TowerId, number>> = {
  balance: { bow: 1, fire: 1.07, frost: 1.04, storm: 1.13, sun: 1, plague: 1.06, bell: 1, mortar: 1.18 },
  siege: { bow: 1.27, fire: 0.85, frost: 0.97, storm: 1.53, sun: 1, plague: 1.25, bell: 0.7, mortar: 1.53 },
  frost: { bow: 0.74, fire: 1.11, frost: 1.72, storm: 1, sun: 0.86, plague: 0.81, bell: 1.41, mortar: 1.18 },
}
const partners: Partial<Record<TowerId, TowerId>> = {
  fire: 'frost',
  frost: 'fire',
  storm: 'plague',
  plague: 'storm',
  mortar: 'sun',
  sun: 'mortar',
}

// A bend often gives a short-range tower more shots than a long straight.
// Sample the real centre line once per map. Sites near the entrance deliver
// their damage earlier and may get a second volley after a knockback.
const roads = new WeakMap<Region, Point[]>()
function road(area: Region) {
  let track = roads.get(area)
  if (!track) {
    track = Array.from({ length: 112 }, (_, i) => area.path.at(((i + 0.5) * area.path.length) / 112))
    roads.set(area, track)
  }
  return track
}
function position(g: Game, k: TowerId, site: number, rank: number, branch: Branch) {
  const pos = g.area.sites[site],
    radius = g.range(k, rank, branch),
    track = road(g.area)
  let length = 0
  for (let i = 0; i < track.length; i++) {
    if (inside(pos, track[i], radius)) length += 1.18 - (0.36 * i) / track.length
  }
  let aura = 0,
    pair = 0
  for (const t of g.s.towers) {
    if (t.site === site) continue
    if (k === 'sun' && t.kind !== 'sun' && inside(pos, t, branch === 'a' ? 280 : 230))
      aura += (0.08 + 0.03 * t.rank) * (1 - g.aura(t) / 0.28)
    if (t.kind === 'sun' && inside(pos, t, t.branch === 'a' ? 280 : 230))
      aura = Math.max(aura, t.branch === 'a' ? 0.28 : 0.16)
    if (t.kind === partners[k] && inside(pos, t, radius + g.range(t.kind, t.rank, t.branch)))
      pair = 0.14 * Math.sqrt(g.b.synergy)
  }
  return Math.sqrt(length / towers[k].range) * (1 + aura + pair)
}
function specialization(g: Game, k: TowerId, style: Doctrine): Branch {
  if (!g.p.levels['path-' + k]) return 'a'
  switch (k) {
    case 'mortar':
      return style === 'siege' || g.s.plan.groups.some(({ kind }) => kind === 'warden' || kind === 'oracle')
        ? 'b'
        : 'a'
    case 'frost':
      return style === 'siege' || g.s.towers.some(t => t.kind === k && t.branch === 'a') ? 'b' : 'a'
    case 'bow':
      return style !== 'frost' ? 'b' : 'a'
    case 'storm':
      return style === 'siege' || g.s.wave % 5 === 0 ? 'b' : 'a'
    case 'sun':
      return style === 'siege' && g.s.towers.some(t => t.kind === k && t.branch === 'a') ? 'b' : 'a'
    case 'plague':
      return style !== 'frost' ? 'b' : 'a'
    case 'fire':
      return style === 'siege' ? 'b' : 'a'
    case 'bell':
      return style === 'siege' ? 'b' : 'a'
  }
}

// Weight resistances by travel speed and health. The boss matters
// more than its escort. The plan includes the current wave's omen.
function matchUp(g: Game, k: TowerId, style: Doctrine, path: Branch = '') {
  const element = towers[k].element
  let sum = 0,
    weight = 0
  for (const { kind, count, elite } of g.s.plan.groups) {
    const target = { kind, phase: 1, flipped: false, shred: k === 'mortar' ? 4 : 0 }
    const raw = resistance(target, element, g.s) / 100
    const resist = raw > 0 ? Math.max(0, raw - g.b.pierce - Number(k === 'storm' && path === 'b')) : raw
    const amount = (count + elite * 1.45) * foes[kind].hp * (isBoss(kind) ? 1.4 : foes[kind].move / 80)
    sum += resist * amount
    weight += amount
  }
  // The ice tower still slows resistant enemies. During a siege it pays
  // to specialize in what hurts the next boss the most.
  const bias = style === 'siege' && g.s.wave % 5 === 0 ? 1.16 : k === 'frost' && sum > 0 ? 0.42 : 0.78
  const counter = Math.max(0.35, 1 - bias * (sum / (weight || 1)))
  const blood = k === 'plague' && g.s.plan.omen === 'blood' ? 1.2 : 1
  return counter * blood * Math.sqrt(g.b[element])
}

interface Purchase {
  site: number
  tower?: Tower
  kind: TowerId
  branch: Branch
  price: number
  score: number
}
export function stewardBuild(g: Game, style: Doctrine): boolean {
  const s = g.s
  if (s.mode !== 'ready' || !s.gold) return false
  const offers: Purchase[] = []
  for (const kind of s.kit.towers) {
    const copies = s.towers.filter(t => t.kind === kind).length
    const diversity = 1 / (1 + copies * (kind === 'sun' ? 0.57 : style === 'balance' ? 0.36 : 0.24))
    const branch = specialization(g, kind, style)
    const normal = matchUp(g, kind, style)
    const bolt = kind === 'storm' ? matchUp(g, kind, style, 'b') : normal
    for (let site = 0; site < g.area.sites.length; site++) {
      const t = g.towerAt(site)
      if (t && (t.kind !== kind || t.rank >= g.rankLimit)) continue
      const rank = (t?.rank || 0) + 1
      const path = rank < 3 ? '' : t?.branch || branch
      const price = g.cost(kind, rank)
      // Filling the first few bends usually wins over improving one turret.
      // Rank III then opens a path. High ranks become attractive on a full map.
      const crowded = s.towers.length >= (style === 'balance' ? 4 : 3)
      const factor = t
        ? ([0, 0, 0.8, 1.01, 0.64, 0.56][rank] * (crowded ? 1 : 0.69) * g.b.build) / g.b.upgrade
        : diversity
      const score =
        doctrine[style][kind] * (path === 'b' ? bolt : normal) * factor * position(g, kind, site, rank, path)
      offers.push({ site, tower: t, kind, branch: path, price, score })
    }
  }
  offers.sort((a, b) => b.score - a.score)
  const best = offers.find(o => o.price <= s.gold && o.score > 0)
  if (!best) return false
  // Save for a worthwhile specialization instead of buying a marginal
  // tower with the last coins. An empty field always needs a first tower.
  if (
    s.wave % 5 &&
    s.towers.length >= 3 &&
    best.score < 0.82 * offers[0].score &&
    offers[0].price - s.gold < 95
  )
    return false
  return best.tower ? g.upgrade(best.tower, best.branch) : g.build(best.site, best.kind)
}

type AreaSpell = 'curse' | 'freeze' | 'meteor' | 'void'
interface CastTarget {
  unit: Unit
  danger: number
  support: number
  progress: number
  protected: boolean
}
function target(g: Game, u: Unit): CastTarget {
  const length = g.area.path.length
  const progress = u.distance / length
  const speed =
    (relentless(u) ? Math.max(100, u.move) : u.move) * (u.haste > 0 ? (u.kind === 'charger' ? 2.2 : 1.55) : 1)
  const jump = u.kind === 'reaper' && u.timer < 0.9 ? 122 : 0
  const time = Math.max(0, length - u.distance - jump) / speed + Math.max(u.frozen, u.stagger)
  const danger = time <= 0.93 ? 3 : time < 2.35 ? 2 : progress > 0.7 ? 1 : 0
  const support = g.s.towers.reduce(
    (n, t) => n + (t.stun <= 0 && inside(t, u, g.range(t.kind, t.rank, t.branch)) ? t.rank : 0),
    0,
  )
  return { unit: u, danger, support, progress, protected: u.boss && u.timer === -1 && u.cast > 0 }
}

function aim(g: Game, id: AreaSpell, field: CastTarget[], style: Doctrine) {
  const weights = field.map(({ unit: u, danger, progress, support, protected: guarded }) => {
    if (guarded || (id === 'freeze' && (relentless(u) || u.frozen > 0.5 || u.stagger > 0.5))) return 0
    if (id === 'curse' && u.doom > 2) return 0
    let value = u.boss ? (style === 'siege' ? 7 : 5) : u.elite ? 1.75 : 1
    value *= 0.84 + 0.4 * progress + danger * danger * 0.48
    if (id === 'freeze' || id === 'curse') {
      if (!support && !danger) return 0
      value *= 1 + 0.08 * Math.min(7, support)
    }
    if (id === 'void' && progress < 0.13) return 0
    if (id === 'meteor') {
      value *= 1 - resistance(u, 'fire', g.s) / 135
      if (u.frozen || u.slow) value += 0.45
    }
    if (id === 'freeze' && u.burn) value += 0.3
    return value
  })
  let best: Unit | undefined,
    top = 0
  for (const { unit } of field) {
    let score = 0
    for (let i = 0; i < field.length; i++)
      if (weights[i] && inside(unit, field[i].unit, spells[id].radius)) score += weights[i]
    if (score > top) {
      top = score
      best = unit
    }
  }
  const threshold = style === 'frost' && (id === 'freeze' || id === 'void') ? 3.05 : 3.6
  return top >= threshold ? best : undefined
}

export function stewardCast(g: Game, style: Doctrine): boolean {
  const s = g.s
  if (s.mode !== 'combat') return false
  const ready = s.kit.spells.filter(id => !s.cooldown[id])
  if (!ready.length) return false
  const field = s.units.filter(u => u.hp > 0).map(u => target(g, u))
  const boss = field.find(v => v.unit.boss)
  const attack =
    boss && boss.unit.cast > 0 && boss.unit.cast < 0.85 && ['furnace', 'saint'].includes(boss.unit.kind)
  const breach = field.some(v => v.danger === 3)
  const stunned = s.towers.filter(t => t.stun > 1).length
  if (
    ready.includes('ward') &&
    !s.ward &&
    (attack || (breach && !s.blocks) || (boss && boss.progress < 0.31 && stunned >= 2))
  )
    return g.cast('ward')
  if (ready.includes('heal') && (s.max - s.health >= 4 || (s.health < s.max && (attack || breach))))
    return g.cast('heal')
  if (!field.length || (s.clock < 1.6 && !breach)) return false
  const urgent = field.some(v => v.danger > 1)
  const clash = field.some(v => v.support && !v.protected && (v.unit.boss || v.danger || field.length >= 5))
  // Save at least one volley for a boss if the approach still looks safe.
  if (s.wave % 5 === 4 && s.clock > 6 && field.every(v => v.progress < 0.62) && field.length < 10)
    return false
  const targeted = (id: AreaSpell) => {
    if (!ready.includes(id)) return false
    const point = aim(g, id, field, style)
    return !!point && g.cast(id, point)
  }
  if (urgent && (targeted('void') || targeted('freeze'))) return true
  if (targeted('curse')) return true
  if (ready.includes('haste') && clash && s.haste <= 0 && (!boss || boss.support > 1 || boss.progress > 0.1))
    return g.cast('haste')
  if (boss && !boss.protected && !boss.support && targeted('meteor')) return true
  if (targeted('freeze') || targeted('meteor')) return true
  if (
    ready.includes('chain') &&
    (field.length >= 5 || field.some(v => !v.protected && (v.unit.boss || v.danger > 1)))
  )
    return g.cast('chain')
  return targeted('void')
}

export function stewardRelic(g: Game, style: Doctrine): string {
  const s = g.s,
    b = g.b
  if (s.mode !== 'choice' || !s.offer.length) return ''
  // Plan the next defense before committing a reward. Tower-specific
  // gifts should follow the actual army, including the player's own builds.
  const ranks = Math.max(
    1,
    s.towers.reduce((n, t) => n + t.rank, 0),
  )
  const share = (kind: TowerId) => s.towers.reduce((n, t) => n + (t.kind === kind ? t.rank : 0), 0) / ranks
  const steel = share('bow') + share('mortar')
  const dark = share('plague') + share('bell') + share('sun')
  const incoming = bossOfWave(Math.ceil(s.wave / 5) * 5)!
  const fatal = !b.guard && b.revive <= s.revives && s.health <= foes[incoming].loss
  const danger = Math.max(fatal ? 0.62 : 0, clamp((10 - s.health) / 7, 0, 1))
  const early = clamp((15 - s.wave) / 10, 0, 1)
  const needsBoss = s.wave % 5 === 0 || style === 'siege'
  const magic = s.kit.spells.filter(k => ['chain', 'meteor', 'void'].includes(k)).length
  const score: Record<string, number> = {
    needle: 24 + steel * 75,
    hearth: 24 + share('fire') * 90,
    nail: 32 + share('frost') * 78 + (style === 'frost' ? 16 : 0),
    coil: 37 + share('storm') * 70,
    pupil: 65 / b.range,
    lamb: 22 + danger * 85,
    grace: 29 + danger * 43,
    rune: b.crit >= 0.85 ? 0 : 44 + (b.critDmg - 1.75) * 25,
    purse: 42 + early * 42,
    fervor: 53 / b.speed,
    bellows: s.health * 2 < s.max ? 72 : 19,
    seal: b.cooldown <= 0.35 ? 8 : 32 + 8 * magic,
    oil: 54 / b.speed,
    embers: 20 + 15 * magic,
    chisel: 33 + early * 39,
    hungry: s.wave < 8 && s.health > 10 ? 42 : 17,
    crack: 52 - b.pierce * 60,
    throne: needsBoss ? 86 : 56,
    stormglass: s.combos > s.wave * 2 ? 72 : 25,
    stash: Math.min(65, s.gold / 8) * early,
    shadow: 18 + dark * 82,
    ruby: 33 + b.crit * 54,
    bounty: 34 + early * 46,
    fair: 24 + early * 34,
    fullmoon: 87 / (1 + b.spellOnKill),
    torrent: 90 / (1 + b.haste / 10),
    mantle: 72 + danger * 30,
    mercy: 86,
    rain: 78 / (1 + b.firstCast / 12),
    altar: s.health > 6 ? 65 : 9,
    burden: b.range > 1.1 ? 78 : 46,
    blessing: b.cooldown > 0.35 ? 40 + magic * 24 : 24 + magic * 14,
    crow: 87,
    torch: 47 + danger * 70,
    weight: (style === 'frost' ? 100 : 82) * clamp((b.foeSpeed - 0.5) / 0.18, 0, 1),
    scales: 26 + early * 54,
    charcoal: 68 + (b.stun > 0.3 ? 10 : 0),
    song: style === 'siege' ? 90 : 54,
    tooth: 53,
  }
  const value = (id: string) => (score[id] ?? 10) / (1 + s.relics.filter(k => k === id).length * 0.25)
  return s.offer.reduce((a, id) => (value(id) > value(a) ? id : a))
}
