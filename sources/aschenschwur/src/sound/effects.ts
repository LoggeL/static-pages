import { Band, Hall, clip, hz } from './hall'
import { entrance, herald } from './boss'
import { pluck, spark } from './court'

// Rapid shots share a quieter bus with a smaller budget. A full board still
// leaves room for a warning, a spell or a reward at accelerated game speed.
const cooldown: Record<string, number> = {
  hover: 0.069,
  pick: 0.037,
  cancel: 0.041,
  error: 0.17,
  impact: 0.118,
  kill: 0.102,
  leak: 0.18,
  cast: 0.36,
  boss: 0.8,
  phase: 0.4,
  break: 0.114,
  death: 0.82,
  reward: 0.25,
  window: 0.21,
  parry: 0.14,
  equip: 0.09,
  revive: 0.9,
  collect: 0.15,
  stoke: 0.11,
  dispatch: 0.32,
  expand: 0.29,
}
const priority = new Set(['boss', 'window', 'parry', 'phase', 'leak', 'revive', 'death'])

export class Effects {
  private readonly foreground: Band
  private readonly combat: Band
  private readonly critical: Band
  private readonly last = new Map<string, number>()
  private lastShot = -1

  constructor(private readonly hall: Hall) {
    this.foreground = new Band(hall, 'fx', 41)
    this.combat = new Band(hall, 'fx', 26)
    this.critical = new Band(hall, 'fx')
  }

  play(cue: string, pan: number, shift: number) {
    const t = this.hall.ctx.currentTime + 0.007
    const p = clip(pan, -1, 1) * 0.79
    const shot = cue.startsWith('shot-')
    const spell = cue.startsWith('spell-')
    const boss = herald(cue)
    const key = boss ? 'boss' : cue
    const background = shot || cue === 'kill' || cue === 'impact' || cue === 'hover'
    if (t - (this.last.get(key) ?? -100) < (shot ? 0.103 : spell ? 0.12 : (cooldown[key] ?? 0.042))) return
    const b = background ? this.combat : priority.has(key) ? this.critical : this.foreground
    if (!b.available()) return
    if (boss) {
      entrance(b, boss, t, p, shift)
      this.last.set(key, t)
      return
    }
    if (shot) {
      if (t - this.lastShot < 0.048) return
      this.lastShot = t
    }
    const jitter = 0.91 + b.random() * 0.18
    const pitch = (note: number) => hz(note + shift)
    const glint = (notes: number[], gap: number, strength: number, length = 1.65) => {
      notes.forEach((note, i) => {
        const when = t + i * gap
        const loc = p + (i % 2 ? 0.14 : -0.14)
        const f = pitch(note)
        b.tone(when, f, strength, length, loc, 'harp', { attack: 0.011 })
        b.tone(when + 0.008, f * 2.008, strength * 0.265, length * 0.63, loc + 0.07)
      })
    }
    switch (cue) {
      case 'collect': {
        const answer = b.random() < 0.5 ? 74 : 69
        pluck(b, t, 57 + shift, 0.098, p - 0.12, 1.07)
        pluck(b, t + 0.063, 62 + shift, 0.096, p + 0.09, 1.13)
        b.tone(t + 0.145, pitch(answer), 0.068, 1.19, p + 0.12, 'harp', { attack: 0.011 })
        b.tone(t + 0.147, pitch(answer) * 2.005, 0.021, 0.47, p + 0.19)
        b.tone(t + 0.051, pitch(69), 0.058, 1.12, p - 0.08, 'oo', { attack: 0.21, vibrato: 7 })
        b.air(t, 464, 2713, 0.129, 0.46, p, 0.142, 1.16)
        spark(b, t + 0.127, p + 0.14, 0.099)
        break
      }
      case 'stoke':
        // A log settles, then the coals take a breath and throw sparks.
        b.tone(t, 181 * jitter, 0.074, 0.164, p, 'triangle', { slide: 96 })
        b.air(t, 1531, 237, 0.215, 0.204, p, 0.008, 0.63)
        b.air(t + 0.036, 158, 496, 0.388, 0.913, p, 0.198, 0.48)
        b.air(t + 0.099, 651, 1563, 0.135, 0.68, p + 0.09, 0.123, 0.82)
        for (let i = 0; i < 5; i++) {
          spark(b, t + 0.09 + b.random() * 0.51, p + b.random() * 0.34 - 0.17, 0.169 - i * 0.018)
        }
        break
      case 'dispatch': {
        b.tone(t, pitch(50), 0.098, 0.78, p, 'horn', { attack: 0.078, hold: 0.12, cents: -3 })
        b.tone(t + 0.253, pitch(57), 0.089, 1.46, p + 0.17, 'horn', { attack: 0.119, hold: 0.23 })
        // The small patrol recedes toward the gate on the right.
        for (const [i, offset] of [0.038, 0.146, 0.311, 0.546, 0.64, 0.786].entries()) {
          const loc = p * (1 - i * 0.13) + i * 0.094
          const level = 0.076 - i * 0.009
          b.tone(t + offset, (i % 2 ? 193 : 156) * jitter, level, 0.137, loc, 'lute', { slide: 82 })
          b.air(t + offset, 1031, 346, level * 2.71, 0.124, loc, 0.004, 0.64)
        }
        break
      }
      case 'expand':
        b.air(t, 758, 124, 0.301, 0.31, p, 0.008, 0.61)
        b.tone(t, 163 * jitter, 0.117, 0.34, p - 0.11, 'triangle', { slide: 90 })
        b.air(t + 0.127, 1982, 423, 0.191, 0.241, p + 0.11)
        b.drum(t + 0.134, 94, 0.117, p, 0.62)
        pluck(b, t + 0.186, 50 + shift, 0.076, p - 0.16, 1.54)
        pluck(b, t + 0.237, 57 + shift, 0.058, p + 0.14, 1.47)
        b.bell(t + 0.308, pitch(74), 0.055, 2.06, p)
        break
      case 'hover':
        b.air(t, 2320, 1490, 0.067, 0.059, p, 0.004, 0.75)
        b.tone(t, 1160 * jitter, 0.016, 0.094, p)
        break
      case 'pick':
        b.air(t, 2190, 970, 0.185, 0.108, p, 0.002)
        b.tone(t, 395 * jitter, 0.071, 0.096, p, 'harp', { slide: 275 })
        b.tone(t + 0.021, pitch(81), 0.056, 0.213, p, 'harp')
        break
      case 'cancel':
        b.air(t, 1240, 288, 0.18, 0.26, p, 0.022)
        b.tone(t, 234 * jitter, 0.049, 0.195, p, 'harp', { slide: 140 })
        break
      case 'error':
        b.air(t, 324, 121, 0.36, 0.194, p, 0.003, 0.63)
        b.tone(t, 108, 0.104, 0.31, p, 'horn', { slide: 84 })
        b.tone(t + 0.09, 97, 0.076, 0.284, p, 'triangle', { slide: 77 })
        break
      case 'build': {
        b.air(t, 820, 238, 0.47, 0.44, p, 0.004, 0.64)
        b.drum(t, 91 * jitter, 0.209, p, 0.84)
        for (let i = 0; i < 5; i++) {
          const tap = t + 0.052 + b.random() * 0.296
          b.air(tap, 1650 + b.random() * 2250, 425, 0.18 - 0.022 * i, 0.121, p + b.random() * 0.27 - 0.13)
        }
        b.bell(t + 0.115, pitch(74), 0.073, 1.34, p)
        break
      }
      case 'upgrade':
        b.air(t, 402, 2103, 0.24, 0.52, p, 0.26, 1.3)
        b.drum(t, 121, 0.128, p, 0.52)
        glint([62, 69, 74], 0.103, 0.089)
        b.tone(t + 0.18, pitch(62), 0.083, 1.24, p, 'oo', { attack: 0.18, vibrato: 7 })
        break
      case 'sell':
        b.air(t, 1970, 170, 0.24, 0.48, p, 0.028, 0.82)
        glint([81, 74, 69], 0.056, 0.054, 0.56)
        break
      case 'purchase':
        for (let i = 0; i < 4; i++) {
          const tap = t + i * 0.06 + b.random() * 0.022
          b.air(tap, 4490, 2108, 0.076, 0.064, p, 0.002, 0.79)
          b.tone(tap, pitch([81, 86, 88, 93][i]), 0.047, 0.43, p + (i - 1) * 0.088, 'harp')
        }
        break
      case 'equip':
        b.air(t, 2196, 587, 0.188, 0.261, p, 0.021, 0.71)
        b.tone(t + 0.06, 184 * jitter, 0.088, 0.317, p, 'harp', { slide: 129 })
        b.air(t + 0.082, 3220, 1316, 0.144, 0.121, p, 0.002, 0.63)
        b.tone(t + 0.086, 914 * jitter, 0.043, 0.179, p + 0.11)
        b.tone(t + 0.098, 1477 * jitter, 0.029, 0.145, p - 0.11)
        break
      case 'relic':
        b.air(t, 280, 1540, 0.236, 1.28, p, 0.52, 0.94)
        b.bell(t + 0.31, pitch(69), 0.098, 3.2, p)
        glint([50, 57, 65, 69, 74], 0.104, 0.066, 2.4)
        b.tone(t + 0.13, pitch(62), 0.087, 2.42, p + 0.26, 'ah', { attack: 0.57, vibrato: 8 })
        break
      case 'reward':
        b.air(t, 660, 2910, 0.117, 0.67, p, 0.31)
        glint([69, 74, 77, 81], 0.092, 0.066)
        break
      case 'start':
        b.drum(t, 62, 0.225, p, 1.14)
        b.tone(t, pitch(38), 0.139, 1.74, -0.27, 'horn', { attack: 0.123, hold: 0.36, cents: -5 })
        b.tone(t + 0.117, pitch(45), 0.116, 1.54, 0.28, 'horn', { attack: 0.16, hold: 0.22, cents: 6 })
        b.air(t, 93, 478, 0.344, 1.32, p, 0.35, 0.91)
        break
      case 'clear':
        glint([50, 57, 62, 65, 69], 0.123, 0.071, 2.41)
        b.tone(t, pitch(50), 0.119, 2.34, p - 0.19, 'horn', { attack: 0.117, hold: 0.32 })
        b.tone(t + 0.26, pitch(57), 0.081, 2.16, p + 0.31, 'oo', { attack: 0.35, vibrato: 10 })
        b.bell(t + 0.53, pitch(74), 0.059, 2.9, p)
        break
      case 'kill':
        b.air(t, 1050 * jitter, 107, 0.245, 0.287, p, 0.004, 0.66)
        b.tone(t, 187 * jitter, 0.057, 0.224, p, 'triangle', { slide: 78 })
        b.air(t + 0.054, 2534, 931, 0.079, 0.241, p, 0.027)
        break
      case 'impact':
        b.air(t, 1460, 388, 0.126, 0.154, p, 0.002, 0.79)
        b.tone(t, 248 * jitter, 0.045, 0.117, p, 'triangle', { slide: 81 })
        break
      case 'leak':
        b.drum(t, 59, 0.237, p)
        b.air(t, 1940, 340, 0.246, 0.642, p, 0.014)
        b.tone(t, pitch(51), 0.134, 0.86, p - 0.16, 'horn', { attack: 0.037, slide: pitch(47) })
        b.tone(t + 0.041, pitch(45), 0.118, 0.99, p + 0.19, 'horn', { attack: 0.063, slide: pitch(42) })
        break
      case 'boss':
        b.bell(t, pitch(45), 0.167, 4.65, p)
        b.drum(t + 0.123, 51, 0.239, p, 1.42)
        b.air(t, 113, 541, 0.491, 2.71, -0.29, 0.59, 0.79)
        b.tone(t + 0.28, pitch(38), 0.17, 3.3, 0.34, 'horn', { attack: 0.47, hold: 0.71 })
        b.tone(t + 0.346, pitch(46), 0.094, 2.42, -0.34, 'ah', { attack: 0.38, hold: 0.58, vibrato: 14 })
        break
      case 'cast':
        b.air(t, 209, 1950, 0.279, 0.998, p, 0.47, 1.5)
        b.tone(t, 106, 0.105, 1.08, p, 'bow', { attack: 0.4, slide: 312 })
        b.tone(t + 0.028, 137, 0.076, 0.971, p, 'oo', { attack: 0.4, slide: 467 })
        break
      case 'window':
        // A short, distinct upbeat marks the first parryable frame.
        b.air(t, 2991, 978, 0.186, 0.117, p, 0.002, 0.89)
        b.tone(t, pitch(81), 0.098, 0.36, p, 'harp', { attack: 0.003 })
        b.tone(t + 0.04, pitch(86), 0.072, 0.36, p)
        break
      case 'parry':
        b.drum(t, 117, 0.171, p, 0.57)
        b.air(t, 4281, 503, 0.287, 0.84, p, 0.002, 0.71)
        b.bell(t + 0.018, pitch(74), 0.111, 1.72, p)
        b.tone(t + 0.073, pitch(81), 0.066, 1.12, p - 0.19, 'harp')
        b.tone(t + 0.117, pitch(62), 0.078, 1.31, p + 0.19, 'oo', { attack: 0.13 })
        break
      case 'phase':
        b.air(t, 432, 107, 0.54, 2.57, p, 0.33, 0.71)
        b.drum(t + 0.24, 58, 0.198, p, 1.42)
        b.bell(t + 0.29, pitch(50), 0.122, 2.67, p)
        b.tone(t, pitch(57), 0.14, 2.86, p - 0.29, 'ah', { attack: 0.37, slide: pitch(50), vibrato: 11 })
        b.tone(t + 0.08, pitch(58), 0.082, 2.29, p + 0.29, 'ah', {
          attack: 0.29,
          slide: pitch(51),
          vibrato: 15,
        })
        break
      case 'break':
        b.air(t, 2510, 286, 0.31, 0.75, p, 0.011, 0.68)
        b.drum(t, 84, 0.143, p, 0.86)
        for (let i = 0; i < 4; i++) {
          b.tone(t + b.random() * 0.15, 642 + b.random() * 850, 0.029, 0.139 + b.random() * 0.31, p, 'harp')
        }
        break
      case 'death':
        b.drum(t, 54, 0.25, p, 1.74)
        b.bell(t + 0.047, pitch(50), 0.14, 5.51, p)
        b.air(t, 880, 78, 0.488, 3.67, p, 0.126, 0.71)
        b.tone(t + 0.32, pitch(38), 0.148, 4.8, p + 0.25, 'horn', { attack: 0.5, slide: pitch(33) })
        b.tone(t + 0.21, pitch(45), 0.118, 4.52, p - 0.25, 'bow', { attack: 0.68, slide: pitch(41) })
        break
      case 'revive':
        b.drum(t, 68, 0.156, p)
        b.air(t, 193, 1285, 0.336, 1.65, p, 0.62)
        b.tone(t, pitch(38), 0.134, 2.67, p, 'horn', { attack: 0.53, slide: pitch(50) })
        glint([50, 57, 62, 66, 69, 74], 0.122, 0.078, 2.26)
        b.tone(t + 0.39, pitch(62), 0.097, 2.81, p - 0.35, 'ah', { attack: 0.38, vibrato: 9 })
        b.tone(t + 0.47, pitch(69), 0.078, 2.59, p + 0.35, 'oo', { attack: 0.42, vibrato: 11 })
        break

      case 'shot-bow':
        b.tone(t, 316 * jitter, 0.083, 0.19, p, 'harp', { slide: 147 })
        b.air(t, 1183, 3808, 0.193, 0.204, p, 0.005, 0.83)
        b.air(t + 0.037, 2781 * jitter, 514, 0.111, 0.218, p, 0.035)
        break
      case 'shot-fire':
        b.air(t, 264, 872, 0.331, 0.46, p, 0.065, 0.6)
        b.tone(t, 169 * jitter, 0.061, 0.31, p, 'triangle', { slide: 62 })
        b.air(t + 0.061, 2610, 785, 0.071, 0.315, p, 0.013)
        break
      case 'shot-frost':
        b.air(t, 2780, 820, 0.132, 0.363, p, 0.013, 1.7)
        b.tone(t, 1278 * jitter, 0.035, 0.417, p, 'sine', { slide: 1568 * jitter })
        b.tone(t + 0.041, 1640 * jitter, 0.019, 0.255, p)
        break
      case 'shot-storm':
        b.air(t, 3380, 162, 0.204, 0.17, p, 0.002, 0.51)
        b.tone(t, 473 * jitter, 0.044, 0.124, p, 'triangle', { slide: 89 })
        b.air(t + 0.057, 2297, 389, 0.154, 0.16, p, 0.002, 0.6)
        b.air(t + 0.094, 276, 79, 0.248, 0.29, p, 0.014)
        break
      case 'shot-sun':
        b.tone(t, pitch(74), 0.053, 0.514, p, 'oo', { attack: 0.055, cents: (jitter - 1) * 112 })
        b.tone(t + 0.041, pitch(81), 0.026, 0.429, p, 'harp')
        b.air(t, 803, 2180, 0.096, 0.279, p, 0.074)
        break
      case 'shot-plague':
        b.air(t, 572, 149, 0.257, 0.358, p, 0.051, 0.91)
        b.tone(t, 128 * jitter, 0.062, 0.181, p, 'sine', { slide: 462 * jitter })
        b.tone(t + 0.092, 181 * jitter, 0.042, 0.154, p, 'sine', { slide: 591 })
        break
      case 'shot-bell':
        b.tone(t, pitch(50), 0.068, 0.91, p, 'triangle', { attack: 0.013, cents: -8 })
        b.tone(t, pitch(50) * 2.37, 0.034, 0.638, p)
        b.tone(t + 0.019, pitch(50) * 4.12, 0.023, 0.34, p)
        b.air(t, 1440, 287, 0.123, 0.287, p)
        break
      case 'shot-mortar':
        b.drum(t, 65 * jitter, 0.109, p, 0.78)
        b.air(t, 893, 174, 0.192, 0.631, p, 0.004, 0.53)
        break

      case 'spell-meteor':
        b.air(t, 464, 2260, 0.366, 0.687, p - 0.28, 0.42, 0.61)
        b.tone(t, 745, 0.054, 0.69, p, 'triangle', { attack: 0.18, slide: 92 })
        b.drum(t + 0.418, 58, 0.25, p, 1.52)
        b.air(t + 0.413, 993, 72, 0.584, 1.78, p, 0.011, 0.48)
        b.air(t + 0.673, 154, 76, 0.59, 2.12, p + 0.19, 0.29, 0.71)
        break
      case 'spell-freeze':
        b.air(t, 890, 3436, 0.237, 1.54, p, 0.35, 1.7)
        for (let i = 0; i < 9; i++) {
          b.tone(
            t + b.random() * 0.413,
            pitch([81, 86, 89, 93][i % 4]),
            0.034,
            1 + b.random() * 0.65,
            p + b.random() * 1.34 - 0.67,
            'harp',
            { attack: 0.016, cents: b.random() * 22 - 11 },
          )
        }
        b.tone(t, pitch(62), 0.088, 1.74, p, 'oo', { attack: 0.36, vibrato: 10 })
        break
      case 'spell-heal':
        b.air(t, 176, 1287, 0.227, 1.63, p, 0.51)
        glint([57, 62, 66, 69, 74], 0.106, 0.074, 2.17)
        b.tone(t + 0.09, pitch(62), 0.117, 2.63, p - 0.24, 'oo', { attack: 0.57, vibrato: 9 })
        b.tone(t + 0.126, pitch(69), 0.086, 2.43, p + 0.24, 'oo', { attack: 0.62, vibrato: 12 })
        break
      case 'spell-curse':
        b.air(t, 1160, 149, 0.327, 1.84, p, 0.194, 1.3)
        b.tone(t, 489, 0.088, 1.65, p - 0.29, 'ah', { attack: 0.28, slide: 112, vibrato: 33 })
        b.tone(t + 0.11, 537, 0.083, 1.82, p + 0.29, 'oo', { attack: 0.31, slide: 123, vibrato: 27 })
        b.bell(t + 0.318, pitch(45), 0.101, 2.65, p)
        break
      case 'spell-haste':
        for (let i = 0; i < 4; i++) {
          const when = t + [0.0, 0.197, 0.349, 0.457][i]
          b.air(when, 326, 2390, 0.172, 0.426, -0.65 + i * 0.43, 0.092)
          b.tone(when, pitch(50 + i * 5), 0.082, 0.689, p, 'bow', { attack: 0.081 })
        }
        b.drum(t + 0.51, 104, 0.119, p, 0.72)
        break
      case 'spell-void':
        b.air(t, 1280, 89, 0.412, 2.25, p, 0.72, 1.56)
        b.tone(t, 175, 0.159, 2.62, p - 0.35, 'bow', { attack: 0.69, slide: 39, vibrato: 31 })
        b.tone(t, 139, 0.154, 2.27, p + 0.35, 'horn', { attack: 0.65, slide: 42, vibrato: 23 })
        b.drum(t + 0.78, 51, 0.18, p, 1.27)
        break
      case 'spell-chain':
        for (let i = 0; i < 5; i++) {
          const where = i ? (i % 2 ? 0.47 : -0.47) : p
          const when = t + i * 0.081
          b.air(when, 2381 + b.random() * 1260, 196, 0.294, 0.26, where, 0.002, 0.42)
          b.tone(when, 721 * jitter, 0.065, 0.148, where, 'triangle', { slide: 91 })
        }
        b.air(t + 0.309, 273, 61, 0.589, 1.54, p, 0.17, 0.65)
        b.drum(t + 0.34, 59, 0.18, p, 1.18)
        break
      case 'spell-ward':
        b.bell(t, pitch(57), 0.112, 2.84, p)
        b.tone(t, pitch(50), 0.119, 2.23, p - 0.28, 'horn', { attack: 0.248, hold: 0.39 })
        b.tone(t + 0.07, pitch(62), 0.073, 2.24, p + 0.28, 'oo', { attack: 0.24, vibrato: 7 })
        b.air(t, 294, 1473, 0.263, 1.21, p, 0.37, 1.3)
        break
      default:
        return
    }
    this.last.set(cue, t)
  }
}
