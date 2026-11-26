import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, FastForward, Volume2, VolumeX } from 'lucide-react';
import { CutsceneAudioController } from './cutsceneAudio';
import { CUTSCENE_SETTINGS, getCutsceneDef } from './cutsceneConfig';
import { evaluateCutsceneFrame } from './cutsceneEngine';
import type {
  CutsceneAudioCueId,
  CutsceneId,
  CutsceneLocale,
  CutsceneTitleState,
} from './cutsceneTypes';

export interface CutscenePlayerProps {
  cutsceneId: CutsceneId;
  locale: CutsceneLocale;
  ready: boolean;
  elapsedSecRef: React.MutableRefObject<number>;
  reducedMotion?: boolean;
  onComplete: (result: { skipped: boolean; cutsceneId: CutsceneId }) => void;
}

interface CutsceneHudSnapshot {
  beatIndex: number;
  beatCount: number;
  activeSubtitle: string | null;
  titleOverlay: CutsceneTitleState | null;
  canSkip: boolean;
  nextBeatStartSec: number | null;
  progressPct: number;
  showTapHint: boolean;
}

const COPY_BY_LOCALE = {
  id: {
    skip: 'Lewati Intro',
    skipConfirm: 'Tekan lagi untuk lewati',
    nextScene: 'Adegan berikutnya',
    tapHint: 'Ketuk layar untuk lanjut adegan • Esc untuk lewati',
    audioOn: 'Audio nyala',
    audioMuted: 'Audio bisu',
    replayBadge: 'Pembukaan',
  },
  en: {
    skip: 'Skip Intro',
    skipConfirm: 'Press again to skip',
    nextScene: 'Next scene',
    tapHint: 'Tap screen for next scene • Esc to skip',
    audioOn: 'Sound on',
    audioMuted: 'Sound muted',
    replayBadge: 'Opening',
  },
} as const;

export const CutscenePlayer: React.FC<CutscenePlayerProps> = ({
  cutsceneId,
  locale,
  ready,
  elapsedSecRef,
  reducedMotion = false,
  onComplete,
}) => {
  const def = useMemo(() => getCutsceneDef(cutsceneId), [cutsceneId]);
  const copy = COPY_BY_LOCALE[locale] ?? COPY_BY_LOCALE.id;

  const audioRef = useRef<CutsceneAudioController | null>(null);
  if (!audioRef.current) {
    audioRef.current = new CutsceneAudioController(false);
  }
  const [muted, setMuted] = useState<boolean>(() => audioRef.current?.isMuted() ?? false);
  const [confirmSkip, setConfirmSkip] = useState(false);

  const fadeOverlayRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const confirmTimerRef = useRef<number | null>(null);
  const triggeredCuesRef = useRef<Set<string>>(new Set());
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [hud, setHud] = useState<CutsceneHudSnapshot>(() => {
    const initial = evaluateCutsceneFrame(def, 0, locale, { reducedMotion });
    return {
      beatIndex: initial.beatIndex,
      beatCount: initial.beatCount,
      activeSubtitle: initial.activeSubtitle,
      titleOverlay: initial.titleOverlay,
      canSkip: initial.canSkip,
      nextBeatStartSec: initial.nextBeatStartSec,
      progressPct: 0,
      showTapHint: false,
    };
  });

  // Reset playback state when cutsceneId changes
  useEffect(() => {
    elapsedSecRef.current = 0;
    triggeredCuesRef.current = new Set();
    completedRef.current = false;
    setConfirmSkip(false);
    const initial = evaluateCutsceneFrame(def, 0, locale, { reducedMotion });
    setHud({
      beatIndex: initial.beatIndex,
      beatCount: initial.beatCount,
      activeSubtitle: initial.activeSubtitle,
      titleOverlay: initial.titleOverlay,
      canSkip: initial.canSkip,
      nextBeatStartSec: initial.nextBeatStartSec,
      progressPct: 0,
      showTapHint: false,
    });
  }, [cutsceneId, def, elapsedSecRef, locale, reducedMotion]);

  // Start / cleanup ambient audio
  useEffect(() => {
    const audio = audioRef.current;
    if (!ready || !audio) return;
    audio.startAmbientBed();
    return () => {
      audio.dispose();
      audioRef.current = null;
    };
  }, [ready]);

  const finishWithFade = useCallback((skipped: boolean) => {
    if (completedRef.current) return;
    completedRef.current = true;
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
    if (fadeOverlayRef.current) {
      fadeOverlayRef.current.style.opacity = '1';
    }
    window.setTimeout(() => {
      onCompleteRef.current({ skipped, cutsceneId });
    }, 260);
  }, [cutsceneId]);

  const handleRequestSkip = useCallback(() => {
    const frame = evaluateCutsceneFrame(def, elapsedSecRef.current, locale, {
      reducedMotion,
    });
    if (!frame.canSkip || completedRef.current) return;

    if (!confirmSkip) {
      setConfirmSkip(true);
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
      }
      confirmTimerRef.current = window.setTimeout(() => {
        setConfirmSkip(false);
        confirmTimerRef.current = null;
      }, CUTSCENE_SETTINGS.skipConfirmTimeoutSec * 1000);
      return;
    }

    finishWithFade(true);
  }, [confirmSkip, def, elapsedSecRef, finishWithFade, locale, reducedMotion]);

  const handleAdvanceBeat = useCallback(() => {
    if (completedRef.current || !ready) return;
    const frame = evaluateCutsceneFrame(def, elapsedSecRef.current, locale, {
      reducedMotion,
    });
    if (frame.nextBeatStartSec !== null) {
      const nextFrame = evaluateCutsceneFrame(def, frame.nextBeatStartSec + 0.01, locale, {
        reducedMotion,
      });
      for (const cueKey of nextFrame.triggeredAudioCueKeys) {
        triggeredCuesRef.current.add(cueKey);
      }
      elapsedSecRef.current = frame.nextBeatStartSec + 0.02;
    } else {
      finishWithFade(false);
    }
  }, [def, elapsedSecRef, finishWithFade, locale, ready, reducedMotion]);

  const handleToggleMute = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;
    const next = !audio.isMuted();
    audio.setMuted(next);
    setMuted(next);
  }, []);

  // Keyboard support: Esc / Space to skip (two-step safe confirmation), ArrowRight to advance beat
  useEffect(() => {
    if (!ready) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'Space') {
        e.preventDefault();
        handleRequestSkip();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleAdvanceBeat();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAdvanceBeat, handleRequestSkip, ready]);

  // 60fps clock driving fade veil + audio cues + minimal React HUD snapshot updates
  useEffect(() => {
    if (!ready) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      if (completedRef.current) return;
      const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      elapsedSecRef.current += dt;
      const frame = evaluateCutsceneFrame(def, elapsedSecRef.current, locale, {
        reducedMotion,
      });

      if (fadeOverlayRef.current) {
        fadeOverlayRef.current.style.opacity = String(frame.fadeOpacity.toFixed(3));
      }
      if (progressBarRef.current) {
        progressBarRef.current.style.width = `${(frame.progress * 100).toFixed(2)}%`;
      }

      // Trigger each timed audio cue once
      if (audioRef.current) {
        for (const key of frame.triggeredAudioCueKeys) {
          if (!triggeredCuesRef.current.has(key)) {
            triggeredCuesRef.current.add(key);
            const parts = key.split(':');
            const cueId = parts[parts.length - 1] as CutsceneAudioCueId;
            audioRef.current.triggerCue(cueId);
          }
        }
      }

      const quantizedPct = Math.round(frame.progress * 100);
      const showTapHint =
        frame.beatCount > 1 &&
        frame.elapsedSec >= CUTSCENE_SETTINGS.tapHintDelaySec &&
        !frame.titleOverlay;

      setHud((prev) => {
        const titleChanged =
          Boolean(prev.titleOverlay) !== Boolean(frame.titleOverlay) ||
          prev.titleOverlay?.opacity.toFixed(1) !== frame.titleOverlay?.opacity.toFixed(1);
        if (
          prev.beatIndex === frame.beatIndex &&
          prev.beatCount === frame.beatCount &&
          prev.activeSubtitle === frame.activeSubtitle &&
          !titleChanged &&
          prev.canSkip === frame.canSkip &&
          prev.nextBeatStartSec === frame.nextBeatStartSec &&
          prev.progressPct === quantizedPct &&
          prev.showTapHint === showTapHint
        ) {
          return prev;
        }
        return {
          beatIndex: frame.beatIndex,
          beatCount: frame.beatCount,
          activeSubtitle: frame.activeSubtitle,
          titleOverlay: frame.titleOverlay,
          canSkip: frame.canSkip,
          nextBeatStartSec: frame.nextBeatStartSec,
          progressPct: quantizedPct,
          showTapHint,
        };
      });

      if (frame.completed) {
        finishWithFade(false);
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
      }
    };
  }, [def, elapsedSecRef, finishWithFade, locale, ready, reducedMotion]);

  if (!ready) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col justify-between select-none"
      role="region"
      aria-label="Cutscene Pembuka Cicalengka"
    >
      {/* Colored cross-fade veil (#0F172A, zero white flash) */}
      <div
        ref={fadeOverlayRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-40 bg-[#0F172A] transition-opacity duration-200"
        style={{ opacity: 0.9 }}
      />

      {/* Click/Tap target across middle viewport to advance to next beat comfortably */}
      <button
        type="button"
        onClick={handleAdvanceBeat}
        aria-label={copy.nextScene}
        className="fixed inset-0 z-10 cursor-pointer bg-transparent focus:outline-none"
      />

      {/* Top Letterbox Bar + Controls */}
      <header className="relative z-20 flex h-11 sm:h-16 items-center justify-between bg-slate-950/95 px-4 sm:px-6 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          {hud.beatCount > 1 && (
            <div className="flex items-center gap-1.5" aria-label={`Adegan ${hud.beatIndex + 1} dari ${hud.beatCount}`}>
              {Array.from({ length: hud.beatCount }).map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === hud.beatIndex
                      ? 'w-6 bg-amber-400'
                      : idx < hud.beatIndex
                        ? 'w-2 bg-emerald-400/75'
                        : 'w-2 bg-slate-600'
                  }`}
                />
              ))}
              <span className="ml-1.5 text-[11px] font-semibold tabular-nums text-slate-300">
                {hud.beatIndex + 1}/{hud.beatCount}
              </span>
            </div>
          )}
          <span className="hidden sm:inline text-xs font-medium text-slate-400 truncate">
            {copy.replayBadge} · {def.beats[hud.beatIndex]?.id.replace(/_/g, ' ')}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? copy.audioMuted : copy.audioOn}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-800 whitespace-nowrap"
          >
            {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
          </button>

          {hud.canSkip && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleRequestSkip();
              }}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold whitespace-nowrap transition ${
                confirmSkip
                  ? 'border-amber-400 bg-amber-500 text-slate-950 shadow-lg'
                  : 'border-slate-700 bg-slate-900/95 text-slate-100 hover:bg-slate-800'
              }`}
            >
              <FastForward className="h-3.5 w-3.5" />
              <span>{confirmSkip ? copy.skipConfirm : copy.skip}</span>
            </button>
          )}
        </div>
      </header>

      {/* Center Act-5 Title Reveal Overlay */}
      <div className="pointer-events-none relative z-20 flex flex-1 items-center justify-center px-4">
        {hud.titleOverlay && (
          <div
            className="max-w-lg rounded-2xl border border-amber-400/35 bg-slate-950/75 px-7 py-5 text-center shadow-2xl backdrop-blur-md transition-opacity duration-300"
            style={{ opacity: hud.titleOverlay.opacity }}
          >
            <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300">
              {hud.titleOverlay.eyebrow}
            </div>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              {hud.titleOverlay.title}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-emerald-200">
              {hud.titleOverlay.subtitle}
            </p>
          </div>
        )}
      </div>

      {/* Bottom Letterbox Bar + Subtitles */}
      <footer className="relative z-20 flex flex-col items-center justify-end bg-slate-950/95 border-t border-white/10">
        {/* Floating Subtitle Box above bottom letterbox */}
        {hud.activeSubtitle && (
          <div className="pointer-events-none absolute -top-4 -translate-y-full px-4 w-full flex justify-center">
            <div className="max-w-2xl rounded-xl border border-white/15 bg-slate-950/88 px-4 py-2.5 text-center shadow-xl backdrop-blur-md">
              <p className="text-sm sm:text-base font-medium leading-relaxed text-slate-50">
                {hud.activeSubtitle}
              </p>
            </div>
          </div>
        )}

        <div className="w-full px-4 sm:px-6 h-11 sm:h-16 flex items-center justify-between gap-3">
          <span className="text-[11px] sm:text-xs text-slate-400 truncate">
            {hud.showTapHint ? copy.tapHint : ' '}
          </span>

          {hud.beatCount > 1 && hud.nextBeatStartSec !== null && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleAdvanceBeat();
              }}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-800 whitespace-nowrap"
            >
              <span>{copy.nextScene}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Continuous hairline progress bar */}
        <div className="h-0.5 w-full bg-slate-800">
          <div
            ref={progressBarRef}
            className="h-full bg-gradient-to-r from-emerald-400 to-amber-400"
            style={{ width: '0%' }}
          />
        </div>
      </footer>
    </div>
  );
};

export default CutscenePlayer;
