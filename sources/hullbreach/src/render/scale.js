/**
 * Dynamic resolution: turns the time between pictures into a share of the full resolution. Pure logic, no browser needed.
 *
 * It aims at 60 pictures a second. More is welcome and never a reason to act, so a 120 Hz display is not punished. Decisions fall every WINDOW seconds
 * on the mean without the worst picture, so one hiccup changes nothing. Behind vsync nobody can see how much time is left; the way up is therefore a trial: one step,
 * and if that was too much, back again and a longer pause before the next try. Steps that hold make the next one larger and sooner. When less resolution does not help (slow simulation, a display with
 * 50 or 30 Hz, a browser that saves power), it goes back up and accepts the pace.
 */
const WINDOW = .2, SETTLE = .1, WAIT = 1.5, WAIT_MAX = 40, PROVE = 1, STEP = 1.07, STEP_MAX = 1.3;

export class ScaleControl {
  constructor({ goal = 1 / 60, min = .55 } = {}) { this.goal = goal; this.min = min; this.reset(); }

  /** Start over at full resolution, for example with a new battle or another quality level. */
  reset() {
    this.scale = 1; this.starved = 0;                       // starved: seconds at the lowest resolution, a hint that the quality level is too high
    this.time = 0; this.n = 0; this.worst = 0; this.busy = 0; this.hold = SETTLE;
    this.slow = 0; this.calm = 0; this.wait = WAIT; this.trial = 0; this.before = 1; this.step = STEP;
    this.from = 0; this.pace = 0; this.accept = 0; this.patience = 0;
  }

  /** dt: seconds since the last picture, work: seconds of it spent in JavaScript, without drawing calls. Returns the share of the resolution to use, min..1. */
  sample(dt, work = 0) {
    if (!(dt > 0)) return this.scale;
    if (dt > .4) { this.time = this.n = this.worst = this.busy = 0; this.hold = SETTLE; return this.scale; }           // hidden tab, loading, a dialog
    if (this.hold > 0) { this.hold -= dt; return this.scale; }
    this.time += dt; this.n++; this.busy += work; if (dt > this.worst) this.worst = dt;
    if (this.time >= WINDOW && this.n >= 4) { const n = this.n - 1, mean = (this.time - this.worst) / n, busy = this.busy / this.n, span = this.time; this.time = this.n = this.worst = this.busy = 0; this.judge(mean, busy, span); }
    return this.scale;
  }

  judge(mean, busy, span) {
    const goal = Math.max(this.goal, this.accept); if (this.scale <= this.min + .01) this.starved += span;
    if (this.accept) { this.patience -= span; if (this.patience <= 0 || mean < this.accept * .8) this.accept = 0; }
    if (mean > goal * 1.12) {
      this.calm = 0; this.slow++;
      if (this.trial > 0) { this.trial = 0; this.wait = Math.min(WAIT_MAX, Math.max(WAIT, this.wait) * 2.2); this.step = STEP; this.slow = 0; this.set(this.before); return; }
      this.wait = Math.max(WAIT, this.wait); this.step = STEP;
      if (busy > mean * .7 || this.slow < 2) return;                                                                   // JavaScript is the brake, or only a moment
      if (!this.from) { this.from = this.scale; this.pace = mean; }
      if (this.scale <= Math.max(this.min + .001, this.from * .78) && mean > this.pace * .93) {                       // it did not get faster: resolution is not the problem
        this.accept = mean; this.patience = 20; this.set(this.from); this.from = 0; this.slow = 0; return;
      }
      this.set(this.scale * Math.min(.95, Math.max(.82, Math.sqrt(goal / mean))));
      return;
    }
    this.slow = 0; this.from = 0;
    if (this.trial > 0 && (this.trial -= span) <= 0) { this.wait = WAIT / 3; this.step = Math.min(STEP_MAX, this.step * 1.07); }                                                 // the step held
    if (this.scale >= 1 || this.trial > 0) return;
    this.calm += span; const spare = mean < goal * .8;                                                                // seen only on fast displays or without vsync
    if (this.calm >= (spare ? .4 : this.wait)) { this.calm = 0; this.before = this.scale; this.trial = PROVE; this.set(this.scale * (spare ? Math.max(1.12, this.step) : this.step)); }
  }

  set(s) { s = Math.min(1, Math.max(this.min, s)); if (s > .985) s = 1; if (s !== this.scale) { this.scale = s; this.hold = SETTLE; } }
}

/** First guess of the quality level from the milliseconds a picture of the menu takes at the highest level. A battle needs about twice as long. */
export const levelFor = (ms) => (ms <= 10 ? 2 : ms <= 22 ? 1 : 0);
/** After a battle: one level less when the resolution was at its lower end for a good part of it. */
export const levelAfter = (level, starved, seconds) => (level > 0 && starved > 12 && starved > seconds * .25 ? level - 1 : level);
