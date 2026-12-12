import { foes, minions, isBoss, bossOfWave, type Kind } from '../data/bestiary'
import type { Element } from '../data/arsenal'
export function random(seed: number) {
  let s = seed | 0
  return () => {
    let z = (s += 0x6d2b79f5)
    z = Math.imul(z ^ (z >>> 15), z | 1)
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61)
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296
  }
}
export type Omen = 'blood' | 'gale' | 'ash' | 'rain' | 'iron' | 'echo'
export const omens: Record<Omen, { name: string; desc: string; bonus: Partial<Record<Element, number>> }> = {
  blood: {
    name: 'Blutmond',
    desc: 'Feinde heilen pro Sekunde 1 % ihres Lebens. Gift stoppt den Blutmond.',
    bonus: { blight: -30 },
  },
  gale: { name: 'Sturmwind', desc: 'Gegner sind 18 % schneller. Frost trifft härter.', bonus: { frost: -35 } },
  ash: {
    name: 'Ascheregen',
    desc: 'Feuer verursacht weniger Schaden. Stahl trifft härter.',
    bonus: { fire: 35, steel: -30 },
  },
  rain: {
    name: 'Wolkenbruch',
    desc: 'Blitze schlagen härter ein. Feinde tragen einen dünnen Schild.',
    bonus: { shock: -45 },
  },
  iron: {
    name: 'Eisenschwur',
    desc: 'Zusätzliche Stahlresistenz. Feuer bricht den Schutz.',
    bonus: { steel: 32, fire: -40 },
  },
  echo: {
    name: 'Lange Nacht',
    desc: 'Doppelt so viele leichte Gegner drängen durch das Tor. Licht brennt heller.',
    bonus: { sun: -40 },
  },
}
export interface Spawn {
  at: number
  kind: Kind
  elite: boolean
  scale: number
}
export interface Wave {
  number: number
  list: Spawn[]
  omen: Omen | null
  reveal: Kind | null
  title: string
  sum: number
  groups: { kind: Kind; count: number; elite: number }[]
}
export function scaling(w: number) {
  return (
    (1.26 + Math.min(11, w) * 0.083 + Math.min(20, Math.max(0, w - 11)) * 0.029) *
    Math.pow(1.151, Math.min(w - 1, 29)) *
    Math.pow(1.225, Math.max(0, w - 30))
  )
}
export function planWave(w: number, seed: number): Wave {
  const rng = random(seed ^ Math.imul(w, 0x1af02573))
  const boss = bossOfWave(w)
  const omen =
    !boss && w >= 7 && (w % 3 === 1 || w > 30) ? (Object.keys(omens) as Omen[])[Math.floor(rng() * 6)] : null
  const list: Spawn[] = []
  const avail = minions.filter(x => foes[x].debut <= w)
  const newest = avail.at(-1)!
  const reveal = boss || (foes[newest].debut === w ? newest : null)
  const add = (at: number, kind: Kind, scale = 1, elite = false) => list.push({ at, kind, scale, elite })
  const patterns: Kind[][] = [
    ['pilgrim'],
    ['hound', 'hound', 'pilgrim', 'pilgrim', 'pilgrim'],
    ['guard', 'pilgrim', 'pilgrim', 'hound'],
    ['wraith', 'pilgrim', 'guard', 'hound', 'pilgrim'],
  ]
  if (w <= 4) {
    const types = patterns[w - 1]
    for (let i = 0; i < 6 + w * 2; i++) add(0.2 + i * (1.34 - w * 0.11), types[i % types.length])
  } else if (boss) {
    // Give each procession a recognizable entourage. No more than one live
    // main boss, so a parry target is unambiguous in every cycle.
    const host: Record<typeof boss, Kind[]> = {
      bell: ['pilgrim', 'guard'],
      widow: ['brood', 'acolyte'],
      stag: ['warden', 'leech'],
      furnace: ['colossus', 'charger'],
      serpent: ['oracle', 'reaper'],
      saint: ['archon', 'oracle', 'acolyte'],
    }
    const pack = host[boss]
    add(1.15, boss)
    for (let i = 0; i < Math.min(16, 3 + Math.floor(w * 0.4)); i++) {
      add(i === 0 ? 0.1 : 3.6 + i * 1.23, pack[i % pack.length], 0.85, w >= 20 && i % 6 === 5)
    }
  } else {
    const pack: [Kind, Kind, Kind] = [
      newest,
      avail[Math.floor(rng() * (avail.length - 1))],
      avail[Math.max(0, avail.length - 2 - Math.floor(rng() * 3))],
    ]
    const n = Math.min(46, 12 + Math.floor(w * 0.96))
    const gap = Math.max(0.43, 1.05 - 0.021 * w)
    let t = 0.14
    for (let i = 0; i < n; i++) {
      const group = i % 6
      const choice =
        group === 0 || group === 1
          ? pack[0]
          : group <= 3
            ? pack[1]
            : group === 4
              ? pack[2]
              : avail[Math.floor(rng() * avail.length)]
      const elite = w >= 9 && (i + 1) % (w > 30 ? 4 : w > 20 ? 7 : 13) === 0
      add(t, choice, 1, elite)
      if (omen === 'echo') add(t + 0.25, i % 2 ? 'pilgrim' : 'brood', 0.63)
      t += gap * (group === 5 ? 1.95 : choice === 'brood' ? 0.55 : 0.91)
    }
  }
  list.sort((a, b) => a.at - b.at)
  const groups: Wave['groups'] = []
  list.forEach(e => {
    let g = groups.find(g => g.kind === e.kind)
    if (!g) {
      g = { kind: e.kind, count: 0, elite: 0 }
      groups.push(g)
    }
    g.count++
    if (e.elite) g.elite++
  })
  groups.sort((a, b) => Number(isBoss(b.kind)) - Number(isBoss(a.kind)))
  return {
    number: w,
    list,
    omen,
    reveal,
    title: boss ? foes[boss].name : omen ? omens[omen].name : foes[newest].one,
    sum: list.length,
    groups,
  }
}
