import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PERFORMANCE_THRESHOLDS } from './performanceConfig';

let nextStaggerSeed = 0;

export interface DistanceVisibilityGroupProps {
  /** Referensi posisi pemain real-time */
  playerPosRef?: React.MutableRefObject<THREE.Vector3>;
  /** Koordinat dunia [x, y, z] pusat grup */
  worldPosition: [number, number, number];
  /** Jarak maksimum grup tetap visible (meter) */
  radius: number;
  /** Dalam mode drone, jarak diperluas/dinonaktifkan agar seluruh landmark terbaca */
  droneMode?: boolean;
  /** Jumlah frame antar pengecekan jarak */
  skipFrames?: number;
  /** Posisi lokal opsional grup di dalam parent */
  position?: [number, number, number];
  children: React.ReactNode;
}

/**
 * Mengatur properti Three.js `group.visible` berbasis jarak pemain tanpa setState React,
 * memakai fase staggered agar puluhan papan nama tidak mengecek jarak di frame yang sama.
 */
export const DistanceVisibilityGroup: React.FC<DistanceVisibilityGroupProps> = ({
  playerPosRef,
  worldPosition,
  radius,
  droneMode = false,
  skipFrames = PERFORMANCE_THRESHOLDS.distanceLodSkipFrames,
  position,
  children,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const staggerPhase = useMemo(() => nextStaggerSeed++ % Math.max(1, skipFrames), [skipFrames]);
  const frameCounterRef = useRef(staggerPhase);
  const worldX = worldPosition[0];
  const worldZ = worldPosition[2];
  const radiusSq = radius * radius;

  useFrame(() => {
    const grp = groupRef.current;
    if (!grp) return;

    if (droneMode || !playerPosRef?.current) {
      if (!grp.visible) grp.visible = true;
      return;
    }

    frameCounterRef.current += 1;
    if (frameCounterRef.current % Math.max(1, skipFrames) !== 0) return;

    const dx = playerPosRef.current.x - worldX;
    const dz = playerPosRef.current.z - worldZ;
    const shouldShow = dx * dx + dz * dz <= radiusSq;
    if (grp.visible !== shouldShow) {
      grp.visible = shouldShow;
    }
  });

  return (
    <group ref={groupRef} position={position}>
      {children}
    </group>
  );
};
