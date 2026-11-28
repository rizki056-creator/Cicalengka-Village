import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  CapsuleCollider,
  RapierRigidBody,
  RigidBody,
  useBeforePhysicsStep,
} from '@react-three/rapier';
import * as THREE from 'three';
import balanceJson from '../../../functions/src/config/balance.json';
import type { CharacterHeldPropId } from './assets/CharacterLowPoly';
import { AvatarMesh } from '../components/AvatarMesh';
import { FloatingTag } from '../components/FloatingTag';
import type { PlayerInputState } from '../components/MobileControls';
import { getEffectiveWalkSpeed } from '../firebase/vitalsUiHelpers';
import type { ClientDeterministicNpcPose } from '../firebase/npcDeterminism';
import { getMinigameVenueById } from '../../../functions/src/helpers/minigamesMultiplayer';
import type {
  BusinessDoc,
  CharacterDoc,
  ConstructionDoc,
  LandPlotDoc,
  MinigameRoomDoc,
  PlayerAnimState,
  PropertyDoc,
  VehicleDoc,
  ZoneId,
} from '../types/game';
import type { CameraOrbitState } from './ThirdPersonCamera';
import { clearKeysRecord, isTextInputElement, isTypingInTextInput } from './inputGuard';
import { InteractionSensorTracker } from './interactions/sensorEvaluator';
import { buildExteriorOccluders, buildExteriorSensors } from './interactions/sensorBuilders';
import { isInteractionDebugEnabled } from './interactions/interactionDebug';
import { InteractionDebugVisuals3D } from './interactions/InteractionDebugVisuals3D';
import type {
  DynamicSensorSources,
  InteractionSensor,
  NearbyInteractAction,
  NearbyInteractTarget,
} from './interactions/sensorTypes';
import type { ActiveNavigationState } from './interactions/useLocationGate';
import { NAVIGATION_TUNING } from './interactions/navigationConfig';
import { isWithinDestination } from './interactions/registry';
import { ensureSafeSpawnPosition } from './layout/layoutHelpers';
import {
  createWalkStallTracker,
  stepWalkStallTracker,
  syncPlayerCameraTargetFromVisual,
} from './interiorPhysicsHelpers';
import {
  INTERIOR_PHYSICS_CONFIG,
  PLAYER_CAPSULE_CONFIG,
} from './physicsConfig';
import { isPhysicsDebugEnabled, recordPhysicsCorrectionEvent } from './physicsDebug';
import { PhysicsDebugVisuals3D } from './PhysicsDebugVisuals3D';
import type { NpcTrafficPositionEntry } from './vehicles/NpcTraffic3D';
import { checkTrafficVehicleHitPlayer, type TrafficVehicleHitEvent } from './vehicles/trafficCollision';
import { vehicleAudio } from './vehicles/vehicleAudio';
import type { CulledRemoteVehicle } from './vehicles/vehicleMultiplayer';
import {
  findHighwayGateCrossing,
  type IntercityHighwayGateDef,
} from './vehicles/vehiclePhysics';
import { POLSEK_POS, STATION_SPAWN } from './worldConstants';

export type { NearbyInteractTarget };

interface LocalPlayerProps {
  character: CharacterDoc;
  currentZone: ZoneId;
  gameHour?: number;
  serverOffsetMs?: number;
  vehicles?: VehicleDoc[];
  properties?: PropertyDoc[];
  businesses?: BusinessDoc[];
  landPlots?: LandPlotDoc[];
  constructions?: ConstructionDoc[];
  nearbyNpc?: ClientDeterministicNpcPose | null;
  dynamicSensorSourcesRef?: React.MutableRefObject<DynamicSensorSources>;
  movementLocked: boolean;
  isCriticalStats: boolean;
  movementSpeedMultiplier?: number;
  localChatBubble: string | null;
  inputRef: React.MutableRefObject<PlayerInputState>;
  cameraOrbitRef: React.MutableRefObject<CameraOrbitState>;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  onNearbyTargetChange?: (target: NearbyInteractTarget) => void;
  onNearbyActionsChange?: (actions: NearbyInteractAction[]) => void;
  onSyncTransform: (x: number, y: number, z: number, rotY: number, anim: PlayerAnimState) => void;
  activeNav?: ActiveNavigationState | null;
  onAutoWalkCancel?: (reason?: string) => void;
  preferLivePos?: boolean;
  castShadow?: boolean;
  npcTrafficPosMapRef?: React.MutableRefObject<Record<string, NpcTrafficPositionEntry>>;
  remoteVehicles?: CulledRemoteVehicle[];
  onHitByTrafficVehicle?: (hit: TrafficVehicleHitEvent) => void;
  onCrossHighwayGate?: (gate: IntercityHighwayGateDef) => void;
  activeMinigameRoom?: MinigameRoomDoc | null;
  extraWorkSensors?: InteractionSensor[] | null;
  carriedHeldProp?: CharacterHeldPropId;
}

const BASE_SPEED = NAVIGATION_TUNING.WALK_SPEED_MPS;

export const LocalPlayer: React.FC<LocalPlayerProps> = ({
  character,
  currentZone,
  gameHour = 12,
  serverOffsetMs = 0,
  vehicles = [],
  properties,
  businesses,
  landPlots,
  constructions,
  nearbyNpc,
  dynamicSensorSourcesRef,
  movementLocked,
  isCriticalStats,
  movementSpeedMultiplier = 1,
  localChatBubble,
  inputRef,
  cameraOrbitRef,
  playerPosRef,
  onNearbyTargetChange,
  onNearbyActionsChange,
  onSyncTransform,
  activeNav = null,
  onAutoWalkCancel,
  preferLivePos = false,
  castShadow = true,
  npcTrafficPosMapRef,
  remoteVehicles = [],
  onHitByTrafficVehicle,
  onCrossHighwayGate,
  activeMinigameRoom = null,
  extraWorkSensors = null,
  carriedHeldProp = 'none',
}) => {
  const rbRef = useRef<RapierRigidBody>(null);
  const visualRef = useRef<THREE.Group>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const [anim, setAnim] = useState<PlayerAnimState>('idle');
  const animStateRef = useRef<PlayerAnimState>('idle');
  const [spawnResolution] = useState(() => {
    const rawPos = preferLivePos
      ? { x: playerPosRef.current.x, y: playerPosRef.current.y, z: playerPosRef.current.z, rotY: 0 }
      : (character.lastPosition ?? STATION_SPAWN);
    if (currentZone !== 'cicalengka') {
      return {
        coords: [rawPos.x, Math.max(0.5, rawPos.y ?? 1), rawPos.z] as [number, number, number],
        rotY: rawPos.rotY ?? 0,
        relocated: false,
      };
    }
    const res = ensureSafeSpawnPosition(rawPos, {
      isJailed: Boolean(character.sentence?.active),
    });
    return {
      coords: [res.position.x, Math.max(0.5, res.position.y), res.position.z] as [number, number, number],
      rotY: res.position.rotY ?? rawPos.rotY ?? 0,
      relocated: res.relocated,
    };
  });
  const initialSpawn = spawnResolution.coords;
  const rotYRef = useRef(spawnResolution.rotY);
  const debugInteraction = useMemo(() => isInteractionDebugEnabled(), []);
  const debugPhysics = useMemo(() => isPhysicsDebugEnabled(), []);
  const sensorTrackerRef = useRef<InteractionSensorTracker>(new InteractionSensorTracker());
  const evalMsRef = useRef<number>(0);
  const playerPosScratchRef = useRef({ x: 0, y: 0, z: 0 });
  const visualWorldScratchRef = useRef(new THREE.Vector3());
  const desiredMoveRef = useRef({ vx: 0, vz: 0, isMoving: false });
  const walkStallTrackerRef = useRef(createWalkStallTracker());
  const autoWalkCancelReasonRef = useRef<string | null>(null);
  const combinedSensorsCacheRef = useRef<{
    ext: InteractionSensor[] | null;
    npcs: InteractionSensor[] | null;
    parked: InteractionSensor[] | null;
    remote: InteractionSensor[] | null;
    work: InteractionSensor[] | null;
    merged: InteractionSensor[];
  }>({
    ext: null,
    npcs: null,
    parked: null,
    remote: null,
    work: null,
    merged: [],
  });
  const syncTimerRef = useRef(0);
  const heartbeatTimerRef = useRef(0);
  const hasInitializedPosRef = useRef(false);
  const lastSentPos = useRef({ x: 9999, y: 9999, z: 9999, rotY: 9999, anim: 'idle' as PlayerAnimState });
  const autoWaypointIdxRef = useRef(1);
  const autoWalkSigRef = useRef<string>('');
  const stuckTimerRef = useRef(0);
  const stuckAnchorRef = useRef<{ x: number; z: number } | null>(null);
  const stumbleUntilRef = useRef(0);
  const lastTrafficHitAtRef = useRef(0);
  const pendingTrafficHitRef = useRef<TrafficVehicleHitEvent | null>(null);
  const crossGateLockUntilRef = useRef(Date.now() + 900);
  const placedMinigameRoomIdRef = useRef<string | null>(null);
  const [cooldownTick, setCooldownTick] = useState(0);

  const shiftCooldownMs = (balanceJson.antiFarming?.shiftCooldownSec ?? 45) * 1000;
  const lastShiftEndedAtMs = character.lastShiftEndedAtMs ?? 0;

  useEffect(() => {
    if (!lastShiftEndedAtMs) return;
    const remMs = lastShiftEndedAtMs + shiftCooldownMs - (Date.now() + serverOffsetMs);
    if (remMs <= 0) return;
    const interval = window.setInterval(() => {
      setCooldownTick((t) => t + 1);
      if (Date.now() + serverOffsetMs >= lastShiftEndedAtMs + shiftCooldownMs) {
        window.clearInterval(interval);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [lastShiftEndedAtMs, serverOffsetMs, shiftCooldownMs]);

  const exteriorOccluders = useMemo(
    () =>
      buildExteriorOccluders({
        zone: currentZone,
        properties,
        constructions,
        landPlots,
      }),
    [constructions, currentZone, landPlots, properties]
  );

  const exteriorSensors = useMemo(
    () => {
      void cooldownTick;
      return buildExteriorSensors({
        character,
        zone: currentZone,
        gameHour,
        serverNowMs: Date.now() + serverOffsetMs,
        properties,
        businesses,
        landPlots,
        constructions,
        vehicles,
      });
    },
    [
      businesses,
      character,
      constructions,
      cooldownTick,
      currentZone,
      gameHour,
      landPlots,
      properties,
      serverOffsetMs,
      vehicles,
    ]
  );

  useEffect(() => {
    const tracker = sensorTrackerRef.current;
    return () => {
      tracker.reset();
      onNearbyActionsChange?.([]);
      onNearbyTargetChange?.(null);
    };
  }, [onNearbyActionsChange, onNearbyTargetChange]);

  useEffect(() => {
    const sig = activeNav?.autoWalk
      ? `${activeNav.menuId}:${activeNav.destination.id}:${activeNav.waypoints.length}`
      : '';
    if (sig !== autoWalkSigRef.current) {
      autoWalkSigRef.current = sig;
      autoWaypointIdxRef.current = 1;
      stuckTimerRef.current = 0;
      stuckAnchorRef.current = null;
    }
  }, [activeNav]);

  useEffect(() => {
    if (spawnResolution.relocated) {
      if (debugPhysics) {
        recordPhysicsCorrectionEvent({
          source: 'spawn_relocate',
          detail: 'Spawn awal dipindahkan oleh ensureSafeSpawnPosition',
          after: { x: initialSpawn[0], y: initialSpawn[1], z: initialSpawn[2] },
        });
      }
      playerPosRef.current.set(initialSpawn[0], initialSpawn[1], initialSpawn[2]);
      onSyncTransform(initialSpawn[0], initialSpawn[1], initialSpawn[2], spawnResolution.rotY, 'idle');
    }
  }, [debugPhysics, initialSpawn, onSyncTransform, playerPosRef, spawnResolution.relocated, spawnResolution.rotY]);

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

  useBeforePhysicsStep(() => {
    const rb = rbRef.current;
    if (!rb) return;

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
    const hasManualInput = len > 0.1;

    if (hasManualInput && activeNav?.autoWalk && !autoWalkCancelReasonRef.current) {
      autoWalkCancelReasonRef.current = 'Jalan otomatis dihentikan — kendali manual aktif.';
    }

    const speed = getEffectiveWalkSpeed(BASE_SPEED, isCriticalStats, movementSpeedMultiplier, 0.55);
    const pos = rb.translation();

    let worldVx = 0;
    let worldVz = 0;
    let isMoving = false;

    if (hasManualInput) {
      const nix = ix / Math.max(1, len);
      const niz = iz / Math.max(1, len);
      const yaw = cameraOrbitRef.current.yaw;
      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);
      worldVx = (nix * cosY + niz * sinY) * speed;
      worldVz = (-nix * sinY + niz * cosY) * speed;
      isMoving = true;
      stuckTimerRef.current = 0;
      stuckAnchorRef.current = null;
    } else if (
      !movementLocked &&
      activeNav?.autoWalk &&
      activeNav.destination.zone === currentZone &&
      !isWithinDestination({ x: pos.x, z: pos.z }, activeNav.destination, -0.35)
    ) {
      const wps = activeNav.waypoints;
      let idx = Math.min(autoWaypointIdxRef.current, Math.max(0, wps.length - 1));
      while (idx < wps.length - 1) {
        const wp = wps[idx];
        if (Math.hypot(wp.x - pos.x, wp.z - pos.z) <= NAVIGATION_TUNING.WAYPOINT_REACH_RADIUS_METERS) {
          idx++;
        } else {
          break;
        }
      }
      autoWaypointIdxRef.current = idx;
      const targetPt = wps[idx] ?? activeNav.destination.arrivalPoint;
      const dx = targetPt.x - pos.x;
      const dz = targetPt.z - pos.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.25) {
        worldVx = (dx / dist) * speed;
        worldVz = (dz / dist) * speed;
        isMoving = true;

        // Deteksi jalan otomatis macet
        if (!stuckAnchorRef.current) {
          stuckAnchorRef.current = { x: pos.x, z: pos.z };
          stuckTimerRef.current = 0;
        } else {
          const progressed = Math.hypot(
            pos.x - stuckAnchorRef.current.x,
            pos.z - stuckAnchorRef.current.z
          );
          if (progressed >= NAVIGATION_TUNING.AUTO_WALK_MIN_PROGRESS_METERS) {
            stuckAnchorRef.current = { x: pos.x, z: pos.z };
            stuckTimerRef.current = 0;
          } else {
            stuckTimerRef.current += INTERIOR_PHYSICS_CONFIG.fixedTimeStepSec;
            if (stuckTimerRef.current >= NAVIGATION_TUNING.AUTO_WALK_STUCK_TIMEOUT_SEC) {
              stuckTimerRef.current = 0;
              stuckAnchorRef.current = null;
              worldVx = 0;
              worldVz = 0;
              isMoving = false;
              if (!autoWalkCancelReasonRef.current) {
                autoWalkCancelReasonRef.current =
                  'Jalan otomatis terhenti karena halangan. Lanjutkan jalan manual mengikuti panah arah.';
              }
            }
          }
        }
      }
    } else {
      stuckTimerRef.current = 0;
      stuckAnchorRef.current = null;
    }

    const currentVel = rb.linvel();
    const nowWall = Date.now();

    if (nowWall < stumbleUntilRef.current) {
      desiredMoveRef.current = { vx: currentVel.x, vz: currentVel.z, isMoving: false };
      rb.setLinvel({ x: currentVel.x * 0.92, y: currentVel.y, z: currentVel.z * 0.92 }, true);
      return;
    }

    if (
      !character.activeSleep &&
      !character.activeTrip &&
      !character.sentence?.active &&
      nowWall - lastTrafficHitAtRef.current >= 1650
    ) {
      const npcTrafficEntries = npcTrafficPosMapRef
        ? Object.values(npcTrafficPosMapRef.current)
        : [];
      if (npcTrafficEntries.length > 0 || remoteVehicles.length > 0) {
        const hit = checkTrafficVehicleHitPlayer({
          playerX: pos.x,
          playerZ: pos.z,
          playerRadius: PLAYER_CAPSULE_CONFIG.radius,
          npcTrafficEntries,
          remoteVehicles,
        });
        if (hit) {
          lastTrafficHitAtRef.current = nowWall;
          stumbleUntilRef.current = nowWall + 650;
          autoWalkCancelReasonRef.current = null;
          desiredMoveRef.current = { vx: hit.knockVx, vz: hit.knockVz, isMoving: false };
          rb.setLinvel({ x: hit.knockVx, y: hit.knockVy, z: hit.knockVz }, true);
          pendingTrafficHitRef.current = hit;
          vehicleAudio.playCrash(hit.severity);
          return;
        }
      }
    }

    desiredMoveRef.current = { vx: worldVx, vz: worldVz, isMoving };

    const cleanVy = Math.abs(currentVel.y) < 0.08 ? 0 : currentVel.y;
    if (isMoving || Math.abs(currentVel.x) > 0.005 || Math.abs(currentVel.z) > 0.005) {
      rb.setLinvel({ x: worldVx, y: cleanVy, z: worldVz }, true);
    }

    // Penegakan kurungan sel tahanan Polsek jika karakter sedang menjalani hukuman aktif
    const isJailed = Boolean(character.sentence?.active);
    if (isJailed && currentZone === 'cicalengka') {
      const jc = POLSEK_POS.jailCenter;
      const dxJail = pos.x - jc.x;
      const dzJail = pos.z - jc.z;
      const distJail = Math.hypot(dxJail, dzJail);
      if (distJail > Math.min(3.1, POLSEK_POS.jailRadius - 1.5)) {
        if (debugPhysics) {
          recordPhysicsCorrectionEvent({
            source: 'jail_clamp',
            detail: `Tahanan dikembalikan ke sel (${distJail.toFixed(2)}m)`,
            before: { x: pos.x, y: pos.y, z: pos.z },
            after: { x: jc.x, y: 1.0, z: jc.z },
          });
        }
        rb.setTranslation({ x: jc.x, y: 1.0, z: jc.z }, true);
        rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
    }

    if (
      activeMinigameRoom &&
      activeMinigameRoom.kind !== 'balap_motor' &&
      (activeMinigameRoom.status === 'countdown' || activeMinigameRoom.status === 'playing') &&
      activeMinigameRoom.zone === currentZone &&
      placedMinigameRoomIdRef.current !== activeMinigameRoom.id
    ) {
      placedMinigameRoomIdRef.current = activeMinigameRoom.id;
      const venue = getMinigameVenueById(activeMinigameRoom.venueId);
      if (venue) {
        const insidePitch =
          Math.abs(pos.x - venue.center.x) <= venue.length / 2 - 0.6 &&
          Math.abs(pos.z - venue.center.z) <= venue.width / 2 - 0.6;
        if (!insidePitch) {
          const myTeam = activeMinigameRoom.participants[character.uid]?.team === 'b' ? 'b' : 'a';
          const spawnX = venue.center.x + (myTeam === 'b' ? 3.5 : -3.5);
          const spawnZ = venue.center.z;
          rb.setTranslation({ x: spawnX, y: 0.9, z: spawnZ }, true);
          rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
          rotYRef.current = myTeam === 'b' ? -Math.PI / 2 : Math.PI / 2;
        }
      }
    } else if (!activeMinigameRoom) {
      placedMinigameRoomIdRef.current = null;
    }
  });

  useFrame(({ clock }, delta) => {
    const rb = rbRef.current;
    if (!rb) return;
    const dt = Math.min(delta, INTERIOR_PHYSICS_CONFIG.maxFrameDeltaSec);

    if (pendingTrafficHitRef.current) {
      const hitEvent = pendingTrafficHitRef.current;
      pendingTrafficHitRef.current = null;
      onHitByTrafficVehicle?.(hitEvent);
    }

    if (autoWalkCancelReasonRef.current) {
      const reason = autoWalkCancelReasonRef.current;
      autoWalkCancelReasonRef.current = null;
      onAutoWalkCancel?.(reason);
    }

    const pos = rb.translation();
    const syncedPos = syncPlayerCameraTargetFromVisual({
      rbPos: pos,
      visualGroup: visualRef.current,
      scratchWorldPos: visualWorldScratchRef.current,
      playerPosRef,
      hasInitializedRef: hasInitializedPosRef,
      snapDistance: INTERIOR_PHYSICS_CONFIG.exteriorTargetSnapDistanceMeters,
    });

    if (
      onCrossHighwayGate &&
      !movementLocked &&
      !character.activeTrip &&
      !character.activeSleep &&
      !character.sentence?.active &&
      (character.currentZone || 'cicalengka') === currentZone &&
      Date.now() >= crossGateLockUntilRef.current
    ) {
      const crossedGate = findHighwayGateCrossing(syncedPos.x, syncedPos.z, currentZone);
      if (crossedGate) {
        crossGateLockUntilRef.current = Date.now() + 3000;
        onCrossHighwayGate(crossedGate);
        return;
      }
    }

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

    // Evaluasi seluruh sensor interaksi (statis, properti, kavling, NPC, kendaraan terparkir & remote)
    // Gunakan cache array berbasis referensi agar tidak mengalokasi array baru setiap frame
    const dynamicSources = dynamicSensorSourcesRef?.current;
    const npcsArr = dynamicSources?.npcs ?? null;
    const parkedArr = dynamicSources?.parkedVehicles ?? null;
    const remoteArr = dynamicSources?.remoteVehicles ?? null;
    const workArr = extraWorkSensors ?? null;
    const cache = combinedSensorsCacheRef.current;
    if (
      cache.ext !== exteriorSensors ||
      cache.npcs !== npcsArr ||
      cache.parked !== parkedArr ||
      cache.remote !== remoteArr ||
      cache.work !== workArr
    ) {
      cache.ext = exteriorSensors;
      cache.npcs = npcsArr;
      cache.parked = parkedArr;
      cache.remote = remoteArr;
      cache.work = workArr;
      if (!npcsArr && !parkedArr && !remoteArr && !workArr) {
        cache.merged = exteriorSensors;
      } else {
        const merged: InteractionSensor[] = [...exteriorSensors];
        if (workArr?.length) merged.push(...workArr);
        if (npcsArr?.length) merged.push(...npcsArr);
        if (parkedArr?.length) merged.push(...parkedArr);
        if (remoteArr?.length) merged.push(...remoteArr);
        cache.merged = merged;
      }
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
      sensors: cache.merged,
      occluders: exteriorOccluders,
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
    heartbeatTimerRef.current += dt;
    if (!character.activeTrip && syncTimerRef.current >= INTERIOR_PHYSICS_CONFIG.syncIntervalSec) {
      syncTimerRef.current = 0;
      const moved =
        Math.abs(syncedPos.x - lastSentPos.current.x) > 0.04 ||
        Math.abs(syncedPos.z - lastSentPos.current.z) > 0.04 ||
        Math.abs(syncedPos.y - lastSentPos.current.y) > 0.05 ||
        Math.abs(rotYRef.current - lastSentPos.current.rotY) > 0.05 ||
        nextAnim !== lastSentPos.current.anim;
      const heartbeatDue = heartbeatTimerRef.current >= 15;

      if (moved || heartbeatDue) {
        heartbeatTimerRef.current = 0;
        lastSentPos.current = {
          x: syncedPos.x,
          y: syncedPos.y,
          z: syncedPos.z,
          rotY: rotYRef.current,
          anim: nextAnim,
        };
        onSyncTransform(syncedPos.x, syncedPos.y, syncedPos.z, rotYRef.current, nextAnim);
      }
    }
  }, INTERIOR_PHYSICS_CONFIG.playerVisualPriority);

  return (
    <>
      <RigidBody
        ref={rbRef}
        position={initialSpawn}
        colliders={false}
        canSleep={false}
        enabledRotations={[false, false, false]}
        mass={PLAYER_CAPSULE_CONFIG.mass}
        linearDamping={PLAYER_CAPSULE_CONFIG.exteriorLinearDamping}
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
            castShadow={castShadow}
          />
        </group>
        <FloatingTag name={character.name} chatBubble={localChatBubble} isSelf />
      </RigidBody>
      {debugInteraction && (
        <InteractionDebugVisuals3D
          sceneLabel="Eksterior"
          sensors={exteriorSensors}
          occluders={exteriorOccluders}
          trackerRef={sensorTrackerRef}
          dynamicSensorSourcesRef={dynamicSensorSourcesRef}
          evalMsRef={evalMsRef}
        />
      )}
      {debugPhysics && (
        <PhysicsDebugVisuals3D
          sceneLabel={`Eksterior: ${currentZone}`}
          rbRef={rbRef}
          visualRef={visualRef}
          playerPosRef={playerPosRef}
          autoRecordOnMount={false}
          spawnMarker={{ x: initialSpawn[0], y: initialSpawn[1], z: initialSpawn[2] }}
        />
      )}
    </>
  );
};
