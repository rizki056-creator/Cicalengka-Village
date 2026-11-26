import balanceJson from '../config/balance.json';
import interactionLocationsJson from '../config/interactionLocations.json';
import interiorsJson from '../config/interiors.json';
import propertyDoorsJson from '../config/propertyDoors.json';

export interface StaticLocationEntry {
  zone: string;
  label: string;
  x: number;
  z: number;
  doorX: number;
  doorZ: number;
}

export interface PropertyDoorSpec {
  zone: string;
  x: number;
  z: number;
  doorX: number;
  doorZ: number;
  width: number;
  depth: number;
}

export interface DynamicLocationTarget {
  id: string;
  label: string;
  zone?: string;
  x: number;
  z: number;
  doorX?: number;
  doorZ?: number;
  radius?: number;
}

export interface NearLocationMatch {
  locationId: string;
  label: string;
  distanceMeters: number;
  allowedRadiusMeters: number;
  pos: { x: number; z: number };
}

export const INTERACTION_RADII_CONFIG = interactionLocationsJson as {
  interactRadiusMeters: number;
  hysteresisMeters: number;
  npcInteractRadiusMeters: number;
  locations: Record<string, StaticLocationEntry>;
};

export const SHARED_INTERACT_RADIUS_METERS = Number(
  INTERACTION_RADII_CONFIG.interactRadiusMeters ?? 9.5
);
export const INTERACT_HYSTERESIS_METERS = Number(
  INTERACTION_RADII_CONFIG.hysteresisMeters ?? 2.0
);
export const NPC_INTERACT_RADIUS_METERS = Number(
  INTERACTION_RADII_CONFIG.npcInteractRadiusMeters ?? 4.5
);
export const SENSOR_MARGIN_METERS = Number(
  balanceJson.interaction?.sensorMarginMeters ?? 0.4
);
export const SERVER_DISTANCE_TOLERANCE_METERS = Number(
  balanceJson.interaction?.serverDistanceToleranceMeters ?? 2.2
);

const PROPERTY_DOORS = propertyDoorsJson as Record<string, PropertyDoorSpec>;
const INTERIOR_BUILDINGS = interiorsJson.buildings as Array<{
  id: string;
  locationId: string;
  zone: string;
}>;

export function pureDistance2D(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return Math.sqrt(dx * dx + dz * dz);
}

export function parseInteriorBaseBuildingId(roomId: string): string {
  const idx = roomId.indexOf('__i');
  return idx >= 0 ? roomId.slice(0, idx) : roomId;
}

export function getStaticLocation(locationId: string): StaticLocationEntry | null {
  return INTERACTION_RADII_CONFIG.locations[locationId] ?? null;
}

export function getPropertyDoorSpec(
  id: string,
  builtFromPlotId?: string | null
): PropertyDoorSpec | null {
  if (PROPERTY_DOORS[id]) return PROPERTY_DOORS[id];
  if (builtFromPlotId && PROPERTY_DOORS[builtFromPlotId]) {
    return PROPERTY_DOORS[builtFromPlotId];
  }
  return null;
}

export function getServerDistanceBudget(
  baseRadiusMeters = SHARED_INTERACT_RADIUS_METERS,
  extraToleranceMeters = 0
): number {
  return Math.max(0.5, baseRadiusMeters) + SERVER_DISTANCE_TOLERANCE_METERS + Math.max(0, extraToleranceMeters);
}

export function getNpcServerMaxDistance(extraWalkAllowanceMeters = 0): number {
  // NPC berjalan secara deterministik di jadwalnya: gabungkan radius NPC + toleransi dialog/histeresis + toleransi latensi RTDB
  return (
    NPC_INTERACT_RADIUS_METERS +
    SENSOR_MARGIN_METERS +
    INTERACT_HYSTERESIS_METERS +
    SERVER_DISTANCE_TOLERANCE_METERS +
    Math.max(0, extraWalkAllowanceMeters)
  );
}

export function buildDynamicPropertyTarget(
  id: string,
  propData: Record<string, unknown>,
  labelOverride?: string,
  radiusPadding = 4.8
): DynamicLocationTarget {
  const staticLot = getStaticLocation(id);
  const builtFromPlotId =
    typeof propData.builtFromPlotId === 'string' ? propData.builtFromPlotId : null;
  const doorSpec = getPropertyDoorSpec(id, builtFromPlotId);
  const pos = ((propData.position as { x?: number; z?: number } | undefined) || {});
  const size = ((propData.size as { width?: number; depth?: number } | undefined) || {});
  const x = Number(pos.x ?? staticLot?.x ?? doorSpec?.x ?? 0);
  const z = Number(pos.z ?? staticLot?.z ?? doorSpec?.z ?? 0);
  const w = Number(size.width ?? doorSpec?.width ?? 6);
  const d = Number(size.depth ?? doorSpec?.depth ?? 6);
  const radius = Math.max(SHARED_INTERACT_RADIUS_METERS, Math.max(w, d) / 2 + radiusPadding);

  const rotY = Number(propData.rotationY ?? 0);
  const frontDist = Math.max(2.5, d / 2 + 1.2);
  const defaultDoorX = Math.abs(rotY) > 1e-5 ? x + Math.sin(rotY) * frontDist : x;
  const defaultDoorZ = Math.abs(rotY) > 1e-5 ? z + Math.cos(rotY) * frontDist : z + frontDist;

  return {
    id,
    label: labelOverride || String(propData.name || staticLot?.label || id),
    zone: String(propData.zone || staticLot?.zone || doorSpec?.zone || 'cicalengka'),
    x,
    z,
    doorX: staticLot?.doorX ?? doorSpec?.doorX ?? defaultDoorX,
    doorZ: staticLot?.doorZ ?? doorSpec?.doorZ ?? defaultDoorZ,
    radius,
  };
}

export function buildDynamicLandPlotTarget(
  id: string,
  plotData: Record<string, unknown>
): DynamicLocationTarget {
  const staticLot = getStaticLocation(id);
  const doorSpec = getPropertyDoorSpec(id, null);
  const pos = ((plotData.position as { x?: number; z?: number } | undefined) || {});
  const size = ((plotData.size as { width?: number; depth?: number } | undefined) || {});
  const x = Number(pos.x ?? staticLot?.x ?? doorSpec?.x ?? 0);
  const z = Number(pos.z ?? staticLot?.z ?? doorSpec?.z ?? 0);
  const w = Number(size.width ?? doorSpec?.width ?? 8);
  const d = Number(size.depth ?? doorSpec?.depth ?? 8);
  const radius = Math.max(SHARED_INTERACT_RADIUS_METERS, Math.max(w, d) / 2 + 4.5);
  const rotY = Number(plotData.rotationY ?? 0);
  const frontDist = Math.max(2.0, d / 2 + 1.0);
  const defaultDoorX = Math.abs(rotY) > 1e-5 ? x + Math.sin(rotY) * frontDist : x;
  const defaultDoorZ = Math.abs(rotY) > 1e-5 ? z + Math.cos(rotY) * frontDist : z;

  return {
    id,
    label: String(plotData.name || staticLot?.label || id),
    zone: String(plotData.zone || staticLot?.zone || doorSpec?.zone || 'cicalengka'),
    x,
    z,
    doorX: staticLot?.doorX ?? doorSpec?.doorX ?? defaultDoorX,
    doorZ: staticLot?.doorZ ?? doorSpec?.doorZ ?? defaultDoorZ,
    radius,
  };
}

export function resolveInteriorWorldAnchor(
  currentInteriorId: unknown,
  playerZone: string,
  lastOutsidePosition?: { x?: unknown; z?: unknown; zone?: unknown } | null
): { x: number; z: number; locationId: string | null } | null {
  if (typeof currentInteriorId !== 'string' || !currentInteriorId.trim()) {
    return null;
  }
  const baseBuildingId = parseInteriorBaseBuildingId(currentInteriorId.trim());
  const buildingDef = INTERIOR_BUILDINGS.find((b) => b.id === baseBuildingId) ?? null;
  const locationId = buildingDef?.locationId ?? null;
  const staticLoc = locationId ? getStaticLocation(locationId) : null;

  if (
    lastOutsidePosition &&
    typeof lastOutsidePosition.x === 'number' &&
    Number.isFinite(lastOutsidePosition.x) &&
    typeof lastOutsidePosition.z === 'number' &&
    Number.isFinite(lastOutsidePosition.z)
  ) {
    const outZone = typeof lastOutsidePosition.zone === 'string' ? lastOutsidePosition.zone : playerZone;
    if (outZone === playerZone) {
      return {
        x: lastOutsidePosition.x,
        z: lastOutsidePosition.z,
        locationId,
      };
    }
  }

  if (staticLoc && staticLoc.zone === playerZone) {
    return {
      x: staticLoc.doorX,
      z: staticLoc.doorZ,
      locationId,
    };
  }

  return null;
}

export function resolveEffectiveWorldPos(params: {
  playerZone: string;
  currentInteriorId?: unknown;
  lastOutsidePosition?: { x?: unknown; z?: unknown; zone?: unknown } | null;
  lastPosition?: { x?: unknown; z?: unknown } | null;
  rtdbPos?: { x?: unknown; z?: unknown; currentZone?: unknown; zone?: unknown } | null;
}): { x: number; z: number; insideLocationId: string | null } {
  const interiorAnchor = resolveInteriorWorldAnchor(
    params.currentInteriorId,
    params.playerZone,
    params.lastOutsidePosition
  );
  if (interiorAnchor) {
    return {
      x: interiorAnchor.x,
      z: interiorAnchor.z,
      insideLocationId: interiorAnchor.locationId,
    };
  }

  const rtdb = params.rtdbPos;
  const rtdbZone =
    typeof rtdb?.currentZone === 'string'
      ? rtdb.currentZone
      : typeof rtdb?.zone === 'string'
        ? rtdb.zone
        : null;
  const rtdbZoneMatches = !rtdbZone || rtdbZone === params.playerZone;

  if (
    rtdb &&
    rtdbZoneMatches &&
    typeof rtdb.x === 'number' &&
    Number.isFinite(rtdb.x) &&
    typeof rtdb.z === 'number' &&
    Number.isFinite(rtdb.z)
  ) {
    return { x: rtdb.x, z: rtdb.z, insideLocationId: null };
  }

  const lp = params.lastPosition;
  const x = typeof lp?.x === 'number' && Number.isFinite(lp.x) ? lp.x : 999;
  const z = typeof lp?.z === 'number' && Number.isFinite(lp.z) ? lp.z : 999;
  return { x, z, insideLocationId: null };
}

export function evaluateLocationProximity(params: {
  pos: { x: number; z: number };
  playerZone: string;
  insideLocationId?: string | null;
  locationIds: string[];
  dynamicTargets?: DynamicLocationTarget[];
  extraToleranceMeters?: number;
}): {
  matched: NearLocationMatch | null;
  targetLabels: string[];
} {
  const candidates: Array<{
    id: string;
    label: string;
    zone: string;
    x: number;
    z: number;
    doorX: number;
    doorZ: number;
    radius: number;
  }> = [];

  for (const id of params.locationIds) {
    const entry = getStaticLocation(id);
    if (entry) {
      candidates.push({
        id,
        label: entry.label,
        zone: entry.zone,
        x: entry.x,
        z: entry.z,
        doorX: entry.doorX,
        doorZ: entry.doorZ,
        radius: SHARED_INTERACT_RADIUS_METERS,
      });
    }
  }

  for (const dyn of params.dynamicTargets ?? []) {
    candidates.push({
      id: dyn.id,
      label: dyn.label,
      zone: dyn.zone || 'cicalengka',
      x: dyn.x,
      z: dyn.z,
      doorX: dyn.doorX ?? dyn.x,
      doorZ: dyn.doorZ ?? dyn.z,
      radius: dyn.radius ?? SHARED_INTERACT_RADIUS_METERS,
    });
  }

  let bestMatch: NearLocationMatch | null = null;
  const targetLabels: string[] = [];

  for (const c of candidates) {
    if (!targetLabels.includes(c.label)) targetLabels.push(c.label);
    if (c.zone !== params.playerZone) continue;

    // Jika pemain sah sedang berada di dalam interior bangunan target, izinkan langsung pada pintu
    const allowedRadius = getServerDistanceBudget(c.radius, params.extraToleranceMeters ?? 0);
    if (params.insideLocationId && params.insideLocationId === c.id) {
      return {
        matched: {
          locationId: c.id,
          label: c.label,
          distanceMeters: 0,
          allowedRadiusMeters: allowedRadius,
          pos: params.pos,
        },
        targetLabels,
      };
    }

    const distDoor = pureDistance2D(params.pos.x, params.pos.z, c.doorX, c.doorZ);
    const distCenter = pureDistance2D(params.pos.x, params.pos.z, c.x, c.z);
    const effectiveDist = Math.min(distDoor, distCenter);

    if (effectiveDist <= allowedRadius) {
      if (!bestMatch || effectiveDist < bestMatch.distanceMeters) {
        bestMatch = {
          locationId: c.id,
          label: c.label,
          distanceMeters: effectiveDist,
          allowedRadiusMeters: allowedRadius,
          pos: params.pos,
        };
      }
    }
  }

  return { matched: bestMatch, targetLabels };
}

export function evaluatePointProximity(params: {
  playerPos: { x: number; z: number };
  playerZone: string;
  targetPos: { x: number; z: number };
  targetZone?: string;
  baseRadiusMeters: number;
  extraToleranceMeters?: number;
}): {
  ok: boolean;
  sameZone: boolean;
  distanceMeters: number;
  allowedRadiusMeters: number;
} {
  const targetZone = params.targetZone || 'cicalengka';
  const sameZone = params.playerZone === targetZone;
  const dist = pureDistance2D(
    params.playerPos.x,
    params.playerPos.z,
    params.targetPos.x,
    params.targetPos.z
  );
  const allowedRadiusMeters = getServerDistanceBudget(
    params.baseRadiusMeters,
    params.extraToleranceMeters ?? 0
  );
  return {
    ok: sameZone && dist <= allowedRadiusMeters,
    sameZone,
    distanceMeters: dist,
    allowedRadiusMeters,
  };
}
