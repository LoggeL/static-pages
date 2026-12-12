import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blank, parseSave } from '../src/save'
import { newProfile } from '../src/data/progression'
import { bosses } from '../src/data/bestiary'
import {
  HOUR,
  altarCost,
  bindSpirit,
  buildings,
  capacity,
  collect,
  dispatch,
  foundCourt,
  expectedIncome,
  exchange,
  production,
  raiseAltar,
  settleCourt,
  stoke,
  unclaimed,
} from '../src/sim/court'

const at = 1_798_765_432_100

test('spirits unlock on boss kills, never steal the combat echo and rotate oldest first', () => {
  const c = foundCourt(at),
    p = newProfile()
  p.best = 31
  c.embers = altarCost
  assert.ok(!bindSpirit(c, p, 'bell', at))
  p.slain.bell = 3
  p.kit.echo = 'bell'
  assert.ok(!raiseAltar(c, p))
  assert.ok(bindSpirit(c, p, 'bell', at))
  assert.deepEqual(production(c), { embers: 210, souls: 9 })
  p.slain.widow = 1
  assert.ok(bindSpirit(c, p, 'widow', at))
  assert.deepEqual(c.spirits, ['widow'])
  c.embers--
  assert.ok(!raiseAltar(c, p))
  c.embers++
  assert.ok(raiseAltar(c, p))
  assert.equal(c.embers, 0)
  c.embers = altarCost
  assert.ok(!raiseAltar(c, p))
  assert.equal(c.embers, altarCost)
  assert.ok(bindSpirit(c, p, 'bell', at))
  p.slain.stag = 1
  assert.ok(bindSpirit(c, p, 'stag', at))
  assert.deepEqual(c.spirits, ['bell', 'stag'])
  assert.ok(bindSpirit(c, p, 'bell', at))
  assert.deepEqual(c.spirits, ['stag'])
  assert.equal(p.kit.echo, 'bell')
  const original = { ...blank(), profile: p, court: c }
  assert.deepEqual(parseSave(JSON.stringify(original)), original)
  for (const patch of [
    { spirits: ['bell', 'bell'] },
    { spirits: ['saint'] },
    { spirits: ['hound'] },
    { spirits: ['bell', 'widow'], altar: false },
    { spirits: ['stag', 'bell', 'widow'] },
    { altar: 1 },
  ]) {
    assert.throws(() => parseSave(JSON.stringify({ ...original, court: { ...c, ...patch } })))
  }
})

test('changing a spirit or recalling a party never reprices earlier time', () => {
  const p = newProfile(),
    c = foundCourt(at)
  p.slain = { serpent: 1, widow: 1, stag: 1 }
  assert.ok(bindSpirit(c, p, 'serpent', at))
  assert.deepEqual(production(c), { embers: 245, souls: 6 })
  assert.ok(dispatch(c, 0, 0, at + HOUR))
  assert.deepEqual(production(c), { embers: 120, souls: 10 })
  assert.ok(bindSpirit(c, p, 'widow', at + HOUR * 2))
  assert.deepEqual(production(c), { embers: 120, souls: 12 })
  assert.ok(dispatch(c, 0, 0, at + HOUR * 3))
  assert.ok(bindSpirit(c, p, 'stag', at + HOUR * 3))
  assert.deepEqual(production(c), { embers: 60, souls: 30 })
  assert.deepEqual(collect(c, p, at + HOUR * 4), {
    embers: 245 + 120 + 120 + 60 + 180,
    souls: 6 + 10 + 12 + 30,
    journeys: 60,
  })
})

test('all pairs and production ranks use integral time units with either number of active trips', () => {
  const data = blank()
  const p = data.profile
  p.best = 36
  for (const id of bosses) p.slain[id] = 1
  for (let i = 0; i < bosses.length; i++)
    for (let j = 0; j < i; j++) {
      for (let n = 0; n < buildings[0].rates.length; n++)
        for (let k = 0; k < 4; k++) {
          const c = (data.court = foundCourt(at))
          c.altar = true
          c.spirits = [bosses[i], bosses[j]]
          c.levels = [n, n, 5, 2]
          for (let t = 0; t < k; t++) assert.ok(dispatch(c, t, p.best, at))
          const rate = production(c)
          assert.ok([rate.embers, rate.souls].every(x => Number.isSafeInteger(x) && x > 0))
          assert.ok(stoke(c, at))
          settleCourt(c, at + 179789)
          assert.deepEqual(parseSave(JSON.stringify(data)).court, c)
          settleCourt(c, at + capacity(c) * 2)
          const reward = unclaimed(c)
          assert.ok(reward.souls > 0 && reward.embers > 0)
          c.spirits = []
          assert.deepEqual(parseSave(JSON.stringify(data)).court, c)
        }
    }
})

test('a late patrol cannot earn new loot after offline storage has reached its limit', () => {
  const c = foundCourt(at)
  settleCourt(c, at + capacity(c))
  assert.ok(dispatch(c, 0, 0, c.at))
  settleCourt(c, c.at + HOUR)
  assert.equal(c.routes[0].work, 0)
  collect(c, newProfile(), c.at)
  settleCourt(c, c.at + HOUR)
  assert.equal(c.routes[0].work, HOUR)
})

test('hourly forecast includes patrols once, while the fire only doubles production in the yard', () => {
  const c = foundCourt(at)
  assert.ok(dispatch(c, 1, 2, at))
  assert.ok(stoke(c, at))
  assert.deepEqual(expectedIncome(c), { embers: 258, souls: 21, nextEmber: HOUR / 3, nextSoul: HOUR / 3 })
  settleCourt(c, at + HOUR)
  const p = newProfile()
  assert.deepEqual(collect(c, p, c.at), { embers: 148, souls: 15, journeys: 3 })
  c.embers = 33000
  assert.ok(!exchange(c, p, -1))
  assert.ok(!exchange(c, p, 0.5))
  assert.ok(exchange(c, p, 10))
  assert.ok(exchange(c, p, 100))
  assert.ok(!exchange(c, p, 100))
  assert.equal(p.souls, 565)
  assert.equal(p.earned, 565)
  assert.equal(c.embers, 0)
})
test('saves made before spirits retain the original inventory and trips', () => {
  const file = blank()
  file.court.routes[0].active = true
  settleCourt(file.court, file.court.at + HOUR)
  const previous = { ...file, court: { ...file.court, spirits: undefined, altar: undefined } }
  assert.deepEqual(parseSave(JSON.stringify(previous)), file)
})

test('a half-finished two-hour trip survives a full four-hour vault and a reload', () => {
  const file = blank()
  const c = (file.court = foundCourt(at))
  file.profile.best = 5
  assert.ok(dispatch(c, 2, 5, at))
  assert.equal(collect(c, file.profile, at + HOUR)?.journeys, 0)
  assert.equal(c.routes[2].work, HOUR)
  settleCourt(c, at + 20 * HOUR)
  assert.equal(c.stored, 4 * HOUR)
  const copy = parseSave(JSON.stringify(file))
  const later = copy.court
  assert.equal(collect(later, copy.profile, later.at)?.journeys, 2)
  assert.equal(later.routes[2].work, HOUR)
  assert.equal(collect(later, copy.profile, later.at + HOUR)?.journeys, 1)
})
