import type { Database } from 'firebase-admin/database';
import type { DocumentData } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { getPlayerWorldPos } from './housing';
import {
  buildDynamicLandPlotTarget,
  buildDynamicPropertyTarget,
  evaluateLocationProximity,
  evaluatePointProximity,
  getNpcServerMaxDistance,
  getPropertyDoorSpec,
  getServerDistanceBudget,
  getStaticLocation,
  INTERACT_HYSTERESIS_METERS,
  INTERACTION_RADII_CONFIG,
  NPC_INTERACT_RADIUS_METERS,
  SENSOR_MARGIN_METERS,
  SERVER_DISTANCE_TOLERANCE_METERS,
  SHARED_INTERACT_RADIUS_METERS,
  type DynamicLocationTarget,
  type NearLocationMatch,
  type PropertyDoorSpec,
  type StaticLocationEntry,
} from './locationPolicy';

export {
  buildDynamicLandPlotTarget,
  buildDynamicPropertyTarget,
  getNpcServerMaxDistance,
  getPropertyDoorSpec,
  getServerDistanceBudget,
  getStaticLocation,
  INTERACT_HYSTERESIS_METERS,
  INTERACTION_RADII_CONFIG,
  NPC_INTERACT_RADIUS_METERS,
  SENSOR_MARGIN_METERS,
  SERVER_DISTANCE_TOLERANCE_METERS,
  SHARED_INTERACT_RADIUS_METERS,
  type DynamicLocationTarget,
  type NearLocationMatch,
  type PropertyDoorSpec,
  type StaticLocationEntry,
};

/**
 * Helper terpadu sisi server untuk memverifikasi jarak real-time pemain (RTDB / posisi interior / fallback Firestore)
 * terhadap daftar lokasi statis (door/center) atau target dinamis (properti/bisnis/kavling).
 * Seluruh toleransi berasal dari balance.json (serverDistanceToleranceMeters) + extraToleranceMeters.
 */
export async function assertNearLocation(
  rtdb: Database,
  uid: string,
  charData: DocumentData,
  locationIds: string[],
  extraToleranceMeters = 0,
  dynamicTargets: DynamicLocationTarget[] = [],
  customErrorMessage?: string
): Promise<NearLocationMatch> {
  const pos = await getPlayerWorldPos(rtdb, uid, charData);
  const playerZone = String(charData.currentZone || 'cicalengka');

  const { matched, targetLabels } = evaluateLocationProximity({
    pos,
    playerZone,
    insideLocationId: pos.insideLocationId,
    locationIds,
    dynamicTargets,
    extraToleranceMeters,
  });

  if (!matched) {
    const labelText = targetLabels.length > 0 ? targetLabels.join(' / ') : 'lokasi yang ditentukan';
    throw new HttpsError(
      'failed-precondition',
      customErrorMessage || `Harap datang dan dekati ${labelText} terlebih dahulu.`
    );
  }

  return matched;
}

/**
 * Verifikasi jarak pemain terhadap satu titik koordinat dunia (misal posisi NPC berjalan atau kendaraan)
 * dengan pengecekan zona dan anggaran jarak berbasis config.
 */
export async function assertNearPoint(
  rtdb: Database,
  uid: string,
  charData: DocumentData,
  target: {
    x: number;
    z: number;
    zone?: string;
    label?: string;
    baseRadiusMeters?: number;
    extraToleranceMeters?: number;
  },
  customErrorMessage?: string
): Promise<{ x: number; z: number; distanceMeters: number; allowedRadiusMeters: number }> {
  const pos = await getPlayerWorldPos(rtdb, uid, charData);
  const playerZone = String(charData.currentZone || 'cicalengka');
  const check = evaluatePointProximity({
    playerPos: pos,
    playerZone,
    targetPos: { x: target.x, z: target.z },
    targetZone: target.zone || 'cicalengka',
    baseRadiusMeters: target.baseRadiusMeters ?? NPC_INTERACT_RADIUS_METERS,
    extraToleranceMeters: target.extraToleranceMeters ?? 0,
  });

  if (!check.sameZone) {
    throw new HttpsError(
      'failed-precondition',
      customErrorMessage ||
        `${target.label || 'Target'} berada di zona ${(target.zone || 'cicalengka').toUpperCase()}.`
    );
  }

  if (!check.ok) {
    throw new HttpsError(
      'failed-precondition',
      customErrorMessage ||
        `Terlalu jauh dari ${target.label || 'target'} (${Math.round(check.distanceMeters)}m). Dekati terlebih dahulu.`
    );
  }

  return {
    x: pos.x,
    z: pos.z,
    distanceMeters: check.distanceMeters,
    allowedRadiusMeters: check.allowedRadiusMeters,
  };
}

/**
 * Verifikasi jarak antar dua pemain (misal penangkapan/tilang oleh polisi) termasuk kesamaan zona.
 */
export async function assertNearPlayerEntity(
  rtdb: Database,
  actorUid: string,
  actorCharData: DocumentData,
  targetUid: string,
  targetCharData: DocumentData,
  baseRadiusMeters: number,
  extraToleranceMeters = 0,
  customErrorMessage?: string
): Promise<{ distanceMeters: number; allowedRadiusMeters: number }> {
  const actorZone = String(actorCharData.currentZone || 'cicalengka');
  const targetZone = String(targetCharData.currentZone || 'cicalengka');
  if (actorZone !== targetZone) {
    throw new HttpsError(
      'failed-precondition',
      customErrorMessage || `Target berada di zona berbeda (${targetZone.toUpperCase()}).`
    );
  }

  const [actorPos, targetPos] = await Promise.all([
    getPlayerWorldPos(rtdb, actorUid, actorCharData),
    getPlayerWorldPos(rtdb, targetUid, targetCharData),
  ]);

  const check = evaluatePointProximity({
    playerPos: actorPos,
    playerZone: actorZone,
    targetPos,
    targetZone,
    baseRadiusMeters,
    extraToleranceMeters,
  });

  if (!check.ok) {
    throw new HttpsError(
      'failed-precondition',
      customErrorMessage ||
        `Terlalu jauh dari target (${Math.round(check.distanceMeters)}m). Dekati hingga <= ${Math.round(baseRadiusMeters)}m.`
    );
  }

  return {
    distanceMeters: check.distanceMeters,
    allowedRadiusMeters: check.allowedRadiusMeters,
  };
}
