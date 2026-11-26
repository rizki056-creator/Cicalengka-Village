import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import trafficJson from '../config/traffic.json';
import { db, ENFORCE_APP_CHECK, FUNCTIONS_REGION, rtdb } from '../helpers/firebase';
import { getPlayerWorldPos } from '../helpers/housing';
import { appendLedger } from '../helpers/ledger';
import { assertNearPoint, SHARED_INTERACT_RADIUS_METERS } from '../helpers/location';
import {
  computeOjekFare,
  computeOjekRoadRoute,
  findNearestPangkalan,
  findOjekDestination,
  ojekConfig,
  pickOjekDriverIdentity,
  sampleOjekPoseAlongRoute,
  snapPointToRoad,
} from '../helpers/ojek';
import { appendTransaction, GAME_DAY_DURATION_MS, GAME_EPOCH_MS } from '../helpers/phase2';

function getServerGameHourAndWeather(nowMs: number): {
  gameHour: number;
  weather: 'cerah' | 'gerimis' | 'hujan_deras';
} {
  const elapsed = Math.max(0, nowMs - GAME_EPOCH_MS);
  const dayNumber = Math.floor(elapsed / GAME_DAY_DURATION_MS) + 1;
  const dayProgress = (elapsed % GAME_DAY_DURATION_MS) / GAME_DAY_DURATION_MS;
  const gameHour = Math.floor(dayProgress * 24);
  const weatherSlot = (dayNumber * 7 + gameHour) % 13;
  const weather: 'cerah' | 'gerimis' | 'hujan_deras' =
    weatherSlot === 0 ? 'hujan_deras' : weatherSlot === 1 ? 'gerimis' : 'cerah';
  return { gameHour, weather };
}

async function syncRtdbPlayerPosBestEffort(
  uid: string,
  pos: { x: number; y: number; z: number; rotY: number }
): Promise<void> {
  try {
    await rtdb.ref(`players/${uid}`).update({
      x: Number(pos.x.toFixed(2)),
      y: Number(pos.y.toFixed(2)),
      z: Number(pos.z.toFixed(2)),
      rotY: Number(pos.rotY.toFixed(3)),
      anim: 'idle',
      updatedAt: Date.now(),
    });
  } catch {
    // Abaikan jika RTDB tidak aktif di test/emulator tertentu
  }
}

export const requestOjek = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }
    if (!ojekConfig.enabled) {
      throw new HttpsError('failed-precondition', 'Layanan ojek NPC sedang tidak aktif.');
    }

    const uid = request.auth.uid;
    const data = (request.data ?? {}) as { destinationId?: unknown; pangkalanId?: unknown };
    const destinationId = typeof data.destinationId === 'string' ? data.destinationId.trim() : '';
    const pangkalanId = typeof data.pangkalanId === 'string' ? data.pangkalanId.trim() : '';

    const dest = findOjekDestination(destinationId);
    if (!dest) {
      throw new HttpsError('invalid-argument', 'Tujuan ojek tidak valid.');
    }

    const charRef = db.collection('characters').doc(uid);
    const charPre = await charRef.get();
    if (!charPre.exists) {
      throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
    }
    const charPreData = charPre.data()!;
    if (String(charPreData.currentZone || 'cicalengka') !== 'cicalengka') {
      throw new HttpsError('failed-precondition', 'Ojek NPC hanya beroperasi di wilayah Cicalengka.');
    }
    if (charPreData.currentInteriorId) {
      throw new HttpsError('failed-precondition', 'Keluar dari dalam ruangan terlebih dahulu sebelum memanggil ojek.');
    }

    const playerPos = await getPlayerWorldPos(rtdb, uid, charPreData);
    let pickupSourceX = playerPos.x;
    let pickupSourceZ = playerPos.z;
    let pickupLabel = 'Lokasi Jemput Jalan';

    if (pangkalanId) {
      const pangkalan = ojekConfig.pangkalans.find((p) => p.id === pangkalanId);
      if (!pangkalan) {
        throw new HttpsError('invalid-argument', 'Pangkalan ojek tidak dikenal.');
      }
      await assertNearPoint(
        rtdb,
        uid,
        charPreData,
        {
          x: pangkalan.spotX,
          z: pangkalan.spotZ,
          zone: 'cicalengka',
          label: pangkalan.label,
          baseRadiusMeters: Math.max(SHARED_INTERACT_RADIUS_METERS, ojekConfig.pangkalanPickupRadiusMeters),
        },
        `Mendekatlah ke ${pangkalan.label} terlebih dahulu.`
      );
      pickupSourceX = pangkalan.x;
      pickupSourceZ = pangkalan.z;
      pickupLabel = pangkalan.label;
    }

    const laneRatio = Number((trafficJson as { laneOffsetRatio?: number }).laneOffsetRatio ?? 0.25);
    const route = computeOjekRoadRoute(pickupSourceX, pickupSourceZ, dest.x, dest.z, laneRatio);
    if (route.distanceMeters < 14 && Math.hypot(dest.x - pickupSourceX, dest.z - pickupSourceZ) < 12) {
      throw new HttpsError('failed-precondition', 'Lokasi tujuan sudah sangat dekat dengan posisimu.');
    }

    // Titik awal keberangkatan driver ojek menuju titik jemput
    const nearestPangkalan = findNearestPangkalan(route.snappedPickup.x, route.snappedPickup.z);
    let dispatchX = nearestPangkalan ? nearestPangkalan.pangkalan.x : 0;
    let dispatchZ = nearestPangkalan ? nearestPangkalan.pangkalan.z : -10;
    if (Math.hypot(dispatchX - route.snappedPickup.x, dispatchZ - route.snappedPickup.z) < 18) {
      const alt = ojekConfig.pangkalans.find((p) => p.id !== nearestPangkalan?.pangkalan.id);
      if (alt) {
        dispatchX = alt.x;
        dispatchZ = alt.z;
      } else {
        const snapAlt = snapPointToRoad(route.snappedPickup.x + 28, route.snappedPickup.z);
        dispatchX = snapAlt.x;
        dispatchZ = snapAlt.z;
      }
    }
    const approachRoute = computeOjekRoadRoute(
      dispatchX,
      dispatchZ,
      route.snappedPickup.x,
      route.snappedPickup.z,
      laneRatio
    );

    const nowMs = Date.now();
    const { gameHour, weather } = getServerGameHourAndWeather(nowMs);
    const quote = computeOjekFare(route.distanceMeters, gameHour, weather);
    const approachRawSec = approachRoute.distanceMeters / Math.max(4, ojekConfig.approachSpeedMps);
    const approachSec = Math.max(
      ojekConfig.approachMinSec,
      Math.min(ojekConfig.approachMaxSec, approachRawSec)
    );
    const driverArrivesAtMs = nowMs + Math.round(approachSec * 1000);
    const driver = pickOjekDriverIdentity(nowMs + uid.length * 97);
    const rideId = `ojek_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;

    const result = await db.runTransaction(async (tx) => {
      const charDoc = await tx.get(charRef);
      if (!charDoc.exists) throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
      const charData = charDoc.data()!;

      if (String(charData.currentZone || 'cicalengka') !== 'cicalengka') {
        throw new HttpsError('failed-precondition', 'Ojek NPC hanya tersedia di Cicalengka.');
      }
      if (charData.sentence?.active) {
        throw new HttpsError('failed-precondition', 'Tidak dapat memesan ojek saat sedang menjalani masa tahanan.');
      }
      if (charData.activeShift) {
        throw new HttpsError('failed-precondition', 'Selesaikan shift kerja terlebih dahulu.');
      }
      if (charData.activeTrip) {
        throw new HttpsError('failed-precondition', 'Tidak bisa memanggil ojek saat naik kereta.');
      }
      if (charData.activeSleep) {
        throw new HttpsError('failed-precondition', 'Bangun dari tidur sebelum memanggil ojek.');
      }
      if (charData.currentInteriorId) {
        throw new HttpsError('failed-precondition', 'Keluar dari ruangan sebelum naik ojek.');
      }
      if (charData.drivingVehicleId || charData.passengerVehicleId) {
        throw new HttpsError('failed-precondition', 'Turun dari kendaraan saat ini terlebih dahulu.');
      }
      if (charData.activeOjekRide) {
        throw new HttpsError('failed-precondition', 'Kamu sudah memiliki pesanan ojek aktif.');
      }

      const money = Number(charData.money || 0);
      if (money < quote.fare) {
        throw new HttpsError(
          'failed-precondition',
          `Saldo tidak cukup. Tarif ojek Rp ${quote.fare.toLocaleString('id-ID')}.`
        );
      }

      const activeOjekRide = {
        rideId,
        driverName: driver.driverName,
        motorModelId: driver.motorModelId,
        motorColor: driver.motorColor,
        plateNumber: driver.plateNumber,
        status: 'approaching' as const,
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
        zone: 'cicalengka' as const,
        ...activeOjekRide,
        completedAtMs: null,
        cancelledAtMs: null,
        updatedAtMs: nowMs,
      };

      tx.set(db.collection('ojek_rides').doc(rideId), rideDoc);
      tx.update(charRef, {
        activeOjekRide,
        updatedAt: Timestamp.fromMillis(nowMs),
      });

      return { ride: rideDoc };
    });

    return { ok: true, ...result };
  }
);

export const boardOjek = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const data = (request.data ?? {}) as { rideId?: unknown };
    const requestedRideId = typeof data.rideId === 'string' ? data.rideId.trim() : '';

    const charRef = db.collection('characters').doc(uid);
    const charPre = await charRef.get();
    if (!charPre.exists) throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
    const charPreData = charPre.data()!;
    const activePre = charPreData.activeOjekRide;
    if (!activePre || activePre.status !== 'approaching') {
      throw new HttpsError('failed-precondition', 'Tidak ada ojek yang menunggu di titik jemput.');
    }

    await assertNearPoint(
      rtdb,
      uid,
      charPreData,
      {
        x: Number(activePre.pickup?.x ?? 0),
        z: Number(activePre.pickup?.z ?? -10),
        zone: 'cicalengka',
        label: String(activePre.pickup?.label || 'titik jemput ojek'),
        baseRadiusMeters: 12,
      },
      'Mendekatlah ke motor ojek di titik jemput untuk naik.'
    );

    const nowMs = Date.now();
    const result = await db.runTransaction(async (tx) => {
      const charDoc = await tx.get(charRef);
      if (!charDoc.exists) throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
      const charData = charDoc.data()!;
      const active = charData.activeOjekRide;

      if (!active || active.status !== 'approaching') {
        throw new HttpsError('failed-precondition', 'Pesanan ojek tidak dalam status menjemput.');
      }
      if (requestedRideId && active.rideId !== requestedRideId) {
        throw new HttpsError('failed-precondition', 'ID pesanan ojek tidak cocok.');
      }
      if (charData.sentence?.active || charData.activeShift || charData.activeTrip || charData.currentInteriorId) {
        throw new HttpsError('failed-precondition', 'Kondisi karakter tidak memenuhi syarat naik ojek.');
      }
      if (nowMs < Number(active.driverArrivesAtMs) - 1000) {
        const remainSec = Math.max(1, Math.ceil((Number(active.driverArrivesAtMs) - nowMs) / 1000));
        throw new HttpsError(
          'failed-precondition',
          `${active.driverName} sedang menuju titik jemput (${remainSec} detik lagi).`
        );
      }

      const fare = Math.max(0, Math.round(Number(active.fare || 0)));
      const currentMoney = Number(charData.money || 0);
      if (currentMoney < fare) {
        throw new HttpsError(
          'failed-precondition',
          `Saldo kurang untuk membayar tarif ojek Rp ${fare.toLocaleString('id-ID')}.`
        );
      }

      const rideRef = db.collection('ojek_rides').doc(String(active.rideId));
      const rideSnap = await tx.get(rideRef);
      if (!rideSnap.exists) {
        throw new HttpsError('not-found', 'Data perjalanan ojek tidak ditemukan.');
      }

      const rideDurationMs = Math.max(
        3500,
        Math.round((Number(active.distanceMeters || 30) / Math.max(4, ojekConfig.rideSpeedMps)) * 1000)
      );
      const arrivesAtMs = nowMs + rideDurationMs;
      const nextMoney = currentMoney - fare;

      const updatedActive = {
        ...active,
        status: 'riding' as const,
        boardedAtMs: nowMs,
        arrivesAtMs,
      };

      tx.update(charRef, {
        money: nextMoney,
        activeOjekRide: updatedActive,
        updatedAt: Timestamp.fromMillis(nowMs),
      });

      tx.update(rideRef, {
        status: 'riding',
        boardedAtMs: nowMs,
        arrivesAtMs,
        updatedAtMs: nowMs,
      });

      appendLedger(tx, db, {
        from: uid,
        to: 'system_ojek',
        amount: fare,
        reason: 'ojek_fare',
        refId: String(active.rideId),
        nowMs,
      });

      appendTransaction(tx, db, uid, {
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
  }
);

export const completeOjek = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const charRef = db.collection('characters').doc(uid);
    const nowMs = Date.now();

    const result = await db.runTransaction(async (tx) => {
      const charDoc = await tx.get(charRef);
      if (!charDoc.exists) throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
      const charData = charDoc.data()!;
      const active = charData.activeOjekRide;

      if (!active || active.status !== 'riding') {
        throw new HttpsError('failed-precondition', 'Tidak ada perjalanan ojek yang sedang berlangsung.');
      }

      const arrivesAtMs = Number(active.arrivesAtMs || 0);
      if (nowMs < arrivesAtMs - 1500) {
        const remainSec = Math.max(1, Math.ceil((arrivesAtMs - nowMs) / 1000));
        throw new HttpsError('failed-precondition', `Masih di perjalanan ojek (${remainSec} detik lagi tiba).`);
      }

      const waypoints = Array.isArray(active.waypoints) ? active.waypoints : [];
      const endPose = sampleOjekPoseAlongRoute(waypoints, 1);
      const arrivalPos = {
        x: Number(endPose.x.toFixed(2)),
        y: 0.9,
        z: Number(endPose.z.toFixed(2)),
        rotY: Number(endPose.rotY.toFixed(3)),
      };

      const rideRef = db.collection('ojek_rides').doc(String(active.rideId));
      const rideSnap = await tx.get(rideRef);

      tx.update(charRef, {
        lastPosition: arrivalPos,
        activeOjekRide: null,
        updatedAt: Timestamp.fromMillis(nowMs),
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
  }
);

export const cancelOjek = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const charRef = db.collection('characters').doc(uid);
    const nowMs = Date.now();

    const result = await db.runTransaction(async (tx) => {
      const charDoc = await tx.get(charRef);
      if (!charDoc.exists) throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
      const charData = charDoc.data()!;
      const active = charData.activeOjekRide;

      if (!active) {
        throw new HttpsError('failed-precondition', 'Tidak ada pesanan ojek aktif untuk dibatalkan.');
      }

      const rideRef = db.collection('ojek_rides').doc(String(active.rideId));
      const rideSnap = await tx.get(rideRef);

      let nextPos: { x: number; y: number; z: number; rotY: number } | null = null;
      if (active.status === 'riding') {
        const boardedAtMs = Number(active.boardedAtMs || nowMs);
        const arrivesAtMs = Number(active.arrivesAtMs || nowMs + 1000);
        const progress = Math.max(
          0,
          Math.min(1, (nowMs - boardedAtMs) / Math.max(1000, arrivesAtMs - boardedAtMs))
        );
        const waypoints = Array.isArray(active.waypoints) ? active.waypoints : [];
        const pose = sampleOjekPoseAlongRoute(waypoints, progress);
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
        updatedAt: Timestamp.fromMillis(nowMs),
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
  }
);
