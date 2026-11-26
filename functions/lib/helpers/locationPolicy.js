"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SERVER_DISTANCE_TOLERANCE_METERS = exports.SENSOR_MARGIN_METERS = exports.NPC_INTERACT_RADIUS_METERS = exports.INTERACT_HYSTERESIS_METERS = exports.SHARED_INTERACT_RADIUS_METERS = exports.INTERACTION_RADII_CONFIG = void 0;
exports.pureDistance2D = pureDistance2D;
exports.parseInteriorBaseBuildingId = parseInteriorBaseBuildingId;
exports.getStaticLocation = getStaticLocation;
exports.getPropertyDoorSpec = getPropertyDoorSpec;
exports.getServerDistanceBudget = getServerDistanceBudget;
exports.getNpcServerMaxDistance = getNpcServerMaxDistance;
exports.buildDynamicPropertyTarget = buildDynamicPropertyTarget;
exports.buildDynamicLandPlotTarget = buildDynamicLandPlotTarget;
exports.resolveInteriorWorldAnchor = resolveInteriorWorldAnchor;
exports.resolveEffectiveWorldPos = resolveEffectiveWorldPos;
exports.evaluateLocationProximity = evaluateLocationProximity;
exports.evaluatePointProximity = evaluatePointProximity;
const balance_json_1 = __importDefault(require("../config/balance.json"));
const interactionLocations_json_1 = __importDefault(require("../config/interactionLocations.json"));
const interiors_json_1 = __importDefault(require("../config/interiors.json"));
const propertyDoors_json_1 = __importDefault(require("../config/propertyDoors.json"));
exports.INTERACTION_RADII_CONFIG = interactionLocations_json_1.default;
exports.SHARED_INTERACT_RADIUS_METERS = Number(exports.INTERACTION_RADII_CONFIG.interactRadiusMeters ?? 9.5);
exports.INTERACT_HYSTERESIS_METERS = Number(exports.INTERACTION_RADII_CONFIG.hysteresisMeters ?? 2.0);
exports.NPC_INTERACT_RADIUS_METERS = Number(exports.INTERACTION_RADII_CONFIG.npcInteractRadiusMeters ?? 4.5);
exports.SENSOR_MARGIN_METERS = Number(balance_json_1.default.interaction?.sensorMarginMeters ?? 0.4);
exports.SERVER_DISTANCE_TOLERANCE_METERS = Number(balance_json_1.default.interaction?.serverDistanceToleranceMeters ?? 2.2);
const PROPERTY_DOORS = propertyDoors_json_1.default;
const INTERIOR_BUILDINGS = interiors_json_1.default.buildings;
function pureDistance2D(ax, az, bx, bz) {
    const dx = ax - bx;
    const dz = az - bz;
    return Math.sqrt(dx * dx + dz * dz);
}
function parseInteriorBaseBuildingId(roomId) {
    const idx = roomId.indexOf('__i');
    return idx >= 0 ? roomId.slice(0, idx) : roomId;
}
function getStaticLocation(locationId) {
    return exports.INTERACTION_RADII_CONFIG.locations[locationId] ?? null;
}
function getPropertyDoorSpec(id, builtFromPlotId) {
    if (PROPERTY_DOORS[id])
        return PROPERTY_DOORS[id];
    if (builtFromPlotId && PROPERTY_DOORS[builtFromPlotId]) {
        return PROPERTY_DOORS[builtFromPlotId];
    }
    return null;
}
function getServerDistanceBudget(baseRadiusMeters = exports.SHARED_INTERACT_RADIUS_METERS, extraToleranceMeters = 0) {
    return Math.max(0.5, baseRadiusMeters) + exports.SERVER_DISTANCE_TOLERANCE_METERS + Math.max(0, extraToleranceMeters);
}
function getNpcServerMaxDistance(extraWalkAllowanceMeters = 0) {
    // NPC berjalan secara deterministik di jadwalnya: gabungkan radius NPC + toleransi dialog/histeresis + toleransi latensi RTDB
    return (exports.NPC_INTERACT_RADIUS_METERS +
        exports.SENSOR_MARGIN_METERS +
        exports.INTERACT_HYSTERESIS_METERS +
        exports.SERVER_DISTANCE_TOLERANCE_METERS +
        Math.max(0, extraWalkAllowanceMeters));
}
function buildDynamicPropertyTarget(id, propData, labelOverride, radiusPadding = 4.8) {
    const staticLot = getStaticLocation(id);
    const builtFromPlotId = typeof propData.builtFromPlotId === 'string' ? propData.builtFromPlotId : null;
    const doorSpec = getPropertyDoorSpec(id, builtFromPlotId);
    const pos = (propData.position || {});
    const size = (propData.size || {});
    const x = Number(pos.x ?? staticLot?.x ?? doorSpec?.x ?? 0);
    const z = Number(pos.z ?? staticLot?.z ?? doorSpec?.z ?? 0);
    const w = Number(size.width ?? doorSpec?.width ?? 6);
    const d = Number(size.depth ?? doorSpec?.depth ?? 6);
    const radius = Math.max(exports.SHARED_INTERACT_RADIUS_METERS, Math.max(w, d) / 2 + radiusPadding);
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
function buildDynamicLandPlotTarget(id, plotData) {
    const staticLot = getStaticLocation(id);
    const doorSpec = getPropertyDoorSpec(id, null);
    const pos = (plotData.position || {});
    const size = (plotData.size || {});
    const x = Number(pos.x ?? staticLot?.x ?? doorSpec?.x ?? 0);
    const z = Number(pos.z ?? staticLot?.z ?? doorSpec?.z ?? 0);
    const w = Number(size.width ?? doorSpec?.width ?? 8);
    const d = Number(size.depth ?? doorSpec?.depth ?? 8);
    const radius = Math.max(exports.SHARED_INTERACT_RADIUS_METERS, Math.max(w, d) / 2 + 4.5);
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
function resolveInteriorWorldAnchor(currentInteriorId, playerZone, lastOutsidePosition) {
    if (typeof currentInteriorId !== 'string' || !currentInteriorId.trim()) {
        return null;
    }
    const baseBuildingId = parseInteriorBaseBuildingId(currentInteriorId.trim());
    const buildingDef = INTERIOR_BUILDINGS.find((b) => b.id === baseBuildingId) ?? null;
    const locationId = buildingDef?.locationId ?? null;
    const staticLoc = locationId ? getStaticLocation(locationId) : null;
    if (lastOutsidePosition &&
        typeof lastOutsidePosition.x === 'number' &&
        Number.isFinite(lastOutsidePosition.x) &&
        typeof lastOutsidePosition.z === 'number' &&
        Number.isFinite(lastOutsidePosition.z)) {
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
function resolveEffectiveWorldPos(params) {
    const interiorAnchor = resolveInteriorWorldAnchor(params.currentInteriorId, params.playerZone, params.lastOutsidePosition);
    if (interiorAnchor) {
        return {
            x: interiorAnchor.x,
            z: interiorAnchor.z,
            insideLocationId: interiorAnchor.locationId,
        };
    }
    const rtdb = params.rtdbPos;
    const rtdbZone = typeof rtdb?.currentZone === 'string'
        ? rtdb.currentZone
        : typeof rtdb?.zone === 'string'
            ? rtdb.zone
            : null;
    const rtdbZoneMatches = !rtdbZone || rtdbZone === params.playerZone;
    if (rtdb &&
        rtdbZoneMatches &&
        typeof rtdb.x === 'number' &&
        Number.isFinite(rtdb.x) &&
        typeof rtdb.z === 'number' &&
        Number.isFinite(rtdb.z)) {
        return { x: rtdb.x, z: rtdb.z, insideLocationId: null };
    }
    const lp = params.lastPosition;
    const x = typeof lp?.x === 'number' && Number.isFinite(lp.x) ? lp.x : 999;
    const z = typeof lp?.z === 'number' && Number.isFinite(lp.z) ? lp.z : 999;
    return { x, z, insideLocationId: null };
}
function evaluateLocationProximity(params) {
    const candidates = [];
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
                radius: exports.SHARED_INTERACT_RADIUS_METERS,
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
            radius: dyn.radius ?? exports.SHARED_INTERACT_RADIUS_METERS,
        });
    }
    let bestMatch = null;
    const targetLabels = [];
    for (const c of candidates) {
        if (!targetLabels.includes(c.label))
            targetLabels.push(c.label);
        if (c.zone !== params.playerZone)
            continue;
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
function evaluatePointProximity(params) {
    const targetZone = params.targetZone || 'cicalengka';
    const sameZone = params.playerZone === targetZone;
    const dist = pureDistance2D(params.playerPos.x, params.playerPos.z, params.targetPos.x, params.targetPos.z);
    const allowedRadiusMeters = getServerDistanceBudget(params.baseRadiusMeters, params.extraToleranceMeters ?? 0);
    return {
        ok: sameZone && dist <= allowedRadiusMeters,
        sameZone,
        distanceMeters: dist,
        allowedRadiusMeters,
    };
}
//# sourceMappingURL=locationPolicy.js.map