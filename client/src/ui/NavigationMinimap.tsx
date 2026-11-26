import React, { useState } from 'react';
import {
  ChevronRight,
  Compass,
  LocateFixed,
  Map as MapIcon,
  Maximize2,
  Navigation,
  X,
} from 'lucide-react';
import type { CharacterDoc, PropertyDoc, VehicleDoc, ZoneId } from '../types/game';
import { NAVIGATION_FEATURE_FLAGS } from '../world3d/interactions/navigationConfig';
import type { WorldPoint2D } from '../world3d/interactions/registry';
import type { ActiveNavigationState } from '../world3d/interactions/useLocationGate';
import type { OffscreenTargetIndicator } from '../world3d/DestinationGuide3D';
import { CityMapCanvas, type MapRemotePlayerPin } from './map/CityMapCanvas';
import { ZONE_META_MAP } from './map/mapData';
import { useViewportMode } from './useViewportMode';

interface NavigationMinimapProps {
  currentZone: ZoneId;
  playerPos: WorldPoint2D;
  playerYaw?: number;
  activeNav: ActiveNavigationState | null;
  offscreenIndicator: OffscreenTargetIndicator | null;
  drivingMode?: boolean;
  vehicles?: VehicleDoc[];
  remotePlayers?: MapRemotePlayerPin[];
  activeOjek?: CharacterDoc['activeOjekRide'] | null;
  homeProperty?: PropertyDoc | null;
  visible?: boolean;
  onClose?: () => void;
  onCenterToggle?: () => void;
  onExpandMap?: () => void;
}

export const NavigationMinimap: React.FC<NavigationMinimapProps> = ({
  currentZone,
  playerPos,
  playerYaw = 0,
  activeNav,
  offscreenIndicator,
  drivingMode = false,
  vehicles = [],
  remotePlayers = [],
  activeOjek = null,
  homeProperty = null,
  visible,
  onClose,
  onCenterToggle,
  onExpandMap,
}) => {
  const { isCompactHud, isMobileLandscape } = useViewportMode();
  const [expandedOnMobile, setExpandedOnMobile] = useState(false);
  const [radarFollow, setRadarFollow] = useState(true);

  if (!NAVIGATION_FEATURE_FLAGS.MINIMAP_ENABLED) return null;

  const isControlled = typeof visible === 'boolean';
  const showFullMap = isControlled
    ? visible || Boolean(activeNav)
    : !isCompactHud || expandedOnMobile || Boolean(activeNav);

  const mapSizeClass = isMobileLandscape
    ? 'h-[96px] w-[108px]'
    : isCompactHud
      ? 'h-[120px] w-[124px]'
      : 'h-[152px] w-[156px]';

  const wrapperClass = isMobileLandscape
    ? 'fixed top-[50px] right-2 z-20'
    : isCompactHud
      ? 'fixed top-[54px] right-2 z-20'
      : 'fixed top-[56px] right-3 z-20';

  const zoneMeta = ZONE_META_MAP[currentZone];
  const minimapZoom = radarFollow ? (drivingMode ? 1.5 : 1.9) : 1;
  const navDistMeters = activeNav
    ? Math.max(
        0,
        Math.round(
          Math.hypot(
            activeNav.destination.arrivalPoint.x - playerPos.x,
            activeNav.destination.arrivalPoint.z - playerPos.z
          )
        )
      )
    : null;

  return (
    <>
      {/* Indikator Tepi Layar Saat Tujuan di Luar Jangkauan Kamera */}
      {activeNav && offscreenIndicator && offscreenIndicator.active && !offscreenIndicator.onScreen && (
        <div
          style={{
            left: `${Math.max(10, Math.min(90, offscreenIndicator.xPct))}%`,
            top: `${Math.max(16, Math.min(82, offscreenIndicator.yPct))}%`,
          }}
          className="pointer-events-none fixed -translate-x-1/2 -translate-y-1/2 z-20 flex items-center gap-1 rounded-full border border-[#F7D166]/80 bg-[#161E38]/92 px-2 py-1 text-[10px] font-bold text-[#FFFDF8] shadow-xl"
        >
          <span
            style={{ transform: `rotate(${-offscreenIndicator.angleDeg}deg)` }}
            className="inline-flex text-[#F7D166]"
          >
            <ChevronRight className="h-3.5 w-3.5 stroke-[3]" />
          </span>
          <span className="max-w-[96px] truncate">{offscreenIndicator.label}</span>
          <span className="font-mono tabular-nums text-[#7BC4EB]">
            {offscreenIndicator.distanceMeters}m
          </span>
        </div>
      )}

      {/* Minimap (Saat mode kontrol HUD aktif, tersembunyi bila visible=false kecuali ada rute aktif) */}
      {(showFullMap || !isControlled) && (
        <div className={wrapperClass}>
          {!showFullMap ? (
            <button
              type="button"
              onClick={() => setExpandedOnMobile(true)}
              className="min-h-[36px] rounded-xl flex items-center gap-1.5 border border-[#F5EFE0]/25 bg-[#161E38]/88 backdrop-blur-md px-2.5 text-[11px] font-bold text-[#FFFDF8] shadow-xl active:scale-95 cursor-pointer"
              aria-label="Buka minimap kota"
            >
              <MapIcon className="h-3.5 w-3.5 text-[#7ECBA1]" />
              <span>Peta</span>
            </button>
          ) : (
            <div className="rounded-2xl border border-[#F5EFE0]/25 bg-[#0B1222]/92 backdrop-blur-md p-1.5 shadow-[0_14px_34px_rgba(0,0,0,0.6)]">
              <div className="mb-1 flex items-center justify-between gap-1 px-1 text-[9.5px] font-bold uppercase tracking-wider text-slate-200">
                <span className="flex items-center gap-1 truncate min-w-0">
                  <Compass className="h-3 w-3 shrink-0" style={{ color: zoneMeta.accentHex }} />
                  <span className="truncate">{zoneMeta.shortLabel}</span>
                </span>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setRadarFollow((v) => !v);
                      onCenterToggle?.();
                    }}
                    className={`rounded p-1 transition-colors cursor-pointer ${
                      radarFollow ? 'text-[#38BDF8] hover:text-white' : 'text-slate-400 hover:text-white'
                    }`}
                    aria-label={radarFollow ? 'Ubah ke ikhtisar penuh zona' : 'Fokus radar pada pemain'}
                    title={radarFollow ? 'Mode Radar Mengikuti' : 'Mode Ikhtisar Kota'}
                  >
                    <LocateFixed className="h-3 w-3" />
                  </button>
                  {onExpandMap && (
                    <button
                      type="button"
                      onClick={onExpandMap}
                      className="rounded p-1 text-amber-300 hover:text-white cursor-pointer"
                      aria-label="Buka Peta Besar Interaktif"
                      title="Buka Peta Besar (G)"
                    >
                      <Maximize2 className="h-3 w-3" />
                    </button>
                  )}
                  {(onClose || isCompactHud) && !activeNav && (
                    <button
                      type="button"
                      onClick={() => {
                        if (onClose) onClose();
                        else setExpandedOnMobile(false);
                      }}
                      className="rounded p-1 text-slate-400 hover:text-white cursor-pointer"
                      aria-label="Tutup minimap"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="relative overflow-hidden rounded-xl border border-white/15 bg-[#080E1B]">
                <CityMapCanvas
                  viewedZone={currentZone}
                  playerZone={currentZone}
                  playerPos={playerPos}
                  playerYaw={playerYaw}
                  activeNav={activeNav}
                  vehicles={vehicles}
                  remotePlayers={remotePlayers}
                  activeOjek={activeOjek}
                  homeProperty={homeProperty}
                  mode="minimap"
                  zoom={minimapZoom}
                  followPlayer={radarFollow}
                  showLabels={false}
                  className={`${mapSizeClass} block ${onExpandMap ? 'cursor-pointer' : ''}`}
                  onCanvasClick={onExpandMap}
                />

                {/* Penunjuk Utara */}
                <div className="pointer-events-none absolute top-1 left-1 rounded bg-[#090D16]/80 px-1 py-0.5 text-[8px] font-black text-red-400">
                  U
                </div>

                {/* Tombol Buka Peta Besar */}
                {onExpandMap && (
                  <button
                    type="button"
                    onClick={onExpandMap}
                    className="absolute bottom-1 right-1 rounded-md bg-[#090D16]/85 border border-white/15 px-1.5 py-0.5 text-[8.5px] font-bold text-slate-100 hover:bg-[#1E293B] cursor-pointer"
                    title="Buka Peta Besar (G)"
                  >
                    Atlas · G
                  </button>
                )}
              </div>

              {/* Strip Info Rute Aktif atau Koordinat Ringkas */}
              {activeNav && navDistMeters !== null ? (
                <div className="mt-1 flex items-center justify-between gap-1 rounded-lg bg-[#0F2740] px-1.5 py-0.5 text-[9px] text-sky-100">
                  <span className="flex items-center gap-1 min-w-0 truncate font-semibold">
                    <Navigation className="h-2.5 w-2.5 text-[#38BDF8] shrink-0" />
                    <span className="truncate">{activeNav.destination.label}</span>
                  </span>
                  <span className="font-mono tabular-nums text-[#7BC4EB] shrink-0">
                    {navDistMeters}m
                  </span>
                </div>
              ) : (
                <div className="mt-1 flex items-center justify-between px-1 text-[9px] font-mono tabular-nums text-slate-400">
                  <span>
                    {playerPos.x.toFixed(0)}, {playerPos.z.toFixed(0)}
                  </span>
                  <span className="text-[8.5px] font-sans font-semibold text-slate-300">
                    {radarFollow ? 'Radar' : 'Penuh'}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
};
