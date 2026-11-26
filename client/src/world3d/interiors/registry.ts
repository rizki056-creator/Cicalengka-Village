import housingJson from '../../../../functions/src/config/housing.json';
import interactionLocationsJson from '../../../../functions/src/config/interactionLocations.json';
import interiorsJson from '../../../../functions/src/config/interiors.json';
import type {
  BuildingAccessRule,
  CharacterDoc,
  ExteriorOnlyObjectDef,
  InteriorBuildingDef,
  InteriorCategory,
  InteriorTemplateId,
  ZoneId,
} from '../../types/game';
import { findLotPlacement } from '../layout/layoutHelpers';

interface RawBuildingEntry {
  id: string;
  name: string;
  category: InteriorCategory;
  templateId: InteriorTemplateId;
  locationId: string;
  zone: ZoneId;
  accessRule: BuildingAccessRule;
  openHoursSource?: string;
  maxCapacity?: number;
}

interface RawStaticLocation {
  zone: string;
  label: string;
  x: number;
  z: number;
  doorX?: number;
  doorZ?: number;
}

const STATIC_LOCATIONS = (
  interactionLocationsJson as {
    interactRadiusMeters: number;
    locations: Record<string, RawStaticLocation>;
  }
).locations;

export const SHARED_BUILDING_ENTER_RADIUS_METERS: number =
  (interactionLocationsJson as { interactRadiusMeters: number }).interactRadiusMeters || 9.5;

export const BUILDING_ENTRANCE_RING_RADIUS = 1.65;
export const BUILDING_DOOR_PROMPT_RADIUS = 3.2;

export const MAX_PLAYERS_PER_ROOM_INSTANCE: number =
  (interiorsJson as { maxPlayersPerRoomInstance?: number }).maxPlayersPerRoomInstance ?? 16;

export const EXTERIOR_ONLY_OBJECTS: ExteriorOnlyObjectDef[] = (
  interiorsJson as { exteriorOnlyObjects?: ExteriorOnlyObjectDef[] }
).exteriorOnlyObjects ?? [];

export const ENTERABLE_BUILDINGS: InteriorBuildingDef[] = (
  (interiorsJson as { buildings: RawBuildingEntry[] }).buildings ?? []
).map((entry) => {
  const lotPlacement = entry.zone === 'cicalengka' ? findLotPlacement(entry.locationId) : null;
  const staticLoc = STATIC_LOCATIONS[entry.locationId];

  const buildingX = lotPlacement?.x ?? staticLoc?.x ?? 0;
  const buildingZ = lotPlacement?.z ?? staticLoc?.z ?? 0;
  const entranceX = lotPlacement?.door.x ?? staticLoc?.doorX ?? buildingX;
  const entranceZ = lotPlacement?.door.z ?? staticLoc?.doorZ ?? buildingZ;

  return {
    id: entry.id,
    name: entry.name,
    category: entry.category,
    templateId: entry.templateId,
    locationId: entry.locationId,
    zone: entry.zone,
    accessRule: entry.accessRule,
    openHoursSource: entry.openHoursSource,
    maxCapacity: entry.maxCapacity ?? MAX_PLAYERS_PER_ROOM_INSTANCE,
    entrance: {
      x: entranceX,
      z: entranceZ,
      buildingX,
      buildingZ,
      radius: SHARED_BUILDING_ENTER_RADIUS_METERS,
    },
  };
});

const BUILDING_BY_ID = new Map<string, InteriorBuildingDef>(
  ENTERABLE_BUILDINGS.map((b) => [b.id, b])
);

export function parseBaseBuildingId(roomOrBuildingId: string): string {
  const idx = roomOrBuildingId.indexOf('__i');
  return idx >= 0 ? roomOrBuildingId.slice(0, idx) : roomOrBuildingId;
}

export function getBuildingDef(roomOrBuildingId: string | null | undefined): InteriorBuildingDef | null {
  if (!roomOrBuildingId) return null;
  const baseId = parseBaseBuildingId(roomOrBuildingId);
  return BUILDING_BY_ID.get(baseId) ?? null;
}

export function isShelterOpenAtHour(hour: number): boolean {
  const { openStartHour, openEndHour } = housingJson.homelessSettings.shelter;
  return openStartHour > openEndHour
    ? hour >= openStartHour || hour < openEndHour
    : hour >= openStartHour && hour < openEndHour;
}

export function checkBuildingAccess(
  buildingId: string,
  character: CharacterDoc | null | undefined,
  gameHour: number
): { allowed: boolean; reason?: string } {
  const def = getBuildingDef(buildingId);
  if (!def) {
    return { allowed: false, reason: 'Bangunan tidak memiliki interior yang tersedia.' };
  }
  if (!character) {
    return { allowed: false, reason: 'Login diperlukan untuk memasuki bangunan.' };
  }
  if (character.sentence?.active && def.id !== 'polsek') {
    return { allowed: false, reason: 'Tahanan tidak diperbolehkan keluar dari area Polsek.' };
  }
  if (def.accessRule === 'scheduled' && def.openHoursSource === 'housing.homelessSettings.shelter') {
    if (!isShelterOpenAtHour(gameHour)) {
      const { openStartHour, openEndHour } = housingJson.homelessSettings.shelter;
      return {
        allowed: false,
        reason: `${def.name} hanya menerima warga pukul ${String(openStartHour).padStart(2, '0')}:00–${String(openEndHour).padStart(2, '0')}:00.`,
      };
    }
  }
  if (def.accessRule === 'owner_tenant' && (Boolean(character.homeless) || !character.currentHomeId)) {
    return {
      allowed: false,
      reason: `${def.name} bukan kontrakan gratis. Sewa atau beli hunian terlebih dahulu.`,
    };
  }
  return { allowed: true };
}

export function findNearbyEnterableBuilding(
  x: number,
  z: number,
  zone: ZoneId,
  radiusOverride = BUILDING_DOOR_PROMPT_RADIUS
): { building: InteriorBuildingDef; distanceMeters: number } | null {
  let nearest: { building: InteriorBuildingDef; distanceMeters: number } | null = null;
  for (const building of ENTERABLE_BUILDINGS) {
    if (building.zone !== zone) continue;
    const dist = Math.hypot(x - building.entrance.x, z - building.entrance.z);
    if (dist <= radiusOverride && (!nearest || dist < nearest.distanceMeters)) {
      nearest = { building, distanceMeters: dist };
    }
  }
  return nearest;
}
