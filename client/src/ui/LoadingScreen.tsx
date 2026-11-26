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
    <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-2xl border border-emerald-500/30 bg-slate-900 p-6 shadow-2xl text-center">
        <div className="text-xs font-semibold tracking-wider text-emerald-400">
          {LOGIN_CONFIG.appName}
        </div>

        {welcomeUser ? (
          <div className="mt-3 flex flex-col items-center">
            {showPhoto ? (
              <img
                src={welcomeUser.photoURL!}
                alt={cleanName}
                referrerPolicy="no-referrer"
                onError={() => setPhotoFailed(true)}
                className="h-14 w-14 rounded-full border-2 border-emerald-400/60 object-cover shadow-md"
              />
            ) : (
              <div
                aria-hidden="true"
                className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-emerald-400/50 bg-emerald-500/15 text-lg font-bold text-emerald-200"
              >
                {cleanName.charAt(0).toUpperCase()}
              </div>
            )}
            <h2 className="mt-2.5 text-lg font-bold text-white">
              Wilujeng Sumping, {cleanName}
            </h2>
          </div>
        ) : (
          <h2 className="mt-1 text-lg font-bold text-white">Wilujeng Sumping</h2>
        )}

        <p className="mt-1 text-xs text-slate-400">{label}</p>

        <div className="mt-5 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            style={{ width: `${clamped}%` }}
            className="h-full bg-emerald-500 transition-all duration-300"
          />
        </div>
        <div className="mt-2 text-xs font-mono tabular-nums text-emerald-300">{clamped}%</div>
      </div>
    </div>
  );
};
