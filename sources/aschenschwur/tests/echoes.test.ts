import { test } from 'node:test'
import assert from 'node:assert/strict'
import { type Boss } from '../src/data/bestiary'
import { newProfile } from '../src/data/progression'
import { Game } from '../src/sim/game'
import { planWave } from '../src/sim/waves'
import { blank, parseSave } from '../src/save'

function battle(echo: Boss) {
  const p = newProfile()
  p.slain[echo] = 1
  p.kit.echo = echo
  const g = new Game(p, undefined, 202612)
  assert.ok(g.start())
  assert.ok(g.sell(g.s.towers[0]))
  for (let i = 0; i < 94; i++) g.step()
  assert.equal(g.s.units.length, 3)
  return g
}
function restored(g: Game) {
  const file = parseSave(JSON.stringify({ ...blank(), run: g.s, profile: g.p }))
  const copy = new Game(file.profile, file.run!)
  assert.deepEqual(copy.s, g.s)
  return copy
}
test('only defeating a boss grants its echo, independently of the wave reward', () => {
  const p = newProfile()
  const g = new Game(p)
  g.s.wave = 5
  g.s.cleared = 4
  g.s.plan = planWave(5, g.s.seed)
  g.start()
  g.sell(g.s.towers[0])
  for (let i = 0; i < 60; i++) g.step()
  assert.ok(g.boss)
  assert.equal(p.slain.bell, undefined)
  const tampered = structuredClone(p)
  tampered.kit.echo = 'bell'
  assert.throws(() => parseSave(JSON.stringify({ ...blank(), profile: tampered })))
  g.boss!.phase = 2
  g.boss!.hp = 1
  assert.ok(g.cast('meteor', g.boss))
  assert.equal(p.slain.bell, 1)
  assert.deepEqual(g.s.defeated, ['bell'])
  assert.equal(g.s.kit.echo, null)
  assert.ok(g.finish())
  p.kit.echo = 'bell'
  const next = restored(new Game(p))
  assert.equal(next.s.kit.echo, 'bell')
  assert.equal(next.s.wave, 1)
})
test('Malkor rings on kill six and Ilva heals on kill twelve', () => {
  const g = battle('bell'),
    s = g.s
  const [a, b] = s.units
  s.kills = 5
  const start = b.distance
  b.hp = b.max = 1500
  g.cast('meteor', a)
  assert.ok(b.stagger > 1)
  assert.ok(b.distance < start)
  restored(g)
  const other = battle('widow')
  other.s.kills = 11
  other.s.health = 6
  assert.ok(other.cast('meteor', other.s.units[0]))
  assert.equal(other.s.health, 7)
  assert.equal(other.s.cooldown.meteor, other.cooldown('meteor') - 4)
  restored(other)
})
test('Orun stops the procession once per wave and remembers the threshold on reload', () => {
  const g = battle('stag'),
    s = g.s
  s.units[0].distance = g.area.path.length * 0.51
  g.step()
  assert.ok(s.units.every(u => u.frozen > 3))
  const copy = restored(g)
  copy.s.units.forEach(u => (u.frozen = 0))
  copy.step()
  assert.ok(copy.s.units.every(u => u.frozen === 0))
})
test('Garos adds a flame after casting and Syrith shields exactly one breach', () => {
  const g = battle('furnace')
  const target = g.s.units[2]
  target.hp = target.max = 1000
  assert.ok(g.cast('freeze', { x: 1550, y: 500 }))
  assert.equal(target.hp, 792)
  const snake = battle('serpent'),
    s = snake.s
  s.combos = 9
  s.cooldown.freeze = 15
  const victim = s.units[0]
  victim.hp = victim.max = 3000
  victim.slow = 1
  assert.ok(snake.cast('meteor', victim))
  assert.equal(s.combos, 10)
  assert.equal(s.cooldown.meteor, snake.cooldown('meteor') - 4)
  assert.equal(s.blocks, 1)
  assert.equal(s.ward, 0)
  const saved = restored(snake)
  for (const u of saved.s.units.slice(0, 2)) {
    u.hp = u.max = 3000
    u.burn = 0
    u.distance = saved.area.path.length - 0.1
  }
  saved.step()
  assert.equal(saved.s.blocks, 0)
  assert.equal(saved.s.health, s.health - 1)
})
test('Aureth resets spells and pushes the survivors back only on the first loss', () => {
  const g = battle('saint'),
    s = g.s
  const [a, b, c] = s.units
  s.cooldown.freeze = 20
  a.distance = g.area.path.length - 0.2
  b.distance = c.distance = g.area.path.length * 0.51
  g.step()
  assert.equal(s.waveLoss, 1)
  assert.ok(c.distance < g.area.path.length * 0.3)
  assert.equal(s.cooldown.freeze, undefined)
  s.cooldown.freeze = 14
  b.distance = g.area.path.length - 0.2
  const copy = restored(g)
  copy.step()
  assert.equal(copy.s.waveLoss, 2)
  assert.ok(copy.s.cooldown.freeze! > 13)
})
