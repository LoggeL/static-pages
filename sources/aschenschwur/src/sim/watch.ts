import type { Game } from './game'
import { stewardBuild, stewardCast, stewardRelic } from './steward'
import { stewardMayStart, type Orders } from './court'

/** Voluntary control only lives in this tab. The saved orders alone never
 * start a fight, spend gold, pick a relic or discard the results screen. */
export class Steward {
  active = false
  delay = -1
  candidate = ''
  private nextBuild = 0
  private nextCast = 0
  private builds = 0
  private ready = false

  stop() {
    this.active = false
    this.delay = -1
    this.candidate = ''
  }

  enter(g: Game, o: Orders) {
    this.delay = -1
    this.candidate = ''
    this.nextBuild = 0.3
    this.nextCast = g.s.clock + 0.1
    this.builds = 0
    this.ready = false
    if (!this.active) return
    switch (g.s.mode) {
      case 'choice':
        if (o.relics) {
          this.candidate = stewardRelic(g, o.doctrine)
          this.delay = 4
        }
        break
      case 'lost':
        if (o.repeat && !g.s.retreat) this.delay = 10
        else this.stop()
        break
      case 'ready':
        if (stewardMayStart(g, o)) this.delay = 3
        break
    }
  }

  // Wait on a manual placement, an open control or an unknown boss. The
  // player may still start early and always gets the full parry window.
  plan(g: Game, o: Orders, seconds: number) {
    if (!this.active || g.s.mode !== 'ready' || this.delay < 0) return
    this.delay = Math.max(0, this.delay - seconds)
    this.nextBuild -= seconds
    if (!this.ready && o.building && this.nextBuild <= 0 && this.builds < 25) {
      this.nextBuild = 0.25
      if (stewardBuild(g, o.doctrine)) {
        this.builds++
        return 'built'
      }
      this.ready = true
    }
    if (this.delay <= 0 && (!o.building || this.ready || this.builds >= 25)) {
      this.delay = -1
      if (!g.s.towers.length) {
        this.stop()
        return 'empty'
      }
      return 'start'
    }
  }

  battle(g: Game, o: Orders) {
    if (!this.active || !o.casting || g.s.mode !== 'combat' || g.s.clock < this.nextCast) return
    this.nextCast = g.s.clock + 0.6
    stewardCast(g, o.doctrine)
  }

  // Call only when the matching results/choice dialog is in front.
  waiting(g: Game, dt: number) {
    if (!this.active || this.delay < 0 || !['lost', 'choice'].includes(g.s.mode)) return
    this.delay -= dt
    if (this.delay > 0) return
    this.delay = -1
    if (g.s.mode === 'lost') return 'again'
    if (g.s.offer.includes(this.candidate)) return 'pick'
  }
}
