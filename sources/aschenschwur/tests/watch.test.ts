import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/sim/game'
import { newProfile } from '../src/data/progression'
import { foundCourt } from '../src/sim/court'
import { Steward } from '../src/sim/watch'
import { planWave } from '../src/sim/waves'

function setup() {
  const g = new Game(newProfile(), undefined, 19)
  const o = foundCourt().orders,
    v = new Steward()
  v.active = true
  return { g, o, v }
}

test('the steward pauses before unfamiliar bosses and waits for explicit release', () => {
  const { g, o, v } = setup()
  g.s.wave = 5
  g.s.cleared = 4
  g.s.plan = planWave(5, g.s.seed)
  v.enter(g, o)
  assert.ok(v.delay < 0)
  assert.equal(v.plan(g, o, 500), undefined)
  assert.equal(g.s.gold, 180)
  o.bosses = 'all'
  v.enter(g, o)
  assert.ok(v.delay > 0)
  assert.equal(v.plan(g, o, 0.35), 'built')
  assert.ok(g.s.gold < 180)
  let started = false
  for (let i = 0; i < 80; i++) {
    if (v.plan(g, o, 0.06) === 'start') started = true
  }
  assert.ok(started)
  assert.equal(v.delay, -1)
})

test('relic recommendations remain reversible, wait for the full delay and respect manual choice', () => {
  const { g, o, v } = setup()
  g.s.mode = 'choice'
  g.s.offer = ['purse', 'coil', 'hearth']
  v.enter(g, o)
  assert.ok(g.s.offer.includes(v.candidate))
  assert.equal(v.waiting(g, 3.8), undefined)
  const choice = v.candidate
  assert.equal(v.waiting(g, 0.4), 'pick')
  assert.equal(v.waiting(g, 3), undefined)
  assert.ok(g.s.offer.includes(choice))
  assert.equal(g.s.relics.length, 0)
  o.relics = false
  v.enter(g, o)
  assert.equal(v.waiting(g, 50), undefined)
  assert.ok(v.active)
  v.stop()
  assert.equal(v.candidate, '')
  assert.equal(v.waiting(g, 50), undefined)
})

test('the steward never retires an empty field or restarts after manual retirement', () => {
  const { v, g, o } = setup()
  o.repeat = true
  assert.ok(g.sell(g.s.towers[0]))
  o.building = false
  v.enter(g, o)
  assert.equal(v.plan(g, o, 4), 'empty')
  assert.ok(g.freshPlan && !v.active)
  v.active = true
  g.build(0, 'bow')
  g.start()
  g.finish(true)
  v.enter(g, o)
  assert.ok(!v.active)
  assert.equal(v.waiting(g, 15), undefined)
})

test('automatic restart waits ten seconds and can be stopped before it happens', () => {
  const { v, g, o } = setup()
  o.repeat = true
  g.start()
  g.finish(false)
  v.enter(g, o)
  assert.equal(v.waiting(g, 9.95), undefined)
  v.stop()
  assert.equal(v.waiting(g, 0.1), undefined)
  v.active = true
  v.enter(g, o)
  assert.equal(v.waiting(g, 10.05), 'again')
  assert.equal(v.waiting(g, 15), undefined)
})
