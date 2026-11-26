import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Moon, Warehouse } from 'lucide-react';
import { callSleepAtHome } from '../firebase/api';
import type { GameClockInfo } from '../firebase/gameTime';
import { formatRupiah } from '../firebase/gameTime';
import type { CharacterDoc, HousingConfigDoc } from '../types/game';
import { gameFx } from './minigames/soundFx';
import { ModalShell } from './ModalShell';

interface HomelessSleepModalProps {
  open: boolean;
  mode: 'shelter' | 'emperan';
  spotId?: string;
  spotLabel: string;
  character: CharacterDoc;
  clock: GameClockInfo;
  housingConfig: HousingConfigDoc;
  onOpenSearch: () => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const HomelessSleepModal: React.FC<HomelessSleepModalProps> = ({
  open,
  mode,
  spotId,
  spotLabel,
  character,
  clock,
  housingConfig,
  onOpenSearch,
  onClose,
  onNotify,
}) => {
  const [busy, setBusy] = useState(false);
  const [prepSteps, setPrepSteps] = useState<string[]>([]);

  useEffect(() => {
    if (open) setPrepSteps([]);
  }, [open, mode, spotId]);

  const prepTasks =
    mode === 'shelter'
      ? [
          { id: 'absen', label: 'Daftar Loker Singgah' },
          { id: 'alas', label: 'Rapikan Matras & Selimut' },
          { id: 'tas', label: 'Kunci Barang Bawaan' },
        ]
      : [
          { id: 'alas', label: 'Bentangkan Kardus Kering' },
          { id: 'tas', label: 'Peluk Tas Barang' },
          { id: 'lokasi', label: 'Cek Penerangan Sekitar' },
        ];
  const allPrepped = prepTasks.every((t) => prepSteps.includes(t.id));

  const hs = housingConfig.homelessSettings;
  const shelter = hs.shelter;
  const sleepRules = housingConfig.livingAndSleep.sleepRules;
  const sleepHours = sleepRules?.sleepGameHours ?? 8;
  const maxEnergyToSleep = sleepRules?.maxEnergyToSleep ?? 80;
  const nightStart = sleepRules?.nightBypassStartHour ?? 20;
  const nightEnd = sleepRules?.nightBypassEndHour ?? 5;
  const shelterOpen =
    shelter.openStartHour > shelter.openEndHour
      ? clock.hour >= shelter.openStartHour || clock.hour < shelter.openEndHour
      : clock.hour >= shelter.openStartHour && clock.hour < shelter.openEndHour;

  const handleStartSleep = async () => {
    setBusy(true);
    try {
      await callSleepAtHome('start', mode, undefined, spotId);
      onNotify(
        mode === 'shelter'
          ? `Beristirahat di ${shelter.label}...`
          : `Tidur darurat di ${spotLabel}...`
      );
      onClose();
    } catch (err) {
      onNotify((err as Error)?.message || 'Gagal memulai istirahat.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={spotLabel}
      subtitle={mode === 'shelter' ? 'Tempat Singgah Sosial Malam Hari' : 'Tidur Darurat Tanpa Rumah'}
      icon={mode === 'shelter' ? <Warehouse className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
      iconBgClass={
        mode === 'shelter'
          ? 'bg-sky-500/15 border-sky-400/30 text-sky-300'
          : 'bg-slate-500/15 border-white/15 text-slate-200'
      }
      maxWidthClass="sm:max-w-md"
    >
      <div className="p-3.5 sm:p-4 space-y-3 text-xs">

        {character.homeless && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 space-y-1.5 text-rose-200">
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="h-4 w-4 text-rose-400" />
              <span>Kehidupan Keras Tanpa Hunian</span>
            </div>
            <p className="text-[11px] text-slate-300">
              Tanpa rumah tetap, energi, kebersihan, &amp; mood turun jauh lebih cepat dan pemulihan tidur sangat terbatas.
            </p>
          </div>
        )}

        {mode === 'shelter' ? (
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-1.5 text-[11px] text-slate-300">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-slate-400">
                <Clock className="h-3.5 w-3.5" /> Jam Buka:
              </span>
              <span className={`font-bold ${shelterOpen ? 'text-emerald-300' : 'text-rose-300'}`}>
                {String(shelter.openStartHour).padStart(2, '0')}:00 – {String(shelter.openEndHour).padStart(2, '0')}:00 ({shelterOpen ? 'BUKA' : 'TUTUP'})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Biaya Kebersihan:</span>
              <span className="font-bold text-white">
                {character.money >= shelter.fee ? formatRupiah(shelter.fee) : 'Gratis (Darurat)'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Efek Tidur ({shelter.sleepDurationSec} detik ≈ {sleepHours}j game):</span>
              <span className="text-sky-300">+{shelter.sleepEnergyRestore}% Energi, sedikit kumuh</span>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-1.5 text-[11px] text-slate-300">
            <div className="flex justify-between">
              <span className="text-slate-400">Biaya:</span>
              <span className="font-bold text-emerald-300">Gratis (Emperan Terbuka)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Efek ({hs.emperanSleepDurationSec} detik ≈ {sleepHours}j game):</span>
              <span className="text-amber-300">
                +{hs.emperanSleepEnergyRestore}% Energi, {hs.emperanSleepMoodDelta} Mood, {hs.emperanSleepHygieneDelta} Bersih
              </span>
            </div>
          </div>
        )}

        <div className="rounded-xl border border-slate-800/90 bg-slate-950/70 px-3 py-2 text-[10px] text-slate-400 space-y-0.5">
          <div>
            • Efek tidur setara <strong className="text-slate-200">{sleepHours} jam game</strong> (lapar &amp; haus juga berkurang, jam kota global tidak berubah).
          </div>
          <div>
            • Siang hari hanya bisa tidur saat energi &lt; {maxEnergyToSleep}% (bebas di jam malam {String(nightStart).padStart(2, '0')}:00–{String(nightEnd).padStart(2, '0')}:00).
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-200">
            <span>Persiapan Tempat Tidur</span>
            <span className="font-mono text-sky-300">
              {prepSteps.length}/{prepTasks.length}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {prepTasks.map((t) => {
              const done = prepSteps.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    if (done) return;
                    const next = [...prepSteps, t.id];
                    setPrepSteps(next);
                    if (next.length >= prepTasks.length) {
                      gameFx.successChime();
                    } else {
                      gameFx.chalkTap();
                    }
                  }}
                  className={`min-h-[48px] rounded-xl border p-2 text-center text-[10px] font-bold flex flex-col items-center justify-center gap-1 transition-colors duration-150 ${
                    done
                      ? 'border-emerald-500/60 bg-emerald-950/35 text-emerald-200'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-400/60'
                  }`}
                >
                  {done && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            disabled={busy || (mode === 'shelter' && !shelterOpen) || !allPrepped}
            onClick={() => void handleStartSleep()}
            className="min-h-[44px] w-full rounded-xl bg-sky-500 py-2.5 font-bold text-slate-950 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500"
          >
            {busy
              ? 'Memproses...'
              : mode === 'shelter' && !shelterOpen
                ? `Penampungan Tutup (Buka ${shelter.openStartHour}:00)`
                : !allPrepped
                  ? `Siapkan Tempat Tidur (${prepSteps.length}/3)`
                  : `Tidur di Sini (${mode === 'shelter' ? shelter.sleepDurationSec : hs.emperanSleepDurationSec}d)`}
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSearch();
            }}
            className="min-h-[42px] w-full rounded-xl border border-emerald-500/40 bg-emerald-500/15 py-2 font-semibold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
          >
            Cari Kos Murah (Mulai Rp 15.000)
          </button>
        </div>
      </div>
    </ModalShell>
  );
};
