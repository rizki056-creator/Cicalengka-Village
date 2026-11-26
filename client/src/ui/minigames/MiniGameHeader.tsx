import React, { useState } from 'react';
import { CheckCircle2, Clock, Volume2, VolumeX } from 'lucide-react';
import { isMiniGameMuted, setMiniGameMuted } from './soundFx';

interface MiniGameHeaderProps {
  title: string;
  instructions: string;
  phaseLabel: string;
  isComplete?: boolean;
  progressCurrent: number;
  progressTotal: number;
  remainSec?: number;
}

export const MiniGameHeader: React.FC<MiniGameHeaderProps> = ({
  title,
  instructions,
  phaseLabel,
  isComplete = false,
  progressCurrent,
  progressTotal,
  remainSec,
}) => {
  const [muted, setMuted] = useState(() => isMiniGameMuted());
  const safeTotal = Math.max(1, progressTotal);
  const pct = Math.max(0, Math.min(100, Math.round((progressCurrent / safeTotal) * 100)));

  return (
    <div className="space-y-2.5 border-b border-white/10 pb-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold text-white leading-snug">{title}</div>
          <p className="mt-0.5 text-[11px] text-slate-300 leading-snug">{instructions}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            const next = !muted;
            setMiniGameMuted(next);
            setMuted(next);
          }}
          className="shrink-0 min-h-[36px] min-w-[36px] rounded-xl border border-white/10 bg-white/5 flex items-center justify-center text-slate-300 hover:bg-white/15 hover:text-white cursor-pointer"
          aria-label="Toggle suara"
        >
          {muted ? (
            <VolumeX className="h-4 w-4 text-slate-400" />
          ) : (
            <Volume2 className="h-4 w-4 text-emerald-300" />
          )}
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-semibold ${
            isComplete
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              : 'border-amber-400/35 bg-amber-500/15 text-amber-200'
          }`}
        >
          {isComplete && <CheckCircle2 className="h-3 w-3" />}
          {phaseLabel}
        </span>

        <div className="flex items-center gap-2 font-mono">
          {typeof remainSec === 'number' && remainSec > 0 && (
            <span className="inline-flex items-center gap-1 text-slate-300">
              <Clock className="h-3 w-3 text-sky-400" />
              {remainSec}d
            </span>
          )}
          <span className={isComplete ? 'font-bold text-emerald-300' : 'text-slate-300'}>
            {progressCurrent}/{safeTotal}
          </span>
        </div>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className={`h-full transition-all duration-200 ${
            isComplete ? 'bg-emerald-400' : 'bg-amber-400'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
