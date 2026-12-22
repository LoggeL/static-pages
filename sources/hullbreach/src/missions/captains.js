import { Vector3 } from 'three';
import { clamp } from '../math.js';
import { Captain } from '../sim/ai.js';

const a = new Vector3();
const lives = (x) => !x.dead && !x.left;

/** Freighter: flies to a point, keeps together with its group and waits there. `wait` stops it, an order of the player goes first. */
export class ConvoyCaptain extends Captain {
  constructor(ship, { goal, group = [], arrive = 320, pace = 1 }) { super(ship); this.pace = pace; this.goal = goal.clone(); this.group = group; this.close = arrive; this.there = false; this.wait = false; }
  navigate(F, t) {
    if (this.order.type !== 'free') { super.navigate(F, t); return; }
    const s = this.ship, d = a.copy(this.goal).sub(s.pos).length(); this.still = false; this.dockAt = null; this.boost = false; if (d < this.close) this.there = true;
    if (this.there || this.wait) { s.forward(this.dir); this.throttle = 0; return; }
    // the first ones wait for the last
    let far = d; for (const x of this.group) if (lives(x)) far = Math.max(far, x.pos.distanceTo(this.goal));
    this.dir.copy(a).divideScalar(d || 1); this.throttle = clamp(1 - (far - d - 500) / 900, .35, 1) * clamp(d / 700, .3, 1) * this.pace; this.avoid(s.world);
  }
}

/** Raider: goes for certain ships as long as one of them lives, then fights like everybody else. */
export class RaidCaptain extends Captain {
  constructor(ship, prey) { super(ship); this.prey = prey; }
  pick(F, O) {
    const s = this.ship; let best = null, bd = 1e9; if (O.type !== 'free' || s.health() < .4 || (this.foeD < 700 && !this.prey.includes(this.foe))) return super.pick(F, O);   // badly hurt or with somebody in the face it defends itself
    for (const x of this.prey) if (lives(x) && x.side !== s.side) { const d = x.pos.distanceTo(s.pos) * (x === s.target ? .75 : 1); if (d < bd) { bd = d; best = x; } }
    if (best) this.charge = null; return best || super.pick(F, O);
  }
}

/** Escort: guards the ships in its care one after the other, unless the player wants something else. */
export class EscortCaptain extends Captain {
  constructor(ship, wards, n = 0) { super(ship); this.wards = wards; this.n = n; }
  think() {
    if (this.order.type === 'free') { let k = 0, w = null; for (const x of this.wards) if (lives(x)) k++; if (k) { k = this.n % k; for (const x of this.wards) if (lives(x) && k-- === 0) w = x; if (w && w !== this.ship) this.give('guard', w); } }
    super.think();
  }
}

export function setCaptain(world, ship, captain) { const i = world.captains.findIndex((k) => k.ship === ship); if (i >= 0) world.captains[i] = captain; else world.captains.push(captain); return captain; }
