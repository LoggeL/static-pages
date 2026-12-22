import * as THREE from 'three';
import { AMBER, INK, metres } from './dom.js';
import { airDepth, boulder, inGas, onLane } from '../render/env/hazards.js';

const ink = (a) => `rgba(236,231,220,${a})`, amber = (a) => `rgba(240,166,60,${a})`, P = { x: 0, y: 0, z: 0 }, LANE = { s: 0, d: 0 };
const BOOST = 1.45, flat = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
const left = (f) => (f.phase === 'warn' ? ` in ${Math.max(1, Math.ceil(f.t))}\u00a0s` : '');

/** Forces of nature on the tactical map: permanent zones hatched in grey, announced and running events in amber. The numbers are explained in src/render/env/hazards.js. */
export class Zones {
  constructor(map) {
    this.map = map; const t = document.createElement('canvas'), make = (col) => { t.width = t.height = 9; const c = t.getContext('2d'); c.strokeStyle = col; c.lineWidth = 1; c.beginPath(); for (const o of [-9, 0, 9]) { c.moveTo(o - 1, 10); c.lineTo(o + 10, -1); } c.stroke(); return c.createPattern(t, 'repeat'); };
    this.calm = make(ink(.17)); this.hot = make(amber(.34)); this.a = { x: 0, y: 0 }; this.b = { x: 0, y: 0 }; this.dash = [6, 5]; this.none = []; this.done = new Set();
  }

  draw(c, W, env) { const l = W.hazards?.list || env?.hazards; if (l) for (const f of l) this[f.type]?.(c, f, f.data || f, W); }

  label(c, t, x, y, hot, centre = true) {
    const m = this.map, R = m.room, w = m.width(c, m.Fs, t), e = m.fs * .6; if (centre) x -= w / 2; x = Math.max(R.x + 10, Math.min(R.x + R.w - w - 10, x)); y = Math.max(e + 6, Math.min(R.h - e - 6, y)); if (!m.freeAt(x - 3, y - e, x + w + 3, y + e)) return; m.block(x - 3, y - e, x + w + 3, y + e); m.text(c, t, x, y, m.Fs, hot ? AMBER : ink(.8));
  }

  ball(c, p, r, hot, t = '', fill = true) {
    const m = this.map, { a } = this, k = r * m.cam.k; m.proj(p.x, p.y, p.z, a); if (a.x < -k || a.y < -k || a.x > m.w + k || a.y > m.hh + k) return; c.beginPath(); c.arc(a.x, a.y, k, 0, 6.2832); if (fill) { c.fillStyle = hot ? this.hot : this.calm; c.fill(); }
    c.setLineDash(this.dash); c.strokeStyle = hot ? AMBER : ink(.34); c.lineWidth = hot ? 1.4 : 1; c.stroke(); c.setLineDash(this.none); if (t && (hot || k > 34)) this.label(c, t, a.x, a.y - k - m.fs * .7, hot);
  }

  /** A tube through space from pos - dir * l to pos + dir * l. */
  tube(c, p, d, l, r, hot, t, arrow) {
    const m = this.map, { a, b } = this, k = r * m.cam.k; m.proj(p.x - d.x * l, p.y - d.y * l, p.z - d.z * l, a); m.proj(p.x + d.x * l, p.y + d.y * l, p.z + d.z * l, b); let ux = b.x - a.x, uy = b.y - a.y; const L = Math.hypot(ux, uy) || 1; ux /= L; uy /= L; const nx = -uy * k, ny = ux * k;
    c.beginPath(); c.moveTo(a.x + nx, a.y + ny); c.lineTo(b.x + nx, b.y + ny); c.lineTo(b.x - nx, b.y - ny); c.lineTo(a.x - nx, a.y - ny); c.closePath(); c.fillStyle = hot ? this.hot : this.calm; c.fill();
    c.beginPath(); c.moveTo(a.x + nx, a.y + ny); c.lineTo(b.x + nx, b.y + ny); c.moveTo(a.x - nx, a.y - ny); c.lineTo(b.x - nx, b.y - ny); c.strokeStyle = hot ? AMBER : ink(.3); c.lineWidth = hot ? 1.4 : 1; c.setLineDash(this.dash); c.stroke(); c.setLineDash(this.none);
    m.proj(p.x, p.y, p.z, a); if (arrow) { c.beginPath(); for (let i = -1; i < 2; i++) { const x = a.x + ux * i * 90, y = a.y + uy * i * 90; c.moveTo(x - ux * 9 - uy * 7, y - uy * 9 + ux * 7); c.lineTo(x, y); c.lineTo(x - ux * 9 + uy * 7, y - uy * 9 - ux * 7); } c.strokeStyle = AMBER; c.lineWidth = 1.6; c.stroke(); }
    if (t) this.label(c, t, a.x + (Math.abs(nx) + 14) * (Math.abs(ux) < .7 ? 1 : 0), a.y - (Math.abs(ux) < .7 ? 0 : Math.abs(ny) + this.map.fs), hot, Math.abs(ux) >= .7);
  }

  /** Line across the reference plane where dot(p, n) = at; the side with the smaller values is hatched. */
  half(c, n, at, hot, t, wide = 9000) {
    const m = this.map, { a, b } = this, l = Math.hypot(n.x, n.z); if (l < .02) return; const x = n.x / l, z = n.z / l, D = at / l; m.proj(x * D + z * wide, 0, z * D - x * wide, a); m.proj(x * D - z * wide, 0, z * D + x * wide, b); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.strokeStyle = hot ? AMBER : ink(.45); c.lineWidth = hot ? 1.8 : 1; c.stroke();
    const { x: ax, y: ay } = a, { x: bx, y: by } = b; m.proj(x * (D - 700) - z * wide, 0, z * (D - 700) + x * wide, a); c.lineTo(a.x, a.y); m.proj(x * (D - 700) + z * wide, 0, z * (D - 700) - x * wide, b); c.lineTo(b.x, b.y); c.closePath(); c.fillStyle = hot ? this.hot : this.calm; c.fill(); if (t) this.label(c, t, (ax + bx) / 2, (ay + by) / 2 - m.fs * .8, hot);
  }

  air(c, f, h) { this.half(c, h.up, h.top, false, 'Lufthülle'); }

  stream(c, f, h) {
    if (!f.phase || f.phase === 'off') return; const l = h.lanes[f.n % h.lanes.length]; this.tube(c, l.pos, l.dir, h.reach, h.r, true, `Felsstrom${left(f)}`, f.phase === 'warn'); if (f.phase !== 'on') return;
    const m = this.map, { a } = this; c.beginPath(); for (let i = 0; i < h.count; i++) { if (f.broken?.[i]) continue; const r = Math.max(1, boulder(h, f.n, i, f.age, P) * m.cam.k); m.proj(P.x, P.y, P.z, a); c.moveTo(a.x + r, a.y); c.arc(a.x, a.y, r, 0, 6.2832); } c.fillStyle = amber(.5); c.fill(); c.strokeStyle = AMBER; c.lineWidth = 1; c.stroke();
  }

  /** All clouds look alike, so only the one next to the middle of the picture says what it is. */
  storm(c, f, h) { const m = this.map; let best = null, bd = 1e18; for (const x of h.clouds) { const D = (x.pos.x - m.cam.x) ** 2 + (x.pos.z - m.cam.z) ** 2; if (D < bd) { bd = D; best = x; } } for (const x of h.clouds) this.ball(c, x.pos, x.r, false, x === best ? 'Geladene Wolke' : ''); }

  derelict(c, f, h, W) { const { done } = this; done.clear(); if (f.loads) for (const { s, t, hp } of f.loads) if (hp > 0 && !done.has(s) && W.ships.length) { done.add(s); this.ball(c, s.pos, h.r * s.cls.length, t >= 0, t >= 0 ? 'Munition brennt' : 'Munition an Bord', t >= 0); } }

  lava(c, f, h, W) {
    for (const x of W.asteroids) if (x.alive && (x.heat || 0) >= h.hot && x.r > 20) this.ball(c, x.pos, x.r * h.near[0] + h.near[1], false, '', false);
    if (f.rock?.alive && f.phase !== 'off') this.ball(c, f.rock.pos, f.rock.r * h.burst[0] + h.burst[1], true, `Ausbruch${left(f)}`);
  }

  hole(c, f, h, W) {
    const m = this.map, { a } = this; m.proj(h.pos.x, h.pos.y, h.pos.z, a); const k = h.horizon * m.cam.k, R = m.room, D = metres(Math.hypot(h.pos.x - m.cam.x, h.pos.y, h.pos.z - m.cam.z)); const N = W.hazards ? noReturn(W.hazards, h, this.map.cmd.fleet) : 0; this.ball(c, h.pos, h.tide, false, N ? '' : 'Gezeiten zerreißen Schiffe'); if (N) this.ball(c, h.pos, N, true, 'Kein Zurück', false); m.proj(h.pos.x, h.pos.y, h.pos.z, a);
    c.beginPath(); c.arc(a.x, a.y, Math.max(3, k), 0, 6.2832); c.fillStyle = '#000'; c.fill(); c.strokeStyle = AMBER; c.lineWidth = 1.6; c.stroke();
    // usually far outside the picture: an arrow at the edge shows where everything falls
    const cx = R.x + R.w / 2, cy = R.h / 2, dx = a.x - cx, dy = a.y - cy, q = Math.min((R.w / 2 - 26) / Math.max(1, Math.abs(dx)), (R.h / 2 - 26) / Math.max(1, Math.abs(dy))); if (q >= 1) return; const l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, x = cx + dx * q, y = cy + dy * q;
    c.beginPath(); c.moveTo(x + ux * 10, y + uy * 10); c.lineTo(x - ux * 6 - uy * 8, y - uy * 6 + ux * 8); c.lineTo(x - ux * 6 + uy * 8, y - uy * 6 - ux * 8); c.closePath(); c.fillStyle = AMBER; c.fill(); this.label(c, `Schwarzes Loch, ${D}`, x - ux * 60, y - uy * 24 + (Math.abs(uy) < .3 ? 20 : 0), true);
  }

  jets(c, f, h) {
    for (const s of h.streaks) this.tube(c, s.pos, h.wind, s.half, s.r, false, 'Dichter Schweif'); if (!f.phase || f.phase === 'off') return; const l = h.lanes[f.n % h.lanes.length]; this.tube(c, l.pos, l.dir, h.reach, h.r, true, `${l.geyser ? 'Fontäne' : 'Böe'}${left(f)}`, true);
  }

  flare(c, f, h) { if (!f.phase || f.phase === 'off') return; const age = f.phase === 'on' ? f.age : 0, d = h.from[f.n % h.from.length].dir; this.half(c, { x: -d.x, z: -d.z }, h.speed * age - h.reach, true, `Strahlungswelle${left(f)}`); }
}

/** Distance from the hole at which the weakest engine among the ships no longer holds against the pull. */
function noReturn(H, h, ships) { let t = 1e9; for (const s of ships) if (!s.dead) t = Math.min(t, H.thrust(s)); return t > 1e8 ? h.tide : Math.max(h.horizon, Math.sqrt(h.mu / (Math.max(2, t) * BOOST))); }

/** What would happen to the ships at a point, in a few words, or '' when it is safe there. */
export function danger(W, p, ships) {
  const H = W.hazards; if (!H?.list) return '';
  for (const f of H.list) {
    const h = f.data, on = f.phase === 'warn' || f.phase === 'on';
    if (f.type === 'hole' && flat(p, h.pos) < noReturn(H, h, ships) * 1.1) return 'Von dort kommt niemand zurück';
    if (f.type === 'air' && airDepth(h, p) > 0) return 'Lufthülle: der Rumpf verglüht';
    if (f.type === 'stream' && on && onLane(h.lanes[f.n % h.lanes.length], p, LANE).d < h.r + 60) return 'Mitten im Felsstrom';
    if (f.type === 'storm' && inGas(h, p) > .15) return 'Geladene Wolke: Blitze';
    if (f.type === 'derelict') for (const x of f.loads || []) if (x.hp > 0 && x.t !== -2 && flat(p, x.s.pos) < h.r * x.s.cls.length) return 'Munition im Wrack';
    if (f.type === 'lava') { if (on && f.rock?.alive && flat(p, f.rock.pos) < f.rock.r * h.burst[0] + h.burst[1]) return 'Der Fels bricht gleich auf'; for (const x of W.asteroids) if (f.hot(x) && flat(p, x.pos) < x.r * h.near[0] + h.near[1]) return 'Glühender Fels'; }
  }
  return '';
}

const CI = new THREE.Color(INK), CA = new THREE.Color(AMBER), V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), d = V(), up = new THREE.Vector3(0, 1, 0);

/** The same forces as quiet lines in the command view: dashed where something lasts, amber where it comes now. `names` holds what the canvas writes next to them. */
export class Outlines {
  constructor() { this.names = []; this.pool = []; }
  name(p, text, hot) { const i = this.names.length, q = this.pool[i] ||= { pos: V(), text: '', hot: false }; q.pos.copy(p); q.text = text; q.hot = hot; this.names.push(q); }
  ring(S, p, r, text, hot, cam) { S.circle(p, r, hot ? CA : CI, hot ? .7 : .3, .55); if (!text) return; c.copy(p).sub(cam.pos).setY(0).normalize().multiplyScalar(r); this.name(c.add(p), text, hot); }   // written at the far edge
  tube(S, l, reach, r, text, hot) {
    d.copy(l.dir); b.crossVectors(d, up).normalize().multiplyScalar(r); for (let i = -1; i < 2; i += 2) S.line(a.copy(l.pos).addScaledVector(d, -reach).addScaledVector(b, i), c.copy(l.pos).addScaledVector(d, reach).addScaledVector(b, i), hot ? CA : CI, hot ? .6 : .22, .55);
    if (hot) for (let i = -2; i < 3; i++) { a.copy(l.pos).addScaledVector(d, i * r * 1.6); for (let k = -1; k < 2; k += 2) S.line(c.copy(a).addScaledVector(d, -r * .3).addScaledVector(b, k * .3), a, CA, .5); } if (text) this.name(a.copy(l.pos).add(b), text, hot);
  }
  draw(S, W, ships, cam) {
    this.names.length = 0; const H = W.hazards; if (!H?.list) return; this.at ||= { pos: V() }; const k = Math.cos(cam.pitch); this.at.pos.set(cam.x + Math.sin(cam.yaw) * k * cam.d, 0, cam.z + Math.cos(cam.yaw) * k * cam.d);
    for (const f of H.list) this[f.type]?.(S, f, f.data, W, ships, H, cam);
  }
  hole(S, f, h, W, ships, H) { this.ring(S, h.pos, noReturn(H, h, ships), 'Kein Zurück', true, this.at); }
  stream(S, f, h) { if (f.phase === 'warn' || f.phase === 'on') this.tube(S, h.lanes[f.n % h.lanes.length], h.reach, h.r, `Felsstrom${left(f)}`, true); }
  storm(S, f, h, W, ships, H, cam) { let best = null, bd = 1e18; for (const x of h.clouds) { const D = (x.pos.x - cam.x) ** 2 + (x.pos.z - cam.z) ** 2; if (D < bd) { bd = D; best = x; } } for (const x of h.clouds) this.ring(S, x.pos, x.r, x === best ? 'Geladene Wolke' : '', false, this.at); }
  derelict(S, f, h) { for (const x of f.loads || []) if (x.hp > 0 && x.t !== -2 && !x.s.body.dead) this.ring(S, x.s.pos, h.r * x.s.cls.length, x.t >= 0 ? 'Munition brennt' : '', x.t >= 0, this.at); }
  lava(S, f, h, W) { for (const x of W.asteroids) if (f.hot(x) && x.r > 20) this.ring(S, x.pos, x.r * h.near[0] + h.near[1], '', false, this.at); if (f.rock?.alive && f.phase !== 'off') this.ring(S, f.rock.pos, f.rock.r * h.burst[0] + h.burst[1], `Ausbruch${left(f)}`, true, this.at); }
  jets(S, f, h) { if (f.phase !== 'warn' && f.phase !== 'on') return; const l = h.lanes[f.n % h.lanes.length]; this.tube(S, l, h.reach, h.r, `${l.geyser ? 'Fontäne' : 'Böe'}${left(f)}`, true); }
}
