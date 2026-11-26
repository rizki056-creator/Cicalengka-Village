import { getVehicleModelById } from '../../firebase/vehicleConfigCache';
import type { NpcTrafficPositionEntry } from './NpcTraffic3D';
import type { CulledRemoteVehicle } from './vehicleMultiplayer';

export interface TrafficVehicleHitEvent {
  slotKey: string;
  modelId: string;
  vehicleLabel: string;
  isMotorcycle: boolean;
  plateNumber: string;
  riderName: string;
  speedMps: number;
  damageHealth: number;
  damageMood: number;
  knockVx: number;
  knockVy: number;
  knockVz: number;
  severity: number;
}

export interface PlayerVehicleTrafficBumpEvent {
  slotKey: string;
  vehicleLabel: string;
  plateNumber: string;
  severity: number;
}

function getTrafficVehicleDimensions(modelId: string, isMotorcycle: boolean): {
  width: number;
  length: number;
  label: string;
  isHeavy: boolean;
} {
  const model = getVehicleModelById(modelId);
  if (model) {
    const isHeavy =
      model.subType === 'komersial' ||
      model.subType === 'truk' ||
      model.id.includes('bus') ||
      model.id.includes('truk') ||
      model.id.includes('pickup');
    return {
      width: Math.max(0.62, model.dimensions?.width ?? (isMotorcycle ? 0.72 : 1.75)),
      length: Math.max(1.5, model.dimensions?.length ?? (isMotorcycle ? 1.88 : 4.1)),
      label: model.name,
      isHeavy,
    };
  }
  return {
    width: isMotorcycle ? 0.72 : 1.75,
    length: isMotorcycle ? 1.88 : 4.1,
    label: isMotorcycle ? 'Sepeda Motor' : 'Mobil',
    isHeavy: false,
  };
}

function evaluateObbHit(params: {
  playerX: number;
  playerZ: number;
  playerRadius: number;
  vehX: number;
  vehZ: number;
  vehRotY: number;
  width: number;
  length: number;
}): { hit: boolean; localRight: number; localFwd: number } {
  const dx = params.playerX - params.vehX;
  const dz = params.playerZ - params.vehZ;
  const maxReach = params.length * 0.65 + params.width * 0.5 + params.playerRadius + 0.5;
  if (Math.abs(dx) > maxReach || Math.abs(dz) > maxReach) {
    return { hit: false, localRight: 0, localFwd: 0 };
  }

  // Sesuai konvensi transformasi NpcTraffic3D / Three.js:
  // worldOffset = right(cosY, -sinY) * lx + forward(sinY, cosY) * lz
  const sinY = Math.sin(params.vehRotY);
  const cosY = Math.cos(params.vehRotY);
  const localRight = dx * cosY - dz * sinY;
  const localFwd = dx * sinY + dz * cosY;

  const halfW = params.width * 0.5 + params.playerRadius;
  const halfL = params.length * 0.5 + params.playerRadius;
  return {
    hit: Math.abs(localRight) <= halfW && Math.abs(localFwd) <= halfL,
    localRight,
    localFwd,
  };
}

function normalizeTrafficEntries(params: {
  npcTrafficEntries?: NpcTrafficPositionEntry[];
  npcTrafficMap?: Record<string, NpcTrafficPositionEntry>;
}): Array<NpcTrafficPositionEntry & { resolvedSlotKey: string }> {
  if (Array.isArray(params.npcTrafficEntries)) {
    return params.npcTrafficEntries.map((entry, idx) => ({
      ...entry,
      resolvedSlotKey: entry.slotKey || entry.slotId || `traffic_${idx}`,
    }));
  }
  if (params.npcTrafficMap) {
    return Object.entries(params.npcTrafficMap).map(([key, entry]) => ({
      ...entry,
      resolvedSlotKey: entry.slotKey || entry.slotId || key,
    }));
  }
  return [];
}

/**
 * Deteksi apakah pemain yang sedang berjalan kaki tertabrak mobil/motor lalu lintas NPC
 * maupun kendaraan pemain lain yang melaju cepat.
 */
export function checkTrafficVehicleHitPlayer(params: {
  playerX: number;
  playerY?: number;
  playerZ: number;
  playerRadius?: number;
  minSpeedMps?: number;
  npcTrafficEntries?: NpcTrafficPositionEntry[];
  npcTrafficMap?: Record<string, NpcTrafficPositionEntry>;
  remoteVehicles?: CulledRemoteVehicle[];
}): TrafficVehicleHitEvent | null {
  const playerRadius = params.playerRadius ?? 0.36;
  const minSpeedMps = params.minSpeedMps ?? 1.8;
  const entries = normalizeTrafficEntries(params);

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.yieldStopped) continue;
    const speedMps = Math.abs(entry.speedMps || 0);
    if (speedMps < minSpeedMps) continue;

    const isMotorcycle = Boolean(entry.isMotorcycle || entry.category === 'motorcycle');
    const dims = getTrafficVehicleDimensions(entry.modelId, isMotorcycle);
    const obb = evaluateObbHit({
      playerX: params.playerX,
      playerZ: params.playerZ,
      playerRadius,
      vehX: entry.x,
      vehZ: entry.z,
      vehRotY: entry.rotY,
      width: dims.width,
      length: dims.length,
    });
    if (!obb.hit) continue;

    const sinY = Math.sin(entry.rotY);
    const cosY = Math.cos(entry.rotY);
    const sideSign = obb.localRight >= 0 ? 1 : -1;
    // Dorong menyamping keluar jalur + sedikit terbawa laju depan kendaraan
    const lateralSpeed = Math.max(3.6, Math.min(7.5, 3.2 + speedMps * 0.38)) * sideSign;
    const forwardPush = Math.max(1.8, Math.min(5.8, speedMps * 0.42));
    const knockVx = lateralSpeed * cosY + forwardPush * sinY;
    const knockVz = -lateralSpeed * sinY + forwardPush * cosY;
    const knockVy = isMotorcycle ? 2.4 : 3.4;

    const rawDamage = isMotorcycle
      ? 12 + (speedMps - minSpeedMps) * 2.2
      : dims.isHeavy
        ? 24 + (speedMps - minSpeedMps) * 3.0
        : 18 + (speedMps - minSpeedMps) * 2.6;
    const minDamage = isMotorcycle ? 12 : dims.isHeavy ? 22 : 18;
    const maxDamage = isMotorcycle ? 34 : dims.isHeavy ? 55 : 48;
    const damageHealth = Math.round(Math.max(minDamage, Math.min(maxDamage, rawDamage)));
    const damageMood = Math.round(Math.max(4, Math.min(22, damageHealth * 0.45)));

    return {
      slotKey: entry.resolvedSlotKey,
      modelId: entry.modelId,
      vehicleLabel: dims.label,
      isMotorcycle,
      plateNumber: entry.plateNumber,
      riderName: entry.riderName,
      speedMps: Number(speedMps.toFixed(1)),
      damageHealth,
      damageMood,
      knockVx,
      knockVy,
      knockVz,
      severity: Math.min(1, Math.max(0.28, damageHealth / 45)),
    };
  }

  const remoteList = params.remoteVehicles ?? [];
  for (let i = 0; i < remoteList.length; i++) {
    const rv = remoteList[i].vehicle;
    const speedMps = Math.max(Math.abs(rv.speed || 0), Math.hypot(rv.vx || 0, rv.vz || 0));
    if (speedMps < minSpeedMps) continue;

    const isMotorcycle = rv.category === 'motor';
    const dims = getTrafficVehicleDimensions(rv.modelId, isMotorcycle);
    const obb = evaluateObbHit({
      playerX: params.playerX,
      playerZ: params.playerZ,
      playerRadius,
      vehX: rv.x,
      vehZ: rv.z,
      vehRotY: rv.rotY,
      width: dims.width,
      length: dims.length,
    });
    if (!obb.hit) continue;

    const sinY = Math.sin(rv.rotY);
    const cosY = Math.cos(rv.rotY);
    const sideSign = obb.localRight >= 0 ? 1 : -1;
    const lateralSpeed = Math.max(3.6, Math.min(7.5, 3.2 + speedMps * 0.38)) * sideSign;
    const forwardPush = Math.max(1.8, Math.min(5.8, speedMps * 0.42));
    const knockVx = lateralSpeed * cosY + forwardPush * sinY;
    const knockVz = -lateralSpeed * sinY + forwardPush * cosY;
    const damageHealth = Math.round(
      Math.max(isMotorcycle ? 12 : 18, Math.min(48, (isMotorcycle ? 12 : 18) + (speedMps - minSpeedMps) * 2.4))
    );

    return {
      slotKey: `remote:${rv.vehicleId}`,
      modelId: rv.modelId,
      vehicleLabel: dims.label,
      isMotorcycle,
      plateNumber: rv.plateNumber,
      riderName: rv.driverName || 'Pengemudi',
      speedMps: Number(speedMps.toFixed(1)),
      damageHealth,
      damageMood: Math.round(Math.max(4, Math.min(20, damageHealth * 0.45))),
      knockVx,
      knockVy: isMotorcycle ? 2.4 : 3.2,
      knockVz,
      severity: Math.min(1, Math.max(0.28, damageHealth / 45)),
    };
  }

  return null;
}

/**
 * Deteksi benturan ringan kendaraan yang dikendarai pemain dengan kendaraan lalu lintas NPC.
 */
export function checkPlayerVehicleTrafficBump(params: {
  playerVehX?: number;
  playerVehZ?: number;
  playerSpeedMps?: number;
  playerHalfW?: number;
  playerHalfL?: number;
  vehX?: number;
  vehZ?: number;
  vehSpeedMps?: number;
  vehHalfWidth?: number;
  vehHalfLength?: number;
  npcTrafficEntries?: NpcTrafficPositionEntry[];
  npcTrafficMap?: Record<string, NpcTrafficPositionEntry>;
}): PlayerVehicleTrafficBumpEvent | null {
  const vehX = params.playerVehX ?? params.vehX ?? 0;
  const vehZ = params.playerVehZ ?? params.vehZ ?? 0;
  const speedMps = params.playerSpeedMps ?? params.vehSpeedMps ?? 0;
  const halfW = params.playerHalfW ?? params.vehHalfWidth ?? 0.85;
  const halfL = params.playerHalfL ?? params.vehHalfLength ?? 2.0;

  if (Math.abs(speedMps) < 2.4) return null;
  const playerRadius = Math.max(0.55, Math.min(1.6, (halfW + halfL) * 0.38));
  const entries = normalizeTrafficEntries(params);

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const isMotorcycle = Boolean(entry.isMotorcycle || entry.category === 'motorcycle');
    const dims = getTrafficVehicleDimensions(entry.modelId, isMotorcycle);
    const otherRadius = Math.max(0.55, Math.min(1.8, (dims.width + dims.length) * 0.24));
    const dist = Math.hypot(vehX - entry.x, vehZ - entry.z);
    if (dist <= playerRadius + otherRadius) {
      return {
        slotKey: entry.resolvedSlotKey,
        vehicleLabel: dims.label,
        plateNumber: entry.plateNumber,
        severity: Math.min(1, Math.max(0.3, Math.abs(speedMps) / 14)),
      };
    }
  }
  return null;
}
