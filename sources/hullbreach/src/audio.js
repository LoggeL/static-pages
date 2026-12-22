import { clamp, smooth } from './math.js';
import { Bank } from './audio/bank.js';
import { RATE, canRender } from './audio/dsp.js';
import { SHOTS } from './audio/shots.js';
import { LOOPS } from './audio/loops.js';
import { Composer, BEDS, base } from './audio/music.js';

/**
 * Hullbreach sound. Space carries nothing, so there are two worlds: what the own hull conducts (full weight, ringing, `own`) and what the sensors
 * make audible of everything else (dull, quiet, gone at 4 km). Walking inside opens the hull filter and adds a steel room.
 *
 *   source -> voice (low-pass, gain, pan) -> own | far | ui bus -> limiter -> soft clip -> volume
 *   loops and score go through a ducker that makes room for heavy hits.
 *
 * All voices are fixed chains; starting a sound only creates its buffer source.
 */
const NONE = Object.freeze({});
const FAR_LIMIT = 4000;
/** Undoes the make-up gain a DynamicsCompressor adds on its own (measured by tools/audio-check.mjs). */
const LIMIT_TRIM = 1 / 1.488;

const param = (p, v, now, tau) => p.setTargetAtTime(v, now, tau);

class Voice {
  constructor(ctx, out) {
    this.filter = ctx.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.Q.value = -3;
    this.gain = ctx.createGain(); this.gain.gain.value = 0;
    this.pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    this.filter.connect(this.gain); if (this.pan) { this.gain.connect(this.pan); this.pan.connect(out); } else this.gain.connect(out);
    this.src = null; this.end = 0; this.start = 0; this.len = 1; this.prio = 0; this.name = ''; this.placed = false; this.width = 0; this.x = 0; this.y = 0; this.z = 0;
  }
}

/** One continuous sound: its layers and the smoothed level that drives them. */
class Loop {
  constructor(name, def, buffers) {
    this.name = name; this.def = def; this.buffers = buffers; this.out = null; this.target = 0; this.level = 0; this.applied = -1; this.tired = 0; this.idle = 0;
    this.parts = def.layers.map((rec) => ({ rec, src: null, filter: null, gain: null }));
  }
}

export class AudioSystem {
  /** `context` replaces the live AudioContext for offline tests; `warm: false` leaves rendering to the caller. */
  constructor({ context = null, warm = true, bank = null } = {}) {
    this.ctx = null; this.dead = false; this.offline = !!context; this.volume = 0.8; this.paused = false; this.hidden = false; this.inside = false;
    this.bank = bank || new Bank();
    this.lx = 0; this.ly = 0; this.lz = 0; this.rx = 1; this.ry = 0; this.rz = 0;
    this.defs = Object.assign(Object.create(null), SHOTS); // No prototype: an odd name finds nothing.
    this.meta = {}; for (const k in SHOTS) this.meta[k] = { own: -9, far: -9, turn: 0 };
    this.loops = Object.create(null); for (const k in LOOPS) this.loops[k] = new Loop(k, LOOPS[k], this.bank.layers[k]);
    this.beds = {}; for (const k in BEDS) this.beds[k] = new Loop(k, BEDS[k], null);
    this.loopList = [...Object.values(this.loops), ...Object.values(this.beds)];
    this.music = 0; this.musicTarget = 0; this.tension = 0; this.tensionTarget = 0; this.musicApplied = -1; this.tensionApplied = -1;
    this.clock = 0; this.bedLevel = 0.8; this.lastDuck = -9; this.pendingUi = null;
    if (warm) setTimeout(() => this.bank.start(), 60);
    if (!this.offline && typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { this.hidden = document.hidden; this.applyPause(); });
    if (context) this.build(context);
  }

  /** Call from the first click or key press; harmless to call again. */
  unlock() {
    if (this.dead) return;
    try {
      if (!this.ctx) {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AC) { this.dead = true; return; }
        let ctx; try { ctx = new AC({ sampleRate: RATE, latencyHint: 'interactive' }); } catch { ctx = new AC(); }
        this.build(ctx);
      }
      this.bank.start();
      if (this.ctx.state !== 'running') this.ctx.resume().then(() => { const n = this.pendingUi; this.pendingUi = null; if (n) this.play(n); }).catch(() => {});
    } catch (e) { this.dead = true; this.ctx = null; console.warn('audio unavailable', e); }
  }

  build(ctx) {
    const gain = (v, to) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    const filter = (type, f, to, q = -3, boost = 0) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.gain.value = boost; n.connect(to); return n; };
    // Output: volume behind the limiter, so a quiet setting stays dynamic. The clipper is the hard guarantee below full scale.
    this.master = gain(Math.pow(this.volume, 1.6), ctx.destination);
    const clip = ctx.createWaveShaper(), curve = new Float32Array(4097); // The curve spans inputs of -2 to 2, hence the halved gain in front.
    for (let i = 0; i < curve.length; i++) { const x = (i / 2048 - 1) * 2, a = Math.abs(x), y = a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27); curve[i] = x < 0 ? -y : y; }
    clip.curve = curve; clip.connect(this.master);
    const lim = this.limiter = ctx.createDynamicsCompressor(); lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.16;
    lim.connect(gain(LIMIT_TRIM / 2, clip));
    this.sum = gain(1, lim);
    this.world = gain(this.paused ? 0 : 1, this.sum);
    this.uiBus = gain(1, this.sum);
    // Own hull: a weighty shelf and a low-pass that stands for steel, suit and helmet.
    this.hullTone = filter('lowpass', 4200, this.world); this.hullBody = filter('lowshelf', 130, this.hullTone, 0, 2.5); this.ownBus = gain(1, this.hullBody);
    this.farTone = filter('lowpass', 5200, this.world); this.farBus = gain(0.8, this.farTone);
    this.roomSend = gain(0); this.ownBus.connect(this.roomSend); this.roomOut = gain(0.9, this.world);
    this.duck = gain(1, this.world); this.loopBus = gain(1);
    this.loopDuck = gain(1, this.hullBody); this.loopBus.connect(this.loopDuck); this.loopRoom = gain(0.4, this.roomSend); this.loopDuck.connect(this.loopRoom);
    this.musicBus = gain(0, this.duck); this.tensionBus = gain(0, this.duck);
    this.space = gain(1); this.spaceOut = gain(0.55, this.duck); this.musicBus.connect(this.space);
    const tensionSend = gain(0.3, this.space); this.tensionBus.connect(tensionSend);
    this.farSend = gain(0.35, this.space); this.farBus.connect(this.farSend);
    const pool = (n, to) => Array.from({ length: n }, () => new Voice(ctx, to));
    this.ownVoices = pool(20, this.ownBus); this.farVoices = pool(14, this.farBus); this.uiVoices = pool(5, this.uiBus);
    this.padVoices = pool(14, this.musicBus); this.toneVoices = pool(12, this.musicBus); this.drumVoices = pool(14, this.tensionBus);
    for (const l of this.loopList) l.out = l.def.bus === 'music' ? this.musicBus : l.def.bus === 'tension' ? this.tensionBus : this.loopBus;
    this.pools = [this.ownVoices, this.farVoices]; this.composer = new Composer(this, this.offline ? 7 : (Date.now() & 0xffff));
    this.ctx = ctx; this.applyInside(0); this.applyPause();
    this.bank.start(); this.attachRooms();
  }

  async attachRooms() {
    const ctx = this.ctx;
    if (!canRender) return;
    while (!this.bank.impulses.space) await new Promise((r) => setTimeout(r, 40));
    const set = await this.bank.renderImpulses(ctx.sampleRate); if (this.ctx !== ctx) return;
    this.connectRooms(set);
  }
  connectRooms(set) {
    if (this.room) return;
    this.room = this.ctx.createConvolver(); this.room.buffer = set.room; this.roomSend.connect(this.room); this.room.connect(this.roomOut);
    this.hall = this.ctx.createConvolver(); this.hall.buffer = set.space; this.space.connect(this.hall); this.hall.connect(this.spaceOut);
  }

  get running() { return !!this.ctx && (this.offline || this.ctx.state === 'running'); }

  setVolume(v) { this.volume = clamp(+v || 0); if (this.ctx) param(this.master.gain, Math.pow(this.volume, 1.6), this.ctx.currentTime, 0.03); }

  /** The battle fades within a tenth of a second; interface sounds stay audible in the pause menu. */
  setPaused(on) { on = !!on; if (on === this.paused) return; this.paused = on; this.applyPause(); }
  applyPause() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime, off = this.paused || this.hidden;
    param(this.world.gain, off ? 0 : 1, now, off ? 0.035 : 0.12); param(this.uiBus.gain, this.hidden ? 0 : 1, now, 0.04);
  }

  setListener(pos, quat, inside) {
    if (pos) { this.lx = pos.x; this.ly = pos.y; this.lz = pos.z; }
    if (quat) {
      const { x, y, z, w } = quat;
      this.rx = 1 - 2 * (y * y + z * z); this.ry = 2 * (x * y + w * z); this.rz = 2 * (x * z - w * y);
    }
    if (!!inside !== this.inside) { this.inside = !!inside; if (this.ctx) this.applyInside(0.18); }
  }
  applyInside(tau) {
    const now = this.ctx.currentTime, i = this.inside, set = (p, v) => (tau ? param(p, v, now, tau) : p.setValueAtTime(v, now));
    set(this.hullTone.frequency, i ? 15000 : 4200); set(this.hullBody.gain, i ? 0 : 2.5); set(this.roomSend.gain, i ? 0.34 : 0);
    set(this.farTone.frequency, i ? 900 : 5200); set(this.farBus.gain, i ? 0.6 : 0.8); set(this.loopRoom.gain, i ? 0.4 : 0);
    this.loops.hvac.target = i ? 1 : 0;
  }

  play(name, opts = NONE) {
    const def = this.defs[name]; if (!def || this.dead) return;
    const ui = def.bus === 'ui';
    if (!this.running) { if (ui && this.ctx) this.pendingUi = name; return; }
    if (!ui && (this.paused || this.hidden)) return;
    const o = opts || NONE, set = this.bank.shots[name];
    if (!set.length) { this.bank.request(name); return; }
    const now = this.ctx.currentTime, meta = this.meta[name], pos = ui ? null : o.pos || null, own = ui || (o.own === undefined ? !pos : !!o.own);
    if (now - (own ? meta.own : meta.far) < def.gap && now >= (own ? meta.own : meta.far)) return;

    let gain = o.gain === undefined ? 1 : +o.gain || 0, cut = 18000, width = 0, dist = 0, side = 0;
    if (pos) {
      const dx = pos.x - this.lx, dy = pos.y - this.ly, dz = pos.z - this.lz; dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (!(dist < 1e7)) return;
      if (dist > 0.01) side = (dx * this.rx + dy * this.ry + dz * this.rz) / dist;
    }
    if (own) {
      width = this.inside ? 0.75 : 0.4;
      if (this.inside && pos) { const reach = 30 + 90 * (def.reach || 1); gain /= 1 + dist / reach; cut = 900 + 15000 * Math.exp(-dist / (reach * 0.7)); }
    } else {
      const reach = def.reach || 1, x = dist / (620 * reach);
      if (dist >= FAR_LIMIT) return;
      gain *= 0.62 / (1 + x * Math.sqrt(x)) * (1 - smooth(2400, FAR_LIMIT, dist)); cut = 340 + 2900 * Math.exp(-dist / (900 * reach)); width = 0.85;
    }
    width *= Math.min(1, dist / 6);
    if (!(gain > 0.012)) return;

    const pool = ui ? this.uiVoices : own ? this.ownVoices : this.farVoices, v = this.claim(pool, name, def, Math.min(1, 0.35 + gain * 0.65), now);
    if (!v) return;
    if (own) meta.own = now; else meta.far = now;
    meta.turn = (meta.turn + 1 + (set.length > 2 && Math.random() < 0.35 ? 1 : 0)) % set.length;
    const rate = clamp((o.pitch === undefined ? 1 : +o.pitch || 1) * (1 + (Math.random() * 2 - 1) * def.jitter), 0.25, 4);
    this.launch(v, set[meta.turn], now, Math.min(gain, 2), cut, side * width, rate, false, own ? def.lead || 0 : 0);
    v.placed = !!pos; v.width = width; if (pos) { v.x = pos.x; v.y = pos.y; v.z = pos.z; }
    if (def.duck && gain > 0.2 && now - this.lastDuck > 0.12) this.dip(now, def.duck * Math.min(1, gain) * (own ? 1 : 0.6));
  }

  /** Free chain, else the oldest of the same kind when that kind is at its limit, else the least important one below our own rank. */
  claim(pool, name, def, weight, now) {
    let free = null, weakest = null, weak = Infinity, same = 0, oldest = null;
    for (let i = 0; i < pool.length; i++) {
      const v = pool[i];
      if (v.end <= now) { free = free || v; continue; }
      if (v.name === name) { same++; if (!oldest || v.start < oldest.start) oldest = v; }
      const s = v.prio * (0.3 + 0.7 * (v.end - now) / v.len); if (s < weak) { weak = s; weakest = v; }
    }
    const rank = def.prio * weight, v = same >= def.max ? oldest : free || (weak < rank ? weakest : null);
    if (v) { v.name = name; v.prio = rank; } return v;
  }

  launch(v, buffer, t, gain, cut, pan, rate, loop = false, from = 0) {
    const now = this.ctx.currentTime, g = v.gain.gain;
    g.cancelScheduledValues(0);
    if (v.end > now) { // Taking over a sounding chain: let it drop first, then start behind the gap.
      g.setTargetAtTime(0, now, 0.003); try { v.src.stop(now + 0.015); } catch {} t = Math.max(t, now + 0.018);
    } else if (v.src) v.src.disconnect();
    v.filter.frequency.cancelScheduledValues(0); v.filter.frequency.setValueAtTime(Math.min(cut, this.ctx.sampleRate * 0.45), t);
    if (v.pan) { v.pan.pan.cancelScheduledValues(0); v.pan.pan.setValueAtTime(clamp(pan, -1, 1), t); }
    if (from) { g.setValueAtTime(0, t); g.linearRampToValueAtTime(gain, t + 0.002); } else g.setValueAtTime(gain, t);
    const s = this.ctx.createBufferSource(); s.buffer = buffer; s.playbackRate.value = rate; s.connect(v.filter);
    if (loop) { s.loop = true; s.start(t, Math.random() * buffer.duration); } else s.start(t, from);
    v.src = s; v.start = t; v.len = (buffer.duration - from) / rate; v.end = t + v.len + 0.01; v.placed = false;
  }

  dip(now, amount) {
    this.lastDuck = now;
    for (const p of [this.duck.gain, this.loopDuck.gain]) { p.setTargetAtTime(1 - amount, now, 0.015); p.setTargetAtTime(1, now + 0.22 + amount * 0.3, 0.45); }
  }

  setLoop(name, level) {
    const x = clamp(+level || 0);
    if (name === 'music') this.musicTarget = x; else if (name === 'music_tension') this.tensionTarget = x;
    else { const l = this.loops[name]; if (l && !l.def.hidden) l.target = x; }
  }

  update(dt) {
    if (!this.running) return;
    dt = clamp(+dt || 0, 0, 0.25);
    const now = this.ctx.currentTime;
    const tick = (this.clock += dt) > 0.05; if (tick) this.clock = 0;
    this.beds.drone.target = this.musicTarget > 0 ? this.bedLevel : 0; this.beds.air.target = this.musicTarget > 0 ? 1 - 0.7 * this.bedLevel : 0; this.beds.cluster.target = this.tensionTarget;
    for (let i = 0; i < this.loopList.length; i++) this.updateLoop(this.loopList[i], dt, now, tick);
    this.music += (this.musicTarget - this.music) * (1 - Math.exp(-dt / 1.6)); this.tension += (this.tensionTarget - this.tension) * (1 - Math.exp(-dt / 1.2));
    if (this.musicTarget === 0 && this.music < 0.003) this.music = 0; if (this.tensionTarget === 0 && this.tension < 0.003) this.tension = 0;
    if (Math.abs(this.music - this.musicApplied) > 0.004 || (this.music === 0 && this.musicApplied !== 0)) { this.musicApplied = this.music; param(this.musicBus.gain, 1.4 * Math.pow(this.music, 1.3), now, 0.1); }
    if (Math.abs(this.tension - this.tensionApplied) > 0.004 || (this.tension === 0 && this.tensionApplied !== 0)) { this.tensionApplied = this.tension; param(this.tensionBus.gain, Math.pow(this.tension, 0.8), now, 0.1); }
    if (!this.paused && !this.hidden) this.composer.update(now, this.music, this.tension);
    if (tick) this.place(now);
  }

  /** Long sounds follow the listener's head. */
  place(now) {
    for (let k = 0; k < this.pools.length; k++) for (let i = 0; i < this.pools[k].length; i++) {
      const v = this.pools[k][i];
      if (!v.placed || !v.pan || v.len < 0.9 || v.end <= now || v.start > now) continue;
      const dx = v.x - this.lx, dy = v.y - this.ly, dz = v.z - this.lz, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > 1) v.pan.pan.setTargetAtTime(clamp((dx * this.rx + dy * this.ry + dz * this.rz) / d * v.width, -1, 1), now, 0.05);
    }
  }

  updateLoop(l, dt, now, tick) {
    const d = l.def; let want = l.target;
    if (d.tire) { // An alarm that has made its point steps back.
      l.tired = clamp(l.tired + (want > 0 ? dt : -dt * 1.5), 0, 24); want *= 1 + (d.tire - 1) * smooth(6, 20, l.tired);
    }
    if (want === 0 && l.level === 0) {
      if (l.idle < 1 && (l.idle += dt) >= 1) for (const p of l.parts) if (p.src) { p.src.stop(); p.src.disconnect(); p.src = null; }
      return;
    }
    l.idle = 0; l.level += (want - l.level) * (1 - Math.exp(-dt / (want > l.level ? d.rise : d.fall)));
    if (want === 0 && l.level < 0.003) l.level = 0;
    const fresh = this.wake(l, now);
    if (!fresh && (!tick || (Math.abs(l.level - l.applied) < 0.004 && l.level !== 0))) { if (l.level === 0) l.level = 1e-6; return; }
    l.applied = l.level;
    for (let i = 0; i < l.parts.length; i++) {
      const p = l.parts[i]; if (!p.src) continue;
      param(p.gain.gain, l.level === 0 ? 0 : p.rec.gain(l.level), now, 0.05); param(p.src.playbackRate, p.rec.speed(l.level), now, 0.08);
      param(p.filter.frequency, p.rec.cutoff(l.level), now, 0.08);
    }
  }

  wake(l, now) {
    let fresh = false;
    for (let i = 0; i < l.parts.length; i++) {
      const p = l.parts[i], buf = l.buffers ? l.buffers[i] : this.bank.instruments[l.name]; if (p.src || !buf) continue;
      if (!p.gain) { p.gain = this.ctx.createGain(); p.gain.gain.value = 0; p.gain.connect(l.out); p.filter = this.ctx.createBiquadFilter(); p.filter.type = 'lowpass'; p.filter.Q.value = -3; p.filter.connect(p.gain); }
      p.src = this.ctx.createBufferSource(); p.src.buffer = buf; p.src.loop = true; p.src.playbackRate.value = p.rec.speed(l.level); p.src.connect(p.filter); p.src.start(now, Math.random() * buf.duration); fresh = true;
    }
    return fresh;
  }

  // Instruments of the composer. Notes are scheduled ahead, so frame rate does not touch the timing.
  spare(pool, t) { for (let i = 0; i < pool.length; i++) if (pool[i].end <= t && pool[i].end <= this.ctx.currentTime) return pool[i]; return null; }

  pad(note, t, attack, hold, release, gain, pan, cutoff) {
    const b = base('pad', note), buf = this.bank.instruments[`pad${b}`], v = this.spare(this.padVoices, t); if (!buf || !v) return;
    this.launch(v, buf, t, 0, cutoff * 0.45, pan, Math.pow(2, (note - b) / 12) * (1 + (Math.random() - 0.5) * 0.004), true);
    const g = v.gain.gain, f = v.filter.frequency, peak = Math.max(attack, hold), stop = t + peak + release * 1.7;
    g.setValueAtTime(0, t); g.linearRampToValueAtTime(gain, t + attack); g.setTargetAtTime(0, t + peak, release / 4.2);
    f.linearRampToValueAtTime(cutoff, t + peak * 0.7); f.setTargetAtTime(cutoff * 0.4, t + peak, release * 0.5);
    v.src.stop(stop); v.end = stop + 0.05;
  }

  tone(kind, note, t, gain, pan) {
    const b = base(kind, note), buf = this.bank.instruments[`${kind}${b}`], v = this.spare(this.toneVoices, t);
    if (buf && v) this.launch(v, buf, t, gain, 500 + 6500 * gain, pan, Math.pow(2, (note - b) / 12));
  }

  drum(kind, t, gain, rate, pan) {
    const buf = this.bank.instruments[kind === 'tick' ? 'tick' : kind + (this.beat = this.beat ? 0 : 1)], v = this.spare(this.drumVoices, t);
    if (buf && v && gain > 0.01) this.launch(v, buf, t, gain, 1200 + 12000 * gain, pan, rate);
  }
}
