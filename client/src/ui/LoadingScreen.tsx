import React, { useState } from 'react';
import { LOGIN_CONFIG } from '../config/loginConfig';

export interface WelcomeUserInfo {
  displayName?: string | null;
  photoURL?: string | null;
}

interface LoadingScreenProps {
  progress: number;
  label?: string;
  welcomeUser?: WelcomeUserInfo | null;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  progress,
  label = 'Menyiapkan Cicalengka 3D...',
  welcomeUser = null,
}) => {
  const [photoFailed, setPhotoFailed] = useState(false);
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  const cleanName = welcomeUser?.displayName?.trim() || 'Warga Baru';
  const showPhoto = Boolean(welcomeUser?.photoURL && !photoFailed);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#081018] p-6">
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-white/14 bg-[#0D1620] shadow-[0_24px_70px_rgba(2,6,18,0.8)] text-center">
        <div className="h-1 w-full bg-emerald-400" />
        <div className="p-6">
          <div className="font-display text-xs font-bold uppercase tracking-[0.16em] text-amber-300">
            {LOGIN_CONFIG.appName}
          </div>

          {welcomeUser ? (
            <div className="mt-4 flex flex-col items-center">
              {showPhoto ? (
                <img
                  src={welcomeUser.photoURL!}
                  alt={cleanName}
                  referrerPolicy="no-referrer"
                  onError={() => setPhotoFailed(true)}
                  className="h-14 w-14 rounded-full border-2 border-emerald-400/70 object-cover shadow-md"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-emerald-400/50 bg-emerald-500/15 font-display text-lg font-bold text-emerald-200"
                >
                  {cleanName.charAt(0).toUpperCase()}
                </div>
              )}
              <h2 className="mt-3 font-display text-xl font-bold text-white">
                Wilujeng Sumping, {cleanName}
              </h2>
            </div>
          ) : (
            <h2 className="mt-2 font-display text-xl font-bold text-white">Wilujeng Sumping</h2>
          )}

          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{label}</p>

          <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              style={{ transform: `scaleX(${clamped / 100})` }}
              className="h-full w-full origin-left bg-emerald-400 transition-transform duration-300 ease-out"
            />
          </div>
          <div className="mt-2 font-mono text-xs font-semibold tabular-nums text-emerald-300">
            {clamped}%
          </div>
        </div>
      </div>
    </div>
  );
};
