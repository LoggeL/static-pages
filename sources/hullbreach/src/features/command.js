import * as THREE from 'three';
import { metres, pct } from '../ui/dom.js';
import { MapView } from '../ui/command.js';
import { danger } from '../ui/zones.js';

const V = () => new THREE.Vector3(), a = V(), b = V(), point = V();
const TRACK = 1.5, STEER = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyR', 'KeyF', 'KeyQ', 'KeyE'];

/** What the captains answer. t: name of the target, for `move` the distance. */
const ACK = {
  attack: [(t) => `Verstanden, greifen ${t} an`, (t) => `Alle Rohre auf ${t}`, (t) => `Gehen auf ${t} los`],
  guard: [(t) => `Geben ${t} Geleit`, (t) => `Bleiben dicht bei ${t}`],
  move: [(t) => `Kurs liegt an, ${t}`, (t) => `Verlegen, ${t} bis zur Position`],
  hold: [() => 'Halten Position', () => 'Bleiben, wo wir sind'],
  free: [() => 'Freie Jagd, verstanden', () => 'Suchen uns ein Ziel'],
  retreat: [() => 'Setzen uns ab', () => 'Verstanden, ziehen uns zurück'],
  dock: [(t) => `Laufen ${t} an`, (t) => `Verstanden, docken an ${t} an`],
  board: [(t) => `Marines machen sich bereit für ${t}`, (t) => `Gehen längsseits, wir holen uns ${t}`],
};
/** Added to a queue: `Danach ...` */
const THEN = { attack: (t) => `greifen wir ${t} an`, guard: (t) => `geben wir ${t} Geleit`, move: () => 'weiter zum nächsten Punkt', hold: () => 'halten wir Position', free: () => 'freie Jagd', retreat: () => 'setzen wir uns ab', dock: (t) => `laufen wir ${t} an`, board: (t) => `entern wir ${t}` };
const PILOT = { guard: (t) => `Autopilot gibt ${t} Geleit`, move: (t) => `Autopilot auf Kurs, ${t}`, hold: () => 'Autopilot hält die Position', free: () => 'Autopilot sucht sich einen Gegner', retreat: () => 'Autopilot setzt sich ab', dock: (t) => `Autopilot läuft ${t} an`, board: (t) => `Autopilot geht längsseits von ${t}` };

/**
 * Orders to the own fleet: who is selected, what a click means, what the captains answer, the autopilot of the flagship, and the tactical map (key M).
 * The command view on the real battlefield (src/features/rts.js, key I) uses the same selection and orders through `game.command`.
 * While that view is open the flagship is a ship like the others: `player.player` is false and its captain does everything.
 */
export class Command {
  constructor(game) {
    this.game = game; this.sel = new Set(); this.fleet = []; this.nums = new Map(); this.armed = null; this.speed = 1; this.pace = { map: .25, rts: 1 }; this.can = { dock: false, board: false, wing: false, take: false }; this.piloting = false; this.lent = false; game.command = this; this.said = 0; this.told = new Map(); this.view = new MapView(this); this.pilotEntry = { ship: {}, step: (dt) => this.fly(dt) };
    const { ui } = game, say = ui.message; ui.panels.push(ui.hud.log); ui.message = (t, level) => { say.call(ui, t, level); if (game.world && !t.startsWith('Klick ins Bild')) { this.view.say(t, level, game.world.time); game.rts?.view.say(t, level); } };   // the radio of the map repeats every message
  }

  start() { this.sel.clear(); this.nums.clear(); this.told.clear(); this.armed = null; this.piloting = this.lent = false; this.pace = { map: .25, rts: 1 }; this.trackT = 0; this.listT = 0; this.flag = this.game.player; this.game.world.captains.push(this.pilotEntry); this.view.forget(); this.game.rts?.view.forget(); this.refresh(); }
  clear() { this.sel.clear(); this.fleet.length = 0; this.piloting = this.lent = false; this.armed = null; this.view.close(); this.view.autopilot(''); }

  // --- fleet ------------------------------------------------------------------------------------------------
  /** Ships that take orders, the flagship first. Numbers stay with their ship for the whole battle. */
  refresh() {
    const { world: W, player: P } = this.game, l = this.fleet; l.length = 0; if (!P.dead && !P.side) l.push(P); for (const s of W.ships) if (s !== P && !s.side && !s.dead && !s.away && !s.fixed && !s.noncombat && W.captains.includes(s.captain)) l.push(s);   // missions put other captains in charge of some ships
    if (W.time < 15) for (const s of l) if (s !== P && !this.nums.has(s)) { this.nums.clear(); break; }   // while the fleet still jumps in the numbers follow the list, later they stay with their ship
    for (const s of this.nums.keys()) if (!l.includes(s) || s === P) this.nums.delete(s);
    for (const s of l) if (s !== P && !this.nums.has(s)) for (let n = 1; n < 10; n++) { let free = true; for (const k of this.nums.values()) if (k === n) free = false; if (free) { this.nums.set(s, n); break; } }
    for (const s of this.sel) if (!l.includes(s)) this.sel.delete(s); if (!this.sel.size) this.armed = null;
    const { can, sel } = this; can.dock = can.wing = can.board = false; for (const s of W.ships) if (!s.side && !s.dead && this.serves(s)) can.dock = true; for (const s of sel) { if (s.wing && s.wing.stock.interceptor + s.wing.stock.bomber > 0) can.wing = true; if (W.boarding?.most?.(s) > 0 && W.boarding.marines(s) > 0) can.board = true; }
    can.take = sel.size === 1 && !sel.has(P);
  }
  number(s) { return s === this.game.player ? 0 : this.nums.get(s) ?? '·'; }
  /** The flagship counts as one of the fleet only while its captain flies it. */
  others() { return this.fleet.length - (this.fleet[0]?.player ? 1 : 0); }
  orderOf(s) { return s.player && !this.piloting ? null : s.captain?.order; }

  orderText(s) {
    const own = s.player; if (own && !this.piloting) return this.game.mode === 'fighter' ? 'Du fliegst einen Jäger' : 'Du steuerst'; const k = s.captain, O = k.order, pre = own ? 'Autopilot: ' : '', n = O.target?.name; if (k.recover) return 'Zieht sich zurück';
    switch (O.type) {
      case 'attack': return `${pre}Angriff auf ${n}`; case 'guard': return `${pre}Geleit für ${n}`; case 'board': return `${pre}Entert ${n}`; case 'hold': return `${pre}Hält Position`; case 'retreat': return `${pre}Rückzug`;
      case 'move': return pre + (k.arrived ? 'Auf Position' : `Verlegt, ${metres(O.pos.distanceTo(s.pos))}`); case 'dock': return pre + (s.served === O.target ? 'Wird versorgt' : `Läuft ${n} an`);
      default: return pre + (k.charge && !own ? `Schützt ${k.charge.name}` : s.target && !s.target.gone ? `Jagt ${s.target.name}` : 'Freie Jagd');
    }
  }

  // --- selection ----------------------------------------------------------------------------------------------
  blip() { this.game.audio.play('ui_click', { own: true }); }
  pick(s, add) {
    if (this.armed) { if (this.armed === 'guard') this.command('guard', s); else this.arm(); return; } const { sel } = this; if (add) { if (!sel.delete(s)) sel.add(s); } else if (sel.size === 1 && sel.has(s)) sel.clear(); else { sel.clear(); sel.add(s); } this.blip(); this.view.listT = 0;
  }
  selectAll() { const { sel, fleet } = this, n = this.others(); if (sel.size === n && n && !sel.has(fleet.find((s) => s.player))) sel.clear(); else { sel.clear(); for (const s of fleet) if (!s.player || !n) sel.add(s); } this.blip(); this.view.listT = 0; }
  box(list, add) { const l = list.filter((s) => this.fleet.includes(s)); if (!add) this.sel.clear(); for (const s of l) if (!s.player || l.length === 1) this.sel.add(s); if (l.length) this.blip(); this.view.listT = 0; }
  /** The next click names the target: 'guard' an own ship, 'board' an enemy. Again, or without a kind, calls it off. */
  arm(kind = null) { if (!this.sel.size) return; this.armed = this.armed === kind ? null : kind; this.blip(); this.view.listT = 0; }

  /** A click on the plot: on a ship, or on empty space at `pos`. add: shift, joins the selection or queues the order. */
  click(o, right, add, pos) {
    if (!o) { if (this.armed) this.arm(); else if (this.sel.size && pos) this.command('move', null, pos, add); return; }
    if (o.side) { if (this.armed === 'guard') { this.arm(); return; } if (this.sel.size) this.command(this.armed === 'board' ? 'board' : 'attack', o, null, add); else { this.game.setTarget(o); this.game.audio.play('lock', { own: true }); this.view.listT = 0; } return; }
    if (this.fleet.includes(o) && !right) { this.pick(o, add); return; } if (!this.sel.size) return; if (this.armed === 'board') { this.arm(); return; } this.command(!right && !this.armed && this.serves(o) ? 'dock' : 'guard', o, null, add);
  }
  serves(o) { return !!o.fixed && !!o.service && o.works?.() > .08; }

  /** Where a move order would lead: the point under the pointer at the height the ships already have. Shared vector. */
  spot(x, y) { let h = 0; for (const s of this.sel) h += s.pos.y; const p = this.view.ground(x, y, this.sel.size ? h / this.sel.size : 0, point); return p.length() < 16000 ? p : null; }
  middle(out) { out.set(0, 0, 0); for (const s of this.sel) out.add(s.pos); return out.multiplyScalar(1 / (this.sel.size || 1)); }

  tip(o, x, y, out) {
    const n = this.sel.size, P = this.game.player, only = n === 1 && P.player && this.sel.has(P); out[0] = out[1] = '';
    if (this.armed) { const ok = o && !!o.side === (this.armed === 'board'); out[0] = this.armed === 'board' ? (ok ? `${o.name} entern` : 'Entern: Welcher Gegner?') : ok ? `Geleit für ${o.name}` : 'Geleit: Welches Schiff?'; if (this.armed === 'board') out[1] = 'Schild brechen, auf 1,5 km heran'; return out; }
    if (!o) { const p = n && this.spot(x, y); if (p) { const D = p.distanceTo(this.middle(a)); let v = 1e9; for (const s of this.sel) v = Math.min(v, s.vmax); out[0] = danger(this.game.world, p, this.sel) || 'Hierher verlegen'; out[1] = `${metres(D)}, etwa ${Math.round(D / v + 6)} s`; } return out; }
    out[1] = `${o.cls.kind}, Rumpf ${pct(o.health())}, ${metres(o.pos.distanceTo(P.pos))}`; if (o === P) out[1] = `${o.cls.kind}, dein Schiff`;
    if (o.side) out[0] = !n || only ? 'Ziel setzen' : 'Angreifen'; else if (this.fleet.includes(o)) out[0] = !n || (n === 1 && this.sel.has(o)) ? (n ? 'Abwählen' : 'Auswählen') : 'Auswählen, Rechtsklick: Geleit'; else if (n) out[0] = this.serves(o) ? 'Andocken, Rechtsklick: Geleit' : 'Geleit geben'; return out;
  }

  // --- orders -------------------------------------------------------------------------------------------------
  /** Give the selected ships an order, or add it to what they already do. A group that moves keeps its formation. */
  command(type, target = null, pos = null, add = false) {
    const { sel, game } = this, P = game.player, l = []; if (!sel.size) return; this.armed = null; this.middle(a); let full = false, own = false;
    for (const s of sel) {
      if (s === target) continue; let p = null; if (pos) { b.copy(s.pos).sub(a); if (b.length() > 700) b.setLength(700); p = b.add(pos); }
      if (s === P && type === 'attack') { game.setTarget(target); if (s.player && !this.piloting) { own = true; continue; } } if (s === P) { this.piloting = true; this.lent = false; }
      if (!add) s.captain.give(type, target, p); else if (!s.captain.queue(type, target, p)) full = true; if (s.player) own = true; else l.push(s);
    }
    const t = target ? target.name : pos ? metres(pos.distanceTo(a)) : '', A = ACK[type]; this.mark = { target, pos: pos ? (this.markV ||= V()).copy(pos) : null, t: 1, hostile: type === 'attack' || type === 'board' };
    if (full) game.ui.message('Mehr als fünf Befehle merkt sich kein Kapitän', 'warn');
    else if (l.length) game.ui.message(`${l.length > 2 ? `${l[0].name} und ${l.length - 1} weitere` : l.map((s) => s.name).join(' und ')}: ${add ? 'Danach ' : ''}${add ? THEN[type](t) : A[this.said++ % A.length](t)}`, 'info');
    if (own) game.ui.message(type === 'attack' ? `Dein Ziel ist jetzt ${t}` : PILOT[type](t), 'info'); game.audio.play('order', { own: true }); this.view.listT = 0;
  }

  /** Every selected ship to the nearest own station that can serve it. */
  dockNearest() { const { sel, game: g } = this, W = g.world, all = [...sel]; let to = null; for (const s of all) { const st = W.serviceFor?.(s, 1e6); if (st) to = st; } if (!to) { g.ui.message('Keine Station, die euch versorgen kann', 'warn'); return; } this.command('dock', to); }
  wings() { const g = this.game; let n = 0; for (const s of this.sel) n += s.launchWing?.(6) || 0; g.ui.message(n ? `${n} Maschinen starten` : 'Kein Jäger startklar', n ? 'info' : 'warn'); if (n) g.audio.play('order', { own: true }); }

  /** Move over to another own ship. The old flagship goes on under its captain. */
  takeOver(s = this.sel.size === 1 ? this.sel.values().next().value : null) {
    const g = this.game, P = g.player; if (!s || s === P || s.dead || s.side || s.fixed) return; this.leave(false); this.manual(true); if (P.captain?.order && !P.dead) P.captain.give('free'); if (g.craft) { g.craft.player = false; g.craft = null; } g.walk = null; s.captain?.give('free'); g.take(s); g.mode = 'ship';
    s.holdFire = false; const f = s.forward(a); g.yaw = Math.atan2(-f.x, -f.z); g.pitch = -.08; g.follow = null; this.sel.clear(); if (!s.target || s.target.gone) s.target = g.world.nearestFoe(s, 1e6); g.ui.message(`Kommando auf ${s.name}`, 'info'); this.refresh(); g.input.lock();
  }

  /** The player takes the helm again. */
  manual(quiet = false) { if (!this.piloting) return; const P = this.game.player, i = P.input; this.piloting = this.lent = false; P.captain?.give('free'); i.yaw = i.pitch = i.roll = i.strafe = 0; i.boost = false; if (!quiet) this.game.ui.message('Autopilot aus, du steuerst', 'info'); this.view.listT = 0; }
  /** Runs with the captains, before the ships move. In a fighter the captain has the whole ship anyway. */
  fly(dt) { const g = this.game, P = g.player; if (this.piloting && !P.dead && P.player && g.mode !== 'fighter') P.captain?.pilot(dt); }

  event(name, x) {
    const g = this.game, s = x?.ship, P = g.player; if (!s || s.side) return;
    if (name === 'pullBack') { if (s !== P) g.ui.message(`${s.name}: Schilde unten, ziehen uns zurück`, 'warn'); return; } if (name !== 'orderDone') return; const T = x.order.target;
    if (s === P && P.player) { if (!this.piloting) return; if (x.why === 'arrived') { if (x.order.type === 'move') g.ui.message('Autopilot: Position erreicht', 'info'); } else if (!x.more && P.player) this.manual(); return; }
    if (x.why === 'empty') { g.ui.message(`${s.name}: Keine Marines mehr zum Entern`, 'warn'); return; } if (x.why === 'arrived') { if (!x.more || x.order.type === 'dock') g.ui.message(`${s.name}: ${x.order.type === 'dock' ? 'Haben angelegt' : 'Position erreicht'}`, 'info'); }
    if (s === P && !x.more && x.why !== 'arrived') { this.piloting = false; this.lent = true; }   // its own order is done, from here its captain only fills in
    if (x.why !== 'arrived' && !(g.world.time - this.told.get(T) < 6)) { this.told.set(T, g.world.time); g.ui.message(`${s.name}: ${T ? `${T.name} ${x.why !== 'target' ? 'ist verloren' : T.dead ? 'ist erledigt' : 'gehört uns'}. ` : ''}${x.more ? 'Weiter mit dem nächsten Befehl' : 'Freie Jagd'}`, 'info'); }   // one of the group answers
  }

  step(dt) {
    const g = this.game, P = g.player; if (this.flag !== P) { this.flag = P; this.piloting = this.lent = false; if (P.captain?.order && P.captain.order.type !== 'free') P.captain.give('free'); } if (P.holdFire && P.player && g.mode !== 'fighter' && !(P.release > g.world.time)) P.holdFire = false;   // left behind by the captain who flew meanwhile
    if ((this.trackT -= dt) > 0) return; this.trackT = TRACK; for (const s of g.world.ships) if (!s.dead && !s.fixed) { const l = s.track ||= new Float32Array(3 * 22), o = (s.trackN ||= 0) % 22 * 3; l[o] = s.pos.x; l[o + 1] = s.pos.y; l[o + 2] = s.pos.z; s.trackN++; }
  }

  // --- views ------------------------------------------------------------------------------------------------------
  get isOpen() { return this.game.overlay === 'map'; }
  open() { const g = this.game; if (!g.openOverlay('map')) return; this.setSpeed(this.pace.map, true); g.covered = true; this.refresh(); this.view.open(); this.shown = true; g.audio.play('map_open', { own: true }); }
  close() { this.game.closeOverlay(); this.hide(); this.blip(); }
  hide() { this.shown = false; this.armed = null; this.view.close(); }
  /** Whatever view is open goes away. lock: give the mouse back to the ship. */
  leave(lock = true) { const g = this.game; if (this.isOpen) { g.closeOverlay(lock); this.hide(); } else if (g.overlay === 'rts') g.rts.close(lock); }
  /** From the map to the command view and back: selection, orders and time stay as they are. */
  swap(to) { const v = this.speed; this.pace[to] = v || this.pace[to]; this.swapping = true; this.leave(false); this.swapping = false; if (to === 'rts') this.game.rts.open(); else this.open(); }
  /** 0 pause, .25 slow, 1 normal. Belongs to the open view; the ship at the helm always flies in normal time. */
  setSpeed(v, quiet = false) { const g = this.game; this.speed = v; g.timeScale = v; if (g.overlay && v) this.pace[g.overlay] = v; if (!quiet) this.blip(); this.view.listT = 0; }

  /** Letters both views share. */
  key(k) {
    const n = /^(?:Digit|Numpad)(\d)$/.exec(k), I = this.game.input; if (n) { const s = this.fleet.find((x) => this.number(x) === +n[1]); if (s) this.pick(s, I.has('ShiftLeft') || I.has('ShiftRight')); return true; }
    switch (k) { case 'KeyH': this.command('hold'); break; case 'KeyG': this.arm('guard'); break; case 'KeyL': this.arm('board'); break; case 'KeyJ': this.wings(); break; case 'KeyV': this.takeOver(); break; case 'KeyX': this.manual(); break; default: return false; } return true;
  }

  press(k) {
    const g = this.game; if (g.overlay === 'rts') return g.rts.press(k); if (k === 'KeyM') { if (this.isOpen) this.close(); else this.open(); return true; } if (k === 'KeyI') { if (this.isOpen) this.swap('rts'); else g.rts?.open(); return true; } if (!this.isOpen || this.key(k)) return this.isOpen;
    switch (k) { case 'Escape': if (this.armed) this.arm(); else this.close(); break; case 'KeyA': this.selectAll(); break; case 'KeyF': this.command('free'); break; case 'KeyR': this.command('retreat'); break; case 'KeyD': this.dockNearest(); break; case 'Space': this.setSpeed(this.speed < 1 ? 1 : .25); break; case 'KeyT': this.view.toggleTop(); break; case 'Home': this.view.fit(); break; default: } return true;
  }

  /** Nobody touches the stick while you read the map: the ship keeps its speed and course. */
  idle() { const g = this.game, P = g.player; if (!P.dead && P.player) { const i = P.input; i.yaw = i.pitch = i.roll = 0; i.boost = false; } if (g.mode === 'fighter' && g.craft) { const i = g.craft.input; i.yaw = i.pitch = i.roll = 0; i.fire = i.boost = false; if (!P.dead && P.player && g.timeScale) g.autopilot(P); } }

  input(dt) {
    const g = this.game, I = g.input; if (g.overlay === 'rts') { this.idle(); g.rts.steer(dt); return true; } if (!this.isOpen) { if (this.piloting && g.mode === 'ship' && !g.overlay) for (const k of STEER) if (I.has(k)) { this.manual(); break; } return false; }
    const x = I.axis('ArrowRight', 'ArrowLeft'), y = I.axis('ArrowDown', 'ArrowUp'); if (x || y) this.view.pan(x * dt * 700, y * dt * 700); const q = I.axis('KeyQ', 'KeyE'); if (q) this.view.turn(q * dt * 1.3, 0); const z = I.axis('Minus', 'Equal') || I.axis('NumpadSubtract', 'NumpadAdd') || I.axis('Slash', 'BracketRight'); if (z) this.view.zoom(Math.exp(z * dt * 1.6));
    this.idle(); return true;
  }

  /** The battle can end over the open map. */
  present() { if (this.shown && !this.isOpen) this.hide(); }
  hud(H, dt) {
    const { ui } = this.game, n = ui.hud.entries.length; if (n !== this.lines) { this.lines = n; ui.dirty = true; }   // the log grows and shrinks, markers keep off it
    if ((this.listT -= dt) <= 0) { this.listT = .25; this.refresh(); this.view.autopilot(this.piloting && this.game.mode === 'ship' ? `${this.orderText(this.game.player)}. W, A, S oder D übernimmt` : ''); }
    if (this.isOpen) this.view.draw(dt);
  }
}
