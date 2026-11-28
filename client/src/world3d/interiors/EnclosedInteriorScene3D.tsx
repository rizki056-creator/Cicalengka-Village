import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  CapsuleCollider,
  CuboidCollider,
  RapierRigidBody,
  RigidBody,
  useBeforePhysicsStep,
} from '@react-three/rapier';
import * as THREE from 'three';
import { AvatarMesh } from '../../components/AvatarMesh';
import { FloatingTag } from '../../components/FloatingTag';
import type { PlayerInputState } from '../../components/MobileControls';
import { getEffectiveWalkSpeed } from '../../firebase/vitalsUiHelpers';
import type { CharacterHeldPropId } from '../assets/CharacterLowPoly';
import type {
  CharacterDoc,
  InteriorBuildingDef,
  InteriorTemplateDef,
  PlayerAnimState,
  RTDBPlayer,
  WorkplaceDoc,
  WorkSessionDoc,
} from '../../types/game';
import type { NearbyInteractTarget } from '../LocalPlayer';
import { RemotePlayers } from '../RemotePlayers';
import type { CameraOrbitState } from '../ThirdPersonCamera';
import { clearKeysRecord, isTextInputElement, isTypingInTextInput } from '../inputGuard';
import { NAVIGATION_TUNING } from '../interactions/navigationConfig';
import { InteractionSensorTracker } from '../interactions/sensorEvaluator';
import { buildEnclosedInteriorSensorsAndOccluders } from '../interactions/sensorBuilders';
import { isInteractionDebugEnabled } from '../interactions/interactionDebug';
import { InteractionDebugVisuals3D } from '../interactions/InteractionDebugVisuals3D';
import type { InteractionSensor, NearbyInteractAction } from '../interactions/sensorTypes';
import { WorkQueueNpcs3D } from '../work/WorkQueueNpcs3D';
import { WorkstationProps3D } from '../work/WorkstationProps3D';
import type { WorkQueueVisualSnapshot } from '../work/workTypes';
import { FakeWindowBackdrop } from './FakeWindowBackdrop';
import { buildInteriorColliders } from './InteriorColliderBuilder';
import { TemplatePropMesh } from './TemplatePropMesh';
import {
  computeEnclosedSafeSpawn,
  computeInteriorHardClampBounds,
  createWalkStallTracker,
  resolveInteriorBoundaryClamp,
  stepWalkStallTracker,
  syncPlayerCameraTargetFromVisual,
} from '../interiorPhysicsHelpers';
import {
  INTERIOR_PHYSICS_CONFIG,
  PLAYER_CAPSULE_CONFIG,
} from '../physicsConfig';
import { isPhysicsDebugEnabled, recordPhysicsCorrectionEvent } from '../physicsDebug';
import {
  buildEnclosedTemplateFootprints,
  PhysicsDebugVisuals3D,
} from '../PhysicsDebugVisuals3D';

interface EnclosedInteriorScene3DProps {
  building: InteriorBuildingDef;
  template: InteriorTemplateDef;
  roomId: string;
  character: CharacterDoc;
  remotePlayers: RTDBPlayer[];
  localBubbles?: Record<string, string>;
  gameHour: number;
  movementLocked: boolean;
  isCriticalStats?: boolean;
  movementSpeedMultiplier?: number;
  localChatBubble: string | null;
  inputRef: React.MutableRefObject<PlayerInputState>;
  cameraOrbitRef: React.MutableRefObject<CameraOrbitState>;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  onNearbyTargetChange?: (target: NearbyInteractTarget) => void;
  onNearbyActionsChange?: (actions: NearbyInteractAction[]) => void;
  onSyncTransform: (x: number, y: number, z: number, rotY: number, anim: PlayerAnimState) => void;
  castShadow?: boolean;
  carriedHeldProp?: CharacterHeldPropId;
  activeWorkSession?: WorkSessionDoc | null;
  activeWorkplace?: WorkplaceDoc | null;
  workSensors?: InteractionSensor[] | null;
  workQueueSnapshot?: WorkQueueVisualSnapshot | null;
  highlightStationId?: string | null;
  hintsEnabled?: boolean;
  showEmbodiedWorkProps?: boolean;
}

const WALK_SPEED = NAVIGATION_TUNING.WALK_SPEED_MPS;

const STAFF_SKIN_PALETTE = ['#F4C6A0', '#E4B188', '#D1996F'];
const STAFF_HAIR_PALETTE = ['#1E1B18', '#332924', '#4A382E'];

function hashIndex(seed: string, len: number): number {
  let acc = 0;
  for (let i = 0; i < seed.length; i++) {
    acc = (acc * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return acc % Math.max(1, len);
}

export const EnclosedInteriorScene3D: React.FC<EnclosedInteriorScene3DProps> = ({
  building,
  template,
  roomId,
  character,
  remotePlayers,
  localBubbles = {},
  gameHour,
  movementLocked,
  isCriticalStats = false,
  movementSpeedMultiplier = 1,
  localChatBubble,
  inputRef,
  cameraOrbitRef,
  playerPosRef,
  onNearbyTargetChange,
  onNearbyActionsChange,
  onSyncTransform,
  castShadow = true,
  carriedHeldProp = 'none',
  activeWorkSession = null,
  activeWorkplace = null,
  workSensors = null,
  workQueueSnapshot = null,
  highlightStationId = null,
  hintsEnabled = true,
  showEmbodiedWorkProps = false,
}) => {
  const rbRef = useRef<RapierRigidBody>(null);
  const visualRef = useRef<THREE.Group>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const [anim, setAnim] = useState<PlayerAnimState>('idle');
  const animStateRef = useRef<PlayerAnimState>('idle');
  const rotYRef = useRef<number>(template.spawn.rotY);
  const debugInteraction = useMemo(() => isInteractionDebugEnabled(), []);
  const debugPhysics = useMemo(() => isPhysicsDebugEnabled(), []);
  const sensorTrackerRef = useRef<InteractionSensorTracker>(new InteractionSensorTracker());
  const evalMsRef = useRef<number>(0);
  const playerPosScratchRef = useRef({ x: 0, y: 0, z: 0 });
  const visualWorldScratchRef = useRef(new THREE.Vector3());
  const desiredMoveRef = useRef({ vx: 0, vz: 0, isMoving: false });
  const mountStepsRef = useRef(0);
  const syncTimerRef = useRef(0);
  const hasInitRef = useRef(false);
  const lastClampedFrameRef = useRef(false);
  const clampLogThrottleRef = useRef(0);
  const walkStallTrackerRef = useRef(createWalkStallTracker());

  const isJailedHere = Boolean(character.sentence?.active) && building.id === 'polsek';

  const colliders = useMemo(() => buildInteriorColliders(template), [template]);
  const initialSpawn = useMemo<[number, number, number]>(
    () => computeEnclosedSafeSpawn(template, colliders, isJailedHere),
    [colliders, isJailedHere, template]
  );
  const { sensors: baseEnclosedSensors, occluders: enclosedOccluders } = useMemo(
    () =>
      buildEnclosedInteriorSensorsAndOccluders({
        building,
        template,
        isJailedHere,
      }),
    [building, isJailedHere, template]
  );
  const enclosedSensors = useMemo(
    () =>
      workSensors && workSensors.length > 0
        ? [...workSensors, ...baseEnclosedSensors]
        : baseEnclosedSensors,
    [baseEnclosedSensors, workSensors]
  );
  const debugFootprints = useMemo(
    () => (debugPhysics ? buildEnclosedTemplateFootprints(template) : []),
    [debugPhysics, template]
  );

  const { width, depth, height } = template.dimensions;
  const halfW = width / 2;
  const halfD = depth / 2;
  const wallT = 0.28;

  // Hitung bukaan pintu pada dinding selatan (+Z)
  const doorLeftEdge = Math.max(-halfW, template.door.x - template.door.width / 2);
  const doorRightEdge = Math.min(halfW, template.door.x + template.door.width / 2);
  const leftWallSpan = Math.max(0, doorLeftEdge - -halfW);
  const rightWallSpan = Math.max(0, halfW - doorRightEdge);
  const lintelHeight = Math.max(0.25, height - template.door.height);

  useEffect(() => {
    const tracker = sensorTrackerRef.current;
    return () => {
      tracker.reset();
      onNearbyActionsChange?.([]);
      onNearbyTargetChange?.(null);
    };
  }, [onNearbyActionsChange, onNearbyTargetChange]);

  React.useEffect(() => {
    playerPosRef.current.set(initialSpawn[0], initialSpawn[1], initialSpawn[2]);
    hasInitRef.current = true;
    onSyncTransform(initialSpawn[0], initialSpawn[1], initialSpawn[2], template.spawn.rotY, 'idle');
  }, [initialSpawn, onSyncTransform, playerPosRef, roomId, template.spawn.rotY]);

  React.useEffect(() => {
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
    const vx = (ix * cosY + iz * sinY) * speed;
    const vz = (-ix * sinY + iz * cosY) * speed;

    desiredMoveRef.current = { vx, vz, isMoving };

    const curVel = rb.linvel();
    if (isMoving || Math.abs(curVel.x) > 0.005 || Math.abs(curVel.z) > 0.005 || Math.abs(curVel.y) > 0.001) {
      rb.setLinvel({ x: vx, y: 0, z: vz }, true);
    }

    // Hard boundary clamp XZ (sel & anti-tunneling darurat di luar radius kapsul) tanpa menghalangi pintu
    const pos = rb.translation();
    const clampBounds = computeInteriorHardClampBounds({
      halfW,
      halfD,
      cellZone: template.cellZone,
      isJailedHere,
    });
    const clampResult = resolveInteriorBoundaryClamp({
      pos,
      vel: { x: vx, y: 0, z: vz },
      bounds: clampBounds,
      minY: INTERIOR_PHYSICS_CONFIG.fallThroughResetThresholdY,
      maxY: height - 0.5,
      resetY: PLAYER_CAPSULE_CONFIG.interiorFloorSpawnY,
    });
    if (clampResult.needsCorrection) {
      lastClampedFrameRef.current = true;
      if (debugPhysics) {
        const nowSec = performance.now() / 1000;
        if (nowSec - clampLogThrottleRef.current >= 0.4) {
          clampLogThrottleRef.current = nowSec;
          recordPhysicsCorrectionEvent({
            source: 'boundary_clamp',
            detail: `${building.id}: pos=(${pos.x.toFixed(2)},${pos.y.toFixed(3)},${pos.z.toFixed(2)}) -> (${clampResult.x.toFixed(2)},${clampResult.y.toFixed(3)},${clampResult.z.toFixed(2)})`,
            before: { x: pos.x, y: pos.y, z: pos.z },
            after: { x: clampResult.x, y: clampResult.y, z: clampResult.z },
          });
        }
      }
      rb.setTranslation({ x: clampResult.x, y: clampResult.y, z: clampResult.z }, true);
      rb.setLinvel({ x: clampResult.vx, y: clampResult.vy, z: clampResult.vz }, true);
    } else {
      lastClampedFrameRef.current = false;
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
      hasInitializedRef: hasInitRef,
      snapDistance: INTERIOR_PHYSICS_CONFIG.cameraTargetSnapDistanceMeters,
    });

    const { vx, vz, isMoving } = desiredMoveRef.current;
    if (isMoving) {
      const targetRot = Math.atan2(vx, vz);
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

    // Evaluasi sensor meja layanan, fasilitas & pintu keluar secara serempak (dengan uji LOS prop)
    const scratchPos = playerPosScratchRef.current;
    scratchPos.x = syncedPos.x;
    scratchPos.y = syncedPos.y;
    scratchPos.z = syncedPos.z;
    const evalStart = debugInteraction ? performance.now() : 0;
    const evalRes = sensorTrackerRef.current.update({
      nowSec: clock.elapsedTime,
      playerPos: scratchPos,
      playerRotY: rotYRef.current,
      sensors: enclosedSensors,
      occluders: enclosedOccluders,
      captureDebugSnapshot: debugInteraction,
    });
    if (debugInteraction) {
      evalMsRef.current = performance.now() - evalStart;
    }
    if (evalRes.changed) {
      onNearbyActionsChange?.(evalRes.actions);
      onNearbyTargetChange?.(evalRes.actions[0]?.target ?? null);
    }

    syncTimerRef.current += dt;
    if (syncTimerRef.current >= INTERIOR_PHYSICS_CONFIG.syncIntervalSec) {
      syncTimerRef.current = 0;
      onSyncTransform(syncedPos.x, syncedPos.y, syncedPos.z, rotYRef.current, nextAnim);
    }
  }, INTERIOR_PHYSICS_CONFIG.playerVisualPriority);

  const wallMatProps = { color: template.palette.wall, roughness: 0.9 };
  const plinthMatProps = { color: template.palette.plinth, roughness: 0.88 };
  const ceilingLightIntensity = gameHour >= 18 || gameHour < 6 ? 1.45 : 1.05;

  return (
    <group>
      {/* Lantai utama ruangan */}
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial color={template.palette.floor} roughness={0.86} />
      </mesh>

      {/* Langit-langit penuh tertutup + lampu gantung interior */}
      <mesh position={[0, height, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[width + 0.2, depth + 0.2]} />
        <meshStandardMaterial color={template.palette.ceiling} roughness={0.92} />
      </mesh>
      <mesh position={[0, height - 0.06, -depth * 0.18]}>
        <boxGeometry args={[1.6, 0.08, 0.45]} />
        <meshStandardMaterial
          color="#FFF7DF"
          emissive="#FFE19D"
          emissiveIntensity={0.85}
        />
      </mesh>
      <mesh position={[0, height - 0.06, depth * 0.2]}>
        <boxGeometry args={[1.6, 0.08, 0.45]} />
        <meshStandardMaterial
          color="#FFF7DF"
          emissive="#FFE19D"
          emissiveIntensity={0.85}
        />
      </mesh>

      <pointLight
        position={[0, height - 0.45, -depth * 0.18]}
        intensity={ceilingLightIntensity * 14}
        distance={Math.max(width, depth) * 1.4}
        decay={1.4}
        color="#FFF5DC"
      />
      <pointLight
        position={[0, height - 0.45, depth * 0.22]}
        intensity={ceilingLightIntensity * 11}
        distance={Math.max(width, depth) * 1.3}
        decay={1.5}
        color="#FFF5DC"
      />

      {/* Dinding Utara (-Z), Barat (-X), Timur (+X) penuh */}
      <mesh position={[0, height / 2, -halfD - wallT / 2]} receiveShadow>
        <boxGeometry args={[width + wallT * 2, height, wallT]} />
        <meshStandardMaterial {...wallMatProps} />
      </mesh>
      <mesh position={[-halfW - wallT / 2, height / 2, 0]} receiveShadow>
        <boxGeometry args={[wallT, height, depth + wallT * 2]} />
        <meshStandardMaterial {...wallMatProps} />
      </mesh>
      <mesh position={[halfW + wallT / 2, height / 2, 0]} receiveShadow>
        <boxGeometry args={[wallT, height, depth + wallT * 2]} />
        <meshStandardMaterial {...wallMatProps} />
      </mesh>

      {/* Dinding Selatan (+Z) menutup sempurna di sekitar bukaan pintu */}
      {leftWallSpan > 0.05 && (
        <mesh position={[-halfW + leftWallSpan / 2, height / 2, halfD + wallT / 2]} receiveShadow>
          <boxGeometry args={[leftWallSpan + wallT, height, wallT]} />
          <meshStandardMaterial {...wallMatProps} />
        </mesh>
      )}
      {rightWallSpan > 0.05 && (
        <mesh position={[halfW - rightWallSpan / 2, height / 2, halfD + wallT / 2]} receiveShadow>
          <boxGeometry args={[rightWallSpan + wallT, height, wallT]} />
          <meshStandardMaterial {...wallMatProps} />
        </mesh>
      )}
      <mesh position={[template.door.x, height - lintelHeight / 2, halfD + wallT / 2]} receiveShadow>
        <boxGeometry args={[template.door.width + 0.1, lintelHeight, wallT]} />
        <meshStandardMaterial {...wallMatProps} />
      </mesh>

      {/* Lis plinth bawah dinding agar sudut ruangan rapi tanpa celah */}
      <mesh position={[0, 0.22, -halfD + 0.02]}>
        <boxGeometry args={[width, 0.44, 0.05]} />
        <meshStandardMaterial {...plinthMatProps} />
      </mesh>
      <mesh position={[-halfW + 0.02, 0.22, 0]}>
        <boxGeometry args={[0.05, 0.44, depth]} />
        <meshStandardMaterial {...plinthMatProps} />
      </mesh>
      <mesh position={[halfW - 0.02, 0.22, 0]}>
        <boxGeometry args={[0.05, 0.44, depth]} />
        <meshStandardMaterial {...plinthMatProps} />
      </mesh>

      {/* Daun pintu keluar tertutup rapat + keset pintu */}
      <group position={[template.door.x, 0, halfD]}>
        <mesh position={[0, template.door.height / 2, 0.02]}>
          <boxGeometry args={[template.door.width, template.door.height, 0.1]} />
          <meshStandardMaterial color={template.palette.trim} roughness={0.72} />
        </mesh>
        <mesh position={[0, template.door.height / 2, -0.04]}>
          <boxGeometry args={[template.door.width - 0.16, template.door.height - 0.12, 0.04]} />
          <meshStandardMaterial color="#4A3C31" roughness={0.78} />
        </mesh>
        <mesh position={[template.door.width * 0.34, 1.05, -0.07]}>
          <boxGeometry args={[0.14, 0.05, 0.05]} />
          <meshStandardMaterial color="#F2BC2E" roughness={0.35} metalness={0.5} />
        </mesh>
        <mesh position={[0, 0.02, -0.58]} receiveShadow>
          <boxGeometry args={[template.door.width + 0.15, 0.03, 0.85]} />
          <meshStandardMaterial color={template.palette.accent} roughness={0.9} />
        </mesh>
      </group>

      {/* Jendela palsu menampilkan latar siang/sore/malam tanpa dunia luar */}
      {template.windows.map((win, idx) => (
        <FakeWindowBackdrop
          key={`${win.wall}_${idx}`}
          spec={win}
          roomWidth={width}
          roomDepth={depth}
          gameHour={gameHour}
          trimColor={template.palette.trim}
        />
      ))}

      {/* Furnitur & properti interior template */}
      {template.props.map((prop) => (
        <TemplatePropMesh key={prop.id} prop={prop} />
      ))}

      {/* Indikator Stasiun Kerja & Antrean NPC Embodied atau Staff/NPC Statis Bawaan */}
      {workQueueSnapshot ? (
        <WorkQueueNpcs3D
          boss={workQueueSnapshot.boss}
          queueNpcs={workQueueSnapshot.queueNpcs}
          castShadow={castShadow}
        />
      ) : (
        <>
          {/* NPC Petugas / Penjaga di belakang meja */}
          {template.staffPoints.map((sp, idx) => {
            const seed = `${building.id}_staff_${idx}`;
            const skin = STAFF_SKIN_PALETTE[hashIndex(seed + '_sk', STAFF_SKIN_PALETTE.length)];
            const hair = STAFF_HAIR_PALETTE[hashIndex(seed + '_hr', STAFF_HAIR_PALETTE.length)];
            return (
              <group key={seed} position={[sp.x, 0.02, sp.z]} rotation={[0, sp.rotY, 0]}>
                <AvatarMesh
                  uid={seed}
                  gender={idx % 2 === 0 ? 'laki-laki' : 'perempuan'}
                  skinColor={skin}
                  hairColor={hair}
                  shirtColor={template.palette.accent}
                  pantsColor="#334155"
                  anim="idle"
                  castShadow={castShadow}
                />
              </group>
            );
          })}

          {/* NPC Warga statis / pengunjung di dalam bangunan */}
          {template.npcSpawnPoints.map((np, idx) => {
            const seed = `${building.id}_npc_${idx}`;
            const skin = STAFF_SKIN_PALETTE[hashIndex(seed + '_sk', STAFF_SKIN_PALETTE.length)];
            const hair = STAFF_HAIR_PALETTE[hashIndex(seed + '_hr', STAFF_HAIR_PALETTE.length)];
            const shirtColors = ['#D64937', '#2E7AC4', '#2D7A4E', '#B87842'];
            const shirt = shirtColors[hashIndex(seed + '_sh', shirtColors.length)];
            return (
              <group key={seed} position={[np.x, 0.02, np.z]} rotation={[0, np.rotY, 0]}>
                <AvatarMesh
                  uid={seed}
                  gender={idx % 2 === 1 ? 'laki-laki' : 'perempuan'}
                  skinColor={skin}
                  hairColor={hair}
                  shirtColor={shirt}
                  pantsColor="#475569"
                  anim="idle"
                  castShadow={castShadow}
                />
              </group>
            );
          })}
        </>
      )}

      <WorkstationProps3D
        workplaceId={building.id}
        locationScope="interior"
        activeSession={activeWorkSession}
        workplace={activeWorkplace}
        queueSnapshot={workQueueSnapshot}
        highlightStationId={highlightStationId}
        hintsEnabled={hintsEnabled}
        visible={showEmbodiedWorkProps}
      />

      {/* Collider fisik lantai, atap, 4 dinding, dan furnitur */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={colliders.floor.halfExtents} position={colliders.floor.center} />
        <CuboidCollider args={colliders.ceiling.halfExtents} position={colliders.ceiling.center} />
        {colliders.perimeterWalls.map((wall) => (
          <CuboidCollider key={wall.id} args={wall.halfExtents} position={wall.center} />
        ))}
        {colliders.propColliders.map((prop) => (
          <CuboidCollider key={prop.id} args={prop.halfExtents} position={prop.center} />
        ))}
      </RigidBody>

      {/* Pemain lokal di dalam ruangan tertutup */}
      <RigidBody
        ref={rbRef}
        position={initialSpawn}
        colliders={false}
        canSleep={false}
        enabledRotations={[false, false, false]}
        enabledTranslations={[true, false, true]}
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
            heldProp={carriedHeldProp}
            headwear={
              activeWorkSession &&
              activeWorkSession.status === 'working' &&
              activeWorkSession.runtimeFamily === 'produksi_teknis' &&
              (building.id === 'factory_rancaekek' ||
                building.id === 'gudang_ekspedisi_rancaekek')
                ? 'helm_proyek'
                : undefined
            }
            hasApron={Boolean(
              activeWorkSession &&
                activeWorkSession.status === 'working' &&
                (activeWorkSession.runtimeFamily === 'kasir_toko' ||
                  activeWorkSession.runtimeFamily === 'lapak_niaga')
            )}
            castShadow={castShadow}
          />
        </group>
        <FloatingTag name={character.name} chatBubble={localChatBubble} isSelf />
      </RigidBody>

      {/* Pemain lain di instance interior yang sama */}
      <RemotePlayers players={remotePlayers} localBubbles={localBubbles} castShadow={castShadow} />

      {debugInteraction && (
        <InteractionDebugVisuals3D
          sceneLabel={building.name}
          sensors={enclosedSensors}
          occluders={enclosedOccluders}
          trackerRef={sensorTrackerRef}
          evalMsRef={evalMsRef}
        />
      )}
      {debugPhysics && (
        <PhysicsDebugVisuals3D
          sceneLabel={`Bangunan: ${building.name}`}
          rbRef={rbRef}
          visualRef={visualRef}
          playerPosRef={playerPosRef}
          autoRecordOnMount
          spawnMarker={{ x: initialSpawn[0], y: initialSpawn[1], z: initialSpawn[2] }}
          doorZoneMarker={{ x: template.door.x, z: halfD, radius: template.exitRadius }}
          footprints={debugFootprints}
          lastClampedFrameRef={lastClampedFrameRef}
        />
      )}
    </group>
  );
};
