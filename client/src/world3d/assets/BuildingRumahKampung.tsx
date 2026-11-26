import React from 'react';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/game';
import { AssetModelLoader } from './AssetModelLoader';
import {
  getCustomColorMaterial,
  getLampMaterial,
  getPaletteMaterial,
  getWindowMaterial,
} from './paletteMaterials';

// Ref: /assets/aistudio/Isometric_Southeast_Asian_Village_House_454e9f0d.png

interface BuildingRumahKampungProps {
  quality: GraphicsQuality;
  isNight: boolean;
  wallColor?: string;
  hasSecondFloor?: boolean;
  withYardProps?: boolean;
  scale?: number;
  enableLod?: boolean;
  playerPosRef?: React.MutableRefObject<THREE.Vector3>;
  worldPosition?: [number, number, number];
}

/**
 * Rumah Kampung Tradisional Low-Poly (Batch 2).
 * Komponen sesuai referensi: atap limasan/joglo genteng terakota bergerigi & bermahkota,
 * dinding krem berplint abu-abu, teras kayu berpagar + 3 anak tangga batu,
 * bangku kayu santai, pot tanaman teras, lampu lampion anyaman bulat hangat,
 * pintu panel kayu bergagang, jendela krepyak 4 kotak + jendela samping terbuka ke atas,
 * serta halaman berpagar bambu berpalang, kandang ayam bambu berstilt + ayam jago & betina,
 * gentong tanah liat, jemuran handuk, dan pohon pisang berdaun menjuntai.
 */
export const BuildingRumahKampung: React.FC<BuildingRumahKampungProps> = ({
  quality,
  isNight,
  wallColor = '#F5EBD8',
  hasSecondFloor = false,
  withYardProps = true,
  scale = 1,
  enableLod = false,
  playerPosRef,
  worldPosition,
}) => {
  const shadows = quality !== 'low';

  const yardMat = getPaletteMaterial('earth_yard');
  const pavingMat = getPaletteMaterial('paving_stone');
  const plinthMat = getPaletteMaterial('wall_plinth_grey');
  const wallMat = getCustomColorMaterial(wallColor);
  const roofMat = getPaletteMaterial('roof_terracotta');
  const roofDarkMat = getPaletteMaterial('roof_terracotta_dark');
  const woodMat = getPaletteMaterial('wood_warm');
  const darkWoodMat = getPaletteMaterial('wood_dark');
  const bambooMat = getPaletteMaterial('bamboo_light');
  const clayMat = getPaletteMaterial('earth_clay');
  const palmMat = getPaletteMaterial('foliage_palm', { flatShading: true });
  const foliageMat = getPaletteMaterial('foliage_bright', { flatShading: true });
  const redMat = getPaletteMaterial('tarp_red');
  const blueMat = getPaletteMaterial('tarp_blue');
  const canopyGreyMat = getPaletteMaterial('roof_metal_grey');
  const steelMat = getPaletteMaterial('rail_steel');
  const windowMat = getWindowMaterial(isNight);
  const lampMat = getLampMaterial(isNight);

  const wallH = hasSecondFloor ? 4.4 : 2.55;

  return (
    <group scale={scale}>
      <AssetModelLoader
        assetId="building_rumah_kampung"
        quality={quality}
        castShadow={shadows}
        enableLod={enableLod}
        playerPosRef={playerPosRef}
        worldPosition={worldPosition}
      >
        {/* Halaman Tanah Kampung */}
        <mesh position={[0, 0.04, 0]} material={yardMat} receiveShadow>
          <boxGeometry args={[8.0, 0.08, 8.0]} />
        </mesh>

        {/* Plint Batu & Teras Kayu Berundak 3 Anak Tangga */}
        <mesh position={[0, 0.34, -0.3]} material={plinthMat} receiveShadow>
          <boxGeometry args={[5.4, 0.56, 5.2]} />
        </mesh>
        <mesh position={[0, 0.64, 1.55]} material={woodMat} receiveShadow>
          <boxGeometry args={[5.2, 0.1, 1.5]} />
        </mesh>
        {/* 3 Anak Tangga Batu Berundak */}
        <mesh position={[0, 0.46, 2.42]} material={pavingMat} receiveShadow>
          <boxGeometry args={[1.65, 0.18, 0.38]} />
        </mesh>
        <mesh position={[0, 0.3, 2.7]} material={pavingMat} receiveShadow>
          <boxGeometry args={[1.65, 0.18, 0.38]} />
        </mesh>
        <mesh position={[0, 0.14, 2.98]} material={pavingMat} receiveShadow>
          <boxGeometry args={[1.65, 0.16, 0.38]} />
        </mesh>

        {/* Dinding Utama Rumah */}
        <mesh position={[0, 0.62 + wallH / 2, -0.9]} material={wallMat} castShadow={shadows} receiveShadow>
          <boxGeometry args={[5.1, wallH, 3.8]} />
        </mesh>

        {/* Tiang Kayu Teras, Pagar Balustrade & Bangku Kayu */}
        {[-2.4, -0.9, 0.9, 2.4].map((px, idx) => (
          <mesh key={idx} position={[px, 1.85, 2.2]} material={woodMat} castShadow={shadows}>
            <boxGeometry args={[0.2, 2.4, 0.2]} />
          </mesh>
        ))}
        {/* Pagar Kayu Kiri & Kanan Teras */}
        {[-1.65, 1.65].map((rx, rIdx) => (
          <group key={rIdx} position={[rx, 0.95, 2.2]}>
            <mesh position={[0, 0.26, 0]} material={woodMat}>
              <boxGeometry args={[1.45, 0.1, 0.12]} />
            </mesh>
            <mesh position={[0, -0.18, 0]} material={woodMat}>
              <boxGeometry args={[1.45, 0.1, 0.12]} />
            </mesh>
            {[-0.45, 0, 0.45].map((bx, bIdx) => (
              <mesh key={bIdx} position={[bx, 0.04, 0]} material={woodMat}>
                <boxGeometry args={[0.1, 0.44, 0.08]} />
              </mesh>
            ))}
          </group>
        ))}
        <mesh position={[1.65, 0.9, 1.62]} material={woodMat} castShadow={shadows}>
          <boxGeometry args={[1.45, 0.42, 0.52]} />
        </mesh>
        {/* Pot Tanaman Teras Kiri */}
        <group position={[-1.95, 0.68, 1.75]}>
          <mesh position={[0, 0.18, 0]} material={clayMat}>
            <cylinderGeometry args={[0.2, 0.14, 0.34, 7]} />
          </mesh>
          <mesh position={[0, 0.46, 0]} material={foliageMat}>
            <icosahedronGeometry args={[0.28, 0]} />
          </mesh>
        </group>

        {/* Pintu Kayu Panel Bergagang + 2 Jendela Krepyak 4 Kotak */}
        <mesh position={[0, 1.68, 1.04]} material={darkWoodMat}>
          <boxGeometry args={[1.05, 2.1, 0.12]} />
        </mesh>
        <mesh position={[0.36, 1.65, 1.11]} material={steelMat}>
          <boxGeometry args={[0.12, 0.06, 0.05]} />
        </mesh>
        {[-1.65, 1.65].map((wx, idx) => (
          <group key={idx} position={[wx, 1.82, 1.04]}>
            <mesh material={darkWoodMat}>
              <boxGeometry args={[1.1, 1.32, 0.12]} />
            </mesh>
            {/* Kaca bawah 4 kotak */}
            <mesh position={[0, -0.18, 0.05]} material={windowMat}>
              <boxGeometry args={[0.84, 0.72, 0.06]} />
            </mesh>
            <mesh position={[0, -0.18, 0.09]} material={darkWoodMat}>
              <boxGeometry args={[0.07, 0.74, 0.04]} />
            </mesh>
            <mesh position={[0, -0.18, 0.09]} material={darkWoodMat}>
              <boxGeometry args={[0.86, 0.07, 0.04]} />
            </mesh>
            {/* Krepyak ventilasi atas */}
            <mesh position={[0, 0.38, 0.06]} material={woodMat}>
              <boxGeometry args={[0.86, 0.24, 0.04]} />
            </mesh>
          </group>
        ))}

        {/* Jendela Samping Kiri Terbuka ke Atas Berkaca + Ventilasi Belakang */}
        <group position={[-2.58, 1.82, -0.9]}>
          <mesh material={darkWoodMat}>
            <boxGeometry args={[0.1, 1.05, 1.12]} />
          </mesh>
          <mesh position={[-0.04, 0, 0]} material={windowMat}>
            <boxGeometry args={[0.06, 0.85, 0.9]} />
          </mesh>
          <group position={[-0.18, 0.42, 0]} rotation={[0, 0, -0.68]}>
            <mesh position={[0, -0.4, 0]} material={darkWoodMat}>
              <boxGeometry args={[0.08, 0.86, 0.94]} />
            </mesh>
            <mesh position={[-0.02, -0.4, 0]} material={windowMat}>
              <boxGeometry args={[0.05, 0.68, 0.74]} />
            </mesh>
          </group>
        </group>

        {/* Atap Limasan / Joglo Terakota + Lisplang + Mahkota */}
        <mesh position={[0, wallH + 0.56, -0.25]} material={roofDarkMat}>
          <boxGeometry args={[6.4, 0.16, 6.2]} />
        </mesh>
        <mesh
          position={[0, wallH + 1.58, -0.25]}
          rotation={[0, Math.PI / 4, 0]}
          material={roofMat}
          castShadow={shadows}
        >
          <coneGeometry args={[4.65, 2.08, 4]} />
        </mesh>
        {/* Nok puncak & Mahkota Terakota Gelap */}
        <mesh position={[0, wallH + 2.66, -0.25]} material={roofDarkMat}>
          <coneGeometry args={[0.32, 0.36, 4]} />
        </mesh>

        {/* Lampion Anyaman Bulat Hangat di Teras */}
        <group position={[0.75, 2.55, 2.05]}>
          <mesh position={[0, 0.16, 0]} material={darkWoodMat}>
            <cylinderGeometry args={[0.02, 0.02, 0.24, 5]} />
          </mesh>
          <mesh position={[0, 0, 0]} material={lampMat}>
            <sphereGeometry args={[0.2, 8, 8]} />
          </mesh>
          <mesh position={[0, 0.17, 0]} material={woodMat}>
            <cylinderGeometry args={[0.1, 0.14, 0.06, 8]} />
          </mesh>
          <mesh position={[0, -0.17, 0]} material={woodMat}>
            <cylinderGeometry args={[0.14, 0.08, 0.06, 8]} />
          </mesh>
        </group>

        {withYardProps && (
          <>
            {/* Pagar Bambu Berpalang & Berpancang di Batas Halaman + Batu Pijakan */}
            {[
              { x: -2.4, z: 3.85, w: 2.9, d: 0.12, verticalPosts: [-3.7, -2.9, -2.1, -1.2] },
              { x: 2.4, z: 3.85, w: 2.9, d: 0.12, verticalPosts: [1.2, 2.1, 2.9, 3.7] },
            ].map((seg, sIdx) => (
              <group key={sIdx}>
                <mesh position={[seg.x, 0.34, seg.z]} material={bambooMat}>
                  <boxGeometry args={[seg.w, 0.08, 0.08]} />
                </mesh>
                <mesh position={[seg.x, 0.72, seg.z]} material={bambooMat}>
                  <boxGeometry args={[seg.w, 0.08, 0.08]} />
                </mesh>
                {seg.verticalPosts.map((px, pIdx) => (
                  <mesh key={pIdx} position={[px, 0.48, seg.z]} material={bambooMat}>
                    <cylinderGeometry args={[0.05, 0.05, 0.92, 5]} />
                  </mesh>
                ))}
              </group>
            ))}
            {[-3.88, 3.88].map((sx, sIdx) => (
              <group key={sIdx}>
                <mesh position={[sx, 0.34, 0.4]} material={bambooMat}>
                  <boxGeometry args={[0.08, 0.08, 6.7]} />
                </mesh>
                <mesh position={[sx, 0.72, 0.4]} material={bambooMat}>
                  <boxGeometry args={[0.08, 0.08, 6.7]} />
                </mesh>
                {[-2.8, -1.2, 0.4, 2.0, 3.6].map((pz, pIdx) => (
                  <mesh key={pIdx} position={[sx, 0.48, pz]} material={bambooMat}>
                    <cylinderGeometry args={[0.05, 0.05, 0.92, 5]} />
                  </mesh>
                ))}
              </group>
            ))}
            {/* Batu Pijakan Jalan Setapak Halaman */}
            {[3.45, 3.92].map((sz, idx) => (
              <mesh key={idx} position={[0, 0.09, sz]} material={pavingMat}>
                <boxGeometry args={[0.85, 0.06, 0.36]} />
              </mesh>
            ))}

            {/* Kandang Ayam Bambu Berstilt + Keranjang + Ayam Jago & Betina (Kiri) */}
            <group position={[-3.0, 0.08, 1.95]}>
              {/* 4 Kaki Bambu */}
              {[
                [-0.55, -0.45],
                [0.55, -0.45],
                [-0.55, 0.45],
                [0.55, 0.45],
              ].map(([kx, kz], kIdx) => (
                <mesh key={kIdx} position={[kx, 0.65, kz]} material={bambooMat}>
                  <cylinderGeometry args={[0.045, 0.045, 1.3, 5]} />
                </mesh>
              ))}
              <mesh position={[0, 0.85, 0]} material={bambooMat} castShadow={shadows}>
                <boxGeometry args={[1.22, 0.78, 1.0]} />
              </mesh>
              <mesh position={[0, 1.38, 0]} rotation={[0.15, 0, 0]} material={canopyGreyMat} castShadow={shadows}>
                <boxGeometry args={[1.42, 0.1, 1.2]} />
              </mesh>
              <mesh position={[0.35, 0.22, 0.1]} material={bambooMat}>
                <cylinderGeometry args={[0.22, 0.16, 0.36, 7]} />
              </mesh>
            </group>
            {/* Ayam Jago Merah-Jingga & Ayam Betina */}
            <group position={[-2.15, 0.08, 3.0]}>
              <mesh position={[0, 0.24, 0]} material={roofMat}>
                <boxGeometry args={[0.26, 0.22, 0.36]} />
              </mesh>
              <mesh position={[0, 0.42, 0.14]} material={roofMat}>
                <boxGeometry args={[0.14, 0.16, 0.14]} />
              </mesh>
              <mesh position={[0, 0.54, 0.15]} material={redMat}>
                <boxGeometry args={[0.06, 0.09, 0.1]} />
              </mesh>
              <mesh position={[0, 0.38, -0.22]} rotation={[-0.5, 0, 0]} material={steelMat}>
                <boxGeometry args={[0.08, 0.2, 0.14]} />
              </mesh>
            </group>
            <group position={[-1.45, 0.08, 2.85]} rotation={[0, -0.5, 0]}>
              <mesh position={[0, 0.2, 0]} material={woodMat}>
                <boxGeometry args={[0.22, 0.18, 0.3]} />
              </mesh>
              <mesh position={[0, 0.34, 0.12]} material={woodMat}>
                <boxGeometry args={[0.12, 0.14, 0.12]} />
              </mesh>
            </group>

            {/* Gentong Tanah Liat Bermulut, Jemuran Handuk & Pohon Pisang Berpelepah */}
            <group position={[3.05, 0.08, 2.3]}>
              <mesh position={[0, 0.32, 0]} material={clayMat} castShadow={shadows}>
                <cylinderGeometry args={[0.28, 0.22, 0.62, 8]} />
              </mesh>
              <mesh position={[0, 0.64, 0]} material={roofDarkMat}>
                <cylinderGeometry args={[0.2, 0.24, 0.08, 8]} />
              </mesh>
            </group>
            <group position={[3.15, 0.08, 1.15]}>
              <mesh position={[0, 0.62, -0.62]} material={bambooMat}>
                <cylinderGeometry args={[0.035, 0.035, 1.24, 5]} />
              </mesh>
              <mesh position={[0, 0.62, 0.62]} material={bambooMat}>
                <cylinderGeometry args={[0.035, 0.035, 1.24, 5]} />
              </mesh>
              <mesh position={[0, 1.15, 0]} material={bambooMat}>
                <boxGeometry args={[0.06, 0.06, 1.35]} />
              </mesh>
              <mesh position={[0, 0.85, -0.25]} material={blueMat}>
                <boxGeometry args={[0.08, 0.52, 0.36]} />
              </mesh>
              <mesh position={[0, 0.85, 0.25]} material={redMat}>
                <boxGeometry args={[0.08, 0.52, 0.36]} />
              </mesh>
            </group>
            {/* Pohon Pisang Berbatang + 5 Pelepah Daun Melengkung */}
            <group position={[3.15, 0.08, -2.85]}>
              <mesh position={[0, 1.05, 0]} material={woodMat}>
                <cylinderGeometry args={[0.11, 0.17, 2.1, 6]} />
              </mesh>
              {[0, 1.25, 2.5, 3.75, 5.0].map((ang, fIdx) => (
                <group key={fIdx} position={[0, 2.08, 0]} rotation={[0, ang, 0]}>
                  <mesh position={[0.58, 0.05, 0]} rotation={[0, 0, -0.32]} material={palmMat} castShadow={shadows}>
                    <boxGeometry args={[1.25, 0.05, 0.42]} />
                  </mesh>
                </group>
              ))}
            </group>
          </>
        )}
      </AssetModelLoader>
    </group>
  );
};
