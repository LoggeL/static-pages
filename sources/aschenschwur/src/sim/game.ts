import { maps, inside, distance2, clamp, type Point, type Region } from '../data/maps'
import {
  towers,
  rankCost,
  rankScale,
  spells,
  elements,
  priorities,
  type Element,
  type TowerId,
  type SpellId,
  type Aim,
} from '../data/arsenal'
import { foes, isBoss, type Kind } from '../data/bestiary'
import { echoes } from '../data/echoes'
import { addStats, maxRank, statsFor, feats, type Profile, type Stats } from '../data/progression'
import { offerWave, relics, relicById } from '../data/relics'
import { planWave, scaling, omens, random } from './waves'
import { waveEmbers, type Offering } from './court'
import {
  rng,
  TICK,
  TELEGRAPH,
  unitMid,
  type Run,
  type Tower,
  type Unit,
  type Branch,
  type Missile,
  type Sink,
} from './model'

function fresh(p: Profile, seed: number): Run {
  const b = statsFor(p)
  return {
    id: Date.now(),
    seed,
    rng: seed,
    region: p.kit.region,
    kit: structuredClone(p.kit),
    mode: 'ready',
    wave: 1,
    cleared: 0,
    cursor: 0,
    plan: planWave(1, seed),
    clock: 0,
    time: 0,
    relics: [],
    offer: [],
    rerolls: b.rerolls,
    gold: b.gold,
    health: b.life,
    max: b.life,
    souls: 0,
    focus: 0,
    towers: [],
    units: [],
    missiles: [],
    cooldown: {},
    ward: 0,
    haste: 0,
    blizzard: 0,
    blocks: b.guard,
    revives: 0,
    parryLock: 0,
    serial: 1,
    kills: 0,
    parries: 0,
    spells: 0,
    combos: 0,
    leaks: 0,
    bossKills: 0,
    waveLoss: 0,
    lastLeak: null,
    damage: 0,
    byTower: {},
    defeated: [],
    gain: 0,
    feats: [],
    retreat: false,
    record: false,
    streak: 0,
    bonus: 0,
  }
}
export function resistance(unit: Pick<Unit, 'kind' | 'flipped' | 'shred' | 'phase'>, el: Element, s?: Run) {
  const u = unit
  let value = foes[u.kind].res[el] || 0
  if (u.kind === 'serpent' && u.flipped)
    value = { fire: -55, frost: 65, abyss: -40, sun: 66, shock: -20 }[el as 'fire'] || 0
  if (u.kind === 'serpent' && u.phase === 2 && value > 0) value += 10
  if (u.shred > 0 && el === 'steel') value -= 40
  if (s?.plan.omen) value += omens[s.plan.omen].bonus[el] || 0
  return clamp(value, -90, 90)
}
export function getStats(p: Profile, s: Run) {
  const b = statsFor({ ...p, kit: s.kit })
  if (s.offering === 'heart') b.life += 5
  for (const id of s.relics) addStats(b, relicById[id].buff)
  b.cooldown = Math.max(0.35, b.cooldown)
  b.range = Math.max(0.6, b.range)
  b.upgrade = Math.max(0.5, b.upgrade)
  b.build = Math.max(0.55, b.build)
  b.foeSpeed = Math.max(0.5, b.foeSpeed)
  b.crit = Math.min(0.85, b.crit)
  return b
}
export class Game {
  s: Run
  b: Stats
  area: Region
  p: Profile
  emit: Sink = () => {}
  constructor(profile: Profile, save?: Run, seed = Math.floor(Math.random() * 4294967296)) {
    this.p = profile
    this.s = save ?? fresh(profile, seed)
    this.area = maps[this.s.region]
    this.b = getStats(profile, this.s)
    if (!save) this.foundation()
  }
  private foundation() {
    const kind = this.s.kit.towers[0]
    if (!kind) return
    this.s.gold += 65
    this.build(0, kind)
  }
  refreshKit() {
    // There are no combat earnings to bank before wave 1. Re-selecting
    // equipment resets the free preview to the exact new starting budget.
    if (!this.freshPlan) return false
    const { id, offering } = this.s
    this.s = fresh(this.p, this.s.seed)
    this.s.id = id
    this.area = maps[this.s.region]
    this.b = getStats(this.p, this.s)
    this.foundation()
    if (offering) this.receiveOffering(offering)
    return true
  }
  receiveOffering(id: Offering) {
    const s = this.s
    if (s.mode !== 'ready' || s.offering) return false
    s.offering = id
    if (id === 'purse') s.gold += 55
    if (id === 'scroll') s.rerolls += 2
    if (id === 'heart') {
      s.health += 5
      this.b = getStats(this.p, s)
      s.max = this.b.life
    }
    return true
  }
  get freshPlan() {
    return this.s.mode === 'ready' && this.s.wave === 1
  }
  get editable() {
    return this.s.mode === 'ready' || this.s.mode === 'combat'
  }
  get boss() {
    return this.s.units.find(e => e.boss && e.hp > 0)
  }
  get parryTime() {
    return clamp(0.88 + this.b.parry, 0.75, 1.8)
  }
  get earned() {
    return Math.floor(this.s.souls * this.b.souls * this.area.reward)
  }
  get rankLimit() {
    return maxRank(this.p)
  }
  get alive() {
    return this.s.units.reduce((n, u) => n + Number(u.hp > 0), 0)
  }
  private sound(cue: string, x = 800) {
    this.emit({ type: 'sound', cue, x })
  }
  private text(p: Point, txt: string, color: string, big = false, isNumber = false) {
    this.emit({ type: 'text', x: p.x, y: p.y, txt, color, big, isNumber })
  }
  private effect(key: string, p: Point, r: number, what: 'cast' | 'impact' = 'cast') {
    this.emit({ type: 'effect', what, key, x: p.x, y: p.y, r })
  }
  private announce(title: string, detail?: string, kind: 'gold' | 'red' | 'blue' = 'gold') {
    this.emit({ type: 'notice', title, detail, kind })
  }
  towerAt(site: number) {
    return this.s.towers.find(t => t.site === site)
  }
  towerBy(id: number) {
    return this.s.towers.find(t => t.id === id)
  }
  unit(id: number) {
    return this.s.units.find(u => u.id === id && u.hp > 0)
  }
  cost(kind: TowerId, rank = 1) {
    return Math.max(
      1,
      Math.round(towers[kind].cost * rankCost[rank] * (rank === 1 ? this.b.build : this.b.upgrade)),
    )
  }
  refund(t: Tower) {
    return Math.floor((t.spent - t.refundable) * 0.75) + t.refundable
  }
  range(kind: TowerId, rank = 1, branch: Branch = '') {
    return (
      towers[kind].range *
      (1 + 0.035 * (rank - 1)) *
      this.b.range *
      (kind === 'bell' && branch === 'a' ? 1.24 : 1)
    )
  }
  aura(t: Tower) {
    let boost = 0
    for (const a of this.s.towers) {
      if (a.kind !== 'sun' || a === t || a.stun > 0) continue
      const enhanced = a.branch === 'a'
      if (inside(a, t, enhanced ? 280 : 230)) boost = Math.max(boost, enhanced ? 0.28 : 0.16)
    }
    return boost
  }
  interval(t: Tower) {
    const s = this.s
    return (
      towers[t.kind].interval /
      (this.b.speed *
        (1 + this.aura(t)) *
        (1 + 0.04 * (t.rank - 1)) *
        (s.haste > 0 ? 1.75 : 1) *
        (s.blizzard > 0 ? 0.5 : 1) *
        (s.mode === 'combat' && s.clock < this.b.haste ? 2 : 1))
    )
  }
  hit(kind: TowerId, rank = 1, branch: Branch = '') {
    const b = this.b,
      s = this.s,
      base = towers[kind]
    let amt =
      base.damage * rankScale[rank] * b[base.element] * (b.damage + (s.health * 2 < s.max ? b.damageLow : 0))
    if (branch === 'b') amt *= kind === 'storm' ? 2.2 : kind === 'frost' ? 1.6 : kind === 'bell' ? 1.5 : 1
    if (branch === 'a' && kind === 'mortar') amt *= 1.18
    return amt
  }
  build(site: number, kind: TowerId) {
    const s = this.s
    if (!this.editable || !s.kit.towers.includes(kind) || this.towerAt(site) || !this.area.sites[site])
      return false
    const price = this.cost(kind)
    if (price > s.gold) return false
    s.gold -= price
    s.towers.push({
      id: s.serial++,
      kind,
      site,
      ...this.area.sites[site],
      rank: 1,
      branch: '',
      spent: price,
      refundable: s.mode === 'ready' ? price : 0,
      kills: 0,
      dmg: 0,
      target: 'first',
      shots: 0,
      timer: 0.13,
      stun: 0,
      muzzle: 0,
      face: site % 2 ? 1 : -1,
    })
    this.effect('build', this.area.sites[site], 48)
    this.sound('build', this.area.sites[site].x)
    return true
  }
  upgrade(t: Tower, branch: Branch = '') {
    const s = this.s
    if (!this.editable || !s.towers.includes(t) || t.rank >= this.rankLimit) return false
    if (t.rank === 2 && !(branch === 'a' || (branch === 'b' && this.p.levels['path-' + t.kind]))) return false
    const cost = this.cost(t.kind, t.rank + 1)
    if (s.gold < cost) return false
    s.gold -= cost
    t.spent += cost
    if (s.mode === 'ready') t.refundable += cost
    if (t.rank === 2) t.branch = branch
    t.rank++
    this.effect('upgrade', t, 53)
    this.sound('upgrade', t.x)
    return true
  }
  sell(t: Tower) {
    const s = this.s
    if (!this.editable || !s.towers.includes(t)) return false
    const gold = this.refund(t)
    s.gold += gold
    s.towers.splice(s.towers.indexOf(t), 1)
    this.effect('sell', t, 40)
    this.text({ x: t.x, y: t.y - 52 }, '+' + gold, '#ffdf89', true)
    this.sound('sell', t.x)
    return true
  }
  aim(t: Tower, priority: Aim) {
    if (!this.editable || !this.s.towers.includes(t) || !Object.hasOwn(priorities, priority)) return false
    t.target = priority
    return true
  }
  focus(id: number) {
    this.s.focus = this.s.focus === id || !this.unit(id) ? 0 : id
  }
  start() {
    const s = this.s
    if (s.mode !== 'ready' || s.health <= 0 || !s.towers.length) return false
    s.mode = 'combat'
    s.clock = 0
    s.waveLoss = 0
    s.winterCast = false
    s.cursor = 0
    s.blocks = this.b.guard
    s.bonus = 0
    for (const t of s.towers) {
      t.refundable = 0
      t.timer = 0
      t.stun = 0
      t.muzzle = 0
    }
    this.sound(s.wave % 5 === 0 ? 'boss-' + s.plan.reveal : 'start')
    this.emit({ type: 'transition' })
    return true
  }
  private drawOffer(exclude: string[] = []) {
    const s = this.s,
      big = s.cleared % 5 === 0
    const draw = random((s.seed ^ Math.imul(s.cleared, 231235) ^ Math.imul(s.rerolls, 3297)) >>> 0)
    const pool = relics.filter(r => {
      if ((r.kind === 'boss') !== big) return false
      if (r.kind === 'secret' && !this.p.levels.legacy) return false
      if (r.id === 'needle' && !s.kit.towers.some(k => k === 'bow' || k === 'mortar')) return false
      if (r.id === 'hearth' && !s.kit.towers.includes('fire')) return false
      if (r.id === 'nail' && !s.kit.towers.includes('frost')) return false
      if (r.id === 'shadow' && !s.kit.towers.some(k => k === 'plague' || k === 'sun' || k === 'bell'))
        return false
      if (r.id === 'coil' && !s.kit.towers.includes('storm') && !s.kit.spells.includes('chain')) return false
      return true
    })
    const ranked = pool.map(r => ({
      id: r.id,
      weight: draw() + Number(exclude.includes(r.id)) * 100 + s.relics.filter(i => i === r.id).length * 2,
    }))
    ranked.sort((a, b) => a.weight - b.weight)
    s.offer = ranked.slice(0, 3).map(r => r.id)
  }
  reroll() {
    const s = this.s
    if (s.mode !== 'choice' || s.rerolls <= 0) return false
    s.rerolls--
    this.drawOffer(s.offer)
    this.sound('reward')
    return true
  }
  take(id: string) {
    const s = this.s
    if (s.mode !== 'choice' || !s.offer.includes(id)) return false
    s.offer = []
    s.relics.push(id)
    if (!this.p.found.includes(id)) this.p.found.push(id)
    this.b = getStats(this.p, s)
    const gift = relicById[id].gift
    s.health = clamp(s.health + this.b.life - s.max + (gift?.health || 0), 1, this.b.life)
    s.max = this.b.life
    s.gold += gift?.gold || 0
    s.rerolls += gift?.reroll || 0
    if (gift?.refill) s.cooldown = {}
    s.mode = 'ready'
    this.sound('relic')
    this.emit({ type: 'transition' })
    return true
  }
  private reduceCooldown(sec: number) {
    const s = this.s
    for (const id of s.kit.spells) {
      const cd = s.cooldown[id]
      if (cd) s.cooldown[id] = Math.max(0, cd - sec)
    }
  }
  private complete() {
    const s = this.s
    const boss = s.wave % 5 === 0
    s.streak = s.waveLoss ? 0 : s.streak + 1
    s.cleared = s.wave
    const amount = waveEmbers(s.wave)
    s.embers = (s.embers || 0) + amount
    this.emit({ type: 'embers', amount })
    s.souls += 1.8 + s.wave * 0.12 + (s.waveLoss ? 0 : 0.65) + (boss ? 5 : 0)
    s.bonus =
      25 +
      Math.min(s.wave * 2, 31) +
      this.b.income +
      (s.waveLoss === 0 ? 10 : 0) +
      Math.floor(Math.min(75, s.gold * this.b.interest))
    s.gold += s.bonus
    s.missiles = []
    s.focus = 0
    s.health = Math.min(s.health + this.b.healing, s.max)
    for (const t of s.towers) {
      t.stun = 0
      t.muzzle = 0
    }
    s.blizzard = 0
    s.parryLock = 0
    s.ward = 0
    s.haste = 0
    this.reduceCooldown(5 + this.b.firstCast)
    s.wave++
    s.plan = planWave(s.wave, s.seed)
    s.cursor = 0
    s.clock = 0
    if (offerWave(s.cleared)) {
      s.mode = 'choice'
      this.drawOffer()
    } else s.mode = 'ready'
    this.sound(boss ? 'reward' : 'clear')
    this.emit({ type: 'transition' })
  }
  finish(retreat = true) {
    const s = this.s,
      p = this.p
    if (s.mode === 'lost' || this.freshPlan) return false
    s.retreat = retreat
    s.mode = 'lost'
    s.gain = this.earned
    s.record = s.cleared > p.best
    p.kills += s.kills
    p.best = Math.max(s.cleared, p.best)
    p.parries += s.parries
    p.runs++
    p.records[s.region] = Math.max(p.records[s.region], s.cleared)
    const log = {
      region: s.region,
      waves: s.cleared,
      kills: s.kills,
      souls: s.gain,
      parries: s.parries,
      date: Date.now(),
      retreat,
    }
    for (const f of feats) {
      if (!p.trophies.includes(f.id) && f.test(p, log)) {
        s.feats.push(f.id)
        p.trophies.push(f.id)
        s.gain += f.reward
      }
    }
    log.souls = s.gain
    p.souls += s.gain
    p.earned += s.gain
    p.history = [log, ...p.history].slice(0, 12)
    this.sound('death')
    this.emit({ type: 'transition' })
    return true
  }

  private spawn(kind: Kind, scale = 1, elite = false, distance = 0, credit = true) {
    const s = this.s,
      boss = isBoss(kind),
      def = foes[kind]
    const hp = Math.round(
      def.hp *
        scale *
        (boss ? bossPower(s.wave) : 1) *
        scaling(s.wave) *
        this.b.foeHP *
        this.area.armor *
        (elite ? 2.45 : 1),
    )
    const place = clamp(distance, 0, this.area.path.length - 1)
    const u: Unit = {
      id: s.serial++,
      kind,
      boss,
      elite,
      phase: elite ? 2 : 1,
      walk: 0,
      distance: place,
      ...this.area.path.at(place),
      age: 0,
      hp,
      max: hp,
      shield: hp * ((kind === 'warden' ? 0.35 : 0) + (s.plan.omen === 'rain' ? 0.17 : 0)),
      move:
        def.move *
        (1 + Math.min(50, s.wave - 1) * 0.0085) *
        this.area.factor *
        (s.plan.omen === 'gale' ? 1.18 : 1) *
        this.b.foeSpeed,
      gold: credit ? Math.max(1, Math.round(def.gold * 0.71 * this.b.wealth * (elite ? 2 : 1))) : 0,
      loss: def.loss + (elite ? 1 : 0),
      size: def.height * (elite ? 1.18 : 1),
      seed: rng(s),
      timer: boss ? 4.7 : 3 + rng(s) * 1.5,
      cast: 0,
      heat: 0,
      haste: 0,
      hide: 0,
      flipped: false,
      frozen: 0,
      slow: 0,
      chill: 0,
      burn: 0,
      ember: 0,
      venom: 0,
      toxic: 0,
      corrosion: 0,
      tear: 0,
      bleed: 0,
      shred: 0,
      doom: 0,
      vulnerable: 0,
      stagger: 0,
      combo: 0,
      flash: 0,
      burntBy: 0,
      poisonedBy: 0,
      tornBy: 0,
      infection: false,
      credit,
    }
    s.units.push(u)
    this.p.seen[kind] = (this.p.seen[kind] || 0) + 1
    if (boss) {
      this.effect('boss', u, 122)
      this.announce(def.name, def.one, 'red')
    }
    return u
  }
  private fall(u: Unit, source: number) {
    const s = this.s,
      p = this.p
    s.kills++
    const t = this.towerBy(source)
    if (t) t.kills++
    const harvest = t?.kind === 'bell' && t.branch === 'b' && u.credit ? 3 : 0
    s.gold += u.gold + harvest
    if (u.credit) s.souls += u.boss ? 10 + s.wave * 0.2 : u.elite ? 1.2 : 0.32
    p.slain[u.kind] = (p.slain[u.kind] || 0) + 1
    if (u.boss) {
      s.bossKills++
      s.defeated.push(u.kind)
      const reward =
        isBoss(u.kind) && p.slain[u.kind] === 1
          ? 'Neuer Hofgeist · Echo im Schrein · ' + echoes[u.kind].name
          : '+' + u.gold + ' Gold'
      this.announce(foes[u.kind].name + ' bezwungen', reward)
    }
    if (this.b.spellOnKill) this.reduceCooldown(this.b.spellOnKill)
    if (s.kit.echo === 'bell' && s.kills % 6 === 0) {
      this.effect('bell', u, 210, 'impact')
      this.text(unitMid(u), echoes.bell.name, '#ffb9ff', true)
      for (const v of s.units)
        if (v.hp > 0 && !v.boss && !relentless(v) && inside(u, v, 210)) {
          this.shove(v, 95)
          v.stagger = Math.max(v.stagger, 1.5)
        }
    }
    if (s.kit.echo === 'widow' && s.kills % 12 === 0) {
      const end = this.area.path.at(this.area.path.length)
      s.health = Math.min(s.health + 1, s.max)
      this.reduceCooldown(4)
      this.effect('heal', end, 96)
      this.text(end, echoes.widow.name, '#ffa5b4', true)
    }
    if (u.kind === 'colossus') {
      this.spawn('hound', 0.62, false, u.distance - 31, false)
      this.spawn('hound', 0.62, false, u.distance + 18, false)
    }
    if (u.venom > 0 && u.infection) {
      for (const v of s.units)
        if (v.hp > 0 && inside(u, v, 115)) {
          v.venom = 5
          v.toxic = Math.max(v.toxic, u.toxic * 0.6)
          v.poisonedBy = u.poisonedBy
          v.infection = true
        }
    }
    if (u.id === s.focus) s.focus = 0
    this.effect(u.boss ? 'elite' : 'death', unitMid(u), u.size * (u.boss ? 0.95 : 0.48))
    this.sound(u.boss ? 'break' : 'kill', u.x)
  }
  private lose(n: number, kind: Kind, leak: boolean) {
    const s = this.s,
      end = this.area.path.at(this.area.path.length)
    if (s.mode !== 'combat') return
    if (s.ward > 0 || (leak && s.blocks > 0)) {
      if (s.ward <= 0) s.blocks--
      this.effect('ward', end, 88)
      this.text(end, 'Abgewehrt', '#ffe7a2', true)
      return
    }
    const homecoming = s.kit.echo === 'saint' && !s.waveLoss
    s.health = Math.max(0, s.health - n)
    s.waveLoss += n
    s.lastLeak = kind
    if (leak) s.leaks++
    this.effect('leak', end, 86)
    this.sound('leak', end.x)
    this.text(end, '−' + n, '#ff7468', true)
    if (s.health <= 0) {
      if (this.b.revive > s.revives) {
        const heal = this.b.revive - s.revives
        s.revives += heal
        s.health = Math.min(s.max, heal)
        s.ward = 2.4
        this.sound('revive')
        this.announce('Zurück im Licht', '+' + s.health + ' Leben')
      } else this.finish(false)
    }
    if (homecoming && s.health > 0) {
      s.cooldown = {}
      for (const v of s.units)
        if (v.hp > 0 && !relentless(v)) {
          this.effect('ward', v, 55)
          v.distance = Math.max(0, v.distance - this.area.path.length / 4)
          Object.assign(v, this.area.path.at(v.distance))
        }
      this.announce(echoes.saint.name, 'Alle Zauber sind wieder bereit.')
    }
  }
  private hurt(
    u: Unit,
    raw: number,
    element: Element | 'true',
    source: number,
    crit = false,
    silent = false,
    ignore = 0,
    bypass = false,
  ) {
    if (raw <= 0 || u.hp <= 0 || this.s.mode !== 'combat') return
    const s = this.s,
      b = this.b,
      tower = this.towerBy(source)
    let factor = 1
    if (element !== 'true') {
      const resist = resistance(u, element, s) * 0.01
      factor = 1 - (resist > 0 ? Math.max(0, resist - b.pierce - ignore) : resist)
    }
    if (u.boss) factor *= b.boss
    if (u.boss && u.timer === -1 && u.cast > 0) factor *= 0.1
    if (u.doom > 0) factor *= 1.65
    if (u.corrosion > 0) factor *= 1.26
    if (u.vulnerable > 0) factor *= s.kit.pact === 4 ? 1.71 : 1.35
    const damage = raw * factor
    const absorb = bypass ? 0 : Math.min(u.shield, damage)
    u.shield -= absorb
    let dealt = Math.min(u.hp, damage - absorb)
    if (u.boss && u.phase === 1) dealt = Math.min(dealt, Math.max(0, u.hp - u.max * 0.5))
    if (!u.boss && u.hp - dealt < u.max * b.overkill) dealt = u.hp
    u.hp -= dealt
    s.damage += dealt + absorb
    if (tower) {
      tower.dmg += dealt + absorb
      s.byTower[tower.kind] = (s.byTower[tower.kind] || 0) + dealt + absorb
    }
    if (!silent) {
      u.flash = 0.13
      this.text(
        { x: u.x, y: u.y - u.size * 0.8 },
        String(Math.max(1, Math.round(dealt + absorb))) + (crit ? '!' : ''),
        absorb ? '#9ee3ff' : crit ? '#ffcd48' : element === 'true' ? '#ffebc6' : elements[element].color,
        crit,
        true,
      )
    }
    if (u.hp <= 0) {
      this.fall(u, source)
    } else if (u.boss && u.phase === 1 && u.hp <= u.max * 0.5) {
      u.phase = 2
      // The changing form has a single protected counter window. A running
      // telegraph continues on its old beat to avoid moving the target.
      if (u.cast <= 0) {
        u.cast = TELEGRAPH
        this.sound('cast', u.x)
      }
      u.timer = -1
      this.sound('phase', u.x)
      this.effect('boss', u, 132)
      this.announce('Zweite Gestalt', foes[u.kind].second, 'red')
    }
  }
  private shove(u: Unit, amount: number) {
    if (relentless(u)) return
    u.distance = Math.max(0, u.distance - amount * this.b.repulse)
    Object.assign(u, this.area.path.at(u.distance))
  }
  private reaction(u: Unit, element: Element, damage: number, source: number) {
    if (u.combo > 0 || u.hp <= 0) return
    let name = ''
    if (element === 'fire' && (u.slow > 0 || u.frozen > 0)) name = 'Dampfstoß'
    else if (element === 'frost' && u.burn > 0) name = 'Dampfstoß'
    else if ((element === 'shock' && u.venom > 0) || (element === 'blight' && u.heat > 0)) name = 'Entladung'
    else if ((element === 'abyss' && u.doom > 0) || (element === 'sun' && u.shred > 0)) name = 'Bannbruch'
    if (name) {
      u.combo = 1.35
      this.s.combos++
      const s = this.s
      if (s.kit.echo === 'serpent' && s.combos % 10 === 0) {
        const id = s.kit.spells.reduce((a, b) => ((s.cooldown[a] || 0) >= (s.cooldown[b] || 0) ? a : b))
        if (s.cooldown[id]) s.cooldown[id] = Math.max(0, s.cooldown[id]! - 4)
        s.blocks = Math.max(s.blocks, 1)
        const end = this.area.path.at(this.area.path.length)
        this.effect('ward', end, 93)
        this.text(end, echoes.serpent.name, '#b4d7ff', true)
      }
      this.text({ x: u.x, y: u.y - u.size - 6 }, name, '#b7fff8', true)
      this.effect('reaction', unitMid(u), 65)
      this.hurt(u, damage * 0.62 * this.b.synergy, 'true', source, false, true)
    }
  }
  private arm(t: Tower, u: Unit, mult = 1, prev: number[] = [], at: Point = t) {
    const s = this.s,
      k = t.kind,
      path = t.branch
    const crit = rng(s) < this.b.crit || (k === 'bow' && path === 'b' && t.shots % 4 === 0)
    const power = this.hit(k, t.rank, path) * mult * (crit ? this.b.critDmg : 1)
    const delay =
      k === 'storm'
        ? 0.07
        : k === 'sun'
          ? 0.06
          : k === 'bell'
            ? 0.1
            : clamp(
                Math.sqrt(distance2(t, u)) / (k === 'mortar' ? 680 : k === 'bow' ? 1580 : 1040),
                0.08,
                0.44,
              )
    const splash =
      k === 'fire'
        ? path === 'a'
          ? 122
          : 80
        : k === 'frost' && path === 'a'
          ? 83
          : k === 'mortar'
            ? path === 'a'
              ? 132
              : 92
            : 0
    s.missiles.push({
      x: u.x,
      y: u.y,
      target: u.id,
      kind: k,
      turret: t.id,
      hit: power,
      branch: path,
      time: delay,
      shot: t.shots,
      rank: t.rank,
      splash,
      crit,
      jump: prev.length,
      previous: prev,
    })
    if (k !== 'bell') {
      const to = unitMid(u)
      this.emit({
        type: 'shot',
        key: k,
        x: at.x,
        y: at.y,
        tx: to.x,
        ty: to.y,
        duration: delay,
        rank: t.rank,
        tower: at === t ? t.id : undefined,
        follow: u,
      })
    }
  }
  private resolve(m: Missile) {
    const u = this.unit(m.target),
      k = m.kind
    if (!u && !m.splash) return
    const pos = u || m
    if (k !== 'bell' || u?.boss) this.effect(k, u ? unitMid(u) : pos, m.splash, 'impact')
    if (m.splash) {
      for (const v of this.s.units.slice()) {
        if (v.hp <= 0 || v.hide > 0 || !inside(v, pos, m.splash)) continue
        this.strike(v, m, v === u ? 1 : 0.78)
      }
    } else if (u && u.hide <= 0) {
      this.strike(u, m, 1)
    }
    if (k === 'storm' && m.branch !== 'b' && m.jump < (m.branch === 'a' ? 5 : 2)) {
      const previous = [...m.previous, m.target]
      let next: Unit | undefined,
        best = 166 * 166
      for (const v of this.s.units) {
        if (v.hp <= 0 || v.hide > 0 || previous.includes(v.id)) continue
        const d = distance2(v, pos)
        if (d <= best) {
          next = v
          best = d
        }
      }
      if (next) {
        const d = unitMid(next)
        this.emit({
          type: 'shot',
          key: k,
          ...(u ? unitMid(u) : { x: pos.x, y: pos.y }),
          tx: d.x,
          ty: d.y,
          duration: 0.055,
          rank: m.rank,
          follow: next,
        })
        this.s.missiles.push({
          ...m,
          previous,
          x: next.x,
          y: next.y,
          target: next.id,
          time: 0.055,
          hit: m.hit * (m.branch === 'a' ? 0.85 : 0.72),
          jump: m.jump + 1,
        })
      }
    }
  }
  private strike(u: Unit, m: Missile, mult: number) {
    const k = m.kind,
      branch = m.branch,
      b = this.b
    let hit = m.hit * mult
    const el = towers[k].element
    if (k === 'bow' && branch === 'b' && (u.boss || u.elite)) hit *= 1.65
    if (k === 'sun' && branch === 'b' && u.hp * 2 < u.max) hit *= 2.3
    if (k === 'mortar' && branch === 'b' && m.target === u.id) hit *= 2
    if (k === 'mortar') u.shred = 4
    if (k === 'bell' && !u.boss && m.shot % (branch === 'a' ? 2 : 3) === 0) this.shove(u, 48)
    if (k === 'fire') {
      u.burn = branch === 'a' ? 5 : 2.5
      u.ember = Math.max(u.ember, hit * 0.185 * b.burns)
      u.burntBy = m.turret
    }
    if (k === 'frost') {
      u.slow = 2
      u.chill = clamp(0.38 + b.slow, 0, 0.8)
      if (branch === 'b' && m.shot % 3 === 0) u.frozen = Math.max(u.frozen, u.boss ? 0.36 : 1)
    }
    if (k === 'storm') u.heat = 2
    if (k === 'plague') {
      const dose = hit * 0.44 * b.poison
      u.toxic = Math.min(u.toxic + dose, Math.max(dose * 5, u.toxic))
      u.venom = 5
      u.poisonedBy = m.turret
      if (branch === 'b') u.corrosion = 5
      if (branch === 'a') u.infection = true
    }
    if (m.crit && b.bleed) {
      u.tear = 2
      u.bleed = Math.max(u.bleed, (hit * b.bleed) / 2)
      u.tornBy = m.turret
    }
    this.hurt(
      u,
      hit,
      el,
      m.turret,
      m.crit,
      false,
      k === 'storm' && branch === 'b' ? 1 : 0,
      k === 'mortar' && branch === 'b',
    )
    this.reaction(u, el, hit, m.turret)
  }
  private fire(t: Tower) {
    const s = this.s,
      k = t.kind,
      r = this.range(k, t.rank, t.branch)
    let u: Unit | undefined,
      score = -Infinity
    const targets: Unit[] = []
    for (const v of s.units) {
      if (v.hp <= 0 || v.hide > 0 || !inside(t, v, r)) continue
      targets.push(v)
      const focus = v.id === s.focus
      const value = focus
        ? Infinity
        : t.target === 'first'
          ? v.distance
          : t.target === 'strong'
            ? v.hp + v.shield
            : t.target === 'last'
              ? -v.distance
              : -v.hp - v.shield
      if (value > score) {
        u = v
        score = value
      }
    }
    if (!u) return
    t.shots++
    t.timer = this.interval(t)
    t.muzzle = 0.2
    t.face = u.x > t.x ? 1 : -1
    this.sound('shot-' + k, t.x)
    if (k === 'bell') {
      this.effect(k, t, r, 'impact')
      for (const v of targets) this.arm(t, v)
    } else {
      this.arm(t, u)
      if (k === 'bow' && t.branch === 'a') {
        const v = targets.find(v => v !== u)
        if (v) this.arm(t, v, 0.8)
      } else if (k === 'fire' && t.branch === 'b' && t.shots % 2 === 0) {
        this.arm(
          t,
          targets.reduce((a, b) => (a.distance < b.distance ? a : b)),
        )
      }
    }
  }

  cooldown(id: SpellId) {
    return spells[id].cd * this.b.cooldown
  }
  cast(id: SpellId, point?: Point) {
    const s = this.s,
      b = this.b,
      spell = spells[id]
    if (s.mode !== 'combat' || !s.kit.spells.includes(id) || s.cooldown[id]) return false
    if (spell.radius && (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y))) return false
    if (id === 'heal' && s.health >= s.max) return false
    const origin = spell.radius
      ? point!
      : id === 'ward' || id === 'heal'
        ? this.area.path.at(this.area.path.length)
        : { x: 800, y: 445 }
    const targets = s.units.filter(u => u.hp > 0 && (!spell.radius || inside(u, origin, spell.radius)))
    if (id === 'chain' && !targets.length) return false
    s.spells++
    s.cooldown[id] = this.cooldown(id)
    this.sound('spell-' + id, origin.x)
    this.effect(id, origin, spell.radius || 130)
    const power = (Math.pow(1.116, Math.min(s.wave - 1, 39)) + 0.042 * (s.wave - 1)) * b.power
    switch (id) {
      case 'meteor':
        for (const u of targets) {
          u.burn = 4 * b.spellTime
          u.ember = Math.max(u.ember, 10 * power * b.burns)
          u.burntBy = 0
          this.hurt(u, 125 * power * b.fire, 'fire', 0)
          this.reaction(u, 'fire', 105 * power, 0)
        }
        break
      case 'freeze':
        for (const u of targets) {
          u.frozen = Math.max(u.frozen, (u.boss ? 1.6 : 4) * b.spellTime)
          this.reaction(u, 'frost', 65 * power, 0)
        }
        break
      case 'heal':
        s.health = Math.min(s.health + 4, s.max)
        break
      case 'curse':
        for (const u of targets) u.doom = 8 * b.spellTime
        break
      case 'haste':
        s.haste = 9 * b.spellTime
        break
      case 'ward':
        s.ward = 5 * b.spellTime
        for (const t of s.towers) t.stun = 0
        break
      case 'void':
        for (const u of targets) {
          this.shove(u, u.boss ? 65 : 270)
          this.hurt(u, 50 * power * b.abyss, 'abyss', 0)
          this.reaction(u, 'abyss', 60 * power, 0)
        }
        break
      case 'chain':
        targets.sort((a, b) => b.distance - a.distance)
        for (const u of targets.slice(0, 12)) {
          const pt = unitMid(u)
          this.emit({
            type: 'shot',
            key: 'storm',
            x: u.x - 73,
            y: u.y - 285,
            tx: pt.x,
            ty: pt.y,
            duration: 0.1,
            rank: 5,
          })
          this.hurt(u, 65 * power * b.shock * (targets.length === 1 ? 2 : 1), 'shock', 0)
          this.reaction(u, 'shock', 65 * power, 0)
        }
        break
    }
    if (s.kit.echo === 'furnace') {
      let target: Unit | undefined
      for (const v of s.units) if (v.hp > 0 && (!target || target.hp < v.hp)) target = v
      if (target) {
        this.effect('meteor', target, 79)
        this.text({ x: target.x, y: target.y - target.size }, echoes.furnace.name, '#ffb074', true)
        const heat = target.max * (target.boss ? 0.02 : 0.16)
        this.hurt(target, heat, 'fire', 0)
        this.reaction(target, 'fire', heat, 0)
      }
    }
    return true
  }
  parry() {
    const s = this.s,
      u = this.boss
    if (s.mode !== 'combat' || !u || u.cast <= 0 || s.parryLock > 0) return false
    if (u.cast > this.parryTime) {
      s.parryLock = u.cast + 0.08
      this.sound('error')
      this.text({ x: u.x, y: u.y - u.size }, 'Zu früh', '#ff9983', true)
      return false
    }
    s.parries++
    u.cast = 0
    u.stagger = 1.6
    u.vulnerable = 4
    u.timer = u.phase === 1 ? 6.6 : 4.7
    s.gold += this.b.goldOnParry
    this.effect('parry', unitMid(u), 182)
    this.sound('parry', u.x)
    this.text({ x: u.x, y: u.y - u.size }, 'Pariert!', '#ffdf94', true)
    this.hurt(u, u.max * 0.035, 'true', 0, false, true)
    return true
  }
  private judgment(u: Unit) {
    const s = this.s,
      second = u.phase === 2
    const stun = (t: Tower, n: number) => {
      t.stun = Math.max(t.stun, n * this.b.stun)
    }
    this.effect('boss-' + u.kind, u, 220)
    this.sound('break', u.x)
    this.text({ x: u.x, y: u.y - u.size }, foes[u.kind].cast || '', '#ff8170', true)
    switch (u.kind) {
      case 'bell':
        for (const t of s.towers) if (second || inside(t, u, 360)) stun(t, 3)
        break
      case 'widow':
        for (let i = 0; i < (second ? 5 : 3); i++)
          this.spawn('brood', 0.82, false, u.distance + 32 + i * 40, false)
        break
      case 'stag':
        s.blizzard = 5
        if (second) u.shield = Math.min(u.shield + u.max * 0.055, u.max * 0.18)
        break
      case 'furnace':
        this.lose(second ? 4 : 2, u.kind, false)
        break
      case 'serpent':
        u.flipped = !u.flipped
        u.shield = Math.min(u.shield + u.max * (second ? 0.085 : 0.05), u.max * 0.25)
        break
      case 'saint':
        if (second)
          for (let i = 0; i < 2; i++) this.spawn('archon', 0.65, false, u.distance - 65 - i * 72, false)
        for (const t of s.towers) stun(t, 3)
        this.lose(3, u.kind, false)
        break
    }
    u.timer = second ? 4.7 : 6.6
  }
  private trick(u: Unit) {
    const s = this.s
    u.timer = 6
    switch (u.kind) {
      case 'wraith':
        u.hide = 1.1
        u.haste = 1.1
        break
      case 'acolyte':
        u.timer = 4
        for (const v of s.units)
          if (v.hp > 0 && v !== u && inside(u, v, 205) && v.hp < v.max) {
            v.hp = Math.min(v.max, v.hp + v.max * (v.boss ? 0.035 : 0.14) * (v.venom > 0 ? 0.3 : 1))
            this.effect('heal', v, 38)
          }
        break
      case 'leech': {
        const id = s.kit.spells.reduce((a, b) => ((s.cooldown[a] || 0) <= (s.cooldown[b] || 0) ? a : b))
        if (id) s.cooldown[id] = Math.min(this.cooldown(id), (s.cooldown[id] || 0) + 2)
        this.text({ x: u.x, y: u.y - u.size }, '+2 s', '#e2a0ff')
        break
      }
      case 'charger':
        u.haste = 1.65
        break
      case 'oracle':
        u.timer = 5
        for (const v of s.units)
          if (v.hp > 0 && inside(u, v, 188)) {
            v.shield = Math.max(v.shield, v.max * (v.boss ? 0.028 : 0.18))
            this.effect('ward', v, 39)
          }
        break
      case 'reaper':
        u.timer = 5
        this.effect('void', u, 52)
        u.distance += 122
        break
    }
    u.cast = 0.65
  }
  private walk(u: Unit, dt: number, leaders: Unit[]) {
    const s = this.s
    if (u.hp <= 0) return
    if (u.burn > 0) this.hurt(u, Math.min(u.burn, dt) * u.ember, 'fire', u.burntBy, false, true)
    if (u.venom > 0) this.hurt(u, Math.min(u.venom, dt) * u.toxic, 'blight', u.poisonedBy, false, true)
    if (u.tear > 0) this.hurt(u, Math.min(u.tear, dt) * u.bleed, 'true', u.tornBy, false, true)
    if (u.hp <= 0) return
    if (s.plan.omen === 'blood' && u.venom <= 0) u.hp = Math.min(u.max, u.hp + dt * u.max * 0.01)
    u.age += dt
    const enraged = relentless(u)
    if (enraged) {
      if (u.age - dt <= (u.boss ? 75 : 45)) this.text(unitMid(u), 'Raserei', '#ff8b67', true)
      u.slow = u.frozen = 0
    }
    for (const key of timers) if (u[key] > 0) u[key] = Math.max(0, u[key] - dt)
    if (!u.burn) u.ember = 0
    if (!u.venom) {
      u.toxic = 0
      u.infection = false
    }
    if (u.boss) {
      // A spell may halt walking. The counter window stays synchronized to
      // the audible cue even when the player freezes the boss during a cast.
      if (u.cast > 0) {
        const prev = u.cast
        u.cast = Math.max(0, u.cast - dt)
        if (prev > this.parryTime && u.cast <= this.parryTime && !s.parryLock) this.sound('window')
        if (!u.cast) this.judgment(u)
      } else if (!u.frozen && !u.stagger) {
        u.timer -= dt
        if (u.timer <= 0) {
          u.cast = TELEGRAPH
          this.sound('cast', u.x)
        }
      }
    } else {
      u.cast = Math.max(0, u.cast - dt)
      if (!u.frozen && !u.stagger) {
        u.timer -= dt
        if (u.timer <= 0 && activeMinions.has(u.kind)) this.trick(u)
      }
    }
    if (s.mode !== 'combat' || u.frozen || u.stagger) return
    let speed = enraged ? Math.max(u.move, 100) : u.move
    if (u.cast > 0 && u.boss) speed *= 0.32
    if (u.haste) speed *= u.kind === 'charger' ? 2.2 : 1.55
    if (u.slow) speed *= 1 - u.chill * (u.boss ? 0.5 : u.kind === 'warden' ? 0.2 : 1)
    if (leaders.some(v => v !== u && v.hp > 0 && inside(u, v, 205))) speed *= 1.28
    u.distance += speed * dt
    u.walk += speed * dt
    Object.assign(u, this.area.path.at(u.distance))
    if (s.kit.echo === 'stag' && !s.winterCast && u.distance >= this.area.path.length / 2) {
      s.winterCast = true
      this.effect('freeze', u, 205)
      this.text(unitMid(u), echoes.stag.name, '#aaefff', true)
      for (const v of s.units)
        if (v.hp > 0 && !relentless(v)) {
          v.frozen = Math.max(v.frozen, v.boss ? 1.5 : 3.5)
        }
    }
    if (u.distance >= this.area.path.length) {
      u.hp = 0
      if (s.focus === u.id) s.focus = 0
      this.lose(u.loss, u.kind, true)
    }
  }
  step(dt = TICK) {
    const s = this.s
    if (s.mode !== 'combat') return
    s.time += dt
    s.clock += dt
    s.parryLock = Math.max(0, s.parryLock - dt)
    s.ward = Math.max(0, s.ward - dt)
    s.haste = Math.max(0, s.haste - dt)
    s.blizzard = Math.max(0, s.blizzard - dt)
    this.reduceCooldown(dt)
    while (s.cursor < s.plan.sum && s.plan.list[s.cursor].at <= s.clock) {
      const event = s.plan.list[s.cursor++]
      this.spawn(event.kind, event.scale, event.elite)
    }
    for (let i = s.missiles.length - 1; i >= 0; i--) {
      const m = s.missiles[i]
      m.time -= dt
      if (m.time <= 0) {
        s.missiles.splice(i, 1)
        this.resolve(m)
      }
    }
    const leaders = s.units.filter(u => u.kind === 'archon')
    const count = s.units.length
    for (let i = 0; i < count; i++) {
      this.walk(s.units[i], dt, leaders)
      if (s.mode !== 'combat') return
    }
    s.units = s.units.filter(u => u.hp > 0)
    for (const t of s.towers) {
      t.muzzle = Math.max(0, t.muzzle - dt)
      t.stun = Math.max(0, t.stun - dt)
      if (!t.stun) {
        t.timer = Math.max(0, t.timer - dt)
        if (!t.timer) this.fire(t)
      }
    }
    if (s.cursor === s.plan.sum && !s.units.length) this.complete()
  }
}
const bossCurve: Record<number, number> = { 5: 1.38, 10: 1.38, 15: 1.04, 20: 1.3, 25: 1.7, 30: 2.45 }
export const bossPower = (w: number) => bossCurve[w] ?? 1.8
export const relentless = (u: Unit) => u.age > (u.boss ? 75 : 45)
const timers = [
  'heat',
  'slow',
  'burn',
  'venom',
  'tear',
  'flash',
  'corrosion',
  'combo',
  'shred',
  'doom',
  'vulnerable',
  'frozen',
  'stagger',
  'haste',
  'hide',
] as const
const activeMinions = new Set<Kind>(['wraith', 'acolyte', 'leech', 'charger', 'oracle', 'reaper'])
