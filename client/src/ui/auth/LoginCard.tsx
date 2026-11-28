import React from 'react';
import {
  AlertCircle,
  Bell,
  Clock,
  Leaf,
  RotateCcw,
  Sparkles,
  TrainFront,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { LOGIN_CONFIG, pickLocalized, type SupportedLocale } from '../../config/loginConfig';
import type { AuthDictionary, AuthModalTopic } from '../../i18n/auth';
import { ConsentGate } from './ConsentGate';
import { GoogleButton } from './GoogleButton';
import { PWAInstallButton } from '../pwa/PWAInstallButton';

interface LoginCardProps {
  locale: SupportedLocale;
  dict: AuthDictionary;
  acceptedTermsAndPrivacy: boolean;
  confirmedMinimumAge: boolean;
  loadingMode: 'idle' | 'popup' | 'redirect';
  error: string | null;
  isEmulator: boolean;
  powerSave: boolean;
  autoDowngraded: boolean;
  audioMuted: boolean;
  announcementsOpen: boolean;
  activeTipIndex: number;
  townClockLabel: string;
  trainStatusLabel: string;
  onChangeLocale: (locale: SupportedLocale) => void;
  onTogglePowerSave: () => void;
  onToggleAudioMuted: () => void;
  onToggleAnnouncements: () => void;
  onToggleTermsAndPrivacy: (checked: boolean) => void;
  onToggleMinimumAge: (checked: boolean) => void;
  onRetrySignIn: () => void;
  onGoogleSignIn: () => void;
  onOpenTopic: (topic: AuthModalTopic) => void;
}

const CicalengkaEmblem: React.FC = () => (
  <svg
    viewBox="0 0 48 48"
    className="h-10 w-10 shrink-0 drop-shadow"
    aria-hidden="true"
  >
    <rect x="2" y="2" width="44" height="44" rx="12" fill="#28644B" stroke="#F2BC2E" strokeWidth="2" />
    {/* Siluet Gunung Kareumbi */}
    <path d="M8 31 L19 16 L27 25 L33 18 L40 31 Z" fill="#528D49" />
    {/* Matahari Senja Bandung Timur */}
    <circle cx="32" cy="14" r="4" fill="#FFBE55" />
    {/* Garis Rel & Kereta Komuter DAOP 2 */}
    <rect x="6" y="31" width="36" height="4.5" rx="2" fill="#F4ECE0" />
    <rect x="6" y="34" width="36" height="2.2" rx="1" fill="#457EC2" />
    <rect x="6" y="38.5" width="36" height="2" rx="1" fill="#F2BC2E" />
  </svg>
);

export const LoginCard: React.FC<LoginCardProps> = ({
  locale,
  dict,
  acceptedTermsAndPrivacy,
  confirmedMinimumAge,
  loadingMode,
  error,
  isEmulator,
  powerSave,
  autoDowngraded,
  audioMuted,
  announcementsOpen,
  activeTipIndex,
  townClockLabel,
  trainStatusLabel,
  onChangeLocale,
  onTogglePowerSave,
  onToggleAudioMuted,
  onToggleAnnouncements,
  onToggleTermsAndPrivacy,
  onToggleMinimumAge,
  onRetrySignIn,
  onGoogleSignIn,
  onOpenTopic,
}) => {
  const consentCfg = LOGIN_CONFIG.consent;
  const tips = locale === 'en' ? LOGIN_CONFIG.loadingTips.en : LOGIN_CONFIG.loadingTips.id;
  const activeTip = tips.length > 0 ? tips[activeTipIndex % tips.length] : '';

  return (
    <div className="relative z-10 flex min-h-[100dvh] w-full flex-col justify-between px-4 py-4 sm:px-8 sm:py-6">
      {/* Bar Atas: Status Kota Deterministik + Utilitas Suara / Hemat Daya / Info / Bahasa */}
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-amber-200/20 bg-slate-950/75 px-3 py-1.5 text-xs font-medium text-amber-100 shadow-lg">
            <Clock className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">
              {dict.townClockPrefix} · {townClockLabel}
            </span>
          </div>
          <div className="hidden sm:inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-emerald-400/25 bg-slate-950/75 px-3 py-1.5 text-xs font-medium text-emerald-200 shadow-lg">
            <TrainFront className="h-3.5 w-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">{trainStatusLabel}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <PWAInstallButton variant="header" locale={locale} />
          <button
            type="button"
            onClick={onToggleAudioMuted}
            aria-label={dict.audioAriaToggle}
            aria-pressed={!audioMuted}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-amber-300/40 hover:text-white whitespace-nowrap"
          >
            {audioMuted ? (
              <VolumeX className="h-4 w-4 text-slate-400" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {audioMuted ? dict.audioMutedLabel : dict.audioOnLabel}
            </span>
          </button>

          <button
            type="button"
            onClick={onTogglePowerSave}
            title={dict.powerSaveTooltip}
            aria-pressed={powerSave}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition whitespace-nowrap ${
              powerSave
                ? 'border-emerald-400/50 bg-emerald-950/80 text-emerald-200'
                : 'border-slate-700/80 bg-slate-950/80 text-slate-200 hover:border-amber-300/40 hover:text-white'
            }`}
          >
            <Leaf className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            <span className="hidden sm:inline">
              {powerSave ? dict.powerSaveLabel : dict.mode3dLabel}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleAnnouncements}
            aria-expanded={announcementsOpen}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition whitespace-nowrap ${
              announcementsOpen
                ? 'border-amber-400/60 bg-amber-950/80 text-amber-200'
                : 'border-slate-700/80 bg-slate-950/80 text-slate-200 hover:border-amber-300/40 hover:text-white'
            }`}
          >
            <Bell className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <span>{dict.announcementsLabel}</span>
          </button>

          <div
            className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700/80 bg-slate-950/80 p-1"
            role="group"
            aria-label="Language"
          >
            <button
              type="button"
              onClick={() => onChangeLocale('id')}
              className={`min-h-[34px] rounded-lg px-2.5 text-xs font-bold transition whitespace-nowrap ${
                locale === 'id'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              ID
            </button>
            <button
              type="button"
              onClick={() => onChangeLocale('en')}
              className={`min-h-[34px] rounded-lg px-2.5 text-xs font-bold transition whitespace-nowrap ${
                locale === 'en'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      {/* Panel Info Pengumuman Kota */}
      {announcementsOpen && (
        <section
          aria-label={dict.announcementsTitle}
          className="mx-auto mt-3 w-full max-w-6xl rounded-2xl border border-amber-300/25 bg-slate-950/90 p-4 text-slate-100 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <h2 className="text-sm font-bold text-amber-200">{dict.announcementsTitle}</h2>
            <button
              type="button"
              onClick={onToggleAnnouncements}
              aria-label={dict.closeModal}
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
            {LOGIN_CONFIG.announcements.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-800 bg-slate-900/80 p-3"
              >
                <div className="text-[11px] font-mono text-emerald-300">{item.date}</div>
                <div className="mt-1 text-xs font-bold text-white">
                  {pickLocalized(item.title, locale)}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                  {pickLocalized(item.summary, locale)}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Konten Utama: Ruang Diorama + Kartu Masuk */}
      <main className="mx-auto my-auto flex w-full max-w-6xl flex-col items-center justify-center gap-6 py-4 lg:flex-row lg:items-center lg:justify-between">
        {/* Teks Pembuka Diorama (Desktop Kiri) */}
        <div className="hidden lg:block max-w-md space-y-3 text-left">
          <div className="inline-flex items-center gap-2 rounded-lg border border-amber-300/30 bg-slate-950/70 px-3 py-1 text-xs font-semibold text-amber-200">
            <span>{pickLocalized(LOGIN_CONFIG.regionLabel, locale)}</span>
          </div>
          <h2 className="text-4xl font-extrabold tracking-tight text-white drop-shadow-md [text-wrap:balance]">
            {pickLocalized(LOGIN_CONFIG.tagline, locale)}
          </h2>
          <p className="text-sm leading-relaxed text-slate-100/95 drop-shadow">
            {pickLocalized(LOGIN_CONFIG.subtitle, locale)}
          </p>
          {activeTip && (
            <div className="rounded-2xl border border-emerald-400/25 bg-slate-950/75 px-4 py-3 text-xs text-slate-200 shadow-lg">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{dict.tipsPrefix}</span>
              </div>
              <p className="mt-1 leading-relaxed text-slate-200">{activeTip}</p>
            </div>
          )}
        </div>

        {/* Kartu Masuk Google */}
        <div className="w-full max-w-md rounded-3xl border border-amber-200/25 bg-slate-900/90 p-5 sm:p-7 shadow-[0_24px_70px_rgba(2,6,23,0.75)]">
          <div className="flex items-center gap-3.5">
            <CicalengkaEmblem />
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                {pickLocalized(LOGIN_CONFIG.regionLabel, locale)}
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-white">
                {LOGIN_CONFIG.appName}
              </h1>
            </div>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-slate-300 lg:hidden">
            {pickLocalized(LOGIN_CONFIG.subtitle, locale)}
          </p>

          <div className="mt-5 space-y-4">
            <ConsentGate
              acceptedTermsAndPrivacy={acceptedTermsAndPrivacy}
              confirmedMinimumAge={confirmedMinimumAge}
              minimumAge={consentCfg.minimumAge}
              dictionary={dict}
              disabled={loadingMode !== 'idle'}
              onToggleTermsAndPrivacy={onToggleTermsAndPrivacy}
              onToggleMinimumAge={onToggleMinimumAge}
              onOpenTopic={onOpenTopic}
            />

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/45 bg-rose-950/60 p-3 text-xs text-rose-100"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
                  <p className="flex-1 leading-relaxed">{error}</p>
                </div>
                <div className="mt-2.5 flex justify-end">
                  <button
                    type="button"
                    onClick={onRetrySignIn}
                    disabled={loadingMode !== 'idle'}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-rose-400/45 bg-rose-500/25 px-3 py-1.5 text-xs font-semibold text-rose-50 transition-colors hover:bg-rose-500/35 disabled:opacity-50 whitespace-nowrap"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{dict.retryButton}</span>
                  </button>
                </div>
              </div>
            )}

            <GoogleButton
              label={dict.googleButtonIdle}
              loadingLabel={
                loadingMode === 'redirect'
                  ? dict.googleButtonRedirecting
                  : dict.googleButtonConnecting
              }
              loading={loadingMode !== 'idle'}
              ariaLabel={dict.googleButtonAria}
              onClick={onGoogleSignIn}
            />

            <p className="text-center text-xs leading-relaxed text-slate-300">
              {dict.autoAccountHint}
            </p>

            <PWAInstallButton variant="banner" locale={locale} showGuideFallback />
          </div>

          {activeTip && (
            <div className="mt-4 rounded-xl border border-emerald-500/20 bg-slate-950/75 px-3 py-2.5 text-[11px] text-slate-300 lg:hidden">
              <span className="font-semibold text-emerald-300">{dict.tipsPrefix}: </span>
              <span>{activeTip}</span>
            </div>
          )}

          {autoDowngraded && (
            <div className="mt-3 rounded-xl border border-sky-400/30 bg-sky-950/60 px-3 py-2 text-[11px] text-sky-200">
              {dict.autoDowngradeNotice}
            </div>
          )}

          {isEmulator && (
            <div className="mt-3 rounded-xl border border-amber-500/35 bg-amber-950/60 px-3 py-2 text-xs leading-relaxed text-amber-200">
              {dict.emulatorNotice}
            </div>
          )}

          <footer className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3.5 text-xs text-slate-400">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <button
                type="button"
                onClick={() => onOpenTopic('privacy')}
                className="min-h-[36px] px-1 hover:text-white hover:underline underline-offset-4 whitespace-nowrap"
              >
                {dict.footerPrivacy}
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onOpenTopic('terms')}
                className="min-h-[36px] px-1 hover:text-white hover:underline underline-offset-4 whitespace-nowrap"
              >
                {dict.footerTerms}
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onOpenTopic('help')}
                className="min-h-[36px] px-1 hover:text-white hover:underline underline-offset-4 whitespace-nowrap"
              >
                {dict.footerHelp}
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onOpenTopic('credits')}
                className="min-h-[36px] px-1 hover:text-white hover:underline underline-offset-4 whitespace-nowrap"
              >
                {dict.footerCredits}
              </button>
            </div>
            <span className="font-mono text-[11px] text-slate-500">
              {LOGIN_CONFIG.buildVersion}
            </span>
          </footer>
        </div>
      </main>
    </div>
  );
};
