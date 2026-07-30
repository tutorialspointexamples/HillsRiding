export class AudioBus {
  private ctx: AudioContext | null = null;
  private muted = false;
  private musicMuted = false;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private musicNodes: AudioNode[] = [];
  private started = false;

  setMuted(muted: boolean, musicMuted: boolean): void {
    this.muted = muted;
    this.musicMuted = musicMuted;
    if (this.engineGain) {
      this.engineGain.gain.value = muted ? 0 : 0.04;
    }
    if (musicMuted || muted) this.stopMusic();
  }

  ensure(): void {
    if (this.ctx) return;
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    this.ctx = new AC();
  }

  resume(): void {
    this.ensure();
    void this.ctx?.resume();
  }

  playClick(): void {
    if (this.muted) return;
    this.beep(660, 0.05, 0.08, 'square');
  }

  playCoin(): void {
    if (this.muted) return;
    this.beep(880, 0.06, 0.1, 'sine');
    setTimeout(() => this.beep(1175, 0.08, 0.08, 'sine'), 40);
  }

  playFuel(): void {
    if (this.muted) return;
    this.beep(440, 0.1, 0.1, 'triangle');
  }

  playCrash(): void {
    if (this.muted) return;
    this.ensure();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.3, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.25));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx.createGain();
    g.gain.value = 0.25;
    src.connect(g);
    g.connect(this.ctx.destination);
    src.start(t);
  }

  startEngine(): void {
    if (this.engineOsc) return;
    this.ensure();
    if (!this.ctx) return;
    this.engineOsc = this.ctx.createOscillator();
    this.engineGain = this.ctx.createGain();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 80;
    this.engineGain.gain.value = this.muted ? 0 : 0.035;
    this.engineOsc.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
  }

  updateEngine(speed: number, throttle: number): void {
    if (!this.engineOsc || !this.engineGain) return;
    if (this.muted) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx!.currentTime, 0.05);
      return;
    }
    const freq = 70 + Math.abs(speed) * 120 + throttle * 40;
    this.engineOsc.frequency.setTargetAtTime(freq, this.ctx!.currentTime, 0.05);
    this.engineGain.gain.setTargetAtTime(
      0.02 + throttle * 0.04,
      this.ctx!.currentTime,
      0.05,
    );
  }

  stopEngine(): void {
    try {
      this.engineOsc?.stop();
    } catch {
      /* ignore */
    }
    this.engineOsc = null;
    this.engineGain = null;
  }

  startMusic(): void {
    if (this.muted || this.musicMuted || this.started) return;
    this.ensure();
    if (!this.ctx) return;
    this.started = true;
    const notes = [196, 233, 262, 294, 262, 233];
    let i = 0;
    const play = () => {
      if (this.muted || this.musicMuted || !this.ctx) return;
      this.beep(notes[i % notes.length], 0.35, 0.03, 'triangle');
      i++;
    };
    play();
    const id = window.setInterval(play, 420);
    this.musicNodes.push({ disconnect: () => clearInterval(id) } as unknown as AudioNode);
  }

  stopMusic(): void {
    this.started = false;
    for (const n of this.musicNodes) {
      try {
        (n as unknown as { disconnect: () => void }).disconnect();
      } catch {
        /* ignore */
      }
    }
    this.musicNodes = [];
  }

  private beep(
    freq: number,
    dur: number,
    vol: number,
    type: OscillatorType,
  ): void {
    this.ensure();
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = vol;
    o.connect(g);
    g.connect(this.ctx.destination);
    const t = this.ctx.currentTime;
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
}

export const audioBus = new AudioBus();
