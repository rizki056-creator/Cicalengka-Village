import React from 'react';
import { Briefcase, Coffee, Hand, LogOut, MapPin, Package, ReceiptText, Timer } from 'lucide-react';
import {
  getNextActionableStop,
  normalizeRuteBatch,
} from '../../../functions/src/helpers/ruteArmadaRuntime';
import {
  normalizePolisiTkpTask,
  normalizePolisiTrafficTask,
} from '../../../functions/src/helpers/polisiPatroliRuntime';
import {
  normalizeGedungSateArchive,
  normalizePropertiTour,
} from '../../../functions/src/helpers/administrasiPropertiRuntime';
import workSystemJson from '../../../functions/src/config/workSystem.json';
import type { WorkSessionDoc } from '../types/game';
import type { CarriedWorkObject } from '../world3d/work/workTypes';
import { useViewportMode } from './useViewportMode';

interface TutorialConfigEntry {
  mentorName: string;
  intro: string;
  zeroPayNote: string;
  steps: string[];
}

interface WorkShiftHUDProps {
  session: WorkSessionDoc;
  rankTitle?: string;
  nowMs: number;
  idleTimeoutSec?: number;
  carriedObject?: CarriedWorkObject | null;
  hintsEnabled?: boolean;
  highContrastMode?: boolean;
  largeTextMode?: boolean;
  busy?: boolean;
  onToggleBreak: () => void;
  onClockOut: () => void;
  onOpenPayslip?: () => void;
  onDropCarried?: () => void;
}

function formatDurationClock(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const WorkShiftHUD: React.FC<WorkShiftHUDProps> = ({
  session,
  rankTitle,
  nowMs,
  idleTimeoutSec = 120,
  carriedObject = null,
  hintsEnabled = true,
  highContrastMode = false,
  largeTextMode = false,
  busy = false,
  onToggleBreak,
  onClockOut,
  onOpenPayslip,
  onDropCarried,
}) => {
  const { isCompactHud, isMobileLandscape } = useViewportMode();

  if (session.status === 'claimed' || session.status === 'abandoned') {
    return null;
  }

  const totalElapsedMs = Math.max(0, nowMs - session.clockInAtMs);
  const currentBreakMs =
    session.mode === 'break' && session.breakStartedAtMs
      ? Math.max(0, nowMs - session.breakStartedAtMs)
      : 0;
  const activeSec = Math.max(
    0,
    Math.round((totalElapsedMs - (session.totalBreakMs || 0) - currentBreakMs) / 1000)
  );
  const idleSec = Math.max(0, Math.round((nowMs - (session.lastEventAtMs || session.lastActiveAtMs || session.clockInAtMs)) / 1000));
  const showIdleWarning =
    !session.isTraining &&
    session.status === 'working' &&
    session.mode === 'active' &&
    idleSec >= Math.max(30, idleTimeoutSec - 35);

  const awaitingClaim = session.status === 'awaiting_claim';
  const isBreak = session.mode === 'break';
  const tutorialEntry = session.isTraining
    ? ((workSystemJson as unknown as { tutorials?: Record<string, TutorialConfigEntry> }).tutorials?.[
        session.runtimeFamily
      ] ?? null)
    : null;
  const currentTutorialStep =
    tutorialEntry && tutorialEntry.steps.length > 0
      ? tutorialEntry.steps[Math.min(session.counters.unitsDone, tutorialEntry.steps.length - 1)]
      : null;

  return (
    <div
      className={`pointer-events-auto fixed left-2.5 z-20 ${
        isMobileLandscape
          ? 'top-14 max-w-[min(290px,calc(100vw-20px))]'
          : isCompactHud
            ? 'top-24 max-w-[min(320px,calc(100vw-20px))]'
            : 'top-20 max-w-[360px]'
      } rounded-2xl border ${
        highContrastMode
          ? 'border-[#FFFDF8] bg-[#0B1020]/98 ring-2 ring-[#F7D166]/60'
          : 'border-[#F5EFE0]/25 bg-[#141C33]/92'
      } backdrop-blur-md text-[#FFFDF8] shadow-xl ${largeTextMode ? 'text-[13px]' : ''}`}
    >
      <div className="px-3 py-2 space-y-1.5">
        {/* Baris atas: judul pekerjaan + status */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Briefcase className="h-3.5 w-3.5 text-[#F7D166] shrink-0" />
            <div className="min-w-0">
              <div className="truncate text-[11.5px] font-bold leading-tight">
                {session.jobTitle}
              </div>
              {rankTitle && !isCompactHud && (
                <div className="truncate text-[10px] text-slate-300 leading-tight">{rankTitle}</div>
              )}
            </div>
          </div>

          <span
            className={`shrink-0 rounded-lg border px-1.5 py-0.5 text-[10px] font-bold ${
              awaitingClaim
                ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                : isBreak
                  ? 'border-amber-300/50 bg-amber-500/20 text-amber-200'
                  : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
            }`}
          >
            {awaitingClaim ? 'Siap Klaim' : isBreak ? 'Istirahat' : 'Bekerja'}
          </span>
        </div>

        {/* Baris statistik ringkas */}
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-white/5 px-2 py-1 text-center">
          <div>
            <div className="text-[9px] text-slate-400 flex items-center justify-center gap-0.5">
              <Timer className="h-2.5 w-2.5" />
              Waktu
            </div>
            <div className="font-mono text-[10.5px] font-bold tabular-nums">
              {formatDurationClock(activeSec)}
            </div>
          </div>
          <div>
            <div className="text-[9px] text-slate-400">Hasil</div>
            <div className="font-mono text-[10.5px] font-bold tabular-nums text-emerald-300">
              {session.counters.unitsDone} unit
            </div>
          </div>
          <div>
            <div className="text-[9px] text-slate-400">Mutu</div>
            <div className="font-mono text-[10.5px] font-bold tabular-nums text-sky-300">
              {session.wagePreview.qualityScore}%
            </div>
          </div>
          <div>
            <div className="text-[9px] text-slate-400">Upah</div>
            <div className="font-mono text-[10.5px] font-bold tabular-nums text-[#F7D166]">
              {session.wagePreview.netPay > 0
                ? `${Math.round(session.wagePreview.netPay / 1000)}rb`
                : 'Rp 0'}
            </div>
          </div>
        </div>

        {/* Banner Mentor Latihan Hari Pertama */}
        {tutorialEntry && (
          <div className="rounded-xl border border-[#F7D166]/45 bg-[#F7D166]/12 px-2.5 py-1.5 space-y-0.5">
            <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold text-[#F7D166]">
              <span>Mentor: {tutorialEntry.mentorName}</span>
              <span className="rounded bg-[#F7D166]/20 px-1.5 py-0.5 text-[9px] uppercase">
                Latihan Rp 0
              </span>
            </div>
            {currentTutorialStep && (
              <div className="text-[10px] leading-snug text-[#FFFDF8]">{currentTutorialStep}</div>
            )}
            <div className="text-[9.5px] text-amber-200/85">{tutorialEntry.zeroPayNote}</div>
          </div>
        )}

        {/* Indikator benda yang sedang dibawa di tangan */}
        {carriedObject && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300/35 bg-amber-500/15 px-2 py-1">
            <div className="flex items-center gap-1.5 min-w-0 text-[10.5px] font-semibold text-amber-100">
              <Package className="h-3.5 w-3.5 text-amber-300 shrink-0" />
              <span className="truncate">{carriedObject.label}</span>
            </div>
            {onDropCarried && (
              <button
                type="button"
                onClick={onDropCarried}
                disabled={busy}
                className="shrink-0 flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-white/20 active:scale-95 cursor-pointer"
              >
                <Hand className="h-2.5 w-2.5" />
                Taruh
              </button>
            )}
          </div>
        )}

        {/* Info rute armada & setoran tunai COD */}
        {hintsEnabled && session.runtimeFamily === 'rute_armada' && (() => {
          const ruteBatch = normalizeRuteBatch(session.state?.ruteBatch);
          const pendingCount = ruteBatch
            ? ruteBatch.stops.filter((s) => s.status === 'pending').length
            : 0;
          const needsReturCount = ruteBatch
            ? ruteBatch.stops.filter((s) => s.status === 'needs_return').length
            : 0;
          const nextStop = getNextActionableStop(ruteBatch);
          return (
            <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 px-2 py-1 text-[10px] space-y-0.5">
              <div className="flex items-center justify-between gap-2 text-sky-100">
                <span className="flex items-center gap-1 truncate font-semibold">
                  <MapPin className="h-3 w-3 text-sky-300 shrink-0" />
                  <span className="truncate">
                    {needsReturCount > 0
                      ? 'Bawa Paket Retur ke Pos Kurir'
                      : nextStop
                        ? `Tujuan (${pendingCount}): ${nextStop.label}`
                        : 'Muat Batch / Setor di Pangkalan'}
                  </span>
                </span>
                {(session.codCash || 0) > 0 && (
                  <span className="shrink-0 font-mono font-bold text-[#F7D166]">
                    COD {Math.round(session.codCash / 1000)}rb
                  </span>
                )}
              </div>
            </div>
          );
        })()}

        {/* Info tugas polisi_patroli (perlengkapan, target patroli/TKP, & integritas) */}
        {hintsEnabled && session.runtimeFamily === 'polisi_patroli' && (() => {
          const gearReady = Boolean(session.state?.gearEquipped);
          const integrity = Math.round(Number(session.state?.integrityScore ?? 100));
          const trafficTask = normalizePolisiTrafficTask(session.state?.trafficTask);
          const tkpTask = normalizePolisiTkpTask(session.state?.tkpTask);
          const activeLabel = !gearReady
            ? 'Ambil Radar & HT di Lemari Polsek'
            : tkpTask?.status === 'pending'
              ? `TKP: ${tkpTask.title}`
              : trafficTask?.status === 'pending'
                ? `Patroli: ${trafficTask.spotLabel}`
                : 'SPKT Meja Penyidik / Patroli';
          return (
            <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 px-2 py-1 text-[10px]">
              <div className="flex items-center justify-between gap-2 text-sky-100">
                <span className="flex items-center gap-1 truncate font-semibold">
                  <MapPin className="h-3 w-3 text-sky-300 shrink-0" />
                  <span className="truncate">{activeLabel}</span>
                </span>
                <span
                  className={`shrink-0 font-mono font-bold ${
                    integrity >= 80
                      ? 'text-emerald-300'
                      : integrity >= 55
                        ? 'text-amber-300'
                        : 'text-rose-300'
                  }`}
                >
                  Int {integrity}%
                </span>
              </div>
            </div>
          );
        })()}

        {/* Info tugas administrasi_properti (Kantor Agen & Gedung Sate) */}
        {hintsEnabled && session.runtimeFamily === 'administrasi_properti' && (() => {
          if (session.workplaceId === 'gedung_sate') {
            const arc = normalizeGedungSateArchive(session.state?.gedungSateArchive);
            return (
              <div className="rounded-xl border border-teal-400/25 bg-teal-500/10 px-2 py-1 text-[10px]">
                <div className="flex items-center justify-between gap-2 text-teal-100">
                  <span className="truncate font-semibold">
                    {arc?.pickedFromRack
                      ? `Verifikasi di Meja: ${arc.dossierCode}`
                      : `Ambil Berkas ${arc?.dossierCode || 'Dinas'} di Rak`}
                  </span>
                </div>
              </div>
            );
          }
          const tour = normalizePropertiTour(session.state?.propertiTour);
          const doneCount = tour ? tour.checkpoints.filter((c) => c.inspected).length : 0;
          const totalCount = tour ? tour.checkpoints.length : 0;
          return (
            <div className="rounded-xl border border-teal-400/25 bg-teal-500/10 px-2 py-1 text-[10px]">
              <div className="flex items-center justify-between gap-2 text-teal-100">
                <span className="flex items-center gap-1 truncate font-semibold">
                  <MapPin className="h-3 w-3 text-teal-300 shrink-0" />
                  <span className="truncate">
                    {!tour
                      ? 'Ambil Map Klien di Rak Arsip'
                      : tour.readyToClose
                        ? 'Kembali ke Meja Konsultasi (Closing)'
                        : `Survei: ${tour.propertyName}`}
                  </span>
                </span>
                {tour && (
                  <span className="shrink-0 font-mono font-bold text-[#F7D166]">
                    {doneCount}/{totalCount}
                  </span>
                )}
              </div>
            </div>
          );
        })()}

        {/* Peringatan batas diam (anti-AFK) */}
        {showIdleWarning && (
          <div className="rounded-xl border border-rose-400/50 bg-rose-500/15 px-2 py-1 text-[10px] font-medium text-rose-200">
            Segera layani tugas — diam melebihi {idleTimeoutSec}d tidak dihitung gaji.
          </div>
        )}

        {/* Tombol kontrol shift yang ringkas */}
        <div className="flex items-center gap-1.5">
          {awaitingClaim ? (
            <button
              type="button"
              disabled={busy}
              onClick={onOpenPayslip}
              className="flex-1 min-h-[34px] flex items-center justify-center gap-1.5 rounded-xl bg-[#2D7A4E] hover:bg-[#35905C] px-2.5 py-1 text-[11px] font-bold text-white shadow active:scale-95 disabled:opacity-60 cursor-pointer"
            >
              <ReceiptText className="h-3.5 w-3.5 shrink-0" />
              <span>{session.isTraining ? 'Selesaikan Latihan (Rp 0)' : 'Buka Slip & Klaim Gaji'}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={onToggleBreak}
                className={`flex-1 min-h-[32px] flex items-center justify-center gap-1 rounded-xl border px-2 py-1 text-[10.5px] font-bold active:scale-95 disabled:opacity-60 cursor-pointer ${
                  isBreak
                    ? 'border-emerald-300/60 bg-emerald-600/80 text-white hover:bg-emerald-500'
                    : 'border-white/15 bg-white/10 text-slate-100 hover:bg-white/20'
                }`}
              >
                <Coffee className="h-3 w-3 shrink-0" />
                <span>{isBreak ? 'Lanjut Kerja' : 'Istirahat'}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onClockOut}
                className="flex-1 min-h-[32px] flex items-center justify-center gap-1 rounded-xl border border-rose-300/40 bg-rose-600/85 hover:bg-rose-500 px-2 py-1 text-[10.5px] font-bold text-white active:scale-95 disabled:opacity-60 cursor-pointer"
              >
                <LogOut className="h-3 w-3 shrink-0" />
                <span>Absen Pulang</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
