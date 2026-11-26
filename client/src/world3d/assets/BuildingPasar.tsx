import React from 'react';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/game';
import { AssetModelLoader } from './AssetModelLoader';
import { BuildingSignboard } from './BuildingSignboard';
import { getLampMaterial, getPaletteMaterial } from './paletteMaterials';

// Ref: /assets/aistudio/Diorama_Pasar_Tradisional_Nusantara_Berwarna-warni_463277fd.png

interface BuildingPasarProps {
  title?: string;
  subtitle?: string;
  quality: GraphicsQuality;
  isNight: boolean;
  variant?: 'main' | 'grosir';
  scale?: number;
  enableLod?: boolean;
  playerPosRef?: React.MutableRefObject<THREE.Vector3>;
  worldPosition?: [number, number, number];
}

/**
 * Pasar Tradisional Cicalengka Low-Poly (Batch 2).
 * Komponen sesuai referensi: lantai paving batu, los utama berkerangka kayu dengan
 * penyangga siku diagonal, atap genteng terakota dan lampu bohlam gantung,
 * deretan lapak kayu dengan tenda warna-warni (biru, merah, kuning, belang),
 * untaian cabai/bawang/pisang gantung, peti sayur-buah, bangku kayu, keranjang anyaman,
 * karung beras, dan tiang lampu kayu bertudung di sudut pasar.
 */
export const BuildingPasar: React.FC<BuildingPasarProps> = ({
  title = 'PASAR CICALENGKA',
  subtitle = 'SEGAR & GROSIR',
  quality,
  isNight,
  variant = 'main',
  scale = 1,
  enableLod = false,
  playerPosRef,
  worldPosition,
}) => {
  const shadows = quality !== 'low';

  const pavingMat = getPaletteMaterial('paving_stone');
  const woodMat = getPaletteMaterial('wood_warm');
  const darkWoodMat = getPaletteMaterial('wood_dark');
  const roofMat = getPaletteMaterial(variant === 'grosir' ? 'trim_clinic_green' : 'roof_terracotta');
  const roofDarkMat = getPaletteMaterial('roof_terracotta_dark');
  const blueTarp = getPaletteMaterial('tarp_blue');
  const redTarp = getPaletteMaterial('tarp_red');
  const yellowTarp = getPaletteMaterial('tarp_yellow');
  const creamMat = getPaletteMaterial('wall_cream');
  const basketMat = getPaletteMaterial('bamboo_light');
  const greenGoodsMat = getPaletteMaterial('foliage_bright');
  const orangeGoodsMat = getPaletteMaterial('brick_orange');
  const pinkOnionMat = getPaletteMaterial('wall_pastel_pink');
  const lampMat = getLampMaterial(isNight);

  const stalls: {
    x: number;
    z: number;
    rotY: number;
    tarp: 'blue' | 'red' | 'yellow' | 'stripedRed' | 'stripedBlue';
  }[] =
    variant === 'grosir'
      ? [
          { x: -3.2, z: 2.2, rotY: 0, tarp: 'blue' },
          { x: 3.2, z: 2.2, rotY: 0, tarp: 'yellow' },
        ]
      : [
          { x: -5.0, z: -2.2, rotY: 0.14, tarp: 'blue' },
          { x: 5.0, z: -2.2, rotY: -0.14, tarp: 'red' },
          { x: -4.8, z: 3.8, rotY: 0, tarp: 'stripedRed' },
          { x: 0.0, z: 3.5, rotY: 0, tarp: 'blue' },
          { x: 4.8, z: 3.8, rotY: 0, tarp: 'yellow' },
          { x: 5.2, z: 0.8, rotY: -Math.PI / 2, tarp: 'stripedBlue' },
        ];

  const mainW = variant === 'grosir' ? 11.4 : 15.8;
  const mainD = variant === 'grosir' ? 9.4 : 13.8;

  return (
    <group scale={scale}>
      <AssetModelLoader
        assetId="building_pasar"
        quality={quality}
        castShadow={shadows}
        overrideFootprint={
          variant === 'grosir' ? { width: 11.4, depth: 9.4, height: 5.0 } : undefined
        }
        enableLod={enableLod}
        playerPosRef={playerPosRef}
        worldPosition={worldPosition}
      >
        {/* Lantai Paving Pasar Bertepi */}
        <mesh position={[0, 0.08, 0]} material={pavingMat} receiveShadow>
          <boxGeometry args={[mainW, 0.16, mainD]} />
        </mesh>

        {/* Los Utama Pasar Berkerangka Kayu */}
        <group position={[0, 0.16, variant === 'grosir' ? -1.1 : -2.6]}>
          {[
            [-4.6, -2.5],
            [0, -2.5],
            [4.6, -2.5],
            [-4.6, 2.5],
            [0, 2.5],
            [4.6, 2.5],
          ].map(([px, pz], idx) => (
            <group key={idx} position={[px, 0, pz]}>
              <mesh position={[0, 1.7, 0]} material={woodMat} castShadow={shadows}>
                <boxGeometry args={[0.24, 3.4, 0.24]} />
              </mesh>
              {/* Penyangga siku diagonal pada balok atap depan */}
              {pz > 0 && px !== 4.6 && (
                <mesh position={[0.42, 2.95, 0]} rotation={[0, 0, -0.75]} material={woodMat}>
                  <boxGeometry args={[0.12, 0.9, 0.12]} />
                </mesh>
              )}
              {pz > 0 && px !== -4.6 && (
                <mesh position={[-0.42, 2.95, 0]} rotation={[0, 0, 0.75]} material={woodMat}>
                  <boxGeometry args={[0.12, 0.9, 0.12]} />
                </mesh>
              )}
            </group>
          ))}

          {/* Balok melintang depan & belakang los */}
          <mesh position={[0, 3.3, 2.5]} material={woodMat} castShadow={shadows}>
            <boxGeometry args={[9.5, 0.2, 0.2]} />
          </mesh>
          <mesh position={[0, 3.3, -2.5]} material={woodMat}>
            <boxGeometry args={[9.5, 0.2, 0.2]} />
          </mesh>

          {/* Dinding belakang setengah + meja los tengah berisi dagangan */}
          <mesh position={[0, 1.05, -2.5]} material={creamMat} receiveShadow>
            <boxGeometry args={[9.2, 2.1, 0.22]} />
          </mesh>
          <mesh position={[-2.2, 0.48, 0]} material={woodMat} castShadow={shadows}>
            <boxGeometry args={[3.4, 0.88, 1.4]} />
          </mesh>
          <mesh position={[2.2, 0.48, 0]} material={woodMat} castShadow={shadows}>
            <boxGeometry args={[3.4, 0.88, 1.4]} />
          </mesh>
          {/* Peti sayur/buah di atas meja los utama */}
          {[-3.1, -1.3, 1.3, 3.1].map((gx, idx) => (
            <mesh
              key={idx}
              position={[gx, 1.04, 0]}
              material={idx % 2 === 0 ? greenGoodsMat : orangeGoodsMat}
            >
              <boxGeometry args={[1.15, 0.26, 0.95]} />
            </mesh>
          ))}

          {/* Atap Pelana Los Utama + Lisplang + Nok Gelap */}
          <mesh position={[0, 3.9, -1.4]} rotation={[-0.38, 0, 0]} material={roofMat} castShadow={shadows}>
            <boxGeometry args={[10.5, 0.22, 3.65]} />
          </mesh>
          <mesh position={[0, 3.9, 1.4]} rotation={[0.38, 0, 0]} material={roofMat} castShadow={shadows}>
            <boxGeometry args={[10.5, 0.22, 3.65]} />
          </mesh>
          <mesh position={[0, 4.55, 0]} material={roofDarkMat}>
            <boxGeometry args={[10.6, 0.22, 0.36]} />
          </mesh>

          {/* Kanopi Samping Kuning Hangat */}
          <mesh position={[-5.9, 3.02, 0]} rotation={[0, 0, 0.3]} material={yellowTarp} castShadow={shadows}>
            <boxGeometry args={[2.15, 0.12, 5.4]} />
          </mesh>

          {/* Bohlam Gantung di Bawah Atap Los */}
          {[-3.2, 0, 3.2].map((lx, idx) => (
            <group key={idx} position={[lx, 3.15, 2.35]}>
              <mesh position={[0, 0.14, 0]} material={darkWoodMat}>
                <cylinderGeometry args={[0.02, 0.02, 0.28, 5]} />
              </mesh>
              <mesh position={[0, -0.04, 0]} material={lampMat}>
                <sphereGeometry args={[0.16, 6, 6]} />
              </mesh>
            </group>
          ))}

          {/* Untaian Cabai, Bawang & Pisang Gantung di Cucuran Atap Los */}
          {[-3.9, -1.7, 1.6, 3.9].map((hx, idx) => (
            <mesh
              key={idx}
              position={[hx, 2.95, 2.48]}
              material={idx % 3 === 0 ? redTarp : idx % 3 === 1 ? pinkOnionMat : yellowTarp}
            >
              <coneGeometry args={[0.16, 0.48, 5]} />
            </mesh>
          ))}
        </group>

        {/* Deretan Tenda Lapak Warna-Warni */}
        {stalls.map((st, idx) => {
          const primaryTarp =
            st.tarp === 'red' || st.tarp === 'stripedRed'
              ? redTarp
              : st.tarp === 'yellow'
                ? yellowTarp
                : blueTarp;
          const isStriped = st.tarp === 'stripedRed' || st.tarp === 'stripedBlue';

          return (
            <group key={idx} position={[st.x, 0.16, st.z]} rotation={[0, st.rotY, 0]}>
              {/* 4 Tiang Kayu Lapak + Palang Atas */}
              {[
                [-1.35, -1.0],
                [1.35, -1.0],
                [-1.35, 1.0],
                [1.35, 1.0],
              ].map(([px, pz], pIdx) => (
                <mesh key={pIdx} position={[px, 1.15, pz]} material={woodMat} castShadow={shadows}>
                  <boxGeometry args={[0.14, 2.3, 0.14]} />
                </mesh>
              ))}
              <mesh position={[0, 2.15, 1.0]} material={woodMat}>
                <boxGeometry args={[2.84, 0.1, 0.1]} />
              </mesh>

              {/* Meja Dagang & 3 Peti Sayur/Buah/Bumbu Berwarna */}
              <mesh position={[0, 0.55, -0.12]} material={woodMat} castShadow={shadows} receiveShadow>
                <boxGeometry args={[2.56, 0.72, 1.18]} />
              </mesh>
              <mesh position={[-0.78, 1.02, -0.12]} material={greenGoodsMat}>
                <boxGeometry args={[0.72, 0.28, 0.84]} />
              </mesh>
              <mesh position={[0.0, 1.02, -0.12]} material={orangeGoodsMat}>
                <boxGeometry args={[0.72, 0.28, 0.84]} />
              </mesh>
              <mesh position={[0.78, 1.02, -0.12]} material={idx % 2 === 0 ? redTarp : yellowTarp}>
                <boxGeometry args={[0.72, 0.28, 0.84]} />
              </mesh>

              {/* Untaian Cabai/Bawang Putih/Bawang Merah di Balok Depan Lapak */}
              {[-0.85, -0.25, 0.35, 0.9].map((gx, gIdx) => (
                <mesh
                  key={gIdx}
                  position={[gx, 1.92, 1.02]}
                  material={
                    gIdx % 3 === 0 ? redTarp : gIdx % 3 === 1 ? creamMat : pinkOnionMat
                  }
                >
                  <coneGeometry args={[0.11, 0.36, 5]} />
                </mesh>
              ))}

              {/* Keranjang Anyaman, Karung & Bangku Kayu Pedagang */}
              <mesh position={[-1.08, 0.34, 0.84]} material={basketMat} castShadow={shadows}>
                <cylinderGeometry args={[0.28, 0.22, 0.62, 7]} />
              </mesh>
              <mesh position={[1.08, 0.32, 0.82]} material={creamMat}>
                <cylinderGeometry args={[0.25, 0.29, 0.58, 7]} />
              </mesh>
              <mesh position={[0, 0.24, 0.84]} material={darkWoodMat}>
                <boxGeometry args={[0.52, 0.42, 0.36]} />
              </mesh>

              {/* Kanopi Tenda Miring (dengan 4 garis belang rapi bila striped) */}
              <mesh position={[0, 2.38, 0]} rotation={[0.16, 0, 0]} material={primaryTarp} castShadow={shadows}>
                <boxGeometry args={[3.18, 0.12, 2.55]} />
              </mesh>
              {isStriped &&
                [-1.12, -0.38, 0.38, 1.12].map((sx, sIdx) => (
                  <mesh key={sIdx} position={[sx, 2.43, 0]} rotation={[0.16, 0, 0]} material={creamMat}>
                    <boxGeometry args={[0.32, 0.08, 2.52]} />
                  </mesh>
                ))}
              {/* Rumbai Depan Tenda */}
              <mesh position={[0, 2.08, 1.24]} material={primaryTarp}>
                <boxGeometry args={[3.14, 0.22, 0.06]} />
              </mesh>
            </group>
          );
        })}

        {/* Tiang Lampu Kayu Sudut Pasar Bertudung */}
        <group position={[-mainW / 2 + 0.9, 0.16, -mainD / 2 + 1.2]}>
          <mesh position={[0, 2.1, 0]} material={darkWoodMat} castShadow={shadows}>
            <boxGeometry args={[0.18, 4.2, 0.18]} />
          </mesh>
          <mesh position={[0.45, 4.0, 0]} material={darkWoodMat}>
            <boxGeometry args={[0.9, 0.14, 0.14]} />
          </mesh>
          <mesh position={[0.8, 3.85, 0]} material={darkWoodMat}>
            <coneGeometry args={[0.28, 0.2, 6]} />
          </mesh>
          <mesh position={[0.8, 3.66, 0]} material={lampMat}>
            <sphereGeometry args={[0.18, 6, 6]} />
          </mesh>
        </group>
      </AssetModelLoader>

      <BuildingSignboard
        title={title}
        subtitle={subtitle}
        position={[0, 4.95, variant === 'grosir' ? 4.2 : 5.8]}
        width={4.8}
        height={0.9}
        variant="wood"
        isNight={isNight}
      />
    </group>
  );
};
