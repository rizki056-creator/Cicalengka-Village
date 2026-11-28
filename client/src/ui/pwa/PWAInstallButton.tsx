import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from './usePWAInstall';

export type PWAInstallVariant = 'header' | 'banner' | 'settings' | 'menuItem';

interface PWAInstallButtonProps {
  variant?: PWAInstallVariant;
  locale?: 'id' | 'en';
  showGuideFallback?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  locale = 'id',
  showGuideFallback = false,
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [installing, setInstalling] = useState(false);

  if (isInstalled) {
    return null;
  }

  const canShowFallbackGuide = showGuideFallback && (isAndroid || variant === 'settings');
  if (!isInstallable && !isIOS && !canShowFallbackGuide) {
    return null;
  }

  const isEn = locale === 'en';
  const label = isInstallable
    ? isEn
      ? 'Install App'
      : 'Install di HP'
    : isIOS
      ? isEn
        ? 'Install on iOS'
        : 'Install iPhone'
      : isEn
        ? 'Install Guide (PWA)'
        : 'Pasang di HP (PWA)';

  const handleAction = async () => {
    if (isInstallable) {
      setInstalling(true);
      try {
        await install();
      } finally {
        setInstalling(false);
      }
      return;
    }
    setGuideOpen(true);
  };

  const renderButton = () => {
    if (variant === 'banner') {
      return (
        <button
          type="button"
          onClick={() => void handleAction()}
          disabled={installing}
          className="w-full min-h-[44px] flex items-center justify-between gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-950/70 px-3.5 py-2.5 text-left text-xs text-emerald-100 shadow-md transition hover:bg-emerald-900/75 disabled:opacity-60 cursor-pointer"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <Smartphone className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block font-bold text-emerald-200 truncate">{label}</span>
              <span className="block text-[11px] text-emerald-100/80 truncate">
                {isEn
                  ? 'Add Cicalengka Life 3D to your home screen'
                  : 'Pasang ke layar utama HP seperti aplikasi'}
              </span>
            </span>
          </span>
          <Download className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
        </button>
      );
    }

    if (variant === 'settings') {
      return (
        <button
          type="button"
          onClick={() => void handleAction()}
          disabled={installing}
          className="min-h-[42px] w-full flex items-center justify-between gap-2 rounded-xl border border-emerald-500/45 bg-emerald-500/15 px-3 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-60 cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-emerald-300 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </span>
          <Download className="h-4 w-4 text-emerald-300 shrink-0" aria-hidden="true" />
        </button>
      );
    }

    if (variant === 'menuItem') {
      return (
        <button
          type="button"
          onClick={() => void handleAction()}
          disabled={installing}
          className="w-full min-h-[38px] flex items-center justify-between rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-2.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-60 cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Smartphone className="h-3.5 w-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </span>
          <Download className="h-3.5 w-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={() => void handleAction()}
        disabled={installing}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-600/90 px-3 py-2 text-xs font-bold text-white shadow-lg transition hover:bg-emerald-500 disabled:opacity-60 whitespace-nowrap cursor-pointer"
      >
        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </button>
    );
  };

  return (
    <>
      {renderButton()}

      {guideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Install Cicalengka Life 3D' : 'Cara Pasang Aplikasi di HP'}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/78 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-emerald-400/30 bg-slate-900 p-5 text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-emerald-300 shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-bold text-white">
                  {isIOS
                    ? isEn
                      ? 'Install on iPhone / iPad'
                      : 'Pasang di iPhone / iPad'
                    : isEn
                      ? 'Install on Phone (PWA)'
                      : 'Cara Pasang di HP (PWA)'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label={isEn ? 'Close' : 'Tutup'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-200">
                <li className="flex items-start gap-2">
                  <span className="font-bold text-emerald-300">1.</span>
                  <span>
                    {isEn ? 'Open this page in Safari, then tap the ' : 'Buka halaman ini di Safari, lalu ketuk tombol '}
                    <strong className="inline-flex items-center gap-1 text-white">
                      <Share className="inline h-3.5 w-3.5" aria-hidden="true" />
                      {isEn ? 'Share' : 'Bagikan (Share)'}
                    </strong>
                    {isEn ? ' button in the toolbar.' : ' di bilah bawah Safari.'}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-emerald-300">2.</span>
                  <span>
                    {isEn ? 'Scroll down and tap ' : 'Gulir ke bawah lalu pilih '}
                    <strong className="text-white">
                      {isEn ? 'Add to Home Screen' : 'Tambahkan ke Layar Utama'}
                    </strong>
                    .
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-emerald-300">3.</span>
                  <span>
                    {isEn ? 'Tap Add to launch like a native app.' : 'Ketuk Tambah agar game muncul sebagai ikon aplikasi.'}
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-200">
                <li className="flex items-start gap-2">
                  <span className="font-bold text-emerald-300">1.</span>
                  <span>
                    {isEn
                      ? 'Open the app URL directly in Chrome or Edge on your phone.'
                      : 'Buka URL game langsung di browser Chrome / Edge pada HP Anda.'}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-emerald-300">2.</span>
                  <span>
                    {isEn ? 'Tap the menu icon (⋮) and choose ' : 'Ketuk menu titik tiga (⋮) di pojok kanan atas lalu pilih '}
                    <strong className="text-white">
                      {isEn ? 'Install app / Add to Home screen' : 'Tambahkan ke layar utama / Install aplikasi'}
                    </strong>
                    .
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-emerald-300">3.</span>
                  <span>
                    {isEn
                      ? 'Confirm installation to play fullscreen without the browser bar.'
                      : 'Konfirmasi pemasangan agar game berjalan layar penuh tanpa bilah browser.'}
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="mt-4 min-h-[40px] w-full rounded-xl bg-emerald-500 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
            >
              {isEn ? 'Got it' : 'Mengerti'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
