import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, MapPin, TrainFront } from 'lucide-react';
import { callBuyTicket, callCompleteTrip } from '../firebase/api';
import { formatRupiah } from '../firebase/gameTime';
import { getDeterministicTrainState } from '../firebase/phase2ConfigCache';
import { TRAIN_CUTSCENE_SWITCH_PROGRESS } from '../world3d/TrainCutscene3D';
import type { CharacterDoc, TrainScheduleConfig, ZoneId } from '../types/game';
import { ModalShell } from './ModalShell';

interface TrainModalProps {
  open: boolean;
  character: CharacterDoc;
  schedule: TrainScheduleConfig;
  epochMs: number;
  serverNowMs: number;
  serverOffsetMs: number;
  nearStation: boolean;
  initialDestination?: ZoneId | null;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const ZONE_DISPLAY_NAMES: Record<string, string> = {
  cicalengka: 'Cicalengka',
  rancaekek: 'Rancaekek',
  bandung: 'Bandung',
  nagreg: 'Nagreg',
};

function formatZoneLabel(zoneId: string): string {
  return ZONE_DISPLAY_NAMES[zoneId] || zoneId.charAt(0).toUpperCase() + zoneId.slice(1);
}

export const TrainModal: React.FC<TrainModalProps> = ({
  open,
  character,
  schedule,
  epochMs,
  serverNowMs,
  serverOffsetMs,
  nearStation,
  initialDestination = null,
  onClose,
  onNotify,
}) => {
  const [busyZone, setBusyZone] = useState<string | null>(null);
  const [smoothNowMs, setSmoothNowMs] = useState(serverNowMs);
  const autoCompleteRef = useRef<{ ticketId: string; attempts: number; lastAttemptMs: number }>({
    ticketId: '',
    attempts: 0,
    lastAttemptMs: 0,
  });

  const trainState = getDeterministicTrainState(serverNowMs, schedule, epochMs);
  const currentZone = (character.currentZone || 'cicalengka') as ZoneId;
  const activeTrip = character.activeTrip;

  useEffect(() => {
    setSmoothNowMs(serverNowMs);
  }, [serverNowMs]);

  useEffect(() => {
    if (!activeTrip) {
      autoCompleteRef.current = { ticketId: '', attempts: 0, lastAttemptMs: 0 };
      return;
    }
    const baseServer = serverNowMs;
    const basePerf = performance.now();
    const id = window.setInterval(() => {
      setSmoothNowMs(baseServer + (performance.now() - basePerf));
    }, 80);
    return () => window.clearInterval(id);
  }, [activeTrip, serverNowMs]);

  const handleBuyTicket = async (dest: ZoneId, label: string) => {
    setBusyZone(dest);
    try {
      await callBuyTicket(dest, serverOffsetMs);
      onNotify(`Naik kereta menuju ${label}!`);
      onClose();
    } catch (err) {
      onNotify((err as Error)?.message || 'Gagal membeli tiket kereta.');
    } finally {
      setBusyZone(null);
    }
  };

  const handleCompleteTrip = useCallback(
    async (silentIfNotReady = false) => {
      setBusyZone('arrive');
      try {
        const res = await callCompleteTrip();
        const arrivedZone = String(res.currentZone || activeTrip?.toZone || '');
        onNotify(`Tiba dan turun di Stasiun ${formatZoneLabel(arrivedZone)}!`);
      } catch (err) {
        if (!silentIfNotReady) {
          onNotify((err as Error)?.message || 'Kereta masih dalam perjalanan.');
        }
      } finally {
        setBusyZone(null);
      }
    },
    [activeTrip?.toZone, onNotify]
  );

  // Turun otomatis di stasiun tujuan saat jadwal kedatangan tercapai
  useEffect(() => {
    if (!activeTrip || busyZone !== null) return;
    if (serverNowMs < activeTrip.arrivesAtMs) return;

    const ticketId = activeTrip.ticketId || `${activeTrip.departedAtMs}_${activeTrip.toZone}`;
    if (autoCompleteRef.current.ticketId !== ticketId) {
      autoCompleteRef.current = { ticketId, attempts: 0, lastAttemptMs: 0 };
    }
    const nowReal = Date.now();
    if (
      autoCompleteRef.current.attempts < 2 &&
      nowReal - autoCompleteRef.current.lastAttemptMs >= 800
    ) {
      autoCompleteRef.current.attempts += 1;
      autoCompleteRef.current.lastAttemptMs = nowReal;
      void handleCompleteTrip(autoCompleteRef.current.attempts === 1);
    }
  }, [activeTrip, busyZone, handleCompleteTrip, serverNowMs]);

  // Cutscene Perjalanan Kereta (letterbox sinematik, viewport 3D tengah tetap terbuka)
  if (activeTrip) {
    const totalMs = Math.max(1000, activeTrip.arrivesAtMs - activeTrip.departedAtMs);
    const smoothElapsed = Math.max(0, Math.min(totalMs, smoothNowMs - activeTrip.departedAtMs));
    const smoothProgress = Math.max(0, Math.min(1, smoothElapsed / totalMs));
    const pct = Math.min(100, Math.round(smoothProgress * 100));
    const remainSec = Math.max(0, Math.ceil((activeTrip.arrivesAtMs - serverNowMs) / 1000));
    const fromLabel = formatZoneLabel(activeTrip.fromZone);
    const toLabel = activeTrip.toLabel || formatZoneLabel(activeTrip.toZone);

    // Tirai transisi halus tepat saat zona 3D bertukar di TRAIN_CUTSCENE_SWITCH_PROGRESS
    const distFromSwitch = Math.abs(smoothProgress - TRAIN_CUTSCENE_SWITCH_PROGRESS);
    const wipeOpacity = distFromSwitch < 0.09 ? Math.max(0, Math.min(0.92, (1 - distFromSwitch / 0.09) * 0.95)) : 0;

    const phaseLabel =
      smoothProgress < TRAIN_CUTSCENE_SWITCH_PROGRESS
        ? `Berangkat dari Stasiun ${fromLabel}`
        : smoothProgress < 0.85
          ? `Melintas menuju Stasiun ${toLabel}`
          : `Memasuki peron Stasiun ${toLabel}`;

    return (
      <div
        className="pointer-events-none fixed inset-0 z-25 flex flex-col justify-between"
        role="dialog"
        aria-modal="true"
        aria-label="Cutscene Perjalanan Kereta KRD"
      >
        {/* Crossfade transisi perpindahan zona stasiun */}
        {wipeOpacity > 0.02 && (
          <div
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-slate-950 transition-opacity duration-150"
            style={{ opacity: wipeOpacity }}
          >
            <div className="px-6 text-center text-slate-100">
              <p className="text-xs font-semibold uppercase tracking-widest text-sky-300">
                Perpindahan Jalur Rel
              </p>
              <div className="mt-2 flex items-center justify-center gap-2.5 text-lg sm:text-xl font-bold">
                <span>Stasiun {fromLabel}</span>
                <ArrowRight className="h-5 w-5 text-sky-400" />
                <span className="text-emerald-300">Stasiun {toLabel}</span>
              </div>
            </div>
          </div>
        )}

        {/* Top Letterbox Bar */}
        <div className="relative z-20 border-b border-white/10 bg-slate-950/90 px-4 py-3 sm:px-6">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 text-slate-100">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/15 text-sky-300">
                <TrainFront className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-sky-300 truncate">
                  Kereta KRD · {fromLabel} → {toLabel}
                </p>
                <h2 className="text-sm sm:text-base font-bold text-white truncate">
                  {phaseLabel}
                </h2>
              </div>
            </div>
            <div className="shrink-0 font-mono text-xs sm:text-sm font-bold text-emerald-300 tabular-nums">
              {remainSec > 0 ? `${remainSec}d` : 'Tiba di Peron'}
            </div>
          </div>
        </div>

        {/* Bottom Letterbox Controls */}
        <div className="pointer-events-auto relative z-20 border-t border-white/10 bg-slate-950/90 px-4 py-3 sm:px-6 sm:py-3.5">
          <div className="mx-auto max-w-3xl space-y-2.5 text-slate-100">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>
                Tujuan: <strong className="text-white">Stasiun {toLabel}</strong>
              </span>
              <span className="font-mono tabular-nums text-sky-300">
                {pct}% · {remainSec > 0 ? `${remainSec} detik lagi` : 'Menurunkan penumpang'}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-lg bg-slate-800">
              <div
                className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-[width] duration-150"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-[11px] text-slate-400">
                Kamu akan otomatis turun di peron Stasiun {toLabel} saat kereta berhenti.
              </p>
              <button
                type="button"
                disabled={remainSec > 0 || busyZone !== null}
                onClick={() => void handleCompleteTrip(false)}
                className="min-h-[44px] shrink-0 rounded-xl bg-emerald-500 px-5 py-2 text-xs sm:text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-400"
              >
                {busyZone === 'arrive'
                  ? 'Turun dari kereta...'
                  : remainSec > 0
                    ? `Tiba dalam ${remainSec} detik`
                    : `Turun di Stasiun ${toLabel}`}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!open) return null;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Jadwal & Tiket Kereta"
      subtitle={
        <>
          Stasiun saat ini:{' '}
          <span className="text-sky-300 font-semibold uppercase">{formatZoneLabel(currentZone)}</span>
        </>
      }
      icon={<TrainFront className="h-4 w-4 sm:h-5 sm:w-5" />}
      iconBgClass="bg-sky-500/15 border-sky-400/35 text-sky-300"
      accentBorderClass="border-sky-500/35"
      maxWidthClass="sm:max-w-md"
    >
      <div className="p-3.5 sm:p-4 space-y-3">
        {/* Status Jadwal Deterministik */}
        <div
          className={`rounded-2xl border p-3 text-xs ${
            trainState.boardingOpen
              ? 'border-emerald-500/50 bg-emerald-950/30 text-emerald-200'
              : 'border-amber-500/45 bg-amber-950/25 text-amber-200'
          }`}
        >
          {trainState.boardingOpen ? (
            <div className="font-bold tabular-nums">
              Kereta berada di peron! Boarding terbuka ({trainState.boardingRemainSec} detik tersisa)
            </div>
          ) : (
            <div className="tabular-nums">
              Status kereta: <span className="font-bold uppercase">{trainState.phase}</span> · Tiba di peron
              dalam <span className="font-mono font-bold">{trainState.nextArrivalSec} detik</span>
            </div>
          )}
          {!nearStation && (
            <div className="mt-1 text-[11px] text-rose-300">
              Catatan: Mendekatlah ke peron/loket stasiun untuk membeli tiket kereta.
            </div>
          )}
        </div>

        <div className="space-y-2">
          {schedule.destinations.map((dest) => {
            const isHere = dest.id === currentZone;
            const isSuggested = Boolean(initialDestination && dest.id === initialDestination && !isHere);
            const disabled =
              isHere ||
              !nearStation ||
              !trainState.boardingOpen ||
              character.money < dest.ticketPrice ||
              Boolean(character.activeWorkSession) ||
              busyZone !== null;

            return (
              <div
                key={dest.id}
                className={`flex items-center justify-between gap-3 rounded-2xl border p-3 ${
                  isSuggested
                    ? 'border-amber-400 bg-amber-950/25 ring-1 ring-amber-400/40'
                    : 'border-white/10 bg-[#0D1326]/85'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white">
                    <MapPin className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                    <span>{dest.label}</span>
                    {isSuggested && (
                      <span className="rounded bg-amber-500/20 border border-amber-400/50 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                        Tujuan Kerja
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">{dest.subtitle}</p>
                  <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                    Durasi perjalanan: {dest.travelDurationSec} detik
                  </div>
                </div>
                {isHere ? (
                  <span className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 shrink-0">
                    Lokasi Ini
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => void handleBuyTicket(dest.id, dest.label)}
                    className="min-h-[42px] shrink-0 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 active:scale-95 disabled:bg-slate-800 disabled:text-slate-500 font-mono tabular-nums cursor-pointer"
                  >
                    {busyZone === dest.id ? '...' : formatRupiah(dest.ticketPrice)}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </ModalShell>
  );
};
