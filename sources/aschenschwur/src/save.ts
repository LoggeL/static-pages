import { towerIds, spellIds, priorityTypes, type SpellId } from './data/arsenal'
import { foeIds, isBoss } from './data/bestiary'
import { maps, clamp } from './data/maps'
import { relicById } from './data/relics'
import {
  feats,
  gear,
  magicSlots,
  newProfile,
  nodeById,
  ownedSpell,
  ownedTower,
  pacts,
  towerSlots,
  type Profile,
} from './data/progression'
import type { Run } from './sim/model'
import { planWave } from './sim/waves'
import {
  away,
  buildings,
  capacity,
  foundCourt,
  HOUR,
  offerings,
  roads,
  value,
  spiritCount,
  spiritSlots,
  type Court,
} from './sim/court'

export const SAVE_KEY = 'aschenschwur-v1'
export interface Options {
  music: number
  effects: number
  mute: boolean
  reduced: boolean
  numbers: boolean
  auto: boolean
  speed: number
  tips: boolean
}
export const defaultOptions = (): Options => ({
  music: 0.5,
  effects: 0.65,
  mute: false,
  reduced: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  numbers: true,
  auto: false,
  speed: 1,
  tips: true,
})
export interface Save {
  version: 1
  profile: Profile
  run: Run | null
  options: Options
  court: Court
  stamp: number
}
export function blank(): Save {
  return {
    version: 1,
    profile: newProfile(),
    run: null,
    options: defaultOptions(),
    court: foundCourt(),
    stamp: 0,
  }
}
const err = () => new Error('Dieser Spielstand ist unvollständig oder gehört zu einer anderen Version.')
function check(ok: unknown): asserts ok {
  if (!ok) throw err()
}
const nat = (x: unknown, max = 1e10) => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= max
function safeTree(v: unknown, depth = 0) {
  check(depth < 12)
  if (typeof v === 'number') check(Number.isFinite(v) && Math.abs(v) < 1e30)
  if (typeof v === 'string') check(v.length < 200 && !/[<>&"'\x00]/.test(v))
  if (v && typeof v === 'object') {
    check(Object.getPrototypeOf(v) === Object.prototype || Array.isArray(v))
    for (const [k, val] of Object.entries(v)) {
      check(!['__proto__', 'constructor', 'prototype'].includes(k))
      safeTree(val, depth + 1)
    }
  }
}
function checkKit(p: Profile, kit: Profile['kit']) {
  check(kit && nat(kit.region, maps.length - 1) && nat(kit.pact, pacts.length - 1))
  check(kit.echo == null || (isBoss(kit.echo) && !!p.slain[kit.echo]))
  check(kit.region === 0 || p.levels['map-' + kit.region])
  check(kit.pact === 0 || p.levels['pact-' + kit.pact])
  check(
    Array.isArray(kit.towers) &&
      kit.towers.length > 0 &&
      kit.towers.length <= towerSlots(p) &&
      kit.towers.every(k => towerIds.includes(k) && ownedTower(p, k)) &&
      new Set(kit.towers).size === kit.towers.length,
  )
  check(
    Array.isArray(kit.spells) &&
      kit.spells.length > 0 &&
      kit.spells.length <= magicSlots(p) &&
      kit.spells.every(k => spellIds.includes(k) && ownedSpell(p, k)) &&
      new Set(kit.spells).size === kit.spells.length,
  )
  check(
    Array.isArray(kit.gear) &&
      kit.gear.length === 4 &&
      kit.gear.every((k, i) => k === -1 || (nat(k, gear.length - 1) && k % 4 === i && p.levels['gear-' + k])),
  )
}
const checkProfile = (p: Profile) => {
  check(p && typeof p === 'object')
  check([p.souls, p.best, p.runs, p.earned, p.kills, p.parries].every(x => nat(x)))
  check(
    p.levels &&
      typeof p.levels === 'object' &&
      Object.entries(p.levels).every(
        ([k, n]) => Object.hasOwn(nodeById, k) && nat(n, nodeById[k].costs.length),
      ),
  )
  check(
    [p.seen, p.slain].every(
      rec =>
        rec &&
        typeof rec === 'object' &&
        Object.entries(rec).every(([k, n]) => foeIds.some(id => k === id) && nat(n)),
    ),
  )
  check(Array.isArray(p.records) && p.records.length === 3 && p.records.every(x => nat(x)))
  check(Array.isArray(p.trophies) && p.trophies.every(k => feats.some(f => f.id === k)))
  check(
    Array.isArray(p.history) &&
      p.history.length <= 12 &&
      p.history.every(
        l =>
          [l.waves, l.kills, l.souls, l.parries].every(n => nat(n)) && nat(l.region, 2) && nat(l.date, 1e15),
      ),
  )
  check(Array.isArray(p.found) && p.found.every(id => Object.hasOwn(relicById, id)))
  checkKit(p, p.kit)
}
function checkRun(p: Profile, r: Run) {
  check(r && typeof r === 'object' && ['ready', 'choice', 'combat', 'lost'].includes(r.mode))
  checkKit(p, r.kit)
  check(r.winterCast === undefined || typeof r.winterCast === 'boolean')
  check(r.offering === undefined || (typeof r.offering === 'string' && Object.hasOwn(offerings, r.offering)))
  check(r.embers === undefined || nat(r.embers, 15000))
  check(
    nat(r.wave, 999) &&
      r.wave >= 1 &&
      nat(r.region, maps.length - 1) &&
      r.region === r.kit.region &&
      r.cleared === r.wave - 1,
  )
  check(
    nat(r.seed, 0xffffffff) &&
      nat(r.rng, 0xffffffff) &&
      nat(r.health, 1000) &&
      nat(r.max, 1000) &&
      r.max >= r.health,
  )
  check(
    [
      r.id,
      r.serial,
      r.time,
      r.clock,
      r.gold,
      r.souls,
      r.rerolls,
      r.kills,
      r.cursor,
      r.focus,
      r.parries,
      r.spells,
      r.gain,
      r.bonus,
      r.damage,
      r.bossKills,
      r.parryLock,
    ].every(x => Number.isFinite(x) && x >= 0),
  )
  check(
    r.cooldown &&
      Object.entries(r.cooldown).every(([k, n]) => spellIds.includes(k as SpellId) && Number.isFinite(n)),
  )
  check(
    Array.isArray(r.towers) &&
      r.towers.length <= maps[r.region].sites.length &&
      r.towers.every(
        t =>
          r.kit.towers.includes(t.kind) &&
          nat(t.id) &&
          nat(t.site, maps[r.region].sites.length - 1) &&
          nat(t.rank, 5) &&
          t.rank >= 1 &&
          ['', 'a', 'b'].includes(t.branch) &&
          priorityTypes.includes(t.target) &&
          [t.x, t.y, t.spent, t.refundable, t.muzzle, t.timer, t.stun, t.dmg, t.shots].every(Number.isFinite),
      ),
  )
  check(
    Array.isArray(r.units) &&
      r.units.length < 500 &&
      r.units.every(
        u =>
          nat(u.id) &&
          foeIds.includes(u.kind) &&
          isBoss(u.kind) === u.boss &&
          [u.hp, u.max, u.distance, u.move, u.x, u.y, u.size, u.age, u.shield, u.timer, u.cast, u.walk].every(
            Number.isFinite,
          ),
      ),
  )
  check(
    Array.isArray(r.missiles) &&
      r.missiles.length < 1500 &&
      r.missiles.every(
        m =>
          towerIds.includes(m.kind) &&
          nat(m.target) &&
          Array.isArray(m.previous) &&
          [m.hit, m.time, m.splash, m.x, m.y].every(Number.isFinite),
      ),
  )
  check(
    Array.isArray(r.relics) &&
      Array.isArray(r.offer) &&
      [...r.relics, ...r.offer].every(id => Object.hasOwn(relicById, id)),
  )
  check(r.mode !== 'choice' || r.offer.length === 3)
  check(r.lastLeak === null || foeIds.includes(r.lastLeak))
  check(Array.isArray(r.feats) && r.feats.every(k => feats.some(f => f.id === k)))
  check(Array.isArray(r.defeated) && r.defeated.every(id => foeIds.includes(id)))
  check(r.byTower && Object.keys(r.byTower).every(k => towerIds.some(t => t === k)))
  r.plan = planWave(r.wave, r.seed)
  check(r.cursor <= r.plan.sum)
}
function checkCourt(c: Court, best: number, profile: Profile) {
  check(c && nat(c.at, 1e15) && nat(c.fired, c.at) && nat(c.embers))
  check(Array.isArray(c.levels) && c.levels.length === buildings.length)
  c.levels.forEach((v, i) => {
    check(nat(v, buildings[i].costs.length))
    if (v) check(buildings[i].gates[v - 1] <= best)
  })
  const cap = capacity(c)
  check(nat(c.stored, cap))
  check(typeof c.altar === 'boolean' && (!c.altar || spiritCount(profile) >= 2))
  check(
    Array.isArray(c.spirits) &&
      c.spirits.length <= spiritSlots(c) &&
      new Set(c.spirits).size === c.spirits.length,
  )
  check(c.spirits.every(id => isBoss(id) && !!profile.slain[id]))
  // A spirit may have changed since the last collection. Allow the maximum
  // historic output for two spirits, plus the carried fractional unit.
  check(nat(c.coal, 2 * c.stored * (value(c, 0) * 1.5 + 675) + HOUR - 1))
  check(nat(c.water, 2 * c.stored * (value(c, 1) * 1.5 + 42) + HOUR - 1))
  check(Array.isArray(c.routes) && c.routes.length === roads.length)
  c.routes.forEach((r, i) => {
    check(r && typeof r.active === 'boolean' && nat(r.work, c.stored + roads[i].time - 1))
    check((!r.active && !r.work) || roads[i].gate <= best)
  })
  check(away(c) <= value(c, 3))
  const o = c.orders
  check(
    o && ['balance', 'siege', 'frost'].includes(o.doctrine) && ['stop', 'known', 'all'].includes(o.bosses),
  )
  check([o.casting, o.building, o.relics, o.repeat].every(v => typeof v === 'boolean'))
  check(c.claimed && [c.claimed.embers, c.claimed.souls, c.claimed.journeys].every(v => nat(v)))
}
export function parseSave(raw: string): Save {
  check(raw.length < 1500000)
  const data = JSON.parse(raw) as Save
  check(data && data.version === 1 && nat(data.stamp, 1e15))
  safeTree(data)
  checkProfile(data.profile)
  if (data.run !== null) checkRun(data.profile, data.run)
  // Legacy saves predate the court. Count at most the initial vault capacity
  // since the old save, with no change to its run, options or soul balance.
  if (data.court === undefined) data.court = foundCourt(Math.min(data.stamp || Date.now(), Date.now()))
  else if (
    data.court &&
    typeof data.court === 'object' &&
    data.court.altar === undefined &&
    data.court.spirits === undefined
  ) {
    data.court.altar = false
    data.court.spirits = []
  }
  checkCourt(data.court, Math.max(data.profile.best, data.run?.cleared || 0), data.profile)
  const o = data.options
  check(o && Number.isFinite(o.music) && Number.isFinite(o.effects) && [1, 2, 3].includes(o.speed))
  o.music = clamp(o.music, 0, 1)
  o.effects = clamp(o.effects, 0, 1)
  for (const key of ['mute', 'reduced', 'numbers', 'auto', 'tips'] as const)
    check(typeof o[key] === 'boolean')
  return data
}

export class Vault {
  unavailable = false
  conflict = false
  last = 0
  read(): Save {
    try {
      const data = localStorage.getItem(SAVE_KEY)
      if (!data) return blank()
      const valid = parseSave(data)
      this.last = valid.stamp
      return valid
    } catch {
      // Do not overwrite an unreadable original. A valid import or explicitly
      // replacing the save is the recovery route.
      this.unavailable = true
      return blank()
    }
  }
  write(data: Save, force = false) {
    if (!force && (this.unavailable || this.conflict)) return false
    try {
      if (!force) {
        const prev = localStorage.getItem(SAVE_KEY)
        if (prev && JSON.parse(prev).stamp > this.last) {
          this.conflict = true
          return false
        }
      }
      data.stamp = Math.max(this.last + 1, Date.now())
      localStorage.setItem(SAVE_KEY, JSON.stringify(data))
      this.last = data.stamp
      this.unavailable = false
      this.conflict = false
      return true
    } catch {
      this.unavailable = true
      return false
    }
  }
}
