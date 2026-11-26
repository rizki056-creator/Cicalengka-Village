import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ZoneId } from '../../types/game';
import { PERFORMANCE_THRESHOLDS } from '../performanceConfig';
import {
  BUILDING_ENTRANCE_RING_RADIUS,
  ENTERABLE_BUILDINGS,
  isShelterOpenAtHour,
} from './registry';

interface BuildingEntranceRingsProps {
  zone: ZoneId;
  gameHour: number;
  isJailed: boolean;
}

const SingleEntranceRing: React.FC<{
  x: number;
  z: number;
  color: string;
  phaseOffset: number;
}> = React.memo(({ x, z, color, phaseOffset }) => {
  const outerRef = useRef<THREE.Mesh>(null);
  const innerRef = useRef<THREE.MeshBasicMaterial>(null);
  const lastPulseRef = useRef(-1);

  useFrame(({ clock }) => {
    if (
      lastPulseRef.current >= 0 &&
      clock.elapsedTime - lastPulseRef.current < PERFORMANCE_THRESHOLDS.idleAnimTickIntervalSec
    ) {
      return;
    }
    lastPulseRef.current = clock.elapsedTime;
    const t = clock.elapsedTime * 2.8 + phaseOffset;
    const pulse = 1 + Math.sin(t) * 0.055;
    if (outerRef.current) {
      outerRef.current.scale.set(pulse, pulse, 1);
    }
    if (innerRef.current) {
      innerRef.current.opacity = 0.2 + Math.sin(t) * 0.07;
    }
  });

  const innerR = BUILDING_ENTRANCE_RING_RADIUS - 0.34;
  const outerR = BUILDING_ENTRANCE_RING_RADIUS;

  return (
    <group position={[x, 0.068, z]}>
      <mesh ref={outerRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[innerR, outerR, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.86} side={THREE.DoubleSide} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]}>
        <circleGeometry args={[innerR, 32]} />
        <meshBasicMaterial
          ref={innerRef}
          color={color}
          transparent
          opacity={0.22}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
});

export const BuildingEntranceRings: React.FC<BuildingEntranceRingsProps> = React.memo(({
  zone,
  gameHour,
  isJailed,
}) => {
  const visibleBuildings = useMemo(
    () =>
      ENTERABLE_BUILDINGS.filter((b) => {
        if (b.zone !== zone) return false;
        if (isJailed && b.id !== 'polsek') return false;
        return true;
      }),
    [isJailed, zone]
  );

  return (
    <group>
      {visibleBuildings.map((b, idx) => {
        const isClosedShelter =
          b.accessRule === 'scheduled' &&
          b.openHoursSource === 'housing.homelessSettings.shelter' &&
          !isShelterOpenAtHour(gameHour);
        const color = isClosedShelter ? '#F59E0B' : '#10B981';

        return (
          <SingleEntranceRing
            key={b.id}
            x={b.entrance.x}
            z={b.entrance.z}
            color={color}
            phaseOffset={idx * 0.55}
          />
        );
      })}
    </group>
  );
});
