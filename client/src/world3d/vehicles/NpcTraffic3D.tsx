import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getClientNpcClockState } from '../../firebase/npcDeterminism';
import {
  computeDeterministicTrafficVehicles,
  evaluateTrafficSlotPose,
  type DeterministicTrafficVehiclePose,
} from '../../firebase/trafficDeterminism';
import type {
  GraphicsQuality,
  NpcTrafficRiderRole,
  TrainScheduleConfig,
  ZoneId,
} from '../../types/game';
import { CharacterLowPoly } from '../assets/CharacterLowPoly';
import { QUALITY_PRESETS } from '../performanceConfig';
import { VehicleModelMesh } from './VehicleModelMesh';
import { getVehicleSeatAnchors } from './vehicleMaterials';

export interface NpcTrafficPositionEntry {
  slotKey?: string;
  slotId?: string;
  modelId: string;
  category?: 'car' | 'motorcycle';
  isMotorcycle: boolean;
  plateNumber: string;
  riderName: string;
  riderRole?: NpcTrafficRiderRole;
  x: number;
  z: number;
  rotY: number;
  speedMps: number;
  routeId?: string;
  yieldStopped?: boolean;
}

const MAX_INSTANCED_MOTORS = 40;
const _tempDummy = new THREE.Object3D();
const _tempColor = new THREE.Color();

interface InstancedSimpleMotorTrafficProps {
  zone: ZoneId;
  poses: DeterministicTrafficVehiclePose[];
  serverOffsetMs: number;
  daySeedRef: React.MutableRefObject<number>;
  gameHourRef: React.MutableRefObject<number>;
  trainSchedule: TrainScheduleConfig;
  epochMs: number;
  simpleLodTickIntervalSec: number;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  npcTrafficPosMapRef?: React.MutableRefObject<Record<string, NpcTrafficPositionEntry>>;
}

/**
 * Pool THREE.InstancedMesh untuk motor NPC jarak menengah/jauh (lod === 'simple').
 * Setiap motor selalu menampilkan komponen motor + pengendara berhelm (tanpa motor kosong).
 */
const InstancedSimpleMotorTraffic: React.FC<InstancedSimpleMotorTrafficProps> = React.memo(({
  zone,
  poses,
  serverOffsetMs,
  daySeedRef,
  gameHourRef,
  trainSchedule,
  epochMs,
  simpleLodTickIntervalSec,
  playerPosRef,
  npcTrafficPosMapRef,
}) => {
  const chassisRef = useRef<THREE.InstancedMesh>(null);
  const wheelFrontRef = useRef<THREE.InstancedMesh>(null);
  const wheelRearRef = useRef<THREE.InstancedMesh>(null);
  const riderTorsoRef = useRef<THREE.InstancedMesh>(null);
  const riderHeadRef = useRef<THREE.InstancedMesh>(null);
  const passTorsoRef = useRef<THREE.InstancedMesh>(null);
  const passHeadRef = useRef<THREE.InstancedMesh>(null);
  const lastEvalRef = useRef(-1);
  const nearPlayerAnyRef = useRef(false);

  const count = Math.min(poses.length, MAX_INSTANCED_MOTORS);

  useEffect(() => {
    const meshes = [
      chassisRef.current,
      wheelFrontRef.current,
      wheelRearRef.current,
      riderTorsoRef.current,
      riderHeadRef.current,
      passTorsoRef.current,
      passHeadRef.current,
    ];
    for (const mesh of meshes) {
      if (mesh) {
        mesh.count = count;
      }
    }
    if (!chassisRef.current || !riderTorsoRef.current || !riderHeadRef.current) return;
    if (!passTorsoRef.current || !passHeadRef.current) return;

    for (let i = 0; i < count; i++) {
      const p = poses[i];
      _tempColor.set(p.color || '#1E293B');
      chassisRef.current.setColorAt(i, _tempColor);

      _tempColor.set(p.riderAppearance.shirtColor || '#334155');
      riderTorsoRef.current.setColorAt(i, _tempColor);

      _tempColor.set(p.riderRole === 'ojek' ? '#16A34A' : '#1E293B');
      riderHeadRef.current.setColorAt(i, _tempColor);

      _tempColor.set(p.passengerAppearance?.shirtColor || '#475569');
      passTorsoRef.current.setColorAt(i, _tempColor);

      _tempColor.set('#0F172A');
      passHeadRef.current.setColorAt(i, _tempColor);
    }

    if (chassisRef.current.instanceColor) chassisRef.current.instanceColor.needsUpdate = true;
    if (riderTorsoRef.current.instanceColor) riderTorsoRef.current.instanceColor.needsUpdate = true;
    if (riderHeadRef.current.instanceColor) riderHeadRef.current.instanceColor.needsUpdate = true;
    if (passTorsoRef.current.instanceColor) passTorsoRef.current.instanceColor.needsUpdate = true;
    if (passHeadRef.current.instanceColor) passHeadRef.current.instanceColor.needsUpdate = true;
    lastEvalRef.current = -1;
  }, [poses, count]);

  useFrame(({ clock }) => {
    if (count === 0) return;
    if (
      !nearPlayerAnyRef.current &&
      lastEvalRef.current >= 0 &&
      clock.elapsedTime - lastEvalRef.current < Math.min(0.08, Math.max(0.03, simpleLodTickIntervalSec))
    ) {
      return;
    }
    lastEvalRef.current = clock.elapsedTime;

    const serverNowMs = Date.now() + serverOffsetMs;
    const pPos = { x: playerPosRef.current.x, z: playerPosRef.current.z };
    let anyNearPlayer = false;

    for (let i = 0; i < count; i++) {
      const basePose = poses[i];
      const livePose =
        evaluateTrafficSlotPose({
          slotKey: basePose.slotKey,
          serverNowMs,
          daySeed: daySeedRef.current,
          gameHour: gameHourRef.current,
          zone,
          playerPos: pPos,
          trainSchedule,
          epochMs,
        }) ?? basePose;

      const { x, z, rotY } = livePose;
      const sinY = Math.sin(rotY);
      const cosY = Math.cos(rotY);

      const setAt = (
        mesh: THREE.InstancedMesh | null,
        lx: number,
        ly: number,
        lz: number,
        scaleY = 1,
        extraRotZ = 0
      ) => {
        if (!mesh) return;
        _tempDummy.position.set(x + lx * cosY + lz * sinY, ly, z - lx * sinY + lz * cosY);
        _tempDummy.rotation.set(0, rotY, extraRotZ);
        _tempDummy.scale.set(scaleY, scaleY, scaleY);
        _tempDummy.updateMatrix();
        mesh.setMatrixAt(i, _tempDummy.matrix);
      };

      // Bodi motor
      setAt(chassisRef.current, 0, 0.56, 0, 1);
      // Roda depan & belakang
      setAt(wheelFrontRef.current, 0, 0.26, 0.62, 1, Math.PI / 2);
      setAt(wheelRearRef.current, 0, 0.26, -0.62, 1, Math.PI / 2);
      // Pengendara wajib hadir di jok motor
      setAt(riderTorsoRef.current, 0, 1.08, -0.1, 1);
      setAt(riderHeadRef.current, 0, 1.46, -0.06, 1);
      // Penumpang opsional
      const passScale = livePose.hasPassenger ? 1 : 0.0001;
      setAt(passTorsoRef.current, 0, 1.1, -0.46, passScale);
      setAt(passHeadRef.current, 0, 1.48, -0.45, passScale);

      if (Math.hypot(livePose.x - pPos.x, livePose.z - pPos.z) <= 22) {
        anyNearPlayer = true;
      }

      if (npcTrafficPosMapRef) {
        npcTrafficPosMapRef.current[livePose.slotKey] = {
          slotKey: livePose.slotKey,
          slotId: livePose.slotKey,
          modelId: livePose.modelId,
          category: livePose.isMotorcycle ? 'motorcycle' : 'car',
          isMotorcycle: livePose.isMotorcycle,
          plateNumber: livePose.plateNumber,
          riderName: livePose.riderAppearance.displayName,
          riderRole: livePose.riderRole,
          x: livePose.x,
          z: livePose.z,
          rotY: livePose.rotY,
          speedMps: livePose.speedMps,
          yieldStopped: livePose.isStopped,
        };
      }
    }
    nearPlayerAnyRef.current = anyNearPlayer;

    const meshes = [
      chassisRef.current,
      wheelFrontRef.current,
      wheelRearRef.current,
      riderTorsoRef.current,
      riderHeadRef.current,
      passTorsoRef.current,
      passHeadRef.current,
    ];
    for (const m of meshes) {
      if (m) m.instanceMatrix.needsUpdate = true;
    }
  });

  if (count === 0) return null;

  return (
    <group>
      <instancedMesh ref={chassisRef} args={[undefined, undefined, MAX_INSTANCED_MOTORS]} frustumCulled={false}>
        <boxGeometry args={[0.42, 0.44, 1.48]} />
        <meshStandardMaterial roughness={0.45} metalness={0.2} />
      </instancedMesh>
      <instancedMesh ref={wheelFrontRef} args={[undefined, undefined, MAX_INSTANCED_MOTORS]} frustumCulled={false}>
        <cylinderGeometry args={[0.25, 0.25, 0.14, 10]} />
        <meshStandardMaterial color="#18181B" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={wheelRearRef} args={[undefined, undefined, MAX_INSTANCED_MOTORS]} frustumCulled={false}>
        <cylinderGeometry args={[0.25, 0.25, 0.14, 10]} />
        <meshStandardMaterial color="#18181B" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={riderTorsoRef} args={[undefined, undefined, MAX_INSTANCED_MOTORS]} frustumCulled={false}>
        <boxGeometry args={[0.38, 0.48, 0.26]} />
        <meshStandardMaterial roughness={0.75} />
      </instancedMesh>
      <instancedMesh ref={riderHeadRef} args={[undefined, undefined, MAX_INSTANCED_MOTORS]} frustumCulled={false}>
        <sphereGeometry args={[0.17, 10, 8]} />
        <meshStandardMaterial roughness={0.35} />
      </instancedMesh>
      <instancedMesh ref={passTorsoRef} args={[undefined, undefined, MAX_INSTANCED_MOTORS]} frustumCulled={false}>
        <boxGeometry args={[0.36, 0.45, 0.24]} />
        <meshStandardMaterial roughness={0.75} />
      </instancedMesh>
      <instancedMesh ref={passHeadRef} args={[undefined, undefined, MAX_INSTANCED_MOTORS]} frustumCulled={false}>
        <sphereGeometry args={[0.16, 10, 8]} />
        <meshStandardMaterial roughness={0.35} />
      </instancedMesh>
    </group>
  );
});

interface NpcTrafficActorProps {
  zone: ZoneId;
  initialPose: DeterministicTrafficVehiclePose;
  serverOffsetMs: number;
  daySeedRef: React.MutableRefObject<number>;
  gameHourRef: React.MutableRefObject<number>;
  trainSchedule: TrainScheduleConfig;
  epochMs: number;
  quality: GraphicsQuality;
  isNight: boolean;
  simpleLodTickIntervalSec: number;
  detailShadowsEnabled: boolean;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  npcTrafficPosMapRef?: React.MutableRefObject<Record<string, NpcTrafficPositionEntry>>;
}

const NpcTrafficActor: React.FC<NpcTrafficActorProps> = React.memo(({
  zone,
  initialPose,
  serverOffsetMs,
  daySeedRef,
  gameHourRef,
  trainSchedule,
  epochMs,
  quality,
  isNight,
  simpleLodTickIntervalSec,
  detailShadowsEnabled,
  playerPosRef,
  npcTrafficPosMapRef,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const [brakeOn, setBrakeOn] = useState(initialPose.isStopped);
  const brakeRef = useRef(initialPose.isStopped);
  const lastCheckRef = useRef(0);
  const lastPoseEvalRef = useRef(-1);

  const anchors = useMemo(
    () => getVehicleSeatAnchors(initialPose.modelId),
    [initialPose.modelId]
  );

  useFrame(({ clock }) => {
    const curX = groupRef.current?.position.x ?? initialPose.x;
    const curZ = groupRef.current?.position.z ?? initialPose.z;
    const dxPlayer = curX - playerPosRef.current.x;
    const dzPlayer = curZ - playerPosRef.current.z;
    const isNearPlayer = dxPlayer * dxPlayer + dzPlayer * dzPlayer <= 484; // <= 22m
    if (
      !isNearPlayer &&
      initialPose.lod === 'simple' &&
      lastPoseEvalRef.current >= 0 &&
      clock.elapsedTime - lastPoseEvalRef.current < simpleLodTickIntervalSec
    ) {
      return;
    }
    lastPoseEvalRef.current = clock.elapsedTime;

    const serverNowMs = Date.now() + serverOffsetMs;
    const pose = evaluateTrafficSlotPose({
      slotKey: initialPose.slotKey,
      serverNowMs,
      daySeed: daySeedRef.current,
      gameHour: gameHourRef.current,
      zone,
      playerPos: { x: playerPosRef.current.x, z: playerPosRef.current.z },
      trainSchedule,
      epochMs,
    });
    if (!pose) return;

    if (groupRef.current) {
      groupRef.current.position.set(pose.x, 0, pose.z);
      groupRef.current.rotation.set(0, pose.rotY, 0);
    }

    if (npcTrafficPosMapRef) {
      const existing = npcTrafficPosMapRef.current[pose.slotKey];
      if (existing) {
        existing.slotId = pose.slotKey;
        existing.category = pose.isMotorcycle ? 'motorcycle' : 'car';
        existing.x = pose.x;
        existing.z = pose.z;
        existing.rotY = pose.rotY;
        existing.speedMps = pose.speedMps;
        existing.riderName = pose.riderAppearance.displayName;
        existing.riderRole = pose.riderRole;
        existing.yieldStopped = pose.isStopped;
      } else {
        npcTrafficPosMapRef.current[pose.slotKey] = {
          slotKey: pose.slotKey,
          slotId: pose.slotKey,
          modelId: pose.modelId,
          category: pose.isMotorcycle ? 'motorcycle' : 'car',
          isMotorcycle: pose.isMotorcycle,
          plateNumber: pose.plateNumber,
          riderName: pose.riderAppearance.displayName,
          riderRole: pose.riderRole,
          x: pose.x,
          z: pose.z,
          rotY: pose.rotY,
          speedMps: pose.speedMps,
          yieldStopped: pose.isStopped,
        };
      }
    }

    if (clock.elapsedTime - lastCheckRef.current > 0.25) {
      lastCheckRef.current = clock.elapsedTime;
      if (pose.isStopped !== brakeRef.current) {
        brakeRef.current = pose.isStopped;
        setBrakeOn(pose.isStopped);
      }
    }
  });

  const castShadow = detailShadowsEnabled && initialPose.lod === 'full';
  const rider = initialPose.riderAppearance;
  const passenger = initialPose.passengerAppearance;

  return (
    <group
      ref={groupRef}
      position={[initialPose.x, 0, initialPose.z]}
      rotation={[0, initialPose.rotY, 0]}
    >
      <VehicleModelMesh
        modelId={initialPose.modelId}
        color={initialPose.color}
        quality={quality}
        isNight={isNight}
        headlightsOn={isNight}
        brakeOn={brakeOn}
        sirenActive={initialPose.sirenActive}
        steerAngle={initialPose.steerAngle}
        lod={initialPose.lod}
        castShadow={castShadow}
      />
      {/* Pengendara NPC terpasang satu kesatuan dengan kendaraan (tidak pernah kosong saat bergerak) */}
      <group position={anchors.driverOffset}>
        <CharacterLowPoly
          gender={rider.gender}
          skinColor={rider.skinColor}
          hairColor={rider.hairColor}
          shirtColor={rider.shirtColor}
          pantsColor={rider.pantsColor}
          outfitPreset={rider.outfitPreset}
          anim="driving"
          ridingHelmet={initialPose.isMotorcycle || rider.ridingHelmet}
          scale={anchors.seatScale}
          castShadow={castShadow}
        />
      </group>
      {/* Penumpang boncengan NPC jika ada */}
      {initialPose.hasPassenger && passenger && anchors.passengerOffsets.length > 0 && (
        <group position={anchors.passengerOffsets[0]}>
          <CharacterLowPoly
            gender={passenger.gender}
            skinColor={passenger.skinColor}
            hairColor={passenger.hairColor}
            shirtColor={passenger.shirtColor}
            pantsColor={passenger.pantsColor}
            outfitPreset={passenger.outfitPreset}
            anim="passenger"
            ridingHelmet={initialPose.isMotorcycle || passenger.ridingHelmet}
            scale={anchors.seatScale}
            castShadow={false}
          />
        </group>
      )}
    </group>
  );
});

interface NpcTraffic3DProps {
  zone: ZoneId;
  serverOffsetMs: number;
  trainSchedule: TrainScheduleConfig;
  epochMs: number;
  quality: GraphicsQuality;
  isNight: boolean;
  gameHour?: number;
  weather?: string;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  npcTrafficPosMapRef?: React.MutableRefObject<Record<string, NpcTrafficPositionEntry>>;
}

/**
 * Lalu Lintas Jalan Raya NPC Deterministik (Tanpa Write DB).
 * Semua klien melihat kendaraan motor (bersama pengendara NPC), mobil, angkot, becak, bus, truk, polisi,
 * dan ambulans pada posisi serempak, mematuhi lajur kiri, lampu lalu lintas, palang KA, dan halte.
 */
export const NpcTraffic3D: React.FC<NpcTraffic3DProps> = React.memo(({
  zone,
  serverOffsetMs,
  trainSchedule,
  epochMs,
  quality,
  isNight,
  gameHour,
  weather = 'cerah',
  playerPosRef,
  npcTrafficPosMapRef,
}) => {
  const perf = QUALITY_PRESETS[quality];
  const [visiblePoses, setVisiblePoses] = useState<DeterministicTrafficVehiclePose[]>([]);
  const lastSigRef = useRef('');
  const lastScanRef = useRef(-10);
  const daySeedRef = useRef(0);
  const gameHourRef = useRef(gameHour ?? 12);

  useEffect(() => {
    if (typeof gameHour === 'number') {
      gameHourRef.current = gameHour;
    }
  }, [gameHour]);

  const isMobileDevice = useMemo(() => {
    if (quality === 'low') return true;
    if (typeof window !== 'undefined' && window.innerWidth < 768) return true;
    return false;
  }, [quality]);

  useEffect(() => {
    lastSigRef.current = '';
    lastScanRef.current = -10;
    setVisiblePoses([]);
    if (npcTrafficPosMapRef) {
      npcTrafficPosMapRef.current = {};
    }
  }, [zone, npcTrafficPosMapRef]);

  useFrame(({ clock }) => {
    if (clock.elapsedTime - lastScanRef.current < 0.4) return;
    lastScanRef.current = clock.elapsedTime;

    const serverNowMs = Date.now() + serverOffsetMs;
    const { daySeed, gameHourFloat } = getClientNpcClockState(serverNowMs);
    daySeedRef.current = daySeed;
    gameHourRef.current = typeof gameHour === 'number' ? gameHour : gameHourFloat;

    const active = computeDeterministicTrafficVehicles({
      serverNowMs,
      daySeed,
      gameHour: gameHourRef.current,
      zone,
      playerPos: { x: playerPosRef.current.x, z: playerPosRef.current.z },
      isMobile: isMobileDevice,
      quality,
      weather,
      trainSchedule,
      epochMs,
    });

    if (npcTrafficPosMapRef) {
      const keepKeys = new Set(active.map((v) => v.slotKey));
      for (const k of Object.keys(npcTrafficPosMapRef.current)) {
        if (!keepKeys.has(k)) {
          delete npcTrafficPosMapRef.current[k];
        }
      }
    }

    const sig = active
      .map((v) => `${v.slotKey}:${v.modelId}:${v.color}:${v.lod}:${v.riderRole}:${v.hasPassenger ? 1 : 0}`)
      .join('|');
    if (sig !== lastSigRef.current) {
      lastSigRef.current = sig;
      setVisiblePoses(active);
    }
  });

  const { simpleMotors, actorPoses } = useMemo(() => {
    const simple: DeterministicTrafficVehiclePose[] = [];
    const actors: DeterministicTrafficVehiclePose[] = [];
    for (const p of visiblePoses) {
      if (p.isMotorcycle && p.lod === 'simple') {
        simple.push(p);
      } else {
        actors.push(p);
      }
    }
    return { simpleMotors: simple, actorPoses: actors };
  }, [visiblePoses]);

  return (
    <group>
      {actorPoses.map((pose) => (
        <NpcTrafficActor
          key={pose.slotKey}
          zone={zone}
          initialPose={pose}
          serverOffsetMs={serverOffsetMs}
          daySeedRef={daySeedRef}
          gameHourRef={gameHourRef}
          trainSchedule={trainSchedule}
          epochMs={epochMs}
          quality={quality}
          isNight={isNight}
          simpleLodTickIntervalSec={perf.trafficSimpleLodTickIntervalSec}
          detailShadowsEnabled={perf.detailShadowsEnabled}
          playerPosRef={playerPosRef}
          npcTrafficPosMapRef={npcTrafficPosMapRef}
        />
      ))}
      <InstancedSimpleMotorTraffic
        zone={zone}
        poses={simpleMotors}
        serverOffsetMs={serverOffsetMs}
        daySeedRef={daySeedRef}
        gameHourRef={gameHourRef}
        trainSchedule={trainSchedule}
        epochMs={epochMs}
        simpleLodTickIntervalSec={perf.trafficSimpleLodTickIntervalSec}
        playerPosRef={playerPosRef}
        npcTrafficPosMapRef={npcTrafficPosMapRef}
      />
    </group>
  );
});
