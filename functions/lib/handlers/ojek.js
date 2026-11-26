"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.cancelOjek = exports.completeOjek = exports.boardOjek = exports.requestOjek = void 0;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const traffic_json_1 = __importDefault(require("../config/traffic.json"));
const firebase_1 = require("../helpers/firebase");
const housing_1 = require("../helpers/housing");
const ledger_1 = require("../helpers/ledger");
const location_1 = require("../helpers/location");
const ojek_1 = require("../helpers/ojek");
const phase2_1 = require("../helpers/phase2");
function getServerGameHourAndWeather(nowMs) {
    const elapsed = Math.max(0, nowMs - phase2_1.GAME_EPOCH_MS);
    const dayNumber = Math.floor(elapsed / phase2_1.GAME_DAY_DURATION_MS) + 1;
    const dayProgress = (elapsed % phase2_1.GAME_DAY_DURATION_MS) / phase2_1.GAME_DAY_DURATION_MS;
    const gameHour = Math.floor(dayProgress * 24);
    const weatherSlot = (dayNumber * 7 + gameHour) % 13;
    const weather = weatherSlot === 0 ? 'hujan_deras' : weatherSlot === 1 ? 'gerimis' : 'cerah';
    return { gameHour, weather };
}
async function syncRtdbPlayerPosBestEffort(uid, pos) {
    try {
        await firebase_1.rtdb.ref(`players/${uid}`).update({
            x: Number(pos.x.toFixed(2)),
            y: Number(pos.y.toFixed(2)),
            z: Number(pos.z.toFixed(2)),
            rotY: Number(pos.rotY.toFixed(3)),
            anim: 'idle',
            updatedAt: Date.now(),
        });
    }
    catch {
        // Abaikan jika RTDB tidak aktif di test/emulator tertentu
    }
}
exports.requestOjek = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    }
    if (!ojek_1.ojekConfig.enabled) {
        throw new https_1.HttpsError('failed-precondition', 'Layanan ojek NPC sedang tidak aktif.');
    }
    const uid = request.auth.uid;
    const data = (request.data ?? {});
    const destinationId = typeof data.destinationId === 'string' ? data.destinationId.trim() : '';
    const pangkalanId = typeof data.pangkalanId === 'string' ? data.pangkalanId.trim() : '';
    const dest = (0, ojek_1.findOjekDestination)(destinationId);
    if (!dest) {
        throw new https_1.HttpsError('invalid-argument', 'Tujuan ojek tidak valid.');
    }
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const charPre = await charRef.get();
    if (!charPre.exists) {
        throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
    }
    const charPreData = charPre.data();
    if (String(charPreData.currentZone || 'cicalengka') !== 'cicalengka') {
        throw new https_1.HttpsError('failed-precondition', 'Ojek NPC hanya beroperasi di wilayah Cicalengka.');
    }
    if (charPreData.currentInteriorId) {
        throw new https_1.HttpsError('failed-precondition', 'Keluar dari dalam ruangan terlebih dahulu sebelum memanggil ojek.');
    }
    const playerPos = await (0, housing_1.getPlayerWorldPos)(firebase_1.rtdb, uid, charPreData);
    let pickupSourceX = playerPos.x;
    let pickupSourceZ = playerPos.z;
    let pickupLabel = 'Lokasi Jemput Jalan';
    if (pangkalanId) {
        const pangkalan = ojek_1.ojekConfig.pangkalans.find((p) => p.id === pangkalanId);
        if (!pangkalan) {
            throw new https_1.HttpsError('invalid-argument', 'Pangkalan ojek tidak dikenal.');
        }
        await (0, location_1.assertNearPoint)(firebase_1.rtdb, uid, charPreData, {
            x: pangkalan.spotX,
            z: pangkalan.spotZ,
            zone: 'cicalengka',
            label: pangkalan.label,
            baseRadiusMeters: Math.max(location_1.SHARED_INTERACT_RADIUS_METERS, ojek_1.ojekConfig.pangkalanPickupRadiusMeters),
        }, `Mendekatlah ke ${pangkalan.label} terlebih dahulu.`);
        pickupSourceX = pangkalan.x;
        pickupSourceZ = pangkalan.z;
        pickupLabel = pangkalan.label;
    }
    const laneRatio = Number(traffic_json_1.default.laneOffsetRatio ?? 0.25);
    const route = (0, ojek_1.computeOjekRoadRoute)(pickupSourceX, pickupSourceZ, dest.x, dest.z, laneRatio);
    if (route.distanceMeters < 14 && Math.hypot(dest.x - pickupSourceX, dest.z - pickupSourceZ) < 12) {
        throw new https_1.HttpsError('failed-precondition', 'Lokasi tujuan sudah sangat dekat dengan posisimu.');
    }
    // Titik awal keberangkatan driver ojek menuju titik jemput
    const nearestPangkalan = (0, ojek_1.findNearestPangkalan)(route.snappedPickup.x, route.snappedPickup.z);
    let dispatchX = nearestPangkalan ? nearestPangkalan.pangkalan.x : 0;
    let dispatchZ = nearestPangkalan ? nearestPangkalan.pangkalan.z : -10;
    if (Math.hypot(dispatchX - route.snappedPickup.x, dispatchZ - route.snappedPickup.z) < 18) {
        const alt = ojek_1.ojekConfig.pangkalans.find((p) => p.id !== nearestPangkalan?.pangkalan.id);
        if (alt) {
            dispatchX = alt.x;
            dispatchZ = alt.z;
        }
        else {
            const snapAlt = (0, ojek_1.snapPointToRoad)(route.snappedPickup.x + 28, route.snappedPickup.z);
            dispatchX = snapAlt.x;
            dispatchZ = snapAlt.z;
        }
    }
    const approachRoute = (0, ojek_1.computeOjekRoadRoute)(dispatchX, dispatchZ, route.snappedPickup.x, route.snappedPickup.z, laneRatio);
    const nowMs = Date.now();
    const { gameHour, weather } = getServerGameHourAndWeather(nowMs);
    const quote = (0, ojek_1.computeOjekFare)(route.distanceMeters, gameHour, weather);
    const approachRawSec = approachRoute.distanceMeters / Math.max(4, ojek_1.ojekConfig.approachSpeedMps);
    const approachSec = Math.max(ojek_1.ojekConfig.approachMinSec, Math.min(ojek_1.ojekConfig.approachMaxSec, approachRawSec));
    const driverArrivesAtMs = nowMs + Math.round(approachSec * 1000);
    const driver = (0, ojek_1.pickOjekDriverIdentity)(nowMs + uid.length * 97);
    const rideId = `ojek_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const charDoc = await tx.get(charRef);
        if (!charDoc.exists)
            throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
        const charData = charDoc.data();
        if (String(charData.currentZone || 'cicalengka') !== 'cicalengka') {
            throw new https_1.HttpsError('failed-precondition', 'Ojek NPC hanya tersedia di Cicalengka.');
        }
        if (charData.sentence?.active) {
            throw new https_1.HttpsError('failed-precondition', 'Tidak dapat memesan ojek saat sedang menjalani masa tahanan.');
        }
        if (charData.activeShift) {
            throw new https_1.HttpsError('failed-precondition', 'Selesaikan shift kerja terlebih dahulu.');
        }
        if (charData.activeTrip) {
            throw new https_1.HttpsError('failed-precondition', 'Tidak bisa memanggil ojek saat naik kereta.');
        }
        if (charData.activeSleep) {
            throw new https_1.HttpsError('failed-precondition', 'Bangun dari tidur sebelum memanggil ojek.');
        }
        if (charData.currentInteriorId) {
            throw new https_1.HttpsError('failed-precondition', 'Keluar dari ruangan sebelum naik ojek.');
        }
        if (charData.drivingVehicleId || charData.passengerVehicleId) {
            throw new https_1.HttpsError('failed-precondition', 'Turun dari kendaraan saat ini terlebih dahulu.');
        }
        if (charData.activeOjekRide) {
            throw new https_1.HttpsError('failed-precondition', 'Kamu sudah memiliki pesanan ojek aktif.');
        }
        const money = Number(charData.money || 0);
        if (money < quote.fare) {
            throw new https_1.HttpsError('failed-precondition', `Saldo tidak cukup. Tarif ojek Rp ${quote.fare.toLocaleString('id-ID')}.`);
        }
        const activeOjekRide = {
            rideId,
            driverName: driver.driverName,
            motorModelId: driver.motorModelId,
            motorColor: driver.motorColor,
            plateNumber: driver.plateNumber,
            status: 'approaching',
            pickup: {
                x: route.snappedPickup.x,
                z: route.snappedPickup.z,
                label: pickupLabel,
            },
            destination: {
                id: dest.id,
                label: dest.label,
                x: route.waypoints[route.waypoints.length - 1]?.x ?? dest.x,
                z: route.waypoints[route.waypoints.length - 1]?.z ?? dest.z,
            },
            approachWaypoints: approachRoute.waypoints,
            waypoints: route.waypoints,
            distanceMeters: route.distanceMeters,
            fare: quote.fare,
            requestedAtMs: nowMs,
            driverArrivesAtMs,
            boardedAtMs: null,
            arrivesAtMs: null,
        };
        const rideDoc = {
            id: rideId,
            uid,
            zone: 'cicalengka',
            ...activeOjekRide,
            completedAtMs: null,
            cancelledAtMs: null,
            updatedAtMs: nowMs,
        };
        tx.set(firebase_1.db.collection('ojek_rides').doc(rideId), rideDoc);
        tx.update(charRef, {
            activeOjekRide,
            updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
        });
        return { ride: rideDoc };
    });
    return { ok: true, ...result };
});
exports.boardOjek = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    }
    const uid = request.auth.uid;
    const data = (request.data ?? {});
    const requestedRideId = typeof data.rideId === 'string' ? data.rideId.trim() : '';
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const charPre = await charRef.get();
    if (!charPre.exists)
        throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
    const charPreData = charPre.data();
    const activePre = charPreData.activeOjekRide;
    if (!activePre || activePre.status !== 'approaching') {
        throw new https_1.HttpsError('failed-precondition', 'Tidak ada ojek yang menunggu di titik jemput.');
    }
    await (0, location_1.assertNearPoint)(firebase_1.rtdb, uid, charPreData, {
        x: Number(activePre.pickup?.x ?? 0),
        z: Number(activePre.pickup?.z ?? -10),
        zone: 'cicalengka',
        label: String(activePre.pickup?.label || 'titik jemput ojek'),
        baseRadiusMeters: 12,
    }, 'Mendekatlah ke motor ojek di titik jemput untuk naik.');
    const nowMs = Date.now();
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const charDoc = await tx.get(charRef);
        if (!charDoc.exists)
            throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
        const charData = charDoc.data();
        const active = charData.activeOjekRide;
        if (!active || active.status !== 'approaching') {
            throw new https_1.HttpsError('failed-precondition', 'Pesanan ojek tidak dalam status menjemput.');
        }
        if (requestedRideId && active.rideId !== requestedRideId) {
            throw new https_1.HttpsError('failed-precondition', 'ID pesanan ojek tidak cocok.');
        }
        if (charData.sentence?.active || charData.activeShift || charData.activeTrip || charData.currentInteriorId) {
            throw new https_1.HttpsError('failed-precondition', 'Kondisi karakter tidak memenuhi syarat naik ojek.');
        }
        if (nowMs < Number(active.driverArrivesAtMs) - 1000) {
            const remainSec = Math.max(1, Math.ceil((Number(active.driverArrivesAtMs) - nowMs) / 1000));
            throw new https_1.HttpsError('failed-precondition', `${active.driverName} sedang menuju titik jemput (${remainSec} detik lagi).`);
        }
        const fare = Math.max(0, Math.round(Number(active.fare || 0)));
        const currentMoney = Number(charData.money || 0);
        if (currentMoney < fare) {
            throw new https_1.HttpsError('failed-precondition', `Saldo kurang untuk membayar tarif ojek Rp ${fare.toLocaleString('id-ID')}.`);
        }
        const rideRef = firebase_1.db.collection('ojek_rides').doc(String(active.rideId));
        const rideSnap = await tx.get(rideRef);
        if (!rideSnap.exists) {
            throw new https_1.HttpsError('not-found', 'Data perjalanan ojek tidak ditemukan.');
        }
        const rideDurationMs = Math.max(3500, Math.round((Number(active.distanceMeters || 30) / Math.max(4, ojek_1.ojekConfig.rideSpeedMps)) * 1000));
        const arrivesAtMs = nowMs + rideDurationMs;
        const nextMoney = currentMoney - fare;
        const updatedActive = {
            ...active,
            status: 'riding',
            boardedAtMs: nowMs,
            arrivesAtMs,
        };
        tx.update(charRef, {
            money: nextMoney,
            activeOjekRide: updatedActive,
            updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
        });
        tx.update(rideRef, {
            status: 'riding',
            boardedAtMs: nowMs,
            arrivesAtMs,
            updatedAtMs: nowMs,
        });
        (0, ledger_1.appendLedger)(tx, firebase_1.db, {
            from: uid,
            to: 'system_ojek',
            amount: fare,
            reason: 'ojek_fare',
            refId: String(active.rideId),
            nowMs,
        });
        (0, phase2_1.appendTransaction)(tx, firebase_1.db, uid, {
            type: 'expense',
            category: 'ojek',
            amount: fare,
            balanceAfter: nextMoney,
            description: `Ojek NPC ke ${active.destination?.label || 'Tujuan'} (${active.driverName})`,
            nowMs,
        });
        return { money: nextMoney, activeOjekRide: updatedActive };
    });
    return { ok: true, ...result };
});
exports.completeOjek = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    }
    const uid = request.auth.uid;
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const nowMs = Date.now();
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const charDoc = await tx.get(charRef);
        if (!charDoc.exists)
            throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
        const charData = charDoc.data();
        const active = charData.activeOjekRide;
        if (!active || active.status !== 'riding') {
            throw new https_1.HttpsError('failed-precondition', 'Tidak ada perjalanan ojek yang sedang berlangsung.');
        }
        const arrivesAtMs = Number(active.arrivesAtMs || 0);
        if (nowMs < arrivesAtMs - 1500) {
            const remainSec = Math.max(1, Math.ceil((arrivesAtMs - nowMs) / 1000));
            throw new https_1.HttpsError('failed-precondition', `Masih di perjalanan ojek (${remainSec} detik lagi tiba).`);
        }
        const waypoints = Array.isArray(active.waypoints) ? active.waypoints : [];
        const endPose = (0, ojek_1.sampleOjekPoseAlongRoute)(waypoints, 1);
        const arrivalPos = {
            x: Number(endPose.x.toFixed(2)),
            y: 0.9,
            z: Number(endPose.z.toFixed(2)),
            rotY: Number(endPose.rotY.toFixed(3)),
        };
        const rideRef = firebase_1.db.collection('ojek_rides').doc(String(active.rideId));
        const rideSnap = await tx.get(rideRef);
        tx.update(charRef, {
            lastPosition: arrivalPos,
            activeOjekRide: null,
            updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
        });
        if (rideSnap.exists) {
            tx.update(rideRef, {
                status: 'completed',
                completedAtMs: nowMs,
                updatedAtMs: nowMs,
            });
        }
        return { lastPosition: arrivalPos, destination: active.destination };
    });
    await syncRtdbPlayerPosBestEffort(uid, result.lastPosition);
    return { ok: true, ...result };
});
exports.cancelOjek = (0, https_1.onCall)({ region: firebase_1.FUNCTIONS_REGION, enforceAppCheck: firebase_1.ENFORCE_APP_CHECK }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Login diperlukan.');
    }
    const uid = request.auth.uid;
    const charRef = firebase_1.db.collection('characters').doc(uid);
    const nowMs = Date.now();
    const result = await firebase_1.db.runTransaction(async (tx) => {
        const charDoc = await tx.get(charRef);
        if (!charDoc.exists)
            throw new https_1.HttpsError('not-found', 'Karakter tidak ditemukan.');
        const charData = charDoc.data();
        const active = charData.activeOjekRide;
        if (!active) {
            throw new https_1.HttpsError('failed-precondition', 'Tidak ada pesanan ojek aktif untuk dibatalkan.');
        }
        const rideRef = firebase_1.db.collection('ojek_rides').doc(String(active.rideId));
        const rideSnap = await tx.get(rideRef);
        let nextPos = null;
        if (active.status === 'riding') {
            const boardedAtMs = Number(active.boardedAtMs || nowMs);
            const arrivesAtMs = Number(active.arrivesAtMs || nowMs + 1000);
            const progress = Math.max(0, Math.min(1, (nowMs - boardedAtMs) / Math.max(1000, arrivesAtMs - boardedAtMs)));
            const waypoints = Array.isArray(active.waypoints) ? active.waypoints : [];
            const pose = (0, ojek_1.sampleOjekPoseAlongRoute)(waypoints, progress);
            nextPos = {
                x: Number(pose.x.toFixed(2)),
                y: 0.9,
                z: Number(pose.z.toFixed(2)),
                rotY: Number(pose.rotY.toFixed(3)),
            };
        }
        tx.update(charRef, {
            ...(nextPos ? { lastPosition: nextPos } : {}),
            activeOjekRide: null,
            updatedAt: firestore_1.Timestamp.fromMillis(nowMs),
        });
        if (rideSnap.exists) {
            tx.update(rideRef, {
                status: 'cancelled',
                cancelledAtMs: nowMs,
                updatedAtMs: nowMs,
            });
        }
        return { cancelledStatus: active.status, lastPosition: nextPos };
    });
    if (result.lastPosition) {
        await syncRtdbPlayerPosBestEffort(uid, result.lastPosition);
    }
    return { ok: true, ...result };
});
//# sourceMappingURL=ojek.js.map