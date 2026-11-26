import React, { useMemo, useState } from 'react';
import { Activity, Briefcase, Clock, ShieldAlert } from 'lucide-react';
import { formatRupiah } from '../firebase/gameTime';
import {
  computeLivingNeedsStatus,
  formatRemainingSeconds,
  JOB_DISPLAY_NAMES_ID,
  previewCurrentJobVitals,
  type LivingNeedsVitalEntry,
  type VitalKey,
  type WarningTier,
} from '../firebase/vitalsUiHelpers';
import type {
  BalanceConfig,
  CharacterDoc,
  CharacterStatsDoc,
  ComputedStats,
  EconomyConfig,
  GameConfigDoc,
  HousingConfigDoc,
} from '../types/game';
import { StatusTileIcon } from './GameIcons';
import { ModalShell } from './ModalShell';

interface LivingNeedsModalProps {
  open: boolean;
  character: CharacterDoc;
  stats: ComputedStats;
  rawStats?: CharacterStatsDoc | null;
  serverNowMs: number;
  gameConfig: GameConfigDoc;
  balance: BalanceConfig;
  economy: EconomyConfig;
  housing: HousingConfigDoc;
  onClose: () => void;
}

type ModalTab = 'vitals' | 'effects' | 'quotas';

const VITAL_ORDER: VitalKey[] = ['health', 'hunger', 'thirst', 'energy', 'hygiene', 'mood'];

const VITAL_ICON_KIND: Record<
  VitalKey,
  'health' | 'hunger' | 'thirst' | 'energy' | 'hygiene' | 'mood'
> = {
  health: 'health',
  hunger: 'hunger',
  thirst: 'thirst',
  energy: 'energy',
  hygiene: 'hygiene',
  mood: 'mood',
};

const TIER_META: Record<
  WarningTier,
  { label: string; textClass: string; barClass: string }
> = {
  normal: {
    label: 'Aman',
    textClass: 'text-emerald-300',
    barClass: 'bg-emerald-400',
  },
  yellow: {
    label: 'Waspada',
    textClass: 'text-yellow-300',
    barClass: 'bg-yellow-400',
  },
  orange: {
    label: 'Menurun',
    textClass: 'text-orange-300',
    barClass: 'bg-orange-400',
  },
  red: {
    label: 'Kritis',
    textClass: 'text-rose-300',
    barClass: 'bg-[#EC7C70]',
  },
};

export const LivingNeedsModal: React.FC<LivingNeedsModalProps> = ({
  open,
  character,
  stats,
  rawStats,
  serverNowMs,
  gameConfig,
  balance,
  economy,
  housing,
  onClose,
}) => {
  const [tab, setTab] = useState<ModalTab>('vitals');

  const status = useMemo(
    () =>
      computeLivingNeedsStatus({
        character,
        stats,
        rawStats,
        serverNowMs,
        gameConfig,
        balance,
        economy,
        housing,
      }),
    [character, stats, rawStats, serverNowMs, gameConfig, balance, economy, housing]
  );

  const currentJobPreview = useMemo(() => {
    if (!character.currentJob) return null;
    return previewCurrentJobVitals({
      jobId: character.currentJob.jobId,
      energyCost: balance.vitalsPolicy.workGates.minEnergyToStartShiftFloor,
      stats,
      livingStatus: status,
    });
  }, [character.currentJob, balance.vitalsPolicy.workGates.minEnergyToStartShiftFloor, stats, status]);

  const heavyJobsText = status.workGates.heavyJobIds
    .map((id) => JOB_DISPLAY_NAMES_ID[id] ?? id)
    .join(', ');

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Kebutuhan Hidup"
      subtitle={`${character.name} · ${
        status.isHomeless ? 'Tanpa Hunian' : 'Hunian Aktif'
      } · Gerak ${Math.round(status.movementSpeedMultiplier * 100)}%`}
      icon={<Activity className="h-5 w-5" />}
      iconBgClass="bg-sky-500/15 border-sky-400/30 text-sky-300"
      maxWidthClass="sm:max-w-2xl"
    >
      <div className="p-3.5 sm:p-4 space-y-3.5">
        {/* Tab Segmented Control */}
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#10172B] p-1 border border-white/10">
          <button
            type="button"
            onClick={() => setTab('vitals')}
            className={`min-h-[40px] rounded-lg px-2 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'vitals'
                ? 'bg-sky-500 text-slate-950 font-bold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Status Vital
          </button>
          <button
            type="button"
            onClick={() => setTab('effects')}
            className={`min-h-[40px] rounded-lg px-2 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'effects'
                ? 'bg-sky-500 text-slate-950 font-bold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Efek &amp; Kerja
          </button>
          <button
            type="button"
            onClick={() => setTab('quotas')}
            className={`min-h-[40px] rounded-lg px-2 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'quotas'
                ? 'bg-sky-500 text-slate-950 font-bold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Kuota &amp; Batas
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4">
          {tab === 'vitals' && (
            <>
              {(status.starvationActive || status.dirtyHealthActive || status.speedPenaltyPct > 0) && (
                <div className="rounded-xl border border-orange-400/40 bg-orange-950/35 px-3 py-2.5 text-xs text-orange-100 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-orange-200">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    <span>Dampak Kondisi Saat Ini</span>
                  </div>
                  {status.starvationActive && (
                    <p className="text-slate-200">
                      Lapar atau haus habis: penurunan energi naik{' '}
                      <span className="font-mono tabular-nums font-semibold">
                        {balance.vitalsPolicy.crossEffects.starvationEnergyDecayMultiplier}x
                      </span>{' '}
                      dan kesehatan berkurang{' '}
                      <span className="font-mono tabular-nums font-semibold">
                        -{balance.vitalsPolicy.crossEffects.starvationHealthDecayPerGameHour}/jam game
                      </span>
                      .
                    </p>
                  )}
                  {status.dirtyHealthActive && (
                    <p className="text-slate-200">
                      Kebersihan di bawah{' '}
                      <span className="font-mono tabular-nums font-semibold">
                        {balance.vitalsPolicy.crossEffects.dirtyHealthThreshold}%
                      </span>
                      : kesehatan terkikis bertahap hingga{' '}
                      <span className="font-mono tabular-nums font-semibold">
                        -{balance.vitalsPolicy.crossEffects.dirtyHealthDecayPerGameHour}/jam game
                      </span>
                      .
                    </p>
                  )}
                  {status.speedPenaltyPct > 0 && (
                    <p className="text-slate-200">
                      Kelelahan di bawah{' '}
                      <span className="font-mono tabular-nums font-semibold">
                        {balance.vitalsPolicy.crossEffects.lowEnergyPenaltyStart}%
                      </span>
                      : kecepatan jalan berkurang{' '}
                      <span className="font-mono tabular-nums font-semibold">
                        -{status.speedPenaltyPct}%
                      </span>
                      .
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {VITAL_ORDER.map((key) => (
                  <VitalDetailCard key={key} entry={status.vitals[key]} />
                ))}
              </div>
            </>
          )}

          {tab === 'effects' && (
            <div className="space-y-4">
              {/* Gerbang Kesehatan Kerja */}
              <section className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                  <Briefcase className="h-4 w-4 text-amber-300 shrink-0" />
                  <h3>Syarat Kesehatan untuk Bekerja</h3>
                </div>
                <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-slate-950/55">
                  <div className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs">
                    <div>
                      <div className="font-semibold text-white">Pekerjaan Umum &amp; Ringan</div>
                      <div className="text-[11px] text-slate-400">
                        Minimal Kesehatan{' '}
                        <span className="font-mono tabular-nums text-slate-200">
                          {status.workGates.anyWorkMinHealth}%
                        </span>
                      </div>
                    </div>
                    <span
                      className={`font-semibold whitespace-nowrap ${
                        status.workGates.canWorkLight ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {status.workGates.canWorkLight ? 'Memenuhi Syarat' : 'Terblokir (Berobat)'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-white">Pekerjaan Fisik Berat</div>
                      <div className="text-[11px] text-slate-400">
                        {heavyJobsText} · Minimal Kesehatan{' '}
                        <span className="font-mono tabular-nums text-slate-200">
                          {status.workGates.heavyWorkMinHealth}%
                        </span>
                      </div>
                    </div>
                    <span
                      className={`font-semibold whitespace-nowrap shrink-0 ${
                        status.workGates.canWorkHeavy ? 'text-emerald-300' : 'text-orange-300'
                      }`}
                    >
                      {status.workGates.canWorkHeavy ? 'Memenuhi Syarat' : 'Butuh Pemulihan'}
                    </span>
                  </div>
                </div>
              </section>

              {/* Pengaruh Status ke Kecepatan & Produktivitas */}
              <section className="space-y-2">
                <h3 className="text-xs font-bold text-slate-200">
                  Pengaruh Kondisi Tubuh Terhadap Aktivitas
                </h3>
                <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-slate-950/55 text-xs">
                  <div className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <div>
                      <div className="font-semibold text-white">Kecepatan Gerak 3D</div>
                      <div className="text-[11px] text-slate-400">
                        Mulai melambat jika Energi di bawah{' '}
                        <span className="font-mono tabular-nums">
                          {balance.vitalsPolicy.crossEffects.lowEnergyPenaltyStart}%
                        </span>
                      </div>
                    </div>
                    <span
                      className={`font-mono tabular-nums font-bold ${
                        status.speedPenaltyPct > 0 ? 'text-orange-300' : 'text-emerald-300'
                      }`}
                    >
                      {Math.round(status.movementSpeedMultiplier * 100)}%
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <div>
                      <div className="font-semibold text-white">Laju Turun Suasana Hati</div>
                      <div className="text-[11px] text-slate-400">
                        Meningkat hingga{' '}
                        <span className="font-mono tabular-nums">
                          {balance.vitalsPolicy.crossEffects.moodDecayCurveMaxMultiplier}x
                        </span>{' '}
                        bila ada status di bawah{' '}
                        <span className="font-mono tabular-nums">
                          {balance.vitalsPolicy.crossEffects.uncomfortableStartThreshold}%
                        </span>
                      </div>
                    </div>
                    <span
                      className={`font-mono tabular-nums font-bold ${
                        status.moodComfortMultiplier > 1 ? 'text-orange-300' : 'text-emerald-300'
                      }`}
                    >
                      {status.moodComfortMultiplier.toFixed(2)}x
                    </span>
                  </div>

                  {currentJobPreview && character.currentJob && (
                    <div className="flex items-center justify-between gap-3 px-3 py-2.5">
                      <div>
                        <div className="font-semibold text-white">
                          Proyeksi Pengali Gaji ({character.currentJob.title})
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {currentJobPreview.modifiers.isOvertime
                            ? `Shift lembur (${Math.round(currentJobPreview.modifiers.overtimeMultiplier * 100)}%)`
                            : 'Shift reguler'}
                          {currentJobPreview.modifiers.lowHygieneReputationDelta < 0 &&
                            ' · Kebersihan rendah (-1 Reputasi/shift)'}
                          {currentJobPreview.modifiers.highMoodBonus > 0 &&
                            ` · Bonus mood +${Math.round(currentJobPreview.modifiers.highMoodBonus * 100)}%`}
                        </div>
                      </div>
                      <span
                        className={`font-mono tabular-nums font-bold ${
                          currentJobPreview.modifiers.totalPayMultiplier < 1
                            ? 'text-orange-300'
                            : 'text-emerald-300'
                        }`}
                      >
                        {Math.round(currentJobPreview.modifiers.totalPayMultiplier * 100)}%
                      </span>
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {tab === 'quotas' && (
            <div className="space-y-4">
              {/* Kuota Aktivitas & Cooldown */}
              <section className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                  <Clock className="h-4 w-4 text-sky-300 shrink-0" />
                  <h3>Kuota Harian &amp; Jeda Aktivitas (1 Hari Game = 1 Jam Nyata)</h3>
                </div>
                <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-slate-950/55 text-xs">
                  <QuotaRow
                    title="Shift Kerja"
                    detail={`Lembur ${Math.round(
                      status.antiFarming.shifts.overtimeMultiplier * 100
                    )}% setelah shift ke-${status.antiFarming.shifts.softCap}`}
                    used={status.antiFarming.shifts.usedToday}
                    max={status.antiFarming.shifts.maxPerDay}
                    unit="shift"
                    cooldownRemainSec={status.antiFarming.shifts.cooldownRemainSec}
                  />
                  <QuotaRow
                    title="Istirahat Kontrakan"
                    detail={`Gratis +${status.antiFarming.rest.energyPerUse}% Energi`}
                    used={status.antiFarming.rest.usedToday}
                    max={status.antiFarming.rest.maxPerDay}
                    unit="kali"
                    cooldownRemainSec={status.antiFarming.rest.cooldownRemainSec}
                  />
                  <QuotaRow
                    title="Mandi MCK Umum"
                    detail={`Retribusi ${formatRupiah(status.antiFarming.bath.publicBathFee)}`}
                    used={status.antiFarming.bath.usedToday}
                    max={status.antiFarming.bath.maxPerDay}
                    unit="kali"
                    cooldownRemainSec={status.antiFarming.bath.cooldownRemainSec}
                  />
                  <QuotaRow
                    title="Tidur Harian"
                    detail={`Memajukan kondisi tubuh ${
                      housing.livingAndSleep.sleepRules?.sleepGameHours ?? 8
                    } jam game`}
                    used={status.antiFarming.sleep.usedToday}
                    max={status.antiFarming.sleep.maxPerDay}
                    unit="kali"
                    cooldownRemainSec={status.antiFarming.sleep.cooldownRemainSec}
                  />
                </div>
              </section>

              {/* Batas Pemulihan Mood Harian */}
              <section className="space-y-2">
                <h3 className="text-xs font-bold text-slate-200">
                  Batas Kenaikan Suasana Hati Harian
                </h3>
                <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-slate-950/55">
                  {status.moodCaps.map((cap) => {
                    const pct = Math.min(100, Math.round((cap.usedToday / cap.dailyMaxGain) * 100));
                    return (
                      <div key={cap.category} className="px-3 py-2 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-100">{cap.label}</span>
                          <span className="font-mono tabular-nums text-slate-300">
                            +{cap.usedToday}/{cap.dailyMaxGain}{' '}
                            <span className="text-slate-400">(+{cap.perActionGain}/aksi)</span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full bg-amber-300 transition-all duration-200"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </ModalShell>
  );
};

const VitalDetailCard: React.FC<{ entry: LivingNeedsVitalEntry }> = ({ entry }) => {
  const pct = Math.max(0, Math.min(100, Math.round(entry.value)));
  const tierMeta = TIER_META[entry.tier];

  return (
    <div className="rounded-xl border border-white/10 bg-slate-950/55 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <StatusTileIcon kind={VITAL_ICON_KIND[entry.key]} className="h-4 w-4 shrink-0" />
          <span className="text-xs font-bold text-white truncate">{entry.label}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0 text-xs">
          <span className={`font-semibold ${tierMeta.textClass}`}>{tierMeta.label}</span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="font-mono tabular-nums font-bold text-white">{pct}%</span>
        </div>
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800 border border-white/10">
        <div
          style={{ width: `${pct}%` }}
          className={`h-full ${tierMeta.barClass} transition-all duration-300`}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
        <span className="font-mono tabular-nums">
          Turun: {entry.effectiveDecayPerGameHour}/jam game
        </span>
        <span className="font-mono tabular-nums">
          Kuning ≤{entry.thresholds.yellow} · Oranye ≤{entry.thresholds.orange} · Merah ≤
          {entry.thresholds.red}
        </span>
      </div>
      <p className="text-[11px] text-slate-300">{entry.recoveryHint}</p>
    </div>
  );
};

const QuotaRow: React.FC<{
  title: string;
  detail: string;
  used: number;
  max: number;
  unit: string;
  cooldownRemainSec: number;
}> = ({ title, detail, used, max, unit, cooldownRemainSec }) => {
  const exhausted = used >= max;
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2.5">
      <div className="min-w-0">
        <div className="font-semibold text-white">{title}</div>
        <div className="text-[11px] text-slate-400">{detail}</div>
      </div>
      <div className="text-right shrink-0">
        <div
          className={`font-mono tabular-nums font-bold ${
            exhausted ? 'text-orange-300' : 'text-emerald-300'
          }`}
        >
          {used}/{max} {unit}
        </div>
        <div className="text-[11px] font-mono tabular-nums text-slate-400">
          Jeda: {formatRemainingSeconds(cooldownRemainSec)}
        </div>
      </div>
    </div>
  );
};
