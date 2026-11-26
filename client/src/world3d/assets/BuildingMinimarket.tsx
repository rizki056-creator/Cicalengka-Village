import React from 'react';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/game';
import { AssetModelLoader } from './AssetModelLoader';
import { BuildingSignboard } from './BuildingSignboard';
import { getLampMaterial, getPaletteMaterial, getWindowMaterial } from './paletteMaterials';

// Ref: /assets/aistudio/Colourful_Mini-Mart_Isometric_Diorama_361aca69.png

interface BuildingMinimarketProps {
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
 * Minimarket Modern Cicalengka Low-Poly (Batch 2).
 * Komponen sesuai referensi: atap datar berparapet abu + unit HVAC atap,
 * pita fasad 3-warna (merah-putih-biru), kanopi merah depan, etalase kaca penuh
 * bermullion dengan pintu kaca ganda + ramp akses & 2 pot tanaman pintu,
 * rak berwarna-warni + meja kasir dual-monitor di dalam, AC samping berkipas,
 * peti biru & 3 tempat sampah pilah (merah-kuning-biru), shelter motor kanan,
 * tiang pylon papan nama kiri, pembatas parkir kuning, dan 2 skuter mini.
 */
export const BuildingMinimarket: React.FC<BuildingMinimarketProps> = ({
  title = 'CICALENGKA MART',
  subtitle = 'BUKA 24 JAM',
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
  const roofMat = getPaletteMaterial('roof_metal_grey');
  const redMat = getPaletteMaterial('trim_mart_red');
  const blueMat = getPaletteMaterial('trim_mart_blue');
  const whiteMat = getPaletteMaterial('flag_white');
  const yellowMat = getPaletteMaterial('trim_gold');
  const canopyMat = getPaletteMaterial('tarp_red');
  const shelfGreenMat = getPaletteMaterial('foliage_bright', { flatShading: true });
  const steelMat = getPaletteMaterial('rail_steel');
  const tireMat = getPaletteMaterial('vehicle_tire');
  const windowMat = getWindowMaterial(isNight);
  const lampMat = getLampMaterial(isNight);

  return (
    <group scale={scale}>
      <AssetModelLoader
        assetId="building_minimarket"
        quality={quality}
        castShadow={shadows}
        enableLod={enableLod}
        playerPosRef={playerPosRef}
        worldPosition={worldPosition}
      >
        {/* Pelataran & Area Parkir Depan Tepat di Dalam Footprint 10.4 x 8.4 */}
        <mesh position={[0, 0.1, 0]} material={pavingMat} receiveShadow>
          <boxGeometry args={[10.4, 0.2, 8.4]} />
        </mesh>

        {/* Massa Bangunan Utama */}
        <mesh position={[0.1, 1.95, -1.45]} material={wallMat} castShadow={shadows} receiveShadow>
          <boxGeometry args={[8.4, 3.5, 4.6]} />
        </mesh>
        {/* Plint Biru Bawah */}
        <mesh position={[0.1, 0.42, -1.45]} material={blueMat}>
          <boxGeometry args={[8.46, 0.44, 4.66]} />
        </mesh>

        {/* Atap Datar + Parapet Tepi + Unit AC Atap + Pita 3-Warna */}
        <mesh position={[0.1, 3.82, -1.45]} material={roofMat} castShadow={shadows}>
          <boxGeometry args={[8.8, 0.26, 5.0]} />
        </mesh>
        <mesh position={[-1.8, 4.2, -1.7]} material={plinthMat}>
          <boxGeometry args={[1.45, 0.5, 1.05]} />
        </mesh>
        <mesh position={[0.1, 3.92, -1.45]} material={redMat}>
          <boxGeometry args={[8.88, 0.24, 5.08]} />
        </mesh>
        <mesh position={[0.1, 3.68, -1.45]} material={whiteMat}>
          <boxGeometry args={[8.88, 0.22, 5.08]} />
        </mesh>
        <mesh position={[0.1, 3.44, -1.45]} material={blueMat}>
          <boxGeometry args={[8.88, 0.24, 5.08]} />
        </mesh>

        {/* Kanopi Depan Merah & Etalase Kaca Penuh Bermullion */}
        <mesh position={[0.1, 3.05, 1.35]} rotation={[0.14, 0, 0]} material={canopyMat} castShadow={shadows}>
          <boxGeometry args={[8.4, 0.16, 1.45]} />
        </mesh>
        <mesh position={[0.1, 1.65, 0.88]} material={windowMat}>
          <boxGeometry args={[7.4, 2.3, 0.08]} />
        </mesh>
        {/* Mullion Vertikal Etalase & Kusen Pintu Kaca Ganda */}
        {[-3.55, -1.85, -0.78, 0.1, 0.98, 2.05, 3.75].map((mx, idx) => (
          <mesh key={idx} position={[mx, 1.65, 0.94]} material={steelMat}>
            <boxGeometry args={[0.08, 2.32, 0.06]} />
          </mesh>
        ))}
        {/* Handle Pintu Kaca Ganda & Ramp Miring Masuk */}
        <mesh position={[-0.04, 1.32, 0.98]} material={whiteMat}>
          <boxGeometry args={[0.04, 0.42, 0.04]} />
        </mesh>
        <mesh position={[0.24, 1.32, 0.98]} material={whiteMat}>
          <boxGeometry args={[0.04, 0.42, 0.04]} />
        </mesh>
        <mesh position={[0.1, 0.24, 1.42]} rotation={[0.18, 0, 0]} material={pavingMat} receiveShadow>
          <boxGeometry args={[1.65, 0.16, 0.72]} />
        </mesh>

        {/* Rak Produk Warna-warni & Meja Kasir Dual Monitor Terlihat di Dalam */}
        {[-2.8, -1.4, 2.8].map((rx, idx) => (
          <mesh
            key={idx}
            position={[rx, 1.25, 0.58]}
            material={idx % 3 === 0 ? redMat : idx % 3 === 1 ? yellowMat : shelfGreenMat}
          >
            <boxGeometry args={[0.72, 1.6, 0.34]} />
          </mesh>
        ))}
        <mesh position={[1.65, 0.82, 0.55]} material={redMat}>
          <boxGeometry args={[1.2, 0.88, 0.46]} />
        </mesh>
        <mesh position={[1.45, 1.42, 0.55]} material={steelMat}>
          <boxGeometry args={[0.35, 0.28, 0.08]} />
        </mesh>
        <mesh position={[1.9, 1.42, 0.55]} material={steelMat}>
          <boxGeometry args={[0.35, 0.28, 0.08]} />
        </mesh>

        {/* 2 Pot Tanaman Pengapit Pintu Masuk */}
        {[-1.35, 1.55].map((px, idx) => (
          <group key={idx} position={[px, 0.2, 1.35]}>
            <mesh position={[0, 0.2, 0]} material={wallMat}>
              <boxGeometry args={[0.38, 0.36, 0.38]} />
            </mesh>
            <mesh position={[0, 0.52, 0]} material={shelfGreenMat}>
              <icosahedronGeometry args={[0.28, 0]} />
            </mesh>
          </group>
        ))}

        {/* Unit AC Outdoor Berkeling Kipas di Dinding Kiri */}
        <group position={[-4.24, 2.4, -1.25]}>
          <mesh material={whiteMat} castShadow={shadows}>
            <boxGeometry args={[0.36, 0.65, 0.92]} />
          </mesh>
          <mesh position={[-0.19, 0, -0.14]} rotation={[0, 0, Math.PI / 2]} material={steelMat}>
            <cylinderGeometry args={[0.22, 0.22, 0.04, 10]} />
          </mesh>
        </group>

        {/* Peti Biru & 3 Tempat Sampah Pilah (Merah - Kuning - Biru) */}
        <mesh position={[-4.35, 0.5, 0.15]} material={blueMat} castShadow={shadows}>
          <boxGeometry args={[0.56, 0.6, 0.56]} />
        </mesh>
        {[
          { x: -3.5, mat: redMat },
          { x: -2.85, mat: yellowMat },
          { x: -2.2, mat: blueMat },
        ].map((bin, idx) => (
          <mesh key={idx} position={[bin.x, 0.56, 1.85]} material={bin.mat} castShadow={shadows}>
            <boxGeometry args={[0.48, 0.72, 0.48]} />
          </mesh>
        ))}

        {/* Shelter Kanopi Parkir Samping Kanan */}
        <group position={[4.62, 0.2, 0.45]}>
          <mesh position={[-0.3, 1.05, -0.8]} material={steelMat}>
            <boxGeometry args={[0.08, 2.1, 0.08]} />
          </mesh>
          <mesh position={[-0.3, 1.05, 0.8]} material={steelMat}>
            <boxGeometry args={[0.08, 2.1, 0.08]} />
          </mesh>
          <mesh position={[0, 2.1, 0]} rotation={[0, 0, -0.15]} material={roofMat} castShadow={shadows}>
            <boxGeometry args={[1.0, 0.1, 2.1]} />
          </mesh>
        </group>

        {/* Tiang Pylon Sign Kiri */}
        <mesh position={[-4.55, 1.75, 2.35]} material={plinthMat} castShadow={shadows}>
          <boxGeometry args={[0.24, 3.1, 0.24]} />
        </mesh>
        <mesh position={[-4.55, 3.35, 2.35]} material={whiteMat}>
          <boxGeometry args={[1.4, 0.9, 0.28]} />
        </mesh>
        <mesh position={[-4.55, 3.7, 2.35]} material={redMat}>
          <boxGeometry args={[1.42, 0.2, 0.3]} />
        </mesh>
        <mesh position={[-4.55, 3.0, 2.35]} material={blueMat}>
          <boxGeometry args={[1.42, 0.2, 0.3]} />
        </mesh>

        {/* Garis Kuning Parkir Motor, Pembatas Ban Kuning & 2 Skuter Mini Detail */}
        {[0.35, 1.75, 3.15].map((lx, idx) => (
          <mesh key={idx} position={[lx, 0.21, 2.85]} rotation={[-Math.PI / 2, 0, 0]} material={yellowMat}>
            <planeGeometry args={[0.14, 2.0]} />
          </mesh>
        ))}
        {[-1.55, -0.35].map((bx, idx) => (
          <mesh key={idx} position={[bx, 0.26, 2.55]} material={yellowMat}>
            <boxGeometry args={[0.92, 0.12, 0.2]} />
          </mesh>
        ))}
        {[
          { x: 1.05, mat: redMat },
          { x: 2.45, mat: blueMat },
        ].map((moto, idx) => (
          <group key={idx} position={[moto.x, 0.2, 2.75]} rotation={[0, 0.2, 0]}>
            <mesh position={[0, 0.36, 0.08]} material={moto.mat} castShadow={shadows}>
              <boxGeometry args={[0.4, 0.38, 1.15]} />
            </mesh>
            <mesh position={[0, 0.62, -0.15]} material={tireMat}>
              <boxGeometry args={[0.32, 0.14, 0.56]} />
            </mesh>
            <mesh position={[0, 0.78, 0.42]} rotation={[-0.2, 0, 0]} material={moto.mat}>
              <boxGeometry args={[0.3, 0.48, 0.16]} />
            </mesh>
            <mesh position={[0, 1.02, 0.38]} material={steelMat}>
              <boxGeometry args={[0.56, 0.06, 0.08]} />
            </mesh>
            <mesh position={[0, 0.86, 0.5]} material={lampMat}>
              <boxGeometry args={[0.16, 0.12, 0.06]} />
            </mesh>
            <mesh position={[0, 0.18, -0.44]} rotation={[0, 0, Math.PI / 2]} material={tireMat}>
              <cylinderGeometry args={[0.18, 0.18, 0.14, 8]} />
            </mesh>
            <mesh position={[0, 0.18, 0.44]} rotation={[0, 0, Math.PI / 2]} material={tireMat}>
              <cylinderGeometry args={[0.18, 0.18, 0.14, 8]} />
            </mesh>
          </group>
        ))}
      </AssetModelLoader>

      <BuildingSignboard
        title={title}
        subtitle={subtitle}
        position={[0.1, 4.12, 1.18]}
        width={4.6}
        height={0.95}
        variant="mart"
        isNight={isNight}
      />
    </group>
  );
};
