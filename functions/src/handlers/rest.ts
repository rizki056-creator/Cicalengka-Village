import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db, ENFORCE_APP_CHECK, FUNCTIONS_REGION, rtdb } from '../helpers/firebase';
import initialPropertiesJson from '../config/initialProperties.json';
import { assertNearLocation, buildDynamicPropertyTarget } from '../helpers/location';
import { gradeWellnessSubmission } from '../helpers/miniGames';
import { appendTransaction } from '../helpers/phase2';
import { applyFaintingOutcome, GAME_DAY_DURATION_MS } from '../helpers/phase2';
import { calculateLazyStats } from '../helpers/stats';
import {
  applyCappedMoodGain,
  BALANCE_CONFIG,
  EFFECTIVE_POLICY_VERSION,
  getGameDayAndHour,
  resolveEffectiveDecayRates,
  type MoodDailyTracker,
} from '../helpers/vitals';

export const rest = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan untuk beristirahat.');
    }

    const uid = request.auth.uid;
    const reqData = (request.data && typeof request.data === 'object' ? request.data : {}) as Record<
      string,
      unknown
    >;
    const wellnessBonus = gradeWellnessSubmission(reqData);
    const charRef = db.collection('characters').doc(uid);
    const statsRef = db.collection('character_stats').doc(uid);
    const configRef = db.collection('config').doc('game');

    const charPre = await charRef.get();
    if (!charPre.exists) {
      throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
    }
    const preData = charPre.data()!;
    if (Boolean(preData.homeless)) {
      throw new HttpsError(
        'failed-precondition',
        'Tidak ada kontrakan gratis untuk tunawisma. Sewa kos/kontrakan resmi atau istirahat di Penampungan Sosial.'
      );
    }

    const dynamicKontrakans = initialPropertiesJson.properties
      .filter((p) => p.type === 'kontrakan')
      .map((p) => buildDynamicPropertyTarget(p.id, p as unknown as Record<string, unknown>));

    await assertNearLocation(
      rtdb,
      uid,
      preData,
      ['kontrakan_1', 'kontrakan_2', 'kontrakan_3', 'kontrakan_4', 'kontrakan_5'],
      0,
      dynamicKontrakans,
      'Mendekatlah ke salah satu kontrakan untuk istirahat.'
    );

    const now = Timestamp.now();
    const nowMs = now.toMillis();

    const af = BALANCE_CONFIG.antiFarming;
    const restCooldownMs = Number(af.restCooldownSec) * 1000;
    const maxFreeRestsPerGameDay = Number(af.maxFreeRestsPerGameDay);
    const restEnergyPerUse = Number(af.restEnergyPerUse);
    const nonResidentFee = Number((af as { kontrakanRestFee?: number }).kontrakanRestFee ?? 5000);

    const result = await db.runTransaction(async (tx) => {
      const [charDoc, statsDoc, configDoc] = await Promise.all([
        tx.get(charRef),
        tx.get(statsRef),
        tx.get(configRef),
      ]);

      if (!charDoc.exists || !statsDoc.exists) {
        throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
      }

      const charData = charDoc.data()!;
      const statsData = statsDoc.data()!;

      if (charData.activeTrip && nowMs < Number(charData.activeTrip.arrivesAtMs || 0)) {
        throw new HttpsError('failed-precondition', 'Sedang dalam perjalanan kereta.');
      }
      if (Boolean(charData.homeless)) {
        throw new HttpsError(
          'failed-precondition',
          'Tidak ada kontrakan gratis untuk tunawisma. Sewa kos/kontrakan terlebih dahulu.'
        );
      }

      const hasPaidHome = Boolean(charData.currentHomeId);
      const restFee = hasPaidHome ? 0 : nonResidentFee;
      const currentMoney = Number(charData.money || 0);
      if (restFee > 0 && currentMoney < restFee) {
        throw new HttpsError(
          'failed-precondition',
          `Tidak ada kontrakan gratis! Sewa singgah sementara butuh Rp ${restFee.toLocaleString('id-ID')}.`
        );
      }

      const lastRestAt = statsData.lastRestAt as Timestamp | undefined;
      if (lastRestAt && nowMs - lastRestAt.toMillis() < restCooldownMs) {
        const waitSec = Math.ceil((restCooldownMs - (nowMs - lastRestAt.toMillis())) / 1000);
        throw new HttpsError('resource-exhausted', `Baru saja istirahat, tunggu ${waitSec} detik lagi.`);
      }

      const dayDurationMs = Number(configDoc.data()?.dayDurationMs ?? GAME_DAY_DURATION_MS);
      const { dayIndex } = getGameDayAndHour(nowMs, dayDurationMs);
      const restCountToday =
        Number(charData.restDayIndex ?? -1) === dayIndex ? Number(charData.restCountToday ?? 0) : 0;
      if (restCountToday >= maxFreeRestsPerGameDay) {
        throw new HttpsError(
          'resource-exhausted',
          `Batas istirahat kontrakan maksimal ${maxFreeRestsPerGameDay}x per hari game telah tercapai. Tidurlah untuk pemulihan penuh.`
        );
      }

      const rates = resolveEffectiveDecayRates(configDoc.exists ? configDoc.data() : null);
      const isHomeless = Boolean(charData.homeless);
      const protectLegacyFaint = typeof charData.policyVersion !== 'number';

      const currentStats = calculateLazyStats(
        {
          hunger: Number(statsData.hunger),
          thirst: Number(statsData.thirst),
          energy: Number(statsData.energy),
          health: typeof statsData.health === 'number' ? statsData.health : Number(charData.health ?? 100),
          hygiene: typeof statsData.hygiene === 'number' ? statsData.hygiene : Number(charData.hygiene ?? 100),
          mood: typeof statsData.mood === 'number' ? statsData.mood : Number(charData.mood ?? 80),
          lastCalculatedAtMs: (statsData.lastCalculatedAt as Timestamp).toMillis(),
          policyVersion: typeof charData.policyVersion === 'number' ? charData.policyVersion : undefined,
        },
        nowMs,
        rates,
        { isHomeless, protectLegacyFaint }
      );

      const faintCheck = applyFaintingOutcome(
        tx,
        db,
        uid,
        currentStats,
        currentMoney,
        Number(charData.faintedCount || 0),
        nowMs
      );
      if (faintCheck.fainted) {
        tx.update(statsRef, {
          hunger: faintCheck.stats.hunger,
          thirst: faintCheck.stats.thirst,
          energy: faintCheck.stats.energy,
          health: faintCheck.stats.health,
          hygiene: faintCheck.stats.hygiene,
          mood: faintCheck.stats.mood,
          policyVersion: EFFECTIVE_POLICY_VERSION,
          lastCalculatedAt: now,
        });
        return { fainted: true, stats: faintCheck.stats };
      }

      const newEnergy = Math.min(
        100,
        currentStats.energy + restEnergyPerUse + wellnessBonus.extraPrimary
      );
      const moodCapBase = Number(BALANCE_CONFIG.vitalsPolicy.dailyMoodCaps.rest.perActionGain);
      const moodRes = applyCappedMoodGain({
        currentMood: currentStats.mood,
        tracker: (charData.moodDailyTracker as MoodDailyTracker | undefined) ?? null,
        category: 'rest',
        rawGain: moodCapBase + wellnessBonus.extraMood,
        nowMs,
        dayDurationMs,
      });
      const newMood = moodRes.nextMood;
      const nextMoney = currentMoney - restFee;

      const charUpdate: Record<string, unknown> = {
        health: currentStats.health,
        hygiene: currentStats.hygiene,
        mood: newMood,
        restDayIndex: dayIndex,
        restCountToday: restCountToday + 1,
        moodDailyTracker: moodRes.tracker,
        policyVersion: EFFECTIVE_POLICY_VERSION,
        statsUpdatedAt: now,
        updatedAt: now,
      };
      if (restFee > 0) {
        charUpdate.money = nextMoney;
        appendTransaction(tx, db, uid, {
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
        policyVersion: EFFECTIVE_POLICY_VERSION,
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
  }
);
