import { Hall, clip } from './sound/hall'
import { Effects } from './sound/effects'
import { herald, type Herald } from './sound/boss'
import { Canticle, transpose, type Theme } from './sound/score'

/** Sound is opt-in through the first gesture. There is deliberately no shared
 * context or global event listener, so another game on the site stays quiet. */
export class AudioDirector {
  private hall?: Hall
  private effects?: Effects
  private music?: Canticle
  private timer?: number
  private hidden = false
  private disabled = false
  private musicLevel = 0.68
  private fxLevel = 0.78
  private theme: Theme = 'plan'
  private region = 0
  private patron?: Herald
  private readonly bookmark: Record<Theme, number> = { plan: 0, battle: 0, shrine: 0, death: 0, boss: 0, court: 0 }

  /** Call on pointerdown / keydown. Safe to repeat after mobile interruptions. */
  unlock(): void {
    if (this.hidden || this.disabled || typeof window === 'undefined') return
    if (this.hall?.ctx.state === 'closed') this.dispose()
    if (this.hall) {
      if (this.hall.ctx.state !== 'running') this.resume()
      return
    }
    const Context =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Context) return
    let ctx: AudioContext | undefined
    try {
      ctx = new Context()
      if (ctx.state !== 'running') void ctx.resume().catch(() => {})
      // A one-frame silent buffer inside the gesture unlocks older iOS WebKit.
      const primer = ctx.createBufferSource()
      primer.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
      primer.connect(ctx.destination)
      primer.start()
      this.hall = new Hall(ctx)
      this.effects = new Effects(this.hall)
      this.hall.mix(this.musicLevel, this.fxLevel)
      ctx.onstatechange = () => this.sync()
      this.sync()
    } catch {
      // Restricted WebViews may expose AudioContext while rejecting creation.
      if (ctx) void ctx.close().catch(() => {})
      this.hall = undefined
      this.effects = undefined
      this.disabled = true
    }
  }

  volume(music: number, sfx: number): void {
    const m = clip(music),
      f = clip(sfx)
    if (this.musicLevel === m && this.fxLevel === f) return
    this.musicLevel = m
    this.fxLevel = f
    this.hall?.mix(m, f)
    if (!m) this.stopScore()
    this.sync()
  }

  scene(theme: Theme, level = this.region): void {
    const region = Math.round(clip(level, 0, 2))
    if (theme === this.theme && region === this.region) return
    this.stopScore()
    if (theme !== 'boss') this.patron = undefined
    this.theme = theme
    this.region = region
    this.sync()
  }

  play(cue: string, pan = 0): void {
    if (cue === 'boss' || cue.startsWith('boss-')) {
      this.patron = herald(cue)
      if (this.music) this.music.herald = this.patron
    }
    if (!this.effects || this.hidden || !this.fxLevel || this.hall?.ctx.state === 'closed') return
    this.effects.play(cue, pan, transpose[this.region])
  }

  suspend(): void {
    this.hidden = true
    this.stopTimer()
    const ctx = this.hall?.ctx
    if (ctx && ctx.state !== 'closed') void ctx.suspend().catch(() => {})
  }

  resume(): void {
    this.hidden = false
    const ctx = this.hall?.ctx
    if (!ctx || ctx.state === 'closed') return
    // Also enqueue a resume directly after a pending visibility suspend.
    void ctx
      .resume()
      .then(() => this.sync())
      .catch(() => {})
    this.sync()
  }

  dispose(): void {
    this.stopTimer()
    const ctx = this.hall?.ctx
    if (ctx) {
      ctx.onstatechange = null
      if (ctx.state !== 'closed') void ctx.close().catch(() => {})
    }
    this.hall = this.music = this.effects = undefined
  }

  private stopTimer() {
    if (this.timer !== undefined) window.clearInterval(this.timer)
    this.timer = undefined
  }

  private stopScore() {
    if (this.music) {
      const cursor = this.music.stop()
      this.bookmark[this.theme] = this.theme === 'death' ? 0 : cursor
      this.music = undefined
    }
  }

  private sync() {
    if (this.hidden || !this.hall || !this.musicLevel || this.hall.ctx.state !== 'running') {
      this.stopTimer()
      return
    }
    this.music ??= new Canticle(this.hall, this.theme, this.region, this.bookmark[this.theme])
    this.music.herald = this.patron
    this.music.update()
    this.timer ??= window.setInterval(() => this.music?.update(), 79)
  }
}
