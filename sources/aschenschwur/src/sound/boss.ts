import { Band, hz, type Voice } from './hall'

// Each arrival states a short motif in D minor. The orchestra answers it
// over the current chord at the end of each four-bar phrase.
const calls = {
  bell: { voice: 'triangle', degrees: [2, 1, 0], rhythm: [0, 1.5, 2.5] },
  widow: { voice: 'harp', degrees: [3, 2, 3, 1], rhythm: [0, 0.5, 1, 2] },
  stag: { voice: 'horn', degrees: [0, 1, 3], rhythm: [0, 0.75, 2] },
  furnace: { voice: 'horn', degrees: [0, 0, 1], rhythm: [0, 0.5, 1.5] },
  serpent: { voice: 'oo', degrees: [1, 3, 2, 0], rhythm: [0, 0.5, 1.5, 2.5] },
  saint: { voice: 'ah', degrees: [0, 2, 3], rhythm: [0, 1, 2] },
} as const satisfies Record<string, { voice: Voice; degrees: number[]; rhythm: number[] }>
export type Herald = keyof typeof calls

export function herald(cue: string): Herald | undefined {
  if (!cue.startsWith('boss-')) return
  const name = cue.slice(5)
  if (Object.hasOwn(calls, name)) return name as Herald
}

function phrase(
  b: Band,
  id: Herald,
  t: number,
  beat: number,
  pan: number,
  chord: number[],
  shift: number,
  peak: number,
) {
  const { voice, degrees, rhythm } = calls[id]
  const octave = id === 'widow' || id === 'saint' || id === 'serpent' ? 12 : 0
  degrees.forEach((degree, i) => {
    const when = t + rhythm[i] * beat
    const f = hz(chord[degree] + shift + octave)
    const length = ((rhythm[i + 1] ?? 4) - rhythm[i] + 0.81) * beat
    const side = pan + (i % 2 ? -0.19 : 0.19)
    b.tone(when, f, peak, length, side, voice, {
      attack: voice === 'harp' ? 0.007 : voice === 'triangle' ? 0.021 : 0.135,
      vibrato: voice === 'ah' || voice === 'oo' ? 11 : 3,
      slide: id === 'serpent' ? f * (i % 2 === 0 ? 1.12 : 0.84) : undefined,
    })
  })
}

export function answer(b: Band, id: Herald, t: number, beat: number, chord: number[], shift: number) {
  phrase(b, id, t, beat, -0.09, chord, shift, 0.074)
}

export function entrance(b: Band, id: Herald, t: number, p: number, shift: number) {
  const f = (midi: number) => hz(midi + shift)
  phrase(b, id, t + 0.12, 0.51, p, [38, 45, 53, 57], shift, 0.104)
  b.drum(t, 51, 0.213, p, 1.31)
  switch (id) {
    case 'bell':
      b.bell(t, f(45), 0.166, 4.81, p - 0.17)
      b.bell(t + 1.04, f(38), 0.117, 3.94, p + 0.17)
      b.air(t, 125, 502, 0.399, 2.65, p, 0.58, 0.77)
      break
    case 'widow':
      b.air(t, 3710, 321, 0.221, 2.18, p, 0.35, 1.4)
      b.tone(t + 0.113, f(65), 0.092, 2.93, p - 0.32, 'ah', { attack: 0.49, slide: f(61), vibrato: 21 })
      b.tone(t + 0.18, f(58), 0.082, 2.62, p + 0.32, 'oo', { attack: 0.39, slide: f(57), vibrato: 13 })
      for (let i = 0; i < 6; i++) {
        const when = t + 0.21 + i * 0.112
        b.air(when, 1297, 483, 0.191, 0.162, i % 2 ? -0.54 : 0.54, 0.004, 0.63)
        b.tone(when, 247 + i * 19, 0.061, 0.128, i % 2 ? -0.51 : 0.51, 'harp', { slide: 137 })
      }
      break
    case 'stag':
      b.air(t, 730, 2284, 0.195, 3.48, p - 0.42, 0.69, 1.5)
      b.tone(t + 0.15, f(45), 0.144, 2.94, p + 0.27, 'horn', { attack: 0.32, slide: f(50), vibrato: 13 })
      b.tone(t + 0.49, f(57), 0.081, 2.47, p - 0.29, 'oo', { attack: 0.49, vibrato: 13 })
      for (let i = 0; i < 7; i++) {
        b.tone(
          t + 0.26 + b.random() * 1.13,
          f([81, 86, 89][i % 3]),
          0.029,
          1.46,
          b.random() * 1.16 - 0.58,
          'harp',
          { attack: 0.013, cents: b.random() * 12 - 6 },
        )
      }
      break
    case 'furnace':
      b.air(t, 180, 51, 0.65, 3.68, p, 0.54, 0.58)
      b.air(t + 0.57, 284, 972, 0.311, 1.75, p + 0.16, 0.69, 0.63)
      for (const [i, offset] of [0.12, 0.375, 0.885].entries()) {
        const when = t + offset,
          side = i % 2 ? -0.36 : 0.36
        b.tone(when, 347, 0.069, 0.78, side, 'triangle', { slide: 312 })
        b.tone(when, 787, 0.043, 0.51, side)
        b.air(when, 2881, 336, 0.224, 0.279, side, 0.003, 0.63)
      }
      b.drum(t + 0.882, 64, 0.174, p, 1.22)
      break
    case 'serpent':
      b.air(t, 3240, 631, 0.262, 2.26, -0.43, 0.23, 1.51)
      b.air(t + 0.31, 698, 3470, 0.184, 2.39, 0.43, 0.46, 1.33)
      b.tone(t, f(57), 0.111, 3.02, -0.32, 'bow', { attack: 0.36, slide: f(38), vibrato: 29 })
      b.tone(t + 0.15, f(38), 0.106, 2.87, 0.32, 'ah', { attack: 0.44, slide: f(57), vibrato: 32 })
      b.tone(t + 0.21, f(39), 0.074, 2.86, 0.14, 'oo', { attack: 0.52, slide: f(58), vibrato: 21 })
      break
    case 'saint':
      b.air(t, 123, 1418, 0.318, 2.93, p, 0.69, 0.8)
      for (const [i, note] of [38, 45, 53, 57, 62, 69].entries()) {
        b.tone(
          t + i * 0.111,
          f(note),
          0.093 - i * 0.007,
          3.56,
          (i % 2 ? -0.17 : 0.17) * (1 + i * 0.38),
          i < 2 ? 'horn' : i % 2 ? 'oo' : 'ah',
          { attack: 0.54, hold: 0.69, vibrato: 9, cents: i % 2 ? -5 : 5 },
        )
      }
      b.bell(t + 0.71, f(62), 0.096, 3.41, p)
      break
  }
}
