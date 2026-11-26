import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { PlayerInputState } from '../../components/MobileControls';
import { getTrafficConfig } from '../../firebase/vehicleConfigCache';
import type { InteriorCameraBounds, ZoneId } from '../../types/game';
import { clearKeysRecord, isTextInputElement, isTypingInTextInput } from '../inputGuard';
import { findLotPlacement, LAYOUT_DATA } from '../layout/layoutHelpers';
import { getZoneRoadNetwork } from '../vehicles/vehiclePhysics';
import { FACTORY_RANCAEKEK_POS, SCHOOL_BANDUNG_POS } from '../worldConstants';

export type CameraModeId =
  | 'third_person'
  | 'side'
  | 'shoulder'
  | 'first_person'
  | 'cinematic'
  | 'top_down';

export const CAMERA_MODE_ORDER: CameraModeId[] = [
  'third_person',
  'side',
  'shoulder',
  'first_person',
  'cinematic',
  'top_down',
];

export const CAMERA_MODE_LABELS: Record<CameraModeId, string> = {
  third_person: 'Belakang',
  side: 'Samping',
  shoulder: 'Bahu',
  first_person: 'Orang Pertama',
  cinematic: 'Sinematik',
  top_down: 'Tampak Atas',
};

const CAMERA_MODE_STORAGE_KEY = 'cicalengka_camera_mode';
let memoryFallbackCameraMode: CameraModeId = 'third_person';

export function loadSavedCameraMode(): CameraModeId {
  try {
    const storage =
      typeof window !== 'undefined'
        ? window.localStorage
        : (globalThis as { localStorage?: Storage }).localStorage;
    const raw = storage?.getItem(CAMERA_MODE_STORAGE_KEY) as CameraModeId | null;
    if (raw && CAMERA_MODE_ORDER.includes(raw)) {
      memoryFallbackCameraMode = raw;
      return raw;
    }
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
  return memoryFallbackCameraMode;
}

export function saveCameraMode(mode: CameraModeId): void {
  memoryFallbackCameraMode = mode;
  try {
    const storage =
      typeof window !== 'undefined'
        ? window.localStorage
        : (globalThis as { localStorage?: Storage }).localStorage;
    storage?.setItem(CAMERA_MODE_STORAGE_KEY, mode);
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

export function cycleCameraMode(current: CameraModeId): CameraModeId {
  const idx = CAMERA_MODE_ORDER.indexOf(current);
  const next = CAMERA_MODE_ORDER[(idx + 1) % CAMERA_MODE_ORDER.length];
  saveCameraMode(next);
  return next;
}

export function clampCameraToInteriorBounds(
  pos: { x: number; y: number; z: number },
  bounds: InteriorCameraBounds
): { x: number; y: number; z: number } {
  return {
    x: Math.min(bounds.maxX, Math.max(bounds.minX, pos.x)),
    y: Math.min(bounds.maxY, Math.max(bounds.minY, pos.y)),
    z: Math.min(bounds.maxZ, Math.max(bounds.minZ, pos.z)),
  };
}

export interface CameraObstacleBox {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

const NON_CAMERA_OCCLUDING_LOTS = new Set([
  'sawah_timur',
  'empang',
  'prop_jpo_bridge',
  'pos_kurir',
  'pangkalan_ojek',
  'emperan_stasiun',
  'emperan_pasar',
  'atm_stasiun',
  'atm_alun',
  'atm_pasar',
]);

export function buildExteriorCameraObstacles(zone: ZoneId): CameraObstacleBox[] {
  const out: CameraObstacleBox[] = [];
  if (zone === 'cicalengka') {
    for (const lot of LAYOUT_DATA.lots) {
      if (
        !lot.solid ||
        lot.type === 'plot' ||
        lot.type === 'rail_crossing' ||
        NON_CAMERA_OCCLUDING_LOTS.has(lot.id)
      ) {
        continue;
      }
      const pl = findLotPlacement(lot.id);
      if (!pl) continue;
      const c = Math.cos(pl.rotY);
      const s = Math.sin(pl.rotY);
      const ox = pl.colliderOffset[0];
      const oz = pl.colliderOffset[2];
      const cx = pl.x + (ox * c + oz * s);
      const cz = pl.z + (-ox * s + oz * c);
      const hw = Math.abs(pl.colliderArgs[0] * c) + Math.abs(pl.colliderArgs[2] * s);
      const hd = Math.abs(pl.colliderArgs[0] * s) + Math.abs(pl.colliderArgs[2] * c);
      const wallH = Math.max(3.6, pl.colliderArgs[1] * 2 + 1.2);
      out.push({
        id: lot.id,
        minX: cx - hw,
        maxX: cx + hw,
        minY: 0,
        maxY: wallH,
        minZ: cz - hd,
        maxZ: cz + hd,
      });
    }
    return out;
  }

  out.push({
    id: `station_${zone}`,
    minX: -9.8,
    maxX: 9.8,
    minY: 0,
    maxY: 4.5,
    minZ: -47.6,
    maxZ: -43.0,
  });
  const zoneRoadNet = getZoneRoadNetwork(zone);
  if (zoneRoadNet.spbu) {
    out.push({
      id: zoneRoadNet.spbu.id,
      minX: zoneRoadNet.spbu.x - 4.8,
      maxX: zoneRoadNet.spbu.x + 4.8,
      minY: 0,
      maxY: 4.8,
      minZ: zoneRoadNet.spbu.z - 3.4,
      maxZ: zoneRoadNet.spbu.z + 3.4,
    });
  }
  if (zone === 'rancaekek') {
    out.push({
      id: 'factory_rancaekek',
      minX: FACTORY_RANCAEKEK_POS.x - 10,
      maxX: FACTORY_RANCAEKEK_POS.x + 10,
      minY: 0,
      maxY: 6.4,
      minZ: FACTORY_RANCAEKEK_POS.z - 7.5,
      maxZ: FACTORY_RANCAEKEK_POS.z + 5.5,
    });
  } else if (zone === 'bandung') {
    out.push({
      id: 'school_bandung',
      minX: SCHOOL_BANDUNG_POS.x - 7.2,
      maxX: SCHOOL_BANDUNG_POS.x + 7.2,
      minY: 0,
      maxY: 4.4,
      minZ: SCHOOL_BANDUNG_POS.z + 0.2,
      maxZ: SCHOOL_BANDUNG_POS.z + 6.8,
    });
    out.push({
      id: 'gedung_sate_bandung',
      minX: 16,
      maxX: 28,
      minY: 0,
      maxY: 10,
      minZ: -16,
      maxZ: -8,
    });
  } else if (zone === 'nagreg') {
    out.push({
      id: 'gazebo_nagreg',
      minX: -4,
      maxX: 4,
      minY: 0,
      maxY: 4.5,
      minZ: -14,
      maxZ: -6,
    });
  }
  return out;
}

/**
 * Uji interseksi segmen ray-AABB dari target menuju posisi kamera ideal;
 * jika terhalang bangunan atau tanah, kamera didorong maju agar tidak menembus tembok/tanah.
 */
export function resolveCameraObstaclePushForward(
  lookTarget: { x: number; y: number; z: number },
  desiredPos: { x: number; y: number; z: number },
  obstacles: CameraObstacleBox[],
  collisionMarginMeters = 0.38,
  minGroundY = 0.45
): { x: number; y: number; z: number } {
  const dx = desiredPos.x - lookTarget.x;
  const dy = desiredPos.y - lookTarget.y;
  const dz = desiredPos.z - lookTarget.z;
  const dist = Math.hypot(dx, dy, dz);

  if (dist < 0.05) {
    return {
      x: desiredPos.x,
      y: Math.max(minGroundY, desiredPos.y),
      z: desiredPos.z,
    };
  }

  let bestT = 1.0;

  for (let i = 0; i < obstacles.length; i++) {
    const b = obstacles[i];
    const minX = b.minX - collisionMarginMeters;
    const maxX = b.maxX + collisionMarginMeters;
    const minY = b.minY;
    const maxY = b.maxY + collisionMarginMeters * 0.5;
    const minZ = b.minZ - collisionMarginMeters;
    const maxZ = b.maxZ + collisionMarginMeters;

    let tMin = 0;
    let tMax = 1;

    const testAxis = (orig: number, dir: number, lo: number, hi: number): boolean => {
      if (Math.abs(dir) < 1e-6) {
        return orig >= lo && orig <= hi;
      }
      let t1 = (lo - orig) / dir;
      let t2 = (hi - orig) / dir;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      return tMin <= tMax;
    };

    if (
      testAxis(lookTarget.x, dx, minX, maxX) &&
      testAxis(lookTarget.y, dy, minY, maxY) &&
      testAxis(lookTarget.z, dz, minZ, maxZ)
    ) {
      if (tMin > 0.04 && tMin < bestT) {
        bestT = tMin;
      }
    }
  }

  const pulledFraction =
    bestT < 1.0 ? Math.max(0.22, bestT - collisionMarginMeters / Math.max(1, dist)) : 1.0;

  return {
    x: lookTarget.x + dx * pulledFraction,
    y: Math.max(minGroundY, lookTarget.y + dy * pulledFraction),
    z: lookTarget.z + dz * pulledFraction,
  };
}

export interface CameraOrbitState {
  yaw: number;
  pitch: number;
  distance: number;
}

export interface DroneCameraState {
  targetX: number;
  targetZ: number;
  altitude: number;
  yaw: number;
  pitch: number;
  autoOrbit: boolean;
  goalX: number | null;
  goalZ: number | null;
  goalAltitude: number | null;
  goalPitch: number | null;
  goalYaw: number | null;
}

export interface DroneTelemetry {
  altitude: number;
  x: number;
  z: number;
  pitchDeg: number;
}

export interface CutsceneCameraTarget {
  kind: 'train' | 'sleep' | 'intro' | 'custom';
  camPos: { x: number; y: number; z: number };
  lookAt: { x: number; y: number; z: number };
  fov?: number;
  snap?: boolean;
}

export interface CameraRigProps {
  targetRef: React.MutableRefObject<THREE.Vector3>;
  cameraOrbitRef: React.MutableRefObject<CameraOrbitState>;
  inputRef: React.MutableRefObject<PlayerInputState>;
  allowTouchOrbit?: boolean;
  cameraMode?: CameraModeId;
  droneMode?: boolean;
  droneControlRef?: React.MutableRefObject<DroneCameraState>;
  currentZone?: ZoneId;
  onDroneTelemetry?: (telemetry: DroneTelemetry) => void;
  isDriving?: boolean;
  isOjekRiding?: boolean;
  isSleeping?: boolean;
  cutsceneTargetRef?: React.MutableRefObject<CutsceneCameraTarget | null>;
  vehicleCategory?: 'motor' | 'mobil';
  vehicleHeadingRef?: React.MutableRefObject<number>;
  vehicleSpeedRef?: React.MutableRefObject<number>;
  interiorBounds?: InteriorCameraBounds | null;
  isObserving?: boolean;
  observePosRef?: React.MutableRefObject<THREE.Vector3>;
  observeHeadingRef?: React.MutableRefObject<number>;
}

const _desiredCamPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _cinematicShots: Array<{ yawOffset: number; distance: number; pitch: number; lookHeight: number }> = [
  { yawOffset: 0.78, distance: 7.4, pitch: 0.3, lookHeight: 1.35 },
  { yawOffset: -0.95, distance: 6.2, pitch: 0.24, lookHeight: 1.25 },
  { yawOffset: 2.35, distance: 8.6, pitch: 0.42, lookHeight: 1.4 },
  { yawOffset: -2.15, distance: 5.4, pitch: 0.2, lookHeight: 1.2 },
];

/**
 * Sistem kamera terpusat Cicalengka 3D:
 * Menangani profil kamera pejalan kaki, pengemudi, penumpang ojek, interior, drone kota, dan Mode Amati NPC
 * dengan 6 sudut pandang halus, batas config, serta pencegah tembus bangunan/tanah (anti-clipping).
 */
export const CameraRig: React.FC<CameraRigProps> = ({
  targetRef,
  cameraOrbitRef,
  inputRef,
  allowTouchOrbit = false,
  cameraMode = 'third_person',
  droneMode = false,
  droneControlRef,
  currentZone = 'cicalengka',
  onDroneTelemetry,
  isDriving = false,
  isOjekRiding = false,
  isSleeping = false,
  cutsceneTargetRef,
  vehicleCategory = 'motor',
  vehicleHeadingRef,
  vehicleSpeedRef,
  interiorBounds = null,
  isObserving = false,
  observePosRef,
  observeHeadingRef,
}) => {
  const { camera, gl } = useThree();
  const isDragging = useRef(false);
  const lastMouse = useRef({ x: 0, y: 0 });
  const currentCamPos = useRef(new THREE.Vector3(0, 6, -34));
  const smoothedLookTarget = useRef(new THREE.Vector3(0, 1.3, -42));
  const initializedRef = useRef(false);
  const keysRef = useRef<Record<string, boolean>>({});
  const prevDroneModeRef = useRef(false);
  const prevCutsceneActiveRef = useRef(false);
  const exitGlideTimerRef = useRef(0);
  const telemetryTimerRef = useRef(0);
  const manualOrbitCooldownRef = useRef(0);
  const cinematicElapsedRef = useRef(0);
  const sleepCutsceneTimeRef = useRef(0);
  const lastTelemetryRef = useRef<DroneTelemetry>({
    altitude: 32,
    x: 0,
    z: 0,
    pitchDeg: 37,
  });

  const cameraCfg = useMemo(() => getTrafficConfig().camera, []);
  const obstacles = useMemo(
    () => (interiorBounds ? [] : buildExteriorCameraObstacles(currentZone)),
    [currentZone, interiorBounds]
  );

  useEffect(() => {
    if ('near' in camera) {
      const persp = camera as THREE.PerspectiveCamera;
      const targetNear = interiorBounds || cameraMode === 'first_person' ? 0.12 : 0.2;
      if (persp.near !== targetNear) {
        persp.near = targetNear;
        persp.updateProjectionMatrix();
      }
    }
  }, [camera, interiorBounds, cameraMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextInputElement(e.target)) return;
      keysRef.current[e.code] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    const onBlur = () => {
      clearKeysRecord(keysRef.current);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    const dom = gl.domElement;
    const minPitch = cameraCfg?.minPitch ?? 0.12;
    const maxPitch = cameraCfg?.maxPitch ?? 1.28;
    const minDist = interiorBounds ? 2.4 : (cameraCfg?.minDistance ?? 2.4);
    const maxDist = interiorBounds ? 8.2 : (cameraCfg?.maxDistance ?? 16);

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && !allowTouchOrbit) return;
      isDragging.current = true;
      lastMouse.current = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging.current) return;
      if (e.pointerType === 'touch' && !allowTouchOrbit) return;
      const dx = e.clientX - lastMouse.current.x;
      const dy = e.clientY - lastMouse.current.y;
      lastMouse.current = { x: e.clientX, y: e.clientY };

      if (droneMode && droneControlRef?.current) {
        const d = droneControlRef.current;
        d.yaw -= dx * 0.0055;
        d.pitch = THREE.MathUtils.clamp(d.pitch + dy * 0.005, 0.2, 1.46);
        d.goalYaw = null;
        d.goalPitch = null;
      } else {
        manualOrbitCooldownRef.current = 1.6;
        cameraOrbitRef.current.yaw -= dx * 0.006;
        cameraOrbitRef.current.pitch = THREE.MathUtils.clamp(
          cameraOrbitRef.current.pitch + dy * 0.005,
          minPitch,
          maxPitch
        );
      }
    };

    const onPointerUp = () => {
      isDragging.current = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (droneMode && droneControlRef?.current) {
        const d = droneControlRef.current;
        const baseAlt = d.goalAltitude ?? d.altitude;
        d.goalAltitude = THREE.MathUtils.clamp(baseAlt + e.deltaY * 0.035, 10, 95);
      } else {
        cameraOrbitRef.current.distance = THREE.MathUtils.clamp(
          cameraOrbitRef.current.distance + e.deltaY * 0.006,
          minDist,
          maxDist
        );
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: true });

    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
    };
  }, [gl, cameraOrbitRef, allowTouchOrbit, droneMode, droneControlRef, interiorBounds, cameraCfg]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);

    const activeCutscene = cutsceneTargetRef?.current ?? null;
    const isAnyCutsceneActive = Boolean(activeCutscene) || isSleeping;

    if ((prevDroneModeRef.current && !droneMode) || (prevCutsceneActiveRef.current && !isAnyCutsceneActive)) {
      exitGlideTimerRef.current = 1.1;
    }
    if (!isSleeping) {
      sleepCutsceneTimeRef.current = 0;
    }
    prevDroneModeRef.current = droneMode;
    prevCutsceneActiveRef.current = isAnyCutsceneActive;
    if (exitGlideTimerRef.current > 0) {
      exitGlideTimerRef.current = Math.max(0, exitGlideTimerRef.current - dt);
    }

    if (activeCutscene && !droneMode) {
      _lookTarget.set(activeCutscene.lookAt.x, activeCutscene.lookAt.y, activeCutscene.lookAt.z);
      _desiredCamPos.set(activeCutscene.camPos.x, activeCutscene.camPos.y, activeCutscene.camPos.z);

      const jumpDist = smoothedLookTarget.current.distanceTo(_lookTarget);
      const shouldSnap = Boolean(activeCutscene.snap) || !initializedRef.current || jumpDist > 22;
      if (shouldSnap) {
        smoothedLookTarget.current.copy(_lookTarget);
        currentCamPos.current.copy(_desiredCamPos);
        initializedRef.current = true;
      } else {
        const damp = 1 - Math.exp(-9.0 * dt);
        smoothedLookTarget.current.lerp(_lookTarget, damp);
        currentCamPos.current.lerp(_desiredCamPos, damp);
      }

      if (typeof activeCutscene.fov === 'number' && Number.isFinite(activeCutscene.fov) && 'fov' in camera) {
        const persp = camera as THREE.PerspectiveCamera;
        const nextFov = shouldSnap
          ? activeCutscene.fov
          : THREE.MathUtils.damp(persp.fov, activeCutscene.fov, 8, dt);
        if (Math.abs(persp.fov - nextFov) > 0.01) {
          persp.fov = nextFov;
          persp.updateProjectionMatrix();
        }
      }

      camera.position.copy(currentCamPos.current);
      camera.lookAt(smoothedLookTarget.current);
      return;
    }

    if ('fov' in camera) {
      const persp = camera as THREE.PerspectiveCamera;
      if (Math.abs(persp.fov - 55) > 0.05) {
        persp.fov = THREE.MathUtils.damp(persp.fov, 55, 7, dt);
        persp.updateProjectionMatrix();
      } else if (persp.fov !== 55) {
        persp.fov = 55;
        persp.updateProjectionMatrix();
      }
    }

    if (isSleeping && !droneMode) {
      sleepCutsceneTimeRef.current += dt;
      const tPos = targetRef.current;
      const orbitYaw = cameraOrbitRef.current.yaw + 0.45 + sleepCutsceneTimeRef.current * 0.24;
      const sleepDist = interiorBounds ? 3.4 : 5.2;
      const sleepPitch = interiorBounds ? 0.44 : 0.34;
      const horizS = Math.cos(sleepPitch) * sleepDist;
      const vertS = Math.sin(sleepPitch) * sleepDist;

      _lookTarget.set(tPos.x, tPos.y + 0.42, tPos.z);
      _desiredCamPos.set(
        _lookTarget.x + Math.sin(orbitYaw) * horizS,
        _lookTarget.y + vertS,
        _lookTarget.z + Math.cos(orbitYaw) * horizS
      );

      if (interiorBounds) {
        const clamped = clampCameraToInteriorBounds(_desiredCamPos, interiorBounds);
        _desiredCamPos.set(clamped.x, clamped.y, clamped.z);
      } else {
        const resolved = resolveCameraObstaclePushForward(
          _lookTarget,
          _desiredCamPos,
          obstacles,
          cameraCfg?.collisionMarginMeters ?? 0.38,
          cameraCfg?.minGroundY ?? 0.45
        );
        _desiredCamPos.set(resolved.x, resolved.y, resolved.z);
      }

      const damp = 1 - Math.exp(-5.2 * dt);
      if (!initializedRef.current) {
        smoothedLookTarget.current.copy(_lookTarget);
        currentCamPos.current.copy(_desiredCamPos);
        initializedRef.current = true;
      } else {
        smoothedLookTarget.current.lerp(_lookTarget, damp);
        currentCamPos.current.lerp(_desiredCamPos, damp);
      }

      camera.position.copy(currentCamPos.current);
      camera.lookAt(smoothedLookTarget.current);
      return;
    }

    if (droneMode && droneControlRef?.current) {
      const d = droneControlRef.current;

      if (inputRef.current.camDeltaYaw !== 0 || inputRef.current.camDeltaPitch !== 0) {
        d.yaw -= inputRef.current.camDeltaYaw;
        d.pitch = THREE.MathUtils.clamp(d.pitch + inputRef.current.camDeltaPitch, 0.2, 1.46);
        d.goalYaw = null;
        d.goalPitch = null;
        inputRef.current.camDeltaYaw = 0;
        inputRef.current.camDeltaPitch = 0;
      }

      const k = keysRef.current;
      const typing = isTypingInTextInput();
      if (typing) clearKeysRecord(k);
      let ix = inputRef.current.moveX;
      let iz = inputRef.current.moveY;
      if (!typing) {
        if (k['KeyA'] || k['ArrowLeft']) ix -= 1;
        if (k['KeyD'] || k['ArrowRight']) ix += 1;
        if (k['KeyW'] || k['ArrowUp']) iz -= 1;
        if (k['KeyS'] || k['ArrowDown']) iz += 1;
      }

      const moveLen = Math.hypot(ix, iz);
      const zoneBound = 124;

      if (moveLen > 0.08) {
        ix /= Math.max(1, moveLen);
        iz /= Math.max(1, moveLen);
        const sinY = Math.sin(d.yaw);
        const cosY = Math.cos(d.yaw);
        const flySpeed = 14 + d.altitude * 0.45;
        d.targetX = THREE.MathUtils.clamp(
          d.targetX + (ix * cosY + iz * sinY) * flySpeed * dt,
          -zoneBound,
          zoneBound
        );
        d.targetZ = THREE.MathUtils.clamp(
          d.targetZ + (-ix * sinY + iz * cosY) * flySpeed * dt,
          -zoneBound,
          zoneBound
        );
        d.goalX = null;
        d.goalZ = null;
      }

      let altDir = 0;
      if (k['KeyE'] || k['Space']) altDir += 1;
      if (k['KeyQ'] || k['ShiftLeft'] || k['ShiftRight']) altDir -= 1;
      if (altDir !== 0) {
        d.altitude = THREE.MathUtils.clamp(d.altitude + altDir * 24 * dt, 10, 95);
        d.goalAltitude = null;
      }

      const flyDamp = 1 - Math.exp(-5.5 * dt);
      if (d.goalX !== null) {
        d.targetX = THREE.MathUtils.lerp(d.targetX, d.goalX, flyDamp);
        if (Math.abs(d.targetX - d.goalX) < 0.05) {
          d.targetX = d.goalX;
          d.goalX = null;
        }
      }
      if (d.goalZ !== null) {
        d.targetZ = THREE.MathUtils.lerp(d.targetZ, d.goalZ, flyDamp);
        if (Math.abs(d.targetZ - d.goalZ) < 0.05) {
          d.targetZ = d.goalZ;
          d.goalZ = null;
        }
      }
      if (d.goalAltitude !== null) {
        d.altitude = THREE.MathUtils.lerp(d.altitude, d.goalAltitude, flyDamp);
        if (Math.abs(d.altitude - d.goalAltitude) < 0.08) {
          d.altitude = d.goalAltitude;
          d.goalAltitude = null;
        }
      }
      if (d.goalPitch !== null) {
        d.pitch = THREE.MathUtils.lerp(d.pitch, d.goalPitch, flyDamp);
        if (Math.abs(d.pitch - d.goalPitch) < 0.005) {
          d.pitch = d.goalPitch;
          d.goalPitch = null;
        }
      }
      if (d.goalYaw !== null) {
        let diff = d.goalYaw - d.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        d.yaw += diff * flyDamp;
        if (Math.abs(diff) < 0.008) {
          d.yaw = d.goalYaw;
          d.goalYaw = null;
        }
      } else if (d.autoOrbit && !isDragging.current) {
        d.yaw += dt * 0.22;
      }

      _lookTarget.set(d.targetX, 1.5, d.targetZ);
      const lookDamp = 1 - Math.exp(-12 * dt);
      if (!initializedRef.current) {
        smoothedLookTarget.current.copy(_lookTarget);
      } else {
        smoothedLookTarget.current.lerp(_lookTarget, lookDamp);
      }

      const safePitch = THREE.MathUtils.clamp(d.pitch, 0.2, 1.46);
      const horiz = Math.max(2.5, (d.altitude - 1.5) / Math.tan(safePitch));
      const lt = smoothedLookTarget.current;

      _desiredCamPos.set(
        lt.x + Math.sin(d.yaw) * horiz,
        d.altitude,
        lt.z + Math.cos(d.yaw) * horiz
      );

      const camDamp = 1 - Math.exp(-10 * dt);
      if (!initializedRef.current) {
        currentCamPos.current.copy(_desiredCamPos);
        initializedRef.current = true;
      } else {
        currentCamPos.current.lerp(_desiredCamPos, camDamp);
      }

      camera.position.copy(currentCamPos.current);
      camera.lookAt(lt);

      if (onDroneTelemetry) {
        telemetryTimerRef.current += dt;
        if (telemetryTimerRef.current >= 0.1) {
          telemetryTimerRef.current = 0;
          const nextAlt = Math.round(d.altitude);
          const nextX = Math.round(d.targetX);
          const nextZ = Math.round(d.targetZ);
          const nextPitchDeg = Math.round(THREE.MathUtils.radToDeg(safePitch));
          const prev = lastTelemetryRef.current;
          if (
            prev.altitude !== nextAlt ||
            prev.x !== nextX ||
            prev.z !== nextZ ||
            prev.pitchDeg !== nextPitchDeg
          ) {
            lastTelemetryRef.current = {
              altitude: nextAlt,
              x: nextX,
              z: nextZ,
              pitchDeg: nextPitchDeg,
            };
            onDroneTelemetry(lastTelemetryRef.current);
          }
        }
      }
      return;
    }

    const minPitch = cameraCfg?.minPitch ?? 0.12;
    const maxPitch = cameraCfg?.maxPitch ?? 1.28;
    const minDist = interiorBounds ? 2.4 : (cameraCfg?.minDistance ?? 2.4);
    const maxDist = interiorBounds ? 7.2 : (cameraCfg?.maxDistance ?? 16);

    if (inputRef.current.camDeltaYaw !== 0 || inputRef.current.camDeltaPitch !== 0) {
      manualOrbitCooldownRef.current = 1.6;
      cameraOrbitRef.current.yaw -= inputRef.current.camDeltaYaw;
      cameraOrbitRef.current.pitch = THREE.MathUtils.clamp(
        cameraOrbitRef.current.pitch + inputRef.current.camDeltaPitch,
        minPitch,
        maxPitch
      );
      inputRef.current.camDeltaYaw = 0;
      inputRef.current.camDeltaPitch = 0;
    }

    if (manualOrbitCooldownRef.current > 0) {
      manualOrbitCooldownRef.current = Math.max(0, manualOrbitCooldownRef.current - dt);
    }

    const activeObserve = Boolean(isObserving && observePosRef);
    const activeTargetPos = activeObserve ? observePosRef!.current : targetRef.current;
    const activeHeading = activeObserve
      ? (observeHeadingRef?.current ?? 0)
      : (vehicleHeadingRef?.current ?? 0);
    const isRidingMode = !activeObserve && (isDriving || isOjekRiding);

    if (
      (isRidingMode || activeObserve) &&
      cameraMode === 'third_person' &&
      !isDragging.current &&
      manualOrbitCooldownRef.current <= 0
    ) {
      const spd = activeObserve ? 1 : Math.abs(vehicleSpeedRef?.current ?? 0);
      if (spd > 0.45) {
        const behindYaw = activeHeading + Math.PI;
        let yawDiff = behindYaw - cameraOrbitRef.current.yaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        cameraOrbitRef.current.yaw += yawDiff * (1 - Math.exp(-3.4 * dt));
      }
    }

    const effectiveMode: CameraModeId = interiorBounds && cameraMode === 'top_down' ? 'third_person' : cameraMode;
    const modePreset = cameraCfg?.modes?.[effectiveMode];

    let effectiveYaw = cameraOrbitRef.current.yaw;
    let effectivePitch = THREE.MathUtils.clamp(cameraOrbitRef.current.pitch, minPitch, maxPitch);
    let effectiveDistance = THREE.MathUtils.clamp(cameraOrbitRef.current.distance, minDist, maxDist);
    let lookHeight = isRidingMode ? (vehicleCategory === 'mobil' ? 1.6 : 1.45) : 1.32;
    let lateralShiftX = 0;

    if (effectiveMode === 'third_person') {
      const vehSpeed = isRidingMode ? Math.abs(vehicleSpeedRef?.current ?? 0) : 0;
      if (isRidingMode) {
        const catBase = vehicleCategory === 'mobil' ? 8.6 : 6.4;
        effectiveDistance = THREE.MathUtils.clamp(
          Math.max(catBase, effectiveDistance) + Math.min(2.2, vehSpeed * 0.1),
          minDist,
          maxDist + 1.5
        );
        effectivePitch = THREE.MathUtils.clamp(effectivePitch, 0.22, 0.95);
      } else if (interiorBounds) {
        effectivePitch = THREE.MathUtils.clamp(effectivePitch, 0.18, 0.85);
      }
    } else if (effectiveMode === 'side') {
      effectiveYaw = (isRidingMode || activeObserve ? activeHeading + Math.PI : cameraOrbitRef.current.yaw) + (modePreset?.yawOffset ?? 1.38);
      effectiveDistance = modePreset?.distance ?? 5.6;
      effectivePitch = THREE.MathUtils.clamp(modePreset?.pitch ?? 0.22, minPitch, maxPitch);
      lookHeight = modePreset?.lookHeight ?? 1.25;
    } else if (effectiveMode === 'shoulder') {
      effectiveYaw = (isRidingMode || activeObserve ? activeHeading + Math.PI : cameraOrbitRef.current.yaw) + (modePreset?.yawOffset ?? 0.36);
      effectiveDistance = modePreset?.distance ?? 3.1;
      effectivePitch = THREE.MathUtils.clamp(modePreset?.pitch ?? 0.24, minPitch, maxPitch);
      lookHeight = modePreset?.lookHeight ?? 1.48;
      lateralShiftX = 0.42;
    } else if (effectiveMode === 'cinematic') {
      cinematicElapsedRef.current += dt;
      const switchSec = Math.max(2, cameraCfg?.cinematicSwitchSec ?? 4.5);
      const shotIdx = Math.floor(cinematicElapsedRef.current / switchSec) % _cinematicShots.length;
      const shot = _cinematicShots[shotIdx];
      effectiveYaw = activeHeading + Math.PI + shot.yawOffset + Math.sin(cinematicElapsedRef.current * 0.35) * 0.18;
      effectiveDistance = shot.distance;
      effectivePitch = shot.pitch;
      lookHeight = shot.lookHeight;
    } else if (effectiveMode === 'top_down') {
      effectiveYaw = cameraOrbitRef.current.yaw;
      effectiveDistance = modePreset?.distance ?? 14.5;
      effectivePitch = THREE.MathUtils.clamp(modePreset?.pitch ?? 1.24, minPitch, maxPitch);
      lookHeight = modePreset?.lookHeight ?? 1.0;
    }

    const lerpBaseSpeed = cameraCfg?.lerpSpeed ?? 18;
    const lookSpeed = isRidingMode ? 24 : exitGlideTimerRef.current > 0 ? 8 : lerpBaseSpeed + 2;
    const camSpeed = isRidingMode ? 20 : exitGlideTimerRef.current > 0 ? 8 : lerpBaseSpeed;

    if (effectiveMode === 'first_person') {
      const fpYaw = isRidingMode || activeObserve ? activeHeading : cameraOrbitRef.current.yaw + Math.PI;
      const eyeHeight = isRidingMode ? 1.48 : 1.56;
      const sinF = Math.sin(fpYaw);
      const cosF = Math.cos(fpYaw);

      _desiredCamPos.set(
        activeTargetPos.x + sinF * 0.28,
        Math.max(cameraCfg?.minGroundY ?? 0.45, activeTargetPos.y + eyeHeight),
        activeTargetPos.z + cosF * 0.28
      );
      _lookTarget.set(
        activeTargetPos.x + sinF * 8.5,
        activeTargetPos.y + eyeHeight - 0.18,
        activeTargetPos.z + cosF * 8.5
      );

      const fpDamp = 1 - Math.exp(-26 * dt);
      if (!initializedRef.current) {
        currentCamPos.current.copy(_desiredCamPos);
        smoothedLookTarget.current.copy(_lookTarget);
        initializedRef.current = true;
      } else {
        currentCamPos.current.lerp(_desiredCamPos, fpDamp);
        smoothedLookTarget.current.lerp(_lookTarget, fpDamp);
      }

      if (interiorBounds) {
        const clampedFp = clampCameraToInteriorBounds(currentCamPos.current, interiorBounds);
        currentCamPos.current.set(clampedFp.x, clampedFp.y, clampedFp.z);
      }

      camera.position.copy(currentCamPos.current);
      camera.lookAt(smoothedLookTarget.current);
      return;
    }

    const rightX = Math.cos(effectiveYaw) * lateralShiftX;
    const rightZ = -Math.sin(effectiveYaw) * lateralShiftX;
    _lookTarget.set(activeTargetPos.x + rightX, activeTargetPos.y + lookHeight, activeTargetPos.z + rightZ);

    const lookJump = smoothedLookTarget.current.distanceTo(_lookTarget);
    const shouldSnap = !initializedRef.current || (lookJump > 18 && exitGlideTimerRef.current <= 0);
    if (shouldSnap) {
      smoothedLookTarget.current.copy(_lookTarget);
    } else {
      const lookDamp = 1 - Math.exp(-lookSpeed * dt);
      smoothedLookTarget.current.lerp(_lookTarget, lookDamp);
    }

    const horiz = Math.cos(effectivePitch) * effectiveDistance;
    const vert = Math.sin(effectivePitch) * effectiveDistance;
    const lt = smoothedLookTarget.current;

    _desiredCamPos.set(
      lt.x + Math.sin(effectiveYaw) * horiz,
      lt.y + 0.05 + vert,
      lt.z + Math.cos(effectiveYaw) * horiz
    );

    if (interiorBounds) {
      const clampedDesired = clampCameraToInteriorBounds(_desiredCamPos, interiorBounds);
      _desiredCamPos.set(clampedDesired.x, clampedDesired.y, clampedDesired.z);
    } else {
      const resolved = resolveCameraObstaclePushForward(
        lt,
        _desiredCamPos,
        obstacles,
        cameraCfg?.collisionMarginMeters ?? 0.38,
        cameraCfg?.minGroundY ?? 0.45
      );
      _desiredCamPos.set(resolved.x, resolved.y, resolved.z);
    }

    if (shouldSnap) {
      currentCamPos.current.copy(_desiredCamPos);
      initializedRef.current = true;
    } else {
      const camDamp = 1 - Math.exp(-camSpeed * dt);
      currentCamPos.current.lerp(_desiredCamPos, camDamp);
    }

    if (interiorBounds) {
      const clampedActual = clampCameraToInteriorBounds(currentCamPos.current, interiorBounds);
      currentCamPos.current.set(clampedActual.x, clampedActual.y, clampedActual.z);
    } else {
      currentCamPos.current.y = Math.max(cameraCfg?.minGroundY ?? 0.45, currentCamPos.current.y);
    }

    camera.position.copy(currentCamPos.current);
    camera.lookAt(lt);
  }, 0);

  return null;
};
