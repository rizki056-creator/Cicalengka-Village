import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Coins, Dumbbell, MessageSquare, RotateCw, Wrench } from 'lucide-react';
import type { CourseDrillPrompt } from '../../../../functions/src/helpers/miniGames';
import { formatRupiah } from '../../firebase/gameTime';
import { MiniGameHeader } from './MiniGameHeader';
import { gameFx } from './soundFx';

interface CourseDrillGameProps {
  title: string;
  skillKey: string;
  skillGain: number;
  remainSec: number;
  busy: boolean;
  prompt: CourseDrillPrompt | null;
  onClaim: (submission: Record<string, unknown>) => void;
}

const DENOMS = [10_000, 5_000, 2_000, 1_000, 500];

export const CourseDrillGame: React.FC<CourseDrillGameProps> = ({
  title,
  skillKey,
  skillGain,
  remainSec,
  busy,
  prompt,
  onClaim,
}) => {
  // Komunikasi state
  const [dialogueAnswers, setDialogueAnswers] = useState<string[]>([]);
  // Hitung state
  const [tallyTotals, setTallyTotals] = useState<number[]>([0, 0, 0]);
  const [activeOrderIdx, setActiveOrderIdx] = useState<number>(0);
  // Teknis state
  const [gearAngles, setGearAngles] = useState<number[]>(() =>
    prompt?.gearTargets ? prompt.gearTargets.map((g) => g.initialAngle) : [90, 180, 270, 90]
  );
  // Fisik state
  const [needlePos, setNeedlePos] = useState<number>(50);
  const [repHits, setRepHits] = useState<number>(0);
  const [repFeedback, setRepFeedback] = useState<string>('Ketuk saat jarum masuk zona hijau!');
  const needleRef = useRef<number>(50);
  const dirRef = useRef<number>(1);

  useEffect(() => {
    if (prompt?.gearTargets) {
      setGearAngles(prompt.gearTargets.map((g) => g.initialAngle));
    }
  }, [prompt]);

  useEffect(() => {
    if (prompt?.skillKey !== 'fisik') return;
    const req = prompt.requiredReps ?? 6;
    if (repHits >= req) return;

    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let next = needleRef.current + dirRef.current * 115 * dt;
      if (next >= 98) {
        next = 98;
        dirRef.current = -1;
      } else if (next <= 2) {
        next = 2;
        dirRef.current = 1;
      }
      needleRef.current = next;
      setNeedlePos(next);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [prompt, repHits]);

  if (!prompt) {
    return (
      <div className="mt-3 rounded-xl border border-violet-500/50 bg-violet-950/30 p-3 space-y-2">
        <div className="text-xs font-bold text-violet-200">{title}</div>
        <button
          type="button"
          disabled={remainSec > 0 || busy}
          onClick={() => onClaim({})}
          className="w-full min-h-[44px] rounded-xl bg-violet-400 py-2 text-xs font-bold text-slate-950 hover:bg-violet-300 disabled:bg-slate-800 disabled:text-slate-400"
        >
          {busy
            ? 'Memproses...'
            : remainSec > 0
              ? `Belajar (${remainSec} detik lagi)`
              : `Klaim +${skillGain} Skill ${skillKey}`}
        </button>
      </div>
    );
  }

  let progressCurrent = 0;
  let progressTotal = 1;
  let drillReady = false;

  if (prompt.skillKey === 'komunikasi') {
    const rounds = prompt.dialogueRounds ?? [];
    progressTotal = Math.max(1, rounds.length);
    progressCurrent = dialogueAnswers.filter(Boolean).length;
    drillReady = progressCurrent >= progressTotal;
  } else if (prompt.skillKey === 'hitung') {
    const orders = prompt.tallyOrders ?? [];
    progressTotal = Math.max(1, orders.length);
    progressCurrent = orders.filter((o, i) => tallyTotals[i] === o.targetAmount).length;
    drillReady = progressCurrent >= progressTotal;
  } else if (prompt.skillKey === 'teknis') {
    const gears = prompt.gearTargets ?? [];
    progressTotal = Math.max(1, gears.length);
    progressCurrent = gears.filter((g, i) => ((gearAngles[i] ?? 0) % 360) === g.targetAngle).length;
    drillReady = progressCurrent >= progressTotal;
  } else {
    progressTotal = prompt.requiredReps ?? 6;
    progressCurrent = repHits;
    drillReady = repHits >= progressTotal;
  }

  const handleClaim = () => {
    if (prompt.skillKey === 'komunikasi') {
      onClaim({ dialogueAnswers });
    } else if (prompt.skillKey === 'hitung') {
      onClaim({ tallyTotals });
    } else if (prompt.skillKey === 'teknis') {
      onClaim({ gearAngles });
    } else {
      onClaim({ repHits });
    }
  };

  return (
    <div className="mt-3 rounded-2xl border border-violet-500/40 bg-slate-950/90 p-3.5 space-y-3">
      <MiniGameHeader
        title={`${title} · ${prompt.title}`}
        instructions={prompt.instructions}
        phaseLabel={drillReady ? 'Simulasi Lulus (+Bonus +2)' : 'Praktik Aktif'}
        isComplete={drillReady}
        progressCurrent={progressCurrent}
        progressTotal={progressTotal}
        remainSec={remainSec}
      />

      {/* 1. KOMUNIKASI */}
      {prompt.skillKey === 'komunikasi' && prompt.dialogueRounds && (
        <div className="space-y-2.5">
          {prompt.dialogueRounds.map((round, idx) => {
            const chosen = dialogueAnswers[idx];
            return (
              <div
                key={round.id}
                className="rounded-xl border border-slate-800 bg-slate-900 p-2.5 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <MessageSquare className="h-3.5 w-3.5 text-violet-400 shrink-0" />
                    <span>{round.citizenLine}</span>
                  </div>
                </div>
                <p className="text-[10px] text-amber-300/90">{round.moodHint}</p>
                <div className="grid grid-cols-1 gap-1.5 pt-1">
                  {round.responses.map((resp) => {
                    const selected = chosen === resp.id;
                    return (
                      <button
                        key={resp.id}
                        type="button"
                        onClick={() => {
                          gameFx.chalkTap();
                          setDialogueAnswers((prev) => {
                            const next = [...prev];
                            next[idx] = resp.id;
                            return next;
                          });
                        }}
                        className={`min-h-[44px] rounded-xl border px-3 py-2 text-left text-[11px] transition-colors duration-150 ${
                          selected
                            ? 'border-violet-400 bg-violet-500/20 text-white font-semibold'
                            : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {resp.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 2. HITUNG */}
      {prompt.skillKey === 'hitung' && prompt.tallyOrders && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-1.5">
            {prompt.tallyOrders.map((ord, idx) => {
              const matched = tallyTotals[idx] === ord.targetAmount;
              const isActive = activeOrderIdx === idx;
              return (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => setActiveOrderIdx(idx)}
                  className={`min-h-[44px] rounded-xl border p-2 text-left transition-colors duration-150 ${
                    matched
                      ? 'border-emerald-500/60 bg-emerald-950/35 text-emerald-200'
                      : isActive
                        ? 'border-amber-400 bg-amber-500/15 text-amber-100'
                        : 'border-slate-800 bg-slate-900 text-slate-300'
                  }`}
                >
                  <div className="text-[10px] font-bold flex items-center justify-between">
                    <span>{ord.receiptLabel}</span>
                    {matched && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                  </div>
                  <div className="text-xs font-mono font-bold mt-0.5">
                    {formatRupiah(ord.targetAmount)}
                  </div>
                </button>
              );
            })}
          </div>

          {prompt.tallyOrders[activeOrderIdx] && (
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-3 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-200 flex items-center gap-1.5">
                  <Coins className="h-4 w-4 text-amber-400" />
                  Baki {prompt.tallyOrders[activeOrderIdx].receiptLabel}
                </span>
                <span
                  className={`font-mono font-bold ${
                    tallyTotals[activeOrderIdx] === prompt.tallyOrders[activeOrderIdx].targetAmount
                      ? 'text-emerald-300'
                      : 'text-amber-300'
                  }`}
                >
                  {formatRupiah(tallyTotals[activeOrderIdx] || 0)} /{' '}
                  {formatRupiah(prompt.tallyOrders[activeOrderIdx].targetAmount)}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {DENOMS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      const nextVal = (tallyTotals[activeOrderIdx] || 0) + d;
                      if (nextVal === prompt.tallyOrders![activeOrderIdx].targetAmount) {
                        gameFx.cashRegister();
                      } else {
                        gameFx.cashNote();
                      }
                      setTallyTotals((prev) => {
                        const copy = [...prev];
                        copy[activeOrderIdx] = nextVal;
                        return copy;
                      });
                    }}
                    className="min-h-[44px] flex-1 min-w-[78px] rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-2 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    +{formatRupiah(d)}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    gameFx.rejectClack();
                    setTallyTotals((prev) => {
                      const copy = [...prev];
                      copy[activeOrderIdx] = 0;
                      return copy;
                    });
                  }}
                  className="min-h-[44px] rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/20"
                >
                  Reset
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. TEKNIS */}
      {prompt.skillKey === 'teknis' && prompt.gearTargets && (
        <div className="grid grid-cols-2 gap-2">
          {prompt.gearTargets.map((g, idx) => {
            const angle = gearAngles[idx] ?? 0;
            const aligned = angle % 360 === g.targetAngle;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  const nextAngle = (angle + 90) % 360;
                  if (nextAngle === g.targetAngle) {
                    gameFx.successChime();
                  } else {
                    gameFx.stampThud(true);
                  }
                  setGearAngles((prev) => {
                    const copy = [...prev];
                    copy[idx] = nextAngle;
                    return copy;
                  });
                }}
                className={`min-h-[82px] rounded-xl border p-2.5 flex flex-col items-center justify-center gap-1.5 transition-colors duration-150 ${
                  aligned
                    ? 'border-emerald-500/60 bg-emerald-950/40 text-emerald-200'
                    : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400/60'
                }`}
              >
                <div className="relative flex h-10 w-10 items-center justify-center rounded-full border-2 border-slate-600 bg-slate-950">
                  <div
                    className="h-full w-full flex items-start justify-center transition-transform duration-150"
                    style={{ transform: `rotate(${angle}deg)` }}
                  >
                    <span
                      className={`mt-0.5 h-2.5 w-1.5 rounded-sm ${
                        aligned ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                    />
                  </div>
                  <Wrench className="absolute h-3.5 w-3.5 text-slate-400" />
                </div>
                <div className="text-[11px] font-bold leading-tight text-center">{g.label}</div>
                <div className="text-[10px] font-mono flex items-center gap-1 text-slate-400">
                  <RotateCw className="h-3 w-3" /> {aligned ? '0° SEJAJAR' : `${angle}°`}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* 4. FISIK */}
      {prompt.skillKey === 'fisik' && (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-3 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-200 flex items-center gap-1.5">
              <Dumbbell className="h-4 w-4 text-emerald-400" />
              Repetisi Stamina
            </span>
            <span className="font-mono font-bold text-emerald-300">
              {repHits} / {prompt.requiredReps ?? 6}
            </span>
          </div>

          <div className="relative h-7 w-full rounded-xl border border-slate-700 bg-slate-950 overflow-hidden">
            {/* Green Sweet-spot zone: 34% .. 66% */}
            <div
              className="absolute inset-y-0 bg-emerald-500/30 border-x border-emerald-400/70"
              style={{ left: '34%', width: '32%' }}
            />
            {/* Moving Needle */}
            <div
              className="absolute inset-y-0 w-2 -ml-1 rounded-sm bg-amber-300 shadow"
              style={{ left: `${needlePos}%` }}
            />
          </div>

          <div className="text-[11px] text-center text-slate-300">{repFeedback}</div>

          <button
            type="button"
            disabled={drillReady}
            onClick={() => {
              const inZone = needlePos >= 34 && needlePos <= 66;
              if (inZone) {
                gameFx.scaleClink();
                const next = repHits + 1;
                setRepHits(next);
                setRepFeedback(
                  next >= (prompt.requiredReps ?? 6)
                    ? 'Mantap! Target stamina tercapai.'
                    : 'Tepat sasaran! Lanjut repetisi berikutnya.'
                );
                if (next >= (prompt.requiredReps ?? 6)) {
                  gameFx.successChime();
                }
              } else {
                gameFx.rejectClack();
                setRepFeedback('Terlalu cepat/lambat — tunggu masuk zona hijau tengah!');
              }
            }}
            className="min-h-[46px] w-full rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:bg-emerald-500/20 disabled:text-emerald-300"
          >
            {drillReady ? 'Latihan Fisik Selesai!' : 'ANGKAT BEBAN SEKARANG'}
          </button>
        </div>
      )}

      <button
        type="button"
        disabled={remainSec > 0 || busy}
        onClick={handleClaim}
        className="min-h-[46px] w-full rounded-xl bg-violet-400 py-2.5 text-xs font-bold text-slate-950 hover:bg-violet-300 disabled:bg-slate-800 disabled:text-slate-400 transition-colors duration-150"
      >
        {busy
          ? 'Memproses Sertifikat...'
          : remainSec > 0
            ? `Sesi Selesai dalam ${remainSec} detik`
            : `Klaim Sertifikat (+${skillGain}${drillReady ? ' +2 Bonus' : ''} ${skillKey})`}
      </button>
    </div>
  );
};
