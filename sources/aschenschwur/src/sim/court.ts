import type { Profile } from '../data/progression'
import { bosses, type Boss } from '../data/bestiary'
import type { Game } from './game'
import type { Doctrine } from './steward'

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const STOKE_TIME = 5 * MINUTE
export const STOKE_COOLDOWN = 30 * MINUTE

export const buildings = [
  {
    name: 'Köhlerei',
    unit: 'Glut pro Stunde',
    text: 'Der Ofen liefert Glut. Damit erweiterst du den Hof und kaufst Gaben für deine Wacht.',
    rates: [120, 160, 210, 270, 340, 420, 520, 650, 800],
    costs: [15, 90, 280, 800, 2300, 6400, 12900, 26000],
    gates: [0, 0, 2, 4, 6, 9, 12, 15],
  },
  {
    name: 'Seelenquell',
    unit: 'Seelen pro Stunde',
    text: 'Aus dem Wasser steigen Seelen auf. Hole sie ab und lerne im Schrein neue Talente.',
    rates: [6, 10, 14, 18, 22, 26, 30, 36, 44],
    costs: [15, 100, 315, 950, 2600, 7000, 14000, 32000],
    gates: [0, 0, 2, 5, 8, 10, 15, 20],
  },
  {
    name: 'Gewölbe',
    unit: 'Stunden Vorrat',
    text: 'Hier lagern Erträge und Beute. Ein volles Gewölbe nimmt erst nach dem Abholen wieder etwas an.',
    rates: [4, 8, 12, 24, 36, 48],
    costs: [20, 230, 1100, 4800, 18000],
    gates: [0, 0, 3, 5, 10],
  },
  {
    name: 'Wachhaus',
    unit: 'Trupps',
    text: 'Jeder Trupp kann einen Weg erkunden. Die Leute brechen nach jeder Rückkehr von selbst wieder auf.',
    rates: [1, 2, 3],
    costs: [150, 1500],
    gates: [3, 10],
  },
]
export const roads = [
  {
    name: 'Aschenpfad',
    gate: 0,
    time: 2 * MINUTE,
    embers: 3,
    souls: 0,
    text: 'Die Köhler zeigen euch die verborgenen Meiler im Wald.',
  },
  {
    name: 'Versunkene Kapelle',
    gate: 2,
    time: 20 * MINUTE,
    embers: 6,
    souls: 3,
    text: 'Aus der Tiefe ruft noch immer der Chor der Ertrunkenen.',
  },
  {
    name: 'Kronscharte',
    gate: 5,
    time: 2 * HOUR,
    embers: 120,
    souls: 16,
    text: 'Hoch im Pass bewachen die letzten Reiter den Schatz der Krone.',
  },
]

export const offerings = {
  purse: { name: 'Zollbeutel', effect: 'Sofort 55 Gold für Türme und Ausbauten.', cost: 35 },
  scroll: { name: 'Orakelrolle', effect: 'Würfle das Reliktangebot zweimal zusätzlich neu aus.', cost: 50 },
  heart: { name: 'Glutkelch', effect: 'Erhöht deine aktuellen und maximalen Leben um 5.', cost: 75 },
} as const
export type Offering = keyof typeof offerings
export const tithe = { embers: 300, souls: 5 }
export const altarCost = 3500
export const spirits: Record<Boss, string> = {
  bell: '+90 Glut und +3 Seelen pro Stunde.',
  widow: '+6 Seelen pro Stunde für jeden Trupp auf Reisen.',
  stag: '+24 Seelen pro Stunde. Die Köhlerei verliert die Hälfte ihres Grundertrags.',
  furnace: '+300 Glut pro Stunde. Der Quell verliert die Hälfte seines Grundertrags.',
  serpent: 'Pro Stunde bringt jeder freie Trupp 125 Glut, jeder reisende 4 Seelen.',
  saint: 'Köhlerei und Quell liefern zusätzlich die Hälfte ihres Grundertrags.',
}
export type BossOrder = 'stop' | 'known' | 'all'
export interface Orders {
  doctrine: Doctrine
  building: boolean
  casting: boolean
  relics: boolean
  bosses: BossOrder
  repeat: boolean
}
export interface Court {
  // All rewards use integers. A numerator of HOUR means one whole resource.
  // Never round at a save boundary, even when the browser sleeps for days.
  at: number
  stored: number
  coal: number
  water: number
  embers: number
  levels: number[]
  spirits: Boss[]
  altar: boolean
  fired: number
  routes: { active: boolean; work: number }[]
  orders: Orders
  claimed: { embers: number; souls: number; journeys: number }
}
export function foundCourt(now = Date.now()): Court {
  return {
    at: now,
    stored: 0,
    coal: 0,
    water: 0,
    embers: 20,
    fired: 0,
    levels: buildings.map(() => 0),
    spirits: [],
    altar: false,
    routes: roads.map(() => ({ active: false, work: 0 })),
    orders: {
      doctrine: 'balance',
      building: true,
      casting: true,
      relics: true,
      bosses: 'known',
      repeat: false,
    },
    claimed: { embers: 0, souls: 0, journeys: 0 },
  }
}
export const value = (c: Court, i: number) => buildings[i].rates[c.levels[i]]
export const capacity = (c: Court) => value(c, 2) * HOUR
export const away = (c: Court) => c.routes.filter(r => r.active).length
export const spiritCount = (p: Profile) => bosses.filter(id => p.slain[id]).length
export const spiritSlots = (c: Court) => (c.altar ? 2 : 1)
// Hourly bonuses are additive against building output. They cannot change
// capacity or multiply each other when a slot is reassigned mid-session.
export function production(c: Court) {
  const fire = value(c, 0),
    spring = value(c, 1)
  let embers = fire,
    souls = spring
  for (const id of c.spirits) {
    switch (id) {
      case 'bell':
        embers += 90
        souls += 3
        break
      case 'widow':
        souls += 6 * away(c)
        break
      case 'stag':
        embers -= fire / 2
        souls += 24
        break
      case 'furnace':
        embers += 300
        souls -= spring / 2
        break
      case 'serpent':
        embers += 125 * (value(c, 3) - away(c))
        souls += 4 * away(c)
        break
      case 'saint':
        embers += fire / 2
        souls += spring / 2
        break
    }
  }
  return { embers, souls }
}
export function bindSpirit(c: Court, p: Profile, id: Boss, now = Date.now()) {
  if (!bosses.includes(id) || !p.slain[id]) return false
  settleCourt(c, now)
  const index = c.spirits.indexOf(id)
  if (index >= 0) c.spirits.splice(index, 1)
  else {
    if (c.spirits.length === spiritSlots(c)) c.spirits.shift()
    c.spirits.push(id)
  }
  return true
}
export function raiseAltar(c: Court, p: Profile) {
  if (c.altar || c.embers < altarCost || spiritCount(p) < 2) return false
  c.embers -= altarCost
  c.altar = true
  return true
}
export const flameLeft = (c: Court) => (c.fired ? Math.max(0, c.fired + STOKE_TIME - c.at) : 0)
export const recharge = (c: Court) => (c.fired ? Math.max(0, c.fired + STOKE_COOLDOWN - c.at) : 0)

// Advance once, independently of the number of waves, frames or trips.
// Uncollected production and routes each keep their own bounded time. At
// capacity the time cursor still advances, so old idle time cannot be replayed.
export function settleCourt(c: Court, now = Date.now()) {
  if (!Number.isSafeInteger(now) || now <= c.at) return
  const dt = now - c.at
  const cap = capacity(c)
  const paid = Math.min(dt, cap - c.stored)
  const boosted = paid + Math.min(paid, flameLeft(c))
  const rates = production(c)
  c.coal += boosted * rates.embers
  c.water += boosted * rates.souls
  c.stored += paid
  // Only newly earned time counts against the shared cap. The unfinished
  // part from the previous collection survives even a fully saturated vault.
  for (const r of c.routes) if (r.active) r.work += paid
  c.at = now
}

export function previewCourt(c: Court, now = Date.now()) {
  const view = structuredClone(c)
  settleCourt(view, now)
  return view
}
export const trips = (c: Court, i: number) => Math.floor(c.routes[i].work / roads[i].time)
export function expectedIncome(c: Court) {
  const rates = production(c)
  const factor = flameLeft(c) ? 2 : 1
  let embers = rates.embers * factor,
    souls = rates.souls * factor
  let nextEmber = Infinity,
    nextSoul = Infinity
  c.routes.forEach((r, i) => {
    if (!r.active) return
    const road = roads[i],
      left = road.time - (r.work % road.time)
    embers += (road.embers * HOUR) / road.time
    souls += (road.souls * HOUR) / road.time
    if (road.embers) nextEmber = Math.min(nextEmber, left)
    if (road.souls) nextSoul = Math.min(nextSoul, left)
  })
  return { embers, souls, nextEmber, nextSoul }
}
export function unclaimed(c: Court) {
  let embers = Math.floor(c.coal / HOUR),
    souls = Math.floor(c.water / HOUR),
    journeys = 0
  for (let i = 0; i < roads.length; i++) {
    const n = trips(c, i)
    embers += n * roads[i].embers
    souls += n * roads[i].souls
    journeys += n
  }
  return { embers, souls, journeys }
}
export const canCollect = (c: Court) =>
  c.coal >= HOUR || c.water >= HOUR || roads.some((_, i) => trips(c, i) > 0)
export function collect(c: Court, p: Profile, now = Date.now()) {
  settleCourt(c, now)
  if (!canCollect(c)) return null
  const gains = unclaimed(c)
  c.coal %= HOUR
  c.water %= HOUR
  c.stored = 0
  c.routes.forEach((r, i) => {
    r.work %= roads[i].time
  })
  c.embers += gains.embers
  p.souls += gains.souls
  p.earned += gains.souls
  c.claimed.embers += gains.embers
  c.claimed.souls += gains.souls
  c.claimed.journeys += gains.journeys
  return gains
}
export function stoke(c: Court, now = Date.now()) {
  settleCourt(c, now)
  if (recharge(c) || c.stored >= capacity(c) || c.at < 1) return false
  c.fired = c.at
  return true
}
export function expand(c: Court, index: number, best: number, now = Date.now()) {
  const b = buildings[index],
    rank = c.levels[index]
  if (!b || rank >= b.costs.length || c.embers < b.costs[rank] || best < b.gates[rank]) return false
  // The old rate and old capacity apply right up to the moment of purchase.
  settleCourt(c, now)
  c.embers -= b.costs[rank]
  c.levels[index]++
  return true
}
export function dispatch(c: Court, index: number, best: number, now = Date.now()) {
  const r = c.routes[index]
  if (!r || (!r.active && (best < roads[index].gate || away(c) >= value(c, 3)))) return false
  settleCourt(c, now)
  r.active = !r.active
  return true
}
export function offer(c: Court, g: Game, id: Offering) {
  if (g.s.mode !== 'ready' || g.s.offering || !Object.hasOwn(offerings, id) || c.embers < offerings[id].cost)
    return false
  if (!g.receiveOffering(id)) return false
  c.embers -= offerings[id].cost
  return true
}
export function exchange(c: Court, p: Profile, times = 1) {
  if (![1, 10, 100].includes(times) || c.embers < tithe.embers * times) return false
  c.embers -= tithe.embers * times
  p.souls += tithe.souls * times
  p.earned += tithe.souls * times
  return true
}
// A wave can be cleared before the run itself is banked. The current record
// counts for unlocks, independently of when the user ends a run.
export const reached = (g: Game) => Math.max(g.p.best, g.s.cleared)
export const waveEmbers = (wave: number) => (wave % 5 === 0 ? 15 : 3)
export function stewardMayStart(g: Game, orders: Orders) {
  if (g.s.mode !== 'ready') return false
  if (g.s.wave % 5) return true
  const id = g.s.plan.reveal
  return (
    orders.bosses === 'all' || (orders.bosses === 'known' && g.s.wave <= g.p.best && !!id && !!g.p.slain[id])
  )
}
