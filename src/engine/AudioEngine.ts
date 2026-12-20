/**
 * Soothing Convolver-Reverbed Procedural Ambient & SFX Engine.
 * Zero external audio assets required; gently adapts to game intensity.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private reverb: ConvolverNode | null = null;
  private muted = false;
  private padTimer: number | null = null;
  private pianoTimer: number | null = null;
  private chordIdx = 0;

  private readonly chords = [
    [48, 55, 59, 62, 64],
    [45, 52, 55, 59, 60],
    [41, 48, 52, 55, 57],
    [43, 50, 55, 57, 59]
  ];
  private readonly notes = [72, 74, 76, 79, 81, 84, 86];

  init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.7;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 4200;
    this.master.connect(lp);
    lp.connect(this.ctx.destination);

    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 2.6);
    const ir = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5);
    }
    this.reverb = this.ctx.createConvolver();
    this.reverb.buffer = ir;
    const revG = this.ctx.createGain();
    revG.gain.value = 0.55;
    this.reverb.connect(revG);
    revG.connect(this.master);
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.7, this.ctx.currentTime, 0.08);
    }
    return this.muted;
  }

  private freq(m: number): number {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  playFelt(midi: number, vol = 0.05, dur = 2.0): void {
    if (this.muted || !this.ctx || !this.master || !this.reverb) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = this.freq(midi);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
    osc.connect(g);
    g.connect(this.reverb);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  playPickup(combo = 0): void {
    const scale = [72, 74, 76, 79, 81, 84, 86, 88];
    const m = scale[combo % scale.length];
    this.playFelt(m, 0.055, 0.8);
    this.playFelt(m + 12, 0.02, 0.45);
  }

  playJump(): void { this.playFelt(64, 0.04, 0.25); }
  playCrash(): void { this.playFelt(48, 0.075, 0.65); }

  startAmbient(isPlaying: () => boolean): void {
    this.stopAmbient();
    const padTick = () => {
      if (isPlaying() && !this.muted && this.ctx && this.master && this.reverb) {
        const chord = this.chords[this.chordIdx++ % this.chords.length];
        const t = this.ctx.currentTime;
        chord.forEach((m, idx) => {
          const osc = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          osc.type = 'sine';
          osc.frequency.value = this.freq(m);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.034 : 0.02, t + 1.5);
          g.gain.exponentialRampToValueAtTime(0.0004, t + 5.2);
          osc.connect(g);
          g.connect(this.reverb!);
          g.connect(this.master!);
          osc.start(t);
          osc.stop(t + 5.3);
        });
      }
      this.padTimer = window.setTimeout(padTick, 4600);
    };
    const pianoTick = () => {
      if (isPlaying() && Math.random() < 0.72) {
        this.playFelt(this.notes[Math.floor(Math.random() * this.notes.length)], 0.036, 2.0);
      }
      this.pianoTimer = window.setTimeout(pianoTick, 1450 + Math.random() * 1100);
    };
    padTick();
    pianoTick();
  }

  stopAmbient(): void {
    if (this.padTimer !== null) clearTimeout(this.padTimer);
    if (this.pianoTimer !== null) clearTimeout(this.pianoTimer);
    this.padTimer = this.pianoTimer = null;
  }
}
