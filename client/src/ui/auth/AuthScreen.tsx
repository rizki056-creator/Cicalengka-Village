import React, { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { LOGIN_CONFIG, type SupportedLocale } from '../../config/loginConfig';
import { auth } from '../../firebase/config';
import { getGameClockInfo, getPerpetualDayClockInfo } from '../../firebase/gameTime';
import { getDeterministicTrainState } from '../../firebase/phase2ConfigCache';
import {
  getAuthDictionary,
  loadSavedLocale,
  mapAuthError,
  saveLocale,
  type AuthModalTopic,
} from '../../i18n/auth';
import trainScheduleJson from '../../../../functions/src/config/trainSchedule.json';
import type { TrainScheduleConfig } from '../../types/game';
import { DEFAULT_GAME_CONFIG } from '../../world3d/worldConstants';
import { preloadWorldAssets } from '../../world3d/worldPreload';
import { AuthBackdropFallback } from './AuthBackdropFallback';
import { clearPendingConsent, savePendingConsent } from './consentStorage';
import { signInWithGoogleSmart } from './googleAuthHelpers';
import { LegalInfoModal } from './LegalInfoModal';
import {
  loadSavedAudioMuted,
  LoginAudioController,
} from './loginAudio';
import { LoginCard } from './LoginCard';

const LoginScene3D = lazy(() => import('./LoginScene3D'));

class Scene3DErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.warn('LoginScene3D fallback ke 2D karena WebGL/render error:', error?.message);
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

const POWER_SAVE_KEY = 'cicalengka_login_power_save';

function loadSavedPowerSave(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(POWER_SAVE_KEY) === 'true';
    }
  } catch {
    // Abaikan jika storage diblokir
  }
  return false;
}

function savePowerSave(enabled: boolean): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(POWER_SAVE_KEY, enabled ? 'true' : 'false');
    }
  } catch {
    // Abaikan jika storage diblokir
  }
}

interface AuthScreenProps {
  initialError?: string | null;
  onClearInitialError?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  initialError = null,
  onClearInitialError,
}) => {
  const [locale, setLocale] = useState<SupportedLocale>(() => loadSavedLocale());
  const [acceptedTermsAndPrivacy, setAcceptedTermsAndPrivacy] = useState(false);
  const [confirmedMinimumAge, setConfirmedMinimumAge] = useState(false);
  const [loadingMode, setLoadingMode] = useState<'idle' | 'popup' | 'redirect'>('idle');
  const [error, setError] = useState<string | null>(initialError);
  const [activeTopic, setActiveTopic] = useState<AuthModalTopic | null>(null);

  const [powerSave, setPowerSave] = useState<boolean>(() => loadSavedPowerSave());
  const [autoDowngraded, setAutoDowngraded] = useState(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [tabHidden, setTabHidden] = useState<boolean>(
    () => typeof document !== 'undefined' && document.hidden
  );
  const [isNightPhase, setIsNightPhase] = useState(false);
  const [audioMuted, setAudioMuted] = useState<boolean>(() => loadSavedAudioMuted());
  const [announcementsOpen, setAnnouncementsOpen] = useState(false);
  const [activeTipIndex, setActiveTipIndex] = useState(0);
  const [clockTickMs, setClockTickMs] = useState(() => Date.now());

  const audioRef = useRef<LoginAudioController | null>(null);

  useEffect(() => {
    if (initialError) {
      setError(initialError);
    }
  }, [initialError]);

  useEffect(() => {
    const controller = new LoginAudioController();
    audioRef.current = controller;
    controller.setMuted(audioMuted);
    return () => {
      controller.dispose();
      audioRef.current = null;
    };
    // Inisialisasi controller audio sekali saat mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVis = () => {
      const hidden = document.hidden;
      setTabHidden(hidden);
      if (hidden) {
        audioRef.current?.stopAmbient();
      } else if (!audioMuted) {
        audioRef.current?.startAmbient();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [audioMuted]);

  useEffect(() => {
    if (!LOGIN_CONFIG.scene.preloadWorldOnIdle) return;
    const win = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(() => void preloadWorldAssets(), { timeout: 2200 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(() => void preloadWorldAssets(), 900);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const tipTimer = window.setInterval(() => {
      setActiveTipIndex((prev) => prev + 1);
    }, Math.max(3000, LOGIN_CONFIG.scene.tipRotateMs));
    const clockTimer = window.setInterval(() => {
      setClockTickMs(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(tipTimer);
      window.clearInterval(clockTimer);
    };
  }, []);

  const dict = getAuthDictionary(locale);
  const isEmulator = import.meta.env.VITE_USE_EMULATOR === 'true';
  const consentCfg = LOGIN_CONFIG.consent;

  const isConsentSatisfied =
    ((!consentCfg.requireTermsAcceptance && !consentCfg.requirePrivacyAcceptance) ||
      acceptedTermsAndPrivacy) &&
    (!consentCfg.requireAgeConfirmation || confirmedMinimumAge);

  const townClock = getGameClockInfo(clockTickMs, DEFAULT_GAME_CONFIG);
  const realClock = getPerpetualDayClockInfo(clockTickMs);
  const trainState = getDeterministicTrainState(
    clockTickMs,
    trainScheduleJson as unknown as TrainScheduleConfig,
    DEFAULT_GAME_CONFIG.epochMs
  );
  const trainStatusLabel =
    trainState.phase === 'boarding'
      ? dict.trainAtStation
      : dict.trainArrivingIn(trainState.nextArrivalSec);

  const handleChangeLocale = (next: SupportedLocale) => {
    audioRef.current?.playClick();
    setLocale(next);
    saveLocale(next);
    if (error) {
      setError(null);
      onClearInitialError?.();
    }
  };

  const handleTogglePowerSave = () => {
    audioRef.current?.playClick();
    setPowerSave((prev) => {
      const next = !prev;
      savePowerSave(next);
      if (!next) setAutoDowngraded(false);
      return next;
    });
  };

  const handleToggleAudioMuted = () => {
    setAudioMuted((prev) => {
      const next = !prev;
      audioRef.current?.setMuted(next);
      if (!next) audioRef.current?.playClick();
      return next;
    });
  };

  const handleLowFpsDowngrade = useCallback(() => {
    setPowerSave(true);
    setAutoDowngraded(true);
  }, []);

  const startGoogleSignIn = async () => {
    audioRef.current?.playClick();
    setError(null);
    onClearInitialError?.();

    if (!isConsentSatisfied) {
      setError(dict.consentMissingError(consentCfg.minimumAge));
      return;
    }

    savePendingConsent({
      version: consentCfg.version,
      minimumAge: consentCfg.minimumAge,
      acceptedTermsAndPrivacy: true,
      confirmedMinimumAge: true,
      acceptedAtIso: new Date().toISOString(),
    });

    setLoadingMode('popup');
    try {
      const outcome = await signInWithGoogleSmart(auth, LOGIN_CONFIG);
      if (outcome === 'redirected') {
        setLoadingMode('redirect');
      } else {
        setLoadingMode('idle');
      }
    } catch (err) {
      clearPendingConsent();
      setLoadingMode('idle');
      setError(mapAuthError(err, locale));
    }
  };

  const show3dBackdrop = !powerSave;
  const pause3dLoop = tabHidden || loadingMode !== 'idle' || activeTopic !== null;

  return (
    <div className="relative h-[100dvh] w-full overflow-y-auto overflow-x-hidden overscroll-y-contain bg-slate-950 text-slate-100">
      {show3dBackdrop ? (
        <Scene3DErrorBoundary
          fallback={<AuthBackdropFallback reducedMotion={reducedMotion} isNightPhase={isNightPhase} />}
        >
          <Suspense
            fallback={
              <AuthBackdropFallback reducedMotion={reducedMotion} isNightPhase={isNightPhase} />
            }
          >
            <LoginScene3D
              paused={pause3dLoop}
              reducedMotion={reducedMotion}
              onLowFpsDowngrade={handleLowFpsDowngrade}
              onPhaseChange={setIsNightPhase}
            />
          </Suspense>
        </Scene3DErrorBoundary>
      ) : (
        <AuthBackdropFallback reducedMotion={reducedMotion} isNightPhase={isNightPhase} />
      )}

      <LoginCard
        locale={locale}
        dict={dict}
        acceptedTermsAndPrivacy={acceptedTermsAndPrivacy}
        confirmedMinimumAge={confirmedMinimumAge}
        loadingMode={loadingMode}
        error={error}
        isEmulator={isEmulator}
        powerSave={powerSave}
        autoDowngraded={autoDowngraded}
        audioMuted={audioMuted}
        announcementsOpen={announcementsOpen}
        activeTipIndex={activeTipIndex}
        townClockLabel={`${realClock.compactLabel} · ${realClock.formattedTime} WIB (${realClock.phaseLabel})`}
        trainStatusLabel={trainStatusLabel}
        onChangeLocale={handleChangeLocale}
        onTogglePowerSave={handleTogglePowerSave}
        onToggleAudioMuted={handleToggleAudioMuted}
        onToggleAnnouncements={() => {
          audioRef.current?.playClick();
          setAnnouncementsOpen((p) => !p);
        }}
        onToggleTermsAndPrivacy={(checked) => {
          setAcceptedTermsAndPrivacy(checked);
          if (error) setError(null);
        }}
        onToggleMinimumAge={(checked) => {
          setConfirmedMinimumAge(checked);
          if (error) setError(null);
        }}
        onRetrySignIn={() => void startGoogleSignIn()}
        onGoogleSignIn={() => void startGoogleSignIn()}
        onOpenTopic={(topic) => {
          audioRef.current?.playClick();
          setActiveTopic(topic);
        }}
      />

      <LegalInfoModal
        topic={activeTopic}
        dictionary={dict}
        consentVersion={consentCfg.version}
        onClose={() => setActiveTopic(null)}
      />
    </div>
  );
};
