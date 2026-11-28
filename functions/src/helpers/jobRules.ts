import economyConfigJson from '../config/economy.json';

export interface JobPerformanceConfig {
  highScoreThreshold: number;
  poorScoreThreshold: number;
  maxPoorShiftsBeforeFiring: number;
  highPerfSkillBonus: number;
  highPerfRepDelta: number;
  poorPerfRepDelta: number;
  vehicleShiftFuelCost: number;
  vehicleShiftConditionWear: number;
}

export const DEFAULT_JOB_PERFORMANCE_CONFIG: JobPerformanceConfig = {
  highScoreThreshold: Number(economyConfigJson.jobPerformance?.highScoreThreshold ?? 85),
  poorScoreThreshold: Number(economyConfigJson.jobPerformance?.poorScoreThreshold ?? 50),
  maxPoorShiftsBeforeFiring: Number(economyConfigJson.jobPerformance?.maxPoorShiftsBeforeFiring ?? 3),
  highPerfSkillBonus: Number(economyConfigJson.jobPerformance?.highPerfSkillBonus ?? 1),
  highPerfRepDelta: Number(economyConfigJson.jobPerformance?.highPerfRepDelta ?? 1),
  poorPerfRepDelta: Number(economyConfigJson.jobPerformance?.poorPerfRepDelta ?? -4),
  vehicleShiftFuelCost: Number(economyConfigJson.jobPerformance?.vehicleShiftFuelCost ?? 4),
  vehicleShiftConditionWear: Number(economyConfigJson.jobPerformance?.vehicleShiftConditionWear ?? 2),
};

export function getJobPerformanceConfig(
  override?: Partial<JobPerformanceConfig> | null
): JobPerformanceConfig {
  return {
    ...DEFAULT_JOB_PERFORMANCE_CONFIG,
    ...(override || {}),
  };
}

export function isHourWithinSchedule(
  hour: number,
  openHour: number,
  closeHour: number
): boolean {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  const start = ((Math.floor(openHour) % 24) + 24) % 24;
  const end = ((Math.floor(closeHour) % 24) + 24) % 24;
  if (start === end) return true;
  if (start < end) {
    return h >= start && h < end;
  }
  return h >= start || h < end;
}

export interface SkillMapShape {
  komunikasi?: number;
  fisik?: number;
  hitung?: number;
  teknis?: number;
}

export interface JobEligibilityInput {
  id: string;
  requiredSkills: SkillMapShape | Record<string, number>;
  minReputation?: number;
  requiresCleanRecord?: boolean;
}

export interface CharacterJobCheckSnapshot {
  skills?: SkillMapShape | Record<string, number>;
  reputation?: number;
  wantedLevel?: number;
  sentence?: { active?: boolean } | null;
  criminalRecordCount?: number;
  policeStats?: { suspendedUntilMs?: number } | null;
  policeOfficerStats?: { suspendedUntilMs?: number } | null;
}

export interface JobEligibilitySummary {
  eligible: boolean;
  meetsSkills: boolean;
  meetsReputation: boolean;
  meetsCleanRecord: boolean;
  isPoliceSuspended: boolean;
  suspendedUntilMs: number;
  currentReputation: number;
  reason: string | null;
}

export interface EducationWageBonusSummary {
  bonusRate: number;
  bonusPercent: number;
  relevantSkillPoints: number;
  totalSkillPoints: number;
}

const ALL_SCHOOL_SKILLS = ['komunikasi', 'fisik', 'hitung', 'teknis'] as const;

/**
 * Menghitung bonus gaji berbasis hasil sekolah & kursus pemain.
 * - Skill utama yang sesuai bidang pekerjaan memberi +2.5% per poin.
 * - Skill pendidikan lainnya tetap memberi +1% per poin.
 * - Total bonus gaji dari sekolah dibatasi maksimal +85% per shift.
 */
export function computeEducationWageBonus(params: {
  requiredSkills?: SkillMapShape | Record<string, number>;
  skillGain?: Record<string, number>;
  skills?: SkillMapShape | Record<string, number>;
}): EducationWageBonusSummary {
  const rawSkills = (params.skills || {}) as Record<string, unknown>;
  const req = (params.requiredSkills || {}) as Record<string, unknown>;
  const gain = (params.skillGain || {}) as Record<string, unknown>;

  let relevantSkillPoints = 0;
  let totalSkillPoints = 0;

  for (const key of ALL_SCHOOL_SKILLS) {
    const val = Math.max(0, Number(rawSkills[key] || 0));
    totalSkillPoints += val;
    const isRelevant = Number(req[key] || 0) > 0 || Number(gain[key] || 0) > 0;
    if (isRelevant) {
      relevantSkillPoints += val;
    }
  }

  const otherSkillPoints = Math.max(0, totalSkillPoints - relevantSkillPoints);
  const rawRate = relevantSkillPoints * 0.025 + otherSkillPoints * 0.01;
  const bonusRate = Math.min(0.85, Math.round(rawRate * 1000) / 1000);
  const bonusPercent = Math.round(bonusRate * 100);

  return {
    bonusRate,
    bonusPercent,
    relevantSkillPoints,
    totalSkillPoints,
  };
}

export function evaluateJobNonVehicleEligibility(
  job: JobEligibilityInput,
  charData: CharacterJobCheckSnapshot,
  nowMs: number
): JobEligibilitySummary {
  const skills = (charData.skills || {}) as Record<string, number>;
  let meetsSkills = true;

  for (const [key, minVal] of Object.entries(job.requiredSkills || {})) {
    const curVal = Number(skills[key] || 0);
    if (curVal < Number(minVal || 0)) {
      meetsSkills = false;
      break;
    }
  }

  const currentReputation = typeof charData.reputation === 'number' ? charData.reputation : 60;
  const meetsReputation =
    typeof job.minReputation === 'number' ? currentReputation >= job.minReputation : true;

  const hasCrimeFlag =
    Number(charData.wantedLevel || 0) > 0 ||
    Boolean(charData.sentence?.active) ||
    Number(charData.criminalRecordCount || 0) > 0;
  const meetsCleanRecord = job.requiresCleanRecord ? !hasCrimeFlag : true;

  const suspendedUntilMs = Math.max(
    Number(charData.policeStats?.suspendedUntilMs || 0),
    Number(charData.policeOfficerStats?.suspendedUntilMs || 0)
  );
  const isPoliceSuspended = job.id === 'polisi' && suspendedUntilMs > nowMs;

  const reason = isPoliceSuspended
    ? 'Kamu sedang dalam masa skorsing Propam dan belum dapat bertugas sebagai Polisi.'
    : null;

  return {
    eligible: !isPoliceSuspended,
    meetsSkills,
    meetsReputation,
    meetsCleanRecord,
    isPoliceSuspended,
    suspendedUntilMs,
    currentReputation,
    reason,
  };
}

export function computeSkillGainForScore(
  baseGainMap: Record<string, number>,
  score: number,
  cfg: JobPerformanceConfig = DEFAULT_JOB_PERFORMANCE_CONFIG
): {
  gains: Record<string, number>;
  primarySkill: string | null;
  bonusApplied: boolean;
} {
  const entries = Object.entries(baseGainMap).filter(([, v]) => Number(v) > 0);
  let primarySkill: string | null = null;
  let maxBase = -1;
  for (const [k, v] of entries) {
    if (Number(v) > maxBase) {
      maxBase = Number(v);
      primarySkill = k;
    }
  }

  const gains: Record<string, number> = {};
  let bonusApplied = false;

  for (const [k, raw] of entries) {
    const base = Number(raw || 0);
    if (score >= cfg.highScoreThreshold) {
      const extra = k === primarySkill ? cfg.highPerfSkillBonus : 0;
      if (extra > 0) bonusApplied = true;
      gains[k] = base + extra;
    } else if (score < cfg.poorScoreThreshold) {
      gains[k] = score < 25 ? 0 : Math.floor(base * 0.5);
    } else {
      gains[k] = base;
    }
  }

  return { gains, primarySkill, bonusApplied };
}

export function computeReputationDeltaForScore(
  score: number,
  cfg: JobPerformanceConfig = DEFAULT_JOB_PERFORMANCE_CONFIG
): number {
  if (score >= cfg.highScoreThreshold) return cfg.highPerfRepDelta;
  if (score < cfg.poorScoreThreshold) return cfg.poorPerfRepDelta;
  return 0;
}
