import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game, resistance } from '../src/sim/game'
import { planWave, scaling } from '../src/sim/waves'
import {
  newProfile,
  buy,
  gearCount,
  maxRank,
  nodes,
  statsFor,
  towerSlots,
  magicSlots,
  feats,
  ownedTower,
  ownedSpell,
} from '../src/data/progression'
import { foes, bosses, foeOrder } from '../src/data/bestiary'
import { maps, distance2 } from '../src/data/maps'
import { relicById, relics } from '../src/data/relics'
import { towerIds, towers, spellIds, spells, type TowerId } from '../src/data/arsenal'
import { blank, parseSave } from '../src/save'
import { TICK } from '../src/sim/model'
const play = (g: Game, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / TICK); i++) g.step()
}
function arm(seed = 17) {
  const p = newProfile(),
    g = new Game(p, undefined, seed)
  assert.ok(g.build(1, 'fire'))
  assert.ok(g.build(4, 'frost'))
  return g
}
function all() {
  const p = newProfile()
  p.souls = 1e6
  p.best = 30
  for (let i = 0; i < 2; i++) for (const n of nodes) while (buy(p, n.id)) {}
  return p
}
function jump(g: Game, w: number) {
  const s = g.s
  s.wave = w
  s.cleared = w - 1
  s.plan = planWave(w, s.seed)
  s.mode = 'ready'
  assert.ok(g.start())
}
function roundtrip(g: Game) {
  const data = parseSave(JSON.stringify({ ...blank(), profile: g.p, run: g.s }))
  return new Game(data.profile, data.run!)
}

test('every map and build site is connected to combat, even for the shortest ranged tower', () => {
  const reach = Math.min(...towerIds.map(k => towers[k].range))
  for (const a of maps) {
    assert.ok(a.path.length > 2000)
    assert.equal(a.sites.length, 12)
    for (const site of a.sites) {
      let segments = 0
      for (let d = 0; d < a.path.length; d += 2) {
        if (distance2(site, a.path.at(d)) <= reach ** 2) segments += 2
      }
      assert.ok(segments >= 150, a.name + ' ' + site.x + ' coverage ' + segments)
    }
  }
})
test('new attempts preserve only permanent purchases, the starter can be refunded exactly once', () => {
  const g = new Game(newProfile(), undefined, 2)
  assert.equal(g.s.gold, 180)
  const t = g.s.towers[0]
  assert.equal(g.refund(t), 65)
  assert.ok(g.sell(t))
  assert.ok(!g.sell(t))
  assert.equal(g.s.gold, 245)
  assert.ok(!g.start())
  assert.ok(!g.build(-1, 'bow'))
  assert.ok(!g.build(1, 'plague'))
  assert.ok(g.build(1, 'bow'))
  assert.ok(!g.build(1, 'bow'))
  assert.ok(g.upgrade(g.s.towers[0]))
  assert.ok(!g.upgrade(g.s.towers[0], 'b'))
  assert.ok(g.upgrade(g.s.towers[0], 'a'))
  assert.ok(!g.upgrade(g.s.towers[0]))
  assert.ok(g.start())
  assert.equal(g.refund(g.s.towers[0]), Math.floor(g.s.towers[0].spent * 0.75))
})
test('the first two waves work with an affordable, mixed build; offers, autosave and banking are deterministic', () => {
  const g = arm()
  assert.ok(g.start())
  play(g, 70)
  assert.equal(g.s.cleared, 1)
  assert.ok(g.start())
  play(g, 75)
  const s = g.s
  assert.equal(s.cleared, 2)
  assert.equal(s.mode, 'choice')
  assert.equal(new Set(s.offer).size, 3)
  assert.ok(!g.reroll())
  assert.deepEqual(roundtrip(g).s, s)
  assert.ok(!g.take('missing'))
  const chosen = s.offer[0]
  assert.ok(g.take(chosen))
  assert.ok(!g.take(chosen))
  assert.ok(g.finish())
  const bank = g.p.souls
  assert.ok(bank >= 15)
  assert.equal(g.finish(), false)
  assert.equal(g.p.souls, bank)
  const re = roundtrip(g)
  assert.equal(re.finish(), false)
  assert.equal(re.p.souls, bank)
  assert.ok(buy(re.p, 'might'))
  const next = new Game(re.p)
  assert.ok(next.b.damage > 1)
  assert.equal(next.s.wave, 1)
  assert.equal(next.s.relics.length, 0)
  assert.equal(next.s.health, next.s.max)
  assert.equal(next.s.gold, 180)
})
test('every fifth wave has the right boss, cycles continue, new families arrive and omens are seeded', () => {
  const tracks = new Set<string>()
  for (let i = 1; i <= 100; i++) {
    const a = planWave(i, 72)
    assert.deepEqual(a, planWave(i, 72))
    if (a.omen) tracks.add(a.omen)
    assert.equal(a.list.filter(e => foes[e.kind].cast).length, i % 5 === 0 ? 1 : 0)
    if (i % 5 === 0) assert.equal(a.reveal, bosses[(i / 5 - 1) % 6])
    assert.equal(
      a.groups.reduce((n, e) => n + e.count, 0),
      a.sum,
    )
    if (i > 1) assert.ok(scaling(i) > scaling(i - 1))
    assert.ok(a.list.every((e, j, arr) => j === 0 || e.at >= arr[j - 1].at))
  }
  assert.equal(tracks.size, 6)
  assert.equal(foeOrder.length, 19)
  for (const id of foeOrder) {
    const who = foes[id]
    assert.ok(planWave(who.debut, 11).list.some(e => e.kind === id))
    assert.ok(Object.values(who.res).some(x => x < 0))
    assert.ok(Object.values(who.res).some(x => x > 0))
  }
  assert.ok(resistance({ kind: 'guard', phase: 1, shred: 0, flipped: false }, 'steel') > 50)
  assert.ok(resistance({ kind: 'guard', phase: 1, shred: 0, flipped: false }, 'shock') < 0)
})
test('boss windows, one attempt per telegraph, successful parry, save continuity and protected transformation', () => {
  for (let i = 0; i < 6; i++) {
    const g = arm()
    jump(g, (i + 1) * 5)
    play(g, 6)
    const u = g.boss!
    assert.equal(u.kind, bosses[i])
    assert.ok(u.cast > g.parryTime)
    const restored = roundtrip(g)
    play(restored, 0.3)
    play(g, 0.3)
    assert.deepEqual(restored.s, g.s)
    assert.equal(g.parry(), false)
    assert.ok(g.s.parryLock > 0)
    while (u.cast > 0.5) g.step()
    assert.equal(g.parry(), false)
    play(restored, 1.65)
    assert.ok(restored.parry())
    assert.equal(restored.s.parries, 1)
    assert.ok(!restored.parry())
    assert.ok(restored.boss!.stagger > 0)
    play(g, 1)
    if (i === 1) assert.ok(g.s.units.some(v => v.kind === 'brood' && !v.credit))
    if (i === 2) assert.ok(g.s.blizzard > 0)
    if (i === 3) assert.ok(g.s.health < g.s.max)
    if (i === 4) assert.ok(u.flipped)
    u.hp = u.max * 0.5
    u.ember = 4
    u.burn = 0.2
    g.step()
    assert.equal(u.phase, 2)
    assert.equal(u.timer, -1)
    assert.ok(u.cast > 0)
  }
})
test('a late game enemy cannot be held indefinitely by lifesteal, frost or knockback', () => {
  const p = all()
  p.kit.towers = ['bell']
  const g = new Game(p, undefined, 1)
  g.s.gold = 1e5
  g.area.sites.forEach((_, i) => {
    if (i) assert.ok(g.build(i, 'bell'))
    const t = g.towerAt(i)!
    while (t.rank < 5) assert.ok(g.upgrade(t, 'a'))
  })
  jump(g, 34)
  assert.equal(g.s.plan.omen, 'blood')
  play(g, 125)
  assert.ok(g.s.mode !== 'combat')
})
test('unlock gates, set bonuses, rank & slot limits, permanent purchases and every spell are usable', () => {
  const empty = newProfile()
  assert.ok(!buy(empty, 'gear-3'))
  empty.souls = 1000
  assert.ok(!buy(empty, 'rank4'))
  assert.ok(!buy(empty, 'path-sun'))
  const p = all()
  assert.equal(gearCount(p, 0), 4)
  assert.equal(statsFor(p).revive, 8)
  p.kit.gear = [4, 5, 6, 7]
  assert.equal(statsFor(p).revive, 0)
  assert.ok(statsFor(p).power > 1.8)
  assert.equal(new Set(nodes.map(n => n.id)).size, nodes.length)
  assert.equal(new Set(feats.map(n => n.id)).size, feats.length)
  for (const n of nodes) {
    assert.equal(p.levels[n.id], n.costs.length, n.title)
    assert.ok(!buy(p, n.id))
  }
  assert.equal(towerSlots(p), 6)
  assert.equal(magicSlots(p), 4)
  assert.equal(maxRank(p), 5)
  for (const k of spellIds) {
    assert.ok(ownedSpell(p, k))
    p.kit.spells = [k]
    const g = new Game(p)
    jump(g, 25)
    play(g, 2)
    g.s.health -= 6
    const u = g.boss!
    assert.ok(g.cast(k, u))
    assert.ok(g.s.cooldown[k]! > 0)
    assert.ok(!g.cast(k, u))
    assert.ok(g.s.cooldown[k]! <= spells[k].cd)
    assert.deepEqual(roundtrip(g).s, g.s)
  }
})
test('all specializations can be built, fire, save and restore', () => {
  const p = all()
  for (const id of towerIds) {
    assert.ok(ownedTower(p, id))
    for (const branch of ['a', 'b'] as const) {
      p.kit.towers = [id]
      const g = new Game(p)
      g.s.gold = 9999
      const t = g.s.towers[0]
      while (t.rank < 5) assert.ok(g.upgrade(t, branch))
      assert.equal(t.branch, branch)
      jump(g, 14)
      play(g, 8)
      assert.ok(t.shots > 0 && t.dmg > 0, id + branch)
      const re = roundtrip(g)
      play(re, 2)
      play(g, 2)
      assert.deepEqual(re.s, g.s)
    }
  }
})
test('every relic can be chosen once from its offer, remains recorded and has sane stats', () => {
  assert.equal(Object.keys(relicById).length, relics.length)
  for (const r of relics) {
    const g = arm()
    g.s.offer = [r.id, 'test', 'test2']
    g.s.mode = 'choice'
    assert.ok(g.take(r.id))
    assert.ok(!g.take(r.id))
    for (const v of Object.values(g.b)) assert.ok(Number.isFinite(v))
    assert.deepEqual(g.p.found, [r.id])
    assert.deepEqual(g.s.relics, [r.id])
  }
})
test('an entire unattended run reaches defeat with a spendable reward and a valid save', () => {
  const g = new Game(newProfile(), undefined, 1)
  while (g.s.mode !== 'lost' && g.s.wave < 12) {
    if (g.s.mode === 'choice') g.take(g.s.offer[0])
    g.start()
    play(g, 105)
  }
  assert.equal(g.s.mode, 'lost')
  assert.equal(g.s.health, 0)
  assert.ok(g.p.souls >= 10)
  assert.ok(buy(g.p, 'health'))
  assert.ok(new Game(roundtrip(g).p).s.health > 20)
})
test('imports reject broken schemas, fabricated IDs, malformed prices, unwanted markup and excess size', () => {
  for (const val of ['', '{}', '{', ' '.repeat(2e6)]) assert.throws(() => parseSave(val))
  const valid = blank()
  assert.deepEqual(parseSave(JSON.stringify(valid)), valid)
  valid.profile.kit.gear[0] = 200
  assert.throws(() => parseSave(JSON.stringify(valid)))
  const data = { ...blank(), run: arm().s }
  data.run.towers[0].kind = '<svg onload=alert()>' as TowerId
  assert.throws(() => parseSave(JSON.stringify(data)))
  data.run = arm().s
  data.profile.levels.might = 99
  assert.throws(() => parseSave(JSON.stringify(data)))
})
