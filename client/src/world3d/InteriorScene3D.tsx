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
  CharacterDoc,
  FurniturePlacement,
  GraphicsQuality,
  PlayerAnimState,
  PropertyDoc,
} from '../types/game';
import { DecorationGrid3D } from './DecorationGrid3D';
import { clearKeysRecord, isTextInputElement, isTypingInTextInput } from './inputGuard';
import {
  FurnitureModel3D,
  INTERIOR_TILE_SIZE,
} from './FurnitureModels3D';
import {
  buildResidentialFurnitureColliders,
  createWalkStallTracker,
  resolveSafeInteriorSpawn,
  stepWalkStallTracker,
  syncPlayerCameraTargetFromVisual,
} from './interiorPhysicsHelpers';
import type { NearbyInteractTarget } from './LocalPlayer';
import type { CameraOrbitState } from './ThirdPersonCamera';
import { AssetModelLoader } from './assets/AssetModelLoader';
import { InteriorKontrakan } from './assets/InteriorKontrakan';
import { InteriorKos } from './assets/InteriorKos';
import { InteractionSensorTracker } from './interactions/sensorEvaluator';
import { buildResidentialInteriorSensorsAndOccluders } from './interactions/sensorBuilders';
import { isInteractionDebugEnabled } from './interactions/interactionDebug';
import { InteractionDebugVisuals3D } from './interactions/InteractionDebugVisuals3D';
import type { NearbyInteractAction } from './interactions/sensorTypes';
import {
  INTERIOR_PHYSICS_CONFIG,
  PLAYER_CAPSULE_CONFIG,
} from './physicsConfig';
import { isPhysicsDebugEnabled } from './physicsDebug';
import {
  buildResidentialFurnitureFootprints,
  PhysicsDebugVisuals3D,
} from './PhysicsDebugVisuals3D';

interface InteriorScene3DProps {
  property: PropertyDoc;
  character: CharacterDoc;
  mode: 'resident' | 'preview';
  decorationMode: boolean;
  draftFurniture: FurniturePlacement[];
  selectedInstanceId: string | null;
  pendingFurnitureId: string | null;
  pendingRotation: 0 | 90 | 180 | 270;
  hoverCell: { gx: number; gz: number } | null;
  quality: GraphicsQuality;
  isNight: boolean;
  movementLocked: boolean;
  isCriticalStats: boolean;
  movementSpeedMultiplier?: number;
  localChatBubble: string | null;
  inputRef: React.MutableRefObject<PlayerInputState>;
  cameraOrbitRef: React.MutableRefObject<CameraOrbitState>;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  onHoverCell: (cell: { gx: number; gz: number } | null) => void;
  onSelectPlaced: (instanceId: string) => void;
  onTapGridCell: (gx: number, gz: number) => void;
  onNearbyTargetChange?: (target: NearbyInteractTarget) => void;
  onNearbyActionsChange?: (actions: NearbyInteractAction[]) => void;
}

const INTERIOR_WALK_SPEED = 4.4;

export const InteriorScene3D: React.FC<InteriorScene3DProps> = ({
  property,
  character,
  mode,
  decorationMode,
  draftFurniture,
  selectedInstanceId,
  pendingFurnitureId,
  pendingRotation,
  hoverCell,
  quality,
  isNight,
  movementLocked,
  isCriticalStats,
  movementSpeedMultiplier = 1,
  localChatBubble,
  inputRef,
  cameraOrbitRef,
  playerPosRef,
  onHoverCell,
  onSelectPlaced,
  onTapGridCell,
  onNearbyTargetChange,
  onNearbyActionsChange,
}) => {
  const shadows = quality !== 'low';
  const cols = property.layout?.gridCols ?? 6;
  const rows = property.layout?.gridRows ?? 6;
  const gridW = cols * INTERIOR_TILE_SIZE;
  const gridD = rows * INTERIOR_TILE_SIZE;
  const roomW = gridW + 2.0;
  const roomD = gridD + 2.0;
  const halfRoomW = roomW / 2;
  const halfRoomD = roomD / 2;
  const wallHeight = 3.1;

  const exitPos = useMemo(
    () => ({ x: -halfRoomW + 1.1, z: halfRoomD - 0.75 }),
    [halfRoomW, halfRoomD]
  );
  const bathPos = useMemo(
    () => ({ x: halfRoomW - 0.85, z: -halfRoomD + 0.9 }),
    [halfRoomW, halfRoomD]
  );

  // Set kamera ke pusat ruangan saat mode dekorasi aktif
  useEffect(() => {
    if (decorationMode) {
      playerPosRef.current.set(0, 0.35, 0);
      cameraOrbitRef.current.pitch = 0.88;
      cameraOrbitRef.current.distance = Math.max(7.2, Math.min(12.5, Math.max(roomW, roomD) * 1.1));
    } else {
      cameraOrbitRef.current.pitch = 0.52;
      cameraOrbitRef.current.distance = 6.8;
    }
  }, [decorationMode, playerPosRef, cameraOrbitRef, roomW, roomD]);

  const activeFurnitureList = decorationMode ? draftFurniture : property.furniture || [];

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

  const furnitureColliders = useMemo(
    () => (decorationMode ? [] : buildResidentialFurnitureColliders(activeFurnitureList, cols, rows)),
    [activeFurnitureList, cols, decorationMode, rows]
  );

  const initialSpawn = useMemo<[number, number, number]>(() => {
    const wallClear = INTERIOR_PHYSICS_CONFIG.wallInnerClearanceMeters;
    const obstacles = [
      ...furnitureColliders.map((fc) => ({
        x: fc.center[0],
        z: fc.center[2],
        halfW: fc.halfExtents[0],
        halfD: fc.halfExtents[2],
      })),
      {
        x: bathPos.x - 0.92,
        z: bathPos.z + 0.12,
        halfW: 0.12,
        halfD: 0.85,
      },
    ];
    const safeXZ = resolveSafeInteriorSpawn({
      preferredX: exitPos.x + 1.85,
      preferredZ: exitPos.z - 1.65,
      minX: -halfRoomW + wallClear,
      maxX: halfRoomW - wallClear,
      minZ: -halfRoomD + wallClear,
      maxZ: halfRoomD - wallClear,
      obstacles,
      exitZone: {
        x: exitPos.x,
        z: exitPos.z,
        minRadius: INTERIOR_PHYSICS_CONFIG.residentialSpawnExitClearanceMeters,
        halfW: 0.8 + PLAYER_CAPSULE_CONFIG.radius + 0.45,
        halfD: 0.55 + PLAYER_CAPSULE_CONFIG.radius + 0.45,
      },
    });
    return [safeXZ.x, PLAYER_CAPSULE_CONFIG.interiorFloorSpawnY, safeXZ.z];
  }, [bathPos.x, bathPos.z, exitPos.x, exitPos.z, furnitureColliders, halfRoomD, halfRoomW]);

  const { sensors: interiorSensors, occluders: interiorOccluders } = useMemo(
    () =>
      buildResidentialInteriorSensorsAndOccluders({
        property,
        mode,
        furniture: activeFurnitureList,
        exitPos,
        bathPos,
      }),
    [activeFurnitureList, bathPos, exitPos, mode, property]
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
    if (!decorationMode) {
      playerPosRef.current.set(initialSpawn[0], initialSpawn[1], initialSpawn[2]);
      hasInitPosRef.current = true;
    }
  }, [decorationMode, initialSpawn, playerPosRef]);

  useBeforePhysicsStep(() => {
    if (decorationMode) return;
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

    const speed = getEffectiveWalkSpeed(
      INTERIOR_WALK_SPEED,
      isCriticalStats,
      movementSpeedMultiplier,
      0.6
    );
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
    if (decorationMode) {
      if (sensorTrackerRef.current.hasActiveActions()) {
        sensorTrackerRef.current.reset();
        onNearbyActionsChange?.([]);
        onNearbyTargetChange?.(null);
      }
      return;
    }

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
    const nextAnim: PlayerAnimState = character.activeSleep
      ? 'sleep'
      : isMoving && !isStalled
        ? 'walk'
        : 'idle';
    if (nextAnim !== animStateRef.current) {
      animStateRef.current = nextAnim;
      setAnim(nextAnim);
    }

    // Evaluasi sensor interaksi dalam ruangan (pintu, kamar mandi bersekat, ranjang, dapur, sofa/TV)
    const scratchPos = playerPosScratchRef.current;
    scratchPos.x = syncedPos.x;
    scratchPos.y = syncedPos.y;
    scratchPos.z = syncedPos.z;
    const evalStart = debugInteraction ? performance.now() : 0;
    const evalRes = sensorTrackerRef.current.update({
      nowSec: clock.elapsedTime,
      playerPos: scratchPos,
      playerRotY: rotYRef.current,
      sensors: interiorSensors,
      occluders: interiorOccluders,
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

  const isKos = property.type === 'kos';
  const wallColor = property.layout?.wallColor;
  const floorColor = property.layout?.floorColor;
  const interiorFootprint = useMemo(
    () => ({ width: roomW, depth: roomD, height: wallHeight }),
    [roomW, roomD, wallHeight]
  );
  const debugFootprints = useMemo(
    () => (debugPhysics ? buildResidentialFurnitureFootprints(activeFurnitureList, cols, rows) : []),
    [activeFurnitureList, cols, debugPhysics, rows]
  );

  return (
    <group>
      {/* Lantai, Dinding Tanpa Overlap Sudut, & Collider Furnitur */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider
          args={[
            halfRoomW + INTERIOR_PHYSICS_CONFIG.floorHalfThickness,
            INTERIOR_PHYSICS_CONFIG.floorHalfThickness,
            halfRoomD + INTERIOR_PHYSICS_CONFIG.floorHalfThickness,
          ]}
          position={[0, -INTERIOR_PHYSICS_CONFIG.floorHalfThickness, 0]}
        />
        <CuboidCollider
          args={[
            halfRoomW + INTERIOR_PHYSICS_CONFIG.floorHalfThickness,
            INTERIOR_PHYSICS_CONFIG.ceilingHalfThickness,
            halfRoomD + INTERIOR_PHYSICS_CONFIG.floorHalfThickness,
          ]}
          position={[0, wallHeight + INTERIOR_PHYSICS_CONFIG.ceilingHalfThickness, 0]}
        />
        {/* Collider 4 sisi dinding rapi tanpa tumpang-tindih di sudut */}
        <CuboidCollider
          args={[halfRoomW, wallHeight / 2, INTERIOR_PHYSICS_CONFIG.wallHalfThickness]}
          position={[0, wallHeight / 2, -halfRoomD - INTERIOR_PHYSICS_CONFIG.wallExteriorPadding]}
        />
        <CuboidCollider
          args={[halfRoomW, wallHeight / 2, INTERIOR_PHYSICS_CONFIG.wallHalfThickness]}
          position={[0, wallHeight / 2, halfRoomD + INTERIOR_PHYSICS_CONFIG.wallExteriorPadding]}
        />
        <CuboidCollider
          args={[
            INTERIOR_PHYSICS_CONFIG.wallHalfThickness,
            wallHeight / 2,
            halfRoomD + INTERIOR_PHYSICS_CONFIG.wallHalfThickness * 2,
          ]}
          position={[-halfRoomW - INTERIOR_PHYSICS_CONFIG.wallExteriorPadding, wallHeight / 2, 0]}
        />
        <CuboidCollider
          args={[
            INTERIOR_PHYSICS_CONFIG.wallHalfThickness,
            wallHeight / 2,
            halfRoomD + INTERIOR_PHYSICS_CONFIG.wallHalfThickness * 2,
          ]}
          position={[halfRoomW + INTERIOR_PHYSICS_CONFIG.wallExteriorPadding, wallHeight / 2, 0]}
        />
        {furnitureColliders.map((fc) => (
          <CuboidCollider key={fc.id} args={fc.halfExtents} position={fc.center} />
        ))}

        <AssetModelLoader
          assetId={isKos ? 'interior_kos' : 'interior_kontrakan'}
          quality={quality}
          overrideFootprint={interiorFootprint}
        >
          {isKos ? (
            <InteriorKos
              roomW={roomW}
              roomD={roomD}
              wallHeight={wallHeight}
              wallColor={wallColor}
              floorColor={floorColor}
              bathPos={bathPos}
              hasAc={Boolean(property.facilities?.ac)}
              isNight={isNight}
              quality={quality}
              hideCeiling={decorationMode}
            />
          ) : (
            <InteriorKontrakan
              roomW={roomW}
              roomD={roomD}
              wallHeight={wallHeight}
              wallColor={wallColor}
              floorColor={floorColor}
              bathPos={bathPos}
              exitPos={exitPos}
              hasAc={Boolean(property.facilities?.ac)}
              isNight={isNight}
              quality={quality}
              hideCeiling={decorationMode}
            />
          )}
        </AssetModelLoader>
      </RigidBody>

      {/* Cahaya Ruangan Hangat */}
      <pointLight position={[0, wallHeight - 0.35, 0]} color="#fff7ed" intensity={3.2} distance={18} decay={1.2} />

      {/* Zona Pintu Keluar (Depan-Kiri) */}
      <group position={[exitPos.x, 0, exitPos.z]}>
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.4, 0.9]} />
          <meshStandardMaterial color="#b45309" roughness={0.9} />
        </mesh>
        <Text
          position={[0, 0.72, 0.4]}
          fontSize={0.24}
          color="#fde68a"
          anchorX="center"
          outlineWidth={0.03}
          outlineColor="#0f172a"
        >
          {mode === 'preview' ? 'KELUAR SURVEI' : 'PINTU KELUAR'}
        </Text>
      </group>

      {/* Label Kamar Mandi Dalam (Belakang-Kanan) */}
      <group position={[bathPos.x, 0, bathPos.z]}>
        <Text
          position={[0, 1.3, 0]}
          fontSize={0.22}
          color="#67e8f9"
          anchorX="center"
          outlineWidth={0.03}
          outlineColor="#0f172a"
        >
          KAMAR MANDI
        </Text>
      </group>

      {/* Furnitur atau Mode Dekorasi Grid */}
      {decorationMode ? (
        <DecorationGrid3D
          cols={cols}
          rows={rows}
          draftFurniture={draftFurniture}
          selectedInstanceId={selectedInstanceId}
          pendingFurnitureId={pendingFurnitureId}
          pendingRotation={pendingRotation}
          hoverCell={hoverCell}
          onHoverCell={onHoverCell}
          onSelectPlaced={onSelectPlaced}
          onTapGridCell={onTapGridCell}
        />
      ) : (
        <>
          {/* Border Grid tipis agar tata letak tetap terasa rapi */}
          <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[gridW, gridD]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.85} transparent opacity={0.3} />
          </mesh>
          {activeFurnitureList.map((item) => (
            <FurnitureModel3D key={item.instanceId} placement={item} cols={cols} rows={rows} />
          ))}

          {/* Pemain Lokal Berjalan di Dalam Rumah */}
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
        </>
      )}

      {debugInteraction && (
        <InteractionDebugVisuals3D
          sceneLabel="Interior Rumah"
          sensors={interiorSensors}
          occluders={interiorOccluders}
          trackerRef={sensorTrackerRef}
          evalMsRef={evalMsRef}
        />
      )}
      {debugPhysics && !decorationMode && (
        <PhysicsDebugVisuals3D
          sceneLabel={`Interior Rumah: ${property.name}`}
          rbRef={rbRef}
          visualRef={visualRef}
          playerPosRef={playerPosRef}
          autoRecordOnMount
          spawnMarker={{ x: initialSpawn[0], y: initialSpawn[1], z: initialSpawn[2] }}
          doorZoneMarker={{ x: exitPos.x, z: exitPos.z, radius: 1.45 }}
          footprints={debugFootprints}
        />
      )}
    </group>
  );
};
