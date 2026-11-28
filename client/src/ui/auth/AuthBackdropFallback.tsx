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
            ? 'bg-gradient-to-b from-[#111B33] via-[#1D2D52] to-[#0B1322]'
            : 'bg-gradient-to-b from-[#3B8CC4] via-[#9AD4EE] to-[#E6C99B]'
        }`}
      />

      {/* Lapisan ilustrasi diorama kota Cicalengka */}
      <img
        src={dioramaSrc}
        alt=""
        loading="eager"
        className={`absolute inset-0 h-full w-full object-cover object-center opacity-90 ${
          reducedMotion ? '' : 'transition-transform duration-[8000ms] ease-out scale-[1.02]'
        }`}
      />

      {/* Lapisan detail Stasiun Kolonial Cicalengka di sisi kiri */}
      <img
        src={stationSrc}
        alt=""
        loading="eager"
        className="hidden xl:block absolute -left-8 bottom-0 h-[56%] w-auto object-contain opacity-25 mix-blend-soft-light"
      />

      {/* Scrim terarah: menjaga diorama tengah tetap terang sementara area teks tetap kontras */}
      <div
        className={`absolute inset-0 ${
          isNightPhase
            ? 'bg-gradient-to-t from-[#070E16]/95 via-[#070E16]/45 to-[#070E16]/50 lg:bg-gradient-to-r lg:from-[#070E16]/85 lg:via-[#070E16]/35 lg:to-[#070E16]/65'
            : 'bg-gradient-to-t from-[#070E16]/92 via-[#070E16]/35 to-[#070E16]/35 lg:bg-gradient-to-r lg:from-[#070E16]/82 lg:via-[#070E16]/25 lg:to-[#070E16]/55'
        }`}
      />
      <div className="hidden lg:block absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#070E16]/88 via-[#070E16]/35 to-transparent" />
    </div>
  );
};
