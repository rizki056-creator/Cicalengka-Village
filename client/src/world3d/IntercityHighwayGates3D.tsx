import React, { useMemo } from 'react';
import { Text } from '@react-three/drei';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import intercityZonesJson from '../../../functions/src/config/intercityZones.json';
import type { GraphicsQuality, ZoneId } from '../types/game';
import { getLampMaterial, getPaletteMaterial } from './assets/paletteMaterials';

export interface HighwayGateVisualDef {
  id: string;
  direction: 'west' | 'east';
  fromZone: ZoneId;
  toZone: ZoneId;
  toLabel: string;
  roadLabel: string;
  archPos: { x: number; z: number };
  triggerCenter: { x: number; z: number };
  triggerRadius: number;
  spawnPos: { x: number; y: number; z: number; rotY: number };
}

interface IntercityHighwayGates3DProps {
  zone: ZoneId;
  isNight: boolean;
  quality: GraphicsQuality;
}

const ALL_ZONES_MAP = intercityZonesJson.zones as Record<
  string,
  { highwayGates?: HighwayGateVisualDef[] }
>;

export const IntercityHighwayGates3D: React.FC<IntercityHighwayGates3DProps> = React.memo(({
  zone,
  isNight,
  quality,
}) => {
  const shadows = quality !== 'low';
  const gates = useMemo(() => ALL_ZONES_MAP[zone]?.highwayGates ?? [], [zone]);

  const steelMat = getPaletteMaterial('rail_steel');
  const pillarMat = getPaletteMaterial('wall_cream');
  const trimGreenMat = getPaletteMaterial('trim_clinic_green');
  const darkMetalMat = getPaletteMaterial('vehicle_bumper_dark');
  const whiteMat = getPaletteMaterial('flag_white');
  const roadMat = getPaletteMaterial('road_asphalt');
  const lampMat = getLampMaterial(isNight);

  if (gates.length === 0) return null;

  return (
    <group>
      {gates.map((gate) => {
        const isWest = gate.direction === 'west';
        const roadExtX = isWest ? gate.archPos.x - 4 : gate.archPos.x + 4;
        const inwardFaceRotY = isWest ? Math.PI / 2 : -Math.PI / 2;

        return (
          <group key={gate.id}>
            {/* Ekstensi Aspal Halus Menembus Gerbang Batas Kota */}
            <mesh
              position={[roadExtX, 0.036, gate.archPos.z]}
              rotation={[-Math.PI / 2, 0, 0]}
              material={roadMat}
              receiveShadow
            >
              <planeGeometry args={[14, 10.2]} />
            </mesh>

            {/* Garis Zebra Batas Kota */}
            {[-3.4, -1.7, 0, 1.7, 3.4].map((dz, idx) => (
              <mesh
                key={idx}
                position={[gate.archPos.x, 0.052, gate.archPos.z + dz]}
                rotation={[-Math.PI / 2, 0, 0]}
                material={whiteMat}
              >
                <planeGeometry args={[0.9, 1.1]} />
              </mesh>
            ))}

            {/* Portal Gapura Jalan Antar-Kota (Pilar di pinggir jalan z ± 5.9 agar motor/mobil leluasa melintas) */}
            <group position={[gate.archPos.x, 0, gate.archPos.z]} rotation={[0, inwardFaceRotY, 0]}>
              <RigidBody type="fixed" colliders={false}>
                <CuboidCollider args={[0.55, 2.8, 0.55]} position={[-5.9, 2.8, 0]} />
                <CuboidCollider args={[0.55, 2.8, 0.55]} position={[5.9, 2.8, 0]} />
              </RigidBody>

              {/* Pilar Kiri & Kanan */}
              {[-5.9, 5.9].map((px, i) => (
                <group key={i} position={[px, 0, 0]}>
                  <mesh position={[0, 0.45, 0]} material={darkMetalMat} castShadow={shadows}>
                    <boxGeometry args={[1.1, 0.9, 1.1]} />
                  </mesh>
                  <mesh position={[0, 3.1, 0]} material={pillarMat} castShadow={shadows}>
                    <boxGeometry args={[0.75, 4.7, 0.75]} />
                  </mesh>
                  <mesh position={[0, 5.55, 0]} material={trimGreenMat}>
                    <boxGeometry args={[0.92, 0.32, 0.92]} />
                  </mesh>
                  {/* Lampu Suar Kuning di Puncak Pilar */}
                  <mesh position={[0, 5.9, 0]} material={lampMat}>
                    <sphereGeometry args={[0.26, 8, 8]} />
                  </mesh>
                </group>
              ))}

              {/* Rangka Baja Melintang di Atas Jalan (Y = 5.15m) */}
              <mesh position={[0, 5.15, 0]} material={steelMat} castShadow={shadows}>
                <boxGeometry args={[12.8, 0.52, 0.55]} />
              </mesh>

              {/* Papan Penunjuk Arah Hijau Jalan Nasional */}
              <mesh position={[0, 5.25, 0.34]} material={trimGreenMat} castShadow={shadows}>
                <boxGeometry args={[9.4, 1.65, 0.16]} />
              </mesh>
              <mesh position={[0, 5.25, 0.43]} material={whiteMat}>
                <boxGeometry args={[9.15, 1.45, 0.04]} />
              </mesh>
              <mesh position={[0, 5.25, 0.46]} material={trimGreenMat}>
                <boxGeometry args={[8.95, 1.28, 0.04]} />
              </mesh>

              {/* Teks Arah Tujuan Menghadap Pengendara yang Mendekat */}
              <Text
                position={[0, 5.48, 0.52]}
                fontSize={0.44}
                color="#ffffff"
                anchorX="center"
                anchorY="middle"
                outlineWidth={0.03}
                outlineColor="#052e16"
              >
                {`↑ MENUJU ${gate.toLabel.toUpperCase()} ↑`}
              </Text>
              <Text
                position={[0, 4.92, 0.52]}
                fontSize={0.22}
                color="#fef08a"
                anchorX="center"
                anchorY="middle"
                outlineWidth={0.02}
                outlineColor="#052e16"
              >
                {`${gate.roadLabel} · Kendaraan & Jalan Kaki`}
              </Text>

              {/* Papan sisi balik */}
              <mesh position={[0, 5.25, -0.34]} material={trimGreenMat}>
                <boxGeometry args={[9.4, 1.65, 0.14]} />
              </mesh>
              <Text
                position={[0, 5.25, -0.44]}
                rotation={[0, Math.PI, 0]}
                fontSize={0.36}
                color="#e2e8f0"
                anchorX="center"
                anchorY="middle"
              >
                {`BATAS WILAYAH ${zone.toUpperCase()}`}
              </Text>
            </group>
          </group>
        );
      })}
    </group>
  );
});
