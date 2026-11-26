import type { CutsceneAudioCueId } from './cutsceneTypes';

const MUTE_STORAGE_KEY = 'cicalengka_cutscene_audio_muted';

// Warm Sundanese pelog-inspired cinematic notes (Hz)
const INTRO_NOTES = [293.66, 329.63, 440.0, 493.88, 587.33, 659.25];

/**
 * Self-contained Web Audio procedural synthesizer for Cicalengka's opening & arrival cutscenes.
 * Synthesizes warm acoustic chimes, train horn, rail rumble, and station chime cleanly with zero external audio assets.
 */
export class CutsceneAudioController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private padTimerId: number | null = null;
  private stepIdx = 0;
  private muted: boolean;
  private running = false;

  constructor(defaultMuted = false) {
    let savedMuted: boolean | null = null;
    try {
      const raw = window.localStorage.getItem(MUTE_STORAGE_KEY);
      if (raw === '1') savedMuted = true;
      else if (raw === '0') savedMuted = false;
    } catch {
      savedMuted = null;
    }
    this.muted = savedMuted ?? defaultMuted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.24, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  startAmbientBed(): void {
    this.running = true;
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (this.padTimerId !== null) return;
    this.playSoftChord(0);
    this.padTimerId = window.setInterval(() => {
      if (!this.running || this.muted) return;
      this.stepIdx = (this.stepIdx + 1) % INTRO_NOTES.length;
      this.playSoftChord(this.stepIdx);
    }, 2400);
  }

  setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, nextMuted ? '1' : '0');
    } catch {
      // Ignore storage quota errors
    }
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(nextMuted ? 0 : 0.24, this.ctx.currentTime, 0.08);
    }
    if (!nextMuted && this.running) {
      this.startAmbientBed();
    }
  }

  triggerCue(cue: CutsceneAudioCueId): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    if (cue === 'train_horn') {
      // Two-tone Indonesian diesel-electric commuter horn (approx. F#4 + A#4)
      [370, 466.16].forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(920, now);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.11, now + 0.14);
        gain.gain.setValueAtTime(0.1, now + 0.85);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(now);
        osc.stop(now + 1.5);
      });
      return;
    }

    if (cue === 'rail_rumble') {
      // Gentle rhythmic track joint clack (ta-tum ... ta-tum)
      [0, 0.22, 0.9, 1.12].forEach((offset) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(92, now + offset);
        osc.frequency.exponentialRampToValueAtTime(48, now + offset + 0.11);
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.18, now + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.16);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(now + offset);
        osc.stop(now + offset + 0.18);
      });
      return;
    }

    if (cue === 'door_chime') {
      // Warm station platform announcement 3-note chime
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        const start = now + idx * 0.16;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.12, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(start);
        osc.stop(start + 0.58);
      });
      return;
    }

    if (cue === 'town_ambience' || cue === 'evening_chime') {
      const notes = cue === 'evening_chime' ? [392, 493.88, 587.33] : [329.63, 440, 523.25];
      notes.forEach((freq, idx) => {
        const start = now + idx * 0.28;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.08, start + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.2);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(start);
        osc.stop(start + 1.25);
      });
      return;
    }

    if (cue === 'title_chord') {
      [293.66, 369.99, 440.0, 587.33].forEach((freq, idx) => {
        const start = now + idx * 0.06;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.11, start + 0.12);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 2.6);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(start);
        osc.stop(start + 2.65);
      });
    }
  }

  private playSoftChord(idx: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    const base = INTRO_NOTES[idx % INTRO_NOTES.length];
    [base, base * 1.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(i === 0 ? 0.055 : 0.025, now + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 2.6);
    });
  }

  dispose(): void {
    this.running = false;
    if (this.padTimerId !== null) {
      window.clearInterval(this.padTimerId);
      this.padTimerId = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
