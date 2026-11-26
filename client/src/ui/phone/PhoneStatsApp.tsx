import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Briefcase,
  Clock,
  HeartPulse,
  Home,
  Receipt,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { formatRupiah } from '../../firebase/gameTime';
import { getDefaultPhase2Config } from '../../firebase/phase2ConfigCache';
import {
  computeLivingNeedsStatus,
  formatRemainingSeconds,
  JOB_DISPLAY_NAMES_ID,
  previewCurrentJobVitals,
  type LivingNeedsVitalEntry,
  type VitalKey,
  type WarningTier,
} from '../../firebase/vitalsUiHelpers';
import type {
  BalanceConfig,
  CharacterDoc,
  CharacterStatsDoc,
  ComputedStats,
  EconomyConfig,
  GameConfigDoc,
  HousingConfigDoc,
  PropertyDoc,
  SkillKey,
} from '../../types/game';
import { StatusTileIcon } from '../GameIcons';

interface PhoneStatsAppProps {
  character: CharacterDoc;
  stats?: ComputedStats;
  rawStats?: CharacterStatsDoc | null;
  serverNowMs: number;
  gameConfig?: GameConfigDoc;
  balance?: BalanceConfig;
  economy?: EconomyConfig;
  housing?: HousingConfigDoc;
  homeProperty?: PropertyDoc | null;
  unpaidBillsCount?: number;
  onOpenProfileFinance?: (tab?: 'profile' | 'bills' | 'tx') => void;
  onOpenClinic?: () => void;
}

type StatsTab = 'vitals' | 'effects' | 'quotas' | 'skills';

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
  normal: { label: 'Aman', textClass: 'text-emerald-300', barClass: 'bg-emerald-400' },
  yellow: { label: 'Waspada', textClass: 'text-yellow-300', barClass: 'bg-yellow-400' },
  orange: { label: 'Menurun', textClass: 'text-orange-300', barClass: 'bg-orange-400' },
  red: { label: 'Kritis', textClass: 'text-rose-300', barClass: 'bg-[#EC7C70]' },
};

const SKILL_LABELS: Record<SkillKey, string> = {
  komunikasi: 'Komunikasi',
  fisik: 'Fisik & Stamina',
  hitung: 'Hitung-Hitungan',
  teknis: 'Teknis Mesin',
};

const FALLBACK_GAME_CONFIG: GameConfigDoc = {
  dayDurationMs: 3600000,
  epochMs: 1735689600000,
  hungerDecayPerHour: 8,
  thirstDecayPerHour: 10,
  energyDecayPerHour: 6,
  startingMoney: 500000,
};

export const PhoneStatsApp: React.FC<PhoneStatsAppProps> = ({
  character,
  stats,
  rawStats,
  serverNowMs,
  gameConfig,
  balance,
  economy,
  housing,
  homeProperty,
  unpaidBillsCount = 0,
  onOpenProfileFinance,
  onOpenClinic,
}) => {
  const [tab, setTab] = useState<StatsTab>('vitals');

  const phase2Fallback = useMemo(() => getDefaultPhase2Config(), []);
  const effectiveBalance = balance ?? phase2Fallback.balance;
  const effectiveEconomy = economy ?? phase2Fallback.economy;
  const effectiveHousing = housing ?? phase2Fallback.housing;
  const effectiveGameConfig = gameConfig ?? FALLBACK_GAME_CONFIG;

  const effectiveStats: ComputedStats = useMemo(
    () =>
      stats ?? {
        health: character.health ?? 100,
        hunger: 100,
        thirst: 100,
        energy: 100,
        hygiene: character.hygiene ?? 100,
        mood: character.mood ?? 80,
        isCritical: false,
        didFaint: false,
      },
    [stats, character.health, character.hygiene, character.mood]
  );

  const status = useMemo(
    () =>
      computeLivingNeedsStatus({
        character,
        stats: effectiveStats,
        rawStats,
        serverNowMs,
        gameConfig: effectiveGameConfig,
        balance: effectiveBalance,
        economy: effectiveEconomy,
        housing: effectiveHousing,
      }),
    [
      character,
      effectiveStats,
      rawStats,
      serverNowMs,
      effectiveGameConfig,
      effectiveBalance,
      effectiveEconomy,
      effectiveHousing,
    ]
  );

  const currentJobPreview = useMemo(() => {
    if (!character.currentJob) return null;
    return previewCurrentJobVitals({
      jobId: character.currentJob.jobId,
      energyCost: effectiveBalance.vitalsPolicy.workGates.minEnergyToStartShiftFloor,
      stats: effectiveStats,
      livingStatus: status,
    });
  }, [
    character.currentJob,
    effectiveBalance.vitalsPolicy.workGates.minEnergyToStartShiftFloor,
    effectiveStats,
    status,
  ]);

  const heavyJobsText = status.workGates.heavyJobIds
    .map((id) => JOB_DISPLAY_NAMES_ID[id] ?? id)
    .join(', ');
  const skills = character.skills || { komunikasi: 0, fisik: 0, hitung: 0, teknis: 0 };

  return (
    <div className="flex h-full flex-col bg-[#121931] text-[#FFFDF8]">
      {/* Ringkasan Kondisi Atas */}
      <div className="border-b border-white/10 bg-[#161E38] px-3 py-2.5 shrink-0 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            <Activity className="h-4 w-4 text-[#7BC4EB] shrink-0" />
            <span
              className={`truncate font-semibold ${
                status.isHomeless ? 'text-orange-300' : 'text-[#7ECBA1]'
              }`}
            >
              {status.isHomeless ? 'Tanpa Hunian' : 'Hunian Aktif'}
            </span>
          </div>
          <span className="font-mono tabular-nums text-[11px] font-bold text-slate-200 shrink-0">
            Gerak {Math.round(status.movementSpeedMultiplier * 100)}% · Rep {Math.round(character.reputation ?? 60)}
          </span>
        </div>

        {/* 4 Tab Ringkas */}
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#0D1326] p-1 border border-white/10">
          {(
            [
              { id: 'vitals', label: 'Vital' },
              { id: 'effects', label: 'Efek' },
              { id: 'quotas', label: 'Kuota' },
              { id: 'skills', label: 'Skill' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[34px] rounded-lg px-1 text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-[#3BA9A4] text-[#0D1326]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Konten Tab */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {tab === 'vitals' && (
          <>
            {(status.starvationActive || status.dirtyHealthActive || status.speedPenaltyPct > 0) && (
              <div className="rounded-2xl border border-orange-400/40 bg-orange-950/40 p-2.5 text-[11px] text-orange-100 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-orange-200">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>Dampak Kondisi Saat Ini</span>
                </div>
                {status.starvationActive && (
                  <p className="text-slate-200 leading-snug">
                    Lapar/haus habis: penurunan energi{' '}
                    <span className="font-mono tabular-nums font-semibold">
                      {effectiveBalance.vitalsPolicy.crossEffects.starvationEnergyDecayMultiplier}x
                    </span>{' '}
                    dan kesehatan{' '}
                    <span className="font-mono tabular-nums font-semibold">
                      -{effectiveBalance.vitalsPolicy.crossEffects.starvationHealthDecayPerGameHour}/jam game
                    </span>
                    .
                  </p>
                )}
                {status.dirtyHealthActive && (
                  <p className="text-slate-200 leading-snug">
                    Kebersihan di bawah{' '}
                    <span className="font-mono tabular-nums font-semibold">
                      {effectiveBalance.vitalsPolicy.crossEffects.dirtyHealthThreshold}%
                    </span>
                    : kesehatan terkikis bertahap.
                  </p>
                )}
                {status.speedPenaltyPct > 0 && (
                  <p className="text-slate-200 leading-snug">
                    Kelelahan: kecepatan jalan berkurang{' '}
                    <span className="font-mono tabular-nums font-semibold">
                      -{status.speedPenaltyPct}%
                    </span>
                    .
                  </p>
                )}
              </div>
            )}

            {effectiveStats.health < 55 && onOpenClinic && (
              <button
                type="button"
                onClick={onOpenClinic}
                className="w-full min-h-[40px] rounded-xl border border-rose-400/50 bg-rose-500/20 px-3 py-2 text-xs font-bold text-rose-100 hover:bg-rose-500/30 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <HeartPulse className="h-4 w-4 text-rose-300" />
                <span>Kesehatan Menurun · Cek Klinik</span>
              </button>
            )}

            <div className="space-y-2">
              {VITAL_ORDER.map((key) => (
                <PhoneVitalCard key={key} entry={status.vitals[key]} />
              ))}
            </div>
          </>
        )}

        {tab === 'effects' && (
          <div className="space-y-3">
            <section className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                <Briefcase className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                <span>Syarat Kesehatan Kerja</span>
              </div>
              <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#19223E] text-xs">
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="font-semibold text-white">Pekerjaan Umum &amp; Ringan</div>
                    <div className="text-[11px] text-slate-400">
                      Min. Kesehatan{' '}
                      <span className="font-mono tabular-nums text-slate-200">
                        {status.workGates.anyWorkMinHealth}%
                      </span>
                    </div>
                  </div>
                  <span
                    className={`font-bold text-[11px] whitespace-nowrap ${
                      status.workGates.canWorkLight ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {status.workGates.canWorkLight ? 'Memenuhi' : 'Terblokir'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="font-semibold text-white">Pekerjaan Fisik Berat</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {heavyJobsText} (min. {status.workGates.heavyWorkMinHealth}%)
                    </div>
                  </div>
                  <span
                    className={`font-bold text-[11px] whitespace-nowrap shrink-0 ${
                      status.workGates.canWorkHeavy ? 'text-emerald-300' : 'text-orange-300'
                    }`}
                  >
                    {status.workGates.canWorkHeavy ? 'Memenuhi' : 'Perlu Pulih'}
                  </span>
                </div>
              </div>
            </section>

            <section className="space-y-1.5">
              <div className="text-xs font-bold text-slate-200">Pengaruh Kondisi Tubuh</div>
              <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#19223E] text-xs">
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div>
                    <div className="font-semibold text-white">Kecepatan Gerak 3D</div>
                    <div className="text-[11px] text-slate-400">
                      Melambat jika Energi &lt;{' '}
                      <span className="font-mono tabular-nums">
                        {effectiveBalance.vitalsPolicy.crossEffects.lowEnergyPenaltyStart}%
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

                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div>
                    <div className="font-semibold text-white">Laju Turun Mood</div>
                    <div className="text-[11px] text-slate-400">
                      Hingga{' '}
                      <span className="font-mono tabular-nums">
                        {effectiveBalance.vitalsPolicy.crossEffects.moodDecayCurveMaxMultiplier}x
                      </span>{' '}
                      bila stat &lt;{' '}
                      <span className="font-mono tabular-nums">
                        {effectiveBalance.vitalsPolicy.crossEffects.uncomfortableStartThreshold}%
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
                  <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">
                        Gaji ({character.currentJob.title})
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {currentJobPreview.modifiers.isOvertime
                          ? `Lembur ${Math.round(currentJobPreview.modifiers.overtimeMultiplier * 100)}%`
                          : 'Reguler'}
                        {currentJobPreview.modifiers.highMoodBonus > 0 &&
                          ` · Bonus +${Math.round(currentJobPreview.modifiers.highMoodBonus * 100)}%`}
                      </div>
                    </div>
                    <span
                      className={`font-mono tabular-nums font-bold shrink-0 ${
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
          <div className="space-y-3">
            <section className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                <Clock className="h-3.5 w-3.5 text-[#7BC4EB]" />
                <span>Kuota Harian (1 Hari Game = 1 Jam Nyata)</span>
              </div>
              <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#19223E] text-xs">
                <PhoneQuotaRow
                  title="Shift Kerja"
                  detail={`Lembur ${Math.round(status.antiFarming.shifts.overtimeMultiplier * 100)}% setelah shift ke-${status.antiFarming.shifts.softCap}`}
                  used={status.antiFarming.shifts.usedToday}
                  max={status.antiFarming.shifts.maxPerDay}
                  unit="shift"
                  cooldownRemainSec={status.antiFarming.shifts.cooldownRemainSec}
                />
                <PhoneQuotaRow
                  title="Istirahat Kontrakan"
                  detail={`Gratis +${status.antiFarming.rest.energyPerUse}% Energi`}
                  used={status.antiFarming.rest.usedToday}
                  max={status.antiFarming.rest.maxPerDay}
                  unit="kali"
                  cooldownRemainSec={status.antiFarming.rest.cooldownRemainSec}
                />
                <PhoneQuotaRow
                  title="Mandi MCK Umum"
                  detail={`Retribusi ${formatRupiah(status.antiFarming.bath.publicBathFee)}`}
                  used={status.antiFarming.bath.usedToday}
                  max={status.antiFarming.bath.maxPerDay}
                  unit="kali"
                  cooldownRemainSec={status.antiFarming.bath.cooldownRemainSec}
                />
                <PhoneQuotaRow
                  title="Tidur Harian"
                  detail={`Maju ${effectiveHousing.livingAndSleep.sleepRules?.sleepGameHours ?? 8} jam game`}
                  used={status.antiFarming.sleep.usedToday}
                  max={status.antiFarming.sleep.maxPerDay}
                  unit="kali"
                  cooldownRemainSec={status.antiFarming.sleep.cooldownRemainSec}
                />
              </div>
            </section>

            <section className="space-y-1.5">
              <div className="text-xs font-bold text-slate-200">Batas Kenaikan Mood Harian</div>
              <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#19223E]">
                {status.moodCaps.map((cap) => {
                  const pct = Math.min(100, Math.round((cap.usedToday / cap.dailyMaxGain) * 100));
                  return (
                    <div key={cap.category} className="px-3 py-2 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-100">{cap.label}</span>
                        <span className="font-mono tabular-nums text-[11px] text-slate-300">
                          +{cap.usedToday}/{cap.dailyMaxGain}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div style={{ width: `${pct}%` }} className="h-full bg-amber-300" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {tab === 'skills' && (
          <div className="space-y-3">
            {/* Skill Karakter */}
            <section className="rounded-2xl border border-white/10 bg-[#19223E] p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#F7D166]">
                <Award className="h-4 w-4" />
                <span>Kemampuan (Skill)</span>
              </div>
              {(Object.keys(SKILL_LABELS) as SkillKey[]).map((key) => {
                const val = Math.min(100, skills[key] || 0);
                return (
                  <div key={key}>
                    <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                      <span>{SKILL_LABELS[key]}</span>
                      <span className="font-mono tabular-nums font-bold text-white">{val} / 100</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#0D1326] overflow-hidden">
                      <div style={{ width: `${val}%` }} className="h-full bg-[#3BA9A4]" />
                    </div>
                  </div>
                );
              })}
            </section>

            {/* Hunian & Reputasi */}
            <section className="rounded-2xl border border-white/10 bg-[#19223E] p-3 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold text-[#7BC4EB]">
                  <Home className="h-4 w-4" />
                  <span>Hunian &amp; Reputasi</span>
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                    character.homeless
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {character.homeless ? 'Tanpa Rumah' : 'Hunian Aktif'}
                </span>
              </div>

              {homeProperty && !character.homeless ? (
                <div className="space-y-0.5 text-slate-300">
                  <div className="font-semibold text-white">{homeProperty.name}</div>
                  <div className="text-[11px] text-slate-400">
                    Tipe <span className="uppercase">{homeProperty.type}</span> · Kondisi{' '}
                    <span className="font-mono tabular-nums">{Math.round(homeProperty.condition)}%</span>
                  </div>
                </div>
              ) : (
                <div className="text-[11px] text-rose-300/90">
                  Belum menempati rumah tetap. Energi &amp; mood turun lebih cepat saat di jalan.
                </div>
              )}

              <div className="pt-2 border-t border-white/10 space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1 text-slate-300">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                    Reputasi Warga
                  </span>
                  <span className="font-mono tabular-nums font-bold text-white">
                    {Math.round(character.reputation ?? 60)} / 100
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[#0D1326] overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, Math.max(0, character.reputation ?? 60))}%` }}
                    className="h-full bg-sky-400"
                  />
                </div>
              </div>
            </section>

            {/* Karier & Tagihan */}
            <section className="rounded-2xl border border-white/10 bg-[#19223E] p-3 text-xs space-y-1.5">
              <div className="font-bold text-white">Karier &amp; Riwayat</div>
              {character.currentJob ? (
                <>
                  <div className="text-emerald-300 font-semibold">
                    {character.currentJob.title} · {character.currentJob.rankTitle}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {character.currentJob.employer} ·{' '}
                    <span className="font-mono tabular-nums">
                      {character.currentJob.shiftsCompleted} shift
                    </span>
                  </div>
                </>
              ) : (
                <div className="text-[11px] text-slate-400">
                  Belum bekerja. Lamar pekerjaan lewat menu Kerja.
                </div>
              )}
              <div className="text-[11px] text-slate-400">
                Pingsan darurat:{' '}
                <span className="font-mono tabular-nums text-slate-200">
                  {character.faintedCount ?? 0} kali
                </span>
              </div>

              {onOpenProfileFinance && (
                <button
                  type="button"
                  onClick={() => onOpenProfileFinance(unpaidBillsCount > 0 ? 'bills' : 'tx')}
                  className="mt-2 w-full min-h-[40px] rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-bold text-[#FFFDF8] hover:bg-white/15 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Receipt className="h-4 w-4 text-[#86C76D]" />
                  <span>
                    Buka Tagihan &amp; Mutasi
                    {unpaidBillsCount > 0 ? ` (${unpaidBillsCount})` : ''}
                  </span>
                </button>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};

const PhoneVitalCard: React.FC<{ entry: LivingNeedsVitalEntry }> = ({ entry }) => {
  const pct = Math.max(0, Math.min(100, Math.round(entry.value)));
  const tierMeta = TIER_META[entry.tier];

  return (
    <div className="rounded-2xl border border-white/10 bg-[#19223E] p-2.5 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <StatusTileIcon kind={VITAL_ICON_KIND[entry.key]} className="h-4 w-4 shrink-0" />
          <span className="text-xs font-bold text-white truncate">{entry.label}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 text-xs">
          <span className={`font-semibold text-[11px] ${tierMeta.textClass}`}>{tierMeta.label}</span>
          <span className="text-slate-600">·</span>
          <span className="font-mono tabular-nums font-bold text-white">{pct}%</span>
        </div>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0D1326]">
        <div style={{ width: `${pct}%` }} className={`h-full ${tierMeta.barClass}`} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-2 text-[10px] text-slate-400">
        <span className="font-mono tabular-nums">
          Turun {entry.effectiveDecayPerGameHour}/jam game
        </span>
        <span className="truncate text-slate-300">{entry.recoveryHint}</span>
      </div>
    </div>
  );
};

const PhoneQuotaRow: React.FC<{
  title: string;
  detail: string;
  used: number;
  max: number;
  unit: string;
  cooldownRemainSec: number;
}> = ({ title, detail, used, max, unit, cooldownRemainSec }) => {
  const exhausted = used >= max;
  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2.5">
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
        <div className="text-[10px] font-mono tabular-nums text-slate-400">
          Jeda {formatRemainingSeconds(cooldownRemainSec)}
        </div>
      </div>
    </div>
  );
};

export default PhoneStatsApp;
