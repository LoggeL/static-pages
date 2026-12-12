export class Sound {
  constructor() {
    this.muted = false;
    this.last = {};
  }
  enable() {
    if (!this.ctx) {
      try {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return;
        const c = (this.ctx = new C());
        this.bus = c.createGain();
        this.bus.gain.value = this.muted ? 0 : 0.38;
        this.bus.connect(c.destination);
        const buf = (this.buf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate));
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const s = c.createBufferSource(),
          filter = c.createBiquadFilter(),
          gain = (this.water = c.createGain());
        s.buffer = buf;
        s.loop = true;
        filter.type = 'lowpass';
        filter.frequency.value = 890;
        gain.gain.value = 0;
        s.connect(filter);
        filter.connect(gain);
        gain.connect(this.bus);
        s.start();
      } catch {}
    }
    if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  stream(v) {
    if (this.water) this.water.gain.setTargetAtTime(v, this.ctx.currentTime, 0.25);
  }
  quiet(q) {
    this.muted = q;
    if (this.bus) this.bus.gain.setTargetAtTime(q ? 0 : 0.38, this.ctx.currentTime, 0.02);
  }
  note(hz, len = 0.19, vol = 0.16, delay = 0, end = null, type = 'sine') {
    if (this.muted || !this.bus) return;
    const c = this.ctx,
      t = c.currentTime + delay,
      s = c.createOscillator(),
      gain = c.createGain();
    s.type = type;
    s.frequency.value = hz;
    if (end) s.frequency.exponentialRampToValueAtTime(end, t + len);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0002, t + len);
    s.connect(gain);
    gain.connect(this.bus);
    s.start(t);
    s.stop(t + len + 0.01);
  }
  fizz(freq, len, vol) {
    if (this.muted || !this.buf) return;
    const c = this.ctx,
      t = c.currentTime,
      s = c.createBufferSource(),
      gain = c.createGain(),
      filter = c.createBiquadFilter();
    s.buffer = this.buf;
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.frequency.exponentialRampToValueAtTime(190, t + len);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(filter);
    filter.connect(gain);
    gain.connect(this.bus);
    s.start(t);
    s.stop(t + len);
  }
  play(k) {
    if (!this.bus || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this.last[k] ?? -1) < 0.1) return;
    this.last[k] = now;
    const arp = (fs, d = 0.095, v = 0.15) =>
      fs.forEach((f, i) => this.note(f, 0.39, v, i * d, null, 'triangle'));
    switch (k) {
      case 'end':
        arp([392, 494, 587, 784]);
        break;
      case 'won':
        arp([392, 494, 587, 784, 740, 880, 988, 1175], 0.12);
        break;
      case 'lost':
        arp([330, 294, 220, 165], 0.2);
        break;
      case 'cap':
        arp([587, 880, 1175], 0.065, 0.047);
        this.fizz(1420, 0.19, 0.085);
        break;
      case 'level':
        arp([520, 660, 780]);
        break;
      case 'place':
        this.note(174, 0.21, 0.42, 0, 66, 'triangle');
        this.fizz(744, 0.22, 0.33);
        arp([523, 659], 0.07, 0.08);
        break;
      case 'start':
        arp([262, 392, 523], 0.12);
        this.fizz(1200, 0.75, 0.15);
        break;
      case 'gold':
      case 'sell':
        arp([990, 1320], 0.07, 0.07);
        break;
      case 'frost':
        arp([1320, 1568], 0.07, 0.025);
        break;
      case 'boil':
        this.fizz(2800, 0.59, 0.16);
        this.note(212, 0.29, 0.12, 0, 112);
        break;
      case 'gate':
        this.note(185, 0.15, 0.25, 0, 75, 'triangle');
        this.note(270, 0.13, 0.22, 0.075, 120, 'triangle');
        break;
      case 'slap':
        this.fizz(1850, 0.43, 0.38);
        this.note(348, 0.25, 0.3, 0, 65);
        break;
      case 'vortex':
        this.fizz(1220, 1.3, 0.33);
        this.note(195, 0.52, 0.18, 0, 590);
        break;
      case 'leak':
        this.note(132, 0.29, 0.26, 0, 70, 'triangle');
        break;
      case 'no':
        this.note(160, 0.22, 0.28, 0, 110, 'triangle');
        break;
      default:
        this.note(510, 0.11, 0.11, 0, 380);
    }
  }
}
