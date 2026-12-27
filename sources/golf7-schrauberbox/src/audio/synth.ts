/**
 * Procedural WebAudio sounds, no files. Everything is quiet by design and goes through one
 * compressor so overlapping sounds never get harsh.
 */
import { IDLE_RPM, IGNITION_AT, SETTLE_TIME, START_BEAT, START_BEATS, START_FLARE } from '../core/engineRun';
import type { SoundId } from '../core/types';
import { readMute, writeMute } from './prefs';

/** Small feedback noises used by the minigames only. */
export type CueId = 'tick' | 'notch' | 'confirm';

type Stop = () => void;

const MASTER = 0.55;

interface ToneOptions {
  type?: OscillatorType;
  freq: number;
  to?: number;
  at?: number;
  dur: number;
  gain: number;
  attack?: number;
}

interface NoiseOptions {
  at?: number;
  dur: number;
  gain: number;
  filter: BiquadFilterType;
  freq: number;
  to?: number;
  q?: number;
  attack?: number;
}

export class Synth {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noiseBuffer!: AudioBuffer;
  private ignitionAt = 0;
  private idleBuffer: AudioBuffer | null = null;
  private motorLoop: { source: AudioBufferSourceNode; filter: BiquadFilterNode; start: number; rpm: number } | null = null;
  private muted = readMute() ?? false;
  private touched = false;
  /** Loops the game wants to hear; they start as soon as audio is allowed. */
  private readonly wanted = new Set<SoundId>();
  private readonly running = new Map<SoundId, Stop>();
  private readonly lastPlayed = new Map<string, number>();

  constructor() {
    if (typeof window === 'undefined') return;
    const unlock = (): void => {
      this.touched = true;
      this.ensure();
    };
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    });
  }

  private get gestured(): boolean {
    return this.touched || Boolean(navigator.userActivation?.hasBeenActive);
  }

  /** Creates or resumes the context, but never before the first user gesture (autoplay rules). */
  private ensure(): AudioContext | null {
    if (!this.gestured) return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.ratio.value = 6;
      compressor.connect(this.ctx.destination);
      this.out = this.ctx.createGain();
      this.out.gain.value = this.muted ? 0 : MASTER;
      this.out.connect(compressor);
      this.noiseBuffer = this.makeNoise();
    }
    if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume();
    for (const id of this.wanted) this.startLoop(id);
    return this.ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    // Only remember choices the player made; a start-up default must not overwrite them.
    if (this.gestured) writeMute(muted);
    if (this.ctx) this.out.gain.setTargetAtTime(muted ? 0 : MASTER, this.ctx.currentTime, 0.03);
  }

  play(id: SoundId | CueId): void {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = performance.now();
    const since = now - (this.lastPlayed.get(id) ?? -1e9);
    // The engine and a minigame may both report the same event (the wrench click is heard when it
    // happens and again when the task is booked); play it once.
    if (since < (id === 'torqueClick' ? 1600 : 100)) return;
    this.lastPlayed.set(id, now);
    // Ratchet calls in quick succession come from turning by hand: one pawl click each.
    this.voice(id === 'ratchet' && since < 650 ? 'tick' : id);
  }

  /** The same flywheel drives the timing belt, tachometer and engine note. */
  engineSpeed(rpm: number): void {
    if (!this.ctx || !this.motorLoop) return;
    const t = this.ctx.currentTime;
    const { source, filter, start } = this.motorLoop;
    if (t < start || Math.abs(this.motorLoop.rpm - rpm) < 3) return;
    source.playbackRate.cancelScheduledValues(t);
    const rate = Math.min(4.5, Math.max(0.7, rpm / IDLE_RPM));
    source.playbackRate.setTargetAtTime(rate, t, 0.035);
    filter.frequency.setTargetAtTime(1400 + Math.max(0, rate - 1) * 650, t, 0.055);
    this.motorLoop.rpm = rpm;
  }

  loop(id: SoundId, on: boolean): void {
    if (on) {
      this.wanted.add(id);
      if (this.ensure()) this.startLoop(id);
    } else {
      this.wanted.delete(id);
      this.running.get(id)?.();
      this.running.delete(id);
    }
  }

  // ------------------------------------------------------------------ building blocks

  private makeNoise(): AudioBuffer {
    const ctx = this.ctx!;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private envelope(gain: number, start: number, dur: number, attack: number, dest: AudioNode): GainNode {
    const node = this.ctx!.createGain();
    node.gain.setValueAtTime(0.0001, start);
    node.gain.linearRampToValueAtTime(gain, start + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    node.connect(dest);
    return node;
  }

  private tone(o: ToneOptions, dest: AudioNode = this.out): void {
    const ctx = this.ctx!;
    const start = ctx.currentTime + (o.at ?? 0);
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.freq, start);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, start + o.dur);
    osc.connect(this.envelope(o.gain, start, o.dur, o.attack ?? 0.004, dest));
    osc.start(start);
    osc.stop(start + o.dur + 0.02);
  }

  private noise(o: NoiseOptions, dest: AudioNode = this.out): void {
    const ctx = this.ctx!;
    const start = ctx.currentTime + (o.at ?? 0);
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = o.filter;
    filter.frequency.setValueAtTime(o.freq, start);
    if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to, start + o.dur);
    filter.Q.value = o.q ?? 1;
    source.connect(filter);
    filter.connect(this.envelope(o.gain, start, o.dur, o.attack ?? 0.002, dest));
    source.start(start, Math.random());
    source.stop(start + o.dur + 0.02);
  }

  /** A short diesel-like clatter loop: one buffer with a whole number of firing pulses. */
  private idle(): AudioBuffer {
    if (this.idleBuffer) return this.idleBuffer;
    const ctx = this.ctx!;
    const rate = ctx.sampleRate;
    const firing = IDLE_RPM / 30; // two firing pulses per crank revolution
    const pulses = 40;
    const period = Math.round(rate / firing);
    const buffer = ctx.createBuffer(1, period * pulses, rate);
    const data = buffer.getChannelData(0);
    let low = 0;
    for (let p = 0; p < pulses; p++) {
      const strength = 0.75 + Math.random() * 0.25 + (p % 4 === 0 ? 0.12 : 0);
      for (let i = 0; i < period; i++) {
        const t = i / rate;
        const noise = Math.random() * 2 - 1;
        low += (noise - low) * 0.22;
        const knock = low * Math.exp(-t * 320) * 1.4;
        const thump = Math.sin(2 * Math.PI * 62 * t) * Math.exp(-t * 55) * 0.8;
        const rumble = Math.sin(2 * Math.PI * firing * 2 * t) * 0.12 + low * 0.1;
        data[p * period + i] = (knock + thump) * strength * 0.6 + rumble * 0.5;
      }
    }
    this.idleBuffer = buffer;
    return buffer;
  }

  // ------------------------------------------------------------------ one-shots

  private voice(id: SoundId | CueId): void {
    switch (id) {
      case 'click':
        this.tone({ freq: 1500, to: 900, dur: 0.05, gain: 0.08 });
        this.noise({ dur: 0.025, gain: 0.07, filter: 'highpass', freq: 3200 });
        break;
      case 'tick':
        this.noise({ dur: 0.022, gain: 0.13, filter: 'bandpass', freq: 2600, q: 5 });
        break;
      case 'notch':
        this.tone({ freq: 1180, dur: 0.09, gain: 0.09, type: 'triangle' });
        break;
      case 'confirm':
        this.tone({ freq: 660, dur: 0.12, gain: 0.09, type: 'triangle' });
        this.tone({ freq: 990, dur: 0.16, gain: 0.08, type: 'triangle', at: 0.07 });
        break;
      case 'ratchet':
        for (let i = 0; i < 6; i++) {
          this.noise({ at: i * 0.052, dur: 0.028, gain: 0.2 - i * 0.008, filter: 'bandpass', freq: 2300 + (i % 2) * 500, q: 4 });
        }
        break;
      case 'impact':
        for (let i = 0; i < 13; i++) {
          this.noise({ at: i * 0.042, dur: 0.04, gain: 0.22, filter: 'bandpass', freq: 1400, q: 1.4 });
          this.tone({ at: i * 0.042, freq: 150, to: 70, dur: 0.038, gain: 0.14, type: 'square' });
        }
        this.noise({ dur: 0.6, gain: 0.05, filter: 'highpass', freq: 4200 });
        break;
      case 'torqueClick':
        this.noise({ dur: 0.03, gain: 0.42, filter: 'bandpass', freq: 3100, q: 2.5 });
        this.tone({ freq: 2350, dur: 0.09, gain: 0.1, type: 'triangle' });
        this.tone({ freq: 240, to: 120, dur: 0.07, gain: 0.22 });
        this.noise({ at: 0.045, dur: 0.025, gain: 0.18, filter: 'bandpass', freq: 1900, q: 3 });
        break;
      case 'success':
        this.tone({ freq: 659.25, dur: 0.22, gain: 0.11, type: 'triangle', attack: 0.012 });
        this.tone({ freq: 880, dur: 0.34, gain: 0.1, type: 'triangle', at: 0.1, attack: 0.012 });
        this.tone({ freq: 1318.5, dur: 0.3, gain: 0.03, at: 0.1 });
        break;
      case 'error':
        this.tone({ freq: 233, dur: 0.16, gain: 0.12, type: 'triangle', attack: 0.01 });
        this.tone({ freq: 175, dur: 0.26, gain: 0.13, type: 'triangle', at: 0.13, attack: 0.01 });
        break;
      case 'lift':
        this.tone({ freq: 70, to: 96, dur: 1.5, gain: 0.08, type: 'sawtooth', attack: 0.15 });
        this.noise({ dur: 1.5, gain: 0.05, filter: 'lowpass', freq: 480, attack: 0.2 });
        break;
      case 'drain':
        this.noise({ dur: 1.4, gain: 0.07, filter: 'bandpass', freq: 800, to: 520, q: 1.1, attack: 0.1 });
        for (let i = 0; i < 9; i++) this.bloop(0.08 + i * 0.13 + Math.random() * 0.06, 260, this.out);
        break;
      case 'pour':
        this.noise({ dur: 1.2, gain: 0.06, filter: 'bandpass', freq: 1200, to: 1900, q: 1.3, attack: 0.08 });
        for (let i = 0; i < 4; i++) this.bloop(0.1 + i * 0.27, 190, this.out);
        break;
      case 'belt':
        this.noise({ dur: 0.34, gain: 0.2, filter: 'lowpass', freq: 380, to: 1100, attack: 0.09 });
        this.tone({ freq: 120, to: 80, dur: 0.16, gain: 0.1, at: 0.18 });
        break;
      case 'drop':
        this.tone({ freq: 140, to: 48, dur: 0.22, gain: 0.3 });
        this.noise({ dur: 0.09, gain: 0.16, filter: 'lowpass', freq: 900 });
        this.noise({ at: 0.11, dur: 0.05, gain: 0.06, filter: 'bandpass', freq: 2400, q: 3 });
        break;
      case 'engineStart':
        this.engineStart();
        break;
      case 'engineIdle':
        this.idleBurst(1.8, 1);
        break;
    }
  }

  private bloop(at: number, base: number, dest: AudioNode): void {
    const f = base * (0.8 + Math.random() * 0.9);
    this.tone({ at, freq: f, to: f * 1.7, dur: 0.07, gain: 0.05 }, dest);
  }

  private idleBurst(dur: number, startRate: number, at = 0): void {
    const ctx = this.ctx!;
    const start = ctx.currentTime + at;
    const source = ctx.createBufferSource();
    source.buffer = this.idle();
    source.loop = true;
    source.playbackRate.setValueAtTime(startRate, start);
    source.playbackRate.exponentialRampToValueAtTime(1, start + Math.min(dur, 1.1));
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1500;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.34, start + 0.08);
    gain.gain.setValueAtTime(0.34, start + dur - 0.35);
    gain.gain.linearRampToValueAtTime(0.0001, start + dur);
    source.connect(filter).connect(gain).connect(this.out);
    source.start(start);
    source.stop(start + dur + 0.05);
  }

  private engineStart(): void {
    // Starter motor: a whine that labours on every compression stroke, then the engine catches.
    for (let i = 0; i < START_BEATS; i++) {
      this.tone({ at: i * START_BEAT, freq: 190, to: 130, dur: 0.12, gain: 0.07, type: 'sawtooth', attack: 0.02 });
      this.noise({ at: i * START_BEAT, dur: 0.11, gain: 0.09, filter: 'lowpass', freq: 700, attack: 0.02 });
    }
    this.ignitionAt = this.ctx!.currentTime + IGNITION_AT;
  }

  // ------------------------------------------------------------------ loops

  private startLoop(id: SoundId): void {
    if (!this.ctx || this.running.has(id)) return;
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, ctx.currentTime);
    bus.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.15);
    bus.connect(this.out);
    const sources: AudioScheduledSourceNode[] = [];
    let timer = 0;

    const steadyNoise = (filterType: BiquadFilterType, freq: number, q: number, level: number): void => {
      const source = ctx.createBufferSource();
      source.buffer = this.noiseBuffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = level;
      source.connect(filter).connect(gain).connect(bus);
      source.start();
      sources.push(source);
    };

    switch (id) {
      case 'engineIdle': {
        const source = ctx.createBufferSource();
        source.buffer = this.idle();
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 1400;
        const gain = ctx.createGain();
        gain.gain.value = 0.28;
        source.connect(filter).connect(gain).connect(bus);
        // Use the same loop for the initial flare and the idle. The starter
        // is the only sound before ignition, and stopping cancels both phases.
        const start = Math.max(ctx.currentTime, this.ignitionAt);
        if (start > ctx.currentTime) {
          source.playbackRate.setValueAtTime(START_FLARE, start);
          source.playbackRate.exponentialRampToValueAtTime(1, start + SETTLE_TIME);
        }
        this.ignitionAt = 0;
        this.motorLoop = {source, filter, start, rpm: 0};
        source.start(start);
        sources.push(source);
        break;
      }
      case 'lift': {
        for (const [freq, level] of [
          [72, 0.06],
          [145, 0.025],
        ] as const) {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.value = freq;
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 520;
          const gain = ctx.createGain();
          gain.gain.value = level;
          osc.connect(filter).connect(gain).connect(bus);
          osc.start();
          sources.push(osc);
        }
        steadyNoise('lowpass', 420, 0.7, 0.045);
        break;
      }
      case 'drain':
        steadyNoise('bandpass', 760, 1.1, 0.055);
        timer = window.setInterval(() => this.bloop(Math.random() * 0.05, 270, bus), 120);
        break;
      case 'pour':
        steadyNoise('bandpass', 1500, 1.3, 0.05);
        timer = window.setInterval(() => this.bloop(0, 190, bus), 260);
        break;
      default:
        // Everything else loops by repeating the one-shot.
        timer = window.setInterval(() => {
          if (!this.muted) this.voice(id);
        }, 620);
        this.voice(id);
    }

    this.running.set(id, () => {
      if (id === 'engineIdle') this.motorLoop = null;
      window.clearInterval(timer);
      const end = ctx.currentTime;
      bus.gain.cancelScheduledValues(end);
      bus.gain.setValueAtTime(bus.gain.value, end);
      bus.gain.linearRampToValueAtTime(0.0001, end + 0.18);
      for (const s of sources) s.stop(end + 0.2);
      window.setTimeout(() => bus.disconnect(), 300);
    });
  }
}
