import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Barcode,
  CheckCircle2,
  CreditCard,
  QrCode,
  ReceiptText,
  RotateCcw,
  ShieldAlert,
  Tag,
  Trash2,
  Vault,
  X,
} from 'lucide-react';
import workSystemJson from '../../../../functions/src/config/workSystem.json';
import {
  generateMinimarketOrder,
  getKasirTokoVariantConfig,
  type KasirReceiptSubmission,
  type MinimarketPaymentMethod,
} from '../../../../functions/src/helpers/kasirMinimarketRuntime';
import { formatRupiah } from '../../firebase/gameTime';
import type { WorkplaceDoc, WorkSessionDoc } from '../../types/game';

interface MinimarketPosPanelProps {
  open: boolean;
  mode: 'pos' | 'drawer';
  unitKey: string | null;
  unitIndex: number;
  openedAtMs: number;
  rankIndex: number;
  workplace: WorkplaceDoc | null;
  session: WorkSessionDoc | null;
  busy?: boolean;
  onSubmitReceipt: (receipt: KasirReceiptSubmission) => Promise<void>;
  onSettleDrawer: () => Promise<void>;
  onClose: () => void;
}

function readNum(obj: Record<string, unknown> | undefined, key: string, fallback = 0): number {
  const val = obj?.[key];
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

function formatDenomButton(denom: number): string {
  return denom >= 1000 ? `+${denom / 1000}rb` : `+${denom}`;
}

export const MinimarketPosPanel: React.FC<MinimarketPosPanelProps> = ({
  open,
  mode,
  unitKey,
  unitIndex,
  openedAtMs,
  rankIndex,
  workplace,
  session,
  busy = false,
  onSubmitReceipt,
  onSettleDrawer,
  onClose,
}) => {
  const cfg = workSystemJson.kasirMinimarket;

  const order = useMemo(() => {
    if (!open || mode !== 'pos' || !session) return null;
    return generateMinimarketOrder({
      workplaceId: session.workplaceId,
      seed: workplace?.seed ?? session.seed,
      unitIndex,
      rankIndex,
    });
  }, [open, mode, session, workplace?.seed, unitIndex, rankIndex]);

  const [scannedLineIds, setScannedLineIds] = useState<string[]>([]);
  const [rejectedLineIds, setRejectedLineIds] = useState<string[]>([]);
  const [priceAdjusted, setPriceAdjusted] = useState(false);
  const [counterfeitRejected, setCounterfeitRejected] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<MinimarketPaymentMethod>('cash');
  const [changeGiven, setChangeGiven] = useState(0);

  useEffect(() => {
    if (!open) return;
    if (mode === 'pos' && order) {
      setScannedLineIds([]);
      setRejectedLineIds([]);
      setPriceAdjusted(false);
      setCounterfeitRejected(false);
      setPaymentMethod(order.initialPaymentMethod);
      setChangeGiven(0);
    }
  }, [open, mode, unitKey, order?.unitKey]);

  if (!open || !session) return null;

  const variant = getKasirTokoVariantConfig(session.workplaceId);
  const isBarista = session.workplaceId === 'koridor_braga';

  if (mode === 'drawer') {
    const state = session.state as Record<string, unknown> | undefined;
    const startingDrawerCash = readNum(state, 'startingDrawerCash', cfg.startingDrawerCash);
    const expectedDrawerCash = readNum(state, 'expectedDrawerCash', startingDrawerCash);
    const cashSalesTotal = readNum(state, 'cashSalesTotal', 0);
    const qrisSalesTotal = readNum(state, 'qrisSalesTotal', 0);
    const drawerDiscrepancy = readNum(state, 'drawerDiscrepancy', 0);
    const drawerSettled = Boolean(state?.drawerSettled);
    const actualDrawerCash = session.drawerCash ?? startingDrawerCash;
    const selisih = actualDrawerCash - expectedDrawerCash;

    return (
      <div
        role="dialog"
        aria-label={variant.drawerTitle}
        className="pointer-events-auto fixed z-30 right-2.5 bottom-3 sm:right-4 sm:bottom-4 w-[min(410px,calc(100vw-20px))] max-h-[82vh] overflow-y-auto rounded-2xl border border-[#F5EFE0]/25 bg-[#141C33]/95 backdrop-blur-md text-[#FFFDF8] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
              <Vault className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-bold">{variant.drawerTitle}</div>
              <div className="text-[11px] text-slate-300">
                Cocokkan uang fisik laci sebelum mengakhiri shift
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel laci"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-300 hover:bg-white/15 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div className="rounded-xl border border-white/10 bg-[#0D1326] p-3 space-y-2 tabular-nums">
            <div className="flex items-center justify-between text-slate-300">
              <span>Modal Awal Laci</span>
              <span className="font-mono font-semibold text-white">
                {formatRupiah(startingDrawerCash)}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-300">
              <span>Penjualan Tunai Tercatat</span>
              <span className="font-mono font-semibold text-emerald-300">
                +{formatRupiah(cashSalesTotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-300">
              <span>Penjualan QRIS / Debit</span>
              <span className="font-mono font-semibold text-sky-300">
                {formatRupiah(qrisSalesTotal)}
              </span>
            </div>
            <div className="border-t border-white/10 pt-2 flex items-center justify-between text-slate-200">
              <span className="font-semibold">Seharusnya di Laci</span>
              <span className="font-mono font-bold text-white">
                {formatRupiah(expectedDrawerCash)}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-200">
              <span className="font-semibold">Uang Fisik Laci Saat Ini</span>
              <span className="font-mono font-bold text-amber-300">
                {formatRupiah(actualDrawerCash)}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-300">
              <span>Selisih Laci & Audit</span>
              <span
                className={`font-mono font-bold ${
                  drawerDiscrepancy > cfg.drawerToleranceRp || Math.abs(selisih) > cfg.drawerToleranceRp
                    ? 'text-rose-400'
                    : 'text-emerald-400'
                }`}
              >
                {selisih === 0 && drawerDiscrepancy === 0
                  ? 'Pas (Rp 0)'
                  : `Selisih ${formatRupiah(Math.max(Math.abs(selisih), drawerDiscrepancy))}`}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] text-slate-300 leading-relaxed">
            Selisih lebih dari {formatRupiah(cfg.drawerToleranceRp)} akan dipotong separuhnya dari
            pendapatan shift saat slip gaji dicairkan.
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/15 cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={busy || drawerSettled}
              onClick={() => void onSettleDrawer()}
              className="flex-1 min-h-[44px] rounded-xl bg-[#2D7A4E] hover:bg-[#35905C] px-4 py-2 text-xs font-bold text-white shadow disabled:opacity-50 cursor-pointer"
            >
              {busy
                ? 'Memproses...'
                : drawerSettled
                  ? 'Laci Sudah Disetor'
                  : 'Setor & Cocokkan Laci Kas'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!order) return null;

  const effectiveMethod: MinimarketPaymentMethod = counterfeitRejected ? 'cash' : paymentMethod;
  const scannedSet = new Set(scannedLineIds);
  const rejectedSet = new Set(rejectedLineIds);

  const scannedRawTotal = order.items
    .filter((it) => scannedSet.has(it.lineId))
    .reduce((sum, it) => sum + it.subtotal, 0);
  const effectiveDiscount =
    order.hasPriceMismatchComplaint && priceAdjusted ? order.priceMismatchDiscount : 0;
  const scannedTotal = Math.max(0, scannedRawTotal - effectiveDiscount);

  const allDecided = order.items.every(
    (it) => scannedSet.has(it.lineId) || rejectedSet.has(it.lineId)
  );

  const toggleScanItem = (lineId: string) => {
    setRejectedLineIds((prev) => prev.filter((id) => id !== lineId));
    setScannedLineIds((prev) =>
      prev.includes(lineId) ? prev.filter((id) => id !== lineId) : [...prev, lineId]
    );
  };

  const toggleRejectItem = (lineId: string) => {
    setScannedLineIds((prev) => prev.filter((id) => id !== lineId));
    setRejectedLineIds((prev) =>
      prev.includes(lineId) ? prev.filter((id) => id !== lineId) : [...prev, lineId]
    );
  };

  const handleSubmit = async () => {
    await onSubmitReceipt({
      scannedLineIds,
      rejectedLineIds,
      priceAdjusted,
      counterfeitRejected,
      paymentMethodSubmitted: effectiveMethod,
      changeGiven: effectiveMethod === 'cash' ? changeGiven : 0,
      serviceDurationMs: Math.max(3600, Date.now() - openedAtMs),
    });
  };

  return (
    <div
      role="dialog"
      aria-label={variant.title}
      className="pointer-events-auto fixed z-30 right-2.5 bottom-3 sm:right-4 sm:bottom-4 w-[min(430px,calc(100vw-20px))] max-h-[84vh] overflow-y-auto overscroll-contain rounded-2xl border border-[#F5EFE0]/25 bg-[#141C33]/95 backdrop-blur-md text-[#FFFDF8] shadow-2xl"
    >
      {/* Header POS */}
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-white/10 bg-[#141C33]/98 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-[#F7D166]">
            <ReceiptText className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-bold">{order.npcName}</span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                Antrean #{order.unitIndex + 1}
              </span>
            </div>
            <div className="text-[10.5px] text-slate-300 flex items-center gap-2">
              <span>
                {isBarista
                  ? 'Racik pesanan kopi baik & pisahkan gelas/pastry cacat'
                  : 'Scan barang baik & retur barang rusak'}
              </span>
              {rankIndex >= 1 && (
                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-300">
                  Void &amp; QRIS Aktif
                </span>
              )}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel kasir"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-300 hover:bg-white/15 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="p-3.5 space-y-3 text-xs">
        {/* Daftar Belanjaan di Konter */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
            <span>Barang di Konter ({order.items.length})</span>
            <span className="font-mono tabular-nums text-[#F7D166]">
              Subtotal: {formatRupiah(scannedTotal)}
            </span>
          </div>

          <div className="space-y-1.5">
            {order.items.map((item) => {
              const isScanned = scannedSet.has(item.lineId);
              const isRejected = rejectedSet.has(item.lineId);
              return (
                <div
                  key={item.lineId}
                  className={`rounded-xl border p-2.5 transition ${
                    isScanned
                      ? 'border-emerald-400/50 bg-emerald-950/35'
                      : isRejected
                        ? 'border-amber-400/50 bg-amber-950/30'
                        : 'border-white/10 bg-[#0D1326]/90'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-white">
                          {item.name} ×{item.qty}
                        </span>
                        {item.missingBarcode && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                            <Barcode className="h-2.5 w-2.5" /> Tanpa Barcode
                          </span>
                        )}
                        {item.isDefective && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                            <AlertTriangle className="h-2.5 w-2.5" /> {item.defectLabel || 'Cacat'}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-300 tabular-nums">
                        {formatRupiah(item.unitPrice)} × {item.qty} ={' '}
                        <span className="font-semibold text-white">{formatRupiah(item.subtotal)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleScanItem(item.lineId)}
                        className={`min-h-[44px] rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                          isScanned
                            ? 'border border-white/20 bg-white/10 text-slate-200 hover:bg-white/20'
                            : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                        }`}
                      >
                        {isScanned ? (
                          <>
                            <Trash2 className="h-3.5 w-3.5" />
                            Void
                          </>
                        ) : item.missingBarcode ? (
                          isBarista ? 'Input Menu' : 'Input Manual'
                        ) : isBarista ? (
                          'Sajikan'
                        ) : (
                          'Scan'
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleRejectItem(item.lineId)}
                        aria-label={`Retur ${item.name}`}
                        className={`min-h-[44px] rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                          isRejected
                            ? 'bg-amber-400 text-slate-950'
                            : 'border border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                        }`}
                      >
                        {isRejected ? 'Diretur' : 'Retur'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Komplain Selisih Label Harga Rak (Rank 2+) */}
        {order.hasPriceMismatchComplaint && (
          <div className="rounded-xl border border-amber-400/45 bg-amber-500/15 p-2.5 space-y-2">
            <div className="flex items-start gap-2 text-[11px] text-amber-100">
              <Tag className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Komplain Harga Promo Rak:</span> Pelanggan menyebut
                label rak lebih murah {formatRupiah(order.priceMismatchDiscount)} dari harga mesin.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPriceAdjusted((prev) => !prev)}
              className={`w-full min-h-[44px] rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                priceAdjusted
                  ? 'bg-emerald-500 text-slate-950'
                  : 'border border-amber-300/60 bg-amber-400/20 text-amber-100 hover:bg-amber-400/30'
              }`}
            >
              {priceAdjusted
                ? `Promo Rak Diterapkan (-${formatRupiah(order.priceMismatchDiscount)})`
                : `Terapkan Promo Rak (-${formatRupiah(order.priceMismatchDiscount)})`}
            </button>
          </div>
        )}

        {/* Blok Pembayaran & Deteksi Insiden Uang/QRIS */}
        <div className="rounded-xl border border-white/10 bg-[#0D1326] p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-300">Pembayaran Pelanggan</span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[10.5px] font-bold uppercase text-sky-200">
              {effectiveMethod === 'qris' ? (
                <>
                  <QrCode className="h-3 w-3" /> QRIS
                </>
              ) : effectiveMethod === 'debit' ? (
                <>
                  <CreditCard className="h-3 w-3" /> Debit
                </>
              ) : (
                <>
                  <Banknote className="h-3 w-3" /> Tunai
                </>
              )}
            </span>
          </div>

          {order.isCounterfeitIncident && (
            <div className="rounded-xl border border-rose-400/50 bg-rose-500/15 p-2.5 space-y-2">
              <div className="flex items-start gap-2 text-[11px] text-rose-100">
                <ShieldAlert className="h-4 w-4 text-rose-300 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-rose-200">
                    Indikasi Masalah: {order.counterfeitLabel}
                  </div>
                  {order.counterfeitKind === 'fake_qris' && order.fakeProofAmount !== null && (
                    <div className="text-[10.5px] text-rose-200/90 tabular-nums">
                      Bukti layar pelanggan hanya menunjukkan {formatRupiah(order.fakeProofAmount)}{' '}
                      (seharusnya {formatRupiah(scannedTotal)}).
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !counterfeitRejected;
                  setCounterfeitRejected(next);
                  if (next) {
                    setPaymentMethod('cash');
                  } else {
                    setPaymentMethod(order.initialPaymentMethod);
                  }
                  setChangeGiven(0);
                }}
                className={`w-full min-h-[44px] rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  counterfeitRejected
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-rose-500 text-white hover:bg-rose-400'
                }`}
              >
                {counterfeitRejected
                  ? 'Ditolak — Pelanggan Bayar Tunai Asli'
                  : 'Tolak & Minta Tunai Asli'}
              </button>
            </div>
          )}

          {effectiveMethod === 'cash' ? (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-white/5 p-2 text-center tabular-nums">
                <div>
                  <div className="text-[10px] text-slate-400">Total Belanja</div>
                  <div className="font-mono text-xs font-bold text-white">
                    {formatRupiah(scannedTotal)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Uang Diterima</div>
                  <div className="font-mono text-xs font-bold text-amber-300">
                    {formatRupiah(order.cashTendered)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Kembalian Diberi</div>
                  <div className="font-mono text-xs font-bold text-emerald-300">
                    {formatRupiah(changeGiven)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {cfg.denominations.map((denom) => (
                  <button
                    key={denom}
                    type="button"
                    onClick={() => setChangeGiven((prev) => prev + denom)}
                    className="min-h-[44px] rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 px-2 py-1 font-mono text-[11px] font-bold text-white active:scale-95 cursor-pointer"
                  >
                    {formatDenomButton(denom)}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setChangeGiven(0)}
                  className="min-h-[44px] rounded-xl border border-rose-400/40 bg-rose-500/15 hover:bg-rose-500/25 px-2 py-1 text-[11px] font-bold text-rose-200 flex items-center justify-center gap-1 active:scale-95 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              </div>
              {order.cashTendered === scannedTotal && changeGiven === 0 && (
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-300 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  Uang pas (Kembalian Rp 0).
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl bg-sky-500/10 border border-sky-400/25 px-3 py-2 text-[11px] text-sky-100 tabular-nums">
              Tagihan non-tunai sebesar{' '}
              <span className="font-mono font-bold text-white">{formatRupiah(scannedTotal)}</span>{' '}
              masuk otomatis ke saldo toko tanpa kembalian tunai.
            </div>
          )}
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
            disabled={busy || !allDecided}
            onClick={() => void handleSubmit()}
            title={!allDecided ? 'Putuskan Scan atau Retur untuk semua barang dulu.' : undefined}
            className="flex-1 min-h-[44px] rounded-xl bg-[#F2BC2E] hover:bg-[#f7c948] px-4 py-2 text-xs font-extrabold text-slate-950 shadow disabled:opacity-45 cursor-pointer"
          >
            {busy
              ? 'Mencetak Struk...'
              : allDecided
                ? 'Cetak Struk & Selesaikan'
                : 'Putuskan Semua Barang Dulu'}
          </button>
        </div>
      </div>
    </div>
  );
};
