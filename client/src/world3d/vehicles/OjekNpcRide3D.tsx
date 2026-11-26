import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { sampleOjekPoseAlongRoute } from '../../../../functions/src/helpers/ojek';
import { AvatarMesh } from '../../components/AvatarMesh';
import { FloatingTag } from '../../components/FloatingTag';
import { getTrafficConfig } from '../../firebase/vehicleConfigCache';
import type { CharacterDoc, GraphicsQuality, ZoneId } from '../../types/game';
import { CharacterLowPoly } from '../assets/CharacterLowPoly';
import { VehicleModelMesh } from './VehicleModelMesh';
import { getVehicleSeatAnchors } from './vehicleMaterials';

interface OjekNpcRide3DProps {
  character: CharacterDoc;
  zone: ZoneId;
  serverOffsetMs: number;
  quality: GraphicsQuality;
  isNight: boolean;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  vehicleHeadingRef?: React.MutableRefObject<number>;
  vehicleSpeedRef?: React.MutableRefObject<number>;
  onAutoCompleteOjek?: (rideId: string) => void;
  castShadow?: boolean;
}

/**
 * Merender 4 pangkalan ojek fisik beserta pengojek siaga, serta animasi ojek NPC
 * menjemput dan mengantar pemain ke tujuan sepanjang jaringan jalan deterministik.
 */
export const OjekNpcRide3D: React.FC<OjekNpcRide3DProps> = React.memo(({
  character,
  zone,
  serverOffsetMs,
  quality,
  isNight,
  playerPosRef,
  vehicleHeadingRef,
  vehicleSpeedRef,
  onAutoCompleteOjek,
  castShadow = true,
}) => {
  const trafficCfg = useMemo(() => getTrafficConfig(), []);
  const pangkalans = useMemo(() => trafficCfg.ojek?.pangkalans ?? [], [trafficCfg]);
  const activeRide = character.activeOjekRide ?? null;
  const motorAnchors = useMemo(() => getVehicleSeatAnchors('motor_ojek'), []);

  const rideGroupRef = useRef<THREE.Group>(null);
  const autoCompleteSentRef = useRef<Record<string, boolean>>({});

  useFrame(() => {
    if (zone !== 'cicalengka' || !activeRide) return;
    const nowMs = Date.now() + serverOffsetMs;

    if (activeRide.status === 'approaching') {
      const startMs = activeRide.requestedAtMs;
      const endMs = Math.max(startMs + 500, activeRide.driverArrivesAtMs);
      const t = Math.max(0, Math.min(1, (nowMs - startMs) / (endMs - startMs)));
      const pts =
        activeRide.approachWaypoints && activeRide.approachWaypoints.length > 0
          ? activeRide.approachWaypoints
          : [activeRide.pickup];
      const pose = sampleOjekPoseAlongRoute(pts, t);
      if (rideGroupRef.current) {
        rideGroupRef.current.position.set(pose.x, 0, pose.z);
        rideGroupRef.current.rotation.set(0, pose.rotY, 0);
      }
      return;
    }

    if (activeRide.status === 'riding') {
      const startMs = activeRide.boardedAtMs ?? activeRide.requestedAtMs;
      const arrivesAt = Number(activeRide.arrivesAtMs ?? startMs + 1000);
      const endMs = Math.max(startMs + 1000, arrivesAt);
      const t = Math.max(0, Math.min(1, (nowMs - startMs) / (endMs - startMs)));
      const pose = sampleOjekPoseAlongRoute(activeRide.waypoints, t);

      if (rideGroupRef.current) {
        rideGroupRef.current.position.set(pose.x, 0, pose.z);
        rideGroupRef.current.rotation.set(0, pose.rotY, 0);
      }
      playerPosRef.current.set(pose.x, 0.9, pose.z);
      if (vehicleHeadingRef) {
        vehicleHeadingRef.current = pose.rotY;
      }
      if (vehicleSpeedRef) {
        vehicleSpeedRef.current = t >= 0.99 ? 0 : trafficCfg.ojek?.rideSpeedMps ?? 13;
      }

      if (activeRide.arrivesAtMs != null && nowMs >= activeRide.arrivesAtMs && !autoCompleteSentRef.current[activeRide.rideId]) {
        autoCompleteSentRef.current[activeRide.rideId] = true;
        onAutoCompleteOjek?.(activeRide.rideId);
      }
    }
  });

  if (zone !== 'cicalengka') return null;

  return (
    <group>
      {/* 4 Titik Pangkalan Ojek di Cicalengka */}
      {pangkalans.map((p, idx) => (
        <group key={p.id} position={[p.spotX, 0, p.spotZ]}>
          {/* Kanopi/Tiang Pangkalan */}
          <mesh position={[-0.9, 1.25, -0.4]} castShadow={castShadow}>
            <cylinderGeometry args={[0.06, 0.07, 2.5, 8]} />
            <meshStandardMaterial color="#1E293B" roughness={0.6} />
          </mesh>
          <mesh position={[-0.9, 2.35, -0.4]}>
            <boxGeometry args={[1.15, 0.42, 0.14]} />
            <meshStandardMaterial color="#16A34A" roughness={0.4} />
          </mesh>
          <mesh position={[-0.9, 2.58, -0.4]}>
            <boxGeometry args={[1.2, 0.1, 0.16]} />
            <meshStandardMaterial color="#F2B84B" roughness={0.4} />
          </mesh>
          {/* Bangku tunggu pangkalan */}
          <mesh position={[-0.85, 0.25, 0.35]} castShadow={castShadow}>
            <boxGeometry args={[1.25, 0.46, 0.42]} />
            <meshStandardMaterial color="#78350F" roughness={0.85} />
          </mesh>
          {/* Motor ojek terparkir + pengojek standby */}
          <group position={[0.45, 0, 0]} rotation={[0, idx % 2 === 0 ? 0.2 : -0.35, 0]}>
            <VehicleModelMesh
              modelId="motor_ojek"
              color="#16A34A"
              quality={quality}
              isNight={isNight}
              headlightsOn={false}
              brakeOn={false}
              lod="simple"
              castShadow={false}
            />
            <group position={[0.58, 0, 0.05]} rotation={[0, -Math.PI / 2, 0]}>
              <CharacterLowPoly
                gender="laki-laki"
                skinColor="#D2996C"
                hairColor="#1F2937"
                shirtColor="#16A34A"
                pantsColor="#1E293B"
                outfitPreset="ojol"
                heldProp="helm_ojol"
                anim="idle"
                scale={0.95}
                castShadow={false}
              />
            </group>
          </group>
        </group>
      ))}

      {/* Motor Ojek NPC Aktif (Menjemput atau Mengantar Pemain) */}
      {activeRide && (activeRide.status === 'approaching' || activeRide.status === 'riding') && (
        <group
          ref={rideGroupRef}
          position={[activeRide.pickup.x, 0, activeRide.pickup.z]}
        >
          <VehicleModelMesh
            modelId={activeRide.motorModelId || 'motor_ojek'}
            color={activeRide.motorColor || '#16A34A'}
            quality={quality}
            isNight={isNight}
            headlightsOn={isNight}
            brakeOn={activeRide.status === 'approaching'}
            lod="full"
            castShadow={castShadow}
          />
          <group position={motorAnchors.driverOffset}>
            <CharacterLowPoly
              gender="laki-laki"
              skinColor="#D2996C"
              hairColor="#1F2937"
              shirtColor="#16A34A"
              pantsColor="#1E293B"
              outfitPreset="ojol"
              anim="driving"
              ridingHelmet
              scale={motorAnchors.seatScale}
              castShadow={castShadow}
            />
          </group>
          {activeRide.status === 'riding' && motorAnchors.passengerOffsets[0] && (
            <group position={motorAnchors.passengerOffsets[0]}>
              <AvatarMesh
                uid={character.uid}
                gender={character.gender}
                skinColor={character.skinColor}
                hairColor={character.hairColor}
                shirtColor={character.shirtColor}
                pantsColor={character.pantsColor}
                anim="passenger"
                ridingHelmet
                scale={motorAnchors.seatScale}
                castShadow={castShadow}
              />
            </group>
          )}
          <FloatingTag
            name={
              activeRide.status === 'riding'
                ? `${activeRide.driverName} → ${activeRide.destination.label}`
                : `${activeRide.driverName} (${activeRide.plateNumber})`
            }
            yOffset={2.15}
            isSelf={activeRide.status === 'riding'}
          />
        </group>
      )}
    </group>
  );
});
