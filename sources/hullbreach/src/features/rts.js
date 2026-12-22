import * as THREE from 'three';
import { clamp } from '../math.js';
import { RtsView } from '../ui/rts.js';
import { metres, pct, reducedMotion } from '../ui/dom.js';
import { danger } from '../ui/zones.js';

const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), dir = V(), to = V(), point = V(), qa = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4();
const NEAR = 150, FAR = 12000, FLIGHT = .6, FOV = 46, GAP = 14, ROOM = 14000;

/**
 * Command view on the real battlefield (key I): a free camera above the fleet, ships are picked and sent with the mouse.
 * Who is selected and what an order does lives in src/features/command.js (`game.command`), the same as on the tactical map.
 * While the view is open the own ship has a captain like all others; without an order of its own the helm comes back when the view closes.
 */
export class Rts {
  constructor(game) {
    this.game = game; game.rts = this; this.view = new RtsView(this); this.shown = false; this.cam = { x: 0, y: 0, z: 0, d: 1500, yaw: 0, pitch: .6 }; this.goal = { ...this.cam }; this.follow = null; this.mid = V(); this.fly = 0; this.from = { pos: V(), quat: new THREE.Quaternion(), fov: 55, near: 1 };
    this.gaze = { pos: V(), r: 300, body: null }; this.eye = V(); this.ghost = { on: false, pos: V(), lift: 0, base: V() }; this.gap = 1e9; this.out = ['', ''];
  }
  get cmd() { return this.game.command; }
  get isOpen() { return this.game.overlay === 'rts'; }
  start() { this.back = 0; this.fly = 0; this.follow = null; }
  clear() { this.hide(); this.back = 0; }

  // --- open and close -----------------------------------------------------------------------------------------
  open() {
    const g = this.game, { cmd } = this; if (!g.openOverlay('rts')) return; cmd.setSpeed(cmd.pace.rts, true); this.lend(); cmd.refresh(); this.depart(); this.back = 0; this.shown = true; this.view.open(); this.over(); Object.assign(this.cam, this.goal); g.audio.play('map_open', { own: true });
  }
  close(lock = true) { const g = this.game; if (!this.isOpen) return; g.closeOverlay(lock); this.hide(); this.depart(); this.back = reducedMotion() ? 0 : FLIGHT; if (!this.cmd.swapping) this.cmd.blip(); }
  /** Also runs when the battle ends over the open view. */
  hide() { if (!this.shown) return; this.shown = false; this.helm(); this.cmd.armed = null; this.view.close(); this.game.strokes?.hide(); this.ghost.on = false; }
  depart() { const C = this.game.camera, F = this.from; F.pos.copy(C.position); F.quat.copy(C.quaternion); F.fov = C.fov; F.near = C.near; this.fly = reducedMotion() ? 0 : FLIGHT; }

  /** The captain of the flagship takes over, a fighter with the player in it flies on alone. */
  lend() {
    const g = this.game, P = g.player, S = P.shield, { cmd } = this; if (g.craft) g.craft.player = false; if (P.dead || P.side) return;
    this.kept = { pips: { ...S.pips }, focus: S.focus, throttle: P.input.throttle }; P.player = false; P.trigger = false; cmd.lent = !cmd.piloting; if (cmd.lent && P.captain.order.type !== 'free') P.captain.give('free');
  }
  /** And back: with an order it stays on autopilot until somebody touches the controls. */
  helm() {
    const g = this.game, P = g.player, k = this.kept, { cmd } = this; if (g.craft && !g.craft.gone) g.craft.player = true; this.kept = null; if (!k || !P || P.dead || P.side) return; const i = P.input, S = P.shield;
    P.player = true; P.holdFire = false; S.set(k.pips.shield, k.pips.engine, k.pips.weapon); S.focus = k.focus; i.yaw = i.pitch = i.roll = i.strafe = 0; i.boost = false; if (cmd.lent) { cmd.lent = false; P.captain.give('free'); i.throttle = Math.max(.25, Math.min(i.throttle, 1)); }
  }

  // --- keys ---------------------------------------------------------------------------------------------------
  press(k) {
    if (!this.isOpen) return false;   // in normal flight the keys belong to the ship
    const { cmd } = this, now = performance.now(); if (k === 'KeyX') return true;
    if (/^(Digit|Numpad)\d$/.test(k) && k === this.lastKey && now - this.lastAt < 380) { const n = +k.at(-1), s = cmd.fleet.find((x) => cmd.number(x) === n); this.lastKey = null; if (s) { cmd.sel.clear(); cmd.sel.add(s); this.jump(); } return true; } this.lastKey = k; this.lastAt = now;
    if (cmd.key(k)) return true;
    switch (k) { case 'Escape': if (cmd.armed) cmd.arm(); else this.close(); break; case 'KeyI': this.close(); break; case 'KeyM': cmd.swap('map'); break; case 'KeyC': cmd.selectAll(); break; case 'KeyT': cmd.command('free'); break; case 'Space': this.jump(); break; case 'Home': this.over(); break; default: } return true;
  }

  /** Every frame in real time, also while the battle stands still. */
  steer(dt) {
    const I = this.game.input, G = this.goal, K = this.cam, e = this.view.edge(), x = clamp(I.axis('KeyA', 'KeyD') + I.axis('ArrowLeft', 'ArrowRight') + e.x, -1, 1), z = clamp(I.axis('KeyS', 'KeyW') + I.axis('ArrowDown', 'ArrowUp') - e.y, -1, 1), y = I.axis('KeyF', 'KeyR');
    const v = (G.d * .85 + 60) * dt * (I.has('ShiftLeft') ? 2 : 1); if (x || z || y) this.pan(x * v, z * v, y * v * .7); const q = I.axis('KeyE', 'KeyQ'); if (q) G.yaw += q * dt * 1.5; const w = I.axis('Minus', 'Equal') || I.axis('NumpadSubtract', 'NumpadAdd') || I.axis('Slash', 'BracketRight'); if (w) this.zoom(Math.exp(-w * dt * 1.8));
    const W = this.game.world; if (this.follow && !this.held && W.time < 15 && W.ships.length > this.count) { this.cmd.refresh(); this.over(); }   // somebody still jumped in after the view was opened
    if (this.follow) { if (this.middle(a)) { b.copy(a).sub(this.mid); this.mid.copy(a); if (this.held) { G.x = a.x; G.y = a.y; G.z = a.z; } else { G.x += b.x; G.y += b.y; G.z += b.z; } if (b.length() < 40) { K.x += b.x; K.y += b.y; K.z += b.z; } } else this.follow = null; }   // a longer step means that a ship is gone: glide there
    const t = reducedMotion() ? 1 : 1 - Math.exp(-dt * 11); for (const k in K) K[k] += (G[k] - K[k]) * t; if (this.fly > 0) this.fly = Math.max(0, this.fly - dt);
  }

  // --- camera -------------------------------------------------------------------------------------------------
  /** Middle of what the camera follows. */
  middle(out) { const F = this.follow; let n = 0; out.set(0, 0, 0); for (const s of F) if (!s.dead && !s.away) { out.add(s.pos); n++; } if (!n) return false; out.multiplyScalar(1 / n); return true; }
  /** Fly to the selected ships and stay with them; without a selection to the own ship. */
  jump(l = null) {
    const { cmd, goal: G } = this; l = l || (cmd.sel.size ? [...cmd.sel] : cmd.fleet.slice(0, 1)); if (!l.length) return; this.follow = l; this.held = true; if (!this.middle(a)) { this.follow = null; return; } let r = 0; for (const s of l) r = Math.max(r, s.pos.distanceTo(a) + s.radius);
    this.mid.copy(a); G.x = a.x; G.y = a.y; G.z = a.z; G.d = clamp(l.length > 1 ? r * 2.6 : r * 3.4, this.least(), 5000);
  }
  least() { let r = 0; if (this.follow && this.held) for (const s of this.follow) r = Math.max(r, s.radius * 1.35); return Math.max(NEAR, r); }
  /** The own fleet and the nearest enemies from above, the enemy ahead, all of it above the cards. The camera rides along until somebody moves it. */
  over() {
    const { cmd, goal: G } = this, W = this.game.world, own = cmd.fleet.length ? [...cmd.fleet] : W.ships.filter((s) => !s.dead), at = V(); for (const s of own) at.addScaledVector(s.pos, 1 / own.length);
    const foes = W.ships.filter((s) => s.side && !s.dead && !s.away).sort((x, y) => x.pos.distanceTo(at) - y.pos.distanceTo(at)).slice(0, 5); if (foes.length) { b.set(0, 0, 0); for (const s of foes) b.add(s.pos); b.multiplyScalar(1 / foes.length).sub(at); G.yaw = Math.atan2(-b.x, -b.z); }
    while (G.yaw - this.cam.yaw > Math.PI) G.yaw -= Math.PI * 2; while (G.yaw - this.cam.yaw < -Math.PI) G.yaw += Math.PI * 2; G.pitch = .66; G.y = at.y; let n = foes.length; while (n && !this.fit(own.concat(foes.slice(0, n)), 5200)) n--; if (!n) this.fit(own, 7000);
    this.count = W.ships.length; this.follow = own; this.held = false; this.middle(this.mid);
  }
  /** Move the focus and the distance until all ships lie in the free part of the picture. False when they would need more than `most` metres. */
  fit(l, most) {
    const G = this.goal, { w, hh, floor } = this.view, ty = Math.tan(FOV * Math.PI / 360), tx = ty * w / hh, free = floor / hh, ax = .84, ay = Math.max(.25, free - .12), s = Math.sin(G.yaw), k = Math.cos(G.yaw), sp = Math.sin(G.pitch), cp = Math.cos(G.pitch); G.x = G.z = 0; for (const o of l) { G.x += o.pos.x / l.length; G.z += o.pos.z / l.length; }
    let d = 900; for (const o of l) d = Math.max(d, 2 * (Math.hypot(o.pos.x - G.x, o.pos.y - G.y, o.pos.z - G.z) + o.radius));   // from far outside inwards, nobody may ever lie behind the camera
    for (let n = 0; n < 24; n++) {
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const o of l) { const X = o.pos.x - G.x, Y = o.pos.y - G.y, Z = o.pos.z - G.z, f = X * s + Z * k, z = Math.max(60, d - f * cp - Y * sp), r = o.radius / z, x = (X * k - Z * s) / z, y = (Y * cp - f * sp) / z; x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); }
      const mx = (x0 + x1) * .4 * d, my = (y0 + y1) * .4 * d / sp; G.x += mx * k - my * s; G.z += -mx * s - my * k; d *= clamp(Math.max((x1 - x0) / 2 / tx / ax, (y1 - y0) / 2 / ty / ay), .85, 1.3);
    }
    G.d = clamp(d, 700, most); return d <= most;
  }
  pan(x, z, y) { const G = this.goal, s = Math.sin(G.yaw), k = Math.cos(G.yaw), P = this.game.player.pos; this.follow = null; G.x += x * k - z * s; G.z += -x * s - z * k; G.y += y; a.set(G.x, G.y, G.z).sub(P); if (a.length() > ROOM) { a.setLength(ROOM).add(P); G.x = a.x; G.y = a.y; G.z = a.z; } }
  turn(yaw, pitch) { const G = this.goal; G.yaw += yaw; G.pitch = clamp(G.pitch + pitch, -1.3, 1.5); }
  /** Zoom by a factor; with a screen position towards what lies there. */
  zoom(f, x = null, y = null) {
    const G = this.goal, d = clamp(G.d * f, this.least(), FAR), k = 1 - d / G.d; if (x !== null && !(this.follow && this.held) && k > 0) { const s = this.pick(x, y), p = s ? s.pos : this.ground(x, y, G.y, a); if (p && b.copy(p).sub(this.eye).length() < 9000) { G.x += (p.x - G.x) * k; G.y += (p.y - G.y) * k; G.z += (p.z - G.z) * k; } } G.d = d;
  }

  /** Push a camera position out of hulls, stations and rocks. Remembers how close the next one is. */
  clearance(p) {
    const W = this.game.world; this.gap = 1e9;
    for (const B of W.bodies) {
      if (B.dead || B.cells.length < 30) continue; const D = B.pos.distanceTo(p) - B.radius; if (D > GAP) { if (D < this.gap) this.gap = D; continue; }
      B.toLocal(p, c).sub(B.mid); const h = B.half, x = Math.abs(c.x) - h.x, y = Math.abs(c.y) - h.y, z = Math.abs(c.z) - h.z; let g = Math.hypot(Math.max(0, x), Math.max(0, y), Math.max(0, z)); if (g > GAP) { if (g < this.gap) this.gap = g; continue; }
      if (g > 0) { a.set(Math.sign(c.x) * Math.max(0, x), Math.sign(c.y) * Math.max(0, y), Math.sign(c.z) * Math.max(0, z)).multiplyScalar((GAP - g) / g); c.add(a); } else if (y >= x && y >= z) c.y = Math.sign(c.y || 1) * (h.y + GAP); else if (x >= z) c.x = Math.sign(c.x || 1) * (h.x + GAP); else c.z = Math.sign(c.z || 1) * (h.z + GAP);
      B.toWorld(c.add(B.mid), p); this.gap = GAP;
    }
    for (const x of W.asteroids) { if (!x.alive) continue; const D = x.pos.distanceTo(p) - x.r * 1.15; if (D < GAP) { b.copy(p).sub(x.pos); if (b.lengthSq() < 1) b.copy(UP); p.copy(x.pos).addScaledVector(b.normalize(), x.r * 1.15 + GAP); this.gap = GAP; } else if (D < this.gap) this.gap = D; }
    return p;
  }

  camera(C, dt) {
    if (this.shown && !this.isOpen) { this.hide(); this.back = 0; } if (this.skip) return false; const F = this.from;
    if (!this.isOpen) {   // on the way back: let the game place its camera and come from where we were
      if (!(this.back > 0)) return false; this.back -= dt; if (this.back <= 0) return false; this.skip = true; this.game.cameraFrame(dt); this.skip = false; const t = 1 - this.back / FLIGHT, k = t * t * (3 - 2 * t), near = Math.min(C.near, F.near); C.position.lerpVectors(F.pos, a.copy(C.position), k); C.quaternion.slerpQuaternions(F.quat, qa.copy(C.quaternion), k); C.fov = F.fov + (C.fov - F.fov) * k; C.near = near; return true;
    }
    const K = this.cam, k = Math.cos(K.pitch); to.set(K.x, K.y, K.z); dir.set(Math.sin(K.yaw) * k, Math.sin(K.pitch), Math.cos(K.yaw) * k); b.set(-Math.sin(K.yaw) * Math.sin(K.pitch), k, -Math.cos(K.yaw) * Math.sin(K.pitch)); to.addScaledVector(b, -K.d * Math.tan(FOV * Math.PI / 360) * (1 - this.view.floor / this.view.hh)); this.clearance(this.eye.copy(to).addScaledVector(dir, K.d)); C.up.copy(UP); C.position.copy(this.eye); m.lookAt(this.eye, to, UP); C.quaternion.setFromRotationMatrix(m); C.fov = FOV;
    if (this.fly > 0) { const t = 1 - this.fly / FLIGHT, u = t * t * (3 - 2 * t); C.position.lerpVectors(F.pos, this.eye, u); C.quaternion.slerpQuaternions(F.quat, qa.copy(C.quaternion), u); C.fov = F.fov + (FOV - F.fov) * u; this.clearance(C.position); }
    C.near = clamp(Math.min(this.gap * .5, K.d * .05), .8, 40); this.look(); return true;
  }

  /** What the shadow map should cover: the ship next to the middle of the picture. */
  look() { const G = this.gaze, W = this.game.world, K = this.cam; to.set(K.x, K.y, K.z); let best = 1e9; G.body = null; for (const s of W.ships) { if (s.away || s.body.dead) continue; const D = s.pos.distanceTo(to) - s.radius; if (D < best) { best = D; G.body = s.body; } } G.r = clamp(K.d * .55, 200, 620); G.pos.copy(best < K.d * .8 && G.body ? G.body.pos : to); }

  // --- pointing ------------------------------------------------------------------------------------------------
  ray(x, y, out) { const C = this.game.camera, t = Math.tan(C.fov * Math.PI / 360); return out.set((x / this.view.w * 2 - 1) * t * C.aspect, (1 - y / this.view.hh * 2) * t, -1).normalize().applyQuaternion(C.quaternion); }
  /** Point on the plane of height h under a screen position, or null when the line of sight misses it. */
  ground(x, y, h, out) { const o = this.game.camera.position; this.ray(x, y, dir); const t = (h - o.y) / dir.y; if (!(t > 0) || t > 40000) return null; return out.copy(o).addScaledVector(dir, t); }

  /** Ship or station under a screen position: the hull itself with a few pixels of tolerance, from far away its symbol. */
  pick(x, y) {
    const W = this.game.world, o = this.game.camera.position, px = 2 * Math.tan(this.game.camera.fov * Math.PI / 360) / this.view.hh; this.ray(x, y, dir); let best = null, bt = 1e9;
    for (const s of W.ships) {
      if (s.dead || s.away) continue; const B = s.body, D = B.pos.distanceTo(o), tol = Math.max(2, D * px * (D * px > B.radius / 9 ? 13 : 5)); B.toLocal(o, a).sub(B.mid); B.dirLocal(dir, b); let t0 = 0, t1 = 1e9;
      for (const k of ['x', 'y', 'z']) { const h = B.half[k] + tol; if (Math.abs(b[k]) < 1e-9) { if (Math.abs(a[k]) > h) { t1 = -1; break; } continue; } let u = (-h - a[k]) / b[k], v = (h - a[k]) / b[k]; if (u > v) { const z = u; u = v; v = z; } if (u > t0) t0 = u; if (v < t1) t1 = v; }
      if (t1 >= t0 && t0 < bt) { bt = t0; best = s; }
    }
    return best;
  }

  /** Where a move order would lead: on the plane of the selection, on its mission point when the pointer is over one. */
  spot(x, y) { const { cmd } = this; if (!cmd.sel.size) return null; for (const q of this.game.H?.contacts || []) if (q.kind === 'point' && q.onScreen && Math.hypot(q.x - x, q.y - y) < 18) return point.copy(q.pos); const p = this.ground(x, y, cmd.middle(a).y, point); return p && p.distanceTo(cmd.middle(a)) < 16000 ? p : null; }

  /** Left button: choose. */
  select(o, add, twice) {
    const { cmd } = this; if (cmd.armed) { cmd.click(o, false, add, null); return; }
    if (!o) { if (!add && cmd.sel.size) { cmd.sel.clear(); cmd.view.listT = 0; } return; } if (o.side) { this.mark = o; this.view.note(o); cmd.blip(); return; } if (!cmd.fleet.includes(o)) { this.mark = o; return; }
    if (twice) { cmd.sel.clear(); for (const s of cmd.fleet) if (s.classId === o.classId) cmd.sel.add(s); this.jump([o]); return; } if (add || !(cmd.sel.size === 1 && cmd.sel.has(o))) cmd.pick(o, add);
  }

  /** Right button: the order that fits what lies there. add: shift, comes after what is already ordered. */
  order(o, pos, add) {
    const { cmd } = this; if (cmd.armed) { cmd.click(o, false, add, null); return; } if (!cmd.sel.size) { if (o?.side) { this.game.setTarget(o); this.view.note(o); } return; }
    if (o && cmd.sel.size === 1 && cmd.sel.has(o)) o = null; if (o) { if (o.side) cmd.command('attack', o, null, add); else cmd.command(add && cmd.serves(o) ? 'dock' : 'guard', o, null, add && cmd.serves(o) ? false : add); return; } if (pos) cmd.command('move', null, pos, add);
  }

  tip(o, x, y, shift) {
    const { cmd, out } = this, n = cmd.sel.size, only = n === 1 && cmd.sel.has(o); out[0] = out[1] = ''; out[2] = false; if (cmd.armed) return cmd.tip(o, x, y, out);
    if (o) { out[1] = `${o.cls.kind}, Rumpf ${pct(o.health())}`; if (n && !only) { out[0] = o.side ? 'Angreifen' : shift && cmd.serves(o) ? 'Andocken' : cmd.serves(o) ? 'Geleit, mit Umschalt andocken' : 'Geleit'; cmd.middle(a); out[1] += `, ${metres(o.pos.distanceTo(a))}`; } else out[0] = o.name; return out; }
    const G = this.ghost; if (!n || !G.on) return out; cmd.middle(a); let v = 1e9; for (const s of cmd.sel) v = Math.min(v, s.vmax); const D = G.pos.distanceTo(a), risk = danger(this.game.world, G.pos, cmd.sel); if (risk) { out[0] = risk; out[1] = metres(D); out[2] = true; return out; } if (!shift && !G.lift) return out; out[0] = G.lift ? `${G.lift > 0 ? 'Höher' : 'Tiefer'}: ${metres(Math.abs(G.lift))}` : 'Danach hierher'; out[1] = `${metres(D)}, etwa ${Math.round(D / v + 6)} s`; return out;
  }

  // --- drawing --------------------------------------------------------------------------------------------------
  present() { if (!this.isOpen) return; this.view.field(this.game.world); }
  warm(on) { this.view.warm(on); }
  hud(H, dt) { if (this.isOpen) this.view.draw(dt); }
}
