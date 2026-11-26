"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.rest = void 0;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const firebase_1 = require("../helpers/firebase");
const initialProperties_json_1 = __importDefault(require("../config/initialProperties.json"));
const location_1 = require("../helpers/location");
const miniGames_1 = require("../helpers/miniGames");
const phase2_1 = require("../helpers/phase2");
const phase2_2 = require("../helpers/phase2");
const stats_1 = require("../helpers/stats");
const vitals_1 = require("../helpers/vitals");
exports.rest = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan untuk beristirahat.');
    }
    const uid = request.auth.uid;
    const reqData = (request.data && typeof request.data === 'object' ? request.data : {});
    const wellnessBonus = (0, miniGames_1.gradeWellnessSubmission)(reqData);
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const statsRef = firebase_1.db.collection('character_stats').doc(uid);
    const configRef = firebase_1.db.collection('config').doc('game');
    const charPre = await charRef.get();
    if (!charPre.exists) {
        throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
    }
    const preData = charPre.data();
    if (Boolean(preData.homeless)) {
        throw new https_1.HttpsError('failed-precondition', 'Tidak ada kontrakan gratis untuk tunawisma. Sewa kos/kontrakan resmi atau istirahat di Penampungan Sosial.');
    }
    const dynamicKontrakans = initialProperties_json_1.default.properties
        .filter((p) => p.type === 'kontrakan')
        .map((p) => (0, location_1.buildDynamicPropertyTarget)(p.id, p));
    await (0, location_1.assertNearLocation)(firebase_1.rtdb, uid, preData, ['kontrakan_1', 'kontrakan_2', 'kontrakan_3', 'kontrakan_4', 'kontrakan_5'], 0, dynamicKontrakans, 'Mendekatlah ke salah satu kontrakan untuk istirahat.');
    const now = firestore_1.Timestamp.now();
    const nowMs = now.toMillis();
    const af = vitals_1.BALANCE_CONFIG.antiFarming;
    const restCooldownMs = Number(af.restCooldownSec) * 1000;
    const maxFreeRestsPerGameDay = Number(af.maxFreeRestsPerGameDay);
    const restEnergyPerUse = Number(af.restEnergyPerUse);
    const nonResidentFee = Number(af.kontrakanRestFee ?? 5000);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const [charDoc, statsDoc, configDoc] = await Promise.all([
            tx.get(charRef),
            tx.get(statsRef),
            tx.get(configRef),
        ]);
        if (!charDoc.exists || !statsDoc.exists) {
            throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
        }
        const charData = charDoc.data();
        const statsData = statsDoc.data();
        if (charData.activeTrip && nowMs < Number(charData.activeTrip.arrivesAtMs || 0)) {
            throw new https_1.HttpsError('failed-precondition', 'Sedang dalam perjalanan kereta.');
        }
        if (Boolean(charData.homeless)) {
            throw new https_1.HttpsError('failed-precondition', 'Tidak ada kontrakan gratis untuk tunawisma. Sewa kos/kontrakan terlebih dahulu.');
        }
        const hasPaidHome = Boolean(charData.currentHomeId);
        const restFee = hasPaidHome ? 0 : nonResidentFee;
        const currentMoney = Number(charData.money || 0);
        if (restFee > 0 && currentMoney < restFee) {
            throw new https_1.HttpsError('failed-precondition', `Tidak ada kontrakan gratis! Sewa singgah sementara butuh Rp ${restFee.toLocaleString('id-ID')}.`);
        }
        const lastRestAt = statsData.lastRestAt;
        if (lastRestAt && nowMs - lastRestAt.toMillis() < restCooldownMs) {
            const waitSec = Math.ceil((restCooldownMs - (nowMs - lastRestAt.toMillis())) / 1000);
            throw new https_1.HttpsError('resource-exhausted', `Baru saja istirahat, tunggu ${waitSec} detik lagi.`);
        }
        const dayDurationMs = Number(configDoc.data()?.dayDurationMs ?? phase2_2.GAME_DAY_DURATION_MS);
        const { dayIndex } = (0, vitals_1.getGameDayAndHour)(nowMs, dayDurationMs);
        const restCountToday = Number(charData.restDayIndex ?? -1) === dayIndex ? Number(charData.restCountToday ?? 0) : 0;
        if (restCountToday >= maxFreeRestsPerGameDay) {
            throw new https_1.HttpsError('resource-exhausted', `Batas istirahat kontrakan maksimal ${maxFreeRestsPerGameDay}x per hari game telah tercapai. Tidurlah untuk pemulihan penuh.`);
        }
        const rates = (0, vitals_1.resolveEffectiveDecayRates)(configDoc.exists ? configDoc.data() : null);
        const isHomeless = Boolean(charData.homeless);
        const protectLegacyFaint = typeof charData.policyVersion !== 'number';
        const currentStats = (0, stats_1.calculateLazyStats)({
            hunger: Number(statsData.hunger),
            thirst: Number(statsData.thirst),
            energy: Number(statsData.energy),
            health: typeof statsData.health === 'number' ? statsData.health : Number(charData.health ?? 100),
            hygiene: typeof statsData.hygiene === 'number' ? statsData.hygiene : Number(charData.hygiene ?? 100),
            mood: typeof statsData.mood === 'number' ? statsData.mood : Number(charData.mood ?? 80),
            lastCalculatedAtMs: statsData.lastCalculatedAt.toMillis(),
            policyVersion: typeof charData.policyVersion === 'number' ? charData.policyVersion : undefined,
        }, nowMs, rates, { isHomeless, protectLegacyFaint });
        const faintCheck = (0, phase2_2.applyFaintingOutcome)(tx, firebase_1.db, uid, currentStats, currentMoney, Number(charData.faintedCount || 0), nowMs);
        if (faintCheck.fainted) {
            tx.update(statsRef, {
                hunger: faintCheck.stats.hunger,
                thirst: faintCheck.stats.thirst,
                energy: faintCheck.stats.energy,
                health: faintCheck.stats.health,
                hygiene: faintCheck.stats.hygiene,
                mood: faintCheck.stats.mood,
                policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION,
                lastCalculatedAt: now,
            });
            return { fainted: true, stats: faintCheck.stats };
        }
        const newEnergy = Math.min(100, currentStats.energy + restEnergyPerUse + wellnessBonus.extraPrimary);
        const moodCapBase = Number(vitals_1.BALANCE_CONFIG.vitalsPolicy.dailyMoodCaps.rest.perActionGain);
        const moodRes = (0, vitals_1.applyCappedMoodGain)({
            currentMood: currentStats.mood,
            tracker: charData.moodDailyTracker ?? null,
            category: 'rest',
            rawGain: moodCapBase + wellnessBonus.extraMood,
            nowMs,
            dayDurationMs,
        });
        const newMood = moodRes.nextMood;
        const nextMoney = currentMoney - restFee;
        const charUpdate = {
            health: currentStats.health,
            hygiene: currentStats.hygiene,
            mood: newMood,
            restDayIndex: dayIndex,
            restCountToday: restCountToday + 1,
            moodDailyTracker: moodRes.tracker,
            policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION,
            statsUpdatedAt: now,
            updatedAt: now,
        };
        if (restFee > 0) {
            charUpdate.money = nextMoney;
            (0, phase2_1.appendTransaction)(tx, firebase_1.db, uid, {
                type: 'expense',
                category: 'istirahat_kontrakan',
                amount: restFee,
                balanceAfter: nextMoney,
                description: 'Sewa singgah istirahat kontrakan',
                nowMs,
            });
        }
        tx.update(charRef, charUpdate);
        tx.update(statsRef, {
            hunger: currentStats.hunger,
            thirst: currentStats.thirst,
            energy: newEnergy,
            health: currentStats.health,
            hygiene: currentStats.hygiene,
            mood: newMood,
            policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION,
            lastCalculatedAt: now,
            lastRestAt: now,
        });
        return {
            fainted: false,
            fee: restFee,
            money: nextMoney,
            bonusEnergy: wellnessBonus.extraPrimary,
            bonusMood: wellnessBonus.extraMood,
            stats: {
                energy: newEnergy,
                hunger: currentStats.hunger,
                thirst: currentStats.thirst,
                health: currentStats.health,
                hygiene: currentStats.hygiene,
                mood: newMood,
            },
        };
    });
    return { ok: true, ...result };
});
//# sourceMappingURL=rest.js.map