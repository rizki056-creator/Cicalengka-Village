import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/game';
import { AssetModelLoader } from './AssetModelLoader';
import { BuildingSignboard } from './BuildingSignboard';
import { getLampMaterial, getPaletteMaterial, getWindowMaterial } from './paletteMaterials';

// Ref: /assets/aistudio/Isometric_Indonesian_Schoolyard_Diorama_b21c613b.png

interface BuildingSekolahProps {
  title?: string;
  subtitle?: string;
  quality: GraphicsQuality;
  isNight: boolean;
  compact?: boolean;
  scale?: number;
  enableLod?: boolean;
  playerPosRef?: React.MutableRefObject<THREE.Vector3>;
  worldPosition?: [number, number, number];
}

function createGablePrismGeometry(span: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-span / 2, 0);
  shape.lineTo(span / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geom.translate(0, 0, -depth / 2);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Sekolah Dasar & Balai Kursus Low-Poly (Batch 3).
 * Mengikuti referensi Isometric_Indonesian_Schoolyard_Diorama:
 * massa bangunan huruf L dengan dinding atas krem & bawah merah bata SD,
 * atap pelana genteng terakota berdinding segitiga ujung (gable) & nok atap gelap,
 * koridor teras berkolom merah + bak tanaman bunga, jendela kelas 4 kotak berkusen kayu,
 * lapangan upacara bergaris lapangan putih + tiang bendera Merah Putih berumpak 2 tingkat,
 * area bermain perosotan lengkap tangga & ayunan rangka A, papan pengumuman beratap miring,
 * serta pagar sekolah merah-krem dengan gerbang beratap pelana genteng.
 */
export const BuildingSekolah: React.FC<BuildingSekolahProps> = ({
  title = 'SDN & BALAI KURSUS',
  subtitle = 'PENDIDIKAN & PELATIHAN',
  quality,
  isNight,
  compact = false,
  scale = 1,
  enableLod = false,
  playerPosRef,
  worldPosition,
}) => {
  const shadows = quality !== 'low';

  const pavingMat = getPaletteMaterial('paving_stone');
  const wallMat = getPaletteMaterial('wall_cream');
  const redWallMat = getPaletteMaterial('wall_school_red');
  const roofMat = getPaletteMaterial('roof_terracotta');
  const roofDarkMat = getPaletteMaterial('roof_terracotta_dark');
  const plinthMat = getPaletteMaterial('wall_plinth_grey');
  const woodMat = getPaletteMaterial('wood_warm');
  const woodDarkMat = getPaletteMaterial('wood_dark');
  const lineMat = getPaletteMaterial('road_marking');
  const poleMat = getPaletteMaterial('rail_steel');
  const redMat = getPaletteMaterial('flag_red');
  const whiteMat = getPaletteMaterial('flag_white');
  const goldMat = getPaletteMaterial('trim_gold');
  const blueMat = getPaletteMaterial('trim_mart_blue');
  const bushMat = getPaletteMaterial('foliage_bright', { flatShading: true });
  const windowMat = getWindowMaterial(isNight);
  const lampMat = getLampMaterial(isNight);

  const totalW = compact ? 12.6 : 15.6;
  const totalD = compact ? 8.6 : 12.6;
  const wingZ = compact ? -2.15 : -3.55;
  const wingD = compact ? 3.5 : 4.3;
  const sideWingLen = compact ? 3.8 : 5.4;

  const mainGableGeom = useMemo(
    () => createGablePrismGeometry(wingD - 0.35, 0.98, 0.18),
    [wingD]
  );
  const sideGableGeom = useMemo(() => createGablePrismGeometry(2.7, 0.88, 0.18), []);

  useEffect(() => {
    return () => {
      mainGableGeom.dispose();
      sideGableGeom.dispose();
    };
  }, [mainGableGeom, sideGableGeom]);

  return (
    <group scale={scale}>
      <AssetModelLoader
        assetId="building_sekolah"
        quality={quality}
        castShadow={shadows}
        overrideFootprint={{ width: totalW, depth: totalD, height: 5.5 }}
        enableLod={enableLod}
        playerPosRef={playerPosRef}
        worldPosition={worldPosition}
      >
        {/* Pelataran Upacara Sekolah */}
        <mesh position={[0, 0.08, 0]} material={pavingMat} receiveShadow>
          <boxGeometry args={[totalW, 0.16, totalD]} />
        </mesh>

        {/* Garis Lapangan Upacara & Lapangan Olahraga Putih */}
        <group position={[0.45, 0.17, 1.3]}>
          <mesh position={[0, 0, -1.0]} material={lineMat}>
            <boxGeometry args={[totalW * 0.44, 0.02, 0.08]} />
          </mesh>
          <mesh position={[0, 0, 1.0]} material={lineMat}>
            <boxGeometry args={[totalW * 0.44, 0.02, 0.08]} />
          </mesh>
          <mesh position={[-totalW * 0.22, 0, 0]} material={lineMat}>
            <boxGeometry args={[0.08, 0.02, 2.08]} />
          </mesh>
          <mesh position={[totalW * 0.22, 0, 0]} material={lineMat}>
            <boxGeometry args={[0.08, 0.02, 2.08]} />
          </mesh>
        </group>

        {/* Sayap Utama Kelas Belakang (Membujur Barat-Timur) */}
        <group position={[0.4, 0.16, wingZ]}>
          <mesh position={[0, 0.2, 0]} material={plinthMat} receiveShadow>
            <boxGeometry args={[totalW - 1.4, 0.4, wingD + 0.8]} />
          </mesh>
          {/* Dinding Bawah Merah Bata SD + Atas Krem */}
          <mesh position={[0, 0.82, 0]} material={redWallMat} castShadow={shadows} receiveShadow>
            <boxGeometry args={[totalW - 1.8, 0.9, wingD - 0.4]} />
          </mesh>
          <mesh position={[0, 2.15, 0]} material={wallMat} castShadow={shadows} receiveShadow>
            <boxGeometry args={[totalW - 1.8, 1.8, wingD - 0.4]} />
          </mesh>

          {/* Dinding Segitiga Gable Kiri & Kanan + Atap Pelana Terakota */}
          <mesh
            position={[-(totalW - 1.98) / 2, 3.04, 0]}
            rotation={[0, Math.PI / 2, 0]}
            geometry={mainGableGeom}
            material={wallMat}
            castShadow={shadows}
          />
          <mesh
            position={[(totalW - 1.98) / 2, 3.04, 0]}
            rotation={[0, Math.PI / 2, 0]}
            geometry={mainGableGeom}
            material={wallMat}
            castShadow={shadows}
          />
          <mesh
            position={[0, 3.52, -wingD * 0.25]}
            rotation={[-0.4, 0, 0]}
            material={roofMat}
            castShadow={shadows}
          >
            <boxGeometry args={[totalW - 1.0, 0.18, wingD * 0.68]} />
          </mesh>
          <mesh
            position={[0, 3.52, wingD * 0.25]}
            rotation={[0.4, 0, 0]}
            material={roofMat}
            castShadow={shadows}
          >
            <boxGeometry args={[totalW - 1.0, 0.18, wingD * 0.72]} />
          </mesh>
          <mesh position={[0, 4.05, 0]} material={roofDarkMat}>
            <boxGeometry args={[totalW - 0.95, 0.18, 0.3]} />
          </mesh>

          {/* Kolom Koridor Merah Berplint + Bak Tanaman Koridor + Pintu & Jendela 4 Kotak */}
          {[-4.2, -1.4, 1.4, 4.2].map((cx, idx) => (
            <group key={idx} position={[cx, 0.4, wingD / 2 + 0.18]}>
              <mesh position={[0, 0.16, 0]} material={plinthMat}>
                <boxGeometry args={[0.34, 0.32, 0.34]} />
              </mesh>
              <mesh position={[0, 1.28, 0]} material={redWallMat} castShadow={shadows}>
                <boxGeometry args={[0.24, 2.25, 0.24]} />
              </mesh>
            </group>
          ))}
          {[-2.8, 2.8].map((px, idx) => (
            <group key={idx} position={[px, 0.42, wingD / 2 + 0.24]}>
              <mesh position={[0, 0.1, 0]} material={plinthMat}>
                <boxGeometry args={[1.45, 0.22, 0.36]} />
              </mesh>
              <mesh position={[-0.35, 0.26, 0]} material={bushMat}>
                <icosahedronGeometry args={[0.2, 0]} />
              </mesh>
              <mesh position={[0.35, 0.26, 0]} material={bushMat}>
                <icosahedronGeometry args={[0.2, 0]} />
              </mesh>
            </group>
          ))}
          {[-3.2, 0, 3.2].map((dx, idx) => (
            <group key={idx} position={[dx, 1.42, wingD / 2 - 0.18]}>
              <mesh material={woodDarkMat}>
                <boxGeometry args={[0.96, 1.98, 0.1]} />
              </mesh>
              <mesh position={[0, 0.56, 0.04]} material={windowMat}>
                <boxGeometry args={[0.72, 0.44, 0.05]} />
              </mesh>
            </group>
          ))}
          {[-1.7, 1.7].map((wx, idx) => (
            <group key={idx} position={[wx, 1.9, wingD / 2 - 0.18]}>
              <mesh material={woodDarkMat}>
                <boxGeometry args={[1.45, 1.08, 0.1]} />
              </mesh>
              <mesh position={[0, -0.58, 0.06]} material={plinthMat}>
                <boxGeometry args={[1.55, 0.08, 0.18]} />
              </mesh>
              <mesh position={[0, 0, 0.04]} material={windowMat}>
                <boxGeometry args={[1.24, 0.86, 0.06]} />
              </mesh>
              <mesh position={[0, 0, 0.08]} material={woodDarkMat}>
                <boxGeometry args={[0.06, 0.88, 0.04]} />
              </mesh>
              <mesh position={[0, 0, 0.08]} material={woodDarkMat}>
                <boxGeometry args={[1.26, 0.06, 0.04]} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 2.95, wingD / 2 + 0.1]} material={lampMat}>
            <sphereGeometry args={[0.14, 6, 6]} />
          </mesh>
        </group>

        {/* Sayap L Kiri Sekolah + Dinding Segitiga Gable + Jendela Bermullion */}
        <group position={[-totalW / 2 + 1.95, 0.16, wingZ + wingD / 2 + sideWingLen / 2 - 0.4]}>
          <mesh position={[0, 0.82, 0]} material={redWallMat} castShadow={shadows}>
            <boxGeometry args={[2.7, 0.9, sideWingLen]} />
          </mesh>
          <mesh position={[0, 2.15, 0]} material={wallMat} castShadow={shadows} receiveShadow>
            <boxGeometry args={[2.7, 1.8, sideWingLen]} />
          </mesh>
          <mesh
            position={[0, 3.04, sideWingLen / 2 - 0.09]}
            geometry={sideGableGeom}
            material={wallMat}
            castShadow={shadows}
          />
          <mesh position={[-0.78, 3.45, 0]} rotation={[0, 0, 0.42]} material={roofMat} castShadow={shadows}>
            <boxGeometry args={[1.85, 0.18, sideWingLen + 0.5]} />
          </mesh>
          <mesh position={[0.78, 3.45, 0]} rotation={[0, 0, -0.42]} material={roofMat} castShadow={shadows}>
            <boxGeometry args={[1.85, 0.18, sideWingLen + 0.5]} />
          </mesh>
          <mesh position={[0, 3.92, 0]} material={roofDarkMat}>
            <boxGeometry args={[0.26, 0.16, sideWingLen + 0.54]} />
          </mesh>
          <group position={[1.38, 1.9, 0]}>
            <mesh material={woodDarkMat}>
              <boxGeometry args={[0.1, 1.1, sideWingLen * 0.56]} />
            </mesh>
            <mesh position={[0.03, 0, 0]} material={windowMat}>
              <boxGeometry args={[0.06, 0.9, sideWingLen * 0.48]} />
            </mesh>
            <mesh position={[0.06, 0, 0]} material={woodDarkMat}>
              <boxGeometry args={[0.04, 0.92, 0.06]} />
            </mesh>
          </group>
        </group>

        {/* Tiang Bendera Merah Putih Berumpak 2 Tingkat di Tengah Halaman Upacara */}
        <group position={[0.45, 0.16, 0.7]}>
          <mesh position={[0, 0.14, 0]} material={plinthMat}>
            <boxGeometry args={[0.92, 0.28, 0.92]} />
          </mesh>
          <mesh position={[0, 0.34, 0]} material={plinthMat}>
            <boxGeometry args={[0.56, 0.16, 0.56]} />
          </mesh>
          <mesh position={[0, 2.65, 0]} material={poleMat} castShadow={shadows}>
            <cylinderGeometry args={[0.045, 0.06, 4.5, 6]} />
          </mesh>
          <mesh position={[0, 4.92, 0]} material={goldMat}>
            <sphereGeometry args={[0.1, 6, 6]} />
          </mesh>
          <mesh position={[0.5, 4.48, 0]} material={redMat}>
            <boxGeometry args={[0.92, 0.3, 0.04]} />
          </mesh>
          <mesh position={[0.5, 4.18, 0]} material={whiteMat}>
            <boxGeometry args={[0.92, 0.3, 0.04]} />
          </mesh>
        </group>

        {/* Area Bermain: Perosotan Bertangga & Ayunan Rangka A di Depan Kiri */}
        <group position={[-totalW * 0.27, 0.16, totalD * 0.22]}>
          {/* Menara Perosotan + Atap + Tangga */}
          <mesh position={[-0.75, 0.65, 0]} material={blueMat} castShadow={shadows}>
            <boxGeometry args={[0.75, 1.3, 0.75]} />
          </mesh>
          <mesh position={[-0.75, 1.55, 0]} rotation={[0, Math.PI / 4, 0]} material={redWallMat}>
            <coneGeometry args={[0.68, 0.6, 4]} />
          </mesh>
          <mesh position={[0.1, 0.55, 0]} rotation={[0, 0, -0.58]} material={goldMat} castShadow={shadows}>
            <boxGeometry args={[1.35, 0.12, 0.48]} />
          </mesh>
          <mesh position={[-1.25, 0.58, 0]} rotation={[0, 0, 0.3]} material={poleMat}>
            <boxGeometry args={[0.08, 1.25, 0.42]} />
          </mesh>
          {/* Ayunan Rangka-A Biru */}
          <group position={[1.7, 0, 0]}>
            <mesh position={[-0.68, 0.9, -0.25]} rotation={[0.18, 0, 0]} material={blueMat}>
              <boxGeometry args={[0.09, 1.85, 0.09]} />
            </mesh>
            <mesh position={[-0.68, 0.9, 0.25]} rotation={[-0.18, 0, 0]} material={blueMat}>
              <boxGeometry args={[0.09, 1.85, 0.09]} />
            </mesh>
            <mesh position={[0.68, 0.9, -0.25]} rotation={[0.18, 0, 0]} material={blueMat}>
              <boxGeometry args={[0.09, 1.85, 0.09]} />
            </mesh>
            <mesh position={[0.68, 0.9, 0.25]} rotation={[-0.18, 0, 0]} material={blueMat}>
              <boxGeometry args={[0.09, 1.85, 0.09]} />
            </mesh>
            <mesh position={[0, 1.78, 0]} material={blueMat}>
              <boxGeometry args={[1.55, 0.1, 0.12]} />
            </mesh>
            {[-0.3, 0.3].map((sx, idx) => (
              <group key={idx} position={[sx, 0, 0]}>
                <mesh position={[-0.1, 1.15, 0]} material={poleMat}>
                  <cylinderGeometry args={[0.015, 0.015, 1.2, 4]} />
                </mesh>
                <mesh position={[0.1, 1.15, 0]} material={poleMat}>
                  <cylinderGeometry args={[0.015, 0.015, 1.2, 4]} />
                </mesh>
                <mesh position={[0, 0.54, 0]} material={goldMat}>
                  <boxGeometry args={[0.32, 0.08, 0.24]} />
                </mesh>
              </group>
            ))}
          </group>
        </group>

        {/* Pagar Depan Merah-Krem + Gerbang Beratap Pelana Genteng */}
        {[-totalW * 0.31, totalW * 0.31].map((fx, idx) => (
          <group key={idx} position={[fx, 0.16, totalD / 2 - 0.2]}>
            <mesh position={[0, 0.4, 0]} material={redWallMat}>
              <boxGeometry args={[totalW * 0.32, 0.78, 0.2]} />
            </mesh>
            <mesh position={[-totalW * 0.16, 0.52, 0]} material={wallMat}>
              <boxGeometry args={[0.34, 1.04, 0.34]} />
            </mesh>
            <mesh position={[-totalW * 0.16, 1.08, 0]} material={plinthMat}>
              <boxGeometry args={[0.4, 0.09, 0.4]} />
            </mesh>
            <mesh position={[totalW * 0.16, 0.52, 0]} material={wallMat}>
              <boxGeometry args={[0.34, 1.04, 0.34]} />
            </mesh>
            <mesh position={[totalW * 0.16, 1.08, 0]} material={plinthMat}>
              <boxGeometry args={[0.4, 0.09, 0.4]} />
            </mesh>
          </group>
        ))}

        {/* Gerbang Utama Beratap Pelana Genteng */}
        <group position={[0.4, 0.16, totalD / 2 - 0.2]}>
          <mesh position={[-1.35, 1.15, 0]} material={wallMat} castShadow={shadows}>
            <boxGeometry args={[0.42, 2.3, 0.42]} />
          </mesh>
          <mesh position={[1.35, 1.15, 0]} material={wallMat} castShadow={shadows}>
            <boxGeometry args={[0.42, 2.3, 0.42]} />
          </mesh>
          <mesh position={[0, 2.52, -0.28]} rotation={[-0.45, 0, 0]} material={roofMat} castShadow={shadows}>
            <boxGeometry args={[3.4, 0.14, 0.72]} />
          </mesh>
          <mesh position={[0, 2.52, 0.28]} rotation={[0.45, 0, 0]} material={roofMat} castShadow={shadows}>
            <boxGeometry args={[3.4, 0.14, 0.72]} />
          </mesh>
          <mesh position={[0, 2.74, 0]} material={roofDarkMat}>
            <boxGeometry args={[3.45, 0.12, 0.18]} />
          </mesh>
        </group>

        {/* Papan Pengumuman Sekolah Beratap Pelana Miring & Semak Taman */}
        <group position={[totalW * 0.35, 0.16, totalD * 0.22]}>
          <mesh position={[-0.55, 0.72, 0]} material={woodDarkMat}>
            <boxGeometry args={[0.09, 1.44, 0.09]} />
          </mesh>
          <mesh position={[0.55, 0.72, 0]} material={woodDarkMat}>
            <boxGeometry args={[0.09, 1.44, 0.09]} />
          </mesh>
          <mesh position={[0, 0.95, 0]} material={woodMat}>
            <boxGeometry args={[1.3, 0.8, 0.1]} />
          </mesh>
          <mesh position={[-0.28, 0.95, 0.06]} material={whiteMat}>
            <boxGeometry args={[0.42, 0.55, 0.03]} />
          </mesh>
          <mesh position={[0.28, 0.95, 0.06]} material={whiteMat}>
            <boxGeometry args={[0.42, 0.55, 0.03]} />
          </mesh>
          <mesh position={[0, 1.54, -0.14]} rotation={[-0.44, 0, 0]} material={roofMat}>
            <boxGeometry args={[1.55, 0.09, 0.36]} />
          </mesh>
          <mesh position={[0, 1.54, 0.14]} rotation={[0.44, 0, 0]} material={roofMat}>
            <boxGeometry args={[1.55, 0.09, 0.36]} />
          </mesh>
        </group>
        <mesh position={[-totalW * 0.16, 0.45, totalD / 2 - 0.65]} material={bushMat}>
          <icosahedronGeometry args={[0.38, 0]} />
        </mesh>
        <mesh position={[totalW * 0.22, 0.45, totalD / 2 - 0.65]} material={bushMat}>
          <icosahedronGeometry args={[0.38, 0]} />
        </mesh>
      </AssetModelLoader>

      <BuildingSignboard
        title={title}
        subtitle={subtitle}
        position={[0.4, 3.65, totalD / 2 - 0.05]}
        width={compact ? 4.4 : 5.2}
        height={0.84}
        variant="wood"
        isNight={isNight}
      />
    </group>
  );
};
