import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cog,
  Flame,
  PackageCheck,
  ShieldAlert,
  Thermometer,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  generateProduksiBatch,
  getProduksiConfig,
  normalizeProduksiStationStates,
  type ProduksiMachineId,
  type ProduksiUnitSubmission,
} from '../../../../functions/src/helpers/produksiTeknisRuntime';
import type { WorkplaceDoc, WorkSessionDoc } from '../../types/game';

export type ProduksiPanelMode = 'operate' | 'qc';

interface ProduksiMesinPanelProps {
  open: boolean;
  mode: ProduksiPanelMode;
  machineId: ProduksiMachineId;
  openedAtMs: number;
  rankIndex: number;
  workplace: WorkplaceDoc | null;
  session: WorkSessionDoc | null;
  busy?: boolean;
  onFixMaintenance: (
    machineId: ProduksiMachineId,
    actionKind: 'cool_steam' | 'clear_jam'
  ) => Promise<void>;
  onSubmitQc: (submission: ProduksiUnitSubmission) => Promise<void>;
  onClose: () => void;
}

export const ProduksiMesinPanel: React.FC<ProduksiMesinPanelProps> = ({
  open,
  mode,
  machineId,
  openedAtMs,
  rankIndex,
  workplace,
  session,
  busy = false,
  onFixMaintenance,
  onSubmitQc,
  onClose,
}) => {
  const cfg = getProduksiConfig();
  const [selectedQcMachineId, setSelectedQcMachineId] = useState<ProduksiMachineId>(machineId);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());

  const produksiState = useMemo(() => {
    if (!open || !session) return null;
    return normalizeProduksiStationStates(
      workplace?.stationStates?.[session.workplaceId],
      session.workplaceId
    );
  }, [open, session, workplace?.stationStates]);

  const activeMachinesList = useMemo(() => {
    if (!produksiState) return [];
    return (Object.entries(produksiState.machines) as Array<[ProduksiMachineId, (typeof produksiState.machines)[string]]>)
      .filter(([, m]) => m.status !== 'idle')
      .map(([id]) => id);
  }, [produksiState]);

  useEffect(() => {
    if (!open) return;
    setNowTickMs(Date.now());
    const timer = window.setInterval(() => setNowTickMs(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (mode === 'operate') {
      setSelectedQcMachineId(machineId);
    } else if (activeMachinesList.length > 0 && !activeMachinesList.includes(selectedQcMachineId)) {
      setSelectedQcMachineId(activeMachinesList[0]);
    }
  }, [activeMachinesList, machineId, mode, open, selectedQcMachineId]);

  const currentMachineId = mode === 'operate' ? machineId : selectedQcMachineId;
  const currentMachine = produksiState?.machines[currentMachineId] ?? null;

  const batch = useMemo(() => {
    if (!open || !session || !currentMachine || currentMachine.batchUnitIndex === null) return null;
    return generateProduksiBatch({
      workplaceId: session.workplaceId,
      seed: workplace?.seed ?? session.seed,
      unitIndex: currentMachine.batchUnitIndex,
      rankIndex,
      machineId: currentMachineId,
    });
  }, [currentMachine, currentMachineId, open, rankIndex, session, workplace?.seed]);

  if (!open || !session || !produksiState) return null;

  const isBengkel = session.workplaceId === 'bengkel_nagreg';
  const isGudang = session.workplaceId === 'gudang_ekspedisi_rancaekek';

  const minCycleMs = isBengkel
    ? Number(cfg.minServiceDurationMs ?? 6000)
    : Number(cfg.minCycleDurationMs ?? 6000);
  const loadedAtMs = currentMachine?.loadedAtMs || openedAtMs;
  const elapsedMs = Math.max(0, nowTickMs - loadedAtMs);
  const remainingSec = Math.max(0, Math.ceil((minCycleMs - elapsedMs) / 1000));

  const titleText =
    mode === 'operate'
      ? isBengkel
        ? 'Panel Bay Servis Kendaraan'
        : isGudang
          ? `Jalur Sortir ${currentMachineId === 'mesin_press_2' ? '#2' : '#1'}`
          : `Panel Mesin Tenun ${currentMachineId === 'mesin_press_2' ? '#2' : '#1'}`
      : isBengkel
        ? 'Meja Uji & Kalibrasi Rem'
        : isGudang
          ? 'Meja Sortir Manifes Ekspor'
          : 'Meja Lampu Inspeksi QC';

  const effectiveDefective = Boolean(batch?.isDefective || currentMachine?.hasMoldyPenalty);
  const defectDescription = currentMachine?.hasMoldyPenalty
    ? 'Bahan Baku Lembap / Tercemar Jamur (Dari Tumpukan Bahan)'
    : batch?.defectLabel || 'Lolos Standar Mutu';

  return (
    <div
      role="dialog"
      aria-label={titleText}
      className="pointer-events-auto fixed z-30 right-2.5 bottom-3 sm:right-4 sm:bottom-4 w-[min(430px,calc(100vw-20px))] max-h-[85vh] overflow-y-auto overscroll-contain rounded-2xl border border-[#F5EFE0]/25 bg-[#141C33]/95 backdrop-blur-md text-[#FFFDF8] shadow-2xl"
    >
      {/* Header */}
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-white/10 bg-[#141C33]/98 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-[#F7D166]">
            {isBengkel ? <Wrench className="h-4 w-4" /> : <Cog className="h-4 w-4" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-bold">{titleText}</span>
              {batch && (
                <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                  {batch.batchCode}
                </span>
              )}
            </div>
            <div className="text-[10.5px] text-slate-300">
              Ekspor: {produksiState.exportPalletCount} · Reject: {produksiState.rejectBinCount}
              {produksiState.conveyorCalibrated ? ' · Jalur Terkalibrasi' : ''}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel produksi"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-300 hover:bg-white/15 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="p-3.5 space-y-3 text-xs">
        {/* Selector antar mesin aktif jika dalam mode QC dan ada 2 mesin */}
        {mode === 'qc' && activeMachinesList.length > 1 && (
          <div className="flex gap-2">
            {activeMachinesList.map((mId) => (
              <button
                key={mId}
                type="button"
                onClick={() => setSelectedQcMachineId(mId)}
                className={`flex-1 min-h-[44px] rounded-xl border px-3 text-xs font-bold cursor-pointer transition ${
                  currentMachineId === mId
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {mId === 'mesin_press_2' ? 'Mesin / Jalur #2' : 'Mesin / Jalur #1'}
              </button>
            ))}
          </div>
        )}

        {!currentMachine || currentMachine.status === 'idle' || !batch ? (
          <div className="rounded-xl border border-white/15 bg-[#0D1326]/90 p-3 text-center text-slate-300 space-y-2">
            <p className="font-semibold text-white">Stasiun sedang kosong.</p>
            <p className="text-[11px] text-slate-400">
              {isBengkel
                ? 'Ambil oli & kunci dari Rak Perkakas lalu pasang ke Bay Servis terlebih dahulu.'
                : 'Ambil gulungan bahan/peti dari tumpukan lalu muat ke mesin terlebih dahulu.'}
            </p>
          </div>
        ) : (
          <>
            {/* Info Batch & Bahan */}
            <div className="rounded-xl border border-white/10 bg-[#0D1326]/90 p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span>Bahan Dimuat</span>
                <span className="font-semibold text-white">{batch.materialName}</span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span>Target Hasil</span>
                <span className="font-semibold text-[#F7D166]">{batch.outputName}</span>
              </div>
              <div className="pt-1 space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1 text-slate-300">
                    <Thermometer className="h-3.5 w-3.5 text-amber-300" />
                    Suhu & Kondisi Unit
                  </span>
                  <span
                    className={`font-mono font-bold ${
                      currentMachine.status === 'overheat'
                        ? 'text-rose-400'
                        : currentMachine.status === 'jammed'
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                    }`}
                  >
                    {currentMachine.temperature}°C ·{' '}
                    {currentMachine.status === 'overheat'
                      ? 'OVERHEAT'
                      : currentMachine.status === 'jammed'
                        ? 'MACET'
                        : 'AMAN'}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full transition-all ${
                      currentMachine.status === 'overheat'
                        ? 'bg-rose-500'
                        : currentMachine.status === 'jammed'
                          ? 'bg-amber-400'
                          : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(20, currentMachine.temperature))}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Gangguan mesin (Overheat / Macet) */}
            {currentMachine.status === 'overheat' && (
              <div className="rounded-xl border border-rose-400/40 bg-rose-950/40 p-3 space-y-2.5">
                <div className="flex items-start gap-2 text-rose-200">
                  <Flame className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                  <div>
                    <p className="font-bold text-rose-200">
                      {isBengkel ? 'Radiator / Mesin Panas Berlebih!' : 'Peringatan Katup Uap Panas!'}
                    </p>
                    <p className="text-[11px] text-rose-200/80">
                      Dinginkan mesin sebelum menyelesaikan batch agar tidak terkena penalti kerusakan.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onFixMaintenance(currentMachineId, 'cool_steam')}
                  className="w-full min-h-[48px] rounded-xl bg-rose-500 px-3 py-2 text-xs font-bold text-white hover:bg-rose-400 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Thermometer className="h-4 w-4" />
                  {busy
                    ? 'Memproses...'
                    : isBengkel
                      ? 'Dinginkan Radiator & Katup Bay'
                      : 'Putar Katup Pendingin Uap (44°C)'}
                </button>
              </div>
            )}

            {currentMachine.status === 'jammed' && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-950/35 p-3 space-y-2.5">
                <div className="flex items-start gap-2 text-amber-200">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
                  <div>
                    <p className="font-bold text-amber-200">
                      {isBengkel ? 'Baut As Roda Macet!' : isGudang ? 'Roller Konveyor Tersangkut!' : 'Benang Tersangkut di Mesin!'}
                    </p>
                    <p className="text-[11px] text-amber-200/80">
                      Urai sumbatan mekanis sekarang agar hasil produksi tidak rusak.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onFixMaintenance(currentMachineId, 'clear_jam')}
                  className="w-full min-h-[48px] rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Wrench className="h-4 w-4" />
                  {busy
                    ? 'Mengurai...'
                    : isBengkel
                      ? 'Kendurkan Baut & Lumasi'
                      : 'Urai Sumbatan Mesin'}
                </button>
              </div>
            )}

            {/* Mode Operasi Mesin: sudah aman -> arahkan ke meja QC */}
            {mode === 'operate' && currentMachine.status === 'output_ready' && (
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/30 p-3 space-y-2">
                <div className="flex items-center gap-2 text-emerald-300 font-bold">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{batch.outputName} Siap Diperiksa!</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Berjalanlah ke{' '}
                  <strong className="text-white">
                    {isBengkel ? 'Meja Uji & Kalibrasi Rem' : 'Meja Inspeksi & Lini Konveyor QC'}
                  </strong>{' '}
                  untuk mengecek mutu dan menyelesaikannya.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full min-h-[44px] rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  Tutup & Menuju Meja QC
                </button>
              </div>
            )}

            {/* Mode QC: Lampu Pemeriksaan & Keputusan Ekspor vs Reject */}
            {mode === 'qc' && (
              <div className="space-y-2.5">
                <div
                  className={`rounded-xl border p-3 space-y-1.5 ${
                    effectiveDefective
                      ? 'border-rose-400/45 bg-rose-950/30'
                      : 'border-emerald-400/45 bg-emerald-950/30'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="flex items-center gap-1.5">
                      {effectiveDefective ? (
                        <AlertTriangle className="h-4 w-4 text-rose-400" />
                      ) : (
                        <PackageCheck className="h-4 w-4 text-emerald-400" />
                      )}
                      Hasil Lampu Sensor Inspeksi
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] ${
                        effectiveDefective
                          ? 'bg-rose-500/25 text-rose-200'
                          : 'bg-emerald-500/25 text-emerald-200'
                      }`}
                    >
                      {effectiveDefective ? 'ADA CACAT' : 'STANDAR BAIK'}
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-white">{defectDescription}</p>
                  <p className="text-[10.5px] text-slate-300">{batch.inspectionHint}</p>
                </div>

                {remainingSec > 0 && (
                  <div className="rounded-lg border border-sky-400/30 bg-sky-950/30 px-3 py-1.5 text-center text-[11px] text-sky-200 font-semibold">
                    Memindai siklus mesin & ketahanan mutu... ({remainingSec}d)
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy || remainingSec > 0}
                    onClick={() =>
                      onSubmitQc({
                        machineId: currentMachineId,
                        qcDecision: 'pass',
                        durationMs: Math.max(0, Date.now() - loadedAtMs),
                      })
                    }
                    className="min-h-[48px] rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {isBengkel ? 'Lolos Uji Jalan' : 'Lolos Ekspor'}
                  </button>

                  <button
                    type="button"
                    disabled={busy || remainingSec > 0}
                    onClick={() =>
                      onSubmitQc({
                        machineId: currentMachineId,
                        qcDecision: 'reject',
                        durationMs: Math.max(0, Date.now() - loadedAtMs),
                      })
                    }
                    className="min-h-[48px] rounded-xl border border-rose-400/50 bg-rose-500/20 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/30 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <XCircle className="h-4 w-4 shrink-0" />
                    Tarik ke Reject
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
