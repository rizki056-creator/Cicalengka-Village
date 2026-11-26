"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_JOB_PERFORMANCE_CONFIG = void 0;
exports.getJobPerformanceConfig = getJobPerformanceConfig;
exports.isHourWithinSchedule = isHourWithinSchedule;
exports.evaluateJobNonVehicleEligibility = evaluateJobNonVehicleEligibility;
exports.computeSkillGainForScore = computeSkillGainForScore;
exports.computeReputationDeltaForScore = computeReputationDeltaForScore;
const economy_json_1 = __importDefault(require("../config/economy.json"));
exports.DEFAULT_JOB_PERFORMANCE_CONFIG = {
    highScoreThreshold: Number(economy_json_1.default.jobPerformance?.highScoreThreshold ?? 85),
    poorScoreThreshold: Number(economy_json_1.default.jobPerformance?.poorScoreThreshold ?? 50),
    maxPoorShiftsBeforeFiring: Number(economy_json_1.default.jobPerformance?.maxPoorShiftsBeforeFiring ?? 3),
    highPerfSkillBonus: Number(economy_json_1.default.jobPerformance?.highPerfSkillBonus ?? 1),
    highPerfRepDelta: Number(economy_json_1.default.jobPerformance?.highPerfRepDelta ?? 1),
    poorPerfRepDelta: Number(economy_json_1.default.jobPerformance?.poorPerfRepDelta ?? -4),
    vehicleShiftFuelCost: Number(economy_json_1.default.jobPerformance?.vehicleShiftFuelCost ?? 4),
    vehicleShiftConditionWear: Number(economy_json_1.default.jobPerformance?.vehicleShiftConditionWear ?? 2),
};
function getJobPerformanceConfig(override) {
    return {
        ...exports.DEFAULT_JOB_PERFORMANCE_CONFIG,
        ...(override || {}),
    };
}
function isHourWithinSchedule(hour, openHour, closeHour) {
    const h = ((Math.floor(hour) % 24) + 24) % 24;
    const start = ((Math.floor(openHour) % 24) + 24) % 24;
    const end = ((Math.floor(closeHour) % 24) + 24) % 24;
    if (start === end)
        return true;
    if (start < end) {
        return h >= start && h < end;
    }
    return h >= start || h < end;
}
function evaluateJobNonVehicleEligibility(job, charData, nowMs) {
    const skills = (charData.skills || {});
    let skillFailReason = null;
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
    const meetsReputation = typeof job.minReputation === 'number' ? currentReputation >= job.minReputation : true;
    const hasCrimeFlag = Number(charData.wantedLevel || 0) > 0 ||
        Boolean(charData.sentence?.active) ||
        Number(charData.criminalRecordCount || 0) > 0;
    const meetsCleanRecord = job.requiresCleanRecord ? !hasCrimeFlag : true;
    const suspendedUntilMs = Math.max(Number(charData.policeStats?.suspendedUntilMs || 0), Number(charData.policeOfficerStats?.suspendedUntilMs || 0));
    const isPoliceSuspended = job.id === 'polisi' && suspendedUntilMs > nowMs;
    let reason = null;
    if (!meetsSkills) {
        reason = skillFailReason;
    }
    else if (isPoliceSuspended) {
        reason = 'Kamu sedang dalam masa skorsing Propam dan belum dapat bertugas sebagai Polisi.';
    }
    else if (!meetsCleanRecord) {
        reason =
            'Pekerjaan ini mewajibkan catatan kriminal bersih (tanpa status buronan, tahanan, atau catatan pelanggaran aktif).';
    }
    else if (!meetsReputation && typeof job.minReputation === 'number') {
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
function computeSkillGainForScore(baseGainMap, score, cfg = exports.DEFAULT_JOB_PERFORMANCE_CONFIG) {
    const entries = Object.entries(baseGainMap).filter(([, v]) => Number(v) > 0);
    let primarySkill = null;
    let maxBase = -1;
    for (const [k, v] of entries) {
        if (Number(v) > maxBase) {
            maxBase = Number(v);
            primarySkill = k;
        }
    }
    const gains = {};
    let bonusApplied = false;
    for (const [k, raw] of entries) {
        const base = Number(raw || 0);
        if (score >= cfg.highScoreThreshold) {
            const extra = k === primarySkill ? cfg.highPerfSkillBonus : 0;
            if (extra > 0)
                bonusApplied = true;
            gains[k] = base + extra;
        }
        else if (score < cfg.poorScoreThreshold) {
            gains[k] = score < 25 ? 0 : Math.floor(base * 0.5);
        }
        else {
            gains[k] = base;
        }
    }
    return { gains, primarySkill, bonusApplied };
}
function computeReputationDeltaForScore(score, cfg = exports.DEFAULT_JOB_PERFORMANCE_CONFIG) {
    if (score >= cfg.highScoreThreshold)
        return cfg.highPerfRepDelta;
    if (score < cfg.poorScoreThreshold)
        return cfg.poorPerfRepDelta;
    return 0;
}
//# sourceMappingURL=jobRules.js.map