// Procedural Web Audio API sound synthesizer for One Shot: Vector Recall

class SoundEngine {
  private ctx: AudioContext | null = null;
  public volume = 0.55;
  public music = 0.2;
  private gain?: GainNode;
  private output(ctx: AudioContext) {
    if (!this.gain) {
      this.gain = ctx.createGain();
      this.gain.connect(ctx.destination);
    }
    this.gain.gain.value = this.volume;
    return this.gain;
  }
  public unlock() {
    this.getContext();
  }
  public beat(tick: number, world: number, show: boolean, frozen: boolean) {
    const ctx = this.getContext();
    if (!ctx || !this.music) return;
    const notes = show ? [0, 7, 3, 7, 1, 7, 3, 10] : [0, 0, 7, 0, 3, 0, 2, -2];
    const freq = [55, 62, 49, 66, 58, 73][world] * 2 ** (notes[tick % 8] / 12);
    const o = ctx.createOscillator(),
      gain = ctx.createGain(),
      now = ctx.currentTime;
    o.frequency.value = frozen ? freq * 0.5 : tick % 4 === 2 ? freq * 4 : freq;
    o.type = show ? "triangle" : "sine";
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(
      this.music * (tick % 2 ? 0.09 : 0.23),
      now + 0.05,
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (frozen ? 1.8 : 0.58));
    o.connect(gain);
    gain.connect(ctx.destination);
    o.start();
    o.stop(now + 2);
  }
  public muted: boolean = false;

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playShoot(gun = 0) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Punchy kinetic discharge + high-tech railgun whine
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(520 + gun * 90, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.22);

    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(this.output(ctx));
    osc.start(now);
    osc.stop(now + 0.25);

    // High metallic ring
    const ring = ctx.createOscillator();
    const ringGain = ctx.createGain();
    ring.type = "triangle";
    ring.frequency.setValueAtTime(1480, now);
    ring.frequency.exponentialRampToValueAtTime(620, now + 0.15);
    ringGain.gain.setValueAtTime(0.12, now);
    ringGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    ring.connect(ringGain);
    ringGain.connect(this.output(ctx));
    ring.start(now);
    ring.stop(now + 0.17);
  }

  public playRedirect() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.11);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(this.output(ctx));
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playTimeStop() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Deep sub-bass pitch drop + crystalline shimmer for Chrono Freeze
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.28);

    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gain);
    gain.connect(this.output(ctx));
    osc.start(now);
    osc.stop(now + 0.31);
  }

  public playTimeResume() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.output(ctx));
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playReverse() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Magnetic polarity inversion sweep
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = "triangle";
    osc2.type = "sine";
    osc1.frequency.setValueAtTime(220, now);
    osc1.frequency.exponentialRampToValueAtTime(760, now + 0.22);

    osc2.frequency.setValueAtTime(330, now);
    osc2.frequency.exponentialRampToValueAtTime(1140, now + 0.22);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.output(ctx));

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.26);
    osc2.stop(now + 0.26);
  }

  public playReload() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Crisp mechanical two-stage bolt lock + chamber chime
    const click1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    click1.type = "square";
    click1.frequency.setValueAtTime(440, now);
    click1.frequency.setValueAtTime(880, now + 0.05);
    gain1.gain.setValueAtTime(0.16, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    click1.connect(gain1);
    gain1.connect(this.output(ctx));
    click1.start(now);
    click1.stop(now + 0.13);

    const chime = ctx.createOscillator();
    const gain2 = ctx.createGain();
    chime.type = "sine";
    chime.frequency.setValueAtTime(1320, now + 0.06);
    chime.frequency.exponentialRampToValueAtTime(1760, now + 0.18);
    gain2.gain.setValueAtTime(0.14, now + 0.06);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    chime.connect(gain2);
    gain2.connect(this.output(ctx));
    chime.start(now + 0.06);
    chime.stop(now + 0.21);
  }

  public playHitTarget(combo: number = 1) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const baseFreq = 320 + Math.min(combo, 8) * 75;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.5, now + 0.16);

    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.output(ctx));
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playRicochet(world = 0) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1600 + world * 210, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.14);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(this.output(ctx));
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playExplosion() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.42);

    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    osc.connect(gain);
    gain.connect(this.output(ctx));
    osc.start(now);
    osc.stop(now + 0.46);
  }

  public playVictory() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      const t = now + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain);
      gain.connect(this.output(ctx));
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }
}

export const sound = new SoundEngine();
