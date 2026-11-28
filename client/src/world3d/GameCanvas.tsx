import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import * as THREE from 'three';
import type { PlayerInputState } from '../components/MobileControls';
import type { ClientDeterministicNpcPose, ClientLawAlert } from '../firebase/npcDeterminism';
import type {
  BusinessDoc,
  BusinessStockDoc,
  CharacterDoc,
  ConstructionDoc,
  FurniturePlacement,
  GameConfigDoc,
  GraphicsQuality,
  InteriorBuildingDef,
  InteriorTemplateDef,
  LandPlotDoc,
  MinigameRoomDoc,
  PlayerAnimState,
  PropertyDoc,
  PropertyListingDoc,
  RTDBPlayer,
  RTDBVehicle,
  SecurityInstallDoc,
  TrainScheduleConfig,
  VehicleDoc,
  ZoneId,
} from '../types/game';
import { BusinessInterior3D } from './BusinessInterior3D';
import {
  CameraRig,
  type CameraModeId,
  type CameraOrbitState,
  type CutsceneCameraTarget,
  type DroneCameraState,
  type DroneTelemetry,
} from './camera/CameraRig';
import { CicalengkaWorld } from './CicalengkaWorld';
import {
  CourierMarkers3D,
  type RuteProximityState,
} from './CourierMarkers3D';
import {
  FieldWorkMarkers3D,
  type FieldProximityState,
} from './FieldWorkMarkers3D';
import { DayNightCycle, type SleepTimeLapseConfig } from './DayNightCycle';
import { DestinationGuide3D, type OffscreenTargetIndicator } from './DestinationGuide3D';
import { DestinationZoneWorld } from './DestinationZoneWorld';
import { INTERIOR_TILE_SIZE } from './FurnitureModels3D';
import { BuildingEntranceRings } from './interiors/BuildingEntranceRings';
import { EnclosedInteriorScene3D } from './interiors/EnclosedInteriorScene3D';
import { buildCustomRoomCameraBounds } from './interiors/InteriorColliderBuilder';
import { InstancedProps } from './InstancedProps';
import type { ActiveNavigationState } from './interactions/useLocationGate';
import type { DynamicSensorSources, InteractionSensor, NearbyInteractAction } from './interactions/sensorTypes';
import type { CharacterHeldPropId } from './assets/CharacterLowPoly';
import type { WorkSessionDoc } from '../types/game';
import type { WorkQueueVisualSnapshot } from './work/workTypes';
import { WorkQueueNpcs3D } from './work/WorkQueueNpcs3D';
import { WorkstationProps3D } from './work/WorkstationProps3D';
import { InteriorScene3D } from './InteriorScene3D';
import { LocalPlayer, type NearbyInteractTarget } from './LocalPlayer';
import {
  detectIsSoftwareWebGL,
  quantizeServerNowMs,
  resolveEffectiveGraphicsProfile,
} from './performanceConfig';
import { INTERIOR_PHYSICS_CONFIG } from './physicsConfig';
import { isPhysicsDebugEnabled } from './physicsDebug';
import { NpcCrowd, type NpcWorldPositionEntry } from './NpcCrowd';
import { RemotePlayers } from './RemotePlayers';
import { Train3D } from './Train3D';
import {
  TRAIN_CUTSCENE_SWITCH_PROGRESS,
  TrainCutscene3D,
} from './TrainCutscene3D';
import { WeatherEffects3D, type WeatherKind } from './assets/WeatherEffects3D';
import type { RemotePlayerAppearance, SyncVehicleTransformPayload } from './useMultiplayerSync';
import { ParkedVehicles3D, type NearbyVehicleTarget } from './vehicles/ParkedVehicles3D';
import { NpcTraffic3D, type NpcTrafficPositionEntry } from './vehicles/NpcTraffic3D';
import { OjekNpcRide3D } from './vehicles/OjekNpcRide3D';
import {
  RemoteVehicles3D,
  type NearbyPassengerVehicleTarget,
} from './vehicles/RemoteVehicles3D';
import type { TrafficVehicleHitEvent } from './vehicles/trafficCollision';
import type { CulledRemoteVehicle } from './vehicles/vehicleMultiplayer';
import {
  PlayerVehicleController,
  type ActiveDriveVehicle,
  type ExitVehiclePayload,
  type PedestrianCollisionInfo,
} from './vehicles/PlayerVehicleController';
import type { MotorCompanionRider } from './vehicles/motorTandem';
import type {
  DrivingTelemetrySnapshot,
  IntercityHighwayGateDef,
  TurnSignalMode,
} from './vehicles/vehiclePhysics';
import { CutsceneDirector3D } from './cutscene/CutsceneDirector3D';
import { getCutsceneDef } from './cutscene/cutsceneConfig';
import type { CutsceneId, CutsceneLocale } from './cutscene/cutsceneTypes';
import {
  MinigameWorldController,
  type MinigameActionControls,
} from './MinigameWorldController';

export interface ActiveCanvasCutscene {
  id: CutsceneId;
  locale: CutsceneLocale;
  elapsedSecRef: React.MutableRefObject<number>;
  reducedMotion?: boolean;
}

export interface InteriorSessionProps {
  property: PropertyDoc;
  mode: 'resident' | 'preview';
  decorationMode: boolean;
  draftFurniture: FurniturePlacement[];
  selectedInstanceId: string | null;
  pendingFurnitureId: string | null;
  pendingRotation: 0 | 90 | 180 | 270;
  hoverCell: { gx: number; gz: number } | null;
  onHoverCell: (cell: { gx: number; gz: number } | null) => void;
  onSelectPlaced: (instanceId: string) => void;
  onTapGridCell: (gx: number, gz: number) => void;
}

export interface BusinessSessionProps {
  business: BusinessDoc;
  stock: BusinessStockDoc[];
}

export interface BuildingInteriorSessionProps {
  building: InteriorBuildingDef;
  roomId: string;
  template: InteriorTemplateDef;
}

export interface WorkSceneBridgeProps {
  carriedHeldProp?: CharacterHeldPropId;
  activeWorkSession?: WorkSessionDoc | null;
  activeWorkplace?: import('../types/game').WorkplaceDoc | null;
  highlightStationId?: string | null;
  exteriorWorkplaceId?: string | null;
  exteriorQueueSnapshot?: WorkQueueVisualSnapshot | null;
  exteriorWorkSensors?: InteractionSensor[] | null;
  interiorWorkSensors?: InteractionSensor[] | null;
  interiorQueueSnapshot?: WorkQueueVisualSnapshot | null;
  showInteriorWorkProps?: boolean;
  showExteriorWorkProps?: boolean;
  showExteriorCourierProps?: boolean;
  hintsEnabled?: boolean;
}

interface GameCanvasProps {
  character: CharacterDoc;
  gameConfig: GameConfigDoc;
  trainSchedule: TrainScheduleConfig;
  properties?: PropertyDoc[];
  listings?: PropertyListingDoc[];
  businesses?: BusinessDoc[];
  landPlots?: LandPlotDoc[];
  constructions?: ConstructionDoc[];
  securityInstalls?: SecurityInstallDoc[];
  lawAlerts?: ClientLawAlert[];
  businessSession?: BusinessSessionProps | null;
  interiorSession?: InteriorSessionProps | null;
  buildingInteriorSession?: BuildingInteriorSessionProps | null;
  serverNowMs?: number;
  serverOffsetMs: number;
  worldClockOffsetMs?: number;
  sleepGameHours?: number;
  isNight: boolean;
  gameHour?: number;
  visualHour?: number;
  weather?: WeatherKind;
  isCriticalStats: boolean;
  movementSpeedMultiplier?: number;
  movementLocked: boolean;
  quality: GraphicsQuality;
  remotePlayers: RTDBPlayer[];
  localBubbles: Record<string, string>;
  inputRef: React.MutableRefObject<PlayerInputState>;
  cameraOrbitRef: React.MutableRefObject<CameraOrbitState>;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  droneMode?: boolean;
  droneControlRef?: React.MutableRefObject<DroneCameraState>;
  onDroneTelemetry?: (telemetry: DroneTelemetry) => void;
  onRuteProximityChange?: (state: RuteProximityState) => void;
  onFieldProximityChange?: (state: FieldProximityState) => void;
  onNearbyTargetChange?: (target: NearbyInteractTarget) => void;
  onNearbyActionsChange?: (actions: NearbyInteractAction[]) => void;
  onNearbyNpcChange?: (npc: ClientDeterministicNpcPose | null) => void;
  onSyncTransform: (x: number, y: number, z: number, rotY: number, anim: PlayerAnimState) => void;
  onWorldReady: () => void;
  activeNav?: ActiveNavigationState | null;
  onAutoWalkCancel?: (reason?: string) => void;
  onScreenIndicatorUpdate?: (indicator: OffscreenTargetIndicator) => void;
  vehicles?: VehicleDoc[];
  activeDriveVehicle?: ActiveDriveVehicle | null;
  motorCompanion?: MotorCompanionRider | null;
  motorCompanionBubble?: string | null;
  activePassengerVehicle?: RTDBVehicle | null;
  remoteVehicles?: CulledRemoteVehicle[];
  rtdbVehiclesMap?: Record<string, RTDBVehicle>;
  playerAppearances?: Record<string, RemotePlayerAppearance>;
  vehicleHeadingRef?: React.MutableRefObject<number>;
  vehicleSpeedRef?: React.MutableRefObject<number>;
  vehicleHornNonce?: number;
  vehicleDismountNonce?: number;
  vehicleHeadlightsManual?: boolean | null;
  vehicleTurnSignal?: TurnSignalMode;
  onToggleTurnSignal?: (mode: 'left' | 'right' | 'hazard') => void;
  onPedestrianCollision?: (info: PedestrianCollisionInfo) => void;
  onNearbyVehicleChange?: (target: NearbyVehicleTarget | null) => void;
  onNearbyPassengerTargetChange?: (target: NearbyPassengerVehicleTarget | null) => void;
  onDismountPassenger?: () => void;
  onSyncVehicleTransform?: (payload: SyncVehicleTransformPayload) => void;
  onDrivingTelemetry?: (telemetry: DrivingTelemetrySnapshot) => void;
  onCrossHighwayGate?: (
    gate: IntercityHighwayGateDef,
    snapshot?: {
      speedMps: number;
      rotY: number;
      distanceKm: number;
      offroadKm: number;
      fuelRemaining: number;
      condition: number;
      crashDamage: number;
    }
  ) => void;
  driveInitialSpeedMps?: number;
  onExitVehicle?: (payload: ExitVehiclePayload) => void;
  onNotify?: (msg: string) => void;
  cameraMode?: CameraModeId;
  isObserving?: boolean;
  observeTarget?: { kind: 'npc' | 'traffic'; id: string } | null;
  onAutoCompleteOjek?: (rideId: string) => void;
  npcWorldPosMapRefExternal?: React.MutableRefObject<Record<string, NpcWorldPositionEntry>>;
  npcTrafficPosMapRefExternal?: React.MutableRefObject<Record<string, NpcTrafficPositionEntry>>;
  npcBubbles?: Record<string, string>;
  activeDialogNpcId?: string | null;
  onHitByTrafficVehicle?: (hit: TrafficVehicleHitEvent) => void;
  activeCutscene?: ActiveCanvasCutscene | null;
  onCutsceneLowFps?: () => void;
  activeMinigameRoom?: MinigameRoomDoc | null;
  minigamePrimaryNonce?: number;
  minigameSecondaryNonce?: number;
  onSyncMinigameRoom?: (roomId: string, patch: Partial<MinigameRoomDoc>, immediate?: boolean) => void;
  onMinigameControlsState?: (state: MinigameActionControls) => void;
  workSceneState?: WorkSceneBridgeProps | null;
}

const ObserveTargetTracker: React.FC<{
  observeTarget: { kind: 'npc' | 'traffic'; id: string } | null;
  npcWorldPosMapRef: React.MutableRefObject<Record<string, NpcWorldPositionEntry>>;
  npcTrafficPosMapRef: React.MutableRefObject<Record<string, NpcTrafficPositionEntry>>;
  observePosRef: React.MutableRefObject<THREE.Vector3>;
  observeHeadingRef: React.MutableRefObject<number>;
}> = ({
  observeTarget,
  npcWorldPosMapRef,
  npcTrafficPosMapRef,
  observePosRef,
  observeHeadingRef,
}) => {
  const prevPosRef = useRef<{ x: number; z: number } | null>(null);
  useFrame(() => {
    if (!observeTarget) {
      prevPosRef.current = null;
      return;
    }
    if (observeTarget.kind === 'traffic') {
      const entry = npcTrafficPosMapRef.current[observeTarget.id];
      if (entry) {
        observePosRef.current.set(entry.x, 0.85, entry.z);
        observeHeadingRef.current = entry.rotY;
      }
      return;
    }
    const npc = npcWorldPosMapRef.current[observeTarget.id];
    if (npc) {
      observePosRef.current.set(npc.x, 0.9, npc.z);
      if (prevPosRef.current) {
        const dx = npc.x - prevPosRef.current.x;
        const dz = npc.z - prevPosRef.current.z;
        if (Math.hypot(dx, dz) > 0.01) {
          observeHeadingRef.current = Math.atan2(dx, dz);
        }
      }
      prevPosRef.current = { x: npc.x, z: npc.z };
    }
  });
  return null;
};

class CanvasDomErrorBoundary extends React.Component<
  { children: React.ReactNode; onRetry?: () => void },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error?.message || 'Layar 3D mengalami gangguan sementara.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('CanvasDomErrorBoundary:', error);
  }

  handleRetry = () => {
    this.setState({ hasError: false, message: '' });
    this.props.onRetry?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-slate-950 p-6 text-slate-100">
          <div className="w-full max-w-sm rounded-2xl border border-rose-500/40 bg-slate-900/95 p-5 text-center shadow-2xl">
            <h2 className="text-base font-bold text-rose-300">Tampilan 3D Terganggu</h2>
            <p className="mt-2 text-xs text-slate-300 break-words leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleRetry}
              className="mt-4 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Muat Ulang Dunia 3D
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

class R3FSceneErrorBoundary extends React.Component<
  { children: React.ReactNode; onError?: (err: Error) => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('R3FSceneErrorBoundary:', error);
    this.props.onError?.(error);
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export const GameCanvas: React.FC<GameCanvasProps> = React.memo(({
  character,
  gameConfig,
  trainSchedule,
  properties,
  listings,
  businesses,
  landPlots,
  constructions,
  securityInstalls,
  lawAlerts,
  businessSession,
  interiorSession,
  buildingInteriorSession = null,
  serverNowMs,
  serverOffsetMs,
  worldClockOffsetMs,
  sleepGameHours = 8,
  isNight,
  gameHour = 12,
  visualHour,
  weather = 'cerah',
  isCriticalStats,
  movementSpeedMultiplier = 1,
  movementLocked,
  quality,
  remotePlayers,
  localBubbles,
  inputRef,
  cameraOrbitRef,
  playerPosRef,
  droneMode = false,
  droneControlRef,
  onDroneTelemetry,
  onRuteProximityChange,
  onFieldProximityChange,
  onNearbyTargetChange,
  onNearbyActionsChange,
  onNearbyNpcChange,
  onSyncTransform,
  onWorldReady,
  activeNav = null,
  onAutoWalkCancel,
  onScreenIndicatorUpdate,
  vehicles = [],
  activeDriveVehicle = null,
  motorCompanion = null,
  motorCompanionBubble = null,
  activePassengerVehicle = null,
  remoteVehicles = [],
  rtdbVehiclesMap = {},
  playerAppearances = {},
  vehicleHeadingRef,
  vehicleSpeedRef,
  vehicleHornNonce = 0,
  vehicleDismountNonce = 0,
  vehicleHeadlightsManual = null,
  vehicleTurnSignal = 'off',
  onToggleTurnSignal,
  onPedestrianCollision,
  onNearbyVehicleChange,
  onNearbyPassengerTargetChange,
  onDismountPassenger,
  onSyncVehicleTransform,
  onDrivingTelemetry,
  onCrossHighwayGate,
  driveInitialSpeedMps = 0,
  onExitVehicle,
  onNotify,
  cameraMode = 'third_person',
  isObserving = false,
  observeTarget = null,
  onAutoCompleteOjek,
  npcWorldPosMapRefExternal,
  npcTrafficPosMapRefExternal,
  npcBubbles = {},
  activeDialogNpcId = null,
  onHitByTrafficVehicle,
  activeCutscene = null,
  onCutsceneLowFps,
  activeMinigameRoom = null,
  minigamePrimaryNonce = 0,
  minigameSecondaryNonce = 0,
  onSyncMinigameRoom,
  onMinigameControlsState,
  workSceneState = null,
}) => {
  const [nearbyNpc, setNearbyNpc] = useState<ClientDeterministicNpcPose | null>(null);
  const internalNpcWorldPosMapRef = useRef<Record<string, NpcWorldPositionEntry>>({});
  const internalNpcTrafficPosMapRef = useRef<Record<string, NpcTrafficPositionEntry>>({});
  const npcWorldPosMapRef = npcWorldPosMapRefExternal ?? internalNpcWorldPosMapRef;
  const npcTrafficPosMapRef = npcTrafficPosMapRefExternal ?? internalNpcTrafficPosMapRef;
  const observePosRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 1, -10));
  const observeHeadingRef = useRef<number>(0);
  const knockedNpcUntilRef = useRef<Record<string, number>>({});
  const dynamicSensorSourcesRef = useRef<DynamicSensorSources>({
    npcs: [],
    parkedVehicles: [],
    remoteVehicles: [],
  });
  const wasInVehicleRef = useRef(false);
  const isOjekRiding = Boolean(
    character.activeOjekRide?.status === 'riding' && (character.currentZone || 'cicalengka') === 'cicalengka'
  );
  const isInVehicleNow = Boolean(activeDriveVehicle || activePassengerVehicle || isOjekRiding);
  const wasInInteriorRef = useRef(false);
  const isInsideAnyInterior = Boolean(interiorSession || businessSession || buildingInteriorSession);
  const cutsceneTargetRef = useRef<CutsceneCameraTarget | null>(null);
  const cutsceneHourRef = useRef<number | null>(null);
  const activeCutsceneDef = useMemo(
    () => (activeCutscene ? getCutsceneDef(activeCutscene.id) : null),
    [activeCutscene]
  );
  const isCutsceneActive = Boolean(activeCutscene && activeCutsceneDef);
  const hidePlayerForCutscene = Boolean(isCutsceneActive && activeCutsceneDef?.hidePlayerDuringPlayback);
  const pausePhysicsForCutscene = Boolean(isCutsceneActive && activeCutsceneDef?.pausePhysics);
  const currentZone: ZoneId = character.currentZone || 'cicalengka';
  const activeTrip = character.activeTrip ?? null;
  const effectiveServerNow = serverNowMs ?? Date.now() + serverOffsetMs;
  const tripProgress = activeTrip
    ? Math.max(
        0,
        Math.min(
          1,
          (effectiveServerNow - activeTrip.departedAtMs) /
            Math.max(1000, activeTrip.arrivesAtMs - activeTrip.departedAtMs)
        )
      )
    : 0;
  const displayZone: ZoneId = activeTrip
    ? tripProgress >= TRAIN_CUTSCENE_SWITCH_PROGRESS
      ? activeTrip.toZone
      : activeTrip.fromZone
    : currentZone;
  const prevZoneRef = useRef<ZoneId>(displayZone);
  const wasInTripRef = useRef<boolean>(Boolean(activeTrip));
  const prevFaintedCountRef = useRef<number>(character.faintedCount ?? 0);
  const zoneChangedThisRender = prevZoneRef.current !== displayZone;
  const justExitedTripThisRender = wasInTripRef.current && !activeTrip;
  const justFaintedThisRender = (character.faintedCount ?? 0) !== prevFaintedCountRef.current;

  useEffect(() => {
    wasInVehicleRef.current = isInVehicleNow;
    if (isInVehicleNow || isInsideAnyInterior) {
      dynamicSensorSourcesRef.current.npcs = [];
      dynamicSensorSourcesRef.current.parkedVehicles = [];
      dynamicSensorSourcesRef.current.remoteVehicles = [];
    }
    if (isInVehicleNow) {
      onNearbyActionsChange?.([]);
      onNearbyTargetChange?.(null);
    }
  }, [isInVehicleNow, isInsideAnyInterior, onNearbyActionsChange, onNearbyTargetChange]);

  useEffect(() => {
    wasInInteriorRef.current = isInsideAnyInterior;
  }, [isInsideAnyInterior]);

  useEffect(() => {
    if (!isCutsceneActive) {
      cutsceneTargetRef.current = null;
      cutsceneHourRef.current = null;
    }
  }, [isCutsceneActive]);

  useEffect(() => {
    const exitedTrip = wasInTripRef.current && !activeTrip;
    const zoneSwitched = prevZoneRef.current !== displayZone;
    const faintedNow = (character.faintedCount ?? 0) !== prevFaintedCountRef.current;
    prevZoneRef.current = displayZone;
    wasInTripRef.current = Boolean(activeTrip);
    prevFaintedCountRef.current = character.faintedCount ?? 0;
    if ((exitedTrip || zoneSwitched || faintedNow) && !isInsideAnyInterior && character.lastPosition) {
      playerPosRef.current.set(
        character.lastPosition.x,
        Math.max(0.5, character.lastPosition.y ?? 1),
        character.lastPosition.z
      );
    }
  }, [activeTrip, character.faintedCount, character.lastPosition, displayZone, isInsideAnyInterior, playerPosRef]);

  const sleepTimeLapse: SleepTimeLapseConfig | null = useMemo(() => {
    if (!character.activeSleep) return null;
    const baseOffset = worldClockOffsetMs ?? serverOffsetMs;
    return {
      startedAtMs: character.activeSleep.startedAtMs,
      completesAtMs: character.activeSleep.completesAtMs,
      startedWorldMs:
        character.activeSleep.startedWorldMs ??
        character.activeSleep.startedAtMs + baseOffset,
      sleepGameHours,
    };
  }, [character.activeSleep, serverOffsetMs, sleepGameHours, worldClockOffsetMs]);

  const activeDrivePassengers = useMemo(() => {
    if (!activeDriveVehicle) return [];
    const rv = rtdbVehiclesMap[activeDriveVehicle.vehicleId];
    return rv?.passengers ? Object.values(rv.passengers) : [];
  }, [activeDriveVehicle, rtdbVehiclesMap]);

  const seatedRemoteUids = useMemo(() => {
    const hidden = new Set<string>();
    for (const entry of remoteVehicles) {
      if (entry.vehicle.driverId) hidden.add(entry.vehicle.driverId);
      if (entry.vehicle.passengers) {
        for (const puid of Object.keys(entry.vehicle.passengers)) {
          hidden.add(puid);
        }
      }
    }
    for (const pass of activeDrivePassengers) {
      hidden.add(pass.uid);
    }
    return hidden;
  }, [remoteVehicles, activeDrivePassengers]);

  const handleNearestNpcChange = useCallback(
    (npc: ClientDeterministicNpcPose | null) => {
      setNearbyNpc(npc);
      onNearbyNpcChange?.(npc);
    },
    [onNearbyNpcChange]
  );

  const debugPhysics = useMemo(() => isPhysicsDebugEnabled(), []);
  const isSoftwareGl = useMemo(() => detectIsSoftwareWebGL(), []);
  const effectivePerf = useMemo(
    () => resolveEffectiveGraphicsProfile(quality, isSoftwareGl),
    [quality, isSoftwareGl]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onWorldReady();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [onWorldReady]);

  const activeInteriorBounds = useMemo(() => {
    if (buildingInteriorSession) {
      const { width, depth, height } = buildingInteriorSession.template.dimensions;
      return buildCustomRoomCameraBounds(width, depth, height, 0.42);
    }
    if (interiorSession && !interiorSession.decorationMode) {
      const cols = interiorSession.property.layout?.gridCols ?? 6;
      const rows = interiorSession.property.layout?.gridRows ?? 6;
      return buildCustomRoomCameraBounds(
        cols * INTERIOR_TILE_SIZE + 2.0,
        rows * INTERIOR_TILE_SIZE + 2.0,
        3.1,
        0.42
      );
    }
    if (businessSession) {
      return buildCustomRoomCameraBounds(9.5, 8.0, 3.2, 0.42);
    }
    return null;
  }, [buildingInteriorSession, businessSession, interiorSession]);

  const [canvasRetryKey, setCanvasRetryKey] = useState(0);
  const [sceneErrorMsg, setSceneErrorMsg] = useState<string | null>(null);

  const handleSceneError = useCallback((err: Error) => {
    setSceneErrorMsg(err?.message || 'Terjadi gangguan pada adegan 3D.');
  }, []);

  const handleCanvasRetry = useCallback(() => {
    setSceneErrorMsg(null);
    setCanvasRetryKey((k) => k + 1);
  }, []);

  if (sceneErrorMsg) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-950 p-6 text-slate-100">
        <div className="w-full max-w-sm rounded-2xl border border-rose-500/40 bg-slate-900/95 p-5 text-center shadow-2xl">
          <h2 className="text-base font-bold text-rose-300">Tampilan 3D Terganggu</h2>
          <p className="mt-2 text-xs text-slate-300 break-words leading-relaxed">
            {sceneErrorMsg}
          </p>
          <button
            type="button"
            onClick={handleCanvasRetry}
            className="mt-4 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
          >
            Muat Ulang Dunia 3D
          </button>
        </div>
      </div>
    );
  }

  return (
    <CanvasDomErrorBoundary key={canvasRetryKey} onRetry={handleCanvasRetry}>
      <Canvas
        shadows={effectivePerf.shadowsEnabled}
        dpr={effectivePerf.dpr}
        camera={{ position: [0, 7, -33], fov: 55, near: 0.2, far: 420 }}
        gl={{
          antialias: effectivePerf.antialias,
          powerPreference: 'high-performance',
          stencil: false,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
        className="h-full w-full"
      >
        <R3FSceneErrorBoundary onError={handleSceneError}>
        <DayNightCycle
          serverOffsetMs={serverOffsetMs}
          worldClockOffsetMs={worldClockOffsetMs}
          sleepTimeLapse={sleepTimeLapse}
          gameConfig={gameConfig}
          quality={quality}
          currentZone={displayZone}
          playerPosRef={playerPosRef}
          droneMode={droneMode}
          weather={weather}
          timeOverrideHourRef={cutsceneHourRef}
          interiorMode={isInsideAnyInterior && !activeTrip}
          isSoftwareGl={isSoftwareGl}
        />
      <Suspense fallback={null}>
        {interiorSession ? (
          <Physics
            key={`interior_${interiorSession.property.id}`}
            gravity={[0, -18, 0]}
            timeStep={INTERIOR_PHYSICS_CONFIG.fixedTimeStepSec}
            maxCcdSubsteps={INTERIOR_PHYSICS_CONFIG.maxCcdSubsteps}
            updatePriority={INTERIOR_PHYSICS_CONFIG.physicsUpdatePriority}
            debug={debugPhysics}
          >
            <InteriorScene3D
              property={interiorSession.property}
              character={character}
              mode={interiorSession.mode}
              decorationMode={interiorSession.decorationMode}
              draftFurniture={interiorSession.draftFurniture}
              selectedInstanceId={interiorSession.selectedInstanceId}
              pendingFurnitureId={interiorSession.pendingFurnitureId}
              pendingRotation={interiorSession.pendingRotation}
              hoverCell={interiorSession.hoverCell}
              quality={quality}
              isNight={isNight}
              movementLocked={movementLocked}
              isCriticalStats={isCriticalStats}
              movementSpeedMultiplier={movementSpeedMultiplier}
              localChatBubble={localBubbles[character.uid] ?? null}
              inputRef={inputRef}
              cameraOrbitRef={cameraOrbitRef}
              playerPosRef={playerPosRef}
              onHoverCell={interiorSession.onHoverCell}
              onSelectPlaced={interiorSession.onSelectPlaced}
              onTapGridCell={interiorSession.onTapGridCell}
              onNearbyTargetChange={onNearbyTargetChange}
              onNearbyActionsChange={onNearbyActionsChange}
            />
          </Physics>
        ) : businessSession ? (
          <Physics
            key={`biz_interior_${businessSession.business.id}`}
            gravity={[0, -18, 0]}
            timeStep={INTERIOR_PHYSICS_CONFIG.fixedTimeStepSec}
            maxCcdSubsteps={INTERIOR_PHYSICS_CONFIG.maxCcdSubsteps}
            updatePriority={INTERIOR_PHYSICS_CONFIG.physicsUpdatePriority}
            debug={debugPhysics}
          >
            <BusinessInterior3D
              business={businessSession.business}
              stock={businessSession.stock}
              character={character}
              quality={quality}
              movementLocked={movementLocked}
              isCriticalStats={isCriticalStats}
              movementSpeedMultiplier={movementSpeedMultiplier}
              localChatBubble={localBubbles[character.uid] ?? null}
              inputRef={inputRef}
              cameraOrbitRef={cameraOrbitRef}
              playerPosRef={playerPosRef}
              onNearbyTargetChange={onNearbyTargetChange}
              onNearbyActionsChange={onNearbyActionsChange}
            />
          </Physics>
        ) : buildingInteriorSession ? (
          <Physics
            key={`bldg_interior_${buildingInteriorSession.roomId}`}
            gravity={[0, -18, 0]}
            timeStep={INTERIOR_PHYSICS_CONFIG.fixedTimeStepSec}
            maxCcdSubsteps={INTERIOR_PHYSICS_CONFIG.maxCcdSubsteps}
            updatePriority={INTERIOR_PHYSICS_CONFIG.physicsUpdatePriority}
            debug={debugPhysics}
          >
            <EnclosedInteriorScene3D
              building={buildingInteriorSession.building}
              template={buildingInteriorSession.template}
              roomId={buildingInteriorSession.roomId}
              character={character}
              remotePlayers={remotePlayers}
              localBubbles={localBubbles}
              gameHour={visualHour ?? gameHour}
              movementLocked={movementLocked}
              isCriticalStats={isCriticalStats}
              movementSpeedMultiplier={movementSpeedMultiplier}
              localChatBubble={localBubbles[character.uid] ?? null}
              inputRef={inputRef}
              cameraOrbitRef={cameraOrbitRef}
              playerPosRef={playerPosRef}
              onNearbyTargetChange={onNearbyTargetChange}
              onNearbyActionsChange={onNearbyActionsChange}
              onSyncTransform={onSyncTransform}
              castShadow={effectivePerf.shadowsEnabled}
              carriedHeldProp={workSceneState?.carriedHeldProp}
              activeWorkSession={workSceneState?.activeWorkSession}
              activeWorkplace={workSceneState?.activeWorkplace}
              workSensors={workSceneState?.interiorWorkSensors}
              workQueueSnapshot={workSceneState?.interiorQueueSnapshot}
              highlightStationId={workSceneState?.highlightStationId}
              hintsEnabled={workSceneState?.hintsEnabled ?? true}
              showEmbodiedWorkProps={Boolean(workSceneState?.showInteriorWorkProps)}
            />
          </Physics>
        ) : (
          <Physics
            key={displayZone}
            paused={pausePhysicsForCutscene}
            gravity={[0, -18, 0]}
            timeStep={INTERIOR_PHYSICS_CONFIG.fixedTimeStepSec}
            maxCcdSubsteps={INTERIOR_PHYSICS_CONFIG.maxCcdSubsteps}
            updatePriority={INTERIOR_PHYSICS_CONFIG.physicsUpdatePriority}
            debug={debugPhysics}
          >
            {displayZone === 'cicalengka' ? (
              <>
                <CicalengkaWorld
                  quality={quality}
                  isNight={isNight}
                  hour={visualHour ?? gameHour}
                  properties={properties}
                  listings={listings}
                  businesses={businesses}
                  landPlots={landPlots}
                  constructions={constructions}
                  securityInstalls={securityInstalls}
                  lawAlerts={lawAlerts}
                  serverNowMs={quantizeServerNowMs(serverNowMs ?? Date.now() + serverOffsetMs)}
                  serverOffsetMs={serverOffsetMs}
                  trainSchedule={trainSchedule}
                  epochMs={gameConfig.epochMs}
                  currentHomeId={character.currentHomeId}
                  currentUid={character.uid}
                  playerPosRef={playerPosRef}
                  droneMode={droneMode}
                />
                <InstancedProps quality={quality} />
              </>
            ) : (
              <DestinationZoneWorld
                zone={displayZone}
                quality={quality}
                isNight={isNight}
                properties={properties}
                listings={listings}
                businesses={businesses}
                landPlots={landPlots}
                constructions={constructions}
                serverNowMs={quantizeServerNowMs(serverNowMs ?? Date.now() + serverOffsetMs)}
                currentHomeId={character.currentHomeId}
                currentUid={character.uid}
                playerPosRef={playerPosRef}
                droneMode={droneMode}
              />
            )}

            {!isCutsceneActive && (
              <BuildingEntranceRings
                zone={displayZone}
                gameHour={gameHour}
                isJailed={Boolean(character.sentence?.active)}
              />
            )}

            <WeatherEffects3D
              weather={weather}
              quality={quality}
              currentZone={displayZone}
              playerPosRef={playerPosRef}
              droneMode={droneMode}
            />

            {activeCutscene ? (
              <CutsceneDirector3D
                cutsceneId={activeCutscene.id}
                elapsedSecRef={activeCutscene.elapsedSecRef}
                locale={activeCutscene.locale}
                quality={quality}
                isNight={isNight}
                reducedMotion={activeCutscene.reducedMotion}
                cutsceneTargetRef={cutsceneTargetRef}
                cutsceneHourRef={cutsceneHourRef}
                onLowFpsDetected={onCutsceneLowFps}
              />
            ) : activeTrip ? (
              <TrainCutscene3D
                activeTrip={activeTrip}
                serverOffsetMs={serverOffsetMs}
                displayZone={displayZone}
                quality={quality}
                isNight={isNight}
                cutsceneTargetRef={cutsceneTargetRef}
              />
            ) : (
              <Train3D
                serverOffsetMs={serverOffsetMs}
                schedule={trainSchedule}
                epochMs={gameConfig.epochMs}
                zTrack={displayZone === 'cicalengka' ? -61.5 : -53.5}
                labelPosZ={displayZone === 'cicalengka' ? -54.5 : -46.5}
                quality={quality}
                isNight={isNight}
                playerPosRef={playerPosRef}
                droneMode={droneMode}
              />
            )}

            <NpcCrowd
              zone={displayZone}
              serverOffsetMs={serverOffsetMs}
              quality={quality}
              playerPosRef={playerPosRef}
              activeAlerts={lawAlerts}
              onNearestNpcChange={handleNearestNpcChange}
              dynamicSensorSourcesRef={dynamicSensorSourcesRef}
              npcWorldPosMapRef={npcWorldPosMapRef}
              knockedNpcUntilRef={knockedNpcUntilRef}
              npcBubbles={npcBubbles}
              activeDialogNpcId={activeDialogNpcId}
            />

            <NpcTraffic3D
              zone={displayZone}
              serverOffsetMs={serverOffsetMs}
              trainSchedule={trainSchedule}
              epochMs={gameConfig.epochMs}
              quality={quality}
              isNight={isNight}
              gameHour={gameHour}
              weather={weather}
              playerPosRef={playerPosRef}
              npcTrafficPosMapRef={npcTrafficPosMapRef}
            />

            {displayZone === 'cicalengka' && (
              <>
                {!isCutsceneActive && (
                  <>
                    <CourierMarkers3D
                      activeWorkSession={workSceneState?.activeWorkSession}
                      playerPosRef={playerPosRef}
                      activeDriveVehicle={activeDriveVehicle}
                      onRuteProximityChange={onRuteProximityChange}
                      onNotify={onNotify}
                    />
                    <FieldWorkMarkers3D
                      activeWorkSession={workSceneState?.activeWorkSession}
                      activeWorkplace={workSceneState?.activeWorkplace}
                      playerPosRef={playerPosRef}
                      activeDriveVehicle={activeDriveVehicle}
                      onFieldProximityChange={onFieldProximityChange}
                    />
                  </>
                )}
                {!isCutsceneActive &&
                  Boolean(workSceneState?.showExteriorWorkProps || workSceneState?.showExteriorCourierProps) && (
                    <>
                      <WorkstationProps3D
                        workplaceId={workSceneState?.exteriorWorkplaceId || 'pos_kurir'}
                        locationScope="exterior"
                        activeSession={workSceneState?.activeWorkSession}
                        workplace={workSceneState?.activeWorkplace}
                        queueSnapshot={workSceneState?.exteriorQueueSnapshot}
                        highlightStationId={workSceneState?.highlightStationId}
                        hintsEnabled={workSceneState?.hintsEnabled ?? true}
                        visible
                      />
                      {workSceneState?.exteriorQueueSnapshot && (
                        <WorkQueueNpcs3D
                          boss={workSceneState.exteriorQueueSnapshot.boss}
                          queueNpcs={workSceneState.exteriorQueueSnapshot.queueNpcs}
                          castShadow={effectivePerf.shadowsEnabled}
                        />
                      )}
                    </>
                  )}
                <OjekNpcRide3D
                  character={character}
                  zone={displayZone}
                  serverOffsetMs={serverOffsetMs}
                  quality={quality}
                  isNight={isNight}
                  playerPosRef={playerPosRef}
                  vehicleHeadingRef={vehicleHeadingRef}
                  vehicleSpeedRef={vehicleSpeedRef}
                  onAutoCompleteOjek={onAutoCompleteOjek}
                  castShadow={effectivePerf.shadowsEnabled}
                />
              </>
            )}

            <DestinationGuide3D
              activeNav={activeNav}
              playerPosRef={playerPosRef}
              onScreenIndicatorUpdate={onScreenIndicatorUpdate}
            />

            <ParkedVehicles3D
              vehicles={vehicles}
              currentZone={displayZone}
              activeVehicleId={activeDriveVehicle?.vehicleId ?? null}
              playerPosRef={playerPosRef}
              isNight={isNight}
              quality={quality}
              isOnFoot={
                !activeDriveVehicle &&
                !activePassengerVehicle &&
                !isInsideAnyInterior
              }
              onNearbyVehicleChange={onNearbyVehicleChange}
              dynamicSensorSourcesRef={dynamicSensorSourcesRef}
            />

            <RemoteVehicles3D
              remoteVehicles={remoteVehicles}
              localCharacter={character}
              isNight={isNight}
              quality={quality}
              serverOffsetMs={serverOffsetMs}
              playerAppearances={playerAppearances}
              localBubbles={localBubbles}
              playerPosRef={playerPosRef}
              vehicleHeadingRef={vehicleHeadingRef}
              vehicleSpeedRef={vehicleSpeedRef}
              isOnFoot={
                !activeDriveVehicle &&
                !activePassengerVehicle &&
                !isInsideAnyInterior
              }
              isPassengerNow={Boolean(activePassengerVehicle)}
              onSyncTransform={onSyncTransform}
              onNearbyPassengerTargetChange={onNearbyPassengerTargetChange}
              dynamicSensorSourcesRef={dynamicSensorSourcesRef}
              onDismountPassenger={onDismountPassenger}
            />

            {activeDriveVehicle && vehicleHeadingRef && vehicleSpeedRef && onExitVehicle ? (
              <PlayerVehicleController
                key={`drive_${activeDriveVehicle.vehicleId}_${activeDriveVehicle.mode}_${activeDriveVehicle.raceRoomId ?? ''}_${displayZone}`}
                character={character}
                vehicle={activeDriveVehicle}
                currentZone={displayZone}
                serverOffsetMs={serverOffsetMs}
                isNight={isNight}
                weather={weather}
                quality={quality}
                movementLocked={movementLocked}
                raceStartLocked={Boolean(
                  activeMinigameRoom &&
                    activeMinigameRoom.kind === 'balap_motor' &&
                    activeMinigameRoom.status === 'countdown' &&
                    activeMinigameRoom.zone === displayZone
                )}
                localChatBubble={localBubbles[character.uid] ?? null}
                inputRef={inputRef}
                playerPosRef={playerPosRef}
                vehicleHeadingRef={vehicleHeadingRef}
                vehicleSpeedRef={vehicleSpeedRef}
                hornNonce={vehicleHornNonce}
                dismountNonce={vehicleDismountNonce}
                headlightsManual={vehicleHeadlightsManual}
                turnSignal={vehicleTurnSignal}
                onToggleTurnSignal={onToggleTurnSignal}
                remotePlayers={remotePlayers}
                rtdbPassengers={activeDrivePassengers}
                motorCompanion={motorCompanion}
                companionBubble={motorCompanionBubble}
                playerAppearances={playerAppearances}
                localBubbles={localBubbles}
                npcWorldPosMapRef={npcWorldPosMapRef}
                npcTrafficPosMapRef={npcTrafficPosMapRef}
                knockedNpcUntilRef={knockedNpcUntilRef}
                onPedestrianCollision={onPedestrianCollision}
                onSyncTransform={onSyncTransform}
                onSyncVehicleTransform={onSyncVehicleTransform}
                onDrivingTelemetry={onDrivingTelemetry}
                onCrossHighwayGate={onCrossHighwayGate}
                initialSpeedMps={driveInitialSpeedMps}
                onExitVehicle={onExitVehicle}
                onNotify={onNotify}
              />
            ) : activeTrip || activePassengerVehicle || isOjekRiding || hidePlayerForCutscene ? null : (
              <LocalPlayer
                key={`player_${displayZone}_${character.faintedCount ?? 0}_${character.uid}`}
                character={character}
                currentZone={displayZone}
                gameHour={gameHour}
                serverOffsetMs={serverOffsetMs}
                vehicles={vehicles}
                properties={properties}
                businesses={businesses}
                landPlots={landPlots}
                constructions={constructions}
                nearbyNpc={nearbyNpc}
                dynamicSensorSourcesRef={dynamicSensorSourcesRef}
                movementLocked={movementLocked}
                isCriticalStats={isCriticalStats}
                movementSpeedMultiplier={movementSpeedMultiplier}
                localChatBubble={localBubbles[character.uid] ?? null}
                inputRef={inputRef}
                cameraOrbitRef={cameraOrbitRef}
                playerPosRef={playerPosRef}
                onNearbyTargetChange={onNearbyTargetChange}
                onNearbyActionsChange={onNearbyActionsChange}
                onSyncTransform={onSyncTransform}
                activeNav={activeNav}
                onAutoWalkCancel={onAutoWalkCancel}
                preferLivePos={
                  !zoneChangedThisRender &&
                  !justExitedTripThisRender &&
                  !justFaintedThisRender &&
                  (wasInVehicleRef.current || wasInInteriorRef.current)
                }
                castShadow={effectivePerf.shadowsEnabled}
                npcTrafficPosMapRef={npcTrafficPosMapRef}
                remoteVehicles={remoteVehicles}
                onHitByTrafficVehicle={onHitByTrafficVehicle}
                onCrossHighwayGate={onCrossHighwayGate}
                activeMinigameRoom={activeMinigameRoom}
                extraWorkSensors={workSceneState?.exteriorWorkSensors}
                carriedHeldProp={workSceneState?.carriedHeldProp}
              />
            )}
            <RemotePlayers
              players={remotePlayers}
              localBubbles={localBubbles}
              hiddenUids={seatedRemoteUids}
              castShadow={effectivePerf.shadowsEnabled}
              playerPosRef={playerPosRef}
              quality={quality}
            />
            {activeMinigameRoom &&
              activeMinigameRoom.zone === displayZone &&
              onSyncMinigameRoom &&
              !isCutsceneActive && (
                <MinigameWorldController
                  room={activeMinigameRoom}
                  character={character}
                  playerPosRef={playerPosRef}
                  cameraOrbitRef={cameraOrbitRef}
                  remotePlayers={remotePlayers}
                  serverOffsetMs={serverOffsetMs}
                  movementLocked={movementLocked}
                  primaryActionNonce={minigamePrimaryNonce}
                  secondaryActionNonce={minigameSecondaryNonce}
                  onSyncRoom={onSyncMinigameRoom}
                  onControlsState={onMinigameControlsState}
                  onNotify={onNotify}
                />
              )}
          </Physics>
        )}
      </Suspense>
      <ObserveTargetTracker
        observeTarget={observeTarget}
        npcWorldPosMapRef={npcWorldPosMapRef}
        npcTrafficPosMapRef={npcTrafficPosMapRef}
        observePosRef={observePosRef}
        observeHeadingRef={observeHeadingRef}
      />
      <CameraRig
        targetRef={playerPosRef}
        cameraOrbitRef={cameraOrbitRef}
        inputRef={inputRef}
        allowTouchOrbit={Boolean(interiorSession?.decorationMode)}
        cameraMode={cameraMode}
        droneMode={droneMode}
        droneControlRef={droneControlRef}
        currentZone={displayZone}
        onDroneTelemetry={onDroneTelemetry}
        isDriving={Boolean(
          (activeDriveVehicle || activePassengerVehicle) && !isInsideAnyInterior && !activeTrip
        )}
        isOjekRiding={Boolean(isOjekRiding && !isInsideAnyInterior && !activeTrip)}
        isSleeping={Boolean(character.activeSleep && !activeTrip)}
        cutsceneTargetRef={cutsceneTargetRef}
        vehicleCategory={
          isOjekRiding
            ? 'motor'
            : (activeDriveVehicle?.category ?? activePassengerVehicle?.category ?? 'motor')
        }
        vehicleHeadingRef={vehicleHeadingRef}
        vehicleSpeedRef={vehicleSpeedRef}
        interiorBounds={activeTrip ? null : activeInteriorBounds}
        isObserving={isObserving}
        observePosRef={observePosRef}
        observeHeadingRef={observeHeadingRef}
      />
        </R3FSceneErrorBoundary>
      </Canvas>
    </CanvasDomErrorBoundary>
  );
});

export default GameCanvas;
