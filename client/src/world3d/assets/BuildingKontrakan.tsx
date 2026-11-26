import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/game';
import { AssetModelLoader } from './AssetModelLoader';
import {
  getCustomColorMaterial,
  getLampMaterial,
  getPaletteMaterial,
  getWindowMaterial,
} from './paletteMaterials';

// Ref: /assets/aistudio/Isometric_Pastel_Boarding_House_Row_6c3d8d56.png

interface BuildingKontrakanProps {
  quality: GraphicsQuality;
  isNight: boolean;
  wallColor?: string;
  hasAc?: boolean;
  hasSecondFloor?: boolean;
  scale?: number;
  enableLod?: boolean;
  playerPosRef?: React.MutableRefObject<THREE.Vector3>;
  worldPosition?: [number, number, number];
}

/**
 * Rumah Kontrakan Asri Low-Poly (Batch 2).
 * Mengacu pada deretan hunian pastel di referensi: pondasi paving berundak,
 * dinding pastel hangat, sekat teras berplint abu-abu, atap pelana genteng terakota,
 * pintu kayu bergagang + ventilasi 2 kotak, jendela 4 kotak berpalang kusen,
 * keset & pot tanaman pintu, lampu teras bertudung hangat, jemuran baju bertungkai-T,
 * tong air biru berbingkai, dan pagar bambu berpalang.
 */
export const BuildingKontrakan: React.FC<BuildingKontrakanProps> = ({
  quality,
  isNight,
  wallColor = '#F2CB6E',
  hasAc = false,
  hasSecondFloor = false,
  scale = 1,
  enableLod = false,
  playerPosRef,
  worldPosition,
}) => {
  const shadows = quality !== 'low';

  const pavingMat = getPaletteMaterial('paving_stone');
  const plinthMat = getPaletteMaterial('wall_plinth_grey');
  const wallMat = getCustomColorMaterial(wallColor);
  const roofMat = getPaletteMaterial('roof_terracotta');
  const roofDarkMat = getPaletteMaterial('roof_terracotta_dark');
  const woodMat = getPaletteMaterial('wood_dark');
  const warmWoodMat = getPaletteMaterial('wood_warm');
  const bambooMat = getPaletteMaterial('bamboo_light');
  const blueMat = getPaletteMaterial('tarp_blue');
  const steelMat = getPaletteMaterial('rail_steel');
  const yellowShirtMat = getPaletteMaterial('tarp_yellow');
  const redShirtMat = getPaletteMaterial('tarp_red');
  const foliageMat = getPaletteMaterial('foliage_bright', { flatShading: true });
  const whiteMat = getPaletteMaterial('flag_white');
  const creamMat = getPaletteMaterial('wall_cream');
  const doormatMat = getPaletteMaterial('trim_bank_blue');
  const windowMat = getWindowMaterial(isNight);
  const lampMat = getLampMaterial(isNight);

  const wallH = hasSecondFloor ? 4.4 : 2.55;

  const gableGeom = useMemo(() => {
    const shape = new THREE.Shape();
    // x_local = -z_world; y_local = y_world
    shape.moveTo(2.74, wallH + 0.5);
    shape.lineTo(-1.44, wallH + 0.5);
    shape.lineTo(-1.44, wallH + 0.96);
    shape.lineTo(0.15, wallH + 1.62);
    shape.closePath();
    const geom = new THREE.ExtrudeGeometry(shape, { depth: 5.56, bevelEnabled: false });
    geom.translate(0, 0, -5.56 / 2);
    return geom;
  }, [wallH]);

  return (
    <group scale={scale}>
      <AssetModelLoader
        assetId="building_kontrakan"
        quality={quality}
        castShadow={shadows}
        enableLod={enableLod}
        playerPosRef={playerPosRef}
        worldPosition={worldPosition}
      >
        {/* Pelataran Teras Berundak Tepat di Dalam Footprint 6.6 x 6.4 */}
        <mesh position={[0, 0.1, -0.05]} material={pavingMat} receiveShadow>
          <boxGeometry args={[6.6, 0.2, 6.2]} />
        </mesh>
        <mesh position={[-1.05, 0.12, 2.9]} material={pavingMat}>
          <boxGeometry args={[1.65, 0.14, 0.5]} />
        </mesh>

        {/* Plint Abu & Dinding Utama */}
        <mesh position={[0, 0.36, -0.65]} material={plinthMat} receiveShadow>
          <boxGeometry args={[5.8, 0.36, 4.3]} />
        </mesh>
        <mesh position={[0, 0.54 + wallH / 2, -0.65]} material={wallMat} castShadow={shadows} receiveShadow>
          <boxGeometry args={[5.6, wallH, 4.15]} />
        </mesh>

        {/* Tiang Teras Kayu & Sekat Dinding Pendek Berplint */}
        <mesh position={[-2.65, 1.65, 2.45]} material={warmWoodMat} castShadow={shadows}>
          <boxGeometry args={[0.2, 2.9, 0.2]} />
        </mesh>
        <mesh position={[2.65, 1.65, 2.45]} material={warmWoodMat} castShadow={shadows}>
          <boxGeometry args={[0.2, 2.9, 0.2]} />
        </mesh>
        <mesh position={[1.15, 0.65, 2.6]} material={wallMat} castShadow={shadows}>
          <boxGeometry args={[2.9, 0.9, 0.2]} />
        </mesh>
        <mesh position={[-2.75, 0.65, 1.98]} material={wallMat} castShadow={shadows}>
          <boxGeometry args={[0.2, 0.9, 1.35]} />
        </mesh>

        {/* Pintu Kayu Panel + Gagang Perak + Ventilasi 2 Kotak */}
        <mesh position={[-1.25, 1.24, 1.46]} material={woodMat}>
          <boxGeometry args={[1.05, 2.04, 0.12]} />
        </mesh>
        <mesh position={[-0.86, 1.22, 1.53]} material={steelMat}>
          <boxGeometry args={[0.12, 0.06, 0.05]} />
        </mesh>
        {[-1.5, -1.0].map((vx, idx) => (
          <mesh key={idx} position={[vx, 2.42, 1.46]} material={windowMat}>
            <boxGeometry args={[0.36, 0.2, 0.08]} />
          </mesh>
        ))}

        {/* Jendela 4 Kotak dengan Palang Kusen (+) */}
        <group position={[1.15, 1.55, 1.46]}>
          <mesh material={woodMat}>
            <boxGeometry args={[1.45, 1.25, 0.12]} />
          </mesh>
          <mesh position={[0, 0, 0.05]} material={windowMat}>
            <boxGeometry args={[1.18, 1.0, 0.06]} />
          </mesh>
          <mesh position={[0, 0, 0.09]} material={woodMat}>
            <boxGeometry args={[0.09, 1.02, 0.04]} />
          </mesh>
          <mesh position={[0, 0, 0.09]} material={woodMat}>
            <boxGeometry args={[1.2, 0.09, 0.04]} />
          </mesh>
        </group>

        {hasSecondFloor && (
          <group position={[0, 3.65, 1.48]}>
            <mesh material={woodMat}>
              <boxGeometry args={[2.35, 1.15, 0.12]} />
            </mesh>
            <mesh position={[0, 0, 0.05]} material={windowMat}>
              <boxGeometry args={[2.1, 0.94, 0.06]} />
            </mesh>
            <mesh position={[0, 0, 0.09]} material={woodMat}>
              <boxGeometry args={[0.09, 0.96, 0.04]} />
            </mesh>
          </group>
        )}

        {/* Keset & Pot Tanaman Kecil Teras */}
        <mesh position={[-1.25, 0.21, 2.05]} material={doormatMat}>
          <boxGeometry args={[0.84, 0.04, 0.48]} />
        </mesh>
        <group position={[-0.2, 0.2, 1.72]}>
          <mesh position={[0, 0.16, 0]} material={creamMat}>
            <boxGeometry args={[0.32, 0.3, 0.32]} />
          </mesh>
          <mesh position={[0, 0.42, 0]} material={foliageMat}>
            <icosahedronGeometry args={[0.26, 0]} />
          </mesh>
        </group>

        {/* Atap Pelana Genteng Terakota */}
        <mesh
          geometry={gableGeom}
          rotation={[0, Math.PI / 2, 0]}
          material={wallMat}
          castShadow={shadows}
        />
        <mesh position={[0, wallH + 1.15, -1.4]} rotation={[-0.42, 0, 0]} material={roofMat} castShadow={shadows}>
          <boxGeometry args={[6.4, 0.24, 3.3]} />
        </mesh>
        <mesh position={[0, wallH + 1.15, 1.1]} rotation={[0.38, 0, 0]} material={roofMat} castShadow={shadows}>
          <boxGeometry args={[6.4, 0.24, 3.6]} />
        </mesh>
        <mesh position={[0, wallH + 1.75, -0.15]} material={roofDarkMat}>
          <boxGeometry args={[6.5, 0.2, 0.32]} />
        </mesh>

        {/* Lampu Teras Bertudung Hangat */}
        <group position={[-0.1, 2.55, 1.92]}>
          <mesh position={[0, 0.06, 0]} material={woodMat}>
            <coneGeometry args={[0.22, 0.14, 6]} />
          </mesh>
          <mesh position={[0, -0.03, 0]} material={lampMat}>
            <sphereGeometry args={[0.11, 6, 6]} />
          </mesh>
        </group>

        {/* Jemuran Baju Bertungkai-T di Teras Kanan */}
        <group position={[1.4, 0.2, 2.0]}>
          <mesh position={[0, 0.92, 0]} material={steelMat}>
            <boxGeometry args={[1.2, 0.05, 0.05]} />
          </mesh>
          <mesh position={[-0.55, 0.46, 0]} material={steelMat}>
            <boxGeometry args={[0.05, 0.92, 0.05]} />
          </mesh>
          <mesh position={[0.55, 0.46, 0]} material={steelMat}>
            <boxGeometry args={[0.05, 0.92, 0.05]} />
          </mesh>
          <mesh position={[-0.55, 0.03, 0]} material={steelMat}>
            <boxGeometry args={[0.06, 0.05, 0.44]} />
          </mesh>
          <mesh position={[0.55, 0.03, 0]} material={steelMat}>
            <boxGeometry args={[0.06, 0.05, 0.44]} />
          </mesh>
          <mesh position={[-0.22, 0.68, 0]} material={yellowShirtMat}>
            <boxGeometry args={[0.3, 0.44, 0.08]} />
          </mesh>
          <mesh position={[-0.22, 0.8, 0]} material={yellowShirtMat}>
            <boxGeometry args={[0.46, 0.14, 0.08]} />
          </mesh>
          <mesh position={[0.22, 0.68, 0]} material={redShirtMat}>
            <boxGeometry args={[0.3, 0.44, 0.08]} />
          </mesh>
          <mesh position={[0.22, 0.8, 0]} material={redShirtMat}>
            <boxGeometry args={[0.46, 0.14, 0.08]} />
          </mesh>
        </group>

        {/* Tong Air Biru Berbingkai Gelap & Pagar Bambu Berpalang */}
        <group position={[-2.95, 0.2, 2.05]}>
          <mesh position={[0, 0.42, 0]} material={blueMat} castShadow={shadows}>
            <cylinderGeometry args={[0.27, 0.25, 0.84, 8]} />
          </mesh>
          <mesh position={[0, 0.76, 0]} material={steelMat}>
            <cylinderGeometry args={[0.28, 0.28, 0.07, 8]} />
          </mesh>
        </group>
        <group position={[3.05, 0.2, -0.05]}>
          {[-1.35, -0.45, 0.45, 1.35].map((bz, idx) => (
            <mesh key={idx} position={[0, 0.48, bz]} material={bambooMat}>
              <cylinderGeometry args={[0.05, 0.05, 0.96, 5]} />
            </mesh>
          ))}
          <mesh position={[0, 0.3, 0]} material={bambooMat}>
            <boxGeometry args={[0.08, 0.08, 3.0]} />
          </mesh>
          <mesh position={[0, 0.72, 0]} material={bambooMat}>
            <boxGeometry args={[0.08, 0.08, 3.0]} />
          </mesh>
        </group>

        {hasAc && (
          <mesh position={[2.95, 2.25, -0.45]} material={whiteMat}>
            <boxGeometry args={[0.28, 0.48, 0.7]} />
          </mesh>
        )}
      </AssetModelLoader>
    </group>
  );
};
