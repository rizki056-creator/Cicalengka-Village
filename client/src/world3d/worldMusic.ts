import type { ZoneId } from '../types/game';

export type WorldMusicThemeMode = 'auto' | 'priangan' | 'kota' | 'semangat';
export type ResolvedMusicTrackId = 'priangan' | 'kota' | 'semangat';

const MUSIC_ENABLED_KEY = 'cicalengka_world_music_enabled';
const MUSIC_VOLUME_KEY = 'cicalengka_world_music_volume';
const MUSIC_THEME_KEY = 'cicalengka_world_music_theme';

export const DEFAULT_WORLD_MUSIC_VOLUME = 0.55;

export const WORLD_MUSIC_THEME_OPTIONS: {
  value: WorldMusicThemeMode;
  label: string;
  desc: string;
}[] = [
  {
    value: 'auto',
    label: 'Otomatis',
    desc: 'Menyesuaikan zona kota, bangunan, atau perjalanan',
  },
  {
    value: 'priangan',
    label: 'Alunan Priangan',
    desc: 'Petikan kecapi & suling Sunda yang sejuk dan damai',
  },
  {
    value: 'kota',
    label: 'Senandung Kota',
    desc: 'Lo-fi piano elektrik hangat khas sore perkotaan',
  },
  {
    value: 'semangat',
    label: 'Semangat Pagi',
    desc: 'Irama akustik ceria untuk berkendara & bekerja',
  },
];

export const WORLD_MUSIC_TRACK_NAMES: Record<ResolvedMusicTrackId, string> = {
  priangan: 'Alunan Priangan',
  kota: 'Senandung Kota',
  semangat: 'Semangat Pagi',
};

export function clampWorldMusicVolume(val: number): number {
  if (!Number.isFinite(val)) return DEFAULT_WORLD_MUSIC_VOLUME;
  return Math.max(0, Math.min(1, Math.round(val * 100) / 100));
}

export function loadWorldMusicEnabled(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return true;
    const raw = window.localStorage.getItem(MUSIC_ENABLED_KEY);
    if (raw === '0' || raw === 'false') return false;
    if (raw === '1' || raw === 'true') return true;
  } catch {
    // Abaikan kegagalan storage
  }
  return true;
}

export function saveWorldMusicEnabled(enabled: boolean): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(MUSIC_ENABLED_KEY, enabled ? '1' : '0');
    }
  } catch {
    // Abaikan kegagalan storage
  }
}

export function loadWorldMusicVolume(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return DEFAULT_WORLD_MUSIC_VOLUME;
    }
    const raw = window.localStorage.getItem(MUSIC_VOLUME_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) return clampWorldMusicVolume(parsed);
    }
  } catch {
    // Abaikan kegagalan storage
  }
  return DEFAULT_WORLD_MUSIC_VOLUME;
}

export function saveWorldMusicVolume(volume: number): void {
  const clamped = clampWorldMusicVolume(volume);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(MUSIC_VOLUME_KEY, String(clamped));
    }
  } catch {
    // Abaikan kegagalan storage
  }
}

export function loadWorldMusicTheme(): WorldMusicThemeMode {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'auto';
    const raw = window.localStorage.getItem(MUSIC_THEME_KEY);
    if (raw === 'auto' || raw === 'priangan' || raw === 'kota' || raw === 'semangat') {
      return raw;
    }
  } catch {
    // Abaikan kegagalan storage
  }
  return 'auto';
}

export function saveWorldMusicTheme(theme: WorldMusicThemeMode): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(MUSIC_THEME_KEY, theme);
    }
  } catch {
    // Abaikan kegagalan storage
  }
}

export function resolveWorldMusicTrack(
  themeMode: WorldMusicThemeMode,
  zone: ZoneId,
  isDriving: boolean,
  isInBuilding: boolean
): ResolvedMusicTrackId {
  if (themeMode !== 'auto') return themeMode;
  if (isDriving) return 'semangat';
  if (zone === 'bandung' || isInBuilding) return 'kota';
  return 'priangan';
}

interface TrackArrangement {
  stepMs: number;
  chords: readonly (readonly number[])[];
  bassRoots: readonly number[];
  // Indeks nada di chord/melodyScale (null = jeda)
  pluckPattern: readonly (number | null)[];
  melodyScale: readonly number[];
  melodySteps: readonly (number | null)[];
  percPattern: readonly ('low' | 'tick' | null)[];
}

// 1. Alunan Priangan: Tangga nada D Mayor / Pentatonis Sunda yang hangat & damai (~84 BPM)
const PRIANGAN_TRACK: TrackArrangement = {
  stepMs: 355,
  // Dmaj7, Bm7, Gmaj7, A6
  chords: [
    [293.66, 369.99, 440.0, 554.37],
    [246.94, 293.66, 369.99, 440.0],
    [196.0, 246.94, 293.66, 369.99],
    [220.0, 277.18, 329.63, 369.99],
  ],
  bassRoots: [146.83, 123.47, 98.0, 110.0],
  // 16 step per siklus 2 bar
  pluckPattern: [0, 2, 4, 3, 5, 4, 2, 1, 0, 3, 4, 6, 5, 4, 2, null],
  // D4, E4, F#4, A4, B4, D5, E5, F#5, A5
  melodyScale: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0],
  // Suling lembut masuk bertahap di beberapa ketukan
  melodySteps: [
    5, null, null, 6, 7, null, 5, null,
    null, null, 4, null, 3, 4, 2, null,
    5, null, 4, null, 3, null, null, 2,
    1, null, 2, null, 3, null, null, null,
  ],
  percPattern: [
    'low', null, null, 'tick', null, null, 'low', null,
    'tick', null, 'low', null, 'tick', null, null, 'tick',
  ],
};

// 2. Senandung Kota: Lo-Fi Rhodes & Kalimba hangat (~78 BPM)
const KOTA_TRACK: TrackArrangement = {
  stepMs: 385,
  // Cmaj9, Am9, Fmaj9, G13
  chords: [
    [261.63, 329.63, 392.0, 493.88, 587.33],
    [220.0, 261.63, 329.63, 392.0, 493.88],
    [174.61, 220.0, 261.63, 329.63, 392.0],
    [196.0, 246.94, 293.66, 329.63, 440.0],
  ],
  bassRoots: [130.81, 110.0, 87.31, 98.0],
  pluckPattern: [0, 3, 2, 4, 5, 4, 3, null, 1, 2, 4, 5, 3, 2, 0, null],
  // C4, D4, E4, G4, A4, C5, D5, E5, G5
  melodyScale: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99],
  melodySteps: [
    7, null, 6, null, 5, null, 4, null,
    null, 3, 4, null, 5, null, null, null,
    6, null, 5, null, 4, 3, 2, null,
    null, 2, 3, null, 4, null, 5, null,
  ],
  percPattern: [
    'low', null, 'tick', null, 'low', null, 'tick', 'tick',
    'low', null, 'tick', null, 'low', 'tick', null, 'tick',
  ],
};

// 3. Semangat Pagi: Irama akustik ceria (~102 BPM)
const SEMANGAT_TRACK: TrackArrangement = {
  stepMs: 294,
  // G, D, Em, C
  chords: [
    [196.0, 246.94, 293.66, 392.0],
    [220.0, 293.66, 369.99, 440.0],
    [164.81, 246.94, 329.63, 392.0],
    [196.0, 261.63, 329.63, 392.0],
  ],
  bassRoots: [98.0, 146.83, 164.81, 130.81],
  pluckPattern: [0, 2, 4, 2, 5, 4, 3, 2, 1, 3, 5, 3, 6, 5, 4, 2],
  // G4, A4, B4, D5, E5, G5, A5, B5
  melodyScale: [392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 880.0, 987.77],
  melodySteps: [
    0, null, 2, 3, 4, null, 3, null,
    5, null, 4, 3, 2, null, 1, null,
    0, null, 1, 2, 3, null, 4, null,
    5, null, 3, null, 2, null, null, null,
  ],
  percPattern: [
    'low', null, 'tick', null, 'low', 'tick', 'low', null,
    'low', null, 'tick', null, 'low', null, 'tick', 'tick',
  ],
};

const TRACKS: Record<ResolvedMusicTrackId, TrackArrangement> = {
  priangan: PRIANGAN_TRACK,
  kota: KOTA_TRACK,
  semangat: SEMANGAT_TRACK,
};

/**
 * Mesin alunan musik latar prosedural Web Audio API untuk dunia 3D Cicalengka.
 * Tanpa file MP3/OGG eksternal (bebas 404), aman terhadap kebijakan autoplay browser,
 * dan mendukung perpindahan tema otomatis maupun manual.
 */
export class WorldMusicController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private stepTimer: number | null = null;
  private currentTrack: ResolvedMusicTrackId = 'priangan';
  private enabled = true;
  private paused = false;
  private ducked = false;
  private volume = DEFAULT_WORLD_MUSIC_VOLUME;
  private stepIdx = 0;
  private disposed = false;
  private unlockBound = false;

  private readonly handleUnlockGesture = (): void => {
    if (this.disposed) return;
    if (this.enabled && !this.paused) {
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().then(() => {
          this.syncPlaybackState();
        }).catch(() => {});
      } else {
        this.syncPlaybackState();
      }
    }
  };

  private readonly handleVisibilityChange = (): void => {
    if (this.disposed) return;
    if (typeof document !== 'undefined' && document.hidden) {
      this.stopLoop();
      this.applyMasterGain(0.0001, 0.08);
    } else {
      this.syncPlaybackState();
    }
  };

  constructor() {
    if (typeof window !== 'undefined') {
      this.bindUnlockListeners();
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private bindUnlockListeners(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    window.addEventListener('pointerdown', this.handleUnlockGesture, { passive: true });
    window.addEventListener('keydown', this.handleUnlockGesture, { passive: true });
    window.addEventListener('touchstart', this.handleUnlockGesture, { passive: true });
  }

  private unbindUnlockListeners(): void {
    if (!this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = false;
    window.removeEventListener('pointerdown', this.handleUnlockGesture);
    window.removeEventListener('keydown', this.handleUnlockGesture);
    window.removeEventListener('touchstart', this.handleUnlockGesture);
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed || typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      const ctx = new AudioCtx();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-16, ctx.currentTime);
      comp.knee.setValueAtTime(18, ctx.currentTime);
      comp.ratio.setValueAtTime(3.5, ctx.currentTime);
      comp.attack.setValueAtTime(0.015, ctx.currentTime);
      comp.release.setValueAtTime(0.22, ctx.currentTime);

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.connect(comp);
      comp.connect(ctx.destination);

      this.ctx = ctx;
      this.compressor = comp;
      this.masterGain = master;
      return ctx;
    } catch {
      return null;
    }
  }

  private computeTargetGain(): number {
    if (!this.enabled || this.paused) return 0.0001;
    if (typeof document !== 'undefined' && document.hidden) return 0.0001;
    // Level nyaman (maks ~0.24) agar tidak menenggelamkan suara kendaraan/SFX
    const base = Math.max(0, Math.min(1, this.volume)) * 0.24;
    if (base <= 0.001) return 0.0001;
    return this.ducked ? Math.max(0.008, base * 0.28) : base;
  }

  private applyMasterGain(target: number, tau = 0.28): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(Math.max(0.0001, target), now, tau);
  }

  public setState(opts: {
    enabled: boolean;
    volume: number;
    track: ResolvedMusicTrackId;
    paused?: boolean;
    ducked?: boolean;
  }): void {
    const trackChanged = this.currentTrack !== opts.track;
    this.enabled = opts.enabled;
    this.volume = clampWorldMusicVolume(opts.volume);
    this.currentTrack = opts.track;
    this.paused = Boolean(opts.paused);
    this.ducked = Boolean(opts.ducked);

    if (trackChanged) {
      this.stepIdx = 0;
      if (this.stepTimer !== null) {
        this.stopLoop();
      }
    }

    this.syncPlaybackState();
  }

  public unlockNow(): void {
    this.handleUnlockGesture();
  }

  private syncPlaybackState(): void {
    if (this.disposed) return;
    const shouldPlay =
      this.enabled &&
      !this.paused &&
      this.volume > 0.005 &&
      !(typeof document !== 'undefined' && document.hidden);

    if (!shouldPlay) {
      this.stopLoop();
      this.applyMasterGain(0.0001, 0.14);
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    this.applyMasterGain(this.computeTargetGain(), 0.35);

    if (this.stepTimer === null && typeof window !== 'undefined') {
      const arrangement = TRACKS[this.currentTrack];
      this.tickStep();
      this.stepTimer = window.setInterval(() => {
        this.tickStep();
      }, arrangement.stepMs);
    }
  }

  private stopLoop(): void {
    if (this.stepTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
  }

  private tickStep(): void {
    if (this.disposed || !this.enabled || this.paused) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const track = TRACKS[this.currentTrack];
    const now = ctx.currentTime;
    const step = this.stepIdx;
    this.stepIdx = (this.stepIdx + 1) % 32;

    const barIdx = Math.floor(step / 8) % track.chords.length;
    const stepInBar = step % 8;
    const patternStep = step % track.pluckPattern.length;

    // 1. Pad chord hangat setiap pergantian bar (stepInBar === 0)
    if (stepInBar === 0) {
      const chord = track.chords[barIdx] ?? track.chords[0];
      const padDur = (track.stepMs * 8) / 1000;
      this.playWarmChord(chord, now, padDur);
    }

    // 2. Bass lembut pada ketukan 0 dan 4 tiap bar
    if (stepInBar === 0 || stepInBar === 4) {
      const rootFreq = track.bassRoots[barIdx] ?? track.bassRoots[0];
      const bassGain = stepInBar === 0 ? 0.24 : 0.14;
      this.playBassNote(rootFreq, now, bassGain, (track.stepMs * 3.2) / 1000);
    }

    // 3. Petikan kecapi / kalimba / gitar akustik
    const pluckScaleIdx = track.pluckPattern[patternStep];
    if (pluckScaleIdx !== null && pluckScaleIdx !== undefined) {
      const freq = track.melodyScale[pluckScaleIdx % track.melodyScale.length];
      if (freq) {
        const pan = (patternStep % 2 === 0 ? -0.22 : 0.22);
        this.playPluck(freq, now, pan);
      }
    }

    // 4. Alunan melodi utama (suling / Rhodes lead)
    const melodyIdx = track.melodySteps[step % track.melodySteps.length];
    if (melodyIdx !== null && melodyIdx !== undefined) {
      const freq = track.melodyScale[melodyIdx % track.melodyScale.length];
      if (freq) {
        this.playFluteOrLead(freq, now, (track.stepMs * 2.1) / 1000);
      }
    }

    // 5. Perkusi ringan lembut
    const perc = track.percPattern[step % track.percPattern.length];
    if (perc === 'low') {
      this.playSoftKendang(now);
    } else if (perc === 'tick') {
      this.playSoftWoodTick(now);
    }
  }

  private connectWithPan(node: AudioNode, pan: number): void {
    if (!this.ctx || !this.masterGain) return;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(pan, this.ctx.currentTime);
      node.connect(panner);
      panner.connect(this.masterGain);
    } else {
      node.connect(this.masterGain);
    }
  }

  private playWarmChord(freqs: readonly number[], now: number, durSec: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(this.currentTrack === 'kota' ? 980 : 720, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.11, now + Math.min(0.45, durSec * 0.22));
    env.gain.setValueAtTime(0.095, now + durSec * 0.68);
    env.gain.exponentialRampToValueAtTime(0.0004, now + durSec + 0.15);

    filter.connect(env);
    env.connect(this.masterGain);

    freqs.slice(0, 4).forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq * 0.5, now);
      osc.detune.setValueAtTime((idx - 1.5) * 3, now);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + durSec + 0.2);
    });
  }

  private playBassNote(freq: number, now: number, peakGain: number, durSec: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(260, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakGain, now + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0005, now + durSec);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + durSec + 0.05);
  }

  private playPluck(freq: number, now: number, pan: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = this.currentTrack === 'priangan' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2100, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.65);

    const peak = this.currentTrack === 'semangat' ? 0.16 : 0.14;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0005, now + 0.85);

    osc.connect(filter);
    filter.connect(env);
    this.connectWithPan(env, pan);

    osc.start(now);
    osc.stop(now + 0.9);
  }

  private playFluteOrLead(freq: number, now: number, durSec: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;

    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const overtoneGain = ctx.createGain();
    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, now);
    overtoneGain.gain.setValueAtTime(this.currentTrack === 'kota' ? 0.12 : 0.08, now);

    // Vibrato lembut seperti tiupan suling atau Rhodes
    vib.type = 'sine';
    vib.frequency.setValueAtTime(4.8, now);
    vibGain.gain.setValueAtTime(0.0001, now);
    vibGain.gain.linearRampToValueAtTime(3.2, now + Math.min(0.25, durSec * 0.4));
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    const peak = this.currentTrack === 'priangan' ? 0.14 : 0.12;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.08);
    env.gain.setValueAtTime(peak * 0.85, now + durSec * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0004, now + durSec + 0.18);

    osc.connect(env);
    overtone.connect(overtoneGain);
    overtoneGain.connect(env);
    this.connectWithPan(env, -0.08);

    osc.start(now);
    overtone.start(now);
    vib.start(now);
    osc.stop(now + durSec + 0.22);
    overtone.stop(now + durSec + 0.22);
    vib.stop(now + durSec + 0.22);
  }

  private playSoftKendang(now: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(56, now + 0.09);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.09, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0005, now + 0.12);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  private playSoftWoodTick(now: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(840, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.03);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.032, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0004, now + 0.045);

    osc.connect(env);
    this.connectWithPan(env, 0.18);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public dispose(): void {
    this.disposed = true;
    this.stopLoop();
    this.unbindUnlockListeners();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
    }
  }
}
