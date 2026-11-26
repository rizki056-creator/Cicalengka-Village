import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { syncLazyLoanInstallments } from '../helpers/bank';
import { settleBusinessLazy } from '../helpers/business';
import { db, ENFORCE_APP_CHECK, FUNCTIONS_REGION } from '../helpers/firebase';
import { getGameHourFromNow, syncLazyHousingState } from '../helpers/housing';
import { ensurePhase6Configs, syncLazySentenceAndWanted } from '../helpers/law';
import { applyFaintingOutcome, economyConfig, ensurePhase2Configs, GAME_DAY_DURATION_MS } from '../helpers/phase2';
import { getStaticLocation } from '../helpers/location';
import { syncLazyMortgageAndConstructionState } from '../helpers/propertyAdvanced';
import {
  computeHomeRecoveryValues,
  computeSleepTimeAdvanceMs,
  resolveCompletedSleepStats,
  type ActiveSleepRecord,
} from '../helpers/sleep';
import { calculateLazyStats } from '../helpers/stats';
import {
  EFFECTIVE_POLICY_VERSION,
  resolveEffectiveDecayRates,
  type MoodDailyTracker,
} from '../helpers/vitals';
import { ensureVehicleConfigs, syncLazyVehicleState } from '../helpers/vehicles';
import { syncLazyBillsForUser } from './bills';
import { getBuildingConfigById, isBuildingOpenAtHour, parseBaseBuildingId } from './interiors';
import { evaluateLazyDismissal } from './jobs';
import { syncLazySecurityAndInsurance } from './security';

/**
 * Sinkronisasi lazy saat login atau aksi berkala:
 * menghitung penurunan status, menyelesaikan activeSleep offline sekali, cek pingsan, pemecatan, tagihan & sewa/pengusiran.
 */
export const syncPlayerState = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    await Promise.all([ensurePhase2Configs(), ensurePhase6Configs(), ensureVehicleConfigs()]);

    const uid = request.auth.uid;
    const charRef = db.collection('characters').doc(uid);
    const statsRef = db.collection('character_stats').doc(uid);
    const configRef = db.collection('config').doc('game');

    const nowMs = Date.now();
    const now = Timestamp.fromMillis(nowMs);

    const [housingSync, , lawSync, propertyPhase6Sync, secSync, vehicleSync] = await Promise.all([
      syncLazyHousingState(db, uid, nowMs),
      syncLazyLoanInstallments(db, uid, nowMs),
      syncLazySentenceAndWanted(db, uid, nowMs),
      syncLazyMortgageAndConstructionState(db, uid, nowMs),
      syncLazySecurityAndInsurance(db, uid, nowMs),
      syncLazyVehicleState(db, uid, nowMs),
    ]);

    const outcome = await db.runTransaction(async (tx) => {
      const [charDoc, statsDoc, configDoc] = await Promise.all([
        tx.get(charRef),
        tx.get(statsRef),
        tx.get(configRef),
      ]);

      if (!charDoc.exists || !statsDoc.exists) {
        return { exists: false };
      }

      const charData = charDoc.data()!;
      const statsData = statsDoc.data()!;

      const activeSleep = charData.activeSleep as ActiveSleepRecord | undefined;
      const sleepPropDoc =
        activeSleep &&
        activeSleep.locationType === 'home' &&
        activeSleep.propertyId &&
        nowMs >= Number(activeSleep.completesAtMs || 0)
          ? await tx.get(db.collection('properties').doc(String(activeSleep.propertyId)))
          : null;

      const rates = resolveEffectiveDecayRates(configDoc.exists ? configDoc.data() : null);
      const dayDurationMs = Number(configDoc.data()?.dayDurationMs ?? GAME_DAY_DURATION_MS);

      const lastCalc =
        statsData.lastCalculatedAt instanceof Timestamp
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

      let computed = calculateLazyStats(rawStatsSnapshot, nowMs, rates, {
        isHomeless,
        protectLegacyFaint,
      });
      let offlineSleepResolved = false;
      let sleepSummary: ReturnType<typeof resolveCompletedSleepStats>['summary'] | null = null;

      const canResolveOfflineSleep =
        Boolean(activeSleep) &&
        nowMs >= Number(activeSleep!.completesAtMs || 0) &&
        (!activeSleep!.sleepId || charData.lastAppliedSleepId !== activeSleep!.sleepId);

      if (canResolveOfflineSleep && activeSleep) {
        const homeRecovery =
          activeSleep.locationType === 'home' && sleepPropDoc?.exists
            ? computeHomeRecoveryValues({
                type: String(sleepPropDoc.data()!.type),
                condition: Number(sleepPropDoc.data()!.condition ?? 80),
                furniture: (sleepPropDoc.data()!.furniture ?? []) as Array<{ furnitureId: string }>,
              })
            : undefined;

        const resolved = resolveCompletedSleepStats({
          activeSleep,
          rawStats: rawStatsSnapshot,
          nowMs,
          isHomeless,
          rates,
          dayDurationMs,
          moodDailyTracker: (charData.moodDailyTracker as MoodDailyTracker | undefined) ?? null,
          homeRecovery,
        });

        computed = resolved.finalStats;
        sleepSummary = resolved.summary;
        offlineSleepResolved = true;
      }

      const homeRespawn =
        charData.respawnAtHome === true &&
        !isHomeless &&
        charData.lastSleepLocation &&
        typeof charData.lastSleepLocation.x === 'number'
          ? (charData.lastSleepLocation as { x: number; y: number; z: number })
          : null;

      const faintCheck = applyFaintingOutcome(
        tx,
        db,
        uid,
        computed,
        Number(charData.money),
        Number(charData.faintedCount || 0),
        nowMs,
        homeRespawn
      );

      let interiorExitedOnSync = false;
      const charUpdates: Record<string, unknown> = {};

      if (faintCheck.fainted) {
        if (offlineSleepResolved && activeSleep?.sleepId) {
          charUpdates.lastAppliedSleepId = activeSleep.sleepId;
        }
        charUpdates.policyVersion = EFFECTIVE_POLICY_VERSION;
        tx.update(statsRef, {
          ...faintCheck.stats,
          policyVersion: EFFECTIVE_POLICY_VERSION,
          lastCalculatedAt: now,
        });
      } else {
        if (offlineSleepResolved && activeSleep && sleepSummary) {
          const completedAtMs = Math.min(
            nowMs,
            Math.max(activeSleep.startedAtMs, activeSleep.completesAtMs)
          );
          const completedAtTs = Timestamp.fromMillis(completedAtMs);
          const prevOffsetMs = Number(charData.gameTimeOffsetMs || 0);
          const realSleepDurationMs = Math.max(0, completedAtMs - activeSleep.startedAtMs);
          const timeAdvanceMs = computeSleepTimeAdvanceMs(
            sleepSummary.sleepGameHours,
            dayDurationMs,
            realSleepDurationMs
          );
          const nextGameTimeOffsetMs = prevOffsetMs + timeAdvanceMs;
          const startedWorldMs =
            typeof activeSleep.startedWorldMs === 'number'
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
            policyVersion: EFFECTIVE_POLICY_VERSION,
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
            policyVersion: EFFECTIVE_POLICY_VERSION,
            lastCalculatedAt: now,
            lastSleepAt: completedAtTs,
          });
        } else if (protectLegacyFaint) {
          // Migrasi satu kali karakter lama agar laju baru dimulai dari sekarang tanpa faint retroaktif
          Object.assign(charUpdates, {
            health: computed.health,
            hygiene: computed.hygiene,
            mood: computed.mood,
            policyVersion: EFFECTIVE_POLICY_VERSION,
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
            policyVersion: EFFECTIVE_POLICY_VERSION,
            lastCalculatedAt: now,
          });
        }

        const currentInteriorId =
          typeof charData.currentInteriorId === 'string' ? charData.currentInteriorId : '';
        if (currentInteriorId) {
          const baseBuildingId = parseBaseBuildingId(currentInteriorId);
          const buildingDef = getBuildingConfigById(baseBuildingId);
          const gameHour = getGameHourFromNow(nowMs);
          const isJailed = Boolean(charData.sentence?.active);
          const openCheck = buildingDef ? isBuildingOpenAtHour(buildingDef, gameHour) : { open: false };
          const shouldEject =
            !buildingDef ||
            (!openCheck.open && !(isJailed && baseBuildingId === 'polsek')) ||
            (isJailed && baseBuildingId !== 'polsek');

          if (shouldEject) {
            const savedOutside = charData.lastOutsidePosition as
              | { x?: number; y?: number; z?: number; rotY?: number; zone?: string }
              | undefined;
            const loc = buildingDef ? getStaticLocation(buildingDef.locationId) : null;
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

      const dismissal = evaluateLazyDismissal(tx, db, uid, charData, nowMs);

      const createdAtMs =
        charData.createdAt instanceof Timestamp ? charData.createdAt.toMillis() : nowMs;
      const lastPeriod = Number(charData.lastBillPeriod || 0);
      const billsRes = await syncLazyBillsForUser(
        tx,
        db,
        uid,
        createdAtMs,
        lastPeriod,
        nowMs,
        Boolean(charData.activeLeaseId)
      );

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
        newBillsCreated:
          billsRes.createdCount +
          housingSync.newHousingBills +
          propertyPhase6Sync.mortgageBillsCreated +
          secSync.billsCreated +
          vehicleSync.vehicleBillsCreated,
        ownedBizIds: Array.isArray(charData.businesses)
          ? (charData.businesses as string[]).slice(0, 3)
          : [],
      };
    });

    if (outcome.exists && Array.isArray((outcome as { ownedBizIds?: string[] }).ownedBizIds)) {
      for (const bizId of (outcome as { ownedBizIds: string[] }).ownedBizIds) {
        await settleBusinessLazy(db, bizId, nowMs).catch(() => {});
      }
    }

    return { ok: true, ...outcome };
  }
);

/**
 * Opsional ringan: pengecekan pemecatan harian (bukan loop per detik).
 */
export const dailyJobAttendanceCheck = onSchedule(
  { schedule: 'every 24 hours', region: FUNCTIONS_REGION },
  async () => {
    const nowMs = Date.now();
    const snap = await db
      .collection('characters')
      .where('currentJob', '!=', null)
      .limit(100)
      .get();

    for (const docSnap of snap.docs) {
      const data = docSnap.data();
      const job = data.currentJob;
      if (!job) continue;
      const lastShift = Number(job.lastShiftAtMs || job.hiredAtMs || nowMs);
      const missed = Math.floor((nowMs - lastShift) / economyConfig.expectedShiftIntervalMs);
      if (missed >= economyConfig.maxMissedShiftsBeforeFiring) {
        await docSnap.ref.update({
          currentJob: null,
          activeShift: null,
          updatedAt: Timestamp.fromMillis(nowMs),
        });
      }
    }
  }
);
