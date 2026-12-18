// All sound is made with Web Audio: no files, no music. Master gain 0.5, at most 8 voices at a time.

const MAX_VOICES = 8;

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private voices = 0;
  on = true;

  /** Must be called from a user gesture. */
  wake(): void {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.on ? 0.5 : 0;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setOn(on: boolean): void {
    this.on = on;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.02);
  }

  suspend(): void { if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend(); }
  resume(): void { if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume(); }

  /** Runs `build(now)`, which makes some nodes and returns when they end (in seconds). Skipped when too many voices play. */
  private voice(build: (t: number, out: AudioNode) => number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.on || ctx.state !== 'running' || this.voices >= MAX_VOICES) return;
    this.voices++;
    const end = build(ctx.currentTime, this.master);
    setTimeout(() => { this.voices--; }, Math.max(0, (end - ctx.currentTime) * 1000) + 30);
  }

  private osc(out: AudioNode, type: OscillatorType, f0: number, f1: number, t: number, dur: number, gain: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private burst(out: AudioNode, t: number, dur: number, gain: number, filter: BiquadFilterType, f0: number, f1: number, q = 1): void {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f).connect(g).connect(out);
    s.start(t);
    s.stop(t + dur + 0.02);
  }

  /** A wooden knock. */
  knock(): void {
    this.voice((t, out) => {
      const k = 0.94 + Math.random() * 0.12;
      this.osc(out, 'triangle', 240 * k, 110 * k, t, 0.11, 0.7);
      this.burst(out, t, 0.03, 0.25, 'bandpass', 1800, 1200, 2);
      return t + 0.15;
    });
  }

  /** A wet slap. */
  slap(): void {
    this.voice((t, out) => {
      this.burst(out, t, 0.09, 0.55, 'lowpass', 2400, 500);
      this.osc(out, 'sine', 320, 70, t, 0.16, 0.7);
      return t + 0.2;
    });
  }

  /** The cat lies down: a soft thump and a purr. */
  hold(): void {
    this.voice((t, out) => {
      this.osc(out, 'sine', 120, 48, t, 0.18, 0.8);
      const o = this.ctx!.createOscillator();
      const lp = this.ctx!.createBiquadFilter();
      const g = this.ctx!.createGain();
      const lfo = this.ctx!.createOscillator();
      const lfoGain = this.ctx!.createGain();
      o.type = 'sawtooth';
      o.frequency.value = 58;
      lp.type = 'lowpass';
      lp.frequency.value = 220;
      g.gain.setValueAtTime(0.0001, t + 0.1);
      g.gain.linearRampToValueAtTime(0.22, t + 0.2);
      g.gain.linearRampToValueAtTime(0.0001, t + 0.62);
      lfo.frequency.value = 25;
      lfoGain.gain.value = 0.12;
      lfo.connect(lfoGain).connect(g.gain);
      o.connect(lp).connect(g).connect(out);
      o.start(t + 0.1); lfo.start(t + 0.1);
      o.stop(t + 0.65); lfo.stop(t + 0.65);
      return t + 0.7;
    });
  }

  /** A beaten hand: cloth whoosh. */
  whoosh(): void {
    this.voice((t, out) => { this.burst(out, t, 0.22, 0.35, 'bandpass', 500, 2200, 1.5); return t + 0.26; });
  }

  /** A pieróg is gone: two falling notes. */
  stolen(): void {
    this.voice((t, out) => {
      this.osc(out, 'triangle', 440, 400, t, 0.16, 0.45);
      this.osc(out, 'triangle', 330, 290, t + 0.15, 0.24, 0.45);
      return t + 0.45;
    });
  }

  place(): void { this.voice((t, out) => { this.osc(out, 'sine', 95, 55, t, 0.16, 0.85); return t + 0.2; }); }
  swish(): void { this.voice((t, out) => { this.burst(out, t, 0.18, 0.28, 'highpass', 900, 3000, 0.8); return t + 0.22; }); }
  /** A quiet tick of a clock. */
  tick(): void { this.voice((t, out) => { this.osc(out, 'square', 1300, 1000, t, 0.025, 0.07); return t + 0.05; }); }

  /** The first star: a bell with five partials and a long tail. */
  bell(): void {
    this.voice((t, out) => {
      [1, 2, 2.76, 4.07, 5.4].forEach((m, i) => this.osc(out, 'sine', 330 * m, 330 * m * 0.998, t, 3.2 - i * 0.4, 0.3 / (i + 1)));
      return t + 3.4;
    });
  }

  /** The plate spins and settles: clicks which come further and further apart. */
  lost(): void {
    this.voice((t, out) => {
      let at = t;
      let gap = 0.045;
      for (let i = 0; i < 14; i++) {
        this.osc(out, 'triangle', 1500 - i * 40, 900, at, 0.03, 0.35);
        at += gap;
        gap *= 1.17;
      }
      return at + 0.1;
    });
  }
}
