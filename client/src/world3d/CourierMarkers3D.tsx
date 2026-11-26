import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getNextActionableStop,
  getRuteWorkplaceConfig,
  isRuteArmadaWorkplace,
  normalizeRuteBatch,
  type RuteBatchStop,
} from '../../../functions/src/helpers/ruteArmadaRuntime';
import { ProjectedWorldBadge } from '../components/FloatingTag';
import type { WorkSessionDoc } from '../types/game';
import type { ActiveDriveVehicle } from './vehicles/PlayerVehicleController';
import { distance2D } from './worldConstants';

export interface RuteProximityState {
  arrivedStop: RuteBatchStop | null;
  nearDepotStationId: 'loading_bay' | 'clock_board' | null;
  vehicleValid: boolean;
}

interface CourierMarkers3DProps {
  activeWorkSession?: WorkSessionDoc | null;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  activeDriveVehicle?: ActiveDriveVehicle | null;
  onRuteProximityChange?: (state: RuteProximityState) => void;
  onNotify?: (msg: string) => void;
}

function getBeaconPalette(workplaceId: string) {
  if (workplaceId === 'pangkalan_ojek') {
    return { beam: '#34d399', box: '#059669', shirt: '#10B981', badge: 'bg-emerald-400 text-slate-950', prefix: 'CikOjek' };
  }
  if (workplaceId === 'terminal_angkot') {
    return { beam: '#38bdf8', box: '#0284c7', shirt: '#0284C7', badge: 'bg-sky-400 text-slate-950', prefix: 'Halte Trayek' };
  }
  if (workplaceId === 'pasar_grosir') {
    return { beam: '#fb923c', box: '#ea580c', shirt: '#D97706', badge: 'bg-orange-400 text-slate-950', prefix: 'Ekspedisi' };
  }
  return { beam: '#fbbf24', box: '#d97706', shirt: '#EA580C', badge: 'bg-amber-500 text-slate-950', prefix: 'Antar Paket' };
}

function isDriveVehicleValidForWorkplace(
  workplaceId: string,
  drive: ActiveDriveVehicle | null | undefined
): boolean {
  if (workplaceId === 'pos_kurir') return true;
  if (!drive || drive.mode === 'test_drive') return false;
  if (workplaceId === 'pangkalan_ojek') {
    return drive.category === 'motor';
  }
  if (workplaceId === 'terminal_angkot') {
    return drive.modelId === 'mobil_angkot';
  }
  if (workplaceId === 'pasar_grosir') {
    return drive.modelId === 'mobil_pickup' || drive.modelId === 'mobil_truk_kecil';
  }
  return true;
}

export const CourierMarkers3D: React.FC<CourierMarkers3DProps> = ({
  activeWorkSession = null,
  playerPosRef,
  activeDriveVehicle = null,
  onRuteProximityChange,
  onNotify,
}) => {
  const arrowRef = useRef<THREE.Group>(null);
  const lastWarnAtRef = useRef(0);
  const lastProximityKeyRef = useRef<string>('none|none|1');

  const isEmbodiedRute = Boolean(
    activeWorkSession &&
      activeWorkSession.status === 'working' &&
      activeWorkSession.mode === 'active' &&
      activeWorkSession.runtimeFamily === 'rute_armada' &&
      isRuteArmadaWorkplace(activeWorkSession.workplaceId)
  );

  const ruteBatch = useMemo(
    () => (isEmbodiedRute ? normalizeRuteBatch(activeWorkSession?.state?.ruteBatch) : null),
    [activeWorkSession?.state?.ruteBatch, isEmbodiedRute]
  );

  const embodiedStations = useMemo(
    () =>
      isEmbodiedRute && activeWorkSession
        ? getRuteWorkplaceConfig(activeWorkSession.workplaceId).stations
        : null,
    [activeWorkSession, isEmbodiedRute]
  );

  const embodiedVisibleStops = useMemo<RuteBatchStop[]>(() => {
    if (!isEmbodiedRute || !ruteBatch) return [];
    if (ruteBatch.sequential) {
      const next = getNextActionableStop(ruteBatch);
      return next && next.status === 'pending' ? [next] : [];
    }
    return ruteBatch.stops.filter((s) => s.status === 'pending');
  }, [isEmbodiedRute, ruteBatch]);

  const embodiedNeedsReturnStop = useMemo(
    () => (ruteBatch ? ruteBatch.stops.find((s) => s.status === 'needs_return') ?? null : null),
    [ruteBatch]
  );

  const embodiedGuideTarget = useMemo<{ x: number; z: number; label: string; isDepot: boolean } | null>(() => {
    if (!isEmbodiedRute || !activeWorkSession || !embodiedStations) return null;
    if (embodiedVisibleStops.length > 0) {
      return {
        x: embodiedVisibleStops[0].x,
        z: embodiedVisibleStops[0].z,
        label: embodiedVisibleStops[0].label,
        isDepot: false,
      };
    }
    if (embodiedNeedsReturnStop) {
      return {
        x: embodiedStations.loading_bay.x,
        z: embodiedStations.loading_bay.z,
        label: `Retur Paket (${embodiedNeedsReturnStop.resiCode})`,
        isDepot: true,
      };
    }
    if ((activeWorkSession.codCash || 0) > 0) {
      return {
        x: embodiedStations.clock_board.x,
        z: embodiedStations.clock_board.z,
        label: `Setor Tunai COD Rp ${Math.round(activeWorkSession.codCash).toLocaleString('id-ID')}`,
        isDepot: true,
      };
    }
    return {
      x: embodiedStations.loading_bay.x,
      z: embodiedStations.loading_bay.z,
      label:
        activeWorkSession.workplaceId === 'pos_kurir'
          ? 'Ambil Batch Paket'
          : activeWorkSession.workplaceId === 'pangkalan_ojek'
            ? 'Ambil Order CikOjek'
            : activeWorkSession.workplaceId === 'terminal_angkot'
              ? 'Ambil Kartu Trayek'
              : 'Muat Kargo Grosir',
      isDepot: true,
    };
  }, [
    activeWorkSession,
    embodiedNeedsReturnStop,
    embodiedStations,
    embodiedVisibleStops,
    isEmbodiedRute,
  ]);

  const palette = getBeaconPalette(activeWorkSession?.workplaceId || 'pos_kurir');

  useFrame(({ clock }) => {
    const px = playerPosRef.current.x;
    const pz = playerPosRef.current.z;

    if (isEmbodiedRute && activeWorkSession && embodiedStations) {
      const triggerRadius = activeWorkSession.workplaceId === 'pos_kurir' ? 5.2 : 7.4;
      const vehValid = isDriveVehicleValidForWorkplace(
        activeWorkSession.workplaceId,
        activeDriveVehicle
      );

      let nearestStop: RuteBatchStop | null = null;
      let nearestStopDist = Infinity;
      for (const s of embodiedVisibleStops) {
        const d = distance2D(px, pz, s.x, s.z);
        if (d <= triggerRadius && d < nearestStopDist) {
          nearestStop = s;
          nearestStopDist = d;
        }
      }

      if (nearestStop && !vehValid) {
        const now = Date.now();
        if (onNotify && now - lastWarnAtRef.current > 4500) {
          lastWarnAtRef.current = now;
          const hint =
            activeWorkSession.workplaceId === 'terminal_angkot'
              ? 'Kendarai Angkot milikmu untuk melayani halte ini!'
              : activeWorkSession.workplaceId === 'pasar_grosir'
                ? 'Kendarai Pickup/Truk Kecil milikmu untuk bongkar-muat kargo!'
                : 'Kendarai sepeda motor milikmu untuk melayani order CikOjek!';
          onNotify(hint);
        }
      }

      const depotBayDist = distance2D(px, pz, embodiedStations.loading_bay.x, embodiedStations.loading_bay.z);
      const depotClockDist = distance2D(px, pz, embodiedStations.clock_board.x, embodiedStations.clock_board.z);
      const depotRadius = activeDriveVehicle ? 5.5 : 3.2;
      let nearDepot: 'loading_bay' | 'clock_board' | null = null;
      if (depotBayDist <= depotRadius && depotBayDist <= depotClockDist) {
        nearDepot = 'loading_bay';
      } else if (depotClockDist <= depotRadius) {
        nearDepot = 'clock_board';
      }

      const nextKey = `${nearestStop?.stopId ?? 'none'}|${nearDepot ?? 'none'}|${vehValid ? '1' : '0'}`;
      if (onRuteProximityChange && nextKey !== lastProximityKeyRef.current) {
        lastProximityKeyRef.current = nextKey;
        onRuteProximityChange({
          arrivedStop: nearestStop,
          nearDepotStationId: nearDepot,
          vehicleValid: vehValid,
        });
      }

      if (arrowRef.current && embodiedGuideTarget) {
        arrowRef.current.position.set(
          px,
          playerPosRef.current.y + (activeDriveVehicle ? 3.25 : 2.85) + Math.sin(clock.elapsedTime * 4) * 0.12,
          pz
        );
        const angle = Math.atan2(embodiedGuideTarget.x - px, embodiedGuideTarget.z - pz);
        arrowRef.current.rotation.set(0, angle, 0);
      }
      return;
    }

    if (onRuteProximityChange && lastProximityKeyRef.current !== 'none|none|1') {
      lastProximityKeyRef.current = 'none|none|1';
      onRuteProximityChange({
        arrivedStop: null,
        nearDepotStationId: null,
        vehicleValid: true,
      });
    }
  });

  if (!isEmbodiedRute || !activeWorkSession) {
    return null;
  }

  return (
    <group>
      {embodiedVisibleStops.map((s) => (
        <group key={s.stopId} position={[s.x, 0, s.z]}>
          <mesh position={[0, 3.2, 0]}>
            <cylinderGeometry args={[1.0, 1.4, 6.4, 12, 1, true]} />
            <meshBasicMaterial color={palette.beam} transparent opacity={0.26} side={THREE.DoubleSide} />
          </mesh>
          {/* Sosok NPC penerima paket / penumpang / staf penerima kargo di titik rute */}
          <group position={[0.75, 0.02, 0.35]}>
            <mesh position={[0, 0.52, 0]} castShadow>
              <capsuleGeometry args={[0.2, 0.5, 4, 8]} />
              <meshStandardMaterial color={palette.shirt} roughness={0.75} />
            </mesh>
            <mesh position={[0, 1.18, 0]} castShadow>
              <sphereGeometry args={[0.17, 10, 8]} />
              <meshStandardMaterial color="#E8B88E" roughness={0.8} />
            </mesh>
          </group>
          <mesh position={[0, 0.55, 0]} castShadow>
            <boxGeometry args={[0.72, 0.72, 0.72]} />
            <meshStandardMaterial
              color={palette.box}
              emissive={palette.beam}
              emissiveIntensity={0.42}
              roughness={0.5}
            />
          </mesh>
          <ProjectedWorldBadge
            yOffset={2.25}
            distanceFactor={14}
            text={`${palette.prefix}: ${s.label}`}
            badgeClassName={`pointer-events-none whitespace-nowrap rounded-lg px-2 py-0.5 text-[11px] font-bold shadow-lg ${palette.badge}`}
          />
        </group>
      ))}

      {embodiedGuideTarget && (
        <group ref={arrowRef}>
          <mesh position={[0, 0, 0.28]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.3, 0.76, 6]} />
            <meshStandardMaterial
              color={embodiedGuideTarget.isDepot ? '#22C55E' : palette.beam}
              emissive={embodiedGuideTarget.isDepot ? '#15803D' : palette.box}
              emissiveIntensity={0.75}
            />
          </mesh>
          <mesh position={[0, 0, -0.22]}>
            <boxGeometry args={[0.16, 0.14, 0.55]} />
            <meshStandardMaterial
              color={embodiedGuideTarget.isDepot ? '#22C55E' : palette.beam}
              emissive={embodiedGuideTarget.isDepot ? '#15803D' : palette.box}
              emissiveIntensity={0.5}
            />
          </mesh>
        </group>
      )}
    </group>
  );
};


