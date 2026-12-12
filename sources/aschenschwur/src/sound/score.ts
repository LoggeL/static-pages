import { Band, Hall, hz, type Voice } from './hall'
import { answer, type Herald } from './boss'
import { courtBeat } from './court'

export type Theme = 'plan' | 'battle' | 'boss' | 'shrine' | 'death' | 'court'

// Four parts over an open fifth. The lowered second in the siege and the
// raised seventh of the dominant give the two sides of the same lament.
const harmony = {
  d: [38, 45, 53, 57], // Dm
  ds: [38, 45, 52, 57], // Dsus2
  b: [34, 41, 50, 58], // Bb
  f: [41, 48, 53, 57], // F
  g: [31, 43, 50, 58], // Gm
  c: [36, 43, 52, 60], // C
  a: [33, 45, 52, 61], // A
  as: [33, 45, 52, 62], // Asus4
  am: [33, 45, 52, 60], // Am
  e: [39, 46, 51, 55], // Eb
  ed: [38, 46, 51, 55], // Eb over D
  h: [38, 45, 54, 57], // D major in the shrine
}
type Chord = keyof typeof harmony
type Bar = [Chord, ...number[]] // zero prolongs the previous note, -1 is a rest

const vigil: Bar[] = [
  ['d', -1, 62, 0, 64],
  ['b', 65, 0, 0, 62],
  ['f', 60, 0, 57, 0],
  ['c', 55, 0, 0, -1],
  ['g', 58, 0, 62, 65],
  ['d', 64, 62, 0, 57],
  ['as', 60, 0, 62, 0],
  ['a', 61, 0, -1, -1],
  ['d', 62, 0, 69, 0],
  ['c', 67, 0, 64, 0],
  ['b', 65, 0, 0, 62],
  ['am', 60, 57, 0, 0],
  ['g', -1, 55, 58, 62],
  ['b', 65, 0, 62, 0],
  ['a', 61, 0, 64, 0],
  ['ds', 62, 0, 0, -1],
]
const march: Bar[] = [
  ['d', 62, 0, -1, 69],
  ['d', 65, 0, 64, 62],
  ['b', 58, 0, 0, -1],
  ['c', 60, 0, 64, 0],
  ['d', 62, 0, 0, -1],
  ['b', 65, 0, 62, 0],
  ['g', 58, 0, 55, 0],
  ['a', 57, 0, -1, 61],
  ['d', 62, 0, 64, 65],
  ['f', 69, 0, 0, -1],
  ['c', 67, 0, 64, 0],
  ['e', 63, 0, 58, 0],
  ['g', 62, 0, 0, 58],
  ['b', 65, 0, 62, 0],
  ['as', 64, 0, 62, 0],
  ['a', 61, 0, 0, -1],
]
const eclipse: Bar[] = [
  ['d', 62, 0, 0, 57],
  ['ed', 63, 0, 0, 58],
  ['d', 62, 0, -1, -1],
  ['a', 61, 0, 64, 0],
  ['b', 65, 0, 0, 62],
  ['g', 67, 0, 0, -1],
  ['e', 63, 0, 58, 0],
  ['a', 57, 0, -1, 61],
  ['d', 62, 0, 69, 0],
  ['b', 70, 0, 69, 65],
  ['f', 69, 0, 0, -1],
  ['c', 67, 0, 64, 0],
  ['e', 63, 0, 67, 0],
  ['g', 62, 0, 58, 0],
  ['a', 61, 0, 64, 0],
  ['ed', 63, 0, -1, -1],
]
const sanctuary: Bar[] = [
  ['b', 65, 0, 62, 0],
  ['f', 60, 0, 0, -1],
  ['c', 64, 0, 67, 0],
  ['d', 69, 0, 0, -1],
  ['g', 67, 0, 62, 0],
  ['b', 65, 0, 0, 62],
  ['as', 64, 0, 0, -1],
  ['h', 62, 0, 0, -1],
]
const silence: Bar[] = [
  ['d', 57, 0, 0, -1],
  ['e', 55, 0, 0, -1],
  ['b', 53, 0, 0, 0],
  ['ds', 52, 0, 0, -1],
  ['d', 50, 0, -1, -1],
  ['ds', -1, -1, -1, -1],
  ['b', -1, -1, -1, -1],
  ['a', -1, -1, -1, -1],
]
const score: Record<Exclude<Theme, 'court'>, Bar[]> = {
  plan: vigil,
  battle: march,
  boss: eclipse,
  shrine: sanctuary,
  death: silence,
}
const tempo: Record<Theme, number> = { plan: 60, battle: 103, boss: 129, shrine: 54, death: 46, court: 53 }
// Dynamic arches lead to a single late climax, followed by space for the
// listener to hear the wind or the fighting before the theme returns.
const arc = [0.89, 0.93, 0.78, 0.62, 0.7, 0.78, 0.89, 0.65, 0.96, 1, 1.06, 0.83, 0.91, 1.1, 1.15, 0.66]
export const transpose = [0, 3, -2]

/** The clock here is the audio hardware clock, never simulation speed or FPS.
 * A late JS callback restarts the pulse cleanly instead of replaying missed bars. */
export class Canticle {
  herald?: Herald
  private readonly band: Band
  private readonly seconds: number
  private readonly shift: number
  private readonly battle: boolean
  private readonly boss: boolean
  private next: number
  private cursor: number
  private first = true

  constructor(
    private readonly hall: Hall,
    readonly theme: Theme,
    private readonly region: number,
    bar: number,
  ) {
    this.band = new Band(hall, 'music')
    this.boss = theme === 'boss'
    this.battle = theme === 'battle' || this.boss
    this.shift = transpose[region]
    this.seconds = 60 / tempo[theme]
    this.next = hall.ctx.currentTime + 0.04
    this.cursor = 4 * bar
  }

  update() {
    const now = this.hall.ctx.currentTime
    if (this.next < now) this.next = now + 0.025
    while (this.next <= now + 0.29) {
      this.beat(this.next, Math.floor(this.cursor / 4), this.cursor % 4)
      this.first = false
      this.next += this.seconds
      this.cursor++
    }
  }

  stop() {
    this.band.fade(this.battle ? 0.52 : 0.82)
    return Math.ceil(this.cursor / 4)
  }

  private sing(
    t: number,
    midi: number,
    level: number,
    len: number,
    pan: number,
    voice: Voice,
    cents: number,
    onset: number,
  ) {
    const b = this.band
    const attack = Math.min(len * 0.4, onset * (0.84 + 0.3 * b.random()))
    b.tone(t + b.random() * 0.028, hz(midi + this.shift), level, len, pan, voice, {
      attack,
      hold: Math.max(0, len * 0.67 - attack),
      cents: cents + b.random() * 3 - 1.5,
      vibrato: voice === 'horn' ? 3 : voice === 'bow' ? 7 : 12,
    })
  }

  private beat(t: number, index: number, beat: number) {
    const b = this.band,
      s = this.seconds
    if (this.theme === 'court') return courtBeat(b, t, index, beat, s, this.shift)
    const piece = score[this.theme]
    const bar = index % piece.length,
      verse = Math.floor(index / piece.length)
    const [name, ...melody] = piece[bar]
    const chord = harmony[name]
    const shrine = this.theme === 'shrine',
      death = this.theme === 'death'
    const lift = bar >= piece.length / 2
    const breath = (0.85 + 0.15 * Math.sin((bar % 4) * 0.93 + 0.25)) * (death ? 0.56 : 1)
    b.expression = death ? 1 : arc[bar] * (shrine ? 0.93 : 1)
    if (!beat) {
      this.weather(t, bar, chord)
      if (this.boss && this.herald && !this.first && bar % 4 === 3) {
        answer(b, this.herald, t, s, chord, this.shift)
      }
      // Let the last note die away into the wind after a defeat.
      if (death && (verse > 0 || bar > 4)) return
      const length = 5.42 * s
      this.sing(t, chord[0], 0.108 * breath, length, -0.11, this.boss ? 'horn' : 'bow', -3, 0.46 * s)
      this.sing(t, chord[1], 0.068 * breath, length, 0.32, 'bow', 5, 0.76 * s)
      this.sing(t, chord[2], 0.064 * breath, length, -0.43, this.boss ? 'ah' : 'oo', -6, 0.89 * s)
      if (!death && (lift || shrine || bar % 4 !== 3)) {
        this.sing(t, chord[3], 0.048 * breath, length * 0.96, 0.51, shrine ? 'oo' : 'bow', 4, 0.98 * s)
      }
      if (!death && bar % 4 !== 3 && (this.boss || (lift && !shrine) || this.region === 2)) {
        this.sing(t, chord[0] + 12, 0.05 * breath, length, -0.36, this.battle ? 'horn' : 'oo', 4, 0.69 * s)
      }
      if ((this.boss && bar % 4 !== 3) || (this.battle && bar % 4 === 0)) {
        this.sing(t, chord[0] + 12, 0.068, 2.67 * s, 0.57, 'horn', -5, 0.3 * s)
        this.sing(t, chord[1] + 12, 0.049, 2.84 * s, -0.57, 'ah', 5, 0.42 * s)
      }
    }
    if (death && (verse > 0 || bar > 4)) return

    const note = melody[beat]
    if (note > 0) {
      let beats = 1
      while (melody[beat + beats] === 0) beats++
      const length = (beats * 1.16 + 0.53) * s
      const melodyVoice: Voice = this.boss ? 'ah' : shrine || (verse % 2 && !this.battle) ? 'oo' : 'bow'
      this.sing(t, note, (this.battle ? 0.079 : 0.065) * breath, length, -0.18, melodyVoice, -4, 0.33 * s)
      if (!death) {
        if (melodyVoice === 'bow') b.air(t, 1870, 908, 0.041, 0.6 * s, -0.15, 0.108, 0.96)
        this.sing(t + 0.04, note, 0.041 * breath, length, 0.19, this.boss ? 'horn' : 'oo', 5, 0.48 * s)
        if (!this.battle && (shrine || beat === 0 || this.region === 1)) {
          b.tone(t, hz(note + this.shift + (beat === 0 ? 0 : 12)), 0.032, 2.64, 0.29, 'harp', { attack: 0.014 })
        }
      }
    }
    if (this.battle) this.rhythm(t, bar, beat, chord)
    else if (!death && (shrine || (bar + verse) % 4 === 1)) {
      const n = [1, 2, 3, 2][beat]
      const pitch = hz(chord[n] + this.shift + (beat === 3 ? 12 : 0))
      b.tone(t + 0.018, pitch, 0.038, 2.8, -0.46 + 0.25 * beat, 'harp', { attack: 0.013 })
    }
  }

  private rhythm(t: number, bar: number, beat: number, chord: number[]) {
    const b = this.band,
      s = this.seconds
    if (bar % 8 === 7 && beat > 1) return
    // A 3 + 3 + 2 bow figure, with a different answer in each fourth bar.
    const texture = bar % 4 === 3 ? [0, 1, 2, 3, 2, 1, 0, -1] : [0, 1, 0, 2, 1, 0, 3, 1]
    for (let i = 0; i < 2; i++) {
      const eighth = beat * 2 + i
      if (texture[eighth] < 0 || (!this.boss && bar % 2 === 0 && eighth === 7)) continue
      const accent = eighth % 3 === 0
      const pitch = chord[texture[eighth]] + (texture[eighth] < 2 ? 12 : 0)
      const when = t + i * s * 0.5 + b.random() * 0.012
      b.tone(
        when,
        hz(pitch + this.shift),
        (accent ? 0.082 : 0.048) * (0.93 + 0.1 * b.random()),
        s * (accent ? 0.85 : 0.58),
        i ? 0.41 : -0.41,
        'bow',
        { attack: 0.038, cents: i ? 4 : -3 },
      )
      if (accent) b.air(when, 1480, 630, 0.036, 0.165, -0.26, 0.029, 0.8)
    }
    if (!beat || (beat === 2 && (!this.boss || bar % 2 === 1))) {
      b.drum(t, beat === 0 ? 58 : 78, beat === 0 ? 0.179 : 0.112, beat === 0 ? -0.21 : 0.17)
    }
    if (this.boss && beat === 1) b.drum(t + s * 0.5, 85, 0.115, 0.29, 0.75)
    if (beat === 3 && (this.boss || bar % 2 === 1)) {
      b.drum(t, 70, 0.139, -0.04, 0.81)
      if (bar % 4 === 3) b.drum(t + 0.5 * s, 91, 0.095, 0.34, 0.63)
    }
    if (this.boss && bar % 4 === 2 && !beat) {
      b.air(t, 3654, 975, 0.12, 1.99, 0.42, 0.015, 0.8)
      b.tone(t, 685, 0.031, 1.28, 0.4, 'sine', { slide: 670 })
      b.tone(t, 1127, 0.018, 0.78, 0.36)
    }
  }

  private weather(t: number, bar: number, chord: number[]) {
    const b = this.band,
      s = this.seconds
    const center = [281, 534, 178][this.region]
    const pan = bar % 2 === 0 ? -0.59 : 0.59
    const quiet = this.theme === 'death' || this.theme === 'shrine'
    b.air(t, center * 0.68, center * 1.72, 0.171, 8.9 * s, pan, s * 3.78, 0.87)
    b.air(t, center * 2.2, center * 0.88, 0.082, 9.1 * s, -pan, s * 3.19, 0.89)
    if (!quiet && this.region === 2 && bar % 2 === 0) {
      b.air(t + 1.18 * s, 85, 145, 0.34, 5.2 * s, 0.33, 0.85, 0.71)
    }
    if (!quiet && !this.first && bar % 8 === 4) {
      if (this.region === 1) {
        for (let i = 0; i < 4; i++) {
          b.tone(
            t + [0.08, 0.31, 0.68, 1.2][i],
            hz(chord[i] + this.shift + 24),
            0.034,
            2.71,
            -0.57 + i * 0.26,
            'harp',
            { attack: 0.032 },
          )
        }
      } else {
        b.bell(t + 0.06, hz(chord[0] + this.shift + (this.region === 2 ? 12 : 24)), 0.036, 5.1, -0.51)
      }
    }
  }
}
