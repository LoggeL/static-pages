// Run with npm run test:balance. A deterministic test player, not a forecast
// of player skill. Each profile is independent and parries perfectly.
import assert from 'node:assert/strict'
import { Game } from '../src/sim/game'
import { bosses, type Boss } from '../src/data/bestiary'
import { buy, nodes, newProfile } from '../src/data/progression'
import { distance2, maps } from '../src/data/maps'
import { spells, type TowerId } from '../src/data/arsenal'
import { blank, parseSave } from '../src/save'

const order = [
  [0, 1, 4, 8, 2, 3, 11, 7, 10, 9, 6, 5],
  [0, 3, 4, 9, 6, 1, 11, 10, 7, 8, 2, 5],
  [0, 2, 6, 5, 4, 7, 1, 9, 10, 11, 3, 8],
]
const pattern: TowerId[] = [
  'mortar',
  'frost',
  'bell',
  'plague',
  'storm',
  'bow',
  'frost',
  'mortar',
  'bell',
  'bow',
  'mortar',
  'frost',
]
const relics = [
  'weight',
  'crow',
  'charcoal',
  'blessing',
  'torrent',
  'mercy',
  'mantle',
  'fullmoon',
  'rain',
  'stormglass',
  'chisel',
  'pupil',
  'rune',
  'oil',
  'seal',
  'fervor',
  'hearth',
  'crack',
  'ruby',
  'needle',
  'coil',
  'purse',
  'bounty',
  'nail',
  'grace',
  'lamb',
  'embers',
  'song',
  'stash',
  'tooth',
  'torch',
]
const purchases = [
  'might',
  'income',
  'purse',
  'command',
  'health',
  'gear-0',
  'rank4',
  'gear-1',
  'command',
  'might',
  'path-frost',
  'path-bow',
  'pact-1',
  'reach',
  'income',
  'purse',
  'rank5',
  'giant',
  'tower-mortar',
  'tower-bell',
  'path-mortar',
  'tower-plague',
  'path-plague',
  'magicSlots',
  'spell-haste',
  'towerSlots',
  'pact-3',
  'towerSlots',
  'spell-ward',
  'magicSlots',
  'spell-curse',
  'path-storm',
  'tower-sun',
  'legacy',
  'reroll',
  'might',
]
function player(max: boolean, region: number, echo: Boss | null) {
  const p = newProfile()
  p.souls = 99999
  p.best = 30
  if (max) {
    for (const n of nodes) while (buy(p, n.id)) {}
    p.kit.gear = [12, 13, 14, 15]
  } else {
    for (const id of purchases) assert.ok(buy(p, id))
    if (region) assert.ok(buy(p, 'map-' + region))
  }
  p.kit.region = region
  p.kit.spells = ['haste', 'curse', 'freeze', 'ward']
  p.kit.towers = ['mortar', 'frost', 'bow', 'storm', 'bell', 'plague']
  if (echo) p.slain[echo] = 1
  p.kit.echo = echo
  return p
}
function cast(g: Game) {
  const s = g.s,
    path = g.area.path.length
  if (s.clock < 1.6 || !s.units.length) return
  const leader = s.units.reduce((a, b) => (a.distance > b.distance ? a : b))
  const boss = g.boss
  for (const id of s.kit.spells) {
    if (s.cooldown[id]) continue
    if (id === 'ward') {
      if (leader.distance > path - leader.move * 0.96 && g.cast(id)) return
    } else if (id === 'haste') {
      if (
        ((boss && boss.distance > 0.08 * path) || s.units.length >= 5 || leader.distance >= 0.66 * path) &&
        g.cast(id)
      )
        return
    } else {
      let best = -1,
        center = leader
      if (boss && boss.distance > 0.09 * path) center = boss
      else
        for (const v of s.units) {
          const r = spells[id].radius
          const hits = s.units.reduce((n, x) => n + Number(distance2(v, x) < (r * 0.98) ** 2), 0)
          const weight = hits + (v.distance / path) * 1.25
          if (weight > best) {
            best = weight
            center = v
          }
        }
      if ((center === boss && center.distance > 0.09 * path) || best >= 4.5 || leader.distance > 0.68 * path) {
        if (
          id === 'freeze' &&
          !s.towers.some(t => distance2(center, t) < g.range(t.kind, t.rank, t.branch) ** 2) &&
          leader.distance < 0.78 * path
        )
          continue
        if (g.cast(id, center)) return
      }
    }
  }
}

let checked = 0
function run(g: Game) {
  const s = g.s
  const schedule = order[s.region]
    .flatMap((site, i) =>
      Array.from({ length: g.rankLimit }, (_, j) => {
        const score =
          i * (j === 0 ? 0.92 : 1) + [0, 3.8, 5.75, 8, 10.5][j] + (i >= 7 ? i * 0.45 : 0) + (i >= 9 ? 4 : 0)
        return { site, score, kind: pattern[i], rank: j + 1 }
      }),
    )
    .sort((a, b) => a.score - b.score)
  function build() {
    while (schedule.length) {
      const { site, kind, rank } = schedule[0]
      const tower = g.towerAt(site)
      if (!tower) {
        if (!g.build(site, kind)) break
      } else if (tower.rank < rank) {
        const other = g.p.levels['path-' + kind] && ['bow', 'frost', 'mortar', 'plague'].includes(kind)
        if (!g.upgrade(tower, other ? 'b' : 'a')) break
      }
      schedule.shift()
    }
  }
  function checkpoint() {
    const file = parseSave(JSON.stringify({ ...blank(), run: s, profile: g.p }))
    const copy = new Game(file.profile, file.run!)
    assert.deepEqual(copy.s, s)
    assert.deepEqual(copy.b, g.b)
    checked++
  }
  while (s.mode !== 'lost') {
    assert.ok(s.wave <= 60, 'Run exceeded the test horizon')
    if (s.mode === 'choice') assert.ok(g.take(relics.find(id => s.offer.includes(id)) ?? s.offer[0]))
    build()
    assert.ok(g.start())
    let tick = 0
    while ((s.mode as string) === 'combat') {
      g.step()
      if ((s.mode as string) !== 'combat') break
      if (tick === 198 && s.wave % 5 === 0) checkpoint()
      const boss = g.boss
      if (boss?.cast && boss.cast <= g.parryTime) g.parry()
      tick++
      if (tick % 150 === 0) build()
      if (tick % 15 === 0) cast(g)
      assert.ok(s.clock < 135, 'Stalled wave')
    }
  }
  assert.equal(s.health, 0)
  assert.ok(s.gain > 0)
  checkpoint()
  return s
}
let runs = 0,
  waves = 0,
  kills = 0,
  record = 0
for (const max of [false, true])
  for (const region of maps.keys())
    for (const echo of [null, ...bosses]) {
      const rounds = []
      for (let n = 1; n <= 8; n++) {
        const s = run(new Game(player(max, region, echo), undefined, 23030 + 9 * n))
        runs++
        waves += s.wave
        kills += s.bossKills
        record = Math.max(record, s.cleared)
        rounds.push(s.cleared)
      }
      console.log(
        max ? 'full' : 'partial',
        maps[region].name,
        echo ?? 'none',
        Math.min(...rounds),
        rounds.reduce((a, b) => a + b) / rounds.length,
        Math.max(...rounds),
      )
    }
console.log({ runs, waves, kills, record, checked })
