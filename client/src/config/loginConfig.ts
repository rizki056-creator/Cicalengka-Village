import loginJson from '../../../functions/src/config/login.json';

export type SupportedLocale = 'id' | 'en';

export interface LocalizedText {
  id: string;
  en: string;
}

export interface LoginAnnouncementConfig {
  id: string;
  date: string;
  title: LocalizedText;
  summary: LocalizedText;
}

export interface LoginConfig {
  appName: string;
  regionLabel: LocalizedText;
  tagline: LocalizedText;
  subtitle: LocalizedText;
  buildVersion: string;
  links: {
    privacyPolicy: string;
    termsOfService: string;
    help: string;
    credits: string;
  };
  consent: {
    version: string;
    minimumAge: number;
    requireTermsAcceptance: boolean;
    requirePrivacyAcceptance: boolean;
    requireAgeConfirmation: boolean;
  };
  auth: {
    enableRedirectFallback: boolean;
    preferRedirectOnIosSafari: boolean;
    preferRedirectOnInAppWebView: boolean;
    promptSelectAccount: boolean;
    welcomeSplashMs: number;
  };
  scene: {
    cycleDurationSec: number;
    initialHour: number;
    reducedMotionStaticHour: number;
    cameraOrbitSpeed: number;
    cameraOrbitRadius: number;
    cameraHeight: number;
    lowFpsThreshold: number;
    lowFpsSampleWindowMs: number;
    preloadWorldOnIdle: boolean;
    tipRotateMs: number;
    fallbackBackdropImage: string;
    fallbackStationImage: string;
  };
  audio: {
    defaultMuted: boolean;
    clickSfxEnabled: boolean;
    ambientBgmEnabled: boolean;
    bgmVolume: number;
    sfxVolume: number;
  };
  announcements: LoginAnnouncementConfig[];
  loadingTips: {
    id: string[];
    en: string[];
  };
}

export const LOGIN_CONFIG: LoginConfig = loginJson as LoginConfig;

export function pickLocalized(text: LocalizedText, locale: SupportedLocale): string {
  return locale === 'en' ? text.en : text.id;
}
