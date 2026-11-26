import React, { useMemo, useState } from 'react';
import { Bandage, CheckCircle2, Droplets, HeartPulse, Stethoscope, Thermometer } from 'lucide-react';
import type { ClinicPracticePrompt } from '../../../../functions/src/helpers/miniGames';
import { MiniGameHeader } from './MiniGameHeader';
import { gameFx } from './soundFx';

interface ClinicTherapyGameProps {
  clinicName: string;
  packageName: string;
  healthRestore: number;
  remainSec: number;
  busy: boolean;
  prompt: ClinicPracticePrompt | null;
  onClaim: (submission: Record<string, unknown>) => void;
}

export const ClinicTherapyGame: React.FC<ClinicTherapyGameProps> = ({
  clinicName,
  packageName,
  healthRestore,
  remainSec,
  busy,
  prompt,
  onClaim,
}) => {
  const [checkedZones, setCheckedZones] = useState<string[]>([]);
  const [selectedTreatmentId, setSelectedTreatmentId] = useState<string>('');
  const [drops, setDrops] = useState<number>(1);
  const [careSteps, setCareSteps] = useState<number>(0);

  const zones = useMemo(() => prompt?.checkZones ?? [], [prompt]);
  const allZonesChecked = zones.length > 0 && zones.every((z) => checkedZones.includes(z.id));
  const stabilized = careSteps >= 3;
  const targetDrops = prompt?.targetDrops ?? 5;
  const readyCount =
    (allZonesChecked ? 1 : 0) +
    (selectedTreatmentId ? 1 : 0) +
    (stabilized && drops === targetDrops ? 1 : 0);

  if (!prompt) {
    return (
      <div className="mt-3 rounded-xl border border-emerald-500/50 bg-emerald-950/30 p-3 space-y-2">
        <div className="text-xs font-bold text-emerald-300">
          {packageName} — {clinicName}
        </div>
        <button
          type="button"
          disabled={remainSec > 0 || busy}
          onClick={() => onClaim({})}
          className="w-full min-h-[44px] rounded-xl bg-emerald-500 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-400"
        >
          {busy
            ? 'Memproses...'
            : remainSec > 0
              ? `Menunggu antrean (${remainSec} detik)`
              : `Selesaikan & Pulihkan +${healthRestore}% Sehat`}
        </button>
      </div>
    );
  }

  const toggleZone = (id: string) => {
    if (checkedZones.includes(id)) return;
    gameFx.chalkTap();
    setCheckedZones((prev) => [...prev, id]);
  };

  const adjustDrops = (delta: number) => {
    const next = Math.max(0, Math.min(10, drops + delta));
    if (next !== drops) {
      gameFx.scaleClink();
      setDrops(next);
    }
  };

  const handleCareTap = () => {
    if (careSteps >= 3) return;
    const next = careSteps + 1;
    setCareSteps(next);
    if (next >= 3) {
      gameFx.successChime();
    } else {
      gameFx.stampThud(true);
    }
  };

  const canClaim = remainSec <= 0 && !busy;

  return (
    <div className="mt-3 rounded-2xl border border-rose-500/40 bg-slate-950/90 p-3.5 space-y-3">
      <MiniGameHeader
        title={`${packageName} · ${clinicName}`}
        instructions="Lakukan pemeriksaan tanda vital, pilih racikan tepat, dan takar pipet obat untuk bonus pemulihan!"
        phaseLabel={readyCount === 3 ? 'Siap Klaim Bonus' : 'Tindakan Medis'}
        isComplete={readyCount === 3}
        progressCurrent={readyCount}
        progressTotal={3}
        remainSec={remainSec}
      />

      {/* Vitals Monitor Card */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3 space-y-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-bold text-rose-300 flex items-center gap-1.5">
            <HeartPulse className="h-3.5 w-3.5" /> {prompt.patientLabel}
          </span>
          <span className="font-mono text-amber-300">
            {prompt.vitals.tempC}°C · {prompt.vitals.bpm} bpm · {prompt.vitals.bloodPressure}
          </span>
        </div>
        <p className="text-[11px] text-slate-300 leading-snug">{prompt.complaint}</p>
      </div>

      {/* Tahap 1: Scan Tanda Vital */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-bold text-slate-200 flex items-center gap-1.5">
          <Stethoscope className="h-3.5 w-3.5 text-sky-400" />
          1. Periksa 3 Titik Klinis ({checkedZones.length}/{zones.length})
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {zones.map((z) => {
            const done = checkedZones.includes(z.id);
            return (
              <button
                key={z.id}
                type="button"
                onClick={() => toggleZone(z.id)}
                className={`min-h-[44px] w-full rounded-xl border px-3 py-2 text-left text-xs transition-colors duration-150 flex items-center justify-between gap-2 ${
                  done
                    ? 'border-emerald-500/50 bg-emerald-950/35 text-emerald-200'
                    : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-400/60'
                }`}
              >
                <div>
                  <div className="font-bold">{z.label}</div>
                  {done && <div className="text-[10px] text-emerald-300">{z.finding}</div>}
                </div>
                {done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                    Periksa
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tahap 2: Pilih Obat & Takar Pipet */}
      <div className="space-y-2">
        <div className="text-[11px] font-bold text-slate-200 flex items-center gap-1.5">
          <Droplets className="h-3.5 w-3.5 text-amber-400" />
          2. Pilih Penanganan &amp; Takar Pipet ({targetDrops} tetes)
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {prompt.treatments.map((tx) => {
            const active = selectedTreatmentId === tx.id;
            return (
              <button
                key={tx.id}
                type="button"
                onClick={() => {
                  gameFx.chalkTap();
                  setSelectedTreatmentId(tx.id);
                }}
                className={`min-h-[44px] rounded-xl border px-3 py-2 text-left transition-colors duration-150 ${
                  active
                    ? 'border-amber-400 bg-amber-500/15 text-amber-100'
                    : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
                }`}
              >
                <div className="text-xs font-bold">{tx.label}</div>
                <div className="text-[10px] text-slate-400">{tx.hint}</div>
              </button>
            );
          })}
        </div>

        {/* Pipet Tetes Visual */}
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-2.5 flex items-center justify-between gap-3">
          <div className="flex-1 space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-300 font-semibold">Takaran Pipet</span>
              <span
                className={`font-mono font-bold ${
                  drops === targetDrops ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {drops} / {targetDrops} ml
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-md bg-slate-800 border border-slate-700">
              <div
                className={`h-full transition-all duration-150 ${
                  drops === targetDrops ? 'bg-emerald-500' : 'bg-amber-400'
                }`}
                style={{ width: `${Math.min(100, (drops / 10) * 100)}%` }}
              />
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => adjustDrops(-1)}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-700 bg-slate-800 text-sm font-bold text-white hover:bg-slate-700"
            >
              -1
            </button>
            <button
              type="button"
              onClick={() => adjustDrops(1)}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-amber-400/50 bg-amber-500/20 text-sm font-bold text-amber-200 hover:bg-amber-500/30"
            >
              +1
            </button>
          </div>
        </div>
      </div>

      {/* Tahap 3: Balut Kasa / Stabilisasi */}
      <div className="space-y-1.5">
        <button
          type="button"
          disabled={stabilized}
          onClick={handleCareTap}
          className={`min-h-[44px] w-full rounded-xl border px-3 py-2 text-xs font-bold flex items-center justify-center gap-2 transition-colors duration-150 ${
            stabilized
              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
              : 'border-sky-400/60 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30'
          }`}
        >
          {prompt.bandageNeeded ? (
            <Bandage className="h-4 w-4" />
          ) : (
            <Thermometer className="h-4 w-4" />
          )}
          {stabilized
            ? prompt.bandageNeeded
              ? 'Kasa Steril Terpasang Rapi'
              : 'Kondisi Pasien Stabil'
            : prompt.bandageNeeded
              ? `Balut Kasa Steril (${careSteps}/3)`
              : `Kompres & Stabilkan Nadi (${careSteps}/3)`}
        </button>
      </div>

      {/* Klaim Hasil */}
      <button
        type="button"
        disabled={!canClaim}
        onClick={() =>
          onClaim({
            checkedZones,
            treatmentId: selectedTreatmentId,
            measuredDrops: drops,
            stabilized,
          })
        }
        className="min-h-[46px] w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-400 transition-colors duration-150"
      >
        {busy
          ? 'Memproses Perawatan...'
          : remainSec > 0
            ? `Antrean Selesai dalam ${remainSec} detik`
            : `Selesaikan & Pulihkan (+${healthRestore}% + Bonus Terapi)`}
      </button>
    </div>
  );
};
