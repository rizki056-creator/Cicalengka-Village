import type { MutableRefObject } from 'react';
import * as THREE from 'three';
import type {
  FurniturePlacement,
  InteriorTemplateDef,
} from '../types/game';
import {
  getRotatedSize,
  gridToInteriorWorld,
  INTERIOR_TILE_SIZE,
} from './FurnitureModels3D';
import type {
  InteriorBoxColliderSpec,
  InteriorColliderBundle,
} from './interiors/InteriorColliderBuilder';
import {
  INTERIOR_PHYSICS_CONFIG,
  PLAYER_CAPSULE_CONFIG,
} from './physicsConfig';

export interface BoxObstacle2D {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
}

export interface ExitZoneExclusion {
  x: number;
  z: number;
  /** Jarak radial minimum dari (x, z) agar aman di luar zona tombol keluar */
  minRadius?: number;
  /** Kotak sensor pintu keluar bila berbentuk box (sudah termasuk margin sentuh aktif) */
  halfW?: number;
  halfD?: number;
}

/**
 * Menghasilkan daftar collider kotak untuk setiap furnitur yang terpasang di interior hunian.
 */
export function buildResidentialFurnitureColliders(
  furniture: FurniturePlacement[],
  cols: number,
  rows: number
): InteriorBoxColliderSpec[] {
  const height = INTERIOR_PHYSICS_CONFIG.furnitureColliderHeight;
  const inset = INTERIOR_PHYSICS_CONFIG.furnitureColliderInset;

  return furniture.map((item) => {
    const { w, d } = getRotatedSize(item.furnitureId, item.rot);
    const [wx, , wz] = gridToInteriorWorld(item.gx, item.gz, w, d, cols, rows);
    const halfW = Math.max(0.18, (w * INTERIOR_TILE_SIZE) / 2 - inset);
    const halfD = Math.max(0.18, (d * INTERIOR_TILE_SIZE) / 2 - inset);
    return {
      id: `furn_${item.instanceId}`,
      center: [wx, height / 2, wz],
      halfExtents: [halfW, height / 2, halfD],
    };
  });
}

function isPointBlockedByObstacles(
  x: number,
  z: number,
  obstacles: BoxObstacle2D[],
  clearance: number
): boolean {
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i];
    if (
      Math.abs(x - ob.x) < ob.halfW + clearance &&
      Math.abs(z - ob.z) < ob.halfD + clearance
    ) {
      return true;
    }
  }
  return false;
}

function isPointInsideExitExclusion(
  x: number,
  z: number,
  exitZone: ExitZoneExclusion | null | undefined
): boolean {
  if (!exitZone) return false;
  if (typeof exitZone.minRadius === 'number') {
    if (Math.hypot(x - exitZone.x, z - exitZone.z) < exitZone.minRadius) {
      return true;
    }
  }
  if (typeof exitZone.halfW === 'number' && typeof exitZone.halfD === 'number') {
    if (
      Math.abs(x - exitZone.x) < exitZone.halfW &&
      Math.abs(z - exitZone.z) < exitZone.halfD
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Menentukan titik spawn (x, z) yang bebas tabrakan dengan furnitur/prop
 * dan tidak berada di atas zona sensor pintu keluar.
 */
export function resolveSafeInteriorSpawn(params: {
  preferredX: number;
  preferredZ: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  obstacles: BoxObstacle2D[];
  exitZone?: ExitZoneExclusion | null;
  capsuleClearance?: number;
}): { x: number; z: number } {
  const {
    preferredX,
    preferredZ,
    minX,
    maxX,
    minZ,
    maxZ,
    obstacles,
    exitZone = null,
    capsuleClearance = PLAYER_CAPSULE_CONFIG.radius +
      INTERIOR_PHYSICS_CONFIG.furnitureSpawnClearanceMeters,
  } = params;

  const clampX = (v: number) => Math.min(maxX, Math.max(minX, v));
  const clampZ = (v: number) => Math.min(maxZ, Math.max(minZ, v));

  const prefX = clampX(preferredX);
  const prefZ = clampZ(preferredZ);

  if (
    !isPointBlockedByObstacles(prefX, prefZ, obstacles, capsuleClearance) &&
    !isPointInsideExitExclusion(prefX, prefZ, exitZone)
  ) {
    return { x: Number(prefX.toFixed(3)), z: Number(prefZ.toFixed(3)) };
  }

  // Cari titik terdekat yang valid dalam grid halus (step 0.45 m)
  const step = 0.45;
  let best: { x: number; z: number; score: number } | null = null;
  for (let gx = minX; gx <= maxX + 1e-4; gx += step) {
    for (let gz = minZ; gz <= maxZ + 1e-4; gz += step) {
      const cx = clampX(gx);
      const cz = clampZ(gz);
      if (isPointBlockedByObstacles(cx, cz, obstacles, capsuleClearance)) continue;
      if (isPointInsideExitExclusion(cx, cz, exitZone)) continue;
      const distPref = Math.hypot(cx - prefX, cz - prefZ);
      if (!best || distPref < best.score) {
        best = { x: cx, z: cz, score: distPref };
      }
    }
  }

  if (best) {
    return { x: Number(best.x.toFixed(3)), z: Number(best.z.toFixed(3)) };
  }

  // Fallback jika ruangan sangat padat: pilih yang tidak memblokir obstacle (meski dekat pintu)
  for (let gx = minX; gx <= maxX + 1e-4; gx += step) {
    for (let gz = minZ; gz <= maxZ + 1e-4; gz += step) {
      const cx = clampX(gx);
      const cz = clampZ(gz);
      if (!isPointBlockedByObstacles(cx, cz, obstacles, capsuleClearance)) {
        return { x: Number(cx.toFixed(3)), z: Number(cz.toFixed(3)) };
      }
    }
  }

  return { x: Number(prefX.toFixed(3)), z: Number(prefZ.toFixed(3)) };
}

/**
 * Menghitung posisi spawn aman [x, y, z] pada interior bangunan publik tertutup.
 * Seluruh spawn ditempatkan di ketinggian lantai aman (`interiorFloorSpawnY`)
 * serta di luar radius sensor pintu keluar & bebas dari prop collider.
 */
export function computeEnclosedSafeSpawn(
  template: InteriorTemplateDef,
  colliders: InteriorColliderBundle,
  isJailedHere: boolean
): [number, number, number] {
  const spawnY = PLAYER_CAPSULE_CONFIG.interiorFloorSpawnY;
  const wallClear = INTERIOR_PHYSICS_CONFIG.wallInnerClearanceMeters;
  const halfW = template.dimensions.width / 2;
  const halfD = template.dimensions.depth / 2;
  const obstacles: BoxObstacle2D[] = colliders.propColliders.map((p) => ({
    x: p.center[0],
    z: p.center[2],
    halfW: p.halfExtents[0],
    halfD: p.halfExtents[2],
  }));

  if (isJailedHere && template.cellZone) {
    const cz = template.cellZone;
    const safeCell = resolveSafeInteriorSpawn({
      preferredX: cz.spawnX,
      preferredZ: cz.spawnZ,
      minX: cz.minX + 0.35,
      maxX: cz.maxX - 0.35,
      minZ: cz.minZ + 0.35,
      maxZ: cz.maxZ - 0.35,
      obstacles,
      exitZone: null,
    });
    return [safeCell.x, spawnY, safeCell.z];
  }

  // Cocokkan dengan geometri sensor pintu di sensorBuilders.ts:
  // sensor center = (door.x, door.z - 0.35), activeDist = exitR + capsuleRadius (0.35) + sensorMargin (0.4)
  const sensorRadius = Math.max(0.85, Math.min(1.4, template.exitRadius - 0.45));
  const sensorCenterZ = template.door.z - 0.35;
  const minClearanceFromSensor =
    sensorRadius +
    PLAYER_CAPSULE_CONFIG.radius +
    0.4 +
    INTERIOR_PHYSICS_CONFIG.spawnExitClearanceMarginMeters;
  const preferredZ = Math.min(
    template.spawn.z,
    sensorCenterZ - minClearanceFromSensor
  );

  const safe = resolveSafeInteriorSpawn({
    preferredX: template.spawn.x,
    preferredZ,
    minX: -halfW + wallClear,
    maxX: halfW - wallClear,
    minZ: -halfD + wallClear,
    maxZ: halfD - wallClear,
    obstacles,
    exitZone: {
      x: template.door.x,
      z: sensorCenterZ,
      minRadius: minClearanceFromSensor,
    },
  });

  return [safe.x, spawnY, safe.z];
}

/**
 * Menyinkronkan target kamera (`playerPosRef`) dari posisi visual mesh yang telah
 * diinterpolasi oleh Rapier pada priority -2, sehingga kamera pada priority 0
 * tidak mengalami stutter akibat membaca `rb.translation()` mentah di 90/120Hz.
 */
export function syncPlayerCameraTargetFromVisual(params: {
  rbPos: { x: number; y: number; z: number };
  visualGroup: THREE.Group | null;
  scratchWorldPos: THREE.Vector3;
  playerPosRef: MutableRefObject<THREE.Vector3>;
  hasInitializedRef: MutableRefObject<boolean>;
  snapDistance: number;
}): { x: number; y: number; z: number } {
  const {
    rbPos,
    visualGroup,
    scratchWorldPos,
    playerPosRef,
    hasInitializedRef,
    snapDistance,
  } = params;

  if (visualGroup) {
    visualGroup.getWorldPosition(scratchWorldPos);
  } else {
    scratchWorldPos.set(rbPos.x, rbPos.y, rbPos.z);
  }

  let vx = scratchWorldPos.x;
  let vy = scratchWorldPos.y;
  let vz = scratchWorldPos.z;

  if (Math.hypot(vx - rbPos.x, vz - rbPos.z) > 0.75 || Math.abs(vy - rbPos.y) > 0.75) {
    vx = rbPos.x;
    vy = rbPos.y;
    vz = rbPos.z;
  }

  if (
    !hasInitializedRef.current ||
    Math.hypot(vx - playerPosRef.current.x, vz - playerPosRef.current.z) > snapDistance
  ) {
    hasInitializedRef.current = true;
  }

  playerPosRef.current.set(vx, vy, vz);
  return { x: vx, y: vy, z: vz };
}
