import React, { useEffect, useState } from 'react';
import { HeartPulse } from 'lucide-react';
import type { ClinicPracticePrompt } from '../../../functions/src/helpers/miniGames';
import { callClaimClinic, callVisitClinic } from '../firebase/api';
import { formatRupiah } from '../firebase/gameTime';
import type { CharacterDoc, ClinicConfigItem } from '../types/game';
import { getNearestValidDestination } from '../world3d/interactions/registry';
import { ClinicTherapyGame } from './minigames/ClinicTherapyGame';
import { ModalShell } from './ModalShell';

interface ClinicModalProps {
  open: boolean;
  character: CharacterDoc;
  clinics: ClinicConfigItem[];
  initialClinicId?: string | null;
  playerPos?: { x: number; z: number };
  serverNowMs: number;
  onGuideToClinic?: (clinicId: string) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const ClinicModal: React.FC<ClinicModalProps> = ({
  open,
  character,
  clinics,
  initialClinicId,
  playerPos,
  serverNowMs,
  onGuideToClinic,
  onClose,
  onNotify,
}) => {
  const [selectedId, setSelectedId] = useState<string>('puskesmas');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialClinicId) {
      setSelectedId(initialClinicId);
      return;
    }
    const currentZone = character.currentZone || 'cicalengka';
    const localClinic = clinics.find((c) => c.zone === currentZone);
    setSelectedId(localClinic?.id ?? clinics[0]?.id ?? 'puskesmas');
  }, [open, initialClinicId, clinics, character.currentZone]);

  if (!open) return null;

  const activeClinic = character.activeClinic;
  const remainSec = activeClinic
    ? Math.max(0, Math.ceil((activeClinic.completesAtMs - serverNowMs) / 1000))
    : 0;
  const clinic = clinics.find((c) => c.id === selectedId) || clinics[0];
  const nearSelectedClinic =
    !playerPos || !clinic
      ? true
      : getNearestValidDestination('clinic', playerPos, {
          character,
          targetClinicId: clinic.id,
        }).inRange;

  const handleVisit = async (packageId: string, pkgName: string) => {
    if (!clinic) return;
    setBusyKey(packageId);
    try {
      await callVisitClinic(clinic.id, packageId);
      onNotify(`Terdaftar untuk ${pkgName} di ${clinic.name}. Tunggu antrean selesai.`);
    } catch (err) {
      onNotify((err as Error)?.message || 'Gagal mendaftar di klinik.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleClaim = async (submission: Record<string, unknown>) => {
    setBusyKey('claim');
    try {
      const res = await callClaimClinic(submission);
      const bonusMsg =
        (res.bonusHealth ?? 0) > 0
          ? ` (+${res.bonusHealth}% bonus terapi!)`
          : '';
      onNotify(`Perawatan selesai! Kesehatan kini ${Math.round(res.health ?? 100)}%${bonusMsg}`);
    } catch (err) {
      onNotify((err as Error)?.message || 'Belum bisa klaim perawatan.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Layanan Kesehatan Priangan"
      subtitle={
        <>
          Saldo:{' '}
          <span className="text-emerald-300 font-semibold font-mono tabular-nums">
            {formatRupiah(character.money)}
          </span>
        </>
      }
      icon={<HeartPulse className="h-4 w-4 sm:h-5 sm:w-5" />}
      iconBgClass="bg-rose-500/15 border-rose-400/35 text-rose-300"
      accentBorderClass="border-rose-500/35"
      maxWidthClass="sm:max-w-md"
    >
      <div className="p-3.5 sm:p-4 space-y-3">
        {/* Antrean Klinik Aktif + Mini-Game Terapi Medis */}
        {activeClinic && (
          <ClinicTherapyGame
            clinicName={activeClinic.clinicName}
            packageName={activeClinic.packageName}
            healthRestore={activeClinic.healthRestore}
            remainSec={remainSec}
            busy={busyKey === 'claim'}
            prompt={(activeClinic.practicePrompt as ClinicPracticePrompt | undefined) ?? null}
            onClaim={(submission) => void handleClaim(submission)}
          />
        )}

        {/* Pilihan Klinik Lintas Kota */}
        <div className="flex gap-1.5 overflow-x-auto rounded-xl bg-[#0D1326] p-1.5 border border-white/10 no-scrollbar">
          {clinics.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedId(c.id)}
              className={`min-h-[40px] flex-1 min-w-[124px] shrink-0 rounded-lg py-1.5 px-2.5 text-left text-xs font-bold transition cursor-pointer ${
                clinic?.id === c.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <div className="truncate">{c.name}</div>
              <div
                className={`text-[10px] uppercase ${
                  clinic?.id === c.id ? 'text-slate-800' : 'text-slate-400'
                }`}
              >
                {c.zone}
              </div>
            </button>
          ))}
        </div>

        {clinic && (
          <div className="space-y-2.5">
            <p className="text-[11px] text-slate-400 leading-relaxed">{clinic.description}</p>
            {!nearSelectedClinic && onGuideToClinic && !activeClinic && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-950/35 p-2.5 text-[11px] text-amber-200 flex flex-wrap items-center justify-between gap-2">
                <span>Kamu sedang berada di luar jangkauan {clinic.name}.</span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGuideToClinic(clinic.id);
                  }}
                  className="min-h-[36px] rounded-lg bg-amber-500 px-3 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                >
                  Arahkan ke Sini
                </button>
              </div>
            )}
            {clinic.packages.map((pkg) => (
              <div
                key={pkg.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0D1326]/85 p-3 hover:border-rose-400/30 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-white">{pkg.name}</div>
                  <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                    +{pkg.healthRestore}% Kesehatan · +{pkg.moodRestore} Mood · Antre {pkg.waitSec}d
                  </div>
                </div>
                {!nearSelectedClinic && onGuideToClinic && !activeClinic ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGuideToClinic(clinic.id);
                    }}
                    className="min-h-[42px] shrink-0 rounded-xl border border-amber-400/60 bg-amber-500/20 px-3.5 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/30 cursor-pointer"
                  >
                    Arahkan
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(activeClinic) || character.money < pkg.cost || busyKey !== null}
                    onClick={() => void handleVisit(pkg.id, pkg.name)}
                    className="min-h-[42px] shrink-0 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 active:scale-95 disabled:bg-slate-800 disabled:text-slate-500 font-mono tabular-nums cursor-pointer"
                  >
                    {busyKey === pkg.id ? '...' : formatRupiah(pkg.cost)}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </ModalShell>
  );
};
