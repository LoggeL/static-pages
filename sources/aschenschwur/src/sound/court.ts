import { Band, hz } from './hall'

// "Wache am Herd". A slow 12/8 air in D, with the natural sixth in the
// middle section. Each group of three is a dotted beat. Zero lets a string ring.
type Measure = [bass: number, inner: number, ...treble: number[]]
const air: Measure[] = [
  [50, 57, 0, 62, 64, 65, 0, 0, 69, 0, 67, 65, 0, 0],
  [48, 55, 64, 0, 0, 60, 0, 62, 64, 0, 0, 0, 0, 0],
  [46, 53, 62, 0, 0, 0, 65, 0, 60, 0, 0, 58, 0, 0],
  [45, 52, 57, 0, 60, 62, 0, 0, 0, 0, 0, 0, 0, 0],

  [50, 57, 0, 62, 64, 65, 0, 0, 69, 0, 72, 69, 0, 0],
  [43, 50, 67, 0, 0, 0, 0, 65, 64, 0, 0, 59, 0, 0],
  [48, 55, 60, 0, 0, 64, 0, 0, 67, 0, 64, 62, 0, 60],
  [41, 48, 57, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],

  [43, 50, 0, 0, 59, 62, 0, 0, 67, 0, 0, 69, 0, 71],
  [48, 55, 72, 0, 0, 0, 67, 0, 64, 0, 0, 60, 0, 0],
  [45, 52, 0, 57, 60, 64, 0, 0, 69, 0, 0, 67, 0, 0],
  [50, 57, 65, 0, 0, 62, 0, 0, 0, 0, 0, 0, 0, 0],

  [46, 53, 0, 62, 64, 65, 0, 0, 69, 0, 0, 65, 0, 62],
  [43, 50, 58, 0, 0, 0, 62, 0, 67, 0, 0, 65, 0, 0],
  [45, 52, 64, 0, 0, 62, 0, 0, 61, 0, 0, 0, 0, 0],
  [50, 57, 62, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
]

/** A pair of slightly mismatched gut strings, touched a few milliseconds apart. */
export function pluck(b: Band, t: number, note: number, level: number, pan: number, length: number) {
  const pitch = hz(note)
  const offset = 2.3 + b.random() * 2.4
  b.tone(t, pitch, level, length, pan - 0.06, 'lute', { attack: 0.005, cents: -offset })
  b.tone(t + 0.004 + b.random() * 0.006, pitch, level * 0.68, length * 0.92, pan + 0.06, 'lute', {
    attack: 0.008,
    cents: offset,
  })
  b.air(t, 2190, 680, level * 0.7, 0.068, pan, 0.003, 0.76)
}

/** A small knot snapping and, occasionally, a second spark close behind. */
export function spark(b: Band, t: number, pan: number, level: number) {
  const color = 1400 + b.random() * 3180
  b.air(t, color, 463, level, 0.028 + b.random() * 0.066, pan, 0.0016, 0.64)
  if (b.random() < 0.42) {
    b.air(t + 0.026 + b.random() * 0.069, color * 1.18, 726, level * 0.57, 0.045, pan + 0.051, 0.002)
  }
}

function fire(b: Band, t: number, s: number, tick: number) {
  // The brazier lives in the middle, with a second, softer fire by the forge.
  if (tick % 2 === 0) {
    const side = tick === 0 ? -0.22 : 0.12
    const glow = 0.84 + b.random() * 0.31
    b.air(t, 114 * glow, 226, 0.156 + b.random() * 0.048, 5.2 * s, side, 1.43 * s * glow, 0.54)
    b.air(t, 774, 418 * glow, 0.048, 4.7 * s, -side, 2.1 * s / glow, 0.87)
  }
  // Random offsets decouple the embers from the meter and leave quiet gaps.
  const count = Math.floor(b.random() * 4.7)
  for (let i = 0; i < count; i++) {
    const pan = b.random() < 0.25 ? -0.55 : b.random() * 0.35 - 0.17
    spark(b, t + b.random() * s, pan, 0.026 + b.random() ** 2 * 0.066)
  }
}

export function courtBeat(b: Band, t: number, index: number, beat: number, s: number, shift: number) {
  const bar = index % air.length
  const verse = Math.floor(index / air.length)
  const [bass, inner, ...notes] = air[bar]
  const last = bar % 4 === 3
  const lift = bar >= 8 && bar <= 12
  const solo = verse % 3 === 1
  const strength = (lift ? 1.05 : 0.92) * (last ? 0.84 : 1)
  fire(b, t, s, beat)
  if (beat === 0) {
    pluck(b, t, bass + shift, 0.061 * strength, 0.14, 3.27)
    if (!solo && !last) {
      b.tone(t + 0.08, hz(bass + shift - 12), 0.039 * strength, 5.56 * s, -0.19, 'bow', {
        attack: 1.41 * s,
        hold: 1.64 * s,
        vibrato: 5,
      })
    }
    if (lift && !solo) {
      b.tone(t + 0.31, hz(inner + shift), 0.022, 5.08 * s, 0.35, 'oo', {
        attack: 1.86 * s,
        hold: 0.73 * s,
        vibrato: 9,
      })
    }
  }
  if (beat === 1 || (beat === 3 && !last && (bar + verse) % 2 === 0)) {
    const delay = beat === 1 ? 0.33 : 0.63
    pluck(b, t + delay * s, inner + shift, 0.033 * strength, 0.18, 1.8)
  }
  if (beat === 2 && !last && (bar + verse) % 3 !== 2) {
    pluck(b, t + 0.026, bass + shift, 0.037 * strength, 0.1, 2.07)
  }
  // A glassy answer from the well, across the courtyard and behind the player.
  if (beat === 2 && last) {
    const f = hz(bass + 24 + shift)
    b.tone(t, f, 0.019, 3.48, -0.51, 'sine', { attack: 0.41, vibrato: 6 })
    b.tone(t + 0.29, f * 1.501, 0.009, 2.63, -0.43, 'sine', { attack: 0.32 })
  }

  for (let i = 0; i < 3; i++) {
    const pos = beat * 3 + i
    const note = notes[pos]
    if (!note || (solo && i === 2 && notes[pos + 1])) continue
    const when = t + [0.023, 0.36, 0.658][i] * s + b.random() * 0.019
    const level = (i === 0 ? 0.052 : 0.041) * strength * (0.91 + b.random() * 0.14)
    // An occasional short grace note when the full ensemble returns.
    if (verse % 3 === 2 && i === 0 && beat === 0 && bar % 4 === 1) {
      pluck(b, when, note - (note === 58 ? 1 : 2) + shift, level * 0.46, 0.18, 0.37)
      pluck(b, when + 0.116, note + shift, level, 0.24, 2.08)
    } else {
      pluck(b, when, note + shift, level, 0.24, notes[pos + 1] ? 0.91 : 2.37)
    }
  }
}
