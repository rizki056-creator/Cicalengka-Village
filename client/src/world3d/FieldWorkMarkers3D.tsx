import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  normalizePolisiStationStates,
  normalizePolisiTkpTask,
  normalizePolisiTrafficTask,
} from '../../../functions/src/helpers/polisiPatroliRuntime';
import { normalizePropertiTour } from '../../../functions/src/helpers/administrasiPropertiRuntime';
import { ProjectedWorldBadge } from '../components/FloatingTag';
import type { WorkplaceDoc, WorkSessionDoc } from '../types/game';
import { getLotById } from './layout/layoutHelpers';
import type { ActiveDriveVehicle } from './vehicles/PlayerVehicleController';
import { distance2D } from './worldConstants';

export interface FieldProximityState {
  kind: 'traffic' | 'tkp' | 'property_tour' | null;
  label: string;
  x: number;
  z: number;
}

interface FieldWorkMarkers3DProps {
  activeWorkSession: WorkSessionDoc | null | undefined;
  activeWorkplace?: WorkplaceDoc | null;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  activeDriveVehicle?: ActiveDriveVehicle | null;
  onFieldProximityChange?: (state: FieldProximityState) => void;
}

const EMPTY_PROXIMITY: FieldProximityState = {
  kind: null,
  label: '',
  x: 0,
  z: 0,
};

export const FieldWorkMarkers3D: React.FC<FieldWorkMarkers3DProps> = ({
  activeWorkSession,
  activeWorkplace = null,
  playerPosRef,
  activeDriveVehicle = null,
  onFieldProximityChange,
}) => {
  const arrowRef = useRef<THREE.Group>(null);
  const lastKeyRef = useRef<string>('none');

  const isActivePolisi = Boolean(
    activeWorkSession &&
      activeWorkSession.status === 'working' &&
      activeWorkSession.mode === 'active' &&
      activeWorkSession.runtimeFamily === 'polisi_patroli' &&
      activeWorkSession.workplaceId === 'polsek'
  );

  const isActivePropertiAgen = Boolean(
    activeWorkSession &&
      activeWorkSession.status === 'working' &&
      activeWorkSession.mode === 'active' &&
      activeWorkSession.runtimeFamily === 'administrasi_properti' &&
      activeWorkSession.workplaceId === 'kantor_agen'
  );

  const polisiGearEquipped = Boolean(activeWorkSession?.state?.gearEquipped);
  const polisiState = useMemo(
    () =>
      isActivePolisi
        ? normalizePolisiStationStates(activeWorkplace?.stationStates?.polsek)
        : null,
    [activeWorkplace?.stationStates?.polsek, isActivePolisi]
  );
  const trafficTask = useMemo(
    () =>
      isActivePolisi && polisiGearEquipped
        ? normalizePolisiTrafficTask(activeWorkSession?.state?.trafficTask)
        : null,
    [activeWorkSession?.state?.trafficTask, isActivePolisi, polisiGearEquipped]
  );
  const tkpTask = useMemo(
    () =>
      isActivePolisi && polisiGearEquipped
        ? normalizePolisiTkpTask(activeWorkSession?.state?.tkpTask)
        : null,
    [activeWorkSession?.state?.tkpTask, isActivePolisi, polisiGearEquipped]
  );
  const propertiTour = useMemo(
    () =>
      isActivePropertiAgen
        ? normalizePropertiTour(activeWorkSession?.state?.propertiTour)
        : null,
    [activeWorkSession?.state?.propertiTour, isActivePropertiAgen]
  );

  const guideTarget = useMemo<{ x: number; z: number; color: string; emissive: string } | null>(() => {
    if (isActivePolisi) {
      const polDoor = getLotById('polsek').door;
      if (!polisiGearEquipped || polisiState?.cellInspectionNeeded) {
        return { x: polDoor.x, z: polDoor.z, color: '#EF4444', emissive: '#B91C1C' };
      }
      if (tkpTask && tkpTask.status === 'pending') {
        return { x: tkpTask.x, z: tkpTask.z, color: '#F59E0B', emissive: '#D97706' };
      }
      if (trafficTask && trafficTask.status === 'pending') {
        return { x: trafficTask.x, z: trafficTask.z, color: '#38BDF8', emissive: '#0284C7' };
      }
      return { x: polDoor.x, z: polDoor.z, color: '#22C55E', emissive: '#15803D' };
    }
    if (isActivePropertiAgen) {
      const agenDoor = getLotById('kantor_agen').door;
      if (propertiTour && !propertiTour.readyToClose) {
        return {
          x: propertiTour.doorX,
          z: propertiTour.doorZ,
          color: '#14B8A6',
          emissive: '#0F766E',
        };
      }
      return { x: agenDoor.x, z: agenDoor.z, color: '#F2BC2E', emissive: '#B45309' };
    }
    return null;
  }, [
    isActivePolisi,
    isActivePropertiAgen,
    polisiGearEquipped,
    polisiState?.cellInspectionNeeded,
    propertiTour,
    tkpTask,
    trafficTask,
  ]);

  useFrame(({ clock }) => {
    const px = playerPosRef.current.x;
    const pz = playerPosRef.current.z;
    const triggerRadius = activeDriveVehicle ? 8.0 : 6.5;

    let nextState: FieldProximityState = EMPTY_PROXIMITY;

    if (isActivePolisi && polisiGearEquipped) {
      const tkpDist =
        tkpTask && tkpTask.status === 'pending'
          ? distance2D(px, pz, tkpTask.x, tkpTask.z)
          : Infinity;
      const trafficDist =
        trafficTask && trafficTask.status === 'pending'
          ? distance2D(px, pz, trafficTask.x, trafficTask.z)
          : Infinity;

      if (tkpTask && tkpDist <= triggerRadius && tkpDist <= trafficDist) {
        nextState = {
          kind: 'tkp',
          label: `Tangani TKP (${tkpTask.title})`,
          x: tkpTask.x,
          z: tkpTask.z,
        };
      } else if (trafficTask && trafficDist <= triggerRadius) {
        nextState = {
          kind: 'traffic',
          label: `Razia Radar (${trafficTask.spotLabel})`,
          x: trafficTask.x,
          z: trafficTask.z,
        };
      }
    } else if (isActivePropertiAgen && propertiTour && !propertiTour.readyToClose) {
      const tourDist = distance2D(px, pz, propertiTour.doorX, propertiTour.doorZ);
      if (tourDist <= triggerRadius) {
        nextState = {
          kind: 'property_tour',
          label: `Survei Fisik (${propertiTour.propertyName})`,
          x: propertiTour.doorX,
          z: propertiTour.doorZ,
        };
      }
    }

    const nextKey = `${nextState.kind ?? 'none'}|${nextState.label}`;
    if (onFieldProximityChange && nextKey !== lastKeyRef.current) {
      lastKeyRef.current = nextKey;
      onFieldProximityChange(nextState);
    }

    if (arrowRef.current && guideTarget) {
      arrowRef.current.position.set(
        px,
        playerPosRef.current.y + (activeDriveVehicle ? 3.25 : 2.85) + Math.sin(clock.elapsedTime * 4) * 0.12,
        pz
      );
      const angle = Math.atan2(guideTarget.x - px, guideTarget.z - pz);
      arrowRef.current.rotation.set(0, angle, 0);
    }
  });

  if (!isActivePolisi && !isActivePropertiAgen) return null;

  return (
    <group>
      {/* Pos Razia Lalu Lintas Polisi */}
      {isActivePolisi && trafficTask && trafficTask.status === 'pending' && (
        <group position={[trafficTask.x, 0, trafficTask.z]}>
          <mesh position={[0, 3.1, 0]}>
            <cylinderGeometry args={[0.95, 1.35, 6.2, 12, 1, true]} />
            <meshBasicMaterial color="#38BDF8" transparent opacity={0.25} side={THREE.DoubleSide} />
          </mesh>
          {/* Kerucut batas jalan */}
          <mesh position={[-0.75, 0.28, -0.4]} castShadow>
            <coneGeometry args={[0.18, 0.56, 8]} />
            <meshStandardMaterial color="#F97316" roughness={0.55} />
          </mesh>
          {/* Pengemudi / kendaraan terjaring razia */}
          <group position={[0.7, 0.02, 0.35]}>
            <mesh position={[0, 0.52, 0]} castShadow>
              <capsuleGeometry args={[0.2, 0.5, 4, 8]} />
              <meshStandardMaterial color="#2E7AC4" roughness={0.75} />
            </mesh>
            <mesh position={[0, 1.18, 0]} castShadow>
              <sphereGeometry args={[0.17, 10, 8]} />
              <meshStandardMaterial color="#E8B88E" roughness={0.8} />
            </mesh>
          </group>
          <ProjectedWorldBadge
            yOffset={2.2}
            distanceFactor={14}
            text={`Patroli Radar: ${trafficTask.spotLabel}`}
            badgeClassName="pointer-events-none whitespace-nowrap rounded-lg bg-sky-400 px-2 py-0.5 text-[11px] font-bold text-slate-950 shadow-lg"
          />
        </group>
      )}

      {/* Titik TKP Lapangan Polisi */}
      {isActivePolisi && tkpTask && tkpTask.status === 'pending' && (
        <group position={[tkpTask.x, 0, tkpTask.z]}>
          <mesh position={[0, 3.2, 0]}>
            <cylinderGeometry args={[1.0, 1.4, 6.4, 12, 1, true]} />
            <meshBasicMaterial color="#F59E0B" transparent opacity={0.28} side={THREE.DoubleSide} />
          </mesh>
          <group position={[-0.55, 0.02, 0.2]}>
            <mesh position={[0, 0.52, 0]} castShadow>
              <capsuleGeometry args={[0.2, 0.5, 4, 8]} />
              <meshStandardMaterial color="#D64937" roughness={0.75} />
            </mesh>
            <mesh position={[0, 1.18, 0]} castShadow>
              <sphereGeometry args={[0.17, 10, 8]} />
              <meshStandardMaterial color="#E8B88E" roughness={0.8} />
            </mesh>
          </group>
          <group position={[0.55, 0.02, -0.15]}>
            <mesh position={[0, 0.52, 0]} castShadow>
              <capsuleGeometry args={[0.2, 0.5, 4, 8]} />
              <meshStandardMaterial color="#475569" roughness={0.75} />
            </mesh>
            <mesh position={[0, 1.18, 0]} castShadow>
              <sphereGeometry args={[0.17, 10, 8]} />
              <meshStandardMaterial color="#D2996C" roughness={0.8} />
            </mesh>
          </group>
          <ProjectedWorldBadge
            yOffset={2.3}
            distanceFactor={14}
            text={`TKP: ${tkpTask.title}`}
            badgeClassName="pointer-events-none whitespace-nowrap rounded-lg bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-slate-950 shadow-lg"
          />
        </group>
      )}

      {/* Titik Survei Unit Properti + Klien Menunggu */}
      {isActivePropertiAgen && propertiTour && !propertiTour.readyToClose && (
        <group position={[propertiTour.doorX, 0, propertiTour.doorZ]}>
          <mesh position={[0, 3.1, 0]}>
            <cylinderGeometry args={[0.95, 1.35, 6.2, 12, 1, true]} />
            <meshBasicMaterial color="#14B8A6" transparent opacity={0.26} side={THREE.DoubleSide} />
          </mesh>
          <group position={[0.65, 0.02, 0.35]}>
            <mesh position={[0, 0.52, 0]} castShadow>
              <capsuleGeometry args={[0.2, 0.5, 4, 8]} />
              <meshStandardMaterial color="#0F766E" roughness={0.75} />
            </mesh>
            <mesh position={[0, 1.18, 0]} castShadow>
              <sphereGeometry args={[0.17, 10, 8]} />
              <meshStandardMaterial color="#F6D2B5" roughness={0.8} />
            </mesh>
          </group>
          <ProjectedWorldBadge
            yOffset={2.25}
            distanceFactor={14}
            text={`Survei: ${propertiTour.propertyName}`}
            badgeClassName="pointer-events-none whitespace-nowrap rounded-lg bg-teal-400 px-2 py-0.5 text-[11px] font-bold text-slate-950 shadow-lg"
          />
        </group>
      )}

      {/* Panah pemandu 3D di atas pemain/kendaraan */}
      {guideTarget && (
        <group ref={arrowRef}>
          <mesh position={[0, 0, 0.28]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.3, 0.76, 6]} />
            <meshStandardMaterial
              color={guideTarget.color}
              emissive={guideTarget.emissive}
              emissiveIntensity={0.75}
            />
          </mesh>
          <mesh position={[0, 0, -0.22]}>
            <boxGeometry args={[0.16, 0.14, 0.55]} />
            <meshStandardMaterial
              color={guideTarget.color}
              emissive={guideTarget.emissive}
              emissiveIntensity={0.5}
            />
          </mesh>
        </group>
      )}
    </group>
  );
};
