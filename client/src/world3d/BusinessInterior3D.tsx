import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import {
  CapsuleCollider,
  CuboidCollider,
  RapierRigidBody,
  RigidBody,
  useBeforePhysicsStep,
} from '@react-three/rapier';
import * as THREE from 'three';
import { AvatarMesh } from '../components/AvatarMesh';
import { FloatingTag } from '../components/FloatingTag';
import type { PlayerInputState } from '../components/MobileControls';
import { getEffectiveWalkSpeed } from '../firebase/vitalsUiHelpers';
import type {
  BusinessDoc,
  BusinessStockDoc,
  CharacterDoc,
  GraphicsQuality,
  PlayerAnimState,
} from '../types/game';
import {
  createWalkStallTracker,
  resolveSafeInteriorSpawn,
  stepWalkStallTracker,
  syncPlayerCameraTargetFromVisual,
} from './interiorPhysicsHelpers';
import type { NearbyInteractTarget } from './LocalPlayer';
import type { CameraOrbitState } from './ThirdPersonCamera';
import { clearKeysRecord, isTextInputElement, isTypingInTextInput } from './inputGuard';
import { AssetModelLoader } from './assets/AssetModelLoader';
import { InteriorWarung } from './assets/InteriorWarung';
import { InteractionSensorTracker } from './interactions/sensorEvaluator';
import { buildBusinessInteriorSensorsAndOccluders } from './interactions/sensorBuilders';
import { isInteractionDebugEnabled } from './interactions/interactionDebug';
import { InteractionDebugVisuals3D } from './interactions/InteractionDebugVisuals3D';
import type { NearbyInteractAction } from './interactions/sensorTypes';
import {
  INTERIOR_PHYSICS_CONFIG,
  PLAYER_CAPSULE_CONFIG,
} from './physicsConfig';
import { isPhysicsDebugEnabled } from './physicsDebug';
import { type DebugFootprintBox, PhysicsDebugVisuals3D } from './PhysicsDebugVisuals3D';

interface BusinessInterior3DProps {
  business: BusinessDoc;
  stock: BusinessStockDoc[];
  character: CharacterDoc;
  quality: GraphicsQuality;
  movementLocked: boolean;
  isCriticalStats: boolean;
  movementSpeedMultiplier?: number;
  localChatBubble: string | null;
  inputRef: React.MutableRefObject<PlayerInputState>;
  cameraOrbitRef: React.MutableRefObject<CameraOrbitState>;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  onNearbyTargetChange?: (target: NearbyInteractTarget) => void;
  onNearbyActionsChange?: (actions: NearbyInteractAction[]) => void;
}

const WALK_SPEED = 4.5;

const THEME_BY_TYPE: Record<string, { floor: string; wall: string; accent: string }> = {
  warung: { floor: '#fde68a', wall: '#fff7ed', accent: '#ea580c' },
  kelontong: { floor: '#e2e8f0', wall: '#eff6ff', accent: '#2563eb' },
  bengkel: { floor: '#94a3b8', wall: '#cbd5e1', accent: '#334155' },
  jasa: { floor: '#ede9fe', wall: '#f8fafc', accent: '#7c3aed' },
  lapak_pasar: { floor: '#dcfce7', wall: '#fefce8', accent: '#059669' },
};

export const BusinessInterior3D: React.FC<BusinessInterior3DProps> = ({
  business,
  stock,
  character,
  quality,
  movementLocked,
  isCriticalStats,
  movementSpeedMultiplier = 1,
  localChatBubble,
  inputRef,
  cameraOrbitRef,
  playerPosRef,
  onNearbyTargetChange,
  onNearbyActionsChange,
}) => {
  const shadows = quality !== 'low';
  const theme = THEME_BY_TYPE[business.type] || THEME_BY_TYPE.warung;
  const isOwner = business.ownerId === character.uid;
  const isEmployee = !isOwner && character.currentJob?.jobId === `biz_${business.id}`;

  const roomW = 9.5;
  const roomD = 8.0;
  const halfW = roomW / 2;
  const halfD = roomD / 2;
  const wallH = 3.2;

  const exitSpot = useMemo(() => ({ x: -halfW + 1.2, z: halfD - 0.9 }), [halfW, halfD]);
  const cashierSpot = useMemo(() => ({ x: halfW - 1.8, z: 0.4 }), [halfW]);
  const shelfSpot = useMemo(() => ({ x: 0, z: -halfD + 1.6 }), [halfD]);
  const craftSpot = useMemo(() => ({ x: -halfW + 1.8, z: -halfD + 1.6 }), [halfW, halfD]);

  useEffect(() => {
    cameraOrbitRef.current.pitch = 0.54;
    cameraOrbitRef.current.distance = 7.2;
  }, [cameraOrbitRef]);

  const rbRef = useRef<RapierRigidBody>(null);
  const visualRef = useRef<THREE.Group>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const [anim, setAnim] = useState<PlayerAnimState>('idle');
  const animStateRef = useRef<PlayerAnimState>('idle');
  const rotYRef = useRef(0);
  const debugInteraction = useMemo(() => isInteractionDebugEnabled(), []);
  const debugPhysics = useMemo(() => isPhysicsDebugEnabled(), []);
  const sensorTrackerRef = useRef<InteractionSensorTracker>(new InteractionSensorTracker());
  const evalMsRef = useRef<number>(0);
  const playerPosScratchRef = useRef({ x: 0, y: 0, z: 0 });
  const visualWorldScratchRef = useRef(new THREE.Vector3());
  const desiredMoveRef = useRef({ vx: 0, vz: 0, isMoving: false });
  const mountStepsRef = useRef(0);
  const walkStallTrackerRef = useRef(createWalkStallTracker());

  const initialSpawn = useMemo<[number, number, number]>(() => {
    const wallClear = INTERIOR_PHYSICS_CONFIG.wallInnerClearanceMeters;
    const safeXZ = resolveSafeInteriorSpawn({
      preferredX: exitSpot.x + 2.2,
      preferredZ: exitSpot.z - 1.8,
      minX: -halfW + wallClear,
      maxX: halfW - wallClear,
      minZ: -halfD + wallClear,
      maxZ: halfD - wallClear,
      obstacles: [
        { x: cashierSpot.x + 0.4, z: cashierSpot.z, halfW: 0.7, halfD: 1.3 },
        { x: shelfSpot.x, z: shelfSpot.z - 0.5, halfW: 1.8, halfD: 0.4 },
        { x: craftSpot.x - 0.2, z: craftSpot.z - 0.4, halfW: 0.9, halfD: 0.6 },
      ],
      exitZone: {
        x: exitSpot.x,
        z: exitSpot.z,
        minRadius: INTERIOR_PHYSICS_CONFIG.residentialSpawnExitClearanceMeters,
        halfW: 0.85 + PLAYER_CAPSULE_CONFIG.radius + 0.45,
        halfD: 0.6 + PLAYER_CAPSULE_CONFIG.radius + 0.45,
      },
    });
    return [safeXZ.x, PLAYER_CAPSULE_CONFIG.interiorFloorSpawnY, safeXZ.z];
  }, [cashierSpot.x, cashierSpot.z, craftSpot.x, craftSpot.z, exitSpot.x, exitSpot.z, halfD, halfW, shelfSpot.x, shelfSpot.z]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isTextInputElement(e.target)) return;
      keysRef.current[e.code] = true;
    };
    const up = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    const onBlur = () => {
      clearKeysRecord(keysRef.current);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const { sensors: bizSensors, occluders: bizOccluders } = useMemo(
    () =>
      buildBusinessInteriorSensorsAndOccluders({
        business,
        character,
        isOwner,
        isEmployee,
        exitSpot,
        cashierSpot,
        craftSpot,
        shelfSpot,
      }),
    [business, cashierSpot, character, craftSpot, exitSpot, isEmployee, isOwner, shelfSpot]
  );

  useEffect(() => {
    const tracker = sensorTrackerRef.current;
    return () => {
      tracker.reset();
      onNearbyActionsChange?.([]);
      onNearbyTargetChange?.(null);
    };
  }, [onNearbyActionsChange, onNearbyTargetChange]);

  const hasInitPosRef = useRef(false);

  useEffect(() => {
    playerPosRef.current.set(initialSpawn[0], initialSpawn[1], initialSpawn[2]);
    hasInitPosRef.current = true;
  }, [initialSpawn, playerPosRef]);

  useBeforePhysicsStep(() => {
    const rb = rbRef.current;
    if (!rb) return;

    if (mountStepsRef.current < INTERIOR_PHYSICS_CONFIG.mountSettlingSteps) {
      mountStepsRef.current += 1;
      desiredMoveRef.current = { vx: 0, vz: 0, isMoving: false };
      const cur = rb.linvel();
      if (Math.abs(cur.x) > 1e-4 || Math.abs(cur.y) > 1e-4 || Math.abs(cur.z) > 1e-4) {
        rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
      return;
    }

    const k = keysRef.current;
    const typing = isTypingInTextInput();
    if (typing || movementLocked) {
      clearKeysRecord(k);
    }
    let ix = movementLocked ? 0 : inputRef.current.moveX;
    let iz = movementLocked ? 0 : inputRef.current.moveY;
    if (!movementLocked && !typing) {
      if (k['KeyA'] || k['ArrowLeft']) ix -= 1;
      if (k['KeyD'] || k['ArrowRight']) ix += 1;
      if (k['KeyW'] || k['ArrowUp']) iz -= 1;
      if (k['KeyS'] || k['ArrowDown']) iz += 1;
    }

    const len = Math.hypot(ix, iz);
    const isMoving = len > 0.1;
    if (isMoving) {
      ix /= Math.max(1, len);
      iz /= Math.max(1, len);
    } else {
      ix = 0;
      iz = 0;
    }

    const speed = getEffectiveWalkSpeed(WALK_SPEED, isCriticalStats, movementSpeedMultiplier, 0.6);
    const yaw = cameraOrbitRef.current.yaw;
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    const worldVx = (ix * cosY + iz * sinY) * speed;
    const worldVz = (-ix * sinY + iz * cosY) * speed;

    desiredMoveRef.current = { vx: worldVx, vz: worldVz, isMoving };

    const curVel = rb.linvel();
    if (isMoving || Math.abs(curVel.x) > 0.005 || Math.abs(curVel.z) > 0.005 || Math.abs(curVel.y) > 0.001) {
      rb.setLinvel({ x: worldVx, y: 0, z: worldVz }, true);
    }
  });

  useFrame(({ clock }, delta) => {
    const rb = rbRef.current;
    if (!rb) return;
    const dt = Math.min(delta, INTERIOR_PHYSICS_CONFIG.maxFrameDeltaSec);

    const pos = rb.translation();
    const syncedPos = syncPlayerCameraTargetFromVisual({
      rbPos: pos,
      visualGroup: visualRef.current,
      scratchWorldPos: visualWorldScratchRef.current,
      playerPosRef,
      hasInitializedRef: hasInitPosRef,
      snapDistance: INTERIOR_PHYSICS_CONFIG.cameraTargetSnapDistanceMeters,
    });

    const { vx: worldVx, vz: worldVz, isMoving } = desiredMoveRef.current;
    if (isMoving) {
      const targetRot = Math.atan2(worldVx, worldVz);
      let diff = targetRot - rotYRef.current;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rotYRef.current += diff * (1 - Math.exp(-INTERIOR_PHYSICS_CONFIG.rotTurnDampSpeed * dt));
    }
    if (visualRef.current) {
      visualRef.current.rotation.y = rotYRef.current;
    }

    const isStalled = stepWalkStallTracker(walkStallTrackerRef.current, {
      isMoving,
      x: pos.x,
      z: pos.z,
      dt,
    });
    const nextAnim: PlayerAnimState = isMoving && !isStalled ? 'walk' : 'idle';
    if (nextAnim !== animStateRef.current) {
      animStateRef.current = nextAnim;
      setAnim(nextAnim);
    }

    const scratchPos = playerPosScratchRef.current;
    scratchPos.x = syncedPos.x;
    scratchPos.y = syncedPos.y;
    scratchPos.z = syncedPos.z;
    const evalStart = debugInteraction ? performance.now() : 0;
    const evalRes = sensorTrackerRef.current.update({
      nowSec: clock.elapsedTime,
      playerPos: scratchPos,
      playerRotY: rotYRef.current,
      sensors: bizSensors,
      occluders: bizOccluders,
      captureDebugSnapshot: debugInteraction,
    });
    if (debugInteraction) {
      evalMsRef.current = performance.now() - evalStart;
    }
    if (evalRes.changed) {
      onNearbyActionsChange?.(evalRes.actions);
      onNearbyTargetChange?.(evalRes.actions[0]?.target ?? null);
    }
  }, INTERIOR_PHYSICS_CONFIG.playerVisualPriority);

  const visibleStock = stock.filter((s) => s.qty > 0).slice(0, 6);
  const shopFootprint = useMemo(
    () => ({ width: roomW, depth: roomD, height: wallH }),
    [roomW, roomD, wallH]
  );
  const debugFootprints = useMemo<DebugFootprintBox[]>(
    () =>
      debugPhysics
        ? [
            {
              id: 'biz_cashier',
              label: 'Kasir',
              x: cashierSpot.x + 0.4,
              y: 0.55,
              z: cashierSpot.z,
              width: 1.4,
              height: 1.1,
              depth: 2.6,
              collidable: true,
            },
            {
              id: 'biz_shelf',
              label: 'Etalase',
              x: shelfSpot.x,
              y: 0.8,
              z: shelfSpot.z - 0.5,
              width: 3.6,
              height: 1.6,
              depth: 0.8,
              collidable: true,
            },
            {
              id: 'biz_craft',
              label: 'Meja Produksi',
              x: craftSpot.x - 0.2,
              y: 0.5,
              z: craftSpot.z - 0.4,
              width: 1.8,
              height: 1.0,
              depth: 1.2,
              collidable: true,
            },
          ]
        : [],
    [cashierSpot.x, cashierSpot.z, craftSpot.x, craftSpot.z, debugPhysics, shelfSpot.x, shelfSpot.z]
  );

  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider
          args={[
            halfW + INTERIOR_PHYSICS_CONFIG.floorHalfThickness,
            INTERIOR_PHYSICS_CONFIG.floorHalfThickness,
            halfD + INTERIOR_PHYSICS_CONFIG.floorHalfThickness,
          ]}
          position={[0, -INTERIOR_PHYSICS_CONFIG.floorHalfThickness, 0]}
        />
        <CuboidCollider
          args={[
            halfW + INTERIOR_PHYSICS_CONFIG.floorHalfThickness,
            INTERIOR_PHYSICS_CONFIG.ceilingHalfThickness,
            halfD + INTERIOR_PHYSICS_CONFIG.floorHalfThickness,
          ]}
          position={[0, wallH + INTERIOR_PHYSICS_CONFIG.ceilingHalfThickness, 0]}
        />
        <CuboidCollider
          args={[halfW, wallH / 2, INTERIOR_PHYSICS_CONFIG.wallHalfThickness]}
          position={[0, wallH / 2, -halfD - INTERIOR_PHYSICS_CONFIG.wallExteriorPadding]}
        />
        <CuboidCollider
          args={[halfW, wallH / 2, INTERIOR_PHYSICS_CONFIG.wallHalfThickness]}
          position={[0, wallH / 2, halfD + INTERIOR_PHYSICS_CONFIG.wallExteriorPadding]}
        />
        <CuboidCollider
          args={[
            INTERIOR_PHYSICS_CONFIG.wallHalfThickness,
            wallH / 2,
            halfD + INTERIOR_PHYSICS_CONFIG.wallHalfThickness * 2,
          ]}
          position={[-halfW - INTERIOR_PHYSICS_CONFIG.wallExteriorPadding, wallH / 2, 0]}
        />
        <CuboidCollider
          args={[
            INTERIOR_PHYSICS_CONFIG.wallHalfThickness,
            wallH / 2,
            halfD + INTERIOR_PHYSICS_CONFIG.wallHalfThickness * 2,
          ]}
          position={[halfW + INTERIOR_PHYSICS_CONFIG.wallExteriorPadding, wallH / 2, 0]}
        />

        <AssetModelLoader assetId="interior_warung" quality={quality} overrideFootprint={shopFootprint}>
          <InteriorWarung
            roomW={roomW}
            roomD={roomD}
            wallHeight={wallH}
            theme={theme}
            cashierSpot={cashierSpot}
            craftSpot={craftSpot}
            quality={quality}
            hideCeiling={false}
          />
        </AssetModelLoader>

        {/* Collider Meja Kasir (Kanan - visual dirender oleh InteriorWarung) */}
        <group position={[cashierSpot.x + 0.4, 0, cashierSpot.z]}>
          <CuboidCollider args={[0.7, 0.55, 1.3]} position={[0, 0.55, 0]} />
        </group>

        {/* Rak Etalase Produk Dinamis (Tengah Belakang) */}
        <group position={[shelfSpot.x, 0, shelfSpot.z - 0.5]}>
          <CuboidCollider args={[1.8, 0.8, 0.4]} position={[0, 0.8, 0]} />
          <mesh position={[0, 0.85, 0]} castShadow={shadows}>
            <boxGeometry args={[3.4, 1.7, 0.65]} />
            <meshStandardMaterial color="#475569" roughness={0.6} />
          </mesh>
          {visibleStock.map((item, idx) => (
            <mesh key={item.itemId} position={[-1.2 + idx * 0.48, 1.85, 0]} castShadow={shadows}>
              <boxGeometry args={[0.32, 0.28 + Math.min(0.35, item.qty * 0.02), 0.32]} />
              <meshStandardMaterial color={idx % 2 === 0 ? '#f59e0b' : '#10b981'} roughness={0.5} />
            </mesh>
          ))}
        </group>

        {/* Collider Meja Produksi / Dapur (Kiri Belakang - visual dirender oleh InteriorWarung) */}
        <group position={[craftSpot.x - 0.2, 0, craftSpot.z - 0.4]}>
          <CuboidCollider args={[0.9, 0.5, 0.6]} position={[0, 0.5, 0]} />
        </group>
      </RigidBody>

      <pointLight position={[0, wallH - 0.4, 0]} color="#fff7ed" intensity={3.2} distance={18} decay={1.2} />

      <Text position={[cashierSpot.x, 1.85, cashierSpot.z]} fontSize={0.25} color="#fde68a" anchorX="center" outlineWidth={0.03} outlineColor="#0f172a">
        KASIR
      </Text>
      <Text position={[shelfSpot.x, 2.35, shelfSpot.z - 0.4]} fontSize={0.25} color="#a7f3d0" anchorX="center" outlineWidth={0.03} outlineColor="#0f172a">
        ETALASE STOK
      </Text>
      <Text position={[craftSpot.x, 1.55, craftSpot.z - 0.3]} fontSize={0.22} color="#93c5fd" anchorX="center" outlineWidth={0.03} outlineColor="#0f172a">
        MEJA PRODUKSI
      </Text>
      <Text position={[exitSpot.x, 0.75, exitSpot.z]} fontSize={0.24} color="#fca5a5" anchorX="center" outlineWidth={0.03} outlineColor="#0f172a">
        PINTU KELUAR
      </Text>

      <RigidBody
        ref={rbRef}
        position={initialSpawn}
        colliders={false}
        canSleep={false}
        enabledTranslations={[true, false, true]}
        enabledRotations={[false, false, false]}
        mass={PLAYER_CAPSULE_CONFIG.mass}
        linearDamping={PLAYER_CAPSULE_CONFIG.interiorLinearDamping}
      >
        <CapsuleCollider
          args={[PLAYER_CAPSULE_CONFIG.halfHeight, PLAYER_CAPSULE_CONFIG.radius]}
          position={[0, PLAYER_CAPSULE_CONFIG.colliderOffsetY, 0]}
          friction={PLAYER_CAPSULE_CONFIG.friction}
          restitution={PLAYER_CAPSULE_CONFIG.restitution}
          frictionCombineRule={PLAYER_CAPSULE_CONFIG.frictionCombineRule}
          restitutionCombineRule={PLAYER_CAPSULE_CONFIG.restitutionCombineRule}
        />
        <group ref={visualRef}>
          <AvatarMesh
            uid={character.uid}
            gender={character.gender}
            skinColor={character.skinColor}
            hairColor={character.hairColor}
            shirtColor={character.shirtColor}
            pantsColor={character.pantsColor}
            anim={anim}
            castShadow={shadows}
          />
        </group>
        <FloatingTag name={character.name} chatBubble={localChatBubble} isSelf />
      </RigidBody>

      {debugInteraction && (
        <InteractionDebugVisuals3D
          sceneLabel={`Interior Bisnis: ${business.name}`}
          sensors={bizSensors}
          occluders={bizOccluders}
          trackerRef={sensorTrackerRef}
          evalMsRef={evalMsRef}
        />
      )}
      {debugPhysics && (
        <PhysicsDebugVisuals3D
          sceneLabel={`Bisnis: ${business.name}`}
          rbRef={rbRef}
          visualRef={visualRef}
          playerPosRef={playerPosRef}
          autoRecordOnMount
          spawnMarker={{ x: initialSpawn[0], y: initialSpawn[1], z: initialSpawn[2] }}
          doorZoneMarker={{ x: exitSpot.x, z: exitSpot.z, radius: 1.6 }}
          footprints={debugFootprints}
        />
      )}
    </group>
  );
};
