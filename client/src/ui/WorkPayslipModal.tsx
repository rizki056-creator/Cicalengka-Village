import React from 'react';
import { AlertTriangle, Award, CheckCircle2, ReceiptText, Wallet } from 'lucide-react';
import type { WageBreakdownDoc, WorkSessionDoc } from '../types/game';
import { ModalShell } from './ModalShell';

export interface WorkPayslipClaimResult {
  payEarned: number;
  incomeTax: number;
  score: number;
  rankTitle: string;
  skillGains?: Record<string, number>;
  skillBonusApplied?: boolean;
  reputationDelta?: number;
  firedPoorPerformance?: boolean;
  unpaidShortfall?: number;
}

interface WorkPayslipModalProps {
  open: boolean;
  session: WorkSessionDoc | null;
  rankTitle?: string;
  claimResult?: WorkPayslipClaimResult | null;
  highContrastMode?: boolean;
  largeTextMode?: boolean;
  busy?: boolean;
  onClaimWage: () => void;
  onClose: () => void;
}

function formatRp(amount: number): string {
  return `Rp ${Math.max(0, Math.round(amount)).toLocaleString('id-ID')}`;
}

export const WorkPayslipModal: React.FC<WorkPayslipModalProps> = ({
  open,
  session,
  rankTitle,
  claimResult = null,
  highContrastMode = false,
  largeTextMode = false,
  busy = false,
  onClaimWage,
  onClose,
}) => {
  if (!open || !session) return null;

  const breakdown: WageBreakdownDoc = session.wagePreview;
  const isTraining = Boolean(session.isTraining);
  const isClaimed = session.status === 'claimed' || Boolean(claimResult);
  const canClaim = session.status === 'awaiting_claim' && !claimResult;
  const displayNet = isTraining ? 0 : claimResult ? claimResult.payEarned : breakdown.netPay;
  const displayTax = isTraining ? 0 : claimResult ? claimResult.incomeTax : breakdown.incomeTax;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={isTraining ? 'Ringkasan Latihan Hari Pertama' : 'Slip Gaji Shift Kerja'}
      subtitle={`${session.jobTitle} · ${claimResult?.rankTitle || rankTitle || 'Pekerja'}`}
      icon={<ReceiptText className="h-5 w-5" />}
      iconBgClass="bg-[#F7D166]/15 border-[#F7D166]/35 text-[#F7D166]"
      maxWidthClass="sm:max-w-md"
      footer={
        canClaim ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="min-h-[42px] rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              Simpan Nanti
            </button>
            <button
              type="button"
              onClick={onClaimWage}
              disabled={busy}
              className="flex-1 min-h-[42px] flex items-center justify-center gap-2 rounded-xl bg-[#2D7A4E] hover:bg-[#35905C] px-4 py-2 text-xs font-bold text-white shadow-lg active:scale-95 disabled:opacity-60 cursor-pointer"
            >
              <Wallet className="h-4 w-4" />
              <span>
                {busy
                  ? 'Memproses...'
                  : isTraining
                    ? 'Selesaikan Latihan (Rp 0)'
                    : `Klaim ${formatRp(displayNet)}`}
              </span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[42px] rounded-xl bg-[#25314D] hover:bg-[#314064] px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            Tutup Slip Gaji
          </button>
        )
      }
    >
      <div
        className={`p-4 space-y-3 ${largeTextMode ? 'text-sm' : 'text-xs'} ${
          highContrastMode ? 'bg-[#0B1020] text-[#FFFDF8]' : ''
        }`}
      >
        {/* Ringkasan performa */}
        <div className="grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-white/5 p-3 text-center">
          <div>
            <div className="text-[10px] text-slate-400">Satuan Selesai</div>
            <div className="mt-0.5 text-sm font-bold text-emerald-300 tabular-nums">
              {session.counters.unitsDone} unit
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Kualitas Kerja</div>
            <div className="mt-0.5 text-sm font-bold text-sky-300 tabular-nums">
              {breakdown.qualityScore}%
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Kesalahan</div>
            <div
              className={`mt-0.5 text-sm font-bold tabular-nums ${
                session.counters.errors > 0 ? 'text-rose-300' : 'text-slate-200'
              }`}
            >
              {session.counters.errors}x
            </div>
          </div>
        </div>

        {/* Peringatan COD / Setoran belum disetor */}
        {session.codCash > 0 && canClaim && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 p-3 text-amber-100">
            <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
            <div className="leading-relaxed text-[11px]">
              Sisa tunai COD/setoran <b>{formatRp(session.codCash)}</b> akan ikut diperhitungkan saat penutupan shift.
            </div>
          </div>
        )}

        {/* Info Sesi Latihan Rp 0 */}
        {isTraining && (
          <div className="flex items-start gap-2 rounded-xl border border-[#F7D166]/45 bg-[#F7D166]/15 p-3 text-amber-100">
            <Award className="h-4 w-4 text-[#F7D166] shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <div className="font-bold text-[#F7D166]">
                Sesi Latihan Hari Pertama — Upah Rp 0
              </div>
              <div className="text-[11px] text-amber-100/90">
                Latihan orientasi tidak memotong energi/kebersihan dan tidak mengurangi kuota shift harian.
              </div>
            </div>
          </div>
        )}

        {/* Peringatan AFK jika Rp 0 */}
        {!isTraining && breakdown.isAfkZeroPay && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 p-3 text-amber-100">
            <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <div className="font-bold">Pendapatan Rp 0 (Anti-AFK)</div>
              <div className="text-[11px] text-amber-200/90">
                Belum ada unit pekerjaan nyata yang diselesaikan pada shift ini. Selesaikan minimal 1
                tugas kerja untuk memperoleh gaji waktu aktif & satuan.
              </div>
            </div>
          </div>
        )}

        {/* Rincian komponen upah */}
        <div className="rounded-2xl border border-white/10 bg-[#10172B] divide-y divide-white/10">
          <div className="flex items-center justify-between px-3.5 py-2">
            <span className="text-slate-300">
              Gaji Waktu Aktif ({Math.round((breakdown.activeMinutes || 0) * 60)} dtk)
            </span>
            <span className="font-mono font-semibold tabular-nums">
              {formatRp(breakdown.activeTimePay)}
            </span>
          </div>
          <div className="flex items-center justify-between px-3.5 py-2">
            <span className="text-slate-300">Upah Hasil Satuan</span>
            <span className="font-mono font-semibold tabular-nums text-emerald-300">
              +{formatRp(breakdown.unitPayTotal)}
            </span>
          </div>
          <div className="flex items-center justify-between px-3.5 py-2">
            <span className="text-slate-300">Bonus Kualitas</span>
            <span className="font-mono font-semibold tabular-nums text-sky-300">
              +{formatRp(breakdown.qualityBonus)}
            </span>
          </div>
          {breakdown.vehicleBonusPay > 0 && (
            <div className="flex items-center justify-between px-3.5 py-2">
              <span className="text-slate-300">Bonus Armada</span>
              <span className="font-mono font-semibold tabular-nums text-sky-300">
                +{formatRp(breakdown.vehicleBonusPay)}
              </span>
            </div>
          )}
          {(breakdown.educationBonusPay ?? 0) > 0 && (
            <div className="flex items-center justify-between px-3.5 py-2">
              <span className="text-slate-300">
                Bonus Sekolah / Pendidikan (+{Math.round((breakdown.educationBonusRate ?? 0) * 100)}%)
              </span>
              <span className="font-mono font-semibold tabular-nums text-violet-300">
                +{formatRp(breakdown.educationBonusPay ?? 0)}
              </span>
            </div>
          )}
          {breakdown.errorPenalty > 0 && (
            <div className="flex items-center justify-between px-3.5 py-2">
              <span className="text-rose-200">Penalti Kesalahan</span>
              <span className="font-mono font-semibold tabular-nums text-rose-300">
                -{formatRp(breakdown.errorPenalty)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between px-3.5 py-2 text-[11px] text-slate-400">
            <span>
              Pengali Rank ({breakdown.rankMultiplier.toFixed(2)}x) · Kondisi (
              {breakdown.vitalsPayMultiplier.toFixed(2)}x)
            </span>
            <span className="font-mono tabular-nums">{formatRp(breakdown.grossTotal)}</span>
          </div>
          <div className="flex items-center justify-between px-3.5 py-2">
            <span className="text-slate-300">Pajak PPh (3%)</span>
            <span className="font-mono font-semibold tabular-nums text-amber-300">
              -{formatRp(displayTax)}
            </span>
          </div>
          <div className="flex items-center justify-between px-3.5 py-2.5 bg-white/5">
            <span className="font-bold text-sm text-[#FFFDF8]">Upah Bersih Diterima</span>
            <span className="font-mono text-base font-extrabold tabular-nums text-[#F7D166]">
              {formatRp(displayNet)}
            </span>
          </div>
        </div>

        {/* Status setelah klaim */}
        {isClaimed && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-400/35 bg-emerald-500/15 p-3">
            <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1">
              <div className="font-bold text-emerald-200">
                {isTraining
                  ? 'Latihan Hari Pertama Selesai (Rp 0 — Orientasi Tercatat)'
                  : 'Upah Sudah Masuk ke Dompet'}
              </div>
              {claimResult?.skillGains && Object.keys(claimResult.skillGains).length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {Object.entries(claimResult.skillGains).map(([sk, val]) => (
                    <span
                      key={sk}
                      className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[10.5px] font-semibold text-white"
                    >
                      <Award className="h-3 w-3 text-[#F7D166]" />
                      +{val} {sk}
                    </span>
                  ))}
                </div>
              )}
              {typeof claimResult?.reputationDelta === 'number' && claimResult.reputationDelta !== 0 && (
                <div className="text-[11px] text-slate-200">
                  Reputasi Kerja:{' '}
                  <span className="font-bold">
                    {claimResult.reputationDelta > 0 ? '+' : ''}
                    {claimResult.reputationDelta}
                  </span>
                </div>
              )}
              {claimResult?.firedPoorPerformance && (
                <div className="text-[11px] font-bold text-rose-300">
                  Peringatan SP3: performa berturut-turut di bawah standar mengakibatkan pemberhentian.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </ModalShell>
  );
};
