import * as THREE from 'three';
import { BeamLight, LIGHT } from '../render/fx/beam.js';
import { clamp } from '../math.js';
import { DECOY, MINE } from '../sim/gadgets.js';
import { WEAPONS } from '../sim/weapons.js';
import { LanceView } from '../ui/gadgets.js';

const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V(), n = V(), Z = V(), E = new THREE.Euler(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1);
/** Colour of a beam in the gas it meets: own side cold, the other side warm, like the engines. */
const COLD = [.42, .66, 1], WARM = [1, .5, .26], HOT = [1, .72, .42], FLARE = [1, .8, .56], RED = [1, .16, .08];
const SHOW = 600;   // metres from which an enemy mine gives itself away
const some = (k, one, more) => (k === 1 ? `1 ${one}` : `${k} ${more}`);

/** Beams, mines and decoys: drawing and key handling. The simulation part is src/sim/beam.js and src/sim/gadgets.js. */
export class Gadgets {
  constructor(game) { this.game = game; this.light = null; this.view = null; this.fading = Array.from({ length: 6 }, () => ({ t: 0, from: V(), to: V(), side: 0 })); this.spark = 0; }

  start() { this.fool = { missile: 0, torpedo: 0, t: 0 }; this.light ||= new BeamLight(this.game.scene); this.view ||= new LanceView(this.game.ui); this.told = {}; }
  warm(on) { this.warming = on; }
  clear() { for (const f of this.fading) f.t = 0; this.view?.hide(); if (this.light) { this.light.begin(); this.light.end(); } }

  say(key, text, level, gap = 6) { const t = this.game.world.time; if ((this.told[key] ?? -99) + gap > t) return; this.told[key] = t; this.game.ui.message(text, level); }

  press(k) {
    const g = this.game, P = g.player, G = g.world?.gadgets; if ((k !== 'KeyN' && k !== 'KeyP') || g.overlay || g.mode !== 'ship' || !G || P.dead) return false;
    const decoy = k === 'KeyN', r = decoy ? G.decoy(P) : G.mine(P); if (r === 'ok') return true; const t = Math.ceil(decoy ? P.decoyT : P.mineT);
    g.ui.message(decoy ? { none: 'Dieses Schiff hat keine Täuschkörper', empty: 'Keine Täuschkörper mehr', wait: `Täuschkörper laden nach, noch ${t} s` }[r] : { none: 'Dieses Schiff legt keine Minen', empty: 'Keine Minen mehr', wait: `Minenleger lädt nach, noch ${t} s` }[r], 'warn'); return true;
  }

  /** The ship goes on defending itself while the player flies a fighter or walks. */
  step() { const g = this.game; if (g.player) g.player.unattended = g.mode === 'fighter' || g.mode === 'walk'; const f = this.fool; if ((f.missile || f.torpedo) && g.world.time - f.t > .8) { const l = []; if (f.missile) l.push(some(f.missile, 'Rakete', 'Raketen')); if (f.torpedo) l.push(some(f.torpedo, 'Torpedo', 'Torpedos')); g.ui.message(`Täuschkörper: ${l.join(' und ')} abgelenkt`, 'good'); f.missile = f.torpedo = 0; } }

  event(name, x) {
    const g = this.game, P = g.player, au = g.audio, own = x.owner === P;
    switch (name) {
      case 'beamCharge': if (own) { if (x.t.spinal) this.say('steer', 'Bug aufs Ziel halten, mit der Maus schneiden', 'info', 60); } else if (x.target === P) { this.say('aimed', `${x.owner.name} lädt die Lanze. Volle Schildseite zeigen!`, 'crit', 8); au.play('warn', { own: true }); } break;
      case 'beamStart': au.play('beam', { pos: x.t.from, own }); if (own) g.shake = Math.min(1, g.shake + .25); break;
      case 'beam': if (x.t.hit) au.play('beam_hit', { pos: x.to, own: x.ship === P, gain: x.t.hit === 2 ? .5 : .9 }); break;
      case 'beamEnd': {
        const f = this.fading.reduce((m, k) => (k.t < m.t ? k : m)), D = x.t.done; if (x.burnt) { f.t = .45; f.from.copy(x.t.from); f.to.copy(x.t.to); f.side = x.owner.side; }
        if (own && x.burnt) { if (D.hull > .05) g.ui.message(D.cells ? `Lanze schneidet ${D.ship?.name || 'das Wrack'} auf` : `Lanze brennt sich in ${D.ship?.name || 'das Wrack'}`, 'good'); else if (D.shield > .2) g.ui.message(`Schild von ${D.ship.name} schluckt die Lanze`, 'warn'); else g.ui.message('Lanze ging vorbei', 'warn'); }
        break;
      }
      case 'decoy': {
        au.play('decoy', { pos: x.pos, own }); for (const o of g.world.gadgets.decoys) if (o.owner === x.owner && !o.age) g.fx.shards(o.pos, o.vel, 9, 16, .32, 0);   // chaff
        if (x.owner === P.target && g.world.missiles.some((m) => m.target === x.owner && m.side === P.side)) this.say('flares', `${x.owner.name} wirft Täuschkörper`, 'warn', 5); break;
      }
      case 'decoyed': if (x.ship === P) { this.fool[x.m.kind]++; this.fool.t = g.world.time; } break;
      case 'lockLost': if (x.m.owner === P) this.say('blind', 'Lenkwaffen verlieren das Ziel, die Umgebung stört den Suchkopf. Näher heran!', 'warn', 12); break;
      case 'decoyEnd': if (own && !x.fooled) g.ui.message(x.looks ? 'Täuschkörper ohne Wirkung' : 'Täuschkörper verglüht, es war keine Rakete nah genug', 'warn'); break;
      case 'mine': au.play('mine_drop', { pos: x.mine.pos, own }); if (own && x.first) g.ui.message(`Minen liegen, scharf in ${MINE.arm} s`, 'info'); break;
      case 'mineSprung': if (x.ship === P) { this.say('sprung', 'Mine springt uns an', 'crit', 3); au.play('warn', { own: true }); } break;
      case 'mineBlast': au.play('mine_blast', { pos: x.pos }); if (x.shot && x.mine.owner === P) this.say('swept', 'Mine abgeschossen', 'warn', 3); break;
      case 'strike': if (x.m.kind === 'mine' && x.ship) { if (x.ship === P) this.say('mined', x.shield ? 'Mine am Schild' : 'Mine getroffen', 'crit', 1); else if (x.m.owner === P) g.ui.message(x.shield ? `Mine am Schild von ${x.ship.name}` : `Mine trifft ${x.ship.name}`, 'good'); } break;
      default:
    }
  }

  /** Decoys and lying mines. A mine blinks: fast until it is armed, then once a second; from far away the picture leaves it out. */
  props(dt) {
    const g = this.game, W = g.world, G = W.gadgets, C = g.camera.position, T = W.time, { fx, props } = g; if (!G) return;
    for (const o of G.decoys) {
      const k = clamp((DECOY.burn - o.age) / 1.2) * (.8 + .2 * Math.sin(T * 47 + o.id * 9)); Q.setFromEuler(E.set(o.id + o.age * 5, o.id * 2 + o.age * 3, 0)); props.put('decoy', M.compose(o.pos, Q, ONE), 1, k, o.side); if (k <= .01) continue;
      this.light.glow(o.pos, 3.2 + .8 * Math.sin(T * 31 + o.id * 5), FLARE, 3.4 * k); const far = o.pos.distanceToSquared(C) > 6e6; if (!far) this.light.glow(o.pos, 15, HOT, .1 * k); if (dt > 0 && !far) fx.trail(o.pos, o.vel, 'missile', dt);
    }
    const G0 = G.salvos.at(-1); if (G0 && dt > 0 && G0.list[0]) fx.light?.sustain(G0.list[(T * 20 | 0) % G0.list.length].pos, G0.owner.vel, T, 30, 2600 * clamp((DECOY.burn - G0.age) / 2), 1, .8, .56);
    for (const m of G.mines) {
      const D = m.pos.distanceTo(C); if (D > 2600) continue; const armed = m.age > MINE.arm, k = (T * (armed ? .9 : 5) + m.id * .37) % 1 < (armed ? .14 : .5) ? 1 : 0;
      Q.setFromEuler(E.set(m.id + T * .13, m.id * 2 + T * .21, 0)); props.put('mine', M.compose(m.pos, Q, ONE), .15 + .85 * k, 0, m.side); if (k && D < SHOW * 1.5) this.light.glow(m.pos, 2.2, m.side ? RED : FLARE, armed ? .8 : .5);
    }
  }

  present(dt) {
    const g = this.game, W = g.world, L = this.light, { fx } = g; if (!L) return; L.begin(); const T = W.time;
    if (this.warming) { a.copy(g.player.pos).addScaledVector(g.env.spawn.friend.dir, 700); b.copy(a).y += 60; L.ray(a, b, .5, COLD, 1); L.trace(a, b, .5, WARM, 1); L.glow(a, 4, HOT, 1); L.glow(b, 4, HOT, 1, LIGHT.CHARGE); }
    this.props(dt);
    let near = 0; this.spark -= dt; const burst = this.spark <= 0 && dt > 0; if (burst) this.spark = .05;
    if (W.beams) for (const t of W.beams) {
      const col = t.owner.side ? WARM : COLD, D = clamp(1 - t.from.distanceTo(g.camera.position) / 6000); near = Math.max(near, (t.owner === g.player ? 1 : D) * (t.phase === 2 ? 1 : .25 + .5 * t.charge));
      if (t.phase === 1) { // the guide beam ionises the path first: everybody sees where the cut will start
        const k = t.charge; L.glow(t.from, 2.5 + 7 * k, col, .25 + 1.6 * k * k, LIGHT.CHARGE); L.trace(t.from, t.to, .22 + .1 * k, col, (.05 + .5 * k * k) * (.7 + .3 * Math.sin(T * 60))); if (t.hit) L.glow(t.to, 1.5 + 2 * k, col, .15 + .5 * k); if (dt > 0) fx.light?.sustain(t.from, t.owner.vel, T, 6, 900 * k * k + 20, col[0], col[1], col[2]); continue;
      }
      const age = t.w.burn - t.left, k = Math.min(1, age * 14) * (1 + 1.6 * Math.exp(-age * 9)); L.ray(t.from, t.to, .3, col, k); L.glow(t.from, 6, col, 1.3 * k);
      const s = t.struck, v = s ? s.body.velAt(t.to, c) : Z; n.copy(t.dir).negate(); a.copy(t.to).addScaledVector(n, 1.5);
      if (t.hit === 1 || t.hit === 3) {
        L.glow(a, 9, HOT, 1.5 * k); if (dt <= 0) continue; b.copy(t.to).addScaledVector(n, 5); fx.light?.sustain(b, v, T, 14, 5200, 1, .78, .56);
        if (burst) { fx.impact(a, n, v, t.hit === 1 ? 1.5 : 1, 'kinetic'); b.copy(v).addScaledVector(n, 16); fx.shards(a, b, 3, 20, .55, 1); }     // molten droplets fly back along the beam
      } else if (t.hit === 2) { L.glow(a, 11, col, .9 * k); if (dt > 0) fx.light?.sustain(a, v, T, 14, 2400, col[0], col[1], col[2]); }
    }
    for (const f of this.fading) if (f.t > 0) { f.t -= dt; const k = Math.max(0, f.t / .45); L.trace(f.from, f.to, .3 + (1 - k) * .35, f.side ? WARM : COLD, 2.2 * k * k); }
    g.audio.setLoop('beam_hum', near); L.end();
  }

  /** Rows of the weapon list, the call for decoys at the right moment, mines on the screen. */
  extras(H) {
    const g = this.game, P = g.player, G = g.world.gadgets; H.cue = null; if (!G || P.decoyT === undefined || g.craft || g.mode === 'spectate') return; const { ammo, ammoMax } = P;
    if (ammoMax.decoy) { const ok = P.decoyT <= 0 && ammo.decoy > 0; H.weapons.push({ key: 'N', name: 'Täuschkörper', selected: ok && P.inbound > 0, ammo: ammo.decoy, ammoMax: ammoMax.decoy, ready: clamp(1 - P.decoyT / DECOY.gap), count: 0, alive: 0, auto: false }); if (ok && P.inbound > 0 && g.mode === 'ship') H.cue = '. Jetzt N drücken!'; }
    if (ammoMax.mine) H.weapons.push({ key: 'P', name: 'Minen', selected: false, ammo: ammo.mine, ammoMax: ammoMax.mine, ready: clamp(1 - P.mineT / MINE.gap), count: 0, alive: 0, auto: false });
  }

  hud(H, dt) {
    this.extras(H); const W = this.game.world, me = this.game.craft || this.game.player; let shown = 0; if (W.gadgets) for (const m of W.gadgets.mines) if (shown < 40 && (!m.side || m.pos.distanceTo(me.pos) < SHOW)) { H.add(m, 'mine', 'Mine'); shown++; }
    const g = this.game, P = g.player, C = g.camera, t = P.groups[0] === 'beam' && P.turrets.find((x) => x.type === 'beam' && x.alive), row = H.weapons.find((w) => w.name === 'Strahlenlanze');
    if (row && t && t.phase) { row.name = t.phase === 1 ? 'Lanze lädt auf' : 'Lanze brennt'; row.ready = t.phase === 1 ? t.charge : t.left / t.w.burn; }
    if (!t || g.mode !== 'ship' || P.manual !== 'beam' || t.arc === undefined || g.ui.damageOpen || g.overlay) { this.view?.hide(); return; }
    // the field the emitter can reach, at the distance of the target
    const R = P.target && !P.target.gone ? P.target.pos.distanceTo(P.pos) : 2000; P.forward(n); P.axisWorld(t, a); a.addScaledVector(n, R); const D = a.distanceTo(C.position); a.project(C); const f = 1 / Math.tan(C.fov * Math.PI / 360), on = t.spinal && a.z < 1;
    const line = t.phase === 1 ? 'Lanze lädt auf' : t.phase === 2 ? 'Lanze brennt' : t.cool > 0 ? `Lanze bereit in ${Math.ceil(t.cool / ((.25 + .75 * P.power) * P.shield.gain('weapon') * P.mods.reload))} s` : !t.inArc ? 'Dreh den Bug aufs Ziel' : t.blocked ? 'Aufbau im Weg' : R > WEAPONS.beam.range ? 'Lanze reicht nur 3,5 km' : 'Lanze bereit';
    this.view.update((a.x * .5 + .5) * g.w, (-a.y * .5 + .5) * g.h, Math.tan(t.arc) * R / D * f * g.h / 2, !!t.inArc, on, line, t.phase > 0 || (t.cool <= 0 && t.inArc), dt);
  }
}
