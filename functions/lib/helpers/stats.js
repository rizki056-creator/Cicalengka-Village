"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EFFECTIVE_POLICY_VERSION = exports.DEFAULT_DECAY_RATES = void 0;
exports.calculateLazyStats = calculateLazyStats;
exports.computeSurvivalStats = computeSurvivalStats;
const vitals_1 = require("./vitals");
Object.defineProperty(exports, "DEFAULT_DECAY_RATES", { enumerable: true, get: function () { return vitals_1.DEFAULT_DECAY_RATES; } });
Object.defineProperty(exports, "EFFECTIVE_POLICY_VERSION", { enumerable: true, get: function () { return vitals_1.EFFECTIVE_POLICY_VERSION; } });
/**
 * Menghitung penurunan seluruh status secara lazy per JAM GAME
 * melalui mesin satu pintu di vitals.ts.
 */
function calculateLazyStats(snapshot, nowMs, rates = vitals_1.DEFAULT_DECAY_RATES, options = {}) {
    return (0, vitals_1.calculateUnifiedVitals)(snapshot, nowMs, rates, options);
}
function computeSurvivalStats(rawData, nowMs, options = {}) {
    const lastCalcRaw = rawData.lastCalculatedAt;
    const lastCalculatedAtMs = typeof lastCalcRaw === 'object' && lastCalcRaw !== null && typeof lastCalcRaw.toMillis === 'function'
        ? lastCalcRaw.toMillis()
        : typeof rawData.lastCalculatedAtMs === 'number'
            ? rawData.lastCalculatedAtMs
            : nowMs;
    const policyVersion = typeof rawData.policyVersion === 'number' ? rawData.policyVersion : undefined;
    return (0, vitals_1.calculateUnifiedVitals)({
        hunger: Number(rawData.hunger ?? 100),
        thirst: Number(rawData.thirst ?? 100),
        energy: Number(rawData.energy ?? 100),
        health: typeof rawData.health === 'number' ? rawData.health : 100,
        hygiene: typeof rawData.hygiene === 'number' ? rawData.hygiene : 100,
        mood: typeof rawData.mood === 'number' ? rawData.mood : 80,
        lastCalculatedAtMs,
        policyVersion,
    }, nowMs, vitals_1.DEFAULT_DECAY_RATES, {
        isHomeless: Boolean(options.isHomeless ?? options.homeless),
        protectLegacyFaint: options.protectLegacyFaint ?? typeof rawData.policyVersion !== 'number',
    });
}
//# sourceMappingURL=stats.js.map