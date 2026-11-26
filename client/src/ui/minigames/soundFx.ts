// Lightweight Web Audio API sound effects for interactive job & event mini-games.
// Fails silently in headless tests or before first user gesture.

let soundMuted = false;
let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (soundMuted || typeof window === 'undefined') return null;
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx) {
      audioCtx = new Ctor();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delaySec = 0
): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  } catch {
    // Ignore audio context errors
  }
}

export function isMiniGameMuted(): boolean {
  return soundMuted;
}

export function setMiniGameMuted(muted: boolean): void {
  soundMuted = muted;
}

export const gameFx = {
  scanBeep() {
    playTone(1320, 0.08, 'square', 0.05);
  },
  rejectClack() {
    playTone(280, 0.09, 'triangle', 0.07);
    playTone(210, 0.1, 'triangle', 0.06, 0.06);
  },
  cashNote() {
    playTone(620, 0.06, 'triangle', 0.06);
    playTone(880, 0.07, 'sine', 0.05, 0.04);
  },
  cashRegister() {
    playTone(987, 0.08, 'sine', 0.07);
    playTone(1318, 0.18, 'sine', 0.08, 0.07);
  },
  scaleClink() {
    playTone(540, 0.06, 'triangle', 0.06);
    playTone(720, 0.07, 'sine', 0.05, 0.03);
  },
  chalkTap() {
    playTone(460, 0.05, 'triangle', 0.05);
  },
  stampThud(isApprove: boolean) {
    playTone(150, 0.09, 'triangle', 0.09);
    playTone(isApprove ? 660 : 320, 0.11, 'sine', 0.06, 0.04);
  },
  successChime() {
    playTone(523, 0.09, 'sine', 0.07, 0);
    playTone(659, 0.09, 'sine', 0.07, 0.08);
    playTone(784, 0.16, 'sine', 0.08, 0.16);
  },
  errorBuzz() {
    playTone(190, 0.14, 'sawtooth', 0.04, 0);
    playTone(155, 0.16, 'sawtooth', 0.04, 0.1);
  },
};
