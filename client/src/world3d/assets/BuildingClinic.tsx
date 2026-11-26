import React from 'react';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/game';
import { AssetModelLoader } from './AssetModelLoader';
import { BuildingSignboard } from './BuildingSignboard';
import { getLampMaterial, getPaletteMaterial, getWindowMaterial } from './paletteMaterials';

// Ref: /assets/aistudio/Isometric_Low-Poly_Clinic_and_Ambulance_52129f1f.png

export type ClinicVariant = 'puskesmas' | 'medika';

interface BuildingClinicProps {
  title?: string;
  subtitle?: string;
  variant?: ClinicVariant;
  quality: GraphicsQuality;
  isNight: boolean;
  width?: number;
  depth?: number;
  scale?: number;
  enableLod?: boolean;
  playerPosRef?: React.MutableRefObject<THREE.Vector3>;
  worldPosition?: [number, number, number];
}

/**
 * Puskesmas & Klinik Medika Low-Poly (Batch 3).
 * Mengikuti referensi Isometric_Low-Poly_Clinic_and_Ambulance:
 * pelataran paving bertangga depan & samping lengkap pegangan besi miring,
 * atap datar berparapet hijau/biru medis dengan unit HVAC & palka atap,
 * pedimen tengah dengan palang merah/biru 3D tebal, kanopi masuk bertiang plint,
 * pintu kaca geser 4 panel + jendela berkisi 3x2 menampilkan kursi & meja resepsionis dalam,
 * kursi tunggu biru & pot pakis di teras, papan informasi dinding, unit AC berjeruji,
 * boks tanaman berbunga warna-warni, pagar rendah berkolom, serta pylon palang medis pojok.
 */
export const BuildingClinic: React.FC<BuildingClinicProps> = ({
  title = 'PUSKESMAS CICALENGKA',
  subtitle = 'LAYANAN MEDIS 24 JAM',
  variant = 'puskesmas',
  quality,
  isNight,
  width = 11.4,
  depth = 7.6,
  scale = 1,
  enableLod = false,
  playerPosRef,
  worldPosition,
}) => {
  const shadows = quality !== 'low';
  const isMedika = variant === 'medika';

  const pavingMat = getPaletteMaterial('paving_stone');
  const wallMat = getPaletteMaterial('wall_cream');
  const plinthMat = getPaletteMaterial('wall_plinth_grey');
  const trimMat = getPaletteMaterial(isMedika ? 'trim_mart_blue' : 'trim_clinic_green');
  const crossMat = getPaletteMaterial(isMedika ? 'trim_mart_blue' : 'flag_red');
  const frameMat = getPaletteMaterial('concrete_grey');
  const railMat = getPaletteMaterial('rail_steel');
  const chairMat = getPaletteMaterial('trim_mart_blue');
  const woodMat = getPaletteMaterial('wood_warm');
  const potMat = getPaletteMaterial('earth_clay');
  const foliageMat = getPaletteMaterial('foliage_bright', { flatShading: true });
  const flowerOrangeMat = getPaletteMaterial('brick_orange');
  const flowerGoldMat = getPaletteMaterial('trim_gold');
  const acMat = getPaletteMaterial('flag_white');
  const windowMat = getWindowMaterial(isNight);
  const lampMat = getLampMaterial(isNight);

  const padW = width + 0.65;
  const padD = depth + 0.65;
  const bodyW = width - 0.8;
  const bodyD = depth - 2.0;
  const bodyZ = -0.7;
  const frontZ = bodyZ + bodyD / 2;

  return (
    <group scale={scale}>
      <AssetModelLoader
        assetId="building_clinic"
        quality={quality}
        castShadow={shadows}
        overrideFootprint={{ width: padW, depth: padD, height: 5.2 }}
        enableLod={enableLod}
        playerPosRef={playerPosRef}
        worldPosition={worldPosition}
      >
        {/* Pelataran Paving Dasar & Podium Teras */}
        <mesh position={[0, 0.09, 0.04]} material={pavingMat} receiveShadow>
          <boxGeometry args={[padW, 0.18, padD]} />
        </mesh>
        <mesh position={[0, 0.25, bodyZ + 0.58]} material={pavingMat} receiveShadow>
          <boxGeometry args={[bodyW + 0.45, 0.16, bodyD + 1.55]} />
        </mesh>

        {/* Tangga Masuk Utama (3 Undakan) + Pegangan Besi Miring Kiri-Kanan */}
        <mesh position={[0, 0.22, frontZ + 1.48]} material={pavingMat} receiveShadow>
          <boxGeometry args={[3.2, 0.12, 0.55]} />
        </mesh>
        <mesh position={[0, 0.14, frontZ + 1.88]} material={pavingMat} receiveShadow>
          <boxGeometry args={[3.35, 0.1, 0.42]} />
        </mesh>
        {[-1.58, 1.58].map((rx, idx) => (
          <group key={idx} position={[rx, 0.18, frontZ + 1.45]}>
            <mesh position={[0, 0.44, -0.45]} material={railMat}>
              <cylinderGeometry args={[0.03, 0.03, 0.72, 6]} />
            </mesh>
            <mesh position={[0, 0.36, 0.02]} material={railMat}>
              <cylinderGeometry args={[0.03, 0.03, 0.64, 6]} />
            </mesh>
            <mesh position={[0, 0.26, 0.46]} material={railMat}>
              <cylinderGeometry args={[0.03, 0.03, 0.54, 6]} />
            </mesh>
            <mesh position={[0, 0.65, 0]} rotation={[0.28, 0, 0]} material={railMat}>
              <boxGeometry args={[0.055, 0.055, 1.05]} />
            </mesh>
            <mesh position={[0, 0.45, 0]} rotation={[0.28, 0, 0]} material={railMat}>
              <boxGeometry args={[0.04, 0.04, 0.98]} />
            </mesh>
          </group>
        ))}

        {/* Tangga Akses Sisi Kiri Teras + Pegangan Besi */}
        <group position={[-bodyW / 2 - 0.38, 0.18, frontZ + 0.62]}>
          <mesh position={[0, 0.06, 0]} material={pavingMat} receiveShadow>
            <boxGeometry args={[0.45, 0.12, 1.1]} />
          </mesh>
          <mesh position={[-0.22, 0.44, -0.45]} material={railMat}>
            <cylinderGeometry args={[0.028, 0.028, 0.68, 6]} />
          </mesh>
          <mesh position={[-0.22, 0.36, 0.45]} material={railMat}>
            <cylinderGeometry args={[0.028, 0.028, 0.62, 6]} />
          </mesh>
          <mesh position={[-0.22, 0.7, 0]} material={railMat}>
            <boxGeometry args={[0.05, 0.05, 0.98]} />
          </mesh>
        </group>

        {/* Plint Dasar & Dinding Utama Klinik */}
        <mesh position={[0, 0.49, bodyZ]} material={plinthMat} receiveShadow>
          <boxGeometry args={[bodyW + 0.16, 0.34, bodyD + 0.16]} />
        </mesh>
        <mesh position={[0, 2.22, bodyZ]} material={wallMat} castShadow={shadows} receiveShadow>
          <boxGeometry args={[bodyW, 3.16, bodyD]} />
        </mesh>
        {/* Lis Sabuk Halus Dinding Tengah */}
        <mesh position={[0, 0.69, bodyZ]} material={frameMat}>
          <boxGeometry args={[bodyW + 0.08, 0.07, bodyD + 0.08]} />
        </mesh>

        {/* Parapet Atap Datar Medis, Bibir Dalam & Unit HVAC / Palka Atap */}
        <mesh position={[0, 3.92, bodyZ]} material={trimMat} castShadow={shadows}>
          <boxGeometry args={[bodyW + 0.56, 0.38, bodyD + 0.56]} />
        </mesh>
        <mesh position={[0, 4.13, bodyZ]} material={pavingMat} receiveShadow>
          <boxGeometry args={[bodyW + 0.16, 0.08, bodyD + 0.16]} />
        </mesh>
        <group position={[-1.7, 4.44, bodyZ - 0.45]}>
          <mesh material={wallMat} castShadow={shadows}>
            <boxGeometry args={[2.1, 0.54, 1.45]} />
          </mesh>
          <mesh position={[0.45, 0.29, 0]} rotation={[0, 0, 0]} material={railMat}>
            <cylinderGeometry args={[0.38, 0.38, 0.06, 10]} />
          </mesh>
          <mesh position={[-0.55, 0.29, 0]} material={frameMat}>
            <boxGeometry args={[0.65, 0.06, 0.65]} />
          </mesh>
        </group>
        <mesh position={[2.2, 4.28, bodyZ - 0.6]} material={frameMat} castShadow={shadows}>
          <boxGeometry args={[1.2, 0.24, 1.0]} />
        </mesh>

        {/* Pedimen Papan Palang Tengah di Atap Depan */}
        <mesh position={[0, 4.56, frontZ + 0.16]} material={trimMat} castShadow={shadows}>
          <boxGeometry args={[3.45, 1.32, 0.32]} />
        </mesh>
        <mesh position={[0, 4.56, frontZ + 0.24]} material={wallMat}>
          <boxGeometry args={[2.88, 0.98, 0.24]} />
        </mesh>
        {/* Simbol Palang Merah / Biru 3D Tebal */}
        <mesh position={[0, 4.56, frontZ + 0.4]} material={crossMat}>
          <boxGeometry args={[0.9, 0.28, 0.12]} />
        </mesh>
        <mesh position={[0, 4.56, frontZ + 0.4]} material={crossMat}>
          <boxGeometry args={[0.28, 0.9, 0.12]} />
        </mesh>

        {/* Kanopi Teras Pintu Masuk + 2 Tiang Kotak Berplint + Lampu Plafon & Dinding */}
        <mesh position={[0, 3.16, frontZ + 0.85]} material={trimMat} castShadow={shadows} receiveShadow>
          <boxGeometry args={[4.25, 0.24, 1.9]} />
        </mesh>
        <mesh position={[0, 3.31, frontZ + 0.85]} material={wallMat}>
          <boxGeometry args={[3.9, 0.08, 1.62]} />
        </mesh>
        <mesh position={[0, 3.02, frontZ + 0.85]} material={lampMat}>
          <boxGeometry args={[1.4, 0.06, 0.22]} />
        </mesh>
        {[-1.72, 1.72].map((px, idx) => (
          <group key={idx} position={[px, 0.33, frontZ + 1.52]}>
            <mesh position={[0, 0.24, 0]} material={plinthMat}>
              <boxGeometry args={[0.48, 0.48, 0.48]} />
            </mesh>
            <mesh position={[0, 1.55, 0]} material={trimMat} castShadow={shadows}>
              <boxGeometry args={[0.34, 2.22, 0.34]} />
            </mesh>
            <mesh position={[0, 1.55, 0.2]} material={lampMat}>
              <boxGeometry args={[0.16, 0.26, 0.08]} />
            </mesh>
          </group>
        ))}

        {/* Pintu Kaca Geser 4 Panel & Siluet Resepsionis Dalam */}
        <group position={[0, 1.52, frontZ + 0.04]}>
          <mesh material={frameMat}>
            <boxGeometry args={[2.78, 2.32, 0.12]} />
          </mesh>
          <mesh position={[0, 0, 0.04]} material={windowMat}>
            <boxGeometry args={[2.44, 2.04, 0.07]} />
          </mesh>
          {[-0.64, 0, 0.64].map((mx, idx) => (
            <mesh key={idx} position={[mx, 0, 0.08]} material={frameMat}>
              <boxGeometry args={[0.07, 2.06, 0.05]} />
            </mesh>
          ))}
          <mesh position={[0, 0.58, 0.08]} material={frameMat}>
            <boxGeometry args={[2.46, 0.07, 0.05]} />
          </mesh>
          {/* Siluet Meja Resepsionis di Balik Kaca */}
          <mesh position={[0, -0.58, -0.14]} material={woodMat}>
            <boxGeometry args={[1.55, 0.65, 0.22]} />
          </mesh>
        </group>

        {/* Jendela Kaca Kiri-Kanan Bermullion 3x2 + Ambang + Siluet Kursi Dalam */}
        {[-bodyW * 0.34, bodyW * 0.34].map((wx, idx) => (
          <group key={idx} position={[wx, 1.84, frontZ + 0.04]}>
            <mesh material={frameMat}>
              <boxGeometry args={[2.32, 1.44, 0.12]} />
            </mesh>
            <mesh position={[0, -0.76, 0.08]} material={plinthMat}>
              <boxGeometry args={[2.45, 0.1, 0.24]} />
            </mesh>
            <mesh position={[0, 0, 0.04]} material={windowMat}>
              <boxGeometry args={[2.06, 1.18, 0.07]} />
            </mesh>
            <mesh position={[0, 0, 0.08]} material={frameMat}>
              <boxGeometry args={[2.08, 0.06, 0.04]} />
            </mesh>
            {[-0.36, 0.36].map((mx, mIdx) => (
              <mesh key={mIdx} position={[mx, 0, 0.08]} material={frameMat}>
                <boxGeometry args={[0.06, 1.2, 0.04]} />
              </mesh>
            ))}
            {/* Siluet Kursi Ruang Tunggu Dalam */}
            <mesh position={[0, -0.25, -0.12]} material={chairMat}>
              <boxGeometry args={[1.4, 0.35, 0.18]} />
            </mesh>
          </group>
        ))}

        {/* Papan Informasi Dinding Teras (Dekat Pintu Masuk) */}
        <group position={[1.7, 1.9, frontZ + 0.08]}>
          <mesh material={trimMat}>
            <boxGeometry args={[0.72, 0.92, 0.07]} />
          </mesh>
          <mesh position={[0, 0, 0.03]} material={acMat}>
            <boxGeometry args={[0.56, 0.74, 0.04]} />
          </mesh>
        </group>

        {/* Jendela Samping Kanan-Kiri Bermullion & Unit AC Kondensor Berkipas */}
        {[-bodyW / 2 - 0.04, bodyW / 2 + 0.04].map((sx, idx) => (
          <group key={idx} position={[sx, 2.02, bodyZ + 0.22]}>
            <mesh material={frameMat}>
              <boxGeometry args={[0.08, 1.24, 1.95]} />
            </mesh>
            <mesh position={[idx === 0 ? -0.02 : 0.02, 0, 0]} material={windowMat}>
              <boxGeometry args={[0.07, 1.04, 1.72]} />
            </mesh>
            <mesh position={[idx === 0 ? -0.04 : 0.04, 0, 0]} material={frameMat}>
              <boxGeometry args={[0.04, 1.06, 0.06]} />
            </mesh>
          </group>
        ))}
        <group position={[-bodyW / 2 - 0.18, 2.68, bodyZ - 1.05]}>
          <mesh material={acMat} castShadow={shadows}>
            <boxGeometry args={[0.28, 0.54, 0.8]} />
          </mesh>
          <mesh position={[-0.15, 0, -0.12]} rotation={[0, 0, Math.PI / 2]} material={railMat}>
            <cylinderGeometry args={[0.17, 0.17, 0.05, 10]} />
          </mesh>
          <mesh position={[-0.15, 0, 0.24]} material={frameMat}>
            <boxGeometry args={[0.04, 0.36, 0.2]} />
          </mesh>
          <mesh position={[0.06, -0.25, -0.3]} material={railMat}>
            <boxGeometry args={[0.14, 0.45, 0.08]} />
          </mesh>
        </group>

        {/* Deretan 3 Kursi Tunggu Biru di Teras Kiri & Pot Pakis di Kiri-Kanan Pintu */}
        {[-bodyW * 0.41, -bodyW * 0.34, -bodyW * 0.27].map((cx, idx) => (
          <group key={idx} position={[cx, 0.33, frontZ + 0.48]}>
            <mesh position={[0, 0.28, 0]} material={chairMat} castShadow={shadows}>
              <boxGeometry args={[0.46, 0.08, 0.42]} />
            </mesh>
            <mesh position={[0, 0.5, -0.17]} material={chairMat}>
              <boxGeometry args={[0.46, 0.42, 0.08]} />
            </mesh>
            <mesh position={[-0.18, 0.14, 0]} material={railMat}>
              <boxGeometry args={[0.06, 0.28, 0.34]} />
            </mesh>
            <mesh position={[0.18, 0.14, 0]} material={railMat}>
              <boxGeometry args={[0.06, 0.28, 0.34]} />
            </mesh>
          </group>
        ))}
        {[-2.25, 2.25].map((px, idx) => (
          <group key={idx} position={[px, 0.33, frontZ + 0.42]}>
            <mesh position={[0, 0.22, 0]} material={potMat}>
              <cylinderGeometry args={[0.23, 0.17, 0.44, 6]} />
            </mesh>
            <mesh position={[0, 0.58, 0]} material={foliageMat}>
              <icosahedronGeometry args={[0.34, 0]} />
            </mesh>
          </group>
        ))}

        {/* Boks Tanaman Berbunga & Pagar Rendah + Pylon Palang Medis Kiri Depan */}
        <group position={[-width * 0.31, 0.18, frontZ + 1.55]}>
          <mesh position={[0, 0.4, 0]} material={wallMat} receiveShadow>
            <boxGeometry args={[2.35, 0.62, 0.24]} />
          </mesh>
          <mesh position={[-1.18, 0.54, 0]} material={trimMat}>
            <boxGeometry args={[0.34, 0.88, 0.34]} />
          </mesh>
          <mesh position={[1.18, 0.54, 0]} material={trimMat}>
            <boxGeometry args={[0.34, 0.88, 0.34]} />
          </mesh>
          {/* Pylon Palang Medis Pojok Kiri */}
          <mesh position={[-1.56, 0.68, 0.1]} material={trimMat} castShadow={shadows}>
            <boxGeometry args={[0.88, 1.08, 0.26]} />
          </mesh>
          <mesh position={[-1.56, 0.68, 0.19]} material={wallMat}>
            <boxGeometry args={[0.68, 0.82, 0.14]} />
          </mesh>
          <mesh position={[-1.56, 0.68, 0.28]} material={crossMat}>
            <boxGeometry args={[0.42, 0.14, 0.07]} />
          </mesh>
          <mesh position={[-1.56, 0.68, 0.28]} material={crossMat}>
            <boxGeometry args={[0.14, 0.42, 0.07]} />
          </mesh>
          {/* Bak Bunga Sisi Dalam Pagar Kiri */}
          <mesh position={[0.1, 0.22, -0.35]} material={foliageMat}>
            <icosahedronGeometry args={[0.3, 0]} />
          </mesh>
          <mesh position={[0.62, 0.22, -0.35]} material={foliageMat}>
            <icosahedronGeometry args={[0.26, 0]} />
          </mesh>
          <mesh position={[0.14, 0.42, -0.3]} material={flowerOrangeMat}>
            <dodecahedronGeometry args={[0.09, 0]} />
          </mesh>
          <mesh position={[0.6, 0.38, -0.28]} material={flowerGoldMat}>
            <dodecahedronGeometry args={[0.08, 0]} />
          </mesh>
        </group>

        {/* Pagar Besi & Boks Taman Bunga Sisi Kanan */}
        <group position={[width * 0.31, 0.18, frontZ + 1.55]}>
          <mesh position={[0, 0.56, 0]} material={railMat}>
            <boxGeometry args={[2.2, 0.07, 0.08]} />
          </mesh>
          <mesh position={[0, 0.32, 0]} material={railMat}>
            <boxGeometry args={[2.2, 0.06, 0.06]} />
          </mesh>
          {[-1.08, 0, 1.08].map((bx, idx) => (
            <mesh key={idx} position={[bx, 0.34, 0]} material={trimMat}>
              <boxGeometry args={[0.24, 0.68, 0.24]} />
            </mesh>
          ))}
          <mesh position={[-0.4, 0.24, -0.32]} material={foliageMat}>
            <icosahedronGeometry args={[0.32, 0]} />
          </mesh>
          <mesh position={[0.45, 0.24, -0.32]} material={foliageMat}>
            <icosahedronGeometry args={[0.3, 0]} />
          </mesh>
          <mesh position={[-0.36, 0.44, -0.26]} material={flowerGoldMat}>
            <dodecahedronGeometry args={[0.09, 0]} />
          </mesh>
          <mesh position={[0.42, 0.42, -0.28]} material={flowerOrangeMat}>
            <dodecahedronGeometry args={[0.09, 0]} />
          </mesh>
        </group>
      </AssetModelLoader>

      <BuildingSignboard
        title={title}
        subtitle={subtitle}
        position={[0, 5.7, frontZ + 0.16]}
        width={4.6}
        height={0.85}
        variant={isMedika ? 'mart' : 'clinic'}
        isNight={isNight}
      />
    </group>
  );
};
