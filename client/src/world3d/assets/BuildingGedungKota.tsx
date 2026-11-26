import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/game';
import { BuildingSignboard } from './BuildingSignboard';
import {
  getCustomColorMaterial,
  getLampMaterial,
  getPaletteMaterial,
  getWindowMaterial,
  type PaletteToken,
} from './paletteMaterials';

export type UrbanBuildingStyle = 'office' | 'mall' | 'apartment' | 'campus';

interface BuildingGedungKotaProps {
  title: string;
  subtitle?: string;
  quality: GraphicsQuality;
  isNight: boolean;
  style?: UrbanBuildingStyle;
  floors?: 2 | 3 | 4 | 5;
  width?: number;
  depth?: number;
  wallColor?: string;
  accentToken?: PaletteToken;
  hasPlazaCanopy?: boolean;
}

/**
 * Bangunan Perkotaan Multi-Lantai Low-Poly untuk memperkaya Bandung, Rancaekek, dan Nagreg.
 * Pivot selalu bertumpu pada y = 0.
 */
export const BuildingGedungKota: React.FC<BuildingGedungKotaProps> = React.memo(({
  title,
  subtitle = 'PUSAT KOTA',
  quality,
  isNight,
  style = 'office',
  floors = 3,
  width = 11,
  depth = 8,
  wallColor,
  accentToken,
  hasPlazaCanopy = true,
}) => {
  const shadows = quality !== 'low';

  const resolvedAccent: PaletteToken =
    accentToken ??
    (style === 'mall'
      ? 'trim_mart_blue'
      : style === 'apartment'
        ? 'roof_terracotta'
        : style === 'campus'
          ? 'trim_colonial_green'
          : 'trim_bank_blue');

  const baseWallColor =
    wallColor ??
    (style === 'mall'
      ? '#F4EFE6'
      : style === 'apartment'
        ? '#E7DDD0'
        : style === 'campus'
          ? '#F5EEDC'
          : '#E2E8F0');

  const plinthMat = getPaletteMaterial('wall_plinth_grey');
  const pavingMat = getPaletteMaterial('paving_stone');
  const wallMat = getCustomColorMaterial(baseWallColor, { roughness: 0.78 });
  const accentMat = getPaletteMaterial(resolvedAccent);
  const concreteMat = getPaletteMaterial('concrete_grey');
  const roofMat = getPaletteMaterial(
    style === 'campus' || style === 'apartment' ? 'roof_terracotta' : 'roof_metal_grey'
  );
  const darkMetalMat = getPaletteMaterial('vehicle_bumper_dark');
  const windowMat = getWindowMaterial(isNight);
  const lampMat = getLampMaterial(isNight);

  const floorHeight = 2.65;
  const totalHeight = floors * floorHeight + 0.45;
  const cols = Math.max(2, Math.floor((width - 2.4) / 2.2));

  const windowPositions = useMemo(() => {
    const out: Array<{ key: string; x: number; y: number }> = [];
    for (let f = 1; f < floors; f++) {
      const wy = 0.55 + f * floorHeight + 1.25;
      for (let c = 0; c < cols; c++) {
        const span = width - 3.0;
        const wx = cols === 1 ? 0 : -span / 2 + (c / (cols - 1)) * span;
        out.push({ key: `f${f}_c${c}`, x: wx, y: wy });
      }
    }
    return out;
  }, [cols, floorHeight, floors, width]);

  const sideCols = Math.max(2, Math.floor((depth - 2.2) / 2.4));
  const sideWindows = useMemo(() => {
    const out: Array<{ key: string; z: number; y: number }> = [];
    for (let f = 1; f < floors; f++) {
      const wy = 0.55 + f * floorHeight + 1.25;
      for (let c = 0; c < sideCols; c++) {
        const span = depth - 2.6;
        const wz = sideCols === 1 ? 0 : -span / 2 + (c / (sideCols - 1)) * span;
        out.push({ key: `sf${f}_c${c}`, z: wz, y: wy });
      }
    }
    return out;
  }, [depth, floorHeight, floors, sideCols]);

  const frontZ = depth / 2;

  return (
    <group>
      {/* Plint / Undakan Paving */}
      <mesh position={[0, 0.14, 0.35]} material={pavingMat} receiveShadow>
        <boxGeometry args={[width + 1.4, 0.28, depth + 1.6]} />
      </mesh>
      <mesh position={[0, 0.38, 0]} material={plinthMat} receiveShadow>
        <boxGeometry args={[width + 0.3, 0.28, depth + 0.3]} />
      </mesh>

      {/* Massa Utama Gedung */}
      <mesh
        position={[0, 0.45 + (floors * floorHeight) / 2, 0]}
        material={wallMat}
        castShadow={shadows}
        receiveShadow
      >
        <boxGeometry args={[width, floors * floorHeight, depth]} />
      </mesh>

      {/* Pita Horizontal Antar-Lantai & Pilar Aksen Sudut */}
      {Array.from({ length: floors }).map((_, idx) => (
        <mesh
          key={`band_${idx}`}
          position={[0, 0.45 + (idx + 1) * floorHeight, 0]}
          material={concreteMat}
          castShadow={shadows}
        >
          <boxGeometry args={[width + 0.22, 0.2, depth + 0.22]} />
        </mesh>
      ))}
      {[-width / 2 + 0.32, width / 2 - 0.32].map((px, i) => (
        <mesh
          key={`pil_${i}`}
          position={[px, 0.45 + (floors * floorHeight) / 2, frontZ + 0.04]}
          material={accentMat}
          castShadow={shadows}
        >
          <boxGeometry args={[0.42, floors * floorHeight + 0.1, 0.16]} />
        </mesh>
      ))}

      {/* Lantai Dasar: Pintu Kaca Utama + Kanopi + Etalase */}
      <mesh position={[0, 1.55, frontZ + 0.04]} material={windowMat}>
        <boxGeometry args={[Math.min(4.2, width * 0.44), 2.1, 0.12]} />
      </mesh>
      <mesh position={[0, 1.55, frontZ + 0.09]} material={darkMetalMat}>
        <boxGeometry args={[0.1, 2.15, 0.08]} />
      </mesh>
      {hasPlazaCanopy && (
        <>
          <mesh position={[0, 2.85, frontZ + 0.95]} material={accentMat} castShadow={shadows}>
            <boxGeometry args={[Math.min(5.6, width * 0.56), 0.22, 1.9]} />
          </mesh>
          <mesh position={[0, 2.71, frontZ + 1.25]} material={lampMat}>
            <boxGeometry args={[Math.min(4.8, width * 0.46), 0.06, 0.45]} />
          </mesh>
          {[-Math.min(2.2, width * 0.22), Math.min(2.2, width * 0.22)].map((cx, idx) => (
            <mesh key={`can_p_${idx}`} position={[cx, 1.4, frontZ + 1.65]} material={darkMetalMat}>
              <cylinderGeometry args={[0.07, 0.08, 2.8, 6]} />
            </mesh>
          ))}
        </>
      )}

      {/* Jendela Fasad Depan & Belakang */}
      {windowPositions.map((w) => (
        <React.Fragment key={w.key}>
          <mesh position={[w.x, w.y, frontZ + 0.03]} material={windowMat}>
            <boxGeometry args={[1.38, 1.48, 0.08]} />
          </mesh>
          <mesh position={[w.x, w.y, -frontZ - 0.03]} material={windowMat}>
            <boxGeometry args={[1.38, 1.48, 0.08]} />
          </mesh>
          {style === 'apartment' && (
            <mesh position={[w.x, w.y - 0.72, frontZ + 0.34]} material={concreteMat} castShadow={shadows}>
              <boxGeometry args={[1.65, 0.14, 0.65]} />
            </mesh>
          )}
        </React.Fragment>
      ))}

      {/* Jendela Samping Kiri & Kanan */}
      {sideWindows.map((sw) => (
        <React.Fragment key={sw.key}>
          <mesh position={[-width / 2 - 0.03, sw.y, sw.z]} material={windowMat}>
            <boxGeometry args={[0.08, 1.38, 1.28]} />
          </mesh>
          <mesh position={[width / 2 + 0.03, sw.y, sw.z]} material={windowMat}>
            <boxGeometry args={[0.08, 1.38, 1.28]} />
          </mesh>
        </React.Fragment>
      ))}

      {/* Atap & Mahkota Gedung sesuai gaya */}
      {style === 'campus' || style === 'apartment' ? (
        <mesh position={[0, totalHeight + 1.15, 0]} rotation={[0, Math.PI / 4, 0]} material={roofMat} castShadow={shadows}>
          <coneGeometry args={[Math.max(width, depth) * 0.76, 2.35, 4]} />
        </mesh>
      ) : (
        <>
          <mesh position={[0, totalHeight + 0.25, 0]} material={concreteMat} castShadow={shadows}>
            <boxGeometry args={[width + 0.3, 0.5, depth + 0.3]} />
          </mesh>
          <mesh position={[-width * 0.2, totalHeight + 0.95, 0]} material={roofMat} castShadow={shadows}>
            <boxGeometry args={[width * 0.42, 0.95, depth * 0.48]} />
          </mesh>
          <mesh position={[width * 0.24, totalHeight + 0.8, 0.4]} material={darkMetalMat}>
            <boxGeometry args={[1.6, 0.75, 1.4]} />
          </mesh>
        </>
      )}

      {/* Papan Nama Gedung */}
      <BuildingSignboard
        title={title}
        subtitle={subtitle}
        position={[0, style === 'mall' ? 3.85 : totalHeight + 0.75, frontZ + 0.32]}
        isNight={isNight}
        variant={style === 'mall' ? 'mart' : style === 'office' ? 'bank' : 'modern'}
        width={Math.min(7.8, width * 0.76)}
      />
    </group>
  );
});
