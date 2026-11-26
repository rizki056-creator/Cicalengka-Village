import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import intercityZonesJson from '../config/intercityZones.json';
import { db, ENFORCE_APP_CHECK, FUNCTIONS_REGION, rtdb } from '../helpers/firebase';
import { assertNearLocation, assertNearPoint } from '../helpers/location';
import {
  appendTransaction,
  getDeterministicTrainState,
  trainScheduleConfig,
  type ZoneId,
} from '../helpers/phase2';

interface HighwayGateEntry {
  id: string;
  fromZone: ZoneId;
  toZone: ZoneId;
  direction: 'west' | 'east';
  toLabel: string;
  roadLabel: string;
  triggerCenter: { x: number; z: number };
  spawnPos: { x: number; y: number; z: number; rotY: number };
}

const HIGHWAY_GATES: HighwayGateEntry[] = Object.values(
  intercityZonesJson.zones as Record<string, { highwayGates?: HighwayGateEntry[] }>
).flatMap((z) => z.highwayGates ?? []);

export const buyTicket = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const data = request.data as { destination?: unknown };
    const destination = typeof data?.destination === 'string' ? data.destination.trim() : '';

    const destCfg = trainScheduleConfig.destinations.find((d) => d.id === destination);
    if (!destCfg) {
      throw new HttpsError('invalid-argument', 'Tujuan kereta tidak valid.');
    }

    const charRef = db.collection('characters').doc(uid);
    const charPre = await charRef.get();
    if (!charPre.exists) {
      throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
    }
    const charPreData = charPre.data()!;
    const fromZonePre = (charPreData.currentZone || 'cicalengka') as ZoneId;
    const stationPre = trainScheduleConfig.stations[fromZonePre];
    const stationLocIds =
      fromZonePre === 'cicalengka' ? ['stasiun', 'loket_tiket'] : [`station_${fromZonePre}`];
    await assertNearLocation(
      rtdb,
      uid,
      charPreData,
      stationLocIds,
      0,
      [],
      `Mendekatlah ke ${stationPre.name}.`
    );

    const nowMs = Date.now();
    const now = Timestamp.fromMillis(nowMs);

    const result = await db.runTransaction(async (tx) => {
      const charDoc = await tx.get(charRef);
      if (!charDoc.exists) {
        throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
      }

      const charData = charDoc.data()!;
      const fromZone = (charData.currentZone || 'cicalengka') as ZoneId;
      if (fromZone === destination) {
        throw new HttpsError('failed-precondition', 'Kamu sudah berada di stasiun tujuan ini.');
      }
      if (charData.activeShift) {
        throw new HttpsError('failed-precondition', 'Selesaikan shift kerja sebelum naik kereta.');
      }
      if (charData.activeTrip) {
        throw new HttpsError('failed-precondition', 'Sudah ada perjalanan kereta aktif.');
      }

      const station = trainScheduleConfig.stations[fromZone];
      if (!station) {
        throw new HttpsError('failed-precondition', 'Stasiun asal tidak ditemukan.');
      }

      const trainState = getDeterministicTrainState(nowMs);
      if (!trainState.boardingOpen) {
        throw new HttpsError(
          'failed-precondition',
          `Kereta belum masuk peron. Tiba dalam ${trainState.nextBoardingInSec} detik.`
        );
      }

      const currentMoney = Number(charData.money);
      if (currentMoney < destCfg.ticketPrice) {
        throw new HttpsError('failed-precondition', 'Saldo tidak cukup untuk membeli tiket.');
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

      appendTransaction(tx, db, uid, {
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
  }
);

export const completeTrip = onCall(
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
      if (!charDoc.exists) {
        throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
      }

      const charData = charDoc.data()!;
      const activeTrip = charData.activeTrip;
      if (!activeTrip) {
        throw new HttpsError('failed-precondition', 'Tidak ada perjalanan kereta aktif.');
      }
      if (nowMs < Number(activeTrip.arrivesAtMs)) {
        const remain = Math.ceil((Number(activeTrip.arrivesAtMs) - nowMs) / 1000);
        throw new HttpsError('failed-precondition', `Kereta masih dalam perjalanan (${remain} detik lagi).`);
      }

      const toZone = String(activeTrip.toZone) as ZoneId;
      const destStation = trainScheduleConfig.stations[toZone];
      const arrivalPos = destStation.platformPos;

      tx.update(charRef, {
        currentZone: toZone,
        lastPosition: arrivalPos,
        activeTrip: null,
        currentInteriorId: null,
        updatedAt: Timestamp.fromMillis(nowMs),
      });

      tx.update(charRef.collection('tickets').doc(String(activeTrip.ticketId)), {
        status: 'arrived',
      });

      return { currentZone: toZone, lastPosition: arrivalPos };
    });

    return { ok: true, ...result };
  }
);

export const crossZoneByRoad = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const data = request.data as { gateId?: unknown };
    const gateId = typeof data?.gateId === 'string' ? data.gateId.trim() : '';
    const gate = HIGHWAY_GATES.find((g) => g.id === gateId);
    if (!gate) {
      throw new HttpsError('invalid-argument', 'Gerbang jalan antar-kota tidak valid.');
    }

    const charRef = db.collection('characters').doc(uid);
    const charPre = await charRef.get();
    if (!charPre.exists) {
      throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
    }

    const preData = charPre.data()!;
    if (String(preData.currentZone || 'cicalengka') !== gate.fromZone) {
      throw new HttpsError('failed-precondition', 'Kamu tidak berada di kota asal gerbang ini.');
    }
    if (preData.sentence?.active) {
      throw new HttpsError('permission-denied', 'Tahanan tidak diizinkan keluar kota.');
    }
    if (preData.activeTrip) {
      throw new HttpsError('failed-precondition', 'Sedang dalam perjalanan kereta.');
    }
    if (preData.activeShift) {
      throw new HttpsError('failed-precondition', 'Selesaikan shift kerja sebelum melintasi batas kota.');
    }
    if (preData.currentInteriorId) {
      throw new HttpsError('failed-precondition', 'Keluar dari bangunan terlebih dahulu.');
    }
    if (typeof preData.drivingVehicleId === 'string' && preData.drivingVehicleId.startsWith('td_')) {
      throw new HttpsError(
        'failed-precondition',
        'Kendaraan uji coba dealer hanya untuk area dalam kota.'
      );
    }

    await assertNearPoint(
      rtdb,
      uid,
      preData,
      {
        x: gate.triggerCenter.x,
        z: gate.triggerCenter.z,
        zone: gate.fromZone,
        label: gate.roadLabel || gate.toLabel,
        baseRadiusMeters: 18,
      },
      `Mendekatlah ke ${gate.roadLabel || gate.toLabel}.`
    );

    const nowMs = Date.now();
    const spawnPos = {
      x: Number(gate.spawnPos.x),
      y: Number(gate.spawnPos.y),
      z: Number(gate.spawnPos.z),
      rotY: Number(gate.spawnPos.rotY),
    };

    const outcome = await db.runTransaction(async (tx) => {
      const charDoc = await tx.get(charRef);
      if (!charDoc.exists) throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
      const charData = charDoc.data()!;
      if (String(charData.currentZone || 'cicalengka') !== gate.fromZone) {
        throw new HttpsError('failed-precondition', 'Zona saat ini tidak sesuai gerbang.');
      }

      const drivingVehicleId =
        typeof charData.drivingVehicleId === 'string' && charData.drivingVehicleId.trim()
          ? charData.drivingVehicleId.trim()
          : null;
      if (drivingVehicleId && drivingVehicleId.startsWith('td_')) {
        throw new HttpsError(
          'failed-precondition',
          'Kendaraan uji coba dealer hanya untuk area dalam kota.'
        );
      }

      let movedVehicleId: string | null = null;
      let passengerIds: string[] = [];

      if (drivingVehicleId) {
        const vehRef = db.collection('vehicles').doc(drivingVehicleId);
        const vehDoc = await tx.get(vehRef);
        if (vehDoc.exists && vehDoc.data()!.driverId === uid) {
          movedVehicleId = drivingVehicleId;
          passengerIds = Array.isArray(vehDoc.data()!.passengerIds)
            ? (vehDoc.data()!.passengerIds as string[])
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
        updatedAt: Timestamp.fromMillis(nowMs),
      });

      return { movedVehicleId, passengerIds };
    });

    try {
      await Promise.all([
        rtdb.ref(`players/${uid}`).update({
          ...spawnPos,
          currentZone: gate.toZone,
          updatedAt: nowMs,
        }),
        rtdb.ref(`presence/${uid}`).update({
          currentZone: gate.toZone,
        }),
      ]);
    } catch {
      // Abaikan bila RTDB offline di test
    }

    if (outcome.movedVehicleId) {
      try {
        await rtdb.ref(`vehicles/${outcome.movedVehicleId}`).update({
          ...spawnPos,
          vx: 0,
          vz: 0,
          zone: gate.toZone,
          updatedAt: nowMs,
        });
      } catch {
        // Abaikan bila RTDB offline di test
      }
      if (outcome.passengerIds.length > 0) {
        const targets = outcome.passengerIds.slice(0, 8);
        await Promise.allSettled(
          targets.flatMap((puid) => [
            db.collection('characters').doc(puid).update({
              currentZone: gate.toZone,
              lastPosition: spawnPos,
              updatedAt: Timestamp.fromMillis(nowMs),
            }),
            rtdb.ref(`players/${puid}`).update({
              ...spawnPos,
              currentZone: gate.toZone,
              updatedAt: nowMs,
            }),
            rtdb.ref(`presence/${puid}`).update({
              currentZone: gate.toZone,
            }),
          ])
        );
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
  }
);
