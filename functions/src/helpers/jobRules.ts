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

export function evaluateJobNonVehicleEligibility(
  job: JobEligibilityInput,
  charData: CharacterJobCheckSnapshot,
  nowMs: number
): JobEligibilitySummary {
  const skills = (charData.skills || {}) as Record<string, number>;
  let skillFailReason: string | null = null;
  let meetsSkills = true;

  for (const [key, minVal] of Object.entries(job.requiredSkills || {})) {
    const curVal = Number(skills[key] || 0);
    if (curVal < Number(minVal || 0)) {
      meetsSkills = false;
      skillFailReason = `Skill ${key} minimal ${minVal} (saat ini ${curVal}). Ikuti kursus dulu.`;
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

  let reason: string | null = null;
  if (!meetsSkills) {
    reason = skillFailReason;
  } else if (isPoliceSuspended) {
    reason = 'Kamu sedang dalam masa skorsing Propam dan belum dapat bertugas sebagai Polisi.';
  } else if (!meetsCleanRecord) {
    reason =
      'Pekerjaan ini mewajibkan catatan kriminal bersih (tanpa status buronan, tahanan, atau catatan pelanggaran aktif).';
  } else if (!meetsReputation && typeof job.minReputation === 'number') {
    reason = `Reputasi minimal ${job.minReputation} untuk pekerjaan ini (saat ini ${Math.round(currentReputation)}).`;
  }

  return {
    eligible: meetsSkills && meetsReputation && meetsCleanRecord && !isPoliceSuspended,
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
