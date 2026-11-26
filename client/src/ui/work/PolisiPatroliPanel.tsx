import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BadgeAlert,
  Car,
  CheckCircle2,
  ClipboardList,
  Gauge,
  Radio,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  getPolisiConfig,
  normalizePolisiSpktCase,
  normalizePolisiTkpTask,
  normalizePolisiTrafficTask,
  type PolisiSpktSubmission,
  type PolisiTkpSubmission,
  type PolisiTrafficSubmission,
} from '../../../../functions/src/helpers/polisiPatroliRuntime';
import type { WorkSessionDoc } from '../../types/game';

export type PolisiPanelMode = 'spkt' | 'traffic' | 'tkp';

interface PolisiPatroliPanelProps {
  open: boolean;
  mode: PolisiPanelMode;
  openedAtMs: number;
  session: WorkSessionDoc | null;
  busy?: boolean;
  onSubmitSpkt: (submission: PolisiSpktSubmission) => Promise<void>;
  onSubmitTraffic: (submission: PolisiTrafficSubmission) => Promise<void>;
  onSubmitTkp: (submission: PolisiTkpSubmission) => Promise<void>;
  onClose: () => void;
}

export const PolisiPatroliPanel: React.FC<PolisiPatroliPanelProps> = ({
  open,
  mode,
  openedAtMs,
  session,
  busy = false,
  onSubmitSpkt,
  onSubmitTraffic,
  onSubmitTkp,
  onClose,
}) => {
  const cfg = getPolisiConfig();
  const spktCase = normalizePolisiSpktCase(session?.state?.spktCase);
  const trafficTask = normalizePolisiTrafficTask(session?.state?.trafficTask);
  const tkpTask = normalizePolisiTkpTask(session?.state?.tkpTask);
  const integrityScore = Math.round(Number(session?.state?.integrityScore ?? 100));

  const [selectedSpktOption, setSelectedSpktOption] = useState<string>('');
  const [selectedTkpChoice, setSelectedTkpChoice] =
    useState<PolisiTkpSubmission['choice']>('mediasi_damai');

  useEffect(() => {
    if (!open) return;
    setSelectedSpktOption(spktCase?.options?.[0]?.id || '');
    if (tkpTask?.recommendedChoice) {
      setSelectedTkpChoice('mediasi_damai');
    }
  }, [open, spktCase?.caseId, tkpTask?.tkpId]);

  if (!open || !session) return null;

  const overSpeed =
    trafficTask ? trafficTask.measuredSpeedKmh > trafficTask.speedLimitKmh : false;
  const speedDiff = trafficTask
    ? trafficTask.measuredSpeedKmh - trafficTask.speedLimitKmh
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm">
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden rounded-2xl border border-[#F5EFE0]/25 bg-[#141C33] text-[#FFFDF8] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#1B2542] px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            {mode === 'spkt' ? (
              <ClipboardList className="h-5 w-5 text-[#F7D166] shrink-0" />
            ) : mode === 'traffic' ? (
              <Gauge className="h-5 w-5 text-sky-400 shrink-0" />
            ) : (
              <Radio className="h-5 w-5 text-amber-400 shrink-0" />
            )}
            <div className="min-w-0">
              <div className="truncate text-sm font-bold">
                {mode === 'spkt'
                  ? 'Meja Penyidik & Pelayanan SPKT Polsek'
                  : mode === 'traffic'
                    ? 'Handheld Radar Gun & E-Tilang Patroli'
                    : 'Penanganan TKP & Ketertiban Lapangan'}
              </div>
              <div className="truncate text-[11px] text-slate-300">
                Integritas Dinas: {integrityScore}% · Skor Shift {session.wagePreview.qualityScore}%
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-4 py-3 space-y-3 text-xs">
          {mode === 'spkt' && (
            <>
              {!spktCase ? (
                <div className="rounded-xl border border-white/15 bg-white/5 p-3 text-slate-300">
                  Belum ada berkas laporan SPKT aktif.
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-sky-400/30 bg-sky-500/10 p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sky-200">{spktCase.title}</span>
                      <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[11px] text-[#F7D166]">
                        {spktCase.docCode}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Pemohon: <span className="font-semibold text-white">{spktCase.applicantRole}</span>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-slate-900/50 px-2.5 py-2 text-[11px] text-amber-100">
                      Prosedur SPKT: {spktCase.checklistHint}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-slate-300">
                      Pilih Tindakan Penyidikan Resmi
                    </div>
                    {spktCase.options.map((opt) => {
                      const active = selectedSpktOption === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSelectedSpktOption(opt.id)}
                          disabled={busy}
                          className={`w-full flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                            active
                              ? 'border-[#F7D166] bg-[#F7D166]/15 text-white'
                              : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                          }`}
                        >
                          <CheckCircle2
                            className={`h-4 w-4 shrink-0 ${
                              active ? 'text-[#F7D166]' : 'text-slate-500'
                            }`}
                          />
                          <span className="font-medium leading-snug">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}

          {mode === 'traffic' && (
            <>
              {!trafficTask ? (
                <div className="rounded-xl border border-white/15 bg-white/5 p-3 text-slate-300">
                  Tidak ada target razia lalu lintas aktif.
                </div>
              ) : (
                <>
                  {/* Radar Gun & Info Kendaraan */}
                  <div className="rounded-xl border border-sky-400/35 bg-slate-900/75 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-sky-300">
                        {trafficTask.spotLabel}
                      </span>
                      <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[11px] font-bold text-[#F7D166]">
                        {trafficTask.plate}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl border border-white/10 bg-[#1B2542] p-2.5 text-center">
                        <div className="text-[10px] text-slate-400">Kecepatan Radar</div>
                        <div
                          className={`font-mono text-lg font-extrabold tabular-nums ${
                            overSpeed ? 'text-rose-400' : 'text-emerald-300'
                          }`}
                        >
                          {trafficTask.measuredSpeedKmh} km/j
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Batas Zona: {trafficTask.speedLimitKmh} km/j
                          {overSpeed ? ` (+${speedDiff})` : ' (Tertib)'}
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#1B2542] p-2.5 space-y-1">
                        <div className="flex items-center gap-1.5 font-semibold text-white">
                          <Car className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                          <span className="truncate">{trafficTask.vehicleType}</span>
                        </div>
                        <div className="text-[11px] text-slate-300 truncate">
                          Pengemudi: {trafficTask.driverName}
                        </div>
                        <div className="flex items-center gap-1.5 pt-0.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              trafficTask.stnkValid
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/25 text-rose-200'
                            }`}
                          >
                            STNK {trafficTask.stnkValid ? 'Hidup' : 'Mati'}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              trafficTask.simValid
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/25 text-rose-200'
                            }`}
                          >
                            SIM {trafficTask.simValid ? 'Ada' : 'Tidak Ada'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {trafficTask.hasBribe && (
                      <div className="flex items-start gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-[11px] text-amber-100">
                        <BadgeAlert className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold">Kejadian Tak Terduga: Pengemudi Menawarkan "Uang Damai"!</div>
                          <div className="text-amber-200/90">
                            Menolak suap & menilang resmi menjaga integritas. Menerima suap memicu audit Propam (Integritas -{cfg.bribeIntegrityPenalty}, Reputasi -{cfg.bribeReputationPenalty}).
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Keputusan Petugas */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-slate-300">
                      Keputusan Penindakan
                    </div>

                    {trafficTask.hasBribe && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          onSubmitTraffic({ decision: 'tolak_suap_tilang', radarMeasured: true })
                        }
                        className="w-full flex items-center justify-between rounded-xl border border-emerald-400/50 bg-emerald-600/85 hover:bg-emerald-500 px-3 py-2.5 text-left font-bold text-white shadow cursor-pointer disabled:opacity-60"
                      >
                        <span className="flex items-center gap-2">
                          <ShieldCheck className="h-4 w-4 shrink-0" />
                          Tolak Suap & Terbitkan E-Tilang Resmi
                        </span>
                        <span className="text-[10px] font-normal text-emerald-100">+Integritas</span>
                      </button>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          onSubmitTraffic({ decision: 'tilang_resmi', radarMeasured: true })
                        }
                        className="rounded-xl border border-sky-400/40 bg-[#2E7AC4] hover:bg-[#3788D8] px-3 py-2.5 font-bold text-white shadow cursor-pointer disabled:opacity-60"
                      >
                        Tilang Resmi
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          onSubmitTraffic({ decision: 'teguran_simpatik', radarMeasured: true })
                        }
                        className="rounded-xl border border-amber-300/40 bg-amber-600/80 hover:bg-amber-500 px-3 py-2.5 font-bold text-white shadow cursor-pointer disabled:opacity-60"
                      >
                        Teguran Simpatik
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          onSubmitTraffic({ decision: 'bebaskan', radarMeasured: true })
                        }
                        className="rounded-xl border border-emerald-400/40 bg-[#2D7A4E] hover:bg-[#35905C] px-3 py-2.5 font-bold text-white shadow cursor-pointer disabled:opacity-60"
                      >
                        Tertib / Persilakan Jalan
                      </button>
                    </div>

                    {trafficTask.hasBribe && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          onSubmitTraffic({ decision: 'terima_suap', radarMeasured: true })
                        }
                        className="w-full flex items-center justify-center gap-2 rounded-xl border border-rose-400/50 bg-rose-950/70 hover:bg-rose-900/80 px-3 py-2 text-[11px] font-bold text-rose-200 cursor-pointer disabled:opacity-60"
                      >
                        <ShieldAlert className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                        Terima Uang Damai (Risiko Sanksi Propam!)
                      </button>
                    )}
                  </div>
                </>
              )}
            </>
          )}

          {mode === 'tkp' && (
            <>
              {!tkpTask ? (
                <div className="rounded-xl border border-white/15 bg-white/5 p-3 text-slate-300">
                  Tidak ada panggilan TKP aktif saat ini.
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-amber-200">{tkpTask.title}</span>
                      <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-100">
                        {tkpTask.kind.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-200">
                      Pihak Terlibat: <span className="font-semibold">{tkpTask.partyA}</span> &{' '}
                      <span className="font-semibold">{tkpTask.partyB}</span>
                    </div>
                    <div className="text-[11px] text-slate-300 leading-relaxed">
                      {tkpTask.description}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-slate-300">
                      Tindakan Penertiban TKP
                    </div>
                    {(
                      [
                        {
                          id: 'mediasi_damai',
                          label: 'Mediasi Damai & Penataan Ulang Tertib',
                          desc: 'Cocok untuk perselisihan warga atau penataan lapak/parkir ringan.',
                        },
                        {
                          id: 'tertibkan_tegas',
                          label: 'Penertiban Tegas & Teguran Administratif',
                          desc: 'Untuk pelanggaran parkir mengganggu jalur umum / stasiun.',
                        },
                        {
                          id: 'bawa_ke_polsek',
                          label: 'Amankan Pelaku & Barang Bukti ke Polsek',
                          desc: 'Wajib untuk tindak pidana pencurian atau perlawanan berat.',
                        },
                      ] as const
                    ).map((opt) => {
                      const active = selectedTkpChoice === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSelectedTkpChoice(opt.id)}
                          disabled={busy}
                          className={`w-full rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                            active
                              ? 'border-[#F7D166] bg-[#F7D166]/15 text-white'
                              : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                          }`}
                        >
                          <div className="flex items-center gap-2 font-bold">
                            <CheckCircle2
                              className={`h-4 w-4 shrink-0 ${
                                active ? 'text-[#F7D166]' : 'text-slate-500'
                              }`}
                            />
                            <span>{opt.label}</span>
                          </div>
                          <div className="pl-6 text-[10.5px] text-slate-300">{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-white/10 bg-[#1B2542] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-bold text-slate-200 cursor-pointer"
          >
            Tutup
          </button>

          {mode === 'spkt' && spktCase && (
            <button
              type="button"
              disabled={busy || !selectedSpktOption}
              onClick={() =>
                onSubmitSpkt({
                  optionId: selectedSpktOption,
                  durationMs: Math.max(
                    Number(cfg.minServiceDurationMs ?? 1400),
                    Date.now() - openedAtMs
                  ),
                })
              }
              className="rounded-xl bg-[#2E7AC4] hover:bg-[#3788D8] px-4 py-2 text-xs font-bold text-white shadow cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Memproses...' : 'Selesaikan Berkas SPKT'}
            </button>
          )}

          {mode === 'tkp' && tkpTask && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onSubmitTkp({ choice: selectedTkpChoice })}
              className="rounded-xl bg-[#C95534] hover:bg-[#DC6340] px-4 py-2 text-xs font-bold text-white shadow cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Menindak...' : 'Laporkan Penanganan TKP'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
