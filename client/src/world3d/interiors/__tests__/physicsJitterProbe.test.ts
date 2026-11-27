import Rapier from '@dimforge/rapier3d-compat';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { getRotatedSize, gridToInteriorWorld } from '../../FurnitureModels3D';
import {
  buildResidentialFurnitureColliders,
  computeEnclosedSafeSpawn,
  computeInteriorHardClampBounds,
  createWalkStallTracker,
  resolveInteriorBoundaryClamp,
  resolveSafeInteriorSpawn,
  stepWalkStallTracker,
  syncPlayerCameraTargetFromVisual,
} from '../../interiorPhysicsHelpers';
import { buildEnclosedInteriorSensorsAndOccluders } from '../../interactions/sensorBuilders';
import { InteractionSensorTracker } from '../../interactions/sensorEvaluator';
import {
  INTERIOR_PHYSICS_CONFIG,
  PLAYER_CAPSULE_CONFIG,
} from '../../physicsConfig';
import {
  buildPhysicsRecordingCsv,
  inspectRapierBodyContacts,
  isPhysicsDebugEnabled,
  pushPhysicsDebugSample,
  startPhysicsRecording,
  stopPhysicsRecording,
  summarizePhysicsRecording,
} from '../../physicsDebug';
import { INITIAL_PROPERTIES_DATA } from '../../worldConstants';
import { buildInteriorColliders } from '../InteriorColliderBuilder';
import { getBuildingDef } from '../registry';
import { ALL_INTERIOR_TEMPLATE_IDS, getInteriorTemplate } from '../templates';

async function initRapier() {
  await Rapier.init();
  return Rapier;
}

describe('B1: Instrumentasi ?debug=physics & Rekaman Log 10 Detik', () => {
  it('mengaktifkan ?debug=physics hanya saat parameter debug menyertakan physics atau all', () => {
    expect(isPhysicsDebugEnabled('')).toBe(false);
    expect(isPhysicsDebugEnabled('?debug=interaction')).toBe(false);
    expect(isPhysicsDebugEnabled('?debug=physics')).toBe(true);
    expect(isPhysicsDebugEnabled('?debug=interaction,physics')).toBe(true);
    expect(isPhysicsDebugEnabled('?debug=all')).toBe(true);
  });

  it('inspectRapierBodyContacts mendeteksi contactCount dan isGrounded secara akurat di Rapier', async () => {
    const R = await initRapier();
    const world = new R.World({ x: 0, y: -18, z: 0 });
    const floorRb = world.createRigidBody(R.RigidBodyDesc.fixed());
    world.createCollider(R.ColliderDesc.cuboid(5, 0.5, 5).setTranslation(0, -0.5, 0), floorRb);

    // 1) Di udara (y = 0.6 -> bottom = 0.65)
    const playerRb = world.createRigidBody(
      R.RigidBodyDesc.dynamic().setTranslation(0, 0.6, 0).lockRotations()
    );
    world.createCollider(
      R.ColliderDesc.capsule(0.45, 0.35).setTranslation(0, 0.85, 0).setMass(1),
      playerRb
    );
    world.timestep = 1 / 60;
    world.step();
    expect(inspectRapierBodyContacts(world, playerRb)).toEqual({
      isGrounded: false,
      contactCount: 0,
    });

    // 2) Setelah jatuh & menyentuh lantai
    for (let i = 0; i < 30; i++) {
      world.step();
    }
    const grounded = inspectRapierBodyContacts(world, playerRb);
    expect(grounded.isGrounded).toBe(true);
    expect(grounded.contactCount).toBeGreaterThanOrEqual(1);
  });

  it('merekam sampel fisika, menghitung ringkasan jitter, dan mengekspor CSV yang valid', () => {
    startPhysicsRecording('Uji Interior', 10_000);
    pushPhysicsDebugSample({
      sceneLabel: 'Uji Interior',
      dtMs: 16.67,
      rawDeltaMs: 16.67,
      rbPos: { x: 0, y: 0.6, z: 2.0 },
      visualPos: { x: 0, y: 0.6, z: 2.0 },
      playerPosRef: { x: 0, y: 0.6, z: 2.0 },
      camPos: { x: 0, y: 3.5, z: 7.0 },
      camDeltaY: 0,
      linvel: { x: 0, y: -0.3, z: 0 },
      isGrounded: false,
      contactCount: 0,
    });
    pushPhysicsDebugSample({
      sceneLabel: 'Uji Interior',
      dtMs: 16.67,
      rawDeltaMs: 16.67,
      rbPos: { x: 0, y: 0.08, z: 2.0 },
      visualPos: { x: 0, y: 0.12, z: 2.0 },
      playerPosRef: { x: 0, y: 0.1, z: 2.0 },
      camPos: { x: 0, y: 3.1, z: 7.0 },
      camDeltaY: -0.4,
      linvel: { x: 0, y: 0.2, z: 0 },
      isGrounded: true,
      contactCount: 1,
      clamped: true,
    });

    const rec = stopPhysicsRecording(false);
    expect(rec).not.toBeNull();
    expect(rec!.summary.sampleCount).toBe(2);
    expect(rec!.summary.rangeRbY).toBeCloseTo(0.52, 4);
    expect(rec!.summary.vySignFlips).toBe(1);
    expect(rec!.summary.clampCount).toBe(1);
    const csv = buildPhysicsRecordingCsv(rec!);
    expect(csv.split('\n')).toHaveLength(3);
    expect(summarizePhysicsRecording('Kosong', new Date().toISOString(), [], []).summary.sampleCount).toBe(0);
  });
});

describe('B2: Pengukuran Empiris 9 Dugaan Loncat-Loncat di Dalam Rumah & Bangunan', () => {
  it('Dugaan 1, 3, 4: Mengukur jatuh bebas dari spawn y=0.6 & sink kaki di InteriorScene3D', async () => {
    const R = await initRapier();
    const world = new R.World({ x: 0, y: -18, z: 0 });
    const fixedRb = world.createRigidBody(R.RigidBodyDesc.fixed());
    const halfRoomW = 3.75; // 5x5 kos (roomW = 7.5)
    const halfRoomD = 3.75;
    const wallHeight = 3.1;
    // Lantai & 4 dinding persis seperti InteriorScene3D:294-300
    world.createCollider(
      R.ColliderDesc.cuboid(halfRoomW + 0.5, 0.5, halfRoomD + 0.5).setTranslation(0, -0.5, 0),
      fixedRb
    );
    world.createCollider(
      R.ColliderDesc.cuboid(halfRoomW + 0.3, wallHeight / 2, 0.25).setTranslation(0, wallHeight / 2, -halfRoomD - 0.15),
      fixedRb
    );
    world.createCollider(
      R.ColliderDesc.cuboid(halfRoomW + 0.3, wallHeight / 2, 0.25).setTranslation(0, wallHeight / 2, halfRoomD + 0.15),
      fixedRb
    );
    world.createCollider(
      R.ColliderDesc.cuboid(0.25, wallHeight / 2, halfRoomD + 0.3).setTranslation(-halfRoomW - 0.15, wallHeight / 2, 0),
      fixedRb
    );
    world.createCollider(
      R.ColliderDesc.cuboid(0.25, wallHeight / 2, halfRoomD + 0.3).setTranslation(halfRoomW + 0.15, wallHeight / 2, 0),
      fixedRb
    );

    const rb = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(-halfRoomW + 1.1 + 0.9, 0.6, halfRoomD - 0.75 - 0.9)
        .setLinearDamping(0.6)
        .lockRotations()
    );
    world.createCollider(R.ColliderDesc.capsule(0.45, 0.35).setTranslation(0, 0.85, 0).setMass(1), rb);

    let minY = Infinity;
    let maxY = 0.6;
    let maxImpactVy = 0;
    let lowestBeforeBounce = Infinity;
    let idleSettledY = 0;

    for (let f = 0; f < 180; f++) {
      const cv = rb.linvel();
      const cleanVy = Math.abs(cv.y) < 0.08 ? 0 : cv.y;
      rb.setLinvel({ x: f >= 60 ? 4.4 : 0, y: cleanVy, z: 0 }, true);
      world.timestep = 1 / 60;
      world.step();
      const y = rb.translation().y;
      const vy = rb.linvel().y;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (f < 25 && y < lowestBeforeBounce) lowestBeforeBounce = y;
      if (f === 59) idleSettledY = y;
      if (Math.abs(vy) > maxImpactVy) maxImpactVy = Math.abs(vy);
    }
    const settledY = rb.translation().y;
    const reboundAfterImpact = idleSettledY - lowestBeforeBounce;

    // Bukti empiris Dugaan 1: jatuh 0.694m, impact vy ~ -4.67 m/s, rebound +0.043m, settled di -0.051m (kaki tenggelam 5.1cm)
    expect(maxY - minY).toBeGreaterThan(0.65);
    expect(maxImpactVy).toBeGreaterThan(4.0);
    expect(reboundAfterImpact).toBeGreaterThan(0.03);
    expect(settledY).toBeLessThan(-0.04);
  });

  it('Dugaan 1 & 4 (Kritis) pada EnclosedInteriorScene3D: pos.y < 0.1 memicu loop teleport 0.08m <-> 0.50m terus-menerus', async () => {
    const R = await initRapier();
    const tpl = getInteriorTemplate('bank');
    const colBundle = buildInteriorColliders(tpl);
    const world = new R.World({ x: 0, y: -18, z: 0 });
    const fixedRb = world.createRigidBody(R.RigidBodyDesc.fixed());
    world.createCollider(
      R.ColliderDesc.cuboid(...colBundle.floor.halfExtents).setTranslation(...colBundle.floor.center),
      fixedRb
    );

    const rb = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(tpl.spawn.x, Math.max(0.6, tpl.spawn.y), tpl.spawn.z)
        .setLinearDamping(0.5)
        .lockRotations()
    );
    world.createCollider(R.ColliderDesc.capsule(0.45, 0.35).setTranslation(0, 0.85, 0).setMass(1), rb);

    let clampTeleports = 0;
    let groundedFrames = 0;
    let minY = Infinity;
    let maxY = -Infinity;

    for (let f = 0; f < 180; f++) {
      const cv = rb.linvel();
      const cleanVy = Math.abs(cv.y) < 0.08 ? 0 : cv.y;
      rb.setLinvel({ x: 0, y: cleanVy, z: -4.4 }, true);
      const pos = rb.translation();
      if (pos.y < 0.1 || pos.y > tpl.dimensions.height - 0.5) {
        const clampedY = Math.min(tpl.dimensions.height - 0.6, Math.max(0.5, pos.y));
        rb.setTranslation({ x: pos.x, y: clampedY, z: pos.z }, true);
        rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
        clampTeleports += 1;
      }
      world.timestep = 1 / 60;
      world.step();
      const after = rb.translation();
      if (after.y < minY) minY = after.y;
      if (after.y > maxY) maxY = after.y;
      if (inspectRapierBodyContacts(world, rb).isGrounded) groundedFrames += 1;
    }

    // Dalam 3 detik (180 frame @ 60Hz), pemain tidak pernah grounded dan ter-teleport > 10 kali!
    expect(clampTeleports).toBeGreaterThanOrEqual(10);
    expect(groundedFrames).toBe(0);
    expect(maxY - minY).toBeGreaterThan(0.4);
  });

  it('Dugaan 2 & 9: Mengukur selisih posisi interpolasi visual vs raw rb.translation() pada 90Hz/120Hz dan frame spike', async () => {
    const R = await initRapier();
    const world = new R.World({ x: 0, y: -18, z: 0 });
    const fixedRb = world.createRigidBody(R.RigidBodyDesc.fixed());
    world.createCollider(R.ColliderDesc.cuboid(10, 0.5, 10).setTranslation(0, -0.5, 0), fixedRb);

    const rb = world.createRigidBody(
      R.RigidBodyDesc.dynamic().setTranslation(0, -0.05, 0).setLinearDamping(0.6).lockRotations()
    );
    world.createCollider(R.ColliderDesc.capsule(0.45, 0.35).setTranslation(0, 0.85, 0).setMass(1), rb);

    // Simulasi accumulator fixed step 1/60s di refresh rate 120Hz (dt = 1/120)
    const fixedStep = 1 / 60;
    let accumulator = 0;
    let prevX = 0;
    let currX = 0;
    let zeroStepFrames = 0;
    let maxVisualVsRawDiffX = 0;

    for (let f = 0; f < 120; f++) {
      rb.setLinvel({ x: 4.4, y: 0, z: 0 }, true);
      accumulator += 1 / 120;
      let stepsThisFrame = 0;
      while (accumulator >= fixedStep) {
        prevX = rb.translation().x;
        world.timestep = fixedStep;
        world.step();
        currX = rb.translation().x;
        accumulator -= fixedStep;
        stepsThisFrame++;
      }
      if (stepsThisFrame === 0) zeroStepFrames++;
      const alpha = accumulator / fixedStep;
      const interpolatedVisualX = prevX + (currX - prevX) * alpha;
      const diffX = Math.abs(interpolatedVisualX - currX);
      if (diffX > maxVisualVsRawDiffX) maxVisualVsRawDiffX = diffX;
    }

    // Pada 120Hz, separuh frame menjalankan 0 physics step sehingga raw rb.translation() tertahan sementara visual terus bergerak!
    expect(zeroStepFrames).toBeGreaterThanOrEqual(55);
    expect(maxVisualVsRawDiffX).toBeGreaterThan(0.03);
  });

  it('Dugaan 7 & 8: Mengukur tabrakan sudut dinding & kecocokan spawn terhadap furnitur/pintu pada seluruh 18 template & rumah starter', async () => {
    const R = await initRapier();
    const world = new R.World({ x: 0, y: -18, z: 0 });
    const fixedRb = world.createRigidBody(R.RigidBodyDesc.fixed());
    const halfW = 4.3;
    const halfD = 4.3;
    const wallH = 3.1;
    world.createCollider(
      R.ColliderDesc.cuboid(halfW + 0.5, 0.5, halfD + 0.5).setTranslation(0, -0.5, 0),
      fixedRb
    );
    world.createCollider(
      R.ColliderDesc.cuboid(halfW + 0.3, wallH / 2, 0.25).setTranslation(0, wallH / 2, -halfD - 0.15),
      fixedRb
    );
    world.createCollider(
      R.ColliderDesc.cuboid(0.25, wallH / 2, halfD + 0.3).setTranslation(-halfW - 0.15, wallH / 2, 0),
      fixedRb
    );

    const rb = world.createRigidBody(
      R.RigidBodyDesc.dynamic().setTranslation(-3.5, -0.05, -3.5).setLinearDamping(0.6).lockRotations()
    );
    world.createCollider(R.ColliderDesc.capsule(0.45, 0.35).setTranslation(0, 0.85, 0).setMass(1), rb);

    let minY = Infinity;
    let maxY = -Infinity;
    for (let f = 0; f < 180; f++) {
      rb.setLinvel({ x: -4.4, y: 0, z: -4.4 }, true);
      world.timestep = 1 / 60;
      world.step();
      const y = rb.translation().y;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    // Saat sudah grounded di y=-0.05, variasi Y pada sudut dinding sangat kecil (~1.2mm)
    expect(maxY - minY).toBeLessThan(0.01);

    // Cek konfigurasi historis pra-perbaikan (spawn y=0.6 & jarak < exitRadius dari pintu)
    const legacyPreFixSpawns = ALL_INTERIOR_TEMPLATE_IDS.map((tid) => {
      const tpl = getInteriorTemplate(tid);
      return {
        tid,
        doorX: tpl.door.x,
        doorZ: tpl.door.z,
        exitRadius: tpl.exitRadius,
        legacySpawn: { x: tpl.spawn.x, y: 0.6, z: tpl.door.z - 0.6 },
      };
    });
    expect(legacyPreFixSpawns.every((s) => s.legacySpawn.y === 0.6)).toBe(true);
    expect(
      legacyPreFixSpawns.every(
        (s) => Math.hypot(s.legacySpawn.x - s.doorX, s.legacySpawn.z - s.doorZ) <= s.exitRadius
      )
    ).toBe(true);

    // Cek rumah/kos starter: spawn lama (-roomW/2 + 2.0, roomD/2 - 1.65) berdekatan dengan grid furnitur sudut depan-kiri
    const sampleKos = INITIAL_PROPERTIES_DATA[0];
    const cols = sampleKos.layout?.gridCols ?? 5;
    const rows = sampleKos.layout?.gridRows ?? 5;
    const { w, d } = getRotatedSize('kasur_lipat', 0);
    const [fx, , fz] = gridToInteriorWorld(0, rows - 2, w, d, cols, rows);
    const roomW = cols * 1.1 + 2.0;
    const roomD = rows * 1.1 + 2.0;
    const oldSpawnX = -roomW / 2 + 1.1 + 0.9;
    const oldSpawnZ = roomD / 2 - 0.75 - 0.9;
    expect(Math.hypot(oldSpawnX - fx, oldSpawnZ - fz)).toBeLessThan(1.2);
  });
});

describe('B4: Regresi Anti-Jitter & Keselamatan Interior Pasca-Perbaikan', () => {
  it('B4.1: Kalibrasi kapsul menyelaraskan dasar kapsul tepat di y=0 dengan zero-friction Min combine rule', () => {
    expect(PLAYER_CAPSULE_CONFIG.colliderOffsetY).toBeCloseTo(
      PLAYER_CAPSULE_CONFIG.halfHeight + PLAYER_CAPSULE_CONFIG.radius,
      5
    );
    expect(PLAYER_CAPSULE_CONFIG.interiorFloorSpawnY).toBeGreaterThan(0);
    expect(PLAYER_CAPSULE_CONFIG.interiorFloorSpawnY).toBeLessThan(0.01);
    expect(PLAYER_CAPSULE_CONFIG.friction).toBe(0);
    expect(PLAYER_CAPSULE_CONFIG.restitution).toBe(0);
    expect(PLAYER_CAPSULE_CONFIG.frictionCombineRule).toBe(Rapier.CoefficientCombineRule.Min);
    expect(PLAYER_CAPSULE_CONFIG.restitutionCombineRule).toBe(Rapier.CoefficientCombineRule.Min);
  });

  it('B4.2: Interior hunian (InteriorScene3D) bebas loncat-loncat, bebas nyangkut lantai, dan tetap menjangkau sensor furnitur', async () => {
    const R = await initRapier();
    const sampleKos = INITIAL_PROPERTIES_DATA[0];
    const cols = sampleKos.layout?.gridCols ?? 5;
    const rows = sampleKos.layout?.gridRows ?? 5;
    const gridW = cols * 1.1;
    const gridD = rows * 1.1;
    const halfW = (gridW + 2.0) / 2;
    const halfD = (gridD + 2.0) / 2;
    const wallH = 3.1;

    const furniture = sampleKos.furniture ?? [];
    const furnColliders = buildResidentialFurnitureColliders(furniture, cols, rows);
    expect(furnColliders.length).toBeGreaterThan(0);

    const exitPos = { x: -halfW + 1.1, z: halfD - 0.75 };
    const safeXZ = resolveSafeInteriorSpawn({
      preferredX: exitPos.x + 1.85,
      preferredZ: exitPos.z - 1.65,
      minX: -halfW + INTERIOR_PHYSICS_CONFIG.wallInnerClearanceMeters,
      maxX: halfW - INTERIOR_PHYSICS_CONFIG.wallInnerClearanceMeters,
      minZ: -halfD + INTERIOR_PHYSICS_CONFIG.wallInnerClearanceMeters,
      maxZ: halfD - INTERIOR_PHYSICS_CONFIG.wallInnerClearanceMeters,
      obstacles: furnColliders.map((fc) => ({
        x: fc.center[0],
        z: fc.center[2],
        halfW: fc.halfExtents[0],
        halfD: fc.halfExtents[2],
      })),
      exitZone: {
        x: exitPos.x,
        z: exitPos.z,
        minRadius: INTERIOR_PHYSICS_CONFIG.residentialSpawnExitClearanceMeters,
      },
    });

    const world = new R.World({ x: 0, y: -18, z: 0 });
    const fixedRb = world.createRigidBody(R.RigidBodyDesc.fixed());
    world.createCollider(
      R.ColliderDesc.cuboid(
        halfW + INTERIOR_PHYSICS_CONFIG.floorHalfThickness,
        INTERIOR_PHYSICS_CONFIG.floorHalfThickness,
        halfD + INTERIOR_PHYSICS_CONFIG.floorHalfThickness
      ).setTranslation(0, -INTERIOR_PHYSICS_CONFIG.floorHalfThickness, 0),
      fixedRb
    );
    world.createCollider(
      R.ColliderDesc.cuboid(halfW, wallH / 2, INTERIOR_PHYSICS_CONFIG.wallHalfThickness).setTranslation(
        0,
        wallH / 2,
        -halfD - INTERIOR_PHYSICS_CONFIG.wallExteriorPadding
      ),
      fixedRb
    );
    world.createCollider(
      R.ColliderDesc.cuboid(halfW, wallH / 2, INTERIOR_PHYSICS_CONFIG.wallHalfThickness).setTranslation(
        0,
        wallH / 2,
        halfD + INTERIOR_PHYSICS_CONFIG.wallExteriorPadding
      ),
      fixedRb
    );
    world.createCollider(
      R.ColliderDesc.cuboid(
        INTERIOR_PHYSICS_CONFIG.wallHalfThickness,
        wallH / 2,
        halfD + INTERIOR_PHYSICS_CONFIG.wallHalfThickness * 2
      ).setTranslation(-halfW - INTERIOR_PHYSICS_CONFIG.wallExteriorPadding, wallH / 2, 0),
      fixedRb
    );
    world.createCollider(
      R.ColliderDesc.cuboid(
        INTERIOR_PHYSICS_CONFIG.wallHalfThickness,
        wallH / 2,
        halfD + INTERIOR_PHYSICS_CONFIG.wallHalfThickness * 2
      ).setTranslation(halfW + INTERIOR_PHYSICS_CONFIG.wallExteriorPadding, wallH / 2, 0),
      fixedRb
    );
    for (const fc of furnColliders) {
      world.createCollider(
        R.ColliderDesc.cuboid(...fc.halfExtents).setTranslation(...fc.center),
        fixedRb
      );
    }

    const rb = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(safeXZ.x, PLAYER_CAPSULE_CONFIG.interiorFloorSpawnY, safeXZ.z)
        .enabledTranslations(true, false, true)
        .setLinearDamping(PLAYER_CAPSULE_CONFIG.interiorLinearDamping)
        .lockRotations()
    );
    world.createCollider(
      R.ColliderDesc.capsule(PLAYER_CAPSULE_CONFIG.halfHeight, PLAYER_CAPSULE_CONFIG.radius)
        .setTranslation(0, PLAYER_CAPSULE_CONFIG.colliderOffsetY, 0)
        .setFriction(PLAYER_CAPSULE_CONFIG.friction)
        .setRestitution(PLAYER_CAPSULE_CONFIG.restitution)
        .setFrictionCombineRule(PLAYER_CAPSULE_CONFIG.frictionCombineRule)
        .setRestitutionCombineRule(PLAYER_CAPSULE_CONFIG.restitutionCombineRule)
        .setMass(PLAYER_CAPSULE_CONFIG.mass),
      rb
    );

    let minY = Infinity;
    let maxY = -Infinity;
    let groundedFrames = 0;
    const startX = rb.translation().x;
    let prevX = startX;
    let prevZ = rb.translation().z;
    let totalTravelXZ = 0;

    world.timestep = INTERIOR_PHYSICS_CONFIG.fixedTimeStepSec;
    for (let f = 0; f < 180; f++) {
      if (f >= INTERIOR_PHYSICS_CONFIG.mountSettlingSteps && f < 60) {
        rb.setLinvel({ x: 4.4, y: 0, z: 0 }, true);
      } else if (f >= 60) {
        rb.setLinvel({ x: -3.2, y: 0, z: -2.0 }, true);
      }
      world.step();
      const p = rb.translation();
      totalTravelXZ += Math.hypot(p.x - prevX, p.z - prevZ);
      prevX = p.x;
      prevZ = p.z;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      if (inspectRapierBodyContacts(world, rb).isGrounded) groundedFrames++;
    }

    expect(maxY - minY).toBeLessThan(0.001);
    expect(Math.abs(minY - PLAYER_CAPSULE_CONFIG.interiorFloorSpawnY)).toBeLessThan(0.001);
    expect(groundedFrames).toBe(180);
    expect(totalTravelXZ).toBeGreaterThan(2.5);

    // Pastikan menyentuh collider furnitur tidak menghalangi jangkauan sensor box (effectiveMaxDist = 0.75m)
    const firstFurn = furnColliders[0];
    const touchDistFromBoxEdge = PLAYER_CAPSULE_CONFIG.radius - INTERIOR_PHYSICS_CONFIG.furnitureColliderInset;
    expect(touchDistFromBoxEdge).toBeLessThan(0.75);
    expect(firstFurn.halfExtents[0]).toBeGreaterThanOrEqual(0.18);
  });

  it('B4.3: Interior 18 bangunan tertutup (bank, polsek tahanan & pengunjung, stasiun) bebas teleport loop dan spawn aman di luar sensor keluar', async () => {
    const R = await initRapier();
    const cases = [
      { buildingId: 'bank', isJailed: false },
      { buildingId: 'polsek', isJailed: false },
      { buildingId: 'polsek', isJailed: true },
      { buildingId: 'stasiun', isJailed: false },
    ];

    for (const c of cases) {
      const building = getBuildingDef(c.buildingId)!;
      const tpl = getInteriorTemplate(building.templateId);
      const colBundle = buildInteriorColliders(tpl);
      const safeSpawn = computeEnclosedSafeSpawn(tpl, colBundle, c.isJailed);

      const world = new R.World({ x: 0, y: -18, z: 0 });
      const fixedRb = world.createRigidBody(R.RigidBodyDesc.fixed());
      world.createCollider(
        R.ColliderDesc.cuboid(...colBundle.floor.halfExtents).setTranslation(...colBundle.floor.center),
        fixedRb
      );
      for (const wall of colBundle.perimeterWalls) {
        world.createCollider(
          R.ColliderDesc.cuboid(...wall.halfExtents).setTranslation(...wall.center),
          fixedRb
        );
      }
      for (const prop of colBundle.propColliders) {
        world.createCollider(
          R.ColliderDesc.cuboid(...prop.halfExtents).setTranslation(...prop.center),
          fixedRb
        );
      }

      const rb = world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(safeSpawn[0], safeSpawn[1], safeSpawn[2])
          .enabledTranslations(true, false, true)
          .setLinearDamping(PLAYER_CAPSULE_CONFIG.interiorLinearDamping)
          .lockRotations()
      );
      world.createCollider(
        R.ColliderDesc.capsule(PLAYER_CAPSULE_CONFIG.halfHeight, PLAYER_CAPSULE_CONFIG.radius)
          .setTranslation(0, PLAYER_CAPSULE_CONFIG.colliderOffsetY, 0)
          .setFriction(PLAYER_CAPSULE_CONFIG.friction)
          .setRestitution(PLAYER_CAPSULE_CONFIG.restitution)
          .setFrictionCombineRule(PLAYER_CAPSULE_CONFIG.frictionCombineRule)
          .setRestitutionCombineRule(PLAYER_CAPSULE_CONFIG.restitutionCombineRule)
          .setMass(PLAYER_CAPSULE_CONFIG.mass),
        rb
      );

      // Evaluasi sensor tepat saat frame spawn: tombol "Keluar" tidak boleh langsung menyala
      const { sensors, occluders } = buildEnclosedInteriorSensorsAndOccluders({
        building,
        template: tpl,
        isJailedHere: c.isJailed,
      });
      const tracker = new InteractionSensorTracker();
      const spawnEval = tracker.update({
        nowSec: 0,
        playerPos: { x: safeSpawn[0], y: safeSpawn[1], z: safeSpawn[2] },
        playerRotY: tpl.spawn.rotY,
        sensors,
        occluders,
      });
      if (!c.isJailed) {
        expect(spawnEval.actions.some((a) => a.category === 'interior_exit')).toBe(false);
      }

      let clampTeleports = 0;
      let groundedFrames = 0;
      let minY = Infinity;
      let maxY = -Infinity;

      world.timestep = INTERIOR_PHYSICS_CONFIG.fixedTimeStepSec;
      for (let f = 0; f < 180; f++) {
        if (f >= INTERIOR_PHYSICS_CONFIG.mountSettlingSteps) {
          rb.setLinvel({ x: 1.5, y: 0, z: -2.5 }, true);
        }
        const pos = rb.translation();
        if (pos.y < INTERIOR_PHYSICS_CONFIG.fallThroughResetThresholdY || pos.y > tpl.dimensions.height - 0.5) {
          clampTeleports++;
        }
        world.step();
        const after = rb.translation();
        if (after.y < minY) minY = after.y;
        if (after.y > maxY) maxY = after.y;
        if (inspectRapierBodyContacts(world, rb).isGrounded) groundedFrames++;
      }

      expect(clampTeleports).toBe(0);
      expect(maxY - minY).toBeLessThan(0.001);
      expect(groundedFrames).toBe(180);
    }
  });

  it('B4.4: Seluruh 18 template interior JSON memiliki spawn.y aman (0.001), bebas prop, dan di luar zona aktif pintu keluar', () => {
    for (const tid of ALL_INTERIOR_TEMPLATE_IDS) {
      const tpl = getInteriorTemplate(tid);
      const colBundle = buildInteriorColliders(tpl);
      const halfW = tpl.dimensions.width / 2;
      const halfD = tpl.dimensions.depth / 2;

      expect(tpl.spawn.y).toBe(PLAYER_CAPSULE_CONFIG.interiorFloorSpawnY);
      expect(Math.abs(tpl.spawn.x)).toBeLessThan(halfW - 0.4);
      expect(Math.abs(tpl.spawn.z)).toBeLessThan(halfD - 0.4);

      const sensorRadius = Math.max(0.85, Math.min(1.4, tpl.exitRadius - 0.45));
      const sensorCenterZ = tpl.door.z - 0.35;
      const activeExitDist = sensorRadius + PLAYER_CAPSULE_CONFIG.radius + 0.4;
      const distFromExitSensor = Math.hypot(tpl.spawn.x - tpl.door.x, tpl.spawn.z - sensorCenterZ);
      expect(distFromExitSensor).toBeGreaterThan(activeExitDist);

      const clearance = PLAYER_CAPSULE_CONFIG.radius + INTERIOR_PHYSICS_CONFIG.furnitureSpawnClearanceMeters;
      for (const prop of colBundle.propColliders) {
        const overlapsX = Math.abs(tpl.spawn.x - prop.center[0]) < prop.halfExtents[0] + clearance;
        const overlapsZ = Math.abs(tpl.spawn.z - prop.center[2]) < prop.halfExtents[2] + clearance;
        expect(overlapsX && overlapsZ).toBe(false);
      }
    }
  });

  it('B4.5: syncPlayerCameraTargetFromVisual menghilangkan stutter 120Hz antara posisi visual terinterpolasi dan kamera', () => {
    const playerPosRef = { current: new THREE.Vector3(0, PLAYER_CAPSULE_CONFIG.interiorFloorSpawnY, 0) };
    const hasInitRef = { current: false };
    const scratch = new THREE.Vector3();
    let fakeVisualX = 0;
    const fakeVisualGroup = {
      getWorldPosition(target: THREE.Vector3) {
        return target.set(fakeVisualX, PLAYER_CAPSULE_CONFIG.interiorFloorSpawnY, 0);
      },
    } as unknown as THREE.Group;

    let maxLagVsVisual = 0;
    const fixedStep = INTERIOR_PHYSICS_CONFIG.fixedTimeStepSec;
    let accum = 0;
    let prevX = 0;
    let currX = 0;

    for (let f = 0; f < 120; f++) {
      accum += 1 / 120;
      while (accum >= fixedStep) {
        prevX = currX;
        currX += 4.4 * fixedStep;
        accum -= fixedStep;
      }
      const alpha = accum / fixedStep;
      const interpX = prevX + (currX - prevX) * alpha;
      fakeVisualX = interpX;

      syncPlayerCameraTargetFromVisual({
        rbPos: { x: currX, y: PLAYER_CAPSULE_CONFIG.interiorFloorSpawnY, z: 0 },
        visualGroup: fakeVisualGroup,
        scratchWorldPos: scratch,
        playerPosRef,
        hasInitializedRef: hasInitRef,
        snapDistance: INTERIOR_PHYSICS_CONFIG.cameraTargetSnapDistanceMeters,
      });

      const lag = Math.abs(playerPosRef.current.x - interpX);
      if (lag > maxLagVsVisual) maxLagVsVisual = lag;
    }

    expect(maxLagVsVisual).toBeLessThan(1e-6);
  });

  it('B4.6: mendekati pintu interior tidak tertahan boundary clamp dini dan tidak memicu animasi jalan ditempat', () => {
    const halfW = 6;
    const halfD = 5;
    const bounds = computeInteriorHardClampBounds({
      halfW,
      halfD,
      cellZone: null,
      isJailedHere: false,
    });

    // Pemain menempel ke dinding selatan (pintu berada pada z = halfD), batas kapsul berhenti di halfD - 0.35
    const atDoorStopZ = halfD - PLAYER_CAPSULE_CONFIG.radius;
    const doorStepCheck = resolveInteriorBoundaryClamp({
      pos: { x: 0, y: PLAYER_CAPSULE_CONFIG.interiorFloorSpawnY, z: atDoorStopZ },
      vel: { x: 2.1, y: 0, z: 3.4 },
      bounds,
      minY: INTERIOR_PHYSICS_CONFIG.fallThroughResetThresholdY,
      maxY: 3.1,
      resetY: PLAYER_CAPSULE_CONFIG.interiorFloorSpawnY,
    });
    expect(doorStepCheck.needsCorrection).toBe(false);
    expect(doorStepCheck.vx).toBe(2.1);

    // Jika terjadi clamp darurat pada sumbu Z, sumbu X tangensial tetap bebas bergerak
    const clampedZ = resolveInteriorBoundaryClamp({
      pos: { x: 0, y: PLAYER_CAPSULE_CONFIG.interiorFloorSpawnY, z: halfD },
      vel: { x: 2.1, y: 0, z: 3.4 },
      bounds,
      minY: INTERIOR_PHYSICS_CONFIG.fallThroughResetThresholdY,
      maxY: 3.1,
      resetY: PLAYER_CAPSULE_CONFIG.interiorFloorSpawnY,
    });
    expect(clampedZ.needsCorrection).toBe(true);
    expect(clampedZ.vx).toBe(2.1);
    expect(clampedZ.vz).toBe(0);

    // Deteksi jalan ditempat saat tombol ditahan tapi karakter tertahan di depan pintu tertutup
    const tracker = createWalkStallTracker();
    expect(stepWalkStallTracker(tracker, { isMoving: true, x: 0, z: atDoorStopZ, dt: 0.016 })).toBe(false);
    for (let i = 0; i < 12; i++) {
      stepWalkStallTracker(tracker, { isMoving: true, x: 0, z: atDoorStopZ, dt: 0.016 });
    }
    expect(tracker.isStalled).toBe(true);

    // Saat pemain bergeser menjauh dari pintu (>= 4cm), animasi jalan langsung pulih
    expect(stepWalkStallTracker(tracker, { isMoving: true, x: 0.08, z: atDoorStopZ, dt: 0.016 })).toBe(false);
    expect(tracker.isStalled).toBe(false);
  });
});
