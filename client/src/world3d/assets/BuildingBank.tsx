import React from 'react';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/game';
import { AssetModelLoader } from './AssetModelLoader';
import { BuildingSignboard } from './BuildingSignboard';
import { getLampMaterial, getPaletteMaterial, getWindowMaterial } from './paletteMaterials';

// Ref: /assets/aistudio/Isometric_Low-Poly_Clinic_and_Ambulance_52129f1f.png

interface BuildingBankProps {
  title?: string;
  subtitle?: string;
  quality: GraphicsQuality;
  isNight: boolean;
  scale?: number;
  enableLod?: boolean;
  playerPosRef?: React.MutableRefObject<THREE.Vector3>;
  worldPosition?: [number, number, number];
}

/**
 * Bank Priangan Cicalengka & Bilik ATM Terintegrasi (Batch 3).
 * Menggunakan bahasa bentuk paviliun layanan modern 1 lantai dari referensi klinik
 * dengan fasad krem berplint batu, lis biru korporat & emas, 4 pilar teras berumpak,
 * etalase kaca bermullion lengkap siluet meja teller, tangga masuk berpegangan besi miring,
 * boks tanaman berbunga, unit HVAC atap, serta bilik ATM 24 jam menyala di sayap kanan teras.
 */
export const BuildingBank: React.FC<BuildingBankProps> = ({
  title = 'BANK PRIANGAN CICALENGKA',
  subtitle = 'TABUNGAN · KPR · ATM 24 JAM',
  quality,
  isNight,
  scale = 1,
  enableLod = false,
  playerPosRef,
  worldPosition,
}) => {
  const shadows = quality !== 'low';

  const pavingMat = getPaletteMaterial('paving_stone');
  const wallMat = getPaletteMaterial('wall_cream');
  const plinthMat = getPaletteMaterial('wall_plinth_grey');
  const blueMat = getPaletteMaterial('trim_bank_blue');
  const accentBlueMat = getPaletteMaterial('trim_mart_blue');
  const goldMat = getPaletteMaterial('trim_gold');
  const woodMat = getPaletteMaterial('wood_warm');
  const railMat = getPaletteMaterial('rail_steel');
  const potMat = getPaletteMaterial('earth_clay');
  const foliageMat = getPaletteMaterial('foliage_bright', { flatShading: true });
  const screenMat = getPaletteMaterial('emissive_warm', {
    emissive: '#38BDF8',
    emissiveIntensity: isNight ? 1.8 : 1.0,
  });
  const windowMat = getWindowMaterial(isNight);
  const lampMat = getLampMaterial(isNight);

  return (
    <group scale={scale}>
      <AssetModelLoader
        assetId="building_bank"
        quality={quality}
        castShadow={shadows}
        overrideFootprint={{ width: 12.0, depth: 9.2, height: 6.2 }}
        enableLod={enableLod}
        playerPosRef={playerPosRef}
        worldPosition={worldPosition}
      >
        {/* Pelataran Paving & Podium Teras */}
        <mesh position={[0, 0.11, 0.05]} material={pavingMat} receiveShadow>
          <boxGeometry args={[12.0, 0.22, 9.2]} />
        </mesh>
        <mesh position={[0, 0.29, -0.05]} material={pavingMat} receiveShadow>
          <boxGeometry args={[11.1, 0.18, 8.1]} />
        </mesh>

        {/* Tangga Masuk Utama (3 Undakan) + Pegangan Besi Miring */}
        <mesh position={[-0.4, 0.24, 4.22]} material={pavingMat} receiveShadow>
          <boxGeometry args={[3.5, 0.14, 0.52]} />
        </mesh>
        <mesh position={[-0.4, 0.16, 4.52]} material={pavingMat} receiveShadow>
          <boxGeometry args={[3.65, 0.1, 0.36]} />
        </mesh>
        {[-2.2, 1.4].map((rx, idx) => (
          <group key={idx} position={[rx, 0.2, 4.18]}>
            <mesh position={[0, 0.44, -0.35]} material={railMat}>
              <cylinderGeometry args={[0.032, 0.032, 0.72, 6]} />
            </mesh>
            <mesh position={[0, 0.3, 0.32]} material={railMat}>
              <cylinderGeometry args={[0.032, 0.032, 0.56, 6]} />
            </mesh>
            <mesh position={[0, 0.66, 0]} rotation={[0.25, 0, 0]} material={railMat}>
              <boxGeometry args={[0.06, 0.06, 0.82]} />
            </mesh>
          </group>
        ))}

        {/* Plint Dasar & Massa Utama Bank */}
        <mesh position={[0, 0.57, -0.45]} material={plinthMat} receiveShadow>
          <boxGeometry args={[10.4, 0.4, 6.6]} />
        </mesh>
        <mesh position={[0, 2.55, -0.45]} material={wallMat} castShadow={shadows} receiveShadow>
          <boxGeometry args={[10.0, 3.6, 6.2]} />
        </mesh>

        {/* Parapet Atap Biru Korporat + Sabuk Emas + Unit HVAC Atap */}
        <mesh position={[0, 4.45, -0.45]} material={goldMat}>
          <boxGeometry args={[10.45, 0.18, 6.65]} />
        </mesh>
        <mesh position={[0, 4.78, -0.45]} material={blueMat} castShadow={shadows}>
          <boxGeometry args={[10.8, 0.52, 7.0]} />
        </mesh>
        <mesh position={[0, 5.06, -0.45]} material={pavingMat} receiveShadow>
          <boxGeometry args={[10.1, 0.08, 6.3]} />
        </mesh>
        <group position={[-2.3, 5.36, -0.9]}>
          <mesh material={wallMat} castShadow={shadows}>
            <boxGeometry args={[2.0, 0.52, 1.4]} />
          </mesh>
          <mesh position={[0.45, 0.28, 0]} material={railMat}>
            <cylinderGeometry args={[0.34, 0.34, 0.05, 10]} />
          </mesh>
        </group>

        {/* Pedimen Tengah Logo Koin Emas Bank */}
        <mesh position={[0, 5.38, 2.8]} material={blueMat} castShadow={shadows}>
          <boxGeometry args={[3.4, 1.1, 0.34]} />
        </mesh>
        <mesh position={[0, 5.38, 2.94]} material={wallMat}>
          <boxGeometry args={[2.7, 0.78, 0.12]} />
        </mesh>
        <mesh position={[0, 5.38, 3.04]} rotation={[Math.PI / 2, 0, 0]} material={goldMat}>
          <cylinderGeometry args={[0.34, 0.34, 0.1, 12]} />
        </mesh>

        {/* Kanopi Portiko + 4 Pilar Modern Beralas Plint & Cincin Leher */}
        <mesh position={[0, 3.68, 3.35]} material={blueMat} castShadow={shadows} receiveShadow>
          <boxGeometry args={[8.85, 0.28, 1.92]} />
        </mesh>
        <mesh position={[0, 3.52, 3.35]} material={goldMat}>
          <boxGeometry args={[8.65, 0.08, 1.76]} />
        </mesh>
        <mesh position={[-0.4, 3.36, 3.35]} material={lampMat}>
          <boxGeometry args={[2.2, 0.06, 0.2]} />
        </mesh>
        {[-3.6, -1.5, 1.5, 3.6].map((px, idx) => (
          <group key={idx} position={[px, 0.38, 3.92]}>
            <mesh position={[0, 0.26, 0]} material={plinthMat}>
              <boxGeometry args={[0.56, 0.52, 0.56]} />
            </mesh>
            <mesh position={[0, 1.8, 0]} material={wallMat} castShadow={shadows}>
              <cylinderGeometry args={[0.2, 0.24, 2.75, 8]} />
            </mesh>
            <mesh position={[0, 3.08, 0]} material={goldMat}>
              <boxGeometry args={[0.48, 0.12, 0.48]} />
            </mesh>
            <mesh position={[0, 1.85, 0.24]} material={lampMat}>
              <boxGeometry args={[0.14, 0.24, 0.06]} />
            </mesh>
          </group>
        ))}

        {/* Etalase Kaca Perbankan Bermullion & Pintu Kaca Ganda + Siluet Meja Teller */}
        <group position={[-0.35, 1.85, 2.68]}>
          <mesh material={blueMat}>
            <boxGeometry args={[6.4, 2.55, 0.14]} />
          </mesh>
          <mesh position={[0, 0, 0.04]} material={windowMat}>
            <boxGeometry args={[5.96, 2.24, 0.08]} />
          </mesh>
          {[-1.55, -0.55, 0.55, 1.55].map((mx, idx) => (
            <mesh key={idx} position={[mx, 0, 0.09]} material={blueMat}>
              <boxGeometry args={[0.08, 2.26, 0.05]} />
            </mesh>
          ))}
          <mesh position={[0, 0.56, 0.09]} material={blueMat}>
            <boxGeometry args={[5.98, 0.07, 0.05]} />
          </mesh>
          {/* Pegangan Pintu Ganda Emas */}
          <mesh position={[-0.12, -0.1, 0.12]} material={goldMat}>
            <boxGeometry args={[0.05, 0.52, 0.06]} />
          </mesh>
          <mesh position={[0.12, -0.1, 0.12]} material={goldMat}>
            <boxGeometry args={[0.05, 0.52, 0.06]} />
          </mesh>
          {/* Siluet Meja Layanan Teller di Dalam */}
          <mesh position={[-2.1, -0.58, -0.14]} material={woodMat}>
            <boxGeometry args={[1.6, 0.72, 0.22]} />
          </mesh>
          <mesh position={[2.1, -0.58, -0.14]} material={woodMat}>
            <boxGeometry args={[1.6, 0.72, 0.22]} />
          </mesh>
        </group>

        {/* Jendela Samping Kiri & Kanan */}
        {[-5.04, 5.04].map((sx, idx) => (
          <group key={idx} position={[sx, 2.15, -0.45]}>
            <mesh material={blueMat}>
              <boxGeometry args={[0.1, 1.45, 2.4]} />
            </mesh>
            <mesh position={[idx === 0 ? -0.03 : 0.03, 0, 0]} material={windowMat}>
              <boxGeometry args={[0.07, 1.2, 2.1]} />
            </mesh>
            <mesh position={[idx === 0 ? -0.05 : 0.05, 0, 0]} material={blueMat}>
              <boxGeometry args={[0.04, 1.22, 0.07]} />
            </mesh>
          </group>
        ))}

        {/* Bilik ATM 24 Jam Terintegrasi di Sayap Kanan Teras */}
        <group position={[4.25, 0.38, 3.35]}>
          <mesh position={[0, 1.12, -0.05]} material={blueMat} castShadow={shadows}>
            <boxGeometry args={[1.32, 2.24, 1.05]} />
          </mesh>
          <mesh position={[0, 2.34, 0.08]} material={accentBlueMat} castShadow={shadows}>
            <boxGeometry args={[1.56, 0.26, 1.35]} />
          </mesh>
          <mesh position={[0, 2.16, 0.52]} material={lampMat}>
            <boxGeometry args={[0.9, 0.05, 0.14]} />
          </mesh>
          <mesh position={[0, 1.38, 0.49]} material={screenMat}>
            <boxGeometry args={[0.68, 0.48, 0.05]} />
          </mesh>
          <mesh position={[0.38, 1.18, 0.5]} material={goldMat}>
            <boxGeometry args={[0.12, 0.06, 0.05]} />
          </mesh>
          <mesh position={[0, 0.9, 0.54]} rotation={[-0.35, 0, 0]} material={railMat}>
            <boxGeometry args={[0.65, 0.18, 0.22]} />
          </mesh>
          <mesh position={[-0.68, 1.18, 0.35]} material={accentBlueMat}>
            <boxGeometry args={[0.08, 1.2, 0.55]} />
          </mesh>
        </group>

        {/* Pot Tanaman Teras & Bollard Lampu Depan */}
        {[-2.85, 2.1].map((px, idx) => (
          <group key={idx} position={[px, 0.38, 3.35]}>
            <mesh position={[0, 0.22, 0]} material={potMat}>
              <cylinderGeometry args={[0.24, 0.18, 0.44, 6]} />
            </mesh>
            <mesh position={[0, 0.58, 0]} material={foliageMat}>
              <icosahedronGeometry args={[0.34, 0]} />
            </mesh>
          </group>
        ))}
        {[-5.25, 5.25].map((bx, idx) => (
          <group key={idx} position={[bx, 0.22, 4.35]}>
            <mesh position={[0, 0.38, 0]} material={plinthMat}>
              <boxGeometry args={[0.3, 0.76, 0.3]} />
            </mesh>
            <mesh position={[0, 0.82, 0]} material={lampMat}>
              <boxGeometry args={[0.22, 0.14, 0.22]} />
            </mesh>
          </group>
        ))}
      </AssetModelLoader>

      <BuildingSignboard
        title={title}
        subtitle={subtitle}
        position={[0, 6.45, 2.9]}
        width={5.4}
        height={0.9}
        variant="bank"
        isNight={isNight}
      />
    </group>
  );
};
