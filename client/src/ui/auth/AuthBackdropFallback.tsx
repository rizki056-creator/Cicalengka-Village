import React from 'react';
import { LOGIN_CONFIG } from '../../config/loginConfig';

interface AuthBackdropFallbackProps {
  reducedMotion?: boolean;
  isNightPhase?: boolean;
}

/**
 * Latar 2D parallax ringan sebagai fallback otomatis saat perangkat lambat (<22 FPS),
 * mode Hemat Daya aktif, WebGL tidak tersedia, atau prefers-reduced-motion aktif.
 */
export const AuthBackdropFallback: React.FC<AuthBackdropFallbackProps> = ({
  reducedMotion = false,
  isNightPhase = false,
}) => {
  const dioramaSrc = LOGIN_CONFIG.scene.fallbackBackdropImage;
  const stationSrc = LOGIN_CONFIG.scene.fallbackStationImage;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* Gradien langit tropis Bandung Timur */}
      <div
        className={`absolute inset-0 transition-colors duration-1000 ${
          isNightPhase
            ? 'bg-gradient-to-b from-[#161E38] via-[#24325B] to-[#1A243B]'
            : 'bg-gradient-to-b from-[#3A84B8] via-[#9CD3EC] to-[#E6C596]'
        }`}
      />

      {/* Lapisan ilustrasi diorama kota Cicalengka */}
      <img
        src={dioramaSrc}
        alt=""
        loading="eager"
        className={`absolute inset-0 h-full w-full object-cover object-center opacity-55 ${
          reducedMotion ? '' : 'transition-transform duration-[8000ms] ease-out scale-[1.03]'
        }`}
      />

      {/* Lapisan detail Stasiun Kolonial Cicalengka di sisi kiri */}
      <img
        src={stationSrc}
        alt=""
        loading="eager"
        className="hidden lg:block absolute -left-10 bottom-0 h-[70%] w-auto object-contain opacity-30 mix-blend-luminosity"
      />

      {/* Vignette hangat untuk menjaga kontras keterbacaan kartu masuk */}
      <div
        className={`absolute inset-0 ${
          isNightPhase
            ? 'bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-slate-950/45'
            : 'bg-gradient-to-t from-slate-950/85 via-slate-900/45 to-slate-900/35'
        }`}
      />
    </div>
  );
};
