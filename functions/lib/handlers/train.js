"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.crossZoneByRoad = exports.completeTrip = exports.buyTicket = void 0;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const intercityZones_json_1 = __importDefault(require("../config/intercityZones.json"));
const firebase_1 = require("../helpers/firebase");
const location_1 = require("../helpers/location");
const phase2_1 = require("../helpers/phase2");
const HIGHWAY_GATES = Object.values(intercityZones_json_1.default.zones).flatMap((z) => z.highwayGates ?? []);
exports.buyTicket = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    }
    const uid = request.auth.uid;
    const data = request.data;
    const destination = typeof data?.destination === 'string' ? data.destination.trim() : '';
    const destCfg = phase2_1.trainScheduleConfig.destinations.find((d) => d.id === destination);
    if (!destCfg) {
        throw new https_1.HttpsError('invalid-argument', 'Tujuan kereta tidak valid.');
    }
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const charPre = await charRef.get();
    if (!charPre.exists) {
        throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
    }
    const charPreData = charPre.data();
    const fromZonePre = (charPreData.currentZone || 'cicalengka');
    const stationPre = phase2_1.trainScheduleConfig.stations[fromZonePre];
    const stationLocIds = fromZonePre === 'cicalengka' ? ['stasiun', 'loket_tiket'] : [`station_${fromZonePre}`];
    await (0, location_1.assertNearLocation)(firebase_1.rtdb, uid, charPreData, stationLocIds, 0, [], `Mendekatlah ke ${stationPre.name}.`);
    const nowMs = Date.now();
    const now = firestore_1.Timestamp.fromMillis(nowMs);
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const charDoc = await tx.get(charRef);
        if (!charDoc.exists) {
            throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
        }
        const charData = charDoc.data();
        const fromZone = (charData.currentZone || 'cicalengka');
        if (fromZone === destination) {
            throw new https_1.HttpsError('failed-precondition', 'Kamu sudah berada di stasiun tujuan ini.');
        }
        if (charData.activeShift) {
            throw new https_1.HttpsError('failed-precondition', 'Selesaikan shift kerja sebelum naik kereta.');
        }
        if (charData.activeTrip) {
            throw new https_1.HttpsError('failed-precondition', 'Sudah ada perjalanan kereta aktif.');
        }
        const station = phase2_1.trainScheduleConfig.stations[fromZone];
        if (!station) {
            throw new https_1.HttpsError('failed-precondition', 'Stasiun asal tidak ditemukan.');
        }
        const trainState = (0, phase2_1.getDeterministicTrainState)(nowMs);
        if (!trainState.boardingOpen) {
            throw new https_1.HttpsError('failed-precondition', `Kereta belum masuk peron. Tiba dalam ${trainState.nextBoardingInSec} detik.`);
        }
        const currentMoney = Number(charData.money);
        if (currentMoney < destCfg.ticketPrice) {
            throw new https_1.HttpsError('failed-precondition', 'Saldo tidak cukup untuk membeli tiket.');
        }
        const nextMoney = currentMoney - destCfg.ticketPrice;
        const ticketId = `ticket_${nowMs}`;
        const arrivesAtMs = nowMs + destCfg.travelDurationSec * 1000;
        const activeTrip = {
            ticketId,
            fromZone,
            toZone: destCfg.id,
            toLabel: destCfg.label,
            departedAtMs: nowMs,
            arrivesAtMs,
        };
        tx.update(charRef, {
            money: nextMoney,
            activeTrip,
            currentInteriorId: null,
            updatedAt: now,
        });
        tx.set(charRef.collection('tickets').doc(ticketId), {
            uid,
            fromZone,
            toZone: destCfg.id,
            price: destCfg.ticketPrice,
            departedAtMs: nowMs,
            arrivesAtMs,
            status: 'traveling',
        });
        (0, phase2_1.appendTransaction)(tx, firebase_1.db, uid, {
            type: 'expense',
            category: 'kereta',
            amount: destCfg.ticketPrice,
            balanceAfter: nextMoney,
            description: `Tiket Kereta ${fromZone} -> ${destCfg.label}`,
            nowMs,
        });
        return { money: nextMoney, activeTrip };
    });
    return { ok: true, ...result };
});
exports.completeTrip = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    }
    const uid = request.auth.uid;
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const nowMs = Date.now();
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const charDoc = await tx.get(charRef);
        if (!charDoc.exists) {
            throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
        }
        const charData = charDoc.data();
        const activeTrip = charData.activeTrip;
        if (!activeTrip) {
            throw new https_1.HttpsError('failed-precondition', 'Tidak ada perjalanan kereta aktif.');
        }
        if (nowMs < Number(activeTrip.arrivesAtMs)) {
            const remain = Math.ceil((Number(activeTrip.arrivesAtMs) - nowMs) / 1000);
            throw new https_1.HttpsError('failed-precondition', `Kereta masih dalam perjalanan (${remain} detik lagi).`);
        }
        const toZone = String(activeTrip.toZone);
        const destStation = phase2_1.trainScheduleConfig.stations[toZone];
        const arrivalPos = destStation.platformPos;
        tx.update(charRef, {
            currentZone: toZone,
            lastPosition: arrivalPos,
            activeTrip: null,
            currentInteriorId: null,
            updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
        });
        tx.update(charRef.collection('tickets').doc(String(activeTrip.ticketId)), {
            status: 'arrived',
        });
        return { currentZone: toZone, lastPosition: arrivalPos };
    });
    return { ok: true, ...result };
});
exports.crossZoneByRoad = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    }
    const uid = request.auth.uid;
    const data = request.data;
    const gateId = typeof data?.gateId === 'string' ? data.gateId.trim() : '';
    const gate = HIGHWAY_GATES.find((g) => g.id === gateId);
    if (!gate) {
        throw new https_1.HttpsError('invalid-argument', 'Gerbang jalan antar-kota tidak valid.');
    }
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const charPre = await charRef.get();
    if (!charPre.exists) {
        throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
    }
    const preData = charPre.data();
    if (String(preData.currentZone || 'cicalengka') !== gate.fromZone) {
        throw new https_1.HttpsError('failed-precondition', 'Kamu tidak berada di kota asal gerbang ini.');
    }
    if (preData.sentence?.active) {
        throw new https_1.HttpsError('permission-denied', 'Tahanan tidak diizinkan keluar kota.');
    }
    if (preData.activeTrip) {
        throw new https_1.HttpsError('failed-precondition', 'Sedang dalam perjalanan kereta.');
    }
    if (preData.activeShift) {
        throw new https_1.HttpsError('failed-precondition', 'Selesaikan shift kerja sebelum melintasi batas kota.');
    }
    if (preData.currentInteriorId) {
        throw new https_1.HttpsError('failed-precondition', 'Keluar dari bangunan terlebih dahulu.');
    }
    if (typeof preData.drivingVehicleId === 'string' && preData.drivingVehicleId.startsWith('td_')) {
        throw new https_1.HttpsError('failed-precondition', 'Kendaraan uji coba dealer hanya untuk area dalam kota.');
    }
    await (0, location_1.assertNearPoint)(firebase_1.rtdb, uid, preData, {
        x: gate.triggerCenter.x,
        z: gate.triggerCenter.z,
        zone: gate.fromZone,
        label: gate.roadLabel || gate.toLabel,
        baseRadiusMeters: 18,
    }, `Mendekatlah ke ${gate.roadLabel || gate.toLabel}.`);
    const nowMs = Date.now();
    const spawnPos = {
        x: Number(gate.spawnPos.x),
        y: Number(gate.spawnPos.y),
        z: Number(gate.spawnPos.z),
        rotY: Number(gate.spawnPos.rotY),
    };
    const outcome = await firebase_1.db.runTransaction(async (tx) => {
        const charDoc = await tx.get(charRef);
        if (!charDoc.exists)
            throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
        const charData = charDoc.data();
        if (String(charData.currentZone || 'cicalengka') !== gate.fromZone) {
            throw new https_1.HttpsError('failed-precondition', 'Zona saat ini tidak sesuai gerbang.');
        }
        const drivingVehicleId = typeof charData.drivingVehicleId === 'string' && charData.drivingVehicleId.trim()
            ? charData.drivingVehicleId.trim()
            : null;
        if (drivingVehicleId && drivingVehicleId.startsWith('td_')) {
            throw new https_1.HttpsError('failed-precondition', 'Kendaraan uji coba dealer hanya untuk area dalam kota.');
        }
        let movedVehicleId = null;
        let passengerIds = [];
        if (drivingVehicleId) {
            const vehRef = firebase_1.db.collection('vehicles').doc(drivingVehicleId);
            const vehDoc = await tx.get(vehRef);
            if (vehDoc.exists && vehDoc.data().driverId === uid) {
                movedVehicleId = drivingVehicleId;
                passengerIds = Array.isArray(vehDoc.data().passengerIds)
                    ? vehDoc.data().passengerIds
                    : [];
                tx.update(vehRef, {
                    parkedPos: { ...spawnPos, zone: gate.toZone },
                    updatedAtMs: nowMs,
                });
            }
        }
        tx.update(charRef, {
            currentZone: gate.toZone,
            lastPosition: spawnPos,
            updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
        });
        return { movedVehicleId, passengerIds };
    });
    try {
        await Promise.all([
            firebase_1.rtdb.ref(`players/${uid}`).update({
                ...spawnPos,
                currentZone: gate.toZone,
                updatedAt: nowMs,
            }),
            firebase_1.rtdb.ref(`presence/${uid}`).update({
                currentZone: gate.toZone,
            }),
        ]);
    }
    catch {
        // Abaikan bila RTDB offline di test
    }
    if (outcome.movedVehicleId) {
        try {
            await firebase_1.rtdb.ref(`vehicles/${outcome.movedVehicleId}`).update({
                ...spawnPos,
                vx: 0,
                vz: 0,
                zone: gate.toZone,
                updatedAt: nowMs,
            });
        }
        catch {
            // Abaikan bila RTDB offline di test
        }
        if (outcome.passengerIds.length > 0) {
            const targets = outcome.passengerIds.slice(0, 8);
            await Promise.allSettled(targets.flatMap((puid) => [
                firebase_1.db.collection('characters').doc(puid).update({
                    currentZone: gate.toZone,
                    lastPosition: spawnPos,
                    updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
                }),
                firebase_1.rtdb.ref(`players/${puid}`).update({
                    ...spawnPos,
                    currentZone: gate.toZone,
                    updatedAt: nowMs,
                }),
                firebase_1.rtdb.ref(`presence/${puid}`).update({
                    currentZone: gate.toZone,
                }),
            ]));
        }
    }
    return {
        ok: true,
        gateId: gate.id,
        fromZone: gate.fromZone,
        currentZone: gate.toZone,
        lastPosition: spawnPos,
        movedVehicleId: outcome.movedVehicleId,
    };
});
//# sourceMappingURL=train.js.map