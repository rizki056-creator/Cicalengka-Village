import balanceConfig from '../config/balance.json';
import economyConfig from '../config/economy.json';
import furnitureConfig from '../config/furniture.json';
import housingConfig from '../config/housing.json';
import { calculateLazyStats, DEFAULT_DECAY_RATES, type ComputedSurvivalStats, type DecayRates } from './stats';
import { applyCappedMoodGain, clampStat, type MoodDailyTracker } from './vitals';

export type SleepLocationType = 'home' | 'shelter' | 'emperan';

export interface ResolvedSleepRules {
  sleepGameHours: number;
  maxEnergyToSleep: number;
  nightBypassStartHour: number;
  nightBypassEndHour: number;
  sleepCooldownSec: number;
  maxSleepsPerGameDay: number;
  wakeSkewToleranceMs: number;
  sleepDecayMultipliers: {
    hunger: number;
    thirst: number;
    hygiene: number;
    mood: number;
  };
}

export interface SleepEffectsSummary {
  locationType: SleepLocationType;
  sleepGameHours: number;
  startedWorldMs?: number;
  completedWorldAtMs?: number;
  before: ComputedSurvivalStats;
  after: ComputedSurvivalStats;
  moodDailyTracker?: MoodDailyTracker;
  deltas: {
    energy: number;
    hunger: number;
    thirst: number;
    hygiene: number;
    mood: number;
    health: number;
  };
}

export interface ActiveSleepRecord {
  sleepId?: string;
  locationType: SleepLocationType;
  propertyId?: string | null;
  label: string;
  startedAtMs: number;
  startedWorldMs?: number;
  completesAtMs: number;
}

export interface SleepStartValidationInput {
  locationType: unknown;
  currentZone?: unknown;
  activeTrip?: { arrivesAtMs?: number } | null;
  activeShift?: unknown;
  sentence?: { active?: boolean } | null;
  sentenceServingUntilMs?: number | null;
  drivingVehicleId?: unknown;
  activeSleep?: unknown;
  currentStats: ComputedSurvivalStats;
  lastSleepAtMs?: number | null;
  sleepDayIndex?: number | null;
  sleepCountToday?: number | null;
  nowMs: number;
  gameTimeOffsetMs?: number;
  dayDurationMs?: number;
  epochMs?: number;
  housingCfg?: typeof housingConfig;
}

export type SleepStartValidationResult =
  | { ok: true; locationType: SleepLocationType; gameDayIndex: number; gameHour: number }
  | {
      ok: false;
      code: 'invalid-argument' | 'failed-precondition' | 'resource-exhausted';
      message: string;
    };

export const DEFAULT_EPOCH_MS = 1_704_067_200_000;
export const DEFAULT_DAY_DURATION_MS = Number(balanceConfig.timeScale.gameDayDurationMs ?? 3_600_000);

export function resolveSleepRules(housingCfg: typeof housingConfig = housingConfig): ResolvedSleepRules {
  const bundled = housingConfig.livingAndSleep.sleepRules;
  const raw = (housingCfg.livingAndSleep as { sleepRules?: Partial<ResolvedSleepRules> }).sleepRules;
  const mults = raw?.sleepDecayMultipliers ?? bundled.sleepDecayMultipliers;

  return {
    sleepGameHours: Number(raw?.sleepGameHours ?? bundled.sleepGameHours),
    maxEnergyToSleep: Number(raw?.maxEnergyToSleep ?? bundled.maxEnergyToSleep),
    nightBypassStartHour: Number(raw?.nightBypassStartHour ?? bundled.nightBypassStartHour),
    nightBypassEndHour: Number(raw?.nightBypassEndHour ?? bundled.nightBypassEndHour),
    sleepCooldownSec: Number(raw?.sleepCooldownSec ?? bundled.sleepCooldownSec),
    maxSleepsPerGameDay: Number(raw?.maxSleepsPerGameDay ?? bundled.maxSleepsPerGameDay),
    wakeSkewToleranceMs: Number(raw?.wakeSkewToleranceMs ?? bundled.wakeSkewToleranceMs),
    sleepDecayMultipliers: {
      hunger: Number(mults?.hunger ?? bundled.sleepDecayMultipliers.hunger),
      thirst: Number(mults?.thirst ?? bundled.sleepDecayMultipliers.thirst),
      hygiene: Number(mults?.hygiene ?? bundled.sleepDecayMultipliers.hygiene),
      mood: Number(mults?.mood ?? bundled.sleepDecayMultipliers.mood),
    },
  };
}

export function getGameClockFromTimestamp(
  nowMs: number,
  dayDurationMs = DEFAULT_DAY_DURATION_MS,
  epochMs = DEFAULT_EPOCH_MS
): { dayIndex: number; gameHour: number; dayProgress: number } {
  const safeDayMs = Math.max(60_000, dayDurationMs);
  const elapsed = Math.max(0, nowMs - epochMs);
  const dayIndex = Math.floor(elapsed / safeDayMs);
  const dayProgress = (elapsed % safeDayMs) / safeDayMs;
  const gameHour = Math.floor(dayProgress * 24) % 24;
  return { dayIndex, gameHour, dayProgress };
}

export function isHourInWindow(hour: number, startHour: number, endHour: number): boolean {
  if (startHour > endHour) {
    return hour >= startHour || hour < endHour;
  }
  return hour >= startHour && hour < endHour;
}

export function computeSleepTimeAdvanceMs(
  sleepGameHours: number,
  dayDurationMs = DEFAULT_DAY_DURATION_MS,
  realSleepDurationMs = 0
): number {
  const safeDayMs = Math.max(60_000, dayDurationMs);
  const safeHours = Math.max(0, Number(sleepGameHours || 0));
  const targetAdvanceMs = Math.round(safeHours * (safeDayMs / 24));
  return Math.max(0, targetAdvanceMs - Math.max(0, Math.round(realSleepDurationMs)));
}

export function computeHomeRecoveryValues(
  prop: {
    type: string;
    condition: number;
    furniture?: Array<{ furnitureId: string }>;
  },
  housingCfg: typeof housingConfig = housingConfig
): { energyMultiplier: number; moodBonus: number; foodBonus: number } {
  const living = housingCfg.livingAndSleep;
  const typeMeta = (housingCfg.propertyTypes as Record<string, { recoveryBonus?: number }>)[prop.type];
  const typeBonus = Number(typeMeta?.recoveryBonus ?? 0.1);
  const conditionBonus = (Math.max(0, Math.min(100, prop.condition)) / 100) * living.homeConditionBonusMax;

  let bedSleepBonus = 0;
  let furnitureMoodBonus = 0;
  let foodBonus = 0;

  for (const pf of prop.furniture ?? []) {
    const cat = furnitureConfig.items.find((i) => i.id === pf.furnitureId);
    if (!cat) continue;
    if (cat.sleepBonus && cat.sleepBonus > bedSleepBonus) {
      bedSleepBonus = cat.sleepBonus;
    }
    furnitureMoodBonus += Number(cat.moodBonus ?? 0);
    if (cat.foodBonus) {
      foodBonus = Math.min(0.3, foodBonus + Number(cat.foodBonus));
    }
  }

  return {
    energyMultiplier: living.homeRecoveryMultiplierBase + typeBonus + conditionBonus + bedSleepBonus,
    moodBonus: Math.min(25, Math.round(furnitureMoodBonus * 0.5)),
    foodBonus,
  };
}

/**
 * Helper bersama untuk menerapkan efek tidur setara sleepGameHours (8 jam game)
 * SEKALI pada satu transaksi untuk seluruh tipe tempat tidur (home, shelter, emperan).
 * Menggunakan satuan konsisten per JAM GAME dan batas kenaikan mood harian.
 */
export function applySleepEffects(
  locationType: SleepLocationType,
  params: {
    currentStats: ComputedSurvivalStats;
    isHomeless?: boolean;
    rates?: DecayRates;
    dayDurationMs?: number;
    nowMs?: number;
    moodDailyTracker?: MoodDailyTracker | null;
    housingCfg?: typeof housingConfig;
    economyCfg?: typeof economyConfig;
    homeRecovery?: { energyMultiplier: number; moodBonus: number };
  }
): SleepEffectsSummary {
  const housingCfg = params.housingCfg ?? housingConfig;
  const econCfg = params.economyCfg ?? economyConfig;
  const rates = params.rates ?? DEFAULT_DECAY_RATES;
  const rules = resolveSleepRules(housingCfg);
  const isHomeless = Boolean(params.isHomeless);
  const cross = balanceConfig.vitalsPolicy.crossEffects;

  // Satuan seluruh rate adalah per JAM GAME; durasi tidur = rules.sleepGameHours (8 jam game)
  const sleepGameHours = rules.sleepGameHours;

  const hygieneHomelessMult = isHomeless ? Number(econCfg.homelessHygieneDecayMultiplier ?? 1.45) : 1;
  const moodHomelessMult = isHomeless ? Number(econCfg.homelessMoodDecayMultiplier ?? 1.4) : 1;
  const healthHomelessMult = isHomeless ? Number(econCfg.homelessHealthDecayMultiplier ?? 1.35) : 1;

  const hungerDrop = sleepGameHours * rates.hungerDecayPerHour * rules.sleepDecayMultipliers.hunger;
  const thirstDrop = sleepGameHours * rates.thirstDecayPerHour * rules.sleepDecayMultipliers.thirst;
  const metabolicHygieneDrop =
    sleepGameHours *
    Number(econCfg.hygieneDecayPerHour ?? balanceConfig.vitalsPolicy.decayRatesPerGameHour.hygiene) *
    rules.sleepDecayMultipliers.hygiene *
    hygieneHomelessMult;
  const metabolicMoodDrop =
    sleepGameHours *
    Number(econCfg.moodDecayPerHour ?? balanceConfig.vitalsPolicy.decayRatesPerGameHour.mood) *
    rules.sleepDecayMultipliers.mood *
    moodHomelessMult;

  const living = housingCfg.livingAndSleep;
  const hs = housingCfg.homelessSettings;

  let energyGain = 0;
  let placeHealthRestore = 0;
  let placeMoodDelta = 0;
  let placeHygieneDelta = 0;

  if (locationType === 'home') {
    const recovery = params.homeRecovery ?? {
      energyMultiplier: living.homeRecoveryMultiplierBase,
      moodBonus: 0,
    };
    energyGain = Math.round(living.homeSleepEnergyRestore * recovery.energyMultiplier);
    placeHealthRestore = living.homeSleepHealthRestore;
    placeMoodDelta = living.homeSleepMoodRestore + recovery.moodBonus;
    placeHygieneDelta = 0;
  } else if (locationType === 'shelter') {
    energyGain = hs.shelter.sleepEnergyRestore;
    placeHealthRestore = 0;
    placeMoodDelta = hs.shelter.sleepMoodDelta;
    placeHygieneDelta = hs.shelter.sleepHygieneDelta;
  } else {
    energyGain = hs.emperanSleepEnergyRestore;
    placeHealthRestore = 0;
    placeMoodDelta = hs.emperanSleepMoodDelta;
    placeHygieneDelta = hs.emperanSleepHygieneDelta;
  }

  const nextHunger = clampStat(params.currentStats.hunger - hungerDrop);
  const nextThirst = clampStat(params.currentStats.thirst - thirstDrop);
  const nextEnergy = clampStat(params.currentStats.energy + energyGain);
  const nextHygiene = clampStat(params.currentStats.hygiene - metabolicHygieneDrop + placeHygieneDelta);

  const moodAfterMetabolic = clampStat(params.currentStats.mood - metabolicMoodDrop);
  const moodGainResult = applyCappedMoodGain({
    currentMood: moodAfterMetabolic,
    tracker: params.moodDailyTracker,
    category: 'sleepHome',
    rawGain: placeMoodDelta,
    nowMs: params.nowMs ?? DEFAULT_EPOCH_MS,
    dayDurationMs: params.dayDurationMs,
  });
  const nextMood = moodGainResult.nextMood;

  let criticalHealthDropRate = 0;
  if (nextHunger <= 0 || nextThirst <= 0 || nextEnergy <= 0) {
    criticalHealthDropRate += Number(
      cross.starvationHealthDecayPerGameHour ?? econCfg.healthDecayCriticalPerHour ?? 2.0
    );
  }
  const dirtyThreshold = Number(cross.dirtyHealthThreshold ?? 20);
  if (nextHygiene < dirtyThreshold) {
    const dirtyRatio = Math.min(1, Math.max(0, (dirtyThreshold - nextHygiene) / dirtyThreshold));
    criticalHealthDropRate +=
      dirtyRatio * Number(cross.dirtyHealthDecayPerGameHour ?? econCfg.healthDecayDirtyPerHour ?? 0.9);
  }
  const healthDrop = sleepGameHours * criticalHealthDropRate * healthHomelessMult;
  const effectiveHealthRestore = nextHunger <= 0 || nextThirst <= 0 ? 0 : placeHealthRestore;
  const nextHealth = clampStat(params.currentStats.health + effectiveHealthRestore - healthDrop);

  const redHealth = Number(balanceConfig.vitalsPolicy.warningThresholds.health.red ?? 20);
  const after: ComputedSurvivalStats = {
    hunger: nextHunger,
    thirst: nextThirst,
    energy: nextEnergy,
    health: nextHealth,
    hygiene: nextHygiene,
    mood: nextMood,
    isCritical: nextHunger <= 0 || nextThirst <= 0 || nextEnergy <= 0 || nextHealth <= redHealth,
    didFaint: nextHealth <= 0,
  };

  return {
    locationType,
    sleepGameHours: rules.sleepGameHours,
    before: { ...params.currentStats },
    after,
    moodDailyTracker: moodGainResult.tracker,
    deltas: {
      energy: Math.round((after.energy - params.currentStats.energy) * 100) / 100,
      hunger: Math.round((after.hunger - params.currentStats.hunger) * 100) / 100,
      thirst: Math.round((after.thirst - params.currentStats.thirst) * 100) / 100,
      hygiene: Math.round((after.hygiene - params.currentStats.hygiene) * 100) / 100,
      mood: Math.round((after.mood - params.currentStats.mood) * 100) / 100,
      health: Math.round((after.health - params.currentStats.health) * 100) / 100,
    },
  };
}

export function validateSleepStartPreconditions(
  input: SleepStartValidationInput
): SleepStartValidationResult {
  if (
    input.locationType !== 'home' &&
    input.locationType !== 'shelter' &&
    input.locationType !== 'emperan'
  ) {
    return {
      ok: false,
      code: 'invalid-argument',
      message: 'Tipe lokasi tidur tidak valid. Hanya rumah/kos sewa sah, penampungan, atau emperan.',
    };
  }

  const zone = input.currentZone || 'cicalengka';
  if (zone !== 'cicalengka' && zone !== 'rancaekek' && zone !== 'bandung' && zone !== 'nagreg') {
    return {
      ok: false,
      code: 'failed-precondition',
      message: 'Lokasi zona tidur tidak valid.',
    };
  }

  if (input.activeSleep) {
    return {
      ok: false,
      code: 'failed-precondition',
      message: 'Kamu sudah sedang tidur.',
    };
  }

  if (input.activeTrip && input.nowMs < Number(input.activeTrip.arrivesAtMs || 0)) {
    return {
      ok: false,
      code: 'failed-precondition',
      message: 'Tidak bisa tidur saat di kereta.',
    };
  }

  if (input.activeShift) {
    return {
      ok: false,
      code: 'failed-precondition',
      message: 'Tidak bisa tidur saat sedang menjalankan shift kerja.',
    };
  }

  const isServingSentence =
    Boolean(input.sentence?.active) ||
    (typeof input.sentenceServingUntilMs === 'number' && input.nowMs < input.sentenceServingUntilMs);
  if (isServingSentence) {
    return {
      ok: false,
      code: 'failed-precondition',
      message: 'Tidak bisa tidur bebas saat sedang menjalani masa tahanan.',
    };
  }

  if (typeof input.drivingVehicleId === 'string' && input.drivingVehicleId.trim().length > 0) {
    return {
      ok: false,
      code: 'failed-precondition',
      message: 'Turun dari kendaraan terlebih dahulu sebelum tidur.',
    };
  }

  if (input.currentStats.didFaint || input.currentStats.health <= 0) {
    return {
      ok: false,
      code: 'failed-precondition',
      message: 'Kamu sedang pingsan dan membutuhkan perawatan darurat.',
    };
  }

  const rules = resolveSleepRules(input.housingCfg);
  const worldNowMs = input.nowMs + Number(input.gameTimeOffsetMs || 0);
  const { dayIndex, gameHour } = getGameClockFromTimestamp(
    worldNowMs,
    input.dayDurationMs ?? DEFAULT_DAY_DURATION_MS,
    input.epochMs ?? DEFAULT_EPOCH_MS
  );

  const isNightBypass = isHourInWindow(gameHour, rules.nightBypassStartHour, rules.nightBypassEndHour);
  if (input.currentStats.energy >= rules.maxEnergyToSleep && !isNightBypass) {
    return {
      ok: false,
      code: 'failed-precondition',
      message: `Energi masih cukup (${Math.round(input.currentStats.energy)}%). Tidur tersedia jika energi < ${rules.maxEnergyToSleep}% atau pada jam malam (${String(rules.nightBypassStartHour).padStart(2, '0')}:00–${String(rules.nightBypassEndHour).padStart(2, '0')}:00).`,
    };
  }

  if (typeof input.lastSleepAtMs === 'number' && input.lastSleepAtMs > 0) {
    const cooldownMs = rules.sleepCooldownSec * 1000;
    const elapsedSinceWake = input.nowMs - input.lastSleepAtMs;
    if (elapsedSinceWake >= 0 && elapsedSinceWake < cooldownMs) {
      const waitSec = Math.ceil((cooldownMs - elapsedSinceWake) / 1000);
      return {
        ok: false,
        code: 'resource-exhausted',
        message: `Baru saja selesai tidur. Tunggu ${waitSec} detik sebelum tidur lagi.`,
      };
    }
  }

  if (
    typeof input.sleepDayIndex === 'number' &&
    input.sleepDayIndex === dayIndex &&
    Number(input.sleepCountToday || 0) >= rules.maxSleepsPerGameDay
  ) {
    return {
      ok: false,
      code: 'resource-exhausted',
      message: `Batas tidur maksimal (${rules.maxSleepsPerGameDay}x per hari game) sudah tercapai.`,
    };
  }

  return { ok: true, locationType: input.locationType, gameDayIndex: dayIndex, gameHour };
}

export function validateHomeSleepAccess(params: {
  uid: string;
  propData: Record<string, unknown> | null | undefined;
  accessData: Record<string, unknown> | null | undefined;
  leaseData: Record<string, unknown> | null | undefined;
  nowMs: number;
}): { ok: true; role: 'owner' | 'tenant' | 'roommate' } | { ok: false; message: string } {
  const { uid, propData, accessData, leaseData, nowMs } = params;
  if (!propData) {
    return { ok: false, message: 'Hunian tidak ditemukan.' };
  }

  if (propData.ownerId === uid) {
    return { ok: true, role: 'owner' };
  }

  if (!accessData) {
    return { ok: false, message: 'Tidak memiliki izin tidur di hunian ini. Sewa atau beli hunian terlebih dahulu.' };
  }

  const expiresAtMs = accessData.expiresAtMs ? Number(accessData.expiresAtMs) : 0;
  if (expiresAtMs > 0 && nowMs > expiresAtMs) {
    return { ok: false, message: 'Izin akses hunian sudah kedaluwarsa.' };
  }

  const role = String(accessData.role || '');
  if (role !== 'tenant' && role !== 'roommate') {
    return {
      ok: false,
      message: 'Tamu/pengunjung survei tidak dapat tidur di hunian ini tanpa kontrak sewa sah.',
    };
  }

  const activeLeaseId = typeof propData.activeLeaseId === 'string' ? propData.activeLeaseId : '';
  if (!activeLeaseId || !leaseData || leaseData.status !== 'active') {
    return { ok: false, message: 'Kontrak sewa hunian sudah berakhir atau dicabut.' };
  }

  const isTenant = leaseData.tenantId === uid;
  const isRoommate = Array.isArray(leaseData.roommateIds) && leaseData.roommateIds.includes(uid);
  if (!isTenant && !isRoommate) {
    return { ok: false, message: 'Kamu bukan penyewa aktif pada kontrak hunian ini.' };
  }

  return { ok: true, role };
}

/**
 * Menghitung state akhir setelah bangun (baik saat wake online maupun offline sync)
 * dengan jaminan efek tidur 8 jam game hanya diterapkan SEKALI, plus lazy decay pasca-bangun jika offline lama.
 */
export function resolveCompletedSleepStats(params: {
  activeSleep: ActiveSleepRecord;
  rawStats: {
    hunger: number;
    thirst: number;
    energy: number;
    health: number;
    hygiene: number;
    mood: number;
    lastCalculatedAtMs: number;
    policyVersion?: number;
  };
  nowMs: number;
  isHomeless: boolean;
  rates: DecayRates;
  dayDurationMs?: number;
  moodDailyTracker?: MoodDailyTracker | null;
  housingCfg?: typeof housingConfig;
  economyCfg?: typeof economyConfig;
  homeRecovery?: { energyMultiplier: number; moodBonus: number };
}): {
  summary: SleepEffectsSummary;
  finalStats: ComputedSurvivalStats;
  completedAtMs: number;
} {
  const completedAtMs = Math.min(params.nowMs, Math.max(params.activeSleep.startedAtMs, params.activeSleep.completesAtMs));
  const protectLegacyFaint = typeof params.rawStats.policyVersion !== 'number';
  const statsAtSleepEnd = calculateLazyStats(
    params.rawStats,
    completedAtMs,
    params.rates,
    {
      isHomeless: params.isHomeless,
      dayDurationMs: params.dayDurationMs,
      protectLegacyFaint,
    }
  );

  const summary = applySleepEffects(params.activeSleep.locationType, {
    currentStats: statsAtSleepEnd,
    isHomeless: params.isHomeless,
    rates: params.rates,
    dayDurationMs: params.dayDurationMs,
    nowMs: completedAtMs,
    moodDailyTracker: params.moodDailyTracker,
    housingCfg: params.housingCfg,
    economyCfg: params.economyCfg,
    homeRecovery: params.homeRecovery,
  });

  // Jika pemain sempat offline setelah tidur selesai, lanjutkan lazy decay normal dari completedAtMs -> nowMs
  const finalStats =
    params.nowMs > completedAtMs
      ? calculateLazyStats(
          {
            hunger: summary.after.hunger,
            thirst: summary.after.thirst,
            energy: summary.after.energy,
            health: summary.after.health,
            hygiene: summary.after.hygiene,
            mood: summary.after.mood,
            lastCalculatedAtMs: completedAtMs,
            policyVersion: params.rawStats.policyVersion,
          },
          params.nowMs,
          params.rates,
          {
            isHomeless: params.isHomeless,
            dayDurationMs: params.dayDurationMs,
            protectLegacyFaint,
          }
        )
      : summary.after;

  return { summary, finalStats, completedAtMs };
}
