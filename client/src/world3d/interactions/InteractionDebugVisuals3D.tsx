import React, { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  clearInteractionDebugState,
  publishInteractionDebugState,
} from './interactionDebug';
import type { InteractionSensorTracker } from './sensorEvaluator';
import type {
  DynamicSensorSources,
  InteractionSensor,
  OcclusionBox,
} from './sensorTypes';

interface InteractionDebugVisuals3DProps {
  sceneLabel: string;
  sensors: InteractionSensor[];
  occluders?: OcclusionBox[];
  trackerRef: React.RefObject<InteractionSensorTracker>;
  dynamicSensorSourcesRef?: React.MutableRefObject<DynamicSensorSources>;
  evalMsRef?: React.RefObject<number>;
}

const COLOR_FREE = new THREE.Color('#22c55e');
const COLOR_ACTIVE = new THREE.Color('#facc15');

/**
 * Visualisasi 3D khusus mode ?debug=interaction:
 * - Hijau = sensor bebas (tidak bersentuhan)
 * - Kuning = sensor bersentuhan (aktif)
 * - Biru cyan = kotak penghalang dinding (occluder LOS)
 * Memperbarui warna langsung lewat ref material tanpa re-render React per frame.
 */
export const InteractionDebugVisuals3D: React.FC<InteractionDebugVisuals3DProps> = ({
  sceneLabel,
  sensors,
  occluders = [],
  trackerRef,
  dynamicSensorSourcesRef,
  evalMsRef,
}) => {
  const fillMatsRef = useRef<Map<string, THREE.MeshBasicMaterial>>(new Map());
  const wireMatsRef = useRef<Map<string, THREE.MeshBasicMaterial>>(new Map());
  const activeStateCacheRef = useRef<Map<string, boolean>>(new Map());
  const lastPublishAtRef = useRef<number>(0);
  const lastPubSigRef = useRef<string>('');
  const lastDynSyncAtRef = useRef<number>(0);
  const [dynamicSensors, setDynamicSensors] = useState<InteractionSensor[]>([]);

  useEffect(() => {
    return () => {
      clearInteractionDebugState();
    };
  }, []);

  useFrame(({ clock }) => {
    const tracker = trackerRef.current;
    if (!tracker) return;

    const nowMs = clock.elapsedTime * 1000;
    if (dynamicSensorSourcesRef && nowMs - lastDynSyncAtRef.current >= 250) {
      lastDynSyncAtRef.current = nowMs;
      const src = dynamicSensorSourcesRef.current;
      const nextDyn = [...src.npcs, ...src.parkedVehicles, ...src.remoteVehicles];
      setDynamicSensors((prev) => {
        if (prev.length === nextDyn.length && prev.every((s, idx) => s.id === nextDyn[idx]?.id && s.geometry.x === nextDyn[idx]?.geometry.x && s.geometry.z === nextDyn[idx]?.geometry.z)) {
          return prev;
        }
        return nextDyn;
      });
    }

    const updateSensorColors = (list: InteractionSensor[]) => {
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        const isActive = tracker.isSensorActive(s.id);
        const prev = activeStateCacheRef.current.get(s.id);
        if (prev === isActive) continue;
        activeStateCacheRef.current.set(s.id, isActive);

        const fillMat = fillMatsRef.current.get(s.id);
        if (fillMat) {
          fillMat.color.copy(isActive ? COLOR_ACTIVE : COLOR_FREE);
          fillMat.opacity = isActive ? 0.34 : 0.12;
        }
        const wireMat = wireMatsRef.current.get(s.id);
        if (wireMat) {
          wireMat.color.copy(isActive ? COLOR_ACTIVE : COLOR_FREE);
        }
      }
    };

    updateSensorColors(sensors);
    if (dynamicSensors.length > 0) {
      updateSensorColors(dynamicSensors);
    }

    const snap = tracker.getDebugSnapshot();
    if (!snap) return;

    const sig = `${snap.activeSensorIds.join(',')}|${snap.actions.length}|${snap.rejectedNear.length}`;
    if (sig !== lastPubSigRef.current || nowMs - lastPublishAtRef.current >= 140) {
      lastPubSigRef.current = sig;
      lastPublishAtRef.current = nowMs;
      publishInteractionDebugState({
        sceneLabel,
        playerPos: snap.playerPos,
        totalSensors: snap.totalSensors,
        activeSensorIds: snap.activeSensorIds,
        actions: snap.actions,
        rejectedNear: snap.rejectedNear,
        evalMs: evalMsRef?.current ?? 0,
        updatedAtMs: Date.now(),
      });
    }
  });

  const renderSensorVolume = (sensor: InteractionSensor) => {
    const g = sensor.geometry;
    if (g.kind === 'box') {
      return (
        <group key={sensor.id} position={[g.x, g.y, g.z]} rotation={[0, g.rotY ?? 0, 0]}>
          <mesh>
            <boxGeometry args={[g.halfW * 2, g.halfH * 2, g.halfD * 2]} />
            <meshBasicMaterial
              ref={(mat) => {
                if (mat) fillMatsRef.current.set(sensor.id, mat);
                else fillMatsRef.current.delete(sensor.id);
              }}
              color="#22c55e"
              transparent
              opacity={0.12}
              depthWrite={false}
            />
          </mesh>
          <mesh>
            <boxGeometry args={[g.halfW * 2, g.halfH * 2, g.halfD * 2]} />
            <meshBasicMaterial
              ref={(mat) => {
                if (mat) wireMatsRef.current.set(sensor.id, mat);
                else wireMatsRef.current.delete(sensor.id);
              }}
              color="#22c55e"
              wireframe
            />
          </mesh>
        </group>
      );
    }

    return (
      <group key={sensor.id} position={[g.x, g.y, g.z]}>
        <mesh>
          <cylinderGeometry args={[g.radius, g.radius, g.halfH * 2, 18]} />
          <meshBasicMaterial
            ref={(mat) => {
              if (mat) fillMatsRef.current.set(sensor.id, mat);
              else fillMatsRef.current.delete(sensor.id);
            }}
            color="#22c55e"
            transparent
            opacity={0.12}
            depthWrite={false}
          />
        </mesh>
        <mesh>
          <cylinderGeometry args={[g.radius, g.radius, g.halfH * 2, 18]} />
          <meshBasicMaterial
            ref={(mat) => {
              if (mat) wireMatsRef.current.set(sensor.id, mat);
              else wireMatsRef.current.delete(sensor.id);
            }}
            color="#22c55e"
            wireframe
          />
        </mesh>
      </group>
    );
  };

  return (
    <group name="interaction-debug-visuals">
      {sensors.map(renderSensorVolume)}
      {dynamicSensors.map(renderSensorVolume)}

      {occluders.map((occ) => (
        <mesh
          key={occ.id}
          position={[occ.x, occ.y, occ.z]}
          rotation={[0, occ.rotY ?? 0, 0]}
        >
          <boxGeometry args={[occ.halfW * 2, occ.halfH * 2, occ.halfD * 2]} />
          <meshBasicMaterial color="#38bdf8" wireframe transparent opacity={0.35} />
        </mesh>
      ))}
    </group>
  );
};
