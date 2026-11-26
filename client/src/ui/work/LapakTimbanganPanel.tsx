import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Handshake,
  PackageCheck,
  RotateCcw,
  Scale,
  Trash2,
  X,
} from 'lucide-react';
import {
  generateLapakOrder,
  getLapakConfig,
  type LapakNegotiationChoice,
  type LapakServeSubmission,
} from '../../../../functions/src/helpers/lapakNiagaRuntime';
import { formatRupiah } from '../../firebase/gameTime';
import type { WorkplaceDoc, WorkSessionDoc } from '../../types/game';

interface LapakTimbanganPanelProps {
  open: boolean;
  unitKey: string | null;
  unitIndex: number;
  openedAtMs: number;
  rankIndex: number;
  workplace: WorkplaceDoc | null;
  session: WorkSessionDoc | null;
  busy?: boolean;
  onSubmitSale: (submission: LapakServeSubmission) => Promise<void>;
  onClose: () => void;
}

function formatGramLabel(grams: number): string {
  if (grams >= 1000) {
    const kg = grams / 1000;
    return Number.isInteger(kg) ? `${kg} kg` : `${kg.toFixed(2).replace(/\.?0+$/, '')} kg`;
  }
  return `${grams} g`;
}

export const LapakTimbanganPanel: React.FC<LapakTimbanganPanelProps> = ({
  open,
  unitKey,
  unitIndex,
  openedAtMs,
  rankIndex,
  workplace,
  session,
  busy = false,
  onSubmitSale,
  onClose,
}) => {
  const cfg = getLapakConfig();

  const order = useMemo(() => {
    if (!open || !session) return null;
    return generateLapakOrder({
      workplaceId: session.workplaceId,
      seed: workplace?.seed ?? session.seed,
      unitIndex,
      rankIndex,
    });
  }, [open, session, workplace?.seed, unitIndex, rankIndex]);

  const [selectedLotIds, setSelectedLotIds] = useState<string[]>([]);
  const [discardedBadLotIds, setDiscardedBadLotIds] = useState<string[]>([]);
  const [weighedGrams, setWeighedGrams] = useState(0);
  const [negotiationChoice, setNegotiationChoice] = useState<LapakNegotiationChoice>('counter_middle');

  useEffect(() => {
    if (!open || !order) return;
    setSelectedLotIds([]);
    setDiscardedBadLotIds([]);
    setWeighedGrams(0);
    setNegotiationChoice('counter_middle');
  }, [open, unitKey, order?.unitKey]);

  if (!open || !session || !order) return null;

  const isNagreg = session.workplaceId === 'kios_oleh_oleh_nagreg';
  const selectedSet = new Set(selectedLotIds);
  const discardedSet = new Set(discardedBadLotIds);
  const allLotsDecided = order.crateLots.every(
    (lot) => selectedSet.has(lot.lotId) || discardedSet.has(lot.lotId)
  );

  const toggleSelectLot = (lotId: string, grams: number) => {
    setDiscardedBadLotIds((prev) => prev.filter((id) => id !== lotId));
    setSelectedLotIds((prev) => {
      if (prev.includes(lotId)) {
        setWeighedGrams((w) => Math.max(0, w - grams));
        return prev.filter((id) => id !== lotId);
      }
      setWeighedGrams((w) => w + grams);
      return [...prev, lotId];
    });
  };

  const toggleDiscardLot = (lotId: string, grams: number) => {
    const wasSelected = selectedSet.has(lotId);
    setSelectedLotIds((prev) => prev.filter((id) => id !== lotId));
    if (wasSelected) {
      setWeighedGrams((w) => Math.max(0, w - grams));
    }
    setDiscardedBadLotIds((prev) =>
      prev.includes(lotId) ? prev.filter((id) => id !== lotId) : [...prev, lotId]
    );
  };

  const tolerance = Number(cfg.weightToleranceGrams ?? 50);
  const weightDiff = weighedGrams - order.targetTotalGrams;
  const isWeightInRange = Math.abs(weightDiff) <= tolerance;
  const fillRatio = Math.min(1.25, weighedGrams / Math.max(1, order.targetTotalGrams));
  const barPercent = Math.max(0, Math.min(100, Math.round((fillRatio / 1.25) * 100)));
  const targetMarkerPercent = Math.round((1 / 1.25) * 100);

  const handleSubmit = async () => {
    await onSubmitSale({
      selectedLotIds,
      discardedBadLotIds,
      weighedGrams,
      negotiationChoice,
      serviceDurationMs: Math.max(4100, Date.now() - openedAtMs),
    });
  };

  return (
    <div
      role="dialog"
      aria-label={isNagreg ? 'Meja Timbang Kios Nagreg' : 'Timbangan & Tawar-Menawar Lapak'}
      className="pointer-events-auto fixed z-30 right-2.5 bottom-3 sm:right-4 sm:bottom-4 w-[min(435px,calc(100vw-20px))] max-h-[85vh] overflow-y-auto overscroll-contain rounded-2xl border border-[#F5EFE0]/25 bg-[#141C33]/95 backdrop-blur-md text-[#FFFDF8] shadow-2xl"
    >
      {/* Header */}
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-white/10 bg-[#141C33]/98 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-[#F7D166]">
            <Scale className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-bold">{order.npcName}</span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                #{order.unitIndex + 1}
              </span>
            </div>
            <div className="text-[10.5px] text-slate-300 flex items-center gap-1.5">
              <span>{order.buyerRoleLabel}</span>
              {order.isBulkOrder && (
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-300">
                  Borongan
                </span>
              )}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel timbangan"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-300 hover:bg-white/15 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="p-3.5 space-y-3 text-xs">
        {/* Ringkasan Permintaan Pembeli */}
        <div className="rounded-xl border border-white/10 bg-[#0D1326]/90 p-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
            <span>Pesanan Pembeli ({order.requests.length} item)</span>
            <span className="font-mono text-[#F7D166]">
              Target: {formatGramLabel(order.targetTotalGrams)}
            </span>
          </div>
          <div className="space-y-1">
            {order.requests.map((req) => (
              <div key={req.commodityId} className="flex items-center justify-between text-[11px] tabular-nums">
                <span className="font-semibold text-white">
                  {req.name} ({formatGramLabel(req.targetGrams)})
                </span>
                <span className="font-mono text-slate-300">
                  {formatRupiah(req.subtotalListPrice)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Step 1: Sortir Peti (Segar vs Busuk/Cacat) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
            <span>1. Sortir Isi Peti ({order.crateLots.length} ikat/kemasan)</span>
            <span className="text-[10.5px] text-amber-300">Pisahkan yang busuk/rusak</span>
          </div>
          <div className="space-y-1.5">
            {order.crateLots.map((lot) => {
              const isSelected = selectedSet.has(lot.lotId);
              const isDiscarded = discardedSet.has(lot.lotId);
              return (
                <div
                  key={lot.lotId}
                  className={`rounded-xl border p-2 transition ${
                    isSelected
                      ? 'border-emerald-400/50 bg-emerald-950/35'
                      : isDiscarded
                        ? 'border-amber-400/50 bg-amber-950/30'
                        : 'border-white/10 bg-[#0D1326]/90'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-white">
                          {lot.name} · {formatGramLabel(lot.grams)}
                        </span>
                        {!lot.fresh && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                            <AlertTriangle className="h-2.5 w-2.5" /> {lot.badLabel || 'Rusak'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleSelectLot(lot.lotId, lot.grams)}
                        className={`min-h-[44px] rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                          isSelected
                            ? 'bg-emerald-500 text-slate-950'
                            : 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                        }`}
                      >
                        <PackageCheck className="h-3.5 w-3.5" />
                        {isSelected ? 'Di Timbangan' : 'Timbang'}
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleDiscardLot(lot.lotId, lot.grams)}
                        aria-label={`Buang ${lot.name}`}
                        className={`min-h-[44px] rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                          isDiscarded
                            ? 'bg-amber-400 text-slate-950'
                            : 'border border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {isDiscarded ? 'Dibuang' : 'Buang'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Step 2: Timbangan Takar Taktil */}
        <div className="rounded-xl border border-white/10 bg-[#0D1326] p-3 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-300">2. Takar Berat Timbangan</span>
            <span
              className={`font-mono font-bold tabular-nums ${
                isWeightInRange ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {formatGramLabel(weighedGrams)} / {formatGramLabel(order.targetTotalGrams)}
            </span>
          </div>

          <div className="relative h-3 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full transition-all duration-150 ${
                isWeightInRange
                  ? 'bg-emerald-400'
                  : weighedGrams > order.targetTotalGrams + tolerance
                    ? 'bg-rose-400'
                    : 'bg-amber-400'
              }`}
              style={{ width: `${barPercent}%` }}
            />
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-white/90"
              style={{ left: `${targetMarkerPercent}%` }}
              title="Target Pas"
            />
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {cfg.weightStepsGrams.map((step) => (
              <button
                key={step}
                type="button"
                onClick={() => setWeighedGrams((prev) => Math.max(0, prev + step))}
                className="min-h-[44px] rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 px-1 py-1 font-mono text-[11px] font-bold text-white active:scale-95 cursor-pointer"
              >
                {step > 0 ? `+${step}g` : `${step}g`}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setWeighedGrams(order.targetTotalGrams)}
              className="min-h-[44px] rounded-xl border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-1 py-1 text-[11px] font-bold text-emerald-200 flex items-center justify-center gap-1 active:scale-95 cursor-pointer"
              title="Samakan berat pas ke target"
            >
              <RotateCcw className="h-3 w-3" />
              Pas
            </button>
          </div>

          {isWeightInRange && (
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-300 font-semibold">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              Timbangan pas (±{tolerance}g).
            </div>
          )}
        </div>

        {/* Step 3: Tawar-Menawar (Maks 3 tombol taktil) */}
        <div className="rounded-xl border border-white/10 bg-[#0D1326] p-3 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-300 flex items-center gap-1">
              <Handshake className="h-3.5 w-3.5 text-amber-300" />
              3. Kesepakatan Harga
            </span>
            <span className="font-mono text-slate-300 tabular-nums">
              Harga daftar: {formatRupiah(order.listPrice)}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            <button
              type="button"
              onClick={() => setNegotiationChoice('accept_offer')}
              className={`min-h-[44px] rounded-xl px-3 py-2 text-left text-[11px] font-bold transition cursor-pointer flex items-center justify-between ${
                negotiationChoice === 'accept_offer'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              <span>Terima Tawaran Awal Pembeli</span>
              <span className="font-mono tabular-nums">{formatRupiah(order.buyerInitialOffer)}</span>
            </button>

            <button
              type="button"
              onClick={() => setNegotiationChoice('counter_middle')}
              className={`min-h-[44px] rounded-xl px-3 py-2 text-left text-[11px] font-bold transition cursor-pointer flex items-center justify-between ${
                negotiationChoice === 'counter_middle'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              <span>Tawar Jalan Tengah (Aman &amp; Untung)</span>
              <span className="font-mono tabular-nums">{formatRupiah(order.counterMiddlePrice)}</span>
            </button>

            <button
              type="button"
              onClick={() => setNegotiationChoice('hold_with_bonus')}
              className={`min-h-[44px] rounded-xl px-3 py-2 text-left text-[11px] font-bold transition cursor-pointer flex items-center justify-between ${
                negotiationChoice === 'hold_with_bonus'
                  ? 'bg-[#F2BC2E] text-slate-950'
                  : 'border border-amber-400/35 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25'
              }`}
            >
              <span>
                {order.isBulkOrder
                  ? 'Tawar Paket Borongan Resmi'
                  : isNagreg
                    ? 'Tahan Harga + Bonus Tester'
                    : 'Tahan Harga + Bonus Ikat Seledri'}
              </span>
              <span className="font-mono tabular-nums">{formatRupiah(order.holdBonusPrice)}</span>
            </button>
          </div>
        </div>

        {/* Tombol Final */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/15 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={busy || !allLotsDecided || weighedGrams <= 0}
            onClick={() => void handleSubmit()}
            className="flex-1 min-h-[44px] rounded-xl bg-[#F2BC2E] hover:bg-[#f7c948] px-4 py-2 text-xs font-extrabold text-slate-950 shadow disabled:opacity-45 cursor-pointer"
          >
            {busy
              ? 'Mencatat Transaksi...'
              : allLotsDecided && weighedGrams > 0
                ? 'Bungkus & Terima Bayaran'
                : 'Sortir & Timbang Barang Dulu'}
          </button>
        </div>
      </div>
    </div>
  );
};
