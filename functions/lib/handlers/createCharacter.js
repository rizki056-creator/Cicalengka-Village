"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createCharacter = void 0;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const firebase_1 = require("../helpers/firebase");
const authGuard_1 = require("../helpers/authGuard");
const phase2_1 = require("../helpers/phase2");
const vitals_1 = require("../helpers/vitals");
const social_1 = require("../helpers/social");
const validation_1 = require("../helpers/validation");
const seedProperties_1 = require("../scripts/seedProperties");
async function ensureWorldSeedData() {
    await (0, phase2_1.ensurePhase2Configs)();
    const [menuSnap, econDoc] = await Promise.all([
        firebase_1.db.collection('shop_menu').limit(1).get(),
        firebase_1.db.collection('config').doc('economy').get(),
    ]);
    const storedPolicy = econDoc.exists ? Number(econDoc.data()?.policyVersion || 0) : 0;
    if (menuSnap.empty || storedPolicy < vitals_1.EFFECTIVE_POLICY_VERSION) {
        const batch = firebase_1.db.batch();
        for (const item of phase2_1.economyConfig.shopMenu) {
            batch.set(firebase_1.db.collection('shop_menu').doc(item.id), item, { merge: true });
        }
        await batch.commit();
    }
    const propSnap = await firebase_1.db.collection('properties').limit(1).get();
    if (propSnap.empty) {
        await (0, seedProperties_1.seedInitialProperties)();
    }
    const nowMs = Date.now();
    const marketSnap = await firebase_1.db.collection('market_stats').limit(1).get();
    if (marketSnap.empty) {
        const batch = firebase_1.db.batch();
        for (const p of phase2_1.productsConfig.products) {
            batch.set(firebase_1.db.collection('market_stats').doc(p.id), {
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
        for (const s of phase2_1.productsConfig.suppliers) {
            batch.set(firebase_1.db.collection('suppliers').doc(s.id), s);
        }
        await batch.commit();
    }
    const treasuryRef = firebase_1.db.collection('state').doc('treasury');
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
exports.createCharacter = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, cors: true, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    const { uid } = (0, authGuard_1.requireGoogleAuth)(request);
    const data = request.data;
    if (!(0, validation_1.isValidCharacterName)(data.name)) {
        throw new https_1.HttpsError('invalid-argument', 'Nama karakter harus 3–20 karakter (huruf, angka, spasi, _, ., -).');
    }
    const cleanName = data.name.trim();
    const nameLower = cleanName.toLowerCase();
    let claimedUsername = null;
    if (typeof data.username === 'string' && data.username.trim().length > 0) {
        const vUname = (0, social_1.validateUsernameFormat)(data.username);
        if (!vUname.ok) {
            throw new https_1.HttpsError('invalid-argument', vUname.error);
        }
        claimedUsername = vUname.username;
    }
    const gender = data.gender;
    if (gender !== 'laki-laki' && gender !== 'perempuan') {
        throw new https_1.HttpsError('invalid-argument', 'Jenis kelamin tidak valid.');
    }
    if (!(0, validation_1.isValidHexColor)(data.skinColor) ||
        !(0, validation_1.isValidHexColor)(data.hairColor) ||
        !(0, validation_1.isValidHexColor)(data.shirtColor) ||
        !(0, validation_1.isValidHexColor)(data.pantsColor)) {
        throw new https_1.HttpsError('invalid-argument', 'Format warna karakter harus hex (#RRGGBB).');
    }
    await ensureWorldSeedData();
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const nameLockRef = firebase_1.db.collection('character_names').doc(nameLower);
    const usernameLockRef = claimedUsername ? firebase_1.db.collection('usernames').doc(claimedUsername) : null;
    const statsRef = firebase_1.db.collection('character_stats').doc(uid);
    const now = firestore_1.Timestamp.now();
    const nowMs = now.toMillis();
    await firebase_1.db.runTransaction(async (tx) => {
        const [charDoc, nameDoc, unameDoc] = await Promise.all([
            tx.get(charRef),
            tx.get(nameLockRef),
            usernameLockRef ? tx.get(usernameLockRef) : Promise.resolve(null),
        ]);
        if (charDoc.exists) {
            throw new https_1.HttpsError('already-exists', 'Akun ini sudah memiliki karakter.');
        }
        if (nameDoc.exists) {
            throw new https_1.HttpsError('already-exists', 'Nama karakter sudah dipakai pemain lain.');
        }
        if (unameDoc && unameDoc.exists) {
            throw new https_1.HttpsError('already-exists', `Username @${claimedUsername} sudah dipakai pemain lain.`);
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
        const startingMoney = Number(phase2_1.economyConfig.startingMoney ?? 100_000);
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
            policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION,
            statsUpdatedAt: now,
            currentZone: 'cicalengka',
            skills: phase2_1.DEFAULT_SKILLS,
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
            creditScore: phase2_1.bankConfig.creditScore.defaultScore,
            businesses: [],
            lastPosition: validation_1.STATION_SPAWN,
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
            policyVersion: vitals_1.EFFECTIVE_POLICY_VERSION,
            lastCalculatedAt: now,
        });
    });
    return {
        ok: true,
        name: cleanName,
        money: Number(phase2_1.economyConfig.startingMoney ?? 100_000),
        spawn: validation_1.STATION_SPAWN,
    };
});
//# sourceMappingURL=createCharacter.js.map