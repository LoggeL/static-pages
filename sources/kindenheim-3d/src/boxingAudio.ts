import { resolveAssetUrl } from './url';

export type SparringCue = 'jab' | 'cross' | 'point' | 'block' | 'bell' | 'miss';

// One small mono recording bank. Durations are in seconds, independent of
// the browser's decode sample rate. The bell is followed by 8 padded cuts.
const BELL = 1.76;
const CUT = 0.24;

export class BoxingAudio {
  private bank?: AudioBuffer;
  private readonly bus: GainNode;
  private lastPoint = -Infinity;
  private point = 0;
  private guard = 0;
  private swing = 0;

  constructor(private readonly ctx: AudioContext, output: AudioNode) {
    this.bus = ctx.createGain();
    this.bus.connect(output);
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const response = await fetch(resolveAssetUrl('audio/ring-hof.flac'), { priority: 'high' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      this.bank = await this.ctx.decodeAudioData(await response.arrayBuffer());
    } catch (error) {
      console.warn('[audio] Sparring sounds unavailable', error);
    }
  }

  setActive(active: boolean): void {
    this.bus.gain.setTargetAtTime(active ? 1 : 0, this.ctx.currentTime, 0.025);
  }

  play(kind: SparringCue, actor: 'player' | 'jonny'): void {
    const bank = this.bank;
    if (!bank) return; // Never replay old events when a download finishes.
    const now = this.ctx.currentTime;
    const side = actor === 'player' ? -1 : 1;
    const pitch = (actor === 'player' ? 1 : 0.94) * (0.95 + 0.10 * Math.random());
    const clip = (index: number, gain: number, rate: number, pan: number, delay = 0) => {
      const source = this.ctx.createBufferSource();
      source.buffer = bank;
      source.playbackRate.value = rate;
      const volume = this.ctx.createGain();
      volume.gain.value = gain;
      const position = this.ctx.createStereoPanner();
      position.pan.value = pan;
      source.connect(volume).connect(position).connect(this.bus);
      const offset = index < 0 ? 0 : BELL + index * CUT;
      source.start(now + delay, offset, index < 0 ? BELL : CUT);
    };
    switch (kind) {
      case 'bell':
        // Separate the end signal from the glove contact on a winning point.
        clip(-1, 0.37, 0.92, 0, now - this.lastPoint < 0.12 ? 0.18 : 0);
        break;
      case 'point':
        this.lastPoint = now;
        clip(this.point++ % 3, 0.89, pitch, -side * 0.25);
        break;
      case 'block':
        // The block event identifies the defender, unlike a scoring event.
        clip(3 + this.guard++ % 2, 0.56, pitch, side * 0.26);
        break;
      case 'jab':
      case 'cross':
        // The glove arrives after 160 / 320 ms. Offset the air movement to match.
        if (kind === 'jab') clip(5 + this.swing++ % 2, 0.21, 1.03 * pitch, side * 0.28, 0.055);
        else clip(7, 0.31, 0.79 * pitch, side * 0.28, 0.14);
        break;
      case 'miss':
        clip(5 + this.swing++ % 2, 0.13, 0.68 * pitch, -side * 0.17);
        break;
    }
  }
}
