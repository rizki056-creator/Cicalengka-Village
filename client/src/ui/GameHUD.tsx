import React, { useEffect, useState } from 'react';
import {
  BedDouble,
  Camera,
  ChevronDown,
  Compass,
  Globe,
  LayoutGrid,
  Map as MapIcon,
  MessageCircle,
  Moon,
  Music,
  Scale,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Users,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  getPerpetualDayClockInfo,
  type GameClockInfo,
  type RealClockInfo,
} from '../firebase/gameTime';
import { getDefaultPhase2Config } from '../firebase/phase2ConfigCache';
import {
  getVitalWarningTier,
  VITAL_LABELS_ID,
  type VitalKey,
  type WarningTier,
} from '../firebase/vitalsUiHelpers';
import type { BalanceConfig, CharacterDoc, ComputedStats, ZoneId } from '../types/game';
import { ActionTileIcon, StatusTileIcon } from './GameIcons';
import { PWAInstallButton } from './pwa/PWAInstallButton';
import { useViewportMode } from './useViewportMode';

interface GameHUDProps {
  character: CharacterDoc;
  stats: ComputedStats;
  clock: GameClockInfo;
  realClock?: RealClockInfo;
  serverNowMs: number;
  onlineCount: number;
  unpaidBillsCount?: number;
  housingNotifCount?: number;
  businessNotifCount?: number;
  auctionNotifCount?: number;
  vehicleNotifCount?: number;
  wantedLevel?: number;
  isJailed?: boolean;
  sentenceRemainingSec?: number;
  onOpenCourses: () => void;
  onOpenClinic: () => void;
  onOpenLaw?: () => void;
  balance?: BalanceConfig;
  onOpenLivingNeeds?: () => void;
  onWakeSleep: () => void;
  onOpenPhone?: () => void;
  onOpenCityMenu?: () => void;
  phoneBadgeCount?: number;
  chatOpen?: boolean;
  chatUnreadCount?: number;
  onToggleChat?: () => void;
  minimapVisible?: boolean;
  onToggleMinimap?: () => void;
  onOpenWorldMap?: () => void;
  onZoomStep?: (delta: number) => void;
  onCycleCameraMode?: () => void;
  canUseDrone?: boolean;
  anyModalOpen?: boolean;
  onToggleDrone?: () => void;
  musicEnabled?: boolean;
  musicTrackLabel?: string;
  onToggleMusic?: () => void;
}

const ZONE_LABELS: Record<ZoneId, string> = {
  cicalengka: 'Cicalengka',
  rancaekek: 'Rancaekek',
  bandung: 'Bandung',
  nagreg: 'Nagreg',
};

export const GameHUD: React.FC<GameHUDProps> = ({
  character,
  stats,
  clock,
  realClock,
  serverNowMs,
  onlineCount,
  unpaidBillsCount = 0,
  housingNotifCount = 0,
  businessNotifCount = 0,
  auctionNotifCount = 0,
  vehicleNotifCount = 0,
  wantedLevel = 0,
  isJailed = false,
  sentenceRemainingSec = 0,
  onOpenCourses,
  onOpenClinic,
  onOpenLaw,
  balance,
  onOpenLivingNeeds,
  onWakeSleep,
  onOpenPhone,
  onOpenCityMenu,
  phoneBadgeCount = 0,
  chatOpen = false,
  chatUnreadCount = 0,
  onToggleChat,
  minimapVisible = false,
  onToggleMinimap,
  onOpenWorldMap,
  onZoomStep,
  onCycleCameraMode,
  canUseDrone = true,
  anyModalOpen = false,
  onToggleDrone,
  musicEnabled = true,
  musicTrackLabel = 'Alunan Priangan',
  onToggleMusic,
}) => {
  const { isCompactHud, isMobileLandscape } = useViewportMode();
  const [foldMenuOpen, setFoldMenuOpen] = useState(false);
  const effectiveBalance = balance ?? getDefaultPhase2Config().balance;
  const effectiveRealClock = realClock ?? getPerpetualDayClockInfo(serverNowMs);

  useEffect(() => {
    if (anyModalOpen) {
      setFoldMenuOpen(false);
    }
  }, [anyModalOpen]);

  useEffect(() => {
    if (!foldMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        setFoldMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [foldMenuOpen]);

  const zone = (character.currentZone || 'cicalengka') as ZoneId;
  const clinicWait = character.activeClinic
    ? Math.max(0, Math.ceil((character.activeClinic.completesAtMs - serverNowMs) / 1000))
    : 0;
  const courseWait = character.activeCourse
    ? Math.max(0, Math.ceil((character.activeCourse.completesAtMs - serverNowMs) / 1000))
    : 0;
  const sleepWait = character.activeSleep
    ? Math.max(0, Math.ceil((character.activeSleep.completesAtMs - serverNowMs) / 1000))
    : 0;

  const cityNotifCount =
    unpaidBillsCount +
    housingNotifCount +
    businessNotifCount +
    auctionNotifCount +
    vehicleNotifCount +
    (isJailed || wantedLevel > 0 ? 1 : 0);

  const vitalTiers: Record<VitalKey, WarningTier> = {
    health: getVitalWarningTier('health', stats.health, effectiveBalance),
    hunger: getVitalWarningTier('hunger', stats.hunger, effectiveBalance),
    thirst: getVitalWarningTier('thirst', stats.thirst, effectiveBalance),
    energy: getVitalWarningTier('energy', stats.energy, effectiveBalance),
    hygiene: getVitalWarningTier('hygiene', stats.hygiene, effectiveBalance),
    mood: getVitalWarningTier('mood', stats.mood, effectiveBalance),
  };

  const urgentVitals = (['health', 'hunger', 'thirst', 'energy', 'hygiene', 'mood'] as VitalKey[])
    .filter((k) => vitalTiers[k] === 'red' || vitalTiers[k] === 'orange')
    .map((k) => `${VITAL_LABELS_ID[k]} ${Math.round(stats[k])}%`);
  const speedPct = Math.round((stats.movementSpeedMultiplier ?? 1) * 100);

  const statusBanners = (
    <>
      {character.activeSleep && (
        <button
          type="button"
          onClick={onWakeSleep}
          className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-[#7BC4EB]/70 bg-[#141C33]/92 px-2.5 py-1 text-[10.5px] font-bold text-[#FFFDF8] shadow-lg hover:bg-[#222C4D] cursor-pointer"
        >
          <BedDouble className="h-3.5 w-3.5 text-[#7BC4EB] shrink-0" />
          <span className="tabular-nums">
            {sleepWait > 0 ? `Tidur (${sleepWait}d) · Bangun` : 'Bangun dari tidur'}
          </span>
        </button>
      )}

      {character.activeClinic && (
        <button
          type="button"
          onClick={onOpenClinic}
          className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-[#86C76D]/70 bg-[#141C33]/92 px-2.5 py-1 text-[10.5px] font-semibold text-[#86C76D] shadow-lg cursor-pointer"
        >
          <ActionTileIcon kind="visit_clinic" className="h-3.5 w-3.5 shrink-0" />
          <span className="tabular-nums">
            {clinicWait > 0 ? `Klinik: ${clinicWait}d` : 'Klinik siap · Klaim'}
          </span>
        </button>
      )}

      {character.activeCourse && (
        <button
          type="button"
          onClick={onOpenCourses}
          className="pointer-events-auto rounded-xl border border-[#F7D166]/60 bg-[#141C33]/92 px-2.5 py-1 text-[10.5px] font-semibold text-[#F7D166] shadow-lg tabular-nums cursor-pointer"
        >
          {courseWait > 0 ? `Kursus: ${courseWait}d` : 'Kursus selesai · Klaim'}
        </button>
      )}

      {isJailed && onOpenLaw && (
        <button
          type="button"
          onClick={onOpenLaw}
          className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-rose-400/80 bg-rose-950/92 px-2.5 py-1 text-[10.5px] font-bold text-rose-100 shadow-lg hover:bg-rose-900 cursor-pointer"
        >
          <Scale className="h-3.5 w-3.5 text-rose-300 shrink-0" />
          <span className="font-mono tabular-nums">
            Tahanan {Math.floor(sentenceRemainingSec / 60)}:
            {String(sentenceRemainingSec % 60).padStart(2, '0')}
          </span>
        </button>
      )}

      {!isJailed && wantedLevel > 0 && onOpenLaw && (
        <button
          type="button"
          onClick={onOpenLaw}
          className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-amber-400/70 bg-[#141C33]/92 px-2.5 py-1 text-[10.5px] font-bold text-amber-300 shadow-lg cursor-pointer"
        >
          <ShieldAlert className="h-3.5 w-3.5 text-rose-400 shrink-0" />
          <span className="font-mono tabular-nums">Buronan ({Math.round(wantedLevel)})</span>
        </button>
      )}

      {stats.isCritical ? (
        <button
          type="button"
          onClick={onOpenLivingNeeds}
          className="pointer-events-auto rounded-xl border border-[#EC7C70]/80 bg-[#5C1F22]/92 px-2.5 py-1 text-[10.5px] font-semibold text-[#FFFDF8] shadow-lg hover:bg-[#712529] cursor-pointer"
        >
          Vital kritis · Cek HP
        </button>
      ) : (
        (urgentVitals.length > 0 || speedPct < 100) && (
          <button
            type="button"
            onClick={onOpenLivingNeeds}
            className="pointer-events-auto rounded-xl border border-orange-400/70 bg-[#141C33]/92 px-2.5 py-1 text-[10.5px] font-semibold text-orange-200 shadow-lg hover:bg-[#1E2949] cursor-pointer tabular-nums"
          >
            {urgentVitals.length > 0 ? urgentVitals.join(' · ') : `Gerak ${speedPct}%`}
          </button>
        )
      )}
    </>
  );

  const runFoldAction = (fn?: () => void) => {
    setFoldMenuOpen(false);
    fn?.();
  };

  return (
    <>
      <div
        className={`pointer-events-none fixed left-2 right-2 sm:left-3 sm:right-3 z-20 flex flex-col ${
          isMobileLandscape ? 'top-1.5 gap-1' : 'top-2 gap-1.5'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          {/* Kiri: Waktu WIB, Tanggal, Hari, Suasana Siang/Malam & Online Ringkas */}
          <div
            title={`${effectiveRealClock.fullDateLabel} · ${effectiveRealClock.formattedTime} WIB (${effectiveRealClock.phaseLabel})`}
            className={`pointer-events-auto bg-[#141C33]/94 border border-[#F5EFE0]/22 shadow-xl flex items-center shrink-0 ${
              isCompactHud ? 'h-9 rounded-xl px-2 gap-1.5' : 'h-10 rounded-xl px-2.5 gap-2'
            }`}
          >
            <StatusTileIcon kind="clock" className="h-4 w-4 shrink-0" />
            <div className="leading-tight">
              <div
                className={`flex items-center gap-1 font-bold text-[#FFFDF8] font-mono tabular-nums ${
                  isCompactHud ? 'text-[10.5px]' : 'text-[11.5px]'
                }`}
              >
                <span>{effectiveRealClock.formattedTime}</span>
                <span className="text-[9px] font-sans font-semibold text-amber-300">WIB</span>
                <span className="inline-flex items-center gap-0.5 text-[9.5px] font-sans font-medium text-sky-200/90">
                  <span className="text-slate-500">·</span>
                  {effectiveRealClock.isNight ? (
                    <Moon className="h-2.5 w-2.5 text-indigo-300 shrink-0" />
                  ) : (
                    <Sun className="h-2.5 w-2.5 text-amber-300 shrink-0" />
                  )}
                  <span>{effectiveRealClock.phaseLabel}</span>
                </span>
                <span className="hidden lg:inline font-sans text-[10px] font-medium text-sky-200">
                  · {ZONE_LABELS[zone]}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[9px] text-slate-300">
                <span className="font-medium sm:hidden">{effectiveRealClock.compactLabel}</span>
                <span className="hidden sm:inline font-medium">
                  {effectiveRealClock.fullDateLabel}
                </span>
                <span className="flex items-center gap-0.5 text-[#86C76D] font-semibold font-mono tabular-nums">
                  <Users className="h-2.5 w-2.5" />
                  {onlineCount}
                </span>
              </div>
            </div>
          </div>

          {/* Tengah Desktop Lebar: Banner Status Aktif */}
          {!isCompactHud && (
            <div className="hidden xl:flex flex-1 min-w-0 flex-wrap items-center justify-center gap-1.5">
              {statusBanners}
            </div>
          )}

          {/* Kanan: Tombol Musik, Chat, HP Pintar (Pusat Statistik/Kota/Pengaturan), & Menu Lipat */}
          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 shrink-0 ml-auto">
            {onToggleMusic && (
              <button
                type="button"
                onClick={() => {
                  setFoldMenuOpen(false);
                  onToggleMusic();
                }}
                className={`relative border flex items-center justify-center gap-1 shadow-xl active:scale-95 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isCompactHud
                    ? 'h-9 w-9 rounded-xl px-0 text-[10.5px] font-bold'
                    : 'h-10 rounded-xl px-2.5 text-[11px] font-bold'
                } ${
                  musicEnabled
                    ? 'bg-[#141C33]/94 border-amber-400/50 text-amber-200 hover:bg-[#1B2542]'
                    : 'bg-[#141C33]/92 border-[#F5EFE0]/20 text-slate-400 hover:text-slate-200 hover:bg-[#1B2542]'
                }`}
                aria-label={musicEnabled ? 'Matikan Musik Latar' : 'Nyalakan Musik Latar'}
                aria-pressed={musicEnabled}
                title={
                  musicEnabled
                    ? `Musik Aktif: ${musicTrackLabel} (Klik untuk matikan)`
                    : 'Musik Latar Mati (Klik untuk nyalakan)'
                }
              >
                {musicEnabled ? (
                  <Music className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                )}
                {!isCompactHud && <span className="hidden md:inline">Musik</span>}
              </button>
            )}

            {onToggleChat && (
              <button
                type="button"
                onClick={() => {
                  setFoldMenuOpen(false);
                  onToggleChat();
                }}
                className={`relative border flex items-center justify-center gap-1 shadow-xl active:scale-95 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isCompactHud
                    ? 'h-9 rounded-xl px-2 text-[10.5px] font-bold'
                    : 'h-10 rounded-xl px-2.5 text-[11px] font-bold'
                } ${
                  chatOpen
                    ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                    : 'bg-[#141C33]/94 border-[#F5EFE0]/22 text-[#FFFDF8] hover:bg-[#1B2542]'
                }`}
                aria-label={chatOpen ? 'Tutup Chat Warga' : 'Buka Chat Warga'}
                aria-pressed={chatOpen}
                title="Chat Warga"
              >
                <MessageCircle
                  className={`h-3.5 w-3.5 shrink-0 ${chatOpen ? 'text-slate-950' : 'text-[#86C76D]'}`}
                />
                <span>Chat</span>
                {!chatOpen && chatUnreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#EC7C70] border border-[#141C33] text-[9px] font-bold text-white flex items-center justify-center tabular-nums">
                    {chatUnreadCount > 9 ? '9+' : chatUnreadCount}
                  </span>
                )}
              </button>
            )}

            {onOpenPhone && (
              <button
                type="button"
                onClick={() => {
                  setFoldMenuOpen(false);
                  onOpenPhone();
                }}
                className={`relative bg-[#141C33]/94 border border-[#3BA9A4]/60 flex items-center justify-center gap-1 text-[#FFFDF8] hover:bg-[#1B2542] shadow-xl whitespace-nowrap shrink-0 active:scale-95 cursor-pointer ${
                  isCompactHud
                    ? 'h-9 rounded-xl px-2.5 text-[10.5px] font-bold'
                    : 'h-10 rounded-xl px-3 text-[11px] font-bold'
                }`}
                aria-label="Buka HP Pintar"
                title={isCompactHud ? 'HP Pintar' : 'Buka HP Pintar (P / M untuk Menu Kota)'}
              >
                <Smartphone className="h-3.5 w-3.5 text-[#7ECBA1] shrink-0" />
                <span>
                  HP<span className="hidden sm:inline"> Pintar</span>
                </span>
                {phoneBadgeCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#EC7C70] border border-[#141C33] text-[9px] font-bold text-white flex items-center justify-center tabular-nums">
                    {phoneBadgeCount > 9 ? '9+' : phoneBadgeCount}
                  </span>
                )}
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setFoldMenuOpen((v) => !v)}
                className={`relative border flex items-center justify-center gap-1 shadow-xl active:scale-95 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isCompactHud
                    ? 'h-9 rounded-xl px-2 text-[10.5px] font-bold'
                    : 'h-10 rounded-xl px-2.5 text-[11px] font-bold'
                } ${
                  foldMenuOpen
                    ? 'bg-[#3BA9A4] border-[#7ECBA1] text-[#0D1326]'
                    : 'bg-[#141C33]/94 border-[#F5EFE0]/22 text-[#FFFDF8] hover:bg-[#1B2542]'
                }`}
                aria-label={foldMenuOpen ? 'Tutup menu lipat' : 'Buka menu lipat'}
                aria-expanded={foldMenuOpen}
                title="Menu Lipat (Peta, Zoom, Kamera, Menu Kota)"
              >
                {foldMenuOpen ? (
                  <X className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#F7D166] shrink-0" />
                )}
                <span className="hidden sm:inline">Lipat</span>
                <ChevronDown
                  className={`h-3 w-3 shrink-0 transition-transform ${
                    foldMenuOpen ? 'rotate-180' : ''
                  }`}
                />
                {!foldMenuOpen && cityNotifCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#F7D166] border border-[#141C33] text-[9px] font-bold text-[#0D1326] flex items-center justify-center tabular-nums">
                    {cityNotifCount > 9 ? '9+' : cityNotifCount}
                  </span>
                )}
              </button>

              {/* Menu Lipat: Kontrol Layar Cepat & Jalan Pintas Menu Kota */}
              {foldMenuOpen && (
                <>
                  <div
                    onClick={() => setFoldMenuOpen(false)}
                    className="fixed inset-0 z-20"
                    aria-hidden="true"
                  />
                  <div
                    role="menu"
                    aria-label="Menu Lipat Kontrol Layar"
                    className="absolute right-0 top-[calc(100%+6px)] z-30 w-[232px] rounded-2xl border border-[#F5EFE0]/25 bg-[#141C33]/97 p-2 shadow-2xl space-y-1.5"
                  >
                    <div className="px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                      Kontrol Tampilan
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {onToggleMinimap && (
                        <button
                          type="button"
                          onClick={() => runFoldAction(onToggleMinimap)}
                          className={`min-h-[38px] flex items-center gap-1.5 rounded-xl border px-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                            minimapVisible
                              ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                              : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
                          }`}
                        >
                          <MapIcon className="h-3.5 w-3.5 text-[#7ECBA1] shrink-0" />
                          <span className="truncate">{minimapVisible ? 'Tutup Peta' : 'Peta Mini'}</span>
                        </button>
                      )}
                      {onCycleCameraMode && (
                        <button
                          type="button"
                          onClick={() => runFoldAction(onCycleCameraMode)}
                          className="min-h-[38px] flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2 text-[11px] font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                        >
                          <Camera className="h-3.5 w-3.5 text-[#7BC4EB] shrink-0" />
                          <span className="truncate">Kamera</span>
                        </button>
                      )}
                      {onZoomStep && (
                        <>
                          <button
                            type="button"
                            onClick={() => onZoomStep(-1.5)}
                            className="min-h-[38px] flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2 text-[11px] font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                          >
                            <ZoomIn className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                            <span className="truncate">Zoom +</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onZoomStep(1.5)}
                            className="min-h-[38px] flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2 text-[11px] font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                          >
                            <ZoomOut className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                            <span className="truncate">Zoom -</span>
                          </button>
                        </>
                      )}
                    </div>

                    {(canUseDrone && onToggleDrone) || onOpenWorldMap || onOpenCityMenu ? (
                      <div className="border-t border-white/10 pt-1.5 space-y-1">
                        {onOpenWorldMap && (
                          <button
                            type="button"
                            onClick={() => runFoldAction(onOpenWorldMap)}
                            className="w-full min-h-[38px] flex items-center justify-between rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/15 px-2.5 text-[11px] font-bold text-[#E0F2FE] hover:bg-[#38BDF8]/25 cursor-pointer"
                          >
                            <span className="flex items-center gap-1.5">
                              <Globe className="h-3.5 w-3.5 text-[#38BDF8] shrink-0" />
                              <span>Peta Kota Interaktif</span>
                            </span>
                            <span className="text-[9.5px] font-mono text-sky-300">G</span>
                          </button>
                        )}
                        {canUseDrone && onToggleDrone && (
                          <button
                            type="button"
                            onClick={() => runFoldAction(onToggleDrone)}
                            className="w-full min-h-[38px] flex items-center justify-between rounded-xl border border-[#7BC4EB]/35 bg-[#7BC4EB]/12 px-2.5 text-[11px] font-semibold text-sky-100 hover:bg-[#7BC4EB]/22 cursor-pointer"
                          >
                            <span className="flex items-center gap-1.5">
                              <Compass className="h-3.5 w-3.5 text-[#7BC4EB] shrink-0" />
                              <span>Drone Udara</span>
                            </span>
                            <span className="text-[9.5px] font-mono text-sky-300">V</span>
                          </button>
                        )}
                        {onOpenCityMenu && (
                          <button
                            type="button"
                            onClick={() => runFoldAction(onOpenCityMenu)}
                            className="w-full min-h-[38px] flex items-center justify-between rounded-xl border border-[#F7D166]/40 bg-[#F7D166]/14 px-2.5 text-[11px] font-bold text-[#F7D166] hover:bg-[#F7D166]/24 cursor-pointer"
                          >
                            <span className="flex items-center gap-1.5">
                              <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
                              <span>Menu Kota (HP)</span>
                            </span>
                            {cityNotifCount > 0 ? (
                              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#EC7C70] text-[9.5px] font-bold text-white flex items-center justify-center tabular-nums">
                                {cityNotifCount > 9 ? '9+' : cityNotifCount}
                              </span>
                            ) : (
                              <span className="text-[9.5px] font-mono text-amber-200/80">M</span>
                            )}
                          </button>
                        )}
                        <PWAInstallButton variant="menuItem" />
                      </div>
                    ) : (
                      <PWAInstallButton variant="menuItem" />
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Banner Status Antrean Klinik / Kursus / Tidur / Vital Kritis */}
        <div
          className={`flex flex-wrap gap-1 ${
            isCompactHud
              ? isMobileLandscape
                ? 'justify-center px-[160px]'
                : 'justify-start'
              : 'justify-center xl:hidden'
          }`}
        >
          {statusBanners}
        </div>
      </div>
    </>
  );
};
