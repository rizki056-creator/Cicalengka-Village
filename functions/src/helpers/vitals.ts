import balanceConfig from '../config/balance.json';
import clinicConfig from '../config/clinic.json';
import economyConfig from '../config/economy.json';
import taxConfig from '../config/tax.json';

export const BALANCE_CONFIG = balanceConfig;
export const EFFECTIVE_POLICY_VERSION = Number(balanceConfig.migration.effectivePolicyVersion ?? 1);
export const DEFAULT_GAME_DAY_DURATION_MS = Number(balanceConfig.timeScale.gameDayDurationMs ?? 3_600_000);
export const DEFAULT_GAME_HOURS_PER_DAY = Number(balanceConfig.timeScale.gameHoursPerDay ?? 24);
export const DEFAULT_GAME_EPOCH_MS = 1_704_067_200_000;

export type MoodCapCategory = keyof typeof balanceConfig.vitalsPolicy.dailyMoodCaps;

export interface MoodDailyTracker {
  dayIndex: number;
  gains: Partial<Record<MoodCapCategory, number>>;
}

export interface StatsSnapshot {
  hunger: number;
  thirst: number;
  energy: number;
  health?: number;
  hygiene?: number;
  mood?: number;
  lastCalculatedAtMs: number;
  policyVersion?: number;
}

export interface DecayRates {
  hungerDecayPerHour: number;
  thirstDecayPerHour: number;
  energyDecayPerHour: number;
}

export const DEFAULT_DECAY_RATES: DecayRates = {
  hungerDecayPerHour: Number(balanceConfig.vitalsPolicy.decayRatesPerGameHour.hunger),
  thirstDecayPerHour: Number(balanceConfig.vitalsPolicy.decayRatesPerGameHour.thirst),
  energyDecayPerHour: Number(balanceConfig.vitalsPolicy.decayRatesPerGameHour.energy),
};

export interface LazyStatsOptions {
  isHomeless?: boolean;
  dayDurationMs?: number;
  protectLegacyFaint?: boolean;
}

export interface ComputedSurvivalStats {
  hunger: number;
  thirst: number;
  energy: number;
  health: number;
  hygiene: number;
  mood: number;
  isCritical: boolean;
  didFaint: boolean;
  legacyProtected?: boolean;
}

export function clampStat(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val * 100) / 100));
}

export function getGameDayAndHour(
  nowMs: number,
  dayDurationMs = DEFAULT_GAME_DAY_DURATION_MS,
  epochMs = DEFAULT_GAME_EPOCH_MS
): { dayIndex: number; gameHour: number; dayProgress: number } {
  const safeDayMs = Math.max(60_000, dayDurationMs);
  const elapsed = Math.max(0, nowMs - epochMs);
  const dayIndex = Math.floor(elapsed / safeDayMs);
  const dayProgress = (elapsed % safeDayMs) / safeDayMs;
  const gameHour = Math.floor(dayProgress * DEFAULT_GAME_HOURS_PER_DAY) % DEFAULT_GAME_HOURS_PER_DAY;
  return { dayIndex, gameHour, dayProgress };
}

/**
 * Mengonversi selisih timestamp nyata (ms) menjadi JAM GAME dengan batas clamp offline.
 * 1 hari game = 3.600.000 ms (1 jam nyata) = 24 jam game -> 1 jam game = 150.000 ms (2,5 menit nyata).
 */
export function msToClampedGameHours(
  lastCalculatedAtMs: number,
  nowMs: number,
  dayDurationMs = DEFAULT_GAME_DAY_DURATION_MS
): number {
  const rawElapsedMs = Math.max(0, nowMs - lastCalculatedAtMs);
  const maxOfflineMs = Number(balanceConfig.migration.clampOfflineElapsedMaxRealHours ?? 24) * 3_600_000;
  const clampedMs = Math.min(rawElapsedMs, maxOfflineMs);
  const safeDayMs = Math.max(60_000, dayDurationMs);
  return (clampedMs / safeDayMs) * DEFAULT_GAME_HOURS_PER_DAY;
}

/**
 * Mengambil laju decay efektif per jam game sambil mencegah dokumen config/game lama
 * (sebelum policyVersion diterapkan) membocorkan laju real-hour lama (12/18/10).
 */
export function resolveEffectiveDecayRates(configData?: Record<string, unknown> | null): DecayRates {
  if (!configData || Number(configData.policyVersion || 0) < EFFECTIVE_POLICY_VERSION) {
    return { ...DEFAULT_DECAY_RATES };
  }
  return {
    hungerDecayPerHour: Number(configData.hungerDecayPerHour ?? DEFAULT_DECAY_RATES.hungerDecayPerHour),
    thirstDecayPerHour: Number(configData.thirstDecayPerHour ?? DEFAULT_DECAY_RATES.thirstDecayPerHour),
    energyDecayPerHour: Number(configData.energyDecayPerHour ?? DEFAULT_DECAY_RATES.energyDecayPerHour),
  };
}

/**
 * Mesin satu pintu untuk menghitung seluruh penurunan status vital dalam satuan per JAM GAME,
 * lengkap dengan kurva ketidaknyamanan kontinu, penalti kelaparan/kotor, pengali tunawisma,
 * batas clamp offline 24 jam nyata, dan perlindungan migrasi pemain lama.
 */
export function calculateUnifiedVitals(
  snapshot: StatsSnapshot,
  nowMs: number,
  rates: DecayRates = DEFAULT_DECAY_RATES,
  options: LazyStatsOptions = {}
): ComputedSurvivalStats {
  const elapsedGameHours = msToClampedGameHours(
    snapshot.lastCalculatedAtMs,
    nowMs,
    options.dayDurationMs ?? DEFAULT_GAME_DAY_DURATION_MS
  );
  const homeless = Boolean(options.isHomeless);
  const cross = balanceConfig.vitalsPolicy.crossEffects;

  const energyMult = homeless ? Number(economyConfig.homelessEnergyDecayMultiplier ?? 1.35) : 1;
  const hygieneMult = homeless ? Number(economyConfig.homelessHygieneDecayMultiplier ?? 1.45) : 1;
  const moodMult = homeless ? Number(economyConfig.homelessMoodDecayMultiplier ?? 1.4) : 1;
  const healthMult = homeless ? Number(economyConfig.homelessHealthDecayMultiplier ?? 1.35) : 1;

  const hunger = clampStat(snapshot.hunger - elapsedGameHours * rates.hungerDecayPerHour);
  const thirst = clampStat(snapshot.thirst - elapsedGameHours * rates.thirstDecayPerHour);

  const isStarving = hunger <= 0 || thirst <= 0;
  const starvationEnergyMult = isStarving ? Number(cross.starvationEnergyDecayMultiplier ?? 1.5) : 1;
  const energy = clampStat(
    snapshot.energy - elapsedGameHours * rates.energyDecayPerHour * energyMult * starvationEnergyMult
  );

  const baseHygiene = typeof snapshot.hygiene === 'number' ? snapshot.hygiene : 100;
  const hygieneBaseRate = Number(
    balanceConfig.vitalsPolicy.decayRatesPerGameHour.hygiene ?? economyConfig.hygieneDecayPerHour
  );
  const hygiene = clampStat(baseHygiene - elapsedGameHours * hygieneBaseRate * hygieneMult);

  // Kurva mood kontinu: menurun mulus mulai ambang uncomfortableStartThreshold (35) hingga max 2.0x saat 0
  const baseMood = typeof snapshot.mood === 'number' ? snapshot.mood : 80;
  const comfortThreshold = Number(cross.uncomfortableStartThreshold ?? 35);
  const maxMoodCurveMult = Number(cross.moodDecayCurveMaxMultiplier ?? 2.0);
  const discomfortDeficits = [hunger, thirst, energy, hygiene].map((val) =>
    val < comfortThreshold ? (comfortThreshold - val) / comfortThreshold : 0
  );
  const worstDiscomfort = Math.max(0, ...discomfortDeficits);
  const comfortCurveMult = 1 + worstDiscomfort * Math.max(0, maxMoodCurveMult - 1);
  const moodBaseRate = Number(
    balanceConfig.vitalsPolicy.decayRatesPerGameHour.mood ?? economyConfig.moodDecayPerHour
  );
  const mood = clampStat(baseMood - elapsedGameHours * moodBaseRate * comfortCurveMult * moodMult);

  // Kurva penurunan kesehatan: kelaparan/kehausan/kelelahan ekstrem + kekotoran kontinu di bawah dirtyHealthThreshold
  const baseHealth = typeof snapshot.health === 'number' ? snapshot.health : 100;
  let healthDropRate = 0;
  if (hunger <= 0 || thirst <= 0 || energy <= 0) {
    healthDropRate += Number(
      cross.starvationHealthDecayPerGameHour ?? economyConfig.healthDecayCriticalPerHour ?? 2.0
    );
  }
  const dirtyThreshold = Number(cross.dirtyHealthThreshold ?? 20);
  if (hygiene < dirtyThreshold) {
    const dirtyRatio = Math.min(1, Math.max(0, (dirtyThreshold - hygiene) / dirtyThreshold));
    healthDropRate +=
      dirtyRatio * Number(cross.dirtyHealthDecayPerGameHour ?? economyConfig.healthDecayDirtyPerHour ?? 0.9);
  }

  let health = clampStat(baseHealth - elapsedGameHours * healthDropRate * healthMult);
  let legacyProtected = false;

  const isLegacyUnstamped =
    Boolean(options.protectLegacyFaint) ||
    (typeof snapshot.policyVersion === 'number' && snapshot.policyVersion < EFFECTIVE_POLICY_VERSION);

  if (
    balanceConfig.migration.protectLegacyPlayersFromRetroactiveFaint &&
    isLegacyUnstamped &&
    health <= 0 &&
    baseHealth > 0
  ) {
    health = Math.max(Number(balanceConfig.vitalsPolicy.fainting.reviveStats.health ?? 35), health);
    legacyProtected = true;
  }

  const redHealth = Number(balanceConfig.vitalsPolicy.warningThresholds.health.red ?? 20);
  return {
    hunger,
    thirst,
    energy,
    health,
    hygiene,
    mood,
    isCritical: hunger <= 0 || thirst <= 0 || energy <= 0 || health <= redHealth,
    didFaint: health <= 0,
    ...(legacyProtected ? { legacyProtected: true } : {}),
  };
}

/**
 * Menerapkan batas kenaikan mood harian per kategori sumber pemulihan agar pemain tidak bisa
 * melakukan farming mood tak terbatas dari aktivitas berulang.
 */
export function applyCappedMoodGain(params: {
  currentMood: number;
  tracker?: MoodDailyTracker | null;
  category: MoodCapCategory;
  rawGain?: number;
  nowMs: number;
  dayDurationMs?: number;
  epochMs?: number;
}): {
  nextMood: number;
  appliedGain: number;
  tracker: MoodDailyTracker;
} {
  const { dayIndex } = getGameDayAndHour(
    params.nowMs,
    params.dayDurationMs ?? DEFAULT_GAME_DAY_DURATION_MS,
    params.epochMs ?? DEFAULT_GAME_EPOCH_MS
  );
  const existingGains =
    params.tracker && params.tracker.dayIndex === dayIndex ? { ...params.tracker.gains } : {};
  const cap = balanceConfig.vitalsPolicy.dailyMoodCaps[params.category];
  const requested = typeof params.rawGain === 'number' ? params.rawGain : Number(cap.perActionGain);

  if (requested <= 0) {
    const nextMood = clampStat(params.currentMood + requested);
    return {
      nextMood,
      appliedGain: Math.round((nextMood - params.currentMood) * 100) / 100,
      tracker: { dayIndex, gains: existingGains },
    };
  }

  const usedToday = Number(existingGains[params.category] ?? 0);
  const remaining = Math.max(0, Number(cap.dailyMaxGain) - usedToday);
  const allowedGain = Math.max(0, Math.min(requested, remaining));
  const nextMood = clampStat(params.currentMood + allowedGain);

  existingGains[params.category] = Math.round((usedToday + allowedGain) * 100) / 100;

  return {
    nextMood,
    appliedGain: Math.round((nextMood - params.currentMood) * 100) / 100,
    tracker: { dayIndex, gains: existingGains },
  };
}

/**
 * Faktor pengali kecepatan gerak lokal pemain akibat kelelahan (energi < 25 turun kontinu hingga -30%).
 */
export function computeMovementSpeedMultiplier(energy: number): number {
  const cross = balanceConfig.vitalsPolicy.crossEffects;
  const start = Number(cross.lowEnergyPenaltyStart ?? 25);
  const maxPenalty = Number(cross.maxLowEnergySpeedPenalty ?? 0.3);
  if (energy >= start) return 1;
  const deficitRatio = Math.min(1, Math.max(0, (start - energy) / Math.max(1, start)));
  return Math.round((1 - deficitRatio * maxPenalty) * 1000) / 1000;
}

export function validateWorkStartVitals(params: {
  jobId: string;
  energyCost: number;
  stats: Pick<ComputedSurvivalStats, 'energy' | 'health'>;
}): { ok: true } | { ok: false; message: string } {
  const gates = balanceConfig.vitalsPolicy.workGates;
  const isHeavy = gates.heavyJobIds.includes(params.jobId);
  const minHealth = isHeavy ? Number(gates.heavyWorkMinHealth) : Number(gates.anyWorkMinHealth);

  if (params.stats.health < minHealth) {
    return {
      ok: false,
      message: `Kesehatan terlalu rendah (${Math.round(params.stats.health)}%). Minimal ${minHealth}% untuk bekerja${
        isHeavy ? ' pada pekerjaan berat ini' : ''
      }. Berobat ke Puskesmas/Klinik terlebih dahulu.`,
    };
  }

  const requiredEnergy = Math.max(Number(gates.minEnergyToStartShiftFloor ?? 1), params.energyCost);
  if (params.stats.energy < requiredEnergy) {
    return {
      ok: false,
      message: `Energi tidak cukup (butuh ${requiredEnergy}%, tersisa ${Math.round(params.stats.energy)}%). Istirahat, makan, atau tidur dulu.`,
    };
  }

  return { ok: true };
}

export interface WorkShiftVitalsModifiers {
  energyPenalty: number;
  hygienePenalty: number;
  moodPenalty: number;
  highMoodBonus: number;
  overtimeMultiplier: number;
  totalPayMultiplier: number;
  lowHygieneReputationDelta: number;
  isOvertime: boolean;
}

export function computeWorkShiftVitalsModifiers(params: {
  stats: Pick<ComputedSurvivalStats, 'energy' | 'hygiene' | 'mood'>;
  isBizJob: boolean;
  shiftNumberToday: number;
}): WorkShiftVitalsModifiers {
  const cross = balanceConfig.vitalsPolicy.crossEffects;
  const af = balanceConfig.antiFarming;

  const lowEStart = Number(cross.lowEnergyPenaltyStart ?? 25);
  const energyPenalty =
    params.stats.energy < lowEStart
      ? ((lowEStart - params.stats.energy) / Math.max(1, lowEStart)) * Number(cross.maxLowEnergyPayPenalty ?? 0.35)
      : 0;

  const lowHStart = Number(cross.lowHygienePenaltyStart ?? 25);
  const hygienePenalty =
    params.stats.hygiene < lowHStart
      ? ((lowHStart - params.stats.hygiene) / Math.max(1, lowHStart)) * Number(cross.maxLowHygienePayPenalty ?? 0.15)
      : 0;

  const lowMStart = Number(cross.lowMoodPenaltyStart ?? 25);
  const moodPenalty =
    params.stats.mood < lowMStart
      ? ((lowMStart - params.stats.mood) / Math.max(1, lowMStart)) * Number(cross.maxLowMoodPayPenalty ?? 0.15)
      : 0;

  const highMStart = Number(cross.highMoodBonusStart ?? 75);
  const highMoodBonus =
    !params.isBizJob && params.stats.mood > highMStart
      ? ((params.stats.mood - highMStart) / Math.max(1, 100 - highMStart)) * Number(cross.maxHighMoodPayBonus ?? 0.08)
      : 0;

  const isOvertime = params.shiftNumberToday > Number(af.softCapShiftsPerGameDay ?? 3);
  const overtimeMultiplier = isOvertime ? Number(af.overtimePayMultiplierAfterSoftCap ?? 0.65) : 1;

  const vitalsFactor = Math.max(0.35, 1 - energyPenalty - hygienePenalty - moodPenalty + highMoodBonus);
  const totalPayMultiplier = Math.round(vitalsFactor * overtimeMultiplier * 10000) / 10000;

  return {
    energyPenalty: Math.round(energyPenalty * 1000) / 1000,
    hygienePenalty: Math.round(hygienePenalty * 1000) / 1000,
    moodPenalty: Math.round(moodPenalty * 1000) / 1000,
    highMoodBonus: Math.round(highMoodBonus * 1000) / 1000,
    overtimeMultiplier,
    totalPayMultiplier,
    lowHygieneReputationDelta:
      params.stats.hygiene < lowHStart ? Number(cross.lowHygieneRepDeltaOnShift ?? -1) : 0,
    isOvertime,
  };
}

export function computeFaintReviveOutcome(params: {
  currentMoney: number;
  currentStats: ComputedSurvivalStats;
}): {
  fee: number;
  cashPaid: number;
  billedAmount: number;
  totalFee: number;
  nextMoney: number;
  zeroCashPenaltyApplied: boolean;
  revivedStats: ComputedSurvivalStats;
} {
  const faintCfg = balanceConfig.vitalsPolicy.fainting;
  const maxFee = Number(faintCfg.maxFee ?? clinicConfig.faintPenalty.maxFee);
  const fee = Math.min(Math.max(0, params.currentMoney), maxFee);
  const billedAmount = Math.max(0, maxFee - fee);
  const nextMoney = Math.max(0, params.currentMoney - fee);
  const zeroCashPenaltyApplied = params.currentMoney <= 0;
  const factor = zeroCashPenaltyApplied ? Number(faintCfg.zeroCashRecoveryPenaltyFactor ?? 0.75) : 1;

  const r = faintCfg.reviveStats;
  const revivedStats: ComputedSurvivalStats = {
    hunger: Math.round(r.hunger * factor),
    thirst: Math.round(r.thirst * factor),
    energy: Math.round(r.energy * factor),
    health: Math.round(r.health * factor),
    hygiene: Math.max(Math.round(r.hygiene * factor), params.currentStats.hygiene),
    mood: Math.max(Math.round(r.mood * factor), params.currentStats.mood),
    isCritical: false,
    didFaint: false,
  };

  return {
    fee,
    cashPaid: fee,
    billedAmount,
    totalFee: maxFee,
    nextMoney,
    zeroCashPenaltyApplied,
    revivedStats,
  };
}

export function computeTaxRate(): number {
  return Number(taxConfig.incomeTaxRate ?? 0.08);
}
