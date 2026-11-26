import React from 'react';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/game';
import { AssetModelLoader } from './AssetModelLoader';
import { BuildingSignboard } from './BuildingSignboard';
import { getLampMaterial, getPaletteMaterial, getWindowMaterial } from './paletteMaterials';

// Ref: /assets/aistudio/Low-Poly_Indonesian_Village_Office_Diorama_af653e36.png

interface BuildingKantorDesaProps {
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
 * Kantor Desa Cicalengka Low-Poly (Batch 3).
 * Mengikuti referensi Low-Poly_Indonesian_Village_Office_Diorama:
 * atap joglo/limasan 2 tingkat genteng terakota lengkap jurai & mahkota atap,
 * pendopo teras depan berpilar 4 berplint batu abu, bangku bersandaran & meja pelayanan kayu + tempat sampah,
 * dinding krem berjendela kusen kayu 4 kotak dengan kanopi genteng mini,
 * tiang bendera Merah Putih berumpak 2 tingkat di halaman, papan pengumuman beratap genteng pelana miring,
 * bak tanaman berbunga di samping tangga, serta pagar halaman rendah berujung topi batu.
 */
export const BuildingKantorDesa: React.FC<BuildingKantorDesaProps> = ({
  title = 'KANTOR DESA CICALENGKA',
  subtitle = 'LAYANAN WARGA & IZIN USAHA',
  quality,
  isNight,
  scale = 1,
  enableLod = false,
  playerPosRef,
  worldPosition,
}) => {
  const shadows = quality !== 'low';

  const pavingMat = getPaletteMaterial('paving_stone');
  const plinthMat = getPaletteMaterial('wall_plinth_grey');
  const wallMat = getPaletteMaterial('wall_cream');
  const roofMat = getPaletteMaterial('roof_terracotta');
  const roofDarkMat = getPaletteMaterial('roof_terracotta_dark');
  const woodMat = getPaletteMaterial('wood_warm');
  const woodDarkMat = getPaletteMaterial('wood_dark');
  const poleMat = getPaletteMaterial('rail_steel');
  const blueBinMat = getPaletteMaterial('trim_mart_blue');
  const redMat = getPaletteMaterial('flag_red');
  const whiteMat = getPaletteMaterial('flag_white');
  const goldMat = getPaletteMaterial('trim_gold');
  const flowerMat = getPaletteMaterial('brick_orange');
  const shrubMat = getPaletteMaterial('foliage_bright', { flatShading: true });
  const windowMat = getWindowMaterial(isNight);
  const lampMat = getLampMaterial(isNight);

  return (
    <group scale={scale}>
      <AssetModelLoader
        assetId="building_kantor_desa"
        quality={quality}
        castShadow={shadows}
        overrideFootprint={{ width: 11.4, depth: 8.6, height: 6.5 }}
        enableLod={enableLod}
        playerPosRef={playerPosRef}
        worldPosition={worldPosition}
      >
        {/* Pelataran Paving Halaman (ketat di dalam outerFootprint 11.6 x 8.8) */}
        <mesh position={[0, 0.09, 0.05]} material={pavingMat} receiveShadow>
          <boxGeometry args={[11.3, 0.18, 8.5]} />
        </mesh>

        {/* Plint Batu Tinggi & Tangga Pendopo 3 Undakan */}
        <mesh position={[0, 0.42, -0.35]} material={plinthMat} receiveShadow>
          <boxGeometry args={[9.6, 0.48, 6.2]} />
        </mesh>
        <mesh position={[0, 0.34, 2.95]} material={pavingMat} receiveShadow>
          <boxGeometry args={[3.1, 0.24, 0.58]} />
        </mesh>
        <mesh position={[0, 0.22, 3.32]} material={pavingMat} receiveShadow>
          <boxGeometry args={[3.28, 0.16, 0.46]} />
        </mesh>
        <mesh position={[0, 0.13, 3.64]} material={pavingMat} receiveShadow>
          <boxGeometry args={[3.42, 0.1, 0.36]} />
        </mesh>

        {/* Bak Tanaman Pengapit Tangga Pendopo */}
        {[-2.2, 2.2].map((bx, idx) => (
          <group key={idx} position={[bx, 0.18, 3.2]}>
            <mesh position={[0, 0.2, 0]} material={plinthMat} receiveShadow>
              <boxGeometry args={[1.05, 0.4, 0.72]} />
            </mesh>
            <mesh position={[-0.22, 0.52, 0]} material={shrubMat}>
              <icosahedronGeometry args={[0.3, 0]} />
            </mesh>
            <mesh position={[0.24, 0.48, 0.05]} material={shrubMat}>
              <icosahedronGeometry args={[0.26, 0]} />
            </mesh>
            <mesh position={[0.18, 0.65, 0.12]} material={flowerMat}>
              <dodecahedronGeometry args={[0.08, 0]} />
            </mesh>
          </group>
        ))}

        {/* Massa Kantor Utama (Bagian Belakang Teras) */}
        <mesh position={[0, 2.0, -1.05]} material={wallMat} castShadow={shadows} receiveShadow>
          <boxGeometry args={[8.4, 2.75, 4.1]} />
        </mesh>

        {/* Pintu Ganda & Jendela Kusen Kayu 4 Kotak */}
        <group position={[0, 1.7, 1.04]}>
          <mesh material={woodDarkMat}>
            <boxGeometry args={[1.65, 2.15, 0.1]} />
          </mesh>
          <mesh position={[-0.38, 0.1, 0.04]} material={windowMat}>
            <boxGeometry args={[0.55, 1.4, 0.06]} />
          </mesh>
          <mesh position={[0.38, 0.1, 0.04]} material={windowMat}>
            <boxGeometry args={[0.55, 1.4, 0.06]} />
          </mesh>
          <mesh position={[0, 0, 0.07]} material={woodDarkMat}>
            <boxGeometry args={[0.08, 1.95, 0.04]} />
          </mesh>
          <mesh position={[-0.1, -0.08, 0.09]} material={goldMat}>
            <boxGeometry args={[0.04, 0.2, 0.04]} />
          </mesh>
          <mesh position={[0.1, -0.08, 0.09]} material={goldMat}>
            <boxGeometry args={[0.04, 0.2, 0.04]} />
          </mesh>
        </group>

        {[-2.75, 2.75].map((wx, idx) => (
          <group key={idx} position={[wx, 1.95, 1.04]}>
            <mesh material={woodDarkMat}>
              <boxGeometry args={[1.55, 1.28, 0.1]} />
            </mesh>
            <mesh position={[0, -0.68, 0.06]} material={plinthMat}>
              <boxGeometry args={[1.68, 0.09, 0.2]} />
            </mesh>
            <mesh position={[0, 0, 0.04]} material={windowMat}>
              <boxGeometry args={[1.28, 1.0, 0.06]} />
            </mesh>
            <mesh position={[0, 0, 0.08]} material={woodDarkMat}>
              <boxGeometry args={[0.07, 1.02, 0.04]} />
            </mesh>
            <mesh position={[0, 0, 0.08]} material={woodDarkMat}>
              <boxGeometry args={[1.3, 0.07, 0.04]} />
            </mesh>
          </group>
        ))}

        {/* Jendela Samping Bermullion + Kanopi Genteng Mini */}
        {[-4.24, 4.24].map((sx, idx) => (
          <group key={idx} position={[sx, 1.95, -1.05]}>
            <mesh material={woodDarkMat}>
              <boxGeometry args={[0.1, 1.25, 1.55]} />
            </mesh>
            <mesh position={[idx === 0 ? -0.04 : 0.04, 0, 0]} material={windowMat}>
              <boxGeometry args={[0.06, 0.98, 1.28]} />
            </mesh>
            <mesh position={[idx === 0 ? -0.06 : 0.06, 0, 0]} material={woodDarkMat}>
              <boxGeometry args={[0.04, 1.0, 0.06]} />
            </mesh>
            <mesh
              position={[idx === 0 ? -0.28 : 0.28, 0.82, 0]}
              rotation={[0, 0, idx === 0 ? 0.45 : -0.45]}
              material={roofMat}
            >
              <boxGeometry args={[0.7, 0.12, 1.85]} />
            </mesh>
          </group>
        ))}

        {/* 4 Pilar Pendopo Teras Depan Berumpak Batu + Lentera Pilar */}
        {[-3.95, -1.45, 1.45, 3.95].map((px, idx) => (
          <group key={idx} position={[px, 0.66, 2.45]}>
            <mesh position={[0, 0.25, 0]} material={plinthMat}>
              <boxGeometry args={[0.46, 0.5, 0.46]} />
            </mesh>
            <mesh position={[0, 1.55, 0]} material={wallMat} castShadow={shadows}>
              <boxGeometry args={[0.34, 2.25, 0.34]} />
            </mesh>
            <mesh position={[0, 2.68, 0]} material={woodDarkMat}>
              <boxGeometry args={[0.42, 0.12, 0.42]} />
            </mesh>
            {(idx === 1 || idx === 2) && (
              <mesh position={[0, 1.68, 0.21]} material={lampMat}>
                <boxGeometry args={[0.14, 0.22, 0.08]} />
              </mesh>
            )}
          </group>
        ))}

        {/* Bangku Kayu Bersandaran, Meja Layanan Berkas & Tong Sampah Teras */}
        <group position={[-2.6, 0.66, 1.55]}>
          <mesh position={[0, 0.35, 0]} material={woodMat} castShadow={shadows}>
            <boxGeometry args={[1.55, 0.12, 0.55]} />
          </mesh>
          <mesh position={[0, 0.68, -0.22]} material={woodDarkMat}>
            <boxGeometry args={[1.55, 0.48, 0.09]} />
          </mesh>
          <mesh position={[-0.68, 0.18, 0]} material={woodDarkMat}>
            <boxGeometry args={[0.1, 0.36, 0.48]} />
          </mesh>
          <mesh position={[0.68, 0.18, 0]} material={woodDarkMat}>
            <boxGeometry args={[0.1, 0.36, 0.48]} />
          </mesh>
        </group>
        <group position={[2.55, 0.66, 1.55]}>
          <mesh position={[0, 0.38, 0]} material={woodMat} castShadow={shadows}>
            <boxGeometry args={[1.6, 0.76, 0.6]} />
          </mesh>
          <mesh position={[0, 0.79, 0]} material={woodDarkMat}>
            <boxGeometry args={[1.68, 0.07, 0.66]} />
          </mesh>
          <mesh position={[-0.35, 0.87, 0.05]} material={whiteMat}>
            <boxGeometry args={[0.34, 0.08, 0.26]} />
          </mesh>
        </group>
        <group position={[3.85, 0.66, 1.48]}>
          <mesh position={[0, 0.28, 0]} material={blueBinMat} castShadow={shadows}>
            <cylinderGeometry args={[0.2, 0.16, 0.56, 8]} />
          </mesh>
          <mesh position={[0, 0.58, 0]} material={plinthMat}>
            <cylinderGeometry args={[0.22, 0.22, 0.06, 8]} />
          </mesh>
        </group>

        {/* Balok Lis Kayu & Atap Joglo / Limasan 2 Tingkat + Nok Jurai */}
        <mesh position={[0, 3.45, -0.35]} material={woodDarkMat}>
          <boxGeometry args={[9.45, 0.28, 6.25]} />
        </mesh>
        <mesh
          position={[0, 4.3, -0.35]}
          rotation={[0, Math.PI / 4, 0]}
          material={roofMat}
          castShadow={shadows}
        >
          <coneGeometry args={[6.9, 1.75, 4]} />
        </mesh>
        <mesh position={[0, 4.88, -0.35]} material={roofDarkMat}>
          <boxGeometry args={[4.4, 0.25, 3.4]} />
        </mesh>
        <mesh
          position={[0, 5.65, -0.35]}
          rotation={[0, Math.PI / 4, 0]}
          material={roofMat}
          castShadow={shadows}
        >
          <coneGeometry args={[3.4, 1.35, 4]} />
        </mesh>
        <mesh position={[0, 6.38, -0.35]} material={roofDarkMat}>
          <boxGeometry args={[0.48, 0.26, 0.48]} />
        </mesh>
        <mesh position={[0, 6.62, -0.35]} material={goldMat}>
          <coneGeometry args={[0.14, 0.34, 6]} />
        </mesh>

        {/* Lampu Teras Hangat */}
        <mesh position={[0, 3.22, 2.25]} material={lampMat}>
          <sphereGeometry args={[0.14, 6, 6]} />
        </mesh>

        {/* Tiang Bendera Merah Putih Berumpak 2 Tingkat di Halaman Kiri Depan */}
        <group position={[-2.9, 0.18, 3.6]}>
          <mesh position={[0, 0.12, 0]} material={plinthMat}>
            <boxGeometry args={[0.92, 0.24, 0.92]} />
          </mesh>
          <mesh position={[0, 0.3, 0]} material={plinthMat}>
            <boxGeometry args={[0.56, 0.16, 0.56]} />
          </mesh>
          <mesh position={[0, 2.65, 0]} material={poleMat} castShadow={shadows}>
            <cylinderGeometry args={[0.045, 0.065, 4.6, 6]} />
          </mesh>
          <mesh position={[0, 5.0, 0]} material={goldMat}>
            <sphereGeometry args={[0.11, 6, 6]} />
          </mesh>
          <mesh position={[0.48, 4.55, 0]} material={redMat}>
            <boxGeometry args={[0.88, 0.3, 0.04]} />
          </mesh>
          <mesh position={[0.48, 4.25, 0]} material={whiteMat}>
            <boxGeometry args={[0.88, 0.3, 0.04]} />
          </mesh>
        </group>

        {/* Papan Pengumuman Beratap Genteng Pelana Miring di Kiri */}
        <group position={[-4.45, 0.18, 2.85]} rotation={[0, 0.32, 0]}>
          <mesh position={[-0.75, 0.95, 0]} material={woodDarkMat}>
            <boxGeometry args={[0.12, 1.9, 0.12]} />
          </mesh>
          <mesh position={[0.75, 0.95, 0]} material={woodDarkMat}>
            <boxGeometry args={[0.12, 1.9, 0.12]} />
          </mesh>
          <mesh position={[0, 1.15, 0]} material={woodMat} castShadow={shadows}>
            <boxGeometry args={[1.65, 0.95, 0.12]} />
          </mesh>
          <mesh position={[-0.44, 1.15, 0.07]} material={whiteMat}>
            <boxGeometry args={[0.36, 0.62, 0.03]} />
          </mesh>
          <mesh position={[0, 1.15, 0.07]} material={whiteMat}>
            <boxGeometry args={[0.36, 0.62, 0.03]} />
          </mesh>
          <mesh position={[0.44, 1.15, 0.07]} material={whiteMat}>
            <boxGeometry args={[0.36, 0.62, 0.03]} />
          </mesh>
          {/* Atap Pelana Genteng Mini 2 Sisi Miring */}
          <mesh position={[0, 1.88, -0.18]} rotation={[-0.48, 0, 0]} material={roofMat} castShadow={shadows}>
            <boxGeometry args={[1.95, 0.1, 0.45]} />
          </mesh>
          <mesh position={[0, 1.88, 0.18]} rotation={[0.48, 0, 0]} material={roofMat} castShadow={shadows}>
            <boxGeometry args={[1.95, 0.1, 0.45]} />
          </mesh>
          <mesh position={[0, 2.02, 0]} material={roofDarkMat}>
            <boxGeometry args={[1.98, 0.09, 0.12]} />
          </mesh>
        </group>

        {/* Pagar Rendah Halaman Depan (Kiri & Kanan Terbuka di Tangga, Z <= 4.18) */}
        {[-3.95, 3.95].map((fx, idx) => (
          <group key={idx} position={[fx, 0.18, 4.02]}>
            <mesh position={[0, 0.36, 0]} material={wallMat} receiveShadow>
              <boxGeometry args={[2.9, 0.72, 0.22]} />
            </mesh>
            <mesh position={[-1.45, 0.48, 0]} material={wallMat}>
              <boxGeometry args={[0.38, 0.96, 0.38]} />
            </mesh>
            <mesh position={[-1.45, 0.99, 0]} material={plinthMat}>
              <boxGeometry args={[0.44, 0.1, 0.44]} />
            </mesh>
            <mesh position={[1.45, 0.48, 0]} material={wallMat}>
              <boxGeometry args={[0.38, 0.96, 0.38]} />
            </mesh>
            <mesh position={[1.45, 0.99, 0]} material={plinthMat}>
              <boxGeometry args={[0.44, 0.1, 0.44]} />
            </mesh>
          </group>
        ))}
      </AssetModelLoader>

      <BuildingSignboard
        title={title}
        subtitle={subtitle}
        position={[0, 4.1, 2.75]}
        width={4.6}
        height={0.85}
        variant="colonial"
        isNight={isNight}
      />
    </group>
  );
};
