import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db, ENFORCE_APP_CHECK, FUNCTIONS_REGION, rtdb } from '../helpers/firebase';
import initialPropertiesJson from '../config/initialProperties.json';
import { assertNearLocation, buildDynamicPropertyTarget } from '../helpers/location';
import {
  generateClinicPracticeTask,
  gradeClinicPractice,
  gradeWellnessSubmission,
} from '../helpers/miniGames';
import {
  appendTransaction,
  applyFaintingOutcome,
  clinicConfig,
  economyConfig,
  GAME_DAY_DURATION_MS,
} from '../helpers/phase2';
import { calculateLazyStats } from '../helpers/stats';
import {
  applyCappedMoodGain,
  BALANCE_CONFIG,
  EFFECTIVE_POLICY_VERSION,
  getGameDayAndHour,
  resolveEffectiveDecayRates,
  type MoodDailyTracker,
} from '../helpers/vitals';

export const takeBath = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan untuk mandi.');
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
    const dynamicKontrakans = initialPropertiesJson.properties
      .filter((p) => p.type === 'kontrakan')
      .map((p) => buildDynamicPropertyTarget(p.id, p as unknown as Record<string, unknown>));

    await assertNearLocation(
      rtdb,
      uid,
      charPre.data()!,
      [
        'bath_mck',
        'bath_bandung',
        'bath_rancaekek',
        'bath_nagreg',
        'masjid_raya_bandung',
        'masjid_rancaekek',
        'masjid_nagreg',
        'rest_area_nagreg',
        'kontrakan_1',
        'kontrakan_2',
        'kontrakan_3',
        'kontrakan_4',
        'kontrakan_5',
      ],
      0,
      dynamicKontrakans,
      'Mendekatlah ke Kontrakan atau Kamar Mandi Umum / Masjid / Rest Area.'
    );

    const nowMs = Date.now();
    const now = Timestamp.fromMillis(nowMs);
    const af = BALANCE_CONFIG.antiFarming;
    const bathCooldownMs = Number(af.bathCooldownSec ?? economyConfig.bathCooldownSec) * 1000;
    const publicBathFee = Number(af.publicBathFee ?? 1500);
    const maxPublicBathsPerGameDay = Number(af.maxPublicBathsPerGameDay ?? 3);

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
        throw new HttpsError('failed-precondition', 'Tidak bisa mandi saat naik kereta.');
      }

      const lastBathAt = statsData.lastBathAt as Timestamp | undefined;
      if (lastBathAt && nowMs - lastBathAt.toMillis() < bathCooldownMs) {
        const wait = Math.ceil((bathCooldownMs - (nowMs - lastBathAt.toMillis())) / 1000);
        throw new HttpsError('resource-exhausted', `Baru saja mandi, tunggu ${wait} detik lagi.`);
      }

      const dayDurationMs = Number(configDoc.data()?.dayDurationMs ?? GAME_DAY_DURATION_MS);
      const { dayIndex } = getGameDayAndHour(nowMs, dayDurationMs);
      const bathCountToday =
        Number(charData.bathDayIndex ?? -1) === dayIndex ? Number(charData.bathCountToday ?? 0) : 0;
      if (bathCountToday >= maxPublicBathsPerGameDay) {
        throw new HttpsError(
          'resource-exhausted',
          `Batas mandi MCK umum maksimal ${maxPublicBathsPerGameDay}x per hari game telah tercapai.`
        );
      }

      const currentMoney = Number(charData.money || 0);
      if (currentMoney < publicBathFee) {
        throw new HttpsError(
          'failed-precondition',
          `Saldo tidak cukup untuk retribusi MCK (Rp ${publicBathFee.toLocaleString('id-ID')}).`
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
          ...faintCheck.stats,
          policyVersion: EFFECTIVE_POLICY_VERSION,
          lastCalculatedAt: now,
        });
        return { fainted: true, money: faintCheck.money, stats: faintCheck.stats };
      }

      const nextMoney = currentMoney - publicBathFee;
      const nextHygiene = Math.min(
        100,
        currentStats.hygiene + economyConfig.bathHygieneRestore + wellnessBonus.extraPrimary
      );
      const moodRes = applyCappedMoodGain({
        currentMood: currentStats.mood,
        tracker: (charData.moodDailyTracker as MoodDailyTracker | undefined) ?? null,
        category: 'bath',
        rawGain: economyConfig.bathMoodRestore + wellnessBonus.extraMood,
        nowMs,
        dayDurationMs,
      });
      const nextMood = moodRes.nextMood;

      tx.update(charRef, {
        money: nextMoney,
        health: currentStats.health,
        hygiene: nextHygiene,
        mood: nextMood,
        bathDayIndex: dayIndex,
        bathCountToday: bathCountToday + 1,
        moodDailyTracker: moodRes.tracker,
        policyVersion: EFFECTIVE_POLICY_VERSION,
        statsUpdatedAt: now,
        updatedAt: now,
      });

      tx.update(statsRef, {
        hunger: currentStats.hunger,
        thirst: currentStats.thirst,
        energy: currentStats.energy,
        health: currentStats.health,
        hygiene: nextHygiene,
        mood: nextMood,
        policyVersion: EFFECTIVE_POLICY_VERSION,
        lastCalculatedAt: now,
        lastBathAt: now,
      });

      if (publicBathFee > 0) {
        appendTransaction(tx, db, uid, {
          type: 'expense',
          category: 'mck',
          amount: publicBathFee,
          balanceAfter: nextMoney,
          description: 'Retribusi Mandi MCK Umum Alun-Alun',
          nowMs,
        });
      }

      return {
        fainted: false,
        feePaid: publicBathFee,
        money: nextMoney,
        hygiene: nextHygiene,
        mood: nextMood,
        bonusHygiene: wellnessBonus.extraPrimary,
        bonusMood: wellnessBonus.extraMood,
      };
    });

    return { ok: true, ...result };
  }
);

export const visitClinic = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const data = request.data as { clinicId?: unknown; packageId?: unknown };
    const clinicId = typeof data?.clinicId === 'string' ? data.clinicId.trim() : '';
    const packageId = typeof data?.packageId === 'string' ? data.packageId.trim() : '';

    const clinic = clinicConfig.clinics.find((c) => c.id === clinicId);
    const pkg = clinic?.packages.find((p) => p.id === packageId);
    if (!clinic || !pkg) {
      throw new HttpsError('invalid-argument', 'Klinik atau paket perawatan tidak valid.');
    }

    const charRef = db.collection('characters').doc(uid);
    const charPre = await charRef.get();
    if (!charPre.exists) {
      throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
    }
    const charPreData = charPre.data()!;
    if ((charPreData.currentZone || 'cicalengka') !== clinic.zone) {
      throw new HttpsError('failed-precondition', `Klinik ini berada di zona ${clinic.zone.toUpperCase()}.`);
    }
    await assertNearLocation(
      rtdb,
      uid,
      charPreData,
      [clinic.id],
      0,
      [],
      `Mendekatlah ke ${clinic.name}.`
    );

    const nowMs = Date.now();
    const now = Timestamp.fromMillis(nowMs);

    const result = await db.runTransaction(async (tx) => {
      const charDoc = await tx.get(charRef);
      if (!charDoc.exists) {
        throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
      }

      const charData = charDoc.data()!;
      if ((charData.currentZone || 'cicalengka') !== clinic.zone) {
        throw new HttpsError('failed-precondition', `Klinik ini berada di zona ${clinic.zone.toUpperCase()}.`);
      }

      if (charData.activeClinic && nowMs < Number(charData.activeClinic.completesAtMs || 0)) {
        throw new HttpsError('failed-precondition', 'Sedang menunggu giliran perawatan klinik.');
      }

      const currentMoney = Number(charData.money);
      if (currentMoney < pkg.cost) {
        throw new HttpsError('failed-precondition', 'Saldo Rupiah tidak mencukupi.');
      }

      const nextMoney = currentMoney - pkg.cost;
      const completesAtMs = nowMs + pkg.waitSec * 1000;
      const visitId = `clinic_${nowMs}`;
      const practice = generateClinicPracticeTask(pkg.id);

      const activeClinic = {
        visitId,
        clinicId: clinic.id,
        clinicName: clinic.name,
        packageId: pkg.id,
        packageName: pkg.name,
        startedAtMs: nowMs,
        completesAtMs,
        healthRestore: pkg.healthRestore,
        moodRestore: pkg.moodRestore,
        practicePrompt: practice.prompt,
      };

      tx.update(charRef, {
        money: nextMoney,
        activeClinic,
        updatedAt: now,
      });

      tx.set(charRef.collection('clinic_visits').doc(visitId), {
        uid,
        clinicId: clinic.id,
        packageId: pkg.id,
        cost: pkg.cost,
        startedAtMs: nowMs,
        completesAtMs,
        practiceSecret: practice.secret,
        status: 'waiting',
      });

      appendTransaction(tx, db, uid, {
        type: 'expense',
        category: 'klinik',
        amount: pkg.cost,
        balanceAfter: nextMoney,
        description: `${pkg.name} di ${clinic.name}`,
        nowMs,
      });

      return { money: nextMoney, activeClinic };
    });

    return { ok: true, ...result };
  }
);

export const claimClinic = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const submission =
      request.data && typeof request.data === 'object'
        ? (request.data as Record<string, unknown>)
        : undefined;
    const charRef = db.collection('characters').doc(uid);
    const statsRef = db.collection('character_stats').doc(uid);
    const nowMs = Date.now();
    const now = Timestamp.fromMillis(nowMs);

    const configRef = db.collection('config').doc('game');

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
      const activeClinic = charData.activeClinic;
      if (!activeClinic) {
        throw new HttpsError('failed-precondition', 'Tidak ada antrean klinik aktif.');
      }
      if (nowMs < Number(activeClinic.completesAtMs)) {
        const remain = Math.ceil((Number(activeClinic.completesAtMs) - nowMs) / 1000);
        throw new HttpsError('failed-precondition', `Antrean belum selesai, tunggu ${remain} detik.`);
      }

      const visitRef = charRef.collection('clinic_visits').doc(String(activeClinic.visitId));
      const visitSnap = await tx.get(visitRef);
      const visitSecret = (visitSnap.exists ? visitSnap.data()?.practiceSecret : {}) as Record<
        string,
        unknown
      >;
      const practiceEval = gradeClinicPractice(visitSecret, submission);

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
        Number(charData.money || 0),
        Number(charData.faintedCount || 0),
        nowMs
      );
      if (faintCheck.fainted) {
        tx.update(charRef, { activeClinic: null });
        tx.update(statsRef, {
          ...faintCheck.stats,
          policyVersion: EFFECTIVE_POLICY_VERSION,
          lastCalculatedAt: now,
        });
        tx.update(visitRef, {
          status: 'claimed',
          practiceScore: practiceEval.score,
        });
        return {
          fainted: true,
          health: faintCheck.stats.health,
          mood: faintCheck.stats.mood,
          bonusHealth: 0,
          bonusMood: 0,
          practiceScore: practiceEval.score,
        };
      }

      const nextHealth = Math.min(
        100,
        currentStats.health + Number(activeClinic.healthRestore || 25) + practiceEval.bonusHealth
      );
      const nextMood = Math.min(
        100,
        currentStats.mood + Number(activeClinic.moodRestore || 5) + practiceEval.bonusMood
      );

      tx.update(charRef, {
        health: nextHealth,
        hygiene: currentStats.hygiene,
        mood: nextMood,
        activeClinic: null,
        policyVersion: EFFECTIVE_POLICY_VERSION,
        statsUpdatedAt: now,
        updatedAt: now,
      });

      tx.update(statsRef, {
        hunger: currentStats.hunger,
        thirst: currentStats.thirst,
        energy: currentStats.energy,
        health: nextHealth,
        hygiene: currentStats.hygiene,
        mood: nextMood,
        policyVersion: EFFECTIVE_POLICY_VERSION,
        lastCalculatedAt: now,
      });

      tx.update(visitRef, {
        status: 'claimed',
        practiceScore: practiceEval.score,
      });

      return {
        fainted: false,
        health: nextHealth,
        mood: nextMood,
        bonusHealth: practiceEval.bonusHealth,
        bonusMood: practiceEval.bonusMood,
        practiceScore: practiceEval.score,
      };
    });

    return { ok: true, ...result };
  }
);

export const reportTrafficAccidentOrFaint = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const raw = (request.data && typeof request.data === 'object' ? request.data : {}) as {
      kind?: unknown;
      vehicleModelId?: unknown;
      vehicleLabel?: unknown;
      plateNumber?: unknown;
      speedMps?: unknown;
      damageHealth?: unknown;
      damageMood?: unknown;
      reason?: unknown;
    };

    const kind = raw.kind === 'traffic_hit' ? 'traffic_hit' : 'faint';
    const vehicleLabel =
      typeof raw.vehicleLabel === 'string' && raw.vehicleLabel.trim()
        ? raw.vehicleLabel.trim().slice(0, 60)
        : 'Kendaraan';
    const plateNumber =
      typeof raw.plateNumber === 'string' && raw.plateNumber.trim()
        ? raw.plateNumber.trim().slice(0, 24)
        : '';
    const damageHealth =
      kind === 'traffic_hit'
        ? Math.max(1, Math.min(55, Math.round(Number(raw.damageHealth || 20))))
        : 0;
    const damageMood =
      kind === 'traffic_hit'
        ? Math.max(0, Math.min(25, Math.round(Number(raw.damageMood || 8))))
        : 0;

    const charRef = db.collection('characters').doc(uid);
    const statsRef = db.collection('character_stats').doc(uid);
    const configRef = db.collection('config').doc('game');
    const nowMs = Date.now();
    const now = Timestamp.fromMillis(nowMs);

    const outcome = await db.runTransaction(async (tx) => {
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

      if (kind === 'traffic_hit') {
        const lastHitAtMs = Number(charData.lastTrafficAccidentAtMs || 0);
        if (nowMs - lastHitAtMs < 1500) {
          return {
            skipped: true,
            fainted: false,
            health: Number(charData.health ?? statsData.health ?? 100),
            mood: Number(charData.mood ?? statsData.mood ?? 80),
            money: Number(charData.money ?? 0),
            cashPaid: 0,
            billedAmount: 0,
            totalFee: 0,
            billId: null as string | null,
            hospitalPos: null as { x: number; y: number; z: number; rotY?: number } | null,
            reason: 'cooldown',
          };
        }
      }

      const rates = resolveEffectiveDecayRates(configDoc.exists ? configDoc.data() : null);
      const isHomeless = Boolean(charData.homeless);
      const lastCalcMs =
        statsData.lastCalculatedAt instanceof Timestamp
          ? statsData.lastCalculatedAt.toMillis()
          : nowMs;

      const currentStats = calculateLazyStats(
        {
          hunger: Number(statsData.hunger),
          thirst: Number(statsData.thirst),
          energy: Number(statsData.energy),
          health: typeof statsData.health === 'number' ? statsData.health : Number(charData.health ?? 100),
          hygiene: typeof statsData.hygiene === 'number' ? statsData.hygiene : Number(charData.hygiene ?? 100),
          mood: typeof statsData.mood === 'number' ? statsData.mood : Number(charData.mood ?? 80),
          lastCalculatedAtMs: lastCalcMs,
          policyVersion: typeof charData.policyVersion === 'number' ? charData.policyVersion : undefined,
        },
        nowMs,
        rates,
        {
          isHomeless,
          protectLegacyFaint: typeof charData.policyVersion !== 'number',
        }
      );

      const nextHealth =
        kind === 'traffic_hit'
          ? Math.max(0, Math.round((currentStats.health - damageHealth) * 10) / 10)
          : currentStats.health;
      const nextMood =
        kind === 'traffic_hit'
          ? Math.max(0, Math.round((currentStats.mood - damageMood) * 10) / 10)
          : currentStats.mood;
      const willFaint = nextHealth <= 0 || currentStats.didFaint;

      const updatedStats = {
        ...currentStats,
        health: nextHealth,
        mood: nextMood,
        didFaint: willFaint,
      };

      if (willFaint) {
        const faintRes = applyFaintingOutcome(
          tx,
          db,
          uid,
          updatedStats,
          Number(charData.money || 0),
          Number(charData.faintedCount || 0),
          nowMs
        );
        const rescueReason =
          kind === 'traffic_hit'
            ? `Tertabrak ${vehicleLabel}${plateNumber ? ` (${plateNumber})` : ''}`
            : typeof raw.reason === 'string' && raw.reason.trim()
              ? raw.reason.trim().slice(0, 120)
              : 'Kondisi tubuh melemah hingga pingsan';
        tx.update(charRef, {
          ...(kind === 'traffic_hit' ? { lastTrafficAccidentAtMs: nowMs } : {}),
          vehicleTestDrive: null,
          policyVersion: EFFECTIVE_POLICY_VERSION,
        });
        tx.update(statsRef, {
          ...faintRes.stats,
          policyVersion: EFFECTIVE_POLICY_VERSION,
          lastCalculatedAt: now,
        });
        return {
          skipped: false,
          fainted: true,
          health: faintRes.stats.health,
          mood: faintRes.stats.mood,
          money: faintRes.money,
          cashPaid: faintRes.cashPaid,
          billedAmount: faintRes.billedAmount,
          totalFee: faintRes.totalFee,
          billId: faintRes.billId,
          hospitalPos: faintRes.hospitalPos,
          reason: rescueReason,
        };
      }

      tx.update(charRef, {
        health: nextHealth,
        hygiene: updatedStats.hygiene,
        mood: nextMood,
        ...(kind === 'traffic_hit' ? { lastTrafficAccidentAtMs: nowMs } : {}),
        policyVersion: EFFECTIVE_POLICY_VERSION,
        statsUpdatedAt: now,
        updatedAt: now,
      });

      tx.update(statsRef, {
        hunger: updatedStats.hunger,
        thirst: updatedStats.thirst,
        energy: updatedStats.energy,
        health: nextHealth,
        hygiene: updatedStats.hygiene,
        mood: nextMood,
        policyVersion: EFFECTIVE_POLICY_VERSION,
        lastCalculatedAt: now,
      });

      return {
        skipped: false,
        fainted: false,
        health: nextHealth,
        mood: nextMood,
        money: Number(charData.money || 0),
        cashPaid: 0,
        billedAmount: 0,
        totalFee: 0,
        billId: null as string | null,
        hospitalPos: null as { x: number; y: number; z: number; rotY?: number } | null,
        reason: kind === 'traffic_hit' ? `Tertabrak ${vehicleLabel}` : 'ok',
      };
    });

    if (outcome.fainted) {
      const activeDriveSnap = await db
        .collection('vehicles')
        .where('driverId', '==', uid)
        .where('status', '==', 'driving')
        .limit(3)
        .get()
        .catch(() => null);
      if (activeDriveSnap && !activeDriveSnap.empty) {
        await Promise.all(
          activeDriveSnap.docs.map((d) =>
            d.ref.update({
              status: 'parked',
              driverId: null,
              updatedAtMs: nowMs,
            }).catch(() => {})
          )
        );
      }
      if (rtdb) {
        await Promise.all([
          rtdb.ref(`vehicles_live`).orderByChild('driverId').equalTo(uid).once('value').then((snap) => {
            const updates: Record<string, null> = {};
            snap.forEach((child) => {
              if (child.key) updates[child.key] = null;
            });
            return Object.keys(updates).length > 0 ? rtdb!.ref('vehicles_live').update(updates) : null;
          }).catch(() => {}),
        ]);
      }
    }

    return { ok: true, ...outcome };
  }
);
