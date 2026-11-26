/**
 * Procedural game audio — soft UI + layered vehicle engine.
 * Mute is applied on a master gain so on/off is always reliable.
 */
import { engineVoiceFor, type EngineVoice } from './engineVoices';

export class AudioBus {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;
  private musicMuted = false;

  // Engine — looping combustion sample (HCR-style), pitched by speed
  private engineRunning = false;
  private engineDucked = false;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineSrc: AudioBufferSourceNode | null = null;
  private engineLoopBufs = new Map<string, AudioBuffer>();
  private engineVoice: EngineVoice = engineVoiceFor('trail_buggy');
  private engineVehicleId = 'trail_buggy';
  private noiseBuf: AudioBuffer | null = null;

  setMuted(muted: boolean, musicMuted = muted): void {
    this.muted = muted;
    this.musicMuted = musicMuted;
    this.applyMasterGain();
    if (muted) {
      this.stopMusic();
      // Keep engine graph alive but silent via master; also zero engine for safety
      if (this.engineGain && this.ctx) {
        this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
      }
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  /** Toggle mute; returns new muted state. */
  toggleMute(): boolean {
    this.resume();
    this.setMuted(!this.muted, !this.muted);
    if (!this.muted) {
      // Soft confirm click when turning sound back on
      this.playClick();
    }
    return this.muted;
  }

  ensure(): void {
    if (this.ctx && this.ctx.state !== 'closed') return;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 1;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
      this.master = null;
    }
  }

  resume(): void {
    this.ensure();
    try {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume().catch(() => {
          /* ignore */
        });
      }
    } catch {
      /* ignore */
    }
  }

  private applyMasterGain(): void {
    if (!this.master || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.03);
  }

  private out(): GainNode {
    this.ensure();
    return this.master!;
  }

  private getNoiseBuffer(): AudioBuffer {
    this.ensure();
    if (this.noiseBuf) return this.noiseBuf;
    const len = this.ctx!.sampleRate * 2;
    const buf = this.ctx!.createBuffer(1, len, this.ctx!.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    return buf;
  }

  /**
   * Seamless engine loop shaped by the vehicle voice
   * (buggy putt, diesel chug, race whine, tractor single-cylinder, …).
   */
  private getEngineLoopBuffer(vehicleId: string): AudioBuffer {
    this.ensure();
    const cached = this.engineLoopBufs.get(vehicleId);
    if (cached) return cached;

    const voice = engineVoiceFor(vehicleId);
    const sr = this.ctx!.sampleRate;
    const pulses = Math.max(1, voice.pulses);
    const pulseHz = Math.max(3, voice.pulseHz);
    const samplesPerPulse = Math.floor(sr / pulseHz);
    const len = samplesPerPulse * pulses;
    const buf = this.ctx!.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    for (let p = 0; p < pulses; p++) {
      const base = p * samplesPerPulse;
      const jitter = Math.floor((Math.sin(p * 2.1 + voice.thumpHz) * 0.03) * samplesPerPulse);
      const start = Math.max(0, Math.min(len - 8, base + jitter));
      const thumpFreq = voice.thumpHz + (p % 2) * voice.thumpHz * 0.08;
      const burstLen = Math.min(samplesPerPulse - 4, Math.floor(sr * voice.burstSec));

      for (let i = 0; i < burstLen; i++) {
        const idx = start + i;
        if (idx >= len) break;
        const env = Math.exp(-i / (sr * (0.008 + voice.burstSec * 0.25)));
        const thump = Math.sin((2 * Math.PI * thumpFreq * i) / sr) * env * 0.55;
        const grit = (Math.sin(i * 17.3 + p) * 2 - 0.3) * env * env * voice.grit;
        const body =
          Math.sin((2 * Math.PI * (thumpFreq * 0.5) * i) / sr) * env * voice.rumble;
        const buzz =
          voice.kind === 'bike' || voice.kind === 'racer'
            ? Math.sin((2 * Math.PI * (thumpFreq * 2.2) * i) / sr) * env * 0.22
            : 0;
        data[idx] += thump + grit + body + buzz;
      }

      for (let i = burstLen; i < samplesPerPulse; i++) {
        const idx = start + i;
        if (idx >= len) break;
        const t = i / samplesPerPulse;
        data[idx] += Math.sin((2 * Math.PI * (voice.thumpHz * 0.25) * i) / sr) * 0.02 * (1 - t);
      }
    }

    let peak = 0.0001;
    for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(data[i]));
    const norm = 0.9 / peak;
    for (let i = 0; i < len; i++) data[i] *= norm;

    this.engineLoopBufs.set(vehicleId, buf);
    return buf;
  }

  /** Soft UI tap — short low click, not a beep. */
  playClick(): void {
    if (this.muted) return;
    this.resume();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter();
    o.type = 'sine';
    o.frequency.value = 420;
    f.type = 'lowpass';
    f.frequency.value = 900;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.045, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(f);
    f.connect(g);
    g.connect(this.out());
    o.start(t);
    o.stop(t + 0.08);
  }

  /** Soft coin chime. */
  playCoin(): void {
    if (this.muted) return;
    this.resume();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const freqs = [523.25, 659.25];
    freqs.forEach((freq, i) => {
      const o = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      const start = t + i * 0.05;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.05, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
      o.connect(g);
      g.connect(this.out());
      o.start(start);
      o.stop(start + 0.2);
    });
  }

  /** Gentle fuel pickup. */
  playFuel(): void {
    if (this.muted) return;
    this.resume();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(330, t + 0.12);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.04, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g);
    g.connect(this.out());
    o.start(t);
    o.stop(t + 0.18);
  }

  /** Muffled impact / crash. */
  playCrash(): void {
    if (this.muted) return;
    this.resume();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, t);
    filter.frequency.exponentialRampToValueAtTime(80, t + 0.25);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.out());
    src.start(t);
    src.stop(t + 0.4);
  }

  /** Punchy nitro ignition burst. */
  playNitroIgnite(): void {
    if (this.muted) return;
    this.resume();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, t);
    filter.frequency.exponentialRampToValueAtTime(1400, t + 0.16);
    filter.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.out());
    src.start(t);
    src.stop(t + 0.26);
  }

  /** Rising turbo whoosh for boost pads. */
  playBoostPad(): void {
    if (this.muted) return;
    this.resume();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(760, t + 0.22);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1600;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    o.connect(f);
    f.connect(g);
    g.connect(this.out());
    o.start(t);
    o.stop(t + 0.28);
  }

  /** Sparkly power-up pickup chime (magnet / shield / nitro). */
  playPowerup(): void {
    if (this.muted) return;
    this.resume();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const freqs = [440, 587.33, 880];
    freqs.forEach((freq, i) => {
      const o = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      o.type = 'triangle';
      o.frequency.value = freq;
      const start = t + i * 0.045;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.07, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);
      o.connect(g);
      g.connect(this.out());
      o.start(start);
      o.stop(start + 0.22);
    });
  }

  /** Energy shatter when Crash Shield absorbs a wreck. */
  playShieldBreak(): void {
    if (this.muted) return;
    this.resume();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(980, t);
    o.frequency.exponentialRampToValueAtTime(220, t + 0.28);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.14, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g);
    g.connect(this.out());
    o.start(t);
    o.stop(t + 0.32);
  }

  /** Crunchy crate smash. */
  playCrateSmash(): void {
    if (this.muted) return;
    this.resume();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer();
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(260, t + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.15, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    src.connect(f);
    f.connect(g);
    g.connect(this.out());
    src.start(t);
    src.stop(t + 0.18);
  }

  /** Rising-pitch stunt chime scaled by current combo level. */
  playStunt(comboLevel = 1): void {
    if (this.muted) return;
    this.resume();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const mult = 1 + Math.min(4, Math.max(0, comboLevel - 1)) * 0.12;
    const notes = [523.25 * mult, 659.25 * mult, 783.99 * mult];
    notes.forEach((freq, i) => {
      const o = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      o.type = 'triangle';
      o.frequency.value = freq;
      const start = t + i * 0.04;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.075, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
      o.connect(g);
      g.connect(this.out());
      o.start(start);
      o.stop(start + 0.24);
    });
  }

  /** Celebratory chord for 250m distance milestones. */
  playMilestone(): void {
    if (this.muted) return;
    this.resume();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const o = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      const start = t + i * 0.055;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
      o.connect(g);
      g.connect(this.out());
      o.start(start);
      o.stop(start + 0.38);
    });
  }

  /**
   * Vehicle engine: looping combustion sample pitched by speed/throttle
   * (hill-climb style “putt-putt” that revs up — not a continuous beep).
   */
  startEngine(vehicleId = 'trail_buggy'): void {
    if (this.engineRunning && this.engineVehicleId === vehicleId) return;
    if (this.engineRunning) this.stopEngine();
    this.resume();
    if (!this.ctx || !this.master) return;

    try {
      this.engineVehicleId = vehicleId;
      this.engineVoice = engineVoiceFor(vehicleId);

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = this.muted ? 0 : this.engineVoice.volume;

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = this.engineVoice.filterBase;
      this.engineFilter.Q.value = this.engineVoice.kind === 'bike' ? 1.1 : 0.7;

      this.engineSrc = this.ctx.createBufferSource();
      this.engineSrc.buffer = this.getEngineLoopBuffer(vehicleId);
      this.engineSrc.loop = true;
      this.engineSrc.playbackRate.value = this.engineVoice.idleRate;

      this.engineSrc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.out());
      this.engineSrc.start();
      this.engineRunning = true;
      this.engineDucked = false;
    } catch {
      this.stopEngine();
    }
  }

  updateEngine(speed: number, throttle: number): void {
    if (!this.engineRunning || !this.ctx || this.ctx.state === 'closed') return;
    if (!this.engineSrc || !this.engineGain || !this.engineFilter) return;

    try {
      const spd = Number.isFinite(speed) ? Math.abs(speed) : 0;
      const thr = Number.isFinite(throttle) ? Math.max(0, Math.min(1, throttle)) : 0;
      const t = this.ctx.currentTime;

      if (this.muted || this.engineDucked) {
        this.engineGain.gain.setTargetAtTime(0, t, 0.04);
        return;
      }

      const voice = this.engineVoice;
      const rate = voice.idleRate + spd * voice.revScale + thr * voice.revScale * 0.45;
      this.engineSrc.playbackRate.setTargetAtTime(
        Math.min(voice.maxRate, Math.max(voice.idleRate * 0.85, rate)),
        t,
        0.08,
      );

      this.engineFilter.frequency.setTargetAtTime(
        voice.filterBase + thr * voice.filterOpen + spd * voice.filterOpen * 0.35,
        t,
        0.1,
      );

      const vol = voice.volume * (0.75 + thr * 0.7 + Math.min(0.45, spd * 0.4));
      this.engineGain.gain.setTargetAtTime(vol, t, 0.08);
    } catch {
      /* never let WebAudio halt the race update loop */
    }
  }

  duckEngine(duck: boolean): void {
    this.engineDucked = duck;
    if (!this.engineGain || !this.ctx || this.ctx.state === 'closed') return;
    try {
      const t = this.ctx.currentTime;
      const vol = duck || this.muted ? 0 : this.engineVoice.volume;
      this.engineGain.gain.setTargetAtTime(vol, t, 0.04);
    } catch {
      /* ignore */
    }
  }

  stopEngine(): void {
    if (!this.engineRunning) return;
    try {
      this.engineSrc?.stop();
    } catch {
      /* ignore */
    }
    this.engineSrc = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.engineRunning = false;
    this.engineDucked = false;
  }

  /** Background music disabled — was too annoying. Kept as no-ops for API compat. */
  startMusic(): void {
    /* intentionally silent */
  }

  stopMusic(): void {
    /* intentionally silent */
  }
}

export const audioBus = new AudioBus();
