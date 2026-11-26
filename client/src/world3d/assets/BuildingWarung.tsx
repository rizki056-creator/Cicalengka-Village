import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/game';
import { AssetModelLoader } from './AssetModelLoader';
import { BuildingSignboard } from './BuildingSignboard';
import { getLampMaterial, getPaletteMaterial, getWindowMaterial } from './paletteMaterials';

// Ref: /assets/aistudio/Warung_Hangat_dengan_Meja_Makan_2c4e7c05.png

interface BuildingWarungProps {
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
 * Warung Makan Indonesia Low-Poly (Batch 2).
 * Komponen sesuai referensi: teras ubin hangat bertepi, rangka kayu terbuka,
 * atap pelana genteng terakota + sayap samping kecil berjendela 4 kotak,
 * kanopi seng miring, spanduk kain krem bertali gantung bergaris merah,
 * etalase kaca miring berisi lauk warna-warni, ceret & rice cooker,
 * rentengan sachet warna-warni, kulkas minuman biru penuh botol,
 * 2 meja makan kayu + botol saus + bangku plastik merah/biru, bangku kayu kanan,
 * tanaman gantung kiri, serta tempat sampah hijau.
 */
export const BuildingWarung: React.FC<BuildingWarungProps> = ({
  title = 'WARUNG TEH NENG',
  subtitle = 'MAKANAN & MINUMAN',
  quality,
  isNight,
  scale = 1,
  enableLod = false,
  playerPosRef,
  worldPosition,
}) => {
  const shadows = quality !== 'low';

  const pavingMat = getPaletteMaterial('paving_stone');
  const woodMat = getPaletteMaterial('wood_warm');
  const darkWoodMat = getPaletteMaterial('wood_dark');
  const creamMat = getPaletteMaterial('wall_cream');
  const roofMat = getPaletteMaterial('roof_terracotta');
  const roofDarkMat = getPaletteMaterial('roof_terracotta_dark');
  const canopyMat = getPaletteMaterial('roof_metal_grey');
  const blueMat = getPaletteMaterial('tarp_blue');
  const redMat = getPaletteMaterial('tarp_red');
  const yellowMat = getPaletteMaterial('tarp_yellow');
  const greenMat = getPaletteMaterial('trim_clinic_green');
  const bambooMat = getPaletteMaterial('bamboo_light');
  const foliageMat = getPaletteMaterial('foliage_bright', { flatShading: true });
  const steelMat = getPaletteMaterial('rail_steel');
  const windowMat = getWindowMaterial(isNight);
  const lampMat = getLampMaterial(isNight);

  // Segitiga penutup atap pelana di atas dinding kanan & kiri agar tidak ada celah kosong
  const gablePrismGeom = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-1.8, 0);
    shape.lineTo(1.8, 0);
    shape.lineTo(0, 1.05);
    shape.closePath();
    const geom = new THREE.ExtrudeGeometry(shape, { depth: 5.85, bevelEnabled: false });
    geom.translate(0, 0, -5.85 / 2);
    return geom;
  }, []);

  return (
    <group scale={scale}>
      <AssetModelLoader
        assetId="building_warung"
        quality={quality}
        castShadow={shadows}
        enableLod={enableLod}
        playerPosRef={playerPosRef}
        worldPosition={worldPosition}
      >
        {/* Pondasi Teras Ubin */}
        <mesh position={[0, 0.12, 0]} material={pavingMat} receiveShadow>
          <boxGeometry args={[8.4, 0.24, 6.8]} />
        </mesh>

        {/* Dinding Belakang Utama */}
        <mesh position={[-0.7, 1.72, -2.5]} material={creamMat} castShadow={shadows} receiveShadow>
          <boxGeometry args={[6.0, 2.95, 0.26]} />
        </mesh>

        {/* Sayap Kanan Kayu Hangat + Jendela 4 Kotak & Atap Genteng Miring */}
        <mesh position={[3.05, 1.38, -1.05]} material={woodMat} castShadow={shadows} receiveShadow>
          <boxGeometry args={[1.65, 2.35, 3.1]} />
        </mesh>
        {/* Jendela Samping Kanan 4 Kotak dengan Kusen & Palang Silang */}
        <group position={[3.9, 1.52, -0.95]}>
          <mesh material={darkWoodMat}>
            <boxGeometry args={[0.1, 1.05, 1.12]} />
          </mesh>
          <mesh position={[0.02, 0, 0]} material={windowMat}>
            <boxGeometry args={[0.08, 0.84, 0.9]} />
          </mesh>
          <mesh position={[0.06, 0, 0]} material={darkWoodMat}>
            <boxGeometry args={[0.04, 0.86, 0.08]} />
          </mesh>
          <mesh position={[0.06, 0, 0]} material={darkWoodMat}>
            <boxGeometry args={[0.04, 0.08, 0.92]} />
          </mesh>
        </group>
        {/* Atap Genteng Miring Sayap Kanan */}
        <mesh
          position={[3.1, 2.75, -1.05]}
          rotation={[0, 0, -0.34]}
          material={roofMat}
          castShadow={shadows}
        >
          <boxGeometry args={[2.05, 0.2, 3.45]} />
        </mesh>

        {/* Pagar Bambu Sisi Kiri */}
        <mesh position={[-3.65, 0.82, -0.5]} material={bambooMat} castShadow={shadows}>
          <boxGeometry args={[0.16, 1.15, 3.9]} />
        </mesh>

        {/* Tiang Kayu Penyangga Terbuka */}
        {[
          [-3.6, -2.4],
          [2.25, -2.4],
          [-3.6, 0.45],
          [2.25, 0.45],
          [-3.6, 2.5],
          [2.25, 2.5],
        ].map(([px, pz], idx) => (
          <mesh key={idx} position={[px, 1.68, pz]} material={woodMat} castShadow={shadows}>
            <boxGeometry args={[0.22, 2.95, 0.22]} />
          </mesh>
        ))}

        {/* Penutup Segitiga Pelana + Atap Pelana Genteng Terakota + Nok */}
        <mesh
          geometry={gablePrismGeom}
          position={[-0.68, 3.08, -0.68]}
          rotation={[0, Math.PI / 2, 0]}
          material={woodMat}
        />
        <mesh position={[-0.65, 3.65, -1.7]} rotation={[-0.44, 0, 0]} material={roofMat} castShadow={shadows}>
          <boxGeometry args={[6.9, 0.24, 2.9]} />
        </mesh>
        <mesh position={[-0.65, 3.65, 0.35]} rotation={[0.44, 0, 0]} material={roofMat} castShadow={shadows}>
          <boxGeometry args={[6.9, 0.24, 2.5]} />
        </mesh>
        <mesh position={[-0.65, 4.26, -0.68]} material={roofDarkMat}>
          <boxGeometry args={[7.0, 0.2, 0.32]} />
        </mesh>

        {/* Kanopi Seng Miring Depan */}
        <mesh position={[-0.68, 2.86, 1.98]} rotation={[0.22, 0, 0]} material={canopyMat} castShadow={shadows}>
          <boxGeometry args={[6.4, 0.14, 2.15]} />
        </mesh>

        {/* Spanduk Kain Krem Bergaris Merah + Tali Gantung */}
        <mesh position={[-1.05, 2.34, 2.52]} material={creamMat}>
          <boxGeometry args={[3.9, 0.82, 0.06]} />
        </mesh>
        <mesh position={[-1.05, 2.02, 2.54]} material={redMat}>
          <boxGeometry args={[3.9, 0.16, 0.07]} />
        </mesh>
        {[-2.6, -1.6, -0.5, 0.5].map((lx, idx) => (
          <mesh key={idx} position={[lx, 2.78, 2.52]} material={woodMat}>
            <boxGeometry args={[0.14, 0.16, 0.08]} />
          </mesh>
        ))}

        {/* Rentengan Sachet Warna-Warni Gantung di Tiang Kanan */}
        {[
          { x: 1.95, y: 2.2, mat: redMat },
          { x: 1.95, y: 1.85, mat: yellowMat },
          { x: 1.95, y: 1.5, mat: blueMat },
          { x: 1.68, y: 2.2, mat: greenMat },
          { x: 1.68, y: 1.85, mat: redMat },
        ].map((sach, idx) => (
          <mesh key={idx} position={[sach.x, sach.y, 1.65]} material={sach.mat}>
            <boxGeometry args={[0.2, 0.26, 0.06]} />
          </mesh>
        ))}

        {/* Meja Counter Kayu & Etalase Kaca Lauk 2 Rak */}
        <mesh position={[-0.8, 0.72, -1.0]} material={woodMat} castShadow={shadows} receiveShadow>
          <boxGeometry args={[4.4, 0.96, 1.15]} />
        </mesh>
        {/* Etalase Kaca Kiri Counter */}
        <mesh position={[-1.85, 1.56, -1.0]} material={windowMat}>
          <boxGeometry args={[1.95, 0.78, 0.86]} />
        </mesh>
        <mesh position={[-2.25, 1.4, -1.0]} material={yellowMat}>
          <boxGeometry args={[0.8, 0.22, 0.62]} />
        </mesh>
        <mesh position={[-1.4, 1.4, -1.0]} material={redMat}>
          <boxGeometry args={[0.72, 0.22, 0.62]} />
        </mesh>
        <mesh position={[-1.85, 1.72, -1.0]} material={greenMat}>
          <boxGeometry args={[1.5, 0.18, 0.56]} />
        </mesh>
        {/* Ceret Stainless & Rice Cooker */}
        <mesh position={[-0.05, 1.38, -1.0]} material={steelMat}>
          <cylinderGeometry args={[0.22, 0.28, 0.34, 8]} />
        </mesh>
        <mesh position={[0.72, 1.38, -1.0]} material={creamMat}>
          <cylinderGeometry args={[0.24, 0.24, 0.32, 8]} />
        </mesh>

        {/* Kulkas Minuman Biru Penuh Botol di Kanan Counter */}
        <mesh position={[2.65, 1.28, -1.35]} material={blueMat} castShadow={shadows}>
          <boxGeometry args={[1.02, 2.08, 0.92]} />
        </mesh>
        <mesh position={[2.65, 1.35, -0.87]} material={windowMat}>
          <boxGeometry args={[0.8, 1.52, 0.06]} />
        </mesh>
        {[0.9, 1.35, 1.8].map((by, rIdx) => (
          <group key={rIdx} position={[2.65, by, -0.82]}>
            <mesh position={[-0.22, 0, 0]} material={redMat}>
              <boxGeometry args={[0.14, 0.26, 0.06]} />
            </mesh>
            <mesh position={[0, 0, 0]} material={greenMat}>
              <boxGeometry args={[0.14, 0.26, 0.06]} />
            </mesh>
            <mesh position={[0.22, 0, 0]} material={yellowMat}>
              <boxGeometry args={[0.14, 0.26, 0.06]} />
            </mesh>
          </group>
        ))}

        {/* Lampu Gantung Hangat di Atas Counter */}
        <mesh position={[-0.1, 2.48, -0.35]} material={darkWoodMat}>
          <coneGeometry args={[0.28, 0.18, 8]} />
        </mesh>
        <mesh position={[-0.1, 2.34, -0.35]} material={lampMat}>
          <sphereGeometry args={[0.15, 6, 6]} />
        </mesh>

        {/* 2 Meja Makan Kayu + Tempat Saus Merah/Kuning + Bangku Plastik Merah & Biru */}
        {[
          { mx: -1.85, w: 2.15 },
          { mx: 1.05, w: 1.65 },
        ].map((tbl, mIdx) => (
          <group key={mIdx} position={[tbl.mx, 0.24, 1.55]}>
            <mesh position={[0, 0.68, 0]} material={woodMat} castShadow={shadows}>
              <boxGeometry args={[tbl.w, 0.12, 1.05]} />
            </mesh>
            {[
              [-tbl.w * 0.4, -0.38],
              [tbl.w * 0.4, -0.38],
              [-tbl.w * 0.4, 0.38],
              [tbl.w * 0.4, 0.38],
            ].map(([lx, lz], idx) => (
              <mesh key={idx} position={[lx, 0.34, lz]} material={woodMat}>
                <boxGeometry args={[0.12, 0.68, 0.12]} />
              </mesh>
            ))}
            {/* Tempat saus + botol merah & kuning di tengah meja */}
            <mesh position={[0, 0.78, 0]} material={greenMat}>
              <boxGeometry args={[0.32, 0.1, 0.2]} />
            </mesh>
            <mesh position={[-0.07, 0.9, 0]} material={redMat}>
              <cylinderGeometry args={[0.04, 0.045, 0.22, 6]} />
            </mesh>
            <mesh position={[0.07, 0.9, 0]} material={yellowMat}>
              <cylinderGeometry args={[0.04, 0.045, 0.22, 6]} />
            </mesh>
            {/* Bangku Plastik Merah & Biru */}
            <mesh position={[-tbl.w * 0.25, 0.24, 0.78]} material={mIdx === 0 ? redMat : blueMat}>
              <boxGeometry args={[0.42, 0.48, 0.42]} />
            </mesh>
            <mesh position={[tbl.w * 0.25, 0.24, 0.78]} material={mIdx === 0 ? blueMat : redMat}>
              <boxGeometry args={[0.42, 0.48, 0.42]} />
            </mesh>
            {mIdx === 0 && (
              <mesh position={[0, 0.24, -0.78]} material={redMat}>
                <boxGeometry args={[0.42, 0.48, 0.42]} />
              </mesh>
            )}
          </group>
        ))}

        {/* Bangku Kayu Depan Sayap Kanan */}
        <mesh position={[3.25, 0.5, 0.95]} material={woodMat} castShadow={shadows}>
          <boxGeometry args={[1.1, 0.48, 0.48]} />
        </mesh>

        {/* Pot Tanaman Kiri, Pot Gantung Tiang Kiri & Tong Sampah Hijau Kanan */}
        <mesh position={[-3.45, 0.48, 2.55]} material={roofDarkMat}>
          <cylinderGeometry args={[0.28, 0.2, 0.48, 7]} />
        </mesh>
        <mesh position={[-3.45, 0.92, 2.55]} material={foliageMat}>
          <icosahedronGeometry args={[0.42, 0]} />
        </mesh>
        <mesh position={[-3.6, 2.38, 2.5]} material={foliageMat}>
          <icosahedronGeometry args={[0.3, 0]} />
        </mesh>
        <mesh position={[3.68, 0.6, 1.95]} material={greenMat} castShadow={shadows}>
          <boxGeometry args={[0.5, 0.72, 0.5]} />
        </mesh>
        <mesh position={[3.68, 0.99, 1.95]} material={steelMat}>
          <boxGeometry args={[0.52, 0.08, 0.52]} />
        </mesh>
      </AssetModelLoader>

      <BuildingSignboard
        title={title}
        subtitle={subtitle}
        position={[-0.65, 3.85, 2.65]}
        width={4.2}
        height={0.85}
        variant="wood"
        isNight={isNight}
      />
    </group>
  );
};
