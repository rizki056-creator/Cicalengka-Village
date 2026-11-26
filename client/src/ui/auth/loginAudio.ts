import { LOGIN_CONFIG } from '../../config/loginConfig';

const AUDIO_MUTED_KEY = 'cicalengka_login_audio_muted';

// Tangga nada pentatonis hangat terinspirasi gamelan/kecapi Sunda (Hz)
const PENTATONIC_FREQS = [293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
const MELODY_PATTERN = [0, 2, 4, 3, 2, 5, 4, 2, 1, 3, 2, 0];

export function loadSavedAudioMuted(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return LOGIN_CONFIG.audio.defaultMuted;
    }
    const raw = window.localStorage.getItem(AUDIO_MUTED_KEY);
    if (raw === 'false') return false;
    if (raw === 'true') return true;
  } catch {
    // Abaikan kegagalan storage
  }
  return LOGIN_CONFIG.audio.defaultMuted;
}

export function saveAudioMuted(muted: boolean): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(AUDIO_MUTED_KEY, muted ? 'true' : 'false');
    }
  } catch {
    // Abaikan kegagalan storage
  }
}

/**
 * Pengendali audio prosedural Web Audio API untuk layar masuk.
 * Tidak bergantung file audio eksternal (bebas 404) dan default dalam kondisi bisu.
 */
export class LoginAudioController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private padOsc1: OscillatorNode | null = null;
  private padOsc2: OscillatorNode | null = null;
  private noteTimer: number | null = null;
  private stepIdx = 0;
  private muted = true;
  private disposed = false;

  private ensureContext(): AudioContext | null {
    if (this.disposed || typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.masterGain = master;
      return ctx;
    } catch {
      return null;
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    saveAudioMuted(muted);
    if (muted) {
      this.stopAmbient();
      return;
    }
    if (LOGIN_CONFIG.audio.ambientBgmEnabled) {
      this.startAmbient();
    }
  }

  public startAmbient(): void {
    if (this.disposed || this.muted || !LOGIN_CONFIG.audio.ambientBgmEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const targetVol = Math.max(0.02, Math.min(0.4, LOGIN_CONFIG.audio.bgmVolume * 0.45));
    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(targetVol, now, 0.35);

    if (!this.padOsc1) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now);

      const padGain = ctx.createGain();
      padGain.gain.setValueAtTime(0.18, now);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(146.83, now); // D3 hangat

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(220.0, now); // A3

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(padGain);
      padGain.connect(this.masterGain);

      osc1.start();
      osc2.start();
      this.padOsc1 = osc1;
      this.padOsc2 = osc2;
    }

    if (this.noteTimer === null && typeof window !== 'undefined') {
      this.schedulePluck();
      this.noteTimer = window.setInterval(() => {
        this.schedulePluck();
      }, 950);
    }
  }

  private schedulePluck(): void {
    if (this.disposed || this.muted || !this.ctx || !this.masterGain) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const noteIndex = MELODY_PATTERN[this.stepIdx % MELODY_PATTERN.length];
    this.stepIdx++;
    const freq = PENTATONIC_FREQS[noteIndex] ?? 392;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.24, now + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0008, now + 1.25);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.3);
  }

  public playClick(): void {
    if (this.disposed || this.muted || !LOGIN_CONFIG.audio.clickSfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.06);

    const vol = Math.max(0.02, Math.min(0.25, LOGIN_CONFIG.audio.sfxVolume * 0.35));
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public stopAmbient(): void {
    if (this.noteTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.noteTimer);
      this.noteTimer = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.12);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.stopAmbient();
    try {
      this.padOsc1?.stop();
      this.padOsc2?.stop();
    } catch {
      // Abaikan jika sudah berhenti
    }
    this.padOsc1 = null;
    this.padOsc2 = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
