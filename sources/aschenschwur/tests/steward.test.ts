import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spellIds, towerIds, type SpellId } from '../src/data/arsenal'
import { buy, newProfile, nodes } from '../src/data/progression'
import { blank, parseSave } from '../src/save'
import { Game } from '../src/sim/game'
import { stewardBuild, stewardCast, stewardRelic, type Doctrine } from '../src/sim/steward'
import { planWave } from '../src/sim/waves'

const styles: Doctrine[] = ['balance', 'siege', 'frost']
const fresh = () => new Game(newProfile(), undefined, 17)
function rich() {
  const p = newProfile()
  p.souls = 1e6
  p.best = 35
  for (const n of nodes) while (buy(p, n.id)) {}
  return p
}
function wave(g: Game, n: number) {
  g.s.wave = n
  g.s.cleared = n - 1
  g.s.plan = planWave(n, g.s.seed)
}

test('the steward buys one building at a time, follows the forecast, and never trades away existing towers', () => {
  const starts = new Set()
  for (const style of styles) {
    const g = fresh()
    const first = structuredClone(g.s.towers[0])
    assert.ok(stewardBuild(g, style))
    assert.equal(g.s.towers.length, 2)
    const t = g.s.towers[1]
    starts.add(t.kind)
    assert.equal(g.s.gold, 180 - g.cost(t.kind))
    assert.deepEqual(g.s.towers[0], first)
    assert.ok(stewardBuild(g, style))
    assert.ok(!stewardBuild(g, style))
    assert.equal(g.s.towers.length, 3)
    assert.equal(g.p.souls, 0)
    assert.equal(stewardCast(g, style), false)
    assert.equal(stewardRelic(g, style), '')
    assert.ok(g.start())
    const before = structuredClone(g.s)
    assert.ok(!stewardBuild(g, style))
    assert.deepEqual(g.s, before)
  }
  assert.equal(starts.size, styles.length)
  for (const [n, kind] of [
    [2, 'frost'],
    [3, 'storm'],
    [15, 'fire'],
    [20, 'frost'],
  ] as const) {
    const g = fresh()
    wave(g, n)
    assert.ok(stewardBuild(g, 'balance'))
    assert.equal(g.s.towers[1].kind, kind)
  }
})

test('construction respects the equipped deck, site limits, rank caps, specialization unlocks and existing choices', () => {
  const p = rich()
  for (const kind of towerIds) {
    p.kit.towers = [kind]
    const g = new Game(p, undefined, 7)
    g.s.gold = 1e6
    const t = g.s.towers[0]
    assert.ok(g.upgrade(t))
    assert.ok(g.upgrade(t, 'a'))
    let steps = 0
    while (stewardBuild(g, 'siege')) assert.ok(++steps <= 60)
    assert.equal(steps, 12 * 5 - 3)
    assert.equal(t.branch, 'a')
    assert.ok(g.s.towers.every(t => t.kind === kind && t.rank === 5 && t.branch))
    assert.equal(new Set(g.s.towers.map(t => t.site)).size, 12)
    assert.ok(g.s.towers.some(t => t.branch === 'b'))
  }
  const g = fresh()
  g.s.gold = 1e6
  for (let i = 0; i < 36; i++) stewardBuild(g, 'siege')
  assert.ok(g.s.towers.every(t => t.rank === 3 && t.branch === 'a' && g.s.kit.towers.includes(t.kind)))
})

function battle(deck: SpellId[], number = 20) {
  const p = rich()
  p.kit.spells = deck
  const g = new Game(p, undefined, 88)
  wave(g, number)
  assert.ok(g.start())
  for (let i = 0; i < 72; i++) g.step()
  const b = g.boss!
  b.distance = g.area.path.length * 0.17
  Object.assign(b, g.area.path.at(b.distance))
  assert.ok(g.build(1, 'frost'))
  return g
}

test('all eight spells are used through the real cooldowns with no automated parry or focus change', () => {
  for (const id of spellIds) {
    const g = battle([id], id === 'ward' ? 20 : 5),
      b = g.boss!
    if (id === 'heal') g.s.health -= 4
    if (id === 'ward') b.cast = 0.56
    g.focus(b.id)
    assert.ok(stewardCast(g, 'siege'), id)
    assert.equal(g.s.cooldown[id], g.cooldown(id))
    assert.equal(g.s.spells, 1)
    assert.equal(g.s.focus, b.id)
    assert.equal(g.s.parries, 0)
    assert.ok(!stewardCast(g, 'siege'))
    if (id === 'heal') assert.equal(g.s.health, g.s.max)
    if (id === 'freeze') assert.ok(b.frozen > 0)
    if (id === 'curse') assert.ok(b.doom > 0)
    if (id === 'haste') assert.ok(g.s.haste > 0)
    if (id === 'void') assert.ok(b.distance < g.area.path.length * 0.17)
    if (id === 'ward') assert.ok(g.s.ward > 0)
    if (id === 'chain' || id === 'meteor') assert.ok(b.hp < b.max)
  }
})
test('an imminent breach gets a single ward before healing or damage, a protected solitary boss can wait', () => {
  const g = battle(['heal', 'chain', 'ward', 'curse'])
  g.s.health -= 4
  const u = g.boss!
  u.distance = g.area.path.length - 8
  Object.assign(u, g.area.path.at(u.distance))
  assert.ok(stewardCast(g, 'balance'))
  assert.ok(g.s.ward)
  assert.equal(g.s.spells, 1)
  assert.equal(g.s.health, g.s.max - 4)
  assert.ok(stewardCast(g, 'balance'))
  assert.equal(g.s.health, g.s.max)
  g.s.units = [u]
  u.cast = 2
  u.timer = -1
  u.phase = 2
  const before = structuredClone(g.s)
  assert.equal(stewardCast(g, 'balance'), false)
  assert.deepEqual(g.s, before)
})

test('relic recommendations are stable previews, adapt to danger and never roll, spend or take the item', () => {
  const g = fresh(),
    s = g.s
  s.mode = 'choice'
  s.offer = ['weight', 'crow', 'song']
  const before = structuredClone(s)
  assert.equal(stewardRelic(g, 'balance'), 'crow')
  assert.equal(stewardRelic(g, 'siege'), 'song')
  assert.equal(stewardRelic(g, 'frost'), 'weight')
  assert.deepEqual(s, before)
  assert.deepEqual(g.p, newProfile())
  s.offer = ['torch', 'crow', 'burden']
  s.health = 2
  for (const style of styles) assert.equal(stewardRelic(g, style), 'torch')
})

test('a fresh army reaches the first boss in every doctrine, with save and resume at each wave boundary', () => {
  for (const style of styles) {
    let g = fresh()
    for (let n = 1; n <= 6; n++) {
      if (g.s.mode === 'choice') assert.ok(g.take(stewardRelic(g, style)))
      assert.equal(g.s.wave, n)
      for (let action = 0; action < 25 && stewardBuild(g, style); action++) {}
      assert.ok(g.start())
      for (let i = 0; i < 3600 && g.s.mode === 'combat'; i++) {
        if (i % 18 === 0) stewardCast(g, style)
        g.step()
      }
      assert.equal(g.s.cleared, n)
      const save = parseSave(JSON.stringify({ ...blank(), run: g.s, profile: g.p }))
      g = new Game(save.profile, save.run!)
    }
    assert.equal(g.p.seen.bell, 1)
    assert.equal(g.s.parries, 0)
    assert.ok(g.s.spells)
    assert.ok(g.finish())
    const after = structuredClone(g.s)
    assert.ok(!stewardCast(g, style))
    assert.ok(!stewardBuild(g, style))
    assert.equal(stewardRelic(g, style), '')
    assert.deepEqual(g.s, after)
  }
})
