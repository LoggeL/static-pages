/** A small stereo orchestra. Every note is made from a harmonic spectrum or
 * filtered air. No samples, worklets, network or audio nodes before unlock. */
export type Voice = 'bow' | 'oo' | 'ah' | 'horn' | 'harp' | 'lute' | 'sine' | 'triangle'
type Rail = 'music' | 'fx'
type Note = {
  attack?: number
  hold?: number
  slide?: number
  cents?: number
  vibrato?: number
}

export function clip(x: number, lower = 0, upper = 1): number {
  return Number.isFinite(x) ? Math.min(upper, Math.max(lower, x)) : 0
}

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
const near = (x: number, center: number, width: number) => Math.exp(-(((x - center) / width) ** 2))

/** Frequency-dependent formants stay in place as the singer changes notes. */
function partial(voice: Voice, k: number, f: number): number {
  switch (voice) {
    case 'oo':
      return (
        (0.088 + 1.6 * near(f, 342, 124) + 0.58 * near(f, 765, 137) + 0.135 * near(f, 2320, 340)) / k ** 0.83
      )
    case 'ah':
      return (
        (0.18 + 1.48 * near(f, 640, 153) + 1.1 * near(f, 1025, 194) + 0.24 * near(f, 2490, 256)) / k ** 0.77
      )
    case 'horn':
      return (0.5 + 2.05 * near(f, 374, 272) + 0.53 * near(f, 942, 320)) / k ** 0.88
    case 'harp':
      return (k % 5 === 0 ? 0.08 : 1) / k ** 1.66
    case 'lute':
      // Pluck near the bridge, with two broad wooden body resonances.
      return (
        (Math.sin(k * 0.59) * (0.57 + 0.64 * near(f, 224, 114) + 0.46 * near(f, 482, 154))) /
        k ** 1.14
      )
    default:
      return (
        (0.69 +
          0.96 * near(f, 279, 132) +
          0.79 * near(f, 501, 91) +
          0.86 * near(f, 1280, 294) +
          0.83 * near(f, 2470, 465)) /
        k ** 0.94
      )
  }
}

/** Stereo cathedral impulse. Early reflections anchor the space. The diffuse
 * late tail loses brightness more quickly than its low and middle frequencies. */
function room(ctx: AudioContext, air: AudioBuffer) {
  const rate = ctx.sampleRate
  const impulse = ctx.createBuffer(2, Math.round(rate * 2.55), rate)
  const noise = air.getChannelData(0)
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch)
    const start = Math.round((0.019 + ch * 0.005) * rate)
    let lp = 0,
      energy = 0,
      amp = 1
    const falloff = Math.exp(-2.87 / rate)
    for (let i = start; i < data.length; i++) {
      const t = (i - start) / rate
      lp += (noise[(i + 29101 * ch) % noise.length] - lp) * (0.066 + 0.46 / (1 + t * 5))
      data[i] = lp * amp * Math.min(1, t * 19)
      energy += data[i] * data[i]
      amp *= falloff
    }
    const scale = 0.94 / Math.sqrt(energy)
    for (let i = start; i < data.length; i++) data[i] *= scale
    const reflections = [0.026, 0.047, 0.072, 0.096, 0.138, 0.191]
    reflections.forEach((time, j) => {
      const delta = ch === 0 ? 0 : j % 2 === 0 ? -0.0043 : 0.0056
      data[Math.round(rate * (time + delta))] += (0.23 * (j % 2 ? -1 : 1)) / (1 + j * 0.36)
    })
  }
  return impulse
}

type Playing = { rail: Rail; end: number; band: Band }

export class Hall {
  readonly air: AudioBuffer
  readonly music: GainNode
  readonly fx: GainNode
  private readonly table = new Map<string, PeriodicWave>()
  private readonly active = new Map<AudioScheduledSourceNode, Playing>()
  private readonly counts: Record<Rail, number> = { music: 0, fx: 0 }

  constructor(readonly ctx: AudioContext) {
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -13
    limiter.knee.value = 12
    limiter.ratio.value = 4
    limiter.attack.value = 0.004
    limiter.release.value = 0.22
    const master = ctx.createGain()
    master.gain.value = 0.89
    limiter.connect(master).connect(ctx.destination)

    this.air = ctx.createBuffer(1, Math.round(ctx.sampleRate * 3.1), ctx.sampleRate)
    const noise = this.air.getChannelData(0)
    // Keep sound design independent of any game or loot RNG.
    let state = 0x7d91504
    for (let i = 0; i < noise.length; i++) {
      state ^= state << 13
      state ^= state >>> 17
      state ^= state << 5
      noise[i] = state / 2147483648
    }
    const impulse = room(ctx, this.air)
    const channel = (amount: number) => {
      const input = ctx.createGain()
      const volume = ctx.createGain()
      volume.gain.value = 0
      input.connect(volume).connect(limiter)
      // One return per fader: muting effects also silences their reverb tails.
      const reverb = ctx.createConvolver()
      reverb.normalize = false
      reverb.buffer = impulse
      const wet = ctx.createGain()
      wet.gain.value = amount
      input.connect(reverb).connect(wet).connect(volume)
      return { input, volume }
    }
    const music = channel(0.47),
      fx = channel(0.29)
    this.music = music.input
    this.fx = fx.input
    this.musicLevel = music.volume.gain
    this.fxLevel = fx.volume.gain
  }

  private readonly musicLevel: AudioParam
  private readonly fxLevel: AudioParam

  mix(music: number, fx: number) {
    const t = this.ctx.currentTime
    this.musicLevel.setTargetAtTime(clip(music) ** 1.45, t, 0.018)
    this.fxLevel.setTargetAtTime(clip(fx) ** 1.45, t, 0.018)
  }

  timbre(voice: Voice, pitch: number) {
    // Four spectra per octave allow changes of register without keeping a
    // separate wavetable for every note and every amount of detuning.
    const bin = Math.round(4 * Math.log2(pitch / 110))
    const key = voice + bin
    let wave = this.table.get(key)
    if (!wave) {
      const fundamental = 110 * 2 ** (bin / 4)
      const count = Math.min(60, Math.ceil(5300 / fundamental))
      const real = new Float32Array(count + 1),
        imag = new Float32Array(count + 1)
      for (let n = 1; n <= count; n++) {
        const f = fundamental * n
        const a = partial(voice, n, f) / (1 + (f / 4100) ** 3)
        const phase = n * (n - 1) * (voice === 'horn' ? 0.19 : 1.13)
        real[n] = a * Math.sin(phase)
        imag[n] = a * Math.cos(phase)
      }
      wave = this.ctx.createPeriodicWave(real, imag)
      this.table.set(key, wave)
    }
    return wave
  }

  available(rail: Rail, limit: number) {
    return this.active.size < 100 && this.counts[rail] < limit
  }

  track(band: Band, source: AudioScheduledSourceNode, end: number) {
    const rail = band.rail
    this.active.set(source, { band, rail, end })
    this.counts[rail]++
    source.onended = () => {
      if (this.active.delete(source)) this.counts[rail]--
    }
    source.stop(end)
  }

  retire(band: Band, after: number) {
    const t = this.ctx.currentTime + after
    for (const [source, entry] of this.active) {
      if (entry.band === band && entry.end > t) source.stop(t)
    }
  }
}

export class Band {
  /** Applies only to new notes, so the previous chord can decay naturally. */
  expression = 1
  private readonly out: GainNode
  private seed = 0x71b342a
  private readonly ctx: AudioContext

  constructor(
    private readonly hall: Hall,
    readonly rail: Rail,
    private readonly limit = 50,
  ) {
    this.ctx = hall.ctx
    this.out = this.ctx.createGain()
    this.out.connect(hall[rail])
  }

  available() {
    return this.hall.available(this.rail, this.limit)
  }

  random() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  fade(seconds: number) {
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, seconds / 6)
    this.hall.retire(this, seconds)
  }

  private shape(start: number, peak: number, duration: number, pan: number, attack: number, hold: number) {
    peak *= this.expression
    const amp = this.ctx.createGain(),
      env = amp.gain
    const a = start + Math.min(duration * 0.88, attack)
    const h = Math.min(a + hold, start + duration * 0.92)
    env.setValueAtTime(0, start)
    env.linearRampToValueAtTime(peak, a)
    if (hold) env.linearRampToValueAtTime(peak * 0.81, h)
    // Leave enough body before the exponential tail, even for short plucks.
    env.exponentialRampToValueAtTime(peak * 0.21, h + (start + duration - h) * 0.46)
    env.exponentialRampToValueAtTime(0.00001, start + duration)
    if (this.ctx.createStereoPanner && Math.abs(pan) > 0.005) {
      const stereo = this.ctx.createStereoPanner()
      stereo.pan.value = clip(pan, -1, 1)
      amp.connect(stereo).connect(this.out)
    } else amp.connect(this.out)
    return amp
  }

  tone(
    start: number,
    pitch: number,
    peak: number,
    length: number,
    pan: number,
    voice: Voice = 'sine',
    opt: Note = {},
  ) {
    if (!this.available()) return
    const osc = this.ctx.createOscillator()
    if (voice === 'sine' || voice === 'triangle') osc.type = voice
    else osc.setPeriodicWave(this.hall.timbre(voice, pitch))
    osc.frequency.setValueAtTime(pitch, start)
    if (opt.slide) osc.frequency.exponentialRampToValueAtTime(opt.slide, start + length * 0.82)
    const cents = opt.cents ?? 0
    osc.detune.setValueAtTime(cents, start)
    if (opt.vibrato) {
      const half = 0.087 + this.random() * 0.028
      let sign = this.random() > 0.5 ? 1 : -1
      for (let dt = half; dt < length; dt += half) {
        const drift = opt.vibrato * Math.min(1, dt * 2.5) * (0.63 + this.random() * 0.37)
        osc.detune.linearRampToValueAtTime(cents + sign * drift, start + dt)
        sign *= -1
      }
    }
    const amp = this.shape(start, peak, length, pan, opt.attack ?? 0.004, opt.hold ?? 0)
    if (voice === 'lute') {
      // The tension relaxes after release. Upper partials fade before the
      // fundamental, especially on the heavy lower courses.
      osc.detune.setValueAtTime(cents + 9, start)
      osc.detune.linearRampToValueAtTime(cents + 2, start + 0.036)
      osc.detune.linearRampToValueAtTime(cents, start + 0.074)
      const body = this.ctx.createBiquadFilter()
      body.type = 'lowpass'
      body.Q.value = -2.7
      body.frequency.setValueAtTime(4350, start)
      body.frequency.exponentialRampToValueAtTime(1210 + pitch, start + 0.17)
      body.frequency.exponentialRampToValueAtTime(Math.max(320, pitch * 1.35), start + length)
      osc.connect(body).connect(amp)
    } else if (voice === 'horn' || voice === 'bow') {
      const color = this.ctx.createBiquadFilter()
      color.type = 'lowpass'
      color.Q.value = -0.5
      const bright = voice === 'horn' ? 1610 : 3620
      color.frequency.setValueAtTime(Math.max(340, pitch * 1.6), start)
      color.frequency.exponentialRampToValueAtTime(bright, start + (opt.attack ?? 0.004))
      color.frequency.exponentialRampToValueAtTime(Math.max(440, pitch * 2), start + length)
      osc.connect(color).connect(amp)
    } else osc.connect(amp)
    osc.start(start)
    this.hall.track(this, osc, start + length + 0.012)
  }

  air(
    start: number,
    from: number,
    to: number,
    peak: number,
    length: number,
    pan: number,
    attack = 0.005,
    q = 1,
  ) {
    if (!this.available()) return
    const noise = this.ctx.createBufferSource(),
      color = this.ctx.createBiquadFilter()
    noise.buffer = this.hall.air
    noise.loop = true
    noise.playbackRate.value = 0.87 + this.random() * 0.26
    color.type = 'bandpass'
    color.Q.value = q
    color.frequency.setValueAtTime(from, start)
    color.frequency.exponentialRampToValueAtTime(to, start + length)
    noise.connect(color).connect(this.shape(start, peak, length, pan, attack, 0))
    noise.start(start, this.random() * 2.8)
    this.hall.track(this, noise, start + length + 0.012)
  }

  // An inharmonic bell, with a low hum tone and a short, bright strike.
  bell(start: number, pitch: number, peak: number, length: number, pan: number) {
    this.tone(start, pitch * 0.502, peak * 0.57, length, pan, 'sine', { attack: 0.016 })
    this.tone(start, pitch, peak, length * 0.85, pan, 'sine', { attack: 0.007 })
    this.tone(start, pitch * 1.197, peak * 0.34, length * 0.53, pan + 0.11)
    this.tone(start, pitch * 2.013, peak * 0.27, length * 0.39, pan - 0.11)
    this.tone(start, pitch * 2.71, peak * 0.11, length * 0.21, pan)
    this.air(start, 1862, 635, peak * 1.8, 0.113, pan)
  }

  drum(start: number, pitch: number, peak: number, pan: number, size = 1) {
    this.tone(start, pitch * 1.79, peak * 0.84, 0.113 * size, pan, 'sine', { slide: pitch, attack: 0.002 })
    this.tone(start + 0.009, pitch, peak, 0.87 * size, pan, 'sine', { slide: pitch * 0.88, attack: 0.025 })
    this.tone(start, pitch * 1.52, peak * 0.44, 0.44 * size, pan, 'triangle', { slide: pitch * 1.45 })
    this.air(start, 890, 133, peak * 2.2, 0.38 * size, pan, 0.003, 0.6)
  }
}
