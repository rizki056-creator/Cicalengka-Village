"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dailyJobAttendanceCheck = exports.syncPlayerState = void 0;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const bank_1 = require("../helpers/bank");
const business_1 = require("../helpers/business");
const firebase_1 = require("../helpers/firebase");
const housing_1 = require("../helpers/housing");
const law_1 = require("../helpers/law");
const phase2_1 = require("../helpers/phase2");
const location_1 = require("../helpers/location");
const propertyAdvanced_1 = require("../helpers/propertyAdvanced");
const sleep_1 = require("../helpers/sleep");
const stats_1 = require("../helpers/stats");
const vitals_1 = require("../helpers/vitals");
const vehicles_1 = require("../helpers/vehicles");
const bills_1 = require("./bills");
const interiors_1 = require("./interiors");
const jobs_1 = require("./jobs");
const security_1 = require("./security");
/**
 * Sinkronisasi lazy saat login atau aksi berkala:
 * menghitung penurunan status, menyelesaikan activeSleep offline sekali, cek pingsan, pemecatan, tagihan & sewa/pengusiran.
 */
exports.syncPlayerState = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    }
    await Promise.all([(0, phase2_1.ensurePhase2Configs)(), (0, law_1.ensurePhase6Configs)(), (0, vehicles_1.ensureVehicleConfigs)()]);
    const uid = request.auth.uid;
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const statsRef = firebase_1.db.collection('character_stats').doc(uid);
    const configRef = firebase_1.db.collection('config').doc('game');
    const nowMs = Date.now();
    const now = firestore_1.Timestamp.fromMillis(nowMs);
    const [housingSync, , lawSync, propertyPhase6Sync, secSync, vehicleSync] = await Promise.all([
        (0, housing_1.syncLazyHousingState)(firebase_1.db, uid, nowMs),
        (0, bank_1.syncLazyLoanInstallments)(firebase_1.db, uid, nowMs),
        (0, law_1.syncLazySentenceAndWanted)(firebase_1.db, uid, nowMs),
        (0, propertyAdvanced_1.syncLazyMortgageAndConstructionState)(firebase_1.db, uid, nowMs),
        (0, security_1.syncLazySecurityAndInsurance)(firebase_1.db, uid, nowMs),
        (0, vehicles_1.syncLazyVehicleState)(firebase_1.db, uid, nowMs),
    ]);
    const outcome = await firebase_1.db.runTransaction(async (tx) => {
        const [charDoc, statsDoc, configDoc] = await Promise.all([
            tx.get(charRef),
            tx.get(statsRef),
            tx.get(configRef),
        ]);
        if (!charDoc.exists || !statsDoc.exists) {
            return { exists: false };
        }
        const charData = charDoc.data();
        const statsData = statsDoc.data();
        const activeSleep = charData.activeSleep;
        const sleepPropDoc = activeSleep &&
            activeSleep.locationType === 'home' &&
            activeSleep.propertyId &&
            nowMs >= Number(activeSleep.completesAtMs || 0)
            ? await tx.get(firebase_1.db.collection('properties').doc(String(activeSleep.propertyId)))
            : null;
        const rates = (0, vitals_1.resolveEffectiveDecayRates)(configDoc.exists ? configDoc.data() : null);
        const dayDurationMs = Number(configDoc.data()?.dayDurationMs ?? phase2_1.GAME_DAY_DURATION_MS);
        const lastCalc = statsData.lastCalculatedAt instanceof firestore_1.Timestamp
            ? statsData.lastCalculatedAt.toMillis()
            : nowMs;
        const isHomeless = typeof charData.homeless === 'boolean' ? charData.homeless : false;
        const protectLegacyFaint = typeof charData.policyVersion !== 'number';
        const rawStatsSnapshot = {
            hunger: Number(statsData.hunger),
            thirst: Number(statsData.thirst),
            energy: Number(statsData.energy),
            health: typeof statsData.health === 'number' ? statsData.health : Number(charData.health ?? 100),
            hygiene: typeof statsData.hygiene === 'number' ? statsData.hygiene : Number(charData.hygiene ?? 100),
            mood: typeof statsData.mood === 'number' ? statsData.mood : Number(charData.mood ?? 80),
            lastCalculatedAtMs: lastCalc,
            policyVersion: typeof charData.policyVersion === 'number' ? charData.policyVersion : undefined,
        };
        let computed = (0, stats_1.calculateLazyStats)(rawStatsSnapshot, nowMs, rates, {
            isHomeless,
            protectLegacyFaint,
        });
        let offlineSleepResolved = false;
        let sleepSummary = null;
        const canResolveOfflineSleep = Boolean(activeSleep) &&
            nowMs >= Number(activeSleep.completesAtMs || 0) &&
            (!activeSleep.sleepId || charData.lastAppliedSleepId !== activeSleep.sleepId);
        if (canResolveOfflineSleep && activeSleep) {
            const homeRecovery = activeSleep.locationType === 'home' && sleepPropDoc?.exists
                ? (0, sleep_1.computeHomeRecoveryValues)({
                    type: String(sleepPropDoc.data().type),
                    condition: Number(sleepPropDoc.data().condition ?? 80),
                    furniture: (sleepPropDoc.data().furniture ?? []),
                })
                : undefined;
            const resolved = (0, sleep_1.resolveCompletedSleepStats)({
                activeSleep,
                rawStats: rawStatsSnapshot,
                nowMs,
                isHomeless,
                rates,
                dayDurationMs,
                moodDailyTracker: charData.moodDailyTracker ?? null,
                homeRecovery,
            });
            computed = resolved.finalStats;
            sleepSummary = resolved.summary;
            offlineSleepResolved = true;
        }
        const homeRespawn = charData.respawnAtHome === true &&
            !isHomeless &&
            charData.lastSleepLocation &&
            typeof charData.lastSleepLocation.x === 'number'
            ? charData.lastSleepLocation
            : null;
        const faintCheck = (0, phase2_1.applyFaintingOutcome)(tx, firebase_1.db, uid, computed, Number(charData.money), Number(charData.faintedCount || 0), nowMs, homeRespawn);
        let interiorExitedOnSync = false;
        const charUpdates = {};
        if (faintCheck.fainted) {
            if (offlineSleepResolved && activeSleep?.sleepId) {
                charUpdates.lastAppliedSleepId = activeSleep.sleepId;
            }
            charUpdates.policyVersion = vitals_1.EFFECTIVE_POLICY_VERSION;
            tx.update(statsRef, {
                ...faintCheck.stats,
                policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION,
                lastCalculatedAt: now,
            });
        }
        else {
            if (offlineSleepResolved && activeSleep && sleepSummary) {
                const completedAtMs = Math.min(nowMs, Math.max(activeSleep.startedAtMs, activeSleep.completesAtMs));
                const completedAtTs = firestore_1.Timestamp.fromMillis(completedAtMs);
                const prevOffsetMs = Number(charData.gameTimeOffsetMs || 0);
                const realSleepDurationMs = Math.max(0, completedAtMs - activeSleep.startedAtMs);
                const timeAdvanceMs = (0, sleep_1.computeSleepTimeAdvanceMs)(sleepSummary.sleepGameHours, dayDurationMs, realSleepDurationMs);
                const nextGameTimeOffsetMs = prevOffsetMs + timeAdvanceMs;
                const startedWorldMs = typeof activeSleep.startedWorldMs === 'number'
                    ? activeSleep.startedWorldMs
                    : activeSleep.startedAtMs + prevOffsetMs;
                const completedWorldAtMs = completedAtMs + nextGameTimeOffsetMs;
                const { moodDailyTracker: nextTracker, ...cleanSummary } = sleepSummary;
                const enrichedResult = {
                    ...cleanSummary,
                    startedWorldMs,
                    completedWorldAtMs,
                    label: activeSleep.label,
                    completedAtMs,
                };
                sleepSummary = enrichedResult;
                Object.assign(charUpdates, {
                    activeSleep: null,
                    lastAppliedSleepId: activeSleep.sleepId ?? `offline_${activeSleep.startedAtMs}`,
                    lastSleepAtMs: completedAtMs,
                    gameTimeOffsetMs: nextGameTimeOffsetMs,
                    lastSleepResult: enrichedResult,
                    ...(nextTracker ? { moodDailyTracker: nextTracker } : {}),
                    health: computed.health,
                    hygiene: computed.hygiene,
                    mood: computed.mood,
                    policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION,
                    statsUpdatedAt: now,
                    updatedAt: now,
                });
                tx.update(statsRef, {
                    hunger: computed.hunger,
                    thirst: computed.thirst,
                    energy: computed.energy,
                    health: computed.health,
                    hygiene: computed.hygiene,
                    mood: computed.mood,
                    policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION,
                    lastCalculatedAt: now,
                    lastSleepAt: completedAtTs,
                });
            }
            else if (protectLegacyFaint) {
                // Migrasi satu kali karakter lama agar laju baru dimulai dari sekarang tanpa faint retroaktif
                Object.assign(charUpdates, {
                    health: computed.health,
                    hygiene: computed.hygiene,
                    mood: computed.mood,
                    policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION,
                    statsUpdatedAt: now,
                    updatedAt: now,
                });
                tx.update(statsRef, {
                    hunger: computed.hunger,
                    thirst: computed.thirst,
                    energy: computed.energy,
                    health: computed.health,
                    hygiene: computed.hygiene,
                    mood: computed.mood,
                    policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION,
                    lastCalculatedAt: now,
                });
            }
            const currentInteriorId = typeof charData.currentInteriorId === 'string' ? charData.currentInteriorId : '';
            if (currentInteriorId) {
                const baseBuildingId = (0, interiors_1.parseBaseBuildingId)(currentInteriorId);
                const buildingDef = (0, interiors_1.getBuildingConfigById)(baseBuildingId);
                const gameHour = (0, housing_1.getGameHourFromNow)(nowMs);
                const isJailed = Boolean(charData.sentence?.active);
                const openCheck = buildingDef ? (0, interiors_1.isBuildingOpenAtHour)(buildingDef, gameHour) : { open: false };
                const shouldEject = !buildingDef ||
                    (!openCheck.open && !(isJailed && baseBuildingId === 'polsek')) ||
                    (isJailed && baseBuildingId !== 'polsek');
                if (shouldEject) {
                    const savedOutside = charData.lastOutsidePosition;
                    const loc = buildingDef ? (0, location_1.getStaticLocation)(buildingDef.locationId) : null;
                    const fallbackZone = String(savedOutside?.zone || buildingDef?.zone || charData.currentZone || 'cicalengka');
                    charUpdates.currentInteriorId = null;
                    charUpdates.currentZone = fallbackZone;
                    charUpdates.lastPosition = {
                        x: Number(savedOutside?.x ?? loc?.doorX ?? charData.lastPosition?.x ?? 0),
                        y: Math.max(0.5, Number(savedOutside?.y ?? 0.6)),
                        z: Number(savedOutside?.z ?? loc?.doorZ ?? charData.lastPosition?.z ?? -42),
                        rotY: Number(savedOutside?.rotY ?? 0),
                    };
                    charUpdates.updatedAt = now;
                    interiorExitedOnSync = true;
                }
            }
        }
        if (Object.keys(charUpdates).length > 0) {
            tx.update(charRef, charUpdates);
        }
        const dismissal = (0, jobs_1.evaluateLazyDismissal)(tx, firebase_1.db, uid, charData, nowMs);
        const createdAtMs = charData.createdAt instanceof firestore_1.Timestamp ? charData.createdAt.toMillis() : nowMs;
        const lastPeriod = Number(charData.lastBillPeriod || 0);
        const billsRes = await (0, bills_1.syncLazyBillsForUser)(tx, firebase_1.db, uid, createdAtMs, lastPeriod, nowMs, Boolean(charData.activeLeaseId));
        return {
            exists: true,
            fainted: faintCheck.fainted,
            cashPaid: faintCheck.cashPaid,
            billedAmount: faintCheck.billedAmount,
            totalFee: faintCheck.totalFee,
            billId: faintCheck.billId,
            hospitalPos: faintCheck.hospitalPos,
            interiorExitedOnSync,
            offlineSleepResolved,
            sleepSummary,
            fired: dismissal.fired,
            evicted: housingSync.evicted,
            autoReleased: lawSync.autoReleased,
            wantedLevel: lawSync.wantedLevel,
            permitsApproved: propertyPhase6Sync.permitsApproved,
            constructionsAdvanced: propertyPhase6Sync.constructionsAdvanced,
            foreclosedCount: propertyPhase6Sync.foreclosedCount,
            repossessedVehicles: vehicleSync.repossessedCount,
            impoundedVehicles: vehicleSync.impoundedCount,
            newBillsCreated: billsRes.createdCount +
                housingSync.newHousingBills +
                propertyPhase6Sync.mortgageBillsCreated +
                secSync.billsCreated +
                vehicleSync.vehicleBillsCreated,
            ownedBizIds: Array.isArray(charData.businesses)
                ? charData.businesses.slice(0, 3)
                : [],
        };
    });
    if (outcome.exists && Array.isArray(outcome.ownedBizIds)) {
        for (const bizId of outcome.ownedBizIds) {
            await (0, business_1.settleBusinessLazy)(firebase_1.db, bizId, nowMs).catch(() => { });
        }
    }
    return { ok: true, ...outcome };
});
/**
 * Opsional ringan: pengecekan pemecatan harian (bukan loop per detik).
 */
exports.dailyJobAttendanceCheck = (0, scheduler_1.onSchedule)({ schedule: 'every 24 hours', region: firebase_1.FUNCTIONS_REGION }, async () => {
    const nowMs = Date.now();
    const snap = await firebase_1.db
        .collection('characters')
        .where('currentJob', '!=', null)
        .limit(100)
        .get();
    for (const docSnap of snap.docs) {
        const data = docSnap.data();
        const job = data.currentJob;
        if (!job)
            continue;
        const lastShift = Number(job.lastShiftAtMs || job.hiredAtMs || nowMs);
        const missed = Math.floor((nowMs - lastShift) / phase2_1.economyConfig.expectedShiftIntervalMs);
        if (missed >= phase2_1.economyConfig.maxMissedShiftsBeforeFiring) {
            await docSnap.ref.update({
                currentJob: null,
                activeShift: null,
                updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
            });
        }
    }
});
//# sourceMappingURL=syncState.js.map