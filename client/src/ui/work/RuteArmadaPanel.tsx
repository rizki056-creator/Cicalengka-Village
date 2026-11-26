import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Bike,
  Bus,
  CheckCircle2,
  ClipboardCheck,
  CloudRain,
  PackageCheck,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import {
  getRuteArmadaConfig,
  getRuteWorkplaceConfig,
  normalizeRuteBatch,
  type RuteBatchStop,
  type RutePickupSubmission,
  type RuteStopSubmission,
} from '../../../../functions/src/helpers/ruteArmadaRuntime';
import type { WorkplaceDoc, WorkSessionDoc } from '../../types/game';

export type RutePanelMode = 'load' | 'stop' | 'settle';

interface RuteArmadaPanelProps {
  open: boolean;
  mode: RutePanelMode;
  stop: RuteBatchStop | null;
  openedAtMs: number;
  rankIndex: number;
  isRaining?: boolean;
  workplace: WorkplaceDoc | null;
  session: WorkSessionDoc | null;
  busy?: boolean;
  onSubmitPickup: (submission: RutePickupSubmission) => Promise<void>;
  onSubmitStop: (submission: RuteStopSubmission) => Promise<void>;
  onSettleCod: (amountRp: number) => Promise<void>;
  onClose: () => void;
}

function formatRp(n: number): string {
  return `Rp ${Math.max(0, Math.round(n)).toLocaleString('id-ID')}`;
}

export const RuteArmadaPanel: React.FC<RuteArmadaPanelProps> = ({
  open,
  mode,
  stop,
  openedAtMs,
  rankIndex,
  isRaining = false,
  session,
  busy = false,
  onSubmitPickup,
  onSubmitStop,
  onSettleCod,
  onClose,
}) => {
  const cfg = getRuteArmadaConfig();
  const workplaceId = session?.workplaceId || 'pos_kurir';
  const wpCfg = getRuteWorkplaceConfig(workplaceId);

  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const [selectedLoadPlanId, setSelectedLoadPlanId] = useState<string>('balanced_sembako');

  // State khusus titik stop
  const [selectedPin, setSelectedPin] = useState<string>('');
  const [kurirActionMode, setKurirActionMode] = useState<'deliver' | 'safe_locker' | 'mark_return'>('deliver');
  const [rainCoverApplied, setRainCoverApplied] = useState<boolean>(true);
  const [selectedChangeRp, setSelectedChangeRp] = useState<number>(0);

  const [helmGiven, setHelmGiven] = useState<boolean>(true);
  const [rerouteConfirmed, setRerouteConfirmed] = useState<boolean>(true);
  const [fareCollectedRp, setFareCollectedRp] = useState<number>(0);
  const [selectedManifest, setSelectedManifest] = useState<string>('');
  const [strapSecured, setStrapSecured] = useState<boolean>(true);

  const activeBatch = useMemo(
    () => (open && session ? normalizeRuteBatch(session.state?.ruteBatch) : null),
    [open, session]
  );

  useEffect(() => {
    if (!open) return;
    setNowTickMs(Date.now());
    const timer = window.setInterval(() => setNowTickMs(Date.now()), 300);
    return () => window.clearInterval(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setSelectedLoadPlanId('balanced_sembako');
    if (stop) {
      setSelectedPin('');
      setKurirActionMode(stop.unexpectedEvent === 'rumah_kosong' ? 'safe_locker' : 'deliver');
      setRainCoverApplied(false);
      setSelectedChangeRp(Math.max(0, stop.buyerPaidCash - stop.codAmount));
      setHelmGiven(true);
      setRerouteConfirmed(stop.unexpectedEvent !== 'penumpang_salah_halte');
      setFareCollectedRp(stop.fareTotal);
      setSelectedManifest('');
      setStrapSecured(stop.unexpectedEvent !== 'muatan_geser');
    }
  }, [mode, open, stop?.stopId]);

  const pinChoices = useMemo(() => {
    if (!stop || workplaceId !== 'pos_kurir') return [];
    const pool = (cfg.workplaces.pos_kurir.pins || ['482', '731', '905', '164']) as string[];
    const unique = [stop.pinCode, ...pool.filter((p) => p !== stop.pinCode)].slice(0, 4);
    const shift = stop.stopIndex % unique.length;
    return [...unique.slice(shift), ...unique.slice(0, shift)];
  }, [cfg.workplaces.pos_kurir.pins, stop, workplaceId]);

  const changeChoices = useMemo(() => {
    if (!stop || stop.codAmount <= 0) return [];
    const expected = Math.max(0, stop.buyerPaidCash - stop.codAmount);
    const candidates = new Set<number>([
      expected,
      expected + 10000,
      Math.max(0, expected - 5000),
      0,
    ]);
    return Array.from(candidates).sort((a, b) => a - b);
  }, [stop]);

  if (!open || !session) return null;

  const minBatchLoadMs = Number(cfg.minBatchLoadMs ?? 1200);
  const loadElapsedMs = Math.max(0, nowTickMs - openedAtMs);
  const loadWaitRemainingMs = Math.max(0, minBatchLoadMs - loadElapsedMs);

  const isKurir = workplaceId === 'pos_kurir';
  const isOjek = workplaceId === 'pangkalan_ojek';
  const isAngkot = workplaceId === 'terminal_angkot';
  const isLogistik = workplaceId === 'pasar_grosir';

  const HeaderIcon = isOjek ? Bike : isAngkot ? Bus : isLogistik ? Truck : PackageCheck;
  const headerTitle =
    mode === 'settle'
      ? 'Setoran Tunai COD & Trayek'
      : mode === 'load'
        ? isKurir
          ? 'Rak Sortir Batch Pos Kurir'
          : isOjek
            ? 'Dispatch Order CikOjek'
            : isAngkot
              ? 'Loket Kartu Trayek Angkot'
              : 'Dermaga Muat & Surat Jalan'
        : isKurir
          ? `Serah Terima · ${stop?.resiCode || ''}`
          : isOjek
            ? stop?.kind === 'ojek_pickup'
              ? 'Penjemputan Penumpang CikOjek'
              : 'Tujuan Penurunan CikOjek'
            : isAngkot
              ? `Halte · ${stop?.label || ''}`
              : `Bongkar Kargo · ${stop?.manifestCode || ''}`;

  const canSubmitStop = (() => {
    if (!stop) return false;
    if (isKurir) {
      if (stop.unexpectedEvent === 'rumah_kosong' && kurirActionMode === 'mark_return') {
        return true;
      }
      return selectedPin.length > 0;
    }
    if (isLogistik) {
      return selectedManifest.length > 0 && (!stop.unexpectedEvent || strapSecured);
    }
    return true;
  })();

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-[#F5EFE0]/25 bg-[#141C33]/96 text-[#FFFDF8] shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-white/10 bg-[#141C33] px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/35 bg-amber-500/15 text-[#F7D166]">
              <HeaderIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-extrabold">{headerTitle}</h3>
              <p className="truncate text-[11px] text-slate-300">
                {session.jobTitle} · Jenjang {rankIndex + 1}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3 text-xs">
          {mode === 'load' && (
            <>
              <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-1.5">
                <div className="font-bold text-[#F7D166] flex items-center gap-1.5">
                  <ClipboardCheck className="h-4 w-4" />
                  <span>Briefing Pangkalan ({wpCfg.label})</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {isKurir &&
                    'Ambil tumpukan paket siap antar. Bawa fisik paket ke titik rumah pelanggan, cocokkan PIN resi, dan setor COD di loket.'}
                  {isOjek &&
                    'Ambil order CikOjek resmi, pasangkan helm SNI saat jemput penumpang, lalu antar dengan aman hingga titik tujuan.'}
                  {isAngkot &&
                    'Ambil kartu trayek 4 halte resmi Cicalengka. Ikuti urutan halte, tarik ongkos Rp 5.000/penumpang, lalu setor di terminal.'}
                  {isLogistik &&
                    'Pilih susunan muatan sesuai kapasitas gandar aman (maks 120 kg), terbitkan Surat Jalan, dan bongkar kargo di toko tujuan.'}
                </p>
              </div>

              {isLogistik && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-300">
                    Pilih Susunan Muatan Truk / Pickup
                  </div>
                  {cfg.workplaces.pasar_grosir.cargoLoadPlans.map((plan) => {
                    const selected = selectedLoadPlanId === plan.id;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => setSelectedLoadPlanId(plan.id)}
                        className={`w-full min-h-[48px] flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                          selected
                            ? plan.isBalanced
                              ? 'border-emerald-400 bg-emerald-500/20'
                              : 'border-rose-400 bg-rose-500/20'
                            : 'border-white/15 bg-white/5 hover:bg-white/10'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-white">{plan.label}</div>
                          <div className="text-[10.5px] text-slate-300">
                            {plan.isBalanced
                              ? 'Distribusi seimbang · Sesuai batas gandar 120 kg'
                              : 'PERINGATAN OVERLOAD · Berisiko merusak as roda!'}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-lg px-2 py-1 font-mono text-[11px] font-bold ${
                            plan.isBalanced
                              ? 'bg-emerald-500/25 text-emerald-200'
                              : 'bg-rose-500/25 text-rose-200'
                          }`}
                        >
                          {plan.weightKg} kg
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                disabled={busy || loadWaitRemainingMs > 0}
                onClick={() =>
                  void onSubmitPickup({
                    loadPlanId: isLogistik ? selectedLoadPlanId : null,
                    carryDurationMs: Math.max(minBatchLoadMs, loadElapsedMs),
                  })
                }
                className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#2D7A4E] hover:bg-[#35905C] px-4 py-2.5 text-xs font-extrabold text-white shadow-lg active:scale-95 disabled:opacity-60 cursor-pointer"
              >
                <PackageCheck className="h-4 w-4" />
                <span>
                  {busy
                    ? 'Memproses Muatan...'
                    : loadWaitRemainingMs > 0
                      ? `Menyiapkan Dokumen (${Math.ceil(loadWaitRemainingMs / 1000)}d)...`
                      : isKurir
                        ? 'Angkat Batch Paket & Berangkat'
                        : isOjek
                          ? 'Terima Order CikOjek'
                          : isAngkot
                            ? 'Ambil Kartu Trayek & Mulai Putaran'
                            : 'Muat Kargo & Terbitkan Surat Jalan'}
                </span>
              </button>
            </>
          )}

          {mode === 'stop' && stop && (
            <>
              <div className="rounded-xl border border-white/10 bg-[#10172B] p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#F7D166]">{stop.label}</span>
                  <span className="font-mono text-[10.5px] rounded-md bg-white/10 px-2 py-0.5 text-slate-200">
                    {stop.resiCode}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300">
                  {isKurir
                    ? `Penerima: ${stop.actorName}${stop.isFragile ? ' · Barang Pecah Belah' : ''}`
                    : isOjek
                      ? `Penumpang: ${stop.actorName} · Ongkos ${formatRp(stop.fareTotal)}`
                      : isAngkot
                        ? `+${stop.boarded} naik, -${stop.alighted} turun · Kursi terisi ${activeBatch?.onboardPassengers ?? 0}/${cfg.angkotMaxSeats}`
                        : `Penerima Toko: ${stop.actorName} · Wajib cocokkan Surat Jalan`}
                </div>
              </div>

              {/* Kejadian tak terduga */}
              {stop.unexpectedEvent === 'rumah_kosong' && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 p-2.5 text-amber-100">
                  <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                  <div className="text-[11px]">
                    <div className="font-bold">Rumah Penerima Kosong!</div>
                    Pilih letakkan di loker aman dengan PIN resi, atau tandai retur untuk dibawa kembali ke Rak Sortir Pos.
                  </div>
                </div>
              )}

              {stop.unexpectedEvent === 'penumpang_salah_halte' && (
                <div className="flex items-start gap-2 rounded-xl border border-sky-400/40 bg-sky-500/15 p-2.5 text-sky-100">
                  <AlertTriangle className="h-4 w-4 text-sky-300 shrink-0 mt-0.5" />
                  <div className="space-y-2 flex-1 text-[11px]">
                    <div>
                      <div className="font-bold">Penumpang Bingung / Salah Titik Turun</div>
                      Konfirmasikan penyesuaian titik aman sebelum penumpang turun.
                    </div>
                    <button
                      type="button"
                      onClick={() => setRerouteConfirmed((v) => !v)}
                      className={`w-full min-h-[44px] rounded-lg border px-3 py-1.5 font-bold cursor-pointer ${
                        rerouteConfirmed
                          ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                          : 'border-white/20 bg-white/10 text-slate-200'
                      }`}
                    >
                      {rerouteConfirmed ? '✓ Penyesuaian Titik Aman Dikonfirmasi' : 'Konfirmasi Titik Aman Penumpang'}
                    </button>
                  </div>
                </div>
              )}

              {stop.unexpectedEvent === 'muatan_geser' && (
                <div className="flex items-start gap-2 rounded-xl border border-orange-400/40 bg-orange-500/15 p-2.5 text-orange-100">
                  <AlertTriangle className="h-4 w-4 text-orange-300 shrink-0 mt-0.5" />
                  <div className="space-y-2 flex-1 text-[11px]">
                    <div>
                      <div className="font-bold">Muatan Bak Bergeser di Jalan!</div>
                      Kencangkan ulang tali terpal sebelum membongkar barang agar tidak rusak.
                    </div>
                    <button
                      type="button"
                      onClick={() => setStrapSecured((v) => !v)}
                      className={`w-full min-h-[44px] rounded-lg border px-3 py-1.5 font-bold cursor-pointer ${
                        strapSecured
                          ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                          : 'border-orange-300/60 bg-orange-500/25 text-white'
                      }`}
                    >
                      {strapSecured ? '✓ Tali Terpal Muatan Sudah Kencang' : 'Kencangkan Tali Terpal Sekarang'}
                    </button>
                  </div>
                </div>
              )}

              {/* Kontrol khusus Kurir Pos */}
              {isKurir && (
                <>
                  {stop.unexpectedEvent === 'rumah_kosong' && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setKurirActionMode('safe_locker')}
                        className={`min-h-[44px] rounded-xl border px-2.5 py-2 text-[11px] font-bold cursor-pointer ${
                          kurirActionMode === 'safe_locker'
                            ? 'border-emerald-400 bg-emerald-500/25 text-white'
                            : 'border-white/15 bg-white/5 text-slate-300'
                        }`}
                      >
                        Taruh Loker Aman
                      </button>
                      <button
                        type="button"
                        onClick={() => setKurirActionMode('mark_return')}
                        className={`min-h-[44px] rounded-xl border px-2.5 py-2 text-[11px] font-bold cursor-pointer ${
                          kurirActionMode === 'mark_return'
                            ? 'border-amber-400 bg-amber-500/25 text-white'
                            : 'border-white/15 bg-white/5 text-slate-300'
                        }`}
                      >
                        Tandai Retur ke Pos
                      </button>
                    </div>
                  )}

                  {kurirActionMode !== 'mark_return' && (
                    <>
                      <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-300">Verifikasi PIN Resi Penerima</span>
                          <span className="font-mono font-bold text-[#F7D166]">
                            Slip Resi: {stop.pinCode}
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-2">
                          {pinChoices.map((pin) => (
                            <button
                              key={pin}
                              type="button"
                              onClick={() => setSelectedPin(pin)}
                              className={`min-h-[44px] rounded-xl border font-mono text-sm font-bold cursor-pointer ${
                                selectedPin === pin
                                  ? 'border-emerald-400 bg-emerald-500/25 text-white'
                                  : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                              }`}
                            >
                              {pin}
                            </button>
                          ))}
                        </div>
                      </div>

                      {stop.isFragile && isRaining && (
                        <button
                          type="button"
                          onClick={() => setRainCoverApplied((v) => !v)}
                          className={`w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border px-3 py-2 font-bold cursor-pointer ${
                            rainCoverApplied
                              ? 'border-sky-400 bg-sky-500/25 text-sky-100'
                              : 'border-rose-400/60 bg-rose-500/20 text-rose-100'
                          }`}
                        >
                          <CloudRain className="h-4 w-4" />
                          <span>
                            {rainCoverApplied
                              ? '✓ Pelindung Hujan Terpasang pada Paket Rapuh'
                              : 'Pasang Pelindung Hujan (Sedang Hujan!)'}
                          </span>
                        </button>
                      )}

                      {stop.codAmount > 0 && (
                        <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
                          <div className="flex items-center justify-between text-[11px]">
                            <span>Tagihan COD: <b>{formatRp(stop.codAmount)}</b></span>
                            <span className="text-emerald-300 font-bold">
                              Tunai Pembeli: {formatRp(stop.buyerPaidCash)}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-slate-300">Pilih Uang Kembalian Pas:</div>
                          <div className="grid grid-cols-2 gap-2">
                            {changeChoices.map((chg) => (
                              <button
                                key={chg}
                                type="button"
                                onClick={() => setSelectedChangeRp(chg)}
                                className={`min-h-[44px] rounded-xl border font-mono text-[11.5px] font-bold cursor-pointer ${
                                  selectedChangeRp === chg
                                    ? 'border-[#F7D166] bg-[#F7D166]/20 text-[#F7D166]'
                                    : 'border-white/15 bg-white/5 text-slate-200'
                                }`}
                              >
                                {chg === 0 ? 'Tanpa Kembalian' : formatRp(chg)}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}

              {/* Kontrol khusus Ojek Online */}
              {isOjek && stop.kind === 'ojek_pickup' && (
                <button
                  type="button"
                  onClick={() => setHelmGiven((v) => !v)}
                  className={`w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border px-3 py-2 font-bold cursor-pointer ${
                    helmGiven
                      ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                      : 'border-amber-400 bg-amber-500/20 text-amber-100'
                  }`}
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>
                    {helmGiven
                      ? `✓ Helm SNI Dipakaikan ke ${stop.actorName}`
                      : 'Berikan Helm SNI kepada Penumpang'}
                  </span>
                </button>
              )}

              {/* Kontrol khusus Sopir Angkot */}
              {isAngkot && (
                <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300">
                      Tarikan Ongkos ({stop.boarded} × {formatRp(cfg.angkotFarePerSeat)})
                    </span>
                    <span className="font-mono font-bold text-emerald-300">
                      Target: {formatRp(stop.fareTotal)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFareCollectedRp((v) => Math.max(0, v - 5000))}
                      className="min-h-[44px] min-w-[60px] rounded-xl border border-white/15 bg-white/10 font-bold text-white hover:bg-white/20 cursor-pointer"
                    >
                      -5rb
                    </button>
                    <div className="flex-1 text-center font-mono text-sm font-extrabold text-[#F7D166]">
                      {formatRp(fareCollectedRp)}
                    </div>
                    <button
                      type="button"
                      onClick={() => setFareCollectedRp((v) => v + 5000)}
                      className="min-h-[44px] min-w-[60px] rounded-xl border border-white/15 bg-white/10 font-bold text-white hover:bg-white/20 cursor-pointer"
                    >
                      +5rb
                    </button>
                  </div>
                </div>
              )}

              {/* Kontrol khusus Sopir Logistik */}
              {isLogistik && (
                <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300">Cocokkan Kode Surat Jalan:</span>
                    <span className="font-mono font-bold text-[#F7D166]">{stop.manifestCode}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {cfg.workplaces.pasar_grosir.manifests.map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setSelectedManifest(code)}
                        className={`min-h-[44px] rounded-xl border font-mono text-xs font-bold cursor-pointer ${
                          selectedManifest === code
                            ? 'border-emerald-400 bg-emerald-500/25 text-white'
                            : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        {code}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={busy || !canSubmitStop}
                onClick={() =>
                  void onSubmitStop({
                    stopId: stop.stopId,
                    pinEntered: selectedPin,
                    actionMode: isKurir
                      ? kurirActionMode
                      : isOjek
                        ? stop.kind === 'ojek_pickup'
                          ? 'pickup_helm'
                          : 'dropoff'
                        : isAngkot
                          ? 'collect_fare'
                          : 'unload',
                    rainCoverApplied,
                    isRaining,
                    changeGivenRp: selectedChangeRp,
                    helmGiven,
                    rerouteConfirmed,
                    fareCollectedRp,
                    manifestMatched: selectedManifest,
                    strapSecured,
                  })
                }
                className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#2D7A4E] hover:bg-[#35905C] px-4 py-2.5 text-xs font-extrabold text-white shadow-lg active:scale-95 disabled:opacity-60 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {busy
                    ? 'Menyimpan...'
                    : isKurir
                      ? kurirActionMode === 'mark_return'
                        ? 'Tandai Retur (Bawa ke Pos Kurir)'
                        : 'Selesaikan Serah Terima Paket'
                      : isOjek
                        ? stop.kind === 'ojek_pickup'
                          ? 'Naikkan Penumpang & Jalan'
                          : 'Selesaikan Pengantaran CikOjek'
                        : isAngkot
                          ? 'Catat Halte & Terima Ongkos'
                          : 'Bongkar Kargo & Serahkan Surat Jalan'}
                </span>
              </button>
            </>
          )}

          {mode === 'settle' && (
            <>
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 p-3 space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-emerald-200">
                  <Banknote className="h-4 w-4" />
                  <span>Rekap Tunai COD / Setoran Trayek</span>
                </div>
                <div className="text-[11px] text-slate-200 leading-relaxed">
                  Setorkan seluruh uang tunai yang terkumpul di rute ke loket pangkalan sebelum absen pulang agar tidak dipotong dari gajimu.
                </div>
                <div className="pt-1 font-mono text-lg font-extrabold text-[#F7D166]">
                  {formatRp(session.codCash)}
                </div>
              </div>
              <button
                type="button"
                disabled={busy || session.codCash <= 0}
                onClick={() => void onSettleCod(session.codCash)}
                className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#2D7A4E] hover:bg-[#35905C] px-4 py-2.5 text-xs font-extrabold text-white shadow-lg active:scale-95 disabled:opacity-60 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{busy ? 'Menyetor...' : `Setor Penuh ${formatRp(session.codCash)}`}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
