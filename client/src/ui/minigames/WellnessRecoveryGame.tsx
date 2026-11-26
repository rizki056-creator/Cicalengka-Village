import React, { useEffect, useRef, useState } from 'react';
import { Bath, Moon, Sparkles, Volume2, VolumeX, Wind } from 'lucide-react';
import { gameFx, isMiniGameMuted, setMiniGameMuted } from './soundFx';
import { ModalShell } from '../ModalShell';

export type WellnessGameMode = 'bath' | 'rest' | 'masjid';

interface WellnessRecoveryGameProps {
  open: boolean;
  mode: WellnessGameMode;
  busy?: boolean;
  onComplete: (submission: { completed: true; qualityScore: number }) => void;
  onClose: () => void;
}

export const WellnessRecoveryGame: React.FC<WellnessRecoveryGameProps> = ({
  open,
  mode,
  busy = false,
  onComplete,
  onClose,
}) => {
  const [muted, setMuted] = useState(() => isMiniGameMuted());
  const [stepCount, setStepCount] = useState(0);
  const [waterMeter, setWaterMeter] = useState(18);
  const [phaseLabel, setPhaseLabel] = useState('Siap');
  const [qualityScore, setQualityScore] = useState(0);
  const meterRef = useRef(18);
  const dirRef = useRef(1);

  useEffect(() => {
    if (!open) return;
    setStepCount(0);
    setWaterMeter(18);
    setQualityScore(0);
    setPhaseLabel(
      mode === 'bath'
        ? 'Gosok busa sabun, lalu hentikan kran bilas di zona hijau!'
        : mode === 'masjid'
          ? 'Ikuti ritme wudhu & dzikir tenang sebanyak 4 ketukan.'
          : 'Tarik napas & regangkan badan saat lingkaran menyala hijau (4x).'
    );
  }, [open, mode]);

  useEffect(() => {
    if (!open || stepCount >= 4) return;
    let rafId = 0;
    let last = performance.now();
    const speed = mode === 'bath' ? 88 : 58;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let next = meterRef.current + dirRef.current * speed * dt;
      if (next >= 96) {
        next = 96;
        dirRef.current = -1;
      } else if (next <= 4) {
        next = 4;
        dirRef.current = 1;
      }
      meterRef.current = next;
      setWaterMeter(next);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open, mode, stepCount]);

  const isComplete = stepCount >= 4;

  const handleActionTap = () => {
    if (isComplete || busy) return;
    const inSweetZone = waterMeter >= 35 && waterMeter <= 68;
    const deltaScore = inSweetZone ? 25 : 16;
    const nextScore = Math.min(100, qualityScore + deltaScore);
    const nextStep = stepCount + 1;
    setQualityScore(nextScore);
    setStepCount(nextStep);

    if (inSweetZone) {
      gameFx.scaleClink();
      setPhaseLabel(
        mode === 'bath'
          ? `Bersih & hemat air! (${nextStep}/4)`
          : mode === 'masjid'
            ? `Hati terasa tenteram (${nextStep}/4)`
            : `Napas teratur & otot rileks (${nextStep}/4)`
      );
    } else {
      gameFx.chalkTap();
      setPhaseLabel(
        mode === 'bath'
          ? `Sedikit boros air, lanjut bilas (${nextStep}/4)`
          : `Lanjut ketukan berikutnya (${nextStep}/4)`
      );
    }

    if (nextStep >= 4) {
      gameFx.successChime();
    }
  };

  const title =
    mode === 'bath'
      ? 'Mandi Segar & Hemat Air'
      : mode === 'masjid'
        ? 'Wudhu & Ibadah Tenang'
        : 'Istirahat & Peregangan Badan';

  const Icon = mode === 'bath' ? Bath : mode === 'masjid' ? Sparkles : Moon;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={title}
      subtitle={mode === 'masjid' ? 'Masjid Agung Cicalengka' : 'Selesaikan ritme untuk bonus pemulihan'}
      icon={<Icon className="h-5 w-5" />}
      iconBgClass="bg-emerald-500/15 border-emerald-400/30 text-emerald-300"
      accentBorderClass="border-emerald-500/30"
      maxWidthClass="sm:max-w-sm"
      zIndexClass="z-50"
      headerExtra={
        <button
          type="button"
          onClick={() => {
            const next = !muted;
            setMiniGameMuted(next);
            setMuted(next);
          }}
          className="min-h-[40px] min-w-[40px] rounded-xl border border-white/10 bg-white/5 flex items-center justify-center text-slate-300 hover:bg-white/15 hover:text-white cursor-pointer"
          aria-label="Toggle suara"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-emerald-300" />}
        </button>
      }
    >
      <div className="p-3.5 sm:p-4 space-y-3.5">
        {/* Visual Progress & Status */}
        <div className="rounded-xl border border-white/10 bg-[#10172B] p-3 space-y-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-300 font-semibold flex items-center gap-1.5">
              <Wind className="h-3.5 w-3.5 text-sky-400" />
              Langkah {stepCount}/4
            </span>
            <span className="font-mono font-bold text-emerald-300">Kualitas: {qualityScore}%</span>
          </div>

          <div className="relative h-8 w-full overflow-hidden rounded-xl border border-slate-700 bg-slate-900">
            <div
              className="absolute inset-y-0 border-x border-emerald-400/70 bg-emerald-500/30"
              style={{ left: '35%', width: '33%' }}
            />
            <div
              className="absolute inset-y-0 w-2.5 -ml-1 rounded-sm bg-sky-300 shadow"
              style={{ left: `${waterMeter}%` }}
            />
          </div>

          <p className="text-[11px] text-center text-amber-200 min-h-[18px]">{phaseLabel}</p>
        </div>

        {!isComplete ? (
          <button
            type="button"
            disabled={busy}
            onClick={handleActionTap}
            className="min-h-[46px] w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 transition-colors duration-150"
          >
            {mode === 'bath'
              ? stepCount < 2
                ? `Gosok Sabun (${stepCount + 1}/4)`
                : `Bilas Kran Hemat Air (${stepCount + 1}/4)`
              : mode === 'masjid'
                ? `Ketuk Ritme Tenang (${stepCount + 1}/4)`
                : `Tarik Napas & Rileks (${stepCount + 1}/4)`}
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => onComplete({ completed: true, qualityScore })}
            className="min-h-[46px] w-full rounded-xl bg-amber-400 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-60 transition-colors duration-150"
          >
            {busy
              ? 'Menyimpan...'
              : mode === 'masjid'
                ? 'Selesai Ibadah (Tenangkan Hati)'
                : `Selesaikan (+Bonus ${qualityScore >= 80 ? 'Maksimal' : 'Segar'})`}
          </button>
        )}
      </div>
    </ModalShell>
  );
};
