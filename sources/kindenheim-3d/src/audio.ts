import type { Camera } from 'three';
import { queryActors, type ActorBody } from './actors';
import type { CameraMode } from './types';
import type { TractorController, TractorInput } from './tractor';
import { resolveAssetUrl } from './url';
import { BoxingAudio, type SparringCue } from './boxingAudio';

// All recordings are local. See public/audio/credits.txt for the sources and edits.
// One source per loop, automation on the audio thread, no sample work in the draw loop.
type Loop = 'idle' | 'cruise' | 'load' | 'power' | 'cab' | 'asphalt' | 'gravel' | 'vineyard' | 'meadow';
type Effect = 'start' | 'gear' | 'latch' | 'horn';
type Voice = { source: AudioBufferSourceNode; gain: GainNode };
type World = {
  paved: (x: number, z: number) => number;
  wall: (x: number, z: number, radius: number) => number;
  ground: (x: number, z: number) => number;
};
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => {
  const v = clamp(x);
  return v * v * (3 - 2 * v);
};

// Keep encoder padding out of the two long MP3 ambience loops. The FLAC
// motor and tyre loops already have phase-matched seams in the files.
function blendAmbience(buffer: AudioBuffer): [number, number] {
  const edge = Math.floor(buffer.sampleRate * 0.1);
  const fade = Math.floor(buffer.sampleRate * 1.2);
  const end = buffer.length - edge - fade;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < fade; i++) {
      const t = (i / (fade - 1)) * Math.PI * 0.5;
      data[edge + i] = data[end + i] * Math.cos(t) + data[edge + i] * Math.sin(t);
    }
  }
  return [edge / buffer.sampleRate, end / buffer.sampleRate];
}

class DrivingMix {
  readonly master: GainNode;
  private readonly compressor: DynamicsCompressorNode;
  private inRing = false;
  private ring?: BoxingAudio;
  private readonly vehicle: GainNode;
  private readonly motor: BiquadFilterNode;
  private readonly direction: StereoPannerNode;
  private readonly perspective: BiquadFilterNode;
  private readonly reflections: GainNode[];
  private readonly trafficPan: StereoPannerNode;
  private traffic?: Voice;
  private readonly neighbours: ActorBody[] = [];
  private readonly loops: Partial<Record<Loop, Voice>> = {};
  private readonly effects: Partial<Record<Effect, AudioBuffer>> = {};
  private horn: Voice | null = null;
  private hornPressed = false;
  private lastHonk = -Infinity;
  private starterPending = true;
  private idleReadyAt = Infinity;
  private fireAt = -Infinity;
  private driving = false;
  private lastGear = '';
  private lastAttachment: boolean | undefined;
  private lastShift = -Infinity;
  private nextUpdate = 0;
  private nextRoadSample = 0;
  private paved = 1;

  constructor(readonly ctx: AudioContext, volume: number) {
    this.master = ctx.createGain();
    this.master.gain.value = volume;
    const compressor = ctx.createDynamicsCompressor();
    this.compressor = compressor;
    compressor.threshold.value = -9;
    compressor.knee.value = 6;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.18;
    compressor.connect(this.master).connect(ctx.destination);

    this.trafficPan = ctx.createStereoPanner();
    this.trafficPan.connect(compressor);
    this.vehicle = ctx.createGain();
    this.motor = ctx.createBiquadFilter();
    this.motor.type = 'lowpass';
    this.motor.Q.value = -3;
    this.motor.frequency.value = 6000;
    this.motor.connect(this.vehicle);
    this.perspective = ctx.createBiquadFilter();
    this.perspective.type = 'lowpass';
    this.perspective.frequency.value = 13500;
    this.perspective.Q.value = -3;
    this.direction = ctx.createStereoPanner();
    this.vehicle.connect(this.perspective).connect(this.direction).connect(compressor);

    // Independent early reflections. No feedback. The nearby walls determine
    // the left/right send levels, an open vineyard gives no reflection.
    this.reflections = [-1, 1].map((side) => {
      const delay = ctx.createDelay(0.1);
      delay.delayTime.value = side < 0 ? 0.024 : 0.037;
      const wall = ctx.createBiquadFilter();
      wall.type = 'lowpass';
      wall.frequency.value = 2800;
      const send = ctx.createGain();
      send.gain.value = 0;
      const pan = ctx.createStereoPanner();
      pan.pan.value = side * 0.86;
      this.perspective.connect(send).connect(delay).connect(wall).connect(pan).connect(compressor);
      return send;
    });

    // A missing file affects only its own voice. Fetch the first audible
    // sounds first and do not wait for ambience to turn the engine over.
    void this.load('start', this.vehicle);
    void this.load('idle', this.motor);
    void this.load('horn', this.vehicle);
    for (const id of ['cruise', 'load', 'power'] as const) void this.load(id, this.motor);
    for (const id of ['gear', 'latch', 'cab', 'asphalt', 'gravel'] as const) void this.load(id, this.vehicle);
    void this.load('vineyard', compressor);
    void this.load('meadow', compressor);
  }

  setSparring(active: boolean): void {
    if (this.inRing === active) return;
    this.inRing = active;
    if (active) {
      this.ring ??= new BoxingAudio(this.ctx, this.compressor);
      this.setHorn(false);
      this.lastHonk = -Infinity;
      this.starterPending = false;
      this.vehicle.gain.setTargetAtTime(0.1, this.ctx.currentTime, 0.12);
    }
    this.ring?.setActive(active);
  }

  playSparring(kind: SparringCue, actor: 'player' | 'jonny'): void {
    if (this.inRing) this.ring?.play(kind, actor);
  }

  private async load(id: Effect | Loop, output: AudioNode): Promise<void> {
    const outdoors = id === 'meadow' || id === 'vineyard';
    const url = resolveAssetUrl('audio/' + id + (outdoors ? '.mp3' : '.flac'));
    try {
      const response = await fetch(url, {
        priority: id === 'start' || id === 'idle' || id === 'horn' ? 'high' : outdoors ? 'low' : 'auto',
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const buffer = await this.ctx.decodeAudioData(await response.arrayBuffer());
      if (id === 'start' || id === 'gear' || id === 'horn' || id === 'latch') {
        this.effects[id] = buffer;
        if (id === 'start' && this.starterPending) {
          this.starterPending = false;
          // If the player starts on the accelerator, use the actual firing
          // transient immediately, skipping the initial starter rotations.
          const offset = this.driving ? 0.79 : 0;
          this.fireAt = this.ctx.currentTime + 1.28 - offset;
          this.play('start', 0.49, 1, offset);
        }
        // A short tap can end before the very first horn decode.
        if (id === 'horn' && (this.hornPressed || this.ctx.currentTime - this.lastHonk < 0.32)) {
          this.soundHorn(!this.hornPressed);
        }
        return;
      }
      const voice = this.voice(buffer, output, true);
      if (outdoors) [voice.source.loopStart, voice.source.loopEnd] = blendAmbience(buffer);
      voice.source.start(0, voice.source.loopStart);
      this.loops[id] = voice;
      if (id === 'idle') this.idleReadyAt = this.ctx.currentTime;
      if (id === 'asphalt') {
        // Use the car tyre take again at its original road speed. Share its
        // buffer and keep a single independent spatial voice for the nearest car.
        this.traffic = this.voice(buffer, this.trafficPan, true);
        this.traffic.source.start(0, 1.05);
      }
    } catch (error) {
      if (id === 'start') this.starterPending = false;
      console.warn('[audio] Recording unavailable:', id, error);
    }
  }

  private voice(buffer: AudioBuffer, output: AudioNode, loop: boolean): Voice {
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(output);
    return { source, gain };
  }

  private mixTraffic(camera: Camera, world: World, cab: boolean): void {
    if (!this.traffic) return;
    const { x, y, z } = camera.position;
    const axes = camera.matrixWorld.elements;
    let gain = 0, pan = 0, rate = 1;
    for (const car of queryActors(x, z, 32, this.neighbours)) {
      if (car.kind !== 'car' || Math.abs(car.speed) < 0.3) continue;
      const dx = car.x - x;
      const dz = car.z - z;
      const distance = Math.max(1, Math.hypot(dx, dz, world.ground(car.x, car.z) - y));
      const level = smooth(Math.abs(car.speed) / 8) * (1 - smooth(distance / 32)) / (1 + distance / 7);
      if (level <= gain) continue;
      gain = level;
      pan = (dx * axes[0] + dz * axes[2]) / distance;
      const receding = car.speed * (dx * Math.sin(car.heading) + dz * Math.cos(car.heading)) / distance;
      rate = (0.88 + 0.025 * Math.abs(car.speed)) * 343 / (343 + receding);
    }
    const t = this.ctx.currentTime;
    this.traffic.gain.gain.setTargetAtTime(gain * (cab ? 0.14 : 0.53), t, 0.16);
    this.trafficPan.pan.setTargetAtTime(pan, t, 0.14);
    this.traffic.source.playbackRate.setTargetAtTime(rate, t, 0.13);
  }

  private play(id: Exclude<Effect, 'horn'>, volume: number, rate = 1, offset = 0): void {
    const buffer = this.effects[id];
    if (!buffer) return;
    const v = this.voice(buffer, this.vehicle, false);
    if (offset > 0) v.gain.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.006);
    else v.gain.gain.value = volume;
    v.source.playbackRate.value = rate;
    v.source.start(0, offset);
  }

  private soundHorn(tap: boolean): void {
    if (!this.effects.horn || this.horn) return;
    const voice = this.voice(this.effects.horn, this.vehicle, true);
    voice.source.playbackRate.value = 0.835;
    voice.gain.gain.setTargetAtTime(1.02, this.ctx.currentTime, 0.009);
    voice.source.start();
    this.horn = voice;
    if (tap) this.releaseHorn();
  }

  private releaseHorn(): void {
    if (!this.horn) return;
    const t = Math.max(this.lastHonk + 0.105, this.ctx.currentTime + 0.025);
    this.horn.gain.gain.setTargetAtTime(0, t, 0.028);
    this.horn.source.stop(t + 0.17);
    this.horn = null;
  }

  setHorn(pressed: boolean): void {
    if (pressed === this.hornPressed) return;
    this.hornPressed = pressed;
    if (pressed) {
      this.lastHonk = this.ctx.currentTime;
      this.soundHorn(false);
    } else this.releaseHorn();
  }

  private mix(id: Loop, gain: number, rate = 1, ease = 0.07): void {
    const v = this.loops[id];
    if (!v) return;
    const t = this.ctx.currentTime;
    v.gain.gain.setTargetAtTime(gain, t, ease);
    if (id !== 'meadow' && id !== 'vineyard') v.source.playbackRate.setTargetAtTime(rate, t, 0.065);
  }

  update(tractor: TractorController, input: TractorInput, mode: CameraMode, camera: Camera, night: number, world: World): void {
    const t = this.ctx.currentTime;
    if (t < this.nextUpdate) return;
    this.nextUpdate = t + 1 / 35;
    const { x, y, z, speedMps, gear, rpm, trailerAttached } = tractor;
    const speed = Math.abs(speedMps);
    const cab = !this.inRing && mode === 'cab';
    const drone = mode === 'drone';
    const dx = x - camera.position.x;
    const dz = z - camera.position.z;
    const distance = Math.hypot(dx, y + 1.45 - camera.position.y, dz);
    const rightX = camera.matrixWorld.elements[0];
    const rightZ = camera.matrixWorld.elements[2];
    const far = drone ? Math.max(0, distance - 6) : 0;
    const pan = cab ? 0 : (dx * rightX + dz * rightZ) / Math.max(distance, 1);
    this.direction.pan.setTargetAtTime(pan * 0.85, t, 0.08);
    const vehicleGain = this.inRing ? 0.1 : cab ? 0.9 : 1 / (1 + 0.082 * far);
    this.vehicle.gain.setTargetAtTime(vehicleGain, t, 0.16);
    const cutoff = this.inRing ? 1450 : cab ? 2700 : 14000 / (1 + 0.022 * far);
    this.perspective.frequency.setTargetAtTime(cutoff, t, 0.12);

    if (t >= this.nextRoadSample) {
      this.nextRoadSample = t + 0.2;
      this.paved = world.paved(x, z);
      this.mixTraffic(camera, world, cab);
      for (let i = 0; i < 2; i++) {
        const d = i ? 5 : -5;
        const top = world.wall(x + d * rightX, z + d * rightZ, 3.8);
        const strength = clamp((top - y - 1.5) / 4);
        this.reflections[i].gain.setTargetAtTime(strength * (cab ? 0.05 : 0.24), t, 0.24);
      }
    }

    if (this.lastAttachment !== undefined && this.lastAttachment !== trailerAttached) {
      this.play('latch', 0.58, trailerAttached ? 0.93 : 0.8);
    }
    this.lastAttachment = trailerAttached;
    if (this.lastGear && this.lastGear !== gear && gear !== 'N' && t - this.lastShift > 0.29) {
      this.lastShift = t;
      this.play('gear', cab ? 0.33 : 0.22, 0.79 + (Number(gear) || 0) * 0.04);
    }
    this.lastGear = gear;
    this.driving = Math.abs(input.throttle) > 0.05 || speed > 0.35;
    // Measure the fallback timeout from the idle sample becoming playable.
    // Time spent waiting for the network should not skip ignition at rest.
    if (speed > 2.5 || t - this.idleReadyAt > (this.driving ? 0.18 : 2.0)) this.starterPending = false;
    if (this.driving && this.fireAt > t) this.fireAt = Math.min(this.fireAt, t + 0.12);
    const ignition = this.starterPending ? 0 : Math.sin(smooth((t - this.fireAt) / 0.5) * Math.PI / 2);
    const upHill = tractor.pitchRad * Math.sign(speedMps);
    const lifting = input.handbrake || input.throttle * speedMps < -0.05;
    const demand = lifting ? 0 : Math.abs(input.throttle) * (0.83 + upHill * 2.8 + (trailerAttached ? 0.14 : 0));
    const load = clamp(demand) * (0.48 + 0.52 * smooth((t - this.lastShift) / 0.23));

    // The four-cylinder fires twice per revolution. Match the measured pulse
    // frequency of each take, not its file duration. Equal-power crossfades
    // move between the governed idle, free-running, loaded and field takes.
    const firing = rpm / 30;
    const mid = smooth((rpm - 970) / 305) * Math.PI / 2;
    const power = smooth((rpm - 1320) / 505) * Math.PI / 2;
    const throttle = (0.16 + 0.76 * load) * Math.PI / 2;
    const level = ignition * (cab ? 0.49 : 1) * (0.35 + load * 0.36 + tractor.rpmNorm * 0.14);
    const body = level * Math.sin(mid) * Math.cos(power);
    this.motor.frequency.setTargetAtTime((cab ? 800 : 3700) + load * (cab ? 750 : 6400), t, 0.12);
    this.mix('idle', level * Math.cos(mid), Math.min(1.58, firing / 26.981));
    this.mix('cruise', body * Math.cos(throttle), Math.min(1.56, firing / 39.438));
    this.mix('load', body * Math.sin(throttle), Math.min(1.51, firing / 42.978));
    this.mix('power', level * Math.sin(power), Math.max(0.74, firing / 54.21));
    this.mix('cab', cab ? ignition * (0.34 + 0.23 * load) : 0, Math.min(1.56, firing / 30.67), 0.13);

    const rolling = Math.sqrt(clamp(speed / 10)) * smooth(speed / 0.65);
    const tyreRate = 0.62 + 0.057 * speed;
    this.mix('asphalt', rolling * Math.sqrt(this.paved) * 0.29, tyreRate, 0.14);
    this.mix('gravel', rolling * Math.sqrt(1 - this.paved) * 0.46, tyreRate, 0.14);
    const ambience = this.inRing ? 0.073 : cab ? 0.023 : drone ? 0.16 : 0.102 - 0.051 * rolling;
    this.mix('vineyard', ambience * Math.sqrt(1 - clamp(night)), 1, 0.55);
    this.mix('meadow', ambience * Math.sqrt(clamp(night)), 1, 0.55);
  }
}

/** User gesture gate. The render loop never waits for a context, network or decoder. */
export class TractorAudio {
  private mix?: DrivingMix;
  private world?: World;
  public muted = false;
  private volume = 0.8;
  private inRing = false;

  constructor() {
    const unlock = () => this.unlock();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('pointerup', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.mix) return;
      if (document.hidden) {
        this.mix.setHorn(false);
        void this.mix.ctx.suspend().catch(() => undefined);
      } else this.unlock();
    });
  }

  private unlock(): void {
    if (!this.world || document.hidden || this.muted) return;
    if (!this.mix) {
      try {
        this.mix = new DrivingMix(new AudioContext(), this.volume);
        this.mix.setSparring(this.inRing);
      } catch {
        return; // Embedded browsers can disable Web Audio.
      }
    }
    const ctx = this.mix.ctx;
    if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
  }

  setSparring(active: boolean, gesture = false): void {
    this.inRing = active;
    // The invitation can open automatically via #jonny. Wait for a user gesture.
    if (active && gesture) this.unlock();
    this.mix?.setSparring(active);
  }

  playSparring(kind: SparringCue, actor: 'player' | 'jonny'): void {
    if (!this.muted && !document.hidden) this.mix?.playSparring(kind, actor);
  }

  setWorld(world: World): void {
    this.world = world;
  }

  updateEngine(tractor: TractorController, input: TractorInput, mode: CameraMode, camera: Camera, night: number): void {
    if (this.mix && this.world && !this.muted) this.mix.update(tractor, input, mode, camera, night, this.world);
  }

  setHorn(pressed: boolean): void {
    if (pressed && (this.muted || this.inRing)) return;
    if (pressed) this.unlock();
    this.mix?.setHorn(pressed);
  }

  setVolume(volume: number): void {
    this.volume = clamp(volume);
    this.setMuted(false);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.mix?.setHorn(false);
    else this.unlock();
    if (this.mix) this.mix.master.gain.setTargetAtTime(muted ? 0 : this.volume, this.mix.ctx.currentTime, 0.027);
  }

  // A short, quiet bell for the tour, separate from the vehicle and its acoustics.
  playCheckpointChime(complete = false): void {
    if (!this.mix || this.muted) return;
    const { ctx, master } = this.mix;
    const notes = complete ? [587.33, 739.99, 880, 1174.66] : [739.99, 1108.73];
    notes.forEach((hz, i) => {
      const start = ctx.currentTime + i * 0.105;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.095, start + 0.007);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.65);
      osc.connect(gain).connect(master);
      osc.start(start);
      osc.stop(start + 0.66);
    });
  }
}
