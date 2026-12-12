import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blank, parseSave } from '../src/save'
import { newProfile } from '../src/data/progression'
import { Game } from '../src/sim/game'
import { planWave } from '../src/sim/waves'
import {
  HOUR,
  STOKE_COOLDOWN,
  STOKE_TIME,
  away,
  buildings,
  canCollect,
  capacity,
  collect,
  dispatch,
  exchange,
  expand,
  flameLeft,
  foundCourt,
  offer,
  offerings,
  previewCourt,
  reached,
  recharge,
  roads,
  settleCourt,
  stewardMayStart,
  stoke,
  tithe,
  trips,
  unclaimed,
  value,
  waveEmbers,
  type Offering,
} from '../src/sim/court'

const start = 1_700_000_000_000
const restore = (data: unknown) => parseSave(JSON.stringify(data))

test('a single offline interval equals frequent ticks and collections, down to fractions and partial trips', () => {
  const c = foundCourt(start),
    p = newProfile()
  assert.ok(dispatch(c, 0, 0, start))
  assert.ok(stoke(c, start))
  const original = structuredClone(c)
  const end = start + HOUR + 17_271
  const projected = previewCourt(c, end)
  assert.deepEqual(c, original)
  assert.equal(projected.coal, value(c, 0) * (end - start + STOKE_TIME))
  assert.equal(projected.water, value(c, 1) * (end - start + STOKE_TIME))
  assert.equal(projected.routes[0].work, end - start)
  const expected = unclaimed(projected)
  assert.deepEqual(collect(projected, newProfile(), end), expected)
  assert.deepEqual(c, original, 'collecting a projected result must never alter permanent counters')
  for (let t = start; t < end; t += 3789) collect(c, p, t)
  collect(c, p, end)
  assert.deepEqual(c.claimed, expected)
  assert.equal(c.embers, original.embers + expected.embers)
  assert.equal(p.souls, expected.souls)
  assert.equal(p.earned, expected.souls)
  assert.equal(c.coal, projected.coal)
  assert.equal(c.water, projected.water)
  assert.deepEqual(c.routes, projected.routes)
  assert.equal(collect(c, p, end), null)
})

test('a save during a boost preserves the cooldown and the last fraction before a payout', () => {
  const data = { ...blank(), court: foundCourt(start) }
  const c = data.court
  assert.ok(stoke(c, start))
  const first = Math.ceil(HOUR / (2 * value(c, 0)))
  assert.equal(collect(c, data.profile, start + first - 1), null)
  const re = restore(data)
  assert.ok(!stoke(re.court, re.court.at))
  assert.equal(collect(re.court, re.profile, start + first)?.embers, 1)
  assert.equal(recharge(re.court), STOKE_COOLDOWN - first)
  assert.equal(flameLeft(re.court), STOKE_TIME - first)
  assert.deepEqual(restore(re), re)
})

test('stoking obeys exact boundaries and upgrades only pay the higher rate from the purchase onwards', () => {
  const c = foundCourt(start)
  const half = STOKE_TIME / 2
  const rate = value(c, 0)
  assert.ok(stoke(c, start))
  assert.ok(expand(c, 0, 0, start + half))
  assert.equal(flameLeft(c), half)
  assert.equal(c.coal, rate * half * 2)
  settleCourt(c, start + STOKE_TIME + 1)
  assert.equal(flameLeft(c), 0)
  assert.equal(c.coal, rate * half * 2 + value(c, 0) * (half * 2 + 1))
  assert.equal(stoke(c, start + STOKE_COOLDOWN - 1), false)
  assert.equal(recharge(c), 1)
  assert.ok(stoke(c, start + STOKE_COOLDOWN))
  assert.equal(flameLeft(c), STOKE_TIME)
})

test('the vault discards overshoot, including on expansion, and clock rollback cannot replay production', () => {
  const c = foundCourt(start),
    p = newProfile()
  assert.ok(dispatch(c, 0, 0, start))
  const cap = capacity(c),
    end = start + 80 * cap
  const before = previewCourt(c, start + cap)
  assert.equal(stoke(before, before.at), false)
  assert.ok(expand(c, 2, 0, end))
  assert.ok(capacity(c) > cap)
  assert.equal(c.stored, cap)
  assert.equal(c.routes[0].work, cap)
  assert.deepEqual(collect(c, p, end), unclaimed(before))
  assert.equal(c.stored, 0)
  const after = structuredClone(c)
  for (const t of [NaN, Infinity, start, end - 1, end]) settleCourt(c, t)
  assert.deepEqual(c, after)
  assert.ok(!canCollect(c))
  settleCourt(c, end + HOUR)
  assert.equal(c.stored, HOUR)
  assert.equal(c.coal, HOUR * value(c, 0))
})

test('patrol slots and gates are enforced, recall keeps partial journeys and claim pays stopped routes once', () => {
  const c = foundCourt(start),
    p = newProfile()
  p.best = 30
  assert.ok(!dispatch(c, 1, roads[1].gate - 1, start))
  assert.ok(dispatch(c, 0, p.best, start))
  assert.ok(!dispatch(c, 1, p.best, start))
  c.embers = buildings[3].costs[0]
  assert.ok(!expand(c, 3, 0, start))
  assert.ok(expand(c, 3, p.best, start))
  assert.equal(c.embers, 0)
  assert.ok(!expand(c, 3, p.best, start))
  const half = roads[0].time / 2
  assert.ok(dispatch(c, 1, p.best, start + half))
  assert.equal(away(c), 2)
  assert.ok(dispatch(c, 0, p.best, start + 3 * half))
  const t = start + roads[1].time + half
  const re = restore({ ...blank(), court: c, profile: p })
  settleCourt(re.court, t)
  assert.equal(trips(re.court, 0), 1)
  assert.equal(trips(re.court, 1), 1)
  const gains = collect(re.court, re.profile, t)!
  assert.equal(gains.journeys, 2)
  assert.equal(gains.souls, Math.floor((value(c, 1) * (t - start)) / HOUR) + roads[0].souls + roads[1].souls)
  assert.equal(re.court.routes[0].work, half)
  assert.equal(collect(re.court, re.profile, t), null)
  assert.ok(dispatch(re.court, 0, p.best, t))
  assert.equal(collect(re.court, re.profile, t + half)?.journeys, 1)
})

test('all building ranks, simultaneous patrols and the longest absence remain serializable', () => {
  const data = blank(),
    c = foundCourt(start)
  data.court = c
  data.profile.best = 30
  for (const [i, b] of buildings.entries()) {
    c.embers += b.costs.reduce((sum, cost) => sum + cost, 0)
    for (const cost of b.costs) {
      const was = c.embers
      assert.ok(expand(c, i, data.profile.best, start))
      assert.equal(c.embers, was - cost)
    }
    assert.ok(!expand(c, i, data.profile.best, start))
  }
  for (const i of roads.keys()) assert.ok(dispatch(c, i, data.profile.best, start))
  assert.ok(stoke(c, start))
  settleCourt(c, start + 1000 * HOUR)
  assert.equal(c.stored, capacity(c))
  assert.ok(c.routes.every(r => r.work === capacity(c)))
  assert.deepEqual(restore(data).court, c)
  collect(c, data.profile, c.at)
  assert.deepEqual(restore(data).court, c)
})

test('old saves keep the exact live run, bank and settings while the initial vault limits migration credit', () => {
  const { profile, options, version } = blank()
  const g = new Game(profile, undefined, 31)
  profile.souls = 37
  options.speed = 3
  options.auto = true
  assert.ok(g.start())
  for (let i = 0; i < 80; i++) g.step()
  const legacy = { profile, run: g.s, version, options, stamp: start }
  const re = restore(legacy)
  assert.deepEqual(re.run, legacy.run)
  assert.deepEqual(re.profile, profile)
  assert.deepEqual(re.options, options)
  settleCourt(re.court, start + 72 * HOUR)
  assert.equal(re.court.stored, capacity(re.court))
  const gains = collect(re.court, re.profile, re.court.at)!
  assert.equal(re.profile.souls, profile.souls + gains.souls)
  assert.deepEqual(restore(re), re)
})

test('invalid court state, work, extra patrols and forged run gifts cannot be imported', () => {
  const data = blank(),
    c = data.court
  data.profile.best = 30
  for (const patch of [
    { at: -1 },
    { fired: c.at + 1 },
    { coal: HOUR },
    { water: -1 },
    { stored: capacity(c) + 1 },
    { levels: [] },
    { levels: [0, 0, 0, 999] },
    { embers: 1.5 },
    { claimed: {} },
    { routes: c.routes.map(r => ({ ...r, work: capacity(c) + 1 })) },
    { routes: c.routes.map(r => ({ ...r, active: true })) },
    { orders: { ...c.orders, doctrine: 'constructor' } },
    { orders: { ...c.orders, repeat: 1 } },
    { orders: { ...c.orders, bosses: 'never' } },
  ])
    assert.throws(() => restore({ ...data, court: { ...c, ...patch } }), JSON.stringify(patch))
  const run = new Game(data.profile).s
  for (const patch of [{ offering: 'unknown' }, { offering: 'toString' }, { embers: -1 }])
    assert.throws(() => restore({ ...data, run: { ...run, ...patch } }))
  c.levels[3] = 1
  data.profile.best = 0
  assert.throws(() => restore(data))
})

test('one gift per run survives equipment changes and reloading without reapplying or charging twice', () => {
  for (const id of Object.keys(offerings) as Offering[]) {
    const data = blank(),
      c = data.court,
      g = new Game(data.profile)
    const { gold, health, rerolls } = g.s
    c.embers = offerings[id].cost - 1
    assert.ok(!offer(c, g, id))
    c.embers++
    assert.ok(offer(c, g, id))
    assert.equal(c.embers, 0)
    c.embers = 1000
    assert.ok(!offer(c, g, 'purse'))
    for (let i = 0; i < 2; i++) assert.ok(g.refreshKit())
    assert.equal(c.embers, 1000)
    const restored = restore({ ...data, run: g.s })
    const copy = new Game(restored.profile, restored.run!)
    assert.equal(copy.s.gold, gold + (id === 'purse' ? 55 : 0))
    assert.equal(copy.s.rerolls, rerolls + (id === 'scroll' ? 2 : 0))
    assert.equal(copy.s.health, health + (id === 'heart' ? 5 : 0))
    assert.equal(copy.s.max, copy.b.life)
    if (id === 'heart') {
      copy.s.health -= 8
      copy.s.mode = 'choice'
      copy.s.offer = ['lamb', 'coil', 'needle']
      assert.ok(copy.take('lamb'))
      assert.equal(copy.s.max, health + 10)
      assert.equal(copy.s.health, health + 5)
    }
    assert.equal(new Game(g.p).s.offering, undefined)
  }
})

test('exchange credits permanent currency only, and gifts are locked in combat', () => {
  const c = foundCourt(start),
    g = new Game(newProfile())
  c.embers = tithe.embers
  assert.ok(g.start())
  assert.ok(!offer(c, g, 'purse'))
  assert.ok(exchange(c, g.p))
  assert.ok(!exchange(c, g.p))
  assert.equal(g.p.souls, tithe.souls)
  assert.equal(g.p.earned, tithe.souls)
  assert.equal(g.s.souls, 0)
  assert.equal(c.embers, 0)
})

test('wave events grant embers exactly once, including a boss wave and reload before completion', () => {
  const g = new Game(newProfile(), undefined, 53)
  const paid: number[] = []
  g.s.gold = 3000
  for (const i of [1, 4, 8, 2, 3]) assert.ok(g.build(i, i % 2 ? 'frost' : 'fire'))
  const listen = (game: Game) => {
    game.emit = e => {
      if (e.type === 'embers') paid.push(e.amount)
    }
  }
  listen(g)
  assert.ok(g.start())
  for (let i = 0; i < 3000; i++) g.step()
  assert.deepEqual(paid, [waveEmbers(1)])
  g.s.wave = 5
  g.s.cleared = 4
  g.s.plan = planWave(5, g.s.seed)
  assert.ok(g.start())
  for (let i = 0; i < 120; i++) g.step()
  const data = restore({ ...blank(), profile: g.p, run: g.s })
  const copy = new Game(data.profile, data.run!)
  listen(copy)
  for (let i = 0; i < 5000; i++) copy.step()
  assert.deepEqual(paid, [waveEmbers(1), waveEmbers(5)])
  assert.equal(copy.s.embers, paid[0] + paid[1])
  assert.equal(reached(copy), 5)
  // Current progress opens routes even before the record is banked.
  assert.equal(copy.p.best, 0)
  assert.ok(dispatch(data.court, 2, reached(copy), data.court.at))
  assert.deepEqual(restore(data).court, data.court)
  assert.ok(copy.finish())
  assert.equal(paid.length, 2)
})

test('saved steward orders start known bosses only when both the kill and the wave record exist', () => {
  const data = blank(),
    g = new Game(data.profile)
  data.court.orders = {
    doctrine: 'frost',
    building: false,
    casting: true,
    relics: false,
    bosses: 'known',
    repeat: true,
  }
  const orders = restore(data).court.orders
  assert.deepEqual(orders, data.court.orders)
  assert.ok(stewardMayStart(g, orders))
  g.s.wave = 5
  g.s.cleared = 4
  g.s.plan = planWave(5, g.s.seed)
  g.p.best = 5
  assert.ok(!stewardMayStart(g, orders))
  g.p.slain.bell = 1
  assert.ok(stewardMayStart(g, orders))
  assert.ok(!stewardMayStart(g, { ...orders, bosses: 'stop' }))
  g.s.wave = 35
  g.s.cleared = 34
  g.s.plan = planWave(35, g.s.seed)
  assert.ok(!stewardMayStart(g, orders))
  assert.ok(stewardMayStart(g, { ...orders, bosses: 'all' }))
  assert.ok(g.start())
  assert.ok(!stewardMayStart(g, { ...orders, bosses: 'all' }))
})
