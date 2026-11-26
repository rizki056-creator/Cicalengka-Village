import balanceJson from '../../../functions/src/config/balance.json';
import economyJson from '../../../functions/src/config/economy.json';
import housingJson from '../../../functions/src/config/housing.json';
import {
  computeMovementSpeedMultiplier,
  computeWorkShiftVitalsModifiers,
  getGameDayAndHour,
  validateWorkStartVitals,
  type MoodCapCategory,
  type WorkShiftVitalsModifiers,
} from '../../../functions/src/helpers/vitals';
import type {
  BalanceConfig,
  CharacterDoc,
  CharacterStatsDoc,
  ComputedStats,
  EconomyConfig,
  GameConfigDoc,
  HousingConfigDoc,
} from '../types/game';
import { DEFAULT_GAME_CONFIG } from '../world3d/worldConstants';

export type VitalKey = 'health' | 'hunger' | 'thirst' | 'energy' | 'hygiene' | 'mood';
export type WarningTier = 'normal' | 'yellow' | 'orange' | 'red';

export const VITAL_LABELS_ID: Record<VitalKey, string> = {
  health: 'Kesehatan',
  hunger: 'Kenyang',
  thirst: 'Hidrasi',
  energy: 'Energi',
  hygiene: 'Kebersihan',
  mood: 'Suasana Hati',
};

export const MOOD_CAP_LABELS_ID: Record<MoodCapCategory, string> = {
  food: 'Makan & Minum',
  bath: 'Mandi (MCK / Rumah)',
  sleepHome: 'Tidur di Hunian',
  rest: 'Istirahat Kontrakan',
  socialOrWorship: 'Sosial & Masjid',
  homeEntertainment: 'Hiburan Rumah',
};

export const JOB_DISPLAY_NAMES_ID: Record<string, string> = {
  kasir_minimarket: 'Kasir Minimarket',
  pedagang_pasar: 'Pedagang Pasar',
  kurir: 'Kurir Paket',
  ojek_online: 'Ojek Online',
  sopir_angkot: 'Sopir Angkot',
  sopir_logistik: 'Sopir Logistik',
  polisi: 'Anggota Polsek',
  agen_properti: 'Agen Properti',
  buruh_pabrik: 'Buruh Pabrik',
  guru_honorer: 'Guru Honorer',
  staf_gedung_sate: 'Staf Layanan Publik Bandung',
  barista_braga: 'Barista Kafe Braga',
  operator_gudang_rancaekek: 'Operator Gudang Ekspedisi',
  kasir_dangdeur: 'Kasir Ruko Dangdeur',
  mekanik_nagreg: 'Mekanik Touring Nagreg',
  pemandu_wisata_nagreg: 'Pemandu Wisata Nagreg',
};

export function toMillisSafe(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    const ms = (val as { toMillis: () => number }).toMillis();
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

export function getVitalWarningTier(
  vital: VitalKey,
  value: number,
  balance: BalanceConfig = balanceJson as BalanceConfig
): WarningTier {
  const threshold = balance.vitalsPolicy.warningThresholds[vital];
  if (value <= threshold.red) return 'red';
  if (value <= threshold.orange) return 'orange';
  if (value <= threshold.yellow) return 'yellow';
  return 'normal';
}

export function getEffectiveWalkSpeed(
  baseSpeed: number,
  isCriticalStats: boolean,
  movementSpeedMultiplier = 1,
  criticalFactor = 0.55
): number {
  const clampedMult = Math.max(criticalFactor, Math.min(1, movementSpeedMultiplier));
  const finalMult = isCriticalStats ? Math.min(criticalFactor, clampedMult) : clampedMult;
  return baseSpeed * finalMult;
}

export function formatRemainingSeconds(sec: number): string {
  const safe = Math.max(0, Math.ceil(sec));
  if (safe <= 0) return 'Siap';
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  if (m <= 0) return `${s}d`;
  return `${m}m ${String(s).padStart(2, '0')}d`;
}

export interface LivingNeedsVitalEntry {
  key: VitalKey;
  label: string;
  value: number;
  tier: WarningTier;
  thresholds: { yellow: number; orange: number; red: number };
  effectiveDecayPerGameHour: number;
  recoveryHint: string;
}

export interface LivingNeedsStatus {
  vitals: Record<VitalKey, LivingNeedsVitalEntry>;
  warningList: LivingNeedsVitalEntry[];
  worstTier: WarningTier;
  isHomeless: boolean;
  movementSpeedMultiplier: number;
  speedPenaltyPct: number;
  starvationActive: boolean;
  dirtyHealthActive: boolean;
  moodComfortMultiplier: number;
  workGates: {
    anyWorkMinHealth: number;
    heavyWorkMinHealth: number;
    heavyJobIds: string[];
    canWorkLight: boolean;
    canWorkHeavy: boolean;
  };
  antiFarming: {
    dayIndex: number;
    shifts: {
      usedToday: number;
      softCap: number;
      maxPerDay: number;
      isNextOvertime: boolean;
      isDailyLimitReached: boolean;
      overtimeMultiplier: number;
      cooldownSec: number;
      cooldownRemainSec: number;
    };
    rest: {
      usedToday: number;
      maxPerDay: number;
      energyPerUse: number;
      cooldownSec: number;
      cooldownRemainSec: number;
    };
    bath: {
      usedToday: number;
      maxPerDay: number;
      publicBathFee: number;
      cooldownSec: number;
      cooldownRemainSec: number;
    };
    sleep: {
      usedToday: number;
      maxPerDay: number;
      cooldownSec: number;
      cooldownRemainSec: number;
    };
  };
  moodCaps: Array<{
    category: MoodCapCategory;
    label: string;
    usedToday: number;
    dailyMaxGain: number;
    perActionGain: number;
  }>;
}

const TIER_RANK: Record<WarningTier, number> = {
  normal: 0,
  yellow: 1,
  orange: 2,
  red: 3,
};

export function computeLivingNeedsStatus(params: {
  character: CharacterDoc;
  stats: ComputedStats;
  rawStats?: CharacterStatsDoc | null;
  serverNowMs: number;
  gameConfig?: GameConfigDoc;
  balance?: BalanceConfig;
  economy?: EconomyConfig;
  housing?: HousingConfigDoc;
}): LivingNeedsStatus {
  const balance = params.balance ?? (balanceJson as BalanceConfig);
  const economy = params.economy ?? (economyJson as unknown as EconomyConfig);
  const housing = params.housing ?? (housingJson as unknown as HousingConfigDoc);
  const cfg = params.gameConfig ?? DEFAULT_GAME_CONFIG;

  const { stats, character, rawStats, serverNowMs } = params;
  const isHomeless = Boolean(character.homeless);
  const baseDecay = balance.vitalsPolicy.decayRatesPerGameHour;
  const cross = balance.vitalsPolicy.crossEffects;

  const energyHomelessMult = isHomeless ? Number(economy.homelessEnergyDecayMultiplier ?? 1.35) : 1;
  const hygieneHomelessMult = isHomeless ? Number(economy.homelessHygieneDecayMultiplier ?? 1.45) : 1;
  const moodHomelessMult = isHomeless ? Number(economy.homelessMoodDecayMultiplier ?? 1.4) : 1;
  const healthHomelessMult = isHomeless ? Number(economy.homelessHealthDecayMultiplier ?? 1.35) : 1;

  const starvationActive = stats.hunger <= 0 || stats.thirst <= 0;
  const starvationEnergyMult = starvationActive
    ? Number(cross.starvationEnergyDecayMultiplier ?? 1.5)
    : 1;

  const comfortThreshold = Number(cross.uncomfortableStartThreshold ?? 35);
  const maxMoodCurveMult = Number(cross.moodDecayCurveMaxMultiplier ?? 2);
  const worstDiscomfort = Math.max(
    0,
    ...[stats.hunger, stats.thirst, stats.energy, stats.hygiene].map((v) =>
      v < comfortThreshold ? (comfortThreshold - v) / comfortThreshold : 0
    )
  );
  const moodComfortMultiplier =
    Math.round((1 + worstDiscomfort * Math.max(0, maxMoodCurveMult - 1)) * 100) / 100;

  const dirtyThreshold = Number(cross.dirtyHealthThreshold ?? 20);
  const dirtyHealthActive = stats.hygiene < dirtyThreshold;
  let healthDecayRate = 0;
  if (stats.hunger <= 0 || stats.thirst <= 0 || stats.energy <= 0) {
    healthDecayRate += Number(cross.starvationHealthDecayPerGameHour ?? 2);
  }
  if (dirtyHealthActive) {
    const dirtyRatio = Math.min(1, Math.max(0, (dirtyThreshold - stats.hygiene) / dirtyThreshold));
    healthDecayRate += dirtyRatio * Number(cross.dirtyHealthDecayPerGameHour ?? 0.9);
  }
  healthDecayRate = Math.round(healthDecayRate * healthHomelessMult * 100) / 100;

  const round2 = (n: number) => Math.round(n * 100) / 100;

  const thresholds = balance.vitalsPolicy.warningThresholds;
  const vitals: Record<VitalKey, LivingNeedsVitalEntry> = {
    health: {
      key: 'health',
      label: VITAL_LABELS_ID.health,
      value: stats.health,
      tier: getVitalWarningTier('health', stats.health, balance),
      thresholds: thresholds.health,
      effectiveDecayPerGameHour: healthDecayRate,
      recoveryHint: 'Berobat ke Puskesmas / Klinik atau tidur di hunian',
    },
    hunger: {
      key: 'hunger',
      label: VITAL_LABELS_ID.hunger,
      value: stats.hunger,
      tier: getVitalWarningTier('hunger', stats.hunger, balance),
      thresholds: thresholds.hunger,
      effectiveDecayPerGameHour: round2(Number(baseDecay.hunger)),
      recoveryHint: 'Beli makanan di Warung Teh Neng atau warung pemain',
    },
    thirst: {
      key: 'thirst',
      label: VITAL_LABELS_ID.thirst,
      value: stats.thirst,
      tier: getVitalWarningTier('thirst', stats.thirst, balance),
      thresholds: thresholds.thirst,
      effectiveDecayPerGameHour: round2(Number(baseDecay.thirst)),
      recoveryHint: 'Minum Air Mineral atau Es Teh di Warung',
    },
    energy: {
      key: 'energy',
      label: VITAL_LABELS_ID.energy,
      value: stats.energy,
      tier: getVitalWarningTier('energy', stats.energy, balance),
      thresholds: thresholds.energy,
      effectiveDecayPerGameHour: round2(
        Number(baseDecay.energy) * energyHomelessMult * starvationEnergyMult
      ),
      recoveryHint: 'Tidur di kos/rumah, Penampungan, atau istirahat berbayar kontrakan',
    },
    hygiene: {
      key: 'hygiene',
      label: VITAL_LABELS_ID.hygiene,
      value: stats.hygiene,
      tier: getVitalWarningTier('hygiene', stats.hygiene, balance),
      thresholds: thresholds.hygiene,
      effectiveDecayPerGameHour: round2(Number(baseDecay.hygiene) * hygieneHomelessMult),
      recoveryHint: 'Mandi di kamar mandi hunian atau MCK Umum Alun-Alun',
    },
    mood: {
      key: 'mood',
      label: VITAL_LABELS_ID.mood,
      value: stats.mood,
      tier: getVitalWarningTier('mood', stats.mood, balance),
      thresholds: thresholds.mood,
      effectiveDecayPerGameHour: round2(
        Number(baseDecay.mood) * moodComfortMultiplier * moodHomelessMult
      ),
      recoveryHint: 'Makan enak, mandi, tidur di rumah, ibadah di Masjid, atau ngobrol',
    },
  };

  const orderedVitals = Object.values(vitals);
  const warningList = orderedVitals
    .filter((v) => v.tier !== 'normal')
    .sort((a, b) => TIER_RANK[b.tier] - TIER_RANK[a.tier]);

  const worstTier = warningList.length > 0 ? warningList[0].tier : 'normal';
  const movementSpeedMultiplier =
    stats.movementSpeedMultiplier ?? computeMovementSpeedMultiplier(stats.energy);
  const speedPenaltyPct = Math.max(0, Math.round((1 - movementSpeedMultiplier) * 100));

  const gates = balance.vitalsPolicy.workGates;
  const anyWorkMinHealth = Number(gates.anyWorkMinHealth);
  const heavyWorkMinHealth = Number(gates.heavyWorkMinHealth);

  const dayDurationMs = Math.max(60_000, cfg.dayDurationMs || DEFAULT_GAME_CONFIG.dayDurationMs);
  const epochMs = cfg.epochMs || DEFAULT_GAME_CONFIG.epochMs;
  const { dayIndex } = getGameDayAndHour(serverNowMs, dayDurationMs, epochMs);

  const af = balance.antiFarming;
  const calcRemainSec = (lastMs: number | null, cooldownSec: number) => {
    if (!lastMs || cooldownSec <= 0) return 0;
    const remainMs = lastMs + cooldownSec * 1000 - serverNowMs;
    return remainMs > 0 ? Math.ceil(remainMs / 1000) : 0;
  };

  const shiftsUsedToday =
    Number(character.shiftDayIndex ?? -1) === dayIndex ? Number(character.shiftsToday ?? 0) : 0;
  const shiftCooldownSec = Number(af.shiftCooldownSec);
  const maxShiftsPerGameDay = Number(af.maxShiftsPerGameDay);
  const softCapShiftsPerGameDay = Number(af.softCapShiftsPerGameDay);

  const restUsedToday =
    Number(character.restDayIndex ?? -1) === dayIndex ? Number(character.restCountToday ?? 0) : 0;
  const restCooldownSec = Number(af.restCooldownSec);
  const lastRestMs = toMillisSafe(rawStats?.lastRestAt);

  const bathUsedToday =
    Number(character.bathDayIndex ?? -1) === dayIndex ? Number(character.bathCountToday ?? 0) : 0;
  const bathCooldownSec = Number(af.bathCooldownSec ?? economy.bathCooldownSec);
  const lastBathMs = toMillisSafe(rawStats?.lastBathAt);

  const sleepUsedToday =
    Number(character.sleepDayIndex ?? -1) === dayIndex ? Number(character.sleepCountToday ?? 0) : 0;
  const sleepCooldownSec = Number(housing.livingAndSleep.sleepRules?.sleepCooldownSec ?? 60);
  const maxSleepsPerGameDay = Number(housing.livingAndSleep.sleepRules?.maxSleepsPerGameDay ?? 2);
  const lastSleepMs =
    toMillisSafe(character.lastSleepAtMs) ?? toMillisSafe(rawStats?.lastSleepAt);

  const moodTrackerGains =
    character.moodDailyTracker && character.moodDailyTracker.dayIndex === dayIndex
      ? character.moodDailyTracker.gains
      : {};

  const moodCaps = (Object.keys(balance.vitalsPolicy.dailyMoodCaps) as MoodCapCategory[]).map(
    (category) => {
      const cap = balance.vitalsPolicy.dailyMoodCaps[category];
      return {
        category,
        label: MOOD_CAP_LABELS_ID[category],
        usedToday: Math.round(Number(moodTrackerGains[category] ?? 0) * 10) / 10,
        dailyMaxGain: Number(cap.dailyMaxGain),
        perActionGain: Number(cap.perActionGain),
      };
    }
  );

  return {
    vitals,
    warningList,
    worstTier,
    isHomeless,
    movementSpeedMultiplier,
    speedPenaltyPct,
    starvationActive,
    dirtyHealthActive,
    moodComfortMultiplier,
    workGates: {
      anyWorkMinHealth,
      heavyWorkMinHealth,
      heavyJobIds: [...gates.heavyJobIds],
      canWorkLight: stats.health >= anyWorkMinHealth,
      canWorkHeavy: stats.health >= heavyWorkMinHealth,
    },
    antiFarming: {
      dayIndex,
      shifts: {
        usedToday: shiftsUsedToday,
        softCap: softCapShiftsPerGameDay,
        maxPerDay: maxShiftsPerGameDay,
        isNextOvertime: shiftsUsedToday + 1 > softCapShiftsPerGameDay,
        isDailyLimitReached: shiftsUsedToday >= maxShiftsPerGameDay,
        overtimeMultiplier: Number(af.overtimePayMultiplierAfterSoftCap),
        cooldownSec: shiftCooldownSec,
        cooldownRemainSec: calcRemainSec(
          toMillisSafe(character.lastShiftEndedAtMs),
          shiftCooldownSec
        ),
      },
      rest: {
        usedToday: restUsedToday,
        maxPerDay: Number(af.maxFreeRestsPerGameDay),
        energyPerUse: Number(af.restEnergyPerUse),
        cooldownSec: restCooldownSec,
        cooldownRemainSec: calcRemainSec(lastRestMs, restCooldownSec),
      },
      bath: {
        usedToday: bathUsedToday,
        maxPerDay: Number(af.maxPublicBathsPerGameDay),
        publicBathFee: Number(af.publicBathFee),
        cooldownSec: bathCooldownSec,
        cooldownRemainSec: calcRemainSec(lastBathMs, bathCooldownSec),
      },
      sleep: {
        usedToday: sleepUsedToday,
        maxPerDay: maxSleepsPerGameDay,
        cooldownSec: sleepCooldownSec,
        cooldownRemainSec: calcRemainSec(lastSleepMs, sleepCooldownSec),
      },
    },
    moodCaps,
  };
}

export function previewCurrentJobVitals(params: {
  jobId: string;
  energyCost: number;
  stats: ComputedStats;
  livingStatus: LivingNeedsStatus;
}): {
  startCheck: ReturnType<typeof validateWorkStartVitals>;
  modifiers: WorkShiftVitalsModifiers;
} {
  const startCheck = validateWorkStartVitals({
    jobId: params.jobId,
    energyCost: params.energyCost,
    stats: {
      energy: params.stats.energy,
      health: params.stats.health,
    },
  });

  const modifiers = computeWorkShiftVitalsModifiers({
    stats: {
      energy: params.stats.energy,
      hygiene: params.stats.hygiene,
      mood: params.stats.mood,
    },
    isBizJob: params.jobId.startsWith('biz_'),
    shiftNumberToday: params.livingStatus.antiFarming.shifts.usedToday + 1,
  });

  return { startCheck, modifiers };
}
