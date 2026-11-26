"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_DAY_DURATION_MS = exports.DEFAULT_EPOCH_MS = void 0;
exports.resolveSleepRules = resolveSleepRules;
exports.getGameClockFromTimestamp = getGameClockFromTimestamp;
exports.isHourInWindow = isHourInWindow;
exports.computeSleepTimeAdvanceMs = computeSleepTimeAdvanceMs;
exports.computeHomeRecoveryValues = computeHomeRecoveryValues;
exports.applySleepEffects = applySleepEffects;
exports.validateSleepStartPreconditions = validateSleepStartPreconditions;
exports.validateHomeSleepAccess = validateHomeSleepAccess;
exports.resolveCompletedSleepStats = resolveCompletedSleepStats;
const balance_json_1 = __importDefault(require("../config/balance.json"));
const economy_json_1 = __importDefault(require("../config/economy.json"));
const furniture_json_1 = __importDefault(require("../config/furniture.json"));
const housing_json_1 = __importDefault(require("../config/housing.json"));
const stats_1 = require("./stats");
const vitals_1 = require("./vitals");
exports.DEFAULT_EPOCH_MS = 1_704_067_200_000;
exports.DEFAULT_DAY_DURATION_MS = Number(balance_json_1.default.timeScale.gameDayDurationMs ?? 3_600_000);
function resolveSleepRules(housingCfg = housing_json_1.default) {
    const bundled = housing_json_1.default.livingAndSleep.sleepRules;
    const raw = housingCfg.livingAndSleep.sleepRules;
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
function getGameClockFromTimestamp(nowMs, dayDurationMs = exports.DEFAULT_DAY_DURATION_MS, epochMs = exports.DEFAULT_EPOCH_MS) {
    const safeDayMs = Math.max(60_000, dayDurationMs);
    const elapsed = Math.max(0, nowMs - epochMs);
    const dayIndex = Math.floor(elapsed / safeDayMs);
    const dayProgress = (elapsed % safeDayMs) / safeDayMs;
    const gameHour = Math.floor(dayProgress * 24) % 24;
    return { dayIndex, gameHour, dayProgress };
}
function isHourInWindow(hour, startHour, endHour) {
    if (startHour > endHour) {
        return hour >= startHour || hour < endHour;
    }
    return hour >= startHour && hour < endHour;
}
function computeSleepTimeAdvanceMs(sleepGameHours, dayDurationMs = exports.DEFAULT_DAY_DURATION_MS, realSleepDurationMs = 0) {
    const safeDayMs = Math.max(60_000, dayDurationMs);
    const safeHours = Math.max(0, Number(sleepGameHours || 0));
    const targetAdvanceMs = Math.round(safeHours * (safeDayMs / 24));
    return Math.max(0, targetAdvanceMs - Math.max(0, Math.round(realSleepDurationMs)));
}
function computeHomeRecoveryValues(prop, housingCfg = housing_json_1.default) {
    const living = housingCfg.livingAndSleep;
    const typeMeta = housingCfg.propertyTypes[prop.type];
    const typeBonus = Number(typeMeta?.recoveryBonus ?? 0.1);
    const conditionBonus = (Math.max(0, Math.min(100, prop.condition)) / 100) * living.homeConditionBonusMax;
    let bedSleepBonus = 0;
    let furnitureMoodBonus = 0;
    let foodBonus = 0;
    for (const pf of prop.furniture ?? []) {
        const cat = furniture_json_1.default.items.find((i) => i.id === pf.furnitureId);
        if (!cat)
            continue;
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
function applySleepEffects(locationType, params) {
    const housingCfg = params.housingCfg ?? housing_json_1.default;
    const econCfg = params.economyCfg ?? economy_json_1.default;
    const rates = params.rates ?? stats_1.DEFAULT_DECAY_RATES;
    const rules = resolveSleepRules(housingCfg);
    const isHomeless = Boolean(params.isHomeless);
    const cross = balance_json_1.default.vitalsPolicy.crossEffects;
    // Satuan seluruh rate adalah per JAM GAME; durasi tidur = rules.sleepGameHours (8 jam game)
    const sleepGameHours = rules.sleepGameHours;
    const hygieneHomelessMult = isHomeless ? Number(econCfg.homelessHygieneDecayMultiplier ?? 1.45) : 1;
    const moodHomelessMult = isHomeless ? Number(econCfg.homelessMoodDecayMultiplier ?? 1.4) : 1;
    const healthHomelessMult = isHomeless ? Number(econCfg.homelessHealthDecayMultiplier ?? 1.35) : 1;
    const hungerDrop = sleepGameHours * rates.hungerDecayPerHour * rules.sleepDecayMultipliers.hunger;
    const thirstDrop = sleepGameHours * rates.thirstDecayPerHour * rules.sleepDecayMultipliers.thirst;
    const metabolicHygieneDrop = sleepGameHours *
        Number(econCfg.hygieneDecayPerHour ?? balance_json_1.default.vitalsPolicy.decayRatesPerGameHour.hygiene) *
        rules.sleepDecayMultipliers.hygiene *
        hygieneHomelessMult;
    const metabolicMoodDrop = sleepGameHours *
        Number(econCfg.moodDecayPerHour ?? balance_json_1.default.vitalsPolicy.decayRatesPerGameHour.mood) *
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
    }
    else if (locationType === 'shelter') {
        energyGain = hs.shelter.sleepEnergyRestore;
        placeHealthRestore = 0;
        placeMoodDelta = hs.shelter.sleepMoodDelta;
        placeHygieneDelta = hs.shelter.sleepHygieneDelta;
    }
    else {
        energyGain = hs.emperanSleepEnergyRestore;
        placeHealthRestore = 0;
        placeMoodDelta = hs.emperanSleepMoodDelta;
        placeHygieneDelta = hs.emperanSleepHygieneDelta;
    }
    const nextHunger = (0, vitals_1.clampStat)(params.currentStats.hunger - hungerDrop);
    const nextThirst = (0, vitals_1.clampStat)(params.currentStats.thirst - thirstDrop);
    const nextEnergy = (0, vitals_1.clampStat)(params.currentStats.energy + energyGain);
    const nextHygiene = (0, vitals_1.clampStat)(params.currentStats.hygiene - metabolicHygieneDrop + placeHygieneDelta);
    const moodAfterMetabolic = (0, vitals_1.clampStat)(params.currentStats.mood - metabolicMoodDrop);
    const moodGainResult = (0, vitals_1.applyCappedMoodGain)({
        currentMood: moodAfterMetabolic,
        tracker: params.moodDailyTracker,
        category: 'sleepHome',
        rawGain: placeMoodDelta,
        nowMs: params.nowMs ?? exports.DEFAULT_EPOCH_MS,
        dayDurationMs: params.dayDurationMs,
    });
    const nextMood = moodGainResult.nextMood;
    let criticalHealthDropRate = 0;
    if (nextHunger <= 0 || nextThirst <= 0 || nextEnergy <= 0) {
        criticalHealthDropRate += Number(cross.starvationHealthDecayPerGameHour ?? econCfg.healthDecayCriticalPerHour ?? 2.0);
    }
    const dirtyThreshold = Number(cross.dirtyHealthThreshold ?? 20);
    if (nextHygiene < dirtyThreshold) {
        const dirtyRatio = Math.min(1, Math.max(0, (dirtyThreshold - nextHygiene) / dirtyThreshold));
        criticalHealthDropRate +=
            dirtyRatio * Number(cross.dirtyHealthDecayPerGameHour ?? econCfg.healthDecayDirtyPerHour ?? 0.9);
    }
    const healthDrop = sleepGameHours * criticalHealthDropRate * healthHomelessMult;
    const effectiveHealthRestore = nextHunger <= 0 || nextThirst <= 0 ? 0 : placeHealthRestore;
    const nextHealth = (0, vitals_1.clampStat)(params.currentStats.health + effectiveHealthRestore - healthDrop);
    const redHealth = Number(balance_json_1.default.vitalsPolicy.warningThresholds.health.red ?? 20);
    const after = {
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
function validateSleepStartPreconditions(input) {
    if (input.locationType !== 'home' &&
        input.locationType !== 'shelter' &&
        input.locationType !== 'emperan') {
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
    const isServingSentence = Boolean(input.sentence?.active) ||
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
    const { dayIndex, gameHour } = getGameClockFromTimestamp(worldNowMs, input.dayDurationMs ?? exports.DEFAULT_DAY_DURATION_MS, input.epochMs ?? exports.DEFAULT_EPOCH_MS);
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
    if (typeof input.sleepDayIndex === 'number' &&
        input.sleepDayIndex === dayIndex &&
        Number(input.sleepCountToday || 0) >= rules.maxSleepsPerGameDay) {
        return {
            ok: false,
            code: 'resource-exhausted',
            message: `Batas tidur maksimal (${rules.maxSleepsPerGameDay}x per hari game) sudah tercapai.`,
        };
    }
    return { ok: true, locationType: input.locationType, gameDayIndex: dayIndex, gameHour };
}
function validateHomeSleepAccess(params) {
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
function resolveCompletedSleepStats(params) {
    const completedAtMs = Math.min(params.nowMs, Math.max(params.activeSleep.startedAtMs, params.activeSleep.completesAtMs));
    const protectLegacyFaint = typeof params.rawStats.policyVersion !== 'number';
    const statsAtSleepEnd = (0, stats_1.calculateLazyStats)(params.rawStats, completedAtMs, params.rates, {
        isHomeless: params.isHomeless,
        dayDurationMs: params.dayDurationMs,
        protectLegacyFaint,
    });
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
    const finalStats = params.nowMs > completedAtMs
        ? (0, stats_1.calculateLazyStats)({
            hunger: summary.after.hunger,
            thirst: summary.after.thirst,
            energy: summary.after.energy,
            health: summary.after.health,
            hygiene: summary.after.hygiene,
            mood: summary.after.mood,
            lastCalculatedAtMs: completedAtMs,
            policyVersion: params.rawStats.policyVersion,
        }, params.nowMs, params.rates, {
            isHomeless: params.isHomeless,
            dayDurationMs: params.dayDurationMs,
            protectLegacyFaint,
        })
        : summary.after;
    return { summary, finalStats, completedAtMs };
}
//# sourceMappingURL=sleep.js.map