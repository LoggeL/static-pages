/** A single round of points sparring. A rematch starts with a new BoxingMatch. */
export type Move = 'jab' | 'cross';
const SIDES = ['player', 'jonny'] as const;
type Side = typeof SIDES[number];
type Signal = (kind: Move | 'point' | 'block' | 'bell' | 'miss', actor: Side) => void;

export const ROUND_SECONDS = 45;
export const WIN_SCORE = 5;
const DT = 1 / 120;
const MOVES = {
  jab:   { reach: 0.16, recover: 0.32, cost: 0.22, points: 1 },
  cross: { reach: 0.32, recover: 0.46, cost: 0.37, points: 2 },
};

const smooth = (value: number) => {
  const x = Math.max(0, Math.min(1, value));
  return x * x * (3 - 2 * x);
};

export class Fighter {
  score = 0;
  stamina = 1;
  pose = { jab: 0, cross: 0, guard: 0, hit: 0, win: 0, loss: 0, ready: 0, wave: 0 };
  move: Move | null = null;
  age = 0;
  recoil = 0;
  open = 0;

  canStrike(move: Move): boolean {
    return !this.move && !this.recoil && !this.open && this.stamina >= MOVES[move].cost;
  }

  /** Return the move only on the tick the glove first reaches full extension. */
  animate(guard: number): Move | null {
    const p = this.pose;
    this.recoil = Math.max(0, this.recoil - DT);
    this.open = Math.max(0, this.open - DT);
    p.hit = smooth(this.recoil / 0.38);
    const target = this.recoil || this.open ? 0 : guard;
    p.guard += Math.max(-DT * 8, Math.min(DT * 8, target - p.guard));
    p.jab = Math.max(0, p.jab - DT * 8);
    p.cross = Math.max(0, p.cross - DT * 8);
    if (!this.move) return null;
    const move = this.move;
    const { reach, recover } = MOVES[move];
    const before = this.age;
    this.age += DT;
    // Keep full extension visible even at lower frame rates, then retract.
    p[move] = this.age < reach ? smooth(this.age / reach) : 1 - smooth((this.age - reach - 0.055) / (recover - 0.055));
    if (this.age >= reach + recover) this.move = null;
    return before < reach && this.age >= reach ? move : null;
  }
}

export class BoxingMatch {
  phase: 'countdown' | 'fight' | 'result' = 'countdown';
  remaining = 3;
  readonly player = new Fighter();
  readonly jonny = new Fighter();
  winner: Side | 'draw' | null = null;
  cue: Move | null = null;
  private readonly onEvent: Signal;
  private readonly random: () => number;
  private guardHeld = false;
  private spent = false;
  private nextAction = 0.9;
  private accumulator = 0;
  private resultAge = 0;

  constructor(onEvent: Signal, random = Math.random) {
    this.onEvent = onEvent;
    this.random = random;
    this.jonny.open = 0.22;
  }

  attack(move: Move): void {
    if (this.phase !== 'fight' || this.guardHeld || this.spent || !this.player.canStrike(move)) return;
    this.begin(move, 'player');
  }

  block(on: boolean): void {
    this.guardHeld = on;
  }

  private begin(move: Move, side: Side): void {
    const f = this[side];
    f.stamina -= MOVES[move].cost;
    f.move = move;
    f.age = 0;
    this.onEvent(move, side);
  }

  /** A block belongs to the defender. The point and strike events belong to the attacker. */
  private contact(move: Move, side: Side): void {
    const opponent = side === 'player' ? 'jonny' : 'player';
    const a = this[side], b = this[opponent];
    if (b.recoil) {
      this.onEvent('miss', side);
      return;
    }
    if (b.pose.guard >= 0.55) {
      b.stamina = Math.max(0, b.stamina - (move === 'jab' ? 0.09 : 0.16));
      // A clean defence leaves enough time to release guard and counter with either hand.
      a.open = side === 'jonny' ? 0.94 : 0.33;
      this.onEvent('block', opponent);
      return;
    }
    a.score = Math.min(WIN_SCORE, a.score + MOVES[move].points);
    if (b.move && b.age < MOVES[b.move].reach) this.onEvent('miss', opponent);
    b.move = null;
    b.pose.hit = 1;
    b.recoil = 0.38;
    this.onEvent('point', side);
  }

  private finish(): void {
    this.phase = 'result';
    this.cue = null;
    const lead = this.player.score - this.jonny.score;
    this.winner = lead > 0 ? 'player' : lead < 0 ? 'jonny' : 'draw';
    this.onEvent('bell', lead < 0 ? 'jonny' : 'player');
  }

  private tick(): void {
    const p = this.player, j = this.jonny;
    if (this.phase === 'result') {
      this.resultAge += DT;
      for (const side of SIDES) {
        const f = this[side];
        f.animate(0);
        f.pose.ready = 1 - smooth(this.resultAge / 0.65);
        const salute = smooth((this.resultAge - 0.25) / 0.6);
        f.pose.win = this.winner === side ? salute : 0;
        f.pose.loss = this.winner !== 'draw' && this.winner !== side ? salute : 0;
      }
      return;
    }
    this.remaining = Math.max(0, this.remaining - DT);
    if (this.phase === 'countdown') {
      p.pose.ready = j.pose.ready = smooth((3 - this.remaining) / 0.85);
      if (this.remaining < 1e-8) {
        this.phase = 'fight';
        this.remaining = ROUND_SECONDS;
        this.onEvent('bell', 'player');
      }
      return;
    }

    // Jonny shows the cue before winding up and keeps it until actual contact.
    this.nextAction -= DT;
    if (this.nextAction <= 0 && !j.recoil && !j.move && !j.open) {
      if (!this.cue) {
        this.cue = this.random() < 0.57 ? 'jab' : 'cross';
        this.nextAction = 0.53 + this.random() * 0.18;
      } else if (j.canStrike(this.cue)) {
        this.begin(this.cue, 'jonny');
      }
    }

    // Holding guard consumes energy. A spent guard needs a short recovery
    // and a fresh press so leaving the button down cannot play the round.
    if (p.stamina < 0.04) this.spent = true;
    if (!this.guardHeld && p.stamina >= 0.36) this.spent = false;
    const guarding = this.guardHeld && !this.spent && !p.move && !p.recoil && !p.open;
    if (guarding) p.stamina = Math.max(0, p.stamina - 0.14 * DT);
    else if (!p.move && !(this.guardHeld && this.spent)) p.stamina = Math.min(1, p.stamina + 0.26 * DT);
    if (!j.move) j.stamina = Math.min(1, j.stamina + 0.24 * DT);

    const playerMove = p.animate(guarding ? 1 : 0);
    // Drop the gloves slightly on the warning, then open up during the swing.
    const jonnyMove = j.animate(j.move || j.stamina <= 0.08 ? 0 : this.cue ? 0.7 : 1);
    if (playerMove) this.contact(playerMove, 'player');
    // Simultaneous hits go to the player. A scoring counter interrupts the cue.
    if (jonnyMove && !j.recoil) this.contact(jonnyMove, 'jonny');
    if (jonnyMove || (playerMove && j.recoil)) {
      this.cue = null;
      this.nextAction = 1.02 + this.random() * 0.69;
    }
    if (p.score >= WIN_SCORE || j.score >= WIN_SCORE || this.remaining < 1e-8) {
      if (this.remaining < 1e-8) this.remaining = 0;
      this.finish();
    }
  }

  step(dtSeconds: number): void {
    if (!(dtSeconds > 0) || !Number.isFinite(dtSeconds)) return;
    // Fixed ticks avoid missed contacts on slower devices. Limit large tab-resume jumps.
    this.accumulator += Math.min(dtSeconds, ROUND_SECONDS + 4);
    while (this.accumulator >= DT - 1e-10) {
      this.accumulator -= DT;
      this.tick();
    }
  }
}
