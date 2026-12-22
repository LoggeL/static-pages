import { clamp } from '../math.js';
import { Hazards as Forces } from '../sim/hazards.js';
import { ForceLine } from '../ui/hazards.js';

const SCENE = new Set(['hazard', 'lightning', 'boulder', 'derelict', 'swallowed']);

/** The forces of a map in the running game: builds them, tells the sky, the ears and the bridge about them. What they do is in src/sim/hazards.js. */
export class Hazards {
  constructor(game) { this.game = game; this.line = new ForceLine(game.ui); this.t = 0; this.deepT = 0; this.peltT = 0; }

  start(o) { const { world, env } = this.game; this.t = this.deepT = this.peltT = 0; new Forces(world, env.hazards || [], { strength: o?.difficulty === 'easy' ? 2 / 3 : 1 }); }
  clear() { this.line.reset(); }

  event(n, x) {
    const g = this.game, P = g.player, au = g.audio, W = g.world; if (SCENE.has(n)) g.env.react?.(n, x);
    if (n === 'hazard') { if (x.type === 'flare') { if (x.phase === 'warn') au.play('flare_warn', { own: true }); else if (x.phase === 'on') au.play('flare', { own: true }); } else if (x.type === 'stream' && x.phase === 'on') au.play('stream', { own: true }); else if (x.type === 'jets' && x.phase === 'on') this.blow = true; }
    else if (n === 'lightning') { au.play('lightning', { pos: x.to, own: x.ship === P }); if (x.ship === P) { g.shake = Math.min(1.4, g.shake + .5); g.ui.message('Blitz ist eingeschlagen', 'warn'); } }
    else if (n === 'pelt') { if (x.ship !== P || W.time < this.peltT) return; this.peltT = W.time + .7; au.play('pelt', { own: true, gain: clamp(x.k, .15, 1) }); if (x.k > .3) g.shake = Math.max(g.shake, x.k * .16); }
    else if (n === 'boulder') { if (x.ship === P) g.shake = Math.min(1.6, g.shake + x.r * .03); }
    else if (n === 'swallowed') {
      if (x.body) g.views.get(x.body.hull)?.setVisible(x.body.slot, false); if (x.ship || (x.craft && x.craft === g.craft)) au.play('swallowed', { pos: x.pos, own: x.ship === P });
      if (x.ship && !x.ship.hulk) g.ui.message(x.how === 'hole' ? `${x.ship.name} ist hinter dem Horizont verschwunden` : `${x.ship.name} ist in der Atmosphäre verglüht`, x.ship.side ? 'good' : 'warn');
    }
  }

  hud(H, dt) {
    if ((this.t -= dt) > 0) return; this.t = .25; const g = this.game, P = g.player, F = g.world.hazards; if (!F || g.mode !== 'ship' || P.dead) { this.line.set(null); return; } const R = F.report(P); this.line.set(R); if (!R) return;
    if (this.blow && R.state === 'blown') { this.blow = false; g.audio.play('gust', { own: true }); }
    // the hull groans where weight or air pull at it
    if ((R.type === 'hole' && R.k > .3) || (R.type === 'air' && R.rank >= 3)) { if ((this.deepT -= .25) <= 0) { this.deepT = 5; g.audio.play('deep', { own: true, gain: clamp(.3 + R.k * .7) }); } g.shake = Math.max(g.shake, Math.min(.35, R.k * .25)); }
  }
}
