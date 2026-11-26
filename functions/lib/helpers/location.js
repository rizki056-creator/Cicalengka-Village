"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SHARED_INTERACT_RADIUS_METERS = exports.SERVER_DISTANCE_TOLERANCE_METERS = exports.SENSOR_MARGIN_METERS = exports.NPC_INTERACT_RADIUS_METERS = exports.INTERACTION_RADII_CONFIG = exports.INTERACT_HYSTERESIS_METERS = exports.getStaticLocation = exports.getServerDistanceBudget = exports.getPropertyDoorSpec = exports.getNpcServerMaxDistance = exports.buildDynamicPropertyTarget = exports.buildDynamicLandPlotTarget = void 0;
exports.assertNearLocation = assertNearLocation;
exports.assertNearPoint = assertNearPoint;
exports.assertNearPlayerEntity = assertNearPlayerEntity;
const https_1 = require("firebase-functions/v2/https");
const housing_1 = require("./housing");
const locationPolicy_1 = require("./locationPolicy");
Object.defineProperty(exports, "buildDynamicLandPlotTarget", { enumerable: true, get: function () { return locationPolicy_1.buildDynamicLandPlotTarget; } });
Object.defineProperty(exports, "buildDynamicPropertyTarget", { enumerable: true, get: function () { return locationPolicy_1.buildDynamicPropertyTarget; } });
Object.defineProperty(exports, "getNpcServerMaxDistance", { enumerable: true, get: function () { return locationPolicy_1.getNpcServerMaxDistance; } });
Object.defineProperty(exports, "getPropertyDoorSpec", { enumerable: true, get: function () { return locationPolicy_1.getPropertyDoorSpec; } });
Object.defineProperty(exports, "getServerDistanceBudget", { enumerable: true, get: function () { return locationPolicy_1.getServerDistanceBudget; } });
Object.defineProperty(exports, "getStaticLocation", { enumerable: true, get: function () { return locationPolicy_1.getStaticLocation; } });
Object.defineProperty(exports, "INTERACT_HYSTERESIS_METERS", { enumerable: true, get: function () { return locationPolicy_1.INTERACT_HYSTERESIS_METERS; } });
Object.defineProperty(exports, "INTERACTION_RADII_CONFIG", { enumerable: true, get: function () { return locationPolicy_1.INTERACTION_RADII_CONFIG; } });
Object.defineProperty(exports, "NPC_INTERACT_RADIUS_METERS", { enumerable: true, get: function () { return locationPolicy_1.NPC_INTERACT_RADIUS_METERS; } });
Object.defineProperty(exports, "SENSOR_MARGIN_METERS", { enumerable: true, get: function () { return locationPolicy_1.SENSOR_MARGIN_METERS; } });
Object.defineProperty(exports, "SERVER_DISTANCE_TOLERANCE_METERS", { enumerable: true, get: function () { return locationPolicy_1.SERVER_DISTANCE_TOLERANCE_METERS; } });
Object.defineProperty(exports, "SHARED_INTERACT_RADIUS_METERS", { enumerable: true, get: function () { return locationPolicy_1.SHARED_INTERACT_RADIUS_METERS; } });
/**
 * Helper terpadu sisi server untuk memverifikasi jarak real-time pemain (RTDB / posisi interior / fallback Firestore)
 * terhadap daftar lokasi statis (door/center) atau target dinamis (properti/bisnis/kavling).
 * Seluruh toleransi berasal dari balance.json (serverDistanceToleranceMeters) + extraToleranceMeters.
 */
async function assertNearLocation(rtdb, uid, charData, locationIds, extraToleranceMeters = 0, dynamicTargets = [], customErrorMessage) {
    const pos = await (0, housing_1.getPlayerWorldPos)(rtdb, uid, charData);
    const playerZone = String(charData.currentZone || 'cicalengka');
    const { matched, targetLabels } = (0, locationPolicy_1.evaluateLocationProximity)({
        pos,
        playerZone,
        insideLocationId: pos.insideLocationId,
        locationIds,
        dynamicTargets,
        extraToleranceMeters,
    });
    if (!matched) {
        const labelText = targetLabels.length > 0 ? targetLabels.join(' / ') : 'lokasi yang ditentukan';
        throw new https_1.HttpsError('failed-precondition', customErrorMessage || `Harap datang dan dekati ${labelText} terlebih dahulu.`);
    }
    return matched;
}
/**
 * Verifikasi jarak pemain terhadap satu titik koordinat dunia (misal posisi NPC berjalan atau kendaraan)
 * dengan pengecekan zona dan anggaran jarak berbasis config.
 */
async function assertNearPoint(rtdb, uid, charData, target, customErrorMessage) {
    const pos = await (0, housing_1.getPlayerWorldPos)(rtdb, uid, charData);
    const playerZone = String(charData.currentZone || 'cicalengka');
    const check = (0, locationPolicy_1.evaluatePointProximity)({
        playerPos: pos,
        playerZone,
        targetPos: { x: target.x, z: target.z },
        targetZone: target.zone || 'cicalengka',
        baseRadiusMeters: target.baseRadiusMeters ?? locationPolicy_1.NPC_INTERACT_RADIUS_METERS,
        extraToleranceMeters: target.extraToleranceMeters ?? 0,
    });
    if (!check.sameZone) {
        throw new https_1.HttpsError('failed-precondition', customErrorMessage ||
            `${target.label || 'Target'} berada di zona ${(target.zone || 'cicalengka').toUpperCase()}.`);
    }
    if (!check.ok) {
        throw new https_1.HttpsError('failed-precondition', customErrorMessage ||
            `Terlalu jauh dari ${target.label || 'target'} (${Math.round(check.distanceMeters)}m). Dekati terlebih dahulu.`);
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
async function assertNearPlayerEntity(rtdb, actorUid, actorCharData, targetUid, targetCharData, baseRadiusMeters, extraToleranceMeters = 0, customErrorMessage) {
    const actorZone = String(actorCharData.currentZone || 'cicalengka');
    const targetZone = String(targetCharData.currentZone || 'cicalengka');
    if (actorZone !== targetZone) {
        throw new https_1.HttpsError('failed-precondition', customErrorMessage || `Target berada di zona berbeda (${targetZone.toUpperCase()}).`);
    }
    const [actorPos, targetPos] = await Promise.all([
        (0, housing_1.getPlayerWorldPos)(rtdb, actorUid, actorCharData),
        (0, housing_1.getPlayerWorldPos)(rtdb, targetUid, targetCharData),
    ]);
    const check = (0, locationPolicy_1.evaluatePointProximity)({
        playerPos: actorPos,
        playerZone: actorZone,
        targetPos,
        targetZone,
        baseRadiusMeters,
        extraToleranceMeters,
    });
    if (!check.ok) {
        throw new https_1.HttpsError('failed-precondition', customErrorMessage ||
            `Terlalu jauh dari target (${Math.round(check.distanceMeters)}m). Dekati hingga <= ${Math.round(baseRadiusMeters)}m.`);
    }
    return {
        distanceMeters: check.distanceMeters,
        allowedRadiusMeters: check.allowedRadiusMeters,
    };
}
//# sourceMappingURL=location.js.map