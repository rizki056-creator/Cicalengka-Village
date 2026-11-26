import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db, ENFORCE_APP_CHECK, FUNCTIONS_REGION, rtdb } from '../helpers/firebase';
import { requireGoogleAuth } from '../helpers/authGuard';
import {
  buildMemberAccessRef,
  computeHomeRecoveryProfile,
  computeLazyPropertyCondition,
  isShelterOpenAtHour,
  isValidSimpleId,
  type PlacedFurnitureItem,
} from '../helpers/housing';
import { appendLedger, applyTreasuryCredit } from '../helpers/ledger';
import { assertNearLocation, buildDynamicPropertyTarget } from '../helpers/location';
import {
  appendTransaction,
  applyFaintingOutcome,
  GAME_DAY_DURATION_MS,
  GAME_EPOCH_MS,
  housingConfig,
} from '../helpers/phase2';
import {
  computeHomeRecoveryValues,
  computeSleepTimeAdvanceMs,
  resolveCompletedSleepStats,
  resolveSleepRules,
  validateHomeSleepAccess,
  validateSleepStartPreconditions,
  type ActiveSleepRecord,
} from '../helpers/sleep';
import { calculateLazyStats } from '../helpers/stats';
import {
  applyCappedMoodGain,
  EFFECTIVE_POLICY_VERSION,
  resolveEffectiveDecayRates,
  type MoodDailyTracker,
} from '../helpers/vitals';

export const buyProperty = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    const { uid } = requireGoogleAuth(request);
    const data = request.data as { propertyId?: unknown; offerId?: unknown };
    const propertyId = typeof data?.propertyId === 'string' ? data.propertyId.trim() : '';
    const offerId = typeof data?.offerId === 'string' ? data.offerId.trim() : '';

    if (!isValidSimpleId(propertyId)) {
      throw new HttpsError('invalid-argument', 'ID properti tidak valid.');
    }

    const nowMs = Date.now();
    const now = Timestamp.fromMillis(nowMs);
    const charRef = db.collection('characters').doc(uid);
    const propRef = db.collection('properties').doc(propertyId);
    const offerRef = offerId && isValidSimpleId(offerId) ? db.collection('offers').doc(offerId) : null;
    const treasuryRef = db.collection('state').doc('treasury');

    const result = await db.runTransaction(async (tx) => {
      const [charDoc, propDoc, offerDoc, treasuryDoc] = await Promise.all([
        tx.get(charRef),
        tx.get(propRef),
        offerRef ? tx.get(offerRef) : Promise.resolve(null),
        tx.get(treasuryRef),
      ]);

      if (!charDoc.exists || !propDoc.exists) {
        throw new HttpsError('not-found', 'Karakter atau properti tidak ditemukan.');
      }

      const charData = charDoc.data()!;
      const prop = propDoc.data()!;

      if (prop.ownerId === uid) {
        throw new HttpsError('failed-precondition', 'Properti ini sudah menjadi milikmu.');
      }
      if (prop.activeLeaseId) {
        throw new HttpsError('failed-precondition', 'Properti sedang terikat kontrak sewa aktif.');
      }

      const listingId = typeof prop.activeListingId === 'string' ? prop.activeListingId : null;
      const listingRef = listingId ? db.collection('property_listings').doc(listingId) : null;
      const sellerRef =
        prop.ownerType === 'player' ? db.collection('characters').doc(String(prop.ownerId)) : null;

      const [listingDoc, sellerDoc] = await Promise.all([
        listingRef ? tx.get(listingRef) : Promise.resolve(null),
        sellerRef ? tx.get(sellerRef) : Promise.resolve(null),
      ]);

      let price = 0;
      if (offerDoc?.exists) {
        const off = offerDoc.data()!;
        if (
          off.buyerId !== uid ||
          off.propertyId !== propertyId ||
          off.kind !== 'sale' ||
          off.status !== 'accepted'
        ) {
          throw new HttpsError('failed-precondition', 'Penawaran beli belum disetujui atau tidak valid.');
        }
        if (nowMs > Number(off.expiresAtMs || 0)) {
          throw new HttpsError('failed-precondition', 'Penawaran sudah kedaluwarsa.');
        }
        price = Number(off.amount);
      } else {
        if (!listingDoc?.exists || listingDoc.data()?.status !== 'active' || listingDoc.data()?.kind !== 'sale') {
          throw new HttpsError('failed-precondition', 'Properti ini sedang tidak dijual.');
        }
        price = Number(listingDoc.data()!.price);
      }

      const ls = housingConfig.leaseSettings;
      const transferTax = Math.round(price * ls.saleTransferTaxRate);
      const totalCost = price + transferTax;
      const money = Number(charData.money || 0);

      if (money < totalCost) {
        throw new HttpsError(
          'failed-precondition',
          `Saldo kurang! Butuh Rp ${totalCost.toLocaleString('id-ID')} (termasuk bea balik nama 2,5%).`
        );
      }

      const nextMoney = money - totalCost;
      const condition = computeLazyPropertyCondition(
        Number(prop.condition ?? 80),
        Number(prop.lastConditionDecayAtMs ?? nowMs),
        nowMs
      );
      const certificateId = `SHM_${propertyId}_${nowMs}`;

      if (sellerDoc?.exists) {
        const sellerNextMoney = Number(sellerDoc.data()!.money || 0) + price;
        tx.update(sellerRef!, { money: sellerNextMoney, updatedAt: now });
        appendTransaction(tx, db, String(prop.ownerId), {
          type: 'income',
          category: 'jual_properti',
          amount: price,
          balanceAfter: sellerNextMoney,
          description: `Penjualan ${String(prop.name)} ke ${String(charData.name)}`,
          nowMs,
        });
      }

      tx.update(propRef, {
        ownerId: uid,
        ownerType: 'player',
        ownerName: String(charData.name),
        activeListingId: null,
        mortgageInfo: null,
        certificateId,
        condition,
        lastConditionDecayAtMs: nowMs,
        lastTaxAtMs: nowMs,
        updatedAtMs: nowMs,
      });

      if (listingDoc?.exists) {
        tx.update(listingRef!, { status: 'closed' });
      }
      if (offerDoc?.exists) {
        tx.update(offerRef!, { status: 'completed' });
      }

      tx.set(buildMemberAccessRef(db, propertyId, uid), {
        uid,
        propertyId,
        role: 'owner',
        grantedAtMs: nowMs,
      });

      const nextHomeId = charData.currentHomeId || propertyId;
      tx.update(charRef, {
        money: nextMoney,
        currentHomeId: nextHomeId,
        homeless: false,
        reputation: Math.min(100, Number(charData.reputation ?? 60) + 5),
        updatedAt: now,
      });

      appendTransaction(tx, db, uid, {
        type: 'expense',
        category: 'beli_properti',
        amount: totalCost,
        balanceAfter: nextMoney,
        description: `Beli tunai ${String(prop.name)} (${certificateId})`,
        nowMs,
      });

      if (transferTax > 0) {
        applyTreasuryCredit(tx, db, treasuryDoc, transferTax, 'property', nowMs);
        appendLedger(tx, db, {
          from: uid,
          to: 'system:treasury',
          amount: transferTax,
          taxAmount: transferTax,
          reason: 'property_sale_transfer_tax',
          refId: propertyId,
          nowMs,
        });
      }

      return {
        propertyId,
        certificateId,
        money: nextMoney,
        totalCost,
        transferTax,
      };
    });

    return { ok: true, ...result };
  }
);

export const sleepAtHome = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const data = request.data as {
      action?: unknown;
      locationType?: unknown;
      propertyId?: unknown;
      spotId?: unknown;
      earlyCancel?: unknown;
    };

    const action = data?.action === 'wake' ? 'wake' : 'start';
    const rawLocationType = data?.locationType === undefined ? 'home' : data.locationType;
    const propertyId = typeof data?.propertyId === 'string' ? data.propertyId.trim() : '';
    const spotId = typeof data?.spotId === 'string' ? data.spotId.trim() : '';
    const earlyCancel = Boolean(data?.earlyCancel);

    const nowMs = Date.now();
    const now = Timestamp.fromMillis(nowMs);
    const charRef = db.collection('characters').doc(uid);
    const statsRef = db.collection('character_stats').doc(uid);
    const configRef = db.collection('config').doc('game');
    const sentRef = db.collection('sentences').doc(uid);

    const charPre = await charRef.get();
    if (!charPre.exists) throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
    const charPreData = charPre.data()!;

    if (action === 'start') {
      if (
        rawLocationType !== 'home' &&
        rawLocationType !== 'shelter' &&
        rawLocationType !== 'emperan'
      ) {
        throw new HttpsError(
          'invalid-argument',
          'Tipe lokasi tidur tidak valid. Hanya rumah/kos sewa sah, penampungan, atau emperan.'
        );
      }
      const locationType = rawLocationType;

      if (charPreData.activeSleep) {
        throw new HttpsError('failed-precondition', 'Kamu sudah sedang tidur.');
      }
      if (charPreData.activeTrip && nowMs < Number(charPreData.activeTrip.arrivesAtMs || 0)) {
        throw new HttpsError('failed-precondition', 'Tidak bisa tidur saat di kereta.');
      }
      if (charPreData.activeShift) {
        throw new HttpsError('failed-precondition', 'Tidak bisa tidur saat sedang menjalankan shift kerja.');
      }
      if (charPreData.sentence?.active) {
        throw new HttpsError('failed-precondition', 'Tidak bisa tidur bebas saat sedang menjalani masa tahanan.');
      }
      if (typeof charPreData.drivingVehicleId === 'string' && charPreData.drivingVehicleId.trim().length > 0) {
        throw new HttpsError('failed-precondition', 'Turun dari kendaraan terlebih dahulu sebelum tidur.');
      }

      const hs = housingConfig.homelessSettings;
      const targetPropId = propertyId || String(charPreData.currentHomeId || '');
      const propRef =
        locationType === 'home' && isValidSimpleId(targetPropId)
          ? db.collection('properties').doc(targetPropId)
          : null;
      const accessRef =
        locationType === 'home' && isValidSimpleId(targetPropId)
          ? buildMemberAccessRef(db, targetPropId, uid)
          : null;

      let matchedLocPos = { x: Number(charPreData.lastPosition?.x ?? 0), z: Number(charPreData.lastPosition?.z ?? 0) };
      let matchedSpotId = spotId;

      if (locationType === 'home') {
        if (!propRef) {
          throw new HttpsError('failed-precondition', 'Kamu belum memiliki hunian.');
        }
        const propPre = await propRef.get();
        if (!propPre.exists) {
          throw new HttpsError('failed-precondition', 'Kamu belum memiliki hunian.');
        }
        const propTarget = buildDynamicPropertyTarget(propPre.id, propPre.data()!);
        const match = await assertNearLocation(
          rtdb,
          uid,
          charPreData,
          [],
          0,
          [propTarget],
          `Mendekatlah ke ${propTarget.label} untuk tidur.`
        );
        matchedLocPos = match.pos;
      } else if (locationType === 'shelter') {
        const match = await assertNearLocation(
          rtdb,
          uid,
          charPreData,
          ['penampungan', 'kecamatan_rancaekek', 'masjid_raya_bandung', 'pos_terpadu_nagreg'],
          0,
          [],
          `Mendekatlah ke ${hs.shelter.label} atau Pos Layanan Kota.`
        );
        matchedLocPos = match.pos;
        matchedSpotId = match.locationId;
      } else {
        const emperanIds = spotId
          ? [spotId]
          : [
              ...hs.emperanSpots.map((s) => s.id),
              'emperan_bandung',
              'emperan_rancaekek',
              'emperan_nagreg',
            ];
        const match = await assertNearLocation(
          rtdb,
          uid,
          charPreData,
          emperanIds,
          0,
          [],
          'Mendekatlah ke emperan ruko/stasiun.'
        );
        matchedLocPos = match.pos;
        matchedSpotId = match.locationId;
      }

      const result = await db.runTransaction(async (tx) => {
        const [charDoc, statsDoc, configDoc, sentDoc, propDoc, accessDoc] = await Promise.all([
          tx.get(charRef),
          tx.get(statsRef),
          tx.get(configRef),
          tx.get(sentRef),
          propRef ? tx.get(propRef) : Promise.resolve(null),
          accessRef ? tx.get(accessRef) : Promise.resolve(null),
        ]);
        if (!charDoc.exists || !statsDoc.exists) {
          throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
        }
        const charData = charDoc.data()!;
        const statsData = statsDoc.data()!;
        const propData = propDoc?.exists ? propDoc.data()! : null;
        const activeLeaseId =
          locationType === 'home' && propData && typeof propData.activeLeaseId === 'string'
            ? propData.activeLeaseId
            : '';
        const leaseDoc = activeLeaseId
          ? await tx.get(db.collection('leases').doc(activeLeaseId))
          : null;

        const rates = resolveEffectiveDecayRates(configDoc.exists ? configDoc.data() : null);
        const dayDurationMs = Number(configDoc.data()?.dayDurationMs ?? GAME_DAY_DURATION_MS);
        const epochMs = Number(configDoc.data()?.epochMs ?? GAME_EPOCH_MS);
        const protectLegacyFaint = typeof charData.policyVersion !== 'number';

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
          { isHomeless: Boolean(charData.homeless), protectLegacyFaint }
        );

        const sentData = sentDoc.exists ? sentDoc.data()! : null;
        const sentenceServingUntilMs =
          sentData && sentData.status === 'serving' ? Number(sentData.endAtMs || 0) : null;
        const lastSleepTs = statsData.lastSleepAt as Timestamp | undefined;
        const lastSleepAtMs =
          typeof charData.lastSleepAtMs === 'number'
            ? charData.lastSleepAtMs
            : lastSleepTs instanceof Timestamp
              ? lastSleepTs.toMillis()
              : null;

        const precheck = validateSleepStartPreconditions({
          locationType,
          currentZone: charData.currentZone,
          activeTrip: charData.activeTrip as { arrivesAtMs?: number } | null | undefined,
          activeShift: charData.activeShift,
          sentence: charData.sentence as { active?: boolean } | null | undefined,
          sentenceServingUntilMs,
          drivingVehicleId: charData.drivingVehicleId,
          activeSleep: charData.activeSleep,
          currentStats,
          lastSleepAtMs,
          sleepDayIndex: typeof charData.sleepDayIndex === 'number' ? charData.sleepDayIndex : null,
          sleepCountToday: typeof charData.sleepCountToday === 'number' ? charData.sleepCountToday : 0,
          nowMs,
          gameTimeOffsetMs: Number(charData.gameTimeOffsetMs || 0),
          dayDurationMs,
          epochMs,
          housingCfg: housingConfig,
        });

        if (!precheck.ok) {
          throw new HttpsError(precheck.code, precheck.message);
        }

        const living = housingConfig.livingAndSleep;
        let durationSec = living.sleepDurationSec;
        let label = 'Rumah';
        let nextMoney = Number(charData.money || 0);
        let sleepPropId: string | null = null;
        let sleepSpotCoords = { x: matchedLocPos.x, y: 1, z: matchedLocPos.z };

        if (locationType === 'home') {
          const accessCheck = validateHomeSleepAccess({
            uid,
            propData: propData as Record<string, unknown> | null,
            accessData: accessDoc?.exists ? (accessDoc.data() as Record<string, unknown>) : null,
            leaseData: leaseDoc?.exists ? (leaseDoc.data() as Record<string, unknown>) : null,
            nowMs,
          });
          if (!accessCheck.ok) {
            throw new HttpsError('permission-denied', accessCheck.message);
          }
          const pp = propData!.position as { x: number; z: number };
          label = String(propData!.name);
          sleepPropId = propData!.id as string;
          sleepSpotCoords = { x: pp.x, y: 1, z: pp.z };
        } else if (locationType === 'shelter') {
          const sh = hs.shelter;
          const gameHour = precheck.gameHour;
          if (!isShelterOpenAtHour(gameHour)) {
            throw new HttpsError(
              'failed-precondition',
              `Penampungan hanya buka malam hari (${sh.openStartHour}:00–0${sh.openEndHour}:00).`
            );
          }
          const fee = nextMoney >= sh.fee ? sh.fee : 0;
          if (fee > 0) {
            nextMoney -= fee;
            appendTransaction(tx, db, uid, {
              type: 'expense',
              category: 'penampungan',
              amount: fee,
              balanceAfter: nextMoney,
              description: 'Menginap di Penampungan Sosial Cicalengka',
              nowMs,
            });
          }
          durationSec = sh.sleepDurationSec;
          label =
            matchedSpotId === 'kecamatan_rancaekek'
              ? 'Balai Singgah Kecamatan Rancaekek'
              : matchedSpotId === 'masjid_raya_bandung'
                ? 'Serambi Penampungan Masjid Raya Bandung'
                : matchedSpotId === 'pos_terpadu_nagreg'
                  ? 'Pos Singgah Terpadu Nagreg'
                  : sh.label;
          sleepSpotCoords = { x: matchedLocPos.x, y: 1, z: matchedLocPos.z };
        } else {
          const spot = hs.emperanSpots.find((s) => s.id === matchedSpotId);
          durationSec = hs.emperanSleepDurationSec;
          label =
            spot?.label ??
            (matchedSpotId === 'emperan_bandung'
              ? 'Bangku Emperan Stasiun Bandung'
              : matchedSpotId === 'emperan_rancaekek'
                ? 'Bangku Emperan Stasiun Rancaekek'
                : matchedSpotId === 'emperan_nagreg'
                  ? 'Bangku Emperan Stasiun Nagreg'
                  : 'Emperan Stasiun');
          sleepSpotCoords = spot
            ? { x: spot.x, y: 1, z: spot.z }
            : { x: matchedLocPos.x, y: 1, z: matchedLocPos.z };
        }

        const prevOffsetMs = Number(charData.gameTimeOffsetMs || 0);
        const sleepId = `sleep_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
        const activeSleep: ActiveSleepRecord = {
          sleepId,
          locationType,
          propertyId: sleepPropId,
          label,
          startedAtMs: nowMs,
          startedWorldMs: nowMs + prevOffsetMs,
          completesAtMs: nowMs + durationSec * 1000,
        };

        const prevDay = typeof charData.sleepDayIndex === 'number' ? charData.sleepDayIndex : -1;
        const nextCountToday =
          prevDay === precheck.gameDayIndex ? Number(charData.sleepCountToday || 0) + 1 : 1;

        tx.update(charRef, {
          money: nextMoney,
          activeSleep,
          sleepDayIndex: precheck.gameDayIndex,
          sleepCountToday: nextCountToday,
          lastSleepLocation: {
            zone: String(charData.currentZone || 'cicalengka'),
            propertyId: sleepPropId,
            ...sleepSpotCoords,
          },
          updatedAt: now,
        });

        return { activeSleep, money: nextMoney };
      });

      return { ok: true, ...result };
    }

    // action === 'wake'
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
      const activeSleep = charData.activeSleep as ActiveSleepRecord | undefined;

      if (!activeSleep) {
        throw new HttpsError('failed-precondition', 'Sedang tidak tidur.');
      }

      if (activeSleep.sleepId && charData.lastAppliedSleepId === activeSleep.sleepId) {
        tx.update(charRef, { activeSleep: null, updatedAt: now });
        return {
          alreadyApplied: true,
          fainted: false,
          stats: {
            hunger: Number(statsData.hunger),
            thirst: Number(statsData.thirst),
            energy: Number(statsData.energy),
            health: Number(statsData.health ?? charData.health ?? 100),
            hygiene: Number(statsData.hygiene ?? charData.hygiene ?? 100),
            mood: Number(statsData.mood ?? charData.mood ?? 80),
          },
        };
      }

      const propDoc =
        activeSleep.locationType === 'home' && activeSleep.propertyId
          ? await tx.get(db.collection('properties').doc(activeSleep.propertyId))
          : null;

      const rates = resolveEffectiveDecayRates(configDoc.exists ? configDoc.data() : null);
      const dayDurationMs = Number(configDoc.data()?.dayDurationMs ?? GAME_DAY_DURATION_MS);
      const rules = resolveSleepRules(housingConfig);
      const protectLegacyFaint = typeof charData.policyVersion !== 'number';

      const rawStatsSnapshot = {
        hunger: Number(statsData.hunger),
        thirst: Number(statsData.thirst),
        energy: Number(statsData.energy),
        health: typeof statsData.health === 'number' ? statsData.health : Number(charData.health ?? 100),
        hygiene: typeof statsData.hygiene === 'number' ? statsData.hygiene : Number(charData.hygiene ?? 100),
        mood: typeof statsData.mood === 'number' ? statsData.mood : Number(charData.mood ?? 80),
        lastCalculatedAtMs: (statsData.lastCalculatedAt as Timestamp).toMillis(),
        policyVersion: typeof charData.policyVersion === 'number' ? charData.policyVersion : undefined,
      };

      const isHomeless = Boolean(charData.homeless);
      const notFinishedYet = nowMs < Number(activeSleep.completesAtMs) - rules.wakeSkewToleranceMs;

      if (notFinishedYet) {
        if (!earlyCancel) {
          throw new HttpsError(
            'failed-precondition',
            'Belum waktunya bangun! Tunggu hingga durasi tidur selesai atau pilih Bangun Awal.'
          );
        }

        const currentStats = calculateLazyStats(rawStatsSnapshot, nowMs, rates, {
          isHomeless,
          protectLegacyFaint,
        });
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
          tx.update(statsRef, {
            ...faintCheck.stats,
            policyVersion: EFFECTIVE_POLICY_VERSION,
            lastCalculatedAt: now,
          });
          return { fainted: true, cancelledEarly: true, stats: faintCheck.stats };
        }

        tx.update(charRef, {
          activeSleep: null,
          lastAppliedSleepId: activeSleep.sleepId ?? `cancel_${activeSleep.startedAtMs}`,
          lastSleepAtMs: nowMs,
          health: currentStats.health,
          hygiene: currentStats.hygiene,
          mood: currentStats.mood,
          policyVersion: EFFECTIVE_POLICY_VERSION,
          statsUpdatedAt: now,
          updatedAt: now,
        });
        tx.update(statsRef, {
          hunger: currentStats.hunger,
          thirst: currentStats.thirst,
          energy: currentStats.energy,
          health: currentStats.health,
          hygiene: currentStats.hygiene,
          mood: currentStats.mood,
          policyVersion: EFFECTIVE_POLICY_VERSION,
          lastCalculatedAt: now,
          lastSleepAt: now,
        });

        return {
          fainted: false,
          cancelledEarly: true,
          stats: {
            hunger: currentStats.hunger,
            thirst: currentStats.thirst,
            energy: currentStats.energy,
            health: currentStats.health,
            hygiene: currentStats.hygiene,
            mood: currentStats.mood,
          },
        };
      }

      let homeRecovery: { energyMultiplier: number; moodBonus: number } | undefined;
      if (activeSleep.locationType === 'home') {
        const prop = propDoc?.exists ? propDoc.data()! : null;
        homeRecovery = prop
          ? computeHomeRecoveryValues({
              type: String(prop.type),
              condition: Number(prop.condition ?? 80),
              furniture: (prop.furniture ?? []) as PlacedFurnitureItem[],
            })
          : { energyMultiplier: housingConfig.livingAndSleep.homeRecoveryMultiplierBase, moodBonus: 0 };
      }

      const resolved = resolveCompletedSleepStats({
        activeSleep,
        rawStats: rawStatsSnapshot,
        nowMs,
        isHomeless,
        rates,
        dayDurationMs,
        moodDailyTracker: (charData.moodDailyTracker as MoodDailyTracker | undefined) ?? null,
        housingCfg: housingConfig,
        homeRecovery,
      });

      const faintCheck = applyFaintingOutcome(
        tx,
        db,
        uid,
        resolved.finalStats,
        Number(charData.money || 0),
        Number(charData.faintedCount || 0),
        nowMs
      );
      if (faintCheck.fainted) {
        if (activeSleep.sleepId) {
          tx.update(charRef, { lastAppliedSleepId: activeSleep.sleepId });
        }
        tx.update(statsRef, {
          ...faintCheck.stats,
          policyVersion: EFFECTIVE_POLICY_VERSION,
          lastCalculatedAt: now,
        });
        return { fainted: true, stats: faintCheck.stats, summary: resolved.summary };
      }

      const prevOffsetMs = Number(charData.gameTimeOffsetMs || 0);
      const realSleepDurationMs = Math.max(0, resolved.completedAtMs - activeSleep.startedAtMs);
      const timeAdvanceMs = computeSleepTimeAdvanceMs(
        resolved.summary.sleepGameHours,
        dayDurationMs,
        realSleepDurationMs
      );
      const nextGameTimeOffsetMs = prevOffsetMs + timeAdvanceMs;
      const startedWorldMs =
        typeof activeSleep.startedWorldMs === 'number'
          ? activeSleep.startedWorldMs
          : activeSleep.startedAtMs + prevOffsetMs;
      const completedWorldAtMs = resolved.completedAtMs + nextGameTimeOffsetMs;

      const sleepResult = {
        locationType: resolved.summary.locationType,
        sleepGameHours: resolved.summary.sleepGameHours,
        startedWorldMs,
        completedWorldAtMs,
        before: resolved.summary.before,
        after: resolved.summary.after,
        deltas: resolved.summary.deltas,
        label: activeSleep.label,
        completedAtMs: resolved.completedAtMs,
      };

      tx.update(charRef, {
        activeSleep: null,
        lastAppliedSleepId: activeSleep.sleepId ?? `wake_${activeSleep.startedAtMs}`,
        lastSleepAtMs: nowMs,
        lastSleepResult: sleepResult,
        gameTimeOffsetMs: nextGameTimeOffsetMs,
        ...(resolved.summary.moodDailyTracker
          ? { moodDailyTracker: resolved.summary.moodDailyTracker }
          : {}),
        health: resolved.finalStats.health,
        hygiene: resolved.finalStats.hygiene,
        mood: resolved.finalStats.mood,
        policyVersion: EFFECTIVE_POLICY_VERSION,
        statsUpdatedAt: now,
        updatedAt: now,
      });

      tx.update(statsRef, {
        hunger: resolved.finalStats.hunger,
        thirst: resolved.finalStats.thirst,
        energy: resolved.finalStats.energy,
        health: resolved.finalStats.health,
        hygiene: resolved.finalStats.hygiene,
        mood: resolved.finalStats.mood,
        policyVersion: EFFECTIVE_POLICY_VERSION,
        lastCalculatedAt: now,
        lastSleepAt: now,
      });

      return {
        fainted: false,
        stats: {
          hunger: resolved.finalStats.hunger,
          thirst: resolved.finalStats.thirst,
          energy: resolved.finalStats.energy,
          health: resolved.finalStats.health,
          hygiene: resolved.finalStats.hygiene,
          mood: resolved.finalStats.mood,
        },
        summary: sleepResult,
      };
    });

    return { ok: true, ...result };
  }
);

export const batheAtHome = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const data = request.data as { propertyId?: unknown };
    const propertyId = typeof data?.propertyId === 'string' ? data.propertyId.trim() : '';

    const nowMs = Date.now();
    const now = Timestamp.fromMillis(nowMs);
    const charRef = db.collection('characters').doc(uid);
    const statsRef = db.collection('character_stats').doc(uid);
    const configRef = db.collection('config').doc('game');

    const charPre = await charRef.get();
    if (!charPre.exists) throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
    const targetPropId = propertyId || String(charPre.data()!.currentHomeId || '');
    if (!isValidSimpleId(targetPropId)) {
      throw new HttpsError('failed-precondition', 'Kamu belum punya hunian untuk mandi di rumah.');
    }

    const propRef = db.collection('properties').doc(targetPropId);
    const accessRef = buildMemberAccessRef(db, targetPropId, uid);

    const result = await db.runTransaction(async (tx) => {
      const [charDoc, statsDoc, configDoc, propDoc, accessDoc] = await Promise.all([
        tx.get(charRef),
        tx.get(statsRef),
        tx.get(configRef),
        tx.get(propRef),
        tx.get(accessRef),
      ]);
      if (!charDoc.exists || !statsDoc.exists || !propDoc.exists) {
        throw new HttpsError('not-found', 'Data hunian tidak ditemukan.');
      }

      const charData = charDoc.data()!;
      const statsData = statsDoc.data()!;
      const prop = propDoc.data()!;

      const hasAccess =
        prop.ownerId === uid ||
        (accessDoc.exists &&
          (!accessDoc.data()?.expiresAtMs || nowMs <= Number(accessDoc.data()!.expiresAtMs)));
      if (!hasAccess) {
        throw new HttpsError('permission-denied', 'Tidak ada izin akses hunian ini.');
      }

      const living = housingConfig.livingAndSleep;
      const lastBathAt = statsData.lastBathAt as Timestamp | undefined;
      const cooldownMs = living.homeBathCooldownSec * 1000;
      if (lastBathAt && nowMs - lastBathAt.toMillis() < cooldownMs) {
        const wait = Math.ceil((cooldownMs - (nowMs - lastBathAt.toMillis())) / 1000);
        throw new HttpsError('resource-exhausted', `Baru saja mandi, tunggu ${wait} detik lagi.`);
      }

      const rates = resolveEffectiveDecayRates(configDoc.exists ? configDoc.data() : null);
      const dayDurationMs = Number(configDoc.data()?.dayDurationMs ?? GAME_DAY_DURATION_MS);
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
        { isHomeless: Boolean(charData.homeless), protectLegacyFaint }
      );

      const nextHygiene = Math.min(100, currentStats.hygiene + living.homeBathHygieneRestore);
      const moodRes = applyCappedMoodGain({
        currentMood: currentStats.mood,
        tracker: (charData.moodDailyTracker as MoodDailyTracker | undefined) ?? null,
        category: 'bath',
        rawGain: living.homeBathMoodRestore,
        nowMs,
        dayDurationMs,
      });
      const nextMood = moodRes.nextMood;

      tx.update(charRef, {
        health: currentStats.health,
        hygiene: nextHygiene,
        mood: nextMood,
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

      return { hygiene: nextHygiene, mood: nextMood };
    });

    return { ok: true, ...result };
  }
);

export const eatFromInventory = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const data = request.data as { itemId?: unknown; propertyId?: unknown };
    const itemId = typeof data?.itemId === 'string' ? data.itemId.trim() : '';
    const propertyId = typeof data?.propertyId === 'string' ? data.propertyId.trim() : '';

    if (!isValidSimpleId(itemId)) {
      throw new HttpsError('invalid-argument', 'ID makanan tidak valid.');
    }

    const nowMs = Date.now();
    const now = Timestamp.fromMillis(nowMs);
    const charRef = db.collection('characters').doc(uid);
    const statsRef = db.collection('character_stats').doc(uid);
    const configRef = db.collection('config').doc('game');
    const invRef = charRef.collection('inventory').doc(itemId);
    const legacyRef = db.collection('items').doc(`${uid}_${itemId}`);
    const menuRef = db.collection('shop_menu').doc(itemId);

    const result = await db.runTransaction(async (tx) => {
      const [charDoc, statsDoc, configDoc, invDoc, legacyDoc, menuDoc] = await Promise.all([
        tx.get(charRef),
        tx.get(statsRef),
        tx.get(configRef),
        tx.get(invRef),
        tx.get(legacyRef),
        tx.get(menuRef),
      ]);

      if (!charDoc.exists || !statsDoc.exists) {
        throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
      }

      const charData = charDoc.data()!;
      const statsData = statsDoc.data()!;
      const usePropId = propertyId || String(charData.currentHomeId || '');
      const propDoc =
        isValidSimpleId(usePropId) ? await tx.get(db.collection('properties').doc(usePropId)) : null;

      const invQty = invDoc.exists ? Number(invDoc.data()?.quantity || 0) : 0;
      const legacyQty = legacyDoc.exists ? Number(legacyDoc.data()?.quantity || 0) : 0;
      if (invQty <= 0 && legacyQty <= 0) {
        throw new HttpsError('failed-precondition', 'Stok makanan ini habis di penyimpanan.');
      }

      const menuData = menuDoc.exists ? menuDoc.data()! : null;
      const baseHunger = Number(menuData?.hungerRestore ?? 30);
      const baseThirst = Number(menuData?.thirstRestore ?? 10);
      const baseEnergy = Number(menuData?.energyRestore ?? 8);

      const prop = propDoc?.exists ? propDoc.data()! : null;
      const foodBonus = prop
        ? computeHomeRecoveryProfile({
            type: String(prop.type),
            condition: Number(prop.condition ?? 80),
            furniture: (prop.furniture ?? []) as PlacedFurnitureItem[],
          }).foodBonus
        : 0;

      const rates = resolveEffectiveDecayRates(configDoc.exists ? configDoc.data() : null);
      const dayDurationMs = Number(configDoc.data()?.dayDurationMs ?? GAME_DAY_DURATION_MS);
      const protectLegacyFaint = typeof charData.policyVersion !== 'number';
      const mult = 1 + foodBonus;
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
        { isHomeless: Boolean(charData.homeless), protectLegacyFaint }
      );

      if (invQty > 0) {
        if (invQty <= 1) tx.delete(invRef);
        else tx.update(invRef, { quantity: invQty - 1, updatedAtMs: nowMs });
      } else {
        if (legacyQty <= 1) tx.delete(legacyRef);
        else tx.update(legacyRef, { quantity: legacyQty - 1, updatedAt: now });
      }

      const nextHunger = Math.min(100, currentStats.hunger + Math.round(baseHunger * mult));
      const nextThirst = Math.min(100, currentStats.thirst + Math.round(baseThirst * mult));
      const nextEnergy = Math.min(100, currentStats.energy + Math.round(baseEnergy * mult));
      const moodRes = applyCappedMoodGain({
        currentMood: currentStats.mood,
        tracker: (charData.moodDailyTracker as MoodDailyTracker | undefined) ?? null,
        category: 'food',
        nowMs,
        dayDurationMs,
      });
      const nextMood = moodRes.nextMood;

      tx.update(charRef, {
        mood: nextMood,
        moodDailyTracker: moodRes.tracker,
        policyVersion: EFFECTIVE_POLICY_VERSION,
        statsUpdatedAt: now,
        updatedAt: now,
      });
      tx.update(statsRef, {
        hunger: nextHunger,
        thirst: nextThirst,
        energy: nextEnergy,
        health: currentStats.health,
        hygiene: currentStats.hygiene,
        mood: nextMood,
        policyVersion: EFFECTIVE_POLICY_VERSION,
        lastCalculatedAt: now,
      });

      return {
        stats: {
          hunger: nextHunger,
          thirst: nextThirst,
          energy: nextEnergy,
          health: currentStats.health,
          hygiene: currentStats.hygiene,
          mood: nextMood,
        },
      };
    });

    return { ok: true, ...result };
  }
);

export const setHomePreferences = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const data = request.data as { respawnAtHome?: unknown };
    const respawnAtHome = Boolean(data?.respawnAtHome);

    await db.collection('characters').doc(uid).update({
      respawnAtHome,
      updatedAt: Timestamp.now(),
    });

    return { ok: true, respawnAtHome };
  }
);
