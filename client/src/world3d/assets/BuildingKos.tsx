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

interface BuildingKosProps {
  quality: GraphicsQuality;
  isNight: boolean;
  wallColor?: string;
  units?: 1 | 3;
  hasAc?: boolean;
  scale?: number;
  enableLod?: boolean;
  playerPosRef?: React.MutableRefObject<THREE.Vector3>;
  worldPosition?: [number, number, number];
}

const PASTEL_PALETTES = ['#7ECBA1', '#F0958D', '#F2CB6E'] as const;

/**
 * Rumah Kos Pastel Low-Poly (Batch 2).
 * Komponen sesuai referensi: dinding pastel (mint/pink/kuning), atap genteng terakota pelana,
 * sekat teras pendek berplint abu-abu, pintu panel kayu bergagang & ventilasi 2 kotak di atasnya,
 * jendela 4 kotak berpalang kusen, keset & pot tanaman pintu, lampu teras bertudung hangat,
 * jemuran baju besi bertungkai-T, tong air biru berbingkai gelap, dan pagar bambu berpalang samping.
 */
export const BuildingKos: React.FC<BuildingKosProps> = ({
  quality,
  isNight,
  wallColor,
  units = 1,
  hasAc = false,
  scale = 1,
  enableLod = false,
  playerPosRef,
  worldPosition,
}) => {
  const shadows = quality !== 'low';

  const pavingMat = getPaletteMaterial('paving_stone');
  const plinthMat = getPaletteMaterial('wall_plinth_grey');
  const roofMat = getPaletteMaterial('roof_terracotta');
  const roofDarkMat = getPaletteMaterial('roof_terracotta_dark');
  const woodMat = getPaletteMaterial('wood_dark');
  const bambooMat = getPaletteMaterial('bamboo_light');
  const blueMat = getPaletteMaterial('tarp_blue');
  const steelMat = getPaletteMaterial('rail_steel');
  const redShirtMat = getPaletteMaterial('tarp_red');
  const yellowShirtMat = getPaletteMaterial('tarp_yellow');
  const foliageMat = getPaletteMaterial('foliage_bright', { flatShading: true });
  const whiteMat = getPaletteMaterial('flag_white');
  const creamMat = getPaletteMaterial('wall_cream');
  const doormatMat = getPaletteMaterial('trim_bank_blue');
  const windowMat = getWindowMaterial(isNight);
  const lampMat = getLampMaterial(isNight);

  const unitList = units === 3 ? [-3.4, 0, 3.4] : [0];
  const unitW = units === 3 ? 3.4 : 4.8;
  const totalW = unitList.length * unitW;

  const gableGeom = useMemo(() => {
    const shape = new THREE.Shape();
    // x_local = -z_world; y_local = y_world
    shape.moveTo(2.36, 2.75);
    shape.lineTo(-1.16, 2.75);
    shape.lineTo(-1.16, 3.08);
    shape.lineTo(0.25, 3.72);
    shape.closePath();
    const geom = new THREE.ExtrudeGeometry(shape, { depth: totalW - 0.12, bevelEnabled: false });
    geom.translate(0, 0, -(totalW - 0.12) / 2);
    return geom;
  }, [totalW]);

  return (
    <group scale={scale}>
      <AssetModelLoader
        assetId="building_kos"
        quality={quality}
        castShadow={shadows}
        enableLod={enableLod}
        playerPosRef={playerPosRef}
        worldPosition={worldPosition}
      >
        {/* Pelataran Teras Berundak Tepat di Dalam Footprint 5.6 x 5.4 */}
        <mesh position={[0, 0.1, 0]} material={pavingMat} receiveShadow>
          <boxGeometry args={[totalW + 0.8, 0.2, 5.4]} />
        </mesh>

        {/* Unit-Unit Kos Pastel */}
        {unitList.map((ux, idx) => {
          const wallHex = wallColor && units === 1 ? wallColor : PASTEL_PALETTES[idx % 3];
          const unitWallMat = getCustomColorMaterial(wallHex);
          const halfU = unitW / 2;

          return (
            <group key={idx} position={[ux, 0.2, -0.1]}>
              {/* Plint & Dinding Pastel */}
              <mesh position={[0, 0.18, -0.5]} material={plinthMat} receiveShadow>
                <boxGeometry args={[unitW, 0.36, 3.6]} />
              </mesh>
              <mesh position={[0, 1.5, -0.5]} material={unitWallMat} castShadow={shadows} receiveShadow>
                <boxGeometry args={[unitW - 0.04, 2.3, 3.5]} />
              </mesh>

              {/* Sekat Teras Pendek Pastel */}
              <mesh position={[-halfU + 0.12, 0.48, 1.8]} material={unitWallMat} castShadow={shadows}>
                <boxGeometry args={[0.18, 0.96, 1.1]} />
              </mesh>
              <mesh position={[halfU * 0.35, 0.48, 2.32]} material={unitWallMat} castShadow={shadows}>
                <boxGeometry args={[unitW * 0.52, 0.96, 0.18]} />
              </mesh>

              {/* Pintu Kayu + Gagang Perak + Ventilasi 2 Kotak di Atas Pintu */}
              <mesh position={[-unitW * 0.22, 1.08, 1.27]} material={woodMat}>
                <boxGeometry args={[0.92, 1.98, 0.1]} />
              </mesh>
              <mesh position={[-unitW * 0.22 + 0.32, 1.06, 1.33]} material={steelMat}>
                <boxGeometry args={[0.1, 0.06, 0.05]} />
              </mesh>
              {[-0.22, 0.22].map((vx, vIdx) => (
                <mesh key={vIdx} position={[-unitW * 0.22 + vx, 2.26, 1.27]} material={windowMat}>
                  <boxGeometry args={[0.3, 0.18, 0.08]} />
                </mesh>
              ))}

              {/* Jendela 4 Kotak dengan Palang Kusen (+) */}
              <group position={[unitW * 0.22, 1.4, 1.27]}>
                <mesh material={woodMat}>
                  <boxGeometry args={[1.15, 1.15, 0.1]} />
                </mesh>
                <mesh position={[0, 0, 0.04]} material={windowMat}>
                  <boxGeometry args={[0.92, 0.92, 0.06]} />
                </mesh>
                <mesh position={[0, 0, 0.08]} material={woodMat}>
                  <boxGeometry args={[0.08, 0.94, 0.04]} />
                </mesh>
                <mesh position={[0, 0, 0.08]} material={woodMat}>
                  <boxGeometry args={[0.94, 0.08, 0.04]} />
                </mesh>
              </group>

              {/* Keset & Pot Tanaman Kecil di Depan Pintu */}
              <mesh position={[-unitW * 0.22, 0.03, 1.72]} material={doormatMat}>
                <boxGeometry args={[0.72, 0.04, 0.44]} />
              </mesh>
              <group position={[0.04, 0, 1.52]}>
                <mesh position={[0, 0.16, 0]} material={creamMat}>
                  <boxGeometry args={[0.28, 0.28, 0.28]} />
                </mesh>
                <mesh position={[0, 0.4, 0]} material={foliageMat}>
                  <icosahedronGeometry args={[0.22, 0]} />
                </mesh>
              </group>

              {/* Lampu Teras Bertudung Hangat */}
              <group position={[0, 2.48, 1.66]}>
                <mesh position={[0, 0.06, 0]} material={woodMat}>
                  <coneGeometry args={[0.2, 0.12, 6]} />
                </mesh>
                <mesh position={[0, -0.02, 0]} material={lampMat}>
                  <sphereGeometry args={[0.1, 6, 6]} />
                </mesh>
              </group>

              {/* Jemuran Baju Besi Bertungkai-T + Gantungan Baju */}
              <group position={[unitW * 0.24, 0, 1.84]}>
                <mesh position={[0, 0.92, 0]} material={steelMat}>
                  <boxGeometry args={[1.05, 0.05, 0.05]} />
                </mesh>
                <mesh position={[-0.48, 0.46, 0]} material={steelMat}>
                  <boxGeometry args={[0.05, 0.92, 0.05]} />
                </mesh>
                <mesh position={[0.48, 0.46, 0]} material={steelMat}>
                  <boxGeometry args={[0.05, 0.92, 0.05]} />
                </mesh>
                <mesh position={[-0.48, 0.03, 0]} material={steelMat}>
                  <boxGeometry args={[0.06, 0.05, 0.42]} />
                </mesh>
                <mesh position={[0.48, 0.03, 0]} material={steelMat}>
                  <boxGeometry args={[0.06, 0.05, 0.42]} />
                </mesh>
                {/* Kaus Biru/Kuning & Merah Berbahu */}
                <mesh position={[-0.2, 0.68, 0]} material={idx % 2 === 0 ? blueMat : yellowShirtMat}>
                  <boxGeometry args={[0.28, 0.42, 0.08]} />
                </mesh>
                <mesh position={[-0.2, 0.8, 0]} material={idx % 2 === 0 ? blueMat : yellowShirtMat}>
                  <boxGeometry args={[0.44, 0.14, 0.08]} />
                </mesh>
                <mesh position={[0.2, 0.68, 0]} material={redShirtMat}>
                  <boxGeometry args={[0.28, 0.42, 0.08]} />
                </mesh>
                <mesh position={[0.2, 0.8, 0]} material={redShirtMat}>
                  <boxGeometry args={[0.44, 0.14, 0.08]} />
                </mesh>
              </group>
            </group>
          );
        })}

        {/* Atap Pelana Genteng Terakota Menerus */}
        <mesh
          geometry={gableGeom}
          position={[0, 0, -0.1]}
          rotation={[0, Math.PI / 2, 0]}
          material={creamMat}
          castShadow={shadows}
        />
        <mesh position={[0, 3.25, -1.35]} rotation={[-0.44, 0, 0]} material={roofMat} castShadow={shadows}>
          <boxGeometry args={[totalW + 0.7, 0.22, 2.75]} />
        </mesh>
        <mesh position={[0, 3.25, 0.95]} rotation={[0.4, 0, 0]} material={roofMat} castShadow={shadows}>
          <boxGeometry args={[totalW + 0.7, 0.22, 3.35]} />
        </mesh>
        <mesh position={[0, 3.85, -0.25]} material={roofDarkMat}>
          <boxGeometry args={[totalW + 0.8, 0.18, 0.3]} />
        </mesh>

        {/* Tong Air Biru Berbingkai Gelap + Pagar Bambu Berpalang Samping */}
        <group position={[-totalW / 2 - 0.16, 0.2, 1.75]}>
          <mesh position={[0, 0.4, 0]} material={blueMat} castShadow={shadows}>
            <cylinderGeometry args={[0.26, 0.24, 0.8, 8]} />
          </mesh>
          <mesh position={[0, 0.72, 0]} material={steelMat}>
            <cylinderGeometry args={[0.27, 0.27, 0.07, 8]} />
          </mesh>
        </group>
        <group position={[-totalW / 2 - 0.26, 0.2, 0.4]}>
          {[-0.85, -0.28, 0.28, 0.85].map((bz, idx) => (
            <mesh key={idx} position={[0, 0.48, bz]} material={bambooMat}>
              <cylinderGeometry args={[0.045, 0.045, 0.96, 5]} />
            </mesh>
          ))}
          <mesh position={[0, 0.32, 0]} material={bambooMat}>
            <boxGeometry args={[0.07, 0.08, 1.9]} />
          </mesh>
          <mesh position={[0, 0.74, 0]} material={bambooMat}>
            <boxGeometry args={[0.07, 0.08, 1.9]} />
          </mesh>
        </group>
        <mesh position={[totalW / 2 + 0.12, 0.52, 1.85]} material={foliageMat}>
          <icosahedronGeometry args={[0.32, 0]} />
        </mesh>

        {/* Unit AC Opsional */}
        {hasAc && (
          <mesh position={[totalW / 2 + 0.1, 2.1, -0.3]} material={whiteMat}>
            <boxGeometry args={[0.26, 0.46, 0.68]} />
          </mesh>
        )}
      </AssetModelLoader>
    </group>
  );
};
