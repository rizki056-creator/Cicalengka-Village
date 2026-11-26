import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import balanceJson from '../config/balance.json';
import housingJson from '../config/housing.json';
import interiorsJson from '../config/interiors.json';
import { db, ENFORCE_APP_CHECK, FUNCTIONS_REGION, rtdb } from '../helpers/firebase';
import { getGameHourFromNow, getPlayerWorldPos, isValidSimpleId } from '../helpers/housing';
import { assertNearLocation, getStaticLocation } from '../helpers/location';

interface BuildingConfigEntry {
  id: string;
  name: string;
  category: string;
  templateId: string;
  locationId: string;
  zone: string;
  accessRule: 'public' | 'scheduled' | 'police_cell_restricted' | 'owner_tenant' | 'employees';
  openHoursSource?: string;
  maxCapacity?: number;
}

const BUILDING_CONFIGS = interiorsJson.buildings as BuildingConfigEntry[];

export function getBuildingConfigById(buildingId: string): BuildingConfigEntry | null {
  return BUILDING_CONFIGS.find((b) => b.id === buildingId) ?? null;
}

export function isBuildingOpenAtHour(
  def: BuildingConfigEntry,
  hour: number
): { open: boolean; reason?: string } {
  if (def.accessRule === 'scheduled' && def.openHoursSource === 'housing.homelessSettings.shelter') {
    const { openStartHour, openEndHour } = housingJson.homelessSettings.shelter;
    const isOpen =
      openStartHour > openEndHour
        ? hour >= openStartHour || hour < openEndHour
        : hour >= openStartHour && hour < openEndHour;
    if (!isOpen) {
      return {
        open: false,
        reason: `${def.name} hanya buka pukul ${String(openStartHour).padStart(2, '0')}:00–${String(openEndHour).padStart(2, '0')}:00.`,
      };
    }
  }
  return { open: true };
}

export function parseBaseBuildingId(roomId: string): string {
  const idx = roomId.indexOf('__i');
  return idx >= 0 ? roomId.slice(0, idx) : roomId;
}

async function allocateRoomInstance(buildingId: string, maxCapacity: number, uid: string): Promise<{
  roomId: string;
  instanceIndex: number;
}> {
  const cap = Math.max(4, Math.min(24, maxCapacity || interiorsJson.maxPlayersPerRoomInstance || 16));
  const now = Date.now();
  for (let i = 1; i <= 8; i++) {
    const candidateId = i === 1 ? buildingId : `${buildingId}__i${i}`;
    try {
      const snap = await rtdb.ref(`interiors/${candidateId}/players`).get();
      if (!snap.exists()) {
        return { roomId: candidateId, instanceIndex: i };
      }
      const val = (snap.val() as Record<string, { updatedAt?: number }>) || {};
      const activeCount = Object.entries(val).filter(
        ([puid, p]) => puid !== uid && now - Number(p?.updatedAt || 0) <= 90_000
      ).length;
      if (activeCount < cap) {
        return { roomId: candidateId, instanceIndex: i };
      }
    } catch {
      return { roomId: candidateId, instanceIndex: i };
    }
  }
  return { roomId: `${buildingId}__i1`, instanceIndex: 1 };
}

export const enterBuilding = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const data = request.data as { buildingId?: unknown };
    const buildingId = typeof data?.buildingId === 'string' ? data.buildingId.trim() : '';
    if (!isValidSimpleId(buildingId)) {
      throw new HttpsError('invalid-argument', 'ID bangunan tidak valid.');
    }

    const buildingDef = getBuildingConfigById(buildingId);
    if (!buildingDef) {
      throw new HttpsError('not-found', 'Bangunan ini tidak memiliki interior yang bisa dimasuki.');
    }

    const charRef = db.collection('characters').doc(uid);
    const charDoc = await charRef.get();
    if (!charDoc.exists) {
      throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
    }

    const charData = charDoc.data()!;
    if (charData.activeTrip) {
      throw new HttpsError('failed-precondition', 'Sedang berada dalam perjalanan kereta.');
    }
    if (charData.activeSleep) {
      throw new HttpsError('failed-precondition', 'Sedang tidur, bangun terlebih dahulu.');
    }
    if (charData.drivingVehicleId || charData.passengerVehicleId) {
      throw new HttpsError('failed-precondition', 'Turun dari kendaraan sebelum masuk bangunan.');
    }

    const isJailed = Boolean(charData.sentence?.active);
    if (isJailed && buildingId !== 'polsek') {
      throw new HttpsError('permission-denied', 'Tahanan hanya boleh berada di Polsek.');
    }

    if (
      buildingDef.accessRule === 'owner_tenant' &&
      (Boolean(charData.homeless) || !charData.currentHomeId)
    ) {
      throw new HttpsError(
        'permission-denied',
        `${buildingDef.name} tidak tersedia gratis. Sewa atau beli hunian resmi terlebih dahulu.`
      );
    }

    const currentZone = String(charData.currentZone || 'cicalengka');
    if (currentZone !== buildingDef.zone) {
      throw new HttpsError(
        'failed-precondition',
        `${buildingDef.name} berada di zona ${buildingDef.zone}.`
      );
    }

    const nowMs = Date.now();
    const gameHour = getGameHourFromNow(nowMs);
    const scheduleCheck = isBuildingOpenAtHour(buildingDef, gameHour);
    if (!scheduleCheck.open) {
      throw new HttpsError('failed-precondition', scheduleCheck.reason || `${buildingDef.name} sedang tutup.`);
    }

    // Cek jarak ke pintu bangunan di server (skip bila tahanan sudah di polsek atau sudah di dalam bangunan sama)
    const alreadyInsideThis =
      typeof charData.currentInteriorId === 'string' &&
      parseBaseBuildingId(charData.currentInteriorId) === buildingId;

    if (!isJailed && !alreadyInsideThis) {
      await assertNearLocation(
        rtdb,
        uid,
        charData,
        [buildingDef.locationId],
        0,
        [],
        `Mendekatlah ke pintu masuk ${buildingDef.name}.`
      );
    }

    const existingOutside = charData.lastOutsidePosition as
      | { x?: number; y?: number; z?: number; rotY?: number; zone?: string }
      | undefined;

    let lastOutsidePosition: { x: number; y: number; z: number; rotY: number; zone: string };
    if (charData.currentInteriorId && existingOutside && typeof existingOutside.x === 'number') {
      lastOutsidePosition = {
        x: Number(existingOutside.x),
        y: Number(existingOutside.y ?? 0),
        z: Number(existingOutside.z ?? 0),
        rotY: Number(existingOutside.rotY ?? 0),
        zone: String(existingOutside.zone || currentZone),
      };
    } else {
      const worldPos = await getPlayerWorldPos(rtdb, uid, charData);
      const loc = getStaticLocation(buildingDef.locationId);
      const doorX = Number(loc?.doorX ?? worldPos.x ?? 0);
      const doorZ = Number(loc?.doorZ ?? worldPos.z ?? 0);
      const centerX = Number(loc?.x ?? doorX);
      const centerZ = Number(loc?.z ?? doorZ);
      const dx = doorX - centerX;
      const dz = doorZ - centerZ;
      const len = Math.hypot(dx, dz);
      const dirX = len > 0.25 ? dx / len : 0;
      const dirZ = len > 0.25 ? dz / len : 1;
      const offsetMeters = Number(balanceJson.interaction?.exitOutsideOffsetMeters ?? 2.4);
      lastOutsidePosition = {
        x: Number((doorX + dirX * offsetMeters).toFixed(2)),
        y: 0.6,
        z: Number((doorZ + dirZ * offsetMeters).toFixed(2)),
        rotY: Number(Math.atan2(dirX, dirZ).toFixed(3)),
        zone: currentZone,
      };
    }

    const { roomId, instanceIndex } = alreadyInsideThis
      ? { roomId: String(charData.currentInteriorId), instanceIndex: 1 }
      : await allocateRoomInstance(buildingId, buildingDef.maxCapacity || 16, uid);

    await charRef.update({
      currentInteriorId: roomId,
      lastOutsidePosition,
      updatedAt: Timestamp.fromMillis(nowMs),
    });

    return {
      ok: true,
      buildingId,
      roomId,
      instanceIndex,
      templateId: buildingDef.templateId,
      name: buildingDef.name,
      lastOutsidePosition,
    };
  }
);

export const exitBuilding = onCall(
  { region: FUNCTIONS_REGION, enforceAppCheck: ENFORCE_APP_CHECK },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Login diperlukan.');
    }

    const uid = request.auth.uid;
    const charRef = db.collection('characters').doc(uid);
    const charDoc = await charRef.get();
    if (!charDoc.exists) {
      throw new HttpsError('not-found', 'Karakter tidak ditemukan.');
    }

    const charData = charDoc.data()!;
    const currentInteriorId =
      typeof charData.currentInteriorId === 'string' ? charData.currentInteriorId : null;

    if (charData.sentence?.active && currentInteriorId && parseBaseBuildingId(currentInteriorId) === 'polsek') {
      throw new HttpsError(
        'permission-denied',
        'Kamu sedang menjalani masa tahanan di Polsek. Bayar jaminan atau selesaikan hukuman.'
      );
    }

    const baseId = currentInteriorId ? parseBaseBuildingId(currentInteriorId) : null;
    const buildingDef = baseId ? getBuildingConfigById(baseId) : null;
    const loc = buildingDef ? getStaticLocation(buildingDef.locationId) : null;

    const savedOutside = charData.lastOutsidePosition as
      | { x?: number; y?: number; z?: number; rotY?: number; zone?: string }
      | null
      | undefined;

    const restoreZone = String(savedOutside?.zone || buildingDef?.zone || charData.currentZone || 'cicalengka');
    const restorePos = {
      x: Number(savedOutside?.x ?? loc?.doorX ?? charData.lastPosition?.x ?? 0),
      y: Math.max(0.5, Number(savedOutside?.y ?? 0.6)),
      z: Number(savedOutside?.z ?? loc?.doorZ ?? charData.lastPosition?.z ?? -42),
      rotY: Number(savedOutside?.rotY ?? 0),
    };

    const nowMs = Date.now();
    await charRef.update({
      currentInteriorId: null,
      lastPosition: restorePos,
      currentZone: restoreZone,
      updatedAt: Timestamp.fromMillis(nowMs),
    });

    if (currentInteriorId) {
      await rtdb.ref(`interiors/${currentInteriorId}/players/${uid}`).remove().catch(() => {});
    }

    return {
      ok: true,
      zone: restoreZone,
      position: restorePos,
    };
  }
);
