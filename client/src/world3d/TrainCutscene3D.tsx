import React, { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ActiveTripInfo, GraphicsQuality, ZoneId } from '../types/game';
import { VehicleTrain } from './assets/VehicleTrain';
import type { CutsceneCameraTarget } from './camera/CameraRig';

export const TRAIN_CUTSCENE_SWITCH_PROGRESS = 0.45;

interface TrainCutscene3DProps {
  activeTrip: ActiveTripInfo;
  serverOffsetMs: number;
  displayZone: ZoneId;
  quality: GraphicsQuality;
  isNight: boolean;
  cutsceneTargetRef: React.MutableRefObject<CutsceneCameraTarget | null>;
}

export const TrainCutscene3D: React.FC<TrainCutscene3DProps> = React.memo(({
  activeTrip,
  serverOffsetMs,
  displayZone,
  quality,
  isNight,
  cutsceneTargetRef,
}) => {
  const trainGroupRef = useRef<THREE.Group>(null);
  const zTrack = displayZone === 'cicalengka' ? -61.5 : -53.5;
  const stationZ = displayZone === 'cicalengka' ? -56 : -48;
  const platformZ = displayZone === 'cicalengka' ? -46 : -36;

  useEffect(() => {
    return () => {
      if (cutsceneTargetRef.current?.kind === 'train') {
        cutsceneTargetRef.current = null;
      }
    };
  }, [cutsceneTargetRef]);

  useFrame(() => {
    const serverNow = Date.now() + serverOffsetMs;
    const totalMs = Math.max(1000, activeTrip.arrivesAtMs - activeTrip.departedAtMs);
    const progress = THREE.MathUtils.clamp((serverNow - activeTrip.departedAtMs) / totalMs, 0, 1);

    let trainX = 0;
    let camPos = { x: 12, y: 6.0, z: zTrack + 17 };
    let lookAt = { x: 0, y: 2.0, z: stationZ };

    if (progress < TRAIN_CUTSCENE_SWITCH_PROGRESS) {
      const t = THREE.MathUtils.clamp(progress / TRAIN_CUTSCENE_SWITCH_PROGRESS, 0, 1);
      const easeIn = t * t * t;
      trainX = easeIn * 88;
      camPos = {
        x: trainX * 0.45 + 14,
        y: 5.5 + t * 2.4,
        z: zTrack + 17.5,
      };
      lookAt = {
        x: trainX * 0.72,
        y: 2.0,
        z: zTrack + 1.5,
      };
    } else {
      const t = THREE.MathUtils.clamp(
        (progress - TRAIN_CUTSCENE_SWITCH_PROGRESS) / (1 - TRAIN_CUTSCENE_SWITCH_PROGRESS),
        0,
        1
      );
      const arriveMoveT = THREE.MathUtils.clamp(t / 0.85, 0, 1);
      const easeOut = 1 - Math.pow(1 - arriveMoveT, 3);
      trainX = -88 * (1 - easeOut);

      const trackCam = {
        x: trainX * 0.35 + 12,
        y: 5.6,
        z: zTrack + 18,
      };
      const trackLook = {
        x: trainX * 0.62,
        y: 2.1,
        z: stationZ - 1.5,
      };

      if (t < 0.72) {
        camPos = trackCam;
        lookAt = trackLook;
      } else {
        const revealRaw = THREE.MathUtils.clamp((t - 0.72) / 0.28, 0, 1);
        const revealT = revealRaw * revealRaw * (3 - 2 * revealRaw);
        const endCam = { x: 0, y: 6.4, z: platformZ + 11.5 };
        const endLook = { x: 0, y: 2.0, z: stationZ + 1.5 };
        camPos = {
          x: THREE.MathUtils.lerp(trackCam.x, endCam.x, revealT),
          y: THREE.MathUtils.lerp(trackCam.y, endCam.y, revealT),
          z: THREE.MathUtils.lerp(trackCam.z, endCam.z, revealT),
        };
        lookAt = {
          x: THREE.MathUtils.lerp(trackLook.x, endLook.x, revealT),
          y: THREE.MathUtils.lerp(trackLook.y, endLook.y, revealT),
          z: THREE.MathUtils.lerp(trackLook.z, endLook.z, revealT),
        };
      }
    }

    if (trainGroupRef.current) {
      trainGroupRef.current.position.set(trainX, 0.24, zTrack);
      trainGroupRef.current.visible = true;
    }

    cutsceneTargetRef.current = {
      kind: 'train',
      camPos,
      lookAt,
    };
  });

  return (
    <group ref={trainGroupRef} position={[0, 0.24, zTrack]}>
      <VehicleTrain quality={quality} isNight={isNight} />
    </group>
  );
});
