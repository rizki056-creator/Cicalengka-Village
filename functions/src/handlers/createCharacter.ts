import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db, ENFORCE_APP_CHECK, FUNCTIONS_REGION } from '../helpers/firebase';
import { requireGoogleAuth } from '../helpers/authGuard';
import {
  bankConfig,
  DEFAULT_SKILLS,
  economyConfig,
  ensurePhase2Configs,
  productsConfig,
} from '../helpers/phase2';
import { EFFECTIVE_POLICY_VERSION } from '../helpers/vitals';
import { validateUsernameFormat } from '../helpers/social';
import { containsProfanity } from '../helpers/profanity';
import {
  isValidCharacterName,
  isValidHexColor,
  STATION_SPAWN,
} from '../helpers/validation';
import { seedInitialProperties } from '../scripts/seedProperties';

async function ensureWorldSeedData() {
  await ensurePhase2Configs();

  const [menuSnap, econDoc] = await Promise.all([
    db.collection('shop_menu').limit(1).get(),
    db.collection('config').doc('economy').get(),
  ]);
  const storedPolicy = econDoc.exists ? Number(econDoc.data()?.policyVersion || 0) : 0;
  if (menuSnap.empty || storedPolicy < EFFECTIVE_POLICY_VERSION) {
    const batch = db.batch();
    for (const item of economyConfig.shopMenu) {
      batch.set(db.collection('shop_menu').doc(item.id), item, { merge: true });
    }
    await batch.commit();
  }

  const propSnap = await db.collection('properties').limit(1).get();
  if (propSnap.empty) {
    await seedInitialProperties();
  }

  const nowMs = Date.now();
  const marketSnap = await db.collection('market_stats').limit(1).get();
  if (marketSnap.empty) {
    const batch = db.batch();
    for (const p of productsConfig.products) {
      batch.set(db.collection('market_stats').doc(p.id), {
        itemId: p.id,
        name: p.name,
        category: p.category,
        basePrice: p.basePrice,
        currentPrice: p.suggestedRetail,
        wholesalePrice: p.wholesalePrice,
        supply: 100,
        demand: 100,
        pendingSupplyDelta: 0,
        pendingDemandDelta: 0,
        eventMultiplier: 1.0,
        updatedAtMs: nowMs,
      });
    }
    for (const s of productsConfig.suppliers) {
      batch.set(db.collection('suppliers').doc(s.id), s);
    }
    await batch.commit();
  }

  const treasuryRef = db.collection('state').doc('treasury');
  const treasurySnap = await treasuryRef.get();
  if (!treasurySnap.exists) {
    await treasuryRef.set({
      balance: 2_500_000,
      totalTaxCollected: 0,
      incomeTaxTotal: 0,
      businessTaxTotal: 0,
      propertyTaxTotal: 0,
      marketFeeTotal: 0,
      auctionFeeTotal: 0,
      inflationIndex: 1.0,
      activeEventId: 'normal',
      activeEventLabel: 'Ekonomi Cicalengka Stabil',
      activeEventUntilMs: nowMs + 7_200_000,
      estimatedMoneySupply: 0,
      avgMarketPriceIndex: 1.0,
      updatedAtMs: nowMs,
    });
  }
}

export const createCharacter = onCall(
  { region: FUNCTIONS_REGION, cors: true, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    const { uid } = requireGoogleAuth(request);
    const data = request.data as Record<string, unknown>;

    if (!isValidCharacterName(data.name)) {
      throw new HttpsError(
        'invalid-argument',
        'Nama karakter harus 3–20 karakter (huruf, angka, spasi, _, ., -).'
      );
    }
    const cleanName = data.name.trim();
    if (containsProfanity(cleanName.replace(/[._-]/g, ' '))) {
      throw new HttpsError(
        'invalid-argument',
        'Nama karakter mengandung kata kotor atau tidak pantas.'
      );
    }
    const nameLower = cleanName.toLowerCase();

    let claimedUsername: string | null = null;
    if (typeof data.username === 'string' && data.username.trim().length > 0) {
      const vUname = validateUsernameFormat(data.username);
      if (!vUname.ok) {
        throw new HttpsError('invalid-argument', vUname.error);
      }
      claimedUsername = vUname.username;
    }

    const gender = data.gender;
    if (gender !== 'laki-laki' && gender !== 'perempuan') {
      throw new HttpsError('invalid-argument', 'Jenis kelamin tidak valid.');
    }

    if (
      !isValidHexColor(data.skinColor) ||
      !isValidHexColor(data.hairColor) ||
      !isValidHexColor(data.shirtColor) ||
      !isValidHexColor(data.pantsColor)
    ) {
      throw new HttpsError('invalid-argument', 'Format warna karakter harus hex (#RRGGBB).');
    }

    await ensureWorldSeedData();

    const charRef = db.collection('characters').doc(uid);
    const nameLockRef = db.collection('character_names').doc(nameLower);
    const usernameLockRef = claimedUsername ? db.collection('usernames').doc(claimedUsername) : null;
    const statsRef = db.collection('character_stats').doc(uid);

    const now = Timestamp.now();
    const nowMs = now.toMillis();

    await db.runTransaction(async (tx) => {
      const [charDoc, nameDoc, unameDoc] = await Promise.all([
        tx.get(charRef),
        tx.get(nameLockRef),
        usernameLockRef ? tx.get(usernameLockRef) : Promise.resolve(null),
      ]);

      if (charDoc.exists) {
        throw new HttpsError('already-exists', 'Akun ini sudah memiliki karakter.');
      }
      if (nameDoc.exists) {
        throw new HttpsError('already-exists', 'Nama karakter sudah dipakai pemain lain.');
      }
      if (unameDoc && unameDoc.exists) {
        throw new HttpsError('already-exists', `Username @${claimedUsername} sudah dipakai pemain lain.`);
      }

      tx.set(nameLockRef, {
        uid,
        name: cleanName,
        createdAt: now,
      });

      if (usernameLockRef && claimedUsername) {
        tx.set(usernameLockRef, {
          username: claimedUsername,
          uid,
          characterName: cleanName,
          updatedAtMs: nowMs,
        });
      }

      const startingMoney = Number(economyConfig.startingMoney ?? 100_000);

      tx.set(charRef, {
        uid,
        name: cleanName,
        nameLower,
        ...(claimedUsername ? { username: claimedUsername, usernameUpdatedAtMs: nowMs } : {}),
        gender,
        skinColor: data.skinColor,
        hairColor: data.hairColor,
        shirtColor: data.shirtColor,
        pantsColor: data.pantsColor,
        money: startingMoney,
        health: 100,
        hygiene: 100,
        mood: 80,
        policyVersion: EFFECTIVE_POLICY_VERSION,
        statsUpdatedAt: now,
        currentZone: 'cicalengka',
        skills: DEFAULT_SKILLS,
        currentJob: null,
        activeShift: null,
        activeTrip: null,
        activeClinic: null,
        activeCourse: null,
        faintedCount: 0,
        lastBillPeriod: 0,
        currentHomeId: null,
        activeLeaseId: null,
        homeless: true,
        reputation: 60,
        starterHousingClaimed: false,
        activeSleep: null,
        lastSleepLocation: null,
        gameTimeOffsetMs: 0,
        respawnAtHome: false,
        bankAccount: null,
        creditScore: bankConfig.creditScore.defaultScore,
        businesses: [],
        lastPosition: STATION_SPAWN,
        createdAt: now,
        updatedAt: now,
      });

      tx.set(statsRef, {
        uid,
        hunger: 100,
        thirst: 100,
        energy: 100,
        health: 100,
        hygiene: 100,
        mood: 80,
        policyVersion: EFFECTIVE_POLICY_VERSION,
        lastCalculatedAt: now,
      });
    });

    return {
      ok: true,
      name: cleanName,
      money: Number(economyConfig.startingMoney ?? 100_000),
      spawn: STATION_SPAWN,
    };
  }
);
