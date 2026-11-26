import React from 'react';
import { AlertTriangle, BedDouble, Clock, Moon, Sparkles, Sun, Sunrise } from 'lucide-react';
import { getGameClockInfo } from '../firebase/gameTime';
import type { CharacterDoc, GameConfigDoc, SleepResultInfo } from '../types/game';

interface SleepOverlayModalProps {
  activeSleep: CharacterDoc['activeSleep'] | null;
  wakeSummary: SleepResultInfo | null;
  serverNowMs: number;
  worldClockOffsetMs?: number;
  serverOffsetMs?: number;
  gameConfig: GameConfigDoc;
  sleepGameHours: number;
  busy: boolean;
  onWake: () => void;
  onEarlyCancel: () => void;
  onDismissSummary: () => void;
}

const LOCATION_LABELS: Record<'home' | 'shelter' | 'emperan', string> = {
  home: 'Hunian Pribadi / Kos Sewa',
  shelter: 'Penampungan Sosial',
  emperan: 'Emperan Terbuka',
};

function formatDelta(val: number): string {
  const rounded = Math.round(val);
  if (rounded > 0) return `+${rounded}`;
  return String(rounded);
}

export const SleepOverlayModal: React.FC<SleepOverlayModalProps> = ({
  activeSleep,
  wakeSummary,
  serverNowMs,
  worldClockOffsetMs,
  serverOffsetMs = 0,
  gameConfig,
  sleepGameHours,
  busy,
  onWake,
  onEarlyCancel,
  onDismissSummary,
}) => {
  const [smoothNowMs, setSmoothNowMs] = React.useState(serverNowMs);

  React.useEffect(() => {
    setSmoothNowMs(serverNowMs);
  }, [serverNowMs]);

  React.useEffect(() => {
    if (!activeSleep) return;
    const baseServer = serverNowMs;
    const basePerf = performance.now();
    const id = window.setInterval(() => {
      setSmoothNowMs(baseServer + (performance.now() - basePerf));
    }, 80);
    return () => window.clearInterval(id);
  }, [activeSleep, serverNowMs]);

  if (!activeSleep && !wakeSummary) return null;

  if (activeSleep) {
    const startedMs = Number(activeSleep.startedAtMs || smoothNowMs);
    const completesMs = Math.max(startedMs + 1000, Number(activeSleep.completesAtMs || startedMs + 10000));
    const totalMs = completesMs - startedMs;
    const elapsedMs = Math.max(0, Math.min(totalMs, smoothNowMs - startedMs));
    const progress = totalMs > 0 ? Math.max(0, Math.min(1, elapsedMs / totalMs)) : 1;
    const remainingSec = Math.max(0, Math.ceil((completesMs - serverNowMs) / 1000));

    const dayMs = Math.max(60_000, gameConfig.dayDurationMs || 3_600_000);
    const effectiveOffset = worldClockOffsetMs ?? serverOffsetMs;
    const basePersonalOffset = effectiveOffset - serverOffsetMs;
    const startedWorldMs =
      typeof activeSleep.startedWorldMs === 'number'
        ? activeSleep.startedWorldMs
        : startedMs + basePersonalOffset;
    const advanceMs = sleepGameHours * (dayMs / 24);
    const startClock = getGameClockInfo(startedWorldMs, gameConfig);
    const visualClock = getGameClockInfo(startedWorldMs + progress * advanceMs, gameConfig);
    const targetClock = getGameClockInfo(startedWorldMs + advanceMs, gameConfig);

    const skyLabel =
      progress < 0.35
        ? 'Larut Malam · Terlelap'
        : progress < 0.72
          ? 'Menjelang Subuh · Langit Mulai Cerah'
          : 'Fajar Menyingsing · Hampir Bangun';

    return (
      <div
        className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between"
        role="dialog"
        aria-modal="true"
        aria-label="Cutscene Tidur"
      >
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-700"
          style={{
            background:
              progress < 0.45
                ? 'radial-gradient(circle at 50% 45%, transparent 45%, rgba(7, 11, 26, 0.55) 100%)'
                : 'radial-gradient(circle at 50% 45%, transparent 48%, rgba(251, 191, 116, 0.22) 100%)',
          }}
        />

        <div className="relative z-10 border-b border-slate-200/10 bg-slate-950/92 px-4 py-3 sm:px-6">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 text-slate-100">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/15">
                {progress < 0.35 ? (
                  <Moon className="h-4 w-4 text-sky-300" />
                ) : progress < 0.75 ? (
                  <Sunrise className="h-4 w-4 text-amber-300" />
                ) : (
                  <Sun className="h-4 w-4 text-amber-200" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-300 truncate">
                  {LOCATION_LABELS[activeSleep.locationType] || 'Beristirahat'} · {skyLabel}
                </p>
                <h2 className="text-sm sm:text-base font-bold text-white truncate">
                  {activeSleep.label}
                </h2>
              </div>
            </div>
            <div className="shrink-0 font-mono text-xs sm:text-sm font-bold text-amber-300 tabular-nums">
              {remainingSec > 0 ? `${remainingSec}d` : 'Siap Bangun'}
            </div>
          </div>
        </div>

        <div className="pointer-events-auto relative z-10 border-t border-slate-200/10 bg-slate-950/92 px-4 py-3.5 pb-[max(14px,env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
          <div className="mx-auto max-w-2xl space-y-3 text-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-baseline gap-3">
                <div className="flex items-center gap-2 font-mono text-2xl sm:text-3xl font-extrabold tracking-tight text-white tabular-nums">
                  <Clock className="h-5 w-5 text-sky-300 shrink-0" />
                  <span>{visualClock.formattedTime}</span>
                </div>
                <span className="text-xs font-medium text-amber-200">
                  {visualClock.dayName} · {visualClock.phaseLabel}
                </span>
              </div>

              <div className="text-right font-mono text-xs text-slate-300 tabular-nums">
                <span>
                  {startClock.formattedTime} → {targetClock.formattedTime}
                </span>
                <span className="ml-2 text-sky-300">
                  +{(progress * sleepGameHours).toFixed(1)} / {sleepGameHours} jam
                </span>
              </div>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-lg bg-slate-800">
              <div
                className="h-full bg-gradient-to-r from-sky-400 via-indigo-300 to-amber-300 transition-[width] duration-150"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-[11px] text-slate-400">
                {remainingSec > 0
                  ? 'Bangun awal sebelum selesai akan membatalkan istirahat tanpa pemulihan.'
                  : 'Istirahat selesai. Jam dunia disinkronkan ke waktu bangunmu.'}
              </p>

              {remainingSec <= 0 ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onWake}
                  className="min-h-[44px] shrink-0 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg hover:bg-amber-300 disabled:opacity-60"
                >
                  {busy ? 'Membangunkan...' : 'Bangun Sekarang'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onEarlyCancel}
                  className="min-h-[44px] shrink-0 rounded-xl border border-slate-600 bg-slate-800/90 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-60"
                >
                  {busy ? 'Membatalkan...' : 'Bangun Awal (Batal)'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!wakeSummary) return null;

  const energyFinal = Math.round(wakeSummary.after.energy);
  const hungryOrThirstyCritical = wakeSummary.after.hunger <= 0 || wakeSummary.after.thirst <= 0;
  const startClockInfo =
    typeof wakeSummary.startedWorldMs === 'number'
      ? getGameClockInfo(wakeSummary.startedWorldMs, gameConfig)
      : null;
  const wakeClockInfo =
    typeof wakeSummary.completedWorldAtMs === 'number'
      ? getGameClockInfo(wakeSummary.completedWorldAtMs, gameConfig)
      : null;

  const statRows: Array<{
    key: string;
    label: string;
    before: number;
    after: number;
    delta: number;
    barClass: string;
  }> = [
    {
      key: 'energy',
      label: 'Energi',
      before: wakeSummary.before.energy,
      after: wakeSummary.after.energy,
      delta: wakeSummary.deltas.energy,
      barClass: 'bg-sky-400',
    },
    {
      key: 'hunger',
      label: 'Lapar',
      before: wakeSummary.before.hunger,
      after: wakeSummary.after.hunger,
      delta: wakeSummary.deltas.hunger,
      barClass: 'bg-amber-400',
    },
    {
      key: 'thirst',
      label: 'Haus',
      before: wakeSummary.before.thirst,
      after: wakeSummary.after.thirst,
      delta: wakeSummary.deltas.thirst,
      barClass: 'bg-cyan-400',
    },
    {
      key: 'hygiene',
      label: 'Kebersihan',
      before: wakeSummary.before.hygiene,
      after: wakeSummary.after.hygiene,
      delta: wakeSummary.deltas.hygiene,
      barClass: 'bg-teal-400',
    },
    {
      key: 'mood',
      label: 'Mood',
      before: wakeSummary.before.mood,
      after: wakeSummary.after.mood,
      delta: wakeSummary.deltas.mood,
      barClass: 'bg-emerald-400',
    },
    {
      key: 'health',
      label: 'Kesehatan',
      before: wakeSummary.before.health,
      after: wakeSummary.after.health,
      delta: wakeSummary.deltas.health,
      barClass: 'bg-rose-400',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/80 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Ringkasan Bangun Tidur"
    >
      <div className="w-full sm:max-w-md max-h-[92dvh] sm:max-h-[90vh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-3xl border border-b-0 sm:border-b border-amber-400/35 bg-[#141C33] p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:p-6 text-slate-100 shadow-2xl space-y-4">
        <div className="flex justify-center -mt-2 pb-1 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-white/25" />
        </div>
        <div className="flex items-start gap-3 border-b border-white/10 pb-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-400/15">
            <BedDouble className="h-5 w-5 text-amber-300" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
              {wakeSummary.label || LOCATION_LABELS[wakeSummary.locationType]}
            </p>
            <h2 className="text-base sm:text-lg font-bold text-white leading-snug">
              Bangun segar! Energi pulih ke {energyFinal}%.
            </h2>
            {startClockInfo && wakeClockInfo && (
              <p className="mt-1 font-mono text-xs text-sky-300 tabular-nums">
                Tidur {startClockInfo.formattedTime} → Bangun {wakeClockInfo.formattedTime} · {wakeClockInfo.dayName} ({wakeClockInfo.phaseLabel})
              </p>
            )}
          </div>
        </div>

        {hungryOrThirstyCritical && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/45 bg-rose-950/40 p-3 text-[11px] text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
            <span>
              Lapar atau haus menyentuh 0% selama tidur! Pemulihan kesehatan terhenti dan kesehatanmu menurun. Segera makan/minum.
            </span>
          </div>
        )}

        <div className="space-y-2.5 rounded-2xl border border-slate-800 bg-slate-950/90 p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
            <span className="flex items-center gap-1 font-semibold text-slate-200">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              Perubahan Kondisi (±{wakeSummary.sleepGameHours} jam game)
            </span>
            <span>Sebelum → Sesudah</span>
          </div>

          {statRows.map((row) => {
            const deltaText = formatDelta(row.delta);
            const deltaColor =
              row.delta > 0.5
                ? 'text-emerald-300'
                : row.delta < -0.5
                  ? 'text-rose-300'
                  : 'text-slate-400';
            return (
              <div key={row.key} className="space-y-1 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-300">{row.label}</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {Math.round(row.before)}% → <strong>{Math.round(row.after)}%</strong>{' '}
                    <span className={`font-bold ${deltaColor}`}>({deltaText})</span>
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-lg bg-slate-800">
                  <div
                    className={`h-full ${row.barClass}`}
                    style={{ width: `${Math.max(0, Math.min(100, Math.round(row.after)))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onDismissSummary}
          className="min-h-[44px] w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
        >
          Lanjutkan Aktivitas
        </button>
      </div>
    </div>
  );
};
