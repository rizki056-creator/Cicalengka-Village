import type { PropertyDoc, ZoneId } from '../../types/game';
import { INTERACTION_BALANCE_CONFIG } from '../interactions/sensorTypes';
import { ensureSafeSpawnPosition, findLotPlacement } from '../layout/layoutHelpers';

export interface SafeExteriorExitParams {
  buildingX: number;
  buildingZ: number;
  doorX: number;
  doorZ: number;
  rotY?: number;
  zone?: ZoneId;
  offsetMeters?: number;
  useLayoutSafeCheck?: boolean;
}

export interface SafeExteriorExitResult {
  x: number;
  y: number;
  z: number;
  rotY: number;
}

/**
 * Menghitung titik keluar di dunia luar yang berada di luar radius sensor & lingkaran pintu masuk,
 * sehingga pemain tidak langsung terperangkap di area sensor pintu saat keluar interior.
 */
export function computeSafeExteriorExitPosition(
  params: SafeExteriorExitParams
): SafeExteriorExitResult {
  const {
    buildingX,
    buildingZ,
    doorX,
    doorZ,
    rotY = 0,
    zone = 'cicalengka',
    offsetMeters = INTERACTION_BALANCE_CONFIG.exitOutsideOffsetMeters,
    useLayoutSafeCheck = true,
  } = params;

  const dx = doorX - buildingX;
  const dz = doorZ - buildingZ;
  const len = Math.hypot(dx, dz);

  let dirX: number;
  let dirZ: number;
  if (len > 0.25) {
    dirX = dx / len;
    dirZ = dz / len;
  } else {
    dirX = Math.sin(rotY);
    dirZ = Math.cos(rotY);
    const rotLen = Math.hypot(dirX, dirZ) || 1;
    dirX /= rotLen;
    dirZ /= rotLen;
  }

  const rawX = Number((doorX + dirX * offsetMeters).toFixed(2));
  const rawZ = Number((doorZ + dirZ * offsetMeters).toFixed(2));
  const faceAwayRotY = Number(Math.atan2(dirX, dirZ).toFixed(3));

  if (useLayoutSafeCheck && zone === 'cicalengka') {
    const safe = ensureSafeSpawnPosition({
      x: rawX,
      y: 0.6,
      z: rawZ,
      rotY: faceAwayRotY,
    });
    return {
      x: Number(safe.position.x.toFixed(2)),
      y: Math.max(0.55, Number((safe.position.y ?? 0.6).toFixed(2))),
      z: Number(safe.position.z.toFixed(2)),
      rotY: faceAwayRotY,
    };
  }

  let safeX = rawX;
  let safeZ = rawZ;
  if (zone !== 'cicalengka' && Math.abs(safeX) <= 14.5 && safeZ >= -51.0 && safeZ <= -41.5) {
    safeZ = -40.4;
  }

  return {
    x: safeX,
    y: 0.6,
    z: safeZ,
    rotY: faceAwayRotY,
  };
}

/**
 * Mengambil koordinat pusat bangunan & pintu depan untuk properti atau bisnis warga.
 */
export function resolvePropertyDoorInfo(property: Pick<PropertyDoc, 'id' | 'builtFromPlotId' | 'position' | 'size' | 'rotationY'>): {
  buildingX: number;
  buildingZ: number;
  doorX: number;
  doorZ: number;
  rotY: number;
} {
  const lotPl =
    findLotPlacement(property.id) ??
    (property.builtFromPlotId ? findLotPlacement(property.builtFromPlotId) : null);

  const buildingX = lotPl?.x ?? property.position.x;
  const buildingZ = lotPl?.z ?? property.position.z;
  const rotY = lotPl?.rotY ?? property.rotationY ?? 0;
  const depth = property.size?.depth ?? 6;
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const localZ = depth / 2 + 0.45;
  const doorX = lotPl?.door.x ?? buildingX + localZ * sin;
  const doorZ = lotPl?.door.z ?? buildingZ + localZ * cos;

  return { buildingX, buildingZ, doorX, doorZ, rotY };
}

export type EntryDenyReason = 'entering' | 'debounce' | 'cooldown' | 'already_inside';

export interface EntryAttemptResult {
  allowed: boolean;
  reason?: EntryDenyReason;
  remainingMs?: number;
}

/**
 * Pengaman anti-spam, anti-double-entry, idempotensi, & cooldown pasca-keluar
 * untuk seluruh jalur masuk interior (bangunan publik, rumah, survei, bisnis).
 */
export class EntryFlowGuard {
  private isEntering = false;
  private lastAttemptAtMs = 0;
  private lastExitAtMs = 0;
  private activeTargetKey: string | null = null;

  canAttemptEntry(params: {
    nowMs: number;
    targetKey: string;
    debounceMs?: number;
    reentryCooldownMs?: number;
  }): EntryAttemptResult {
    const {
      nowMs,
      targetKey,
      debounceMs = INTERACTION_BALANCE_CONFIG.entryDebounceMs,
      reentryCooldownMs = INTERACTION_BALANCE_CONFIG.reentryCooldownMs,
    } = params;

    if (this.isEntering) {
      return { allowed: false, reason: 'entering' };
    }
    if (this.activeTargetKey && this.activeTargetKey === targetKey) {
      return { allowed: false, reason: 'already_inside' };
    }
    const elapsedSinceExit = nowMs - this.lastExitAtMs;
    if (this.lastExitAtMs > 0 && elapsedSinceExit < reentryCooldownMs) {
      return {
        allowed: false,
        reason: 'cooldown',
        remainingMs: reentryCooldownMs - elapsedSinceExit,
      };
    }
    const elapsedSinceAttempt = nowMs - this.lastAttemptAtMs;
    if (this.lastAttemptAtMs > 0 && elapsedSinceAttempt < debounceMs) {
      return {
        allowed: false,
        reason: 'debounce',
        remainingMs: debounceMs - elapsedSinceAttempt,
      };
    }
    return { allowed: true };
  }

  beginEnter(nowMs: number): void {
    this.isEntering = true;
    this.lastAttemptAtMs = nowMs;
  }

  endEnter(activeKeyOrNull: string | null): void {
    this.isEntering = false;
    if (activeKeyOrNull) {
      this.activeTargetKey = activeKeyOrNull;
    }
  }

  setActiveTargetKey(key: string | null): void {
    this.activeTargetKey = key;
  }

  markExit(nowMs: number): void {
    this.isEntering = false;
    this.activeTargetKey = null;
    this.lastExitAtMs = nowMs;
  }

  reset(): void {
    this.isEntering = false;
    this.lastAttemptAtMs = 0;
    this.lastExitAtMs = 0;
    this.activeTargetKey = null;
  }
}

/**
 * Menentukan apakah safe-restore sesi bangunan boleh dijalankan saat login/reconnect.
 * Dilarang memicu masuk saat pemain sedang berjalan biasa di dunia.
 */
export function canSafeRestoreBuildingSession(params: {
  uid: string | null | undefined;
  alreadyCheckedUid: string | null;
  currentInteriorId: string | null | undefined;
  exitedRoomId: string | null;
  isEntering: boolean;
  activeBuildingRoomId: string | null | undefined;
}): boolean {
  const {
    uid,
    alreadyCheckedUid,
    currentInteriorId,
    exitedRoomId,
    isEntering,
    activeBuildingRoomId,
  } = params;

  if (!uid || !currentInteriorId) return false;
  if (isEntering) return false;
  if (alreadyCheckedUid === uid) return false;
  if (currentInteriorId === exitedRoomId) return false;
  if (activeBuildingRoomId === currentInteriorId) return false;
  return true;
}
