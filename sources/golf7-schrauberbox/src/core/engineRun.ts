/** Shared animation and sound parameters for the four-cylinder simulation. */
export const IDLE_RPM = 825;
export const START_BEAT = 0.14;
export const START_BEATS = 6;
export const IGNITION_AT = START_BEATS * START_BEAT - 0.02;
export const START_FLARE = 1.9;
export const SETTLE_TIME = 1.1;

const IDLE_SPEED = IDLE_RPM * 6; // degrees per second
const STOP_TIME = 0.48;
const CATCH_TIME = 0.1;
const CRANK_SPEED = 180 / START_BEAT;

function speedAt(t: number): number {
  // A starter labours at each compression. After ignition the initial revs die away.
  if (t < IGNITION_AT - CATCH_TIME) {
    return CRANK_SPEED * Math.min(1, t / 0.08) * (1 - 0.1 * Math.cos(t * 2 * Math.PI / START_BEAT));
  }
  if (t < IGNITION_AT) {
    const k = (t + CATCH_TIME - IGNITION_AT) / CATCH_TIME;
    return CRANK_SPEED + (IDLE_SPEED * START_FLARE - CRANK_SPEED) * k * k * (3 - 2 * k);
  }
  return IDLE_SPEED * START_FLARE ** Math.max(0, 1 - (t - IGNITION_AT) / SETTLE_TIME);
}

/** Extra crank angle during the test run. The manual timing check has its own angle. */
export class EngineRun {
  private running = false;
  private age = 0;
  private coastFrom = 0;
  private blip = 0;
  private throttle = 0;
  speed = 0;
  angle = 0;

  get rpm(): number { return this.speed / 6; }

  /** A short, repeatable accelerator tap. Let ignition finish before taking throttle. */
  rev(): void {
    if (this.running) this.blip = 0.43;
  }

  setRunning(on: boolean, restoring = false): void {
    if (restoring || !on) this.blip = this.throttle = 0;
    if (restoring) {
      this.angle = 0;
      this.speed = on ? IDLE_SPEED : 0;
      this.age = on ? IGNITION_AT + SETTLE_TIME : 0;
      this.coastFrom = 0;
    } else if (this.running !== on) {
      this.age = 0;
      this.coastFrom = this.speed;
    }
    this.running = on;
  }

  update(dt: number): boolean {
    if (!this.running && this.speed === 0) return false;
    // Keep the crank, cam and accessory wheels in phase even at low frame rates.
    const n = Math.max(1, Math.ceil(dt * 120));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.age += h;
      if (this.running && this.age >= IGNITION_AT) {
        this.blip = Math.max(0, this.blip - h);
        const pressed = this.blip > 0;
        this.throttle += (Number(pressed) - this.throttle) * (1 - Math.exp(-h / (pressed ? 0.17 : 0.48)));
        if (!pressed && this.throttle < 0.00025) this.throttle = 0;
      }
      const baseline = speedAt(this.age);
      const next = this.running
        ? baseline + (3600 * 6 - baseline) * this.throttle
        : this.coastFrom * Math.max(0, 1 - this.age / STOP_TIME);
      this.angle += (this.speed + next) * 0.5 * h;
      this.speed = next;
    }
    return true;
  }
}
