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

  const highlightItems =
    locale === 'en'
      ? ['Cicalengka Station & Commuter', 'Local Shops & Careers', 'Live Shared Town']
      : ['Stasiun & KRD Lokal', 'Usaha & Profesi Warga', 'Kota Multi-Pemain'];

  return (
    <div className="relative z-10 flex min-h-[100dvh] w-full flex-col justify-between px-4 py-4 sm:px-8 sm:py-6">
      {/* Bar Atas: Status Waktu & Kereta Terpadu + Kontrol Ringkas */}
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex min-h-[42px] items-center gap-3 rounded-xl border border-white/12 bg-[#081018]/88 px-3.5 py-2 text-xs font-medium text-slate-100 shadow-lg">
          <span className="inline-flex items-center gap-1.5 text-amber-200 whitespace-nowrap">
            <Clock className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
            <span>
              {dict.townClockPrefix} · {townClockLabel}
            </span>
          </span>
          <span className="hidden sm:inline-block h-3.5 w-px bg-white/15" aria-hidden="true" />
          <span className="hidden sm:inline-flex items-center gap-1.5 text-emerald-200 whitespace-nowrap">
            <TrainFront className="h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
            <span>{trainStatusLabel}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PWAInstallButton variant="header" locale={locale} />
          <button
            type="button"
            onClick={onToggleAudioMuted}
            aria-label={dict.audioAriaToggle}
            aria-pressed={!audioMuted}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/12 bg-[#081018]/88 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-amber-300/45 hover:text-white whitespace-nowrap"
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
            className={`inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition whitespace-nowrap ${
              powerSave
                ? 'border-emerald-400/50 bg-emerald-950/90 text-emerald-200'
                : 'border-white/12 bg-[#081018]/88 text-slate-200 hover:border-amber-300/45 hover:text-white'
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
            className={`inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition whitespace-nowrap ${
              announcementsOpen
                ? 'border-amber-400/60 bg-amber-950/90 text-amber-200'
                : 'border-white/12 bg-[#081018]/88 text-slate-200 hover:border-amber-300/45 hover:text-white'
            }`}
          >
            <Bell className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <span>{dict.announcementsLabel}</span>
          </button>

          <div
            className="inline-flex min-h-[42px] items-center rounded-xl border border-white/12 bg-[#081018]/88 p-1"
            role="group"
            aria-label="Language"
          >
            <button
              type="button"
              onClick={() => onChangeLocale('id')}
              className={`min-h-[32px] cursor-pointer rounded-lg px-2.5 text-xs font-bold transition whitespace-nowrap ${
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
              className={`min-h-[32px] cursor-pointer rounded-lg px-2.5 text-xs font-bold transition whitespace-nowrap ${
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
          className="mx-auto mt-3 w-full max-w-6xl overflow-hidden rounded-2xl border border-amber-300/25 bg-[#0D1620]/96 text-slate-100 shadow-2xl"
        >
          <div className="h-0.5 w-full bg-amber-400/80" />
          <div className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
              <h2 className="font-display text-sm font-bold text-amber-200">
                {dict.announcementsTitle}
              </h2>
              <button
                type="button"
                onClick={onToggleAnnouncements}
                aria-label={dict.closeModal}
                className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
              {LOGIN_CONFIG.announcements.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-white/10 bg-[#081018]/80 p-3.5"
                >
                  <div className="font-mono text-[11px] font-medium text-emerald-300">
                    {item.date}
                  </div>
                  <div className="mt-1 font-display text-xs font-bold text-white">
                    {pickLocalized(item.title, locale)}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                    {pickLocalized(item.summary, locale)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Konten Utama: Komposisi Diorama Kiri + Panel Masuk Kanan */}
      <main className="mx-auto my-auto grid w-full max-w-6xl grid-cols-1 items-center gap-6 py-4 lg:grid-cols-[1.15fr_430px] lg:items-end lg:gap-12">
        {/* Sorotan Editorial Diorama (Desktop Kiri) */}
        <div className="hidden lg:flex flex-col items-start gap-4 pb-2 text-left">
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-300">
            {pickLocalized(LOGIN_CONFIG.regionLabel, locale)}
          </div>
          <h2 className="font-display text-[clamp(2.35rem,3.6vw,3.4rem)] font-extrabold leading-[1.06] tracking-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.45)] [text-wrap:balance]">
            {pickLocalized(LOGIN_CONFIG.tagline, locale)}
          </h2>
          <p className="max-w-lg text-[15px] leading-relaxed text-slate-100/92 drop-shadow-sm">
            {pickLocalized(LOGIN_CONFIG.subtitle, locale)}
          </p>

          <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/15 pt-3 text-xs font-medium text-slate-200">
            {highlightItems.map((item, idx) => (
              <li key={item} className="inline-flex items-center gap-2">
                {idx > 0 && <span className="text-amber-300/60" aria-hidden="true">/</span>}
                <span>{item}</span>
              </li>
            ))}
          </ul>

          {activeTip && (
            <div className="mt-1 max-w-md border-l-2 border-emerald-400 pl-3.5 py-0.5 text-xs text-slate-200">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{dict.tipsPrefix}</span>
              </div>
              <p className="mt-1 leading-relaxed text-slate-200/95">{activeTip}</p>
            </div>
          )}
        </div>

        {/* Panel Masuk Google */}
        <div className="mx-auto w-full max-w-[430px] lg:mx-0 overflow-hidden rounded-2xl border border-white/15 bg-[#0D1620]/96 shadow-[0_28px_80px_rgba(2,6,18,0.82)]">
          <div className="h-1 w-full bg-gradient-to-r from-emerald-400 via-amber-300 to-emerald-500" />
          <div className="p-5 sm:p-7">
            <div className="flex items-center gap-3.5">
              <CicalengkaEmblem />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-300">
                  {pickLocalized(LOGIN_CONFIG.regionLabel, locale)}
                </div>
                <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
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
                  className="rounded-xl border border-rose-500/45 bg-rose-950/70 p-3 text-xs text-rose-100"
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
                      className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-rose-400/45 bg-rose-500/25 px-3 py-1.5 text-xs font-semibold text-rose-50 transition-colors hover:bg-rose-500/35 disabled:opacity-50 whitespace-nowrap"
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
              <div className="mt-4 border-l-2 border-emerald-400 pl-3 py-0.5 text-[11px] leading-relaxed text-slate-300 lg:hidden">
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

            <footer className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3.5 text-xs text-slate-400">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <button
                  type="button"
                  onClick={() => onOpenTopic('privacy')}
                  className="min-h-[36px] cursor-pointer px-1 hover:text-white hover:underline underline-offset-4 whitespace-nowrap"
                >
                  {dict.footerPrivacy}
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onOpenTopic('terms')}
                  className="min-h-[36px] cursor-pointer px-1 hover:text-white hover:underline underline-offset-4 whitespace-nowrap"
                >
                  {dict.footerTerms}
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onOpenTopic('help')}
                  className="min-h-[36px] cursor-pointer px-1 hover:text-white hover:underline underline-offset-4 whitespace-nowrap"
                >
                  {dict.footerHelp}
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onOpenTopic('credits')}
                  className="min-h-[36px] cursor-pointer px-1 hover:text-white hover:underline underline-offset-4 whitespace-nowrap"
                >
                  {dict.footerCredits}
                </button>
              </div>
              <span className="font-mono text-[11px] text-slate-400">
                {LOGIN_CONFIG.buildVersion}
              </span>
            </footer>
          </div>
        </div>
      </main>
    </div>
  );
};
