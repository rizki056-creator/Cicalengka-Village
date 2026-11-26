import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { normalizeMinimarketStationStates } from '../../../../functions/src/helpers/kasirMinimarketRuntime';
import {
  getLapakWorkplaceVariant,
  normalizeLapakStationStates,
} from '../../../../functions/src/helpers/lapakNiagaRuntime';
import {
  isProduksiWorkplace,
  normalizeProduksiStationStates,
  type ProduksiMachineStatus,
} from '../../../../functions/src/helpers/produksiTeknisRuntime';
import {
  isGuruWorkplace,
  normalizeGuruStationStates,
  type GuruDeskId,
} from '../../../../functions/src/helpers/guruKelasRuntime';
import {
  isRuteArmadaWorkplace,
  normalizeRuteBatch,
  normalizeRuteStationStates,
} from '../../../../functions/src/helpers/ruteArmadaRuntime';
import {
  isPolisiWorkplace,
  normalizePolisiStationStates,
} from '../../../../functions/src/helpers/polisiPatroliRuntime';
import {
  isPropertiWorkplace,
  normalizeGedungSateArchive,
  normalizePropertiTour,
} from '../../../../functions/src/helpers/administrasiPropertiRuntime';
import type { WorkplaceDoc, WorkSessionDoc } from '../../types/game';
import { getWorkstationsForWorkplace } from './workstationRegistry';
import type { WorkQueueVisualSnapshot } from './workTypes';

interface WorkstationProps3DProps {
  workplaceId: string;
  locationScope: 'interior' | 'exterior';
  activeSession?: WorkSessionDoc | null;
  workplace?: WorkplaceDoc | null;
  queueSnapshot?: WorkQueueVisualSnapshot | null;
  highlightStationId?: string | null;
  hintsEnabled?: boolean;
  visible: boolean;
}

const BOARD_FRAME_MAT = new THREE.MeshStandardMaterial({ color: '#4A3C31', roughness: 0.78 });
const BOARD_FACE_MAT = new THREE.MeshStandardMaterial({ color: '#F5EFE0', roughness: 0.85 });
const BOARD_HEADER_MAT = new THREE.MeshStandardMaterial({ color: '#25314D', roughness: 0.65 });
const STOCK_BOX_MATS = [
  new THREE.MeshStandardMaterial({ color: '#E76F51', roughness: 0.75 }),
  new THREE.MeshStandardMaterial({ color: '#2A9D8F', roughness: 0.75 }),
  new THREE.MeshStandardMaterial({ color: '#E9C46A', roughness: 0.75 }),
  new THREE.MeshStandardMaterial({ color: '#457B9D', roughness: 0.75 }),
];
const PRODUCE_CRATE_MAT = new THREE.MeshStandardMaterial({ color: '#A16207', roughness: 0.8 });
const PRODUCE_GREEN_MAT = new THREE.MeshStandardMaterial({ color: '#16A34A', roughness: 0.75 });
const PRODUCE_RED_MAT = new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.75 });
const BOTTLE_MAT = new THREE.MeshStandardMaterial({ color: '#38BDF8', roughness: 0.35 });
const COFFEE_CUP_MAT = new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.5 });
const PUDDLE_MAT = new THREE.MeshStandardMaterial({
  color: '#60A5FA',
  transparent: true,
  opacity: 0.72,
  roughness: 0.15,
});
const COFFEE_PUDDLE_MAT = new THREE.MeshStandardMaterial({
  color: '#451A03',
  transparent: true,
  opacity: 0.78,
  roughness: 0.2,
});
const BIN_BODY_MAT = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.7 });
const RETURN_ITEM_MAT = new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.75 });

export const WorkstationProps3D: React.FC<WorkstationProps3DProps> = React.memo(({
  workplaceId,
  locationScope,
  activeSession,
  workplace,
  queueSnapshot,
  highlightStationId,
  hintsEnabled = true,
  visible,
}) => {
  const ringRef = useRef<THREE.Mesh>(null);
  const stations = useMemo(
    () => (visible ? getWorkstationsForWorkplace(workplaceId, locationScope) : []),
    [locationScope, visible, workplaceId]
  );

  const isKasirToko =
    workplaceId === 'minimarket' ||
    workplaceId === 'ruko_dangdeur' ||
    workplaceId === 'koridor_braga';
  const isLapakNiaga =
    workplaceId === 'pasar' || workplaceId === 'kios_oleh_oleh_nagreg';
  const isProduksi = isProduksiWorkplace(workplaceId);
  const isGuru = isGuruWorkplace(workplaceId);
  const isRuteArmada = isRuteArmadaWorkplace(workplaceId);
  const isPolisi = isPolisiWorkplace(workplaceId);
  const isProperti = isPropertiWorkplace(workplaceId);
  const isBraga = workplaceId === 'koridor_braga';

  const kasirTokoState = useMemo(() => {
    if (!visible || !isKasirToko) return null;
    return normalizeMinimarketStationStates(workplace?.stationStates?.[workplaceId]);
  }, [isKasirToko, visible, workplace?.stationStates, workplaceId]);

  const lapakState = useMemo(() => {
    if (!visible || !isLapakNiaga) return null;
    return normalizeLapakStationStates(workplace?.stationStates?.[workplaceId]);
  }, [isLapakNiaga, visible, workplace?.stationStates, workplaceId]);

  const produksiState = useMemo(() => {
    if (!visible || !isProduksi) return null;
    return normalizeProduksiStationStates(workplace?.stationStates?.[workplaceId], workplaceId);
  }, [isProduksi, visible, workplace?.stationStates, workplaceId]);

  const guruState = useMemo(() => {
    if (!visible || !isGuru) return null;
    const rankIdx = Number(activeSession?.state?.rankIndex ?? 0);
    return normalizeGuruStationStates(
      workplace?.stationStates?.[workplaceId],
      workplaceId,
      workplace?.seed ?? 101,
      rankIdx
    );
  }, [activeSession?.state?.rankIndex, isGuru, visible, workplace?.seed, workplace?.stationStates, workplaceId]);

  const ruteState = useMemo(() => {
    if (!visible || !isRuteArmada) return null;
    return normalizeRuteStationStates(workplace?.stationStates?.[workplaceId], workplaceId);
  }, [isRuteArmada, visible, workplace?.stationStates, workplaceId]);

  const ruteBatch = useMemo(() => {
    if (!visible || !isRuteArmada) return null;
    return normalizeRuteBatch(activeSession?.state?.ruteBatch);
  }, [activeSession?.state?.ruteBatch, isRuteArmada, visible]);

  const polisiState = useMemo(() => {
    if (!visible || !isPolisi) return null;
    return normalizePolisiStationStates(workplace?.stationStates?.[workplaceId]);
  }, [isPolisi, visible, workplace?.stationStates, workplaceId]);

  const polisiGearEquipped = Boolean(activeSession?.state?.gearEquipped);

  const propertiTour = useMemo(() => {
    if (!visible || workplaceId !== 'kantor_agen') return null;
    return normalizePropertiTour(activeSession?.state?.propertiTour);
  }, [activeSession?.state?.propertiTour, visible, workplaceId]);

  const gedungSateArchive = useMemo(() => {
    if (!visible || workplaceId !== 'gedung_sate') return null;
    return normalizeGedungSateArchive(activeSession?.state?.gedungSateArchive);
  }, [activeSession?.state?.gedungSateArchive, visible, workplaceId]);

  const lapakVariant = useMemo(
    () => (visible && isLapakNiaga ? getLapakWorkplaceVariant(workplaceId) : null),
    [isLapakNiaga, visible, workplaceId]
  );

  const effectiveHighlightId = useMemo(() => {
    if (highlightStationId) return highlightStationId;
    if (!activeSession || activeSession.status !== 'working') return 'clock_board';
    if (kasirTokoState?.spillIncident.active) return 'insiden_tumpahan';
    if (lapakState?.priceSurgeActive) return 'papan_harga_cabai';
    if (produksiState) {
      const brokenEntry = Object.entries(produksiState.machines).find(
        ([, m]) => m.status === 'overheat' || m.status === 'jammed'
      );
      if (brokenEntry) return brokenEntry[0];
      if (produksiState.rawMaterialMoldyActive) {
        return workplaceId === 'bengkel_nagreg' ? 'rak_perkakas' : 'rak_bahan_pabrik';
      }
      const hasReady = Object.values(produksiState.machines).some((m) => m.status === 'output_ready');
      if (hasReady) {
        return workplaceId === 'bengkel_nagreg' ? 'meja_montir' : 'konveyor_qc';
      }
    }
    if (guruState) {
      if (guruState.chalkEmpty) return 'meja_guru';
      if (guruState.boardDirty) return 'papan_tulis';
      if (!guruState.boardWritten) return 'papan_tulis';
      const urgentDesk = Object.values(guruState.desks).find(
        (d) =>
          d.attendance === 'hadir' &&
          (d.status === 'chatting' || d.status === 'raising_hand' || d.status === 'sleepy')
      );
      if (urgentDesk) return urgentDesk.deskId;
      if (guruState.desksAssistedInCycle >= 2) return 'meja_guru';
    }
    if (isRuteArmada) {
      if (!ruteBatch) {
        return (activeSession.codCash || 0) > 0 ? 'clock_board' : 'loading_bay';
      }
      if (ruteBatch.stops.some((s) => s.status === 'needs_return')) {
        return 'loading_bay';
      }
      if (!ruteBatch.stops.some((s) => s.status === 'pending')) {
        return (activeSession.codCash || 0) > 0 ? 'clock_board' : 'loading_bay';
      }
      return null;
    }
    if (isPolisi) {
      if (!polisiGearEquipped) return 'lemari_berkas';
      if (polisiState?.cellInspectionNeeded) return 'sel_tahanan';
      return 'meja_penyidik';
    }
    if (isProperti) {
      if (workplaceId === 'kantor_agen') {
        if (!propertiTour) return 'rak_arsip_1';
        if (propertiTour.readyToClose) return 'meja_konsultasi';
        return null;
      }
      if (!gedungSateArchive?.pickedFromRack) return 'rak_arsip_1';
      return 'meja_konsultasi';
    }
    return null;
  }, [
    activeSession,
    gedungSateArchive?.pickedFromRack,
    guruState,
    highlightStationId,
    isPolisi,
    isProperti,
    isRuteArmada,
    kasirTokoState?.spillIncident.active,
    lapakState?.priceSurgeActive,
    polisiGearEquipped,
    polisiState?.cellInspectionNeeded,
    produksiState,
    propertiTour,
    ruteBatch,
    workplaceId,
  ]);

  const statusLedColor = !activeSession
    ? '#F59E0B'
    : activeSession.status === 'awaiting_claim'
      ? '#38BDF8'
      : activeSession.mode === 'break'
        ? '#60A5FA'
        : '#22C55E';

  useFrame(({ clock }) => {
    if (!ringRef.current) return;
    const pulse = 1 + Math.sin(clock.elapsedTime * 3.4) * 0.06;
    ringRef.current.scale.set(pulse, pulse, 1);
  });

  if (!visible || stations.length === 0) return null;

  const clockStation = stations.find((s) => s.role === 'clock_board');
  const spillCoord = isBraga ? { x: 0.4, z: -1.3 } : { x: 2.1, z: 0.55 };
  const priceBoardCoord = lapakVariant?.stations.papan_harga_cabai ?? { x: 1.2, z: -2.25 };

  const highlightedStation =
    stations.find((s) => s.id === effectiveHighlightId) ??
    (effectiveHighlightId === 'insiden_tumpahan'
      ? {
          id: 'insiden_tumpahan',
          x: spillCoord.x,
          z: spillCoord.z,
          accentColor: '#38BDF8',
        }
      : effectiveHighlightId === 'papan_harga_cabai'
        ? {
            id: 'papan_harga_cabai',
            x: priceBoardCoord.x,
            z: priceBoardCoord.z,
            accentColor: '#F59E0B',
          }
        : null);

  const hasCustomerAtCounter = Boolean(
    queueSnapshot?.queueNpcs.some((n) => n.status === 'at_counter' || n.status === 'being_served')
  );

  const usesMinimarketWallBoard =
    workplaceId === 'minimarket' ||
    workplaceId === 'ruko_dangdeur' ||
    workplaceId === 'kios_oleh_oleh_nagreg';
  const usesSmallShopWallBoard = workplaceId === 'koridor_braga';

  const lapakUtamaStation = stations.find((s) => s.id === 'timbangan_lapak');
  const lapakGrosirStation = stations.find((s) => s.id === 'lapak_grosir');
  const gudangPetiStation = stations.find((s) => s.id === 'gudang_peti');

  return (
    <group>
      {/* Indikator status absen kecil di papan absen */}
      {clockStation && (
        <group
          position={[
            usesMinimarketWallBoard
              ? -5.18
              : usesSmallShopWallBoard
                ? -4.02
                : clockStation.x,
            0.02,
            clockStation.z,
          ]}
          rotation={[0, usesMinimarketWallBoard || usesSmallShopWallBoard ? Math.PI / 2 : 0, 0]}
        >
          <mesh position={[0, 1.48, 0]} material={BOARD_FRAME_MAT}>
            <boxGeometry args={[0.56, 0.36, 0.05]} />
          </mesh>
          <mesh position={[0, 1.47, 0.028]} material={BOARD_FACE_MAT}>
            <boxGeometry args={[0.48, 0.26, 0.01]} />
          </mesh>
          <mesh position={[0, 1.6, 0.032]} material={BOARD_HEADER_MAT}>
            <boxGeometry args={[0.48, 0.06, 0.012]} />
          </mesh>
          <mesh position={[0.18, 1.6, 0.04]}>
            <sphereGeometry args={[0.026, 8, 6]} />
            <meshStandardMaterial
              color={statusLedColor}
              emissive={statusLedColor}
              emissiveIntensity={1.4}
            />
          </mesh>
        </group>
      )}

      {/* Properti dinamis keluarga kasir_toko: Minimarket & Ruko Dangdeur (layout 11m x 9m) */}
      {kasirTokoState && !isBraga && (
        <group>
          {Array.from({ length: Math.min(6, kasirTokoState.racks.lorong_rak_1) }).map((_, i) => (
            <mesh
              key={`r1_${i}`}
              position={[-2.6 + (i % 3) * 0.78, i < 3 ? 0.96 : 1.42, -0.42]}
              material={STOCK_BOX_MATS[i % STOCK_BOX_MATS.length]}
              castShadow
            >
              <boxGeometry args={[0.32, 0.2, 0.24]} />
            </mesh>
          ))}
          {kasirTokoState.racks.lorong_rak_1 <= 1 && (
            <mesh position={[-1.8, 1.84, -0.6]}>
              <boxGeometry args={[1.2, 0.06, 0.08]} />
              <meshStandardMaterial color="#F59E0B" emissive="#F59E0B" emissiveIntensity={1.1} />
            </mesh>
          )}

          {Array.from({ length: Math.min(6, kasirTokoState.racks.lorong_rak_2) }).map((_, i) => (
            <mesh
              key={`r2_${i}`}
              position={[1.22 + (i % 3) * 0.78, i < 3 ? 0.96 : 1.42, -0.42]}
              material={STOCK_BOX_MATS[(i + 1) % STOCK_BOX_MATS.length]}
              castShadow
            >
              <boxGeometry args={[0.32, 0.2, 0.24]} />
            </mesh>
          ))}
          {kasirTokoState.racks.lorong_rak_2 <= 1 && (
            <mesh position={[2.0, 1.84, -0.6]}>
              <boxGeometry args={[1.2, 0.06, 0.08]} />
              <meshStandardMaterial color="#F59E0B" emissive="#F59E0B" emissiveIntensity={1.1} />
            </mesh>
          )}

          {Array.from({ length: Math.min(6, kasirTokoState.racks.rak_pendingin) }).map((_, i) => (
            <mesh
              key={`rp_${i}`}
              position={[-3.75 + i * 1.45, 1.05, -3.48]}
              material={BOTTLE_MAT}
            >
              <cylinderGeometry args={[0.07, 0.07, 0.24, 7]} />
            </mesh>
          ))}

          {hasCustomerAtCounter && (
            <group position={[-2.15, 1.04, 2.05]}>
              <mesh position={[0, 0.08, 0]} material={STOCK_BOX_MATS[0]}>
                <boxGeometry args={[0.18, 0.14, 0.14]} />
              </mesh>
              <mesh position={[0.24, 0.1, -0.05]} material={BOTTLE_MAT}>
                <cylinderGeometry args={[0.05, 0.05, 0.2, 7]} />
              </mesh>
              <mesh position={[-0.2, 0.07, 0.06]} material={STOCK_BOX_MATS[2]}>
                <boxGeometry args={[0.16, 0.12, 0.14]} />
              </mesh>
            </group>
          )}

          <group position={[-1.28, 1.02, 2.08]}>
            <mesh material={BIN_BODY_MAT}>
              <boxGeometry args={[0.34, 0.14, 0.28]} />
            </mesh>
            {kasirTokoState.returnBasketCount > 0 && (
              <mesh position={[0, 0.1, 0]} material={RETURN_ITEM_MAT}>
                <boxGeometry args={[0.22, 0.12, 0.18]} />
              </mesh>
            )}
          </group>

          <group position={[-4.85, 0.02, -0.7]}>
            <mesh position={[0, 0.28, 0]} material={BIN_BODY_MAT} castShadow>
              <cylinderGeometry args={[0.22, 0.18, 0.56, 8]} />
            </mesh>
            {kasirTokoState.returnBasketCount > 0 && (
              <mesh position={[0, 0.59, 0]}>
                <sphereGeometry args={[0.06, 8, 6]} />
                <meshStandardMaterial color="#EF4444" emissive="#EF4444" emissiveIntensity={1.1} />
              </mesh>
            )}
          </group>

          {kasirTokoState.spillIncident.active && (
            <group position={[2.1, 0.025, 0.55]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} material={PUDDLE_MAT}>
                <circleGeometry args={[0.42, 14]} />
              </mesh>
              <mesh position={[0.18, 0.06, -0.1]} rotation={[0.4, 0.2, Math.PI / 2]} material={BOTTLE_MAT}>
                <cylinderGeometry args={[0.05, 0.05, 0.22, 7]} />
              </mesh>
            </group>
          )}
        </group>
      )}

      {/* Properti dinamis Kafe & Barista Braga (layout toko_kecil 8.5m x 7.5m) */}
      {kasirTokoState && isBraga && (
        <group>
          {Array.from({ length: Math.min(6, kasirTokoState.racks.lorong_rak_1) }).map((_, i) => (
            <mesh
              key={`br1_${i}`}
              position={[1.55 + (i % 3) * 0.34, i < 3 ? 0.94 : 1.24, 0.7]}
              material={STOCK_BOX_MATS[(i + 2) % STOCK_BOX_MATS.length]}
              castShadow
            >
              <boxGeometry args={[0.24, 0.15, 0.22]} />
            </mesh>
          ))}
          {kasirTokoState.racks.lorong_rak_1 <= 1 && (
            <mesh position={[1.8, 1.56, 0.7]}>
              <boxGeometry args={[0.9, 0.05, 0.08]} />
              <meshStandardMaterial color="#F59E0B" emissive="#F59E0B" emissiveIntensity={1.1} />
            </mesh>
          )}

          {Array.from({ length: Math.min(6, kasirTokoState.racks.lorong_rak_2) }).map((_, i) => (
            <mesh
              key={`br2_${i}`}
              position={[1.55 + (i % 3) * 0.34, i < 3 ? 0.94 : 1.24, -1.1]}
              material={COFFEE_CUP_MAT}
              castShadow
            >
              <cylinderGeometry args={[0.08, 0.07, 0.2, 8]} />
            </mesh>
          ))}
          {kasirTokoState.racks.lorong_rak_2 <= 1 && (
            <mesh position={[1.8, 1.56, -1.1]}>
              <boxGeometry args={[0.9, 0.05, 0.08]} />
              <meshStandardMaterial color="#F59E0B" emissive="#F59E0B" emissiveIntensity={1.1} />
            </mesh>
          )}

          {Array.from({ length: Math.min(6, kasirTokoState.racks.rak_pendingin) }).map((_, i) => (
            <mesh
              key={`brp_${i}`}
              position={[2.75 + (i % 3) * 0.26, i < 3 ? 0.95 : 1.28, -2.2]}
              material={BOTTLE_MAT}
            >
              <cylinderGeometry args={[0.06, 0.06, 0.22, 7]} />
            </mesh>
          ))}

          {hasCustomerAtCounter && (
            <group position={[-1.5, 1.02, -1.1]}>
              <mesh position={[0, 0.09, 0]} material={COFFEE_CUP_MAT}>
                <cylinderGeometry args={[0.06, 0.05, 0.16, 8]} />
              </mesh>
              <mesh position={[0.2, 0.06, 0.04]} material={STOCK_BOX_MATS[2]}>
                <boxGeometry args={[0.18, 0.1, 0.14]} />
              </mesh>
            </group>
          )}

          <group position={[-2.35, 1.0, -1.12]}>
            <mesh material={BIN_BODY_MAT}>
              <boxGeometry args={[0.28, 0.12, 0.24]} />
            </mesh>
            {kasirTokoState.returnBasketCount > 0 && (
              <mesh position={[0, 0.09, 0]} material={RETURN_ITEM_MAT}>
                <boxGeometry args={[0.18, 0.1, 0.16]} />
              </mesh>
            )}
          </group>

          <group position={[-3.45, 0.02, -0.7]}>
            <mesh position={[0, 0.24, 0]} material={BIN_BODY_MAT} castShadow>
              <cylinderGeometry args={[0.18, 0.15, 0.48, 8]} />
            </mesh>
            {kasirTokoState.returnBasketCount > 0 && (
              <mesh position={[0, 0.52, 0]}>
                <sphereGeometry args={[0.055, 8, 6]} />
                <meshStandardMaterial color="#EF4444" emissive="#EF4444" emissiveIntensity={1.1} />
              </mesh>
            )}
          </group>

          {kasirTokoState.spillIncident.active && (
            <group position={[0.4, 0.025, -1.3]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} material={COFFEE_PUDDLE_MAT}>
                <circleGeometry args={[0.38, 14]} />
              </mesh>
              <mesh position={[0.15, 0.05, -0.06]} rotation={[0.3, 0.1, Math.PI / 2]} material={COFFEE_CUP_MAT}>
                <cylinderGeometry args={[0.05, 0.045, 0.16, 8]} />
              </mesh>
            </group>
          )}
        </group>
      )}

      {/* Properti dinamis keluarga lapak_niaga: Pasar Baru & Kios Oleh-Oleh Nagreg */}
      {lapakState && lapakUtamaStation && lapakGrosirStation && gudangPetiStation && (
        <group>
          {/* Peti komoditas dinamis di Lapak Utama (timbangan_lapak) */}
          {Array.from({ length: Math.min(6, lapakState.stalls.lapak_utama) }).map((_, i) => (
            <group
              key={`lu_${i}`}
              position={[
                lapakUtamaStation.x - 0.55 + (i % 3) * 0.45,
                i < 3 ? 0.88 : 1.12,
                lapakUtamaStation.z,
              ]}
            >
              <mesh material={PRODUCE_CRATE_MAT} castShadow>
                <boxGeometry args={[0.34, 0.18, 0.28]} />
              </mesh>
              <mesh
                position={[0, 0.11, 0]}
                material={i % 2 === 0 ? PRODUCE_GREEN_MAT : PRODUCE_RED_MAT}
              >
                <boxGeometry args={[0.26, 0.07, 0.2]} />
              </mesh>
            </group>
          ))}
          {lapakState.stalls.lapak_utama <= 1 && (
            <mesh position={[lapakUtamaStation.x, 1.52, lapakUtamaStation.z]}>
              <boxGeometry args={[1.1, 0.06, 0.08]} />
              <meshStandardMaterial color="#F59E0B" emissive="#F59E0B" emissiveIntensity={1.1} />
            </mesh>
          )}

          {/* Peti grosir/oleh-oleh dinamis di Lapak Grosir */}
          {Array.from({ length: Math.min(6, lapakState.stalls.lapak_grosir) }).map((_, i) => (
            <group
              key={`lg_${i}`}
              position={[
                lapakGrosirStation.x - 0.5 + (i % 3) * 0.45,
                i < 3 ? 0.88 : 1.12,
                lapakGrosirStation.z,
              ]}
            >
              <mesh material={PRODUCE_CRATE_MAT} castShadow>
                <boxGeometry args={[0.34, 0.18, 0.28]} />
              </mesh>
              <mesh position={[0, 0.11, 0]} material={STOCK_BOX_MATS[i % STOCK_BOX_MATS.length]}>
                <boxGeometry args={[0.24, 0.08, 0.2]} />
              </mesh>
            </group>
          ))}
          {lapakState.stalls.lapak_grosir <= 1 && (
            <mesh position={[lapakGrosirStation.x, 1.52, lapakGrosirStation.z]}>
              <boxGeometry args={[1.1, 0.06, 0.08]} />
              <meshStandardMaterial color="#F59E0B" emissive="#F59E0B" emissiveIntensity={1.1} />
            </mesh>
          )}

          {/* Timbangan & keranjang pembeli di konter saat ada pembeli */}
          {hasCustomerAtCounter && (
            <group position={[lapakUtamaStation.x + 0.3, 1.0, lapakUtamaStation.z + 0.18]}>
              <mesh position={[0, 0.08, 0]} material={PRODUCE_GREEN_MAT}>
                <boxGeometry args={[0.22, 0.14, 0.18]} />
              </mesh>
              <mesh position={[0.24, 0.07, -0.04]} material={PRODUCE_RED_MAT}>
                <boxGeometry args={[0.16, 0.12, 0.14]} />
              </mesh>
            </group>
          )}

          {/* Bak limbah sortir busuk di dekat gudang peti */}
          <group position={[gudangPetiStation.x - 0.55, 0.02, gudangPetiStation.z - 0.65]}>
            <mesh position={[0, 0.28, 0]} material={BIN_BODY_MAT} castShadow>
              <cylinderGeometry args={[0.24, 0.19, 0.56, 8]} />
            </mesh>
            {lapakState.wasteBasketCount > 0 && (
              <mesh position={[0, 0.59, 0]}>
                <sphereGeometry args={[0.07, 8, 6]} />
                <meshStandardMaterial color="#EF4444" emissive="#EF4444" emissiveIntensity={1.15} />
              </mesh>
            )}
          </group>

          {/* Papan harga kapur / promo menyala saat insiden harga cabai / promo liburan aktif */}
          {lapakState.priceSurgeActive && (
            <group position={[priceBoardCoord.x, 0.02, priceBoardCoord.z]}>
              <mesh position={[0, 1.05, 0]} material={BOARD_FRAME_MAT}>
                <boxGeometry args={[0.52, 0.42, 0.06]} />
              </mesh>
              <mesh position={[0, 1.05, 0.036]}>
                <boxGeometry args={[0.44, 0.34, 0.015]} />
                <meshStandardMaterial color="#F59E0B" emissive="#F59E0B" emissiveIntensity={1.15} />
              </mesh>
            </group>
          )}
        </group>
      )}

      {/* Properti dinamis keluarga produksi_teknis: Pabrik Tekstil & Gudang Ekspedisi */}
      {produksiState && workplaceId !== 'bengkel_nagreg' && (
        <group>
          {(['mesin_press_1', 'mesin_press_2'] as const).map((mId) => {
            const mState = produksiState.machines[mId];
            if (!mState) return null;
            const mx = mId === 'mesin_press_1' ? -4.6 : 1.2;
            const mz = -3.7;
            const statusColor = (st: ProduksiMachineStatus) =>
              st === 'overheat'
                ? '#EF4444'
                : st === 'jammed'
                  ? '#F59E0B'
                  : st === 'output_ready'
                    ? '#22C55E'
                    : '#64748B';
            const beaconCol = statusColor(mState.status);
            return (
              <group key={mId} position={[mx, 0.02, mz]}>
                <mesh position={[0, 2.48, 0.2]}>
                  <sphereGeometry args={[0.11, 10, 8]} />
                  <meshStandardMaterial
                    color={beaconCol}
                    emissive={beaconCol}
                    emissiveIntensity={mState.status === 'idle' ? 0.3 : 1.5}
                  />
                </mesh>
                {mState.status !== 'idle' && (
                  <mesh position={[0, 1.22, 0.96]} rotation={[0, 0, Math.PI / 2]} castShadow>
                    <cylinderGeometry args={[0.16, 0.16, 0.52, 10]} />
                    <meshStandardMaterial
                      color={mState.status === 'overheat' ? '#F87171' : '#38BDF8'}
                      roughness={0.55}
                    />
                  </mesh>
                )}
              </group>
            );
          })}

          {/* Gulungan/palet berjalan di atas konveyor & tumpukan ekspor/reject */}
          {Array.from({ length: Math.min(4, produksiState.conveyorQueueCount) }).map((_, i) => (
            <mesh
              key={`conv_item_${i}`}
              position={[-2.6 + i * 1.15, 1.18, -1.0]}
              rotation={[0, 0, Math.PI / 2]}
              castShadow
            >
              <cylinderGeometry args={[0.14, 0.14, 0.44, 10]} />
              <meshStandardMaterial color={i % 2 === 0 ? '#0EA5E9' : '#EAB308'} roughness={0.6} />
            </mesh>
          ))}

          {Array.from({ length: Math.min(6, produksiState.exportPalletCount) }).map((_, i) => (
            <mesh
              key={`exp_${i}`}
              position={[2.45 + (i % 2) * 0.42, 0.22 + Math.floor(i / 2) * 0.24, -0.45]}
              material={STOCK_BOX_MATS[(i + 1) % STOCK_BOX_MATS.length]}
              castShadow
            >
              <boxGeometry args={[0.36, 0.2, 0.36]} />
            </mesh>
          ))}

          <group position={[2.45, 0.02, 0.55]}>
            <mesh position={[0, 0.26, 0]} material={BIN_BODY_MAT} castShadow>
              <boxGeometry args={[0.52, 0.5, 0.46]} />
            </mesh>
            {produksiState.rejectBinCount > 0 && (
              <mesh position={[0, 0.54, 0]} material={RETURN_ITEM_MAT}>
                <boxGeometry args={[0.34, 0.16, 0.28]} />
              </mesh>
            )}
          </group>

          {produksiState.rawMaterialMoldyActive && (
            <mesh position={[5.5, 1.72, 2.1]}>
              <sphereGeometry args={[0.12, 10, 8]} />
              <meshStandardMaterial color="#EF4444" emissive="#EF4444" emissiveIntensity={1.5} />
            </mesh>
          )}
        </group>
      )}

      {/* Properti dinamis Bengkel Touring Nagreg */}
      {produksiState && workplaceId === 'bengkel_nagreg' && (
        <group>
          {(() => {
            const bay = produksiState.machines.area_servis;
            if (!bay) return null;
            const col =
              bay.status === 'overheat'
                ? '#EF4444'
                : bay.status === 'jammed'
                  ? '#F59E0B'
                  : bay.status === 'output_ready'
                    ? '#22C55E'
                    : '#64748B';
            return (
              <group position={[-2.8, 0.02, -0.5]}>
                <mesh position={[0, 1.95, 0]}>
                  <sphereGeometry args={[0.12, 10, 8]} />
                  <meshStandardMaterial
                    color={col}
                    emissive={col}
                    emissiveIntensity={bay.status === 'idle' ? 0.3 : 1.5}
                  />
                </mesh>
                {bay.status !== 'idle' && (
                  <mesh position={[0.4, 0.52, 0.2]} material={STOCK_BOX_MATS[2]} castShadow>
                    <boxGeometry args={[0.42, 0.36, 0.65]} />
                  </mesh>
                )}
              </group>
            );
          })()}

          {produksiState.rawMaterialMoldyActive && (
            <mesh position={[-5.3, 2.18, -3.6]}>
              <sphereGeometry args={[0.11, 10, 8]} />
              <meshStandardMaterial color="#EF4444" emissive="#EF4444" emissiveIntensity={1.5} />
            </mesh>
          )}

          {produksiState.exportPalletCount > 0 && (
            <group position={[2.25, 1.04, -2.9]}>
              {Array.from({ length: Math.min(4, produksiState.exportPalletCount) }).map((_, i) => (
                <mesh key={`bkl_done_${i}`} position={[0, i * 0.05, 0]} material={STOCK_BOX_MATS[1]}>
                  <boxGeometry args={[0.26, 0.035, 0.2]} />
                </mesh>
              ))}
            </group>
          )}
        </group>
      )}

      {/* Properti dinamis guru_kelas: Papan Tulis, Kapur, Tumpukan LKS & Indikator Bangku Murid */}
      {guruState && (
        <group>
          {/* Tulisan / coretan papan tulis */}
          {guruState.boardWritten && (
            <group position={[0, 1.72, -3.96]}>
              <mesh position={[0, 0.28, 0]}>
                <boxGeometry args={[2.8, 0.07, 0.02]} />
                <meshStandardMaterial color="#FEF08A" emissive="#FDE047" emissiveIntensity={0.45} />
              </mesh>
              <mesh position={[-0.35, 0.04, 0]}>
                <boxGeometry args={[2.2, 0.05, 0.02]} />
                <meshStandardMaterial color="#F8FAFC" />
              </mesh>
              <mesh position={[-0.2, -0.18, 0]}>
                <boxGeometry args={[2.45, 0.05, 0.02]} />
                <meshStandardMaterial color="#BAE6FD" />
              </mesh>
            </group>
          )}
          {guruState.boardDirty && (
            <group position={[0, 1.68, -3.95]}>
              <mesh position={[-0.8, 0.15, 0]} rotation={[0, 0, 0.18]}>
                <boxGeometry args={[1.6, 0.06, 0.02]} />
                <meshStandardMaterial color="#94A3B8" />
              </mesh>
              <mesh position={[0.7, -0.12, 0]} rotation={[0, 0, -0.15]}>
                <boxGeometry args={[1.5, 0.06, 0.02]} />
                <meshStandardMaterial color="#CBD5E1" />
              </mesh>
            </group>
          )}

          {/* Kotak kapur & tumpukan buku LKS di Meja Guru */}
          <group position={[1.8, 0.87, -2.7]}>
            <mesh position={[-0.55, 0.06, 0.2]}>
              <boxGeometry args={[0.16, 0.09, 0.12]} />
              <meshStandardMaterial
                color={guruState.chalkEmpty ? '#EF4444' : '#F8FAFC'}
                emissive={guruState.chalkEmpty ? '#EF4444' : '#000000'}
                emissiveIntensity={guruState.chalkEmpty ? 1.2 : 0}
              />
            </mesh>
            {Array.from({ length: Math.min(5, guruState.booksCollectedCount) }).map((_, i) => (
              <mesh key={`lks_bk_${i}`} position={[0.35, 0.03 + i * 0.04, 0.1]} material={STOCK_BOX_MATS[i % STOCK_BOX_MATS.length]}>
                <boxGeometry args={[0.26, 0.032, 0.2]} />
              </mesh>
            ))}
          </group>

          {/* Indikator di atas meja murid */}
          {(Object.entries({
            meja_murid_1: { x: -2.2, z: -0.5 },
            meja_murid_2: { x: 0.2, z: -0.5 },
            meja_murid_3: { x: 2.6, z: -0.5 },
            meja_murid_4: { x: 0.2, z: 1.3 },
            meja_murid_5: { x: 2.6, z: 1.3 },
          }) as Array<[GuruDeskId, { x: number; z: number }]>).map(([deskId, dPos]) => {
            const desk = guruState.desks[deskId];
            if (!desk || desk.attendance === 'izin') return null;
            const alertColor =
              desk.status === 'raising_hand'
                ? '#F59E0B'
                : desk.status === 'sleepy'
                  ? '#38BDF8'
                  : desk.status === 'chatting'
                    ? '#EF4444'
                    : desk.status === 'ready_to_collect'
                      ? '#22C55E'
                      : null;
            return (
              <group key={deskId} position={[dPos.x, 0.78, dPos.z]}>
                <mesh position={[0, 0.04, 0]} material={BOARD_FACE_MAT}>
                  <boxGeometry args={[0.28, 0.03, 0.22]} />
                </mesh>
                {alertColor && (
                  <mesh position={[0, 0.92, 0]}>
                    <sphereGeometry args={[0.09, 10, 8]} />
                    <meshStandardMaterial color={alertColor} emissive={alertColor} emissiveIntensity={1.3} />
                  </mesh>
                )}
              </group>
            );
          })}
        </group>
      )}

      {/* Properti dinamis eksterior keluarga rute_armada (Pos Kurir, CikOjek, Terminal Angkot, Pasar Grosir) */}
      {isRuteArmada && ruteState && (() => {
        const baySt = stations.find((s) => s.id === 'loading_bay');
        if (!baySt) return null;
        const poolCount = Math.min(6, Math.max(2, ruteState.availablePoolCount));
        const hasPending = Boolean(ruteBatch && ruteBatch.stops.some((s) => s.status === 'pending'));
        const hasReturn = Boolean(ruteBatch && ruteBatch.stops.some((s) => s.status === 'needs_return'));
        const beaconCol = hasReturn ? '#F43F5E' : hasPending ? '#38BDF8' : '#22C55E';
        return (
          <group position={[baySt.x, 0.02, baySt.z]}>
            <mesh position={[0, 0.08, 0]} material={BOARD_FRAME_MAT} castShadow>
              <boxGeometry args={[1.25, 0.16, 0.95]} />
            </mesh>
            {Array.from({ length: poolCount }).map((_, i) => (
              <mesh
                key={`rute_bay_pkg_${i}`}
                position={[
                  -0.32 + (i % 3) * 0.32,
                  0.28 + Math.floor(i / 3) * 0.24,
                  i % 2 === 0 ? -0.14 : 0.16,
                ]}
                material={
                  workplaceId === 'pasar_grosir'
                    ? PRODUCE_CRATE_MAT
                    : STOCK_BOX_MATS[i % STOCK_BOX_MATS.length]
                }
                castShadow
              >
                <boxGeometry args={[0.26, 0.2, 0.24]} />
              </mesh>
            ))}
            <mesh position={[0.52, 0.95, 0]}>
              <cylinderGeometry args={[0.04, 0.04, 0.85, 8]} />
              <meshStandardMaterial color="#334155" roughness={0.6} />
            </mesh>
            <mesh position={[0.52, 1.42, 0]}>
              <sphereGeometry args={[0.1, 10, 8]} />
              <meshStandardMaterial color={beaconCol} emissive={beaconCol} emissiveIntensity={1.4} />
            </mesh>
          </group>
        );
      })()}

      {/* Properti dinamis Polsek: Perlengkapan Radar/HT, Berkas SPKT, & Beacon Sel Tahanan */}
      {isPolisi && polisiState && (
        <group>
          <group position={[-4.1, 1.02, -2.8]}>
            <mesh position={[0, 0.08, 0]} castShadow>
              <boxGeometry args={[0.38, 0.14, 0.28]} />
              <meshStandardMaterial color="#1E293B" roughness={0.6} />
            </mesh>
            {!polisiGearEquipped && (
              <mesh position={[0, 0.36, 0]}>
                <sphereGeometry args={[0.1, 10, 8]} />
                <meshStandardMaterial color="#22C55E" emissive="#22C55E" emissiveIntensity={1.35} />
              </mesh>
            )}
          </group>
          <group position={[-2.3, 0.84, 0.85]}>
            <mesh position={[0, 0.04, 0]} material={BOARD_FACE_MAT}>
              <boxGeometry args={[0.34, 0.04, 0.24]} />
            </mesh>
            <mesh position={[0.24, 0.05, 0.04]}>
              <boxGeometry args={[0.16, 0.05, 0.22]} />
              <meshStandardMaterial color="#2E7AC4" roughness={0.55} />
            </mesh>
          </group>
          <group position={[3.6, 0.02, 0.25]}>
            <mesh position={[0, 1.55, 0]}>
              <sphereGeometry args={[0.11, 10, 8]} />
              <meshStandardMaterial
                color={polisiState.cellInspectionNeeded ? '#EF4444' : '#22C55E'}
                emissive={polisiState.cellInspectionNeeded ? '#EF4444' : '#22C55E'}
                emissiveIntensity={polisiState.cellInspectionNeeded ? 1.55 : 0.75}
              />
            </mesh>
          </group>
        </group>
      )}

      {/* Properti dinamis Kantor Agen Properti & Gedung Sate */}
      {isProperti && (
        <group>
          <group position={[-3.6, 1.05, -2.6]}>
            {[0, 1, 2].map((i) => (
              <mesh key={`prop_rack_${i}`} position={[-0.22 + i * 0.22, 0.04, 0]} material={STOCK_BOX_MATS[i]}>
                <boxGeometry args={[0.16, 0.08, 0.24]} />
              </mesh>
            ))}
            {((workplaceId === 'kantor_agen' && !propertiTour) ||
              (workplaceId === 'gedung_sate' && !gedungSateArchive?.pickedFromRack)) && (
              <mesh position={[0, 0.34, 0]}>
                <sphereGeometry args={[0.1, 10, 8]} />
                <meshStandardMaterial color="#F2BC2E" emissive="#F2BC2E" emissiveIntensity={1.3} />
              </mesh>
            )}
          </group>
          <group position={[2.3, 0.84, -0.7]}>
            <mesh position={[0, 0.03, 0]} material={BOARD_FACE_MAT}>
              <boxGeometry args={[0.36, 0.04, 0.26]} />
            </mesh>
            {((workplaceId === 'kantor_agen' && propertiTour?.readyToClose) ||
              (workplaceId === 'gedung_sate' && gedungSateArchive?.pickedFromRack)) && (
              <mesh position={[0, 0.32, 0]}>
                <sphereGeometry args={[0.1, 10, 8]} />
                <meshStandardMaterial color="#22C55E" emissive="#22C55E" emissiveIntensity={1.4} />
              </mesh>
            )}
          </group>
        </group>
      )}

      {/* Cincin lantai penanda stasiun kerja aktif */}
      {hintsEnabled && highlightedStation && (
        <mesh
          ref={ringRef}
          position={[highlightedStation.x, 0.035, highlightedStation.z]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[0.46, 0.62, 24]} />
          <meshBasicMaterial
            color={highlightedStation.accentColor || '#F2BC2E'}
            transparent
            opacity={0.78}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
    </group>
  );
});

